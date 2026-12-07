/*
 * ConsoleHandDeliveryLayer — the fixed stage of every «cards arrive in the hand» cinematic. A `<script setup>`
 * component (step A of docs/claude/vapor/RECIPES.md) with no props, no emits and nothing exposed: it renders ONE flip
 * proxy per flight of the module state (`handDeliveryState.flights`) and registers each proxy's element under the
 * flight's id (`registerDeliveryEl` — the director animates what `deliveryEl(id)` answers). The lite face is stubbed
 * by name: this spec is about the LAYER — what each face is handed.
 */
import {expect} from 'chai';
import {flushPromises, mount} from '@vue/test-utils';
import {defineComponent, h, nextTick} from 'vue';
import {gsap} from 'gsap';
import {globalConfig} from '../getLocalVue';
import {CardName} from '@/common/cards/CardName';
import {clearDeliveryFlights, deliveryEl, handDeliveryState} from '@/client/console/handDock/handDeliveryState';
import {
  isHandDeliveryActive, resetHandDelivery, runHandIntake, SAFETY_EXTENSIONS_MAX, TARGET_POSE_BUDGET_MS,
} from '@/client/console/handDock/handDeliveryDirector';
import {handBodiesOracle, setHandBodiesOracle} from '@/client/console/handDock/handBodies';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {waitTable} from '@/client/console/kernel/flowScope';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {transferTrailTail} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import ConsoleHandDeliveryLayer from '@/client/components/console/ConsoleHandDeliveryLayer.vue';
import {installMotionClock, MotionClock} from '../../testing/motionClock';

// (A render function, not a template string: the runtime compiler is not in this build.)
const FaceStub = defineComponent({
  name: 'ConsoleCardFaceLite',
  props: {name: String},
  render() {
    return h('i', {'class': 'face-stub', 'data-name': this.name});
  },
});

function layerOf() {
  return mount(ConsoleHandDeliveryLayer, {...globalConfig, global: {...globalConfig.global, stubs: {ConsoleCardFaceLite: FaceStub}}});
}

describe('ConsoleHandDeliveryLayer — the stage of the hand intake', () => {
  afterEach(() => {
    clearDeliveryFlights();
  });

  it('renders the inert stage and one flip proxy per flight: its dock-order z, its card, the face and the back', () => {
    handDeliveryState.flights = [
      {id: 11, name: CardName.ANTS, z: 3},
      {id: 12, name: CardName.BIRDS, z: 7},
    ];
    const wrapper = layerOf();
    const layer = wrapper.find('div.con-handdelivery-layer');
    expect(layer.exists()).to.eq(true);
    expect(wrapper.element, 'the template starts with its root — no comment node before it').to.eq(layer.element);
    expect(layer.attributes('aria-hidden')).to.eq('true');

    const proxies = layer.findAll('.con-deal-proxy');
    expect(proxies.map((p) => p.attributes('data-delivery-card'))).to.deep.eq([CardName.ANTS, CardName.BIRDS]);
    expect(proxies.map((p) => (p.element as HTMLElement).style.zIndex)).to.deep.eq(['3', '7']);
    expect(proxies.map((p) => p.find('.con-deal-proxy__flip > .con-deal-proxy__face > .face-stub').attributes('data-name')))
      .to.deep.eq([CardName.ANTS, CardName.BIRDS]);
    for (const proxy of proxies) {
      expect(proxy.find('.con-deal-proxy__flip > .con-deal-proxy__back > .con-card-back.con-card-back--flyer').exists()).to.eq(true);
    }
    expect(wrapper.findAllComponents(FaceStub).map((face) => face.props('name'))).to.deep.eq([CardName.ANTS, CardName.BIRDS]);
  });

  it('registers each proxy\'s element under its flight\'s id — the handle the director animates', () => {
    handDeliveryState.flights = [
      {id: 21, name: CardName.COMET, z: 1},
      {id: 22, name: CardName.ALGAE, z: 2},
    ];
    const wrapper = layerOf();
    const proxies = wrapper.findAll('.con-deal-proxy').map((p) => p.element as HTMLElement);
    expect(deliveryEl(21)).to.eq(proxies[0]);
    expect(deliveryEl(22)).to.eq(proxies[1]);
    expect(deliveryEl(23), 'an id nobody flew').to.eq(undefined);
  });

  it('follows the module state: a new flight gets its proxy, a flight that left takes its registration with it', async () => {
    const wrapper = layerOf();
    expect(wrapper.findAll('.con-deal-proxy')).to.have.length(0);

    handDeliveryState.flights = [{id: 31, name: CardName.ANTS, z: 1}, {id: 32, name: CardName.BIRDS, z: 2}];
    await nextTick();
    expect(wrapper.findAll('.con-deal-proxy').map((p) => p.attributes('data-delivery-card'))).to.deep.eq([CardName.ANTS, CardName.BIRDS]);
    expect(deliveryEl(31)).to.eq(wrapper.find('[data-delivery-card="' + CardName.ANTS + '"]').element);

    // The STATE alone drops the flight (not `removeDeliveryFlights`, which also clears the registry itself): the
    // function ref is called with `null` for the node that leaves.
    handDeliveryState.flights = handDeliveryState.flights.filter((f) => f.id !== 31);
    await nextTick();
    expect(wrapper.findAll('.con-deal-proxy').map((p) => p.attributes('data-delivery-card'))).to.deep.eq([CardName.BIRDS]);
    expect(deliveryEl(31)).to.eq(undefined);
    expect(deliveryEl(32)).to.eq(wrapper.find('.con-deal-proxy').element);
  });
});

