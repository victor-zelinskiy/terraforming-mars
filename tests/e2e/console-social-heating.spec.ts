import {test, expect, Page, APIRequestContext} from './consoleTest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {cinematicBeat, createGameWithCards, fetchPlayerModel, NO_PAYMENT, openConsole, press, pressUntil, seedGameOverApi, sendPlayerInput, settle, soloGameConfig, syncClient, waitForBoardHome} from './consoleStart';
import {readSettled} from './settledRead';
import {armWitness} from './witness';
import cardManifest from '../../src/genfiles/cards.json';

/**
 * SOCIAL HEATING (DP09) — «каждый раз, когда ЛЮБОЙ игрок продвигается по
 * Гидросети, получите 1 тепло за каждое пройденное деление».
 *
 * What only a live run can prove (the domain half is unit-tested — see
 * `tests/cards/delta/SocialHeating.spec.ts` and `tests/delta/deltaMovement.spec.ts`):
 *
 *  1. THE PROMISE. Planning the player's OWN advance, the workspace states the
 *     bonus BEFORE the confirm, beside «Вы получите», in the same result
 *     language: source card named, `сейчас → станет`, `+N`. It follows the
 *     plan (a different destination is a different number) and it does not
 *     push the panel into a scroll or move the CTA column.
 *  2. THE PAYOUT. After the commit the heat that arrives equals the number the
 *     row promised, the result stage restates the row, and the marker's own
 *     arrival wave is what delivers it.
 *  3. THE OTHER PLAYER. When somebody ELSE moves, the owner is told through
 *     the ordinary affected-player notification — the result first, the cause
 *     second, the source card named — and no workspace of theirs is captured.
 *
 * Screenshots → `screenshots/social-heating/`.
 *
 * FLAKE ZERO: «done» is the SERVER moving on (polled), the plan's geometry is read at rest (`readSettled`), the
 * notification feed is RECORDED (`armWitness`) — and the two pauses that ARE the subject's input (the pass's
 * hold-to-confirm) are named `cinematicBeat`s.
 */

const OUT = path.resolve('screenshots', 'social-heating');

/** Path tags 1..5 (Building/Power · Power · Earth · Space · Science). */
const TAG_CARDS = ['Solar Power', 'Development Manager', 'Space Station', 'Research'];
/** The city the card requires, placed on its own reserved area (no prompt). */
const CITY_CARD = 'Ganymede Colony';
const ALL_CARDS = [CITY_CARD, 'Social Heating', ...TAG_CARDS];

const CFG = soloGameConfig({
  players: [{name: 'HeatProbe', color: 'red', beginner: false, handicap: 0, first: true}],
  expansions: {deltaProject: true},
  customProjectCards: ALL_CARDS,
  customCorporationsList: ['ThorGate'],
  seed: 0.51,
});

type Wire = Record<string, any>;

function titleOf(prompt: Wire | undefined): string {
  const t = prompt?.title;
  return typeof t === 'string' ? t : String(t?.message ?? '');
}

async function shoot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(OUT, {recursive: true});
  await page.screenshot({path: path.join(OUT, `${name}.png`)});
}

async function toActionMenu(request: APIRequestContext, id: string): Promise<Wire> {
  let model = await fetchPlayerModel(request, id) as Wire;
  for (let i = 0; i < 30; i++) {
    const prompt = model.waitingFor as Wire | undefined;
    if (prompt !== undefined && prompt.type === 'or' && /Take your (first|next) action/.test(titleOf(prompt))) {
      return prompt;
    }
    // NOTHING TO ANSWER IS A WAIT, NEVER A ROUND — the same law the shared
    // `seedGameOverApi` states. An empty `waitingFor` means the TABLE is busy
    // with somebody else (the other seat's pregame, a bot thinking), and
    // spending answer-rounds on that lets a slow neighbour exhaust the budget
    // and report «stuck on » — an empty title, about a game that was merely
    // thinking. The budget must bound the CONVERSATION, not the machine.
    if (prompt === undefined) {
      for (let waited = 0; model.waitingFor === undefined && waited < 20; waited++) {
        await new Promise((r) => setTimeout(r, 500));
        model = await fetchPlayerModel(request, id) as Wire;
      }
      if (model.waitingFor === undefined) {
        expect(false, `the table never came back to ${id} — phase ${model.game?.phase}, ` +
          `actions ${JSON.stringify(model.actionsTakenThisRound)}/${JSON.stringify(model.availableBlueCardActionCount)}, ` +
          `active ${JSON.stringify((model.players ?? []).map((p: Wire) => ({c: p.color, t: p.isActive})))}`).toBeTruthy();
      }
      continue;
    }
    if (prompt.type === 'space') {
      console.log('[toActionMenu·space]', JSON.stringify({title: titleOf(prompt), spaces: prompt.spaces}).slice(0, 300));
      model = await sendPlayerInput(request, id,
        {type: 'space', spaceId: (prompt.spaces ?? [])[0]} as never) as Wire;
      continue;
    }
    model = prompt.type === 'card' ?
      await sendPlayerInput(request, id, {type: 'card', cards: []} as never) as Wire :
      await sendPlayerInput(request, id, {type: 'or', index: 0, response: {type: 'option'}} as never) as Wire;
  }
  expect(false, `never reached the action menu (stuck on ${titleOf(model.waitingFor as Wire)})`).toBeTruthy();
  return {};
}

