/**
 * THE STEPS THE SCALES MADE BETWEEN TWO VIEWS (pure) — the one arithmetic of whoever tells the rating they paid: the field in the action phase
 * (`scaleStepRatingBeat`), the played card where the board is covered (`consolePlayedHero`, the opening).
 */
import {getGlobalParameterTracks} from '@/common/boards/GlobalParameterTracks';
import {BoardName} from '@/common/boards/BoardName';
import {venusStepsBetween} from '@/common/venus/venusScale';
import {GameModel} from '@/common/models/GameModel';
import {ScaleMarkerAccent} from '@/client/components/board/scaleMarkerArrival';
import {HeldGlobalParams} from '@/client/console/planetFocus';

/**
 * The Venus level whose crossing pays the track's one-time TR — the MAP's (`getGlobalParameterTracks`: 16 %; 22 % on
 * Amazonis Planitia). Its chip as the BOARD marks it (`Board.bonusZoneProps` → `claimKey` `<scale>-<step>` →
 * `data-arc-marker`, `venus-<level>`) carries the token's birth. It read the zone DEFINITION's key `v-tr-16` until
 * P89 · EE (PL-1436), which no element carries: the lookup always missed and the token silently fell back to the rim.
 */
export function venusTrBonusLevel(game: GameModel): number | undefined {
  return getGlobalParameterTracks(game.gameOptions?.boardName ?? BoardName.THARSIS).venus.find((t) => t.bonus === 'tr')?.value;
}

/** The scales whose steps pay a rating: a rail-less ocean is the tile's own beat. */
export type ScaleStepRatingAccent = Exclude<ScaleMarkerAccent, 'oceans'>;

/** One scale the response moved, with the steps it made and where it rests now. */
export type ScaleStepMove = {
  accent: ScaleStepRatingAccent;
  key: keyof HeldGlobalParams;
  steps: number;
  after: number;
};

export const SCALES: ReadonlyArray<{accent: ScaleStepRatingAccent, key: keyof HeldGlobalParams, field: keyof GameModel, unit: number}> = [
  {accent: 'temperature', key: 'temperature', field: 'temperature', unit: 2},
  {accent: 'oxygen', key: 'oxygenLevel', field: 'oxygenLevel', unit: 1},
  {accent: 'venus', key: 'venusScaleLevel', field: 'venusScaleLevel', unit: 2},
];

/** The steps a scale made — Venus walks 1 % steps above 30 % (Amazonis Planitia), the engine's own arithmetic. */
export function scaleSteps(scale: {accent: ScaleStepRatingAccent, unit: number}, from: number, to: number): number {
  return scale.accent === 'venus' ? venusStepsBetween(from, to) : (to - from) / scale.unit;
}

export type ScaleStepsMade = {
  moves: ReadonlyArray<ScaleStepMove>,
  /** The steps of them all. */
  steps: number,
  /** The Venus track's one-time TR was crossed, at `trLevel`. */
  venusBonus: boolean,
  trLevel: number | undefined,
};

/** Undefined when no scale moved, or one moved by something that is no whole number of steps. */
export function scaleStepsMade(before: GameModel, after: GameModel): ScaleStepsMade | undefined {
  const moves: Array<ScaleStepMove> = [];
  for (const scale of SCALES) {
    const a = before[scale.field];
    const b = after[scale.field];
    if (typeof a !== 'number' || typeof b !== 'number' || b <= a) {
      continue;
    }
    moves.push({accent: scale.accent, key: scale.key, steps: scaleSteps(scale, a, b), after: b});
  }
  const steps = moves.reduce((sum, move) => sum + move.steps, 0);
  if (steps <= 0 || moves.some((move) => !Number.isInteger(move.steps))) {
    return undefined;
  }
  const trLevel = venusTrBonusLevel(after);
  const venusBonus = trLevel !== undefined && typeof before.venusScaleLevel === 'number' && typeof after.venusScaleLevel === 'number' &&
    before.venusScaleLevel < trLevel && after.venusScaleLevel >= trLevel;
  return {moves, steps, venusBonus, trLevel};
}