/*
 * A LEG'S AWAIT ENDS WITH ITS RUN (FREEZE ZERO, stage 3 — the census's unbounded waits). The director awaits each leg's
 * timeline. The run's end (its safety net, the hold's ceiling, a reset) killed only the proxies' own tweens — but a leg
 * also turns the proxy's CHILD (the flip), and on a page that does not paint GSAP's clock stands, so the leg never
 * completed: the cards were landed in the dock, yet the run stood on the leg's await (and every caller of the intake
 * with it) until the clock came back. GSAP's clock is STOPPED here (its global timeline paused) and the kernel's is
 * manual; jsdom lays nothing out, so the two elements the run measures — the dock and the card's body in the hand —
 * carry a box of their own.
 */
describe('handDeliveryDirector — a run whose leg cannot move ends with its safety', () => {
  let clock: ManualFlowClock;
  let oracleWas: ReturnType<typeof handBodiesOracle>;
  const placed: Array<HTMLElement> = [];

  function boxed<T extends HTMLElement>(el: T, left: number, top: number, width: number, height: number): T {
    el.getBoundingClientRect = () => ({left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({})}) as DOMRect;
    return el;
  }

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    gsap.globalTimeline.pause();
    // The bodies' oracle is the hand layer's; without it the run reads the card's body in the hand from the page.
    oracleWas = handBodiesOracle();
    setHandBodiesOracle(undefined);
  });

  afterEach(() => {
    resetHandDelivery();
    placed.splice(0).forEach((el) => el.remove());
    setHandBodiesOracle(oracleWas);
    gsap.globalTimeline.resume();
    setFlowClock(undefined);
    clearDeliveryFlights();
  });

  /** The kernel's clock in steps (a probe's tick by default), every continuation run between them. */
  async function pass(ms: number, step = 50): Promise<void> {
    for (let at = 0; at < ms; at += step) {
      clock.advance(step);
      await flushPromises();
    }
  }

  it('the run lands its card AND ends when its safety cuts a leg the stopped clock never moves', async () => {
    const wrapper = layerOf();
    const dock = boxed(document.createElement('div'), 400, 900, 640, 120);
    dock.className = 'con-handdock';
    const bodies = document.createElement('div');
    bodies.className = 'con-handreveal-layer';
    const body = boxed(document.createElement('div'), 500, 880, 63, 90);
    body.setAttribute('data-hand-dock-card', CardName.ANTS);
    bodies.appendChild(body);
    document.body.append(dock, bodies);
    placed.push(dock, bodies);
    const warnWas = console.warn;
    console.warn = () => {};
    try {
      let ended = false;
      void runHandIntake([{name: CardName.ANTS}]).then(() => {
        ended = true;
      });
      // The proxy spawns, the card's pose in the hand is read twice, the leg is built — and stands.
      await pass(2_000);
      expect(handDeliveryState.flights.map((f) => f.name), 'the card is in the air').to.deep.eq([CardName.ANTS]);
      expect(ended).to.eq(false);
      // Far past the run's safety (its budget, and the extensions a MOVING run would get — this one moves nothing).
      await pass(15_000, 500);
      expect(handDeliveryState.inFlight, 'the card is landed in the dock').to.deep.eq([]);
      expect(ended, 'the run ended with its safety — never parked on its leg').to.eq(true);
      expect(isHandDeliveryActive(), 'and gave back its count').to.eq(false);
    } finally {
      console.warn = warnWas;
      wrapper.unmount();
    }
  }).timeout(10_000);
});

