import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {WAIT_KINDS, WaitKind, WaitSite, waitCensus, waitSitesOf} from './waitCensus';

/*
 * THE WAIT CENSUS — every wait of the console client COUNTED, by its construct (FREEZE ZERO, stage 3 — PLAN § 8: «the
 * wait graph sees 100 % of waits — no reactive wait outside it»).
 *
 * That exit clause could not be stated: every guard of the waits so far finds them by a NAME (`watch(`,
 * `beginCeilingWait(`, `probeTick(poll)`) or by one idiom, so none of them knows how many waits there ARE. This one does.
 * It reads the syntax tree of every script under the console's trees (`src/client/console`, `components/console`,
 * `components/presentation`; a `.vue` by its `<script>`) and counts the four constructs a wait is made of, whatever
 * they are called (the detector and its exact rules: `waitCensus.ts`):
 *  · a PROMISE made by hand (`new Promise(…)`);
 *  · a LOOP that awaits;
 *  · a function that SCHEDULES ITSELF again (it hands itself to a timer, a frame, a scope's `after`, a `.then`);
 *  · a ONE-SHOT WATCHER (it stops itself from its own callback, is armed `{once: true}`, or is armed inside a promise).
 * That count is the DENOMINATOR. Each site is then one of three things:
 *  · IN THE KERNEL — a kernel wait or bound stands with it: it is an argument of one, or it (or the function it stands
 *    in) calls `.wait` / `.guarantee` / `.note` / `.everyFrame`, a kernel target (`until`, `polled`, …), a ceiling wait
 *    (`beginCeilingWait`, `raceCeiling`, `untilCeiling`), `awaitArrivingFace` or `deferSceneReveal` — or one of the
 *    idioms read narrowly (a scope's `.sleep` where the site makes it, a helper in its own module, a one-call wrapper, a
 *    settler in the owner's `.defer`, a re-arm on a scope's `.after` / `.afterFrame`: `IDIOMS` below, with the forms
 *    beside them that stood for ever and are refused);
 *  · EXEMPT — a row of `waitCensusBaseline.json`, keyed `<path>#<owner>#<kind>#<n>` (never a line number: an edit above
 *    it moves nothing), WITH ITS REASON;
 *  · OPEN — anything else: red, with its key and its kind.
 *
 * THE BASELINE ONLY FALLS. A new open site is red: put it on the kernel (`scope.wait(until(what, read), {bound})`, a
 * `guarantee` beside it) or write its row with an honest reason. A row whose site is gone, or now stands in the kernel,
 * is red too — take the row out (`WAIT_CENSUS_BASELINE=lower` takes out every such row, and never adds one). The first
 * census wrote every open site as «not yet classified — stage 3 worklist»: those rows ARE the worklist, and the clause
 * holds when no row of that reason is left.
 *
 * It complements the other guards of the waits, it does not repeat them: `waitGraphLaw` judges whether a one-shot
 * watcher has its bound IN SIGHT, `ceilingPollRatchet` judges the SHAPES of hand-written polls, `kernelCoverage` counts
 * raw timers and frames. The census asks one question — «is it in the kernel?» — and knows how many times it asked.
 */
const BASELINE = path.join(__dirname, 'waitCensusBaseline.json');
const WORKLIST = 'not yet classified — stage 3 worklist';
const PLANTED = 'src/client/console/planted.ts';

/** One site of each kind, OPEN — the form the field writes. */
const OPEN_FORMS: Readonly<Record<WaitKind, string>> = {
  'promise': `
export function later(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 10));
}`,
  'loop-await': `
export async function drain(): Promise<void> {
  while (busy()) {
    await nextPaintedFrame();
  }
}`,
  'self-rearm': `
export function seek(): void {
  const look = (): void => {
    if (!found()) {
      probeTick(look);
    }
  };
  look();
}`,
  'one-shot-watch': `
import {watch} from 'vue';
export function whenReady(go: () => void): void {
  const stop = watch(() => ready.value, (now) => {
    if (now) {
      stop();
      go();
    }
  });
}`,
};

