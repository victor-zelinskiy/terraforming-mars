import {test, expect, Page, Locator} from './consoleTest';
import {press, pressUntil, pressUntilGone, pressUntilVisible, settle} from './consoleStart';
import {campaignBase, seedIdentity} from './campaignFixtures';

/**
 * THE ROOMS OF THE MAIN MENU NO GAME WALKS THROUGH — the language, the participant's type, the local network's hosts. A game begins behind
 * them, so no saved table and no played game ever stood here: the map of the screens (2026-12-25) counted sixty states of the menu nobody
 * had looked at at the couch's size. Each room is opened by its own button and closed by B.
 *
 * The local network is the desktop bridge's (`window.desktopBridge`): here three couches it names — one that answers with games, one that
 * answers with none for this name, one that does not answer.
 */
const TV = {width: 1920, height: 1080};

type Answer = 'games' | 'none' | 'silent';
/** The couches' own names — a player's words, never the product's. */
const LIVING = 'Living room';
const STUDY = 'Study';
const BEDROOM = 'Bedroom';
const COUCHES: ReadonlyArray<{id: string, name: string, address: string}> = [
  {id: 'living', name: LIVING, address: '192.168.50.20'},
  {id: 'study', name: STUDY, address: '192.168.50.21'},
  {id: 'bedroom', name: BEDROOM, address: '192.168.50.22'},
];
const PORT = 17325;

/** What a couch with games answers: the viewer's turn, another's turn, a table with nobody of this name (listed, refused). */
function gamesOf(name: string): Array<Record<string, unknown>> {
  const seat = (who: string, color: string, isYou: boolean) => ({name: who, color, isYou});
  const table = (id: string, title: string, boardName: string, more: Record<string, unknown>) => ({
    id, name: title, createdTimeMs: Date.now() - 3 * 3600 * 1000, phase: 'action', generation: 6, boardName,
    expansions: ['corpera', 'promo', 'venus', 'colonies', 'prelude', 'prelude2', 'turmoil', 'ares', 'community', 'moon', 'pathfinders'],
    players: [seat(name, 'blue', true), seat('Bruno', 'red', false), seat('Clara', 'green', false)],
    maxPlayers: 3, activePlayer: 'blue', finished: false, ambiguous: false, you: {id: `p-${id}`, color: 'blue'}, ...more,
  });
  return [
    table('g1a2b3c4d5e6', 'Субботняя партия', 'tharsis', {}),
    table('g2a2b3c4d5e6', 'Партия с очень длинным названием на весь вечер', 'hellas', {activePlayer: 'red'}),
    table('g3a2b3c4d5e6', 'Чужая партия', 'elysium', {you: undefined, players: [seat('Bruno', 'red', false), seat('Clara', 'green', false)], ambiguous: false}),
  ];
}

/** The bridge a desktop shell in host mode gives the page, and the couches' own answers. */
async function localNetwork(page: Page, name: string, answers: Readonly<Record<string, Answer>>): Promise<void> {
  const couches = COUCHES.filter((couch) => answers[couch.id] !== undefined);
  await page.addInitScript((hosts) => {
    const spoken: Record<string, unknown> = {
      desktopMode: false,
      getAppMode: () => Promise.resolve({requested: 'host', effective: 'host', embeddedStatus: 'ready', embeddedPort: 17325}),
      getLanState: () => Promise.resolve({visible: true, active: true, name: '', hosts}),
    };
    // (Whatever else the shell of the desktop is asked — the updates, the version, Steam — it answers with nothing.)
    (window as unknown as {desktopBridge: unknown}).desktopBridge = new Proxy(spoken, {
      get: (of, member) => member in of ? of[String(member)] : typeof member === 'string' && member !== 'then' && member !== 'platform' ? () => Promise.resolve(undefined) : undefined,
    });
  }, couches.map((couch) => ({id: couch.id, name: couch.name, addresses: [couch.address], port: PORT, version: ''})));
  for (const couch of couches) {
    const answer = answers[couch.id];
    await page.route(`http://${couch.address}:${PORT}/**`, (route) => answer === 'silent' ? route.abort('connectionrefused') :
      route.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(answer === 'games' ? gamesOf(name) : [])}));
  }
}

async function menu(page: Page, name: string): Promise<void> {
  await seedIdentity(page, name);
  await page.goto(`${campaignBase()}/?x=1&consoleProfile=tv`);
  await page.waitForSelector('.cm-menu__items', {timeout: 60_000});
  await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => undefined);
}

