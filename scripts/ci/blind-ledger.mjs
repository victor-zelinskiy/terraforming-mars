#!/usr/bin/env node
/**
 * THE BLIND LEDGER — FREEZE ZERO, stage M ③: «an excuse carries its evidence and dies by evidence».
 *
 * The bottle (jsdom) is blind wherever a rect or a CSS clock is needed, and files those classes apart
 * (`tests/client/bottle/consoleBottle.ts` · `LAYOUT_BLIND` — each record carries its row's evidence, `dims.blind`). Over
 * one Autopilot pass this ledger judges that border:
 *   1. FALSIFIED — a class the bottle files as blind that the BROWSER report of the same pass names (any tier) is no
 *      border: the row falls, and the pass is red until it is out of `LAYOUT_BLIND` and read as the game's;
 *   2. THE RATCHET — a row's share of the pass (per 1000 presses) has a ceiling, and it is counted TWICE: its RECORDS
 *      (`per1000`) and its LINES (`linesPer1000`). A record is a FOLD: the page's journal answers a repeated line with a
 *      count, never a second record — so a wait that loops is one record however often it ended on its ceiling, and only
 *      its lines tell (CI 46328549190: 3 records, 355 lines, and the records' ratchet said «ok»). Each measure has its own
 *      ceiling (`tests/client/bottle/autopilotBlindBaseline.json`; a ceiling that is not set is 0) and either one over it
 *      is red. A share is a COUNT over the pass, so a ceiling allows its expected count and its noise (`allowedRecords` —
 *      a Poisson band). The ceilings only fall — `--write` lowers each to the worst of the passes given, never raises.
 *      A SHARE IS JUDGED OVER A WHOLE PASS ALONE — `wholePass` games or more, the least of the passes it was measured on.
 *      Most games never reach a class, and one that does names it several times at once: a single clean game of 871
 *      presses stood over a ceiling of the whole pass with the MEDIAN count of its class (CI 46359476892). Nor is a
 *      small pass a point of the trend, or a floor the ceilings fall to.
 *   3. THE GAME — in EVERY pass, whatever its size, no single game may name a class more than the worst of the games the
 *      ceilings come from (`recordsInGame`, `linesInGame`, the same band): that is what judges a small pass, and what
 *      finds a loop of one game that a sum over forty-eight would hide.
 *   4. UNCOUNTED — a report that names a blind class and does not count its lines, or its worst game, is red: what was
 *      not counted is not small.
 * Every row is printed: its records, its lines, its games, its shares, its ceilings, its evidence. Exit 3 when red.
 *
 *   node scripts/ci/blind-ledger.mjs --bottle autopilot-bottle.json [--browser autopilot-browser.json]
 *        [--baseline tests/client/bottle/autopilotBlindBaseline.json] [--previous <an earlier pass's autopilot-bottle.json>… (oldest first)]
 *        [--write [--bottle <another pass>…]]
 */
import * as fs from 'fs';
import * as path from 'path';
import {fileURLToPath, pathToFileURL} from 'url';

const BLIND_PREFIX = '(the bottle is blind here)';

/** The classes a bottle report filed as its blind border: the record carries the row's evidence, or the blind prefix. */
export function blindClasses(report) {
  const out = {};
  for (const [cls, c] of Object.entries(report?.classes ?? {})) {
    const evidence = c.first?.dims?.blind;
    const line = String(c.first?.line ?? c.first?.title ?? '');
    if ((typeof evidence === 'string') || line.startsWith(BLIND_PREFIX)) {
      out[cls] = {records: Number(c.records ?? 0), ...(Number.isFinite(c.lines) ? {lines: c.lines} : {}), games: Number(c.tests ?? 0),
        ...(c.inGame !== undefined ? {inGame: c.inGame} : {}), evidence: typeof evidence === 'string' ? evidence : ''};
    }
  }
  return out;
}

const round3 = (n) => Math.round(n * 1000) / 1000;

