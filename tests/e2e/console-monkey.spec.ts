import * as fs from 'fs';
import * as path from 'path';
import {test, expect, Page, APIRequestContext} from './consoleTest';
import {campaignBase, seedIdentity} from './campaignFixtures';
import {bootFixtureSeats, cinematicBeat, fetchPlayerModel, FixtureName, openConsole, pressUntil, reloadWhereItStands, sendPlayerInput} from './consoleStart';
import {awayFromConsole, installPageAway} from './pageAway';

/**
 * THE MONKEY — freezes are found by US, never by the field (the owner, 2026-11-08: «делаем глубоко и основательно,
 * чтобы покрыть все возможные кейсы, а не точечно в одном workspace»; ledger HC).
 *
 * Every field freeze so far was a shape nobody had scripted: two flows waiting on each other, a record resetting the one
 * in front of it, a latch that outlived its fact. A scripted spec walks the road its author imagined; the monkey walks
 * the roads nobody did. ONE test per fixture (every table the suite knows — the openings, the Parliament, the draft,
 * the finale, the bots): the viewer's pad is driven by a SEEDED random walk of real console presses (the d-pad, A, B,
 * X, Y, the bumpers and triggers, the stick presses — never the system menu, which leaves the game), with the pauses a
 * player makes, while the OTHER seats move over the API (they pass, they take the first card) so the game keeps
 * turning: rivals' scenes, generations, sittings, drafts, the finale. The harness's guards turn every net that had to
 * run red (`[liveness] stall`, `[workspace-stall] beat`, `[workspace-anchor] reaped`,
 * `[start-stranded]`, a Vue error, a reload); the monkey adds the last word — after the walk, a quiet spell long
 * enough for the arbiter to judge the screen it left.
 *
 * OPT-IN (it is hours of box time): `TM_E2E_MONKEY=1 npm run e2e:remote -- <task> console-monkey.spec.ts --shard=k/n`.
 * `TM_E2E_MONKEY_SEED` (default: the date) · `TM_E2E_MONKEY_PRESSES` (default 120) · `TM_E2E_MONKEY_ONLY` (a regex
 * over fixture names) · the perturbations below (`…_DUO` · `…_RELOAD` · `…_HIDDEN` · `…_NET_MS`). A red names its seed and the whole press log — the walk replays exactly.
 */
const ENABLED = process.env.TM_E2E_MONKEY === '1';
// A WALK SAYS HOW MUCH OF THE KERNEL'S STATE SPACE IT WENT THROUGH (the harness's `causeHarvest` reads the page's
// coverage when asked): the monkey always asks — `TM_E2E_COVERAGE=0` to walk without it.
if (ENABLED) {
  process.env.TM_E2E_COVERAGE ??= '1';
}
const SEED = process.env.TM_E2E_MONKEY_SEED ?? new Date().toISOString().slice(0, 10);
const PRESSES = Number(process.env.TM_E2E_MONKEY_PRESSES ?? 120);
const ONLY = process.env.TM_E2E_MONKEY_ONLY === undefined ? undefined : new RegExp(process.env.TM_E2E_MONKEY_ONLY);
/**
 * THE DUO (`TM_E2E_MONKEY_DUO=1`): the owner plays two humans over the LAN, so a table with a second human seat is
 * walked by TWO monkeys at once — the second seat's own page, its own seeded walk — so a rival's landing, scene and
 * hand-over arrive WHILE the first player is mid-flow (the API seats only ever answer between presses).
 */
const DUO = process.env.TM_E2E_MONKEY_DUO === '1';
/**
 * THE RELOAD (`TM_E2E_MONKEY_RELOAD=1`): now and then (≈ 1 press in 120, its own seeded stream — an old seed's presses
 * replay unchanged with it off) the page is RELOADED mid-walk, wherever the walk stands: the session's restore paths
 * (a stage re-primed from the server, a flow's latch reset under a live question) are walked like any press.
 */
