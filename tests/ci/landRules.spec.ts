import {expect} from 'chai';
import {execFileSync, spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

/**
 * WHAT A CI-FIX MAY LAND BY ITSELF (docs/claude/ci-findings.md § 3a, § 3b).
 *
 * The morning triage agent's fixes reach `main` with nobody reading them — so what such a fix may touch is a rule
 * of the REPOSITORY (scripts/ci/landRules.mjs), judged by the landing workflow, never the agent's own opinion of
 * its work. This spec is that rule's floor: a row dropped from it turns red here.
 */
type ChangedFile = {path: string, additions: number, deletions: number};

function refusalsOfEach(cases: Array<Array<ChangedFile>>): Array<Array<string>> {
  return JSON.parse(execFileSync(process.execPath, ['scripts/ci/landRules.mjs', JSON.stringify(cases)], {encoding: 'utf8'}));
}
const refusals = (files: Array<ChangedFile>): Array<string> => refusalsOfEach([files])[0];
const file = (path: string, additions = 5, deletions = 2): ChangedFile => ({path, additions, deletions});

describe('ci-fix landing rules', () => {
  it('an e2e spec fix lands', () => {
    expect(refusals([file('tests/e2e/console-hand.spec.ts', 12, 9)])).to.deep.eq([]);
  });

  it('a trivial product fix lands only with its spec', () => {
    expect(refusals([file('src/client/components/console/ConsoleHand.vue'), file('tests/client/console/hand.spec.ts', 30, 0)])).to.deep.eq([]);
    expect(refusals([file('src/client/components/console/ConsoleHand.vue')]).join('\n')).to.contain('no spec in the same diff');
  });

  it('the ground a working session decides is refused, whatever the size', () => {
    const never = [
      '.github/workflows/release.yml',
      '.githooks/pre-push',
      '.claude/rules/tests.md',
      'CLAUDE.md',
      'docs/claude/ci-findings.md',
      'scripts/ci/land.mjs',
      'scripts/version.mjs',
      'package.json',
      'package-lock.json',
      'playwright.config.ts',
      'tests/e2e/monkeyBaseline.json',
      'tests/client/bottle/monkeyBaseline.json',
      'tests/console/glowRestraintBaseline.json',
      'tests/client/bottle/consoleBottle.ts',
      'src/server/Player.ts',
      'src/common/app/AppErrorId.ts',
      'src/locales/ru/ui.json',
      'src/client/console/kernel/frameWitness.ts',
      'src/client/console/transport/gameTransport.ts',
      'src/client/console/waitGraph/ceilingWait.ts',
      'src/client/console/consoleLiveness.ts',
      'src/client/console/livenessOscillation.ts',
      'src/client/components/presentation/animationHold.ts',
      'electron/main.ts',
    ];
    const verdicts = refusalsOfEach(never.map((path) => [file(path, 1, 1), file('tests/client/x.spec.ts')]));
    never.forEach((path, i) => expect(verdicts[i], path).to.have.length.greaterThan(0));
  });

  it('a large change is not a simple fix', () => {
    expect(refusals([file('src/client/a.ts', 60, 30), file('tests/client/a.spec.ts')]).join('\n')).to.contain('trivial bug');
    expect(refusals([1, 2, 3, 4].map((n) => file(`src/client/a${n}.ts`, 1, 1)).concat(file('tests/client/a.spec.ts'))).join('\n')).to.contain('trivial bug');
    expect(refusals([file('tests/e2e/a.spec.ts', 500, 200)]).join('\n')).to.contain('simple fix');
    expect(refusals([])).to.deep.eq(['it changes nothing']);
  });

  /**
   * THE LANE KNOWS EVERY PROOF A FINDING CAN NAME (2026-12-25, #485 / #486). The engine fuzz had named its own re-run
   * for weeks, and the lane's own list of proofs did not hold it: a green fix of a fuzz finding was refused in writing
   * — «not a workflow the lane re-runs». Two lists that must agree are held to agree: what the filer names, what the
   * landing accepts, and whose end wakes the judgement.
   */
  it('every workflow a finding names as its proof is one the lane re-runs, and its end wakes the judgement', () => {
    const named = [...new Set([...readFileSync('scripts/ci/findings.mjs', 'utf8').matchAll(/\bworkflow: '([^']+)', inputs:/g)].map((m) => m[1]))].sort();
    expect(named, 'the filer names proofs').to.include.members(['Engine fuzz', 'Freeze gate', 'Monkey', 'Playwright E2E']);
    const accepted = /PROOF_WORKFLOWS = \[([^\]]+)\]/.exec(readFileSync('scripts/ci/land.mjs', 'utf8'))?.[1] ?? '';
    expect([...accepted.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort(), 'scripts/ci/land.mjs PROOF_WORKFLOWS').to.deep.eq(named);
    const woken = /workflow_run:\s+workflows: \[([^\]]+)\]/.exec(readFileSync('.github/workflows/land-ci-fix.yml', 'utf8'))?.[1] ?? '';
    expect([...woken.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort(), 'land-ci-fix.yml workflow_run').to.deep.eq(['CI', ...named].sort());
  });

  /**
   * EACH OF THE THREE WAYS THE WORKFLOW CALLS THE JUDGE NAMES A PULL REQUEST TO IT (2026-12-25). «The number after
   * `--wait` is not the pull request» was asked of a call with no `--wait` too: its place was then -1, the place
   * after it 0 — the pull request's own. The opening and the sweep ended on the usage line from 2026-11-17 on, and
   * the sweep, which is there so that nothing hangs on an event, said it as a warning nobody read.
   */
  it('the judge hears the pull request from every call the workflow makes', () => {
    const calls = [...readFileSync('.github/workflows/land-ci-fix.yml', 'utf8').matchAll(/node scripts\/ci\/land\.mjs "\$PR"([^;|\n]*)/g)]
      .map((m) => m[1].trim().split(/\s+/).filter((word) => word !== ''));
    expect(calls, 'open · judge · sweep').to.have.length(3);
    for (const call of calls) {
      // (No `gh` within reach: a judge that knows what it is asked about dies on the first question to GitHub.)
      const ran = spawnSync(process.execPath, ['scripts/ci/land.mjs', '7', ...call, '--dry'],
        {encoding: 'utf8', env: {PATH: '', Path: '', GITHUB_REPOSITORY: 'nobody/nothing'}});
      expect(ran.stderr, `land.mjs 7 ${call.join(' ')}`).to.contain('ENOENT').and.not.to.contain('usage:');
    }
  });

  /**
   * NO `pull_request_target` (2026-12-25): GitHub refuses the event on a public repository by default — the run ends
   * as `startup_failure`, with no job and no line of a log, and a pull request of the lane stood unlabelled with its
   * proof not started. `workflow_run` runs the base branch's workflow just the same, so the lane needs no policy
   * loosened: it opens when `CI` of the pull request is REQUESTED and judges when it is COMPLETED.
   */
  it('the lane wakes on an event GitHub lets a public repository have', () => {
    const workflow = readFileSync('.github/workflows/land-ci-fix.yml', 'utf8').split('\n').filter((line) => !/^\s*#/.test(line)).join('\n');
    expect(workflow).not.to.contain('pull_request_target');
    expect(workflow).to.match(/workflow_run:[\s\S]*?types: \[requested, completed\]/);
    expect(workflow).to.contain("github.event.action == 'requested'");
  });

  it('the landing never executes the pull request and never skips a hook', () => {
    const land = readFileSync('scripts/ci/land.mjs', 'utf8');
    expect(land).to.contain('fileRefusals(files)');
    expect(land).not.to.contain('--no-verify');
    expect(land).not.to.match(/push[^\n]*--force/);
    const workflow = readFileSync('.github/workflows/land-ci-fix.yml', 'utf8');
    // The base branch's script, on the base branch's checkout — nothing of the pull request is installed or run.
    expect(workflow).to.contain('ref: main');
    expect(workflow).not.to.match(/npm (ci|install|run)/);
    expect(workflow).to.contain('cancel-in-progress: false');
    // Only the lane's own branches of THIS repository — and the proof is the one the FINDING names, never the fix.
    expect(workflow).to.contain("startsWith(github.event.workflow_run.head_branch, 'claude/ci-fix-')");
    expect(workflow).to.contain('github.event.workflow_run.head_repository.full_name == github.repository');
    expect(land).to.contain('PROOF_MARK.exec(issue.body');
    // NOTHING HANGS ON AN EVENT: a run started with a workflow's own token raises none when it ends (the lane's
    // first live pass, 2026-11-17) — so the judgement waits for the proof, and a sweep judges every open one again.
    expect(workflow).to.match(/schedule:\s+- cron:/);
    expect(workflow).to.contain('--wait');
    expect(land).to.contain('proofMissing');
  });
});
