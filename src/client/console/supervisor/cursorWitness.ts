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
 * A SHADOW for now (`info`): the pilots' walks say how often it speaks of a healthy screen before it may call a defect.
 *
 * The rule is pure (`observeCursor`); `readCursors` reads one surface's DOM, `supervisorController` asks once a second.
 */

/** Looks in a row (one a second) before a lost cursor is said: an arrival gate, a list that re-deals are shorter. */
export const CURSOR_LOST_LOOKS = 3;

/** What one surface's DOM shows of its cursor. */
export type CursorReading = {
  /** Elements that carry the cursor's class. */
  marked: number,
  /** …of them, the ones the player can see. */
  painted: number,
  /** Why the first unseen one is not, and which it is. */
  unseen?: {why: 'no-box' | 'faded' | 'off-screen' | 'clipped', what: string},
};

export type CursorLook = CursorReading & {
  /** The standing screen: its frame's identity, phase and question — another one is another book. */
  screen: string,
  /** …and its class words: `<kind>:<phase>`. */
  cls: string,
  /** Nothing plays, nothing is in flight, nothing else owns the pad. */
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
    say: {kind, cls: look.cls, what: look.unseen === undefined ? 'no element of the surface carries the cursor any more' : `${look.unseen.what} carries it (${look.unseen.why})`},
  };
}

/** The class words a cursor is drawn by, on every surface. */
const CURSOR_CLASS = /--(?:focus|focused|cursor)(?=\s|$)/;
const CURSOR_MARKS = '[class*="--focus"], [class*="--cursor"]';
const SEEN_OPACITY = 0.5;

function unseenWhy(el: Element, box: DOMRect): 'faded' | 'off-screen' | 'clipped' | undefined {
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) {
    return 'off-screen';
  }
  let opacity = 1;
  for (let n: Element | null = el; n !== null; n = n.parentElement) {
    const style = getComputedStyle(n);
    if (style.visibility === 'hidden' || (opacity *= Number(style.opacity)) < SEEN_OPACITY) {
      return 'faded';
    }
    if (n !== el && style.overflow !== '' && style.overflow !== 'visible') {
      const view = n.getBoundingClientRect();
      if (x < view.left || x > view.right || y < view.top || y > view.bottom) {
        return 'clipped';
      }
    }
  }
  return undefined;
}

/** Read one surface. A page with no layout (its root has no box) shows every cursor it carries: only `gone` can be told there. */
export function readCursors(root: Element): CursorReading {
  const marked = [...root.querySelectorAll(CURSOR_MARKS)].filter((el) => CURSOR_CLASS.test(el.getAttribute('class') ?? ''));
  if (root.getBoundingClientRect().width === 0) {
    return {marked: marked.length, painted: marked.length};
  }
  let painted = 0;
  let unseen: CursorReading['unseen'];
  for (const el of marked) {
    const box = el.getBoundingClientRect();
    const why = box.width === 0 || box.height === 0 ? 'no-box' as const : unseenWhy(el, box);
    if (why === undefined) {
      painted++;
    } else {
      unseen ??= {why, what: `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').split(/\s+/).find((c) => CURSOR_CLASS.test(c)) ?? ''}`};
    }
  }
  return {marked: marked.length, painted, ...(unseen === undefined ? {} : {unseen})};
}
