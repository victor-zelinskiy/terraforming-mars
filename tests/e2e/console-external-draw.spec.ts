import {test, expect, Page, APIRequestContext, Route} from './consoleTest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {bootSeededGame, openMandatoryAnnounce, press, pressUntil, reloadConsole, settle} from './consoleStart';
import {auditLayout} from './layoutAudit';
import type {ExternalDrawTakeMeta} from '../../src/common/models/ExternalDrawPromptModel';
import type {CardName} from '../../src/common/cards/CardName';

/**
 * THE EXTERNAL DRAW — the mandatory take of cards ANOTHER player's action drew
 * for the viewer (Solar Logistics on a foreign space event, Sponsored
 * Academies), end to end on the CLIENT:
 *
 *  1. the demand is ANNOUNCED (`.con-mandatory` names the effect), never a
 *     fullscreen reveal torn over whatever the player was doing — and the
 *     cards are NOWHERE in the hand until taken;
 *  2. A opens the dedicated «ДОБОР КАРТЫ» workspace: cause line (who played
 *     what), the effect card's source seat, the batch dealt off the deck;
 *  3. A takes ONE card (its seat leaves the row only after the card has
 *     landed in the dock — no ghost), B takes ALL; with a single card left B is
 *     deliberately DEAD (the workspace is locked — no close, no minimize);
 *  4. the last take folds the workspace and the player is back on the board,
 *     nothing stranded, nothing deferred.
 *
 * DRIVEN THROUGH THE STATEFUL PATCHER (the console-colony-remote-bonus
 * precedent): an external draw needs another player's play against the
 * viewer's tableau; the patcher answers with exactly what the server sends in
 * each leg — one leg per answered input — so the whole lifecycle is
 * deterministic. Everything under test is client lifecycle; the server half
 * (the intake itself) is pinned by `tests/deferredActions/ExternalDrawIntake`
 * + `tests/automa/AutomaHumanTagReactions`.
 */

const OUT = path.resolve('screenshots', 'external-draw');

const BATCH = ['Micro-Mills', 'Insulation', 'Windmills'] as const;

