import {mount} from '@vue/test-utils';
import {expect} from 'chai';
import {nextTick} from 'vue';
import {globalConfig} from '../getLocalVue';
import ConsoleJourneyRail from '@/client/components/console/foundation/ConsoleJourneyRail.vue';
import {reduceMotionOverrideState} from '@/client/utils/reducedMotion';

const selection = {
  id: 'selection',
  ordinal: '01',
  label: 'Selection',
  state: 'current',
  mode: 'tabs',
  items: [
    {id: 'corp', label: 'Corporation', state: 'completed'},
    {id: 'prelude', label: 'Preludes', state: 'current'},
    {id: 'projects', label: 'Projects', state: 'available'},
    {id: 'summary', label: 'Summary', state: 'locked'},
  ],
} as const;

const deployment = {
  id: 'deployment',
  ordinal: '02',
  label: 'Playing',
  state: 'locked',
  mode: 'progress',
  items: [
    {id: 'corp', label: 'Corporation', state: 'locked'},
    {id: 'pay', label: 'Projects', state: 'locked'},
    {id: 'preludes', label: 'Preludes', state: 'locked'},
    {id: 'ready', label: 'Ready', state: 'locked'},
  ],
} as const;

function rail(presentation: 'expanded' | 'compact' | 'complete' = 'expanded') {
  return mount(ConsoleJourneyRail as any, {
    ...globalConfig,
    props: {
      phases: [selection, deployment],
      presentation,
      compactContext: {ordinal: '02', phaseLabel: 'Playing', itemLabel: 'Preludes'},
    },
  });
}

describe('ConsoleJourneyRail — one persistent workspace flow object', () => {
  it('keeps expanded, compact and terminal presentations mounted together', async () => {
    const wrapper = rail();
    const root = wrapper.element;
    expect(wrapper.findAll('.con-jrail__view')).to.have.lengthOf(3);
    expect(wrapper.findAll('.con-jrail__phase')).to.have.lengthOf(2);

    await wrapper.setProps({presentation: 'compact'});
    expect(wrapper.element).to.equal(root);
    expect(wrapper.find('.con-jrail').attributes('data-presentation')).to.eq('compact');
    expect(wrapper.find('.con-jrail__view--compact').text()).to.contain('02');
    expect(wrapper.find('.con-jrail__view--compact').text()).to.contain('Playing');
    expect(wrapper.find('.con-jrail__view--compact').text()).to.contain('Preludes');

    await wrapper.setProps({presentation: 'complete'});
    expect(wrapper.element).to.equal(root);
    expect(wrapper.find('.con-jrail__view--terminal').text()).to.contain('Ready');
    expect(wrapper.find('.con-jrail__terminal-cap').exists()).to.eq(false);
  });

  it('keeps irreversible progress inert and never introduces focus targets', () => {
    const wrapper = rail();
    const deploymentPhase = wrapper.find('[data-phase="deployment"]');
    expect(deploymentPhase.findAll('[role="listitem"]')).to.have.lengthOf(4);
    expect(wrapper.findAll('button')).to.have.lengthOf(0);
    expect(wrapper.findAll('[tabindex]')).to.have.lengthOf(0);
  });

  it('expands only the current chapter while future chapter details stay in the same hidden body', () => {
    const wrapper = rail();
    const current = wrapper.find('[data-phase="selection"]');
    const future = wrapper.find('[data-phase="deployment"]');
    expect(current.classes()).to.contain('con-jrail__phase--open');
    expect(current.find('.con-jrail__phase-body').attributes('aria-hidden')).to.eq(undefined);
    expect(future.classes()).to.not.contain('con-jrail__phase--open');
    expect(future.find('.con-jrail__phase-body').attributes('aria-hidden')).to.eq('true');
    expect(future.find('.con-jrail__phase-head').text()).to.contain('02');
    expect(future.find('.con-jrail__phase-head').text()).to.contain('Playing');
    expect(wrapper.find('.con-jrail__phase-preview').exists()).to.eq(false);
  });

  it('uses different ordinal grammars for chapters and track nodes', () => {
    const wrapper = rail();
    const current = wrapper.find('[data-phase="selection"]');
    expect(current.find('.con-jrail__phase-num').text()).to.eq('01');
    expect(current.find('[data-item="prelude"] .con-jrail__num').text()).to.eq('2');
    expect(current.find('[data-item="prelude"] .con-jrail__num').text()).to.not.eq('02');
  });

  it('renders real directional tracks and treats only the scenario end as an endpoint', () => {
    const wrapper = rail();
    expect(wrapper.find('.con-jrail__bridge').text()).to.eq('');
    expect(wrapper.findAll('.con-jrail__connector-line')).to.have.lengthOf(6);
    expect(wrapper.find('[data-phase="selection"] [data-item="summary"]').classes())
      .to.not.contain('con-jrail__item--endpoint');
    expect(wrapper.find('[data-phase="deployment"] [data-item="ready"]').classes())
      .to.contain('con-jrail__item--endpoint');
  });

  it('exchanges the open chapter without remounting either phase', async () => {
    const wrapper = rail();
    const selectionNode = wrapper.find('[data-phase="selection"]').element;
    const deploymentNode = wrapper.find('[data-phase="deployment"]').element;
    await wrapper.setProps({
      phases: [
        {...selection, state: 'completed'},
        {...deployment, state: 'current', items: deployment.items.map((item, i) => ({
          ...item,
          state: i === 0 ? 'current' : 'locked',
        }))},
      ],
    });
    expect(wrapper.find('[data-phase="selection"]').element).to.equal(selectionNode);
    expect(wrapper.find('[data-phase="deployment"]').element).to.equal(deploymentNode);
    expect(wrapper.find('[data-phase="selection"]').classes()).to.contain('con-jrail__phase--completed');
    expect(wrapper.find('[data-phase="deployment"]').classes()).to.contain('con-jrail__phase--open');
  });

  it('leaves labels and the active item stable during directional anticipation', () => {
    const wrapper = mount(ConsoleJourneyRail as any, {
      ...globalConfig,
      props: {
        phases: [selection, deployment],
        compactContext: {ordinal: '01', phaseLabel: 'Selection', itemLabel: 'Preludes'},
        pendingItemId: 'projects',
        pulseKey: 1,
        pulseDir: 1,
      },
    });
    expect(wrapper.find('.con-jrail__item--current').text()).to.contain('Preludes');
    expect(wrapper.find('.con-jrail__item--anticipate').text()).to.contain('Projects');
  });
});

