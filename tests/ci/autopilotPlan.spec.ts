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
type Plan = {shards: Array<string>, from: number, games: number, name: string, deal: string, where: string, parallel: number};
type Ask = {event?: string, run?: number, from?: string, games?: string, shards?: string, name?: string, deal?: string, where?: string};
type Lib = {planOf: (ask: Ask) => Plan, NIGHT: {games: number, shards: number, parallel: number}};

const ROOT = join(__dirname, '..', '..');
const SCRIPT = join(ROOT, 'scripts', 'ci', 'autopilot-plan.mjs');
const load = (): Promise<Lib> => import(pathToFileURL(SCRIPT).href) as Promise<Lib>;
const WORKFLOW = readFileSync(join(ROOT, '.github', 'workflows', 'autopilot.yml'), 'utf8').replace(/\r\n/g, '\n');
const gamesOf = (plan: Plan): Array<number> => plan.shards.flatMap((list) => list.split(',').map(Number)).sort((a, b) => a - b);

describe('the Autopilot\'s pass is decided in one place', () => {
  it('a NIGHT has no inputs: fresh games nobody has played, both worlds, and a cap on how many jobs run at once', async () => {
    const {planOf, NIGHT} = await load();
    const night = planOf({event: 'schedule', run: 137, from: '', games: '', shards: '', name: '', deal: '', where: ''});
    expect(night).to.include({from: 237_000, games: NIGHT.games, name: 'ap0', deal: 'rotate', where: 'both', parallel: NIGHT.parallel});
    expect(night.shards).to.have.length(NIGHT.shards);
    expect(gamesOf(night)).to.deep.eq(Array.from({length: NIGHT.games}, (_, i) => 237_000 + i));
    expect(NIGHT.parallel * 2, 'both worlds together leave the runners to a push').to.be.at.most(8);
    expect(planOf({event: 'schedule', run: 138}).from, 'the next night is another thousand').to.eq(238_000);
  });

  it('a pass by hand is what was asked: its games dealt round-robin, each once, and every shard at once', async () => {
    const {planOf} = await load();
    const plan = planOf({event: 'workflow_dispatch', run: 5, from: '585', games: '7', shards: '3', name: 'box', deal: 'missing', where: 'browser'});
    expect(plan).to.deep.eq({shards: ['585,588,591', '586,589', '587,590'], from: 585, games: 7, name: 'box', deal: 'missing', where: 'browser', parallel: 3});
    expect(planOf({event: 'workflow_dispatch', run: 5, from: '632', games: '1', shards: '8'}).shards, 'never an empty shard').to.deep.eq(['632']);
    expect(planOf({event: 'workflow_dispatch', run: 5}), 'nothing said — the defaults').to.include({from: 105_000, games: 24, parallel: 8, where: 'both'});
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
    expect(Object.keys(said).sort()).to.deep.eq(['deal', 'from', 'games', 'name', 'parallel', 'shards', 'where']);
    expect(JSON.parse(said.shards)).to.be.an('array');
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
    for (const value of ['shards', 'games', 'name', 'deal', 'where', 'parallel']) {
      expect(code, value).to.contain(`needs.plan.outputs.${value}`);
    }
    expect(code.match(/--expect "\$\{\{ needs\.plan\.outputs\.games \}\}"/g), 'both worlds are held to the games dealt').to.have.length(2);
    expect(code.match(/max-parallel: \$\{\{ fromJSON\(needs\.plan\.outputs\.parallel\) \}\}/g)).to.have.length(2);
  });

  it('A WORLD THAT LEFT NO REPORT IS FILED — also when the plan itself failed and nothing was played', () => {
    const findings = WORKFLOW.slice(WORKFLOW.indexOf('- name: Findings'), WORKFLOW.indexOf('- name: Summary'));
    expect(findings).to.contain('findings.mjs broken --source autopilot');
    expect(findings, 'never «no report, nothing to say»').not.to.contain('|| continue');
    expect(findings, 'a plan that failed names no world: both were asked').to.contain('WHERE="${WHERE:-both}"');
    expect(findings, 'but a bad ask by hand is no night: it files nothing')
      .to.match(/needs\.plan\.result \}\}" != "success" \] && \[ "\$\{\{ github\.event_name \}\}" != "schedule" \]; then\n[^\n]*exit 0/);
    expect(findings.indexOf('!= "schedule"'), 'it is asked before anything is filed').to.be.lessThan(findings.indexOf('findings.mjs'));
  });
});
