import * as fs from 'fs';
import * as path from 'path';
import {test, expect, Page, APIRequestContext, Locator} from './consoleTest';
import {cinematicBeat, press, pressUntil, pressUntilVisible, walkFocusUntil} from './consoleStart';
import {readSettled} from './settledRead';
import {campaignBase, createCampaign, seedIdentity} from './campaignFixtures';

/**
 * CAMPAIGN MISSION MODIFIERS — the roguelike layer of the route (2026-11-06; the shuffled layout 2026-11-07).
 *   A · the creator: in a campaign every rolled rule that is on («Случайные достижения и награды», «Случайные места для
 *       тайлов») carries its dial «Шанс на миссию» right under it, in its column; ◄ ► step it along
 *       10 · 15 · 20 · 30 · 40 · 50 %, A cycles; the shuffle dial starts at 10 %.
 *   B · the map: every mission whose slot rolled the random set (Hollandia always) wears the «Случайные достижения» badge —
 *       and only those; X on such a card names the modifier in the inspect.
 *   C · the map: the same for the shuffled layout — «Случайные клетки»; the inspect never promises printed bonuses.
 * The roll itself is unit-tested (`tests/campaign/missionModifiers.spec.ts`); here the deal is the CLASS: a route is
 * created at 50 % until at least one slot carries the modifier, and the badges are matched against the server's model.
 */

