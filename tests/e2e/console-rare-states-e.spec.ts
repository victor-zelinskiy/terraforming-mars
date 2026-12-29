import {test, expect, Page, APIRequestContext} from './consoleTest';
import {
  bootFixtureSeats, cinematicBeat, fetchPlayerModel, focusInfoZone, loadFixtureSeats, openCardActions, openConsole, openHandPlayComposer, pressUntil,
  pressUntilVisible, reloadConsole, settle, waitForBoardHome,
} from './consoleStart';
import {readSettled} from './settledRead';

/**
 * THE RARE STATES, list E — states of the screens a player opens every game that no pass of the screen census ever stood on
 * (`scripts/ci/censusCoverage.mjs --states`): a price below the printed one, a score a card takes away from, a journal with nothing in it and the
 * journal that steps aside for the board.
 *
 * A TEST HERE IS A STAND: it opens a table, walks to the screen, says that the rare state is drawn — by its own class, for a class is what the census
 * reads — and rests there. THE ARRANGED TABLES: `arrange` is ONE declared difference from a generated fixture, and the stand reads the premise back.
 */
const COUCH = {viewport: {width: 1920, height: 1080}, query: '&consoleProfile=tv'} as const;
const BLUE = 'p-player1-id';
const RED = 'p-player2-id';

type SavedCard = {name: string};
type SavedSeat = {id: string, color: string, playedCards: Array<SavedCard>, cardsInHand: Array<string>, deltaProject?: {position: number}};
type Saved = {players: Array<SavedSeat>, projectDeck: {drawPile: Array<string>}, gameLog: Array<unknown>};
const arranged = (change: (save: Saved) => void) => (serialized: Record<string, unknown>): void => change(serialized as unknown as Saved);
const tableOf = (save: Saved, id: string): Array<SavedCard> => {
  const seat = save.players.find((p) => p.id === id);
  if (seat === undefined) {
    throw new Error(`the table has no seat ${id}`);
  }
  return seat.playedCards;
};

async function rest(page: Page, what: string): Promise<void> {
  await settle(page, {timeoutMs: 15_000}).catch(() => undefined);
  await cinematicBeat(page, 1500, `the stand rests on ${what} — the census reads a screen at rest`);
}
async function drawn(page: Page, states: Readonly<Record<string, string>>): Promise<void> {
  for (const [state, what] of Object.entries(states)) {
    await expect(page.locator(`.${state}`).first(), what).toBeVisible({timeout: 20_000});
  }
}
type Wire = {thisPlayer: {color: string, tableau: Array<{name: string}>}};
const tableau = async (request: APIRequestContext, seat: string): Promise<Array<string>> =>
  (await fetchPlayerModel(request, seat) as unknown as Wire).thisPlayer.tableau.map((c) => c.name);

