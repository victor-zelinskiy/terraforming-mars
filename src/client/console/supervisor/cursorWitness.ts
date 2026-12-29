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
 *               the scroller it stands in, or under ANOTHER workspace's surface (2026-12-29: the patent sale's cards stood whole under the panel of
 *               the standard projects that had asked for them — the bar said «Sell», the cursor had its box, and the screen was empty).
 * Said ONCE per screen, after `CURSOR_LOST_LOOKS` looks in a row. It names and cures nothing.
 *
 * A LAW of the screen since 2026-12-26 (`[invariant] cursor-lost:…`), measured as a shadow first: over 9 156 looks at rest of a
 * whole E2E it spoke twice, and both times of a panel still FADING IN on a page whose frames took seconds; as a law it spoke once, of a
 * page of the hand's album still SLIDING IN on another such page. What is being moved, by itself or with its place, is no loss yet: it
 * has the looks of the longest motion before it is called stuck (`CURSOR_MOVING_LOOKS`). So has a cursor on a place whose card is ON LOAN
 * (`data-on-loan`: composed, on its way home): the place is empty by the hand's own word, and the card in the air is what the player
 * follows (the monkey, 2026-12-27, #549: a flight home on a page of one frame a second, three walks of 98).
 *
 * The rule is pure (`observeCursor`); `readCursors` reads one surface's DOM, `supervisorController` asks once a second.
 */

import {gsap} from 'gsap';
import {pageIsLaidOut} from '@/client/console/story/storyBook';

/** Looks in a row (one a second) before a lost cursor is said: an arrival gate, a list that re-deals are shorter. */
export const CURSOR_LOST_LOOKS = 3;
/** …and of one whose element is being MOVED (a tween, an animation, a transition on what hides it): longer than any of ours takes. */
export const CURSOR_MOVING_LOOKS = 12;

/** Why a carrier cannot be seen, and the element that hides it. */
export type CursorHidden = {why: 'no-box' | 'faded' | 'off-screen' | 'clipped' | 'covered', by: string, moving?: true};

/** What one surface's DOM shows of its cursor. */
export type CursorReading = {
  /** Elements that carry the cursor's class. */
  marked: number,
  /** …of them, the ones the player can see. */
  painted: number,
  /** The surface has put its own mark by (hidden it on the element itself): a stage of its own stands in the cursor's place. */
  putBy?: true,
  /** Why the first unseen one is not, which it is, and what hides it. */
  unseen?: {why: CursorHidden['why'], what: string, by?: string, moving?: true},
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
  if (lost < (look.unseen?.moving === true ? CURSOR_MOVING_LOOKS : CURSOR_LOST_LOOKS)) {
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

/** Is somebody moving this element right now: a tween of the page's clock, an animation or a transition of the browser's, one Vue has begun? */
function beingMoved(el: Element): boolean {
  return gsap.getTweensOf(el).some((tween) => tween.progress() < 1) || /-(?:enter|leave)-(?:from|active|to)(?=\s|$)/.test(el.getAttribute('class') ?? '') ||
    (el.getAnimations?.() ?? []).some((animation) => animation.playState === 'running');
}

/** …or anything it stands in: a strip that slides carries its slots, a panel that opens carries its rows — or its card is on loan. */
function movedWithItsPlace(el: Element): {moving?: true} {
  if (el.closest('[data-on-loan]') !== null) {
    return {moving: true};
  }
  for (let n: Element | null = el; n !== null; n = n.parentElement) {
    if (beingMoved(n)) {
      return {moving: true};
    }
  }
  return {};
}

const nameOf = (el: Element): string => `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').trim().split(/\s+/)[0]}`;

/**
 * What hides the carrier — and WHO, so the line can be read without the page: the first browser pass of this shadow (E2E 51850346525,
 * 2026-12-26) spoke on hundreds of screens the specs were driving, and «clipped» alone did not say by what.
 *
 * An ancestor clips what it CONTAINS, not what merely stands under it in the tree: the page's own body (its overflow is the
 * viewport's), a box that is not there (`display: contents`), and the static ancestors an absolute or fixed element has left clip nothing.
 */
function hiddenBy(el: Element, box: DOMRect, surfaces: string): CursorHidden | undefined {
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) {
    return {why: 'off-screen', by: `${Math.round(x)},${Math.round(y)}`, ...movedWithItsPlace(el)};
  }
  let opacity = 1;
  /** The position of the box whose containing block is being looked for: only that block and what is above it clip. */
  let left = 'static';
  for (let n: Element | null = el; n !== null; n = n.parentElement) {
    const style = getComputedStyle(n);
    if (style.visibility === 'hidden' || (opacity *= Number(style.opacity)) < SEEN_OPACITY) {
      return {why: 'faded', by: `${nameOf(n)} ${style.visibility === 'hidden' ? 'hidden' : opacity.toFixed(2)}`, ...movedWithItsPlace(el)};
    }
    const holds = [style.transform, style.filter, style.perspective].some((value) => (value ?? '') !== '' && value !== 'none') ||
      (left === 'absolute' && style.position !== 'static') || left === 'static';
    if (n !== el && holds) {
      left = 'static';
      if (style.overflow !== '' && style.overflow !== 'visible' && style.display !== 'contents' && n !== document.body && n !== document.documentElement) {
        const view = n.getBoundingClientRect();
        if (x < view.left || x > view.right || y < view.top || y > view.bottom) {
          return {why: 'clipped', by: `${nameOf(n)} ${Math.round(view.left)},${Math.round(view.top)}–${Math.round(view.right)},${Math.round(view.bottom)} over ${Math.round(x)},${Math.round(y)}`, ...movedWithItsPlace(el)};
        }
      }
    }
    if (left === 'static' && (style.position === 'absolute' || style.position === 'fixed')) {
      left = style.position;
    }
  }
  const over = surfaces === '' ? undefined : coveredBy(el, x, y, surfaces);
  return over === undefined ? undefined : {why: 'covered', by: nameOf(over), ...movedWithItsPlace(el)};
}

/** The workspace's surface that lies over this point of the element. (One the pointer cannot reach at all says nothing of what lies over it.) */
function coveredBy(el: Element, x: number, y: number, surfaces: string): Element | undefined {
  const stack = typeof document.elementsFromPoint === 'function' ? document.elementsFromPoint(x, y) : [];
  const own = stack.findIndex((hit) => el.contains(hit));
  return stack.slice(0, Math.max(0, own)).map((hit) => hit.closest(surfaces)).find((root): root is Element => root !== null && !root.contains(el));
}

/** Read one surface (`surfaces` — the roots of every workspace: one that lies over the cursor hides it). A page with no layout (its harness says so, or the root has no box) shows every cursor it carries: only `gone` can be told there. */
export function readCursors(root: Element, surfaces = ''): CursorReading {
  // (A mark the surface has HIDDEN ITSELF — a tile whose twin stands as the hero, a row whose pick is open in its place — is put by, not lost.)
  const marks = [...root.querySelectorAll(CURSOR_MARKS)].filter((el) => CURSOR_CLASS.test(el.getAttribute('class') ?? ''));
  const marked = marks.filter((el) => getComputedStyle(el).visibility !== 'hidden');
  // (…and a chart that is not measured yet draws nothing, its cursor with it — and says so itself. A bottle never measures one: game 315103.)
  const putBy = marks.length > marked.length || root.querySelector('[data-cursor-unmeasured]') !== null ? {putBy: true as const} : {};
  if (!pageIsLaidOut() || root.getBoundingClientRect().width === 0) {
    return {marked: marked.length, painted: marked.length, ...putBy};
  }
  let painted = 0;
  let unseen: CursorReading['unseen'];
  for (const el of marked) {
    const box = el.getBoundingClientRect();
    const hidden: CursorHidden | undefined = box.width === 0 || box.height === 0 ? {why: 'no-box', by: ''} : hiddenBy(el, box, surfaces);
    if (hidden === undefined) {
      painted++;
    } else {
      unseen ??= {...hidden, what: `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').split(/\s+/).find((c) => CURSOR_CLASS.test(c)) ?? ''}`};
    }
  }
  return {marked: marked.length, painted, ...putBy, ...(unseen === undefined ? {} : {unseen})};
}
