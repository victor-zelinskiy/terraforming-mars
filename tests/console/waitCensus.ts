import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

/*
 * THE WAIT CENSUS — the detector (FREEZE ZERO, stage 3; the law and the ratchet are `waitCensus.spec.ts`).
 *
 * A WAIT SITE is found by its CONSTRUCT over the syntax tree, never by a name of the program:
 *  · `promise` — a promise made by hand: `new Promise(executor)`;
 *  · `loop-await` — a loop that awaits: an `await` in the body or the condition of a `while` / `do` / `for` /
 *    `for … of` / `for … in` (one site per loop — the innermost one around the await), and every `for await`;
 *  · `self-rearm` — a function that schedules ITSELF again: a call in its own body takes the function as an argument
 *    (`probeTick(look)`, `setTimeout(tick, 50)`, `scope.after(40, '…', () => look())`, `.then(step)`), or an async
 *    function that calls itself after an await. Recursion over a tree is none (`children.forEach(walk)` — an array's
 *    iteration takes it), and neither is a listener that takes itself off (`removeEventListener('…', onEnd)`);
 *  · `one-shot-watch` — a Vue watcher that is a WAIT and not a reaction: its callback stops the handle that same call
 *    returned (`const stop = watch(…)`, `stop = watch(…)`, `h.stop = watch(…)` — directly, or through a local function it
 *    calls), it is armed with `{once: true}`, or it is armed inside a promise's executor. The watcher is known by its
 *    IMPORT from Vue, whatever it is called there (`watch as w`, `* as Vue`, `const w = watch`).
 *
 * A site is IN THE KERNEL when a kernel wait or bound stands with it: it is an argument of one, its own body calls one,
 * or the function it stands in calls one (a callback's work is its function's; a NAMED function inside is its own).
 * The kernel's vocabulary is the flow kernel's — the scope's `.wait` / `.sleep` / `.guarantee` / `.note` / `.everyFrame` (by
 * name: no type checker reads the receiver), and the helpers by their IMPORT from their module: the kernel's wait
 * targets (`until`, `polled`, `settled`, `motion`, `frames`, `delay`, `beat`, `signalled`, `joined`, `ended`), the
 * ceiling waits (`beginCeilingWait`, `raceCeiling`, `untilCeiling`), the reactor's arrival (`awaitArrivingFace`), the
 * scene director's bounded reveal hold (`deferSceneReveal` — the bound the wait graph's law already accepts) and the
 * session's named idioms (`whenPainted`, `span`, `motionSpan`, `motionBeat`, `motionNet`, their `…Guarantee` forms,
 * `flightGuarantee` — each a wait or a release on an owned scope). A site of the kernel's own sources is the kernel
 * itself.
 * Three more idioms, each read NARROWLY — a looser reading would have hidden a wait that stood for ever in the field
 * (stage 3, wave D: the start's dock, the played stage's emerge):
 *  · a helper called in its OWN module is that helper (`motionSpan` calls `motionBeatGuarantee` in `sessionWaits.ts`), and
 *    a function of the script that only IS a kernel wait (`function gsapWait(ms) { return motionSpan(ms); }`) stands for
 *    it — one step, never a chain, and only where the site itself is its argument or calls it: a wrapper called
 *    somewhere else in the function around a promise says nothing of that promise;
 *  · a promise made by hand whose settler (the executor's own parameter, or what it is handed to: `settle = resolve`) is
 *    called in — or handed to — a scope's `.defer(…)` in its function is settled on every way that owner ends; a
 *    `.defer` that only kills its tween is not (a killed tween never completes), and neither is an `.after` (an owner
 *    that ends drops the callback, and the promise stands — that is `guarantee`'s work);
 *  · a function that re-arms itself ONLY through a scope's owned timer — `.after(ms, what, fn)`, `.afterFrame(what, fn)`,
 *    or one step through a function of the script that uses the callback it takes only inside one — is a row of the
 *    wait table that dies with its owner; one raw timer on any way it re-arms, and it is not.
 *
 * A site's KEY is `<path>#<owner>#<kind>#<n>`: the nearest NAMED function around it (`Class.method`, `holder.method`
 * for an object literal held by a name, `<module>` at the script's own level — a self-rearm's owner is the function
 * itself), and its place among the sites of that kind in that owner, in source order. No line number: an edit above it
 * does not move it.
 */
