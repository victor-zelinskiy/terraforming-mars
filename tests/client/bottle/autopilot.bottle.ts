/*
 * THE AUTOPILOT IN THE BOTTLE — WHOLE GAMES, FIRST PRESS TO FINAL SCORING (FREEZE ZERO, stage 6).
 *
 * `autopilot.ts` plays one table to its end through the real console; this file runs a range of seeds, each a table
 * the engine fuzz draws (`fuzzConfig(seed)` — every in-scope expansion, MarsBot in three games of four, one to three
 * humans, every board), and files each game as the monkey files a walk: `cause-classes/<game>.json` — the product's
 * own journal by cause class, the one-owner measure, the kernel's coverage — plus the pilot's own numbers (how the
 * game ended, in which generation, which questions the screen answered and which had to be answered for it). So
 * `node scripts/monkey-report.mjs <out dir>` sums a pass of whole games exactly as it sums a pass of walks, and its
 * gate holds the same laws.
 *
 * A class is DATA here, never a red test (the report and its gate judge) — with ONE exception that is the stage's own
 * number: a REBUILD. A page that had to be rebuilt in the middle of a game is the last line doing a flow's work.
 *
 * OPT-IN (a game is a minute or two of the laptop): `TM_BOTTLE_AUTOPILOT=1 npm run test:client:one -- tests/client/bottle/autopilot.bottle.ts`
 *   TM_BOTTLE_AUTOPILOT_SEEDS (`<from>-<to>` or a list `3,17,40`; default `1-4`) · TM_BOTTLE_AUTOPILOT_NAME (the pass's
 *   name in the seeds: `<name>:<n>`, default `ap0`) · TM_BOTTLE_AUTOPILOT_PRESSES (the cap, default 4000) ·
 *   TM_BOTTLE_AUTOPILOT_LAYOUT (`synthetic` — measured ends are non-empty; default `none`: jsdom's 0×0, the border the gate is measured on) ·
 *   TM_BOTTLE_AUTOPILOT_OUT (default `.e2e-remote/bottle-autopilot`) · TM_BOTTLE_AUTOPILOT_WEATHER (unset: clear; `<n>`: at most every n-th
 *   answer of the viewer's breaks on the wire, each kind of answer in every way of `bottleNet.ts` it has not been broken in yet, and every fourth of the page's other requests) ·
 *   TM_BOTTLE_AUTOPILOT_BLIND (a fault: every preview of the whole game fails this way — the roads that begin on the turn's own menu, which the census
 *   of the faults, over single questions, never walks) · TM_BOTTLE_AUTOPILOT_LIFE (`<n>`: every n-th press the lid is closed for three hours, the
 *   server restarted on its last save, the page opened anew or the game gone on with from another device, in turn).
 */
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer, nodeProcess, nodeRequire} from './bottleNode';
import {monkeyRng} from './monkeyWalk';
import {oneOfEachCard} from './oneOfEachCard';
import {autopilotGame, AutopilotResult, gameLastWord} from './autopilot';
import {INJECTED, WIRE_FAULTS, WireFault} from './bottleNet';
import type {BottleTable} from './server/bottleServerHost';
import {dealFor, modulesOfOptions, SCENARIO_TARGETS, scenarioFor, DealSource} from '../../testing/autopilotDeal';
import {cardsWithProvenance} from '../../testing/cardProvenance';

const env = nodeProcess().env;
const ENABLED = env.TM_BOTTLE_AUTOPILOT === '1';
const NAME = env.TM_BOTTLE_AUTOPILOT_NAME ?? 'ap0';
const PRESSES = Number(env.TM_BOTTLE_AUTOPILOT_PRESSES ?? 4_000);
const OUT = env.TM_BOTTLE_AUTOPILOT_OUT ?? '.e2e-remote/bottle-autopilot';
const DEBUG = env.TM_BOTTLE_AUTOPILOT_DEBUG === '1';
const WEATHER = Number(env.TM_BOTTLE_AUTOPILOT_WEATHER ?? 0);
/**
 * AN EVENING AS IT IS (`TM_BOTTLE_AUTOPILOT_LIFE=<n>`): every n-th press one of the things that happen to a player beside the game, in turn —
 * the lid closed for three hours wherever the press left the screen; the server restarted, back on its last save; the page opened anew by the
 * player's own hand; the game gone on with from another device; the network lost for a minute and more, with the player pressing on through it
 * (a look and an answer fail as they do with no Wi-Fi: at once), and back; a second gamepad that dies with its button down; the settings gone
 * through and changed, wherever the game stands (what they were set to stays, for this page and for the next). The census plays the first four on
 * one question; here they fall into whole games.
 */
