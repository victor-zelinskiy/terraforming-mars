/*
 * A MOTION'S BOUND IS JUDGED AGAINST THE FRAMES THE PAGE PAINTED — in the kernel's own `wait`, as the wait graph's
 * ceilings judge theirs (`waitGraph/ceilingWait.ts`; the frame witness, `kernel/frameWitness.ts`).
 *
 * The nightly monkey's hidden pass on main (#361): a played card's receiving stage waited for its target's return
 * (`flow.wait(motion('a target settles home', tl), {bound})`) on a page the browser had hidden. A hidden page paints
 * no frame and GSAP's time crawls, so no motion can end inside a bound counted on the wall. The bound fired, and the
 * kernel said it as a DEFECT: `flow/bound-wait/surface:played-receiving-stage/a-target-settles-home`, the gate red on
 * a page nobody was looking at. A ceiling wait in the same place says `(planned: <why the page could not paint>)`.
 * The kernel's own motion waits now say the same. A bound that ends a motion on a page that PAINTED is still a lost
 * signal, said as a defect.
 */
import {expect} from 'chai';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {motion, openFlowRoot, resetFlowKernel} from '@/client/console/kernel/flowScope';
import {__resetFrameWitnessForTesting} from '@/client/console/kernel/frameWitness';
import {shapeOf} from '@/common/diagnostics/shapes';

/** A motion that never ends: the tween of a page whose GSAP time does not move. */
const stuckMotion = () => ({finished: new Promise<never>(() => {})});

describe('a motion\'s bound in the kernel — judged against the frames the page painted', () => {
  let clock: ManualFlowClock;
  let warned: Array<string>;
  let originalWarn: typeof console.warn;

  beforeEach(() => {
    resetFlowKernel();
    __resetFrameWitnessForTesting();
    clock = createManualClock(0);
    warned = [];
    originalWarn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      warned.push(args.map(String).join(' '));
    };
  });
  afterEach(() => {
    console.warn = originalWarn;
    setFlowClock(undefined);
    __resetFrameWitnessForTesting();
    resetFlowKernel();
  });

  async function boundOfAMotion(): Promise<string> {
    const owner = openFlowRoot('surface', 'played-receiving-stage');
    const waited = owner.wait(motion('a target settles home', stuckMotion()), {bound: {ms: 1_200}});
    clock.advance(1_200);
    const result = await waited;
    expect(result.status, 'the wait ended on its bound').to.eq('bound');
    owner.end();
    const lines = warned.filter((line) => line.startsWith('[flow] bound '));
    expect(lines, 'the bound is said once').to.have.length(1);
    return lines[0];
  }

  it('on a page that does not paint (hidden): the bound is the honest end, said `(planned: …)` — counted, never a defect', async () => {
    setFlowClock({...clock, nextFrame: () => () => {}});
    const line = await boundOfAMotion();
    expect(line, 'the page\'s reason stands in the line').to.match(/ \(planned: the page gave the motion 0 of 1200 ms[^)]*\)$/);
    const shape = shapeOf(line);
    expect(shape.id).to.eq('flow/bound-wait');
    expect(shape.tier, 'counted, never an event').to.eq('planned');
  });

  it('on a page that painted every frame: the bound is a lost signal — a defect, as it was', async () => {
    setFlowClock(clock);
    const line = await boundOfAMotion();
    expect(line).to.not.match(/planned/);
    const shape = shapeOf(line);
    expect(shape.id).to.eq('flow/bound-wait');
    expect(shape.tier).to.eq('defect');
  });

  it('a wait that is not a motion keeps its bound as it was: a condition never judged by the page\'s paint', async () => {
    setFlowClock({...clock, nextFrame: () => () => {}});
    const owner = openFlowRoot('surface', 'played-receiving-stage');
    const waited = owner.wait({family: 'condition', what: 'a flag that never rises', arm: () => () => {}}, {bound: {ms: 1_200}});
    clock.advance(1_200);
    expect((await waited).status).to.eq('bound');
    owner.end();
    const line = warned.find((l) => l.startsWith('[flow] bound ')) ?? '';
    expect(line).to.not.match(/planned/);
    expect(shapeOf(line).tier).to.eq('defect');
  });

  /*
   * …AND A RUN's BOUND (the nightly hidden monkey on main, 2026-12-07: «[flow] bound task:the rail chain#2 — the run did
   * not end in 9000 ms» — the action commit's rail chain, its motions standing on a hidden page). Its id carries the
   * label's words, and the shape read the id to the first space: `flow/unshaped`, a defect with no class. Now the id is
   * read to the line's own dash, and a run whose bound came while a MOTION stood under it on a page that did not paint
   * is planned — as a wait's.
   */
  async function boundOfARun(inside: 'motion' | 'condition'): Promise<string> {
    const owner = openFlowRoot('surface', 'action-commit-rail');
    const ran = owner.run('the rail chain', async (run) => {
      await (inside === 'motion' ? run.wait(motion('a token leaves the row', stuckMotion()), {bound: {ms: 60_000, quiet: 'the run is bounded'}}) :
        run.wait({family: 'condition', what: 'a flag that never rises', arm: () => () => {}}, {bound: {ms: 60_000, quiet: 'the run is bounded'}}));
    }, {bound: {ms: 9_000}});
    clock.advance(9_000);
    expect((await ran).status, 'the run ended on its bound').to.eq('expired');
    owner.end();
    const lines = warned.filter((line) => line.startsWith('[flow] bound '));
    expect(lines, 'the bound is said once').to.have.length(1);
    return lines[0];
  }

  it('a run\'s bound with a motion standing under it, on a page that does not paint: planned, under its class', async () => {
    setFlowClock({...clock, nextFrame: () => () => {}});
    const line = await boundOfARun('motion');
    expect(line).to.match(/^\[flow\] bound task:the rail chain#\d+ — the run did not end in 9000 ms; ended on its bound \(planned: the page gave the motion 0 of 9000 ms[^)]*\)$/);
    const shape = shapeOf(line);
    expect(shape.id, 'an id with words is read whole — never unshaped').to.eq('flow/bound-run');
    expect(shape.tier).to.eq('planned');
  });

  it('a run\'s bound on a page that painted, or with no motion under it: a defect, under its class', async () => {
    setFlowClock(clock);
    const painted = await boundOfARun('motion');
    expect(painted).to.not.match(/planned/);
    expect(shapeOf(painted).id).to.eq('flow/bound-run');
    expect(shapeOf(painted).tier).to.eq('defect');
    warned = [];
    setFlowClock({...clock, nextFrame: () => () => {}});
    const noMotion = await boundOfARun('condition');
    expect(noMotion, 'no motion stood under it: the page\'s paint is no excuse').to.not.match(/planned/);
    expect(shapeOf(noMotion).tier).to.eq('defect');
  });
});
