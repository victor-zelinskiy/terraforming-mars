import * as fs from 'fs';
import * as path from 'path';
import {test, expect, Page} from './consoleTest';
import {openConsole, press, pressUntil} from './consoleStart';
import {campaignBase, campaignModelAs, createCampaign, devCommit, launchMission, seedIdentity} from './campaignFixtures';
import {forceFrame, waitWithFrames} from './consoleEndgameHarness';
import {readSettled} from './settledRead';

/**
 * THE CAMPAIGN'S LENGTH (2026-11-07) — 3…6 missions, four by default, the LAST always the finale.
 *   A · the creator: the campaign's map deck is the route briefing, and it IS the length dial — ◄ ► clamp along
 *       3 · 4 · 5 · 6, A cycles; the lane of unknown boards grows and shrinks with it, the last stop the finale's.
 *   B · the map of a six-mission campaign: six cards on the lane, ONE finale (the last), one height for all.
 *   C · the finale of a six-mission campaign: each human deploys FIVE corporations — the start's «Наследие» strip
 *       carries all five, whole, on screen (the final count's three charters + «+N» is the endgame's own pure rule).
 * The rules (length ladder, the bot's rhythm, the corporation floor, the finale on the last slot) are unit-tested in
 * `tests/campaign/campaignLength.spec.ts`; here the surfaces.
 */

const TV = {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'};
test.use({viewport: TV.viewport});

async function shot(page: Page, name: string): Promise<void> {
  const dir = path.join('screenshots', 'campaign-length', TV.id);
  fs.mkdirSync(dir, {recursive: true});
  await page.screenshot({path: path.join(dir, `${name}.png`)});
}

/** B — every map card's box, read behind a forced frame (headless paints only when asked). */
async function cardBoxes(page: Page): Promise<Array<{h: number, left: number, right: number}>> {
  await forceFrame(page);
  return page.locator('.cmap__card').evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return {h: Math.round(r.height), left: r.left, right: r.right};
  }));
}

/** C — the start's «Наследие» strip: every docked corporation and whether it stands whole on screen (behind a forced frame). */
async function legacyDocks(page: Page): Promise<Array<{name: string, inside: boolean}>> {
  await forceFrame(page);
  return page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-legacy-dock]')].map((el) => {
    const r = el.getBoundingClientRect();
    return {name: el.dataset.legacyDock ?? '', inside: r.width > 0 && r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight};
  }));
}

const EXPANSIONS = {
  corpera: true, promo: true, venus: true, colonies: true, prelude: true,
  prelude2: false, turmoil: false, community: false, ares: false, moon: false,
  pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false,
};

