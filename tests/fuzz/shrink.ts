/*
 * A VIOLATION, SHRUNK (FREEZE ZERO, stage 5 — PLAN.md §8: «every violation is a shrunk seed + a card fix»).
 *
 * A fuzzed game is three hundred answers on a table of ten rules, and a violation is usually a handful of them. A
 * game is played by a TAPE — the draws of each question (`FuzzHooks.tape`) — and a table by its CONFIG, so both can be
 * cut and the game played again: what still names the same class is kept, whatever still names it is tried smaller.
 *  1. nothing after the violation is part of it;
 *  2. the table: every rule it can do without, by the creator's own dependencies (Redux needs Colonies, …);
 *  3. the questions: blocks of them, from half the game down to one, left out;
 *  4. each question's own draws: the first choice of everything (a 0), if that is enough.
 * Every candidate is played whole by the judges of the fuzz — nothing here says what a violation is, only whether the
 * class is still named. Not every class shrinks well (one that needs its cards drawn keeps the draws that drew them),
 * and a read's (`judgeReads`) has no tape: it says which snapshot it was, and nothing more.
 */
import {BoardName} from '../../src/common/boards/BoardName';
import {RandomMAOptionType} from '../../src/common/ma/RandomMAOptionType';
import {FuzzConfig, FuzzGameOptions, FuzzHooks, FuzzResult, runFuzzGame} from './engineFuzz';

/** A violation class at its smallest: the table and the tape that name it, and the run that does. */
export type ShrunkCase = {
  key: string;
  config: FuzzConfig;
  tape: ReadonlyArray<ReadonlyArray<number>>;
  /** Questions answered by the shrunk game, and by the game the class was found in. */
  answers: number;
  from: number;
  /** The rules of the table left on it (\`{}\` — none but its board and its seats). */
  rules: Partial<FuzzGameOptions>;
  humans: number;
  runs: number;
  result: FuzzResult;
};

export type ShrinkLimits = {
  /** Candidates played at the most. */
  runs: number;
  /** Stop starting new candidates after this long. */
  ms: number;
};

/** A table without one rule — and without what needs it. \`undefined\` — nothing to take off. */
function without(options: FuzzGameOptions, rule: keyof FuzzGameOptions): FuzzGameOptions | undefined {
  const rest: FuzzGameOptions = {...options};
  switch (rule) {
  case 'boardName':
    if (options.boardName === BoardName.THARSIS) {
      return undefined;
    }
    rest.boardName = BoardName.THARSIS;
    break;
  case 'automa':
    if (options.automa === undefined) {
      return undefined;
    }
    delete rest.automa;
    break;
  case 'randomMA':
    if (options.randomMA === undefined || options.randomMA === RandomMAOptionType.NONE) {
      return undefined;
    }
    rest.randomMA = RandomMAOptionType.NONE;
    break;
  case 'customProjectCards':
  case 'customCorporationsList':
  case 'customPreludes':
    if (options[rule] === undefined) {
      return undefined;
    }
    delete rest[rule];
    break;
  default:
    if (options[rule] !== true) {
      return undefined;
    }
    (rest as Record<string, unknown>)[rule] = false;
    break;
  }
  // (What needs a rule that is gone goes with it — the creator's own dependencies.)
  if (rest.coloniesExtension !== true) {
    rest.turmoilReduxExpansion = false;
  }
  if (rest.preludeExtension !== true) {
    rest.prelude2Expansion = false;
    delete rest.customPreludes;
  }
  if (rest.venusNextExtension !== true) {
    rest.altVenusBoard = false;
    if (rest.solarPhaseOption === true) {
      rest.solarPhaseOption = false;
    }
  }
  return rest;
}

/**
 * The game of \`config\` cut down to what still names the class \`key\`. \`undefined\` — the class does not name itself
 * again when the game is played by its own tape (then there is nothing to shrink, and the finding stands by its seed).
 */
