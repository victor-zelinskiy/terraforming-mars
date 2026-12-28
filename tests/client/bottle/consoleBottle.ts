/*
 * THE CONSOLE IN A BOTTLE — the harness (FREEZE ZERO · B3, the spike; `docs/claude/console/freeze-zero/PLAN.md` § 3.4).
 *
 * `bootBottle(table, options)` stands the REAL application against the REAL game server in one process on ONE manual
 * clock, and hands back what a replay (B4) and a model-based search (B5) are made of:
 *
 *     press(key)      the pad's one funnel — a `keydown` + `keyup` on `window`, through the console key bridge
 *     advance(ms)     the world moves: the page's and the server's timers, frames, GSAP, every microtask between
 *     view()          the view the page APPLIED            journal()   every record the page's interceptor made
 *     frames()        the workspace stack                  liveness()  the bottle's judgement of «can the player act»
 *     reload()        the page closed and opened again     digest()    what two equal runs must agree on
 *
 * ── WHAT IS REAL ─────────────────────────────────────────────────────────────────────────────────────────────────
 *  · THE APPLICATION, as `main.ts` builds it: `createVaporApp(App).mount()` — no `@vue/test-utils`, no stub, no
 *    shallow mount. `App.vue` resolves the route, fetches the view, and mounts `ConsoleShell` with every child the
 *    product mounts (the shell's 34 controllers, the workspace stack, the prompt router / admission, the supervisor's
 *    1 Hz tick with the liveness arbiter, the leak detector and the wait graph, `ConsoleBoardBinder` and the transport
 *    it starts, `GamepadLayer` and the key bridge it installs, the notification / diagnostics layers).
 *  · THE SERVER: `Game` + the routes behind `processRequest` (`server/bottleServerHost.ts`), a table from the engine's
 *    own start or an e2e fixture through `Game.deserialize`.
 *  · THE DIAGNOSTICS: the product's `DiagJournal` fed by the product's record path (`causeOf` — class and tier).
 * ── WHAT IS NOT ──────────────────────────────────────────────────────────────────────────────────────────────────
 *  · TIME — one manual clock under the kernel, the global timers, `Date`, `performance.now`, GSAP (`bottleTime.ts`).
 *  · THE WIRE — `fetch` / `XMLHttpRequest` answered by the server in-process (`bottleNet.ts`); no WebSocket
 *    (`?realtime=0`: the poll is the update signal, as on a host whose socket is down).
 *  · THE PAGE — jsdom: NO LAYOUT (every rect 0×0), no paint, no stylesheet (the LESS bundle is not loaded — a CSS
 *    animation / transition never starts and never ends), no image load, no translations (the English keys are
 *    printed). A Web Animation is a stand-in on the bottle's clock. `bottleDom.ts` lists every stand-in with the
 *    evidence that asked for it; `LAYOUT_BLIND` below lists the defect classes that are this border's, not the game's.
 *  · THE BOOT — `?fastboot=1` (the functional e2e class's own flag: no GPU warm-up, no curtain minima).
 *
 * ── A PRISTINE PAGE ──────────────────────────────────────────────────────────────────────────────────────────────
 * The client is built on MODULE state, and the unit bundle shares one module graph among all its specs. A second
 * application mounted over the first one's module state is not a page that was loaded: measured, the second bottle of
 * a process printed `[reactivity] «hand-reveal-episode» changed without a reactive edge` on presses the first took
 * clean. So a bottle's page is EVALUATED ANEW: the page side (`bottlePage.ts` and everything it reaches — the product's
 * sources, Vue, GSAP, XState, VueUse) is a bundle of its own, built beside the suite's by the unit runner, and every
 * page is that bundle required afresh (`loadPage`) — a fresh instance of everything in it, the suite keeping the
 * instances it was linked with. A spec that must reach a module of the page asks the page for it
 * (`bottle.pageModules` — `bottlePage.ts` § PAGE_MODULES). That is what `reload()` is, too: the same table, the same
 * storage, a new page.
 */
import {BottleClock, takeTime} from './bottleTime'; // (first: the `Date.now` indirection stands before any page)
import {INJECTED, BottleWire, takeWire} from './bottleNet';
import {BottlePage, screenSideOf, takePage} from './bottleDom';
import {bottleServer, nodeProcess, nodeRequire} from './bottleNode';
import type {BottleTable} from './server/bottleServerHost';
import type {BottlePageHandle, PageBeat} from './bottlePage';
import {watchStatesDrawn} from './statesDrawn';
import {fileStories, isStoryRead, StoriesFiled, StoryRead} from '../../testing/storyTally';
import type {DiagEntry} from '@/common/diagnostics/DiagnosticModel';
import type {ConsoleReadinessSnapshot} from '@/client/console/e2eReadiness';
import type {FlowCoverageReport} from '@/client/console/flowCoverageProbe';
import {commandKey} from '../../testing/autopilotHands';
import {BottleTruth, takeTruth} from './bottleTruth';
import type {PlayerViewModel} from '@/common/models/PlayerModel';

/** The keys of the console key bridge (`CONSOLE_KEY_NAV` / `CONSOLE_KEY_BUTTON`) — the pad's verbs as the monkey presses them. */
// PILOT-RULE unused-keys
export const BOTTLE_KEYS = [
  'Enter', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyQ', 'KeyE', 'Comma', 'Period', 'KeyX', 'KeyY', 'KeyR', 'KeyC', 'KeyV',
] as const;
export type BottleKey = typeof BOTTLE_KEYS[number];
/** …and the Menu button, for a road written down press by press — never a key the thumb picks («В главное меню» leaves the game). */
export type ScriptedKey = BottleKey | 'KeyM';

/** WHERE THE GAME STOOD as the page asked to navigate: the server's phase, and the page's own. `unknown`: it couldn't be read. */
export type PageLeave = {server: string, page: string};

