/**
 * THE MOTION CLOCK OF A UNIT SPEC — both clocks the client runs on, under the spec's hand (FLAKE ZERO; the law:
 * `.claude/rules/tests.md` § Traps, «A CLIENT TIMER IS AN OWNED WAIT OF THE FLOW KERNEL — a unit spec drives the
 * KERNEL'S clock»).
 *
 * The client keeps TWO clocks: the flow kernel's (`flowClock` — every `after`, `span`, bound and painted frame) and
 * GSAP's (every tween, timeline and `motionBeat` / `motionNet` — `session/sessionWaits.ts` § THE MOTION CLOCK). A
 * surface whose phrase chains both — a park tween the kernel waits on, a flight that measures its target frame by
 * frame, a stamp beat — cannot be driven by the kernel's manual clock alone: its tween would still run on the wall
 * clock. A wall-clock sleep over the whole phrase («3 200 ms covers it») reads the state at a moment the machine chose,
 * and on a loaded runner the phrase is not over yet.
 *
 * `installMotionClock()` takes BOTH: the kernel gets a manual clock, and GSAP's ticker stops rendering its root
 * timeline (`gsap.updateRoot` leaves the ticker's listeners — GSAP's own documented way to drive the root by hand).
 * `advance(ms)` moves them TOGETHER, frame by frame (16 ms — the manual clock's frame): the kernel's timers and frames
 * due in the frame fire, GSAP's root renders at the same time (`gsap.updateRoot` — the very render the ticker makes,
 * so a pause of the root by the spec still stands), GSAP's ticker listeners hear one frame, and one macrotask lets every
 * promise chain and Vue's scheduler settle before the next frame. Nothing moves between two calls — wall time with no
 * `advance` moves no phase.
 *
 * `uninstall()` gives both back, and GSAP's root goes on from where THIS clock left it (its start is re-based on the
 * ticker), so a later spec never sees the root jump back over the time this one advanced.
 *
 * ⚠ What the clock does NOT move: the frame of GSAP's ticker is stamped by GSAP from the WALL (`gsap.ticker.time`, the
 * `time` and `deltaTime` a ticker listener is handed). A listener that COUNTS frames (`gsap.ticker.frame`) hears this
 * clock's frames; one that measures a duration off `ticker.time` reads the wall — no duration check is written against
 * it. The same holds for a module that reads `performance.now()` / `Date.now()` itself: the row stands that clock
 * (`commitArrival.spec`'s `withClock`), or the claim is about the wall and keeps its sleep.
 */
import {expect} from 'chai';
import {gsap} from 'gsap';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';

/** One frame of the motion clock — the manual flow clock's (`advance(16)` paints once). */
export const MOTION_FRAME_MS = 16;

/** GSAP's ticker rate in the unit runner: GSAP's own default — the product's cap is applied by `main.ts` only. */
const UNIT_RUNNER_TICKER_FPS = 240;

export type MotionClock = {
  /** The kernel's manual clock (what stands armed: `flow.pending()`). */
  readonly flow: ManualFlowClock,
  /** Moves both clocks `ms` forward, frame by frame, settling the promise chains after every frame. */
  advance(ms: number): Promise<void>,
  /**
   * Moves both clocks frame by frame until `reached()` holds — at most `maxMs` of them; past that the row fails naming
   * `what` («never came»). Resolves with the motion time it took.
   */
  until(reached: () => boolean, what: string, maxMs?: number): Promise<number>,
  /**
   * Moves both clocks frame by frame until `phrase` settles — at most `maxMs` of them (a phrase that waits on a frame or
   * a timer never settles while the clocks stand). Resolves with its value; its rejection is the row's.
   */
  drive<T>(phrase: Promise<T>, what: string, maxMs?: number): Promise<T>,
  /** The motion time since the install (the kernel's manual clock — inside a timer's callback, the time it fell due). */
  now(): number,
  /** Gives both clocks back (idempotent). */
  uninstall(): void,
};