function payMc(amount: number): Wire {
  return {...NO_PAYMENT, megacredits: amount};
}

async function playCard(request: APIRequestContext, id: string, card: string): Promise<void> {
  const menu = await toActionMenu(request, id);
  const at = (menu.options ?? []).findIndex((o: Wire) => titleOf(o) === 'Play project card');
  expect(at, 'the menu offers «Play project card»').toBeGreaterThanOrEqual(0);
  const offered = ((menu.options ?? [])[at].cards ?? []).find((c: Wire) => c.name === card);
  expect(offered, `${card} is playable (its requirement is met)`).toBeDefined();
  await sendPlayerInput(request, id, {
    type: 'or', index: at,
    response: {type: 'projectCard', card, payment: payMc(offered.calculatedCost ?? 30)},
  } as never);
}

async function heatOf(request: APIRequestContext, id: string): Promise<number> {
  const model = await fetchPlayerModel(request, id) as Wire;
  return (model.thisPlayer ?? {}).heat ?? 0;
}

async function positionOf(request: APIRequestContext, id: string): Promise<number> {
  const model = await fetchPlayerModel(request, id) as Wire;
  return (model.thisPlayer ?? {}).deltaProject?.position ?? 0;
}

/** The Hydronetwork stop the plan's cursor stands on ('' when none). */
async function focusedStop(page: Page): Promise<string> {
  return page.evaluate(() =>
    document.querySelector('.con-hydro__stop--focused')?.getAttribute('data-hydro-stop') ?? '');
}

/** The rows Social Heating is named on: every card the movement wakes has ONE row of its own («Менеджер развития» stands beside it). */
function heatingRows(page: Page, scope = '') {
  return page.locator(`${scope}.con-hydro__gains-extra .con-hydro__extra`).filter({hasText: 'Социальное отопление'});
}

/** The «ДОПОЛНИТЕЛЬНО» group, read off the live DOM. */
/**
 * The result's aggregate row, read the moment the RESULT layer stands with the row's number painted. A fixed press
 * settle before the read is a race with the layer's own beat: the timing class waited a fixed 4 s after the commit and
 * met the row mid-leave («+4» read as «», the night run of 2026-10-22). Polled on the task clock, bounded.
 */
async function standingResultRow(page: Page, maxMs: number) {
  // An interval poll in the page (never rAF — a quiet screen starves it); a deadline is «no row», never a throw.
  // SCOPED TO THE RESULT LAYER: the plan's own row can still stand in the DOM (leaving, unpainted) — a document-wide
  // read found it first and its `innerText` was «» (the re-judge of 2026-10-23, 4 / 4).
  const stands = await page.waitForFunction(() => {
    const plus = document.querySelector<HTMLElement>('.con-hydro__layer--result .con-hydro__gains-extra .con-hydro__plus');
    return plus !== null && plus.innerText.trim() !== '';
  }, undefined, {timeout: maxMs, polling: 40}).then(() => true, () => false);
  if (!stands) {
    return undefined;
  }
  const row = await extraRow(page, '.con-hydro__layer--result');
  return row === undefined ? undefined :
    {...row, rows: await heatingRows(page, '.con-hydro__layer--result ').count()};
}

async function extraRow(page: Page, scope = '') {
  return page.evaluate((scope) => {
    const root: Document | Element = scope === '' ? document : document.querySelector(scope) ?? document;
    const group = root.querySelector('.con-hydro__gains-extra');
    if (group === null) {
      return undefined;
    }
    const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
    return {
      label: norm((group.querySelector('.con-hydro__section-label') as HTMLElement | null)?.innerText),
      source: norm((group.querySelector('.con-hydro__extra-src') as HTMLElement | null)?.innerText),
      beforeAfter: norm((group.querySelector('.con-hydro__beforeafter') as HTMLElement | null)?.innerText),
      plus: norm((group.querySelector('.con-hydro__plus') as HTMLElement | null)?.innerText),
      icon: (group.querySelector('.con-hydro__delta-img') as HTMLElement | null)?.className ?? '',
      // Inside the ONE outcome block — never a panel of its own.
      insideGains: root.querySelector('.con-hydro__gains .con-hydro__gains-extra') !== null,
    };
  }, scope);
}

