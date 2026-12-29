import {test, expect, Page, APIRequestContext} from './consoleTest';
import {
  bootFixtureSeats, cinematicBeat, fetchPlayerModel, focusInfoZone, pressUntil, pressUntilVisible, settle,
} from './consoleStart';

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
type Saved = {players: Array<{id: string, playedCards: Array<SavedCard>}>, projectDeck: {drawPile: Array<string>}, gameLog: Array<unknown>};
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
type Wire = {thisPlayer: {tableau: Array<{name: string}>}};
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
    await bootFixtureSeats(page, request, 'info-dossier-rich', {query: COUCH.query});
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
});
