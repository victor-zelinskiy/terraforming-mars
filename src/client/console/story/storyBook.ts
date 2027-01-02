/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE STORY BOOK — every presentation the product PROMISES is a story of ONE book, opened where the promise is made
 * and ended EXACTLY ONCE (FREEZE ZERO, stage 8 — docs/claude/console/freeze-zero/PLAN.md § 8, «THE STORY IS TOLD»).
 *
 * ── WHY ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
 * A motion that did not play, a token that did not land, a result shown by a tick instead of its flight: each was
 * known to the module that degraded and to nobody else. It said so under its own tag — a NOTE, never a class, never a
 * tier, never an event — or behind a build flag, compiled out of every build that is measured; a net that ended the
 * wait under it named the WAIT, never the story, never what the player was shown instead. The opening's bonus gain is
 * the field's own case (issue #161 — CI's browser games 317 · 602 · 682): the promise was a private flag, a private
 * six-second guarantee and a scene-local poll, and of its six ends two ticked the rail with no line at all.
 *
 * ── THE FORM ─────────────────────────────────────────────────────────────────────────────────────────────────────────
 *  ▸ A CLASS IS DECLARED AT MODULE SCOPE, BESIDE ITS TELLER — `const GAIN = declareStory('token:start-bonus', {…})` —
 *    the form of `sessionState` / `frameOwnedRecord`, never a row of a table in somebody else's file (REVIEW · L15).
 *    The id is a literal a finding greps (diagnostics law 24).
 *
 *  ▸ A STORY IS A `story` SCOPE OF THE FLOW KERNEL (`story:<id>#n`), opened under the flow it serves. A scope ends
 *    once, so a story does: `told` (only with a value a witness minted — `storyWitness.ts`) · `cut` by the player ·
 *    by `design` · UNTOLD with its reason and what was shown instead · `blind` (a measured story on a page with no
 *    layout). A SECOND end is a broken invariant, named — never a second line, never a second count.
 *
 *  ▸ THE STORY OWNS ITS PRESENTED LIE — `story.holds(release, shown)`: the release runs at ANY end, exactly once (in
 *    the scope's cleanup — AFTER the verdict of that end is said, so the record keeps what stood), and `shown` is what
 *    the player sees when the story is not told. «Ticked with no token» stops being something a module must remember
 *    to report.
 *
 *  ▸ THE DOOR — `CLASS.untold(reason, shown, what)`: a promise that cannot even begin, opened and ended in one call.
 *    Its return is what a module's own `degraded` flag is set FROM, so the flag and the line cannot disagree.
 *
 *  ▸ THE TALLY — told, cut and by design print nothing (a healthy game says no `[story]` line), so they are COUNTED:
 *    per class, opened · told by witness · cut · design · untold by `<reason>@<page>` · blind, and what stands open
 *    now. `opened = told + cut + design + blind + untold + open` at every instant (`stories.ts` `unbalanced`). The
 *    harness reads it off the page (`window.__conStories()`), the bottle in-process (`storyBookSnapshot()`).
 *
 * ── THE BOOK IS NOT A NET ────────────────────────────────────────────────────────────────────────────────────────────
 * It never releases, re-drives or degrades anything, and nothing of the product READS its state: a predicate reads its
 * own reactive state, a flag is assigned from the door's return, a teller keeps its own record of its story (it hears
 * that story's end — `story.scope.onEnd` — and never asks the book how it stands), and a NET's entry is idempotent
 * (`untoldBy` on a story already over gives no tail and says nothing), so a net never asks either. Its one bound only
 * NAMES — a story that stood a minute of PAINTED time is said once (`[story] never ended …`) and stays open; what lets
 * a story's lie go is the module's own named safety (`story.guarantee`), the presentation ledger's due, or its owner's
 * end. A deferred story is a client of the ledger that exists (`presentationLedger.ts` — ready · redrive · waitsOn ·
 * due).
 *
 * ── A PAGE THAT DID NOT PAINT, A STAGE THE PLAYER KEPT COVERED ───────────────────────────────────────────────────────
 * THE PLAYER WHO LEFT FOR A SCREEN OF THEIR OWN HAS SKIPPED WHAT WAS TO PLAY UNDER IT (the owner, 2026-12-26): the number is true when they
 * come back, and nothing is replayed. With the proof below a teller's «not told» is their cut (`cut look`), in silence; a NET that fired
 * under that screen still says its own line, planned.
 * An untold story is a DEFECT in every build. It is `planned` only by a proof the book reads itself over the story's
 * own window and writes into the line: the frame witness says the page did not give the motion its time
 * (`kernel/frameWitness.ts`), or the story's stage answers that the PLAYER's own screen stood over it at every look of
 * its OWED life and at the end, with no motion committed in between (diagnostics law 23 — `untold()` takes no
 * «planned» argument).
 * THE OWED LIFE IS THE OWNER's TIME — the presentation ledger's own measure (`owedAgeOf`): from the promise to the end,
 * LESS the spells the story WAITED ON SOMEBODY ELSE (its stage's `turn()` — a presentation of the same press going
 * first, the player reading the press's own verdict). Such a look proves nothing either way: the story's turn had not
 * come, so no screen of the player's kept it untold there. Every other look must find the player's own screen over the
 * stage — one look with the stage OPEN (its turn come, nothing of the player's over it) and the proof is gone for good,
 * and the defect's line NAMES that look (when, and the teller's words for it). (The box's night pass, game 5122, raised
 * it: «Фора» promised on the board while its own press's ocean still played, the player's hand over the opening at the
 * end — read from the promise, no proof could hold for a screen the player opened after a wait; and the line, naming
 * only the end's cover, could not say whether the gain had waited to the end or had its turn and not taken it.)
 * A measured class on a page whose harness declared «no layout» (`setStoryWorld` — the bottle) books its layout
 * reasons `blind` — and its TOLD ends too (a landing on a made-up rect is no landing): a number the report prints, never
 * a zero and never a line. A net's `ceiling` / `safety` is a layout reason only over a wait for a MEASURED end; a net
 * whose wait stood on the game's own state says `logical`, and is judged in every world (J1 § 3.5).
 */
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {seatAnsweredElsewhereSince} from '@/client/console/transport/seatElsewhere';
import {flowClock} from '@/client/console/kernel/flowClock';
import {describeEnd, FlowScope, ScopeEnd} from '@/client/console/kernel/flowScope';
import {flowAnomaly} from '@/client/console/kernel/flowTrace';
import {FrameWatch, pageStarvedNow, watchFrames} from '@/client/console/kernel/frameWitness';
import {consoleSessionLive, consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {isTold, ownersWord, StoryVerdict, Told, Untold} from '@/client/console/story/storyWitness';
import {captureDiagEvidence, withDiagEvidence} from '@/client/diagnostics/diagnosticsCapture';
import {invariantBroken} from '@/client/diagnostics/invariant';
import {
  DesignMode, emptyStoryCount, isStoryId, LAYOUT_REASONS, PlayerCut, storyCutUnlandedLine, StoryId, StoryInstead, storyLine,
  storyNeverEndedLine, StoryCount, StoryPage, storyTail, StoryTally, unbalanced, untoldColumn, UntoldReason, WitnessKind,
} from '@/common/diagnostics/stories';

/** The book's bound on a story's whole life (owed + telling), in PAINTED time: past it the story is NAMED — nothing more. */
export const STORY_BOUND_MS = 60_000;
/** A bound that came due on a page that had not painted its span is asked again no sooner than this. */
const STORY_BOUND_REARM_MIN_MS = 250;
const STORY_BOUND = 'its teller says how it ended (the book only names)';
/**
 * The row of a story whose cover proof stood at its promise — its stage the player's own screen's, or its turn not come
 * yet: the book looks at it over the owed life.
 */
export const STORY_COVER_LOOK = 'its stage is the player\'s own screen\'s, or its turn has not come (the proof a planned end needs)';
/** …at every look, this far apart (the presentation ledger's own heartbeat): a cover is a proof only read over the wait. */
const STORY_COVER_LOOK_MS = 250;
/** …and once that proof is over, the look that only COUNTS: how much of its life a story was owed in (`owedMs`). */
export const STORY_OWED_LOOK = 'whose time this is: the story\'s, or its stage\'s (the bound counts only what was owed)';
const STORY_OWED_LOOK_MS = 1_000;

export type StoryTraits = {
  /** What it promises the player, in words — the line quotes it when the story's host is gone. */
  readonly says: string,
  /** What makes it «told». `edge` — its owner's word alone: a row of the worklist. */
  readonly witness: WitnessKind,
  /** It needs layout to be told (rects, an animation clock): on a page with none its layout reasons are `blind`. */
  readonly measured: boolean,
  /** Its beats, in order, where it has them (COMMIT → RELEASE → UNFOLD → REVEAL) — what a `sequence` witness reads. */
  readonly beats?: ReadonlyArray<string>,
};

/**
 * WHAT A STAGE SAYS OF A LOOK THE PLAYER's SCREEN DOES NOT COVER: `waits` — the story's turn has NOT COME, it waits on
 * somebody else's time (named); `open` — its turn had come, or the time is its owner's own, and nothing of the player's
 * stood over it (named: WHY it was not told there — the words a defect's line carries).
 */
export type StageTurn = {readonly waits: string} | {readonly open: string};

/**
 * THE STAGE A STORY IS TOLD ON, where the PLAYER's own screen can stand over it. `coveredByPlayer()` names that screen
 * (`undefined` — the stage is open, or what covers it is the game's own). `turn()` — the teller's own word for a look
 * the player's screen does not cover (`StageTurn`); a stage that has none reads every such look `open`, unnamed. The
 * book asks both at the promise, at every look while the story is owed (`STORY_COVER_LOOK`) and at the end: a `planned`
 * verdict is a proof over the story's OWED life — the looks of a wait are not of it — never a declaration (diagnostics
 * law 23). Pure reads — called on the kernel's tick.
 * ONE TELLER, ONE LOOK, TWO READERS: a teller that also owes its story to the presentation ledger answers `turn()` and
 * the ledger's `waitsOn` from the SAME look of its own (`startBonusGain.lookOf`) — the book cannot read the ledger (the
 * ledger ends its stories through the book), so the words are the teller's, given to each.
 */
export type StoryStage = {coveredByPlayer(): string | undefined, turn?(): StageTurn | undefined};

export type StoryOpen = {
  /** Whose flow it belongs to — REVIEW § 1's order: the run it serves → the frame's scope → the session (the default, asked at the call). */
  owner?: FlowScope,
  /** How many units it promises (the tokens of a wave, the cards of a batch). Default 1. */
  units?: number,
  /** Two promises under one key are ONE story while it is still owed (its units are added) — never a second one. */
  key?: string,
  /** The book's bound, in painted time. Default `STORY_BOUND_MS`. */
  boundMs?: number,
  stage?: StoryStage,
};

export type StoryEnd =
  | {readonly is: 'told', readonly by: WitnessKind, readonly late?: true}
  | {readonly is: 'cut', readonly by: PlayerCut}
  | {readonly is: 'design', readonly mode: DesignMode}
  /** `net` — the net that ended it (its line carries the tail). `planned` — the book's proof, on a page that is not a defect's. */
  | {readonly is: 'untold', readonly reason: UntoldReason, readonly shown: StoryInstead, readonly net?: string, readonly page: StoryPage, readonly planned?: string}
  /** A measured story, a layout reason (or a told end — a landing on a made-up rect), a page with no layout: not judged. */
  | {readonly is: 'blind', readonly reason: UntoldReason | 'told'};

/**
 * WHAT A NET's WAIT STOOD ON — the one thing a net says beside its name when it ends a story: `measured` — a rect, a
 * painted pose, an animation's end (on a page with no layout that wait can only run out: the end is booked `blind`);
 * `logical` — the game's own state (a screen not standing, a scene never back): judged in every world.
 */
export type StoryWaitedOn = 'measured' | 'logical' | 'document';

export interface Story {
  readonly id: StoryId;
  /** The kernel scope it IS (`story:<id>#n`) — its timers and its safeties are opened in it. */
  readonly scope: FlowScope<'story'>;
  /** How it ended (`undefined` while it stands). Plain read — nothing of the product derives from it. */
  readonly ended: StoryEnd | undefined;
  /** The declared beats it reached, in order. */
  readonly beats: ReadonlyArray<string>;
  /**
   * THE PRESENTED LIE IT KEEPS: `release` runs at ANY end, exactly once; `shown` is what the player sees if the story
   * is not told (the first one declared stands). On a story that has ended the release runs at once.
   */
  holds(release: () => void, shown: StoryInstead): void;
  /** The first motion is committed: its window for the page's verdict starts HERE, and a re-promise is a new story from now. */
  telling(): void;
  /** A declared beat was reached (it is telling from the first one). */
  advance(beat: string): void;
  /** ONE unit ended. The LAST unit ends the story: told only if every unit was. */
  unit(end: StoryVerdict): void;
  /** The whole story, told — every unit not yet ended with it. A unit that was already untold keeps its word. */
  told(witness: Told): StoryEnd;
  /**
   * THE PLAYER CUT IT. `landed` is read one painted frame later, by the story's owner: `false` — the player ended the
   * story and still saw its lie — is `[story] cut unlanded …`, a defect. An owner that left with the cut judges nothing.
   */
  cut(by: PlayerCut, landed?: () => boolean): StoryEnd;
  /** No story is owed after all (a setting of the player's, read after the promise was made). */
  design(mode: DesignMode): StoryEnd;
  /** NOT TOLD — prints the ONE line. `planned` is the book's alone to say. */
  untold(reason: UntoldReason, shown: StoryInstead, what?: string): StoryEnd;
  /**
   * FOR A NET that ended what the story waited on: ends it, prints NOTHING, returns the tail for the net's own line —
   * `''` when the story was booked `blind`, or had already ended. IDEMPOTENT: a net does not own the story it cuts (its
   * teller may have ended it a moment before), so a story already over is no breach — the net's line is its own. `on`
   * — what the net's wait stood on (default `measured`).
   */
  untoldBy(reason: 'ceiling' | 'safety', shown: StoryInstead, net: string, on?: StoryWaitedOn): string;
  /**
   * A SAFETY OF THE STORY's OWN (the kernel's `guarantee`, on the story's scope). By its TIMER it is NAMED: the release
   * runs, then the story ends `untold safety` — or told `late`, when `shown` is a verdict that says the catch-up
   * finished the motion on its painted end. By the story's own end it releases in silence (REVIEW · L3). Returns the
   * disarm.
   */
  guarantee(ms: number, what: string, release: () => void, shown: StoryInstead | (() => Told | undefined)): () => void;
}

export interface StoryClass {
  readonly id: StoryId;
  readonly traits: StoryTraits;
  /** PROMISE: the story stands from here to its one end. */
  open(spec?: StoryOpen): Story;
  /** THE WRAPPED FORM — an engine's body returns how the story ended: an early `return` that says nothing does not compile. */
  tell<E extends StoryEnd>(spec: StoryOpen, body: (story: Story) => E | Promise<E>): Promise<E>;
  /**
   * THE DOOR: a promise that cannot even begin — opened and ended in one call, counted, said in the one line. Returns
   * the reason: what a module's own `degraded` is set FROM. (`units` ride the line's words; the tally counts stories.)
   */
  untold(reason: UntoldReason, shown: StoryInstead, what: string, opts?: {units?: number, stage?: StoryStage}): UntoldReason;
  /** …and the same for a net that prints its own line: counted, and the tail returned (`''` when booked `blind`). */
  tail(reason: 'ceiling' | 'safety', shown: StoryInstead, opts?: {units?: number, on?: StoryWaitedOn}): string;
  /** NO STORY IS OWED: the player's own setting — called inside the branch that reads that setting. */
  design(mode: DesignMode, units?: number): void;
}

/** What the page is, as its harness declared it: `layout: false` — no rect, no paint, no animation clock (the bottle). */
export type StoryWorld = {layout: boolean};

export type StoryBookSnapshot = {
  /** Per class, since the game session began (the page's own before any). */
  tally: StoryTally,
  /** Story id → how many stand open now. */
  open: Record<string, number>,
  world: StoryWorld,
  /**
   * Story id → how many of the ones standing the book has already NAMED (`[story] never ended` — its bound, on its own
   * painted clock, spoke). Present only when one has: a harness that waits for a story waits until it ENDS or its book
   * NAMES it — the book's own word, never a wall clock of the harness's.
   */
  named?: Record<string, number>,
  /**
   * Story id → how many of the ones standing WAIT FOR THE PLAYER: their stage has stood under the player's own screen for the
   * whole of their owed life, and stands under it now (the sitting whose plate nobody has opened). Present only when one
   * does. Nobody owes them at this moment — a harness neither waits for one nor calls it «left open».
   */
  aside?: Record<string, number>,
};

// ── the book's state ────────────────────────────────────────────────────────────────────────────────────────────────

/** A constant of the document, set by its harness (a seam like the kernel's clock) — never a game's. */
let world: StoryWorld = {layout: true};
/** The session's ordered pass is running: a story whose host is taken down inside it ended with the game screen. */
let leaving = false;
/**
 * THE TALLY OUTLIVES ITS SESSION, BY DESIGN (it is the page's — declared PAGE-LIFETIME in `moduleStateGuard.spec`): a
 * session that LEFT keeps its last tally readable — its stories ended `cut left` are in it, and a harness reads the
 * page after the game screen went — until the NEXT game session stands. Zeroed at the leave, the leave's own ends would
 * be counted nowhere; so the teardown never resets it, it only counts into it.
 */
let tally: StoryTally = {};
/** The id of the game session the tally belongs to (an id — never the scope itself: a session that ended is no root to hold). */
let tallyOf = '';
/**
 * THE FIELD's COUNT — what the page counted and has not yet said to the session's ledger (stage 8, slice 2: the minute's
 * pulse takes it — `takeFieldStories` → `protocol.ts` `pulse.stories` → `sessionLedger.ts` → `diag trend`). The
 * page's, never a session's: the session's leave only counts ITS ends into it, the take alone empties it — a promise and
 * its end counted on two sides of a session's roll are both said; the roll's carried promises are not said twice.
 */
let unsent: StoryTally = {};
/** Every story that stands. */
const standing = new Set<StoryRecord>();
/** `<id>|<key>` → the story a re-promise under that key joins while it is owed. */
const keyed = new Map<string, StoryRecord>();

/**
 * THE TALLY OF THE SESSION THAT STANDS — rolled over at the first PROMISE counted or the first READ in a new game
 * session (the stories that stand across it are carried as opened, so conservation holds across the roll). An END never
 * rolls it: an end is counted into the row its promise was counted in (`countEnd`) — so the session's leave, which only
 * ends stories, never touches the tally's lifetime.
 */
function ledger(): StoryTally {
  if (consoleSessionLive()) {
    const session = consoleSessionScope().id;
    if (tallyOf !== session) {
      tallyOf = session;
      tally = {};
      for (const story of standing) {
        (tally[story.id] ??= emptyStoryCount()).opened++;
      }
    }
  }
  return tally;
}

/** A PROMISE is counted (a story opened, a door, a design): into the session that stands. */
function countOpened(id: StoryId): void {
  const book = ledger();
  (book[id] ??= emptyStoryCount()).opened++;
  (unsent[id] ??= emptyStoryCount()).opened++;
}

/**
 * AN END is counted into the row its promise was counted in: the promise was counted in this tally, or the tally was
 * rolled with the story standing and carried it as opened — a row with no promise in it cannot be reached.
 */
function countEnd(id: StoryId, end: StoryEnd): void {
  const row = tally[id];
  if (row === undefined) {
    invariantBroken('story-book:end-with-no-promise', `${id} — ${describeStoryEnd(end)} — no promise of the story stands in the tally it ended in`);
    return;
  }
  countEndInto(row, end);
  // (The field's row may have been taken by a pulse since the promise: the end is said on its own.)
  countEndInto(unsent[id] ??= emptyStoryCount(), end);
}

function countEndInto(row: StoryCount, end: StoryEnd): void {
  switch (end.is) {
  case 'told':
    row.told[end.by] = (row.told[end.by] ?? 0) + 1;
    if (end.late === true) {
      row.late++;
    }
    break;
  case 'cut':
    row.cut++;
    break;
  case 'design':
    row.design++;
    break;
  case 'blind':
    row.blind++;
    break;
  case 'untold': {
    const column = untoldColumn(end.reason, end.page);
    row.untold[column] = (row.untold[column] ?? 0) + 1;
    break;
  }
  }
}

function openNow(): Record<string, number> {
  const open: Record<string, number> = {};
  for (const story of standing) {
    open[story.id] = (open[story.id] ?? 0) + 1;
  }
  return open;
}

/** …and of those, the ones the book's bound has already NAMED. */
function namedNow(): Record<string, number> {
  const named: Record<string, number> = {};
  for (const story of standing) {
    if (story.named) {
      named[story.id] = (named[story.id] ?? 0) + 1;
    }
  }
  return named;
}

/** …and the ones the player's own screen has kept from their stage all along. */
function asideNow(): Record<string, number> {
  const aside: Record<string, number> = {};
  for (const story of standing) {
    if (story.waitsForPlayer()) {
      aside[story.id] = (aside[story.id] ?? 0) + 1;
    }
  }
  return aside;
}

function forget(story: StoryRecord): void {
  standing.delete(story);
  if (story.key !== undefined && keyed.get(story.key) === story) {
    keyed.delete(story.key);
  }
}

// ── the page's verdict ──────────────────────────────────────────────────────────────────────────────────────────────

type PageVerdict = {page: StoryPage, planned?: string};
/**
 * THE SEAT WAS ANSWERED FROM ANOTHER DEVICE since the promise (`transport/seatElsewhere.ts`): the view that came carries those moves beside this
 * page's own, and no promise of one press can be held to it. Whoever made them saw them where they made them.
 */
/**
 * WHAT ANOTHER DEVICE OF THE SEAT DOES TO A STORY: its answers bring rows this page did not promise (`mismatch`), and they walk the game out of the stage the
 * story waits on (`host-gone` — a sitting closed over there took the ruling's rating with it here: the pilot's game 315119).
 */
const GONE_ON_ELSEWHERE: ReadonlySet<UntoldReason> = new Set<UntoldReason>(['mismatch', 'host-gone']);
const ELSEWHERE: PageVerdict = Object.freeze({page: 'cover', planned: 'the seat was answered from another device meanwhile'});
/** A promise made and ended in one call is judged in the beats of the view it is about. */
const DOOR_ELSEWHERE_MS = 15_000;
/** Their own screen stood over the story's stage for the whole of its owed life: they chose not to watch. */
const SKIPPED_BY_PLAYER: StoryEnd = Object.freeze({is: 'cut', by: 'look'});

/**
 * A measured class, a reason a page with no layout produces by itself, a world declared so: not judged. (A net's
 * `ceiling` / `safety` over the game's OWN state — `logical` — is no such reason: that wait never asked for a rect. Nor is a place that is NOT IN THE
 * DOCUMENT at all — `document`: no rect was asked for, and a page with no layout knows it as well as a browser, #515.)
 */
function blindHere(traits: StoryTraits, reason: UntoldReason, on: StoryWaitedOn = 'measured'): boolean {
  return !world.layout && traits.measured && LAYOUT_REASONS.has(reason) && on !== 'document' && !(on === 'logical' && (reason === 'ceiling' || reason === 'safety'));
}

/** …and a TOLD end of a measured class there: a landing on a made-up rect is no landing — never counted as told. */
function toldBlindHere(traits: StoryTraits): boolean {
  return !world.layout && traits.measured;
}

/** The stage's own answer — a proof that throws proves nothing. */
function coverOf(scope: string, stage: StoryStage | undefined): string | undefined {
  if (stage === undefined) {
    return undefined;
  }
  try {
    const cover = stage.coveredByPlayer();
    return cover === '' ? undefined : cover;
  } catch (error) {
    flowAnomaly(flowClock().now(), scope, 'the story\'s stage threw while it was asked who covers it — read as «open»', error);
    return undefined;
  }
}

/**
 * ONE LOOK at the stage, for the cover proof: the player's own screen over it · its turn not come (a wait) · open — and
 * an open look's words, the teller's (`''` — a stage that does not say).
 */
type StageLook = {is: 'covered', by: string} | {is: 'waits', on: string} | {is: 'open', why: string};

function lookAt(scope: string, stage: StoryStage | undefined): StageLook {
  const cover = coverOf(scope, stage);
  if (cover !== undefined) {
    return {is: 'covered', by: cover};
  }
  if (stage?.turn === undefined) {
    return {is: 'open', why: ''};
  }
  try {
    const turn = stage.turn();
    if (turn !== undefined && 'waits' in turn && turn.waits !== '') {
      return {is: 'waits', on: turn.waits};
    }
    return {is: 'open', why: turn !== undefined && 'open' in turn ? turn.open : ''};
  } catch (error) {
    // (A wait that cannot be read is no wait: the look is the owner's — a proof is never kept on a word that threw.)
    flowAnomaly(flowClock().now(), scope, 'the story\'s stage threw while it was asked whose time the story waits on — read as «open»', error);
    return {is: 'open', why: 'its stage threw when asked whose time it waits on'};
  }
}

function describeUnits(units: number, what: string): string {
  return units > 1 ? `${units} units${what === '' ? '' : ` — ${what}`}` : what;
}

function unitsOf(units: number | undefined): number {
  return units === undefined || !(units >= 1) ? 1 : Math.floor(units);
}

/** How a story ended, in a few words — for the trace, the invariant's line, a spec. */
export function describeStoryEnd(end: StoryEnd): string {
  switch (end.is) {
  case 'told': return `told (${end.by}${end.late === true ? ', late' : ''})`;
  case 'cut': return `cut (${end.by})`;
  case 'design': return `by design (${end.mode})`;
  case 'untold': return `untold (${end.reason}, shown ${end.shown}${end.net === undefined ? '' : `, by ${end.net}`})`;
  case 'blind': return `blind (${end.reason})`;
  }
}

/**
 * The story's scope ends the way the story did — the kernel's trace then tells a told story from a lost one, and from
 * one the player ended (its work did not complete: somebody ended it — `cancelled`).
 */
function scopeEndOf(end: StoryEnd): ScopeEnd {
  switch (end.is) {
  case 'told':
  case 'design':
    return {how: 'done'};
  case 'cut':
    return {how: 'cancelled', reason: `cut (${end.by})`};
  case 'blind':
    return {how: 'cancelled', reason: `blind (${end.reason})`};
  case 'untold':
    return end.reason === 'ceiling' || end.reason === 'safety' ?
      {how: 'expired', bound: `${end.net ?? end.reason} — untold, shown ${end.shown}`} :
      {how: 'cancelled', reason: `untold ${end.reason}, shown ${end.shown}`};
  }
}

function rootOf(scope: FlowScope): FlowScope {
  let root = scope;
  while (root.parent !== undefined) {
    root = root.parent;
  }
  return root;
}

// ── a story with a lifetime ─────────────────────────────────────────────────────────────────────────────────────────

class StoryRecord implements Story {
  public ended: StoryEnd | undefined = undefined;
  public units: number;
  public nowTelling = false;
  /** Its bound spoke: the book has said `[story] never ended` of it (it stays open — the book only names). */
  public named = false;
  public readonly beats: Array<string> = [];
  private unitsEnded = 0;
  private unitsTold = 0;
  private unitWitness: WitnessKind | undefined = undefined;
  private unitLate = false;
  private unitUntold: Untold | undefined = undefined;
  /** What the player sees when the story is not told — what `holds()` declared. */
  private held: StoryInstead | undefined = undefined;
  /** THE PRESENTED LIES it keeps, in the order they were declared — let go once, at its end, after its verdict. */
  private readonly lies: Array<() => void> = [];
  private liesLetGo = false;
  /**
   * The frames the page painted since the promise — the book's bound counts them, and an owed story's page is judged
   * over them. A counter on the frame witness's ONE loop (the presentation ledger's owed stories ride it the same way),
   * which the game screen's own paint witness keeps running while a game stands: a story adds no loop of its own.
   */
  private readonly life: FrameWatch;
  /** …and since the first committed motion: the window a TELLING story is judged over. */
  private tellingWatch: FrameWatch | undefined = undefined;
  private readonly stage: StoryStage | undefined;
  /**
   * THE PLAYER's OWN SCREEN over the story's stage, as the book has SEEN it over the OWED life: at the promise and at
   * every look since (`STORY_COVER_LOOK_MS`) it was covered — or the story WAITED on somebody else's time, a look that
   * is not of its owed life. The first look that finds the stage OPEN, or the first committed motion, ends the proof
   * for good. Read once more at the end, where the cover must stand.
   */
  private coverHeld: boolean;
  /** The first wait the proof stepped over (its words, for the line) — `undefined` while no look was a wait. */
  private waitedOn: string | undefined = undefined;
  /**
   * WHERE THE PROOF BROKE — the first look that found the stage OPEN: when, and the teller's words for it. A painted
   * page's line names it, so a red says WHICH look let the story go untold (the box's night pass, game 5122: the line
   * named only the end's cover, and nothing could tell a turn that never came from one that came and was not taken).
   */
  private brokenAt: string | undefined = undefined;
  private readonly promisedAt: number;
  private readonly boundMs: number;
  /** The painted time that was NOT the story's to be told in (`owedMs`), and the painted instant of the last look. */
  private asideMs = 0;
  private lookedMs = 0;

  constructor(
    public readonly cls: StoryClass,
    public readonly scope: FlowScope<'story'>,
    spec: StoryOpen,
    public readonly key: string | undefined,
  ) {
    this.units = unitsOf(spec.units);
    // (A bound of «it never ended» is a CEILING: it scales up with a slower motion setting, never down — invariant 18.)
    this.boundMs = motionCeilingMs(Math.max(0, spec.boundMs ?? STORY_BOUND_MS));
    this.stage = spec.stage;
    this.life = watchFrames();
    this.promisedAt = flowClock().now();
    this.coverHeld = spec.stage !== undefined && this.coverLook();
  }

  get id(): StoryId {
    return this.cls.id;
  }

  /** Called once by the book, when the story is in it. */
  arm(): void {
    this.armBound(this.boundMs);
    if (this.coverHeld) {
      this.scope.every(STORY_COVER_LOOK_MS, STORY_COVER_LOOK, () => {
        if (this.nowTelling || !this.lookAside()) {
          this.coverHeld = false;
          this.countOwed();
          return false;
        }
        return true;
      });
    } else {
      this.countOwed();
    }
    // THE END, IN ITS ORDER: the verdict of a story whose scope ended under it is said FIRST, while its lies still
    // stand (what stood is what the record keeps — diagnostics law 16), and only then is every lie let go, the latest
    // first. (The lies are the book's own list, never cleanups of the scope: a teller's own `scope.defer` is the
    // teller's, and runs before this one.)
    this.scope.defer(() => this.closing());
    // (An owner that was already gone ends the story here, at once — with the book's own word.)
    this.scope.onEnd(() => this.closed());
  }

  holds(release: () => void, shown: StoryInstead): void {
    this.held ??= shown;
    if (this.liesLetGo) {
      // Declared on a story that is over: let go at once — a lie is never parked under a dead story.
      this.release(release);
      return;
    }
    this.lies.push(release);
  }

  telling(): void {
    if (this.ended !== undefined || this.nowTelling) {
      return;
    }
    this.nowTelling = true;
    // (A story that began to tell had its stage: no cover proves anything of it from here.)
    this.coverHeld = false;
    this.tellingWatch = watchFrames();
    this.scope.detail = 'telling';
  }

  advance(beat: string): void {
    if (this.ended !== undefined) {
      return;
    }
    this.telling();
    this.beats.push(beat);
    this.scope.detail = `telling · ${beat}`;
  }

  unit(end: StoryVerdict): void {
    if (this.ended !== undefined) {
      this.twice(this.ended, 'one more unit');
      return;
    }
    const word = this.witnessed(end);
    this.unitsEnded++;
    if (isTold(word)) {
      this.noteTold(word, 1);
    } else if (this.unitUntold === undefined || (this.unitUntold.starved !== undefined && word.starved === undefined)) {
      // (The first one lost names the story — but a token the PAGE could not fly never speaks for one that was lost otherwise.)
      this.unitUntold = word;
    }
    if (this.unitsEnded >= this.units) {
      this.endByUnits();
    }
  }

  told(witness: Told): StoryEnd {
    if (this.ended !== undefined) {
      return this.twice(this.ended, 'told');
    }
    const word = this.witnessed(witness);
    if (isTold(word)) {
      this.noteTold(word, this.units - this.unitsEnded);
    } else {
      this.unitUntold ??= word;
    }
    this.unitsEnded = this.units;
    return this.endByUnits();
  }

  cut(by: PlayerCut, landed?: () => boolean): StoryEnd {
    if (this.ended !== undefined) {
      return this.twice(this.ended, `cut (${by})`);
    }
    const shown = this.held ?? 'nothing';
    // (The story's own scope ends with the cut: the look a frame later is its OWNER's — and never comes when the
    // owner left with it, or on a page that paints nothing.)
    const owner = this.scope.parent;
    const id = this.id;
    const end = this.settle({is: 'cut', by});
    if (landed !== undefined && owner !== undefined) {
      owner.afterFrame(`${id}: the end state of its cut has landed`, () => {
        if (!landed()) {
          console.warn(`[story] ${storyCutUnlandedLine(id, by, shown, 'its end state had not landed a painted frame after the cut')}`);
        }
      });
    }
    return end;
  }

  design(mode: DesignMode): StoryEnd {
    if (this.ended !== undefined) {
      return this.twice(this.ended, `by design (${mode})`);
    }
    return this.settle({is: 'design', mode});
  }

  untold(reason: UntoldReason, shown: StoryInstead, what = ''): StoryEnd {
    if (this.ended !== undefined) {
      return this.twice(this.ended, `untold (${reason})`);
    }
    return this.endUntold(reason, shown, what);
  }

  untoldBy(reason: 'ceiling' | 'safety', shown: StoryInstead, net: string, on: StoryWaitedOn = 'measured'): string {
    if (this.ended !== undefined) {
      // A NET's ENTRY IS IDEMPOTENT: the story's teller ended it first — no breach, no tail, the net's line is its own.
      return '';
    }
    // (The net's line is the record: it names its own wait, and the tail names the story it cut.)
    return this.endUntold(reason, shown, '', net, false, on).is === 'untold' ? storyTail(this.id, reason, shown) : '';
  }

  guarantee(ms: number, what: string, release: () => void, shown: StoryInstead | (() => Told | undefined)): () => void {
    let owed = true;
    let cancelTimer: () => void = () => {};
    let offEnd: () => void = () => {};
    const letGo = (): void => {
      if (!owed) {
        return;
      }
      owed = false;
      cancelTimer();
      offEnd();
      try {
        release();
      } catch (error) {
        flowAnomaly(flowClock().now(), this.scope.id, `the guaranteed release «${what}» threw`, error);
      }
    };
    if (this.scope.ended !== undefined) {
      // Asked of a story that is over: the release is not parked, it happens — in a task of its own (the kernel's rule).
      void Promise.resolve().then(letGo);
      return () => {
        owed = false;
      };
    }
    // BY ITS TIMER — the road that is NAMED. What stood is taken BEFORE the release (diagnostics law 16).
    cancelTimer = this.scope.after(ms, what, () => {
      if (!owed) {
        return;
      }
      const stood = captureDiagEvidence();
      letGo();
      if (this.ended === undefined) {
        withDiagEvidence(stood, () => this.safetyCameDue(ms, what, shown));
      }
    });
    // BY THE STORY'S OWN END — whoever ended it: the release, in silence.
    offEnd = this.scope.onEnd(letGo);
    return () => {
      owed = false;
      cancelTimer();
      offEnd();
    };
  }

  /** THE GAME SCREEN LEFT (the session's pass): what still stands ended with it. */
  left(): void {
    if (this.ended === undefined) {
      this.settle({is: 'cut', by: 'left'});
    }
  }

  /** What the player is shown if the story is not told — what it holds, else nothing. */
  shownIfUntold(): StoryInstead {
    return this.held ?? 'nothing';
  }

  private noteTold(word: Told, units: number): void {
    this.unitsTold += units;
    this.unitWitness ??= word.by;
    this.unitLate ||= word.late === true;
  }

  /** A verdict as a witness made it. A `Told` no witness minted is the owner's word — and is said. */
  private witnessed(end: StoryVerdict): StoryVerdict {
    if (isTold(end) || (end as Partial<Untold>).untold !== undefined) {
      return end;
    }
    invariantBroken('story-book:forged-told', `${this.id} — told with a value no witness made (storyWitness.ts mints a Told); counted as its owner's word`);
    return ownersWord();
  }

  private endByUnits(): StoryEnd {
    const lost = this.unitUntold;
    if (lost === undefined) {
      return this.settle({is: 'told', by: this.unitWitness ?? 'edge', ...(this.unitLate ? {late: true as const} : {})});
    }
    const what = lost.what ?? '';
    return this.endUntold(lost.untold, lost.shown, this.units > 1 ? `${this.unitsTold} of ${this.units} units told${what === '' ? '' : ` — ${what}`}` : what, undefined, true, lost.absent === true ? 'document' : 'measured', lost.starved);
  }

  private endUntold(reason: UntoldReason, shown: StoryInstead, what: string, net?: string, print = true, on: StoryWaitedOn = 'measured',
    starved?: string): StoryEnd {
    // THE GAME SCREEN IS LEAVING: a teller taken down by the session's pass says its own words («aborted», «let go») —
    // they are true, and it is the PLAYER who left: `cut left`, in silence (REVIEW · L3), whichever of the two speaks first.
    if (leaving) {
      return this.settle({is: 'cut', by: 'left'});
    }
    // (THE FLIGHT'S OWN PROOF IS THE NEARER ONE: the story's watch reads its whole telling, and a token of two chained behind one long
    //  frame — 595 ms of 2.3 s, CI's E2E 51873630526 — stood a hair over its share: «painted», a defect.)
    const read = this.pageOf(reason, on);
    const verdict: PageVerdict = starved !== undefined && read.page === 'painted' ? {page: 'starved', planned: starved} : read;
    if (verdict.page === 'blind') {
      return this.settle({is: 'blind', reason});
    }
    if (verdict.page === 'cover' && net === undefined) {
      return this.settle(SKIPPED_BY_PLAYER);
    }
    const end: StoryEnd = {
      is: 'untold', reason, shown, page: verdict.page,
      ...(net !== undefined ? {net} : {}),
      ...(verdict.planned !== undefined ? {planned: verdict.planned} : {}),
    };
    // A DEFECT NAMES THE LOOK THAT BROKE ITS PROOF (a stage was given, and a look found it open): the teller's own words
    // for that look stand in the line beside the end's.
    const said = verdict.page === 'painted' && this.brokenAt !== undefined ?
      `${what === '' ? '' : `${what} — `}no proof of a cover: ${this.brokenAt}` : what;
    return this.settle(end, print ? storyLine(this.id, reason, shown, said, verdict.planned) : undefined);
  }

  /**
   * THE ONE END. State first (a release that reaches back finds the story ended), then the count, then the line —
   * printed while the story still stands in the tree, so that what stood is what the record keeps — and only then the
   * scope's end: the lie is let go, the timers are taken back, whoever joined its end is told.
   */
  private settle(told: StoryEnd, line?: string): StoryEnd {
    // (A landing on a page with no layout is made up — a measured story is never TOLD there: blind.)
    const end: StoryEnd = told.is === 'told' && toldBlindHere(this.cls.traits) ? {is: 'blind', reason: 'told'} : told;
    this.ended = end;
    countEnd(this.id, end);
    try {
      if (line !== undefined) {
        console.warn(`[story] ${line}`);
      }
    } finally {
      this.scope.end(scopeEndOf(end));
    }
    return end;
  }

  private twice(first: StoryEnd, then: string): StoryEnd {
    invariantBroken(`story-book:ended-twice:${this.id}`,
      `first ${describeStoryEnd(first)}, then ${then} — a story ends exactly once: the first end stands, nothing was counted or released a second time`);
    return first;
  }

  /** THE STORY'S OWN WINDOW: from its first committed motion when it began to tell, from its promise otherwise. */
  private pageOf(reason: UntoldReason, on: StoryWaitedOn = 'measured'): PageVerdict {
    if (blindHere(this.cls.traits, reason, on)) {
      return {page: 'blind'};
    }
    if (GONE_ON_ELSEWHERE.has(reason) && seatAnsweredElsewhereSince(this.promisedAt)) {
      return ELSEWHERE;
    }
    const starved = (this.tellingWatch ?? this.life).starved();
    if (starved !== undefined) {
      return {page: 'starved', planned: starved};
    }
    // THE PLAYER'S OWN SCREEN — only as a proof over the story's OWED life (diagnostics law 23): covered at every look
    // of it — a wait on somebody else's time is no look of it — and at the end, with no motion committed in between.
    if (this.coverHeld && !this.nowTelling) {
      const cover = coverOf(this.scope.id, this.stage);
      if (cover !== undefined) {
        return {
          page: 'cover',
          planned: this.waitedOn === undefined ?
            `the player's own screen stood over its stage at every look from the promise to the end — ${cover}` :
            `the player's own screen stood over its stage at every look of its owed life — beside the time it waited on somebody else's: ${this.waitedOn} — ${cover}`,
        };
      }
    }
    return {page: 'painted'};
  }

  /**
   * ONE LOOK of the cover proof — does it still stand? Covered: yes. A WAIT on somebody else's time: yes — the look is
   * not of the owed life (its first words are kept for the line). OPEN: no — the story's turn had come and nothing of
   * the player's stood over its stage; when and why are kept for the line (`brokenAt`).
   */
  private coverLook(): boolean {
    const look = lookAt(this.scope.id, this.stage);
    if (look.is === 'waits') {
      this.waitedOn ??= look.on;
    }
    if (look.is === 'open') {
      const after = Math.max(0, Math.round(flowClock().now() - this.promisedAt));
      this.brokenAt ??= `its stage stood open ${after === 0 ? 'at the promise' : `${after} ms after the promise`}` +
        (look.why === '' ? '' : ` — ${look.why}`);
    }
    return look.is !== 'open';
  }

  /** One look: is the stage not the story's own just now? The painted time since the last look goes to that side. */
  private lookAside(): boolean {
    const painted = this.life.motionMs();
    const aside = this.coverLook();
    if (aside) {
      this.asideMs += painted - this.lookedMs;
    }
    this.lookedMs = painted;
    return aside;
  }

  /** The proof is over (its stage stood open once), the count is not: what the player covers later is still not the story's time. */
  private countOwed(): void {
    if (this.stage !== undefined && !this.nowTelling && this.ended === undefined) {
      this.scope.every(STORY_OWED_LOOK_MS, STORY_OWED_LOOK, () => {
        if (this.nowTelling) {
          return false;
        }
        this.lookAside();
        return true;
      });
    }
  }

  /** THE STORY'S OWED LIFE — the painted time less the looks its stage was not its own (the player's screen, another's turn). */
  private owedMs(): number {
    return this.life.motionMs() - this.asideMs;
  }

  /** Under the player's own screen from its promise to this moment: nobody owes it now. */
  waitsForPlayer(): boolean {
    return this.ended === undefined && !this.nowTelling && this.coverHeld && lookAt(this.scope.id, this.stage).is === 'covered';
  }

  /**
   * THE BOOK'S BOUND ONLY NAMES. It counts the time the page GAVE (a suspended device, a hidden tab age no story) and the
   * story was OWED in: a sitting whose plate the player leaves closed ages none of its promises. The book held that very
   * proof and named the promise all the same (the Freeze gate's `eden-alliance-enact-remote`, seed fz1, 2026-12-25). It
   * is said once, and the story stays open: its lie is still its teller's to let go.
   */
  private armBound(waitMs: number): void {
    this.scope.after(waitMs, STORY_BOUND, () => {
      const given = this.owedMs();
      if (given < this.boundMs) {
        this.armBound(Math.max(STORY_BOUND_REARM_MIN_MS, this.boundMs - given));
        return;
      }
      this.named = true;
      console.warn(`[story] ${storyNeverEndedLine(this.id, given, this.nowTelling)}`);
    });
  }

  private safetyCameDue(ms: number, what: string, shown: StoryInstead | (() => Told | undefined)): void {
    let word: Told | undefined = undefined;
    if (typeof shown === 'function') {
      try {
        word = shown();
      } catch (error) {
        flowAnomaly(flowClock().now(), this.scope.id, `the verdict of the release «${what}» threw — read as «not told»`, error);
      }
    }
    if (word !== undefined && isTold(word)) {
      // A CATCH-UP THAT FINISHED THE MOTION ON ITS PAINTED END is told — late, by the witness that says so.
      this.settle({is: 'told', by: word.by, late: true});
      return;
    }
    this.endUntold('safety', typeof shown === 'function' ? this.shownIfUntold() : shown, `the release «${what}» came due by its timer after ${ms} ms`, what);
  }

  /**
   * THE SCOPE IS ENDING (its one cleanup of the book's) — by the story's own word, or under it: the verdict first,
   * while every lie still stands, then the lies, the latest first, each on its own.
   */
  private closing(): void {
    try {
      if (this.ended === undefined) {
        this.endedUnderIt(this.scope.ended ?? {how: 'done'});
      }
    } finally {
      this.liesLetGo = true;
      for (const release of this.lies.splice(0).reverse()) {
        this.release(release);
      }
    }
  }

  /** The scope has ended: the story leaves the book. */
  private closed(): void {
    this.life.stop();
    this.tellingWatch?.stop();
    forget(this);
  }

  private release(release: () => void): void {
    try {
      release();
    } catch (error) {
      flowAnomaly(flowClock().now(), this.scope.id, 'a lie the story held threw while it was let go', error);
    }
  }

  /**
   * A SCOPE THAT ENDED WITH NO WORD OF ITS TELLER gets one from the book. The game screen left (its session's root
   * ended, or its pass is taking the modules down): `cut left`, in silence — a line printed because the player left
   * is a false finding in every harvest (REVIEW · L3). Anything else took its host away while the game went on:
   * `untold host-gone`, with what the story held as what was shown — said while that lie still stands (`closing`).
   */
  private endedUnderIt(end: ScopeEnd): void {
    if (leaving || rootOf(this.scope).ended !== undefined) {
      this.ended = {is: 'cut', by: 'left'};
      countEnd(this.id, this.ended);
      return;
    }
    const shown = this.shownIfUntold();
    const verdict = this.pageOf('host-gone');
    this.ended = verdict.page === 'blind' ? {is: 'blind', reason: 'host-gone'} : verdict.page === 'cover' ? SKIPPED_BY_PLAYER : {
      is: 'untold', reason: 'host-gone', shown, page: verdict.page,
      ...(verdict.planned !== undefined ? {planned: verdict.planned} : {}),
    };
    countEnd(this.id, this.ended);
    if (this.ended.is === 'untold') {
      console.warn(`[story] ${storyLine(this.id, 'host-gone', shown,
        `«${this.cls.traits.says}»: its scope ended (${describeEnd(end)}) with no word of its teller`, verdict.planned)}`);
    }
  }
}

// ── the class ───────────────────────────────────────────────────────────────────────────────────────────────────────

function openStory(cls: StoryClass, spec: StoryOpen = {}): StoryRecord {
  const key = spec.key === undefined ? undefined : `${cls.id}|${spec.key}`;
  if (key !== undefined) {
    // A RE-PROMISE WHILE THE STORY IS STILL OWED is the same story deferring again (the ledger's re-owe): its units
    // are added. Once its motion is committed a new promise is a new story — the book ends nothing by itself.
    const owed = keyed.get(key);
    if (owed !== undefined && owed.ended === undefined && !owed.nowTelling) {
      owed.units += unitsOf(spec.units);
      return owed;
    }
  }
  const owner = spec.owner ?? consoleSessionScope();
  const story = new StoryRecord(cls, owner.open('story', cls.id), spec, key);
  countOpened(cls.id);
  standing.add(story);
  if (key !== undefined) {
    keyed.set(key, story);
  }
  story.arm();
  return story;
}

async function tellStory<E extends StoryEnd>(cls: StoryClass, spec: StoryOpen, body: (story: Story) => E | Promise<E>): Promise<E> {
  const story = openStory(cls, spec);
  let end: E;
  try {
    end = await body(story);
  } catch (error) {
    // The teller threw: the story is over all the same — and the throw is the caller's to report.
    if (story.ended === undefined) {
      story.untold('interrupted', story.shownIfUntold(), `its teller threw: ${error instanceof Error ? error.message : String(error)}`);
    }
    throw error;
  }
  if (story.ended !== end) {
    invariantBroken('story-book:forged-end', `${cls.id} — its teller returned «${describeStoryEnd(end)}» and the story ` +
      `${story.ended === undefined ? 'was never ended' : `had ended ${describeStoryEnd(story.ended)}`}: an end is what the story's own methods return`);
    if (story.ended === undefined) {
      story.scope.end({how: 'cancelled', reason: 'its teller returned with no end'});
    }
  }
  return end;
}

/** The page under a promise that is made and ended in one call: the page's own standing paint, the stage as it stands. */
function doorPage(cls: StoryClass, reason: UntoldReason, stage: StoryStage | undefined, on: StoryWaitedOn = 'measured'): PageVerdict {
  if (blindHere(cls.traits, reason, on)) {
    return {page: 'blind'};
  }
  if (GONE_ON_ELSEWHERE.has(reason) && seatAnsweredElsewhereSince(flowClock().now() - DOOR_ELSEWHERE_MS)) {
    return ELSEWHERE;
  }
  const starved = pageStarvedNow();
  if (starved !== undefined) {
    return {page: 'starved', planned: starved};
  }
  const cover = coverOf(`story:${cls.id}`, stage);
  if (cover !== undefined) {
    return {page: 'cover', planned: `the player's own screen stands over its stage — ${cover}`};
  }
  return {page: 'painted'};
}

/** Count a story opened and ended in one call. Returns the page's verdict (`blind` — nothing may be said). */
function countDoor(cls: StoryClass, reason: UntoldReason, shown: StoryInstead, stage?: StoryStage, on?: StoryWaitedOn): PageVerdict {
  const verdict = doorPage(cls, reason, stage, on);
  countOpened(cls.id);
  countEnd(cls.id, verdict.page === 'blind' ? {is: 'blind', reason} : verdict.page === 'cover' ? SKIPPED_BY_PLAYER : {is: 'untold', reason, shown, page: verdict.page});
  return verdict;
}

/**
 * DECLARE A STORY CLASS — at module scope, beside its teller: `const GAIN = declareStory('token:start-bonus', {says,
 * witness, measured})`. The id is `<family>:<kebab-name>`, FIXED words (`stories.ts` `StoryId`): it is the class.
 */
export function declareStory(id: StoryId, traits: StoryTraits): StoryClass {
  if (!isStoryId(id)) {
    invariantBroken('story-book:bad-id', `«${id}» is not <family>:<kebab-name> — a story's id is a word of its cause class`);
  }
  const cls: StoryClass = {
    id,
    traits: Object.freeze({...traits}),
    open: (spec) => openStory(cls, spec),
    tell: (spec, body) => tellStory(cls, spec, body),
    untold: (reason, shown, what, opts) => {
      if (leaving) {
        // (…and a promise that could not begin while the game screen leaves was never owed a telling.)
        countOpened(id);
        countEnd(id, {is: 'cut', by: 'left'});
        return reason;
      }
      const verdict = countDoor(cls, reason, shown, opts?.stage);
      if (verdict.page !== 'blind' && verdict.page !== 'cover') {
        console.warn(`[story] ${storyLine(id, reason, shown, describeUnits(unitsOf(opts?.units), what), verdict.planned)}`);
      }
      return reason;
    },
    tail: (reason, shown, opts) => (countDoor(cls, reason, shown, undefined, opts?.on).page === 'blind' ? '' : storyTail(id, reason, shown)),
    design: (mode) => {
      countOpened(id);
      countEnd(id, {is: 'design', mode});
    },
  };
  return cls;
}

// ── reading the book (the harness, the bottle, a spec) ──────────────────────────────────────────────────────────────

/**
 * THE FIELD TAKES WHAT THE PAGE COUNTED since its last take — and the page forgets it (the hub sums: a count is said
 * once). `undefined` when nothing was counted. Read by the diagnostics journal's minute (`diagnosticsJournalState.ts`).
 */
export function takeFieldStories(): StoryTally | undefined {
  if (Object.keys(unsent).length === 0) {
    return undefined;
  }
  const taken = unsent;
  unsent = {};
  return taken;
}

/** The tally of the session, the stories open now, and what the page is. A copy: nothing a reader does reaches the book. */
export function storyBookSnapshot(): StoryBookSnapshot {
  const book = ledger();
  const copy: StoryTally = {};
  for (const [id, row] of Object.entries(book)) {
    copy[id] = {...row, told: {...row.told}, untold: {...row.untold}};
  }
  const named = namedNow();
  const aside = asideNow();
  return {tally: copy, open: openNow(), world: {...world}, ...(Object.keys(named).length > 0 ? {named} : {}), ...(Object.keys(aside).length > 0 ? {aside} : {})};
}

/**
 * THE HARNESS's SEAM (like the kernel's clock — the product never calls it): what the page IS. The bottle declares
 * `{layout: false}`; a browser is `{layout: true}`, the default — and there `blind` must read 0.
 */
export function setStoryWorld(next: StoryWorld): void {
  world = {layout: next.layout};
}

/** Does this page lay its boxes out — may a judge of the screen measure them? (A bottle's rects are zero or made up.) */
export function pageIsLaidOut(): boolean {
  return world.layout;
}

/* READ-ONLY probe of the page, in every build (the `__conFlow` idiom): the e2e harness files it beside a test's records. */
if (typeof window !== 'undefined') {
  (window as unknown as {__conStories?: typeof storyBookSnapshot}).__conStories = storyBookSnapshot;
}

// ── the session's pass ──────────────────────────────────────────────────────────────────────────────────────────────

/** THE PASS BEGINS (its first place): from here to its last place, a story's host taken down is the game screen leaving. */
function noteSessionLeaving(): void {
  leaving = true;
}

/**
 * THE PASS ENDS (its last place): the owners' own resets have ended their stories by their own words; what still
 * stands in the session that is leaving ended with it — `cut left`, its lie let go, no line. Then the identity is
 * checked over the whole session: a class that does not balance is the book's own defect, and it is said.
 */
function closeStoryBook(): void {
  // (The tally as it stands — the leave counts its `cut left` ends into it and never rolls it: `ledger`.)
  const book = tally;
  try {
    // (Only a GAME session leaves: a pass run with none standing has nothing of a game to end — the page's stories
    // are the page's.)
    const session = consoleSessionLive() ? consoleSessionScope() : undefined;
    for (const story of [...standing]) {
      if (session !== undefined && rootOf(story.scope) === session) {
        story.left();
        // (Its scope's end took it out of the book already; said here too, so the pass itself leaves nothing behind.)
        forget(story);
      }
    }
  } finally {
    leaving = false;
  }
  const off = unbalanced(book, openNow());
  if (off.length > 0) {
    invariantBroken('story-book:unbalanced', `${off.join(', ')} — opened is not told + cut + design + blind + untold + open at the session's end`);
  }
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (`leaveConsoleSession`; the numbers are its places — the FIRST and the LAST of the pass, by design).
sessionState('story-book:leaving', noteSessionLeaving, 5);
sessionState('story-book', closeStoryBook, 990);