/** …and the same waits wrapped in a kernel wait. */
const KERNEL_FORMS: Readonly<Record<WaitKind, string>> = {
  'promise': `
import {settled} from '@/client/console/kernel/flowScope';
export async function later(scope: FlowScope): Promise<void> {
  await scope.wait(settled('a beat', new Promise((resolve) => setTimeout(resolve, 10))), {bound: {ms: 100}});
}`,
  'loop-await': `
import {until} from '@/client/console/kernel/flowScope';
export async function drain(scope: FlowScope): Promise<void> {
  while (busy()) {
    await scope.wait(until('a free lane', () => free()), {bound: {ms: 500}});
  }
}`,
  'self-rearm': `
import {settled} from '@/client/console/kernel/flowScope';
export async function seek(scope: FlowScope): Promise<void> {
  await scope.wait(settled('the seat', new Promise<void>((resolve) => {
    const look = (): void => {
      if (found()) {
        resolve();
      } else {
        probeTick(look);
      }
    };
    look();
  })), {bound: {ms: 500}});
}`,
  'one-shot-watch': `
import {watch} from 'vue';
import {settled} from '@/client/console/kernel/flowScope';
export async function whenReady(scope: FlowScope): Promise<void> {
  await scope.wait(settled('ready', new Promise<void>((resolve) => {
    const stop = watch(() => ready.value, (now) => {
      if (now) {
        stop();
        resolve();
      }
    });
  })), {bound: {ms: 500}});
}`,
};

/** A one-shot watcher under another name, or in another form — still one. */
const ONE_SHOT_OTHERWISE: ReadonlyArray<string> = [
  // The alias trick that hid the colonies' landings from the name-readers (`watch as vueWatch`).
  'import {watch as w} from \'vue\';\nexport function f(): void {\n  const stop = w(() => a.value, (v) => {\n    if (v) {\n      stop();\n    }\n  });\n}',
  'import * as Vue from \'vue\';\nexport function f(): void {\n  const stop = Vue.watch(() => a.value, () => stop());\n}',
  'import {watch} from \'vue\';\nconst look = watch;\nexport function f(): void {\n  const stop = look(() => a.value, () => stop());\n}',
  'import {watchEffect} from \'vue\';\nexport function f(): void {\n  let stop: (() => void) | undefined;\n  stop = watchEffect(() => {\n    if (a.value) {\n      stop?.();\n    }\n  });\n}',
  'import {watch} from \'vue\';\nexport function f(h: {stop?: () => void}): void {\n  h.stop = watch(() => a.value, () => h.stop?.());\n}',
  'import {watch} from \'vue\';\nexport function f(): void {\n  watch(() => a.value, () => go(), {once: true});\n}',
  // Through a local function the callback calls.
  'import {watch} from \'vue\';\nexport function f(): void {\n  const finish = (): void => {\n    stop();\n    go();\n  };\n  const stop = watch(() => a.value, (v) => {\n    if (v) {\n      finish();\n    }\n  });\n}',
];

/** …and nothing here is a wait. */
const NOT_A_WAIT: ReadonlyArray<string> = [
  'import {watch} from \'vue\';\nexport function f(): void {\n  watch(() => a.value, (v) => apply(v));\n}',
  'function watch(a: unknown, b: () => void): () => void {\n  return b;\n}\nexport function f(): void {\n  const stop = watch(x, () => stop());\n}',
  'function walk(node: Tree): void {\n  node.children.forEach(walk);\n  node.children.forEach((child) => walk(child));\n}',
  'function onEnd(): void {\n  el.removeEventListener(\'transitionend\', onEnd);\n  done();\n}',
  'const endRun = (): void => {\n  runs.delete(endRun);\n  if (pause.owes(endRun)) {\n    pause.drop();\n  }\n};',
  'export function each(): void {\n  for (const card of cards) {\n    show(card);\n  }\n}',
  'export async function each(): Promise<void> {\n  for (const card of await list()) {\n    show(card);\n  }\n}',
  'export function each(): void {\n  for (const card of cards) {\n    void (async () => {\n      await fly(card);\n    })();\n  }\n}',
];

/**
 * The kernel's IDIOMS the census reads — and the forms beside them it must refuse: each refusal is a wait that stood for
 * ever in the field (stage 3, wave D) while it looked like one of them.
 */
const SESSION_WAITS = 'src/client/console/session/sessionWaits.ts';
const MOTION_SPAN = '\nfunction motionBeatGuarantee(ms: number, what: string, release: () => void): void {\n  if (ms > 0) {\n    owner.guarantee(ms, what, release);\n  }\n}\n' +
  'export function motionSpan(ms: number): Promise<void> {\n  return new Promise<void>((resolve) => {\n    motionBeatGuarantee(ms, \'a span\', resolve);\n  });\n}';