const ROOT = path.resolve(__dirname, '..', '..');

/** What the census reads. */
export const CENSUS_ROOTS: ReadonlyArray<string> = ['src/client/console', 'src/client/components/console', 'src/client/components/presentation'];
/** The kernel's own sources: what it waits with IS the primitive. */
const KERNEL_SOURCES = /^src\/client\/console\/kernel\//;

export type WaitKind = 'promise' | 'loop-await' | 'self-rearm' | 'one-shot-watch';
export const WAIT_KINDS: ReadonlyArray<WaitKind> = ['promise', 'loop-await', 'self-rearm', 'one-shot-watch'];

export type WaitSite = {
  /** `<path>#<owner>#<kind>#<n>` — what the baseline names. */
  key: string,
  rel: string,
  owner: string,
  kind: WaitKind,
  /** 1-based, in the file (a `.vue` keeps its own lines) — for the message only, never in the key. */
  line: number,
  /** The kernel wait or bound it stands with (`.wait`, `beginCeilingWait`, …), or undefined: OPEN unless exempted. */
  kernel: string | undefined,
};

const MODULE = '<module>';
const VUE = /^(?:vue|@vue\/(?:runtime-core|runtime-vapor|reactivity))$/;
const WATCHERS: ReadonlySet<string> = new Set(['watch', 'watchEffect', 'watchPostEffect', 'watchSyncEffect']);
/** A kernel wait or bound called on a scope, by its method name. */
const KERNEL_METHODS: ReadonlySet<string> = new Set(['wait', 'guarantee', 'note', 'everyFrame']);
/**
 * …and the ones read only NEAR the site (its argument, its own body — never the function around it): a scope's `.sleep`
 * is a kernel wait of its own, and says nothing of a promise beside it (four promises stood in the kernel by a sleep of
 * their function when it was read loosely).
 */
const KERNEL_METHODS_NEAR: ReadonlySet<string> = new Set(['sleep']);
/** The kernel's helpers, by the module they are imported from. */
const KERNEL_HELPERS: ReadonlyArray<{from: RegExp, names: ReadonlySet<string>}> = [
  {from: /(?:^|\/)kernel\/flowScope$|^\.\/flowScope$/, names: new Set(['until', 'polled', 'settled', 'motion', 'frames', 'delay', 'beat', 'signalled', 'joined', 'ended'])},
  {from: /(?:^|\/)waitGraph\/ceilingWait$|^\.\/ceilingWait$/, names: new Set(['beginCeilingWait', 'raceCeiling', 'untilCeiling'])},
  // (The one wait of a story owed on the board: a kernel wait on the beat's run, bounded on the debt's age.)
  {from: /(?:^|\/)boardStoryStage$/, names: new Set(['waitForBoardStage'])},
  {from: /(?:^|\/)cardReaction\/cardReactionDirector$|^\.\/cardReactionDirector$/, names: new Set(['awaitArrivingFace'])},
  {from: /(?:^|\/)loadingScreenState$/, names: new Set(['deferSceneReveal'])},
  // The session's named idioms: each waits or releases on an OWNED scope of the kernel (`owner.wait`, `.guarantee`,
  // `.note` — `session/sessionWaits.ts`), so a site that stands with one stands with the kernel.
  {from: /(?:^|\/)session\/sessionWaits$|^\.\/sessionWaits$/, names: new Set([
    'whenPainted', 'span', 'motionBeat', 'motionNet', 'motionBeatGuarantee', 'motionNetGuarantee', 'flightGuarantee', 'motionSpan',
  ])},
];
/**
 * A call that takes a function without scheduling it: an array's iteration (recursion over a tree), a member of a
 * registry looked up or taken out (`ends.delete(endRun)`, `gsap.ticker.remove(waiter)`), a listener taken off.
 */
const NOT_A_SCHEDULER: ReadonlySet<string> = new Set([
  'forEach', 'map', 'filter', 'some', 'every', 'find', 'findIndex', 'findLast', 'findLastIndex', 'flatMap', 'reduce', 'reduceRight', 'sort',
  'delete', 'remove', 'has', 'includes', 'indexOf',
  'removeEventListener', 'removeListener', 'off',
]);

