import {test, expect, Page} from './consoleTest';
import {press, pressUntil, settle, waitPressable, waitStepDealSettled} from './consoleStart';
import {armWitness} from './witness';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * The start-setup SUMMARY: the launch CTA + the zero-projects confirmation.
 *
 * The summary doubles as the setup's waiting room, so its side rail carries ONE
 * slot that is either the waiting readout (somebody else still owes a pick) or
 * the «НАЧАТЬ ПАРТИЮ» CTA. This drives a real 1-human + 1-bot game to it and
 * asserts the two things that are easy to regress:
 *
 *  1. The launch names A — the press that starts the game must sit on the
 *     confirm button every other console surface confirms with, never on a
 *     trigger (RT hid the biggest press of the setup).
 *  2. MarsBot is never given a `waitingFor`, so it is ready from the first
 *     frame and a bot game opens straight on the CTA — the waiting state must
 *     NOT show against a bot.
 *  3. A on an empty buy arms the amber warning first; only the second A submits.
 */

const OUT_DIR = path.resolve('screenshots', 'start-summary');

/** Full NewGameConfig. Default: a deterministic 1-human + 1-bot game (the
 *  server creates the MarsBot seat itself when `automa` is set on a solo
 *  config). `twoHumans` swaps that for a second HUMAN seat instead — the only
 *  shape in which the summary's waiting state can actually occur. */
function newGameConfig(twoHumans = false) {
  const expansions: Record<string, boolean> = {
    corpera: true, promo: false, venus: false, colonies: false,
    prelude: false, prelude2: false, turmoil: false, community: false,
    ares: false, moon: false, pathfinders: false, ceo: false,
    starwars: false, underworld: false, deltaProject: false,
  };
  return {
    players: twoHumans ? [
      {name: 'Victor', color: 'red', beginner: false, handicap: 0, first: true},
      {name: 'Anna', color: 'green', beginner: false, handicap: 0, first: false},
    ] : [{name: 'Victor', color: 'red', beginner: false, handicap: 0, first: true}],
    expansions,
    board: 'tharsis',
    seed: 0.42,
    randomFirstPlayer: false,
    clonedGamedId: undefined,
    undoOption: false,
    showTimers: false,
    fastModeOption: false,
    showOtherPlayersVP: false,
    testMode: true,
    aresExtremeVariant: false,
    politicalAgendasExtension: 'Standard',
    solarPhaseOption: false,
    removeNegativeGlobalEventsOption: false,
    modularMA: false,
    draftVariant: false,
    initialDraft: false,
    preludeDraftVariant: false,
    ceosDraftVariant: false,
    startingCorporations: 2,
    shuffleMapOption: false,
    randomMA: 'No randomization',
    includeFanMA: false,
    soloTR: false,
    customCorporationsList: [],
    bannedCards: [],
    includedCards: [],
    customColoniesList: [],
    customPreludes: [],
    requiresMoonTrackCompletion: false,
    requiresVenusTrackCompletion: false,
    moonStandardProjectVariant: false,
    moonStandardProjectVariant1: false,
    altVenusBoard: false,
    escapeVelocity: undefined,
    twoCorpsVariant: false,
    customCeos: [],
    startingCeos: 3,
    startingPreludes: 4,
    automa: twoHumans ? undefined : {difficulty: 'normal'},
  };
}

/**
 * Walk the wizard to its final summary step. This config's steps are
 * corporation → project buy (`prelude: false`). The workspace breadcrumb
 * (`СТАРТ ПАРТИИ › <ГРУППА> › <ЭТАП>`) names the live step; a single-pick
 * step needs A (select) THEN RT (advance with collect), the zero-projects
 * buy advances with RT alone — pressing A there would silently toggle a
 * card into the buy and quietly void the zero-projects case. The summary
 * pane is a PARKED `v-show` layer, so visibility (never count) is the
 * arrival signal.
 */
