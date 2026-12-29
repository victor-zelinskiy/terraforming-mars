import {test, expect, Page, APIRequestContext} from './consoleTest';
import {readSettled} from './settledRead';
import {
  answerVenusSpread, bootFixture, bootFixtureSeats, cinematicBeat, composerLoaded, fetchPlayerModel, focusInfoZone, loadFixtureSeats, NO_PAYMENT,
  openActionFocus, openCardActions, openConsole, openHandPlayComposer, openInfoPlayedTable, openMandatoryAnnounce, openVenusStep, press, pressUntil,
  pressUntilGone, pressUntilVisible, sendPlayerInput, settle, stepKind, stepSubject, waitForBoardHome, waitPressable, waitStepDealSettled,
} from './consoleStart';
import {bidAs, campaignBase, campaignModelAs, createCampaign, devCommit, launchMission, seedIdentity} from './campaignFixtures';
import {openColoniesSection} from './cardTradeDoor';
import {drive, journeyToEndgame, openFinaleOnBoard, terraformed, waitWithFrames} from './consoleEndgameHarness';
import {focusDockCard} from './fleetDockDriver';
import {armWitness} from './witness';
import {enterSittingByPass, openParliament, passAs, sittingStage, sittingStep, waitSittingAtRest} from './parliamentDrive';

/**
 * THE RARE STATES, PART D — what the first three lists left: the states of the couch that no screen AT REST had drawn yet. Some stand on a table
 * somebody has to arrange, some while the server has not answered, and some only between two presses that every other walk makes in one breath.
 *
 * A TEST HERE IS A STAND: it opens a table, walks to the screen with the suite's own hands, says that the rare state is drawn — by its own class,
 * for a class is what the screen census reads — and stands still. The screens themselves are other specs' subject.
 *
 * A TABLE is a fixture as it is, or a fixture with ONE declared arrangement (`arrange`), said in a comment over it. A card stands in ONE place:
 * what goes to a table or into a hand leaves every other place first (`takeOut`). The premise is asked of the server before a key is pressed.
 */
const COUCH = {width: 1920, height: 1080};
const TV = '&consoleProfile=tv';

test.use({viewport: COUCH, deviceScaleFactor: 1});

/** The seats of a generated table, in its own order. */
const BLUE = 'p-player1-id';
const RED = 'p-player2-id';

// ── What a stand says, and how it stands ───────────────────────────────────────────────────────

/** Every state of the screen by its selector, with what it is. */
async function expectDrawn(page: Page, states: Readonly<Record<string, string>>, timeout = 20_000): Promise<void> {
  for (const [selector, what] of Object.entries(states)) {
    await expect(page.locator(selector).first(), what).toBeVisible({timeout});
  }
}

/**
 * Rest, then the beat the census needs to call it a screen and read it. (A screen already read is read again only after a press of a KEY or a motion:
 * a stand walks to its state with the keys, never with a click, and where a state comes with neither it presses a key the screen has no use for.)
 */
async function look(page: Page, what: string): Promise<void> {
  await settle(page, {timeoutMs: 12_000}).catch(() => undefined);
  await cinematicBeat(page, 1500, `${what} — the census reads a screen at rest`);
}

/** The question the server holds stands — by itself, or behind the plate that announces it. */
async function questionStands(page: Page, surface: string, what: string): Promise<void> {
  const up = page.locator(surface);
  const plate = page.locator('.con-mandatory');
  await expect.poll(async () => await up.count() > 0 || await plate.count() > 0, {timeout: 60_000, message: `${what}, or its plate`}).toBe(true);
  if (await up.count() === 0) {
    expect(await openMandatoryAnnounce(page), 'A on the plate opens the question').toBe(true);
  }
  await expect(up.first(), what).toBeVisible({timeout: 30_000});
}

/** THE SERVER TAKES ITS TIME: every answer the page sends from now on waits until the returned `go` is called. */
async function serverHolds(page: Page): Promise<() => void> {
  let go: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    go = resolve;
  });
  await page.route(/\/player\/input(-batch)?(\?|$)/, async (route) => {
    await held;
    await route.fallback();
  });
  return () => go();
}

// ── The table: a fixture and its one arrangement ───────────────────────────────────────────────

