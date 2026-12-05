import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/**
 * A WAIT IS BOUND TO ITS EVENT — a ceiling wait written as a HAND-WRITTEN POLL only falls (FREEZE ZERO — the box's
 * game 3097, `wait-graph/ceiling/board-geometry:stable`; `architecture-v2/REVIEW.md` § 1: «wait until a condition
 * holds → `scope.wait(until(what, read), {bound})` … never a hand-written poll loop with a deadline»).
 *
 * The wait for a calm board was exactly that form — a frame or 50 ms (`probeTick(poll)`), `Date.now() - started >=
 * cap` — over a verdict that IS reactive: it subscribed to nothing, it ran on the wall clock, and it stood four seconds
 * over a board at rest in plain view. `ceilingWaitGuard` could not see it: it reads the NAME (`beginCeilingWait(`), and
 * the poll called it. This reads the SHAPE: a top-level function whose body opens a ceiling wait (`beginCeilingWait(`)
 * and re-arms a look of its own — a probe tick, or an owned timer that calls back a local `poll` / `tick` / `look` /
 * `step` / `check`. Counted per file against `ceilingPollBaseline.json` — a RATCHET: a file may not gain one, a new
 * file starts at zero, a fall is locked in (`CEILING_POLL_BASELINE=write` rewrites the file). The cure of a row is the
 * kernel's wait on the condition's own edge (`until`, reactive, bounded) — `boardSpaceGeometry.waitBoardGeometryStable`
 * is the model.
 *
 * …AND THE SAME FORM WITH NO CEILING NODE AT ALL — worse: it ends without a word. A second ratchet
 * (`wallPollBaseline.json`, `WALL_POLL_BASELINE=write`) counts every top-level function that re-arms a look of its own
 * — a probe tick, an owned timer or frame calling back a local look (passed directly or wrapped, `() => poll()`), or
 * a kernel loop (`every` / `everyFrame`) — AND ends it on a DEADLINE of its own (a clock read against a `…MAX…` /
 * `deadline` / `cap` / `maxMs` / `…SAFETY…` / `hard` bound), with or without `beginCeilingWait`. One of them stands on
 * game 3097's own road: `parliamentWorldBeat.handDoorBackOnceStageStands` lowers the extra placement hold of the
 * sitting's world trip on a wall-clock poll that says nothing. The worklist only falls; its cure is this file's model
 * (`until` + a motion-ceiling bound).
 *
 * …AND THE SAME FORM THAT ENDS ON A COUNT OF ITS LOOKS (stage 3, 2026-12-01 — the support session's reading). The two
 * ratchets above ask for a ceiling node or a clock: `if (--left <= 0)` under a `probeTick` has neither, and it ends
 * without a word on a length nobody wrote down (a look is a frame, or 50 ms with none painting). Found under the build
 * landing of the colonies (`colonyController.landColonyBuild`, on the kernel since). `countedPollBaseline.json` counts,
 * per file, every look that re-arms itself and compares a counter it moves with a bound, and every counted `for` whose
 * body awaits a frame or a timer. A RATCHET: its rows are a WORKLIST, to be read one by one (a row may be honest: a
 * ceiling named where it ends, a counter of the cadence and not of the end), and no new one joins them.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const TREE = path.join(ROOT, 'src', 'client');
const BASELINE = path.join(__dirname, 'ceilingPollBaseline.json');
const WALL_BASELINE = path.join(__dirname, 'wallPollBaseline.json');
const COUNTED_BASELINE = path.join(__dirname, 'countedPollBaseline.json');

/** A top-level declaration: a function, or a `const` / `let` of an arrow (its body runs to the next declaration). */
const TOP_LEVEL = /^(?:export\s+)?(?:async\s+)?(?:function\s+\w+|(?:const|let)\s+\w+\s*(?::[^=]+)?=)/gm;
/** A look the wait re-arms by itself. */
const POLL = /\bprobeTick\(|\.(?:guarantee|after|afterFrame)\([^;]*?,\s*(?:poll|tick|look|step|check)\s*\)/;
/**
 * …the wider form: the look handed to any scheduler (`probeTick(poll)`, `tick(check)`, `schedule(tick, ms)`), to an
 * owned timer or frame as its callback — passed directly or wrapped (`() => poll()`) — or a kernel loop that ticks it.
 * (The kernel's loop is `scope.every(ms, what, tick)` — THREE arguments; an array's `.every(predicate)` is no loop: it
 * counted three pure age checks of `notificationState` as polls.)
 */
const REARM = new RegExp([
  String.raw`\b\w+\(\s*(?:poll|tick|look|step|check)\s*[,)]`,
  String.raw`\.(?:guarantee|after|afterFrame)\([^;]*?,\s*(?:\(\)\s*=>\s*)?(?:poll|tick|look|step|check)\s*(?:\(\s*\))?\s*\)`,
  String.raw`\.every\(\s*[^,()]+\s*,\s*[^,()]+\s*,`,
  String.raw`\.everyFrame\(`,
  // …or a LOOP that awaits a look of its own on every turn (`while (… && Date.now() < deadline) { await frame(); }` —
  // the patent sale's payout leg waited so for the client leg, and ended without a word).
  String.raw`\bwhile\s*\((?:[^()]|\([^()]*\))*\)\s*\{[^}]*?\bawait\b`,
].join('|'));
/**
 * A DEADLINE of its own: a clock read against a bound — an UPPER-CASE `…_MS` constant, a `deadline` / `cap` / `maxMs` /
 * `budget` / `hard` (`Date.now() - started > X_NET_MS`, `flowClock().now() >= deadline`), or a BARE NUMBER of
 * milliseconds (`Date.now() - started > 9000` — the draft's terminal beat: a bound nobody named is still a bound). A
 * DURATION is no deadline: `motionMs(…)` is taken out first (a loop that counts whether a transform has had its time
 * ends on nothing of it).
 */
const DEADLINE = new RegExp([
  String.raw`\bnow\b[^;\n]{0,40}?(?:>=?|<=?)[^;\n]{0,60}?(?:\b[A-Z][A-Z0-9_]*_MS\b|[Dd]eadline|\bcap\b|capMs|maxMs|\bbudget\b|\bhard\b)`,
  String.raw`\bnow\b[^;\n]{0,40}?(?:>=?|<=?)\s*\d{4,}\b`,
].join('|'));
const DURATION = /\b(?:consoleMotionMs|motionMs)\([^)]*\)/g;