/*
 * THE LANDING POSE IS A WAIT OF THE RUN (FREEZE ZERO, stage 3 — every wait bounded and owned). Each card in the air
 * looks for its pose in the hand until two looks agree (the card joins the hand with the server's answer). That look was
 * a `probeTick` loop owned by nobody, its budget COUNTED in ticks priced in frames — 1.8 s on a page that paints at
 * 60 Hz or not at all, and up to 33 s on one that paints slowly. Now it is a `polled` wait of the intake run's own scope
 * (`scene:hand-intake`), bounded by `TARGET_POSE_BUDGET_MS` of the kernel's clock — the budget the run's safety counts —
 * and the run's end (its session's too) ends it at once. GSAP's clock is stopped (the leg stands at its lift); the
 * kernel's is manual. The card never reaches the hand: the bodies layer holds no body of it.
 */
describe('handDeliveryDirector — the landing pose is a wait of the run', () => {
  let clock: ManualFlowClock;
  let oracleWas: ReturnType<typeof handBodiesOracle>;
  let warnWas: typeof console.warn;
  const placed: Array<HTMLElement> = [];
  const POSE = 'the arriving card\'s pose in the hand standing still';

  function boxed<T extends HTMLElement>(el: T, left: number, top: number, width: number, height: number): T {
    el.getBoundingClientRect = () => ({left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({})}) as DOMRect;
    return el;
  }

  /** The dock on the page, and the hand's bodies layer WITHOUT the arriving card. */
  function dockWithoutTheCard(): void {
    const dock = boxed(document.createElement('div'), 400, 900, 640, 120);
    dock.className = 'con-handdock';
    const bodies = document.createElement('div');
    bodies.className = 'con-handreveal-layer';
    document.body.append(dock, bodies);
    placed.push(dock, bodies);
  }

  /** The rows of the kernel's wait table that the intake run owns. */
  const runRows = () => waitTable().filter((row) => row.owner.startsWith('scene:hand-intake#'))
    .map((row) => ({family: row.family, what: row.what, boundMs: row.boundMs}));
  /** How many times the flights' trail said «a card that never stood still in the hand flies no arc». */
  const noPose = () => transferTrailTail(60).filter((e) => e.ev === 'hand-intake:no-pose').length;

  /** The kernel's clock in steps, every continuation run between them. */
  async function pass(ms: number, step = 10): Promise<void> {
    for (let at = 0; at < ms; at += step) {
      clock.advance(step);
      await flushPromises();
    }
  }

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    gsap.globalTimeline.pause();
    oracleWas = handBodiesOracle();
    setHandBodiesOracle(undefined);
    beginConsoleSession();
    warnWas = console.warn;
    console.warn = () => {};
  });

  afterEach(() => {
    resetHandDelivery();
    endConsoleSession('the spec is over');
    console.warn = warnWas;
    placed.splice(0).forEach((el) => el.remove());
    setHandBodiesOracle(oracleWas);
    gsap.globalTimeline.resume();
    setFlowClock(undefined);
    clearDeliveryFlights();
  });

  it('the look stands under the intake run, bounded by the budget of the kernel\'s clock — and ends there, said in the trail', async () => {
    const wrapper = layerOf();
    dockWithoutTheCard();
    const said = noPose();
    try {
      void runHandIntake([{name: CardName.ANTS}]);
      await pass(100);
      expect(runRows(), 'the look for the pose is a row of the run, with its bound').to.deep.eq([
        {family: 'condition', what: POSE, boundMs: motionCeilingMs(TARGET_POSE_BUDGET_MS)},
      ]);
      await pass(1600);
      expect({said: noPose() - said, rows: runRows().length}, 'still looking inside its budget').to.deep.eq({said: 0, rows: 1});
      await pass(300);
      expect({said: noPose() - said, rows: runRows()}, 'its budget of the kernel\'s clock ends it, once, said in the trail')
        .to.deep.eq({said: 1, rows: []});
    } finally {
      wrapper.unmount();
    }
  });

  it('the game screen leaving under the run ends the look at once — nothing said, nothing left standing', async () => {
    const wrapper = layerOf();
    dockWithoutTheCard();
    const said = noPose();
    try {
      void runHandIntake([{name: CardName.ANTS}]);
      await pass(100);
      expect(runRows().map((row) => row.what), 'premise: the run looks for the pose').to.deep.eq([POSE]);
      endConsoleSession('the game screen left');
      await flushPromises();
      expect({rows: runRows(), said: noPose() - said}, 'over with its run, the clock unmoved').to.deep.eq({rows: [], said: 0});
    } finally {
      wrapper.unmount();
    }
  });
});

