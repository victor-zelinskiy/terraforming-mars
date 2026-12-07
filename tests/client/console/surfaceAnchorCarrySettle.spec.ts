/*
 * THE CARRY WAITS FOR ITS DESTINATION TO STAND STILL — AS ONE WAIT OF THE KERNEL (FREEZE ZERO, stage 3: every wait
 * bounded and owned; `surfaceMotionDirector.settledRects`).
 *
 * A carried object (the card a workspace hands to its next stage) is pinned at its departure rect and only TRAVELS
 * once the surface it lands in has stopped laying itself out. That settle was a look re-armed on `probeTick` twelve
 * times, owned by nobody: a game screen that left under it kept looking — the probe tick's release comes due at the
 * screen's end — and then started the travel tweens on a surface that was gone. Now it is the shared measure of a box
 * standing still (`stableRects`): a row of the game screen's scope in the kernel's table, met by two agreeing looks of
 * the boxes read without their pins, bounded by twelve looks (the travel then goes anyway), and over — with no
 * travel — when the screen leaves.
 */
import {expect} from 'chai';
import {gsap} from 'gsap';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {resetFlowKernel, waitTable} from '@/client/console/kernel/flowScope';
import {beginConsoleSession, endConsoleSession, resetConsoleSession} from '@/client/console/session/consoleSession';
import {carryAnchorsHome} from '@/client/console/surfaceMotion/surfaceMotionDirector';
import {captureSurfaceDeparture, resetSurfaceMotion, surfaceMotionState} from '@/client/console/surfaceMotion/surfaceMotionState';

/** The manual clock's frame (`createManualClock`: `advance(16)` paints once): a look of the measure on a page that paints. */
const FRAME_MS = 16;
const WHAT = 'the carried objects\' destination stands still';

type Box = {left: number, top: number, width: number, height: number};

function sized(el: HTMLElement, box: () => Box): HTMLElement {
  el.getBoundingClientRect = () => {
    const b = box();
    return {...b, x: b.left, y: b.top, right: b.left + b.width, bottom: b.top + b.height, toJSON: () => b} as DOMRect;
  };
  return el;
}

async function microtasks(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

describe('the anchor carry — its destination\'s settle is one wait of the game screen, bounded, gone with it', () => {
  let clock: ManualFlowClock;
  /** Where the arriving card's box stands now (the surface still laying itself out moves it). */
  let home: Box;
  let card: HTMLElement;

  /** A departure captured off the outgoing composer (its card at 300,200), and the arriving surface with the same card. */
  function departAndArrive(): HTMLElement {
    const outgoing = sized(document.createElement('div'), () => ({left: 0, top: 0, width: 800, height: 600}));
    const panel = sized(document.createElement('div'), () => ({left: 0, top: 0, width: 800, height: 600}));
    panel.setAttribute('data-motion-panel', '');
    const theirs = sized(document.createElement('div'), () => ({left: 300, top: 200, width: 120, height: 168}));
    theirs.setAttribute('data-motion-anchor', 'card:X');
    panel.appendChild(theirs);
    outgoing.appendChild(panel);
    document.body.appendChild(outgoing);
    captureSurfaceDeparture('action-composer', outgoing);
    outgoing.remove();
    const arriving = document.createElement('div');
    card = sized(document.createElement('div'), () => home);
    card.setAttribute('data-motion-anchor', 'card:X');
    arriving.appendChild(card);
    document.body.appendChild(arriving);
    return arriving;
  }
  const rows = () => waitTable().filter((row) => row.what === WHAT);
  const travels = () => gsap.getTweensOf(card).filter((t) => t.duration() > 0).length;

  beforeEach(() => {
    resetFlowKernel();
    resetConsoleSession();
    clock = createManualClock(0);
    setFlowClock(clock);
    resetSurfaceMotion();
    home = {left: 40, top: 60, width: 120, height: 168};
  });
  afterEach(() => {
    if (card !== undefined) {
      gsap.killTweensOf(card);
    }
    resetSurfaceMotion();
    document.body.innerHTML = '';
    setFlowClock(undefined);
    resetConsoleSession();
    resetFlowKernel();
  });

  it('a destination that stands still: the travel starts on the second agreeing look — the wait a row of the game screen\'s scope', async () => {
    beginConsoleSession();
    const arriving = departAndArrive();
    expect(carryAnchorsHome(arriving, 'reveal'), 'a carry started').to.eq(true);
    expect(surfaceMotionState.carrying, 'the receiving surface poses for it').to.eq(true);
    expect(rows().map((row) => row.owner), 'one row, the game screen\'s').to.have.length(1);
    expect(rows()[0].owner).to.match(/^session:game#/);
    expect(travels(), 'pinned at its departure — nothing travels yet').to.eq(0);
    clock.advance(FRAME_MS);
    await microtasks();
    expect(rows(), 'two looks agreed').to.deep.eq([]);
    expect(travels(), 'the object travels home').to.eq(1);
  });

  it('a destination that never stands still: the travel goes at the twelfth look — never stranded on its pin', async () => {
    beginConsoleSession();
    let moved = 0;
    const arriving = departAndArrive();
    const moving = card.getBoundingClientRect;
    card.getBoundingClientRect = () => {
      moved += 7;
      home = {...home, left: 40 + moved};
      return moving.call(card);
    };
    carryAnchorsHome(arriving, 'reveal');
    clock.advance(11 * FRAME_MS - 1);
    await microtasks();
    expect(travels(), 'still looking before its twelfth look').to.eq(0);
    expect(rows()).to.have.length(1);
    clock.advance(1);
    await microtasks();
    expect(rows(), 'the wait ended on its twelfth look').to.deep.eq([]);
    expect(travels(), 'and the object travels from wherever the box is').to.eq(1);
  });

  it('the game screen leaves mid-settle: the wait ends with it, and nothing travels on a surface that is gone', async () => {
    const session = beginConsoleSession();
    let moved = 0;
    const arriving = departAndArrive();
    const moving = card.getBoundingClientRect;
    card.getBoundingClientRect = () => {
      moved += 7;
      home = {...home, left: 40 + moved};
      return moving.call(card);
    };
    carryAnchorsHome(arriving, 'reveal');
    clock.advance(3 * FRAME_MS);
    endConsoleSession('the game screen left', session);
    await microtasks();
    expect(rows(), 'the wait went with the screen').to.deep.eq([]);
    clock.advance(20 * FRAME_MS);
    await microtasks();
    expect(travels(), 'no travel for a screen that left').to.eq(0);
    expect(surfaceMotionState.carrying, 'the carry\'s pose is released with the screen').to.eq(false);
  });
});
