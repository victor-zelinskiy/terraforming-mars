import {expect} from 'chai';
import {IGame} from '../../src/server/IGame';
import {AresHazards} from '../../src/server/ares/AresHazards';
import {TileType} from '../../src/common/TileType';
import {BoardName} from '../../src/common/boards/BoardName';
import {cast} from '../../src/common/utils/utils';
import {PlaceOceanTile} from '../../src/server/deferredActions/PlaceOceanTile';
import {SelectSpace} from '../../src/server/inputs/SelectSpace';
import {TestPlayer} from '../TestPlayer';
import {testGame} from '../TestGame';
import {addOcean, runAllActions} from '../TestingUtils';
import {AresTestHelper} from './AresTestHelper';

/*
 * A RANDOM HAZARD ON A MAP WITH NO FREE LAND (FREEZE ZERO, stage 5 — the engine fuzz of the search pass on `f3ff215547`,
 * seed 1400020255 of space 2: Vastitas Borealis, Ares, MarsBot; issues #250, #251).
 *
 * An ocean past the threshold drops two erosions, and with no free land cell the placement THREW, in the middle of
 * somebody's ocean: the tile was down and the rating paid, the rest of the move was not, and the event stayed unfired,
 * so every later ocean threw again. MarsBot's turn failed twice, then the player's Aquifer did, and the game could
 * not go on.
 *
 * A hazard that has nowhere to stand is not placed: no card is drawn for it, the event is spent, and the journal says
 * what did not happen.
 */
describe('AresHazards — a random hazard where no land is free', () => {
  let game: IGame;
  let player: TestPlayer;

  beforeEach(() => {
    [game, player] = testGame(2, {aresExtension: true, aresHazards: true});
    addOcean(player);
    addOcean(player);
  });

  /** Every free land cell gets a greenery but the first `left` of them (the cells random placement counts over). */
  function fillLand(left: number): void {
    game.board.spaces
      .filter((space) => game.board.canPlaceTile(space) && space.player === undefined)
      .slice(left)
      .forEach((space) => {
        space.tile = {tileType: TileType.GREENERY};
        space.player = player;
      });
  }
  const erosions = (): number => {
    const tiles = AresTestHelper.byTileType(AresTestHelper.getHazards(player));
    return (tiles.get(TileType.EROSION_MILD) ?? []).length + (tiles.get(TileType.EROSION_SEVERE) ?? []).length;
  };
  const said = (message: string): number => game.gameLog.filter((line) => line.message === message).length;

  it('control — with two free cells both erosions are placed, as ever: a card drawn for each, and nothing else said', () => {
    fillLand(2);
    const discarded = game.projectDeck.discardPile.length;
    addOcean(player);
    expect(erosions()).to.eq(2);
    expect(game.projectDeck.discardPile.length - discarded, 'a card for each').to.eq(2);
    expect(said('Planetary event: erosions appear on the surface.')).to.eq(1);
    expect(said('No free land is left for the second erosion tile.')).to.eq(0);
  });

  it('no free land: the ocean is placed, nothing throws, no card is drawn, the event is spent, and the journal says so', () => {
    fillLand(0);
    const discarded = game.projectDeck.discardPile.length;
    const oceans = game.board.getOceanSpaces().length;
    expect(() => addOcean(player)).to.not.throw();
    expect(game.board.getOceanSpaces().length, 'the ocean is on the board').to.eq(oceans + 1);
    expect(erosions()).to.eq(0);
    expect(game.projectDeck.discardPile.length, 'no card is drawn for a tile nobody places').to.eq(discarded);
    const constraint = game.aresData!.hazardData.erosionOceanCount;
    expect(constraint.available, 'the event is spent').to.eq(false);
    expect(constraint.triggeredByColor).to.eq(player.color);

    const root = game.gameLog.find((line) => line.message === 'Planetary event: erosions would appear, but the map has no free land.');
    expect(root?.category, 'a planetary event of the journal').to.eq('planetary-event');
    expect(root?.role).to.eq('root-action');
    expect(said('Planetary event: erosions appear on the surface.'), 'and nothing else is claimed').to.eq(0);

    expect(() => addOcean(player), 'the next ocean').to.not.throw();
    expect(said('Planetary event: erosions would appear, but the map has no free land.'), 'the event happens once').to.eq(1);
  });

  it('one free cell: one erosion is placed, and the journal names the one that is not', () => {
    fillLand(1);
    const discarded = game.projectDeck.discardPile.length;
    addOcean(player);
    expect(erosions()).to.eq(1);
    expect(game.projectDeck.discardPile.length - discarded, 'one card, for the one tile').to.eq(1);
    expect(said('Planetary event: erosions appear on the surface.')).to.eq(1);
    expect(said('No free land is left for the second erosion tile.')).to.eq(1);
    expect(game.aresData!.hazardData.erosionOceanCount.available).to.eq(false);
  });

  // THROUGH THE SEAT'S OWN ANSWER. A throw here used to leave the ocean and the rating, and put the SAME question back:
  // one answer was an ocean, and the next one could be another.
  it('answered by the seat: one ocean for one answer, its rating once, and the question is answered', () => {
    fillLand(0);
    game.defer(new PlaceOceanTile(player));
    runAllActions(game);
    const asked = cast(player.getWaitingFor(), SelectSpace);
    const oceans = game.board.getOceanSpaces().length;
    const rating = player.terraformRating;
    player.process({type: 'space', spaceId: asked.spaces[0].id});
    runAllActions(game);
    expect(game.board.getOceanSpaces().length).to.eq(oceans + 1);
    expect(player.terraformRating).to.eq(rating + 1);
    expect(player.getWaitingFor(), 'the question is answered').to.not.eq(asked);
  });

  it('the cell the nomads stand on is no free land', () => {
    fillLand(1);
    const free = game.board.spaces.find((space) => game.board.canPlaceTile(space) && space.player === undefined)!;
    game.nomadSpace = free.id;
    expect(() => addOcean(player)).to.not.throw();
    expect(erosions()).to.eq(0);
    expect(free.tile, 'their cell stays theirs').to.eq(undefined);
    expect(AresHazards.spacesForRandomHazard(game)).to.deep.eq([]);
  });

  // THE OTHER TWO ROADS that count over free land run at the SET-UP: the first dust storms and the solo game's neutral
  // cities (`GameSetup`, whose own filter still throws when nothing fits). Every board keeps far more free land than
  // either takes, so they cannot run out.
  it('the set-up never runs out: every board, with one to five seats, keeps plenty of free land after it', () => {
    const left: Array<string> = [];
    for (const boardName of Object.values(BoardName)) {
      for (const seats of [1, 2, 3, 4, 5] as const) {
        const [table] = testGame(seats, {boardName, aresExtension: true, aresHazards: true}, `-${boardName}-${seats}`);
        const free = AresHazards.spacesForRandomHazard(table).length;
        if (free < 20) {
          left.push(`${boardName}, ${seats} seat(s): ${free}`);
        }
      }
    }
    expect(left, 'boards with little free land after the set-up').to.deep.eq([]);
  }).timeout(20_000);

  it('a random hazard with nowhere to stand places nothing and draws nothing (what the extreme variant asks)', () => {
    fillLand(0);
    const discarded = game.projectDeck.discardPile.length;
    expect(AresHazards.randomlyPlaceHazard(game, TileType.DUST_STORM_MILD, 'top')).to.eq(undefined);
    expect(game.projectDeck.discardPile.length).to.eq(discarded);
  });
});
