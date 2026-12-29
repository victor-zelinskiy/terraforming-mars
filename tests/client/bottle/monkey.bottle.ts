/*
 * THE MONKEY IN THE BOTTLE (FREEZE ZERO · B2 / B5 — docs/claude/console/freeze-zero/PLAN.md §3).
 *
 * The box's monkey (`tests/e2e/console-monkey.spec.ts`) walks every table with a seeded stream of presses in a real
 * browser — an hour of the Steam Machine per shard. This is the SAME walk in the bottle: the same fixtures, the same
 * seed → the same keys with the same pauses (the two files share the generator below, number for number), the other
 * seats moving at the same presses — against the real application and the real server in this process, on the manual
 * clock. No box, no chance: a walk is seconds, and a finding replays identically.
 *
 * What it files is what the box's monkey files — one `cause-classes/<fixture>.json` per walk, the product's own
 * journal by cause class — so `node scripts/monkey-report.mjs <out dir>` sums it, and `--against` the box's baseline
 * says which classes the two agree on. A class is DATA here, never a red test: the report and its gate judge.
 *
 * What it cannot see is what needs layout (`LAYOUT_BLIND` — filed apart, tier `info`): a rect, a paint, a CSS end.
 * A class only the bottle names is a candidate — confirm it on the box with the same seed before calling it one.
 *
 * OPT-IN (it is an hour of the laptop): `TM_BOTTLE_MONKEY=1 npm run test:client:one -- tests/client/bottle/monkey.bottle.ts`
 *   TM_BOTTLE_MONKEY_SEED (default `fz0`) · TM_BOTTLE_MONKEY_PRESSES (60) · TM_BOTTLE_MONKEY_ONLY (a regex over
 *   fixture names) · TM_BOTTLE_MONKEY_LAYOUT (`synthetic` — measured ends are non-empty, so flights land and a walk
 *   reaches what stands behind them) · TM_BOTTLE_MONKEY_MODE (`guided` — the walk presses what the command bar offers: far deeper into
 *   the flows than the blind stream; its own seeded stream) · TM_BOTTLE_MONKEY_RELOAD (`<n>` — a reload of the page on average once in n presses, its own
 *   seeded stream: the restore road walked on every table) · TM_BOTTLE_MONKEY_SHRINK (`<regex over class keys>` — a walk that
 *   names a matching class is cut down to the steps that make it: `shrink.ts`) · TM_BOTTLE_MONKEY_SHARD (`k/n`) · TM_BOTTLE_MONKEY_OUT (default `.e2e-remote/bottle-monkey` — beside the box monkey's)
 *   · TM_BOTTLE_MONKEY_HANDS (`impatient` — bursts of one button, held buttons, one rolling into the next; its own seeded stream)
 *   · TM_BOTTLE_MONKEY_ELSEWHERE (`<n>` — once in n presses the seat goes on on another device, one to six moves the page learns in one look)
 *   · TM_BOTTLE_MONKEY_SLEEP (`<n>` — once in n presses the machine sleeps ten minutes to eight hours, wherever the walk stands)
 *   · TM_BOTTLE_MONKEY_BRINK (`1` — every table is stood one step short of what its scales pay — § THE BRINK)
 *   · TM_BOTTLE_MONKEY_DEBUG (`1` — every page line of each walk, and its steps as JSON for a replay).
 */
import {bootBottle, ConsoleBottle, disposeLiveBottle, PageLeave} from './consoleBottle';
import {bottleServer, nodeProcess, nodeRequire} from './bottleNode';
import {lastWord, leaveFinding, MonkeyHands, MonkeyMode, monkeyRng, MonkeyStep, monkeyWalk, replayNames, replayToLeave, stepLine} from './monkeyWalk';
import {oneOfEachCard} from './oneOfEachCard';
import type {SerializedGame} from '@/server/SerializedGame';
import {shrinkSteps} from './shrink';
import type {StoriesFiled} from '../../testing/storyTally';