type SavedSeat = {
  id: string, color: string, playedCards: Array<{name: string, resourceCount: number, isDisabled?: boolean}>, cardsInHand: Array<string>,
  pendingInitialActions?: Array<string>, pickedCorporationCard?: string, canUseHeatAsMegaCredits: boolean,
  megaCredits: number, steel: number, titanium: number, energy: number, heat: number,
};
type SavedPile = {drawPile: Array<string>, discardPile: Array<string>};
type SavedGame = {
  first: string, players: Array<SavedSeat>, projectDeck: SavedPile, corporationDeck: SavedPile, venusScaleLevel: number,
  board: {spaces: Array<{spaceType: string, tile?: {tileType: number}}>},
  colonies: Array<{name: string, colonies: Array<string>}>,
  parliament: {slots: Array<{votes: Array<{owner: string, seq: number}>}>, lobby: Array<string>},
  automa?: {corporation?: string},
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

/** The nine oceans lie on the board. */
function layEveryOcean(game: SavedGame): void {
  const cells = game.board.spaces.filter((space) => space.spaceType === 'ocean' && space.tile === undefined).slice(0, 9);
  expect(cells.length, 'the board has nine free cells of water').toBe(9);
  for (const cell of cells) {
    cell.tile = {tileType: 1};
  }
}

// ── What the server says ───────────────────────────────────────────────────────────────────────

type WireOption = {type?: string, title?: string | {message: string}, cards?: Array<{name: string, calculatedCost?: number}>};
type Wire = {
  thisPlayer: {color: string, megacredits: number, tableau: Array<{name: string, resources?: number}>},
  waitingFor?: WireOption & {options?: Array<WireOption>, max?: number, promptId?: string},
  game: {
    phase: string, venusScaleLevel: number,
    colonies: Array<{name: string, colonies: Array<string>}>,
    automa?: {corporation?: unknown},
    parliament?: {phase?: {winner?: {player?: string}, outcomes?: Array<{player?: string, part?: string, kind: string, colony?: string}>}},
  },
};
const wireOf = async (request: APIRequestContext, seat: string): Promise<Wire> => await fetchPlayerModel(request, seat) as unknown as Wire;
/** The question that stands before a seat, by its kind ('' — none). */
const askedOf = async (request: APIRequestContext, seat: string): Promise<string> => (await wireOf(request, seat)).waitingFor?.type ?? '';
const titleOf = (option: WireOption): string => typeof option.title === 'string' ? option.title : option.title?.message ?? '';

/** A card of the menu (a project of the hand, or a standard one) is played over the API, paid in M€. What the server asks next is the caller's. */
async function playOverApi(request: APIRequestContext, seat: string, card: string | RegExp): Promise<string> {
  const options = (await wireOf(request, seat)).waitingFor?.options ?? [];
  const named = (name: string) => typeof card === 'string' ? name === card : card.test(name);
  const index = options.findIndex((option) => option.type === 'projectCard' && (option.cards ?? []).some((c) => named(c.name)));
  expect(index, `the table: the server offers ${String(card)}`).toBeGreaterThanOrEqual(0);
  const offered = options[index].cards!.find((c) => named(c.name))!;
  await sendPlayerInput(request, seat, {
    type: 'or', index, response: {type: 'projectCard', card: offered.name, payment: {...NO_PAYMENT, megacredits: offered.calculatedCost ?? 0}},
  } as never);
  return askedOf(request, seat);
}

/** The seat ends its turn over the API. */
async function endTurnAs(request: APIRequestContext, seat: string): Promise<void> {
  const menu = (await wireOf(request, seat)).waitingFor;
  const index = (menu?.options ?? []).findIndex((option) => /^End Turn/i.test(titleOf(option).trim()));
  expect(index, 'the table: the seat may end its turn').toBeGreaterThanOrEqual(0);
  await sendPlayerInput(request, seat, {type: 'or', index, response: {type: 'option'}, promptId: menu?.promptId} as never);
}

// ── The walks ──────────────────────────────────────────────────────────────────────────────────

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

/** The colony grid (the section's, or the one a workspace hosts): the cursor onto this tile. */
async function walkToColony(page: Page, name: string): Promise<void> {
  const where = () => cursorAmong(page, '[data-test^="con-colony-"]', '.con-colonies__slot--focused [data-test^="con-colony-"]', 'data-test');
  expect(await walkGrid(page, async () => (await where()).endsWith(`:con-colony-${name}`), where), `the cursor reached ${name} (at «${await where()}»)`).toBe(true);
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

/** The stage of a colony, or of a dock: its unanswered «which card» → the step → the card `named` takes it. */
async function chooseReceiver(page: Page, stage: string, named: string): Promise<void> {
  const missing = page.locator(`${stage} .con-colfocus__steprow--focused.con-colfocus__steprow--missing`);
  expect(await pressUntil(page, 'ArrowDown', async () => await missing.count() > 0, {tries: 8, settleMs: 400}), 'the cursor reaches the row of the receiver').toBe(true);
  const step = `${stage} .con-colfocus__targetstage`;
  expect(await pressUntilVisible(page, 'Enter', step, {tries: 3, settleMs: 900}), 'A opens the receivers').toBe(true);
  await settle(page);
  // THE CARDS ARE THE STEP: sized by the plate they stand on, not by the lower one the step was opened from.
  const share = await readSettled(page, () => page.evaluate(([zone, plate]) => {
    const tall = (el: Element | null) => el?.getBoundingClientRect().height ?? 0;
    return Math.round(100 * Math.max(...Array.from(document.querySelectorAll(`${zone} .con-ptsel__slot .pcard`)).map(tall)) / Math.max(1, tall(document.querySelector(plate))));
  }, [step, `${stage} .con-colfocus__surface`]));
  expect(share, 'a card one picks takes half the plate\'s height, %').toBeGreaterThanOrEqual(50);
  const where = () => cursorAmong(page, `${step} .con-ptsel__slot`, '.con-ptsel__slot--focused', 'data-zoom-slot');
  expect(await walkGrid(page, async () => (await where()).includes(named), where, 16), `the cursor reached «${named}» (at «${await where()}»)`).toBe(true);
  expect(await pressUntilGone(page, 'Enter', step, {tries: 3, settleMs: 900}), `A gives it to «${named}»`).toBe(true);
  await settle(page);
}

/** Y → the Information workspace of the seat. */
async function openInformation(page: Page): Promise<void> {
  expect(await pressUntilVisible(page, 'KeyY', '.con-info', {tries: 4, settleMs: 1100}), 'Y opens the Information workspace').toBe(true);
  await settle(page);
}

// ── THE DIAGNOSTICS AND THE SYSTEM ─────────────────────────────────────────────────────────────

/** The hub of the desktop as the page knows it: it answers nothing of its own, and the stand speaks for it (`tellHub`). */
async function installHub(page: Page): Promise<void> {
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
}
const tellHub = (page: Page, push: Record<string, unknown>) =>
  page.evaluate((said) => (window as unknown as {__rareHub: (push: unknown) => void}).__rareHub(said), push);

/** RB until the tab `id` of the journal stands. */
async function journalTab(page: Page, id: string): Promise<void> {
  const tab = page.locator(`[data-diag-tab="${id}"].con-set__tab--current`);
  expect(await pressUntil(page, 'KeyE', async () => await tab.count() > 0, {tries: 8, settleMs: 700}), `RB reaches the tab «${id}»`).toBe(true);
}

/** The record of `family` under the cursor (↓), opened with A. */
async function openRecord(page: Page, family: string): Promise<void> {
  await expect(page.locator(`[data-diag-row="${family}"]`).first(), 'the record is in the list').toBeVisible({timeout: 15_000});
  const held = page.locator(`.con-diag__row--cursor[data-diag-row="${family}"]`);
  expect(await pressUntil(page, 'ArrowDown', async () => await held.count() > 0, {tries: 8, settleMs: 400}), 'the cursor stands on the record').toBe(true);
  expect(await pressUntilVisible(page, 'Enter', '.con-diagentry', {tries: 2, settleMs: 2_500}), 'A opens it').toBe(true);
}

async function bareMenu(page: Page): Promise<void> {
  await page.goto(`/?console=1${TV}`);
  await page.waitForSelector('.cm-menu', {timeout: 60_000});
  await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 90_000});
}

test.describe('rare states · the diagnostics and the system', () => {
  test('the journal: a tab with nothing in it, a record with its stack, and a wait that is no problem', async ({page}) => {
    test.setTimeout(180_000);
    // (The records are the hub's own messages, never an error thrown in the page: a planted throw is the gate's red.)
    await installHub(page);
    await bareMenu(page);
    await tellHub(page, {kind: 'open-journal'});
    await expect(page.locator('.con-sys--diag'), 'the journal opens').toBeVisible({timeout: 20_000});
    await settle(page);
    // (The page itself may have noted a slow frame of its boot: the tab of the errors is the one nobody wrote to.)
    await journalTab(page, 'errors');
    await expectDrawn(page, {
      '.con-diag__empty': 'the place of a list with nothing in it',
      '.con-diag__empty-mark': 'its mark',
      '.con-diag__empty-title': 'what it says',
      '.con-diag__empty-body': '…and what to do if something did go wrong',
    });
    await look(page, 'the empty tab of the journal');

    // A record with a stack: the message first, our own frames read, a library's stepped back. (Files with no address: nothing is fetched for them.)
    const at = Date.now();
    await tellHub(page, {kind: 'entry', entry: {
      id: 'main-rare-stack', at, lastAt: at, kind: 'error', family: 'page-error', level: 'error', runtime: 'page', count: 1, build: 'e2e',
      title: 'TypeError: the hand has no cards', text: 'TypeError: the hand has no cards',
      stack: [
        'TypeError: the hand has no cards',
        '    at openHand (src/client/console/handDock.ts:210:17)',
        '    at callWithErrorHandling (node_modules/vue/runtime.mjs:90:5)',
        '    at onPress (src/client/console/shell/padRouterController.ts:412:9)',
      ].join('\n'),
      delivery: {state: 'sent', eventId: 'd'.repeat(32)},
    }});
    await openRecord(page, 'page-error');
    await expectDrawn(page, {
      '.con-diagentry__message': 'the message of the error',
      '.con-diagentry__frame': 'a frame of the stack',
      '.con-diagentry__frame-fn': '…its function',
      '.con-diagentry__frame-at': '…and its place',
      '.con-diagentry__frame--lib': 'a frame of a library',
    });
    await look(page, 'a record with its stack');
    expect(await pressUntilGone(page, 'Escape', '.con-diagentry', {tries: 2, settleMs: 2_500}), 'B leads back to the list').toBe(true);

    // A wait that reached the ceiling it declared: information, never a problem.
    await tellHub(page, {kind: 'entry', entry: {
      id: 'page-rare-planned', at, lastAt: at, kind: 'stall', family: 'wait-graph', level: 'warn', runtime: 'page', count: 1, build: 'e2e',
      title: 'ceiling remote-placement:watchable-board (consoleRemotePlacement)',
      text: '[wait-graph] ceiling remote-placement:watchable-board (consoleRemotePlacement) — the wait ended (planned: the viewer keeps the board covered)',
      cause: {cls: 'wait-graph/ceiling/remote-placement:watchable-board', shape: 'wait-graph/ceiling', tier: 'planned', dims: {}},
      delivery: {state: 'held', reason: 'policy'},
    }});
    await journalTab(page, 'info');
    await openRecord(page, 'wait-graph');
    await expectDrawn(page, {'.con-diagentry__fact--prose': 'why it is not a problem, in words'});
    await look(page, 'a record that is no problem');
  });

  test('the developer\'s notice says how a stall ended', async ({page}) => {
    test.setTimeout(150_000);
    await installHub(page);
    await page.addInitScript(() => window.localStorage.setItem('tm_diag_dev_notices', 'all'));
    await bareMenu(page);
    await settle(page);
    const at = Date.now();
    await tellHub(page, {kind: 'entry', entry: {
      id: 'main-rare-stall', at, lastAt: at + 3000, kind: 'stall', family: 'liveness', level: 'warn', runtime: 'page', count: 1, build: 'e2e',
      title: 'stall (unserved): 10s without progress', text: '[liveness] stall (unserved): 10s without progress\n[liveness] recovered after 13s, 2 rung(s) run',
      episode: {state: 'healed', durationMs: 13_000, lines: 2, steps: ['rung 0: presentation stories degraded']},
      delivery: {state: 'sent', eventId: 'c'.repeat(32)},
    }});
    // (The plate stands nine seconds, then folds into its chip.)
    await expectDrawn(page, {'.con-devnote__plate .con-devnote__outcome': 'how the episode ended, on the plate of the notice'});
    await cinematicBeat(page, 2000, 'the notice stands for nine seconds — the census reads a screen at rest');
  });

  test('leaving the game: the question in the system menu', async ({page, request}) => {
    test.setTimeout(180_000);
    await bootFixture(page, request, 'journal-chips', {query: TV});
    // (M is the menu's toggle: it is pressed again only while the menu does not stand.)
    expect(await pressUntilVisible(page, 'KeyM', '.con-sys--menu', {tries: 4, settleMs: 1500}), 'the system menu opens').toBe(true);
    await settle(page);
    const exit = page.locator('.con-sysact__plate--exit.con-sysact__plate--cursor');
    expect(await pressUntil(page, 'ArrowDown', async () => await exit.count() > 0, {tries: 8, settleMs: 350}), 'the cursor reaches the exit').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.con-sysconfirm', {tries: 1, settleMs: 3_000}), 'A asks to be sure').toBe(true);
    await expectDrawn(page, {
      '.con-sys__crumb-tail': 'the crumb gains the stage of the exit',
      '.con-sysconfirm__body': 'the question',
      '.con-sysconfirm__note': 'what is kept',
      '.con-sys__hint--danger': 'the verb that leaves',
    });
    await look(page, 'the question of leaving');
    expect(await pressUntilGone(page, 'Escape', '.con-sysconfirm', {tries: 3, settleMs: 700}), 'B takes the question back').toBe(true);
  });
});

