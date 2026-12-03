import {prefersReducedMotion} from '@/client/components/feedback/changeFeedbackManager';
import {MOTION_EASE, motionMs} from '@/client/components/motion/motionTokens';

/**
 * A STANDING ROW MAKES ROOM — IT NEVER JUMPS.
 *
 * A row whose composition changes while the player looks at it (a chapter joins the workspace's rail, an entry joins
 * a status line) re-lays out in ONE frame: everything after the newcomer stands a block further on with no motion of
 * its own. The newcomer's own entrance does not cover that — it animates the one element that was NOT there, and the
 * player's eye is on the ones that were (the motion-continuity witness on the box, 2026-12-03:
 * `motion/shift/…con-jrail__item-node`, 239 px in one frame, the arriving chapter «materializing» beside it).
 *
 * So the row is read twice, around the change, and every block that stood and now stands elsewhere GLIDES from where
 * it stood — a FLIP:
 *
 *     const stood = layoutLefts(root, BLOCKS);     // BEFORE the patch (a pre-flush reaction: the DOM is still the old one)
 *     await nextTick();                            // the patch is in, nothing is painted yet
 *     glideFromLefts(stood, 280);                  // every displaced block: from its old place, into its own
 *
 * WHAT MAKES IT EXACT WITHOUT A PER-CASE TABLE
 *  · the place is `offsetLeft` — the LAYOUT's answer, blind to any transform, so a block read in the middle of its own
 *    entrance (a scale-in, a previous glide) is read where it lives, and a nested block is read against its own
 *    positioned parent: a chapter's body displaced with its chapter is NOT displaced inside it, and gets no second
 *    motion. That is the one thing asked of the row: every level the selector names sits in a POSITIONED parent;
 *  · the motion is the `translate` property — never `transform` — so it composes with whatever transform the block's
 *    own styles, transitions and keyframes hold, and removes nothing of theirs;
 *  · nothing is left behind: no inline style, no class, no fill — the block ends in its own box by construction.
 *
 * A block that was not there before (the newcomer) is not in the first reading and is not touched: its entrance is
 * its own. A reduced-motion table gets no glide — the row simply stands in its new composition.
 */
export type LayoutLefts = Map<HTMLElement, number>;

/** The smallest displacement worth a motion (`offsetLeft` is a whole pixel; half of one is rounding). */
const GLIDE_MIN_PX = 0.5;

/** Where every block of the row stands in its own positioned parent, right now. */
export function layoutLefts(root: HTMLElement | null | undefined, blocks: string): LayoutLefts {
  const lefts: LayoutLefts = new Map();
  root?.querySelectorAll<HTMLElement>(blocks).forEach((el) => lefts.set(el, el.offsetLeft));
  return lefts;
}

/**
 * Every block of the first reading that stands elsewhere now glides from where it stood. Returns how many were set in
 * motion (a caller's test reads it; the product does not).
 */
export function glideFromLefts(stood: LayoutLefts, baseMs: number): number {
  if (prefersReducedMotion()) {
    return 0;
  }
  const duration = motionMs(baseMs);
  let glided = 0;
  stood.forEach((was, el) => {
    if (!el.isConnected || typeof el.animate !== 'function') {
      return;
    }
    const dx = was - el.offsetLeft;
    if (Math.abs(dx) < GLIDE_MIN_PX) {
      return;
    }
    el.animate([{translate: `${dx}px 0`}, {translate: '0 0'}], {duration, easing: MOTION_EASE.enter});
    glided++;
  });
  return glided;
}
