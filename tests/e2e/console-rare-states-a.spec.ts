import {test, expect, Page, APIRequestContext} from './consoleTest';
import {
  answerPrompt, bootFixtureSeats, cinematicBeat, composerLoaded, createGameWithCards, fetchPlayerModel, fillPicks, focusInfoZone,
  loadFixtureSeats, openCardActions, openConsole, openQuickWheel, pickCards, press, pressUntil, pressUntilGone, pressUntilVisible,
  seedGameOverApi, sendPlayerInput, settle, soloGameConfig, stepKind, stepSubject, submitSummary, waitPressable, waitQueueIdle, waitStepDealSettled,
  walkToSummary,
} from './consoleStart';
import {campaignBase, campaignModelAs, createCampaign, devCommit, launchMission, seedIdentity} from './campaignFixtures';
import {journeyToEndgame, waitWithFrames} from './consoleEndgameHarness';
import {readSettled} from './settledRead';
import {passAs} from './parliamentDrive';
import {armWitness} from './witness';

/**
 * THE RARE STATES, PART A — the menu, the campaign map, the start of a game, the Hydronetwork, the reveals.
 *
 * The map of the screens (2026-12-26) named the states a player can reach and no pass had drawn on the couch at rest. Each stand walks to such a
 * screen with the suite's own hands, says what must be seen there, and stands still: the screen census reads what does not move.
 *
 * A TABLE HERE IS A FIXTURE WITH ONE DECLARED DIFFERENCE (`arrange`), or an answer of the server's with one field changed (`route`). Each says which,
 * and asks the server for its premise before a key is pressed: a stand on the wrong table proves nothing.
 */
const COUCH = {width: 1920, height: 1080};
const TV = '&consoleProfile=tv';

type Wire = Record<string, any>;

/** Every state of the screen by its selector, with what it is. */
async function expectDrawn(page: Page, states: Readonly<Record<string, string>>, timeout = 30_000): Promise<void> {
  for (const [selector, what] of Object.entries(states)) {
    await expect(page.locator(selector).first(), what).toBeVisible({timeout});
  }
}

/** Rest, then the beat the census needs. (A start and a finale are long scenes: their quiet is waited for softly.) */
async function standOn(page: Page, what: string): Promise<void> {
  await settle(page, {timeoutMs: 12_000}).catch(() => undefined);
  await cinematicBeat(page, 1500, `${what} — the census reads a screen at rest`);
}

/** The answer of a server that refuses. */
const REFUSAL = {status: 500, contentType: 'text/plain', body: 'the server refuses'};

// ───────────────────────────────────────────── THE MAIN MENU ─────────────────────────────────────────────

/** What this device remembers before the menu opens (the browser's own storage — the product's keys). */
async function remember(page: Page, entries: Readonly<Record<string, string>>): Promise<void> {
  await page.addInitScript((kept) => {
    for (const [key, value] of Object.entries(kept)) {
      window.localStorage.setItem(key, value);
    }
  }, {...entries});
}

async function mainMenu(page: Page, name: string): Promise<void> {
  await seedIdentity(page, name);
  await page.goto(`${campaignBase()}/?x=1${TV}`);
  await page.waitForSelector('.cm-menu__items', {timeout: 60_000});
  await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => undefined);
}

async function menuItemAt(page: Page, id: string): Promise<void> {
  await pressUntil(page, 'ArrowDown', async () => await page.locator('.cm-item--cursor').getAttribute('data-menu-item') === id, {tries: 14, settleMs: 120});
  await expect(page.locator('.cm-item--cursor')).toHaveAttribute('data-menu-item', id);
}

/** A game of the lobby's list, as the server summarises it. */
function lobbyGame(id: string, title: string, more: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id, name: title, createdTimeMs: Date.now() - 3 * 3600 * 1000, phase: 'action', generation: 6, boardName: 'tharsis',
    expansions: ['corpera', 'promo', 'venus', 'colonies', 'prelude'],
    players: [{name: 'Zoya', color: 'blue', isYou: true}, {name: 'Bruno', color: 'red', isYou: false}],
    maxPlayers: 2, activePlayer: 'blue', finished: false, ambiguous: false, you: {id: `p-${id}`, color: 'blue'}, ...more,
  };
}

