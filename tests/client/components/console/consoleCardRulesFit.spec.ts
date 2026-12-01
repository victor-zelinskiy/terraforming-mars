/*
 * THE RULES STEP DENSER UNTIL THEY FIT — the panel with its REAL scroll area (`consoleCardRulesPanel.spec` stands a stub
 * in its place, and the stub says «overflow» whenever the spec wants).
 *
 * The panel heard only a CHANGE of the area's overflow. So it took one rung, and while the denser body still overflowed
 * nothing more came. A card browsed to from one that overflowed took none. The re-ask meant to cover that read a flag
 * the area never exposed. On the Deck, «Martian Census» after «Aquatic Research Station» stood at its own size, 120 px
 * short, with its last block cut.
 *
 * The page's part is played here as a browser plays it: a ResizeObserver speaks only when a height changed, and each
 * measure comes on the next frame of the kernel's clock.
 */
import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {defineComponent, h, nextTick, shallowRef} from 'vue';
import {globalConfig} from '../getLocalVue';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {CardAnnotation} from '@/client/components/cardAnnotations/annotationModel';
import {RulesLengthTier, rulesLengthTier} from '@/client/components/console/consoleCardRules';
import ConsoleCardRulesPanel from '@/client/components/console/ConsoleCardRulesPanel.vue';

/** The room of the body, and what it measures at each rung. */
const ROOM = 300;
type Heights = Readonly<Record<RulesLengthTier, number>>;

/** A card of one block, long enough for the `regular` rung. */
function card(id: string): Array<CardAnnotation> {
  return [{
    id, kind: 'effect', labelKey: 'Effect', special: false, anyPlayer: false, graphicId: `g-${id}`, order: 0,
    rows: [{id: `${id}:0`, text: 'x'.repeat(120), special: false, anyPlayer: false}],
  }];
}

describe('ConsoleCardRulesPanel over its real scroll area — denser until it fits', () => {
  let clock: ManualFlowClock;
  let unmount: (() => void) | undefined;

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
  });
  afterEach(() => {
    unmount?.();
    unmount = undefined;
    setFlowClock(undefined);
  });

  function stand(first: {card: Array<CardAnnotation>, heights: Heights}) {
    expect(rulesLengthTier(first.card), 'the fixture starts on this rung').to.eq('regular');
    let heights = first.heights;
    const annotations = shallowRef(first.card);
    const Host = defineComponent({
      render: () => h('div', [h(ConsoleCardRulesPanel, {ref: 'rules', annotationsOverride: annotations.value})]),
    });
    const wrapper = mount(Host, {...globalConfig, attachTo: document.body});
    unmount = () => wrapper.unmount();
    const tier = (): RulesLengthTier => (wrapper.find('.con-zoom-rules').classes()
      .find((c) => c.startsWith('con-zoom-rules--')) ?? '').replace('con-zoom-rules--', '') as RulesLengthTier;
    const viewport = wrapper.find('.con-scroll-area__viewport').element;
    const content = wrapper.find('.con-scroll-area__content').element as HTMLElement;
    Object.defineProperty(viewport, 'clientHeight', {configurable: true, get: () => ROOM});
    Object.defineProperty(content, 'offsetHeight', {configurable: true, get: () => heights[tier()]});
    let seen = -1;
    return {
      tier,
      scrolls: (): boolean => (wrapper.vm.$refs.rules as unknown as {scrollBody(delta: number): boolean}).scrollBody(1),
      browse(next: {card: Array<CardAnnotation>, heights: Heights}): void {
        expect(rulesLengthTier(next.card), 'the next card starts on this rung').to.eq('regular');
        heights = next.heights;
        annotations.value = next.card;
      },
      /** Whole frames of the page: the DOM patched, the observer heard if a height changed, the frame run. */
      async frames(count = 12): Promise<void> {
        for (let i = 0; i < count; i++) {
          await nextTick();
          if (content.offsetHeight !== seen) {
            seen = content.offsetHeight;
            viewport.dispatchEvent(new window.Event('scroll')); // (the area's `measure`, the same one its observers call)
          }
          clock.advance(17);
        }
        await nextTick();
      },
    };
  }

  it('one rung that is not enough is followed by the next', async () => {
    const panel = stand({card: card('a'), heights: {brief: 600, regular: 420, dense: 350, packed: 290}});
    await panel.frames();
    expect(panel.tier()).to.eq('packed');
    expect(panel.scrolls(), 'it fits: there is nothing to scroll').to.eq(false);
  });

  it('a rung that changes no height does not stop the ladder (no observer speaks)', async () => {
    const panel = stand({card: card('a'), heights: {brief: 600, regular: 420, dense: 420, packed: 290}});
    await panel.frames();
    expect(panel.tier()).to.eq('packed');
  });

  it('a card browsed to from one that overflows at the floor starts from its own rung and is fitted too', async () => {
    const panel = stand({card: card('a'), heights: {brief: 600, regular: 500, dense: 400, packed: 310}});
    await panel.frames();
    expect(panel.scrolls(), 'the first card scrolls at the floor').to.eq(true);

    panel.browse({card: card('b'), heights: {brief: 600, regular: 420, dense: 290, packed: 250}});
    await panel.frames();
    expect(panel.tier(), 'its own rung, and one denser').to.eq('dense');
    expect(panel.scrolls()).to.eq(false);
  });

  it('…and one whose height is the very same is fitted too', async () => {
    const panel = stand({card: card('a'), heights: {brief: 600, regular: 500, dense: 400, packed: 420}});
    await panel.frames();
    panel.browse({card: card('b'), heights: {brief: 600, regular: 420, dense: 290, packed: 250}});
    await panel.frames();
    expect(panel.tier()).to.eq('dense');
  });

  it('the control: never denser than it must be', async () => {
    const fits = stand({card: card('a'), heights: {brief: 250, regular: 280, dense: 260, packed: 240}});
    await fits.frames();
    expect(fits.tier(), 'it fits as it is').to.eq('regular');
    unmount?.();

    const one = stand({card: card('b'), heights: {brief: 600, regular: 420, dense: 290, packed: 250}});
    await one.frames();
    expect(one.tier(), 'one rung is enough').to.eq('dense');
  });

  it('at the floor it scrolls', async () => {
    const floor = stand({card: card('c'), heights: {brief: 600, regular: 500, dense: 450, packed: 400}});
    await floor.frames();
    expect(floor.tier()).to.eq('packed');
    expect(floor.scrolls(), 'the last rung scrolls').to.eq(true);
  });
});
