import * as fs from 'fs';
import * as path from 'path';
import {test, expect, Page, APIRequestContext} from './consoleTest';
import {
  bootFixture, createGameWithCards, crumbText, fetchPlayerModel, openActionFocus, openCardActions, openConsole, pickCards, placeTile,
  playQueueCard, press, reloadConsole, settle, soloGameConfig, submitSummary, waitQueueIdle, walkFocusUntil, walkToSummary,
} from './consoleStart';
import {auditLayout} from './layoutAudit';
import {armTransferWitness, endsOverGlass, transferTrail, transferWitness} from './transferWitness';
import {armWitness, witnessOf} from './witness';
import {readSettled} from './settledRead';

/**
 * P45 «СОВЕТ ДИРЕКТОРОВ» — the VERDICT AFTER THE REVEAL inside «ДЕЙСТВИЯ КАРТ» (docs/claude/prompts/
 * prelude2-p45-board-of-directors.md, ledger ET):
 *
 *   B (`-loan`)    — НАСТРОЙКА reads the deck, the decision and the money; A → ONE prelude off the prelude deck object in
 *                    the action's own zone, the crumb «… › ВЕРДИКТ», two outcome rows with chips; A on «РАЗЫГРАТЬ» →
 *                    ONE POST (`card [Loan]`) → the price first, the hero on the seat; the server: 40 − 12 + 30 = 58 M€,
 *                    3 directors, Loan on the table; the flow LEAVES (never back to the list); no band of its own.
 *   C (`-loan`)    — A on «В СБРОС» → ONE POST (`card []`), Loan in the prelude discard pile, nothing paid.
 *   D (`-poor`)    — 7 M€: «РАЗЫГРАТЬ» refused «не хватает 5 M€», «В СБРОС» the sole outcome — marked, still PRESSED.
 *   E (`-burn`)    — the play row says it burns; A → 40 − 12 + 15 = 43 M€, 3 directors, Loan in the discard pile.
 *   F (`-variant`) — «РАЗЫГРАТЬ» on Atmospheric Enhancers opens «ВАРИАНТ» (the THIRD host), B back to the verdict with
 *                    nothing sent, A on a row → ONE POST (the pick + the addressed `or`).
 *   G (`-tile`)    — Early Settlement: the workspace yields to the board for the city; the hand never mounts.
 *   H (`-loan`)    — a reload on the verdict: the same card, both rows, no second deal.
 *   I (`-last` / `-empty`) — the last director spent / the deck empty: the tile refused WITH its reason.
 *
 * Fixtures: tests/e2e/fixtures/generate.ts § P45. Storyboard: `TM_E2E_STORYBOARD=1` (frames in screenshots/p45/).
 */