test.describe('rare states · the main menu', () => {
  test.use({viewport: COUCH});

  test('the friends: nobody yet, the keyboard with a second alphabet, and the first name', async ({page}) => {
    test.setTimeout(150_000);
    // (The Latin first, the Cyrillic second: with one alphabet the keyboard has no key to change it.)
    await remember(page, {tm_kb_layouts: 'en,ru'});
    await mainMenu(page, 'Zoya');
    await menuItemAt(page, 'profile');
    expect(await pressUntilVisible(page, 'Enter', '.cm-fields .cm-field', {tries: 3, settleMs: 500}), 'the profile opens').toBe(true);
    // The friends are the profile's last field, and it is a list with an end: the walk down stops there.
    const friends = page.locator('.cm-fields .cm-field').last();
    await pressUntil(page, 'ArrowDown', async () => /cm-field--cursor/.test(await friends.getAttribute('class') ?? ''), {tries: 6, settleMs: 200});
    await expect(friends, 'the cursor stands on the friends').toHaveClass(/cm-field--cursor/);
    expect(await pressUntilVisible(page, 'Enter', '.cm-friends__foot', {tries: 3, settleMs: 500}), 'A opens them').toBe(true);
    await expectDrawn(page, {
      '.cm-friends__empty': 'an empty list says so',
      '.cm-friends__foot': 'and the way to add the first one stands under it',
    });
    await standOn(page, 'the friends with nobody in the list');

    expect(await pressUntilVisible(page, 'Enter', '.cm-vk__key--lang', {tries: 3, settleMs: 500}), 'A opens the keyboard, with the key of the second alphabet').toBe(true);
    await expectDrawn(page, {'.cm-vk__key--lang': 'the key that changes the alphabet'});
    await standOn(page, 'the on-screen keyboard with two alphabets');
    const hints = await readSettled(page, () => page.evaluate(() => Array.from(document.querySelectorAll('.cm-vk-panel__hint'))
      .map((el) => Math.round(el.getBoundingClientRect().top))));
    expect(hints.length, 'with a second alphabet there are seven hints').toBe(7);
    expect(new Set(hints).size, `they stand on one line: ${hints.join(' · ')}`).toBe(1);
    // (The keyboard owns the input while it stands, the console's key bridge is silent: its keys are clicked — `console-profiles.spec.ts`.)
    const typed = page.locator('.cm-vk-field__count');
    // A name nobody can wear: the keyboard stays and says so, over the draft.
    await page.locator('.cm-vk__key--done').click();
    await expectDrawn(page, {'.cm-vk-field__issue': 'an empty name is refused where it is typed'});
    await standOn(page, 'the on-screen keyboard over a name that is refused');
    for (const [i, letter] of ['d', 'a', 'n'].entries()) {
      await page.locator(`.hg-button[data-skbtn="${letter}"]`).first().click();
      await expect(typed, `«${letter}» is in the draft`).toHaveText(new RegExp(`^\\s*${i + 1}\\s*/`));
    }
    await page.locator('.cm-vk__key--done').click();
    await expect(page.locator('.cm-friend .cm-friend__name'), 'the friend is in the list').toHaveText('dan');
    await expect(page.locator('.cm-friends__empty')).toHaveCount(0);
    await standOn(page, 'the friends with one name');

    // THE ONLY PROFILE cannot be deleted: the window says it, and there is no keyboard over the words.
    expect(await pressUntilGone(page, 'Escape', '.cm-friends__foot', {tries: 3, settleMs: 500}), 'B leads back to the profile').toBe(true);
    const profiles = page.locator('.cm-fields .cm-field').first();
    await pressUntil(page, 'ArrowUp', async () => /cm-field--cursor/.test(await profiles.getAttribute('class') ?? ''), {tries: 6, settleMs: 200});
    expect(await pressUntilVisible(page, 'Enter', '.cm-profile', {tries: 3, settleMs: 500}), 'A opens the saved profiles').toBe(true);
    await expect(page.locator('.cm-profile:not(.cm-profile--add)'), 'the premise: one profile').toHaveCount(1);
    expect(await pressUntilVisible(page, 'KeyX', '.cm-field__issue', {tries: 3, settleMs: 500}), 'X on it is refused, with the reason').toBe(true);
    await standOn(page, 'the only profile, which cannot be deleted');
  });

  test('the creator: a head start on a seat\'s card, a friend already seated, the decks not counted, the bot\'s mark on the maps', async ({page}) => {
    test.setTimeout(240_000);
    await remember(page, {
      tm_friends: JSON.stringify(['Zoya', 'Clara']),
      tm_last_game_settings: JSON.stringify({
        sessionMode: 'single', gameMode: 'multiplayer', seatMarsBot: true,
        players: [{name: 'Zoya', color: 'blue', trBoost: 3}, {name: 'Bruno', color: 'red', trBoost: 0}],
        rules: {trBoostEnabled: true},
      }),
    });
    // THE SERVER COUNTS THE DECKS ONCE, THEN REFUSES: the numbers of the first answer stay, and the plate says they are old.
    let counts: 'answers' | 'refuses' = 'answers';
    await page.route('**/api/deck-composition*', async (route) => {
      if (counts === 'refuses') {
        await route.fulfill(REFUSAL);
        return;
      }
      await route.fallback();
    });
    await mainMenu(page, 'Zoya');
    await menuItemAt(page, 'create');
    await pressUntilVisible(page, 'Enter', '.cm-mode__tile', {settleMs: 400});
    await pressUntilVisible(page, 'Enter', '.cm-crew', {settleMs: 600});
    await expectDrawn(page, {'.cm-row__tag--tr': 'the head start is written on the seat\'s card'});
    await standOn(page, 'the crew with a head start');

    // The other seat's editor: its name offers the friends, and the one who sits at this table is refused.
    const bruno = page.locator('.cm-crew .cm-row').filter({hasText: 'Bruno'});
    await pressUntil(page, 'ArrowRight', async () => /cm-row--cursor/.test(await bruno.getAttribute('class') ?? ''), {tries: 5, settleMs: 200});
    await expect(bruno, 'the cursor stands on the second seat').toHaveClass(/cm-row--cursor/);
    expect(await pressUntilVisible(page, 'Enter', '.cm-editor__head', {tries: 3, settleMs: 500}), 'A opens the seat').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.cm-overlay--nested', {tries: 3, settleMs: 500}), 'A on the name offers the friends').toBe(true);
    await expectDrawn(page, {
      '.cm-overlay--nested .cm-field--disabled': 'a friend who sits at the table is refused',
      '.cm-overlay--nested .cm-friend__name': 'and every friend is named',
    });
    await expect(page.locator('.cm-overlay--nested .cm-field--disabled')).toContainText('Zoya');
    await standOn(page, 'the friends offered to a seat');
    expect(await pressUntilGone(page, 'Escape', '.cm-overlay--nested', {tries: 3, settleMs: 400}), 'B leaves the friends').toBe(true);
    expect(await pressUntilGone(page, 'Escape', '.cm-editor__head', {tries: 3, settleMs: 400}), 'B leaves the seat').toBe(true);

    expect(await pressUntilVisible(page, 'KeyE', '[data-screen-pane="create:expansions"]', {tries: 5, settleMs: 700}), 'RB to the expansions').toBe(true);
    await expect(page.locator('.cm-meter[data-deck-meter-status="ok"]').first(), 'the premise: the decks were counted once').toBeVisible({timeout: 30_000});
    counts = 'refuses';
    expect(await pressUntil(page, 'Enter', async () => await page.locator('.cm-meter__status').count() > 0, {tries: 3, settleMs: 1_500}), 'an expansion is switched, and the count is refused').toBe(true);
    await expectDrawn(page, {'.cm-meter__status': 'the plate says its numbers could not be refreshed'});
    await standOn(page, 'the decks not counted again');

    expect(await pressUntilVisible(page, 'KeyE', '[data-map-showcase]', {tries: 4, settleMs: 700}), 'RB to the maps').toBe(true);
    await expectDrawn(page, {'.cm-map__chip--bot': 'each map says whether the seated MarsBot plays it'});
    await standOn(page, 'the maps with the MarsBot at the table');
  });

  test('my games: a game that has just come wears «new», and the finished ones say what a finished game opens', async ({page}) => {
    test.setTimeout(180_000);
    const active = [lobbyGame('g1a2b3c4d5e6', 'Saturday table')];
    const finished = [lobbyGame('g9a2b3c4d5e6', 'Last week', {phase: 'end', finished: true, generation: 11, activePlayer: undefined})];
    await page.route('**/api/games/joinable*', (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify(new URL(route.request().url()).searchParams.get('status') === 'finished' ? finished : active),
    }));
    await mainMenu(page, 'Zoya');
    await menuItemAt(page, 'games');
    await pressUntilVisible(page, 'Enter', '[data-lobby-screen="games"]', {settleMs: 500});
    await expect(page.locator('.cm-lcard').filter({hasText: 'Saturday table'}), 'the list of the first answer stands').toBeVisible({timeout: 30_000});
    await settle(page);
    // The next answer brings one more — «new» is what the list did not know a moment ago; it stands nine seconds.
    active.push(lobbyGame('g2a2b3c4d5e6', 'A new table'));
    expect(await pressUntilVisible(page, 'Period', '.cm-lcard__new', {tries: 4, settleMs: 1_500}), 'RT asks again, and the new one is marked').toBe(true);
    await expectDrawn(page, {'.cm-lcard__new.cm-game__new': 'the mark of a game that has just come'});
    await cinematicBeat(page, 1500, 'the mark of a new game stands for nine seconds — the census reads a screen at rest');

    expect(await pressUntilVisible(page, 'KeyC', '.cm-lobby__band--note', {tries: 3, settleMs: 1_500}), 'L3 turns the list to the finished games').toBe(true);
    await expectDrawn(page, {'.cm-lobby__band--note': 'what opening a finished game does'});
    await standOn(page, 'the finished games');
  });

  test('my games are being asked for: the screen says so until the server answers', async ({page}) => {
    test.setTimeout(150_000);
    let answer: () => void = () => undefined;
    const answered = new Promise<void>((done) => answer = done);
    await page.route('**/api/games/joinable*', async (route) => {
      await answered;
      await route.fulfill({status: 200, contentType: 'application/json', body: '[]'}).catch(() => undefined);
    });
    await mainMenu(page, 'Zoya');
    await menuItemAt(page, 'games');
    expect(await pressUntilVisible(page, 'Enter', '.cm-lobby__spinner', {tries: 3, settleMs: 700}), 'the screen opens on its question').toBe(true);
    await standOn(page, 'my games while the server is asked');
    answer();
    await expect(page.locator('.cm-lobby__spinner'), 'an answer ends it').toHaveCount(0, {timeout: 20_000});
  });

  test('my campaigns: a campaign this build cannot play says why on its card', async ({page, request}) => {
    test.setTimeout(150_000);
    const {id} = await createCampaign(request);
    // ONE FIELD OF THE ANSWER IS CHANGED: the campaign of another build — its next mission's board is not in this one.
    await page.route(/\/api\/campaigns\?/, async (route) => {
      const response = await route.fetch();
      const campaigns = await response.json() as Array<Wire>;
      await route.fulfill({response, json: campaigns.map((c) => c.id === id ?
        {...c, state: 'blocked', blockedReason: 'The mission board is unavailable in this build'} : c)});
    });
    await mainMenu(page, 'Alice');
    await menuItemAt(page, 'campaigns');
    await pressUntilVisible(page, 'Enter', '.cm-lcard.cm-camp', {settleMs: 900});
    await expectDrawn(page, {'.cm-camp .cm-lcard__note': 'the reason stands on the card'});
    await standOn(page, 'a campaign that cannot go on');
  });

  test('the options of the desktop: another server is chosen, and it waits for the restart', async ({page}) => {
    test.setTimeout(150_000);
    // The bridge a desktop shell in host mode gives the page (`console-menu-rooms.spec.ts` · `localNetwork`): the tab of the network is its own.
    await page.addInitScript(() => {
      const spoken: Record<string, unknown> = {
        desktopMode: false,
        getAppMode: () => Promise.resolve({requested: 'host', effective: 'host', embeddedStatus: 'ready', embeddedPort: 17325}),
        getLanState: () => Promise.resolve({visible: true, active: true, name: '', hosts: []}),
      };
      (window as unknown as {desktopBridge: unknown}).desktopBridge = new Proxy(spoken, {
        get: (of, member) => member in of ? of[String(member)] : typeof member === 'string' && member !== 'then' && member !== 'platform' ? () => Promise.resolve(undefined) : undefined,
      });
    });
    await mainMenu(page, 'Zoya');
    await menuItemAt(page, 'options');
    await pressUntilVisible(page, 'Enter', '.con-set__tab--current', {settleMs: 600});
    const network = page.locator('.con-set__tab--current .con-set__tab-glyph').filter({hasText: '⇅'});
    expect(await pressUntil(page, 'KeyE', async () => await network.count() > 0, {tries: 8, settleMs: 500}), 'RB to the network').toBe(true);
    await settle(page);
    expect(await pressUntilVisible(page, 'Enter', '.con-set__row-pending', {tries: 1, settleMs: 1_500}), 'A chooses the other server').toBe(true);
    await expectDrawn(page, {
      '.con-set__row-pending': 'the row is marked: chosen, not yet in force',
      '.con-set__detail-note--pending': 'and the note says when it will be',
    });
    await standOn(page, 'a server that waits for the restart');
  });

  test('the rollback of a game: the server refuses, is asked again, and it is done', async ({page}) => {
    test.setTimeout(150_000);
    const game = 'g1a2b3c4d5e6';
    const saves = [1, 2, 3, 4, 5, 6].map((saveId) => ({saveId, generation: Math.ceil(saveId / 2), phase: 'action'}));
    let kept = saves;
    let mood: 'refuses' | 'answers' = 'refuses';
    await page.route(/\/api\/admin\/rollback\/games/, (route) => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify([
      {id: game, name: 'Saturday table', phase: 'action', generation: 3, createdTimeMs: Date.now() - 3600 * 1000,
        players: [{name: 'Zoya', color: 'blue'}, {name: 'Bruno', color: 'red'}]},
    ])}));
    await page.route(/\/api\/admin\/rollback\/history/, (route) => {
      const last = kept[kept.length - 1];
      return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(
        {id: game, name: 'Saturday table', currentSaveId: last.saveId, currentGeneration: last.generation, saves: kept})});
    });
    await page.route(/\/api\/admin\/rollback\?/, async (route) => {
      if (mood === 'refuses') {
        await route.fulfill(REFUSAL);
        return;
      }
      const to = Number(new URL(route.request().url()).searchParams.get('saveId'));
      const deletedSaves = kept.filter((save) => save.saveId > to).length;
      kept = kept.filter((save) => save.saveId <= to);
      const last = kept[kept.length - 1];
      await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({id: game, ...last, currentSaveId: last.saveId, deletedSaves})});
    });
    await mainMenu(page, 'Zoya');
    await menuItemAt(page, 'admin');
    await pressUntilVisible(page, 'Enter', '.cm-game', {settleMs: 600});
    expect(await pressUntilVisible(page, 'Enter', '.cm-admin__detailhead', {tries: 3, settleMs: 700}), 'A opens the game').toBe(true);
    // An EARLIER generation (the tool opens on the last save, where there is nothing to take back).
    await expect(page.locator('.cm-admin__gen--active')).toHaveText('3');
    await pressUntil(page, 'ArrowLeft', async () => await page.locator('.cm-admin__gen--active').innerText() === '2', {tries: 3, settleMs: 300});
    await expect(page.locator('.cm-admin__gen--active')).toHaveText('2');
    expect(await pressUntilVisible(page, 'Enter', '.cm-admin__confirm', {tries: 3, settleMs: 400}), 'A asks to be sure').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.cm-admin__result--error', {tries: 2, settleMs: 1_200}), 'the server refuses').toBe(true);
    await expectDrawn(page, {'.cm-admin__result--error': 'the refusal is told, the question still stands'});
    await expect(page.locator('.cm-admin__confirm')).toBeVisible();
    await standOn(page, 'the refused rollback');
    mood = 'answers';
    const done = page.locator('.cm-admin__result:not(.cm-admin__result--error)');
    expect(await pressUntil(page, 'Enter', async () => await done.count() > 0, {tries: 2, settleMs: 1_500}), 'asked again, the server does it').toBe(true);
    await expect(done, 'the rollback is done').toBeVisible();
    await standOn(page, 'the rollback done');
  });
});

