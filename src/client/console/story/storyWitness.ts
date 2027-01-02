/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE WITNESSES OF «TOLD» — the ONLY makers of a `Told` (FREEZE ZERO, stage 8 —
 * docs/claude/console/freeze-zero/PLAN.md § 8, «THE STORY IS TOLD»; the book is `storyBook.ts`).
 *
 * A story is `told` only by a value a module CANNOT WRITE BY HAND: a `Told` is minted here, by a function that read a
 * verdict the product already takes at the motion's own end event — never by a teller's own word summed with a
 * measured landing. The brand is a symbol this module does not export: outside it a `Told` cannot be spelled as a
 * literal (the compiler), and a value cast into the type is refused by the book at run time (`isTold`).
 *
 * THE BOOK NEVER MEASURES, AND NEITHER DOES THIS FILE. Each witness WRAPS the one verdict its family already has:
 *
 *   · a token — `TransferFlightReport` (`resourceTransfer/resourceTransferDirector.ts`): what happened to the
 *     flight's two ends, filled as the flight goes — and whether the wave's own safety had to release it. The engine
 *     reads the very same pair to say its end sentinels (`consoleResourceTransfer.ts` `reportEnds`);
 *   · a token that was never FLOWN — the engine's own `TransferDegradeReason`, in the book's words;
 *   · «its owner says so» — `ownersWord()`: no witness at all, counted apart (`edge`), never part of a flight's number.
 *
 * (Cards, turns in place, the surface's phrase and the scenes' beats get theirs with their families.)
 *
 * The engine's types are imported as TYPES only: nothing of the transfer engine is loaded by the book.
 */
import type {TransferDegradeReason} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import type {TransferFlightReport} from '@/client/console/resourceTransfer/resourceTransferDirector';
import {StoryInstead, UntoldReason, WitnessKind} from '@/common/diagnostics/stories';

const TOLD: unique symbol = Symbol('a story told — minted by a witness');

/** «It was shown as promised» — by WHICH witness, and whether a catch-up had to finish it (`late`). Minted here alone. */
export type Told = {readonly [TOLD]: true, readonly by: WitnessKind, readonly late?: true};
/** «It was not» — why, and what the player was shown instead (`what`: the particulars, for the line). */
export type Untold = {
  readonly untold: UntoldReason, readonly shown: StoryInstead, readonly what?: string,
  /** THE ENGINE'S OWN PROOF that the page did not give this flight its time (`TransferFlightReport.behindTheWall`) — read off a report here
   *  alone, never a teller's word (diagnostics law 23). */
  readonly starved?: string,
  /** …AND THAT THE PLACE WAS NOT IN THE DOCUMENT (the engine asked its whole ladder and no element answered): a fact of the page, judged with a layout or without. */
  readonly absent?: true,
};
/** What a witness answers — the only value a story's unit takes. */
export type StoryVerdict = Told | Untold;

function told(by: WitnessKind, late = false): Told {
  return late ? {[TOLD]: true, by, late: true} : {[TOLD]: true, by};
}

/** Was this value minted by a witness (and not cast into the type)? */
export function isTold(value: unknown): value is Told {
  return typeof value === 'object' && value !== null && (value as {[TOLD]?: unknown})[TOLD] === true;
}

/**
 * ITS OWNER SAYS SO — no witness. For a class that has none yet (a scene whose beats are not declared, a story of the
 * ledger): it lets the class conserve from its first day, it is counted apart from every measured end, and the number
 * of classes told this way is a ratchet to zero.
 */
export function ownersWord(): Told {
  return told('edge');
}

