import {expect} from 'chai';
import {IGame} from '../../../src/server/IGame';
import {TileType} from '../../../src/common/TileType';
import {runAllActions, setTemperature} from '../../TestingUtils';
import {TestPlayer} from '../../TestPlayer';
import {LavaFlowsAres} from '../../../src/server/cards/ares/LavaFlowsAres';
import {SpaceBonus} from '../../../src/common/boards/SpaceBonus';
import {SelectSpace} from '../../../src/server/inputs/SelectSpace';
import {testGame} from '../../TestGame';
import {cast} from '../../../src/common/utils/utils';
import {SpaceType} from '../../../src/common/boards/SpaceType';
import {Space} from '../../../src/server/boards/Space';
import {unplayableReasons} from '../../../src/server/models/unplayableReasons';

describe('LavaFlowsAres', () => {
  let card: LavaFlowsAres;
  let player: TestPlayer;
  let game: IGame;

  beforeEach(() => {
    card = new LavaFlowsAres();
    [game, player] = testGame(2, {aresExtension: true});
  });

  it('Should play', () => {
    card.play(player);
    runAllActions(game);
    const selectSpace = cast(player.popWaitingFor(), SelectSpace);
    const space = selectSpace.spaces[0];
    selectSpace.cb(space);

    expect(space.tile?.tileType).to.eq(TileType.LAVA_FLOWS);
    expect(space.player).to.eq(player);
    expect(game.getTemperature()).to.eq(-26);
    expect(space.adjacency).to.deep.eq({bonus: [SpaceBonus.HEAT, SpaceBonus.HEAT]});
  });

  // #267 / #268 (the engine fuzz, seed 2079010672): the card raises the temperature at once and places its tile after.
  // When that raise crosses the severe-erosion temperature (−4 °C), every mild erosion is severe before the tile's cell
  // is paid for: covering one costs 16 M€, not 8. The play's gate priced the cell at 8, the play raised the scale and the
  // tile then found no cell the seat could pay for («No available spaces») — the refused answer had moved the table.
  describe('its own raise intensifies the erosions on the volcanic cells', () => {
    let volcanic: ReadonlyArray<Space>;

    beforeEach(() => {
      [game, player] = testGame(2, {aresExtension: true, aresHazards: false});
      volcanic = game.board.getSpaces(SpaceType.LAND).filter((space) => space.volcanic === true);
      expect(volcanic.length, 'the board has volcanic cells').to.be.greaterThan(0);
      for (const space of volcanic) {
        space.tile = {tileType: TileType.EROSION_MILD, protectedHazard: false};
      }
    });

    it('the raise crosses −4 °C and the seat holds only the mild cover: not playable, and the reason names the cell', () => {
      setTemperature(game, -8);
      player.megaCredits = card.cost + 8;

      expect(player.canPlay(card)).is.false;
      expect(unplayableReasons(player, card).map((reason) => reason.type)).includes('placement');
    });

    it('the preview prices the cell as the raise will leave it: a severe erosion, 16 M€ and 2 rating', () => {
      setTemperature(game, -8);
      const cost = game.board.placementCostInfo(player, volcanic[0], {
        canAffordOptions: player.affordOptionsForCard(card), tileType: TileType.LAVA_FLOWS,
      });

      expect(cost.megacredits).eq(16);
      expect(cost.tr).deep.eq({tr: 2});
    });

    it('the seat holds the severe cover: playable, and the play pays it', () => {
      setTemperature(game, -8);
      player.megaCredits = card.cost + 16;

      expect(player.canPlay(card)).is.true;

      player.megaCredits = 16;
      card.play(player);
      runAllActions(game);
      expect(game.getTemperature()).eq(-4);
      const selectSpace = cast(player.popWaitingFor(), SelectSpace);
      expect(selectSpace.spaces.map((space) => space.id)).to.have.members(volcanic.map((space) => space.id));
      selectSpace.cb(volcanic[0]);
      runAllActions(game);
      expect(volcanic[0].tile?.tileType).eq(TileType.LAVA_FLOWS);
      expect(player.megaCredits).eq(0);
    });

    it('control: a raise that stops below −4 °C leaves the erosions mild, and the mild cover plays it', () => {
      setTemperature(game, -14);
      player.megaCredits = card.cost + 8;

      expect(player.canPlay(card)).is.true;
      expect(game.board.placementCostInfo(player, volcanic[0], {
        canAffordOptions: player.affordOptionsForCard(card), tileType: TileType.LAVA_FLOWS,
      }).megacredits).eq(8);
    });

    it('control: past the threshold the erosions are already severe, and nothing is counted twice', () => {
      setTemperature(game, -4);
      for (const space of volcanic) {
        space.tile = {tileType: TileType.EROSION_SEVERE, protectedHazard: false};
      }
      game.aresData!.hazardData.severeErosionTemperature.available = false;
      player.megaCredits = card.cost + 16;

      expect(player.canPlay(card)).is.true;
    });
  });
});
