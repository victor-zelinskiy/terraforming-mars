/*
 * ConsoleWsStageHead — the ONE heading of an embedded workspace stage («Получены карты · ПОЛУЧЕНО 2»). A
 * `<script setup>` component (step A of docs/claude/vapor/RECIPES.md): the host's sentence as it is, the live state
 * as a `badges` slot beside it, the host's own identity as fall-through classes on the root.
 */
import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {h, nextTick} from 'vue';
import {globalConfig} from '../../getLocalVue';
import {discardPileState, resetDiscardPile} from '@/client/console/discardPile/discardPile';
import ConsoleWsStageHead from '@/client/components/console/foundation/ConsoleWsStageHead.vue';

/** A box on the page: the rect a measure reads off an element with no layout of its own. */
function standAt(el: Element, left: number, top: number, width: number, height: number): void {
  (el as HTMLElement).getBoundingClientRect = () => ({left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({})}) as DOMRect;
}

describe('ConsoleWsStageHead — the embedded stage heading', () => {
  afterEach(() => {
    // The pile is module state, shared by the whole bundle; its plate on the page is this spec's.
    resetDiscardPile();
    document.querySelectorAll('[data-discard-pile]').forEach((el) => el.remove());
  });

  it('prints the host\'s sentence as it is — and with no badges there is no badge cell', () => {
    const w = mount(ConsoleWsStageHead, {...globalConfig, props: {title: 'Получены карты'}});
    expect((w.element as HTMLElement).tagName).to.eq('HEADER');
    expect(w.classes()).to.deep.eq(['con-ws-stage-head']);
    expect(w.find('.con-ws-stage-head__title.con-ws-stage-title').text()).to.eq('Получены карты');
    expect(w.find('.con-ws-stage-head__badges').exists()).to.eq(false);
  });

  // (A render function, not a template string: the runtime compiler is not in this build.)
  it('a `badges` slot stands beside the title and marks the head badged', () => {
    const w = mount(ConsoleWsStageHead as any, {
      ...globalConfig,
      props: {title: 'Buy the revealed cards?'},
      slots: {badges: () => h('b', {class: 'badge-probe'}, '0/1')},
    });
    expect(w.classes()).to.include.members(['con-ws-stage-head', 'con-ws-stage-head--badged']);
    expect(w.find('.con-ws-stage-head__title').text()).to.eq('Buy the revealed cards?');
    expect(w.find('.con-ws-stage-head__badges > .badge-probe').text()).to.eq('0/1');
  });

  it('the host\'s identity falls through onto the root (`.con-reveal__head` / `.con-task__head`)', () => {
    const w = mount(ConsoleWsStageHead, {
      ...globalConfig,
      props: {title: 'x'},
      attrs: {'class': 'con-task__head', 'data-from-host': 'yes'},
    });
    expect(w.classes()).to.include.members(['con-ws-stage-head', 'con-task__head']);
    expect(w.attributes('data-from-host')).to.eq('yes');
  });

  it('stands clear of the discard pile: the line gives up twice what its content loses to the plate — and takes it back when the pile goes in', async () => {
    const w = mount(ConsoleWsStageHead as any, {
      ...globalConfig,
      props: {title: 'Получены карты'},
      slots: {badges: () => h('b', {class: 'badge-probe'}, 'ВСКРЫТО 6')},
      attachTo: document.body,
    });
    const line = w.element as HTMLElement;
    expect(line.style.getPropertyValue('--con-ws-head-clear'), 'no pile out — the head keeps its centre').to.eq('');

    // The Deck's drawn reveal, as measured: the line 197…1236, its content ends at 1128; the plate hangs from 1050.
    standAt(line, 197, 100, 1039, 36);
    standAt(w.find('.con-ws-stage-head__badges').element, 538, 104, 590, 28);
    const pile = document.createElement('div');
    pile.setAttribute('data-discard-pile', '');
    const plate = document.createElement('div');
    plate.className = 'con-dpile__plate';
    Object.defineProperty(plate, 'offsetWidth', {get: () => 212});
    Object.defineProperty(plate, 'offsetHeight', {get: () => 88});
    pile.appendChild(plate);
    document.body.appendChild(pile);

    discardPileState.visible = true;
    discardPileState.anchor = {left: 1050, top: 62};
    await nextTick();
    await nextTick();
    // The limit is the plate's left edge less half a rem of air (8 px here): 1128 − 1042 = 86 lost, twice given up.
    expect(line.style.getPropertyValue('--con-ws-head-clear')).to.eq('172px');

    // The pile goes in: the head takes its centre back.
    discardPileState.visible = false;
    await nextTick();
    await nextTick();
    expect(line.style.getPropertyValue('--con-ws-head-clear')).to.eq('');
    w.unmount();
  });

  it('a line with no room says so (`data-tight` — the search\'s word yields to its mark) and takes it back when there is', async () => {
    const w = mount(ConsoleWsStageHead as any, {
      ...globalConfig, props: {title: 'Получены карты'}, slots: {badges: () => h('b', 'ВСКРЫТО 26')}, attachTo: document.body,
    });
    const line = w.element as HTMLElement;
    const title = w.find('.con-ws-stage-head__title').element as HTMLElement;
    let room = 109;
    Object.defineProperty(title, 'scrollWidth', {get: () => 276});
    Object.defineProperty(title, 'clientWidth', {get: () => room});
    const again = async () => {
      discardPileState.anchor = {left: 1050 + room, top: 62};
      await nextTick();
      await nextTick();
    };
    await again();
    expect(line.hasAttribute('data-tight'), '«Полу…» of «Получены карты»').to.eq(true);
    room = 276;
    await again();
    expect(line.hasAttribute('data-tight')).to.eq(false);
    w.unmount();
  });
});
