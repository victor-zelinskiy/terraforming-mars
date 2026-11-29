/*
 * BOARD-SPACE GEOMETRY — the coordinate-space version of the Mars board
 * (mechanism D of docs/claude/console/presentation-reconciliation.md).
 *
 * A board-bound flight aims with a ONE-SHOT measure, and the board's
 * coordinate space legitimately moves under it: Planet Focus enters/exits
 * (scale up to ×4.8, transitions 680/760 ms), the fit engine re-calibrates
 * after a viewport/dock change. A flight that measured before such a move
 * lands hundreds of px off its cell. This module states the two facts every
 * such flight needs:
 *
 *   · `boardGeometryStable()` — may I MEASURE/LAUNCH right now? (injected by
 *     the board section from its own framing engine: no glide, no fit pass
 *     scheduled, focus phase parked at idle/active);
 *   · `boardSpaceEpoch()` — has the space MOVED since I measured? (bumped by
 *     the section on every stability flip — a consumer re-measures when the
 *     epoch it captured is no longer current).
 *
 * No probe registered → always stable, epoch frozen — desktop, tests and a
 * torn-down shell degrade to the historical one-shot behaviour.
 *
 * THE VERDICT IS A REACTIVE VALUE — and that is CHECKED (`reactivePredicate`, invariant 17): the probe is the section's
 * `computed` (`boardGeometryCalm`), the registration a `shallowRef`, so a wait on it is bound to its EDGE.
 */

import {reactive, shallowRef} from 'vue';
import {FlowScope, until, WaitResult} from '@/client/console/kernel/flowScope';
import {flowClock} from '@/client/console/kernel/flowClock';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {beginCeilingWait} from '@/client/console/waitGraph/ceilingWait';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {reactivePredicate} from '@/client/components/presentation/reactivityWitness';
import {BOARD_GLIDE_MAX_MS, BOARD_LONGEST_TRANSFORM_MS, BOARD_SLOW_FRAME_MS} from '@/client/console/boardGlide';

const state = reactive({epoch: 0});

type GeometryProbe = {calm: () => boolean, standing: () => string};

/** The section's verdict and its words — a REACTIVE registration (a wait that stands across it re-reads the new one). */
const probe = shallowRef<GeometryProbe | undefined>(undefined);

/**
 * THE CEILING OF A WAIT FOR A CALM BOARD (a motion ceiling — `motionCeilingMs`: scaled up with a slower setting, never
 * down): the camera's longest leg (its return, the longest transform the board runs) and the glide it starts (whose own
 * bound is `BOARD_GLIDE_MAX_MS`), then a fit pass on a slow frame. A calm that does not come inside it is a board that
 * keeps being moved — said by the ceiling line, which names the verdict's standing term.
 */
export const BOARD_GEOMETRY_CEILING_MS = BOARD_LONGEST_TRANSFORM_MS + BOARD_GLIDE_MAX_MS + BOARD_SLOW_FRAME_MS;

/**
 * The board section registers its framing verdict — a REACTIVE read (its `computed`) — and the words of what stands in
 * it (`standing`, for a ceiling line). Returns the unregister.
 */
export function registerBoardGeometryProbe(calm: () => boolean, standing: () => string = () => 'no standing lent'): () => void {
  const mine: GeometryProbe = {calm, standing};
  probe.value = mine;
  return () => {
    if (probe.value === mine) {
      probe.value = undefined;
    }
  };
}

/** May a board-bound flight measure/launch right now? */
export const boardGeometryStable = reactivePredicate('board-geometry-stable', (): boolean => {
  const registered = probe.value;
  return registered === undefined || registered.calm();
});

/** What the verdict's terms stand at, in the section's words. */
function standing(): string {
  return probe.value?.standing() ?? 'no probe';
}

/** The current coordinate-space version. Capture at measure time; a later
 *  read that differs means the measured rect is stale. */
export function boardSpaceEpoch(): number {
  return state.epoch;
}

/** The section bumps this on every stability flip (both edges — consumers
 *  re-measure on ANY move, and the settle edge is when a re-measure is
 *  worth taking). */
export function bumpBoardSpaceEpoch(): void {
  state.epoch++;
}

export type BoardGeometryWaitOptions = {
  /** The ceiling's BASE (ms) — resolved through `motionCeilingMs`. Default `BOARD_GEOMETRY_CEILING_MS`. */
  maxMs?: number,
  /** The waiter still wants the board — a REACTIVE read (it is a term of the same wait); false ends it, silently. */
  alive?: () => boolean,
  /** WHOSE wait it is — the run it serves; its end takes the wait back, silently. Default: the session. */
  owner?: FlowScope,
};

/**
 * A WAIT FOR A CALM BOARD, BOUND TO ITS EVENT (FREEZE ZERO — the box's game 3097: «a stable board coordinate space did
 * not come in 4000 ms», the board at rest in plain view the whole time). It was a hand-written poll — a frame or 50 ms,
 * `Date.now() - started >= cap`, subscribed to nothing — over a verdict that IS reactive. Now it is ONE row of its
 * waiter's wait table on the verdict's own edge (`until` — level-triggered: calm now resolves now), bounded by a motion
 * ceiling on the kernel's clock, taken back silently with its owner; its ceiling line names the term that stood.
 *
 * THE LEVEL IS READ IN THE TASK THAT ACTS: the edge wakes inside the stretch that wrote it (a frame callback clears its
 * pending pass, then arms the next glide), so the verdict is read again where the waiter resumes — a calm that is gone
 * by then is no calm, and the wait goes on inside the same bound.
 *
 * Resolves soon when already stable; never rejects.
 */
export async function waitBoardGeometryStable(opts: BoardGeometryWaitOptions = {}): Promise<void> {
  const alive = opts.alive ?? (() => true);
  if (!alive() || boardGeometryStable()) {
    return;
  }
  const owner = opts.owner ?? consoleSessionScope();
  const maxMs = motionCeilingMs(opts.maxMs ?? BOARD_GEOMETRY_CEILING_MS);
  const clock = flowClock();
  const since = clock.now();
  const firstEpoch = state.epoch;
  // A wait that has to wait is a node of the wait graph; its ceiling ending it is said (`ceilingWait.ts`).
  const node = beginCeilingWait({
    id: 'board-geometry:stable', owner: 'boardSpaceGeometry', what: 'a stable board coordinate space', maxMs,
    detail: `the board section's framing reports a move — ${standing()} · space epoch ${firstEpoch}`,
  });
  for (;;) {
    const left = maxMs - (clock.now() - since);
    const result: WaitResult<true> = left <= 0 ? {status: 'bound', afterMs: clock.now() - since} : await owner.wait(
      until('a calm board coordinate space — or its waiter gone', () => !alive() || boardGeometryStable()),
      {bound: {ms: left, quiet: 'said by the ceiling line'}});
    if (result.status === 'met') {
      if (!alive()) {
        node.end();
        return;
      }
      if (boardGeometryStable()) {
        node.met();
        return;
      }
      continue; // a calm of one stretch, gone before the waiter's turn — on, inside the same bound
    }
    if (result.status === 'bound') {
      // The epoch's travel tells a frame that kept flipping from one that never settled at all.
      node.update(`the board section's framing still in motion — ${standing()} · space epoch ${firstEpoch} → ${state.epoch}`);
      node.ceiling();
      return;
    }
    node.end(); // its owner ended first: nobody waits any more, nothing is said
    return;
  }
}

/** Full reset (tests / shell teardown). */
export function resetBoardSpaceGeometry(): void {
  probe.value = undefined;
  state.epoch = 0;
}
