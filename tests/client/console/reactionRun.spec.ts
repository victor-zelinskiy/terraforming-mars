import {expect} from 'chai';
import {reactionRuns, RunBody} from '@/client/console/cardReaction/reactionRun';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/** The clocks a row waits on — the kernel's and GSAP's, driven by the row (`motionClock`), never the wall's. */
let motion: MotionClock;

/*
 * THE RUN'S DRIVER — A CUT RUN NEVER ACTS AGAIN, AT MICROTASK GRAIN (FREEZE ZERO · B2, the law's attack, PROBE A). A run
 * that asked itself when the awaited work SETTLED resumed its body one microtask LATER — and a cut queued in between
 * (a watcher's navigation hurry inside Vue's flush, an unmount) found the body resumed with its run gone:
 * `expected [ "cut", "body resumed (run stands: false)" ] to deeply equal [ "cut" ]`. A body is a generator the run
 * DRIVES: the run is asked and the body resumed in one synchronous call, so there is no such microtask.
 */
const settled = <T>(value: T): {promise: Promise<T>, settle: () => void} => {
  let settle: () => void = () => {};
  const promise = new Promise<T>((resolve) => {
    settle = () => resolve(value);
  });
  return {promise, settle};
};

/** `fn` in a microtask queued `k` microtasks deep from now. */
function inMicrotask(k: number, fn: () => void): void {
  queueMicrotask(() => (k === 0 ? fn() : inMicrotask(k - 1, fn)));
}

describe('reactionRun — a body resumes only in a turn its run is asked in', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(() => {
    motion.uninstall();
  });

  for (let k = 0; k <= 6; k++) {
    it(`a cut queued ${k} microtasks after the awaited work settled: the body never resumes, and leaves through its finally`, async () => {
      const runs = reactionRuns();
      const run = runs.begin('chain');
      const work = settled('done');
      const seen: Array<string> = [];
      const played = run.play(function*() {
        try {
          const value = yield* run.step(work.promise);
          seen.push(`resumed with ${value} (run stands: ${run.stands()})`);
          seen.push('the next act started');
          yield* run.step(new Promise<void>(() => {}));
        } finally {
          seen.push('finally');
        }
      });
      work.settle();
      inMicrotask(k, () => {
        runs.cut('a cut in a microtask');
        seen.push('cut');
      });
      await played;
      // At k = 0 the body cannot have resumed before the cut (the settle's own reaction is queued after the cut's first
      // hop); at larger k the body DID resume — while its run stood — and is past its next act's start: every order
      // is legal except an act after the cut.
      const cutAt = seen.indexOf('cut');
      expect(cutAt, 'the cut came').to.be.greaterThan(-1);
      expect(seen.slice(cutAt + 1), 'after the cut: only the finally').deep.eq(['finally']);
      expect(seen.filter((s) => s.startsWith('resumed')).every((s) => s.endsWith('(run stands: true)')), 'a resumption is always a standing one').eq(true);
    });
  }

  it('the argument handed to a step is evaluated in the resumed turn — a settle never STARTS for a run cut before that turn', async () => {
    const runs = reactionRuns();
    const run = runs.begin('chain');
    const beat = settled(undefined);
    let started = 0;
    const settle = (): Promise<void> => {
      started++;
      return Promise.resolve();
    };
    const played = run.play(function*() {
      yield* run.step(beat.promise);
      yield* run.step(settle());
    });
    beat.settle();
    runs.cut('in the gap'); // the same turn as the settlement: before the body's turn
    await played;
    expect(started, 'the settle was never started').eq(0);
  });

  it('the finally of a cut body runs AFTER the cut\'s synchronous half — never inside it (the cut releases its queue itself first)', async () => {
    const runs = reactionRuns();
    const run = runs.begin('chain');
    const order: Array<string> = [];
    const played = run.play(function*() {
      try {
        yield* run.step(new Promise<void>(() => {}));
      } finally {
        order.push('finally');
      }
    });
    runs.cut('press:again');
    order.push('cut returned');
    await played;
    expect(order).deep.eq(['cut returned', 'finally']);
  });

  it('a body\'s own end (`run.end()`) while another body of the run waits: that body leaves, its finally runs once', async () => {
    const runs = reactionRuns();
    const run = runs.begin('flight');
    let finals = 0;
    const played = run.play(function*() {
      try {
        yield* run.step(new Promise<void>(() => {}));
      } finally {
        finals++;
      }
    });
    run.end();
    await played;
    expect(finals).eq(1);
    expect(run.stands()).eq(false);
    expect(run.signal.aborted, 'the signal tells whoever waits for the run').eq(true);
  });

  it('`run.all` drives each body by the same law — the cut ends them all, each through its finally', async () => {
    const runs = reactionRuns();
    const run = runs.begin('flight');
    const finals: Array<number> = [];
    const acts: Array<number> = [];
    const body = (i: number): RunBody<number> => (function*() {
      try {
        yield* run.step(new Promise<void>(() => {}));
        acts.push(i);
        return i;
      } finally {
        finals.push(i);
      }
    })();
    const played = run.play(function*() {
      yield* run.all([body(0), body(1), body(2)]);
      acts.push(-1);
    });
    runs.cut('navigation:again');
    await played;
    expect(acts, 'no body acted after the cut').deep.eq([]);
    expect(finals.sort(), 'every body left through its finally').deep.eq([0, 1, 2]);
  });

  it('`run.later`: a body whose turn had not come at the cut never starts', async () => {
    const runs = reactionRuns();
    const run = runs.begin('flight');
    let started = false;
    const played = run.play(function*() {
      yield* run.later(20, 'a turn of the run', function*() {
        started = true;
        yield* run.step(Promise.resolve());
      });
    });
    runs.cut('press:again');
    await played;
    await motion.advance(80);
    expect(started).eq(false);
  });

  it('a cut leaves its REASON on the run\'s signal: what the run handed its tokens to can tell a skip of the player from any other end (#535)', async () => {
    const runs = reactionRuns();
    const run = runs.begin('chain');
    const wait = settled(undefined);
    void run.play(function* (): RunBody<void> {
      yield wait.promise;
    });
    await Promise.resolve();
    expect(run.signal.aborted, 'the run stands').eq(false);
    runs.cut('press:again');
    expect(run.signal.aborted).eq(true);
    expect(run.signal.reason).to.match(/press:again$/);
  });

  it('a run cut before its first body never opens and never plays it', async () => {
    const runs = reactionRuns();
    const run = runs.begin('chain');
    runs.cut('before the play');
    let played = false;
    await run.play(function*() {
      played = true;
      yield* run.step(Promise.resolve());
    });
    expect(played).eq(false);
  });

  it('an error of the body\'s own is never taken for a cut — it propagates out of `play`', async () => {
    const runs = reactionRuns();
    const run = runs.begin('chain');
    const thrown = await run.play(function*() {
      yield* run.step(Promise.reject(new Error('a defect of the body')));
    }).then(() => undefined, (error: unknown) => error);
    expect((thrown as Error | undefined)?.message).eq('a defect of the body');
    run.end();
  });

  it('`run.hook` acts only while the run stands', () => {
    const runs = reactionRuns();
    const run = runs.begin('chain');
    let n = 0;
    const counted = run.hook(() => {
      n++;
    });
    counted();
    runs.cut('press:again');
    counted();
    expect(n).eq(1);
  });
});