// ───────────────────────────────────────────── THE CAMPAIGN MAP ─────────────────────────────────────────────

/** The map on the couch (`openMapAs` has no profile of its own): the route stands, then the boot's veil is off it. */
async function mapOnTheCouch(page: Page, id: string, name: string): Promise<void> {
  await seedIdentity(page, name);
  await page.goto(`${campaignBase()}/campaign?id=${id}${TV}`);
  await page.waitForSelector('.cmap__card', {timeout: 30_000});
  await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => undefined);
}

/** The campaign's own answer, with what `change` does to it: the one declared difference of a stand. */
async function campaignAnswers(page: Page, change: (campaign: Wire) => void): Promise<void> {
  await page.route(/\/api\/campaign\?/, async (route) => {
    if (route.request().method() !== 'GET') {
      await route.fallback();
      return;
    }
    const response = await route.fetch();
    const campaign = await response.json() as Wire;
    change(campaign);
    await route.fulfill({response, json: campaign});
  });
}

/**
 * THE SERVER REFUSES ONE PRESS, AND THE REFUSAL STANDS. The map asks for the campaign on its own (the poll, the push channel) and each answer
 * takes the last error away — so from the refusal on the campaign is not answered: a server that refused has fallen silent.
 */
async function refuseFromNowOn(page: Page, door: RegExp): Promise<void> {
  let silent = false;
  await page.route(door, async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback();
      return;
    }
    silent = true;
    await route.fulfill(REFUSAL);
  });
  await page.route(/\/api\/campaign\?/, async (route) => {
    if (route.request().method() === 'GET' && silent) {
      return; // (never answered: the request ends with the page)
    }
    await route.fallback();
  });
}

