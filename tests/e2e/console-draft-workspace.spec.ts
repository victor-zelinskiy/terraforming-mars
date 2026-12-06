import {test, expect, Page, APIRequestContext} from './consoleTest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {cinematicBeat, fillPicks, focusCard, NO_PAYMENT, press, pressUntil, pressUntilVisible, reloadConsole, sendPlayerInput, settle, submitSummary, summaryVisible, waitStepDealSettled, walkToSummary} from './consoleStart';
import {readSettled} from './settledRead';
import {armWitness, pageNow} from './witness';

/**
 * THE DRAFT WORKSPACE («ДРАФТ») — the between-generations draft + research
 * buy as ONE console workspace flow.
 *
 * Player 1 lives on a real 4K TV-profile page and plays the whole flow with
 * the pad grammar; player 2 answers over `player/input` (the same endpoint,
 * the same responses — the API is the second human, never a shortcut).
 *
 * What this pins down:
 *  · the workspace (not a modal) opens when the draft begins: HUD + rail +
 *    dock stay, the flow rail shows the REAL pick count;
 *  · a pick physically lands on the «ОТОБРАНО» shelf and the leftovers pass
 *    on; the waiting state is calm and names both neighbors;
 *  · a reload mid-draft hydrates straight into the same state (no replay);
 *  · LT opens the drafted-cards sub-stage; a packet arriving DURING the
 *    inspect never tears it; B returns to the live packet;
 *  · the research buy rises inside the same workspace (financial strip,
 *    toggle picks, RT commit), bought cards fly to the dock, the terminal
 *    «ГОТОВО» beat plays, and the board returns.
 *
 * FLAKE ZERO: each state is judged on ONE settled read of the workspace
 * (`settledSurface` — its status block is measured), the pass turn and the
 * inspect's leave are RECORDED from before the press (`armWitness`), and every
 * press is act → verify (`pressUntil`) — no pause stands in for a state.
 */

const OUT_DIR = path.resolve('screenshots', 'draft-workspace');

function newGameConfig(opts: {customCorporationsList?: Array<string>, bannedCards?: Array<string>} = {}) {
  return {
    players: [
      {name: 'First', color: 'red', beginner: false, handicap: 0, first: true},
      {name: 'Second', color: 'green', beginner: false, handicap: 0, first: false},
    ],
    expansions: {
      corpera: true, promo: false, venus: false, colonies: false,
      prelude: false, prelude2: false, turmoil: false, community: false,
      ares: false, moon: false, pathfinders: false, ceo: false,
      starwars: false, underworld: false, deltaProject: false,
    },
    board: 'tharsis', seed: 0.42, randomFirstPlayer: false, clonedGamedId: undefined,
    undoOption: false, showTimers: false, fastModeOption: false, showOtherPlayersVP: false,
    testMode: true, aresExtremeVariant: false, politicalAgendasExtension: 'Standard',
    solarPhaseOption: false, removeNegativeGlobalEventsOption: false, modularMA: false,
    draftVariant: true, initialDraft: false, preludeDraftVariant: false, ceosDraftVariant: false,
    startingCorporations: 2, shuffleMapOption: false, randomMA: 'No randomization', includeFanMA: false,
    soloTR: false, customCorporationsList: [], bannedCards: [], includedCards: [], customColoniesList: [],
    customPreludes: [], requiresMoonTrackCompletion: false, requiresVenusTrackCompletion: false,
    moonStandardProjectVariant: false, moonStandardProjectVariant1: false, altVenusBoard: false,
    escapeVelocity: undefined, twoCorpsVariant: false, customCeos: [], startingCeos: 3, startingPreludes: 4,
    ...opts,
  };
}

async function shoot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(OUT_DIR, {recursive: true});
  await page.screenshot({path: path.join(OUT_DIR, `${name}.png`)});
}

type WirePrompt = {
  type: string,
  title?: unknown,
  min?: number,
  options?: Array<WirePrompt>,
  cards?: Array<{name: string}>,
  spaces?: Array<string>,
  amount?: number,
};
type WireModel = {game: {phase: string}, waitingFor?: WirePrompt};

async function modelOf(request: APIRequestContext, id: string): Promise<WireModel> {
  return (await request.get(`/api/player?id=${id}`)).json();
}

/** A generic answer for the road to (and out of) generation 1 — the pass is
 *  preferred the moment it is offered, so the generation ends fast. */
function roadAnswer(prompt: WirePrompt): Record<string, unknown> {
  switch (prompt.type) {
  case 'initialCards':
    // corp sub-prompt: min 1 → the first corporation; projects: min 0 → none.
    return {
      type: 'initialCards',
      responses: (prompt.options ?? []).map((sub) => ({
        type: 'card',
        cards: (sub.cards ?? []).slice(0, sub.min ?? 1).map((c) => c.name),
      })),
    };
  case 'or': {
    const options = prompt.options ?? [];
    const passIdx = options.findIndex((o) => typeof o.title === 'string' && o.title.includes('Pass'));
    if (passIdx !== -1) {
      return {type: 'or', index: passIdx, response: {type: 'option'}};
    }
    return {type: 'or', index: 0, response: roadAnswer(options[0])};
  }
  case 'option':
    return {type: 'option'};
  case 'space':
    return {type: 'space', spaceId: (prompt.spaces ?? [])[0]};
  case 'card':
    return {type: 'card', cards: (prompt.cards ?? []).slice(0, Math.max(prompt.min ?? 1, 1)).map((c) => c.name)};
  case 'payment':
    return {type: 'payment', payment: {...NO_PAYMENT, megacredits: prompt.amount ?? 0}};
  default:
    throw new Error(`road: unhandled prompt type ${prompt.type}`);
  }
}

/**
 * End generation 1: P1 passes ON THE REAL UI (the RT quick wheel — the open
 * page must see its own move, an API answer behind a held prompt is a state
 * the client never polls out of), then P2 passes over the API. The LAST pass
 * flips the game into DRAFTING while P1's page is live — the entrance the
 * whole workspace is about.
 */
