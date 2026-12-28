import {expect} from 'chai';
import * as path from 'path';
import {pathToFileURL} from 'url';

/*
 * THE BLIND LEDGER (FREEZE ZERO, stage M ③ — «an excuse carries its evidence and dies by evidence»): the bottle's blind
 * border over one Autopilot pass, judged against the browser of the SAME pass (a class the browser names is no border —
 * the row falls) and against its ratchet (a row's share of the pass may not exceed its ceiling; the ceilings only fall).
 */
type InGame = {records: number, lines: number, titles?: {records: string, lines: string}, /** (a report of 2026-11-30) */ title?: string};
type Klass = {tier: string, records: number, lines?: number, tests: number, inGame?: InGame, first?: {line?: string, title?: string, dims?: Record<string, string>}};
type Report = {totals: {presses: number, walks?: number}, classes: Record<string, Klass>};
type Baseline = {wholePass?: number, classes: Record<string, {per1000: number, linesPer1000: number, recordsInGame: number, linesInGame: number}>};
type Lines = {count: number | undefined, per1000: number, ceiling: number, allowed: number, over: boolean, creep: boolean, trend: Array<{per1000: number, above: boolean}>};
type Row = {cls: string, records: number, games: number, per1000: number, ceiling: number, allowed: number, evidence: string, falsified: boolean, over: boolean,
  creep: boolean, trend: Array<{per1000: number, above: boolean}>, lines: Lines};
type Lib = {
  blindClasses: (report: Report) => Record<string, {records: number, lines?: number, games: number, evidence: string}>,
  judgeBlindLedger: (args: {bottle: Report, browser?: Report, browsers?: Array<Report>, baseline: Baseline, previous?: Array<Report>,
    border?: Array<string>, excused?: Array<string>, requireBrowser?: boolean}) => {presses: number, rows: Array<Row>, reasons: Array<string>, pass: boolean, judgedBy: number},
  borderPatterns: (source: string) => Array<string>,
  lowerBaseline: (baseline: Baseline, bottles: Array<Report>) => Baseline,
  renderBlindLedger: (judged: ReturnType<Lib['judgeBlindLedger']>) => string,
  allowedRecords: (ceilingPer1000: number, presses: number) => number,
};

const load = (): Promise<Lib> => import(pathToFileURL(path.join(__dirname, '..', '..', 'scripts', 'ci', 'blind-ledger.mjs')).href) as Promise<Lib>;

const TAKE = 'wait-graph/ceiling/reveal:take-turn';
const FLIGHT = 'invariant/broken/start-flight:no-source';
/** (A game of its own for every record, unless `inGame` says otherwise — its lines spread over them evenly.) */
const blind = (records: number, evidence = 'CI Autopilot 46279739730 — the browser twins: not once', lines = records,
  inGame: InGame = {records: 1, lines: Math.ceil(lines / Math.max(records, 1)), titles: {records: 'autopilot · game 1', lines: 'autopilot · game 1'}}): Klass =>
  ({tier: 'info', records, lines, tests: records, inGame, first: {line: '(the bottle is blind here) a line', dims: {blind: evidence}}});
const bottleOf = (classes: Record<string, Klass>, presses = 10_000, walks = 24): Report => ({totals: {presses, walks}, classes});
const BASELINE: Baseline = {wholePass: 24, classes: {
  [TAKE]: {per1000: 0.5, linesPer1000: 0.5, recordsInGame: 4, linesInGame: 11},
  [FLIGHT]: {per1000: 0.6, linesPer1000: 4.253, recordsInGame: 1, linesInGame: 12},
}};

