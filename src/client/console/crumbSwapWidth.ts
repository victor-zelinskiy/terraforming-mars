/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE CRUMB'S CELL TRAVELS WITH ITS SWAP — the workspace header's one moving word changes, and what stands after it
 * GLIDES (`ConsoleWsHead.vue`; CLAUDE.md § The HEADER grammar: «the crumb only ever gains a tail… only the stage segment
 * animates»).
 *
 * The two words of a swap share ONE grid cell (`.con-wshead__swap`) so that nothing beside them shifts mid-swap — the
 * cell is as wide as the wider of them while both stand. And that was the hop: when the new word was LONGER the cell
 * grew in the frame it was inserted, when it was SHORTER the cell collapsed in the frame the old word was removed —
 * and the rest of the line (the separator, the stage, the tail) moved 107–287 px of a 4K frame in ONE frame, at every
 * step of a flow whose subject changes (the motion-continuity witness, 2026-12-03, on the start's «КОРПОРАЦИЯ →
 * ПРОЛОГИ → <card>»).
 *
 * The cell's width is therefore part of the swap's own phrase: from the old word's width to the new word's, on the
 * crossfade's clock and curve. While it travels the cell clips along the line (`[data-crumb-swap]` — a clean wipe: a
 * word keeps the box it has at rest and never re-flows into an ellipsis mid-swap); when the old word is gone AND the
 * travel has ended the cell is `auto` again — and `auto` IS the width the travel ended on, so letting go changes
 * nothing.
 *
 * No module state: the cell is found from the word (its parent) and remembered ON the leaving word; the travel is found
 * on the cell by its id.
 */
import {MOTION_EASE, motionMs} from '@/client/components/motion/motionTokens';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';

/** The crossfade's own duration (console.less `.con-wshead-swap-*-active`) — the cell travels on the same clock. */
export const CRUMB_SWAP_MS = 150;
/** The cell's attribute while it travels (the stylesheet's hook) and the leaving word's. */
export const CRUMB_SWAP_ATTR = 'data-crumb-swap';
export const CRUMB_LEAVING_ATTR = 'data-crumb-leaving';
const TRAVEL_ID = 'crumb-swap';
/** A word that does not fit its cell keeps the ellipsis it has at rest: its box is bound by these (else `none`). */
const FROM_VAR = '--crumb-from';
const TO_VAR = '--crumb-to';

type Leaving = Element & {__crumbCell?: HTMLElement};

export type CrumbTravel = {
  from: number,
  to: number,
  /** The old / the new word is WIDER than the row leaves it: it stands ellipsized in a box of this width. */
  oldBound: number | undefined,
  newBound: number | undefined,
};

/**
 * The pure half: from which width to which the cell travels (`undefined` — nothing to travel).
 *
 * `cell` is the cell as laid out with ALL its words in it and no travel on it — the wider of them, or all the row
 * leaves; so it is also the bound of what a word may take. `inFlight` is the width the cell has THIS frame under a
 * travel a newer word interrupts: that travel is continued from where it is, never restarted from a word's width.
 */
export function crumbTravel(input: {cell: number, inFlight: number | undefined, oldText: number | undefined, newText: number}): CrumbTravel | undefined {
  if (input.oldText === undefined && input.inFlight === undefined) {
    return undefined; // a first word: the cell appears with its layer, nothing stood there to glide from
  }
  const fits = (text: number): boolean => text <= input.cell + 0.5;
  const oldText = input.oldText ?? 0;
  const to = fits(input.newText) ? input.newText : input.cell;
  const from = input.inFlight ?? (fits(oldText) ? oldText : input.cell);
  if (Math.abs(from - to) < 0.5) {
    return undefined;
  }
  return {
    from, to,
    oldBound: fits(oldText) ? undefined : input.cell,
    newBound: fits(input.newText) ? undefined : input.cell,
  };
}

function travelsOf(cell: HTMLElement): Array<Animation> {
  return (typeof cell.getAnimations === 'function' ? cell.getAnimations() : []).filter((a) => a.id === TRAVEL_ID);
}

/**
 * How many screen pixels one laid-out pixel of the cell takes (an ancestor under a `scale` or a `zoom` — a workspace
 * mid-entry): a word is measured on screen, the travel is written in the cell's own pixels.
 */
