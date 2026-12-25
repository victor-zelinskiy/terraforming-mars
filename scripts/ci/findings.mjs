#!/usr/bin/env node
/**
 * CI FINDINGS — ONE MECHANISM FOR EVERY WORKFLOW (docs/claude/ci-findings.md).
 *
 * A scheduled run that goes red at night must not wait for somebody to open its log. Every workflow of this repository
 * ends by saying WHAT IT FOUND in one shape (a «finding»), and one filer turns findings into GitHub issues — one issue
 * per finding KEY, for good: seen again → the same issue is touched (a counter in its body, never a comment a night);
 * closed and seen again → reopened as a regression. The morning triage agent works that queue.
 *
 *   node scripts/ci/findings.mjs from-monkey <monkey-report.json> --source freeze-gate|monkey --context "seed fz1" [--repro "<command>"]
 *   node scripts/ci/findings.mjs from-playwright <merged-report.json> --source e2e [--context "nightly"]
 *   node scripts/ci/findings.mjs from-e2e-gate <e2e-gate.json> --source e2e [--context "nightly"]   (the gate on records: scripts/ci/e2e-gate.mjs)
 *   node scripts/ci/findings.mjs from-fuzz <fuzz-report.json> --baseline tests/fuzz/engineFuzzBaseline.json [--context "seed 2046500000"]
 *                                                                              (the engine fuzz: a class the baseline does not hold)
 *   node scripts/ci/findings.mjs from-census <test-results/census> --baseline tests/e2e/censusScreensBaseline.json [--context "…"]
 *                                                                              (the screen census: a class the baseline does not hold, filed to its owner)
 *   node scripts/ci/findings.mjs broken --source <source> --context "seed fz1" --what "the gate died before its report"
 *   node scripts/ci/findings.mjs red-run --source ci|release --workflow "CI" --run-id <id>   (a red run of a push: one finding per failed job;
 *                                            a run that never started, `startup_failure`, has no job: one finding of its own.
 *                                            `--run-json <file>`: the run as `gh run view --json` gave it, read from a file)
 *   node scripts/ci/findings.mjs from-sentry <issues.json> [<issues.json> …] [--since 26h]   (what REAL sessions reported: `node scripts/diag.mjs issues --env box|production --json`, a file per environment)
 *   node scripts/ci/findings.mjs sentry-open                                   (the Sentry short ids of the OPEN `src:sentry` issues, a line each)
 *   node scripts/ci/findings.mjs sentry-settled <statuses.json> [--dry]        (closes the ones Sentry no longer holds open: `node scripts/diag.mjs status <ids> --json`)
 *   node scripts/ci/findings.mjs sentry-id-of <issue number>                   (the Sentry short id a finding's issue is of — or nothing)
 *   node scripts/ci/findings.mjs file <findings.json> [<findings.json> …]      (needs GH_TOKEN and GITHUB_REPOSITORY)
 *   node scripts/ci/findings.mjs file --dry <findings.json>                    (prints what it would do)
 *
 * `from-monkey` also takes `--failed-walks <dir>` (a walk the harness itself failed — one finding per walk) and
 * `--gate-red` (the gate was red and the report names nothing: said as a `broken-run`, never a quiet night).
 *
 * `file --none-is-broken <source>` (a night's filing): NO findings file at all is a broken run of that source — a
 * plan that failed, a gate that never spoke. A night that was judged leaves a file, empty or not.
 *
 * `from-*` print the findings file to stdout (`--out <file>` writes it). A findings file:
 *   {source, context, run: {id, url, sha}, findings: [{key, kind, title, body, proof?}]}
 *
 * `proof` = THE RE-RUN THAT WOULD PROVE A FIX: `{workflow, inputs}` — the same table by the same seed, the same test
 * by its title. It rides the issue as a hidden marker (`<!-- ci-proof:… -->`), and the ci-fix lane
 * (scripts/ci/land.mjs) starts exactly that run on a fix's branch — so what proves a fix is named by the run that
 * FOUND the defect, never by whoever fixes it.
 *
 * KINDS: `new-class` (a cause class no baseline holds) · `new-table` (a known class on a table its baseline row doesn't
 * name — #257: the row's reason is about its own tables) · `never-cured` (a stall nobody ended) · `failed` (a test red on
 * every attempt) · `flaky` (red, then green on a retry) · `broken-run` (the run itself did not produce a verdict) ·
 * `field` (a defect a real session reported to Sentry — the box, a player's machine) · `owner-law` (the gate red by
 * the ONE-OWNER LAW: a press, a surface or the bar parted from the function's word — named by its verdict, with the
 * tables that walked it; it is no cause class, and until it had a kind of its own it was filed as «red with nothing
 * named» — issue #84) · `beat-law` (the gate red by the BEAT LAW: a frame in a transient beat stood with nothing in
 * flight under it past the doors' bar — a stall, or a pause nobody declared; named by the beat) · `story-untold` (stage 8:
 * a presentation promised and not told on a painted page — one per story and reason, whatever line said it) ·
 * `fuzz-gate` (what a night of the engine fuzz was short of — scripts/ci/fuzz-gate.mjs, one per reason) ·
 * `story-book` (the story book itself out of its law: a class out of balance, a story open at a game's final scoring,
 * a measured story booked blind where the page had a layout) · `guard-finding` (the e2e gate on records: a guard of the
 * harness found something in a test that ran and nothing explains it — an uncaught error of the page above all).
 *
 * A FLOOD IS ONE FINDING: a run that names more than MASS findings (a broken build reads as 571 red tests) files ONE
 * issue that lists them — never a hundred issues a night.
 *
 * LABELS (created on demand): `ci-finding` · `src:<source>` · `kind:<kind>` · `triage:needed` — the agent replaces the
 * last one with its verdict (`triage:real` · `triage:harness` · `triage:noise` · `triage:flake` · `triage:infra`).
 * A finding that names its `owner` (the screen census's: `ui`) is filed with `taken:<owner>` instead of `triage:needed`
 * — ONE owner label per issue — and an issue a session owns keeps that owner when it is reopened as a regression.
 */
import {execFileSync} from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {fileURLToPath} from 'node:url';
import {findReproductions, whereSearch} from '../diag-lib.mjs';
import {BEAT_LAW_QUIET_MS, beatLawBroken, ownerLawBroken} from '../monkey-report.mjs';

const [command, ...rest] = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = rest.indexOf(`--${name}`);
  return at === -1 || rest[at + 1] === undefined ? fallback : rest[at + 1];
};
const positional = rest.filter((arg, i) => !arg.startsWith('--') && !(i > 0 && rest[i - 1].startsWith('--') && rest[i - 1] !== '--dry'));

function runInfo() {
  const repo = process.env.GITHUB_REPOSITORY ?? '';
  // (A watcher files for the run it WATCHED, not for itself.)
  const id = process.env.FINDING_RUN_ID ?? process.env.GITHUB_RUN_ID ?? '';
  return {
    id,
    url: repo !== '' && id !== '' ? `https://github.com/${repo}/actions/runs/${id}` : '',
    sha: process.env.FINDING_SHA ?? process.env.GITHUB_SHA ?? '',
  };
}

function emit(doc) {
  const text = `${JSON.stringify(doc, null, 1)}\n`;
  const out = flag('out', undefined);
  if (out === undefined) {
    process.stdout.write(text);
  } else {
    fs.writeFileSync(out, text);
    console.error(`[findings] ${doc.findings.length} finding(s) → ${out}`);
  }
}

const fence = (text) => `\`\`\`\n${String(text).replace(/```/g, "'''")}\n\`\`\``;

/*
 * WHERE TO START — every finding of a cause class says where its class LIVES IN THE CODE, read off this checkout by
 * the same search as `npm run diag -- where <class>`: the row of the shape table that reads the line, the site that
 * prints it, where each word of the class is declared, the tests and replays that name the class, and the lines of
 * the freeze program's worklist that mention it. A reader of the ticket — the morning agent has no collector access
 * and no memory of yesterday — starts at a file and a line instead of at a grep (the owner, 2026-11-19: «чтобы
 * проблемы зависаний было как можно более удобно находить … и другим агентам»). Nothing of a session is in it: it is
 * the repository's own text.
 */
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let sourceCache;
function repoTexts() {
  if (sourceCache !== undefined) {
    return sourceCache;
  }
  const read = (dir, exts) => {
    const out = [];
    const walk = (at) => {
      for (const entry of fs.readdirSync(at, {withFileTypes: true})) {
        const full = path.join(at, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== 'node_modules' && entry.name !== 'genfiles') {
            walk(full);
          }
        } else if (exts.some((ext) => entry.name.endsWith(ext))) {
          out.push({path: path.relative(REPO, full).split(path.sep).join('/'), text: fs.readFileSync(full, 'utf8')});
        }
      }
    };
    if (fs.existsSync(dir)) {
      walk(dir);
    }
    return out;
  };
  const shapesPath = path.join(REPO, 'src', 'common', 'diagnostics', 'shapes.ts');
  const planPath = path.join(REPO, 'docs', 'claude', 'console', 'freeze-zero', 'PLAN.md');
  sourceCache = {
    code: [...read(path.join(REPO, 'src', 'client'), ['.ts', '.vue']), ...read(path.join(REPO, 'electron'), ['.ts'])],
    tests: read(path.join(REPO, 'tests'), ['.ts']),
    shapes: fs.existsSync(shapesPath) ? fs.readFileSync(shapesPath, 'utf8') : '',
    plan: fs.existsSync(planPath) ? fs.readFileSync(planPath, 'utf8').split('\n') : [],
  };
  return sourceCache;
}

/**
 * WHERE A STORY IS DECLARED (stage 8): its id is the literal of ONE `declareStory('<family>:<name>', …)` beside its
 * teller (diagnostics law 24) — found as that literal, never by a fuzzy search over its words (`token` alone names a
 * hundred files).
 */
function storyDeclaration(id) {
  let repo;
  try {
    repo = repoTexts();
  } catch {
    return [];
  }
  const literal = new RegExp(`declareStory\\(\\s*['"\`]${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"\`]`);
  const hits = [];
  for (const {path: file, text} of repo.code) {
    if (!text.includes('declareStory(')) {
      continue;
    }
    text.split('\n').forEach((line, index) => {
      // (A comment that SHOWS the form — the book's own header — declares nothing.)
      if (hits.length < 3 && literal.test(line) && !/^\s*(?:\*|\/\/|\/\*)/.test(line)) {
        hits.push(`\`${file}:${index + 1}\``);
      }
    });
  }
  return [hits.length > 0 ? `- the story is declared at: ${hits.join(' · ')} — its teller stands beside it` :
    `- no \`declareStory('${id}', …)\` declares it in this checkout (its id is the literal of ONE declaration, beside its teller)`];
}

/**
 * The «where to start» lines of a cause class (markdown) — empty when the class names nothing this checkout knows.
 * `declared` — lines that say where the class's own words are declared, in place of the search by its words.
 */
