/*
 * ASKED IS THE SERVER'S WORD — THE VIEW'S DELIVERY IS JUDGED TOO (FREEZE ZERO — docs/claude/console/freeze-zero/PLAN.md §4).
 *
 * The liveness arbiter's invariant is «while the server asks the player something, a surface serves it or something
 * is provably in flight». Until this module «the server asks» was read off the APPLIED VIEW (`playerView.waitingFor`)
 * — so the whole road between the server and that view was outside every judge: a view the page could not apply (a
 * throw in the commit), a commit parked behind a scene flag that never released, a fetch that never came back. Each
 * of them leaves the page on its last view — «the other seat's turn», a healthy accepting screen with nobody asked —
 * while the server waits for THIS player. No stall, no rung, no last line: the bot moved minutes ago and the player
 * watches its chip.
 *
 * The page holds the server's own word apart from the view: THE POLL'S ANSWER (`GO` — «you are being waited on»).
 * This module is the judge's vocabulary for the gap between the two:
 *
 *   · THE DEBT — the poll says GO while the applied view asks nothing (`gameTransport.undeliveredQuestionSince`);
 *   · ITS HOLDER — who keeps the view from being committed, by ONE precedence: the fetch on the wire, the scenes the
 *     root parks a commit behind (`deferredViewRefresh.ts`), the bot's run being walked onto the board, THE NETWORK that is not there
 *     (the looks of the poll fail: the player is told so by an alert of its own, and no net has anything to cure — it rebuilt the page
 *     into the browser's «this site can't be reached»);
 *   · ITS BOUND — a holder is «in flight» only within `VIEW_DELIVERY_BOUND_MS` of the server's word: past it no
 *     holder excuses the debt (every one of them is bounded below that by its own law — a fetch by its timeout, a
 *     scene by the hold registry's ceiling, a run by its steps), and with NO holder it is never in flight at all. The network
 *     alone has no bound: it is back when it is back.
 *
 * The arbiter then judges it like any unserved question (`supervisorController.checkLiveness`): nothing accepts the
 * server's question, the ordinary grace, the ladder — and past it THE LAST LINE, which is this class's whole cure: a
 * rebuilt page fetches the view by the boot road, with no scene, no park and no previous view to differ from.
 *
 * PURE but for one fact the root reports (`noteViewFetch`: the view's fetch is on the wire). Nothing here acts.
 */
import {sessionState} from '@/client/console/session/consoleSession';

/** No holder excuses an undelivered question for longer than this (the longest lawful holder is a scene: 35 s). */
export const VIEW_DELIVERY_BOUND_MS = 45_000;

export type ViewDebt = {
  /** Since when the server's word says «you are asked» while the applied view asks nothing (0 = no such debt). */
  since: number;
  /** The view's fetch is on the wire. */
  fetching: boolean;
  /** The scenes the root parks the view's commit behind, joined ('' = none). */
  scenes: string;
  /** The bot's run is being walked onto the board — the staged commit of the view. */
  botRun: boolean;
  /** The server does not answer (`newsOutage.ts`). */
  unreachable: boolean;
};

/** WHO HOLDS the view the server already speaks of — one word, by one precedence ('' = nobody). */
export function viewDebtHolder(debt: ViewDebt): string {
  if (debt.since === 0) {
    return '';
  }
  if (debt.fetching) {
    return 'fetch';
  }
  if (debt.scenes !== '') {
    return `scene:${debt.scenes}`;
  }
  return debt.botRun ? 'bot-run' : debt.unreachable ? 'network' : '';
}

export type ViewDebtLook = {
  /** The server asks and the applied view does not know. */
  undelivered: boolean;
  /** The debt is provably in flight — its name for the arbiter's list (`view:fetch`), or '' when it is not. */
  inFlight: string;
  /** The holder's word for a stall's line: `view:nobody`, `view:scene:played-hero` … ('' while delivered). */
  holder: string;
};