const RELOAD = process.env.TM_E2E_MONKEY_RELOAD === '1';
/**
 * THE PAGE NOBODY LOOKS AT (`TM_E2E_MONKEY_HIDDEN=1`): now and then (≈ 1 press in 30, its own seeded stream — the
 * bottle's `awayEvery`, number for number) the page is NOT PAINTED for a seeded 3…20 s and comes back, wherever the
 * walk stands — a motion in flight, a hold over a landing, a scene mid-rise. Half the spells are a hidden tab (the
 * document says so), half a window behind another (it does not) — `pageAway.ts`. No motion ends there; every bound
 * that ran on the wall clock meanwhile has to know it (freeze zero, stage 1). The walk's log says what the page said
 * of itself while away.
 */
const HIDDEN = process.env.TM_E2E_MONKEY_HIDDEN === '1';
/**
 * TIME IS PERTURBED ON PURPOSE (docs/claude/console/freeze-zero/PLAN.md §3.2) — a race a quiet box never loses must
 * lose here. Three knobs, all recorded beside the walk's cause classes (`cause-classes/…json` → `monkey.perturb`):
 *  · `TM_E2E_MONKEY_NET_MS=<max>` — every API answer the PAGE waits for (its submits, its polls, its view refetch) is
 *    held a seeded random 0…max ms: a slow server, a lossy LAN. The other seats' own moves (over `request`) are not;
 *  · `TM_E2E_CPU_THROTTLE=<rate>` — the harness's own (`consoleTest.ts` `cpuThrottle`): a starved renderer;
 *  · `TM_E2E_MOTION=<x>` — the driver's own: motion stretched (>1) or compressed (<1).
 */
const NET_MS = Number(process.env.TM_E2E_MONKEY_NET_MS ?? 0);
/**
 * THE FRAME THE WALKS STAND ON (`TM_E2E_MONKEY_PROFILE=tv` — the owner, 2026-12-10: until production every UI effort goes
 * to the 4K mode, 720 / Deck / 1080 are quiet support): the couch's layout (`?consoleProfile=tv`) on a 1920×1080 page — the
 * 4K composition in logical px. Unset, the page is the Playwright device's 1280×720 — the handheld layout.
 */
const PROFILE = process.env.TM_E2E_MONKEY_PROFILE ?? '';
const PROFILE_QUERY = PROFILE === '' ? '' : `&consoleProfile=${PROFILE}`;

/** Every fixture the generator writes — read off the directory, so a new table is walked the day it exists. */
const FIXTURES: ReadonlyArray<string> = fs.readdirSync(path.resolve(__dirname, 'fixtures'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -'.json'.length))
  .filter((name) => ONLY === undefined || ONLY.test(name))
  .sort();

/** mulberry32 — small, fast, and the same walk on every machine for one seed. */
function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The pad, weighted like a player's thumb: the d-pad most, A next (it is what moves a game on), B (one level back, the
 * collapse), then the rest. Never `KeyM` — the system menu's «exit to the main menu» leaves the game the walk is about.
 */
const KEYS: ReadonlyArray<[string, number]> = [
  ['ArrowUp', 9], ['ArrowDown', 9], ['ArrowLeft', 9], ['ArrowRight', 9],
  ['Enter', 26], ['Escape', 12],
  ['KeyX', 3], ['KeyY', 3], ['KeyQ', 3], ['KeyE', 3], ['Comma', 3], ['Period', 4], ['KeyC', 2], ['KeyV', 2], ['KeyR', 1],
];
const KEY_TOTAL = KEYS.reduce((sum, [, w]) => sum + w, 0);

function pick(r: () => number): string {
  let x = r() * KEY_TOTAL;
  for (const [key, w] of KEYS) {
    x -= w;
    if (x < 0) {
      return key;
    }
  }
  return 'Enter';
}

type Wire = {waitingFor?: {type?: string, promptId?: number, options?: Array<{title: string | {message: string}}>, cards?: Array<{name: string}>, min?: number}};