const env = nodeProcess().env;
const ENABLED = env.TM_BOTTLE_MONKEY === '1';
const SEED = env.TM_BOTTLE_MONKEY_SEED ?? 'fz0';
const PRESSES = Number(env.TM_BOTTLE_MONKEY_PRESSES ?? 60);
const ONLY = env.TM_BOTTLE_MONKEY_ONLY === undefined ? undefined : new RegExp(env.TM_BOTTLE_MONKEY_ONLY);
const OUT = env.TM_BOTTLE_MONKEY_OUT ?? '.e2e-remote/bottle-monkey';
const [SHARD, SHARDS] = (env.TM_BOTTLE_MONKEY_SHARD ?? '1/1').split('/').map(Number);
/** `plain` — the box monkey's blind stream (the default); `guided` — it presses what the command bar offers (`monkeyWalk.ts`). */
const MODE: MonkeyMode = env.TM_BOTTLE_MONKEY_MODE === 'guided' ? 'guided' : 'plain';
/** `impatient` — bursts, held buttons, one button rolling into the next (`monkeyWalk.ts` § MonkeyHands); default: one tap at a time. */
const HANDS: MonkeyHands = env.TM_BOTTLE_MONKEY_HANDS === 'impatient' ? 'impatient' : 'calm';
/** THE SEAT GOES ON ON ANOTHER DEVICE: on average once in this many presses, one to six moves of it between two looks of this page (`monkeyWalk` § elsewhereEvery; unset = never). */
const ELSEWHERE_EVERY = env.TM_BOTTLE_MONKEY_ELSEWHERE === undefined ? undefined : Number(env.TM_BOTTLE_MONKEY_ELSEWHERE);
/** THE MACHINE SLEEPS: on average once in this many presses, for ten minutes to eight hours (`monkeyWalk` § sleepEvery; unset = never). */
const SLEEP_EVERY = env.TM_BOTTLE_MONKEY_SLEEP === undefined ? undefined : Number(env.TM_BOTTLE_MONKEY_SLEEP);
/**
 * THE BRINK (2026-12-28). A scale pays on a few of its steps — a card at Venus 8 %, a degree at oxygen 8 %, an ocean at 0 °C — and the saved tables stand far from
 * them: the answers that carry an action AND a scale's payment, the ones two screens fought over for thirty seconds (`replayVerdictThenScaleCard`), came to a walk
 * by luck. Here every table stands one step short of all of them at once, and its seats can pay for the step: a greenery is a degree is an ocean.
 */
const BRINK = env.TM_BOTTLE_MONKEY_BRINK === '1';
type SavedScales = {venusScaleLevel?: number, oxygenLevel: number, temperature: number, players: Array<{megaCredits: number, plants: number, heat: number, isMarsBot?: boolean}>};
/** How every table of the walk is set: one of each card, and — asked for — a step short of what its scales pay. */
const dressed = (game: SerializedGame): void => {
  oneOfEachCard(game);
  if (BRINK) {
    toTheBrink(game);
  }
};
function toTheBrink(game: object): void {
  const saved = game as SavedScales;
  saved.venusScaleLevel = Math.max(saved.venusScaleLevel ?? 0, 6);
  saved.oxygenLevel = Math.max(saved.oxygenLevel, 7);
  saved.temperature = Math.max(saved.temperature, -2);
  for (const seat of saved.players.filter((one) => one.isMarsBot !== true)) {
    seat.megaCredits = Math.max(seat.megaCredits, 60);
    seat.plants = Math.max(seat.plants, 8);
    seat.heat = Math.max(seat.heat, 8);
  }
}
/** `synthetic` — every displayed element has a non-empty rect, so flights land (`bottleDom.ts`); default: jsdom's 0×0. */
const LAYOUT: 'none' | 'synthetic' = env.TM_BOTTLE_MONKEY_LAYOUT === 'synthetic' ? 'synthetic' : 'none';
/**
 * THE SHRINK (`TM_BOTTLE_MONKEY_SHRINK=<regex over class keys>`, with `TM_BOTTLE_MONKEY_ONLY` naming the table): a
 * walk that names a matching class is cut down to the steps that make it (`shrink.ts` — each candidate replayed on a
 * fresh bottle) and filed as `<out>/shrunk/<fixture>.txt` — the presses to read, and to paste into a replay.
 */
const SHRINK = env.TM_BOTTLE_MONKEY_SHRINK === undefined ? undefined : new RegExp(env.TM_BOTTLE_MONKEY_SHRINK);
/** THE RELOAD: on average once in this many presses the page is reloaded where the walk stands (unset = never). */
const RELOAD_EVERY = env.TM_BOTTLE_MONKEY_RELOAD === undefined ? undefined : Number(env.TM_BOTTLE_MONKEY_RELOAD);
/** THE PAGE NOBODY LOOKS AT: on average once in this many presses the page is not painted for 3…20 s (unset = never). */
const AWAY_EVERY = env.TM_BOTTLE_MONKEY_HIDDEN === undefined ? undefined : Number(env.TM_BOTTLE_MONKEY_HIDDEN);
/**
 * THE WIRE BREAKS (stage 4): on average once in this many presses the next request breaks (`monkeyWalk` § faultEvery).
 * A walk of this pass is JUDGED AT ITS END as well as by what it names: whatever broke, a minute and the last word
 * later the page must show the server's question to a surface that takes it — a screen left standing is a class of its
 * own (`fault/standing-screen/<the faults the walk took>`).
 */
