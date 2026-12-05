import {expect} from 'chai';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {pathToFileURL} from 'url';
import {testOutputName} from '../e2e/testOutputName';

/*
 * THE GATE OF THE SCRIPTED E2E SUITE (scripts/ci/e2e-gate.mjs — FREEZE ZERO, stage M ⑦): a green test is not a clean one.
 * Every break a run can have is stood up here on its own and must turn the gate red BY ITS NAME; the clean run beside it
 * must stay green — each was first tried by hand on the real reports of a full run (46387281239) and of a hunt.
 */
type Note = {type: string, description?: string};
type Attempt = {id: string, spec: string, title: string, path: string, project: string, retry: number, status: string, annotations: Array<Note>};
type Shard = {name: string, attempts: Array<Attempt>, skipped: number, cut: boolean};
type Rec = {cls: string, tier: string, title?: string, line?: string};
type RecordFile = {id?: string, retry?: number, spec: string, title: string, from: string, records: Array<Rec>};
type Row = {guard?: string, spec: string, title?: string, cls?: string, max?: number, why: string};
type Baseline = {
  plants: Record<string, {why: string, classes: Array<string>}>,
  guards: Array<Row & {says: Array<string>}>,
  excused: Array<Row>,
};
type Verdict = {
  pass: boolean, reasons: Array<string>, totals: Record<string, number>, planted: Record<string, number>,
  defects: Array<{cls: string, spec: string, retry: number}>, guards: Array<{guard: string, line: string}>, openGates: Array<{cls: string}>,
  noFile: Array<string>, quiet: Record<string, number>,
};
type Lib = {
  GUARDS: Array<string>,
  readShard: (name: string) => {feed: (event: unknown) => void, end: () => Shard},
  shardsOf: (dir: string) => Promise<Array<Shard>>,
  recordFilesOf: (dir: string) => {files: Array<RecordFile>, unreadable: Array<string>},
  classesOfAnnotation: (text: string) => Array<string>,
  findingsOfAnnotation: (text: string) => Array<string> | undefined,
  judgeRun: (run: {shards: Array<Shard>, files: Array<RecordFile>, unreadable: Array<string>}, baseline: Baseline, opts?: {expect?: number}) => Verdict,
  renderGate: (verdict: Verdict) => string,
};

const ROOT = path.join(__dirname, '..', '..');
const gate = (): Promise<Lib> => import(pathToFileURL(path.join(ROOT, 'scripts', 'ci', 'e2e-gate.mjs')).href) as Promise<Lib>;
const committed = (): Baseline => JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'e2e', 'e2eGateBaseline.json'), 'utf8')) as Baseline;

const SPEC = 'console-hand-workspace.spec.ts';
const STALL = 'liveness/stall/unserved/handpick/hand:committed/block:reveal';
const GLIDE = 'wait-graph/ceiling/board-glide:at-target';

const attempt = (id: string, over: Partial<Attempt> = {}): Attempt => ({
  id, spec: SPEC, title: 'a walk', path: `tv4k › a walk`, project: 'chromium', retry: 0, status: 'passed', annotations: [], ...over,
});
const fileOf = (a: Attempt, records: Array<Rec> = []): RecordFile => ({id: a.id, retry: a.retry, spec: a.spec, title: a.title, from: `${a.id}-r${a.retry}.json`, records});
const shard = (attempts: Array<Attempt>, over: Partial<Shard> = {}): Shard => ({name: 'report-1.zip', attempts, skipped: 0, cut: false, ...over});
const PLANTED_ERROR = '[page-error] uncaught: TypeError: Cannot read properties of undefined (reading \'cards\') @ at eval (eval at evaluate';
const BASE: Baseline = {
  plants: {'console-stall-cause.spec.ts': {why: 'stands freezes up on purpose', classes: [STALL]}},
  guards: [
    {guard: 'page-errors', spec: 'console-diagnostics.spec.ts', says: ['(reading \'cards\') @ at eval (eval at evaluate'], why: 'throws on purpose'},
    {guard: 'screen-shadow', spec: 'console-stall-cause.spec.ts', says: ['on screen «nothing» for «projectCard:playFromHand', 'not armed) for «projectCard:playFromHand'], why: 'strands a question'},
  ],
  excused: [{spec: 'console-rail-value-badges.spec.ts', title: 'the Moon', cls: GLIDE, max: 1, why: 'the Moon is frontier'}],
};

