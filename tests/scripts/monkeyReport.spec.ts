import {expect} from 'chai';
import {spawnSync} from 'node:child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {pathToFileURL} from 'url';

/*
 * THE MONKEY'S REPORT (scripts/monkey-report.mjs — docs/claude/console/freeze-zero/PLAN.md §3.3, §5): a run summed BY
 * CAUSE CLASS from the files every e2e test writes (`tests/e2e/causeHarvest.ts`), compared with an earlier run, and
 * judged by the bar's gate — no episode left uncured, no NEW defect class.
 */
type Episode = {outcome: string, stoodS: number, cure: string, nets: Array<{cls: string, tier: string, n: number}>};
type Rec = {cls: string, shape: string, tier: string, family: string, page: number, count: number, lines: number, atMs: number, title: string, dims: Record<string, string>, episode?: Episode};
type File = {file: string, title: string, retry: number, repeat?: number, status?: string, monkey?: {seed: string, presses: number, fixture?: string}, records: Array<Rec>, autopilot?: Pilot};
type ClassRow = {tier: string, shape: string, tests: number, records: number, lines: number, inGame: {records: number, lines: number, titles: {records: string, lines: string}}, outcomes: Record<string, number>, worstStoodS: number, first?: {file: string, title: string, seed?: string}};
type Report = {
  owner?: {verdicts: Record<string, number>, spans?: Record<string, {n: number, ms: number, max: number, tables: Array<string>}>, walks?: number, looks?: number, rows?: object, open?: object, disagreements?: Array<never>},
  autopilot?: Whole,
  totals: {tests: number, walks: number, presses: number, records: number, defects: number, episodes: number, notCured: number, outcomes: Record<string, number>},
  classes: Record<string, ClassRow>,
  nets: Record<string, {tier: string, records: number, lines: number, tests: number, per1000Presses: number | null}>,
};
type Diff = {newClasses: Array<string>, goneClasses: Array<string>, kept: Array<string>, newOnTables?: Array<{cls: string, tables: Array<string>, known: Array<string>}>,
  retiered?: Array<{cls: string, tier: string}>, overCount?: Array<{cls: string, count: number, max: number}>};
/** A baseline's row (the freeze gate's `first: 'seed:table'`, the autopilot's `games`) — not a report's: handed over as one. */
const baselineOf = (classes: Record<string, object>): Report => ({classes} as unknown as Report);
type Lib = {
  aggregateCauseFiles: (files: Array<File>) => Report,
  compareReports: (now: Report, before: Report | undefined) => Diff,
  gateVerdict: (report: Report, diff?: Diff, opts?: {zero?: boolean, expect?: number}) => {pass: boolean, reasons: Array<string>},
  tablesAsked: (dir: string, only?: string, menus?: Array<string>) => Array<string>,
  tablesOfPart: (tables: Array<string>, part: string) => Array<string>,
  tablesNotWalked: (files: Array<File>, tables: Array<string>, repeat?: number) => Array<string>,
  beatLawBroken: (report: Pick<Report, 'owner'>) => Array<[string, number, number, Array<string>]>,
  BEAT_LAW_QUIET_MS: number,
  renderOwner: (owner: Report['owner']) => string,
  renderReport: (report: Report, diff?: Diff) => string,
  shapeOfClass: (cls: string) => string,
  repeatOfFileName: (name: string) => number,
  aggregateAutopilot: (files: Array<File>) => Whole | undefined,
  renderAutopilot: (whole: Whole | undefined) => string,
  inputTypesReach: (declared: Array<string>, sources: Array<{file: string, text: string}>, replaced: Array<string>) =>
    {reachable: Array<string>, excluded: Array<{type: string, why: string}>},
};
type Pilot = {end: string, generation: number, phase: string, presses: number, byUi: Record<string, number>, byApi: Record<string, number>, passes: {ui: number, api: number}, tookMs: number, rebuilds?: number, doors?: Array<string>,
  cards?: Array<string | {name: string, by: string}>};
type Whole = {games: number, finished: number, capped: Array<string>, stuck: Array<string>, rebuilds: number, presses: number, byUi: number, byApi: number, passes: {ui: number, api: number}, playMin: number, doors: Array<{where: string, n: number, games: number}>,
  cards: Array<{name: string, games: number, walked: number, door: number, fixture: number, unknown: number}>};

const ROOT = path.join(__dirname, '..', '..');
const load = (): Promise<Lib> => import(pathToFileURL(path.join(ROOT, 'scripts', 'monkey-report.mjs')).href) as Promise<Lib>;

const rec = (cls: string, tier: string, episode?: Episode): Rec => ({
  cls, shape: cls.split('/').slice(0, 2).join('/'), tier, family: cls.split('/')[0], page: 0, count: 1, lines: episode === undefined ? 1 : 3,
  atMs: 1_000, title: 'a line', dims: {}, ...(episode !== undefined ? {episode} : {}),
});
const STALL = 'liveness/stall/unserved/handpick/hand:committed/block:reveal';
const CEILING = 'wait-graph/ceiling/remote-placement:watchable-board';
const walk = (fixture: string, records: Array<Rec>, retry = 0): File => ({
  file: 'console-monkey.spec.ts', title: `monkey · ${fixture}`, retry, monkey: {seed: `s:${fixture}`, presses: 100}, records,
});

