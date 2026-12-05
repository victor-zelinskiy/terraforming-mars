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
 * THE GATE judges only what ONE pass can prove (agreed with the program, 2026-12-03 — every night deals a fresh range, so a
 * key honestly reached last night may be unreached tonight, and a gate on «open» would flap):
 *   ① a DECLARED row this pass WALKED — the declaration is falsified and falls (the law of every excuse, stage M ③);
 *   ② a move walked off its machine's universe; a declared row with no reason; a world expected and missing; no sha;
 *   ③ THE RATCHET ON A WINDOW — the union of this pass and the last whole passes before it (`--history`): per world its open
 *      count may only fall (`--ceiling`); a fall is printed, to be locked in by the diff that lowers the ceiling.
 * The open rows of THIS pass are printed per world and never red. Stage 4's number is the UNION of the worlds: printed too.
 *
 *   node scripts/ci/coverage-ledger.mjs bottle=<dir> browser=<dir> player=<dir> [--expect bottle,browser,player]
 *        [--games bottle=24,browser=24,player=6] [--sha <sha>] [--history <dir>] [--window 4]
 *        [--ledger <file>] [--ceiling <file>] [--out <file>] [--gate]
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {aggregateCoverage, findCauseFiles, lastAttempts} from '../monkey-report.mjs';
import {flowUniverse} from '../flow-universe.mjs';
import {passesByWorld} from '../kernel-walked.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const LEDGER = path.join(ROOT, 'tests', 'client', 'bottle', 'autopilotUnwalked.json');
export const CEILING = path.join(ROOT, 'tests', 'client', 'bottle', 'autopilotOpenCeiling.json');

/** One key of the kernel's state space, as both the ledger and this report name it. */
export const flowKey = (id) => `flow · ${id}`;
export const frameKey = (id) => `frame · ${id}`;
export const moveKey = (machine, edge) => `move ${machine} · ${edge}`;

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
 * THE WINDOW: the union of what this pass and the earlier WHOLE passes walked in one world, held against the world's
 * universe now and its ledger — the open keys of the window. `history` — earlier ledgers' `{worlds: {<world>: {walked}}}`.
 */
export function windowOpen(world, kernel, ledger, history) {
  const walked = new Set(kernel.walked);
  for (const earlier of history) {
    for (const key of earlier?.kernel?.worlds?.[world]?.walked ?? []) {
      walked.add(key);
    }
  }
  return kernel.universe.filter((key) => !walked.has(key) && !ledger.has(key)).sort();
}

/**
 * THE VERDICT of one pass — the reds of ① ② ③ with their words; never «open» of the pass itself.
 * `worlds` — `{<world>: {kernel, column, windowOpen}}`; `expect` — the worlds the pass was asked to play; `ceiling` —
 * `{open: {<world>: n}}`.
 */
export function ledgerVerdict({sha, expect, worlds, ceiling}) {
  const reasons = [];
  const notes = [];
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
    const cap = ceiling?.open?.[world];
    if (cap === undefined) {
      reasons.push(`${world}: no ceiling for its window's open keys (${w.windowOpen.length} now) — write it in the ceiling file`);
    } else if (w.windowOpen.length > cap) {
      reasons.push(`${world}: the window's open keys rose ${cap} → ${w.windowOpen.length} — a key no recent pass walks and nobody declared`);
    } else if (w.windowOpen.length < cap) {
      notes.push(`${world}: the window's open keys fell ${cap} → ${w.windowOpen.length} — lock it in: lower the ceiling`);
    }
  }
  return {pass: reasons.length === 0, reasons, notes};
}

/** The ledger's JSON — what is uploaded and what the next passes read as their history. */
export function buildLedger({sha, run, expect, games, worlds, verdict, windowPasses}) {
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
    whole: expect.every((world) => worlds[world] !== undefined && (games?.[world] === undefined || worlds[world].kernel.walks >= games[world])),
    kernel: {
      worlds: Object.fromEntries(Object.entries(worlds).map(([world, w]) => [world, {
        walks: w.kernel.walks, counts: w.column.counts, walked: w.kernel.walked, open: w.column.open,
        declared: Object.keys(w.column.column).filter((key) => w.column.column[key] === 'declared').sort(),
        windowOpen: w.windowOpen,
      }])),
      union: {universe: universe.size, walked: union.size, never: [...universe].filter((key) => !union.has(key)).sort()},
    },
    windowPasses, verdict,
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
export function readHistory(dir, k) {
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
          if (ledger.whole === true) {
            found.push({ledger, at: Number(ledger.run ?? 0)});
          }
        } catch {
          // (a cut file is no point of the window)
        }
      }
    }
  };
  walk(dir, 0);
  return found.sort((a, b) => b.at - a.at).slice(0, k).map((f) => f.ledger);
}

function argValue(args, name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function main() {
  const args = process.argv.slice(2);
  const valued = new Set(['--expect', '--games', '--sha', '--history', '--window', '--ledger', '--ceiling', '--out']);
  const positional = args.filter((a, i) => !a.startsWith('--') && !valued.has(args[i - 1]));
  const passes = passesByWorld(positional).filter((p) => p.world !== '');
  const expect = (argValue(args, '--expect') ?? passes.map((p) => p.world).join(',')).split(',').filter((w) => w !== '');
  const games = Object.fromEntries((argValue(args, '--games') ?? '').split(',').filter((g) => g.includes('=')).map((g) => g.split('=')).map(([w, n]) => [w, Number(n)]));
  const sha = argValue(args, '--sha') ?? process.env.GITHUB_SHA ?? '';
  const k = Number(argValue(args, '--window') ?? 4);
  const ledgerRaw = JSON.parse(fs.readFileSync(argValue(args, '--ledger') ?? LEDGER, 'utf8'));
  const ceilingFile = argValue(args, '--ceiling') ?? CEILING;
  const ceiling = fs.existsSync(ceilingFile) ? JSON.parse(fs.readFileSync(ceilingFile, 'utf8')) : {};
  // The window: this pass and up to k − 1 whole passes before it.
  const history = readHistory(argValue(args, '--history'), Math.max(0, k - 1));
  const declared = flowUniverse().flows;
  const worlds = {};
  for (const {world, dirs} of passes) {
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
    worlds[world] = {kernel, column: worldColumn(kernel, ledger), windowOpen: windowOpen(world, kernel, ledger, history)};
  }
  const verdict = ledgerVerdict({sha, expect, worlds, ceiling});
  const out = buildLedger({sha, run: Number(process.env.GITHUB_RUN_ID ?? 0), expect, games, worlds, verdict, windowPasses: history.length + 1});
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