// ── THE MAIN MENU ──────────────────────────────────────────────────────────────────────────────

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

test.describe('rare states · the lists of the main menu', () => {
  test('my games of the desktop: nothing to play, and the answer stands beside the tool', async ({page}) => {
    test.setTimeout(150_000);
    // The bridge a desktop shell in host mode gives the page (`console-menu-rooms.spec.ts` · `localNetwork`): only there the list has a tool of its own.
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
    await page.route('**/api/games/joinable*', (route) => route.fulfill({status: 200, contentType: 'application/json', body: '[]'}));
    await mainMenu(page, 'Zoya');
    await menuItemAt(page, 'games');
    expect(await pressUntilVisible(page, 'Enter', '[data-lobby-screen="games"]', {tries: 3, settleMs: 900}), 'the list of the games').toBe(true);
    await expectDrawn(page, {
      '.cm-lcard--statement': 'the answer to «how many games have I»',
      '.cm-lcard__statement-glyph': 'its glyph',
      '.cm-gamelist__empty--inline': '…in the row of the cards',
    }, 60_000);
    await look(page, 'a list of the games with nothing in it');
  });

  test('my campaigns: the one that still goes on is deleted with a warning, the finished one crowns its champion', async ({page, request}) => {
    test.setTimeout(180_000);
    const {id: over} = await createCampaign(request);
    await launchMission(request, over);
    for (const places of [[0, 1], [0, 1], [0, 1], [1, 0]]) {
      await devCommit(request, over, places);
    }
    const {id: running} = await createCampaign(request);
    await mainMenu(page, 'Alice');
    await menuItemAt(page, 'campaigns');
    const card = (id: string) => page.locator(`.cm-camp[data-lobby-key="${id}"]`);
    await pressUntilVisible(page, 'Enter', '.cm-lcard.cm-camp', {settleMs: 900});
    await expect(card(running), 'the campaign that goes on is listed').toBeVisible({timeout: 60_000});
    await settle(page);
    // (The cursor follows the pointer.)
    await card(running).hover();
    expect(await pressUntilVisible(page, 'KeyX', '.cm-overlay--nested', {tries: 2, settleMs: 900}), 'X asks before it deletes').toBe(true);
    await expectDrawn(page, {'.cm-camp__warn': 'the campaign has not ended: the louder warning'});
    await look(page, 'the question over a campaign that goes on');
    expect(await pressUntilGone(page, 'Escape', '.cm-overlay--nested', {tries: 3, settleMs: 700}), 'B keeps it').toBe(true);

    // L3 is the toggle of the two slices: one press, then the state.
    await press(page, 'KeyC', 600);
    await expect(card(over), 'the finished campaign is behind L3').toBeVisible({timeout: 30_000});
    await expectDrawn(page, {
      '.cm-camp--archived': 'a campaign that is over',
      '.cm-lcard__crown': 'the crown of its champion',
    });
    await look(page, 'the finished campaigns');
  });
});

// ── THE CAMPAIGN ───────────────────────────────────────────────────────────────────────────────

async function campaignOnTheCouch(page: Page, id: string, name: string): Promise<void> {
  await seedIdentity(page, name);
  await page.goto(`${campaignBase()}/campaign?id=${id}${TV}`);
  await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => undefined);
}