/**
 * THE OTHER SEATS MOVE — the plainest legal answer, over the API, so the viewer's game keeps turning (their turn comes
 * back, rivals' scenes play on the viewer's screen, the generation ends). A shape this cannot answer is left standing:
 * the game simply waits there, as a slow friend would.
 */
async function moveOthers(request: APIRequestContext, seats: ReadonlyArray<string>, log: Array<string>): Promise<void> {
  for (const seat of seats) {
    let wire: Wire;
    try {
      wire = await fetchPlayerModel(request, seat) as unknown as Wire;
    } catch {
      continue;
    }
    const wf = wire.waitingFor;
    if (wf === undefined) {
      continue;
    }
    const titleOf = (o: {title: string | {message: string}}) => (typeof o.title === 'string' ? o.title : o.title.message).trim();
    try {
      if (wf.type === 'or') {
        const options = wf.options ?? [];
        const index = options.findIndex((o) => /^(pass\b|end turn|skip|do nothing|don't)/i.test(titleOf(o)));
        if (index !== -1) {
          await sendPlayerInput(request, seat, {type: 'or', index, response: {type: 'option'}, promptId: wf.promptId} as never);
          log.push(`[${seat}] ${titleOf(options[index])}`);
        }
      } else if (wf.type === 'card') {
        const cards = (wf.cards ?? []).map((c) => c.name).slice(0, Math.max(wf.min ?? 0, 1));
        await sendPlayerInput(request, seat, {type: 'card', cards, promptId: wf.promptId} as never);
        log.push(`[${seat}] card ${cards.join(',')}`);
      } else if (wf.type === 'option') {
        await sendPlayerInput(request, seat, {type: 'option', promptId: wf.promptId} as never);
        log.push(`[${seat}] option`);
      }
    } catch {
      // A refused answer is the server's word — the seat simply stays where it is.
    }
  }
}

async function walk(page: Page, request: APIRequestContext, others: ReadonlyArray<string>, r: () => number, log: Array<string>,
  reload?: () => number, away?: () => number): Promise<void> {
  for (let i = 0; i < PRESSES; i++) {
    if (page.isClosed()) {
      return;
    }
    if (i % 12 === 11) {
      await moveOthers(request, others, log);
    }
    if (away !== undefined && away() < 1 / 30) {
      const ms = 3_000 + Math.floor(away() * 17_000);
      const hidden = away() < 0.5;
      const seen = await awayFromConsole(page, ms, hidden, 'the monkey\'s hidden spell — the page is not painted, by design');
      log.push(`${Date.now() % 1_000_000}:AWAY(${ms}ms·${hidden ? 'hidden' : 'behind'}·${seen.visibility}·${seen.starved === undefined ? 'PAINTING' : 'starved'})`);
      continue;
    }
    if (reload !== undefined && reload() < 1 / 120) {
      log.push(`${Date.now() % 1_000_000}:RELOAD`);
      await reloadWhereItStands(page);
      continue;
    }
    const key = pick(r);
    // The press with its moment (the console tail's clock) — a red is read press by press against the lines.
    log.push(`${Date.now() % 1_000_000}:${key}`);
    await page.keyboard.press(key);
    // A player's rhythm: mostly quick, sometimes reading, now and then watching a scene play out.
    const roll = r();
    const pause = roll < 0.7 ? 120 + r() * 380 : roll < 0.95 ? 600 + r() * 1400 : 3000 + r() * 5000;
    await cinematicBeat(page, pause, 'the rhythm of the monkey — a player pauses between presses, by design');
  }
}

/** WHAT THE CONSOLE SAID ALONG A WALK, and the evidence of the first nets that fired — filed beside the presses. */
type Tale = {lines: Array<string>, evidence: Array<Promise<unknown>>, shots: number};
const NET = /\[(liveness\] (stall|still hold)|workspace-stall\]|transfer] (token painted|end not painted|surface folded)|wait-graph\] (cycle|dangling|dead-end|ceiling)|animation-hold\] .*force-released|page-error\])/;

