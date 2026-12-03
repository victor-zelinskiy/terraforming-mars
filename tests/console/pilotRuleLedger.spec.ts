import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * STAGE M ⑨ — EVERY PILOT RULE THAT RESTRICTS THE THUMB NAMES THE TEST THAT WALKS WHAT IT AVOIDS (FREEZE ZERO, PLAN §8).
 *
 * The pilots (the browser's autopilot, the bottle's) steer the thumb away from states they cannot yet play through: a
 * pass confirm never cancelled, a hold never released early, a refused tile left. Each such rule is a hole in what the
 * pilots prove — unless some other test walks exactly the state the rule avoids. This guard keeps the list honest:
 *   ① a `// PILOT-RULE <id>` marker stands at every place a rule restricts the thumb, and every marker has its row in
 *     `tests/e2e/pilotRuleLedger.json`; every row that is not retired has a marker in each pilot it lives in;
 *   ② a row is exactly ONE of: `walkedBy` (the tests that walk it), `debt` (why none does yet), `retired` (taken out of
 *     the pilots, its row kept — the denominator never shrinks in silence);
 *   ③ a walk is bound from BOTH sides: the test exists with that title, and it carries `// WALKS PILOT-RULE <id>`
 *     INSIDE its own body, beside the line that reaches the avoided state — a title match alone is no walk; and every
 *     walk marker belongs to a row that names that test;
 *   ④ THE RATCHETS (`pilotRuleDebtBaseline.json`): the debts may only fall, and no rule id may disappear.
 * The number the stage is judged by: rules walked / rules marked, printed below. 100 % is the guard green AND no debt.
 */
const LEDGER = 'tests/e2e/pilotRuleLedger.json';
const BASELINE = 'tests/e2e/pilotRuleDebtBaseline.json';
/** Where a rule can restrict the thumb — the pilots, their shared hands, the bottle's own. */
const BROWSER_FILES = ['tests/e2e/console-autopilot.spec.ts'];
const BOTTLE_FILES = ['tests/client/bottle/autopilot.ts', 'tests/client/bottle/autopilot.bottle.ts', 'tests/client/bottle/consoleBottle.ts',
  'tests/client/bottle/monkeyWalk.ts', 'tests/client/bottle/server/bottleServerHost.ts'];
const SHARED_FILES = ['tests/testing/autopilotHands.ts', 'tests/testing/autopilotDeal.ts'];
const MARKER_FILES = [...BROWSER_FILES, ...BOTTLE_FILES, ...SHARED_FILES];

type Row = {id: string, restricts: string, pilots: Array<'browser' | 'bottle'>, walkedBy?: Array<{spec: string, title: string}>, debt?: string, retired?: string};
type Baseline = {debts: number, ids: Array<string>};

