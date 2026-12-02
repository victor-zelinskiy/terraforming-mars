#!/usr/bin/env node
/*
 * THE GATE OF THE SCRIPTED E2E SUITE (FREEZE ZERO, stage M ⑦) — a green test is not a clean one: a net that cured a
 * freeze, a story that was not told, an error of the page nobody caught leave the test green and speak in its RECORDS.
 *
 *   node scripts/ci/e2e-gate.mjs <dir of the shards' blob reports> --records <dir> [--shards <how many there must be>|any]
 *                                [--baseline tests/e2e/e2eGateBaseline.json] [--out <file.json>]
 *
 * Reads, for EVERY attempt of the run that ran (a skipped one ran nothing):
 *   · its annotations, off the shards' own reports — `cause-class` (the DEFECT classes its pages named) and the
 *     guards' own findings (`page-errors`, `screen-shadow`, `start-shadow`, `still-hold`): the artifacts carry no file of
 *     a guard, so the annotation is the only place a green test's uncaught error is written;
 *   · its record file (`cause-classes/*.json`, `testOutputName`), by the test's id and the attempt.
 *
 * Red, each by name (exit 3; 2 = the gate itself could not judge):
 *   · a shard whose report was cut off or never came (`--shards`): the tests it did not come to are not clean;
 *   · AN ATTEMPT WITH NO RECORD FILE OF ITS OWN. «No defect in the records» says nothing about a test whose file is not
 *     there: until 2026-11-30 a file was named by the title, and 307 of 1,902 tests could be written over. A file that
 *     can't be read, and a file with no id, are red for the same reason;
 *   · a DEFECT class nobody planted — in the file or in the annotation: one can be there without the other;
 *   · an `open-gate` class at ANY tier (a gate that swallows a press while its own predicate reads open);
 *   · a guard's finding nobody explains. A `wait-graph` finding is judged by the records instead: its line is a record
 *     of the very attempt, and only its tier says whether it was a planned wait or a defect.
 *
 * Planned and info records are counted by class and spec (the report), never judged here.
 *
 * THE EXCUSES (`e2eGateBaseline.json`), each with its reason and each by the narrowest name that fits: a spec that plants
 * defects names the CLASSES it plants (another class there is red), a guard's finding is named by its guard, its spec
 * and its WORDS (another finding beside it is red), an excused defect by its spec, its title, its class and how often.
 * The rows only shrink (`tests/ci/e2eGate.spec.ts`, where a row of a spec that is gone is red too).
 */
import {spawn} from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as readline from 'node:readline';
import {fileURLToPath} from 'node:url';

/** The guards whose findings are judged by the annotation (`fileShadowFindings` in tests/e2e/consoleTest.ts). */
export const GUARDS = ['page-errors', 'screen-shadow', 'start-shadow', 'still-hold'];