const SPAN = 'import {motionSpan} from \'@/client/console/session/sessionWaits\';\nfunction gap(ms: number): Promise<void> {\n  return motionSpan(ms);\n}\n';
const IDIOMS: ReadonlyArray<{what: string, rel?: string, source: string, kernel: string | undefined}> = [
  {what: 'a kernel helper called in its own module is that helper', rel: SESSION_WAITS, source: MOTION_SPAN, kernel: 'motionBeatGuarantee'},
  {what: '…and only there: the same name elsewhere is nobody\'s', source: MOTION_SPAN, kernel: undefined},
  {what: 'a function that only waits on the kernel stands for its wait', source: `${SPAN}export async function walk(): Promise<void> {\n  while (more()) {\n    await gap(10);\n  }\n}`,
    kernel: 'motionSpan (through gap)'},
  {what: '…one step, never a chain', source: `${SPAN}function gap2(ms: number): Promise<void> {\n  return gap(ms);\n}\n` +
    'export async function walk(): Promise<void> {\n  while (more()) {\n    await gap2(10);\n  }\n}', kernel: undefined},
  {what: '…and never for a promise of the function it is called in (the played stage\'s emerge: a tween\'s completion alone)',
    source: `${SPAN}export async function emerge(el: Element): Promise<void> {\n  await gap(5);\n  return new Promise<void>((resolve) => {\n` +
      '    gsap.to(el, {x: 1, onComplete: resolve});\n  });\n}', kernel: undefined},
  {what: 'a scope\'s `.sleep` is a kernel wait where the site makes it',
    source: 'export async function drive(scope: FlowScope): Promise<void> {\n  while (owed()) {\n    await scope.sleep(50);\n  }\n}', kernel: '.sleep'},
  {what: '…and says nothing of a promise beside it in the same function',
    source: 'export async function fly(scope: FlowScope, el: Element): Promise<void> {\n  await scope.sleep(50);\n' +
      '  return new Promise<void>((resolve) => {\n    gsap.to(el, {x: 1, onComplete: resolve});\n  });\n}', kernel: undefined},
  {what: 'a promise settled in its owner\'s `.defer` is settled on every way the owner ends',
    source: 'export function submit(scope: FlowScope): Promise<void> {\n  let settle: () => void = () => {};\n' +
      '  const settled = new Promise<void>((resolve) => {\n    settle = resolve;\n  });\n  scope.defer(() => settle());\n  return settled;\n}', kernel: '.defer'},
  {what: '…a `.defer` that only kills the tween is not (the start\'s dock: a killed tween never completes)',
    source: 'export function park(scope: FlowScope, el: Element): Promise<void> {\n  scope.defer(() => gsap.killTweensOf(el));\n' +
      '  return new Promise<void>((resolve) => {\n    gsap.to(el, {x: 1, onComplete: resolve});\n  });\n}', kernel: undefined},
  {what: '…nor an `.after` alone: the owner\'s end drops the callback, and the promise stands',
    source: 'export function later(scope: FlowScope): Promise<void> {\n  return new Promise<void>((resolve) => {\n    scope.after(10, \'a beat\', resolve);\n  });\n}',
    kernel: undefined},
  {what: 'a loop that re-arms through its scope\'s `.after` is a row of the wait table, and dies with its owner',
    source: 'export function seek(scope: FlowScope): void {\n  const look = (): void => {\n    if (!found()) {\n      scope.after(40, \'a look\', look);\n    }\n  };\n  look();\n}',
    kernel: '.after'},
  {what: '…through `.afterFrame` too', source: 'export function fit(scope: FlowScope): void {\n  const fitRow = (): void => {\n    if (!laid()) {\n' +
    '      scope.afterFrame(\'the row is laid\', () => fitRow());\n    }\n  };\n  fitRow();\n}', kernel: '.afterFrame'},
  {what: '…and one step through a function of the script that hands the callback to one',
    source: 'function later(run: FlowScope, then: () => void): void {\n  run.after(10, \'a look\', () => {\n    if (busy()) {\n      later(run, then);\n' +
      '      return;\n    }\n    then();\n  });\n}\nexport function seek(scope: FlowScope): void {\n  const look = (): void => {\n    if (!found()) {\n' +
      '      later(scope, look);\n    }\n  };\n  look();\n}', kernel: '.after (through later)'},
  {what: '…but a raw timer on ANY way it re-arms leaves it unowned',
    source: 'export function seek(scope: FlowScope): void {\n  const look = (): void => {\n    if (fast()) {\n      setTimeout(look, 10);\n' +
      '    } else if (!found()) {\n      scope.after(40, \'a look\', look);\n    }\n  };\n  look();\n}', kernel: undefined},
  {what: '…and so does a helper that calls it outside the timer',
    source: 'function later(run: FlowScope, then: () => void): void {\n  if (fast()) {\n    queueMicrotask(then);\n    return;\n  }\n' +
      '  run.after(10, \'a look\', then);\n}\nexport function seek(scope: FlowScope): void {\n  const look = (): void => {\n    if (!found()) {\n' +
      '      later(scope, look);\n    }\n  };\n  look();\n}', kernel: undefined},
];