function startHere(cls, {declared} = {}) {
  if (typeof cls !== 'string' || !/^[a-z][a-z0-9-]*\/[^\s]+$/i.test(cls)) {
    return [];
  }
  let repo;
  try {
    repo = repoTexts();
  } catch {
    return [];
  }
  const lines = [];
  const at = (hit) => `\`${hit.file}:${hit.line}\``;
  try {
    const found = whereSearch(repo.code, cls, {shapesText: repo.shapes});
    if (found.row !== undefined) {
      lines.push(`- the shape's row (what the line is, its tier): ${at(found.row)}`);
    }
    const printed = found.hits.filter((hit) => hit.rank === 0).slice(0, 3);
    if (printed.length > 0) {
      lines.push(`- printed at: ${printed.map(at).join(' · ')}`);
    }
    // AN INVARIANT's id is the first argument of its one door (`invariantBroken('<module>:<what>', …)`) — often built
    // from parts, so it is found by its module word beside the call, never as one literal.
    const invariant = cls.startsWith('invariant/broken/') ? cls.slice('invariant/broken/'.length).split(':')[0] : undefined;
    if (invariant !== undefined) {
      const checked = [];
      for (const {path: file, text} of repo.code) {
        if (!text.includes('invariantBroken(')) {
          continue;
        }
        text.split('\n').forEach((line, index) => {
          if (checked.length < 4 && line.includes('invariantBroken(') && line.toLowerCase().includes(`${invariant}:`)) {
            checked.push({file, line: index + 1});
          }
        });
      }
      if (checked.length > 0) {
        lines.push(`- the invariant is checked at: ${checked.map(at).join(' · ')}`);
      }
    }
    lines.push(...(declared ?? []));
    // The class's own words are names of the code too — a wait's id, a hold's label.
    for (const word of invariant !== undefined || declared !== undefined ? [] : found.rest.slice(0, 4)) {
      if (!/[a-z]{3}/i.test(word)) {
        continue;
      }
      const declared = whereSearch(repo.code, word, {shapesText: repo.shapes}).hits.filter((hit) => hit.rank <= 2).slice(0, 2);
      if (declared.length > 0) {
        lines.push(`- \`${word}\` is declared at: ${declared.map(at).join(' · ')}`);
      }
    }
  } catch {
    // (A search that failed says nothing — the finding is filed without its pointers.)
  }
  const named = findReproductions(repo.tests, cls).slice(0, 4);
  lines.push(named.length > 0 ? `- named in the tests: ${named.map(at).join(' · ')}` : '- no test or replay names this class yet');
  const tail = cls.split('/').slice(2).join('/');
  const planned = [];
  repo.plan.forEach((line, index) => {
    if (planned.length < 4 && (line.includes(cls) || (tail.length >= 6 && line.includes(tail)))) {
      planned.push(index + 1);
    }
  });
  if (planned.length > 0) {
    lines.push(`- the freeze program's worklist mentions it: \`docs/claude/console/freeze-zero/PLAN.md\` line${planned.length === 1 ? '' : 's'} ${planned.join(', ')}`);
  }
  return lines.length === 0 ? [] : ['', '**Where to start** (read off this checkout — `npm run diag -- where <class>` prints the same, with the lines):', ...lines];
}

