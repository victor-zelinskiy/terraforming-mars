import {expect} from 'chai';
import {registerInputAbsorber, resetInputAbsorbForTest} from '@/client/console/inputAbsorb';
import {judgeSwallow, resetInputGateLawForTest} from '@/client/console/inputGateLaw';
import {initialLivenessState, observeLiveness} from '@/client/console/consoleLiveness';
import {createFlowSignal, openFlowRoot, resetFlowKernel, settled, signalled} from '@/client/console/kernel/flowScope';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {span, whenPainted} from '@/client/console/session/sessionWaits';

/**
 * A WINDOW BEHIND ANOTHER paints about once a second and may run its timers about as rarely, so a 220 ms beat can end
 * most of a second after its due time. Presses in that gap are a working opening's, not a stall's.
 *
 * A MODEL of «Разыграно»'s opening (gate 9): the same waits in the same order with the same bounds — two painted frames,
 * the floor, the cards' flight (over on its 2.57 s bound), the declared 220 ms beat, two painted frames — on such a page.
 * The press is judged by the law itself, at the press; the stall is the product's own arbiter's. It is a model, not the
 * view: that one is `playedCategoryGate.spec` (it never runs its timers this way).
 *
 * The rule it guards: a declared beat stands for a motion while its WAIT stands, for at most `BEAT_EXCUSE_MAX_MS` from
 * its start. Counted only until its DUE time, this grid named a false stall at 3 presses a second (3 of 10 starting
 * moments) and at every rate from 4 up (10 of 10).
 */
async function opening(pressesPerSecond: number, offsetMs: number): Promise<{counted: number, presses: number, stalled: boolean}> {
  resetFlowKernel();
  resetInputAbsorbForTest();
  resetInputGateLawForTest();
  const base = createManualClock(0);
  base.advance(offsetMs); // where in the page's second the opening begins
  const nextSecond = (at: number) => Math.ceil(at / 1000) * 1000;
  setFlowClock({
    ...base,
    setTimeout: (fn, ms) => base.setTimeout(fn, nextSecond(base.now() + ms) - base.now()),
    nextFrame: (fn) => {
      const handle = base.setTimeout(fn, 1000 - (base.now() % 1000));
      return () => base.clearTimeout(handle);
    },
  });
  const root = openFlowRoot('session', 'slow timers');
  const view = root.open('surface', 'played-category-view');
  let shut = true;
  registerInputAbsorber('played-category-flight', () => shut, {moves: {by: 'run', scope: () => view}, scope: 'all'});
  const floor = createFlowSignal<void>();
  void (async () => {
    await whenPainted(1, 400, view);
    await whenPainted(1, 400, view);
    const ready = new Promise<void>((resolve) => void floor.once(() => resolve()));
    await view.wait(settled('the floor', ready, 'motion'), {bound: {ms: 4000, quiet: 'a model'}});
    await view.wait(signalled('the cards in flight', createFlowSignal<void>(), 'motion'), {bound: {ms: 2570, quiet: 'a model'}});
    await span(220, view);
    await whenPainted(1, 400, view);
    await whenPainted(1, 400, view);
    shut = false;
  })();
  let state = initialLivenessState(base.now());
  let counted = 0;
  let presses = 0;
  let stalled = false;
  const step = 10;
  const every = Math.round(1000 / pressesPerSecond / step) * step;
  for (let t = 0; t < 14_000 && (shut || t < 1000); t += step) {
    base.advance(step);
    for (let i = 0; i < 14; i++) {
      await Promise.resolve();
    }
    if (t === 3000) {
      floor.emit();
    }
    if (t % every === 0 && shut) {
      presses++;
      counted += judgeSwallow(['played-category-flight']) === 'still' ? 1 : 0;
    }
    if (t % 1000 === 990) {
      const look = observeLiveness(state, {now: base.now(), promptLive: true, accepting: true, inFlight: [], presses, dropped: 0,
        absorbed: counted, signature: 'the same picture'});
      state = look.state;
      stalled = stalled || look.verdict.stalled;
    }
  }
  expect(shut, 'the opening ended by itself').to.be.false;
  root.end();
  return {counted, presses, stalled};
}

describe('the law of the input gates — a page whose timers run once a second', () => {
  afterEach(() => {
    resetFlowKernel();
    resetInputAbsorbForTest();
    resetInputGateLawForTest();
    setFlowClock(undefined);
  });

  for (const rate of [2, 4, 8]) {
    it(`${rate} presses a second, whenever in the page's second the opening begins: not one counts, no stall is named`, async () => {
      for (const offset of [0, 300, 600, 900]) {
        const run = await opening(rate, offset);
        expect(run.presses, 'the player really pressed').to.be.greaterThan(rate * 5);
        expect(run.counted, `starting ${offset} ms into the second`).to.eq(0);
        expect(run.stalled, `starting ${offset} ms into the second`).to.be.false;
      }
    });
  }
});
