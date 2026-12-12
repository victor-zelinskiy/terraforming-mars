import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE WAIT GRAPH's LAW (Э4 — docs/claude/console/wait-graph.md): a wait is in the graph BY CONSTRUCTION.
 *
 * A module that exports a reactive FLOW state (a `live:` / `active:` flag — a run that something waits on, the shape
 * every flow-internal freeze of the inventory had: R4 the sitting's run, R5 the walk, R6 the trade) must enter the graph
 * either by its own source (`registerWaitSource`) or by an animation hold (every hold is a node through the registry —
 * `waitGraphSources.holdWaitNodes`, with its ceiling and its owner's `expire`). A module that does neither is listed
 * below WITH ITS REASON (a pick the player drives, a store whose flow's hold lives in its sibling) — a new one fails here
 * until it declares itself or states why it never waits.
 */
const CONSOLE = path.resolve(__dirname, '../../src/client/console');

/** Flow-state modules that declare nothing, and why that is honest. */
const EXEMPT: Readonly<Record<string, string>> = {
  'cardDiscard/cardDiscardState.ts': 'the store of `consoleCardDiscard.ts`, whose transaction holds `card-discard` (in the graph)',
  'colonyTrade/colonyTrackMove.ts': 'a marker glide of the trade — the trade run (`flow:colony-trade`) bounds it',
  'colonyTrade/colonyTrackRaise.ts': 'the raise of every colony track — its wave is the run (`scene:colony-track-raise`) and waits only in a ceiling wait (`colony-track:wave-idle`, a node of the graph); «owed and not on stage» never outlives a flush (the seed and the play are ONE synchronous call), so the hold that read it could not be raised and was removed',
  'consoleActionCommit.ts': 'the commit motion of a composer — its rail halves hold `action-commit-rail*` (in the graph)',
  'consoleColoniesModel.ts': 'UI state of the colonies section (focus, berth) — no run, nothing ends it',
  'consoleHandPick.ts': 'a pick the PLAYER drives — the wait is the player\'s, honest and unbounded',
  'consolePlayPick.ts': 'a pick the PLAYER drives — the wait is the player\'s',
  'consoleRepeatPick.ts': 'a pick the PLAYER drives — the wait is the player\'s',
  'deckPick/preludePlayChain.ts': 'a chain of the player\'s prelude plays — each play is its own composer / hero (holds in the graph)',
  'finalGreenery/finalGreenerySession.ts': 'the finale SESSION — the server decides its end; each pick is the player\'s',
  'hydroFlow/deltaBlockadeEntry.ts': 'an entry record of the Hydronetwork flow — its ceremony holds `hydro-ceremony` (in the graph)',
  'hydroFlow/deltaEspionageEntry.ts': 'an entry record of the Hydronetwork flow — its ceremony holds `hydro-ceremony` (in the graph)',
  'hydroFlow/deltaRewardEntry.ts': 'an entry record of the Hydronetwork flow — its ceremony holds `hydro-ceremony` (in the graph)',
  'loadingScreenState.ts': 'the boot / loading screen — before any game, no prompt to wait on',
  'played/playedCardReturn.ts': 'a card-return motion of the played hero — the hero holds `played-hero` (in the graph)',
};

function walk(dir: string, out: Array<string> = []): Array<string> {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(p, out);
    } else if (entry.name.endsWith('.ts')) {
      out.push(p);
    }
  }
  return out;
}

function flowModules(): Array<{rel: string, declared: boolean}> {
  const out: Array<{rel: string, declared: boolean}> = [];
  for (const file of walk(CONSOLE)) {
    const src = fs.readFileSync(file, 'utf8');
    if (!/export const \w+ = reactive/.test(src) || !/^\s+(live|active):\s*(false|true)/m.test(src)) {
      continue;
    }
    out.push({
      rel: path.relative(CONSOLE, file).split(path.sep).join('/'),
      declared: /registerWaitSource\(|beginAnimationHold\(|registerAnimationHoldSupplier\(|holdAnimationWhile\(/.test(src),
    });
  }
  return out;
}

describe('the wait graph law — a flow is in the graph by construction', () => {
  it('every flow-state module declares itself (a wait source or a hold) or states why it never waits', () => {
    const undeclared = flowModules().filter((m) => !m.declared && EXEMPT[m.rel] === undefined).map((m) => m.rel);
    expect(undeclared, 'declare the run (`registerWaitSource` / a hold with `expire`) or add it to EXEMPT with its reason').to.deep.eq([]);
  });

  it('the exemptions are live — an exempt module that now declares itself (or is gone) leaves the list', () => {
    const modules = new Map(flowModules().map((m) => [m.rel, m.declared]));
    const stale = Object.keys(EXEMPT).filter((rel) => modules.get(rel) !== false);
    expect(stale).to.deep.eq([]);
  });

  it('reads a real corpus (anti-vacuous): the declared flows are found — the rally, the walk, the chairmanship, the trade', () => {
    const declared = flowModules().filter((m) => m.declared).map((m) => m.rel);
    expect(declared).to.include.members(['parliament/neutralRally.ts', 'parliament/agendaWalk.ts', 'parliament/consoleChairmanQuest.ts', 'colonyTrade/consoleColonyTrade.ts']);
    expect(declared.length).to.be.greaterThan(15);
  });

  it('the registries enter by construction — holds, ledger stories and the park are sources of the graph', () => {
    const src = fs.readFileSync(path.join(CONSOLE, 'waitGraph/waitGraphSources.ts'), 'utf8');
    for (const name of ['holds', 'stories', 'park']) {
      expect(src, name).to.contain(`registerWaitSource('${name}'`);
    }
    // The shell's own source and the registries are registered by the SUPERVISOR (architecture v2 · S1 — it was a method of the shell).
    const supervisor = fs.readFileSync(path.join(CONSOLE, 'supervisor/supervisorController.ts'), 'utf8');
    expect(supervisor).to.contain('registerWaitSource(\'shell\'');
    expect(supervisor).to.contain('...registerConstructionWaitSources()');
  });
});

/*
 * A WAIT ON A REACTIVE CONDITION IS A NODE OF THE GRAPH (FREEZE ZERO, stage 3 — PLAN § 8: «the wait graph sees 100 % of
 * waits — no reactive wait outside it»).
 *
 * A `watch` that STOPS ITSELF from inside its own callback is not a reaction — it is a WAIT: «go on when this becomes
 * true». Nothing bounds it by itself (a condition that never comes true keeps the waiter for the scope's life) and no
 * judge sees it (it is no hold, no timer, no row of the wait table). So every such watcher — and every `new Promise`
 * whose executor arms a `watch` — stands in sight of its bound: a ceiling wait of the graph (`beginCeilingWait`), a
 * kernel wait / guarantee of its scope, or the scene director's bounded reveal hold. The window is the code around it:
 * a bound declared a screen away is a bound nobody reads together with the wait.
 */
const CLIENT = path.resolve(__dirname, '../../src/client');
const FRAMEWORK = /\/console\/(?:kernel|session)\//;
/** What counts as the wait's bound, declared beside it. */
const WAIT_BOUND = /\bbeginCeilingWait\(|\.guarantee\(|\.wait\(|\bdeferSceneReveal\(/;
/** How far around the watcher its bound may stand (lines above · lines below the end of the call). */
const SIGHT_ABOVE = 45;
const SIGHT_BELOW = 20;

function* clientSources(dir: string): Generator<string> {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* clientSources(full);
    } else if (/\.(?:ts|vue)$/.test(entry.name)) {
      yield full;
    }
  }
}

/** The end of the call that opens at `open` (its matching parenthesis). */
function callEnd(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '(') {
      depth++;
    } else if (text[i] === ')') {
      depth--;
      if (depth === 0) {
        return i;
      }
    }
  }
  return text.length;
}

type ReactiveWait = {rel: string, line: number, kind: 'one-shot watcher' | 'a promise over a watcher', bounded: boolean};

function reactiveWaits(): Array<ReactiveWait> {
  const out: Array<ReactiveWait> = [];
  for (const file of clientSources(CLIENT)) {
    const rel = path.relative(CLIENT, file).split(path.sep).join('/');
    if (FRAMEWORK.test(`/${rel}`)) {
      continue;
    }
    const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    const lines = text.split('\n');
    const sight = (from: number, to: number): string => {
      const first = Math.max(0, text.slice(0, from).split('\n').length - 1 - SIGHT_ABOVE);
      const last = Math.min(lines.length, text.slice(0, to).split('\n').length + SIGHT_BELOW);
      return lines.slice(first, last).join('\n');
    };
    const seen = new Set<number>();
    // ① a watcher that stops itself from inside its own callback.
    for (const m of text.matchAll(/\b(?:const|let)\s+(\w+)(?::\s*WatchStopHandle)?\s*=\s*watch(?:Effect)?\(/g)) {
      const open = m.index + m[0].length - 1;
      const end = callEnd(text, open);
      if (new RegExp(`\\b${m[1]}\\(\\)`).test(text.slice(open, end + 1))) {
        seen.add(m.index);
        out.push({rel, line: text.slice(0, m.index).split('\n').length, kind: 'one-shot watcher', bounded: WAIT_BOUND.test(sight(m.index, end))});
      }
    }
    // ② a promise whose executor arms a watcher (the holder idiom: `h.stop = watch(…)`).
    for (const m of text.matchAll(/new Promise(?:<[^>]*>)?\(/g)) {
      const open = m.index + m[0].length - 1;
      const end = callEnd(text, open);
      const body = text.slice(open, end + 1);
      const inner = /\bwatch(?:Effect)?\(/.exec(body);
      if (inner === null || [...seen].some((at) => at > m.index && at < end)) {
        continue;
      }
      out.push({rel, line: text.slice(0, m.index).split('\n').length, kind: 'a promise over a watcher', bounded: WAIT_BOUND.test(sight(m.index, end))});
    }
  }
  return out;
}

describe('the wait graph law — a wait on a reactive condition is a node of the graph', () => {
  it('every one-shot watcher and every promise over a watcher stands in sight of its bound', () => {
    const outside = reactiveWaits().filter((w) => !w.bounded).map((w) => `${w.rel}:${w.line} — ${w.kind}`);
    expect(outside, 'give the wait its bound beside it: `beginCeilingWait({id, owner, what, maxMs})` + the scope\'s `guarantee`, or a kernel `scope.wait(…, {bound})`').to.deep.eq([]);
  });

  // (The scale beats stood here until the one wait of the board's stories took theirs onto the kernel — `boardStoryStage.ts`.)
  it('reads a real corpus (anti-vacuous): the waits of the sitting\'s draw, the Parliament\'s leave, the shell and the deck pick are found', () => {
    const found = reactiveWaits().map((w) => w.rel);
    expect(found).to.include.members([
      'console/parliament/consoleParliamentFlow.ts', 'console/parliament/parliamentDraw.ts', 'console/shell/wiringController.ts',
      'components/console/deckPick/ConsoleDeckPick.vue', 'console/scaleSwing/scaleSwingDirector.ts',
    ]);
    expect(found.length).to.be.greaterThan(6);
  });
});

/*
 * A PRIMITIVE KEEPS ITS OWN NAME (FREEZE ZERO, stage 3 — «six guards of eight detect by NAME»). Every guard of the
 * waits reads its source by the names of the primitives: `watch(`, `nextTick(`, `until(`, `.wait(`. One renamed import
 * takes a wait out of all of them at once: `watch as vueWatch` hid the two waits of the colonies' landings from the
 * law above — with no owner and no bound, under a flag that keeps the colonies' screen without input. So a name of a
 * framework is never given another one: not in an import, not through a namespace, not held in a variable.
 */
const FRAMEWORKS = /^(?:vue|gsap|@vueuse\/.+|xstate|@\/client\/console\/(?:kernel|session|waitGraph)\/.+)$/;
const HELD = /\b(?:const|let|var)\s+\w+\s*=\s*(watch|watchEffect|watchPostEffect|watchSyncEffect|nextTick|setTimeout|setInterval|requestAnimationFrame|queueMicrotask)\s*(?:;|\n)/g;

/** Every place in `text` where a framework's name is given another one (pure — the control below plants each). */
function renamedPrimitives(text: string): Array<string> {
  const out: Array<string> = [];
  for (const imported of text.matchAll(/import\s+(type\s+)?(?:\w+\s*,\s*)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    if (imported[1] !== undefined || !FRAMEWORKS.test(imported[3])) {
      continue;
    }
    for (const part of imported[2].split(',')) {
      const renamed = /^\s*(\w+)\s+as\s+(\w+)\s*$/.exec(part.replace(/\/\/.*$/gm, ''));
      if (renamed !== null) { // (a type of its own — `type X as Y` — is no primitive)
        out.push(`${renamed[1]} as ${renamed[2]} (${imported[3]})`);
      }
    }
  }
  for (const imported of text.matchAll(/import\s*(?:\w+\s*,\s*)?\*\s*as\s+(\w+)\s*from\s*['"]([^'"]+)['"]/g)) {
    if (FRAMEWORKS.test(imported[2])) {
      out.push(`* as ${imported[1]} (${imported[2]})`);
    }
  }
  for (const held of text.matchAll(HELD)) {
    out.push(held[0].trim());
  }
  return out;
}

describe('the wait graph law — a primitive keeps its own name, or no guard that reads names sees it', () => {
  it('no framework\'s name is given another one anywhere in the client', () => {
    const renamed: Array<string> = [];
    let read = 0;
    for (const file of clientSources(CLIENT)) {
      read++;
      const rel = path.relative(CLIENT, file).split(path.sep).join('/');
      renamed.push(...renamedPrimitives(fs.readFileSync(file, 'utf8')).map((what) => `${rel} — ${what}`));
    }
    expect(read, 'it reads the whole client').to.be.greaterThan(1_000);
    expect(renamed, 'import it by its own name (rename what it collides with)').to.deep.eq([]);
  });

  it('control — every form of another name is seen, and an honest import is not', () => {
    expect(renamedPrimitives('import {computed, nextTick as vueNextTick, ref, watch as vueWatch} from \'vue\';'))
      .to.deep.eq(['nextTick as vueNextTick (vue)', 'watch as vueWatch (vue)']);
    expect(renamedPrimitives('import {\n  ref,\n  watch as w, // why\n} from "vue";')).to.deep.eq(['watch as w (vue)']);
    expect(renamedPrimitives('import {until as kernelUntil} from \'@/client/console/kernel/flowScope\';')).to.have.length(1);
    expect(renamedPrimitives('import * as Vue from \'vue\';')).to.deep.eq(['* as Vue (vue)']);
    expect(renamedPrimitives('import Vue, * as All from \'vue\';')).to.deep.eq(['* as All (vue)']);
    expect(renamedPrimitives('const later = setTimeout;\n')).to.deep.eq(['const later = setTimeout;']);
    expect(renamedPrimitives('const stop = watch(() => a.value, look);\nconst t = setTimeout(look, 5);')).to.deep.eq([]);
    expect(renamedPrimitives('import type {Ref as VueRef} from \'vue\';\nimport {type Ref as R, ref} from \'vue\';')).to.deep.eq([]);
    expect(renamedPrimitives('import {watch} from \'vue\';\nimport {cost as price} from \'@/client/cards\';')).to.deep.eq([]);
  });
});