/** `14` — in every game; `14/2` — in every second one, by its number (the others count what a page that is replaced takes with it). */
const [LIFE_PRESSES, LIFE_GAMES] = (env.TM_BOTTLE_AUTOPILOT_LIFE ?? '').split('/').map((part) => Number(part) || 0);
const lifeOf = (game: number): number => game % (LIFE_GAMES || 1) === 0 ? LIFE_PRESSES : 0;
const EVERY_LIFE_EVENT = ['lid', 'restart', 'reload', 'away', 'outage', 'pad', 'settings'] as const;
/** (`_LIFE_OF=lid,restart` — these alone, in this order: a game found under one list is played again under it.) */
const LIFE_EVENTS = env.TM_BOTTLE_AUTOPILOT_LIFE_OF === undefined ? EVERY_LIFE_EVENT : EVERY_LIFE_EVENT.filter((event) => env.TM_BOTTLE_AUTOPILOT_LIFE_OF?.split(',').includes(event));
/** What a player presses at a screen that no longer answers. */
const AT_A_DEAD_SCREEN = ['Enter', 'Enter', 'ArrowRight', 'ArrowDown', 'Escape', 'Enter', 'KeyX', 'Period'] as const;
/** The settings' own keys: down a row, another category, a value turned one way and the other. */
const THROUGH_THE_SETTINGS = ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'Enter', 'KeyE', 'KeyE', 'ArrowUp'] as const;
/** The buttons a dying gamepad is left holding: A, B, the d-pad's four. */
const HELD_DOWN: ReadonlyArray<number> = [0, 1, 12, 13, 14, 15];
/** What the page says of a network that is not there, because it is not. */
const OF_THE_OUTAGE = /Failed to fetch|Unable to reach the server/;
/** A server gone silent is given up after a minute (`SUBMIT_NO_RESPONSE_MS`); nobody presses through it. */
const SILENCE_MS = 61_000;
/** What the page says of a fault because it happened. */
/** The pairs of an answer and a way this run has broken (its games in turn). */
const STRUCK = new Set<string>();
/** NO PREVIEW AT ALL: every one the page asks fails this way, the whole game — a preview is an enrichment, and no question may stand on it. */
const BLIND = ['network', 'error500', 'malformed', 'silent'].includes(env.TM_BOTTLE_AUTOPILOT_BLIND ?? '') ? env.TM_BOTTLE_AUTOPILOT_BLIND as WireFault : undefined;
/** How a request that carries no answer breaks (a refusal by the rules is an answer's). */
const ASKED_FAULTS: ReadonlyArray<WireFault> = ['network', 'error500', 'malformed', 'silent', 'overtaken'];
const OF_THE_WEATHER = /transport\/server-silent|caught by [^:]*: SyntaxError|not a waiting-for model|Error getting game data/;
/** The rivals think before they move (`TM_BOTTLE_AUTOPILOT_RIVAL=0` — every move at once, as the games before 2026-12-28 were played: one of those is replayed so). */
const RIVAL_THINKS = env.TM_BOTTLE_AUTOPILOT_RIVAL !== '0';
const LAYOUT: 'none' | 'synthetic' = env.TM_BOTTLE_AUTOPILOT_LAYOUT === 'synthetic' ? 'synthetic' : 'none';
/** The untouched spell after a game: past the arbiter's grace and the loop's twenty looks — the page's last word. */
const IDLE_MS = 25_000;

/** A lie of an instrument in one line: the two figures, where, and who held the figure back (the holds that stood, the story that waited). */
const lieSaid = (lie: {shown: string, applied: string, where: string, holds?: unknown, story?: unknown, moving?: boolean, pressed?: string, by?: string}): string =>
  `${lie.shown} / ${lie.applied} — ${lie.where}${lie.pressed === undefined ? '' : ` · pressed ${lie.pressed}`}${lie.by === undefined ? '' : ` · by ${lie.by}`}${lie.holds === undefined ? '' : ` · holds ${JSON.stringify(lie.holds)}`}${lie.story === undefined ? '' : ` · ${String(lie.story)}`}${lie.moving === true ? ' · moving' : ''}`;

/** WHICH SECTIONS STAND, and how: chips of a screen that leaves, or waits for its tokens to, promise nothing of the next press. */
const sectionsSaid = (): string => {
  type El = {className: unknown, getAttribute(name: string): string | null, hasAttribute(name: string): boolean, style: {display: string}};
  const doc = (globalThis as unknown as {window: {document: {querySelectorAll(q: string): Iterable<El>}}}).window.document;
  return [...doc.querySelectorAll('[data-motion-surface="section"], .con-colfocus')].map((el) => `${String(el.className).split(' ').slice(0, 2).join('.')}{${
    ['data-leave-waits-tokens', 'data-motion-leaving', 'data-chip-receipt'].filter((name) => el.hasAttribute(name)).map((name) => `${name}=${el.getAttribute(name)}`).join(' ')
  }${el.style.display === '' ? '' : ` display:${el.style.display}`}}`).join(' · ') || 'none';
};

function seedsOf(spec: string): Array<number> {
  const range = /^(\d+)-(\d+)$/.exec(spec);
  if (range !== null) {
    const from = Number(range[1]);
    return Array.from({length: Math.max(0, Number(range[2]) - from + 1)}, (_, i) => from + i);
  }
  return spec.split(',').map((part) => Number(part.trim())).filter((n) => Number.isFinite(n));
}
const SEEDS = seedsOf(env.TM_BOTTLE_AUTOPILOT_SEEDS ?? '1-4');
/** THE DEAL (`tests/testing/autopilotDeal.ts`): `rotate` (the default) — the scope's cards to the opening hand in turn. */
const DEAL_MODE = env.TM_BOTTLE_AUTOPILOT_DEAL ?? 'rotate';
const DEAL = DEAL_MODE === 'rotate' || DEAL_MODE === 'missing';
/** `missing` — the cards no whole game has played yet first (`UNPLAYED_CARDS`, the cards axis' worklist). */
const DEAL_SOURCE: DealSource = DEAL_MODE === 'missing' ? 'unplayed' : 'scope';
/** THE SCENARIO TABLES (`autopilotDeal.scenarioFor` — the browser pilot's own list): `auto` · `off` · `always` · a scenario's name. */
const SCENARIO = env.TM_BOTTLE_AUTOPILOT_SCENARIO ?? 'auto';

