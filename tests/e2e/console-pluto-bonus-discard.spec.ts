import {test, expect, Page, APIRequestContext} from './consoleTest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {bootSeededGame, openMandatoryAnnounce, press, reloadConsole} from './consoleStart';
import {readSettled} from './settledRead';

/**
 * PLUTO'S PAYOUT CLOSES INSIDE THE REVEAL MODAL — ONE COLONY AT A TIME.
 *
 * The colony bonus pays "draw 1, then discard 1", and by the rules each colony
 * resolves separately and in FULL before the next is revealed. The modal lays
 * the sequence out as one ZONE per colony (exactly one live) and hosts each
 * discard under the card it belongs to. Guarded here against the real CSS/DOM:
 *
 *  1. three cubes render THREE zones — one active with the drawn card, the rest
 *     face-down placeholders (their cards are not drawn yet);
 *  2. the active colony's card is dealt FACE DOWN and opens by itself, and only
 *     then becomes takeable;
 *  3. the step is LOCKED, with an honest reason, while any card is untaken;
 *  4. B does NOT dismiss an owed payout — there is no exit but the step;
 *  5. taking a card RE-CENTRES the row without resizing it, and the taken bonus
 *     card leaves an EMPTY SOCKET (never its back);
 *  6. taking everything unlocks THIS colony's own button (always singular —
 *     never a merged multi-discard) and the command bar's A becomes it;
 *  7. pressing it leaves the modal (handing over to the single-select hand pick).
 *
 * Driven through the route-interception harness (the same one the reveal modal's
 * TV matrix uses) so an arbitrary cube count can be exercised without walking a
 * real game to three colonies on Pluto.
 */

const OUT = path.resolve('screenshots', 'pluto-bonus-discard');

function newGameConfig() {
  const expansions: Record<string, boolean> = {
    corpera: true, promo: false, venus: false, colonies: true,
    prelude: false, prelude2: false, turmoil: false, community: false,
    ares: false, moon: false, pathfinders: false, ceo: false,
    starwars: false, underworld: false, deltaProject: false,
  };
  return {
    players: [{name: 'PlutoBonus', color: 'red', beginner: false, handicap: 0, first: true}],
    expansions,
    board: 'tharsis',
    seed: 0.42,
    randomFirstPlayer: false,
    clonedGamedId: undefined,
    undoOption: false,
    showTimers: false,
    fastModeOption: false,
    showOtherPlayersVP: false,
    testMode: true,
    aresExtremeVariant: false,
    politicalAgendasExtension: 'Standard',
    solarPhaseOption: false,
    removeNegativeGlobalEventsOption: false,
    modularMA: false,
    draftVariant: false,
    initialDraft: false,
    preludeDraftVariant: false,
    ceosDraftVariant: false,
    startingCorporations: 2,
    shuffleMapOption: false,
    randomMA: 'No randomization',
    includeFanMA: false,
    soloTR: false,
    customCorporationsList: [],
    bannedCards: [],
    includedCards: [],
    customColoniesList: ['Pluto', 'Luna', 'Triton', 'Callisto'],
    customPreludes: [],
    requiresMoonTrackCompletion: false,
    requiresVenusTrackCompletion: false,
    moonStandardProjectVariant: false,
    moonStandardProjectVariant1: false,
    altVenusBoard: false,
    escapeVelocity: undefined,
    twoCorpsVariant: false,
    customCeos: [],
    startingCeos: 3,
    startingPreludes: 4,
    automa: undefined,
  };
}

async function shoot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(OUT, {recursive: true});
  await page.screenshot({path: path.join(OUT, `${name}.png`)});
}

async function createGame(request: APIRequestContext): Promise<string> {
  const created = await request.post('/api/creategame', {data: newGameConfig()});
  expect(created.ok(), `create-game failed: ${created.status()} ${await created.text()}`).toBeTruthy();
  const model = await created.json() as {players: Array<{id: string, name: string}>};
  return (model.players.find((p) => p.name === 'PlutoBonus') ?? model.players[0]).id;
}

/**
 * Inject the trade's FIRST payout: the trade income plus colony 1's single
 * bonus card, with colony 1 of `cubes` owing its discard. Colonies 2..N have
 * not drawn yet — exactly what the server does.
 */
async function injectPayout(page: Page, cubes: number): Promise<void> {
  await page.route('**/api/player*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.cardDrawReveals = [{
      id: 990,
      source: {type: 'colony', colonyName: 'Pluto', trade: {tradeId: 'probe:g1:a1', role: 'income'}},
      cards: [{name: 'Micro-Mills'}, {name: 'Insulation'}, {name: 'Windmills'}],
      segments: [{role: 'income', count: 2}, {role: 'bonus', count: 1}],
    }];
    // The discard half of THIS colony's payout — marked, never sniffed from the
    // title; the ordinal is what lays the sequence out.
    body.waitingFor = {
      type: 'card',
      title: 'Pluto colony bonus. Select a card to discard',
      buttonLabel: 'Discard',
      cards: (body.cardsInHand ?? []).slice(0, 6),
      min: 1,
      max: 1,
      showOnlyInLearnerMode: false,
      discardPrompt: {min: 1, max: 1, source: {kind: 'colony'}, colonyBonus: {colonyName: 'Pluto', index: 1, total: cubes}},
    };
    await route.fulfill({response, json: body});
  });
}

