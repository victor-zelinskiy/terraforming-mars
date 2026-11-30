import * as fs from 'fs';
import * as path from 'path';
import {test, expect, Page, APIRequestContext} from './consoleTest';
import {createGameWithCards, fetchPlayerModel, press, pressUntil, reloadConsole, settle, soloGameConfig} from './consoleStart';
import {readSettled} from './settledRead';
import {campaignBase, seedIdentity} from './campaignFixtures';
import {CardName} from '../../src/common/cards/CardName';
import {DeckCompositionModel} from '../../src/common/models/DeckCompositionModel';

/**
 * PRELUDE 2 — THE FULL INCLUSION (docs/claude/prompts/prelude2-pc05-spire-and-full-inclusion.md, stage II, ledger GX).
 * The expansion is in the premium scope WHOLE: the creator offers it, the deck meter counts it, the test mode's picker
 * deals it, MarsBot plays it.
 *
 *   A · the creator: the plate «Пролог 2» right after «Пролог», ON by default (the owner, 2026-11-06), its chip «требует Пролог»; with Prelude
 *       off the launch is flagged by name; with the bot seated no conflict; the choice persists; the deck fits (tv4k + deck).
 *   B · the deck meter: the plate's own contribution chips, the preludes total grows when it is switched on.
 *   C · the test mode's picker: the module «Пролог 2», a gated card marked and refused, a corporation, a prelude and a
 *       project picked → the launch → on the table.
 *   D · a bot table created through the creator with Prelude 2 in the test mode: the DECKS of the launch hold the set,
 *       and the launched prelude deck is the one the server counts for it (never the deal: the creator draws a seed per
 *       launch, #249); the bot is seated; F · a reload keeps the option.
 *   E · a Redux table with Prelude 2: Corridors of Power is never dealt (TRP0 is).
 *
 * Frames: `screenshots/prelude2-inclusion/`.
 */

