import {expect} from 'chai';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

/**
 * THE LANE'S MERGE, ON TWO HISTORIES THAT PARTED (docs/claude/ci-findings.md § 3b; 2026-12-25). Its first live landing
 * (2026-11-17) was a branch that stood on the tip of `main`; the next two did not, and git asked who the committer was —
 * a runner has no name — before it merged anything. The refusal said «it no longer applies» of a branch that applied.
 */
describe('ci-fix landing: the squash', function() {
  // (A dozen git processes over a repository of three commits: a budget for them, never a timing.)
  // eslint-disable-next-line no-invalid-this
  this.timeout(60_000);

  /** A machine with no name of its own: no configuration of the user's or the system's, nothing guessed from the host. */
  const nameless = (dir: string) => ({
    ...process.env, HOME: dir, USERPROFILE: dir, XDG_CONFIG_HOME: dir, GIT_CONFIG_GLOBAL: join(dir, 'none'), GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'user.useConfigOnly', GIT_CONFIG_VALUE_0: 'true', EMAIL: '',
  });
  const NAMED = {GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@b', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@b'};

  /** `main` and `fix` part from one commit; `fix` changes `file`, `main` changes `other` (or the same line). */
  function parted(sameLine: boolean) {
    const dir = mkdtempSync(join(tmpdir(), 'land-git-'));
    const git = (env: Record<string, string>) => (argv: Array<string>) =>
      execFileSync('git', argv, {cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: {...nameless(dir), ...env}}).trim();
    const named = git(NAMED);
    const write = (file: string, text: string) => writeFileSync(join(dir, file), text);
    named(['init', '--quiet', '--initial-branch=main']);
    write('list', 'one\n');
    write('other', 'x\n');
    named(['add', '.']);
    named(['commit', '--quiet', '-m', 'base']);
    named(['checkout', '--quiet', '-b', 'fix']);
    write('list', 'one\nof the fix\n');
    named(['commit', '--quiet', '-am', 'fix']);
    named(['checkout', '--quiet', 'main']);
    write(sameLine ? 'list' : 'other', sameLine ? 'one\nof main\n' : 'y\n');
    named(['commit', '--quiet', '-am', 'main moved']);
    return {dir, named, unnamed: git({})};
  }
  const squashOnto = async (git: (argv: Array<string>) => string, head: string): Promise<Array<string>> => {
    const module = await import(new URL('../../scripts/ci/landGit.mjs', import.meta.url).href) as {squashOnto: (g: typeof git, h: string) => Array<string>};
    return module.squashOnto(git, head);
  };

  it('a branch that parted from `main` and applies is squashed — the lane carries its name into the merge', async () => {
    const {dir, named} = parted(false);
    expect(await squashOnto(named, 'fix')).to.deep.eq([]);
    expect(named(['diff', '--cached', '--name-only'])).to.eq('list');
    expect(readFileSync(join(dir, 'list'), 'utf8').replace(/\r/g, '')).to.eq('one\nof the fix\n');
  });

  it('…a machine with no name is refused by git before it merges anything — thrown, and never told as «it no longer applies»', async () => {
    const {unnamed} = parted(false);
    let thrown = '';
    try {
      await squashOnto(unnamed, 'fix');
    } catch (err) {
      thrown = String((err as {stderr?: string}).stderr ?? err);
    }
    expect(thrown).to.contain('identity unknown');
  });

  it('a real conflict is the branch\'s: named by its files', async () => {
    const {named} = parted(true);
    expect(await squashOnto(named, 'fix')).to.deep.eq(['list']);
  });

  it('…and a git that refuses for a reason of its own is thrown, never told as a conflict', async () => {
    const {named} = parted(false);
    let thrown = '';
    try {
      await squashOnto(named, 'no-such-branch');
    } catch (err) {
      thrown = String((err as {stderr?: string}).stderr ?? err);
    }
    expect(thrown).to.contain('no-such-branch');
  });

  it('the landing gives git its name in EVERY command, and merges through this one function', () => {
    const land = readFileSync('scripts/ci/land.mjs', 'utf8');
    expect(land).to.contain('GIT_COMMITTER_NAME: LANE.name');
    expect(land).to.contain('squashOnto(git, head)');
    expect(land).not.to.match(/'merge', '--squash'/);
  });
});
