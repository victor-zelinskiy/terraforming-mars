import {expect} from 'chai';
import {BoardName} from '../../src/common/boards/BoardName';
import {SpaceBonus} from '../../src/common/boards/SpaceBonus';
import {SpaceType} from '../../src/common/boards/SpaceType';
import {CardName} from '../../src/common/cards/CardName';
import {TileType} from '../../src/common/TileType';
import {Units} from '../../src/common/Units';
import {cast} from '../../src/common/utils/utils';
import {AresHazards} from '../../src/server/ares/AresHazards';
import {Space} from '../../src/server/boards/Space';
import {AquiferPumping} from '../../src/server/cards/base/AquiferPumping';
import {CorporateStronghold} from '../../src/server/cards/base/CorporateStronghold';
import {ImmigrantCity} from '../../src/server/cards/base/ImmigrantCity';
import {MoholeArea} from '../../src/server/cards/base/MoholeArea';
import {NoctisCity} from '../../src/server/cards/base/NoctisCity';
import {UrbanizedArea} from '../../src/server/cards/base/UrbanizedArea';
import {Helion} from '../../src/server/cards/corporation/Helion';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {FrontierTown} from '../../src/server/cards/prelude2/FrontierTown';
import {MagneticFieldGeneratorsPromo} from '../../src/server/cards/promo/MagneticFieldGeneratorsPromo';
import {SimpleDeferredAction} from '../../src/server/deferredActions/DeferredAction';
import {PlaceCityTile} from '../../src/server/deferredActions/PlaceCityTile';
import {PlaceOceanTile} from '../../src/server/deferredActions/PlaceOceanTile';
import {IGame} from '../../src/server/IGame';
import {SelectPayment} from '../../src/server/inputs/SelectPayment';
import {SelectProductionToLose} from '../../src/server/inputs/SelectProductionToLose';
import {SelectSpace} from '../../src/server/inputs/SelectSpace';
import {EmptyBoard} from '../testing/EmptyBoard';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {runAllActions} from '../TestingUtils';

/*
 * WHAT A PLACEMENT OWES IS OWED FROM THAT MOMENT (Ares). A tile beside Nuclear Zone costs 2 M€, a tile beside a hazard
 * costs production; both were QUEUED when the tile landed, and the next placement of the same chain was judged by a
 * purse they had not left yet. Two oceans were placed on one sum of 2 M€ and the queue threw «Player does not have
 * 2 M€» with both on the board; two cities on one unit of production ended in a question no answer can satisfy
 * (`SelectProductionToLose` takes exactly what it asks for) — the table froze. And a card's ocean was offered on a
 * cell its seat could not pay for at all: the pick made the engine throw («Placing here costs 2 M€»).
 *
 * The M€ are settled FIRST, before anything else is asked; a production reduction waits for what the play still gives
 * (its choice is the player's), so it is COUNTED as owed by every placement after it.
 */