type Fn = ts.FunctionDeclaration | ts.FunctionExpression | ts.ArrowFunction | ts.MethodDeclaration | ts.ConstructorDeclaration |
  ts.GetAccessorDeclaration | ts.SetAccessorDeclaration;
type Imports = {
  named: Map<string, {from: string, name: string}>,
  namespaces: Map<string, string>,
  /** The script's own module, as an import names it (`src/client/console/session/sessionWaits`). */
  self: string,
  /** The names the script declares at its own level (its functions, its variables). */
  declared: ReadonlySet<string>,
  /** A function of the script that only waits on the kernel (`return motionSpan(ms)`): its name → the wait it is. */
  aliases: Map<string, string>,
};

function isFn(node: ts.Node): node is Fn {
  return ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node) || ts.isMethodDeclaration(node) ||
    ts.isConstructorDeclaration(node) || ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node);
}

function isLoop(node: ts.Node): node is ts.IterationStatement {
  return ts.isWhileStatement(node) || ts.isDoStatement(node) || ts.isForStatement(node) || ts.isForOfStatement(node) || ts.isForInStatement(node);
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

/** A reference as one plain string: `stop`, `h.stop`, `this.look` (`?.` and `!` and white space out). */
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
  if (ts.isPropertyAssignment(holder)) {
    return qualified(holder.parent, propName(holder.name, source), source);
  }
  if (ts.isPropertyDeclaration(holder)) {
    return qualified(holder.parent, propName(holder.name, source), source);
  }
  if (ts.isBinaryExpression(holder) && holder.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
    return refText(holder.left, source);
  }
  return '';
}

/** How a function refers to itself: its name, `this.<member>` for a method, the place it is held in. */
function selfRefs(fn: Fn, source: ts.SourceFile): Array<string> {
  const refs: Array<string> = [];
  if ((ts.isFunctionDeclaration(fn) || ts.isFunctionExpression(fn)) && fn.name !== undefined) {
    refs.push(fn.name.text);
  }
  if (ts.isMethodDeclaration(fn) || ts.isGetAccessorDeclaration(fn) || ts.isSetAccessorDeclaration(fn)) {
    const member = propName(fn.name, source);
    refs.push(`this.${member}`);
    const outer = containerName(fn.parent, source);
    if (outer !== '') {
      refs.push(`${outer}.${member}`);
    }
    return refs;
  }
  const holder = holderOf(fn);
  if (holder !== undefined && ts.isVariableDeclaration(holder) && ts.isIdentifier(holder.name)) {
    refs.push(holder.name.text);
  } else if (holder !== undefined && (ts.isPropertyAssignment(holder) || ts.isPropertyDeclaration(holder))) {
    const member = propName(holder.name, source);
    refs.push(`this.${member}`);
    const outer = containerName(holder.parent, source);
    if (outer !== '') {
      refs.push(`${outer}.${member}`);
    }
  } else if (holder !== undefined && ts.isBinaryExpression(holder) && holder.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
    refs.push(refText(holder.left, source));
  }
  return refs;
}

