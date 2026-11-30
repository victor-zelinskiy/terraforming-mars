import {expect} from 'chai';
import {MarsBotCorpId} from '../../src/common/automa/AutomaTypes';
import {Phase} from '../../src/common/Phase';
import {SpaceType} from '../../src/common/boards/SpaceType';
import {BotTurnScheduler} from '../../src/server/automa/BotTurnScheduler';
import {TharsisRepublic} from '../../src/server/cards/corporation/TharsisRepublic';
import {GameLoader} from '../../src/server/database/GameLoader';
import {SimpleDeferredAction} from '../../src/server/deferredActions/DeferredAction';
import {IGame} from '../../src/server/IGame';
import {IPlayer} from '../../src/server/IPlayer';
import {SelectOption} from '../../src/server/inputs/SelectOption';
import {SerializedGame} from '../../src/server/SerializedGame';
import {TestPlayer} from '../TestPlayer';
import {testAutomaGame} from './AutomaTestGame';

/*
 * MARSBOT'S TURN BEGINS ON A DRAINED QUEUE, AS A PLAYER'S DOES (the engine fuzz, FREEZE ZERO stage 5 — seed 970176 of
 * version 2). `Player.takeAction` runs what is queued before it asks; a turn of MarsBot's was made due at once. Its
 * Before-Action-Phase box runs between the research and the first turn, and Spire's places a city there: where MarsBot
 * opens the generation, what the city set off for a seat (Tharsis Republic's production) stood queued under the bot's
 * PENDING turn — paid only after it — and the save of the pending turn was declined (`holdsWorkNoSaveKeeps`): a
 * restart in that pause went back to before the research was bought.
 */
describe('MarsBot\'s turn begins on a drained queue', () => {
  const scheduler = BotTurnScheduler.getInstance();
  afterEach(() => scheduler.resetForTesting());

  /** The research of a later generation is over: MarsBot opens it, its Spire has the science for a city. */
  function spireOpensTheGeneration(suffix: string, before: (game: IGame, human: TestPlayer) => void = () => {}): {game: IGame, human: TestPlayer, bot: IPlayer, saved: Array<SerializedGame>} {
    const [game, human, bot] = testAutomaGame({corporation: MarsBotCorpId.C45_SPIRE}, suffix);
    game.playerIsFinishedWithResearchPhase(human);
    human.popWaitingFor();
    const citiesOnMars = () => game.board.getCities(bot).filter((space) => space.spaceType !== SpaceType.COLONY).length;
    const citiesBefore = citiesOnMars();
    human.playedCards.push(new TharsisRepublic());
    game.automa!.corpResources = 10;
    game.generation = 2; // (Its box runs once a generation, and the first one's has run.)
    game.overrideFirstPlayer(bot);
    // The turns are paced, as on a server: the bot's is made pending, and its timer is the test's to run.
    scheduler.configureForTesting({setTimer: () => 0 as unknown as ReturnType<typeof setTimeout>, clearTimer: () => {}, connectedProvider: () => new Set()});
    scheduler.enableForTesting();
    const saved: Array<SerializedGame> = [];
    const loader = GameLoader.getInstance();
    const persist = loader.saveGame;
    loader.saveGame = (table: IGame) => {
      if (table === game) {
        saved.push(JSON.parse(JSON.stringify(table.serialize())));
      }
      return Promise.resolve();
    };
    try {
      game.phase = Phase.RESEARCH;
      (game as unknown as {researchedPlayers: Set<string>}).researchedPlayers = new Set([bot.id]);
      before(game, human);
      game.playerIsFinishedWithResearchPhase(human);
    } finally {
      loader.saveGame = persist;
    }
    // What the fix is about, as it stands: the box HAS run, and its city stands on Mars.
    expect(game.automa!.corpResources, 'Spire spent its science').to.eq(0);
    expect(game.automa!.corpStats['citiesPlaced'], 'Spire placed its city').to.eq(1);
    expect(citiesOnMars(), 'on Mars').to.eq(citiesBefore + 1);
    return {game, human, bot, saved};
  }

  it('what Spire\'s city set off for a seat is paid before the bot\'s turn is due — and the pending turn is saved', () => {
    const {game, human, bot, saved} = spireOpensTheGeneration('-tq1');

    expect(game.activePlayer.id).to.eq(bot.id);
    expect(game.automa!.pendingTurn, 'the bot\'s turn is due').to.eq(true);
    expect(human.production.megacredits, 'Tharsis Republic is paid').to.eq(1);
    expect(game.deferredActions, 'nothing stands queued').has.length(0);
    const last = saved[saved.length - 1];
    expect([last?.phase, last?.automa?.pendingTurn], 'the save a restart comes back to').to.deep.eq([Phase.ACTION, true]);
    expect(last?.players.find((seat) => seat.id === human.id)?.megaCreditProduction).to.eq(1);
  });

  it('…and what ASKS a seat is answered before the bot\'s turn is due', () => {
    let answered = false;
    const {game, human, bot} = spireOpensTheGeneration('-tq2', (table, seat) => {
      // (Queued behind the city's own reaction, as a tile that asks its neighbour is: by the same box.)
      const box = table.deferredActions.push.bind(table.deferredActions);
      table.deferredActions.push = (action) => {
        table.deferredActions.push = box;
        box(action);
        box(new SimpleDeferredAction(seat, () => new SelectOption('A planted question').andThen(() => {
          answered = true;
          return undefined;
        })));
      };
    });

    expect(human.getWaitingFor(), 'the seat is asked').instanceOf(SelectOption);
    expect(game.automa!.pendingTurn, 'the bot waits for the answer').to.not.eq(true);

    human.process({type: 'option'});

    expect(answered).to.eq(true);
    expect([game.activePlayer.id, game.automa!.pendingTurn]).to.deep.eq([bot.id, true]);
  });
});