test.describe('the rare states · every game\'s screens', () => {
  test.use({viewport: COUCH.viewport});

  test('ThorGate builds a power plant for less: the price stands lowered, by how much beside it', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: the two seats have each other's corporations.
    const {playerId} = await bootFixtureSeats(page, request, 'event-analysts', {query: COUCH.query, arrange: arranged((save) => {
      const [blue, red] = [tableOf(save, BLUE), tableOf(save, RED)];
      [blue[0], red[0]] = [red[0], blue[0]];
    })});
    expect(await tableau(request, playerId), 'the premise: blue is ThorGate').toContain('ThorGate');
    // (The basic actions' wheel opens on them.)
    expect(await pressUntilVisible(page, 'Comma', '.con-quick', {tries: 3, settleMs: 900}), 'the wheel of the basic actions').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.con-stdp', {tries: 3, settleMs: 1200}), 'A opens the standard projects').toBe(true);
    await settle(page);
    await drawn(page, {'con-stdp__cost--discounted': 'the price it pays', 'con-stdp__cost-delta': 'and what is taken off'});
    await rest(page, 'a standard project at a discount');
  });

  test('a card that costs points: the score says what is taken from it', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: blue has played «Подкупленный комитет» — two steps of the rating, two points less.
    const {playerId} = await bootFixtureSeats(page, request, 'event-analysts', {query: COUCH.query, arrange: arranged((save) => {
      const pile = save.projectDeck.drawPile;
      pile.splice(pile.indexOf('Bribed Committee'), 1);
      tableOf(save, BLUE).push({name: 'Bribed Committee'});
    })});
    expect(await tableau(request, playerId), 'the premise: the event is played').toContain('Bribed Committee');
    expect(await pressUntilVisible(page, 'KeyY', '.con-info', {tries: 4, settleMs: 1100}), 'Y opens the Information workspace').toBe(true);
    await settle(page);
    expect(await focusInfoZone(page, 'vp'), 'the cursor stands on the points').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.con-vpx__grid', {tries: 3, settleMs: 900}), 'A opens them').toBe(true);
    await drawn(page, {'con-vpx__pennote': 'the penalties, in one line', 'con-vpx__tile--penalty': 'and the category they stand in'});
    await rest(page, 'a score with a penalty in it');
  });

  test('the journal of a generation in which nothing has happened', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: the table remembers no event.
    await bootFixtureSeats(page, request, 'event-analysts', {query: COUCH.query, arrange: arranged((save) => {
      save.gameLog = [];
    })});
    expect(await pressUntilVisible(page, 'KeyR', '.con-journal', {tries: 4, settleMs: 1200}), 'the journal opens').toBe(true);
    await drawn(page, {'con-journal__placeholder': 'it says there is nothing', 'con-journal__placeholder-glyph': 'under its own mark'});
    await rest(page, 'an empty journal');
  });

  test('an entry with a tile in it is shown on the board: the journal steps aside', async ({page, request}) => {
    test.setTimeout(240_000);
    // (A table whose generation has tiles in its journal.)
    await bootFixtureSeats(page, request, 'composting-initiative', {query: COUCH.query});
    expect(await pressUntilVisible(page, 'KeyR', '.con-journal', {tries: 4, settleMs: 1200}), 'the journal opens').toBe(true);
    await settle(page);
    const show = page.locator('.con-cmdbar', {hasText: /показать/i});
    for (const key of ['ArrowDown', 'ArrowUp']) {
      if (await show.count() === 0) {
        await pressUntil(page, key, async () => await show.count() > 0, {tries: 24, settleMs: 250});
      }
    }
    await expect(show, 'the premise: the entry under the cursor has cells to show').not.toHaveCount(0);
    expect(await pressUntilVisible(page, 'KeyC', '.con-journal--peek', {tries: 3, settleMs: 700}), 'L3 shows them').toBe(true);
    await rest(page, 'the journal aside, its cells lit on the board');
  });

  test('the colony of an entry is read from the journal: its dossier stands by itself, and nothing is built from it', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixtureSeats(page, request, 'journal-chips', {query: COUCH.query});
    expect(await pressUntilVisible(page, 'KeyR', '.con-journal', {tries: 4, settleMs: 1200}), 'the journal opens').toBe(true);
    await settle(page);
    const colony = page.locator('.con-journal .con-journal__node--focused .journal-token--colony');
    for (const key of ['ArrowDown', 'ArrowUp']) {
      if (await colony.count() === 0) {
        await pressUntil(page, key, async () => await colony.count() > 0, {tries: 14, settleMs: 300});
      }
    }
    await expect(colony.first(), 'the cursor stands on the entry of the colony').toBeVisible();
    expect(await pressUntilVisible(page, 'KeyX', '.con-colinspect--standalone', {tries: 2, settleMs: 1200}), 'X opens the dossier over the journal').toBe(true);
    await drawn(page, {'con-colinspect--readonly': 'it is only read', 'con-colinspect__head': 'and wears a head of its own'});
    await rest(page, 'the dossier of a colony, opened from the journal');
  });

  test('the World Government chooses: a parameter at its end is closed with the reason, an ocean asks for a cell', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: the oxygen is at its end — and the page is asked the solar phase's own question (the server puts it to a table with Venus, once a
    // generation), without the answer that is spent.
    await bootFixtureSeats(page, request, 'event-analysts', {query: COUCH.query, arrange: (serialized) => {
      (serialized as unknown as {oxygenLevel: number}).oxygenLevel = 14;
    }});
    await page.route('**/api/player*', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      body.waitingFor = {
        type: 'or', promptId: 9306, title: 'Select action for World Government Terraforming', buttonLabel: 'Confirm', worldGovernmentPrompt: {source: 'solar-phase'},
        options: [
          {type: 'option', title: 'Increase temperature', buttonLabel: 'Confirm'},
          {type: 'space', title: 'Add an ocean', buttonLabel: 'Confirm', spaces: ['04', '13', '19']},
        ],
      };
      await route.fulfill({response, json: body});
    });
    await reloadConsole(page);
    await page.waitForSelector('.con-govsupport', {state: 'visible', timeout: 40_000});
    await drawn(page, {
      'con-govsupport__card--disabled': 'the oxygen is closed', 'con-govsupport__card-blocked': '…with its reason',
      'con-govsupport__card--space': 'the ocean asks for a cell', 'con-govsupport__card-place': '…and says so',
    });
    await rest(page, 'the World Government with one parameter at its end');
  });
});

