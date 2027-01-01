import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {pathToFileURL} from 'url';

/*
 * THE BOTTLE's REPLAYS, A PROCESS A FILE (`scripts/bottle-replays.mjs`): green means every file ran AND said how many
 * tests it ran. The whole suite in one process died of its heap at its 125th test (exit 134, no count) on 2026-11-30 —
 * the end these rules name.
 */
type Count = {passing: number, failing: number, pending: number};
type Result = {file: string, code: number, count: Count | undefined};
type Lib = {
  FLOOR: number,
  bottleFiles: (dir?: string) => Array<string>,
  shardOf: (files: ReadonlyArray<string>, shard: string) => Array<string>,
  countOf: (output: string) => Count | undefined,
  verdictOf: (results: Array<Result>, options: {whole: boolean, floor?: number}) => {passing: number, reasons: Array<string>},
};
const ROOT = path.join(__dirname, '..', '..');
const load = (): Promise<Lib> => import(pathToFileURL(path.join(ROOT, 'scripts', 'bottle-replays.mjs')).href) as Promise<Lib>;
const green = (file: string, passing: number): Result => ({file, code: 0, count: {passing, failing: 0, pending: 0}});

describe('the bottle\'s replays — a process a file, and green means every file ran', () => {
  it('reads mocha\'s own count, colours and all — and none when the process died before it', async () => {
    const {countOf} = await load();
    expect(countOf('\u001b[92m \u001b[0m\u001b[32m 46 passing\u001b[0m\u001b[90m (2m)\u001b[0m\n')).to.deep.eq({passing: 46, failing: 0, pending: 0});
    expect(countOf('  3 passing (27s)\n  2 pending\n  4 failing\n')).to.deep.eq({passing: 3, failing: 4, pending: 2});
    expect(countOf('    ✔ a test\nFATAL ERROR: … JavaScript heap out of memory\n'), 'the heap\'s end').to.eq(undefined);
  });

  it('a process that died is red and says its exit; so are a failing file, a file that collected nothing, an exit with no failure', async () => {
    const {verdictOf} = await load();
    const died = verdictOf([green('a.bottle.ts', 100), {file: 'b.bottle.ts', code: 134, count: undefined}], {whole: false});
    expect(died.passing, 'what the others passed still counts').to.eq(100);
    expect(died.reasons.join(' ')).to.contain('b.bottle.ts').and.to.contain('134');
    expect(verdictOf([{file: 'c', code: 1, count: {passing: 5, failing: 2, pending: 0}}], {whole: false}).reasons.join(' ')).to.contain('2 failing');
    expect(verdictOf([{file: 'd', code: 0, count: {passing: 0, failing: 0, pending: 0}}], {whole: false}).reasons.join(' ')).to.contain('collected nothing');
    expect(verdictOf([{file: 'e', code: 7, count: {passing: 5, failing: 0, pending: 0}}], {whole: false}).reasons).to.have.length(1);
    expect(verdictOf([{file: 'opt-in', code: 0, count: {passing: 0, failing: 0, pending: 1}}], {whole: false}).reasons,
      'an opt-in file (the monkey, the autopilot) stands skipped').to.deep.eq([]);
  });

  it('the floor holds over the whole set, never over a slice; and no file at all is red', async () => {
    const {verdictOf, FLOOR} = await load();
    expect(verdictOf([green('a', FLOOR - 1)], {whole: true}).reasons.join(' ')).to.contain('floor');
    expect(verdictOf([green('a', FLOOR)], {whole: true}).reasons).to.deep.eq([]);
    expect(verdictOf([green('a', 1)], {whole: false}).reasons, 'a slice says nothing of the floor').to.deep.eq([]);
    expect(verdictOf([], {whole: false}).reasons).to.have.length(1);
  });

  it('the parts of a cut pass are every file, each once; a part that is none of them is refused', async () => {
    const {bottleFiles, shardOf} = await load();
    const files = bottleFiles();
    const parts = [1, 2, 3, 4, 5].map((i) => shardOf(files, `${i}/5`));
    expect(parts.flat().sort()).to.deep.eq([...files].sort());
    expect(Math.max(...parts.map((part) => part.length)) - Math.min(...parts.map((part) => part.length))).to.be.at.most(1);
    for (const wrong of ['0/5', '6/5', '2', 'x/5']) {
      expect(() => shardOf(files, wrong), wrong).to.throw('a part is');
    }
    // The gate on CI runs all five, and no walk waits for them.
    const gate = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'freeze-gate.yml'), 'utf8');
    expect(gate).to.contain('part: [1, 2, 3, 4, 5]').and.to.contain('--shard ${{ matrix.part }}/5').and.to.contain('needs: [replays, gate]');
  });

  it('every replay file of the folder is run, and both doors run them through this script', async () => {
    const {bottleFiles} = await load();
    const onDisk = fs.readdirSync(path.join(ROOT, 'tests', 'client', 'bottle')).filter((name) => name.endsWith('.bottle.ts'));
    expect(bottleFiles()).to.have.members(onDisk);
    expect(onDisk.length).to.be.greaterThan(10);
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {scripts: Record<string, string>};
    expect(pkg.scripts['test:bottle']).to.eq('node scripts/bottle-replays.mjs');
    expect(fs.readFileSync(path.join(ROOT, 'scripts', 'freeze-gate.mjs'), 'utf8')).to.contain('\'bottle-replays.mjs\'')
      .and.not.to.contain('tests/client/bottle/*.bottle.ts');
  });
});
