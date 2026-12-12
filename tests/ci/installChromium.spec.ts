import {expect} from 'chai';
import * as fs from 'fs';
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
    const keeps = /grep -qE '([^']+)' "\$list"/.exec(script)?.[1];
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
});
