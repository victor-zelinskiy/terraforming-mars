/**
 * THE UNIT CLOCK SCAN — one reader of «where does this unit spec wait for the WALL clock» (FLAKE ZERO; the law:
 * `.claude/rules/tests.md` § Traps, «A CLIENT TIMER IS AN OWNED WAIT OF THE FLOW KERNEL — a unit spec drives the
 * KERNEL'S clock»). A row that sleeps N ms of real time and then reads a module whose timers chain on the kernel's
 * clock reads a phase at a moment the machine chose: on a loaded runner the module's chain falls behind the one sleep
 * that covers it (2026-12-05: `commitArrival.spec`, `planetFocus.spec`, `terraformedScene.spec` — each green alone,
 * each red once in a whole-suite run). The cure is the row's own clock (`createManualClock` + `setFlowClock`,
 * `clock.advance(ms)`); the guard (`unitClockGuard.spec.ts`) and the baseline writer read this ONE scan.
 *
 * A WALL SLEEP is a promise resolved by a timer of a non-zero delay:
 *   · inline — `new Promise((r) => setTimeout(r, 120))`;
 *   · a call of a local helper whose body is one — `const wait = (ms) => new Promise((r) => setTimeout(r, ms))`, then
 *     `wait(800)` (a call with no argument or with `0` is a task flush, not a duration, and is not counted);
 *   · a SAMPLER — `setInterval(` — polls a transient on the wall clock: on a loaded runner (or on a motion clock, where
 *     the whole phrase passes between two of its polls) it sleeps through the edge it waits for. A transient is
 *     recorded at its own edge (`watch(…, {flush: 'sync'})`), never sampled.
 * `setTimeout(r, 0)` and `setImmediate` drain a queue and wait for nothing. Comments are never read, nor the inside of a
 * string or a template: a scanner's own fixtures are TEXT about a wait (`waitCensus.spec`'s planted sites), never one.
 *
 * Usage:
 *   tsx tests/console/unitClockScan.ts --write     — regenerate `unitClockBaseline.json`
 *   tsx tests/console/unitClockScan.ts             — print the total (dry run)
 *   tsx tests/console/unitClockScan.ts --census    — the heaviest spec files
 */
import * as fs from 'fs';
import * as path from 'path';
import {lineOf, skipQuoted, skipTemplate, stripComments} from './e2eFlakeScan';

const ROOT = path.resolve(__dirname, '..', '..');
/** The unit trees (the e2e tree has its own ratchet, `e2eFlakeScan.ts`; a bottle file runs on its own manual clock). */
export const UNIT_DIRS = ['tests/client', 'tests/console'];
export const BASELINE_FILE = path.resolve(__dirname, 'unitClockBaseline.json');
/** The guard's own controls are STRINGS about sleeps — the one file the scan does not read. */
const SELF = 'tests/console/unitClockGuard.spec.ts';

export type Baseline = {total: number, files: Record<string, number>};

const RESOLVER_SLEEP = /new\s+Promise\s*(?:<[^>]*>)?\s*\(\s*\(?\s*([A-Za-z_$][\w$]*)\s*\)?\s*=>\s*\{?\s*setTimeout\s*\(\s*(?:\1|\(\)\s*=>\s*\1\s*\(\s*\))\s*,\s*([^,)]+?)\s*\)/g;

/** The delay expression of every timer-resolved promise in `text`, with its index. */
function timerPromises(text: string): Array<{index: number, delay: string}> {
  const out: Array<{index: number, delay: string}> = [];
  for (const m of text.matchAll(RESOLVER_SLEEP)) {
    out.push({index: m.index ?? 0, delay: m[2].trim()});
  }
  return out;
}

/** A literal zero (`0`, `0.0`) — a flush, never a duration. */
function isZero(expr: string): boolean {
  return /^0+(\.0+)?$/.test(expr);
}

/**
 * The local helpers whose body is a wall sleep of their parameter: `name → the parameter's name`. Matches an arrow
 * (`const wait = (ms: number) => new Promise(…setTimeout(r, ms))`) and a function declaration (`function wait(ms) {
 * return new Promise(…) }`).
 */
function sleepHelpers(text: string): Map<string, string> {
  const helpers = new Map<string, string>();
  const arrow = /(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(\s*([A-Za-z_$][\w$]*)\s*(?::\s*number)?\s*(?:=\s*[^)]*)?\)\s*(?::\s*Promise\s*<[^>]*>)?\s*=>/g;
  const decl = /function\s+([A-Za-z_$][\w$]*)\s*\(\s*([A-Za-z_$][\w$]*)\s*(?::\s*number)?\s*(?:=\s*[^)]*)?\)\s*(?::\s*Promise\s*<[^>]*>)?\s*\{/g;
  for (const re of [arrow, decl]) {
    for (const m of text.matchAll(re)) {
      const start = (m.index ?? 0) + m[0].length;
      const body = text.slice(start, start + 240);
      const timer = timerPromises(body)[0];
      if (timer !== undefined && timer.index < 60 && timer.delay === m[2]) {
        helpers.set(m[1], m[2]);
      }
    }
  }
  return helpers;
}

/** `text` with the inside of every string and template blanked — its length and its lines kept, so a line stays a line. */
function blankLiterals(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c !== '\'' && c !== '"' && c !== '`') {
      out += c;
      continue;
    }
    const end = Math.min(c === '`' ? skipTemplate(text, i) : skipQuoted(text, i, c), text.length);
    out += c + text.slice(i + 1, end).replace(/[^\n]/g, ' ') + text.slice(end, end + 1);
    i = end;
  }
  return out;
}

