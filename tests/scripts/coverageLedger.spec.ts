import {expect} from 'chai';
import * as fs from 'fs';
import * as os from 'os';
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
type Silence = {key: string, seen: number, of: number, silent: number};
type World = {kernel: Kernel, column: Column, windowOpen: Array<string>, vanished?: Array<Silence>};
type Verdict = {pass: boolean, reasons: Array<string>, notes: Array<string>};
type Lib = {
  worldLedger: (raw: unknown, world: string) => Map<string, string>,
  worldColumn: (kernel: Kernel, ledger: Map<string, string>) => Column,
  windowOpen: (world: string, kernel: Kernel, ledger: Map<string, string>, history: Array<unknown>, part?: string, record?: unknown) => Array<string>,
  vanishedKeys: (world: string, kernel: Kernel, ledger: Map<string, string>, history: Array<unknown>, part?: string) => Array<Silence>,
  learnRecord: (record: unknown, ledgers: Array<unknown>) => {record: {runs: Array<number>, worlds: Record<string, Record<string, Array<string>>>}, added: Array<string>},
  ledgerVerdict: (input: {sha: string, expect: Array<string>, worlds: Record<string, World>, ceiling: unknown, cards?: Record<string, World>, types?: Record<string, World>, narrow?: Array<string>}) => Verdict,
  worldTypeLedger: (raw: unknown, world: string) => Map<string, string>,
  typesOfWorld: (files: Array<unknown>, reachable: Array<string>) => (Kernel & {excluded: Array<{type: string, why: string}>}) | undefined,
  worldCardLedger: (raw: unknown, world: string) => Map<string, string>,
  cardsOfWorld: (files: Array<unknown>, scope: Array<{name: string}>) => (Kernel & {offScope: Array<string>, notWalked: Array<string>}) | undefined,
  buildLedger: (input: {sha: string, expect: Array<string>, games: Record<string, number>, worlds: Record<string, World>, verdict: Verdict, windowPasses: number, cards?: Record<string, World>, types?: Record<string, World>}) => {whole: boolean},
  comparablePass: (earlier: unknown, games: Record<string, number>) => boolean,
  widerPass: (earlier: unknown, games: Record<string, number>) => boolean,
  readHistory: (dir: string, k: number, games?: Record<string, number>) => Array<{run: number}>,
  narrowWorlds: (games?: Record<string, number>) => Array<string>,
  historyFull: (dir: string, k: number, games: Record<string, number>) => boolean,
  historyOfWorld: (dir: string, k: number, world: string, games?: Record<string, number>) => Array<{run: number}>,
};
type Walked = {readLedger: (file: string, world?: string) => {flows: Record<string, string>, frames: Record<string, string>, moves: Record<string, Record<string, string>>}};

const script = <T>(name: string): Promise<T> => import(pathToFileURL(path.join(__dirname, '..', '..', 'scripts', name)).href) as Promise<T>;

const kernel = (walked: Array<string>, never: Array<string> = [], unlisted: Array<string> = []): Kernel =>
  ({walks: 1, universe: [...walked, ...never].sort(), walked: [...walked].sort(), unlisted});

