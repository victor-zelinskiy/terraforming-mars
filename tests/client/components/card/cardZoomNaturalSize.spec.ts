/*
 * A FACE'S NATURAL SIZE IS MEASURED ONCE FOR THE LAYOUT THAT STANDS — never carried into another one.
 *
 * The viewer measures a face at zoom 1 once and keeps its size for the whole page: a browse step costs no reflow. Most
 * faces are drawn in px, the same in every layout. A campaign tender's certificate is drawn in rem, and its width in the
 * viewer depends on the layout profile. The profile can be changed in the settings while the game runs (and the TV's UI
 * scale moves with the window), and then the size kept from the old layout fitted the face for the new one.
 */
import {expect} from 'chai';
import {defineComponent, h} from 'vue';
import type {Component} from 'vue';
import {mount} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {consoleLayoutState} from '@/client/console/consoleLayoutProfile';
import {restLayoutProfile} from '../console/layoutAtRest';
import {CardName} from '@/common/cards/CardName';
import CardZoomModal from '@/client/components/card/CardZoomModal.vue';

/** 800 px of height − 68 of chrome − 104 for the actions (measured 0 in JSDOM): the room the face is fitted into. */
const ROOM = 800 - 68 - 104;

describe('CardZoomModal — the natural size of a face and the layout it was measured in', () => {
  const realWidth = window.innerWidth;
  const realHeight = window.innerHeight;
  let unmount: (() => void) | undefined;

  function resize(width: number, height: number): void {
    Object.defineProperty(window, 'innerWidth', {configurable: true, writable: true, value: width});
    Object.defineProperty(window, 'innerHeight', {configurable: true, writable: true, value: height});
  }

  beforeEach(() => {
    setFlowClock(createManualClock(0));
    resize(1280, 800);
    restLayoutProfile();
  });
  afterEach(() => {
    unmount?.();
    unmount = undefined;
    resize(realWidth, realHeight);
    restLayoutProfile();
    setFlowClock(undefined);
  });

  /** The viewer over a face whose size is the layout's (`size`), counting how often its width is measured. */
  function stand(card: CardName, size: () => {width: number, height: number}) {
    const Host = defineComponent({
      render: () => h('div', [h(CardZoomModal as Component, {ref: 'zoom', card: {name: card}})]),
    });
    const host = mount(Host, {global: {...globalConfig.global, stubs: {CardZoomCard: true, CardAnnotationsLayer: true}}});
    unmount = () => host.unmount();
    const face = document.createElement('div');
    face.className = 'pcard';
    let measured = 0;
    Object.defineProperty(face, 'offsetWidth', {get: () => {
      measured++;
      return size().width;
    }});
    Object.defineProperty(face, 'offsetHeight', {get: () => size().height});
    const root = document.createElement('div');
    root.appendChild(face);
    return {
      fit(): number {
        (host.vm.$refs.zoom as {fitCardToViewport(root: HTMLElement): void}).fitCardToViewport(root);
        return Number(face.style.zoom);
      },
      measured: () => measured,
    };
  }

  it('another layout profile: the face is measured there, and fitted by the size it has there', () => {
    const sizes = {standard: {width: 460, height: 653}, handheld: {width: 320, height: 454}};
    const viewer = stand(CardName.HACKERS, () => sizes[consoleLayoutState.profile as keyof typeof sizes]);
    expect(viewer.fit(), 'taller than the room: its own size').to.eq(1);

    consoleLayoutState.profile = 'handheld';
    expect(viewer.fit()).to.be.closeTo(ROOM / 454, 0.001);
  });

  it('another UI scale of the same profile: measured again too', () => {
    const viewer = stand(CardName.ALGAE, () => ({width: 160 * consoleLayoutState.uiScale, height: 227 * consoleLayoutState.uiScale}));
    expect(viewer.fit()).to.be.closeTo(ROOM / 227, 0.001);

    consoleLayoutState.uiScale = 2;
    expect(viewer.fit()).to.be.closeTo(ROOM / 454, 0.001);
  });

  it('the control: in one layout a face is measured once, whatever the number of fits', () => {
    const viewer = stand(CardName.AI_CENTRAL, () => ({width: 320, height: 460}));
    viewer.fit();
    const once = viewer.measured();
    expect(once, 'the first fit measured it').to.be.greaterThan(0);
    viewer.fit();
    viewer.fit();
    expect(viewer.measured(), 'the next ones did not').to.eq(once);
  });
});