/*
 * A STANDING RAIL MAKES ROOM — IT NEVER JUMPS (`surfaceMotion/layoutGlide`, the phases reaction).
 *
 * A chapter that joins a rail the player is looking at re-lays the row out in one frame: everything after it stood a
 * chapter further on with no motion of its own, while the newcomer «materialized» beside it (the motion-continuity
 * witness on the box, 2026-12-03: `motion/shift/…con-jrail__item-node`, 239 px in one frame). The law: every block
 * that stood and is displaced glides from where it stood; the newcomer's entrance stays its own.
 *
 * jsdom lays nothing out, so the row is SCRIPTED: a block's width by its class, its place the sum of what stands
 * before it in its parent — the flex row the stylesheet builds. `animate` is recorded.
 */
describe('ConsoleJourneyRail — a chapter that joins opens its place', () => {
  const WIDTHS: ReadonlyArray<[string, number]> = [
    ['con-jrail__item', 200], ['con-jrail__connector', 24], ['con-jrail__phase-lead', 10],
    ['con-jrail__phase-head', 120], ['con-jrail__bridge', 30],
  ];
  const BLOCKS = '.con-jrail__bridge, .con-jrail__phase, .con-jrail__phase-head, .con-jrail__phase-fold, ' +
    '.con-jrail__phase-lead, .con-jrail__connector, .con-jrail__item';
  const widthOf = (el: Element): number => {
    const own = WIDTHS.find(([cls]) => el.classList.contains(cls));
    return own !== undefined ? own[1] : Array.from(el.children).reduce((sum, child) => sum + widthOf(child), 0);
  };
  const leftOf = (el: Element): number => {
    let x = 0;
    for (let prev = el.previousElementSibling; prev !== null; prev = prev.previousElementSibling) {
      x += widthOf(prev);
    }
    return x;
  };
  type Glide = {el: HTMLElement, from: string, to: string, duration: number};
  let glides: Array<Glide> = [];
  const proto = HTMLElement.prototype as unknown as {animate?: unknown};
  // WHAT THIS SUITE REPLACES IT GIVES BACK. Every spec of a pass runs in ONE page: the page's own `offsetLeft` (jsdom's
  // getter — a number) taken off the prototype and not returned left every later test reading a place with
  // `undefined` — the status strip's plaque was placed at '' instead of '0px' (the full client pass on CI, 2026-12-03).
  const pageOffsetLeft = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft');
  const pageAnimate = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');
  const giveBack = (name: 'offsetLeft' | 'animate', own: PropertyDescriptor | undefined): void => {
    if (own !== undefined) {
      Object.defineProperty(HTMLElement.prototype, name, own);
    } else {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
    }
  };
  const scriptLayout = (withAnimate: boolean): void => {
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {configurable: true, get(this: HTMLElement) {
      return leftOf(this);
    }});
    if (withAnimate) {
      proto.animate = function(this: HTMLElement, keyframes: Array<{translate: string}>, options: {duration: number}) {
        glides.push({el: this, from: keyframes[0].translate, to: keyframes[1].translate, duration: options.duration});
        return {};
      };
    }
  };
  afterEach(() => {
    mounted.forEach((wrapper) => wrapper.unmount());
    mounted = [];
    giveBack('offsetLeft', pageOffsetLeft);
    giveBack('animate', pageAnimate);
    reduceMotionOverrideState.enabled = false;
    glides = [];
  });

  it('the suite gives the page back what it replaced — the next spec of the pass reads a number', () => {
    scriptLayout(true);
    giveBack('offsetLeft', pageOffsetLeft);
    giveBack('animate', pageAnimate);
    expect(Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft')).to.deep.equal(pageOffsetLeft);
    expect(Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate')).to.deep.equal(pageAnimate);
    expect(document.createElement('div').offsetLeft, 'the page answers a place with a number').to.be.a('number');
  });

  const walked = {...selection, state: 'completed'} as const;
  const playing = (ids: ReadonlyArray<string>) => ({
    ...deployment,
    state: 'current',
    items: ids.map((id) => ({id, label: id, state: id === 'preludes' ? 'current' : (id === 'ready' ? 'locked' : 'completed')})),
  });
  /** The rail ON THE PAGE (a block that left the document is not glided, so the mount is an attached one). */
  let mounted: Array<{unmount: () => void}> = [];
  const standing = () => {
    const wrapper = mount(ConsoleJourneyRail as any, {
      ...globalConfig,
      attachTo: document.body,
      props: {
        phases: [walked, playing(['corp', 'preludes', 'ready'])],
        compactContext: {ordinal: '02', phaseLabel: 'Playing', itemLabel: 'Preludes'},
      },
    });
    mounted.push(wrapper);
    return wrapper;
  };
  /** What stood, and where — read by the test itself, off the same scripted row. */
  const placesOf = (root: Element) => new Map(Array.from(root.querySelectorAll<HTMLElement>(BLOCKS)).map((el) => [el, leftOf(el)]));
  /** The join of the witness's scene: «pay» between the corporation and the preludes. */
  async function join(wrapper: ReturnType<typeof standing>) {
    const stood = placesOf(wrapper.element);
    await wrapper.setProps({phases: [walked, playing(['corp', 'pay', 'preludes', 'ready'])]});
    await nextTick();
    const displaced = [...stood].filter(([el, was]) => el.isConnected && leftOf(el) !== was);
    return {stood, displaced};
  }
  /** THE LAW's check: every displaced block glides from exactly where it stood — and it names what does not. */
  const unglided = (displaced: ReadonlyArray<[HTMLElement, number]>): Array<string> => displaced
    .filter(([el, was]) => {
      const own = glides.filter((g) => g.el === el);
      return own.length !== 1 || own[0].from !== `${was - leftOf(el)}px 0` || own[0].to !== '0 0';
    })
    .map(([el]) => el.className);

  it('every block the join displaces glides from where it stood — once, into its own place', async () => {
    scriptLayout(true);
    const wrapper = standing();
    const {displaced} = await join(wrapper);
    // The two chapters after the newcomer, each with its connector: a chapter and a connector further on (224).
    expect(displaced.map(([el, was]) => `${el.dataset.item ?? 'connector'}:${leftOf(el) - was}`))
      .to.deep.equal(['connector:224', 'preludes:224', 'connector:224', 'ready:224']);
    expect(unglided(displaced), 'displaced, and not glided from its old place').to.deep.equal([]);
    expect(glides, 'nothing else moves').to.have.lengthOf(displaced.length);
    expect(glides.every((g) => g.from === '-224px 0' && g.duration > 0)).to.equal(true);
  });

  it('the newcomer is not glided — its entrance is its own, and the blocks before it stand', async () => {
    scriptLayout(true);
    const wrapper = standing();
    await join(wrapper);
    const pay = wrapper.find('[data-phase="deployment"] [data-item="pay"]');
    expect(pay.classes(), 'it arrives by its own beat').to.contain('con-jrail__item--arrived');
    expect(glides.some((g) => g.el === pay.element), 'never from a place it did not stand in').to.equal(false);
    const corp = wrapper.find('[data-phase="deployment"] [data-item="corp"]').element;
    expect(glides.some((g) => g.el === corp), 'nothing before the newcomer is displaced').to.equal(false);
    // A chapter displaced with nothing inside it re-laid: its head and body are not moved a second time.
    expect(glides.some((g) => /phase-head|phase-fold|phase-body|con-jrail__phase\b/.test(g.el.className))).to.equal(false);
  });

  it('a change of STATE alone reads no layout and moves nothing', async () => {
    scriptLayout(true);
    const wrapper = standing();
    let reads = 0;
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {configurable: true, get(this: HTMLElement) {
      reads++;
      return leftOf(this);
    }});
    await wrapper.setProps({phases: [walked, {...playing(['corp', 'preludes', 'ready']), state: 'waiting'}]});
    await nextTick();
    expect(reads, 'no forced layout on an ordinary step of the flow').to.equal(0);
    expect(glides).to.have.lengthOf(0);
  });

  it('a reduced-motion table gets no glide: the rail stands in its new composition', async () => {
    scriptLayout(true);
    reduceMotionOverrideState.enabled = true;
    const wrapper = standing();
    const {displaced} = await join(wrapper);
    expect(displaced).to.have.lengthOf(4);
    expect(glides).to.have.lengthOf(0);
  });

  it('CONTROL — with the glide out of reach the same join leaves four blocks displaced in one frame, and the check names them', async () => {
    scriptLayout(false); // no `animate` on the page: the reaction has nothing to glide with
    const wrapper = standing();
    const {displaced} = await join(wrapper);
    expect(unglided(displaced)).to.have.lengthOf(4);
  });
});
