import {expect} from 'chai';
import {IGame} from '../../src/server/IGame';
import {AresHazards} from '../../src/server/ares/AresHazards';
import {TileType} from '../../src/common/TileType';
import {SpaceType} from '../../src/common/boards/SpaceType';
import {Space} from '../../src/server/boards/Space';
import {TestPlayer} from '../TestPlayer';
import {testGame} from '../TestGame';
import {setOxygenLevel, setTemperature} from '../TestingUtils';
import {Phase} from '../../src/common/Phase';
import {resolutionInstanceId} from '../../src/common/parliament/ParliamentTypes';
import {DIVERTED_RESEARCH_ID} from '../../src/server/parliament/resolutions/reds/DivertedResearch';
import {seatEnacted} from '../parliament/parliamentArrange';

/*
 * THE HAZARDS A PLAY'S OWN RAISE MAKES SEVERE (#267, #268 — the engine fuzz, seed 2079010672). A card that raises a
 * scale at once and places its tile after has its cell priced at the severity the raise leaves: `madeSevereBy` reads
 * that list, read-only, and must say exactly what the engine's raise then does.
 */
describe('AresHazards.madeSevereBy — the raise a play declares, seen by its cell', () => {
  let game: IGame;
  let player: TestPlayer;
  let erosion: Space;
  let dustStorm: Space;

  function setUp(): void {
    [game, player] = testGame(2, {aresExtension: true, aresHazards: false});
    const land = game.board.getSpaces(SpaceType.LAND).filter((space) => space.tile === undefined);
    erosion = land[0];
    dustStorm = land[1];
    erosion.tile = {tileType: TileType.EROSION_MILD, protectedHazard: false};
    dustStorm.tile = {tileType: TileType.DUST_STORM_MILD, protectedHazard: false};
  }

  beforeEach(setUp);

  it('a temperature raise that reaches −4 °C makes the erosions severe; one that stops at −6 °C does not', () => {
    setTemperature(game, -8);
    expect(AresHazards.madeSevereBy(player, {temperature: 2})).deep.eq([TileType.EROSION_MILD]);
    expect(AresHazards.madeSevereBy(player, {temperature: 1})).deep.eq([]);
  });

  it('an oxygen raise that reaches 5 % makes the dust storms severe', () => {
    setOxygenLevel(game, 3);
    expect(AresHazards.madeSevereBy(player, {oxygen: 2})).deep.eq([TileType.DUST_STORM_MILD]);
    expect(AresHazards.madeSevereBy(player, {oxygen: 1})).deep.eq([]);
  });

  it('the oxygen step that raises the temperature is walked too: 8 % takes −6 °C to −4 °C', () => {
    setTemperature(game, -6);
    setOxygenLevel(game, 7);
    expect(AresHazards.madeSevereBy(player, {oxygen: 1})).to.have.members([TileType.EROSION_MILD, TileType.DUST_STORM_MILD]);
  });

  it('a threshold already spent intensifies nothing, and a lowering intensifies nothing', () => {
    setTemperature(game, -8);
    game.aresData!.hazardData.severeErosionTemperature.available = false;
    expect(AresHazards.madeSevereBy(player, {temperature: 2})).deep.eq([]);
    game.aresData!.hazardData.severeErosionTemperature.available = true;
    expect(AresHazards.madeSevereBy(player, {temperature: -2})).deep.eq([]);
    expect(AresHazards.madeSevereBy(player, undefined)).deep.eq([]);
  });

  it('a raise a standing law replaces (Diverted Research, RX35) moves nothing, and intensifies nothing', () => {
    [game, player] = testGame(2, {aresExtension: true, aresHazards: false, turmoilReduxExpansion: true, coloniesExtension: true});
    game.phase = Phase.ACTION;
    const cell = game.board.getSpaces(SpaceType.LAND).filter((space) => space.tile === undefined)[0];
    cell.tile = {tileType: TileType.EROSION_MILD, protectedHazard: false};
    setTemperature(game, -8);
    expect(AresHazards.madeSevereBy(player, {temperature: 2}), 'control: no law yet').deep.eq([TileType.EROSION_MILD]);

    seatEnacted(game.parliament!, resolutionInstanceId(DIVERTED_RESEARCH_ID, 0));
    expect(AresHazards.madeSevereBy(player, {temperature: 2})).deep.eq([]);
    game.increaseTemperature(player, 2);
    expect(game.getTemperature(), 'the engine agrees: the law took the step').eq(-8);
    expect(cell.tile?.tileType).eq(TileType.EROSION_MILD);
  });

  it('a game with no Ares has no hazards to intensify', () => {
    [game, player] = testGame(2);
    setTemperature(game, -8);
    expect(AresHazards.madeSevereBy(player, {temperature: 2})).deep.eq([]);
  });

  // IT SAYS EXACTLY WHAT THE ENGINE'S RAISE THEN DOES, over every start and every raise — one row per starting
  // temperature (42 games each: the whole grid in one row was 378 games, 1.2 s of mocha's 2 s on CI), and a last row
  // that the grid reached both sides of both thresholds.
  // (The steps the engine's own raises take — `Game.increaseTemperature` / `increaseOxygenLevel`.)
  const RAISES: ReadonlyArray<{temperature?: 1 | 2 | 3, oxygen?: 1 | 2}> = [
    {temperature: 1}, {temperature: 2}, {temperature: 3}, {oxygen: 1}, {oxygen: 2}, {temperature: 2, oxygen: 1},
  ];
  const TEMPERATURES = [-14, -12, -10, -8, -6, -4, 4, 6, 8];
  const OXYGENS = [0, 3, 4, 6, 7, 13, 14];
  const grid = {compared: 0, fired: 0};
  const intensified = (): Array<TileType> => [
    ...(erosion.tile?.tileType === TileType.EROSION_SEVERE ? [TileType.EROSION_MILD] : []),
    ...(dustStorm.tile?.tileType === TileType.DUST_STORM_SEVERE ? [TileType.DUST_STORM_MILD] : []),
  ];
  for (const temperature of TEMPERATURES) {
    it(`it says exactly what the engine's raise then does — from ${temperature} °C, every oxygen, every raise`, () => {
      for (const oxygen of OXYGENS) {
        for (const raise of RAISES) {
          setUp();
          setTemperature(game, temperature);
          setOxygenLevel(game, oxygen);
          const promised = AresHazards.madeSevereBy(player, raise);
          // The order `Executor.execute` runs a declared `global`: the temperature, then the oxygen.
          if (raise.temperature !== undefined) {
            game.increaseTemperature(player, raise.temperature);
          }
          if (raise.oxygen !== undefined) {
            game.increaseOxygenLevel(player, raise.oxygen);
          }
          const label = `from ${temperature} °C / ${oxygen} %, raise ${JSON.stringify(raise)}`;
          expect([...promised].sort(), label).deep.eq(intensified().sort());
          grid.compared++;
          grid.fired += promised.length > 0 ? 1 : 0;
        }
      }
    });
  }

  it('the grid above reached both sides of both thresholds — a projection that always said «nothing» would fail it', () => {
    expect(grid.compared).eq(TEMPERATURES.length * OXYGENS.length * RAISES.length);
    expect(grid.fired).to.be.greaterThan(20);
  });
});