function files(dir: string): Array<string> {
  const out: Array<string> = [];
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...files(file));
    } else if (/\.(ts|vue)$/.test(entry.name)) {
      out.push(file);
    }
  }
  return out;
}

/** The comments go: a sentence that NAMES the old form («a `probeTick(poll)`») is not the form. */
function code(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

/** The ceiling waits of one source that stand inside a hand-written poll. */
function polledCeilings(raw: string): number {
  const source = code(raw.replace(/\r\n/g, '\n'));
  if (!source.includes('beginCeilingWait(')) {
    return 0;
  }
  const starts = [...source.matchAll(TOP_LEVEL)].map((m) => m.index ?? 0);
  starts.push(source.length);
  let count = 0;
  for (let i = 0; i + 1 < starts.length; i++) {
    const chunk = source.slice(starts[i], starts[i + 1]);
    if (POLL.test(chunk)) {
      count += chunk.split('beginCeilingWait(').length - 1;
    }
  }
  return count;
}

/** The hand-written polls of one source that end on a deadline of their own — with or without a ceiling node. */
function wallPolls(raw: string): number {
  const source = code(raw.replace(/\r\n/g, '\n'));
  const starts = [...source.matchAll(TOP_LEVEL)].map((m) => m.index ?? 0);
  starts.push(source.length);
  let count = 0;
  for (let i = 0; i + 1 < starts.length; i++) {
    const chunk = source.slice(starts[i], starts[i + 1]);
    if (REARM.test(chunk) && DEADLINE.test(chunk.replace(DURATION, 'a duration'))) {
      count++;
    }
  }
  return count;
}

/** The text from the brace at `open` to the one that closes it. */
function bodyAt(text: string, open: number): string {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') {
      depth++;
    } else if (text[i] === '}' && --depth === 0) {
      return text.slice(open, i + 1);
    }
  }
  return text.slice(open);
}