export type BottleOptions = {
  /** Which seat of the table the page is (default: the first). */
  seat?: number,
  /** Extra query flags of the page (`waitGraphControl=strand`, `motion=0.5` …). */
  query?: string,
  /** The bottle's epoch (ms). Fixed by default — a run reads the same clock every time. */
  startMs?: number,
  /** Storage carried over from an earlier page of the same bottle (`reload()` hands it on). */
  storage?: Map<string, string>,
  /**
   * THE STORY BOOKS of the earlier pages of the same bottle, each read before its page went (`reload()` hands them on):
   * a reload is a new page and its book a new book — what the old one counted is the walk's all the same.
   */
  carriedStories?: ReadonlyArray<StoryRead>,
  /** Print every warn / error line the page makes (a debugging aid; the journal has them either way). */
  echo?: boolean,
  /**
   * `synthetic` — every displayed element has a non-empty, deterministic rect (`bottleDom.ts` § a synthetic layout):
   * flights land and the holds behind measured ends let go at their time. Default `none` — jsdom's 0×0, the border
   * the first twelve tests were measured on.
   */
  layout?: 'none' | 'synthetic',
  /**
   * A GEOMETRIC PREMISE, DECLARED (the synthetic layout only): every element matching one of these selectors — or
   * standing inside one that does — is OFF the screen: its hash rect moved a whole scatter to the right; everything
   * else keeps its rect. A synthetic rect is a hash of the element's path: a replay that needs «this face cannot be
   * seen» says so here, never by the hash's luck (`bottleDom.ts` § a geometric premise is declared).
   */
  offscreen?: ReadonlyArray<string>,
  /**
   * …and its mirror: every element matching one of these selectors — or standing inside one that does — is ON the
   * screen: its hash rect folded into the page's viewport, the same size. «Visible» is what a face, a seat or a flight's
   * end is in a browser; the scatter gives it to about 39 % of the elements, by the hash. Never the same element both
   * ways: a selector in both lists is refused at boot, an element under both throws at its first read.
   */
  onscreen?: ReadonlyArray<string>,
};

/**
 * THE FACES THE START CAN SHOW FOR A CARD — every element `ConsoleStartScene.startVisibleFace` may read: the seat's
 * card, the shelf's slot that SHOWS the card (`data-played-face`), and the shelf's slot KEYED by it that shows no other
 * card (`startShelfFace`'s fallback). A premise about «the corporation's face in the start» names all three (each a
 * subtree — the slot's `.con-splayed__face` is read through it).
 */
export const START_FACES: ReadonlyArray<string> = [
  '.con-start__embedsource-card[data-start-seat-card]',
  '.con-start__played [data-played-face]',
  '.con-start__played [data-played-key]',
];

/**
 * THE ENDS OF A SITTING'S BEATS — where the Parliament's tokens are born and where they land, each a subtree: the
 * chamber (`.con-parl` — its steps, plaques, government, receipt; the party tiles whose seals and FLIP the sitting reads),
 * the rail (`.con-res` — a row's digits, the rating cell) and the top strip (`.con-status` — a seat's chip). In a browser
 * the Parliament fills the screen and all three stand on it; left to the hash, each end is a coin, and a coin decides
 * whether a token FLIES or TICKS — how long a beat lasts, and so where the next press of a walk lands.
 */
export const SITTING_ENDS: ReadonlyArray<string> = ['.con-parl', '.con-res', '.con-status'];

/**
 * THE CLASSES THE BOTTLE IS BLIND TO — a defect line whose ONLY cause is that jsdom lays nothing out. Each row is a
 * wait for something MEASURABLE (a rect, a painted pose) that cannot come here and therefore ends on its bound; the
 * decision behind it goes on, a beat later than in a browser. They are reported apart (`BottleLiveness.blind`) and do
 * not fail the judgement. A row is added only with the line that asked for it — and the list IS the bottle's border:
 * what stands on it is the browser monkey's to judge.
 *
 * AN EXCUSE CARRIES ITS EVIDENCE AND DIES BY EVIDENCE (FREEZE ZERO, stage M ③): every row names the browser runs that
 * said «not there» (`evidence` — required, `tests/console/layoutBlindEvidence.spec.ts`), and the record it excuses carries
 * that evidence into the report (`dims.blind`); a row FALLS the day a browser of the same pass names its class, and its
 * share of a pass is ratcheted — both judged by `scripts/ci/blind-ledger.mjs` in the Autopilot's report job
 * (`tests/client/bottle/autopilotBlindBaseline.json`, which only falls).
 */
export type LayoutBlindRow = {cls: RegExp, why: string, evidence: string, unstoried?: true};

