import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {pathToFileURL} from 'url';
import {TestOfOutput, testOutputName} from '../e2e/testOutputName';

/*
 * EVERY TEST OF A RUN HAS A FILE OF ITS OWN (tests/e2e/testOutputName.ts) — the cause classes and the guards' findings a
 * test files (`causeHarvest.ts`, `consoleTest.ts`) are read as «this run named nothing», so a file that another test
 * writes over is a blind spot with a clean face: 307 of 1,902 e2e tests on f752c8ecd1 (117 tests of
 * `console-parliament-gallery` left 13 files), one profile of a test over another.
 */
type Lib = {
  lastAttempts: (files: ReadonlyArray<Record<string, unknown>>) => Map<string, Record<string, unknown>>,
  repeatOfFileName: (name: string) => number,
};
const report = (): Promise<Lib> => import(pathToFileURL(path.join(__dirname, '..', '..', 'scripts', 'monkey-report.mjs')).href) as Promise<Lib>;

/** A test as Playwright names it: the id is of the WHOLE path (project, describe blocks, title, repeat). */
const test = (title: string, testId: string, over: Partial<TestOfOutput> = {}): TestOfOutput => ({
  file: '/repo/tests/e2e/console-parliament-gallery.spec.ts', title, testId, retry: 0, repeatEachIndex: 0, ...over,
});

describe('a test\'s own output file', () => {
  it('one title under two describe blocks (two profiles of one test) — two files', () => {
    const tv = testOutputName(test('the sitting', 'f00d-aaaa1111bbbb2222'));
    const deck = testOutputName(test('the sitting', 'f00d-cccc3333dddd4444'));
    expect(tv).not.to.eq(deck);
  });

  it('two titles that begin alike for hundreds of characters — two files', () => {
    const long = 'the SITTING: announce, verdict, enactment, reward, the wave, the take, the source inspect, the results '.repeat(3);
    expect(testOutputName(test(`${long}on tv4k`, 'f00d-1111aaaa2222bbbb'))).not.to.eq(testOutputName(test(`${long}on deck`, 'f00d-3333cccc4444dddd')));
  });

  it('two titles that differ in Russian letters alone (every one becomes «-») — two files', () => {
    expect(testOutputName(test('«Фора» платит', 'f00d-5555eeee6666ffff'))).not.to.eq(testOutputName(test('«Мини» платит', 'f00d-7777aaaa8888bbbb')));
  });

  it('a retry and a repeat keep files of their own, and the report still reads the repeat off the name', async () => {
    const lib = await report();
    const id = 'f00d-9999cccc0000dddd';
    const names = [
      testOutputName(test('a walk', id)),
      testOutputName(test('a walk', id, {retry: 1})),
      testOutputName(test('a walk', id, {repeatEachIndex: 3})),
      testOutputName(test('a walk', id, {retry: 1, repeatEachIndex: 3})),
    ];
    expect(new Set(names).size).to.eq(names.length);
    expect(names.map((n) => lib.repeatOfFileName(n))).to.deep.eq([0, 0, 3, 3]);
  });

  it('a name says which spec and which test it is, and stays short enough for a Windows path', () => {
    const name = testOutputName(test('the sitting: announce → verdict', 'f00d-aaaa1111bbbb2222'));
    expect(name).to.match(/^console-parliament-gallery--the-sitting-announce-verdict/);
    expect(testOutputName(test('x'.repeat(400), 'f00d-aaaa1111bbbb2222', {retry: 2, repeatEachIndex: 19})).length).to.be.at.most(175);
  });

  it('the report keeps the two profiles of one test apart, and a retry still replaces its own run', async () => {
    const lib = await report();
    const of = (id: string | undefined, retry: number, mark: string) => ({
      file: 'console-parliament-gallery.spec.ts', title: 'the sitting', retry, repeat: 0, mark, ...(id === undefined ? {} : {id}),
    });
    const kept = (files: ReadonlyArray<Record<string, unknown>>) => [...lib.lastAttempts(files).values()].map((f) => f.mark).sort();
    expect(kept([of('tv', 0, 'tv'), of('deck', 0, 'deck')]), 'two profiles of one test').to.deep.eq(['deck', 'tv']);
    expect(kept([of('tv', 0, 'tv, the first attempt'), of('deck', 0, 'deck'), of('tv', 1, 'tv, the retry')]), 'a retry is its own test\'s')
      .to.deep.eq(['deck', 'tv, the retry']);
    expect(kept([of(undefined, 0, 'the first attempt'), of(undefined, 1, 'the retry')]), 'a file of before the id reads as it always did')
      .to.deep.eq(['the retry']);
  });

  it('nobody in the e2e harness names a test\'s output file any other way', () => {
    const dir = path.join(__dirname, '..', 'e2e');
    const others = fs.readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts') && f !== 'testOutputName.ts')
      .filter((f) => /--\$\{(testInfo|info|test\.info\(\))\.title\}/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
    expect(others, 'files that build their own name from the title').to.deep.eq([]);
    for (const user of ['causeHarvest.ts', 'consoleTest.ts']) {
      expect(fs.readFileSync(path.join(dir, user), 'utf8'), `${user} files by the one rule`).to.contain('testOutputName(testInfo)');
    }
  });
});
