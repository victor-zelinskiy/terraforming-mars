import {expect} from 'chai';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

/**
 * THE E2E FLAKE LEDGER (scripts/e2e-flake-ledger.mjs) — a test flaky in ≥ 3 of the last 20 runs fails the merged report.
 * Played here on a ledger and a report written by hand.
 */
describe('the e2e flake ledger', () => {
  type Test = {file: string, title: string, status: string};
  const report = (tests: Array<Test>) => ({suites: [{file: 'x', specs: tests.map((t) => ({file: t.file, title: t.title, tests: [{status: t.status}]}))}]});
  const run = (history: Array<Array<string>>, tests: Array<Test>): {code: number | null, out: string} => {
    const dir = mkdtempSync(join(tmpdir(), 'flake-ledger-'));
    writeFileSync(join(dir, 'ledger.json'), JSON.stringify({runs: history.map((flaky, i) => ({runId: `r${i}`, at: '', total: 1, flaky, failed: []}))}));
    writeFileSync(join(dir, 'report.json'), JSON.stringify(report(tests)));
    const r = spawnSync(process.execPath, ['scripts/e2e-flake-ledger.mjs', join(dir, 'report.json'), '--ledger', join(dir, 'ledger.json'), '--run-id', 'now'], {encoding: 'utf8'});
    return {code: r.status, out: r.stdout};
  };
  const OLD = 'lower.spec.ts › every plate (empty)';
  const history = [[OLD], [OLD], [], [OLD], [OLD]];

  it('a test flaky in three of the window\'s runs, and still in its file, fails the report', () => {
    const {code, out} = run(history, [{file: 'lower.spec.ts', title: 'every plate (empty)', status: 'expected'}]);
    expect(code).to.equal(1);
    expect(out).to.contain('REPEAT OFFENDERS');
  });

  it('…renamed or removed from a file that RAN is said and not judged — it can be neither fixed nor quarantined', () => {
    const {code, out} = run(history, [{file: 'lower.spec.ts', title: 'every plate (quiet)', status: 'expected'}]);
    expect(code, 'the merged report is not failed by a test that is gone').to.equal(0);
    expect(out).to.contain('Gone from their files');
    expect(out).to.contain(`${OLD} — 4× while it existed`);
    expect(out).not.to.contain('REPEAT OFFENDERS');
  });

  it('CONTROL — a test whose whole FILE is absent (a shard that brought no report) stays judged', () => {
    const {code} = run(history, [{file: 'other.spec.ts', title: 'anything', status: 'expected'}]);
    expect(code, 'absence is no cure').to.equal(1);
  });

  it('a run of CHOSEN tests (`grep`) is no run of the window: the workflow leaves the ledger to whole passes', () => {
    const workflow = readFileSync('.github/workflows/playwright-e2e.yml', 'utf8');
    const step = workflow.slice(workflow.indexOf('- name: Update flake ledger'));
    expect(step.slice(0, step.indexOf('run:'))).to.contain('inputs.grep == \'\'').and.to.contain('inputs.retries == \'\'');
  });
});
