import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

/*
 * A CUT RUN NEVER ACTS AGAIN — THE GUARD (FREEZE ZERO · B2: the box's game 3025 on the pin `74910b95e2`, `fp-count2`,
 * class `reaction-identity/foreign-face/stranded-lift`). The card-reaction chain's run was an integer compared by hand
 * after SOME of its awaits; the one it was not compared after (the standalone step's settle beat, then its recede)
 * let a cut run ask Poseidon's place to settle twice and set the identity sentinel talking — the FOURTH form of one
 * class cured pointwise three times before (the phase's one writer, the rise «belongs to its chain», the recede's own
 * epoch sample), and the attached flight's staggered rises and recedes fired through delayed calls nobody owned. Then
 * the law's own attack: a run asked when its awaited work SETTLED, not where its body CONTINUED, let a cut queued in
 * the microtask between the two through (a face lifted after the cut, a ghost reactor, the next reaction's rows held for
 * good); and a callback handed out of a body (a by-name settle in a degrade, a GSAP `onComplete` that receded a second
 * later) was invisible to a guard that read only awaits and calls by name.
 *
 * The cure is a CONSTRUCTION (`src/client/console/cardReaction/reactionRun.ts`): a run's body is a GENERATOR the run
 * drives — asked and resumed in one synchronous call — so this guard reads every file of `cardReaction/`:
 *   ① a RUN FUNCTION (first parameter `run: ReactionRun`) that waits is a body the run drives (`function*`) — one that
 *     is not a generator is SYNCHRONOUS (no `async`, no `Promise` in its return type: the phase's writer, the step's
 *     owner); no `await` and no `async` function in run code; an `async` function never touches a run; in the director
 *     every `await` is a pure wait's;
 *   ② no delayed continuation in run code (and anywhere in the director): no kernel wait, timer, frame or motion call,
 *     no `.then` / `.catch` / `.finally`, no `catch` clause (the run's `play` is the one place a cut is caught), no
 *     kernel `.wait(…)` for another flow — a release named below excepted;
 *   ③ a frame of the chain is a step of its run (`nextPaintedFrame()` only inside `run.step(…)`);
 *   ④ nobody samples a generation for itself (no `epoch` kept beside the run);
 *   ⑤ a CALLBACK handed out of run code — an argument, a property of an object, a function named and passed — is the
 *     run's hook (`run.hook(…)`: it acts only while the run stands), the run's own (`run.play` / `run.later` /
 *     `run.all`), a synchronous array callback, a `Promise` executor — or a READ / RELEASE named below with its reason;
 *   ⑥ no tween in the director (no `gsap`, no `onComplete` / `onInterrupt` / `onUpdate` / `onStart` / `onRepeat`) —
 *     a tween's callback is a continuation nobody owns; the stage and the places tween, the director never does;
 *   ⑦ every `yield` of run code is a `yield*` of `run.step` / `run.later` / `run.all` or of a run function handed `run`;
 *   ⑧ every generator of these files is a run's body (a run function, or a body handed to `run.play` / `run.later`);
 *   ⑨ THE PLACES (every file that implements or forwards a reactor's emergence, and `cardReaction/` itself): a function
 *     handed the run's `signal` asks it after EVERY await before it acts; an `emergeTarget` that waits or forwards
 *     declares the signal and hands it on;
 *   ⑩ THE DECLARATION OF A LIFT ENDS WITH ITS SETTLE (CI's game 599, #199 — `foreign-face:Poseidon×2`): every settle of a
 *     place the chain asks for (`….settleTarget(…)`, in every file of the folder) is handed to the reactor's declaration
 *     in the same expression — `noteReactorSettling(key, ….settleTarget(card))`, the key a name, never a literal — so a
 *     cut that drops the chain's standing reactors never leaves a face its settle is still bringing down undeclared
 *     (LAW C); `settleTarget` is never taken out of that call (an alias, a destructuring, `.call`, an element access) and
 *     `settleInPlace` is the places' own (`reactorPlaces.ts`; the director's `settleStrandedLifts`, said out loud); and
 *     the rise's faceless branch (a place that emerged and shows no face) settles what ITS place lifted as the run's own
 *     step — `yield* run.step(noteReactorSettling(key, place.settleTarget(card)))`, a statement of the branch — BEFORE it
 *     rises at the stage (LAW B: a settle the stage rise does not wait for is one card in two places — held by state with
 *     the layer mounted in `cardReactionLiftSettle.spec`).
 * The behaviour is held by state in `tests/client/console/cardReactionRunCut.spec.ts`,
 * `cardReactionCutAtEveryTick.spec.ts` (a cut at every microtask of the chain's roads) and `reactionRun.spec.ts`.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const RUN_DIR = 'src/client/console/cardReaction';
const DIRECTOR = `${RUN_DIR}/cardReactionDirector.ts`;
const RUN = `${RUN_DIR}/reactionRun.ts`;

/** The director's functions whose awaits are not the run's — each with the reason it is not a continuation of a run. */
const PURE_WAITS: Readonly<Record<string, string>> = {
  awaitArrivingFace: 'a pure WAIT, exported for the start scene too: its body asks find / live / over and keeps its own wait-graph node — it acts on ' +
    'nothing; the chain waits for it THROUGH its run (`waitPlaceArrival`), with an `over` that ends it with the run',
  composeAnswerFlights: 'no run of its own: it composes two HOSTS\' answer flights — each `prepare` is its own flight\'s run body',
};
/** A RELEASE the director may schedule outside a run (L1: it must happen even when the owner ends) — by function. */
const RELEASES: Readonly<Record<string, string>> = {
  markReactionCause: 'the one-shot cause mark on an element this module does not own comes off at its beat, or when the game screen leaves — a ' +
    'release of the SESSION, never a step of a run',
};
/**
 * THE CALLBACKS A BODY HANDS OUT THAT ARE NOT THE RUN'S HOOKS — by `function:property`, each a READ (it asks, it acts on
 * nothing) or a RELEASE (it must happen whatever became of the run — L1), with its reason and the ONLY calls its body
 * may make (anything else it does is an act — `run.hook(…)`; a hook the body made is always callable).
 */
const HANDED_OUT: Readonly<Record<string, {why: string, calls: ReadonlyArray<string>}>> = {
  'runStandalone:alive': {why: 'READ — the payout wait\'s liveness question; it asks the run itself and the queues', calls: ['stands']},
  'waitPlaceArrival:find': {why: 'READ — the pure wait asks where the card stands', calls: ['findReactorPlace']},
  'waitPlaceArrival:live': {why: 'READ — the pure wait asks whether the card\'s arrival is still live', calls: ['reactorPlaceArriving']},
  'waitPlaceArrival:over': {why: 'READ — the pure wait asks whether it is over (the run gone, nothing arriving)', calls: ['stands', 'reactorPlaceArriving']},
  'waitPlaceArrival:abandoned': {why: 'READ — the pure wait asks whether its run is gone', calls: ['stands']},
  'reactionStage:takenDown': {why: 'READ — the waiting tokens ask whether the player SKIPPED the chain they are of (the reason its cut left on the run\'s signal)', calls: ['String', 'endsWith']},
  'riseAndPayRival:destinationOf': {why: 'READ — where a rival\'s token lands (its seat\'s plaque, else its chip)', calls: ['seatIntakeEnd', 'seatChipFallbackEnd']},
  'runStep:onLeft': {
    why: 'RELEASE — the surface\'s debt and the step\'s «launched» event, whatever became of the run (the batch and the fold wait on them)',
    calls: ['settleSurfaceDebt', 'launchedResolve'],
  },
  'runStep:onArrive': {
    why: 'RELEASE — the row comes off on its touchdown whatever became of the run; the chain\'s count is the run\'s hook',
    calls: ['indexOf', 'splice', 'releasePanelRewardHold'],
  },
};
/** Kernel waits, timers, frames and motion calls — a delayed continuation the run code may not own by itself. */
const DELAYED_CALLS = new Set(['motionBeatGuarantee', 'motionNetGuarantee', 'motionBeat', 'motionNet', 'motionSpan', 'span', 'whenPainted', 'probeTick', 'setTimeout', 'setInterval',
  'requestAnimationFrame', 'queueMicrotask']);
