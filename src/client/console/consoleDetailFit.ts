/*
 * THE SMART DETAIL COMPOSER — the measured layout ladder of the action
 * workspace's left panel.
 *
 * The panel has a FIXED height (the workspace band) and MUST NOT scroll: the
 * right stick drives the action list, so a scrollbar here would be a context
 * the player cannot reach. The naive answers are both wrong:
 *   · a permanently dense panel wastes a 4K television on every ordinary
 *     action — the overwhelming majority of them;
 *   · a clamped description silently hides the very rule the panel exists to
 *     state.
 *
 * So the panel is COMPOSED, not styled: it renders its most comfortable
 * composition, measures what that actually needs against the box it actually
 * has, and only then — and only as far as the overflow demands — steps down a
 * ladder of deliberate, ordered concessions:
 *
 *   0 comfortable   the full composition, nothing given up
 *   1 tight         the air between blocks (gaps / paddings) goes first —
 *                   the cheapest space in the panel, invisible when taken
 *   2 chips-inline  the change summary recomposes: «spent → gained» on ONE
 *                   line, its labels carried by the arrow instead of headings
 *   3 card-medium   the card steps down one size tier
 *   4 card-compact  …and one more
 *   5 dense-type    tighter leading and secondary type
 *   6 group-changes secondary changes fold into a compact semantic group;
 *                   the primary result and every blocker stay in full
 *
 * The order is the point: nothing that carries a DECISION (the action's rule,
 * the reason it is blocked) is ever the thing that gives way. A card that
 * still overflows at the last step is an honest outlier and is reported by
 * the guard spec rather than silently clipped.
 *
 * Mechanics: one element, one attribute (`data-fit`), pure CSS below it —
 * so a step costs one class flip, never a re-render. Measurement is
 * post-layout, batched inside a single frame, and always asked FROM THE TOP:
 * the answer is a function of the content and the box, never of the step
 * before it, so a panel takes its concessions back with the next content.
 * (It used to start where it stood and «relax while there is slack» — read
 * off `scrollHeight`, which is never less than the box's own height: no real
 * box ever showed slack, and one long action kept the panel of the card
 * actions dense for every action after it, 2026-12-29.)
 */

/** The last rung of the ladder. */
export const DETAIL_FIT_MAX = 6;

/** Overflow smaller than this is not worth a concession (sub-pixel rounding). */
const TOLERANCE = 1;

/**
 * THE SAME LADDER FOR A ONE-LINE RAIL — judged on WIDTH. `row` is the rail's clipping row: its `scrollWidth` is the
 * true run of its members (which must not shrink under their own content — a member that does overlaps its neighbour
 * instead of running past the row, and the row then measures nothing). The gentlest rung, 0 … `max`, at which the
 * members stand inside the row; always re-resolved from 0, so a rail with room again takes its concessions back
 * without a hysteresis of its own (a rail is re-read when its LINE changes, not while it is being resized by a hair).
 *
 * `lost` — how many pixels of the line's words stand behind an ellipsis now. Members that yield their width never overflow, so a line of
 * them always «fitted»: the verdict of a tie read «ВЕРД… · Спонсируемые прое… · Ничья: решает более ран…» with every rung of its ladder unasked
 * (a whole game, 2026-12-25). Of the rungs at which the row fits, the one that loses the least — the gentlest of equals, and the first that
 * loses nothing at once.
 */
export function resolveLineFit(row: HTMLElement, apply: (level: number) => void, max: number, lost?: () => number): number {
  let best = max;
  let least = Number.POSITIVE_INFINITY;
  let level = 0;
  for (; level <= max && least > 0; level++) {
    apply(level);
    if (row.scrollWidth <= row.clientWidth + TOLERANCE) {
      const px = lost?.() ?? 0;
      if (px < least) {
        best = level;
        least = px;
      }
    }
  }
  if (best !== level - 1) {
    apply(best);
  }
  return best;
}

/**
 * Resolve the gentlest fit level at which the content fits its box.
 *
 * `apply` sets the level (the caller writes the attribute); the function
 * re-measures after each step, so every rung is judged on the layout it
 * actually produces — never on a prediction.
 */
export function resolveDetailFit(
  panel: HTMLElement,
  content: HTMLElement,
  apply: (level: number) => void,
): number {
  let level = 0;
  apply(level);
  // Step DOWN the ladder while the content genuinely does not fit.
  while (level < DETAIL_FIT_MAX && content.scrollHeight > panel.clientHeight + TOLERANCE) {
    level += 1;
    apply(level);
  }
  return level;
}
