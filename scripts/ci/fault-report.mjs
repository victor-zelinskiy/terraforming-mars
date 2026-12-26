#!/usr/bin/env node
/**
 * THE CENSUS OF THE FAULTS, READ (tests/client/bottle/faultCensus.bottle.ts; the workflow `Fault census`).
 *
 * Its shards leave their walks (`faults-<run>-<shard>.json`: a question of the atlas, the way its answer broke, what the page's judges said).
 * This sums them, prints the night, and writes a findings file of the one shape every workflow speaks (`findings.mjs`): ONE finding per
 * class — what was said, and by which door — with every question that named it.
 *
 *   node scripts/ci/fault-report.mjs <dir> [--expect <shards>] [--context "…"] [--out <findings.json>] [--gate]
 *
 * A shard that left nothing is a pass that is not whole (`--expect`): said, and red. `--gate`: exit 1 when anything was named.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import {fileURLToPath} from 'node:url';

/** A finding's class: the words before its first «: » — a door's and a walk's end carry the question's type, they name no cause of their own. */
export function classOf(finding, kind) {
  const cls = finding.split(': ')[0].trim();
  return /^(?:door|unreached\/door|walk\/\w+|harness)$/.test(cls) ? `${cls}/${kind.replace(/[{].*/s, '')}` : cls;
}

/** `shards` — the parsed files, each a list of walks. */
export function sumFaults(shards) {
  const walks = shards.flat();
  const classes = new Map();
  for (const walk of walks) {
    for (const finding of walk.findings ?? []) {
      const cls = classOf(finding, walk.kind);
      const row = classes.get(cls) ?? {cls, said: finding, walks: []};
      if (!row.walks.some((seen) => seen.n === walk.n && seen.fault === walk.fault)) {
        row.walks.push({n: walk.n, fault: walk.fault, seed: walk.seed, step: walk.step, kind: walk.kind});
      }
      classes.set(cls, row);
    }
  }
  return {
    walks: walks.length, taken: walks.filter((walk) => walk.taken).length,
    clean: walks.filter((walk) => walk.taken && (walk.findings ?? []).length === 0).length,
    hands: walks.filter((walk) => walk.hands === true).length,
    classes: [...classes.values()].sort((a, b) => b.walks.length - a.walks.length || a.cls.localeCompare(b.cls)),
  };
}

export function findingsOf(sum, run) {
  return sum.classes.map((row) => ({
    key: `fault-census|${row.cls}`, kind: 'new-class', title: `[fault-census] ${row.cls}`.slice(0, 200),
    body: [
      'A question of the engine\'s atlas, answered by the pilot\'s hands in the bottle; its answer broke on the wire, and a judge of the page spoke.', '',
      '```', row.said.slice(0, 1_500), '```', '',
      `Named by ${row.walks.length} walk(s):`,
      ...row.walks.slice(0, 12).map((walk) => `- question ${walk.n} · \`${walk.fault}\` · seed ${walk.seed}, answer ${walk.step} · \`${walk.kind.slice(0, 160)}\``), '',
      'Again, on a laptop (minutes):', '```bash',
      `TM_BOTTLE_FAULTS=1 TM_BOTTLE_FAULTS_RUN=${run} TM_BOTTLE_FAULTS_GAMES=24 TM_BOTTLE_FAULTS_ONLY=${row.walks[0].n} TM_BOTTLE_FAULTS_KINDS=${row.walks[0].fault} \\`,
      '  node scripts/client-tests.mts tests/client/bottle/faultCensus.bottle.ts', '```',
    ].join('\n'),
  }));
}

/**
 * WHY THE PASS IS NOT WHOLE (undefined — it is). A shard that left no file died before its first walk; one that left fewer walks than it set out to
 * make (`plan-<run>-<shard>.json`) died on the way, and its file reads like any other.
 */
export function notWhole({expected, shards, walks, planned}) {
  const missing = Math.max(0, expected - shards);
  const unwalked = Math.max(0, planned - walks);
  const why = [...(missing > 0 ? [`${missing} shard(s) left nothing`] : []), ...(unwalked > 0 ? [`${unwalked} of ${planned} walks were never made`] : [])];
  return why.length > 0 ? why.join(', ') : walks === 0 ? 'no walk was made' : undefined;
}

function main(argv) {
  const flag = (name) => (argv.includes(`--${name}`) ? argv[argv.indexOf(`--${name}`) + 1] : undefined);
  const files = [];
  const plans = [];
  const collect = (dir) => fs.readdirSync(dir, {withFileTypes: true}).forEach((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collect(full);
    } else if (/^faults-\d+-\d+\.json$/.test(entry.name)) {
      files.push(full);
    } else if (/^plan-\d+-\d+\.json$/.test(entry.name)) {
      plans.push(JSON.parse(fs.readFileSync(full, 'utf8')).walks);
    }
  });
  collect(argv[0]);
  const run = files.length === 0 ? '0' : /faults-(\d+)-/.exec(path.basename(files[0]))[1];
  const sum = sumFaults(files.map((file) => JSON.parse(fs.readFileSync(file, 'utf8'))));
  console.log(`THE CENSUS OF THE FAULTS — run ${run}: ${sum.walks} walks of ${files.length} shard(s) · the answer broken in ${sum.taken} · clean ${sum.clean} · the pilot's own hands ${sum.hands}`);
  sum.classes.forEach((row) => console.log(`  ✘ ${row.cls} — ${row.walks.length}× (${row.walks.slice(0, 6).map((walk) => `#${walk.n} ${walk.fault}`).join(', ')})\n      ${row.said.slice(0, 260)}`));
  const broken = notWhole({expected: Number(flag('expect') ?? files.length), shards: files.length, walks: sum.walks, planned: plans.reduce((all, n) => all + n, 0)});
  if (broken !== undefined) {
    console.log(`  ✘ THE PASS IS NOT WHOLE — ${broken}`);
  }
  const out = flag('out');
  if (out !== undefined) {
    const findings = findingsOf(sum, run);
    if (broken !== undefined) {
      findings.push({key: 'fault-census|not-whole', kind: 'broken-run', title: '[fault-census] the pass is not whole', body: `${broken} (run ${run}).`});
    }
    fs.writeFileSync(out, JSON.stringify({source: 'fault-census', context: flag('context') ?? `run ${run}`, run: {
      id: process.env.GITHUB_RUN_ID ?? '', url: process.env.GITHUB_REPOSITORY === undefined ? '' : `https://github.com/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`,
      sha: process.env.GITHUB_SHA ?? '',
    }, findings}, null, 1) + '\n');
  }
  return argv.includes('--gate') && (sum.classes.length > 0 || broken !== undefined) ? 1 : 0;
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
