import {test, expect, Page, APIRequestContext} from './consoleTest';
import {
  answerTableQuestions, bootFixture, bootFixtureSeats, cinematicBeat, closeZoomViewer, composerLoaded, fetchPlayerModel, FixtureName,
  focusInfoZone, loadFixtureSeats, NO_PAYMENT, openActionFocus, openBotScreenHub, openCardActions, openConsole, openHandPlayComposer,
  openInfoPlayedTable, openMandatoryAnnounce, openZoomViewer, placementState, press, pressUntil, pressUntilGone, pressUntilVisible,
  sendPlayerInput, settle, takeRevealCard, waitForBoardHome,
} from './consoleStart';
import {openColoniesSection} from './cardTradeDoor';
import {journeyToEndgame, waitWithFrames} from './consoleEndgameHarness';
import {sittingStep, waitSittingAtRest} from './parliamentDrive';

/**
 * THE RARE STATES, PART B — the colonies, the target step, the effects, the plays and the actions, MarsBot, the system plates.
 *
 * The map of the screens (2026-12-26) named the states a player can reach and no pass had drawn on the couch at rest. Each stand
 * walks to such a screen with the suite's own hands, says what must be seen there, and stands still: the screen census reads what
 * does not move.
 *
 * A TABLE HERE IS A FIXTURE AS IT IS, or a fixture with ONE declared arrangement (`arrange`): a card or two laid on a table, a
 * number of the seat's. Each arrangement says what it adds and why the state needs it. A card stands in ONE place — what goes to a
 * table or into a hand leaves every other place first (`takeOut`) — and the server is asked for the premise before a key is pressed:
 * a red then says «the table is wrong», never «the state is missing».
 */
const COUCH = {width: 1920, height: 1080};
const TV = '&consoleProfile=tv';

test.use({viewport: COUCH, deviceScaleFactor: 1});

// ── What a stand says, and how it stands ─────────────────────────────────────────────────────────────────────────────

/** Every state of the screen by its selector, with what it is. */
async function expectDrawn(page: Page, states: Readonly<Record<string, string>>, timeout = 20_000): Promise<void> {
  for (const [selector, what] of Object.entries(states)) {
    await expect(page.locator(selector).first(), what).toBeVisible({timeout});
  }
}

/** Rest, then the beat the census needs to call it a screen and read it. */
async function look(page: Page, what: string): Promise<void> {
  await settle(page, {timeoutMs: 12_000}).catch(() => undefined);
  await cinematicBeat(page, 1500, `${what} — the census reads a screen at rest`);
}

// ── The table: a fixture and its one arrangement ─────────────────────────────────────────────────────────────────────

type SavedSeat = {
  id: string, color: string, playedCards: Array<{name: string, resourceCount: number}>, cardsInHand: Array<string>,
  pendingInitialActions?: Array<string>,
  megaCredits: number, steel: number, plants: number, heat: number, colonyTradeOffset: number,
};
type SavedPile = {drawPile: Array<string>, discardPile: Array<string>};
type SavedGame = {
  players: Array<SavedSeat>, projectDeck: SavedPile, corporationDeck: SavedPile, temperature: number,
  colonies: Array<{name: string, trackPosition: number, colonies: Array<string>}>,
  gameOptions: {venusNextExtension?: boolean, expansions?: Record<string, boolean>},
  parliament?: {lobby: Array<string>, partyActionUses: Record<string, Record<string, number>>}, automa?: {corporation: string, holdings?: Array<string>},
};

/** The arrangement of a fixture, on the shape of the save it reads. */
const arranged = (difference: (game: SavedGame) => void) => (serialized: Record<string, unknown>): void => difference(serialized as unknown as SavedGame);

function seatOf(game: SavedGame, color: string): SavedSeat {
  const seat = game.players.find((p) => p.color === color);
  expect(seat, `the fixture seats ${color}`).toBeDefined();
  return seat!;
}

/** The card leaves every table, every hand and every pile. */
function takeOut(game: SavedGame, name: string): void {
  for (const seat of game.players) {
    seat.playedCards = seat.playedCards.filter((card) => card.name !== name);
    seat.cardsInHand = seat.cardsInHand.filter((card) => card !== name);
  }
  for (const deck of [game.projectDeck, game.corporationDeck]) {
    deck.drawPile = deck.drawPile.filter((card) => card !== name);
    deck.discardPile = deck.discardPile.filter((card) => card !== name);
  }
}

function layOnTable(game: SavedGame, color: string, name: string, resourceCount = 0): void {
  takeOut(game, name);
  seatOf(game, color).playedCards.push({name, resourceCount});
}

function putInHand(game: SavedGame, color: string, name: string): void {
  takeOut(game, name);
  seatOf(game, color).cardsInHand.push(name);
}

// ── The server: what it offers, and a move made over the API ─────────────────────────────────────────────────────────

/** Where the seat's menu offers this card — to be played (`projectCard`) or for its action (`card`); −1 where it does not. */
async function offeredAt(request: APIRequestContext, seat: string, type: 'projectCard' | 'card', card: string): Promise<number> {
  const menu = (await fetchPlayerModel(request, seat)).waitingFor;
  return (menu?.options ?? []).findIndex((option) => option.type === type && (option.cards ?? []).some((c) => c.name === card));
}

/** The premise of an arranged table: the server offers this very move. */
async function expectOffered(request: APIRequestContext, seat: string, type: 'projectCard' | 'card', card: string): Promise<void> {
  expect(await offeredAt(request, seat, type, card), `the table: the server offers «${card}»${type === 'card' ? '\'s action' : ' to be played'}`)
    .toBeGreaterThanOrEqual(0);
}

/** The card is played and paid in M€; what the server asks next is the caller's. */
async function playOverApi(request: APIRequestContext, seat: string, card: string): Promise<string | undefined> {
  await expectOffered(request, seat, 'projectCard', card);
  const index = await offeredAt(request, seat, 'projectCard', card);
  const price = (await fetchPlayerModel(request, seat)).waitingFor?.options?.[index].cards?.find((c) => c.name === card)?.calculatedCost ?? 0;
  const after = await sendPlayerInput(request, seat, {
    type: 'or', index, response: {type: 'projectCard', card, payment: {...NO_PAYMENT, megacredits: price}},
  });
  return after.waitingFor?.type;
}

/** The trade: the first way to pay the menu offers, and where the fleet goes (a colony's name, or the card that is its dock). */
async function tradeOverApi(request: APIRequestContext, seat: string, to: {colonyName: string} | {fleetDock: string}): Promise<string | undefined> {
  const menu = (await fetchPlayerModel(request, seat)).waitingFor;
  const index = (menu?.options ?? []).findIndex((option) => option.type === 'and' && (option.options ?? []).some((part) => part.type === 'colony'));
  expect(index, 'the table: the server offers the trade').toBeGreaterThanOrEqual(0);
  const after = await sendPlayerInput(request, seat, {
    type: 'or', index, response: {type: 'and', responses: [{type: 'or', index: 0, response: {type: 'option'}}, {type: 'colony', ...to}]},
  });
  return after.waitingFor?.type;
}

// ── The walks ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Which of `all` holds the cursor — its place and its name (two buttons of one card are two places). */
const cursorAmong = (page: Page, all: string, focused: string, name: string) => page.evaluate(([every, held, attribute]) => {
  const list = Array.from(document.querySelectorAll(every));
  const at = list.findIndex((el) => el.matches(held));
  return at < 0 ? '' : `${at}:${list[at].getAttribute(attribute) ?? ''}`;
}, [all, focused, name] as const);