// ── from a monkey report (the bottle's gate and the real-browser monkey speak the same report) ──────────────────────
function fromMonkey() {
  const source = flag('source', 'monkey');
  const context = flag('context', '');
  const repro = flag('repro', '');
  const report = JSON.parse(fs.readFileSync(positional[0], 'utf8'));
  const findings = [];
  for (const cls of report.diff?.newClasses ?? []) {
    const info = report.classes?.[cls] ?? {};
    const first = info.first ?? {};
    const table = String(first.title ?? '').replace(/^monkey · /, '');
    const seed = String(first.seed ?? '').split(':')[0];
    const named = /^[A-Za-z0-9_-]+$/.test(table) && /^[A-Za-z0-9_-]+$/.test(seed);
    findings.push({
      key: `${source}|class|${cls}`,
      kind: 'new-class',
      ...(named ? {proof: source === 'freeze-gate' ?
        {workflow: 'Freeze gate', inputs: {seeds: seed, only: `^${table}$`}} :
        {workflow: 'Monkey', inputs: {seed, only: `^${table}$`, shards: '1', perturb: flag('perturb', 'none')}}} : {}),
      title: `[${source}] new cause class: ${cls}`,
      body: [
        `**A cause class no baseline holds** — named by \`${source}\`${context === '' ? '' : ` (${context})`}.`,
        '',
        `- class: \`${cls}\` (tier \`${info.tier ?? '?'}\`)`,
        `- walks that named it: ${info.tests ?? '?'} · records: ${info.records ?? '?'}`,
        `- first: ${first.title ?? '?'}${first.seed === undefined ? '' : ` · seed \`${first.seed}\``}`,
        ...(first.line === undefined ? [] : ['', fence(first.line)]),
        ...startHere(cls),
        ...(repro === '' ? [] : ['', '**Repeat it:**', fence(repro.replace(/<table>/g, String(first.title ?? '').replace(/^monkey · /, '')).replace(/<seed>/g, String(first.seed ?? '').split(':')[0])
          // (A WHOLE GAME is repeated by its number — `autopilot · game 12`, seed `ap0:12`.)
          .replace(/<game>/g, /game (\d+)/.exec(String(first.title ?? ''))?.[1] ?? '<n>'))]),
      ].join('\n'),
    });
  }
  /*
   * A KNOWN CLASS ON A TABLE ITS ROW DOESN'T NAME IS A FINDING BY CLASS AND TABLE (#257 — `monkey-report.newOnTables`):
   * the gate is red by it, and the class is no new one, so `newClasses` never holds it. Proven on that table and seed.
   */
  for (const row of report.diff?.newOnTables ?? []) {
    const info = report.classes?.[row.cls] ?? {};
    const seed = /^seed ([A-Za-z0-9_-]+)$/.exec(context)?.[1] ?? String(info.first?.seed ?? '').split(':')[0];
    for (const table of row.tables ?? []) {
      const named = /^[A-Za-z0-9_-]+$/.test(table) && /^[A-Za-z0-9_-]+$/.test(seed);
      findings.push({
        key: `${source}|class-table|${row.cls}|${table}`,
        kind: 'new-table',
        ...(named ? {proof: source === 'freeze-gate' ?
          {workflow: 'Freeze gate', inputs: {seeds: seed, only: `^${table}$`}} :
          {workflow: 'Monkey', inputs: {seed, only: `^${table}$`, shards: '1', perturb: flag('perturb', 'none')}}} : {}),
        title: `[${source}] a known class on a new table: ${row.cls} (${table})`.slice(0, 240),
        body: [
          `**A known cause class on a table its baseline row doesn't name** — named by \`${source}\`${context === '' ? '' : ` (${context})`}.`,
          'The row\'s reason is about the tables it names, so on this one the class is new.',
          '',
          `- class: \`${row.cls}\` (tier \`${info.tier ?? '?'}\`)`,
          `- table: \`${table}\``,
          `- known on: ${(row.known ?? []).map((name) => `\`${name}\``).join(' · ') || '?'}`,
          ...startHere(row.cls),
        ].join('\n'),
      });
    }
  }
  /*
   * A STORY UNTOLD ON A PAINTED PAGE IS A FINDING BY ITS STORY (stage 8 — `monkey-report.aggregateStories`): one per
   * story and reason (`<source>|story-untold|<story>|<reason>`), whatever line said it — the book's own, or a NET's
   * that carries the story's tail. That net keeps its own class and its own issue (a hold's ceiling is a freeze signal
   * first); the story is the second key, and the finding names the net that cut it. Its words are names of the code:
   * the story's id is the literal of ONE `declareStory(…)` beside its teller, so «where to start» finds it.
   */
  const mostOf = (map) => Object.entries(map ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([word]) => word);
  for (const cls of report.diff?.newStories ?? []) {
    const row = report.stories?.untold?.[cls] ?? {};
    const [, , story = '?', reason = '?'] = String(cls).split('/');
    const first = row.first ?? {};
    const shown = mostOf(row.shown);
    const by = mostOf(row.by);
    const table = String(first.title ?? '').replace(/^monkey · /, '');
    const seed = String(first.seed ?? '').split(':')[0];
    const named = /^[A-Za-z0-9_-]+$/.test(table) && /^[A-Za-z0-9_-]+$/.test(seed);
    findings.push({
      key: `${source}|story-untold|${story}|${reason}`,
      kind: 'story-untold',
      ...(named ? {proof: source === 'freeze-gate' ?
        {workflow: 'Freeze gate', inputs: {seeds: seed, only: `^${table}$`}} :
        {workflow: 'Monkey', inputs: {seed, only: `^${table}$`, shards: '1', perturb: flag('perturb', 'none')}}} : {}),
      title: `[${source}] a story untold on a painted page: ${story} — ${reason}, shown ${shown[0] ?? '?'}`.slice(0, 240),
      body: [
        `**A presentation the product promised was not told, on a page that painted** — named by \`${source}\`${context === '' ? '' : ` (${context})`}. ` +
          'Not a page that did not paint, not a stage the player kept covered (those are planned by the book\'s own proof): the player was shown something else.',
        '',
        `- story: \`${story}\` — untold \`${reason}\`, shown \`${shown.join('` / `') || '?'}\``,
        `- class: \`${cls}\` · ${row.ends ?? '?'} untold end(s) in ${row.records ?? '?'} record(s) of ${row.tests ?? '?'} test(s)${first.world === undefined ? '' : ` · world ${first.world}`}`,
        `- said by: ${by.map((word) => (word === 'its own line' ? 'the book\'s own line (`[story] untold …`)' :
          `the net \`${word}\` — its own line carries the story's tail; its class and its issue stay the net's`)).join(' · ') || '?'}`,
        `- first: ${first.title ?? '?'}${first.seed === undefined ? '' : ` · seed \`${first.seed}\``}`,
        ...(first.line === undefined ? [] : ['', fence(first.line)]),
        // (The story's id is found as its declaration's literal; the reason is a word of the closed list, never a name of the code.)
        ...startHere(cls, {declared: storyDeclaration(story)}),
        ...(repro === '' ? [] : ['', '**Repeat it:**', fence(repro.replace(/<table>/g, table).replace(/<seed>/g, seed)
          .replace(/<game>/g, /game (\d+)/.exec(String(first.title ?? ''))?.[1] ?? '<n>'))]),
      ].join('\n'),
    });
  }
  // …AND WHAT ELSE THE GATE REFUSES OF THE BOOK, by name: a class out of balance (a story opened and never ended
  // anywhere, or ended twice over), a story still open when a whole game reached its final scoring, a measured story
  // booked blind where the page HAD a layout (the world was declared wrong). A tally nobody read is the pass not whole.
  const book = report.stories ?? {};
  const unbalancedBy = new Map();
  for (const row of book.unbalanced ?? []) {
    unbalancedBy.set(row.id, [...(unbalancedBy.get(row.id) ?? []), row]);
  }
  for (const [story, rows] of unbalancedBy) {
    findings.push({
      key: `${source}|story-unbalanced|${story}`,
      kind: 'story-book',
      title: `[${source}] the story book does not balance: ${story}`.slice(0, 240),
      body: [
        `**A story class out of balance**${context === '' ? '' : ` (${context})`} — opened is not told + cut + by design + blind + untold + still open: ` +
          'a story was opened and never ended anywhere, or ended where it was never opened. The book\'s own identity (`src/common/diagnostics/stories.ts` `unbalanced`) — a defect of the book, or of a harness that read it.',
        '',
        ...rows.slice(0, 12).map((row) => `- ${row.world} · ${row.test}: opened ${row.opened} ≠ ended ${row.ended} + open ${row.open}`),
      ].join('\n'),
    });
  }
  const openBy = new Map();
  for (const row of book.openAtFinal ?? []) {
    for (const story of Object.keys(row.open ?? {})) {
      openBy.set(story, [...(openBy.get(story) ?? []), row]);
    }
  }
  for (const [story, rows] of openBy) {
    findings.push({
      key: `${source}|story-open|${story}`,
      kind: 'story-book',
      title: `[${source}] a story still open at the final scoring: ${story}`.slice(0, 240),
      body: [
        `**A whole game reached its final scoring with a story of \`${story}\` still open**${context === '' ? '' : ` (${context})`} — promised, and its teller never said how it ended. ` +
          'A story ends exactly once — told, cut by the player, by design, or untold with its reason; one that stands at the end of a game is a promise nobody kept or named.',
        '',
        ...rows.map((row) => `- ${row.title}${row.seed === undefined ? '' : ` (${row.seed})`} — ${story} ×${row.open[story]}`),
        ...(repro === '' ? [] : ['', '**Repeat it:**', fence(repro.replace(/<game>/g, /game (\d+)/.exec(String(rows[0].title))?.[1] ?? '<n>'))]),
      ].join('\n'),
    });
  }
  for (const row of book.blindWithLayout ?? []) {
    findings.push({
      key: `${source}|story-blind|${row.id}`,
      kind: 'story-book',
      title: `[${source}] a measured story booked blind on a page that has layout: ${row.id}`.slice(0, 240),
      body: `**${row.n} stor(ies) of \`${row.id}\` were booked \`blind\` where the page had a layout**${context === '' ? '' : ` (${context})`} — only the bottle is blind ` +
        '(its harness declares `setStoryWorld({layout: false})`). A real page that says so of itself hides every untold story of a measured class: read who declared the world.',
    });
  }
  // THE WHOLE GAMES' OWN FAILURES (stage 6 — `monkey-report.aggregateAutopilot`): a game nobody could move is the
  // freeze itself, a rebuild is the last line taken. Neither is a cause class, so `newClasses` never held them.
  for (const game of report.autopilot?.stuck ?? []) {
    const name = String(game).split(' — ')[0];
    findings.push({
      key: `${source}|stuck|${name}`,
      kind: 'failed',
      title: `[${source}] a whole game STUCK: ${name}`.slice(0, 240),
      body: [
        `**A whole game stood where nobody could move it**${context === '' ? '' : ` (${context})`} — the pilot pressed, the door answered what it could, and the table did not go on.`,
        '',
        `- game: ${game}`,
        ...(repro === '' ? [] : ['', '**Repeat it:**', fence(repro.replace(/<game>/g, /game (\d+)/.exec(String(game))?.[1] ?? '<n>'))]),
      ].join('\n'),
    });
  }
  if ((report.autopilot?.rebuilds ?? 0) > 0) {
    findings.push({
      key: `${source}|rebuilds`,
      kind: 'failed',
      title: `[${source}] the last line was taken in a whole game (${report.autopilot.rebuilds} rebuild(s))`,
      body: `**${report.autopilot.rebuilds} rebuild(s) of the console session in whole games**${context === '' ? '' : ` (${context})`} — a stall the arbiter's ladder did not end. ` +
        'Read the report: the `liveness/stall/…` classes of the pass name the screens, each game\'s file carries its presses (`walk`).',
    });
  }
  /*
   * WHAT THE GATE REFUSES SINCE STAGE M (`monkey-report.gateVerdict` — the fresh look's audit, 2026-11-28, A1 · A7),
   * filed by name. A SCREEN THE DOOR HAD TO ANSWER THREE TIMES is one finding per SCREEN — the screen is the class:
   * CI's browser game 632 stood on «Парламент · A Выполняется…» for four generations, the door answered twenty-four
   * questions, the game was «1 capped», and no issue existed. A game that ENDED ON THE PILOT's CAP was not played. A
   * pass that is NOT WHOLE — a shard that died, a harness that threw, a file cut short — is said: it measured less
   * than it was asked to, and a quiet queue must never be read as a clean night.
   */
  const screens = new Map();
  for (const game of report.autopilot?.doorStuck ?? []) {
    const screen = /under «(.*)»$/.exec(String(game))?.[1] ?? String(game);
    screens.set(screen, [...(screens.get(screen) ?? []), String(game)]);
  }
  for (const [screen, games] of screens) {
    findings.push({
      key: `${source}|unanswerable-screen|${screen}`,
      kind: 'failed',
      title: `[${source}] a screen that could not be answered: ${screen}`.slice(0, 240),
      body: [
        `**The door answered three times or more under ONE unchanged screen**${context === '' ? '' : ` (${context})`} — the walk pressed what the bar offered and the question stood; ` +
          'the server\'s door answered for the seat and the game went on behind a screen that did not. A freeze no net named (or a layout the pilot has no hands for — read the walk).',
        '',
        `- the screen: \`${screen}\``,
        ...games.map((game) => `- ${game.replace(/ under «.*»$/, '')}`),
        ...(repro === '' ? [] : ['', '**Repeat it:**', fence(repro.replace(/<game>/g, /game (\d+)/.exec(games[0])?.[1] ?? '<n>'))]),
      ].join('\n'),
    });
  }
  if ((report.autopilot?.capped ?? []).length > 0) {
    findings.push({
      key: `${source}|capped`,
      kind: 'failed',
      title: `[${source}] ${report.autopilot.capped.length} whole game(s) ended on the pilot's cap, not on the final scoring`,
      body: [
        `**A game that reached the press budget was not played to its end**${context === '' ? '' : ` (${context})`} — a pilot that walked in circles, or a screen it could not leave. ` +
          'Read the game\'s walk: where its last hundreds of presses stood.',
        '',
        ...report.autopilot.capped.map((game) => `- ${game}`),
        ...(repro === '' ? [] : ['', '**Repeat it:**', fence(repro.replace(/<game>/g, /game (\d+)/.exec(String(report.autopilot.capped[0]))?.[1] ?? '<n>'))]),
      ].join('\n'),
    });
  }
  /*
   * A PAGE THAT LEFT BEFORE ITS GAME WAS OVER (#257 — `gateVerdict` refuses it whatever the baseline has). While its
   * class (`bottle/page-left/…`) is NEW, that class's own finding says it. A leave no new class names (one the
   * baseline has, a file that recorded no phase) is said here: a red gate is never «nothing named».
   */
  const namedLeaves = (report.diff?.newClasses ?? []).map((cls) => /^bottle\/page-left\/server:(.+)\/page:(.+)$/.exec(String(cls)))
    .filter((words) => words !== null).map(([, server, page]) => `: server ${server}, page ${page}`);
  const leaves = [...(report.totals?.leftMidGame ?? []), ...(report.autopilot?.left ?? [])].map(String)
    .filter((where) => !namedLeaves.some((words) => where.includes(words)));
  if (leaves.length > 0) {
    findings.push({
      key: `${source}|page-left`,
      kind: 'failed',
      title: `[${source}] a page left before its game was over (${leaves.length})`,
      body: [
        `**A walk ended where its page asked to leave, and that was not the final screen**${context === '' ? '' : ` (${context})`} — nothing after that press was walked. ` +
          'Read what asked: a press of the walk (`walk` in its file, up to `[LEFT]`), or the product by itself (a reload).',
        '',
        ...leaves.map((where) => `- ${where}`),
        ...(repro === '' ? [] : ['', '**Repeat it:**', fence(repro.replace(/<table>/g, /^monkey · (\S+)/.exec(leaves[0])?.[1] ?? '<table>')
          .replace(/<seed>/g, /^seed ([A-Za-z0-9_-]+)$/.exec(context)?.[1] ?? '<seed>').replace(/<game>/g, /game (\d+)/.exec(leaves[0])?.[1] ?? '<n>'))]),
      ].join('\n'),
    });
  }
  const tests = report.totals?.tests;
  const short = report.expect !== undefined && tests !== undefined && tests < report.expect;
  const thrown = report.totals?.thrown ?? [];
  const unreadable = report.unreadable ?? [];
  // (Stage 8: a test that left a file and no story tally read measured nothing of what it promised — never a zero.)
  const unread = report.stories?.unread ?? [];
  // (Stage M ④: the tables the monkey was asked to walk and did not, by name; a pass that asked for none walked none.)
  const notWalked = report.tables?.notWalked ?? [];
  const askedNone = report.tables?.asked === 0;
  if (short || tests === 0 || thrown.length > 0 || unreadable.length > 0 || unread.length > 0 || notWalked.length > 0 || askedNone) {
    findings.push({
      key: `${source}|not-whole|${keyContext(context)}`,
      kind: 'broken-run',
      title: `[${source}] the pass is not whole${context === '' ? '' : ` (${context})`}`.slice(0, 240),
      body: [
        '**The pass measured less than it was asked to** — what did not report is not what passed.',
        '',
        ...(tests === 0 ? ['- no test left a file'] : []),
        ...(short ? [`- ${tests} of the ${report.expect} test(s) the pass asked for left a file (a shard that died, a job that never started)`] : []),
        ...(askedNone ? ['- the pass asked for no table (its cut names none of the fixtures)'] : []),
        ...(notWalked.length > 0 ? [`- ${notWalked.length} of the ${report.tables.asked} table(s) the pass asked for were not walked: ` +
          `${notWalked.slice(0, 40).join(', ')}${notWalked.length > 40 ? ` … and ${notWalked.length - 40} more` : ''}`] : []),
        ...(thrown.length > 0 ? [`- the harness threw in ${thrown.length} test(s): ${thrown.slice(0, 12).join(', ')}`] : []),
        ...(unreadable.length > 0 ? [`- ${unreadable.length} file(s) could not be read: ${unreadable.slice(0, 12).join(', ')}`] : []),
        ...(unread.length > 0 ? [`- ${unread.length} test(s) left a file and no story tally read: ${unread.slice(0, 12).join(', ')}`] : []),
      ].join('\n'),
    });
  }
  if ((report.totals?.notCured ?? 0) > 0) {
    findings.push({
      key: `${source}|never-cured`,
      kind: 'never-cured',
      title: `[${source}] a stall that was never cured`,
      body: `**${report.totals.notCured} episode(s) ended with the screen still standing**${context === '' ? '' : ` (${context})`} — read the run's report for the tables.`,
    });
  }
  // A WALK THE HARNESS ITSELF FAILED (a Vue error, a page that died, a stall nobody cured): the report sums cause
  // files, and a failed walk may have left none — it is read from the walk's own folder.
  const walksDir = flag('failed-walks', '');
  if (walksDir !== '' && fs.existsSync(walksDir)) {
    for (const entry of fs.readdirSync(walksDir, {recursive: true, withFileTypes: true})) {
      if (!entry.isFile() || entry.name !== 'error-context.md') {
        continue;
      }
      const dir = String(entry.parentPath ?? entry.path).replace(/\\/g, '/');
      // (ONE walk, however many times it was run: a retry or a repeat of the same table is the same finding.)
      const walk = dir.split('/').pop().replace(/^console-monkey-/, '').replace(/-chromium(-retry\d+)?(-repeat\d+)?$/, '');
      if (findings.some((finding) => finding.key === `${source}|walk|${walk}`)) {
        continue;
      }
      const text = fs.readFileSync(`${dir}/error-context.md`, 'utf8').split('\n').slice(0, 40).join('\n');
      findings.push({
        key: `${source}|walk|${walk}`,
        kind: 'failed',
        title: `[${source}] a walk failed: ${walk}`.slice(0, 240),
        body: [
          `**The harness failed this walk**${context === '' ? '' : ` (${context})`} — its own guards (a stall nobody cured, a Vue error, a page that died), not a class of the report.`,
          '',
          `- walk: \`${walk}\``,
          `- its folder in the artifacts of the run: \`${dir.split('/').slice(-2).join('/')}\` (\`monkey-walk.txt\` — the presses and the tail of the console)`,
          '',
          fence(text),
        ].join('\n'),
      });
    }
  }
  // THE ONE-OWNER LAW, BROKEN, IS A FINDING BY NAME (`monkey-report.ownerLawBroken` — the gate's own judge): one per
  // verdict, with the tables that walked it and the facts the function was asked with. It is no cause class, so the
  // report's `newClasses` never held it — and the gate's red was filed as «nothing named».
  for (const [verdict, count, what] of ownerLawBroken(report)) {
    const rows = (report.owner?.disagreements ?? []).filter((row) => String(row.what).includes(`— ${verdict}`));
    const tables = [...new Set(rows.flatMap((row) => row.tables ?? []))];
    const seed = /^seed ([A-Za-z0-9_-]+)$/.exec(context)?.[1] ?? '';
    const table = tables.find((name) => /^[A-Za-z0-9_-]+$/.test(name)) ?? '';
    const named = table !== '' && seed !== '';
    findings.push({
      key: `${source}|owner-law|${verdict}`,
      kind: 'owner-law',
      ...(named ? {proof: source === 'freeze-gate' ?
        {workflow: 'Freeze gate', inputs: {seeds: seed, only: `^${table}$`}} :
        {workflow: 'Monkey', inputs: {seed, only: `^${table}$`, shards: '1', perturb: flag('perturb', 'none')}}} : {}),
      title: `[${source}] the one-owner law: ${verdict}${table === '' ? '' : ` (${table}${tables.length > 1 ? ` +${tables.length - 1}` : ''})`}`,
      body: [
        `**The one-owner law is not at zero** — named by \`${source}\`${context === '' ? '' : ` (${context})`}.`,
        '',
        `- verdict: \`${verdict}\` ×${count} — ${what}`,
        `- tables: ${tables.slice(0, 12).map((name) => `\`${name}\``).join(' · ') || '?'}${tables.length > 12 ? ` · +${tables.length - 12}` : ''}`,
        ...rows.slice(0, 8).flatMap((row) => [`- ${row.walks} walk(s) · ${row.what}`, ...(row.facts ? [`  - facts: ${row.facts}`] : [])]),
        '',
        'The function (`src/client/console/servingOwner.ts`) says who serves the question; the pad\'s ladder, the bar and the surfaces are derived from it. Decide which side is wrong — the function\'s facts, or the copy that parted — never a baseline row.',
        ...(repro === '' || !named ? [] : ['', '**Repeat it:**', fence(repro.replace(/<table>/g, table).replace(/<seed>/g, seed))]),
      ].join('\n'),
    });
  }
  // THE BEAT LAW, BROKEN, IS A FINDING BY NAME TOO (`monkey-report.beatLawBroken`): one per beat — the frame and the
  // beat that stood with nothing in flight under it, how long, and the tables that walked it.
  for (const [beat, count, max, tables] of beatLawBroken(report)) {
    const seed = /^seed ([A-Za-z0-9_-]+)$/.exec(context)?.[1] ?? '';
    const table = tables.find((name) => /^[A-Za-z0-9_-]+$/.test(name)) ?? '';
    const named = table !== '' && seed !== '';
    findings.push({
      key: `${source}|beat-law|${beat}`,
      kind: 'beat-law',
      ...(named ? {proof: source === 'freeze-gate' ?
        {workflow: 'Freeze gate', inputs: {seeds: seed, only: `^${table}$`}} :
        {workflow: 'Monkey', inputs: {seed, only: `^${table}$`, shards: '1', perturb: flag('perturb', 'none')}}} : {}),
      title: `[${source}] the beat law: «${beat}» stood quiet ${max} ms${table === '' ? '' : ` (${table}${tables.length > 1 ? ` +${tables.length - 1}` : ''})`}`,
      body: [
        `**The beat law is not at zero** — named by \`${source}\`${context === '' ? '' : ` (${context})`}.`,
        '',
        `- beat: \`${beat}\` — ${count} span(s), the longest ${max} ms with NOTHING IN FLIGHT under the frame (the bar is ${BEAT_LAW_QUIET_MS} ms)`,
        `- tables: ${tables.map((name) => `\`${name}\``).join(' · ') || '?'}`,
        '',
        'A frame in a transient beat with nothing in flight is a stall, or a pause somebody wrote and nobody declared (a net\'s timer, a controller\'s own clock). ' +
          'Write the pause as a `span(ms, flow)` of the kernel or a ceiling wait of the wait graph — every door by level reads «nothing in flight» as «nobody is working». ' +
          'The spans of the walk: the report\'s «THE BEAT LAW» section, and `owner.spans` of the walk\'s own file (`beat|<kind>:<beat> · QUIET{what stood}`).',
        ...(repro === '' || !named ? [] : ['', '**Repeat it:**', fence(repro.replace(/<table>/g, table).replace(/<seed>/g, seed))]),
      ].join('\n'),
    });
  }
  // RED, AND NOTHING NAMED: a shard that died, a replay of a closed class that failed — a red night with nothing
  // filed would read as a quiet one.
  if (rest.includes('--gate-red') && findings.length === 0) {
    findings.push({
      key: `${source}|broken-run|${keyContext(context)}`,
      kind: 'broken-run',
      title: `[${source}] red with nothing named${context === '' ? '' : ` (${context})`}`,
      body: '**The run was red and its report names no new class and no uncured stall** — a shard that died, a replay of a closed class that failed, or a walk that failed with no trace. Read the log of the run.',
    });
  }
  emit({source, context, run: runInfo(), findings});
}

// ── from the engine fuzz's JSON report (`tests/fuzz/engineFuzz.spec.ts` — TM_FUZZ_OUT) ───────────────────────────
/**
 * THE ENGINE FUZZ (FREEZE ZERO, stage 5): random legal games on the real engine, each answer judged by the server's
 * invariants — and, with the reload check on, every save loaded and held against the live table. A class the
 * baseline does not hold is a finding BY ITS SEED: the game replays whole on a laptop
 * (`TM_FUZZ_SPACE=<version> TM_FUZZ_REPLAY=<seed> npm run fuzz:engine`), and its proof is that very seed of that very version
 * played again.
 */
function fromFuzz() {
  const source = flag('source', 'engine-fuzz');
  const context = flag('context', '');
  if (positional[0] === undefined || !fs.existsSync(positional[0]) || fs.statSync(positional[0]).size === 0) {
    // (Its context names the day's own seed: in the key, one broken run would be a new issue every night.)
    emit({source, context, run: runInfo(), findings: [{
      key: `${source}|broken-run|`, kind: 'broken-run', title: `[${source}] the run produced no verdict`,
      body: `**The fuzz left no report**${context === '' ? '' : ` (${context})`} — it ended before its first game was judged. Read the log of the run; this is the failure of the run itself, not a finding of the engine.`,
    }]});
    return;
  }
  const report = JSON.parse(fs.readFileSync(positional[0], 'utf8'));
  const baselineFile = flag('baseline', '');
  const known = baselineFile !== '' && fs.existsSync(baselineFile) ? (JSON.parse(fs.readFileSync(baselineFile, 'utf8')).classes ?? {}) : {};
  // (A seed names a table in ONE version of the fuzz's config space — `FuzzSpace`; a report from before the versions is
  // of the first. Replayed in another version it is another game.)
  const space = String(report.space ?? 1);
  const findings = [];
  for (const entry of report.classes ?? []) {
    if (known[entry.key] !== undefined) {
      continue;
    }
    const seed = String(entry.firstSeed ?? '');
    // (The reload's classes, and the pages' reads — which are read off the copies it loads.)
    // (…and the batch twin's — `B-parted`: the twin plays beside the reload check only, so a B class replayed or proved
    // without it is a game that names nothing, #374.)
    const reload = /^[RPB]/.test(String(entry.invariant ?? ''));
    const shrunk = entry.shrunk;
    // (A class a campaign named is replayed by its campaign; its proof is the same: a run of one game with the reload
    // check on plays that seed's campaign beside its game.)
    const replay = entry.campaign === true ? `TM_FUZZ_CAMPAIGN=${seed} npm run fuzz:engine` :
      `${reload ? 'TM_FUZZ_RELOAD=1 ' : ''}TM_FUZZ_SPACE=${space} TM_FUZZ_REPLAY=${seed} npm run fuzz:engine`;
    findings.push({
      key: `${source}|class|${entry.key}`,
      kind: 'new-class',
      ...(/^[0-9]+$/.test(seed) ? {proof: {workflow: 'Engine fuzz', inputs: {seed, space, games: '1', minutes: '0', reload: reload || entry.campaign === true ? '1' : '0'}}} : {}),
      title: `[${source}] new class: ${entry.key}`.slice(0, 240),
      body: [
        `**A class of the engine fuzz no baseline holds**${context === '' ? '' : ` (${context})`} — \`tests/fuzz/engineFuzzBaseline.json\`.`,
        '',
        `- class: \`${entry.key}\` (invariant \`${entry.invariant ?? '?'}\`)`,
        `- what: ${String(entry.first?.what ?? '?').slice(0, 600)}`,
        `- first: seed \`${seed}\`, answer ${entry.first?.step ?? '?'} · ${entry.count ?? '?'}× in ${entry.games ?? '?'} game(s) of ${report.games ?? '?'}`,
        ...(entry.first?.error === undefined ? [] : ['', fence(String(entry.first.error).slice(0, 800))]),
        '',
        '**Repeat it** (the whole game, deterministic by its seed — prints the violation with the answers before it):',
        fence(replay),
        ...(shrunk === undefined ? [] : [
          '',
          `**Its smallest game** (\`tests/fuzz/shrink.ts\`): ${shrunk.answers} answer(s), from ${shrunk.from} · ${shrunk.humans} human seat(s) · ` +
            `the rules it needs: ${Object.entries(shrunk.rules ?? {}).map(([rule, value]) => `\`${rule}\`: ${typeof value === 'object' ? JSON.stringify(value) : value}`).join(', ')}`,
          fence((shrunk.trace ?? []).slice(0, 40).join('\n').slice(0, 6000)),
          'Played again from the run\'s report (the `engine-fuzz-…` artifact of this run):',
          fence('TM_FUZZ_CASE=<the report>.json npm run fuzz:engine'),
        ]),
        '',
        'A class is CLOSED in the engine (with a spec of the defect itself and the seed added to `engineFuzz.spec`), or it is a law the judge does not know yet — written as the law. A baseline row is the last resort, with its reason.',
      ].join('\n'),
    });
  }
  // THE NIGHT'S GATE (scripts/ci/fuzz-gate.mjs): what the night was short of — a shard, its volume, a check that judged
  // nothing, a card nobody played. Its classes are the findings above, each by its own seed. No proof: a narrowed run
  // is held to none of it, so only a whole night answers.
  for (const {kind, what} of report.gate?.reasons ?? []) {
    if (kind === 'classes') {
      continue;
    }
    findings.push({
      key: `${source}|gate|${kind}`,
      kind: 'fuzz-gate',
      title: `[${source}] the night was short of what it is held to: ${kind}`,
      body: [
        `**The engine fuzz's night was short of something it is held to**${context === '' ? '' : ` (${context})`} — \`scripts/ci/fuzz-gate.mjs\`, reason \`${kind}\` (its header says what each is).`,
        '',
        `- ${String(what).slice(0, 3000)}`,
      ].join('\n'),
    });
  }
  emit({source, context, run: runInfo(), findings});
}

