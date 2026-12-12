import {test, expect, Page, APIRequestContext} from './consoleTest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {bootIntoGame, cinematicBeat, fetchPlayerModel, NO_PAYMENT, press, reloadConsole, sendPlayerInput, settle, soloGameConfig, waitForBoardHome} from './consoleStart';
import {readSettled} from './settledRead';
import {auditLayout} from './layoutAudit';
import {isActionMenuTitle} from '../../src/common/inputs/actionMenuTitles';

/**
 * THE MILESTONES/AWARDS WORKSPACE — the browse STATE MATRIX, staged honestly
 * on a human + MarsBot table (true solo disables MA by the rules' own
 * carve-out) and photographed at the TV profile.
 *
 * The matrix this drives (the UX iteration's own Definition of Done):
 *  1. an AVAILABLE milestone out of focus — still unmissable;
 *  2. an available milestone IN focus — focus and availability both read;
 *  3. focus on a BLOCKED item beside an available one — the available one
 *     keeps the game-significance;
 *  4. the fresh board — nothing available yet;
 *  5. a milestone already TAKEN (by the viewer, after the in-workspace
 *     ceremony);
 *  6. award leadership (the race cassette) and the funded/sponsor state;
 *  7. LB/RB category switch (both directions, no flicker);
 *  8. detail stage: available / blocked / committing / ceremony beats.
 *
 * Staging is API-first (the page never races its own seat: actions are sent
 * while the page is parked, then a reload reseeds — the trophy-gallery spec's
 * own idiom), and the claim itself is driven THROUGH the workspace UI.
 */

const OUT = path.resolve('screenshots', 'ma-states');

type Wire = any;

const NO_PAY: Readonly<Record<string, number>> = {...NO_PAYMENT};

async function shoot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(OUT, {recursive: true});
  await page.screenshot({path: path.join(OUT, `${name}.png`)});
}

/** The bottom command bar's visible labels (uppercase — compare in one case). */
async function barText(page: Page): Promise<string> {
  return (await page.locator('.con-cmdbar').innerText().catch(() => '')).replace(/\s+/g, ' ').toUpperCase();
}

