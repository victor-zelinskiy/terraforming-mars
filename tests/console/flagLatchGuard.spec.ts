import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {flagLatchScan, flagLatchesOf, LatchFinding} from './flagLatch';

/*
 * A FLAG RAISED BEFORE AN AWAIT FALLS IN A `finally` — OR IT IS A LATCH (FREEZE ZERO, stage 3 «the waits» —
 * docs/claude/console/freeze-zero/PLAN.md; CLAUDE.md invariant 17; `session/flowRun.ts` § `flag`: «a flag IS a scope's
 * life»).
 *
 * THE CLASS. A flag raised before an `await` and lowered only on the happy path is a LATCH: a throw, an abort or an
 * early return between the raise and the lowering leaves it up for ever, and every reader stands on it — a computed, a
 * hold supplier, a door, a derived run. The same flag raised in one function and lowered only at the ends of the
 * continuation chain it hands off (a settle timer, a members' quiet, a batch's release) is the same latch with more
 * roads to lose: a chain cut — its timers cleared, its listener never called, a callback that threw — and nobody
 * lowers it.
 *
 * THE FIELD'S CASE. `boardBeatPark.drainBoardBeatsIfDue` raises `boardBeatParkState.draining` and lowers it at the
 * chain's four ends and in two other functions, never in a `finally`, never as a scope's life: CI's autopilot, browser
 * game 1040 (issues #187 / #189) — `draining` stood 35 s with nothing under it, the feed starving behind it until the
 * hold's ceiling. Nothing saw the SHAPE: `kernelCoverage.spec` ④ refuses a NEW flow-state module whose `live` /
 * `active` flag is not a run (by NAME), `moduleStateGuard.spec` asks that module state be reset by the SESSION's end
 * (the 35 s stood inside one session), `pressArmGuard.spec` reads a `scopedState` beside a submit.
 *
 * WHAT IS READ (the detector — `flagLatch.ts`, the TypeScript syntax tree of every `.ts` and `.vue` script under
 * `src/client`). Every function is its own unit; a function written inside it is a unit of its own. A raise
 * (`<flag> = true`, a property or a top-level `let`) is a finding when
 *   · `unguarded` — the unit lowers it itself afterwards (`= false`, or a call of a function of the file that does),
 *     and an `await` / `yield` stands between, outside every `try` whose `finally` lowers it (an await on the kernel
 *     never rejects: there the `return` / `throw` of that stretch must stand under a lowering of its own block);
 *   · `split` — the unit never lowers it afterwards, the file does elsewhere, and the unit hands the rest of the flag's
 *     life to a continuation (an await, a callback that lowers it, a lowering function passed by name).
 * A lowering the KERNEL guarantees is no latch: written in (or passed by name to) `.defer` / `.onEnd` / `.guarantee`, a
 * kernel wait's `onSettle` / `.then`, or a run's own `flag` option (`createFlowRun` / `deriveFlowRun` — a `split` handed
 * to the run's end is none; a hand-written raise of that flag lowered across an await outside a `finally` still is).
 *
 * THE RATCHET. Every finding is a row of `flagLatchBaseline.json`, keyed `<path>#<unit>#<flag>#<form>` (no line: an
 * edit above it does not move it), each with the REASON it stands. ALL OF THEM ARE READ (2026-12-25: every
 * road from the raise and who waits on it, row by row; nine of 152 were real latches, in seven places, and are cured), so
 * a row begins with «READ» and says what lowers its flag on the bad road. A NEW finding is red (with its key and its line): cure it — lower the flag in a `finally` around
 * the await, make it the run's `flag` (`createFlowRun`), or a `scopedState` of the narrowest owner. A row whose site is
 * gone is red until the baseline is lowered (`FLAG_LATCH_BASELINE=lower` drops the gone rows and NEVER adds one). A row
 * without a reason is red. `FLAG_LATCH_REPORT=1` prints the counts, by form and by file.
 *
 * WHAT IT DOES NOT SEE (said, so nobody reads a green as more than it is). The flag is LEXICAL TEXT: an alias
 * (`const s = state; s.busy = true` against `state.busy = false`), a flag lowered under another name, an element access
 * (`holds[key] = false`, `Object.assign(state, {busy: false})`, a reset that loops over keys), a toggle (`flag =
 * !flag`), a value that is not the literal `true` / `false` (`= up`, `= count > 0`; `undefined` / `null` lowerings are
 * left out — none stood in the tree when it was written) — each reads as no write, or as another flag. A `let` closed
 * over by a factory's functions is no flag (only the script's top level). It is PATH-INSENSITIVE: source order, not
 * control flow (a raise in one branch and an await in another read as one stretch; the one road it cuts is a `return` /
 * `throw` closing the raise's own block). A synchronous throw between a raise and its lowering, with no await at all,
 * is not read; nor a begin/end pair with no continuation in the raising function (`begin() { s.on = true }` /
 * `end() { s.on = false }` — whoever calls them owns the pair). A kernel await is known by its NAME (`.wait(` /
 * `.run(` / `.sleep(`, `span` / `whenPainted` / `motionSpan` of `sessionWaits`) — no type checker reads the receiver.
 * «Guaranteed» trusts the kernel's contract, not the scope the flag belongs to. A component's ref dies with its
 * instance: a latch there stands for that surface's life, still a row.
 */