function watchPage(p: Page, tag: string, tale: Tale): void {
  p.on('console', (message) => {
    const text = message.text();
    // (The start's own findings carry the scene's whole state — the line a reader needs entire, never its first 600.)
    tale.lines.push(`${Date.now() % 1_000_000} ${tag}${message.type()} ${text.slice(0, /^\[start-(stranded|shadow)\]/.test(text) ? 6_000 : 600)}`);
    if (tale.lines.length > 400) {
      tale.lines.shift();
    }
    if (NET.test(text) && tale.shots < 4 && !p.isClosed()) {
      const n = ++tale.shots;
      const suffix = tag === '' ? '' : '-p2';
      tale.evidence.push(p.screenshot({path: test.info().outputPath(`net-${n}${suffix}.png`)}).catch(() => undefined));
      tale.evidence.push(p.evaluate(() => {
        const w = window as unknown as {__conWaitGraph?: () => unknown, __conReady?: () => unknown, __conStartDiag?: () => unknown};
        return {graph: w.__conWaitGraph?.(), ready: w.__conReady?.(), startDiag: w.__conStartDiag?.()};
      }).then((st) => fs.writeFileSync(test.info().outputPath(`net-${n}${suffix}.json`), JSON.stringify({line: text, seat: tag, ...st as object}, null, 1)))
        .catch(() => undefined));
    }
  });
}

/** The walk's file beside the error context (pulled back with test-results), and the attachment of the report. */
async function fileWalk(walkLog: string, tale: Tale): Promise<void> {
  fs.writeFileSync(test.info().outputPath('monkey-walk.txt'), `${walkLog}\n\n── console (last ${tale.lines.length}) ──\n${tale.lines.join('\n')}\n`);
  await Promise.all(tale.evidence);
  await test.info().attach('monkey-walk', {body: walkLog, contentType: 'text/plain'});
}

