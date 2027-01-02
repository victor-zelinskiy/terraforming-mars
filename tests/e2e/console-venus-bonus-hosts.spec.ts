import * as fs from 'fs';
import * as path from 'path';
import {test, expect, Page, APIRequestContext} from './consoleTest';
import {
  answerVenusSpread, openVenusStep, venusOwed, bootFixture, bootFixtureSeats, crumbText, fetchPlayerModel, focusCard, openActionFocus, openCardActions, playCardFromHand, press,
  pressUntil, reloadConsole, settle, walkFocusUntil,
} from './consoleStart';
import {readSettled} from './settledRead';
import {armWitness, witnessOf} from './witness';
import {enterSittingByPass, parliament, strandedReports, armLeakWitness, turnTo, waitSittingAtRest} from './parliamentDrive';

/**
 * THE VENUS BONUS IS A STEP OF ITS HOST (P89 · ledger EE — the owner's law of 2026-11-01: «бонус шкалы Венеры ВСЕГДА
 * встраивается embedded в ту поверхность, где сработал»), the TV profile. Every door a Venus step can come through, on
 * the ALTERNATIVE board (the creator's default): the question stands INSIDE the workspace the press was made in — the
 * same `ConsoleVenusBonus` teleported into the host's zone, its stage named by the host's crumb («… › БОНУС ВЕНЕРЫ»),
 * never a band of its own (`.con-lanes.con-ws`) — is answered there, and the workspace then leaves. With no host (a
 * reload mid-bonus) the band stands on its own, after the board told the step.
 *
 * Screens under screenshots/venus-bonus-hosts/.
 */
const OUT = path.resolve('screenshots', 'venus-bonus-hosts');
const PRESET = {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'} as const;
const ACTION_COMPOSER = '.con-cardactions__stagewrap .con-composer--stage';
const SHUTTLES = 'Venus Shuttles';
const LAW = 'RDX_SCIENTISTS_RD_FUNDING';

type Wire = {
  thisPlayer: {megacredits: number, steel: number, titanium: number, plants: number, energy: number, heat: number,
    tableau: Array<{name: string, resources?: number}>},
  game: {venusScaleLevel: number},
  waitingFor?: {venusBonusPrompt?: {kind: string}},
};
const wireOf = async (request: APIRequestContext, id: string): Promise<Wire> => await fetchPlayerModel(request, id) as unknown as Wire;
const stock = (w: Wire) => w.thisPlayer.megacredits + w.thisPlayer.steel + w.thisPlayer.titanium + w.thisPlayer.plants +
  w.thisPlayer.energy + w.thisPlayer.heat;

async function shoot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(OUT, {recursive: true});
  await page.screenshot({path: path.join(OUT, `${PRESET.id}-${name}.png`)});
}

/**
 * The HOSTED witness, RECORDED (FLAKE ZERO — `armWitness`, armed before the press): whether a STANDALONE bonus band
 * (`.con-lanes.con-ws`) ever stood while the test ran, and where the hosted surface first appeared.
 */
type BonusSeen = {band: boolean, hosted: string};
const BONUS_WITNESS = 'venus-bonus-band';
async function armBonusWitness(page: Page): Promise<void> {
  await armWitness<BonusSeen>(page, BONUS_WITNESS, () => {
    const hosted = document.querySelector('.con-venus[data-venus-bonus-embedded]');
    return {
      band: document.querySelector('.con-lanes.con-ws') !== null,
      hosted: hosted === null ? '' :
        hosted.closest('.con-cardactions') !== null ? 'card-actions' :
          hosted.closest('.con-hand') !== null ? 'hand' :
            hosted.closest('.con-stdp') !== null ? 'standard-projects' :
              hosted.closest('.con-colonies') !== null ? 'colonies' :
                hosted.closest('.con-parl') !== null ? 'parliament' : 'elsewhere',
    };
  });
}
/** What the bonus witness recorded: how many distinct moments showed a standalone band, and the FIRST host. */
async function bonusRecord(page: Page): Promise<{band: number, hosted: string}> {
  const seen = await witnessOf<BonusSeen>(page, BONUS_WITNESS).values();
  return {band: seen.filter((v) => v.band).length, hosted: seen.find((v) => v.hosted !== '')?.hosted ?? ''};
}

/**
 * THE CELL WITNESS (PL-1436), RECORDED: every transfer chip at its FIRST placed pose — its icon and its centre — beside
 * the centre of the bonus cell `key` (`.bonus-zone[data-arc-marker]`). The chosen resource must be born ON the cell the
 * step reached. The reader keeps each chip's first pose on the page (a `WeakMap` — the element's identity), so the
 * recording changes only when a chip is BORN, whatever the frame rate.
 */
type CellChip = {id: number, icon: string, x: number, y: number};
type CellSeen = {cell: {x: number, y: number, w: number} | null, chips: Array<CellChip>};
const CELL_WITNESS = 'venus-bonus-cell';
async function armCellWitness(page: Page, key: string): Promise<void> {
  await armWitness<CellSeen, string>(page, CELL_WITNESS, (cellKey) => {
    const w = window as unknown as {__tmCellFirst?: WeakMap<Element, CellChip>, __tmCellSeq?: number};
    const first = (w.__tmCellFirst ??= new WeakMap<Element, CellChip>());
    const box = document.querySelector(`.bonus-zone[data-arc-marker="${cellKey}"]`)?.getBoundingClientRect();
    const chips: Array<CellChip> = [];
    document.querySelectorAll('.con-transfer__chip').forEach((chip) => {
      let seen = first.get(chip);
      if (seen === undefined) {
        const b = chip.getBoundingClientRect();
        // The director PLACES a chip (its transform written) before it shows it; the bare insertion sits at the layer's
        // origin and says nothing about where the token is born.
        if (b.width < 1 || getComputedStyle(chip).transform === 'none') {
          return;
        }
        const icon = chip.querySelector('.con-transfer__icon')?.className ?? (chip.querySelector('.con-transfer__amt--mc') !== null ? 'megacredits' : '');
        w.__tmCellSeq = (w.__tmCellSeq ?? 0) + 1;
        seen = {id: w.__tmCellSeq, icon: String(icon), x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2)};
        first.set(chip, seen);
      }
      chips.push(seen);
    });
    return {
      cell: box !== undefined && box.width > 1 ? {x: Math.round(box.left + box.width / 2), y: Math.round(box.top + box.height / 2), w: Math.round(box.width)} : null,
      chips,
    };
  }, {args: key});
}
/** Every chip ever born (first pose, per document), and the bonus cell as last measured. */
async function cellRecord(page: Page): Promise<{chips: Array<CellChip>, cell?: {x: number, y: number, w: number}}> {
  const samples = await witnessOf<CellSeen>(page, CELL_WITNESS).samples();
  const chips = new Map<string, CellChip>();
  for (const s of samples) {
    for (const c of s.v.chips) {
      chips.set(`${s.doc}:${c.id}`, chips.get(`${s.doc}:${c.id}`) ?? c);
    }
  }
  const cell = [...samples].reverse().find((s) => s.v.cell !== null)?.v.cell ?? undefined;
  return {chips: [...chips.values()], cell};
}
/**
 * Every chip that is NOT the bonus's: the stands pick STEEL, a resource neither the press (its price is M€) nor the
 * step's rating (the TR sprite) ever moves — so the witness tells the bonus's own token apart by its icon alone.
 */
