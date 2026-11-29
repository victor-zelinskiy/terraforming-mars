#!/usr/bin/env node
/**
 * THE BLIND LEDGER — FREEZE ZERO, stage M ③: «an excuse carries its evidence and dies by evidence».
 *
 * The bottle (jsdom) is blind wherever a rect or a CSS clock is needed, and files those classes apart
 * (`tests/client/bottle/consoleBottle.ts` · `LAYOUT_BLIND` — each record carries its row's evidence, `dims.blind`). Over
 * one Autopilot pass this ledger judges that border:
 *   1. FALSIFIED — a class the bottle files as blind that the BROWSER report of the same pass names (any tier) is no
 *      border: the row falls, and the pass is red until it is out of `LAYOUT_BLIND` and read as the game's;
 *   2. THE RATCHET — a row's share of the pass (records per 1000 presses) has a ceiling
 *      (`tests/client/bottle/autopilotBlindBaseline.json`; a class with no ceiling has 0); a share is a COUNT over the
 *      pass, so the ceiling allows its expected count and its noise (`allowedRecords` — a Poisson band) and an exploding
 *      blind class is red. The ceilings only fall — `--write` lowers each to the worst of the passes given, never raises.
 * Every row is printed: its records, its games, its share, its ceiling, its evidence. Exit 3 when red.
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
      out[cls] = {records: Number(c.records ?? 0), games: Number(c.tests ?? 0), evidence: typeof evidence === 'string' ? evidence : ''};
    }
  }
  return out;
}

const round3 = (n) => Math.round(n * 1000) / 1000;

/** A class's share of a pass: records per 1000 presses. */
export function sharePer1000(records, presses) {
  return presses > 0 ? round3(records / presses * 1000) : 0;
}

/**
 * HOW MANY RECORDS A CEILING ALLOWS over a pass of `presses` — a COUNT, so judged as one: the ceiling's expected count
 * and its noise (`expected + 2·√expected`, a Poisson band): a pass of 24 games naming a class a little more often than
 * the worst of seven is chance, a class that EXPLODES is not. A ceiling of 0 allows nothing.
 */
export function allowedRecords(ceilingPer1000, presses) {
  if (!(ceilingPer1000 > 0) || !(presses > 0)) {
    return 0;
  }
  const expected = ceilingPer1000 * presses / 1000;
  return Math.floor(expected + 2 * Math.sqrt(expected));
}

/**
 * THE JUDGEMENT (pure): every blind class of the bottle's pass against the browser of the same pass and its ceiling.
 * `browser` may be undefined (a pass with no browser half: the ratchet alone).
 */