export const LAYOUT_BLIND: ReadonlyArray<LayoutBlindRow> = [
  {cls: /^wait-graph\/ceiling\/played-hero:target$/, why: '«a measurable landing slot for the card» — a 0×0 rect is no slot (`transferEndVerdict`: width ≤ 4 → empty)',
    evidence: 'the box monkey\'s baseline, 456 walks (2026-11-14) named nothing · CI Autopilot, the browser half of 7 passes 46199406607 – 46285440233 (2026-11-28/29, ≈ 312 whole games): not once · CI E2E 46279736924 (c0db7c9fb9, 1 564 tests): not once'},
  {cls: /^animation-hold\/ceiling\/parliament-vote-landing$/, why: 'the delegates\' flight between two measured figures (`ConsoleParliamentVoteMode` `flyOwnDelegate`)',
    evidence: 'the box monkey\'s baseline, 456 walks (2026-11-14) named nothing · CI Autopilot, the browser half of 7 passes 46199406607 – 46285440233 (≈ 312 whole games): not once · CI E2E 46279736924 (1 564 tests): not once'},
  // THE FIRST FULL PASS OF THE MONKEY IN THE BOTTLE (2026-11-14, 606 walks, seed `fz0`) — every row below ended a wait
  // for a MEASURED end on its ceiling, on tables where the box monkey's baseline (456 walks) named nothing.
  // ⚠ A ROW IS ADDED ONLY AFTER A REAL BROWSER SAID «not there»: two classes of that pass looked exactly as blind as
  // these (`wait-graph/ceiling/scale-step-rating:stage`, `…/card-reaction:rating-story-quiet`) and a real browser
  // named them too — they are the GAME's (the plan's worklist), and they are not rows here.
  {cls: /^wait-graph\/ceiling\/ma-price:price-end$/, why: '«the price\'s end» — the token of a milestone / award price lands on a measured cell (116 tables in the bottle, none on the box)',
    evidence: 'the box monkey\'s baseline, 456 walks (2026-11-14): none of the 116 tables · CI Autopilot 46199406607 – 46285440233: the bottle named it in every pass, the browser twins of those games never · CI E2E 46279736924 (1 564 tests): not once'},
  {cls: /^wait-graph\/ceiling\/played-hero:reward-place$/, why: '«a place for the reward» of a played card — a measured slot, the sibling of `played-hero:target`',
    evidence: 'the box monkey\'s baseline, 456 walks (2026-11-14) named nothing · CI Autopilot 46199406607 – 46285440233: the bottle named it in every pass (5 – 14 games), the browser twins never · CI E2E 46279736924 (1 564 tests): not once'},
  // (2026-11-24 — jsdom runs NO CSS animation: the take-in-place turn's `animationend` cannot come here, and the turn
  // ends on its declared ceiling. Before that wait existed the bottle stood on such a reveal for good and said
  // nothing — the autopilot's sixth game. The whole e2e suite takes cards in place in a real browser.)
  {cls: /^wait-graph\/ceiling\/reveal:take-turn$/, why: '«the end of a card\'s take turn» is the `animationend` of a CSS animation (`con-take-turn`) — jsdom has no animation clock, the turn commits at its ceiling',
    evidence: 'the whole e2e suite takes cards in place in a real browser · CI Autopilot 46199406607 – 46285440233: the bottle named it in every pass (10 – 27 games), the browser twins never · CI E2E 46279736924 (1 564 tests): not once'},
  // (2026-11-23 — the autopilot's first whole games: the monkey's fixtures never stand on a fresh table's start, the
  // autopilot always does. The whole e2e suite walks that start in a real browser and has never named it.)
  {cls: /^invariant\/broken\/start-flight:no-source$/, why: '«the corporation is carried from its source» — the source is a measured face of the start (`transferEndVerdict`); a 0×0 rect is no source, the card is revealed in place',
    evidence: 'CI Autopilot 46199406607 – 46285440233: the bottle named it in 15 of every 24 games of every pass, the browser twins never · CI E2E 46279736924 (1 564 tests — the start in every console spec): not once'},
  // (2026-11-29 — new with the merge's one flight into its seat, fe7e1b64a8: the bottle's seed ap0:155047 on
  // fc58f5d2cf. In a real browser on the box, the build of that cure: games 3021 · 594 · 653 · 629 and the start /
  // campaign / first-action specs — 118 tests — said no `start-emerge` line at all.)
  {cls: /^invariant\/broken\/start-emerge:no-geometry$/, why: '«the card is carried into its seat» — a flight between the MEASURED face and the measured seat (`reseatCards`); a 0×0 face and a 0×0 seat are no pair, the card is seated with no flight',
    evidence: 'the box on the build of fe7e1b64a8\'s cure: games 3021 · 594 · 653 · 629 and the start / campaign / first-action specs, 118 tests — not one line · CI Autopilot 46248849748 – 46285440233: the bottle named it in every pass, the browser twins never · CI E2E 46279736924: not once'},
  {cls: /^wait-graph\/overdue\/admission:host:card-arrival$/, why: 'the arrival of a drawn card into the dock is a flight to a measured slot; the admission block that waits for it runs to its bound',
    evidence: 'the box monkey\'s baseline, 456 walks (2026-11-14) named nothing · CI Autopilot 46199406607 – 46285440233 (≈ 312 browser games): not once · CI E2E 46279736924 (1 564 tests): not once'},
  // (The bonus gain's `wait-graph/ceiling/start-bonus:visible-source` stood here until FREEZE ZERO's stage 8 — and three
  // real browsers named it, games 317 · 602 · 682: issue #161. The wait is gone; the gain is the story
  // `token:start-bonus` of the book, a MEASURED class, and this page's harness declares «no layout» (`bottlePage.ts` →
  // `setStoryWorld`). Its due's ceiling over the ends it could not see is booked BLIND in the book — and THE NET KEEPS
  // ITS LINE (a book never makes a net go quiet): that line, carrying no story, is this border's. The same due over the
  // game's OWN state — the start scene never back — carries the story the book judged, and is the bottle's to judge.)
  {cls: /^presentation-ledger\/story-due\/bonus-gain$/, unstoried: true, why: '«the ends of «Фора»\'s wave seen» — the shelf card and the rail rows are ends whose rects are VISIBLE (`transferEndVerdict`); a 0×0 rect is no end, and the gain\'s due runs out over them (its story booked blind: the record names none)',
    evidence: 'three real browsers named the old wait (games 317 · 602 · 682, issue #161) — the WAIT is gone, the story is the book\'s; this row excuses only its unstoried line · CI Autopilot 46199406607 – 46285440233 (≈ 312 browser games): not once · CI E2E 46279736924: not once'},
  // (2026-11-26 — CI's autopilot run 45761070587, games 249 – 296: the bottle named it five times, the real browser on the
  // same seeds never.)
  {cls: /^invariant\/broken\/console-start:summary-tiles-unmeasured$/, why: '«the start\'s summary tiles are measured» — a 0×0 rect is no measure',
    evidence: 'CI Autopilot 45761070587 (games 249 – 296) and 46199406607 – 46285440233: the bottle named it in 15 of every 24 games of every pass, the browser on the same seeds never · CI E2E 46279736924 (1 564 tests): not once'},
  {cls: /^wait-graph\/ceiling\/board-card-bonus:hover$/, why: '«the end of the lift rise» of the board card bonus — a GSAP rise the wait counts in painted frames (61, `ConsoleBoardCardBonusLayer.waitForHover`); the bottle\'s frames and the motion\'s clock part (one game in 48)',
    evidence: 'CI Autopilot 45313803575 (24 games) and 46199406607 – 46285440233: the bottle named it in most passes (4 – 11 games), the browser twins never · CI E2E 46279736924 (1 564 tests): not once'},
  // (2026-11-28 — the freeze gate's seed of the day, `d20261128:habitat-science-pluto2` (issues #194 / #195): the same
  // take — Habitat Science's ledger, Luna and Pluto twice, the sealed places and their turns — walked in a real browser
  // on the box (`console-draw-one-batch-sealed-ledger`, twice): not one line.)
  {cls: /^wait-graph\/ceiling\/reveal:place-standing$/, why: '«the place standing painted and still» needs the place\'s rect WIDER than 2 px across two probes (`ConsoleRevealOverlay.waitPlaceStanding`) — a 0×0 rect never stands',
    evidence: 'the box, `console-draw-one-batch-sealed-ledger` twice on the seed of the day `d20261128:habitat-science-pluto2` (issues #194 / #195): not one line · CI Autopilot 46199406607 – 46285440233 (≈ 312 browser games): not once · CI E2E 46279736924: not once'},
  {cls: /^wait-graph\/ceiling\/reveal:seal-gone$/, why: '«the break of the settlement seal» is started by the discard\'s TOUCHDOWN on the sealed place — a flight to a measured place, which a 0×0 rect never receives',
    evidence: 'the box, `console-draw-one-batch-sealed-ledger` twice on `d20261128:habitat-science-pluto2`: not one line · CI Autopilot 46199406607 – 46285440233 (≈ 312 browser games): not once · CI E2E 46279736924: not once'},
];