const OUT = path.resolve('screenshots', 'prelude2-inclusion');
const TV = {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'} as const;
// A second profile ONLY for A's budget claim: nine plates in the expansions deck must fit the handheld's stage too.
const DECK = {id: 'deck', viewport: {width: 1280, height: 800}, query: '&consoleProfile=handheld'} as const;

const P2_CORPS: ReadonlyArray<string> = [
  CardName.NIRGAL_ENTERPRISES, CardName.PALLADIN_SHIPPING, CardName.SAGITTA_FRONTIER_SERVICES, CardName.ECOTEC, CardName.SPIRE,
];
/** The set (the 54 names pinned by `tests/cards/prelude2/Prelude2Manifest.spec.ts`) — D's record of its deal reads it. */
const P2_CARDS: ReadonlySet<string> = new Set<string>([
  CardName.ISHTAR_EXPEDITION, CardName.SUMMIT_LOGISTICS, CardName.CERES_TECH_MARKET, CardName.RED_APPEASEMENT,
  CardName.L1_TRADE_TERMINAL, CardName.CLOUD_TOURISM, CardName.GHG_SHIPMENT, CardName.SPONSORING_NATION,
  CardName.COLONIAL_REPRESENTATION, CardName.ENVOYS_FROM_VENUS, CardName.COLONIAL_ENVOYS, CardName.SPECIAL_PERMIT,
  CardName.FLOATING_REFINERY, CardName.FRONTIER_TOWN, CardName.JOVIAN_ENVOYS, CardName.MICROGRAVITY_NUTRITION,
  CardName.SOIL_STUDIES, CardName.STRATOSPHERIC_EXPEDITION, CardName.UNEXPECTED_APPLICATION, CardName.VENUS_ALLIES,
  CardName.VENUS_ORBITAL_SURVEY, CardName.VENUS_SHUTTLES, CardName.VENUS_TRADE_HUB, CardName.WG_PROJECT,
  CardName.APPLIED_SCIENCE, CardName.ATMOSPHERIC_ENHANCERS, CardName.BOARD_OF_DIRECTORS, CardName.COLONY_TRADE_HUB,
  CardName.CORRIDORS_OF_POWER, CardName.EARLY_COLONIZATION, CardName.FLOATING_TRADE_HUB, CardName.FOCUSED_ORGANIZATION,
  CardName.HIGH_CIRCLES, CardName.INDUSTRIAL_COMPLEX, CardName.MAIN_BELT_ASTEROIDS, CardName.NOBEL_PRIZE,
  CardName.OLD_MINING_COLONY, CardName.PLANETARY_ALLIANCE, CardName.PRESERVATION_PROGRAM, CardName.PROJECT_EDEN,
  CardName.RECESSION, CardName.RISE_TO_POWER, CardName.SOIL_BACTERIA, CardName.SPACE_LANES,
  CardName.SUITABLE_INFRASTRUCTURE, CardName.TERRAFORMING_DEAL, CardName.VENUS_CONTRACT, CardName.VENUS_L1_SHADE,
  CardName.WORLD_GOVERNMENT_ADVISOR, ...P2_CORPS,
]);

type Settings = Record<string, unknown>;

async function shoot(page: Page, profile: string, name: string): Promise<void> {
  const dir = path.join(OUT, profile);
  fs.mkdirSync(dir, {recursive: true});
  await page.screenshot({path: path.join(dir, `${name}.png`)});
}

/** Seed the creator's saved setup ONCE (the creator's own save must win on a later visit). */
async function seedSettings(page: Page, settings: Settings): Promise<void> {
  await page.addInitScript((s) => {
    if (window.localStorage.getItem('tm_last_game_settings') === null) {
      window.localStorage.setItem('tm_last_game_settings', JSON.stringify(s));
    }
  }, settings);
}

async function toCreator(page: Page, query: string): Promise<void> {
  await page.goto(`${campaignBase()}/?x=1${query}`);
  await page.waitForSelector('.cm-menu__items', {timeout: 60_000});
  await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => undefined);
  for (let i = 0; i < 12 && await page.locator('.cm-item--cursor').getAttribute('data-menu-item') !== 'create'; i++) {
    await press(page, 'ArrowDown', 120);
  }
  await expect(page.locator('.cm-item--cursor')).toHaveAttribute('data-menu-item', 'create');
  await press(page, 'Enter', 300);
  await page.waitForSelector('.cm-mode__tile', {timeout: 30_000});
  await press(page, 'Enter', 600);
  await page.waitForSelector('.cm-crew', {timeout: 30_000});
}

/** RB until the deck whose body matches `body` stands (act → verify → retry only without it). */
async function toDeck(page: Page, body: string): Promise<void> {
  await pressUntil(page, 'KeyE', async () => await page.locator(body).count() > 0, {tries: 6, settleMs: 400});
  await page.waitForSelector(body, {timeout: 15_000});
}

/**
 * The expansions deck's cursor onto the plate `id` — walked by GEOMETRY (the grid's columns differ by profile). Each
 * step's direction is read off the two plates AT REST (`readSettled`; no `settle` first — a menu page).
 */
async function cursorToExpansion(page: Page, id: string): Promise<void> {
  const plate = page.locator(`.cm-exp[data-exp="${id}"]`);
  for (let i = 0; i < 16; i++) {
    const step = await readSettled(page, () => page.evaluate((target) => {
      const want = document.querySelector(`.cm-exp[data-exp="${target}"]`)?.getBoundingClientRect();
      const at = document.querySelector('.cm-exp--cursor')?.getBoundingClientRect();
      if (want === undefined || at === undefined) {
        return 'none';
      }
      if (Math.abs(want.top - at.top) < 4 && Math.abs(want.left - at.left) < 4) {
        return 'here';
      }
      if (want.top > at.bottom - 4) {
        return 'ArrowDown';
      }
      if (want.bottom < at.top + 4) {
        return 'ArrowUp';
      }
      return want.left > at.left ? 'ArrowRight' : 'ArrowLeft';
    }, id), {settle: false, message: `the step towards «${id}»`});
    if (step === 'here' || step === 'none') {
      break;
    }
    await press(page, step, 180);
  }
  await expect(plate, `the cursor on «${id}»`).toHaveClass(/cm-exp--cursor/);
}