function screenPerLaidPx(cell: HTMLElement): number {
  const laid = parseFloat(getComputedStyle(cell).width);
  const onScreen = cell.getBoundingClientRect().width;
  return laid > 0 && onScreen > 0 ? onScreen / laid : 1;
}

/** The width a word's own text takes on screen (its glyph run — a stretched grid item's box says nothing of it). */
function textWidth(word: Element): number {
  const range = document.createRange();
  range.selectNodeContents(word);
  return range.getBoundingClientRect().width;
}

/**
 * CAN THIS PAGE MEASURE A TEXT? The travel needs three things of the page — `animate`, a `Range`, and the Range's
 * BOX — and a capability is checked on the method that is CALLED: a page with ranges and no layout (jsdom — the
 * bottle's replays, which do stub `animate`) has `document.createRange` and no `getBoundingClientRect` on what it
 * returns. Asked for `createRange` alone, the swap threw inside its transition hook on every header of every replay
 * («range.getBoundingClientRect is not a function» — 24 replay files red, 2026-12-03). A page that cannot measure
 * swaps its word with no travel, exactly as one that cannot animate.
 */
function canMeasureText(): boolean {
  return typeof document.createRange === 'function' && typeof document.createRange().getBoundingClientRect === 'function';
}

function letGo(cell: HTMLElement): void {
  travelsOf(cell).forEach((a) => a.cancel());
  cell.removeAttribute(CRUMB_SWAP_ATTR);
  cell.style.removeProperty(FROM_VAR);
  cell.style.removeProperty(TO_VAR);
}

/**
 * The swap is over when BOTH are true — the old word is gone and the travel is at its end; whichever comes second lets
 * the cell go (the crossfade starts a frame or two after the travel, so it is usually the old word).
 */
function letGoWhenOver(cell: HTMLElement): void {
  if (!cell.isConnected || cell.children.length > 1) {
    return; // an old word still stands (or a newer swap is under way): its own leave lets go
  }
  if (travelsOf(cell).some((a) => a.playState === 'running')) {
    return; // the travel's own end lets go
  }
  letGo(cell);
}

/**
 * A NEW WORD ENTERED its cell (`<transition @enter>` — the word is in the DOM, the old one still beside it): the cell
 * travels from the old word's width to the new one's.
 */
export function crumbWordEntered(word: Element): void {
  const cell = word.parentElement;
  if (cell === null || typeof cell.animate !== 'function' || !canMeasureText()) {
    return;
  }
  const old = Array.from(cell.children).filter((child) => child !== word) as Array<Leaving>;
  const k = screenPerLaidPx(cell);
  // A travel a newer word interrupts: where the cell IS this frame — read before that travel is let go. A travel that
  // has ENDED counts too: it holds the cell at its end until the old word is gone (two frames, usually), and a word
  // arriving in that gap would otherwise restart from the widest old word — the cell hopped back before it travelled.
  const inFlight = travelsOf(cell).length > 0 ? cell.getBoundingClientRect().width / k : undefined;
  letGo(cell);
  for (const leaving of old) {
    leaving.__crumbCell = cell;
    leaving.setAttribute(CRUMB_LEAVING_ATTR, '');
  }
  const travel = crumbTravel({
    cell: cell.getBoundingClientRect().width / k,
    inFlight,
    oldText: old.length === 0 ? undefined : Math.max(...old.map(textWidth)) / k,
    newText: textWidth(word) / k,
  });
  if (travel === undefined || consoleReducedMotionActive()) {
    return;
  }
  cell.setAttribute(CRUMB_SWAP_ATTR, '');
  cell.style.setProperty(FROM_VAR, travel.oldBound === undefined ? 'none' : `${travel.oldBound}px`);
  cell.style.setProperty(TO_VAR, travel.newBound === undefined ? 'none' : `${travel.newBound}px`);
  const animation = cell.animate([{width: `${travel.from}px`}, {width: `${travel.to}px`}],
    {duration: motionMs(CRUMB_SWAP_MS), easing: MOTION_EASE.standard, fill: 'forwards'});
  animation.id = TRAVEL_ID;
  animation.onfinish = () => letGoWhenOver(cell);
}

/** THE OLD WORD IS GONE (`<transition @after-leave>`): the cell is alone with its new word. */
export function crumbWordLeft(word: Element): void {
  const cell = (word as Leaving).__crumbCell;
  if (cell !== undefined) {
    letGoWhenOver(cell);
  }
}
