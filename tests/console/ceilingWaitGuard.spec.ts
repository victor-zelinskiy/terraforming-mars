import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A WAIT WHOSE ONLY WAY OUT IS A CEILING STANDS ON THE PRIMITIVE (`console/waitGraph/ceilingWait.ts`) — the owner's
 * field freeze of 2026-11-08 (Flooding: a lift waited for a pay-back whose commit waited for the lift; 8 s of a still
 * card) was such a wait, invisible to the wait graph. On the primitive a wait is a node for its life and a ceiling hit
 * is SAID (`[wait-graph] ceiling …`) — the worklist of hidden mutual waits the monkey and every e2e test harvest.
 *
 * Read off the console's source: ① `Promise.race(` (the commonest hand-rolled ceiling) never outside the primitive;
 * ② a `wait…` / `await…` helper whose body carries a ceiling (a timer, a bound, a budget) reaches the primitive — or one
 * of the shared waits already on it — or is listed in `ALLOW` with its reason. A row that stops being needed fails too.
 */
const ROOTS = ['src/client/console', 'src/client/components/console'].map((r) => path.resolve(r));
const PRIMITIVE = path.resolve('src/client/console/waitGraph/ceilingWait.ts');
/** Waits already on the primitive — a helper that delegates to one of them is covered. */
const ON_PRIMITIVE = /\b(beginCeilingWait|raceCeiling|untilCeiling|waitForBoardStage|waitConsoleQuiet|waitRewardPayoutQuiet|waitBoardSceneQuiet|waitBoardStoryQuiet|waitScreenHandoff|waitQuiet|awaitArrivingFace)(?:<[^>]*>)?\(/;
/**
 * What makes a body a CEILING: a timer, a bound, a budget, a frame count. A timer is an OWNED one since the coverage
 * phase of architecture v2 (`scope.after` / `scope.guarantee` / `scope.sleep`, `span`, the motion clock's three) — the
 * raw `setTimeout` stays in the list so a regression is still read as what it is.
 */
const CEILING = /\b(setTimeout|scheduleParliamentBeat|delayedCall|maxMs|budgetMs|maxFrames|cap)\b|\.(?:after|guarantee|sleep)\(|\b(?:span|motionBeat|motionNet|motionBeatGuarantee|motionNetGuarantee|motionSpan)\(|[A-Z_]+_MS\b/;

/** `file::helper` → why it is not on the primitive. */
const ALLOW: Readonly<Record<string, string>> = {
  'src/client/console/terraformedScene/terraformedScene.ts::waitUnskippable':
    'a fixed beat of the scene (the phrase the player may not skip) — a duration, not a wait for something that may never come',
  'src/client/console/tilePlacement/consoleRemotePlacement.ts::awaitWatchableBoard':
    'one painted frame before the first look (`whenPainted`, the kernel\'s own wait — its bound is the probe tick\'s fallback, so a ' +
    'page that does not paint goes on); the wait for the board that follows (`watchableBoardAfterTick`) stands on the primitive',
};

function files(dir: string): Array<string> {
  const out: Array<string> = [];
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      out.push(...files(p));
    } else if (/\.(ts|vue)$/.test(e.name)) {
      out.push(p);
    }
  }
  return out;
}

/** The body of the function / method whose declaration starts at `at` (brace matching from its first `{`). */
function bodyAt(src: string, at: number): string {
  const open = src.indexOf('{', at);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') {
      depth++;
    } else if (src[i] === '}') {
      depth--;
      if (depth === 0) {
        return src.slice(open, i + 1);
      }
    }
  }
  return src.slice(open);
}