const plateOn = (page: Page, id: string) => page.locator(`.cm-exp[data-exp="${id}"]`).evaluate((el) => el.classList.contains('cm-exp--on'));

async function setExpansion(page: Page, id: string, on: boolean): Promise<void> {
  if (await plateOn(page, id) === on) {
    return;
  }
  await cursorToExpansion(page, id);
  await press(page, 'Enter', 500);
  await expect.poll(() => plateOn(page, id), {message: `«${id}» ${on ? 'on' : 'off'}`, timeout: 10_000}).toBe(on);
}

/** The deck body fits its scroll area — nine plates, never a scroll target. */
async function deckFits(page: Page): Promise<{fits: boolean, why: string}> {
  return page.evaluate(() => {
    const viewport = document.querySelector('.cm-create__deck .con-scroll-area__viewport') ?? document.querySelector('.cm-create__deck');
    if (viewport === null) {
      return {fits: false, why: 'no deck'};
    }
    const el = viewport as HTMLElement;
    return {fits: el.scrollHeight <= el.clientHeight + 1, why: `${el.scrollHeight} > ${el.clientHeight}`};
  });
}

/** X → the launch plate → A; the creation's request body. */
async function launch(page: Page): Promise<Record<string, unknown>> {
  await press(page, 'KeyX', 800);
  await expect(page.locator('.cm-overlay--launch'), 'the launch plate').toBeVisible({timeout: 15_000});
  const created = page.waitForRequest((r) => r.url().includes('/api/creategame') && r.method() === 'POST', {timeout: 60_000});
  await press(page, 'Enter', 400);
  return (await created).postDataJSON() as Record<string, unknown>;
}

/** The game the launch opened — the player id off the page's URL. */
async function launchedPlayer(page: Page): Promise<string> {
  await page.waitForURL(/[?&]id=p/, {timeout: 60_000});
  const id = new URL(page.url()).searchParams.get('id');
  expect(id, 'the launch opened a player view').toBeTruthy();
  return id!;
}

type Wire = {
  dealtCorporationCards?: Array<{name: string}>, dealtPreludeCards?: Array<{name: string}>, dealtProjectCards?: Array<{name: string}>,
  game: {
    gameOptions: {expansions: Record<string, boolean>, boardName?: string},
    automa?: {corporation?: {original: string}, actionDeckSize: number, recurringBonusCards: ReadonlyArray<string>},
    deckSize: number,
    discardPileSize: number,
    preludeDeckSize?: number,
  },
};
const wireOf = async (request: APIRequestContext, id: string) => await fetchPlayerModel(request, id) as unknown as Wire;

/** The decks the server counts for a launch, asked with the launch's own body: no deal in it, and no chance. */
async function decksOf(request: APIRequestContext, body: Record<string, unknown>): Promise<DeckCompositionModel> {
  const answer = await request.put('/api/deck-composition', {data: body});
  expect(answer.ok(), `PUT api/deck-composition failed: ${answer.status()}`).toBeTruthy();
  return await answer.json() as DeckCompositionModel;
}

