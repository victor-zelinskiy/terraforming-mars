/*
 * A BOX STANDING STILL (`src/client/console/stableRect.ts`) — the one measure every flight layer takes of its source
 * and its destination, as a WAIT of the kernel under the owner its caller names (FREEZE ZERO, stage 3).
 *
 * It stood five times as a promise made by hand, its look re-armed on `probeTick` forty times and owned by nobody: a
 * scene torn down under it, or a layer that left, kept looking for up to two seconds. Now:
 *  · it ends with the rect once two looks agree, and the two looks stand on two different instants of the kernel's
 *    clock — a frame apart on a page that paints, the probe tick's fallback apart on one that does not;
 *  · its count is the copies' own forty looks — the last look's rect when that look saw a box, nothing otherwise (or
 *    nothing at all, for a caller whose box that never stood still is no box — `atBound: 'nothing'`, the cards' exit);
 *  · it is a row of its OWNER in the wait table while it stands, and the owner's end ends it at once, with nothing,
 *    and leaves no timer and no row behind.
 */
import {expect} from 'chai';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {FlowScope, liveScopeCount, openFlowRoot, waitTable} from '@/client/console/kernel/flowScope';
import {STABLE_RECT_LOOK_MS, STABLE_RECT_LOOKS, stableRect} from '@/client/console/stableRect';

/** The time bound behind the count: forty looks of a page that does not paint. */
const BOUND_MS = STABLE_RECT_LOOK_MS * STABLE_RECT_LOOKS;
/** The manual clock's frame (`createManualClock`: `advance(16)` paints once) — a look on a page that paints. */
const FRAME_MS = 16;
/** When the fortieth look is taken on a page that paints: the first at the arm, then one a frame. */
const COUNT_MS = (STABLE_RECT_LOOKS - 1) * FRAME_MS;
const WHAT = 'the berth standing still';

type Box = {left: number, top: number, width: number, height: number};

function rectOf(box: Box): DOMRect {
  return {
    ...box, x: box.left, y: box.top, right: box.left + box.width, bottom: box.top + box.height, toJSON: () => box,
  } as DOMRect;
}