const FAULT_EVERY = env.TM_BOTTLE_MONKEY_FAULT === undefined ? undefined : Number(env.TM_BOTTLE_MONKEY_FAULT);
/**
 * THE FAULT'S OWN WORD. A wire that broke is SAID by the product — that is its job, and in the field those lines are
 * the evidence (a malformed answer is an error with its stack, the server's silence a named line). In a pass that
 * breaks the wire on purpose they are the echo of the injection, never a finding: filed `info`, by the request that
 * said it. What a walk names BESIDE them — a wait that stood to its ceiling, a dead end, a hold force-released — is the
 * product not unwinding from the broken request, and that IS the finding.
 */
const FAULT_OWN_WORD: ReadonlyArray<{cls: RegExp, text: RegExp}> = [
  {cls: /^error\/page-error$/, text: /caught by the (submit|poll's answer|view's fetch)/},
  {cls: /^transport\/server-silent$/, text: /./},
];
/** The untouched spell after a walk (`TM_BOTTLE_MONKEY_IDLE_MS`): past the arbiter's grace and the loop's twenty looks. */
const IDLE_MS = Number(env.TM_BOTTLE_MONKEY_IDLE_MS ?? 25_000);

// (The walk itself — the generator, the pad's weights, the rhythm — is `monkeyWalk.ts`: the class replays use it too.)

type Filed = {cls: string, shape: string, tier: string, family: string, page: number, count: number, lines: number, atMs: number, title: string, dims: Record<string, string>};
/** (`dims` — what the shape table read of the record: a net's record that cut a story is keyed by that story in the report.) */
const filed = (cls: string, tier: string, count: number, text: string, dims: Record<string, string> = {}): Filed => ({
  cls, shape: cls.split('/').slice(0, 2).join('/'), tier, family: cls.split('/')[0], page: 0, count, lines: count, atMs: 0,
  title: text.split('\n')[0].slice(0, 300), dims: {...dims},
});

