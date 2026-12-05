import {test, expect, Page, APIRequestContext} from './consoleTest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {bootSeededGame, press, settle} from './consoleStart';
import {armWitness} from './witness';
import {readSettled} from './settledRead';

/**
 * THE STANDARD-PROJECTS WORKSPACE IS ONE FLOW (the North-Star migration).
 *
 * The acceptance contract this spec fences:
 *  · the workspace OWNS the whole action: «Колония» and «Продажа патентов»
 *    open as NESTED STEPS inside the very same panel (`.con-stdp .con-colonies`
 *    / `.con-stdp .con-hand`), never as lateral screens;
 *  · B before the commit returns to the SAME list — same focused row, same
 *    money (pay-on-commit: nothing is spent until the target commits);
 *  · a placement project yields to the board and a CANCELLED placement
 *    reopens the list on the very row the player left;
 *  · a TERMINAL project commits from the root with a short committed beat and
 *    closes the whole workspace by itself — no second confirm, and rapid
 *    double-presses cannot submit twice (input is absorbed by phase);
 *  · the focused row's guaranteed result reads in the SHARED chip language
 *    (`.action-effect-chip` — the same component every composer renders);
 *  · the hand-dock PACK is covered by the panel (z under the band), never
 *    painted over the workspace.
 *
 * Every frame-level claim (the step's first painted frame, the commit phrase,
 * the stack's shapes) is RECORDED from before the press that starts it
 * (`armWitness`, FLAKE ZERO) — never a page-side rAF / timer sampler, which a
 * starved renderer can blind or a reload can kill.
 */

const OUT = path.resolve('screenshots', 'stdp-workspace');

function newGameConfig() {
  return {
    players: [{name: 'StdpFlow', color: 'red', beginner: false, handicap: 0, first: true}],
    expansions: {
      corpera: true, promo: false, venus: false, colonies: true,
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
  };
}

async function shoot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(OUT, {recursive: true});
  await page.screenshot({path: path.join(OUT, `${name}.png`)});
}

async function createGame(request: APIRequestContext): Promise<string> {
  const created = await request.post('/api/creategame', {data: newGameConfig()});
  expect(created.ok(), `create-game failed: ${created.status()} ${await created.text()}`).toBeTruthy();
  const model = await created.json() as {players: Array<{id: string}>};
  return model.players[0].id;
}

const focusedRow = async (page: Page) =>
  (await page.locator('.con-stdp__card--focused .con-stdp__name').textContent().catch(() => '')) ?? '';

/**
 * The viewer's M€, read from the SERVER — the authority for «was anything
 * spent». It used to read the workspace header's wallet block; that block is
 * gone by design (the whole projected transaction lives in the status rail
 * now), and a DOM probe for a removed element does not fail fast — it waits
 * out the whole test timeout.
 */
async function serverMegacredits(request: APIRequestContext, playerId: string): Promise<number> {
  const view = await (await request.get(`/api/player?id=${playerId}`))
    .json() as {thisPlayer: {megacredits: number}};
  const mc = view.thisPlayer?.megacredits;
  expect(typeof mc, 'the player view must carry the viewer`s own M€').toBe('number');
  return mc;
}

/** The status rail's chips, as text — the ONE place the projection reads. */
const railChips = async (page: Page) =>
  (await page.locator('.con-stdp__context-chips .action-effect-chip').allTextContents())
    .map((t) => t.replace(/\s+/g, ' ').trim());

/** Walk the 2-column grid until the focused row matches: home to the top-left
 *  corner first, then snake through both columns (a blind cyclic walk can trap
 *  itself on the full-width last row). */
async function focusRow(page: Page, re: RegExp): Promise<void> {
  const snake = [
    'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowDown',
    'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowDown',
  ];
  for (let i = 0; i < 6 && !re.test(await focusedRow(page)); i++) {
    await press(page, 'ArrowUp', 200);
  }
  if (!re.test(await focusedRow(page))) {
    await press(page, 'ArrowLeft', 200);
  }
  for (let i = 0; i < snake.length && !re.test(await focusedRow(page)); i++) {
    await press(page, snake[i], 240);
  }
  await expect.poll(async () => re.test(await focusedRow(page)), {message: `could not focus ${re}`}).toBeTruthy();
}

async function openStdProjects(page: Page): Promise<void> {
  await press(page, 'Comma', 1100);
  await press(page, 'Enter', 1400);
  await page.waitForSelector('.con-stdp', {timeout: 15_000});
}