const TV = {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'};
test.use({viewport: TV.viewport});

async function shot(page: Page, name: string): Promise<void> {
  const dir = path.join('screenshots', 'campaign-modifiers', TV.id);
  fs.mkdirSync(dir, {recursive: true});
  await page.screenshot({path: path.join(dir, `${name}.png`)});
}

async function modifiedSlots(request: APIRequestContext, id: string, modifier: 'randomMA' | 'shuffleMap' = 'randomMA'): Promise<Array<number>> {
  const res = await request.get(`${campaignBase()}/api/campaign?id=${id}&name=Alice`);
  expect(res.ok(), await res.text()).toBeTruthy();
  const model = await res.json() as {missions: Array<{slot: number, modifiers?: Array<{id: string}>}>};
  return model.missions.filter((m) => (m.modifiers ?? []).some((x) => x.id === modifier)).map((m) => m.slot);
}

/** A rule's box and its dial's box (null: not laid out). */
async function boxesOf(parent: Locator, under: Locator) {
  return [await parent.boundingBox(), await under.boundingBox()] as const;
}

/** The next arrow that brings the creator's cursor onto the «Шанс на миссию» dial ('here' on it, 'none' unreadable). */
async function dialStep(page: Page): Promise<string> {
  return page.evaluate(() => {
    const want = document.querySelector('[data-rule-sub="maChance"]')?.getBoundingClientRect();
    const at = document.querySelector('.cm-rules .cm-row--cursor')?.getBoundingClientRect();
    if (want === undefined || at === undefined) {
      return 'none';
    }
    if (Math.abs(want.top - at.top) < 4 && Math.abs(want.right - at.right) < 4) {
      return 'here';
    }
    if (Math.abs(want.right - at.right) >= 4) {
      return want.right > at.right ? 'ArrowRight' : 'ArrowLeft';
    }
    return want.top > at.top ? 'ArrowDown' : 'ArrowUp';
  });
}

/** Every route card's height (rounded). */
async function cardHeights(page: Page): Promise<Array<number>> {
  return page.locator('.cmap__card').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
}

/** The index of the route card under the map's cursor (as a string — `walkFocusUntil`'s position). */
async function routeCursor(page: Page): Promise<string> {
  return page.locator('.cmap__card').evaluateAll((els) => String(els.findIndex((el) => el.classList.contains('cmap__card--cursor'))));
}

test('A — the creator: «Шанс на миссию» under each rolled rule, stepped by ◄ ► and cycled by A', async ({page}) => {
  test.setTimeout(180_000);
  await seedIdentity(page, 'Alice');
  await page.addInitScript((s) => {
    if (window.localStorage.getItem('tm_last_game_settings') === null) {
      window.localStorage.setItem('tm_last_game_settings', JSON.stringify(s));
    }
  }, {
    sessionMode: 'campaign', gameMode: 'multiplayer',
    players: [{name: 'Alice', color: 'blue'}, {name: 'Bruno', color: 'red'}],
    rules: {randomMilestonesAwards: true, randomBoardTiles: true}, campaignRandomMAChance: 30,
  });
  await page.goto(`${campaignBase()}/?x=1${TV.query}`);
  await page.waitForSelector('.cm-menu__items', {timeout: 60_000});
  await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => undefined);
  await pressUntil(page, 'ArrowDown', async () => await page.locator('.cm-item--cursor').getAttribute('data-menu-item') === 'create',
    {tries: 12, settleMs: 120});
  await press(page, 'Enter', 300);
  await page.waitForSelector('.cm-mode__tile', {timeout: 30_000});
  await expect(page.locator('.cm-mode__tile--cursor')).toHaveClass(/cm-mode__tile--campaign/);
  await press(page, 'Enter', 600);
  await page.waitForSelector('.cm-crew', {timeout: 30_000});
  await pressUntilVisible(page, 'KeyE', '.cm-rules', {tries: 6, settleMs: 400});
  const dial = page.locator('[data-rule-sub="maChance"]');
  await expect(dial, 'the dial stands in a campaign with the rule on').toHaveCount(1, {timeout: 15_000});
  await expect(dial.locator('.cm-rule__dial-value')).toHaveText('30%');
  const shuffleDial = page.locator('[data-rule-sub="shuffleChance"]');
  await expect(shuffleDial, 'the shuffled layout has its own dial').toHaveCount(1);
  await expect(shuffleDial.locator('.cm-rule__dial-value'), 'the shuffle dial starts at 10 %').toHaveText('10%');
  // Each dial right under its parent rule — in its column, the next row down (the wide grid and the list alike).
  for (const [rule, under] of [['Случайные достижения и награды', dial], ['Случайные места для тайлов', shuffleDial]] as const) {
    const parent = page.locator('.cm-rule').filter({hasText: rule}).first();
    const [p, d] = await readSettled(page, () => boxesOf(parent, under), {message: `«${rule}» and its dial`});
    expect(p !== null && d !== null).toBe(true);
    expect(d!.y, `the dial stands below «${rule}»`).toBeGreaterThan(p!.y + p!.height - 2);
    expect(d!.y, `the dial is the NEXT row under «${rule}»`).toBeLessThan(p!.y + p!.height * 2.2);
    expect(d!.x + d!.width, `the dial shares the column of «${rule}»`).toBeGreaterThan(p!.x + p!.width - 4);
    expect(d!.x + d!.width).toBeLessThan(p!.x + p!.width + 4);
  }

  // Walk the cursor onto the dial by GEOMETRY (the deck is a grid on the wide creator, a list elsewhere) — each step read
  // AT REST, so a cursor still gliding never decides the next arrow.
  for (let i = 0; i < 12; i++) {
    const step = await readSettled(page, () => dialStep(page), {message: 'the cursor against the dial'});
    if (step === 'here' || step === 'none') {
      break;
    }
    await press(page, step, 180);
  }
  await expect(dial).toHaveClass(/cm-row--cursor/);
  await press(page, 'ArrowRight', 200);
  await expect(dial.locator('.cm-rule__dial-value')).toHaveText('40%');
  await expect(page.locator('.cm-rules'), '◄ ► dial the value — the deck stays').toHaveCount(1);
  await press(page, 'Enter', 200);
  await expect(dial.locator('.cm-rule__dial-value')).toHaveText('50%');
  await press(page, 'Enter', 200);
  await expect(dial.locator('.cm-rule__dial-value')).toHaveText('10%');
  await press(page, 'ArrowLeft', 200);
  await expect(dial.locator('.cm-rule__dial-value')).toHaveText('10%');
  await press(page, 'ArrowRight', 200);
  await expect(shuffleDial.locator('.cm-rule__dial-value'), 'the other dial never moves with this one').toHaveText('10%');
  await shot(page, 'a-creator-dial');
});