describe('the monkey\'s report — a run summed by cause class', () => {
  // THE WORST GAME of a class (`inGame` — what the blind ledger judges each game by). The ledger's own tests hand it a
  // ready one, so the COUNTING is pinned here: two deliberate breaks of it stood with every test green (2026-11-30).
  describe('the worst game of a class', () => {
    const lines = (r: Rec, n: number): Rec => ({...r, lines: n});
    const INNER = 'presentation-ledger/story-degraded-by/board-beat-park';
    const held = (n: number): Episode => ({outcome: 'healed', stoodS: 14, cure: 'x', nets: [{cls: INNER, tier: 'info', n}]});

    it('is ONE game\'s count, never the sum over games', async () => {
      const {aggregateCauseFiles} = await load();
      const report = aggregateCauseFiles([
        walk('a', [rec(CEILING, 'planned'), lines(rec(CEILING, 'planned'), 4)]),
        walk('b', [rec(CEILING, 'planned'), rec(CEILING, 'planned')]),
        walk('c', [lines(rec(CEILING, 'planned'), 3)]),
      ]);
      expect(report.classes[CEILING], 'the pass').to.deep.include({records: 5, lines: 10});
      expect(report.classes[CEILING].inGame, 'its worst game: 2 records, 5 lines').to.deep.include({records: 2, lines: 5});
    });

    it('each measure names ITS OWN worst game: the most records is not the most lines', async () => {
      const {aggregateCauseFiles} = await load();
      const report = aggregateCauseFiles([
        walk('many-records', Array.from({length: 6}, () => rec(CEILING, 'planned'))),
        walk('one-loop', [lines(rec(CEILING, 'planned'), 9)]),
      ]);
      expect(report.classes[CEILING].inGame).to.deep.eq({
        records: 6, lines: 9, titles: {records: 'monkey · many-records', lines: 'monkey · one-loop'},
      });
    });

    it('counts what spoke INSIDE an episode too — a class named nowhere else, and beside its own records', async () => {
      const {aggregateCauseFiles} = await load();
      const alone = aggregateCauseFiles([walk('a', [rec(STALL, 'defect', held(4))])]);
      expect(alone.classes[INNER].inGame).to.deep.include({records: 1, lines: 4});
      const beside = aggregateCauseFiles([
        walk('a', [rec(INNER, 'info')]),
        walk('b', [lines(rec(INNER, 'info'), 2), rec(STALL, 'defect', held(4))]),
      ]);
      expect(beside.classes[INNER].inGame).to.deep.eq({records: 2, lines: 6, titles: {records: 'monkey · b', lines: 'monkey · b'}});
    });
  });

  it('counts classes by tier, walks and presses — and what spoke inside an episode under its own class', async () => {
    const {aggregateCauseFiles} = await load();
    const report = aggregateCauseFiles([
      walk('a', [rec(STALL, 'defect', {outcome: 'healed', stoodS: 14, cure: 'presentation-ledger', nets: [{cls: 'presentation-ledger/story-degraded-by/board-beat-park', tier: 'info', n: 2}]}), rec(CEILING, 'planned')]),
      walk('b', [rec(CEILING, 'planned'), rec(CEILING, 'planned')]),
      walk('c', []),
    ]);
    expect(report.totals).to.deep.include({tests: 3, walks: 3, presses: 300, records: 4, defects: 1, episodes: 1, notCured: 0});
    expect(report.classes[STALL]).to.deep.include({tier: 'defect', tests: 1, records: 1, worstStoodS: 14});
    expect(report.classes[STALL].outcomes).to.deep.eq({healed: 1});
    expect(report.classes[STALL].first).to.deep.include({title: 'monkey · a', seed: 's:a'});
    expect(report.classes[CEILING]).to.deep.include({tier: 'planned', tests: 2, records: 3});
    expect(report.classes['presentation-ledger/story-degraded-by/board-beat-park'], 'the echo inside the episode fired too').to.deep.include({tier: 'info', records: 1, lines: 2});
    expect(report.nets['wait-graph/ceiling']).to.deep.include({records: 3, per1000Presses: 10});
    expect(report.nets['liveness/stall'].per1000Presses).to.eq(3.33);
  });

  it('A CLASS IS AS BAD AS ITS WORST RECORD: a defect behind a planned record of the same class is named, gated and re-runnable', async () => {
    const {aggregateCauseFiles, compareReports, gateVerdict, renderReport} = await load();
    // One class, read at two tiers by who owned the wait (`shapes.ts` story-due) — the planned one is met FIRST.
    const PARK = 'presentation-ledger/story-due/board-beat-park';
    const report = aggregateCauseFiles([
      walk('a-covered-by-the-player', [rec(PARK, 'planned')]),
      walk('b-seen-and-not-told', [rec(PARK, 'defect')]),
      walk('c-covered-again', [rec(PARK, 'planned')]),
    ]);
    expect(report.totals.defects).to.eq(1);
    expect(report.classes[PARK]).to.deep.include({tier: 'defect', tests: 3, records: 3});
    expect((report.classes[PARK] as unknown as {tiers: Record<string, number>}).tiers).to.deep.eq({planned: 2, defect: 1});
    expect(report.classes[PARK].first, 'the record to re-run is the DEFECT, never the first one met').to.deep.include({title: 'monkey · b-seen-and-not-told', seed: 's:b-seen-and-not-told'});
    expect(report.nets['presentation-ledger/story-due'].tier).to.eq('defect');
    const before = aggregateCauseFiles([walk('a-covered-by-the-player', [rec(PARK, 'planned')])]);
    const diff = compareReports(report, before);
    expect(diff.newClasses, 'the earlier run held it as a planned wait only').to.deep.eq([PARK]);
    expect(gateVerdict(report, diff).pass).to.eq(false);
    const text = renderReport(report, diff);
    expect(text).to.contain('── DEFECT classes (1) ──');
    expect(text).to.contain(`${PARK}   {planned 2, defect 1}`);
    expect(text).to.contain('seed s:b-seen-and-not-told');
    // …and an episode's inner net raises a class the same way.
    const inner = aggregateCauseFiles([
      walk('a', [rec(CEILING, 'planned')]),
      walk('b', [rec(STALL, 'defect', {outcome: 'healed', stoodS: 9, cure: 'x', nets: [{cls: CEILING, tier: 'defect', n: 1}]})]),
    ]);
    expect(inner.classes[CEILING].tier).to.eq('defect');
  });

  it('a retried test counts by its LAST run', async () => {
    const {aggregateCauseFiles} = await load();
    const report = aggregateCauseFiles([
      walk('a', [rec(STALL, 'defect', {outcome: 'test-ended', stoodS: 30, cure: '', nets: []})], 0),
      walk('a', [], 1),
    ]);
    expect(report.totals).to.deep.include({tests: 1, walks: 1, presses: 100, records: 0, notCured: 0});
  });

  /*
   * EVERY RUN OF A REPEATED TEST IS JUDGED (stage M — CI's Monkey 46320192470, the proof run of a cure: one table ×16).
   * Twelve of the sixteen walks filed `console-leak-detector/stranded-prompt/projectcard` and the report said «1 walk(s),
   * records 0 · of them defects 0»: the harvest files each repeat apart, the report keyed them by file and title and kept
   * one. A proof by repeats read CLEAN over a live defect. A retry replaces the earlier attempt of ITS OWN run only.
   */
  describe('EVERY RUN OF A REPEATED TEST IS JUDGED — a repeat is a run of its own, never a retry of another', () => {
    const STRANDED = 'console-leak-detector/stranded-prompt/projectcard';
    const run = (repeat: number, records: Array<Rec>, retry = 0): File => ({...walk('field-start-deploy-leave', records, retry), repeat});
    const sixteen = (): Array<File> => Array.from({length: 16}, (_, i) => run(i, i % 4 === 0 ? [] : [rec(STRANDED, 'defect')]));

    it('the field\'s run: sixteen walks of one table, twelve with the defect — all counted, in any order of the files, and the gate refuses them', async () => {
      const {aggregateCauseFiles, compareReports, gateVerdict} = await load();
      for (const files of [sixteen(), sixteen().reverse()]) {
        const report = aggregateCauseFiles(files);
        expect(report.totals).to.deep.include({tests: 16, walks: 16, presses: 1600, records: 12, defects: 12});
        expect(report.classes[STRANDED]).to.deep.include({tests: 12, records: 12, tier: 'defect'});
        const diff = compareReports(report, aggregateCauseFiles([]));
        expect(diff.newClasses).to.deep.eq([STRANDED]);
        expect(gateVerdict(report, diff).pass, 'a proof by repeats over a live defect is red').to.eq(false);
      }
    });

    it('a retry replaces the earlier attempt of its OWN repeat and of no other', async () => {
      const {aggregateCauseFiles} = await load();
      const report = aggregateCauseFiles([run(0, [rec(STRANDED, 'defect')]), run(1, [rec(STRANDED, 'defect')]), run(1, [], 1)]);
      expect(report.totals).to.deep.include({tests: 2, walks: 2, records: 1, defects: 1});
    });

    it('the whole games are counted by run: two runs of one game, one of them stuck', async () => {
      const {aggregateAutopilot} = await load();
      const game = (repeat: number, end: string): File => ({
        ...run(repeat, []), file: 'console-autopilot.spec.ts', title: 'autopilot · game 7',
        autopilot: {end, generation: 12, phase: 'end', presses: 900, byUi: {card: 20}, byApi: {}, passes: {ui: 13, api: 0}, tookMs: 600_000, rebuilds: 0},
      });
      for (const files of [[game(0, 'stuck'), game(1, 'finished')], [game(1, 'finished'), game(0, 'stuck')]]) {
        const whole = aggregateAutopilot(files) as Whole;
        expect({games: whole.games, finished: whole.finished, stuck: whole.stuck.length}).to.deep.eq({games: 2, finished: 1, stuck: 1});
      }
    });

    it('a file that says no repeat is read by its NAME (`-r<retry>-x<repeat>.json` — an artifact filed before the field)', async () => {
      const {repeatOfFileName} = await load();
      expect(repeatOfFileName('console-monkey--monkey-field-start-deploy-leave-r0-x12.json')).to.eq(12);
      expect(repeatOfFileName('console-monkey--monkey-field-start-deploy-leave-r0.json')).to.eq(0);
      expect(repeatOfFileName('console-monkey--monkey-the-x9-table-r1.json'), 'an `-x9` inside the title is no repeat').to.eq(0);
    });

    it('ONE RULE FOR EVERY SECTION: the report keys a run in one place, and no section keeps a key of its own', () => {
      const source = fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'monkey-report.mjs'), 'utf8');
      expect(source.match(/::\$\{f\.title\}/g) ?? [], 'one key, in `lastAttempts`').to.have.length(1);
      expect(source.match(/= lastAttempts\(/g) ?? [], 'the records, the stories and the whole games read it').to.have.length(3);
    });

    it('the WRITER says which run a file is — by its field and by its name — in every file a repeated test leaves', () => {
      const harvest = fs.readFileSync(path.join(__dirname, '..', 'e2e', 'causeHarvest.ts'), 'utf8');
      expect(harvest).to.contain('repeat: testInfo.repeatEachIndex');
      // Every file named by its retry alone is overwritten by the next repeat: the evidence of all but the last is lost.
      for (const name of ['causeHarvest.ts', 'consoleTest.ts']) {
        const text = fs.readFileSync(path.join(__dirname, '..', 'e2e', name), 'utf8');
        expect(text.match(/-r\$\{testInfo\.retry\}\.json/g) ?? [], `${name}: a file named by its retry alone`).to.deep.eq([]);
      }
    });
  });

  it('A CLASS THAT DROPPED A TIER IS RE-TIERED, NEVER «GONE» (stage M ③): gone means the run names it no more', async () => {
    const {aggregateCauseFiles, compareReports, renderReport} = await load();
    // (CI 46775452314: `summary-tiles-unmeasured` printed «gone» while the bottle filed it fifteen times at info.)
    const CLS = 'invariant/broken/console-start:summary-tiles-unmeasured';
    const before = baselineOf({[CLS]: {tier: 'defect', games: 1, why: 'a real browser did not name it'}});
    const now = aggregateCauseFiles([walk('game-1', [rec(CLS, 'info')])]);
    const diff = compareReports(now, before);
    expect(diff.goneClasses, 'still named — at another tier').to.deep.eq([]);
    expect(diff.retiered).to.deep.eq([{cls: CLS, tier: 'info'}]);
    expect(renderReport(now, diff)).to.contain(`re-tiered  ${CLS} (now info)`);
    // The control: a class the run names no more IS gone.
    const silent = aggregateCauseFiles([walk('game-1', [])]);
    expect(compareReports(silent, before)).to.deep.include({goneClasses: [CLS], retiered: []});
  });

  it('AN EXCUSED ROW THAT DECLARES ITS COUNT IS HELD TO IT (stage M ③): more games than its `max` fail the gate by name', async () => {
    const {aggregateCauseFiles, compareReports, gateVerdict} = await load();
    const CLS = 'presentation-ledger/story-due/board-beat-park';
    const held = baselineOf({[CLS]: {tier: 'defect', games: 2, max: 2, why: 'a real browser did not name it'}});
    const named = (games: number) => aggregateCauseFiles(Array.from({length: games}, (_, i) => walk(`game-${i}`, [rec(CLS, 'defect')])));
    expect(gateVerdict(named(2), compareReports(named(2), held)).pass, 'within its count').to.eq(true);
    const over = compareReports(named(3), held);
    expect(over.overCount).to.deep.eq([{cls: CLS, count: 3, max: 2}]);
    const verdict = gateVerdict(named(3), over);
    expect(verdict.pass).to.eq(false);
    expect(verdict.reasons.join('\n')).to.contain(`${CLS}: 3 game(s), over its max 2`);
    // The control: a row that declares no count is judged by its name alone, as before.
    const unheld = baselineOf({[CLS]: {tier: 'defect', games: 2, why: 'a real browser did not name it'}});
    expect(compareReports(named(3), unheld).overCount).to.deep.eq([]);
  });

  it('A KNOWN CLASS ON A TABLE ITS ROW DOES NOT NAME IS NEW (#257): a baseline row speaks for the tables it names, never for the others', async () => {
    const {aggregateCauseFiles, compareReports, gateVerdict, renderReport} = await load();
    // The freeze gate 46758739040: the Reds' overdue discard, known on `red-lawyers` (seed fz0) for the bottle's missing layout, named on
    // `reprocessing-plant-locked`, and the gate passed — it compared the class's NAME alone.
    const REDS = 'mandatory-gate/overdue/task:card-select-$n-cards-to-discard-reds';
    const baseline = baselineOf({[REDS]: {tier: 'defect', tables: 1, first: 'fz0:red-lawyers', why: 'the bottle has no layout to measure'}});
    const there = aggregateCauseFiles([walk('red-lawyers', [rec(REDS, 'defect')])]);
    expect((there.classes[REDS] as unknown as {onTables: Array<string>}).onTables, 'the report says which tables named a defect class').to.deep.eq(['red-lawyers']);
    const same = compareReports(there, baseline);
    expect(same).to.deep.include({newClasses: [], kept: [REDS], newOnTables: []});
    expect(gateVerdict(there, same).pass, 'the class on the very table its row names').to.eq(true);

    const elsewhere = aggregateCauseFiles([walk('red-lawyers', [rec(REDS, 'defect')]), walk('reprocessing-plant-locked', [rec(REDS, 'defect')])]);
    const diff = compareReports(elsewhere, baseline);
    expect(diff.newClasses, 'the class itself is known').to.deep.eq([]);
    expect(diff.newOnTables).to.deep.eq([{cls: REDS, tables: ['reprocessing-plant-locked'], known: ['red-lawyers']}]);
    const verdict = gateVerdict(elsewhere, diff);
    expect(verdict.pass).to.eq(false);
    expect(verdict.reasons.join('\n')).to.contain(`${REDS} on reprocessing-plant-locked`);
    expect(renderReport(elsewhere, diff)).to.contain(`${REDS} — on a table its row doesn't name: reprocessing-plant-locked`);

    // An earlier REPORT speaks with its own list; a row that knows only its first table of several says nothing about the others.
    expect(compareReports(elsewhere, elsewhere).newOnTables, 'the same report').to.deep.eq([]);
    const vague = baselineOf({[REDS]: {tier: 'defect', tables: 3, first: 'fz0:red-lawyers', why: ''}});
    expect(compareReports(elsewhere, vague).newOnTables, 'three tables, one named: the others are not known').to.deep.eq([]);
    // A whole GAME of the autopilot is no table: its class is judged by its name, as before.
    const game = {...walk('game-12', [rec(REDS, 'defect')]), monkey: {seed: 'ap0:12', presses: 100, fixture: 'game-12', mode: 'autopilot'}};
    const games = aggregateCauseFiles([game as never]);
    expect((games.classes[REDS] as unknown as {onTables?: Array<string>}).onTables ?? [], 'no table is read off a game').to.deep.eq([]);
    expect(compareReports(games, baselineOf({[REDS]: {tier: 'defect', games: 1, first: 'ap0:3', why: ''}})).newOnTables).to.deep.eq([]);
  });

  it('THE GATE: an episode never cured fails it; a NEW defect class against the earlier run fails it; a planned wait never does', async () => {
    const {aggregateCauseFiles, compareReports, gateVerdict, renderReport} = await load();
    const before = aggregateCauseFiles([walk('a', [rec(STALL, 'defect', {outcome: 'healed', stoodS: 12, cure: 'x', nets: []})])]);
    const same = aggregateCauseFiles([walk('a', [rec(STALL, 'defect', {outcome: 'healed', stoodS: 11, cure: 'x', nets: []}), rec(CEILING, 'planned')])]);
    const diffSame = compareReports(same, before);
    expect(diffSame).to.deep.eq({newClasses: [], goneClasses: [], retiered: [], kept: [STALL], overCount: [], newOnTables: []});
    expect(gateVerdict(same, diffSame).pass, 'the same defect class, healed, and a new PLANNED wait').to.eq(true);

    const fresh = aggregateCauseFiles([walk('a', [rec('wait-graph/dead-end/question:card', 'defect')])]);
    const diffFresh = compareReports(fresh, before);
    expect(diffFresh.newClasses).to.deep.eq(['wait-graph/dead-end/question:card']);
    expect(diffFresh.goneClasses).to.deep.eq([STALL]);
    expect(gateVerdict(fresh, diffFresh)).to.deep.include({pass: false});

    const stuck = aggregateCauseFiles([walk('a', [rec(STALL, 'defect', {outcome: 'reload', stoodS: 40, cure: '', nets: []})])]);
    const verdict = gateVerdict(stuck, compareReports(stuck, before));
    expect(verdict.pass).to.eq(false);
    expect(verdict.reasons[0]).to.eq('1 episode(s) were never cured');
    const text = renderReport(stuck, compareReports(stuck, before));
    expect(text).to.contain('NEVER CURED 1');
    expect(text).to.contain(STALL);
    expect(text).to.contain('seed s:a');
  });

  it('THE GATE holds the ONE-OWNER LAW at zero: a press on another rung, a surface beside the answer, a latch — each fails it by name', async () => {
    const {aggregateCauseFiles, gateVerdict} = await load();
    const clean = aggregateCauseFiles([walk('a', [])]);
    // (No walk carried the measure: nothing to hold.)
    expect(gateVerdict(clean).pass).to.eq(true);
    // The measure at zero where it counts — agreement, holds, the player's own looks and beats are no breach.
    expect(gateVerdict({...clean, owner: {verdicts: {'agree': 40, 'held': 60, 'pad-agree': 9, 'pad-held': 30, 'pad-look': 4, 'band-agree': 9, 'band-above': 5, 'band-fallback': 2, 'bar-agree': 40, 'bar-look': 3, 'bar-beat': 1, 'flag-agree': 40, 'edge-agree': 100, 'unsettled': 1}}}).pass).to.eq(true);
    const broken = gateVerdict({...clean, owner: {verdicts: {'agree': 40, 'bar-APART': 3, 'flag-EXTRA': 1, 'edge-LATCH': 2}}});
    expect(broken.pass).to.eq(false);
    expect(broken.reasons.map((r) => r.split(':')[0])).to.deep.eq([
      'the one-owner law — bar-APART ×3', 'the one-owner law — flag-EXTRA ×1', 'the one-owner law — edge-LATCH ×2',
    ]);
  });

  /*
   * THE BEAT LAW (FREEZE ZERO, stage 3): a transient beat with nothing in flight under it, past the doors' own bar, is
   * a stall or a pause nobody declared — three stood on healthy tables when the track first read honestly. A beat that
   * is BUSY however long, and a quiet hand-off of a few frames, are no breach.
   */
  it('THE GATE holds the BEAT LAW at zero: a beat that stood quiet past the bar fails it by name — a busy beat and a hand-off never do', async () => {
    const {aggregateCauseFiles, gateVerdict, beatLawBroken, renderOwner, BEAT_LAW_QUIET_MS} = await load();
    const clean = aggregateCauseFiles([walk('a', [])]);
    const span = (n: number, max: number, tables: Array<string>) => ({n, ms: n * max, max, tables});
    const measured = {verdicts: {agree: 40}, walks: 2, looks: 40, rows: {}, open: {}, disagreements: []};
    const healthy = {...clean, owner: {...measured, spans: {
      'beat|hand:executing · busy[hold:hold:played-hero] → moved': span(162, 1504, ['a']),
      'beat|standard-projects:completing · busy[kernel:surface:std-projects-controller] → gone': span(72, 304, ['b']),
      // A hand-off between two flights: one ends, the next rises a frame later.
      'beat|hand:executing · QUIET{game·N} → moved': span(3, 32, ['a']),
      // Another track's quiet is that track's own business.
      'conclude|hand · dismiss · QUIET → left': span(4, 900, ['a']),
    }}};
    expect(beatLawBroken(healthy)).to.deep.eq([]);
    expect(gateVerdict(healthy).pass).to.eq(true);
    expect(renderOwner(healthy.owner)).to.contain('THE BEAT LAW — 237 span(s) of a transient beat: QUIET 3 (longest 32 ms; the bar is 250 ms)');
    const broken = {...clean, owner: {...measured, spans: {
      ...healthy.owner.spans,
      'beat|standard-projects:completing · QUIET{game·N} → gone': span(72, 304, ['sp-greenery', 'sp-city']),
      'beat|hydro:completing · reveal · QUIET{game·N} → gone': span(11, 1230, ['hydro']),
      'beat|hydro:completing · QUIET{game·N · flow·N} → moved': span(2, 1070, ['hydro', 'hydro-two']),
    }}};
    expect(beatLawBroken(broken), 'by beat, the longest first, the tables named once').to.deep.eq([
      ['hydro:completing', 13, 1230, ['hydro', 'hydro-two']],
      ['standard-projects:completing', 72, 304, ['sp-greenery', 'sp-city']],
    ]);
    const verdict = gateVerdict(broken);
    expect(verdict.pass).to.eq(false);
    expect(verdict.reasons.map((r) => r.split(' with nothing')[0])).to.deep.eq([
      'the beat law — «hydro:completing» stood 1230 ms', 'the beat law — «standard-projects:completing» stood 304 ms',
    ]);
    expect(renderOwner(broken.owner)).to.contain('  BROKEN: «hydro:completing» stood 1230 ms with nothing in flight under it ×13  [hydro, hydro-two]');
    // The bar is the doors' own: past a hand-off, never seconds.
    expect(BEAT_LAW_QUIET_MS).to.be.at.least(200).and.at.most(500);
  });
  it('the autopilot\'s baselines: the bottle\'s rows are defect classes that say WHY they may stand; the real browser\'s holds none', () => {
    const read = (file: string) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', file), 'utf8')) as
      {classes: Record<string, {tier: string, why?: string, evidence?: string, max?: number}>};
    const bottle = read('tests/client/bottle/autopilotBaseline.json');
    for (const [cls, row] of Object.entries(bottle.classes)) {
      expect(row.tier, cls).to.eq('defect');
      expect(row.why ?? '', `${cls} says why — and that a real browser did not name it`).to.match(/browser/i);
      // AN EXCUSE CARRIES ITS EVIDENCE AND ITS COUNT (stage M ③): the CI runs whose browser halves said «not there», and the
      // most games one pass may name it in — held by the gate (`compareReports` · `overCount`).
      expect(row.evidence ?? '', `${cls}: its evidence names a CI run by its number`).to.match(/\b\d{8,}\b/);
      expect(row.evidence ?? '', `${cls}: its evidence names the browser that said «not there»`).to.match(/\bbrowsers?\b/i);
      expect(row.max, `${cls}: the most games one pass may name it in`).to.be.a('number').and.to.be.at.least(1);
    }
    expect(Object.keys(read('tests/e2e/autopilotBaseline.json').classes), 'a real page sees everything: a class named there is closed, never written down').to.deep.eq([]);
  });

  it('THE CARDS BY WHO PLAYED THEM (stage M ⑥): only the pilot\'s hands walk a card; the door\'s and the fixture\'s are columns of their own', async () => {
    const {aggregateAutopilot, renderAutopilot} = await load();
    const game = (n: number, cards: Pilot['cards']): File => ({
      file: 'autopilot.bottle.ts', title: `autopilot · game ${n}`, retry: 0, monkey: {seed: `ap0:${n}`, presses: 900}, records: [],
      autopilot: {end: 'finished', generation: 14, phase: 'end', presses: 900, byUi: {card: 20}, byApi: {}, passes: {ui: 13, api: 0}, tookMs: 600_000, rebuilds: 0, cards},
    });
    const whole = aggregateAutopilot([
      game(1, [{name: 'Algae', by: 'keys'}, {name: 'Tharsis Republic', by: 'fixture'}, {name: 'Lichen', by: 'door'}]),
      game(2, [{name: 'Algae', by: 'pad'}, {name: 'Lichen', by: 'door'}, {name: 'Moss', by: 'door'}, {name: 'Kelp Farming', by: 'unknown'}]),
      // (A report from before the provenance filed bare names: read as the hands', as it was counted then.)
      game(3, ['Moss']),
    ]) as Whole;
    expect(whole.cards).to.deep.eq([
      {name: 'Algae', games: 2, walked: 2, door: 0, fixture: 0, unknown: 0},
      {name: 'Moss', games: 2, walked: 1, door: 1, fixture: 0, unknown: 0},
      {name: 'Lichen', games: 2, walked: 0, door: 2, fixture: 0, unknown: 0},
      {name: 'Kelp Farming', games: 1, walked: 0, door: 0, fixture: 0, unknown: 1},
      {name: 'Tharsis Republic', games: 1, walked: 0, door: 0, fixture: 1, unknown: 0},
    ]);
    expect(renderAutopilot(whole), 'the line splits the hands from the door and the fixture')
      .to.contain('cards played through the console: 2 distinct by the pilot\'s hands · by the door only 1 · on the tableau at the start only 1 · by an unknown hand only 1');
  });

  it('THE WHOLE GAMES (stage 6): a game to its final scoring, a capped one said, a STUCK one and a rebuild each fail the gate by name', async () => {
    const {aggregateAutopilot, aggregateCauseFiles, gateVerdict, renderAutopilot} = await load();
    const game = (n: number, pilot: Partial<Pilot>, retry = 0): File => ({
      file: 'autopilot.bottle.ts', title: `autopilot · game ${n}`, retry, monkey: {seed: `ap0:${n}`, presses: pilot.presses ?? 900}, records: [],
      autopilot: {end: 'finished', generation: 14, phase: 'end', presses: 900, byUi: {card: 20, option: 4}, byApi: {card: 2}, passes: {ui: 13, api: 0}, tookMs: 600_000, rebuilds: 0, ...pilot},
    });
    // (A run with no whole game has no such section — the monkey's pass, the e2e suite.)
    expect(aggregateAutopilot([walk('a', [])])).to.eq(undefined);
    expect(renderAutopilot(undefined)).to.eq('');

    const sitting = 'option · gen 10 · frames parliament:committed>colonies:browse · bar «Trading A Select B To the board»';
    const clean = [
      game(1, {doors: [sitting, 'card · gen 4 · frames none · bar «RT Actions B Close»']}),
      game(2, {doors: [sitting.replace('gen 10', 'gen 12')]}),
      game(3, {end: 'capped', generation: 44, phase: 'action', presses: 4000}), walk('a', []),
    ];
    const whole = aggregateAutopilot(clean) as Whole;
    expect(whole).to.deep.include({games: 3, finished: 2, rebuilds: 0, presses: 5800, byUi: 72, byApi: 6, playMin: 30});
    expect(whole.capped).to.deep.eq(['autopilot · game 3 (ap0:3) — generation 44, action, 4000 presses']);
    expect(whole.stuck).to.deep.eq([]);
    expect(renderAutopilot(whole)).to.contain('THE WHOLE GAMES — 3 game(s): 2 to the final scoring · 1 capped · 0 STUCK · rebuilds 0');
    expect(renderAutopilot(whole), 'the share the screen did not serve is said').to.contain('through the door 6 (7.7 % of the answers)');
    // WHERE the door answered — by place, the generation taken out: the same place in two games is ONE row, the worst first.
    expect(whole.doors).to.deep.eq([
      {where: 'option · frames parliament:committed>colonies:browse · bar «Trading A Select B To the board»', n: 2, games: 2},
      {where: 'card · frames none · bar «RT Actions B Close»', n: 1, games: 1},
    ]);
    expect(renderAutopilot(whole)).to.contain('   2× in  2 game(s)  option · frames parliament:committed>colonies:browse');
    // A door's answer is the zero bar's (a place seen once or twice in a game); the games that reached their scoring pass…
    const finished = clean.filter((f) => f.autopilot?.end !== 'capped');
    expect(gateVerdict({...aggregateCauseFiles(finished), autopilot: aggregateAutopilot(finished) as Whole}).pass).to.eq(true);
    // …and A CAPPED GAME IS NOT A GAME THAT WAS PLAYED (stage M — CI's browser game 632 stood on one bar for four
    // generations, was booked «1 capped» and passed): it fails by name.
    expect(gateVerdict({...aggregateCauseFiles(clean), autopilot: whole}).reasons).to.deep.eq([
      '1 whole game(s) ended on the pilot\'s cap, not on the final scoring: autopilot · game 3 (ap0:3) — generation 44, action, 4000 presses',
    ]);

    // A game whose PAGE LEFT before its end (#257) is neither finished nor capped: it fails by its own name, once.
    const away = [game(1, {}), game(4, {end: 'left', generation: 3, phase: 'action', presses: 120, leave: {server: 'end', page: 'action'}} as Partial<Pilot>)];
    const gone = aggregateAutopilot(away) as Whole & {left: Array<string>};
    const which = 'autopilot · game 4 (ap0:4) — generation 3, action, 120 presses: server end, page action';
    expect(gateVerdict({...aggregateCauseFiles(away), autopilot: gone}).reasons)
      .to.deep.eq([`1 whole game(s) left the page before the game was over: ${which}`]);
    expect({finished: gone.finished, capped: gone.capped, stuck: gone.stuck, left: gone.left}).to.deep.eq({finished: 1, capped: [], stuck: [], left: [which]});
    expect(renderAutopilot(gone)).to.contain('0 STUCK · rebuilds 0 · 1 LEFT').and.to.contain(`   LEFT    ${which}`);
    expect(renderAutopilot(whole), 'no word of it when nobody left').not.to.contain('LEFT');

    // A game counts by its LAST run; a stuck game and a rebuild are the freeze and the last line — each fails by name.
    const bad = [game(1, {end: 'stuck', generation: 6, phase: 'action', presses: 410}, 0), game(1, {end: 'stuck', generation: 7, phase: 'research', presses: 480}, 1), game(2, {rebuilds: 2})];
    const broken = aggregateAutopilot(bad) as Whole;
    expect(broken).to.deep.include({games: 2, finished: 1, rebuilds: 2});
    expect(broken.stuck).to.deep.eq(['autopilot · game 1 (ap0:1) — generation 7, research, 480 presses']);
    const verdict = gateVerdict({...aggregateCauseFiles(bad), autopilot: broken});
    expect(verdict.pass).to.eq(false);
    expect(verdict.reasons).to.deep.eq([
      '1 whole game(s) STUCK: autopilot · game 1 (ap0:1) — generation 7, research, 480 presses',
      '2 rebuild(s) in whole games — the last line was taken',
    ]);
  });

  /*
   * STAGE M — THE MEASURE IS HONEST (the fresh look's audit, 2026-11-28 — AUDIT-2026-11-28.md A1, A6, A7). Every way
   * the report read «pass» over a pass that was not one, as a spec: the verdict of a whole game is read off what its
   * PAGE said (never off a field one driver writes and the other does not), and a pass has a DENOMINATOR.
   */
  describe('STAGE M — a pass has a denominator, and a whole game is judged by what its page said', () => {
    const game = (n: number, pilot: Record<string, unknown> | undefined, records: Array<Rec> = [], extra: Record<string, unknown> = {}): File => ({
      file: 'console-autopilot.spec.ts', title: `autopilot · game ${n}`, retry: 0, monkey: {seed: `ap0:${n}`, presses: 900}, records,
      ...(pilot === undefined ? {} : {autopilot: {end: 'finished', generation: 14, phase: 'end', presses: 900, byUi: {card: 20}, byApi: {}, passes: {ui: 13, api: 0}, tookMs: 600_000, ...pilot}}),
      ...extra,
    } as File);
    const judged = async (files: Array<File>, opts: {zero?: boolean, expect?: number} = {}, report: Record<string, unknown> = {}) => {
      const {aggregateAutopilot, aggregateCauseFiles, gateVerdict} = await load();
      const whole = aggregateAutopilot(files);
      return gateVerdict({...aggregateCauseFiles(files), ...(whole !== undefined ? {autopilot: whole} : {}), ...report} as Report, undefined, opts);
    };

    it('A REBUILD IS READ OFF THE PAGE: the real browser\'s driver files no `rebuilds` field — its `session-rebuild` record counts', async () => {
      const {aggregateAutopilot, renderAutopilot} = await load();
      // (Run 46144276012: «episodes 2 (rebuilt 2)» two lines above «rebuilds 0» — the browser never wrote the field.)
      const rebuilt = [game(621, {}, [rec('session-rebuild/page/choice', 'defect')]), game(622, {})];
      const whole = aggregateAutopilot(rebuilt) as Whole;
      expect(whole.rebuilds, 'the page said it was rebuilt').to.eq(1);
      expect(renderAutopilot(whole)).to.contain('rebuilds 1');
      expect((await judged(rebuilt)).reasons).to.include('1 rebuild(s) in whole games — the last line was taken');
      // The bottle's driver counts them itself — the larger of the two words is the game's, never their sum.
      const both = [game(1, {rebuilds: 2}, [rec('session-rebuild/page/choice', 'defect')])];
      expect((aggregateAutopilot(both) as Whole).rebuilds).to.eq(2);
      // THE SHAPE THE REAL PAGE FILES: the rebuild is the END of a stall's episode — its outcome, and a line that spoke
      // inside it — never a record of its own (the first reading of this law counted the record alone, and CI's two
      // rebuilt games still summed to zero).
      const episode = [game(630, {}, [rec(STALL, 'defect', {outcome: 'rebuilt', stoodS: 10, cure: 'session-rebuild', nets: [{cls: 'session-rebuild/page/choice', tier: 'defect', n: 1}]})])];
      expect((aggregateAutopilot(episode) as Whole).rebuilds, 'an episode that ended in a rebuild is a rebuild').to.eq(1);
    });

    it('THE DOOR UNDER ONE SCREEN: three answers through the door at one unchanged screen are a screen that cannot be answered', async () => {
      const {aggregateAutopilot} = await load();
      const bar = 'frames parliament:browse · bar «ПарламентAВыполняется…» · grey Enter';
      const frozen = game(632, {end: 'finished', byApi: {option: 2}, passes: {ui: 3, api: 1}, doors: [
        `option «You completed the chairman quest» [chairmanQuestPrompt] · gen 4 · ${bar} · owner «parliament — frames [parliament] · serving parliament»`,
        `pass · gen 4 · ${bar} → after the gesture: ${bar} · owner «free»`,
        `card «Take \${0} card(s) drawn by \${1}» [externalDrawPrompt] · gen 5 · ${bar} · owner «parliament — frames [parliament] · serving parliament»`,
      ]});
      const whole = aggregateAutopilot([frozen]) as Whole & {doorStuck: Array<string>};
      expect(whole.doorStuck).to.deep.eq([`autopilot · game 632 (ap0:632) — the door answered 3× under «${bar}»`]);
      const verdict = await judged([frozen]);
      expect(verdict.pass, 'a game that «finished» behind the door is not a game the screen played').to.eq(false);
      expect(verdict.reasons).to.deep.eq([`the door answered three times or more under ONE screen in 1 game(s) — a screen that could not be answered: autopilot · game 632 (ap0:632) — the door answered 3× under «${bar}»`]);
      // Twice at one place, or three times at three places, is the zero bar's — not a freeze.
      const twice = game(7, {byApi: {card: 3}, doors: [
        `card · gen 3 · ${bar} · owner «x»`, `card · gen 9 · ${bar} · owner «x»`, 'card · gen 4 · frames none · bar «RT Actions B Close» · owner «free»',
      ]});
      expect((aggregateAutopilot([twice]) as Whole & {doorStuck: Array<string>}).doorStuck).to.deep.eq([]);
      expect((await judged([twice])).pass).to.eq(true);
      expect((await judged([twice], {zero: true})).pass).to.eq(false);
    });

    it('A GAME THAT DID NOT PLAY IS NOT A GAME THAT PASSED: a thrown harness fails the gate by name, whatever tier its line was filed at', async () => {
      const {aggregateCauseFiles} = await load();
      // (The bottle's driver: `status: 'harness'`, the error filed `bottle/harness-error` at INFO, no game block at all.)
      const thrown = [game(1, {}), game(2, undefined, [rec('bottle/harness-error', 'info')], {file: 'autopilot.bottle.ts', status: 'harness'})];
      expect((aggregateCauseFiles(thrown).totals as Report['totals'] & {thrown: Array<string>}).thrown).to.deep.eq(['autopilot · game 2']);
      expect((await judged(thrown)).reasons).to.deep.eq(['the harness threw in 1 test(s) — nothing of them was measured: autopilot · game 2']);
    });

    it('THE DENOMINATOR: fewer files than the pass asked for, no file at all and a file that cannot be read each fail the gate by name', async () => {
      const three = [game(1, {}), game(2, {}), game(3, {})];
      expect((await judged(three, {expect: 3})).pass).to.eq(true);
      expect((await judged(three, {expect: 48})).reasons).to.deep.eq(['the pass is not whole — 3 of the 48 test(s) it asked for left a file: a shard that died is not a shard that passed']);
      expect((await judged([])).reasons).to.deep.eq(['no test left a file — nothing was measured']);
      expect((await judged(three, {}, {unreadable: ['cause-classes/game-9-r0.json']})).reasons)
        .to.deep.eq(['1 file(s) of the pass could not be read (cut short, or not a report): cause-classes/game-9-r0.json']);
    });

    /*
     * THE TABLES, BY NAME (④). The Monkey and the freeze gate walk every fixture, and neither said which ones it was
     * asked for: a shard killed with no word of its own left a part of the tables unwalked, and the pass read «pass».
     * A count is not enough: one table walked twice, or a walk that pressed nothing, makes up for a missing one.
     */
    describe('a pass of the monkey names every table it was asked for and did not walk', () => {
      const walked = (fixture: string, extra: Record<string, unknown> = {}, presses = 60): File => ({
        file: 'console-monkey.spec.ts', title: `monkey · ${fixture}`, retry: 0, monkey: {seed: `fz0:${fixture}`, fixture, presses}, records: [], ...extra,
      } as File);

      it('a part of a pass cut between machines asks for its own tables: the parts are every table, each once', async () => {
        const {tablesOfPart} = await load();
        const tables = ['a', 'b', 'c', 'd', 'e'];
        expect(tablesOfPart(tables, '1/2')).to.deep.eq(['a', 'c', 'e']);
        expect(tablesOfPart(tables, '2/2')).to.deep.eq(['b', 'd']);
        expect(() => tablesOfPart(tables, '3/2')).to.throw('a part is');
        // …AND THEY ARE THE TABLES THE WALKER WALKS: shard k of a part's S is the (part + parts × k)-th of parts × S, by one and the same order.
        for (const [part, parts, shards] of [[1, 2, 3], [2, 2, 3], [3, 4, 2]]) {
          const walkedBy = Array.from({length: shards}, (_, k) => tables.filter((_t, at) => at % (parts * shards) === part + parts * k - 1)).flat().sort();
          expect(walkedBy, `${part}/${parts} in ${shards}`).to.deep.eq(tablesOfPart(tables, `${part}/${parts}`));
        }
        expect(fs.readFileSync(path.join(ROOT, 'scripts', 'freeze-gate.mjs'), 'utf8')).to.contain('TM_BOTTLE_MONKEY_SHARD: `${PART + PARTS * i}/${PARTS * shards}`');
      });

      it('by name, and never by a count: a stranger, a second walk of one table and a walk that pressed nothing make up for nothing', async () => {
        const {tablesNotWalked} = await load();
        expect(tablesNotWalked([walked('a'), walked('b'), walked('c')], ['a', 'b', 'c'])).to.deep.eq([]);
        expect(tablesNotWalked([walked('a'), walked('b'), walked('z')], ['a', 'b', 'c']), 'a stranger').to.deep.eq(['c']);
        expect(tablesNotWalked([walked('a'), walked('b'), walked('b', {repeat: 1})], ['a', 'b', 'c']), 'a second walk of b').to.deep.eq(['c']);
        expect(tablesNotWalked([walked('a'), walked('b', {}, 0)], ['a', 'b']), 'no press at all').to.deep.eq(['b']);
        expect(tablesNotWalked([walked('a'), {...walked('b'), monkey: undefined}], ['a', 'b']), 'a test that never began its walk').to.deep.eq(['b']);
      });

      it('a repeated pass owes every repeat: each is a run of its own, and a retry is none', async () => {
        const {tablesNotWalked} = await load();
        const twice = [walked('a', {id: 'a0'}), walked('a', {id: 'a1', repeat: 1})];
        expect(tablesNotWalked([...twice, walked('b', {id: 'b0'})], ['a', 'b'], 2)).to.deep.eq(['b (1 of 2)']);
        expect(tablesNotWalked([walked('a', {id: 'a0'}), walked('a', {id: 'a0', retry: 1})], ['a'], 2), 'a retry is the same run').to.deep.eq(['a (1 of 2)']);
      });

      it('a walk whose harness threw is named by its own reason, never twice', async () => {
        const {tablesNotWalked} = await load();
        expect(tablesNotWalked([walked('a', {status: 'harness'}, 0)], ['a'])).to.deep.eq([]);
      });

      // (#257: the bottle can't navigate, so a walk ends where its page asked to leave. It tested nothing after that.)
      it('a walk whose PAGE LEFT is a whole walk, and the report says where it ended; one that CRASHED still fails the gate', async () => {
        const {aggregateCauseFiles, gateVerdict, renderReport, tablesNotWalked} = await load();
        const away = walked('a', {}, 29);
        Object.assign(away.monkey as object, {left: true, leave: {server: 'end', page: 'end'}});
        const leftOnly = [away, walked('b')];
        const sum = aggregateCauseFiles(leftOnly);
        expect(tablesNotWalked(leftOnly, ['a', 'b']), 'it was walked').to.deep.eq([]);
        expect((sum.totals as Report['totals'] & {left: Array<string>}).left).to.deep.eq(['monkey · a (after 29 presses: server end, page end)']);
        expect(sum.totals.presses, 'the presses it made, not the ones it was asked for').to.eq(89);
        expect(gateVerdict({...sum, tables: {asked: 2, repeat: 1, notWalked: []}} as Report).pass).to.eq(true);
        expect(renderReport(sum)).to.contain('PAGES THAT LEFT — 1 walk(s) ended where the page asked to leave: monkey · a (after 29 presses: server end, page end)')
          .and.to.contain('nothing after that press was walked');

        const crashed = aggregateCauseFiles([away, walked('b', {status: 'harness'}, 12)]);
        expect((crashed.totals as Report['totals'] & {left: Array<string>}).left, 'a crash is no leave').to.deep.eq(['monkey · a (after 29 presses: server end, page end)']);
        expect(gateVerdict({...crashed, tables: {asked: 2, repeat: 1, notWalked: []}} as Report).reasons.join(' '))
          .to.contain('the harness threw in 1 test(s)').and.to.contain('monkey · b');
        expect(renderReport(aggregateCauseFiles([walked('b')])), 'no word when nobody left').not.to.contain('PAGES THAT LEFT');
      });

      // (#257's first version let these pass: the presses after such a leave were never made, and the report only said so.)
      it('A PAGE THAT LEFT BEFORE ITS GAME WAS OVER fails the gate, whatever its baseline has; so does a leave that does not say when', async () => {
        const {aggregateCauseFiles, compareReports, gateVerdict, renderReport} = await load();
        type Left = Report['totals'] & {leftMidGame: Array<string>};
        const whole = {tables: {asked: 2, repeat: 1, notWalked: []}};
        const leaving = (leave: unknown): File => {
          const file = walked('a', {}, 29);
          Object.assign(file.monkey as object, {left: true, ...(leave !== undefined ? {leave} : {})});
          return file;
        };
        for (const [leave, words] of [
          [{server: 'action', page: 'action'}, 'server action, page action'],
          [{server: 'end', page: 'action'}, 'server end, page action'],
          [{server: 'action', page: 'end'}, 'server action, page end'],
          [{server: 'unknown', page: 'end'}, 'server unknown, page end'],
          [{server: 'end'}, 'no phase recorded'],
          [undefined, 'no phase recorded'],
        ] as const) {
          const sum = aggregateCauseFiles([leaving(leave), walked('b')]);
          const verdict = gateVerdict({...sum, ...whole} as Report);
          expect(verdict.pass, `the gate must refuse it: ${words}`).to.eq(false);
          expect(verdict.reasons.join(' '), words).to.contain('1 walk(s) left the page before the game was over')
            .and.to.contain(`monkey · a (after 29 presses: ${words})`);
          expect((sum.totals as Left).leftMidGame, words).to.deep.eq([`monkey · a (after 29 presses: ${words})`]);
        }

        // THE BASELINE HAS THE VERY CLASS: nothing is new, and the gate is red all the same.
        const known = {...leaving({server: 'action', page: 'action'}), records: [rec('bottle/page-left/server:action/page:action', 'defect')]};
        const now = aggregateCauseFiles([known, walked('b')]);
        const diff = compareReports(now, aggregateCauseFiles([known]));
        expect(diff.newClasses, 'the baseline has it').to.deep.eq([]);
        const verdict = gateVerdict({...now, ...whole} as Report, diff);
        expect(verdict.pass, 'and it can excuse nothing').to.eq(false);
        expect(verdict.reasons.join(' ')).to.contain('1 walk(s) left the page before the game was over').and.not.to.contain('NEW defect class');
        expect(renderReport(now), 'the report says where').to.contain('monkey · a (after 29 presses: server action, page action)');
      });

      it('THE GATE fails by their names; a pass that asked for no table at all is red too', async () => {
        const {gateVerdict, aggregateCauseFiles} = await load();
        const sum = aggregateCauseFiles([walked('a')]);
        expect(gateVerdict({...sum, tables: {asked: 3, repeat: 1, notWalked: ['b', 'c']}} as Report).reasons)
          .to.deep.eq(['the pass is not whole — 2 of the 3 table(s) it asked for were not walked: b, c']);
        expect(gateVerdict({...sum, tables: {asked: 1, repeat: 1, notWalked: []}} as Report).pass).to.eq(true);
        expect(gateVerdict({...sum, tables: {asked: 0, repeat: 1, notWalked: []}} as Report).reasons)
          .to.deep.eq(['the pass asked for no table — `--only` names none of the fixtures']);
      });

      it('the tables are the fixtures of the folder, cut as the walkers cut them', async () => {
        const {tablesAsked} = await load();
        const dir = path.join(ROOT, 'tests', 'e2e', 'fixtures');
        const every = fs.readdirSync(dir).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -'.json'.length)).sort();
        expect(every.length).to.be.greaterThan(500);
        expect(tablesAsked(dir)).to.deep.eq(every);
        expect(tablesAsked(dir, ''), 'a workflow\'s empty input is no cut').to.deep.eq(every);
        expect(tablesAsked(dir, `^${every[7]}$`)).to.deep.eq([every[7]]);
        expect(tablesAsked(dir, '^no such table$')).to.deep.eq([]);
        // The walks over the menus stand on no table; the browser's pass owes them by name too.
        const menus = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'e2e', 'monkeyMenus.json'), 'utf8')) as Array<string>;
        expect(tablesAsked(dir, '^menu-', menus)).to.deep.eq([...menus].sort());
        expect(tablesAsked(dir, '', menus)).to.include.members([...menus, every[0]]);
        expect(every.filter((name) => menus.includes(name)), 'no table wears a menu\'s name').to.deep.eq([]);
      });

      it('the script says it: `--tables` judges the pass, names what is missing, and keeps it in the report', function() {
        // Six processes of the script: a budget for that, never a timing.
        // eslint-disable-next-line no-invalid-this
        this.timeout(60_000);
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-monkey-tables-'));
        try {
          const fixtures = path.join(tmp, 'fixtures');
          const classes = path.join(tmp, 'pass', 'cause-classes');
          fs.mkdirSync(fixtures, {recursive: true});
          fs.mkdirSync(classes, {recursive: true});
          ['alpha', 'beta', 'gamma'].forEach((name) => fs.writeFileSync(path.join(fixtures, `${name}.json`), '{}'));
          const stories = {read: 1, unread: 0, unreadWhy: [], tally: {}, open: {}, openAtEnd: {}, world: {layout: true}, unbalanced: []};
          ['alpha', 'gamma'].forEach((name) => fs.writeFileSync(path.join(classes, `${name}-r0.json`), JSON.stringify({...walked(name), stories})));
          const run = (...flags: Array<string>) => {
            const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'monkey-report.mjs'), path.join(tmp, 'pass'), '--gate', '--tables', fixtures, ...flags], {encoding: 'utf8'});
            return {code: r.status, out: `${r.stdout}${r.stderr}`};
          };
          const all = run();
          expect(all.code, all.out.slice(-600)).to.eq(3);
          expect(all.out).to.contain('1 of the 3 table(s) it asked for were not walked: beta');
          expect(JSON.parse(fs.readFileSync(path.join(tmp, 'pass', 'monkey-report.json'), 'utf8')).tables).to.deep.eq({asked: 3, repeat: 1, notWalked: ['beta']});
          expect(run('--only', '^(alpha|gamma)$').code, 'a narrowed pass is judged by what it asked for').to.eq(0);
          expect(run('--only', '', '--repeat', '2').out).to.contain('3 of the 3 table(s) it asked for were not walked: alpha (1 of 2), beta (0 of 2), gamma (1 of 2)');
          expect(run('--only', '^nothing$').code, 'no table asked for').to.eq(3);
          expect(run('--only', '(').code, 'not a regex').to.eq(2);
          expect(run('--repeat', 'x').code, 'not a number').to.eq(2);
        } finally {
          fs.rmSync(tmp, {recursive: true, force: true});
        }
      });

      it('both passes ask for it: the Monkey\'s workflow and the freeze gate pass the fixtures\' folder and their own cut', () => {
        const monkey = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'monkey.yml'), 'utf8');
        const gateStep = /node scripts\/monkey-report\.mjs monkey-results.*/.exec(monkey)?.[0] ?? '';
        expect(gateStep).to.contain('--menus tests/e2e/monkeyMenus.json');
        expect(gateStep).to.contain('--tables tests/e2e/fixtures').and.to.contain('--only "$ONLY"').and.to.contain('--repeat "$REPEAT"');
        const freeze = fs.readFileSync(path.join(ROOT, 'scripts', 'freeze-gate.mjs'), 'utf8');
        expect(freeze).to.contain('\'--tables\', FIXTURES').and.to.contain('[\'--only\', only]');
      });
    });
  });

  /*
   * THE ZERO BAR (`--zero` — the owner, 2026-11-25: «0 % ошибок, зависаний и даже ворнингов — чтобы лог был чист … на
   * ЛЮБЫХ запусках автопилота»). The gate lets a «planned» fire of a net and a door's answer through; the zero bar
   * lets NOTHING through — and a game's LOG (every class of line its page said) is part of the report.
   */
  it('THE ZERO BAR: a planned record, a door, a line of the log and a routed press each fail it by name — a clean pass passes', async () => {
    const {aggregateAutopilot, aggregateCauseFiles, gateVerdict, renderAutopilot} = await load();
    const game = (n: number, pilot: Record<string, unknown>, records: Array<Rec> = []): File => ({
      file: 'console-autopilot.spec.ts', title: `autopilot · game ${n}`, retry: 0, monkey: {seed: `ap0:${n}`, presses: 900}, records,
      autopilot: {end: 'finished', generation: 14, phase: 'end', presses: 900, byUi: {card: 20}, byApi: {}, passes: {ui: 13, api: 0}, tookMs: 600_000, rebuilds: 0, ...pilot},
    } as File);
    const clean = [game(1, {}), game(2, {})];
    const cleanReport = {...aggregateCauseFiles(clean), autopilot: aggregateAutopilot(clean) as Whole};
    expect(gateVerdict(cleanReport, undefined, {zero: true}), 'nothing said, nothing through the door').to.deep.eq({pass: true, reasons: []});

    const line = (key: string, n: number) => ({key, type: 'warning', n, atMs: 61_000, stood: 'hand:browse|card#5|…'});
    const dirty = [
      game(1, {byApi: {card: 1}, doors: ['card 1..1 of 4 «Select a card» · gen 3 · frames hand:browse · bar «…» · owner «draft»'],
        log: [line('warning [console play] no computable preview for Insulation — showing fallback result', 2), line('http N GET /assets/x.png', 5)]}),
      game(2, {log: [line('http N GET /assets/x.png', 1)]}),
    ];
    const whole = aggregateAutopilot(dirty) as Whole & {log: Array<{key: string, n: number, games: number, first: string}>};
    // The log is summed by class: how often, in how many games, the first game that said it — the widest first.
    expect(whole.log.map((row) => [row.key, row.n, row.games])).to.deep.eq([
      ['http N GET /assets/x.png', 6, 2],
      ['warning [console play] no computable preview for Insulation — showing fallback result', 2, 1],
    ]);
    expect(whole.log[0].first).to.eq('autopilot · game 1 at 61 s · hand:browse|card#5|…');
    expect(renderAutopilot(whole)).to.contain('THE LOG — 2 class(es) of line the pages said');
    const report = {...aggregateCauseFiles(dirty), autopilot: whole, owner: {verdicts: {}, rows: {'band:actionMenu': {'band-agree': 40, 'band-fallback:free>deckPick': 2}}}};
    // The plain gate has nothing against any of it…
    expect(gateVerdict(report).pass).to.eq(true);
    // …the zero bar names each.
    const verdict = gateVerdict(report, undefined, {zero: true});
    expect(verdict.pass).to.eq(false);
    expect(verdict.reasons.join(' | ')).to.match(/1 answer\(s\) and 0 pass\(es\) went through the door/);
    expect(verdict.reasons.join(' | ')).to.match(/the log is not clean — 2 class\(es\)/);
    expect(verdict.reasons.join(' | ')).to.match(/band:actionMenu band-fallback:free>deckPick ×2/);
  });

  /*
   * THE BOTTLE's BORDER IS NO WORD OF THE GAME (the scheduled Autopilot 48112204016: the bottle's bar read «FAIL» on
   * 24 records of three `LAYOUT_BLIND` classes alone — every night, whatever the game did). A record the bottle files
   * as its blind border carries its row's browser evidence (`dims.blind`); a class ALL of whose records do is held by
   * the blind ledger (falsified the day a browser names it), never by the bar. One record without the evidence and the
   * class is the game's, whole.
   */
  it('THE ZERO BAR: a class every record of which is the bottle\'s border is not its debt — one record without the evidence and the whole class is', async () => {
    const {aggregateCauseFiles, gateVerdict} = await load();
    const BORDER = 'wait-graph/ceiling/ma-price:price-end';
    const blind = (cls: string): Rec => ({...rec(cls, 'info'), dims: {blind: 'CI Autopilot 46199406607: not once'}});
    const game = (n: number, records: Array<Rec>): File => ({
      file: 'autopilot.bottle.ts', title: `autopilot · game ${n}`, retry: 0, monkey: {seed: `ap0:${n}`, presses: 900}, records,
    } as File);
    const border = aggregateCauseFiles([game(1, [blind(BORDER), blind(BORDER)]), game(2, [blind(BORDER)])]);
    expect(gateVerdict(border, undefined, {zero: true}), 'the instrument\'s blindness alone').to.deep.eq({pass: true, reasons: []});
    expect((border.classes[BORDER] as unknown as {border: number}).border, 'counted, never dropped').to.eq(3);

    const mixed = aggregateCauseFiles([game(1, [blind(BORDER), rec(BORDER, 'info')]), game(2, [blind(BORDER), rec(CEILING, 'planned')])]);
    expect(gateVerdict(mixed, undefined, {zero: true}).reasons).to.deep.eq([
      `ZERO: 4 record(s) of 2 class(es) — ${BORDER} ×3 (info), ${CEILING} ×1 (planned)`,
    ]);
  });

  /*
   * STAGE 8 — THE STORY IS TOLD (docs/claude/console/freeze-zero/PLAN.md § 8; the story book —
   * `src/client/console/story/storyBook.ts`, its words `src/common/diagnostics/stories.ts`). Told, cut and by design
   * print nothing, so every test files the page's story TALLY beside its records (`extra.stories` — the e2e fixture
   * `storyGuard`, the bottle's `ConsoleBottle.stories()`), and the report sums it per class per world. An untold story
   * on a painted page is a defect class of its own — keyed by its STORY class (`story/untold/<story>/<reason>`) even
   * when the line that said it is a NET's whose class the baseline holds; a class out of balance, a story open when a
   * whole game reached its final scoring, a tally nobody read and a measured story booked blind where the page HAD a
   * layout each fail the gate by their own sentence; any untold of any page and a story open at any test's end are
   * the zero bar's debt.
   */
  describe('STAGE 8 — the story tally, per class per world, and the gate\'s own sentences', () => {
    type Count = {opened: number, told: Record<string, number>, late: number, cut: number, design: number, blind: number, untold: Record<string, number>};
    type Stories = {read: number, unread: number, unreadWhy: Array<string>, tally: Record<string, Count>, open: Record<string, number>, openAtEnd: Record<string, number>, world: {layout: boolean}, unbalanced: Array<string>};
    type Row = Count & {family: string, open: number};
    type StoriesReport = {
      worlds: Record<string, {tests: number, classes: Record<string, Row>, totals: Record<string, number>, byPage: Record<string, number>, byWitness: Record<string, number>}>,
      untold: Record<string, {tier: string, records: number, ends: number, tests: number, shown: Record<string, number>, by: Record<string, number>, first?: {title: string, seed?: string, world?: string}}>,
      unbalanced: Array<{world: string, test: string, id: string, opened: number, ended: number, open: number}>,
      openAtFinal: Array<{title: string, open: Record<string, number>}>,
      openAtEnd: Array<{title: string, open: Record<string, number>}>,
      unread: Array<string>,
      blindWithLayout: Array<{id: string, n: number}>,
      channels: {tallies: number, records: number},
    };
    type Stage8 = Lib & {
      aggregateStories: (files: Array<File>) => StoriesReport,
      renderStories: (stories: StoriesReport | undefined, diff?: Diff) => string,
      STORY_PAGES: ReadonlyArray<string>,
      storyClassOfRecord: (record: {cls: string, shape: string, dims: Record<string, string>}) => string | undefined,
      storyUnbalanced: (tally: Record<string, Count>, open: Record<string, number>) => Array<string>,
    };
    const lib = () => load() as Promise<Stage8>;
    const count = (over: Partial<Count>): Count => ({opened: 0, told: {}, late: 0, cut: 0, design: 0, blind: 0, untold: {}, ...over});
    const stories = (tally: Record<string, Count>, over: Partial<Stories> = {}): Stories => ({
      read: 1, unread: 0, unreadWhy: [], tally, open: {}, openAtEnd: {}, world: {layout: true}, unbalanced: [], ...over,
    });
    const withStories = (f: File, s: Stories | undefined): File => ({...f, ...(s === undefined ? {} : {stories: s})} as File);
    const game = (n: number, s: Stories | undefined, records: Array<Rec> = [], end = 'finished', file = 'console-autopilot.spec.ts'): File => withStories({
      file, title: `autopilot · game ${n}`, retry: 0, monkey: {seed: `ap0:${n}`, presses: 900}, records,
      autopilot: {end, generation: 14, phase: 'end', presses: 900, byUi: {card: 20}, byApi: {}, passes: {ui: 13, api: 0}, tookMs: 600_000, rebuilds: 0},
    }, s);
    const tailedRecord = (over: Partial<Rec> = {}): Rec => ({
      ...rec('presentation-ledger/story-due/bonus-gain', 'defect'),
      dims: {owner: 'startBonusGain', story: 'token:start-bonus', untold: 'ceiling', instead: 'ticked'}, ...over,
    });
    const ownRecord = (story: string, reason: string, tier = 'defect', shown = 'ticked'): Rec => ({
      ...rec(`story/untold/${story}/${reason}`, tier), shape: 'story/untold', family: 'story', dims: {story, untold: reason, instead: shown},
    });
    const judge = async (files: Array<File>, against?: Array<File> | Record<string, unknown>, opts: {zero?: boolean, expect?: number} = {}) => {
      const l = await lib();
      const report = {...l.aggregateCauseFiles(files), stories: l.aggregateStories(files), ...(l.aggregateAutopilot(files) !== undefined ? {autopilot: l.aggregateAutopilot(files)} : {})} as unknown as Report;
      const before = against === undefined ? undefined : Array.isArray(against) ? {...l.aggregateCauseFiles(against), stories: l.aggregateStories(against)} as unknown as Report : against as unknown as Report;
      const diff = before === undefined ? undefined : l.compareReports(report, before);
      return {report, diff, verdict: l.gateVerdict(report, diff, opts), zero: l.gateVerdict(report, diff, {...opts, zero: true})};
    };

    it('THE TALLY, SUMMED: per class per world — opened · told by witness · cut · by design · untold by reason@page · blind · open; the untold rows are the RECORDS\'', async () => {
      const {aggregateStories, renderStories} = await lib();
      const files = [
        game(1, stories({'token:start-bonus': count({opened: 3, told: {touchdown: 2}, untold: {'ceiling@painted': 1}})}), [tailedRecord()]),
        game(2, stories({'token:start-bonus': count({opened: 2, cut: 1, design: 1}), 'card:deal': count({opened: 2, told: {touchdown: 1}, late: 1})},
          {open: {'card:deal': 1}, openAtEnd: {'card:deal': 1}})),
        game(3, stories({'token:start-bonus': count({opened: 2, blind: 2})}, {world: {layout: false}}), [], 'finished', 'autopilot.bottle.ts'),
      ];
      const s = aggregateStories(files);
      expect(Object.keys(s.worlds).sort(), 'the world is the page\'s: a tally of a page with no layout is the bottle\'s').to.deep.eq(['bottle', 'browser']);
      expect(s.worlds.browser.tests).to.eq(2);
      expect(s.worlds.browser.classes['token:start-bonus']).to.deep.eq({family: 'token', opened: 5, told: {touchdown: 2}, late: 0, cut: 1, design: 1, blind: 0, untold: {'ceiling@painted': 1}, open: 0});
      expect(s.worlds.browser.classes['card:deal']).to.deep.include({family: 'card', opened: 2, late: 1, open: 1});
      expect(s.worlds.bottle.classes['token:start-bonus']).to.deep.include({opened: 2, blind: 2});
      expect(s.worlds.browser.totals).to.deep.include({opened: 7, told: 3, cut: 1, design: 1, untold: 1, blind: 0, open: 1});
      expect(s.worlds.browser.byPage).to.deep.eq({painted: 1});
      expect(s.worlds.browser.byWitness).to.deep.include({touchdown: 3});
      // UNTOLD FROM THE RECORDS: the net's record keeps its own class — and is read as the story it cut.
      expect(s.untold['story/untold/token:start-bonus/ceiling']).to.deep.include({tier: 'defect', records: 1, ends: 1, tests: 1});
      expect(s.untold['story/untold/token:start-bonus/ceiling'].shown).to.deep.eq({ticked: 1});
      expect(s.untold['story/untold/token:start-bonus/ceiling'].by).to.deep.eq({'presentation-ledger/story-due': 1});
      expect(s.untold['story/untold/token:start-bonus/ceiling'].first).to.deep.include({title: 'autopilot · game 1', seed: 'ap0:1', world: 'browser'});
      expect(s.channels, 'the two channels agree: one untold counted, one said').to.deep.eq({tallies: 1, records: 1});
      const text = renderStories(s);
      expect(text).to.contain('── THE STORIES (stage 8) — opened 9 · told 3 (touchdown 3; late 1) · cut by the player 1 · by design 1 · UNTOLD 1 (painted 1) · blind 2 · STILL OPEN 1 · tally unread in 0 test(s) ──');
      expect(text).to.contain('world browser — 2 test(s) with a tally');
      expect(text).to.contain('story/untold/token:start-bonus/ceiling');
      expect(text).to.contain('by presentation-ledger/story-due');
    });

    it('THE GATE: a story untold on a painted page is a NEW class BY ITS STORY — even when the net that said it is an old row of the baseline', async () => {
      // (The baseline holds the NET's class — the bottle's holds `presentation-ledger/story-due/*` rows: keyed by `cls`
      // alone, the story such a net cut would never be new.)
      const baseline = {classes: {'presentation-ledger/story-due/bonus-gain': {tier: 'defect', why: 'a real browser, issue #161'}}};
      const tailed = await judge([game(1, stories({'token:start-bonus': count({opened: 1, untold: {'ceiling@painted': 1}})}), [tailedRecord()])], baseline);
      expect(tailed.diff?.newClasses, 'the net\'s class is the baseline\'s').to.deep.eq([]);
      expect((tailed.diff as Diff & {newStories: Array<string>}).newStories).to.deep.eq(['story/untold/token:start-bonus/ceiling']);
      expect(tailed.verdict.reasons).to.deep.eq([
        '1 NEW story class(es) untold on a painted page: story/untold/token:start-bonus/ceiling (shown ticked, by presentation-ledger/story-due)',
      ]);
      // A story's OWN line: one class, one sentence — never also a «NEW defect class».
      const own = await judge([game(1, stories({'token:rail-reward': count({opened: 1, untold: {'mismatch@painted': 1}})}), [ownRecord('token:rail-reward', 'mismatch')])], {classes: {}});
      expect(own.diff?.newClasses).to.deep.eq([]);
      expect(own.verdict.reasons).to.deep.eq(['1 NEW story class(es) untold on a painted page: story/untold/token:rail-reward/mismatch (shown ticked, by its own line)']);
      // A class the baseline holds BY ITS STORY (a row with its issue) is not new; a PLANNED untold is never the gate's.
      const held = await judge([game(1, stories({'token:start-bonus': count({opened: 1, untold: {'ceiling@painted': 1}})}), [tailedRecord()])],
        {classes: {...baseline.classes, 'story/untold/token:start-bonus/ceiling': {tier: 'defect', why: 'issue #161 — a real browser'}}});
      expect(held.verdict.pass).to.eq(true);
      const planned = await judge([game(1, stories({'token:start-bonus': count({opened: 1, untold: {'covered@cover': 1}})}), [ownRecord('token:start-bonus', 'covered', 'planned')])], {classes: {}});
      expect(planned.verdict.pass, 'a stage the player kept covered is the zero bar\'s debt').to.eq(true);
      expect(planned.zero.reasons.join(' | ')).to.contain('ZERO: 1 untold story end(s) of 1 class(es) — story/untold/token:start-bonus/covered ×1 (cover 1)');
    });

    it('THE GATE: a NET\'s record whose own class is new AND whose story is new is TWO KEYS of one record — two sentences, by design (the net\'s issue, the story\'s issue)', async () => {
      // J1 § 6 q1: the net keeps ITS class, family and issue (a hold's ceiling is a freeze signal first); the story is
      // the record's second key. New on both keys, the record is new twice — and `findings.mjs` files both (its net's
      // `new-class`, the story's `story-untold`): never one of them hidden behind the other.
      const both = await judge([game(1, stories({'token:start-bonus': count({opened: 1, untold: {'ceiling@painted': 1}})}), [tailedRecord()])], {classes: {}});
      expect(both.diff?.newClasses).to.deep.eq(['presentation-ledger/story-due/bonus-gain']);
      expect((both.diff as Diff & {newStories: Array<string>}).newStories).to.deep.eq(['story/untold/token:start-bonus/ceiling']);
      expect(both.verdict.reasons).to.deep.eq([
        '1 NEW defect class(es): presentation-ledger/story-due/bonus-gain',
        '1 NEW story class(es) untold on a painted page: story/untold/token:start-bonus/ceiling (shown ticked, by presentation-ledger/story-due)',
      ]);
    });

    it('THE GATE: a class OUT OF BALANCE fails it by name — opened is never more than ended + open', async () => {
      const {verdict, report} = await judge([game(3, stories({'token:start-bonus': count({opened: 2, told: {touchdown: 1}})}))]);
      expect((report as unknown as {stories: StoriesReport}).stories.unbalanced).to.deep.eq([{world: 'browser', test: 'autopilot · game 3', id: 'token:start-bonus', opened: 2, ended: 1, open: 0}]);
      expect(verdict.reasons).to.deep.eq(['the story book does not balance in 1 test(s) — browser · autopilot · game 3 · token:start-bonus: opened 2 ≠ ended 1 + open 0']);
      // A story that stands open is no imbalance — it is counted where it stands.
      expect((await judge([game(3, stories({'token:start-bonus': count({opened: 2, told: {touchdown: 1}})}, {open: {'token:start-bonus': 1}}))])).verdict.pass).to.eq(true);
    });

    it('THE GATE: a story STILL OPEN when a whole game reached its final scoring fails it — any test\'s open story is the zero bar\'s', async () => {
      const open = stories({'card:deal': count({opened: 1})}, {open: {'card:deal': 1}, openAtEnd: {'card:deal': 1}});
      const finished = await judge([game(7, open)]);
      expect(finished.verdict.reasons).to.deep.eq(['1 whole game(s) reached the final scoring with a story still open: autopilot · game 7 (ap0:7) — card:deal ×1']);
      // A walk is no whole game: its open story is debt, never the gate's.
      const walked = await judge([withStories(walk('a', []), open)]);
      expect(walked.verdict.pass).to.eq(true);
      expect(walked.zero.reasons).to.deep.eq(['ZERO: 1 test(s) ended with a story open — monkey · a: card:deal ×1']);
      // A story open at a document the spec itself reloaded is counted (`open`) — never «open at the end».
      expect((await judge([game(7, stories({'card:deal': count({opened: 1})}, {open: {'card:deal': 1}}))])).zero.pass).to.eq(true);
    });

    it('THE GATE: a TALLY THAT WAS NOT READ fails it — a file with no tally, an unread document, a walk whose book never answered; a thrown test is named once', async () => {
      const files = [
        game(1, undefined),
        game(2, stories({}, {unread: 1, unreadWhy: ['the renderer crashed']})),
        game(3, stories({}, {read: 0})),
        withStories(walk('b', []), stories({}, {read: 0})),
        // (A scripted spec that opened no console page has nothing of a book to read.)
        withStories({file: 'console-menu.spec.ts', title: 'the menu opens', retry: 0, records: []}, stories({}, {read: 0})),
        withStories({...game(4, undefined), status: 'harness'} as File, undefined),
        game(5, stories({'card:deal': count({opened: 1, told: {touchdown: 1}})})),
      ];
      const {verdict, report} = await judge(files);
      expect((report as unknown as {stories: StoriesReport}).stories.unread).to.deep.eq([
        'autopilot · game 1 (no tally)', 'autopilot · game 2 (1 document(s) unread: the renderer crashed)', 'autopilot · game 3 (no book answered)', 'monkey · b (no book answered)',
      ]);
      expect(verdict.reasons).to.include('4 test(s) left a file and no story tally read — an unread book is never a zero: ' +
        'autopilot · game 1 (no tally), autopilot · game 2 (1 document(s) unread: the renderer crashed), autopilot · game 3 (no book answered), monkey · b (no book answered)');
    });

    it('THE GATE: a measured story booked BLIND on a page that has layout fails it — only the bottle is blind', async () => {
      const blind = await judge([game(1, stories({'token:start-bonus': count({opened: 2, blind: 2})}))]);
      expect(blind.verdict.reasons).to.deep.eq(['1 measured story class(es) booked blind on a page that has layout — only the bottle is blind: token:start-bonus ×2']);
      const bottle = await judge([game(1, stories({'token:start-bonus': count({opened: 2, blind: 2})}, {world: {layout: false}}), [], 'finished', 'autopilot.bottle.ts')]);
      expect(bottle.verdict.pass, 'the bottle says it is blind, as a number').to.eq(true);
      expect(bottle.zero.pass).to.eq(true);
    });

    it('a healthy pass passes BOTH bars — every story told, cut by the player or by design', async () => {
      const files = [
        game(1, stories({'token:start-bonus': count({opened: 3, told: {touchdown: 2}, cut: 1}), 'card:deal': count({opened: 1, design: 1})})),
        game(2, stories({'token:start-bonus': count({opened: 1, told: {touchdown: 1}, late: 1})})),
      ];
      const {verdict, zero, diff} = await judge(files, {classes: {}});
      expect(verdict).to.deep.eq({pass: true, reasons: []});
      expect(zero).to.deep.eq({pass: true, reasons: []});
      expect((diff as Diff & {newStories: Array<string>}).newStories).to.deep.eq([]);
    });

    it('THE REPORT READS A STORY AS THE BOOK DOES — its pages, its class key, its conservation are `stories.ts`\'s own', async () => {
      const book = await import('../../src/common/diagnostics/stories');
      const l = await lib();
      expect([...l.STORY_PAGES]).to.deep.eq([...book.STORY_PAGES]);
      for (const r of [tailedRecord(), ownRecord('card:deal', 'no-source'), rec(CEILING, 'defect'), {...tailedRecord(), dims: {story: 'token:start-bonus'}}]) {
        expect(l.storyClassOfRecord(r), r.cls).to.eq(book.storyClassOf(r));
      }
      // Conservation over tallies the book would never write too: the same ids named, in the same order.
      const tallies: Array<[Record<string, Count>, Record<string, number>]> = [
        [{'a:x': count({opened: 3, told: {touchdown: 1}, cut: 1})}, {'a:x': 1}],
        [{'a:x': count({opened: 3, told: {touchdown: 1}, cut: 1})}, {}],
        [{'b:y': count({opened: 1, untold: {'ceiling@painted': 1}}), 'a:x': count({opened: 0})}, {'c:z': 1}],
      ];
      for (const [tally, open] of tallies) {
        expect(l.storyUnbalanced(tally, open)).to.deep.eq(book.unbalanced(tally, open));
      }
    });
  });

  it("THE INPUT TYPES' denominator is the code's: a type is in the bar when an input that sends it is built in the scope", async () => {
    const lib = await load();
    const src = (file: string, text: string) => ({file, text});
    const sources = [
      // The inputs: one plain, one abstract with a concrete child, one only an out-of-scope card builds, one only a
      // classic the Redux set replaces builds, one only an out-of-scope ENGINE builds.
      src('src/server/inputs/SelectA.ts', "export class SelectA extends BasePlayerInput { toModel() { return {type: 'a'}; } }"),
      src('src/server/inputs/SelectB.ts', "export abstract class SelectB<T> extends BasePlayerInput<T> { toModel() { return {type: 'b'}; } } " +
        'export class SelectBChild extends SelectB<IProjectCard> {}'),
      src('src/server/inputs/SelectC.ts', "export class SelectC extends BasePlayerInput { toModel() { return {type: 'c'}; } }"),
      src('src/server/inputs/SelectD.ts', "export class SelectD extends BasePlayerInput { toModel() { return {type: 'd'}; } }"),
      src('src/server/inputs/SelectE.ts', "export class SelectE extends BasePlayerInput { toModel() { return {type: 'e'}; } }"),
      src('src/server/cards/base/Uses.ts', 'name: CardName.USES · new SelectA(1); new SelectBChild(2);'),
      src('src/server/cards/community/Other.ts', 'name: CardName.OTHER · new SelectC(3);'),
      src('src/server/cards/turmoil/Classic.ts', 'name: CardName.CLASSIC · new SelectD(4);'),
      src('src/server/underworld/Engine.ts', 'new SelectE(5);'),
    ];
    const reach = lib.inputTypesReach(['a', 'b', 'c', 'd', 'e', 'f'], sources, ['CLASSIC']);
    expect(reach.reachable, 'built in the scope — plainly, and through an abstract parent').to.deep.equal(['a', 'b']);
    expect(reach.excluded.map((x) => `${x.type}: ${x.why}`)).to.deep.equal([
      'c: only the community cards',
      'd: only the classic CLASSIC (the Redux set replaces it)',
      'e: only the underworld engine',
      'f: no server input sends it',
    ]);
  });
});