function isRatingIcon(icon: string): boolean {
  return !icon.includes('steel');
}
async function expectBornOnCell(page: Page, key: string): Promise<void> {
  await expect.poll(async () => (await cellRecord(page)).chips.filter((c) => !isRatingIcon(c.icon)).length,
    {timeout: 45_000, message: `a resource token was born (cell ${key})`}).toBeGreaterThan(0);
  const w = await cellRecord(page);
  const chip = w.chips.find((c) => !isRatingIcon(c.icon))!;
  expect(w.cell, `the cell ${key} was on screen`).toBeDefined();
  const dist = Math.hypot(chip.x - w.cell!.x, chip.y - w.cell!.y);
  expect(dist, `the chosen resource is born ON the cell ${key} (chip ${JSON.stringify(chip)} · cell ${JSON.stringify(w.cell)})`)
    .toBeLessThanOrEqual(Math.max(48, w.cell!.w * 2));
}

/** The bonus stands hosted, named by the host's crumb; answer it (A on the focused lane, X collects); the host leaves. */
async function answerHostedBonus(page: Page, request: APIRequestContext, id: string, host: string, hostSel: string, shot: string): Promise<void> {
  await expect(page.locator(`${hostSel} .con-venus[data-venus-bonus-embedded]`), `the bonus stands INSIDE the ${host} workspace`)
    .toBeVisible({timeout: 45_000});
  await expect.poll(() => crumbText(page), {timeout: 10_000, message: 'the host\'s crumb names the stage'}).toMatch(/бонус венеры/i);
  await expect(page.locator('[data-venus-step]'), 'the step that earned it is read').toContainText(/→/);
  await shoot(page, `${shot}-hosted`);
  const before = await wireOf(request, id);
  expect(before.waitingFor?.venusBonusPrompt?.kind, 'the server asks the bonus').toBeDefined();
  await press(page, 'ArrowDown', 300); // STEEL — a resource the press itself never moves (the witness tells it apart)
  await press(page, 'Enter', 500);
  // act → verify → retry (D): X is pressed again only while the SERVER still asks the bonus a whole window later.
  expect(await pressUntil(page, 'KeyX', async () => (await wireOf(request, id)).waitingFor?.venusBonusPrompt === undefined,
    {tries: 6, settleMs: 4000}), 'X collects the bonus').toBe(true);
  const after = await wireOf(request, id);
  expect(stock(after), 'one standard resource collected').toBeGreaterThanOrEqual(stock(before) + 1);
  await expect(page.locator(`${hostSel} .con-venus`), 'the host leaves with the answered step').toHaveCount(0, {timeout: 30_000});
  const w = await bonusRecord(page);
  expect(w.hosted, 'the hosted surface stood in its own host').toBe(host);
  expect(w.band, 'no standalone bonus band ever stood').toBe(0);
  await shoot(page, `${shot}-done`);
}

/** LT → the standard projects, the snake to Air Scrapping, A runs it (the 16 → 18 % step and the live bonus). */
async function runAirScrapping(page: Page, request: APIRequestContext, id: string): Promise<void> {
  await press(page, 'Comma', 1100);
  await press(page, 'Enter', 1400);
  await expect(page.locator('.con-stdp'), 'the standard projects open').toHaveCount(1, {timeout: 15_000});
  const focused = async () => (await page.locator('.con-stdp__card--focused .con-stdp__name').textContent().catch(() => '')) ?? '';
  // The project grid is 2-D: the snake of `console-stdp-workspace` (up to the top, then row by row both ways).
  const target = /очистк|scrapping/i;
  for (let i = 0; i < 6 && !target.test(await focused()); i++) {
    await press(page, 'ArrowUp', 200);
  }
  const snake = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowDown',
    'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowRight'];
  for (let i = 0; i < snake.length && !target.test(await focused()); i++) {
    await press(page, snake[i], 240);
  }
  expect(await focused(), 'the Air Scrapping row is focused').toMatch(target);
  expect(await pressUntil(page, 'Enter', async () => (await wireOf(request, id)).game.venusScaleLevel === 18, {tries: 3, settleMs: 1500}),
    'A runs the project').toBe(true);
}

/**
 * THE REPEAT, COMPOSED (P89 · EL): A opens the repeat bridge (the ДЕЙСТВИЯ КАРТ list in repeat mode), A takes the copied
 * action, its own composer stands with the bonus's spread — laid out on steel — and its commit hands the composed answer
 * back into the copier's slot (`[data-composer-repeat-name]`).
 */