test('the Standard-Projects workspace owns the whole flow (nested steps, B-returns, terminal beat)', async ({page, request}) => {
  test.setTimeout(420_000);
  const playerId = await createGame(request);
  await bootSeededGame(page, request, playerId, {buy: 2, keepColony: 'Pluto'});
  await settle(page);

  await openStdProjects(page);

  // ── BROWSE: the WHOLE projected transaction reads in the status rail, in
  // the shared chip language, and the HUD carries the pre-select ghost ring. ──
  // (The rail republishes a frame after the cursor lands — read by a poll.)
  await focusRow(page, /астероид/i);
  await expect.poll(async () => (await railChips(page)).length,
    {message: 'the rail must carry the M€ chip AND the parameter chip — one transaction, one place'})
    .toBeGreaterThanOrEqual(2);
  await expect.poll(async () => (await railChips(page)).some((t) => /→/.test(t)),
    {message: 'the projection reads as current → resulting, like every other workspace'}).toBeTruthy();
  await expect.poll(() => page.locator('.con-stdp__wshead .con-wshead__trailing').count(), {message: 'the header must NOT carry a second copy of the money preview'}).toBe(0);
  await expect.poll(() => page.locator('.con-status__param--ghost').count(), {message: 'the affected HUD readout must carry the pre-select ghost ring'}).toBe(1);
  // The pay-on-commit projects additionally name their NEXT STEP.
  await focusRow(page, /город/i);
  await expect.poll(async () => ((await page.locator('.con-stdp__context-next').textContent().catch(() => '')) ?? '').length,
    {message: 'a target project must name its next step'}).toBeGreaterThan(0);
  // NO CARD PIXEL BETWEEN A FULL SHEET AND THE BAR. The sheet stops a lane short of the command bar, and the docked
  // hand's bodies reach above the bar's top edge: in the lane stood the very tops of their backs (13 px at 4K). While
  // a dock-cover sheet stands the bodies' layer is not painted above the bar — read off its own clip, at rest.
  const lane = await readSettled(page, () => page.evaluate(() => {
    const layer = document.querySelector<HTMLElement>('.con-handreveal-layer');
    const bar = document.querySelector<HTMLElement>('.con-cmdbar');
    if (layer === null || bar === null) {
      return {barTop: -1, layerHeight: -1, bodies: 0, above: false, clip: ''};
    }
    const barTop = bar.getBoundingClientRect().top;
    const bodies = Array.from(layer.children).map((el) => el.getBoundingClientRect()).filter((r) => r.width > 8 && r.height > 8);
    return {
      barTop: Math.round(barTop * 10) / 10,
      layerHeight: Math.round(layer.getBoundingClientRect().height * 10) / 10,
      bodies: bodies.length,
      above: bodies.some((r) => r.top < barTop - 1),
      clip: getComputedStyle(layer).clipPath,
    };
  }), {message: 'the docked bodies and their layer under the standing sheet'});
  console.log('[dock lane]', JSON.stringify(lane));
  expect(lane.above, `the premise: a docked body reaches above the bar's top edge (${lane.bodies} bodies)`).toBe(true);
  // The clip's top inset: `inset(calc(100% - Npx) …)` of the layer's own height — where the layer stops being painted.
  const cutPx = /^inset\(calc\(100% - ([\d.]+)px\)/.exec(lane.clip)?.[1];
  expect(cutPx, `the layer is cut by a shape while the sheet stands · «${lane.clip}»`).toBeDefined();
  expect(Math.abs(lane.layerHeight - Number(cutPx) - lane.barTop), 'the docked bodies are not painted above the bar: the cut stands at its top edge (px)')
    .toBeLessThanOrEqual(1);
  await shoot(page, '01-browse-previews');

  // ── THE COLONY STEP: nested INSIDE the same panel; B cancels for free. ──
  const before = await serverMegacredits(request, playerId);
  await focusRow(page, /колония/i);
  // NO DOUBLE REVEAL. The hosted surface is teleported in, so it is painted on
  // the frame it mounts: a JS reveal had to hide it first, and that showed as
  // «весь embedded workspace мигает» (content up → hidden → cascaded back).
  // Its first painted frame must therefore already be transparent.
  // RECORDED from before the press, `settled` — the state a task LEAVES is
  // the state a frame can paint (a mount and its reveal's first write in one
  // task are one painted frame, never two), and an ORDER claim («never back
  // down once risen») is judged on exactly those states.
  const stepFade = await armWitness<number | null>(page, 'stdp-step-opacity', () => {
    const el = document.querySelector('.con-stdp__step > *');
    return el === null ? null : Number(getComputedStyle(el).opacity);
  }, {settled: true});
  await press(page, 'Enter', 2200);
  await page.waitForSelector('.con-stdp .con-colonies', {timeout: 15_000});
  await settle(page); // the entrance is over — the record holds every state it painted
  const stepOpacity = (await stepFade.stop()).map((s) => s.v).filter((v): v is number => v !== null);
  expect(stepOpacity.length, 'the step must have been recorded while it entered').toBeGreaterThan(0);
  expect(stepOpacity[0], 'the step`s FIRST painted frame must be transparent — never shown then hidden')
    .toBeLessThan(0.2);
  // …and it must never go back down once it has risen (that dip IS the blink).
  const peak = stepOpacity.reduce((m, v) => Math.max(m, v), 0);
  const afterPeak = stepOpacity.slice(stepOpacity.findIndex((v) => v >= peak - 0.01));
  expect(Math.min(...afterPeak), 'the step must not dip back once it is up').toBeGreaterThan(peak - 0.05);
  await expect.poll(() => page.locator('.con-colonies').count(), {message: 'the colony step must exist'}).toBe(1);
  await expect.poll(() => page.locator('.con-stdp .con-colonies').count(), {message: 'the colony pick must stand INSIDE the std-projects workspace, never as a lateral screen'}).toBe(1);
  // The crumb is the HOST's: root stays, the tail advances.
  await expect(page.locator('.con-stdp .con-wshead__root')).toHaveText(/стандартные проекты/i);
  await shoot(page, '02-colony-step');
  await press(page, 'Escape', 2600); // B = server-side cancel (pay-on-commit)
  await page.waitForSelector('.con-stdp .con-colonies', {state: 'detached', timeout: 15_000});
  await expect.poll(() => page.locator('.con-stdp').count(), {message: 'the workspace must survive the cancel'}).toBe(1);
  await expect.poll(() => focusedRow(page), {message: 'the cancel must return to the very row'}).toMatch(/колония/i);
  expect(await serverMegacredits(request, playerId), 'a cancelled colony pick must spend NOTHING').toBe(before);
  await shoot(page, '03-colony-cancelled-back');

  // ── THE SALE STEP: the hand nested inside; B folds back with nothing sold. ──
  await focusRow(page, /продажа патентов/i);
  await press(page, 'Enter', 1800);
  await page.waitForSelector('.con-stdp .con-hand', {timeout: 15_000});
  await shoot(page, '04-sale-step');
  await press(page, 'Escape', 1200);
  await page.waitForSelector('.con-stdp .con-hand', {state: 'detached', timeout: 15_000});
  await expect.poll(() => focusedRow(page), {message: 'the fold must return to the sale row'}).toMatch(/продажа патентов/i);
  expect(await serverMegacredits(request, playerId), 'a folded sale must gain NOTHING').toBe(before);

  // ── THE PLACEMENT STEP: the board serves it; a cancel REOPENS the list on
  // the very row the player left. ──
  await focusRow(page, /город/i);
  await press(page, 'Enter', 2600);
  await page.waitForSelector('.con-stdp', {state: 'detached', timeout: 15_000});
  await shoot(page, '05-city-placement');
  await press(page, 'Escape', 2600); // B = cancel placement (server restores the menu)
  await page.waitForSelector('.con-stdp', {timeout: 15_000});
  await expect.poll(() => focusedRow(page), {message: 'the cancelled placement must reopen on the same row'}).toMatch(/город/i);
  expect(await serverMegacredits(request, playerId), 'a cancelled placement must spend NOTHING').toBe(before);
  await shoot(page, '06-city-cancelled-back');

  // ── THE COLONY COMMIT: the build's own follow-ups finish INSIDE the step,
  // and the whole flow then leaves in ONE splice — never a frame in which the
  // parent list stands alone (the «вспышка списка» acceptance rule). ──
  await focusRow(page, /колония/i);
  await press(page, 'Enter', 2200);
  await page.waitForSelector('.con-stdp .con-colonies', {timeout: 15_000});
  // The stack's SHAPE, RECORDED from before the commit (`settled` — an ORDER
  // claim is judged on what a task leaves, the state a frame can paint); the
  // record keeps a shape only when it changes, so it IS the sequence.
  const stack = await armWitness<string>(page, 'stdp-stack-shape', () => {
    const fn = (window as unknown as {__conColonyDiag?: () => {stack?: Array<{kind: string}>}}).__conColonyDiag;
    return (fn === undefined ? [] : fn().stack ?? []).map((f) => f.kind).join('+');
  }, {settled: true});
  await press(page, 'Enter', 1600); // descend into the focused colony
  await press(page, 'Enter', 2000); // A = build (the flow's atomic commit)
  // The flow's end is a STATE — the stack empties once the build settles
  // (bounded); the verdict below reads the record, whatever it holds.
  await stack.waitFor((shape) => shape === '', {timeoutMs: 30_000}).catch(() => undefined);
  await settle(page, {timeoutMs: 30_000});
  const shapes = (await stack.stop()).map((s) => s.v);
  console.log('── std-projects stack shapes ──', shapes.join(' → '));
  const afterStep = shapes.slice(shapes.findIndex((s) => s.includes('colonies')) + 1);
  expect(afterStep.includes('standard-projects'),
    `the parent list must never stand alone after the commit — saw ${shapes.join(' → ')}`).toBeFalsy();
  expect(shapes[shapes.length - 1], 'the whole flow must be gone once the build settles').toBe('');
  await shoot(page, '07-after-colony-build');

  // ── THE DOCK PACK is COVERED by the panel (never painted over it). ──
  await openStdProjects(page);
  const packZ = await page.evaluate(() => {
    const pack = document.querySelector('.con-handdock__pack');
    return pack === null ? '' : getComputedStyle(pack).zIndex;
  });
  expect(Number(packZ), 'the dock pack must sit UNDER the band surfaces while the workspace is open')
    .toBeLessThan(11480);
  // …and since the single-owner rework the pack's CARDS are bodies on the
  // reveal layer — the cover contract must drop the LAYER too, or the
  // docked fan paints over the panel (the v2 edition of the same leak).
  const layerZ = await page.evaluate(() => {
    const layer = document.querySelector('.con-handreveal-layer');
    return layer === null ? '' : getComputedStyle(layer).zIndex;
  });
  expect(Number(layerZ), 'the bodies layer (the docked fan) must sit UNDER the band surfaces too')
    .toBeLessThan(11480);

  // ── THE TERMINAL COMMIT: one press, a committed beat, then the workspace
  // closes itself — and a rapid double-press cannot submit twice. ──
  const beforeTerminal = await serverMegacredits(request, playerId);
  await focusRow(page, /электростанция/i);
  // Record the commit PHRASE as it plays: the press pose must appear before
  // the gold, the gold must be an animated sweep rather than a class swap,
  // and the row must never fall back to its available/green pose on the way
  // out. RECORDED from before the press (`armWitness`, `settled` — an ORDER
  // claim on the states a frame can paint) — a runner-side poll misses frames,
  // and so did a page-side rAF sampler on a starved renderer.
  const phrase = await armWitness<string>(page, 'stdp-commit-phrase', () => {
    const row = document.querySelector('.con-stdp__card--pressing, .con-stdp__card--committing, .con-stdp__card--committed');
    const pose = row === null ? '' :
      row.classList.contains('con-stdp__card--pressing') ? 'press' :
        row.classList.contains('con-stdp__card--committing') ? 'gold-sweep' : 'committed';
    const sweep = document.querySelector('.con-stdp__card--committing .con-stdp__rail-sweep');
    const sweeping = sweep !== null && getComputedStyle(sweep).opacity !== '0';
    return pose === 'gold-sweep' ? `gold-sweep:${sweeping ? 'live' : 'idle'}` : pose;
  }, {settled: true});
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter'); // absorbed by the executing phase
  await page.keyboard.press('Enter');
  // Wait for the PHRASE to be under way — any of its poses. (Waiting for the
  // `--committed` class specifically is a race against a ~300 ms window; the
  // record above is the honest account of what actually played.)
  await page.waitForSelector(
    '.con-stdp__card--pressing, .con-stdp__card--committing, .con-stdp__card--committed',
    {timeout: 10_000});
  await shoot(page, '07-terminal-commit-beat');
  await page.waitForSelector('.con-stdp', {state: 'detached', timeout: 10_000});
  // The poses in order: the empty «no phrase row» states dropped, repeats collapsed (the sampler's own fold).
  const poses = (await phrase.stop()).map((s) => s.v).filter((tag) => tag !== '')
    .filter((tag, i, all) => i === 0 || all[i - 1] !== tag);
  console.log('── commit phrase ──', poses.join(' → '));
  expect(poses[0], 'the press must answer FIRST — before any gold').toBe('press');
  expect(poses.some((p) => p.startsWith('gold-sweep')),
    'the green → gold transition must be an animated sweep, not a class swap').toBeTruthy();
  expect(poses[poses.length - 1], 'the row must leave in its COMMITTED pose, never back to green')
    .toBe('committed');
  await settle(page); // the workspace's leave and the payment's flights are over
  await openStdProjects(page);
  expect(await serverMegacredits(request, playerId),
    'Power Plant (11 M€) must be paid exactly ONCE — a double-press must not double-submit')
    .toBe(beforeTerminal - 11);
  await shoot(page, '08-after-terminal');
});
