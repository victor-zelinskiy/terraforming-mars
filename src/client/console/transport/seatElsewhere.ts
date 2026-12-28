/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE SEAT WENT ON WITH THE GAME ELSEWHERE. A page left open on one device (a closed laptop, a sleeping handheld) while the player goes
 * on from another wakes to a table many moves later. What it did with them was replay them: two generations of milestones, rallies and
 * foreign tiles, one after another, for forty seconds, as if they were happening now — with the frame of the finished opening still on
 * its stack, and an entry into a sitting that was over (the census's way `away`, its first question, 2026-12-27).
 *
 * The player SAW all of it, on the other device. Whoever comes back to this one wants the table as it is: the page opens anew, by the
 * road of every entry into a game. Judged by the server's own count of the seat's answers, never by a clock: a live page meets each of
 * them within a look or two, a slow one is behind by its own.
 *
 * …AND A SERVER THAT WAS RESTARTED. It comes back on its last save, and what this page lived since then never happened: its opening is
 * closed for good while the server asks for the opening cards again; a reward is held for a move that was taken back. Every module
 * remembers what it has told, and none is built to unlearn it. The page used to say so through a refused press («The server has restarted.
 * Click OK to refresh this page»); now its own look tells it first (`&runId=` of the poll), and it opens anew by itself.
 *
 * …AND A TABLE TAKEN BACK BY ITS HOST («Game rollback», `ApiAdminRollback`): an older save in the same run. (An answer the engine broke
 * on is taken back too, `inputs/answerRollback.ts`, but never behind the page: its age moves on, and the page follows it as ever.)
 */
import type {PlayerViewModel} from '@/common/models/PlayerModel';
import {flowClock} from '@/client/console/kernel/flowClock';
import {sessionState} from '@/client/console/session/consoleSession';

/** So many answers of its own seat, between two views of one page, are another device's. (A handful — a slow page, a long scene — is told.) */
export const WENT_ON_ANSWERS = 8;

type Counted = Pick<PlayerViewModel, 'id' | 'runId' | 'answersTaken'> & {game: Pick<PlayerViewModel['game'], 'gameAge' | 'undoCount'>};

/** Is the fetched view another run's of the server than the one this page was drawn from? PURE. */
export function anotherRunOfTheServer(shown: Partial<Counted> | undefined, fetched: Partial<Counted>): boolean {
  return shown?.runId !== undefined && fetched.runId !== undefined && shown.id === fetched.id && shown.runId !== fetched.runId;
}

/** Does the fetched view stand BEHIND the shown one, by a move that was taken back? PURE. */
export function tableTakenBack(shown: Partial<Counted> | undefined, fetched: Partial<Counted>): boolean {
  return shown?.game !== undefined && fetched.game !== undefined && shown.id === fetched.id &&
    fetched.game.undoCount > shown.game.undoCount && fetched.game.gameAge < shown.game.gameAge;
}

/** How many answers the seat gave since `shown` — when they are too many to be this page's; `undefined` otherwise. PURE. */
export function answersGivenElsewhere(shown: Partial<Counted> | undefined, fetched: Partial<Counted>): number | undefined {
  if (shown?.answersTaken === undefined || fetched.answersTaken === undefined || shown.id !== fetched.id || shown.runId !== fetched.runId) {
    return undefined;
  }
  const since = fetched.answersTaken - shown.answersTaken;
  return since >= WENT_ON_ANSWERS ? since : undefined;
}

/** WHY this page may not go on from what it shows to what the server says now: it opens anew. `undefined`: it follows. PURE. */
export function opensAnewFor(shown: Partial<Counted> | undefined, fetched: Partial<Counted>): string | undefined {
  if (anotherRunOfTheServer(shown, fetched)) {
    return 'the server was restarted: the table is what its last save says';
  }
  if (tableTakenBack(shown, fetched)) {
    return 'the table was taken back to an older save';
  }
  const elsewhere = answersGivenElsewhere(shown, fetched);
  return elsewhere === undefined ? undefined : `the seat went on with the game elsewhere: ${elsewhere} answers of its own since this page last showed the table`;
}

// ── A HANDFUL OF THEM: followed, and known for what they are ────────────────────────────────────────────────────────────────────────────

/** The answers this page has sent, less the ones the server refused. */
let sent = 0;
/** Whose answers are counted: the seat of one run of the server. */
let counted = '';
/** The server's count less this page's own — the answers that came from elsewhere, and a number that only the difference of two means something of. */
let elsewhere: number | undefined;
let heardAt = Number.NEGATIVE_INFINITY;

export function noteAnswerSent(): void {
  sent++;
}

/** The server refused it: no answer was given. (One lost on its way is not known for one; the next view with nothing in flight settles it.) */
export function noteAnswerTakenBack(): void {
  sent--;
}

/** EVERY VIEW about to be applied, by both roads: did the seat answer since the last one, and not from here? `inFlight`: an answer of this page is out. */
export function noteSeatAnswers(view: Partial<Pick<PlayerViewModel, 'id' | 'runId' | 'answersTaken'>>, inFlight: boolean): void {
  const seat = `${view.id}@${view.runId}`;
  if (view.answersTaken === undefined || seat !== counted) {
    counted = view.answersTaken === undefined ? '' : seat;
    elsewhere = view.answersTaken === undefined ? undefined : view.answersTaken - sent;
    return;
  }
  const now = view.answersTaken - sent;
  if (elsewhere !== undefined && now > elsewhere) {
    heardAt = flowClock().now();
  }
  // (With an answer out the count runs behind by it: the next view may bring it, and it is no stranger's.)
  elsewhere = inFlight ? Math.max(elsewhere ?? now, now) : now;
}

/** Whether the player has marked anything of their opening on THIS page (a corporation, a card) — said by the opening's own state. */
let openingMarked: () => boolean = () => false;

export function setOpeningMarks(marked: () => boolean): void {
  openingMarked = marked;
}

/**
 * THE OPENING WAS ANSWERED ELSEWHERE while this page stood on marks of its own. One answer is a handful, and a handful is followed — but the scene that
 * follows an opening is told from the MARKS: the page lifted cards nobody had bought off its summary and landed them in the game (the pilot's game
 * 314004). It opens anew. A page with no marks has nothing to say of it, and follows. (An answer of this page is counted as it leaves — `noteAnswerSent`.)
 */
export function openingAnsweredElsewhere(shown: Partial<PlayerViewModel> | undefined, fetched: Partial<PlayerViewModel>): string | undefined {
  if (shown?.waitingFor?.type !== 'initialCards' || fetched.waitingFor?.type === 'initialCards' || !openingMarked()) {
    return undefined;
  }
  return elsewhere !== undefined && counted === `${fetched.id}@${fetched.runId}` && fetched.answersTaken !== undefined && fetched.answersTaken - sent > elsewhere ?
    'the opening was answered elsewhere, with other marks than this page\'s' : undefined;
}

/** Has the seat been answered from another device since `at` (the flow clock's)? What a view brought is then not this page's press alone. */
export function seatAnsweredElsewhereSince(at: number): boolean {
  return heardAt >= at;
}

export function forgetSeatAnswers(): void {
  sent = 0;
  counted = '';
  elsewhere = undefined;
  heardAt = Number.NEGATIVE_INFINITY;
}
sessionState('seat-elsewhere', forgetSeatAnswers, 434);