const specOf = (file) => path.basename(String(file ?? '?').replace(/\\/g, '/'));
/** One line of a run's report, with Playwright's colours gone and bounded. */
const brief = (text, max = 300) => String(text ?? '').replace(/\u001b\[[0-9;]*m/g, '').replace(/\s+/g, ' ').slice(0, max);

/**
 * ONE SHARD'S BLOB REPORT, event by event — every attempt that RAN, with what was annotated on it. Never Playwright's
 * merged JSON: it files every repeat of a test (`--repeat-each`) under ONE id, so a repeat whose record file is gone
 * would be answered by its neighbour's (read on the hunt 46458987899: 117 of its 234 files looked like nobody's).
 * `feed(event)` takes the events of `report.jsonl` in their order; `end()` gives what they made.
 */
export function readShard(name) {
  const tests = new Map();
  const retryOf = new Map();
  const attempts = [];
  let skipped = 0;
  let status;
  const list = (project, entries, spec, titles) => {
    for (const e of entries ?? []) {
      if (e.testId !== undefined) {
        tests.set(e.testId, {spec, project, title: e.title, path: [...titles, e.title].join(' › ')});
      } else {
        list(project, e.entries, spec, [...titles, e.title]);
      }
    }
  };
  return {
    feed: (event) => {
      if (event.method === 'onProject') {
        for (const s of event.params.project.suites ?? []) {
          // (A file's own suite is named by the file: it is no part of a test's path.)
          list(event.params.project.name, s.entries, specOf(s.title), []);
        }
      } else if (event.method === 'onTestBegin') {
        retryOf.set(event.params.result.id, event.params.result.retry ?? 0);
      } else if (event.method === 'onTestEnd') {
        const {test, result} = event.params;
        if (result.status === 'skipped') {
          skipped++;
          return;
        }
        const t = tests.get(test.testId) ?? {spec: '?', project: '?', title: test.testId, path: test.testId};
        attempts.push({
          id: test.testId, ...t, retry: retryOf.get(result.id) ?? 0, status: result.status,
          annotations: [...(test.annotations ?? []), ...(result.annotations ?? [])],
        });
      } else if (event.method === 'onEnd') {
        status = event.params.result?.status;
      }
    },
    // (A shard whose report has no end was cut off: what it did not come to is not «clean».)
    end: () => ({name, attempts, skipped, cut: status === undefined}),
  };
}

/**
 * The blob reports (`report*.zip`) under a directory, each streamed through `unzip` — a shard's steps are gigabytes of it.
 * ONLY those: an attachment's zip beside them (a retry's trace, `resources/<sha>.zip`) is no report (#259 — the gate
 * unzipped one for a `report.jsonl` it never had and gave no verdict on the very run that had a red test).
 */
export async function shardsOf(dir) {
  const zips = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, {withFileTypes: true})) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) {
        if (e.name !== 'resources') {
          walk(f);
        }
      } else if (/^report.*\.zip$/.test(e.name)) {
        zips.push(f);
      }
    }
  };
  walk(dir);
  const shards = [];
  for (const zip of zips.sort()) {
    const shard = readShard(path.relative(dir, zip).replace(/\\/g, '/'));
    const child = spawn('unzip', ['-p', zip, 'report.jsonl'], {stdio: ['ignore', 'pipe', 'inherit']});
    const exited = new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('close', resolve);
    });
    for await (const line of readline.createInterface({input: child.stdout})) {
      // (Nearly all of a report is steps and output: they say nothing about an attempt's end.)
      if (line !== '' && !line.startsWith('{"method":"onStep') && !line.startsWith('{"method":"onStdIO"')) {
        shard.feed(JSON.parse(line));
      }
    }
    const code = await exited;
    if (code !== 0) {
      throw new Error(`unzip of ${zip} exited ${code}`);
    }
    shards.push(shard.end());
  }
  return shards;
}

/** The record files under a directory, as the harvest wrote them; a file that is none of them is not one. */
export function recordFilesOf(dir) {
  const files = [];
  const unreadable = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, {withFileTypes: true})) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) {
        walk(f);
      } else if (e.name.endsWith('.json')) {
        try {
          const j = JSON.parse(fs.readFileSync(f, 'utf8'));
          if (j === null || typeof j !== 'object' || !Array.isArray(j.records)) {
            throw new Error('not a cause-classes file');
          }
          files.push({...j, spec: specOf(j.file), from: path.relative(dir, f).replace(/\\/g, '/')});
        } catch {
          unreadable.push(path.relative(dir, f).replace(/\\/g, '/'));
        }
      }
    }
  };
  walk(dir);
  return {files, unreadable};
}

/** The classes a `cause-class` annotation names («a ×2 · b»); cut at the annotation's bound, its last word may be a part. */
export function classesOfAnnotation(text) {
  return String(text ?? '').split(' · ').map((c) => c.replace(/ ×\d+$/, '').trim()).filter((c) => c !== '');
}

/**
 * The findings ONE guard's annotation holds («2 finding(s): a · b» — `fileShadowFindings` in tests/e2e/consoleTest.ts), or
 * `undefined` when they can't be told apart: no count, another number of them than it says, a text cut at its bound.
 * Each is judged on its own, or a planted one would excuse the one beside it.
 */
export function findingsOfAnnotation(text) {
  const said = /^(\d+) finding\(s\): (.+)$/s.exec(String(text ?? ''));
  const parts = said === null ? [] : said[2].split(' · ');
  return said !== null && parts.length === Number(said[1]) ? parts : undefined;
}

