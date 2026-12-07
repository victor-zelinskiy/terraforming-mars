/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A BOX STANDING STILL — «where does this element stand, once it has stopped moving?» — as ONE wait of the flow
 * kernel (FREEZE ZERO, stage 3: every wait bounded and owned, statically).
 *
 * A flight measures its source and its destination before it takes off: the deck's top card, a slot of the reveal, a
 * printed icon, a berth, a stop of the hydro track. A box still being laid out (a fit pass solving, a stage entering)
 * is somewhere it only passes through, so the measure waits until two looks agree. Five layers each carried their own
 * copy of that loop: a promise made by hand whose look re-armed itself on `probeTick` forty times, owned by nobody. A
 * scene torn down or a layer that left kept looking for up to two seconds, then handed its rect to a flow that was
 * already gone.
 *
 * Now the measure is a row of the kernel's wait table, under the OWNER the caller names (the scene's scope, the run of
 * the flight, the layer's own scope). It is bounded, and it ends AT ONCE, with nothing, when that owner ends.
 *
 * THE RULE — two consecutive looks agree on the box's rounded left / top / width, and each look saw a box larger than
 * `minPx` on both sides. The looks are taken by `polled`: the first when the wait is armed, then one every
 * `STABLE_RECT_LOOK_MS` on the KERNEL's clock, each in a timer task of its own. So the two looks that agree are never
 * one read taken twice. They stand on two different instants of the kernel's clock, at least a look apart, with the
 * rest of the page's work between them: a fit that solves over a flush, a task or a frame shows its move to the next
 * look, and two looks inside one step of a fit (one synchronous stretch) cannot happen. What this does NOT claim (the
 * PLAN's stage 3 entry of 2026-12-01, still open): on a page whose frames come slower than a look, both looks can fall
 * between two paints of a tween or a transition that is still moving the box. That cure (looks that agree ACROSS a
 * painted frame while anything can move the box) is not built here.
 *
 * THE END — met: the rect of the second of the agreeing looks. The bound (`STABLE_RECT_LOOKS` looks — the copies' own
 * two seconds): the last look's rect when that look saw a box, otherwise nothing — or nothing at all, for a caller
 * whose rule is that a box that never stood still is no box (`atBound: 'nothing'` — the cards' exit: an unstable slot
 * is answered by the honest dive, never a flight to a place the box only passed through). The owner ended, or had
 * already ended: nothing, at once. The caller decides what nothing means (a degraded scene, no flight); the measure
 * never throws and never stands longer than its bound.
 *
 * SEVERAL BOXES AT ONCE (`stableRects`) — the same rule over a set of boxes the caller measures itself: a carry that
 * flies several objects into a surface still laying itself out, measured without their own pins (`surfaceMotionDirector`
 * — the carried anchors). Every box of a look must be a box, and two consecutive looks agree on all of them; the bound
 * is the caller's count of looks.
 */
import {FlowScope, polled} from '@/client/console/kernel/flowScope';
import {PROBE_TICK_FALLBACK_MS} from '@/client/console/probeTick';

/** One look at the box: the probe tick's own fallback cadence — the measure no longer depends on a painted frame. */
export const STABLE_RECT_LOOK_MS = PROBE_TICK_FALLBACK_MS;
/** How many looks the measure takes before it settles for what it has (the bound is this many looks of the clock). */
export const STABLE_RECT_LOOKS = 40;
/** The default: a side of this many pixels or fewer is no box yet (a node collapsed, a fold in flight). */
const DEFAULT_MIN_PX = 2;

export type StableRectOptions = {
  /** A side of this many pixels or fewer is no box yet (default 2). */
  minPx?: number,
  /**
   * What the BOUND hands over: the last look's box when that look saw one (`'last'`, the default), or nothing
   * (`'nothing'` — two looks never agreed, so there is no box to fly to).
   */
  atBound?: 'last' | 'nothing',
};

/** The left / top / width of a look, rounded — what «it moved» compares. */
function sigOf(r: DOMRect): string {
  return `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}`;
}

/** A look that saw what it looks for: what «it moved» compares, and what the measure hands over. */
type Look<T> = {sig: string, value: T};

/**
 * THE ONE RULE, as a wait of `owner`: `look` is taken on the kernel's clock, every `STABLE_RECT_LOOK_MS`; the wait is
 * met by the second of two consecutive looks that saw something and agree on it. Bounded by `looks` looks; over at once
 * (`undefined`) when the owner ends.
 */
async function standingStill<T>(
  owner: FlowScope, what: string, look: () => Look<T> | undefined, looks: number, atBound: 'last' | 'nothing' | undefined,
): Promise<T | undefined> {
  /** The last look's signature ('' — it saw nothing). */
  let last = '';
  /** What the last look saw, when it saw something: what the bound hands over. */
  let latest: T | undefined;
  const result = await owner.wait(polled(what, () => {
    const seen = look();
    latest = seen?.value;
    const sig = seen === undefined ? '' : seen.sig;
    const agreed = seen !== undefined && sig === last;
    last = sig;
    return agreed ? seen.value : undefined;
  }, STABLE_RECT_LOOK_MS), {
    bound: {
      ms: looks * STABLE_RECT_LOOK_MS,
      quiet: 'a box that never stands still is measured where the last look saw it — the caller degrades on nothing',
    },
  });
  switch (result.status) {
  case 'met': return result.value;
  case 'bound': return atBound === 'nothing' ? undefined : latest;
  default: return undefined;
  }
}

/**
 * The rect of the element `read` names once two consecutive looks agree on it, as a wait of `owner`. Bounded by
 * `STABLE_RECT_LOOKS` looks; over at once (`undefined`) when the owner ends. `what` names the row in the wait table.
 */
export function stableRect(
  owner: FlowScope, what: string, read: () => HTMLElement | null | undefined, options: StableRectOptions = {},
): Promise<DOMRect | undefined> {
  const minPx = options.minPx ?? DEFAULT_MIN_PX;
  return standingStill(owner, what, () => {
    const el = read();
    const r = el === null || el === undefined ? undefined : el.getBoundingClientRect();
    return r !== undefined && r.width > minPx && r.height > minPx ? {sig: sigOf(r), value: r} : undefined;
  }, STABLE_RECT_LOOKS, options.atBound);
}

/**
 * The boxes `measure` reads once two consecutive looks agree on every one of them, as a wait of `owner` — each box
 * larger than `minPx` on both sides (a look with one box that is not a box saw nothing). Bounded by `looks` looks
 * (`STABLE_RECT_LOOKS` by default); over at once (`undefined`) when the owner ends. `what` names the row.
 */
export function stableRects(
  owner: FlowScope, what: string, measure: () => ReadonlyArray<DOMRect>, options: StableRectOptions & {looks?: number} = {},
): Promise<ReadonlyArray<DOMRect> | undefined> {
  const minPx = options.minPx ?? DEFAULT_MIN_PX;
  return standingStill(owner, what, () => {
    const rects = measure();
    return rects.length > 0 && rects.every((r) => r.width > minPx && r.height > minPx) ? {sig: rects.map(sigOf).join('|'), value: rects} : undefined;
  }, options.looks ?? STABLE_RECT_LOOKS, options.atBound);
}