const BASELINE = path.join(__dirname, 'flagLatchBaseline.json');
/** The field's own case — the anti-vacuous anchor: the detector must name it while it stands. */
const THE_FIELDS_DRAIN = 'src/client/console/boardBeatPark.ts#drainBoardBeatsIfDue#boardBeatParkState.draining#split';

type Row = {reason?: string};

/** The keys the detector reads in one planted source. */
function keysOf(source: string): Array<string> {
  return flagLatchesOf('planted.ts', source).findings.map((f) => f.key).sort();
}

/** The detector's positive controls: each source → the findings it must name. */
const LATCHES: ReadonlyArray<{what: string, source: string, keys: Array<string>}> = [
  {
    what: 'raise · await · lower, with no `finally`',
    source: `
export async function openPanel(): Promise<void> {
  panelState.opening = true;
  await loadPanel();
  panelState.opening = false;
}`,
    keys: ['planted.ts#openPanel#panelState.opening#unguarded'],
  },
  {
    what: 'the board-beat park\'s shape — raised, handed to a settle callback, lowered only at the chain\'s ends',
    source: `
export function drainIfDue(): void {
  if (parkState.draining || !parkPending()) {
    return;
  }
  clearDrainTimers();
  parkState.draining = true;
  scheduleSettle(() => {
    if (!boardWatchable()) {
      parkState.draining = false;
      return;
    }
    const releaseBatch = () => {
      parkState.draining = false;
    };
    schedule(releaseBatch, windowMs);
  });
}

export function releasePark(): void {
  clearDrainTimers();
  parkState.draining = false;
}`,
    keys: ['planted.ts#drainIfDue#parkState.draining#split'],
  },
  {
    what: 'a top-level `let` raised, awaited, lowered',
    source: `
let busy = false;

export async function save(): Promise<void> {
  busy = true;
  await post();
  busy = false;
}`,
    keys: ['planted.ts#save#busy#unguarded'],
  },
  {
    what: 'raised, awaited, and lowered only by another function of the file',
    source: `
export async function openDoor(): Promise<void> {
  doorState.opening = true;
  await fetchDoor();
  doorState.open = true;
}

export function closeDoor(): void {
  doorState.opening = false;
}`,
    keys: ['planted.ts#openDoor#doorState.opening#split'],
  },
  {
    what: 'lowered by a helper of the file after the await — the unit\'s own lowering, still outside a `finally`',
    source: `
function endBusy(): void {
  state.busy = false;
}

export async function send(): Promise<void> {
  state.busy = true;
  await post();
  endBusy();
}`,
    keys: ['planted.ts#send#state.busy#unguarded'],
  },
  {
    what: 'a run\'s flag written by hand beside the run, across an await — the run\'s law is «written nowhere else»',
    source: `
const run = createFlowRun('scene', {flag: (up) => {
  sceneState.active = up;
}});

export async function pulse(): Promise<void> {
  sceneState.active = true;
  await fade();
  sceneState.active = false;
}`,
    keys: ['planted.ts#pulse#sceneState.active#unguarded'],
  },
  {
    what: 'a kernel wait never throws — but the early return it brings leaves the flag up',
    source: `
export async function present(scope: FlowScope): Promise<void> {
  stageState.presenting = true;
  const result = await scope.wait(until('the stage', () => stageReady()), {bound: {ms: 2000}});
  if (result.status !== 'met') {
    return;
  }
  stageState.presenting = false;
}`,
    keys: ['planted.ts#present#stageState.presenting#unguarded'],
  },
];