const keyOf = (id, retry) => `${id}|${retry ?? 0}`;

/**
 * THE VERDICT. `shards` — `shardsOf`; `files` / `unreadable` — `recordFilesOf`; `baseline` — the excuses; `expect` — how
 * many shards the run had. `reasons` is empty when the run is clean; every reason is a sentence of its own.
 */
export function judgeRun({shards, files, unreadable}, baseline, {expect} = {}) {
  const attempts = shards.flatMap((s) => s.attempts);
  const cut = shards.filter((s) => s.cut).map((s) => s.name);
  const plants = baseline.plants ?? {};
  // (By the words of each finding, so a row of one spec's guard never excuses another finding there.)
  const guardWords = new Map();
  for (const row of baseline.guards ?? []) {
    const k = `${row.guard}|${row.spec}`;
    guardWords.set(k, [...(guardWords.get(k) ?? []), ...(row.says ?? [])]);
  }
  const excused = (baseline.excused ?? []).map((row) => ({...row, n: 0}));
  const byKey = new Map();
  const noId = [];
  const twice = [];
  for (const f of files) {
    if (f.id === undefined) {
      noId.push(f.from);
      continue;
    }
    const k = keyOf(f.id, f.retry);
    if (byKey.has(k)) {
      twice.push(`${byKey.get(k).from} and ${f.from}`);
    }
    byKey.set(k, f);
  }
  const ran = new Set(attempts.map((a) => keyOf(a.id, a.retry)));
  const noFile = attempts.filter((a) => !byKey.has(keyOf(a.id, a.retry)));
  // (A file of an attempt the report does not know: a shard's report that never came, judged by its records all the same.)
  const strangers = [...byKey.values()].filter((f) => !ran.has(keyOf(f.id, f.retry)));

  /** Rows of the baseline this run had a use for — `kind|spec|what`. */
  const used = new Set();
  const planted = {};
  const defects = [];
  const openGates = [];
  const quiet = {};
  const guards = [];
  /** A defect class once per attempt, by whichever channel said it. */
  const judgeClass = (cls, where, line, count = 1) => {
    // (The class too: a spec that plants a freeze may still find a leak nobody planted.)
    if (plants[where.spec]?.classes?.includes(cls)) {
      planted[where.spec] = (planted[where.spec] ?? 0) + 1;
      used.add(`plants|${where.spec}|${cls}`);
      return;
    }
    const row = excused.find((x) => x.spec === where.spec && x.title === where.title && x.cls === cls);
    if (row !== undefined) {
      row.n += count;
      if (row.n <= row.max) {
        return;
      }
      line = `excused ${row.max} time(s) at most, and it came ${row.n} — ${line}`;
    }
    defects.push({cls, spec: where.spec, title: where.title, path: where.path ?? where.title, project: where.project, retry: where.retry ?? 0, status: where.status, line: brief(line)});
  };

  const whereOf = (a) => ({spec: a.spec, title: a.title, path: a.path, project: a.project, retry: a.retry, status: a.status});
  const judgedByFile = (f, where) => {
    const said = new Set();
    const counts = {};
    for (const r of f.records) {
      if (/open-gate/.test(r.cls)) {
        openGates.push({cls: r.cls, tier: r.tier, ...where, line: brief(r.line ?? r.title)});
      }
      if (r.tier === 'defect') {
        counts[r.cls] = {n: (counts[r.cls]?.n ?? 0) + 1, line: counts[r.cls]?.line ?? r.line ?? r.title};
      } else {
        const k = `${r.tier} ${r.cls}|${where.spec}`;
        quiet[k] = (quiet[k] ?? 0) + 1;
      }
    }
    for (const [cls, {n, line}] of Object.entries(counts)) {
      said.add(cls);
      judgeClass(cls, where, line, n);
    }
    return said;
  };

  for (const a of attempts) {
    const where = whereOf(a);
    const f = byKey.get(keyOf(a.id, a.retry));
    const said = f === undefined ? new Set() : judgedByFile(f, where);
    for (const note of a.annotations) {
      if (note.type === 'cause-class') {
        for (const cls of classesOfAnnotation(note.description)) {
          // (The bound of the annotation may cut its last class short: a part of a class the file named is that class.)
          if (![...said].some((c) => c === cls || (cls.length >= 12 && c.startsWith(cls)))) {
            said.add(cls);
            judgeClass(cls, where, `named by the test's own annotation${f === undefined ? ' (it has no record file)' : ', not by its record file'}`);
          }
        }
      } else if (GUARDS.includes(note.type)) {
        const words = guardWords.get(`${note.type}|${a.spec}`) ?? [];
        const found = findingsOfAnnotation(note.description);
        const foreign = found?.filter((text) => {
          const own = words.filter((w) => text.includes(w));
          own.forEach((w) => used.add(`guards|${note.type}|${a.spec}|${w}`));
          return own.length === 0;
        });
        if (found === undefined) {
          guards.push({guard: note.type, ...where, line: brief(`its findings can't be told apart: ${note.description}`)});
        } else if (foreign.length > 0) {
          guards.push({guard: note.type, ...where, line: brief(foreign.join(' · '))});
        }
      }
    }
  }
  for (const f of strangers) {
    judgedByFile(f, {spec: f.spec, title: f.title, path: [...(f.path ?? []), f.title].join(' › '), project: f.project, retry: f.retry ?? 0, status: f.status});
  }

  // (Two lists: what makes the records NOT WHOLE — then «clean» was never judged — and the finds in what was judged.)
  const notWhole = [];
  const finds = [];
  const say = (text) => notWhole.push(text);
  if (attempts.length === 0) {
    say('no attempt ran: there is nothing to judge');
  }
  if (expect !== undefined && shards.length !== expect) {
    say(`${shards.length} shard report(s), ${expect} expected`);
  }
  if (cut.length > 0) {
    say(`${cut.length} shard report(s) were cut off: ${cut.join(', ')}`);
  }
  if (noFile.length > 0) {
    say(`${noFile.length} attempt(s) that ran have no record file of their own — «no defect in the records» says nothing about them`);
  }
  if (noId.length > 0) {
    say(`${noId.length} record file(s) carry no test id — nothing says whose they are`);
  }
  if (twice.length > 0) {
    say(`${twice.length} attempt(s) have two record files`);
  }
  if (unreadable.length > 0) {
    say(`${unreadable.length} record file(s) can't be read`);
  }
  if (defects.length > 0) {
    finds.push(`${defects.length} defect class(es) nobody planted: ${[...new Set(defects.map((d) => d.cls))].join(' · ')}`);
  }
  if (openGates.length > 0) {
    finds.push(`${openGates.length} gate(s) that swallowed a press while open: ${[...new Set(openGates.map((g) => g.cls))].join(' · ')}`);
  }
  if (guards.length > 0) {
    finds.push(`${guards.length} guard finding(s) nobody explains: ${[...new Set(guards.map((g) => `${g.guard} in ${g.spec}`))].join(' · ')}`);
  }
  const reasons = [...notWhole, ...finds];
  // (Told for a WHOLE run alone, never red: a narrowed run could not reach most rows, and a class may come on one machine.)
  const unused = expect === undefined ? undefined : [
    ...Object.entries(plants).flatMap(([spec, row]) => (row.classes ?? []).filter((cls) => !used.has(`plants|${spec}|${cls}`)).map((cls) => `plants: ${spec} — ${cls}`)),
    ...(baseline.guards ?? []).flatMap((row) => (row.says ?? []).filter((w) => !used.has(`guards|${row.guard}|${row.spec}|${w}`)).map((w) => `guards: ${row.guard} in ${row.spec} — «${w}»`)),
    ...excused.filter((row) => row.n === 0).map((row) => `excused: ${row.spec} — ${row.cls}`),
  ];
  return {
    pass: reasons.length === 0, reasons, notWhole,
    totals: {shards: shards.length, attempts: attempts.length, files: files.length, planted: Object.values(planted).reduce((n, x) => n + x, 0), strangers: strangers.length},
    planted, defects, openGates, guards,
    noFile: noFile.map((a) => `${a.spec} › ${a.path} [${a.project}] attempt #${a.retry}`),
    noId, twice, unreadable,
    excused: excused.filter((x) => x.n > 0).map(({spec, cls, n, max, why}) => ({spec, cls, n, max, why})),
    quiet,
    ...(unused === undefined ? {} : {unused}),
  };
}

