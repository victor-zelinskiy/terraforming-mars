import {expect} from 'chai';
import {CardName} from '../../src/common/cards/CardName';
import {TileType} from '../../src/common/TileType';
import {Units} from '../../src/common/Units';
import {cast} from '../../src/common/utils/utils';
import {AresHazards} from '../../src/server/ares/AresHazards';
import {Space} from '../../src/server/boards/Space';
import {AquiferPumping} from '../../src/server/cards/base/AquiferPumping';
import {MoholeArea} from '../../src/server/cards/base/MoholeArea';
import {Helion} from '../../src/server/cards/corporation/Helion';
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
  });
});