/*
 * THE SCREEN CENSUS (tests/e2e/screenCensus.ts — the layout audit on every screen a pass stands on). Not a verdict: a
 * census pass is judged by nothing; what it SAW is filed — a class of `census.screens[].findings` the baseline
 * (`tests/e2e/censusScreensBaseline.json`: `classes[cls]` = `{issue}` or `{accepted}`) does not hold is a NEW class, filed
 * to its owner at once (`owner: 'ui'` → the label `taken:ui`, the one-owner law). A WORD ENDED BY AN
 * ELLIPSIS is a class like any other — where the screen STOOD STILL (a line in the middle of its own transition is no
 * reading). It was an honest cut and a worklist nobody read, until 49 such classes were read on 4K (#400): «⚡ В… Т…» in
 * the hand, «Климатические …» with the whole board free beside it. What a player wrote, and a line whose whole text
 * stands beside it, are rows of the baseline with that reason; an ellipsis seen only in motion is said on the log. A pass whose census saw nothing (no
 * file, no screen read) is a broken run — «the census was blind» is said, never a quiet night. A class whose ticket is
 * CLOSED (`--issue-states`) and that stands on a screen again is a REGRESSION — the baseline keeps a cured ticket's row.
 *
 * ONLY THE 4K MODE IS FILED (the owner, 2026-12-10: «до продакшена — только 4k; остальные в тихом сапорте, issues на CI
 * на них не заводим»). A class is filed when a screen of the TV profile showed it (`screen.profile === 'tv'` — the 4K
 * layout on any viewport; a 3840×2160 screen of a census older than the profile is one); a class seen only on the other
 * frames is QUIET SUPPORT — counted on the log, never filed. `--all-frames` files every frame again (after production).
 */
