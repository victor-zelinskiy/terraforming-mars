import {expect} from 'chai';
import {
  BEAT_EXCUSE_MAX_MS, createFlowSignal, delay, FlowScope, motionUnder, openFlowRoot, resetFlowKernel, signalled, waitTable,
} from '@/client/console/kernel/flowScope';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {span} from '@/client/console/session/sessionWaits';

/**
 * WHAT MOVES UNDER A RUN — the question the input gates' law asks of a gate that names its run: «does anything of YOURS
 * move while you swallow presses?». A motion wait is a motion. A sleep is not: a plain one excuses nothing, however it
 * was written (`sleep`, a `delay`, an `after`), and a beat somebody DECLARED (`span`) stands for one only while its
 * wait stands, and never longer than `BEAT_EXCUSE_MAX_MS` from its start — a fifteen-second pause under a gate is a gate
 * over nothing. It is said AS a beat: whoever asks knows that nothing but time passes (`inputGateLaw`).
 */
describe('flow kernel — what moves under a scope', () => {
  let clock: ManualFlowClock;
  let root: FlowScope;

  beforeEach(() => {
    resetFlowKernel();
    clock = createManualClock(0);
    setFlowClock(clock);
    root = openFlowRoot('session', 'motion-under');
  });
  afterEach(() => {
    root.end();
    resetFlowKernel();
    setFlowClock(undefined);
  });

  const flying = (scope: FlowScope) => {
    const over = createFlowSignal<void>();
    void scope.wait(signalled('the cards in flight', over, 'motion'), {bound: {ms: 60_000, quiet: 'a test'}});
    return over;
  };

  it('a motion of the scope, or of anything opened in it, is named — and ends with its wait', () => {
    const gate = root.open('surface', 'the gate');
    expect(motionUnder(gate)).to.eq(undefined);
    const over = flying(gate.open('task', 'the category opens'));
    expect(motionUnder(gate)?.by).to.eq('motion');
    expect(motionUnder(gate)?.what).to.contain('the cards in flight');
    over.emit();
    expect(motionUnder(gate)).to.eq(undefined);
  });

  it('another scope\'s motion is nobody\'s excuse — not a neighbour\'s, not the parent\'s', () => {
    const gate = root.open('surface', 'the gate');
    flying(root.open('surface', 'a neighbour'));
    flying(root);
    expect(motionUnder(gate)).to.eq(undefined);
  });

  it('A SLEEP IN THE GATE\'S OWN SCOPE IS NO MOTION: fifteen seconds of it excuse nothing', () => {
    const gate = root.open('surface', 'the gate');
    void gate.sleep(15_000);
    void gate.wait(delay(300), {bound: {ms: 60_000, quiet: 'a test'}});
    gate.after(300, 'a timer', () => {});
    gate.guarantee(300, 'a release', () => {});
    expect(motionUnder(gate)).to.eq(undefined);
    clock.advance(200);
    expect(motionUnder(gate)).to.eq(undefined);
  });

  it('a DECLARED beat stands for a motion, and says it is a beat', () => {
    const gate = root.open('surface', 'the gate');
    void span(220, gate);
    expect(motionUnder(gate)?.by).to.eq('beat');
    expect(motionUnder(gate)?.what).to.contain('220ms');
    clock.advance(219);
    expect(motionUnder(gate)?.by).to.eq('beat');
    clock.advance(2);
    expect(motionUnder(gate)).to.eq(undefined);
  });

  it('…for as long as its wait stands — a page whose timers run once a second ends it late — and no longer', () => {
    const base = clock;
    setFlowClock({...base, setTimeout: (fn, ms) => base.setTimeout(fn, Math.ceil(ms / 1000) * 1000)});
    const gate = root.open('surface', 'the gate');
    void span(220, gate);
    base.advance(400);
    expect(waitTable().filter((row) => row.what === '220ms'), 'its wait still stands, past its due time').to.have.length(1);
    expect(motionUnder(gate)?.by).to.eq('beat');
    base.advance(BEAT_EXCUSE_MAX_MS);
    expect(motionUnder(gate)).to.eq(undefined);
  });

  it('a real motion under the same scope is said before any beat — whichever began first', () => {
    const gate = root.open('surface', 'the gate');
    void span(220, gate);
    const first = flying(gate);
    expect(motionUnder(gate)?.by).to.eq('motion');
    first.emit();
    expect(motionUnder(gate)?.by).to.eq('beat');
    const second = flying(gate.open('task', 'a later step'));
    expect(motionUnder(gate)?.by).to.eq('motion');
    second.emit();
    expect(motionUnder(gate)?.by).to.eq('beat');
  });

  it(`…and a long one only for its first ${BEAT_EXCUSE_MAX_MS} ms`, () => {
    const gate = root.open('surface', 'the gate');
    void span(15_000, gate);
    clock.advance(BEAT_EXCUSE_MAX_MS - 1);
    expect(motionUnder(gate)?.what).to.contain('15000ms');
    clock.advance(1);
    expect(motionUnder(gate)).to.eq(undefined);
  });

  it('a scope that ended has nothing under it', () => {
    const gate = root.open('surface', 'the gate');
    flying(gate);
    gate.end();
    expect(motionUnder(gate)).to.eq(undefined);
  });

  it('CONTROL — the mark changes no row: a sleep, a delay and a span are the same motion rows as before', () => {
    const scope = root.open('surface', 'any');
    void scope.sleep(120);
    void scope.wait(delay(130), {bound: {ms: 60_130, quiet: 'a test'}});
    void span(140, scope);
    expect(waitTable().map(({family, what, boundMs}) => ({family, what, boundMs}))).to.deep.eq([
      {family: 'motion', what: '120ms', boundMs: 60_120},
      {family: 'motion', what: '130ms', boundMs: 60_130},
      {family: 'motion', what: '140ms', boundMs: 60_140},
    ]);
  });
});