test.describe('rare states · the campaign map', () => {
  test.use({viewport: COUCH});

  test('the bidding on the map: the viewer\'s turn after a drawn lot, a bid refused, and the seat that still chooses its legacy', async ({page, request}) => {
    test.setTimeout(240_000);
    const {id} = await createCampaign(request, {}, {rewardMode: 'tenders'});
    // (Launched before it is committed: a bid is carried by the seat's id in the source mission.)
    await launchMission(request, id);
    await devCommit(request, id, [0, 1], {biddingPending: true, carryoverPending: true});
    const served = await campaignModelAs(request, id, 'Alice');
    expect(served.bidding?.yourTurn, 'the premise: the bidding stands open on Alice').toBe(true);
    // ONE FIELD IS CHANGED: the two seats tied, and the order was drawn (the dev door commits no tie).
    await campaignAnswers(page, (campaign) => {
      if (campaign.bidding !== undefined) {
        campaign.bidding.lots = [{seats: [0, 1], order: [0, 1]}];
      }
    });
    await refuseFromNowOn(page, /\/api\/campaign\/bid/);
    await mapOnTheCouch(page, id, 'Alice');
    await expectDrawn(page, {'.cmap__bidding-overlay': 'the bidding rises by itself over the map'});
    await expect(page.locator('.con-bidding--revealing'), 'the lots are on the table').toHaveCount(0, {timeout: 60_000});
    await expectDrawn(page, {
      '.con-bidding__seat-tag--lot': 'the seats whose order was drawn say so',
      '.con-bidding__status--yours': 'the turn is the viewer\'s',
    });
    await standOn(page, 'the bidding on the viewer\'s turn');

    expect(await pressUntilVisible(page, 'Enter', '.con-bidding__error', {tries: 3, settleMs: 1_500}), 'the bid is refused').toBe(true);
    await expectDrawn(page, {'.con-bidding__error': 'the refusal is told on the bidding'});
    await cinematicBeat(page, 1500, 'the refused bid — the census reads a screen at rest');

    expect(await pressUntilGone(page, 'Escape', '.cmap__bidding-overlay', {tries: 3, settleMs: 900}), 'B leaves the bidding for the map').toBe(true);
    await expectDrawn(page, {'.cmap__seat-carry--pending': 'a seat that has not chosen its legacy yet'});
    await cinematicBeat(page, 1500, 'the seats of the map — the census reads a screen at rest');
  });

  test('a mission played for a shared place: its results name the tie and the tender; the next one cannot be played in this build', async ({page, request}) => {
    test.setTimeout(180_000);
    const {id} = await createCampaign(request, {}, {rewardMode: 'tenders'});
    await launchMission(request, id);
    await devCommit(request, id, [0, 1]);
    // TWO FIELDS ARE CHANGED: the first place is shared (the dev door ranks every seat apart), and the next mission's board is not in this build.
    await campaignAnswers(page, (campaign) => {
      const result = campaign.missions[0]?.result;
      if (result !== undefined) {
        result.standings = (result.standings as Array<Wire>).map((s) => ({...s, place: 1, score: 60, tiedWith: [s.seat === 0 ? 1 : 0]}));
      }
      campaign.missions[1].blockedReason = 'The mission board is unavailable in this build';
    });
    await mapOnTheCouch(page, id, 'Alice');
    await expectDrawn(page, {'.cmap__blocked': 'the mission that cannot be launched says why on its card'});
    await standOn(page, 'the map with a mission of another build');

    const first = page.locator('.cmap__card').first();
    await pressUntil(page, 'ArrowLeft', async () => /cmap__card--cursor/.test(await first.getAttribute('class') ?? ''), {tries: 4, settleMs: 300});
    await expect(first, 'the cursor stands on the played mission').toHaveClass(/cmap__card--cursor/);
    expect(await pressUntilVisible(page, 'KeyX', '.cmap__dossier--results', {tries: 3, settleMs: 700}), 'X opens its results').toBe(true);
    await expectDrawn(page, {
      '.cmres__tied': 'a shared place is named beside the seat',
      '.cmres__tender': 'the tender the seat took stands where a title would',
    });
    await standOn(page, 'the results of a mission with a shared place');
  });

  test('the launch of a mission is refused: the map says so and stays', async ({page, request}) => {
    test.setTimeout(150_000);
    const {id} = await createCampaign(request);
    await refuseFromNowOn(page, /\/api\/campaign\/launch/);
    await mapOnTheCouch(page, id, 'Alice');
    await settle(page);
    expect(await pressUntilVisible(page, 'Enter', '.cmap__inline-error', {tries: 3, settleMs: 1_500}), 'A launches, the server refuses').toBe(true);
    await expectDrawn(page, {'.cmap__inline-error': 'the refusal is told under the seats'});
    await cinematicBeat(page, 1500, 'the refused launch — the census reads a screen at rest');
  });

  test('the legacy is confirmed and refused: the album keeps the choice and says it did not arrive', async ({page, request}) => {
    test.setTimeout(180_000);
    const {id} = await createCampaign(request);
    await launchMission(request, id);
    await devCommit(request, id, [0, 1], {carryoverPending: true, carryover: {0: ['Ants', 'Birds']}});
    await refuseFromNowOn(page, /\/api\/campaign\/carryover/);
    await mapOnTheCouch(page, id, 'Alice');
    // (The step rises by itself; its cards are dealt out of the seat's row — a card still in the air takes no press.)
    await page.waitForSelector('.con-carry .con-album', {timeout: 30_000});
    await expect(page.locator('.con-carry .con-album__slot--held')).toHaveCount(0, {timeout: 30_000});
    await settle(page);
    expect(await pressUntilVisible(page, 'Enter', '.con-carry .con-album__slot--picked', {tries: 1, settleMs: 1_500}), 'A keeps the card under the cursor').toBe(true);
    expect(await pressUntilVisible(page, 'Period', '.con-carry__status-err', {tries: 3, settleMs: 1_500}), 'RT confirms, the server refuses').toBe(true);
    await expectDrawn(page, {'.con-carry__status-err': 'the refusal is told in the album\'s foot'});
    await expect(page.locator('.con-carry .con-album__slot--picked'), 'the choice is kept').toHaveCount(1);
    await cinematicBeat(page, 1500, 'the refused legacy — the census reads a screen at rest');
  });

  test('the campaign is over: from the final board its overview crowns the champion', async ({page, request}) => {
    test.setTimeout(600_000);
    // The finale, fast-forwarded to and played to its end (`console-campaign-endgame.spec.ts`) — the champion exists only in a finished campaign.
    const {id} = await createCampaign(request, {testMode: true});
    await devCommit(request, id, [0, 1], {lineages: {0: ['Ecoline'], 1: ['Helion']}});
    await devCommit(request, id, [0, 1]);
    await devCommit(request, id, [0, 1]);
    const {yourPlayerId: alice} = await launchMission(request, id);
    const bruno = (await campaignModelAs(request, id, 'Bruno')).missions[3]?.yourPlayerId;
    expect(alice, 'the creator\'s seat').toBeTruthy();
    expect(bruno, 'the second seat').toBeTruthy();
    await journeyToEndgame(page, request, [alice!, bruno!], TV);
    await waitWithFrames(page, async () => await page.locator('.con-eg__actions').count() > 0, 240_000, 'the results, settled after the champion');
    await settle(page).catch(() => undefined);
    // B folds the results away to the final board, where the instruments of the game answer again.
    const results = page.locator('.con-endgame');
    expect(await pressUntil(page, 'Escape', async () => !await results.isVisible(), {tries: 3, settleMs: 1_500}), 'B shows the final board').toBe(true);
    expect(await pressUntilVisible(page, 'KeyY', '.con-info', {tries: 3, settleMs: 1_500}), 'Y opens the Information').toBe(true);
    expect(await focusInfoZone(page, 'campaign'), 'the zone of the campaign is on the ring').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.con-cmpov', {tries: 3, settleMs: 1_200}), 'A opens its overview').toBe(true);
    await expectDrawn(page, {
      '.con-cmpov__seat--champion': 'the champion\'s row',
      '.con-cmpov__seat-crown': 'and the crown on it',
    });
    await standOn(page, 'the overview of a finished campaign');
  });
});

// ───────────────────────────────────────────── THE START OF A GAME ─────────────────────────────────────────────

/** The wizard's step under the crumb. */
async function wizardStep(page: Page): Promise<string> {
  return stepKind(await stepSubject(page));
}

/** `Period` / `Comma` until the wizard stands on `step`, its cards dealt. */
async function wizardTo(page: Page, key: 'Period' | 'Comma', step: string): Promise<void> {
  expect(await pressUntil(page, key, async () => await wizardStep(page) === step, {tries: 5, settleMs: 1_400}), `the wizard stands on the ${step} step`).toBe(true);
  await waitStepDealSettled(page);
}

/** The tenders' finale: two missions behind, the third launched — `console-campaign-tenders.spec.ts`'s own table (never the test mode: it empties the small deck). */
async function tendersFinale(request: APIRequestContext, held: {tenders?: Array<string>, carriedPreludes?: Array<string>}): Promise<{alice: string, bruno: string}> {
  const {id} = await createCampaign(request, {testMode: false, expansions: {
    corpera: true, promo: false, venus: false, colonies: false, prelude: true, prelude2: false, turmoil: false, community: false,
    ares: false, moon: false, pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false,
  }}, {rewardMode: 'tenders', missionCount: 3});
  await launchMission(request, id);
  // (Both commits name their grants: without them the dev door opens a real bidding and seat 0 wins a lot more.)
  await devCommit(request, id, [0, 1], {lineages: {0: ['Ecoline'], 1: ['Helion']}, tenders: {0: held.tenders ?? [], 1: ['gamblePreludes']}});
  await launchMission(request, id);
  const last: Parameters<typeof devCommit>[3] & {carryoverPreludes?: Record<number, Array<string>>} = {
    lineages: {0: ['Ecoline', 'Mining Guild'], 1: ['Helion', 'Saturn Systems']}, tenders: {1: ['openCall']},
    ...(held.carriedPreludes === undefined ? {} : {finalPreludes: {0: held.carriedPreludes}, carryoverPreludes: {0: held.carriedPreludes}}),
  };
  await devCommit(request, id, [0, 1], last);
  const {yourPlayerId: alice} = await launchMission(request, id);
  const bruno = (await campaignModelAs(request, id, 'Bruno')).missions[2]?.yourPlayerId;
  expect(alice, 'the creator\'s seat in the finale').toBeTruthy();
  expect(bruno, 'the second seat in the finale').toBeTruthy();
  return {alice: alice!, bruno: bruno!};
}

