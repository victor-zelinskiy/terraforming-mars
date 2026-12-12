import * as fs from 'fs';
import * as path from 'path';
import {test, expect, Page, APIRequestContext} from './consoleTest';
import {
  bootFixture, closeZoomViewer, createGameWithCards, openZoomViewer, crumbText, fetchPlayerModel, openActionFocus, openCardActions, openConsole, pickCards, playQueueCard,
  press, pressUntil, settle, soloGameConfig, submitSummary, waitQueueIdle, walkFocusUntil, walkToSummary,
} from './consoleStart';
import {restForCensus} from './censusRest';
import {expectRailHonest} from './parliamentDrive';
import {readSettled} from './settledRead';
import {armTransferWitness, endsOverGlass, transferTrail, transferWitness} from './transferWitness';

/**
 * P43 «ПРИКЛАДНАЯ НАУКА» — the set's first PRELUDE and the first card of the SHARED WILD-RESOURCE CHOICE
 * (docs/claude/prompts/prelude2-p43-applied-science.md, decisions 3 / 4; ledgers EN / EO):
 *
 *   A (`applied-science-holders`) — «ДЕЙСТВИЯ КАРТ» › P43 › НАСТРОЙКА: ONE printed row «[наука] −1 → ?», its door → the
 *     inner step: the OR's two plates; «на карту» → the slot's candidates (Birds, Dirigibles — never P43 itself;
 *     Tardigrades a near miss), no grid; B → the OR; «стандартный» → the 2 × 3 radio in the SAME slot (its height
 *     unchanged); A on steel → the step leaves, the row reads «+1»; ONE POST → steel +1, science 6 → 5, nothing asked.
 *   A′ (`applied-science-holders`) — «на карту» → Birds: ONE POST → Birds 1 → 2.
 *   B (`applied-science-none`) — «на карту» refused WITH its reason, the OR shown; the standard answer alone posts.
 *   C (`applied-science-sole`) — Birds seeded and marked «Единственная цель», still asked (A confirms).
 *   D (`applied-science-many`) — eight candidates in the slot; no scroll.
 *   F (the real start) — P43 deployed from the queue: its six science fly off the printed «6 [наука]» onto ITS capsule on
 *     the start shelf (TR82's receiving shelf), never a capsule reading «6» with nothing in the air.
 *   E (`applied-science-last`) — the last science spent: the card leaves the actions to take (0 science on the server).
 *
 * Fixtures: tests/e2e/fixtures/generate.ts § P43. Storyboard: `TM_E2E_STORYBOARD=1` (frames in screenshots/wild-choice/).
 */

const CARD = 'Applied Science';
const CARD_RU = 'ПРИКЛАДНАЯ НАУКА';
const OUT = path.resolve('screenshots', 'wild-choice');
const PRESET = {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'} as const;
const STAGE = '.con-cardactions__stagewrap .con-composer--stage';
const ROW = `${STAGE} [data-wild-row]`;
const INNER = `${STAGE} [data-wild-inner]`;

type Wire = {
  thisPlayer: {steel: number, tableau: Array<{name: string, resources?: number}>},
};
async function wireOf(request: APIRequestContext, id: string): Promise<Wire> {
  return await fetchPlayerModel(request, id) as unknown as Wire;
}
const resourcesOf = (w: Wire, name: string) => w.thisPlayer.tableau.find((c) => c.name === name)?.resources ?? 0;

async function shoot(page: Page, name: string): Promise<void> {
  const dir = path.join(OUT, 'after', PRESET.id);
  fs.mkdirSync(dir, {recursive: true});
  await page.screenshot({path: path.join(dir, `p43-${name}.png`)});
}

async function storyboard(page: Page, name: string): Promise<() => Promise<void>> {
  if (process.env.TM_E2E_STORYBOARD !== '1') {
    return async () => {};
  }
  const dir = path.join(OUT, 'after', PRESET.id, `story-p43-${name}`);
  fs.rmSync(dir, {recursive: true, force: true});
  fs.mkdirSync(dir, {recursive: true});
  const client = await page.context().newCDPSession(page);
  const t0 = Date.now();
  client.on('Page.screencastFrame', (frame) => {
    fs.writeFileSync(path.join(dir, `t${String(Date.now() - t0).padStart(5, '0')}.jpg`), Buffer.from(frame.data, 'base64'));
    void client.send('Page.screencastFrameAck', {sessionId: frame.sessionId}).catch(() => undefined);
  });
  await client.send('Page.startScreencast', {format: 'jpeg', quality: 82, everyNthFrame: 1});
  return async () => {
    await client.send('Page.stopScreencast').catch(() => undefined);
  };
}

function watchPosts(page: Page): Array<string> {
  const posts: Array<string> = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/player\/input/.test(r.url())) {
      posts.push(r.postData() ?? '');
    }
  });
  return posts;
}

