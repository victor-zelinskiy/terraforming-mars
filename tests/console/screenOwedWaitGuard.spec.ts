import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/**
 * A WAIT FOR THE OWED SCREEN KEEPS THE BOOK OF WHAT IT WAITS FOR — through the director, never by hand (FREEZE ZERO ·
 * #215 — the bottle's game ap0:795, `wait-graph/ceiling/quiet:board-beat-settle`).
 *
 * The yielded stack's return waited for the screen the board still owed the player with a generic quiet-wait over
 * `screenHandoffOwed` — a predicate that says WHETHER something is owed and never WHOSE time it is. Another seat's tile
 * parked behind a screen the player opened over the board waits for the player (the landing law: its clock stands);
 * the hand-built wait counted that time on a clock of its own and said a defect over a player reading their hand.
 * The director answers both questions (`screenHandoff.waitScreenOwedQuiet` · `screenHandoffHeldByPlayer`) — and
 * `waitScreenHandoff` for a transition that takes the screen (it hands such a tile over instead).
 *
 * So no generic quiet-wait (`waitConsoleQuiet` · `waitBoardStoryQuiet` · `waitBoardSceneQuiet` ·
 * `waitRewardPayoutQuiet`) and no ceiling poll (`untilCeiling`) outside the director may wait on the owed screen or on
 * a foreign landing — its predicate reading `screenHandoffOwed` / `screenHandoffReasons` / `remoteLandingOwed`. The
 * predicate is read where it is written: inline; by its name, through its declaration (a `const` / `let`, a `function`,
 * a member of an object of the same file, a function another module of the tree exports); and ONE level further, through
 * every helper it calls that is declared so. The behaviour is `tests/client/console/screenOwedPlayersTime.spec.ts`; this
 * keeps the next caller on it.
 *
 * ITS REACH, said (the review's probe of the first form: it saw only `const p = () => …; wait(p)`): a predicate built at
 * run time (a function returned by a call, a member of an object handed in from elsewhere) is not text this guard can
 * read — nor a helper two calls deep. Those forms stay the review's.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const TREE = path.join(ROOT, 'src', 'client');
/** The director itself: the one place that reads the owed screen's book for a wait. */
const DIRECTOR = path.join(TREE, 'console', 'screenHandoff.ts');
/** A generic wait and the index of the argument that is its predicate. */
const QUIET_WAIT = /\b(waitConsoleQuiet|waitBoardStoryQuiet|waitBoardSceneQuiet|waitRewardPayoutQuiet|untilCeiling)\(/g;
const PREDICATE_ARGUMENT: Readonly<Record<string, number>> = {untilCeiling: 1};
const OWED_SCREEN = /\b(screenHandoffOwed|screenHandoffReasons|remoteLandingOwed)\b/;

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

/** The comments go: a sentence that NAMES the form is not the form. */
function code(source: string): string {
  return source.replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

/** The `index`-th argument of the call whose `(` stands at `open` — between its top-level `,`s, or up to its `)`. */
function argumentAt(source: string, open: number, index: number): string {
  let depth = 0;
  let from = open + 1;
  let at = 0;
  for (let i = open + 1; i < source.length; i++) {
    const ch = source[i];
    if (ch === '(' || ch === '[' || ch === '{') {
      depth++;
    } else if (ch === ')' || ch === ']' || ch === '}') {
      if (depth === 0) {
        return at === index ? source.slice(from, i).trim() : '';
      }
      depth--;
    } else if (ch === ',' && depth === 0) {
      if (at === index) {
        return source.slice(from, i).trim();
      }
      at++;
      from = i + 1;
    }
  }
  return at === index ? source.slice(from).trim() : '';
}

/** The text from `start` to the end of its statement — the first top-level `;`, or the close of the block it stands in. */
function statementFrom(source: string, start: number): string {
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (ch === '(' || ch === '[' || ch === '{') {
      depth++;
    } else if (ch === ')' || ch === ']' || ch === '}') {
      if (depth === 0) {
        return source.slice(start, i);
      }
      depth--;
      // A function declaration's body ends its statement.
      if (depth === 0 && ch === '}' && /^\s*(?:export\s+)?(?:async\s+)?function\b/.test(source.slice(start, start + 40))) {
        return source.slice(start, i + 1);
      }
    } else if (ch === ';' && depth === 0) {
      return source.slice(start, i);
    }
  }
  return source.slice(start);
}

/**
 * What `name` is DECLARED as in one source — a `const` / `let`, a `function`, or a member of an object literal / a
 * method shorthand (`name: …`, `name(…) {…}`): the declaration's text, or '' when the source declares nothing so.
 */
function declarationIn(source: string, name: string): string {
  const forms = [
    new RegExp(String.raw`\b(?:const|let)\s+${name}\s*(?::[^=]+)?=`),
    new RegExp(String.raw`\bfunction\s+${name}\s*\(`),
    new RegExp(String.raw`(?:^|[{,\s])${name}\s*:\s*(?:\(|async\b|function\b|\w+\s*=>)`, 'm'),
    new RegExp(String.raw`(?:^|[{,;\s])${name}\s*\([^)]*\)\s*(?::[^{=]+)?\{`, 'm'),
  ];
  for (const form of forms) {
    const at = form.exec(source);
    if (at !== null) {
      const start = at.index + (at[0].length - at[0].trimStart().length);
      return statementFrom(source, start);
    }
  }
  return '';
}

/** A module of the tree by its import specifier (`@/client/…` or relative to `file`) — its source, or '' if none. */
const moduleSources = new Map<string, string>();
function importedSource(file: string, specifier: string): string {
  const base = specifier.startsWith('@/') ? path.join(ROOT, 'src', specifier.slice(2)) :
    specifier.startsWith('.') ? path.resolve(path.dirname(file), specifier) : '';
  if (base === '') {
    return '';
  }
  for (const candidate of [`${base}.ts`, path.join(base, 'index.ts'), base]) {
    if (moduleSources.has(candidate)) {
      return moduleSources.get(candidate) ?? '';
    }
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const text = code(fs.readFileSync(candidate, 'utf8'));
      moduleSources.set(candidate, text);
      return text;
    }
  }
  return '';
}

