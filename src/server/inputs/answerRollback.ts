import type {CardName} from '../../common/cards/CardName';
import type {InputResponse} from '../../common/inputs/InputResponse';
import type {LogMessage} from '../../common/logs/LogMessage';
import type {SerializedTimer} from '../../common/SerializedTimer';
import {Timer} from '../../common/Timer';
import type {PlayerId} from '../../common/Types';
import type {IProjectCard} from '../cards/IProjectCard';
import {GameLoader} from '../database/GameLoader';
import type {IGameLoader} from '../database/IGameLoader';
import {reportServerError} from '../diagnostics/serverDiagnostics';
import {Game} from '../Game';
import type {IGame} from '../IGame';
import type {CardIntakeSegmentLive, IPlayer, RevealQueue} from '../IPlayer';
import type {SerializedGame} from '../SerializedGame';
import type {JournalBase, JournalEntry} from './answerJournal';
import {answerJournalOf, disableAnswerJournal, duringTableRebuild, journalEpoch, moveAnswerJournal, recordAnswer, tableRebuildInProgress} from './answerJournal';
import {movedFacts, stateLine, tableFacts} from './tableFacts';

/*
 * AN ANSWER THAT THROWS HALF-WAY IS NOT KEPT (FREEZE ZERO, stage 5 «the server as an equal» — the plan's record:
 * `docs/claude/console/freeze-zero/PLAN.md` § stage 5; the design is this comment).
 *
 * `applySeatAnswer` promises «a refusal changes nothing». True of a refusal the input's own validation raises before
 * the engine moves; false of a throw HALF-WAY — the card paid, a resource added, then a throw: the route answered 400,
 * the seat was asked again, and the half-done change stayed in the live table and in its next save. Two obvious cures
 * are wrong: a snapshot before the answer loses the deferred queue and every standing question (closures no save
 * holds), and the last save alone loses the seat's first action of its turn (undo off saves at a turn's start only)
 * and, in a SIMULTANEOUS phase, every other seat's answer since.
 *
 * So the table is BUILT AGAIN: the last save, loaded the loader's way (`Game.deserialize`), and every answer the table
 * accepted since (`answerJournal.ts`) replayed through the one function a seat's answer goes through — the throwing one
 * left out. The rebuilt table takes the live one's place in the loader's cache, every page is told (one invalidation),
 * and the refusal goes on to the route as it would have — the seat is asked its question again, by the rebuilt table.
 * A request that read the live table before the swap and sends its body after it is refused as stale by the routes
 * (`routes/promptStaleness.ts` — `validateResidentTable`).
 *
 *  · «THE ANSWER CHANGED THE TABLE» is the engine fuzz's own predicate (`I5-half` / `I5-atomic` — `tableFacts`, one
 *    definition): the facts a player can count, read before every answer (≈ 0.01 ms). A throw that moved none of them
 *    is today's refusal — nothing to undo, the journal untouched.
 *  · THE REBUILD MUST BE THE TABLE THE PLAYERS SAW, or it is not put in. Determinism is the engine's (the save carries
 *    its rng; the fuzz plays games again on exactly this — `I5-state`). It is CHECKED, never trusted, without paying a
 *    serialization for every answer: the rebuilt table's counted facts, log, event stream and rng are held to what they
 *    were before the throwing answer, and a TWIN — the same rebuild, the throwing answer replayed on it — must throw
 *    the same error and serialize equal to the live table as the throw left it (`stateLine`, its clocks and the log's
 *    wall-clock time aside). A rebuild that throws, or does not match, is a DEFECT: said once (the console line with
 *    the game, the hub without ids — `reportServerError`), the live table left exactly as the answer left it (today's
 *    behaviour, never a half-rebuilt one), and the journal OFF until the next save (the same base would fail the same
 *    way, and every later throw would pay two rebuilds to say it again).
 *  · WHAT THE REBUILT TABLE TAKES FROM THE LIVE ONE is only what no rule decides and no save holds: the log's own
 *    times, the seats' clocks and their REVEAL QUEUES as they stood before the answer (the batches on a seat's screen
 *    are moved by its page's acknowledgements, outside any answer — a replay would raise again a batch the page has
 *    already taken; a reveal's cards are the rebuilt table's own, by name), the save counter (the next save is the next
 *    row). For the same reason the reveal queues are no witness of the rebuild: the comparison before the answer reads
 *    the facts without them. `undoCount` moves on by one and `gameAge` past the live table's: every page reads the
 *    table anew (the log may have lost a line the half-answer wrote). Its questions are NEW prompts — the road a reload
 *    and an undo take: a page still holding the old one's stamp is refused as stale and reads the question again. (The
 *    live question is no witness of the old one: its model already shows the half-done change — the stock in a
 *    standard project's preview.)
 *  · WHAT IS NOT COVERED is said as such — a known gap, never a defect: an answer during which the table SAVED (the
 *    last save holds part of it), a table with no save to go back to (or a journal off since a defect), a table the
 *    loader does not serve (a copy, the fuzz's own tables).
 *
 * NOT COVERED by this design (the next step): a throw OUTSIDE an answer (MarsBot's scheduled turn, a timer-driven
 * phase step, a dead table revived by the liveness net) — and a change to the table outside an answer that does not
 * save: the twin then does not match, and the defect is said instead of a rebuild.
 */

