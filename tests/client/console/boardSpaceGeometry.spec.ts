/*
 * BOARD-SPACE GEOMETRY (src/client/console/boardSpaceGeometry.ts) — the
 * coordinate-space version behind the live-anchor flight contract
 * (presentation-reconciliation, mechanism D).
 */
import {expect} from 'chai';
import {ref} from 'vue';
import {
  boardGeometryStable, boardSpaceEpoch, bumpBoardSpaceEpoch,
  registerBoardGeometryProbe, resetBoardSpaceGeometry, waitBoardGeometryStable,
} from '@/client/console/boardSpaceGeometry';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {FlowScope, openFlowRoot, waitTable} from '@/client/console/kernel/flowScope';
import {ceilingStats, resetCeilingStats} from '@/client/console/waitGraph/ceilingWait';
import {installMotionClock, MotionClock} from '../testing/motionClock';

async function microtasks(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

describe('boardSpaceGeometry', () => {
  // The waits' bounds run on the kernel's clock: the rows drive it (`motionClock`; a block below stands its own).
  let motion: MotionClock;
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(() => {
    resetBoardSpaceGeometry();
    motion.uninstall();
  });

  it('degrades to ALWAYS STABLE with no probe (desktop / tests / dead shell)', () => {
    expect(boardGeometryStable()).to.equal(true);
  });

  it('answers the registered probe; unregister restores the degrade', () => {
    const calm = ref(false);
    const off = registerBoardGeometryProbe(() => calm.value);
    expect(boardGeometryStable()).to.equal(false);
    calm.value = true;
    expect(boardGeometryStable()).to.equal(true);
    off();
    calm.value = false;
    expect(boardGeometryStable()).to.equal(true);
  });

  it('the epoch versions every bump', () => {
    const before = boardSpaceEpoch();
    bumpBoardSpaceEpoch();
    bumpBoardSpaceEpoch();
    expect(boardSpaceEpoch()).to.equal(before + 2);
  });

  it('waitBoardGeometryStable resolves on the stability edge', async () => {
    const calm = ref(false);
    registerBoardGeometryProbe(() => calm.value);
    let resolved = false;
    const wait = waitBoardGeometryStable({maxMs: 2000}).then(() => {
      resolved = true;
    });
    await motion.advance(60);
    expect(resolved).to.equal(false);
    calm.value = true;
    await wait;
    expect(resolved).to.equal(true);
  });

  it('waitBoardGeometryStable is BOUNDED and honours alive()', async () => {
    registerBoardGeometryProbe(() => false);
    // The cap: resolves without stability.
    await motion.drive(waitBoardGeometryStable({maxMs: 80}), 'the cap');
    // alive() false → resolves at once (measured on the clock its bound runs on).
    const started = motion.now();
    await motion.drive(waitBoardGeometryStable({maxMs: 5000, alive: () => false}), 'the dead owner');
    expect(motion.now() - started).to.be.lessThan(1000);
  });

  /*
   * THE WAIT IS BOUND TO ITS EVENT (FREEZE ZERO — the box's game 3097: «a stable board coordinate space did not come
   * in 4000 ms», the board at rest in plain view the whole time). The wait was a hand-written poll — a frame or 50 ms,
   * `Date.now() - started >= cap` — subscribed to nothing, though the verdict it polled is a reactive value whose flips
   * already version the space. On the kernel it is ONE row of its waiter's wait table on the verdict's own edge, and
   * its bound is a motion ceiling on the kernel's clock.
   */
  describe('on the kernel — a row of its waiter, on the calm verdict\'s edge, bounded by a motion ceiling', () => {
    let clock: ManualFlowClock;
    let owner: FlowScope;
    const warned: Array<string> = [];
    let warn: typeof console.warn;

    beforeEach(() => {
      clock = createManualClock(0);
      setFlowClock(clock);
      resetCeilingStats();
      owner = openFlowRoot('test', 'geometry-waiter');
      warned.length = 0;
      warn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        warned.push(args.map(String).join(' '));
      };
    });
    afterEach(() => {
      console.warn = warn;
      owner.end();
      clock.advance(60_000);
      setFlowClock(undefined);
    });

    it('the wait is a row of ITS WAITER\'s scope, and the calm EDGE ends it with no clock moving', async () => {
      const calm = ref(false);
      registerBoardGeometryProbe(() => calm.value);
      let resolved = false;
      void waitBoardGeometryStable({maxMs: 1000, owner}).then(() => {
        resolved = true;
      });
      await microtasks();
      expect(waitTable().filter((row) => row.owner === owner.id).map((row) => row.family), 'a condition of the waiter — no poll of the session')
        .to.deep.eq(['condition']);
      calm.value = true;
      await microtasks();
      expect(resolved, 'the verdict\'s edge — not the next frame, not the next 50 ms').is.true;
      expect(waitTable().filter((row) => row.owner === owner.id)).to.deep.eq([]);
      expect(ceilingStats.hits).eq(0);
    });

    it('its bound is on the KERNEL\'s clock — a wall clock that does not move keeps nothing standing', async () => {
      registerBoardGeometryProbe(() => false, () => 'focus entering · glide on, 0 at target, looking');
      let resolved = false;
      void waitBoardGeometryStable({maxMs: 1000, owner}).then(() => {
        resolved = true;
      });
      clock.advance(990);
      await microtasks();
      expect(resolved, 'inside its bound').is.false;
      clock.advance(20);
      await microtasks();
      expect(resolved, 'the bound ended it — on the clock of the thing it bounds').is.true;
      expect(ceilingStats.recent.map((hit) => hit.id)).to.deep.eq(['board-geometry:stable']);
      const line = warned.find((l) => l.includes('ceiling board-geometry:stable'));
      expect(line, 'the ceiling is said').to.not.eq(undefined);
      expect(line, 'and it names WHICH term of the verdict stood — the probe\'s own standing').to.contain('glide on, 0 at target, looking');
    });

    it('its waiter\'s end takes it back, silently — a landing that is aborted owes no ceiling line', async () => {
      registerBoardGeometryProbe(() => false);
      let resolved = false;
      void waitBoardGeometryStable({maxMs: 1000, owner}).then(() => {
        resolved = true;
      });
      owner.end();
      await microtasks();
      expect(resolved).is.true;
      expect(ceilingStats.hits).eq(0);
      expect(warned.filter((l) => l.includes('board-geometry'))).to.deep.eq([]);
    });

    it('a waiter that is gone (`alive`, a REACTIVE term) ends it at once, silently', async () => {
      registerBoardGeometryProbe(() => false);
      const covered = ref(false);
      let resolved = false;
      void waitBoardGeometryStable({maxMs: 1000, owner, alive: () => !covered.value}).then(() => {
        resolved = true;
      });
      await microtasks();
      expect(resolved).is.false;
      covered.value = true;
      await microtasks();
      expect(resolved).is.true;
      expect(ceilingStats.hits).eq(0);
    });

    it('a calm that is gone again before the waiter acts is no calm — the level is read in the task that acts', async () => {
      const calm = ref(false);
      registerBoardGeometryProbe(() => calm.value);
      let resolved = false;
      void waitBoardGeometryStable({maxMs: 1000, owner}).then(() => {
        resolved = true;
      });
      // One synchronous stretch: a frame callback clears its pending pass and arms the next glide (the fit's own order).
      calm.value = true;
      calm.value = false;
      await microtasks();
      expect(resolved, 'a transient between two writes of one stretch is not «the board is calm»').is.false;
      calm.value = true;
      await microtasks();
      expect(resolved).is.true;
    });
  });
});