/** Every wall sleep of a spec's text: its line and what it is. */
export function wallSleeps(source: string): Array<{line: number, what: string}> {
  const text = blankLiterals(stripComments(source));
  const out: Array<{line: number, what: string}> = [];
  const helpers = sleepHelpers(text);
  for (const {index, delay} of timerPromises(text)) {
    // A helper's own body is counted at its calls.
    if (isZero(delay) || [...helpers.values()].includes(delay)) {
      continue;
    }
    out.push({line: lineOf(text, index), what: `setTimeout ${delay} ms`});
  }
  for (const m of text.matchAll(/(?<![\w$])setInterval\s*\(/g)) {
    out.push({line: lineOf(text, m.index ?? 0), what: 'setInterval sampler'});
  }
  const params = new Set(helpers.values());
  for (const name of helpers.keys()) {
    const call = new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}\\s*\\(\\s*([^)]*?)\\s*\\)`, 'g');
    for (const m of text.matchAll(call)) {
      const arg = m[1];
      const before = text.slice(Math.max(0, (m.index ?? 0) - 12), m.index ?? 0);
      // The helper's own head, a flush (no argument, `0`) and a helper forwarding its parameter to another are no sleep.
      if (/(?:const|let|function)\s+$/.test(before) || arg === '' || isZero(arg) || params.has(arg) || /:\s*number/.test(arg)) {
        continue;
      }
      out.push({line: lineOf(text, m.index ?? 0), what: `${name}(${arg})`});
    }
  }
  return out.sort((a, b) => a.line - b.line);
}

function specsUnder(dir: string): Array<string> {
  const abs = path.join(ROOT, dir);
  const out: Array<string> = [];
  for (const entry of fs.readdirSync(abs, {withFileTypes: true})) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      out.push(...specsUnder(rel));
    } else if (entry.name.endsWith('.spec.ts')) {
      out.push(rel);
    }
  }
  return out;
}

/** The scan of the unit trees: spec file (repo-relative) → its wall sleeps. Read once per process. */
let cached: Map<string, Array<{line: number, what: string}>> | undefined;
export function scanUnitTree(): Map<string, Array<{line: number, what: string}>> {
  if (cached === undefined) {
    cached = new Map();
    for (const rel of UNIT_DIRS.flatMap(specsUnder).filter((rel) => rel !== SELF).sort()) {
      cached.set(rel, wallSleeps(fs.readFileSync(path.join(ROOT, rel), 'utf8')));
    }
  }
  return cached;
}

export function baselineOf(scan: Map<string, ReadonlyArray<unknown>>): Baseline {
  const files: Record<string, number> = {};
  let total = 0;
  for (const [rel, sleeps] of scan) {
    if (sleeps.length > 0) {
      files[rel] = sleeps.length;
      total += sleeps.length;
    }
  }
  return {total, files};
}

if (require.main === module) {
  const scan = scanUnitTree();
  const base = baselineOf(scan);
  if (process.argv.includes('--census')) {
    const rows = Object.entries(base.files).sort((a, b) => b[1] - a[1]);
    for (const [rel, n] of rows.slice(0, Number(process.argv[process.argv.indexOf('--census') + 1]) || 60)) {
      console.log(`${String(n).padStart(4)}  ${rel}  — ${(scan.get(rel) ?? []).map((s) => `${s.line}:${s.what}`).join(' · ')}`);
    }
    console.log(`\n${rows.length} spec files · ${base.total} wall sleeps`);
  } else {
    const doc = {
      '//': 'Frozen per-file counts of WALL-CLOCK sleeps in the unit specs (FLAKE ZERO — tests/console/unitClockScan.ts). ' +
        'Counts may only FALL; a new spec starts at ZERO. Regenerate with: npx tsx tests/console/unitClockScan.ts --write',
      ...base,
    };
    if (process.argv.includes('--write')) {
      fs.writeFileSync(BASELINE_FILE, JSON.stringify(doc, null, 2) + '\n');
      console.log(`wrote ${path.relative(process.cwd(), BASELINE_FILE)} — ${base.total} wall sleeps in ${Object.keys(base.files).length} files`);
    } else {
      console.log(`(dry run) ${base.total} wall sleeps in ${Object.keys(base.files).length} files`);
    }
  }
}