type Filed = {cls: string, shape: string, tier: string, family: string, page: number, count: number, lines: number, atMs: number, title: string, dims: Record<string, string>};
/** (`dims` — what the shape table read of the record: a net's record that cut a story is keyed by that story in the report.) */
const filed = (cls: string, tier: string, count: number, text: string, dims: Record<string, string> = {}): Filed => ({
  cls, shape: cls.split('/').slice(0, 2).join('/'), tier, family: cls.split('/')[0], page: 0, count, lines: count, atMs: 0,
  title: text.split('\n')[0].slice(0, 300), dims: {...dims},
});

describe('THE AUTOPILOT IN THE BOTTLE — whole games through the real console, on the manual clock', function() {
  // A game boots a whole application and plays it out; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(7_200_000);

  if (!ENABLED) {
    it.skip('opt-in: TM_BOTTLE_AUTOPILOT=1 (a minute or two of the laptop per game)', () => undefined);
    return;
  }

  const fs = nodeRequire()('fs') as typeof import('fs');
  const path = nodeRequire()('path') as typeof import('path');
  const outDir = path.resolve(nodeProcess().cwd(), OUT, 'cause-classes');
  fs.mkdirSync(outDir, {recursive: true});

  let bottle: ConsoleBottle | undefined;
  let restoreRandom: (() => void) | undefined;
  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
    await disposeLiveBottle();
    restoreRandom?.();
    restoreRandom = undefined;
    bottleServer().reset();
  });

  for (const n of SEEDS) {
    it(`autopilot · game ${n}`, async () => {
      const LIFE = lifeOf(n);
      const seed = `${NAME}:${n}`;
      const records: Array<Filed> = [];
      let status = 'passed';
      let played: AutopilotResult | undefined;
      let table: (BottleTable & {config?: ReturnType<ReturnType<typeof bottleServer>['bootPilotTable']>['config']}) | undefined;
      /** What the table is, in the game's line: its seats and board — or its scenario. */
      let tableWord = '';
      let why: Array<string> = [];
      let rebuilds = 0;
      let coverage: ReturnType<ConsoleBottle['coverage']>;
      let truth: ReturnType<ConsoleBottle['truth']> | undefined;
      let owner: ReturnType<ConsoleBottle['servingOwner']>;
      let stories: ReturnType<ConsoleBottle['stories']> | undefined;
      let weatherSaid = 0;
      const life: Array<typeof LIFE_EVENTS[number]> = [];
      const ofTheOutage = (row: {text: string}): boolean => life.includes('outage') && OF_THE_OUTAGE.test(row.text);
      try {
        // THE GAME'S WHOLE WORLD IS ITS SEED (as a walk's): every roll that is not the engine's own seeded one.
        restoreRandom = bottleServer().seedProcessRandom(monkeyRng(`${seed}:world`)());
        // (A SCENARIO's fixture instead of a table of its own — its seats all human, the first one the viewer.)
        const scenario = scenarioFor(n, SCENARIO);
        if (LIFE > 0) {
          bottleServer().keepSaves();
        }
        // (THE CARDS THE GAME IS FOR — a scenario's targets, or the deal's projects: the pilot steers to them.)
        let targets: ReadonlyArray<string> = [];
        let startTargets: ReadonlyArray<string> = [];
        if (scenario !== undefined) {
          table = await bottleServer().bootFixture(scenario, oneOfEachCard);
          tableWord = `scenario ${scenario}`;
          targets = SCENARIO_TARGETS[scenario];
        } else {
          const pilotTable = bottleServer().bootPilotTable(n, `-${NAME}-${n}`, DEAL, DEAL_SOURCE);
          if (DEAL) {
            const options = pilotTable.config.options;
            const dealt = dealFor(n, modulesOfOptions(options), options.preludeExtension === true, DEAL_SOURCE);
            targets = dealt.projects;
            startTargets = [...dealt.corporations, ...dealt.preludes, ...dealt.projects];
          }
          table = pilotTable;
          tableWord = `${pilotTable.config.humans}h${pilotTable.config.marsBot ? '+bot' : ''} ${String(pilotTable.config.options.boardName)}`;
        }
        // (THE PAGE OF A GAME IS NOT ONE PAGE when life goes on beside it: whoever holds it holds the one that stands now.)
        let current = await bootBottle(table, {query: 'coverage=1', layout: LAYOUT});
        const page = new Proxy({} as ConsoleBottle, {get: (_, key) => Reflect.get(current, key)});
        bottle = page;
        await page.advance(3_000);
        /** The page goes and another opens on the same table: what the one that goes had named is kept. */
        const openAnew = async (): Promise<void> => {
          for (const defect of current.liveness().defects.filter((row) => !ofTheOutage(row))) {
            records.push(filed(defect.cls, 'defect', defect.count, defect.text, defect.dims));
          }
          for (const lie of current.truth().lies) {
            records.push(filed(`truth/${lie.instrument}`, 'defect', 1, lieSaid(lie)));
          }
          if (DEBUG || LIFE > 0) {
            sayWhatIsNew();
          }
          namedSoFar.clear();
          current = await current.reload();
          current.wire.storm = weather;
          await current.advance(3_000);
        };
        let sinceLife = 0;
        const namedSoFar = new Set<string>();
        const lifeRng = monkeyRng(`${seed}:life`);
        let networkLost = false;
        /** What breaks on the wire, and how. Each page has a wire of its own: whoever opens one gives it the same weather. */
        let weather: ((answer: string) => WireFault | undefined) | undefined;
        /** (Asked after every press, and of a page about to be replaced: it takes its lines with it.) */
        const sayWhatIsNew = (): void => {
          // THE READING AID, as it happens (a page that is replaced takes its lines with it): what the page has named since the last press, after which event, and what stood.
          const named = [...page.liveness().defects.map((row) => `${row.cls} — ${row.text}`), ...page.lines().filter((line) => /\[(screen-shadow|invariant)\]/.test(line)), ...page.truth().lies.map((lie) => `truth/${lie.instrument} — ${lieSaid(lie)}`)];
          for (const word of named.filter((one) => !namedSoFar.has(one))) {
            namedSoFar.add(word);
            const asked = bottleServer().seatStory(viewer);
            const view = page.view() as {game: {gameAge: number, generation: number}, thisPlayer: {megacredits: number, tableau: ReadonlyArray<{name: string}>}} | undefined;
            console.log([`      ── NAMED ${sinceLife} press(es) after «${life[life.length - 1] ?? 'the start'}» (${life.length}) — ${word.replace(/\s+/g, ' ').slice(0, 1_500)}`,
              `         stands ${page.frames().join('>') || 'the board'} · holds ${page.ready().holds.join(' ') || 'none'} · view age ${view?.game.gameAge} g${view?.game.generation} · ${view?.thisPlayer.megacredits} M€ · asked ${bottleServer().seatTruth(viewer).waitingFor ?? 'nothing'} · tableau ${view?.thisPlayer.tableau.map((card) => card.name).join(', ')}`,
              `         the question «${asked.title}» · ${asked.answers} answers of the seat · the log: ${asked.log.join(' ¦ ').slice(0, 900)}`,
              ...(word.startsWith('truth/promise/') ? [`         the sections: ${sectionsSaid()}`] : []),
              // (By what road it came to stand here — the stack's own verbs — and where the sitting is, of its walk and of its trips to the board: #591, #592.)
              `         the road: ${page.pageModules.consoleWorkspaceStack.workspaceVerbTrail().slice(-900)}`,
              `         the sitting: ${page.pageModules.consoleParliamentFlow.parliamentSittingUp() ? 'up' : 'not up'} · ${JSON.stringify(page.pageModules.sittingWalkOwed.sittingWalkState)} · awaits ${page.pageModules.sittingWalkOwed.sittingAwaitsPlayer() ?? 'nobody'} · ` +
              `the board's trip ${JSON.stringify(page.pageModules.parliamentWorldBeat.parliamentWorldBeatState).slice(0, 300)}`,
              // (Who holds the rail back, and what the chain of reactions waits for — a figure that will not move names neither.)
              `         held ${page.pageModules.consoleResourceTransfer.heldRowsSaid() || 'nothing'} · ${page.pageModules.cardReactionStage.cardReactionWords()} · the player's own screen: ${page.pageModules.consoleResourceTransfer.playersOwnScreen() ?? 'none'}`,
              // (…the points held for a scene that shows their cause, by the scene that owes them.)
              `         the points held: ${page.pageModules.vpShareLedger.vpShareState.held.map((h) => `${h.owner} ${JSON.stringify(h.share.source)} ${h.share.points}${h.flying ? ' flying' : ''}`).join('; ') || 'none'} · ` +
              `last seeded ${JSON.stringify(page.pageModules.vpShareLedger.vpShareState.last ?? null).slice(0, 400)} · the board's own waits: ${JSON.stringify(page.pageModules.consoleRemotePlacement.remotePlacementState).slice(0, 500)}`,
              // (…and a row held for a sitting: its ledger, whether it waits for a stage, and what became of it, by the page's clock.)
              ...(word.startsWith('truth/held/') ? [`         ${page.truth().lies.filter((lie) => word.startsWith(`truth/${lie.instrument}`)).map((lie) => `stood ${lie.heldMs} ms, ${lie.busyMs ?? '?'} of them under a scene`).join(' · ')}`,
                `         the sitting's ledger, now ${Math.round((globalThis as unknown as {window: {performance: {now(): number}}}).window.performance.now())}: ` +
                `awaits ${page.pageModules.parliamentRewardBeat.parliamentRewardState.awaitingStage} · ${JSON.stringify(page.pageModules.parliamentRewardBeat.parliamentRewardDiag()).slice(-1_800)}`] : []),
              ...page.lines().slice(-8).map((line) => `         ${line.replace(/\s+/g, ' ').slice(0, 400)}`)].join('\n'));
          }
        };
        /** A gamepad takes part for a moment, presses, and is gone with the button still down: nothing of it may go on pressing. */
        const aGamepadDies = async (): Promise<void> => {
          type Pad = {id: string, index: number, connected: boolean, mapping: string, axes: Array<number>, buttons: Array<{pressed: boolean, touched: boolean, value: number}>, timestamp: number};
          const win = (globalThis as unknown as {window: {navigator: {getGamepads?: () => Array<Pad | null>}, dispatchEvent(e: object): boolean, Event: new (type: string) => object}}).window;
          const own = Object.getOwnPropertyDescriptor(win.navigator, 'getGamepads');
          const pad: Pad = {
            id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
            buttons: Array.from({length: 17}, () => ({pressed: false, touched: false, value: 0})), timestamp: 1,
          };
          let there = true;
          Object.defineProperty(win.navigator, 'getGamepads', {configurable: true, value: () => [there ? pad : null, null, null, null]});
          const says = (type: string): void => {
            win.dispatchEvent(Object.assign(new win.Event(type), {gamepad: pad}));
          };
          try {
            says('gamepadconnected');
            await page.advance(400);
            pad.buttons[HELD_DOWN[Math.floor(lifeRng() * HELD_DOWN.length)]] = {pressed: true, touched: true, value: 1};
            pad.timestamp++;
            await page.advance(150 + lifeRng() * 900);
            there = false;
            pad.connected = false;
            says('gamepaddisconnected');
            await page.advance(2_000);
          } finally {
            if (own === undefined) {
              delete win.navigator.getGamepads;
            } else {
              Object.defineProperty(win.navigator, 'getGamepads', own);
            }
          }
        };
        /** Menu, its first plate, some rows changed, and back out by B alone. */
        const throughTheSettings = async (): Promise<void> => {
          const card = (): unknown => (globalThis as unknown as {window: {document: {querySelector(q: string): unknown}}}).window.document.querySelector('.con-sys');
          await page.press('KeyM');
          await page.advance(600);
          if (card() === null) {
            return;
          }
          await page.press('Enter');
          await page.advance(600);
          for (let i = 0; i < 8; i++) {
            await page.press(THROUGH_THE_SETTINGS[Math.floor(lifeRng() * THROUGH_THE_SETTINGS.length)]);
            await page.advance(250 + lifeRng() * 500);
          }
          for (let i = 0; i < 8 && card() !== null; i++) {
            await page.press('Escape');
            await page.advance(500);
          }
          if (card() !== null) {
            records.push(filed('autopilot/settings-stay', 'defect', 1, `B eight times, and the system's card stands over the game (${page.frames().join('>') || 'the board'})`));
          }
        };
        const lifeGoesOn = async (gameId: string, seats: ReadonlyArray<{id: string}>): Promise<void> => {
          if (LIFE === 0 || ++sinceLife < LIFE) {
            return;
          }
          sinceLife = 0;
          const server = bottleServer();
          const turn = LIFE_EVENTS[(n + life.length) % LIFE_EVENTS.length];
          const event = turn === 'restart' && !server.hasSave(gameId) ? 'lid' : turn;
          life.push(event);
          if (DEBUG || env.CI === 'true') {
            console.log(`      ── LIFE: ${event} at ${page.frames().join('>') || 'the board'} · ${page.ready().holds.join(' ') || 'no hold'} · asked ${server.seatTruth(seats[0].id).waitingFor ?? 'nothing'}`);
          }
          if (event === 'reload') {
            await openAnew();
            return;
          }
          if (event === 'lid') {
            await page.sleep(3 * 3_600_000);
          } else if (event === 'outage') {
            networkLost = true;
            for (const over = page.clock.now() + 45_000 + lifeRng() * 60_000; page.clock.now() < over;) {
              await page.press(AT_A_DEAD_SCREEN[Math.floor(lifeRng() * AT_A_DEAD_SCREEN.length)]);
              await page.advance(1_500 + lifeRng() * 6_000);
            }
            networkLost = false;
            await page.advance(8_000);
          } else if (event === 'pad') {
            await aGamepadDies();
          } else if (event === 'settings') {
            await throughTheSettings();
          } else if (event === 'restart') {
            server.restart(gameId);
          } else {
            for (let moves = 0, wanted = 2 + Math.floor(lifeRng() * 14), asked = true; moves < wanted && asked;) {
              asked = false;
              for (const {id} of seats) {
                if (moves < wanted && server.seatTruth(id).waitingFor !== undefined) {
                  await server.seatAnswersRandomly(id, Math.floor(lifeRng() * 2 ** 31), 0.05);
                  asked = true;
                  moves++;
                }
              }
            }
          }
          await page.advance(4_000);
          if (page.navigationsAsked() > 0) {
            await openAnew();
          }
        };
        // PILOT-RULE first-seat
        const viewer = table.seats[0].id;
        let dumps = 0;
        // THE WEATHER: at most every n-th answer breaks, and in a way ITS KIND has not been broken in yet by this run — a storm that strikes
        // where it happens to fall breaks the draft's picks a hundred times and a trade never.
        let since = 0;
        let waited = 0;
        let sinceAside = 0;
        if (WEATHER > 0 || BLIND !== undefined || LIFE > 0) {
          weather = (answer) => {
            if (networkLost) {
              return 'network';
            }
            if (BLIND !== undefined && /^GET .*preview/.test(answer)) {
              return BLIND;
            }
            if (WEATHER === 0) {
              return undefined;
            }
            // …AND WHAT THE PAGE ASKS BESIDE THE ANSWERS (a preview, the journal, the news): every fourth, by its path. (The field's own log is
            // nobody's screen.)
            if (/^(?:GET|POST) /.test(answer)) {
              if (/field-log/.test(answer) || ++sinceAside < 4) {
                return undefined;
              }
              const way = ASKED_FAULTS.map((_, i) => ASKED_FAULTS[(n + i) % ASKED_FAULTS.length]).find((one) => !STRUCK.has(`${answer} ${one}`));
              if (way !== undefined) {
                STRUCK.add(`${answer} ${way}`);
                sinceAside = 0;
              }
              return way;
            }
            since++;
            const fault = since < WEATHER ? undefined : WIRE_FAULTS.map((_, i) => WIRE_FAULTS[(n + i) % WIRE_FAULTS.length]).find((way) => !STRUCK.has(`${answer} ${way}`));
            if (fault !== undefined) {
              STRUCK.add(`${answer} ${fault}`);
              since = 0;
            }
            return fault;
          };
          page.wire.storm = weather;
        }
        played = await autopilotGame(bottle, table.seats, seed, {
          afterPress: async () => {
            if (DEBUG || LIFE > 0) {
              sayWhatIsNew();
            }
            await lifeGoesOn((table as BottleTable).gameId, (table as BottleTable).seats);
            // (Only an ANSWER that vanished is waited out: a preview nobody brings is no wait of the player's.)
            const silent = page.wire.faulted.filter((row) => (row.fault === 'silent' || row.fault === 'lost') && row.answer !== undefined).length;
            if (silent > waited) {
              waited = silent;
              await page.advance(SILENCE_MS);
            }
          },
          maxPresses: PRESSES,
          rivalThinks: RIVAL_THINKS,
          targets,
          startTargets,
          // THE SOAK: what a page that leaks would grow by, counted at the board home once a generation.
          sample: () => {
            (globalThis as unknown as {gc?: () => void}).gc?.();
            const flow = page.flow();
            if (DEBUG) {
              // WHAT STANDS, by kind: the scopes of the tree and the DOM's classes — two samples apart say what grew.
              const count = (names: Array<string>): string => Object.entries(names.reduce((acc: Record<string, number>, name) => ({...acc, [name]: (acc[name] ?? 0) + 1}), {}))
                .filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([name, n]) => `${name}×${n}`).join(' ');
              type Node = {className: unknown, tagName: string, parentElement: Node | null};
              const els = [...(globalThis as unknown as {window: {document: {querySelectorAll(q: string): Iterable<Node>}}}).window.document.querySelectorAll('*')];
              const named = (el: Node): string => {
                if (typeof el.className === 'string') {
                  return el.className.split(' ')[0];
                }
                // (An SVG node: its tag, and the first HTML ancestor that has a class — whose picture it is.)
                let host: Node | null = el.parentElement;
                while (host !== null && typeof host.className !== 'string') {
                  host = host.parentElement;
                }
                return `${el.tagName.toLowerCase()}<${host === null ? '?' : String(host.className).split(' ')[0]}`;
              };
              console.log(`      ── SOAK gen ${bottleServer().seatTruth(viewer).generation} — scopes: ${count(flow.tree.map((line) => line.trim().split('#')[0]))} · nodes: ${count(els.map(named))}`);
            }
            return {
              nodes: (globalThis as unknown as {window: {document: {querySelectorAll(q: string): {length: number}}}}).window.document.querySelectorAll('*').length,
              scopes: flow.tree.length,
              waits: flow.waits,
              timers: page.clock.pending(),
              heapMb: Math.round((nodeProcess() as unknown as {memoryUsage(): {heapUsed: number}}).memoryUsage().heapUsed / 1e6),
            };
          },
          trace: !DEBUG ? undefined : () => `${page.frames().join('>') || '-'}|${page.pageModules.consoleDraftFlow.draftWorkspaceState.completion}|g${bottleServer().seatTruth(viewer).generation}|${bottleServer().seatTruth(viewer).waitingFor ?? '-'}|D${page.liveness().defects.reduce((sum, d) => sum + d.count, 0)}|${page.bar().replace(/\s+/g, '').slice(0, 60)}`,
          // THE READING AID (`TM_BOTTLE_AUTOPILOT_DEBUG=1`): where the door had to answer, what stood — the server's
          // truth, the page's view, the stack, the arbiter's word, the kernel's tree, the screen's own words.
          onDoor: !DEBUG ? undefined : (what, lastPresses) => {
            if (dumps++ >= 4) {
              return;
            }
            const truth = bottleServer().seatTruth(viewer);
            const doc = (globalThis as unknown as {window: {document: {querySelector(q: string): {textContent: string | null} | null}}}).window.document;
            const text = (selector: string): string => (doc.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
            console.log([
              `      ── THE DOOR · ${what} ──`,
              `      server: asks ${truth.waitingFor ?? 'nothing'} #${truth.promptId ?? '-'} · phase ${truth.phase} · generation ${truth.generation} · age ${truth.gameAge}`,
              `      page: shows ${page.view()?.waitingFor?.type ?? 'nothing'} #${page.view()?.waitingFor?.promptId ?? '-'} · frames ${page.frames().join(' > ') || 'none'} · bar «${page.bar().replace(/\s+/g, ' ').slice(0, 200)}»`,
              `      liveness: ${page.liveness().why.join(' | ') || 'ok'}`,
              // (…and whether the page SENT what was pressed: a press that never left it and an answer the server refused end at the same door.)
              `      the wire: ${page.wire.log.filter((r) => r.method === 'POST').slice(-6).map((r) => JSON.stringify(r).slice(0, 260)).join(' ¦ ') || 'nothing was sent'} · network ${networkLost ? 'lost' : 'there'} · the funnel ${JSON.stringify(page.pageModules.gameTransport.transportState).slice(0, 320)}`,
              `      readiness: frames ${page.ready().wsFrames.join(' > ')} · yielded ${page.ready().wsYielded} · holds ${page.ready().holds.join(',') || 'none'} · absorbers ${page.ready().absorbers.join(',') || 'none'}`,
              `      tree: ${page.flow().tree.slice(0, 14).join(' ¦ ')}`,
              `      draft: ${JSON.stringify({...page.pageModules.consoleDraftFlow.draftWorkspaceState, picks: undefined, meta: undefined})} · view phase ${page.view()?.game.phase} · needsToResearch ${String(page.view()?.thisPlayer.needsToResearch)} · stages ${[...((globalThis as unknown as {window: {document: {querySelectorAll(q: string): Iterable<{className: string, style: {display: string}}>}}}).window.document.querySelectorAll('.con-draftws__stage'))].map((el) => `${el.className.replace('con-draftws__stage ', '').replace('con-draftws__stage--', '')}${el.style.display === 'none' ? '(hidden)' : ''}`).join(',')}`,
              `      reveal: ${(() => {
                const el = (globalThis as unknown as {window: {document: {querySelector(q: string): {className: string, getAttribute(n: string): string | null} | null}}}).window.document.querySelector('.con-reveal');
                const o = page.pageModules.consoleWorkspaceOutcome.workspaceOutcomeState;
                return `${el === null ? 'none' : `take=${el.getAttribute('data-take')} table=${el.getAttribute('data-settlement-table')}/${el.getAttribute('data-settlement-turn')} cursor=${el.getAttribute('data-cursor-pending')} class=${el.className}`} · claim ${JSON.stringify({host: o.host, source: o.sourceCard, stage: o.stage, arrivalDone: o.arrivalDone, arrivalFlown: o.arrivalFlown, beatDone: o.beatDone})}`;
              })()}`,
              `      workspace: «${text('.con-draftws') || text('.con-hand') || text('.con-task') || text('.con-root')}»`,
              `      start: ${JSON.stringify((globalThis as unknown as {window: {__conStartDiag?: () => unknown}}).window.__conStartDiag?.() ?? 'no scene').slice(0, 1400)}`,
              `      the last presses: ${lastPresses.join('  ')}`,
              `      start state: ${(() => {
                const s = page.pageModules.consoleStartState.consoleStartState as unknown as Record<string, unknown>;
                const w = page.pageModules.consoleWorkspaceStack;
                const plain = Object.fromEntries(Object.entries(s).filter(([, v]) => v === null || ['string', 'number', 'boolean'].includes(typeof v) || (typeof v === 'object' && !(v instanceof Set) && JSON.stringify(v).length < 260)));
                return `${JSON.stringify(plain).slice(0, 1800)} · frame known ${w.workspaceFrameKnown('start')} parked ${w.workspaceFrameParked('start')} index ${w.workspaceFrameIndex('start')} nested ${w.workspaceFrameHasNested('start')}`;
              })()}`,
            ].join('\n'));
          },
        });
        // THE READING AID, the probe (`TM_BOTTLE_AUTOPILOT_PROBE=<selector>;<selector>…`, with the cap of presses as the
        // moment): where the game stands when the walk stops — each selector's elements, their chain of ancestors.
        if (DEBUG && env.TM_BOTTLE_AUTOPILOT_PROBE !== undefined) {
          type El = {className: unknown, isConnected: boolean, parentElement: El | null, getAttribute(n: string): string | null, style: {display: string}, tagName: string, children: {length: number}};
          const doc = (globalThis as unknown as {window: {document: {querySelectorAll(q: string): Iterable<El>}}}).window.document;
          const o = page.pageModules.consoleWorkspaceOutcome;
          console.log(`      ── THE PROBE at press ${played.presses} — frames ${page.frames().join(' > ')} · ready ${page.ready().wsFrames.join(' > ')} · bar «${page.bar().replace(/\s+/g, ' ').slice(0, 120)}» · ` +
            `claim ${JSON.stringify({host: o.workspaceOutcomeState.host, source: o.workspaceOutcomeState.sourceCard, stage: o.workspaceOutcomeState.stage, slot: o.workspaceOutcomeState.embedSlot, zone: o.workspaceOutcomeZone()})} · holds ${page.ready().holds.join(',')}`);
          for (const selector of env.TM_BOTTLE_AUTOPILOT_PROBE.split(';')) {
            const found = [...doc.querySelectorAll(selector)];
            console.log(`      ${selector}: ${found.length}`);
            for (const el of found.slice(0, 4)) {
              const chain: Array<string> = [];
              for (let n: El | null = el; n !== null && chain.length < 9; n = n.parentElement) {
                chain.push(`${n.tagName.toLowerCase()}.${String(n.className).split(' ').slice(0, 3).join('.')}${n.style.display === 'none' ? '[hidden]' : ''}${n.getAttribute('data-embed-slot') !== null ? `[slot=${n.getAttribute('data-embed-slot')}]` : ''}`);
              }
              console.log(`        connected ${el.isConnected} · children ${el.children.length} · ${chain.join(' < ')}`);
            }
          }
          console.log(`      tree: ${page.flow().tree.slice(0, 40).join(' ¦ ').slice(0, 3000)}`);
        }
        // THE READING AID, second half: every warn / error line of the page in order, with the dozen before each
        // line a class was named by — what led to it.
        if (DEBUG) {
          const all = bottle.lines();
          const named = /\[(liveness|wait-graph|workspace-outcome|workspace-stall|console-leak-detector|console-foreground-watchdog|screen-shadow|mandatory-gate|screen-handoff|notifications|animation-hold|start-stranded|start-shadow|invariant)\]/;
          let from = 0;
          all.forEach((line, at) => {
            if (named.test(line) && at >= from) {
              console.log([`      ── LINES ${Math.max(from, at - 12)}…${at} ──`,
                ...all.slice(Math.max(from, at - 12), at + 1).map((l) => `        ${l.replace(/\s+/g, ' ').slice(0, 700)}`)].join('\n'));
              from = at + 1;
            }
          });
        }
        await gameLastWord(bottle, played, IDLE_MS);
        const live = bottle.liveness();
        why = live.why;
        rebuilds = bottle.rebuildsAsked();
        coverage = bottle.coverage();
        owner = bottle.servingOwner();
        truth = bottle.truth();
        // THE STORIES OF THE GAME (stage 8): the page's book read after the last word — a story still open now, in a game
        // that reached its final scoring, is a promise nobody kept or named (the report's gate).
        stories = bottle.stories();
        const ofTheWeather = live.defects.filter((row) => ofTheOutage(row) || (WEATHER > 0 || BLIND !== undefined) && (row.text.includes(INJECTED) || OF_THE_WEATHER.test(`${row.cls} ${row.text}`) ||
          // (With no preview to say it, what a card will ask is not known before the press: asked after it, as the server asks.)
          (BLIND !== undefined && row.cls.startsWith('console-preselect/post-commit'))));
        weatherSaid = ofTheWeather.reduce((sum, row) => sum + row.count, 0);
        for (const defect of live.defects.filter((row) => !ofTheWeather.includes(row))) {
          records.push(filed(defect.cls, 'defect', defect.count, defect.text, defect.dims));
        }
        for (const blind of live.blind) {
          records.push(filed(blind.cls, 'info', blind.count, `(the bottle is blind here) ${blind.text}`, blind.dims));
        }
        // THE PILOT's OWN FINDINGS, as classes of the same report: a game that did not end, a page rebuilt under it.
        if (played.end === 'stuck') {
          records.push(filed(`autopilot/stuck/${played.phase}`, 'defect', 1, `${played.stuckWhy ?? 'nobody was asked and nothing moved for minutes'} — generation ${played.generation}, phase ${played.phase}`));
        }
        if (rebuilds > 0) {
          records.push(filed('autopilot/rebuilt', 'defect', rebuilds, `the page was rebuilt ${rebuilds}× inside one game (generation ${played.generation})`));
        }
        // …and a law of the screen the product broke under the walk (`refusedFirstFocus` — a pick that opened on a tile it
        // refuses): the pilot's PRODUCT rows, as the browser pilot files the same ones (`causeHarvest.file`).
        for (const finding of played.findings) {
          records.push(filed(finding.cls, 'defect', 1, finding.text));
        }
      } catch (error) {
        status = 'harness';
        records.push(filed('bottle/harness-error', 'info', 1, error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error)));
      }
      const title = `autopilot · game ${n}`;
      fs.writeFileSync(path.join(outDir, `bottle-autopilot--game-${n}-r0.json`), JSON.stringify({
        file: 'autopilot.bottle.ts', title, retry: 0, status, records,
        ...(coverage !== undefined ? {coverage} : {}),
        ...(owner !== undefined ? {owner} : {}),
        ...(truth !== undefined ? {truth} : {}),
        ...(stories !== undefined ? {stories} : {}),
        monkey: {seed, fixture: `game-${n}`, mode: 'autopilot', layout: LAYOUT, landing: 'boot', duo: false, reload: false, hidden: false, faults: [], presses: played?.presses ?? 0, perturb: {netMs: 0, cpu: 0, motion: ''}, bottle: true, why},
        autopilot: played === undefined ? undefined : {
          end: played.end, stuckWhy: played.stuckWhy, leave: played.leave, generation: played.generation, phase: played.phase, presses: played.presses, byUi: played.byUi, byApi: played.byApi,
          ...(life.length > 0 ? {life: Object.fromEntries(LIFE_EVENTS.map((event) => [event, life.filter((one) => one === event).length]))} : {}),
          passes: played.passes, seatMoves: played.seatMoves, tookMs: played.tookMs, rebuilds, table: table?.config, doors: played.doors, soak: played.soak,
          // (The input-type axis, as the browser files it — stage M ⑥: the shapes the screen answered, what the page sent.)
          shapes: played.shapes, sent: played.sent,
          // (THE STORM, counted: which way each answer broke, and what it was — a storm that broke nothing proves nothing.)
          ...(WEATHER > 0 || BLIND !== undefined ? {
            storm: (bottle?.wire.faulted ?? []).map((row) => `${row.fault} ${row.answer ?? `${row.method} ${row.url.split('?')[0].replace(/^\/(?:api\/)?/, '')}`}`),
            // (…and in the words the report sums the browser's storms by.)
            weather: {
              faults: bottle?.wire.faulted.length ?? 0, said: weatherSaid,
              submits: bottle?.wire.log.filter((row) => row.method === 'POST' && /^\/player\/input/.test(row.url)).length ?? 0,
            },
          } : {}),
          // (The cards axis — the viewer's tableau at the game's end and the plays its log names, each with who played it:
          // the bottle's own hands are its keys; the fixture's and the door's are their own columns — `cardProvenance.ts`.)
          cards: table === undefined ? [] : cardsWithProvenance(bottleServer().seatPlayed(table.seats[0].id), played.cardsBy, 'keys'),
        },
        walk: played?.log.join(' ') ?? '',
      }, null, 1));
      const defects = records.filter((record) => record.tier === 'defect');
      const sum = (row: Record<string, number>): string => Object.entries(row).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ') || '—';
      console.log(status !== 'passed' ? `      · game ${n}: HARNESS — ${records[records.length - 1].title.slice(0, 200)}` :
        `      · game ${n} [${tableWord}]: ${played?.end} in generation ${played?.generation} (${played?.phase}) · ` +
        `${played?.presses} presses, ${Math.round((played?.tookMs ?? 0) / 60_000)} min of play · by the screen: ${sum(played?.byUi ?? {})} · by the door: ${sum(played?.byApi ?? {})} · ` +
        `passes ${played?.passes.ui} by the wheel / ${played?.passes.api} by the door${defects.length > 0 ? ` · DEFECTS: ${defects.map((d) => d.cls).join(' | ')}` : ''}`);
    });
  }
});
