import {expect} from 'chai';
import {testGame} from '../../TestGame';
import {StrategicBasePlanning} from '../../../src/server/cards/promo/StrategicBasePlanning';
import {ColonyName} from '../../../src/common/colonies/ColonyName';
import {IGame} from '../../../src/server/IGame';
import {TestPlayer} from '../../TestPlayer';
import {assertPlaceCity} from '../../assertions';
import {assertBuildColony} from '../../colonies/coloniesAssertions';
import {runAllActions} from '../../TestingUtils';
import {cast} from '../../../src/common/utils/utils';
import {BoardName} from '../../../src/common/boards/BoardName';
import {SpaceBonus} from '../../../src/common/boards/SpaceBonus';
import {SelectColony} from '../../../src/server/inputs/SelectColony';
import {SelectSpace} from '../../../src/server/inputs/SelectSpace';

describe('StrategicBasePlanning', () => {
  let card: StrategicBasePlanning;
  let player: TestPlayer;
  let game: IGame;

  beforeEach(() => {
    card = new StrategicBasePlanning();
    // 2 players to remove an early-game solo action in the deferred actions queue.
    [game, player] = testGame(2, {
      coloniesExtension: true,
      customColoniesList: [
        // The important thing is that Europa is absent.
        ColonyName.GANYMEDE,
        ColonyName.LUNA,
        ColonyName.PLUTO,
        ColonyName.TITAN,
        ColonyName.TRITON],
    });
  });

  it('Should play', () => {
    game.deferredActions.pop();

    player.megaCredits = 100;
    card.play(player);

    // The price first, then build colony before place city
    game.deferredActions.runNext();
    expect(player.megaCredits).to.eq(97);
    assertBuildColony(player, game.deferredActions.pop()!.execute());
    assertPlaceCity(player, game.deferredActions.pop()!.execute());

    runAllActions(game);
    expect(player.megaCredits).to.eq(97);
  });

  // The engine fuzz, 2079920639: the city went to a cell whose reserved colony costs 5 M€, the purse of 5 was empty when the
  // card's own 3 M€ came — «Player does not have 3 M€», the tile on the board and the game standing.
  it('pays its 3 M€ before the city is asked: a cell the rest cannot pay for is not offered, and nothing throws', () => {
    [game, player] = testGame(2, {coloniesExtension: true, boardName: BoardName.TERRA_CIMMERIA_NOVA});
    game.deferredActions.pop();
    player.popWaitingFor();
    const dear = game.board.spaces.filter((space) => space.bonus.includes(SpaceBonus.COLONY)).map((space) => space.id);
    expect(dear, 'this board prints a colony').is.not.empty;
    for (const [purse, offered] of [[5, false], [8, true]] as const) {
      player.megaCredits = purse;
      card.play(player);
      runAllActions(game);
      cast(player.popWaitingFor(), SelectColony).cb(game.colonies.find((colony) => !colony.colonies.includes(player.id) && colony.name === ColonyName.LUNA) ?? game.colonies[0]);
      runAllActions(game);
      const cells = cast(player.popWaitingFor(), SelectSpace).spaces.map((space) => space.id);
      expect(player.megaCredits, 'the price is paid by now').to.eq(purse - 3);
      expect(dear.some((id) => cells.includes(id)), `a 5 M€ cell with ${purse - 3} left`).to.eq(offered);
      game.colonies.forEach((colony) => colony.colonies = colony.colonies.filter((owner) => owner !== player.id));
    }
  });
});
