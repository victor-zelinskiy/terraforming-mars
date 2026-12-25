#!/usr/bin/env node
/**
 * THE COVERAGE LEDGER OF ONE PASS (FREEZE ZERO, stage M ⑥ — docs/claude/console/freeze-zero/PLAN.md § 8: «the three coverage
 * ledgers (kernel, cards, input types) produced BY CI per pass with per-world columns; coverage is per commit and per
 * world, “walked” and “declared” are two columns»).
 *
 * One Autopilot pass plays in up to three worlds (the bottle, the browser, the player's lane). For each world this reads its
 * games' cause files and writes, for every key of the kernel's state space (a flow, a frame, a machine's move), ONE of:
 *   walked   — a game of this world, in this pass, walked it;
 *   declared — the ledger says, with its reason, why one pass of this world may leave it unwalked
 *              (`tests/client/bottle/autopilotUnwalked.json`, per world);
 *   open     — neither: stage 6's worklist for this world.
 *
 * THE GATE judges only what ONE pass can prove (stage M ⑥, 2026-12-03 — every night deals a fresh range, so a
 * key honestly reached last night may be unreached tonight, and a gate on «open» would flap):
 *   ① a DECLARED row this pass WALKED — the declaration is falsified and falls (the law of every excuse, stage M ③);
 *   ② a move walked off its machine's universe; a declared row with no reason; a world expected and missing; no sha;
 *   ③ THE RATCHET ON THE RECORD — a key no pass EVER walked and nobody declared (`autopilotRecord.json`, the passes before
 *      this one, this one): per world the count may only fall (`--ceiling`); a fall is printed, to be locked in by the diff
 *      that lowers the ceiling. (It was the union of four passes until 2026-12-25: thirteen nights of ONE commit, ec7dc73b09,
 *      read the browser's window at 11 … 31 and the player's at 35 … 63 against ceilings of 14 and 62. The deal is fresh every
 *      night, and a short window measured the deal.)
 *   ④ A KEY THAT WENT SILENT — walked regularly by the passes before, and by none of the last ones: red when that silence is no
 *      luck (`vanishedKeys`). This is the regression the window was for, and it names its key.
 * The open rows of THIS pass are printed per world and never red. Stage 4's number is the UNION of the worlds: printed too.
 *
 *   node scripts/ci/coverage-ledger.mjs bottle=<dir> browser=<dir> player=<dir> [--expect bottle,browser,player]
 *        [--games bottle=24,browser=24,player=6] [--sha <sha>] [--history <dir>] [--window 24] [--record <file>]
 *   node scripts/ci/coverage-ledger.mjs --history <dir> --expect … --games … --history-full   (exit 0: the window is in <dir>)
 *        [--ledger <file>] [--ceiling <file>] [--scope <file>] [--cards-ledger <file>] [--out <file>] [--gate]
 *   node scripts/ci/coverage-ledger.mjs --learn <dir>   (what the whole passes under <dir> walked joins the record)
 *
 * THE CARDS AXIS rides the same pass: the universe is the committed scope (`autopilotCardScope.json`),
 * «walked» is a card the pilot's own hands played (the door's and the fixture's are columns of their own, never walked),
 * «declared» is `autopilotCardsDeclared.json` per world — and the same three reds and the same window over them.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {aggregateAutopilot, aggregateCoverage, findCauseFiles, lastAttempts, reachableInputTypes} from '../monkey-report.mjs';
import {flowUniverse} from '../flow-universe.mjs';
import {passesByWorld} from '../kernel-walked.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const LEDGER = path.join(ROOT, 'tests', 'client', 'bottle', 'autopilotUnwalked.json');
export const CEILING = path.join(ROOT, 'tests', 'client', 'bottle', 'autopilotOpenCeiling.json');
/** The cards axis: the scope a deck can deal (committed — `autopilot-cards.mts --write`), and what one pass of a world may leave unplayed. */
export const CARD_SCOPE = path.join(ROOT, 'tests', 'client', 'bottle', 'autopilotCardScope.json');
export const CARDS_DECLARED = path.join(ROOT, 'tests', 'client', 'bottle', 'autopilotCardsDeclared.json');
/** The input types one pass of a world may leave unanswered, with their reasons (push C — `{note, worlds: {<world>: {<type>: why}}}`). */
export const TYPES_DECLARED = path.join(ROOT, 'tests', 'client', 'bottle', 'autopilotInputTypesUnanswered.json');

/** What the pilots have EVER walked, per world and axis (`--learn` — `{note, runs, worlds: {<world>: {kernel, cards, types}}}`). */
export const RECORD = path.join(ROOT, 'tests', 'client', 'bottle', 'autopilotRecord.json');
/** How many whole passes the regular walk of a key is read off: this one and the ones before it. */
export const WINDOW_PASSES = 24;
/** A key's silence is no luck below this chance (some 320 keys a world, a pass a night: one false word in a month at most). */
export const VANISHED_CHANCE = 1e-4;