const CENSUS_ELLIPSIS = /^text\/ellipsis\//;
const CENSUS_OWNER = 'ui';

/** A screen of the 4K mode: the tv profile on any viewport (a census before the profile was said: a 3840×2160 page). */
function censusScreenIsTv(screen) {
  return screen.profile === 'tv' || (screen.profile === undefined && String(screen.key ?? '').startsWith('3840×2160 '));
}

function fromCensus() {
  const source = flag('source', 'census');
  const context = flag('context', '');
  const dir = positional[0];
  const files = dir !== undefined && fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith('.json')).sort() : [];
  const records = files.map((name) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
    } catch {
      return undefined;
    }
  }).filter((record) => record !== undefined && Array.isArray(record.screens));
  const screens = records.reduce((n, record) => n + record.screens.length, 0);
  if (screens === 0) {
    emit({source, context, run: runInfo(), findings: [{
      key: `${source}|broken-run|`, kind: 'broken-run', owner: CENSUS_OWNER, title: `[${source}] the screen census saw nothing`,
      body: `**The census pass read no screen**${context === '' ? '' : ` (${context})`} — ${files.length} census file(s), ${records.length} with a screen census. ` +
        'Its witness did not arm, or the pass played no game: read the run\'s log and its `census` files (`armed`, `errors`). This is the failure of the run itself, not a finding of the product.',
    }]});
    return;
  }
  const baselineFile = flag('baseline', '');
  const known = baselineFile !== '' && fs.existsSync(baselineFile) ? (JSON.parse(fs.readFileSync(baselineFile, 'utf8')).classes ?? {}) : {};
  /** cls → what the pass saw of it. */
  const seen = new Map();
  for (const record of records) {
    const game = /\b(\d{4,})\b/.exec(String(record.title ?? ''))?.[1];
    for (const screen of record.screens) {
      for (const found of screen.findings ?? []) {
        const at = seen.get(found.cls) ?? {count: 0, screens: new Set(), tests: new Set(), games: new Set(), worst: found, tv: false, rest: false};
        at.count++;
        at.tv = at.tv || (censusScreenIsTv(screen) && !(CENSUS_ELLIPSIS.test(found.cls) && screen.moving === true));
        at.rest = at.rest || screen.moving !== true;
        at.screens.add(String(screen.key));
        at.tests.add(`${record.file ?? '?'} · ${record.title ?? '?'}`);
        if (game !== undefined) {
          at.games.add(game);
        }
        if ((found.px ?? 0) > (at.worst.px ?? 0)) {
          at.worst = found;
        }
        seen.set(found.cls, at);
      }
    }
  }
  const worklist = [...seen.keys()].filter((cls) => CENSUS_ELLIPSIS.test(cls) && !seen.get(cls).rest).sort();
  console.error(`[census] ${records.length} test(s) · ${screens} screen read(s) · ${seen.size} class(es) · ${worklist.length} an ellipsis only in motion (never filed)`);
  for (const cls of worklist) {
    console.error(`  in motion ${String(seen.get(cls).count).padStart(4)} × ${cls}`);
  }
  // A CLOSED TICKET'S CLASS IS STILL WATCHED: a class held by `{issue: N}` stays in the baseline after its cure — the
  // ticket closes, the row stays — and the class seen again while #N is CLOSED is a REGRESSION, filed to the same owner.
  // (`--issue-states <file>`: `[{number, state}]` as `gh issue list --state all --json number,state` prints it; without
  // it every held class is simply known.)
  const statesFile = flag('issue-states', '');
  const stateOf = new Map(statesFile !== '' && fs.existsSync(statesFile) ?
    JSON.parse(fs.readFileSync(statesFile, 'utf8')).map((issue) => [Number(issue.number), String(issue.state).toUpperCase()]) : []);
  const findings = [];
  // (`--all-frames` stands LAST: a bare flag before the census dir would take the dir for its value.)
  const allFrames = rest.includes('--all-frames');
  const quiet = [];
  for (const [cls, at] of [...seen.entries()].sort((a, b) => b[1].count - a[1].count)) {
    const held = known[cls];
    const curedTicket = held?.issue !== undefined && stateOf.get(Number(held.issue)) === 'CLOSED' ? Number(held.issue) : undefined;
    if ((CENSUS_ELLIPSIS.test(cls) && !at.rest) || (held !== undefined && curedTicket === undefined)) {
      continue;
    }
    if (!allFrames && !at.tv) {
      quiet.push(cls);
      continue;
    }
    const game = [...at.games][0];
    findings.push({
      key: `${source}|class|${cls}`,
      kind: curedTicket === undefined ? 'new-class' : 'regression',
      owner: CENSUS_OWNER,
      title: (curedTicket === undefined ? `[${source}] new class: ${cls}` : `[${source}] seen again after #${curedTicket} closed: ${cls}`).slice(0, 240),
      body: [
        curedTicket === undefined ?
          `**A class of the screen census no baseline holds**${context === '' ? '' : ` (${context})`} — \`tests/e2e/censusScreensBaseline.json\`.` :
          `**A class the census had seen CURED is seen again**${context === '' ? '' : ` (${context})`}: its ticket #${curedTicket} is closed, and the class stands on a screen again.`,
        '',
        `- class: \`${cls}\` — ${at.count}× on ${at.screens.size} screen(s), in ${at.tests.size} test(s)`,
        `- the worst: ${String(at.worst.detail ?? '?').slice(0, 600)}`,
        '- screens (what stood on them — `<viewport> | <surfaces> | <scene> | <crumb>`):',
        ...[...at.screens].slice(0, 6).map((key) => `  - \`${key.slice(0, 200).replace(/`/g, "'")}\``),
        '- tests:',
        ...[...at.tests].slice(0, 4).map((test) => `  - ${test.slice(0, 200)}`),
        ...(game === undefined ? [] : ['', '**Walk it again** (the same table by its game, under the census):',
          fence(`gh workflow run "Screen census" -R ${process.env.GITHUB_REPOSITORY ?? '<repo>'} -f from=${game} -f games=1 -f tour=no`)]),
        '',
        'A class is CLOSED in the layout (the screen stops cutting), or the baseline names it: `{"issue": <this issue>}` while it is open, `{"accepted": "<why it is the design>"}` when it is.',
      ].join('\n'),
    });
  }
  if (quiet.length > 0) {
    console.error(`[census] quiet support (not the 4K mode — never filed): ${quiet.length} class(es)`);
    for (const cls of quiet) {
      console.error(`  quiet ${String(seen.get(cls).count).padStart(4)} × ${cls}`);
    }
  }
  emit({source, context, run: runInfo(), findings});
}

/**
 * A test's title as a `--grep` that matches it literally. The e2e workflow puts the value inside a double-quoted
 * shell word, so what a shell reads there (a quote, a backtick, a dollar, a backslash) becomes «any character» —
 * the pattern can only match MORE, never run anything.
 */
function grepFor(title) {
  return [...String(title)].map((ch) => {
    if (ch === '"' || ch === '`' || ch === '$' || ch === '\\' || ch === '\n' || ch === '\r') {
      return '.';
    }
    return /[.*+?^{}()|[\]]/.test(ch) ? `\\${ch}` : ch;
  }).join('');
}