const keysOf = (source: string): Array<string> => waitSitesOf(PLANTED, source).map((s) => s.key);

function readBaseline(): Record<string, string> {
  return JSON.parse(fs.readFileSync(BASELINE, 'utf8')) as Record<string, string>;
}

function writeBaseline(rows: Record<string, string>): void {
  const sorted = Object.keys(rows).sort();
  fs.writeFileSync(BASELINE, `{\n${sorted.map((key) => `  ${JSON.stringify(key)}: ${JSON.stringify(rows[key])}`).join(',\n')}\n}\n`);
}

const row = (site: WaitSite): string => `${site.key} — a ${site.kind} at line ${site.line}`;

describe('the wait census — every wait of the console client is counted, and stands in the kernel or names its reason', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(30_000);
  const census = waitCensus();
  const open = census.sites.filter((site) => site.kernel === undefined);

  if (process.env.WAIT_CENSUS_BASELINE === 'lower') {
    it('takes out every row whose site is gone or stands in the kernel — and never adds one', () => {
      const openKeys = new Set(open.map((site) => site.key));
      const rows = readBaseline();
      writeBaseline(Object.fromEntries(Object.entries(rows).filter(([key]) => openKeys.has(key))));
    });
    return;
  }

  const baseline = readBaseline();

  it('the detector reads one site of every kind, OPEN — and the same wrapped in a kernel wait, IN THE KERNEL', () => {
    for (const kind of WAIT_KINDS) {
      const planted = waitSitesOf(PLANTED, OPEN_FORMS[kind]);
      expect(planted.map((s) => [s.kind, s.kernel]), `${kind}: one open site`).to.deep.eq([[kind, undefined]]);
      const wrapped = waitSitesOf(PLANTED, KERNEL_FORMS[kind]);
      expect(wrapped.filter((s) => s.kind === kind), `${kind}: still counted inside a kernel wait`).to.have.length(1);
      expect(wrapped.filter((s) => s.kernel === undefined).map((s) => s.key), `${kind}: …and in the kernel`).to.deep.eq([]);
    }
  });

  it('a one-shot watcher under another name, or in another form, is still one — and a reaction, a recursion, a registry are no wait', () => {
    for (const form of ONE_SHOT_OTHERWISE) {
      expect(waitSitesOf(PLANTED, form).map((s) => s.kind), form).to.deep.eq(['one-shot-watch']);
    }
    for (const form of NOT_A_WAIT) {
      expect(keysOf(form), form).to.deep.eq([]);
    }
  });

  it('the kernel\'s idioms are read as the kernel — and the forms beside them that stood for ever are not', () => {
    for (const idiom of IDIOMS) {
      const sites = waitSitesOf(idiom.rel ?? PLANTED, idiom.source);
      expect(sites, `${idiom.what}: one site`).to.have.length(1);
      expect(sites[0].kernel, idiom.what).to.eq(idiom.kernel);
    }
  });

  it('a key names the place, never the line — the owner, the kind, its place among its kind', () => {
    expect(keysOf(OPEN_FORMS['self-rearm'])).to.deep.eq([`${PLANTED}#look#self-rearm#1`]);
    expect(keysOf('class Pacer {\n  pump(): void {\n    requestAnimationFrame(() => this.pump());\n  }\n}')).to.deep.eq([`${PLANTED}#Pacer.pump#self-rearm#1`]);
    expect(keysOf('export const ready = new Promise<void>((r) => setTimeout(r, 1));')).to.deep.eq([`${PLANTED}#<module>#promise#1`]);
    expect(keysOf('async function pump(): Promise<void> {\n  await frame();\n  if (!done()) {\n    void pump();\n  }\n}')).to.deep.eq([`${PLANTED}#pump#self-rearm#1`]);
    const two = 'export async function f(): Promise<void> {\n  await new Promise((r) => setTimeout(r, 1));\n  await new Promise((r) => setTimeout(r, 2));\n}';
    expect(keysOf(two)).to.deep.eq([`${PLANTED}#f#promise#1`, `${PLANTED}#f#promise#2`]);
    expect(keysOf(`\n\n${two}`), 'lines above move nothing').to.deep.eq(keysOf(two));
    const vue = '<template>\n  <div />\n</template>\n\n<script setup vapor lang="ts">\nconst p = new Promise<void>((r) => setTimeout(r, 1));\n</script>\n';
    expect(waitSitesOf('src/client/components/console/Planted.vue', vue).map((s) => [s.key, s.line]), 'a `.vue` by its script, at its own lines')
      .to.deep.eq([['src/client/components/console/Planted.vue#<module>#promise#1', 6]]);
  });

  it('counts the console client\'s waits — the denominator, and at least one site of every kind', () => {
    const exempt = open.filter((site) => baseline[site.key] !== undefined).length;
    const kernel = census.sites.length - open.length;
    console.log(`      WAIT CENSUS — ${census.sites.length} sites, ${kernel} in the kernel, ${exempt} exempt with a reason, ${open.length - exempt} open ` +
      `(${census.files} scripts read)`);
    for (const kind of WAIT_KINDS) {
      const of = census.sites.filter((site) => site.kind === kind);
      const inKernel = of.filter((site) => site.kernel !== undefined).length;
      const ofExempt = of.filter((site) => site.kernel === undefined && baseline[site.key] !== undefined).length;
      console.log(`        ${kind}: ${of.length} — ${inKernel} in the kernel, ${ofExempt} exempt, ${of.length - inKernel - ofExempt} open`);
    }
    console.log(`        the stage 3 worklist: ${Object.values(baseline).filter((reason) => reason === WORKLIST).length} rows «${WORKLIST}» left`);
    expect(census.files, 'the console\'s scripts are read').to.be.greaterThan(800);
    for (const kind of WAIT_KINDS) {
      expect(census.sites.filter((site) => site.kind === kind), `${kind}: a guard with nothing to guard is no guard`).to.not.be.empty;
    }
    expect(census.sites.filter((site) => site.kernel !== undefined && site.kernel !== 'the kernel itself'), 'the field\'s waits in the kernel are seen')
      .to.not.be.empty;
    const keys = census.sites.map((site) => site.key);
    expect(keys.filter((key, i) => keys.indexOf(key) !== i), 'every key names one site').to.deep.eq([]);
  });

  it('every OPEN site is exempt with a reason — a new one is red, with its key and its kind', () => {
    const fresh = open.filter((site) => baseline[site.key] === undefined).map(row);
    expect(fresh, 'put the wait on the kernel — `scope.wait(until(what, read), {bound})`, `scope.wait(settled(what, promise), {bound})`, a ' +
      '`guarantee` beside it — or give it a row of `waitCensusBaseline.json` with an honest reason').to.deep.eq([]);
  });

  it('the baseline only falls — a row whose site is gone, or now stands in the kernel, is red', () => {
    const openKeys = new Set(open.map((site) => site.key));
    const inKernel = new Map(census.sites.filter((site) => site.kernel !== undefined).map((site) => [site.key, site.kernel]));
    const stale = Object.keys(baseline).filter((key) => !openKeys.has(key))
      .map((key) => `${key} — ${inKernel.has(key) ? `in the kernel now (${inKernel.get(key)})` : 'no such site'}`);
    expect(stale, 'take the row out (`WAIT_CENSUS_BASELINE=lower` takes out every such row)').to.deep.eq([]);
  });

  it('every row carries its reason', () => {
    expect(Object.entries(baseline).filter(([, reason]) => typeof reason !== 'string' || reason.trim().length < 10).map(([key]) => key),
      'a row says WHY the wait may stand outside the kernel').to.deep.eq([]);
  });
});
