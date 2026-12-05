import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

/*
 * THE FLAG LATCH — the detector (FREEZE ZERO, stage 3 «the waits»; the law and the ratchet are `flagLatchGuard.spec.ts`).
 *
 * A FLAG is a target written `true` and `false`: a property (`state.draining`, `this.busy`, `a.b.c`, `latch.value`) or
 * a `let` of the script's own top level (`busy` — never a local of a function, never a name a function re-declares).
 * The detector reads every FUNCTION as its own UNIT — a declaration, a method, an arrow, a function expression, an
 * accessor — and a unit's FLOW is its own statements: a function written inside it is a unit of its own, and neither
 * its awaits nor its writes are the outer unit's flow.
 *
 * A unit LOWERS a flag where its own flow writes it `false`, or calls (by name, one step) a function of the file whose
 * own flow does (`endBusy()`). In one unit, a RAISE (`<flag> = true`) is read against what follows it in source order:
 *  · `unguarded` — the unit lowers the flag itself after the raise, and between the raise and its last lowering an
 *    `await` / `yield` / `for await` of its own flow stands outside every `try` whose `finally` lowers that same flag.
 *    A throw, an abort or an early return there leaves the flag up for ever. An await on the KERNEL (`.wait(` /
 *    `.run(` / `.sleep(` — by name, as the wait census reads them — and `span` / `whenPainted` / `motionSpan` imported
 *    from `session/sessionWaits`) never rejects and is bounded: it is no throw site, and the cut it can bring is read as
 *    an EARLY EXIT — a `return` / `throw` of the unit's own flow in that same stretch must stand under a lowering of its
 *    own block (or under the lowering `finally`);
 *  · `split` — the unit never lowers the flag after the raise, the flag IS lowered elsewhere in the file, and the
 *    unit hands the rest of its life to a CONTINUATION: an await of its own after the raise, a function written inside
 *    it that lowers the flag (a callback, a timer's, a listener's, a watcher's — an array's iteration is none), or a
 *    function of the file that lowers it, passed by name after the raise (`schedule(finish, ms)`). Its lowering stands
 *    only at the chain's ends: a chain cut (its timers cleared, its listener never called, its callback threw) is a
 *    flag up for ever — `boardBeatPark.drainBoardBeatsIfDue`, CI #187 / #189.
 *
 * A raise is NOT a latch when the flag's lowering is GUARANTEED by the kernel: a lowering inside a function handed to
 * `.defer(…)` / `.onEnd(…)` / `.guarantee(…)` — written there, or passed there by name — a kernel wait's `onSettle`, or
 * the `.then` / `.finally` of a kernel await (in the raising unit for `unguarded`, anywhere in the file for `split`).
 * A run's own `flag` option (`createFlowRun(label, {flag})` / `deriveFlowRun(…, {flag})`) is the flag's life: its writes
 * are no raise, and the run's end lowers it — a `split` handed to that end is none; a hand-written raise of the same
 * flag that awaits and lowers it outside a `finally` is still `unguarded` (the run's law: «written nowhere else»).
 *
 * A finding's KEY is `<path>#<unit>#<flag>#<form>`: the unit's name (`Class.method`, `holder.method`, the variable an
 * arrow is held by; an anonymous unit is `<nearest named unit>><the call it is handed to>` — `watch`, `then`, `anon` for
 * none — with `@<n>` from the second one handed to the same call, in source order), the flag's text as written (white
 * space, `?.` and `!` out). No line number and no place among unrelated functions: an edit above it
 * does not move it. Several raises of one flag in one unit, of one form, are ONE finding.
 */
const ROOT = path.resolve(__dirname, '..', '..');

/** What the detector reads. */
export const FLAG_LATCH_ROOTS: ReadonlyArray<string> = ['src/client'];

export type LatchForm = 'unguarded' | 'split';