async function walkToSummaryHere(page: Page): Promise<void> {
  await page.waitForSelector('.con-start__frame', {timeout: 45_000});
  await page.waitForSelector('.con-load', {state: 'detached'}).catch(() => {});
  const summary = page.locator('.con-start > .con-start__frame .con-start__summary');
  const subject = page.locator('.con-wshead__layer--deep .con-wshead__subject').first();

  for (let i = 0; i < 8 && !(await summary.isVisible().catch(() => false)); i++) {
    // The pinned status rail's inner is HELD (opacity) while the deal
    // cinematic runs — its release is the exact "presses act now" gate.
    // A press SKIPS the cinematic, so nudge while waiting: on a loaded /
    // backgrounded context the deal's GSAP can stretch far past any budget.
    // ONE primitive for that (`waitPressable` — it never nudges the summary
    // itself, and takes back a pick its nudge made on a pick step).
    await waitPressable(page);
    await page.waitForSelector('.con-start__status-inner:not(.con-start__status-inner--held)', {timeout: 10_000});
    // The step's OWN readiness (its deal landed, the focused card published,
    // no cursor pending) — the state the A below needs, never a fixed 400 ms.
    await waitStepDealSettled(page);
    const before = (await subject.innerText()).toLowerCase();
    if (/корпорац|директор/.test(before)) {
      await key(page, 'Enter', 700); // A — select the focused corporation
    }
    await key(page, 'Period', 1400); // RT — advance with the physical collect
    // Let the step actually change before looking again — otherwise the next
    // iteration fires into the outgoing frame (a STATE, bounded; never a throw:
    // the loop looks again either way).
    await expect.poll(async () => await summary.isVisible().catch(() => false) ||
      (await subject.innerText()).toLowerCase() !== before, {timeout: 5_000, intervals: [100, 250]}).toBe(true).catch(() => undefined);
  }
  await expect(summary).toBeVisible();
  // The summary's arrival is over (its convoy, its finite motion) — a state, waited for softly: the start is a
  // phase-long scene (`console-corp-first-action`'s own form), never a fixed 600 ms.
  await settle(page, {timeoutMs: 20_000}).catch(() => undefined);
}

async function shoot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(OUT_DIR, {recursive: true});
  await page.screenshot({path: path.join(OUT_DIR, `${name}.png`)});
}

async function key(page: Page, code: string, settleMs = 900): Promise<void> {
  await press(page, code, settleMs);
}