test.describe('rare states · the campaign', () => {
  test('the server refuses the campaign: the refusal stands with the way out of it', async ({page, request}) => {
    test.setTimeout(150_000);
    const {id} = await createCampaign(request);
    await page.route(/\/api\/campaign\?/, async (route) => {
      await (route.request().method() === 'GET' ? route.fulfill({status: 500, contentType: 'text/plain', body: 'the server is busy'}) : route.fallback());
    });
    await campaignOnTheCouch(page, id, 'Alice');
    await expectDrawn(page, {
      '.cmap__load--error': 'the refusal is said',
      '.cmap__retry': 'and A asks again',
    }, 60_000);
    await settle(page);
    // (The refusal takes the place of the waiting line with no motion and no press between them. An arrow does nothing on this screen.)
    await press(page, 'ArrowLeft', 300);
    await look(page, 'a campaign the server refused');
  });

  test('the tenders\' finale: the exchange of preludes stands on the deal, and a card is marked to go back', async ({page, request}) => {
    test.setTimeout(300_000);
    // `console-campaign-tenders.spec.ts`'s own table: two missions behind, the third launched. (Never the test mode: it empties the small deck. Both
    // commits name their grants: without them the dev door opens a real bidding, and the first seat wins a lot more.)
    const {id} = await createCampaign(request, {testMode: false, expansions: {
      corpera: true, promo: false, venus: false, colonies: false, prelude: true, prelude2: false, turmoil: false, community: false,
      ares: false, moon: false, pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false,
    }}, {rewardMode: 'tenders', missionCount: 3});
    await launchMission(request, id);
    await devCommit(request, id, [0, 1], {lineages: {0: ['Ecoline'], 1: ['Helion']}, tenders: {0: ['preludeReview'], 1: ['gamblePreludes']}});
    await launchMission(request, id);
    await devCommit(request, id, [0, 1], {lineages: {0: ['Ecoline', 'Mining Guild'], 1: ['Helion', 'Saturn Systems']}, tenders: {1: ['openCall']}});
    const {yourPlayerId: alice} = await launchMission(request, id);
    expect(alice, 'the creator\'s seat in the finale').toBeTruthy();

    await openConsole(page, alice!, TV);
    await waitPressable(page);
    const wizardStep = async () => stepKind(await stepSubject(page));
    for (let i = 0; i < 4 && await wizardStep() !== 'prelude'; i++) {
      await waitStepDealSettled(page);
      const at = await wizardStep();
      await press(page, 'Enter', 700);
      await pressUntil(page, 'Period', async () => await wizardStep() !== at, {tries: 4, settleMs: 1_400});
    }
    expect(await wizardStep(), 'the wizard stands on the preludes').toBe('prelude');
    await waitStepDealSettled(page);
    await expect(page.locator('[data-tender-dock]'), 'the premise: the page of the preludes has a tender to execute').toHaveAttribute('data-tender-dock-ready', '1', {timeout: 15_000});
    // L3 is the door's TOGGLE: one press, then the state.
    await press(page, 'KeyC', 600);
    await expect(page.locator('[data-tender-portfolio]'), 'L3 opens the tenders').toHaveClass(/con-tport--live/, {timeout: 15_000});
    const sheet = page.locator('[data-tender-sheet]');
    expect(await pressUntilVisible(page, 'Enter', '[data-tender-sheet]', {tries: 3, settleMs: 1_200}), 'A opens the sheet of the exchange').toBe(true);
    await expect(sheet).toHaveAttribute('data-tender-sheet-open', 'yes', {timeout: 15_000});
    expect(await pressUntilGone(page, 'Enter', '[data-tender-sheet]', {tries: 2, settleMs: 5_000}), 'A hands the screen to the marking').toBe(true);
    await expect(page.locator('[data-tender-plate-id="preludeReview"]'), 'the exchange stands on the page').toBeVisible({timeout: 15_000});
    await expectDrawn(page, {'.con-cards__slot--tender': 'every card of the deal is the tender\'s to mark'});
    await look(page, 'the exchange before a card is marked');
    expect(await pressUntilVisible(page, 'Enter', '.con-cards__slot--release', {tries: 1, settleMs: 2_500}), 'A marks the card under the cursor').toBe(true);
    await expectDrawn(page, {'.con-cards__slot--tender.con-cards__slot--release': 'the card that goes back to the deck'});
    await look(page, 'a prelude marked for the exchange');
  });

  test('the legacy before the finale: a tender of the threshold on its activation sheet', async ({page, request}) => {
    test.setTimeout(240_000);
    const {id} = await createCampaign(request, {}, {rewardMode: 'tenders', missionCount: 3});
    await launchMission(request, id);
    await devCommit(request, id, [0, 1], {tenders: {0: ['extendedLegacy'], 1: ['gamblePreludes']}});
    await launchMission(request, id);
    await devCommit(request, id, [0, 1], {tenders: {1: ['openCall']}, carryoverPending: true, carryover: {0: ['Ants', 'Birds', 'Fish'], 1: []}});
    await campaignOnTheCouch(page, id, 'Alice');
    // (The step rises by itself; its cards are dealt out of the seat's row — a card still in the air takes no press.)
    await page.waitForSelector('.con-carry .con-album', {timeout: 60_000});
    await expect(page.locator('.con-carry .con-album__slot--held')).toHaveCount(0, {timeout: 30_000});
    await settle(page);
    await expect(page.locator('.con-carry [data-carry-tender-door]'), 'the premise: a tender to execute on this step').toHaveAttribute('data-carry-tender-door-ready', '1');
    // L3 is the door's TOGGLE: one press, then the state.
    await press(page, 'KeyC', 600);
    await expect(page.locator('.con-carry [data-tender-portfolio].con-tport--live'), 'L3 opens the tenders').toBeVisible({timeout: 15_000});
    await settle(page);
    expect(await pressUntilVisible(page, 'Enter', '.con-carry .con-carry__sheet', {tries: 3, settleMs: 1_500}), 'A carries the certificate onto its sheet').toBe(true);
    await expect(page.locator('.con-carry [data-tender-sheet]')).toHaveAttribute('data-tender-sheet-open', 'yes', {timeout: 15_000});
    await expectDrawn(page, {'.con-carry__sheet': 'the sheet of a tender inside the step of the legacy'});
    await look(page, 'the activation sheet of the legacy');
  });

  test('the bidding is over: the lot nobody took is withdrawn', async ({page, request}) => {
    test.setTimeout(600_000);
    // The road of `console-campaign-bidding.spec.ts`: a real first mission of two seats, played to its end — two lots, one pick.
    const {id} = await createCampaign(request, {testMode: true}, {rewardMode: 'tenders'});
    const {yourPlayerId: alice} = await launchMission(request, id);
    const bruno = (await campaignModelAs(request, id, 'Bruno')).missions[0]?.yourPlayerId;
    expect([typeof alice, typeof bruno], 'both seats of the mission').toEqual(['string', 'string']);
    await journeyToEndgame(page, request, [alice!, bruno!], TV);
    await waitWithFrames(page, async () => await page.locator('[data-eg-bidding-scene] [data-bidding-stage]').count() > 0, 200_000, 'the bidding after the ceremony');
    await waitWithFrames(page, async () => await page.locator('.con-bidding--revealing').count() === 0, 60_000, 'the lots are on the table');
    await settle(page);
    const live = (await campaignModelAs(request, id, 'Alice')).bidding;
    expect(live?.offer, 'the premise: two lots').toHaveLength(2);
    if (live!.order[0] === 0) {
      expect(await pressUntilVisible(page, 'Enter', '[data-bidding-stage][data-bidding-done="yes"]', {tries: 2, settleMs: 6_000}), 'A takes the lot under the cursor').toBe(true);
    } else {
      await bidAs(request, id, bruno!, live!.offer[0].instance);
    }
    await expect(page.locator('[data-bidding-stage]'), 'the bidding closes').toHaveAttribute('data-bidding-done', 'yes', {timeout: 60_000});
    await expectDrawn(page, {'.con-bidding__slot--withdrawn': 'the lot nobody took'});
    await look(page, 'the closed bidding');
  });
});

// ── THE PARLIAMENT ─────────────────────────────────────────────────────────────────────────────

/** The vote panel over the bill the Parliament opens on. */
async function openVotePanel(page: Page): Promise<void> {
  await openParliament(page);
  expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-parl__vote.con-parl__vote--up').count() > 0, {tries: 4, settleMs: 1200}),
    'the vote panel opens').toBe(true);
}