export type LatchFinding = {
  /** `<path>#<unit>#<flag>#<form>` — what the baseline names. */
  key: string,
  rel: string,
  unit: string,
  flag: string,
  form: LatchForm,
  /** 1-based line of the first raise (a `.vue` keeps its own lines) — for the message only, never in the key. */
  line: number,
  /** How many raises of this flag in this unit read this way. */
  raises: number,
};

const MODULE = '<module>';
/** The kernel's guaranteed ends: a function handed to one of these runs when its owner ends, by whatever path. */
const GUARANTEED_ENDS: ReadonlySet<string> = new Set(['defer', 'onEnd', 'guarantee']);
/** A run whose `flag` option IS the flag's whole life. */
const FLAG_RUNS: ReadonlySet<string> = new Set(['createFlowRun', 'deriveFlowRun']);
/** The kernel's awaits, by method name: bounded, and they never reject (`FlowScope.wait` / `.run` / `.sleep`). */
const KERNEL_AWAIT_METHODS: ReadonlySet<string> = new Set(['wait', 'run', 'sleep']);
/** …and the session's kernel-backed beats, by their import. */
const KERNEL_AWAIT_HELPERS = {from: /(?:^|\/)session\/sessionWaits$|^\.\/sessionWaits$/, names: new Set(['span', 'whenPainted', 'motionSpan'])};
/** A call that runs the function it is handed at once, in the same task: an array's iteration. */
const SYNC_CALLBACK: ReadonlySet<string> = new Set([
  'forEach', 'map', 'filter', 'some', 'every', 'find', 'findIndex', 'findLast', 'findLastIndex', 'flatMap', 'reduce', 'reduceRight', 'sort',
]);

type Fn = ts.FunctionDeclaration | ts.FunctionExpression | ts.ArrowFunction | ts.MethodDeclaration | ts.ConstructorDeclaration |
  ts.GetAccessorDeclaration | ts.SetAccessorDeclaration;

function isFn(node: ts.Node): node is Fn {
  return ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node) || ts.isMethodDeclaration(node) ||
    ts.isConstructorDeclaration(node) || ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node);
}

/** The expression under parentheses, `as`, `satisfies`, `!`. */
function bare(node: ts.Expression): ts.Expression {
  let at = node;
  while (ts.isParenthesizedExpression(at) || ts.isAsExpression(at) || ts.isSatisfiesExpression(at) || ts.isNonNullExpression(at) || ts.isTypeAssertionExpression(at)) {
    at = at.expression;
  }
  return at;
}

/** The node an expression stands for in its parent (through parentheses and the like). */
function holderOf(node: ts.Node): ts.Node | undefined {
  let at = node.parent;
  while (at !== undefined && (ts.isParenthesizedExpression(at) || ts.isAsExpression(at) || ts.isSatisfiesExpression(at) || ts.isNonNullExpression(at))) {
    at = at.parent;
  }
  return at;
}

/** A reference as one plain string: `busy`, `state.draining`, `this.busy` (`?.` and `!` and white space out). */
function refText(node: ts.Node, source: ts.SourceFile): string {
  return node.getText(source).replace(/\s+/g, '').replace(/\?\./g, '.').replace(/!/g, '');
}

function propName(name: ts.PropertyName | ts.BindingName, source: ts.SourceFile): string {
  return ts.isIdentifier(name) || ts.isPrivateIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name) ? name.text : name.getText(source);
}

/** The name a class or an object literal is held by (`''` when none). */
function containerName(container: ts.Node, source: ts.SourceFile): string {
  if ((ts.isClassDeclaration(container) || ts.isClassExpression(container)) && container.name !== undefined) {
    return container.name.text;
  }
  const holder = holderOf(container);
  if (holder !== undefined && ts.isVariableDeclaration(holder)) {
    return propName(holder.name, source);
  }
  if (holder !== undefined && ts.isPropertyAssignment(holder)) {
    return propName(holder.name, source);
  }
  return '';
}

function qualified(container: ts.Node, member: string, source: ts.SourceFile): string {
  const outer = containerName(container, source);
  return outer === '' ? member : `${outer}.${member}`;
}