test.describe('Social Heating (DP09) · fhd', () => {
  test.use({
    viewport: {width: 1920, height: 1080},
    deviceScaleFactor: 1,
    screen: {width: 1920, height: 1080},
  });

  test('the plan promises the heat, the commit pays exactly it, the result restates it', async ({page, request}) => {
    test.setTimeout(480_000);
    const id = await createGameWithCards(request, ALL_CARDS, {config: CFG, seed: 0.51});
    await seedGameOverApi(request, id, {cards: ALL_CARDS, corporation: 'ThorGate'});
    // The CITY first — Social Heating's own requirement. (`playCard` asserts
    // the card is offered, so a broken requirement fails here by name.)
    for (const card of [CITY_CARD, 'Social Heating', ...TAG_CARDS]) {
      await playCard(request, id, card);
    }
    await toActionMenu(request, id);
    expect(await positionOf(request, id), 'nothing has moved yet').toBe(0);

    await openConsole(page, id, '');
    await waitForBoardHome(page, 25);

    // ── Open the Hydronetwork and plan a THREE-step advance (0 → 3). ──
    await press(page, 'Period', 1100);
    await press(page, 'ArrowLeft', 1600);
    await page.waitForSelector('.con-hydro', {timeout: 10_000});
    await page.waitForSelector('.con-hydro__payline', {timeout: 10_000});
    await press(page, 'Period', 900); // RT — «К дальнему» (stage 5 here)
    // ← until the plan stands on stage 3 — each step verified on the cursor itself.
    await pressUntil(page, 'ArrowLeft', async () => await focusedStop(page) === '3', {tries: 6, settleMs: 500});
    await expect.poll(() => focusedStop(page), {message: 'the plan stands on stage 3'}).toBe('3');

    // ── 1 · THE PROMISE, before any confirm. ──
    const heatBefore = await heatOf(request, id);
    const promise = await extraRow(page);
    expect(promise, 'the ДОПОЛНИТЕЛЬНО group renders beside «Вы получите»').toBeDefined();
    expect(promise!.insideGains, 'it lives INSIDE the one outcome block').toBe(true);
    expect(promise!.label).toBe('ДОПОЛНИТЕЛЬНО');
    expect(promise!.source, 'the source card is named').toBe('Социальное отопление');
    expect(promise!.plus, 'one heat per planned step').toBe('+3');
    expect(promise!.beforeAfter).toBe(`${heatBefore} → ${heatBefore + 3}`);
    expect(promise!.icon, 'the heat sprite').toContain('heat');
    await shoot(page, '01-plan-promise');

    // The panel must not scroll and the CTA column must not have moved — read AT REST (`readSettled`).
    const geometry = await readSettled(page, () => page.evaluate(() => {
      const panel = document.querySelector('.con-hydro__panel') as HTMLElement | null;
      const act = document.querySelector('.con-hydro__act') as HTMLElement | null;
      const r = act?.getBoundingClientRect();
      return {
        scrollTop: panel?.scrollTop ?? -1,
        overflow: panel === null ? -1 : panel.scrollHeight - panel.clientHeight,
        ctaRight: r === undefined ? -1 : Math.round(r.right),
        viewport: window.innerWidth,
      };
    }), {message: 'the plan panel'});
    expect(geometry.overflow, 'the plan panel does not scroll').toBeLessThanOrEqual(1);
    expect(geometry.ctaRight).toBeLessThanOrEqual(geometry.viewport);

    // ── The promise FOLLOWS THE PLAN — one step back is one heat less. ── (A live row: asserted by a poll.)
    await press(page, 'ArrowLeft', 700);
    await expect.poll(async () => (await extraRow(page))?.plus, {message: 'a two-step plan promises +2'}).toBe('+2');
    await expect.poll(async () => (await extraRow(page))?.beforeAfter).toBe(`${heatBefore} → ${heatBefore + 2}`);
    await press(page, 'ArrowRight', 700);
    await expect.poll(async () => (await extraRow(page))?.plus).toBe('+3');

    // ── 2 · THE PAYOUT. Commit; the marker walks; the wave lands. ──
    await press(page, 'Enter', 300);
    // The result's rows are read while the result STANDS — at the functional class's motion ×0.5 it has left by the
    // time a fixed 1.2 s has passed (the first full baseline: «the result restates …» undefined, green at ×1).
    const result = await standingResultRow(page, 40_000);

    // «Done» is the SERVER's commit — polled, never a pause before one look; the heat is then the server's settled
    // truth (one read: the move is one atomic request).
    await expect.poll(() => positionOf(request, id), {message: 'the marker committed 0 → 3'}).toBe(3);
    const heatAfter = await heatOf(request, id);
    expect(heatAfter, 'the server paid exactly what the row promised').toBe(heatBefore + 3);

    expect(result, 'the result restates the ДОПОЛНИТЕЛЬНО row').toBeDefined();
    expect(result!.source).toBe('Социальное отопление');
    expect(result!.plus).toBe('+3');
    await shoot(page, '02-result');

    // The rail's heat metric ends on the SERVER's number (the wave settled).
    await expect(page.locator('.con-res__row--heat .con-res__value'), 'the resource rail matches the server')
      .toHaveText(String(heatAfter));
  });
});

/**
 * DP07 — the ordered multi-step traversal. The whole move is ONE movement, so
 * the promise is one row of `steps` heat and the payout is one aggregate: never
 * a chip per crossed cell, never a double count on top of the per-stage
 * rewards Delta Surge grants.
 */
const SURGE_CARDS = [CITY_CARD, 'Social Heating', 'Delta Surge', ...TAG_CARDS];
const SURGE_CFG = soloGameConfig({
  players: [{name: 'SurgeHeat', color: 'red', beginner: false, handicap: 0, first: true}],
  expansions: {deltaProject: true},
  customProjectCards: SURGE_CARDS,
  customCorporationsList: ['ThorGate'],
  seed: 0.61,
});