/**
 * A TOKEN'S OWN TOUCHDOWN — the engine's end verdict of ONE flight, read as a story's unit.
 *
 * TOLD is: born painted on its live source, landed on a painted end (where planned, on the object that moved, or on
 * that object's own double), never painted under a cover on the way — and released by ITS OWN touchdown, never by the
 * wave's safety. A settle the safety rendered to its rest had already LANDED: told, `late`.
 *
 * Everything else names itself, in the order the flight could have failed:
 *   the wave's safety released it before its touchdown          → `safety`, shown `ticked`
 *   the transfers were aborted under it / the game screen left  → `interrupted`, shown `ticked`
 *   its source was gone at the birth (never born)               → `no-source`, shown `ticked`
 *   the birth itself starved and the safety absorbed it there   → `safety`, shown `ticked`
 *   absorbed in the air: its destination left on the approach   → `unlanded`, shown `ticked`
 *   in the air when the safety rendered it to its end           → `safety`, shown `snapped`
 *   its touchdown never ran: the flight's guard resolved it     → `safety`, shown `ticked`
 *   painted under a cover at its birth / approach / touchdown   → `unlanded`, shown `ticked`
 * (`unlanded` is the reason whose line follows the engine's own end sentinel — one incident, one record.)
 *
 * THE PROMISE'S RESOLUTION IS NOT A TOUCHDOWN: the engine calls its touchdown handler whoever resolved the flight's
 * `touched` — its own touchdown, or its guard (a ceiling with nothing to catch up, an abort, the game screen leaving;
 * CI run 45220695930 — «its timeline at 100 %», a price on its destination, the beat held past its budget). The report
 * says which (`resolvedBy`); a told end is only the flight's own.
 */
export function transferTouchdown(report: TransferFlightReport, safetyFired: boolean): StoryVerdict {
  if (safetyFired) {
    return {untold: 'safety', shown: 'ticked', what: 'the wave\'s safety released it before its own touchdown'};
  }
  if (report.resolvedBy === 'abort' || report.resolvedBy === 'left') {
    return {untold: 'interrupted', shown: 'ticked', what: report.resolvedBy === 'abort' ?
      'the transfers were aborted under it' : 'the game screen left under it'};
  }
  if (report.born === 'unpainted') {
    return {untold: 'no-source', shown: 'ticked', what: 'its source was gone at the birth'};
  }
  if (report.caughtUp === 'unflown') {
    return {
      untold: 'safety', shown: 'ticked', what: 'it never left its source: its safety absorbed it where it stood',
      ...(report.behindTheWall === undefined ? {} : {starved: report.behindTheWall}),
    };
  }
  if (report.end === 'lost') {
    return {untold: 'unlanded', shown: 'ticked', what: 'absorbed in the air: its destination was gone on the approach'};
  }
  if (report.caughtUp === 'arc') {
    return {
      untold: 'safety', shown: 'snapped', what: 'in the air when its safety rendered it to its end',
      ...(report.behindTheWall === undefined ? {} : {starved: report.behindTheWall}),
    };
  }
  if (report.resolvedBy === 'ceiling') {
    return {untold: 'safety', shown: 'ticked', what: 'its touchdown never ran: the flight\'s guard resolved it at its ceiling'};
  }
  const under = report.paintedUnder ?? [];
  if (under.length > 0) {
    return {untold: 'unlanded', shown: 'ticked', what: `painted under ${under[0].under} at the ${under[0].at}`};
  }
  return told('touchdown', report.caughtUp === 'settle');
}

/**
 * A TOKEN THAT WAS NEVER FLOWN — the engine's own reason (`ResourceTransferRun.onDegrade`), in the book's words. The
 * amount arrived either way; only the chip never flew, so the player was shown a number that ticked.
 *
 * The same incident says the same word by either road: `source-gone` is a flight reported `unpainted`,
 * `destination-gone` one reported `lost`, `stalled` the wave's safety (`transferTouchdown` above). ONE EXCEPTION, and
 * the report is the truer word: a flight whose own catch-up absorbed it before it left its source (`caughtUp:
 * 'unflown'`) is also reported `lost`, so the engine says `destination-gone` of it (`reportEnds`) — it approached no
 * destination; its safety finished it (`transferTouchdown`: `safety`). A teller that holds the flight's report reads
 * the report.
 */
export function transferDegraded(why: TransferDegradeReason): Untold {
  switch (why) {
  case 'no-source': return {untold: 'no-source', shown: 'ticked', what: 'nothing on screen to be born on'};
  case 'source-gone': return {untold: 'no-source', shown: 'ticked', what: 'its source was gone at the birth'};
  case 'no-destination': return {untold: 'no-destination', shown: 'ticked', what: 'nowhere on screen to land'};
  case 'no-stage': return {untold: 'not-measured', shown: 'ticked', what: 'no layer to fly in'};
  case 'destination-gone': return {untold: 'unlanded', shown: 'ticked', what: 'absorbed in the air: its destination was gone on the approach'};
  case 'stalled': return {untold: 'safety', shown: 'ticked', what: 'the wave\'s safety released it before its own touchdown'};
  }
}