/** A function's name — its own, or the place it is held in; `''` for a callback. */
function fnName(fn: Fn, source: ts.SourceFile): string {
  if (ts.isConstructorDeclaration(fn)) {
    return qualified(fn.parent, 'constructor', source);
  }
  if (ts.isMethodDeclaration(fn) || ts.isGetAccessorDeclaration(fn) || ts.isSetAccessorDeclaration(fn)) {
    return qualified(fn.parent, propName(fn.name, source), source);
  }
  if (ts.isFunctionDeclaration(fn)) {
    return fn.name?.text ?? 'default';
  }
  if (ts.isFunctionExpression(fn) && fn.name !== undefined) {
    return fn.name.text;
  }
  const holder = holderOf(fn);
  if (holder === undefined) {
    return '';
  }
  if (ts.isVariableDeclaration(holder)) {
    return propName(holder.name, source);
  }
  if (ts.isPropertyAssignment(holder) || ts.isPropertyDeclaration(holder)) {
    return qualified(holder.parent, propName(holder.name, source), source);
  }
  if (ts.isBinaryExpression(holder) && holder.operatorToken.kind === ts.SyntaxKind.EqualsToken && bare(holder.right) === fn) {
    return refText(holder.left, source);
  }
  return '';
}

/**
 * What an anonymous function is HANDED TO — the callee of the call it is an argument of (`watch`, `then`, `after`; a
 * member call by its member name), `anon` when it is no argument (an IIFE, a value in an array). Through the
 * parentheses and the `as` / `!` around it, never across another function.
 */
function handedTo(fn: Fn): string {
  let at: ts.Node = fn;
  while (ts.isParenthesizedExpression(at.parent) || ts.isAsExpression(at.parent) || ts.isNonNullExpression(at.parent)) {
    at = at.parent;
  }
  const call = at.parent;
  if (call !== undefined && ts.isCallExpression(call) && call.arguments.some((arg) => arg === at)) {
    const callee = call.expression;
    if (ts.isIdentifier(callee)) {
      return callee.text;
    }
    if (ts.isPropertyAccessExpression(callee)) {
      return callee.name.text;
    }
  }
  return 'anon';
}

/** How a named function is called: its name, its member name, `this.<member>`. */
function refsOf(name: string): Array<string> {
  const short = name.split('.').pop() ?? name;
  return [...new Set([name, short, `this.${short}`])];
}

/** The callee's last name: `defer` of `scope.defer(…)`, `onEnd` of `onEnd(…)`. */
function calleeName(call: ts.CallExpression): string {
  const callee = bare(call.expression);
  if (ts.isIdentifier(callee)) {
    return callee.text;
  }
  if (ts.isPropertyAccessExpression(callee)) {
    return callee.name.text;
  }
  return '';
}

/** The call a function is handed to as an argument, or undefined. */
function callTaking(fn: Fn): ts.CallExpression | undefined {
  const holder = holderOf(fn);
  return holder !== undefined && ts.isCallExpression(holder) && holder.arguments.some((arg) => bare(arg) === fn) ? holder : undefined;
}

/** Is `fn` the `flag` option of a run (`createFlowRun(label, {flag: (up) => …})`, or `flag(up) {…}`)? */
function isRunFlag(fn: Fn): boolean {
  const member = ts.isMethodDeclaration(fn) ? fn : holderOf(fn);
  if (member === undefined || !(ts.isPropertyAssignment(member) || ts.isMethodDeclaration(member)) || !ts.isIdentifier(member.name) || member.name.text !== 'flag') {
    return false;
  }
  const literal = member.parent;
  if (!ts.isObjectLiteralExpression(literal)) {
    return false;
  }
  const call = holderOf(literal);
  return call !== undefined && ts.isCallExpression(call) && FLAG_RUNS.has(calleeName(call));
}

