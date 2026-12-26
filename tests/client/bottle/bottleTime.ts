/*
 * THE BOTTLE'S ONE CLOCK (FREEZE ZERO · B3, the spike) — every source of time the page AND the server read, moved by
 * hand.
 *
 * ⚠️ THIS MODULE STANDS BEFORE THE PAGE IS EVALUATED. One source is captured by a library at ITS module load and can
 * only be reached by an indirection that stood before it: GSAP's ticker takes `Date.now` once (`var _getTime =
 * Date.now` — `gsap-core.js`), so `Date.now` is replaced HERE, at load, by a function that reads the real clock until
 * a bottle takes it over. Outside a bottle every reader gets the wall clock exactly as before. (The page's modules —
 * GSAP among them — are evaluated anew for every bottle, after this module: `consoleBottle.ts` § a pristine page.)
 *
 * WHAT A BOTTLE TAKES OVER (`takeTime` … the returned `giveBack`):
 *   · the globals `setTimeout` / `setInterval` / `requestAnimationFrame` (+ their cancels, on `globalThis` and on the
 *     jsdom `window`) — Vue's `<Transition>`, VueUse, GSAP's ticker loop, and the SERVER's own timers (the same
 *     process: `BotTurnScheduler`'s paced turns);
 *   · `Date.now()`, `new Date()`, `performance.now()` — the supervisor, the transport's ages, GSAP's ticker time, the
 *     server's `Clock`;
 *   · and the object itself IS a `FlowClock`: the page installs it as the flow kernel's clock (`setFlowClock` — every
 *     owned wait, bound, tick and machine `after` of the client).
 * What it does NOT take: `setImmediate` (the bottle's own «let every microtask run» step), mocha's timers (captured by
 * mocha at its load), anything a native API keeps (there is none under jsdom).
 *
 * THE EVENT LOOP IT MODELS: one TASK at a time — the earliest timer, or a FRAME (every queued `requestAnimationFrame`
 * callback, at the next 16 ms boundary) — and after each task EVERY microtask (a promise chain, Vue's scheduler flush,
 * a request answered by the in-process server) before the next task: what a browser does, with no wall time between.
 */
import type {FlowClock} from '@/client/console/kernel/flowClock';

const RealDate = Date;
const realNow = RealDate.now.bind(RealDate);
let nowSource: () => number = realNow;
// The indirection GSAP (and any other load-time capture) holds.
RealDate.now = () => nowSource();

type Globals = Record<string, unknown>;
const globals = globalThis as unknown as Globals;
const realSetImmediate = globals.setImmediate as (fn: () => void) => unknown;

/** One frame of the bottle (the kernel's manual clock uses the same 16 ms). */
export const BOTTLE_FRAME_MS = 16;

type Timer = {at: number, fn: () => void, order: number, every?: number};

export type BottleClock = FlowClock & {
  /** Move the world by `ms`: every task due inside the span runs in due order, the microtasks drained after each. */
  advance(ms: number): Promise<void>,
  /**
   * Move the world by `ms` ON A PAGE THAT DOES NOT PAINT — a window behind another, a hidden tab: NO FRAME runs (every
   * queued `requestAnimationFrame` callback stays queued, as a browser keeps it), and a timer runs only on a whole
   * second of the span (a browser clamps a page that is not shown to one wake-up a second); a timer due after the
   * last whole second waits for the page to come back. The server's own timers ride the same clock — the bottle is
   * one process — which makes the server a little slower than a real one would be here, never faster.
   */
  advanceUnpainted(ms: number): Promise<void>,
  /**
   * THE MACHINE STOOD STILL for `ms` — the lid closed, the handheld asleep: the clock is that much later and NOTHING ran, no timer and no
   * frame. Everything that came due meanwhile runs at once, late, when the world moves on (`advance`).
   */
  leap(ms: number): void,
  /** Let every pending microtask run (no time passes). */
  drain(): Promise<void>,
  /** Timers armed + frame callbacks queued. */
  pending(): number,
  /** When the next task is due (`undefined` = nothing armed) — a walk that waits «until something can happen». */
  nextDue(): number | undefined,
  /** Tasks run since the bottle was booted (a throughput / determinism fact). */
  tasksRun(): number,
  /** What a task threw, and what a promise nobody awaited was broken with (a page error, never the bottle's own). */
  errors: Array<unknown>,
  /** Put every global back. */
  giveBack(): void,
};