/**
 * A walk over a grid until `hit`: along the row, at its edge a row on with the way turned, at the last row back up — each press is
 * read on the cursor before the next one is chosen.
 */
async function walkGrid(page: Page, hit: () => Promise<boolean>, where: () => Promise<string>, most = 40): Promise<boolean> {
  const moves = async (key: string): Promise<boolean> => {
    const from = await where();
    await press(page, key, 260);
    return expect.poll(where, {timeout: 1_500}).not.toBe(from).then(() => true, () => false);
  };
  let along = 'ArrowRight';
  let across = 'ArrowDown';
  for (let i = 0; i < most && !await hit(); i++) {
    if (await moves(along)) {
      continue;
    }
    along = along === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight';
    if (!await hit() && !await moves(across)) {
      across = across === 'ArrowDown' ? 'ArrowUp' : 'ArrowDown';
    }
  }
  return hit();
}

/** The colony grid (the section's, or the one a hand hosts): the cursor onto this tile. */
async function walkToColony(page: Page, name: string): Promise<void> {
  const where = () => cursorAmong(page, '[data-test^="con-colony-"]', '.con-colonies__slot--focused [data-test^="con-colony-"]', 'data-test');
  expect(await walkGrid(page, async () => (await where()).endsWith(`:con-colony-${name}`), where), `the cursor reached ${name} (at «${await where()}»)`).toBe(true);
}

/** «Колонии» → the tile → X: its dossier. */
async function openColonyDossier(page: Page, name: string): Promise<void> {
  await openColoniesSection(page);
  await settle(page);
  await walkToColony(page, name);
  await pressUntilVisible(page, 'KeyX', '.con-colinspect', {tries: 3, settleMs: 1500});
  await expect(page.locator('.con-colinspect'), 'X opens the dossier of the tile').toBeVisible();
}

/** «Колонии» → the tile → A: the stage of its trade. */
async function openTradeStage(page: Page, name: string): Promise<void> {
  await openColoniesSection(page);
  await settle(page);
  await walkToColony(page, name);
  expect(await pressUntilVisible(page, 'Enter', '.con-colfocus', {tries: 3, settleMs: 1200}), `A opens the trade with ${name}`).toBe(true);
  await settle(page);
}

const ACTION = '.con-cardactions .con-composer';
const PLAY = '.con-composer--play';

/** «Действия карт» → the card's available button → its composer. */
async function openActionOf(page: Page, card: string): Promise<void> {
  await openCardActions(page);
  await settle(page);
  const where = () => cursorAmong(page, '.con-cardactions__tile', '.con-cardactions__tile--focused', 'data-action-card');
  const held = page.locator(`.con-cardactions__tile--focused[data-action-card="${card}"][data-action-verdict="available"]`);
  expect(await walkGrid(page, async () => await held.count() > 0, where), `the cursor reached the action of «${card}» (at «${await where()}»)`).toBe(true);
  await openActionFocus(page);
  await composerLoaded(page);
  await settle(page);
}

/** A composer's cursor: ↓, then ↑ over its rows until `hit`; a group of variants that stand side by side is walked with →. */
async function walkRows(page: Page, hit: string, what: string): Promise<void> {
  const reached = async () => await page.locator(hit).count() > 0;
  const beside = page.locator('.con-composer__branches[data-variant-axis="row"] .con-vchoice__opt--focused');
  for (const key of ['ArrowDown', 'ArrowUp']) {
    for (let i = 0; i < 8 && !await reached(); i++) {
      for (let j = 0; j < 3 && await beside.count() > 0 && !await reached(); j++) {
        await press(page, 'ArrowRight', 220);
      }
      if (!await reached()) {
        await press(page, key, 220);
      }
    }
  }
  await expect(page.locator(hit).first(), `the cursor stands on ${what}`).toBeVisible();
}

const TARGET = '.con-ptsel';
const target = (page: Page) => cursorAmong(page, `${TARGET} .con-ptsel__slot`, '.con-ptsel__slot--focused', 'data-zoom-slot');

/** The unanswered target row → A → the target step. */
async function openTargetStep(page: Page): Promise<void> {
  await walkRows(page, `${ACTION} .con-composer__row--focused [data-composer-target-row][data-tgtrow-state="open"]`, 'an unanswered target row');
  await pressUntilVisible(page, 'Enter', TARGET, {tries: 3, settleMs: 900});
  await expect(page.locator(TARGET), 'the target step stands').toBeVisible();
  await settle(page);
}

/** The step's cursor onto a candidate — a refused one is a stop too. */
async function walkToTarget(page: Page, card: string): Promise<void> {
  expect(await walkGrid(page, async () => (await target(page)).includes(card), () => target(page), 24), `the cursor reached ${card} (at «${await target(page)}»)`).toBe(true);
}

/** A on the candidate under the cursor: the step answers and closes. */
async function takeTarget(page: Page): Promise<void> {
  expect(await pressUntilGone(page, 'Enter', TARGET, {tries: 3, settleMs: 900}), 'the step is answered and closed').toBe(true);
  await settle(page);
}

/** Y → the Information workspace of the seat. */
async function openInformation(page: Page): Promise<void> {
  expect(await pressUntilVisible(page, 'KeyY', '.con-info', {tries: 4, settleMs: 1100}), 'Y opens the Information workspace').toBe(true);
  await settle(page);
}

/** Information → «Эффекты». */
async function openEffects(page: Page): Promise<void> {
  await openInformation(page);
  expect(await focusInfoZone(page, 'effects'), 'the ring reaches the effects zone').toBe(true);
  expect(await pressUntilVisible(page, 'Enter', '.con-efx', {tries: 3, settleMs: 1100}), 'A opens the effects').toBe(true);
  await settle(page);
}

/** The explorer's cursor onto the tile `held` names, then A: the dossier of that effect. */
async function openEffect(page: Page, held: string, what: string): Promise<void> {
  const where = () => cursorAmong(page, '.con-efx__tile', '.con-efx__tile--focused', 'data-effect-key');
  expect(await walkGrid(page, async () => await page.locator(held).count() > 0, where), `the cursor reached ${what} (at «${await where()}»)`).toBe(true);
  expect(await pressUntilVisible(page, 'Enter', '.con-efx__stage', {tries: 3, settleMs: 900}), `A opens ${what}`).toBe(true);
}

/** RB until the bot's seat is on stage. */
async function toBotSeat(page: Page): Promise<void> {
  await openInformation(page);
  expect(await pressUntilVisible(page, 'KeyE', '.con-info__corp--bot', {tries: 5, settleMs: 900}), 'RB reaches the bot\'s seat').toBe(true);
  await settle(page);
}

// ── THE COLONIES ─────────────────────────────────────────────────────────────────────────────────────────────────────