async function menuItem(page: Page, id: string): Promise<void> {
  await pressUntil(page, 'ArrowDown', async () => await page.locator('.cm-item--cursor').getAttribute('data-menu-item') === id, {tries: 14, settleMs: 120});
  await expect(page.locator('.cm-item--cursor')).toHaveAttribute('data-menu-item', id);
}

test.describe('the rooms of the main menu', () => {
  test.use({viewport: TV});

  test('the language: the list stands with the current one marked, the cursor walks it, B leaves it as it was', async ({page}) => {
    test.setTimeout(120_000);
    await menu(page, 'Zoya');
    expect(await pressUntilVisible(page, 'KeyY', '.cm-langlist'), 'Y opens the languages').toBe(true);
    await expect(page.locator('.cm-lang--current .cm-lang__current-tag')).toHaveCount(1);
    await expect(page.locator('.cm-lang--current .cm-lang__code')).toHaveText('RU');
    await press(page, 'ArrowDown', 300);
    await expect(page.locator('.cm-lang--cursor')).toHaveCount(1);
    await expect(page.locator('.cm-lang--cursor .cm-lang__code'), 'the cursor left the current one').not.toHaveText('RU');
    expect(await pressUntilGone(page, 'Escape', '.cm-langlist'), 'B closes it').toBe(true);
    await expect(page.locator('.cm-menu__items')).toBeVisible();
  });

  test('the participant\'s type: a player or the MarsBot — and with the bot seated it says why there is no second', async ({page}) => {
    test.setTimeout(180_000);
    await menu(page, 'Zoya');
    await menuItem(page, 'create');
    await pressUntilVisible(page, 'Enter', '.cm-mode__tile', {settleMs: 400});
    await pressUntilVisible(page, 'Enter', '.cm-crew', {settleMs: 600});
    const addRow = page.locator('.cm-crew .cm-row').last();
    const openTypes = async (): Promise<void> => {
      // (The couch's crew stands side by side: a card a participant, the add card at the end of the row.)
      await pressUntil(page, 'ArrowRight', async () => /cm-row--cursor/.test(await addRow.getAttribute('class') ?? ''), {tries: 6, settleMs: 200});
      await expect(addRow, 'the cursor stands on «add»').toHaveClass(/cm-row--add.*cm-row--cursor|cm-row--cursor.*cm-row--add/);
      expect(await pressUntilVisible(page, 'Enter', '.cm-typepick', {settleMs: 400}), 'the add row opens the types').toBe(true);
    };
    await openTypes();
    await expect(page.locator('.cm-type')).toHaveCount(2);
    await pressUntilVisible(page, 'ArrowRight', '.cm-type--bot.cm-type--cursor', {tries: 3, settleMs: 200});
    await expect(page.locator('.cm-type--bot'), 'the bot can be seated').not.toHaveClass(/cm-type--disabled/);
    expect(await pressUntilGone(page, 'Enter', '.cm-typepick', {settleMs: 500}), 'A seats the bot').toBe(true);
    await expect(page.locator('.cm-row__cube--bot')).toHaveCount(1);
    // (Seating may open the bot's own editor: B leaves it for the crew.)
    await pressUntil(page, 'Escape', async () => await page.locator('.cm-overlay').count() === 0, {tries: 3, settleMs: 400});
    await openTypes();
    await expect(page.locator('.cm-type--bot'), 'one bot a table').toHaveClass(/cm-type--disabled/);
    await expect(page.locator('.cm-type--bot .cm-type__blocked')).toBeVisible();
    expect(await pressUntilGone(page, 'Escape', '.cm-typepick')).toBe(true);
  });

  /** The creator's own saved setup, and the launch plate over it. */
  async function launchPlate(page: Page, settings: Record<string, unknown>): Promise<Locator> {
    await page.addInitScript((saved) => window.localStorage.setItem('tm_last_game_settings', JSON.stringify(saved)), settings);
    await menu(page, 'Zoya');
    await menuItem(page, 'create');
    await pressUntilVisible(page, 'Enter', '.cm-mode__tile', {settleMs: 400});
    await pressUntilVisible(page, 'Enter', '.cm-crew', {settleMs: 600});
    expect(await pressUntilVisible(page, 'KeyX', '.cm-overlay--launch', {tries: 3, settleMs: 800}), 'X opens the launch').toBe(true);
    return page.locator('.cm-overlay--launch');
  }

  test('the launch of the base game against the bot: the plate names it, waits for a slow server, and says what a refusal was', async ({page}) => {
    test.setTimeout(180_000);
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    await page.route('**/api/creategame*', async (route) => {
      await held;
      await route.fulfill({status: 500, contentType: 'text/plain', body: 'the server is out of tables'});
    });
    const none = Object.fromEntries(['corpera', 'promo', 'venus', 'colonies', 'prelude', 'prelude2', 'turmoil', 'turmoilRedux', 'ares', 'deltaProject'].map((id) => [id, false]));
    const plate = await launchPlate(page, {gameMode: 'marsbot', players: [{name: 'Zoya', color: 'blue'}], selectedExpansions: none, rules: {randomMilestonesAwards: false, randomBoardTiles: false}});
    await expect(plate.locator('.cm-launch__none'), 'no expansion is on').toBeVisible();
    await press(page, 'Enter', 400);
    await expect(plate.locator('.cm-launchc__creating'), 'the server is asked, and the plate says so').toBeVisible({timeout: 15_000});
    await settle(page);
    answer();
    await expect(plate.locator('.cm-launch__error'), 'the refusal is told').toBeVisible({timeout: 15_000});
    await expect(plate.locator('.cm-launchc__creating'), 'and the plate can be asked again').toHaveCount(0);
    expect(await pressUntilGone(page, 'Escape', '.cm-overlay--launch')).toBe(true);
  });

  test('the launch of a campaign: the plate says what freezes with it', async ({page}) => {
    test.setTimeout(180_000);
    const plate = await launchPlate(page, {sessionMode: 'campaign', gameMode: 'multiplayer', players: [{name: 'Zoya', color: 'blue'}, {name: 'Bruno', color: 'red'}]});
    await expect(plate.locator('.cm-launchc__note')).not.toHaveText('');
    await settle(page);
    expect(await pressUntilGone(page, 'Escape', '.cm-overlay--launch')).toBe(true);
  });

  test('the local network with games: the couch is named on its cards, and the one that does not answer says so', async ({page}) => {
    test.setTimeout(180_000);
    await localNetwork(page, 'Zoya', {living: 'games', study: 'none', bedroom: 'silent'});
    await menu(page, 'Zoya');
    await menuItem(page, 'games');
    await pressUntilVisible(page, 'Enter', '[data-lobby-screen="games"]', {settleMs: 500});
    await expect(page.locator('.cm-lcard__host').first()).toHaveText(LIVING, {timeout: 30_000});
    await expect(page.locator('[data-lan-host="unreachable"]')).toContainText(BEDROOM, {timeout: 60_000});
    await expect(page.locator('[data-lan-host="unreachable"]'), 'the reason is said in the player\'s words').toContainText('нет соединения');
    await expect(page.locator('[data-lan-host="empty"]')).toContainText(STUDY);
    await expect(page.locator('.cm-gametab--on .cm-gametab__count'), 'the slice counts the cards it shows').toHaveText('3');
    await expect(page.locator('.cm-lobby .con-scroll-area__rail'), 'two rows stand under the band of the couches: nothing to scroll').toHaveCount(0);
    await expect(page.locator('.cm-lcard--refused'), 'a table with nobody of this name is listed and refused').toHaveCount(1);
    await expect(page.locator('.cm-lcard--add')).toBeVisible();
    // The cursor walks every card to the tool at the end.
    await pressUntil(page, 'ArrowRight', async () => await page.locator('.cm-lcard--add.cm-lcard--cursor').count() > 0, {tries: 8, settleMs: 200});
    await expect(page.locator('.cm-lcard--add')).toHaveClass(/cm-lcard--cursor/);
  });

  test('the local network with nothing for this name: the answer stands beside the tool', async ({page}) => {
    test.setTimeout(180_000);
    await localNetwork(page, 'Zoya', {study: 'none'});
    await menu(page, 'Zoya');
    await menuItem(page, 'games');
    await pressUntilVisible(page, 'Enter', '[data-lobby-screen="games"]', {settleMs: 500});
    await expect(page.locator('[data-lan-host="empty"]')).toContainText(STUDY, {timeout: 30_000});
    await expect(page.locator('.cm-lcard--statement')).toBeVisible();
    await expect(page.locator('.cm-lcard--add')).toHaveClass(/cm-lcard--cursor/);
  });
});