/** One key of the kernel's state space, as both the ledger and this report name it. */
export const flowKey = (id) => `flow · ${id}`;
export const frameKey = (id) => `frame · ${id}`;
export const moveKey = (machine, edge) => `move ${machine} · ${edge}`;
export const cardKey = (name) => `card · ${name}`;
export const typeKey = (type) => `type · ${type}`;

/**
 * WHAT ONE WORLD'S GAMES WALKED: the universe they carry (the declared flows; the frames and the machines' moves each page
 * reports) and the keys of it they walked. `undefined` — no game of the world carried coverage.
 */
export function kernelOfWorld(files, declared) {
  const games = [...lastAttempts(files).values()];
  const coverage = aggregateCoverage(games, declared);
  if (coverage === undefined) {
    return undefined;
  }
  const universe = [];
  const walked = [];
  for (const id of Object.keys(declared)) {
    universe.push(flowKey(id));
  }
  const neverFlows = new Set(coverage.flows.never);
  walked.push(...Object.keys(declared).filter((id) => !neverFlows.has(id)).map(flowKey));
  universe.push(...[...coverage.frames.never, ...coverage.frames.walked].map(frameKey));
  walked.push(...coverage.frames.walked.map(frameKey));
  const unlisted = [];
  for (const [machine, row] of Object.entries(coverage.machines)) {
    universe.push(...[...row.never, ...row.walked].map((edge) => moveKey(machine, edge)));
    walked.push(...row.walked.map((edge) => moveKey(machine, edge)));
    unlisted.push(...(row.unlisted ?? []).map((edge) => moveKey(machine, edge)));
  }
  return {walks: coverage.walks, universe: [...new Set(universe)].sort(), walked: [...new Set(walked)].sort(), unlisted: unlisted.sort()};
}

/**
 * THE LEDGER OF ONE WORLD: `key → why`. The file is per world (`{note, worlds: {<world>: {flows, frames, moves}}}`); a world
 * it does not name has no declared rows.
 */
export function worldLedger(raw, world) {
  const rows = new Map();
  const w = raw?.worlds?.[world];
  if (w === undefined) {
    return rows;
  }
  for (const [id, why] of Object.entries(w.flows ?? {})) {
    rows.set(flowKey(id), why);
  }
  for (const [id, why] of Object.entries(w.frames ?? {})) {
    rows.set(frameKey(id), why);
  }
  for (const [machine, edges] of Object.entries(w.moves ?? {})) {
    for (const [edge, why] of Object.entries(edges)) {
      rows.set(moveKey(machine, edge), why);
    }
  }
  return rows;
}

/**
 * WHAT ONE WORLD'S GAMES PLAYED BY THE PILOT'S OWN HANDS (the cards axis — `tests/testing/cardProvenance.ts`): the scope's
 * cards are the universe and the walked ones are those a game's hands played. Beside them, never red: the scope's cards in
 * play only by the door, the fixture or an unknown hand (`notWalked` — what the door still does for the pilot, and what the
 * pilot could not see), and the cards played off the scope.
 * `undefined` — no whole game of the world.
 */
export function cardsOfWorld(files, scope) {
  const whole = aggregateAutopilot(files);
  if (whole === undefined) {
    return undefined;
  }
  const inScope = new Set(scope.map((row) => cardKey(row.name)));
  const walkedAll = whole.cards.filter((c) => Number(c.walked ?? c.games) > 0).map((c) => cardKey(c.name));
  return {
    walks: whole.games,
    universe: [...inScope].sort(),
    walked: walkedAll.filter((key) => inScope.has(key)).sort(),
    // (A card off the scope is no move off a universe the pilot was given: printed, never red.)
    unlisted: [],
    offScope: walkedAll.filter((key) => !inScope.has(key)).sort(),
    notWalked: whole.cards.filter((c) => Number(c.walked ?? c.games) === 0).map((c) => cardKey(c.name)).filter((key) => inScope.has(key)).sort(),
  };
}

/**
 * THE INPUT TYPES ONE WORLD'S GAMES ANSWERED ON THE SCREEN (push C): the universe is what a table of the premium scope can
 * be asked (`reachable` — `monkey-report.mjs` § inputTypesReach, derived from the code), and a type is walked when a game's
 * screen answered a question of it (its shapes — `tests/testing/questionShape.ts`) or its page sent an answer of it (a
 * composer's batch included). The types the code sends only from out-of-scope modules are printed beside (`excluded`).
 * `undefined` — no whole game of the world, or games whose pilot filed no shapes (an older pilot).
 */