test.describe('rare states · the colonies', () => {
  test('the dossier of a tile names the city laid on it, and its owner', async ({page, request}) => {
    test.setTimeout(240_000);
    // The play is made over the API: its landing has a spec of its own, and what is read here is the tile AFTER it.
    const [blue] = await loadFixtureSeats(request, 'nova-city');
    expect(await playOverApi(request, blue, 'Nova City'), 'the city asks for its colony tile').toBe('colony');
    await sendPlayerInput(request, blue, {type: 'colony', colonyName: 'Luna'});
    const luna = ((await fetchPlayerModel(request, blue)).game as unknown as {colonies: Array<{name: string, tiles?: Array<unknown>}>}).colonies.find((c) => c.name === 'Luna');
    expect(luna?.tiles, 'the server: the city lies on Luna').toHaveLength(1);

    await openConsole(page, blue, TV);
    await waitForBoardHome(page);
    await openColonyDossier(page, 'Luna');
    await expectDrawn(page, {
      '.con-colinspect__ontile[data-colony-on-tile]': 'the line of what lies on the tile',
      '.con-colinspect__ontile-label': 'its label',
      '.con-colinspect__ontile-glyph': 'the glyph of a city in space',
      '.con-colinspect__ontile-name': 'the city, by its card',
      '.con-colinspect__ontile-owner': 'whose it is',
    });
    await look(page, 'the dossier of Luna with a city on it');
  });

  test('the dossier of a full tile names the colony beyond its limit, and its berth stands admitted', async ({page, request}) => {
    test.setTimeout(240_000);
    const [blue] = await loadFixtureSeats(request, 'exclusive-colony');
    expect(await playOverApi(request, blue, 'Exclusive Colony'), 'the card asks where the colony goes').toBe('colony');
    await sendPlayerInput(request, blue, {type: 'colony', colonyName: 'Luna'});
    const luna = ((await fetchPlayerModel(request, blue)).game as unknown as {colonies: Array<{name: string, colonies: Array<string>}>}).colonies.find((c) => c.name === 'Luna');
    expect(luna?.colonies, 'the server: a fourth colony on Luna').toHaveLength(4);

    await openConsole(page, blue, TV);
    await waitForBoardHome(page);
    await openColonyDossier(page, 'Luna');
    await expectDrawn(page, {
      '.con-colinspect__ontile--overlimit[data-colony-over-limit]': 'the line of the colony beyond the limit',
      '.con-colinspect .con-colfocus__berth--admitted': 'the fourth berth, its limit passed',
    });
    await look(page, 'the dossier of Luna with four colonies');
  });

  test('a trade whose track may go a step up: the step, what it pays, and the answer already given', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: Trade Envoys (a step up before the trade — the offset is what its play writes on the seat), Martian Census (the one
    // holder of Pluto's data) and Pluto's marker on its fifth cell: a step up turns data into cards. A step between two cells that pay
    // the same goods is taken without a question — so never Luna, and never Pluto's first four.
    const [blue] = await loadFixtureSeats(request, 'hydro-greens', arranged((game) => {
      layOnTable(game, 'blue', 'Trade Envoys');
      layOnTable(game, 'blue', 'Martian Census', 1);
      seatOf(game, 'blue').colonyTradeOffset = 1;
      game.colonies.find((c) => c.name === 'Pluto Redux')!.trackPosition = 4;
    }));
    await openConsole(page, blue, TV);
    await waitForBoardHome(page);
    await openTradeStage(page, 'Pluto Redux');

    const row = '.con-colfocus__steprow--focused.con-colfocus__steprow--missing';
    expect(await pressUntilVisible(page, 'ArrowDown', row, {tries: 8, settleMs: 350}), 'the cursor reaches the step of the track').toBe(true);
    const list = '.con-colfocus__track-reward';
    expect(await pressUntilVisible(page, 'Enter', list, {tries: 3, settleMs: 700}), 'A opens the steps').toBe(true);
    await expectDrawn(page, {'.con-colfocus__track-rewardqty': 'what a step up pays: more than one card'});
    await look(page, 'the steps of the track');
    expect(await pressUntilGone(page, 'Enter', list, {tries: 3, settleMs: 700}), 'A takes the step').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.con-colfocus__option--chosen', {tries: 3, settleMs: 700}), 'the same row opened again').toBe(true);
    await expectDrawn(page, {
      '.con-colfocus__option--chosen': 'the step already chosen',
      '.con-colfocus__opt-check': 'its mark',
    });
    await look(page, 'the steps of the track with the answer given');
  });

  test('a trade paid with a mix of energy and steel: the step of the mix says where the income goes', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: Delta Works and 3 steel (a fee of 3 energy has more than one mix), and Martian Census — the ONE card that can hold
    // Pluto's data, so the income knows its card without a question.
    const [blue] = await loadFixtureSeats(request, 'hydro-greens', arranged((game) => {
      layOnTable(game, 'blue', 'Delta Works');
      layOnTable(game, 'blue', 'Martian Census', 1);
      seatOf(game, 'blue').steel = 3;
    }));
    const stock = (await fetchPlayerModel(request, blue)).thisPlayer as {energy: number, steel: number};
    expect([stock.energy, stock.steel], 'the table: 3 energy and 3 steel').toEqual([3, 3]);
    await openConsole(page, blue, TV);
    await waitForBoardHome(page);
    await openTradeStage(page, 'Pluto Redux');
    expect(await pressUntilVisible(page, 'KeyX', '.con-colfocus__mixstep', {tries: 3, settleMs: 1200}), 'X opens the mix of the fee').toBe(true);
    await expectDrawn(page, {
      '.con-colfocus__mixstep-ctx': 'what the trade has decided already',
      '.con-colfocus__mixstep-ctxlabel': 'its words',
      '.con-colfocus__mixstep-target': 'the card the income goes to',
    });
    await look(page, 'the mix of the fee with its card');
  });

  test('a track set to its end: the Redux Venus reads its fixed step and its levy', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: Io is the Redux Venus with its marker on the first cell (a traded tile with no colony stands there) — the one tile
    // whose first cell TAKES M€ and whose every trade raises Venus. The precedent: `console-exclusive-colony`, its Venus.
    const {playerId} = await bootFixtureSeats(page, request, 'colony-sponsors', {query: TV, arrange: arranged((game) => {
      const tile = game.colonies.find((c) => c.name === 'Io')!;
      tile.name = 'Venus Redux';
      tile.trackPosition = 0;
      game.gameOptions.venusNextExtension = true;
      if (game.gameOptions.expansions !== undefined) {
        game.gameOptions.expansions.venus = true;
      }
    })});
    await expectOffered(request, playerId, 'projectCard', 'Colony Sponsors');
    await openHandPlayComposer(page, 'Colony Sponsors');
    await settle(page);
    const grid = '.con-hand .con-colonies[data-colony-mode="pick"]';
    expect(await pressUntilVisible(page, 'Enter', grid, {tries: 3, settleMs: 2500}), 'the composer opens the colonies').toBe(true);
    await settle(page);
    await walkToColony(page, 'Venus Redux');
    expect(await pressUntilVisible(page, 'Enter', '.con-colfocus[data-colony-intent="track"]', {tries: 3, settleMs: 2000}), 'A opens the tile\'s stage').toBe(true);
    await expectDrawn(page, {
      '.con-colfocus__trackread-fixed': 'the step of Venus every trade here makes',
      '.con-colfocus__trackread-qty--levy': 'the M€ the first cell takes',
    });
    await look(page, 'the track of the Redux Venus before it is set to its end');
  });
});

// ── THE TARGET STEP ──────────────────────────────────────────────────────────────────────────────────────────────────