describe('the e2e gate on records', () => {
  let lib: Lib;
  before(async () => {
    lib = await gate();
  });
  const judge = (attempts: Array<Attempt>, files: Array<RecordFile>, over: {shards?: Array<Shard>, unreadable?: Array<string>, expect?: number} = {}): Verdict =>
    lib.judgeRun({shards: over.shards ?? [shard(attempts)], files, unreadable: over.unreadable ?? []}, BASE, {expect: over.expect});

  it('a clean run passes — its planned and info records are counted by class and spec, never judged', () => {
    const a = attempt('t1');
    const v = judge([a], [fileOf(a, [{cls: GLIDE, tier: 'planned'}, {cls: 'view/fetch-failed', tier: 'info'}])], {expect: 1});
    expect(v.reasons).to.deep.eq([]);
    expect(v.pass).to.eq(true);
    expect(v.quiet).to.deep.eq({[`planned ${GLIDE}|${SPEC}`]: 1, [`info view/fetch-failed|${SPEC}`]: 1});
    expect(lib.renderGate(v)).to.contain('E2E GATE: pass');
  });

  describe('every attempt has a record file of its own', () => {
    it('an attempt with none is red, by its name', () => {
      const [a, b] = [attempt('t1'), attempt('t2', {path: 'deck › a walk'})];
      const v = judge([a, b], [fileOf(a)]);
      expect(v.pass).to.eq(false);
      expect(v.noFile).to.have.length(1);
      expect(lib.renderGate(v)).to.contain('deck › a walk').and.to.contain('have no record file');
    });

    it('a retry\'s file never stands for its first attempt\'s, nor the other way round', () => {
      const [first, retry] = [attempt('t1', {status: 'failed'}), attempt('t1', {retry: 1})];
      expect(judge([first, retry], [fileOf(first)]).noFile, 'the retry left none').to.have.length(1);
      expect(judge([first, retry], [fileOf(retry)]).noFile, 'the first attempt left none').to.have.length(1);
      expect(judge([first, retry], [fileOf(first), fileOf(retry)]).pass).to.eq(true);
    });

    it('A REPEAT\'S FILE NEVER STANDS FOR ANOTHER\'S: read off the shard\'s own report, every repeat is a test of its own', () => {
      // Playwright's merged JSON files the repeats of one test under ONE id (117 of a hunt's 234 files looked like nobody's).
      const s = lib.readShard('report-1.zip');
      s.feed({method: 'onProject', params: {project: {name: 'chromium', suites: [{title: SPEC, entries: [
        {title: 'tv4k', entries: [{testId: 'f-aaa', title: 'a walk'}, {testId: 'f-bbb', title: 'a walk'}]},
      ]}]}}});
      for (const [testId, result] of [['f-aaa', 'r1'], ['f-bbb', 'r2']]) {
        s.feed({method: 'onTestBegin', params: {testId, result: {id: result, retry: 0}}});
        s.feed({method: 'onTestEnd', params: {test: {testId, annotations: []}, result: {id: result, status: 'passed', annotations: []}}});
      }
      s.feed({method: 'onEnd', params: {result: {status: 'passed'}}});
      const read = s.end();
      expect(read.attempts.map((a) => [a.id, a.spec, a.path])).to.deep.eq([['f-aaa', SPEC, 'tv4k › a walk'], ['f-bbb', SPEC, 'tv4k › a walk']]);
      expect(judge([], [fileOf(read.attempts[0])], {shards: [read]}).noFile, 'the second repeat\'s file is gone').to.have.length(1);
    });

    it('a file with no id, one that can\'t be read, and two files of one attempt are red', () => {
      const a = attempt('t1');
      const noId = {...fileOf(a), id: undefined};
      expect(judge([a], [fileOf(a), noId]).reasons.join()).to.contain('carry no test id');
      expect(judge([a], [fileOf(a)], {unreadable: ['cut.json']}).reasons.join()).to.contain('can\'t be read');
      expect(judge([a], [fileOf(a), {...fileOf(a), from: 'again.json'}]).reasons.join()).to.contain('two record files');
    });

    it('the files are read off the disk by what they say, and a broken one is named', () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-gate-'));
      try {
        const test = {file: `/repo/tests/e2e/${SPEC}`, title: 'a walk', testId: 'f00d-aaaa1111bbbb2222', retry: 1, repeatEachIndex: 0};
        fs.mkdirSync(path.join(dir, 'shard1'));
        fs.writeFileSync(path.join(dir, 'shard1', testOutputName(test)), JSON.stringify({file: SPEC, title: 'a walk', id: test.testId, retry: 1, records: []}));
        fs.writeFileSync(path.join(dir, 'shard1', 'cut.json'), '{"file": "console-hand');
        const {files, unreadable} = lib.recordFilesOf(dir);
        expect(files.map((f) => [f.id, f.retry, f.spec])).to.deep.eq([[test.testId, 1, SPEC]]);
        expect(unreadable).to.deep.eq(['shard1/cut.json']);
      } finally {
        fs.rmSync(dir, {recursive: true, force: true});
      }
    });
  });

  describe('a defect class nobody planted', () => {
    it('is red whether only the file says it or only the annotation does, and counts once when both do', () => {
      const a = attempt('t1');
      const noted = attempt('t1', {annotations: [{type: 'cause-class', description: `${STALL} ×2`}]});
      const inFile = judge([a], [fileOf(a, [{cls: STALL, tier: 'defect', line: 'stall (…)'}])]);
      const inNote = judge([noted], [fileOf(noted)]);
      const both = judge([noted], [fileOf(noted, [{cls: STALL, tier: 'defect'}, {cls: STALL, tier: 'defect'}])]);
      for (const [v, how] of [[inFile, 'the file alone'], [inNote, 'the annotation alone'], [both, 'both']] as const) {
        expect(v.pass, how).to.eq(false);
        expect(v.defects.map((d) => d.cls), how).to.deep.eq([STALL]);
        expect(v.reasons.join(), how).to.contain(STALL);
      }
    });

    it('a class cut short by the annotation\'s bound is the file\'s class, not a second one', () => {
      const a = attempt('t1', {annotations: [{type: 'cause-class', description: `${GLIDE} · ${STALL.slice(0, 30)}`}]});
      const v = judge([a], [fileOf(a, [{cls: GLIDE, tier: 'defect'}, {cls: STALL, tier: 'defect'}])]);
      expect(v.defects.map((d) => d.cls).sort()).to.deep.eq([STALL, GLIDE].sort());
      expect(lib.classesOfAnnotation('a/b ×3 · c/d')).to.deep.eq(['a/b', 'c/d']);
    });

    it('in a file the report does not know (its shard\'s report never came) is red all the same', () => {
      const [a, ghost] = [attempt('t1'), attempt('t9', {title: 'a walk of a lost shard'})];
      expect(judge([a], [fileOf(a), fileOf(ghost, [{cls: STALL, tier: 'defect'}])]).defects.map((d) => d.cls)).to.deep.eq([STALL]);
    });

    it('in a spec that plants it, it is not — the row names the spec AND the class', () => {
      const a = attempt('t1', {spec: 'console-stall-cause.spec.ts', annotations: [{type: 'cause-class', description: STALL}]});
      const v = judge([a], [fileOf(a, [{cls: STALL, tier: 'defect'}])]);
      expect(v.pass).to.eq(true);
      expect(v.planted).to.deep.eq({'console-stall-cause.spec.ts': 1});
    });

    it('a planted class and a FOREIGN one in the same spec: the foreign one alone is red, whichever channel says it', () => {
      const LEAK = 'console-leak-detector/stranded-prompt/colony';
      const spec = 'console-stall-cause.spec.ts';
      const inFile = attempt('t1', {spec});
      const inNote = attempt('t2', {spec, annotations: [{type: 'cause-class', description: `${STALL} · ${LEAK}`}]});
      const both: Array<Rec> = [{cls: STALL, tier: 'defect'}, {cls: LEAK, tier: 'defect'}];
      for (const v of [judge([inFile], [fileOf(inFile, both)]), judge([inNote], [fileOf(inNote)])]) {
        expect(v.defects.map((d) => d.cls)).to.deep.eq([LEAK]);
        expect(v.planted).to.deep.eq({[spec]: 1});
        expect(v.pass).to.eq(false);
      }
    });

    it('an excused one is excused by its spec, its title and its class, and only as often as the row says', () => {
      const moon = attempt('t1', {spec: 'console-rail-value-badges.spec.ts', title: 'the Moon'});
      const mars = attempt('t2', {spec: 'console-rail-value-badges.spec.ts', title: 'Mars'});
      const glide = (n: number): Array<Rec> => Array.from({length: n}, () => ({cls: GLIDE, tier: 'defect'}));
      expect(judge([moon], [fileOf(moon, glide(1))]).pass, 'the row').to.eq(true);
      const twice = judge([moon], [fileOf(moon, glide(2))]);
      expect(twice.defects.map((d) => d.cls), 'more often than the row says').to.deep.eq([GLIDE]);
      expect(lib.renderGate(twice), 'and why').to.contain('excused 1 time(s) at most, and it came 2');
      expect(judge([moon], [fileOf(moon, [{cls: STALL, tier: 'defect'}])]).pass, 'another class').to.eq(false);
      expect(judge([mars], [fileOf(mars, glide(1))]).pass, 'another test').to.eq(false);
    });
  });

  it('a gate that swallowed a press while open is red at ANY tier', () => {
    const a = attempt('t1');
    for (const tier of ['info', 'planned', 'defect']) {
      const v = judge([a], [fileOf(a, [{cls: 'input-absorb/open-gate-viewer-landing', tier}])]);
      expect(v.pass, tier).to.eq(false);
      expect(v.openGates.map((g) => g.cls), tier).to.deep.eq(['input-absorb/open-gate-viewer-landing']);
    }
  });

  describe('the guards\' findings, by the test\'s own annotation', () => {
    it('each kind is red where nobody explains it', () => {
      for (const guard of lib.GUARDS) {
        const a = attempt('t1', {annotations: [{type: guard, description: '1 finding(s): something nobody expected'}]});
        const v = judge([a], [fileOf(a)]);
        expect(v.guards.map((g) => g.guard), guard).to.deep.eq([guard]);
        expect(v.pass, guard).to.eq(false);
      }
    });

    const finding = (guard: string, spec: string, description: string): Verdict => {
      const a = attempt('t1', {spec, annotations: [{type: guard, description}]});
      return judge([a], [fileOf(a)]);
    };

    it('is explained only by a row of its guard and its spec, by the TEXT of the finding — never by a spec that plants defects', () => {
      expect(finding('page-errors', 'console-diagnostics.spec.ts', `1 finding(s): ${PLANTED_ERROR} (:370:30)`).pass, 'the planted error').to.eq(true);
      expect(finding('page-errors', 'console-stall-cause.spec.ts', `1 finding(s): ${PLANTED_ERROR} (:370:30)`).pass, 'the same words in another spec').to.eq(false);
      expect(finding('screen-shadow', 'console-diagnostics.spec.ts', `1 finding(s): ${PLANTED_ERROR}`).pass, 'the same words of another guard').to.eq(false);
      expect(finding('start-shadow', 'console-stall-cause.spec.ts', '1 finding(s): the start stands with nothing to serve').pass, 'a planting spec, no row').to.eq(false);
      expect(finding('screen-shadow', 'console-stall-cause.spec.ts', '2 finding(s): expected «hand», on screen «nothing» for «projectCard:playFromHand#518» · CURE not armed) for «projectCard:playFromHand#518»').pass,
        'both of a row\'s findings').to.eq(true);
    });

    it('a planted finding and a FOREIGN one in ONE annotation: the foreign one alone is red', () => {
      const foreign = '[page-error] uncaught: TypeError: Cannot read properties of undefined (reading \'hand\') @ at main.js:16:1';
      const v = finding('page-errors', 'console-diagnostics.spec.ts', `2 finding(s): ${PLANTED_ERROR} · ${foreign}`);
      expect(v.pass).to.eq(false);
      expect(v.guards.map((g) => g.line)).to.deep.eq([foreign]);
    });

    it('findings that can\'t be told apart are red: more than the annotation shows, or no count at all', () => {
      const errors = (text: string) => finding('page-errors', 'console-diagnostics.spec.ts', text);
      for (const text of [`3 finding(s): ${PLANTED_ERROR} · ${PLANTED_ERROR}`, `1 finding(s): ${PLANTED_ERROR} · ${PLANTED_ERROR}`, PLANTED_ERROR, '']) {
        expect(lib.findingsOfAnnotation(text), text.slice(0, 40)).to.eq(undefined);
        expect(errors(text).pass, text.slice(0, 40)).to.eq(false);
        expect(errors(text).guards[0].line, text.slice(0, 40)).to.contain('can\'t be told apart');
      }
      expect(lib.findingsOfAnnotation('2 finding(s): a · b')).to.deep.eq(['a', 'b']);
    });

    it('a wait\'s finding is judged by its record\'s tier, never by its words: the same line, planned or a defect', () => {
      const a = attempt('t1', {annotations: [{type: 'wait-graph', description: '1 finding(s): «the touchdown of a token in flight» did not come in 1780 ms'}]});
      expect(judge([a], [fileOf(a, [{cls: 'wait-graph/ceiling/transfer:touchdown', tier: 'planned'}])]).pass, 'a planned wait').to.eq(true);
      expect(judge([a], [fileOf(a, [{cls: 'wait-graph/ceiling/transfer:touchdown', tier: 'defect'}])]).pass, 'a defect').to.eq(false);
    });

    it('a guard the harness gains is judged: every finding it files is one of the gate\'s, or a wait\'s', () => {
      const harness = fs.readFileSync(path.join(ROOT, 'tests', 'e2e', 'consoleTest.ts'), 'utf8');
      const filed = [...harness.matchAll(/fileShadowFindings\(testInfo, [A-Z_]+, '([a-z-]+)'/g)].map((m) => m[1]);
      expect(filed, 'the harness files its guards\' findings by this call').to.have.length.above(3);
      expect([...new Set(filed)].filter((kind) => !lib.GUARDS.includes(kind)), 'kinds of finding the gate never reads').to.deep.eq(['wait-graph']);
    });
  });

  it('a shard that was cut off or never came is red — and so is a run in which nothing ran', () => {
    const a = attempt('t1');
    expect(judge([a], [fileOf(a)], {shards: [shard([a], {cut: true})]}).reasons.join(), 'cut off').to.contain('cut off');
    expect(judge([a], [fileOf(a)], {expect: 2}).reasons.join(), 'one is missing').to.contain('2 expected');
    expect(judge([], []).reasons.join(), 'nothing ran').to.contain('nothing to judge');
    const read = lib.readShard('report-2.zip');
    read.feed({method: 'onProject', params: {project: {name: 'chromium', suites: []}}});
    expect(read.end().cut, 'a report with no end').to.eq(true);
  });

  /*
   * THE SHARDS' REPORTS ARE THE `report*.zip` FILES, NEVER AN ATTACHMENT (#259 — e2e 46816266765: one test failed, its retry's
   * trace came along as `all-blobs/resources/<sha>.zip`, the gate unzipped it for a `report.jsonl` it never had, `unzip` exited
   * 11, and the gate gave no verdict). A run with a red test is exactly the run whose verdict must not be lost.
   */
  it('reads only the shards\' report zips: an attachment\'s zip beside them is no report, and a report it can\'t read stays an error', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-gate-blobs-'));
    try {
      fs.mkdirSync(path.join(dir, 'resources'));
      fs.writeFileSync(path.join(dir, 'resources', '8ddefa2503ec92503cdccae0a5c4f92656230d57.zip'), 'a trace, not a report');
      expect(await lib.shardsOf(dir), 'no report zip: no shard, and no error').to.deep.equal([]);
      fs.writeFileSync(path.join(dir, 'report-1.zip'), 'not a zip at all');
      let failed = '';
      try {
        await lib.shardsOf(dir);
      } catch (error) {
        failed = String(error);
      }
      expect(failed, 'a report zip that can\'t be read is still an error, by its name').to.contain('report-1.zip');
    } finally {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });

  it('what leaves the records NOT WHOLE is a list of its own — the filer never reads it off the words', () => {
    const [a, b] = [attempt('t1'), attempt('t2', {annotations: [{type: 'cause-class', description: STALL}]})];
    const v = judge([a, b], [fileOf(a)], {expect: 2}) as Verdict & {notWhole: Array<string>};
    expect(v.notWhole, 'a shard that never came, an attempt with no file').to.have.length(2);
    expect(v.reasons.length, 'and the find beside them').to.eq(3);
    expect(judge([b], [fileOf(b)]) as Verdict & {notWhole: Array<string>}).to.have.property('notWhole').that.deep.eq([]);
  });

  it('a WHOLE run lists the rows it never used — where the excuses can shrink — and it never turns red for them', () => {
    const planter = attempt('t1', {spec: 'console-stall-cause.spec.ts'});
    const unusedOf = (files: Array<RecordFile>, opts: {expect?: number}) =>
      (judge([planter], files, opts) as Verdict & {unused?: Array<string>}).unused;
    const none = unusedOf([fileOf(planter)], {expect: 1});
    expect(none, 'the class, both guards\' words and the Moon').to.have.length(5);
    expect(none?.[0]).to.eq(`plants: console-stall-cause.spec.ts — ${STALL}`);
    expect(unusedOf([fileOf(planter, [{cls: STALL, tier: 'defect'}])], {expect: 1}), 'the class was used').to.have.length(4);
    const whole = judge([planter], [fileOf(planter)], {expect: 1});
    expect(whole.pass, 'never a reason').to.eq(true);
    expect(lib.renderGate(whole)).to.contain('rows this run never used');
    expect(unusedOf([fileOf(planter)], {}), 'a narrowed run says nothing of the rows it could not reach').to.eq(undefined);
  });

  it('a skipped test ran nothing: it owes no file', () => {
    const s = lib.readShard('report-1.zip');
    s.feed({method: 'onProject', params: {project: {name: 'chromium', suites: [{title: SPEC, entries: [{testId: 'f-1', title: 'opt-in'}]}]}}});
    s.feed({method: 'onTestBegin', params: {testId: 'f-1', result: {id: 'r1', retry: 0}}});
    s.feed({method: 'onTestEnd', params: {test: {testId: 'f-1', annotations: []}, result: {id: 'r1', status: 'skipped', annotations: []}}});
    s.feed({method: 'onEnd', params: {result: {status: 'passed'}}});
    const read = s.end();
    expect([read.attempts.length, read.skipped]).to.deep.eq([0, 1]);
  });

  describe('the baseline — the excuses only shrink, and each is of something that is there', () => {
    it('every row names a spec of the suite and says why', () => {
      const b = committed();
      const rows = [...Object.entries(b.plants).map(([spec, row]) => ({spec, ...row})), ...b.guards, ...b.excused];
      for (const row of rows) {
        expect(fs.existsSync(path.join(ROOT, 'tests', 'e2e', row.spec)), `${row.spec} is a spec of the suite`).to.eq(true);
        expect(row.why.length, `${row.spec}: a reason a reader can check`).to.be.above(25);
      }
      for (const row of b.excused) {
        const text = fs.readFileSync(path.join(ROOT, 'tests', 'e2e', row.spec), 'utf8');
        expect(text.includes(row.title ?? ''), `${row.spec}: «${row.title}» is a test of it`).to.eq(true);
      }
    });

    it('no row excuses more than it names: a class whole, a finding by enough of its words, an excuse by its count', () => {
      const b = committed();
      for (const [spec, row] of Object.entries(b.plants)) {
        expect(row.classes, `${spec}: the classes it plants`).to.have.length.above(0);
        expect([...row.classes].sort(), `${spec}: each class once, sorted`).to.deep.eq([...new Set(row.classes)]);
        for (const cls of row.classes) {
          expect(cls.split('/').length, `${spec}: «${cls}» is a whole class, never a family`).to.be.above(1);
          expect(cls, `${spec}: no wildcard`).to.not.match(/[*?]/);
        }
      }
      for (const row of b.guards) {
        expect(lib.GUARDS, `${row.spec}: a guard the gate judges by its words`).to.include(row.guard);
        expect(row.says, `${row.guard} in ${row.spec}: what it says`).to.have.length.above(0);
        for (const words of row.says) {
          expect(words.length, `${row.guard} in ${row.spec}: «${words}» names one finding`).to.be.at.least(20);
        }
      }
    });

    it('the undelivered view\'s stall is planted under every name its spec accepts, and no other', () => {
      // A class names WHO held the view, and the spec takes two answers (`holder: view:(fetch|nobody)`). Both have come in
      // green runs: `fetch` on CI (46540409682), `nobody` on the box (2026-12-01). When each comes is not shown. With one
      // of them in the row, a healthy run is red on the other.
      const text = fs.readFileSync(path.join(ROOT, 'tests', 'e2e', 'console-view-delivery.spec.ts'), 'utf8');
      const names = /holder: view:\(([a-z|]+)\)/.exec(text)?.[1].split('|') ?? [];
      expect(names, 'what the spec asserts').to.have.length.above(1);
      const stalls = committed().plants['console-view-delivery.spec.ts'].classes.filter((cls) => cls.startsWith('liveness/'));
      expect(stalls).to.deep.equal(names.map((name) => `liveness/stall/unserved/none/board/view:${name}`).sort());
    });

    it('it holds no more rows than on the day it was written (2026-11-30)', () => {
      const b = committed();
      expect(Object.keys(b.plants).length, 'specs that plant a defect').to.be.at.most(7);
      // (19 on that day. The 20th is the other name of a stall that was there already: the test above.)
      expect(Object.values(b.plants).reduce((n, row) => n + row.classes.length, 0), 'the classes they plant').to.be.at.most(20);
      expect(b.guards.length, 'guards\' findings caused on purpose').to.be.at.most(7);
      expect(b.guards.reduce((n, row) => n + row.says.length, 0), 'and their words').to.be.at.most(13);
      expect(b.excused.length, 'excused defects').to.be.at.most(1);
    });
  });

  it('CI runs it over every shard\'s report and every record file, and its red is the job\'s', () => {
    const yml = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'playwright-e2e.yml'), 'utf8');
    // (Every attempt's reports and records, each shard's LATEST kept — a run re-run in part is whole: #274.)
    expect(yml).to.contain('pattern: e2e-cause-classes-${{ github.run_id }}-*-shard*');
    expect(yml).to.contain('pattern: blob-report-${{ github.run_id }}-*-shard*');
    expect(yml).to.contain('node scripts/ci/latest-attempt.mjs cause-attempts all-causes');
    expect(yml).to.contain('node scripts/ci/latest-attempt.mjs blob-attempts all-blobs');
    expect(yml).to.match(/node scripts\/ci\/e2e-gate\.mjs all-blobs --records all-causes --shards /);
    const step = yml.slice(yml.indexOf('scripts/ci/e2e-gate.mjs') - 900, yml.indexOf('scripts/ci/e2e-gate.mjs') + 300);
    expect(step, 'a red gate is never swallowed').to.not.contain('continue-on-error').and.to.not.contain('|| true');
  });
});
