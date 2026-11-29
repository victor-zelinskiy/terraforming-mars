import {expect} from 'chai';
import * as path from 'path';
import {pathToFileURL} from 'url';

/*
 * THE BLIND LEDGER (FREEZE ZERO, stage M ③ — «an excuse carries its evidence and dies by evidence»): the bottle's blind
 * border over one Autopilot pass, judged against the browser of the SAME pass (a class the browser names is no border —
 * the row falls) and against its ratchet (a row's share of the pass may not exceed its ceiling; the ceilings only fall).
 */
type Klass = {tier: string, records: number, tests: number, first?: {line?: string, title?: string, dims?: Record<string, string>}};
type Report = {totals: {presses: number}, classes: Record<string, Klass>};
type Baseline = {classes: Record<string, {per1000: number}>};
type Row = {cls: string, records: number, games: number, per1000: number, ceiling: number, allowed: number, evidence: string, falsified: boolean, over: boolean,
  creep: boolean, trend: Array<{per1000: number, above: boolean}>};
type Lib = {
  blindClasses: (report: Report) => Record<string, {records: number, games: number, evidence: string}>,
  judgeBlindLedger: (args: {bottle: Report, browser?: Report, baseline: Baseline, previous?: Array<Report>}) => {presses: number, rows: Array<Row>, reasons: Array<string>, pass: boolean},
  lowerBaseline: (baseline: Baseline, bottles: Array<Report>) => Baseline,
  renderBlindLedger: (judged: ReturnType<Lib['judgeBlindLedger']>) => string,
  allowedRecords: (ceilingPer1000: number, presses: number) => number,
};

const load = (): Promise<Lib> => import(pathToFileURL(path.join(__dirname, '..', '..', 'scripts', 'ci', 'blind-ledger.mjs')).href) as Promise<Lib>;

const TAKE = 'wait-graph/ceiling/reveal:take-turn';
const FLIGHT = 'invariant/broken/start-flight:no-source';
const blind = (records: number, evidence = 'CI Autopilot 46279739730 — the browser twins: not once'): Klass =>
  ({tier: 'info', records, tests: records, first: {line: '(the bottle is blind here) a line', dims: {blind: evidence}}});
const bottleOf = (classes: Record<string, Klass>, presses = 10_000): Report => ({totals: {presses}, classes});
const BASELINE: Baseline = {classes: {[TAKE]: {per1000: 0.5}, [FLIGHT]: {per1000: 0.6}}};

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
    expect(lowered.classes[FLIGHT].per1000, 'absent from every pass').to.eq(0);
    const never = lib.lowerBaseline(BASELINE, [bottleOf({[TAKE]: blind(9)})]);
    expect(never.classes[TAKE].per1000, '0.9 is over the ceiling — the ceiling is not raised').to.eq(0.5);
  });
});