test.describe('rare states · the target step', () => {
  test('a mech for Mining Mechs: a choice of two productions — on the rail, in the dossier, in the answered row', async ({page, request}) => {
    test.setTimeout(300_000);
    // THE ARRANGEMENT: Mining Mechs with 1 mech — the holder whose mechs buy steel OR titanium PRODUCTION; no other card draws a choice on
    // the plate of production.
    const {playerId} = await bootFixtureSeats(page, request, 'spaceship-recycling', {query: TV, arrange: arranged((game) => layOnTable(game, 'blue', 'Mining Mechs', 1))});
    await expectOffered(request, playerId, 'card', 'Spaceship Recycling');
    await openActionOf(page, 'Spaceship Recycling');

    // The fighter's source first, then the variant «a mech», then the card it goes to.
    await openTargetStep(page);
    await walkToTarget(page, 'Formula Zero');
    await takeTarget(page);
    const mech = `${ACTION} .con-vchoice__opt--focused[data-branch-pos="1"]`;
    await walkRows(page, mech, 'the variant of the mech');
    await press(page, 'Enter', 500);
    await openTargetStep(page);
    await walkToTarget(page, 'Mining Mechs');
    await expectDrawn(page, {'.con-ptsel__rail .con-ptsel__imp-icon--production': 'the production the mechs buy, on the rail of the step'});
    await look(page, 'the target step on Mining Mechs');

    await openZoomViewer(page);
    await expectDrawn(page, {'[data-target-dossier] .con-tdossier__row-join': 'the «/» between the two productions of the dossier'});
    await look(page, 'Mining Mechs as a target');
    await closeZoomViewer(page);

    await takeTarget(page);
    await expectDrawn(page, {[`${ACTION} .con-composer__target .con-ptsel__imp-icon--production`]: 'the same production in the answered row'});
    await look(page, 'the row answered with Mining Mechs');
  });

  test('a refused candidate inspected: the dossier says why it cannot be taken', async ({page, request}) => {
    test.setTimeout(240_000);
    const playerId = await bootFixture(page, request, 'frontier-labs', {query: TV});
    await expectOffered(request, playerId, 'card', 'Frontier Labs');
    await openActionOf(page, 'Frontier Labs');
    await openTargetStep(page);
    await walkToTarget(page, 'Pets');
    await expect(page.locator('[data-ptsel-rail-blocked]'), 'Pets holds nothing: refused, and said').toBeVisible();
    await openZoomViewer(page);
    await expectDrawn(page, {
      '.con-tdossier--blocked': 'the dossier of a refused target',
      '.con-tdossier__blocked[data-target-dossier-blocked]': 'its reason, what it has and what is needed',
    });
    await look(page, 'the dossier of a refused target');
  });

  test('an attack that can hit the player\'s own card says so — on the rail and in the dossier', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: a rival's animal (Fish with 1). With nobody else to hit the player's own table is the ordinary target, and the
    // warning never stands.
    const {playerId} = await bootFixtureSeats(page, request, 'mu-research-colony', {query: TV, arrange: arranged((game) => layOnTable(game, 'red', 'Fish', 1))});
    await expectOffered(request, playerId, 'card', 'Predators');
    await openActionOf(page, 'Predators');
    await openTargetStep(page);
    // Another card's animal lands on Predators: «2 → 3». Its OWN goes and comes back: the gain goes on from what the removal left.
    const gains = page.locator('.con-composer__hero-side .con-composer__hero-chips');
    await walkToTarget(page, 'Birds');
    await expect(gains, 'an animal of another card').toContainText(/2\s*→\s*3/);
    await expectDrawn(page, {'.con-ptsel__railwarn': 'the rail warns: this is your own card'});
    await look(page, 'the target step on a card of one\'s own');
    await openZoomViewer(page);
    await expectDrawn(page, {'[data-target-dossier] .con-tdossier__warn': 'the dossier warns too'});
    await look(page, 'the dossier of a card of one\'s own under attack');
    expect(await pressUntilGone(page, 'Escape', '[data-target-dossier]', {tries: 3, settleMs: 900}), 'B closes the dossier').toBe(true);
    const self = page.locator('[data-ptsel-self]');
    expect(await walkGrid(page, async () => /--focused/.test(await self.getAttribute('class') ?? ''), () => target(page), 24), 'the cursor reached the acting card itself').toBe(true);
    await expect(gains, 'its own animal: taken and put back').toContainText(/1\s*→\s*2/);
    await expect(gains, 'nothing is promised over what the card holds').not.toContainText(/2\s*→\s*3/);
    await look(page, 'the attack pointed at the acting card itself');
  });
});

// ── THE EFFECTS ──────────────────────────────────────────────────────────────────────────────────────────────────────

