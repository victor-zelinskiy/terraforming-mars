import type {InputResponse} from '../../common/inputs/InputResponse';
import type {PlayerId} from '../../common/Types';
import type {IGame} from '../IGame';
import type {SerializedGame} from '../SerializedGame';

/*
 * THE ANSWER JOURNAL — what a table was told since its LAST SAVE (FREEZE ZERO, stage 5 «the server as an equal»;
 * the design: an answer that throws HALF-WAY is not kept — `answerRollback.ts`).
 *
 * Per game, in server memory, NEVER serialized (it is not game state — a plan for undoing one answer, like a parked
 * batch tail): the last save (`base`) and every answer the table ACCEPTED since, in order. With both, the table that
 * stood before any answer of them can be built again: the save loaded the loader's way (`Game.deserialize`), the
 * answers replayed through the one function every seat's answer goes through (`applySeatAnswer.ts`).
 *
 *  · THE BASE MOVES AT EVERY SAVE (`rebaseAnswerJournal`, from `GameLoader.saveGame` — the one funnel of every save:
 *    the engine's `Game.save`, the game's end, a seat's colour). A game LOADED from its database row is based on that
 *    row until it saves (`adoptLoadedBase`): a load that does not save in `deserialize` still has a table to go back to.
 *  · AN ANSWER DURING WHICH THE TABLE SAVED IS NOT AN ENTRY: the save that moved the base already holds it (the rest
 *    of it is what a load asks again — the turn's menu, the phase's own question). The journal's `epoch` names the base
 *    an answer started on; an answer that ends on another one records nothing.
 *  · THE BASE IS THE SAVE WITHOUT ITS TWO HISTORIES. Four fifths of a long game's save are its log and its events, and
 *    both are only ever written at their end (`stateLine`): a rebuild takes the live table's first `logLength` /
 *    `eventLength` entries, which ARE the save's. What the base costs each save is then the rest of the save once more
 *    (0.2–1.3 ms on a long game, beside the 3–6 ms the save itself serializes).
 */

/** The last save, as a rebuild loads it. */
export type JournalBase = {
  /** The save as JSON — its log and its events left empty (the live table's own first entries are them). */
  readonly text: string;
  readonly logLength: number;
  readonly eventLength: number;
};

/** One accepted answer — a batch is one entry, its answers in order. */
export type JournalEntry = {
  readonly seat: PlayerId;
  readonly kind: 'answer' | 'batch';
  /** A copy, made before the answer was applied (nothing the engine does to the response reaches it). */
  readonly answers: ReadonlyArray<InputResponse>;
  /** The table's clock before the answer. A replay runs on the same clock: ids are derived from it (a trade, a rally). */
  readonly gameAgeBefore: number;
};

type Journal = {
  base: JournalBase | undefined;
  entries: Array<JournalEntry>;
  /** Bumped by every new base — an answer that saw it move is not an entry. */
  epoch: number;
  /**
   * Why the journal is OFF until the next save — a rebuild that was not the table the players saw (a DEFECT): the
   * same base and answers would fail the same way, and every later throw would pay two rebuilds to say it again.
   */
  off: string | undefined;
};

const journals = new WeakMap<IGame, Journal>();

function journalOf(game: IGame): Journal {
  let journal = journals.get(game);
  if (journal === undefined) {
    journal = {base: undefined, entries: [], epoch: 0, off: undefined};
    journals.set(game, journal);
  }
  return journal;
}

/** The base a save (or a database row) makes — call it BEFORE `Game.deserialize` aliases the row's arrays. */
export function journalBaseOf(saved: SerializedGame): JournalBase {
  return {
    text: JSON.stringify({...saved, gameLog: [], gameEvents: []}),
    logLength: saved.gameLog.length,
    eventLength: saved.gameEvents?.length ?? 0,
  };
}

/** A SAVE: the base moves to what it holds, and the answers before it are its own. */
export function rebaseAnswerJournal(game: IGame): void {
  if (tableRebuildInProgress()) {
    return;
  }
  const journal = journalOf(game);
  journal.entries = [];
  journal.epoch++;
  journal.off = undefined;
  try {
    journal.base = journalBaseOf(game.serialize());
  } catch (err) {
    // (The journal never breaks a save: a table that cannot be serialized has no base — nothing to rebuild from,
    // which a rollback says — and the save meets the same failure on its own road, as it always has.)
    journal.base = undefined;
    console.error(`[answer-journal] game ${game.id}: the save could not be taken as the journal's base`, err);
  }
}

/** A LOAD from a database row: based on that row — unless the load saved by itself (that save is the newer base). */
export function adoptLoadedBase(game: IGame, base: JournalBase): void {
  const journal = journalOf(game);
  if (journal.base !== undefined || journal.off !== undefined) {
    return;
  }
  journal.base = base;
  journal.entries = [];
  journal.epoch++;
}

/** The journal is OFF until the next save (`why` — the defect that turned it off): no base, no entries. */
export function disableAnswerJournal(game: IGame, why: string): void {
  const journal = journalOf(game);
  journal.base = undefined;
  journal.entries = [];
  journal.off = why;
}

/** The base an answer starts on. */
export function journalEpoch(game: IGame): number {
  return journalOf(game).epoch;
}

/** An ACCEPTED answer — an entry, unless the table saved while it was applied (or has no base to go back to). */
export function recordAnswer(game: IGame, entry: JournalEntry, epochBefore: number): void {
  const journal = journalOf(game);
  if (journal.base === undefined || journal.epoch !== epochBefore) {
    return;
  }
  journal.entries.push(entry);
}

/** What a rebuild goes back to. */
export function answerJournalOf(game: IGame): Readonly<{base: JournalBase | undefined, entries: ReadonlyArray<JournalEntry>, epoch: number, off: string | undefined}> {
  return journalOf(game);
}

/** The rebuilt table takes the live one's place — and its journal: the same base, the same answers since. */
export function moveAnswerJournal(from: IGame, to: IGame): void {
  journals.set(to, journalOf(from));
  journals.delete(from);
}

/*
 * A TABLE BEING REBUILT is not the live one yet: it persists nothing and announces nothing (`Game.save`,
 * `Game.notifyStateChange` — the swap announces the table once), and its answers are no entries of any journal.
 * The rebuild is synchronous from its first line to its last, so «a rebuild is in progress» is a fact of the process.
 */
let rebuilding = 0;

export function tableRebuildInProgress(): boolean {
  return rebuilding > 0;
}

export function duringTableRebuild<T>(rebuild: () => T): T {
  rebuilding++;
  try {
    return rebuild();
  } finally {
    rebuilding--;
  }
}
