import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {pathToFileURL} from 'url';

/*
 * THE COVERAGE LEDGER OF ONE PASS (FREEZE ZERO, stage M ⑥ — `scripts/ci/coverage-ledger.mjs`): per world, every key of the
 * kernel's state space is walked · declared · open; the gate judges only what ONE pass can prove (a declaration this pass
 * falsified, a move off the universe, a row with no reason, a world missing, no sha) and holds the WINDOW's open keys to a
 * ceiling that only falls. A pass's own open rows are the worklist — never red (every night deals a fresh range).
 */
type Kernel = {walks: number, universe: Array<string>, walked: Array<string>, unlisted: Array<string>};
type Column = {column: Record<string, string>, counts: {walked: number, declared: number, open: number}, falsified: Array<string>, silent: Array<string>, open: Array<string>};
type World = {kernel: Kernel, column: Column, windowOpen: Array<string>};
type Verdict = {pass: boolean, reasons: Array<string>, notes: Array<string>};
type Lib = {
  worldLedger: (raw: unknown, world: string) => Map<string, string>,
  worldColumn: (kernel: Kernel, ledger: Map<string, string>) => Column,
  windowOpen: (world: string, kernel: Kernel, ledger: Map<string, string>, history: Array<unknown>) => Array<string>,
  ledgerVerdict: (input: {sha: string, expect: Array<string>, worlds: Record<string, World>, ceiling: unknown}) => Verdict,
  buildLedger: (input: {sha: string, expect: Array<string>, games: Record<string, number>, worlds: Record<string, World>, verdict: Verdict, windowPasses: number}) => {whole: boolean},
};
type Walked = {readLedger: (file: string, world?: string) => {flows: Record<string, string>, frames: Record<string, string>, moves: Record<string, Record<string, string>>}};

const script = <T>(name: string): Promise<T> => import(pathToFileURL(path.join(__dirname, '..', '..', 'scripts', name)).href) as Promise<T>;

const kernel = (walked: Array<string>, never: Array<string> = [], unlisted: Array<string> = []): Kernel =>
  ({walks: 1, universe: [...walked, ...never].sort(), walked: [...walked].sort(), unlisted});