test.describe('rare states · the effects', () => {
  test('two cards of the table ask about one play: the layer of effects gives their order', async ({page, request}) => {
    test.setTimeout(240_000);
    const playerId = await bootFixture(page, request, 'influential-discovery-askers', {query: TV});
    await expectOffered(request, playerId, 'projectCard', 'Influential Discovery');
    await openHandPlayComposer(page, 'Influential Discovery');
    await settle(page);
    await expect(page.locator(`${PLAY} .con-composer__row--reaction`), 'the table: Olympus Conference and Mars University both ask').toHaveCount(2);
    expect(await pressUntilVisible(page, 'KeyV', '[data-forecast-layer] .con-efx--forecast', {tries: 3, settleMs: 1100}), 'R3 opens the layer of effects').toBe(true);
    await expectDrawn(page, {
      '.con-efx__order': 'the band of the order',
      '.con-efx__order-label': 'its label',
      '.con-efx__order-steps': 'its steps',
      '.con-efx__order-step': 'a step',
      '.con-efx__order-text': 'what the step is',
      '.con-efx__order-arrow': 'the arrow to the next',
    });
    await look(page, 'the effects of a play in their order');
  });

  test('the second question of one card is asked after the play, inside the hand', async ({page, request}) => {
    test.setTimeout(300_000);
    // THE ARRANGEMENT: Olympus Conference holds 1 science. Research has two science tags: the first question is answered in the composer,
    // whether there is a second depends on that answer — so the server asks it live, and the hand hosts it.
    const {playerId} = await bootFixtureSeats(page, request, 'ceres-tech-market', {query: TV, arrange: arranged((game) => layOnTable(game, 'blue', 'Olympus Conference', 1))});
    await expectOffered(request, playerId, 'projectCard', 'Research');
    await openHandPlayComposer(page, 'Research');
    await settle(page);
    await answerTableQuestions(page, {'Olympus Conference': 'last'});
    await expect(page.locator(`${PLAY} .con-composer__cta--ready`), 'the play is ready').toBeVisible({timeout: 20_000});
    await settle(page);
    const played = async () => ((await fetchPlayerModel(request, playerId)).thisPlayer as {tableau: Array<{name: string}>}).tableau.some((c) => c.name === 'Research');
    expect(await pressUntil(page, 'Enter', played, {tries: 3, settleMs: 3000}), 'the server took the play').toBe(true);

    // What the play drew is taken card by card; the question follows it into the same zone.
    const asked = page.locator('.con-decision--embedded');
    const drawn = page.locator('.con-hand__outcome .con-reveal');
    for (let i = 0; i < 8 && await asked.count() === 0; i++) {
      await asked.or(drawn).first().waitFor({timeout: 60_000});
      if (await asked.count() === 0) {
        await takeRevealCard(page);
      }
    }
    await expectDrawn(page, {
      '.con-hand .con-decision--embedded': 'the question stands inside the hand',
      '.con-decision--embedded .con-decision__ask': 'the line of the question',
      '.con-decision--embedded .con-decision__title': 'its headline',
      '.con-decision--embedded .con-decision__trigger': 'why it is asked',
    }, 60_000);
    await look(page, 'a question of the table inside the hand');
  });

  test('Information · Effects: the fleet stands on the card that called it', async ({page, request}) => {
    test.setTimeout(240_000);
    const [blue] = await loadFixtureSeats(request, 'water-hauling');
    expect(await tradeOverApi(request, blue, {fleetDock: 'Water Hauling'}), 'the trade with the card asks for its ocean').toBe('space');
    const space = (await fetchPlayerModel(request, blue)).waitingFor?.spaces?.[0];
    await sendPlayerInput(request, blue, {type: 'space', spaceId: space});
    await openConsole(page, blue, TV);
    await waitForBoardHome(page);
    await openEffects(page);
    await expectDrawn(page, {
      '.con-efx__plate-state[data-efx-fleet-docked]': 'the state of the card: the fleet is docked until the next generation',
      '.con-efx__plate-state .con-efx__plate-ship': 'the ship itself',
    });
    await look(page, 'the effects with a fleet docked on a card');
  });

  test('a law that binds the seat right now: its dossier warns, and an action whose rating it refuses says so', async ({page, request}) => {
    test.setTimeout(300_000);
    // THE ARRANGEMENT: GHG Producing Bacteria with 2 microbes on the table of the first seat by rating — an action that raises the
    // temperature, whose TR the enacted veto refuses.
    const {playerId} = await bootFixtureSeats(page, request, 'parliament-unmi-veto-enacted', {query: TV, arrange: arranged((game) => layOnTable(game, 'red', 'GHG Producing Bacteria', 2))});
    expect(((await fetchPlayerModel(request, playerId)).thisPlayer as {color: string}).color, 'the table: the viewer is the seat the veto binds').toBe('red');
    await expectOffered(request, playerId, 'card', 'GHG Producing Bacteria');

    await openEffects(page);
    await openEffect(page, '.con-efx__group:has([data-efx-source^="law:"]) .con-efx__tile--focused', 'the effect of the law');
    await expectDrawn(page, {'.con-efx__stage .con-efx__rule-access--warn': 'the line that names the seats under the veto'});
    await look(page, 'the dossier of a law that binds the seat');

    expect(await pressUntilGone(page, 'Escape', '.con-info', {tries: 6, settleMs: 900}), 'B leaves the Information workspace').toBe(true);
    await openCardActions(page);
    await expectDrawn(page, {'.con-cardactions__tile[data-action-card="GHG Producing Bacteria"] .con-cardactions__tile-reason--veto': 'the action is offered, its rating is not'});
    await look(page, 'the actions with a rating refused by the law');
  });

  test('a family of effects this seat has none of: the filter is named, never a bare emptiness', async ({page, request}) => {
    test.setTimeout(240_000);
    // Blue's Olympus Conference answers a tag, red's Inventrix bends a rule: the family chosen on one seat hides everything on the other.
    await bootFixture(page, request, 'mu-olympus', {query: TV});
    await openEffects(page);
    // (A family is a chip that stands AFTER another: the first of them is «All», with the keys of the triggers before it.)
    const chosen = page.locator('.con-efx__chip + .con-efx__chip--active');
    expect(await pressUntil(page, 'Period', async () => await chosen.count() > 0, {tries: 3, settleMs: 500}), 'RT chooses a family').toBe(true);
    await settle(page);
    expect(await pressUntilVisible(page, 'KeyE', '.con-efx__empty', {tries: 2, settleMs: 1500}), 'RB: the next seat has none of it').toBe(true);
    await expectDrawn(page, {
      '.con-efx__empty': 'the empty grid',
      '.con-efx__empty-mark': 'its mark',
      '.con-efx__empty-title': 'its title',
      '.con-efx__empty-filters': 'the filter that hides the rest',
    });
    await look(page, 'the effects of a seat under another seat\'s filter');
  });

  test('what an effect has brought this game, colony by colony', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: Trade Envoys on blue's table, with the offset its play writes on the seat. The trade is made over the API and its step up
    // the track of Pluto comes by itself: the tally is the server's own record of it.
    const [blue] = await loadFixtureSeats(request, 'frontier-labs', arranged((game) => {
      layOnTable(game, 'blue', 'Trade Envoys');
      seatOf(game, 'blue').colonyTradeOffset = 1;
    }));
    await tradeOverApi(request, blue, {colonyName: 'Pluto Redux'});
    const pluto = ((await fetchPlayerModel(request, blue)).game as unknown as {colonies: Array<{name: string, visitor?: string}>}).colonies.find((c) => c.name === 'Pluto Redux');
    expect(pluto?.visitor, 'the server: the trade is made').toBeDefined();

    await openConsole(page, blue, TV);
    await waitForBoardHome(page);
    await openEffects(page);
    await openEffect(page, '.con-efx__tile--focused[data-effect-key^="Trade Envoys#"]', 'the effect of Trade Envoys');
    await expectDrawn(page, {
      '.con-efx__sum-breakdown': 'the tally by colony',
      '.con-efx__sum-brow': 'a row of it',
    });
    await look(page, 'the tally of an effect');
  });
});

// ── THE HAND AND THE PLAYS ───────────────────────────────────────────────────────────────────────────────────────────

