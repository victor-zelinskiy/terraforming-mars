import {expect} from 'chai';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

/*
 * THE AUTOPILOT's PASS IS DECIDED IN ONE PLACE (`scripts/ci/autopilot-plan.mjs`; FREEZE ZERO, stage M ⑧). A run on a
 * schedule has NO inputs — GitHub gives them empty, whatever their defaults say — so a job that reads one of its own
 * would play nothing, or judge another number of games than it played.
 */
type Page = {world: string, seeds: string};
type Plan = {shards: Array<string>, pages: Array<Page>, from: number, games: number, players: number, name: string, deal: string, worlds: string, parallel: number, life: string};
type Ask = {event?: string, run?: number, from?: string, games?: string, shards?: string, name?: string, deal?: string, where?: string, life?: string};
type Lib = {planOf: (ask: Ask) => Plan, NIGHT: {games: number, shards: number, parallel: number, players: number, life: string}};

const ROOT = join(__dirname, '..', '..');
const SCRIPT = join(ROOT, 'scripts', 'ci', 'autopilot-plan.mjs');
const load = (): Promise<Lib> => import(pathToFileURL(SCRIPT).href) as Promise<Lib>;
const WORKFLOW = readFileSync(join(ROOT, '.github', 'workflows', 'autopilot.yml'), 'utf8').replace(/\r\n/g, '\n');
const numbers = (lists: ReadonlyArray<string>): Array<number> => lists.flatMap((list) => list.split(',').map(Number)).sort((a, b) => a - b);
const gamesOf = (plan: Plan): Array<number> => numbers(plan.shards);
const pagesOf = (plan: Plan, world: string): Array<number> => numbers(plan.pages.filter((page) => page.world === world).map((page) => page.seeds));
const range = (first: number, n: number): Array<number> => Array.from({length: n}, (_, i) => first + i);

