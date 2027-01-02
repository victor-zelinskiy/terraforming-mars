import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A CACHE READS NO PLAIN STATE (invariant 17). A `computed` — and the source of a `watch` — is asked again at a REACTIVE edge and never else: a
 * module's own `let`, Set or Map read inside it moves with no edge, and whoever happened to read at the wrong moment keeps that answer for good.
 *
 * Paid for twice in one place. The reveal's follow-up hold was a plain `let`, written right AFTER the last card was marked taken: a read between the
 * two lines cached «no batch» and the closing step of a trade stood with an A that opened nothing (2026-11-03 and 2026-12-29 — the first time the
 * reader was moved away, and the hold stayed as it was). The chairman quest's bar cached «not stalled» over a run that had been cut.
 *
 * WHAT THIS GUARD READS: every exported function of a client module that answers out of plain state some function of that module CHANGES, called by
 * name inside a `computed(` or a `watch(` source anywhere in the client. The cure is a `shallowRef` / `shallowReactive`; a row below is for a value
 * that cannot go stale, and says what re-asks the cache. A reader reached through a second module is out of this scan's sight — the hold registry's
 * suppliers and the serving owner are checked at run time instead (`reactivityWitness.ts`, `serving-owner:latch`).
 */

const ROOT = path.join(__dirname, '..', '..', 'src', 'client');

/** `<module>#<state>` → what re-asks the cache. «Written first» is a fact of the module's own order: the plain write stands BEFORE the edge named. */
const EXPLAINED: Readonly<Record<string, string>> = {
  'cards/ClientCardManifest.ts#cards': 'filled at import, before anything is mounted',
  'components/presentation/animationHold.ts#suppliers': 'the registry\'s own epoch, and every supplier is declared to the reactivity witness',
  'components/presentation/presentationFlow.ts#flowHoldSupplier': 'registered once, at the import of the notification state',
  'console/boardBeatPark.ts#coverReasonsProbe': 'registered at the shell\'s set-up; the watches that ask are opened by a story, later',
  'console/boardBeatPark.ts#playerAskedProbe': 'registered at the shell\'s set-up; the watches that ask are opened by a story, later',
  'console/boardBeatPark.ts#storyWaiterProbe': 'registered at the shell\'s set-up; the watches that ask are opened by a story, later',
  'console/cardDiscard/consoleCardDiscard.ts#armed': 'written first: the transaction\'s phase follows in the same function, up and down',
  'console/consoleWorkspaceStack.ts#anchorDead': 'registered at the shell\'s set-up and asked only of frames: a frame\'s arrival is the edge',
  'console/consoleWorkspaceStack.ts#frameRuntimes': 'written first: `lifetimesEpoch` moves after the map, and the readers name it',
  'console/consoleWorkspaceStack.ts#offStageAnchorDead': 'registered at the shell\'s set-up and asked only of frames: a frame\'s arrival is the edge',
  'console/consoleWorkspaceStack.ts#taskSetAside': 'registered by the router\'s set-up; what it reads is reactive',
  'console/embedZoneRegistry.ts#zones': 'written first: `registry.epoch` moves after the set, and every reader names it',
  'console/loadingScreenState.ts#epoch': 'a button\'s verb, called on the press and not while the button is computed',
  'console/resourceTransfer/consoleResourceTransfer.ts#playersScreenProbe': 'registered at the shell\'s set-up; the watches that ask are opened by a story, later',
  'console/startFirstActionRail.ts#seeded': 'written first on the way up; on the way down the phase answers before it is read',
  'console/workspaceConclusionOwe.ts#port': 'registered at the shell\'s set-up, before a debt can be owed',
  'console/workspaceConclusionOwe.ts#runs': 'written first: `epoch` moves after the map, and the readers name it',
  'diagnostics/diagnosticsContext.ts#current': 'asked anew at each opening of the report, and only whether the game has a seat',
};

function filesOf(dir: string): Array<string> {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const at = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return filesOf(at);
    }
    return /\.(?:ts|vue)$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [at] : [];
  });
}

/** The code without its comments and the words of its strings, line for line. */
function codeOf(source: string): string {
  return source.replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, '')).replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, '\'\'');
}

const changed = (name: string): RegExp => new RegExp(`(?<![\\w.])${name}\\s*(?:=[^=>]|\\+\\+|--|[-+]=|\\.(?:set|add|delete|clear)\\()`);
const readsIt = (name: string): RegExp => new RegExp(`(?<![\\w.])${name}\\b(?!\\s*(?:=[^=>]|\\+\\+|--|[-+]=|:))`);

type Fn = {exported: boolean, body: string};

function functionsOf(code: string): Map<string, Fn> {
  const out = new Map<string, Fn>();
  for (const m of code.matchAll(/^(export )?(?:async )?function (\w+)[^\n]*\n([\s\S]*?)^\}/gm)) {
    out.set(m[2], {exported: m[1] !== undefined, body: m[3]});
  }
  return out;
}