test.describe('THE MONKEY — a seeded random walk over every table', () => {
  test.skip(!ENABLED, 'opt-in: TM_E2E_MONKEY=1 (hours of box time)');

  for (const fixture of FIXTURES) {
    test(`monkey · ${fixture}`, async ({page, request, causeHarvest}) => {
      test.setTimeout(6 * 60_000);
      const seed = `${SEED}:${fixture}`;
      const r = rng(seed);
      const log: Array<string> = [];
      test.info().annotations.push({type: 'monkey-seed', description: seed});
      // A third of the walks start IN the opening (the start's own flows); the rest on the board.
      const landing = r() < 0.34 ? 'prompt' : 'board';
      let seats: Array<string> | undefined;
      // (The gate of the `hidden` perturbation stands before the page loads — GSAP takes the frame clock at its start.)
      if (HIDDEN) {
        await installPageAway(page);
      }
      if (PROFILE !== '') {
        test.info().annotations.push({type: 'monkey-profile', description: PROFILE});
        await page.setViewportSize({width: 1920, height: 1080});
      }
      // A table whose standing question the API cannot answer for a board landing (a sitting's close, an enactment)
      // is walked from its PROMPT instead — a skip is coverage lost, so it is the last resort, never the first.
      for (const how of landing === 'board' ? ['board', 'prompt'] as const : ['prompt'] as const) {
        try {
          ({seats} = await bootFixtureSeats(page, request, fixture as FixtureName, {landing: how, query: PROFILE_QUERY}));
          break;
        } catch (err) {
          test.info().annotations.push({type: 'monkey-boot', description: `${how}: ${String(err).slice(0, 160)}`});
        }
      }
      if (seats === undefined) {
        test.skip(true, 'the fixture did not boot for a walk on either landing');
        return;
      }
      // The console's own account of the walk (the last lines), filed beside the press log — a red names WHAT the screen
      // said in the seconds before, not only that a net fired. THE MOMENT A NET FIRES — the frame, the wait graph and the
      // readiness probe, filed beside the walk: a red names what the screen looked like and who was waiting on whom.
      const tale: Tale = {lines: [], evidence: [], shots: 0};
      watchPage(page, '', tale);
      // THE SLOW SERVER: each API answer the page waits for is held a seeded moment (its own stream — a walk's presses
      // replay unchanged with the knob off).
      if (Number.isFinite(NET_MS) && NET_MS > 0) {
        const net = rng(`${seed}:net`);
        await page.context().route('**/api/**', async (route) => {
          await new Promise((resolve) => setTimeout(resolve, Math.floor(net() * NET_MS)));
          await route.continue().catch(() => undefined);
        });
      }
      // THE DUO: the second seat, when it is a human (never the bot's), walks its own page beside the first.
      const second = DUO && seats.length > 1 && !/marsbot/i.test(seats[1]) ? seats[1] : undefined;
      let page2: Page | undefined;
      const log2: Array<string> = [];
      if (second !== undefined) {
        page2 = await page.context().newPage();
        watchPage(page2, 'P2 ', tale);
        if (PROFILE !== '') {
          await page2.setViewportSize({width: 1920, height: 1080});
        }
        await openConsole(page2, second, PROFILE_QUERY);
        test.info().annotations.push({type: 'monkey-duo', description: second});
      }
      try {
        const apiSeats = seats.slice(second === undefined ? 1 : 2);
        await Promise.all([
          walk(page, request, apiSeats, r, log, RELOAD ? rng(`${seed}:reload`) : undefined, HIDDEN ? rng(`${seed}:hidden`) : undefined),
          ...(page2 === undefined ? [] : [walk(page2, request, [], rng(`${seed}:duo`), log2, RELOAD ? rng(`${seed}:duo:reload`) : undefined)]),
        ]);
        // THE LAST WORD: a quiet spell longer than the arbiter's grace AND than the loop's whole road (ten untouched looks
        // to be named, ten more to be due — `livenessOscillation.ts`): whatever the walk left on screen is judged, and a
        // healthy screen left alone must neither stall nor turn.
        await cinematicBeat(page, 25_000, 'the last word — a quiet spell past the liveness grace and the loop\'s twenty looks, so the screen the walk left is judged whole');
      } finally {
        // THE WALK'S OWN NUMBERS beside the cause classes its pages named (`cause-classes/…json` — what
        // `scripts/monkey-report.mjs` sums): «fires per 1000 presses» needs the presses.
        causeHarvest.note({
          monkey: {
            seed, fixture, landing, duo: second !== undefined, reload: RELOAD, hidden: HIDDEN, presses: log.filter((l) => !l.startsWith('[')).length + log2.length,
            perturb: {netMs: NET_MS, cpu: Number(process.env.TM_E2E_CPU_THROTTLE ?? 0), motion: process.env.TM_E2E_MOTION ?? ''},
          },
        });
        const walkLog = `seed=${seed} landing=${landing}${second !== undefined ? ` duo=${second}` : ''}\n${log.join(' ')}` +
          (log2.length > 0 ? `\nP2 ${log2.join(' ')}` : '');
        await fileWalk(walkLog, tale);
      }
      expect(page.isClosed(), 'the page survived the walk').toBe(false);
      expect(page2?.isClosed() ?? false, 'the second seat survived the walk').toBe(false);
    });
  }
});

/**
 * THE MONKEY OF THE MENUS (2026-12-27). Every walk above stands on a table; the screens BEFORE a game — the creator, my games, the campaigns, the profile,
 * the settings, a report, the rollback — had only the specs that go where they were written to go. One walk per plate: into it, then the same random thumb.
 * A walk that starts a game goes on over its board, and the board's own nets judge it.
 *
 * What a menu owes: nothing thrown, no surface that owns the pad and is not there (`padHandOver.ts`), and B LEADS HOME — from wherever the walk stopped
 * the main menu answers the d-pad again in a few presses of B.
 *
 * The walks are a list of their own (`monkeyMenus.json`, `menu-<plate>-<n>`): the pass's gate reads it too, so a walk that was lost with its shard is named.
 */