test('A — the creator: the route briefing IS the length dial (3…6, four by default)', async ({page}) => {
  test.setTimeout(180_000);
  await seedIdentity(page, 'Alice');
  await page.addInitScript((s) => {
    if (window.localStorage.getItem('tm_last_game_settings') === null) {
      window.localStorage.setItem('tm_last_game_settings', JSON.stringify(s));
    }
  }, {sessionMode: 'campaign', gameMode: 'multiplayer', players: [{name: 'Alice', color: 'blue'}, {name: 'Bruno', color: 'red'}]});
  await page.goto(`${campaignBase()}/?x=1${TV.query}`);
  await page.waitForSelector('.cm-menu__items', {timeout: 60_000});
  await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => undefined);
  await pressUntil(page, 'ArrowDown', async () => await page.locator('.cm-item--cursor').getAttribute('data-menu-item') === 'create',
    {tries: 12, settleMs: 120});
  await press(page, 'Enter', 300);
  await page.waitForSelector('.cm-mode__tile', {timeout: 30_000});
  // The mode tile's little route is as long as the chosen campaign.
  await expect(page.locator('.cm-mode__tile--campaign .cm-mode__stop')).toHaveCount(4);
  await press(page, 'Enter', 600);
  await page.waitForSelector('.cm-crew', {timeout: 30_000});
  await pressUntil(page, 'KeyE', async () => await page.locator('[data-route-length]').count() > 0, {tries: 6, settleMs: 400});
  const brief = page.locator('[data-route-length]');
  await expect(brief).toHaveCount(1, {timeout: 15_000});
  const value = brief.locator('[data-route-length-value]');
  const stops = brief.locator('.cm-routebrief__stop:not(.cm-routestop-leave-active)');
  const finals = brief.locator('.cm-routebrief__stop--final:not(.cm-routestop-leave-active)');
  await expect(value).toHaveText('4');
  await expect(stops).toHaveCount(4);

  await press(page, 'ArrowRight', 250);
  await expect(value).toHaveText('5');
  await press(page, 'ArrowRight', 250);
  await expect(value).toHaveText('6');
  await press(page, 'ArrowRight', 250);
  await expect(value, '◄ ► clamp at six').toHaveText('6');
  await expect(stops).toHaveCount(6);
  await expect(finals, 'one finale — the last stop').toHaveCount(1);
  await expect(page.locator('.cm-create .cm-tabs__tab--active'), '◄ ► dial the length — the deck stays').toHaveText(/маршрут/i);
  // The launch panel names the length too.
  await expect(page.locator('.cm-launch__map-name')).toContainText('Миссий: 6');
  await shot(page, 'a-creator-six');

  await press(page, 'Enter', 250);
  await expect(value, 'A cycles past six to three').toHaveText('3');
  await expect(stops).toHaveCount(3);
  await press(page, 'ArrowLeft', 250);
  await expect(value, '◄ ► clamp at three').toHaveText('3');
  await shot(page, 'a-creator-three');
});

test('B — a six-mission map: six cards, the last the finale, one height', async ({page, request}) => {
  test.setTimeout(180_000);
  const {id} = await createCampaign(request, {}, {missionCount: 6});
  await seedIdentity(page, 'Alice');
  await page.goto(`${campaignBase()}/campaign?id=${id}${TV.query}`);
  await page.waitForSelector('.cmap__card', {timeout: 30_000});
  await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => undefined);
  const cards = page.locator('.cmap__card');
  await expect(cards).toHaveCount(6);
  await expect(page.locator('.ccard__final-banner')).toHaveCount(1);
  await expect(cards.nth(5).locator('.ccard__final-banner')).toHaveCount(1);
  await expect(page.locator('.cmap__head')).toContainText(/Миссия 1 из 6/i);
  // The boxes AT REST (two equal reads a frame apart) — never wherever the map's entrance had got to.
  const boxes = await readSettled(page, () => cardBoxes(page), {message: 'the six map cards'});
  expect(new Set(boxes.map((b) => b.h)).size, `card heights ${boxes.map((b) => b.h).join(', ')}`).toBe(1);
  for (let i = 1; i < boxes.length; i++) {
    expect(boxes[i].left, `card ${i} never overlaps card ${i - 1}`).toBeGreaterThanOrEqual(boxes[i - 1].right - 1);
  }
  expect(boxes[5].right, 'the route fits the screen').toBeLessThanOrEqual(TV.viewport.width);
  await waitWithFrames(page, async () => page.evaluate(() =>
    [...document.querySelectorAll('.cmap__node')].every((el) => el.getAnimations().every((a) => a.playState !== 'running'))),
  15_000, 'the route standing');
  await shot(page, 'b-map-six');
});

