import {expect} from 'chai';
import {IcyImpactors} from '../../../src/server/cards/promo/IcyImpactors';
import {testGame} from '../../TestGame';
import {testAutomaGame} from '../../automa/AutomaTestGame';
import {OrOptions} from '../../../src/server/inputs/OrOptions';
import {SelectSpace} from '../../../src/server/inputs/SelectSpace';
import {TestPlayer} from '../../TestPlayer';
import {maxOutOceans, runAllActions} from '../../TestingUtils';
import {IGame} from '../../../src/server/IGame';
import {TileType} from '../../../src/common/TileType';
import {Whales} from '../../../src/server/cards/underworld/Whales';
import {cast} from '../../../src/common/utils/utils';

describe('IcyImpactors', () => {
  let card: IcyImpactors;
  let game: IGame;
  let player: TestPlayer;
  let opponent: TestPlayer;

  beforeEach(() => {
    card = new IcyImpactors();
    [game, player, opponent] = testGame(2);
  });

  it('Should play', () => {
    cast(card.play(player), undefined);
  });

  it('Can not act', () => {
    player.playedCards.push(card);
    player.megaCredits = 9;
    expect(card.canAct(player)).is.not.true;
    player.megaCredits = 10;
    expect(card.canAct(player)).is.true;
  });

  it('action - single action choice - gain resources', () => {
    player.megaCredits = 10;

    cast(card.action(player), undefined);
    runAllActions(game);

    expect(player.megaCredits).to.eq(0);
    expect(card.resourceCount).to.eq(2);
  });

  it('action - single action choice - place ocean', () => {
    card.resourceCount = 1;

    cast(card.action(player), undefined);
    runAllActions(game);
    const selectSpace = cast(player.popWaitingFor(), SelectSpace);
    selectSpace.cb(selectSpace.spaces[0]);

    expect(selectSpace.spaces[0].tile?.tileType).eq(TileType.OCEAN);
    expect(player.terraformRating).to.eq(21);
    expect(card.resourceCount).eq(0);
  });

  it('action - multiple - gain resources', () => {
    player.megaCredits = 10;
    card.resourceCount = 1;

    const orOptions = cast(card.action(player), OrOptions);
    orOptions.options[1].cb();
    runAllActions(game);

    expect(card.resourceCount).to.eq(3);
    expect(player.megaCredits).to.eq(0);
  });

  it('action - multiple - place ocean', () => {
    player.megaCredits = 10;
    card.resourceCount = 1;

    const orOptions = cast(card.action(player), OrOptions);
    orOptions.options[0].cb();
    runAllActions(game);
    const selectSpace = cast(player.popWaitingFor(), SelectSpace);
    selectSpace.cb(selectSpace.spaces[0]);

    expect(selectSpace.spaces[0].tile?.tileType).eq(TileType.OCEAN);
    expect(player.terraformRating).to.eq(21);
    expect(card.resourceCount).eq(0);
  });

  it('Can spend resource to place ocean if oceans are maxed', () => {
    player.playedCards.push(card);
    card.resourceCount = 1;
    maxOutOceans(opponent);
    player.megaCredits = 0;

    expect(card.canAct(player)).is.true;

    cast(card.action(player), undefined);
    runAllActions(game);

    expect(player.game.deferredActions).has.lengthOf(0);
    expect(card.resourceCount).to.eq(0);
    expect(player.terraformRating).to.eq(20);
  });

  it('Compatible with Whales', () => {
    player.playedCards.push(card);
    const whales = new Whales();
    player.playedCards.push(whales);
    card.resourceCount = 1;
    maxOutOceans(opponent);
    player.megaCredits = 0;

    expect(card.canAct(player)).is.true;

    cast(card.action(player), undefined);
    runAllActions(game);

    expect(player.game.deferredActions).has.lengthOf(0);
    expect(card.resourceCount).to.eq(0);
    expect(player.terraformRating).to.eq(20);
    expect(whales.resourceCount).eq(1);
  });

  it('Compatible with Whales when you are not the starting player', () => {
    game.incrementFirstPlayer();
    expect(game.first).eq(opponent);

    player.playedCards.push(card);
    const whales = new Whales();
    player.playedCards.push(whales);
    card.resourceCount = 1;
    maxOutOceans(opponent);
    player.megaCredits = 0;

    expect(card.canAct(player)).is.true;

    cast(card.action(player), undefined);
    runAllActions(game);

    expect(player.game.deferredActions).has.lengthOf(0);
    expect(card.resourceCount).to.eq(0);
    expect(player.terraformRating).to.eq(20);
    expect(whales.resourceCount).eq(1);
  });

  // «FIRST PLAYER CHOOSES WHERE YOU MUST PLACE IT»: the choice is the first player's, the ocean is YOURS — so the cells are the ones where YOU may lay it.
  // They were asked of the chooser: a cell under the chooser's own Land Claim was offered, and the pick made the engine throw (the engine fuzz, seed
  // 2081420616 on Arabia Terra's coves, a bot first — and a seat of flesh and blood was refused its own answer all the same).
  describe('a Land Claim on a cell of the sea', () => {
    /** The ocean of `player` with `opponent` first: the prompt the chooser holds. */
    const chosenByTheFirst = (): SelectSpace => {
      game.incrementFirstPlayer();
      expect(game.first).eq(opponent);
      card.resourceCount = 1;
      cast(card.action(player), undefined);
      runAllActions(game);
      cast(player.popWaitingFor(), undefined);
      return cast(opponent.popWaitingFor(), SelectSpace);
    };
    const seaCells = () => game.board.getAvailableSpacesForOcean(player);

    it('the chooser\'s own claim is no place for another seat\'s ocean — and says whose it is', () => {
      const claimed = seaCells()[0];
      claimed.player = opponent;
      const prompt = chosenByTheFirst();
      expect(prompt.spaces.map((space) => space.id)).to.not.include(claimed.id);
      expect(prompt.spaces).to.have.length(seaCells().length);
      expect(prompt.toModel().illegalSpaces?.find((entry) => entry.spaceId === claimed.id)?.reason).eq('owned-by-other');
    });

    it('MarsBot chooses first: its own claim is never the place, and the answer of the seat is never refused', () => {
      const [table, human, bot] = testAutomaGame({}, '-icy-claim');
      table.playerIsFinishedWithResearchPhase(human);
      while (table.first !== bot) {
        table.incrementFirstPlayer();
      }
      const cells = table.board.getAvailableSpacesForOcean(human);
      // (Every cell but one is the bot's: it has one place to choose.)
      cells.slice(1).forEach((space) => space.player = bot);
      card.resourceCount = 1;
      human.megaCredits = 0;
      cast(card.action(human), undefined);
      runAllActions(table);
      expect(cells[0].tile?.tileType).eq(TileType.OCEAN);
    });

    it('the claim of the seat the ocean is FOR is offered: it is the one who may lay a tile there', () => {
      const claimed = seaCells()[0];
      claimed.player = player;
      const prompt = chosenByTheFirst();
      expect(prompt.spaces.map((space) => space.id)).to.include(claimed.id);
      prompt.cb(claimed);
      runAllActions(game);
      expect(claimed.tile?.tileType).eq(TileType.OCEAN);
      expect(player.terraformRating).eq(21);
    });
  });
});