// ── from Playwright's merged JSON report ────────────────────────────────────────────────────────────────────────────
function fromPlaywright() {
  const source = flag('source', 'e2e');
  const context = flag('context', '');
  if (!fs.existsSync(positional[0]) || fs.statSync(positional[0]).size === 0) {
    emit({source, context, run: runInfo(), findings: [{
      key: `${source}|broken-run|${context}`, kind: 'broken-run', title: `[${source}] the run produced no verdict${context === '' ? '' : ` (${context})`}`,
      body: '**The suite left no merged report** — the build or every shard ended before a test could be judged. Read the log of the run; this is the failure of the run itself, not a finding of the game.',
    }]});
    return;
  }
  const report = JSON.parse(fs.readFileSync(positional[0], 'utf8'));
  const strip = (s) => String(s ?? '').replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '');
  const rel = (file) => {
    const p = String(file ?? '').replace(/\\/g, '/').replace(/^.*?(tests\/e2e\/)/, '$1');
    return p === '' || p.startsWith('tests/') ? p : `tests/e2e/${p}`;
  };
  const findings = [];
  /** Per test (its finding key): how many of its repeats passed, how many were red (a hunt runs each one N times). */
  const repeats = new Map();
  const walk = (suite, file, path) => {
    const ownFile = suite.file ?? file;
    const ownPath = suite.title && suite.title !== ownFile && !/\.spec\.ts$/.test(suite.title) ? [...path, suite.title] : path;
    for (const child of suite.suites ?? []) {
      walk(child, ownFile, ownPath);
    }
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const where = rel(spec.file ?? ownFile);
        const name = [...ownPath, spec.title].join(' › ');
        // THE HUNT (`repeat_each` > 1, no retry): every repeat is a spec of its own, under ONE key — a test is filed ONCE,
        // and it is a FLAKE when any repeat of it passed (tests.md law 10).
        const testKey = `${source}|test|${where}|${name}|${test.projectName ?? ''}`;
        const tally = repeats.get(testKey) ?? {passed: 0, red: 0};
        repeats.set(testKey, tally);
        if (test.status !== 'unexpected' && test.status !== 'flaky') {
          if (test.status === 'expected') {
            tally.passed++;
          }
          continue;
        }
        tally.red++;
        if (findings.some((f) => f.key === testKey)) {
          continue;
        }
        const kind = test.status === 'flaky' ? 'flaky' : 'failed';
        const failedAttempt = (test.results ?? []).find((r) => r.status !== 'passed' && r.status !== 'skipped');
        const error = strip(failedAttempt?.error?.message ?? failedAttempt?.errors?.[0]?.message ?? '').split('\n').slice(0, 30).join('\n');
        findings.push({
          // (One key for a test whether it failed or flaked: a flake that hardens into a failure is the same story.)
          key: testKey,
          kind,
          // ONE shard: a grep that matches nothing is then red («No tests found»), so a green proof is a test that RAN.
          // A FLAKE is proven by RATE (tests.md law 10 — THE HUNT): one green run proves nothing of a 1–3 % flake, twenty
          // with no retry do.
          proof: {workflow: 'Playwright E2E', inputs: {grep: grepFor(spec.title), shards: '1', burnin_depth: '0',
            ...(kind === 'flaky' ? {repeat_each: '20', retries: '0'} : {})}},
          title: `[${source}] ${kind}: ${where.replace(/^tests\/e2e\//, '')} › ${spec.title}`.slice(0, 240),
          body: [
            `**An e2e test ${kind === 'flaky' ? 'FLAKED (red, then green on a retry)' : 'FAILED on every attempt'}**${context === '' ? '' : ` (${context})`}.`,
            '',
            `- spec: \`${where}:${spec.line ?? '?'}\` · project \`${test.projectName ?? '?'}\``,
            `- test: ${name}`,
            `- attempts: ${(test.results ?? []).map((r) => r.status).join(' → ')}`,
            ...(error === '' ? [] : ['', fence(error)]),
            '',
            '**Repeat it:**',
            fence(`npm run e2e:remote -- <task> ${where}   # or on CI: gh workflow run "Playwright E2E" -f grep="${spec.title.replace(/"/g, '\\"').slice(0, 80)}"`),
          ].join('\n'),
        });
      }
    }
  };
  for (const suite of report.suites ?? []) {
    walk(suite, undefined, []);
  }
  // A test red in SOME repeats and green in others is a FLAKE — proven by rate, said with its rate.
  for (const finding of findings) {
    const tally = repeats.get(finding.key) ?? {passed: 0, red: 0};
    if (tally.passed + tally.red > 1) {
      if (finding.kind === 'failed' && tally.passed > 0) {
        finding.kind = 'flaky';
        finding.title = finding.title.replace('] failed: ', '] flaky: ');
        finding.body = finding.body.replace('FAILED on every attempt', 'FLAKED (red in some repeats, green in others)');
        finding.proof = {...finding.proof, inputs: {...finding.proof.inputs, repeat_each: '20', retries: '0'}};
      }
      finding.body = `**In a hunt: ${tally.red} of ${tally.passed + tally.red} repeats red.**

${finding.body}`;
    }
  }
  emit({source, context, run: runInfo(), findings});
}

/*
 * THE E2E GATE ON RECORDS (scripts/ci/e2e-gate.mjs: its `--out` is the input) — what stood under a green suite. A defect
 * class is ONE finding however many tests named it (a gate that swallowed a press while open is a class too); a guard's
 * finding — an uncaught error of the page above all — is one per test; records that are not whole are one finding of
 * the RUN: until they are, «no defect» says nothing. The proof of a fix is the first test that named it, twenty times
 * with no retry: the gate reads every one of those runs as well.
 */
function fromE2eGate() {
  const source = flag('source', 'e2e');
  const context = flag('context', '');
  const when = context === '' ? '' : ` (${context})`;
  const file = positional[0];
  if (file === undefined || !fs.existsSync(file) || fs.statSync(file).size === 0) {
    emit({source, context, run: runInfo(), findings: [{
      key: `${source}|gate-no-verdict|`, kind: 'broken-run', title: `[${source}] the gate on records gave no verdict${when}`.slice(0, 240),
      body: '**The e2e gate on records ended without a verdict** — its step could not read the shards\' reports or the record files. Read its log: a run nobody judged is not a clean one.',
    }]});
    return;
  }
  const v = JSON.parse(fs.readFileSync(file, 'utf8'));
  const proofOf = (title) => ({workflow: 'Playwright E2E', inputs: {grep: grepFor(title), shards: '1', burnin_depth: '0', repeat_each: '20', retries: '0'}});
  const repeat = (title) => ['', '**Repeat it** (its own run must come out of the gate clean):',
    fence(`gh workflow run "Playwright E2E" -f grep="${grepFor(title).slice(0, 120)}" -f shards=1 -f burnin_depth=0 -f repeat_each=20 -f retries=0`)];
  const findings = [];
  const byClass = new Map();
  for (const d of [...(v.defects ?? []), ...(v.openGates ?? [])]) {
    byClass.set(d.cls, [...(byClass.get(d.cls) ?? []), d]);
  }
  for (const [cls, rows] of byClass) {
    const first = rows[0];
    const tests = [...new Set(rows.map((r) => `${r.spec} › ${r.path} [${r.project}]`))];
    const named = [...new Set(rows.map((r) => `${r.spec} › ${r.title}`))].length;
    findings.push({
      key: `${source}|class|${cls}`,
      kind: 'new-class',
      proof: proofOf(first.title),
      title: `[${source}] a defect under a test that ran: ${cls}`.slice(0, 240),
      body: [
        `**A defect class nobody planted, filed by the pages of a test** — found by \`${source}\`'s gate on records${when}. The test itself may be green: a net that cured it, or a page that went on, leaves it so.`,
        '',
        `- class: \`${cls}\` · ${named} test(s)`,
        ...tests.slice(0, 12).map((t) => `  - ${t}`),
        ...(tests.length > 12 ? [`  - … and ${tests.length - 12} more`] : []),
        ...(first.line === undefined || first.line === '' ? [] : ['', fence(first.line)]),
        ...startHere(cls),
        ...repeat(first.title),
      ].join('\n'),
    });
  }
  for (const g of v.guards ?? []) {
    const key = `${source}|guard|${g.guard}|${g.spec}|${g.path}`;
    if (findings.some((f) => f.key === key)) {
      continue;
    }
    findings.push({
      key,
      kind: 'guard-finding',
      proof: proofOf(g.title),
      title: `[${source}] ${g.guard}: ${g.spec} › ${g.title}`.slice(0, 240),
      body: [
        `**A guard of the harness found something in a test that ran, and nothing explains it**${when} — ` +
          (g.guard === 'page-errors' ? 'an error of the page that NOBODY caught. ' : '') + 'The test itself may be green.',
        '',
        `- guard: \`${g.guard}\` · spec: \`tests/e2e/${g.spec}\` · test: ${g.path} [${g.project}] (${g.status})`,
        '',
        fence(g.line ?? ''),
        ...repeat(g.title),
      ].join('\n'),
    });
  }
  const ofRecords = v.notWhole ?? [];
  if (ofRecords.length > 0) {
    const samples = [...(v.noFile ?? []), ...(v.noId ?? []), ...(v.twice ?? []), ...(v.unreadable ?? [])];
    findings.push({
      key: `${source}|records-not-whole|`,
      kind: 'broken-run',
      title: `[${source}] the run's records are not whole: ${ofRecords[0]}${when}`.slice(0, 240),
      body: [
        `**The gate on records could not say «clean» of this run**${when}: what is missing here was never judged, whatever the tests' colour.`,
        '',
        ...ofRecords.map((r) => `- ${r}`),
        ...(samples.length === 0 ? [] : ['', ...samples.slice(0, 12).map((s) => `  - ${s}`), ...(samples.length > 12 ? [`  - … and ${samples.length - 12} more`] : [])]),
      ].join('\n'),
    });
  }
  emit({source, context, run: runInfo(), findings});
}

// ── the filer ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** More findings than this from ONE run are one story (a broken build, a dead server) — filed as one issue. */
const MASS = 25;

/*
 * WHAT A REAL SESSION REPORTED (docs/claude/ci-findings.md § 1 — `Sentry findings`). The game sends what failed to
 * Sentry (docs/claude/diagnostics.md): one Sentry issue per CAUSE CLASS. Nobody opened Sentry on 2026-11-18 until the
 * owner said «we played a game today and it found one» — so the unresolved issues seen in the window are filed in the
 * SAME queue as what CI finds: one GitHub issue per Sentry issue, touched while it keeps happening, reopened as a
 * regression when it returns after `npm run diag -- resolve`.
 *
 * THE REPOSITORY IS PUBLIC, THE SESSIONS ARE NOT: the finding carries the issue's title (a cause class is structure,
 * never data — and it is scrubbed all the same), its counts, its dates and the link into Sentry (which asks for a
 * login). Never an event, a breadcrumb, a save, a name.
 */
const scrubbed = (text) => String(text ?? '')
  .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, '<ip>')
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<email>')
  .replace(/([?&][\w-]+=)[^&\s)]+/g, '$1<…>')
  .replace(/\/(?:home|Users)\/[^/\s]+/g, '/<home>')
  .replace(/[A-Za-z]:\\Users\\[^\\\s]+/g, '<home>');

/*
 * WHAT IS NOT A DEFECT OF THE GAME among Sentry's issues (the first dry run, 2026-11-18: 25 unresolved issues of a
 * week, 19 of them these): the diagnostics' own PROBES — the connection check of each runtime, the probe's report and
 * its «must NOT arrive» error (`scripts/diag-probe.mjs`, `npm run diag -- selftest`) — and a SESSION's summary (a
 * record of a session, never a class). Their titles are the tool's own fixed words.
 */
const NOT_A_DEFECT = /\(probe\)\s*$|the probe's automatic error|TM_DIAG_PROBE|diag-probe\.mjs|^session — /;
/** A PLAYER's REPORT: its code and its category are structure; the words after them are the player's and stay in Sentry. */
const REPORT_HEAD = /^(Отчёт игрока TM-[A-Z0-9]+ · [\w-]+)/;

