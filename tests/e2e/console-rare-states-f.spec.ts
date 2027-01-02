import {test, expect, Page, APIRequestContext} from './consoleTest';
import {
  cinematicBeat, bootFixtureSeats, fetchPlayerModel, fillPicks, focusInfoZone, loadFixtureSeats, openCardActions, openConsole, pickCalmCorporation, playQueueCard, press,
  pressUntil, pressUntilVisible, queueCards, settle, soloGameConfig, submitSummary, waitQueueIdle, walkToSummary,
} from './consoleStart';
import {journeyToEndgame, waitWithFrames} from './consoleEndgameHarness';
import {readSettled} from './settledRead';
import {openColoniesSection} from './cardTradeDoor';
import {createCampaign, openMapAs} from './campaignFixtures';
import {awaitSittingUp, passAs, passOnScreen, sittingStage, waitSittingAtRest} from './parliamentDrive';
import {armWitness} from './witness';

/**
 * THE RARE STATES, list F — the quiet ends of the everyday screens that no pass of the screen census ever stood on
 * (`scripts/ci/censusCoverage.mjs --states`, the whole suite on the true 4K page): a store with no card to keep anything, an action nobody has
 * used yet, a colony that is still closed, a rival bound by a law, a seat with no legacy, a tie the M€ decide.
 *
 * A TEST HERE IS A STAND: it opens a table, walks to the screen, says that the rare state is drawn — by its own class, for a class is what the census
 * reads — and rests there. THE ARRANGED TABLES: `arrange` is ONE declared difference from a generated fixture, and the stand reads the premise back.
 */
const COUCH = {viewport: {width: 1920, height: 1080}, query: '&consoleProfile=tv'} as const;
const BLUE = 'p-player1-id';
const RED = 'p-player2-id';

type SavedCard = {name: string, resourceCount?: number, targetCards?: Array<{card: {name: string}, resourceCount: number}>};
type SavedSeat = {id: string, color: string, terraformRating: number, megaCredits: number, colonyTradeOffset: number, playedCards: Array<SavedCard>};
type Claim = {name: string, playerId: string};
type Saved = {
  players: Array<SavedSeat>, projectDeck: {drawPile: Array<string>}, claimedMilestones: Array<Claim>, fundedAwards: Array<Claim>,
  parliament: {slots: Array<{instance: string, votes: Array<{owner: string, seq: number}>}>, lobby: Array<string>, voteSeq: number},
};
const arranged = (change: (save: Saved) => void) => (serialized: Record<string, unknown>): void => change(serialized as unknown as Saved);
const seatOf = (save: Saved, id: string): SavedSeat => {
  const seat = save.players.find((p) => p.id === id);
  if (seat === undefined) {
    throw new Error(`the table has no seat ${id}`);
  }
  return seat;
};
/** A card stands in ONE place: what is laid on a table leaves the deck. */
const takeFromDeck = (save: Saved, name: string): void => {
  const at = save.projectDeck.drawPile.indexOf(name);
  if (at < 0) {
    throw new Error(`«${name}» is not in the deck of this table`);
  }
  save.projectDeck.drawPile.splice(at, 1);
};

type Wire = {
  thisPlayer: {color: string, megacredits: number, colonyTradeOffset?: number, tableau: Array<{name: string}>},
  players: Array<{color: string, terraformRating: number, megacredits: number, victoryPointsBreakdown?: {total: number}}>,
  game: {phase: string, colonies: Array<{name: string, isActive: boolean}>},
};
const wireOf = async (request: APIRequestContext, seat: string): Promise<Wire> => await fetchPlayerModel(request, seat) as unknown as Wire;