test.describe('rare states · the hand and the plays', () => {
  test('a card a pick refuses, inspected: the viewer says why it cannot be chosen', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: Self-replicating Robots on the table — its action takes ONE Space or Building card of the hand, and the hand holds
    // Adaptation Technology, which is neither and has no condition of its own (a condition would be read by the panel of availability instead).
    const {playerId} = await bootFixtureSeats(page, request, 'effect-forecast', {query: TV, arrange: arranged((game) => layOnTable(game, 'blue', 'Self-replicating Robots'))});
    await expectOffered(request, playerId, 'card', 'Self-replicating Robots');
    await openActionOf(page, 'Self-replicating Robots');
    await walkRows(page, `${ACTION} .con-composer__row--focused.con-composer__row--missing`, 'the row of the card to choose');
    expect(await pressUntilVisible(page, 'Enter', '.con-hand', {tries: 3, settleMs: 1400}), 'A opens the hand to choose from').toBe(true);
    await page.locator('.con-hand:not(.con-hand--transit)').waitFor({state: 'visible', timeout: 20_000});
    await settle(page);
    // The picker opens on the suitable cards alone; LT brings the rest of the hand, refused.
    expect(await pressUntilVisible(page, 'Comma', '.con-hand__selectfilter--all', {tries: 3, settleMs: 900}), 'LT shows the whole hand').toBe(true);
    await settle(page);
    const held = () => cursorAmong(page, '.con-hand__slot[data-zoom-slot]', '.con-hand__slot--selected', 'data-zoom-slot');
    expect(await walkGrid(page, async () => (await held()).endsWith(':Adaptation Technology'), held), `the cursor reached the refused card (at «${await held()}»)`).toBe(true);
    await openZoomViewer(page);
    await expectDrawn(page, {
      '.con-zoom__reasons': 'the block of the reasons',
      '.con-zoom__reasons-head': 'its head',
      '.con-zoom__reason-list': 'their list',
      '.con-zoom__reason': 'a reason',
    });
    await look(page, 'a refused card of the hand in the viewer');
  });

  test('a hand of thirty-six in large cards: nine pages are a bar, no more a row of ticks', async ({page, request}) => {
    test.setTimeout(180_000);
    await page.addInitScript(() => window.localStorage.setItem('tm_console_album', 'large'));
    // THE ARRANGEMENT: the viewer's hand is filled off the draw pile to thirty-six — four large cards a page, and eight ticks are the spine's most.
    const {playerId} = await bootFixtureSeats(page, request, 'frontier-labs', {query: TV, arrange: arranged((game) => {
      const hand = seatOf(game, 'blue').cardsInHand;
      hand.push(...game.projectDeck.drawPile.splice(0, 36 - hand.length));
    })});
    const held = await fetchPlayerModel(request, playerId) as unknown as {cardsInHand: ReadonlyArray<unknown>};
    expect(held.cardsInHand.length, 'the table: thirty-six in the hand').toBe(36);
    await expect(async () => {
      if (await page.locator('.con-hand').count() === 0) {
        await press(page, 'Period', 600); // RT → the quick wheel
        await press(page, 'Enter', 1600); // its centre → the hand
      }
      await expect(page.locator('.con-hand:not(.con-hand--transit)'), 'the hand is open').toBeVisible({timeout: 3_000});
    }).toPass({timeout: 40_000});
    await expect(page.locator('.con-handdock__pager-seg'), 'no ticks at nine pages').toHaveCount(0);
    await expectDrawn(page, {'.con-handdock__pager-bar': 'the track of the pages', '.con-handdock__pager-bar-fill': 'how far the hand is turned'});
    await look(page, 'a hand of nine pages');
  });

  test('a discard under a tag: the picker counts the cards its filter hides', async ({page, request}) => {
    test.setTimeout(240_000);
    const playerId = await bootFixture(page, request, 'sponsored-academies', {query: TV});
    await expectOffered(request, playerId, 'projectCard', 'Sponsored Academies');
    await openHandPlayComposer(page, 'Sponsored Academies');
    await settle(page);
    await walkRows(page, `${PLAY} .con-composer__row--focused.con-composer__row--missing`, 'the row of the discard');
    expect(await pressUntilVisible(page, 'Enter', '.con-hand[data-flow="picking"]', {tries: 3, settleMs: 1400}), 'A opens the hand to discard from').toBe(true);
    await page.locator('.con-hand:not(.con-hand--transit)').waitFor({state: 'visible', timeout: 20_000});
    await settle(page);
    expect(await pressUntilVisible(page, 'ArrowUp', '[data-hand-filters-focused]', {tries: 4, settleMs: 500}), '↑ from the cards enters the tags').toBe(true);
    const chip = page.locator('.con-hand__filter--focused:not([data-hand-filter="all"]):not([data-hand-filter-count="0"])');
    expect(await pressUntil(page, 'ArrowRight', async () => await chip.count() > 0, {tries: 8, settleMs: 300}), '→ reaches a tag of the hand').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.con-hand__discard-hidden[data-hand-hidden-by-filter]', {tries: 2, settleMs: 1500}), 'A narrows the hand to it').toBe(true);
    await expectDrawn(page, {'.con-hand__discard-hidden': 'how many cards the filter hides'});
    await look(page, 'the discard under a tag');
  });

  test('Corporate Espionage beside Social Heating: the own advance names what it also pays', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: Social Heating on blue's table — the one card that pays for a step on the track, whoever makes it. (The fixture was
    // made for the replays of the unit lane and is not in the list of names of this one.)
    const {playerId} = await bootFixtureSeats(page, request, 'espionage-interactive-target' as FixtureName, {
      query: TV, arrange: arranged((game) => layOnTable(game, 'blue', 'Social Heating')),
    });
    await expectOffered(request, playerId, 'projectCard', 'Corporate Espionage');
    await openHandPlayComposer(page, 'Corporate Espionage');
    await expectDrawn(page, {[`${PLAY} .con-composer__esp-own .con-composer__esp-extra`]: 'the heat of Social Heating beside the own advance'});
    await look(page, 'the composer of Corporate Espionage');
  });

  test('a play that is a pass, with nothing left that would change anything: the quiet line', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: what a pass would leave is ONLY a conversion with no effect — 8 heat at the temperature's maximum. So no M€ for a trade,
    // no plants, no action on the table (Restricted Area goes to the discard), and what the Parliament gives is spent already: the free
    // delegate of the lobby and the action of the ruling Reds.
    const {playerId} = await bootFixtureSeats(page, request, 'red-appeasement', {query: TV, arrange: arranged((game) => {
      const blue = seatOf(game, 'blue');
      takeOut(game, 'Restricted Area');
      game.projectDeck.discardPile.push('Restricted Area');
      blue.megaCredits = 0;
      blue.plants = 0;
      blue.heat = 8;
      game.temperature = 8;
      game.parliament!.lobby = game.parliament!.lobby.filter((id) => id !== blue.id);
      game.parliament!.partyActionUses = {[blue.id]: {Reds: 1}};
    })});
    await expectOffered(request, playerId, 'projectCard', 'Red Appeasement');
    await openHandPlayComposer(page, 'Red Appeasement');
    await expect(page.locator(`${PLAY} [data-rescat="pass"]`), 'the composer says the play is a pass').toBeVisible();
    await expect(page.locator(`${PLAY} [data-pass-line]`), 'the table: nothing useful is left behind').toHaveCount(0);
    await expectDrawn(page, {[`${PLAY} .con-composer__rescat-passquiet[data-pass-quiet]`]: 'only actions with no effect remain'});
    await look(page, 'the composer of a play that passes');
  });

  test('Helion pays with heat a card that needs heat: the lane names what is kept', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: Local Heat Trapping in hand and 8 heat — the card keeps 5 for its own effect, 3 may pay for it.
    const {playerId} = await bootFixtureSeats(page, request, 'ma-claim-helion', {query: TV, arrange: arranged((game) => {
      putInHand(game, 'blue', 'Local Heat Trapping');
      seatOf(game, 'blue').heat = 8;
    })});
    await expectOffered(request, playerId, 'projectCard', 'Local Heat Trapping');
    await openHandPlayComposer(page, 'Local Heat Trapping');
    await expectDrawn(page, {
      [`${PLAY} .con-payrow--reserved[data-pay-unit="heat"]`]: 'the lane of heat with a part of it kept',
      [`${PLAY} .con-payrow__reserved`]: 'its word',
    });
    await look(page, 'the payment with a part of the heat kept');
  });

  test('Helion holds Stormcraft too: the lane of heat counts the floaters in and names the card they lie on', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: Stormcraft Incorporated beside Helion with 3 floaters (2 heat each), 8 heat, a card without a requirement in hand.
    const {playerId} = await bootFixtureSeats(page, request, 'ma-claim-helion', {query: TV, arrange: arranged((game) => {
      layOnTable(game, 'blue', 'Stormcraft Incorporated', 3);
      putInHand(game, 'blue', 'Acquired Company');
      seatOf(game, 'blue').heat = 8;
    })});
    await expectOffered(request, playerId, 'projectCard', 'Acquired Company');
    await openHandPlayComposer(page, 'Acquired Company');
    const lane = page.locator(`${PLAY} .con-payrow[data-pay-unit="heat"]`);
    await expectDrawn(page, {[`${PLAY} .con-payrow[data-pay-unit="heat"] [data-pay-source="Stormcraft Incorporated"]`]: 'the card whose floaters are counted in'});
    await expect(lane.locator('.con-payrow__after'), '8 heat and 3 floaters at 2 each').toHaveText('14');
    await look(page, 'the payment with heat and floaters in one lane');
    // …and while the lane pays: a change on the row, its dial beside the name.
    expect(await pressUntil(page, 'KeyE', async () => await lane.locator('.con-payrow__arrow').count() > 0, {tries: 4, settleMs: 400}), 'RB puts heat to the price').toBe(true);
    await look(page, 'the same lane at work');
  });

  test('the count shown on the board: the beat of what is not counted lights its line', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixture(page, request, 'composting-initiative', {query: TV});
    await openHandPlayComposer(page, 'Composting Initiative');
    await settle(page);
    expect(await pressUntilVisible(page, 'KeyC', '.con-root.con-root--board-peek', {tries: 3, settleMs: 1200}), 'L3 shows the count on the board').toBe(true);
    // The roll call goes round and round: the beat of the uncounted comes in its turn.
    await expectDrawn(page, {'[data-board-peek] .con-cwhy__excluded--lit': 'the uncounted tile, lit in its turn'}, 30_000);
    await look(page, 'the count on the board');
  });
});