export function typesOfWorld(files, reachable) {
  const whole = aggregateAutopilot(files);
  if (whole === undefined || whole.types === undefined) {
    return undefined;
  }
  const never = new Set(whole.types.never);
  return {
    walks: whole.games,
    universe: reachable.map(typeKey).sort(),
    walked: reachable.filter((type) => !never.has(type)).map(typeKey).sort(),
    unlisted: [],
    excluded: whole.types.excluded,
  };
}

/** The input types one pass of a world may leave unanswered, with their reasons: `type · <type> → why`. */
export function worldTypeLedger(raw, world) {
  return new Map(Object.entries(raw?.worlds?.[world] ?? {}).map(([type, why]) => [typeKey(type), why]));
}

/** The cards one pass of a world may leave unplayed, with their reasons: `card · <name> → why` (`{note, worlds: {<world>: {<name>: why}}}`). */
export function worldCardLedger(raw, world) {
  return new Map(Object.entries(raw?.worlds?.[world] ?? {}).map(([name, why]) => [cardKey(name), why]));
}

/** One world's column: every key of its universe as `walked` · `declared` · `open`, and what the pass falsified. */
export function worldColumn(kernel, ledger) {
  const walked = new Set(kernel.walked);
  const column = {};
  const falsified = [];
  const silent = [];
  for (const key of kernel.universe) {
    if (walked.has(key)) {
      column[key] = 'walked';
      if (ledger.has(key)) {
        falsified.push(key);
      }
    } else if (ledger.has(key)) {
      column[key] = 'declared';
    } else {
      column[key] = 'open';
    }
  }
  for (const [key, why] of ledger) {
    if (String(why ?? '').trim() === '') {
      silent.push(key);
    }
  }
  const count = (status) => Object.values(column).filter((s) => s === status).length;
  return {column, counts: {walked: count('walked'), declared: count('declared'), open: count('open')}, falsified: falsified.sort(), silent: silent.sort(),
    open: Object.keys(column).filter((key) => column[key] === 'open').sort()};
}

/**
 * THE KEYS NOBODY EVER WALKED in one world: what this pass, the earlier WHOLE passes and the record walked, held against the
 * world's universe now and its ledger. `history` — earlier ledgers' `{worlds: {<world>: {walked}}}`; `record` — the committed
 * memory of the passes whose artifacts are gone (`RECORD`).
 */
export function windowOpen(world, kernel, ledger, history, part = 'kernel', record = undefined) {
  const walked = new Set([...kernel.walked, ...(record?.worlds?.[world]?.[part] ?? [])]);
  for (const earlier of history) {
    for (const key of earlier?.[part]?.worlds?.[world]?.walked ?? []) {
      walked.add(key);
    }
  }
  return kernel.universe.filter((key) => !walked.has(key) && !ledger.has(key)).sort();
}

/** The least a key's rate may be, seen in `seen` of `of` passes (Wilson, one-sided 95 %): a handful of passes proves no habit. */
export function leastRate(seen, of) {
  if (of === 0) {
    return 0;
  }
  const z = 1.64;
  const p = seen / of;
  const middle = p + (z * z) / (2 * of);
  const spread = z * Math.sqrt((p * (1 - p)) / of + (z * z) / (4 * of * of));
  return Math.max(0, (middle - spread) / (1 + (z * z) / of));
}

/**
 * THE KEYS THAT WENT SILENT: walked by the passes before the silence often enough that the passes since would hardly all have
 * missed them. `history` — the earlier whole passes, newest first. The luck of a deal is left alone: a scene one pass in ten
 * meets may be missed for months. Asked of the kernel and of the input types; a CARD is dealt in rotation, and the passes that
 * do not hold it say nothing about it.
 */
export function vanishedKeys(world, kernel, ledger, history, part = 'kernel') {
  const passes = [new Set(kernel.walked), ...history.map((earlier) => new Set(earlier?.[part]?.worlds?.[world]?.walked ?? []))];
  const out = [];
  for (const key of kernel.universe) {
    const silent = passes.findIndex((walked) => walked.has(key));
    if (silent <= 0 || ledger.has(key)) {
      continue; // walked by this very pass, or by none on record
    }
    const before = passes.slice(silent);
    const seen = before.filter((walked) => walked.has(key)).length;
    if ((1 - leastRate(seen, before.length)) ** silent < VANISHED_CHANCE) {
      out.push({key, seen, of: before.length, silent});
    }
  }
  return out;
}