export function renderGate(v) {
  const L = [];
  const {totals: t} = v;
  L.push(`THE E2E GATE ON RECORDS — ${t.shards} shard report(s), ${t.attempts} attempt(s) ran, ${t.files} record file(s)${t.strangers > 0 ? ` (${t.strangers} of attempts the report does not know)` : ''}`);
  L.push(`planted on purpose: ${t.planted} (${Object.entries(v.planted).map(([s, n]) => `${s} ${n}`).join(' · ') || 'none'})`);
  for (const x of v.excused) {
    L.push(`excused: ${x.cls} in ${x.spec} — ${x.n} of at most ${x.max}: ${x.why}`);
  }
  const list = (head, rows, line) => {
    if (rows.length > 0) {
      L.push('', head);
      rows.slice(0, 40).forEach((r) => L.push(`  ✘ ${line(r)}`));
      if (rows.length > 40) {
        L.push(`  … and ${rows.length - 40} more`);
      }
    }
  };
  list('DEFECT classes nobody planted:', v.defects, (d) => `${d.cls}\n      ${d.spec} › ${d.path} [${d.project}] attempt #${d.retry} (${d.status})\n      ${d.line}`);
  list('gates that swallowed a press while open:', v.openGates, (g) => `${g.cls} (${g.tier}) — ${g.spec} › ${g.path}`);
  list('guards\' findings nobody explains:', v.guards, (g) => `${g.guard} — ${g.spec} › ${g.path} [${g.project}]\n      ${g.line}`);
  list('attempts with no record file of their own:', v.noFile, (x) => x);
  list('record files with no test id:', v.noId, (x) => x);
  list('two record files for one attempt:', v.twice, (x) => x);
  list('record files that can\'t be read:', v.unreadable, (x) => x);
  const quiet = Object.entries(v.quiet).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (quiet.length > 0) {
    L.push('', 'planned and info records (counted, never judged here) — class | spec:');
    quiet.forEach(([k, n]) => L.push(`  ${String(n).padStart(4)}  ${k}`));
  }
  if ((v.unused ?? []).length > 0) {
    L.push('', `rows this run never used (a row no run names any more should go; a class may come on one machine only): ${v.unused.length}`);
    v.unused.forEach((row) => L.push(`  · ${row}`));
  }
  L.push('', v.pass ? 'E2E GATE: pass' : `E2E GATE: FAIL — ${v.reasons.join('; ')}`);
  return L.join('\n');
}