/** …and their method forms (a scope's timers, GSAP's delayed call, a promise's continuation, a kernel wait). */
const DELAYED_METHODS = new Set(['after', 'afterFrame', 'everyFrame', 'sleep', 'delayedCall', 'guarantee', 'then', 'catch', 'finally', 'wait']);
/** Array methods that call back BEFORE they return — a callback of theirs is no continuation. */
const SYNC_CALLBACKS = new Set(['map', 'filter', 'forEach', 'some', 'every', 'find', 'findIndex', 'findLast', 'flatMap', 'reduce', 'sort']);
/** A tween's callbacks. */
const TWEEN_KEYS = new Set(['onComplete', 'onInterrupt', 'onUpdate', 'onStart', 'onRepeat', 'onReverseComplete']);
const RUN_METHODS = new Set(['step', 'later', 'all']);
const RUN_OWN = new Set(['hook', 'play', 'later', 'all']);

type Verdict = {violations: Array<string>, runFunctions: Array<string>, bodies: number, steps: number, yields: number};

const isFunctionLike = (n: ts.Node): n is ts.FunctionDeclaration | ts.FunctionExpression | ts.ArrowFunction | ts.MethodDeclaration =>
  ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isMethodDeclaration(n);
const isGenerator = (n: ts.Node): boolean => (ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isMethodDeclaration(n)) && n.asteriskToken !== undefined;
const isAsync = (n: ts.Node): boolean => isFunctionLike(n) && (ts.getCombinedModifierFlags(n as ts.Declaration) & ts.ModifierFlags.Async) !== 0;

