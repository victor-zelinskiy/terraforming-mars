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
import {isHandDeliveryActive, resetHandDelivery, runHandIntake} from '@/client/console/handDock/handDeliveryDirector';
import {handBodiesOracle, setHandBodiesOracle} from '@/client/console/handDock/handBodies';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import ConsoleHandDeliveryLayer from '@/client/components/console/ConsoleHandDeliveryLayer.vue';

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
