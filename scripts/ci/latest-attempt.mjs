#!/usr/bin/env node
/**
 * THE LATEST ATTEMPT OF EVERY SHARD (#274) — what the E2E report and its gate judge when a run was re-run in part.
 *
 *   node scripts/ci/latest-attempt.mjs <dir of downloaded artifacts, one folder each> <out dir>
 *
 * A shard's artifacts are named `<kind>-<run>-<attempt>-shard<n>` (`playwright-e2e.yml`). The merge and the gate used to
 * download the CURRENT attempt's alone, so a re-run of one failed shard (GitHub's «re-run failed jobs» — the run of
 * 2026-12-05 whose shard 1 passed all its tests and then lost its upload to a `FinalizeArtifact` timeout) left the gate
 * one report of twelve: never whole, whatever the tests did. Now every attempt's artifacts are downloaded and, for each
 * shard, the LATEST attempt is kept — one report per shard, the newest; a shard no attempt reported stays missing, and
 * the gate still says so. A run of one attempt keeps exactly what it kept before.
 *
 * The files of each kept artifact are copied into <out> as `download-artifact`'s `merge-multiple` would lay them.
 */
import * as fs from 'fs';
import * as path from 'path';
import {fileURLToPath} from 'url';

const NAME = /^(.+)-(\d+)-(\d+)-shard(\d+)$/;

/**
 * PURE over the artifacts' names: for each `<kind>` and shard, the name of its latest attempt. `skipped` — the names it
 * did not keep (an earlier attempt of a shard, or a name of no shard), each with its reason.
 */
export function latestPerShard(names) {
  const best = new Map();
  const skipped = [];
  for (const name of names) {
    const m = NAME.exec(name);
    if (m === null) {
      skipped.push({name, why: 'not a shard\'s artifact'});
      continue;
    }
    const [, kind, run, attempt, shard] = m;
    const key = `${kind}|${run}|${shard}`;
    const held = best.get(key);
    if (held === undefined || Number(attempt) > held.attempt) {
      if (held !== undefined) {
        skipped.push({name: held.name, why: `shard ${shard} ran again in attempt ${attempt}`});
      }
      best.set(key, {name, attempt: Number(attempt), shard: Number(shard), kind});
    } else {
      skipped.push({name, why: `shard ${shard} ran again in attempt ${held.attempt}`});
    }
  }
  const kept = [...best.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.shard - b.shard);
  return {kept, skipped};
}

function copyInto(from, to) {
  for (const entry of fs.readdirSync(from, {withFileTypes: true})) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(dst, {recursive: true});
      copyInto(src, dst);
    } else {
      fs.copyFileSync(src, dst);
    }
  }
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [from, to] = process.argv.slice(2);
  if (from === undefined || to === undefined) {
    console.error('usage: node scripts/ci/latest-attempt.mjs <dir of downloaded artifacts> <out dir>');
    process.exit(2);
  }
  fs.mkdirSync(to, {recursive: true});
  const entries = fs.existsSync(from) ? fs.readdirSync(from, {withFileTypes: true}) : [];
  const names = entries.filter((e) => e.isDirectory()).map((e) => e.name);
  const {kept, skipped} = latestPerShard(names);
  if (kept.length === 0 && entries.length > 0) {
    // ONE ARTIFACT MATCHED: `download-artifact` lays a single artifact flat into the path, with no folder of its name
    // (a narrowed run, a one-shard hunt — the branch run of 2026-12-05 whose only record artifact was shard 4's). There
    // is nothing to choose between: it is kept whole.
    copyInto(from, to);
    console.log('latest attempt of every shard: one artifact, laid flat by the download — kept whole');
    process.exit(0);
  }
  for (const k of kept) {
    copyInto(path.join(from, k.name), to);
  }
  const attempts = [...new Set(kept.map((k) => k.attempt))].sort((a, b) => a - b);
  console.log(`latest attempt of every shard: ${kept.length} kept (attempts ${attempts.join(', ') || 'none'}), ${skipped.length} not`);
  for (const k of kept) {
    console.log(`  ${k.kind} shard ${k.shard} ← attempt ${k.attempt}`);
  }
  for (const s of skipped) {
    console.log(`  not kept: ${s.name} — ${s.why}`);
  }
}
