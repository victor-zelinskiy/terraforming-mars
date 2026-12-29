import {test, expect, Page, APIRequestContext} from './consoleTest';
import {
  bootFixtureSeats, bootIntoGame, cinematicBeat, fetchPlayerModel, focusInfoZone, loadFixtureSeats, NO_PAYMENT, openActionFocus,
  openCardActions, openConsole, openHandPlayComposer, openMandatoryAnnounce, press, pressUntil, sendPlayerInput, settle, soloGameConfig, waitForBoardHome,
  walkFocusUntil,
} from './consoleStart';
import {
  answerAsksAs, awaitSittingUp, enterSittingByPass, focusParliamentZone, openParliament, parliament, passAs, passOnScreen, sittingStage, sittingStep,
  waitSittingAtRest,
} from './parliamentDrive';
import {drive, fixtureTable, journeyToEndgame, waitWithFrames} from './consoleEndgameHarness';
import {campaignModelAs, createCampaign, devCommit, launchMission} from './campaignFixtures';

/**
 * THE RARE STATES, list C — the states of the Parliament, of the Information, of the finished game and of a rival's notice that no pass of
 * the screen census ever stood on (`scripts/ci/censusCoverage.mjs --states`): each is drawn only on a table somebody has to arrange, and the
 * specs that arrange such a table walk past the screen without resting on it.
 *
 * A TEST HERE IS A STAND: it opens a table, walks to the screen, says that the rare state is drawn — by its own class, for a class is what the
 * census reads — and rests there. The screens themselves are other specs' subject.
 *
 * THE ARRANGED TABLES. `arrange` is ONE declared difference from a generated fixture (`bootFixtureSeats`); what it is stands in a comment over
 * it, a card moved onto a table leaves the pile it lay in, and the stand reads the premise back from the SERVER before it walks anywhere.
 */
const COUCH = {viewport: {width: 1920, height: 1080}, query: '&consoleProfile=tv'} as const;

/** The seats of a generated table, in its own order. */
const BLUE = 'p-player1-id';
const RED = 'p-player2-id';

type SavedCard = {name: string, resourceCount?: number};
type SavedPlayer = {
  id: string, megaCredits: number, cardsInHand: Array<string>, playedCards: Array<SavedCard>, pendingInitialActions: Array<string>,
  victoryPointsByGeneration: Array<number>,
};
type SavedVote = {owner: string, seq: number};
type Saved = {
  generation: number,
  players: Array<SavedPlayer>,
  projectDeck: {drawPile: Array<string>, discardPile: Array<string>},
  colonies: Array<{name: string, colonies: Array<string>, trackPosition: number}>,
  globalsPerGeneration: Array<Record<string, number>>,
  parliament: {
    slots: Array<{instance: string, votes: Array<SavedVote>}>,
    deck: Array<string>, lobby: Array<string>, voteSeq: number, agenda: Record<string, number>,
    quest: {definition: {goal: Record<string, unknown>, count: number}, source: string, generation: number, progress: Record<string, number>, completedBy?: string},
    pendingActions?: Array<{kind: string, player: string}>,
  },
};
/** The one declared difference, on a typed save. */
const arranged = (change: (save: Saved) => void) => (serialized: Record<string, unknown>): void => change(serialized as unknown as Saved);
const seatOf = (save: Saved, id: string): SavedPlayer => {
  const seat = save.players.find((p) => p.id === id);
  if (seat === undefined) {
    throw new Error(`the table has no seat ${id}`);
  }
  return seat;
};
/** A project card goes from the deck onto a seat's table — a card stands in ONE place. */
const fromDeckToTable = (save: Saved, seat: string, card: SavedCard): void => {
  const at = save.projectDeck.drawPile.indexOf(card.name);
  if (at < 0) {
    throw new Error(`«${card.name}» is not in the deck of this table`);
  }
  save.projectDeck.drawPile.splice(at, 1);
  seatOf(save, seat).playedCards.push(card);
};
/** Another bill stands in the first slot: it leaves the deck, and the one it replaces goes back into it. */
const seatBill = (save: Saved, instance: string): void => {
  const {deck, slots} = save.parliament;
  const at = deck.indexOf(instance);
  if (at < 0) {
    throw new Error(`${instance} is not in the deck of the Parliament`);
  }
  deck[at] = slots[0].instance;
  slots[0].instance = instance;
};
/** A free delegate leaves the lobby for a bill. */
const vote = (save: Saved, seat: string, slot: number): void => {
  const p = save.parliament;
  p.voteSeq++;
  p.slots[slot].votes.push({owner: seat, seq: p.voteSeq});
  p.lobby = p.lobby.filter((id) => id !== seat);
};

type WireOption = {type?: string, patentSale?: unknown, cards?: Array<{name: string, calculatedCost?: number}>};
type Wire = {
  thisPlayer: {color: string, plants: number, terraformRating: number, tableau: Array<{name: string, resources?: number}>},
  waitingFor?: WireOption & {options?: Array<WireOption>, chairmanQuestPrompt?: unknown, bannerPrompt?: unknown},
  players: Array<{color: string, victoryPointsByGeneration?: Array<number>}>,
  game: {
    phase: string, generation: number,
    colonies: Array<{name: string, colonies: Array<string>}>,
    parliament: {
      slots: Array<{resolution: string, votes: Array<{owner: string}>}>,
      phase?: {final: boolean},
      enacted?: {resolution: string},
      quest?: {completedBy?: string, botReachable?: boolean},
      players: Array<{color: string, agenda: number}>,
    },
  },
};
const wireOf = async (request: APIRequestContext, seat: string): Promise<Wire> => await fetchPlayerModel(request, seat) as unknown as Wire;
/** The question that stands before a seat, by its kind ('' — none). */
const askedOf = async (request: APIRequestContext, seat: string): Promise<string> => (await wireOf(request, seat)).waitingFor?.type ?? '';

/** The screen AS IT STANDS: the census reads a page when nothing on it moves, and a look a press cuts short is no look. */
async function rest(page: Page, what: string): Promise<void> {
  await settle(page, {timeoutMs: 15_000}).catch(() => undefined);
  await cinematicBeat(page, 1500, `the stand rests on ${what} — the census reads a screen at rest`);
}
/** Each rare state of the stand is DRAWN — by the class the census reads it by (the first of them: a state may stand on several rows). */
async function drawn(page: Page, states: Readonly<Record<string, string>>, timeout = 20_000): Promise<void> {
  for (const [state, what] of Object.entries(states)) {
    await expect(page.locator(`.${state}`).first(), what).toBeVisible({timeout});
  }
}