async function composeRepeat(page: Page, shot: string): Promise<void> {
  const slotFilled = async () => await page.locator('[data-composer-repeat-name]').count() > 0;
  for (let i = 0; i < 10 && !await slotFilled(); i++) {
    if (await venusOwed(page)) {
      await shoot(page, `${shot}-copied-spread`);
      expect(await answerVenusSpread(page, 'steel'), 'the copied composer\'s bonus laid out').toBe(true);
      continue;
    }
    await press(page, 'Enter', 900);
  }
  expect(await slotFilled(), 'the composed repeat lands in the copier\'s slot').toBe(true);
  await settle(page, {timeoutMs: 15_000});
}

async function focusShuttles(page: Page): Promise<void> {
  await openCardActions(page);
  const focused = () => page.evaluate(() => document.querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') ?? '');
  const moves = ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowDown'];
  for (let i = 0; i < 18 && (await focused()) !== SHUTTLES; i++) {
    await press(page, moves[i % moves.length], 260);
  }
  expect(await focused(), 'the P89 tile is focused').toBe(SHUTTLES);
  await openActionFocus(page);
  await settle(page);
}

async function commitComposer(page: Page): Promise<void> {
  for (let i = 0; i < 8 && await page.locator(`${ACTION_COMPOSER} .con-composer__cta--focused`).count() === 0; i++) {
    await press(page, 'ArrowDown', 200);
  }
  await press(page, 'Enter', 400);
}

test.describe(`the Venus bonus is a step of its host · ${PRESET.id}`, () => {
  test.use({viewport: PRESET.viewport});

  test('H1 «ДЕЙСТВИЯ КАРТ»: P89 at 16 % → the bonus is PRE-SELECTED in the setup (P89 · EL), the batch answers it, the steel comes off its cell', async ({page, request}) => {
    test.setTimeout(300_000);
    const id = await bootFixture(page, request, 'venus-shuttles-alt16', {query: PRESET.query});
    await armBonusWitness(page);
    await focusShuttles(page);
    const row = page.locator(`${ACTION_COMPOSER} [data-venus-bonus-row]`);
    await expect(row, 'the bonus is ONE ROW of the setup — before the commit').toBeVisible({timeout: 15_000});
    await expect(row.locator('[data-venus-step]'), 'the row reads the raise that earns it').toContainText(/16\s*%\s*→\s*18\s*%/);
    await shoot(page, 'H1-row');
    // THE INNER STEP (P89 · EM): A enters it — the crumb names it, the grid is 2 × 3, the dial's pills say LB/RB.
    expect(await openVenusStep(page), 'A enters the inner step').toBe(true);
    const inner = page.locator(`${ACTION_COMPOSER} [data-venus-inner]`);
    await expect(inner.locator('[data-venus-spread]')).toHaveAttribute('data-venus-spread-left', '1');
    await expect(inner.locator('[data-lane-resource]'), 'six standard resources').toHaveCount(6);
    await expect(inner.locator('[data-venus-dial-hint]'), 'the LB/RB hint on the grid').toBeVisible();
    await expect(inner.locator('[data-venus-wild]'), 'no 30 % OR on a 16 → 18 % step').toHaveCount(0);
    await expect.poll(() => crumbText(page), {message: 'the crumb names the inner step'}).toMatch(/бонус венеры/i);
    await press(page, 'ArrowDown', 260);
    await expect(inner, '↓ moves a ROW of the 2 × 3 grid').toHaveAttribute('data-venus-focus-index', '3');
    await press(page, 'ArrowUp', 260);
    await shoot(page, 'H1-inner');
    expect(await answerVenusSpread(page, 'steel'), 'the steel lane takes the one unit; A confirms and leaves').toBe(true);
    await expect(row.locator('[data-venus-summary-unit="steel"]'), 'the row reads the answer').toBeVisible();
    await shoot(page, 'H1-preselect');
    const before = await wireOf(request, id);
    await armCellWitness(page, 'venus-18');
    await commitComposer(page);
    await expect.poll(async () => (await wireOf(request, id)).game.venusScaleLevel, {timeout: 30_000, message: 'the step is made'}).toBe(18);
    await expect.poll(async () => (await wireOf(request, id)).thisPlayer.steel, {timeout: 30_000, message: 'the batch paid the pre-selected steel'})
      .toBe(before.thisPlayer.steel + 1);
    expect((await wireOf(request, id)).waitingFor?.venusBonusPrompt, 'no bonus is asked after the press').toBeUndefined();
    // PL-1437: the chosen resource comes OFF THE BONUS CELL — after the step's own story, on the board.
    await expectBornOnCell(page, 'venus-18');
    await expect(page.locator('.con-cardactions'), 'the workspace leaves').toHaveCount(0, {timeout: 30_000});
    await expect.poll(() => page.evaluate(() => document.querySelector<HTMLElement>('[data-scale-marker="venus"]')?.dataset.scaleMarkerAt ?? ''),
      {timeout: 30_000, message: 'the board tells the step AFTER — the marker rests on 18'}).toBe('18');
    const w = await bonusRecord(page);
    expect(w.hosted, 'no hosted bonus step ever stood — it was answered before the press').toBe('');
    expect(w.band, 'no standalone bonus band ever stood').toBe(0);
  });

  test('H2 «КАРТЫ В РУКЕ»: a Venus card played at 16 % → the bonus is PRE-SELECTED on the play sheet, the batch answers it', async ({page, request}) => {
    test.setTimeout(300_000);
    const id = await bootFixture(page, request, 'venus-bonus-play', {query: PRESET.query});
    await armBonusWitness(page);
    const before = await wireOf(request, id);
    await armCellWitness(page, 'venus-18');
    // The sheet holds its commit until the spread is laid out — the driver lays it on steel (P89 · EL).
    expect(await playCardFromHand(page, 'Neutralizer Factory', 3, {venusLane: 'steel'}), 'the card is played').toBe(true);
    await expect.poll(async () => (await wireOf(request, id)).thisPlayer.steel, {timeout: 30_000, message: 'the play\'s batch paid the pre-selected steel'})
      .toBe(before.thisPlayer.steel + 1);
    expect((await wireOf(request, id)).waitingFor?.venusBonusPrompt, 'no bonus is asked after the play').toBeUndefined();
    await expectBornOnCell(page, 'venus-18');
    const w = await bonusRecord(page);
    expect(w.hosted, 'no hosted bonus step').toBe('');
    expect(w.band, 'no standalone bonus band').toBe(0);
  });

  test('H3 «СТАНДАРТНЫЕ ПРОЕКТЫ»: Air Scrapping at 16 % → the terminal commit hosts the bonus in its step', async ({page, request}) => {
    test.setTimeout(300_000);
    const id = await bootFixture(page, request, 'venus-bonus-stdp', {query: PRESET.query});
    await armBonusWitness(page);
    await runAirScrapping(page, request, id);
    await answerHostedBonus(page, request, id, 'standard-projects', '.con-stdp', 'H3');
  });

  test('H4 «КОЛОНИИ»: a trade on the Redux «Venus» at 16 % → the bonus is PRE-SELECTED on the trade stage, the batch answers it', async ({page, request}) => {
    test.setTimeout(420_000);
    const {playerId: id} = await bootFixtureSeats(page, request, 'venus-bonus-trade', {query: PRESET.query, keepColony: 'Venus Redux'});
    await armBonusWitness(page);
    const colonies = page.locator('.con-colonies');
    for (let i = 0; i < 4 && await colonies.count() === 0; i++) {
      await press(page, 'Period', 1100);
      await press(page, 'ArrowRight', 1300);
    }
    await expect(colonies, 'the colonies open').toHaveCount(1, {timeout: 15_000});
    const tile = page.locator('.con-coltile--focused[data-test="con-colony-Venus Redux"]');
    for (let i = 0; i < 10 && await tile.count() === 0; i++) {
      await press(page, 'ArrowRight', 380);
    }
    await expect(tile, 'the Venus colony is focused').toHaveCount(1);
    await press(page, 'Enter', 2000);
    // THE BONUS IS A DECISION OF THE TRADE (P89 · EL): its row stands among «Ваши выборы»; A opens the spread.
    const row = page.locator('.con-colfocus__steprow', {hasText: /бонус венеры/i});
    await expect(row, 'the Venus bonus row stands on the trade stage').toHaveCount(1, {timeout: 15_000});
    const focusedRow = page.locator('.con-colfocus__steprow--focused', {hasText: /бонус венеры/i});
    for (let i = 0; i < 8 && await focusedRow.count() === 0; i++) {
      await press(page, 'ArrowDown', 300);
    }
    await expect(focusedRow, 'the cursor reaches the bonus row').toHaveCount(1);
    await shoot(page, 'H4-row');
    expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-colfocus [data-venus-inner]').count() > 0, {tries: 3, settleMs: 700}),
      'A opens the inner step').toBe(true);
    await expect.poll(() => crumbText(page), {message: 'the crumb names the inner step'}).toMatch(/бонус венеры/i);
    await shoot(page, 'H4-spread');
    expect(await answerVenusSpread(page, 'steel'), 'the steel lane takes the unit; A confirms back to the decisions').toBe(true);
    await expect(page.locator('.con-colfocus [data-venus-bonus-row][data-venus-answered]'), 'the row reads the answer').toBeVisible({timeout: 10_000});
    const before = await wireOf(request, id);
    await armCellWitness(page, 'venus-18');
    expect(await pressUntil(page, 'KeyX', async () => (await wireOf(request, id)).game.venusScaleLevel === 18, {tries: 3, settleMs: 2000}),
      'X confirms the trade').toBe(true);
    await expect.poll(async () => (await wireOf(request, id)).thisPlayer.steel, {timeout: 30_000, message: 'the trade\'s batch paid the bonus'})
      .toBe(before.thisPlayer.steel + 1);
    expect((await wireOf(request, id)).waitingFor?.venusBonusPrompt, 'no bonus is asked after the trade').toBeUndefined();
    await expectBornOnCell(page, 'venus-18');
    const w = await bonusRecord(page);
    expect(w.hosted, 'no hosted bonus step').toBe('');
    expect(w.band, 'no standalone bonus band').toBe(0);
  });

  test('H4′ «КОЛОНИИ» at 28 %: the trade finishes the scale — the OR, its card and the six stand whole on the trade stage, over the command bar', async ({page, request}) => {
    test.setTimeout(300_000);
    // THE DIFFERENCE: the scale stands a step under its finish, and blue has a card that takes the wild.
    await bootFixtureSeats(page, request, 'venus-bonus-trade', {query: PRESET.query, keepColony: 'Venus Redux', arrange: (save) => {
      const table = save as unknown as {venusScaleLevel: number, players: Array<{playedCards: Array<{name: string, resourceCount: number}>}>};
      table.venusScaleLevel = 28;
      table.players[0].playedCards.push({name: 'Dirigibles', resourceCount: 3});
    }});
    const colonies = page.locator('.con-colonies');
    for (let i = 0; i < 4 && await colonies.count() === 0; i++) {
      await press(page, 'Period', 1100);
      await press(page, 'ArrowRight', 1300);
    }
    await expect(colonies, 'the colonies open').toHaveCount(1, {timeout: 15_000});
    const tile = page.locator('.con-coltile--focused[data-test="con-colony-Venus Redux"]');
    expect(await pressUntil(page, 'ArrowRight', async () => await tile.count() > 0, {tries: 10, settleMs: 380}), 'the Venus colony is focused').toBe(true);
    await press(page, 'Enter', 2000);
    const row = page.locator('.con-colfocus__steprow', {hasText: /бонус венеры/i});
    await expect(row.locator('.con-venusrow__final'), 'the row says the finish').toBeVisible({timeout: 15_000});
    const said = await readSettled(page, () => row.evaluate((el) => {
      const [line, last] = [el.getBoundingClientRect(), el.querySelector('.con-venusrow__final')!.getBoundingClientRect()];
      return {over: Math.round(last.right - line.right)};
    }), {message: 'the bonus row of the trade'});
    expect(said.over, 'its last words stand inside it').toBeLessThanOrEqual(0);
    await shoot(page, 'H4f-row');
    const focusedRow = page.locator('.con-colfocus__steprow--focused', {hasText: /бонус венеры/i});
    expect(await pressUntil(page, 'ArrowDown', async () => await focusedRow.count() > 0, {tries: 8, settleMs: 300}), 'the cursor reaches the bonus row').toBe(true);
    const inner = page.locator('.con-colfocus [data-venus-inner]');
    expect(await pressUntil(page, 'Enter', async () => await inner.count() > 0, {tries: 3, settleMs: 700}), 'A opens the inner step').toBe(true);
    await expect(inner.locator('[data-venus-wild-option]'), 'the premise: the trade finishes the scale').toHaveCount(2);
    await press(page, 'Enter', 700); // «on a card» — the sole holder is the answer
    await expect(inner.locator('[data-venus-card="Dirigibles"][data-chosen]'), 'the three zones are at their fullest').toHaveCount(1);
    const stands = await readSettled(page, () => page.evaluate(() => {
      const foot = (selector: string) => Math.round(Math.max(...[...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect().bottom)));
      return {step: foot('.con-colfocus [data-venus-inner], .con-colfocus .con-wildstep__status'), stage: foot('.con-colfocus__surface')};
    }), {message: 'the finish on the trade stage'});
    expect(stands.step, `the last lane and the count of what is left stand on the stage (${stands.step} of ${stands.stage})`).toBeLessThanOrEqual(stands.stage);
    await shoot(page, 'H4f-step');
  });

  test('H5 the 30 % finish (P89 at 28 %): the inner step asks the OR first — «on a card» puts the wild on the sole holder, the grid takes the base unit', async ({page, request}) => {
    test.setTimeout(300_000);
    const id = await bootFixture(page, request, 'venus-bonus-final', {query: PRESET.query});
    await armBonusWitness(page);
    await focusShuttles(page);
    const row = page.locator(`${ACTION_COMPOSER} [data-venus-bonus-row]`);
    await expect(row, 'ONE bonus row stands').toBeVisible({timeout: 15_000});
    await shoot(page, 'H5-rows');
    const before = await wireOf(request, id);
    const floaters = (w: Wire) => w.thisPlayer.tableau.find((c) => c.name === 'Dirigibles')?.resources ?? 0;
    expect(await openVenusStep(page), 'A enters the inner step').toBe(true);
    const inner = page.locator(`${ACTION_COMPOSER} [data-venus-inner]`);
    // THE OR FIRST — it is really taken here (28 → 30 %), and it opens there.
    await expect(inner.locator('[data-venus-wild-option]'), 'the two answers of the 30 % finish').toHaveCount(2);
    await expect(inner, 'the step opens on the OR').toHaveAttribute('data-venus-focus-zone', 'wild');
    await shoot(page, 'H5-or');
    await press(page, 'Enter', 500);
    await expect(inner.locator('[data-venus-card="Dirigibles"][data-chosen]'), 'the sole holder is the answer, shown').toHaveCount(1);
    await expect(inner, 'the cursor went on to the grid').toHaveAttribute('data-venus-focus-zone', 'lane');
    await shoot(page, 'H5-card');
    // «On a card»: the sole holder is the answer, shown and marked; the cursor goes on to the grid.
    expect(await answerVenusSpread(page, 'steel', {wild: 'onCard'}), 'the wild on Dirigibles, the base unit on steel').toBe(true);
    await expect(row.locator('[data-venus-summary-card="Dirigibles"]'), 'the row reads the wild\'s card').toBeVisible();
    await shoot(page, 'H5-ready');
    await commitComposer(page);
    await expect.poll(async () => (await wireOf(request, id)).game.venusScaleLevel, {timeout: 30_000}).toBe(30);
    await expect.poll(async () => floaters(await wireOf(request, id)), {timeout: 30_000, message: 'the wild landed on Dirigibles'})
      .toBe(floaters(before) + 1);
    const after = await wireOf(request, id);
    expect(after.thisPlayer.steel, 'the base unit on steel').toBe(before.thisPlayer.steel + 1);
    expect(after.waitingFor?.venusBonusPrompt, 'no bonus is asked after the press').toBeUndefined();
    expect((await bonusRecord(page)).band, 'no standalone bonus band ever stood').toBe(0);
    await expect(page.locator('.con-cardactions'), 'the workspace leaves').toHaveCount(0, {timeout: 30_000});
  });

  test('H5′ the 30 % finish over FOURTEEN holders: «on a card» is a level of its own — the selector takes the column, pages, B back to the door', async ({page, request}) => {
    test.setTimeout(420_000);
    // The owner's 4K frame of 2026-11-03: thirteen holders squeezed into ONE strip under the OR and the grid — «места для
    // карт нет … класть на карту делать ЕЩЁ ОДНИМ вложенным шагом».
    const id = await bootFixture(page, request, 'venus-bonus-final-crowd', {query: PRESET.query});
    await focusShuttles(page);
    const before = await wireOf(request, id);
    expect(await openVenusStep(page), 'A enters the inner step').toBe(true);
    const inner = page.locator(`${ACTION_COMPOSER} [data-venus-inner]`);
    const level = page.locator(`${ACTION_COMPOSER} .con-venusstep`);
    await expect(inner, 'the step opens on the OR').toHaveAttribute('data-venus-focus-zone', 'wild');
    // «On a card» with no card yet — the pick opens AT ONCE, one level deeper.
    await press(page, 'Enter', 600);
    await expect(level, 'the pick took the step\'s place').toHaveAttribute('data-venus-level', 'pick');
    await expect(inner, 'the step stepped aside').toBeHidden();
    await expect.poll(() => crumbText(page), {message: 'the crumb goes one level deeper', timeout: 10_000}).toMatch(/БОНУС ВЕНЕРЫ · КАРТА/i);
    const pick = page.locator(`${ACTION_COMPOSER} [data-venus-pick]`);
    await expect(pick.locator('.con-ptsel__cell').first()).toBeVisible();
    await shoot(page, 'H5c-pick');
    // C — the grid read at REST (two equal reads a frame apart), never mid-entrance.
    const geom = await readSettled(page, () => pick.evaluate((root) => {
      const cells = [...root.querySelectorAll('.con-ptsel__cell')].map((c) => c.getBoundingClientRect());
      const vp = root.querySelector<HTMLElement>('.con-ptsel__viewport .con-scroll-area__viewport');
      const pages = root.querySelector('[data-ptsel-pages]');
      return {
        n: cells.length, w: Math.min(...cells.map((r) => r.width)), rows: new Set(cells.map((r) => Math.round(r.top / 8))).size,
        cut: vp === null ? 0 : vp.scrollHeight - vp.clientHeight, pages: Number(pages?.getAttribute('data-ptsel-page-count') ?? '1'),
      };
    }), {message: 'the pick grid'});
    expect(geom.w, `readable cards — ${JSON.stringify(geom)}`).toBeGreaterThanOrEqual(228);
    expect(geom.cut, 'nothing cut — the selector never scrolls').toBeLessThanOrEqual(1);
    expect(geom.n * geom.pages, 'all fourteen reachable (on the page or past it)').toBeGreaterThanOrEqual(14);
    expect(geom.rows > 1 || geom.pages > 1, `never ONE strip of fourteen — ${JSON.stringify(geom)}`).toBe(true);
    if (geom.pages > 1) {
      const pages = pick.locator('[data-ptsel-pages]');
      await press(page, 'KeyE', 500); // RB — the next page
      await expect(pages, 'RB turned the page').toHaveAttribute('data-ptsel-page', '2');
      await press(page, 'KeyQ', 500);
      await expect(pages, 'LB back').toHaveAttribute('data-ptsel-page', '1');
    }
    // B is ONE level: back to the door, the step as it was.
    await press(page, 'Escape', 600);
    await expect(level, 'B — back to the step').toHaveAttribute('data-venus-level', 'step');
    await expect(inner, 'the cursor on the door').toHaveAttribute('data-venus-focus-zone', 'card');
    await expect(inner.locator('[data-wild-door]'), 'ONE door row — never a strip of holders').toHaveCount(1);
    await shoot(page, 'H5c-door');
    // A on the door — the pick again; a step right, A takes THAT card.
    await press(page, 'Enter', 600);
    await expect(level).toHaveAttribute('data-venus-level', 'pick');
    await press(page, 'ArrowRight', 300);
    const chosen = await pick.getAttribute('data-venus-pick-focused') ?? '';
    expect(chosen, 'a card under the cursor').not.toBe('');
    await press(page, 'Enter', 600);
    await expect(level, 'A answered and came back').toHaveAttribute('data-venus-level', 'step');
    await expect(inner.locator(`[data-venus-card="${chosen}"][data-chosen]`), 'the door reads the chosen card').toHaveCount(1);
    await expect(inner, 'the cursor went on to the grid').toHaveAttribute('data-venus-focus-zone', 'lane');
    await shoot(page, 'H5c-chosen');
    expect(await answerVenusSpread(page, 'steel', {wild: 'onCard'}), 'the base unit on steel').toBe(true);
    await commitComposer(page);
    const held = (w: Wire) => w.thisPlayer.tableau.find((c) => c.name === chosen)?.resources ?? 0;
    await expect.poll(async () => held(await wireOf(request, id)), {timeout: 30_000, message: `the wild landed on ${chosen}`})
      .toBe(held(before) + 1);
    await expect(page.locator('.con-cardactions'), 'the workspace leaves').toHaveCount(0, {timeout: 30_000});
  });

  test('H6 R&D Funding repeats P89 at 16 %: the copied action\'s bonus is pre-selected in its own composer, the law\'s commit answers it', async ({page, request}) => {
    test.setTimeout(420_000);
    const {playerId: id} = await bootFixtureSeats(page, request, 'venus-bonus-rdfunding', {query: PRESET.query});
    await armBonusWitness(page);
    await openCardActions(page);
    const lawFocused = () => page.evaluate(() => document.querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-resolution') ?? '');
    await walkFocusUntil(page, async () => await lawFocused() === LAW, lawFocused, 30);
    const STAGE = `.con-cardactions .con-composer[data-composer-source="law:${LAW}"]`;
    expect(await pressUntil(page, 'Enter', async () => await page.locator(STAGE).count() > 0, {tries: 3, settleMs: 1100}), 'A opens the law\'s stage').toBe(true);
    await settle(page, {timeoutMs: 15_000});
    expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-cardactions').count() === 2, {tries: 4, settleMs: 900}),
      'A opens the repeat pick').toBe(true);
    await settle(page, {timeoutMs: 15_000});
    // The copied action's own composer stands in the repeat bridge — its Venus bonus is pre-selected there (P89 · EL).
    for (let i = 0; i < 6 && !(await page.locator('.con-cardactions').count() === 1 && await page.locator('[data-composer-repeat-name]').count() === 1); i++) {
      if (await venusOwed(page)) {
        expect(await answerVenusSpread(page, 'steel'), 'the copied composer\'s bonus laid out').toBe(true);
        continue;
      }
      await press(page, 'Enter', 900);
    }
    // A STATE, never one read: the pick resolves into the slot a frame after the last press (a one-shot `count()` here
    // read 0 on CI with the slot arriving).
    await expect(page.locator('[data-composer-repeat-name]'), 'the pick resolves into the law\'s slot').toHaveCount(1, {timeout: 15_000});
    await settle(page, {timeoutMs: 15_000});
    const before = await wireOf(request, id);
    expect(await pressUntil(page, 'Enter', async () => (await wireOf(request, id)).game.venusScaleLevel === 18, {tries: 4, settleMs: 900}),
      'the law\'s CTA commits the repeat').toBe(true);
    await expect.poll(async () => (await wireOf(request, id)).thisPlayer.steel, {timeout: 30_000, message: 'the repeat\'s batch paid the bonus'})
      .toBe(before.thisPlayer.steel + 1);
    expect((await wireOf(request, id)).waitingFor?.venusBonusPrompt, 'no bonus is asked after the repeat').toBeUndefined();
    expect((await bonusRecord(page)).band, 'no standalone bonus band').toBe(0);
  });

  test('H7 no host (a reload mid-bonus): the band stands on its own — after the board told the step', async ({page, request}) => {
    test.setTimeout(300_000);
    // The standard projects pre-select nothing: their terminal commit HOSTS the live bonus (H3) — the reload takes the host away.
    const id = await bootFixture(page, request, 'venus-bonus-stdp', {query: PRESET.query});
    await runAirScrapping(page, request, id);
    await expect(page.locator('.con-stdp .con-venus[data-venus-bonus-embedded]'), 'hosted first').toBeVisible({timeout: 45_000});
    await reloadConsole(page);
    await expect(page.locator('.con-lanes.con-ws'), 'the standalone band stands after the reload').toBeVisible({timeout: 45_000});
    await shoot(page, 'H7-standalone');
    await armCellWitness(page, 'venus-18');
    await press(page, 'ArrowDown', 300); // STEEL
    await press(page, 'Enter', 400);
    await expect.poll(async () => {
      await press(page, 'KeyX', 600);
      return (await wireOf(request, id)).waitingFor?.venusBonusPrompt;
    }, {timeout: 30_000, message: 'the standalone band collects too'}).toBeUndefined();
    // …and its resource comes off the cell too (the story was already told — the stage stands at once).
    await expectBornOnCell(page, 'venus-18');
  });

  test('H9 VIRON repeats P89 at 16 %: the copied action\'s bonus is pre-selected in the repeat composer, Viron\'s commit answers it', async ({page, request}) => {
    test.setTimeout(420_000);
    const id = await bootFixture(page, request, 'venus-bonus-viron', {query: PRESET.query});
    await armBonusWitness(page);
    await openCardActions(page);
    const focused = () => page.evaluate(() => document.querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') ?? '');
    await walkFocusUntil(page, async () => await focused() === 'Viron', focused, 30);
    await openActionFocus(page);
    await settle(page, {timeoutMs: 15_000});
    await composeRepeat(page, 'H9');
    const before = await wireOf(request, id);
    await armCellWitness(page, 'venus-18');
    await commitComposer(page);
    await expect.poll(async () => (await wireOf(request, id)).game.venusScaleLevel, {timeout: 30_000}).toBe(18);
    await expect.poll(async () => (await wireOf(request, id)).thisPlayer.steel, {timeout: 30_000, message: 'Viron\'s batch paid the copied bonus'})
      .toBe(before.thisPlayer.steel + 1);
    expect((await wireOf(request, id)).waitingFor?.venusBonusPrompt, 'no bonus is asked after the copy').toBeUndefined();
    await expectBornOnCell(page, 'venus-18');
    expect((await bonusRecord(page)).band, 'no standalone bonus band').toBe(0);
  });

  test('H10 PROJECT INSPECTION repeats P89 at 16 %: the play sheet\'s repeat composes the copied bonus, the play\'s batch answers it', async ({page, request}) => {
    test.setTimeout(420_000);
    const id = await bootFixture(page, request, 'venus-bonus-inspection', {query: PRESET.query});
    await armBonusWitness(page);
    const before = await wireOf(request, id);
    await armCellWitness(page, 'venus-18');
    // Open the play sheet, then walk the repeat: the bridge opens, the copied composer stands, its bonus is laid out.
    await press(page, 'Period', 600);
    await press(page, 'Enter', 1600);
    const card = page.locator('.con-hand [data-zoom-slot="Project Inspection"]');
    await expect(card, 'the hand stands').toHaveCount(1, {timeout: 15_000});
    expect(await focusCard(page, 'Project Inspection'), 'the copier is focused in the hand').toBe(true);
    await page.locator('.con-hand:not(.con-hand--transit)').waitFor({state: 'visible', timeout: 15_000});
    await press(page, 'Enter', 900);
    await expect(page.locator('.con-composer--play'), 'the play sheet').toHaveCount(1, {timeout: 15_000});
    // The sheet's repeat row opens the bridge, the copied composer stands with its bonus row — laid out on steel —
    // and the sheet's own commit makes the play (one batch: the play, the pick, the copied action, its bonus).
    const played = async () => ((await fetchPlayerModel(request, id)) as unknown as {cardsInHand: Array<{name: string}>})
      .cardsInHand.every((c) => c.name !== 'Project Inspection');
    let laidOut = false;
    for (let i = 0; i < 12 && !await played(); i++) {
      if (await venusOwed(page)) {
        await shoot(page, 'H10-copied-spread');
        expect(await answerVenusSpread(page, 'steel'), 'the copied composer’s bonus laid out').toBe(true);
        laidOut = true;
        continue;
      }
      await press(page, 'Enter', 1000);
    }
    expect(laidOut, 'the copied action’s bonus was PRE-SELECTED (its spread row stood in the copied composer)').toBe(true);
    expect(await played(), 'the play is made').toBe(true);
    await expect.poll(async () => (await wireOf(request, id)).thisPlayer.steel, {timeout: 45_000, message: 'the play\'s batch paid the copied bonus'})
      .toBe(before.thisPlayer.steel + 1);
    expect((await wireOf(request, id)).waitingFor?.venusBonusPrompt, 'no bonus is asked after the play').toBeUndefined();
    await expectBornOnCell(page, 'venus-18');
    expect((await bonusRecord(page)).band, 'no standalone bonus band').toBe(0);
  });

  test('H11 ATMOSCOOP at 16 %: the bonus is earned by ONE variant of «temperature OR Venus» — the row stands only under «Venus», the play pays it', async ({page, request}) => {
    test.setTimeout(420_000);
    const id = await bootFixture(page, request, 'venus-bonus-atmoscoop', {query: PRESET.query});
    await armBonusWitness(page);
    await press(page, 'Period', 600);
    await press(page, 'Enter', 1600);
    await expect(page.locator('.con-hand [data-zoom-slot="Atmoscoop"]'), 'the hand stands').toHaveCount(1, {timeout: 15_000});
    expect(await focusCard(page, 'Atmoscoop'), 'Atmoscoop is focused in the hand').toBe(true);
    await page.locator('.con-hand:not(.con-hand--transit)').waitFor({state: 'visible', timeout: 15_000});
    await press(page, 'Enter', 900);
    const sheet = page.locator('.con-composer--play');
    await expect(sheet, 'the play sheet').toHaveCount(1, {timeout: 15_000});
    await settle(page, {timeoutMs: 15_000});
    await expect(sheet.locator('.con-composer__variants .con-vchoice__opt'), 'temperature or Venus: two variants').toHaveCount(2);
    await expect(sheet.locator('[data-venus-bonus-row]'), 'no bonus row before the variant is chosen (PL-1505)').toHaveCount(0);
    await shoot(page, 'H11-or-open');
    // The cursor opens on the variants; → «Venus», A takes it: its bonus row rises.
    const venus = sheet.locator('.con-composer__variants .con-vchoice__opt').nth(1);
    expect(await pressUntil(page, 'ArrowRight', async () => (await venus.getAttribute('class') ?? '').includes('--focused'), {tries: 3, settleMs: 500}),
      'the cursor stands on «Venus»').toBe(true);
    expect(await pressUntil(page, 'Enter', async () => await sheet.locator('[data-venus-bonus-row]').count() > 0, {tries: 3, settleMs: 900}), 'A takes «Venus»').toBe(true);
    const row = sheet.locator('[data-venus-bonus-row]');
    await expect(row, 'the Venus answer raises the bonus row').toBeVisible({timeout: 10_000});
    await expect(row.locator('[data-venus-step]'), 'the raise it earns').toContainText(/16\s*%\s*→\s*20\s*%/);
    expect(await openVenusStep(page), 'A enters the inner step').toBe(true);
    await expect(page.locator('[data-venus-inner] [data-venus-spread]'), 'two cells crossed — two units to lay out').toHaveAttribute('data-venus-spread-amount', '2');
    await shoot(page, 'H11-inner');
    expect(await answerVenusSpread(page, 'steel'), 'both units on steel; A confirms and leaves').toBe(true);
    await shoot(page, 'H11-ready');
    const before = await wireOf(request, id);
    await armCellWitness(page, 'venus-20');
    const played = async () => ((await fetchPlayerModel(request, id)) as unknown as {cardsInHand: Array<{name: string}>})
      .cardsInHand.every((c) => c.name !== 'Atmoscoop');
    expect(await pressUntil(page, 'Enter', played, {tries: 6, settleMs: 1200}), 'the play is made').toBe(true);
    await expect.poll(async () => (await wireOf(request, id)).game.venusScaleLevel, {timeout: 30_000}).toBe(20);
    await expect.poll(async () => (await wireOf(request, id)).thisPlayer.steel, {timeout: 30_000, message: 'the batch of the play paid the bonus'})
      .toBe(before.thisPlayer.steel + 2);
    expect((await wireOf(request, id)).waitingFor?.venusBonusPrompt, 'no bonus is asked after the play').toBeUndefined();
    await expectBornOnCell(page, 'venus-20');
    expect((await bonusRecord(page)).band, 'no standalone bonus band').toBe(0);
  });

  test("H8 «ПАРЛАМЕНТ»: the winner's Venus step (14 → 18 %) → the bonus is a step of the sitting's reward page; the planet's story AFTER the answer, the resource off its cell", async ({page, request}) => {
    test.setTimeout(600_000);
    // The dev law «Venus Survey Charter» stands one pass before its sitting with blue's delegate on it (P89 · EJ).
    const {playerId: id} = await bootFixtureSeats(page, request, 'parliament-venus-step-assembly', {query: PRESET.query});
    await armLeakWitness(page);
    await armBonusWitness(page);
    await armCellWitness(page, 'venus-18');
    // THE RECORD: was the sitting ever off the screen while the bonus stood (the planet's trip must wait for the answer)?
    // A coexistence claim — `settled`: the state a task leaves, never the gap between two of its writes.
    const sitting = await armWitness(page, 'venus-bonus-sitting', () => ({
      bonus: document.querySelector('.con-venus') !== null,
      parl: document.querySelector('.con-parl') !== null,
    }), {settled: true});
    await enterSittingByPass(page, request, id);
    await expect.poll(async () => (await wireOf(request, id)).waitingFor?.venusBonusPrompt?.kind, {timeout: 60_000,
      message: "the winner's rewarded step asks the 18 % bonus inside the political phase"}).toBe('standard');
    expect((await wireOf(request, id)).game.venusScaleLevel).toBe(18);
    // The QUESTION INSIDE: the bonus stands in the sitting's stage zone, the crumb's tail names it, the sitting is up.
    await expect(page.locator('.con-parl [data-embed-slot="parliament-stage"] .con-venus[data-venus-bonus-embedded]'),
      "the bonus stands in the sitting's reward zone").toBeVisible({timeout: 90_000});
    await expect(page.locator('[data-venus-step]'), 'the head reads the raise that earned it').toContainText(/14\s*%\s*→\s*18\s*%/);
    await answerHostedBonus(page, request, id, 'parliament', '.con-parl', 'H8');
    // THE STORY AFTER: the sitting steps aside for the planet only now — the marker's glide, the steel off the 18 % cell.
    await expectBornOnCell(page, 'venus-18');
    await expect(parliament(page), 'the sitting comes back from the board').toHaveCount(1, {timeout: 60_000});
    await waitSittingAtRest(page, 60_000);
    const seen = await sitting.values();
    const askedAt = seen.findIndex((v) => v.bonus);
    expect(askedAt, 'the bonus stood in the sitting').toBeGreaterThanOrEqual(0);
    expect(seen.some((v) => v.bonus && !v.parl), 'the sitting never left the screen while its bonus stood').toBe(false);
    expect(seen.slice(askedAt).some((v) => !v.bonus && !v.parl), "the planet's trip to the board came AFTER the answer").toBe(true);
    expect(await turnTo(page, 'results'), 'the walk reaches the results').toBe(true);
    await shoot(page, 'H8-results');
    expect(await strandedReports(page), 'no stranded prompt on the way').toEqual([]);
  });
});
