/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A CURSOR THAT WAS THERE IS THERE, AND IS SEEN (FREEZE ZERO, stage 9 — «a cursor exists, is painted and stands on a live
 * element»). The liveness books are blind to it by construction: a screen whose focused row left with its list, or was scrolled
 * out of its viewport, accepts every press and answers none the player can follow.
 *
 * JUDGED AGAINST THE SCREEN ITSELF, never against a table of surfaces that «should» have one: a verdict to read, a stage of one
 * decision have no cursor and owe none. On ONE standing screen (its frame, its phase, its question), at rest:
 *  · `gone`   — a cursor was painted here, and now no element carries one;
 *  · `unseen` — an element carries it, and none of them can be seen: no box, faded below the half, off the screen, clipped by
 *               the scroller it stands in.
 * Said ONCE per screen, after `CURSOR_LOST_LOOKS` looks in a row. It names and cures nothing.
 *
 * A SHADOW for now (`shadowBook.ts`): the pilots' walks count how often it speaks of a healthy screen before it may call a defect.
 *
 * The rule is pure (`observeCursor`); `readCursors` reads one surface's DOM, `supervisorController` asks once a second.
 */

/** Looks in a row (one a second) before a lost cursor is said: an arrival gate, a list that re-deals are shorter. */
export const CURSOR_LOST_LOOKS = 3;

/** Why a carrier cannot be seen, and the element that hides it. */
export type CursorHidden = {why: 'no-box' | 'faded' | 'off-screen' | 'clipped', by: string};

/** What one surface's DOM shows of its cursor. */
export type CursorReading = {
  /** Elements that carry the cursor's class. */
  marked: number,
  /** …of them, the ones the player can see. */
  painted: number,
  /** The surface has put its own mark by (hidden it on the element itself): a stage of its own stands in the cursor's place. */
  putBy?: true,
  /** Why the first unseen one is not, which it is, and what hides it. */
  unseen?: {why: CursorHidden['why'], what: string, by?: string},
};

export type CursorLook = CursorReading & {
  /** The standing screen: its frame's identity, phase and question — another one is another book. */
  screen: string,
  /** …and its class words: `<kind>:<phase>`. */
  cls: string,
  /** Nothing plays, nothing is in flight, nothing else owns the pad — and the bar offers an A for the cursor to act on. */
  rest: boolean,
};

export type CursorSpell = {readonly screen: string, readonly had: boolean, readonly lost: number, readonly said: boolean};

export function initialCursorSpell(): CursorSpell {
  return {screen: '', had: false, lost: 0, said: false};
}

/** One look: the next book, and the word when a cursor is lost. */
export function observeCursor(spell: CursorSpell, look: CursorLook): {state: CursorSpell, say?: {kind: 'gone' | 'unseen', cls: string, what: string}} {
  const on: CursorSpell = look.screen === spell.screen ? spell : {screen: look.screen, had: false, lost: 0, said: false};
  if (look.painted > 0) {
    return {state: {...on, had: true, lost: 0}};
  }
  if (look.putBy === true) {
    return {state: {...on, lost: 0}};
  }
  const kind = look.marked > 0 ? 'unseen' : on.had ? 'gone' : undefined;
  if (!look.rest || kind === undefined || on.said) {
    return {state: {...on, lost: 0}};
  }
  const lost = on.lost + 1;
  if (lost < CURSOR_LOST_LOOKS) {
    return {state: {...on, lost}};
  }
  return {
    state: {...on, lost, said: true},
    say: {kind, cls: look.cls, what: look.unseen === undefined ? 'no element of the surface carries the cursor any more' : `${look.unseen.what} carries it (${look.unseen.why}${look.unseen.by === undefined || look.unseen.by === '' ? '' : ` by ${look.unseen.by}`})`},
  };
}

/**
 * The class words a cursor is drawn by, on every surface: the ones whose rule turns it on in the styles (`.con-cursor-on()`), and
 * `tests/console/cursorClassGuard.spec.ts` reads them there. (The hand's album draws its cursor on `--selected`: unknown here, a hand
 * with a cursor in plain view was called one without — the first word this shadow said in 81 walks, 2026-12-26.)
 */