const CARD = 'Board of Directors';
const CARD_RU = 'СОВЕТ ДИРЕКТОРОВ';
const OUT = path.resolve('screenshots', 'p45');
const PRESET = {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'} as const;
const PICK = '.con-cardactions .con-deckpick--play';
const VERDICT = `${PICK} [data-deckpick-verdict]`;
const row = (key: 'play' | 'discard') => `${VERDICT} [data-verdict-row="${key}"]`;

type Wire = {
  thisPlayer: {megacredits: number, tableau: Array<{name: string, resources?: number}>},
  game: {preludeDeckSize?: number, preludeDiscardSize?: number},
  waitingFor?: {type?: string, deckPickPrompt?: unknown},
};
async function wireOf(request: APIRequestContext, id: string): Promise<Wire> {
  return await fetchPlayerModel(request, id) as unknown as Wire;
}
const onTable = (w: Wire, name: string) => w.thisPlayer.tableau.some((c) => c.name === name);
const heat = (w: Wire) => (w.thisPlayer as unknown as {heat: number}).heat;

/** PL-1561 · THE CAPSULE AS PAINTED: every distinct value the hero's director capsule shows, in order (a RECORDING armed
 *  before the press — `armWitness`, off the product's own writes; a one-shot read cannot tell «4 → 3 on the departure»
 *  from «3 at the apply»). */
const CAPSULE_WITNESS = 'p45-capsule';
async function armCapsuleProbe(page: Page): Promise<void> {
  await armWitness<string>(page, CAPSULE_WITNESS, () =>
    document.querySelector('.con-cardactions .con-composer__actcardwrap .pcard__res')?.textContent?.replace(/\s+/g, '') ?? '');
}
/** The capsule's numbers in order — an absent capsule skipped, a repeat collapsed (what the old sampler kept). */
const capsuleSeen = async (page: Page): Promise<Array<string>> => {
  const seen: Array<string> = [];
  for (const v of await witnessOf<string>(page, CAPSULE_WITNESS).values()) {
    if (v !== '' && seen[seen.length - 1] !== v) {
      seen.push(v);
    }
  }
  return seen;
};
const directors = (w: Wire) => w.thisPlayer.tableau.find((c) => c.name === CARD)?.resources ?? 0;

async function shoot(page: Page, name: string): Promise<void> {
  const dir = path.join(OUT, PRESET.id);
  fs.mkdirSync(dir, {recursive: true});
  await page.screenshot({path: path.join(dir, `p45-${name}.png`)});
}

async function storyboard(page: Page, name: string): Promise<() => Promise<void>> {
  if (process.env.TM_E2E_STORYBOARD !== '1') {
    return async () => {};
  }
  const dir = path.join(OUT, PRESET.id, `story-${name}`);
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

/** Press A until exactly one more POST is out (a swallowed press retried; a second POST is a defect). */
async function commitOnce(page: Page, posts: Array<string>, before: number, why: string): Promise<void> {
  for (let attempt = 0; attempt < 3 && posts.length === before; attempt++) {
    await press(page, 'Enter', 300);
    await expect.poll(() => posts.length, {timeout: 4_000}).toBeGreaterThan(before).catch(() => undefined);
  }
  expect(posts.length, `ONE POST — ${why}`).toBe(before + 1);
}

const focusedTile = (page: Page) => page.evaluate(() => document.querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') ?? '');

/** «ДЕЙСТВИЯ КАРТ» › P45 › НАСТРОЙКА. */
async function openSetup(page: Page): Promise<void> {
  await openCardActions(page);
  for (let i = 0; i < 4 && (await focusedTile(page)) === ''; i++) {
    await press(page, 'ArrowDown', 400);
  }
  expect(await walkFocusUntil(page, async () => await focusedTile(page) === CARD, () => focusedTile(page), 30), `never focused ${CARD}`).toBeTruthy();
  await openActionFocus(page);
  await settle(page);
}

/** The setup's A → the action's POST → the verdict stands in the zone, the deal landed. */
async function drawToVerdict(page: Page, posts: Array<string>): Promise<void> {
  await expect(page.locator('[data-reveal-split="deal"]'), 'НАСТРОЙКА reads the draw off the prelude deck').toHaveCount(1);
  await expect(page.locator('[data-reveal-split="decide"]'), '…and the decision after the reveal').toHaveCount(1);
  await commitOnce(page, posts, posts.length, 'the action');
  await expect(page.locator(VERDICT), 'the verdict stands INSIDE «ДЕЙСТВИЯ КАРТ»').toHaveCount(1, {timeout: 40_000});
  await expect(page.locator(`${PICK}[data-flow="choosing"]`), 'the deal has landed').toHaveCount(1, {timeout: 30_000});
}

/** The verdict's cursor onto `key`. */
async function focusRow(page: Page, key: 'play' | 'discard'): Promise<void> {
  for (let i = 0; i < 4 && await page.locator(`${row(key)}.con-deckpick__vrow--focused`).count() === 0; i++) {
    await press(page, key === 'play' ? 'ArrowLeft' : 'ArrowRight', 260);
  }
  await expect(page.locator(`${row(key)}.con-deckpick__vrow--focused`), `the cursor on «${key}»`).toHaveCount(1);
}

test.describe(`P45 Board of Directors · the verdict after the reveal · ${PRESET.id}`, () => {
  test.use({viewport: PRESET.viewport});

  test('B: draw → «ВЕРДИКТ» in the action\'s zone → A on «РАЗЫГРАТЬ» — ONE POST, the price, Loan on the table, the flow leaves', async ({page, request}) => {
    test.setTimeout(300_000);
    const id = await bootFixture(page, request, 'board-of-directors-loan', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    const before = await wireOf(request, id);
    await openSetup(page);
    await shoot(page, 'b-setup');
    const stop = await storyboard(page, 'play');
    await drawToVerdict(page, posts);
    await expect.poll(async () => (await crumbText(page)).toUpperCase(), {message: 'the crumb: ДЕЙСТВИЯ КАРТ › СОВЕТ ДИРЕКТОРОВ › ВЕРДИКТ'}).toMatch(new RegExp(`${CARD_RU}.*ВЕРДИКТ`));
    await expect(page.locator(`${PICK} [data-deckpick-slot="Loan"]`), 'ONE prelude drawn — Loan').toHaveCount(1);
    await expect(page.locator(`${row('play')}[data-verdict-available="true"]`), 'the play is open').toHaveCount(1);
    await expect(page.locator(`${row('play')} [data-verdict-chip="megacredits"]`), 'M€ 40 → 28').toContainText('40 → 28');
    await expect(page.locator(`${row('play')} [data-verdict-chip="card-resource"]`), 'directors 4 → 3').toContainText('4 → 3');
    await expect(page.locator(`${row('discard')}[data-verdict-sole]`), 'the discard is not the sole outcome here').toHaveCount(0);
    await expect(page.locator('.con-decision'), 'no decision band').toHaveCount(0);
    await expect(page.locator('.con-deckpick'), 'ONE deck pick — inside the action, never a band of its own').toHaveCount(1);
    await shoot(page, 'b-verdict');

    await focusRow(page, 'play');
    await armTransferWitness(page);
    await armCapsuleProbe(page);
    await commitOnce(page, posts, posts.length, 'the verdict');
    expect(posts[posts.length - 1], 'the body: the pick').toContain('Loan');
    // PL-1561 — THE DIRECTOR LEAVES ITS CARD: one token born on the hero (the source card's capsule) and absorbed there at
    // its printed icon, beside the M€ token off the rail; the capsule reads 4 until that departure, then 3 — never a
    // number that changed with nothing in the air, never above 4.
    await expect.poll(async () => (await capsuleSeen(page)).join(' → '), {timeout: 30_000, message: 'the capsule ticks 4 → 3'}).toContain('4 → 3');
    const capsule = await capsuleSeen(page);
    expect(capsule.every((v) => v === '4' || v === '3'), `the capsule never reads anything but 4 or 3: ${capsule.join(' → ')}`).toBe(true);
    await expect.poll(async () => onTable(await wireOf(request, id), 'Loan'), {timeout: 30_000, message: 'Loan played'}).toBe(true);
    await expect(page.locator('.con-cardactions'), 'the flow LEAVES — never back to the list').toHaveCount(0, {timeout: 40_000});
    await settle(page, {timeoutMs: 40_000});
    await stop();
    await shoot(page, 'b-after');
    const witness = await transferWitness(page);
    console.log(`[p45] play trail\n${transferTrail(witness)}`);
    expect(endsOverGlass(witness), 'no end over glass or nothing').toEqual([]);
    expect(witness.births.some((b) => b.under === 'hero'), `a token born on the source card (the director) — births: ${witness.births.map((b) => b.under).join(', ')}`).toBe(true);
    expect(witness.births.some((b) => b.under.startsWith('rail:megacredits')), `the price's M€ born on the rail — births: ${witness.births.map((b) => b.under).join(', ')}`).toBe(true);
    const after = await wireOf(request, id);
    expect(after.thisPlayer.megacredits - before.thisPlayer.megacredits, '−12 + 30').toBe(18);
    expect(directors(after), 'directors 4 → 3').toBe(3);
    expect(posts.length, 'two POSTs in all: the action, the verdict').toBe(2);
  });

  test('C: A on «В СБРОС» — ONE POST with no card, Loan to the prelude discard pile, nothing paid', async ({page, request}) => {
    test.setTimeout(240_000);
    const id = await bootFixture(page, request, 'board-of-directors-loan', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    const before = await wireOf(request, id);
    await openSetup(page);
    await drawToVerdict(page, posts);
    await focusRow(page, 'discard');
    await commitOnce(page, posts, posts.length, 'the discard');
    await expect.poll(async () => (await wireOf(request, id)).game.preludeDiscardSize, {timeout: 30_000, message: 'Loan in the prelude discard pile'})
      .toBe((before.game.preludeDiscardSize ?? 0) + 1);
    await expect(page.locator('.con-cardactions'), 'the flow leaves').toHaveCount(0, {timeout: 40_000});
    await settle(page, {timeoutMs: 40_000});
    const after = await wireOf(request, id);
    expect(after.thisPlayer.megacredits, 'nothing paid').toBe(before.thisPlayer.megacredits);
    expect(directors(after), 'no director spent').toBe(4);
    expect(onTable(after, 'Loan')).toBe(false);
  });

  test('D: 7 M€ — the play refused WITH its magnitude, the discard the sole outcome, marked and still pressed', async ({page, request}) => {
    test.setTimeout(240_000);
    const id = await bootFixture(page, request, 'board-of-directors-poor', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    await openSetup(page);
    await expect(page.locator('[data-reveal-split="money"]'), 'НАСТРОЙКА says only the discard is open').toContainText('5');
    await drawToVerdict(page, posts);
    await expect(page.locator(`${row('play')}[data-verdict-available="false"] [data-verdict-reason]`), 'the refusal names 5 M€').toContainText('5');
    await expect(page.locator(`${row('discard')}[data-verdict-sole="true"] [data-verdict-sole-mark]`), 'the sole outcome is marked').toHaveCount(1);
    await expect(page.locator(`${row('discard')}.con-deckpick__vrow--focused`), 'the cursor opens on the one outcome there is').toHaveCount(1);
    await shoot(page, 'd-poor');
    const n = posts.length;
    await expect.poll(() => posts.length, {timeout: 1_500}).toBeGreaterThan(n).catch(() => undefined);
    expect(posts.length, 'no auto-answer').toBe(n);
    await commitOnce(page, posts, n, 'the sole outcome, pressed');
    await expect.poll(async () => (await wireOf(request, id)).waitingFor?.deckPickPrompt === undefined, {timeout: 30_000}).toBe(true);
    expect(directors(await wireOf(request, id))).toBe(4);
  });

  test('E: the play burns — said on the row; the price paid, +15 from the card, Loan to the discard', async ({page, request}) => {
    test.setTimeout(240_000);
    const id = await bootFixture(page, request, 'board-of-directors-burn', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    const before = await wireOf(request, id);
    await openSetup(page);
    await drawToVerdict(page, posts);
    await expect(page.locator(`${row('play')}.con-deckpick__vrow--burns`), 'the row says it burns').toHaveCount(1);
    await expect(page.locator(`${row('play')} [data-verdict-chip="megacredits"]`), 'honest: 40 → 43').toContainText('40 → 43');
    await shoot(page, 'e-burn');
    await focusRow(page, 'play');
    await commitOnce(page, posts, posts.length, 'the burn');
    await expect.poll(async () => directors(await wireOf(request, id)), {timeout: 30_000, message: 'the director spent'}).toBe(3);
    await settle(page, {timeoutMs: 40_000});
    const after = await wireOf(request, id);
    expect(after.thisPlayer.megacredits - before.thisPlayer.megacredits, '−12 + 15').toBe(3);
    expect(onTable(after, 'Loan')).toBe(false);
  });

  test('F: «РАЗЫГРАТЬ» on Atmospheric Enhancers opens «ВАРИАНТ» — B back with nothing sent, A on a row → ONE POST', async ({page, request}) => {
    test.setTimeout(300_000);
    const id = await bootFixture(page, request, 'board-of-directors-variant', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    await openSetup(page);
    await drawToVerdict(page, posts);
    await focusRow(page, 'play');
    const n = posts.length;
    await press(page, 'Enter', 500);
    await expect(page.locator(`${PICK} [data-deckpick-variant]`), 'the «ВАРИАНТ» step — its third host').toHaveCount(1);
    await expect.poll(async () => (await crumbText(page)).toUpperCase(), {message: '… › ВАРИАНТ'}).toMatch(/ВАРИАНТ/);
    // The rows have their room (the prelude gives way), and the question behind recedes with its deck: both stood under the step.
    const step = await readSettled(page, () => page.evaluate((pick) => {
      const box = (el: Element) => el.getBoundingClientRect();
      const rows = Array.from(document.querySelectorAll(`${pick} [data-prelude-variant-row]`));
      const over = rows.flatMap((row) => Array.from(row.querySelectorAll('[data-prelude-variant-chips] > *')).map((chip) => Math.round(box(chip).right - box(row).right)));
      const hero = document.querySelector(`${pick} .con-deckpick__slot--varhero`);
      const layer = document.querySelector(`${pick} [data-prelude-variant]`);
      return {
        over: Math.max(...over),
        gap: hero === null || layer === null ? undefined : Math.round(box(layer).left - box(hero).right),
        behind: ['.con-deckpick__verdict', '.con-deckpick__predeck'].map((sel) => getComputedStyle(document.querySelector(`${pick} ${sel}`)!).opacity),
      };
    }, PICK), {message: 'the step at rest'});
    expect(step.over, `every chip inside its row · ${JSON.stringify(step)}`).toBeLessThanOrEqual(0);
    expect(step.gap, 'the prelude stands clear of its step').toBeGreaterThanOrEqual(0);
    expect(step.behind, 'the verdict and the prelude deck are behind').toEqual(['0', '0']);
    await shoot(page, 'f-variant');
    await press(page, 'Escape', 400);
    await expect(page.locator(`${PICK} [data-deckpick-variant]`), 'B: back to the verdict').toHaveCount(0);
    expect(posts.length, 'nothing sent').toBe(n);
    await press(page, 'Enter', 500);
    await expect(page.locator(`${PICK} [data-deckpick-variant]`)).toHaveCount(1);
    await commitOnce(page, posts, n, 'the variant row');
    expect(posts[posts.length - 1], 'the pick and the addressed `or` in one body').toMatch(/Atmospheric Enhancers[\s\S]*"or"/);
    await expect.poll(async () => onTable(await wireOf(request, id), 'Atmospheric Enhancers'), {timeout: 30_000}).toBe(true);
  });

  /*
   * #169 (CI's autopilot, game 260 — `console-leak-detector/batch-overlap`: «a deck pick and a reveal are both showing
   * cards Soil Bacteria · Symbiotic Fungus#0»). The verdict played a prelude whose OWN effect draws (Soil Bacteria: two
   * microbe cards) and the pilot pressed B on the «Разыграно» beat: the reveal of what it drew stood beside the verdict
   * that had played it. ONE batch on the screen at a time — the verdict leaves before the drawn cards are shown.
   */
  test('K: «РАЗЫГРАТЬ» on Soil Bacteria — what the prelude DRAWS is shown after the verdict has left, never beside it (B on its beat too)', async ({page, request}) => {
    test.setTimeout(300_000);
    const id = await bootFixture(page, request, 'board-of-directors-draw', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    await openSetup(page);
    await drawToVerdict(page, posts);
    await expect(page.locator(`${PICK} [data-deckpick-slot="Soil Bacteria"]`), 'Soil Bacteria drawn').toHaveCount(1);
    await focusRow(page, 'play');
    // (RECORDED from before the press: every frame's «both batches show cards».)
    await armWitness<boolean>(page, 'p45-one-batch', () => {
      const shown = (el: Element | null): boolean => el !== null && (el as HTMLElement).offsetParent !== null;
      return shown(document.querySelector('.con-deckpick [data-deckpick-slot]')) && shown(document.querySelector('.con-reveal [data-zoom-slot]'));
    });
    // WHAT SOIL BACTERIA DRAWS IS SHOWN — RECORDED from before the press, as in K2 below: B on the drawn reveal is
    // «take all», and on a page slow enough that the reveal opens before the second B, that B takes the cards — the
    // reveal WAS shown and is gone, and a read after the presses would see nothing.
    await armWitness<boolean>(page, 'p45-k-drawn-shown', () => {
      const el = document.querySelector('.con-reveal [data-zoom-slot]');
      return el !== null && (el as HTMLElement).offsetParent !== null;
    });
    await commitOnce(page, posts, posts.length, 'the play');
    // The pilot's road: B on the «Разыграно» beat, and again — the beat's B only, so never once the reveal stands.
    for (let i = 0; i < 2 && await page.locator('.con-reveal [data-zoom-slot]').count() === 0; i++) {
      await press(page, 'Escape', 600);
    }
    await expect.poll(async () => onTable(await wireOf(request, id), 'Soil Bacteria'), {timeout: 30_000, message: 'Soil Bacteria played'}).toBe(true);
    await expect.poll(async () => (await witnessOf<boolean>(page, 'p45-k-drawn-shown').values()).some((shown) => shown),
      {timeout: 40_000, message: 'what Soil Bacteria drew is shown'}).toBe(true);
    expect((await witnessOf<boolean>(page, 'p45-one-batch').values()).some((both) => both), 'never the verdict AND the reveal at once').toBe(false);
    // …and the cards are taken: the draw's own end.
    for (let i = 0; i < 8 && await page.locator('.con-reveal [data-zoom-slot]').count() > 0; i++) {
      await press(page, 'Enter', 700);
    }
    await settle(page, {timeoutMs: 40_000});
    await expect(page.locator('.con-reveal [data-zoom-slot]'), 'the drawn cards were taken — the reveal let go').toHaveCount(0);
    expect((await witnessOf<boolean>(page, 'p45-one-batch').values()).some((both) => both), 'never the verdict AND the reveal at once').toBe(false);
  });

  test('G: Early Settlement — the city on the board, the hand never mounts', async ({page, request}) => {
    test.setTimeout(300_000);
    const id = await bootFixture(page, request, 'board-of-directors-tile', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    await openSetup(page);
    await drawToVerdict(page, posts);
    await focusRow(page, 'play');
    await commitOnce(page, posts, posts.length, 'the play');
    await expect.poll(async () => (await wireOf(request, id)).waitingFor?.type, {timeout: 30_000, message: 'the city asked'}).toBe('space');
    // The hero lands on the seat first; then the workspace YIELDS to the board (the chain's host steps aside).
    await expect(page.locator('.con-board--placing'), 'the city is placed on the board').toHaveCount(1, {timeout: 40_000});
    await expect(page.locator('.con-hand'), 'the hand is not the host').toHaveCount(0);
    await shoot(page, 'g-placing');
    expect(await placeTile(page), 'the city placed').toBeTruthy();
    await expect.poll(async () => onTable(await wireOf(request, id), 'Early Settlement'), {timeout: 30_000}).toBe(true);
    await settle(page, {timeoutMs: 40_000});
  });

  test('H: a reload on the verdict — the same prelude, both rows, no second deal', async ({page, request}) => {
    test.setTimeout(240_000);
    const id = await bootFixture(page, request, 'board-of-directors-loan', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    await openSetup(page);
    await drawToVerdict(page, posts);
    const deck = (await wireOf(request, id)).game.preludeDeckSize;
    await reloadConsole(page);
    await settle(page);
    await expect(page.locator('.con-deckpick--play [data-deckpick-slot="Loan"]'), 'the same prelude').toHaveCount(1, {timeout: 40_000});
    await expect(page.locator('.con-deckpick--play [data-verdict-row]'), 'both rows').toHaveCount(2);
    expect((await wireOf(request, id)).game.preludeDeckSize, 'no second draw').toBe(deck);
    await shoot(page, 'h-reload');
  });

  for (const [fixture, reason] of [['board-of-directors-empty', 'Колода прологов пуста']] as const) {
    test(`I: ${fixture} — the tile refused WITH its reason`, async ({page, request}) => {
      test.setTimeout(180_000);
      await bootFixture(page, request, fixture, {query: PRESET.query});
      await settle(page);
      await openCardActions(page);
      await expect(page.locator(`.con-cardactions__tile[data-action-card="${CARD}"]`), 'the tile is listed').toHaveCount(1);
      await expect(page.locator('.con-cardactions'), 'the reason is said').toContainText(reason);
    });
  }

  // The «0 из 1 директора» reason itself is unit-pinned (BoardOfDirectors.spec): this generation the tile reads «used»,
  // which outranks it — the stand proves the last director leaves the card and the flow ends on the board.
  test('I′: the last director spent — 0 on the card, the flow leaves', async ({page, request}) => {
    test.setTimeout(240_000);
    const id = await bootFixture(page, request, 'board-of-directors-last', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    await openSetup(page);
    await drawToVerdict(page, posts);
    await focusRow(page, 'play');
    await commitOnce(page, posts, posts.length, 'the play');
    await expect.poll(async () => directors(await wireOf(request, id)), {timeout: 30_000}).toBe(0);
    await expect(page.locator('.con-cardactions'), 'the flow leaves').toHaveCount(0, {timeout: 40_000});
    await settle(page, {timeoutMs: 40_000});
  });

  test('J: Helion — «РАЗЫГРАТЬ» opens «› ОПЛАТА» in the rows\' place; B back with nothing sent; A pays and plays in ONE POST', async ({page, request}) => {
    test.setTimeout(300_000);
    const id = await bootFixture(page, request, 'board-of-directors-helion', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    const before = await wireOf(request, id);
    await openSetup(page);
    await drawToVerdict(page, posts);
    await focusRow(page, 'play');
    // THE VERDICT PROMISES NO WALLET IT CANNOT KEEP. Helion holds 5 M€ and pays the rest of the 12 in heat: the server
    // offers the play, and the row used to read «5 → −7». How the price is split is the payment step's — the row names
    // the price and the director's «4 → 3», and prints no M€ chip.
    await expect(page.locator(`${row('play')} [data-verdict-chip="card-resource"]`), 'the director\'s chip stands').toContainText('4 → 3');
    await expect(page.locator(`${row('play')} [data-verdict-chip="megacredits"]`), 'no M€ chip where the M€ alone do not cover the price').toHaveCount(0);
    await expect(page.locator(row('play')), 'no number under zero on the play\'s row').not.toHaveText(/→\s*[-−]\d/);
    const n = posts.length;
    await press(page, 'Enter', 500);
    await expect(page.locator(`${PICK} [data-deckpick-pay]`), 'the payment stands in the verdict\'s place').toHaveCount(1);
    await expect(page.locator(VERDICT), 'the rows give it their place').toHaveCount(0);
    await expect.poll(async () => (await crumbText(page)).toUpperCase(), {message: '… › ОПЛАТА'}).toMatch(/ОПЛАТА/);
    expect(posts.length, 'nothing sent before the payment').toBe(n);
    // THE CARD IS RE-SOLVED WITH ITS STAGE'S FOOT. The payment is taller than the rows it replaced; the row gave it the
    // difference — and a card solved for the verdict stood cut by its own row, head and foot, for as long as the
    // payment stood (a card of 1138 px in a row of 906 on the couch's 4K). The audit's own word on the stage, with the
    // payment standing and again back at the verdict: the drawn card is whole.
    const cardCuts = async (what: string) => (await auditLayout(page, what)).findings
      .filter((f) => (f.kind === 'unit-cut' || f.kind === 'cut') && /con-ws-stage-row/.test(`${f.cls} ${f.detail}`))
      .map((f) => `${f.cls} · ${f.detail.slice(0, 120)}`);
    expect(await cardCuts('the verdict stage with its payment standing'), 'the drawn card stands whole over its payment').toEqual([]);
    await shoot(page, 'j-pay');
    await press(page, 'Escape', 400);
    await expect(page.locator(VERDICT), 'B: back to the verdict').toHaveCount(1);
    await expect(page.locator(`${PICK} [data-deckpick-pay]`)).toHaveCount(0);
    expect(posts.length, 'nothing sent').toBe(n);
    expect(await cardCuts('back at the verdict'), 'back at the verdict the drawn card is whole').toEqual([]);
    await press(page, 'Enter', 500);
    await expect(page.locator(`${PICK} [data-deckpick-pay]`)).toHaveCount(1);
    await armTransferWitness(page);
    await commitOnce(page, posts, n, 'the pick and its payment');
    const body = posts[posts.length - 1];
    expect(body, 'the pick').toContain('Loan');
    expect(body, 'the payment rides the same POST, addressed').toMatch(/"payment"[\s\S]*"heat"/);
    await expect.poll(async () => onTable(await wireOf(request, id), 'Loan'), {timeout: 30_000, message: 'Loan played'}).toBe(true);
    await settle(page, {timeoutMs: 40_000});
    const after = await wireOf(request, id);
    expect(after.waitingFor?.type, 'no payment asked after the POST').not.toBe('payment');
    expect(directors(after), 'directors 4 → 3').toBe(3);
    const paidHeat = heat(before) - heat(after);
    const paidMc = before.thisPlayer.megacredits + 30 - after.thisPlayer.megacredits;
    expect(paidHeat + paidMc, 'the 12 M€ price, paid in heat and M€').toBe(12);
    expect(paidHeat, 'Helion paid with heat').toBeGreaterThan(0);
    const witness = await transferWitness(page);
    console.log(`[p45] helion trail\n${transferTrail(witness)}`);
    expect(witness.births.some((b) => b.under.startsWith('rail:heat')), `the price leaves the HEAT row — births: ${witness.births.map((b) => b.under).join(', ')}`).toBe(true);
  });

  test('A: the deployment — the four directors fly off the printed busts onto P45\'s shelf capsule', async ({page, request}) => {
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
    expect(await playQueueCard(page, corp), 'the corporation played').toBe(true);
    await waitQueueIdle(page);
    await settle(page, {timeoutMs: 30_000});
    await armTransferWitness(page);
    const stop = await storyboard(page, 'deploy');
    expect(await playQueueCard(page, CARD), 'P45 deployed from the queue').toBe(true);
    await expect.poll(async () => directors(await wireOf(request, id)), {timeout: 30_000, message: 'the server: 4 directors'}).toBe(4);
    await waitQueueIdle(page);
    await settle(page, {timeoutMs: 40_000});
    await stop();
    await shoot(page, 'a-deployed');
    const witness = await transferWitness(page);
    console.log(`[p45] deploy trail\n${transferTrail(witness)}`);
    expect(endsOverGlass(witness), 'no end over glass or nothing').toEqual([]);
    const onShelf = witness.landings.filter((l) => l.under.includes(CARD));
    expect(onShelf.length, `the directors land on P45's own capsule — landings: ${witness.landings.map((l) => l.under).join(', ')}`).toBeGreaterThan(0);
  });

  test('I″: the last director spent in an earlier generation — the tile refused «0 из 1 директора»', async ({page, request}) => {
    test.setTimeout(180_000);
    await bootFixture(page, request, 'board-of-directors-spent', {query: PRESET.query});
    await settle(page);
    await openCardActions(page);
    await expect(page.locator(`.con-cardactions__tile[data-action-card="${CARD}"]`), 'the tile is listed').toHaveCount(1);
    await expect(page.locator('.con-cardactions'), 'the reason names the directors with its count').toContainText('0 из 1 директора');
    await shoot(page, 'i-spent');
  });
});

/*
 * #169 ON THE AUTOPILOT's SCREEN: the CI game was a 1280×720 handheld, and its B came on the «Разыграно» beat itself
 * (the bar reading «Разыграно», the played prelude on its way to the table) — the same law at that size and moment.
 */
test.describe(`P45 Board of Directors · what a played prelude draws · deck`, () => {
  test.use({viewport: {width: 1280, height: 720}});

  /*
   * K4 — the box's autopilot on `59f2042`, game 2624 (`workspace-outcome/host-gone/card-actions`): «РАЗЫГРАТЬ» on Old
   * Mining Colony — the played prelude BUILDS A COLONY, then discards. The colony is the action's next stage: it opens
   * INSIDE «ДЕЙСТВИЯ КАРТ» (the stack `card-actions › colonies`), never as a root of its own that closes the workspace
   * under its claim («the claim … outlived its host»). The pilot's road: ↑ and LB on the «Разыграно» beat.
   */
  test("K4: «РАЗЫГРАТЬ» on Old Mining Colony — the colony stands inside the action's workspace and is built there; its claim never outlives its host", async ({page, request}) => {
    test.setTimeout(300_000);
    const orphaned: Array<string> = [];
    page.on('console', (m) => {
      if (m.text().includes('outlived its host')) {
        orphaned.push(m.text());
      }
    });
    const id = await bootFixture(page, request, 'board-of-directors-colony', {query: PRESET.query});
    await settle(page);
    const posts = watchPosts(page);
    await openSetup(page);
    await drawToVerdict(page, posts);
    await expect(page.locator(`${PICK} [data-deckpick-slot="Old Mining Colony"]`), 'Old Mining Colony drawn').toHaveCount(1);
    await focusRow(page, 'play');
    await commitOnce(page, posts, posts.length, 'the play');
    // The pilot's road: ↑ and LB on the «Разыграно» beat.
    await press(page, 'ArrowUp', 400);
    await press(page, 'KeyQ', 400);
    await expect.poll(async () => (await wireOf(request, id)).waitingFor?.type, {timeout: 30_000, message: 'the server asks the colony'}).toBe('colony');
    const stack = () => page.evaluate(() => {
      const d = (window as unknown as {__conColonyDiag?: () => {stack: Array<{kind: string}>}}).__conColonyDiag?.();
      return (d?.stack ?? []).map((f) => f.kind).join('>');
    });
    await expect.poll(stack, {timeout: 30_000, message: "the colony step stands INSIDE the action's workspace"}).toBe('card-actions>colonies');
    // A builds it there — on the first pickable tile the step landed the cursor on.
    for (let i = 0; i < 6 && (await wireOf(request, id)).waitingFor?.type === 'colony'; i++) {
      await press(page, 'Enter', 900);
    }
    await expect.poll(async () => (await wireOf(request, id)).waitingFor?.type, {timeout: 30_000, message: 'the colony is built'}).not.toBe('colony');
    await settle(page, {timeoutMs: 40_000});
    expect(orphaned, "the action's claim never outlived its host").toEqual([]);
  });

  test('K2: the drawn cards after the verdict has left — B pressed through the beat of the play, at a quick pace', async ({page, request}) => {
    test.setTimeout(300_000);
    const id = await bootFixture(page, request, 'board-of-directors-draw', {query: '&consoleProfile=handheld'});
    await settle(page);
    const posts = watchPosts(page);
    await openSetup(page);
    await drawToVerdict(page, posts);
    await focusRow(page, 'play');
    await armWitness<boolean>(page, 'p45-one-batch-deck', () => {
      const shown = (el: Element | null): boolean => el !== null && (el as HTMLElement).offsetParent !== null;
      return shown(document.querySelector('.con-deckpick [data-deckpick-slot]')) && shown(document.querySelector('.con-reveal [data-zoom-slot]'));
    });
    // WHAT SOIL BACTERIA DRAWS IS SHOWN — RECORDED from before the press (tests.md § КАК ПИСАТЬ E2E-ПРОВЕРКУ: a transient is
    // recorded, never read once later). B on the drawn reveal is «take all» (`ConsoleRevealOverlay`, mode `drawn`): on a
    // page slow enough that the reveal opens before the player's last B, that B takes the cards — the reveal WAS shown
    // and is gone again. A read after the presses saw nothing (the box at six workers, 2026-12-02: one red; alone it
    // passed five times; under the starved renderer the old check failed 4 of 4).
    await armWitness<boolean>(page, 'p45-k2-drawn-shown', () => {
      const el = document.querySelector('.con-reveal [data-zoom-slot]');
      return el !== null && (el as HTMLElement).offsetParent !== null;
    });
    await commitOnce(page, posts, posts.length, 'the play');
    // (B while the played prelude is on its way — the beat — at a player's quick pace, up to four times: the beat's B
    // only, so never once the reveal it leads to stands.)
    for (let i = 0; i < 4 && await page.locator('.con-reveal [data-zoom-slot]').count() === 0; i++) {
      await press(page, 'Escape', 250);
    }
    await expect.poll(async () => onTable(await wireOf(request, id), 'Soil Bacteria'), {timeout: 30_000, message: 'Soil Bacteria played'}).toBe(true);
    await expect.poll(async () => (await witnessOf<boolean>(page, 'p45-k2-drawn-shown').values()).some((shown) => shown),
      {timeout: 40_000, message: 'what Soil Bacteria drew is shown'}).toBe(true);
    for (let i = 0; i < 8 && await page.locator('.con-reveal [data-zoom-slot]').count() > 0; i++) {
      await press(page, 'Enter', 700);
    }
    await settle(page, {timeoutMs: 40_000});
    await expect(page.locator('.con-reveal [data-zoom-slot]'), 'the drawn cards were taken — the reveal let go').toHaveCount(0);
    expect((await witnessOf<boolean>(page, 'p45-one-batch-deck').values()).some((both) => both), 'never the verdict AND the reveal at once').toBe(false);
  });

  test('K3: at a MarsBot table, the verdict the seat\'s second action — the bot\'s turn follows; the drawn cards after the verdict, never beside it', async ({page, request}) => {
    test.setTimeout(300_000);
    const id = await bootFixture(page, request, 'board-of-directors-draw-bot', {query: '&consoleProfile=handheld'});
    await settle(page);
    const posts = watchPosts(page);
    await openSetup(page);
    await drawToVerdict(page, posts);
    await focusRow(page, 'play');
    await armWitness<boolean>(page, 'p45-one-batch-bot', () => {
      const shown = (el: Element | null): boolean => el !== null && (el as HTMLElement).offsetParent !== null;
      return shown(document.querySelector('.con-deckpick [data-deckpick-slot]')) && shown(document.querySelector('.con-reveal [data-zoom-slot]'));
    });
    await commitOnce(page, posts, posts.length, 'the play');
    for (let i = 0; i < 4; i++) {
      await press(page, 'Escape', 500);
    }
    await expect.poll(async () => onTable(await wireOf(request, id), 'Soil Bacteria'), {timeout: 30_000, message: 'Soil Bacteria played'}).toBe(true);
    for (let i = 0; i < 12 && await page.locator('.con-reveal [data-zoom-slot]').count() === 0; i++) {
      await press(page, 'ArrowDown', 700);
    }
    for (let i = 0; i < 8 && await page.locator('.con-reveal [data-zoom-slot]').count() > 0; i++) {
      await press(page, 'Enter', 700);
    }
    await settle(page, {timeoutMs: 60_000});
    expect((await witnessOf<boolean>(page, 'p45-one-batch-bot').values()).some((both) => both), 'never the verdict AND the reveal at once').toBe(false);
  });
});

/*
 * THE PRELUDE DECK'S COLUMN STANDS IN ITS STAGE, CLEAR OF THE STATUS BAND (#378 — the couch's 4K showed «СБРОС · 1»
 * eight pixels above the corner of the stage's status band, the piles' column standing the height of the row). The
 * column is an object of a fixed size beside the cards; on a lower frame the row is lower. On every frame, at rest on
 * the verdict: the column's box inside the stage that holds it, clear of the status band by the stage's own gap, and
 * the audit names nothing of the column.
 */
for (const frame of [
  {id: 'deck-800', viewport: {width: 1280, height: 800}, query: '&consoleProfile=handheld'},
  {id: 'hd-720', viewport: {width: 1280, height: 720}, query: '&consoleProfile=handheld'},
  {id: 'fhd-1080', viewport: {width: 1920, height: 1080}, query: '&consoleProfile=auto'},
  {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'},
] as const) {
  test.describe(`P45 Board of Directors · the prelude deck's column on its frame · ${frame.id}`, () => {
    test.use({viewport: frame.viewport, deviceScaleFactor: 1, screen: frame.viewport});

    test('the verdict: the piles\' column inside its stage, clear of the status band', async ({page, request}) => {
      test.setTimeout(240_000);
      await bootFixture(page, request, 'board-of-directors-loan', {query: frame.query});
      await settle(page);
      const posts = watchPosts(page);
      await openSetup(page);
      await drawToVerdict(page, posts);
      await expect.poll(async () => (await crumbText(page)).toUpperCase(), {message: 'the crumb: … › ВЕРДИКТ'}).toMatch(/ВЕРДИКТ/);
      await settle(page, {timeoutMs: 30_000});
      const read = await readSettled(page, () => page.evaluate(() => {
        const box = (el: Element | null | undefined) => (el === null || el === undefined ? null : (({left, top, right, bottom}) =>
          [Math.round(left), Math.round(top), Math.round(right), Math.round(bottom)])(el.getBoundingClientRect()));
        const deck = document.querySelector('.con-deckpick--play .con-deckpick__predeck');
        const status = document.querySelector('.con-deckpick--play .con-deckpick__status');
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        return {deck: box(deck), status: box(status), stage: box(deck?.parentElement), rem};
      }), {message: 'the piles\' column at rest'});
      const said = JSON.stringify(read);
      test.info().annotations.push({type: 'predeck', description: `${frame.id}: ${said}`});
      expect(read.deck, `the column stands · ${said}`).not.toBeNull();
      const [, dt, , db] = read.deck!;
      if (read.stage !== null) {
        expect(dt >= read.stage[1] - 1 && db <= read.stage[3] + 1, `the column inside its stage · ${said}`).toBe(true);
      }
      if (read.status !== null) {
        expect(read.status[1] - db, `the column clear of the status band by the stage's gap (≥ .4 rem) · ${said}`).toBeGreaterThanOrEqual(Math.round(0.4 * read.rem));
      }
      const audit = await auditLayout(page, `the verdict on ${frame.id}`);
      expect(audit.findings.filter((f) => f.cls.includes('con-predeck') || f.cls.includes('con-deckpick__predeck')).map((f) => `${f.cls} · ${f.detail.slice(0, 100)}`),
        `the audit names nothing of the column · ${said}`).toEqual([]);
    });
  });
}