/** ONE LOOK at the debt. Pure. */
export function lookAtViewDebt(debt: ViewDebt, now: number): ViewDebtLook {
  if (debt.since === 0) {
    return {undelivered: false, inFlight: '', holder: ''};
  }
  const holder = viewDebtHolder(debt);
  const within = holder === 'network' || now - debt.since < VIEW_DELIVERY_BOUND_MS;
  return {
    undelivered: true,
    inFlight: holder !== '' && within ? `view:${holder}` : '',
    holder: `view:${holder === '' ? 'nobody' : holder}`,
  };
}

// ── the one fact the root reports: the view's fetch is on the wire ──────────────────────────────────────────────────

let fetches = 0;
/** How many views this page has shown — what a request remembers of the moment it was sent (`viewOvertaken`). */
let shown = 0;

export function noteViewShown(): void {
  shown++;
}

export function viewsShown(): number {
  return shown;
}
/** Fetches the server answered with no view (an error of its own, a body that does not parse), one after another. */
let refusedInARow = 0;

/** The root's `update()` says when a fetch of the view leaves and when it ends (answered, failed or cut). */
export function noteViewFetch(onWire: boolean): void {
  fetches = Math.max(0, fetches + (onWire ? 1 : -1));
}

export function viewFetchOnWire(): boolean {
  return fetches > 0;
}

export function resetViewDelivery(): void {
  fetches = 0;
  shown = 0;
  refusedInARow = 0;
}

/** `nobody` — no server was found; `no-view` — it answered, and not with the view. */
export type ViewFetchLoss = 'nobody' | 'no-view';

let onFetchLost: ((loss: ViewFetchLoss, inARow: number) => void) | undefined;

/** The transport hears that a view's fetch brought no view: its own next look is twenty seconds away beside a healthy socket. */
export function whenViewFetchLost(listener: ((loss: ViewFetchLoss, inARow: number) => void) | undefined): void {
  onFetchLost = listener;
}

/** The root's fetch of the view ended with no view. `inARow` — how many the server refused before this one. */
export function viewFetchLost(loss: ViewFetchLoss): void {
  const before = refusedInARow;
  refusedInARow = loss === 'no-view' ? refusedInARow + 1 : refusedInARow;
  onFetchLost?.(loss, before);
}

/** …and one brought it. */
export function viewFetchLanded(): void {
  refusedInARow = 0;
}

type Stand = {runId?: string, game?: {gameAge: number, undoCount: number}};

/** Is a view that waited behind a scene still ahead of the one on screen? (Another road may have shown a newer one meanwhile.) PURE. */
export function parkedViewIsAhead(parked: Stand, shown: Stand | undefined): boolean {
  return parked.game !== undefined && shown?.game !== undefined && parked.runId === shown.runId && parked.game.undoCount === shown.game.undoCount &&
    parked.game.gameAge > shown.game.gameAge;
}

/**
 * A VIEW OVERTAKEN ON ITS WAY — asked for before the one on screen was shown, read by the server before it, and here after it. Two requests are out at once more often
 * than it seems (a press the network broke re-fetches the table, and the player presses again at once), and nothing keeps their answers in order: the older
 * one put the table back by a move — a sitting the seat had just closed stood live again, for a moment, and the screen that was being handed to the draft was
 * closed on the way (the storm's game 7000066, #591).
 *
 * `askedAt` — the serial of the views shown when it was ASKED for. Without it «older» is no verdict: a server that came back on an earlier save answers with an
 * older table too, to a request of now, and the page follows that one. PURE.
 */
export function viewOvertaken(fetched: Dated, shown: Dated | undefined, askedAt: number, shownAt: number): boolean {
  if (askedAt === shownAt || fetched.game === undefined || shown?.game === undefined || fetched.id !== shown.id || fetched.runId !== shown.runId ||
    fetched.game.undoCount !== shown.game.undoCount) {
    return false;
  }
  return fetched.game.gameAge < shown.game.gameAge ||
    fetched.game.gameAge === shown.game.gameAge && (fetched.answersTaken ?? 0) < (shown.answersTaken ?? 0);
}
type Dated = Stand & {id?: string, answersTaken?: number};

sessionState('view-delivery', resetViewDelivery, 665);
