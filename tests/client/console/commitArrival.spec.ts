import {expect} from 'chai';
import {nextTick} from 'vue';
import {
  arriveAtCommit, commitArrivalAbsorbs, commitArrivalDiag, createCommitArrival, endCommitBreath, leaveCommit,
} from '@/client/console/commitArrival';
import {COMMIT_ARRIVAL_ABSORB_MS} from '@/client/console/consoleCommitGate';
import {PROBE_TICK_FALLBACK_MS} from '@/client/console/probeTick';
import {SETTLE_FIRST_MS} from '@/client/console/promptSequence';
import {setReduceMotionOverride} from '@/client/utils/reducedMotion';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * THE COMMIT ARRIVES (T14 · ledger CC — `docs/claude/console/composer-preselect.md` §2). The DOM half of the inertia
 * gate: the arrival is PAINTED only once the pose can paint (a surface's `[data-cursor-pending]` gone), a press before
 * that — or within the ring's clock after it — is the arrival, and the paint takes ONE breath.
 */
/**
 * A row's own clock: `performance.now()` STANDS at `t0` — the page's own now, so nothing else on it sees time leap —
 * until the row sets it, and the page's own descriptor comes back after the row, whatever it ends in (every client spec
 * shares one jsdom page).
 */
async function withClock(body: (clock: {t0: number, set: (t: number) => void}) => Promise<void>): Promise<void> {
  const own = Object.getOwnPropertyDescriptor(performance, 'now');
  const t0 = performance.now();
  let t = t0;
  Object.defineProperty(performance, 'now', {configurable: true, writable: true, value: () => t});
  try {
    await body({t0, set: (next) => {
      t = next;
    }});
  } finally {
    if (own === undefined) {
      delete (performance as unknown as {now?: unknown}).now;
    } else {
      Object.defineProperty(performance, 'now', own);
    }
  }
}

describe('commitArrival — the commit ARRIVES, and a press in its window is the arrival', () => {
  /*
   * THE CLOCKS ARE THE TEST'S: the probe tick and the gate's backstop run on the kernel's clock (the motion clock drives
   * it), the windows read the page's `performance.now()` (`withClock` stands it). A wall-clock wait aimed into a window a
   * few tens of ms wide overshot it on a loaded machine.
   */
  let motion: MotionClock;
  /** One probe tick: a painted frame, or its fallback. */
  const tick = (): Promise<void> => motion.advance(PROBE_TICK_FALLBACK_MS + 20);
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(() => {
    setReduceMotionOverride(false);
    motion.uninstall();
  });

  it('no gate: the pose paints on the next probe tick, the breath arms; a press inside the window is absorbed, after it not', async () => {
    await withClock(async (clock) => {
      const r = createCommitArrival('test');
      const el = document.createElement('div');
      try {
        arriveAtCommit(r, () => el, {opening: false});
        expect(commitArrivalAbsorbs(r), 'before the paint: the arrival').to.eq(true);
        await nextTick();
        await tick();
        expect(r.arrival?.paintedAt, 'painted').to.not.eq(undefined);
        expect(r.armed, 'one breath').to.eq(true);
        expect(commitArrivalAbsorbs(r), 'inside the ring clock: still the arrival').to.eq(true);
        clock.set(clock.t0 + COMMIT_ARRIVAL_ABSORB_MS + 30);
        expect(commitArrivalAbsorbs(r), 'past the window: the move').to.eq(false);
        endCommitBreath(r);
        expect(r.armed).to.eq(false);
      } finally {
        leaveCommit(r);
      }
    });
  });

  it('a GATE stands (an entry, a late preview): unpainted — absorbed however late — until the gate lets go', async () => {
    const r = createCommitArrival('test');
    const band = document.createElement('div');
    band.setAttribute('data-cursor-pending', 'entry');
    const root = document.createElement('div');
    band.appendChild(root);
    document.body.appendChild(band);
    await withClock(async (clock) => {
      try {
        arriveAtCommit(r, () => root, {opening: false});
        await nextTick();
        // Late — past the window on both clocks: the page's and the kernel's.
        clock.set(clock.t0 + COMMIT_ARRIVAL_ABSORB_MS + 60);
        await motion.advance(COMMIT_ARRIVAL_ABSORB_MS + 60);
        expect(r.arrival?.paintedAt, 'the pose is still gated').to.eq(undefined);
        expect(commitArrivalAbsorbs(r)).to.eq(true);
        expect(commitArrivalDiag().leftMs, 'the harness is told to wait').to.be.greaterThan(0);
        band.removeAttribute('data-cursor-pending');
        await motion.advance(10);
        await tick();
        expect(r.arrival?.paintedAt, 'the gate let go — painted').to.not.eq(undefined);
      } finally {
        leaveCommit(r);
        band.remove();
      }
    });
  });

  // THE CLOCK IS THE TEST'S. The moment this row asks about — past the ring (200 ms after the paint), inside the
  // opening's settle (300 ms after the arrival) — is a window a few tens of ms wide, and a wall-clock wait aimed into it
  // overshot it on a loaded machine (push 7's whole run on the laptop, 2026-12-05: «past the ring, inside the opening
  // settle», expected true, read false). The record reads `performance.now()`; the row sets it.
  it('an OPEN with everything seeded: the decision settle is a floor under the window', async () => {
    await withClock(async (clock) => {
      const opened = createCommitArrival('test');
      const plain = createCommitArrival('test');
      // (Left on ANY end, before the clock goes back: a record kept live is read by every later row's diag, at a time
      // this clock made up.)
      try {
        arriveAtCommit(opened, () => undefined, {opening: true});
        arriveAtCommit(plain, () => undefined, {opening: false});
        await nextTick();
        await tick();
        expect(opened.arrival?.paintedAt, 'painted at the arrival\'s moment').to.eq(clock.t0);
        clock.set(clock.t0 + COMMIT_ARRIVAL_ABSORB_MS + 10);
        expect(commitArrivalAbsorbs(opened), 'past the ring, inside the opening settle').to.eq(true);
        expect(commitArrivalAbsorbs(plain), 'control: with no opening the same moment is the move').to.eq(false);
        clock.set(clock.t0 + SETTLE_FIRST_MS + 1);
        expect(commitArrivalAbsorbs(opened), 'past the settle too: the move').to.eq(false);
      } finally {
        leaveCommit(opened);
        leaveCommit(plain);
      }
    });
  });

  it('the cursor LEFT the commit row: nothing is absorbed, no breath, nothing left for the harness', () => {
    const r = createCommitArrival('test');
    arriveAtCommit(r, () => undefined, {opening: true});
    leaveCommit(r);
    expect(commitArrivalAbsorbs(r)).to.eq(false);
    expect(r.armed).to.eq(false);
    expect(commitArrivalDiag().leftMs).to.eq(0);
  });

  it('a later arrival supersedes an earlier one (a stale paint does nothing)', async () => {
    const r = createCommitArrival('test');
    arriveAtCommit(r, () => undefined, {opening: false});
    const first = r.seq;
    arriveAtCommit(r, () => undefined, {opening: true});
    expect(r.seq).to.be.greaterThan(first);
    await nextTick();
    await tick();
    expect(r.arrival?.settleUntil, 'the second arrival stands').to.be.greaterThan(0);
    leaveCommit(r);
  });

  it('reduced motion: the pose paints, NO breath — the inertia gate stays', async () => {
    setReduceMotionOverride(true);
    await withClock(async () => {
      const r = createCommitArrival('test');
      try {
        arriveAtCommit(r, () => undefined, {opening: false});
        await nextTick();
        await tick();
        expect(r.arrival?.paintedAt).to.not.eq(undefined);
        expect(r.armed, 'no breath in reduced motion').to.eq(false);
        expect(commitArrivalAbsorbs(r), 'the window is a safety, not motion').to.eq(true);
      } finally {
        leaveCommit(r);
      }
    });
  });
});