test('C — the finale of a six-mission campaign: five corporations per seat, all on the start’s «Наследие» strip', async ({page, request}) => {
  test.setTimeout(240_000);
  const names = ['Alice', 'Bruno'];
  const lineages: Record<number, Array<string>> = {
    0: ['Ecoline', 'Mining Guild', 'Tharsis Republic', 'CrediCor', 'Interplanetary Cinematics'],
    1: ['Helion', 'Saturn Systems', 'Teractor', 'Thorgate', 'Inventrix'],
  };
  const {id} = await createCampaign(request, {
    testMode: true,
    players: names.map((name, i) => ({name, color: ['blue', 'red'][i], beginner: false, handicap: 0, first: i === 0})),
    expansions: EXPANSIONS,
  }, {missionCount: 6});
  // Five fabricated missions grow each lineage in acquisition order; the sixth deploys it («Штаб»).
  for (let slot = 0; slot < 5; slot++) {
    await devCommit(request, id, slot % 2 === 0 ? [0, 1] : [1, 0], {
      lineages: {0: lineages[0].slice(0, slot + 1), 1: lineages[1].slice(0, slot + 1)},
    });
  }
  await launchMission(request, id);
  const ids: Array<string> = [];
  for (const name of names) {
    const pid = (await campaignModelAs(request, id, name)).missions[5]?.yourPlayerId;
    expect(pid, `no finale seat for ${name}`).toBeTruthy();
    ids.push(pid!);
  }

  // ── The start: the finale opens on the selection, its «Наследие» strip carrying all five, whole, on screen. ──
  await openConsole(page, ids[0], TV.query);
  await page.waitForSelector('.con-start__frame', {timeout: 90_000});
  await waitWithFrames(page, async () => (await page.locator('[data-legacy-dock]').count()) >= 5, 60_000, 'the lineage strip');
  // The strip AT REST — inside the standing start scene (a decision on screen), so no `settle` first.
  const legacy = await readSettled(page, () => legacyDocks(page), {settle: false, message: 'the lineage strip'});
  expect(legacy.map((l) => l.name), 'the whole lineage in acquisition order').toEqual(lineages[0]);
  for (const l of legacy) {
    expect(l.inside, `${l.name} is on screen`).toBe(true);
  }
  await shot(page, 'c-start-five-corporations');

  // The final COUNT of such a lineage is the endgame's own rule — three charters behind the face and the rest named
  // «+N» (`LINEAGE_VISIBLE` / `lineageShown`, consoleEndgamePodium) — and is not re-walked here: the generic API
  // terraformer that drives a table to the count can loop on what a five-corporation deal offers (the deal is not
  // seeded — a mission rolls its own), and a journey that may never arrive is a flake, not a check.
});

test('D — the finale of a THREE-mission campaign DRAFTS its third corporation: a lineage of two, the corp step dealt', async ({page, request}) => {
  test.setTimeout(240_000);
  // The owner, 2026-11-07: the finale's company is THREE corporations — a route of three missions grows only two,
  // so its finale keeps the ordinary corporation pick (`campaignFinalePicksCorporation`); a longer route deploys
  // what it grew with no pick (test C).
  const names = ['Alice', 'Bruno'];
  const lineages: Record<number, Array<string>> = {0: ['Ecoline', 'Mining Guild'], 1: ['Helion', 'Saturn Systems']};
  const {id} = await createCampaign(request, {
    testMode: true,
    players: names.map((name, i) => ({name, color: ['blue', 'red'][i], beginner: false, handicap: 0, first: i === 0})),
    expansions: EXPANSIONS,
  }, {missionCount: 3});
  for (let slot = 0; slot < 2; slot++) {
    await devCommit(request, id, slot % 2 === 0 ? [0, 1] : [1, 0], {
      lineages: {0: lineages[0].slice(0, slot + 1), 1: lineages[1].slice(0, slot + 1)},
    });
  }
  await launchMission(request, id);
  const pid = (await campaignModelAs(request, id, 'Alice')).missions[2]?.yourPlayerId;
  expect(pid, 'no finale seat for Alice').toBeTruthy();

  // ── The server: the finale's selection carries a CORPORATION step with a real deal. ──
  const model = await (await request.get(`/api/player?id=${pid}`)).json();
  expect(model.game.gameOptions.campaign?.final, 'the third mission IS the finale').toBe(true);
  expect(model.waitingFor?.type).toBe('initialCards');
  const steps: Array<{title: string | {message: string}, cards?: Array<unknown>}> = model.waitingFor?.options ?? [];
  const titleOf = (t: string | {message: string}) => typeof t === 'string' ? t : t.message;
  const corpStep = steps.find((o) => titleOf(o.title).startsWith('Select corporation'));
  expect(corpStep, 'the finale deals a corporation to pick').toBeTruthy();
  expect((corpStep!.cards ?? []).length, 'two corporations dealt').toBeGreaterThanOrEqual(2);

  // ── The screen: the start opens on the selection, the «Наследие» strip carries the lineage of two. ──
  await openConsole(page, pid!, TV.query);
  await page.waitForSelector('.con-start__frame', {timeout: 90_000});
  await waitWithFrames(page, async () => (await page.locator('[data-legacy-dock]').count()) >= 2, 60_000, 'the lineage strip');
  await expect.poll(() => page.locator('[data-legacy-dock]').evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.legacyDock)))
    .toEqual(lineages[0]);
  await shot(page, 'd-start-three-mission-finale-corp-pick');
});