function newGameConfig() {
  return {
    players: [{name: 'Recipient', color: 'red', beginner: false, handicap: 0, first: true}],
    expansions: {
      corpera: true, promo: true, venus: false, colonies: false,
      prelude: false, prelude2: false, turmoil: false, community: false,
      ares: false, moon: false, pathfinders: false, ceo: false,
      starwars: false, underworld: false, deltaProject: false,
    },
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
    customColoniesList: [],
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

/**
 * The entrance + the deal settled — the workspace's OWN state (`data-flow` leaves `dealing` for `ready`: the batch is
 * dealt and the take is open), then the screen at rest; never a fixed pause.
 */
async function waitDealt(page: Page): Promise<void> {
  await expect(page.locator('.con-extdraw[data-flow="ready"]'), 'the deal settled — the take is open').toHaveCount(1, {timeout: 30_000});
  await settle(page);
}

async function createGame(request: APIRequestContext): Promise<string> {
  const created = await request.post('/api/creategame', {data: newGameConfig()});
  expect(created.ok(), `create-game failed: ${created.status()} ${await created.text()}`).toBeTruthy();
  const model = await created.json() as {players: Array<{id: string, name: string}>};
  return (model.players.find((p) => p.name === 'Recipient') ?? model.players[0]).id;
}

type Model = Record<string, any>;

/**
 * One leg per answered input. Cycle N leaves `BATCH.slice(taken)` awaiting the
 * take; the last leg ends the prompt. The taken cards JOIN `cardsInHand` (the
 * real server moves them at the answer), so the dock's landing is backed by
 * the model exactly as in production.
 */
function patchForCycle(body: Model, cycle: number, taken: number): void {
  if (body.game !== undefined) {
    body.game.gameAge = (body.game.gameAge ?? 0) + cycle;
  }
  // The initiator is a real participant of the game as the client sees it —
  // the cause line names them through the ordinary player model.
  if (Array.isArray(body.players) && !body.players.some((p: Model) => p.color === 'green')) {
    body.players.push({...body.players[0], name: 'Rival', color: 'green', isMarsBot: false});
  }
  body.cardsInHand = [
    ...(body.cardsInHand ?? []),
    ...BATCH.slice(0, taken).map((name) => ({name})),
  ];
  const remaining = BATCH.slice(taken);
  if (remaining.length === 0) {
    body.waitingFor = undefined;
    return;
  }
  body.waitingFor = {
    type: 'card',
    title: `Take ${remaining.length} card(s) drawn by Solar Logistics`,
    buttonLabel: 'Take',
    cards: remaining.map((name) => ({name})),
    min: 1,
    max: remaining.length,
    showOnlyInLearnerMode: false,
    externalDrawPrompt: externalDrawMarker(remaining.length),
  };
}

/**
 * The server's marker for this leg, TYPED against the shared model: the stub
 * is otherwise `Record<string, any>`, and when the model grew its `cause`
 * (Turmoil Redux — a draw can now be granted by a card OR a resolution) the
 * flat literal kept compiling while the console failed to mount on it.
 */
function externalDrawMarker(remaining: number): ExternalDrawTakeMeta {
  return {
    intakeId: 1,
    count: BATCH.length,
    remaining,
    cause: {
      kind: 'card',
      effectCard: 'Solar Logistics' as CardName,
      effectCardOwner: 'you',
      initiator: 'green',
      triggerCard: 'Big Asteroid' as CardName,
    },
  };
}

async function installSequence(page: Page, opts: {refuseFirst?: boolean} = {}): Promise<{taken: () => number, refused: () => number}> {
  let taken = 0;
  let refused = 0;
  let cycle = 1;
  let last: Model | undefined;
  await page.route('**/api/player*', async (route: Route) => {
    const response = await route.fetch();
    const body = await response.json() as Model;
    patchForCycle(body, cycle, taken);
    last = body;
    await route.fulfill({response, json: body});
  });
  await page.route('**/player/input*', async (route: Route) => {
    // (`refuseFirst`: the first answer meets the server's «the question has moved on» — a 400 at once, the move not made.)
    if (opts.refuseFirst === true && refused === 0) {
      refused++;
      await route.fulfill({status: 400, contentType: 'application/json', body: JSON.stringify({id: '#stale-prompt', message: 'The question has moved on (injected).'})});
      return;
    }
    // The answer names the cards taken — advance by exactly that many.
    const post = route.request().postDataJSON() as {cards?: Array<string>} | undefined;
    const took = post?.cards?.length ?? 1;
    taken = Math.min(BATCH.length, taken + took);
    cycle++;
    const body = last ?? {};
    patchForCycle(body, cycle, taken);
    await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(body)});
  });
  return {taken: () => taken, refused: () => refused};
}

/** Every fact this spec asserts, sampled from inside the page. */
async function snapshot(page: Page) {
  return page.evaluate(() => {
    const ws = document.querySelector('.con-extdraw');
    const slots = Array.from(document.querySelectorAll('.con-extdraw__slot'));
    /** A taken card's seat — it stands only while that card is in flight. */
    const takenSeats = Array.from(document.querySelectorAll('.con-extdraw__slot--taken'));
    const status = (document.querySelector('.con-extdraw__status') as HTMLElement | null)?.innerText.replace(/\s+/g, ' ').trim() ?? '';
    const cause = (document.querySelector('.con-extdraw__cause') as HTMLElement | null)?.innerText.replace(/\s+/g, ' ').trim() ?? '';
    return {
      workspace: ws !== null,
      slots: slots.length,
      takenSeats: takenSeats.length,
      status,
      cause,
      bar: (document.querySelector('.con-cmdbar, .con-footer') as HTMLElement | null)?.innerText.replace(/\s+/g, ' ').trim() ?? '',
      plate: document.querySelector('.con-mandatory') !== null,
      plateText: (document.querySelector('.con-mandatory') as HTMLElement | null)?.innerText.replace(/\s+/g, ' ').trim() ?? '',
      fullBleedReveal: document.querySelector('.con-reveal') !== null,
      stranded: document.querySelector('.con-stranded') !== null,
      sourceSeat: document.querySelector('.con-extdraw__source .con-src') !== null,
      dockCount: (document.querySelector('.con-handdock .con-handdock__num--total') as HTMLElement | null)?.innerText.trim() ?? '',
    };
  });
}