/** A class's share of a pass: what was counted (its records, its lines) per 1000 presses. */
export function sharePer1000(count, presses) {
  return presses > 0 ? round3(count / presses * 1000) : 0;
}

/**
 * THE TWO MEASURES of a blind class, each with ceilings of its own: what is counted, and the baseline's keys of its share
 * of a whole pass and of its count in one game.
 */
const MEASURES = [
  {what: 'records', ceiling: 'per1000', inGame: 'recordsInGame'},
  {what: 'lines', ceiling: 'linesPer1000', inGame: 'linesInGame'},
];

/** Is this report a WHOLE pass — of as many games as the least of those the shares were measured on? */
export function isWholePass(report, baseline) {
  return Number(report?.totals?.walks ?? 0) >= Number(baseline?.wholePass ?? 0);
}

/**
 * HOW MANY (records, or lines) A CEILING ALLOWS over a pass of `presses` — a COUNT, so judged as one: the ceiling's expected count
 * and its noise (`expected + 2·√expected`, a Poisson band): a pass of 24 games naming a class a little more often than
 * the worst of seven is chance, a class that EXPLODES is not. A ceiling of 0 allows nothing.
 */
export function allowedRecords(ceilingPer1000, presses) {
  if (!(ceilingPer1000 > 0) || !(presses > 0)) {
    return 0;
  }
  return withNoise(ceilingPer1000 * presses / 1000);
}

/** How many of a class ONE game may name: the worst game's own count and the same noise; a ceiling of 0 allows none. */
export function allowedInGame(ceiling) {
  return ceiling > 0 ? withNoise(ceiling) : 0;
}

/** A count's expected value and its Poisson noise. */
function withNoise(expected) {
  return Math.floor(expected + 2 * Math.sqrt(expected));
}

/**
 * THE JUDGEMENT (pure): every blind class of the bottle's pass against the browser of the same pass and its ceiling.
 * `browser` may be undefined (a pass with no browser half: the ratchet alone).
 */
