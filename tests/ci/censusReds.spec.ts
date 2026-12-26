import {expect} from 'chai';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {pathToFileURL} from 'url';

type File = {file?: string, title: string, id?: string, project?: string, retry?: number, repeat?: number, status: string, said?: string};
type Reds = {tests: number, failed: ReadonlyArray<File>, flaky: ReadonlyArray<File>};
type Module = {redsOf(dirs: ReadonlyArray<string>): Reds, wordsOf(reds: Reds): string};

describe('censusReds — what went red under a census is said by its report', () => {
  let module: Module;
  let dir: string;
  before(async () => {
    module = await import(pathToFileURL(path.resolve('scripts/ci/censusReds.mjs')).href) as Module;
  });
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'census-reds-'));
  });
  afterEach(() => {
    fs.rmSync(dir, {recursive: true, force: true});
  });
  const write = (name: string, file: unknown) => fs.writeFileSync(path.join(dir, name), typeof file === 'string' ? file : JSON.stringify(file));

  it('a red test is named with its first words; a test green on its retry is flaky; a torn file is no census', () => {
    write('a.json', {file: 'g.spec.ts', title: 'the question 85', id: 'a', project: 'chromium', retry: 0, status: 'failed', said: 'Error: LIVENESS STALL'});
    write('b-0.json', {file: 'g.spec.ts', title: 'the question 12', id: 'b', project: 'chromium', retry: 0, status: 'failed', said: 'Error: once'});
    write('b-1.json', {file: 'g.spec.ts', title: 'the question 12', id: 'b', project: 'chromium', retry: 1, status: 'passed'});
    write('c.json', {file: 'g.spec.ts', title: 'the question 13', id: 'c', project: 'chromium', retry: 0, status: 'timedOut'});
    write('d.json', {file: 'g.spec.ts', title: 'skipped', id: 'd', project: 'chromium', retry: 0, status: 'skipped'});
    write('torn.json', '{');
    write('map.json', {map: true});
    const reds = module.redsOf([dir]);
    expect([reds.tests, reds.failed.map((f) => f.title), reds.flaky.map((f) => f.title)]).to.deep.eq([4, ['the question 85', 'the question 13'], ['the question 12']]);
    expect(module.wordsOf(reds)).to.contain('2 of 4 tests (and 1 green on a retry)').and.to.contain('g.spec.ts › the question 85\n      Error: LIVENESS STALL');
  });

  it('nothing red is said too', () => {
    write('a.json', {file: 'g.spec.ts', title: 'x', id: 'a', status: 'passed'});
    expect(module.wordsOf(module.redsOf([dir]))).to.match(/^RED UNDER THE CENSUS: 0 of 1 tests/);
  });
});