/** Visit a unit's OWN flow: every node of its body, never inside a function written in it (`nested` hears those). */
function ownFlow(root: ts.Node, visit: (node: ts.Node) => void, nested?: (fn: Fn) => void): void {
  const walk = (node: ts.Node): void => {
    if (node !== root && isFn(node)) {
      nested?.(node);
      return;
    }
    visit(node);
    ts.forEachChild(node, walk);
  };
  walk(root);
}

/** The names a binding declares (`a`, `{a, b: [c]}`). */
function bindingNames(name: ts.BindingName, out: Set<string>): void {
  if (ts.isIdentifier(name)) {
    out.add(name.text);
    return;
  }
  for (const element of name.elements) {
    if (!ts.isOmittedExpression(element)) {
      bindingNames(element.name, out);
    }
  }
}

/** The local names of the session's kernel-backed beats (`span`, `whenPainted`, `motionSpan` — through `as`). */
function kernelHelpersOf(source: ts.SourceFile): Set<string> {
  const out = new Set<string>();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier) || !KERNEL_AWAIT_HELPERS.from.test(statement.moduleSpecifier.text)) {
      continue;
    }
    const bindings = statement.importClause?.namedBindings;
    if (bindings !== undefined && ts.isNamedImports(bindings)) {
      for (const element of bindings.elements) {
        if (KERNEL_AWAIT_HELPERS.names.has((element.propertyName ?? element.name).text)) {
          out.add(element.name.text);
        }
      }
    }
  }
  return out;
}

/** A file's script, at the file's own positions: a `.vue` keeps its `<script>` blocks, everything else becomes blank. */
export function scriptText(file: string, raw: string): string {
  const text = raw.replace(/\r\n/g, '\n');
  if (!file.endsWith('.vue')) {
    return text;
  }
  const blank = (part: string): string => part.replace(/[^\n]/g, ' ');
  let out = '';
  let at = 0;
  for (const block of text.matchAll(/(<script\b[^>]*>)([\s\S]*?)<\/script>/g)) {
    const from = block.index + block[1].length;
    out += blank(text.slice(at, from)) + block[2];
    at = from + block[2].length;
  }
  return out + blank(text.slice(at));
}

/** A write of `true` / `false` to a flag, in the own flow of `unit`. */
type Write = {node: ts.BinaryExpression, flag: string, unit: Fn, up: boolean};
/** What one unit's own flow holds: its waits, its exits, its calls, the functions written in it. */
type Flow = {waits: Array<ts.Node>, exits: Array<ts.Node>, calls: Array<ts.CallExpression>, inner: Array<Fn>};