/** The law's reading of one source text of `cardReaction/` — pure (the guard runs it on every file and on the fixtures). */
function runLawVerdict(source: string, file: string): Verdict {
  const director = file === DIRECTOR;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const line = (node: ts.Node): number => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
  const top = new Map<ts.Node, string>();
  const topFunctions = new Set<string>();
  for (const statement of sf.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name !== undefined) {
      top.set(statement, statement.name.text);
      topFunctions.add(statement.name.text);
    } else if (ts.isVariableStatement(statement)) {
      for (const d of statement.declarationList.declarations) {
        if (ts.isIdentifier(d.name)) {
          top.set(d, d.name.text);
        }
      }
    }
  }
  const owner = (node: ts.Node): string => {
    for (let at: ts.Node | undefined = node; at !== undefined; at = at.parent) {
      const name = top.get(at);
      if (name !== undefined) {
        return name;
      }
    }
    return '(module)';
  };
  const isRunParam = (p: ts.ParameterDeclaration | undefined): boolean => p !== undefined && ts.isIdentifier(p.name) && p.name.text === 'run' &&
    p.type?.getText(sf) === 'ReactionRun';
  const runFunctionNodes: Array<ts.FunctionDeclaration> = [];
  const visitFns = (node: ts.Node): void => {
    if (ts.isFunctionDeclaration(node) && node.name !== undefined && isRunParam(node.parameters[0])) {
      runFunctionNodes.push(node);
    }
    ts.forEachChild(node, visitFns);
  };
  visitFns(sf);
  const runFunctions = runFunctionNodes.map((n) => n.name?.text ?? '?');
  const isRunCall = (node: ts.Node, methods: ReadonlySet<string>): boolean => ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) && ts.isIdentifier(node.expression.expression) && node.expression.expression.text === 'run' &&
    methods.has(node.expression.name.text);
  /** A generator handed to the run itself (`run.play(function*…)`, `run.later(ms, what, function*…)`). */
  const handedToRun = (n: ts.Node): boolean => ts.isFunctionExpression(n) && n.parent !== undefined && isRunCall(n.parent, new Set(['play', 'later'])) &&
    (n.parent as ts.CallExpression).arguments.includes(n);
  /** The function names a run (the identifier `run` — never a property called `run`, a kernel scope's own method). */
  const mentionsRun = (fn: ts.Node): boolean => {
    let found = false;
    const walk = (n: ts.Node): void => {
      if (ts.isIdentifier(n) && n.text === 'run' && !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) &&
        !(ts.isPropertyAssignment(n.parent) && n.parent.name === n)) {
        found = true;
      }
      ts.forEachChild(n, walk);
    };
    ts.forEachChild(fn, walk);
    return found;
  };
  /** Run code: inside a run function or inside a generator (every generator here is a run's body — ⑧). */
  const inRunCode = (node: ts.Node): boolean => {
    for (let at: ts.Node | undefined = node; at !== undefined; at = at.parent) {
      if (isGenerator(at) || (ts.isFunctionDeclaration(at) && isRunParam(at.parameters[0]))) {
        return true;
      }
    }
    return false;
  };
  /** The functions a body could hand out by NAME: the file's top-level functions that are not run functions, and every local function value of run code. */
  const named = new Set([...topFunctions].filter((n) => !runFunctions.includes(n)));
  const collectLocal = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer !== undefined &&
      (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer)) && inRunCode(node)) {
      named.add(node.name.text);
    }
    ts.forEachChild(node, collectLocal);
  };
  collectLocal(sf);
  const violations: Array<string> = [];
  const say = (rule: string, node: ts.Node, what: string): void => {
    violations.push(`${rule} ${path.basename(file)} ${owner(node)}:${line(node)} — ${what}`);
  };
  let steps = 0;
  let yields = 0;
  let bodies = 0;
  /** Where a function value is handed: `call:<callee>`, `new:<callee>`, `prop:<key>` — or `undefined` (not handed out). */
  const handing = (node: ts.Node): string | undefined => {
    const parent = node.parent;
    if (parent === undefined) {
      return undefined;
    }
    if (ts.isCallExpression(parent) && parent.arguments.includes(node as ts.Expression)) {
      const callee = parent.expression;
      if (isRunCall(parent, RUN_OWN)) {
        return 'run';
      }
      const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : callee.getText(sf);
      return ts.isPropertyAccessExpression(callee) && SYNC_CALLBACKS.has(name) ? 'sync' : `call:${name}`;
    }
    if (ts.isNewExpression(parent) && parent.arguments?.includes(node as ts.Expression)) {
      return ts.isIdentifier(parent.expression) && parent.expression.text === 'Promise' ? 'sync' : `new:${parent.expression.getText(sf)}`;
    }
    if ((ts.isPropertyAssignment(parent) && parent.initializer === node) || ts.isShorthandPropertyAssignment(parent)) {
      return `prop:${parent.name.getText(sf)}`;
    }
    if (ts.isMethodDeclaration(node) && ts.isObjectLiteralExpression(parent)) {
      return `prop:${node.name.getText(sf)}`;
    }
    return undefined;
  };
  /** The run's hooks a body made (`const x = run.hook(…)`) — callable anywhere: they act only while the run stands. */
  const hooks = new Set<string>();
  const collectHooks = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer !== undefined && isRunCall(node.initializer, new Set(['hook']))) {
      hooks.add(node.name.text);
    }
    ts.forEachChild(node, collectHooks);
  };
  collectHooks(sf);
  const judgeHanded = (node: ts.Node, what: string): void => {
    const how = handing(node);
    if (how === undefined || how === 'run' || how === 'sync') {
      return;
    }
    const row = how.startsWith('prop:') ? `${owner(node)}:${how.slice(5)}` : undefined;
    const listed = row === undefined ? undefined : HANDED_OUT[row];
    if (listed === undefined) {
      say('⑤', node, `${what} handed out of the run (${how}) — \`run.hook(…)\` (it acts only while the run stands), or a READ / RELEASE named on this guard`);
      return;
    }
    // A named read / release does only what its row names: any other call in it is an act — the run's hook.
    const walk = (n: ts.Node): void => {
      if (ts.isCallExpression(n)) {
        const callee = n.expression;
        const called = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : callee.getText(sf);
        if (!listed.calls.includes(called) && !hooks.has(called)) {
          say('⑤', n, `\`${called}(…)\` inside the named ${listed.why.split(' — ')[0]} \`${row}\` — an act there is the run's hook (\`run.hook(…)\`)`);
        }
      }
      ts.forEachChild(n, walk);
    };
    if (isFunctionLike(node)) {
      ts.forEachChild(node, walk);
    }
  };
  const visit = (node: ts.Node): void => {
    const fn = owner(node);
    const run = inRunCode(node);
    // ⑧ every generator is a run's body.
    if (isGenerator(node)) {
      bodies++;
      const ok = ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) && isRunParam(node.parameters[0])) || handedToRun(node);
      if (!ok) {
        say('⑧', node, 'a generator that is no run\'s body (a run function `function* f(run: ReactionRun, …)`, or a body handed to `run.play` / `run.later`)');
      }
    }
    // ① a run function that waits is a body; no await / async in run code; an async function never touches a run.
    if (ts.isFunctionDeclaration(node) && isRunParam(node.parameters[0]) && !isGenerator(node) &&
      (isAsync(node) || /\bPromise\b/.test(node.type?.getText(sf) ?? ''))) {
      say('①', node, `the run function \`${node.name?.text}\` waits and is not a body the run drives — \`function* ${node.name?.text}(run: ReactionRun, …): RunBody<…>\``);
    }
    if (isAsync(node)) {
      if (run) {
        say('①', node, 'an `async` function in run code — a body waits by `yield* run.step(…)`, resumed by the run');
      } else if (mentionsRun(node)) {
        say('①', node, 'an `async` function touches a run — an await resumes its body a microtask after its work settled, past any cut');
      }
    }
    if (ts.isAwaitExpression(node) && (run || (director && PURE_WAITS[fn] === undefined))) {
      say('①', node, `\`await ${node.expression.getText(sf).slice(0, 80)}\` — a body waits by \`yield* run.step(…)\` (an await resumes it past a cut)`);
    }
    // ⑦ the yields of run code.
    if (ts.isYieldExpression(node) && run) {
      yields++;
      const e = node.expression;
      const ok = node.asteriskToken !== undefined && e !== undefined && ts.isCallExpression(e) && (isRunCall(e, RUN_METHODS) ||
        (ts.isIdentifier(e.expression) && runFunctions.includes(e.expression.text) && e.arguments[0] !== undefined && ts.isIdentifier(e.arguments[0]) &&
          e.arguments[0].text === 'run'));
      if (!ok) {
        say('⑦', node, `\`${node.getText(sf).slice(0, 80)}\` — a body waits only by \`yield* run.step(…)\` / \`run.later\` / \`run.all\` / a run function handed \`run\``);
      }
    }
    if (ts.isCallExpression(node)) {
      // (The run's waits: a step, a turn of the run, bodies side by side.)
      if (isRunCall(node, RUN_METHODS)) {
        steps++;
      }
      const callee = node.expression;
      const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : undefined;
      const watched = run || director;
      // ② delayed continuations.
      if (watched && ts.isIdentifier(callee) && name !== undefined && DELAYED_CALLS.has(name) && PURE_WAITS[fn] === undefined) {
        say('②', node, `\`${name}(…)\` is a delayed continuation the run does not own (run.later / run.step)`);
      }
      if (watched && ts.isPropertyAccessExpression(callee) && name !== undefined && DELAYED_METHODS.has(name) && !(name === 'guarantee' && RELEASES[fn] !== undefined)) {
        say('②', node, name === 'wait' ?
          '`.wait(…)` — a kernel wait for another flow: the run\'s kind (`scene`) may wait only on the submit and its gates (`flowKinds.ts`)' :
          `\`.${name}(…)\` is a delayed continuation the run does not own (run.later / run.step / run.hook)`);
      }
      // ③ a frame is a step.
      if (watched && ts.isIdentifier(callee) && callee.text === 'nextPaintedFrame' && PURE_WAITS[fn] === undefined) {
        const parent = node.parent;
        if (!(ts.isCallExpression(parent) && isRunCall(parent, new Set(['step'])))) {
          say('③', node, 'a frame of the chain outside its run (`yield* run.step(nextPaintedFrame())`)');
        }
      }
    }
    if (ts.isCatchClause(node) && (run || director)) {
      say('②', node, 'a `catch` in run code (the run\'s `play` is the one place a cut is caught — a catch here resumes a cut body)');
    }
    // ④ no hand-kept generation.
    if (ts.isIdentifier(node) && (node.text === 'epoch' || node.text === 'myEpoch')) {
      say('④', node, `a generation sampled by hand (\`${node.text}\`) — a continuation asks its run`);
    }
    // ⑤ callbacks handed out of run code.
    if (run && (ts.isArrowFunction(node) || ts.isFunctionExpression(node) || (ts.isMethodDeclaration(node) && ts.isObjectLiteralExpression(node.parent)))) {
      judgeHanded(node, 'a callback');
    }
    if (run && ts.isIdentifier(node) && named.has(node.text) && !(ts.isCallExpression(node.parent) && node.parent.expression === node)) {
      judgeHanded(node, `the function \`${node.text}\``);
    }
    // ⑥ no tween in the director (nor in any run code).
    if ((director || run) && ts.isIdentifier(node) && node.text === 'gsap') {
      say('⑥', node, '`gsap` — a tween\'s callback is a continuation nobody owns: the stage and the places tween, the director never does');
    }
    if ((director || run) && (ts.isPropertyAssignment(node) || ts.isMethodDeclaration(node) || ts.isShorthandPropertyAssignment(node)) &&
      node.name !== undefined && TWEEN_KEYS.has(node.name.getText(sf))) {
      say('⑥', node, `\`${node.name.getText(sf)}\` — a tween's callback is a continuation nobody owns`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return {violations: [...new Set(violations)], runFunctions, bodies, steps, yields};
}

/** A `.vue` file's scripts, everything else blanked (the lines keep their numbers). */
function scriptOf(file: string, text: string): string {
  if (!file.endsWith('.vue')) {
    return text;
  }
  let out = '';
  let at = 0;
  for (const m of text.matchAll(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/g)) {
    const start = (m.index ?? 0) + m[1].length;
    out += text.slice(at, start).replace(/[^\n]/g, ' ') + m[2];
    at = start + m[2].length;
  }
  return out + text.slice(at).replace(/[^\n]/g, ' ');
}

/** ⑨ THE PLACES' SIGNAL — pure (run on every place file and on the fixtures). */
function signalVerdict(source: string, file: string): Array<string> {
  const sf = ts.createSourceFile(file, scriptOf(file, source), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const line = (node: ts.Node): number => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
  const out: Array<string> = [];
  const signalOf = (fn: ts.SignatureDeclaration): string | undefined => {
    for (const p of fn.parameters) {
      if (ts.isIdentifier(p.name) && (p.name.text === 'signal' || /\bAbortSignal\b/.test(p.type?.getText(sf) ?? ''))) {
        return p.name.text;
      }
    }
    return undefined;
  };
  /** The nodes of `fn`'s own body (never a nested function's) that match. */
  const own = <T extends ts.Node>(fn: ts.Node, match: (n: ts.Node) => n is T): Array<T> => {
    const found: Array<T> = [];
    const walk = (n: ts.Node): void => {
      if (n !== fn && isFunctionLike(n)) {
        return;
      }
      if (match(n)) {
        found.push(n);
      }
      ts.forEachChild(n, walk);
    };
    ts.forEachChild(fn, walk);
    return found;
  };
  const containsReturn = (n: ts.Node): boolean => ts.isReturnStatement(n) || (ts.forEachChild(n, (c) => (isFunctionLike(c) ? undefined : containsReturn(c) || undefined)) ?? false);
  const asks = (s: ts.Statement, sig: string): boolean => ts.isIfStatement(s) && new RegExp(`\\b${sig}\\??\\.aborted\\b`).test(s.expression.getText(sf)) &&
    containsReturn(s.thenStatement);
  const plainReturn = (s: ts.Statement): boolean => ts.isReturnStatement(s) && (s.expression === undefined || ts.isIdentifier(s.expression) ||
    ts.isLiteralExpression(s.expression) || s.expression.kind === ts.SyntaxKind.TrueKeyword || s.expression.kind === ts.SyntaxKind.FalseKeyword);
  const pureAwait = (s: ts.Statement): boolean => ts.isExpressionStatement(s) && ts.isAwaitExpression(s.expression);
  /** The first statement that ACTS after `awaited` before the signal is asked — `undefined` when none does. */
  const actAfter = (awaited: ts.AwaitExpression, fn: ts.SignatureDeclaration & {body?: ts.Node}, sig: string): ts.Node | undefined => {
    const body = fn.body;
    if (body === undefined || !ts.isBlock(body)) {
      return undefined;
    }
    const holder = awaited.parent;
    const whole = (ts.isExpressionStatement(holder) || ts.isReturnStatement(holder)) ||
      (ts.isVariableDeclaration(holder) && holder.initializer === awaited && ts.isVariableDeclarationList(holder.parent) && holder.parent.declarations.length === 1);
    if (!whole) {
      return awaited;
    }
    let stmt: ts.Node = ts.isVariableDeclaration(holder) ? holder.parent.parent : holder;
    for (;;) {
      const block = stmt.parent;
      if (block === undefined || !ts.isBlock(block)) {
        return stmt;
      }
      for (const s of block.statements.slice(block.statements.indexOf(stmt as ts.Statement) + 1)) {
        if (asks(s, sig) || plainReturn(s)) {
          return undefined;
        }
        if (!pureAwait(s)) {
          return s;
        }
      }
      if (block === body) {
        return undefined;
      }
      let up: ts.Node = block.parent;
      while (up.parent !== undefined && !ts.isBlock(up.parent)) {
        if (ts.isIterationStatement(up, false)) {
          return up;
        }
        up = up.parent;
      }
      if (ts.isIterationStatement(up, false)) {
        return up;
      }
      stmt = up;
    }
  };
  const nameOf = (fn: ts.Node): string | undefined => {
    if ((ts.isFunctionDeclaration(fn) || ts.isMethodDeclaration(fn)) && fn.name !== undefined) {
      return fn.name.getText(sf);
    }
    const parent = fn.parent;
    if (parent !== undefined && (ts.isPropertyAssignment(parent) || ts.isVariableDeclaration(parent))) {
      return parent.name.getText(sf);
    }
    return undefined;
  };
  const visit = (node: ts.Node): void => {
    if (isFunctionLike(node)) {
      const sig = signalOf(node);
      const awaits = own(node, ts.isAwaitExpression);
      if (sig !== undefined) {
        for (const awaited of awaits) {
          const act = actAfter(awaited, node, sig);
          if (act !== undefined) {
            out.push(`⑨ ${path.basename(file)}:${line(act)} — acts after \`await ${awaited.expression.getText(sf).slice(0, 60)}\` (line ${line(awaited)}) ` +
              `before it asks \`${sig}.aborted\` — a place never lifts for a run that ended`);
          }
        }
      }
      const name = nameOf(node);
      if (name === 'emergeTarget' || name === 'emergeTargets') {
        const forwards = own(node, ts.isCallExpression).filter((c) => {
          const callee = c.expression;
          const called = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : '';
          return called === 'emergeTarget' || called === 'emergeTargets';
        });
        if ((awaits.length > 0 || forwards.length > 0) && sig === undefined) {
          out.push(`⑨ ${path.basename(file)}:${line(node)} — \`${name}\` waits or forwards and declares no \`signal\` (the run's — \`ReactorEmergence\`)`);
        }
        for (const forward of forwards) {
          if (sig !== undefined && !forward.arguments.some((a) => ts.isIdentifier(a) && a.text === sig)) {
            out.push(`⑨ ${path.basename(file)}:${line(forward)} — \`${forward.getText(sf).slice(0, 60)}\` does not hand the run's \`${sig}\` on`);
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/**
 * ⑩ THE SETTLES' HAND-OVER — pure (run on every file of the folder and on the fixtures). `faceless` is the director's
 * check of its faceless branch: found (anti-vacuous) and settling before its stage rise.
 */
function settleVerdict(source: string, file: string): {violations: Array<string>, settles: number, faceless: number} {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const base = path.basename(file);
  const line = (node: ts.Node): number => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
  const violations: Array<string> = [];
  const said = new Set<number>();
  /** One verdict per line — a bypass written on one line is one bypass. */
  const say = (node: ts.Node, why: string): void => {
    if (!said.has(line(node))) {
      said.add(line(node));
      violations.push(`⑩ ${base}:${line(node)} — ${why}`);
    }
  };
  let settles = 0;
  let faceless = 0;
  const calls = (node: ts.Node, name: string): node is ts.CallExpression => ts.isCallExpression(node) &&
    ((ts.isIdentifier(node.expression) && node.expression.text === name) || (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === name));
  /** The reactor's key — a name or a member (`key`, `risen.key`), never a literal: a settle handed to nobody's declaration. */
  const reactorKey = (hand: ts.CallExpression): boolean => {
    const key = hand.arguments[0];
    return key !== undefined && (ts.isIdentifier(key) || ts.isPropertyAccessExpression(key));
  };
  const handedOver = (settle: ts.CallExpression): boolean => {
    const parent = settle.parent;
    return parent !== undefined && calls(parent, 'noteReactorSettling') && parent.arguments[1] === settle && reactorKey(parent);
  };
  const within = (node: ts.Node, fnName: string): boolean => {
    for (let at: ts.Node | undefined = node.parent; at !== undefined; at = at.parent) {
      if (ts.isFunctionDeclaration(at) && at.name?.text === fnName) {
        return true;
      }
    }
    return false;
  };
  const visit = (node: ts.Node): void => {
    // Every mention of a place's settle is a CALL handed over to the reactor's declaration — or a place's own member (a
    // type's signature, an implementation's key). An alias, a destructuring, `.call`, an element access: a settle the
    // hand-over never sees.
    if (ts.isIdentifier(node) && node.text === 'settleTarget') {
      const parent = node.parent;
      const member = (ts.isPropertySignature(parent) || ts.isMethodSignature(parent) || ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent) ||
        ts.isFunctionDeclaration(parent)) && parent.name === node;
      if (ts.isPropertyAccessExpression(parent) && parent.name === node && ts.isCallExpression(parent.parent) && parent.parent.expression === parent) {
        settles++;
        if (!handedOver(parent.parent)) {
          say(parent.parent, `\`${parent.parent.getText(sf).slice(0, 70)}\` settles a place and keeps its declaration with the chain: a cut ` +
            'drops it while the settle still brings the face down — hand it over: `noteReactorSettling(key, ….settleTarget(card))`');
        }
      } else if (!member) {
        say(node, `\`${parent.getText(sf).slice(0, 70)}\` takes a place's settle out of the call the hand-over reads — write ` +
          '`noteReactorSettling(key, ….settleTarget(card))`');
      }
    }
    if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression) && node.argumentExpression.text === 'settleTarget') {
      say(node, `\`${node.getText(sf).slice(0, 70)}\` reaches a place's settle by its name as a string — write \`noteReactorSettling(key, ….settleTarget(card))\``);
    }
    // The places' own settle is the places' (`reactorPlaces.ts`) — the director asks a place, never a face, except to bring
    // a stranded lift down (`settleStrandedLifts`, said out loud).
    if (ts.isIdentifier(node) && node.text === 'settleInPlace' && base !== 'reactorPlaces.ts' && !ts.isImportSpecifier(node.parent) &&
      !within(node, 'settleStrandedLifts')) {
      say(node, '`settleInPlace` by hand outside the places — a settle no declaration is handed: ask the place (`noteReactorSettling(key, ….settleTarget(card))`)');
    }
    if (calls(node, 'noteReactorSettling') && !reactorKey(node)) {
      say(node, `\`${node.getText(sf).slice(0, 70)}\` hands a settle to no reactor's declaration (its key is a name or a member, never a literal)`);
    }
    // LAW B: inside `rise`, the branch of a place that emerged and shows no face (`….face === undefined`, rising again)
    // settles THAT place's lift as the run's own step — awaited — BEFORE the stage rise: `yield* run.step(
    // noteReactorSettling(key, place.settleTarget(card)))`, a statement of the branch itself.
    if (ts.isIfStatement(node) && /\.face === undefined/.test(node.expression.getText(sf))) {
      let fn: ts.Node | undefined = node.parent;
      while (fn !== undefined && !ts.isFunctionDeclaration(fn)) {
        fn = fn.parent;
      }
      const rise = fn !== undefined && ts.isFunctionDeclaration(fn) && fn.name?.text === 'rise' ? fn : undefined;
      const statements = ts.isBlock(node.thenStatement) ? [...node.thenStatement.statements] : [node.thenStatement];
      const risesAgain = (n: ts.Node): boolean => {
        let found = false;
        const walk = (m: ts.Node): void => {
          found ||= ts.isCallExpression(m) && ts.isIdentifier(m.expression) && m.expression.text === 'rise';
          ts.forEachChild(m, walk);
        };
        walk(n);
        return found;
      };
      const stageRise = statements.findIndex(risesAgain);
      if (rise !== undefined && stageRise >= 0) {
        faceless++;
        const runParam = rise.parameters[0]?.name.getText(sf) ?? 'run';
        let placeName: string | undefined;
        const findPlace = (m: ts.Node): void => {
          if (placeName === undefined && ts.isCallExpression(m) && ts.isPropertyAccessExpression(m.expression) && m.expression.name.text === 'emergeTarget') {
            placeName = m.expression.expression.getText(sf);
          }
          ts.forEachChild(m, findPlace);
        };
        findPlace(rise);
        const settlesFirst = statements.slice(0, stageRise).some((st) => {
          if (!ts.isExpressionStatement(st) || !ts.isYieldExpression(st.expression) || st.expression.asteriskToken === undefined) {
            return false;
          }
          const step = st.expression.expression;
          if (step === undefined || !ts.isCallExpression(step) || step.expression.getText(sf) !== `${runParam}.step`) {
            return false;
          }
          const hand = step.arguments[0];
          const settle = hand !== undefined && calls(hand, 'noteReactorSettling') ? hand.arguments[1] : undefined;
          return settle !== undefined && ts.isCallExpression(settle) && ts.isPropertyAccessExpression(settle.expression) &&
            settle.expression.name.text === 'settleTarget' && settle.expression.expression.getText(sf) === placeName;
        });
        if (!settlesFirst) {
          say(node, 'the faceless branch rises at the stage before the run\'s own step on ITS place\'s settle — ' +
            `\`yield* ${runParam}.step(noteReactorSettling(key, ${placeName ?? 'place'}.settleTarget(card)))\` comes first (LAW B — CI's game 599, road 2: the ` +
            'lift stood for good; a settle the rise does not wait for is one card in two places)');
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return {violations, settles, faceless};
}

function sourcesUnder(dir: string, exts: ReadonlyArray<string>): Array<string> {
  const out: Array<string> = [];
  for (const entry of fs.readdirSync(path.join(ROOT, dir), {withFileTypes: true})) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      out.push(...sourcesUnder(rel, exts));
    } else if (exts.some((e) => entry.name.endsWith(e))) {
      out.push(rel);
    }
  }
  return out;
}
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

describe('A CUT RUN NEVER ACTS AGAIN — no continuation of the card-reaction chain outside its run', () => {
  const runFiles = sourcesUnder(RUN_DIR, ['.ts']).filter((f) => f !== RUN);
  const verdicts = new Map(runFiles.map((f) => [f, runLawVerdict(read(f), f)]));
  const director = verdicts.get(DIRECTOR);

  it('reads every file of `cardReaction/` and the director (anti-vacuous): its run functions, its bodies, its steps and its yields are found', () => {
    expect(runFiles.length, 'the files of the folder').to.be.greaterThan(8);
    expect(director, 'the director is read').is.not.undefined;
    for (const fn of ['rise', 'riseAtSeat', 'recede', 'pacedWait', 'runStep', 'playBatch', 'playRivals', 'riseAndPayRival', 'waitPlaceArrival', 'waitBlockingQuiet',
      'waitBoardScenesOwedQuiet', 'waitSittingQuiet', 'waitHydroStoryQuiet', 'waitRatingStoryQuiet', 'waitRatingStoryLoop', 'waitAttachedQuiet', 'waitDecisionClear']) {
      expect(director?.runFunctions, `${fn} is a run function`).to.include(fn);
    }
    expect(director?.bodies, 'the chain\'s bodies (generators) are read').to.be.at.least(20);
    expect(director?.steps, 'the chain waits through its run (`run.step` · `run.later` · `run.all`)').to.be.greaterThan(25);
    expect(director?.yields, 'every yield of the chain was read').to.be.greaterThan(40);
    const text = read(DIRECTOR);
    for (const fn of [...Object.keys(PURE_WAITS), ...Object.keys(RELEASES), ...Object.keys(HANDED_OUT).map((k) => k.split(':')[0])]) {
      expect(text, `${fn} — a name on this guard's lists is still in the director (or its row leaves)`).to.match(new RegExp(`function\\*? ${fn}\\b`));
    }
    for (const row of Object.keys(HANDED_OUT)) {
      const [fn, key] = row.split(':');
      const body = text.slice(text.search(new RegExp(`function\\*? ${fn}\\b`)));
      expect(body.slice(0, body.indexOf('\n}\n')), `${row} — the callback named on this guard is still handed out there (or its row leaves)`).to.match(new RegExp(`\\b${key}: `));
    }
  });

  it('① ② ③ ④ ⑤ ⑥ ⑦ ⑧ every await, delayed call, frame, yield and callback of the chain goes through its run — in every file of the folder', () => {
    const all = [...verdicts.values()].flatMap((v) => v.violations);
    expect(all, 'write the continuation through the run (reactionRun.ts): `yield* run.step(…)`, `run.later(…)`, `run.all(…)`, `run.hook(…)`').to.deep.equal([]);
  });

  const rules = (src: string, file = DIRECTOR): Array<string> => runLawVerdict(src, file).violations.map((v) => v.slice(0, 1)).sort();

  it('the law bites — the box\'s game 3025 written back, an await, the attached flight\'s delayed stagger, a hand-kept epoch are refused', () => {
    // The recede handed no run — the class.
    const settleThenRecede = [
      'function* runStepBody(run: ReactionRun, risen: Risen): RunBody<void> {',
      '  yield* run.step(transfers());',
      '  yield* pacedWait(run, 240);',
      '  yield* recede(risen);',
      '}',
      'function* recede(run: ReactionRun, risen: Risen): RunBody<void> { yield* run.step(settle(risen)); }',
      'function* pacedWait(run: ReactionRun, ms: number): RunBody<void> { yield* run.step(nextPaintedFrame()); }',
    ].join('\n');
    expect(runLawVerdict(settleThenRecede, DIRECTOR).violations.map((v) => v.split(' — ')[0])).to.deep.equal(['⑦ cardReactionDirector.ts runStepBody:4']);
    // The await written back: a run function that is not a body, and an await that resumes past a cut.
    const awaited = 'async function recede(run: ReactionRun, risen: Risen): Promise<void> { await run.step(settle(risen)); }';
    expect(rules(awaited), 'not a body · async in run code · the await').to.deep.equal(['①', '①', '①']);
    // The attached flight's old stagger.
    const stagger = [
      'function finish(run: ReactionRun, faces: Array<Risen>): Promise<Array<void>> {',
      '  return Promise.all(faces.map((r, i) => new Promise<void>((resolve) => {',
      '    motionBeatGuarantee(60 * i, \'a face recedes in its turn\', () => { void recede(run, r).then(resolve); });',
      '  })));',
      '}',
    ].join('\n');
    const refused = runLawVerdict(stagger, DIRECTOR).violations.map((v) => v.split(' — ')[1]);
    expect(refused).to.include('`motionBeatGuarantee(…)` is a delayed continuation the run does not own (run.later / run.step)');
    expect(refused).to.include('`.then(…)` is a delayed continuation the run does not own (run.later / run.step / run.hook)');
    expect(refused.some((v) => v.startsWith('a callback handed out of the run (call:motionBeatGuarantee)')), 'the delayed callback itself').eq(true);
    const sampled = 'async function waitX(myEpoch: number): Promise<void> { while (epoch === myEpoch) { await nextPaintedFrame(); } }';
    expect(rules(sampled), 'the await, the bare frame, and both hand-kept generations').to.deep.equal(['①', '③', '④', '④']);
    // A kernel wait for another flow.
    expect(rules('function* waitStory(run: ReactionRun): RunBody<void> { yield* run.step(consoleSessionScope().wait(ended(story), {bound: 1})); }')).to.deep.equal(['②']);
  });

  it('the law bites — a callback handed out of a body: the attack\'s by-name settle in a degrade and its GSAP `onComplete` recede are refused', () => {
    // The attack's mutation of `runStep`'s degrade, word for word.
    const mutated = [
      'function runStep(run: ReactionRun, entry: Standalone): StepRun {',
      '  const done = run.play(function*() {',
      '    const risen = yield* rise(run, entry.group);',
      '    yield* run.step(runResourceTransfers({specs: [],',
      '      onDegrade: (spec: ResourceTransferSpec, why: string) => {',
      '        noteDegrade(why);',
      '        void risen.emergence?.settleTarget(entry.group.card);',
      '        gsap.to(document.body, {duration: 1, onComplete: () => { void recede(run, risen); }});',
      '      },',
      '    }));',
      '  });',
      '  return {done};',
      '}',
      'function* rise(run: ReactionRun, group: Group): RunBody<Risen> { return yield* run.step(lift(group)); }',
      'function* recede(run: ReactionRun, risen: Risen): RunBody<void> { yield* run.step(settle(risen)); }',
      'function noteDegrade(why: string): void { state.degraded = why; }',
    ].join('\n');
    const refused = runLawVerdict(mutated, DIRECTOR).violations.map((v) => v.split(' — ').slice(1).join(' — '));
    expect(refused, 'the degrade, unhooked').to.include('a callback handed out of the run (prop:onDegrade) — `run.hook(…)` (it acts only while the run stands), or a READ / RELEASE named on this guard');
    expect(refused, 'the tween\'s callback').to.include('a callback handed out of the run (prop:onComplete) — `run.hook(…)` (it acts only while the run stands), or a READ / RELEASE named on this guard');
    expect(refused.filter((v) => v.startsWith('`gsap`')), 'the tween').to.have.length(1);
    expect(refused.filter((v) => v.startsWith('`onComplete`')), 'the tween\'s callback key').to.have.length(1);
    // The same degrade as the run's hook passes; a named function handed out bare does not.
    const hooked = mutated.replace(/onDegrade: \(spec[\s\S]*?\n {6}\},\n/, 'onDegrade: run.hook((spec: ResourceTransferSpec, why: string) => noteDegrade(why)),\n');
    expect(runLawVerdict(hooked, DIRECTOR).violations, 'hooked').to.deep.equal([]);
    const bare = hooked.replace('onDegrade: run.hook((spec: ResourceTransferSpec, why: string) => noteDegrade(why)),', 'onDegrade: noteDegrade,');
    expect(runLawVerdict(bare, DIRECTOR).violations.map((v) => v.split(' — ')[1].slice(0, 44))).to.deep.equal(['the function `noteDegrade` handed out of the']);
    // The touchdown's release that counted into whichever chain stood by then (the attack's finding 3): an act inside a
    // named release is refused; the same count as the run's hook passes.
    const countInRelease = [
      'function runStep(run: ReactionRun, entry: Standalone): StepRun {',
      '  const countLanded = () => { state.landed++; };',
      '  const done = run.play(function*() {',
      '    yield* run.step(runResourceTransfers({specs: [],',
      '      onArrive: (spec: Spec) => {',
      '        releasePanelRewardHold(spec);',
      '        countLanded();',
      '      },',
      '    }));',
      '  });',
      '  return {done};',
      '}',
    ].join('\n');
    expect(runLawVerdict(countInRelease, DIRECTOR).violations.map((v) => v.split(' — ').slice(1).join(' — ')))
      .to.deep.equal(['`countLanded(…)` inside the named RELEASE `runStep:onArrive` — an act there is the run\'s hook (`run.hook(…)`)']);
    expect(runLawVerdict(countInRelease.replace('const countLanded = () => { state.landed++; };', 'const countLanded = run.hook(() => { state.landed++; });'), DIRECTOR)
      .violations, 'the count as the run\'s hook').to.deep.equal([]);
    // A stray generator, and a bare yield.
    expect(rules('function* helper(n: number): Generator<number> { yield n; }'), 'a bare yield, and no run\'s body').to.deep.equal(['⑦', '⑧']);
  });

  it('the law bites in ANY file of the folder — a continuation moved out of the director is read where it went', () => {
    const helper = [
      'export async function recedeLater(run: ReactionRun, risen: Risen): Promise<void> {',
      '  await settle(risen);',
      '  risen.face?.remove();',
      '}',
    ].join('\n');
    expect(runLawVerdict(helper, `${RUN_DIR}/cardReactionRecede.ts`).violations.map((v) => v.slice(0, 1)).sort()).to.deep.equal(['①', '①', '①']);
  });

  it('⑨ the places — a function handed the run\'s signal asks it after EVERY await before it acts; an emergence that waits or forwards hands the signal on', () => {
    // A place is a file that implements, forwards or BUILDS a reactor's emergence (the start scene builds its seat's
    // from `seatReactorEmergence` and keeps the start place's face wait — the run's signal — in its own script).
    const places = [...new Set([...sourcesUnder('src/client', ['.ts', '.vue']).filter((f) => /emergeTarget|ReactorEmergence\b/.test(read(f))), ...runFiles])];
    for (const known of ['src/client/components/console/consoleStartSceneState.ts', 'src/client/components/console/played/ConsolePlayedReceivingStage.vue',
      'src/client/console/played/consolePlayedHero.ts', 'src/client/components/console/ConsoleStartScene.vue', `${RUN_DIR}/reactorPlaces.ts`, `${RUN_DIR}/cardReactionStage.ts`]) {
      expect(places, `${known} is read as a place`).to.include(known);
    }
    const found = places.flatMap((f) => signalVerdict(read(f), f));
    expect(found, 'ask `signal.aborted` after every await of a place, and hand the signal on to every emergence it forwards to').to.deep.equal([]);
  });

  it('⑨ bites — a lift after an await with no ask, a forward that drops the signal, a waiting emergence with none', () => {
    const lifts = [
      'const place = {',
      '  emergeTarget: async (card: CardName, signal: AbortSignal) => {',
      '    emerged.value = [card];',
      '    await nextTick();',
      '    lift(card);',
      '  },',
      '};',
    ].join('\n');
    expect(signalVerdict(lifts, 'stage.ts').map((v) => v.split(' — ')[0])).to.deep.equal(['⑨ stage.ts:5']);
    const asked = lifts.replace('    lift(card);', '    if (signal.aborted) {\n      return;\n    }\n    lift(card);');
    expect(signalVerdict(asked, 'stage.ts')).to.deep.equal([]);
    const dropped = 'const e = {emergeTarget: (card: CardName, signal: AbortSignal) => hooks.emergeTarget(card)};';
    expect(signalVerdict(dropped, 'hero.ts').map((v) => v.split(' — ')[1].slice(0, 40))).to.deep.equal(['`hooks.emergeTarget(card)` does not hand']);
    const none = 'async function emergeTargets(cards: Array<CardName>): Promise<void> { await nextTick(); lift(cards); }';
    expect(signalVerdict(none, 'stage.ts').map((v) => v.split(' — ')[1].slice(0, 30))).to.deep.equal(['`emergeTargets` waits or forwa']);
    // …in a component's script too (the template is not read).
    expect(signalVerdict(`<template><div/></template>\n<script setup lang="ts">\n${none}\n</script>\n`, 'Stage.vue').map((v) => v.split(' — ')[0])).to.deep.equal(['⑨ Stage.vue:3']);
    const inLoop = 'async function rise(face: HTMLElement, signal?: AbortSignal): Promise<void> { for (;;) { await frame(); } }';
    expect(signalVerdict(inLoop, 'stage.ts').length, 'a loop comes round to its acts').eq(1);
  });

  it('⑩ every settle of a place hands the reactor\'s declaration over to it, and the faceless branch settles before its stage rise — in every file of the folder', () => {
    const read10 = runFiles.map((f) => ({f, v: settleVerdict(read(f), f)}));
    const ofDirector = read10.find((r) => r.f === DIRECTOR)?.v;
    expect(ofDirector?.settles, 'the director\'s settles are read (the recede, the faceless branch, the cut)').to.be.at.least(3);
    expect(ofDirector?.faceless, 'the faceless branch is found').eq(1);
    expect(read10.flatMap((r) => r.v.violations), 'hand every settle its declaration (`noteReactorSettling`) and settle the faceless place first').to.deep.equal([]);
  });

  it('⑩ bites — the cut\'s settle and the recede\'s settle as they stood (CI\'s game 599, road 1), and the faceless branch with no settle (road 2), are refused', () => {
    const says = (src: string): Array<string> => settleVerdict(src, DIRECTOR).violations.map((v) => v.split(' — ')[0]);
    const cut = [
      'export function cutCardReactions(reason = \'cut\'): void {',
      '  for (const r of liveRisen.values()) {',
      '    void r.emergence.settleTarget(r.group.card);',
      '  }',
      '  clearDeclaredReactors();',
      '}',
    ].join('\n');
    expect(says(cut)).to.deep.equal(['⑩ cardReactionDirector.ts:3']);
    expect(says(cut.replace('void r.emergence.settleTarget(r.group.card);', 'void noteReactorSettling(r.key, r.emergence.settleTarget(r.group.card));'))).to.deep.equal([]);
    const recede = 'function* recede(run: ReactionRun, risen: Risen): RunBody<void> {\n  yield* run.step(risen.emergence.settleTarget(risen.group.card));\n  noteReactorSettled(risen.key);\n}';
    expect(says(recede)).to.deep.equal(['⑩ cardReactionDirector.ts:2']);
    // Handed over, but as the FIRST argument — the key is not the settle: refused.
    expect(says('void noteReactorSettling(r.emergence.settleTarget(r.group.card), r.key);')).to.deep.equal(['⑩ cardReactionDirector.ts:1']);
    const faceless = [
      'function* rise(run: ReactionRun, group: Group, place: ReactorEmergence): RunBody<Risen> {',
      '  yield* run.step(place.emergeTarget(group.card, run.signal));',
      '  risen.face = place.emergedFaceEl(group.card);',
      '  if (risen.face === undefined) {',
      '    liveRisen.delete(key);',
      '    noteReactorSettled(key);',
      '    return yield* rise(run, group, undefined);',
      '  }',
      '  return risen;',
      '}',
    ].join('\n');
    expect(says(faceless)).to.deep.equal(['⑩ cardReactionDirector.ts:4']);
    const settledFirst = faceless.replace('    noteReactorSettled(key);', '    yield* run.step(noteReactorSettling(key, place.settleTarget(group.card)));');
    expect(says(settledFirst)).to.deep.equal([]);
    // A settle AFTER the stage rise is no settle before it.
    const settledAfter = faceless.replace('    noteReactorSettled(key);\n    return yield* rise(run, group, undefined);',
      '    const risenAgain = yield* rise(run, group, undefined);\n    yield* run.step(noteReactorSettling(key, place.settleTarget(group.card)));\n    return risenAgain;');
    expect(says(settledAfter)).to.deep.equal(['⑩ cardReactionDirector.ts:4']);
  });

  it('⑩ bites — the settle written past the rule (an alias, a destructuring, an element access, `.call`, `settleInPlace` by hand, a key that is no reactor\'s) and the faceless settle that is not the run\'s step on its own place\'s settle', () => {
    const says = (src: string, file = DIRECTOR): Array<string> => settleVerdict(src, file).violations.map((v) => v.split(' — ')[0]);
    const cut = (body: string): string => [
      'export function cutCardReactions(reason = \'cut\'): void {',
      '  for (const r of liveRisen.values()) {',
      `    ${body}`,
      '  }',
      '  clearDeclaredReactors();',
      '}',
    ].join('\n');
    expect(says(cut('const settle = r.emergence.settleTarget; void settle(r.group.card);')), 'an alias').to.deep.equal(['⑩ cardReactionDirector.ts:3']);
    expect(says(cut('const {settleTarget} = r.emergence; void settleTarget(r.group.card);')), 'a destructuring').to.deep.equal(['⑩ cardReactionDirector.ts:3']);
    expect(says(cut('void r.emergence[\'settleTarget\'](r.group.card);')), 'an element access').to.deep.equal(['⑩ cardReactionDirector.ts:3']);
    expect(says(cut('void r.emergence.settleTarget.call(r.emergence, r.group.card);')), '`.call`').to.deep.equal(['⑩ cardReactionDirector.ts:3']);
    expect(says(cut('void settleInPlace(r.face);')), 'a place\'s settle by hand in the director').to.deep.equal(['⑩ cardReactionDirector.ts:3']);
    expect(says('const settle = settleInPlace;', `${RUN_DIR}/cardReactionStage.ts`), 'a settle by hand anywhere in the folder').to.deep.equal(['⑩ cardReactionStage.ts:1']);
    expect(says(cut('void noteReactorSettling(\'nobody\', r.emergence.settleTarget(r.group.card));')), 'a key that is no reactor\'s').to.deep.equal(['⑩ cardReactionDirector.ts:3']);
    // The places' own forms are no settle the chain asks for: the type's member, a place's implementation, the stranded
    // lifts' settle, the places' module.
    expect(says('type ReactorEmergence = {settleTarget: (card: CardName) => Promise<void>};\nconst p = {settleTarget: () => settleInPlace(el)};',
      `${RUN_DIR}/reactorPlaces.ts`)).to.deep.equal([]);
    expect(says('function settleStrandedLifts(card: CardName): Promise<Array<void>> {\n  return Promise.all(stranded.map((el) => settleInPlace(el)));\n}')).to.deep.equal([]);
    const faceless = (settle: string): string => [
      'function* rise(run: ReactionRun, group: Group, place: ReactorEmergence): RunBody<Risen> {',
      '  yield* run.step(place.emergeTarget(group.card, run.signal));',
      '  risen.face = place.emergedFaceEl(group.card);',
      '  if (risen.face === undefined) {',
      '    liveRisen.delete(key);',
      `    ${settle}`,
      '    return yield* rise(run, group, undefined);',
      '  }',
      '  return risen;',
      '}',
    ].join('\n');
    expect(says(faceless('yield* run.step(noteReactorSettling(key, place.settleTarget(group.card)));')), 'the cured branch').to.deep.equal([]);
    expect(says(faceless('void noteReactorSettling(key, place.settleTarget(group.card));')), 'a settle the stage rise does not wait for').to.deep.equal(['⑩ cardReactionDirector.ts:4']);
    expect(says(faceless('yield* run.step(noteReactorSettling(key, Promise.resolve()));')), 'a hand-over of no settle').to.deep.equal(['⑩ cardReactionDirector.ts:4']);
    expect(says(faceless('yield* run.step(noteReactorSettling(key, otherPlace.settleTarget(group.card)));')), 'the settle of another place').to.deep.equal(['⑩ cardReactionDirector.ts:4']);
    expect(says(faceless('if (place !== undefined) {\n      yield* run.step(noteReactorSettling(key, place.settleTarget(group.card)));\n    }')), 'a settle only sometimes')
      .to.deep.equal(['⑩ cardReactionDirector.ts:4']);
  });

  it('the construction itself: the driver asks the run in the very call that resumes the body; a cut body leaves after the cut\'s own half; `later` is owned by the scope; a cut is caught only by `play`', () => {
    const run = read(RUN);
    const sf = ts.createSourceFile(RUN, run, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    let resume: ts.ArrowFunction | undefined;
    const resumes: Array<string> = [];
    const walk = (node: ts.Node): void => {
      if (ts.isVariableDeclaration(node) && node.name.getText(sf) === 'resume' && node.initializer !== undefined && ts.isArrowFunction(node.initializer)) {
        resume = node.initializer;
      }
      if (ts.isCallExpression(node) && /^body\.(next|throw)$/.test(node.expression.getText(sf))) {
        let inside = false;
        for (let at: ts.Node | undefined = node; at !== undefined; at = at.parent) {
          inside ||= at === resume;
        }
        resumes.push(`${node.expression.getText(sf)}:${inside}`);
      }
      ts.forEachChild(node, walk);
    };
    walk(sf);
    expect(resume, 'the driver\'s one resumption').is.not.undefined;
    const first = resume !== undefined && ts.isBlock(resume.body) ? resume.body.statements[0] : undefined;
    expect(first?.getText(sf), 'its first act asks the run').to.match(/^if \(!stands\(\)\) \{\s+leave\(\);\s+return;\s+\}$/);
    expect(resumes.sort(), 'a body is resumed nowhere else').to.deep.equal(['body.next:true', 'body.throw:true']);
    expect(run, 'the run\'s end wakes a waiting body to leave in a turn after the cut').to.match(/owner\.onEnd\(\(\) => \{\s+if \(!woken\) \{\s+woken = true;\s+void Promise\.resolve\(\)\.then\(leave\);/);
    expect(run, 'run.later rides the motion clock with the run\'s scope as its owner').to.match(/motionBeat\(ms, what, due, owner\);/);
    expect([...run.matchAll(/\byield\b(?!\*)/g)].length, 'only `step` hands the driver a raw value').eq(1);
    expect([...run.matchAll(/\bcatch \(/g)].length, 'three catches: the driver\'s two (a body\'s own throw), and `play`\'s').eq(3);
    expect(run).to.match(/if \(!\(error instanceof ReactionRunCut\)\) \{\s+throw error;/);
  });
});