test.describe('rare states · the start of a game', () => {
  test.use({viewport: COUCH});

  test('ten projects marked under a rich corporation, then a poor one: the ledger and the chip say the money is short', async ({page, request}) => {
    test.setTimeout(240_000);
    // CrediCor brings 57 M€, PhoboLog 23: ten cards at 3 M€ are paid under the first and are not under the second.
    const player = await createGameWithCards(request, [], {config: soloGameConfig({
      testMode: false, startingCorporations: 2, customCorporationsList: ['CrediCor', 'PhoboLog'],
    })});
    await openConsole(page, player, TV);
    await waitPressable(page);
    expect(await wizardStep(page), 'the wizard opens on the corporation').toBe('corporation');
    expect(await pickCards(page, ['CrediCor']), 'the rich corporation is chosen').toContain('CrediCor');
    await wizardTo(page, 'Period', 'project');
    expect((await fillPicks(page, 10, 40)).length, 'ten projects are marked').toBe(10);
    await wizardTo(page, 'Comma', 'corporation');
    expect(await pickCards(page, ['PhoboLog']), 'the poor corporation instead').toContain('PhoboLog');
    await expectDrawn(page, {'.con-start__status-quick--broke': 'the chip of the corporation step: the buy is not covered'});
    await standOn(page, 'a corporation that cannot pay for the projects');
    await wizardTo(page, 'Period', 'project');
    await expectDrawn(page, {'.con-start__ledger--broke': 'the ledger of the purchase is below zero'});
    await standOn(page, 'a purchase the corporation cannot pay for');
  });

  test('three at the table: the summary ticks the one who has finished while another still chooses', async ({page, request}) => {
    test.setTimeout(240_000);
    const created = await request.post('/api/creategame', {data: soloGameConfig({players: [
      {name: 'Victor', color: 'red', beginner: false, handicap: 0, first: true},
      {name: 'Anna', color: 'green', beginner: false, handicap: 0, first: false},
      {name: 'Clara', color: 'blue', beginner: false, handicap: 0, first: false},
    ]})});
    expect(created.ok(), `create-game failed: ${created.status()}`).toBeTruthy();
    const {players} = await created.json() as {players: Array<{id: string, name: string}>};
    const seat = (name: string) => players.find((p) => p.name === name)!.id;
    // Anna answers her setup over the API and nothing more (the table waits for the last seat, not for her); Clara never does.
    const anna = await fetchPlayerModel(request, seat('Anna'));
    expect(anna.waitingFor?.type, 'Anna is asked her setup').toBe('initialCards');
    await sendPlayerInput(request, seat('Anna'), answerPrompt(anna.waitingFor!, {}));
    await openConsole(page, seat('Victor'), TV);
    await walkToSummary(page);
    await expect(page.locator('.con-start__mate--active').filter({hasText: 'Clara'}), 'Clara still chooses').toBeVisible({timeout: 30_000});
    await expectDrawn(page, {'.con-start__mate-tick': 'the one who has finished is ticked'});
    await expect(page.locator('.con-start__mate').filter({has: page.locator('.con-start__mate-tick')})).toContainText('Anna');
    await standOn(page, 'the summary with one mate ready');
  });

  test('the first action has no delegate to add: the briefing says what will be lost', async ({page, request}) => {
    test.setTimeout(180_000);
    // THE DECLARED DIFFERENCE from `deimos`: the first action of The Deimos Group is not taken yet, and the seat's other six delegates already
    // stand on the first resolution (one waits in the lobby) — the reserve is empty.
    const {playerId} = await bootFixtureSeats(page, request, 'deimos', {query: TV, landing: 'prompt', arrange: (serialized) => {
      const blue = (serialized.players as Array<Wire>)[0];
      blue.pendingInitialActions = ['The Deimos Group'];
      const parliament = serialized.parliament as Wire;
      parliament.slots[0].votes = [1, 2, 3, 4, 5, 6].map((seq) => ({owner: blue.id, seq}));
      parliament.voteSeq = 6;
    }});
    const wire = await fetchPlayerModel(request, playerId) as Wire;
    expect(wire.waitingFor?.startGamePrompt?.kind, 'the premise: the first action is asked').toBe('corporationInitialAction');
    expect((wire.game.parliament.players as Array<Wire>).find((p) => p.color === wire.thisPlayer.color)?.reserve, 'the premise: no delegate is left').toBe(0);
    await expectDrawn(page, {'.con-start__firstact': 'the briefing of the first action'}, 60_000);
    await expectDrawn(page, {
      '.con-start__firstact-warn': 'the effect that will be skipped',
      '.con-start__firstact-warn-glyph': 'its sign',
      '.con-start__firstact-warn-body': 'its body',
      '.con-start__firstact-warn-title': 'what it is',
      '.con-start__firstact-warn-text': 'and why it is lost',
    });
    await standOn(page, 'a first action that will add nothing');
  });

  test('the first action inside «Фора»: the cursor on a gain takes the letter off the button', async ({page, request}) => {
    test.setTimeout(180_000);
    // `console-bonus-nested-first-action.spec.ts`'s table: the first action of Inventrix is the first of the two actions Head Start gives.
    const player = await createGameWithCards(request, [], {config: soloGameConfig({
      expansions: {corpera: true, promo: true, prelude: true}, customPreludes: ['Head Start', 'Allied Bank'], customCorporationsList: ['Inventrix'],
    })});
    await seedGameOverApi(request, player, {corporation: 'Inventrix', preludes: ['Head Start', 'Allied Bank'], first: 'Head Start', buy: 3, until: 'startRelease'});
    await openConsole(page, player, TV);
    await expect(page.locator('.con-start__bonusact'), 'the window opens on its overview').toBeVisible({timeout: 40_000});
    expect(await pressUntilVisible(page, 'Enter', '.con-start__firstact', {tries: 3, settleMs: 1_500}), 'A goes down to the first action').toBe(true);
    await settle(page).catch(() => undefined);
    expect(await pressUntilVisible(page, 'ArrowUp', '.con-start__firstact-cta-glyph--idle', {tries: 3, settleMs: 400}), 'the cursor steps onto a gain').toBe(true);
    await expectDrawn(page, {
      '.con-start__gainrow--focused': 'the gain under the cursor',
      '.con-start__firstact-cta': 'the button keeps its plate',
    });
    await expect(page.locator('.con-start__firstact-cta-glyph--idle'), 'and gives up its letter: one A is lit at a time').toHaveCount(1);
    await standOn(page, 'a gain chosen before the first action');
  });

  test('the tenders\' finale: the sheet of the request crosses out a tag with no card left', async ({page, request}) => {
    test.setTimeout(300_000);
    const {alice} = await tendersFinale(request, {tenders: ['targetedRequest']});
    // ONE NUMBER OF THE ANSWER IS CHANGED: the deck has no building card left (a deck run out of a tag is not dealt on purpose).
    await page.route(/\/api\/player\?/, async (route) => {
      const response = await route.fetch();
      const view = await response.json() as Wire;
      for (const tender of (view.waitingFor?.tenders ?? []) as Array<Wire>) {
        if (tender.tagCounts !== undefined) {
          tender.tagCounts.building = 0;
        }
      }
      await route.fulfill({response, json: view});
    });
    await openConsole(page, alice, TV);
    await waitPressable(page);
    // The corporation, two preludes, then the projects — the page the request changes.
    for (let i = 0; i < 6 && await wizardStep(page) !== 'project'; i++) {
      await waitStepDealSettled(page);
      const at = await wizardStep(page);
      if (at === 'prelude') {
        await fillPicks(page, 2);
      } else {
        await press(page, 'Enter', 700);
      }
      await pressUntil(page, 'Period', async () => await wizardStep(page) !== at, {tries: 4, settleMs: 1_400});
    }
    await waitStepDealSettled(page);
    await expect(page.locator('[data-tender-dock]'), 'the premise: the page of the projects has a tender to execute').toHaveAttribute('data-tender-dock-ready', '1', {timeout: 15_000});
    // L3 is the door's TOGGLE: one press, then the state (`console-campaign-tenders.spec.ts` · `openDoor`).
    await press(page, 'KeyC', 600);
    await expect(page.locator('[data-tender-portfolio]'), 'L3 opens the tenders').toHaveClass(/con-tport--live/, {timeout: 15_000});
    expect(await pressUntilVisible(page, 'Enter', '[data-tender-sheet]', {tries: 3, settleMs: 1_200}), 'A opens the sheet of the request').toBe(true);
    await expect(page.locator('[data-tender-sheet]')).toHaveAttribute('data-tender-sheet-open', 'yes', {timeout: 15_000});
    await expectDrawn(page, {'.con-tsheet__tag-off': 'the tag nobody can ask for is crossed out'});
    await standOn(page, 'the tags of a targeted request');
  });

  test('the tenders\' finale: a prelude carried from the last mission stands in the queue under its own band', async ({page, request}) => {
    test.setTimeout(360_000);
    const {alice, bruno} = await tendersFinale(request, {carriedPreludes: ['Allied Bank']});
    const model = await fetchPlayerModel(request, bruno);
    await sendPlayerInput(request, bruno, answerPrompt(model.waitingFor!, {}));
    const view = await fetchPlayerModel(request, alice) as Wire;
    expect((view.campaignCarriedPreludes as Array<Wire> | undefined)?.map((c) => c.name), 'the premise: the prelude was carried').toEqual(['Allied Bank']);
    await openConsole(page, alice, TV);
    await walkToSummary(page, {onStep: async (p, kind) => {
      if (kind === 'prelude') {
        await fillPicks(p, 2);
      } else if (kind !== 'project') {
        await press(p, 'Enter', 700); // (the corporation — in a campaign the step may be named for the merger)
      }
    }});
    await submitSummary(page);
    await expectDrawn(page, {'.con-cards__pickband--legacy': 'the band of the carried prelude'}, 90_000);
    await standOn(page, 'the queue with a carried prelude');
  });

  test('a lineage of four: the oldest corporation owes its first action, and keeps its strip on the shelf under the others', async ({page, request}) => {
    test.setTimeout(480_000);
    // Tharsis Republic is the only one of the five whose first action is still to come (a city); the shelf shows two strips under its top card.
    const OLDEST = 'Tharsis Republic';
    const {id} = await createCampaign(request, {expansions: {
      corpera: true, promo: false, venus: false, colonies: false, prelude: false, prelude2: false, turmoil: false, community: false,
      ares: false, moon: false, pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false,
    }, customCorporationsList: ['Teractor', 'Saturn Systems', 'CrediCor', 'Interplanetary Cinematics']}, {missionCount: 5});
    await launchMission(request, id);
    await devCommit(request, id, [0, 1], {lineages: {0: [OLDEST, 'Ecoline', 'ThorGate', 'PhoboLog'], 1: ['Helion']}});
    const {yourPlayerId: alice} = await launchMission(request, id);
    const bruno = (await campaignModelAs(request, id, 'Bruno')).missions[1]?.yourPlayerId;
    expect(alice, 'the creator\'s seat in the second mission').toBeTruthy();
    expect(bruno, 'the second seat in the second mission').toBeTruthy();
    /** The other seat never holds the table: its setup is answered, its turn is a pass. */
    const brunoMoves = async (): Promise<void> => {
      const model = await fetchPlayerModel(request, bruno!) as Wire;
      if (model.waitingFor === undefined) {
        return;
      }
      if (model.game.phase === 'action' && model.waitingFor.type === 'or') {
        await passAs(request, bruno!);
      } else {
        await sendPlayerInput(request, bruno!, answerPrompt(model.waitingFor, {}));
      }
    };
    await brunoMoves();
    await openConsole(page, alice!, TV);
    await walkToSummary(page);
    await submitSummary(page);
    await page.waitForSelector('.con-start__queue [data-queue-slot]', {timeout: 60_000});
    const wire = async (): Promise<Wire> => await fetchPlayerModel(request, alice!) as Wire;
    const played = async (): Promise<Array<string>> => ((await wire()).thisPlayer.tableau as Array<Wire>).map((card) => String(card.name));
    const family = page.locator('.con-start__played [data-splayed-fam="corporation"]');
    // ONE PRESS, ONE CORPORATION: the lineage from its oldest, then the mission's own — counted on the table (the game's age moves with the rival too).
    for (let laid = 0; laid < 5; laid++) {
      await waitQueueIdle(page);
      if (laid === 4) {
        await expect(family.locator('.con-splayed__cap-count'), 'four lie on the shelf').toHaveText('4', {timeout: 30_000});
        await expect(family.locator(`.con-splayed__strip[data-played-key="${OLDEST}"]`), `${OLDEST} is named under the three others`).toBeVisible();
        await standOn(page, 'the shelf of a lineage of four');
      }
      await press(page, 'Enter', 700);
      await expect.poll(async () => {
        await brunoMoves();
        return (await played()).length;
      }, {timeout: 40_000, message: `corporation ${laid + 1} of five is on the table`}).toBeGreaterThan(laid);
    }
    expect(await played(), 'the premise: the whole lineage is played').toEqual(expect.arrayContaining([OLDEST, 'Ecoline', 'ThorGate', 'PhoboLog']));
    await expect.poll(async () => {
      await brunoMoves();
      return (await wire()).waitingFor?.startGamePrompt?.kind;
    }, {timeout: 60_000, message: 'the server asks the first action'}).toBe('corporationInitialAction');
    await expectDrawn(page, {'.con-start__firstact': 'the briefing of the first action'}, 60_000);
    await standOn(page, 'the first action of the oldest of the lineage');
  });
});