/** One macrotask: every microtask chain (a promise's `then`, Vue's scheduler) settles before it. */
function settleTasks(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

export type MotionClockOptions = {
  /**
   * The page's own `performance.now()` follows the clock too — for a module that steps its motion by it (the hand
   * reveal's episode driver measures each step off it). Given back at `uninstall()`.
   */
  pageNow?: boolean,
};

/** `performance.now()` read off the manual clock from `t0` (the page's now at the install) — the page's own descriptor back after. */
function standPageNow(flow: ManualFlowClock): () => void {
  const own = Object.getOwnPropertyDescriptor(performance, 'now');
  const t0 = performance.now();
  Object.defineProperty(performance, 'now', {configurable: true, writable: true, value: () => t0 + flow.now()});
  return () => {
    if (own === undefined) {
      delete (performance as unknown as {now?: unknown}).now;
    } else {
      Object.defineProperty(performance, 'now', own);
    }
  };
}

export function installMotionClock(options: MotionClockOptions = {}): MotionClock {
  const flow = createManualClock(0);
  setFlowClock(flow);
  const givePageNowBack = options.pageNow === true ? standPageNow(flow) : undefined;
  const root = gsap.globalTimeline;
  gsap.ticker.remove(gsap.updateRoot);
  // The ticker renders the root at `ticker time − root start`; this clock renders it at its own time on that scale.
  const base = root.startTime() + root.rawTime();
  // THE TICKER NEVER SLEEPS UNDER THIS CLOCK. GSAP's own render puts the ticker to sleep when the root has nothing
  // running and the ticker few listeners — and with its render taken off the ticker, it would on this clock's frames;
  // then the `add` that gives the render back WAKES it, and a wake reads `requestAnimationFrame` as it stands at that
  // moment: a suite's polyfill, gone by the next suite, left GSAP's `sleep()` calling a `cancelAnimationFrame` that no
  // longer existed (the whole client suite, 2026-12-06 — `Uncaught TypeError … is not a function` ended the run).
  const autoSleep = gsap.config().autoSleep;
  gsap.config({autoSleep: 0});
  let installed = true;

  async function frame(ms: number): Promise<void> {
    flow.advance(ms);
    gsap.updateRoot(base + flow.now() / 1000);
    // A frame of GSAP's ticker: its listeners (a frame observer, a read pass) hear it — the root's render is no longer
    // one of them, this clock made it above.
    gsap.ticker.tick();
    // …AND THE TICKER'S OWN NEXT FRAME STAYS WHERE THE WALL PUTS IT. A tick pushes the ticker's next-frame mark one gap
    // ahead whatever the wall did: thousands of them parked the real loop for minutes behind this clock, and every later
    // spec on GSAP's own clock stood (the whole client suite, 2026-12-06: 44 rows of twelve files). `fps()` re-arms the
    // mark from the ticker's time after every tick, so it never runs ahead — and nothing has to be woken afterwards (a
    // `wake()` reads `requestAnimationFrame` as it stands at that moment: a suite's polyfill, gone by the next suite, left
    // GSAP's `sleep()` calling a `cancelAnimationFrame` that no longer existed). The unit runner never sets a cap
    // (`main.ts` does): the rate is GSAP's own 240 (`gsapMotionBridge.ts` · AUTO_TICKER_FPS).
    gsap.ticker.fps(UNIT_RUNNER_TICKER_FPS);
    await settleTasks();
  }

  const clock: MotionClock = {
    flow,
    async advance(ms) {
      let left = Math.max(0, ms);
      await settleTasks();
      while (left > 0) {
        const step = Math.min(MOTION_FRAME_MS, left);
        await frame(step);
        left -= step;
      }
    },
    async until(reached, what, maxMs = 15_000) {
      const from = flow.now();
      await settleTasks();
      while (!reached() && flow.now() - from < maxMs) {
        await frame(MOTION_FRAME_MS);
      }
      expect(reached(), `never came within ${maxMs} ms of the motion clock: ${what}`).to.eq(true);
      return flow.now() - from;
    },
    async drive(phrase, what, maxMs = 15_000) {
      let settled = false;
      const watched = phrase.finally(() => {
        settled = true;
      });
      // (A rejection is read below, by the await — never left unhandled while the clocks move.)
      watched.catch(() => {});
      await clock.until(() => settled, what, maxMs);
      return watched;
    },
    now: () => flow.now(),
    uninstall() {
      if (!installed) {
        return;
      }
      installed = false;
      setFlowClock(undefined);
      // Re-based on the ticker, the root goes on from where this clock left it; the render goes back FIRST among the
      // ticker's listeners, where GSAP put it.
      root.startTime(gsap.ticker.time - root.rawTime());
      gsap.ticker.add(gsap.updateRoot, false, true);
      gsap.config({autoSleep});
      givePageNowBack?.();
    },
  };
  return clock;
}