/** What an answer is held to — read before it is applied. `undefined` while a table is being rebuilt. */
export type AnswerWatch = {
  readonly entry: JournalEntry;
  readonly epoch: number;
  readonly promptType: string | undefined;
  readonly facts: Readonly<Record<string, string>>;
  readonly logLength: number;
  readonly eventSequence: number;
  readonly rng: number;
  readonly timers: ReadonlyMap<PlayerId, SerializedTimer>;
  readonly reveals: ReadonlyMap<PlayerId, RevealQueue>;
};

/** How a journal entry is answered again — `applySeatAnswer` / `applySeatBatch` themselves, never a copy of them. */
export type ReplayAnswer = (seat: IPlayer, entry: JournalEntry) => void;

/** The loader's side of a rebuild: which table is live, and the swap. */
export type ResidentGames = Pick<IGameLoader, 'peek' | 'notifyGameStateChanged' | 'replaceResident'>;

function copyOf<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** A reveal queue with fresh containers — every card put through `card` (the same card, or the rebuilt table's). */
function revealQueueWith(queue: RevealQueue, card: (card: IProjectCard) => IProjectCard): RevealQueue {
  const segment = (live: CardIntakeSegmentLive): CardIntakeSegmentLive =>
    live.sequence === undefined ? {...live} : {...live, sequence: live.sequence.map((step) => ({...step, card: card(step.card)}))};
  return {
    reveals: queue.reveals.map((reveal) => ({
      ...reveal,
      segments: reveal.segments.map(segment),
      cards: reveal.cards.map(card),
      ...(reveal.sequence === undefined ? {} : {sequence: reveal.sequence.map((step) => ({...step, card: card(step.card)}))}),
      ...(reveal.autoDiscarded === undefined ? {} : {autoDiscarded: reveal.autoDiscarded.map(card)}),
      ...(reveal.pendingAnswer === undefined ? {} : {pendingAnswer: {...reveal.pendingAnswer}}),
    })),
    nextId: queue.nextId,
    held: queue.held.map((held) => ({actionId: held.actionId, segment: segment(held.segment)})),
  };
}

/** Every project card of a table, by name — where a reveal's cards can be: the hands, the tableaux, the deck. */
function projectCardsOf(game: IGame): Map<CardName, IProjectCard> {
  const cards = new Map<CardName, IProjectCard>();
  const add = (some: Iterable<{name: CardName}>) => {
    for (const card of some) {
      if (!cards.has(card.name)) {
        cards.set(card.name, card as IProjectCard);
      }
    }
  };
  for (const seat of game.players) {
    add(seat.cardsInHand);
    add(seat.tableau);
    add(seat.pendingCardIntakes.flatMap((intake) => intake.cards));
    add(seat.draftHand);
    add(seat.researchHand);
    add(seat.dealtProjectCards);
  }
  add(game.projectDeck.drawPile);
  add(game.projectDeck.discardPile);
  return cards;
}

export function watchAnswer(player: IPlayer, kind: JournalEntry['kind'], answers: ReadonlyArray<InputResponse>): AnswerWatch | undefined {
  if (tableRebuildInProgress()) {
    return undefined;
  }
  const game = player.game;
  return {
    entry: {seat: player.id, kind, answers: copyOf(answers), gameAgeBefore: game.gameAge},
    epoch: journalEpoch(game),
    promptType: player.getWaitingFor()?.type,
    facts: tableFacts(game),
    logLength: game.gameLog.length,
    eventSequence: game.events.sequence,
    rng: game.rng.current,
    timers: new Map(game.players.map((seat): [PlayerId, SerializedTimer] => [seat.id, seat.timer.serialize()])),
    reveals: new Map(game.players.map((seat): [PlayerId, RevealQueue] => [seat.id, revealQueueWith(seat.revealQueue(), (card) => card)])),
  };
}

/** The answer was taken: an entry of the table's journal. */
export function answerTaken(player: IPlayer, watch: AnswerWatch | undefined): void {
  if (watch !== undefined) {
    recordAnswer(player.game, watch.entry, watch.epoch);
  }
}

/** The save, loaded the loader's way, and `entries` answered again on it — each on the clock it was answered on. */
function rebuiltTable(live: IGame, base: JournalBase, entries: ReadonlyArray<JournalEntry>, replay: ReplayAnswer): IGame {
  if (live.gameLog.length < base.logLength || live.events.events.length < base.eventLength) {
    throw new Error(`the live histories are shorter than the save's (log ${live.gameLog.length} of ${base.logLength}, events ${live.events.events.length} of ${base.eventLength})`);
  }
  const saved = JSON.parse(base.text) as SerializedGame;
  // (The histories are written at their end only: the save's are the live table's first entries — copied, so the
  // rebuilt table shares nothing with the live one.)
  saved.gameLog = copyOf(live.gameLog.slice(0, base.logLength));
  saved.gameEvents = copyOf(live.events.events.slice(0, base.eventLength));
  const game = Game.deserialize(saved);
  game.undoCount = live.undoCount;
  for (const entry of entries) {
    game.gameAge = entry.gameAgeBefore;
    replay(game.getPlayerById(entry.seat), {...entry, answers: copyOf(entry.answers)});
  }
  return game;
}

/** The state as a save holds it — and the log's last line without its wall-clock time (a replay writes it again). */
function tableLine(game: IGame): string {
  const saved = game.serialize();
  const log = saved.gameLog;
  const last = log[log.length - 1];
  return stateLine(last === undefined ? saved : {...saved, gameLog: [...log.slice(0, -1), {...last, timestamp: 0} as LogMessage]});
}

/** The counted facts without the seats' reveal queues — moved by the pages, carried over, never replayed (the module comment). */
function factsWithoutReveals(facts: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(Object.entries(facts).map(([fact, value]) => [fact, value.replace(/ batches .*$/, '')]));
}

/** Where two lines of the state first part — a short path, for the defect's line. */
function firstParting(a: unknown, b: unknown, at = '', depth = 0): string | undefined {
  if (JSON.stringify(a) === JSON.stringify(b)) {
    return undefined;
  }
  if (depth > 6 || typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return at === '' ? '(root)' : at;
  }
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const found = firstParting((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], `${at}.${key}`, depth + 1);
    if (found !== undefined) {
      return found;
    }
  }
  return at === '' ? '(root)' : at;
}