// ── THE ACTIONS ──────────────────────────────────────────────────────────────────────────────────────────────────────

test.describe('rare states · the actions', () => {
  test('three answers of the table to one variant: two are drawn, the rest is a number', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: 6 data on Proteus (its action), Arctic Algae and Neptunian Power Consultants on the table — with the ruling Greens three
    // answers to one ocean. A variant draws two of them.
    const {playerId} = await bootFixtureSeats(page, request, 'proteus', {query: TV, arrange: arranged((game) => {
      seatOf(game, 'blue').playedCards.find((card) => card.name === 'Proteus')!.resourceCount = 6;
      layOnTable(game, 'blue', 'Arctic Algae');
      layOnTable(game, 'blue', 'Neptunian Power Consultants');
    })});
    await expectOffered(request, playerId, 'card', 'Proteus');
    await openActionOf(page, 'Proteus');
    await expectDrawn(page, {[`${ACTION} .con-forecast__vfx-more`]: 'the answers past the second, as a number'});
    await look(page, 'the variants of Proteus');
  });

  test('the actions narrowed to the available: the second button of a card stands alone and keeps its «or»', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: no plants — Electro Catapult's first way is blocked, its steel way stays. The filter hides the first button.
    const {playerId} = await bootFixtureSeats(page, request, 'price-fold-bot', {query: TV, arrange: arranged((game) => {
      seatOf(game, 'blue').plants = 0;
    })});
    await expectOffered(request, playerId, 'card', 'Electro Catapult');
    await openCardActions(page);
    await settle(page);
    const alone = '.con-cardactions__tile[data-action-card="Electro Catapult"] .con-cardactions__tile-or';
    expect(await pressUntilVisible(page, 'KeyE', alone, {tries: 3, settleMs: 700}), 'RB narrows the grid to the available').toBe(true);
    await expectDrawn(page, {[alone]: 'the word that says this button is an alternative'});
    await look(page, 'the available actions');
  });

  test('two corporations owe their first action: the plate counts them', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: Tharsis Republic beside Inventrix, its first action owed too — what Merger leaves to a seat that passed over both.
    const {playerId} = await bootFixtureSeats(page, request, 'first-action-owed-late', {query: TV, landing: 'prompt', arrange: arranged((game) => {
      layOnTable(game, 'blue', 'Tharsis Republic');
      seatOf(game, 'blue').pendingInitialActions = ['Inventrix', 'Tharsis Republic'];
    })});
    expect((await fetchPlayerModel(request, playerId)).waitingFor?.options, 'the table: two first actions, or the pass').toHaveLength(3);
    expect(await pressUntilVisible(page, 'Enter', '.con-composer--corpfirst', {tries: 4, settleMs: 1200}), 'A opens the plate').toBe(true);
    await expectDrawn(page, {'.con-composer--corpfirst .con-composer__corpfirst-pager': 'which of the corporations, and of how many'});
    await look(page, 'the first action of the first corporation of two');
  });
});

// ── «НОМЕРА КАРТ» ────────────────────────────────────────────────────────────────────────────────────────────────────

test('rare states · the card numbers on: the plate of a law and the source of its placement print the code', async ({page, request}) => {
  test.setTimeout(300_000);
  // The setting is read when the page boots — the settings screen has a spec of its own.
  await page.addInitScript(() => window.localStorage.setItem('tm_console_card_numbers', '1'));
  const playerId = await bootFixture(page, request, 'parliament-aquifer-enact', {query: TV, landing: 'prompt'});
  expect((await fetchPlayerModel(request, playerId)).waitingFor?.type, 'the table: the law asks which card is paid').toBe('card');
  expect(await openMandatoryAnnounce(page), 'A opens the sitting').toBe(true);
  await expect(page.locator('.con-sit'), 'the sitting stands').toBeVisible({timeout: 30_000});
  await settle(page, {timeoutMs: 20_000});

  // B lays the sitting aside: the plate that leads back names the law that asks.
  expect(await pressUntilVisible(page, 'Escape', '.con-mandatory', {tries: 3, settleMs: 1500}), 'B lays the sitting aside').toBe(true);
  await expectDrawn(page, {'.con-mandatory__src--resolution .con-mandatory__src-code': 'the code of the law on the plate'});
  await look(page, 'the plate of a law with its code');

  // Back, the animals are given, and the winner's ocean is placed on the board: its source is the same law.
  expect(await pressUntilVisible(page, 'Enter', '.con-sit', {tries: 3, settleMs: 2000}), 'A returns to the sitting').toBe(true);
  await waitSittingAtRest(page, 30_000);
  await expect(page.locator('.con-parl .con-cards__slot--focused'), 'the cursor stands on a card that can be paid').toBeVisible({timeout: 20_000});
  const answered = async () => (await fetchPlayerModel(request, playerId)).waitingFor?.type === 'space';
  expect(await pressUntil(page, 'Enter', answered, {tries: 3, settleMs: 3000}), 'the server took the card and asks for the ocean').toBe(true);
  await expect.poll(() => sittingStep(page), {timeout: 60_000, message: 'the page stops on the winner\'s tile'}).toBe('placement');
  expect(await pressUntil(page, 'Enter', async () => await placementState(page) !== 'none', {tries: 3, settleMs: 1500}), 'A goes to the board').toBe(true);
  await expectDrawn(page, {'.con-context .con-src__plate-code': 'the code of the law on the source of the placement'});
  await look(page, 'the placement asked by a law with its code');
});

// ── MARSBOT ──────────────────────────────────────────────────────────────────────────────────────────────────────────