/** The sitting's walk has reached its RESULTS and nothing of it moves. */
async function reachResults(page: Page): Promise<void> {
  await expect.poll(() => sittingStage(page), {timeout: 180_000, message: 'the walk reaches the results'}).toBe('results');
  await waitSittingAtRest(page, 60_000);
  await settle(page, {timeoutMs: 20_000});
  await expect(page.locator('[data-sit-results]:not([data-sit-results-hidden])'), 'the results stand').toHaveCount(1, {timeout: 30_000});
}
/** «ПОДРОБНОСТИ ВЫПЛАТ» — X on the results. */
async function openBreakdown(page: Page): Promise<void> {
  expect(await pressUntil(page, 'KeyX', async () => await page.locator('[data-sit-payout-details]').count() === 1, {tries: 3, settleMs: 900}),
    'X opens the breakdown of the payouts').toBe(true);
}
/** The vote panel over the bill the Parliament opens on. */
async function openVotePanel(page: Page): Promise<void> {
  await openParliament(page);
  expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-parl__vote.con-parl__vote--up').count() > 0, {tries: 4, settleMs: 1200}),
    'the vote panel opens').toBe(true);
}
/** One of the Parliament's own dossiers — X on the stop it belongs to. */
async function openDossier(page: Page, stop: 'engine' | 'agenda', dossier: string): Promise<void> {
  await focusParliamentZone(page, stop);
  expect(await pressUntil(page, 'KeyX', async () => await page.locator(dossier).count() === 1, {tries: 3, settleMs: 900}), `X opens ${dossier}`).toBe(true);
}
async function closeWith(page: Page, key: string, surface: string): Promise<void> {
  expect(await pressUntil(page, key, async () => await page.locator(surface).count() === 0, {tries: 4, settleMs: 900}), `${surface} is closed`).toBe(true);
}

/** The Information (Y), through whatever still stands on the page. */
async function openInformation(page: Page): Promise<void> {
  const info = page.locator('.con-info');
  for (let i = 0; i < 8 && await info.count() === 0; i++) {
    if (i > 0) {
      await press(page, 'Enter', 700);
      await press(page, 'Escape', 500);
    }
    await press(page, 'KeyY', 1100);
  }
  await expect(info, 'the Information stands').toHaveCount(1);
}
/** A zone of the dossier opened to its own screen. */
async function openZone(page: Page, zone: string, screen: string): Promise<void> {
  expect(await focusInfoZone(page, zone), `the ring reaches «${zone}»`).toBe(true);
  expect(await pressUntil(page, 'Enter', async () => await page.locator(screen).count() > 0, {tries: 3, settleMs: 1100}), `«${zone}» opens`).toBe(true);
}
/** «Победные очки» → «Карты» → one family's table. */
async function openFamily(page: Page, family: string): Promise<void> {
  await openZone(page, 'vp', '.con-vpx__grid');
  // The tiles are one row-major grid: the row first, then the column — each step from where the cursor stands, and only once it has moved.
  const cursor = () => page.evaluate(() => Array.from(document.querySelectorAll('.con-vpx__tile')).findIndex((el) => el.classList.contains('con-vpx__tile--focused')));
  const towards = () => page.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll<HTMLElement>('.con-vpx__tile'));
    const grid = document.querySelector('.con-vpx__grid');
    const cols = grid === null ? 1 : getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const at = tiles.findIndex((el) => el.classList.contains('con-vpx__tile--focused'));
    const to = tiles.findIndex((el) => el.dataset.vpxTile === 'cards');
    const rows = Math.floor(to / cols) - Math.floor(at / cols);
    return at === to ? '' : rows > 0 ? 'ArrowDown' : rows < 0 ? 'ArrowUp' : to > at ? 'ArrowRight' : 'ArrowLeft';
  });
  for (let step = 0, key = await towards(); step < 12 && key !== ''; step++, key = await towards()) {
    const was = await cursor();
    await press(page, key, 350);
    await expect.poll(cursor, {timeout: 2_500}).not.toBe(was).catch(() => undefined);
  }
  await expect(page.locator('.con-vpx__tile--focused[data-vpx-tile="cards"]'), 'the cursor stands on the cards').toHaveCount(1);
  expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-vpx__groups').count() > 0, {tries: 3, settleMs: 1000}), 'the families of the cards').toBe(true);
  const door = page.locator(`.con-vpx__group--focused[data-vpx-group="${family}"]`);
  await pressUntil(page, 'ArrowRight', async () => await door.count() > 0, {tries: 3, settleMs: 350});
  await pressUntil(page, 'ArrowLeft', async () => await door.count() > 0, {tries: 3, settleMs: 350});
  await expect(door, `the cursor stands on ${family}`).toHaveCount(1);
  expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-vpx__table').count() > 0, {tries: 3, settleMs: 1100}), 'its table').toBe(true);
}
/** «Доп. ресурсы» on the lane that holds `card`, the cursor on the card itself. */
async function openStoreOf(page: Page, card: string): Promise<void> {
  expect(await focusInfoZone(page, 'extras'), 'the ring reaches the stores').toBe(true);
  const lanes = await page.locator('.con-res-aux__cell').count();
  const slot = page.locator(`.con-exr [data-exr-card="${card}"]`);
  for (let lane = 0; lane < lanes && await slot.count() === 0; lane++) {
    if (lane > 0) {
      await closeWith(page, 'Escape', '.con-exr');
      await press(page, 'ArrowDown', 450);
    }
    expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-exr').count() > 0, {tries: 3, settleMs: 900}), 'the stores open').toBe(true);
    await settle(page, {timeoutMs: 15_000});
  }
  await expect(slot, `the lane of «${card}»`).toHaveCount(1);
  expect(await pressUntil(page, 'ArrowRight', async () => await page.locator(`.con-exr__slot--focused[data-exr-card="${card}"]`).count() > 0, {tries: 6, settleMs: 450}),
    `the cursor stands on «${card}»`).toBe(true);
}

/** The settled results of a finished game: X hurries the count (the podium is other specs' subject). */
async function settledResults(page: Page): Promise<void> {
  await expect(page.locator('.con-endgame'), 'the results stand').toHaveCount(1, {timeout: 90_000});
  await page.keyboard.press('KeyX');
  await waitWithFrames(page, async () => await page.locator('.con-eg__actions').count() > 0, 200_000, 'the settled results');
}
/** «Обзор партии», on the sheet whose own root is `sheet`. */
async function openOverview(page: Page, sheet: string): Promise<void> {
  expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-egov').count() > 0, {tries: 2, settleMs: 5_000}), 'the overview opens').toBe(true);
  await turnToSheet(page, sheet);
}
async function turnToSheet(page: Page, sheet: string): Promise<void> {
  expect(await pressUntil(page, 'KeyE', async () => await page.locator(sheet).count() > 0, {tries: 7, settleMs: 1_500}), `the sheet ${sheet}`).toBe(true);
  await settle(page, {timeoutMs: 15_000});
}