const HELPER = /(?:^|\n)\s*(?:export\s+)?(?:async\s+)?(?:function\s+)?((?:wait|await)[A-Z]\w*)\s*(?:<[^>]*>)?\([^)]*\)\s*(?::\s*Promise<[^{]*>)?\s*\{/g;

describe('ceilingWaitGuard — a wait whose only way out is a ceiling stands on the primitive', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);
  const sources = new Map<string, string>();
  for (const root of ROOTS) {
    for (const f of files(root)) {
      sources.set(f, fs.readFileSync(f, 'utf8'));
    }
  }
  const rel = (f: string) => path.relative(path.resolve('.'), f).replace(/\\/g, '/');

  it('no `Promise.race(` outside the primitive', () => {
    const offenders = [...sources].filter(([f, s]) => f !== PRIMITIVE && /Promise\.race\(/.test(s.replace(/\/\/.*$/gm, ''))).map(([f]) => rel(f));
    expect(offenders, 'race through `raceCeiling` (console/waitGraph/ceilingWait.ts)').to.deep.eq([]);
  });

  /*
   * A WAIT WITH TWO LIMITS SAYS WHICH ONE ENDED IT (#25, 2026-12-02). A budget that runs from the last sign of the thing,
   * inside a hard bound: the node carries the hard bound, and the line named it for every wait its budget had ended
   * («did not come in 8000 ms» after 2.4 s). Read off the idiom itself, so a new wait of this kind is asked too.
   * WHAT IT CAN MISS: a wait that writes the same thing another way (other names, the limits in another order), and one
   * whose `.ceiling(` stands in a helper outside the function that has the limits. A function with the idiom and no
   * `.ceiling(` in it is taken for a wait that is no node. And it reads only that `endedByBudget` is passed, never
   * whether its arguments are right.
   */
  it('a wait whose budget restarts inside a hard bound says which of the two ended it (`endedByBudget`)', () => {
    const found: Array<string> = [];
    const silent: Array<string> = [];
    for (const [f, s] of sources) {
      for (const chunk of s.split(/^(?=(?:export )?(?:async )?function\*? )/m)) {
        if (!/deadline = Math\.min\(hard, Math\.max\(deadline, /.test(chunk)) {
          continue;
        }
        const says = [...chunk.matchAll(/\.ceiling\(/g)].map((m) => chunk.slice(m.index, chunk.indexOf(';', m.index)));
        if (says.length === 0) {
          continue; // (its own line, or none: not a node of the graph)
        }
        const name = `${rel(f)}::${/function\*? (\w+)/.exec(chunk)?.[1] ?? '?'}`;
        found.push(name);
        if (!says.every((call) => call.includes('endedByBudget('))) {
          silent.push(name);
        }
      }
    }
    expect(silent, 'pass `endedByBudget(budgetMs, stoodMs, {deadline, hard})` as the second argument of `ceiling()`').to.deep.eq([]);
    expect(found.length, `the idiom is still found where it stands: ${found.join(', ')}`).to.be.at.least(7);
  });

  /*
   * THE NODE's BOUND IS THE CEILING THE WAIT REALLY ARMS (2026-12-02, seen while landing the ceiling line). A wait that arms its
   * ceiling with `motionCeilingMs(X)` — scaled UP on a slower motion setting, never down — and gives its node the bare `X` tells the
   * graph a shorter bound than the one it keeps: the line says «did not come in X ms» after it waited longer, and the graph could
   * call a wait overdue that its own ceiling had not yet ended. Read in each function: a node's `maxMs: X` beside a
   * `motionCeilingMs(X)` of the same name. WHAT IT CAN MISS: the bound written another way (a renamed copy, an expression).
   */
  it('a wait whose ceiling is `motionCeilingMs(X)` gives its node the same bound, never the bare `X`', () => {
    const bare: Array<string> = [];
    for (const [f, s] of sources) {
      for (const chunk of s.split(/^(?=(?:export )?(?:async )?function\*? )/m)) {
        for (const node of chunk.matchAll(/beginCeilingWait\(\{[^}]*?\bmaxMs(?::\s*([A-Za-z_]\w*))?\s*[,}]/g)) {
          const name = node[1] ?? 'maxMs';
          if (new RegExp(`motionCeilingMs\\(${name}\\)`).test(chunk)) {
            bare.push(`${rel(f)}::${/function\*? (\w+)/.exec(chunk)?.[1] ?? '?'} (maxMs: ${name})`);
          }
        }
      }
    }
    expect(bare, 'give the node `maxMs: motionCeilingMs(X)`, the bound its ceiling really keeps').to.deep.eq([]);
  });

  it('every ceiling-bearing wait helper reaches the primitive (or is ALLOWed with its reason); no stale ALLOW row', () => {
    const offenders: Array<string> = [];
    const seen = new Set<string>();
    for (const [f, s] of sources) {
      if (f === PRIMITIVE || /[\\/]waitGraph[\\/]/.test(f)) {
        continue;
      }
      for (const m of s.matchAll(HELPER)) {
        const key = `${rel(f)}::${m[1]}`;
        const body = bodyAt(s, m.index ?? 0);
        if (!CEILING.test(body)) {
          continue;
        }
        if (ON_PRIMITIVE.test(body)) {
          continue;
        }
        seen.add(key);
        if (ALLOW[key] === undefined) {
          offenders.push(key);
        }
      }
    }
    expect(offenders, 'put the ceiling on `beginCeilingWait` / `raceCeiling`, or list it in ALLOW with its reason').to.deep.eq([]);
    expect(Object.keys(ALLOW).filter((k) => !seen.has(k)), 'ALLOW rows no longer needed').to.deep.eq([]);
  });
});
