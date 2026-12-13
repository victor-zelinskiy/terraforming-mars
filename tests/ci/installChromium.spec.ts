import {expect} from 'chai';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {spawnSync} from 'child_process';

/**
 * A JOB GETS ITS CHROMIUM ONE WAY (`scripts/ci/install-chromium.sh`): the runner's image lists other vendors' apt
 * repositories, and one of them answering 403 fails `apt-get update` whole — on 2026-12-12 three shards of two e2e runs
 * fell so, before a test ran. A step that installs a browser by itself would stand on those lists again.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const WORKFLOWS = path.join(ROOT, '.github', 'workflows');
const SCRIPT = path.join(ROOT, 'scripts', 'ci', 'install-chromium.sh');

describe('the browser of a CI job', () => {
  const files = fs.readdirSync(WORKFLOWS).filter((file) => file.endsWith('.yml'));
  const steps = files.map((file) => ({file, text: fs.readFileSync(path.join(WORKFLOWS, file), 'utf8')}));

  it('no workflow installs a browser by itself', () => {
    expect(steps.filter(({text}) => /playwright\s+install/.test(text)).map(({file}) => file)).to.deep.eq([]);
  });

  it('…and the script is what the browser jobs run', () => {
    const using = steps.filter(({text}) => text.includes('bash scripts/ci/install-chromium.sh')).map(({file}) => file);
    expect(using).to.include.members(['playwright-e2e.yml', 'autopilot.yml', 'monkey.yml']);
  });

  it('sets a foreign list aside and keeps Ubuntu\'s, whichever way it names its mirrors', function() {
    const script = fs.readFileSync(SCRIPT, 'utf8').replace(/\r\n/g, '\n');
    const keeps = /^OURS='([^']+)'$/m.exec(script)?.[1];
    expect(keeps, 'the rule that tells Ubuntu\'s list from the others').to.be.a('string');
    const ours = new RegExp(keeps!);
    expect(ours.test('URIs: mirror+file:/etc/apt/apt-mirrors.txt\nSuites: noble'), 'the runner\'s mirrors').is.true;
    expect(ours.test('deb http://azure.archive.ubuntu.com/ubuntu noble main'), 'Ubuntu\'s archive').is.true;
    expect(ours.test('deb [arch=amd64] https://packages.microsoft.com/ubuntu/26.04/prod resolute main'), 'the one that answered 403').is.false;
    expect(ours.test('deb [arch=amd64] https://dl.google.com/linux/chrome/deb/ stable main')).is.false;
    const parsed = spawnSync('bash', ['-n'], {input: script, encoding: 'utf8'});
    if (parsed.error === undefined) {
      expect(parsed.stderr, 'the script parses').to.eq('');
    }
  });

  // (The script is run for real on a made-up machine; a desktop with no bash has the runner's word for it.)
  const walked = spawnSync('bash', ['-c', 'exit 0']).status === 0 ? it : it.skip;
  /** What stands in the machine's `sources.list.d` after the script, by file name. */
  const listsAfter = (files: Record<string, string>, mainList = '# the sources live in sources.list.d\n'): Record<string, string> => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apt-'));
    try {
      fs.mkdirSync(path.join(dir, 'sources.list.d'));
      fs.writeFileSync(path.join(dir, 'sources.list'), mainList);
      fs.writeFileSync(path.join(dir, 'os-release'), 'NAME="Ubuntu"\nVERSION_CODENAME=resolute\n');
      for (const [name, text] of Object.entries(files)) {
        fs.writeFileSync(path.join(dir, 'sources.list.d', name), text);
      }
      const script = path.join(dir, 'install.sh');
      fs.writeFileSync(script, fs.readFileSync(SCRIPT, 'utf8').replace(/\r\n/g, '\n'));
      const ran = spawnSync('bash', ['install.sh', '--lists-only'], {cwd: dir, encoding: 'utf8', env: {...process.env, APT_ROOT: '.', SUDO: '', OS_RELEASE: './os-release'}});
      expect(ran.status, ran.stderr).to.eq(0);
      return Object.fromEntries(fs.readdirSync(path.join(dir, 'sources.list.d')).map((name) => [name, fs.readFileSync(path.join(dir, 'sources.list.d', name), 'utf8')]));
    } finally {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  };
  const MICROSOFT = 'deb [arch=amd64] https://packages.microsoft.com/ubuntu/26.04/prod resolute main\n';

  walked('a machine that names NO archive of Ubuntu gets one, by the release it says it is (#274)', () => {
    const after = listsAfter({'microsoft-prod.list': MICROSOFT});
    expect(Object.keys(after).sort()).to.deep.eq(['microsoft-prod.list.disabled', 'ubuntu.sources']);
    expect(after['ubuntu.sources']).to.contain('URIs: http://archive.ubuntu.com/ubuntu').and.to.contain('Suites: resolute resolute-updates resolute-security').and.to.contain('Components: main universe');
  }).timeout(30_000);

  walked('CONTROL — a machine with its own lists keeps them as they are, whichever file names the archive', () => {
    const mirrors = 'Types: deb\nURIs: mirror+file:/etc/apt/apt-mirrors.txt\nSuites: resolute\nComponents: main universe\n';
    const whole = listsAfter({'ubuntu.sources': mirrors, 'microsoft-prod.list': MICROSOFT});
    expect(whole).to.deep.eq({'ubuntu.sources': mirrors, 'microsoft-prod.list.disabled': MICROSOFT});
    expect(Object.keys(listsAfter({}, 'deb http://azure.archive.ubuntu.com/ubuntu resolute main universe\n')), 'the old one-file form').to.deep.eq([]);
  }).timeout(30_000);
});
