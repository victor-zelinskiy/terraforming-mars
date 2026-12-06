import {AutomaCorporations} from './corps/AutomaCorporations';
import {GlobalParameter} from '../../common/GlobalParameter';
import {Board} from '../boards/Board';
import {IGame} from '../IGame';
import {AutomaTilePlacer} from './AutomaTilePlacer';
import {AutomaTurnLog} from './AutomaTurnLog';
import {marsBotOf} from './AutomaUtil';
import {botDivertsTerraforming, divertBotRaise, divertBotTerraforming} from './BotDivertedTerraforming';

/**
 * The «push the parameter that is ALMOST at a bonus» ladder, printed
 * identically on two official cards:
 *
 *  - B06 Lobbyists / B15 Venus Next Lobbyists (the random bonus deck), and
 *  - B25 Do It Right (Inventrix's corporation card, C05) — the same a/b/c
 *    options word for word; only the card's FATE and its (d) fallback differ
 *    (Lobbyists destroys itself and otherwise advances the furthest Martian
 *    parameter; Do It Right recurs forever and otherwise does nothing).
 *
 * The ladder lives here, in ONE place, because the two cards must never drift
 * apart: a rules answer about «1–2 steps away from a bonus step» has to mean
 * the same thing on both. The callers own what the ladder does not print —
 * where the card goes and what happens when nothing fires.
 *
 * The branch that fired is announced to the turn review here too (the review
 * shows the ONE resolved option, never the card's whole rule text).
 */

/** The option that fired, in the printed a/b/c order. */
export type NearBonusBranch = 'temperature' | 'oxygen' | 'venus' | 'ocean';

/** Steps left to the NEAREST bonus step / completion above the current value; undefined when complete. */
export function stepsToNextTarget(current: number, targets: ReadonlyArray<number>, stepSize: number): number | undefined {
  const ahead = targets.filter((t) => t > current);
  if (ahead.length === 0) {
    return undefined;
  }
  return (Math.min(...ahead) - current) / stepSize;
}

/** The printed bonus steps of the map's `type` track, then its completion (`game.globalParameterTracks` / `game.max`). */
function trackTargets(game: IGame, type: 'temperature' | 'oxygen' | 'venus'): Array<number> {
  return [...game.globalParameterTracks[type].map(({value}) => value), game.max[type]];
}

/** Temperature bonus steps: heat at −24/−20, the ocean at 0, completion at +8 (the standard board). */
export function temperatureStepsToTarget(game: IGame): number | undefined {
  return stepsToNextTarget(game.getTemperature(), trackTargets(game, 'temperature'), 2);
}

/** Oxygen bonus steps: the temperature raise at 8%, completion at 14% (the standard board). */
export function oxygenStepsToTarget(game: IGame): number | undefined {
  return stepsToNextTarget(game.getOxygenLevel(), trackTargets(game, 'oxygen'), 1);
}

/** Venus bonus steps: the card draw at 8%, the TR at 16%, completion at 30% (standard board). */
export function venusStepsToTarget(game: IGame): number | undefined {
  return stepsToNextTarget(game.getVenusScaleLevel(), trackTargets(game, 'venus'), 2);
}

/**
 * Resolve the FIRST possible option of the ladder, or none:
 *
 *  a. temperature 1–2 steps from a bonus step or completion → +2 steps;
 *  b. oxygen 1–2 steps away → a greenery (its own raise) + 1 more oxygen,
 *     which is the printed «places a greenery tile, raises oxygen 2 steps»;
 *  c. the THIRD option, which the caller names because the two cards print
 *     different ones: `'ocean'` — an ocean-reserved space adjacent to 2+
 *     oceans gets an ocean; `'venus'` (B15 only) — Venus 1–2 steps from a
 *     bonus step gets +2 steps.
 *
 * Returns the branch that fired, or undefined when none could — the caller
 * then runs its own printed fallback.
 */