/*
 * A LEG OF THE RUN IS A WAIT OF THE RUN (FREEZE ZERO, stage 3 — every wait bounded and owned). The run awaits each leg it
 * plays: the fan's gather, the stack's pulse, a card's carry, its peel, its settle press. Those awaits were promises of
 * the leg's own `onComplete` / `onInterrupt`, ended only where the run's end happened to INTERRUPT the motion. The
 * stack's confirmation pulse was a tween of its own over every proxy, and the run's end kills the proxies' tweens one
 * proxy at a time — GSAP never interrupts a tween of many targets killed that way before its first render. So on a page
 * that stopped painting between the gather and the pulse, the run's safety landed the cards and `fly()` stood on the
 * pulse: the run never ended, its count held the `hand-delivery` hold up, and every caller of the intake waited with it.
 * Now every leg is a `motion` row of the run's own scope (`scene:hand-intake`), bounded by the run's horizon, and the
 * run's end ends it. Both clocks are the spec's (`motionClock`); the page «stops painting» when only the KERNEL's moves.
 */
describe('handDeliveryDirector — a leg of the run is a wait of the run', () => {
  let motion: MotionClock;
  let oracleWas: ReturnType<typeof handBodiesOracle>;
  let warnWas: typeof console.warn;
  const placed: Array<HTMLElement> = [];
  /** Where a taken card lifts from (a pre-measured departure — the surface that held it already left). */
  const from = (left: number) => ({left, top: 300, width: 120, height: 168});

  function boxed<T extends HTMLElement>(el: T, left: number, top: number, width: number, height: number): T {
    el.getBoundingClientRect = () => ({left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({})}) as DOMRect;
    return el;
  }

  /** The dock on the page (the hand's bodies layer holds neither card: the stack never reaches its peel here). */
  function dockOnThePage(): void {
    const dock = boxed(document.createElement('div'), 400, 900, 640, 120);
    dock.className = 'con-handdock';
    document.body.append(dock);
    placed.push(dock);
  }

  /** The rows of the kernel's wait table that the intake run owns. */
  const runRows = () => waitTable().filter((row) => row.owner.startsWith('scene:hand-intake#'))
    .map((row) => ({family: row.family, what: row.what, boundMs: row.boundMs}));

  /** The stack's confirmation pulse (the yoyo over every proxy), once it is built. */
  const pulse = (): gsap.core.Tween | undefined => handDeliveryState.flights
    .flatMap((f) => {
      const el = deliveryEl(f.id);
      return el === undefined ? [] : gsap.getTweensOf(el);
    })
    .find((tween) => tween.vars.yoyo === true);

  /** The page paints nothing: the kernel's clock alone moves, in frames — GSAP's stands. */
  async function kernelOnly(ms: number, step = 16): Promise<void> {
    for (let at = 0; at < ms; at += step) {
      motion.flow.advance(step);
      await flushPromises();
    }
  }

  beforeEach(() => {
    motion = installMotionClock();
    oracleWas = handBodiesOracle();
    setHandBodiesOracle(undefined);
    beginConsoleSession();
    warnWas = console.warn;
    console.warn = () => {};
  });

  afterEach(() => {
    resetHandDelivery();
    endConsoleSession('the spec is over');
    console.warn = warnWas;
    placed.splice(0).forEach((el) => el.remove());
    setHandBodiesOracle(oracleWas);
    motion.uninstall();
    clearDeliveryFlights();
  });

  it('the fan\'s gather is a motion row of the run, bounded by the run\'s horizon — past the safety and every extension it may grant', async () => {
    const wrapper = layerOf();
    dockOnThePage();
    try {
      void runHandIntake([{name: CardName.ANTS, rect: from(200)}, {name: CardName.BIRDS, rect: from(360)}], {mode: 'stack'});
      await motion.until(() => runRows().length > 0, 'the run waits on its first leg', 500);
      // The safety's budget for two cards in a stack (the gather 340 + 2 × 45 + 200, the peel 2 × 60 + 420, the press
      // 90 + 150, the fade 200; the pose's own budget; 2 s), then the four extensions a run still moving may get.
      const budget = motionMs(340 + 2 * 45 + 200 + 2 * 60 + 420 + 90 + 150 + 200) + motionCeilingMs(TARGET_POSE_BUDGET_MS) + 2000;
      expect(runRows()).to.deep.eq([
        {family: 'motion', what: 'the fan gathering into one stack', boundMs: budget + SAFETY_EXTENSIONS_MAX * motionMs(820 + 90 + 150)},
      ]);
    } finally {
      wrapper.unmount();
    }
  });

  it('a run whose page stops painting before the stack\'s pulse plays ends with its safety — never parked on the pulse', async () => {
    const wrapper = layerOf();
    dockOnThePage();
    let ended = false;
    try {
      void runHandIntake([{name: CardName.ANTS, rect: from(200)}, {name: CardName.BIRDS, rect: from(360)}], {mode: 'stack'}).then(() => {
        ended = true;
      });
      await motion.until(() => pulse() !== undefined, 'the fan gathered and the pulse is built', 2000);
      expect({progress: pulse()?.progress(), ended, flights: handDeliveryState.flights.length},
        'premise: the pulse stands built and has not played a frame, the two cards in the air').to.deep.eq({progress: 0, ended: false, flights: 2});
      // The page stops painting: GSAP's clock stands, the kernel's goes on — past the run's safety (5.4 s of it).
      await kernelOnly(8_000);
      expect({ended, active: isHandDeliveryActive(), flights: handDeliveryState.flights.length, inFlight: handDeliveryState.inFlight},
        'the safety landed the cards and the run ENDED — its count given back, never parked on the pulse')
        .to.deep.eq({ended: true, active: false, flights: 0, inFlight: []});
      expect(runRows(), 'nothing of the run stands').to.deep.eq([]);
    } finally {
      wrapper.unmount();
    }
  });
});
