/*
 * @console-shared LIVE — the flow kernel (docs/claude/console/architecture-v2/KERNEL.md).
 *
 * THE KERNEL'S CLOCK — one injectable source of «now» and of timers for every bound the kernel keeps (a wait's bound, a
 * bounded run, a machine's `after`). Injectable so that every timer path of every lifecycle is a unit test: a spec
 * installs a manual clock and advances it, never sleeps.
 *
 * The shape is XState's `Clock` (`setTimeout` / `clearTimeout`) plus `now()`, so the same object is handed to
 * `createActor(…, {clock})`.
 */

export type FlowClock = {
  now(): number,
  setTimeout(fn: () => void, ms: number): unknown,
  clearTimeout(handle: unknown): void,
  /** Call `fn` at the next animation frame (the page is about to paint). Returns the cancel. */
  nextFrame(fn: () => void): () => void,
};

/** One frame, where there is no `requestAnimationFrame` (Node — a spec on the real clock). */
const FRAME_MS = 16;

const REAL_CLOCK: FlowClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => {
    const handle = setTimeout(fn, ms);
    // Under Node (the spec runners) a standing bound must not keep the process alive after the last test: a frame left
    // in a beat by a spec holds a three-minute timer. A browser's handle is a number — nothing to do.
    (handle as unknown as {unref?: () => void}).unref?.();
    return handle;
  },
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  nextFrame: (fn) => {
    if (typeof requestAnimationFrame === 'function') {
      const handle = requestAnimationFrame(() => fn());
      // A host that lends only the request (a spec's stand-in frame clock) has nothing to cancel with: the frame then
      // simply comes, and the kernel's own guard (`stopped` / the scope's end) keeps its callback from acting.
      return () => {
        if (typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(handle);
        }
      };
    }
    const timer = setTimeout(fn, FRAME_MS);
    (timer as unknown as {unref?: () => void}).unref?.();
    return () => clearTimeout(timer);
  },
};

/**
 * A PAGE THAT DID NOT RUN FOR SO LONG SLEPT: the lid was closed, the handheld put to sleep. A page that runs looks at its clock at least
 * once a second (the supervisor's tick; a hidden tab wakes as often), and no frame of the slowest renderer takes half a minute.
 */
export const ASLEEP_MS = 30_000;

/** Told of a sleep in the FIRST task after it, before anything the sleep made due has run. `true`: the page is leaving, and nothing of that runs. */
type WakeListener = (sleptMs: number) => boolean;
let onWake: WakeListener | undefined;

/** Who is told when the machine wakes — one listener, the game screen's (`session/sessionSleep.ts`). Returns the undo. */
export function whenWoken(listener: WakeListener): () => void {
  onWake = listener;
  return () => {
    if (onWake === listener) {
      onWake = undefined;
    }
  };
}

/**
 * A CLOCK THAT KNOWS IT STOOD STILL. On waking, every bound the sleep has outlived comes due in one instant, each net certain that its
 * scene never ended: the kernel looks first, once, and says so. What was armed BEFORE the sleep does not run in a page that leaves; what
 * is armed after it (the curtain, the navigation) does. The bottle wraps its own clock in it (`BottleClock.leap`), a spec's manual one is
 * left as it is: there an `advance` of a minute is a minute lived.
 */
export function wakefulClock(base: FlowClock): FlowClock {
  let seen = base.now();
  let armed = 0;
  let droppedUpTo = 0;
  const look = (): number => {
    const now = base.now();
    const gap = now - seen;
    seen = now;
    if (gap >= ASLEEP_MS) {
      // (Counted BEFORE the listener speaks: what it arms itself is the page's way out.)
      const beforeWaking = armed;
      if (onWake?.(gap) === true) {
        droppedUpTo = beforeWaking;
      }
    }
    return now;
  };
  const guarded = (fn: () => void): (() => void) => {
    const id = ++armed;
    return () => {
      look();
      if (id > droppedUpTo) {
        fn();
      }
    };
  };
  return {
    now: look,
    setTimeout: (fn, ms) => base.setTimeout(guarded(fn), ms),
    clearTimeout: (handle) => base.clearTimeout(handle),
    nextFrame: (fn) => base.nextFrame(guarded(fn)),
  };
}

const PAGE_CLOCK: FlowClock = wakefulClock(REAL_CLOCK);
let current: FlowClock = PAGE_CLOCK;

/** The clock every kernel timer reads. */
export function flowClock(): FlowClock {
  return current;
}

/** Install a clock (tests); `undefined` puts the real one back. Returns the previous clock. */
export function setFlowClock(clock: FlowClock | undefined): FlowClock {
  const previous = current;
  current = clock ?? PAGE_CLOCK;
  return previous;
}

/**
 * A MANUAL clock for specs and model-based runs: time moves only when `advance` is called, and the timers due inside
 * the advanced span fire in due order (a timer armed by a firing timer fires in the same advance if it is due).
 */
export type ManualFlowClock = FlowClock & {
  advance(ms: number): void,
  /** How many timers stand armed (a leak check for specs). */
  pending(): number,
};

export function createManualClock(start = 0): ManualFlowClock {
  let now = start;
  let nextId = 1;
  const timers = new Map<number, {at: number, fn: () => void, order: number}>();
  return {
    now: () => now,
    setTimeout: (fn, ms) => {
      const id = nextId++;
      timers.set(id, {at: now + Math.max(0, ms), fn, order: id});
      return id;
    },
    clearTimeout: (handle) => {
      timers.delete(handle as number);
    },
    // A frame of the manual clock is 16 ms of it: `advance(16)` paints once.
    nextFrame: (fn) => {
      const id = nextId++;
      timers.set(id, {at: now + FRAME_MS, fn, order: id});
      return () => {
        timers.delete(id);
      };
    },
    advance: (ms) => {
      const until = now + Math.max(0, ms);
      for (;;) {
        let dueId: number | undefined;
        let due: {at: number, fn: () => void, order: number} | undefined;
        for (const [id, t] of timers) {
          if (t.at <= until && (due === undefined || t.at < due.at || (t.at === due.at && t.order < due.order))) {
            due = t;
            dueId = id;
          }
        }
        if (due === undefined || dueId === undefined) {
          break;
        }
        timers.delete(dueId);
        now = Math.max(now, due.at);
        due.fn();
      }
      now = until;
    },
    pending: () => timers.size,
  };
}
