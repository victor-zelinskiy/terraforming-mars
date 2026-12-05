#!/usr/bin/env node
/**
 * THE KERNEL'S STATE SPACE — WALKED OR DECLARED (FREEZE ZERO, stage 4 — docs/claude/console/freeze-zero/PLAN.md § 8:
 * «machine moves 100 % walked-or-declared; flows 100 %»).
 *
 * One pass of the monkey walks a part of the space, and its report says which (`monkey-report` § THE KERNEL'S STATE
 * SPACE). The stage's number is over EVERY pass there is — the plain walk, the guided one, the reload, the hidden
 * page, the broken wire, each seed — so this reads several passes' directories at once, unions what they walked and
 * holds the rest against the ledger of what is declared unwalked WITH A REASON:
 *
 *   tests/client/bottle/kernelUnwalked.json — {flows, frames, moves}: each key the union of the passes never walked,
 *   with its `why` ('' — nobody has said yet: the stage's debt).
 *
 *   node scripts/kernel-walked.mjs <pass dir> [<pass dir> …]            the numbers, and what the ledger does not hold
 *   node scripts/kernel-walked.mjs <pass dir> … --write                 rewrite the ledger: what the union walked
 *                                                                       LEAVES it, what it never walked stays with its
 *                                                                       reason, a key new to it enters with `why: ''`
 *   node scripts/kernel-walked.mjs <pass dir> … --gate                  exit 3 when a key is neither walked nor on
 *                                                                       the ledger (the ledger is stale — or the
 *                                                                       passes given are fewer than it was written from)
 *   … --ledger=autopilot                                                THE AUTOPILOT's OWN ledger (stage 6 — «the
 *                                                                       autopilot covers every situation of the game»):
 *                                                                       `tests/client/bottle/autopilotUnwalked.json`, held
 *                                                                       against the autopilot's passes alone (the box's
 *                                                                       lanes, CI's browser and bottle) — what no whole
 *                                                                       game of the pilot walks, each with its reason
 *
 * A pass directory is what the monkey writes (`<dir>/cause-classes/*.json`, each with the page's `coverage`).
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {aggregateCoverage, findCauseFiles} from './monkey-report.mjs';
import {flowUniverse} from './flow-universe.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEDGER = path.join(ROOT, 'tests', 'client', 'bottle', 'kernelUnwalked.json');
const AUTOPILOT_LEDGER = path.join(ROOT, 'tests', 'client', 'bottle', 'autopilotUnwalked.json');

/**
 * Every parsed `cause-classes` file under the pass directories given — read WHERE CI KEEPS THEM too (stage M ⑥): the
 * Autopilot's report job downloads each world's artifacts, and a game's files sit several folders down
 * (`<world>-results/<artifact>/.e2e-remote/bottle-autopilot/cause-classes/`) — the report's own finder walks them. A folder
 * that IS a list of cause files (no `cause-classes` under it) is read as one.
 */
export function readPasses(dirs) {
  const files = [];
  for (const dir of dirs) {
    const found = findCauseFiles(dir);
    const names = found.length > 0 ? found :
      fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith('.json')).sort().map((n) => path.join(dir, n)) : [];
    for (const name of names) {
      try {
        files.push(JSON.parse(fs.readFileSync(name, 'utf8')));
      } catch {
        // (a file cut by a killed shard — it carries nothing to union)
      }
    }
  }
  return files;
}

/**
 * THE PASSES BY WORLD (stage M ⑥ — «coverage is per world»): `bottle=<dir>` names the world a pass was played in; a folder
 * given with no name is the unnamed world `''` (the passes as this script always read them — stage 4's union). The worlds
 * keep the order they were first named in.
 */
export function passesByWorld(args) {
  const worlds = new Map();
  for (const arg of args.filter((a) => !a.startsWith('--'))) {
    const named = /^([a-z][a-z0-9-]*)=(.+)$/.exec(arg);
    const world = named === null ? '' : named[1];
    const dir = named === null ? arg : named[2];
    worlds.set(world, [...(worlds.get(world) ?? []), dir]);
  }
  return [...worlds.entries()].map(([world, dirs]) => ({world, dirs}));
}

