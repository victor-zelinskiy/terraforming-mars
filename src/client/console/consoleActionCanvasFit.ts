/*
 * THE ACTION CANVAS FIT.
 *
 * Every action slot gives its printed formula the SAME stage: one width, one
 * height, one position (`--act-canvas-w` / `--act-canvas-h`). That is a LAYOUT
 * decision and must not depend on what the formula happens to draw — a card
 * whose action reads «2x M€ → X energy» must not own a wider graphic area than
 * its own alternative reading «energy production → 8 M€», or two variants of
 * one card stop reading as equal choices and the grid loses its rhythm.
 *
 * The formulas are px-authored card art of genuinely different natural widths,
 * so a fixed stage is only honest if the CONTENT adapts. This module measures
 * each formula against its stage and publishes a per-slot `--act-fit` scale,
 * never below `MIN_FIT` (a formula the player cannot read from the sofa is
 * worse than one its stage cuts).
 *
 * THE FLOOR IS WHERE A FORMULA STOPS BEING READ, NOT WHERE IT STARTS BEING CUT. It stood at 0.62, and a formula of five
 * members — a resolution's «2 [influence] → 2 floaters or a fighter or a mech» — needed 0.57: held at the floor it was
 * wider than its stage, centred, and the stage took its two ends — the leading «2», the price, first (the screen
 * census on the couch's 4K, `text/cut/div.card-text-size--L.card-text-bold` to `div.con-cardactions__canvas`). A whole
 * formula a notch smaller is read; a larger one without its price is misread. The floor is the size under which the
 * icons stop being told apart.
 *
 * Measurement only: it writes ONE custom property per graphic, which drives a
 * `transform: scale()`. Transforms do not affect layout, so a fit can never
 * feed back into the measurement that produced it — no oscillation is
 * possible, and nothing here can move the grid.
 *
 * Ratios only — no px constant, so nothing to multiply by `conUiScale()`.
 */

/** Below this the formula stops being readable at couch distance (see the header: the floor is not where the cut starts). */
export const MIN_FIT = 0.5;
/** A fit within a hair of 1 is not worth a transform (and its blur risk). */
const SNAP = 0.995;

type Pair = {graphic: HTMLElement, canvas: HTMLElement};

/**
 * Selector options for a SIBLING surface reusing the same engine (the effects
 * explorer's `.con-efx` slots). Defaults are the action browser's — omitted,
 * behaviour is byte-identical to before the options existed.
 */
export type CanvasFitOptions = {
  graphicSelector?: string,
  canvasClass?: string,
  varName?: string,
};

/**
 * The stage's own padding, both sides of each axis, in the pixels its rect is painted in (a host may stand under a `zoom`). The
 * formula is fitted into what the stage LEAVES it: fitted into the whole box, a wide one ran from edge to edge, and the «или»
 * medal on the shared seam lay over its first member (Asteroid Rights, the visual tour, 4K).
 */
function paddingOf(canvas: HTMLElement, paintedWidth: number): [number, number] {
  const style = window.getComputedStyle(canvas);
  const px = (value: string): number => parseFloat(value) || 0;
  const scale = canvas.offsetWidth > 0 ? paintedWidth / canvas.offsetWidth : 1;
  return [(px(style.paddingLeft) + px(style.paddingRight)) * scale, (px(style.paddingTop) + px(style.paddingBottom)) * scale];
}

function pairsIn(root: HTMLElement, graphicSelector: string, canvasClass: string): Array<Pair> {
  const out: Array<Pair> = [];
  for (const graphic of Array.from(root.querySelectorAll<HTMLElement>(graphicSelector))) {
    const canvas = graphic.parentElement;
    if (canvas !== null && canvas.classList.contains(canvasClass)) {
      out.push({graphic, canvas});
    }
  }
  return out;
}

/**
 * Fit every action formula inside the fixed canvas of its slot. Batched in
 * three passes (reset all → measure all → apply all) so the browser lays out
 * once, not once per slot.
 */
export function fitActionCanvases(root: HTMLElement | undefined | null, opts?: CanvasFitOptions): void {
  if (root === undefined || root === null || typeof window === 'undefined') {
    return;
  }
  const graphicSelector = opts?.graphicSelector ?? '.con-cardactions__graphic';
  const canvasClass = opts?.canvasClass ?? 'con-cardactions__canvas';
  const varName = opts?.varName ?? '--act-fit';
  const pairs = pairsIn(root, graphicSelector, canvasClass);
  if (pairs.length === 0) {
    return;
  }
  for (const {graphic} of pairs) {
    graphic.style.removeProperty(varName);
  }
  const fits = pairs.map(({graphic, canvas}) => {
    const g = graphic.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    if (g.width < 1 || g.height < 1 || c.width < 1 || c.height < 1) {
      return 1;
    }
    const [padX, padY] = paddingOf(canvas, c.width);
    return Math.min(1, (c.width - padX) / g.width, (c.height - padY) / g.height);
  });
  pairs.forEach(({graphic}, i) => {
    const fit = Math.max(MIN_FIT, fits[i]);
    if (fit >= SNAP) {
      graphic.style.removeProperty(varName);
    } else {
      graphic.style.setProperty(varName, String(Math.round(fit * 1000) / 1000));
    }
  });
}

/*
 * There is deliberately NO `clear` counterpart, and a teardown must never
 * grow one back. The fit is an inline property on nodes that are destroyed
 * with their surface, so there is nothing to clean up — while the ONE moment
 * a teardown runs (`beforeUnmount`, which Vue fires synchronously at the
 * press) is the moment the leave transition still has the surface fully
 * painted: dropping the fit there pops every formula from its fitted size to
 * its natural one and dismisses the workspace with enlarged icons. A stale
 * value cannot outlive the mount either — `fitActionCanvases` resets every
 * pair before it measures.
 */