/**
 * THE VERDICT of one pass — the reds of ① ② ③ ④ with their words; never «open» of the pass itself.
 * `worlds` — `{<world>: {kernel, column, windowOpen}}`; `expect` — the worlds the pass was asked to play; `ceiling` —
 * `{open: {<world>: n}}`.
 *
 * `narrow` — the worlds this pass played in fewer games than the ceilings were read off (`narrowWorlds`): one game repeated
 * can falsify a declared row, and it can prove nothing of what recent passes walk — its window is a note, the whole passes
 * are judged on it (2026-12-13: game 251070 clean, the zero bar passed, the pass red over sixteen keys of the last nightly).
 */
export function ledgerVerdict({sha, expect, worlds, ceiling, cards, types, narrow = []}) {
  const reasons = [];
  const notes = [];
  const judgeWindow = (world, what, now, cap, rose) => {
    if (cap === undefined) {
      reasons.push(`${world}: no ceiling for the ${what} nobody ever walked (${now} now) — write it in the ceiling file`);
    } else if (narrow.includes(world)) {
      notes.push(`${world}: the ${what} nobody ever walked stand at ${now}, the ceiling at ${cap} — a narrow pass, the whole ones are judged on it`);
    } else if (now > cap) {
      reasons.push(`${world}: the ${what} nobody ever walked rose ${cap} → ${now} — ${rose}`);
    } else if (now < cap) {
      notes.push(`${world}: the ${what} nobody ever walked fell ${cap} → ${now} — lock it in: \`--learn\` the passes, lower the ceiling`);
    }
  };
  const judgeVanished = (world, vanished) => {
    if (narrow.includes(world)) {
      return;
    }
    for (const {key, seen, of, silent} of vanished ?? []) {
      reasons.push(`${world}: «${key}» went silent — ${seen} of ${of} passes walked it, and none of the last ${silent}`);
    }
  };
  if (typeof sha !== 'string' || sha.trim() === '') {
    reasons.push('the ledger carries no commit sha — a pass that cannot say what it measured is no pass');
  }
  for (const world of expect) {
    if (worlds[world] === undefined) {
      reasons.push(`world «${world}» was asked for and carries no coverage — a pass that is not whole`);
    }
  }
  for (const [world, w] of Object.entries(worlds)) {
    for (const key of w.column.falsified) {
      reasons.push(`${world}: «${key}» is declared unwalkable and this pass WALKED it — its row falls`);
    }
    for (const key of w.column.silent) {
      reasons.push(`${world}: «${key}» is declared with no reason`);
    }
    for (const key of w.kernel.unlisted) {
      reasons.push(`${world}: «${key}» was walked and no machine's universe holds it`);
    }
    judgeWindow(world, 'keys', w.windowOpen.length, ceiling?.open?.[world], 'a key no pass has walked and nobody declared');
    judgeVanished(world, w.vanished);
  }
  // THE CARDS AXIS — the same three reds over the cards the pilot's hands played (`cards` — `{<world>: {kernel, column,
  // windowOpen}}` built from `cardsOfWorld`; absent — a pass judged on the kernel alone).
  for (const [world, w] of Object.entries(cards ?? {})) {
    for (const key of w.column.falsified) {
      reasons.push(`${world}: «${key}» is declared unplayable and this pass's hands PLAYED it — its row falls`);
    }
    for (const key of w.column.silent) {
      reasons.push(`${world}: «${key}» is declared with no reason`);
    }
    judgeWindow(world, 'cards', w.windowOpen.length, ceiling?.cards?.open?.[world], 'a card no pass\'s hands have played and nobody declared');
  }
  if (cards !== undefined) {
    for (const world of expect) {
      if (worlds[world] !== undefined && cards[world] === undefined) {
        reasons.push(`world «${world}» carries the kernel's coverage and no whole game's cards — a pass that is not whole`);
      }
    }
  }
  // THE INPUT-TYPE AXIS (push C) — the same three reds over the types the screen answered (`types` — `{<world>: {kernel,
  // column, windowOpen}}` built from `typesOfWorld`; absent — a pass judged without it).
  for (const [world, w] of Object.entries(types ?? {})) {
    for (const key of w.column.falsified) {
      reasons.push(`${world}: «${key}» is declared unanswered and this pass's screen ANSWERED it — its row falls`);
    }
    for (const key of w.column.silent) {
      reasons.push(`${world}: «${key}» is declared with no reason`);
    }
    judgeWindow(world, 'input types', w.windowOpen.length, ceiling?.types?.open?.[world], 'a type no pass\'s screen has answered and nobody declared');
    judgeVanished(world, w.vanished);
  }
  if (types !== undefined) {
    for (const world of expect) {
      if (worlds[world] !== undefined && types[world] === undefined) {
        reasons.push(`world «${world}» carries the kernel's coverage and no question shapes — a pass that is not whole`);
      }
    }
  }
  return {pass: reasons.length === 0, reasons, notes};
}