describe('what a placement owes is owed from that moment', () => {
  let game: IGame;
  let player: TestPlayer;
  let player2: TestPlayer;

  /** Every ocean cell beside (at least) one tile that charges 2 M€ — what the cells really cost is read back off them. */
  function oceansThatCost(free: number = 0): Array<Space> {
    [game, player, player2] = testGame(2, {aresExtension: true});
    const cells = game.board.getAvailableSpacesForOcean(player);
    expect(cells.length, 'the board has ocean cells').to.be.greaterThan(5);
    for (const cell of cells.slice(free)) {
      const beside = game.board.getAdjacentSpaces(cell).filter((space) => !cells.includes(space));
      if (charge(cell) === 0 && beside.length > 0) {
        beside[0].adjacency = {bonus: [], cost: 2};
      }
    }
    return [...cells];
  }

  const charge = (cell: Space): number =>
    game.board.getAdjacentSpaces(cell).reduce((total, space) => total + (space.adjacency?.cost ?? 0), 0);

  const asked = (seat: TestPlayer = player): SelectSpace => {
    runAllActions(game);
    return cast(seat.popWaitingFor(), SelectSpace);
  };

  describe('a card\'s ocean', () => {
    it('is offered only where its seat can pay, and the rest say why', () => {
      const cells = oceansThatCost(Infinity); // (none charges yet…)
      const beside = game.board.getAdjacentSpaces(cells[0]).filter((space) => !cells.includes(space))[0];
      beside.adjacency = {bonus: [], cost: 2}; // …and now one tile does.
      const free = cells.filter((cell) => charge(cell) === 0);
      const dear = cells.filter((cell) => charge(cell) > 0);
      expect([dear.length > 0, free.length > 0], 'the fixture has dear cells AND free ones').to.deep.equal([true, true]);
      player.megaCredits = 1;
      game.defer(new PlaceOceanTile(player));
      const select = asked();
      expect(select.spaces).to.have.members(free);
      const refused = select.illegalSpaces?.find((space) => space.spaceId === dear[0].id);
      expect(refused?.reason).to.equal('cannot-afford');
      expect(refused?.deficit).to.equal(charge(dear[0]) - 1);
    });

    it('…and where none can be paid for it is skipped and SAID — no question nobody can answer, no throw', () => {
      const cells = oceansThatCost();
      for (const cell of cells.filter((c) => charge(c) === 0)) {
        cell.tile = {tileType: TileType.OCEAN};
      }
      player.megaCredits = 1;
      let after = false;
      game.defer(new PlaceOceanTile(player, {sourceCard: CardName.LAKE_MARINERIS})).andThen(() => {
        after = true;
      });
      const log = game.gameLog.length;
      runAllActions(game);
      expect(player.popWaitingFor()).to.equal(undefined);
      expect(after, 'the chain goes on').is.true;
      expect(JSON.stringify(game.gameLog.slice(log)), 'and the journal names it').to.contain('No ocean space you can pay for');
    });

    it('a cell picked AHEAD (the preview of Aquifer Pumping) is one the live question will offer', () => {
      const cells = oceansThatCost(Infinity);
      game.board.getAdjacentSpaces(cells[0]).filter((space) => !cells.includes(space))[0].adjacency = {bonus: [], cost: 2};
      const dear = cells.filter((cell) => charge(cell) > 0);
      player.megaCredits = 9; // (8 of them are the action's: it is paid for before its ocean is asked.)
      const preview = new AquiferPumping().actionPreview(player);
      const staged = preview.branches.flatMap((branch) => branch.steps)
        .flatMap((step) => step.kind === 'boardPlacement' && step.staged !== undefined ? [step.staged] : []);
      expect(staged.length, 'the preview stages its ocean').to.equal(1);
      expect(staged[0].illegalSpaces?.find((space) => space.spaceId === dear[0].id)?.reason).to.equal('cannot-afford');
      player.megaCredits -= 8;
      game.defer(new PlaceOceanTile(player));
      expect(staged[0].spaces).to.have.members(asked().spaces.map((space) => space.id));
      expect(staged[0].spaces).to.not.include(dear[0].id);
      expect(staged[0].spaces.length).to.equal(cells.length - dear.length);
    });

    it('two of one card are never placed on one sum: the second is judged by what the first left', () => {
      oceansThatCost();
      player.megaCredits = 2;
      const before = game.board.getOceanSpaces().length;
      game.defer(new PlaceOceanTile(player));
      game.defer(new PlaceOceanTile(player));
      const first = asked();
      const dear = first.spaces.filter((cell) => charge(cell) === 2)[0];
      expect(dear, 'a cell of 2 M€ is offered for 2 M€').is.not.undefined;
      first.process({type: 'space', spaceId: dear.id});
      runAllActions(game);
      expect(player.megaCredits, 'the charge is settled before the next question').to.equal(0);
      const second = player.popWaitingFor();
      if (second !== undefined) {
        const select = cast(second, SelectSpace);
        expect(select.spaces.filter((cell) => charge(cell) > 0), 'no dear cell for an empty purse').is.empty;
        select.process({type: 'space', spaceId: select.spaces[0].id});
        runAllActions(game);
      }
      expect(game.board.getOceanSpaces().length).to.equal(before + (second === undefined ? 1 : 2));
      expect([player.megaCredits, game.deferredActions.length]).to.deep.equal([0, 0]);
    });

    it('a Helion chooses how to settle the charge BEFORE the next ocean is asked', () => {
      oceansThatCost();
      player.playedCards.push(new Helion());
      player.canUseHeatAsMegaCredits = true;
      player.megaCredits = 2;
      player.heat = 2;
      game.defer(new PlaceOceanTile(player));
      game.defer(new PlaceOceanTile(player));
      const first = asked();
      first.process({type: 'space', spaceId: first.spaces.filter((cell) => charge(cell) === 2)[0].id});
      runAllActions(game);
      cast(player.popWaitingFor(), SelectPayment);
    });

    it('who PAYS decides, never who chooses (Icy Impactors)', () => {
      const cells = oceansThatCost(Infinity);
      game.board.getAdjacentSpaces(cells[0]).filter((space) => !cells.includes(space))[0].adjacency = {bonus: [], cost: 2};
      const dear = cells.filter((cell) => charge(cell) > 0)[0];
      player.megaCredits = 0; // the chooser
      player2.megaCredits = charge(dear); // the seat the ocean is for
      game.defer(new PlaceOceanTile(player, {creditedPlayer: player2}));
      expect(asked().spaces, 'the chooser\'s empty purse hides nothing').to.include(dear);

      [player.megaCredits, player2.megaCredits] = [50, 0];
      game.defer(new PlaceOceanTile(player, {creditedPlayer: player2}));
      runAllActions(game);
      const select = cast(player.popWaitingFor(), SelectSpace);
      expect(select.spaces, 'nor does a full one offer what the payer cannot').to.not.include(dear);
      expect(select.illegalSpaces?.find((space) => space.spaceId === dear.id)?.reason, 'the purse of the payer is the reason').to.equal('cannot-afford');
    });
  });

  it('a tile that is NO ocean on a sea cell (Mohole Area) pays for both: the charge and the hazard beside it', () => {
    const cells = oceansThatCost(Infinity);
    const card = new MoholeArea();
    const offered = () => game.board.getAvailableSpacesForTile(player, 'ocean', {cost: card.cost, steel: true});
    player.megaCredits = 30;
    const all = offered();
    expect(all.length, 'free cells are offered').to.be.greaterThan(5);

    const [dear, risky] = [all[0], all.find((cell) => cell !== all[0] &&
      !game.board.getAdjacentSpaces(cell).includes(all[0]))] as [Space, Space];
    game.board.getAdjacentSpaces(dear).filter((space) => !cells.includes(space))[0].adjacency = {bonus: [], cost: 2};
    player.megaCredits = card.cost + 1;
    expect(offered(), 'a charge it cannot pay').to.not.include(dear);
    player.megaCredits = card.cost + 2;
    expect(offered(), 'the same, with the money for it').to.include(dear);

    game.board.getAdjacentSpaces(risky).filter((space) => !cells.includes(space) && space.tile === undefined)
      .forEach((space) => AresHazards.putHazardAt(game, space, TileType.EROSION_MILD));
    player.production.override({megacredits: -5});
    expect(offered(), 'production it does not have').to.not.include(risky);
    expect(game.board.getAvailableSpacesForType(player, 'ocean'), 'an OCEAN there owes none').to.include(risky);
  });

  describe('production beside a hazard', () => {
    it('two tiles never owe the one unit there is: the second is not offered beside a hazard, and nothing freezes', () => {
      [game, player] = testGame(2, {aresExtension: true});
      game.board = EmptyBoard.newInstance();
      const land = game.board.getAvailableSpacesOnLand(player);
      const hazards = [land[8], land[40]];
      hazards.forEach((space) => AresHazards.putHazardAt(game, space, TileType.EROSION_MILD));
      player.production.override({megacredits: -4}); // ONE unit to give: M€ production goes down to −5
      player.megaCredits = 50;
      const besideA = (cell: Space) => game.board.getAdjacentSpaces(cell).some((space) => hazards.includes(space));

      game.defer(new PlaceCityTile(player));
      game.defer(new PlaceCityTile(player));
      const first = asked();
      const pick = first.spaces.filter(besideA)[0];
      expect(pick, 'one unit pays for one hazard').is.not.undefined;
      first.process({type: 'space', spaceId: pick.id});

      const second = asked();
      expect(second.spaces.filter(besideA), 'the unit is owed: no second cell beside a hazard').is.empty;
      second.process({type: 'space', spaceId: second.spaces[0].id});

      runAllActions(game);
      const loss = cast(player.popWaitingFor(), SelectProductionToLose);
      expect(loss.unitsToLose).to.equal(1);
      loss.process({type: 'productionToLose', units: Units.of({megacredits: 1})}, player);
      runAllActions(game);
      expect(player.production.megacredits).to.equal(-5);
      expect(player.popWaitingFor(), 'nothing is left to answer').to.equal(undefined);
    });

    /*
     * A CITY THAT COSTS ENERGY PRODUCTION, beside a severe hazard (#425, the engine fuzz's seed 2080001308). The card's own
     * step was queued BEHIND the hazard's question: the seat gave the hazard its last two energy and the card took
     * nothing — «showed −1 −2, paid −2». The card is paid first, and the hazard is asked of what that leaves.
     */
    const PRICED = [
      {name: 'Immigrant City', make: () => new ImmigrantCity(), boardName: undefined, price: {energy: 1, megacredits: 1}},
      {name: 'Frontier Town', make: () => new FrontierTown(), boardName: undefined, price: {energy: 1}},
      {name: 'Urbanized Area', make: () => new UrbanizedArea(), boardName: undefined, price: {energy: 1}},
      {name: 'Noctis City', make: () => new NoctisCity(), boardName: BoardName.ARABIA_TERRA, price: {energy: 1}},
    ];

    /** The seat, a board of bare land (Urbanized Area's two cities on it), and one severe hazard beside the first cell offered. */
    function tableFor(card: IProjectCard, boardName?: BoardName): {hazard: Space, beside: (cell: Space) => boolean} {
      [game, player] = testGame(2, {aresExtension: true, ...(boardName !== undefined ? {boardName} : {})});
      if (boardName === undefined) {
        game.board = EmptyBoard.newInstance();
      }
      if (card.name === CardName.URBANIZED_AREA) {
        const middle = game.board.getAvailableSpacesOnLand(player)[20];
        game.board.getAdjacentSpaces(middle).filter((_, i) => i === 0 || i === 2).forEach((space) => {
          space.tile = {tileType: TileType.CITY};
        });
      }
      player.megaCredits = 100;
      player.playedCards.push(card); // (Immigrant City answers its own city.)
      player.production.override({energy: 2});
      game.defer(new SimpleDeferredAction(player, () => card.play(player)));
      const cell = asked().spaces.find((space) => space.tile === undefined && space.bonus.length === 0)!;
      const hazard = game.board.getAdjacentSpaces(cell).find((space) => space.tile === undefined && space.spaceType === SpaceType.LAND)!;
      AresHazards.putHazardAt(game, hazard, TileType.EROSION_SEVERE);
      return {hazard, beside: (space) => space.tile === undefined && game.board.getAdjacentSpaces(space).includes(hazard)};
    }

    for (const {name, make, boardName, price} of PRICED) {
      it(`${name}: its own price is taken first, and the hazard is paid with what is left`, () => {
        const card = make();
        const {beside} = tableFor(card, boardName);
        player.production.override({energy: 2, heat: 1});
        game.defer(new SimpleDeferredAction(player, () => card.play(player)));
        const select = asked();
        const cell = select.spaces.filter(beside)[0];
        expect(cell, 'a cell beside the hazard is offered').is.not.undefined;
        const gained = player.production.megacredits;
        select.process({type: 'space', spaceId: cell.id});
        runAllActions(game);

        const loss = cast(player.popWaitingFor(), SelectProductionToLose);
        expect(loss.unitsToLose).to.equal(2);
        expect(loss.toModel().payProduction.units.energy, 'the card has had its step').to.equal(1);
        expect(() => loss.process({type: 'productionToLose', units: Units.of({energy: 2})}, player), 'the card\'s energy is not there to give').to.throw(/do not have those units/);
        loss.process({type: 'productionToLose', units: Units.of({energy: 1, heat: 1})}, player);
        runAllActions(game);
        expect([player.production.energy, player.production.heat, player.production.megacredits])
          .to.deep.equal([0, 0, gained - ('megacredits' in price ? price.megacredits! : 0)]);
      });

      it(`${name}: beside a hazard what is left cannot pay, no cell is offered`, () => {
        const card = make();
        const {beside} = tableFor(card, boardName);
        // What the card takes, and ONE of the two steps the hazard asks for.
        player.production.override({energy: 1, megacredits: -5 + (price.megacredits ?? 0), heat: 1});
        const offered = () => {
          // (The bespoke half alone: what the card DECLARES is in the production by now, in the game as here.)
          game.defer(new SimpleDeferredAction(player, () => card.bespokePlay(player)));
          return asked().spaces;
        };
        expect(offered().filter(beside), 'the hazard would be owed what nobody has').is.empty;
        player.production.override({energy: 1, megacredits: -5 + (price.megacredits ?? 0), heat: 2});
        expect(offered().filter(beside), '…and with two steps more such a cell is').is.not.empty;
      });
    }

    it('a card that DECLARES its production is judged by what it leaves: less after a price, more after a gain', () => {
      [game, player] = testGame(2, {aresExtension: true});
      game.board = EmptyBoard.newInstance();
      player.megaCredits = 100;
      // One free cell on Mars, between two severe hazards: it costs four steps.
      const last = game.board.getAvailableSpacesOnLand(player)[20];
      const hazards = game.board.getAdjacentSpaces(last).filter((space) => space.spaceType === SpaceType.LAND).slice(0, 2);
      hazards.forEach((space) => AresHazards.putHazardAt(game, space, TileType.EROSION_SEVERE));
      hazards.forEach((space) => {
        space.tile!.protectedHazard = true;
      });
      game.board.getSpaces(SpaceType.LAND).filter((space) => space !== last && !hazards.includes(space)).forEach((space) => {
        space.tile = {tileType: TileType.MINING_RIGHTS};
      });
      const playable = (card: IProjectCard) => card.canPlay(player, player.affordOptionsForCard(card));

      player.production.override({energy: 4, megacredits: -5});
      const taking = new MagneticFieldGeneratorsPromo(); // «−4 energy, +2 plants»
      expect(playable(taking), 'two steps are left for a price of four').is.false;
      player.production.override({energy: 4, megacredits: -3});
      expect(playable(taking), '…and four are').is.true;

      player.production.override({energy: 2, megacredits: -5});
      expect(playable(new CorporateStronghold()), '«−1 energy, +3 M€»: the gain comes first, and pays').is.true;
    });
  });

  it('a cove whose print a hazard covers pays for no city\'s energy (#429)', () => {
    [game, player] = testGame(2, {aresExtension: true, boardName: BoardName.ARABIA_TERRA});
    player.megaCredits = 100;
    const card = new ImmigrantCity();
    const cove = game.board.spaces.find((space) => space.bonus.includes(SpaceBonus.ENERGY_PRODUCTION))!;
    const offered = () => {
      game.defer(new SimpleDeferredAction(player, () => card.play(player)));
      runAllActions(game);
      return player.popWaitingFor();
    };
    expect(cast(offered(), SelectSpace).spaces, 'the open cove pays the step').to.deep.equal([cove]);
    AresHazards.putHazardAt(game, cove, TileType.EROSION_MILD);
    expect(card.canPlay(player, player.affordOptionsForCard(card)), 'the covered one does not').is.false;
    expect(card.unplayableReason(player)).to.deep.include({type: 'production'});
    expect(offered(), 'and is not offered').is.undefined;
  });
});