const MENU_WALKS = (JSON.parse(fs.readFileSync(path.resolve(__dirname, 'monkeyMenus.json'), 'utf8')) as Array<string>)
  .filter((name) => ONLY === undefined || ONLY.test(name))
  .map((name) => ({name, plate: name.split('-')[1]}));
/** Levels of a menu are few: a B for each, and as many again for the fields, pickers and curtains between them. */
const PRESSES_HOME = 14;

/** The main menu stands and its cursor answers the d-pad (an overlay of it left open takes the press instead). */
async function mainMenuAnswers(page: Page): Promise<boolean> {
  const cursor = async (): Promise<string | null> => page.locator('.cm-item--cursor').first().getAttribute('data-menu-item', {timeout: 1_000}).catch(() => null);
  const before = await cursor();
  if (before === null) {
    return false;
  }
  // (The list has two ends: down from its last plate moves nothing, up does.)
  for (const step of ['ArrowDown', 'ArrowUp']) {
    await page.keyboard.press(step);
    if (await expect.poll(cursor, {timeout: 1_500}).not.toBe(before).then(() => true, () => false)) {
      return true;
    }
  }
  return false;
}

test.describe('THE MONKEY OF THE MENUS — a seeded random walk from every plate of the main menu', () => {
  test.skip(!ENABLED, 'opt-in: TM_E2E_MONKEY=1 (hours of box time)');

  for (const {plate, name} of MENU_WALKS) {
    test(`monkey · ${name}`, async ({page, request, causeHarvest}) => {
      test.setTimeout(6 * 60_000);
      const seed = `${SEED}:${name}`;
      const log: Array<string> = [];
      const tale: Tale = {lines: [], evidence: [], shots: 0};
      test.info().annotations.push({type: 'monkey-seed', description: seed});
      if (PROFILE !== '') {
        await page.setViewportSize({width: 1920, height: 1080});
      }
      await seedIdentity(page, 'Alice');
      watchPage(page, '', tale);
      await page.goto(`${campaignBase()}/?x=1${PROFILE_QUERY}`);
      await page.waitForSelector('.cm-menu__items', {timeout: 60_000});
      await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000});
      const onPlate = async (): Promise<boolean> => await page.locator('.cm-item--cursor').getAttribute('data-menu-item') === plate;
      expect(await pressUntil(page, 'ArrowDown', onPlate, {tries: 16, settleMs: 120}), `the cursor stands on «${plate}»`).toBe(true);
      await page.keyboard.press('Enter');
      try {
        await walk(page, request, [], rng(seed), log, RELOAD ? rng(`${seed}:reload`) : undefined);
        const inGame = (): boolean => new URL(page.url()).pathname.endsWith('/player');
        let home = inGame() || await mainMenuAnswers(page);
        for (let i = 0; i < PRESSES_HOME && !home; i++) {
          log.push(`${Date.now() % 1_000_000}:HOME-Escape`);
          await page.keyboard.press('Escape');
          home = await mainMenuAnswers(page) || inGame();
        }
        expect(home, `B leads home: ${PRESSES_HOME} presses of it from «${plate}», and the main menu does not answer (${new URL(page.url()).pathname})`).toBe(true);
      } finally {
        causeHarvest.note({monkey: {seed, fixture: name, reload: RELOAD, presses: log.length, perturb: {netMs: 0, cpu: Number(process.env.TM_E2E_CPU_THROTTLE ?? 0), motion: process.env.TM_E2E_MOTION ?? ''}}});
        await fileWalk(`seed=${seed} menu=${plate}\n${log.join(' ')}`, tale);
      }
    });
  }
});