/** `name`'s declaration: in the source itself, else in the module of the tree it is imported from. */
function resolve(source: string, file: string | undefined, name: string): string {
  const local = declarationIn(source, name);
  if (local !== '' || file === undefined) {
    return local;
  }
  for (const imported of source.matchAll(/\bimport\s*(?:type\s*)?\{([^}]*)\}\s*from\s*'([^']+)'/g)) {
    const names = imported[1].split(',').map((part) => part.trim().split(/\s+as\s+/));
    const entry = names.find((parts) => (parts[1] ?? parts[0]) === name);
    if (entry !== undefined) {
      return declarationIn(importedSource(file, imported[2]), entry[0]);
    }
  }
  return '';
}

/** The predicate's whole text: itself, its declaration when passed by name, and ONE level of every helper it calls. */
function predicateText(source: string, file: string | undefined, arg: string): string {
  const named = /^(?:[\w$]+\??\.)*([\w$]+)$/.exec(arg);
  const own = named !== null ? `${arg}\n${resolve(source, file, named[1])}` : arg;
  const helpers = [...new Set([...own.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)].map((call) => call[1]))]
    .filter((name) => !/^(if|for|while|switch|return|function|catch|typeof)$/.test(name));
  return [own, ...helpers.map((name) => resolve(source, file, name))].join('\n');
}

/** Every generic wait of one source whose predicate reads the owed screen — `<wait>(<predicate>)`. */
function handBuiltOwedWaits(raw: string, file?: string): Array<string> {
  const source = code(raw);
  const found: Array<string> = [];
  for (const match of source.matchAll(QUIET_WAIT)) {
    const open = (match.index ?? 0) + match[0].length - 1;
    const arg = argumentAt(source, open, PREDICATE_ARGUMENT[match[1]] ?? 0);
    if (OWED_SCREEN.test(predicateText(source, file, arg))) {
      found.push(`${match[1]}(${arg.replace(/\s+/g, ' ').slice(0, 80)})`);
    }
  }
  return found;
}

