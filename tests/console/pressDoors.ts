import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

/*
 * THE DOORS OF THE PRESSES THAT ANSWER THE SERVER — found by the syntax, never listed (FREEZE ZERO — issue #255).
 *
 * The funnel takes one submit at a time and is busy until that answer is PRESENTED. A press made meanwhile is refused —
 * after its door had already changed the screen for it, and nothing of that came back with the refusal. So a door asks
 * `pressMayBeSent()` before its first write (`transport/pressGate.ts`).
 *
 * A POINT is a place where a press begins to change something or goes out:
 *  · `send` — a call of the transport (`shell.submit`, `shell.submitBatch`, `submitInput`, …) or a surface's own
 *    `emit('submit' | 'submit-batch')`;
 *  · `arm` — a call of an exported function that raises a press arm (`onPressUnlanded` — `transport/pressUnwind.ts`);
 *  · `lock` — a surface's own «sent» lock: a name that says one (`LOCK`), set to anything but its resting value.
 *
 * HOW A POINT IS READ. What runs before it, by the lexical path: the statements that stand before it in its own block,
 * and before that block in every block around it, up to the function's start. The question is asked when one of them is
 * the question, and nothing before THAT ONE writes (a `const`, an `if` that returns). A point with no question of its own
 * is fine when every caller of its function has asked by the time of the call: the function is a HELPER of those doors.
 *
 * WHAT IT DOES NOT SAY:
 *  · that the funnel is still free at a send made LATER (after a beat, at a flight's lift). The path is the lexical one,
 *    and time is not in it. Those sends ask again at the send (`botAttackMaySend`, `submitPurchase`);
 *  · that what a quiet statement CALLS writes nothing (a `const`'s value, the condition of an `if` that returns). Every
 *    such name is collected (`reads`), and the spec holds the list, read once by hand. The same name in another file is
 *    the same row;
 *  · that a lock by ANOTHER name is none: `LOCK` is a list of names. The Hydronetwork's was `bonusSubmitting`, and the
 *    first pattern knew `submitting` only as a whole name;
 *  · that a child's own event is a send. Only `submit` and `submit-batch` are; any other (`confirm`, `pick`,
 *    `bonus-answer`, …) is a send at the shell's handler. What the child writes before such an event is not read, unless
 *    it is a lock by name. So a child never locks for an answer its shell can still refuse: the shell says it as it sends.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(ROOT, 'src', 'client');
export const ASK = 'pressMayBeSent';

export type PressPoint = {
  file: string,
  /** The named function it stands in. */
  fn: string,
  line: number,
  kind: 'send' | 'arm' | 'lock',
  what: string,
  /** The question is asked before anything is written: here, or at every caller of this function. */
  asked: boolean,
  /** What was written before the question (or before the point, when nobody asks), as one line. */
  wroteBefore: string,
};

type Script = {file: string, source: ts.SourceFile, offset: number, text: string};

function filesOf(dir: string, out: Array<string> = []): Array<string> {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      filesOf(full, out);
    } else if (/\.(ts|vue)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/** A file's script, and how many lines of the file stand before it. */
export function scriptOf(file: string, raw: string): Script | undefined {
  const all = raw.replace(/\r\n/g, '\n');
  let text = all;
  let offset = 0;
  if (file.endsWith('.vue')) {
    const at = /<script[^>]*>/.exec(all);
    if (at === null) {
      return undefined;
    }
    const from = at.index + at[0].length;
    text = all.slice(from, all.indexOf('</script>', from));
    offset = all.slice(0, from).split('\n').length - 1;
  }
  return {file, text, offset, source: ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)};
}

const isFunction = (node: ts.Node): node is ts.FunctionLikeDeclaration =>
  ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node);

function nameOf(node: ts.FunctionLikeDeclaration, source: ts.SourceFile): string {
  if (node.name !== undefined) {
    return node.name.getText(source);
  }
  const parent = node.parent;
  return parent !== undefined && (ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent)) ? parent.name.getText(source) : '';
}

/** The nearest NAMED function around a node (a callback's work is its function's), or undefined: the script's own level. */
function namedAround(node: ts.Node, source: ts.SourceFile): ts.FunctionLikeDeclaration | undefined {
  for (let at: ts.Node | undefined = node.parent; at !== undefined; at = at.parent) {
    if (isFunction(at) && nameOf(at, source) !== '') {
      return at;
    }
  }
  return undefined;
}

const calleeOf = (node: ts.CallExpression, source: ts.SourceFile): string => {
  const expression = node.expression;
  return ts.isPropertyAccessExpression(expression) ? expression.name.text : expression.getText(source);
};

const endsInReturn = (then: ts.Statement): boolean => ts.isReturnStatement(then) ||
  (ts.isBlock(then) && then.statements.length > 0 && ts.isReturnStatement(then.statements[then.statements.length - 1]));