/** The exported functions of a module whose ANSWER comes out of plain state the module changes → the state each reads. */
export function plainReadersOf(source: string): Map<string, ReadonlyArray<string>> {
  const code = codeOf(source);
  const fns = functionsOf(code);
  const bodies = [...fns.values()].map((fn) => fn.body).join('\n');
  const plain = [
    ...[...code.matchAll(/^let (\w+)/gm)].map((m) => m[1]),
    ...[...code.matchAll(/^(?:export )?const (\w+)(?::[^=\n]+)? = new (?:Map|Set)\b/gm)].map((m) => m[1]),
  ].filter((name) => changed(name).test(bodies));
  const readers = new Map<string, ReadonlyArray<string>>();
  for (const [name, fn] of fns) {
    const read = plain.filter((one) => readsIt(one).test(fn.body) && !changed(one).test(fn.body));
    if (read.length > 0) {
      readers.set(name, read);
    }
  }
  // …and whoever answers with such a reader's word.
  for (let grew = true; grew;) {
    grew = false;
    for (const [name, fn] of fns) {
      const said = readers.has(name) ? undefined : [...readers].find(([reader]) => new RegExp(`\\breturn\\b[^;]*(?<![\\w.])${reader}\\b`).test(fn.body));
      if (said !== undefined) {
        readers.set(name, said[1]);
        grew = true;
      }
    }
  }
  return new Map([...readers].filter(([name]) => fns.get(name)?.exported === true));
}

/** What the caches of a file ask: the whole body of a `computed(`, the first argument of a `watch(`. */
export function cachedReadsOf(source: string): ReadonlyArray<string> {
  const code = codeOf(source);
  return [...code.matchAll(/(?<![\w.])(computed|watch)\b(?:<[^()]*>)?\(/g)].map((m) => {
    const from = m.index + m[0].length;
    let depth = 1;
    let at = from;
    for (; at < code.length && depth > 0; at++) {
      const c = code[at];
      depth += '([{'.includes(c) ? 1 : ')]}'.includes(c) ? -1 : 0;
      if (m[1] === 'watch' && depth === 1 && c === ',') {
        break;
      }
    }
    return code.slice(from, at);
  });
}

describe('a cache reads no plain state', () => {
  it('the scan sees both faults it was written after, and passes their cures', () => {
    const hold = (decl: string, read: string) => `${decl}
export function holdIt(id: number): void {
  ${read} = id;
}
function held(id: number): boolean {
  return ${read} === id;
}
export function current(): boolean {
  return events.some((e) => held(e.id));
}
`;
    expect([...plainReadersOf(hold('let holdId: number | undefined;', 'holdId')).keys()]).to.deep.eq(['current']);
    expect([...plainReadersOf(hold('const holdId = shallowRef<number | undefined>(undefined);', 'holdId.value')).keys()]).to.deep.eq([]);
    expect([...plainReadersOf('const NAMES = new Set([1]);\nexport function known(n: number): boolean {\n  return NAMES.has(n);\n}\n').keys()], 'a constant is no state')
      .to.deep.eq([]);
    expect(cachedReadsOf('const a = computed(() => current());\nwatch(() => b(), (v) => c(v));')).to.deep.eq(['() => current())', '() => b()']);
  });

  it('plain state read inside a computed / a watch source is made a ref, or says why it cannot go stale', () => {
    const files = filesOf(ROOT).map((at) => ({at: path.relative(ROOT, at).replace(/\\/g, '/'), source: fs.readFileSync(at, 'utf8')}));
    const readers = new Map<string, {at: string, state: ReadonlyArray<string>}>();
    for (const file of files.filter((one) => one.at.endsWith('.ts'))) {
      for (const [name, state] of plainReadersOf(file.source)) {
        readers.set(name, {at: file.at, state});
      }
    }
    const found = new Map<string, Set<string>>();
    for (const file of files) {
      for (const [, name] of cachedReadsOf(file.source).join('\n').matchAll(/(?<![\w.])(\w+)\b/g)) {
        const reader = readers.get(name);
        for (const state of reader?.state ?? []) {
          const key = `${reader?.at}#${state}`;
          found.set(key, (found.get(key) ?? new Set()).add(`${name} ← ${file.at}`));
        }
      }
    }
    const unexplained = [...found].filter(([key]) => EXPLAINED[key] === undefined).map(([key, by]) => `${key}: ${[...by].join(', ')}`);
    expect(unexplained, 'make the state a shallowRef / shallowReactive, or say here what re-asks the cache').to.deep.eq([]);
    expect(Object.keys(EXPLAINED).filter((key) => !found.has(key)), 'a row whose state is read by no cache any more').to.deep.eq([]);
  });
});