test.describe('Social Heating × Delta Surge · fhd', () => {
  test.use({
    viewport: {width: 1920, height: 1080},
    deviceScaleFactor: 1,
    screen: {width: 1920, height: 1080},
  });

  test('a four-step traversal promises ONE +4 row and pays exactly it, once', async ({page, request}) => {
    test.setTimeout(480_000);
    const id = await createGameWithCards(request, SURGE_CARDS, {config: SURGE_CFG, seed: 0.61});
    await seedGameOverApi(request, id, {cards: SURGE_CARDS, corporation: 'ThorGate'});
    for (const card of SURGE_CARDS) {
      await playCard(request, id, card);
    }
    await toActionMenu(request, id); // Delta Surge's own ocean

    await openConsole(page, id, '');
    await waitForBoardHome(page, 25);
    await press(page, 'Period', 1100);
    await press(page, 'ArrowLeft', 1600);
    await page.waitForSelector('.con-hydro', {timeout: 10_000});
    await page.waitForSelector('.con-hydro__payline', {timeout: 10_000});
    await press(page, 'Period', 900); // RT — «К дальнему» (5)
    await press(page, 'ArrowLeft', 700); // step back to 4 (stage 5 opens a deck pick)
    await expect.poll(() => focusedStop(page), {message: 'the plan stands on stage 4'}).toBe('4');

    const heatBefore = await heatOf(request, id);
    const promise = await extraRow(page);
    expect(promise, 'the traversal promises the movement bonus too').toBeDefined();
    expect(promise!.plus, 'ONE row for the WHOLE move — four actual steps').toBe('+4');
    expect(promise!.beforeAfter).toBe(`${heatBefore} → ${heatBefore + 4}`);
    // …and exactly ONE such row: never one per crossed cell.
    await expect.poll(() => heatingRows(page).count()).toBe(1);
    await shoot(page, '03-traversal-plan');

    // Answer the two crossed reward choices (stages 1 and 2) on the rail,
    // then commit — the same walk the Delta Surge probe drives.
    await press(page, 'Enter', 900);
    await page.waitForSelector('.con-hydro__layer--choice', {timeout: 8_000});
    await press(page, 'Enter', 900);
    await press(page, 'Enter', 900);
    await page.waitForSelector('.con-hydro__layer--choice', {timeout: 8_000});
    await press(page, 'Enter', 900);
    await expect.poll(() => page.locator('.con-hydro__pickrow .con-hydro__bonus-tick').count(), {message: 'both crossed choices resolved'}).toBe(2);

    await press(page, 'Enter', 300);
    // Read while the result STANDS (see the first test).
    const result = await standingResultRow(page, 60_000);
    const extraRows = result?.rows ?? 0;

    // «Done» is the SERVER's commit — polled, never a pause before one look; the heat is then the server's settled
    // truth (one read: the move is one atomic request, so «once» is judged on its final number).
    await expect.poll(() => positionOf(request, id), {message: 'the marker committed 0 → 4'}).toBe(4);
    expect(await heatOf(request, id), 'exactly four heat, once')
      .toBe(heatBefore + 4);
    expect(result!.plus).toBe('+4');
    expect(extraRows, 'the result states ONE aggregate row').toBe(1);
    await shoot(page, '04-traversal-result');
  });
});

/**
 * ANOTHER PLAYER MOVES — the owner is TOLD, through the ordinary
 * affected-player notification. No workspace of theirs is captured, no modal
 * opens, the RESULT leads and the CAUSE follows with the source card named.
 */
const CARD_DATA = cardManifest as ReadonlyArray<{name: string, type?: string, module?: string, tags?: ReadonlyArray<string>}>;
/**
 * Corporations that carry a BUILDING tag — the path tag position 1 of the
 * track requires. The mover's PROJECT deal is not seeded (the forced cards all
 * go to the first seat), so their tag has to come from the corporation, which
 * IS steerable: `customCorporationsList` is cards-on-top, so listing three
 * building corporations against four dealt slots guarantees this seat is
 * offered at least one.
 */
/**
 * ⚠️ EXPANSION-BOUND MODULES ARE EXCLUDED, and this is a rule about the SERVER,
 * not about taste: `customCorporationsList` is ADDITIVE (`GameCards.addCustomCards`)
 * — a named corporation joins the deal whether or not its expansion is on. A
 * corp whose own behaviour then calls into that expansion's machinery throws:
 * an UNDERWORLD corporation dealt into `underworld: false` answered the
 * pregame with a 400 from `IdentifySpacesDeferred` («Underworld expansion not
 * in this game»), and the spec reported it three steps later as «the table
 * never came back to this player».
 *
 * Scoping to the two ENABLED modules is not an option either: testMode deals
 * eight corporations per player and cards-on-top fills the FIRST seat first,
 * so a three-name pool lands entirely on the owner and the mover never gets a
 * building tag at all. Eleven names is comfortably more than one seat can
 * swallow.
 */
const EXPANSION_BOUND_MODULES = new Set([
  'underworld', 'moon', 'pathfinders', 'turmoil', 'colonies', 'starwars', 'ceo',
]);
const BUILDING_CORPS = CARD_DATA
  .filter((c) => c.type === 'corporation' && !EXPANSION_BOUND_MODULES.has(c.module ?? '') &&
    (c.tags ?? []).includes('building'))
  .map((c) => c.name);

/** The corporation names this seat was offered, from its own pregame prompt. */
function offeredCorporations(prompt: Wire | undefined): Array<string> {
  const out: Array<string> = [];
  const walk = (node: Wire | undefined): void => {
    if (node === undefined) {
      return;
    }
    for (const c of (node.cards ?? []) as Array<Wire>) {
      if (typeof c.name === 'string' && BUILDING_CORPS.includes(c.name)) {
        out.push(c.name);
      }
    }
    for (const o of (node.options ?? []) as Array<Wire>) {
      walk(o);
    }
  };
  walk(prompt);
  return out;
}