describe('a wait for the owed screen keeps the book of what it waits for — through the director (#215)', () => {
  it('the positive control: the return\'s two hand-built waits of the field are seen; the director\'s wait and a story\'s own gate are not', () => {
    // The field's form (`placementController.resumeYieldedStackOverQuietBoard` on e49de400bc), both of its waits.
    const field = [
      'const chainSettling = () => screenHandoffOwed({ignoreReasons: [\'animation\'], ownedReveal: workspaceClaimsRevealSource});',
      'void waitConsoleQuiet(chainSettling, {who: \'stack-return\', alive: () => stackYieldedToBoard(), maxMs: STACK_RETURN_MAX_MS});',
      'const settling = () => screenHandoffOwed({ignoreReasons: [\'animation\']});',
      'void waitConsoleQuiet(settling, {who: \'board-beat-settle\', alive: () => stackYieldedToBoard(), maxMs: STACK_RETURN_MAX_MS});',
    ].join('\n');
    expect(handBuiltOwedWaits(field)).to.have.length(2);
    // …inline, and over a landing alone.
    expect(handBuiltOwedWaits('void waitConsoleQuiet(() => remoteLandingOwed() || x(), {who: \'y\'});')).to.have.length(1);
    // The director's wait, a drain's own gate, a payout's own wait — none.
    expect(handBuiltOwedWaits('void waitScreenOwedQuiet(\'board-beat-settle\', handoff, {alive, maxMs: STACK_RETURN_MAX_MS});')).deep.eq([]);
    expect(handBuiltOwedWaits('const blocked = () => scaleStorySceneSettling() || readBlocked.value;\nvoid waitConsoleQuiet(blocked, {who: \'board-beat-drain\'});')).deep.eq([]);
    expect(handBuiltOwedWaits('await waitRewardPayoutQuiet({alive, who: \'board-card-bonus\'});')).deep.eq([]);
    // A sentence that names the form is not the form.
    expect(handBuiltOwedWaits('// waitConsoleQuiet(() => screenHandoffOwed())\nconst a = 1;')).deep.eq([]);
  });

  it('the positive control, the forms past the first one (the review\'s probe): each is seen — and their quiet twins are not', () => {
    const forms: Record<string, string> = {
      'a function declaration': 'function settling(): boolean {\n  return screenHandoffOwed({ignoreReasons: [\'animation\']});\n}\nvoid waitConsoleQuiet(settling, {who: \'board-beat-settle\'});',
      'an arrow calling a local helper': 'const owed = () => screenHandoffOwed({ignoreReasons: [\'animation\']});\nvoid waitConsoleQuiet(() => owed(), {who: \'board-beat-settle\'});',
      'a helper declared as a function': 'function owed(): boolean {\n  const x = 1;\n  return x > 0 && remoteLandingOwed();\n}\nvoid waitConsoleQuiet(() => owed() || other(), {who: \'y\'});',
      'a member of an object of the same file': 'const gates = {\n  settling: () => screenHandoffOwed(),\n};\nvoid waitConsoleQuiet(gates.settling, {who: \'y\'});',
      'a method shorthand': 'const gates = {\n  settling() {\n    return screenHandoffReasons().length > 0;\n  },\n};\nvoid waitConsoleQuiet(() => gates.settling(), {who: \'y\'});',
      'a ceiling poll over the owed screen': 'void untilCeiling({id: \'x\', owner: \'y\', what: \'z\', maxMs: 45000}, () => !screenHandoffOwed({ignoreReasons: [\'animation\']}));',
      'a ceiling poll through a helper': 'const quiet = () => !remoteLandingOwed();\nawait untilCeiling({id: \'x\', owner: \'y\', what: \'z\', maxMs: 1}, quiet, scope);',
    };
    for (const [form, source] of Object.entries(forms)) {
      expect(handBuiltOwedWaits(source), form).to.have.length(1);
    }
    // …and the same shapes over something else are not.
    expect(handBuiltOwedWaits('function settling(): boolean {\n  return boardStorySettling();\n}\nvoid waitConsoleQuiet(settling, {who: \'y\'});')).deep.eq([]);
    expect(handBuiltOwedWaits('void untilCeiling({id: \'x\', owner: \'y\', what: \'«remoteLandingOwed» named in a string\', maxMs: 1}, () => idle());')).deep.eq([]);
  });

  it('a predicate imported from a module of the tree is read through its export', () => {
    // Real modules of the tree, their predicates under other names: the director's (`screenHandoffOwed` reads
    // `screenHandoffReasons`), the landing's own.
    const file = path.join(TREE, 'console', 'someWaiter.ts');
    const source = 'import {remoteLandingOwed as landing, remoteLandingBehindScreen} from \'@/client/console/tilePlacement/consoleRemotePlacement\';\n' +
      'import {screenHandoffOwed as owedScreen} from \'@/client/console/screenHandoff\';\n' +
      'void waitConsoleQuiet(() => owedScreen(), {who: \'y\'});\n' +
      'void waitConsoleQuiet(landing, {who: \'z\'});\n' +
      'void waitConsoleQuiet(remoteLandingBehindScreen, {who: \'w\'});';
    expect(handBuiltOwedWaits(source, file), 'two of them read the owed screen; the third reads only whether the board is behind a screen')
      .deep.eq(['waitConsoleQuiet(() => owedScreen())', 'waitConsoleQuiet(landing)']);
  });

  it('no generic quiet-wait outside the director waits on the owed screen or on a foreign landing', () => {
    const offenders = files(TREE)
      .filter((file) => file !== DIRECTOR)
      .flatMap((file) => handBuiltOwedWaits(fs.readFileSync(file, 'utf8')).map((call) => `${path.relative(ROOT, file)}: ${call}`));
    expect(offenders, 'wait through `screenHandoff.waitScreenOwedQuiet` (it comes back to the board) or `waitScreenHandoff` (it takes the screen)')
      .deep.eq([]);
  });

  it('the director\'s non-taking wait reads whose time it is', () => {
    const director = code(fs.readFileSync(DIRECTOR, 'utf8'));
    const at = director.indexOf('export function waitScreenOwedQuiet(');
    expect(at, 'the director keeps its non-taking wait').to.be.greaterThan(-1);
    const body = director.slice(at, director.indexOf('\n}\n', at));
    expect(body, 'its clock stands on the player\'s time').to.include('heldByPlayer: () => screenHandoffHeldByPlayer(');
  });
});