async function main(argv) {
  const flag = (name) => {
    const at = argv.indexOf(`--${name}`);
    return at === -1 ? undefined : argv[at + 1];
  };
  const blobs = argv[0];
  const records = flag('records');
  // (`any`: a run narrowed by its `grep` — a shard with no test of it may leave no report.)
  const asked = flag('shards') ?? 'any';
  const expect = asked === 'any' ? undefined : /^[1-9]\d*$/.test(asked) ? Number(asked) : NaN;
  if (blobs === undefined || blobs.startsWith('--') || records === undefined || Number.isNaN(expect)) {
    console.error('usage: node scripts/ci/e2e-gate.mjs <dir of the blob reports> --records <dir> [--shards <n>|any] [--baseline <file>] [--out <file>]');
    return 2;
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  let verdict;
  try {
    const baseline = JSON.parse(fs.readFileSync(flag('baseline') ?? path.join(root, 'tests', 'e2e', 'e2eGateBaseline.json'), 'utf8'));
    verdict = judgeRun({shards: await shardsOf(blobs), ...recordFilesOf(records)}, baseline, {expect});
  } catch (err) {
    // (A gate that could not read its run has judged nothing: never a pass.)
    console.log(`E2E GATE: could not judge — ${err instanceof Error ? err.message : String(err)}`);
    return 2;
  }
  console.log(renderGate(verdict));
  if (flag('out') !== undefined) {
    fs.writeFileSync(flag('out'), `${JSON.stringify(verdict, null, 1)}\n`);
  }
  return verdict.pass ? 0 : 3;
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