/** Advance this player N steps on the track through the standard action. */
async function advanceOverApi(request: APIRequestContext, id: string, steps: number): Promise<void> {
  const menu = await toActionMenu(request, id);
  const at = (menu.options ?? []).findIndex((o: Wire) => titleOf(o) === 'Advance on the Hydronetwork track');
  expect(at, 'the menu offers the Hydronetwork advance').toBeGreaterThanOrEqual(0);
  // The menu option is a plain SelectOption whose callback RAISES the step
  // input — two responses, exactly what the console's own batch sends.
  await sendPlayerInput(request, id, {type: 'or', index: at, response: {type: 'option'}} as never);
  await sendPlayerInput(request, id, {type: 'deltaProject', amount: steps} as never);
  // ⚠️ AND THE MOVE MUST BE **FINISHED**, not merely started. The stage the
  // marker lands on hands out its own reward («Опорные дамбы»: 2 steel OR 2
  // plants), which is a SUB-PROMPT of this action — so while it stands the
  // server correctly reports the chain as still OPEN
  // (`Game.openEventCorrelations`), and every OTHER player's notification for
  // what this move paid them waits in PREPARING, by contract («no half-story
  // is ever presented»). Leaving the reward unanswered therefore looked
  // exactly like a lost notification: the owner's «+1 тепла» never presented,
  // and the product was right the whole time.
  for (let i = 0; i < 8; i++) {
    const model = await fetchPlayerModel(request, id) as Wire;
    const prompt = model.waitingFor as Wire | undefined;
    if (prompt === undefined || isActionMenu(prompt)) {
      return;
    }
    await sendPlayerInput(request, id, answerFor(prompt) as never);
  }
}

/** The action menu — the honest end of «this move is finished». */
function isActionMenu(prompt: Wire): boolean {
  return prompt.type === 'or' && /Take your (first|next) action/.test(titleOf(prompt));
}

/** The FIRST offer of whatever this prompt is — the move's own follow-ups are
 *  setup here, never the subject. */
function answerFor(prompt: Wire): Wire {
  switch (prompt.type) {
  case 'or': return {type: 'or', index: 0, response: {type: 'option'}};
  case 'card': return {type: 'card', cards: (prompt.cards ?? []).slice(0, Math.max(prompt.min ?? 0, 0)).map((c: Wire) => c.name)};
  case 'space': return {type: 'space', spaceId: (prompt.spaces ?? [])[0]};
  default: return {type: 'option'};
  }
}

const DUO_CFG = soloGameConfig({
  players: [
    {name: 'HeatOwner', color: 'red', beginner: false, handicap: 0, first: true},
    {name: 'Mover', color: 'blue', beginner: false, handicap: 0, first: false},
  ],
  expansions: {deltaProject: true},
  customProjectCards: ALL_CARDS,
  // The building corporations of the modules this game actually enables. They
  // cannot be STEERED to the second seat (testMode deals EIGHT corporations
  // per player and cards-on-top fills the FIRST seat first, so all three can
  // land there) — the setup below re-creates the game until the mover is
  // offered one, which is this suite's own idiom for an un-seedable deal.
  customCorporationsList: BUILDING_CORPS,
  seed: 0.71,
});

