import {expect} from 'chai';
import {Payment} from '../../src/common/inputs/Payment';
import {PartyName} from '../../src/common/turmoil/PartyName';
import {TileType} from '../../src/common/TileType';
import {cast} from '../../src/common/utils/utils';
import {AresHazards} from '../../src/server/ares/AresHazards';
import {Space} from '../../src/server/boards/Space';
import {IndustrialCenterAres} from '../../src/server/cards/ares/IndustrialCenterAres';
import {MagneticFieldDome} from '../../src/server/cards/base/MagneticFieldDome';
import {AquiferStandardProject} from '../../src/server/cards/base/standardProjects/AquiferStandardProject';
import {AsteroidStandardProject} from '../../src/server/cards/base/standardProjects/AsteroidStandardProject';
import {CityStandardProject} from '../../src/server/cards/base/standardProjects/CityStandardProject';
import {KuiperCooperative} from '../../src/server/cards/promo/KuiperCooperative';
import {Spire} from '../../src/server/cards/prelude2/Spire';
import {IStandardProjectCard} from '../../src/server/cards/IStandardProjectCard';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {Helion} from '../../src/server/cards/corporation/Helion';
import {IGame} from '../../src/server/IGame';
import {InputError} from '../../src/server/inputs/InputError';
import {SelectProjectCardToPlay} from '../../src/server/inputs/SelectProjectCardToPlay';
import {SelectSpace} from '../../src/server/inputs/SelectSpace';
import {SelectStandardProjectToPlay} from '../../src/server/inputs/SelectStandardProjectToPlay';
import {EmptyBoard} from '../testing/EmptyBoard';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {runAllActions, setRulingParty} from '../TestingUtils';

/*
 * WHAT A PAYMENT LEAVES MUST STILL PLAY THE CARD (#248, the engine fuzz's seed 2078700509).
 *
 * A play owes money AFTER the card is paid for: the price of the cell its tile goes to (an Ares hazard, 8 / 16 M€), the
 * Reds' tax on its TR. The offer asked the whole sum at once, and the payment was then taken with no question about
 * what it left: a seat with 9 M€ and 12 steel paid 2 M€ for a card steel alone could pay, no cell was left to place its
 * tile on, and the card stood on the table half-played, the turn dead (the next answer met «already exists»). Under
 * the Reds the TR was silently not raised. The standard projects have asked exactly this since their pay-on-commit
 * (`StandardProjectCard.placementCanAffordOptions`); a card asks it at its payment, before anything is taken.
 *
 * And such a debt is MONEY's: steel never pays for a cell, whatever the card takes for its own price.
 */