/*
 * THE SHADOWS (stage 9): what a law still being measured counted is summed and printed — and no bar reads it, the zero bar included.
 */
describe('the shadows of a pass', () => {
  it('are summed by class over the tests, with the first in words — and judged by nothing', async () => {
    const lib = await import(pathToFileURL(path.resolve(__dirname, '../../scripts/monkey-report.mjs')).href) as {
      aggregateShadows: (files: ReadonlyArray<unknown>) => Record<string, {n: number, tests: number, first: string, in: string}> | undefined,
      renderShadows: (shadows: unknown) => string,
      aggregateCauseFiles: (files: ReadonlyArray<unknown>) => {classes: Record<string, unknown>},
    };
    const walk = (title: string, shadows?: Record<string, {n: number, first: string}>) => ({file: 'x', title, retry: 0, records: [], coverage: {keys: [], machines: {}, frames: [], shadows}});
    const files = [
      walk('a', {'cursor/lost/gone/hand:browse': {n: 2, first: 'no cursor'}}),
      walk('b', {'cursor/lost/gone/hand:browse': {n: 1, first: 'another'}, 'crumb/broken/gone/hand:browse': {n: 5, first: 'no line'}}),
      walk('c'),
    ];
    const sum = lib.aggregateShadows(files);
    expect(sum).to.deep.equal({
      'cursor/lost/gone/hand:browse': {n: 3, tests: 2, first: 'no cursor', in: 'a'}, 'crumb/broken/gone/hand:browse': {n: 5, tests: 1, first: 'no line', in: 'b'},
    });
    expect(lib.renderShadows(sum)).to.contain('3 in 2 test(s)  cursor/lost/gone/hand:browse — no cursor (a)');
    expect(lib.aggregateCauseFiles(files).classes, 'no class of the report').to.deep.equal({});
    // …and an instrument that stood apart from the server's view in a whole game stands beside them.
    const lie = {instrument: 'face/Decomposers', shown: '0', applied: '2', heldMs: 4_250, moving: false, where: '1920×1080 | hand'};
    expect(lib.aggregateShadows([{...walk('d'), truth: {views: 9, read: {}, lies: [lie, lie]}}])).to.deep.equal({
      'truth/face': {n: 2, tests: 1, first: 'face/Decomposers shows 0, the view says 2 — 4.3 s; 1920×1080 | hand', in: 'd'},
    });
    expect(lib.aggregateShadows([walk('c')])).to.equal(undefined);
    expect(lib.renderShadows(undefined)).to.equal('');
  });
});