/** What the union of the passes NEVER walked: `{flows: [id], frames: [id], moves: {machine: [edge]}}`. */
export function unwalkedOf(coverage) {
  return {
    flows: [...coverage.flows.never].sort(),
    frames: [...coverage.frames.never].sort(),
    moves: Object.fromEntries(Object.entries(coverage.machines).map(([machine, row]) => [machine, [...row.never].sort()])),
  };
}

/** The moves the passes MADE that their machine's universe does not hold: `move <machine> · <edge>`. */
export function unlistedOf(coverage) {
  return Object.entries(coverage.machines).flatMap(([machine, row]) => (row.unlisted ?? []).map((edge) => `move ${machine} · ${edge}`)).sort();
}

/** The ledger as `{flows: {id: why}, frames: {id: why}, moves: {machine: {edge: why}}}` (empty when there is none). */
export function readLedger(file = LEDGER, world = '') {
  if (!fs.existsSync(file)) {
    return {flows: {}, frames: {}, moves: {}};
  }
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (raw.worlds === undefined) {
    return {flows: raw.flows ?? {}, frames: raw.frames ?? {}, moves: raw.moves ?? {}};
  }
  // A LEDGER PER WORLD (the autopilot's — stage M ⑥): a named world reads its own rows; the unnamed world (the union of the
  // passes) reads the rows declared for EVERY world — a key one world may leave unwalked and another may not is no excuse
  // for their union.
  if (world !== '') {
    const w = raw.worlds[world] ?? {};
    return {flows: w.flows ?? {}, frames: w.frames ?? {}, moves: w.moves ?? {}};
  }
  const all = Object.values(raw.worlds);
  const common = (pick) => {
    const first = all.length === 0 ? {} : pick(all[0]) ?? {};
    return Object.fromEntries(Object.entries(first).filter(([key]) => all.every((w) => (pick(w) ?? {})[key] !== undefined)));
  };
  const machines = new Set(all.flatMap((w) => Object.keys(w.moves ?? {})));
  return {
    flows: common((w) => w.flows), frames: common((w) => w.frames),
    moves: Object.fromEntries([...machines].map((m) => [m, common((w) => (w.moves ?? {})[m])])),
  };
}

/**
 * The union held against the ledger. `missing` — never walked and not on the ledger; `stale` — on the ledger and
 * walked by these passes (it leaves at the next `--write`); `undeclared` — on the ledger with no reason (the debt).
 */
export function judgeWalked(unwalked, ledger) {
  const missing = [];
  const stale = [];
  const undeclared = [];
  const hold = (group, keys, rows) => {
    const never = new Set(keys);
    for (const key of keys) {
      if (rows[key] === undefined) {
        missing.push(`${group} · ${key}`);
      } else if (rows[key] === '') {
        undeclared.push(`${group} · ${key}`);
      }
    }
    for (const key of Object.keys(rows)) {
      if (!never.has(key)) {
        stale.push(`${group} · ${key}`);
      }
    }
  };
  hold('flow', unwalked.flows, ledger.flows);
  hold('frame', unwalked.frames, ledger.frames);
  for (const machine of new Set([...Object.keys(unwalked.moves), ...Object.keys(ledger.moves)])) {
    hold(`move ${machine}`, unwalked.moves[machine] ?? [], ledger.moves[machine] ?? {});
  }
  return {missing, stale, undeclared};
}

