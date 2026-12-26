#!/usr/bin/env node
/*
 * THE GATE OF THE ENGINE FUZZ (FREEZE ZERO, stage 5) — a night is several shards, and «zero violations» is worth what
 * they played.
 *
 *   node scripts/ci/fuzz-gate.mjs <dir of the shards' reports> --shards <how many there must be> --out <merged.json>
 *                                 [--answers <the night's floor>] [--baseline tests/fuzz/engineFuzzBaseline.json]
 *                                 [--unplayed tests/fuzz/engineFuzzUnplayed.json]
 *
 * Merges the shards' reports (`TM_FUZZ_OUT` of `tests/fuzz/engineFuzz.spec.ts`) into one, and says everything the night
 * was short of — each a reason of its own, in `gate.reasons` of the merged report (`findings.mjs from-fuzz` files them):
 *   · `shards` — a shard never came; `cut` — one ended before its last game; `seeds` — two played the same games;
 *     `spaces` — two versions of the tables; `stuck` — a game stopped and no class says why;
 *   · `classes` — a violation class the baseline does not hold;
 * and, when the run is held to a NIGHT's volume (`--answers`), also:
 *   · `volume` — fewer answers than that; `views` — answers whose seat's whole view was never built; `reload` — saves
 *     never loaded and judged; `rolled-back` — not one of the saves a restart comes back to, where the game went on; `pending` — not one save of a pending turn of MarsBot's was; `reads` — a read of the
 *     console's that never once had a body to read (`pageReads.ts`); `batches` — no game played again in batches
 *     (`batchTwin.ts`), or not one batch whose second answer waited for its own question; `campaigns` — no campaign
 *     played to its finale, or none of them carried a card over or took a bid (`campaignFuzz.ts`); `shown` — not one
 *     number of a seat's reward page was held to what its sitting paid (`shownIsPaid.ts`); `chips` — fewer plays and
 *     actions than games had their chips held to what the card paid, or the table's answers to what they paid (`chipsArePaid.ts`);
 *     `cells` — fewer tiles than games had their cell's dossier held to what the tile paid (`cellIsPaid.ts`); `picks` — not one
 *     card picked for a gain was held to what its picker said of it (`pickIsPaid.ts`);
 *   · `unplayed` — a name of a coverage axis nobody played in any shard (`fuzzCoverage.ts`), and not on the list of
 *     names that have a reason; `outside` — a name that was played and is in no axis' list: the list is wrong.
 *
 * Exit 0 — nothing; 1 — reasons; 2 — it could not judge (no directory, a report that is not JSON).
 */
import * as fs from 'node:fs';
import * as path from 'node:path';

const args = process.argv.slice(2);
const dir = args[0];
const flag = (name, fallback = '') => {
  // (The LAST one counts: the workflow's own arguments come first.)
  const at = args.lastIndexOf(`--${name}`);
  return at < 0 || args[at + 1] === undefined ? fallback : args[at + 1];
};
if (dir === undefined || !fs.existsSync(dir)) {
  console.error('usage: node scripts/ci/fuzz-gate.mjs <dir of the shards\' reports> --shards <n> --out <file> [--answers <n>] [--baseline <file>] [--unplayed <file>]');
  process.exit(2);
}
const expected = Number(flag('shards', '1'));
const floor = Number(flag('answers', '0'));
const readJson = (file, fallback) => (file !== '' && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback);
const known = readJson(flag('baseline'), {}).classes ?? {};
const unplayed = readJson(flag('unplayed'), {}).names ?? {};

const files = [];
(function walk(at) {
  for (const entry of fs.readdirSync(at, {withFileTypes: true})) {
    const file = path.join(at, entry.name);
    if (entry.isDirectory()) {
      walk(file);
    } else if (/^engine-fuzz.*\.json$/.test(entry.name)) {
      files.push(file);
    }
  }
})(dir);
files.sort();

/** Adds the numbers of `from` into `into`, map by map — the one shape every counter of a report has. */
function addCounts(into, from) {
  for (const [key, value] of Object.entries(from ?? {})) {
    if (typeof value === 'number') {
      into[key] = (into[key] ?? 0) + value;
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      into[key] ??= {};
      addCounts(into[key], value);
    }
  }
  return into;
}
/** The names every list holds — one list per report, per axis. */
const inEvery = (lists) => (lists.length === 0 ? [] : lists[0].filter((name) => lists.every((list) => list.includes(name))));

let reports;
try {
  reports = files.map((file) => ({file: path.relative(dir, file).replace(/\\/g, '/'), ...JSON.parse(fs.readFileSync(file, 'utf8'))}));
} catch (err) {
  console.error(`a shard's report can't be read: ${err.message}`);
  process.exit(2);
}