/** The ledger's JSON — what is uploaded and what the next passes read as their history. */
export function buildLedger({sha, run, expect, games, worlds, verdict, windowPasses, cards, types}) {
  const union = new Set();
  const universe = new Set();
  for (const w of Object.values(worlds)) {
    w.kernel.walked.forEach((key) => union.add(key));
    w.kernel.universe.forEach((key) => universe.add(key));
  }
  return {
    // (The run's number orders the window: a downloaded file's time is the download's.)
    sha, run: run ?? 0, expect, games,
    // A WHOLE pass — every world asked for, each with as many games as were asked for: the only kind the window reads.
    // (…and, with the cards judged, each world's whole games carry their cards: a world with the kernel and no cards is not whole.)
    whole: expect.every((world) => worlds[world] !== undefined && (games?.[world] === undefined || worlds[world].kernel.walks >= games[world]) &&
      (cards === undefined || cards[world] !== undefined) && (types === undefined || types[world] !== undefined)),
    kernel: {
      worlds: Object.fromEntries(Object.entries(worlds).map(([world, w]) => [world, {
        walks: w.kernel.walks, counts: w.column.counts, walked: w.kernel.walked, open: w.column.open,
        declared: Object.keys(w.column.column).filter((key) => w.column.column[key] === 'declared').sort(),
        windowOpen: w.windowOpen,
      }])),
      union: {universe: universe.size, walked: union.size, never: [...universe].filter((key) => !union.has(key)).sort()},
    },
    ...(cards === undefined ? {} : {cards: cardsPart(cards)}),
    ...(types === undefined ? {} : {types: typesPart(types)}),
    windowPasses, verdict,
  };
}

/** The cards part of the ledger's JSON: per world its column, beside it the door's and the fixture's, and the union. */
function cardsPart(cards) {
  const union = new Set();
  const universe = new Set();
  for (const w of Object.values(cards)) {
    w.kernel.walked.forEach((key) => union.add(key));
    w.kernel.universe.forEach((key) => universe.add(key));
  }
  return {
    worlds: Object.fromEntries(Object.entries(cards).map(([world, w]) => [world, {
      walks: w.kernel.walks, counts: w.column.counts, walked: w.kernel.walked, open: w.column.open,
      declared: Object.keys(w.column.column).filter((key) => w.column.column[key] === 'declared').sort(),
      windowOpen: w.windowOpen, notWalked: w.kernel.notWalked, offScope: w.kernel.offScope,
    }])),
    union: {universe: universe.size, walked: union.size, never: [...universe].filter((key) => !union.has(key)).sort()},
  };
}

/** The input types part of the ledger's JSON: per world its column and the out-of-scope types, and the union. */
function typesPart(types) {
  const union = new Set();
  const universe = new Set();
  for (const w of Object.values(types)) {
    w.kernel.walked.forEach((key) => union.add(key));
    w.kernel.universe.forEach((key) => universe.add(key));
  }
  return {
    worlds: Object.fromEntries(Object.entries(types).map(([world, w]) => [world, {
      walks: w.kernel.walks, counts: w.column.counts, walked: w.kernel.walked, open: w.column.open,
      declared: Object.keys(w.column.column).filter((key) => w.column.column[key] === 'declared').sort(),
      windowOpen: w.windowOpen, excluded: w.kernel.excluded,
    }])),
    union: {universe: universe.size, walked: union.size, never: [...universe].filter((key) => !union.has(key)).sort()},
  };
}