export function shrink(config: FuzzConfig, key: string, hooks: FuzzHooks, limits: ShrinkLimits): ShrunkCase | undefined {
  const started = Date.now();
  let runs = 0;
  const spent = () => runs >= limits.runs || Date.now() - started > limits.ms;
  /** The game of \`config\` by \`tape\` — and the result, when the class is in it. */
  const names = (candidate: FuzzConfig, tape: ReadonlyArray<ReadonlyArray<number>>): FuzzResult | undefined => {
    runs++;
    try {
      const result = runFuzzGame({...candidate, maxSteps: tape.length}, {...hooks, keepTape: true, tape});
      return result.violations.some((violation) => violation.key === key) ? result : undefined;
    } catch {
      // (A candidate that can't even be played — a table the engine does not take — is not this class.)
      return undefined;
    }
  };

  const first = runFuzzGame(config, {...hooks, keepTape: true});
  const found = first.violations.find((violation) => violation.key === key);
  if (first.tape === undefined || found === undefined) {
    return undefined;
  }
  // What the class was named by: the game, up to the question that raised it (its `step` answers came before).
  const upTo = (result: FuzzResult): ReadonlyArray<ReadonlyArray<number>> => {
    const at = result.violations.find((violation) => violation.key === key)?.step ?? result.steps;
    return (result.tape ?? []).slice(0, at + 1);
  };
  // 1. Nothing after it.
  let tape = upTo(first);
  let best = names(config, tape);
  if (best === undefined) {
    return undefined;
  }
  let smallest = config;

  // 2. The table, rule by rule — with the seats: fewer people, or none of MarsBot's.
  const rules = Object.keys(smallest.options) as Array<keyof FuzzGameOptions>;
  for (let again = true; again && !spent();) {
    again = false;
    for (const rule of rules) {
      const options = without(smallest.options, rule);
      if (options === undefined || spent()) {
        continue;
      }
      const candidate = {...smallest, options};
      const result = names(candidate, tape);
      if (result !== undefined) {
        [smallest, best, again] = [candidate, result, true];
      }
    }
    for (const candidate of [
      ...(smallest.handicaps === undefined ? [] : [{...smallest, handicaps: undefined}]),
      ...(smallest.humans > 1 ? [{...smallest, humans: smallest.humans - 1, handicaps: smallest.handicaps?.slice(1)}] : []),
    ]) {
      const result = spent() ? undefined : names(candidate, tape);
      if (result !== undefined) {
        [smallest, best, again] = [candidate, result, true];
      }
    }
  }

  // 3. The questions, block by block — each size twice over the game, since one cut lets another in.
  for (let size = Math.ceil(tape.length / 2); size >= 1 && !spent(); size = Math.floor(size / 2)) {
    for (let pass = 0, cut = true; pass < 2 && cut; pass++) {
      cut = false;
      for (let at = 0; at + size <= tape.length && !spent();) {
        const candidate = [...tape.slice(0, at), ...tape.slice(at + size)];
        const result = candidate.length === 0 ? undefined : names(smallest, candidate);
        if (result !== undefined) {
          // (What is left of the tape is what the game was really played by: the draws of a cut question went nowhere.)
          tape = upTo(result);
          best = result;
          cut = true;
        } else {
          at += size;
        }
      }
    }
  }

  // 4. Each question's draws, the first choice of everything.
  for (let at = 0; at < tape.length && !spent(); at++) {
    if (tape[at].every((drawn) => drawn === 0)) {
      continue;
    }
    const candidate = tape.map((draws, i) => (i === at ? draws.map(() => 0) : draws));
    const result = names(smallest, candidate);
    if (result !== undefined) {
      tape = upTo(result);
      best = result;
    }
  }

  const {boardName, ...options} = smallest.options;
  const left = Object.fromEntries(Object.entries(options).filter(([, value]) => value !== false && value !== undefined && value !== RandomMAOptionType.NONE));
  return {
    key, config: {...smallest, maxSteps: tape.length}, tape, answers: best.steps, from: found.step, rules: {boardName, ...left} as ShrunkCase['rules'],
    humans: smallest.humans, runs, result: best,
  };
}

/** A shrunk class as a report carries it: what the issue shows (the table, every answer by its seat), and the case itself. */
export type ShrunkReport = {
  answers: number, from: number, runs: number, humans: number, rules: ShrunkCase['rules'], trace: Array<string>,
  /** The table and the tape — what `TM_FUZZ_CASE` plays again. */
  case: {key: string, config: FuzzConfig, tape: ReadonlyArray<ReadonlyArray<number>>},
};

export function describeShrunk(shrunk: ShrunkCase): ShrunkReport {
  const {config, tape, answers, from, runs, humans, rules} = shrunk;
  const replayed = runFuzzGame(config, {tape, keepTrace: true, reload: {every: 1}});
  return {
    answers, from, runs, humans, rules, case: {key: shrunk.key, config, tape},
    trace: (replayed.trace ?? []).map((step) =>
      `${step.step} ${step.seat} ${step.phase}/${step.generation} ${step.type} «${step.title.slice(0, 60)}» [${(step.source ?? '').slice(0, 60)}] ${step.outcome}: ${step.answer.slice(0, 240)}`),
  };
}