test.describe('rare states · MarsBot', () => {
  test('a played event of the bot in the viewer: the plate names the table it lies on', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixture(page, request, 'info-dossier-rich', {query: TV});
    await toBotSeat(page);
    await openInfoPlayedTable(page);
    const events = '.con-info .con-played__family--focused[data-played-cat="events"]';
    expect(await pressUntilVisible(page, 'ArrowRight', events, {tries: 8, settleMs: 350}), 'the cursor reaches the pile of the events').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.con-played-cat', {tries: 3, settleMs: 1500}), 'A opens the pile').toBe(true);
    await expect(page.locator('.con-played-cat--framed'), 'the cards have landed').toBeVisible({timeout: 20_000});
    await look(page, 'the events of the bot');
    await openZoomViewer(page);
    await expectDrawn(page, {'.con-zoom__prov--bot': 'whose table the card lies on: the bot\'s'});
    await look(page, 'a card of the bot in the viewer');
  });

  test('the bot answers a raise of Venus: in the total of a trade, and in the row of a play', async ({page, request}) => {
    test.setTimeout(300_000);
    // THE ARRANGEMENT: the bot plays Aphrodite (2 M€ for each step of Venus, whoever raises it). Io is the Redux Venus with its marker on the
    // second cell — every trade there raises Venus, and that cell itself pays nothing and asks nothing. Blue holds Water to Venus.
    const {playerId} = await bootFixtureSeats(page, request, 'amazonis-planitia-marsbot', {query: TV, arrange: arranged((game) => {
      game.automa!.corporation = 'C28';
      const tile = game.colonies.find((c) => c.name === 'Io')!;
      tile.name = 'Venus Redux';
      tile.trackPosition = 1;
      putInHand(game, 'blue', 'Water to Venus');
    })});
    await expectOffered(request, playerId, 'projectCard', 'Water to Venus');
    await openTradeStage(page, 'Venus Redux');
    await expectDrawn(page, {'.con-colfocus [data-forecast-vfx] .con-forecast__chip--bot': 'the bot\'s answer beside the total of the trade'});
    await look(page, 'the trade that pays the bot');

    expect(await pressUntilGone(page, 'Escape', '.con-colonies', {tries: 5, settleMs: 1200}), 'B leaves the colonies').toBe(true);
    await openHandPlayComposer(page, 'Water to Venus');
    await expectDrawn(page, {[`${PLAY} [data-forecast-row] .con-forecast__chip--bot`]: 'the bot\'s answer in the row of effects'});
    await look(page, 'the composer of Water to Venus');
  });

  test('the bot has played its last card: its deck is an empty place', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixture(page, request, 'marsbot-random-set-ares-finale', {query: TV});
    await toBotSeat(page);
    await openBotScreenHub(page);
    await expect(page.locator('[data-bot-pile="action"] .con-botscr__count'), 'the table: no action cards left').toHaveText('0');
    await expectDrawn(page, {'.con-botscr__backs--empty': 'the place of a deck that has run out'});
    await look(page, 'the bot\'s screen with an empty deck');
  });

  test('the finale: a further corporation of the bot reads its dividend in short', async ({page, request}) => {
    test.setTimeout(600_000);
    // THE ARRANGEMENT: the bot holds two further corporations, as in a late mission of a campaign — EcoLine (its greeneries) and Tharsis Republic
    // (its cities); the fixture's bot owns two of each, so both pay.
    const ids = await loadFixtureSeats(request, 'finale-rich-bot', arranged((game) => {
      game.automa!.holdings = ['C02', 'C10'];
    }));
    await journeyToEndgame(page, request, ids, TV);
    await page.keyboard.press('KeyX');
    await waitWithFrames(page, async () => (await page.locator('.con-eg__actions').count()) > 0, 150_000, 'the settled results');
    expect(await pressUntilVisible(page, 'Enter', '.con-egov', {tries: 3, settleMs: 5000}), 'A opens the overview').toBe(true);
    expect(await pressUntilVisible(page, 'KeyE', '.con-ovc', {tries: 7, settleMs: 1500}), 'RB reaches the cards').toBe(true);
    await settle(page);
    expect(await pressUntilVisible(page, 'ArrowDown', '.con-ovc__holding[data-ov-holding]', {tries: 40, settleMs: 500}), 'the cursor reaches a corporation of the bot').toBe(true);
    await expectDrawn(page, {'.con-ovc__holding .con-divledger--concise': 'its dividend, in short'});
    await look(page, 'the overview of the cards on a corporation of the bot');
  });
});

// ── THE SYSTEM PLATES ────────────────────────────────────────────────────────────────────────────────────────────────

test.describe('rare states · the system plates', () => {
  test('two failures one after another: the plate says one more waits behind it', async ({page, request}) => {
    test.setTimeout(240_000);
    // The push channel is off: the poll asks every second, and is the second thing to fail.
    await bootFixture(page, request, 'mu-olympus', {query: `${TV}&realtime=0`});
    // THE WEATHER: the answer of the player is the first thing the network loses, and everything the page asks after it is lost too.
    let down = false;
    await page.route(/\/player\/input(-batch)?(\?|$)/, async (route) => {
      down = true;
      await route.abort('failed');
    });
    await page.route(/\/api\/waitingfor/, async (route) => {
      await (down ? route.abort('failed') : route.continue());
    });
    expect(await pressUntilVisible(page, 'Comma', '.con-quick [data-quick-id="pass"]', {tries: 4, settleMs: 900}), 'LT opens the wheel').toBe(true);
    expect(await pressUntilVisible(page, 'ArrowDown', '.con-confirm', {tries: 3, settleMs: 900}), '↓ asks to confirm the pass').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.con-alert', {tries: 3, settleMs: 2500}), 'the pass is lost, and the page says so').toBe(true);
    await expectDrawn(page, {'.con-alert .con-alert__queued': 'the number of the messages behind this one'}, 30_000);
    await look(page, 'a system message with another behind it');
  });

  test('one error many times over is one row of the journal, with its count', async ({page}) => {
    test.setTimeout(180_000);
    // The journal's record is the hub's own message, never an error thrown in the page: a planted throw is the gate's red.
    await page.addInitScript(() => {
      type Listener = (push: unknown) => void;
      const listeners: Array<Listener> = [];
      const status = {
        environment: 'box', release: 'terraforming-mars@e2e', appMode: 'host', sendingOff: '', consent: true, queued: 0, lastDeliveredAt: 0,
        lastError: '', limitedWhat: '', limitedReason: '', reportsDir: '',
      };
      const w = window as unknown as {__rareHub: Listener, __tmDiagTransport: unknown};
      w.__rareHub = (push) => listeners.forEach((listener) => listener(push));
      w.__tmDiagTransport = {
        invoke: (verb: string) => Promise.resolve(verb === 'journal' ? [] : verb === 'status' ? status : true),
        send: () => undefined,
        onPush: (listener: Listener) => {
          listeners.push(listener);
        },
      };
    });
    await page.goto(`/?console=1${TV}`);
    await page.waitForSelector('.cm-menu', {timeout: 60_000});
    await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 90_000});
    await page.evaluate(() => {
      const hub = (window as unknown as {__rareHub: (push: unknown) => void}).__rareHub;
      const at = Date.now();
      hub({kind: 'entry', entry: {
        id: 'main-rare-1', at, lastAt: at, kind: 'error', family: 'page-error', level: 'error', runtime: 'page', count: 3, build: 'e2e',
        title: 'an error said three times', text: 'an error said three times', delivery: {state: 'sent', eventId: 'd'.repeat(32)},
      }});
      hub({kind: 'open-journal'});
    });
    await expect(page.locator('.con-sys--diag'), 'the journal opens').toBeVisible({timeout: 20_000});
    await expectDrawn(page, {'.con-diag__row .con-diag__row-count': 'how many times it was said'});
    await look(page, 'the journal with a repeated error');
  });
});
