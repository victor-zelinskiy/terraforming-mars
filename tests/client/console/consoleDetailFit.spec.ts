import {expect} from 'chai';
import {DETAIL_FIT_MAX, resolveDetailFit, resolveLineFit} from '@/client/console/consoleDetailFit';

/*
 * THE MEASURED LADDERS — the panel's (height) and the one-line rail's (width). The engine reads real boxes; here a box
 * is a table of what it would measure at each rung (jsdom lays nothing out), and what is read is the rung the engine
 * stops on and the order it asked in.
 */

/** A box whose content measures `sizes[rung]` (the last entry for every deeper rung) in a room of `room`. */
function box(sizes: ReadonlyArray<number>, room: number): {el: HTMLElement, apply: (level: number) => void, asked: Array<number>} {
  let level = 0;
  const asked: Array<number> = [];
  const at = (): number => sizes[Math.min(level, sizes.length - 1)];
  const el = {
    get scrollWidth() {
      return at();
    },
    get scrollHeight() {
      return at();
    },
    clientWidth: room,
    clientHeight: room,
  } as unknown as HTMLElement;
  return {el, apply: (next: number) => {
    level = next;
    asked.push(next);
  }, asked};
}

describe('the measured ladders', () => {
  describe('a one-line rail — `resolveLineFit`, judged on width', () => {
    it('a line that fits takes no rung', () => {
      const line = box([700], 744);
      expect(resolveLineFit(line.el, line.apply, 2)).to.equal(0);
      expect(line.asked).to.deep.equal([0]);
    });

    it('THE FIELD CASE: 920 px of members in a 744 px row take the first rung — and stop there', () => {
      const line = box([920, 657, 600], 744);
      expect(resolveLineFit(line.el, line.apply, 2)).to.equal(1);
      expect(line.asked, 'asked from rung 0, one rung at a time').to.deep.equal([0, 1]);
    });

    it('a line no rung can hold stops on the last — it is not shrunk past the ladder', () => {
      const line = box([1400, 1200, 1000], 744);
      expect(resolveLineFit(line.el, line.apply, 2)).to.equal(2);
      expect(line.asked).to.deep.equal([0, 1, 2]);
    });

    it('it is re-resolved from rung 0 every time: a line with room again takes its concessions back', () => {
      const line = box([920, 657], 744);
      expect(resolveLineFit(line.el, line.apply, 2)).to.equal(1);
      const wider = box([920, 657], 1000);
      expect(resolveLineFit(wider.el, wider.apply, 2)).to.equal(0);
    });

    it('A WORD ENDED BY «…» IS NO FIT: a line whose words shrink never overflows — the gentlest rung that cuts nothing is taken first', () => {
      const line = box([744], 744);
      let level = 0;
      const cutAt = (rungs: ReadonlyArray<number>) => () => rungs.includes(level);
      const apply = (next: number): void => {
        level = next;
        line.apply(next);
      };
      expect(resolveLineFit(line.el, apply, 5, cutAt([0, 1, 2])), 'the caption goes, every word stands').to.equal(3);
      expect(resolveLineFit(line.el, apply, 5, cutAt([0, 1, 2, 3, 4, 5])), 'no rung spares them all: what fits, with nothing given up for it').to.equal(0);
      expect(level, '…and the line WEARS the rung it answered with').to.equal(0);
      expect(resolveLineFit(line.el, apply, 5, cutAt([]))).to.equal(0);
    });

    it('a pixel of rounding is no overflow', () => {
      const line = box([745], 744);
      expect(resolveLineFit(line.el, line.apply, 2)).to.equal(0);
    });
  });

  describe('a panel — `resolveDetailFit`, judged on height', () => {
    it('steps down while the content does not fit, and no further', () => {
      const panel = box([900, 860, 790, 700], 800);
      expect(resolveDetailFit(panel.el, panel.el, panel.apply)).to.equal(2);
    });

    it('a panel no rung can hold stops on the last rung', () => {
      const panel = box([2000], 800);
      expect(resolveDetailFit(panel.el, panel.el, panel.apply)).to.equal(DETAIL_FIT_MAX);
    });
  });
});