describe('the coverage ledger of one pass — per world, walked · declared · open; the gate judges what one pass can prove (stage M ⑥)', () => {
  const ledgerOf = (rows: Record<string, string>) => new Map(Object.entries(rows));

  before(async function() {
    // The input types' reach is read off the checkout's server sources (`reachableInputTypes`, once per process) and
    // every aggregate asks it. The walk of the tree owns THIS hook's budget, never a row's 2 s: on a loaded laptop it
    // took a «types» row past mocha's 2000 ms (149 ms on CI) — tests.md ⑤, a static read owns its budget.
    // eslint-disable-next-line no-invalid-this
    this.timeout(60_000);
    const {reachableInputTypes} = await script<{reachableInputTypes: () => {reachable: Array<string>}}>('monkey-report.mjs');
    reachableInputTypes();
  });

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

  it('③′ the WINDOW reads COMPARABLE passes only: a narrow repeat never stands in a wider pass\'s window, a wider pass always in a narrower one\'s', async () => {
    const {comparablePass, widerPass, readHistory} = await script<Lib>('ci/coverage-ledger.mjs');
    const pass = (run: number, games: Record<string, number>) => ({
      run, whole: true, games, kernel: {worlds: Object.fromEntries(Object.entries(games).map(([w, n]) => [w, {walks: n, walked: []}]))},
    });
    const full = pass(100, {bottle: 24, browser: 24, player: 6});
    const repeat = pass(200, {browser: 1});
    expect(comparablePass(repeat, {bottle: 24, browser: 24, player: 6}), 'one game against 24').to.equal(false);
    expect(comparablePass(full, {browser: 1}), 'a whole pass behind a repeat').to.equal(true);
    expect(comparablePass(pass(150, {bottle: 1}), {browser: 1}), 'no world shared').to.equal(false);
    expect(comparablePass(repeat, {}), 'no games named — every whole pass').to.equal(true);
    expect(widerPass(full, {browser: 1}), 'a whole pass is wider than a repeat').to.equal(true);
    expect(widerPass(repeat, {browser: 1}), 'a repeat is no wider than a repeat').to.equal(false);
    expect(widerPass(full, {bottle: 24, browser: 24, player: 6}), 'nor a whole pass than a whole pass').to.equal(false);
    // A ledger with no `games` is read by its kernel's `walks` — ONE PER GAME (`aggregateCoverage` counts a game's
    // record file once), never its walked keys: an old one-game ledger is no wider pass for having walked 150 keys.
    const old = (walks: number) => ({run: 50, whole: true, kernel: {worlds: {browser: {walks, walked: Array.from({length: 150}, (_, i) => `k${i}`)}}}});
    expect(comparablePass(old(24), {browser: 24}), 'twenty-four games').to.equal(true);
    expect(comparablePass(old(1), {browser: 24}), 'one game, 150 keys walked').to.equal(false);
    // The history: the three repeats are NEWER than the whole pass — a 24-game pass still reads the whole one.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-window-'));
    try {
      const write = (ledger: unknown, id: number) => {
        fs.mkdirSync(path.join(dir, String(id)));
        fs.writeFileSync(path.join(dir, String(id), 'coverage-ledger.json'), JSON.stringify(ledger));
      };
      write(full, 100);
      write(pass(200, {browser: 1}), 200);
      write(pass(201, {browser: 1}), 201);
      write(pass(202, {browser: 1}), 202);
      expect(readHistory(dir, 3, {bottle: 24, browser: 24, player: 6}).map((l) => l.run), 'a 24-game pass').to.deep.equal([100]);
      // A repeat's window is the WIDER passes first — the whole pass its ceilings were read off — then its newest equals
      // (the proof run of 2026-12-06 read three repeats and stood at 138 open against 16).
      expect(readHistory(dir, 3, {browser: 1}).map((l) => l.run), 'a repeat: the whole pass first, then its equals').to.deep.equal([100, 202, 201]);
      expect(readHistory(dir, 4, {browser: 1}).map((l) => l.run)).to.deep.equal([100, 202, 201, 200]);
    } finally {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });

  it('③″ the window is ONE WORLD\'s: a pass of another world takes no place in it, and the workflow fetches earlier passes until it is there — never ten of any width', async () => {
    const {historyFull, historyOfWorld} = await script<Lib>('ci/coverage-ledger.mjs');
    const pass = (run: number, games: Record<string, number>) => ({
      run, whole: true, games, kernel: {worlds: Object.fromEntries(Object.entries(games).map(([w, n]) => [w, {walks: n, walked: []}]))},
    });
    const repeat = {browser: 1};
    const nightly = {bottle: 24, browser: 24, player: 6};
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-full-'));
    try {
      const write = (ledger: {run: number}) => {
        fs.mkdirSync(path.join(dir, String(ledger.run)));
        fs.writeFileSync(path.join(dir, String(ledger.run), 'coverage-ledger.json'), JSON.stringify(ledger));
      };
      for (let run = 300; run < 312; run++) {
        write(pass(run, {browser: 1}));
      }
      expect(historyFull(dir, 3, repeat), 'twelve repeats are no window of a repeat').to.equal(false);
      expect(historyFull(dir, 3, nightly), '…nor of a whole pass').to.equal(false);
      write(pass(100, nightly));
      write(pass(101, {bottle: 24, browser: 24}));
      write(pass(102, {bottle: 12, browser: 12}));
      expect(historyFull(dir, 3, repeat), 'two whole ones, a half one').to.equal(false);
      write(pass(99, nightly));
      expect(historyFull(dir, 3, repeat), 'three whole ones').to.equal(true);
      expect(historyFull(dir, 3, nightly), 'the player played only two of them').to.equal(false);
      write(pass(98, nightly));
      expect(historyFull(dir, 3, nightly)).to.equal(true);
      // The night of 2026-12-13: four player's repeats, newer than everything — no point of the browser's window.
      for (let run = 400; run < 404; run++) {
        write({...pass(run, {player: 1}), games: {bottle: 1, browser: 1, player: 1}} as {run: number});
      }
      expect(historyOfWorld(dir, 5, 'browser', {browser: 1}).map((l) => l.run), 'the whole passes, newest first, then the half one').to.deep.equal([101, 100, 99, 98, 102]);
      expect(historyOfWorld(dir, 3, 'player', {player: 6}).map((l) => l.run), 'the player\'s own').to.deep.equal([100, 99, 98]);
    } finally {
      fs.rmSync(dir, {recursive: true, force: true});
    }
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
    expect(rose.reasons).to.deep.equal(['bottle: the keys nobody ever walked rose 0 → 1 — a key no pass has walked and nobody declared']);
    const fell = ledgerVerdict({sha: 'abc', expect: ['bottle'], worlds: {bottle: world}, ceiling: {open: {bottle: 3}}});
    expect(fell.pass).to.equal(true);
    expect(fell.notes).to.deep.equal(['bottle: the keys nobody ever walked fell 3 → 1 — lock it in: `--learn` the passes, lower the ceiling']);
    const none = ledgerVerdict({sha: 'abc', expect: ['bottle'], worlds: {bottle: world}, ceiling: {}});
    expect(none.reasons.map((r) => r.replace(/ \(.*$/, ''))).to.deep.equal(['bottle: no ceiling for the keys nobody ever walked']);
  });

  /*
   * THE LUCK OF A DEAL IS NO REGRESSION (2026-12-25): thirteen nights of ONE commit read the browser's four-pass window at
   * 11 … 31 against a ceiling of 14. What was ever walked is remembered now, and a key that WAS walked regularly and stopped is
   * judged by itself.
   */
  it('③⁗ the RECORD: what a pass long gone walked is walked, and joins by a union — never from a hand', async () => {
    const {windowOpen, learnRecord} = await script<Lib>('ci/coverage-ledger.mjs');
    const k = kernel(['flow · a'], ['flow · b', 'flow · c']);
    const pass = (run: number, walked: Array<string>) => ({run, kernel: {worlds: {bottle: {walked}}}});
    const first = learnRecord(undefined, [pass(7, ['flow · b'])]);
    expect(first.added).to.deep.equal(['bottle · flow · b']);
    expect(windowOpen('bottle', k, new Map(), [], 'kernel', first.record)).to.deep.equal(['flow · c']);
    expect(windowOpen('browser', k, new Map(), [], 'kernel', first.record), 'another world\'s memory is not this one\'s').to.deep.equal(['flow · b', 'flow · c']);
    const second = learnRecord(first.record, [pass(9, ['flow · a']), pass(7, [])]);
    expect({runs: second.record.runs, kernel: second.record.worlds.bottle.kernel, added: second.added})
      .to.deep.equal({runs: [7, 9], kernel: ['flow · a', 'flow · b'], added: ['bottle · flow · a']});
  });

  it('④ a key that went SILENT: walked by every pass and by none of the last ones is red and named; a rare scene\'s absence is luck', async () => {
    const {vanishedKeys, ledgerVerdict, worldColumn} = await script<Lib>('ci/coverage-ledger.mjs');
    const now = kernel(['flow · alive'], ['flow · habit', 'flow · rare', 'flow · declared']);
    const ledger = ledgerOf({'flow · declared': 'a test switch'});
    /** Newest first: `silent − 1` passes without the habit, then sixteen with it; the rare scene in two of them. */
    const history = (silent: number) => Array.from({length: silent - 1 + 16}, (_, i) => ({kernel: {worlds: {browser: {
      walked: ['flow · alive', ...(i >= silent - 1 ? ['flow · habit', 'flow · declared'] : []), ...(i === silent + 3 || i === silent + 9 ? ['flow · rare'] : [])],
    }}}}));
    expect(vanishedKeys('browser', now, ledger, history(2)), 'two nights prove nothing yet').to.deep.equal([]);
    const said = vanishedKeys('browser', now, ledger, history(6));
    expect(said).to.deep.equal([{key: 'flow · habit', seen: 16, of: 16, silent: 6}]);
    const world = {kernel: now, column: worldColumn(now, ledger), windowOpen: [], vanished: said};
    const judged = (narrow: Array<string>) => ledgerVerdict({sha: 'x', expect: ['browser'], worlds: {browser: world}, ceiling: {open: {browser: 0}}, narrow}).reasons;
    expect(judged([])).to.deep.equal(['browser: «flow · habit» went silent — 16 of 16 passes walked it, and none of the last 6']);
    expect(judged(['browser']), 'one game repeated is silent about nearly everything').to.deep.equal([]);
  });

  it('③‴ a NARROW pass proves no window: its open count is a note, the reds it can prove stay red, and a whole pass is judged as ever', async () => {
    const {ledgerVerdict, narrowWorlds, worldColumn} = await script<Lib>('ci/coverage-ledger.mjs');
    const world = (rows: Record<string, string>) => ({kernel: kernel(['a'], ['b', 'c']), column: worldColumn(kernel(['a'], ['b', 'c']), ledgerOf(rows)), windowOpen: ['b', 'c']});
    const ceiling = {open: {browser: 1}};
    const over = ledgerVerdict({sha: 'x', expect: ['browser'], worlds: {browser: world({})}, ceiling});
    expect(over.reasons, 'a whole pass').to.have.length(1);
    const repeat = ledgerVerdict({sha: 'x', expect: ['browser'], worlds: {browser: world({})}, ceiling, narrow: ['browser']});
    expect(repeat.reasons, 'one game').to.deep.equal([]);
    expect(repeat.notes[0]).to.match(/stand at 2, the ceiling at 1 — a narrow pass/);
    const walked = ledgerVerdict({sha: 'x', expect: ['browser'], worlds: {browser: world({a: 'never walked'})}, ceiling, narrow: ['browser']});
    expect(walked.reasons.join(), 'a declared row one game WALKED still falls').to.match(/«a» is declared unwalkable and this pass WALKED it/);
    expect(narrowWorlds({bottle: 24, browser: 1, player: 6})).to.deep.equal(['browser']);
    expect(narrowWorlds(undefined), 'no games named').to.deep.equal([]);
  });

  it('a pass is WHOLE only with every world asked for, each with its games — the only kind the window reads', async () => {
    const {worldColumn, buildLedger} = await script<Lib>('ci/coverage-ledger.mjs');
    const k = kernel(['flow · a']);
    const world = {kernel: k, column: worldColumn(k, ledgerOf({})), windowOpen: []};
    const verdict = {pass: true, reasons: [], notes: []};
    expect(buildLedger({sha: 'abc', expect: ['bottle'], games: {bottle: 1}, worlds: {bottle: world}, verdict, windowPasses: 1}).whole).to.equal(true);
    expect(buildLedger({sha: 'abc', expect: ['bottle'], games: {bottle: 24}, worlds: {bottle: world}, verdict, windowPasses: 1}).whole, 'one game of 24').to.equal(false);
    expect(buildLedger({sha: 'abc', expect: ['bottle', 'player'], games: {}, worlds: {bottle: world}, verdict, windowPasses: 1}).whole, 'a world missing').to.equal(false);
    const cardsOf = {kernel: {...k, offScope: [], notWalked: []}, column: worldColumn(k, ledgerOf({})), windowOpen: []};
    expect(buildLedger({sha: 'abc', expect: ['bottle'], games: {bottle: 1}, worlds: {bottle: world}, verdict, windowPasses: 1, cards: {bottle: cardsOf}}).whole, 'with its cards').to.equal(true);
    expect(buildLedger({sha: 'abc', expect: ['bottle'], games: {bottle: 1}, worlds: {bottle: world}, verdict, windowPasses: 1, cards: {}}).whole, 'the kernel and no cards').to.equal(false);
  });

  /*
   * THE CARDS AXIS: the universe is the committed scope; WALKED is a card the pilot's own hands played — the door's
   * and the fixture's stay columns of their own; the same reds and the same window, on the cards' own ceiling.
   */
  const game = (n: number, cards: Array<{name: string, by: string}>) => ({
    file: 'autopilot.bottle.ts', title: `autopilot · game ${n}`, retry: 0, monkey: {seed: `ap0:${n}`, presses: 900}, records: [],
    autopilot: {end: 'finished', generation: 14, phase: 'end', presses: 900, byUi: {}, byApi: {}, passes: {ui: 1, api: 0}, tookMs: 600_000, rebuilds: 0, cards},
  });

  it('cards: only the pilot\'s hands walk a card — the door\'s, the fixture\'s and the cards off the scope are printed beside, never walked', async () => {
    const {cardsOfWorld} = await script<Lib>('ci/coverage-ledger.mjs');
    const scope = [{name: 'Algae'}, {name: 'Lichen'}, {name: 'Moss'}, {name: 'Tharsis Republic'}];
    const played = cardsOfWorld([game(1, [{name: 'Algae', by: 'keys'}, {name: 'Lichen', by: 'door'}, {name: 'Tharsis Republic', by: 'fixture'},
      {name: 'Moss', by: 'unknown'}, {name: 'Off Scope', by: 'pad'}])], scope);
    expect(played?.walked).to.deep.equal(['card · Algae']);
    expect(played?.universe).to.deep.equal(['card · Algae', 'card · Lichen', 'card · Moss', 'card · Tharsis Republic']);
    expect(played?.notWalked, 'the door\'s, the fixture\'s and an unknown hand\'s').to.deep.equal(['card · Lichen', 'card · Moss', 'card · Tharsis Republic']);
    expect(played?.offScope).to.deep.equal(['card · Off Scope']);
    expect(cardsOfWorld([], scope), 'no whole game, no cards part').to.equal(undefined);
  });

  it('cards: a declared card the hands PLAYED falls, a card declared with no reason is red, the window\'s open cards keep their own ceiling', async () => {
    const {cardsOfWorld, worldCardLedger, worldColumn, windowOpen, ledgerVerdict} = await script<Lib>('ci/coverage-ledger.mjs');
    const scope = [{name: 'Algae'}, {name: 'Lichen'}, {name: 'Moss'}, {name: 'Kelp Farming'}];
    const played = cardsOfWorld([game(1, [{name: 'Algae', by: 'keys'}])], scope)!;
    const ledger = worldCardLedger({worlds: {bottle: {'Algae': 'no game reaches its requirement', 'Kelp Farming': ' '}}}, 'bottle');
    const column = worldColumn(played, ledger);
    const history = [{cards: {worlds: {bottle: {walked: ['card · Lichen']}}}}];
    const open = windowOpen('bottle', played, ledger, history, 'cards');
    expect(open, 'Lichen walked by an earlier pass; Kelp Farming declared').to.deep.equal(['card · Moss']);
    const k = kernel(['flow · a']);
    const kernelWorld = {kernel: k, column: worldColumn(k, ledgerOf({})), windowOpen: []};
    const verdict = ledgerVerdict({sha: 'abc', expect: ['bottle'], worlds: {bottle: kernelWorld}, ceiling: {open: {bottle: 0}, cards: {open: {bottle: 0}}},
      cards: {bottle: {kernel: played, column, windowOpen: open}}});
    expect(verdict.reasons).to.deep.equal([
      'bottle: «card · Algae» is declared unplayable and this pass\'s hands PLAYED it — its row falls',
      'bottle: «card · Kelp Farming» is declared with no reason',
      'bottle: the cards nobody ever walked rose 0 → 1 — a card no pass\'s hands have played and nobody declared',
    ]);
    const missing = ledgerVerdict({sha: 'abc', expect: ['bottle'], worlds: {bottle: kernelWorld}, ceiling: {open: {bottle: 0}}, cards: {}});
    expect(missing.reasons.map((r) => r.replace(/ — .*$/, '')), 'a world with the kernel and no cards').to.deep.equal(['world «bottle» carries the kernel\'s coverage and no whole game\'s cards']);
  });

  /*
   * THE INPUT-TYPE AXIS (push C): the universe is what the code can ask a table of the scope (`inputTypesReach`); a type is
   * ANSWERED when a game's screen answered a question of it (its shapes — `tests/testing/questionShape.ts`) or its page
   * sent an answer of it; the same reds and the same window, on the types' own ceiling.
   */
  const typed = (n: number, shapes: Record<string, number>, sent: Record<string, number> = {}) => {
    const g = game(n, []);
    return {...g, autopilot: {...g.autopilot, shapes, sent}};
  };

  it('types: a type is answered by a shape the screen answered or a response the page sent; a pilot that filed no shapes gives no part', async () => {
    const {typesOfWorld} = await script<Lib>('ci/coverage-ledger.mjs');
    // (The reach is the checkout's own: the types `typesOfWorld` reads come off the same report function.)
    const reachable = ['card', 'option', 'or', 'space', 'payment'];
    const answered = typesOfWorld([typed(1, {'or:menu': 3, 'card[draftPrompt]': 1}, {space: 2, option: 1})], reachable);
    expect(answered?.walked, 'or (the menu), card (a marker stripped), space and option (sent in a batch)').to.include.members(['type · or', 'type · card', 'type · space', 'type · option']);
    expect(answered?.walked).to.not.include('type · payment');
    expect(answered?.universe).to.deep.equal(['type · card', 'type · option', 'type · or', 'type · payment', 'type · space']);
    expect(typesOfWorld([game(1, [])], reachable), 'an older pilot: no shapes, no part').to.equal(undefined);
    expect(typesOfWorld([], reachable), 'no whole game, no part').to.equal(undefined);
  });

  it('types: a declared type the screen ANSWERED falls, a type declared with no reason is red, the window\'s open types keep their own ceiling', async () => {
    const {worldTypeLedger, worldColumn, windowOpen, ledgerVerdict, buildLedger} = await script<Lib>('ci/coverage-ledger.mjs');
    const answered: Kernel = {walks: 1, universe: ['type · card', 'type · option', 'type · payment', 'type · space'], walked: ['type · card'], unlisted: []};
    const ledger = worldTypeLedger({worlds: {bottle: {card: 'never asked of the viewer', payment: ' '}}}, 'bottle');
    const column = worldColumn(answered, ledger);
    const history = [{types: {worlds: {bottle: {walked: ['type · option']}}}}];
    const open = windowOpen('bottle', answered, ledger, history, 'types');
    expect(open, 'option answered by an earlier pass; payment declared').to.deep.equal(['type · space']);
    const k = kernel(['flow · a']);
    const kernelWorld = {kernel: k, column: worldColumn(k, ledgerOf({})), windowOpen: []};
    const verdict = ledgerVerdict({sha: 'abc', expect: ['bottle'], worlds: {bottle: kernelWorld}, ceiling: {open: {bottle: 0}, types: {open: {bottle: 0}}},
      types: {bottle: {kernel: answered, column, windowOpen: open}}});
    expect(verdict.reasons).to.deep.equal([
      'bottle: «type · card» is declared unanswered and this pass\'s screen ANSWERED it — its row falls',
      'bottle: «type · payment» is declared with no reason',
      'bottle: the input types nobody ever walked rose 0 → 1 — a type no pass\'s screen has answered and nobody declared',
    ]);
    const under = ledgerVerdict({sha: 'abc', expect: ['bottle'], worlds: {bottle: kernelWorld}, ceiling: {open: {bottle: 0}, types: {open: {bottle: 4}}},
      types: {bottle: {kernel: answered, column: worldColumn(answered, ledgerOf({})), windowOpen: open}}});
    expect(under.notes, 'a fall is a note').to.deep.equal(['bottle: the input types nobody ever walked fell 4 → 1 — lock it in: `--learn` the passes, lower the ceiling']);
    const missing = ledgerVerdict({sha: 'abc', expect: ['bottle'], worlds: {bottle: kernelWorld}, ceiling: {open: {bottle: 0}}, types: {}});
    expect(missing.reasons.map((r) => r.replace(/ — .*$/, '')), 'a world with the kernel and no shapes').to.deep.equal(['world «bottle» carries the kernel\'s coverage and no question shapes']);
    const typesOf = {kernel: answered, column, windowOpen: open};
    expect(buildLedger({sha: 'abc', expect: ['bottle'], games: {bottle: 1}, worlds: {bottle: kernelWorld}, verdict, windowPasses: 1, types: {}}).whole, 'the kernel and no types').to.equal(false);
    expect(buildLedger({sha: 'abc', expect: ['bottle'], games: {bottle: 1}, worlds: {bottle: kernelWorld}, verdict, windowPasses: 1, types: {bottle: typesOf}}).whole, 'with its types').to.equal(true);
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

    it('the record names the three worlds and the passes it was read off, and holds no key the ledger declares unwalkable', async () => {
      const {worldLedger} = await script<Lib>('ci/coverage-ledger.mjs');
      const read = (name: string) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'client', 'bottle', name), 'utf8'));
      const record = read('autopilotRecord.json') as {runs: Array<number>, worlds: Record<string, {kernel: Array<string>}>};
      expect(Object.keys(record.worlds).sort()).to.deep.equal(['bottle', 'browser', 'player']);
      expect(record.runs.length).to.be.greaterThan(20);
      for (const [world, walked] of Object.entries(record.worlds)) {
        const declared = worldLedger(read('autopilotUnwalked.json'), world);
        expect(walked.kernel.filter((key) => declared.has(key)), `${world}: declared unwalkable, and walked on record`).to.deep.equal([]);
      }
    });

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

    it('the cards: the declared file names the three worlds, every row says why, each world\'s count is `cards.declared` exactly, and the window has a ceiling', async () => {
      const {worldCardLedger} = await script<Lib>('ci/coverage-ledger.mjs');
      const cards = JSON.parse(fs.readFileSync(path.join(bottleDir, 'autopilotCardsDeclared.json'), 'utf8')) as {worlds: Record<string, Record<string, string>>};
      const caps = (ceiling as unknown as {cards: {open: Record<string, number>, declared: Record<string, number>}}).cards;
      expect(Object.keys(cards.worlds).sort()).to.deep.equal(['bottle', 'browser', 'player']);
      expect(Object.keys(caps.open).sort(), 'a ceiling for each world\'s window of open cards').to.deep.equal(['bottle', 'browser', 'player']);
      for (const world of Object.keys(cards.worlds)) {
        const rows = worldCardLedger(cards, world);
        expect([...rows].filter(([, why]) => String(why).trim() === '').map(([key]) => key), `${world}: declared with no reason`).to.deep.equal([]);
        expect(rows.size, `${world}: the rows only shrink — a row added or dropped moves \`cards.declared\` in the same diff`).to.equal(caps.declared[world]);
      }
    });

    it('the input types: the declared file names the three worlds, every row says why, each world\'s count is `types.declared` exactly, and the window has a ceiling', async () => {
      const {worldTypeLedger} = await script<Lib>('ci/coverage-ledger.mjs');
      const types = JSON.parse(fs.readFileSync(path.join(bottleDir, 'autopilotInputTypesUnanswered.json'), 'utf8')) as {worlds: Record<string, Record<string, string>>};
      const caps = (ceiling as unknown as {types: {open: Record<string, number>, declared: Record<string, number>}}).types;
      expect(Object.keys(types.worlds).sort()).to.deep.equal(['bottle', 'browser', 'player']);
      expect(Object.keys(caps.open).sort(), 'a ceiling for each world\'s window of open types').to.deep.equal(['bottle', 'browser', 'player']);
      for (const world of Object.keys(types.worlds)) {
        const rows = worldTypeLedger(types, world);
        expect([...rows].filter(([, why]) => String(why).trim() === '').map(([key]) => key), `${world}: declared with no reason`).to.deep.equal([]);
        expect(rows.size, `${world}: the rows only shrink — a row added or dropped moves \`types.declared\` in the same diff`).to.equal(caps.declared[world]);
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