/**
 * IS THIS RECORD THE BORDER'S? Its class is a row of `LAYOUT_BLIND` — and, for a row that is `unstoried`, the record
 * names no story (`dims.story`): a net's line that carries a story's tail was JUDGED by the book (its wait stood on the
 * game's own state, never on a rect) and is the bottle's to judge, whatever its class.
 */
export function layoutBlind(cls: string, dims: Readonly<Record<string, string>>): boolean {
  return layoutBlindRow(cls, dims) !== undefined;
}

/** …and the row that excuses it (its evidence travels with the record), or `undefined`. */
export function layoutBlindRow(cls: string, dims: Readonly<Record<string, string>>): LayoutBlindRow | undefined {
  return LAYOUT_BLIND.find((row) => row.cls.test(cls) && (row.unstoried !== true || dims.story === undefined));
}

export type BottleLiveness = {
  /** The bottle's judgement: the server's question is served by a surface that accepts, or something is in flight, and no net acted. */
  ok: boolean,
  /** Why not (empty when `ok`). */
  why: Array<string>,
  /**
   * THE SCREEN ITSELF, apart from what the journal named: the game screen is not there, the page shows another
   * question than the server asks with nothing on the wire, no surface accepts and nothing is in flight, the question
   * is stranded. Empty — the server's question is on screen before a surface that takes it (or something is on its way).
   */
  standing: Array<string>,
  /** The SERVER's truth for the seat. */
  asked: string | undefined,
  /** The page's applied view agrees with it (the same prompt serial). */
  viewInSync: boolean,
  /** The supervisor's last heartbeat (what the arbiter saw at its last tick). */
  beat: PageBeat | undefined,
  /**
   * Every `defect`-tier record (and every error) of the page's journal so far — the ones the bottle can judge — with
   * the dimensions the shape table read (a net's record that cut a story is keyed by that story there: `dims.story`).
   */
  defects: Array<{cls: string, count: number, text: string, dims: Record<string, string>}>,
  /** …and the ones it cannot (`LAYOUT_BLIND`): named, never failing. */
  blind: Array<{cls: string, count: number, text: string, dims: Record<string, string>}>,
};