/** Await THIS seat's live action menu (the bot's turns resolve in between). */
async function awaitMyMenu(request: APIRequestContext, pid: string, maxMs = 90_000): Promise<Wire> {
  const started = Date.now();
  let last: Wire;
  while (Date.now() - started < maxMs) {
    const m = await fetchPlayerModel(request, pid);
    last = m.waitingFor;
    if (last !== undefined && isActionMenuTitle(typeof last.title === 'string' ? last.title : undefined)) {
      return last;
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`action menu never arrived — last: ${JSON.stringify(last?.title ?? last?.type)}`);
}

/** Answer an action's follow-ups (placement / payment / draws) until the
 *  seat is back on its menu or the turn has moved on. */
async function settleFollowUps(request: APIRequestContext, pid: string, maxRounds = 12): Promise<void> {
  for (let i = 0; i < maxRounds; i++) {
    const m = await fetchPlayerModel(request, pid);
    const wf: Wire = m.waitingFor;
    if (wf === undefined || isActionMenuTitle(typeof wf.title === 'string' ? wf.title : undefined)) {
      return;
    }
    if (wf.type === 'space') {
      await sendPlayerInput(request, pid, {type: 'space', spaceId: wf.spaces[0]});
    } else if (wf.type === 'payment') {
      await sendPlayerInput(request, pid, {type: 'payment', payment: {...NO_PAY, megacredits: wf.amount ?? 0}});
    } else if (wf.type === 'card') {
      const take = (wf.cards ?? []).slice(0, wf.min ?? 0).map((c: Wire) => c.name);
      await sendPlayerInput(request, pid, {type: 'card', cards: take});
    } else if (wf.type === 'option') {
      await sendPlayerInput(request, pid, {type: 'option'});
    } else if (wf.type === 'or') {
      await sendPlayerInput(request, pid, {type: 'or', index: 0, response: {type: 'option'}});
    } else {
      throw new Error(`unexpected follow-up: ${wf.type}`);
    }
  }
}

/** The top-level menu branch whose serialized form carries `needle`. */
function menuIndex(menu: Wire, needle: string): number {
  const idx = (menu.options ?? []).findIndex((o: Wire) => JSON.stringify(o).includes(needle));
  expect(idx, `the action menu must offer ${needle}`).toBeGreaterThanOrEqual(0);
  return idx;
}

/** One standard project ('Greenery' / 'City') with its placement solved. */
async function stdProject(request: APIRequestContext, pid: string, card: string): Promise<void> {
  const menu = await awaitMyMenu(request, pid);
  const i = menuIndex(menu, '"Standard projects"');
  const model: Wire = (menu.options[i].cards ?? []).find((c: Wire) => c.name === card);
  expect(model, `the standard projects menu must list ${card}`).toBeDefined();
  await sendPlayerInput(request, pid, {type: 'or', index: i, response: {
    type: 'projectCard', card, payment: {...NO_PAY, megacredits: model.calculatedCost ?? 0},
  }});
  await settleFollowUps(request, pid);
}

/** Fund the FIRST offered award over the API (the sponsor/funded state). */
async function fundFirstAward(request: APIRequestContext, pid: string): Promise<string> {
  const menu = await awaitMyMenu(request, pid);
  const i = menuIndex(menu, 'Fund an award');
  const inner: Array<Wire> = menu.options[i].options ?? [];
  expect(inner.length, 'at least one award must be fundable').toBeGreaterThan(0);
  const name = String(inner[0].title ?? '').replace(/\s*\(.*$/, '');
  await sendPlayerInput(request, pid, {type: 'or', index: i, response: {type: 'or', index: 0, response: {type: 'option'}}});
  await settleFollowUps(request, pid);
  return name;
}

/**
 * Drain transient chrome (toasts / zoom / bot review) into a quiet screen. Quiet is the product's own word, never a
 * guessed window: no hold, no request in flight, the notification feed drained, the motion over (`settle`) — and
 * nothing noisy standing after it (a toast that arrives late is pressed away and the screen asked again).
 */
async function waitQuiet(page: Page, maxRounds = 8): Promise<void> {
  const noise = page.locator('.con-notice, dialog.con-zoom[open], .con-bot-review');
  for (let round = 0; round < maxRounds; round++) {
    if (await noise.count() > 0) {
      await press(page, 'Escape', 500);
      continue;
    }
    await settle(page, {notifications: true, timeoutMs: 16_000});
    if (await noise.count() === 0) {
      return;
    }
  }
}

/** The screen's tiles (FB′ — one kind a screen, two columns of three tiles), name + state classes, in reading order. */
const ACTIVE_ROWS = '.con-ma .con-ma__card';
async function cardStates(page: Page): Promise<Array<{name: string, go: boolean, taken: boolean, focused: boolean}>> {
  return page.evaluate((sel) => {
    return Array.from(document.querySelectorAll(sel)).map((c) => ({
      name: (c.querySelector('.con-ma__name')?.textContent ?? '').trim(),
      go: c.classList.contains('con-ma__card--go'),
      taken: c.classList.contains('con-ma__card--taken'),
      focused: c.classList.contains('con-ma__card--focused'),
    }));
  }, ACTIVE_ROWS);
}

/** Walk the 2-column grid's focus onto the tile at `target` (rows first, then the column). */
async function focusCardAt(page: Page, target: number): Promise<void> {
  for (let hop = 0; hop < 12; hop++) {
    const states = await cardStates(page);
    const cur = states.findIndex((s) => s.focused);
    if (cur === target || cur < 0) {
      return;
    }
    const curRow = Math.floor(cur / 2);
    const tgtRow = Math.floor(target / 2);
    if (curRow !== tgtRow) {
      await press(page, curRow < tgtRow ? 'ArrowDown' : 'ArrowUp', 320);
    } else {
      await press(page, cur % 2 < target % 2 ? 'ArrowRight' : 'ArrowLeft', 320);
    }
  }
}

test.describe.configure({mode: 'serial'});

test.describe('console MA workspace · browse state matrix (4K TV)', () => {
  test.use({
    viewport: {width: 3840, height: 2160},
    deviceScaleFactor: 1,
    screen: {width: 3840, height: 2160},
  });

  test('fresh → staged availability → claim → taken; awards race states', async ({page, request}) => {
    test.setTimeout(600_000);

    // ── 1 · a human + MarsBot table (MA legal; testMode affords anything) ──
    const pid = await bootIntoGame(page, request, {
      config: soloGameConfig({
        players: [{name: 'MaStates', color: 'red', beginner: false, handicap: 0, first: true}],
        seed: 0.42,
        automa: {difficulty: 'normal'},
      }),
      buy: 0,
      query: '&consoleProfile=tv',
    });
    await waitQuiet(page);

    // ── 2 · the FRESH matrix: nothing available yet (scenario 4) ───────────
    await press(page, 'KeyQ', 1500);
    await page.waitForSelector('.con-ma', {timeout: 8_000});
    await shoot(page, '10-milestones-fresh');
    // TWO WORKSPACES, ONE FAMILY (FB′): one kind a screen — the milestones alone, two columns of tiles of ONE width
    // (an odd fifth never spans).
    await expect.poll(() => page.locator('.con-ma.con-ma--milestones').count(), {message: 'the milestones stand on their own screen'}).toBe(1);
    // The tiles' layout is read AT REST (`readSettled`): an entering tile measured mid-cascade is the machine's pace.
    const tiles = await readSettled(page, () => page.locator('.con-ma__card').evaluateAll((els) => {
      const w = Math.max(...els.map((el) => el.getBoundingClientRect().width));
      return {
        odd: els.filter((el) => Math.abs(el.getBoundingClientRect().width - w) > 1).length,
        columns: new Set(els.map((el) => Math.round(el.getBoundingClientRect().left))).size,
      };
    }), {message: 'the milestone tiles at rest'});
    expect(tiles.odd, 'every tile has the one width — nothing spans').toBe(0);
    expect(tiles.columns, 'two columns of tiles').toBe(2);
    await press(page, 'KeyE', 1500); // RB → the family's other workspace (scenario 8)
    await expect(page.locator('.con-ma.con-ma--awards'), 'RB walks to the awards workspace').toHaveCount(1);
    await shoot(page, '11-awards-fresh');
    await press(page, 'KeyQ', 1200);
    await press(page, 'Escape', 1200);

    // ── 3 · stage over the API while the page is parked on the board ───────
    //   3 greeneries → the greenery milestone is met; fund the first award.
    await stdProject(request, pid, 'Greenery');
    await stdProject(request, pid, 'Greenery');
    await stdProject(request, pid, 'Greenery');
    const funded = await fundFirstAward(request, pid);
    await awaitMyMenu(request, pid); // the bot's turn resolves; my menu is live
    await reloadConsole(page);
    await waitForBoardHome(page);
    await waitQuiet(page);

    // ── 4 · the AVAILABILITY matrix (scenarios 1–3) ────────────────────────
    await press(page, 'KeyQ', 1500);
    await page.waitForSelector('.con-ma', {timeout: 8_000});
    let states = await cardStates(page);
    const goIdx = states.findIndex((s) => s.go && !s.taken);
    expect(goIdx, 'a claimable milestone must exist after 3 greeneries').toBeGreaterThanOrEqual(0);

    // Focus AWAY from the available card → it must still be unmissable:
    // the activation optics live on the EMBLEM (never the focus ring), so
    // they survive the focus being anywhere else.
    const awayIdx = states.findIndex((s, i) => i !== goIdx && !s.taken);
    await focusCardAt(page, awayIdx);
    const goCard = page.locator('.con-ma__card--go:not(.con-ma__card--focused)');
    await expect.poll(() => goCard.count(), {message: 'the available tile is not the focused one'}).toBe(1);
    // MATERIAL, NEVER LIGHT (FB): «available» is the row's own mint KANT (an inset ring) + the word — no rim, no
    // shelf, no pooled pedestal; the cursor's ring is a separate layer that is dark here.
    // Live styles are asserted by POLL (a cursor's ring fades out over frames once the focus has moved away).
    await expect.poll(() => goCard.evaluate((el) => getComputedStyle(el).boxShadow), {message: 'the available row wears an INSET kant'})
      .toMatch(/inset/);
    await expect.poll(() => goCard.evaluate((el) => Number(getComputedStyle(el, '::after').opacity)),
      {message: 'no cursor ring on an unfocused row — availability never borrows the focus channel'}).toBeLessThan(0.1);
    await expect.poll(() => page.locator('.con-ma__name').first().evaluate((el) => getComputedStyle(el).textShadow), {message: 'no glowing name'})
      .toBe('none');
    await expect.poll(async () => (await goCard.locator('.con-ma__avail').innerText()).trim().length,
      {message: 'the «ДОСТУПНО» word stands without focus'}).toBeGreaterThan(0);
    await expect.poll(() => barText(page), {message: 'a non-actionable focus advertises the reading verb', timeout: 10_000})
      .toContain('ОСМОТРЕТЬ');
    await shoot(page, '20-milestones-avail-unfocused');

    // Focus ON the available card → focus and availability must coexist:
    // the cyan ring joins the mint wash + activation light, replacing nothing.
    await focusCardAt(page, goIdx);
    const goFocused = page.locator('.con-ma__card--go.con-ma__card--focused');
    await expect.poll(() => goFocused.count(), {message: 'focus and availability share one tile'}).toBe(1);
    await expect.poll(() => goFocused.evaluate((el) => getComputedStyle(el).boxShadow), {message: 'focus must not eat the availability kant'})
      .toMatch(/inset/);
    // THE CURSOR (`.con-cursor()`): the ring is the row's own layer, lit — an inset ring, never a blurred halo.
    await expect.poll(() => goFocused.evaluate((el) => Number(getComputedStyle(el, '::after').opacity)),
      {message: 'the cursor ring stands beside the state', timeout: 5_000}).toBeGreaterThan(0.9);
    await expect.poll(() => goFocused.evaluate((el) => getComputedStyle(el, '::after').boxShadow), {message: 'the ring is an inset kant'})
      .toMatch(/inset/);
    await expect.poll(() => barText(page), {message: 'an available milestone advertises the intent verb', timeout: 10_000})
      .toContain('ПОЛУЧИТЬ');
    await shoot(page, '21-milestones-avail-focused');

    // Mouse parity (the console shell IS the desktop shell): a click focuses
    // a tile, a second click on the focused tile descends — the controller's
    // own two-step, through the same doors.
    await page.locator(ACTIVE_ROWS).nth(awayIdx).click();
    // The click's effect is a STATE — polled, never a fixed beat.
    await expect.poll(async () => (await cardStates(page))[awayIdx]?.focused, {message: 'a click focuses the tile'}).toBe(true);
    await page.locator(ACTIVE_ROWS).nth(awayIdx).click();
    await expect.poll(() => page.locator('.con-mafocus').count(), {message: 'a click on the focused tile descends'}).toBe(1);
    await press(page, 'Escape', 1200);
    await focusCardAt(page, goIdx);

    // ── 5 · the AWARDS race states (funded + leadership; scenario 6/7) ─────
    await press(page, 'KeyE', 1500);
    // The sibling identity: the awards WORKSPACE carries its own kind scope, and every award row's plate is YOUR
    // standing in the race (never the milestone metric); the race itself is the row's FIELD, seat by seat.
    await expect(page.locator('.con-ma.con-ma--awards'), 'the awards workspace stands').toHaveCount(1);
    const awardTiles = await page.locator('.con-ma--awards .con-ma__card').count();
    await expect.poll(() => page.locator('.con-ma--awards .con-ma__card .con-ma__race').count(), {message: 'every award row carries your race plate'}).toBe(awardTiles);
    await expect.poll(() => page.locator('.con-ma--awards .con-ma__card .con-ma__metric').count(), {message: 'no award row carries the milestone metric'}).toBe(0);
    // A live race is CROWNED on its field (lead / tie / behind all have a leader's lane).
    const liveRaces = await page.locator('.con-ma--awards :is(.con-ma__race--lead, .con-ma__race--tie, .con-ma__race--behind)').count();
    await expect.poll(() => page.locator('.con-ma--awards .con-ma__card:has(.con-ma__lane--lead .con-ma__crown)').count(), {message: 'every live race wears the crown on the leader lane'}).toBe(liveRaces);
    // The funded award mounts the sponsor's cube in the emblem socket.
    await expect.poll(() => page.locator('.con-ma__card--taken .con-ma__gem').count(), {message: 'the funded award wears the sponsor socket'}).toBe(1);
    // The header tray arms the NEXT slot while funding is genuinely offered.
    await expect.poll(() => page.locator('.con-ma__slot--next').count(), {message: 'the tray arms the next slot on a live funding offer'}).toBe(1);
    await shoot(page, '30-awards-staged');
    const awardStates = await cardStates(page);
    const fundedIdx = awardStates.findIndex((s) => s.taken);
    if (fundedIdx >= 0) {
      await focusCardAt(page, fundedIdx);
      await expect.poll(() => barText(page), {message: 'a funded award offers the reading verb, never a false intent', timeout: 10_000})
        .toContain('ОСМОТРЕТЬ');
      await shoot(page, '31-awards-funded-focused');
    }
    console.log('[ma-states] funded award:', funded, JSON.stringify(awardStates));

    // CONTINUITY (awards door): the detail surface carries the awards column's
    // warm MATERIAL (a dark warm ground — no key light) — the warm tile opens
    // into a warm stage, never into the cool-blue axis (the shipped break).
    const anyAwardIdx = awardStates.findIndex((s) => !s.taken);
    if (anyAwardIdx >= 0) {
      await focusCardAt(page, anyAwardIdx);
      await press(page, 'Enter', 1500);
      await page.waitForSelector('.con-mafocus--award', {timeout: 6_000});
      await expect.poll(() => page.locator('.con-mafocus__surface').evaluate(
        (el) => getComputedStyle(el).backgroundImage.includes('26, 23, 18')),
      {message: 'the award detail surface stands on the warm material'}).toBe(true);
      await expect.poll(() => page.locator('.con-mafocus__surface').evaluate((el) => getComputedStyle(el).backgroundImage.includes('radial-gradient')),
        {message: 'no light pool on the detail surface'}).toBe(false);
      // THE RIGHT COLUMN IS FULL (FB): the three plates in every mode — the race plate always.
      await expect.poll(() => page.locator('[data-ma-plate]').count(), {message: 'condition · what it gives · the race'}).toBe(3);
      await expect.poll(() => page.locator('[data-ma-ladder]').count(), {message: 'the sponsorship ladder'}).toBe(1);
      await shoot(page, '32-awards-detail-atmosphere');
      await press(page, 'Escape', 1300);
    }
    await press(page, 'KeyQ', 1500);

    // ── 6 · detail stages: blocked, then available → commit → ceremony ─────
    states = await cardStates(page);
    const blockedIdx = states.findIndex((s) => !s.go && !s.taken);
    if (blockedIdx >= 0) {
      await focusCardAt(page, blockedIdx);
      await press(page, 'Enter', 1500);
      await page.waitForSelector('.con-mafocus', {timeout: 6_000});
      // A blocked milestone: no offered kant, a NAMED reason on the rail (never «Сейчас недоступно»), three plates.
      await expect.poll(() => page.locator('.con-mafocus--go, .con-mafocus--avail').count(), {message: 'a blocked milestone is not offered'}).toBe(0);
      await expect.poll(() => page.locator('[data-ma-plate]').count(), {message: 'the right column is full on a blocked item'}).toBe(3);
      await expect.poll(() => page.locator('.con-mafocus__decision').innerText(), {message: 'the reason is named'}).not.toMatch(/Сейчас недоступно/i);
      await shoot(page, '40-detail-blocked');
      await press(page, 'Escape', 1300);
    }

    const claimIdx = (await cardStates(page)).findIndex((s) => s.go && !s.taken);
    await focusCardAt(page, claimIdx);
    await press(page, 'Enter', 1500);
    await page.waitForSelector('.con-mafocus', {timeout: 6_000});
    // CONTINUITY (the core criterion): the kanted row OPENS into a kanted stage — the offered milestone's pedestal
    // wears the row's mint kant (an inset ring), and nothing on the stage is light (FB).
    await expect.poll(() => page.locator('.con-mafocus--avail').count(), {message: 'the offered milestone carries its kant into the stage'}).toBe(1);
    await expect.poll(() => page.locator('.con-mafocus__stage').evaluate((el) => getComputedStyle(el).boxShadow), {message: 'the pedestal kant'})
      .toMatch(/inset/);
    await expect.poll(() => page.locator('.con-mafocus__name').evaluate((el) => getComputedStyle(el).textShadow), {message: 'no glowing name'})
      .toBe('none');
    await shoot(page, '41-detail-available');

    await page.keyboard.press('Enter'); // the commit (past the 400ms ARM)
    await cinematicBeat(page, 250, 'the commit beat mid-way — the storyboard\'s «committing» frame');
    await shoot(page, '42-committing');

    // The ceremony is GSAP-driven: pump BeginFrame while it plays.
    await page.waitForSelector('.con-mafocus__cere', {timeout: 15_000});
    // The commit latch (`--go`) holds through the ceremony — the ceremony's own light is its licence.
    await expect.poll(() => page.locator('.con-mafocus--go').count(), {message: 'the commit latch holds through the ceremony'}).toBe(1);
    await shoot(page, '43-ceremony');
    // The workspace's close is a STATE, polled — each poll pumps one real frame (a tiny screenshot) so the GSAP
    // ceremony advances on a headless screen whose own frames starve.
    await expect.poll(async () => {
      await page.screenshot({clip: {x: 0, y: 0, width: 8, height: 8}}).catch(() => {});
      return page.locator('.con-ma').count();
    }, {message: 'the workspace closes after its ceremony', timeout: 25_000, intervals: [280]}).toBe(0);

    // ── 7 · the TAKEN-BY-ME state (scenario 5) ─────────────────────────────
    await waitQuiet(page);
    await press(page, 'KeyQ', 1500);
    await page.waitForSelector('.con-ma', {timeout: 8_000});
    const after = await cardStates(page);
    const mineIdx = after.findIndex((s) => s.taken);
    expect(mineIdx, 'the claimed milestone must render as taken').toBeGreaterThanOrEqual(0);
    // The taken tile recomposes to the settled trophy: the owner seal takes
    // the status column, and no availability language survives on it.
    await expect.poll(() => page.locator('.con-ma__card--taken .con-ma__seal').count(), {message: 'the taken milestone carries the owner seal'}).toBe(1);
    await expect.poll(() => page.locator('.con-ma__card--taken .con-ma__avail').count(), {message: 'no availability word on a settled trophy'}).toBe(0);
    await shoot(page, '50-milestones-taken');
    await focusCardAt(page, mineIdx);
    await press(page, 'Enter', 1500);
    if (await page.locator('.con-mafocus').count() > 0) {
      // A TAKEN item reads history: the race plate keeps the field (its history row first), and the bar offers no
      // dimmed «Получить» (FB).
      await expect.poll(() => page.locator('[data-ma-history]').count(), {message: 'the history row of the claim'}).toBe(1);
      await expect.poll(() => barText(page), {message: 'no claim verb on a taken item', timeout: 10_000}).not.toContain('ПОЛУЧИТЬ');
      // …AND ITS DECISION BAND SAYS NOTHING, SO IT DRAWS NO FRAME (#297 — the screen census in whole games: «a framed
      // band of 1641×64 with nothing painted in it»). The rail of a taken item is silent by the family's law; the band
      // keeps its box and gives its frame up — the audit names no empty frame of it.
      await expect(page.locator('.con-mafocus__decision'), 'the silent band gives its frame up').toHaveClass(/con-mafocus__decision--quiet/);
      const emptyBand = (await auditLayout(page, 'the detail of a taken milestone')).findings
        .filter((f) => f.kind === 'empty-frame' && f.sig.includes('con-mafocus__decision'))
        .map((f) => `${f.cls} · ${f.detail.slice(0, 100)}`);
      expect(emptyBand, 'no framed band stands empty').toEqual([]);
      await shoot(page, '51-detail-taken-mine');
      await press(page, 'Escape', 1000);
    }
    await press(page, 'Escape', 800);
  });
});