test.describe('rare states · the Parliament', () => {
  test('a contest the neutral delegates won: its ocean is nobody\'s', async ({page, request}) => {
    test.setTimeout(420_000);
    // THE ARRANGEMENT: the only vote for Aquifer Contest is a neutral delegate's; blue's own is back in the lobby. Blue holds two cards for animals, so
    // the law asks it — and the line of the reward stands for as long as it chooses.
    const {playerId} = await bootFixtureSeats(page, request, 'parliament-aquifer-assembly', {query: TV, arrange: arranged((game) => {
      game.parliament.slots[0].votes = [{owner: 'NEUTRAL', seq: 1}];
      game.parliament.lobby = [BLUE, RED];
    })});
    await enterSittingByPass(page, request, playerId);
    await expect.poll(() => askedOf(request, playerId), {timeout: 60_000, message: 'the viewer is asked where its animals go'}).toBe('card');
    expect((await wireOf(request, playerId)).game.parliament?.phase?.winner?.player, 'the premise: nobody of the table won').toBe('neutral');
    await expect.poll(() => sittingStep(page), {timeout: 120_000, message: 'the pick stands inside the sitting'}).toBe('choice');
    await waitSittingAtRest(page, 60_000);
    await expectDrawn(page, {'.con-band .con-wreward--neutral': 'the part of a winner that is nobody'});
    await look(page, 'the reward of a neutral winner');
  });

  test('a contest with no ocean left: the winner\'s part is at its maximum, then it is skipped', async ({page, request}) => {
    test.setTimeout(420_000);
    // THE ARRANGEMENT: red leads the vote for Aquifer Contest and opens the sitting (it is the first player), and the nine oceans lie on Mars. Red is
    // paid before blue: while it chooses the ocean is still to come, and once it has chosen the ocean is a skip on the record.
    // (The door hands the seats back in the order of the generation: red's stands first now, and the page is the other's.)
    const [winner, playerId] = await loadFixtureSeats(request, 'parliament-aquifer-assembly', arranged((game) => {
      layEveryOcean(game);
      game.first = RED;
      game.parliament.slots[0].votes = [{owner: RED, seq: 1}];
      game.parliament.lobby = [BLUE];
    }));
    await openConsole(page, playerId, TV);
    await waitForBoardHome(page, 25);
    await enterSittingByPass(page, request, playerId);
    await expect.poll(() => askedOf(request, winner), {timeout: 60_000, message: 'the winner is asked where its animals go'}).toBe('card');
    await expectDrawn(page, {
      '.con-band .con-wreward__param--max': 'the parameter that cannot move',
      '.con-band .con-wreward__max': 'said in a word',
    }, 120_000);
    await expect(page.locator('.con-band .con-wreward [data-winner-caption]'), 'no ocean is left — nobody is named as the one who places it').toHaveCount(0);
    await waitSittingAtRest(page, 60_000);
    await look(page, 'the winner\'s ocean at the maximum');

    await sendPlayerInput(request, winner, {type: 'card', cards: ['Birds']});
    await expect.poll(() => askedOf(request, playerId), {timeout: 60_000, message: 'then the viewer is asked'}).toBe('card');
    const skipped = (await wireOf(request, playerId)).game.parliament?.phase?.outcomes?.find((o) => o.part === 'winner');
    expect(skipped?.kind, 'the premise: the winner\'s part is a skip on the record').toBe('skipped');
    await expectDrawn(page, {'.con-band .con-wreward--skipped': 'the winner\'s part that did not happen'}, 60_000);
    await waitSittingAtRest(page, 60_000);
    await look(page, 'the winner\'s ocean skipped');
  });

  test('Colonial Affairs: the ledger before the vote, and in the sitting while the rival takes its cards', async ({page, request}) => {
    test.setTimeout(420_000);
    // THE ARRANGEMENT: Miranda and Pluto are red's (blue keeps Luna and Titan), and blue has no card for the floaters of Titan. Nothing is asked of
    // blue — its ledger stands paid and skipped while red takes the cards of Miranda.
    const {playerId, seats} = await bootFixtureSeats(page, request, 'parliament-colonial-assembly', {query: TV, arrange: arranged((game) => {
      for (const tile of game.colonies.filter((c) => c.name === 'Miranda' || c.name === 'Pluto')) {
        tile.colonies = [RED];
      }
      for (const card of ['Atmo Collectors', 'Jovian Lanterns']) {
        takeOut(game, card);
        game.projectDeck.drawPile.unshift(card);
      }
    })});
    await openVotePanel(page);
    await expectDrawn(page, {'.con-parl__vote--up .con-cledger__row--pending': 'a colony the law would pay for'});
    await look(page, 'the ledger of the colonies at the vote');

    await enterSittingByPass(page, request, playerId);
    await expect.poll(() => askedOf(request, seats[1]), {timeout: 60_000, message: 'the rival is asked to take its cards'}).toBe('card');
    await expectDrawn(page, {
      '.con-sit .con-cledger__row--received': 'the colony that has paid',
      '.con-sit .con-cledger__row--skipped': 'the colony whose goods had nowhere to go',
    }, 120_000);
    await waitSittingAtRest(page, 60_000);
    await look(page, 'the ledger of the colonies in the sitting');
  });

  test('Colonial Affairs at the vote, for a seat without a colony', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: blue's cubes are off every tile.
    const {playerId} = await bootFixtureSeats(page, request, 'parliament-colonial-vote', {query: TV, arrange: arranged((game) => {
      for (const tile of game.colonies) {
        tile.colonies = tile.colonies.filter((owner) => owner !== BLUE);
      }
    })});
    const {game, thisPlayer} = await wireOf(request, playerId);
    expect(game.colonies.filter((c) => c.colonies.includes(thisPlayer.color)), 'the premise: not one colony').toEqual([]);
    await openVotePanel(page);
    await expectDrawn(page, {
      '.con-parl__vote--up .con-cledger--empty': 'a ledger with no colony in it',
      '.con-parl__vote--up .con-cledger__empty': 'said in words',
    });
    await look(page, 'the empty ledger of the colonies');
  });

  test('Unity Budget: the results name the track that stood at its end', async ({page, request}) => {
    test.setTimeout(420_000);
    // (The fixture's Io stands on its last cell before the law reads the tracks.)
    const {playerId} = await bootFixtureSeats(page, request, 'parliament-unity-assembly', {query: TV});
    // (The line of the reward is a beat: it is read while it plays, once its own ladder has settled.)
    const strip = await armWitness<{fit: string, cut: Array<string>} | null>(page, 'track-line', () => {
      const line = document.querySelector('.con-band__chip--tracks')?.closest<HTMLElement>('[data-parl-band-line]') ?? null;
      if (line === null) {
        return null;
      }
      const words = Array.from(line.querySelectorAll<HTMLElement>('.con-band__kicker, .con-band__text')).filter((word) => word.clientWidth > 0);
      return {fit: line.getAttribute('data-band-fit') ?? '', cut: words.filter((word) => word.scrollWidth > word.clientWidth + 1).map((word) => word.innerText)};
    }, {settled: true});
    await enterSittingByPass(page, request, playerId);
    await expect.poll(() => sittingStage(page), {timeout: 180_000, message: 'the walk reaches the results'}).toBe('results');
    const lines = (await strip.stop()).map((sample) => sample.v).filter((v): v is NonNullable<typeof v> => v !== null);
    expect(lines.length, 'the line of the tracks was said').toBeGreaterThan(0);
    expect(lines[lines.length - 1].cut, `no word of it ends in «…» (rung ${lines[lines.length - 1].fit})`).toEqual([]);
    await waitSittingAtRest(page, 60_000);
    await expect(page.locator('[data-sit-results]:not([data-sit-results-hidden])'), 'the results stand').toHaveCount(1, {timeout: 30_000});
    await expectDrawn(page, {'.con-sit .con-sit__track--max': 'a track that did not move'});
    await look(page, 'the results of Unity Budget');
  });
});

// ── THE COLONIES ───────────────────────────────────────────────────────────────────────────────

