#!/usr/bin/env node
/**
 * THE TESTS THAT WENT RED UNDER A CENSUS — their names and their first words.
 *
 * A census is a reading: its jobs carry `continue-on-error`, and a run of it ends green whatever its tests said. The gallery of the questions
 * of 2026-12-26 was green over nine red tests, two of them a question the console had no screen for — a game with no way on — and nothing in
 * the run said so: they were found by opening the files. The report prints them now. A LIST, NEVER A VERDICT: whose a red is, a reader says.
 *
 * usage: node scripts/ci/censusReds.mjs <census dir>…
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

/** Every census file under the directories (a broken one is no census). */
function* filesOf(dirs) {
  for (const dir of dirs) {
    for (const entry of fs.readdirSync(dir, {recursive: true, withFileTypes: true})) {
      if (entry.isFile() && entry.name.endsWith('.json')) {
        try {
          const read = JSON.parse(fs.readFileSync(path.join(entry.parentPath, entry.name), 'utf8'));
          if (typeof read?.title === 'string' && typeof read.status === 'string') {
            yield read;
          }
        } catch {
          // (a torn file)
        }
      }
    }
  }
}

/** The tests whose LAST attempt was red (a test green on its retry is flaky, and said as such), in the files' order. */
export function redsOf(dirs) {
  const last = new Map();
  for (const file of filesOf(dirs)) {
    const id = `${file.project ?? ''}|${file.id ?? `${file.file}|${file.title}`}|${file.repeat ?? 0}`;
    const known = last.get(id);
    const red = known?.red === true || (file.status !== 'passed' && file.status !== 'skipped');
    last.set(id, known === undefined || (file.retry ?? 0) >= (known.file.retry ?? 0) ? {file, red} : {...known, red});
  }
  const tests = [...last.values()];
  const failed = tests.filter(({file}) => file.status !== 'passed' && file.status !== 'skipped').map(({file}) => file);
  return {tests: tests.length, failed, flaky: tests.filter(({file, red}) => red && file.status === 'passed').map(({file}) => file)};
}

export function wordsOf({tests, failed, flaky}) {
  const line = (file) => `  ✘ ${file.file} › ${file.title}${file.said === undefined ? '' : `\n      ${file.said.slice(0, 300)}`}`;
  return [`RED UNDER THE CENSUS: ${failed.length} of ${tests} tests${flaky.length === 0 ? '' : ` (and ${flaky.length} green on a retry)`} — a list, never a verdict`, ...failed.map(line)].join('\n');
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dirs = process.argv.slice(2);
  if (dirs.length === 0) {
    console.error('usage: node scripts/ci/censusReds.mjs <census dir>…');
    process.exit(2);
  }
  console.log(wordsOf(redsOf(dirs)));
}