/** A function of its own name, whatever it is called: a look is known by what it does. */
const NAMED = /(?:const|let)\s+(\w+)\s*(?::[^=;]+)?=\s*(?:async\s*)?\([^()]*\)\s*(?::\s*[\w<>| ]+)?\s*=>\s*\{|\bfunction\s+(\w+)\s*\([^()]*\)\s*(?::\s*[\w<>| ]+)?\s*\{/g;
/** A frame, a timer or a promise of its own, awaited. */
const AWAITED_LOOK = /\bawait\s+(?:[\w.]+\.)?(?:nextPaintedFrame|whenPainted|frames?|sleep|span|dwell|probe\w*|painted\w*)\(|\bawait\s+new Promise/;

/** Does `body` move a counter and compare it with a bound (`--left <= 0`, `tries++ < 40`, `tries += n; … tries < MAX`)? */
function endsOnACount(body: string): boolean {
  for (const moved of body.matchAll(/(?:\+\+|--)\s*(\w+)|(\w+)\s*(?:\+\+|--)|(\w+)\s*[+-]=/g)) {
    const name = moved[1] ?? moved[2] ?? moved[3];
    if (new RegExp(`\\b${name}\\b(?:\\+\\+|--)?\\s*(?:<=?|>=?)\\s*(?:[A-Z][A-Z0-9_]+|\\w+|\\d+)`).test(body)) {
      return true;
    }
  }
  return false;
}

/** The hand-written polls of one source that end on a COUNT: a look that re-arms itself, and a counted loop that awaits. */
function countedPolls(raw: string): number {
  const source = code(raw.replace(/\r\n/g, '\n'));
  let count = 0;
  for (const named of source.matchAll(NAMED)) {
    const name = named[1] ?? named[2];
    const body = bodyAt(source, named.index + named[0].length - 1);
    // It hands ITSELF to a scheduler: `probeTick(look)`, `schedule(50, tick)`, `after(40, '…', () => look())`.
    const rearms = new RegExp(`\\b(?!${name}\\b)\\w+\\((?:[^()]|\\([^()]*\\))*?(?:\\b${name}\\s*[,)]|\\(\\)\\s*=>\\s*(?:void\\s+)?${name}\\(\\s*\\))`);
    if (rearms.test(body) && endsOnACount(body)) {
      count++;
    }
  }
  for (const loop of source.matchAll(/\bfor\s*\(\s*let\s+\w+\s*=\s*\d+\s*;[^;]*<=?[^;]*;[^)]*\)\s*\{/g)) {
    if (AWAITED_LOOK.test(bodyAt(source, loop.index + loop[0].length - 1))) {
      count++;
    }
  }
  return count;
}

/** Per file — `skip` leaves the kernel out: what it counts its frames with IS the primitive. */
function scan(count: (raw: string) => number = polledCeilings, skip?: RegExp): Record<string, number> {
  const out: Record<string, number> = {};
  for (const file of files(TREE).filter((f) => skip === undefined || !skip.test(f.replace(/\\/g, '/')))) {
    const n = count(fs.readFileSync(file, 'utf8'));
    if (n > 0) {
      out[path.relative(ROOT, file).replace(/\\/g, '/')] = n;
    }
  }
  return out;
}

/** A ratchet over one baseline: nothing grows, every fall is locked in. */
function ratchet(now: Record<string, number>, file: string, writeVar: string, fix: string): void {
  if (process.env[writeVar] === 'write') {
    fs.writeFileSync(file, JSON.stringify(now, Object.keys(now).sort(), 2) + '\n');
  }
  const baseline = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, number>;
  const grew = Object.entries(now).filter(([f, n]) => n > (baseline[f] ?? 0)).map(([f, n]) => `${f}: ${baseline[f] ?? 0} → ${n}`);
  expect(grew, fix).to.deep.eq([]);
  const fell = Object.entries(baseline).filter(([f, n]) => (now[f] ?? 0) < n).map(([f, n]) => `${f}: ${n} → ${now[f] ?? 0}`);
  expect(fell, `a fall — lock it in: ${writeVar}=write`).to.deep.eq([]);
}

/** The field's own form — `waitBoardGeometryStable` as it stood on `e49de400bc` (the detector's positive control). */
const THE_FIELDS_POLL = `
export function waitBoardGeometryStable(opts?: {maxMs?: number, alive?: () => boolean}): Promise<void> {
  const cap = opts?.maxMs ?? 4000;
  const alive = opts?.alive ?? (() => true);
  const started = Date.now();
  let wait: CeilingWait | undefined;
  return new Promise((done) => {
    const poll = () => {
      if (!alive()) { wait?.end(); done(); return; }
      if (boardGeometryStable()) { wait?.met(); done(); return; }
      if (Date.now() - started >= cap) { wait?.ceiling(); done(); return; }
      wait ??= beginCeilingWait({id: 'board-geometry:stable', owner: 'boardSpaceGeometry', what: 'a stable board coordinate space', maxMs: cap});
      probeTick(poll);
    };
    poll();
  });
}
`;
/** …and the same wait on the kernel: no look of its own — the condition's edge. */
const ON_THE_KERNEL = `
export async function waitBoardGeometryStable(opts: Options = {}): Promise<void> {
  const node = beginCeilingWait({id: 'board-geometry:stable', owner: 'boardSpaceGeometry', what: 'a stable board coordinate space', maxMs});
  const result = await owner.wait(until('a calm board coordinate space', () => boardGeometryStable()), {bound: {ms: maxMs, quiet: 'said'}});
}
`;
/** The SILENT form on 3097's road — `parliamentWorldBeat.handDoorBackOnceStageStands` as it stood (no ceiling node). */
const THE_SILENT_POLL = `
function handDoorBackOnceStageStands(): void {
  const started = Date.now();
  const tick = (): void => {
    if (!consoleParliamentUi.worldTripHoldsDoor) {
      return;
    }
    if (consoleParliamentUi.stageStanding || Date.now() - started > WORLD_DOOR_RETURN_MAX_MS) {
      consoleParliamentUi.worldTripHoldsDoor = false;
      return;
    }
    probeTick(tick);
  };
  probeTick(tick);
}
`;
/** …a wrapped re-arm on an owned timer, and a kernel loop with a deadline of its own — the same form, written otherwise. */
const THE_WRAPPED_POLL = `
function waitForQuiet(): Promise<void> {
  const deadline = flowClock().now() + motionCeilingMs(QUIET_MAX_MS);
  return new Promise((done) => {
    const look = () => {
      if (quiet() || flowClock().now() >= deadline) { done(); return; }
      scope.after(40, 'the next look', () => look());
    };
    look();
  });
}
`;
const THE_LOOPED_POLL = `
function waitForQuiet(): void {
  const started = Date.now();
  scope.every(50, 'a look at the quiet', () => !(quiet() || Date.now() - started > QUIET_MAX_MS));
}
`;
/** …and an ARRAY's `.every` beside an age check — a pure verdict (`notificationState.notificationFeedReadForDecision`). */
const THE_ARRAY_EVERY = `
export function notificationFeedReadForDecision(now: number = Date.now()): boolean {
  void decisionReadBeatClock.tick;
  return notificationState.transient.every((n) => !n.expanded && now - (n.presentedAt ?? 0) >= DECISION_READ_BEAT_MS);
}
`;
/** The draft's terminal beat as it stood on `6c559e66df` — an owned timer re-arming its look, a BARE number for its end. */
const THE_BARE_NUMBER = `
function armDoneBeat(): void {
  cancelDoneBeat();
  const started = Date.now();
  const tick = () => {
    if (!paymentPending.value &&
        (draftWorkspaceState.completion === 'done' || Date.now() - started > 9000)) {
      finishDraftCompletion();
      return;
    }
    cancelDoneBeat = flow.after(consoleMotionMs(400), 'the terminal beat\\'s next look', tick);
  };
  cancelDoneBeat = flow.after(consoleMotionMs(2100), 'the terminal beat reads', tick);
}
`;
/** The patent sale's payout leg as it stood on `6c559e66df` — a loop awaiting a frame against a deadline of its own. */
const THE_AWAITING_LOOP = `
async function executePayout(): Promise<void> {
  const deadline = Date.now() + motionCeilingMs(SALE_LIFT_MS + SALE_GATHER_MS + SALE_INSERT_MS) + 2500;
  while (patentSaleState.active && patentSaleState.phase !== 'processing' && Date.now() < deadline) {
    await frame();
  }
  if (!patentSaleState.active) {
    return;
  }
}
`;
/** …and none of these: a loop that awaits with no clock, a bare number that is no time, a clock against a duration. */
const NOT_A_WALL_POLL: ReadonlyArray<string> = [
  'async function drain(): Promise<void> {\n  while (queue.length > 0) {\n    await present(queue.shift());\n  }\n}',
  'function trim(): void {\n  while (entries.length > 1000) {\n    entries.shift();\n  }\n}',
  'function aged(now: number): boolean {\n  return now - presentedAt >= motionMs(1200);\n}',
];
/** …and a kernel frame loop that only COUNTS time, ending on an owned bound — the board's glide: no deadline of its own. */
const THE_GLIDE = `
export function createBoardGlide(options: BoardGlideOptions): BoardGlide {
  const tick = (scope: FlowScope): boolean => {
    if (flowClock().now() - armedAt >= motionMs(BOARD_LONGEST_TRANSFORM_MS)) {
      looksPast++;
    }
    return true;
  };
  scope.everyFrame(BOARD_GLIDE_LOOK, () => tick(scope));
  cancelBound = scope.after(maxMs, 'the board glide\\'s bound', () => finish(scope, 'bound', last));
}
`;

/** The colonies' build landing as it stood on `f3ff215547`: no clock, no ceiling node, eighty looks and not a word. */
const THE_COUNTED_LOOK = `
async function landColonyBuild(): Promise<void> {
  await new Promise<void>((resolve) => {
    let left = 80;
    const look = () => {
      const stage = section.rootEl?.querySelector('.con-colfocus');
      if (stage === null || stage === undefined || --left <= 0) {
        resolve();
        return;
      }
      probeTick(look);
    };
    look();
  });
}
`;
/** …whatever its name, its scheduler and its counter; and the counted loop. */
const COUNTED_OTHERWISE: ReadonlyArray<string> = [
  'function seek(): void {\n  if (found() || tries++ > MAX_TRIES) {\n    return;\n  }\n  schedule(50, seek);\n}',
  'const again = (): void => {\n  spent += cost();\n  if (spent < BUDGET) {\n    scope.after(40, \'the next look\', () => again());\n  }\n};',
  'async function wait(): Promise<void> {\n  for (let i = 0; i < 30; i++) {\n    if (ready()) {\n      return;\n    }\n    await whenPainted();\n  }\n}',
];
/** …and none of these: a loop that waits for nothing, a function that calls itself, a counter that ends nothing. */
const NOT_COUNTED: ReadonlyArray<string> = [
  'function each(): void {\n  for (let i = 0; i < cards.length; i++) {\n    show(cards[i]);\n  }\n}',
  'const walk = (node: Node, depth: number): void => {\n  seen++;\n  node.children.forEach((child) => walk(child, depth + 1));\n};',
  'const look = (): void => {\n  looks++;\n  if (!ready()) {\n    probeTick(look);\n  }\n};',
];

describe('a ceiling wait is never a hand-written poll — the rows only fall (a wait is bound to its event)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);

  it('the detector reads the field\'s own form — and not the kernel\'s', () => {
    expect(polledCeilings(THE_FIELDS_POLL), 'the poll of game 3097').to.eq(1);
    expect(polledCeilings(ON_THE_KERNEL), 'a wait on the condition\'s edge').to.eq(0);
  });

  it('the wider detector reads the SILENT, the wrapped and the looped forms — and not the kernel\'s wait, nor the glide', () => {
    expect(wallPolls(THE_FIELDS_POLL), 'the poll of game 3097').to.eq(1);
    expect(wallPolls(THE_SILENT_POLL), 'a poll with no ceiling node — it ends without a word').to.eq(1);
    expect(wallPolls(THE_WRAPPED_POLL), 'a wrapped re-arm on an owned timer').to.eq(1);
    expect(wallPolls(THE_LOOPED_POLL), 'a kernel loop ended on a deadline of its own').to.eq(1);
    expect(wallPolls(ON_THE_KERNEL), 'a wait on the condition\'s edge').to.eq(0);
    expect(wallPolls(THE_GLIDE), 'a frame loop that counts time, ended by an owned bound').to.eq(0);
    expect(wallPolls(THE_ARRAY_EVERY), 'an array\'s `.every` beside an age check is no loop').to.eq(0);
  });

  it('…and the two forms it missed: a BARE number for the end, a LOOP that awaits — never a loop with no clock', () => {
    expect(wallPolls(THE_BARE_NUMBER), 'the draft\'s terminal beat — `> 9000`, named nowhere').to.eq(1);
    expect(wallPolls(THE_AWAITING_LOOP), 'the payout leg — `while (… < deadline) { await frame(); }`').to.eq(1);
    for (const form of NOT_A_WALL_POLL) {
      expect(wallPolls(form), form).to.eq(0);
    }
  });

  it('no file gains a polled ceiling wait; a new file starts at zero; every fall is locked in', () => {
    ratchet(scan(), BASELINE, 'CEILING_POLL_BASELINE',
      'wait on the condition\'s own edge — `scope.wait(until(what, read), {bound})` (boardSpaceGeometry is the model)');
  });

  it('no file gains a hand-written poll on a deadline of its own — said or SILENT; the worklist only falls', () => {
    const now = scan(wallPolls);
    // Game 3097's silent door poll — the first row cured: the door goes back on the stage's own edge, on the kernel.
    const worldBeat = code(fs.readFileSync(path.join(TREE, 'console', 'parliament', 'parliamentWorldBeat.ts'), 'utf8').replace(/\r\n/g, '\n'));
    const door = worldBeat.slice(worldBeat.indexOf('function handDoorBackOnceStageStands('), worldBeat.indexOf('function openColoniesShowStep('));
    expect(door, 'the door waits on the stage\'s own edge').to.match(/\.wait\(\s*until\(/);
    expect(door, '…with no look of its own').to.not.match(/probeTick\(/);
    expect(door, '…and its net is said').to.include('beginCeilingWait(');
    // The two the narrower detector missed — cured with it: each waits on the kernel and its ceiling is said.
    const sale = code(fs.readFileSync(path.join(TREE, 'console', 'patentSale', 'consolePatentSale.ts'), 'utf8').replace(/\r\n/g, '\n'));
    const payout = sale.slice(sale.indexOf('async function executePayout('), sale.indexOf('function answerSpecs('));
    expect(payout, 'the payout leg waits on the kernel').to.match(/\.wait\(\s*polled\(/);
    expect(payout, '…its ceiling said').to.include('\'patent-sale:leg-in\'');
    expect(payout, '…with no loop of its own').to.not.match(/\bwhile\s*\(/);
    const draft = code(fs.readFileSync(path.join(TREE, 'components', 'console', 'draft', 'ConsoleDraftWorkspace.vue'), 'utf8').replace(/\r\n/g, '\n'));
    const doneBeat = draft.slice(draft.indexOf('function armDoneBeat('), draft.indexOf('function enterInspect('));
    expect(doneBeat, 'the terminal beat waits on the delivery\'s own state, its ceiling said').to.match(/untilCeiling\(\{\s*id: 'draft:terminal-delivery'/);
    expect(doneBeat, '…on no clock of the wall').to.not.match(/Date\.now\(\)/);
    ratchet(now, WALL_BASELINE, 'WALL_POLL_BASELINE',
      'wait on the condition\'s own edge — `scope.wait(until(what, read), {bound: motionCeilingMs(…)})` (boardSpaceGeometry is the model)');
  });

  it('the third detector reads a poll that ends on a COUNT, whatever it is called — and not a loop that waits for nothing', () => {
    expect(countedPolls(THE_COUNTED_LOOK), 'the look of the build landing').to.eq(1);
    expect(wallPolls(THE_COUNTED_LOOK) + polledCeilings(THE_COUNTED_LOOK), 'neither ratchet above saw it').to.eq(0);
    for (const form of COUNTED_OTHERWISE) {
      expect(countedPolls(form), form).to.eq(1);
    }
    for (const form of [...NOT_COUNTED, ON_THE_KERNEL, THE_GLIDE, THE_ARRAY_EVERY]) {
      expect(countedPolls(form), form).to.eq(0);
    }
  });

  it('no file gains a hand-written poll that ends on a count — the worklist only falls', () => {
    const now = scan(countedPolls, /\/console\/kernel\//);
    expect(now['src/client/console/shell/colonyController.ts'], 'the build landing looks no more').to.eq(undefined);
    ratchet(now, COUNTED_BASELINE, 'COUNTED_POLL_BASELINE',
      'wait on the condition — `scope.wait(until(…) / polled(…), {bound: {ms: motionCeilingMs(…)}})` (`landingWaits.ts` is the model)');
  });

  it('the wait for a calm board stands on the kernel — the field\'s own row is at zero and stays there', () => {
    const geometry = path.join(TREE, 'console', 'boardSpaceGeometry.ts');
    const source = code(fs.readFileSync(geometry, 'utf8'));
    expect(scan()['src/client/console/boardSpaceGeometry.ts'], 'no poll round its ceiling').to.eq(undefined);
    expect(source, 'it waits on the verdict\'s own edge').to.match(/owner\.wait\(\s*until\(/);
    expect(source, 'on the kernel\'s clock, never the wall\'s').to.not.match(/Date\.now\(\)/);
    expect(source, 'its bound is a motion ceiling').to.match(/motionCeilingMs\(/);
  });
});
