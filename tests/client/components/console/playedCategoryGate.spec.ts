/*
 * «РАЗЫГРАНО»: THE GATE OVER THE CATEGORY'S FLIGHT NEVER STANDS OVER NOTHING (issues #226–#232).
 *
 * While a category opens or closes, every press but B is swallowed (`played-category-flight`). On a page that paints
 * one frame a second the opening lasts six seconds and more, and three of its stretches stood on timers the wait graph
 * does not read: the floor's start and the flight on a `guarantee`, the frame beat on an `after`. The liveness arbiter
 * saw a gate over an unchanged picture with NOTHING in flight, and called a working flight «presses-no-effect».
 *
 * The judge here is the product's own: the arbiter (`observeLiveness`), fed the count `quietAbsorbed` would feed it —
 * a press swallowed since the last look, a gate still shut, and `flightsInTheAir()` empty (the supervisor's condition
 * is pinned word for word by `consoleLiveness.spec`). GSAP never ticks in these tests (they wait only on microtasks):
 * that IS the starved page, where every flight ends on its own bound. Beside it stands THE LAW OF THE GATES
 * (`inputGateLaw`), which judges the same presses at the swallow by the gate's own scope.
 */
import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {nextTick} from 'vue';
import {gsap} from 'gsap';
import ConsolePlayedCategoryView from '@/client/components/console/played/ConsolePlayedCategoryView.vue';
import {initialLivenessState, LIVENESS_PRESSED_GRACE_MS, observeLiveness} from '@/client/console/consoleLiveness';
import {resetConsolePlayedUi} from '@/client/console/consolePlayedUi';
import {inputAbsorbSnapshot} from '@/client/console/inputAbsorb';
import {judgeSwallow, notePressGotThrough, resetInputGateLawForTest, SwallowVerdict} from '@/client/console/inputGateLaw';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {resetCategoryDirector} from '@/client/console/played/playedCategoryDirector';
import {playedCategoryState, resetPlayedCategoryView} from '@/client/console/played/playedCategoryView';
import {flightsInTheAir} from '@/client/console/waitGraph/flightsInTheAir';
import {reduceMotionOverrideState} from '@/client/utils/reducedMotion';
import {CardType} from '@/common/cards/CardType';
import {CardModel} from '@/common/models/CardModel';
import {GamepadIntent, SemanticButton} from '@/client/gamepad/gamepadPollModel';
import {getCards, byType} from '@/client/cards/ClientCardManifest';

const CARDS: Array<CardModel> = getCards(byType(CardType.ACTIVE)).slice(0, 4).map((c) => ({name: c.name}) as CardModel);
const GATE = 'played-category-flight';

function press(button: SemanticButton): GamepadIntent {
  return {kind: 'press', button};
}