/** The printed table — per world its counts, the reds, then the worklist (this pass's open rows). */
export function renderLedger(ledger) {
  const lines = [`THE COVERAGE LEDGER — ${ledger.sha || '(no sha)'} · worlds ${Object.keys(ledger.kernel.worlds).join(', ') || 'none'} · ${ledger.whole ? 'a whole pass' : 'NOT a whole pass'}`];
  lines.push(`the kernel — per world: walked · declared (with its reason) · open (this pass) · open over the window of ${ledger.windowPasses} pass(es)`);
  for (const [world, w] of Object.entries(ledger.kernel.worlds)) {
    lines.push(`  ${world.padEnd(8)} ${String(w.walks).padStart(3)} game(s) · walked ${w.counts.walked} · declared ${w.counts.declared} · open ${w.counts.open} · window open ${w.windowOpen.length}`);
  }
  lines.push(`  the union of the worlds (stage 4's number): walked ${ledger.kernel.union.walked} of ${ledger.kernel.union.universe} · never ${ledger.kernel.union.never.length}`);
  if (ledger.cards !== undefined) {
    lines.push('the cards — per world: played by the pilot\'s hands · declared (with its reason) · open (this pass) · open over the window · in play only by the door, the fixture or an unknown hand');
    for (const [world, w] of Object.entries(ledger.cards.worlds)) {
      lines.push(`  ${world.padEnd(8)} ${String(w.walks).padStart(3)} game(s) · walked ${w.counts.walked} · declared ${w.counts.declared} · open ${w.counts.open} · window open ${w.windowOpen.length}` +
        ` · not by the hands ${w.notWalked.length}${w.offScope.length > 0 ? ` · off the scope ${w.offScope.length}` : ''}`);
    }
    lines.push(`  the union of the worlds: walked ${ledger.cards.union.walked} of ${ledger.cards.union.universe} · never ${ledger.cards.union.never.length}`);
  }
  if (ledger.types !== undefined) {
    lines.push('the input types — per world: answered on the screen · declared (with its reason) · open (this pass) · open over the window');
    for (const [world, w] of Object.entries(ledger.types.worlds)) {
      lines.push(`  ${world.padEnd(8)} ${String(w.walks).padStart(3)} game(s) · answered ${w.counts.walked} · declared ${w.counts.declared} · open ${w.counts.open} · window open ${w.windowOpen.length}` +
        `${w.open.length > 0 ? ` (${w.open.map((key) => key.replace(/^type · /, '')).join(', ')})` : ''}`);
    }
    lines.push(`  the union of the worlds: answered ${ledger.types.union.walked} of ${ledger.types.union.universe} · never ${ledger.types.union.never.length}`);
  }
  lines.push('');
  lines.push(ledger.verdict.pass ? 'THE LEDGER\'S GATE: pass' : 'THE LEDGER\'S GATE: FAIL');
  for (const reason of ledger.verdict.reasons) {
    lines.push(`  ✘ ${reason}`);
  }
  for (const note of ledger.verdict.notes) {
    lines.push(`  · ${note}`);
  }
  lines.push('');
  lines.push('THE WORKLIST (stage 6) — what this pass left open, per world (never red):');
  for (const [world, w] of Object.entries(ledger.kernel.worlds)) {
    lines.push(`  ${world}: ${w.open.length}`);
    for (const key of w.open.slice(0, 60)) {
      lines.push(`    ${key}`);
    }
    if (w.open.length > 60) {
      lines.push(`    … and ${w.open.length - 60} more (the JSON lists them all)`);
    }
  }
  return lines.join('\n');
}

/** The earlier passes' ledgers under `dir` (any depth) — WHOLE ones only, newest first by their run's number, at most `k`. */
/**
 * Is an earlier pass COMPARABLE to this one — did it play at least as many games in every world they share? A narrow
 * pass (one game repeated, the way a class is reproduced and a cure proven) is never a point of a wider pass's window:
 * its handful of walks would push the wider passes out of the window (2026-12-06: three one-game repeats of game 192002
 * dispatched on main would have stood as the whole window of the next 24-game pass). A wider pass is always a point of
 * a narrower one's. `games` — this pass's games per world (no games named: every whole pass is comparable).
 */
export function comparablePass(earlier, games) {
  const worlds = Object.keys(games ?? {});
  if (worlds.length === 0) {
    return true;
  }
  const played = gamesOf(earlier);
  const shared = worlds.filter((world) => played[world] !== undefined);
  return shared.length > 0 && shared.every((world) => played[world] >= games[world]);
}

/** Did the earlier pass play MORE games than this one in a world they share (and no fewer in any — comparable)? */
export function widerPass(earlier, games) {
  const played = gamesOf(earlier);
  return comparablePass(earlier, games) && Object.keys(games ?? {}).some((world) => played[world] !== undefined && played[world] > games[world]);
}

/** The games an earlier ledger played per world: its `games`, else its kernel's walks — one per GAME. */
function gamesOf(ledger) {
  return Object.fromEntries(Object.keys(ledger?.kernel?.worlds ?? {})
    .map((world) => [world, Number(ledger.games?.[world] ?? ledger.kernel.worlds[world].walks ?? 0)]));
}

export function readHistory(dir, k, games) {
  if (dir === undefined || !fs.existsSync(dir)) {
    return [];
  }
  const found = [];
  const walk = (d, depth) => {
    for (const e of fs.readdirSync(d, {withFileTypes: true})) {
      const full = path.join(d, e.name);
      if (e.isDirectory() && depth < 4) {
        walk(full, depth + 1);
      } else if (e.isFile() && e.name === 'coverage-ledger.json') {
        try {
          const ledger = JSON.parse(fs.readFileSync(full, 'utf8'));
          if (ledger.whole === true && comparablePass(ledger, games)) {
            found.push({ledger, at: Number(ledger.run ?? 0)});
          }
        } catch {
          // (a cut file is no point of the window)
        }
      }
    }
  };
  walk(dir, 0);
  // WIDER passes first, then the newest: a narrow repeat's window is the whole passes its ceilings were read off, never
  // the other repeats beside it (they are comparable too, and newer — the proof run of 2026-12-06 read three of them and
  // stood at 138 open against 16). A pass's equals fill what its wider ones leave.
  return found.sort((a, b) => Number(widerPass(b.ledger, games)) - Number(widerPass(a.ledger, games)) || b.at - a.at)
    .slice(0, k).map((f) => f.ledger);
}