test.describe('Social Heating — another player’s movement · fhd', () => {
  test.use({
    viewport: {width: 1920, height: 1080},
    deviceScaleFactor: 1,
    screen: {width: 1920, height: 1080},
  });

  test('the owner is told: the gain leads, the mover is the cause, the card is the source', async ({page, request}) => {
    test.setTimeout(480_000);
    // ⚠️ THE DEAL IS NOT SEEDABLE FOR THE SECOND SEAT, so the game is
    // RE-CREATED until it is kind — the same idiom `createGameWithCards` uses.
    // `customCorporationsList` is cards-on-top of ONE deck and testMode deals
    // eight corporations per player, so the FIRST seat can swallow every
    // forced building corporation; the mover then has no building tag and
    // cannot take the track's first step at all. Which seat is which is fixed
    // (the owner MUST be seat 1 — the forced project cards go there), so the
    // only lever is the deal itself.
    let owner = '';
    let mover = '';
    let moverCorps: Array<string> = [];
    for (let attempt = 0; attempt < 12 && moverCorps.length === 0; attempt++) {
      const created = await request.post('/api/creategame', {data: DUO_CFG});
      expect(created.ok(), `create-game failed: ${created.status()}`).toBeTruthy();
      const {players} = await created.json() as {players: Array<{id: string}>};
      owner = players[0].id;
      mover = players[1].id;
      moverCorps = offeredCorporations(
        (await fetchPlayerModel(request, mover) as Wire).waitingFor as Wire | undefined);
    }
    expect(moverCorps.length,
      `the mover was never dealt a BUILDING corporation in 12 games (pool: ${BUILDING_CORPS.join(', ')})`)
      .toBeGreaterThan(0);
    await Promise.all([
      // ⚠️ THE SEED LEGITIMATELY ENDS IN A WAIT FOR ONE OF THE TWO SEATS.
      // `seedGameOverApi` stops at the ACTION MENU, and in the action phase
      // the table asks exactly one player at a time — so whichever seat is not
      // first genuinely never gets one, and its «the table never came back»
      // is the correct outcome, not a failure. Caught, but NAMED: swallowing
      // it silently is what turned a real seeding failure into «never reached
      // the action menu (stuck on )» thirty rounds later.
      seedGameOverApi(request, owner, {cards: ALL_CARDS})
        .catch((e: Error) => console.log('[seed·owner ends waiting]', e.message.slice(0, 120))),
      seedGameOverApi(request, mover, {corporation: moverCorps[0]})
        .catch((e: Error) => console.log('[seed·mover ends waiting]', e.message.slice(0, 120))),
    ]);

    // ── GENERATION 1, and deliberately not later: every player's energy is
    //    converted to heat at the generation change, so a mover in generation 2
    //    has nothing to pay a track step with. The owner (first player) spends
    //    their two actions putting the card in play; the turn then passes and
    //    the owner becomes a SPECTATOR — exactly the case this card is about. ──
    await playCard(request, owner, CITY_CARD);
    await playCard(request, owner, 'Social Heating');

    await openConsole(page, owner, '');
    // The page must be LIVE before the mover moves (a move it boots into is «old news» to the feed): the page has
    // applied the server's view, and the console is at rest — the states the old 4 s pause stood in for.
    await syncClient(page, request, owner);
    await settle(page, {timeoutMs: 30_000});

    const heatBefore = await heatOf(request, owner);
    await advanceOverApi(request, mover, 1);

    // ── The SERVER paid the owner for somebody else's step. ──
    await expect.poll(async () => await heatOf(request, owner), {timeout: 60_000})
      .toBe(heatBefore + 1);

    // ── The CONSOLE told them, through the ordinary notification. ──
    //
    // ⚠️ THE FIRST CARD ON SCREEN IS NOT «THIS CARD». The feed is a queue and
    // the mover's own turn produces cards of its own (their corporation's
    // first action lands in the same window), so `.con-notif` first-match read
    // a NEUTRAL card about somebody else's corp and reported that the heat
    // gain «reads as neutral». The witness has to be the card that NAMES this
    // card — positive, specific, and polled, because the queue presents them
    // in turn.
    let told: {sign: string, band: string, head: string, cause: string, modal: boolean} | undefined;
    let lastDiag = '(none)';
    await expect.poll(async () => {
      told = await page.evaluate(() => {
        const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
        const cards = [...document.querySelectorAll('.con-notif')].map((el) => ({
          sign: Array.from(el.classList).find((c) => c.startsWith('con-notif--sign-')) ?? '',
          band: norm((el.querySelector('.con-notif__you') as HTMLElement | null)?.innerText),
          head: norm((el.querySelector('.con-notif__head') as HTMLElement | null)?.innerText),
          cause: norm((el.querySelector('.con-notif__why') as HTMLElement | null)?.innerText),
          // A notification may never capture a screen.
          modal: document.querySelector('.con-hydro, .con-task') !== null,
        }));
        return cards.find((c) => /Социальное отопление/i.test(c.cause + ' ' + c.head + ' ' + c.band));
      });
      if (told === undefined) {
        // A FAILURE HERE MUST NAME THE STAGE THAT SWALLOWED THE CARD. The feed
        // has four places a model legitimately stops (the atomic PREPARING
        // gate, the seed's «old news» rule, the feed-mode filter, the
        // presentation block) and from the outside all four read as «nothing
        // arrived» — this dump is what turned «the notification is lost» into
        // «the mover's move was never finished, so its chain was still open».
        lastDiag = JSON.stringify(await page.evaluate(
          () => (window as unknown as {__conNotifDiag?: () => unknown}).__conNotifDiag?.() ?? null));
      }
      return told !== undefined;
    }, {timeout: 90_000, message: 'no notification card named «Социальное отопление»'}).toBeTruthy()
      .catch((e: Error) => {
        throw new Error(`${e.message}
notification feed: ${lastDiag}`);
      });
    expect(told, 'no notification card reached the owner').toBeDefined();
    expect(told!.sign, 'the card reads as a POSITIVE change for the viewer').toBe('con-notif--sign-positive');
    expect(told!.band, 'the RESULT leads').toContain('+1');
    // The actor is stated ONCE — the head's chip; the «почему»-zone names the
    // owner's OWN earning card under the stable «ИСТОЧНИК» anchor.
    expect(told!.head, 'the initiator lives in the head chip').toContain('Mover');
    expect(told!.cause, 'the SOURCE is the owner’s own card').toContain('Социальное отопление');
    expect(told!.cause, 'the ownership anchor states WHOSE card it is').toMatch(/ВАША КАРТА|Your card/i);
    expect(told!.modal, 'nothing captured the owner’s screen').toBe(false);
    await shoot(page, '05-other-player-notification');
  });
});

/**
 * MARSBOT MOVES — the blocking acceptance case.
 *
 * The bot's Solo Delta Project resolution goes through the SAME position-write
 * ledger a human advance does (`src/server/delta/deltaMovement.ts`), so the
 * card is paid without knowing a bot exists. What only a live game can show is
 * that the whole chain holds end to end: the bot's rows, the owner's heat, and
 * an ORDERED bot-turn card that leads with the gain rather than burying it.
 */
const BOT_CFG = soloGameConfig({
  players: [{name: 'HeatSolo', color: 'red', beginner: false, handicap: 0, first: true}],
  expansions: {deltaProject: true},
  automa: {difficulty: 'normal'},
  customProjectCards: ALL_CARDS,
  customCorporationsList: ['ThorGate'],
  seed: 0.81,
});

type BotSample = {generation: number, botPosition: number, heat: number};