const merged = {
  at: new Date().toISOString(),
  space: reports[0]?.space ?? null, firstSeed: Math.min(...reports.map((report) => report.firstSeed)), shards: reports.length,
  games: 0, steps: 0, views: 0, cells: 0, picks: 0, botTurns: 0, refused: 0, ended: 0, capped: 0, stuck: 0, ms: 0,
  reload: {saved: 0, moved: 0, judged: 0, pending: 0, rolledBack: 0},
  campaigns: {played: 0, refused: 0, finished: 0, missions: 0, bids: 0, tenders: 0, cards: 0, preludes: 0, restarts: 0},
  reads: {}, shown: {looks: 0, compared: 0}, chips: {looks: 0, compared: 0, reactions: 0}, batches: {games: 0, pairs: 0, landed: 0, waited: 0}, answered: {}, neverAnswered: inEvery(reports.map((report) => report.neverAnswered ?? [])), refusals: {},
  coverage: {played: {}, missing: {}, outside: {}, boards: {}, modes: {}, phases: {}, expansions: {}, endedAtGeneration: {}, cards: {}},
  classes: [],
};
for (const report of reports) {
  addCounts(merged, Object.fromEntries(['games', 'steps', 'views', 'cells', 'picks', 'botTurns', 'refused', 'ended', 'capped', 'stuck', 'ms'].map((key) => [key, report[key] ?? 0])));
  addCounts(merged.reload, report.reload);
  addCounts(merged.reads, report.reads);
  addCounts(merged.shown, report.shown);
  addCounts(merged.chips, report.chips);
  addCounts(merged.batches, report.batches);
  addCounts(merged.campaigns, report.campaigns);
  addCounts(merged.answered, report.answered);
  addCounts(merged.refusals, report.refusals);
  for (const part of ['played', 'boards', 'modes', 'phases', 'expansions', 'endedAtGeneration', 'cards']) {
    addCounts(merged.coverage[part], report.coverage?.[part]);
  }
  for (const entry of report.classes ?? []) {
    const same = merged.classes.find((one) => one.key === entry.key);
    if (same === undefined) {
      merged.classes.push({...entry});
    } else {
      same.count += entry.count;
      same.games += entry.games;
      if (entry.firstSeed < same.firstSeed) {
        same.firstSeed = entry.firstSeed;
        same.first = entry.first;
      }
    }
  }
}
merged.coverage.distinctCards = Object.keys(merged.coverage.cards).length;
merged.stepsPerSecond = merged.ms === 0 ? 0 : Math.round(merged.steps / (merged.ms / 1000));
// (Either list names an axis: one only «played outside its list» knows is exactly the one worth hearing of.)
const axes = [...new Set(reports.flatMap((report) => [...Object.keys(report.coverage?.missing ?? {}), ...Object.keys(report.coverage?.outside ?? {})]))];
for (const axis of axes) {
  merged.coverage.missing[axis] = inEvery(reports.map((report) => report.coverage?.missing?.[axis] ?? []));
  merged.coverage.outside[axis] = [...new Set(reports.flatMap((report) => report.coverage?.outside?.[axis] ?? []))].sort();
}

