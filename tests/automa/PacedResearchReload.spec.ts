import {expect} from 'chai';
import {Phase} from '../../src/common/Phase';
import {Game} from '../../src/server/Game';
import {IGame} from '../../src/server/IGame';
import {SerializedGame} from '../../src/server/SerializedGame';
import {BotTurnScheduler} from '../../src/server/automa/BotTurnScheduler';
import {GameLoader} from '../../src/server/database/GameLoader';
import {SelectCard} from '../../src/server/inputs/SelectCard';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {cast} from '../../src/common/utils/utils';
import {TestPlayer} from '../TestPlayer';
import {testAutomaGame} from './AutomaTestGame';

/*
 * THE GENERATION MARSBOT ENDS, SAVED AND LOADED (found by the engine fuzz once it paced the bot's turns as the server
 * does — FREEZE ZERO, stage 5). The research phase saves itself BEFORE it deals, so a load deals the same cards. But a
 * paced turn of the bot saves the game AFTER it — with the next generation's research already dealt, when that turn
 * ended this one. A load went back to the phase's START: the dealt hand was thrown away (into no pile) and another
 * one drawn, and the bot built its action deck a second time. A player who left the game while choosing their cards
 * came back to other cards.
 */
describe('a generation MarsBot ends — its research survives a load', () => {
  const scheduler = BotTurnScheduler.getInstance();
  afterEach(() => scheduler.resetForTesting());

  /** Both the table as it stands and the LAST save the server took of it. */
  function researchAfterTheBotsTurn(): {game: IGame, human: TestPlayer, saved: SerializedGame} {
    const [game, human] = testAutomaGame({draftVariant: false});
    scheduler.configureForTesting({setTimer: () => 0 as unknown as ReturnType<typeof setTimeout>, clearTimer: () => {}, connectedProvider: () => new Set()});
    scheduler.enableForTesting();
    const loader = GameLoader.getInstance();
    const persist = loader.saveGame;
    let saved: SerializedGame | undefined;
    loader.saveGame = (table: IGame) => {
      if (table === game) {
        saved = JSON.parse(JSON.stringify(table.serialize()));
      }
      return Promise.resolve();
    };
    try {
      game.phase = Phase.ACTION;
      human.popWaitingFor();
      // The human passes; the bot plays its turns, each by its own timer, until the last of them ends the generation.
      game.playerHasPassed(human);
      game.playerIsFinishedTakingActions();
      for (let turn = 0; turn < 100 && scheduler.resolveDueForTesting(game); turn++) {
        // (each turn hands on to the next, or ends the generation)
      }
    } finally {
      loader.saveGame = persist;
    }
    expect(game.phase, 'the bot\'s last turn ended the generation').to.eq(Phase.RESEARCH);
    if (saved === undefined) {
      throw new Error('nothing was saved');
    }
    return {game, human, saved};
  }

  const offered = (player: {getWaitingFor: () => unknown}) => cast(player.getWaitingFor(), SelectCard<IProjectCard>).cards.map((card) => card.name);

  it('the human is asked over the SAME cards, and nothing is dealt twice', () => {
    const {game, human, saved} = researchAfterTheBotsTurn();
    expect(saved.phase, 'the last save is the research phase\'s').to.eq(Phase.RESEARCH);
    expect(offered(human).length).to.be.greaterThan(0);

    const copy = scheduler.unpacedForTesting(() => Game.deserialize(JSON.parse(JSON.stringify(saved))));

    expect(offered(copy.getPlayerById(human.id)), 'the offered cards').to.deep.eq(offered(human));
    expect(copy.projectDeck.drawPile.length, 'the deck: nothing more was drawn').to.eq(game.projectDeck.drawPile.length);
    expect(copy.automa?.actionDeck.length, 'MarsBot\'s action deck: built once').to.eq(game.automa?.actionDeck.length);
    expect(JSON.stringify(copy.serialize().automa?.actionDeck)).to.eq(JSON.stringify(game.serialize().automa?.actionDeck));
    // …and however many times it is loaded.
    const again = scheduler.unpacedForTesting(() => Game.deserialize(JSON.parse(JSON.stringify(copy.serialize()))));
    expect(offered(again.getPlayerById(human.id))).to.deep.eq(offered(human));
  });

  it('a save taken BEFORE the deal still deals it — the same cards, once', () => {
    const [game, human] = testAutomaGame({draftVariant: false});
    const loader = GameLoader.getInstance();
    const persist = loader.saveGame;
    const saves: Array<SerializedGame> = [];
    loader.saveGame = (table: IGame) => {
      if (table === game) {
        saves.push(JSON.parse(JSON.stringify(table.serialize())));
      }
      return Promise.resolve();
    };
    try {
      (game as unknown as {generation: number}).generation = 2;
      game.gotoResearchPhase();
    } finally {
      loader.saveGame = persist;
    }
    const beforeTheDeal = saves.find((save) => save.phase === Phase.RESEARCH && save.players.every((player) => (player.researchHand ?? []).length === 0));
    if (beforeTheDeal === undefined) {
      throw new Error('the research phase saves itself before it deals');
    }
    const copy = Game.deserialize(beforeTheDeal);
    expect(offered(copy.getPlayerById(human.id))).to.deep.eq(offered(human));
    expect(copy.projectDeck.drawPile.length).to.eq(game.projectDeck.drawPile.length);
  });
});
