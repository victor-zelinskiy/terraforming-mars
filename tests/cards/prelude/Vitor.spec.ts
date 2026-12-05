import {expect} from 'chai';
import {Ants} from '../../../src/server/cards/base/Ants';
import {LavaFlows} from '../../../src/server/cards/base/LavaFlows';
import {DustSeals} from '../../../src/server/cards/base/DustSeals';
import {Vitor} from '../../../src/server/cards/prelude/Vitor';
import {AncientShipyards} from '../../../src/server/cards/moon/AncientShipyards';
import {IGame} from '../../../src/server/IGame';
import {OrOptions} from '../../../src/server/inputs/OrOptions';
import {TestPlayer} from '../../TestPlayer';
import {cast} from '@/common/utils/utils';
import {testGame} from '../../TestGame';
import {Game} from '../../../src/server/Game';
import {CardName} from '../../../src/common/cards/CardName';
import {Phase} from '../../../src/common/Phase';

describe('Vitor', () => {
  let card: Vitor;
  let player: TestPlayer;
  let game: IGame;

  beforeEach(() => {
    card = new Vitor();
    [game, player] = testGame(2);
  });

  it('Should play', () => {
    cast(card.play(player), undefined);
    expect(player.megaCredits).to.eq(0);
  });

  it('Has initial action', () => {
    const action = cast(card.initialAction(player), OrOptions);
    action.options[0].cb();
    expect(game.hasBeenFunded(game.awards[0])).is.true;
  });

  it('Initial action is marked as a free award-funding prompt with award-name options', () => {
    const action = cast(card.initialAction(player), OrOptions);
    // Routes to the modern AwardsOverlay in free-sponsorship mode.
    expect(action.awardFundingPrompt).to.deep.eq({free: true});
    // Each option's title is the bare award NAME so the overlay (and the shared
    // submit machinery) can map option → award.
    const titles = action.options.map((o) => o.title);
    expect(titles).to.deep.eq(game.awards.map((a) => a.name));
  });

  /*
   * A RELOAD KEEPS THE RULE (#270, the engine fuzz's reload judge — campaign seed 2079040360). With every award
   * funded Vitor's first action is skipped (`Player.takeAction` drops it from `pendingInitialActions`) — by the
   * corporation the TABLEAU holds. A loaded seat's pending list was made of NEW cards, so the tableau's Vitor was never
   * found in it: the live table asked its action menu, the same save loaded asked «Take first action of Vitor» — a
   * free award with no award left to fund.
   */
  it('a reload keeps the rule: every award funded, the first action is skipped — never asked', () => {
    const other = game.players.find((seat) => seat.id !== player.id)!;
    player.playCorporationCard(card);
    expect(player.pendingInitialActions.map((corp) => corp.name)).to.deep.eq([CardName.VITOR]);
    for (const award of game.awards.slice(0, 3)) {
      game.fundAward(other, award);
    }
    expect(game.allAwardsFunded()).is.true;
    // The seat's turn of a later generation is next — the save a load asks it of (as the field's: MarsBot's pending
    // turn, then this seat).
    game.generation = 2;
    game.phase = Phase.ACTION;
    game.activePlayer = player;

    const loaded = Game.deserialize(structuredClone(game.serialize()));
    const seat = loaded.getPlayerById(player.id);
    expect(seat.pendingInitialActions.map((corp) => corp.name), 'skipped, as the live seat skips it').to.deep.eq([]);
    expect(cast(seat.getWaitingFor(), OrOptions).startGamePrompt, 'the action menu, not the first action').to.eq(undefined);

    player.takeAction();
    expect(player.pendingInitialActions).to.deep.eq([]);
    expect(cast(player.getWaitingFor(), OrOptions).title).to.eq(cast(seat.getWaitingFor(), OrOptions).title);
  });

  it('a loaded seat\'s owed first action IS the corporation on its tableau — one card, not a copy of it', () => {
    player.playCorporationCard(card);

    const seat = Game.deserialize(structuredClone(game.serialize())).getPlayerById(player.id);
    expect(seat.pendingInitialActions).to.have.length(1);
    expect(seat.pendingInitialActions[0]).to.eq(seat.tableau.get(CardName.VITOR));
  });

  it('No initial action for solo games', () => {
    testGame(1);
    const action = player.defer(card.initialAction(player));
    cast(action, undefined);
  });

  it('Give megacredits when card played', () => {
    player.playedCards.push(card);

    // Dust Seals has victory points
    card.onCardPlayed(player, new DustSeals());
    expect(player.megaCredits).to.eq(3);

    // Lava flows has none
    card.onCardPlayed(player, new LavaFlows());
    expect(player.megaCredits).to.eq(3);

    // Ants has dynamic victory points
    card.onCardPlayed(player, new Ants());
    expect(player.megaCredits).to.eq(6);

    // This card has negative dynamic victory points
    card.onCardPlayed(player, new AncientShipyards());
    expect(player.megaCredits).to.eq(6);
  });
});