/** …and its negative controls: each must read as NO latch. */
const NOT_LATCHES: ReadonlyArray<{what: string, source: string}> = [
  {
    what: 'the await inside a `try` whose `finally` lowers it',
    source: `
export async function save(): Promise<void> {
  state.saving = true;
  try {
    await post();
  } finally {
    state.saving = false;
  }
}`,
  },
  {
    what: 'the `finally` lowers it through a helper of the file',
    source: `
function endSaving(): void {
  state.saving = false;
}

export async function save(): Promise<void> {
  state.saving = true;
  try {
    await post();
  } finally {
    endSaving();
  }
}`,
  },
  {
    what: 'raise and lower with no await between',
    source: `
export async function save(): Promise<void> {
  state.saving = true;
  compute();
  state.saving = false;
  await post();
}`,
  },
  {
    what: 'a local `let` — and a parameter that shadows the top-level one',
    source: `
let busy = false;

export async function save(): Promise<void> {
  let pending = false;
  pending = true;
  await post();
  pending = false;
}

export async function mark(busy: boolean): Promise<void> {
  busy = true;
  await post();
  busy = false;
}`,
  },
  {
    what: 'a nested function\'s await is not the outer unit\'s',
    source: `
export function arm(): void {
  state.armed = true;
  const later = async () => {
    await post();
  };
  void later;
  state.armed = false;
}`,
  },
  {
    what: 'the lowering is the scope\'s own end (`.defer`, written there or passed by name)',
    source: `
function endScene(): void {
  sceneState.ending = false;
}

export async function play(scope: FlowScope): Promise<void> {
  sceneState.active = true;
  scope.defer(() => {
    sceneState.active = false;
  });
  await scope.sleep(300);
}

export async function close(scope: FlowScope): Promise<void> {
  sceneState.ending = true;
  scope.defer(endScene);
  await fade();
  endScene();
}`,
  },
  {
    what: 'the flag is the run\'s own life (`createFlowRun({flag})`) — its writes are no raise, and its end lowers it',
    source: `
const run = createFlowRun('scene', {flag: (up) => {
  sceneState.active = up;
}});
const other = createFlowRun('other', {
  flag(up) {
    if (up) {
      otherState.active = true;
    } else {
      otherState.active = false;
    }
  },
});

export async function play(): Promise<void> {
  run.begin();
  other.begin();
  await run.sleep(300);
  run.end();
}

export async function arrive(): Promise<void> {
  otherState.active = true;
  await other.sleep(300);
  other.end();
}`,
  },
  {
    what: 'a kernel wait whose early return lowers the flag first',
    source: `
export async function present(scope: FlowScope): Promise<void> {
  stageState.presenting = true;
  const result = await scope.wait(until('the stage', () => stageReady()), {bound: {ms: 2000}});
  if (result.status !== 'met') {
    stageState.presenting = false;
    return;
  }
  stageState.presenting = false;
}`,
  },
  {
    what: 'a raise whose own block returns at once — the awaits further down are another road\'s',
    source: `
export async function refresh(): Promise<void> {
  if (inFlight) {
    askAgain = true;
    return;
  }
  inFlight = true;
  try {
    await load();
  } finally {
    inFlight = false;
    askAgain = false;
  }
}

let inFlight = false;
let askAgain = false;`,
  },
  {
    what: 'an array\'s iteration is no continuation',
    source: `
export function clearAll(): void {
  state.busy = true;
  items.forEach(() => {
    state.busy = false;
  });
}`,
  },
];