/** The imports of a script: named (through `as`) and namespaces; a name HELD in a variable (`const w = watch`) is the same. */
function importsOf(source: ts.SourceFile, rel: string): Imports {
  const named = new Map<string, {from: string, name: string}>();
  const namespaces = new Map<string, string>();
  const declared = new Set<string>();
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name !== undefined) {
      declared.add(statement.name.text);
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name)) {
          declared.add(declaration.name.text);
        }
      }
    }
  }
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier) || statement.importClause === undefined || statement.importClause.isTypeOnly) {
      continue;
    }
    const from = statement.moduleSpecifier.text;
    const bindings = statement.importClause.namedBindings;
    if (bindings !== undefined && ts.isNamespaceImport(bindings)) {
      namespaces.set(bindings.name.text, from);
    } else if (bindings !== undefined) {
      for (const element of bindings.elements) {
        if (!element.isTypeOnly) {
          named.set(element.name.text, {from, name: (element.propertyName ?? element.name).text});
        }
      }
    }
  }
  const held = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer !== undefined) {
      const init = bare(node.initializer);
      const imported = ts.isIdentifier(init) ? named.get(init.text) : undefined;
      if (imported !== undefined) {
        named.set(node.name.text, imported);
      }
    }
    ts.forEachChild(node, held);
  };
  held(source);
  const imports: Imports = {named, namespaces, self: rel.replace(/\.(?:ts|vue)$/, ''), declared, aliases: new Map()};
  // ONE step, never a chain: the aliases are read with none known yet, so a wrapper of a wrapper stays what it calls.
  const aliases = new Map<string, string>();
  for (const statement of source.statements) {
    const fns: Array<[string, Fn]> = [];
    if (ts.isFunctionDeclaration(statement) && statement.name !== undefined) {
      fns.push([statement.name.text, statement]);
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        const init = declaration.initializer === undefined ? undefined : bare(declaration.initializer);
        if (ts.isIdentifier(declaration.name) && init !== undefined && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
          fns.push([declaration.name.text, init]);
        }
      }
    }
    for (const [name, fn] of fns) {
      const call = onlyCallOf(fn);
      const kernel = call === undefined ? undefined : kernelCallOf(call, imports);
      if (kernel !== undefined) {
        aliases.set(name, `${kernel} (through ${name})`);
      }
    }
  }
  imports.aliases = aliases;
  return imports;
}

/** The one call a function IS (`=> f(x)`, `{ return f(x); }`, through `await` / `void`) — or undefined. */
function onlyCallOf(fn: Fn): ts.CallExpression | undefined {
  let body: ts.Node | undefined = fn.body;
  if (body !== undefined && ts.isBlock(body)) {
    const only = body.statements.length === 1 ? body.statements[0] : undefined;
    body = only !== undefined && (ts.isReturnStatement(only) || ts.isExpressionStatement(only)) ? only.expression : undefined;
  }
  let at = body !== undefined && ts.isExpression(body) ? bare(body) : undefined;
  while (at !== undefined && (ts.isAwaitExpression(at) || ts.isVoidExpression(at))) {
    at = bare(at.expression);
  }
  return at !== undefined && ts.isCallExpression(at) ? at : undefined;
}

function isKernelHelper(from: string, name: string): boolean {
  return KERNEL_HELPERS.some((helper) => helper.from.test(from) && helper.names.has(name));
}

/** The kernel wait or bound a call is, by its name (`.wait`, `until`, …) — or undefined. */
function kernelCallOf(call: ts.CallExpression, imports: Imports, near = true): string | undefined {
  const callee = bare(call.expression);
  if (ts.isPropertyAccessExpression(callee)) {
    const name = callee.name.text;
    const namespace = ts.isIdentifier(callee.expression) ? imports.namespaces.get(callee.expression.text) : undefined;
    if (namespace !== undefined) {
      return isKernelHelper(namespace, name) ? name : undefined;
    }
    return KERNEL_METHODS.has(name) || (near && KERNEL_METHODS_NEAR.has(name)) ? `.${name}` : undefined;
  }
  if (ts.isIdentifier(callee)) {
    const imported = imports.named.get(callee.text);
    if (imported !== undefined) {
      return isKernelHelper(imported.from, imported.name) ? imported.name : undefined;
    }
    // A helper called in its OWN module (`motionSpan` → `motionBeatGuarantee`, in `sessionWaits.ts`) is the same helper.
    if (imports.declared.has(callee.text) && isKernelHelper(imports.self, callee.text)) {
      return callee.text;
    }
    return near ? imports.aliases.get(callee.text) : undefined;
  }
  return undefined;
}

function isWatchCall(call: ts.CallExpression, imports: Imports): boolean {
  const callee = bare(call.expression);
  if (ts.isIdentifier(callee)) {
    const imported = imports.named.get(callee.text);
    return imported !== undefined && VUE.test(imported.from) && WATCHERS.has(imported.name);
  }
  if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)) {
    const namespace = imports.namespaces.get(callee.expression.text);
    return namespace !== undefined && VUE.test(namespace) && WATCHERS.has(callee.name.text);
  }
  return false;
}