describe('«Разыграно» · the gate over the category\'s flight stands only over a declared motion', () => {
  let clock: ManualFlowClock;
  let reducedWas: boolean;
  let rectWas: typeof HTMLElement.prototype.getBoundingClientRect;
  const mounted: Array<{unmount: () => void}> = [];
  /** The moments (every 20 ms) the gate was shut with nothing in flight — on the page's clock. */
  let overNothingAt: Array<number> = [];
  /** What other specs left in the air (the bundle shares the kernel): never this page's motion. */
  let leftover: ReadonlyArray<string> = [];

  /** `flightsInTheAir()` — the judge's own reader — less what stood before this page was mounted. */
  function inTheAir(): string {
    return flightsInTheAir().split('+').filter((name) => name !== '' && !leftover.includes(name)).join('+');
  }

  /** `frameMs` — how often the page paints (16 = a healthy page, 1000 = one frame a second). */
  function page(frameMs: number): void {
    clock = createManualClock(0);
    const base = clock;
    setFlowClock({
      ...base,
      nextFrame: (fn) => {
        const handle = base.setTimeout(fn, frameMs - (base.now() % frameMs));
        return () => base.clearTimeout(handle);
      },
    });
  }

  beforeEach(() => {
    leftover = flightsInTheAir().split('+').filter((name) => name !== '');
    expect(leftover.filter((name) => name.includes('category')), 'nothing of THIS view is ever taken for a leftover').to.deep.eq([]);
    page(16);
    overNothingAt = [];
    resetInputGateLawForTest();
    reducedWas = reduceMotionOverrideState.enabled;
    reduceMotionOverrideState.enabled = false;
    // JSDOM lays nothing out: every box is given one size, so the flight has where to leave from and where to land.
    rectWas = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = () =>
      ({x: 0, y: 0, left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, toJSON: () => ({})}) as DOMRect;
  });
  afterEach(() => {
    mounted.splice(0).forEach((w) => w.unmount());
    HTMLElement.prototype.getBoundingClientRect = rectWas;
    reduceMotionOverrideState.enabled = reducedWas;
    resetCategoryDirector();
    resetPlayedCategoryView();
    resetConsolePlayedUi();
    setFlowClock(undefined);
  });

  function make(phase: 'opening' | 'open', offPageRect: () => {x: number, y: number, w: number, h: number} = () => ({x: 5, y: 5, w: 100, h: 140})) {
    playedCategoryState.category = 'active';
    playedCategoryState.names = CARDS.map((c) => c.name);
    playedCategoryState.focusIndex = 0;
    playedCategoryState.flights = [];
    playedCategoryState.holdCards = false;
    playedCategoryState.frameOn = phase === 'open';
    playedCategoryState.phase = phase;
    const wrapper = mount(ConsolePlayedCategoryView, {
      props: {cards: CARDS, offPageRect},
      global: {mocks: {$t: (s: string) => s}, stubs: {ConsolePlayedCardLite: true, GamepadGlyph: true}},
    });
    mounted.push(wrapper);
    return wrapper;
  }

  /** The floor's fade: its start stays pending until `start()` (the compositor's first frame after the raster). */
  function pendingFloor(wrapper: ReturnType<typeof make>): () => void {
    const panel = (wrapper.element as HTMLElement).querySelector<HTMLElement>('.con-played-cat__panel');
    let start: () => void = () => {};
    const ready = new Promise<void>((resolve) => {
      start = resolve;
    });
    (panel as unknown as {getAnimations: () => Array<unknown>}).getAnimations =
      () => [{transitionProperty: 'opacity', pending: true, ready}];
    return start;
  }

  async function settle(): Promise<void> {
    for (let i = 0; i < 12; i++) {
      await Promise.resolve();
    }
    await nextTick();
  }

  const shut = () => inputAbsorbSnapshot().active.includes(GATE);

  /** Let `ms` pass in small steps, the promises between them run — every step asks what the gate stands over. */
  async function pass(ms: number, step = 20): Promise<void> {
    for (let t = 0; t < ms; t += step) {
      clock.advance(step);
      await settle();
      if (shut() && inTheAir() === '') {
        overNothingAt.push(clock.now());
      }
    }
  }

  /**
   * THE SUPERVISOR'S SECOND, over `seconds`: the player presses A twice, then one look — the count a gate swallowed
   * over nothing, and the arbiter's verdict. The picture never changes: that is the case (#226–#232). `law` — every
   * verdict the law gave at a swallow, and `lawStalled` — the arbiter fed the presses the law calls `still`.
   */
  async function judged(wrapper: ReturnType<typeof make>, seconds: number, at?: (second: number) => void) {
    let state = initialLivenessState(clock.now());
    let lawState = initialLivenessState(clock.now());
    let seen = inputAbsorbSnapshot().absorbed;
    let overNothing = 0;
    let still = 0;
    let presses = 0;
    const looks: Array<{shut: boolean, flights: string}> = [];
    const law = new Set<SwallowVerdict>();
    let stalled = false;
    let lawStalled = false;
    for (let s = 1; s <= seconds; s++) {
      at?.(s);
      for (let half = 0; half < 2; half++) {
        const before = inputAbsorbSnapshot().absorbed;
        wrapper.vm.handleIntent(press('confirm'));
        presses++;
        if (inputAbsorbSnapshot().absorbed > before) {
          const judgedAtSwallow = judgeSwallow([GATE]);
          law.add(judgedAtSwallow);
          still += judgedAtSwallow === 'still' ? 1 : 0;
        } else {
          notePressGotThrough();
        }
        await pass(500);
      }
      const now = inputAbsorbSnapshot().absorbed;
      const look = {shut: shut(), flights: inTheAir()};
      looks.push(look);
      if (now > seen && look.shut && look.flights === '') {
        overNothing += now - seen;
      }
      seen = now;
      const asSeen = (counted: number) => ({
        now: clock.now(), promptLive: true, accepting: true, inFlight: [], presses, dropped: 0, absorbed: counted, signature: 'the same picture',
      });
      const verdict = observeLiveness(state, asSeen(overNothing));
      state = verdict.state;
      stalled = stalled || verdict.verdict.stalled;
      const lawVerdict = observeLiveness(lawState, asSeen(still));
      lawState = lawVerdict.state;
      lawStalled = lawStalled || lawVerdict.verdict.stalled;
    }
    return {looks, overNothing, stalled, law: [...law], lawStalled, shutFor: looks.filter((l) => l.shut).length};
  }

  it('one frame a second: an opening longer than the arbiter\'s patience is a flight at every look, never a stall', async () => {
    page(1000);
    const wrapper = make('opening');
    const start = pendingFloor(wrapper);
    await settle(); // (a press is a task of its own: never inside the one that mounts the view)
    // The floor starts three seconds in; nothing the page paints ever moves the cards (GSAP's clock stands still).
    const verdict = await judged(wrapper, 12, (second) => {
      if (second === 4) {
        start();
      }
    });
    expect(verdict.shutFor * 1000, 'the gate stood longer than the patience — the case is the one that was named')
      .to.be.greaterThan(LIVENESS_PRESSED_GRACE_MS);
    expect(verdict.stalled, 'a working flight is not a stall').to.be.false;
    expect(verdict.law, 'the law: every press it took was over its own motion').to.deep.eq(['moving']);
    expect(verdict.lawStalled, '…so by the law it is no stall either').to.be.false;
    expect(verdict.looks.filter((l) => l.shut && l.flights === ''), 'the gate never stood over nothing').to.deep.eq([]);
    expect(overNothingAt, '…not for one moment between the looks').to.deep.eq([]);
    expect(playedCategoryState.phase, '…and it ended by itself').to.eq('open');
    expect(shut()).to.be.false;
  });

  it('one frame a second: the way home is a flight at every look too, and ends by itself', async () => {
    page(1000);
    const wrapper = make('open');
    await settle();
    wrapper.vm.handleIntent(press('back'));
    expect(playedCategoryState.phase).to.eq('closing');
    const verdict = await judged(wrapper, 5);
    expect(verdict.shutFor, 'the close flew').to.be.greaterThan(0);
    expect(verdict.law, 'the law: every press it took was over its own motion').to.deep.eq(['moving']);
    expect(verdict.looks.filter((l) => l.shut && l.flights === '')).to.deep.eq([]);
    expect(overNothingAt).to.deep.eq([]);
    expect(wrapper.emitted('settled-closed')).to.have.length(1);
    expect(playedCategoryState.phase).to.eq('closed');
  });

  it('the bounds are the ones they were: 4 s for the floor, 2.57 s for the flight, 220 ms for the frame', async () => {
    const wrapper = make('opening');
    pendingFloor(wrapper); // a start that never resolves
    await pass(100);
    expect(playedCategoryState.holdCards, 'the cards are placed and held').to.be.true;
    await pass(3800);
    expect(playedCategoryState.frameOn, 'the floor is still waited for').to.be.false;
    // 4 s + 2.57 s from here the flight snaps to its end — not before.
    await pass(2400);
    expect(playedCategoryState.frameOn, 'the flight is still in its time').to.be.false;
    await pass(400);
    expect(playedCategoryState.frameOn, 'the flight snapped to its end').to.be.true;
    expect(playedCategoryState.phase).to.eq('opening');
    await pass(400);
    expect(playedCategoryState.phase, 'the frame beat and the paints over it').to.eq('open');
    expect(overNothingAt, 'a page that paints: every moment of it is a declared motion too').to.deep.eq([]);
  });

  for (const [name, frameMs] of [['that paints', 16], ['with one frame a second', 1000]] as const) {
    it(`CONTROL — a phase nothing moves any more is still named, on a page ${name}`, async () => {
      page(frameMs);
      const wrapper = make('open');
      await pass(500); // (the album's strip waits for its first frame — a motion of the view's own)
      playedCategoryState.phase = 'opening'; // a flag left up by nobody's flight
      await settle();
      const verdict = await judged(wrapper, 8);
      expect(verdict.looks.every((l) => l.shut && l.flights === ''), 'the gate stands over nothing').to.be.true;
      expect(verdict.stalled, 'a gate that will never open is a stall').to.be.true;
      expect(verdict.law, 'the law: it stands over nothing at every press, whoever else is in the air').to.deep.eq(['still']);
      expect(verdict.lawStalled, '…and by the law it is a stall too').to.be.true;
    });
  }

  describe('A STEP THAT THROWS takes its phase with it', () => {
    let errorWas: typeof console.error;
    let warnWas: typeof console.warn;
    beforeEach(() => {
      errorWas = console.error;
      warnWas = console.warn;
      console.error = () => {};
      console.warn = () => {};
    });
    afterEach(() => {
      console.error = errorWas;
      console.warn = warnWas;
    });
    const boom = () => {
      throw new Error('boom — the measure of this test');
    };

    it('the opening\'s measure: the category stands open, with no flight left over it', async () => {
      const wrapper = make('opening', boom);
      await pass(600);
      expect(playedCategoryState.phase).to.eq('open');
      expect(playedCategoryState.flights).to.deep.eq([]);
      expect(playedCategoryState.holdCards, 'the cards are shown').to.be.false;
      expect(shut()).to.be.false;
      wrapper.vm.handleIntent(press('back'));
      await pass(600);
      expect(playedCategoryState.phase, '…and B still leads home (its own flight has nowhere to land either)').to.eq('closed');
    });

    it('the floor\'s start: the held cards still go', async () => {
      const wrapper = make('opening');
      const panel = (wrapper.element as HTMLElement).querySelector<HTMLElement>('.con-played-cat__panel');
      (panel as unknown as {getAnimations: () => Array<unknown>}).getAnimations = boom;
      await pass(600);
      expect(playedCategoryState.holdCards, 'the flight was built').to.be.true;
      await pass(3600);
      expect(playedCategoryState.phase).to.eq('open');
      expect(shut()).to.be.false;
    });

    it('the close\'s measure: the category is closed, and its table is told', async () => {
      let broken = false;
      const wrapper = make('open', () => {
        if (broken) {
          boom();
        }
        return {x: 5, y: 5, w: 100, h: 140};
      });
      await settle();
      broken = true;
      wrapper.vm.handleIntent(press('back'));
      await pass(600);
      expect(playedCategoryState.phase).to.eq('closed');
      expect(wrapper.emitted('settled-closed')).to.have.length(1);
      expect(shut()).to.be.false;
    });
  });

  describe('B while the cards are in the air works as it did', () => {
    it('before the floor has started: home at once — nothing had moved yet', async () => {
      const wrapper = make('opening');
      pendingFloor(wrapper);
      await pass(600);
      expect(playedCategoryState.holdCards).to.be.true;
      wrapper.vm.handleIntent(press('back'));
      await settle();
      expect(playedCategoryState.phase).to.eq('closed');
      expect(wrapper.emitted('settled-closed')).to.have.length(1);
    });

    it('in flight: the same timeline turns back, and the category closes', async () => {
      const wrapper = make('opening');
      const start = pendingFloor(wrapper);
      await pass(100);
      start();
      await settle();
      gsap.globalTimeline.time(gsap.globalTimeline.time() + 0.4);
      expect(playedCategoryState.phase).to.eq('opening');
      wrapper.vm.handleIntent(press('back'));
      await settle();
      expect(playedCategoryState.phase, 'it flies back — no jump').to.eq('opening');
      gsap.globalTimeline.time(gsap.globalTimeline.time() + 3);
      await settle();
      expect(playedCategoryState.phase).to.eq('closed');
      expect(wrapper.emitted('settled-closed')).to.have.length(1);
    });

    it('a second B on the way home snaps it closed', async () => {
      const wrapper = make('open');
      await settle();
      wrapper.vm.handleIntent(press('back'));
      await settle();
      expect(playedCategoryState.phase).to.eq('closing');
      wrapper.vm.handleIntent(press('back'));
      await settle();
      expect(playedCategoryState.phase).to.eq('closed');
      expect(wrapper.emitted('settled-closed')).to.have.length(1);
    });

    it('a B with no flight to turn back is SAID to be swallowed — it changed nothing', async () => {
      const wrapper = make('opening');
      const before = inputAbsorbSnapshot().absorbed;
      wrapper.vm.handleIntent(press('back')); // the first frame: the flight is not built yet
      expect(playedCategoryState.phase).to.eq('opening');
      expect(inputAbsorbSnapshot().absorbed, 'the swallow is on the ledger').to.eq(before + 1);
      expect(inputAbsorbSnapshot().recent.at(-1)?.name).to.eq(GATE);
    });
  });
});