/** The games per world the ceilings were read off (`coverageCeiling` — a 24-game pass, six of them by a player too). */
export const CEILING_GAMES = {bottle: 24, browser: 24, player: 6};

/**
 * THE WINDOW OF ONE WORLD: the earlier passes that played THAT world, the wider first (to the ceilings' width), then the
 * newest. A pass was chosen for all its worlds
 * at once, and a world this pass never played counted: four one-game player passes stood as «wider» than a browser repeat
 * (one player's game against none) and took every place before the 24-game passes beside them — game 251070 clean, the zero
 * bar passed, «the window's open keys rose 14 → 172» (2026-12-13).
 */
export function historyOfWorld(dir, k, world, games) {
  const width = (earlier) => Math.min(gamesOf(earlier)[world], CEILING_GAMES[world] ?? Number.POSITIVE_INFINITY);
  return readHistory(dir, Number.POSITIVE_INFINITY, games === undefined ? undefined : {[world]: games[world] ?? 0})
    .filter((earlier) => gamesOf(earlier)[world] !== undefined)
    .sort((a, b) => width(b) - width(a) || Number(b.run ?? 0) - Number(a.run ?? 0))
    .slice(0, k);
}

/** The worlds a pass played in fewer games than the ceilings were read off (no games named: none). */
export function narrowWorlds(games) {
  return Object.keys(games ?? {}).filter((world) => games[world] < (CEILING_GAMES[world] ?? 0));
}

/**
 * DOES `dir` HOLD THE WINDOW — in every world of `games`, `k` passes as wide as the ceilings were read off (and as this
 * one)? The workflow fetches the earlier passes newest first and asks this after each, never a count of any width.
 */
export function historyFull(dir, k, games) {
  return Object.keys(games).every((world) => historyOfWorld(dir, k, world, games)
    .filter((earlier) => gamesOf(earlier)[world] >= Math.max(games[world], CEILING_GAMES[world] ?? 0)).length >= k);
}

/**
 * WHAT THE PASSES WALKED JOINS THE RECORD — a union, never a replacement: a pass's artifact lives ninety days, and what it
 * walked was walked. A key the universe no longer holds leaves by itself (the gate reads the universe of the pass).
 */
export function learnRecord(record, ledgers) {
  const worlds = {};
  const added = [];
  const names = new Set([...Object.keys(record?.worlds ?? {}), ...ledgers.flatMap((ledger) => Object.keys(ledger?.kernel?.worlds ?? {}))]);
  for (const world of [...names].sort()) {
    worlds[world] = {};
    for (const part of ['kernel', 'cards', 'types']) {
      const known = new Set(record?.worlds?.[world]?.[part] ?? []);
      const all = new Set(known);
      ledgers.forEach((ledger) => (ledger?.[part]?.worlds?.[world]?.walked ?? []).forEach((key) => all.add(key)));
      added.push(...[...all].filter((key) => !known.has(key)).map((key) => `${world} · ${key}`));
      worlds[world][part] = [...all].sort();
    }
  }
  const runs = [...new Set([...(record?.runs ?? []), ...ledgers.map((ledger) => Number(ledger.run ?? 0)).filter((run) => run > 0)])].sort((a, b) => a - b);
  return {record: {note: record?.note ?? RECORD_NOTE, runs, worlds}, added: added.sort()};
}

const RECORD_NOTE = 'WHAT THE AUTOPILOT HAS EVER WALKED, per world and axis: the memory of the coverage ledger (`scripts/ci/coverage-ledger.mjs` § THE ' +
  'RATCHET ON THE RECORD). Written by `node scripts/ci/coverage-ledger.mjs --learn <dir of downloaded autopilot-report artifacts>`, never by hand; it only ' +
  'grows. A key absent here, declared nowhere and walked by no pass is the worklist of stage 6.';