/** The screen AS IT STANDS: the census reads a page when nothing on it moves. */
async function rest(page: Page, what: string): Promise<void> {
  await settle(page, {timeoutMs: 15_000}).catch(() => undefined);
  await cinematicBeat(page, 1500, `the stand rests on ${what} — the census reads a screen at rest`);
}
async function drawn(page: Page, states: Readonly<Record<string, string>>): Promise<void> {
  for (const [state, what] of Object.entries(states)) {
    await expect(page.locator(`.${state}`).first(), what).toBeVisible({timeout: 20_000});
  }
}
async function openInformation(page: Page): Promise<void> {
  expect(await pressUntilVisible(page, 'KeyY', '.con-info', {tries: 4, settleMs: 1100}), 'Y opens the Information workspace').toBe(true);
  await settle(page);
}
/** The results of a finished game, settled (X hurries the count — the podium is other specs' subject). */
async function settledResults(page: Page): Promise<void> {
  await expect(page.locator('.con-endgame'), 'the results stand').toHaveCount(1, {timeout: 90_000});
  await page.keyboard.press('KeyX');
  await waitWithFrames(page, async () => await page.locator('.con-eg__actions').count() > 0, 200_000, 'the settled results');
}
async function turnToSheet(page: Page, sheet: string): Promise<void> {
  expect(await pressUntil(page, 'KeyE', async () => await page.locator(sheet).count() > 0, {tries: 7, settleMs: 1_500}), `the sheet ${sheet}`).toBe(true);
  await settle(page, {timeoutMs: 15_000});
}