test.describe('rare states · the colonies', () => {
  test('three cubes of one seat beside a fourth: the owner\'s bonus closes its ranks', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: two of the three colonies on Luna are blue's. Exclusive Colony adds a fourth — its third — beyond the limit.
    const [blue] = await loadFixtureSeats(request, 'exclusive-colony', arranged((game) => {
      game.colonies.find((c) => c.name === 'Luna')!.colonies = [BLUE, BLUE, RED];
    }));
    expect(await playOverApi(request, blue, 'Exclusive Colony'), 'the card asks where the colony goes').toBe('colony');
    await sendPlayerInput(request, blue, {type: 'colony', colonyName: 'Luna'});
    const {game, thisPlayer} = await wireOf(request, blue);
    const cubes = game.colonies.find((c) => c.name === 'Luna')!.colonies;
    expect([cubes.length, cubes.filter((owner) => owner === thisPlayer.color).length], 'the server: four colonies, three of them blue\'s').toEqual([4, 3]);

    await openConsole(page, blue, TV);
    await waitForBoardHome(page);
    await openColoniesSection(page);
    await settle(page);
    await walkToColony(page, 'Luna');
    expect(await pressUntilVisible(page, 'KeyX', '.con-colinspect', {tries: 3, settleMs: 1500}), 'X opens the dossier of the tile').toBe(true);
    await expectDrawn(page, {'.con-colinspect .con-colfocus__ownerbonus--ranks': 'the bonus of three cubes in the room of three columns'});
    await look(page, 'the dossier of Luna with three cubes of one seat');
  });

  test('a dock whose reward cannot be given refuses the fleet', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: the nine oceans lie on Mars — Water Hauling has nothing to bring.
    await bootFixtureSeats(page, request, 'water-hauling', {query: TV, arrange: arranged(layEveryOcean)});
    await openColoniesSection(page);
    await settle(page);
    await focusDockCard(page, 'Water Hauling');
    await expectDrawn(page, {'.con-fleetdock-tile--blocked': 'a dock that is free and refuses'});
    await look(page, 'the dock without an ocean to bring');
  });

  test('a colony built on Titan: the card that receives stands in the rail while the server is asked', async ({page, request}) => {
    test.setTimeout(300_000);
    // (Three cards of blue's hold floaters: which of them receives is chosen before the press.)
    await bootFixtureSeats(page, request, 'reprocessing-plant-stormcraft', {query: TV});
    expect(await pressUntilVisible(page, 'Comma', '.con-quick', {tries: 4, settleMs: 900}), 'LT opens the wheel').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.con-stdp', {tries: 2, settleMs: 1500}), 'A opens the standard projects').toBe(true);
    await settle(page);
    const project = () => page.evaluate(() => document.querySelector('.con-stdp__card--focused .con-stdp__name')?.textContent ?? '');
    expect(await walkGrid(page, async () => /колони/i.test(await project()), project), `the cursor reached the colony (at «${await project()}»)`).toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.con-colonies', {tries: 2, settleMs: 4_000}), 'A opens the tiles').toBe(true);
    await settle(page);
    await walkToColony(page, 'Titan');
    expect(await pressUntilVisible(page, 'Enter', '.con-colfocus[data-colony-intent="build"]', {tries: 3, settleMs: 1500}), 'A opens the build').toBe(true);
    await settle(page);
    await chooseReceiver(page, '.con-colfocus', 'Dirigibles');

    const go = await serverHolds(page);
    expect(await pressUntilVisible(page, 'KeyX', '.con-colfocus--carding-rail', {tries: 2, settleMs: 3_000}), 'X builds, and the server is asked').toBe(true);
    await expectDrawn(page, {'.con-colfocus__cardland--rail': 'the card that will receive, in the column of the summary'});
    await cinematicBeat(page, 2500, 'the build waits for the server — the census reads a screen at rest');
    go();
    await expect(page.locator('.con-colfocus--carding-rail'), 'the floaters land, and the card lets the rail go').toHaveCount(0, {timeout: 60_000});
  });

  test('a fleet sent to a dock: the card that receives stands on the stage while the server is asked', async ({page, request}) => {
    test.setTimeout(300_000);
    await bootFixtureSeats(page, request, 'aurora-station', {query: TV});
    await openColoniesSection(page);
    await settle(page);
    await focusDockCard(page, 'Aurora Station');
    const stage = '.con-fleetdock[data-fleet-dock-stage="Aurora Station"]';
    expect(await pressUntilVisible(page, 'Enter', stage, {tries: 3, settleMs: 1500}), 'A opens the stage of the station').toBe(true);
    await settle(page);
    await chooseReceiver(page, stage, 'Floating Habs');
    // (Back onto the chosen way to pay: A on another would choose it.)
    const paying = page.locator(`${stage} .con-colfocus__payrow--focused.con-colfocus__payrow--chosen`);
    expect(await pressUntil(page, 'ArrowUp', async () => await paying.count() > 0, {tries: 6, settleMs: 400}), 'the cursor stands on the chosen way to pay').toBe(true);

    const go = await serverHolds(page);
    expect(await pressUntilVisible(page, 'KeyX', '.con-fleetdock--carding', {tries: 2, settleMs: 3_000}), 'X sends the fleet, and the server is asked').toBe(true);
    await expectDrawn(page, {'.con-fleetdock--carding .con-colfocus__cardland': 'the card that will receive'});
    await cinematicBeat(page, 2500, 'the trade waits for the server — the census reads a screen at rest');
    go();
    await expect(page.locator('.con-fleetdock--carding'), 'the floaters land, and the card leaves the stage').toHaveCount(0, {timeout: 60_000});
  });
});

// ── THE SHEETS OF A PLAY AND OF AN ACTION ──────────────────────────────────────────────────────