function fromSentry() {
  // A FILE PER ENVIRONMENT, asked of Sentry by the caller — `box` and `production`, NEVER `development`: the probe
  // sends SAMPLES of real stalls there (`head=probe`), with titles no rule can tell from a player's (the first real
  // filing, 2026-11-18: five of six issues were the probe's samples). The same issue seen in two environments is one.
  const byId = new Map();
  for (const file of positional) {
    const list = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const issue of Array.isArray(list) ? list : []) {
      byId.set(issue.shortId, issue);
    }
  }
  const issues = [...byId.values()];
  const since = flag('since', '26h');
  const day = (iso) => String(iso ?? '').slice(0, 16).replace('T', ' ');
  const unresolved = issues.filter((issue) => issue.status === 'unresolved');
  const real = unresolved.filter((issue) => !NOT_A_DEFECT.test(String(issue.title ?? '')));
  console.error(`[findings] sentry: ${unresolved.length} unresolved in the window — ${unresolved.length - real.length} of them the tool's own probes or a session's summary (not filed)`);
  const findings = real.map((issue) => {
    const report = REPORT_HEAD.exec(String(issue.title ?? ''));
    const title = report !== null ? `${report[1]} — the player's words stay in Sentry` : scrubbed(issue.title).slice(0, 200);
    const returned = issue.substatus === 'regressed';
    return {
      // (One Sentry issue is one cause class — the diagnostics' own grouping; the short id is its name for good.)
      key: `sentry|issue|${issue.shortId}`,
      kind: 'field',
      title: `[sentry] ${title}`.slice(0, 240),
      body: [
        `**A real session reported it** — Sentry \`${issue.shortId}\`${returned ? ' · **it came back after being resolved**' : ''}.`,
        '',
        fence(title),
        '',
        `- level: \`${issue.level ?? '?'}\` · events: ${issue.count ?? '?'} · sessions' users: ${issue.userCount ?? '?'}`,
        `- first seen: ${day(issue.firstSeen)} UTC · last seen: ${day(issue.lastSeen)} UTC`,
        ...(issue.permalink ? [`- in Sentry (a login is asked): ${issue.permalink}`] : []),
        // WHAT THE EVENT SAID OF ITSELF — its structural tags only (`diag.mjs` STRUCTURAL_TAGS, a white list): the
        // class, the build, the screen. The reader of this issue has no Sentry access; a session's identity has no
        // tag in that list.
        ...(issue.structure !== undefined && Object.keys(issue.structure).length > 0 ? [
          '',
          '**What its latest event said of itself** (structural tags — nothing of a session\'s identity):',
          ...Object.entries(issue.structure).map(([key, value]) => `- \`${key}\`: \`${String(value).replace(/`/g, "'").slice(0, 160)}\``),
        ] : []),
        ...startHere(issue.structure?.cause),
        '',
        '**Read it** (a machine with Sentry access — the laptop; the triage sandbox has none):',
        fence(`npm run diag -- issue ${issue.shortId}        # the newest case, laid out in reading order\nnpm run diag -- resolve ${issue.shortId}      # AFTER the fix is committed: closes the class in that release`),
        '',
        'The title of a stall is its cause class — `[family] shape (structural words)`: the row in `src/common/diagnostics/shapes.ts` names the print site, and `docs/claude/console/freeze-zero/PLAN.md` § 4 says whether the class is already known.',
      ].join('\n'),
    };
  });
  emit({source: 'sentry', context: `the last ${since}`, run: runInfo(), findings});
}

/**
 * WHAT A PASS IS, WITHOUT THE NUMBERS OF ONE RUN — the part of a context that may stand in a key. One issue per key, for
 * good: the seed of the day and the games' range are new every night, and a key with them opened one more issue each
 * night for the same trouble. (The title and the «seen» line still say the whole context.)
 */
function keyContext(context) {
  return String(context).split(' · ').filter((part) => part.trim() !== '' && !/^(seed|games)\s/.test(part)).join(' · ');
}

function asOneStory(doc) {
  if (doc.findings.length <= MASS) {
    return doc;
  }
  const kinds = {};
  for (const finding of doc.findings) {
    kinds[finding.kind] = (kinds[finding.kind] ?? 0) + 1;
  }
  return {...doc, findings: [{
    key: `${doc.source}|flood|${keyContext(doc.context)}`,
    kind: 'broken-run',
    title: `[${doc.source}] ${doc.findings.length} findings in one run${doc.context === '' ? '' : ` (${doc.context})`}`,
    body: [
      `**One run named ${doc.findings.length} findings** (${Object.entries(kinds).map(([kind, n]) => `${n} ${kind}`).join(' · ')}) — more than ${MASS} at once is one cause (a build, the server, a shared driver), so they are filed as ONE issue. Find what they share before reading any of them alone.`,
      '',
      ...doc.findings.slice(0, 60).map((finding) => `- ${finding.title}`),
      ...(doc.findings.length > 60 ? [`- … and ${doc.findings.length - 60} more (the report of the run has them all)`] : []),
    ].join('\n'),
  }]};
}

const MARK = (key) => `<!-- ci-finding:${Buffer.from(key).toString('base64')} -->`;
const PROOF = (proof) => (proof === undefined ? '' : `\n<!-- ci-proof:${Buffer.from(JSON.stringify(proof)).toString('base64')} -->`);
const SEEN = /<!-- seen:(\d+) -->[\s\S]*?<!-- \/seen -->/;

function gh(args, input) {
  return execFileSync('gh', args, {encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024});
}

function seenBlock(count, doc) {
  const when = new Date().toISOString().slice(0, 16).replace('T', ' ');
  return `<!-- seen:${count} -->\n**Seen ${count} time(s)** — last: ${when} UTC${doc.context === '' ? '' : ` · ${doc.context}`}` +
    `${doc.run.url === '' ? '' : ` · [run ${doc.run.id}](${doc.run.url})`}${doc.run.sha === '' ? '' : ` · \`${doc.run.sha.slice(0, 10)}\``}\n<!-- /seen -->`;
}

/**
 * ONLY `main` AND A PIN FILE. A proof runs on a branch on purpose, and its control is RED on purpose; the repository is
 * public, so each would have opened an issue. The search pass runs on a pin (`fz/pin-…`), and its finds are filed. The
 * whole ref is compared. No ref at all = a hand on this machine, not a run of GitHub.
 */
const FILES_FROM = /^refs\/heads\/(main|fz\/pin-[A-Za-z0-9._-]+)$/;

function file() {
  const dry = rest.includes('--dry');
  const files = rest.filter((arg) => !arg.startsWith('--'));
  const docs = files.filter((f) => fs.existsSync(f)).map((f) => asOneStory(JSON.parse(fs.readFileSync(f, 'utf8'))));
  // A NIGHT THAT LEFT NO FINDINGS FILE NAMED NOTHING — its plan failed, or its gate never spoke; filed as nothing, a red
  // night read as a quiet one. (The same key as the run's own `broken`, so it is one issue however it broke.)
  const silent = flag('none-is-broken', undefined);
  if (docs.length === 0 && silent !== undefined) {
    docs.push({source: silent, context: '', run: runInfo(), findings: [{
      key: `${silent}|broken-run|`, kind: 'broken-run', title: `[${silent}] the run produced no verdict`,
      body: '**No job of the run left a findings file** — its plan failed, or what judges it never spoke. Read the log of the run; this is the failure of the run itself, not a finding of the game.',
    }]});
  }
  const total = docs.reduce((n, doc) => n + doc.findings.length, 0);
  console.log(`[findings] ${docs.length} file(s), ${total} finding(s)`);
  const ref = process.env.GITHUB_REF ?? '';
  if (ref !== '' && !FILES_FROM.test(ref)) {
    console.log(`[findings] NOT FILED: ${ref} is neither main nor a pin (fz/pin-…). What it would have filed:`);
    docs.flatMap((doc) => doc.findings).forEach((finding) => console.log(`  ${finding.title}   [${finding.key}]`));
    return;
  }
  const repo = process.env.GITHUB_REPOSITORY ?? flag('repo', '');
  if (repo === '' && !dry) {
    console.error('[findings] GITHUB_REPOSITORY (or --repo) is not set');
    process.exit(2);
  }
  if (total === 0) {
    return;
  }
  // Every issue this mechanism ever opened — open and closed — matched by the marker in its body.
  const known = dry ? [] : JSON.parse(gh(['issue', 'list', '--repo', repo, '--label', 'ci-finding', '--state', 'all', '--limit', '1000', '--json', 'number,state,body,labels']));
  const labels = new Set();
  const ensureLabel = (name, color, description) => {
    if (labels.has(name) || dry) {
      return;
    }
    labels.add(name);
    try {
      gh(['label', 'create', name, '--repo', repo, '--color', color, '--description', description, '--force']);
    } catch (err) {
      console.error(`[findings] label ${name}: ${String(err.message).split('\n')[0]}`);
    }
  };
  ensureLabel('ci-finding', '5319e7', 'Filed by a CI run (scripts/ci/findings.mjs) — the triage queue');
  ensureLabel('triage:needed', 'd93f0b', 'No verdict yet — the morning triage agent takes it');
  ensureLabel('regression', 'b60205', 'Closed once, and seen again');
  let opened = 0;
  let touched = 0;
  let reopened = 0;
  for (const doc of docs) {
    ensureLabel(`src:${doc.source}`, '0e8a16', `Found by the ${doc.source} workflow`);
    for (const finding of doc.findings) {
      ensureLabel(`kind:${finding.kind}`, '1d76db', `A finding of kind «${finding.kind}»`);
      const mark = MARK(finding.key);
      const issue = known.find((candidate) => (candidate.body ?? '').includes(mark));
      // ONE OWNER (the one-owner law): a finding whose owner is known when it is filed (the screen census's — the UI's)
      // carries that owner's label INSTEAD of the triage queue's; every other finding waits for its triage.
      const owner = finding.owner === undefined ? 'triage:needed' : `taken:${finding.owner}`;
      if (finding.owner !== undefined) {
        ensureLabel(owner, 'c5def5', `Taken by the ${finding.owner} session`);
      }
      if (issue === undefined) {
        const body = `${finding.body}\n\n${seenBlock(1, doc)}\n\n${mark}${PROOF(finding.proof)}`;
        if (dry) {
          console.log(`  OPEN  ${finding.title}   [${finding.key}]${finding.owner === undefined ? '' : `   → ${owner}`}`);
        } else {
          const url = gh(['issue', 'create', '--repo', repo, '--title', finding.title, '--body-file', '-',
            '--label', 'ci-finding', '--label', `src:${doc.source}`, '--label', `kind:${finding.kind}`, '--label', owner], body).trim();
          known.push({number: Number(url.split('/').pop()), state: 'OPEN', body, labels: []});
          console.log(`  opened ${url} — ${finding.title}`);
        }
        opened++;
        continue;
      }
      // THE SAME RUN, FILED TWICE (a re-run of the filing job, the sweep coming by again) is seen ONCE.
      if (doc.run.id !== '' && issue.state !== 'CLOSED' && (issue.body ?? '').includes(`/actions/runs/${doc.run.id})`)) {
        console.log(`  already counted for run ${doc.run.id}: #${issue.number}`);
        continue;
      }
      const count = Number(SEEN.exec(issue.body ?? '')?.[1] ?? 1) + 1;
      const counted = SEEN.test(issue.body ?? '') ? issue.body.replace(SEEN, seenBlock(count, doc)) : `${issue.body ?? ''}\n\n${seenBlock(count, doc)}`;
      // (An issue filed before proofs existed gains its proof the next time it is seen.)
      const body = counted.includes('<!-- ci-proof:') ? counted : `${counted}${PROOF(finding.proof)}`;
      if (dry) {
        console.log(`  ${issue.state === 'CLOSED' ? 'REOPEN' : 'TOUCH '} #${issue.number} ${finding.title}`);
        continue;
      }
      gh(['issue', 'edit', String(issue.number), '--repo', repo, '--body-file', '-', '--add-label', `kind:${finding.kind}`], body);
      issue.body = body;
      if (issue.state === 'CLOSED') {
        // CLOSED AND SEEN AGAIN — a regression: back in the queue, said once.
        gh(['issue', 'reopen', String(issue.number), '--repo', repo, '--comment',
          `Seen again after it was closed${doc.run.url === '' ? '' : ` — [run ${doc.run.id}](${doc.run.url})`}${doc.context === '' ? '' : ` (${doc.context})`}.`]);
        // (Back to the agent: its old verdict and the hand-over to a session are both withdrawn — unless a session OWNS it
        // (`taken:*`): the one-owner law keeps that owner, and the regression is its own, never a second label.)
        const names = (issue.labels ?? []).map((label) => label.name);
        const taken = names.find((name) => name.startsWith('taken:'));
        const verdicts = names.filter((name) => (name.startsWith('triage:') && name !== 'triage:needed') || name === 'for:session');
        gh(['issue', 'edit', String(issue.number), '--repo', repo, '--add-label', taken ?? 'triage:needed', '--add-label', 'regression',
          ...verdicts.flatMap((name) => ['--remove-label', name])]);
        issue.state = 'OPEN';
        reopened++;
        console.log(`  reopened #${issue.number} — ${finding.title}`);
      } else {
        touched++;
      }
    }
  }
  console.log(`[findings] opened ${opened} · seen again ${touched} · reopened ${reopened}`);
}