/** The first kernel call under `root` — a NAMED function inside is skipped unless `whole` (it is its own owner). */
function kernelIn(root: ts.Node, imports: Imports, source: ts.SourceFile, whole: boolean, near = true): string | undefined {
  let found: string | undefined;
  const visit = (node: ts.Node): void => {
    if (found !== undefined || (!whole && node !== root && isFn(node) && fnName(node, source) !== '')) {
      return;
    }
    if (ts.isCallExpression(node)) {
      found = kernelCallOf(node, imports, near);
      if (found !== undefined) {
        return;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(root);
  return found;
}

/** The kernel call `node` is an argument of (at any depth), or undefined. */
function kernelAround(node: ts.Node, imports: Imports): string | undefined {
  for (let at = node.parent; at !== undefined && !ts.isSourceFile(at); at = at.parent) {
    if (ts.isCallExpression(at) && at.arguments.pos <= node.pos && node.end <= at.arguments.end) {
      const kernel = kernelCallOf(at, imports);
      if (kernel !== undefined) {
        return kernel;
      }
    }
  }
  return undefined;
}

/** The nearest NAMED function around `node` (its name and its node), or the script's level (the top statement around it). */
function ownerOf(node: ts.Node, source: ts.SourceFile): {name: string, region: ts.Node} {
  let child: ts.Node = node;
  for (let at = node.parent; at !== undefined; child = at, at = at.parent) {
    if (ts.isSourceFile(at)) {
      return {name: MODULE, region: child};
    }
    if (isFn(at)) {
      const name = fnName(at, source);
      if (name !== '') {
        return {name, region: at};
      }
    }
  }
  return {name: MODULE, region: child};
}

/** Is `node` inside the executor of a `new Promise(…)`? */
function inPromiseExecutor(node: ts.Node): boolean {
  for (let at = node.parent; at !== undefined && !ts.isSourceFile(at); at = at.parent) {
    if (isFn(at)) {
      const holder = holderOf(at);
      if (holder !== undefined && ts.isNewExpression(holder) && isPromiseNew(holder) && holder.arguments?.[0] !== undefined && bare(holder.arguments[0]) === at) {
        return true;
      }
    }
  }
  return false;
}

function isPromiseNew(node: ts.NewExpression): boolean {
  const callee = bare(node.expression);
  return (ts.isIdentifier(callee) && callee.text === 'Promise') ||
    (ts.isPropertyAccessExpression(callee) && callee.name.text === 'Promise' && ts.isIdentifier(callee.expression) && /^(?:globalThis|window|self)$/.test(callee.expression.text));
}

/** Is the call's value only TESTED (`if (pause.owes(done))`, `!a(x) && …`)? A question asked about a function schedules nothing. */
function isTested(call: ts.CallExpression): boolean {
  let child: ts.Node = call;
  for (let at = call.parent; at !== undefined; child = at, at = at.parent) {
    if (ts.isParenthesizedExpression(at) || (ts.isPrefixUnaryExpression(at) && at.operator === ts.SyntaxKind.ExclamationToken) ||
      (ts.isBinaryExpression(at) && (at.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken || at.operatorToken.kind === ts.SyntaxKind.BarBarToken))) {
      continue;
    }
    return ((ts.isIfStatement(at) || ts.isWhileStatement(at) || ts.isDoStatement(at)) && at.expression === child) ||
      (ts.isConditionalExpression(at) && at.condition === child);
  }
  return false;
}

/** Does a call in `fn`'s body hand `fn` itself to something — or, async, call it again after an await? */
function rearmsItself(fn: Fn, source: ts.SourceFile): boolean {
  return rearmCallsOf(fn, source).length > 0;
}

/**
 * The calls that hand `fn` back to be called again, each with the place it takes `fn` at (-1: an async function calling
 * itself after an await — the await is its scheduler).
 */
function rearmCallsOf(fn: Fn, source: ts.SourceFile): Array<{call: ts.CallExpression, at: number}> {
  const refs = selfRefs(fn, source);
  const calls: Array<{call: ts.CallExpression, at: number}> = [];
  if (refs.length === 0 || fn.body === undefined) {
    return calls;
  }
  const isSelf = (node: ts.Expression): boolean => {
    const at = bare(node);
    if (ts.isIdentifier(at) || ts.isPropertyAccessExpression(at)) {
      return refs.includes(refText(at, source));
    }
    // `look.bind(this)`
    if (ts.isCallExpression(at) && ts.isPropertyAccessExpression(at.expression) && at.expression.name.text === 'bind') {
      return isSelf(at.expression.expression);
    }
    // `() => look()`, `() => { void look(); }` — a wrapper that only calls it again.
    if ((ts.isArrowFunction(at) || ts.isFunctionExpression(at)) && at.parameters.length === 0) {
      let body: ts.Node = at.body;
      if (ts.isBlock(body) && body.statements.length === 1 && ts.isExpressionStatement(body.statements[0])) {
        body = body.statements[0].expression;
      }
      if (ts.isVoidExpression(body) || ts.isAwaitExpression(body)) {
        body = body.expression;
      }
      const call = ts.isParenthesizedExpression(body) ? bare(body) : body;
      return ts.isCallExpression(call) && refs.includes(refText(bare(call.expression), source));
    }
    return false;
  };
  const isAsync = fn.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword) === true;
  let awaited = false;
  const visit = (node: ts.Node, own: boolean): void => {
    if (ts.isAwaitExpression(node) && own) {
      awaited = true;
    }
    if (ts.isCallExpression(node)) {
      const callee = bare(node.expression);
      const method = ts.isPropertyAccessExpression(callee) ? callee.name.text : ts.isIdentifier(callee) ? callee.text : '';
      const at = NOT_A_SCHEDULER.has(method) || isTested(node) ? -1 : node.arguments.findIndex(isSelf);
      if (at >= 0) {
        calls.push({call: node, at});
        return;
      }
      // An async function that calls itself after an await: the await is its scheduler.
      if (isAsync && own && awaited && refs.includes(refText(callee, source))) {
        calls.push({call: node, at: -1});
        return;
      }
    }
    ts.forEachChild(node, (child) => visit(child, own && !isFn(child)));
  };
  visit(fn.body, true);
  return calls;
}

/** A scope's owned timers that take a callback, and the place they take it at: what they schedule dies with the scope. */
const KERNEL_TIMERS: ReadonlyMap<string, number> = new Map([['after', 2], ['afterFrame', 1]]);

/**
 * A function that schedules itself ONLY through a scope's owned timer — `scope.after(ms, what, look)`,
 * `scope.afterFrame(what, look)`, or one step through a function of the script that hands the callback it takes to one
 * (every use of it inside that function is inside such a timer's arguments) — re-arms ON the kernel: each pending turn
 * is a row of the wait table, and none outlives its owner. Every way it re-arms must be one: one raw timer beside them
 * and the loop is not owned. (A one-shot promise settled by `after` alone is NOT this: a scope that ends drops the
 * callback, and the promise would stand — that is `guarantee`'s work.)
 */
function rearmsOnTheKernel(fn: Fn, source: ts.SourceFile, locals: Map<string, Array<Fn>>): string | undefined {
  const calls = rearmCallsOf(fn, source);
  const via = calls.map(({call, at}): string | undefined => {
    const callee = bare(call.expression);
    if (ts.isPropertyAccessExpression(callee)) {
      return KERNEL_TIMERS.get(callee.name.text) === at ? `.${callee.name.text}` : undefined;
    }
    const helpers = ts.isIdentifier(callee) && at >= 0 ? locals.get(callee.text) ?? [] : [];
    const helper = helpers.length === 1 ? helpers[0] : undefined;
    const param = helper?.parameters[at]?.name;
    if (helper?.body === undefined || param === undefined || !ts.isIdentifier(param)) {
      return undefined;
    }
    const timed = timedOnly(helper.body, param.text);
    return timed === undefined ? undefined : `${timed} (through ${refText(callee, source)})`;
  });
  return calls.length > 0 && via.every((v) => v !== undefined) ? via[0] : undefined;
}

/** Is every use of `name` under `body` inside the arguments of a scope's owned timer? Its name, or undefined. */
function timedOnly(body: ts.Node, name: string): string | undefined {
  let timer: string | undefined;
  let loose = false;
  let uses = 0;
  const visit = (node: ts.Node, under: string | undefined): void => {
    if (loose) {
      return;
    }
    if (ts.isIdentifier(node) && node.text === name && !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)) {
      uses++;
      if (under === undefined) {
        loose = true;
      } else {
        timer = under;
      }
      return;
    }
    if (ts.isCallExpression(node)) {
      const callee = bare(node.expression);
      const owned = ts.isPropertyAccessExpression(callee) && KERNEL_TIMERS.has(callee.name.text) ? `.${callee.name.text}` : under;
      visit(node.expression, under);
      for (const arg of node.arguments) {
        visit(arg, owned);
      }
      return;
    }
    ts.forEachChild(node, (child) => visit(child, under));
  };
  visit(body, undefined);
  return loose || uses === 0 ? undefined : timer;
}

/**
 * A promise made by hand is SETTLED BY ITS OWNER'S END when one of its settlers — the executor's own parameters, or what
 * the executor hands them to (`settle = resolve`) — is called in, or handed to, a scope's `.defer(…)` in the function it
 * stands in: the scope runs that cleanup exactly once, on every way it ends, so the promise cannot outlive its owner.
 */
function settledByItsOwner(promise: ts.NewExpression, region: ts.Node, source: ts.SourceFile): string | undefined {
  const executor = promise.arguments?.[0] === undefined ? undefined : bare(promise.arguments[0]);
  if (executor === undefined || !(ts.isArrowFunction(executor) || ts.isFunctionExpression(executor))) {
    return undefined;
  }
  const settlers = new Set(executor.parameters.map((p) => p.name).filter(ts.isIdentifier).map((name) => name.text));
  const handed = (node: ts.Node): void => {
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(bare(node.right)) &&
      settlers.has((bare(node.right) as ts.Identifier).text)) {
      settlers.add(refText(node.left, source));
    }
    ts.forEachChild(node, handed);
  };
  handed(executor.body);
  if (settlers.size === 0) {
    return undefined;
  }
  const settles = (node: ts.Node): boolean => {
    if (ts.isIdentifier(node) && ts.isPropertyAccessExpression(node.parent) && node.parent.name === node) {
      return false;
    }
    if ((ts.isIdentifier(node) || ts.isPropertyAccessExpression(node)) && settlers.has(refText(node, source))) {
      return true;
    }
    return ts.forEachChild(node, settles) === true;
  };
  let found = false;
  const visit = (node: ts.Node): void => {
    if (found) {
      return;
    }
    if (ts.isCallExpression(node)) {
      const callee = bare(node.expression);
      if (ts.isPropertyAccessExpression(callee) && callee.name.text === 'defer' && node.arguments.some(settles)) {
        found = true;
        return;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(region);
  return found ? '.defer' : undefined;
}

/** The handle a watcher's call is stored in (`stop`, `h.stop`), or undefined. */
function handleOf(call: ts.CallExpression, source: ts.SourceFile): string | undefined {
  const holder = holderOf(call);
  if (holder !== undefined && ts.isVariableDeclaration(holder) && ts.isIdentifier(holder.name)) {
    return holder.name.text;
  }
  if (holder !== undefined && ts.isBinaryExpression(holder) && holder.operatorToken.kind === ts.SyntaxKind.EqualsToken && bare(holder.right) === call) {
    return refText(holder.left, source);
  }
  return undefined;
}

/** Does `root` call `handle` — directly, or through a function of the file it calls by name (one step)? */
function callsHandle(root: ts.Node, handle: string, locals: Map<string, Array<Fn>>, source: ts.SourceFile, depth = 0): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (found) {
      return;
    }
    if (ts.isCallExpression(node)) {
      const callee = refText(bare(node.expression), source);
      if (callee === handle) {
        found = true;
        return;
      }
      if (depth === 0) {
        for (const local of locals.get(callee) ?? []) {
          if (local.body !== undefined && callsHandle(local.body, handle, locals, source, 1)) {
            found = true;
            return;
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(root);
  return found;
}

function isOnce(call: ts.CallExpression): boolean {
  return call.arguments.some((arg) => ts.isObjectLiteralExpression(arg) && arg.properties.some((p) =>
    ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === 'once' && p.initializer.kind === ts.SyntaxKind.TrueKeyword));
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

/** Every wait site of one script (`rel` names it in the keys). */
export function waitSitesOf(rel: string, raw: string): Array<WaitSite> {
  const source = ts.createSourceFile(rel, scriptText(rel, raw), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const imports = importsOf(source, rel);
  const locals = new Map<string, Array<Fn>>();
  const found: Array<{node: ts.Node, kind: WaitKind, owner: {name: string, region: ts.Node}, kernel: string | undefined}> = [];
  const loops = new Set<ts.Node>();
  const kernelSource = KERNEL_SOURCES.test(rel);
  const classify = (node: ts.Node, kind: WaitKind, own: ts.Node, owner: {name: string, region: ts.Node}): string | undefined => kernelSource ? 'the kernel itself' :
    kernelAround(node, imports) ?? kernelIn(own, imports, source, true) ?? (process.env.CENSUS_NO_REGION === '1' ? undefined : kernelIn(owner.region, imports, source, false, false)) ??
    (kind === 'self-rearm' ? rearmsOnTheKernel(node as Fn, source, locals) : undefined) ??
    (kind === 'promise' ? settledByItsOwner(node as ts.NewExpression, owner.region, source) : undefined);
  const add = (node: ts.Node, kind: WaitKind, own: ts.Node = node): void => {
    const owner = ownerOf(node, source);
    found.push({node, kind, owner: kind === 'self-rearm' ? {name: fnName(node as Fn, source), region: owner.region} : owner, kernel: classify(node, kind, own, owner)});
  };
  const collectLocals = (node: ts.Node): void => {
    if (isFn(node)) {
      for (const ref of selfRefs(node, source)) {
        locals.set(ref, [...(locals.get(ref) ?? []), node]);
      }
    }
    ts.forEachChild(node, collectLocals);
  };
  collectLocals(source);
  const visit = (node: ts.Node): void => {
    if (ts.isNewExpression(node) && isPromiseNew(node)) {
      add(node, 'promise');
    } else if (ts.isAwaitExpression(node) || (ts.isForOfStatement(node) && node.awaitModifier !== undefined)) {
      let child: ts.Node = node;
      for (let at = ts.isForOfStatement(node) ? node : node.parent; at !== undefined && !isFn(at) && !ts.isSourceFile(at); child = at, at = at.parent) {
        // The part of a loop that runs ONCE is no wait of the loop: a `for`'s initializer, the list of a `for … of / in`.
        const once = (ts.isForStatement(at) && child === at.initializer) || ((ts.isForOfStatement(at) || ts.isForInStatement(at)) && child === at.expression);
        if (isLoop(at) && (at === node || !once)) {
          if (!loops.has(at)) {
            loops.add(at);
            add(at, 'loop-await');
          }
          break;
        }
      }
    } else if (ts.isCallExpression(node) && isWatchCall(node, imports)) {
      const handle = handleOf(node, source);
      if (isOnce(node) || inPromiseExecutor(node) || (handle !== undefined && node.arguments.some((arg) => callsHandle(arg, handle, locals, source)))) {
        add(node, 'one-shot-watch');
      }
    }
    if (isFn(node) && fnName(node, source) !== '' && rearmsItself(node, source)) {
      add(node, 'self-rearm');
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  found.sort((a, b) => a.node.getStart(source) - b.node.getStart(source));
  const seen = new Map<string, number>();
  return found.map(({node, kind, owner, kernel}) => {
    const slot = `${owner.name}#${kind}`;
    const n = (seen.get(slot) ?? 0) + 1;
    seen.set(slot, n);
    return {key: `${rel}#${slot}#${n}`, rel, owner: owner.name, kind, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, kernel};
  });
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

/** The census of the console client: how many scripts it read, and every wait site in them. */
export function waitCensus(): {files: number, sites: Array<WaitSite>} {
  const sites: Array<WaitSite> = [];
  let files = 0;
  for (const root of CENSUS_ROOTS) {
    for (const file of sourcesUnder(path.join(ROOT, root)).sort()) {
      files++;
      sites.push(...waitSitesOf(path.relative(ROOT, file).split(path.sep).join('/'), fs.readFileSync(file, 'utf8')));
    }
  }
  return {files, sites};
}