export function judgeBlindLedger({bottle, browser, browsers, baseline, previous = [], border = [], excused = [], requireBrowser = false}) {
  const presses = Number(bottle?.totals?.presses ?? 0);
  const games = Number(bottle?.totals?.walks ?? 0);
  const whole = isWholePass(bottle, baseline);
  const wholeBefore = previous.filter((report) => isWholePass(report, baseline));
  const ceilings = baseline?.classes ?? {};
  // EVERY BROWSER HALF OF THE PASS — the browser's games and the player's (a real browser too): any one that names a class
  // falsifies its excuse.
  const halves = [...(browsers ?? []), ...(browser !== undefined ? [browser] : [])].filter((report) => report !== undefined);
  const named = new Set(halves.flatMap((report) => Object.keys(report?.classes ?? {})));
  const namedCount = (cls) => halves.reduce((sum, report) => sum + Number(report?.classes?.[cls]?.records ?? 0), 0);
  // THE TREND — the row's share in the earlier passes given (oldest first) and in this one, each judged against the
  // ceiling of today: a pass is ABOVE when its count is over the ceiling's expected count (inside the band or not).
  const passOf = (report, cls, measure) => {
    const p = Number(report?.totals?.presses ?? 0);
    const count = blindClasses(report)[cls]?.[measure.what] ?? 0;
    const ceiling = Number(ceilings[cls]?.[measure.ceiling] ?? 0);
    // (Compared at the ceiling's own precision — a share rounded like it: the pass that set a ceiling is AT it, not above.)
    const per1000 = sharePer1000(count, p);
    return {per1000, above: per1000 > ceiling};
  };
  const measured = (cls, count, inGame, measure) => {
    const ceiling = Number(ceilings[cls]?.[measure.ceiling] ?? 0);
    const allowed = allowedRecords(ceiling, presses);
    const gameCeiling = Number(ceilings[cls]?.[measure.inGame] ?? 0);
    // (`title` — a report of 2026-11-30, which named one game for both measures.)
    const game = {count: inGame?.[measure.what], title: inGame?.titles?.[measure.what] ?? inGame?.title,
      ceiling: gameCeiling, allowed: allowedInGame(gameCeiling)};
    const trend = [...wholeBefore, ...(whole ? [bottle] : [])].map((report) => passOf(report, cls, measure));
    // THE CREEP — the band hides nothing for long: a row above its expected count in this pass and the CREEP_PASSES − 1
    // before it is drifting up, however slowly (the band would let each pass through alone).
    const creep = whole && trend.length >= CREEP_PASSES && trend.slice(-CREEP_PASSES).every((t) => t.above);
    return {count, per1000: sharePer1000(count ?? 0, presses), ceiling, allowed, over: whole && (count ?? 0) > allowed, creep, trend,
      game: {...game, over: (game.count ?? 0) > game.allowed}};
  };
  const rows = Object.entries(blindClasses(bottle)).sort((a, b) => b[1].records - a[1].records || a[0].localeCompare(b[0])).map(([cls, b]) => {
    const [{count: records, ...byRecords}, lines] = MEASURES.map((measure) => measured(cls, b[measure.what], b.inGame, measure));
    return {cls, records, ...byRecords, lines, games: b.games, evidence: b.evidence,
      falsified: named.has(cls)};
  });
  // …AND EVERY EXCUSE STANDING, NOT ONLY THE ONES THE BOTTLE NAMED IN THIS PASS: a row of the border (its pattern) or an
  // excused defect of the bottle gate (its baseline) that a browser half names is falsified whether or not the bottle
  // filed it this time — the falsification read the bottle's own classes only, and a row the browser named in a pass the
  // bottle did not was never caught (stage M ③, 2026-12-03).
  const rowClasses = new Set(rows.map((row) => row.cls));
  const standing = [];
  for (const pattern of border) {
    const re = new RegExp(pattern);
    for (const cls of [...named].sort()) {
      if (re.test(cls) && !rowClasses.has(cls)) {
        standing.push({cls, by: `the border row /${pattern}/`});
      }
    }
  }
  for (const cls of excused) {
    if (named.has(cls) && !rowClasses.has(cls) && !standing.some((one) => one.cls === cls)) {
      standing.push({cls, by: 'the bottle gate\'s baseline'});
    }
  }
  const reasons = [];
  if (halves.length === 0 && requireBrowser) {
    reasons.push('NOT JUDGED — the pass has no browser half, and this pass needs one: no excuse could fall by evidence');
  }
  for (const one of standing) {
    reasons.push(`FALSIFIED — a browser half of the same pass names ${one.cls} (×${namedCount(one.cls)}), excused by ${one.by}: the excuse falls — take it out and read the class as the game's`);
  }
  for (const row of rows) {
    if (row.falsified) {
      reasons.push(`FALSIFIED — the browser of the same pass names ${row.cls} (×${namedCount(row.cls)}): it is no blind border — take its row out of LAYOUT_BLIND and read it as the game's`);
    }
    if (row.lines.count === undefined) {
      reasons.push(`UNCOUNTED — the report names ${row.cls} and counts no lines of it: a loop of it would read as its ${row.records} record(s)`);
    } else if (row.game.count === undefined || row.lines.game.count === undefined) {
      reasons.push(`UNCOUNTED — the report names ${row.cls} and does not say how much of it one game named: a loop of one game would hide in the sum`);
    }
    for (const [what, m] of [['records', {...row, count: row.records}], ['lines', row.lines]]) {
      if (m.game.over) {
        reasons.push(`THE GAME — ${row.cls}: ${m.game.count} ${what} in one game («${m.game.title ?? '?'}»), over the ${m.game.allowed} its ceiling ${m.game.ceiling} allows in one — a loop of one game is a change to read`);
      }
      if (m.over) {
        reasons.push(`THE RATCHET — ${row.cls} stood ${m.per1000} / 1000 presses: ${m.count} ${what} in ${row.games} game(s), over the ${m.allowed} its ceiling ${m.ceiling} allows over this pass — an exploding blind class is a change to read`);
      }
      if (m.creep && !m.over) {
        reasons.push(`THE CREEP — ${row.cls} (its ${what}) stood above its ceiling ${m.ceiling}'s expected count in ${CREEP_PASSES} passes in a row (${m.trend.slice(-CREEP_PASSES).map((t) => t.per1000).join(' → ')} / 1000): a slow drift is a change to read`);
      }
    }
  }
  return {presses, games, whole, rows, standing, reasons, pass: reasons.length === 0, judgedBy: halves.length,
    border: border.length, excused: excused.length};
}