test.describe('the rare states · the Parliament', () => {
  test.use({viewport: COUCH.viewport});

  test('UNMI Veto in force: the struck rating of the Career, the finished quest\'s dossier, the lone action', async ({page, request}) => {
    test.setTimeout(420_000);
    // THE DIFFERENCE: red — first by rating, 30 against 27 — has just done the quest printed on the very law that binds it, and the server
    // stands at its gate. The step it pays is red's fourth, a RATING: the line that names it rests with the «+1» struck.
    const {playerId} = await bootFixtureSeats(page, request, 'parliament-unmi-veto-enacted', {
      query: COUCH.query, landing: 'prompt', arrange: arranged((save) => {
        const {quest} = save.parliament;
        quest.progress[RED] = quest.definition.count;
        quest.completedBy = RED;
        save.parliament.pendingActions = [{kind: 'chairman-quest', player: RED}];
      }),
    });
    const before = await wireOf(request, playerId);
    expect(before.game.parliament.enacted?.resolution, 'the premise: UNMI Veto is the law').toBe('RDX_REDS_UNMI_VETO');
    expect(before.thisPlayer.terraformRating, 'the premise: the viewer is first by rating').toBe(30);
    expect(before.game.parliament.players.find((p) => p.color === before.thisPlayer.color)?.agenda, 'the premise: one step below a rating').toBe(3);
    expect(before.waitingFor?.chairmanQuestPrompt, 'the premise: the quest\'s gate stands').toBeDefined();

    // ── ① THE CHAIRMANSHIP plays to its end by itself, and its last line stays: «Шаг карьеры 4 · +1 РТ», struck.
    expect(await openMandatoryAnnounce(page), 'A on the plate opens the Parliament').toBe(true);
    await expect.poll(() => parliament(page).getAttribute('data-quest-beat'), {timeout: 60_000, message: 'the chairmanship reached its end'}).toBe('done');
    await drawn(page, {'con-band__bonus--vetoed': 'the rating the law refused is told struck on the band'});
    await rest(page, 'the struck rating of the Career');
    // (A leaving Parliament is still in the document: only one that has not begun to leave is pressed again.)
    expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-parl:not([data-parl-leaving])').count() === 0, {tries: 3, settleMs: 2_500}),
      'A ends the chairmanship').toBe(true);
    await expect(parliament(page), 'the finished flow leaves').toHaveCount(0, {timeout: 20_000});

    // ── ② «ВАШИ ЭФФЕКТЫ»: the Reds rule, and theirs is the one action of the seat — its long rule takes the column.
    await openParliament(page);
    await focusParliamentZone(page, 'effects');
    expect(await pressUntil(page, 'Enter', async () => await page.locator('[data-parl-effects-step]').count() === 1, {tries: 3, settleMs: 900}), 'A opens the effects').toBe(true);
    await expect(page.locator('[data-parl-effects-step] [data-parl-fx-entry]'), 'the premise: one action').toHaveCount(1);
    await drawn(page, {'con-parl-fxhost__list--one': 'one action alone in its column'});
    await rest(page, 'the lone action of the Parliament');
    await closeWith(page, 'Escape', '[data-parl-effects-step]');

    // ── ③ THE QUEST'S DOSSIER: won, both pips on, the chair taken.
    await openDossier(page, 'engine', '[data-parl-quest-dossier]');
    await drawn(page, {
      'con-parl-qd__row--won': 'the seat that won the quest',
      'con-parl-qd__pip--on': 'its steps are filled',
      'con-parl-qd__seat--held': 'the chair is taken',
      'con-parl-qd__seat-cube': '…by a delegate that stands in it',
    });
    await rest(page, 'the dossier of a won quest');
    await closeWith(page, 'Escape', '[data-parl-quest-dossier]');

    // ── ④ THE CAREER'S DOSSIER: the next rating of the bound seat is struck on the ladder.
    await openDossier(page, 'agenda', '[data-parl-career-dossier]');
    await drawn(page, {'con-parl-qd__rung--vetoed': 'the rating rung a bound seat would not be paid'});
    await rest(page, 'the ladder with a struck rung');
  });

  test('UNMI Veto wins the vote: the results name the seat it binds', async ({page, request}) => {
    test.setTimeout(420_000);
    // THE DIFFERENCE: blue's free delegate already stands on the law (the fixture is made for the panel BEFORE the vote).
    const {playerId, seats} = await bootFixtureSeats(page, request, 'parliament-unmi-veto-vote', {
      query: COUCH.query, arrange: arranged((save) => vote(save, BLUE, 0)),
    });
    const before = await wireOf(request, playerId);
    const [law] = before.game.parliament.slots;
    expect([law.resolution, law.votes.map((v) => v.owner)], 'the premise: the only vote is on UNMI Veto').toEqual(['RDX_REDS_UNMI_VETO', [before.thisPlayer.color]]);

    await passOnScreen(page, request, playerId);
    await passAs(request, seats[1]);
    await awaitSittingUp(page);
    // The law pays a card per influence: the sitting stands at the viewer's until it is taken, then at the other seat's.
    await expect.poll(() => sittingStep(page), {timeout: 120_000, message: 'the card the law pays is the viewer\'s to take'}).toBe('intake');
    await waitSittingAtRest(page, 30_000);
    expect(await pressUntil(page, 'Enter', async () => await askedOf(request, playerId) !== 'card', {tries: 3, settleMs: 4_000}), 'A takes the card').toBe(true);
    await expect.poll(() => askedOf(request, seats[1]), {timeout: 30_000, message: 'the other seat is asked for its card'}).toBe('card');
    await answerAsksAs(request, seats[1]);
    await reachResults(page);
    await drawn(page, {
      'con-sit__veto': 'the line of the seats under the veto',
      'con-sit__veto-kicker': 'its caption',
      'con-sit__veto-seat': 'the seat it binds',
      'con-sit__veto-tr': '…with its rating',
    });
    await rest(page, 'the results of UNMI Veto');
  });

  test('the bot\'s row in a race it cannot run', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: the quest on the table is Colonization Funding's — a city in space, which the bot never builds.
    const {playerId} = await bootFixtureSeats(page, request, 'parliament-bot-chair', {
      query: COUCH.query, arrange: arranged((save) => {
        save.parliament.quest = {definition: {goal: {kind: 'tile', tile: 'spaceCity'}, count: 1}, source: 'RDX_UNITY_COLONIZATION_FUNDING', generation: 1, progress: {}};
      }),
    });
    expect((await wireOf(request, playerId)).game.parliament.quest?.botReachable, 'the premise: the bot cannot reach this quest').toBe(false);
    await openParliament(page);
    await openDossier(page, 'engine', '[data-parl-quest-dossier]');
    await drawn(page, {'con-parl-qd__row-off': 'the bot\'s row is crossed out'});
    await rest(page, 'a quest out of the bot\'s reach');
  });

  /** One road, three laws: the viewer's pass → the sitting → its results → X. */
  const BREAKDOWNS = [
    {
      law: 'Plant Ban', fixture: 'parliament-ban-assembly', change: undefined,
      premise: (wire: Wire) => expect(wire.thisPlayer.plants, 'the premise: more plants than the law leaves').toBeGreaterThan(4),
      states: {'con-sit__part-loss': 'what the law took, in the ink of a loss'},
    },
    {
      law: 'Reds Budget', fixture: 'parliament-reds-budget-bot', change: undefined,
      premise: (wire: Wire) => expect(wire.game.parliament.slots[0].resolution, 'the premise: Reds Budget leads the vote').toBe('RDX_REDS_REDS_BUDGET'),
      states: {
        'con-sitpd__rule-text': 'whom the law pays, in words',
        'con-sitpd__grant': 'by which clause of it the seat was paid',
      },
    },
    {
      // THE DIFFERENCE: blue's cubes stand TWO on Luna and nowhere else — every cube pays, and nothing of the payout has to be asked.
      law: 'Colonial Affairs', fixture: 'parliament-colonial-assembly', change: arranged((save: Saved) => {
        for (const tile of save.colonies) {
          tile.colonies = tile.colonies.filter((owner) => owner !== BLUE);
          if (tile.name === 'Luna') {
            tile.colonies.push(BLUE, BLUE);
            // (A track's marker never stands below its cubes.)
            tile.trackPosition = Math.max(tile.trackPosition, tile.colonies.length);
          }
        }
      }),
      premise: (wire: Wire) => expect(wire.game.colonies.find((c) => c.name === 'Luna')?.colonies.filter((owner) => owner === wire.thisPlayer.color).length,
        'the premise: two cubes of the viewer\'s on one tile').toBe(2),
      states: {'con-sitpd__cubes': 'how many cubes the tile paid for'},
    },
  ] as const;
  for (const {law, fixture, change, premise, states} of BREAKDOWNS) {
    test(`${law}: the breakdown of its payouts`, async ({page, request}) => {
      test.setTimeout(420_000);
      const {playerId} = await bootFixtureSeats(page, request, fixture, {query: COUCH.query, ...(change === undefined ? {} : {arrange: change})});
      premise(await wireOf(request, playerId));
      await enterSittingByPass(page, request, playerId);
      await reachResults(page);
      await openBreakdown(page);
      await drawn(page, states);
      await rest(page, `the breakdown of ${law}`);
    });
  }

  test('the last sitting of the game: its results promise no vote', async ({page, request}) => {
    test.setTimeout(240_000);
    const {playerId} = await bootFixtureSeats(page, request, 'parliament-last-sitting', {query: COUCH.query, landing: 'prompt'});
    expect((await wireOf(request, playerId)).game.parliament.phase?.final, 'the premise: no vote comes after this sitting').toBe(true);
    expect(await openMandatoryAnnounce(page), 'A on the plate opens the sitting').toBe(true);
    await reachResults(page);
    await drawn(page, {'con-sit__results--nonext': 'the results without the next vote\'s column'});
    // («Следующее голосование · Народная поддержка» stood here over a game that had no vote left.)
    await expect(page.locator('[data-sit-section="table"], [data-sit-row="results-support"]'), 'nothing speaks of a next vote').toHaveCount(0);
    await rest(page, 'the results of the last sitting');
  });

  test('Medical Database laid over two cards: the breakdown names each', async ({page, request}) => {
    test.setTimeout(420_000);
    const {playerId, seats} = await bootFixtureSeats(page, request, 'parliament-medical-enact', {query: COUCH.query, landing: 'prompt'});
    expect(await askedOf(request, playerId), 'the premise: the units are the viewer\'s to lay out').toBe('and');
    expect(await openMandatoryAnnounce(page), 'A on the plate opens the sitting').toBe(true);
    const stage = '.con-parl [data-embed-slot="parliament-stage"]';
    const slots = page.locator(`${stage} .con-cards__slot`);
    await expect(slots, 'the two holders').toHaveCount(2, {timeout: 60_000});
    await settle(page, {timeoutMs: 20_000});

    // One unit onto the first card, the rest onto the second: the record then names both.
    expect(await pressUntil(page, 'KeyE', async () => await page.locator(`${stage} .con-cards__slot[data-spread="1"]`).count() === 1, {tries: 3, settleMs: 1_500}),
      'RB lays one unit on the card under the cursor').toBe(true);
    const second = page.locator(`${stage} .con-cards__slot--focused[data-spread="0"]`);
    expect(await pressUntil(page, 'ArrowRight', async () => await second.count() === 1, {tries: 2, settleMs: 600}) ||
      await pressUntil(page, 'ArrowLeft', async () => await second.count() === 1, {tries: 2, settleMs: 600}), 'the cursor moves to the other card').toBe(true);
    expect(await pressUntil(page, 'Period', async () => await page.locator(`${stage} [data-spread-ready]`).count() === 1, {tries: 3, settleMs: 700}),
      'RT pours the rest: the layout is complete').toBe(true);
    expect(await pressUntil(page, 'Enter', async () => await askedOf(request, playerId) !== 'and', {tries: 3, settleMs: 4_000}), 'A sends the layout').toBe(true);

    // (The other seat's lone holder takes its units over the API.)
    await expect.poll(() => askedOf(request, seats[1]), {timeout: 30_000, message: 'the other seat is asked for a card'}).toBe('card');
    const holder = (await wireOf(request, seats[1])).waitingFor?.cards?.[0]?.name;
    await sendPlayerInput(request, seats[1], {type: 'card', cards: [holder]});
    await reachResults(page);
    await openBreakdown(page);
    await drawn(page, {'con-sit__part-card': 'a card the units were laid on'});
    await rest(page, 'the breakdown of a spread payout');
  });

  test('Skyscrapers at the vote, for a seat below its line and without a city', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: the bill in the first slot is Skyscrapers. Blue has influence 1, red 3, and neither has a city on Mars.
    const {playerId} = await bootFixtureSeats(page, request, 'parliament-biodome-vote', {
      query: COUCH.query, arrange: arranged((save) => seatBill(save, 'RDX_MARS_SKYSCRAPERS#0')),
    });
    expect((await wireOf(request, playerId)).game.parliament.slots[0].resolution, 'the premise: Skyscrapers stands first').toBe('RDX_MARS_SKYSCRAPERS');
    await openVotePanel(page);
    await expect(page.locator('[data-parl-vote-grant]'), 'the tier the law grants').toHaveCount(1, {timeout: 15_000});
    await drawn(page, {
      'con-tgrant--passed': 'the law passes the seat over',
      'con-tgrant--nowhere': '…and the seat has nowhere to build',
      'con-tgrant__cities--none': 'said in words',
      'con-vledger__none': 'a seat the bill does nothing for is a dash in the ledger',
    });
    await rest(page, 'the vote on Skyscrapers');
  });

  test('Reds Budget at the vote, for a seat at the end of the Career', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: blue stands on the twelfth step.
    const {playerId} = await bootFixtureSeats(page, request, 'parliament-reds-budget-vote', {
      query: COUCH.query, arrange: arranged((save) => {
        save.parliament.agenda[BLUE] = 12;
      }),
    });
    const before = await wireOf(request, playerId);
    expect(before.game.parliament.players.find((p) => p.color === before.thisPlayer.color)?.agenda, 'the premise: the track is behind the viewer').toBe(12);
    await openVotePanel(page);
    await expect(page.locator('[data-parl-vote-career]'), 'the step the law grants').toHaveCount(1, {timeout: 15_000});
    await drawn(page, {
      'con-agrant--end': 'there is no step left to grant',
      'con-agrant__caption': 'the block says so',
      'con-agrant__caption--inline': '…on its own line',
    });
    await rest(page, 'the vote on Reds Budget at the end of the Career');
  });

  test('a rival has built the winner\'s colony, and still owes its ocean', async ({page, request}) => {
    test.setTimeout(420_000);
    // THE DIFFERENCE: the vote for Colony Contest is red's, and blue has not set out on the Career — so the line of the reward is the
    // winner's alone (a seat with a payout of its own reads the wait instead of it).
    const {playerId, seats} = await bootFixtureSeats(page, request, 'parliament-colony-assembly', {
      query: COUCH.query, arrange: arranged((save) => {
        save.parliament.slots[0].votes = [{owner: RED, seq: 1}];
        save.parliament.lobby = [BLUE];
        delete save.parliament.agenda[BLUE];
      }),
    });
    const before = await wireOf(request, playerId);
    expect(before.game.parliament.slots[0].votes.map((v) => v.owner), 'the premise: the rival leads the vote').not.toContain(before.thisPlayer.color);
    await enterSittingByPass(page, request, playerId);
    // The rival takes Europa: the cube lands, and the ocean of its build is asked for after it.
    await expect.poll(() => askedOf(request, seats[1]), {timeout: 60_000, message: 'the rival is asked for its colony'}).toBe('colony');
    await sendPlayerInput(request, seats[1], {type: 'colony', colonyName: 'Europa'});
    await expect.poll(() => askedOf(request, seats[1]), {timeout: 30_000, message: 'the rival is asked for the ocean'}).toBe('space');
    await drawn(page, {'con-wreward__param--built': 'the tile the winner built on, named on the band'}, 120_000);
    await rest(page, 'the winner\'s colony on the band');
  });

  test('a stack of two in the record of Skyscrapers — the stand of resolutions', async ({page}) => {
    test.setTimeout(180_000);
    // (In a game the line that holds the record gives its place to the wait for the other seats the moment the tier lands: it is read, never
    // rested on. The administrator's stand draws the same block on the recorded scenario.)
    await page.goto(`/?resolutionsPlayground${COUCH.query}`);
    await expect(page.locator('[data-resolutions-playground]'), 'the stand of resolutions').toHaveCount(1, {timeout: 30_000});
    expect(await pressUntil(page, 'ArrowRight', async () => await page.locator('[data-rxpg-catalog] .con-rxpg__slot--cursor[data-rxpg-code="RX20"]').count() > 0,
      {tries: 60, settleMs: 300}), 'the cursor reaches Skyscrapers').toBe(true);
    const recorded = page.locator('[data-rxpg-scenario="stack-recorded"]');
    await recorded.click();
    await expect(recorded, 'the recorded scenario').toHaveClass(/con-rxpg__scenario--active/);
    await page.locator('[data-rxpg-grant-block]').scrollIntoViewIfNeeded();
    await drawn(page, {'con-tgrant__stack': 'the height the stack came to'});
    await rest(page, 'the recorded tier');
  });

  test('the chairman\'s seat with every delegate on one bill', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: all seven delegates of blue's stand on ONE bill (the fixture spreads them 2 · 3 · 2 over three).
    const {playerId} = await bootFixtureSeats(page, request, 'parliament-seat', {
      query: COUCH.query, landing: 'prompt', arrange: arranged((save) => {
        const {slots} = save.parliament;
        const mine = slots.flatMap((slot) => slot.votes.filter((v) => v.owner === BLUE));
        slots.forEach((slot, i) => {
          slot.votes = [...(i === 0 ? mine : []), ...slot.votes.filter((v) => v.owner !== BLUE)];
        });
      }),
    });
    const before = await wireOf(request, playerId);
    expect(before.game.parliament.slots.map((slot) => slot.votes.filter((v) => v.owner === before.thisPlayer.color).length), 'the premise: seven on one bill').toEqual([7, 0, 0]);
    await expect(page.locator('[data-parl-seat-pick]'), 'the pick of a delegate for the seat').toHaveCount(1, {timeout: 30_000});
    await drawn(page, {'con-parl__delegate-sole': 'the one bill that can give a delegate says it is the only target'});
    await rest(page, 'the seat pick with one candidate');
  });

  /** «Изгнание делегата» played from the hand up to its pick of a delegate. ONE press on the door, verified by the composer's own state: a
   *  second A in the mode is the commit. */
  async function openBanishing(page: Page): Promise<void> {
    await openHandPlayComposer(page, 'Banned Delegate:redux');
    const mode = page.locator('.con-hand .con-parl--delegate:not(.con-parl--warm) [data-parl-delegate-mode]');
    const taken = async () => await page.locator('.con-composer--submitting, .con-composer--landing').count() > 0 || await mode.count() > 0;
    expect(await pressUntil(page, 'Enter', taken, {tries: 3, settleMs: 2_500}), 'A on the sheet opens the pick of a delegate').toBe(true);
    await expect(mode, 'the figures of the table').toHaveCount(1, {timeout: 30_000});
    await expect(page.locator('.con-composer--play'), 'the sheet has left').toHaveCount(0, {timeout: 15_000});
  }

  test('Banned Delegate: the one delegate on the table', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: red's free delegate stands on the first bill of a table that had none.
    const {playerId} = await bootFixtureSeats(page, request, 'banned-delegate-empty', {query: COUCH.query, arrange: arranged((save) => vote(save, RED, 0))});
    expect((await wireOf(request, playerId)).game.parliament.slots.map((slot) => slot.votes.length), 'the premise: one delegate on the table').toEqual([1, 0, 0]);
    await openBanishing(page);
    await drawn(page, {'con-parl__delegate-sole': 'the figure says it is the only target'});
    await rest(page, 'the banishing of the only delegate');
  });

  test('Banned Delegate: a figure leaves a crowded bill', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: thirteen delegates on the first bill — past twelve its ribbon is told in stacks. (Red's five of seven, seven neutral of
    // fourteen beside the five already on the table.)
    const {playerId} = await bootFixtureSeats(page, request, 'banned-delegate', {
      query: COUCH.query, arrange: arranged((save) => {
        const p = save.parliament;
        for (const owner of [RED, RED, RED, ...Array.from({length: 7}, () => 'NEUTRAL')]) {
          p.voteSeq++;
          p.slots[0].votes.push({owner, seq: p.voteSeq});
        }
      }),
    });
    expect((await wireOf(request, playerId)).game.parliament.slots[0].votes.length, 'the premise: a crowd of thirteen').toBe(13);
    await openBanishing(page);
    const leaving = page.locator('.con-parl__vote-stack--outgoing');
    await pressUntil(page, 'ArrowRight', async () => await leaving.count() > 0, {tries: 4, settleMs: 600});
    await drawn(page, {'con-parl__vote-stack--outgoing': 'the stack the figure would leave'});
    await rest(page, 'a stack that gives a figure up');
  });

  test('Septem Tribus: a banner that already carries the cube', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: the corporation's first action is still owed, while its cube already stands on the Scientists' banner (a resolution won
    // before the action was taken).
    const {playerId} = await bootFixtureSeats(page, request, 'septem-tribus', {
      query: COUCH.query, landing: 'prompt', arrange: arranged((save) => {
        seatOf(save, BLUE).pendingInitialActions = ['Septem Tribus:redux'];
      }),
    });
    expect((await wireOf(request, playerId)).waitingFor, 'the premise: the seat is asked').toBeDefined();
    // (Verified by the SERVER's banner question: a second A in the mode would place the cube.)
    expect(await pressUntil(page, 'Enter', async () => (await wireOf(request, playerId)).waitingFor?.bannerPrompt !== undefined, {tries: 5, settleMs: 5_000}),
      'A takes the first action').toBe(true);
    await expect(page.locator('[data-parl-banner-mode]'), 'the choice of a banner').toHaveCount(1, {timeout: 60_000});
    await settle(page, {timeoutMs: 20_000});
    expect(await pressUntil(page, 'ArrowDown', async () => await page.locator('[data-parl-banner-reason]').count() > 0, {tries: 7, settleMs: 600}),
      'the cursor reaches the banner with the cube').toBe(true);
    await drawn(page, {'con-parl__banner-reason': 'why this banner is refused'});
    await rest(page, 'a banner that is taken');
  });
});