test.describe('the rare states · the quiet ends of the everyday screens', () => {
  test.use({viewport: COUCH.viewport});

  test('a seat with no card that keeps anything: its stores say what will stand there', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: blue has a card that keeps microbes — the door of the stores stands on a seat that has some — and red has none.
    await bootFixtureSeats(page, request, 'event-analysts', {query: COUCH.query, arrange: arranged((save) => {
      takeFromDeck(save, 'Tardigrades');
      seatOf(save, BLUE).playedCards.push({name: 'Tardigrades', resourceCount: 2});
    })});
    await openInformation(page);
    expect(await focusInfoZone(page, 'extras'), 'the ring reaches the stores').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.con-exr', {tries: 3, settleMs: 900}), 'A opens them').toBe(true);
    expect(await pressUntilVisible(page, 'KeyE', '.con-exr__void', {tries: 3, settleMs: 1100}), 'RB turns to the seat with none').toBe(true);
    await drawn(page, {'con-exr__void': 'the room is empty', 'con-exr__void-body': '…and says what will stand in it'});
    await rest(page, 'the stores of a seat that has none');
  });

  test('a rival first by rating under UNMI Veto: its sealed score names the law beside the rating', async ({page, request}) => {
    test.setTimeout(240_000);
    const seats = await loadFixtureSeats(request, 'parliament-unmi-veto-enacted');
    const wires = await Promise.all(seats.map((seat) => wireOf(request, seat)));
    const first = [...wires[0].players].sort((a, b) => b.terraformRating - a.terraformRating)[0].color;
    const viewer = seats[wires.findIndex((w) => w.thisPlayer.color !== first)];
    await openConsole(page, viewer, COUCH.query);
    await settle(page, {timeoutMs: 20_000});
    await openInformation(page);
    expect(await pressUntil(page, 'KeyE', async () => await page.locator('[data-dossier-sealed]').count() > 0, {tries: 3, settleMs: 900}), 'RB turns to the rival').toBe(true);
    await drawn(page, {'con-dsealed__veto': 'the law stands beside the rating it binds'});
    await rest(page, 'the sealed score of a bound rival');
  });

  test('an action nobody has used yet: its statistics say so', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: blue has a card with an action, and the game remembers nothing of it.
    await bootFixtureSeats(page, request, 'event-analysts', {query: COUCH.query, arrange: arranged((save) => {
      takeFromDeck(save, 'Development Center');
      seatOf(save, BLUE).playedCards.push({name: 'Development Center'});
    })});
    await openCardActions(page);
    expect(await pressUntilVisible(page, 'KeyX', '.con-inspect-side', {tries: 3, settleMs: 1400}), 'X opens the card').toBe(true);
    expect(await pressUntilVisible(page, 'KeyE', '.con-cardhist', {tries: 3, settleMs: 900}), 'RB turns to the statistics').toBe(true);
    await drawn(page, {'con-cardhist__empty': 'nothing has happened yet', 'con-cardhist__empty-mark': '…under its own mark'});
    await rest(page, 'the statistics of an unused action');
  });

  test('two projects under Self-replicating Robots stand in the hand, each with the word of who keeps it', async ({page, request}) => {
    test.setTimeout(240_000);
    const kept = ['Space Elevator', 'Mohole Area'];
    // THE DIFFERENCE: blue has played the robots (a promo this table was dealt without), and two projects of the deck lie under them.
    const {playerId} = await bootFixtureSeats(page, request, 'event-analysts', {query: COUCH.query, arrange: arranged((save) => {
      kept.forEach((name) => takeFromDeck(save, name));
      seatOf(save, BLUE).playedCards.push({
        name: 'Self-replicating Robots', targetCards: kept.map((name) => ({card: {name}, resourceCount: 2})),
      });
    })});
    expect((await wireOf(request, playerId)).thisPlayer.tableau.map((c) => c.name), 'the premise: the robots are on the table').toContain('Self-replicating Robots');
    const hand = page.locator('.con-hand');
    for (let i = 0; i < 4 && await hand.count() === 0; i++) {
      await press(page, 'Period', 600); // RT → the quick wheel
      await press(page, 'Enter', 1600); // the centre slot → the hand
    }
    await expect(hand, 'the hand stands').toHaveCount(1);
    await drawn(page, {'con-hand__robot': 'the project the robots keep'});
    await expect(page.locator('.con-hand__robot'), 'both of them').toHaveCount(kept.length);
    await rest(page, 'the hand with the robots\' projects in it');
  });

  test('a colony that is still closed, one whose trade goes a step further, and one read while the rival moves', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: blue's trades advance the track first (Trade Envoys).
    const {playerId, seats} = await bootFixtureSeats(page, request, 'event-analysts', {query: COUCH.query, arrange: arranged((save) => {
      seatOf(save, BLUE).colonyTradeOffset = 1;
    })});
    const {colonies} = (await wireOf(request, playerId)).game;
    const closed = colonies.find((c) => !c.isActive)?.name ?? '';
    const open = colonies.find((c) => c.isActive)?.name ?? '';
    expect([closed, open], 'the premise: one tile is closed, another is open').not.toContain('');
    const read = async (name: string, states: Readonly<Record<string, string>>): Promise<void> => {
      const tile = page.locator(`.con-coltile--focused[data-test="con-colony-${name}"]`);
      for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight']) {
        if (await tile.count() === 0) {
          await pressUntil(page, key, async () => await tile.count() > 0, {tries: 4, settleMs: 380});
        }
      }
      await expect(tile, `the cursor stands on ${name}`).toHaveCount(1);
      expect(await pressUntilVisible(page, 'KeyX', '.con-colinspect', {tries: 2, settleMs: 2400}), 'X opens its dossier').toBe(true);
      await drawn(page, states);
      await rest(page, `the dossier of ${name}`);
      expect(await pressUntil(page, 'Escape', async () => await page.locator('.con-colinspect').count() === 0, {tries: 2, settleMs: 1600}), 'B folds it back').toBe(true);
    };
    await openColoniesSection(page);
    await read(closed, {'con-colinspect__state--off': 'the planet says it is closed'});
    await read(open, {'con-colinspect__note--gain': 'the step the trade takes first'});
    // …and from the other seat, whose turn it is not.
    await openConsole(page, seats[1], COUCH.query);
    await settle(page, {timeoutMs: 20_000});
    await openColoniesSection(page);
    await read(open, {'con-colinspect__verdict--notnow': 'the trade waits for the turn, and says so without a refusal'});
  });

  test('the overview of a finished game: a card opened large, and a seat with more medals than a row', async ({page, request}) => {
    test.setTimeout(600_000);
    // THE DIFFERENCE: red took a third milestone, and every award of the table is paid for.
    const ids = await loadFixtureSeats(request, 'finale-rich-2p', arranged((save) => {
      save.claimedMilestones.push({name: 'Gardener', playerId: RED});
      save.fundedAwards.push({name: 'Banker', playerId: RED});
    }));
    await journeyToEndgame(page, request, ids, COUCH.query);
    await settledResults(page);
    expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-egov').count() > 0, {tries: 2, settleMs: 5_000}), 'the overview opens').toBe(true);
    await turnToSheet(page, '.con-ovc');
    expect(await pressUntilVisible(page, 'Enter', '.con-ovc__detail', {tries: 3, settleMs: 1_500}), 'A opens the card under the cursor').toBe(true);
    await drawn(page, {'con-ovc__detail-card': 'the card itself, large'});
    await rest(page, 'a card of the overview, large');
    expect(await pressUntil(page, 'Escape', async () => await page.locator('.con-ovc__detail').count() === 0, {tries: 3, settleMs: 900}), 'B closes it').toBe(true);
    await turnToSheet(page, '.con-ovpl');
    await pressUntil(page, 'ArrowRight', async () => await page.locator('.con-ovpl__ma--dense').count() > 0, {tries: 3, settleMs: 700});
    await drawn(page, {'con-ovpl__ma--dense': 'its medals stand closer'});
    await rest(page, 'a seat of five medals');
  });

  test('equal points: the M€ decide, and the act says who had more', async ({page, request}) => {
    test.setTimeout(600_000);
    // THE DIFFERENCE: the seats finish with the same points — what one lacks is read off a first table played to its end.
    const end = async (arrange?: (save: Saved) => void): Promise<Array<string>> => {
      const ids = await loadFixtureSeats(request, 'finale-rich-2p', arrange === undefined ? undefined : arranged(arrange));
      await journeyToEndgame(page, request, ids, COUCH.query);
      return ids;
    };
    const totals = async (seat: string) => Object.fromEntries((await wireOf(request, seat)).players.map((p) => [p.color, p.victoryPointsBreakdown?.total ?? 0]));
    const {blue, red} = await totals((await end())[0]);
    const act = await armWitness(page, 'the-tie', () => document.querySelector('.con-eg__tb-chip--won') !== null);
    const ids = await end((save) => {
      seatOf(save, blue < red ? BLUE : RED).terraformRating += Math.abs(blue - red);
    });
    const even = await totals(ids[0]);
    expect(even.blue, 'the premise: the points are equal').toBe(even.red);
    await waitWithFrames(page, async () => await act.ever((up) => up), 200_000, 'the act of the tie says who had more');
    await drawn(page, {'con-eg__tb-title': 'what decides', 'con-eg__tb-place': 'the place it is fought for', 'con-eg__tb-chip--won': 'the seat with more'});
    await page.screenshot({path: 'screenshots/console-rare-states-f/tie.png'});
    await waitWithFrames(page, async () => await page.locator('.con-eg__actions').count() > 0, 200_000, 'the settled results');
    await rest(page, 'the results of a tie');
  });

  test('the second sitting of a game: the power goes from one party to another, seal by seal', async ({page, request}) => {
    test.setTimeout(420_000);
    // THE DIFFERENCE: blue's free delegate stands on the Greens' budget — the Reds rule, by the law of the generation before.
    const {playerId, seats} = await bootFixtureSeats(page, request, 'parliament-heat-enacted', {query: COUCH.query, arrange: arranged(({parliament}) => {
      const slot = parliament.slots.find((s) => s.instance.startsWith('RDX_GREENS_'));
      expect(slot, 'the premise: a law of the Greens is up for the vote').toBeDefined();
      expect(parliament.lobby, 'the premise: blue has its free delegate').toContain(BLUE);
      parliament.voteSeq++;
      slot!.votes.push({owner: BLUE, seq: parliament.voteSeq});
      parliament.lobby = parliament.lobby.filter((id) => id !== BLUE);
    })});
    await passOnScreen(page, request, playerId);
    await passAs(request, seats[1]);
    await awaitSittingUp(page);
    await expect.poll(() => sittingStage(page), {timeout: 180_000, message: 'the walk reaches the results'}).toBe('results');
    await waitSittingAtRest(page, 60_000);
    await expect(page.locator('[data-sit-results]:not([data-sit-results-hidden])'), 'the results stand').toHaveCount(1, {timeout: 30_000});
    await drawn(page, {'con-sit__emblem--lost': 'the seal of the party that ruled', 'con-sit__handover': '…hands over to the one that rules now'});
    await rest(page, 'the results of a sitting that changed the government');
  });

  test('the journal: a standard project inspected says what it costs', async ({page, request}) => {
    test.setTimeout(240_000);
    const {playerId} = await bootFixtureSeats(page, request, 'event-analysts', {query: COUCH.query});
    const purse = async () => (await wireOf(request, playerId)).thisPlayer.megacredits;
    const before = await purse();
    expect(await pressUntilVisible(page, 'Comma', '.con-quick', {tries: 3, settleMs: 900}), 'the wheel of the basic actions').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.con-stdp', {tries: 3, settleMs: 1200}), 'A opens the standard projects').toBe(true);
    const plant = page.locator('.con-stdp__card--focused[data-stdp-card^="Power Plant"]');
    if (await plant.count() === 0) {
      await pressUntil(page, 'ArrowRight', async () => await plant.count() > 0, {tries: 3, settleMs: 400});
    }
    await expect(plant, 'the cursor stands on the power plant').toHaveCount(1);
    expect(await pressUntil(page, 'Enter', async () => await purse() < before, {tries: 4, settleMs: 2_500}), 'the power plant is built').toBe(true);
    await settle(page, {timeoutMs: 30_000, notifications: true});
    expect(await pressUntilVisible(page, 'KeyR', '.con-journal', {tries: 4, settleMs: 1200}), 'the journal opens').toBe(true);
    await settle(page);
    for (const key of ['ArrowDown', 'ArrowUp']) {
      await pressUntil(page, key, async () => await page.locator('.con-journal__node--focused', {hasText: /электростанция/i}).count() > 0, {tries: 12, settleMs: 300});
    }
    expect(await pressUntilVisible(page, 'KeyX', '.con-journal__inspect', {tries: 2, settleMs: 900}), 'X inspects the entry').toBe(true);
    await drawn(page, {'con-journal__inspect-cost': 'what the project costs'});
    await rest(page, 'a standard project read from the journal');
  });

  test('a game without preludes: the purchase has the stage to itself, and its button is read from the couch', async ({page, request}) => {
    test.setTimeout(300_000);
    const created = await request.post('/api/creategame', {data: soloGameConfig({players: [{name: 'Alice', color: 'red', beginner: false, handicap: 0, first: true}]})});
    expect(created.ok(), `creategame: ${created.status()}`).toBe(true);
    await openConsole(page, (await created.json() as {players: Array<{id: string}>}).players[0].id, COUCH.query);
    await walkToSummary(page, {onStep: async (p, kind) => {
      if (kind === 'corporation') {
        await pickCalmCorporation(p);
      } else if (kind === 'project') {
        expect(await fillPicks(p, 4), 'four projects are bought').toHaveLength(4);
      }
    }});
    await submitSummary(page);
    await page.locator('.con-start--ceremony').waitFor({timeout: 90_000});
    await settle(page, {timeoutMs: 30_000});
    await playQueueCard(page, (await queueCards(page))[0]);
    await waitQueueIdle(page);
    await expect(page.locator('.con-start__queue[data-queue-alone] .con-start__buy--focused .con-start__slot-a'), 'the purchase is the step, and alone').toHaveCount(1, {timeout: 60_000});
    const laid = await readSettled(page, () => page.evaluate(() => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const pill = document.querySelector<HTMLElement & {currentCSSZoom?: number}>('.con-start__buy .con-start__slot-a')!;
      const [plate, stage, shelf] = [box('.con-start__buy'), box('.con-start__queue'), box('.con-start__played')];
      return {
        card: box('.con-start__buycard .pcard').width / rem, pill: parseFloat(getComputedStyle(pill).fontSize) * (pill.currentCSSZoom ?? 1) / rem,
        inside: plate.top >= stage.top - 1 && plate.bottom <= Math.min(stage.bottom, shelf.top) + 1 && plate.left >= stage.left - 1 && plate.right <= stage.right + 1,
      };
    }), {message: 'the purchase on its stage'});
    expect(laid.card, 'its cards are larger than beside the queue\'s own (5.4rem)').toBeGreaterThan(8);
    expect(laid.pill, 'the button is over the couch\'s floor').toBeGreaterThanOrEqual(0.8);
    expect(laid.inside, 'the plate stands inside its stage, over the shelf').toBe(true);
    await rest(page, 'the purchase alone on the stage');
  });

  test('a campaign that has not begun: the legacy of a seat is still to come', async ({page, request}) => {
    test.setTimeout(240_000);
    const {id} = await createCampaign(request);
    await openMapAs(page, id, 'Alice');
    // (A on the route would launch the mission: the cursor stands on a seat first.)
    expect(await pressUntilVisible(page, 'ArrowDown', '.cmap__seat--cursor', {tries: 4, settleMs: 500}), 'the cursor goes down to the seats').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.cmap__dossier--legacy', {tries: 2, settleMs: 900}), 'A on the seat opens its legacy').toBe(true);
    await drawn(page, {'cleg__muted': 'no corporation yet'});
    await rest(page, 'the legacy before the first mission');
  });
});