async function microtasks(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

describe('stableRect — a box standing still is a wait of its owner, bounded, gone with it', () => {
  let clock: ManualFlowClock;
  let owner: FlowScope;
  let scopesBefore: number;
  /** The box the element has now (`undefined` — no element on the page). */
  let box: Box | undefined;
  /** WHEN each look read the box, on the kernel's clock. */
  let looks: Array<number>;
  /** The look's element: the box it has at the moment of the look. */
  const read = (): HTMLElement | null => {
    looks.push(clock.now());
    const now = box;
    return now === undefined ? null : {getBoundingClientRect: () => rectOf(now)} as unknown as HTMLElement;
  };
  /** The measure, watched: whether it has ended, and with what. */
  function measure(options?: {minPx?: number}): {done: () => boolean, rect: () => DOMRect | undefined} {
    let done = false;
    let rect: DOMRect | undefined;
    void stableRect(owner, WHAT, read, options).then((r) => {
      done = true;
      rect = r;
    });
    return {done: () => done, rect: () => rect};
  }
  const rowsOfOwner = () => waitTable().filter((row) => row.owner === owner.id)
    .map((row) => ({family: row.family, what: row.what, boundMs: row.boundMs}));

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    scopesBefore = liveScopeCount();
    owner = openFlowRoot('test', 'a flight');
    box = undefined;
    looks = [];
  });
  afterEach(() => {
    owner.end();
    clock.advance(60_000);
    setFlowClock(undefined);
  });

  it('a box that settles: its rect, once two looks agree — looks on two different instants of the kernel\'s clock', async () => {
    box = {left: 10, top: 40, width: 120, height: 160};
    const m = measure();
    await microtasks();
    expect(looks, 'the first look is taken when the wait is armed').to.deep.eq([0]);
    expect(rowsOfOwner(), 'while it stands, the measure is a row of ITS OWNER, bounded by forty looks')
      .to.deep.eq([{family: 'condition', what: WHAT, boundMs: BOUND_MS}]);

    box = {left: 24, top: 40, width: 120, height: 160}; // the fit is still solving
    clock.advance(FRAME_MS);
    await microtasks();
    expect(m.done(), 'a box that moved is not at rest').to.eq(false);

    clock.advance(FRAME_MS - 1);
    await microtasks();
    expect(m.done(), 'no look comes between two frames of the clock').to.eq(false);
    clock.advance(1);
    await microtasks();
    expect(m.done(), 'two looks agree').to.eq(true);
    expect(m.rect()?.left, 'the rect where the box stands').to.eq(24);
    expect(looks).to.deep.eq([0, FRAME_MS, 2 * FRAME_MS]);
    const [first, second] = looks.slice(-2);
    expect(second - first, 'the agreeing looks are a frame apart on the kernel\'s clock — never one read taken twice')
      .to.eq(FRAME_MS);
    expect(rowsOfOwner(), 'nothing of it stands').to.deep.eq([]);
    expect(clock.pending(), 'no look and no bound left armed').to.eq(0);
  });

  it('a box that keeps moving: the count — forty looks, a frame apart — ends it with the last look\'s rect', async () => {
    let step = 0;
    const moving = (): HTMLElement => {
      looks.push(clock.now());
      const at = step++;
      return {getBoundingClientRect: () => rectOf({left: at, top: 0, width: 50, height: 50})} as unknown as HTMLElement;
    };
    let done = false;
    let rect: DOMRect | undefined;
    void stableRect(owner, WHAT, moving).then((r) => {
      done = true;
      rect = r;
    });
    clock.advance(COUNT_MS - 1);
    await microtasks();
    expect(done, 'still looking before its fortieth look').to.eq(false);
    clock.advance(1);
    await microtasks();
    expect(done, 'the fortieth look ends it').to.eq(true);
    expect(looks.length, 'the copies\' own forty looks').to.eq(STABLE_RECT_LOOKS);
    expect(rect?.left, 'where the LAST look saw the box').to.eq(STABLE_RECT_LOOKS - 1);
    expect(rowsOfOwner()).to.deep.eq([]);
    expect(clock.pending()).to.eq(0);
  });

  it('`atBound: \'nothing\'` — a box that never stood still is no box: nothing at the count\'s end, never where it passed', async () => {
    let step = 0;
    const moving = (): HTMLElement => {
      const at = step++;
      return {getBoundingClientRect: () => rectOf({left: at, top: 0, width: 50, height: 50})} as unknown as HTMLElement;
    };
    let done = false;
    let rect: DOMRect | undefined = rectOf({left: -1, top: 0, width: 1, height: 1});
    void stableRect(owner, WHAT, moving, {atBound: 'nothing'}).then((r) => {
      done = true;
      rect = r;
    });
    clock.advance(COUNT_MS - 1);
    await microtasks();
    expect(done, 'still looking before its fortieth look').to.eq(false);
    clock.advance(1);
    await microtasks();
    expect(done, 'the fortieth look ends it').to.eq(true);
    expect(rect, 'with nothing — the caller\'s honest fallback').to.eq(undefined);
    expect(rowsOfOwner()).to.deep.eq([]);
    expect(clock.pending()).to.eq(0);
  });

  it('`atBound: \'nothing\'` changes only the bound: a box that settles is still handed over', async () => {
    box = {left: 70, top: 30, width: 90, height: 120};
    const m = {done: false, rect: undefined as DOMRect | undefined};
    void stableRect(owner, WHAT, read, {atBound: 'nothing'}).then((r) => {
      m.done = true;
      m.rect = r;
    });
    clock.advance(FRAME_MS);
    await microtasks();
    expect(m.done).to.eq(true);
    expect(m.rect?.left).to.eq(70);
  });

  it('a box gone on the last look: nothing at the bound — only the last look\'s box is handed over', async () => {
    let step = 0;
    const flickering = (): HTMLElement | null => {
      const at = step++;
      return at === STABLE_RECT_LOOKS - 1 ? null :
        {getBoundingClientRect: () => rectOf({left: at, top: 0, width: 50, height: 50})} as unknown as HTMLElement;
    };
    let done = false;
    let rect: DOMRect | undefined = rectOf({left: -1, top: 0, width: 1, height: 1});
    void stableRect(owner, WHAT, flickering).then((r) => {
      done = true;
      rect = r;
    });
    clock.advance(COUNT_MS);
    await microtasks();
    expect(done).to.eq(true);
    expect(rect).to.eq(undefined);
  });

  it('a missing box: nothing, at the fortieth look — the forty frames the copies gave it, never the slow bound', async () => {
    const m = measure();
    clock.advance(COUNT_MS - 1);
    await microtasks();
    expect(m.done()).to.eq(false);
    clock.advance(1);
    await microtasks();
    expect(m.done()).to.eq(true);
    expect(m.rect()).to.eq(undefined);
    expect(looks.length).to.eq(STABLE_RECT_LOOKS);
  });

  it('a box no larger than `minPx` on a side is no box yet: the fleet\'s 4 px refuses what the default 2 px takes', async () => {
    box = {left: 300, top: 20, width: 3, height: 3};
    const thin = measure({minPx: 4});
    const taken = measure();
    clock.advance(FRAME_MS);
    await microtasks();
    expect(taken.done(), 'two looks of a 3 px box agree').to.eq(true);
    expect(taken.rect()?.left).to.eq(300);
    expect(thin.done(), 'a 3 px sliver is no anchor of 4 px').to.eq(false);
    clock.advance(BOUND_MS);
    await microtasks();
    expect(thin.done()).to.eq(true);
    expect(thin.rect(), 'never a box — nothing at the bound').to.eq(undefined);
  });

  it('a page that does not paint: a look every fallback, and the count ends it at the slow pace', async () => {
    // (The same manual clock whose frames never come: the page gives no frame, the probe tick's fallback looks.)
    setFlowClock({...clock, nextFrame: () => () => {}});
    const m = measure();
    clock.advance(STABLE_RECT_LOOK_MS - 1);
    await microtasks();
    expect(looks, 'no frame, no look before the fallback').to.deep.eq([0]);
    clock.advance(1);
    await microtasks();
    expect(looks, 'the fallback looks').to.deep.eq([0, STABLE_RECT_LOOK_MS]);
    clock.advance((STABLE_RECT_LOOKS - 1) * STABLE_RECT_LOOK_MS - STABLE_RECT_LOOK_MS - 1);
    await microtasks();
    expect(m.done(), 'still looking').to.eq(false);
    clock.advance(1);
    await microtasks();
    expect(m.done(), 'over at the fortieth fallback look').to.eq(true);
    expect(m.rect()).to.eq(undefined);
    expect(looks.length).to.eq(STABLE_RECT_LOOKS);
    expect(clock.pending(), 'no look and no bound left armed').to.eq(0);
  });

  it('its OWNER ends mid-wait: nothing, at once — no look after it, no row, no timer, no scope left standing', async () => {
    box = {left: 0, top: 0, width: 80, height: 80};
    let step = 0;
    const moving = (): HTMLElement => {
      looks.push(clock.now());
      const at = step++;
      return {getBoundingClientRect: () => rectOf({left: at, top: 0, width: 80, height: 80})} as unknown as HTMLElement;
    };
    let done = false;
    let rect: DOMRect | undefined = rectOf({left: -1, top: 0, width: 1, height: 1});
    void stableRect(owner, WHAT, moving).then((r) => {
      done = true;
      rect = r;
    });
    clock.advance(3 * FRAME_MS);
    await microtasks();
    expect(done).to.eq(false);
    expect(rowsOfOwner()).to.have.length(1);
    const looked = looks.length;

    owner.end({how: 'cancelled', reason: 'the scene was torn down'});
    await microtasks();
    expect(done, 'over at once — the clock did not move').to.eq(true);
    expect(rect, 'with nothing').to.eq(undefined);
    expect(rowsOfOwner(), 'no row of the wait table').to.deep.eq([]);
    expect(clock.pending(), 'no look and no bound left armed').to.eq(0);
    expect(liveScopeCount(), 'no scope of it left standing').to.eq(scopesBefore);
    clock.advance(BOUND_MS);
    expect(looks.length, 'no look after its owner').to.eq(looked);
  });

  it('an owner that has ALREADY ended: nothing, at once — not one look', async () => {
    box = {left: 0, top: 0, width: 80, height: 80};
    owner.end();
    const m = measure();
    await microtasks();
    expect(m.done()).to.eq(true);
    expect(m.rect()).to.eq(undefined);
    expect(looks).to.deep.eq([]);
    expect(waitTable().filter((row) => row.what === WHAT)).to.deep.eq([]);
    expect(clock.pending()).to.eq(0);
  });
});