function argValue(args, name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function main() {
  const args = process.argv.slice(2);
  const valued = new Set(['--expect', '--games', '--sha', '--history', '--window', '--ledger', '--ceiling', '--out', '--scope', '--cards-ledger', '--types-ledger', '--record', '--learn']);
  const positional = args.filter((a, i) => !a.startsWith('--') && !valued.has(args[i - 1]));
  const passes = passesByWorld(positional).filter((p) => p.world !== '');
  const expect = (argValue(args, '--expect') ?? passes.map((p) => p.world).join(',')).split(',').filter((w) => w !== '');
  const games = Object.fromEntries((argValue(args, '--games') ?? '').split(',').filter((g) => g.includes('=')).map((g) => g.split('=')).map(([w, n]) => [w, Number(n)]));
  const asked = Object.keys(games).length === 0 ? undefined : Object.fromEntries(expect.map((world) => [world, games[world] ?? 0]));
  const sha = argValue(args, '--sha') ?? process.env.GITHUB_SHA ?? '';
  const k = Number(argValue(args, '--window') ?? WINDOW_PASSES);
  const recordFile = argValue(args, '--record') ?? RECORD;
  const record = fs.existsSync(recordFile) ? JSON.parse(fs.readFileSync(recordFile, 'utf8')) : undefined;
  if (argValue(args, '--learn') !== undefined) {
    const learned = learnRecord(record, readHistory(argValue(args, '--learn'), Number.POSITIVE_INFINITY));
    fs.writeFileSync(recordFile, `${JSON.stringify(learned.record, null, 1)}\n`);
    console.log(`the record: ${learned.record.runs.length} pass(es), ${learned.added.length} key(s) walked for the first time${learned.added.length > 0 ? `\n  ${learned.added.join('\n  ')}` : ''}`);
    return;
  }
  if (args.includes('--history-full')) {
    process.exit(historyFull(argValue(args, '--history'), Math.max(0, k - 1), asked ?? {}) ? 0 : 1);
  }
  const ledgerRaw = JSON.parse(fs.readFileSync(argValue(args, '--ledger') ?? LEDGER, 'utf8'));
  const ceilingFile = argValue(args, '--ceiling') ?? CEILING;
  const ceiling = fs.existsSync(ceilingFile) ? JSON.parse(fs.readFileSync(ceilingFile, 'utf8')) : {};
  // The window of each world: this pass and the whole passes before it that played the world.
  const histories = new Map(passes.map(({world}) => [world, historyOfWorld(argValue(args, '--history'), Math.max(0, k - 1), world, asked)]));
  const declared = flowUniverse().flows;
  const scope = JSON.parse(fs.readFileSync(argValue(args, '--scope') ?? CARD_SCOPE, 'utf8')).cards;
  const cardsRaw = JSON.parse(fs.readFileSync(argValue(args, '--cards-ledger') ?? CARDS_DECLARED, 'utf8'));
  const typesRaw = JSON.parse(fs.readFileSync(argValue(args, '--types-ledger') ?? TYPES_DECLARED, 'utf8'));
  const reachable = reachableInputTypes().reachable;
  const worlds = {};
  const cards = {};
  const types = {};
  for (const {world, dirs} of passes) {
    const history = histories.get(world) ?? [];
    const files = dirs.flatMap((dir) => findCauseFiles(dir)).map((name) => {
      try {
        return JSON.parse(fs.readFileSync(name, 'utf8'));
      } catch {
        return undefined;
      }
    }).filter((f) => f !== undefined);
    const kernel = kernelOfWorld(files, declared);
    if (kernel === undefined) {
      continue;
    }
    const ledger = worldLedger(ledgerRaw, world);
    worlds[world] = {kernel, column: worldColumn(kernel, ledger), windowOpen: windowOpen(world, kernel, ledger, history, 'kernel', record), vanished: vanishedKeys(world, kernel, ledger, history)};
    const played = cardsOfWorld(files, scope);
    if (played !== undefined) {
      const cardLedger = worldCardLedger(cardsRaw, world);
      cards[world] = {kernel: played, column: worldColumn(played, cardLedger), windowOpen: windowOpen(world, played, cardLedger, history, 'cards', record)};
    }
    const answered = typesOfWorld(files, reachable);
    if (answered !== undefined) {
      const typeLedger = worldTypeLedger(typesRaw, world);
      types[world] = {kernel: answered, column: worldColumn(answered, typeLedger), windowOpen: windowOpen(world, answered, typeLedger, history, 'types', record), vanished: vanishedKeys(world, answered, typeLedger, history, 'types')};
    }
  }
  const verdict = ledgerVerdict({sha, expect, worlds, ceiling, cards, types, narrow: narrowWorlds(asked)});
  const out = buildLedger({sha, run: Number(process.env.GITHUB_RUN_ID ?? 0), expect, games, worlds, verdict, windowPasses: Math.max(0, ...[...histories.values()].map((history) => history.length)) + 1, cards, types});
  if (argValue(args, '--out') !== undefined) {
    fs.writeFileSync(argValue(args, '--out'), `${JSON.stringify(out, null, 1)}\n`);
  }
  console.log(renderLedger(out));
  if (args.includes('--gate') && !verdict.pass) {
    process.exit(3);
  }
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
