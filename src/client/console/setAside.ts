/*
 * @console-shared LIVE — console native stands on this file.
 *
 * «SET ASIDE» IS A RECORD OF THE QUESTION (architecture v2 — docs/claude/console/architecture-v2/PLAN.md §5 · S4).
 *
 * The player may set a question aside — B on a plate to read the board, a navigation away from its surface, a whole
 * chain of workspaces parked, the finale minimized — and come back to it. That used to be ONE boolean for the whole
 * console (`consoleState.task.deferred`) with thirty writers in thirteen files: five that raised it and twenty-five
 * that had to remember to lower it. It had no identity (nothing said WHAT was set aside, or for which question), no
 * owner (a flag left raised by a flow that ended some other way stood until something unrelated lowered it — «set
 * aside» over the very answer the player was looking at, for 45 minutes, in one field log), and no trail.
 *
 * Now it is a record — WHAT was set aside, and since when — owned by THE QUESTION'S SCOPE
 * (`session/questionScope.ts`):
 *
 *  · it ends with its question. When the server asks something else the record is gone with the scope — the write
 *    in the view-apply reaction is not needed to make that true;
 *  · …unless a PARK still stands (`parked ⇒ set aside`: a parked chain is reachable only through the restore card,
 *    and the card is drawn for this record) — then it is re-homed under the next question and asked again when that
 *    one leaves. The rule is declared here, once, instead of being re-asserted after every clear;
 *  · it is raised and lowered through TWO verbs that say why — `setQuestionAside(what)` · `takeUpQuestion(why)`.
 *    `consoleState.task.deferred` is a read-only projection of it: an assignment is a compile error.
 *
 * The scope it stands in is a row of every tree dump (`step:set-aside#n`, with its age) — «how long has this been set
 * aside» is no longer a question for the field log's timestamps.
 */
import {flowClock} from '@/client/console/kernel/flowClock';
import {sessionState} from '@/client/console/session/consoleSession';
import {questionScope} from '@/client/console/session/questionScope';
import {scopedState} from '@/client/console/session/scopedState';
import {collapseWorkspaceStack, discardWorkspacePark, workspaceStackCollapsed} from '@/client/console/consoleWorkspaceStack';

/** WHAT was set aside. */
export type SetAsideWhat =
  /** B on the question's own plate / task host — «свернуть», to read the board. */
  | 'question'
  /** A navigation away from the surface that serves it (`deferShellTask`). */
  | 'navigation'
  /** A whole chain of workspace frames, parked at full depth. */
  | 'chain'
  /** The final-greenery session, minimized. */
  | 'finale';

/** WHY it was taken up again. */
export type TakeUpWhy =
  /** The player answered: the response is on its way. */
  | 'answered'
  /** The player came back through a door of the record (the restore card, the plate's A). */
  | 'restored'
  /** The player stands on the surface that answers the question, whatever door brought them there. */
  | 'on-its-surface'
  /** The question's own step opened in its host (a hosted frame, a live step of a flow). */
  | 'step-opened'
  /** The server asks something else. */
  | 'question-changed'
  /** A net ended it (the endgame's seal, a recovery door). */
  | 'recovered'
  /** The parked chain it stood for is gone — dropped by the anchor rule, its phase over: nothing is left to return to. */
  | 'chain-gone';

/** `asked` — WHICH asking of the question it was (the server's serial). */
export type SetAsideRecord = {what: SetAsideWhat, since: number, asked: number | undefined};

/** The serial of the question on the page (`PlayerInputModel.promptId`). */
let askedSerial: number | undefined;
sessionState('question-asked', () => {
  askedSerial = undefined;
}, 192);

const record = scopedState<SetAsideRecord | undefined>('set-aside', undefined, questionScope, {
  // PARKED ⇒ SET ASIDE: the parked chain outlives the question it was parked under (a phase-anchored root survives
  // the discard), and the restore card — the one way back to it — is drawn for this record.
  outlives: () => workspaceStackCollapsed(),
});

let lastTakenUp: {why: TakeUpWhy, at: number} | undefined;

/** Why the last record ended (diagnostics — `__conFlow()` names the standing one by its scope). */
export function lastQuestionTakenUp(): {why: TakeUpWhy, at: number} | undefined {
  return lastTakenUp;
}

/** Is a question set aside right now? (Reactive — the plate, the restore card and the shell's `v-if`s read it.) */
export function questionSetAside(): boolean {
  return record.value !== undefined;
}

/** The record itself (diagnostics; the restore card's wording). */
export function setAsideRecord(): SetAsideRecord | undefined {
  return record.value;
}

/** The player set the question aside. Raising a raised record only names the stronger reason. */
export function setQuestionAside(what: SetAsideWhat): void {
  const standing = record.value;
  if (standing === undefined) {
    record.value = {what, since: flowClock().now(), asked: askedSerial};
  } else if (standing.what !== what && (what === 'chain' || what === 'finale')) {
    record.value = {...standing, what};
  }
}

/**
 * PARKING IS ONE VERB, AND IT CARRIES ITS RECORD (L3 c — the box's game 3011): «свернуть» moves the whole chain into the
 * park AND sets the question aside, in one write — the restore card is drawn for that record, and a park without it is a
 * chain with no way back. The arbiter's `phase-root-park` rung did the first half alone (the stack's bare verb): the
 * board home stood with the sitting parked, no plate, no restore card, nineteen seconds of a question nobody could
 * reach. Every park outside the stack goes through here (`tests/console/ownerLawForm.spec.ts`).
 */
export function parkQuestionChain(): void {
  collapseWorkspaceStack();
  setQuestionAside('chain');
}

/**
 * …AND SO IS LETTING A PARK GO: the chain and its record end in one write. A trade that finished on the shelf left it by the stack's bare verb, and
 * «set aside» stood on over the turn's own menu — no restore card, nothing to restore (the gate's fz1, 2026-12-29; the anchor rule's drop had paid for
 * the same half once already, game 50). A root of a phase stays parked through it, and keeps the record.
 */
export function dropParkedChain(): void {
  discardWorkspacePark();
  if (!workspaceStackCollapsed() && record.value?.what === 'chain') {
    takeUpQuestion('chain-gone');
  }
}

/**
 * THE SAME QUESTION ASKED ANEW IS ANOTHER QUESTION — told at every applied view. A question's scope goes by what the player reads («gain 1 animal: to
 * which card»), so the next one of the same words stood in it: answered on another device, asked again three moves later, and «set aside» stood over a
 * question nobody had put by — no restore card, every action refused (the gate's else16, #576). The server numbers what it asks; a question put by is
 * that number. A parked chain and the finale outlive a question by their own rules. `true` — the record ended here.
 */
export function questionAskedAs(serial: number | undefined): boolean {
  askedSerial = serial;
  const standing = record.value;
  if (standing === undefined || serial === undefined || standing.asked === undefined || standing.asked === serial ||
      (standing.what !== 'question' && standing.what !== 'navigation')) {
    return false;
  }
  takeUpQuestion('question-changed');
  return true;
}

/** The question is taken up again. Nothing if nothing was set aside. */
export function takeUpQuestion(why: TakeUpWhy): void {
  if (record.value === undefined) {
    return;
  }
  record.value = undefined;
  lastTakenUp = {why, at: flowClock().now()};
}