function main() {
  const args = process.argv.slice(2);
  const named = passesByWorld(args);
  const dirs = named.flatMap((p) => p.dirs);
  const world = named.length === 1 ? named[0].world : '';
  const ledgerArg = args.find((a) => a.startsWith('--ledger='))?.slice('--ledger='.length);
  const ledgerFile = ledgerArg === undefined ? LEDGER : ledgerArg === 'autopilot' ? AUTOPILOT_LEDGER : path.resolve(ledgerArg);
  if (dirs.length === 0) {
    console.error('usage: node scripts/kernel-walked.mjs <pass dir> [<pass dir> …] [--write | --gate]');
    process.exit(2);
  }
  const files = readPasses(dirs);
  const coverage = aggregateCoverage(files, flowUniverse().flows);
  if (coverage === undefined) {
    console.error('[kernel-walked] no walk of these passes carried coverage');
    process.exit(2);
  }
  const unwalked = unwalkedOf(coverage);
  const ledger = readLedger(ledgerFile, world);
  const verdict = judgeWalked(unwalked, ledger);
  const moves = Object.values(coverage.machines).reduce((a, row) => ({all: a.all + row.moves, made: a.made + row.made}), {all: 0, made: 0});
  console.log(`THE KERNEL'S STATE SPACE, OVER ${dirs.length} PASS(ES) — ${coverage.walks} walk(s), ${coverage.keys} key(s)`);
  console.log(`flows   ${coverage.flows.opened} of ${coverage.flows.declared} opened (${coverage.flows.pct} %) — never ${unwalked.flows.length}`);
  console.log(`frames  ${coverage.frames.opened} of ${coverage.frames.kinds} (${coverage.frames.pct} %) — never ${unwalked.frames.length}`);
  for (const [machine, row] of Object.entries(coverage.machines)) {
    console.log(`machine ${machine.padEnd(9)} ${row.made} of ${row.moves} moves (${row.pct} %) — never ${row.never.length}`);
  }
  console.log(`moves   ${moves.made} of ${moves.all} in all`);
  console.log(`the ledger: declared with a reason ${Object.values(ledger.flows).filter((w) => w !== '').length + Object.values(ledger.frames).filter((w) => w !== '').length +
    Object.values(ledger.moves).reduce((a, rows) => a + Object.values(rows).filter((w) => w !== '').length, 0)} · ` +
    `UNDECLARED (the debt) ${verdict.undeclared.length} · not on it ${verdict.missing.length} · walked since it was written ${verdict.stale.length}`);
  if (args.includes('--write') && JSON.parse(fs.readFileSync(ledgerFile, 'utf8')).worlds !== undefined) {
    console.error('[kernel-walked] the ledger is per world — its rows are written by hand, each with its reason, and only shrink (autopilotOpenCeiling.json)');
    process.exit(2);
  }
  if (args.includes('--write')) {
    const keep = (keys, rows) => Object.fromEntries(keys.map((key) => [key, rows[key] ?? '']));
    const next = {
      note: ledgerFile === AUTOPILOT_LEDGER ?
        'THE KERNEL\'S STATE SPACE THAT NO WHOLE GAME OF THE AUTOPILOT WALKS — each key with the reason the pilot may leave it unwalked ' +
        '(\'\' = nobody has said yet: the debt of stage 6). Rewritten by `node scripts/kernel-walked.mjs <autopilot passes…> --ledger=autopilot --write`. FREEZE ZERO, stage 6.' :
        'THE KERNEL\'S STATE SPACE THAT NO PASS WALKS — each key with the reason it may stand unwalked (\'\' = nobody has said yet). ' +
        'Rewritten by `node scripts/kernel-walked.mjs <passes…> --write`: a key the passes walked leaves, the reasons are kept. FREEZE ZERO, stage 4.',
      flows: keep(unwalked.flows, ledger.flows),
      frames: keep(unwalked.frames, ledger.frames),
      moves: Object.fromEntries(Object.entries(unwalked.moves).map(([machine, keys]) => [machine, keep(keys, ledger.moves[machine] ?? {})])),
    };
    fs.writeFileSync(ledgerFile, `${JSON.stringify(next, null, 1)}\n`);
    console.log(`→ ${path.relative(ROOT, ledgerFile)} rewritten`);
    return;
  }
  for (const line of verdict.missing.slice(0, 40)) {
    console.log(`  NOT ON THE LEDGER  ${line}`);
  }
  // A MOVE A WALK MADE THAT THE UNIVERSE DOES NOT HOLD — off a machine's protocol (the frame's: `consoleWorkspaceFrame.
  // FRAME_PROTOCOL`), or a hole in its sample events. Either is a decision somebody owes, never a number that passed.
  const unlisted = unlistedOf(coverage);
  for (const line of unlisted) {
    console.log(`  WALKED OFF THE UNIVERSE  ${line}`);
  }
  if (args.includes('--gate') && (verdict.missing.length > 0 || unlisted.length > 0)) {
    if (verdict.missing.length > 0) {
      console.error(`[kernel-walked] ${verdict.missing.length} key(s) neither walked by these passes nor declared — walk them, or run with every pass the ledger was written from`);
    }
    if (unlisted.length > 0) {
      console.error(`[kernel-walked] ${unlisted.length} move(s) walked that no machine's universe holds — widen the protocol with the walk that makes the move, or fix the product`);
    }
    process.exit(3);
  }
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