test('B — the map: the badge on exactly the modified missions, named in the inspect', async ({page, request}) => {
  test.setTimeout(180_000);
  let id = '';
  let slots: Array<number> = [];
  for (let i = 0; i < 12 && slots.length === 0; i++) {
    id = (await createCampaign(request, {randomMA: 'All milestones and awards'}, {randomMAChance: 50})).id;
    slots = await modifiedSlots(request, id);
  }
  expect(slots.length, 'a 50 % route rolled at least one modifier in 12 tries').toBeGreaterThan(0);

  await seedIdentity(page, 'Alice');
  await page.goto(`${campaignBase()}/campaign?id=${id}${TV.query}`);
  await page.waitForSelector('.cmap__card', {timeout: 30_000});
  await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => undefined);
  const cards = page.locator('.cmap__card');
  await expect(cards).toHaveCount(4);
  await expect.poll(async () => {
    const out: Array<number> = [];
    for (let i = 0; i < 4; i++) {
      if (await cards.nth(i).locator('[data-mission-modifier="randomMA"]').count() > 0) {
        out.push(i);
      }
    }
    return out;
  }, {message: 'the badges stand on the slots the server rolled'}).toEqual(slots);
  await expect(page.locator('[data-mission-modifier="randomMA"]').first()).toContainText(/Случайные достижения/i);
  // Zero layout: every card of the route keeps one height whatever it rolled.
  const heights = await readSettled(page, () => cardHeights(page), {message: 'the route cards'});
  expect(new Set(heights).size, `card heights ${heights.join(', ')}`).toBe(1);
  await cinematicBeat(page, 1600, 'the route reveal + the one-shot seal finish before the frame');
  await shot(page, 'b-map-badges');

  // The cursor onto the first modified mission — each hop verified by the cursor's own move (`walkFocusUntil`).
  expect(await walkFocusUntil(page, async () => await routeCursor(page) === String(slots[0]), () => routeCursor(page), 8, 300),
    `the cursor reaches mission slot ${slots[0]}`).toBe(true);
  await press(page, 'KeyX', 600);
  await expect(page.locator('.cminsp')).toBeVisible();
  await expect(page.locator('.cminsp__mod')).toHaveCount(1);
  await expect(page.locator('.cminsp__mod-name')).toHaveText('Случайные достижения и награды');
  await cinematicBeat(page, 500, 'the inspect layer unfolds before the frame');
  await shot(page, 'b-inspect-modifier');
});

test('C — the map: the shuffled layout wears its own badge, and the inspect never promises printed bonuses', async ({page, request}) => {
  test.setTimeout(180_000);
  let id = '';
  let slots: Array<number> = [];
  for (let i = 0; i < 12 && slots.length === 0; i++) {
    id = (await createCampaign(request, {shuffleMapOption: true}, {shuffleMapChance: 50})).id;
    slots = await modifiedSlots(request, id, 'shuffleMap');
  }
  expect(slots.length, 'a 50 % route rolled at least one shuffled layout in 12 tries').toBeGreaterThan(0);

  await seedIdentity(page, 'Alice');
  await page.goto(`${campaignBase()}/campaign?id=${id}${TV.query}`);
  await page.waitForSelector('.cmap__card', {timeout: 30_000});
  await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => undefined);
  const cards = page.locator('.cmap__card');
  await expect(cards).toHaveCount(4);
  await expect.poll(async () => {
    const out: Array<number> = [];
    for (let i = 0; i < 4; i++) {
      if (await cards.nth(i).locator('[data-mission-modifier="shuffleMap"]').count() > 0) {
        out.push(i);
      }
    }
    return out;
  }, {message: 'the shuffle badges stand on the slots the server rolled'}).toEqual(slots);
  await expect(page.locator('[data-mission-modifier="shuffleMap"]').first()).toContainText(/Случайные клетки/i);
  await cinematicBeat(page, 1600, 'the route reveal + the one-shot seal finish before the frame');
  await shot(page, 'c-map-shuffle');

  // The cursor onto the first modified mission — each hop verified by the cursor's own move (`walkFocusUntil`).
  expect(await walkFocusUntil(page, async () => await routeCursor(page) === String(slots[0]), () => routeCursor(page), 8, 300),
    `the cursor reaches mission slot ${slots[0]}`).toBe(true);
  await press(page, 'KeyX', 600);
  await expect(page.locator('.cminsp')).toBeVisible();
  await expect(page.locator('.cminsp__mod-name').filter({hasText: 'Случайные места для тайлов'})).toHaveCount(1);
  // A mission ahead (every slot of a fresh route) reads its honest note.
  await expect(page.locator('.cminsp__note')).toContainText('перемешаются при запуске');
  await cinematicBeat(page, 500, 'the inspect layer unfolds before the frame');
  await shot(page, 'c-inspect-shuffle');
});
