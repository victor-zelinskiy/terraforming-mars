import {expect} from 'chai';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

/**
 * THE WATCHER OF THE WATCHERS (docs/claude/ci-findings.md § 1).
 *
 * Every scheduled workflow files what it finds FROM INSIDE. One that GitHub refuses to start has no inside: no job, no
 * log, no filing step — on 2026-12-25 the landing lane stood so, and nobody was told. `CI findings` is the one place
 * that hears it, so it listens to every workflow there is.
 */
const DIR = '.github/workflows';
const read = (file: string) => readFileSync(join(DIR, file), 'utf8').replace(/\r/g, '');
const nameOf = (text: string) => /^name: (.+)$/m.exec(text)?.[1] ?? '';

describe('ci findings: a workflow that never started is told', () => {
  const watcher = read('ci-findings.yml');

  it('the watcher listens to every workflow of the repository but itself', () => {
    const all = readdirSync(DIR).filter((file) => /\.ya?ml$/.test(file) && file !== 'ci-findings.yml').map((file) => nameOf(read(file))).sort();
    expect(all, 'the workflows have names').to.include.members(['CI', 'Autopilot', 'Land ci-fix']).and.not.include('');
    const heard = [...(/workflows:\n((?:\s+- '[^']+'\n)+)/.exec(watcher)?.[1] ?? '').matchAll(/- '([^']+)'/g)].map((m) => m[1]).sort();
    expect(heard).to.deep.eq(all);
    expect(watcher).to.contain("conclusion == 'startup_failure'");
  });

  it('a run with no job is one finding that says where its reason stands — a red run is still one per failed job', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ci-red-run-'));
    const findingsOf = (run: unknown): Array<{key: string, kind: string, title: string, body: string}> => {
      const file = join(dir, 'run.json');
      writeFileSync(file, JSON.stringify(run));
      return JSON.parse(execFileSync(process.execPath,
        ['scripts/ci/findings.mjs', 'red-run', '--source', 'ci', '--workflow', 'Land ci-fix', '--run-id', '7', '--run-json', file], {encoding: 'utf8'})).findings;
    };
    const head = {displayTitle: 'x', headSha: '26160e150a4061f0', headBranch: 'main'};
    const [unstarted, ...more] = findingsOf({...head, conclusion: 'startup_failure', jobs: []});
    expect(more).to.deep.eq([]);
    expect([unstarted.key, unstarted.kind, unstarted.title]).to.deep.eq(['ci|not-started|Land ci-fix', 'broken-run', '[ci] did not start: Land ci-fix']);
    expect(unstarted.body).to.contain('26160e150a').and.to.contain('no log to read');
    const red = findingsOf({...head, conclusion: 'failure', jobs: [
      {name: 'Judge, prove, land', conclusion: 'failure', steps: [{name: 'Judge', conclusion: 'failure'}]},
      {name: 'other', conclusion: 'success', steps: []}]});
    expect(red.map((finding) => finding.key)).to.deep.eq(['ci|job|Land ci-fix|Judge, prove, land']);
  });

  it('the sweep does not hide a judgement that failed', () => {
    const lane = read('land-ci-fix.yml');
    expect(lane).not.to.contain('::warning::the judgement');
    expect(lane).to.match(/sweep\) node scripts\/ci\/land\.mjs "\$PR" \|\| FAILED=/);
    expect(lane).to.match(/if \[ -n "\$FAILED" \][^\n]*exit 1/);
  });
});