/** THE BORDER as the bottle writes it: the pattern of every row of `LAYOUT_BLIND` (`consoleBottle.ts`), read off its source. */
export function borderPatterns(source) {
  const text = String(source).replace(/\r\n/g, '\n');
  const start = text.indexOf('export const LAYOUT_BLIND');
  if (start < 0) {
    return [];
  }
  const table = text.slice(start, text.indexOf('\n];', start));
  return table.split('\n  {cls: ').slice(1).map((row) => {
    const literal = row.slice(0, row.indexOf(', '));
    return literal.slice(1, literal.lastIndexOf('/'));
  });
}

/** How many passes in a row above the expected count make a creep (this one and the ones before it). */
export const CREEP_PASSES = 3;

/**
 * The ceilings LOWERED, each measure to its own worst share of the passes given — never raised (a ceiling that is not set
 * is 0, and stays 0); a class absent from all passes falls to 0. Only WHOLE passes lower anything: what one game did not
 * name says nothing of twenty-four. A report that does not say its worst game lowers no game's ceiling.
 */
export function lowerBaseline(baseline, bottles) {
  const passes = bottles.filter((bottle) => isWholePass(bottle, baseline));
  if (passes.length === 0) {
    return baseline;
  }
  const classes = {...(baseline?.classes ?? {})};
  for (const cls of Object.keys(classes)) {
    const seen = passes.map((bottle) => ({row: blindClasses(bottle)[cls], presses: Number(bottle?.totals?.presses ?? 0)}));
    for (const measure of MEASURES) {
      const worst = Math.max(0, ...seen.map(({row, presses}) => sharePer1000(row?.[measure.what] ?? 0, presses)));
      classes[cls] = {...classes[cls], [measure.ceiling]: Math.min(Number(classes[cls][measure.ceiling] ?? 0), worst)};
      if (seen.every(({row}) => row === undefined || row.inGame !== undefined)) {
        const inOne = Math.max(0, ...seen.map(({row}) => row?.inGame[measure.what] ?? 0));
        classes[cls] = {...classes[cls], [measure.inGame]: Math.min(Number(classes[cls][measure.inGame] ?? 0), inOne)};
      }
    }
  }
  return {...baseline, classes};
}