/** Every flag latch of one script (`rel` names it in the keys), and how many units it read. */
export function flagLatchesOf(rel: string, raw: string): {units: number, findings: Array<LatchFinding>} {
  const source = ts.createSourceFile(rel, scriptText(rel, raw), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const start = (node: ts.Node): number => node.getStart(source);
  /** Is `node` inside `outer` (its subtree)? */
  const within = (node: ts.Node, outer: ts.Node): boolean => start(node) >= start(outer) && node.end <= outer.end;
  const kernelHelpers = kernelHelpersOf(source);
  /** Is the expression a call of the kernel's awaits — `X.wait(…)` / `X.run(…)` / `X.sleep(…)`, `span(…)` / …? */
  const kernelCall = (expression: ts.Expression): boolean => {
    const operand = bare(expression);
    if (!ts.isCallExpression(operand)) {
      return false;
    }
    const callee = bare(operand.expression);
    return (ts.isPropertyAccessExpression(callee) && KERNEL_AWAIT_METHODS.has(callee.name.text)) || (ts.isIdentifier(callee) && kernelHelpers.has(callee.text));
  };

  // The script's own `let`s — a flag by name.
  const moduleLets = new Set<string>();
  for (const statement of source.statements) {
    if (ts.isVariableStatement(statement) && (statement.declarationList.flags & ts.NodeFlags.Let) !== 0) {
      for (const decl of statement.declarationList.declarations) {
        bindingNames(decl.name, moduleLets);
      }
    }
  }

  // Every unit, in source order, with its name.
  const units: Array<Fn> = [];
  const collect = (node: ts.Node): void => {
    if (isFn(node) && node.body !== undefined) {
      units.push(node);
    }
    ts.forEachChild(node, collect);
  };
  collect(source);
  const names = new Map<Fn, string>();
  const anonymous = new Map<string, number>();
  const byName = new Map<string, Array<Fn>>();
  for (const unit of units) {
    const own = fnName(unit, source);
    if (own !== '') {
      names.set(unit, own);
      for (const ref of refsOf(own)) {
        byName.set(ref, [...(byName.get(ref) ?? []), unit]);
      }
      continue;
    }
    let owner = MODULE;
    for (let at = unit.parent; at !== undefined && !ts.isSourceFile(at); at = at.parent) {
      if (isFn(at) && fnName(at, source) !== '') {
        owner = names.get(at) ?? MODULE;
        break;
      }
    }
    // NAMED BY WHAT IT IS HANDED TO — the call it is an argument of (`watch`, `then`, `after`, …), numbered among the
    // anonymous units of the same owner handed to the same call: an arrow added elsewhere in the file renames nothing
    // (the first form — a place among ALL the owner's anonymous units — renamed every row below an unrelated edit).
    const label = handedTo(unit);
    const slot = `${owner}>${label}`;
    const n = (anonymous.get(slot) ?? 0) + 1;
    anonymous.set(slot, n);
    names.set(unit, n === 1 ? slot : `${slot}@${n}`);
  }

  // The names a function declares of its own (its parameters, its `let` / `const` / `var`, its functions, its classes).
  const declared = new Map<Fn, Set<string>>();
  const declaresOf = (fn: Fn): Set<string> => {
    const known = declared.get(fn);
    if (known !== undefined) {
      return known;
    }
    const into = new Set<string>();
    for (const parameter of fn.parameters) {
      bindingNames(parameter.name, into);
    }
    if (fn.body !== undefined) {
      ownFlow(fn.body, (node) => {
        if (ts.isVariableDeclaration(node)) {
          bindingNames(node.name, into);
        } else if (ts.isClassDeclaration(node) && node.name !== undefined) {
          into.add(node.name.text);
        }
      }, (inner) => {
        if (ts.isFunctionDeclaration(inner) && inner.name !== undefined) {
          into.add(inner.name.text);
        }
      });
    }
    declared.set(fn, into);
    return into;
  };
  /** The flag an assignment's left side names, or undefined (a local, an element, a call's result). */
  const flagOf = (left: ts.Expression): string | undefined => {
    const target = bare(left);
    if (ts.isPropertyAccessExpression(target)) {
      let root: ts.Expression = target;
      while (ts.isPropertyAccessExpression(root)) {
        root = bare(root.expression);
      }
      return ts.isIdentifier(root) || root.kind === ts.SyntaxKind.ThisKeyword ? refText(target, source) : undefined;
    }
    if (ts.isIdentifier(target) && moduleLets.has(target.text)) {
      for (let at = target.parent; at !== undefined && !ts.isSourceFile(at); at = at.parent) {
        if (isFn(at) && declaresOf(at).has(target.text)) {
          return undefined;
        }
      }
      return target.text;
    }
    return undefined;
  };

  // Every write of `true` / `false` to a flag, and each unit's own flow.
  const writes: Array<Write> = [];
  const runFlags = new Set<string>();
  const flows = new Map<Fn, Flow>();
  for (const unit of units) {
    const body = unit.body;
    if (body === undefined) {
      continue;
    }
    const inRunFlag = isRunFlag(unit);
    const flow: Flow = {waits: [], exits: [], calls: [], inner: []};
    flows.set(unit, flow);
    ownFlow(body, (node) => {
      if (ts.isAwaitExpression(node) || ts.isYieldExpression(node) || (ts.isForOfStatement(node) && node.awaitModifier !== undefined)) {
        flow.waits.push(node);
      } else if (ts.isReturnStatement(node) || ts.isThrowStatement(node)) {
        flow.exits.push(node);
      } else if (ts.isCallExpression(node)) {
        flow.calls.push(node);
      }
      if (!ts.isBinaryExpression(node) || node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
        return;
      }
      const flag = flagOf(node.left);
      if (flag === undefined) {
        return;
      }
      if (inRunFlag) {
        runFlags.add(flag);
        return;
      }
      const value = bare(node.right).kind;
      if (value === ts.SyntaxKind.TrueKeyword || value === ts.SyntaxKind.FalseKeyword) {
        writes.push({node, flag, unit, up: value === ts.SyntaxKind.TrueKeyword});
      }
    }, (fn) => flow.inner.push(fn));
  }
  const lowerings = writes.filter((w) => !w.up);

  /** The functions between a node and `outer` (exclusive) — the chain of callbacks it stands in. */
  const chainBelow = (node: ts.Node, outer: ts.Node): Array<Fn> => {
    const chain: Array<Fn> = [];
    for (let at = node.parent; at !== undefined && at !== outer && !ts.isSourceFile(at); at = at.parent) {
      if (isFn(at)) {
        chain.push(at);
      }
    }
    return chain;
  };
  /** The functions of the file a call names, by its callee (`endBusy()`, `this.endBusy()`, `holder.endBusy()`). */
  const calledFns = (call: ts.CallExpression): Array<Fn> => {
    const callee = bare(call.expression);
    if (ts.isIdentifier(callee) || (ts.isPropertyAccessExpression(callee) && (callee.expression.kind === ts.SyntaxKind.ThisKeyword || ts.isIdentifier(callee.expression)))) {
      return byName.get(refText(callee, source)) ?? [];
    }
    return [];
  };
  /** Does `fn`'s own flow write the flag `false`? */
  const lowersOwn = (fn: Fn, flag: string): boolean => lowerings.some((w) => w.unit === fn && w.flag === flag);
  /** The places `unit`'s own flow lowers the flag: its writes, and its calls of a function of the file that does. */
  const ownLowerings = (unit: Fn, flag: string): Array<ts.Node> => [
    ...lowerings.filter((w) => w.unit === unit && w.flag === flag).map((w) => w.node),
    ...(flows.get(unit)?.calls ?? []).filter((call) => calledFns(call).some((fn) => fn !== unit && lowersOwn(fn, flag))),
  ];
  // The functions handed BY NAME to a guaranteed end (`scope.defer(endBusy)`).
  const deferredByName = new Set<string>();
  const collectDeferred = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && GUARANTEED_ENDS.has(calleeName(node))) {
      for (const arg of node.arguments) {
        const ref = bare(arg);
        if (ts.isIdentifier(ref) || ts.isPropertyAccessExpression(ref)) {
          deferredByName.add(refText(ref, source));
        }
      }
    }
    ts.forEachChild(node, collectDeferred);
  };
  collectDeferred(source);
  /**
   * Does the kernel call `fn` by whatever path its owner takes: handed to `.defer` / `.onEnd` / `.guarantee` (written
   * there or by name), a kernel wait's `onSettle`, or the `.then` / `.finally` of a kernel await (bounded, never rejecting)?
   */
  const guaranteedFn = (fn: Fn): boolean => {
    const call = callTaking(fn);
    if (call !== undefined && GUARANTEED_ENDS.has(calleeName(call))) {
      return true;
    }
    if (call !== undefined && (calleeName(call) === 'then' || calleeName(call) === 'finally')) {
      const receiver = bare(call.expression);
      if (ts.isPropertyAccessExpression(receiver) && kernelCall(receiver.expression)) {
        return true;
      }
    }
    const member = ts.isMethodDeclaration(fn) ? fn : holderOf(fn);
    if (member !== undefined && (ts.isPropertyAssignment(member) || ts.isMethodDeclaration(member)) && ts.isIdentifier(member.name) && member.name.text === 'onSettle') {
      const options = holderOf(member.parent);
      if (options !== undefined && ts.isCallExpression(options) && calleeName(options) === 'wait') {
        return true;
      }
    }
    const name = fnName(fn, source);
    return name !== '' && refsOf(name).some((ref) => deferredByName.has(ref));
  };
  /** Is the lowering guaranteed by the kernel — the first function around it that is not an array's iteration is one the kernel calls? */
  const guaranteed = (w: Write): boolean => {
    for (const link of chainBelow(w.node, source)) {
      const call = callTaking(link);
      if (call !== undefined && SYNC_CALLBACK.has(calleeName(call))) {
        continue;
      }
      return guaranteedFn(link);
    }
    return false;
  };
  /** Does `fn` (its whole subtree) lower `flag` LATER — through at least one link that is not an array's iteration? */
  const lowersLater = (fn: Fn, flag: string): boolean => lowerings.some((w) => w.flag === flag && within(w.node, fn) &&
    chainBelow(w.node, fn.parent).some((link) => {
      const call = callTaking(link);
      return call === undefined || !SYNC_CALLBACK.has(calleeName(call));
    }));
  /** Does the unit hand the flag's lowering to the kernel — a guaranteed lowering written in it, or passed by name from it? */
  const guardedIn = (unit: Fn, flow: Flow, flag: string): boolean =>
    lowerings.some((w) => w.flag === flag && within(w.node, unit) && guaranteed(w)) ||
    flow.calls.some((call) => GUARANTEED_ENDS.has(calleeName(call)) && call.arguments.some((arg) => {
      const ref = bare(arg);
      return (ts.isIdentifier(ref) || ts.isPropertyAccessExpression(ref)) && (byName.get(refText(ref, source)) ?? []).some((fn) => lowersOwn(fn, flag));
    }));
  /** Is the await on the kernel — bounded, never rejecting? */
  const kernelAwait = (wait: ts.Node): boolean => ts.isAwaitExpression(wait) && kernelCall(wait.expression);
  /** Is `node` inside a `try` (its block or its catch) of this unit whose `finally` lowers the flag in the unit's own flow? */
  const coveredByFinally = (node: ts.Node, unit: Fn, flag: string): boolean => {
    let child: ts.Node = node;
    for (let at = node.parent; at !== undefined && at !== unit; child = at, at = at.parent) {
      if (ts.isTryStatement(at) && at.finallyBlock !== undefined && (child === at.tryBlock || child === at.catchClause)) {
        const fin = at.finallyBlock;
        if (ownLowerings(unit, flag).some((site) => within(site, fin))) {
          return true;
        }
      }
    }
    return false;
  };
  /** Is an exit preceded by a lowering of its own block (or an enclosing one) — `{ s.busy = false; return; }`? */
  const exitLowered = (exit: ts.Node, sites: Array<ts.Node>, after: number): boolean => sites.some((site) => {
    if (start(site) < after || start(site) >= start(exit)) {
      return false;
    }
    const statement = holderOf(site);
    const container = statement !== undefined && ts.isExpressionStatement(statement) ? statement.parent : undefined;
    return container !== undefined && (ts.isBlock(container) || ts.isCaseClause(container) || ts.isDefaultClause(container) || ts.isSourceFile(container)) &&
      within(exit, container);
  });
  /**
   * Where the raise's own road ends: a `return` / `throw` standing after it in its own block (`if (inFlight) { again =
   * true; return; }` — the awaits further down are another road's) — or the end of the file.
   */
  const horizonOf = (raise: ts.Node): number => {
    const statement = holderOf(raise);
    const container = statement !== undefined && ts.isExpressionStatement(statement) ? statement.parent : undefined;
    if (container === undefined || !(ts.isBlock(container) || ts.isCaseClause(container) || ts.isDefaultClause(container))) {
      return source.end;
    }
    const exit = container.statements.find((s) => start(s) > start(raise) && (ts.isReturnStatement(s) || ts.isThrowStatement(s)));
    return exit === undefined ? source.end : exit.end;
  };

  const found = new Map<string, LatchFinding>();
  const report = (unit: Fn, w: Write, form: LatchForm): void => {
    const name = names.get(unit) ?? MODULE;
    const key = `${rel}#${name}#${w.flag}#${form}`;
    const seen = found.get(key);
    if (seen !== undefined) {
      seen.raises++;
      return;
    }
    found.set(key, {key, rel, unit: name, flag: w.flag, form, line: source.getLineAndCharacterOfPosition(start(w.node)).line + 1, raises: 1});
  };
  for (const raise of writes) {
    if (!raise.up) {
      continue;
    }
    const unit = raise.unit;
    const flow = flows.get(unit);
    if (flow === undefined) {
      continue;
    }
    const from = raise.node.end;
    const to = horizonOf(raise.node);
    const ahead = (node: ts.Node): boolean => start(node) >= from && start(node) < to;
    const sites = ownLowerings(unit, raise.flag);
    const lowersAfter = sites.filter(ahead);
    const waitsAfter = flow.waits.filter(ahead);
    if (lowersAfter.length > 0) {
      // ── unguarded: the unit lowers it itself — is every await of the stretch under the lowering `finally`?
      const last = Math.max(...lowersAfter.map(start));
      const gap = waitsAfter.filter((wait) => start(wait) < last);
      if (gap.length === 0 || guardedIn(unit, flow, raise.flag)) {
        continue;
      }
      const open = gap.filter((wait) => !kernelAwait(wait) && !coveredByFinally(wait, unit, raise.flag));
      const exits = flow.exits.filter((exit) => start(exit) >= from && start(exit) < last &&
        !coveredByFinally(exit, unit, raise.flag) && !exitLowered(exit, sites, from));
      if (open.length > 0 || exits.length > 0) {
        report(unit, raise, 'unguarded');
      }
      continue;
    }
    // ── split: no lowering of its own after the raise — is the rest of the flag's life handed to a continuation?
    const elsewhere = lowerings.filter((w) => w.flag === raise.flag);
    if (runFlags.has(raise.flag) || elsewhere.length === 0 || elsewhere.some(guaranteed)) {
      continue;
    }
    const continued = waitsAfter.length > 0 ||
      flow.inner.some((fn) => start(fn) < to && lowersLater(fn, raise.flag)) ||
      flow.calls.some((call) => ahead(call) && call.arguments.some((arg) => {
        const ref = bare(arg);
        return (ts.isIdentifier(ref) || ts.isPropertyAccessExpression(ref)) &&
          (byName.get(refText(ref, source)) ?? []).some((fn) => fn !== unit && lowersLater(fn, raise.flag));
      }));
    if (continued) {
      report(unit, raise, 'split');
    }
  }
  return {units: units.length, findings: [...found.values()]};
}

function sourcesUnder(dir: string, out: Array<string> = []): Array<string> {
  if (!fs.existsSync(dir)) {
    return out;
  }
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      sourcesUnder(full, out);
    } else if (/\.(?:ts|vue)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(full);
    }
  }
  return out;
}

/** The scan of the client: how many scripts and units it read, and every flag latch in them. */
export function flagLatchScan(): {files: number, units: number, findings: Array<LatchFinding>} {
  const findings: Array<LatchFinding> = [];
  let files = 0;
  let units = 0;
  for (const root of FLAG_LATCH_ROOTS) {
    for (const file of sourcesUnder(path.join(ROOT, root)).sort()) {
      files++;
      const read = flagLatchesOf(path.relative(ROOT, file).split(path.sep).join('/'), fs.readFileSync(file, 'utf8'));
      units += read.units;
      findings.push(...read.findings);
    }
  }
  return {files, units, findings};
}