test.describe('the rare states · the cards and the Information', () => {
  test.use({viewport: COUCH.viewport});

  test('Habitat Science without its floater card: a bonus with no holder, three lone actions, a special score', async ({page, request}) => {
    test.setTimeout(420_000);
    // THE DIFFERENCE: Dirigibles — the one card that could hold Titan's floaters — is gone, and two others stand in its place: Search For Life
    // with a science on it, whose action is the seat's third (Habitat Science's and the ruling Industrialists' are the two), and Pets, which
    // has none — one animal, half a point short.
    const {playerId} = await bootFixtureSeats(page, request, 'habitat-science', {
      query: COUCH.query, arrange: arranged((save) => {
        const blue = seatOf(save, BLUE);
        blue.playedCards = blue.playedCards.filter((card) => card.name !== 'Dirigibles');
        save.projectDeck.discardPile.push('Dirigibles');
        fromDeckToTable(save, BLUE, {name: 'Search For Life', resourceCount: 1});
        fromDeckToTable(save, BLUE, {name: 'Pets', resourceCount: 1});
      }),
    });
    expect((await wireOf(request, playerId)).thisPlayer.tableau.map((c) => c.name).sort(), 'the premise: the viewer\'s table')
      .toEqual(['Habitat Science', 'Pets', 'Search For Life', 'Teractor']);

    // ── ① «ДЕЙСТВИЯ КАРТ» → Habitat Science: the ledger of the colonies, Titan's row skipped with its reason.
    await openCardActions(page);
    const focusedAction = () => page.evaluate(() => document.querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') ?? '');
    expect(await walkFocusUntil(page, async () => await focusedAction() === 'Habitat Science', focusedAction, 16), 'the cursor reaches Habitat Science').toBe(true);
    await openActionFocus(page);
    await drawn(page, {'con-cledger__state--skipped': 'the bonus no card can hold is skipped, with its reason'});
    await rest(page, 'a skipped row of the ledger of the colonies');
    expect(await pressUntil(page, 'Escape', async () => await page.locator('.con-cardactions').count() === 0, {tries: 5, settleMs: 1000}), 'back on the board').toBe(true);

    // ── ② «ИНФОРМАЦИЯ» → the actions: two cards and the party, one action each, stand in two columns, the last alone in its row.
    await openInformation(page);
    await openZone(page, 'actions', '[data-dossier-gallery]');
    await expect(page.locator('[data-dossier-gallery="3"]'), 'the premise: three actions').toHaveCount(1);
    await drawn(page, {'con-dgal__tile--alone': 'the tile left without a neighbour'});
    await rest(page, 'a gallery of three actions');
    await closeWith(page, 'Escape', '[data-dossier-gallery]');

    // ── ③ …→ the stores: Search For Life scores by a rule of its own.
    await openStoreOf(page, 'Search For Life');
    await drawn(page, {
      'con-exr__chip--cond': 'the points that hang on a condition, named apart',
      'con-exr__slot-vp--cond': 'the card\'s own conditional points',
      'con-exr__detail-rule--special': 'its rule is a special one',
    });
    await rest(page, 'the store of Search For Life');
    await closeWith(page, 'Escape', '.con-exr');

    // ── ④ …→ the points: one animal on Pets is no point yet.
    await openFamily(page, 'cards-resource');
    await drawn(page, {'con-vpx__row--zero': 'a card worth nothing yet'});
    await rest(page, 'a zero among the cards with resources');
  });

  test('Aerial Mappers: a holder whose point is printed, not counted', async ({page, request}) => {
    test.setTimeout(240_000);
    const {playerId} = await bootFixtureSeats(page, request, 'aerial-mappers', {query: COUCH.query});
    expect((await wireOf(request, playerId)).thisPlayer.tableau.find((c) => c.name === 'Aerial Mappers')?.resources, 'the premise: a floater on the card').toBe(1);
    await openInformation(page);
    await openStoreOf(page, 'Aerial Mappers');
    await drawn(page, {'con-exr__detail-other': 'the card\'s other point'});
    await rest(page, 'the store of Aerial Mappers');
  });

  test('Nova City: the cities off Mars it counts, by name', async ({page, request}) => {
    test.setTimeout(300_000);
    // (Played over the API before the page opens: the play itself is `console-nova-city`'s subject. One city already stands on Ganymede.)
    const [blue] = await loadFixtureSeats(request, 'nova-city');
    const menu = (await wireOf(request, blue)).waitingFor?.options ?? [];
    const index = menu.findIndex((o) => o.type === 'projectCard' && (o.cards ?? []).some((c) => c.name === 'Nova City'));
    const cost = menu[index]?.cards?.find((c) => c.name === 'Nova City')?.calculatedCost;
    expect(cost, 'the premise: Nova City can be played').toBeDefined();
    await sendPlayerInput(request, blue, {type: 'or', index, response: {type: 'projectCard', card: 'Nova City', payment: {...NO_PAYMENT, megacredits: cost}}});
    await expect.poll(() => askedOf(request, blue), {timeout: 20_000, message: 'the server asks for the colony of the city'}).toBe('colony');
    await sendPlayerInput(request, blue, {type: 'colony', colonyName: 'Luna'});
    await expect.poll(async () => (await wireOf(request, blue)).thisPlayer.tableau.map((c) => c.name), {timeout: 20_000, message: 'the card is on the table'}).toContain('Nova City');

    await openConsole(page, blue, COUCH.query);
    await waitForBoardHome(page);
    await openInformation(page);
    await openFamily(page, 'cards-conditional');
    const counted = page.locator('[data-vpx-counted-cities]');
    expect(await pressUntil(page, 'ArrowDown', async () => await counted.count() > 0, {tries: 4, settleMs: 500}), 'the cursor reaches the card that counts cities').toBe(true);
    await drawn(page, {
      'con-vpx__countglyph': 'the object the rule counts',
      'con-vpx__preview-cells': 'the cities it counted',
      'con-vpx__preview-cells-name': '…each by its name',
    });
    await rest(page, 'the cities Nova City counts');
  });

  test('the bot\'s points from its cards: a table with no card to show', async ({page, request}) => {
    test.setTimeout(300_000);
    // THE DIFFERENCE: the bot has forty M€ (one in the fixture) — money is the one thing its «cards with resources» are made of.
    const {playerId} = await bootFixtureSeats(page, request, 'info-dossier-rich', {
      query: COUCH.query, arrange: arranged((save) => {
        seatOf(save, 'p-game-id-marsbot').megaCredits = 40;
      }),
    });
    expect((await wireOf(request, playerId)).players.length, 'the premise: two humans and the bot').toBe(3);
    await openInformation(page);
    expect(await pressUntil(page, 'KeyE', async () => await page.locator('.con-info .con-info__corp--bot').count() > 0, {tries: 4, settleMs: 900}), 'RB reaches the bot').toBe(true);
    await openFamily(page, 'cards-resource');
    await drawn(page, {'con-vpx__split--nopreview': 'rows with no face beside them'});
    await rest(page, 'the bot\'s table of points');
  });

  test('a corporation that answers nothing: no passive effects', async ({page, request}) => {
    test.setTimeout(300_000);
    // (The United Nations Mars Initiative has an action and no effect; without the Parliament no ruling party lends one.)
    const corporation = 'United Nations Mars Initiative';
    const playerId = await bootIntoGame(page, request, {config: soloGameConfig({customCorporationsList: [corporation]}), corporation, buy: 0, query: COUCH.query});
    expect((await wireOf(request, playerId)).thisPlayer.tableau.map((c) => c.name), 'the premise: the corporation alone on the table').toEqual([corporation]);
    await openInformation(page);
    await openZone(page, 'effects', '.con-efx');
    await drawn(page, {'con-efx__empty': 'nothing on this table triggers'});
    await rest(page, 'a table with no effects');
  });

  test('the bot\'s dossier in a campaign without the Parliament: two wide plates', async ({page, request}) => {
    test.setTimeout(420_000);
    const {id} = await createCampaign(request, {
      players: [{name: 'Alice', color: 'blue', beginner: false, handicap: 0, first: true}], automa: {difficulty: 'normal'},
    });
    const {yourPlayerId} = await launchMission(request, id);
    expect(yourPlayerId, 'the premise: the first mission seats the viewer').toBeTruthy();
    const viewer = String(yourPlayerId);
    await drive(request, [viewer], (m) => m.game.phase === 'action' && m.waitingFor?.type === 'or');
    await openConsole(page, viewer, COUCH.query);
    await waitForBoardHome(page);
    await openInformation(page);
    expect(await pressUntil(page, 'KeyE', async () => await page.locator('.con-info .con-info__corp--bot').count() > 0, {tries: 4, settleMs: 900}), 'RB reaches the bot').toBe(true);
    await expect(page.locator('.con-info [data-dossier-campaign]'), 'the premise: the plate of the campaign').toHaveCount(1);
    await drawn(page, {'con-dcmp__read': 'the reading column of a wide plate'});
    await rest(page, 'the bot\'s dossier in a campaign');
  });
});

test.describe('the rare states · a rival\'s notice', () => {
  test.use({viewport: COUCH.viewport});

  /** The menu row that offers `option`, by a mark of the server's — never by its words. */
  async function menuIndexOf(request: APIRequestContext, seat: string, option: (o: WireOption) => boolean): Promise<number> {
    const index = ((await wireOf(request, seat)).waitingFor?.options ?? []).findIndex(option);
    expect(index, `the menu of ${seat} offers it`).toBeGreaterThanOrEqual(0);
    return index;
  }

  test('a gain counted by something names what it was counted by', async ({page, request}) => {
    test.setTimeout(240_000);
    // The page is the OTHER seat's, open before the sale: a notice is told to a page that is there to hear it.
    const [seller, viewer] = await loadFixtureSeats(request, 'research-startups-sale');
    await openConsole(page, viewer, COUCH.query);
    await settle(page, {timeoutMs: 30_000});
    const index = await menuIndexOf(request, seller, (o) => o.patentSale !== undefined);
    const cards = ((await wireOf(request, seller)).waitingFor?.options?.[index].cards ?? []).slice(0, 3).map((c) => c.name);
    expect(cards.length, 'the premise: three patents to sell').toBe(3);
    await sendPlayerInput(request, seller, {type: 'or', index, response: {type: 'card', cards}});
    await drawn(page, {'con-notif__chip-basis': 'what the gain was counted by'}, 45_000);
    // (No settle: the notice leaves by itself, and quiet would be its end.)
    await cinematicBeat(page, 1500, 'the stand rests on the rival\'s sale — the census reads a notice while it stands');
  });

  test('a loss that is a word, not a number', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE DIFFERENCE: the attacker's corporation has taken its first action (owed, it stands before the whole menu).
    const [attacker, viewer] = await loadFixtureSeats(request, 'floodgates-blockade-then-action', arranged((save) => {
      seatOf(save, BLUE).pendingInitialActions = [];
    }));
    await openConsole(page, viewer, COUCH.query);
    await settle(page, {timeoutMs: 30_000});
    const card = 'Modular Floodgates';
    const index = await menuIndexOf(request, attacker, (o) => o.type === 'card' && o.patentSale === undefined && (o.cards ?? []).some((c) => c.name === card));
    await sendPlayerInput(request, attacker, {type: 'or', index, response: {type: 'card', cards: [card]}});
    // The card's two printed rows: the second is the blockade.
    const rows = (await wireOf(request, attacker)).waitingFor?.options?.length;
    expect(rows, 'the premise: both rows of the card are open').toBe(2);
    await sendPlayerInput(request, attacker, {type: 'or', index: 1, response: {type: 'option'}});
    expect(await askedOf(request, attacker), 'the premise: the attacker is asked whom to block').toBe('deltaBlockade');
    const target = (await wireOf(request, viewer)).thisPlayer.color;
    await sendPlayerInput(request, attacker, {type: 'deltaBlockade', target});
    await drawn(page, {'con-notif__you-phrase': 'what was done to the viewer, in words'}, 45_000);
    await cinematicBeat(page, 1500, 'the stand rests on the blockade\'s notice — the census reads a notice while it stands');
  });
});