/*
 * SENTRY ⇄ THE QUEUE — CLOSING GOES BOTH WAYS (docs/claude/ci-findings.md § 1b). An issue of this queue whose Sentry
 * issue is no longer held open there — resolved by a session's `diag resolve`, resolved by the collector itself
 * because nobody has reported it for the project's auto-resolve age, archived, gone — is closed here too
 * (`sentry-settled`); and one closed HERE is closed there by the `Sentry housekeeping` workflow, which asks
 * `sentry-id-of` whose it is. If it happens again the collector reopens it and `from-sentry` reopens the issue.
 *
 * ONLY WHAT THE FILER WROTE IS TRUSTED: the repository is public — anybody may open an issue with any marker in its
 * body. A Sentry short id is read from an issue only when the Actions bot opened it AND it carries `src:sentry` (a
 * label is a maintainer's to set), and only in a short id's own shape: it becomes an argument of a command.
 */
const SENTRY_KEY = /^sentry\|issue\|([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)$/;
const MARKED = /<!-- ci-finding:([A-Za-z0-9+/=]+) -->/;
const THE_FILER = new Set(['app/github-actions', 'github-actions[bot]', 'github-actions']);

function sentryIdOf(issue) {
  const labels = (issue.labels ?? []).map((label) => (typeof label === 'string' ? label : label.name));
  if (!THE_FILER.has(issue.author?.login ?? '') || !labels.includes('src:sentry')) {
    return undefined;
  }
  const mark = MARKED.exec(issue.body ?? '');
  const key = mark === null ? '' : Buffer.from(mark[1], 'base64').toString('utf8');
  return SENTRY_KEY.exec(key)?.[1];
}

/** The queue's Sentry issues (`--issues <file>`: the list as `gh` prints it — a spec's, a dry run's). */
function sentryIssues(extra) {
  const given = flag('issues', undefined);
  if (given !== undefined) {
    return JSON.parse(fs.readFileSync(given, 'utf8'));
  }
  const repo = process.env.GITHUB_REPOSITORY ?? flag('repo', '');
  return JSON.parse(gh(['issue', 'list', '--repo', repo, '--label', 'src:sentry', '--limit', '500', '--json', 'number,state,body,labels,author', ...extra]));
}

/** What the queue does with an issue whose Sentry issue reads `row` (`diag status --json`) — `undefined` = it stays open. */
function settledVerdict(row) {
  const back = 'If a session meets it again, Sentry reopens it there and the nightly filing reopens this issue as a regression.';
  if (row.status === 'resolved' && row.auto === true) {
    return {reason: 'not planned', how: 'unseen — resolved by the collector',
      comment: `**No session has reported it for the project's auto-resolve age — Sentry closed it by itself** (\`npm run diag -- autoresolve\`). Nothing here proves a fix; nothing has met it either. ${back}`};
  }
  if (row.status === 'resolved') {
    // (A release is printed only in a release's own shape — the scrub reads `name@1.2.3` as an e-mail, and anything
    // else in that field is not for a public page.)
    const release = typeof row.inRelease === 'string' && /^[\w.-]+@\d+\.\d+\.\d+$/.test(row.inRelease) ? row.inRelease : undefined;
    const where = release !== undefined ? ` in \`${release}\`` : (row.inNextRelease === true ? ' in the next release' : '');
    return {reason: 'completed', how: `resolved${where}`,
      comment: `**Resolved in Sentry${where}** (\`npm run diag -- resolve\` — the half of a fix that is said to the collector). An event of it from that version or a later one reopens it there. ${back}`};
  }
  if (row.status === 'ignored') {
    return {reason: 'not planned', how: 'archived',
      comment: `**Archived in Sentry** (\`npm run diag -- archive\` / \`tidy\`: judged not a defect of the game, or the diagnostics' own). ${row.substatus === 'archived_forever' ? 'It is archived for good: it will not come back to this queue.' : back}`};
  }
  if (row.status === 'missing') {
    return {reason: 'not planned', how: 'gone', comment: '**The Sentry issue no longer exists** (deleted, or merged into another one — which has its own issue here if it is still open).'};
  }
  return undefined;
}

function sentrySettled() {
  const dry = rest.includes('--dry');
  const statuses = new Map(JSON.parse(fs.readFileSync(positional[0], 'utf8')).map((row) => [row.shortId, row]));
  const repo = process.env.GITHUB_REPOSITORY ?? flag('repo', '');
  let closed = 0;
  for (const issue of sentryIssues(['--state', 'open']).filter((candidate) => (candidate.state ?? 'OPEN') === 'OPEN')) {
    const id = sentryIdOf(issue);
    const verdict = id === undefined || !statuses.has(id) ? undefined : settledVerdict(statuses.get(id));
    if (verdict === undefined) {
      continue;
    }
    closed++;
    if (!dry) {
      gh(['issue', 'close', String(issue.number), '--repo', repo, '--reason', verdict.reason, '--comment', verdict.comment]);
    }
    console.log(`  ${dry ? 'CLOSE ' : 'closed'} #${issue.number} as ${verdict.reason} — ${id}: ${verdict.how}`);
  }
  console.log(`[findings] sentry: ${closed} open issue(s) the collector no longer holds open${dry ? ' (--dry: nothing was closed)' : ' — closed here too'}`);
}

if (command === 'sentry-open') {
  const ids = sentryIssues(['--state', 'open']).filter((issue) => (issue.state ?? 'OPEN') === 'OPEN').map(sentryIdOf).filter((id) => id !== undefined);
  process.stdout.write([...new Set(ids)].map((id) => `${id}\n`).join(''));
} else if (command === 'sentry-settled') {
  sentrySettled();
} else if (command === 'sentry-id-of') {
  const number = Number(positional[0]);
  const list = flag('issues', undefined) !== undefined ? sentryIssues([]) :
    [JSON.parse(gh(['issue', 'view', String(number), '--repo', process.env.GITHUB_REPOSITORY ?? flag('repo', ''), '--json', 'number,state,body,labels,author']))];
  const id = sentryIdOf(list.find((issue) => issue.number === number) ?? {});
  process.stdout.write(id === undefined ? '' : `${id}\n`);
} else if (command === 'broken') {
  // THE RUN ITSELF PRODUCED NO VERDICT (a build that failed, a shard that died): said as a finding of its own —
  // a red night with nothing filed would read as a quiet one.
  const source = flag('source', 'ci');
  const context = flag('context', '');
  const what = flag('what', 'the run did not produce a report');
  emit({source, context, run: runInfo(), findings: [{
    key: `${source}|broken-run|${keyContext(context)}`, kind: 'broken-run', title: `[${source}] the run produced no verdict${context === '' ? '' : ` (${context})`}`,
    body: `**${what}** — the workflow ended before it could judge anything. Read the run's log; this is the run's own failure (a build, a dependency, a runner), not a finding of the game.`,
  }]});
} else if (command === 'red-run') {
  // A RED RUN OF A PUSH (CI, the release): one finding per failed JOB — the job is what a fix is aimed at, and the
  // same job red again touches the same issue.
  const source = flag('source', 'ci');
  const workflow = flag('workflow', 'CI');
  const id = flag('run-id', process.env.FINDING_RUN_ID ?? '');
  const repo = process.env.GITHUB_REPOSITORY ?? flag('repo', '');
  const given = flag('run-json', '');
  const run = JSON.parse(given !== '' ? fs.readFileSync(given, 'utf8') :
    gh(['run', 'view', id, '--repo', repo, '--json', 'jobs,displayTitle,headSha,headBranch,conclusion']));
  process.env.FINDING_RUN_ID = id;
  process.env.FINDING_SHA = run.headSha ?? '';
  const failed = (run.jobs ?? []).filter((job) => job.conclusion === 'failure' || job.conclusion === 'timed_out');
  // IT NEVER STARTED (2026-12-25): GitHub refused the workflow itself — its file, an event it may not have, a policy.
  // There is no job, no step and no log, so «one finding per failed job» said nothing, and a workflow that had stopped
  // working altogether read as one with nothing to say.
  const unstarted = run.conclusion === 'startup_failure' ? [{
    key: `${source}|not-started|${workflow}`,
    kind: 'broken-run',
    title: `[${source}] did not start: ${workflow}`.slice(0, 240),
    body: [
      `**GitHub refused to start \`${workflow}\`** (\`startup_failure\`): no job ran, and there is no log to read.`,
      '',
      `- commit: \`${String(run.headSha ?? '').slice(0, 10)}\` on \`${String(run.headBranch ?? '')}\``,
      '- **the reason stands on the run\'s own page alone** (the link below): an error in the workflow\'s file, or an event / a permission the repository\'s Actions policy does not allow',
      '',
      'Until it starts again, whatever this workflow judges is judged by nobody.',
    ].join('\n'),
  }] : [];
  emit({source, context: workflow, run: runInfo(), findings: unstarted.concat(failed.map((job) => ({
    key: `${source}|job|${workflow}|${job.name}`,
    kind: 'failed',
    title: `[${source}] red: ${workflow} › ${job.name}`.slice(0, 240),
    body: [
      `**A push left \`${workflow}\` red** — job \`${job.name}\`.`,
      '',
      `- commit: \`${String(run.headSha ?? '').slice(0, 10)}\` — ${String(run.displayTitle ?? '').slice(0, 200)}`,
      `- failed step(s): ${(job.steps ?? []).filter((step) => step.conclusion === 'failure' || step.conclusion === 'timed_out').map((step) => `\`${step.name}\``).join(' · ') || '?'}`,
      '',
      '**Read it:**',
      fence(`gh run view ${id} --repo ${repo} --log-failed | tail -n 200`),
    ].join('\n'),
  })))});
} else if (command === 'from-monkey') {
  fromMonkey();
} else if (command === 'from-playwright') {
  fromPlaywright();
} else if (command === 'from-e2e-gate') {
  fromE2eGate();
} else if (command === 'from-fuzz') {
  fromFuzz();
} else if (command === 'from-census') {
  fromCensus();
} else if (command === 'from-sentry') {
  fromSentry();
} else if (command === 'file') {
  file();
} else {
  console.error('usage: node scripts/ci/findings.mjs from-monkey|from-playwright|from-e2e-gate|from-fuzz|from-census|from-sentry|sentry-open|sentry-settled|sentry-id-of|broken|red-run|file … (see the header)');
  process.exit(2);
}