test('an external draw: announced → A opens the workspace → take one, take all → the workspace folds', async ({page, request}) => {
  test.setTimeout(240_000);
  const playerId = await createGame(request);
  // The opening is not the subject (the draw is patched in after a reload): answered over the API.
  await bootSeededGame(page, request, playerId, {buy: 2});

  const sequence = await installSequence(page);
  await reloadConsole(page);

  // ── 1 · ANNOUNCED, never torn open — and the cards are NOWHERE yet.
  expect(await openMandatoryAnnounce(page), 'the external draw was not announced').toBeTruthy();
  await page.waitForSelector('.con-extdraw', {timeout: 30_000});
  await waitDealt(page);
  await shoot(page, '01-workspace');

  const opened = await snapshot(page);
  console.log('── external draw, opened ──', JSON.stringify(opened));
  expect(opened.workspace, 'the workspace stood up').toBeTruthy();
  expect(opened.slots, 'three prepared seats').toBe(3);
  expect(opened.takenSeats, 'nothing taken yet').toBe(0);
  expect(opened.sourceSeat, 'the effect card sits in the source seat').toBeTruthy();
  expect(opened.cause, 'the cause names the initiator').toContain('Rival');
  expect(opened.cause, 'the cause names the trigger card').toContain('Большой астероид');
  expect(opened.cause, 'the effect line names Solar Logistics').toContain('Солнечная логистика');
  expect(opened.fullBleedReveal, 'no fullscreen reveal beside the workspace').toBeFalsy();
  // The ONE command bar carries the workspace's own contract from the first
  // frame — never the stale fallback «Выбрать/Назад» (fallbackActive is
  // sticky across consumed presses) and never a false «close» affordance.
  // ⚠️ innerText is the RENDERED text — the bar upper-cases via CSS.
  const bar = opened.bar.toUpperCase();
  expect(bar, 'the bar advertises the take').toContain('ЗАБРАТЬ КАРТУ');
  expect(bar, 'the bar advertises take-all').toContain('ЗАБРАТЬ ВСЕ');
  expect(bar, 'no back/close affordance on a locked workspace').not.toContain('НАЗАД');

  // ── 2 · A takes ONE: the taken card leaves the row AFTER it has landed in the dock
  //        (Э5 — «добор без призрака», one pattern for the embedded and the standalone
  //        intake): no ghost seat stays behind, the survivors re-fit and FLIP into their
  //        new berths, and the workspace stands through the batch.
  await press(page, 'Enter', 2600);
  const afterOne = await snapshot(page);
  console.log('── external draw, after one ──', JSON.stringify(afterOne));
  expect(sequence.taken(), 'exactly one card was submitted').toBe(1);
  expect(afterOne.workspace, 'the workspace stands through the batch').toBeTruthy();
  expect(afterOne.slots, 'the taken card left the row — no ghost seat (Э5)').toBe(2);
  expect(afterOne.takenSeats, 'no taken seat stays behind once it has landed').toBe(0);
  await shoot(page, '02-after-take-one');

  // ── 3 · B takes ALL the rest (two cards, one answer, the stack intake).
  await press(page, 'Escape', 3200);
  expect(sequence.taken(), '«Забрать все» submitted the remainder').toBe(3);

  // ── 4 · THE END: the workspace folds once the flight lands; nothing
  //        stranded, nothing deferred, no plate left behind.
  const gone = page.locator('.con-extdraw');
  await expect(gone, 'the workspace never folded after the last take').toHaveCount(0, {timeout: 25_000});
  // The board at rest (the landing's holds released) — the state the old pause stood for.
  await settle(page);
  await shoot(page, '03-after');
  const end = await snapshot(page);
  console.log('── external draw, after ──', JSON.stringify(end));
  expect(end.stranded, 'an unserved prompt was left behind').toBeFalsy();
  expect(end.plate, 'the announcement did not clear').toBeFalsy();
});