export type ConsoleBottle = {
  table: BottleTable,
  /** The PAGE's own instances of the modules a replay reaches into (`bottlePage.ts` § PAGE_MODULES). */
  pageModules: typeof import('./bottlePage').PAGE_MODULES,
  seatId: string,
  /** The page's world: jsdom's 0×0, or the synthetic layout (`BottleOptions.layout`) — what `expectGeometry` asks first. */
  layout: 'none' | 'synthetic',
  clock: BottleClock,
  wire: BottleWire,
  /** ONE press of the pad (down + up), then every microtask. Returns the key bridge's own echo of it. */
  press(key: ScriptedKey): Promise<string>,
  /**
   * THE KEY HELD: down; after `ms`, `repeats` auto-repeats 50 ms apart (the system's own, marked `repeat`); up. The world moves meanwhile. What the
   * bridge said of the DOWN edge.
   */
  hold(key: ScriptedKey, ms: number, repeats: number): Promise<string>,
  /** The world moves by `ms` of the bottle's clock. */
  advance(ms: number): Promise<void>,
  /**
   * THE PAGE IS NOT LOOKED AT for `ms` (the monkey's `hidden` perturbation — freeze zero, stage 1): no frame is
   * painted, timers wake once a second (`BottleClock.advanceUnpainted`). `hidden: true` is a HIDDEN TAB — the
   * document says so (`visibilityState`, `visibilitychange` on the way out and on the way back); `false` is a window
   * BEHIND ANOTHER, which no event announces. Nothing is pressed meanwhile.
   */
  away(ms: number, hidden: boolean): Promise<void>,
  /**
   * THE MACHINE IS PUT TO SLEEP for `ms` and wakes: the clock leaps, nothing ran meanwhile (`BottleClock.leap`), the document is told of both ends.
   */
  sleep(ms: number): Promise<void>,
  /** Advance until `done()` holds (checked after every `stepMs`), at most `maxMs`. Returns whether it held. */
  until(done: () => boolean, maxMs?: number, stepMs?: number): Promise<boolean>,
  /** The view the page applied (the root's `playerView`). */
  view(): PlayerViewModel | undefined,
  screen(): string,
  /** The workspace stack, outermost first: `kind:phase`. */
  frames(): Array<string>,
  /** The page's journal (every record), and the raw warn / error lines in order. */
  journal(): ReadonlyArray<DiagEntry>,
  lines(): ReadonlyArray<string>,
  ready(): ConsoleReadinessSnapshot,
  liveness(): BottleLiveness,
  /** The kernel's tree and wait table (the evidence of a red). */
  flow(): {tree: Array<string>, waits: number},
  /** How many times the LAST LINE asked for the page to be replaced — `reload()` is how a test serves the ask. */
  rebuildsAsked(): number,
  /**
   * How many times THIS page asked to navigate (the final screen's way out, a rematch, a reload of its own). A browser
   * would have left it there; the bottle can't, and its curtain stands (`monkeyWalk.ts` § pageLeft).
   */
  navigationsAsked(): number,
  /**
   * EACH of those asks, in order, with the game's phase as it was made. It is read inside the page's own call, never
   * later: a game that ends meanwhile must not make a leave from its middle look like the final one (#257).
   */
  pageLeaves(): ReadonlyArray<PageLeave>,
  /** A STATE DIGEST of the page for determinism checks: no wall clock, no id — what two equal runs must agree on. */
  digest(): string,
  /** The command bar's text (what the player is offered) — a walk's eyes. */
  bar(): string,
  /**
   * THE VERBS THE COMMAND BAR OFFERS RIGHT NOW, as keys of the pad: each enabled command of the bar by its glyph
   * (A → Enter, B → Escape, X, Y, LB / RB, LT / RT, L3 / R3), with whether the bar marks it hot. What a player's eyes
   * read before a press — a guided walk presses what is offered far more often than what is not.
   */
  offered(): Array<{key: BottleKey, hot: boolean, label: string}>,
  /**
   * THE BOOK OF THE OFFERED VERBS (`inputEcho.takenByVerb`): for each one, how many of its presses a handler TOOK and nothing on the page answered. The
   * page's own judge (a mutation of the document in the two frames after the button is let go) — `litVerbs.bottle.ts` asks it after every press.
   */
  unansweredVerbs(): Readonly<Record<string, number>>,
  /** How much of the kernel's state space this page walked (`__conCoverage()` — only when booted with `coverage=1`). */
  coverage(): FlowCoverageReport | undefined,
  /** Every instrument of this page against the server's last view (`bottleTruth.ts`). */
  truth(): BottleTruth,
  /** THE ONE FUNCTION's measure (`__conServingOwner()` — stage 2): how often `servingOwnerOf` agreed with what painted. */
  servingOwner(): {looks: number, rows: Record<string, Record<string, number>>, disagreements: Array<Record<string, unknown>>} | undefined,
  /**
   * THE STORIES OF THE WALK (stage 8 — `tests/testing/storyTally.ts`): every page's story book of this bottle — the
   * pages a reload replaced, then the one that stands — summed into the block a walk files beside its records. The
   * world is the bottle's own declaration: NO LAYOUT (a measured story's layout reason is booked blind, never told).
   */
  stories(): StoriesFiled,
  /** One wait on each source of time the client has (GSAP, the kernel, the frames) — `BottlePageHandle.timeProbe`. */
  timeProbe(): ReturnType<BottlePageHandle['timeProbe']>,
  /** ANOTHER SEAT'S MOVE through the server's own door (its plainest: a pass, or the plainest legal answer). What it did, or `undefined` when that seat is asked nothing. */
  otherSeatMoves(seat: number): Promise<string | undefined>,
  /**
   * THE SEAT GOES ON ON ANOTHER DEVICE: as many moves as there are seeds, by the server's own door and between two looks of this page — this seat's while it is
   * asked, else another seat's, so that the game goes on under it. What was done, move by move.
   */
  goOnElsewhere(seeds: ReadonlyArray<number>): Promise<Array<string>>,
  /** The page is closed and opened again on the same table (storage kept) — the bottle is replaced by the returned one. */
  reload(): Promise<ConsoleBottle>,
  dispose(): Promise<void>,
};

const START_MS = Date.UTC(2026, 0, 1);
let live: ConsoleBottle | undefined;

/**
 * THE PAGE'S BUNDLE — `bottlePage.ts` and everything it reaches (the product's sources, Vue, GSAP, XState, VueUse, the
 * suite's layer), built by the unit runner as a CommonJS file of its own beside the suite's bundle
 * (`scripts/client-tests.mts` § the bottle's page). The runner names it on `globalThis` before the suite loads.
 */
function pageBundle(): string {
  const file = (globalThis as {__TM_BOTTLE_PAGE__?: string}).__TM_BOTTLE_PAGE__;
  if (file === undefined) {
    throw new Error('the bottle\'s page bundle is not built — run a bottle through the unit runner (`npm run test:bottle`, `npm run test:client:one -- <bottle>`)');
  }
  return file;
}

type PageFactory = (exports: object, require: unknown, module: {exports: object}, filename: string, dirname: string) => void;
let pageFactory: PageFactory | undefined;

/**
 * A page, evaluated anew. The bundle is COMPILED ONCE per process (a `vm.Script` of its CommonJS body) and RUN once
 * per page: every run is a fresh instance of every module inside it, while the compiled code is shared — what a page
 * costs is the application's own objects, never another copy of an 18 MB program (a `require` per page recompiled it,
 * and the search's few hundred pages ran the process out of heap).
 */