export function judgeBlindLedger({bottle, browser, baseline, previous = []}) {
  const presses = Number(bottle?.totals?.presses ?? 0);
  const ceilings = baseline?.classes ?? {};
  const named = new Set(Object.keys(browser?.classes ?? {}));
  // THE TREND — the row's share in the earlier passes given (oldest first) and in this one, each judged against the
  // ceiling of today: a pass is ABOVE when its count is over the ceiling's expected count (inside the band or not).
  const passOf = (report, cls) => {
    const p = Number(report?.totals?.presses ?? 0);
    const records = blindClasses(report)[cls]?.records ?? 0;
    const ceiling = Number(ceilings[cls]?.per1000 ?? 0);
    // (Compared at the ceiling's own precision — a share rounded like it: the pass that set a ceiling is AT it, not above.)
    const per1000 = sharePer1000(records, p);
    return {per1000, above: per1000 > ceiling};
  };
  const rows = Object.entries(blindClasses(bottle)).sort((a, b) => b[1].records - a[1].records || a[0].localeCompare(b[0])).map(([cls, b]) => {
    const per1000 = sharePer1000(b.records, presses);
    const ceiling = Number(ceilings[cls]?.per1000 ?? 0);
    const allowed = allowedRecords(ceiling, presses);
    const trend = [...previous.map((report) => passOf(report, cls)), passOf(bottle, cls)];
    // THE CREEP — the band hides nothing for long: a row above its expected count in this pass and the CREEP_PASSES − 1
    // before it is drifting up, however slowly (the band would let each pass through alone).
    const creep = trend.length >= CREEP_PASSES && trend.slice(-CREEP_PASSES).every((t) => t.above);
    return {cls, records: b.records, games: b.games, per1000, ceiling, allowed, evidence: b.evidence, trend,
      falsified: browser !== undefined && named.has(cls), over: b.records > allowed, creep};
  });
  const reasons = [];
  for (const row of rows) {
    if (row.falsified) {
      reasons.push(`FALSIFIED — the browser of the same pass names ${row.cls} (×${browser.classes[row.cls].records ?? '?'}): it is no blind border — take its row out of LAYOUT_BLIND and read it as the game's`);
    }
    if (row.over) {
      reasons.push(`THE RATCHET — ${row.cls} stood ${row.per1000} / 1000 presses: ${row.records} records in ${row.games} game(s), over the ${row.allowed} its ceiling ${row.ceiling} allows over this pass — an exploding blind class is a change to read`);
    }
    if (row.creep && !row.over) {
      reasons.push(`THE CREEP — ${row.cls} stood above its ceiling ${row.ceiling}'s expected count in ${CREEP_PASSES} passes in a row (${row.trend.slice(-CREEP_PASSES).map((t) => t.per1000).join(' → ')} / 1000): a slow drift is a change to read`);
    }
  }
  return {presses, rows, reasons, pass: reasons.length === 0};
}

/** How many passes in a row above the expected count make a creep (this one and the ones before it). */
export const CREEP_PASSES = 3;

/** The ceilings LOWERED to the worst share of the passes given — never raised; a class absent from all passes keeps its ceiling. */
export function lowerBaseline(baseline, bottles) {
  const classes = {...(baseline?.classes ?? {})};
  for (const cls of Object.keys(classes)) {
    let worst = 0;
    for (const bottle of bottles) {
      const b = blindClasses(bottle)[cls];
      worst = Math.max(worst, b === undefined ? 0 : sharePer1000(b.records, Number(bottle?.totals?.presses ?? 0)));
    }
    classes[cls] = {...classes[cls], per1000: Math.min(Number(classes[cls].per1000 ?? 0), worst)};
  }
  return {...baseline, classes};
}

export function renderBlindLedger(judged) {
  const L = [`THE BLIND LEDGER — the bottle's border over ${judged.presses} presses (stage M ③: a row names its evidence, falls by evidence, its share is ratcheted)`];
  for (const row of judged.rows) {
    const mark = row.falsified ? 'FALSIFIED' : row.over ? 'OVER' : row.creep ? 'CREEP' : 'ok';
    L.push(`  ${mark.padEnd(9)} ${String(row.records).padStart(4)} rec ${String(row.games).padStart(3)} game(s) ${String(row.per1000).padStart(7)} / 1000 (ceiling ${row.ceiling} · allows ${row.allowed})  ${row.cls}`);
    if ((row.trend ?? []).length > 1) {
      L.push(`            trend: ${row.trend.map((t) => `${t.per1000}${t.above ? '↑' : ''}`).join(' → ')}  (oldest first; ↑ above the ceiling's expected count)`);
    }
    if (row.evidence !== '') {
      L.push(`            evidence: ${row.evidence}`);
    }
  }
  if (judged.rows.length === 0) {
    L.push('  (the bottle filed no blind class in this pass)');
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
  const browserFile = one('browser');
  // The earlier passes, OLDEST FIRST (the trend and the creep); a file that is not there is no pass.
  const previous = many('previous').filter((file) => fs.existsSync(file)).map(read);
  const judged = judgeBlindLedger({bottle: read(bottles[0]), browser: browserFile !== undefined && fs.existsSync(browserFile) ? read(browserFile) : undefined,
    baseline, previous});
  console.log(renderBlindLedger(judged));
  return judged.pass ? 0 : 3;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main(process.argv.slice(2)));
}