export const CURSOR_CLASS = /(?:--(?:focus|focused|cursor)|__slot--selected|__group--live|__vote-(?:cube|stack)--outgoing)(?=\s|$)/;
const CURSOR_MARKS = '[class*="--focus"], [class*="--cursor"], [class*="__slot--selected"], [class*="__group--live"], [class*="--outgoing"]';
const SEEN_OPACITY = 0.5;

const nameOf = (el: Element): string => `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').trim().split(/\s+/)[0]}`;

/**
 * What hides the carrier — and WHO, so the line can be read without the page: the first browser pass of this shadow (E2E 51850346525,
 * 2026-12-26) spoke on hundreds of screens the specs were driving, and «clipped» alone did not say by what.
 *
 * An ancestor clips what it CONTAINS, not what merely stands under it in the tree: the page's own body (its overflow is the
 * viewport's), a box that is not there (`display: contents`), and the static ancestors an absolute or fixed element has left clip nothing.
 */
function hiddenBy(el: Element, box: DOMRect): CursorHidden | undefined {
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) {
    return {why: 'off-screen', by: `${Math.round(x)},${Math.round(y)}`};
  }
  let opacity = 1;
  /** The position of the box whose containing block is being looked for: only that block and what is above it clip. */
  let left = 'static';
  for (let n: Element | null = el; n !== null; n = n.parentElement) {
    const style = getComputedStyle(n);
    if (style.visibility === 'hidden' || (opacity *= Number(style.opacity)) < SEEN_OPACITY) {
      return {why: 'faded', by: `${nameOf(n)} ${style.visibility === 'hidden' ? 'hidden' : opacity.toFixed(2)}`};
    }
    const holds = [style.transform, style.filter, style.perspective].some((value) => (value ?? '') !== '' && value !== 'none') ||
      (left === 'absolute' && style.position !== 'static') || left === 'static';
    if (n !== el && holds) {
      left = 'static';
      if (style.overflow !== '' && style.overflow !== 'visible' && style.display !== 'contents' && n !== document.body && n !== document.documentElement) {
        const view = n.getBoundingClientRect();
        if (x < view.left || x > view.right || y < view.top || y > view.bottom) {
          return {why: 'clipped', by: `${nameOf(n)} ${Math.round(view.left)},${Math.round(view.top)}–${Math.round(view.right)},${Math.round(view.bottom)} over ${Math.round(x)},${Math.round(y)}`};
        }
      }
    }
    if (left === 'static' && (style.position === 'absolute' || style.position === 'fixed')) {
      left = style.position;
    }
  }
  return undefined;
}

/** Read one surface. A page with no layout (its root has no box) shows every cursor it carries: only `gone` can be told there. */
export function readCursors(root: Element): CursorReading {
  // (A mark the surface has HIDDEN ITSELF — a tile whose twin stands as the hero, a row whose pick is open in its place — is put by, not lost.)
  const marks = [...root.querySelectorAll(CURSOR_MARKS)].filter((el) => CURSOR_CLASS.test(el.getAttribute('class') ?? ''));
  const marked = marks.filter((el) => getComputedStyle(el).visibility !== 'hidden');
  const putBy = marks.length > marked.length ? {putBy: true as const} : {};
  if (root.getBoundingClientRect().width === 0) {
    return {marked: marked.length, painted: marked.length, ...putBy};
  }
  let painted = 0;
  let unseen: CursorReading['unseen'];
  for (const el of marked) {
    const box = el.getBoundingClientRect();
    const hidden: CursorHidden | undefined = box.width === 0 || box.height === 0 ? {why: 'no-box', by: ''} : hiddenBy(el, box);
    if (hidden === undefined) {
      painted++;
    } else {
      unseen ??= {...hidden, what: `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').split(/\s+/).find((c) => CURSOR_CLASS.test(c)) ?? ''}`};
    }
  }
  return {marked: marked.length, painted, ...putBy, ...(unseen === undefined ? {} : {unseen})};
}