test.describe('rare states · the sheets', () => {
  test('the last step of Venus over one holder: the wild resource goes onto the only card, and the row reads it', async ({page, request}) => {
    test.setTimeout(300_000);
    await bootFixture(page, request, 'venus-bonus-final', {query: TV});
    await openActionOf(page, 'Venus Shuttles');
    expect(await openVenusStep(page), 'A enters the bonus').toBe(true);
    const inner = page.locator(`${ACTION} [data-venus-inner]`);
    await expect(inner, 'the step opens on the choice').toHaveAttribute('data-venus-focus-zone', 'wild');
    await expectDrawn(page, {'.con-wildstep__zone-title--quiet': 'what follows the choice is quiet until it is made'});
    await look(page, 'the choice of the wild resource');

    await press(page, 'Enter', 500);
    await expect(inner.locator('[data-venus-card="Dirigibles"][data-chosen]'), 'the only holder is the answer').toHaveCount(1);
    await expectDrawn(page, {
      '.con-wildstep__cards.con-wildstep__cards--door': 'the place of the card is a door',
      '.con-wildstep__card.con-wildstep__card--door.con-wildstep__card--chosen': 'the card chosen',
      '.con-wildstep__card-mini': 'its face in small',
      '.con-wildstep__card-body .con-wildstep__card-name': 'its name',
      '.con-wildstep__card-count .con-wildstep__card-icon': 'what it holds, and will',
      '.con-wildstep__sole': 'the only target says so',
    });
    await look(page, 'the only card of the wild resource');

    expect(await answerVenusSpread(page, 'steel', {wild: 'onCard'}), 'the rest of the bonus on steel').toBe(true);
    await expectDrawn(page, {
      [`${ACTION} .con-venusrow__chip--card`]: 'the row of the bonus, answered with a card',
      [`${ACTION} .con-venusrow__card`]: '…by its name',
    });
    await look(page, 'the bonus of Venus answered in its row');
  });

  test('the last step of Venus over fourteen holders: the door before a card is chosen, and after', async ({page, request}) => {
    test.setTimeout(300_000);
    await bootFixture(page, request, 'venus-bonus-final-crowd', {query: TV});
    await openActionOf(page, 'Venus Shuttles');
    expect(await openVenusStep(page), 'A enters the bonus').toBe(true);
    const inner = page.locator(`${ACTION} [data-venus-inner]`);
    const level = page.locator(`${ACTION} .con-venusstep`);
    await expect(inner).toHaveAttribute('data-venus-focus-zone', 'wild');
    // «On a card» with no card yet opens the pick at once; B is one level back, onto the door.
    await press(page, 'Enter', 600);
    await expect(level, 'the pick stands').toHaveAttribute('data-venus-level', 'pick', {timeout: 10_000});
    await settle(page);
    await press(page, 'Escape', 600);
    await expect(level, 'B leads back to the step').toHaveAttribute('data-venus-level', 'step', {timeout: 10_000});
    await expect(inner).toHaveAttribute('data-venus-focus-zone', 'card');
    await expectDrawn(page, {
      '.con-wildstep__card--door.con-wildstep__card--focused': 'the door under the cursor',
      '.con-wildstep__door-fan .con-wildstep__door-face': 'the faces behind it',
      '.con-wildstep__door-verb': 'what A does there',
    });
    await look(page, 'the door of fourteen holders');

    await press(page, 'Enter', 600);
    await expect(level).toHaveAttribute('data-venus-level', 'pick', {timeout: 10_000});
    await settle(page);
    const held = () => page.evaluate(() => document.querySelector('[data-venus-pick]')?.getAttribute('data-venus-pick-focused') ?? '');
    expect(await walkGrid(page, async () => await held() === 'Birds', held, 24), `the cursor reached a card that scores (at «${await held()}»)`).toBe(true);
    await press(page, 'Enter', 600);
    await expect(inner.locator('[data-venus-card="Birds"][data-chosen]'), 'the door reads the chosen card').toHaveCount(1, {timeout: 10_000});
    await expectDrawn(page, {'.con-wildstep__card--chosen .con-wildstep__card-vp': 'what the resource is worth on it'});
    await look(page, 'the door with a card that scores');
  });

  test('the last step of Venus for a seat with no card to hold a resource: one answer is refused, with its reason', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: Venus stands one step below its end. The project is run over the API: no sheet asks its bonus beforehand, so the question stands.
    const [blue] = await loadFixtureSeats(request, 'venus-bonus-stdp', arranged((game) => {
      game.venusScaleLevel = 28;
    }));
    expect(await playOverApi(request, blue, /^Air Scrapping/), 'the server asks the bonus').toBe('and');
    expect((await wireOf(request, blue)).game.venusScaleLevel, 'the premise: the last step').toBe(30);
    await openConsole(page, blue, TV);
    await questionStands(page, '.con-venus', 'the bonus of Venus');
    await expectDrawn(page, {
      '.con-venus__opt--disabled': 'the answer that cannot be given',
      '.con-venus__opt-reason': '…and why',
    });
    await look(page, 'a refused choice of the Venus bonus');
  });

  test('the fighters of Arwind laid out: nothing is left to place', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixtureSeats(page, request, 'arwind-walker-two', {query: TV});
    await openHandPlayComposer(page, 'Minority Representation');
    await settle(page);
    const lanes = page.locator(`${PLAY} [data-composer-lanes]`);
    await expect(lanes, 'the premise: two fighters to lay out').toHaveAttribute('data-lanes-left', '2', {timeout: 15_000});
    const row = page.locator(`${PLAY} .con-composer__row--focused [data-composer-lanes]`);
    expect(await pressUntil(page, 'ArrowDown', async () => await row.count() > 0, {tries: 8, settleMs: 250}), 'the cursor reaches the layout').toBe(true);
    await press(page, 'KeyE', 300);
    await expect(lanes).toHaveAttribute('data-lanes-left', '1');
    await press(page, 'KeyE', 300);
    await expect(lanes, 'both are laid').toHaveAttribute('data-lanes-left', '0');
    await expectDrawn(page, {[`${PLAY} .con-composer__lane-left--done`]: 'the layout is complete'});
    await look(page, 'a layout that is complete');
  });

  test('three modifiers bend one requirement: the row ends on their sum', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixture(page, request, 'standing-modifiers', {query: TV});
    await openHandPlayComposer(page, 'Grass');
    await expectDrawn(page, {[`${PLAY} .con-composer__reqrow-total`]: 'the sum of what bent the requirement'});
    await look(page, 'a requirement bent three times');
  });

  test('Dutch Mountains: the stage once claimed says exactly what it gives', async ({page, request}) => {
    test.setTimeout(300_000);
    // THE ARRANGEMENT: the first action of blue's corporation is behind it — the menu offers the actions of the cards.
    await bootFixtureSeats(page, request, 'scenario-delta', {query: TV, arrange: arranged((game) => {
      seatOf(game, 'blue').pendingInitialActions = [];
    })});
    await openActionOf(page, 'Dutch Mountains');
    expect(await pressUntilVisible(page, 'Enter', '.con-hydro__layer--rewardpick', {tries: 4, settleMs: 2_000}), 'A opens the stages of the track').toBe(true);
    await settle(page);
    const stop = () => page.evaluate(() => document.querySelector('.con-hydro__stop--focused')?.getAttribute('data-hydro-stop') ?? '');
    // (The third stage: a production, so nothing more is asked.)
    expect(await pressUntil(page, 'ArrowLeft', async () => await stop() === '3', {tries: 6, settleMs: 600}), `the cursor reached the third stage (at «${await stop()}»)`).toBe(true);
    expect(await pressUntilGone(page, 'Enter', '.con-hydro', {tries: 2, settleMs: 5_000}), 'A claims it and leads back').toBe(true);
    await expectDrawn(page, {[`${ACTION} .con-composer__stagegains`]: 'what the claimed stage gives'});
    await look(page, 'the claimed stage in the composer');
  });

  test('an advance begun on another device: the bare dial names the energy, the steel and the steel of a card its steps are paid with', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: one energy, one steel in the stock and one on Modular Floodgates — three steps take all three.
    const [blue] = await loadFixtureSeats(request, 'scenario-delta', arranged((game) => {
      const seat = seatOf(game, 'blue');
      seat.pendingInitialActions = [];
      seat.energy = 1;
      seat.steel = 1;
      seat.playedCards.find((card) => card.name === 'Modular Floodgates')!.resourceCount = 1;
    }));
    const menu = (await wireOf(request, blue)).waitingFor;
    const index = (menu?.options ?? []).findIndex((option) => /^Advance on the Hydronetwork track$/.test(titleOf(option)));
    expect(index, 'the table: the server offers the advance').toBeGreaterThanOrEqual(0);
    await sendPlayerInput(request, blue, {type: 'or', index, response: {type: 'option'}, promptId: menu?.promptId} as never);
    expect(await askedOf(request, blue), 'the premise: the server asks how far').toBe('deltaProject');
    await openConsole(page, blue, TV);
    await questionStands(page, '.con-task__stepper', 'the dial of the advance');
    const paid = page.locator('.con-task__stepper-formula .action-effect-chip');
    expect(await pressUntil(page, 'ArrowRight', async () => await paid.count() === 3, {tries: 6, settleMs: 500}), `the farthest step names three payments (${await paid.allTextContents()})`).toBe(true);
    await expectDrawn(page, {'.con-task__stepper-icon--track': 'the dial counts the stages of the track, never energy'});
    await look(page, 'an advance paid with three things');
  });
});

// ── THE QUESTIONS, THE BOARD AND THE INFORMATION ───────────────────────────────────────────────