describe('the Autopilot\'s pass is decided in one place', () => {
  it('a NIGHT has no inputs: fresh games nobody has played, every world, and a cap on how many jobs run at once', async () => {
    const {planOf, NIGHT} = await load();
    const night = planOf({event: 'schedule', run: 137, from: '', games: '', shards: '', name: '', deal: '', where: ''});
    expect(night).to.include({from: 237_000, games: NIGHT.games, players: NIGHT.players, name: 'ap0', deal: 'rotate', worlds: 'bottle browser player', parallel: NIGHT.parallel});
    expect(night.shards).to.have.length(NIGHT.shards);
    expect(gamesOf(night)).to.deep.eq(range(237_000, NIGHT.games));
    expect(pagesOf(night, 'browser'), 'the same games in the browser').to.deep.eq(range(237_000, NIGHT.games));
    expect(NIGHT.parallel * 2, 'the bottle\'s jobs and the page\'s (both its worlds) leave the runners to a push').to.be.at.most(8);
    expect(planOf({event: 'schedule', run: 138}).from, 'the next night is another thousand').to.eq(238_000);
    expect([night.life, planOf({event: 'workflow_dispatch', run: 5}).life, planOf({event: 'workflow_dispatch', run: 5, life: '20'}).life],
      'an evening beside every second game of a night; by hand, only when asked').to.deep.eq(['14/2', '', '20']);
    expect(() => planOf({event: 'workflow_dispatch', run: 5, life: 'often'})).to.throw('life is');
  });

  it('THE PLAYER LANE plays the browser\'s own first games, one a job — the same tables and presses by a pad — and nothing but what was asked', async () => {
    const {planOf, NIGHT} = await load();
    const night = planOf({event: 'schedule', run: 137});
    expect(pagesOf(night, 'player'), 'the very games the browser plays').to.deep.eq(range(237_000, NIGHT.players));
    expect(night.pages.filter((page) => page.world === 'player').every((page) => !page.seeds.includes(',')), 'a game at the product\'s own pace is a job').to.eq(true);
    const alone = planOf({event: 'workflow_dispatch', run: 5, games: '3', where: 'player'});
    expect(alone).to.include({games: 3, players: 3, worlds: 'player'});
    expect(alone.pages).to.deep.eq([105_000, 105_001, 105_002].map((n) => ({world: 'player', seeds: String(n)})));
    expect(alone.shards, 'no job of the bottle').to.deep.eq([]);
    expect(planOf({event: 'workflow_dispatch', run: 5, games: '2', where: 'all'}).players, 'never more than the pass plays').to.eq(2);
    for (const where of ['both', 'bottle', 'browser']) {
      const plan = planOf({event: 'workflow_dispatch', run: 5, where});
      expect(plan.players, where).to.eq(0);
      expect(pagesOf(plan, 'player'), where).to.deep.eq([]);
    }
    expect(planOf({event: 'workflow_dispatch', run: 5, where: 'bottle'}).pages, 'no page at all').to.deep.eq([]);
    expect(planOf({event: 'workflow_dispatch', run: 5, where: 'both'}).worlds).to.eq('bottle browser');
  });

  it('a pass by hand is what was asked: its games dealt round-robin, each once, and every shard at once', async () => {
    const {planOf} = await load();
    const plan = planOf({event: 'workflow_dispatch', run: 5, from: '585', games: '7', shards: '3', name: 'box', deal: 'missing', where: 'browser'});
    const lists = ['585,588,591', '586,589', '587,590'];
    expect(plan).to.deep.eq({shards: [], pages: lists.map((seeds) => ({world: 'browser', seeds})),
      from: 585, games: 7, players: 0, name: 'box', deal: 'missing', worlds: 'browser', parallel: 3, life: ''});
    expect(planOf({event: 'workflow_dispatch', run: 5, from: '632', games: '1', shards: '8'}).shards, 'never an empty shard').to.deep.eq(['632']);
    expect(planOf({event: 'workflow_dispatch', run: 5}), 'nothing said — the defaults').to.include({from: 105_000, games: 24, parallel: 8, worlds: 'bottle browser'});
  });

  it('what cannot be a pass is refused, never played as something else', async () => {
    const {planOf} = await load();
    for (const bad of [{from: 'x'}, {from: '0'}, {games: '0'}, {games: '401'}, {games: '2.5'}, {shards: '0'}, {shards: 'many'}, {where: 'phone'}, {deal: 'all'}, {name: 'a b'}, {name: '$(x)'}]) {
      expect(() => planOf({event: 'workflow_dispatch', run: 5, ...bad}), JSON.stringify(bad)).to.throw();
    }
  });

  it('the script writes every value the jobs read, and ends red on a bad ask', function() {
    // Two processes of the script: a budget for that, never a timing.
    // eslint-disable-next-line no-invalid-this
    this.timeout(20_000);
    const out = join(mkdtempSync(join(tmpdir(), 'tm-ap-plan-')), 'output');
    const run = (env: Record<string, string>) => spawnSync(process.execPath, [SCRIPT], {encoding: 'utf8', env: {...process.env, GITHUB_OUTPUT: out, ...env}});
    expect(run({EVENT: 'schedule', RUN: '137', FROM: '', GAMES: '', SHARDS: '', NAME: '', DEAL: '', WHERE: ''}).status).to.eq(0);
    const said = Object.fromEntries(readFileSync(out, 'utf8').trim().split('\n').map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
    expect(Object.keys(said).sort()).to.deep.eq(['deal', 'from', 'games', 'life', 'name', 'pages', 'parallel', 'players', 'shards', 'worlds']);
    expect(JSON.parse(said.shards)).to.be.an('array');
    expect(JSON.parse(said.pages)[0]).to.have.keys('world', 'seeds');
    expect(run({EVENT: 'workflow_dispatch', RUN: '5', GAMES: '0'}).status, 'a bad ask').to.not.eq(0);
  });

  it('THE WORKFLOW reads an input in its plan alone: every other job reads the plan', () => {
    expect(WORKFLOW).to.match(/^ {2}schedule:\n/m);
    const jobs = WORKFLOW.slice(WORKFLOW.indexOf('\njobs:\n'));
    const afterPlan = jobs.slice(jobs.indexOf('\n  play:\n'));
    expect(afterPlan.length).to.be.greaterThan(1_000);
    // (A comment may say the word.)
    const code = afterPlan.split('\n').filter((line) => !line.trim().startsWith('#')).join('\n');
    expect([...code.matchAll(/\binputs\.\w+/g)].map((m) => m[0])).to.deep.eq([]);
    for (const value of ['shards', 'pages', 'games', 'players', 'name', 'deal', 'worlds', 'parallel', 'life']) {
      expect(code, value).to.contain(`needs.plan.outputs.${value}`);
    }
    expect(code.match(/--expect "\$\{\{ needs\.plan\.outputs\.games \}\}"/g), 'the bottle and the browser are held to the games dealt').to.have.length(2);
    expect(code.match(/--expect "\$\{\{ needs\.plan\.outputs\.players \}\}"/g), 'and the player lane to its own').to.have.length(1);
    expect(code.match(/max-parallel: \$\{\{ fromJSON\(needs\.plan\.outputs\.parallel\) \}\}/g)).to.have.length(2);
  });

  // (BOTH worlds walk the TV profile since 2026-12-10 — the owner's 4K-first: with no profile a browser's page was the
  // Playwright device's 1280×720, the handheld layout. The pad and the product's own pace stay the player's.)
  it('A PLAYER\'s JOB is a pad and the product\'s own pace; a browser\'s has neither — and BOTH walk the TV profile', () => {
    const job = WORKFLOW.slice(WORKFLOW.indexOf('\n  browser:\n'), WORKFLOW.indexOf('\n  report:\n'));
    expect(job).to.contain('include: ${{ fromJSON(needs.plan.outputs.pages) }}');
    expect(job).to.contain("TM_E2E_AUTOPILOT_HANDS: ${{ matrix.world == 'player' && 'pad' || 'keys' }}");
    expect(job).to.contain('TM_E2E_AUTOPILOT_PROFILE: tv');
    expect(job, 'an empty motion is the driver\'s own default').to.contain("TM_E2E_MOTION: ${{ matrix.world == 'player' && '1' || '' }}");
    expect(job).to.contain('name: autopilot-${{ matrix.world }}-${{ github.run_id }}');
    const report = WORKFLOW.slice(WORKFLOW.indexOf('\n  report:\n'));
    expect(report, 'the lane\'s own verdict').to.contain("The player's games, as a gate").and.to.contain("The player's games against THE ZERO BAR");
    expect(report).to.contain('pattern: autopilot-player-${{ github.run_id }}');
  });

  it('THE LEDGER\'s WINDOW of a branch pass is its own passes, then MAIN\'s — a repeat of one game is never judged alone', () => {
    const step = WORKFLOW.slice(WORKFLOW.indexOf('- name: The earlier passes\' coverage ledgers (the window)'),
      WORKFLOW.indexOf('- name: The coverage ledger (per world'));
    expect(step, 'main reads its own').to.contain('REFS="${{ github.ref_name }}"');
    expect(step, 'a branch reads main after its own').to.contain('[ "$REFS" = main ] || REFS="$REFS main"');
    expect(step, 'every ref is listed').to.contain('--branch "$ref"');
    expect(step, 'a pass is read once').to.contain('[ -d "coverage-history/$id" ] && continue');
    expect(step.match(/if window_full; then break; fi/g), 'until the window is there, wherever its passes come from — never a count of any width (a night of one-game repeats)').to.have.length(2);
    expect(step, '…asked of the ledger itself, for this pass\'s own worlds').to.match(/window_full\(\) \{ node scripts\/ci\/coverage-ledger\.mjs --history coverage-history --expect "[^"]+" --games "\$GAMES" --history-full; \}/);
  });

  it('A HISTORY LOOP never ends on a test that can be false: under `bash -e` it is the loop\'s status, and the step dies', () => {
    // (2026-12-06: `[ … -ge 10 ] && break` as a loop's last command returned 1 whenever fewer candidates stood — the
    // pipeline's status under `-e` — and the window's step died after two seconds with no history at all.)
    for (const name of ['The earlier passes\' bottle reports (the blind rows\' trend)', 'The earlier passes\' coverage ledgers (the window)']) {
      const at = WORKFLOW.indexOf(`- name: ${name}`);
      const step = WORKFLOW.slice(at, WORKFLOW.indexOf('- name:', at + 10));
      expect(at, name).to.be.greaterThan(0);
      expect(step, `${name}: a loop's end is an if`).to.not.match(/\] && break/);
      expect(step, `${name}: it still ends`).to.match(/then break; fi/);
    }
  });

  it('A WORLD THAT LEFT NO REPORT IS FILED — also when the plan itself failed and nothing was played', () => {
    const findings = WORKFLOW.slice(WORKFLOW.indexOf('- name: Findings'), WORKFLOW.indexOf('- name: Summary'));
    expect(findings).to.contain('findings.mjs broken --source autopilot');
    expect(findings, 'never «no report, nothing to say»').not.to.contain('|| continue');
    expect(findings, 'a plan that failed names no world: every one was asked').to.contain('for world in ${WORLDS:-bottle browser player}; do');
    expect(findings, 'but a bad ask by hand is no night: it files nothing')
      .to.match(/needs\.plan\.result \}\}" != "success" \] && \[ "\$\{\{ github\.event_name \}\}" != "schedule" \]; then\n[^\n]*exit 0/);
    expect(findings.indexOf('!= "schedule"'), 'it is asked before anything is filed').to.be.lessThan(findings.indexOf('findings.mjs'));
  });

  it('A WORLD OF THE PAGES IS RED BY ITS OWN SHARDS — the job\'s result is both worlds\', and never reds one of them (#364)', () => {
    // (Run 47877411546: the browser's gate passed, a player's game failed, and the browser was filed «red with nothing
    // named» — the Findings step read `needs.browser.result`, the result of the ONE job of both worlds.)
    const findings = WORKFLOW.slice(WORKFLOW.indexOf('- name: Findings'), WORKFLOW.indexOf('- name: Summary'));
    expect(findings, 'no world is judged by the pages\' job result').not.to.contain('needs.browser.result');
    expect(findings).to.contain('shards_red browser-results');
    expect(findings).to.contain('shards_red player-results');
    expect(findings, 'no pipeline in the test: under pipefail a grep\'s «nothing found» would answer it').to.match(/shards_red\(\) \{\n\s*for f in "\$1"\/\*\/shard-outcome\.txt; do/);
    const pages = WORKFLOW.slice(WORKFLOW.indexOf('  browser:'), WORKFLOW.indexOf('  report:'));
    expect(pages, 'each page shard leaves its own outcome beside its games').to.contain('run: echo "${{ steps.games.outcome }}" > shard-outcome.txt');
    expect(pages).to.match(/path: \|\n\s*shard-outcome\.txt/);
  });
});