function errorLine(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

/** The frames of an error's stack (its first line is `errorLine`). */
function framesOf(error: unknown): string {
  return error instanceof Error && typeof error.stack === 'string' ? error.stack.split('\n').slice(1).join('\n') : '';
}

/** What the hub is told: the line without ids, and the stack of the error it is about (the TableLiveness pattern). */
function reportOf(line: string, about: unknown): Error {
  const report = new Error(line);
  const frames = framesOf(about);
  if (frames !== '') {
    report.stack = `${report.name}: ${report.message}\n${frames}`;
  }
  return report;
}

/** Why the rebuilt table is not the one the players saw — `undefined` when it is. */
function mismatch(live: IGame, watch: AnswerWatch, error: unknown, before: IGame, twin: {table: IGame, threw: unknown}): string | undefined {
  const moved = movedFacts(factsWithoutReveals(watch.facts), factsWithoutReveals(tableFacts(before)));
  if (moved.length > 0) {
    return `rebuilt, the table before the answer is another — ${moved.join(' · ')}`;
  }
  if (before.gameLog.length !== watch.logLength || before.events.sequence !== watch.eventSequence || before.rng.current !== watch.rng) {
    return `rebuilt, the table before the answer has another history — log ${before.gameLog.length} (was ${watch.logLength}), ` +
      `events ${before.events.sequence} (was ${watch.eventSequence}), rng ${before.rng.current} (was ${watch.rng})`;
  }
  if (twin.threw === undefined) {
    return 'replayed on the rebuilt table, the answer does not throw';
  }
  if (errorLine(twin.threw) !== errorLine(error)) {
    return `replayed on the rebuilt table, the answer throws another error — ${errorLine(twin.threw)}`;
  }
  const [lived, again] = [tableLine(live), tableLine(twin.table)];
  if (lived !== again) {
    return `replayed on the rebuilt table, the answer leaves another table — they part at «${firstParting(JSON.parse(lived), JSON.parse(again))}»`;
  }
  return undefined;
}

/**
 * The rebuilt table takes from the live one only what no rule decides and no save holds (the module comment), and is
 * told apart by the pages: `undoCount` + 1, `gameAge` past the live table's.
 */
function takeOver(rebuilt: IGame, live: IGame, watch: AnswerWatch): void {
  rebuilt.gameLog = live.gameLog.slice(0, watch.logLength);
  const cards = projectCardsOf(rebuilt);
  for (const seat of rebuilt.players) {
    const timer = watch.timers.get(seat.id);
    if (timer !== undefined) {
      seat.timer = Timer.deserialize(timer);
    }
    const reveals = watch.reveals.get(seat.id);
    if (reveals !== undefined) {
      // (A card the rebuilt table holds nowhere — none should, it is the table before the answer — stays the live one:
      // a reveal only presents its card.)
      seat.adoptRevealQueue(revealQueueWith(reveals, (card) => cards.get(card.name) ?? card));
    }
  }
  rebuilt.lastSaveId = live.lastSaveId;
  rebuilt.undoCount = live.undoCount + 1;
  rebuilt.gameAge = Math.max(rebuilt.gameAge, live.gameAge) + 1;
}

/**
 * AN ANSWER THREW (called by `applySeatAnswer` once what it took back is put back, before the error goes on): when it
 * had changed the table, the table is built again without it and put in the live one's place. Never throws — what
 * cannot be rebuilt is said, and the live table stays as the answer left it.
 */
export function rollBackHalfAnswer(player: IPlayer, watch: AnswerWatch | undefined, error: unknown, replay: ReplayAnswer,
  loader: ResidentGames = GameLoader.getInstance()): void {
  if (watch === undefined) {
    return; // (a replay of a rebuild: its throw is the rebuild's to judge)
  }
  const live = player.game;
  const moved = movedFacts(watch.facts, tableFacts(live));
  if (moved.length === 0) {
    return;
  }
  const journal = answerJournalOf(live);
  // (Without ids: the hub hears this line. The game's id is the console's alone.)
  const story = `${player.color}'s answer threw (${errorLine(error)}) after it had changed the table — ${moved.join(' · ')}`;
  const context = `phase ${live.phase}, generation ${live.generation}, prompt ${watch.promptType ?? '(none)'}, ` +
    `journal: ${journal.entries.length} answer(s) since the last save`;
  const stack = (about: unknown) => (framesOf(about) === '' ? '' : `\n${errorLine(about)}\n${framesOf(about)}`);
  const notCovered = (why: string) => console.warn(`[answer-rollback] NOT COVERED — game ${live.id}: ${story}; ${why} (${context}). ` +
    `The table is left as the answer left it.${stack(error)}`);
  const defect = (why: string, about: unknown = error) => {
    console.error(`[answer-rollback] DEFECT — game ${live.id}: ${story}; ${why} (${context}). The table is left as the answer left it, ` +
      `and its journal is off until the next save.${stack(about)}`);
    reportServerError('an answer that threw half-way could not be rolled back', reportOf(`${story}; ${why} (${context})`, about));
    disableAnswerJournal(live, why);
  };
  try {
    const base = journal.base;
    if (base === undefined) {
      notCovered(journal.off === undefined ? 'the table has no save to be rebuilt from' :
        `its journal is off until the next save (a rebuild of it failed: ${journal.off})`);
      return;
    }
    if (journal.epoch !== watch.epoch) {
      notCovered('the table SAVED while the answer was applied — the last save holds part of it');
      return;
    }
    if (loader.replaceResident === undefined || loader.peek(live.id) !== live) {
      notCovered('it is not the table the loader serves');
      return;
    }
    const entries = [...journal.entries];
    const before = duringTableRebuild(() => rebuiltTable(live, base, entries, replay));
    const twin = duringTableRebuild(() => {
      const table = rebuiltTable(live, base, entries, replay);
      table.gameAge = watch.entry.gameAgeBefore;
      try {
        replay(table.getPlayerById(watch.entry.seat), {...watch.entry, answers: copyOf(watch.entry.answers)});
      } catch (threw) {
        return {table, threw};
      }
      return {table, threw: undefined};
    });
    const why = mismatch(live, watch, error, before, twin);
    if (why !== undefined) {
      defect(why);
      return;
    }
    takeOver(before, live, watch);
    if (loader.replaceResident?.(live, before) !== true) {
      defect('the loader did not take the rebuilt table');
      return;
    }
    moveAnswerJournal(live, before);
    loader.notifyGameStateChanged(before);
    const done = `rebuilt from its last save and ${entries.length} answer(s) since — the seat is asked again`;
    console.warn(`[answer-rollback] game ${live.id}: ${story}; ${done} (${context}).${stack(error)}`);
    reportServerError('an answer that threw half-way was rolled back', reportOf(`${story}; ${done} (${context})`, error));
  } catch (err) {
    defect(`the rebuild threw — ${errorLine(err)}`, err);
  }
}