describe('what a payment leaves must still play the card', () => {
  let game: IGame;
  let player: TestPlayer;

  /** A city whose every free neighbour is a hazard: the tile beside a city costs `8` / `16` M€ wherever it goes. */
  function cityAmongHazards(severity: TileType.EROSION_MILD | TileType.EROSION_SEVERE = TileType.EROSION_MILD): Array<Space> {
    [game, player] = testGame(2, {aresExtension: true});
    game.board = EmptyBoard.newInstance();
    const city = game.board.getAvailableSpacesOnLand(player)
      .find((space) => game.board.getAdjacentSpaces(space).length === 6) as Space;
    game.simpleAddTile(player, city, {tileType: TileType.CITY});
    const around = game.board.getAdjacentSpaces(city);
    around.forEach((space) => AresHazards.putHazardAt(game, space, severity));
    // (A hazard beside the tile takes production: there is enough of it, so that money alone decides here.)
    player.production.override({megacredits: 20});
    return [...around];
  }

  const facts = (card: IProjectCard): string => JSON.stringify({
    stock: [player.megaCredits, player.steel, player.titanium, player.plants, player.energy, player.heat],
    tr: player.terraformRating,
    hand: player.cardsInHand.map((c) => c.name),
    played: player.playedCards.asArray().map((c) => c.name),
    owed: game.deferredActions.length,
    card: card.resourceCount,
  });

  /** Offered by the action menu's own prompt, answered as the page answers it. */
  function pay(card: IProjectCard, payment: Partial<Payment>): void {
    new SelectProjectCardToPlay(player, [card])
      .process({type: 'projectCard', card: card.name, payment: Payment.of(payment)});
  }

  function expectRefusedWhole(card: IProjectCard, payment: Partial<Payment>): void {
    const before = facts(card);
    let refusal: unknown;
    try {
      pay(card, payment);
      runAllActions(game);
    } catch (err) {
      refusal = err;
    }
    expect(refusal, `a payment of ${JSON.stringify(payment)} is refused`).to.be.instanceOf(InputError);
    expect((refusal as Error).message).to.match(/money left/);
    expect(facts(card), 'and nothing of the play has happened').to.equal(before);
  }

  describe('the cell the tile goes to', () => {
    it('the payment that leaves no cell to place the tile on is refused whole; the one that leaves it is taken', () => {
      const around = cityAmongHazards();
      const card = new IndustrialCenterAres();
      player.cardsInHand = [card];
      player.megaCredits = 9;
      player.steel = 12;
      expect(player.canPlay(card), 'steel for the card, the money for the cell').is.true;

      expectRefusedWhole(card, {megacredits: 2, steel: 1});

      pay(card, {steel: 2});
      runAllActions(game);
      const selectSpace = cast(player.popWaitingFor(), SelectSpace);
      expect(selectSpace.spaces).to.have.members(around);
      selectSpace.process({type: 'space', spaceId: around[0].id});
      runAllActions(game);
      expect(around[0].tile?.tileType).to.equal(TileType.INDUSTRIAL_CENTER);
      expect([player.megaCredits, player.steel]).to.deep.equal([1, 10]);
    });

    it('steel never pays for a cell: without the money for it the card is not offered', () => {
      cityAmongHazards();
      const card = new IndustrialCenterAres();
      player.steel = 12;
      player.megaCredits = 7;
      expect(player.canPlay(card), '7 M€ — the cell costs 8').is.false;
      player.megaCredits = 8;
      expect(player.canPlay(card)).is.true;
    });

    it('a severe hazard: the same, at its own price', () => {
      cityAmongHazards(TileType.EROSION_SEVERE);
      const card = new IndustrialCenterAres();
      player.cardsInHand = [card];
      player.steel = 12;
      player.megaCredits = 15;
      expect(player.canPlay(card)).is.false;
      player.megaCredits = 17;
      expect(player.canPlay(card)).is.true;
      expectRefusedWhole(card, {megacredits: 2, steel: 1});
    });

    it('the board says how much money is missing, never 0 for a cell steel seemed to pay for', () => {
      const [cell] = cityAmongHazards();
      player.steel = 12;
      player.megaCredits = 5;
      const info = game.board.placementCostInfo(player, cell, {canAffordOptions: {cost: 4, steel: true}});
      expect([info.affordable, info.deficit]).to.deep.equal([false, 3]);
    });

    // MarsBot asks about a hex it cannot pay for with that price REBATED — a negative cost (`AutomaPlacementBonus`): a
    // hex without rewards, legal all the same. The five tests of that rule (Hellas, both Vastitas Borealis) were red
    // while the cell's price stood apart from the sum it is part of.
    it('what money alone pays is a PART of the sum: a rebate comes off it too', () => {
      [game, player] = testGame(2);
      player.megaCredits = 0;
      player.steel = 6;
      const steel = {steel: true};
      expect(player.canAfford({...steel, cost: 0, moneyOnly: 6}), 'a rebate that covers the cell').to.be.true;
      expect(player.affordabilityDeficitFor({...steel, cost: 0, moneyOnly: 6}), '…and nothing is missing').to.equal(0);
      expect(player.canAfford({...steel, cost: 2, moneyOnly: 6}), 'one that leaves 2 M€ to pay').to.be.false;
      expect(player.affordabilityDeficitFor({...steel, cost: 2, moneyOnly: 6}), '…2 M€ are missing').to.equal(2);
      expect(player.canAfford({...steel, cost: 12, moneyOnly: 6}), 'control — no rebate: steel never pays for the cell').to.be.false;
      expect(player.affordabilityDeficitFor({...steel, cost: 12, moneyOnly: 6}), '…the cell\'s 6 M€ are missing').to.equal(6);
    });

    it('a free cell beside the city: any payment is taken', () => {
      const [free] = cityAmongHazards();
      free.tile = undefined;
      const card = new IndustrialCenterAres();
      player.cardsInHand = [card];
      player.megaCredits = 4;
      player.steel = 12;
      pay(card, {megacredits: 4});
      runAllActions(game);
      expect(cast(player.popWaitingFor(), SelectSpace).spaces).to.deep.equal([free]);
    });
  });

  describe('the Reds\' tax', () => {
    beforeEach(() => {
      [game, player] = testGame(2, {turmoilExtension: true});
      setRulingParty(game, PartyName.REDS);
      player.production.override({energy: 2});
      player.steel = 10;
      player.megaCredits = 3;
    });

    it('the payment that leaves less than the tax is refused whole — the TR was silently not raised', () => {
      const card = new MagneticFieldDome();
      player.cardsInHand = [card];
      const tr = player.terraformRating;
      expect(player.canPlay(card)).is.true;

      expectRefusedWhole(card, {megacredits: 1, steel: 2});

      pay(card, {steel: 3});
      runAllActions(game);
      expect([player.terraformRating, player.megaCredits]).to.deep.equal([tr + 1, 0]);
    });
  });

  describe('a standard project', () => {
    function payProject(card: IStandardProjectCard, payment: Partial<Payment>): void {
      new SelectStandardProjectToPlay(player, [card], {enabled: [card.canAct(player)]})
        .process({type: 'projectCard', card: card.name, payment: Payment.of(payment)});
    }

    it('the Reds\' tax on its TR: the M€ it needs are not its price\'s', () => {
      [game, player] = testGame(2, {turmoilExtension: true});
      setRulingParty(game, PartyName.REDS);
      const kuiper = new KuiperCooperative();
      kuiper.resourceCount = 14;
      player.playedCards.push(kuiper);
      player.megaCredits = 14;
      const card = new AsteroidStandardProject();
      expect(card.canAct(player)).is.true;
      const before = [player.megaCredits, kuiper.resourceCount, player.terraformRating, game.getTemperature()];
      expect(() => payProject(card, {megacredits: 14})).to.throw(InputError, /money left/);
      expect([player.megaCredits, kuiper.resourceCount, player.terraformRating, game.getTemperature()]).to.deep.equal(before);

      payProject(card, {megacredits: 0, kuiperAsteroids: 14});
      runAllActions(game);
      expect([player.megaCredits, player.terraformRating]).to.deep.equal([11, before[2] + 1]);
    });

    /** Every cell a city may take is a mild hazard: 8 M€ wherever it goes. */
    function cityOnHazards(megacredits: number, science: number): CityStandardProject {
      [game, player] = testGame(2, {aresExtension: true});
      game.board = EmptyBoard.newInstance();
      player.production.override({megacredits: 20});
      game.board.getAvailableSpacesForCity(player).forEach((space) => AresHazards.putHazardAt(game, space, TileType.EROSION_MILD));
      const spire = new Spire();
      spire.resourceCount = science;
      player.playedCards.push(spire);
      player.megaCredits = megacredits;
      return new CityStandardProject();
    }

    it('its cell: a payment that leaves none is refused and SAID, never cancelled in silence', () => {
      const card = cityOnHazards(25, 13);
      expect(card.canAct(player)).is.true;
      expect(() => payProject(card, {megacredits: 25})).to.throw(InputError, /money left/);
      runAllActions(game);
      expect(player.pendingPlacementCancelled, 'nothing was cancelled behind it').is.not.true;
      expect(player.megaCredits).to.equal(25);

      payProject(card, {spireScience: 13});
      runAllActions(game);
      expect(cast(player.popWaitingFor(), SelectSpace).spaces).is.not.empty;
    });

    it('…and substitutes pay for no cell: with too little money it is not offered', () => {
      expect(cityOnHazards(7, 30).canAct(player)).is.false;
      expect(cityOnHazards(8, 30).canAct(player)).is.true;
    });

    /** Every ocean cell lies beside a tile that charges 2 M€ for building next to it. */
    function oceansAtTwo(megacredits: number): AquiferStandardProject {
      [game, player] = testGame(2, {aresExtension: true});
      // (Tharsis: `EmptyBoard` has no ocean cell at all, and a claim about oceans on it is about nothing.)
      const cells = game.board.getAvailableSpacesForOcean(player);
      expect(cells.length, 'the board has ocean cells').to.be.greaterThan(5);
      for (const cell of cells) {
        const beside = game.board.getAdjacentSpaces(cell).filter((space) => space.adjacency === undefined)[0];
        if (beside !== undefined && !game.board.getAdjacentSpaces(cell).some((space) => space.adjacency !== undefined)) {
          beside.adjacency = {bonus: [], cost: 2};
        }
      }
      player.megaCredits = megacredits;
      return new AquiferStandardProject();
    }

    it('an ocean whose every cell costs more than is left is not offered, and says why — it was cancelled in silence', () => {
      const card = oceansAtTwo(19);
      expect(card.canAct(player), '18 for the ocean, 1 left, 2 for the cheapest cell').is.false;
      expect(card.actionUnavailableReason?.(player), 'a reason stands').is.not.undefined;
      expect(oceansAtTwo(20).canAct(player)).is.true;
      const offered = oceansAtTwo(20);
      payProject(offered, {megacredits: 18});
      runAllActions(game);
      expect(cast(player.popWaitingFor(), SelectSpace).spaces).is.not.empty;
    });

    it('an ocean pays no production for a hazard beside it: its cells stay on the list with none to give', () => {
      [game, player] = testGame(2, {aresExtension: true});
      const cells = game.board.getAvailableSpacesForOcean(player);
      expect(cells.length, 'the board has ocean cells').to.be.greaterThan(5);
      for (const cell of cells) {
        game.board.getAdjacentSpaces(cell).filter((space) => space.tile === undefined && !cells.includes(space))
          .forEach((space) => AresHazards.putHazardAt(game, space, TileType.EROSION_MILD));
      }
      player.production.override({megacredits: -5});
      player.megaCredits = 30;
      const card = new AquiferStandardProject();
      expect(card.canAct(player)).is.true;
      payProject(card, {megacredits: 18});
      runAllActions(game);
      const selectSpace = cast(player.popWaitingFor(), SelectSpace);
      expect(selectSpace.spaces.length, 'every free ocean cell').to.equal(cells.length);
      selectSpace.process({type: 'space', spaceId: selectSpace.spaces[0].id});
      runAllActions(game);
      expect(selectSpace.spaces[0].tile?.tileType).to.equal(TileType.OCEAN);
      expect([player.megaCredits, player.production.megacredits]).to.deep.equal([12, -5]);
    });

    it('the page is told what it keeps', () => {
      const card = cityOnHazards(40, 13);
      const reserve = new SelectStandardProjectToPlay(player, [card], {enabled: [true]}).toModel(player).cards[0].reserveUnits;
      expect(reserve?.megacredits).to.equal(8);
    });
  });

  describe('what the page is told to keep', () => {
    const kept = (card: IProjectCard) => new SelectProjectCardToPlay(player, [card]).toModel(player).cards[0].reserveUnits;

    it('the server itself holds a payment to the card\'s own reserve alone, and to what it leaves', () => {
      cityAmongHazards();
      player.playedCards.push(new Helion());
      player.canUseHeatAsMegaCredits = true;
      player.megaCredits = 8;
      player.heat = 8;
      const card = new IndustrialCenterAres();
      player.cardsInHand = [card];
      expect(kept(card)?.megacredits, 'the page keeps the M€').to.equal(8);
      pay(card, {megacredits: 4}); // (…and a payment out of them is as good: the heat pays for the cell.)
      runAllActions(game);
      expect(cast(player.popWaitingFor(), SelectSpace).spaces).is.not.empty;
    });

    it('the price of the cheapest cell the tile can go to; nothing, when one is free', () => {
      const [first] = cityAmongHazards();
      const card = new IndustrialCenterAres();
      player.megaCredits = 30;
      player.steel = 12;
      expect(kept(card)?.megacredits).to.equal(8);
      first.tile = undefined;
      expect(kept(card)?.megacredits).to.equal(0);
    });

    it('…the Reds\' tax', () => {
      [game, player] = testGame(2, {turmoilExtension: true});
      setRulingParty(game, PartyName.REDS);
      player.production.override({energy: 2});
      player.steel = 10;
      player.megaCredits = 20;
      expect(kept(new MagneticFieldDome())?.megacredits).to.equal(3);
    });

    it('heat that is money is kept after the M€', () => {
      cityAmongHazards();
      player.playedCards.push(new Helion());
      player.canUseHeatAsMegaCredits = true;
      player.megaCredits = 3;
      player.heat = 20;
      const reserve = kept(new IndustrialCenterAres());
      expect([reserve?.megacredits, reserve?.heat]).to.deep.equal([3, 5]);
    });

    // The page's promise: every payment it can offer is one the engine takes. Every mix, against the engine itself.
    it('every payment within what is left to spend is taken, and none beyond the purse is needed', () => {
      for (const megacredits of [8, 9, 10, 11, 12, 20]) {
        for (const steel of [0, 1, 2, 3]) {
          cityAmongHazards();
          const card = new IndustrialCenterAres();
          player.megaCredits = megacredits;
          player.steel = steel;
          if (!player.canPlay(card)) {
            expect(megacredits - 8 + 2 * steel, `${megacredits} M€, ${steel} steel: not offered`).to.be.lessThan(card.cost);
            continue;
          }
          const keep = kept(card)?.megacredits ?? 0;
          let taken = 0;
          for (let s = 0; s <= steel; s++) {
            for (let mc = 0; mc <= megacredits; mc++) {
              if (mc + 2 * s < card.cost || mc > card.cost) {
                continue;
              }
              player.megaCredits = megacredits;
              player.steel = steel;
              const stands = player.playStandsAfter(card, Payment.of({megacredits: mc, steel: s}));
              expect(stands, `${megacredits} M€, ${steel} steel, paid ${mc} M€ + ${s} steel, ${keep} kept`).to.equal(mc <= megacredits - keep);
              taken += stands ? 1 : 0;
            }
          }
          expect(taken, `${megacredits} M€, ${steel} steel: an offered card can be paid for`).to.be.greaterThan(0);
        }
      }
    });
  });
});