describe('the coverage ledger of one pass — per world, walked · declared · open; the gate judges what one pass can prove (stage M ⑥)', () => {
  const ledgerOf = (rows: Record<string, string>) => new Map(Object.entries(rows));

  it('a world\'s column: what its games walked, what the ledger declares with its reason, and the rest open', async () => {
    const {worldColumn} = await script<Lib>('ci/coverage-ledger.mjs');
    const column = worldColumn(kernel(['flow · a', 'move frame · x → y'], ['flow · b', 'flow · c']), ledgerOf({'flow · b': 'a test switch'}));
    expect(column.column).to.deep.equal({'flow · a': 'walked', 'flow · b': 'declared', 'flow · c': 'open', 'move frame · x → y': 'walked'});
    expect(column.counts).to.deep.equal({walked: 2, declared: 1, open: 1});
    expect(column.open).to.deep.equal(['flow · c']);
  });

  it('① a declared row this pass WALKED is falsified — red, naming the world and the key', async () => {
    const {worldColumn, ledgerVerdict} = await script<Lib>('ci/coverage-ledger.mjs');
    const k = kernel(['flow · a'], ['flow · b']);
    const column = worldColumn(k, ledgerOf({'flow · a': 'never reached by a game', 'flow · b': 'a failure path'}));
    expect(column.falsified).to.deep.equal(['flow · a']);
    const verdict = ledgerVerdict({sha: 'abc', expect: ['bottle'], worlds: {bottle: {kernel: k, column, windowOpen: []}}, ceiling: {open: {bottle: 0}}});
    expect(verdict.pass).to.equal(false);
    expect(verdict.reasons).to.deep.equal(['bottle: «flow · a» is declared unwalkable and this pass WALKED it — its row falls']);
  });

  it('② a row with no reason, a move off the universe, a world missing, no sha — each red', async () => {
    const {worldColumn, ledgerVerdict} = await script<Lib>('ci/coverage-ledger.mjs');
    const k = kernel(['flow · a'], ['flow · b'], ['move claim · live → gone']);
    const column = worldColumn(k, ledgerOf({'flow · b': '  '}));
    const verdict = ledgerVerdict({sha: '', expect: ['bottle', 'browser'], worlds: {bottle: {kernel: k, column, windowOpen: []}}, ceiling: {open: {bottle: 0}}});
    expect(verdict.pass).to.equal(false);
    expect(verdict.reasons.map((r) => r.replace(/ — .*$/, ''))).to.deep.equal([
      'the ledger carries no commit sha',
      'world «browser» was asked for and carries no coverage',
      'bottle: «flow · b» is declared with no reason',
      'bottle: «move claim · live → gone» was walked and no machine\'s universe holds it',
    ]);
  });

  it('a pass\'s own OPEN rows are never red — they are the worklist', async () => {
    const {worldColumn, ledgerVerdict} = await script<Lib>('ci/coverage-ledger.mjs');
    const k = kernel(['flow · a'], ['flow · b', 'flow · c']);
    const column = worldColumn(k, ledgerOf({}));
    expect(column.open).to.deep.equal(['flow · b', 'flow · c']);
    const verdict = ledgerVerdict({sha: 'abc', expect: ['bottle'], worlds: {bottle: {kernel: k, column, windowOpen: ['flow · b', 'flow · c']}}, ceiling: {open: {bottle: 2}}});
    expect(verdict).to.deep.equal({pass: true, reasons: [], notes: []});
  });

  it('③ the WINDOW: what an earlier whole pass walked is not open; its open count over the ceiling is red, under it a note', async () => {
    const {windowOpen, worldColumn, ledgerVerdict} = await script<Lib>('ci/coverage-ledger.mjs');
    const k = kernel(['flow · a'], ['flow · b', 'flow · c', 'flow · d']);
    const ledger = ledgerOf({'flow · d': 'a test switch'});
    const history = [{kernel: {worlds: {bottle: {walked: ['flow · b']}}}}, {kernel: {worlds: {browser: {walked: ['flow · c']}}}}];
    const open = windowOpen('bottle', k, ledger, history);
    expect(open, 'b was walked by an earlier pass of this world; c only by another world; d is declared').to.deep.equal(['flow · c']);
    const world = {kernel: k, column: worldColumn(k, ledger), windowOpen: open};
    const rose = ledgerVerdict({sha: 'abc', expect: ['bottle'], worlds: {bottle: world}, ceiling: {open: {bottle: 0}}});
    expect(rose.reasons).to.deep.equal(['bottle: the window\'s open keys rose 0 → 1 — a key no recent pass walks and nobody declared']);
    const fell = ledgerVerdict({sha: 'abc', expect: ['bottle'], worlds: {bottle: world}, ceiling: {open: {bottle: 3}}});
    expect(fell.pass).to.equal(true);
    expect(fell.notes).to.deep.equal(['bottle: the window\'s open keys fell 3 → 1 — lock it in: lower the ceiling']);
    const none = ledgerVerdict({sha: 'abc', expect: ['bottle'], worlds: {bottle: world}, ceiling: {}});
    expect(none.reasons.map((r) => r.replace(/ \(.*$/, ''))).to.deep.equal(['bottle: no ceiling for its window\'s open keys']);
  });

  it('a pass is WHOLE only with every world asked for, each with its games — the only kind the window reads', async () => {
    const {worldColumn, buildLedger} = await script<Lib>('ci/coverage-ledger.mjs');
    const k = kernel(['flow · a']);
    const world = {kernel: k, column: worldColumn(k, ledgerOf({})), windowOpen: []};
    const verdict = {pass: true, reasons: [], notes: []};
    expect(buildLedger({sha: 'abc', expect: ['bottle'], games: {bottle: 1}, worlds: {bottle: world}, verdict, windowPasses: 1}).whole).to.equal(true);
    expect(buildLedger({sha: 'abc', expect: ['bottle'], games: {bottle: 24}, worlds: {bottle: world}, verdict, windowPasses: 1}).whole, 'one game of 24').to.equal(false);
    expect(buildLedger({sha: 'abc', expect: ['bottle', 'player'], games: {}, worlds: {bottle: world}, verdict, windowPasses: 1}).whole, 'a world missing').to.equal(false);
  });

  /*
   * THE LEDGER FILE ITSELF (`tests/client/bottle/autopilotUnwalked.json`, per world) — every row says why ONE pass of its world
   * may leave the key unwalked, and the rows only shrink: their count per world is held EXACTLY by the ceiling file, so a
   * row added is a number raised in the same diff (the per-pass gate can never turn green by a row added unseen).
   */
  describe('the per-world ledger and its ceilings', () => {
    const bottleDir = path.join(__dirname, '..', 'client', 'bottle');
    const raw = JSON.parse(fs.readFileSync(path.join(bottleDir, 'autopilotUnwalked.json'), 'utf8')) as {worlds: Record<string, unknown>};
    const ceiling = JSON.parse(fs.readFileSync(path.join(bottleDir, 'autopilotOpenCeiling.json'), 'utf8')) as {open: Record<string, number>, declared: Record<string, number>};

    it('it names the three worlds, and the ceilings name the same', () => {
      expect(Object.keys(raw.worlds).sort()).to.deep.equal(['bottle', 'browser', 'player']);
      expect(Object.keys(ceiling.open).sort()).to.deep.equal(['bottle', 'browser', 'player']);
      expect(Object.keys(ceiling.declared).sort()).to.deep.equal(['bottle', 'browser', 'player']);
    });

    it('every row of every world says why — and each world\'s row count is the ceiling\'s, exactly', async () => {
      const {worldLedger} = await script<Lib>('ci/coverage-ledger.mjs');
      for (const world of Object.keys(raw.worlds)) {
        const rows = worldLedger(raw, world);
        expect([...rows].filter(([, why]) => String(why).trim() === '').map(([key]) => key), `${world}: declared with no reason`).to.deep.equal([]);
        expect(rows.size, `${world}: the rows only shrink — a row added or dropped moves \`declared\` in autopilotOpenCeiling.json in the same diff`)
          .to.equal(ceiling.declared[world]);
      }
    });

    it('the stage-4 reader takes a world\'s own rows, and for the union the rows every world declares', async () => {
      const {readLedger} = await script<Walked>('kernel-walked.mjs');
      const file = path.join(bottleDir, 'autopilotUnwalked.json');
      const own = readLedger(file, 'browser');
      const union = readLedger(file);
      expect(Object.keys(own.flows).length).to.be.above(0);
      for (const key of Object.keys(union.flows)) {
        expect(Object.keys(raw.worlds).every((world) => ((raw.worlds[world] as {flows: Record<string, string>}).flows[key]) !== undefined), key).to.equal(true);
      }
    });
  });
});