async function loadPage(): Promise<{page: typeof import('./bottlePage'), restore: () => void}> {
  const file = pageBundle();
  if (pageFactory === undefined) {
    const fs = nodeProcess().getBuiltinModule('node:fs') as {readFileSync(file: string, encoding: 'utf8'): string};
    const vm = nodeProcess().getBuiltinModule('node:vm') as {Script: new (code: string, options: {filename: string}) => {runInThisContext(): unknown}};
    const body = fs.readFileSync(file, 'utf8');
    pageFactory = new vm.Script(`(function (exports, require, module, __filename, __dirname) {${body}\n})`, {filename: file}).runInThisContext() as PageFactory;
  }
  const module = {exports: {}};
  pageFactory.call(module.exports, module.exports, nodeRequire(), module, file, file.replace(/[\\/][^\\/]*$/, ''));
  return {page: module.exports as typeof import('./bottlePage'), restore: () => undefined};
}

/**
 * Dispose WHATEVER bottle stands — the one a test holds, or one a walk left behind (a reload replaces the bottle
 * inside the walk; a throw after it leaves the test's own handle pointing at the page that is already gone).
 */
export async function disposeLiveBottle(): Promise<void> {
  await live?.dispose();
}

export async function bootBottle(table: BottleTable, options: BottleOptions = {}): Promise<ConsoleBottle> {
  if (live !== undefined) {
    throw new Error('one bottle at a time — dispose the previous one (the document and the globals are the process\'s)');
  }
  const server = bottleServer();
  const seat = table.seats[options.seat ?? 0];
  const query = `id=${seat.id}&fastboot=1&realtime=0${options.query !== undefined ? '&' + options.query : ''}`;
  const layout = options.layout ?? 'none';
  const dom: BottlePage = takePage(nodeRequire(), `http://bottle.local/player?${query}`, options.storage, layout,
    {offscreen: options.offscreen ?? [], onscreen: options.onscreen ?? []});
  const clock = takeTime(options.startMs ?? START_MS);
  const wire = takeWire(server, clock);
  // (Over the wire, under the page: the reader hears every view the page's own requests bring back.)
  const truth = takeTruth();
  const lines: Array<string> = [];
  const loaded = await loadPage();
  const leaves: Array<PageLeave> = [];
  const phase = (read: () => string | undefined): string => {
    try {
      return read() ?? 'unknown';
    } catch {
      return 'unknown'; // (no such seat, no page yet: what can't be read is never `end`)
    }
  };
  let page: BottlePageHandle;
  try {
    page = loaded.page.openPage(clock, lines, options.echo === true, () => {
      leaves.push({server: phase(() => server.seatTruth(seat.id).phase), page: phase(() => page.view()?.game.phase)});
    });
  } catch (error) {
    loaded.restore();
    truth.giveBack();
    wire.giveBack();
    clock.giveBack();
    dom.giveBack();
    throw error;
  }
  /** The page's book, as data — or why it could not be read (a reader never breaks the walk it reads). */
  const readStories = (): {read?: StoryRead, why?: string} => {
    try {
      const read: unknown = page.stories();
      return isStoryRead(read) ? {read} : {why: 'the page\'s book answered something that is not its snapshot'};
    } catch (error) {
      return {why: `the page's book threw when it was read: ${error instanceof Error ? error.message : String(error)}`};
    }
  };
  /** The browser's word on the tab: the document says it, and tells whoever listens. */
  const sayVisibility = (state: 'hidden' | 'visible'): void => {
    Object.defineProperty(document, 'visibilityState', {value: state, configurable: true});
    Object.defineProperty(document, 'hidden', {value: state === 'hidden', configurable: true});
    // (The PAGE's own `Event` - the process has one of its own, and jsdom refuses it.)
    const PageEvent = (window as unknown as {Event: new (type: string) => Event}).Event;
    document.dispatchEvent(new PageEvent('visibilitychange'));
  };
  const bar = (): string => (document.querySelector('.con-cmdbar, .con-bar, [data-command-bar]')?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const offered = (): Array<{key: BottleKey, hot: boolean, label: string}> => {
    const out: Array<{key: BottleKey, hot: boolean, label: string}> = [];
    for (const cmd of document.querySelectorAll('.con-cmdbar__cmd')) {
      if (cmd.classList.contains('con-cmdbar__cmd--disabled')) {
        continue;
      }
      const label = (cmd.querySelector('.con-cmdbar__label')?.textContent ?? '').trim();
      for (const nth of [...cmd.querySelectorAll('.gp-glyph')].keys()) {
        const key = commandKey(cmd.getAttribute('data-cmd'), nth);
        if (key !== undefined) {
          out.push({key, hot: cmd.classList.contains('con-cmdbar__cmd--hot'), label});
        }
      }
    }
    return out;
  };

  /** (Opt-in: what the page ever drew — `statesDrawn.ts`.) */
  let endStates: () => void = () => undefined;
  const bottle: ConsoleBottle = {
    table,
    pageModules: loaded.page.PAGE_MODULES,
    seatId: seat.id,
    layout,
    clock,
    wire,
    press: async (key) => {
      const KeyEvent = (globalThis as unknown as {KeyboardEvent: new (type: string, init: object) => Event}).KeyboardEvent;
      const before = page.echo().seq;
      window.dispatchEvent(new KeyEvent('keydown', {code: key, key, bubbles: true, cancelable: true}));
      // The DOWN edge's echo is the press's (a nav key has no press edge of its own; the release is a second event).
      const down = page.echo();
      // PILOT-RULE bottle-tap
      // PILOT-RULE no-dpad-repeat
      window.dispatchEvent(new KeyEvent('keyup', {code: key, key, bubbles: true, cancelable: true}));
      await clock.drain();
      const seen = down.last;
      // `unseen` = the bridge is not installed (no console screen stands) or the key is not one of its keys.
      return down.seq === before || seen === undefined ? 'unseen' : `${seen.outcome}${seen.absorbedBy !== undefined && seen.absorbedBy.length > 0 ? ':' + seen.absorbedBy.join('+') : ''}`;
    },
    hold: async (key, ms, repeats) => {
      const KeyEvent = (globalThis as unknown as {KeyboardEvent: new (type: string, init: object) => Event}).KeyboardEvent;
      const before = page.echo().seq;
      window.dispatchEvent(new KeyEvent('keydown', {code: key, key, bubbles: true, cancelable: true}));
      const down = page.echo();
      const seen = down.last;
      await clock.advance(ms);
      for (let i = 0; i < repeats; i++) {
        window.dispatchEvent(new KeyEvent('keydown', {code: key, key, repeat: true, bubbles: true, cancelable: true}));
        await clock.advance(50);
      }
      window.dispatchEvent(new KeyEvent('keyup', {code: key, key, bubbles: true, cancelable: true}));
      await clock.drain();
      return down.seq === before || seen === undefined ? 'unseen' : seen.outcome;
    },
    advance: (ms) => clock.advance(ms),
    sleep: async (ms) => {
      sayVisibility('hidden');
      await clock.drain();
      clock.leap(ms);
      sayVisibility('visible');
      await clock.drain();
    },
    away: async (ms, hidden) => {
      if (hidden) {
        sayVisibility('hidden');
      }
      await clock.advanceUnpainted(ms);
      if (hidden) {
        sayVisibility('visible');
      }
      await clock.drain();
    },
    until: async (done, maxMs = 30_000, stepMs = 100) => {
      for (let waited = 0; waited <= maxMs; waited += stepMs) {
        if (done()) {
          return true;
        }
        await clock.advance(stepMs);
      }
      return done();
    },
    view: () => page.view(),
    screen: () => page.screen(),
    frames: () => page.frames(),
    journal: () => page.journal(),
    lines: () => lines,
    ready: () => page.ready(),
    liveness: () => {
      const truth = server.seatTruth(seat.id);
      const view = page.view();
      const why: Array<string> = [];
      const viewInSync = view !== undefined && view.waitingFor?.promptId === truth.promptId;
      const beat = page.beat();
      const named = page.journal()
        .filter((entry) => entry.cause?.tier === 'defect' || entry.kind === 'error')
        // (The words of a refusal the bottle itself put on the wire are the bottle's, never a finding.)
        .filter((entry) => !(wire.faulted.length > 0 && entry.text.includes(INJECTED)))
        .map((entry) => ({cls: entry.cause?.cls ?? `error/${entry.family}`, count: entry.count, text: entry.text.slice(0, 240), dims: {...entry.cause?.dims ?? {}}}));
      const defects = named.filter((entry) => !layoutBlind(entry.cls, entry.dims));
      // (The excuse travels with the record — the row's evidence, printed by the report beside the class's count.)
      const blind = named.filter((entry) => layoutBlind(entry.cls, entry.dims))
        .map((entry) => ({...entry, dims: {...entry.dims, blind: layoutBlindRow(entry.cls, entry.dims)?.evidence ?? ''}}));
      if (page.screen() !== 'player-home') {
        why.push(`the game screen does not stand (screen: ${page.screen()})`);
      }
      if (!viewInSync && wire.inFlight() === 0 && !page.requestInProgress()) {
        why.push(`the page shows prompt #${view?.waitingFor?.promptId ?? 'none'}, the server asks #${truth.promptId ?? 'none'} (${truth.waitingFor ?? 'nothing'}) and nothing is on the wire`);
      }
      if (truth.waitingFor !== undefined) {
        if (beat === undefined) {
          why.push('the supervisor has not ticked (no heartbeat)');
        } else if (!beat.accepting && beat.inFlight.length === 0) {
          why.push(`asked «${truth.waitingFor}» — no surface accepts and nothing is in flight (frames: ${beat.frames.join(';') || 'none'})`);
        }
        if (page.stranded() !== undefined) {
          why.push(`the question is STRANDED: ${page.stranded()}`);
        }
      }
      const standing = [...why];
      for (const defect of defects) {
        why.push(`${defect.cls} ×${defect.count}: ${defect.text.split('\n')[0]}`);
      }
      if (clock.errors.length > 0) {
        why.push(`${clock.errors.length} task(s) threw: ${String(clock.errors[0])}`);
      }
      return {ok: why.length === 0, why, standing, asked: truth.waitingFor, viewInSync, beat, defects, blind};
    },
    flow: () => ({tree: page.tree(), waits: page.waits()}),
    rebuildsAsked: () => page.rebuildsAsked(),
    navigationsAsked: () => page.navigationsAsked(),
    pageLeaves: () => [...leaves],
    digest: () => {
      const view = page.view();
      const truth = server.seatTruth(seat.id);
      return [
        `screen=${page.screen()}`,
        `phase=${truth.phase} gen=${truth.generation} age=${truth.gameAge} asked=${truth.waitingFor ?? 'none'}`,
        `view.age=${view?.game.gameAge ?? '-'} view.asked=${view?.waitingFor?.type ?? 'none'}`,
        `frames=${page.frames().join(';')}`,
        `holds=${page.ready().holds.join(',')}`,
        `stranded=${page.stranded() ?? 'no'}`,
        `quiet=${Math.round((clock.now() - page.progressAt()) / 1000)}`,
        `dom=${document.body.querySelectorAll('*').length}`,
        `bar=${bar().slice(0, 80)}`,
        `journal=${page.journal().map((entry) => `${entry.cause?.cls ?? entry.kind}×${entry.count}`).join(',')}`,
      ].join(' | ');
    },
    bar,
    offered,
    unansweredVerbs: () => Object.fromEntries(Object.entries(page.echo().takenByVerb).map(([verb, book]) => [verb, book.unmoved])),
    truth: () => truth.book(),
    coverage: () => (window as unknown as {__conCoverage?: () => FlowCoverageReport}).__conCoverage?.(),
    servingOwner: () => (window as unknown as {__conServingOwner?: () => {looks: number, rows: Record<string, Record<string, number>>, disagreements: Array<Record<string, unknown>>}}).__conServingOwner?.(),
    stories: () => {
      const now = readStories();
      return fileStories([...(options.carriedStories ?? []).map((read) => ({read, atEnd: false})), ...(now.read !== undefined ? [{read: now.read, atEnd: true}] : [])],
        now.why !== undefined ? [now.why] : [], {layout: false});
    },
    timeProbe: () => page.timeProbe(),
    otherSeatMoves: async (index) => {
      const moved = await server.otherSeatMoves(table.seats[index].id);
      if (moved !== undefined && moved.answer.status !== 200) {
        throw new Error(`the server refused seat ${index}'s ${moved.did}: ${moved.answer.status} ${moved.answer.body.slice(0, 200)}`);
      }
      await clock.drain();
      return moved?.did;
    },
    goOnElsewhere: async (seeds) => {
      const did: Array<string> = [];
      for (const seed of seeds) {
        const own = table.seats.findIndex(({id}) => id === seat.id);
        const asked = [own, ...table.seats.keys()].find((index) => server.seatTruth(table.seats[index].id).waitingFor !== undefined);
        if (asked === undefined) {
          break;
        }
        const moved = await server.seatAnswersRandomly(table.seats[asked].id, seed, 0.05);
        did.push(`${asked === own ? 'own' : `seat ${asked}`}:${moved?.did ?? 'nothing'}`);
      }
      return did;
    },
    reload: async () => {
      const storage = dom.storage;
      const at = clock.now();
      // (The page's book is read BEFORE it goes — as a browser's document is at its `pagehide`: what stands open stands
      // where the page left it, never ended by the teardown of a page nobody closed.)
      const read = readStories().read;
      const carriedStories = [...(options.carriedStories ?? []), ...(read !== undefined ? [read] : [])];
      await bottle.dispose();
      return bootBottle(table, {...options, storage, startMs: at, carriedStories});
    },
    dispose: async () => {
      if (live !== bottle) {
        return;
      }
      // (Read before the page goes: a premise declared both ways threw at its read — a reader may have swallowed it.)
      const conflicts = dom.premiseConflicts();
      endStates();
      await page.close();
      truth.giveBack();
      wire.giveBack();
      clock.giveBack();
      dom.giveBack();
      loaded.restore();
      live = undefined;
      if (conflicts.length > 0) {
        throw new Error(`the page read ${conflicts.length} element(s) under a geometric premise declared both ways — the first: ${conflicts[0]}`);
      }
    },
  };
  live = bottle;
  endStates = watchStatesDrawn(table.gameId);
  await page.settle();
  return bottle;
}

/**
 * THE LOAN's RETURNS THIS PAGE FILED (#200 — `consoleMandatoryGate` § THE ACKNOWLEDGEMENT OF A FLOW's BEAT IS A LOAN):
 * the records of its own journal of the class `mandatory-gate/loan-returned/<flow>` — a defect by tier, the line that
 * names an ending that took a flow's workspace without the flow's answer. A road the product serves files none. Read
 * from the JOURNAL, never from the process's output: the bottle prints no warn of the page, so a line absent there is
 * no evidence at all.
 */
export function loanReturnsFiled(bottle: ConsoleBottle): Array<string> {
  return bottle.journal()
    .filter((entry) => entry.cause?.cls.startsWith('mandatory-gate/loan-returned/') === true)
    .map((entry) => `${entry.cause?.cls ?? ''} ×${entry.count}: ${entry.title}`);
}

/**
 * A GEOMETRIC PREMISE, ASSERTED where the verdict stands on it (`BottleOptions.offscreen` / `onscreen` declare what the
 * world is; this says it IS so, at the moment it matters — a selector the product no longer renders, a declaration
 * that does not reach the element read, a page booted without it): every DISPLAYED element matching `selectors` (one
 * selector, or any of a list) stands on the screen (`'on'`) or off it (`'off'`) by the test every reader of a visible
 * end makes (`screenSideOf` — `transferEndVerdict`'s arithmetic), and AT LEAST ONE stands — a premise about nothing is
 * no premise. The synthetic layout only: with no layout nothing is anywhere. Returns how many elements it read.
 */
export function expectGeometry(bottle: ConsoleBottle, selectors: string | ReadonlyArray<string>, side: 'on' | 'off', what: string): number {
  if (bottle.layout !== 'synthetic') {
    throw new Error(`${what} — a geometric premise asked of a page with no layout (every rect 0×0): boot it with \`layout: 'synthetic'\``);
  }
  const selector = typeof selectors === 'string' ? selectors : selectors.join(', ');
  const read = [...document.querySelectorAll(selector)]
    .filter((el) => el.getClientRects().length > 0)
    .map((el) => ({el, rect: el.getBoundingClientRect()}))
    .map(({el, rect}) => ({el, rect, side: screenSideOf(rect, window)}));
  if (read.length === 0) {
    throw new Error(`${what} — no displayed element matches \`${selector}\`: a premise about nothing is no premise`);
  }
  const wrong = read.filter((r) => r.side !== side);
  if (wrong.length > 0) {
    const named = wrong.slice(0, 4).map(({el, rect, side: stands}) =>
      `<${el.tagName.toLowerCase()} class="${(el.getAttribute('class') ?? '').slice(0, 60)}"> ${stands} at ${Math.round(rect.left)},${Math.round(rect.top)}`);
    throw new Error(`${what} — ${wrong.length} of ${read.length} element(s) of \`${selector}\` do not stand ${side} the screen ` +
      `(the viewport ${window.innerWidth} × ${window.innerHeight}): ${named.join('; ')}`);
  }
  return read.length;
}

/** A seeded generator for walks (mulberry32 — the engine's own `SeededRandom` lives on the server side of the bottle). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