/*
 * A TAKE THE SERVER REFUSES AT ONCE (the box's autopilot on `4f01936`, game 2631 — `wait-graph/ceiling/external-draw:
 * prompt-moved`): the weather's stale answer, a 400 within milliseconds — its settle came while the card was still
 * flying into the dock, before the wait that reads it was armed; the wait sat out its grace and ended on its ceiling
 * over a refusal the transport had already said. The settle is caught at the press: the card comes back into the row,
 * nothing is taken, and no wait ends on its ceiling.
 */
test('a take the server refuses at once: the card comes back into the row, and no wait ends on its ceiling', async ({page, request}) => {
  test.setTimeout(240_000);
  const ceilings: Array<string> = [];
  page.on('console', (m) => {
    if (m.text().includes('ceiling external-draw:prompt-moved')) {
      ceilings.push(m.text());
    }
  });
  const playerId = await createGame(request);
  await bootSeededGame(page, request, playerId, {buy: 2});
  const sequence = await installSequence(page, {refuseFirst: true});
  await reloadConsole(page);
  expect(await openMandatoryAnnounce(page), 'the external draw was not announced').toBeTruthy();
  await page.waitForSelector('.con-extdraw', {timeout: 30_000});
  await waitDealt(page);
  await press(page, 'Enter', 400);
  await expect.poll(() => sequence.refused(), {timeout: 15_000, message: 'the take met the refusal'}).toBe(1);
  // The refusal's own end: the card back in its seat (no taken seat), the row whole.
  await expect.poll(async () => (await snapshot(page)).takenSeats, {timeout: 20_000, message: 'the refused card came back into the row'}).toBe(0);
  await settle(page);
  expect((await snapshot(page)).slots, 'the row is whole').toBe(3);
  expect(sequence.taken(), 'nothing was taken').toBe(0);
  expect(ceilings, 'the refusal ended the wait — never its ceiling').toEqual([]);
  // WHILE ITS WORDS ARE HELD THE STATUS LINE IS ITS ROOM ALONE — the refusal's alert stood over a framed, empty band
  // (1074×44 under the cards: its ground and its hairline round nothing). The audit's own word on the stage as the
  // refusal leaves it: no framed band of the status line stands empty.
  const emptyStatus = (await auditLayout(page, 'the draw stage after a refused take')).findings
    .filter((f) => f.kind === 'empty-frame' && /con-cards__verdictbar/.test(f.cls))
    .map((f) => `${f.cls} · ${f.detail.slice(0, 110)}`);
  expect(emptyStatus, 'the held status line paints no frame').toEqual([]);
});

test('the workspace is LOCKED: B with one card left neither takes nor closes', async ({page, request}) => {
  test.setTimeout(240_000);
  const playerId = await createGame(request);
  // The opening is not the subject (the draw is patched in after a reload): answered over the API.
  await bootSeededGame(page, request, playerId, {buy: 2});

  const sequence = await installSequence(page);
  await reloadConsole(page);
  expect(await openMandatoryAnnounce(page), 'the external draw was not announced').toBeTruthy();
  await page.waitForSelector('.con-extdraw', {timeout: 30_000});
  await waitDealt(page);

  // Take two, one at a time — one card left. Every press is act → verify → retry: a take's flight
  // + the row's re-seat (Э5, no ghost) can outlast a blind settle on a loaded runner.
  expect(await pressUntil(page, 'Enter', async () => sequence.taken() === 1, {tries: 4, settleMs: 2600}), 'the first take').toBe(true);
  expect(await pressUntil(page, 'Enter', async () => sequence.taken() === 2, {tries: 4, settleMs: 2600}), 'the second take').toBe(true);
  expect(sequence.taken()).toBe(2);

  // B is a dead button now: no take, no close, no minimize.
  await press(page, 'Escape', 1800);
  const held = await snapshot(page);
  console.log('── external draw, locked ──', JSON.stringify(held));
  expect(sequence.taken(), 'B must not take the last card').toBe(2);
  expect(held.workspace, 'B must not close the locked workspace').toBeTruthy();
  await shoot(page, '10-locked');

  // A finishes the batch; the workspace folds.
  expect(await pressUntil(page, 'Enter', async () => sequence.taken() === 3, {tries: 4, settleMs: 2600}), 'the last take').toBe(true);
  expect(sequence.taken()).toBe(3);
  await expect(page.locator('.con-extdraw')).toHaveCount(0, {timeout: 25_000});
});