test.describe('Social Heating — MarsBot’s movement · fhd', () => {
  test.use({
    viewport: {width: 1920, height: 1080},
    deviceScaleFactor: 1,
    screen: {width: 1920, height: 1080},
  });

  test('the bot’s rows pay the owner exactly, and the turn card leads with the gain', async ({page, request}) => {
    test.setTimeout(900_000);
    const id = await createGameWithCards(request, ALL_CARDS, {config: BOT_CFG, seed: 0.81});
    await seedGameOverApi(request, id, {cards: ALL_CARDS, corporation: 'ThorGate'});
    await playCard(request, id, CITY_CARD);
    await playCard(request, id, 'Social Heating');

    const sample = async (): Promise<BotSample> => {
      const model = await fetchPlayerModel(request, id) as Wire;
      const bot = ((model.players ?? []) as Array<Wire>).find((p) => p.isMarsBot === true);
      return {
        generation: (model.game ?? {}).generation ?? 0,
        botPosition: bot?.deltaProject?.position ?? 0,
        heat: (model.thisPlayer ?? {}).heat ?? 0,
      };
    };

    /**
     * PASS THROUGH THE PAGE — the quick wheel's DOWN slot, then its confirm.
     *
     * ⚠️ A PAGE THAT HOLDS A PROMPT DOES NOT POLL — that is the client's own
     * contract («it is your turn, nothing can change»). Answering the viewer's
     * prompts over the API behind an OPEN page therefore freezes it at the
     * generation it was loaded in (measured: server at generation 6, page
     * still painting generation 1, zero errors), and the whole notification
     * feed with it. Everything the viewer owes is driven through the SHELL.
     */
    const passViaPage = async (): Promise<boolean> => {
      const before = (await sample()).generation;
      // ⚠️ KNOWN GAP, DIAGNOSED BUT NOT CLOSED. Every generation turnover hands
      // the viewer a RESEARCH BUY, and while it stands the console refuses
      // «Пас» with «Сначала завершите текущее действие» — correctly. This
      // driver never answers it, so roughly half the rounds below are spent on
      // a generation that cannot roll (measured: generation 9 after sixteen
      // rounds). The `[pass]` line prints the phase and the live `waitingFor`
      // so the loss is visible instead of silent.
      //
      // Two attempts at a shared `answerResearchBuy` were REMOVED rather than
      // shipped: the surface does not yield to the console's two generic verbs
      // (A confirms, RT commits a set) and its own confirm is still unknown —
      // a primitive that quietly does nothing is worse than none, because it
      // reads as a solved problem. Closing this needs the research screen's
      // actual contract, not another guess.
      // ⚠️ ACT → VERIFY → RETRY, like every other press in this suite. A blind
      // wheel/hold sequence lands on a busy frame often enough to matter here:
      // a pass that did not take burns the caller's whole 30 s sampling window
      // on a generation that never rolls, and after sixteen of those the test
      // reports «MarsBot never advanced» about a bot that was never given the
      // turns (measured: generation 9 after 16 rounds — half the passes lost).
      for (let attempt = 0; attempt < 3; attempt++) {
        // ⚠️ THE BLIND SEQUENCE IS DELIBERATE HERE, and it is a known weak
        // spot. Driven through the verified `wheelSelect` primitive, the wheel
        // refuses «Пас» with «Сначала завершите текущее действие» in this
        // scenario — the viewer owes something the driver does not settle — so
        // the honest driver cannot press it at all. The blind pair below is
        // what the suite has always run; the retry + witness under it is the
        // real improvement (half the passes used to be lost in silence,
        // measured: generation 9 after sixteen rounds).
        await press(page, 'Comma', 1000); // LT — the basic-actions wheel
        await press(page, 'ArrowDown', 1000); // its «Пас» slot
        // Passing is irreversible, so its confirm is a HOLD, not a tap (the
        // shared hold-to-confirm ring) — a `press` here does nothing at all.
        // The hold IS the input: the ring fills on the wall clock.
        await page.keyboard.down('Enter');
        await cinematicBeat(page, 1600, 'the pass confirm is a HOLD — the ring fills on the wall clock, the key stays DOWN that long');
        await page.keyboard.up('Enter');
        // The POSITIVE witness: the table moved on. The bot's turn (and the
        // generation roll behind it) is what this round exists to wait for, so
        // «the viewer is no longer the one being asked» is enough — the caller
        // samples the rest. The server, polled, given the whole window.
        const movedOn = await expect.poll(async () => {
          const model = await fetchPlayerModel(request, id) as Wire;
          return (model.game ?? {}).generation !== before || model.waitingFor === undefined;
        }, {timeout: 8_000, intervals: [500]}).toBe(true).then(() => true, () => false);
        if (movedOn) {
          return true;
        }
      }
      return false;
    };

    /** Record every notification card that ever appears — RECORDED (`armWitness`: the product's own writes plus a
     *  frame tick, replace-proof), never a page-side timer sampler. The reader returns the cards standing NOW; the
     *  «every card that ever appeared» set is folded on the Node side. */
    type NotifCard = {variant: string, sign: string, band: string, text: string};
    const armRecorder = () => armWitness<Array<NotifCard>>(page, 'heat-bot-notifs', () => {
      const norm = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();
      return Array.from(document.querySelectorAll('.con-notif')).map((el) => ({
        variant: Array.from(el.classList).find((c) => c.startsWith('notification-card--variant-')) ?? '',
        sign: Array.from(el.classList).find((c) => c.startsWith('con-notif--sign-')) ?? '',
        band: norm((el.querySelector('.con-notif__you') as HTMLElement | null)?.innerText),
        text: norm((el as HTMLElement).innerText).slice(0, 200),
      }));
    }, {max: 20_000});
    const everyCard = (records: ReadonlyArray<Array<NotifCard>>): Array<NotifCard> => {
      const byKey = new Map<string, NotifCard>();
      for (const card of records.flat()) {
        byKey.set(`${card.variant}|${card.sign}|${card.band}|${card.text}`, card);
      }
      return [...byKey.values()];
    };

    let moved: {steps: number, heat: number} | undefined;
    let seenCards: Array<NotifCard> = [];

    await openConsole(page, id, '');
    await waitForBoardHome(page, 30);
    const notifs = await armRecorder();

    // The bot's Solo Delta Project resolution fires on its FIRST turn of a
    // generation, and its Power / associated-tag tracks only become eligible
    // after it has revealed a few cards — so this walks generations, passing
    // each one, until the marker actually moves.
    for (let round = 0; round < 16 && moved === undefined; round++) {
      const before = await sample();
      // ⚠️ REPORTED, NOT ASSERTED — deliberately. A pass that does not take is
      // a real weakness (half of them used to be lost in silence: generation 9
      // after sixteen rounds), but the wheel refuses it for an HONEST reason —
      // «Сначала завершите текущее действие», i.e. the viewer still owes
      // something this driver does not settle. Failing here would trade a
      // silent loss for a red test on a cause outside this spec's subject, so
      // the round is simply spent and SAID; the outer budget still decides.
      if (!await passViaPage()) {
        // A refusal names the state it was refused in — a pass that «did
        // nothing» and a viewer who still owes a prompt look identical
        // otherwise, and that is what hid the lost passes for so long.
        const m = await fetchPlayerModel(request, id) as Wire;
        console.log(`[pass] the viewer's pass never took at generation ${before.generation}`,
          `— phase ${m.game?.phase}, waitingFor ${m.waitingFor?.type ?? '(none)'} «${titleOf(m.waitingFor as Wire)}»`);
        // THE RESEARCH BUY IS NOT THIS SPEC'S SUBJECT — the bot's movement is.
        // Every generation turnover hands the viewer «Select card(s) to buy»,
        // and while it stands the wheel honestly refuses «Пас». On a slow CI
        // runner those refusals used to eat the WHOLE 16-round budget (3/3
        // attempts red). Answer it the way any pregame prompt is answered —
        // over the API, buy nothing — and let the pass land next round. The
        // console repaints from the poll; nothing here touches the page.
        if (m.game?.phase === 'research' && m.waitingFor?.type === 'card') {
          await sendPlayerInput(request, id, {type: 'card', cards: []});
          console.log('[pass] answered the research buy over the API (bought nothing)');
        }
      }
      // The SERVER, polled (≈ 30 s): the bot's marker moved inside this generation, or the round rolled over without
      // a move (try the next one). The sample that decided is kept — a pair inside ONE generation is the reading.
      const decided: {cur?: BotSample} = {};
      await expect.poll(async () => {
        const cur = await sample();
        decided.cur = cur;
        return (cur.botPosition > before.botPosition && cur.generation === before.generation) || cur.generation !== before.generation;
      }, {timeout: 30_000, intervals: [500]}).toBe(true).catch(() => undefined);
      const cur = decided.cur;
      if (cur !== undefined && cur.botPosition > before.botPosition && cur.generation === before.generation) {
        moved = {steps: cur.botPosition - before.botPosition, heat: cur.heat - before.heat};
      }
      if (moved === undefined) {
        await waitForBoardHome(page, 40);
      }
    }

    // Let the turn card present before reading what was recorded — a STATE of the record (bounded).
    if (moved !== undefined) {
      const steps = moved.steps;
      await notifs.waitFor((cards) => cards.some((n) => n.band.includes(`+${steps}`)), {timeoutMs: 25_000}).catch(() => undefined);
    }
    seenCards = everyCard(await notifs.values());

    expect(moved, 'MarsBot never advanced on the Hydronetwork').toBeDefined();
    // ONE heat per ACTUAL row the bot took — the same rule a human move obeys,
    // read across a pair of samples inside ONE generation (the generation
    // change converts energy to heat and would drown the reading).
    expect(moved!.heat, `bot advanced ${moved!.steps} row(s)`).toBe(moved!.steps);

    // ── The bot's own turn card LEADS with the viewer's gain — the ordinary
    //    affected-player mechanism, no card-specific bus. ──
    const told = seenCards.find((n) => n.band.includes(`+${moved!.steps}`));
    expect(told, `no card carrying +${moved!.steps} reached the owner; seen: ${JSON.stringify(seenCards)}`)
      .toBeDefined();
    // The card's SIGN describes the WHOLE bot turn, not this one gain: a turn
    // that pays the viewer a heat AND takes something from them is honestly
    // `mixed` (`signOf` — gains and losses both present). The claim here is
    // that the gain is part of the card's reading, so both gain-carrying
    // signs pass; `negative`/`neutral` would mean the +N never reached it.
    expect(['con-notif--sign-positive', 'con-notif--sign-mixed'],
      `the gain is part of the card's reading (sign ${told!.sign})`).toContain(told!.sign);
    expect(told!.variant, 'it is the BOT TURN card — no separate bus').toBe('notification-card--variant-bot-turn');
    await shoot(page, '06-bot-turn-notification');
  });
});