/** The live colony's slot — its FOOTPRINT (the socket a taken card leaves must keep it). */
async function activeSlotBox(page: Page): Promise<{w: number, h: number}> {
  return page.locator('.con-reveal__bonus-zone--active .con-reveal__bonus-slot').evaluate((el) => {
    const b = el.getBoundingClientRect(); return {w: Math.round(b.width), h: Math.round(b.height)};
  });
}

/** The live colony's place on the table — where the re-centring glide leaves it. */
async function activeZonePose(page: Page): Promise<{x: number, y: number}> {
  return page.locator('.con-reveal__bonus-zone--active').evaluate((el) => {
    const b = el.getBoundingClientRect(); return {x: Math.round(b.left), y: Math.round(b.top)};
  });
}

test('the merged payout closes with its MANDATORY discard step', async ({page, request}) => {
  test.setTimeout(150_000);
  const playerId = await createGame(request);
  // The opening is not the subject (the bonus is patched in after a reload): answered over the API.
  await bootSeededGame(page, request, playerId, {buy: 2});

  // NOW the payout can arrive: a real hand, a real dock, no wizard in the way.
  await injectPayout(page, 3);
  await reloadConsole(page);
  // A `colonyBonus` collect is an INTERRUPTIVE prompt, and those are ANNOUNCED,
  // not auto-opened (`consoleMandatoryGate.ts`): the board home shows «БОНУС
  // КОЛОНИИ · Ⓐ Открыть» and the payout mounts on the press. Waiting for the
  // reveal directly waits forever with a perfectly healthy board underneath.
  expect(await openMandatoryAnnounce(page), 'the colony-bonus collect was announced').toBeTruthy();
  // ⚠️ THE PAYOUT IS EMBEDDED IN THE COLONY WORKSPACE («КОЛОНИИ › ПЛУТОН › ДОБОР
  // КАРТ»), which is what owns a colony resolution end to end. So the closing
  // step lives in the ONE bottom status bar (`.con-reveal__namebar`), and the
  // per-zone `.con-reveal__closer` button is explicitly STANDALONE-ONLY
  // (`v-if="… && !embedded"`) — an in-zone button pushed the zone past the
  // stage's vertical budget. The ZONES are the payout's own layout either way,
  // so they are what says «the stage is up».
  await page.waitForSelector('.con-reveal__bonus-zone', {state: 'visible', timeout: 40_000});
  // The entrance + the card's own turn are over when the reveal says its card can be TAKEN (`data-take`: arriving /
  // a turn in flight read «held»).
  await expect(page.locator('.con-reveal'), 'the payout stands ready to take').toHaveAttribute('data-take', 'ready', {timeout: 20_000});
  await shoot(page, 'locked');
  /** The payout's closing step, wherever it is hosted (one bar when embedded). */
  const closer = page.locator('.con-reveal__namebar .con-cards__verdict, .con-reveal__closer-cta');

  // 1 · THREE zones — one live, the rest waiting face-down.
  const zones = page.locator('.con-reveal__bonus-zone');
  await expect.poll(() => zones.count(), {message: 'one zone per colony'}).toBe(3);
  // (…and the line that renders is the line that was solved: a caption wider than its card broke the third place off, under the stage's own head.)
  const lines = await readSettled(page, () => zones.evaluateAll((els) => new Set(els.map((el) => Math.round(el.getBoundingClientRect().top))).size),
    {settle: false, message: 'the places of the payout'});
  expect(lines, 'the three places stand on one line').toBe(1);
  await expect.poll(() => page.locator('.con-reveal__bonus-zone--active').count()).toBe(1);
  await expect.poll(() => page.locator('.con-reveal__bonus-zone--sealed').count()).toBe(2);
  await expect(page.locator('.con-reveal__bonus-zone--active .con-reveal__bonus-zone-label')).toContainText('1/3');
  // A SEALED place offers nothing and says why — by its condition, never a bare «wait» (colony polish 1: the
  // place opens after the discard for the bonus before it).
  await expect.poll(() => page.locator('.con-reveal__bonus-zone--sealed .con-reveal__closer').count()).toBe(0);
  await expect(page.locator('.con-reveal__bonus-zone--sealed .con-reveal__sealcond').first()).toContainText(/после сброса за бонус 1/i);

  // 2 · the live colony's card is OPEN with no input given.
  //     The zone no longer owns a face-down flip chassis of its own: the card
  //     turns IN THE AIR on the cover that carried it here, so the zone mounts
  //     it already face-up («one object, one turn, one grammar» — the old
  //     `.con-reveal__flip--up` is gone, and its presence used to mean the zone
  //     was painting a SECOND back for a card already in flight).
  await expect(page.locator('.con-reveal__bonus-zone--active .con-reveal__bonus-slot :is(.pcard, .card-container)'))
    .toHaveCount(1);
  await expect(page.locator('.con-reveal__bonus-zone--active .con-reveal__bonus-cover')).toHaveCount(0);

  // 3 · THE PAYOUT CANNOT BE CLOSED BEFORE ITS CARDS ARE TAKEN.
  //     Embedded, the ONE status bar states the FOCUSED CARD (name + factual
  //     availability — the shared card-status register); the TAKE verb lives in
  //     the one bottom command bar («A Взять»), never as a second local chip.
  //     With cards still untaken the discard step is not offered at all yet,
  //     so there is nothing to lock and «сброса» must not read anywhere here.
  //     (The standalone band states the same thing the other way round, with a
  //     locked CTA + «Сначала заберите…» — one host, one voice, never both.)
  await expect(page.locator('.con-reveal__namebar .con-cards__verdict-name')).toBeVisible();
  await expect(page.locator('.con-cmdbar')).toContainText(/Взять/i);
  await expect.poll(() => closer.count(), {message: 'no closing verb while the take is owed'}).toBe(0);

  // 4 · THE ZONE'S FOOTPRINT IS FIXED across the take — the card leaves an EMPTY
  //     SOCKET of exactly its size, «so nothing resizes or shifts»
  //     (ConsoleRevealOverlay's own contract for this slot).
  //     ⚠️ Measure THE ZONE, not `.con-reveal__strip .con-cards__slot` first:
  //     that selector silently RE-POINTS once the income cards are taken (its
  //     first match becomes the bonus slot), so it compared two different
  //     elements and reported the difference as a resize.
  //     Both sides are read AT REST (a comparison is as settled as its least settled side) — and without `settle`:
  //     inside the payout's chain a blocking hold legitimately stands until the discard is answered.
  const before = await readSettled(page, () => activeSlotBox(page), {settle: false, message: 'the live slot before the take'});

  // 5 · B is the take-all shortcut, never an exit.
  await page.keyboard.press('Escape');
  // …and once every card is taken the SAME bar becomes the closing step.
  await expect(closer).toContainText(/Выбрать карту для сброса/i, {timeout: 20_000});
  await expect(page.locator('.con-reveal__closer-cta--locked')).toHaveCount(0);
  await readSettled(page, () => activeZonePose(page), {settle: false, message: 'the re-centring glide settles'});
  await shoot(page, 'ready');

  // …and the taken bonus card left an EMPTY SOCKET at the same size — never its
  // back, which would read as a card still lying on the table.
  // (Scoped to THIS colony's place: a settlement table keeps the taken INCOME cards' sockets too — colony polish 1 —
  // so the row never re-centres under the places that are still waiting.)
  await expect.poll(() => page.locator('.con-reveal__bonus-zone--active .con-reveal__bonus-socket').count(), {message: 'the taken card leaves its socket'}).toBe(1);
  await expect.poll(() => page.locator('.con-reveal__bonus-zone--active .con-reveal__bonus-cover').count(), {message: 'the resolved colony must NOT show a card back'}).toBe(0);
  const after = await readSettled(page, () => activeSlotBox(page), {settle: false, message: 'the socket after the take'});
  expect(after, `the socket keeps the card's footprint (${JSON.stringify(before)} → ${JSON.stringify(after)})`)
    .toEqual(before);
  await expect.poll(() => page.locator('.con-reveal').count(), {message: 'the modal must NOT be dismissable'}).toBe(1);
  // (a press the product may swallow on purpose — `absorbed: 'allow'`; it returns once the console is quiet again)
  await press(page, 'Escape', 600, {absorbed: 'allow'});
  await expect.poll(() => page.locator('.con-reveal').count(), {message: 'a second B must not close it either'}).toBe(1);

  // 6 · unlocked, and the command bar's A now IS this colony's step (singular).
  await expect(page.locator('.con-reveal__closer-cta--locked')).toHaveCount(0);
  await expect(page.locator('.con-cmdbar')).toContainText(/Выбрать карту для сброса/i);

  // 7 · pressing it hands over to the single-select hand pick.
  await press(page, 'Enter', 1200);
  // The table PARKS under the receded stage (colony polish 1) — out of sight, never unmounted.
  await expect.poll(() => page.locator('.con-reveal:visible').count(), {message: 'the step must release the modal'}).toBe(0);
  await shoot(page, 'handed-over');
});