export function pushNearestBonus(game: IGame, thirdOption: 'ocean' | 'venus'): NearBonusBranch | undefined {
  const bot = marsBotOf(game);

  const temperatureSteps = temperatureStepsToTarget(game);
  if (temperatureSteps !== undefined && temperatureSteps <= 2) {
    AutomaTurnLog.setBonusBranch(game, {key: 'Temperature near a bonus step'});
    // One ACTION, however many steps it prints: a corporation that takes it
    // over skips the whole raise (C36), and the branch still counts as the
    // one the ladder chose.
    // …and a standing law may replace it (RX35, D13): the PRINTED two steps, its M€, no «raised» line.
    if (!AutomaCorporations.replacesParameterRaise(game, GlobalParameter.TEMPERATURE) &&
        !divertBotRaise(game, GlobalParameter.TEMPERATURE, 2)) {
      game.increaseTemperature(bot, 2); // Clamped internally at completion.
      game.log('${0} raised ${1} ${2} {step|steps}', (b) => b.player(bot).globalParameter(GlobalParameter.TEMPERATURE).number(2));
    }
    return 'temperature';
  }

  const oxygenSteps = oxygenStepsToTarget(game);
  // A law that replaces the greenery needs no cell (RX35 Р5) — the branch is the ladder's all the same.
  if (oxygenSteps !== undefined && oxygenSteps <= 2 &&
      (botDivertsTerraforming(game) || game.board.getAvailableSpacesForGreenery(bot).length > 0)) {
    AutomaTurnLog.setBonusBranch(game, {key: 'Oxygen near a bonus step'});
    AutomaTilePlacer.placeGreenery(game); // Raises oxygen 1 step for the greenery.
    // …and the printed «raises oxygen» line on top of the tile is the action
    // a corporation may take over (C36). The GREENERY itself stands: no
    // printed sentence of that card lists «place a greenery tile».
    if (!AutomaCorporations.replacesParameterRaise(game, GlobalParameter.OXYGEN) &&
        !divertBotRaise(game, GlobalParameter.OXYGEN, 1)) {
      game.increaseOxygenLevel(bot, 1);
      game.log('${0} raised ${1} ${2} {step|steps}', (b) => b.player(bot).globalParameter(GlobalParameter.OXYGEN).number(1));
    }
    return 'oxygen';
  }

  if (thirdOption === 'venus') {
    const venusSteps = venusStepsToTarget(game);
    if (game.gameOptions.venusNextExtension && venusSteps !== undefined && venusSteps <= 2) {
      AutomaTurnLog.setBonusBranch(game, {key: 'Venus near a bonus step'});
      if (!AutomaCorporations.replacesParameterRaise(game, GlobalParameter.VENUS)) {
        game.increaseVenusScaleLevel(bot, 2); // Clamped internally.
        game.log('${0} raised ${1} ${2} {step|steps}', (b) => b.player(bot).globalParameter(GlobalParameter.VENUS).number(2));
      }
      return 'venus';
    }
    return undefined;
  }

  // (Only the cells the bot can pay for — `AutomaTilePlacer.oceanSpaces`, #295.)
  const oceanTarget = AutomaTilePlacer.oceanSpaces(game, bot).filter((space) =>
    game.board.getAdjacentSpaces(space).filter(Board.isOceanSpace).length >= 2);
  if (oceanTarget.length > 0) {
    AutomaTurnLog.setBonusBranch(game, {key: 'Ocean next to two oceans'});
    // This branch picks the space itself instead of going through the shared
    // placer, so it asks the same question the placer would (C36).
    if (AutomaCorporations.replacesParameterRaise(game, GlobalParameter.OCEANS) ||
        divertBotTerraforming(game, {kind: 'tile', tile: 'ocean', count: 1})) {
      return 'ocean';
    }
    const space = AutomaTilePlacer.breakTie(game, oceanTarget);
    game.addOcean(bot, space);
    return 'ocean';
  }
  return undefined;
}