test.describe('console start scene · the summary launch', () => {
  test.use({viewport: {width: 1920, height: 1080}});

  test('reaches the summary; the launch is the A CTA and an empty buy confirms twice', async ({page, request}) => {
    test.setTimeout(180_000);

    const created = await request.post('/api/creategame', {data: newGameConfig()});
    expect(created.ok(), `create-game failed: ${created.status()}`).toBeTruthy();
    const model = await created.json() as {players: Array<{id: string}>};

    await page.goto(`/player?id=${model.players[0].id}&console=1`);
    await walkToSummaryHere(page);
    const summary = page.locator('.con-start > .con-start__frame .con-start__summary');
    await shoot(page, '01-summary');

    // 1 + 2 · A bot owes no pick → the CTA, never the waiting readout.
    // (The plates are uppercased in CSS; the DOM text keeps its source case.)
    await expect(page.locator('.con-start__wait')).toHaveCount(0);
    const cta = page.locator('.con-start__beginline');
    await expect(cta).toHaveCount(1);
    await expect(cta).toContainText(/начать партию/i);
    // The plate names A — the whole point of moving off RT.
    await expect(cta.locator('.gp-glyph')).toHaveText('A');

    // The command bar mirrors it (consoleStartUi) — and RT no longer carries it.
    const bar = page.locator('.con-cmdbar');
    await expect(bar).toContainText(/начать партию/i);
    const barText = await bar.innerText();
    expect(barText).not.toContain('RT');
    // The polish pass: the bar carries ONLY physical commands during setup —
    // no repeated flow title, no generic navigation hint, no hand counter.
    expect(barText).not.toMatch(/старт партии/i);
    expect(barText).not.toMatch(/навигация/i);
    // The hand dock («КАРТЫ 0/0») does not exist before the game starts.
    await expect(page.locator('.con-handdock')).toBeHidden();

    // 3 · Zero projects bought → the first A arms the warning, not a submit.
    // Press-verify-retry: a press that lands while the summary's reveal
    // convoy still runs is ABSORBED by the flow gate (the double-submit
    // guard) — a real player simply presses again, and so does the spec.
    //
    // …AND THE PLATE THE PLAYER MUST PRESS AGAIN DOES NOT MOVE. The warning was a block of the column ABOVE the launch
    // plate: the first A inserted it and the plate that carries the very A to press again stood 235 px lower in that
    // frame (4K — the browser's own shift record, every census of a start with no project bought). The launch block's
    // `offsetTop` in its column — RECORDED from before the press (`armWitness`) — is ONE value through the arming.
    type LaunchSeen = {warned: boolean, top: number};
    const launchWitness = await armWitness<LaunchSeen>(page, 'start-launch-place', () => ({
      warned: document.querySelector('.con-start__skipwarn') !== null,
      top: document.querySelector<HTMLElement>('.con-start__launch')?.offsetTop ?? -1,
    }), {settled: true});
    await pressUntil(page, 'Enter', async () => await page.locator('.con-start__skipwarn').count() > 0, {tries: 5, settleMs: 700});
    await expect(page.locator('.con-start__skipwarn')).toHaveCount(1);
    await expect(summary).toBeVisible(); // still here — nothing was sent
    await settle(page, {timeoutMs: 15_000});
    const launchRecord = (await launchWitness.stop()).map((r) => r.v);
    console.log('[launch place]', JSON.stringify({states: launchRecord.length, warned: launchRecord.filter((v) => v.warned).length, tops: [...new Set(launchRecord.map((v) => v.top))]}));
    // (The record holds its subject — the warning standing — or it proves nothing.)
    expect(launchRecord.filter((v) => v.warned).length, 'the armed warning was recorded').toBeGreaterThan(0);
    expect([...new Set(launchRecord.map((v) => v.top))], 'the launch plate keeps ONE place while the warning arms').toHaveLength(1);
    await shoot(page, '02-skip-armed');

    // The second A submits: the wizard resolves and the workspace leaves the
    // summary. The pane is a PARKED `v-show` layer of the SAME root (the
    // whole point of the one-workspace start), so the arrival signal is
    // VISIBILITY — the node itself stays in the DOM through the deployment.
    await key(page, 'Enter', 2500);
    await expect(summary).toBeHidden({timeout: 15_000});
    // The setup is over — the hand dock (the ceremony's delivery target)
    // is back, with the REAL hand as its source of truth.
    await expect(page.locator('.con-handdock')).toBeVisible({timeout: 15_000});
    await shoot(page, '03-submitted');
  });

  /**
   * The waiting state can ONLY happen against another human (MarsBot never
   * owes a pick), so this is the only shape that proves it — including the
   * live morph, which rides the `/api/waitingFor` poll and NOT a view refresh
   * (the view is deliberately frozen while the viewer holds their prompt).
   */
  test('another human still picking → the waiting readout, morphing to the CTA when they submit', async ({page, request, browser}) => {
    test.setTimeout(240_000);

    const created = await request.post('/api/creategame', {data: newGameConfig(true)});
    expect(created.ok(), `create-game failed: ${created.status()}`).toBeTruthy();
    const model = await created.json() as {players: Array<{id: string, name: string}>};
    const victor = model.players.find((p) => p.name === 'Victor')!;
    const anna = model.players.find((p) => p.name === 'Anna')!;

    await page.goto(`/player?id=${victor.id}&console=1`);
    await walkToSummaryHere(page);

    // Anna has not picked → the rail waits on her by name, and says so.
    const wait = page.locator('.con-start__wait');
    await expect(wait).toHaveCount(1);
    await expect(page.locator('.con-start__beginline')).toHaveCount(0);
    await expect(wait).toContainText(/ожидаем других игроков/i);
    const annaRow = page.locator('.con-start__mate--active');
    await expect(annaRow).toHaveCount(1);
    await expect(annaRow).toContainText('Anna');
    // A is still bound (a hard gate would deadlock both summaries) — it just
    // says what it really does before Anna is done.
    await expect(page.locator('.con-start__wait-cta')).toContainText(/отправить выбор/i);
    await expect(page.locator('.con-cmdbar')).toContainText(/отправить выбор/i);
    await shoot(page, '04-waiting-for-human');

    // Anna finishes her setup in a second context. Victor's view is NOT
    // refreshed by this (he is mid-prompt) — only the poll can carry it.
    const annaPage = await (await browser.newContext()).newPage();
    await annaPage.goto(`/player?id=${anna.id}&console=1`);
    await walkToSummaryHere(annaPage);
    // Press-verify-retry (see test 1): a press absorbed by the reveal
    // convoy's flow gate is pressed again, exactly like a real player.
    // arms the zero-projects warning
    await pressUntil(annaPage, 'Enter', async () => await annaPage.locator('.con-start__skipwarn').count() > 0, {tries: 5, settleMs: 700});
    await expect(annaPage.locator('.con-start__skipwarn')).toHaveCount(1);
    await key(annaPage, 'Enter', 2500); // submits

    // …and Victor's rail morphs to the launch CTA on its own. The freshness
    // is the poll's: `waitingForTimeout` (1s) normally, stretched to
    // LONG_POLL_MS (20s) while the realtime socket is healthy — so allow a
    // full long-poll cycle rather than pinning a cadence this doesn't own.
    const cta = page.locator('.con-start__beginline');
    await expect(cta).toHaveCount(1, {timeout: 30_000});
    await expect(cta).toContainText(/начать партию/i);
    await expect(wait).toHaveCount(0);
    // The top strip reads the SAME status brain and must agree — it rides the
    // same poll now, so it can't sit on «стартовый выбор» while the rail has
    // already handed the launch over.
    await expect(page.locator('.con-status__players')).toContainText(/готов/i);
    await shoot(page, '05-morphed-to-cta');
    await annaPage.context().close();
  });
});