// ───────────────────────────────────────────── THE HYDRONETWORK ─────────────────────────────────────────────

/** A card stands in ONE place: it leaves the deck, the discard, every hand and every table — then it lies on this one. */
function ontoTheTable(game: Record<string, unknown>, seat: number, name: string, resourceCount = 0): void {
  const deck = game.projectDeck as {drawPile: Array<string>, discardPile: Array<string>};
  deck.drawPile = deck.drawPile.filter((card) => card !== name);
  deck.discardPile = deck.discardPile.filter((card) => card !== name);
  const players = game.players as Array<Wire>;
  for (const player of players) {
    player.cardsInHand = (player.cardsInHand as Array<string>).filter((card) => card !== name);
    player.playedCards = (player.playedCards as Array<Wire>).filter((card) => card.name !== name);
  }
  players[seat].playedCards.push({name, resourceCount});
}

/** The wheel's left slot — again only while neither the wheel nor the track has answered (`console-hydro-stage-bound-repeat.spec.ts`). */
async function openTrack(page: Page): Promise<void> {
  const track = page.locator('.con-hydro');
  await openQuickWheel(page);
  await pressUntil(page, 'ArrowLeft', async () => await track.count() > 0 || await page.locator('.con-quick').count() === 0, {settleMs: 1_800});
  await expect(track, 'the Hydronetwork is open').toBeVisible({timeout: 20_000});
  await settle(page);
}

function stageUnderCursor(page: Page): Promise<string> {
  return page.evaluate(() => document.querySelector('.con-hydro__stop--focused')?.getAttribute('data-hydro-stop') ?? '');
}

async function walkToStage(page: Page, stage: number): Promise<void> {
  for (let i = 0; i < 14; i++) {
    const at = Number(await stageUnderCursor(page));
    if (at === stage) {
      break;
    }
    await pressUntil(page, at < stage ? 'ArrowRight' : 'ArrowLeft', async () => Number(await stageUnderCursor(page)) !== at, {tries: 1, settleMs: 500});
  }
  await expect.poll(() => stageUnderCursor(page), {message: `the cursor stands on stage ${stage}`}).toBe(String(stage));
}

const RAIL_STAGE = '.con-cardactions__stagewrap .con-composer--stage';

/**
 * EVERY OPEN DECISION OF THE PLAN, ANSWERED BY ITS OWN MARKUP: the rail's list is the table's, so the unticked rows are walked, never counted by
 * hand. The first option of a choice, the first legal target; a repeated action by the tile of `variant` («Вариант 2 / 2»), or the first one.
 */
async function answerPlan(page: Page, variant?: RegExp): Promise<void> {
  const openRows = () => page.evaluate(() => Array.from(document.querySelectorAll('.con-hydro__pickrow'))
    .filter((row) => row.querySelector('.con-hydro__bonus-tick') === null && !row.classList.contains('con-hydro__pickrow--fizzled')).length);
  const stands = async (selector: string) => await page.locator(selector).count() > 0;
  for (let i = 0; i < 16; i++) {
    if (await stands(RAIL_STAGE)) {
      await composerLoaded(page);
      await pressUntilGone(page, 'Enter', RAIL_STAGE, {tries: 3, settleMs: 2_000}); // A — «Выбрать это действие»
      await expect(page.locator('.con-hydro'), 'the track is back with the pick').toBeVisible({timeout: 20_000});
      await settle(page);
    } else if (await stands('.con-cardactions')) {
      if (variant !== undefined) {
        const named = async () => variant.test(await page.locator('.con-cardactions__detail-variant').first().innerText({timeout: 2_000}).catch(() => ''));
        for (let k = 0; k < 8 && !await named(); k++) {
          await press(page, k % 2 === 0 ? 'ArrowRight' : 'ArrowDown', 450);
        }
        expect(await named(), 'the cursor stands on the asked variant').toBe(true);
      }
      await pressUntilVisible(page, 'Enter', RAIL_STAGE, {tries: 2, settleMs: 2_000});
    } else if (await stands('.con-hydro__layer--choice')) {
      await pressUntilGone(page, 'Enter', '.con-hydro__layer--choice', {tries: 3, settleMs: 1_200});
    } else if (await stands('.con-hydro__layer--target')) {
      await pressUntilGone(page, 'Enter', '.con-hydro__layer--target', {tries: 3, settleMs: 1_200});
    } else if (await openRows() === 0) {
      return;
    } else {
      const asked = '.con-hydro__layer--choice, .con-hydro__layer--target, .con-cardactions';
      await pressUntilVisible(page, 'Enter', asked, {tries: 1, settleMs: 2_000});
    }
  }
  await expect.poll(openRows, {message: 'every decision of the plan is answered'}).toBe(0);
}