async function passIntoDrafting(page: Page, request: APIRequestContext, firstId: string, secondId: string): Promise<void> {
  // P1's pass: HOLD RT (the quick wheel is press-release: a quick tap commits
  // the CENTER slot), steer to the 'down' slot («Пас»), release to commit.
  // Press-verify-retry: the server model is the only truth about the pass.
  // Every step waits for its STATE, never a pause: the held RT has opened the
  // wheel before the arrow goes; the arrow's release (the quick-select commit
  // edge) has taken the wheel down before RT is let go (bounded — a refused
  // slot keeps it standing, and the server's verdict decides); the pass is
  // the server moving on, given its whole window.
  const passed = async (): Promise<boolean> => {
    const m1 = await modelOf(request, firstId);
    return m1.game.phase !== 'action' || m1.waitingFor === undefined || m1.waitingFor.type !== 'or';
  };
  const wheel = page.locator('.con-quick').first();
  let passedOnUi = false;
  for (let i = 0; i < 5 && !passedOnUi; i++) {
    await page.keyboard.down('Period');
    await wheel.waitFor({state: 'visible', timeout: 5_000}).catch(() => undefined);
    await page.keyboard.press('ArrowDown');
    await wheel.waitFor({state: 'detached', timeout: 3_000}).catch(() => undefined);
    await page.keyboard.up('Period');
    passedOnUi = await expect.poll(passed, {timeout: 8_000, intervals: [400]}).toBe(true).then(() => true, () => false);
  }
  if (!passedOnUi) {
    // The honest fallback: pass P1 over the API and RELOAD the page so it
    // learns about its own consumed prompt (an open client never polls while
    // it holds a required prompt) — the draft's pending action then derives
    // on the fresh page (the plate; A opens the workspace).
    console.log('[drive] UI pass did not land — falling back to API pass + reload');
    const m1 = await modelOf(request, firstId);
    if (m1.game.phase === 'action' && m1.waitingFor !== undefined) {
      await sendPlayerInput(request, firstId, roadAnswer(m1.waitingFor) as never);
    }
    await reloadConsole(page);
  }
  // P2's turn arrives once P1's generation is over; pass it over the API.
  for (let i = 0; i < 40; i++) {
    const m2 = await modelOf(request, secondId);
    if (m2.game.phase === 'drafting') {
      return;
    }
    if (m2.game.phase === 'action' && m2.waitingFor !== undefined) {
      await sendPlayerInput(request, secondId, roadAnswer(m2.waitingFor) as never);
    } else {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error('never reached the drafting phase');
}

/**
 * A pick on the REAL UI, press-verify-retry: a press landing on a busy frame
 * (the arrival cinematic, the pick beat) is deliberately consumed, so the
 * server model is the only truth about whether the pick LANDED.
 */
async function pickOnUi(page: Page, request: APIRequestContext, id: string): Promise<void> {
  type M = WireModel & {draftedCards?: Array<unknown>};
  const before = ((await modelOf(request, id)) as M).draftedCards?.length ?? 0;
  const landed = async (): Promise<boolean> => {
    const m = await modelOf(request, id) as M;
    const drafted = m.draftedCards?.length ?? 0;
    const wf = m.waitingFor as (WirePrompt & {optional?: boolean}) | undefined;
    return drafted > before || m.game.phase === 'research' || wf === undefined || wf.optional === true;
  };
  // ACT → VERIFY: a retry happens only when the server shows no pick for the press's WHOLE window — never a second A
  // on whatever the first one opened because the answer was a beat late.
  if (!await pressUntil(page, 'Enter', landed, {tries: 10, settleMs: 1500})) {
    throw new Error('the pick never landed on the UI');
  }
}

/** The second player's current prompt (asserting it is a card pick). */
async function secondPicksFirstCard(request: APIRequestContext, id: string): Promise<void> {
  const model = await modelOf(request, id);
  const wf = model.waitingFor;
  expect(wf?.type, `second player expected a draft pick, got ${wf?.type}`).toBe('card');
  const first = (wf?.cards ?? [])[0];
  expect(first).toBeDefined();
  await sendPlayerInput(request, id, {type: 'card', cards: [first!.name]});
}

/** What the workspace is showing (painted surfaces only). */
async function surface(page: Page) {
  return page.evaluate(() => {
    const painted = (sel: string): boolean => {
      const el = document.querySelector(sel);
      return el !== null && (el as HTMLElement).checkVisibility({opacityProperty: true, visibilityProperty: true});
    };
    return {
      workspace: painted('.con-draftws'),
      pick: painted('.con-draftws__stage--pick'),
      wait: painted('.con-draftws__stage--wait'),
      buy: painted('.con-draftws__stage--buy'),
      inspect: painted('.con-draftws__stage--inspect'),
      done: painted('.con-draftws__stage--done'),
      packetSlots: document.querySelectorAll('.con-draftws__stage--pick .con-cards__slot').length,
      buySlots: document.querySelectorAll('.con-draftws__stage--buy .con-cards__slot').length,
      inspectSlots: document.querySelectorAll('.con-draftws__stage--inspect .con-cards__slot').length,
      shelfCards: document.querySelectorAll('.con-draftws__shelf-slot').length,
      shelfSeats: document.querySelectorAll('.con-draftws__shelf-seat').length,
      railItems: document.querySelectorAll('.con-jrail [data-phase="picks"] .con-jrail__item').length,
      railDone: document.querySelectorAll('.con-jrail [data-phase="picks"] .con-jrail__item--done').length,
      railPresentation: document.querySelector('.con-jrail')?.getAttribute('data-presentation') ?? '',
      finstrip: painted('[data-draft-wallet]'),
      hud: painted('.con-status'),
      rail: painted('.con-res'),
      dock: painted('.con-handdock'),
      passReadout: (document.querySelector('.con-draftws__pass') as HTMLElement | null)?.innerText?.replace(/\s+/g, ' ') ?? '',
      statusLine: (document.querySelector('.con-draftws__statusbar') as HTMLElement | null)?.innerText?.replace(/\s+/g, ' ') ?? '',
      // The availability block must FIT its reserved two-row zone — a clipped
      // RU line (the zone is overflow:hidden) would be invisible to a text
      // probe, so measure the box against its content.
      statusClipped: (() => {
        const bar = document.querySelector<HTMLElement>('.con-draftws__statusbar');
        const block = document.querySelector<HTMLElement>('.con-draftws__statusbar .con-dread');
        if (bar === null || block === null) {
          return false;
        }
        const inner = block.getBoundingClientRect();
        const outer = bar.getBoundingClientRect();
        return inner.height - outer.height > 1 || inner.width - outer.width > 1 ||
          block.scrollHeight - block.clientHeight > 1 || block.scrollWidth - block.clientWidth > 1;
      })(),
      crumb: (document.querySelector('.con-draftws .con-wshead') as HTMLElement | null)?.innerText?.replace(/\s+/g, ' ').slice(0, 120) ?? '',
      taskHostBands: document.querySelectorAll('.con-task-host:not(.con-task-host--embedded)').length,
      trayPopover: document.querySelectorAll('.con-drafttray').length,
    };
  });
}

/** `surface` AT REST — the one read a state is judged on (its status block is MEASURED: two equal reads a frame apart). */
async function settledSurface(page: Page, what: string): Promise<Awaited<ReturnType<typeof surface>>> {
  return readSettled(page, () => surface(page), {message: what});
}

/**
 * A LIVE TWO-SEAT TABLE WITH P1 SEATED AS HELION, WALKED TO ITS RESEARCH PURCHASE's PAYMENT: the pregame, generation 1,
 * the draft's three picks, ONE card marked on the buy and RT — the server answers with a `payment` (Helion's heat) and
 * withholds the bought card behind it. Returns the two seats; the page stands on the buy with the payment asked.
 */
async function helionToPayment(page: Page, request: APIRequestContext): Promise<{first: {id: string, name: string}, second: {id: string, name: string}}> {
  const created = await request.post('/api/creategame', {data: newGameConfig({
    // Custom corporations are dealt OFF THE TOP of the corp deck: P1's two
    // options lead with Helion, and the wizard walk takes the focused
    // (first) corporation. Verified after the deployment — the deal is the
    // one thing a config cannot fully force.
    customCorporationsList: ['Helion', 'Teractor', 'CrediCor', 'ThorGate'],
  })});
  expect(created.ok(), `create-game failed: ${created.status()}`).toBeTruthy();
  const model = await created.json() as {players: Array<{id: string, name: string}>};
  const first = model.players.find((p) => p.name === 'First')!;
  const second = model.players.find((p) => p.name === 'Second')!;

  // ── The pregame + generation 1, exactly as the main tour drives them.
  await page.goto(`/player?id=${first.id}&console=1&consoleProfile=tv`);
  await page.waitForSelector('.con-start__frame', {timeout: 45_000});
  await page.waitForSelector('.con-load', {state: 'detached'}).catch(() => {});
  await walkToSummary(page, {
    onStep: async (p, kind) => {
      if (kind === 'corporation') {
        // TARGET Helion by name, never «the focused card»: testMode deals
        // EIGHT corporations, and which seat the on-top custom list lands
        // in is not reproducible — a blind Enter seated P2 as Helion on
        // one run and the whole scenario silently degraded to a plain buy.
        await waitStepDealSettled(p);
        expect(await focusCard(p, 'Helion'),
          'Helion must be in P1\'s corporation deal (customCorporationsList on top)').toBeTruthy();
        await press(p, 'Enter', 600);
      } else if (kind === 'project') {
        await fillPicks(p, 0);
      }
    },
  });
  expect(await summaryVisible(page), 'the wizard walk must end on the summary').toBeTruthy();
  await submitSummary(page);
  for (let i = 0; i < 20; i++) {
    const m2 = await modelOf(request, second.id);
    if (m2.game.phase === 'drafting' || m2.waitingFor === undefined) {
      break;
    }
    await sendPlayerInput(request, second.id, roadAnswer(m2.waitingFor) as never);
  }
  await page.waitForSelector('.con-start--ceremony', {timeout: 60_000});
  const startRoot = page.locator('.con-start');
  await pressUntil(page, 'Enter', async () => await startRoot.count() === 0, {tries: 25, settleMs: 1300});
  await expect.poll(() => startRoot.count(), {message: 'the start workspace released after the deployment'}).toBe(0);
  // The scenario is only real with Helion in P1's OWN seat (P2's public
  // tableau also says «Helion», so a model-wide search is a false green) AND
  // heat to spend at the buy (+3 heat production pays out as gen 1 ends).
  const seated = await modelOf(request, first.id) as WireModel &
    {thisPlayer?: {heat?: number, tableau?: Array<{name?: string}>}};
  expect((seated.thisPlayer?.tableau ?? []).some((c) => c.name === 'Helion'),
    `P1 must be seated as Helion, got: ${JSON.stringify((seated.thisPlayer?.tableau ?? []).map((c) => c.name))}`).toBeTruthy();
  await passIntoDrafting(page, request, first.id, second.id);

  // ── The draft: A opens the workspace off the plate; three interactive
  //    pick rounds (the 4th card auto-passes by the rules).
  expect(await pressUntil(page, 'Escape', async () => await page.locator('.con-mandatory').count() > 0,
    {tries: 45, settleMs: 1500}), 'the draft\'s plate presented').toBe(true);
  await press(page, 'Enter', 900);
  await page.waitForSelector('.con-draftws', {timeout: 45_000});
  await cinematicBeat(page, 2200,
    'the packet-turn beat INSIDE the draft chain — the flip must PLAY before the next pick, and quiet arrives before it arms');
  await pickOnUi(page, request, first.id);
  await secondPicksFirstCard(request, second.id);
  await expect.poll(async () => (await surface(page)).packetSlots, {timeout: 30_000}).toBe(3);
  await cinematicBeat(page, 2200,
    'the packet-turn beat INSIDE the draft chain — the flip must PLAY before the next pick, and quiet arrives before it arms');
  await pickOnUi(page, request, first.id);
  await secondPicksFirstCard(request, second.id);
  await expect.poll(async () => (await surface(page)).packetSlots, {timeout: 30_000}).toBe(2);
  await cinematicBeat(page, 2200,
    'the packet-turn beat INSIDE the draft chain — the flip must PLAY before the next pick, and quiet arrives before it arms');
  await pickOnUi(page, request, first.id);
  await secondPicksFirstCard(request, second.id);
  await expect.poll(async () => (await surface(page)).buy, {timeout: 45_000}).toBeTruthy();
  await settle(page, {timeoutMs: 25_000});

  const heatNow = ((await modelOf(request, first.id)) as WireModel & {thisPlayer?: {heat?: number}}).thisPlayer?.heat ?? 0;
  expect(heatNow, 'Helion must hold heat at the buy — that is what makes the server ask for payment').toBeGreaterThan(0);

  // ── Buy ONE card; RT commits. The server's answer is the PAYMENT prompt
  //    (never a granted hand): verify the commit on that fact — with Helion
  //    `needsToResearch` stays true until the payment resolves, so the main
  //    tour's flag would read «never committed» over a perfect commit.
  const pickedCount = async () => page.locator('.con-draftws__stage--buy .con-cards__slot--picked').count();
  await pressUntil(page, 'Enter', async () => await pickedCount() >= 1, {tries: 6, settleMs: 1000});
  await expect.poll(pickedCount, {message: 'one card selected for purchase'}).toBe(1);
  let paymentAsked = false;
  for (const deadline = Date.now() + 90_000; !paymentAsked && Date.now() < deadline;) {
    // Into the stage that commits only — a STATE, bounded per round.
    const buyUp = await expect.poll(async () => (await surface(page)).buy, {timeout: 5_000}).toBe(true).then(() => true, () => false);
    if (!buyUp) {
      continue;
    }
    await press(page, 'Period', 1400);
    const m = await modelOf(request, first.id);
    paymentAsked = m.waitingFor?.type === 'payment';
  }
  expect(paymentAsked, 'the buy commit must be answered with a SelectPayment (Helion heat)').toBeTruthy();
  await shoot(page, 'helion-01-payment-asked');
  return {first, second};
}

test.describe('draft workspace · the between-generations flow', () => {
  test.use({viewport: {width: 3840, height: 2160}});

  test('picks → shelf → waits → purchase → done, all inside ONE workspace', async ({page, request}) => {
    test.setTimeout(600_000);
    // Helion is BANNED from this tour on purpose: the deal is random (seed is
    // ignored — tests.md), and a Helion P1 with post-production heat turns the
    // buy's answer into a SelectPayment — `needsToResearch` then stays true
    // and the RT-commit verify below reads a perfect commit as «never
    // landed». That whole scenario has its own test right after this one.
    const created = await request.post('/api/creategame', {data: newGameConfig({bannedCards: ['Helion']})});
    expect(created.ok(), `create-game failed: ${created.status()}`).toBeTruthy();
    const model = await created.json() as {players: Array<{id: string, name: string}>};
    const first = model.players.find((p) => p.name === 'First')!;
    const second = model.players.find((p) => p.name === 'Second')!;

    // ── The pregame: P1 walks the real wizard (TV profile), P2 answers over
    //    the API; then both pass generation 1 over the API (P1's page follows).
    await page.goto(`/player?id=${first.id}&console=1&consoleProfile=tv`);
    await page.waitForSelector('.con-start__frame', {timeout: 45_000});
    await page.waitForSelector('.con-load', {state: 'detached'}).catch(() => {});
    await walkToSummary(page, {
      onStep: async (p, kind) => {
        if (kind === 'corporation') {
          await press(p, 'Enter', 600);
        } else if (kind === 'project') {
          await fillPicks(p, 0);
        }
      },
    });
    expect(await summaryVisible(page), 'the wizard walk must end on the summary').toBeTruthy();
    await submitSummary(page);
    // P2 answers their setup over the API, so P1's deployment is not held by
    // the table; THEN P1 plays the deployment out on the real UI — the start
    // workspace must RELEASE before the draft (its phase root would otherwise
    // still own the screen).
    for (let i = 0; i < 20; i++) {
      const m2 = await modelOf(request, second.id);
      console.log(`[p2 road ${i}] phase=${m2.game.phase} wf=${m2.waitingFor?.type ?? '(none)'}`);
      if (m2.game.phase === 'drafting' || m2.waitingFor === undefined) {
        break;
      }
      await sendPlayerInput(request, second.id, roadAnswer(m2.waitingFor) as never);
    }
    // The deployment opens once the table is ready; play the corporation out
    // on the REAL UI so the start workspace releases its phase root (the
    // draft must stand on a clean stack, exactly as in live play).
    await page.waitForSelector('.con-start--ceremony', {timeout: 60_000});
    const startRoot = page.locator('.con-start');
    // A through the deployment until the start releases — act → verify, each press given its whole window.
    await pressUntil(page, 'Enter', async () => await startRoot.count() === 0, {tries: 25, settleMs: 1300});
    await expect.poll(() => startRoot.count(), {message: 'the start workspace released after the deployment'}).toBe(0);
    await passIntoDrafting(page, request, first.id, second.id);

    // ── 1 · THE PENDING ACTION: the workspace does NOT auto-open on the
    //    phase flip any more. The draft registers a pending MANDATORY action;
    //    its plate presents only after the ordinary-notification feed has
    //    fully finished (P2's pass card, the new-generation card — B flushes
    //    them faster than their TTL), and only the player's A opens the
    //    workspace. B while the plate is not up (act → verify — never a press
    //    inside a poll), ~90 s of it.
    expect(await pressUntil(page, 'Escape', async () => await page.locator('.con-mandatory').count() > 0,
      {tries: 45, settleMs: 1500}), 'the draft\'s plate presented').toBe(true);
    await expect.poll(() => page.locator('.con-draftws').count(), {message: 'the workspace never opens uninvited'}).toBe(0);
    await shoot(page, '00-draft-announce');
    // THE BOARD UNDER THE PENDING DRAFT IS NOT A SECTION. The footer's tuck is on here (the drafting phase), and the
    // docked hand's layer keeps its WHOLE shape: the section's cut («no card pixel between a section and the bar») is
    // keyed on the section's own class, never on the tuck — on the tuck it cut the hand's crown on this very board.
    await expect(page.locator('.con-root'), 'the premise: the drafting phase tucks the footer').toHaveClass(/con-root--footer-behind/);
    await expect(page.locator('.con-root'), 'no section stands on the board').not.toHaveClass(/con-root--dock-under-section/);
    const boardLane = await readSettled(page, () => page.locator('.con-handreveal-layer').evaluateAll(
      (layers) => layers.map((el) => getComputedStyle(el).clipPath)), {settle: false, message: 'the hand layer\'s shape on the board'});
    console.log('[draft board lane]', JSON.stringify(boardLane));
    expect(boardLane.filter((clip) => clip !== 'none' && !/^inset\(0px( 0px){0,3}\)$/.test(clip)), 'the hand\'s layer is whole on the board').toEqual([]);
    // A — the one explicit door into the draft, act→verify→retry. A single
    // blind press is not enough here and never was: the announce plate is
    // presented on the ordinary feed's schedule, so an A landing while the
    // plate is still arriving is consumed by design — and the spec then spent
    // 45 s staring at the plate it had just failed to open.
    expect(await pressUntilVisible(page, 'Enter', '.con-draftws', {tries: 6, settleMs: 1200}),
      'A never opened the draft workspace').toBeTruthy();
    await settle(page, {timeoutMs: 20_000}); // the deal cinematic holds release when it lands
    let s = await settledSurface(page, 'the first packet');
    console.log('[first packet]', JSON.stringify(s));
    await shoot(page, '01-first-packet');
    expect(s.workspace, 'the draft workspace stands').toBeTruthy();
    expect(s.pick, 'the pick stage is the visible zone').toBeTruthy();
    expect(s.packetSlots, 'the whole packet is on stage').toBe(4);
    expect(s.railItems, 'the flow rail mirrors the real pick count').toBe(4);
    expect(s.hud && s.rail && s.dock, 'HUD + player rail + hand dock stay put').toBeTruthy();
    expect(s.taskHostBands, 'no standalone modal rises over the workspace').toBe(0);
    expect(s.trayPopover, 'the old tray popover never mounts here').toBe(0);
    expect(s.passReadout.length, 'the pass readout names the neighbor').toBeGreaterThan(0);
    // THE RACK IS A CONSTANT: the collection zone stands at its full, final
    // size before a single card is taken — 0/4 states how far the draft runs,
    // and every later state has the exact same geometry (so the pick flight
    // always measures a seat that was already there). It used to collapse to
    // a bare caption at zero, which is the one moment that statement matters.
    expect(s.shelfCards, 'nothing collected yet').toBe(0);
    expect(s.shelfSeats, 'the prepared rack shows every seat of the draft').toBe(4);

    // ── 1b · AVAILABILITY PARITY (compact ⇄ fullscreen). When the focused
    //    card carries an availability status (the shared CardAvailabilityPanel
    //    under the spread — «пока не выполнено» amber / «уже не выполнить»
    //    red), X-fullscreen must show the SAME severity and the SAME primary
    //    reason in its «ДОСТУПНОСТЬ» panel; a card with nothing to say shows
    //    NO panel at all (never an empty container). One view-model feeds
    //    both, so a mismatch here is a wiring regression, not a copy drift.
    //    The READING ROW (T10 · CE) always names the card; the verdict is its
    //    line-variant block, present only when there is something to say.
    const compactAvail = await page.evaluate(() => {
      const el = document.querySelector('.con-draftws__statusbar .con-dread .con-cardavail');
      if (el === null) {
        return undefined;
      }
      const severity = el.getAttribute('data-severity') ?? '';
      return severity === 'clear' ? undefined : {
        severity,
        line: (el.querySelector('.con-cardavail__text') as HTMLElement | null)?.innerText?.replace(/\s+/g, ' ') ?? '',
      };
    });
    // The name is the one thing the zone ALWAYS states, in both states.
    await expect.poll(() => page.locator('.con-draftws__statusbar .con-dread__name').count(), {message: 'the status zone names the focused card whatever its verdict'}).toBe(1);
    await press(page, 'KeyX', 2600); // X — fullscreen (the open flight settles)
    await page.waitForSelector('dialog.con-zoom[open]', {timeout: 20_000});
    await settle(page);
    const panelAvail = await page.evaluate(() => {
      const el = document.querySelector('.con-zoom-sidecol .con-cardavail--panel');
      return el === null ? undefined : {
        severity: el.getAttribute('data-severity') ?? '',
        first: (el.querySelector('.con-cardavail__reason .con-cardavail__text') as HTMLElement | null)?.innerText?.replace(/\s+/g, ' ') ?? '',
      };
    });
    console.log('[availability parity]', JSON.stringify({compactAvail, panelAvail}));
    if (compactAvail !== undefined) {
      expect(panelAvail, 'the fullscreen shows the availability panel for a flagged card').toBeTruthy();
      expect(panelAvail?.severity, 'same severity in both densities').toBe(compactAvail.severity);
      // ONE model, TWO lengths: the rail speaks the compact counter form
      // («Метки 1/3»), the fullscreen keeps the full sentence — both must
      // exist; byte-equality is exactly what the card-status contract broke.
      expect(compactAvail.line.length, 'the rail states a compact reason').toBeGreaterThan(0);
      expect((panelAvail?.first ?? '').length, 'the fullscreen states the detailed reason').toBeGreaterThan(0);
    } else {
      expect(panelAvail, 'no status → no panel (never an empty container)').toBeUndefined();
    }
    await shoot(page, '01b-availability-fullscreen');
    await press(page, 'Escape', 1800); // B — back to the pick, selection intact
    await expect.poll(async () =>
      await page.locator('dialog.con-zoom[open]').count(), {timeout: 15_000}).toBe(0);

    // ── 2 · THE FIRST PICK: A commits, the hero lands on the shelf, the rest
    //    passes on; P2 has not picked yet → the calm waiting state.
    //    The PASS is a physical turn: the leaving cards rotate through a real
    //    intermediate rotateY (never a one-frame face→back swap) — witnessed
    //    by RECORDING the flip children's computed matrix through the exit
    //    (`armWitness`, armed before the press: every frame and every write of
    //    the product is observed, so a starved renderer slows the turn but can
    //    never hide it; the reader returns what stands NOW, the fold is below).
    //
    //    The A/B REFERENCE — a CONTROL for «does this page run a rotateY right now at all». The pass turn is a WAAPI
    //    animation (the slots carry `__passFlip` and one live Animation), so the control is one too: a visible 40×56
    //    element turned by the same kind of animation over the same window, created ONCE by the reader the moment the
    //    turn first stands (a write on change only — never on every call). It USED to be a slot with the pass
    //    classes, flipped by a CSS animation that no longer exists — it read 0° in every run, green ones included
    //    (rerun 2026-09-30: real slots 82°, reference 0°), so it could not tell a starved compositor (the WAAPI
    //    animations stay PENDING for the whole window: real 0°, reference 0°) from the hidden-stage regression it
    //    exists for (real 0°, reference turning).
    type FlipSeen = {
      /** Passing flip children on stage (0 — the turn is not under way, or it is over). */
      slots: number,
      /** The largest rotateY among them now, in whole degrees. */
      maxAngle: number,
      /** Any of them mid-turn (15° … 165°). */
      mid: boolean,
      /** The control's angle now (0 before the turn first stands). */
      ref: number,
      /** The first child's animation, for the trail: marked + live count / play state @ its own clock. */
      clock: string,
    };
    const flipWitness = await armWitness<FlipSeen>(page, 'draft-pass-flip', () => {
      const w = window as unknown as {__flipRef?: HTMLElement};
      const angOf = (tf: string): number => {
        if (!tf.startsWith('matrix3d')) {
          return 0;
        }
        const m = tf.slice(9, -1).split(',').map(Number);
        return Math.acos(Math.max(-1, Math.min(1, m[0]))) * 180 / Math.PI;
      };
      const els = Array.from(document.querySelectorAll<HTMLElement>('.con-draftws__slot--passing .con-draftws__slot-flip'));
      if (els.length > 0 && w.__flipRef === undefined) {
        const ref = document.createElement('div');
        ref.style.cssText = 'position:fixed;left:4px;top:4px;width:40px;height:56px;opacity:0.02;pointer-events:none;';
        document.body.appendChild(ref);
        ref.animate([{transform: 'rotateY(0deg)'}, {transform: 'rotateY(180deg)'}], {duration: 1200, fill: 'forwards'});
        w.__flipRef = ref;
      }
      const angles = els.map((el) => angOf(getComputedStyle(el).transform));
      const head = els[0];
      const anims = head === undefined ? [] : (head.getAnimations?.() ?? []);
      // The clock trace: does the animation's own currentTime ADVANCE while the transform stays flat? (frozen clock =
      // paused/throttled timeline; advancing clock + flat transform = keyframes resolve to nothing at runtime).
      const marked = head !== undefined && (head as unknown as {__passFlip?: boolean}).__passFlip === true ? 'M' : 'x';
      const a = anims[0];
      return {
        slots: els.length,
        maxAngle: Math.round(Math.max(0, ...angles)),
        mid: angles.some((ang) => ang > 15 && ang < 165),
        ref: w.__flipRef === undefined ? 0 : Math.round(angOf(getComputedStyle(w.__flipRef).transform)),
        clock: head === undefined ? '' :
          `${marked}${anims.length}/${a === undefined ? 'x' : `${a.playState}@${Math.round(Number(a.currentTime ?? -1))}`}`,
      };
    });
    // The page's motion scale — the turn's own clock (`consoleMotionMs`), so the fold below judges it in its units.
    const motionScale = await page.evaluate(() =>
      Number(getComputedStyle(document.documentElement).getPropertyValue('--motion-scale')) || 1);
    await pickOnUi(page, request, first.id);
    await expect.poll(async () => (await surface(page)).wait, {timeout: 20_000}).toBeTruthy();
    const flipRecord = await flipWitness.stop();
    await page.evaluate(() => (window as unknown as {__flipRef?: HTMLElement}).__flipRef?.remove());
    // THE FOLD. How long the passing children STOOD (first sighting → the first state with none — the page's clock):
    // the first slot's turn rides a 260 ms delay and is mid-angle until 68 % of its 820 ms (both motion-scaled), so
    // children that stood past that point had their whole mid-turn on stage — and the record saw every frame of it.
    const passing = flipRecord.filter((r) => r.v.slots > 0);
    const firstSeen = passing[0]?.t;
    const leftAt = firstSeen === undefined ? undefined : flipRecord.find((r) => r.t >= firstSeen && r.v.slots === 0)?.t;
    const stoodMs = firstSeen === undefined ? 0 : (leftAt ?? await pageNow(page)) - firstSeen;
    const firstTurnEndsMs = (260 + 0.68 * 820) * motionScale;
    const flip = {
      states: passing.length,
      mid: passing.filter((r) => r.v.mid).length,
      max: Math.max(0, ...passing.map((r) => r.v.maxAngle)),
      refMax: Math.max(0, ...flipRecord.map((r) => r.v.ref)),
      stoodMs, firstTurnEndsMs,
      ts: passing.slice(0, 40).map((r) => `${r.t - (firstSeen ?? 0)}:${r.v.maxAngle}:${r.v.clock}`),
    };
    console.log('[pass-flip]', JSON.stringify(flip));
    // A dead recorder fails; a count of recorded states is no statement about the machine (its floor is «not dead»).
    expect(flip.states, 'the pass exit was recorded at all').toBeGreaterThan(0);
    // The assert names the BUG SHAPE it exists for: the passing children STOOD through the first slot's whole turn
    // (the record is healthy by construction — every frame, every write) and never showed ANY 3D transform (the
    // hidden-stage regression: max=0). …and ONLY when the page was animating at all: the control turned (a starved
    // compositor leaves every WAAPI animation pending — the real slots AND the control read 0°, and that says nothing
    // about the product).
    if (flip.max === 0 && flip.stoodMs >= flip.firstTurnEndsMs && flip.refMax > 0) {
      expect(flip.mid, `the pass physically TURNS (a healthy record saw no rotateY at all while the control turned ${flip.refMax}° — the hidden-stage shape)`).toBeGreaterThan(0);
    } else if (flip.mid === 0) {
      console.log(`[pass-flip] no angle witnessed and the control turned ${flip.refMax}° — ${flip.refMax > 0 ? `the children stood ${flip.stoodMs} ms, short of the first turn (${flip.firstTurnEndsMs} ms)` : 'the page ran no WAAPI transform in the window (a starved compositor)'}; angle assertion skipped`);
    }
    await expect.poll(async () => (await surface(page)).shelfCards, {timeout: 20_000}).toBe(1);
    s = await settledSurface(page, 'the waiting state');
    console.log('[waiting]', JSON.stringify(s));
    expect(s.pick, 'the packet stage yielded').toBeFalsy();
    // THE WAIT SAYS EACH THING ONCE. Where the packet went is the header's standing readout («ПЕРЕДАЁТЕ ● <имя>»);
    // inside the stage the neighbour is named ONCE — by the lane, as the one the next packet comes from (the plate
    // used to add «Остаток пакета передан игроку <имя>» above it) — and the reading row under the shelf is silent
    // (it said «Ждём остальных игроков» beside a lane that says who, and a command bar that says what).
    await expect.poll(() => page.evaluate(() => {
      const stage = document.querySelector<HTMLElement>('.con-draftws__stage--wait');
      const name = (document.querySelector('.con-draftws__pass-name')?.textContent ?? '').trim();
      const said = stage?.textContent ?? '';
      return {
        header: name !== '',
        named: name === '' ? -1 : said.split(name).length - 1,
        lane: (document.querySelector('.con-draftws__await-from')?.textContent ?? '').includes(name),
        idle: document.querySelectorAll('.con-draftws .con-dread__idle').length,
      };
    }), {message: 'the wait names the neighbour once in its stage (the lane) and the reading row is silent', timeout: 10_000})
      .toEqual({header: true, named: 1, lane: true, idle: 0});
    await shoot(page, '02-waiting');

    // ── 3 · RELOAD MID-WAIT: the pending action re-derives (reconnect
    //    restore), its plate presents on the fresh page (the seed is silent,
    //    so the feed settles at once), and A re-opens the workspace — which
    //    hydrates straight into the same state: no entrance replay, the shelf
    //    keeps the pick.
    await reloadConsole(page);
    await page.waitForSelector('.con-mandatory', {timeout: 45_000});
    await press(page, 'Enter', 900);
    await page.waitForSelector('.con-draftws', {timeout: 45_000});
    await settle(page, {timeoutMs: 20_000});
    s = await settledSurface(page, 'the waiting state after the reload');
    console.log('[reloaded]', JSON.stringify(s));
    expect(s.wait, 'reload lands back in the waiting state').toBeTruthy();
    expect(s.shelfCards, 'the shelf survives the reload').toBe(1);
    await shoot(page, '03-reload-wait');

    // ── 4 · LT DURING THE WAIT: the drafted-cards sub-stage opens; the next
    //    packet arriving DURING the inspect never tears it.
    //
    //    A SURFACE THAT LEAVES IS LAID OUT AS IT STOOD. The wait's composition was a state class of the workspace's
    //    ROOT, and the wait stage is a `v-show` that stays painted through its leave: the class fell in the patch that
    //    started the leave, and the plate «Выбор зафиксирован» dropped from the stage's top to its middle in that
    //    frame, at full opacity — 377 px at 4K (the browser's own shift record, every census of this test). The
    //    plate's `offsetTop` is the layout's own answer (blind to the leave's transform): RECORDED from before the
    //    press (`armWitness`), it is ONE value in every state the stage is painted in.
    type WaitSeen = {painted: boolean, leaving: boolean, top: number};
    const waitWitness = await armWitness<WaitSeen>(page, 'draft-wait-leave', () => {
      const stage = document.querySelector<HTMLElement>('.con-draftws__stage--wait');
      const plate = document.querySelector<HTMLElement>('.con-draftws__stage--wait .con-draftws__await');
      const painted = stage !== null && stage.checkVisibility({opacityProperty: true, visibilityProperty: true});
      return {
        painted,
        leaving: painted && stage !== null && stage.classList.contains('con-draftws-stage-leave-active'),
        top: plate === null ? -1 : plate.offsetTop,
      };
    }, {settled: true});
    // A CLONE LANDS WHERE ITS CARD WILL REST. The collected cards fly onto the big row as clones; the row is measured
    // one frame after its stage mounts, while the stage's own entrance still carries it (44 px low, 0.992 of its size) —
    // a raw rect landed the clone 48 px under its card at 4K, and the hand-over stepped it there in one frame (the
    // Steam Machine's frames, 2026-12-05). RECORDED from before the press: the box the clone last stood in, and the
    // box of the card that takes its place.
    type Box4 = [number, number, number, number];
    type LandSeen = {clone: Box4 | null, card: Box4 | null};
    const landWitness = await armWitness<LandSeen>(page, 'draft-inspect-landing', () => {
      const box = (el: Element | null | undefined): [number, number, number, number] | null => {
        if (el === null || el === undefined) {
          return null;
        }
        const r = el.getBoundingClientRect();
        return [Math.round(r.left * 10) / 10, Math.round(r.top * 10) / 10, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10];
      };
      const slot = document.querySelector<HTMLElement>('[data-inspect-slot]');
      return {clone: box(document.querySelector('.con-draftws-flights > *')), card: box(slot?.querySelector(':is(.card-container, .pcard)'))};
    }, {settled: true});
    await press(page, 'Comma', 1200);
    await expect.poll(async () => (await surface(page)).inspect, {timeout: 15_000}).toBeTruthy();
    await expect.poll(() => page.locator('.con-draftws__stage--wait.con-draftws-stage-leave-active').count(),
      {message: 'the wait stage\'s leave is over', timeout: 15_000}).toBe(0);
    const waitRecord = (await waitWitness.stop()).map((r) => r.v).filter((v) => v.painted);
    const waitTops = [...new Set(waitRecord.map((v) => v.top))];
    console.log('[wait leave]', JSON.stringify({states: waitRecord.length, leaving: waitRecord.filter((v) => v.leaving).length, tops: waitTops}));
    // A witness that saw no leave proves nothing: the record holds the stage painted AND leaving.
    expect(waitRecord.filter((v) => v.leaving).length, 'the wait stage\'s leave was recorded').toBeGreaterThan(0);
    expect(waitTops, 'the plate «Выбор зафиксирован» keeps ONE place in its stage from the wait to the end of its leave').toHaveLength(1);
    s = await settledSurface(page, 'the drafted-cards sub-stage');
    expect(s.inspectSlots, 'the drafted card is on the big row').toBe(1);
    const landRecord = (await landWitness.stop()).map((r) => r.v);
    const lastFlown = landRecord.map((v) => v.clone !== null).lastIndexOf(true);
    expect(lastFlown, 'the witness SAW the clone fly (a record with no clone proves nothing)').toBeGreaterThan(-1);
    const landed = landRecord[lastFlown].clone!;
    const taken = landRecord.slice(lastFlown + 1).find((v) => v.clone === null && v.card !== null)?.card;
    expect(taken, 'the card that took the clone’s place was read').toBeDefined();
    const landTol = 2 * Math.max(1, (page.viewportSize()?.width ?? 1920) / 1920);
    const landMiss = Math.max(
      Math.abs(landed[0] - taken![0]), Math.abs(landed[1] - taken![1]),
      Math.abs(landed[0] + landed[2] - taken![0] - taken![2]), Math.abs(landed[1] + landed[3] - taken![1] - taken![3]));
    console.log('[inspect landing]', JSON.stringify({clone: landed, card: taken, miss: Math.round(landMiss * 10) / 10, tol: landTol}));
    expect(landMiss, `the clone lands where its card rests · clone ${landed.join(' ')} · card ${taken!.join(' ')}`).toBeLessThanOrEqual(landTol);
    expect(s.railPresentation, 'the flow rail compacts under the sub-stage').toBe('compact');
    // A PLACE KEEPS ITS OUTLINE WHILE ITS CARD STANDS AWAY: the collected card is on the big row, and the shelf seat it
    // left is a PAINTED seat (the prepared seat's hairline and ground, its card held invisible) — never the flight's
    // bare hold: a standing state that showed nothing read as a gap in the row («ОТОБРАННЫЕ 1/4 · [ ] [2] [3] [4]»).
    const seats = await readSettled(page, () => page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('.con-draftws__shelf-slot')).map((el) => {
      const cs = getComputedStyle(el);
      const card = el.querySelector<HTMLElement>('.pcard, .card-container');
      return {
        away: el.classList.contains('con-draftws__shelf-slot--away'), opacity: Number(cs.opacity), ground: cs.backgroundColor, edge: cs.boxShadow,
        card: card === null ? -1 : Number(getComputedStyle(card).opacity),
      };
    })), {message: 'the shelf under the inspect row'});
    console.log('[away seats]', JSON.stringify(seats));
    expect(seats.length, 'the shelf holds the seat of the collected card').toBeGreaterThan(0);
    expect(seats.filter((seat) => seat.opacity < 0.99), 'no seat of the shelf is hidden while its card is looked at').toEqual([]);
    const clear = (color: string): boolean => color === 'transparent' || color.replace(/\s/g, '').endsWith(',0)');
    expect(seats.filter((seat) => !seat.away || seat.edge === 'none' || clear(seat.ground) || seat.card > 0.01),
      'every seat whose card stands on the row is a painted seat with its card unseen').toEqual([]);
    await shoot(page, '04-inspect');
    await secondPicksFirstCard(request, second.id); // the packet arrives now
    await settle(page, {timeoutMs: 20_000});
    s = await settledSurface(page, 'the sub-stage while the packet arrived');
    console.log('[inspect while packet arrived]', JSON.stringify(s));
    expect(s.inspect, 'the inspect stays while the packet arrives').toBeTruthy();

    // …and LEAVING it never FLASHES the cards it just sent home. The collect
    // used to release every hold one tick before the stage stopped being the
    // zone, and a `v-show` stage keeps PAINTING through its leave transition:
    // for those frames the full-size cards were back on a stage the player
    // had watched them leave. Watch the MIDDLE — RECORDED from before the B
    // (`armWitness`, `settled`: «no frame paints X» is judged on the states a
    // task leaves, the ones a frame can paint): a painted inspect slot that is
    // NOT held is the bug.
    type FlashSeen = {inLeave: boolean, unheld: boolean};
    const flashWitness = await armWitness<FlashSeen>(page, 'draft-inspect-leave', () => {
      const stage = document.querySelector('.con-draftws__stage--inspect');
      const painted = stage !== null &&
        (stage as HTMLElement).checkVisibility({opacityProperty: true, visibilityProperty: true});
      // THE MIDDLE, and only the middle: a card is legitimately live while
      // the player BROWSES the sub-stage. It stops being legitimate the
      // moment the collect starts (its clones are in the air) and through
      // the stage's own leave transition — which is exactly the window the
      // flash lived in.
      const leaving = document.querySelector('.con-draftws-flights') !== null ||
        (stage !== null && stage.classList.contains('con-draftws-stage-leave-active'));
      const inLeave = painted && leaving;
      const slots = Array.from(document.querySelectorAll('.con-draftws__stage--inspect .con-cards__slot'));
      return {inLeave, unheld: inLeave && slots.some((el) => !el.classList.contains('con-deal-hold'))};
    }, {settled: true});
    await press(page, 'Escape', 1800);
    await expect.poll(async () => (await surface(page)).pick, {timeout: 25_000}).toBeTruthy();
    const flashRecord = (await flashWitness.stop()).map((r) => r.v);
    const flash = {
      witnessed: flashRecord.filter((v) => v.inLeave).length,
      violations: flashRecord.filter((v) => v.unheld).length,
    };
    console.log('[flash watch]', JSON.stringify(flash));
    // A witness that saw nothing proves nothing — the record must hold the
    // leave itself before its verdict means anything (a count of its states is
    // no statement about the machine: the floor is «it was seen»).
    expect(flash.witnessed, 'the flash witness actually observed the leave').toBeGreaterThan(0);
    expect(flash.violations, 'no frame paints an un-held inspect card while it leaves').toBe(0);
    await settle(page, {timeoutMs: 20_000}); // the received packet's spread registers holds
    s = await settledSurface(page, 'the second packet');
    console.log('[second packet]', JSON.stringify(s));
    expect(s.packetSlots, 'the passed packet has one card fewer').toBe(3);
    await shoot(page, '05-second-packet');

    // ── 5 · THE REMAINING PICKS: rounds of 3 and 2; the last card of the
    //    packet auto-passes by the rules (never an interactive pick).
    await pickOnUi(page, request, first.id);
    await secondPicksFirstCard(request, second.id);
    await expect.poll(async () => (await surface(page)).packetSlots, {timeout: 30_000}).toBe(2);
    await cinematicBeat(page, 2200,
      'the packet-turn beat INSIDE the draft chain — the flip must PLAY before the next pick, and quiet arrives before it arms');
    await pickOnUi(page, request, first.id);
    await secondPicksFirstCard(request, second.id);

    // ── 6 · THE PURCHASE: the buy rises inside the SAME workspace — the
    //    financial strip + the full drafted set (3 picks + the auto card).
    await expect.poll(async () => (await surface(page)).buy, {timeout: 45_000}).toBeTruthy();
    await settle(page, {timeoutMs: 25_000}); // the rise scene holds release at its end
    // The reading row (the wallet plate) is painted once the buy's DEAL is over — on a slow renderer (CI) that is
    // past the console's quiet; read the purchase when it stands, never mid-deal.
    await expect.poll(async () => (await surface(page)).finstrip, {timeout: 30_000,
      message: 'the wallet plate stands in the reading row (T10 · CE)'}).toBeTruthy();
    s = await settledSurface(page, 'the purchase');
    console.log('[purchase]', JSON.stringify(s));
    expect(s.buySlots, 'the whole drafted set is the purchase row').toBe(4);
    expect(s.finstrip, 'the wallet plate stands in the reading row (T10 · CE)').toBeTruthy();
    expect(s.workspace, 'still the same workspace').toBeTruthy();
    expect(s.taskHostBands, 'still no standalone modal').toBe(0);
    await shoot(page, '06-purchase');

    // ── 7 · PICK TWO CARDS + COMMIT: bought cards fly to the dock, the rest
    //    tumbles out, the terminal beat plays, the board returns.
    // A toggles a pick — act → verify on the picked count (a press is repeated only when it changed nothing).
    const pickedCount = async () => page.locator('.con-draftws__stage--buy .con-cards__slot--picked').count();
    await pressUntil(page, 'Enter', async () => await pickedCount() >= 1, {tries: 6, settleMs: 1000});
    await press(page, 'ArrowRight', 700);
    await pressUntil(page, 'Enter', async () => await pickedCount() >= 2, {tries: 6, settleMs: 1000});
    await expect.poll(pickedCount, {message: 'two cards selected for purchase'}).toBe(2);
    s = await settledSurface(page, 'the purchase with two picks');
    expect(s.statusLine.length, 'the status rail explains the focused card').toBeGreaterThan(0);
    expect(s.statusClipped, 'the RU availability block fits its reserved zone (never clipped)').toBeFalsy();
    await shoot(page, '07-purchase-picked');

    // ── 7a · «СВЕРНУТЬ» KEEPS THE DECISION LIVE. Parking unmounts the
    //    surface, so marks living in the component were thrown away by the
    //    one button whose whole promise is that the decision waits.
    await press(page, 'Escape', 1400);
    await page.waitForSelector('.con-mandatory', {timeout: 20_000});
    await expect.poll(async () => (await surface(page)).workspace, {message: 'the parked workspace is off screen'}).toBeFalsy();
    await press(page, 'Enter', 1600);
    await page.waitForSelector('.con-draftws', {timeout: 20_000});
    await expect.poll(pickedCount, {timeout: 15_000}).toBe(2);
    console.log('[restored picks]', await pickedCount());
    // RT commits — press-verify-retry against the server's research flag, on a
    // TIME budget rather than a press count. Every press here costs a fixed
    // settle plus a model round trip, so «six tries» is six real attempts on a
    // dev box and a fraction of that in useful work on a loaded runner: the
    // presses get swallowed, the loop runs out, and the failure lands 45 s
    // later on the terminal-beat poll — which is not the thing that broke.
    // Assert the commit HERE, where the cause still has a name.
    let committed = false;
    let seen = await surface(page);
    for (const deadline = Date.now() + 90_000; !committed && Date.now() < deadline;) {
      // PRESS INTO THE STAGE THAT COMMITS, never blindly. The restore brings
      // the workspace back through its own entry motion, and an RT that lands
      // before the BUY stage is painted is swallowed — forty of those look
      // exactly like a server refusing to commit, and that is the reading this
      // loop reported. (The wait for the stage is a STATE — bounded per round.)
      await expect.poll(async () => (seen = await surface(page)).buy, {timeout: 5_000}).toBe(true).catch(() => undefined);
      if (!seen.buy) {
        continue;
      }
      await press(page, 'Period', 1400);
      const m = await modelOf(request, first.id) as WireModel & {thisPlayer?: {needsToResearch?: boolean}};
      committed = m.thisPlayer?.needsToResearch === false || m.game.phase === 'action';
    }
    expect(committed, 'RT committed the research — the server cleared needsToResearch ' +
      `(last surface: ${JSON.stringify(seen)})`).toBeTruthy();
    // The terminal beat is a BOUNDED window (the workspace releases itself
    // right after it) — poll for the beat OR the release, and record which
    // one the sampler caught; missing the beat under driver latency must not
    // read as the flow failing.
    let sawDone = false;
    await expect.poll(async () => {
      const now = await surface(page);
      sawDone = sawDone || now.done;
      return now.done || !now.workspace;
    }, {timeout: 60_000}).toBeTruthy();
    s = await surface(page);
    console.log('[done]', JSON.stringify({sawDone, ...s}));
    await shoot(page, '08-done');

    // The frame releases on its own; the board comes back with 2 more cards
    // in hand. P2's buy resolves over the API meanwhile.
    const p2 = await modelOf(request, second.id);
    if (p2.waitingFor?.type === 'card') {
      await sendPlayerInput(request, second.id, {type: 'card', cards: []});
    }
    await expect.poll(async () => (await surface(page)).workspace, {timeout: 30_000}).toBeFalsy();
    // POLLED, not sampled: the board home paints over several frames after
    // the release (the bought cards are still settling into the dock), and a
    // single read one arbitrary tick later is a coin toss — it flaked once
    // exactly here while the flow itself was healthy.
    await expect.poll(async () => (await surface(page)).dock, {timeout: 20_000}).toBeTruthy();
    s = await surface(page);
    console.log('[released]', JSON.stringify(s));
    await shoot(page, '09-board-return');
  });

  /**
   * HELION: THE POST-BUY PAYMENT IS AN EMBEDDED STAGE OF THE FLOW — never a
   * frozen screen. Under a heat-as-M€ corporation the server answers the buy
   * with a `payment` prompt and WITHHOLDS the bought cards behind it
   * (`ChooseCards` → `keep()` inside `SelectPaymentDeferred.andThen`), while
   * the client's intake flight has already launched. The reported regression:
   * the flight's target poll stood as a stale `cardArrival` claim GATING the
   * payment host, the draft workspace did not count as the prompt's serving
   * surface for `payment`, and the foreground watchdog — correctly — fired
   * «Экран завис» over a working pay stage. This pins the fixed contract:
   *  · the payment panel appears EMBEDDED in the workspace's pay slot,
   *    promptly (the refuted intake lets `admits('host')` clear);
   *  · no standalone modal band rises, the workspace never leaves;
   *  · the watchdog recovers NOTHING for the whole flow — the fix must close
   *    the desync, never mute the watchdog (a recovery line here IS the bug).
   */
  test('Helion: the post-buy payment is an embedded stage, and the watchdog stays silent', async ({page, request}) => {
    test.setTimeout(600_000);
    // The regression's own voice: every watchdog recovery logs through this
    // marker before it pushes the player-facing «Экран завис» notice. Armed
    // for the WHOLE session — a recovery anywhere in the flow is the bug.
    const watchdogRecoveries: Array<string> = [];
    page.on('console', (msg) => {
      if (msg.text().includes('console-foreground-watchdog')) {
        watchdogRecoveries.push(msg.text());
      }
    });
    const {first, second} = await helionToPayment(page, request);

    // ── THE FIXED CONTRACT. The payment panel rises INSIDE the workspace's
    //    pay slot, promptly — the refuted intake may not stand as a stale
    //    card-arrival claim gating it (pre-fix this took the watchdog's
    //    three-strike recovery to un-stick).
    await expect.poll(async () => page.evaluate(() => {
      const el = document.querySelector('.con-draftws [data-draft-pay-slot] .con-task-host');
      return el !== null && (el as HTMLElement).checkVisibility({opacityProperty: true, visibilityProperty: true});
    }), {timeout: 15_000}).toBeTruthy();
    const payS = await settledSurface(page, 'the embedded payment stage');
    console.log('[helion pay stage]', JSON.stringify(payS));
    expect(payS.workspace, 'the workspace never leaves under its own payment').toBeTruthy();
    expect(payS.taskHostBands, 'the payment never rises as a standalone band').toBe(0);
    await shoot(page, 'helion-02-embedded-payment');
    expect(watchdogRecoveries, 'the watchdog recovered something — the claim/surface desync is back').toEqual([]);

    // ── Pay on the REAL UI (the open page holds the prompt — an API answer
    //    behind it is a state the client never polls out of). Press-verify-
    //    retry; the honest fallback is API + reload, the passIntoDrafting
    //    precedent.
    let paid = false;
    for (const deadline = Date.now() + 60_000; !paid && Date.now() < deadline;) {
      await press(page, 'Enter', 1200);
      const m = await modelOf(request, first.id) as WireModel & {thisPlayer?: {needsToResearch?: boolean}};
      paid = m.waitingFor?.type !== 'payment';
      if (!paid) {
        await press(page, 'Period', 1200);
        const m2 = await modelOf(request, first.id);
        paid = m2.waitingFor?.type !== 'payment';
      }
    }
    if (!paid) {
      console.log('[helion] UI confirm did not land — falling back to API payment + reload');
      const m = await modelOf(request, first.id);
      if (m.waitingFor?.type === 'payment') {
        await sendPlayerInput(request, first.id, roadAnswer(m.waitingFor) as never);
      }
      await reloadConsole(page);
    }
    // P2's buy resolves over the API; P1's flow finishes and releases.
    const p2 = await modelOf(request, second.id);
    if (p2.waitingFor?.type === 'card') {
      await sendPlayerInput(request, second.id, {type: 'card', cards: []});
    }
    await expect.poll(async () => (await surface(page)).workspace, {timeout: 60_000}).toBeFalsy();
    await expect.poll(async () => (await surface(page)).dock, {timeout: 20_000}).toBeTruthy();
    await shoot(page, 'helion-03-released');
    // The whole flow ran; the watchdog had nothing to cure at any point.
    expect(watchdogRecoveries, 'the watchdog must stay silent through the whole Helion draft').toEqual([]);
  });

  /**
   * «СВЕРНУТЬ» ON THE PAY STAGE, AND BACK — THE PURCHASE STILL ENDS (FREEZE ZERO, stage 6: the wedge the autopilot's
   * first whole game found). A player who is asked to pay for the research with heat minimizes the workspace to read
   * the board — the most ordinary press there is — and returns. «Свернуть» parks the stack and UNMOUNTS the surface;
   * the instance that mounts on the way back knew nothing of the purchase already committed: after the payment the
   * stage stood on the frozen buy row for ever (the terminal plate waited for an exit that had left with the first
   * instance), the completion latch never fell, the frame never closed — and the research of every later generation
   * opened in a workspace whose only verb was «Свернуть». The game was over for that seat until a reload.
   * The contract: whatever instance stands when the payment is answered, the receipt reads and the workspace LEAVES.
   */
  test('Helion: «свернуть» on the pay stage and back — the payment still ends the purchase, the workspace leaves', async ({page, request}) => {
    test.setTimeout(600_000);
    const {first, second} = await helionToPayment(page, request);
    const payHost = async () => page.evaluate(() => {
      const el = document.querySelector('.con-draftws [data-draft-pay-slot] .con-task-host');
      return el !== null && (el as HTMLElement).checkVisibility({opacityProperty: true, visibilityProperty: true});
    });
    await expect.poll(payHost, {timeout: 15_000, message: 'the payment stands embedded in the workspace'}).toBeTruthy();
    await settledSurface(page, 'the embedded payment stage');

    // ── B «СВЕРНУТЬ»: the workspace steps aside (the stack is parked), the board is the player's to read.
    expect(await pressUntil(page, 'Escape', async () => !(await surface(page)).workspace, {tries: 4, settleMs: 1200}),
      'B minimizes the workspace on its pay stage').toBe(true);
    expect((await modelOf(request, first.id)).waitingFor?.type, 'minimizing answers nothing: the payment is still asked').toBe('payment');
    await shoot(page, 'helion-min-01-minimized');

    // ── …AND BACK: A on the board returns to the question — the SAME stage, the payment embedded again.
    expect(await pressUntil(page, 'Enter', async () => (await surface(page)).workspace, {tries: 8, settleMs: 1300}),
      'A returns to the minimized research').toBe(true);
    await expect.poll(payHost, {timeout: 20_000, message: 'the returned workspace stands on its pay stage'}).toBeTruthy();
    await settledSurface(page, 'the pay stage after the return');
    await shoot(page, 'helion-min-02-returned');

    // ── PAY on the real UI (act → verify on the SERVER → retry): the payment is gone from the wire.
    const asksPayment = async () => (await modelOf(request, first.id)).waitingFor?.type === 'payment';
    for (const deadline = Date.now() + 60_000; await asksPayment() && Date.now() < deadline;) {
      await press(page, 'Enter', 1200);
      if (await asksPayment()) {
        await press(page, 'Period', 1200);
      }
    }
    expect(await asksPayment(), 'the payment was made on the screen that came back').toBe(false);
    // P2's buy resolves over the API — the research is over for the table.
    const p2 = await modelOf(request, second.id);
    if (p2.waitingFor?.type === 'card') {
      await sendPlayerInput(request, second.id, {type: 'card', cards: []});
    }

    // ── THE CONTRACT: the purchase ENDS — the workspace leaves by itself and the board home is live. (Before the fix
    //    the frame stood for ever: this poll is the wedge.)
    await expect.poll(async () => (await surface(page)).workspace, {timeout: 60_000, message: 'the research leaves after its payment'}).toBeFalsy();
    await expect.poll(async () => (await surface(page)).dock, {timeout: 20_000}).toBeTruthy();
    // …and nothing of it is left behind the board: no frame of the draft on the stack, live or parked.
    await expect.poll(async () => page.evaluate(() => ((window as unknown as {__conReady?: () => {wsFrames?: Array<string>}}).__conReady?.().wsFrames ?? [])
      .filter((frame) => frame.startsWith('draft'))), {timeout: 15_000,
      message: 'no draft frame is left on the stack'}).toEqual([]);
    await shoot(page, 'helion-min-03-released');
  });
});
