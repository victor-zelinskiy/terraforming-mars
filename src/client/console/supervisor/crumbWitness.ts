/*
 * @console-shared LIVE — console native stands on this file.
 *
 * ONE FLOW HAS ONE LINE, AND IT ONLY GAINS A TAIL (FREEZE ZERO, stage 9 — CLAUDE.md § A WORKSPACE IS ONE FLOW, law 2). The crumb is what
 * proves to the player that a stage is a level deeper and not another screen. The stack knows what the line should say; nobody
 * looked at what is PAINTED.
 *
 * Judged on one flow — its outermost frame, or the frame standing OVER a host (a pick over its composer draws a line of its own, and
 * the host's waits underneath) — and on the surface of that frame alone, at rest, against that flow's own past — never against a table of what a host names:
 *  · `gone`    — the flow had a line, and now none is painted;
 *  · `double`  — two lines are painted: a surface inside the flow titles itself;
 *  · `root`    — the workspace's own name changed under a flow that never left;
 *  · `subject` — past the commit, the object the line carried is no longer named on it (a finished flow folding home is not past it).
 * Said ONCE per flow and kind, after `CRUMB_LOOKS` looks in a row. It names and cures nothing.
 *
 * THE FINALE IS A CEREMONY, NOT A FLOW: one centred title that changes in its place («Final scoring» → «Game results» → «Game overview»). While
 * it is the screen's line there is nothing to hold it to, and a workspace that closes onto it (the tender's sheet) has left, not lost its own.
 *
 * A SHADOW for now (`shadowBook.ts`): the pilots' walks count how often it speaks of a healthy screen before it may call a defect.
 *
 * The rule is pure (`observeCrumb`); `readCrumb` reads the page, `supervisorController` asks once a second.
 */

/** Looks in a row (one a second) before a broken line is said: a crossfade and a surface's leave are shorter. */
export const CRUMB_LOOKS = 3;

/** What is painted. `lines` — headers the player sees; the words — the first one's. */
export type CrumbReading = {lines: number, root: string, subject: string, stage: string, /** No workspace's line: a ceremony's own title stands. */ ceremony?: true};

export type CrumbLook = CrumbReading & {
  /** The flow: its outermost frame's own identity — another one is another book. */
  flow: string,
  /** …and the class words: `<root kind>><top kind>:<phase>`. */
  cls: string,
  /** The top frame is past the commit boundary. */
  committed: boolean,
  /** Nothing plays, nothing is in flight, nothing else owns the pad. */
  rest: boolean,
};

export type CrumbFault = 'gone' | 'double' | 'root' | 'subject';
export type CrumbSpell = {
  readonly flow: string, readonly root: string, readonly subject: string,
  readonly fault: CrumbFault | undefined, readonly looks: number, readonly said: ReadonlyArray<CrumbFault>,
};

export function initialCrumbSpell(): CrumbSpell {
  return {flow: '', root: '', subject: '', fault: undefined, looks: 0, said: []};
}

function faultOf(spell: CrumbSpell, look: CrumbLook): CrumbFault | undefined {
  if (look.lines === 0) {
    return spell.root === '' ? undefined : 'gone';
  }
  if (look.lines > 1) {
    return 'double';
  }
  if (spell.root !== '' && look.root !== spell.root) {
    return 'root';
  }
  return look.committed && spell.subject !== '' && look.subject === '' ? 'subject' : undefined;
}

/** One look: the next book, and the word when the line is broken. */
export function observeCrumb(spell: CrumbSpell, look: CrumbLook): {state: CrumbSpell, say?: {kind: CrumbFault, cls: string, what: string}} {
  const on = look.flow === spell.flow && look.ceremony !== true ? spell : {...initialCrumbSpell(), flow: look.flow};
  if (!look.rest) {
    return {state: {...on, fault: undefined, looks: 0}};
  }
  const fault = faultOf(on, look);
  if (fault === undefined) {
    // (The object is remembered from the line itself, and let go with the way back to browse.)
    return {state: {...on, root: look.root, subject: look.committed && look.subject === '' ? on.subject : look.subject, fault, looks: 0}};
  }
  const looks = on.fault === fault ? on.looks + 1 : 1;
  if (looks < CRUMB_LOOKS || on.said.includes(fault)) {
    return {state: {...on, fault, looks}};
  }
  return {
    state: {...on, fault, looks, said: [...on.said, fault]},
    say: {kind: fault, cls: look.cls, what: `it read «${[on.root, on.subject].filter((word) => word !== '').join(' › ')}», and reads ` +
      (look.lines === 0 ? 'nothing' : `«${[look.root, look.subject, look.stage].filter((word) => word !== '').join(' › ')}»${look.lines > 1 ? ` in ${look.lines} lines` : ''}`)},
  };
}

const HEAD = '.con-wshead';
/** The finale's title, on its stage and in its overview (`ConsoleEndgameWorkspace` · `ConsoleEndgameOverview`). */
const CEREMONY = '.con-eg__kicker, .con-egov__kicker';
const SEEN_OPACITY = 0.5;

/** Painted by the page's own word: a page with no layout (its body has no box) shows every surface it carries. */
export function painted(el: Element, laidOut = document.body.getBoundingClientRect().width > 0): boolean {
  if (laidOut) {
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) {
      return false;
    }
  }
  let opacity = 1;
  for (let n: Element | null = el; n !== null; n = n.parentElement) {
    const style = getComputedStyle(n);
    if (style.display === 'none' || style.visibility === 'hidden' || (style.opacity !== '' && (opacity *= Number(style.opacity)) < SEEN_OPACITY)) {
      return false;
    }
  }
  return true;
}

/** The word of a segment; while two of them crossfade, the entering one (the last in the cell). */
function word(head: Element, segment: string): string {
  return [...head.querySelectorAll(`.con-wshead__${segment}`)].at(-1)?.textContent?.trim() ?? '';
}

/** The line of one surface (its hosted steps are teleported into it). */
export function readCrumb(surface: Element): CrumbReading {
  const laidOut = document.body.getBoundingClientRect().width > 0;
  const heads = [...surface.querySelectorAll(HEAD)].filter((head) => painted(head, laidOut));
  const first = heads[0];
  if (first === undefined && [...surface.querySelectorAll(CEREMONY)].some((title) => painted(title, laidOut))) {
    return {lines: 0, root: '', subject: '', stage: '', ceremony: true};
  }
  return first === undefined ? {lines: 0, root: '', subject: '', stage: ''} :
    {lines: heads.length, root: word(first, 'root'), subject: word(first, 'subject'), stage: word(first, 'step')};
}