export function takeTime(start: number): BottleClock {
  let now = start;
  let nextId = 1;
  let tasks = 0;
  const timers = new Map<number, Timer>();
  let frames = new Map<number, (t: number) => void>();
  const errors: Array<unknown> = [];

  const drain = (): Promise<void> => new Promise((resolve) => realSetImmediate(resolve));

  const arm = (fn: () => void, ms: number, every?: number): number => {
    const id = nextId++;
    timers.set(id, {at: now + Math.max(0, Number(ms) || 0), fn, order: id, every});
    return id;
  };
  const nextFrameAt = (): number => (Math.floor(now / BOTTLE_FRAME_MS) + 1) * BOTTLE_FRAME_MS;
  /**
   * THE INSTANT THE PENDING FRAMES PAINT — fixed when the first of them is requested (the first boundary after that
   * moment), never recomputed from a clock a timer has since moved: a timer due on the frame's own instant runs FIRST
   * and the frame paints right after it, at that instant. Recomputed, the frame slipped a whole frame — «two frames»
   * read 48 ms once the board's timers were armed on a frame boundary (the boot's two halves).
   */
  let framesAt: number | undefined;
  const requestFrame = (fn: (t: number) => void): number => {
    const id = nextId++;
    if (frames.size === 0) {
      framesAt = nextFrameAt();
    }
    frames.set(id, fn);
    return id;
  };
  // (…unless the clock has gone past it without painting — `advanceUnpainted`: a frame is never in the past.)
  const pendingFrameAt = (): number | undefined => frames.size === 0 ? undefined : framesAt !== undefined && framesAt >= now ? framesAt : nextFrameAt();
  const run = (fn: () => void): void => {
    tasks++;
    try {
      fn();
    } catch (error) {
      errors.push(error);
      // What the page would see: an uncaught error in a task (the product's interceptor listens for it).
      const report = (globals.window as {dispatchEvent?: (e: unknown) => void, ErrorEvent?: new (type: string, init: object) => unknown} | undefined);
      if (report?.dispatchEvent !== undefined && report.ErrorEvent !== undefined) {
        report.dispatchEvent(new report.ErrorEvent('error', {error, message: error instanceof Error ? error.message : String(error)}));
      }
    }
  };
  // A PROMISE OF THE PAGE NOBODY AWAITED, broken: the browser tells the page (`unhandledrejection`), whose journal files
  // it as an error — a scene that threw half-way is a record of the walk. jsdom never fires that event, so the runner
  // hands the reason over (`scripts/client-tests.mts` § an error nobody awaited) and the page hears it as a browser's.
  const world = globals as unknown as {__TM_BOTTLE_REJECTION__?: (reason: unknown) => boolean};
  world.__TM_BOTTLE_REJECTION__ = (reason) => {
    errors.push(reason);
    const win = globals.window as {dispatchEvent?: (e: unknown) => void, Event?: new (type: string) => object} | undefined;
    if (win?.dispatchEvent !== undefined && win.Event !== undefined) {
      win.dispatchEvent(Object.assign(new win.Event('unhandledrejection'), {reason}));
    }
    return true;
  };
  const nextDue = (): number | undefined => {
    let due: number | undefined;
    for (const t of timers.values()) {
      if (due === undefined || t.at < due) {
        due = t.at;
      }
    }
    if (frames.size > 0) {
      const frameAt = pendingFrameAt() as number;
      if (due === undefined || frameAt < due) {
        due = frameAt;
      }
    }
    return due;
  };

  const clock: BottleClock = {
    now: () => now,
    setTimeout: (fn, ms) => arm(fn, ms),
    clearTimeout: (handle) => {
      timers.delete(handle as number);
    },
    nextFrame: (fn) => {
      const id = requestFrame(() => fn());
      return () => {
        frames.delete(id);
      };
    },
    leap: (ms) => {
      now += Math.max(0, ms);
    },
    drain,
    pending: () => timers.size + frames.size,
    nextDue,
    tasksRun: () => tasks,
    errors,
    advance: async (ms) => {
      const until = now + Math.max(0, ms);
      await drain();
      for (;;) {
        // The earliest timer (ties by arming order)…
        let timerId: number | undefined;
        let timer: Timer | undefined;
        for (const [id, t] of timers) {
          if (timer === undefined || t.at < timer.at || (t.at === timer.at && t.order < timer.order)) {
            timer = t;
            timerId = id;
          }
        }
        // …or the frame, whichever comes first (a frame at the same instant paints after the timers due at it).
        const frameAt = pendingFrameAt();
        if (timer !== undefined && timerId !== undefined && timer.at <= until && (frameAt === undefined || timer.at <= frameAt)) {
          now = Math.max(now, timer.at);
          if (timer.every !== undefined) {
            timer.at = now + timer.every;
            timer.order = nextId++;
          } else {
            timers.delete(timerId);
          }
          run(timer.fn);
        } else if (frameAt !== undefined && frameAt <= until) {
          now = frameAt;
          const due = frames;
          frames = new Map();
          framesAt = undefined;
          const stamp = now;
          for (const fn of due.values()) {
            run(() => fn(stamp));
          }
        } else {
          break;
        }
        await drain();
      }
      now = until;
      await drain();
    },
    advanceUnpainted: async (ms) => {
      const from = now;
      const until = now + Math.max(0, ms);
      const wake = (at: number): number => from + Math.ceil(Math.max(0, at - from) / 1000) * 1000;
      await drain();
      for (;;) {
        // The earliest timer by the second it wakes on (ties by its own due time, then by arming order).
        let timerId: number | undefined;
        let timer: Timer | undefined;
        for (const [id, t] of timers) {
          if (timer === undefined || wake(t.at) < wake(timer.at) || (wake(t.at) === wake(timer.at) && (t.at < timer.at || (t.at === timer.at && t.order < timer.order)))) {
            timer = t;
            timerId = id;
          }
        }
        if (timer === undefined || timerId === undefined || wake(timer.at) > until) {
          break;
        }
        now = Math.max(now, wake(timer.at));
        if (timer.every !== undefined) {
          timer.at = now + timer.every;
          timer.order = nextId++;
        } else {
          timers.delete(timerId);
        }
        run(timer.fn);
        await drain();
      }
      now = until;
      await drain();
    },
    giveBack: () => {},
  };

  // ── the takeover ──
  const saved: Array<() => void> = [];
  const replace = (host: Globals | undefined, key: string, value: unknown): void => {
    if (host === undefined) {
      return;
    }
    const had = Object.prototype.hasOwnProperty.call(host, key);
    const descriptor = Object.getOwnPropertyDescriptor(host, key);
    Object.defineProperty(host, key, {value, configurable: true, writable: true, enumerable: descriptor?.enumerable ?? true});
    saved.push(() => {
      if (had && descriptor !== undefined) {
        Object.defineProperty(host, key, descriptor);
      } else {
        delete host[key];
      }
    });
  };
  const win = globals.window as Globals | undefined;
  const timersApi: Record<string, unknown> = {
    setTimeout: (fn: (...args: Array<unknown>) => void, ms?: number, ...args: Array<unknown>) => arm(() => fn(...args), ms ?? 0),
    clearTimeout: (id: unknown) => {
      timers.delete(id as number);
    },
    setInterval: (fn: (...args: Array<unknown>) => void, ms?: number, ...args: Array<unknown>) => arm(() => fn(...args), ms ?? 0, Math.max(1, ms ?? 0)),
    clearInterval: (id: unknown) => {
      timers.delete(id as number);
    },
    requestAnimationFrame: (fn: (t: number) => void) => requestFrame(fn),
    cancelAnimationFrame: (id: unknown) => {
      frames.delete(id as number);
    },
  };
  for (const [key, value] of Object.entries(timersApi)) {
    replace(globals, key, value);
    replace(win, key, value);
  }
  class BottleDate extends RealDate {
    constructor(...args: Array<unknown>) {
      if (args.length === 0) {
        super(now);
      } else {
        super(...(args as [number]));
      }
    }
    static override now(): number {
      return now;
    }
  }
  replace(globals, 'Date', BottleDate);
  nowSource = () => now;
  const perf = globals.performance as Globals | undefined;
  replace(perf, 'now', () => now - start);

  clock.giveBack = () => {
    nowSource = realNow;
    delete world.__TM_BOTTLE_REJECTION__;
    for (const restore of saved.reverse()) {
      restore();
    }
    saved.length = 0;
    timers.clear();
    frames.clear();
  };
  return clock;
}
