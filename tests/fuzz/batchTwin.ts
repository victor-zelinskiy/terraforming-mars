/*
 * A BATCH IS ITS ANSWERS, ONE BY ONE (FREEZE ZERO, stage 5). The console composes a card's play or action with every
 * choice collected ahead and posts ONE batch (`PlayerInputBatch` → `applySeatBatch`); the fuzz answered one question at
 * a time, so the route the product plays nearly every card through was never fuzzed. The law it has: a batch lands
 * where the same answers would have landed by themselves — and whatever of it doesn't land (a question that jumped the
 * queue, one whose answer the state has moved from) stays asked, changes nothing, and never turns up later.
 *
 * `batchTwin(config)` plays the game of `config` once, one answer at a time, keeping the table after every answer; then
 * plays it AGAIN, posting each answer together with the next one of the same seat wherever that next one answers a
 * question the first one raised (never a new action menu: nobody composes across those). After each batch the table
 * has to be the one after the second answer — or the one after the first, when the second is still asked: then it is
 * answered by itself, and the table has to be the one after it.
 */
import {InputResponse} from '../../src/common/inputs/InputResponse';
import {SeededRandom} from '../../src/common/utils/Random';
import {BotTurnScheduler} from '../../src/server/automa/BotTurnScheduler';
import {IGame} from '../../src/server/IGame';
import {setServerDiagnosticsSink} from '../../src/server/diagnostics/serverDiagnostics';
import {applySeatAnswer, applySeatBatch} from '../../src/server/inputs/applySeatAnswer';
import {firstDifference, FuzzConfig, newGame, questionLine, runFuzzGame, TraceStep} from './engineFuzz';

export type BatchTwin = {
  /** Answers of the game, the pairs posted as a batch, and how each ended. */
  answers: number, pairs: number, landed: number, waited: number,
  /** Where the batch and the single answers part — the first one only: after it they play different games. */
  parted?: {step: number, first: string, second: string, what: string},
};

/** The question of `after` is the same seat's, asked within the same turn — and no action menu: a new choice, not a step of this one. */
function followsOn(before: TraceStep, after: TraceStep): boolean {
  return after.seat === before.seat && after.phase === before.phase && after.generation === before.generation && after.menu !== true;
}

/**
 * The table, and what every seat is asked of it — without the clock: two games are made at two moments, and a line of
 * the log (and of MarsBot's last turn) says when it was written. The two histories are here as their lengths.
 *
 * …AND WHAT THE ENGINE STILL OWES EVERY SEAT — its deferred queue, which no save holds. Without it two tables can read
 * alike while the game stands in two places: an option whose price is DEFERRED changes nothing a save shows, and the
 * question after it can read exactly like the one it answered (two oceans of one bot turn, each asking «Neptunian
 * Power Consultants» the same thing). A batch whose second answer WAITED was then judged «landed» — the judge went on
 * a step out of step with its own game and named the next answer (#374, seed 2079520090).
 */
function tableLine(game: IGame): string {
  const saved = game.serialize();
  const histories = {gameLog: saved.gameLog.length, gameEvents: (saved.gameEvents ?? []).length};
  return JSON.stringify({...saved, ...histories}, (key, value: unknown) => (CLOCKS.has(key) ? undefined : value)) +
    '\n' + game.players.map(questionLine).join('\n') +
    '\n' + game.players.map((player) => game.deferredActions.queuedFor(player).map(owedLine).join(' ') || '(owes nothing)').join('\n');
}
/** A deferred action as the queue holds it: its kind and its turn in the queue — never its id (a process counter). */
function owedLine(action: {constructor: {name: string}, priority: number}): string {
  return `${action.constructor.name}/${action.priority}`;
}
const CLOCKS: ReadonlySet<string> = new Set(['createdTimeMs', 'timestamp', 'timer', 'lastSaveId']);

/** Where two tables part, for the finding: the first field of the save, or the first question. */
function where(expected: string, actual: string): string {
  const [savedA, ...questionsA] = expected.split('\n');
  const [savedB, ...questionsB] = actual.split('\n');
  const field = firstDifference(JSON.parse(savedA), JSON.parse(savedB));
  if (field !== undefined) {
    return `${field.path}: ${field.live} → ${field.loaded}`;
  }
  // (A seat's question per seat, then what the engine owes each seat — `tableLine`.)
  const at = questionsA.findIndex((question, i) => question !== questionsB[i]);
  const seats = questionsA.length / 2;
  return `${at < seats ? 'a seat\'s question' : 'what the engine owes a seat'}: ${questionsA[at]?.slice(0, 160)} → ${questionsB[at]?.slice(0, 160)}`;
}

export function batchTwin(config: FuzzConfig): BatchTwin {
  // Once, one answer at a time (MarsBot's turns inline: the pace is never the game's — `engineFuzz.spec`).
  const lines: Array<string> = [];
  const single = runFuzzGame(config, {keepTrace: true, paced: false, afterAnswer: (game) => lines.push(tableLine(game))});
  const steps = (single.trace ?? []).filter((step) => step.outcome === 'accepted');
  const out: BatchTwin = {answers: steps.length, pairs: 0, landed: 0, waited: 0};

  // Again, in batches — over the same process draws, and with the console quiet.
  const real = {random: Math.random, log: console.log, warn: console.warn, error: console.error, info: console.info};
  const processRng = new SeededRandom(config.processSeed);
  Math.random = () => processRng.next();
  console.log = console.info = console.warn = console.error = () => {};
  setServerDiagnosticsSink(() => {});
  BotTurnScheduler.getInstance().resetForTesting();
  try {
    const game: IGame = newGame(config);
    const seatOf = (step: TraceStep) => game.players.find((player) => player.color === step.seat)!;
    const answerOf = (step: TraceStep) => JSON.parse(step.answer) as InputResponse;
    const part = (at: number, what: string, expected: string): BatchTwin => {
      const [step, next] = [steps[at], steps[at + 1]];
      out.parted = {
        step: at, first: `${step.type} [${step.source}]`, second: next === undefined ? '-' : `${next.type} [${next.source}]`,
        what: `${what} — ${where(expected, tableLine(game))}`,
      };
      return out;
    };
    for (let at = 0; at < steps.length;) {
      const step = steps[at];
      const next = steps[at + 1];
      if (next === undefined || !followsOn(step, next)) {
        applySeatAnswer(seatOf(step), answerOf(step));
        if (tableLine(game) !== lines[at]) {
          return part(at, 'an answer by itself leads to another table', lines[at]);
        }
        at++;
        continue;
      }
      out.pairs++;
      applySeatBatch(seatOf(step), [answerOf(step), answerOf(next)]);
      const after = tableLine(game);
      if (after === lines[at + 1]) {
        out.landed++;
      } else if (after === lines[at]) {
        // (The second answer waits for its own question, or was dropped: the player is asked, and answers it.)
        out.waited++;
        applySeatAnswer(seatOf(next), answerOf(next));
        if (tableLine(game) !== lines[at + 1]) {
          return part(at, 'the second answer, given by itself after its batch, leads to another table', lines[at + 1]);
        }
      } else {
        return part(at, 'the batch leads to a table neither of its answers does', lines[at + 1]);
      }
      at += 2;
    }
    return out;
  } finally {
    Math.random = real.random;
    console.log = real.log;
    console.info = real.info;
    console.warn = real.warn;
    console.error = real.error;
    setServerDiagnosticsSink(undefined);
  }
}