test.describe('rare states · the Hydronetwork', () => {
  test.use({viewport: COUCH});

  test('Delta Surge over the 2 VP step: crossed out on the route, on the strip of the walk and in the result', async ({page, request}) => {
    test.setTimeout(360_000);
    // THE DECLARED DIFFERENCE from `hydro-terminal-surge`: the marker stands on 4 with seven energy, so one move crosses 10 and ends on 11.
    const {playerId} = await bootFixtureSeats(page, request, 'hydro-terminal-surge', {query: TV, arrange: (serialized) => {
      const blue = (serialized.players as Array<Wire>)[0];
      blue.deltaProject.position = 4;
      blue.energy = 7;
    }});
    const before = (await fetchPlayerModel(request, playerId) as Wire).thisPlayer;
    expect([before.deltaProject?.position, before.energy], 'the premise: stage 4, seven energy').toEqual([4, 7]);
    await openTrack(page);
    expect(await pressUntil(page, 'Period', async () => await stageUnderCursor(page) === '11', {tries: 3, settleMs: 900}), 'RT to the farthest stage — the 5 VP').toBe(true);
    await expectDrawn(page, {'.con-hydro__stop--route-excl': 'the 2 VP step on the way pays only the one who stops there'});
    await standOn(page, 'the route over the 2 VP step');

    await answerPlan(page);
    const result = await armWitness(page, 'rare-surge-result', () => document.querySelector('.con-hydro__result-stagerow--excl') !== null);
    // THE SERVER IS SLOW: the committed plan stands on its strip for as long as the answer is on its way. (Once it walks nothing of the strip rests,
    // and at the stop of stage 5 the dealt cards take the frame and the strip is let go to nothing — `con-hydro__panel--immersive`.)
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    await page.route(/\/player\/input/, async (route) => {
      await held;
      await route.continue();
    });
    await press(page, 'Enter', 0);
    await expectDrawn(page, {
      '.con-hydro__travchip--excl': 'the 2 VP step on the strip of the committed walk',
      '.con-hydro__travchip-mark--excluded': 'and the mark that it is passed by',
    });
    await expect(page.locator('.con-hydro__panel--immersive'), 'the strip is not under the cards').toHaveCount(0);
    await cinematicBeat(page, 2_000, 'a committed walk the server has not answered yet — the census reads a screen at rest');
    answer();

    // The stop of stage 5: two of the four cards are kept, and the walk goes on by itself to the end.
    await page.waitForSelector('.con-deckpick[data-flow="choosing"]', {timeout: 90_000});
    await waitStepDealSettled(page);
    const kept = page.locator('.con-deckpick .con-cards__slot--picked');
    await pressUntil(page, 'Enter', async () => await kept.count() >= 1, {tries: 2, settleMs: 700});
    for (let i = 0; i < 6 && await kept.count() < 2; i++) {
      const had = await kept.count();
      await press(page, 'ArrowRight', 450);
      await pressUntil(page, 'Enter', async () => await kept.count() > had, {tries: 1, settleMs: 700});
    }
    await expect(kept, 'two cards are kept').toHaveCount(2);
    await pressUntilGone(page, 'Period', '.con-deckpick[data-flow="choosing"]', {tries: 3, settleMs: 900});
    // The result reads for two seconds and a half and the track leaves by itself: it is RECORDED from before the press, then stood on.
    await result.waitFor((stood) => stood, {timeoutMs: 120_000, message: 'the result names the step that was passed by'});
    await cinematicBeat(page, 1500, 'the result of the walk, stage by stage — the census reads a screen at rest');
    await expect.poll(async () => (await fetchPlayerModel(request, playerId) as Wire).thisPlayer.deltaProject?.position, {timeout: 30_000, message: 'the marker stands on the 5 VP'}).toBe(11);
  });

  test('Delta Surge and Delta Works: the repeated action was to be paid with the steel of stage 1 — and stage 1 gives plants', async ({page, request}) => {
    test.setTimeout(300_000);
    // THE DECLARED DIFFERENCE from `hydro-terminal-surge`: the marker at the start; Delta Works and Space Elevator on the table, the elevator used this
    // generation; six energy and one steel. Seven steps take all of it, so the elevator's steel at stage 7 can come only from stage 1.
    const {playerId} = await bootFixtureSeats(page, request, 'hydro-terminal-surge', {query: TV, arrange: (serialized) => {
      ontoTheTable(serialized, 0, 'Delta Works');
      ontoTheTable(serialized, 0, 'Space Elevator');
      const blue = (serialized.players as Array<Wire>)[0];
      blue.deltaProject.position = 0;
      blue.energy = 6;
      blue.steel = 1;
      blue.actionsThisGeneration = ['Space Elevator'];
    }});
    const wire = await fetchPlayerModel(request, playerId) as Wire;
    expect([wire.thisPlayer.deltaProject?.position, wire.thisPlayer.energy, wire.thisPlayer.steel], 'the premise: the start, six energy, one steel').toEqual([0, 6, 1]);
    await openTrack(page);
    await walkToStage(page, 7);
    await answerPlan(page);
    await expect(page.locator('.con-hydro__pickrow .con-composer__repeatpick'), 'the premise: the elevator is the action to repeat').toBeVisible();
    await expect(page.locator('.con-hydro__verdict'), 'the premise: with the steel of stage 1 the plan can be confirmed').toHaveCount(0);

    // Stage 1 is answered again: the plants instead of the steel.
    const first = page.locator('.con-hydro__pickrow').first();
    await pressUntil(page, 'ArrowUp', async () => /con-hydro__summary--focused/.test(await first.getAttribute('class') ?? ''), {tries: 6, settleMs: 350});
    await expect(first, 'the cursor stands on the first decision').toHaveClass(/con-hydro__summary--focused/);
    expect(await pressUntilVisible(page, 'Enter', '.con-hydro__layer--choice', {tries: 3, settleMs: 1_000}), 'A opens it again').toBe(true);
    await press(page, 'ArrowRight', 450);
    expect(await pressUntilGone(page, 'Enter', '.con-hydro__layer--choice', {tries: 3, settleMs: 1_000}), 'the other reward is taken').toBe(true);
    await expect(page.locator('.con-hydro__verdict'), 'the premise: with the plants the plan is refused').toBeVisible({timeout: 15_000});
    // A PICK THE PLAN CANNOT KEEP STAYS ON THE RAIL AND SAYS WHY (`hydroDecisionRail.ts` · `conflict`): it is where the player goes to change it.
    // The first run found the whole rail gone with the refusal (2026-12-26): the conflict was taken for a rule that forbids the stage.
    await expectDrawn(page, {
      '.con-hydro__pickrow--conflict': 'the row of the repeated action stays on the rail, in conflict',
      '.con-hydro__pickrow-conflict': 'the line that says so',
      '.con-hydro__pickwarn-mark--warn': 'and its sign',
    });
    await standOn(page, 'a plan that cannot pay for its own action');
  });

  test('Delta Works: the energy of the repeated action is kept out of the price', async ({page, request}) => {
    test.setTimeout(300_000);
    // THE DECLARED DIFFERENCE from `hydro-terminal`: the marker on 6; Delta Works and Water Splitting Plant on the table, the plant used this
    // generation; three energy — the plant's whole price — and two steel for the step.
    const {playerId} = await bootFixtureSeats(page, request, 'hydro-terminal', {query: TV, arrange: (serialized) => {
      ontoTheTable(serialized, 0, 'Delta Works');
      ontoTheTable(serialized, 0, 'Water Splitting Plant');
      const blue = (serialized.players as Array<Wire>)[0];
      blue.deltaProject.position = 6;
      blue.energy = 3;
      blue.steel = 2;
      blue.actionsThisGeneration = ['Water Splitting Plant'];
    }});
    const wire = await fetchPlayerModel(request, playerId) as Wire;
    expect([wire.thisPlayer.deltaProject?.position, wire.thisPlayer.energy, wire.thisPlayer.steel], 'the premise: stage 6, three energy, two steel').toEqual([6, 3, 2]);
    await openTrack(page);
    await walkToStage(page, 7);
    await answerPlan(page);
    await expectDrawn(page, {'.con-hydro__payline .con-hydro__payline-reserved': 'the price names the energy it leaves alone, and for whom'});
    await standOn(page, 'a price that keeps the energy of the repeated action');
  });

  test('Red Spot Observatory is repeated by its second branch: the source beside the drawn card names it', async ({page, request}) => {
    test.setTimeout(300_000);
    // THE DECLARED DIFFERENCE from `hydro-terminal`: the marker on 6; Red Spot Observatory with three floaters on the table, used this generation.
    const {playerId} = await bootFixtureSeats(page, request, 'hydro-terminal', {query: TV, arrange: (serialized) => {
      ontoTheTable(serialized, 0, 'Red Spot Observatory', 3);
      const blue = (serialized.players as Array<Wire>)[0];
      blue.deltaProject.position = 6;
      blue.actionsThisGeneration = ['Red Spot Observatory'];
    }});
    const table = (await fetchPlayerModel(request, playerId) as Wire).thisPlayer.tableau as Array<Wire>;
    expect(table.find((card) => card.name === 'Red Spot Observatory')?.resources, 'the premise: three floaters on the card').toBe(3);
    await openTrack(page);
    await walkToStage(page, 7);
    // (The card prints «put a floater» first and «spend one, draw a card» second: only the second leaves a card to be taken.)
    await answerPlan(page, /2\s*\/\s*2/);
    await press(page, 'Enter', 900);
    await page.waitForSelector('.con-hydro__embed .con-reveal--embedded', {timeout: 60_000});
    await expectDrawn(page, {'.con-hydro__embedsource-branch': 'the branch that was repeated, under its card'});
    await cinematicBeat(page, 2_000, 'the drawn card beside the action that gave it — the census reads a screen at rest');
    await pressUntilGone(page, 'Enter', '.con-reveal--embedded', {tries: 8, settleMs: 900});
  });

  test('the rival\'s turn: the track is read, and the refused plate says whose turn it is not', async ({page, request}) => {
    test.setTimeout(180_000);
    // THE DECLARED DIFFERENCE from `hydro-terminal-2p`: blue's first action is behind it, and the turn is red's. (Owed, it keeps the start on the
    // screen for as long as red thinks: `firstActionOwed`.)
    const {seats} = await bootFixtureSeats(page, request, 'hydro-terminal-2p', {query: TV, arrange: (serialized) => {
      const [blue, red] = serialized.players as Array<Wire>;
      blue.pendingInitialActions = [];
      serialized.activePlayer = red.id;
    }});
    expect((await fetchPlayerModel(request, seats[0])).waitingFor, 'the premise: the viewer is asked nothing').toBeUndefined();
    expect((await fetchPlayerModel(request, seats[1])).waitingFor, 'the premise: the rival is').toBeDefined();
    await openTrack(page);
    await expectDrawn(page, {'.con-hydro__reason--notnow': 'not now, and it is no rule of the track'});
    await standOn(page, 'the track on the rival\'s turn');
  });

  test('Modular Floodgates: the rival has spent the move of the generation; a target once chosen stands chosen', async ({page, request}) => {
    test.setTimeout(300_000);
    // THE DECLARED DIFFERENCE from `floodgates-blockade-then-action`: red has already taken the standard advance of this generation.
    const {playerId} = await bootFixtureSeats(page, request, 'floodgates-blockade-then-action', {query: TV, arrange: (serialized) => {
      (serialized.players as Array<Wire>)[1].deltaProject.usedThisGeneration = true;
    }});
    const rivals = (await fetchPlayerModel(request, playerId) as Wire).players as Array<Wire>;
    expect(rivals.find((p) => p.color === 'red')?.deltaProject?.usedThisGeneration, 'the premise: red has moved this generation').toBe(true);
    await openCardActions(page);
    const underCursor = () => page.evaluate(() => {
      const tile = document.querySelector('.con-cardactions__tile--focused');
      const variant = (document.querySelector('.con-cardactions__detail-variant')?.textContent ?? '').replace(/\s+/g, ' ').trim();
      return `${tile?.getAttribute('data-action-card') ?? ''}|${variant}`;
    });
    const blockade = async () => /^Modular Floodgates\|.*2 \/ 2/.test(await underCursor());
    const walk = ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowDown'];
    for (let i = 0; i < 18 && !await blockade(); i++) {
      await press(page, walk[i % walk.length], 300);
    }
    expect(await blockade(), 'the cursor stands on the blockade').toBe(true);
    await pressUntilVisible(page, 'Enter', RAIL_STAGE, {tries: 4, settleMs: 1_200});
    await composerLoaded(page);
    const pick = '.con-hydro__layer--blockpick';
    for (let i = 0; i < 10 && await page.locator(pick).count() === 0; i++) {
      const missing = await page.locator('.con-composer__row--focused.con-composer__row--missing').count() > 0;
      await press(page, missing ? 'Enter' : 'ArrowDown', missing ? 1_300 : 260);
    }
    await expectDrawn(page, {[pick]: 'the target is chosen on the track itself', '.con-hydro__esprow-spent': 'the rival has moved already: the gate would close little'});
    await standOn(page, 'a target whose move is spent');
    expect(await pressUntilGone(page, 'Enter', pick, {tries: 2, settleMs: 1_500}), 'A chooses red').toBe(true);

    // Back in the composer the target's row is asked again: the choice made stands marked, apart from the cursor.
    await expect(page.locator(RAIL_STAGE)).toHaveCount(1, {timeout: 15_000});
    await settle(page);
    const row = `${RAIL_STAGE} .con-composer__row--focused`;
    expect(await pressUntilVisible(page, 'ArrowUp', row, {tries: 4, settleMs: 350}), 'the cursor steps back onto the target\'s row').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', pick, {tries: 3, settleMs: 1_500}), 'A opens the track again').toBe(true);
    await expectDrawn(page, {
      '.con-hydro__esprow--selected': 'the row of the chosen target',
      '.con-hydro__esprow-check': 'and its mark',
    });
    await standOn(page, 'a target already chosen');
  });
});