describe('THE MONKEY IN THE BOTTLE — the box monkey\'s walk, on the laptop, on the manual clock', function() {
  // A walk boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(3_600_000);

  if (!ENABLED) {
    it.skip('opt-in: TM_BOTTLE_MONKEY=1 (an hour of the laptop for every table)', () => undefined);
    return;
  }

  const fs = nodeRequire()('fs') as typeof import('fs');
  const path = nodeRequire()('path') as typeof import('path');
  const outDir = path.resolve(nodeProcess().cwd(), OUT, 'cause-classes');
  fs.mkdirSync(outDir, {recursive: true});
  const fixtures = bottleServer().fixtureNames()
    .filter((name) => ONLY === undefined || ONLY.test(name))
    .sort()
    .filter((_, index) => index % SHARDS === SHARD - 1);

  let bottle: ConsoleBottle | undefined;
  /**
   * THE WALK'S WHOLE WORLD IS ITS SEED. The presses are (the stream of `monkeyWalk`); so must be everything else that
   * rolls — the ids a fixture is remapped to, a shuffle the engine did not seed, the page's cosmetic choices: all of
   * it is `Math.random`, seeded per walk from the walk's own seed. A gate that is red on a NEW class may not owe a
   * class to a roll, and a shrink's replay must stand in the world the walk stood in.
   */
  let restoreRandom: (() => void) | undefined;
  const seedWorld = (seed: string): void => {
    restoreRandom?.();
    restoreRandom = bottleServer().seedProcessRandom(monkeyRng(`${seed}:world`)());
  };
  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
    // …and a bottle a reload stood up inside a walk that then threw.
    await disposeLiveBottle();
    restoreRandom?.();
    restoreRandom = undefined;
  });

  for (const fixture of fixtures) {
    it(`monkey · ${fixture}`, async () => {
      const seed = `${SEED}:${fixture}`;
      let log: Array<string> = [];
      const records: Array<Filed> = [];
      let why: Array<string> = [];
      let status = 'passed';
      let coverageKeys: Array<string> = [];
      let coverage: ReturnType<ConsoleBottle['coverage']>;
      let truth: ReturnType<ConsoleBottle['truth']> | undefined;
      let owner: ReturnType<ConsoleBottle['servingOwner']>;
      let steps: Array<MonkeyStep> = [];
      let seats = 1;
      let faults: Array<string> = [];
      let stories: StoriesFiled | undefined;
      let left: PageLeave | undefined;
      try {
        seedWorld(seed);
        const table = await bottleServer().bootFixture(fixture, dressed);
        // (`coverage=1` — the page marks how much of the kernel's state space the walk went through.)
        bottle = await bootBottle(table, {query: 'coverage=1', layout: LAYOUT});
        await bottle.advance(3_000);
        const walked = await monkeyWalk(bottle, table.seats.length, seed, PRESSES, {reloadEvery: RELOAD_EVERY, awayEvery: AWAY_EVERY, faultEvery: FAULT_EVERY, elsewhereEvery: ELSEWHERE_EVERY, sleepEvery: SLEEP_EVERY, mode: MODE, hands: HANDS});
        bottle = walked.bottle;
        // THE READING AID (`TM_BOTTLE_MONKEY_DEBUG=1` — the autopilot's own): every warn / error line of the page in
        // order, and the walk's steps as JSON — the steps replay the walk exactly (`replaySteps`, one at a time with a
        // probe between: how the seed of the day's `habitat-science-pluto2` claim was read, 2026-11-28).
        if (env.TM_BOTTLE_MONKEY_DEBUG === '1') {
          const all = bottle.lines();
          console.log(['      ── LINES', ...all.map((l) => '        ' + l.replace(/\s+/g, ' ').slice(0, 900))].join(String.fromCharCode(10)));
          console.log('      ── STEPS ' + walked.steps.map((step) => JSON.stringify(step)).join(' ').slice(0, 20000));
        }
        log = walked.log;
        steps = walked.steps;
        seats = table.seats.length;
        coverageKeys = walked.carriedCoverage;
        for (const before of walked.carried) {
          records.push(filed(before.cls, before.blind ? 'info' : 'defect', before.count, before.blind ? `(the bottle is blind here) ${before.text}` : before.text, before.dims));
        }
        // THE LAST WORD: a quiet spell past the arbiter's grace AND past the loop's whole road (ten untouched looks to
        // be named, ten more to be due — `livenessOscillation.ts`): whatever the walk left on screen is judged, and a
        // healthy screen left alone must neither stall nor turn.
        // (A fault still armed at the walk's end waits for nobody: the last word is the page's own, on a healthy wire.)
        // …and a silence the walk's last press took is waited out before the page is judged.
        // …but a page that has LEFT has no last word (`lastWord`).
        left = await lastWord(walked, FAULT_EVERY === undefined ? IDLE_MS : IDLE_MS + 61_000);
        const finding = leaveFinding(left, `table ${fixture}, after ${log.filter((line) => !line.startsWith('[')).length} press(es)`);
        if (finding !== undefined) {
          // A PAGE THAT LEFT BEFORE ITS GAME WAS OVER: a finding of its own. The gate refuses such a walk whatever its
          // baseline says (`gateVerdict`), and this is the class a shrink is asked for by.
          records.push(filed(finding.cls, 'defect', 1, finding.text));
        }
        const live = bottle.liveness();
        why = live.why;
        faults = bottle.wire.faulted.map((f) => `${f.fault}@${f.method === 'POST' ? 'submit' : f.url.startsWith('/api/waitingfor') ? 'poll' : 'view'}`);
        if (FAULT_EVERY !== undefined && faults.length > 0 && live.standing.length > 0) {
          // THE STAGE's OWN LAW: «each injected fault ends in served or rebuilt once, never a standing screen» — judged
          // by what STANDS (`BottleLiveness.standing`), a minute and the last word after the walk's last press.
          records.push(filed(`fault/standing-screen/${[...new Set(faults)].sort().join('+')}`, 'defect', 1, `after ${faults.join(', ')}: ${live.standing.join(' · ')}`));
        }
        const covered = bottle.coverage();
        if (covered !== undefined) {
          coverage = {keys: [...new Set([...coverageKeys, ...covered.keys])].sort(), machines: covered.machines, frames: covered.frames, shadows: covered.shadows};
        }
        owner = bottle.servingOwner();
        truth = bottle.truth();
        // THE STORIES OF THE WALK (stage 8): every page's book of this walk — the ones a reload replaced included —
        // read after the last word, filed beside the records (a walk with no tally is a walk whose book nobody read).
        stories = bottle.stories();
        const faultTaken = FAULT_EVERY !== undefined && bottle.wire.faulted.length > 0;
        for (const defect of live.defects) {
          const ownWord = faultTaken && FAULT_OWN_WORD.some((row) => row.cls.test(defect.cls) && row.text.test(defect.text));
          records.push(filed(defect.cls, ownWord ? 'info' : 'defect', defect.count, ownWord ? `(the injected fault's own word) ${defect.text}` : defect.text, defect.dims));
        }
        for (const blind of live.blind) {
          records.push(filed(blind.cls, 'info', blind.count, `(the bottle is blind here) ${blind.text}`, blind.dims));
        }
      } catch (error) {
        // A table the bottle cannot stand, or a walk it could not finish, is the HARNESS's — named, never a class of the game.
        status = 'harness';
        records.push(filed('bottle/harness-error', 'info', 1, error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error)));
      }
      fs.writeFileSync(path.join(outDir, `bottle-monkey--monkey-${fixture}-r0.json`), JSON.stringify({
        file: 'monkey.bottle.ts', title: `monkey · ${fixture}`, retry: 0, status, records,
        ...(coverage !== undefined ? {coverage} : {}),
        ...(owner !== undefined ? {owner} : {}),
        ...(truth !== undefined ? {truth} : {}),
        ...(stories !== undefined ? {stories} : {}),
        monkey: {seed, fixture, mode: MODE, layout: LAYOUT, landing: 'boot', duo: false, reload: RELOAD_EVERY !== undefined, hidden: AWAY_EVERY !== undefined, faults, left: left !== undefined, ...(left !== undefined ? {leave: left} : {}), presses: log.filter((l) => !l.startsWith('[')).length, perturb: {netMs: 0, cpu: 0, motion: ''}, bottle: true, why},
        walk: log.join(' '),
      }, null, 1));
      const defects = records.filter((record) => record.tier === 'defect');
      if (defects.length > 0 || status !== 'passed') {
        console.log(`      · ${fixture}: ${status === 'passed' ? defects.map((d) => d.cls).join(' | ') : `HARNESS — ${records[records.length - 1].title.slice(0, 160)}`}`);
      }
      // THE SHRINK — asked for by name: the first class of this walk that matches, cut down to the steps that make it.
      const target = SHRINK === undefined ? undefined : records.find((record) => SHRINK.test(record.cls))?.cls;
      if (target !== undefined && status === 'passed') {
        await bottle?.dispose();
        bottle = undefined;
        const names = async (candidate: ReadonlyArray<MonkeyStep>): Promise<boolean> => {
          seedWorld(seed);
          const table = await bottleServer().bootFixture(fixture, dressed);
          let replayed = await bootBottle(table, {layout: LAYOUT});
          try {
            await replayed.advance(3_000);
            const ended = await replayToLeave(replayed, seats, candidate);
            replayed = ended.bottle;
            // (The walk's own last word: a class named late in the untouched spell — a loop needs ten looks — must be
            // named here too. A page that has left has none, as in the walk; its leave must be the same one.)
            const gone = await lastWord(ended, IDLE_MS);
            const live = replayed.liveness();
            return replayNames(target, gone, [...live.defects, ...live.blind].map((named) => named.cls));
          } finally {
            await replayed.dispose();
            await disposeLiveBottle();
            bottleServer().reset();
          }
        };
        const lines = [`THE SHRINK · ${fixture} · seed ${seed} · class ${target}`];
        if (!(await names(steps))) {
          lines.push('the recorded steps do NOT name the class again on a fresh bottle — nothing to cut (a walk that does not replay is the first thing to read)');
        } else {
          const shrunk = await shrinkSteps(steps, names);
          lines.push(`${steps.length} steps → ${shrunk.steps.length} in ${shrunk.tries} replays${shrunk.cut ? ' (the budget ran out — not yet minimal)' : ''}:`,
            ...shrunk.steps.map((step) => `  ${stepLine(step)}`));
        }
        console.log(lines.map((line) => `      ${line}`).join('\n'));
        const shrunkDir = path.resolve(nodeProcess().cwd(), OUT, 'shrunk');
        fs.mkdirSync(shrunkDir, {recursive: true});
        fs.writeFileSync(path.join(shrunkDir, `${fixture}.txt`), `${lines.join('\n')}\n`);
      }
    });
  }
});