describe('the blind ledger — the bottle\'s border judged by the browser of the same pass and by its ratchet', () => {
  it('a blind class within its ceiling, the browser silent: pass — and the row prints its evidence', async () => {
    const lib = await load();
    const judged = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: blind(4)}), browser: bottleOf({}), baseline: BASELINE});
    expect(judged.pass).to.eq(true);
    expect(judged.rows).to.have.length(1);
    expect(judged.rows[0]).to.include({cls: TAKE, records: 4, per1000: 0.4, ceiling: 0.5, allowed: 9, falsified: false, over: false});
    expect(lib.renderBlindLedger(judged)).to.contain('evidence: CI Autopilot 46279739730');
  });

  it('FALSIFIED — the browser of the same pass names the class: red, whatever the share', async () => {
    const lib = await load();
    const judged = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: blind(1)}), browser: bottleOf({[TAKE]: {tier: 'defect', records: 1, tests: 1}}), baseline: BASELINE});
    expect(judged.pass).to.eq(false);
    expect(judged.rows[0].falsified).to.eq(true);
    expect(judged.reasons.join(' ')).to.contain('FALSIFIED').and.to.contain(TAKE);
  });

  it('THE RATCHET — a share is a COUNT: its ceiling allows the expected count and its noise; an EXPLOSION is red', async () => {
    const lib = await load();
    expect(lib.allowedRecords(0.5, 10_000), 'expected 5, noise 2·√5').to.eq(9);
    expect(lib.allowedRecords(0, 10_000), 'a ceiling of 0 allows nothing').to.eq(0);
    const noise = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: blind(7)}), browser: bottleOf({}), baseline: BASELINE});
    expect(noise.pass, '0.7 / 1000 over a ceiling of 0.5 — within the noise of one pass').to.eq(true);
    const over = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: blind(20)}), browser: bottleOf({}), baseline: BASELINE});
    expect(over.pass, '2.0 / 1000 — four times the ceiling').to.eq(false);
    expect(over.rows[0]).to.include({allowed: 9, over: true});
    expect(over.reasons.join(' ')).to.contain('THE RATCHET');
    const stray = lib.judgeBlindLedger({bottle: bottleOf({'wait-graph/ceiling/a-new:blind': blind(1)}), baseline: BASELINE});
    expect(stray.pass, 'no ceiling — any record is over').to.eq(false);
    expect(stray.rows[0].ceiling).to.eq(0);
  });

  // CI Autopilot 46328549190 (2026-11-30): a scene that armed itself again after every abort waited out the same ceiling
  // hundreds of times. The page's journal folds a repeated line into ONE record with a count, so the pass read 3 records
  // of the class — and the ratchet, which counted records, said «ok» over 355 lines of it.
  it('THE LOOP — a record is a FOLD of its repeats: a class within its records and exploding in its LINES is red', async () => {
    const lib = await load();
    const HOVER = 'wait-graph/ceiling/board-card-bonus:hover';
    const baseline: Baseline = {wholePass: 24, classes: {[HOVER]: {per1000: 0.185, linesPer1000: 0.185, recordsInGame: 4, linesInGame: 4}}};
    const evidence = 'CI Autopilot 45313803575 (24 games)';
    const looped = lib.judgeBlindLedger({bottle: bottleOf({[HOVER]: blind(3, evidence, 355)}, 28_838), browser: bottleOf({}), baseline});
    expect(looped.rows[0], 'three records — within the ceiling of the records').to.include({records: 3, over: false});
    expect(looped.rows[0].lines).to.include({count: 355, over: true});
    expect(looped.pass, '355 lines of it are not').to.eq(false);
    expect(looped.reasons.join(' ')).to.contain('THE RATCHET').and.to.contain('355 lines').and.to.contain(HOVER);
    expect(lib.renderBlindLedger(looped)).to.contain('OVER').and.to.contain('355 lines');
    const usual = lib.judgeBlindLedger({bottle: bottleOf({[HOVER]: blind(4, evidence, 4)}, 27_038), browser: bottleOf({}), baseline});
    expect(usual.pass, 'the pass before it: a line a record').to.eq(true);
  });

  it('THE CREEP and the falling ceilings hold the LINES apart from the records', async () => {
    const lib = await load();
    const evidence = 'a run';
    const pass = (lines: number): Report => bottleOf({[TAKE]: blind(2, evidence, lines)});
    const creeping = lib.judgeBlindLedger({bottle: pass(7), baseline: BASELINE, previous: [pass(6), pass(8)]});
    expect(creeping.rows[0], 'the records stand under their ceiling').to.include({over: false, creep: false});
    expect(creeping.rows[0].lines).to.include({over: false, creep: true});
    expect(creeping.pass).to.eq(false);
    expect(creeping.reasons.join(' ')).to.contain('THE CREEP').and.to.contain('lines');
    const lowered = lib.lowerBaseline(BASELINE, [pass(3), pass(4)]);
    expect(lowered.classes[TAKE], 'each measure falls to its own worst').to.deep.eq({per1000: 0.2, linesPer1000: 0.4, recordsInGame: 1, linesInGame: 2});
    expect(lib.lowerBaseline(BASELINE, [pass(9)]).classes[TAKE].linesPer1000, 'never raised').to.eq(0.5);
  });

  it('NO SILENT COUNT — a class with no ceiling for its lines allows none; a report that counts no lines is red', async () => {
    const lib = await load();
    const unset = {classes: {[TAKE]: {per1000: 0.5}}} as unknown as Baseline;
    expect(lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: blind(1)}), baseline: unset}).pass, 'a ceiling never set is 0').to.eq(false);
    const {lines: _, ...uncounted} = blind(1);
    const judged = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: uncounted}), baseline: BASELINE});
    expect(judged.pass).to.eq(false);
    expect(judged.reasons.join(' ')).to.contain('UNCOUNTED').and.to.contain(TAKE);
    const {inGame: __, ...unspread} = blind(1);
    const spread = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: unspread}), baseline: BASELINE});
    expect(spread.pass, 'a report that says nothing of its worst game is no better').to.eq(false);
    expect(spread.reasons.join(' ')).to.contain('UNCOUNTED').and.to.contain('one game');
  });

  // CI Autopilot 46359476892 (2026-11-30): ONE game, clean, 8 lines of `start-flight:no-source` in 871 presses — the
  // median game's count (288 games: 8, at most 12). A share measured over passes of 24 games and more, where most games
  // never reach that class's start, allowed this one seven: red by construction.
  it('A SMALL PASS — a share is judged over the games it was measured on; fewer are judged game by game', async () => {
    const lib = await load();
    const clean = (walks: number): ReturnType<Lib['judgeBlindLedger']> =>
      lib.judgeBlindLedger({bottle: bottleOf({[FLIGHT]: blind(1, 'a run', 8)}, 871, walks), browser: bottleOf({}), baseline: BASELINE});
    expect(clean(1).pass, 'one clean game').to.eq(true);
    expect(clean(1).rows[0].lines, '(its share is over, and says so)').to.include({count: 8, allowed: 7, over: false});
    expect(lib.renderBlindLedger(clean(1))).to.contain('1 game(s)').and.to.contain('game by game');
    expect(clean(24).pass, 'the same count over a whole pass is judged as ever').to.eq(false);
    expect(clean(23).pass, 'the edge: one game short of the passes it was measured on').to.eq(true);
  });

  it('THE GAME — a loop inside ONE game is red in any pass, however small or large it is', async () => {
    const lib = await load();
    // The control runs of 2026-11-30 (46351358281 …): one game, one record of the hover's ceiling, 59 – 258 lines of it.
    const HOVER = 'wait-graph/ceiling/board-card-bonus:hover';
    const baseline: Baseline = {wholePass: 24, classes: {[HOVER]: {per1000: 0.185, linesPer1000: 0.185, recordsInGame: 4, linesInGame: 4}}};
    const looped = lib.judgeBlindLedger({bottle: bottleOf({[HOVER]: blind(1, 'a run', 59, {records: 1, lines: 59, titles: {records: 'autopilot · game 160001', lines: 'autopilot · game 160001'}})}, 890, 1), baseline});
    expect(looped.pass, 'a single game').to.eq(false);
    expect(looped.reasons.join(' ')).to.contain('THE GAME').and.to.contain('59 lines').and.to.contain('160001');
    expect(lib.renderBlindLedger(looped)).to.contain('OVER');
    // …and hidden in a pass so large that its whole share is nothing: the share says «ok», the game does not.
    const hidden = lib.judgeBlindLedger({bottle: bottleOf({[HOVER]: blind(2, 'a run', 12, {records: 1, lines: 11, titles: {records: 'autopilot · game 7', lines: 'autopilot · game 7'}})}, 60_000, 48), baseline});
    expect(hidden.rows[0].lines, 'twelve lines in sixty thousand presses').to.include({over: false});
    expect(hidden.pass, 'eleven of them in one game').to.eq(false);
    const many = lib.judgeBlindLedger({bottle: bottleOf({[HOVER]: blind(9, 'a run', 9, {records: 9, lines: 9, titles: {records: 'autopilot · game 7', lines: 'autopilot · game 7'}})}, 60_000, 48), baseline});
    expect(many.reasons.join(' '), 'and nine RECORDS in one').to.contain('THE GAME').and.to.contain('9 records');
    const usual = lib.judgeBlindLedger({bottle: bottleOf({[HOVER]: blind(4, 'a run', 4, {records: 4, lines: 4})}, 27_038), baseline});
    expect(usual.pass, 'the worst game of the passes the ceilings come from').to.eq(true);
    expect(lib.judgeBlindLedger({bottle: bottleOf({'wait-graph/ceiling/a-new:blind': blind(1)}, 871, 1), baseline}).pass,
      'a class with no ceilings allows none in a small pass too').to.eq(false);
  });

  it('THE GAME names the game of ITS OWN measure — the one to replay', async () => {
    const lib = await load();
    const titles = {records: 'autopilot · game 41', lines: 'autopilot · game 77'};
    const both = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: blind(20, 'a run', 60, {records: 9, lines: 30, titles})}, 60_000, 48), baseline: BASELINE});
    const reason = (what: string) => both.reasons.find((r) => r.startsWith('THE GAME') && r.includes(what)) ?? '';
    expect(reason('9 records')).to.contain('game 41').and.not.to.contain('game 77');
    expect(reason('30 lines')).to.contain('game 77').and.not.to.contain('game 41');
    const printed = lib.renderBlindLedger(both);
    expect(printed).to.contain('game 41').and.to.contain('game 77');
    // A report made before each measure had its own game still names the one it has.
    const old = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: blind(1, 'a run', 30, {records: 1, lines: 30, title: 'autopilot · game 5'})}, 900, 1), baseline: BASELINE});
    expect(old.reasons.join(' ')).to.contain('30 lines').and.to.contain('game 5');
  });

  it('THE CREEP and the falling ceilings read whole passes alone', async () => {
    const lib = await load();
    const small = (lines: number): Report => bottleOf({[FLIGHT]: blind(1, 'a run', lines)}, 871, 1);
    const whole = (records: number): Report => bottleOf({[TAKE]: blind(records)});
    expect(lib.judgeBlindLedger({bottle: small(8), baseline: BASELINE, previous: [small(8), small(8)]}).pass, 'three single games are no drift').to.eq(true);
    const single = bottleOf({[TAKE]: blind(1)}, 871, 1);
    const creeping = lib.judgeBlindLedger({bottle: whole(7), baseline: BASELINE, previous: [whole(6), single, whole(8)]});
    expect(creeping.rows[0].trend.map((t) => t.per1000), 'a single game between two whole passes is no point of the trend').to.deep.eq([0.6, 0.8, 0.7]);
    expect(creeping.pass, 'and hides no drift').to.eq(false);
    expect(lib.lowerBaseline(BASELINE, [single]), 'nothing falls by a small pass').to.deep.eq(BASELINE);
  });

  it('a pass with no browser half: the ratchet alone; a defect class of the bottle is no blind row', async () => {
    const lib = await load();
    const judged = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: blind(2), 'liveness/stall/x': {tier: 'defect', records: 3, tests: 3, first: {line: 'a stall'}}}), baseline: BASELINE});
    expect(judged.pass).to.eq(true);
    expect(judged.rows.map((r) => r.cls)).to.deep.eq([TAKE]);
    expect(judged.rows[0].falsified).to.eq(false);
  });

  it('a blind record is known by its evidence OR by the blind prefix of its line (reports filed before the evidence travelled)', async () => {
    const lib = await load();
    const classes = lib.blindClasses(bottleOf({
      [TAKE]: blind(1),
      [FLIGHT]: {tier: 'info', records: 2, tests: 2, first: {line: '(the bottle is blind here) [invariant] start-flight', dims: {}}},
      'invariant/broken/other': {tier: 'info', records: 1, tests: 1, first: {line: 'an info line of the game', dims: {}}},
    }));
    expect(Object.keys(classes).sort()).to.deep.eq([FLIGHT, TAKE].sort());
    expect(classes[FLIGHT].evidence).to.eq('');
  });

  it('THE CREEP — above the ceiling\'s expected count (inside the band) in three passes in a row is red; two of three is not', async () => {
    const lib = await load();
    // The ceiling 0.5 / 1000 over 10 000 presses expects 5 and allows 9: 7 is inside the band, above the expectation.
    const creeping = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: blind(7)}), baseline: BASELINE, previous: [bottleOf({[TAKE]: blind(6)}), bottleOf({[TAKE]: blind(8)})]});
    expect(creeping.pass, '0.6 → 0.8 → 0.7, every one over 0.5').to.eq(false);
    expect(creeping.rows[0]).to.include({over: false, creep: true});
    expect(creeping.reasons.join(' ')).to.contain('THE CREEP').and.to.contain('0.6 → 0.8 → 0.7');
    expect(lib.renderBlindLedger(creeping)).to.contain('trend: 0.6↑ → 0.8↑ → 0.7↑');
    const once = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: blind(7)}), baseline: BASELINE, previous: [bottleOf({[TAKE]: blind(3)}), bottleOf({[TAKE]: blind(8)})]});
    expect(once.pass, 'one pass under the expectation breaks the run').to.eq(true);
    const short = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: blind(7)}), baseline: BASELINE, previous: [bottleOf({[TAKE]: blind(8)})]});
    expect(short.pass, 'two passes of history are not three').to.eq(true);
    expect(short.rows[0].trend.map((t) => t.per1000)).to.deep.eq([0.8, 0.7]);
  });

  it('the ceilings ONLY FALL — lowered to the worst of the passes given, never raised; a class absent everywhere drops to 0', async () => {
    const lib = await load();
    const lowered = lib.lowerBaseline(BASELINE, [bottleOf({[TAKE]: blind(3)}), bottleOf({[TAKE]: blind(4)}), bottleOf({[TAKE]: blind(9)}, 100_000)]);
    expect(lowered.classes[TAKE].per1000, 'the worst of 0.3 · 0.4 · 0.09 — under the old 0.5').to.eq(0.4);
    expect(lowered.classes[FLIGHT], 'absent from every pass').to.deep.eq({per1000: 0, linesPer1000: 0, recordsInGame: 0, linesInGame: 0});
    const never = lib.lowerBaseline(BASELINE, [bottleOf({[TAKE]: blind(9)})]);
    expect(never.classes[TAKE].per1000, '0.9 is over the ceiling — the ceiling is not raised').to.eq(0.5);
  });

  /*
   * EVERY EXCUSE FALLS BY EVIDENCE — not only the ones the bottle happened to name in this pass (stage M ③, the gap of
   * 2026-12-03: the falsification read only the classes the bottle filed, so a row the browser named in a pass where the
   * bottle did not was never caught; the player lane — a real browser too — was never read; and a pass with no browser
   * half judged nothing and said nothing).
   */
  const BORDER = ['^wait-graph/ceiling/reveal:take-turn$', '^invariant/broken/start-flight:no-source$'];
  const named = (cls: string): Report => bottleOf({[cls]: {tier: 'defect', records: 1, tests: 1}});

  it('FALSIFIED — a row of the border that the browser names is red EVEN IF the bottle did not file it in this pass', async () => {
    const lib = await load();
    const judged = lib.judgeBlindLedger({bottle: bottleOf({}), browsers: [named(FLIGHT)], baseline: BASELINE, border: BORDER});
    expect(judged.pass).to.eq(false);
    expect(judged.reasons.join(' ')).to.contain('FALSIFIED').and.to.contain(FLIGHT);
    // The control: the same border, a browser that names none of it — pass.
    expect(lib.judgeBlindLedger({bottle: bottleOf({}), browsers: [named('wait-graph/ceiling/elsewhere')], baseline: BASELINE, border: BORDER}).pass).to.eq(true);
  });

  it('FALSIFIED — the PLAYER lane is a real browser too: any browser report given falsifies', async () => {
    const lib = await load();
    const judged = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: blind(1)}), browsers: [bottleOf({}), named(TAKE)], baseline: BASELINE, border: BORDER});
    expect(judged.pass).to.eq(false);
    expect(judged.judgedBy, 'two browser reports read').to.eq(2);
    expect(judged.reasons.join(' ')).to.contain('FALSIFIED').and.to.contain(TAKE);
  });

  it('FALSIFIED — an EXCUSED defect of the bottle gate (its baseline) that a browser names is red: an excuse dies by evidence', async () => {
    const lib = await load();
    const excused = 'wait-graph/ceiling/board-card-bonus:hover';
    const judged = lib.judgeBlindLedger({bottle: bottleOf({}), browsers: [named(excused)], baseline: BASELINE, border: [], excused: [excused]});
    expect(judged.pass).to.eq(false);
    expect(judged.reasons.join(' ')).to.contain('FALSIFIED').and.to.contain(excused);
  });

  it('NOT JUDGED — a pass with no browser half says so; it is red when the pass requires one (a scheduled pass)', async () => {
    const lib = await load();
    const quiet = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: blind(1)}), baseline: BASELINE, border: BORDER});
    expect(quiet.pass, 'asked by hand, with no browser half: the ratchet alone, and it is said').to.eq(true);
    expect(lib.renderBlindLedger(quiet)).to.contain('falsification NOT JUDGED');
    const required = lib.judgeBlindLedger({bottle: bottleOf({[TAKE]: blind(1)}), baseline: BASELINE, border: BORDER, requireBrowser: true});
    expect(required.pass).to.eq(false);
    expect(required.reasons.join(' ')).to.contain('NOT JUDGED');
  });

  it('the border is read off the bottle\'s own source — every row\'s pattern, nothing else', async () => {
    const lib = await load();
    const fs = await import('fs');
    const source = fs.readFileSync(path.join(__dirname, '..', 'client', 'bottle', 'consoleBottle.ts'), 'utf8');
    const patterns = lib.borderPatterns(source);
    expect(patterns.length, 'every row of LAYOUT_BLIND').to.be.greaterThan(5);
    expect(patterns.every((p) => new RegExp(p) instanceof RegExp)).to.eq(true);
    expect(patterns.some((p) => new RegExp(p).test(FLIGHT)), 'a known row').to.eq(true);
  });
});