export function renderBlindLedger(judged) {
  const L = [`THE BLIND LEDGER — the bottle's border over ${judged.games} game(s), ${judged.presses} presses (stage M ③: a row names its evidence, falls by evidence, its share is ratcheted)`];
  if (!judged.whole) {
    L.push('  (fewer games than the shares were measured on: the shares are printed, the pass is judged game by game)');
  }
  for (const row of judged.rows) {
    const mark = row.falsified ? 'FALSIFIED' : row.lines.count === undefined ? 'UNCOUNTED' : row.over || row.lines.over || row.game.over || row.lines.game.over ? 'OVER' : row.creep || row.lines.creep ? 'CREEP' : 'ok';
    L.push(`  ${mark.padEnd(9)} ${String(row.records).padStart(4)} rec ${String(row.games).padStart(3)} game(s) ${String(row.per1000).padStart(7)} / 1000 (ceiling ${row.ceiling} · allows ${row.allowed})  ${row.cls}`);
    L.push(`            ${row.lines.count ?? '?'} lines  ${row.lines.per1000} / 1000 (ceiling ${row.lines.ceiling} · allows ${row.lines.allowed})`);
    L.push(`            in one game: ${row.game.count ?? '?'} rec (allows ${row.game.allowed}) — ${row.game.title ?? '?'} · ${row.lines.game.count ?? '?'} lines (allows ${row.lines.game.allowed}) — ${row.lines.game.title ?? '?'}`);
    if ((row.trend ?? []).length > 1) {
      L.push(`            trend: ${row.trend.map((t) => `${t.per1000}${t.above ? '↑' : ''}`).join(' → ')}  (oldest first; ↑ above the ceiling's expected count)`);
      L.push(`            its lines: ${row.lines.trend.map((t) => `${t.per1000}${t.above ? '↑' : ''}`).join(' → ')}`);
    }
    if (row.evidence !== '') {
      L.push(`            evidence: ${row.evidence}`);
    }
  }
  if (judged.rows.length === 0) {
    L.push('  (the bottle filed no blind class in this pass)');
  }
  if (judged.judgedBy === 0) {
    L.push('  falsification NOT JUDGED — no browser half in this pass: no excuse could fall by evidence (the ratchet alone)');
  } else {
    L.push(`  falsification judged by ${judged.judgedBy} browser half(s) — every border row (${judged.border}) and every excused defect (${judged.excused}), named by the bottle in this pass or not`);
  }
  for (const one of judged.standing ?? []) {
    L.push(`  FALSIFIED ${one.cls} — excused by ${one.by}`);
  }
  L.push(judged.pass ? 'THE BLIND LEDGER: pass' : `THE BLIND LEDGER: FAIL — ${judged.reasons.length} reason(s)`);
  for (const reason of judged.reasons) {
    L.push(`  · ${reason}`);
  }
  return L.join('\n');
}

function main(argv) {
  const many = (name) => argv.flatMap((a, i) => (a === `--${name}` && argv[i + 1] !== undefined ? [argv[i + 1]] : []));
  const one = (name) => many(name)[0];
  const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
  const bottles = many('bottle');
  if (bottles.length === 0) {
    console.error('usage: node scripts/ci/blind-ledger.mjs --bottle <autopilot-bottle.json> [--browser <autopilot-browser.json>] [--baseline <json>] [--write]');
    return 2;
  }
  const baselineFile = one('baseline') ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'tests', 'client', 'bottle', 'autopilotBlindBaseline.json');
  const baseline = read(baselineFile);
  if (argv.includes('--write')) {
    const lowered = lowerBaseline(baseline, bottles.map(read));
    fs.writeFileSync(baselineFile, JSON.stringify(lowered, null, 2) + '\n');
    console.log(`the ceilings lowered to the worst of ${bottles.length} pass(es) — never raised: ${baselineFile}`);
    return 0;
  }
  // EVERY BROWSER HALF given (`--browser` again for the player's lane); a file that is not there is no half.
  const browsers = many('browser').filter((file) => fs.existsSync(file)).map(read);
  // The earlier passes, OLDEST FIRST (the trend and the creep); a file that is not there is no pass.
  const previous = many('previous').filter((file) => fs.existsSync(file)).map(read);
  // THE BORDER, read off the bottle's source; the bottle gate's excused defects (`--excused` — its baseline's classes).
  const borderFile = one('border') ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'tests', 'client', 'bottle', 'consoleBottle.ts');
  const border = borderPatterns(fs.readFileSync(borderFile, 'utf8'));
  const excusedFile = one('excused');
  const excused = excusedFile !== undefined && fs.existsSync(excusedFile) ? Object.keys(read(excusedFile).classes ?? {}) : [];
  const judged = judgeBlindLedger({bottle: read(bottles[0]), browsers, baseline, previous, border, excused, requireBrowser: argv.includes('--require-browser')});
  console.log(renderBlindLedger(judged));
  return judged.pass ? 0 : 3;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main(process.argv.slice(2)));
}