/** E — what the legacy's window holds, each part by its words, and the rows of it that do not stand whole above the command bar. */
async function legacyWindow(page: Page): Promise<{corps: number, titles: number, blocks: number, cut: Array<string>, bottom: number, bar: number}> {
  await forceFrame(page);
  return page.evaluate(() => {
    const card = document.querySelector('.cmap__dossier--legacy')!.getBoundingClientRect();
    const bar = document.querySelector('.con-cmdbar')!.getBoundingClientRect().top;
    const parts = [...document.querySelectorAll<HTMLElement>('.cleg__card, .cleg__title, .cleg__fact, .cleg__cap')];
    return {
      corps: document.querySelectorAll('.cleg__zone--corps .cleg__card').length, titles: document.querySelectorAll('.cleg__title').length,
      blocks: new Set([...document.querySelectorAll('.cleg__zone')].map((zone) => Math.round(zone.getBoundingClientRect().top))).size,
      cut: parts.filter((el) => {
        const r = el.getBoundingClientRect();
        return r.bottom > Math.min(card.bottom, bar) + 1 || r.right > card.right + 1 || r.left < card.left - 1;
      }).map((el) => (el.textContent ?? el.className).trim().slice(0, 40)),
      bottom: Math.round(card.bottom), bar: Math.round(bar),
    };
  });
}

test('E — a seat\'s LEGACY before the finale of six: five corporations, the ledger and five titles stand whole in their window', async ({page, request}) => {
  test.setTimeout(240_000);
  const lineages: Record<number, Array<string>> = {
    0: ['Ecoline', 'Mining Guild', 'Tharsis Republic', 'CrediCor', 'Interplanetary Cinematics'],
    1: ['Helion', 'Saturn Systems', 'Teractor', 'Thorgate', 'Inventrix'],
  };
  const {id} = await createCampaign(request, {}, {missionCount: 6});
  for (let slot = 0; slot < 5; slot++) {
    await devCommit(request, id, slot % 2 === 0 ? [0, 1] : [1, 0], {
      lineages: {0: lineages[0].slice(0, slot + 1), 1: lineages[1].slice(0, slot + 1)}, carryover: {0: ['Ants', 'Algae'], 1: []},
    });
  }
  await seedIdentity(page, 'Alice');
  await page.goto(`${campaignBase()}/campaign?id=${id}${TV.query}`);
  await page.waitForSelector('.cmap__card', {timeout: 30_000});
  await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => undefined);
  await press(page, 'ArrowDown', 300);
  expect(await pressUntil(page, 'Enter', async () => await page.locator('.cmap__dossier--legacy').count() > 0, {tries: 3, settleMs: 700}), 'A on a seat opens its legacy').toBe(true);
  const held = await readSettled(page, () => legacyWindow(page), {message: 'the legacy\'s window'});
  await shot(page, 'e-legacy-five');
  expect(held.corps, 'the whole lineage').toBe(5);
  expect(held.titles, 'a title for every mission').toBe(5);
  expect(held.blocks, 'the three blocks stand side by side').toBe(1);
  expect(held.cut, `nothing of it is cut (the window ends at ${held.bottom}, the bar begins at ${held.bar})`).toEqual([]);
  expect(held.bottom, 'the window ends above the command bar').toBeLessThanOrEqual(held.bar);
});