// ── WHAT THE NIGHT WAS SHORT OF ─────────────────────────────────────────────────────────────────────────────────────
const reasons = [];
const reason = (kind, what) => reasons.push({kind, what});
if (reports.length < expected) {
  reason('shards', `${reports.length} of ${expected} shards left a report — the games of the others were never judged`);
}
const cut = reports.filter((report) => report.complete !== true);
if (cut.length > 0) {
  reason('cut', `${cut.length} report(s) were written before their last game — the shard was stopped: ${cut.map((report) => report.file).join(', ')}`);
}
const seeds = reports.map((report) => report.firstSeed);
if (new Set(seeds).size < seeds.length) {
  reason('seeds', `two shards begin at the same seed, so they played the same games: ${seeds.join(', ')}`);
}
if (new Set(reports.map((report) => report.space)).size > 1) {
  reason('spaces', `the shards played tables of different versions: ${reports.map((report) => `${report.file} → ${report.space}`).join(', ')}`);
}
if (merged.stuck > 0 && merged.classes.length === 0) {
  reason('stuck', `${merged.stuck} game(s) stopped where nothing could answer, and no class says why`);
}
const unknown = merged.classes.filter((entry) => known[entry.key] === undefined);
if (unknown.length > 0) {
  reason('classes', `${unknown.length} violation class(es) the baseline does not hold: ${unknown.map((entry) => `${entry.key} (seed ${entry.firstSeed})`).join(' · ')}`);
}
if (floor > 0) {
  const share = (part, of) => (of === 0 ? 0 : part / of);
  if (merged.steps < floor) {
    reason('volume', `${merged.steps} answers — a night is held to ${floor}`);
  }
  if (share(merged.views, merged.steps) < 0.99) {
    reason('views', `the seat's whole view was built before ${merged.views} of ${merged.steps} answers`);
  }
  if (share(merged.reload.judged, merged.reload.saved - merged.reload.moved) < 0.95) {
    reason('reload', `${merged.reload.judged} of the ${merged.reload.saved - merged.reload.moved} saves the game stood still after were loaded and judged`);
  }
  if (merged.reload.moved > 0 && merged.reload.rolledBack === 0) {
    reason('rolled-back', `the game went on after ${merged.reload.moved} saves, and not one of those a restart would come back to was loaded`);
  }
  if (merged.botTurns > 0 && merged.reload.pending === 0) {
    reason('pending', `not one save with a turn of MarsBot's pending was loaded and judged (${merged.botTurns} turns were taken)`);
  }
  if (merged.campaigns.finished === 0 || merged.campaigns.cards === 0 || merged.campaigns.bids === 0) {
    reason('campaigns', `${merged.campaigns.played} campaign(s), ${merged.campaigns.finished} to their finale: ${merged.campaigns.cards} cards carried over, ${merged.campaigns.bids} bids`);
  }
  const unread = Object.entries(merged.reads).filter(([route, count]) => count === 0 && !route.endsWith('(no preview)')).map(([route]) => route);
  if (Object.keys(merged.reads).length === 0 || unread.length > 0) {
    reason('reads', unread.length === 0 ? 'no read of a page was sent at all' : `read(s) of the console that never once had a body: ${unread.join(' · ')}`);
  }
  if (merged.shown.compared === 0) {
    reason('shown', `${merged.shown.looks} reward page(s) were read while a sitting paid, and not one number of them was held to what was paid`);
  }
  if (merged.chips.compared < merged.games || merged.chips.reactions < merged.games) {
    reason('chips', `${merged.chips.compared} play(s) and action(s) in ${merged.games} game(s) had their chips held to what the card paid, ` +
      `${merged.chips.reactions} answer(s) of the table to what it paid — fewer than one a game`);
  }
  if (merged.cells < merged.games) {
    reason('cells', `${merged.cells} tile(s) in ${merged.games} game(s) had their cell's dossier held to what they paid — fewer than one a game`);
  }
  if (merged.picks === 0) {
    reason('picks', `not one card picked for a gain was held to what its picker said of it, in ${merged.games} game(s)`);
  }
  if (merged.batches.pairs === 0 || merged.batches.waited === 0) {
    reason('batches', `${merged.batches.games} game(s) were played again in batches: ${merged.batches.pairs} pairs, ${merged.batches.waited} of them waited`);
  }
  const missing = [
    ...axes.flatMap((axis) => merged.coverage.missing[axis].map((name) => `${axis}:${name}`)),
    ...merged.neverAnswered.map((type) => `question:${type}`),
  ].filter((name) => unplayed[name] === undefined);
  if (missing.length > 0) {
    reason('unplayed', `${missing.length} name(s) nobody played in any shard, and no reason says why: ${missing.join(' · ')}`);
  }
  const outside = axes.flatMap((axis) => merged.coverage.outside[axis].map((name) => `${axis}:${name}`));
  if (outside.length > 0) {
    reason('outside', `played, and in no list — the lists of \`fuzzCoverage.ts\` are wrong: ${outside.join(' · ')}`);
  }
}
merged.gate = {floor, reasons};

const out = flag('out');
if (out !== '') {
  fs.mkdirSync(path.dirname(path.resolve(out)), {recursive: true});
  fs.writeFileSync(out, JSON.stringify(merged, null, 2));
}
console.log(`${merged.shards} shard(s): ${merged.games} games · ${merged.steps} answers (${merged.stepsPerSecond}/s) · ${merged.views} whole views · ` +
  `${merged.campaigns.finished} of ${merged.campaigns.played} campaigns finished · ${merged.batches.pairs} pairs in batches · saves ${merged.reload.saved}, judged ${merged.reload.judged}, pending turns' ${merged.reload.pending} · ${merged.botTurns} turns of MarsBot's · ${merged.classes.length} class(es)`);
for (const axis of axes) {
  console.log(`  ${axis}: ${Object.keys(merged.coverage.played[axis] ?? {}).length} played${merged.coverage.missing[axis].length === 0 ? '' : `, ${merged.coverage.missing[axis].length} not yet`}`);
}
if (reasons.length === 0) {
  console.log('The gate is green.');
} else {
  for (const {kind, what} of reasons) {
    console.log(`RED ${kind}: ${what}`);
  }
  process.exitCode = 1;
}