// ───────────────────────────────────────────── THE REVEALS ─────────────────────────────────────────────

test.describe('rare states · the reveals', () => {
  test.use({viewport: COUCH});

  test('Search For Life finds nothing, and the page is opened after it: the verdict stands by itself', async ({page, request}) => {
    test.setTimeout(180_000);
    const CARD = 'Search For Life';
    // THE DECLARED DIFFERENCE from `rival-search-for-life`: the seats have changed parts — the card and the turn are the viewer's, and it is the rival
    // who has passed; and the deck's two top cards have changed places — Vesta Shipyard, with no microbe on it, lies over the Tardigrades.
    const [viewer] = await loadFixtureSeats(request, 'rival-search-for-life', (serialized) => {
      ontoTheTable(serialized, 0, CARD);
      const [blue, red] = serialized.players as Array<Wire>;
      serialized.activePlayer = blue.id;
      serialized.passedPlayers = [red.id];
      const {drawPile} = serialized.projectDeck as {drawPile: Array<string>};
      drawPile.push(...drawPile.splice(-2).reverse());
    });
    const menu = ((await fetchPlayerModel(request, viewer)).waitingFor?.options ?? []) as Array<{type: string, cards?: Array<{name: string}>}>;
    const at = menu.findIndex((option) => option.type === 'card' && (option.cards ?? []).some((card) => card.name === CARD));
    expect(at, 'the premise: the viewer is offered the action').toBeGreaterThanOrEqual(0);
    // The action is taken with no console on the screen: the workspace that would have told its verdict is not there.
    await sendPlayerInput(request, viewer, {type: 'or', index: at, response: {type: 'card', cards: [CARD]}});
    const verdict = (await fetchPlayerModel(request, viewer) as Wire).lastReveal as Wire | undefined;
    expect([verdict?.action, verdict?.conditionMet], 'the premise: the card has no microbe').toEqual([CARD, false]);
    await openConsole(page, viewer, TV);
    await expectDrawn(page, {
      '.con-task__kicker': 'the kind of the band: the result of a reveal',
      '.con-task__kicker-mark': 'its mark',
      '.con-reveal__revealed--miss': 'the card that was not it',
    }, 60_000);
    const edges = await readSettled(page, () => page.evaluate(() => ['.con-reveal__card', '.con-reveal .con-verdict']
      .map((s) => Math.round(document.querySelector(s)?.getBoundingClientRect().bottom ?? 0))), {message: 'the frame\'s edge and the verdict\'s'});
    expect(edges[1], 'the verdict stands inside its frame, beside the cards').toBeLessThan(edges[0]);
    await standOn(page, 'the verdict of a reveal nobody hosts');
    expect(await pressUntilGone(page, 'Enter', '.con-reveal', {tries: 4, settleMs: 1_200}), 'A leaves it').toBe(true);
  });

  test('two settlements on Pluto: the cursor on the sealed place reads why it is closed', async ({page, request}) => {
    test.setTimeout(300_000);
    await bootFixtureSeats(page, request, 'pluto-settlements-2', {query: TV, keepColony: 'Pluto'});
    await settle(page);
    const colonies = page.locator('.con-colonies');
    for (let i = 0; i < 4 && await colonies.count() === 0; i++) {
      await press(page, 'Period', 1_100);
      await press(page, 'ArrowRight', 1_300);
    }
    await expect(colonies, 'the colonies are open').toBeVisible({timeout: 15_000});
    const pluto = page.locator('.con-coltile--focused[data-test="con-colony-Pluto"]');
    for (let i = 0; i < 10 && await pluto.count() === 0; i++) {
      await press(page, i % 5 === 4 ? 'ArrowDown' : 'ArrowRight', 380);
    }
    await expect(pluto, 'the cursor stands on Pluto').toHaveCount(1);
    expect(await pressUntilVisible(page, 'Enter', '.con-colfocus', {tries: 3, settleMs: 2_000}), 'A opens the trade').toBe(true);
    await settle(page);
    // X trades; the table of the settlements deals the income and the first bonus card, the second place waits behind its seal.
    await press(page, 'KeyX', 300);
    await expect(page.locator('.con-reveal'), 'the cards of the trade can be taken').toHaveAttribute('data-take', 'ready', {timeout: 60_000});
    await expect(page.locator('.con-reveal__bonus-zone--sealed'), 'the premise: the second place is sealed').toHaveCount(1);
    expect(await pressUntilVisible(page, 'ArrowRight', '.con-reveal__sealreading', {tries: 8, settleMs: 400}), 'the cursor goes past the last card').toBe(true);
    await expectDrawn(page, {
      '.con-reveal__sealreading': 'the status line reads the seal\'s condition',
      '.con-reveal__sealreading-lock': 'with its lock',
    });
    await cinematicBeat(page, 2_000, 'the sealed place under the cursor — the census reads a screen at rest');
  });
});
