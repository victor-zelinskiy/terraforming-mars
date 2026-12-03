/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE BOARD GLIDES — «the planet's transform is in flight» is a FACT WITH A LIFETIME, never a flag a loop forgets
 * (FREEZE ZERO, issue #198 — `scene-transition/hold-bound/board-fit` under the boot curtain, CI game 630; the box's
 * game 3097 on `74910b95e2` — `wait-graph/ceiling/board-geometry:stable`).
 *
 * Every fit that moves the planet (a resize, a calibration fold, the camera's focus and its return) starts a CSS
 * transition of `.board-cont`'s transform, and nothing may measure the board until that transform has PAINTED at its
 * target (a timer describes the intended duration, not the compositor's progress: on a busy 4K frame the calibration
 * once folded the same offset again and again — 82 px → 160 px → … → 4 300 px). So the section looks at the painted
 * box on every frame until two looks in a row read it at the target.
 *
 * That look used to guard a bare flag lowered in ONE place — inside the look — and the look stopped SILENTLY on a
 * hidden stage («a v-show section handoff is not a geometry frame — scheduleFit resumes it») or with no board in the
 * stage, its flag left up. The resume it promised was one branch of the stage's ResizeObserver and the placement's
 * rising edge. Game 3097: the camera started for the viewer's own placement, A «Вернуться к заседанию» restored a
 * parked sitting (the board `display: none`) and the sitting yielded back in the next reaction — one 1.36 s frame of a
 * ×3 page; the look read a 0×0 stage and paused; the observer saw the same box before and after and said nothing. The
 * board stood at rest in plain view while its verdict said «moving»: another seat's landing waited on it for its whole
 * four-second ceiling, holding the presentation — and the one reaction that would have resumed the look (the viewer's
 * own placement coming alive) was held by that very landing.
 *
 * THE LAW — A GLIDE HAS AN OWNER THAT ENDS IT, ON EVERY ROAD:
 *  · it IS a scope (`task:board-glide#n`, a child of the section's own) — its flag is the scope's life: whatever ends
 *    the scope lowers it, the section's unmount included;
 *  · its look is ONE frame loop of that scope (`everyFrame` — a row of the wait table for the glide's whole life):
 *    a glide that stands is a glide somebody is looking at, by construction;
 *  · a look that cannot measure ENDS the glide BY NAME — never a silent return. A hidden stage (`off-stage`): an
 *    element taken out by `display: none` has no transition left (the forced style read that saw it hidden cancelled
 *    it) and comes back painted at its target — the board is at rest; what the rest owed is the owner's to re-ask
 *    when the stage is back (`rested`). No board in the stage (`no-board`): nothing is in flight that anyone could
 *    measure;
 *  · it is BOUNDED: past the longest transform the board runs and the looks that read it at rest on a slow frame, the
 *    transition has had its whole time — the glide ends (`bound`). Its line is SAID (the ceiling primitive) only when
 *    the page PAINTED the looks the bound is counted in — the transform's whole time and then at least
 *    `BOARD_GLIDE_STABLE_LOOKS` looks that never read the target: a look that runs and cannot read where the board is
 *    (the Moon's two boards — they stood for the whole game before, PLAN's frontier entry; now they cost one named
 *    bound per glide). A page that painted fewer — hidden, behind another window, starved — gave the transform no
 *    frames to judge: its bound ends the glide QUIETLY (every bound is measured on the clock of the thing it bounds —
 *    `kernel/frameWitness.ts`; the pass it owes is a frame callback, it waits for the paint by itself). What is counted
 *    is the looks that MISSED: a page that painted the board AT its target and then no confirming look before the
 *    bound gave the confirmation no frame — a look that read the target is the board at rest, never the look's defect
 *    (the box's run of 2026-12-02: `2 looks, 2 past the transform's time, 1 at target`, said as «did not come»);
 *  · what the end owes (a calibration pass at rest) is asked BEFORE the flag falls, so a waiter on the calm verdict
 *    never reads a calm between the glide's end and the pass it starts — and the flag falls whatever that ask does
 *    (an owner that throws ends the glide all the same: the flag is the scope's life, never the callback's).
 *
 * Guards: `tests/client/console/boardGlide.spec.ts` (the property — after every step of a random walk of looks, arms,
 * ends and bounds: a standing glide has its look in the wait table, and no glide outlives its bound) and
 * `tests/client/components/console/boardGlideRoads.spec.ts` (the section's roads L1 · L2 · L3, the bound, the cycle).
 */
import {shallowRef} from 'vue';
import {FlowScope, waitTable} from '@/client/console/kernel/flowScope';
import {flowClock} from '@/client/console/kernel/flowClock';
import {beginCeilingWait, CeilingWait} from '@/client/console/waitGraph/ceilingWait';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';

/** What ONE look at the board saw. */
export type BoardGlideLook =
  /** The stage or its board has no box — a section owns the screen (`v-show`), or nothing is laid out yet. */
  | {kind: 'off-stage', words: string}
  /** No stage, or no `.board-cont` in it. */
  | {kind: 'no-board', words: string}
  /** The board's painted transform, read against its target. */
  | {kind: 'painted', atTarget: boolean, words: string};

/** How a glide ended — handed to its owner, who knows what the rest owes. */
export type BoardGlideEnd = 'at-target' | 'off-stage' | 'no-board' | 'bound';

/** Two looks in a row at the target: the transform has PAINTED there (one look can be the frame before the last). */
export const BOARD_GLIDE_STABLE_LOOKS = 2;
/**
 * The longest transform the board runs — the camera's return (`PLANET_FOCUS_EXIT_MS`, `console.less` § PLANET FOCUS:
 * 680 ms in, 760 ms back, 300 ms for every other fit). A spec keeps the two equal.
 */
export const BOARD_LONGEST_TRANSFORM_MS = 760;
/** A slow frame — CI's 4K software renderer paints a frame in ~0.8 s under a heavy board. */
export const BOARD_SLOW_FRAME_MS = 820;
/** THE GLIDE's BOUND (a motion ceiling — scaled up with a slower setting, never down): the transform and the looks that read it at rest. */
export const BOARD_GLIDE_MAX_MS = BOARD_LONGEST_TRANSFORM_MS + BOARD_GLIDE_STABLE_LOOKS * BOARD_SLOW_FRAME_MS;

export type BoardGlideOptions = {
  /** The section's own scope — the glide is its child and ends with it. */
  owner: FlowScope,
  /** One look at the board (the section has the DOM). */
  look: () => BoardGlideLook,
  /** The glide ended — told BEFORE its flag falls (what the rest owes is asked while the board still reads «moving»). */
  rested: (end: BoardGlideEnd) => void,
};

export type BoardGlide = {
  /** REACTIVE: the board's transform is in flight. */
  gliding(): boolean,
  /** A write moved the transform: a glide starts — or, standing, starts its count and its bound over. */
  arm(): void,
  /** In words — the boot curtain's standing and the geometry ceiling's line. */
  standing(): string,
};

/** The glide's look — the one row of the wait table a standing glide has (its frame loop). */
export const BOARD_GLIDE_LOOK = 'the board transform — the next look at its target';

export function createBoardGlide(options: BoardGlideOptions): BoardGlide {
  const current = shallowRef<FlowScope | undefined>(undefined);
  let atTarget = 0;
  let looks = 0;
  /** Looks taken once the transform has had its whole time since the last write. */
  let looksPast = 0;
  /** …of them, the looks that did NOT read the target — what the bound's line is counted in. */
  let missesPast = 0;
  let armedAt = 0;
  let last = 'none yet';
  let ended = 'none yet';
  let node: CeilingWait | undefined;
  let cancelBound: () => void = () => {};

  const finish = (scope: FlowScope, end: BoardGlideEnd, words: string): void => {
    if (current.value !== scope || scope.ended !== undefined) {
      return;
    }
    ended = words === '' ? end : `${end}: ${words}`;
    const told = node;
    node = undefined;
    if (end === 'at-target') {
      told?.met();
    } else if (end === 'bound' && missesPast >= BOARD_GLIDE_STABLE_LOOKS) {
      // The page painted the looks the bound is counted in, and they MISSED the target: the look's own defect — said.
      told?.update(`${looks} looks, ${looksPast} past the transform's time, ${missesPast} of them off target, ${atTarget} at target, last: ${last}`);
      told?.ceiling();
    } else {
      // (…a bound on a page that did not paint those looks owes no line: it gave the transform no frames to judge — nor
      // one that painted the board AT its target with no frame left to confirm it.)
      told?.end();
    }
    // WHAT THE REST OWES IS ASKED WHILE THE BOARD STILL READS «MOVING» — then the flag falls with the scope, whatever
    // the ask did: an owner that throws ends the glide all the same (the flag is the scope's life, never the callback's).
    try {
      options.rested(end);
    } finally {
      scope.end();
    }
  };

  const restartBound = (scope: FlowScope): void => {
    cancelBound();
    const maxMs = motionCeilingMs(BOARD_GLIDE_MAX_MS);
    node?.end();
    armedAt = flowClock().now();
    looksPast = 0;
    missesPast = 0;
    node = beginCeilingWait({
      id: 'board-glide:at-target', owner: 'ConsoleBoardSection', what: 'the board transform painted at its target', maxMs,
      detail: `the planet glides to a new framing · look ${looks}`,
    });
    cancelBound = scope.after(maxMs, 'the board glide\'s bound — the transform has had its whole time', () => finish(scope, 'bound', last));
  };

  const tick = (scope: FlowScope): boolean => {
    if (current.value !== scope) {
      return false;
    }
    let seen: BoardGlideLook;
    try {
      seen = options.look();
    } catch (error) {
      // A look that THROWS cannot measure either: the glide ends by name (the loop's own anomaly line still says why).
      finish(scope, 'no-board', 'the look threw');
      throw error;
    }
    looks++;
    const past = flowClock().now() - armedAt >= motionMs(BOARD_LONGEST_TRANSFORM_MS);
    if (past) {
      looksPast++;
    }
    last = seen.words;
    if (seen.kind !== 'painted') {
      finish(scope, seen.kind, seen.words);
      return false;
    }
    if (past && !seen.atTarget) {
      missesPast++;
    }
    atTarget = seen.atTarget ? atTarget + 1 : 0;
    if (atTarget >= BOARD_GLIDE_STABLE_LOOKS) {
      finish(scope, 'at-target', '');
      return false;
    }
    return true;
  };

  /** Is the glide's look standing in the wait table — read off the table, never assumed. */
  const lookStands = (scope: FlowScope): boolean => waitTable().some((row) => row.owner === scope.id && row.what === BOARD_GLIDE_LOOK);

  return {
    gliding: () => current.value !== undefined,
    arm: () => {
      atTarget = 0;
      const standing = current.value;
      if (standing !== undefined && standing.ended === undefined) {
        restartBound(standing);
        return;
      }
      looks = 0;
      const scope = options.owner.open('task', 'board-glide');
      if (scope.ended !== undefined) {
        return; // asked of a section that is gone: nothing glides there
      }
      current.value = scope;
      scope.defer(() => {
        // The owner's end (the section unmounted) — or the glide's own: the flag IS this scope's life.
        cancelBound();
        cancelBound = () => {};
        node?.end();
        node = undefined;
        if (current.value === scope) {
          current.value = undefined;
        }
      });
      scope.everyFrame(BOARD_GLIDE_LOOK, () => tick(scope));
      restartBound(scope);
    },
    standing: () => {
      const scope = current.value;
      return scope === undefined ?
        `glide off (last: ${ended})` :
        `glide on, ${atTarget} at target, ${looks} looks (${looksPast} past the transform's time), ` +
          `${lookStands(scope) ? 'looking every frame' : 'NOT looking'}, last: ${last}`;
    },
  };
}