/** Nothing written on the road that goes on: a `const`, an `if` that returns, the flights' trail. */
function quiet(statement: ts.Statement, source: ts.SourceFile): boolean {
  return (ts.isVariableStatement(statement) && (statement.declarationList.flags & ts.NodeFlags.Const) !== 0) ||
    (ts.isIfStatement(statement) && statement.elseStatement === undefined && endsInReturn(statement.thenStatement)) ||
    (ts.isExpressionStatement(statement) && /^noteTransferTrail\(/.test(statement.getText(source)));
}

/**
 * What a quiet statement CALLS on the road that goes on: a `const`'s value, the condition of an `if` that returns (its
 * branch ends the press). A function it only declares is not run there; one it passes on is.
 */
function callsOf(statement: ts.Statement, source: ts.SourceFile): Array<string> {
  const out: Array<string> = [];
  const visit = (node: ts.Node): void => {
    if (isFunction(node) && node.parent !== undefined && ts.isVariableDeclaration(node.parent)) {
      return;
    }
    if (ts.isCallExpression(node)) {
      out.push(calleeOf(node, source));
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.isIfStatement(statement) ? statement.expression : statement);
  return out;
}

/** THE QUESTION as a statement: `if (!pressMayBeSent()) { …; return; }` — its branch is the press's end. */
function isQuestion(statement: ts.Statement, source: ts.SourceFile): boolean {
  return ts.isIfStatement(statement) && statement.elseStatement === undefined && endsInReturn(statement.thenStatement) &&
    statement.expression.getText(source) === `!${ASK}()`;
}

/** The statements that stand before `node` on its lexical path, from its function's start. */
function before(node: ts.Node, fn: ts.FunctionLikeDeclaration): Array<ts.Statement> {
  const path: Array<ReadonlyArray<ts.Statement>> = [];
  for (let at: ts.Node = node; at !== fn && at.parent !== undefined; at = at.parent) {
    const list = at.parent;
    if (ts.isBlock(list) || ts.isCaseClause(list) || ts.isDefaultClause(list)) {
      path.unshift(list.statements.slice(0, list.statements.indexOf(at as ts.Statement)));
    }
  }
  return path.flat();
}

const SENDERS: ReadonlySet<string> = new Set(['submitInput', 'submitBatch', 'cancelPlacement']);
/** A bare `submitInput(` is the transport's only where it is imported from it (a cell's own `cancelPlacement` is not). */
const fromTransport = (script: Script, name: string): boolean =>
  new RegExp(`import \\{[^}]*\\b${name}\\b[^}]*\\} from '@/client/console/transport/gameTransport'`).test(script.text);
/** The names a «sent» lock goes by, at the end of the whole name (`bonusSubmitting`, `state.tenderBusy`, `orderSealed`). */
const LOCK = /(?:[sS]ubmitting|[cC]ommitting|[sS]ending|[sS]ealed|[bB]usy|Sent|[cC]laimPending|[lL]aunchPending)(?:\.value)?$/;
/** …and the values that lower one. */
const RESTS = new Set(['false', 'undefined', 'null', '\'\'', '0']);

/** Read `scripts` — the whole client by default, or a spec's own examples. */
export function pressPointsOf(scripts: ReadonlyArray<Script> = clientScripts()): {
  arms: Array<string>,
  points: Array<PressPoint>,
  /** What the quiet statements before a question call, by name (see `callsOf`). */
  reads: Array<string>,
} {
  const arms = new Set<string>();
  const reads = new Set<string>();
  const calls: Array<{script: Script, node: ts.CallExpression, fn: ts.FunctionLikeDeclaration | undefined, callee: string}> = [];
  const locks: Array<{script: Script, node: ts.BinaryExpression, fn: ts.FunctionLikeDeclaration | undefined}> = [];
  for (const script of scripts) {
    const {source} = script;
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        const fn = namedAround(node, source);
        const callee = calleeOf(node, source);
        calls.push({script, node, fn, callee});
        // AN ARM: an exported function whose own body raises a press arm.
        if (fn !== undefined && callee === 'raise' && /[aA]rm\.raise\(\)$/.test(node.getText(source)) && ts.isFunctionDeclaration(fn) &&
            (ts.getCombinedModifierFlags(fn) & ts.ModifierFlags.Export) !== 0) {
          arms.add(nameOf(fn, source));
        }
      }
      if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
          LOCK.test(node.left.getText(source)) && !RESTS.has(node.right.getText(source))) {
        locks.push({script, node, fn: namedAround(node, source)});
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }

  const lineOf = (script: Script, node: ts.Node): number =>
    script.source.getLineAndCharacterOfPosition(node.getStart(script.source)).line + 1 + script.offset;
  const read = (script: Script, node: ts.Node, fn: ts.FunctionLikeDeclaration): {asks: boolean, wrote: string} => {
    const standing = before(node, fn);
    const question = standing.findIndex((statement) => isQuestion(statement, script.source));
    const road = question === -1 ? standing : standing.slice(0, question);
    const loud = road.filter((statement) => !quiet(statement, script.source));
    const asks = question !== -1 && loud.length === 0;
    if (asks) {
      road.forEach((statement) => callsOf(statement, script.source).forEach((name) => reads.add(name)));
    }
    return {
      asks,
      wrote: loud.map((statement) => statement.getText(script.source).replace(/\s+/g, ' ').slice(0, 60)).join(' · ').slice(0, 220),
    };
  };

  /** Everybody who calls `fn`: in its own file by its name; elsewhere through the shell (`shell.name(`) or an import. */
  const callersOf = (script: Script, fn: ts.FunctionLikeDeclaration): typeof calls => {
    const name = nameOf(fn, script.source);
    return calls.filter((call) => call.callee === name && call.fn !== fn && (call.script === script ||
      (ts.isPropertyAccessExpression(call.node.expression) ? call.node.expression.expression.getText(call.script.source) === 'shell' :
        new RegExp(`import \\{[^}]*\\b${name}\\b[^}]*\\}`).test(call.script.text))));
  };
  /** Has everybody who calls `fn` asked by then? (Nobody calls it — a template or a listener does: it is the door.) */
  const doorsAsk = (script: Script, fn: ts.FunctionLikeDeclaration, seen: ReadonlySet<ts.Node>): boolean => {
    const callers = callersOf(script, fn);
    return callers.length > 0 && callers.every((call) => call.fn !== undefined && !seen.has(call.fn) &&
      (read(call.script, call.node, call.fn).asks || doorsAsk(call.script, call.fn, new Set([...seen, call.fn]))));
  };

  const points: Array<PressPoint> = [];
  const point = (script: Script, node: ts.Node, fn: ts.FunctionLikeDeclaration | undefined, kind: PressPoint['kind'], what: string): void => {
    const found = fn === undefined ? {asks: false, wrote: ''} : read(script, node, fn);
    points.push({
      file: path.relative(ROOT, script.file).replace(/\\/g, '/'),
      fn: fn === undefined ? '' : nameOf(fn, script.source),
      line: lineOf(script, node), kind, what,
      asked: found.asks || (fn !== undefined && doorsAsk(script, fn, new Set([fn]))),
      wroteBefore: found.wrote,
    });
  };
  for (const {script, node, fn, callee} of calls) {
    if (arms.has(callee) && !(fn !== undefined && arms.has(nameOf(fn, script.source)))) {
      point(script, node, fn, 'arm', callee);
      continue;
    }
    const on = ts.isPropertyAccessExpression(node.expression) ? node.expression.expression.getText(script.source) : '';
    const event = node.arguments[0] !== undefined && ts.isStringLiteral(node.arguments[0]) ? node.arguments[0].text : '';
    if ((on === 'shell' && (callee === 'submit' || callee === 'submitBatch')) || (on === '' && SENDERS.has(callee) && fromTransport(script, callee)) ||
        (/^\$?emit$/.test(callee) && (event === 'submit' || event === 'submit-batch'))) {
      point(script, node, fn, 'send', event === '' ? callee : `emit ${event}`);
    }
  }
  for (const {script, node, fn} of locks) {
    point(script, node, fn, 'lock', node.left.getText(script.source));
  }
  return {arms: [...arms].sort(), reads: [...reads].sort(), points: points.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)};
}

/** How many times `fn` of `file` asks the question, as the question is written (a nested function's is its own). */
export function questionsOf(file: string, fn: string): number {
  const script = scriptOf(path.join(ROOT, file), fs.readFileSync(path.join(ROOT, file), 'utf8'));
  let found = 0;
  const visit = (node: ts.Node): void => {
    if (script !== undefined && ts.isStatement(node) && isQuestion(node, script.source)) {
      const owner = namedAround(node, script.source);
      found += owner !== undefined && nameOf(owner, script.source) === fn ? 1 : 0;
    }
    ts.forEachChild(node, visit);
  };
  if (script !== undefined) {
    visit(script.source);
  }
  return found;
}

/** The client's scripts — all but the transport's own (the funnel is not a door) and the arms' registry. */
export function clientScripts(): Array<Script> {
  return filesOf(SRC).filter((file) => !/[\\/]transport[\\/](?:gameTransport|pressUnwind|pressGate)\.ts$/.test(file))
    .map((file) => scriptOf(file, fs.readFileSync(file, 'utf8')))
    .filter((script): script is Script => script !== undefined);
}