describe('a flag raised before an await falls in a `finally` — or it is a latch (the rows only fall)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(120_000);
  let scan: {files: number, units: number, findings: Array<LatchFinding>};
  let baseline: Record<string, Row>;

  before(() => {
    scan = flagLatchScan();
    baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8')) as Record<string, Row>;
    const now = new Set(scan.findings.map((f) => f.key));
    if (process.env.FLAG_LATCH_BASELINE === 'lower') {
      // Drops the rows whose site is gone — and never adds one: a new finding is cured, or added by hand with its reason.
      const kept = Object.fromEntries(Object.entries(baseline).filter(([key]) => now.has(key)).sort(([a], [b]) => a.localeCompare(b)));
      fs.writeFileSync(BASELINE, JSON.stringify(kept, null, 2) + '\n');
      baseline = kept;
    }
    if (process.env.FLAG_LATCH_REPORT === '1') {
      const byForm: Record<string, number> = {};
      const byFile: Record<string, number> = {};
      for (const f of scan.findings) {
        byForm[f.form] = (byForm[f.form] ?? 0) + 1;
        byFile[f.rel] = (byFile[f.rel] ?? 0) + 1;
      }
      console.log(`flag latches: ${scan.files} scripts, ${scan.units} units — ${scan.findings.length} findings ${JSON.stringify(byForm)}`);
      for (const [file, n] of Object.entries(byFile).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
        console.log(`  ${String(n).padStart(3)}  ${file}`);
      }
      for (const f of scan.findings) {
        console.log(`    ${f.form.padEnd(9)} ${f.rel}:${f.line} ${f.unit} · ${f.flag}${f.raises > 1 ? ` (×${f.raises})` : ''}`);
      }
    }
  });

  it('the detector reads the field\'s forms — and not a lowering that is guarded', () => {
    for (const control of LATCHES) {
      expect(keysOf(control.source), control.what).to.deep.eq(control.keys);
    }
    for (const control of NOT_LATCHES) {
      expect(keysOf(control.source), control.what).to.deep.eq([]);
    }
  });

  it('no NEW flag latch — every finding stands in the baseline (a new script starts at zero)', () => {
    const added = scan.findings.filter((f) => baseline[f.key] === undefined)
      .map((f) => `  ${f.key}\n    at ${f.rel}:${f.line}${f.raises > 1 ? ` (and ${f.raises - 1} more raise(s) of it in that unit)` : ''}`);
    expect(added, `a NEW flag latch — a flag raised before an await and lowered outside a \`finally\` (\`unguarded\`), or only at ` +
      'the ends of the continuation it hands off (`split`), stands up for ever when that road is cut. Cure it: lower it in a ' +
      '`finally` around the await, make it the run\'s own `flag` (`createFlowRun(label, {flag})`), or a `scopedState` of the ' +
      'narrowest owner. A row is added to tests/console/flagLatchBaseline.json only with the reason it is honest:\n' +
      added.join('\n')).to.deep.eq([]);
  });

  it('a row whose site is gone leaves the baseline — the worklist only falls', () => {
    const now = new Set(scan.findings.map((f) => f.key));
    const gone = Object.keys(baseline).filter((key) => !now.has(key));
    expect(gone, `the worklist FELL — lock it in (FLAG_LATCH_BASELINE=lower drops these rows):\n  ${gone.join('\n  ')}`).to.deep.eq([]);
  });

  it('every row was READ, and says what lowers its flag on the bad road — the worklist stands at zero', () => {
    const silent = Object.entries(baseline).filter(([, row]) => typeof row?.reason !== 'string' || !row.reason.startsWith('READ') || row.reason.trim().length < 40).map(([key]) => key);
    expect(silent, `a row nobody read — walk every road from its raise (a throw, a silence, an unmount, a newer call) and write what lowers it there, «READ — …»:\n  ${silent.join('\n  ')}`).to.deep.eq([]);
  });

  it('the scan sees what it is there for', () => {
    expect(scan.files, 'the client\'s scripts').to.be.greaterThan(1200);
    expect(scan.units, 'the functions read').to.be.greaterThan(20_000);
    expect(scan.findings.map((f) => f.key), 'the field\'s own case — the board-beat park\'s drain').to.include(THE_FIELDS_DRAIN);
    expect(scan.findings.some((f) => f.form === 'unguarded'), 'an unguarded latch in the tree').to.eq(true);
  });
});