/** On the owner's own page: its pictures are in px and ride the scale of the interface, which a page of 1920 does not have. */
test.describe('the rare states · the true 4K page', () => {
  test.use({viewport: {width: 3840, height: 2160}});

  test('Corporate Espionage at a table of three: a rival nobody can push back, and the owner waits while the other one chooses', async ({page, request}) => {
    test.setTimeout(420_000);
    // THE DIFFERENCE: the card is in blue's hand, and the three markers stand at 3 (blue), 2 (pink — one back is a stage that asks what to take) and 0 (the bot).
    const track: Readonly<Record<string, number | undefined>> = {blue: 3, pink: 2, red: 0};
    const seats = await loadFixtureSeats(request, 'field-hydro-terminal', arranged((save) => {
      const pile = save.projectDeck.drawPile;
      pile.splice(pile.indexOf('Corporate Espionage'), 1);
      for (const seat of save.players) {
        const stands = track[seat.color];
        if (stands === undefined || seat.deltaProject === undefined) {
          throw new Error(`the table has a seat the stand does not know: ${seat.color}`);
        }
        seat.deltaProject.position = stands;
        if (seat.color === 'blue') {
          seat.cardsInHand.push('Corporate Espionage');
        }
      }
    }));
    const colours = await Promise.all(seats.map(async (id) => (await fetchPlayerModel(request, id) as unknown as Wire).thisPlayer.color));
    const blue = seats[colours.indexOf('blue')];
    expect(blue, 'the premise: blue is at the table').toBeDefined();
    await openConsole(page, blue, COUCH.query);
    await waitForBoardHome(page, 25);
    await openHandPlayComposer(page, 'Corporate Espionage');

    // The one rival who can be pushed is chosen already; the row still opens the list of all of them.
    const pick = '.con-hydro__layer--esppick';
    expect(await pressUntil(page, 'ArrowUp', async () => await page.locator('.con-composer--play .con-composer__row--focused').count() > 0, {tries: 6, settleMs: 500}),
      'the cursor stands on the row of the target').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', pick, {tries: 3, settleMs: 1500}), 'A opens the rivals on the track').toBe(true);
    await drawn(page, {'con-hydro__esprow--blocked': 'the bot at the start of the track', 'con-hydro__esprow-block': '…with the reason'});
    await rest(page, 'the rivals of Corporate Espionage');
    expect(await pressUntil(page, 'Enter', async () => await page.locator(pick).count() === 0, {tries: 6, settleMs: 1500}), 'A takes the rival under the cursor').toBe(true);

    // THE COMMIT: pink's own stage asks pink, and blue's screen says whose decision it waits for.
    await expect(page.locator('.con-composer--play .con-composer__cta--ready'), 'the play is ready').toBeVisible({timeout: 15_000});
    expect(await pressUntilVisible(page, 'Enter', '[data-hydro-rival-wait]', {tries: 2, settleMs: 20_000}), 'the owner waits for the rival').toBe(true);
    await expect(page.locator('[data-hydro-rival-wait] .con-hydro__commit-stage'), 'the stage says whose decision it waits for').toContainText('Ожидание решения');
    await expect(page.locator('[data-hydro-rival-wait] .con-hydro__commit-caption'), 'and nothing about a marker that stands').toHaveCount(0);
    await drawn(page, {'con-hydro__espline-gets': 'what the rival receives'});
    await rest(page, 'the owner waiting for the rival\'s choice');
  });

  test('two variants of one card, a press apart: its column draws the card in one size, and fills itself with it', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixtureSeats(page, request, 'scenario-delta', {query: COUCH.query});
    await openCardActions(page);
    const tile = (variant: number) => page.locator(`.con-cardactions__tile[data-action-card="Regolith Eaters"]`).nth(variant);
    const share = (what: string) => test.step(what, () => readSettled(page, () => page.evaluate(() => {
      const box = (selector: string) => document.querySelector(`.con-cardactions__detail ${selector}`)?.getBoundingClientRect().height ?? 0;
      return Math.round(100 * box('.con-cardactions__detail-card') / (document.querySelector('.con-cardactions__detail')?.getBoundingClientRect().height ?? 1));
    })));
    await expect(tile(0), 'the cursor opens on the first variant').toHaveClass(/con-cardactions__tile--focused/);
    const first = await share('the first variant');
    await rest(page, 'the first variant of a card');
    expect(await pressUntil(page, 'ArrowRight', async () => (await tile(1).getAttribute('class') ?? '').includes('--focused'), {tries: 3, settleMs: 600}), '→ takes the second').toBe(true);
    const second = await share('the second variant');
    await rest(page, 'the second variant of the same card, with the reason it is refused');
    expect(second, `the same card is drawn in the same size (${first} % of the column, then ${second} %)`).toBe(first);
    expect(first, 'the card is the subject of its column').toBeGreaterThanOrEqual(30);
  });
});