const MARKER = /\/\/ PILOT-RULE ([A-Za-z0-9-]+)\s*$/;
const WALK = /\/\/ WALKS PILOT-RULE ([A-Za-z0-9-]+)\s*$/;
const OPENS = /^\s*(?:test|it)(?:\.skip|\.only)?\(/;

/** The body of the test whose title holds `title`: from its opening line to the next test's opening (or the file's end). */
function testBody(src: string, title: string): string | undefined {
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  // (A title is read as the test SAYS it — its escaped quotes as quotes.)
  const at = lines.findIndex((line) => OPENS.test(line) && line.replace(/\\(['`])/g, '$1').includes(title));
  if (at < 0) {
    return undefined;
  }
  const next = lines.findIndex((line, i) => i > at && OPENS.test(line));
  return lines.slice(at, next < 0 ? lines.length : next).join('\n');
}

/** THE VERDICT (pure): every broken rule, named. `read` returns a file's text (repo-relative) or undefined. */
export function ledgerVerdict(rows: ReadonlyArray<Row>, baseline: Baseline, read: (rel: string) => string | undefined, walkFiles: ReadonlyArray<string>): Array<string> {
  const out: Array<string> = [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  if (byId.size !== rows.length) {
    out.push('② a rule id stands in the ledger twice');
  }
  // ① the markers
  const markedIn = new Map<string, Set<string>>();
  for (const rel of MARKER_FILES) {
    for (const line of (read(rel) ?? '').split('\n')) {
      const m = MARKER.exec(line);
      if (m !== null) {
        if (!markedIn.has(m[1])) {
          markedIn.set(m[1], new Set());
        }
        markedIn.get(m[1])!.add(rel);
      }
    }
  }
  for (const [id] of markedIn) {
    if (!byId.has(id)) {
      out.push(`① PILOT-RULE ${id} is marked in a pilot and has no row in the ledger`);
    }
  }
  for (const row of rows) {
    const files = markedIn.get(row.id) ?? new Set<string>();
    if (row.retired !== undefined) {
      if (files.size > 0) {
        out.push(`① ${row.id} is retired, and a pilot still marks it (${[...files].join(', ')})`);
      }
      continue;
    }
    const inBrowser = [...files].some((f) => BROWSER_FILES.includes(f) || SHARED_FILES.includes(f));
    const inBottle = [...files].some((f) => BOTTLE_FILES.includes(f) || SHARED_FILES.includes(f));
    if (row.pilots.includes('browser') && !inBrowser) {
      out.push(`① ${row.id} lives in the browser's pilot and no marker stands there`);
    }
    if (row.pilots.includes('bottle') && !inBottle) {
      out.push(`① ${row.id} lives in the bottle's pilot and no marker stands there`);
    }
  }
  // ② one kind per row
  for (const row of rows) {
    const kinds = [row.walkedBy !== undefined, row.debt !== undefined, row.retired !== undefined].filter(Boolean).length;
    if (kinds !== 1 || (row.walkedBy !== undefined && row.walkedBy.length === 0)) {
      out.push(`② ${row.id} must be exactly one of walkedBy / debt / retired`);
    }
  }
  // ③ the walks, from both sides
  const claimed = new Set<string>();
  for (const row of rows) {
    for (const walk of row.walkedBy ?? []) {
      claimed.add(`${walk.spec}::${row.id}`);
      const src = read(walk.spec);
      if (src === undefined) {
        out.push(`③ ${row.id}: ${walk.spec} does not exist`);
        continue;
      }
      const body = testBody(src, walk.title);
      if (body === undefined) {
        out.push(`③ ${row.id}: no test titled «${walk.title}» in ${walk.spec}`);
      } else if (!body.split('\n').some((line) => WALK.exec(line)?.[1] === row.id)) {
        out.push(`③ ${row.id}: «${walk.title}» carries no \`// WALKS PILOT-RULE ${row.id}\` inside its body — a title is no walk`);
      }
    }
  }
  for (const rel of walkFiles) {
    for (const line of (read(rel) ?? '').split('\n')) {
      const m = WALK.exec(line);
      if (m !== null && !claimed.has(`${rel}::${m[1]}`)) {
        out.push(`③ ${rel} walks PILOT-RULE ${m[1]} and no ledger row names that test`);
      }
    }
  }
  // ④ the ratchets
  const debts = rows.filter((row) => row.debt !== undefined).length;
  if (debts > baseline.debts) {
    out.push(`④ ${debts} debts over the baseline's ${baseline.debts}: the debts only fall`);
  }
  for (const id of baseline.ids) {
    if (!byId.has(id)) {
      out.push(`④ ${id} disappeared from the ledger — a rule taken out of the pilots is retired, never deleted`);
    }
  }
  return out;
}

function files(dir: string): Array<string> {
  const out: Array<string> = [];
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      out.push(...files(p));
    } else if (/\.ts$/.test(e.name)) {
      out.push(path.relative(process.cwd(), p).split(path.sep).join('/'));
    }
  }
  return out;
}

/** A file as it stands — read once (the controls ask the whole test tree again and again). */
const cache = new Map<string, string | undefined>();
const readReal = (rel: string): string | undefined => {
  if (!cache.has(rel)) {
    cache.set(rel, fs.existsSync(rel) ? fs.readFileSync(rel, 'utf8').replace(/\r\n/g, '\n') : undefined);
  }
  return cache.get(rel);
};

describe('stage M ⑨ — every pilot rule names the test that walks what it avoids', function() {
  // (It reads the whole test tree — a thousand files — once; the controls read it from the cache.)
  // eslint-disable-next-line no-invalid-this
  this.timeout(60_000);
  const ledger = JSON.parse(fs.readFileSync(LEDGER, 'utf8')) as {rules: Array<Row>};
  const baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8')) as Baseline;
  const walkFiles = files('tests').filter((rel) => !rel.startsWith('tests/console/pilotRuleLedger'));

  it('the markers, the rows, the walks and the ratchets agree', () => {
    expect(ledgerVerdict(ledger.rules, baseline, readReal, walkFiles)).to.deep.equal([]);
    const live = ledger.rules.filter((row) => row.retired === undefined);
    const walked = live.filter((row) => row.walkedBy !== undefined).length;
    console.log(`      [M ⑨] rules walked ${walked} / marked ${live.length} (${Math.round(100 * walked / live.length)} %) · debts ${live.length - walked}`);
    expect(baseline.debts, 'the baseline stands where the debts are — lower it when one closes').to.equal(live.length - walked);
  });

  it('CONTROLS — a marker with no row, a missing title, a walk outside its test, a stray walk, debt growth, a lost id, a row of two kinds, a retired rule still marked: each is red', () => {
    const rows = ledger.rules;
    const plantIn = (rel: string, edit: (src: string) => string) => (r: string) => (r === rel ? edit(readReal(r) ?? '') : readReal(r));
    const pilot = BROWSER_FILES[0];
    expect(ledgerVerdict(rows, baseline, plantIn(pilot, (s) => `${s}\n// PILOT-RULE planted-rule\n`), walkFiles).join('\n')).to.contain('① PILOT-RULE planted-rule');
    const walked = rows.find((row) => row.walkedBy !== undefined)!;
    const renamed = rows.map((row) => (row === walked ? {...row, walkedBy: [{...row.walkedBy![0], title: 'a title no test has'}]} : row));
    expect(ledgerVerdict(renamed, baseline, readReal, walkFiles).join('\n')).to.contain('③ ' + walked.id + ': no test titled');
    const spec = walked.walkedBy![0].spec;
    const unwalked = plantIn(spec, (s) => s.replace(`// WALKS PILOT-RULE ${walked.id}`, '// (moved away)'));
    expect(ledgerVerdict(rows, baseline, unwalked, walkFiles).join('\n')).to.contain(`carries no \`// WALKS PILOT-RULE ${walked.id}\``);
    expect(ledgerVerdict(rows, baseline, plantIn(spec, (s) => `${s}\n// WALKS PILOT-RULE alert-A\n`), walkFiles).join('\n')).to.contain('walks PILOT-RULE alert-A and no ledger row');
    const indebted = rows.map((row) => (row === walked ? {id: row.id, restricts: row.restricts, pilots: row.pilots, debt: 'planted'} : row));
    expect(ledgerVerdict(indebted, baseline, readReal, walkFiles).join('\n')).to.contain('④');
    expect(ledgerVerdict(rows.filter((row) => row !== walked), baseline, readReal, walkFiles).join('\n')).to.contain(`④ ${walked.id} disappeared`);
    // (Its markers taken out of EVERY file — a shared hand's marker answers for both pilots.)
    const unmarked = (r: string) => readReal(r)?.split('\n').filter((line) => !line.includes(`// PILOT-RULE ${walked.id}`)).join('\n');
    expect(ledgerVerdict(rows, baseline, unmarked, walkFiles).join('\n')).to.contain(`① ${walked.id} lives in the browser's pilot`);
    // ② a row that is two kinds at once (walked AND a debt) — and ① a retired rule a pilot still marks.
    const twoKinds = rows.map((row) => (row === walked ? {...row, debt: 'planted'} : row));
    expect(ledgerVerdict(twoKinds, baseline, readReal, walkFiles).join('\n')).to.contain(`② ${walked.id} must be exactly one of walkedBy / debt / retired`);
    const retiredStillMarked = rows.map((row) => (row === walked ? {id: row.id, restricts: row.restricts, pilots: row.pilots, retired: 'planted'} : row));
    expect(ledgerVerdict(retiredStillMarked, baseline, readReal, walkFiles).join('\n')).to.contain(`① ${walked.id} is retired, and a pilot still marks it`);
  });
});