test.describe('rare states · the questions, the board, the information', () => {
  test('Sabotage at a table of six: fifteen targets stand closer', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: Sabotage is in blue's hand, and every rival has steel and titanium to lose.
    const [blue] = await loadFixtureSeats(request, 'parliament-budget-vote-six', arranged((game) => {
      takeOut(game, 'Sabotage');
      seatOf(game, 'blue').cardsInHand.push('Sabotage');
      for (const rival of game.players.filter((seat) => seat.color !== 'blue')) {
        rival.steel = 4;
        rival.titanium = 3;
      }
    }));
    expect(await playOverApi(request, blue, 'Sabotage'), 'the server asks for the target').toBe('or');
    expect((await wireOf(request, blue)).waitingFor?.options?.length ?? 0, 'the premise: more rows than stand at their ease').toBeGreaterThan(9);
    await openConsole(page, blue, TV);
    await questionStands(page, '.con-decision', 'the question of the target');
    await expectDrawn(page, {'.con-decision--crowded': 'a list longer than the band holds at its ease'});
    await look(page, 'a question of fifteen targets');
  });

  test('the bot has no effects: the zone says so, and the seats go on turning', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixture(page, request, 'info-dossier-rich', {query: TV});
    await openInformation(page);
    expect(await focusInfoZone(page, 'effects'), 'the ring reaches the effects').toBe(true);
    expect(await pressUntilVisible(page, 'Enter', '.con-efx', {tries: 3, settleMs: 1100}), 'A opens the effects').toBe(true);
    await settle(page);
    expect(await pressUntilVisible(page, 'KeyE', '.con-info__na', {tries: 4, settleMs: 1200}), 'RB reaches the seat of the bot').toBe(true);
    await expectDrawn(page, {
      '.con-info__na-mark': 'its mark',
      '.con-info__na-title': 'not applicable',
      '.con-info__na-body': 'why',
      '.con-info__na-hint': 'and where to go from here',
    });
    await look(page, 'the effects of a bot');
  });

  test('a table with nothing on it: the played cards of a bot that has not played yet', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: the bot has no corporation — a game saved before the bot was given one — and it has not turned a card.
    const {playerId} = await bootFixtureSeats(page, request, 'parliament-bot-lobby', {query: TV, arrange: arranged((game) => {
      delete game.automa!.corporation;
    })});
    expect((await wireOf(request, playerId)).game.automa?.corporation, 'the premise: a bot without a corporation').toBeUndefined();
    await openInformation(page);
    await openInfoPlayedTable(page);
    expect(await pressUntilVisible(page, 'KeyE', '.con-played__void', {tries: 4, settleMs: 1200}), 'RB reaches the seat of the bot').toBe(true);
    await expectDrawn(page, {'.con-played__void-glyph': 'the glyph of an empty table'});
    await look(page, 'an empty table of the played cards');
  });

  test('the journal: a funded award inspected shows its art', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixture(page, request, 'journal-chips', {query: TV});
    expect(await pressUntilVisible(page, 'KeyR', '.con-journal', {tries: 4, settleMs: 1200}), 'the journal opens').toBe(true);
    await settle(page);
    const award = page.locator('.con-journal .con-journal__node--focused .journal-token--award');
    for (const key of ['ArrowDown', 'ArrowUp']) {
      if (await award.count() === 0) {
        await pressUntil(page, key, async () => await award.count() > 0, {tries: 14, settleMs: 300});
      }
    }
    await expect(award.first(), 'the cursor stands on the entry of the award').toBeVisible();
    expect(await pressUntilVisible(page, 'KeyX', '.con-journal__inspect', {tries: 2, settleMs: 900}), 'X inspects it').toBe(true);
    await expectDrawn(page, {'.con-journal__inspect-art': 'the art of the award'});
    await look(page, 'an award inspected in the journal');
  });

  test('a turn of the bot is read while the game goes on: the counter of the events counts what waits', async ({page, request}) => {
    test.setTimeout(300_000);
    // The counter is an option of the settings, and `botTheater=1` opens the review of a turn by itself. Blue has passed: red and the bot play on.
    await page.addInitScript(() => window.localStorage.setItem('tm_console_status_event_counter', '1'));
    const {seats} = await bootFixtureSeats(page, request, 'parliament-bot-lobby', {query: `${TV}&botTheater=1`});
    await endTurnAs(request, seats[1]);
    await expect(page.locator('.con-bot-review'), 'the review of the bot\'s turn opens').toHaveCount(1, {timeout: 60_000});
    await settle(page, {timeoutMs: 15_000}).catch(() => undefined);
    await expect.poll(() => askedOf(request, seats[1]), {timeout: 60_000, message: 'red is on the move again'}).toBe('or');
    await passAs(request, seats[1]);
    await expectDrawn(page, {'.con-status__evq--on': 'events wait behind the review'}, 90_000);
    // (The count lights by itself: a press that only turns the review lets the screen be read again.)
    await press(page, 'ArrowDown', 300);
    await expect(page.locator('.con-bot-review'), 'the review still stands').toHaveCount(1);
    await look(page, 'the counter of the events that wait');
  });

  test('Helion buys more than its M€ cover: the rest is named', async ({page, request}) => {
    test.setTimeout(240_000);
    // THE ARRANGEMENT: the corporation is Helion, with 4 M€ and 20 heat — two cards at 3 M€ each are more than its money, and its heat pays too.
    const {playerId} = await bootFixtureSeats(page, request, 'draft-showcase-solo-buy', {query: TV, landing: 'prompt', arrange: arranged((game) => {
      const seat = seatOf(game, 'blue');
      const before = seat.playedCards[0].name;
      takeOut(game, 'Helion');
      takeOut(game, before);
      game.corporationDeck.drawPile.push(before);
      seat.playedCards.unshift({name: 'Helion', resourceCount: 0, isDisabled: false});
      seat.pickedCorporationCard = 'Helion';
      seat.canUseHeatAsMegaCredits = true;
      seat.megaCredits = 4;
      seat.heat = 20;
    })});
    expect((await wireOf(request, playerId)).waitingFor?.max, 'the premise: the server sells all four').toBe(4);
    if (await page.locator('.con-draftws').count() === 0) {
      expect(await pressUntilVisible(page, 'Enter', '.con-draftws', {tries: 3, settleMs: 1500}), 'the purchase opens').toBe(true);
    }
    const buy = '.con-draftws__stage--buy';
    await expect(page.locator(`${buy} .con-cards__slot`), 'the premise: four cards').toHaveCount(4, {timeout: 45_000});
    await settle(page, {timeoutMs: 30_000});
    const picked = page.locator(`${buy} .con-cards__slot--picked`);
    expect(await pressUntil(page, 'Enter', async () => await picked.count() >= 1, {tries: 4, settleMs: 900}), 'the first card is chosen').toBe(true);
    const next = page.locator(`${buy} .con-cards__slot--focused:not(.con-cards__slot--picked)`);
    expect(await pressUntil(page, 'ArrowRight', async () => await next.count() > 0, {tries: 4, settleMs: 700}), 'the cursor goes on').toBe(true);
    expect(await pressUntil(page, 'Enter', async () => await picked.count() >= 2, {tries: 4, settleMs: 900}), 'the second card is chosen').toBe(true);
    await expectDrawn(page, {'.con-dread__wallet-rest': 'what is left to the payment'});
    await look(page, 'a purchase above the money');
  });

  test('the last greeneries: the dossier of the cell goes on under its fold, and the stick turns it', async ({page, request}) => {
    test.setTimeout(420_000);
    // The panel holds the bank of the finale, its three seats and the whole reading of the cell: at this size it is longer than its place.
    const ids = await loadFixtureSeats(request, 'finale-rich-bot');
    await drive(request, ids, terraformed);
    await drive(request, ids, (m) => m.waitingFor?.finalGreeneryPrompt !== undefined && m.game.phase !== 'end');
    await openConsole(page, ids[0], TV);
    await openFinaleOnBoard(page);
    await settle(page, {timeoutMs: 20_000}).catch(() => undefined);
    await expectDrawn(page, {'.con-inspector--more': 'the premise: there is more under the fold'}, 30_000);
    // The keyboard has no right stick: a stubbed pad gives the page one (`console-info-effects-scroll.spec.ts`).
    await page.evaluate(() => {
      const pad = {
        id: 'e2e-pad (STANDARD GAMEPAD Vendor: 045e Product: 028e)', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(),
        buttons: Array.from({length: 17}, () => ({pressed: false, touched: false, value: 0})), axes: [0, 0, 0, 0],
      };
      navigator.getGamepads = () => [pad, null, null, null] as unknown as ReturnType<typeof navigator.getGamepads>;
      (window as unknown as {__rareStick: (y: number) => void}).__rareStick = (y) => {
        pad.axes = [0, 0, 0, y];
        pad.timestamp = performance.now();
      };
      const event = new Event('gamepadconnected') as Event & {gamepad: typeof pad};
      event.gamepad = pad;
      window.dispatchEvent(event);
    });
    const stick = (y: number) => page.evaluate((to) => (window as unknown as {__rareStick: (y: number) => void}).__rareStick(to), y);
    await stick(1);
    await expect(page.locator('.con-inspector--scrolled'), 'the stick turns the dossier').toBeVisible({timeout: 15_000});
    await stick(0);
    await look(page, 'the dossier under its fold');
    await expectDrawn(page, {'.con-inspector--scrolled': 'the dossier stays where the stick left it'});
  });
});
