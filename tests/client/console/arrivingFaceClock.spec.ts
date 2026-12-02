import {expect} from 'chai';
import {flushPromises} from '@vue/test-utils';
import {awaitArrivingFace} from '@/client/console/cardReaction/cardReactionDirector';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {resetCeilingStats} from '@/client/console/waitGraph/ceilingWait';
import {causeOf} from '@/common/diagnostics/cause';

/**
 * A REACTOR'S FACE THAT IS ARRIVING (PL-1098) is waited for while its arrival is LIVE — a deal still carrying it in, an
 * entrance still running — never for a budget counted from the question (FLAKE ZERO Ф4, class N). Counted from the
 * question, 2.4 s ran out under a deal a slow frame had stretched: the reactor rose at the stage beside the card about
 * to stand in its place (the chain's own place wait), or found no face and its answer came out of nowhere (the start's
 * corporation face). Both stand on `awaitArrivingFace`; the kernel's clock is the spec's.
 */
describe('awaitArrivingFace — the budget counts from the last moment the arrival was live', () => {
  let clock: ManualFlowClock;
  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
  });
  afterEach(() => {
    setFlowClock(undefined);
  });
  const step = async (ms: number) => {
    for (let left = ms; left > 0; left -= 50) {
      clock.advance(Math.min(50, left));
      await flushPromises();
    }
  };
  type Result = {face: string | undefined, waited: boolean, late: boolean};
  const NODE = {id: 'spec:arriving-face', owner: 'arrivingFaceClock.spec', what: 'a face arriving'};

  it('a face whose deal is still carrying it in is waited for past the old 2.4 s — and found where it lands', async () => {
    let dealing = true;
    let face: string | undefined = undefined;
    let result: Result | undefined;
    void awaitArrivingFace({
      find: () => face, live: () => dealing, over: () => false, budgetMs: 2_400, ceilingMs: 8_000, node: NODE,
    }).then((r) => {
      result = r;
    });
    await step(4_000);
    expect(result, 'the deal is still live — no second instance at the stage').to.eq(undefined);
    dealing = false;
    face = 'the seat';
    await step(100);
    expect(result).to.deep.eq({face: 'the seat', waited: true, late: false});
  });

  it('once the arrival stops being live the budget runs from THAT moment', async () => {
    let dealing = true;
    let result: Result | undefined;
    void awaitArrivingFace({
      find: () => undefined, live: () => dealing, over: () => false, budgetMs: 2_400, ceilingMs: 8_000, node: NODE,
    }).then((r) => {
      result = r;
    });
    await step(3_000);
    dealing = false; // the hold let go — and the face never stood
    await step(2_200);
    expect(result, 'still inside the budget counted from the last live moment').to.eq(undefined);
    await step(400);
    expect(result).to.deep.eq({face: undefined, waited: true, late: true});
  });

  it('nothing arriving: the plain budget, as before', async () => {
    let result: Result | undefined;
    void awaitArrivingFace({
      find: () => undefined, live: () => false, over: () => false, budgetMs: 2_400, ceilingMs: 8_000, node: NODE,
    }).then((r) => {
      result = r;
    });
    await step(2_300);
    expect(result).to.eq(undefined);
    await step(200);
    expect(result?.late).to.eq(true);
  });

  it('an arrival that never ends is bounded by the ceiling', async () => {
    let result: Result | undefined;
    void awaitArrivingFace({
      find: () => undefined, live: () => true, over: () => false, budgetMs: 2_400, ceilingMs: 8_000, node: NODE,
    }).then((r) => {
      result = r;
    });
    await step(7_900);
    expect(result).to.eq(undefined);
    await step(200);
    expect(result?.late, 'a hold nobody lets go never keeps the reactor waiting for ever').to.eq(true);
  });

  /*
   * THE LINE SAYS WHAT REALLY ENDED THE WAIT (#25, 2026-12-01). It printed the hard bound, «did not come in 8000 ms»,
   * over a wait that its 2.4 s budget had ended. Whoever read the journal looked for eight seconds that never were.
   */
  describe('what the ceiling line says', () => {
    let said: Array<string> = [];
    let warn: typeof console.warn;
    beforeEach(() => {
      said = [];
      warn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
      resetCeilingStats();
    });
    afterEach(() => {
      console.warn = warn;
      resetCeilingStats();
    });
    const line = (): string => said.filter((text) => text.startsWith('[wait-graph] ceiling ')).join(' | ');
    const CLASS = {cls: 'wait-graph/ceiling/spec:arriving-face', shape: 'wait-graph/ceiling', tier: 'defect'};

    it('the BUDGET ended it: the time it really stood and that budget, with the hard bound beside them, and the same class', async () => {
      void awaitArrivingFace({find: () => undefined, live: () => false, over: () => false, budgetMs: 2_400, ceilingMs: 8_000, node: NODE});
      await step(2_500);
      expect(line(), line()).to.match(/«a face arriving» did not come in 2450 ms — the wait ended on its ceiling: its budget of 2400 ms from the last sign of it; its bound is 8000 ms$/);
      expect(causeOf(line(), 'warn')).to.deep.include(CLASS);
    });

    it('an arrival live for three seconds, and then gone: the time counts them, and the budget runs from the last sign', async () => {
      let dealing = true;
      void awaitArrivingFace({find: () => undefined, live: () => dealing, over: () => false, budgetMs: 2_400, ceilingMs: 8_000, node: NODE});
      await step(3_000);
      dealing = false;
      await step(2_500);
      expect(line(), line()).to.match(/did not come in 5450 ms — the wait ended on its ceiling: its budget of 2400 ms from the last sign of it; its bound is 8000 ms$/);
      expect(causeOf(line(), 'warn')).to.deep.include(CLASS);
    });

    it('a frame that comes late: the budget was the first to end, and the line never says it ended before a bound that had passed too', async () => {
      void awaitArrivingFace({find: () => undefined, live: () => false, over: () => false, budgetMs: 2_400, ceilingMs: 8_000, node: NODE});
      await flushPromises();
      clock.advance(10_000.4); // one late frame: nothing reads the clock in between (a page's clock has fractions too)
      await flushPromises();
      expect(line(), line()).to.match(/did not come in 10000 ms — the wait ended on its ceiling: its budget of 2400 ms from the last sign of it; its bound is 8000 ms$/);
      expect(line(), line()).not.to.contain('before its bound');
      expect(causeOf(line(), 'warn')).to.deep.include(CLASS);
    });

    it('the hard bound ended it: the line is the one it always was', async () => {
      void awaitArrivingFace({find: () => undefined, live: () => true, over: () => false, budgetMs: 2_400, ceilingMs: 8_000, node: NODE});
      await step(8_100);
      expect(line(), line()).to.match(/did not come in 8000 ms — the wait ended on its ceiling$/);
      expect(causeOf(line(), 'warn')).to.deep.include(CLASS);
    });
  });

  it('`over` ends it at once, with no face and no lateness (the chain moved on / nothing arrives any more)', async () => {
    let gone = false;
    let result: Result | undefined;
    void awaitArrivingFace({
      find: () => undefined, live: () => true, over: () => gone, budgetMs: 2_400, ceilingMs: 8_000, node: NODE,
    }).then((r) => {
      result = r;
    });
    await step(500);
    gone = true;
    await step(100);
    expect(result).to.deep.eq({face: undefined, waited: true, late: false});
  });
});
