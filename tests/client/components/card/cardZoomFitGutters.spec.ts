/*
 * THE VIEWER RESERVES THE WIDTH ITS OWN COLUMNS TAKE.
 *
 * The fit centres the card and reserves both gutters from `--con-rules-w`. The columns stand INSIDE the dialog and take
 * the token through the cascade, so the fit reads it on the dialog too. It read it on the HTML element, so any value
 * between the two was one it never saw. On the Deck the panels took 24rem and the fit reserved 21: their right edge
 * stood off the screen. A scene may also want narrower columns of its own (the Parliament's, 21rem), and they are seen.
 *
 * JSDOM has no layout and no cascade, so the card's natural size and the computed styles are said here. The geometry on
 * a real screen is judged by `console-action-focus.spec`.
 */
import {expect} from 'chai';
import {defineComponent, h} from 'vue';
import type {Component} from 'vue';
import {mount} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {CardName} from '@/common/cards/CardName';
import CardZoomModal from '@/client/components/card/CardZoomModal.vue';
import {naturalCardSizeCache} from '@/client/components/card/cardZoomModalState';

const CARD = CardName.HACKERS;
/** The card's natural size. */
const WIDTH = 320;
const HEIGHT = 460;

describe('CardZoomModal — the gutters it reserves', () => {
  // (The global one: it is what the product calls. The window's is another function in this runner.)
  const realStyle = globalThis.getComputedStyle;
  const realWidth = window.innerWidth;
  const realHeight = window.innerHeight;
  let unmount: (() => void) | undefined;

  function resize(width: number, height: number): void {
    Object.defineProperty(window, 'innerWidth', {configurable: true, writable: true, value: width});
    Object.defineProperty(window, 'innerHeight', {configurable: true, writable: true, value: height});
  }

  beforeEach(() => {
    setFlowClock(createManualClock(0));
    naturalCardSizeCache.set(CARD, {width: WIDTH, height: HEIGHT});
  });
  afterEach(() => {
    unmount?.();
    unmount = undefined;
    globalThis.getComputedStyle = realStyle;
    resize(realWidth, realHeight);
    naturalCardSizeCache.delete(CARD);
    setFlowClock(undefined);
  });

  /** The zoom the viewer gives the card when the dialog and the page say these widths (1rem = 20px). */
  function fitWith(widths: {dialog: string, html: string}): number {
    const Host = defineComponent({
      render: () => h('div', [h(CardZoomModal as Component, {ref: 'zoom', card: {name: CARD}, consoleMotion: true}, {side: () => h('aside')})]),
    });
    const host = mount(Host, {global: {...globalConfig.global, stubs: {CardZoomCard: true, CardAnnotationsLayer: true}}});
    unmount = () => host.unmount();
    const dialog = host.find('dialog').element as HTMLDialogElement;
    globalThis.getComputedStyle = ((el: Element) => ({
      fontSize: '20px',
      getPropertyValue: (name: string) => name !== '--con-rules-w' ? '' :
        dialog.contains(el) ? widths.dialog : el === document.documentElement ? widths.html : '',
    })) as unknown as typeof globalThis.getComputedStyle;
    expect(dialog.querySelector('.card-zoom-side'), 'the viewer has its right column').to.not.eq(null);
    const root = document.createElement('div');
    const face = document.createElement('div');
    face.className = 'pcard';
    root.appendChild(face);
    (host.vm.$refs.zoom as {fitCardToViewport(root: HTMLElement): void}).fitCardToViewport(root);
    return Number(face.style.zoom);
  }

  it('a width set on the dialog or above it is the one it reserves', () => {
    resize(1904, 3000); // (tall: the width alone decides)
    // 1904 − 40 of chrome − 2 × (30rem + 1.6rem = 632) = 600 px for the card.
    expect(fitWith({dialog: '30rem', html: '10rem'})).to.be.closeTo(600 / WIDTH, 0.001);
  });

  it('a scene with narrower columns gets the larger card', () => {
    resize(1904, 3000);
    // 1904 − 40 − 2 × (21rem + 1.6rem = 452) = 960 px: past the ceiling of 2.8.
    expect(fitWith({dialog: '21rem', html: '30rem'})).to.eq(2.8);
  });
});