for (const profile of [TV, DECK]) {
  test.describe(`Prelude 2 · the full inclusion · the creator · ${profile.id}`, () => {
    test.use({viewport: profile.viewport, deviceScaleFactor: 1, screen: profile.viewport});

    test(`A · the plate after «Пролог», ON by default, its chip, the named block, no bot conflict, persisted, the deck fits (${profile.id})`, async ({page}) => {
      test.setTimeout(300_000);
      await seedIdentity(page, 'Alice');
      await seedSettings(page, {gameMode: 'marsbot', players: [{name: 'Alice', color: 'blue'}], rules: {randomMilestonesAwards: false, randomBoardTiles: false}});
      await toCreator(page, profile.query);
      await toDeck(page, '.cm-expansions');
      await settle(page, {timeoutMs: 15_000}).catch(() => undefined);
      const ids = await page.locator('.cm-exp[data-exp]').evaluateAll((els) => els.map((e) => e.getAttribute('data-exp')));
      expect(ids.indexOf('prelude2'), 'the plate stands right after Prelude').toBe(ids.indexOf('prelude') + 1);
      await expect.poll(() => plateOn(page, 'prelude2'), {message: 'ON by default (the owner, 2026-11-06)'}).toBe(true);
      await expect(page.locator('.cm-exp[data-exp="prelude2"] [data-exp-needs="prelude"]'), 'its chip names Prelude').toHaveCount(1);
      await expect(page.locator('.cm-exp[data-exp="prelude2"] .cm-exp__name')).toHaveText('Пролог 2');
      const fit = await deckFits(page);
      expect(fit.fits, `nine plates fit the deck (${fit.why})`).toBe(true);
      await shoot(page, profile.id, 'a-01-expansions-default');

      if (profile.id === 'tv4k') {
        // ON with the bot seated: no conflict. Prelude off: the chip unmet, the deck flagged.
        await setExpansion(page, 'prelude', true);
        await setExpansion(page, 'prelude2', true);
        await expect(page.locator('.cm-exp[data-exp="prelude2"]'), 'no MarsBot conflict').not.toHaveClass(/cm-exp--conflict/);
        await setExpansion(page, 'prelude', false);
        await expect(page.locator('.cm-exp[data-exp="prelude2"] [data-exp-needs="prelude"]')).toHaveAttribute('data-exp-needs-met', 'no');
        await expect(page.locator('.cm-tabs__tab--flagged'), 'the expansions deck is flagged').toHaveCount(1);
        await shoot(page, profile.id, 'a-02-prelude-off-blocked');
        await setExpansion(page, 'prelude', true);
        await expect(page.locator('.cm-tabs__tab--flagged')).toHaveCount(0);
        await shoot(page, profile.id, 'a-03-on');
        // Persisted: the setup is saved with the launch, and the next visit reads it back.
        const body = await launch(page);
        expect((body.expansions as Record<string, boolean>).prelude2, 'the creation sends Prelude 2').toBe(true);
        expect(body.automa, 'with MarsBot').toBeTruthy();
        // THE LAUNCH NAVIGATES (the creator → the game it opened): a read of the page while the document changes hands
        // reads no page at all — «Execution context was destroyed» (CI 46234435029, #217). Wait for the game the launch
        // opened, then read what the launch saved (the origin's own storage); a navigation still in flight is one more
        // look, never a thrown poll.
        await launchedPlayer(page);
        const savedPrelude2 = async (): Promise<unknown> => {
          try {
            return await page.evaluate(() => JSON.parse(window.localStorage.getItem('tm_last_game_settings') ?? '{}').selectedExpansions?.prelude2);
          } catch (error) {
            if (/context was destroyed|navigat/i.test(String(error))) {
              return undefined;
            }
            throw error;
          }
        };
        await expect.poll(savedPrelude2, {message: 'the setup is saved with Prelude 2', timeout: 30_000}).toBe(true);
        await toCreator(page, profile.query);
        await toDeck(page, '.cm-expansions');
        await expect.poll(() => plateOn(page, 'prelude2'), {message: 'remembered'}).toBe(true);
      }
    });
  });
}

