#!/usr/bin/env node
/**
 * THE BOTTLE's REPLAYS — A PROCESS A FILE (FREEZE ZERO, stage M).
 *
 *   npm run test:bottle                          every replay file, one after another
 *   npm run test:bottle -- --parallel 2          two files side by side (the freeze gate, on a CI runner)
 *   npm run test:bottle -- --only replayTurnRule a regex over the file names
 *   npm run test:bottle -- --shard 2/5           the second of five parts (the freeze gate on CI: a job a part)
 *   npm run test:bottle -- --log <dir>           each file's whole output is written there too
 *
 * WHY A PROCESS A FILE. A bottle's page is a whole application and a process keeps a part of every page it has stood:
 * the replays in ONE process ran out of a 4 GB heap at their 125th test (2026-11-30), and the freeze gate, which gives
 * them 6 GB, was a batch of new replays away from the same end. The monkey's pass was cut into processes for this very
 * reason; a replay file is a process of its own by construction, however many of them there come to be. (What is kept
 * from page to page is not found: the cut bounds it, it does not cure it.)
 *
 * GREEN MEANS «EVERY FILE RAN AND SAID SO»: a process that died says no count and is red with its exit code (134 — an
 * abort, the heap's end among them); a file that collected nothing is red; and all of them together clear a floor
 * (`FLOOR` — a tripwire under the real count, raised when replays land, never a target).
 */
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'tests', 'client', 'bottle');
/** How many tests all the files together must have PASSED (182 stood on 2026-11-30). */
export const FLOOR = 170;

/** Every replay file, in a stable order — read from the folder, never a list somebody must remember. */
export function bottleFiles(dir = DIR) {
  return fs.readdirSync(dir).filter((name) => name.endsWith('.bottle.ts')).sort();
}

/** THE FILES OF ONE PART, `i/n` counted from one: every n-th file, so the parts together are every file, each once. */
export function shardOf(files, shard) {
  const [, i, n] = /^([1-9]\d*)\/([1-9]\d*)$/.exec(shard) ?? [];
  if (i === undefined || Number(i) > Number(n)) {
    throw new Error(`--shard ${shard}: a part is «i/n», from 1/n to n/n`);
  }
  return files.filter((_, at) => at % Number(n) === Number(i) - 1);
}

/** Mocha's own words over one file's output: what passed, failed, was skipped — `undefined` when it never said. */
export function countOf(output) {
  const plain = output.replace(/\u001b\[[0-9;]*m/g, '');
  const read = (word) => {
    const found = [...plain.matchAll(new RegExp(`^ +(\\d+) ${word}\\b`, 'gm'))].at(-1);
    return found === undefined ? undefined : Number(found[1]);
  };
  const passing = read('passing');
  return passing === undefined ? undefined : {passing, failing: read('failing') ?? 0, pending: read('pending') ?? 0};
}

/** THE VERDICT over every file's end (pure): the reasons it is red, none when it is green. `whole` — no file was left out. */
export function verdictOf(results, {whole, floor = FLOOR}) {
  const reasons = [];
  let passing = 0;
  for (const {file, code, count} of results) {
    if (count === undefined) {
      reasons.push(`${file}: no count — the process ended ${code} before it said one${code === 134 ? ' (an abort: the heap, as a rule)' : ''}`);
      continue;
    }
    passing += count.passing;
    if (count.failing > 0 || code !== 0) {
      reasons.push(`${file}: ${count.failing} failing (exit ${code})`);
    } else if (count.passing + count.pending === 0) {
      reasons.push(`${file}: collected nothing`);
    }
  }
  if (results.length === 0) {
    reasons.push('no replay file was run');
  }
  if (whole && passing < floor) {
    reasons.push(`${passing} passed in all — under the floor of ${floor}: replays have stopped being collected`);
  }
  return {passing, reasons};
}

function runFile(file, {echo, log}) {
  return new Promise((resolve) => {
    const heap = /max-old-space-size/.test(process.env.NODE_OPTIONS ?? '') ? process.env.NODE_OPTIONS :
      `${process.env.NODE_OPTIONS ?? ''} --max-old-space-size=6144`.trim();
    const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'client-tests.mts'), `tests/client/bottle/${file}`],
      {cwd: ROOT, env: {...process.env, NODE_ENV: 'development', NODE_OPTIONS: heap}, shell: false});
    let output = '';
    const take = (chunk) => {
      output += chunk;
      if (echo) {
        process.stdout.write(chunk);
      }
    };
    child.stdout.setEncoding('utf8').on('data', take);
    child.stderr.setEncoding('utf8').on('data', take);
    const end = (code) => {
      if (log !== undefined) {
        fs.writeFileSync(path.join(log, `${file}.log`), output);
      }
      resolve({file, code, count: countOf(output), output});
    };
    child.on('error', (error) => {
      output += `\n${error.message}\n`;
      end(127);
    });
    child.on('close', (code, signal) => end(code ?? (signal === null ? 1 : 128)));
  });
}

async function main(argv) {
  const value = (name) => {
    const at = argv.indexOf(`--${name}`);
    return at === -1 ? undefined : argv[at + 1];
  };
  const only = value('only');
  const shard = value('shard');
  const named = bottleFiles().filter((file) => only === undefined || new RegExp(only).test(file));
  const files = shard === undefined ? named : shardOf(named, shard);
  const parallel = Math.max(1, Math.min(files.length, Number(value('parallel') ?? '1') || 1));
  const log = value('log');
  if (log !== undefined) {
    fs.mkdirSync(log, {recursive: true});
  }
  const results = [];
  let next = 0;
  const lane = async () => {
    while (next < files.length) {
      const file = files[next++];
      const started = Date.now();
      const result = await runFile(file, {echo: parallel === 1, log});
      results.push(result);
      const said = result.count === undefined ? `no count (exit ${result.code})` :
        `${result.count.passing} passing · ${result.count.failing} failing · ${result.count.pending} pending`;
      console.log(`[bottle] ${file}: ${said} · ${Math.round((Date.now() - started) / 1000)} s`);
      const red = verdictOf([result], {whole: false}).reasons.length > 0;
      if (red && parallel > 1) {
        console.log(result.output.split('\n').slice(-60).join('\n'));
      }
    }
  };
  await Promise.all(Array.from({length: parallel}, lane));
  const {passing, reasons} = verdictOf(results, {whole: only === undefined && shard === undefined});
  console.log(reasons.length === 0 ? `[bottle] GREEN — ${passing} passing in ${results.length} file(s), a process each` :
    `[bottle] RED — ${passing} passing in ${results.length} file(s):\n${reasons.map((reason) => `  · ${reason}`).join('\n')}`);
  return reasons.length === 0 ? 0 : 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(await main(process.argv.slice(2)));
}
