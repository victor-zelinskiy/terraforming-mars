import {expect} from 'chai';
import {defineComponent, h, nextTick, ref, shallowRef} from 'vue';
import {mount} from '@vue/test-utils';
import {useWorkspaceBandGeometry} from '@/client/console/composables/useWorkspaceBandGeometry';

/*
 * THE NOTICES' CORNER (`--con-stage-r-live`, `useWorkspaceBandGeometry`): the live right edge of the central opening, written on the feed's own layer.
 * A rail that is laid out keeps the corner off it; the opening stands OVER that rail, and a rail nobody sees keeps nothing off.
 */
describe('useWorkspaceBandGeometry — the corner the notices stand in', () => {
  const box = (rect: Partial<DOMRect>): HTMLElement => {
    const el = document.createElement('div');
    el.getBoundingClientRect = () => ({x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => '', ...rect}) as DOMRect;
    return el;
  };

  it('a rail keeps the corner off it; under the opening the corner is the screen\'s', async () => {
    const layer = document.body.appendChild(document.createElement('div'));
    layer.className = 'notifications-layer';
    const over = ref(false);
    const width = window.innerWidth;
    const wrapper = mount(defineComponent({
      setup() {
        useWorkspaceBandGeometry({
          main: shallowRef(box({top: 40, bottom: 700, height: 660, width})),
          left: shallowRef(box({right: 90, width: 90, height: 660})),
          right: shallowRef(box({left: width - 120, width: 120, height: 660})),
        }, undefined, () => over.value);
        return () => h('i');
      },
    }));
    const corner = () => layer.style.getPropertyValue('--con-stage-r-live');
    try {
      await nextTick();
      expect(corner(), 'beside the rail').to.eq('120px');
      over.value = true;
      await nextTick();
      expect(corner(), 'over it').to.eq('0px');
      expect(document.documentElement.style.getPropertyValue('--con-stage-r'), 'the bands keep the rail\'s word').to.eq('120px');
      over.value = false;
      await nextTick();
      expect(corner(), 'the opening has gone').to.eq('120px');
    } finally {
      wrapper.unmount();
      layer.remove();
    }
  });
});