test.describe('Prelude 2 · the full inclusion · the table · tv4k', () => {
  test.use({viewport: TV.viewport, deviceScaleFactor: 1, screen: TV.viewport});

  test('B · the deck meter: the plate prints its contribution, the preludes total grows when it is on', async ({page}) => {
    test.setTimeout(240_000);
    await seedIdentity(page, 'Alice');
    await seedSettings(page, {gameMode: 'marsbot', players: [{name: 'Alice', color: 'blue'}], selectedExpansions: {corpera: true, prelude: true, venus: true, colonies: true, prelude2: false}});
    await toCreator(page, TV.query);
    await toDeck(page, '.cm-expansions');
    const total = async (tile: string) => Number(await page.locator(`[data-deck-tile="${tile}"]`).first().getAttribute('data-deck-total') ?? '0');
    await expect.poll(() => total('preludes'), {message: 'the meter counted', timeout: 30_000}).toBeGreaterThan(0);
    const chips = async () => page.locator('[data-exp-chips="prelude2"] [data-exp-chip]').evaluateAll((els) =>
      Object.fromEntries(els.map((e) => [e.getAttribute('data-exp-chip'), Number(e.getAttribute('data-exp-chip-amount'))])));
    await expect.poll(async () => Object.keys(await chips()).length, {message: 'the OFF plate prints what it would add', timeout: 30_000}).toBeGreaterThan(0);
    const off = {preludes: await total('preludes'), projects: await total('projects'), chips: await chips()};
    await setExpansion(page, 'prelude2', true);
    await expect.poll(() => total('preludes'), {message: 'the preludes deck grows by Prelude 2', timeout: 30_000}).toBeGreaterThan(off.preludes);
    const on = {preludes: await total('preludes'), projects: await total('projects')};
    await shoot(page, TV.id, 'b-meter');
    fs.mkdirSync(path.join(OUT, TV.id), {recursive: true});
    fs.writeFileSync(path.join(OUT, TV.id, 'b-meter.txt'), JSON.stringify({off, on}, null, 1));
    expect(on.projects, 'its gated projects join with Venus + Colonies on').toBeGreaterThan(off.projects);
  });

  test('C · the test mode\'s picker: the module «Пролог 2», a gated card refused by name, a corporation, a prelude and a project picked → on the table', async ({page, request}) => {
    test.setTimeout(360_000);
    await seedIdentity(page, 'admin');
    await seedSettings(page, {
      gameMode: 'marsbot', players: [{name: 'admin', color: 'blue'}],
      selectedExpansions: {corpera: true, prelude: true, prelude2: true, venus: true, colonies: false},
      rules: {testMode: true, randomMilestonesAwards: false, randomBoardTiles: false},
    });
    await toCreator(page, TV.query);
    await toDeck(page, '.cm-rules');
    const dev = page.locator('.cm-rule--sub');
    await expect(dev, 'the DEV row under the test mode').toHaveCount(1, {timeout: 15_000});
    for (let i = 0; i < 14 && !await dev.evaluate((el) => el.classList.contains('cm-row--cursor')); i++) {
      await press(page, 'ArrowDown', 150);
    }
    await press(page, 'Enter', 600);
    await page.waitForSelector('.cm-devcards', {timeout: 15_000});
    await press(page, 'Enter', 600); // «＋ Добавить карту» → the modules
    const module = page.locator('.cm-drow--module', {hasText: 'Пролог 2'});
    await expect(module, 'the module «Пролог 2»').toHaveCount(1, {timeout: 15_000});
    for (let i = 0; i < 20 && !await module.evaluate((el) => el.classList.contains('cm-drow--cursor')); i++) {
      await press(page, 'ArrowDown', 120);
    }
    await press(page, 'Enter', 600);
    const rowNamed = (name: string) => page.locator('.cm-drow', {has: page.locator('.cm-drow__name', {hasText: new RegExp(`^${name}$`)})});
    const pick = async (name: string) => {
      const row = rowNamed(name);
      await expect(row, name).toHaveCount(1, {timeout: 15_000});
      for (let i = 0; i < 70 && !await row.evaluate((el) => el.classList.contains('cm-drow--cursor')); i++) {
        await press(page, 'ArrowDown', 90);
      }
      await press(page, 'Enter', 400);
      return row;
    };
    // A GATED card (Colonies off): shown, marked, refused.
    const ceres = await pick('Технорынок Цереры');
    await expect(ceres, 'the gated card names its module').toHaveAttribute('data-dev-gate', 'colonies');
    await expect(ceres).not.toHaveClass(/cm-drow--chosen/);
    await shoot(page, TV.id, 'c-01-gated');
    // Back to the list's top (it clamps there): act → verify (the first row holds the cursor) → retry only without it.
    await pressUntil(page, 'ArrowUp', async () => await page.locator('.cm-devcards__list .cm-drow').first()
      .evaluate((el) => el.classList.contains('cm-drow--cursor')), {tries: 80, settleMs: 60});
    await expect(await pick('Spire')).toHaveClass(/cm-drow--chosen/);
    await expect(await pick('Нобелевская премия')).toHaveClass(/cm-drow--chosen/);
    await expect(await pick('Экспедиция Иштар')).toHaveClass(/cm-drow--chosen/);
    await shoot(page, TV.id, 'c-02-picked');
    await pressUntil(page, 'Escape', async () => await page.locator('.cm-devcards').count() === 0, {tries: 3, settleMs: 500});
    const body = await launch(page);
    expect(body.customCorporationsList, 'the corporation rides the creation').toEqual(expect.arrayContaining(['Spire']));
    expect(body.customPreludes).toEqual(expect.arrayContaining(['Nobel Prize']));
    expect(body.customProjectCards).toEqual(expect.arrayContaining(['Ishtar Expedition']));
    const id = await launchedPlayer(page);
    const wire = await wireOf(request, id);
    expect((wire.dealtCorporationCards ?? []).map((c) => c.name), 'Spire dealt').toContain('Spire');
    expect((wire.dealtPreludeCards ?? []).map((c) => c.name), 'Nobel Prize dealt').toContain('Nobel Prize');
    expect((wire.dealtProjectCards ?? []).map((c) => c.name), 'Ishtar Expedition dealt').toContain('Ishtar Expedition');
    expect(wire.game.gameOptions.expansions.prelude2, 'the table plays Prelude 2').toBe(true);
  });

  test('D · a bot table through the creator in the test mode: Prelude 2 in the decks of the launch, the bot seated; F · a reload keeps the option', async ({page, request}) => {
    test.setTimeout(300_000);
    await seedIdentity(page, 'admin');
    await seedSettings(page, {
      gameMode: 'marsbot', players: [{name: 'admin', color: 'blue'}],
      selectedExpansions: {corpera: true, prelude: true, prelude2: true, venus: true, colonies: true},
      rules: {testMode: true, randomMilestonesAwards: false, randomBoardTiles: false},
    });
    await toCreator(page, TV.query);
    const body = await launch(page);
    expect((body.expansions as Record<string, boolean>).prelude2).toBe(true);
    expect(body.automa, 'MarsBot is seated').toBeTruthy();
    const id = await launchedPlayer(page);
    const wire = await wireOf(request, id);
    const dealt = [...(wire.dealtCorporationCards ?? []), ...(wire.dealtPreludeCards ?? []), ...(wire.dealtProjectCards ?? [])].map((c) => c.name);
    const p2 = dealt.filter((name) => P2_CARDS.has(name));
    // A RED NAMES ITS GAME: the creator draws a new seed for every launch, and the server picks the map of «random all»
    // by a draw of its own (`Math.random`, not that seed) — a replay needs both.
    const game = `seed=${String(body.seed)} board=${wire.game.gameOptions.boardName} player=${id}`;
    test.info().annotations.push({type: 'game', description: `${game} · ${p2.length} Prelude 2 cards among ${dealt.length} dealt`});
    fs.mkdirSync(path.join(OUT, TV.id), {recursive: true});
    fs.writeFileSync(path.join(OUT, TV.id, 'd-deal.txt'), `${game}\ndealt ${dealt.length}\nprelude2 ${p2.join(', ')}`);
    expect(wire.game.gameOptions.expansions.prelude2, 'the table plays Prelude 2').toBe(true);
    // THE DECKS, NEVER THE DEAL (#249): «one of the 38 dealt cards is of the set» is a bet on an unseeded draw. The saved
    // setup is merged over the creator's defaults, so Promo, Ares and the Delta Project deal into this table too, and
    // the bet is lost about once in 350 – 400 launches (0.28 % from the decks' sizes; 10 of 4,000 launches through
    // `Game.newInstance`). Every claim below holds for ANY deal, and held for each of those 4,000.
    const decks = await decksOf(request, body);
    for (const deck of ['corporations', 'preludes', 'projects'] as const) {
      expect(decks[deck].byModule.prelude2 ?? 0, `Prelude 2 cards in the ${deck} the launch deals from`).toBeGreaterThan(0);
    }
    const without = await decksOf(request, {...body, expansions: {...(body.expansions as Record<string, boolean>), prelude2: false}});
    for (const deck of ['preludes', 'projects'] as const) {
      expect(decks[deck].total, `the ${deck} deck is larger with the set than without it`).toBeGreaterThan(without[deck].total);
    }
    // THE LAUNCHED TABLE ITSELF, before anybody has played: every card of two of its decks is where the setup put it,
    // and together they are the decks counted above. A launch that lost the set's preludes or its projects is short by them.
    // · the preludes: left in the deck, or dealt to the human (MarsBot's setup takes project cards INSTEAD of preludes);
    const dealtPreludes = (wire.dealtPreludeCards ?? []).length;
    expect(dealtPreludes, 'the test mode dealt preludes').toBeGreaterThan(0);
    expect(wire.game.preludeDeckSize, 'the table says how many preludes its deck has left').toBeDefined();
    expect((wire.game.preludeDeckSize ?? 0) + dealtPreludes, 'the launched preludes (left + dealt) = the prelude deck of this launch')
      .toBe(decks.preludes.total);
    // · the projects: left, discarded, dealt, or in MarsBot's action deck (its other cards there are ONE bonus card off
    //   the bonus deck and every recurring one — `AutomaSetup`).
    // NOT COVERED on the launched table: its CORPORATIONS — no model says how many are left in that deck. For them only
    // the count for this launch is read (above).
    const dealtProjects = (wire.dealtProjectCards ?? []).length;
    expect(dealtProjects, 'the test mode dealt projects').toBeGreaterThan(0);
    const bot = wire.game.automa;
    expect(bot, 'MarsBot sits at the launched table').toBeDefined();
    const botProjects = (bot?.actionDeckSize ?? 0) - 1 - (bot?.recurringBonusCards.length ?? 0);
    expect(botProjects, 'MarsBot\'s action deck holds project cards').toBeGreaterThan(0);
    expect(wire.game.deckSize + wire.game.discardPileSize + dealtProjects + botProjects,
      'the launched projects (left + discarded + dealt + MarsBot\'s) = the project deck of this launch').toBe(decks.projects.total);
    // The bot's corporation is drawn AFTER the human's pick — the collision by `original` is pinned by the engine
    // specs (`AutomaPrelude2.spec`, each Prelude 2 corporation's MarsBot block), not by this deal.
    await settle(page, {timeoutMs: 40_000}).catch(() => undefined);
    await shoot(page, TV.id, 'd-01-start');
    // F · a reload keeps the option.
    await reloadConsole(page);
    expect((await wireOf(request, id)).game.gameOptions.expansions.prelude2, 'the option survives a reload').toBe(true);
  });

  test('E · a Redux table with Prelude 2 and MarsBot: created, the Parliament standing, Corridors of Power never dealt', async ({request}) => {
    test.setTimeout(120_000);
    // The whole prelude deck dealt over seeded tables (the test mode: ten each) — the replaced classic is in none.
    for (const seed of [0.11, 0.37, 0.73]) {
      const id = await createGameWithCards(request, [], {config: soloGameConfig({
        automa: {difficulty: 'normal'}, testMode: true, seed,
        expansions: {corpera: true, prelude: true, prelude2: true, venus: true, colonies: true, turmoilRedux: true},
      })});
      const wire = await wireOf(request, id) as Wire & {game: {parliament?: unknown}};
      expect(wire.game.gameOptions.expansions.prelude2, `seed ${seed}: Prelude 2 on`).toBe(true);
      expect(wire.game.parliament, `seed ${seed}: the Parliament stands`).toBeTruthy();
      expect((wire.dealtPreludeCards ?? []).map((c) => c.name), `seed ${seed}: never the replaced classic`).not.toContain(CardName.CORRIDORS_OF_POWER);
    }
  });
});