test.describe('the rare states · a finished game', () => {
  test.use({viewport: COUCH.viewport});

  test('the overview of a game with a turn in it: the observations, the episode under the cursor, the track nobody moved', async ({page, request}) => {
    test.setTimeout(600_000);
    // THE DIFFERENCE: the table REMEMBERS its nine generations, as every table that was played does (the generated one starts at the tenth): blue
    // led for six of them, red took the lead in the seventh and kept it. The dials end where the fixture's stand; the heat was never anybody's step.
    const lead = {[BLUE]: [22, 25, 29, 34, 40, 46, 50, 54, 58], [RED]: [14, 17, 21, 26, 32, 38, 53, 59, 66]};
    const dials = [[-28, 1, 1], [-24, 2, 2], [-20, 4, 3], [-14, 5, 4], [-8, 7, 5], [-4, 9, 6], [0, 10, 7], [4, 12, 8], [8, 13, 9]];
    const ids = await loadFixtureSeats(request, 'finale-rich-2p', arranged((save) => {
      seatOf(save, BLUE).victoryPointsByGeneration = lead[BLUE];
      seatOf(save, RED).victoryPointsByGeneration = lead[RED];
      save.globalsPerGeneration = dials.map(([temperature, oxygen, oceans]) => ({temperature, oxygen, oceans}));
    }));
    await journeyToEndgame(page, request, ids, COUCH.query);
    await settledResults(page);
    expect((await wireOf(request, ids[0])).players.every((p) => (p.victoryPointsByGeneration ?? []).length >= 9), 'the premise: the score of every generation').toBe(true);

    // ── ① «ОБЗОР»: past the headline cards the cursor walks the quiet rail of observations.
    await openOverview(page, '.con-ovd');
    await expect(page.locator('.con-ovd__obs-row'), 'the premise: the rail holds observations').not.toHaveCount(0);
    expect(await pressUntil(page, 'ArrowDown', async () => await page.locator('.con-ovd__obs-row--focused').count() > 0, {tries: 8, settleMs: 400}),
      'the cursor reaches the rail').toBe(true);
    await drawn(page, {'con-ovd__obs-row--focused': 'an observation under the cursor'});
    await rest(page, 'an observation under the cursor');

    // ── ② «ХРОНОЛОГИЯ»: ↓ jumps to the generation the lead changed in.
    await turnToSheet(page, '.con-ovt');
    expect(await pressUntil(page, 'ArrowDown', async () => await page.locator('.con-ovt__ro-badge--major').count() > 0, {tries: 5, settleMs: 700}),
      'the cursor reaches a turning point').toBe(true);
    await drawn(page, {
      'con-ovt__mark--hot': 'the mark of the generation under the cursor',
      'con-ovt__ro-badge--major': 'the badge of a turning point',
    });
    await rest(page, 'a turning point of the chronicle');
    expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-ovt__dossier').count() > 0, {tries: 2, settleMs: 1_200}), 'A opens the generation').toBe(true);
    await drawn(page, {'con-ovt__dcol': 'its columns', 'con-ovt__dparam': 'where the dials stood', 'con-ovt__dparam-name': '…each by name'});
    await rest(page, 'the dossier of a generation');
    await closeWith(page, 'Escape', '.con-ovt__dossier');

    // ── ③ «ПАРАМЕТРЫ»: the temperature was raised by no seat.
    await turnToSheet(page, '.con-ovp');
    expect(await pressUntil(page, 'ArrowDown', async () => await page.locator('.con-ovp__push-quiet').count() > 0, {tries: 4, settleMs: 600}),
      'the cursor reaches a track with no steps').toBe(true);
    await drawn(page, {'con-ovp__push-quiet': 'nobody pushed this track'});
    await rest(page, 'a track nobody moved');
  });

  test('the rematch of five: a vote already given waits for the rest', async ({page, request}) => {
    test.setTimeout(600_000);
    const ids = await fixtureTable(request, 'finale-rich-5p');
    await journeyToEndgame(page, request, ids, COUCH.query);
    await settledResults(page);
    // Another seat offers, the viewer accepts, three have not answered: the action is there, and it is not the viewer's any more.
    for (const [seat, action] of [[ids[1], 'offer'], [ids[0], 'accept']]) {
      const answer = await request.post(`/api/game/rematch?id=${seat}&action=${action}`);
      expect(answer.ok(), `«${action}» was taken (status ${answer.status()})`).toBeTruthy();
    }
    await expect(page.locator('.con-eg__action[data-eg-action="rematch-wait"]'), 'the premise: the viewer waits for the others').toHaveCount(1, {timeout: 30_000});
    await drawn(page, {'con-eg__action--disabled': 'an action that waits for others'});
    await rest(page, 'the results with a vote in the air');
  });

  test('the holdings of the bot among the cards that scored', async ({page, request}) => {
    test.setTimeout(600_000);
    // THE DIFFERENCE: it is the nineteenth generation — the last one the bot's clock allows, so the viewer's pass ends the game.
    const [viewer] = await loadFixtureSeats(request, 'bot-portfolio-dividends', arranged((save) => {
      save.generation = 19;
    }));
    await passAs(request, viewer);
    await expect.poll(async () => (await wireOf(request, viewer)).game.phase, {timeout: 60_000, message: 'the premise: the clock has ended the game'}).toBe('end');
    await openConsole(page, viewer, COUCH.query);
    await settledResults(page);
    await openOverview(page, '.con-ovc');
    await drawn(page, {'con-ovc__kind--split': 'a row that scored in two families'});
    // Tharsis Republic: its formula and the goals it reached.
    expect(await pressUntil(page, 'ArrowDown', async () => await page.locator('[data-ov-parts]').count() > 0, {tries: 12, settleMs: 400}), 'the cursor reaches a split row').toBe(true);
    await drawn(page, {
      'con-ovc__holding': 'the dividend of the holding',
      'con-ovc__impact-parts': 'its two families',
      'con-ovc__impact-part': '…each',
      'con-ovc__impact-part-vp': '…with its points',
    });
    await rest(page, 'a holding under the cursor');
    expect(await pressUntil(page, 'Enter', async () => await page.locator('[data-ov-holding-detail]').count() > 0, {tries: 2, settleMs: 1_500}), 'A opens it large').toBe(true);
    await drawn(page, {'con-ovc__holding--big': 'the ledger of the holding, large'});
    await rest(page, 'the ledger of a holding');
    await closeWith(page, 'Escape', '[data-ov-holding-detail]');

    // ── «ИГРОКИ»: the bot is a participant with groups of its own — its difficulty, its tracks, its economy in words.
    await turnToSheet(page, '.con-ovpl');
    expect(await pressUntil(page, 'ArrowRight', async () => await page.locator('.con-ovpl__diff').count() > 0, {tries: 4, settleMs: 700}), 'the ring turns to the bot').toBe(true);
    await drawn(page, {
      'con-ovpl__diff': 'its difficulty beside its corporation',
      'con-ovpl__track-pos': 'where its tracks stand',
      'con-ovpl__metric--solo': 'a measure no other seat has',
      'con-ovpl__mval--wide': '…with its value in words',
    });
    await rest(page, 'the bot among the players');
  });

  test('the finale of a campaign of six: more corporations than stand behind a face', async ({page, request}) => {
    test.setTimeout(600_000);
    const names = ['Alice', 'Bruno'];
    const lineages = [
      ['Ecoline', 'Mining Guild', 'Tharsis Republic', 'CrediCor', 'Interplanetary Cinematics'],
      ['Helion', 'Saturn Systems', 'Teractor', 'Thorgate', 'Inventrix'],
    ];
    const {id} = await createCampaign(request, {
      testMode: true,
      expansions: {
        corpera: true, promo: true, venus: true, colonies: true, prelude: true, prelude2: false, turmoil: false, community: false, ares: false,
        moon: false, pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false,
      },
    }, {missionCount: 6});
    // (Five missions committed by the dev door, each line grown by one corporation; the sixth deploys all five.)
    for (let mission = 0; mission < 5; mission++) {
      await devCommit(request, id, mission % 2 === 0 ? [0, 1] : [1, 0], {
        lineages: {0: lineages[0].slice(0, mission + 1), 1: lineages[1].slice(0, mission + 1)},
      });
    }
    await launchMission(request, id);
    const ids: Array<string> = [];
    for (const name of names) {
      const seat = (await campaignModelAs(request, id, name)).missions[5]?.yourPlayerId;
      expect(seat, `the premise: a seat of the finale for ${name}`).toBeTruthy();
      ids.push(String(seat));
    }
    await journeyToEndgame(page, request, ids, COUCH.query);
    await settledResults(page);
    await drawn(page, {'con-eg__charter-more': 'the corporations that do not fit behind the face, counted'});
    await rest(page, 'a line of five corporations');
  });
});
