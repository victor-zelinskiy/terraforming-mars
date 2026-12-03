import {expect} from 'chai';
import {MOTION_EASE, motionMs} from '@/client/components/motion/motionTokens';
import {CRUMB_LEAVING_ATTR, CRUMB_SWAP_ATTR, CRUMB_SWAP_MS, crumbTravel, crumbWordEntered, crumbWordLeft} from '@/client/console/crumbSwapWidth';
import {setReduceMotionOverride} from '@/client/utils/reducedMotion';

/**
 * THE CRUMB'S CELL TRAVELS WITH ITS SWAP (`console/crumbSwapWidth.ts`).
 *
 * The defect (the motion-continuity witness, 2026-12-03): the two words of a crumb swap shared a cell sized to the
 * WIDER of them — it grew in the frame a longer word was inserted and collapsed in the frame the old one was removed,
 * and the rest of the header's line hopped 107–287 px of a 4K frame in one frame. What is pinned here is the
 * construction: from which width to which the cell travels, on which clock, and that it is let go only when BOTH the
 * old word is gone and the travel has ended. (That the line then glides is the witness's to say — on the Steam Machine.)
 */
describe('the crumb\'s cell travels with its swap', () => {
  describe('from which width to which (the pure half)', () => {
    it('a first word travels nothing — the cell appears with its layer', () => {
      expect(crumbTravel({cell: 240, inFlight: undefined, oldText: undefined, newText: 240})).to.equal(undefined);
    });

    it('a longer word: from the old word\'s width to the new one\'s — the cell has ALREADY grown, the travel starts where the eye was', () => {
      expect(crumbTravel({cell: 300, inFlight: undefined, oldText: 120, newText: 300}))
        .to.deep.equal({from: 120, to: 300, oldBound: undefined, newBound: undefined});
    });

    it('a shorter word: the cell does not wait for the old word\'s removal to collapse', () => {
      expect(crumbTravel({cell: 300, inFlight: undefined, oldText: 300, newText: 93}))
        .to.deep.equal({from: 300, to: 93, oldBound: undefined, newBound: undefined});
    });

    it('two words of one width travel nothing', () => {
      expect(crumbTravel({cell: 200, inFlight: undefined, oldText: 200, newText: 200.3})).to.equal(undefined);
    });

    it('a word wider than the row leaves it: the travel ends on what the row leaves, and the word keeps its ellipsis box', () => {
      expect(crumbTravel({cell: 400, inFlight: undefined, oldText: 150, newText: 620}))
        .to.deep.equal({from: 150, to: 400, oldBound: undefined, newBound: 400});
      expect(crumbTravel({cell: 400, inFlight: undefined, oldText: 620, newText: 150}))
        .to.deep.equal({from: 400, to: 150, oldBound: 400, newBound: undefined});
    });

    it('a travel in flight is continued from where it IS, never restarted from a word\'s width', () => {
      expect(crumbTravel({cell: 300, inFlight: 187.5, oldText: 300, newText: 93})?.from).to.equal(187.5);
      // …and a word that interrupts a travel on a cell it found alone still has somewhere to travel from.
      expect(crumbTravel({cell: 300, inFlight: 187.5, oldText: undefined, newText: 93})?.from).to.equal(187.5);
    });
  });

  describe('on the cell', () => {
    type FakeAnimation = {id: string, playState: string, onfinish: (() => void) | null, cancel: () => void, keyframes: unknown, options: unknown};

    /** A cell whose layout is SAID (jsdom lays nothing out): the cell's width and each word's text run. */
    const stand = (cellWidth: number, texts: Array<number>) => {
      const cell = document.createElement('span');
      document.body.appendChild(cell);
      const words = texts.map((width) => {
        const word = document.createElement('span');
        (word as unknown as {__text: number}).__text = width;
        cell.appendChild(word);
        return word;
      });
      const animations: Array<FakeAnimation> = [];
      const layout = {cellWidth};
      // (A travel that ENDED still holds the cell at its last keyframe — `fill: 'forwards'` — until it is cancelled.)
      const widthNow = (): number => {
        const running = animations.find((a) => a.playState === 'running');
        if (running !== undefined) {
          return Number((running as unknown as {at: number}).at);
        }
        const held = animations.find((a) => a.playState === 'finished');
        return held === undefined ? layout.cellWidth : parseFloat((held.keyframes as Array<{width: string}>)[1].width);
      };
      cell.getBoundingClientRect = () => ({width: widthNow()}) as DOMRect;
      cell.getAnimations = () => animations.filter((a) => a.playState !== 'idle') as unknown as Array<Animation>;
      cell.animate = ((keyframes: unknown, options: unknown) => {
        const animation: FakeAnimation & {at: number} = {
          id: '', playState: 'running', onfinish: null, keyframes, options, at: 0,
          cancel() {
            this.playState = 'idle';
          },
        };
        animations.push(animation);
        return animation;
      }) as unknown as typeof cell.animate;
      return {cell, words, animations, layout};
    };
    const finish = (animation: FakeAnimation): void => {
      animation.playState = 'finished';
      animation.onfinish?.();
    };

    const realCreateRange = document.createRange;
    beforeEach(() => {
      setReduceMotionOverride(false);
      document.createRange = (() => {
        let node: Node | undefined;
        return {
          selectNodeContents(of: Node) {
            node = of;
          },
          getBoundingClientRect: () => ({width: (node as unknown as {__text: number}).__text}),
        };
      }) as unknown as typeof document.createRange;
    });
    afterEach(() => {
      document.createRange = realCreateRange;
      document.body.innerHTML = '';
      setReduceMotionOverride(false);
    });

    /*
     * A CAPABILITY IS CHECKED ON THE METHOD THAT IS CALLED. The bottle's page (jsdom: ranges, no layout) stubs
     * `animate` and has `document.createRange` — whose ranges have no `getBoundingClientRect`. The swap asked for
     * `createRange` alone, so on that page it threw inside its transition hook on every header of every replay
     * («range.getBoundingClientRect is not a function» — 24 replay files red, 2026-12-03).
     */
    it('a page that can animate and cannot MEASURE a text swaps its word with no travel — and throws nothing', () => {
      const {cell, words: [old, entered], animations} = stand(300, [120, 300]);
      // The page's own ranges, as the bottle has them: a Range with no box.
      document.createRange = (() => ({selectNodeContents() {}})) as unknown as typeof document.createRange;
      expect(() => crumbWordEntered(entered), 'the hook of the swap does not throw').to.not.throw();
      expect(animations, 'no travel is started on a width nobody could read').to.have.length(0);
      expect(cell.hasAttribute(CRUMB_SWAP_ATTR), 'the cell is not said to travel').to.equal(false);
      expect(old.hasAttribute(CRUMB_LEAVING_ATTR)).to.equal(false);
      // …and the old word's leave finds nothing to let go.
      expect(() => crumbWordLeft(old)).to.not.throw();
      // (CONTROL — the same page WITH the Range's box travels: the row above is about the missing method alone.)
      document.createRange = (() => {
        let node: Node | undefined;
        return {
          selectNodeContents(of: Node) {
            node = of;
          },
          getBoundingClientRect: () => ({width: (node as unknown as {__text: number}).__text}),
        };
      }) as unknown as typeof document.createRange;
      crumbWordEntered(entered);
      expect(animations).to.have.length(1);
    });

    it('a new word entered: the cell travels from the old word\'s width to the new one\'s, on the crossfade\'s clock and the family\'s curve', () => {
      const {cell, words: [old, entered], animations} = stand(300, [120, 300]);
      crumbWordEntered(entered);
      expect(animations).to.have.length(1);
      expect(animations[0].keyframes).to.deep.equal([{width: '120px'}, {width: '300px'}]);
      expect(animations[0].options).to.deep.equal({duration: motionMs(CRUMB_SWAP_MS), easing: MOTION_EASE.standard, fill: 'forwards'});
      expect(cell.hasAttribute(CRUMB_SWAP_ATTR), 'the cell says it travels (the stylesheet clips it along the line)').to.equal(true);
      expect(old.hasAttribute(CRUMB_LEAVING_ATTR), 'the old word is named').to.equal(true);
      expect(entered.hasAttribute(CRUMB_LEAVING_ATTR)).to.equal(false);
      expect([cell.style.getPropertyValue('--crumb-from'), cell.style.getPropertyValue('--crumb-to')], 'words that fit keep their own width').to.deep.equal(['none', 'none']);
    });

    it('a word wider than the row leaves it stands in its ellipsis box through the travel', () => {
      const {cell, words: [, entered]} = stand(400, [150, 620]);
      crumbWordEntered(entered);
      expect(cell.style.getPropertyValue('--crumb-to')).to.equal('400px');
      expect(cell.style.getPropertyValue('--crumb-from')).to.equal('none');
    });

    it('the old word goes FIRST, the travel still runs: the cell is let go by the travel\'s end', () => {
      const {cell, words: [old, entered], animations} = stand(300, [300, 93]);
      crumbWordEntered(entered);
      old.remove();
      crumbWordLeft(old);
      expect(cell.hasAttribute(CRUMB_SWAP_ATTR), 'still travelling').to.equal(true);
      expect(animations[0].playState).to.equal('running');
      finish(animations[0]);
      expect(cell.hasAttribute(CRUMB_SWAP_ATTR)).to.equal(false);
      expect(animations[0].playState, 'the held end is given back to `auto`').to.equal('idle');
      expect(cell.style.getPropertyValue('--crumb-to')).to.equal('');
    });

    it('the travel ends FIRST, the old word still fades: the cell holds the width until that word is gone', () => {
      const {cell, words: [old, entered], animations} = stand(300, [300, 93]);
      crumbWordEntered(entered);
      finish(animations[0]);
      expect(cell.hasAttribute(CRUMB_SWAP_ATTR), 'the old word still stands in the cell — `auto` would be ITS width').to.equal(true);
      expect(animations[0].playState).to.equal('finished');
      old.remove();
      crumbWordLeft(old);
      expect(cell.hasAttribute(CRUMB_SWAP_ATTR)).to.equal(false);
      expect(animations[0].playState).to.equal('idle');
    });

    it('a third word interrupts the swap: the travel goes on from where the cell is, and the first word\'s leave lets nothing go', () => {
      const {cell, words: [first, second], animations, layout} = stand(300, [300, 93]);
      crumbWordEntered(second);
      (animations[0] as unknown as {at: number}).at = 187.5; // the cell mid-travel
      const third = document.createElement('span');
      (third as unknown as {__text: number}).__text = 210;
      cell.appendChild(third);
      layout.cellWidth = 300;
      crumbWordEntered(third);
      expect(animations[0].playState, 'the interrupted travel is given up').to.equal('idle');
      expect(animations[1].keyframes).to.deep.equal([{width: '187.5px'}, {width: '210px'}]);
      expect(second.hasAttribute(CRUMB_LEAVING_ATTR), 'the word that was entering is an old word now').to.equal(true);
      first.remove();
      crumbWordLeft(first);
      expect(cell.hasAttribute(CRUMB_SWAP_ATTR), 'two words still stand').to.equal(true);
      finish(animations[1]);
      expect(cell.hasAttribute(CRUMB_SWAP_ATTR), 'the second word still fades').to.equal(true);
      second.remove();
      crumbWordLeft(second);
      expect(cell.hasAttribute(CRUMB_SWAP_ATTR)).to.equal(false);
    });

    it('CONTROL: a third word enters while an ENDED travel still holds the cell — it goes on from where the cell IS, never from the widest old word', () => {
      // The travel 300 → 93 has ended; the first word (300 wide) still fades, so the cell is held at 93. A third word
      // arriving in those two frames used to restart from «the widest of the old words» — the cell hopped back to 300.
      const {cell, words: [first, second], animations, layout} = stand(300, [300, 93]);
      crumbWordEntered(second);
      finish(animations[0]);
      expect(cell.getBoundingClientRect().width, 'held at the travel\'s end').to.equal(93);
      const third = document.createElement('span');
      (third as unknown as {__text: number}).__text = 210;
      cell.appendChild(third);
      layout.cellWidth = 300;
      crumbWordEntered(third);
      expect(animations[0].playState, 'the held travel is given up').to.equal('idle');
      expect(animations[1].keyframes, 'from 93 — where the eye is').to.deep.equal([{width: '93px'}, {width: '210px'}]);
      first.remove();
      crumbWordLeft(first);
      second.remove();
      crumbWordLeft(second);
      finish(animations[1]);
      expect(cell.hasAttribute(CRUMB_SWAP_ATTR)).to.equal(false);
    });

    it('reduced motion: nothing travels, nothing is left on the cell', () => {
      setReduceMotionOverride(true);
      const {cell, words: [old, entered], animations} = stand(300, [120, 300]);
      crumbWordEntered(entered);
      expect(animations).to.have.length(0);
      expect(cell.hasAttribute(CRUMB_SWAP_ATTR)).to.equal(false);
      old.remove();
      crumbWordLeft(old);
      expect(cell.hasAttribute(CRUMB_SWAP_ATTR)).to.equal(false);
    });

    it('a word that left a cell this module never saw lets nothing go', () => {
      const word = document.createElement('span');
      expect(() => crumbWordLeft(word)).to.not.throw();
    });
  });
});