async function commitOnce(page: Page, posts: Array<string>, before: number): Promise<void> {
  // act → verify → retry (D): A again only after a whole window in which nothing was sent.
  await pressUntil(page, 'Enter', async () => posts.length > before, {tries: 3, settleMs: 3_000});
  expect(posts.length, 'ONE POST').toBe(before + 1);
}

const focusedTile = (page: Page) => page.evaluate(() => document.querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') ?? '');

/** «ДЕЙСТВИЯ КАРТ» › P43's ONE tile › НАСТРОЙКА. */
async function openSetup(page: Page): Promise<void> {
  await openCardActions(page);
  for (let i = 0; i < 4 && (await focusedTile(page)) === ''; i++) {
    await press(page, 'ArrowDown', 400);
  }
  expect(await walkFocusUntil(page, async () => await focusedTile(page) === CARD, () => focusedTile(page), 30), `never focused ${CARD}`).toBeTruthy();
  await expect.poll(() => page.locator(`.con-cardactions__tile[data-action-card="${CARD}"]`).count(), {message: 'ONE tile for the ONE printed row'}).toBe(1);
  await openActionFocus(page);
  await settle(page);
}

const inner = (page: Page) => page.locator(INNER);
const zone = async (page: Page) => await inner(page).getAttribute('data-wild-focus-zone') ?? '';
const index = async (page: Page) => Number(await inner(page).getAttribute('data-wild-focus-index') ?? '0');

/** The cursor onto the wild row, A → the inner step. */
async function openWild(page: Page): Promise<void> {
  await expect(page.locator(ROW), 'ONE printed row for both branches').toHaveCount(1);
  for (let i = 0; i < 8 && await page.locator(`${ROW}.con-composer__row--focused`).count() === 0; i++) {
    await press(page, i < 4 ? 'ArrowUp' : 'ArrowDown', 250);
  }
  await press(page, 'Enter', 500);
  await expect(inner(page), 'the inner step opened').toHaveCount(1);
}

/** On the OR's row, the cursor onto plate `key`, A. */
async function choosePlate(page: Page, key: 'onCard' | 'asStandard'): Promise<void> {
  for (let i = 0; i < 4 && await zone(page) !== 'wild'; i++) {
    await press(page, 'ArrowUp', 220);
  }
  await press(page, key === 'onCard' ? 'ArrowLeft' : 'ArrowRight', 220);
  await press(page, 'Enter', 450);
}

async function toCommitRow(page: Page): Promise<void> {
  for (let i = 0; i < 8 && await page.locator(`${STAGE} .con-composer__cta--focused`).count() === 0; i++) {
    await press(page, 'ArrowDown', 250);
  }
  await expect(page.locator(`${STAGE} .con-composer__cta--focused`), 'the cursor stands on the commit row').toHaveCount(1);
}

/** The selector's candidates in the slot — each name and whether it is a near miss. */
const candidatesOf = (page: Page) => page.evaluate(() => [...document.querySelectorAll('[data-wild-inner] .con-ptsel__cell')].map((cell) => ({
  name: cell.querySelector('[data-zoom-slot]')?.getAttribute('data-zoom-slot') ?? '',
  blocked: cell.querySelector('[data-ptsel-blocked]') !== null,
})));
/** The candidate under the selector's cursor. */
const focusedCandidate = (page: Page) => page.evaluate(() =>
  document.querySelector('[data-wild-inner] .con-ptsel__cell[data-focused="1"] [data-zoom-slot]')?.getAttribute('data-zoom-slot') ?? '');

/** The slot's height (rounded: a subpixel that jitters is not motion) — compared only AT REST (`readSettled`). */
const slotHeight = async (page: Page): Promise<number | null> => {
  const box = await page.locator(`${INNER} .con-wildstep__slot`).boundingBox();
  return box === null ? null : Math.round(box.height * 10) / 10;
};

/** The cards on screen in rows (distinct tops), their widths, and whether each tag stays inside its card on one line. */
async function cellGeometry(page: Page) {
  return page.evaluate(() => {
    const cells = [...document.querySelectorAll('[data-wild-inner] .con-ptsel__cell')].map((cell) => {
      const r = cell.getBoundingClientRect();
      const tag = cell.querySelector('.con-ptsel__tag')?.getBoundingClientRect();
      const line = cell.querySelector<HTMLElement>('.con-ptsel__tag-line');
      return {w: r.width, top: Math.round(r.top), left: r.left, right: r.right, tagLeft: tag?.left ?? r.left, tagRight: tag?.right ?? r.right,
        lineFits: line === null || line.scrollWidth <= (line.parentElement?.clientWidth ?? line.scrollWidth) + 1};
    });
    const stamp = document.querySelector('[data-wild-inner] .con-ptsel')?.getAttribute('data-ptsel-geom') ?? '';
    const lines = document.querySelector('[data-wild-inner] .con-ptsel')?.getAttribute('data-tag-lines') ?? '';
    // The selector's own viewport never scrolls — a cut second row's tags read as a scroll of its own.
    const vp = document.querySelector<HTMLElement>('[data-wild-inner] .con-ptsel__viewport .con-scroll-area__viewport');
    const cut = vp === null ? 0 : vp.scrollHeight - vp.clientHeight;
    return {cells, rows: new Set(cells.map((c) => Math.round(c.top / 8))).size, zoom: Number(/z([0-9.]+)/.exec(stamp)?.[1] ?? 0), lines, cut};
  });
}

/** The slot's cells measured AT REST — a page mid-entrance is not a layout. */
async function cellsAtRest(page: Page, what: string) {
  return readSettled(page, () => cellGeometry(page), {message: what});
}

test.describe(`P43 Applied Science · the shared wild-resource choice · ${PRESET.id}`, () => {
  test.use({viewport: PRESET.viewport});

  test('A: the printed row, the OR, the slot\'s two faces, steel by radio — ONE POST, nothing asked', async ({page, request}) => {
    test.setTimeout(300_000);
    const id = await bootFixture(page, request, 'applied-science-holders', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    const before = await wireOf(request, id);
    await openSetup(page);
    // The crumb is a live string — polled, never read once.
    await expect.poll(async () => (await crumbText(page)).toUpperCase(), {message: 'the crumb names the card'}).toContain(CARD_RU);
    await expect(page.locator(`${ROW} [data-wild-row-glyph]`), 'the printed «?» on the row').toHaveCount(1);
    await shoot(page, 'a-setup');

    await openWild(page);
    await expect(page.locator(`${INNER} [data-wild-option]`), 'two plates').toHaveCount(2);
    await expect(page.locator(`${INNER} [data-wild-face="lanes"]`), 'the grid is not shown before the plate').toHaveClass(/con-wildstep__face--off/);
    await shoot(page, 'b-or');
    // The slot's height on each of its faces — every side of the comparison read AT REST.
    const box0 = await readSettled(page, () => slotHeight(page), {message: 'the slot on the OR'});

    await choosePlate(page, 'onCard');
    await expect.poll(() => zone(page), {message: 'the cursor in the candidates'}).toBe('card');
    // «На карту» is the console's ONE target selector (`.con-ptsel`) in the slot: the near miss SHOWN, never chosen.
    const offered = await readSettled(page, () => candidatesOf(page), {message: 'the slot\'s candidates'});
    expect(offered.filter((c) => !c.blocked).map((c) => c.name), 'Birds and Dirigibles — never the card itself').toEqual(['Birds', 'Dirigibles']);
    expect(offered.filter((c) => c.blocked).map((c) => c.name), 'Tardigrades — a near miss, shown').toEqual(['Tardigrades']);
    await expect(page.locator(`${INNER} [data-wild-face="lanes"]`), 'no grid beside the candidates').toHaveClass(/con-wildstep__face--off/);
    const box1 = await readSettled(page, () => slotHeight(page), {message: 'the slot on the candidates'});
    await shoot(page, 'c-on-card');

    await press(page, 'ArrowUp', 300);
    await expect.poll(() => zone(page), {message: 'up: back on the OR'}).toBe('wild');
    await choosePlate(page, 'asStandard');
    await expect.poll(() => zone(page), {message: 'the cursor on the grid'}).toBe('lane');
    await expect(page.locator(`${INNER} [data-wild-face="cards"]`), 'no candidates beside the grid').toHaveClass(/con-wildstep__face--off/);
    await expect(page.locator(`${INNER} [data-wild-dial-hint]`), 'a radio carries no dial').toHaveCount(0);
    const box2 = await readSettled(page, () => slotHeight(page), {message: 'the slot on the grid'});
    for (const b of [box1, box2]) {
      expect(Math.abs((b ?? 0) - (box0 ?? 0)), 'the slot never changes height').toBeLessThanOrEqual(1);
    }
    await shoot(page, 'd-standard');
    // steel is lane 1: the cursor lands on lane 0 (M€) — one step right.
    for (let i = 0; i < 4 && await index(page) !== 1; i++) {
      await press(page, await index(page) > 1 ? 'ArrowLeft' : 'ArrowRight', 220);
    }
    await press(page, 'Enter', 500);
    await expect(inner(page), 'A on steel answered and left').toHaveCount(0);
    await expect(page.locator(`${ROW} [data-wild-row-answer="standard"]`), 'the row reads its answer').toHaveCount(1);
    await toCommitRow(page);
    await shoot(page, 'e-answered');
    expect(posts.length, 'nothing sent before the commit').toBe(0);

    await armTransferWitness(page);
    const stop = await storyboard(page, 'standard');
    await commitOnce(page, posts, 0);
    await expect.poll(async () => resourcesOf(await wireOf(request, id), CARD), {timeout: 30_000, message: 'the server: 6 → 5 science'}).toBe(5);
    await expect(page.locator('.con-cardactions'), 'the flow leaves').toHaveCount(0, {timeout: 40_000});
    await settle(page, {timeoutMs: 40_000});
    await stop();
    await shoot(page, 'f-after');
    const after = await wireOf(request, id);
    expect(after.thisPlayer.steel - before.thisPlayer.steel, '+1 steel').toBe(1);
    expect(posts.length, 'ONE POST for the action').toBe(1);
    const witness = await transferWitness(page);
    console.log(`[p43] standard trail\n${transferTrail(witness)}`);
    expect(endsOverGlass(witness), 'no end over glass or nothing').toEqual([]);
  });

  test('A′: «на карту» → Birds — ONE POST, Birds 1 → 2', async ({page, request}) => {
    test.setTimeout(300_000);
    const id = await bootFixture(page, request, 'applied-science-holders', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    await openSetup(page);
    await openWild(page);
    await choosePlate(page, 'onCard');
    for (let i = 0; i < 4 && await focusedCandidate(page) !== 'Birds'; i++) {
      await press(page, 'ArrowLeft', 220);
    }
    await expect.poll(() => focusedCandidate(page), {message: 'the cursor on Birds'}).toBe('Birds');
    await press(page, 'Enter', 500);
    await expect(inner(page), 'A on Birds answered and left').toHaveCount(0);
    await expect(page.locator(`${ROW}[data-wild-answered] [data-wild-row-card="Birds"]`), 'the row reads «+1 · Птицы»').toHaveCount(1);
    await toCommitRow(page);
    const stop = await storyboard(page, 'on-card');
    await commitOnce(page, posts, 0);
    await expect.poll(async () => resourcesOf(await wireOf(request, id), 'Birds'), {timeout: 30_000, message: 'the server: Birds 1 → 2'}).toBe(2);
    await settle(page, {timeoutMs: 40_000});
    await stop();
    expect(resourcesOf(await wireOf(request, id), CARD), 'science 6 → 5').toBe(5);
    expect(posts.length).toBe(1);
  });

  test('X: a candidate inspected AS A TARGET — the dossier beside the card (what lies on it, what this move does)', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixture(page, request, 'applied-science-holders', {query: PRESET.query});
    await settle(page);
    await openSetup(page);
    await openWild(page);
    await choosePlate(page, 'onCard');
    for (let i = 0; i < 4 && await focusedCandidate(page) !== 'Birds'; i++) {
      await press(page, 'ArrowLeft', 220);
    }
    await openZoomViewer(page);
    const dossier = page.locator('[data-target-dossier]');
    await expect(dossier, 'the target dossier leads the side column').toBeVisible();
    await expect(dossier, 'the card on screen is Birds').toHaveAttribute('data-target-dossier-card', 'Birds');
    await expect(dossier.locator('[data-target-dossier-count]'), 'what lies on it now: 1 animal').toHaveText('1');
    await shoot(page, 'k-dossier');
    await restForCensus(page, 'the target\'s dossier');
    // LB/RB browse the step's cards — the dossier follows the card on screen.
    await press(page, 'KeyE', 600); // RB
    await expect(dossier, 'browsed to Dirigibles').toHaveAttribute('data-target-dossier-card', 'Dirigibles');
    await expect(dossier.locator('[data-target-dossier-count]'), 'Dirigibles: 2 floaters').toHaveText('2');
    await closeZoomViewer(page);
    await expect(inner(page), 'the step stands after the viewer').toHaveCount(1);
  });

  test('B: no holder — «на карту» refused with its reason, the OR shown; the standard answer alone posts', async ({page, request}) => {
    test.setTimeout(300_000);
    const id = await bootFixture(page, request, 'applied-science-none', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    const before = await wireOf(request, id);
    await openSetup(page);
    await openWild(page);
    const onCard = page.locator(`${INNER} [data-wild-option="onCard"]`);
    await expect(onCard, 'the plate is SHOWN').toHaveCount(1);
    await expect(onCard, 'refused with its reason').toContainText('Нет карты с ресурсом');
    await shoot(page, 'g-none');
    await choosePlate(page, 'asStandard');
    for (let i = 0; i < 4 && await index(page) !== 1; i++) {
      await press(page, await index(page) > 1 ? 'ArrowLeft' : 'ArrowRight', 220);
    }
    await press(page, 'Enter', 500);
    await toCommitRow(page);
    await commitOnce(page, posts, 0);
    await expect.poll(async () => (await wireOf(request, id)).thisPlayer.steel - before.thisPlayer.steel, {timeout: 30_000, message: '+1 steel'}).toBe(1);
    await settle(page, {timeoutMs: 40_000});
    expect(posts.length).toBe(1);
  });

  test('C: a sole holder is seeded and marked — still asked', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixture(page, request, 'applied-science-sole', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    await openSetup(page);
    await openWild(page);
    await choosePlate(page, 'onCard');
    await expect(page.locator(`${INNER} .con-ptsel__slot--locked[data-zoom-slot="Birds"]`), 'Birds seeded — shown chosen').toHaveCount(1);
    await expect.poll(() => focusedCandidate(page), {message: 'the cursor stands on it'}).toBe('Birds');
    await expect(inner(page), 'the step still stands — the player confirms').toHaveCount(1);
    await shoot(page, 'h-sole');
    await press(page, 'Enter', 500);
    await expect(inner(page)).toHaveCount(0);
    expect(posts.length, 'nothing sent').toBe(0);
  });

  test('D: eight candidates — ONE page of two rows, no page to turn', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixture(page, request, 'applied-science-many', {query: PRESET.query});
    await settle(page);
    await openSetup(page);
    await openWild(page);
    await choosePlate(page, 'onCard');
    // TWO ROWS ON A 4K PAGE (the owner, 2026-11-02): eight holders stand whole — 2 × 4 — at the readable floor or above.
    await expect(page.locator(`${INNER} .con-ptsel__cell`), 'all eight on screen').toHaveCount(8);
    await expect(page.locator(`${INNER} [data-ptsel-pages]`), 'no page position — one page').toHaveCount(0);
    const g = await cellsAtRest(page, 'eight candidates');
    await shoot(page, 'i-many');
    expect(g.rows, 'two rows').toBe(2);
    expect(g.cut, 'nothing cut at the bottom — the selector does not scroll').toBeLessThanOrEqual(1);
    expect(g.zoom, 'no smaller than the readable floor (× ui)').toBeGreaterThanOrEqual(0.36);
    for (const c of g.cells) {
      expect(c.lineFits && c.tagLeft >= c.left - 1 && c.tagRight <= c.right + 1, 'every tag whole, under ITS card').toBe(true);
    }
    const scrolls = await page.evaluate(() => {
      const vp = document.querySelector('.con-cardactions__stagewrap .con-composer--stage .con-scroll-area__viewport');
      return vp === null ? 0 : vp.scrollHeight - vp.clientHeight;
    });
    expect(scrolls, 'the decision column does not scroll').toBeLessThanOrEqual(2);
  });

  test('D′: thirteen candidates — two pages of seven in two rows, RB and the d-pad edge turn, every tag on its own card', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixture(page, request, 'applied-science-crowd', {query: PRESET.query});
    await settle(page);
    await openSetup(page);
    await openWild(page);
    await choosePlate(page, 'onCard');
    const pages = page.locator(`${INNER} [data-ptsel-pages]`);
    await expect(pages, 'two pages').toHaveAttribute('data-ptsel-page-count', '2');
    await expect(pages).toHaveAttribute('data-ptsel-page', '1');
    await expect(page.locator(`${INNER} .con-ptsel__cell`), 'seven on a page (balanced 7 + 6)').toHaveCount(7);
    await shoot(page, 'l-crowd');
    // THE PAGER AT THE RAIL'S END IS NEVER UNDER THE RAIL'S EDGE (the screen census, 2026-12-08: «RB» lost 41 px to the
    // rail on this page — the readings before it could not yield, so the line's last member paid): no member of the
    // rail is cut by an ancestor, a member that yields ends in an ellipsis of its own.
    await expectRailHonest(page, 'the paged band\'s rail', 'footer.con-ptsel__rail');
    const g = await cellsAtRest(page, 'a page of seven');
    expect(g.rows, 'the page stands two rows').toBe(2);
    expect(g.cut, 'nothing cut at the bottom — the selector does not scroll').toBeLessThanOrEqual(1);
    expect(g.zoom, 'no smaller than the readable floor (× ui)').toBeGreaterThanOrEqual(0.36);
    expect(Math.min(...g.cells.map((c) => c.w)), 'readable cards (0.36 × the TV’s 640 px face)').toBeGreaterThanOrEqual(228);
    // The chevrons against the cards, AT REST.
    const overlap = await readSettled(page, () => page.evaluate(() => {
      const turns = [...document.querySelectorAll('[data-wild-inner] [data-ptsel-turn]')]
        .filter((t) => getComputedStyle(t).opacity !== '0').map((t) => t.getBoundingClientRect());
      const cells = [...document.querySelectorAll('[data-wild-inner] .con-ptsel__cell')].map((c) => c.getBoundingClientRect());
      return turns.some((t) => cells.some((c) => t.left < c.right && t.right > c.left && t.top < c.bottom && t.bottom > c.top));
    }), {message: 'the page-turn chevrons'});
    expect(overlap, 'the page-turn chevron stands in its gutter, never over a card or its tag').toBe(false);
    for (const c of g.cells) {
      expect(c.lineFits && c.tagLeft >= c.left - 1 && c.tagRight <= c.right + 1, 'every tag whole, under ITS card').toBe(true);
    }
    // Two pages compared — both sides read AT REST.
    const first = (await readSettled(page, () => candidatesOf(page), {message: 'the first page'})).map((c) => c.name);
    await press(page, 'KeyE', 500); // RB — the next page
    await expect(pages, 'RB turned the page').toHaveAttribute('data-ptsel-page', '2');
    const second = (await readSettled(page, () => candidatesOf(page), {message: 'the second page'})).map((c) => c.name);
    expect(second.some((n) => first.includes(n)), 'a page is a different set').toBe(false);
    await expect(pages, 'the range names the tail').toContainText('из 13');
    await shoot(page, 'm-crowd-last');
    // …and on the LAST page, where the census read it: the cursor stands on a card whose name and readings fill the
    // line («Поедатели реголита»), and the pager at the line's end is still whole.
    await expectRailHonest(page, 'the paged band\'s rail on its last page', 'footer.con-ptsel__rail');
    // The d-pad against the page's LEFT edge turns back (the album's grammar).
    for (let i = 0; i < 8 && (await pages.getAttribute('data-ptsel-page')) === '2'; i++) {
      await press(page, 'ArrowLeft', 260);
    }
    await expect(pages, 'the left edge turned back').toHaveAttribute('data-ptsel-page', '1');
    // …and the right edge forward again: the d-pad walks the whole set.
    for (let i = 0; i < 12 && (await pages.getAttribute('data-ptsel-page')) !== '2'; i++) {
      await press(page, 'ArrowRight', 240);
    }
    await expect(pages, 'walked to the last page').toHaveAttribute('data-ptsel-page', '2');
  });

  test('E: the last science spent — the card leaves the actions to take', async ({page, request}) => {
    test.setTimeout(240_000);
    const id = await bootFixture(page, request, 'applied-science-last', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    await openSetup(page);
    await openWild(page);
    await choosePlate(page, 'asStandard');
    await press(page, 'Enter', 500);
    await toCommitRow(page);
    await commitOnce(page, posts, 0);
    await expect.poll(async () => resourcesOf(await wireOf(request, id), CARD), {timeout: 30_000}).toBe(0);
    await settle(page, {timeoutMs: 40_000});
    // The browse grid files the card under «Активированы» (one action a generation) — the «0 of 1 science» refusal
    // for the next generation is the server's (AppliedScience.spec § the last science spent).
    await openCardActions(page);
    await expect(page.locator(`.con-cardactions__tile[data-action-card="${CARD}"]`), 'no longer among the actions to take').toHaveCount(0);
  });

  test('F: the deployment — the six science fly onto the shelf capsule', async ({page, request}) => {
    test.setTimeout(420_000);
    const corp = 'Teractor';
    const preludes = [CARD, 'Donation'];
    const id = await createGameWithCards(request, [], {config: soloGameConfig({
      expansions: {prelude: true, prelude2: true, venus: true, promo: true},
      startingCorporations: 1,
      customCorporationsList: [corp],
      customPreludes: [CARD, 'Donation', 'Supplier', 'Loan'],
    })});
    await openConsole(page, id, PRESET.query);
    await walkToSummary(page, {
      onStep: async (p, kind) => {
        if (kind === 'corporation') {
          await pickCards(p, [corp]);
        } else if (kind === 'prelude') {
          expect(await pickCards(p, preludes), 'both preludes picked').toEqual(expect.arrayContaining(preludes));
        }
      },
    });
    await submitSummary(page);
    await page.locator('.con-start--ceremony').waitFor({timeout: 90_000});
    await waitQueueIdle(page);
    await settle(page, {timeoutMs: 30_000});
    // The corporation is played first — the queue's own order.
    expect(await playQueueCard(page, corp), 'the corporation played').toBe(true);
    await waitQueueIdle(page);
    await settle(page, {timeoutMs: 30_000});
    await armTransferWitness(page);
    const stop = await storyboard(page, 'deploy');
    expect(await playQueueCard(page, CARD), 'P43 deployed from the queue').toBe(true);
    await expect.poll(async () => resourcesOf(await wireOf(request, id), CARD), {timeout: 30_000, message: 'the server: 6 science'}).toBe(6);
    await waitQueueIdle(page);
    await settle(page, {timeoutMs: 40_000});
    await stop();
    await shoot(page, 'j-deployed');
    const witness = await transferWitness(page);
    console.log(`[p43] deploy trail
${transferTrail(witness)}`);
    expect(endsOverGlass(witness), 'no end over glass or nothing').toEqual([]);
    const onShelf = witness.landings.filter((l) => l.under.includes(CARD));
    expect(onShelf.length, `the science lands on P43's own capsule — landings: ${witness.landings.map((l) => l.under).join(', ')}`).toBeGreaterThan(0);
  });
});
