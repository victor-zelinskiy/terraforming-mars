import {expect} from 'chai';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import * as path from 'node:path';

/*
 * THE CENSUS OF THE FAULTS, READ (`scripts/ci/fault-report.mjs`): one finding per class, with every question that named it.
 */
type Walk = {n: number, kind: string, seed: number, step: number, fault: string, end: string, taken: boolean, findings: Array<string>, hands?: boolean};
type Lib = {
  classOf(finding: string, kind: string): string,
  sumFaults(shards: ReadonlyArray<ReadonlyArray<Walk>>): {walks: number, taken: number, clean: number, hands: number, classes: Array<{cls: string, said: string, walks: Array<{n: number, fault: string}>}>},
  notWhole(pass: {expected: number, shards: number, walks: number, planned: number}): string | undefined,
  findingsOf(sum: ReturnType<Lib['sumFaults']>, run: string): Array<{key: string, kind: string, title: string, body: string}>,
};
const script = async (): Promise<Lib> => await import(pathToFileURL(path.resolve(__dirname, '../../scripts/ci/fault-report.mjs')).href) as unknown as Lib;
const walk = (n: number, fault: string, findings: Array<string> = [], more: Partial<Walk> = {}): Walk =>
  ({n, kind: 'card{cards[few:{}],type=card}', seed: 5_000_000 + n, step: 7, fault, end: 'done', taken: true, findings, ...more});

describe('the census of the faults, read', () => {
  it('the night\'s storm is judged over as many whole games as its parts play, and a part\'s range is nobody else\'s', () => {
    const yml = readFileSync(path.resolve(__dirname, '../../.github/workflows/fault-census.yml'), 'utf8').replace(/\r\n/g, '\n');
    const storm = yml.slice(yml.indexOf('\n  storm:'), yml.indexOf('\n  report:'));
    const parts = /part: \[([\d, ]+)\]/.exec(storm)?.[1].split(',').length ?? 0;
    expect(storm, 'two games a part').to.contain('FIRST=$((7000000 + 10 * RUN + 2 * (PART - 1)))').and.to.contain('"$FIRST-$((FIRST + 1))"');
    expect(yml).to.contain(`--gate --expect ${parts * 2} | tee fault-storm.txt`);
    expect(parts * 2, 'ten numbers a run').to.be.at.most(10);
  });

  it('a class is what the judge said; a door and a walk that did not end are told by the question\'s type', async () => {
    const {classOf} = await script();
    expect(classOf('console-leak-detector/stranded-prompt/handselect: [console-leak-detector] STRANDED PROMPT: waitingFor', 'card{x}'))
      .to.equal('console-leak-detector/stranded-prompt/handselect');
    expect(classOf('liveness/stall/unserved/deckselect/hydro:browse/claim:hydro:awaiting: [liveness] stall', 'or{x}'), 'a colon inside a class is its own')
      .to.equal('liveness/stall/unserved/deckselect/hydro:browse/claim:hydro:awaiting');
    expect(classOf('door: card · gen 1 · frames none', 'card{cards[few:{}]}')).to.equal('door/card');
    expect(classOf('walk/capped: frames none', 'or{options}')).to.equal('walk/capped/or');
  });

  it('a part that died on its way is no whole pass: it left a file like any other, with fewer walks than it set out to make', async () => {
    const {notWhole} = await script();
    expect(notWhole({expected: 6, shards: 6, walks: 1431, planned: 1431})).to.equal(undefined);
    expect(notWhole({expected: 6, shards: 6, walks: 999, planned: 1431})).to.equal('432 of 1431 walks were never made');
    expect(notWhole({expected: 6, shards: 5, walks: 1200, planned: 1200})).to.equal('1 shard(s) left nothing');
    expect(notWhole({expected: 1, shards: 1, walks: 0, planned: 0})).to.equal('no walk was made');
  });

  it('two questions of one class are one finding, and it says how to walk the first again', async () => {
    const {sumFaults, findingsOf} = await script();
    const sum = sumFaults([[walk(3, 'network', ['truth/face/Pets: 0 / 2 — here']), walk(4, 'lost')], [walk(5, 'stale', ['truth/face/Pets: 1 / 2 — there', 'door: card · gen 1']), walk(6, 'late', [], {hands: true})]]);
    expect({walks: sum.walks, taken: sum.taken, clean: sum.clean, hands: sum.hands}).to.deep.equal({walks: 4, taken: 4, clean: 2, hands: 1});
    expect(sum.classes.map((row) => [row.cls, row.walks.length])).to.deep.equal([['truth/face/Pets', 2], ['door/card', 1]]);
    const [first] = findingsOf(sum, '12');
    expect(first.key).to.equal('fault-census|truth/face/Pets');
    expect(first.body).to.contain('TM_BOTTLE_FAULTS_RUN=12').and.to.contain('TM_BOTTLE_FAULTS_ONLY=3 TM_BOTTLE_FAULTS_KINDS=network');
    expect(first.body).to.contain('question 5 · `stale`');
  });
});
