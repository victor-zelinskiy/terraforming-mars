import {test, expect, Page} from './consoleTest';
import {bootFixtureSeats, press, settle} from './consoleStart';
import {readSettled} from './settledRead';

/**
 * THE HEAD'S TIERS ARE THE MODE'S, NEVER THE TEXT'S — the album under a mode bar stands still while the player picks.
 *
 * The patent sale's summary («ВЫБРАНО: 0 · +0 · ⚡ +1 … за каждую карту · 20 → 20») lived on the WRAPPING line of the
 * hand's head. At zero picks its «per card» labels made it too long for the filters' line — two tiers; the first pick
 * took the labels away, the bar moved up beside the filters — one tier — and the album below gained a tier's height in
 * that very frame: at TV 4K every card re-fitted 7.6 % larger and 100 px higher under the thumb that had just pressed
 * it (the motion census of the sale named the page, its rows and its cards). The last un-pick took it all back.
 *
 * THE LAW, measured at rest (`readSettled`) on the sale with two table answers (fixture `research-startups-sale`, a
 * hand of six): the album page's box and the cursor card's box are THE SAME at 0, 1 and 4 picks and after un-picking
 * back to 0 — every edge within 1 px; and the bar never runs past its row.
 *
 * THE PLANTED CONTROL (TV 4K, where the wrap was observed): the same walk with the bar laid out as it was (an inline
 * member of the wrapping line) MUST move the page by at least 50 px between 0 and 1 picks — a check that cannot see
 * the defect proves nothing.
 */

type Preset = {id: string, viewport: {width: number, height: number}, query: string};
const TV: Preset = {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'};
const FHD: Preset = {id: 'fhd', viewport: {width: 1920, height: 1080}, query: '&consoleProfile=auto'};

/** The bar as it was laid out before the law: an inline member of the head's wrapping line — and a member that JOINS it at the
 *  first pick (the sum, which an empty sale does not say) wide enough for that line to run out: the plant is about the line that
 *  wraps, never about how wide the product's words happen to be. */
const BAR_AS_IT_WAS = '.con-hand__salebar { display: inline-flex !important; flex: 0 1 auto !important; min-width: auto !important; } ' +
  '.con-hand__salebar-item--gain { min-width: 24rem !important; }';

type Box = {x: number, y: number, w: number, h: number};
type Album = {page: Box, card: Box, bar: Box, row: Box, picked: number};

const focusedRow = async (page: Page) =>
  (await page.locator('.con-stdp__card--focused .con-stdp__name').textContent().catch(() => '')) ?? '';

async function focusRow(page: Page, re: RegExp): Promise<void> {
  const snake = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowDown'];
  for (let i = 0; i < 6 && !re.test(await focusedRow(page)); i++) {
    await press(page, 'ArrowUp', 200);
  }
  for (let i = 0; i < snake.length && !re.test(await focusedRow(page)); i++) {
    await press(page, snake[i], 240);
  }
  expect(re.test(await focusedRow(page)), `could not focus ${re}`).toBeTruthy();
}

/** How many cards the sale's own summary says are picked (its first number). */
const picked = (page: Page) => page.evaluate(() =>
  Number((document.querySelector('.con-stdp .con-hand__salebar .con-hand__salebar-num')?.textContent ?? '').trim()));

/** The album at rest: the page that holds the cursor, the cursor's card, the mode bar and the row it stands in. */
async function album(page: Page, what: string): Promise<Album> {
  return readSettled(page, () => page.evaluate(() => {
    const box = (el: Element | null | undefined) => {
      const r = el?.getBoundingClientRect();
      return r === undefined ? {x: -1, y: -1, w: -1, h: -1} : {x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height)};
    };
    const hand = document.querySelector('.con-stdp .con-hand');
    const card = hand?.querySelector('.con-hand__slot--selected');
    const bar = hand?.querySelector('.con-hand__salebar');
    return {
      page: box(card?.closest('.con-hand__page')),
      card: box(card),
      bar: box(bar),
      row: box(bar?.parentElement),
      picked: Number((bar?.querySelector('.con-hand__salebar-num')?.textContent ?? '').trim()),
    };
  }), {message: `the album under the sale · ${what}`});
}

/** Open «Продажа патентов» from the board: the basic-actions wheel → standard projects → the sale's row → its hand. */
async function openSale(page: Page): Promise<void> {
  await press(page, 'Comma', 1100);
  await press(page, 'Enter', 1400);
  await page.waitForSelector('.con-stdp', {timeout: 15_000});
  await focusRow(page, /продажа патентов/i);
  await settle(page);
  await press(page, 'Enter', 1800);
  await page.waitForSelector('.con-stdp .con-hand .con-hand__salebar', {timeout: 15_000});
  await settle(page);
}

/** Press A on the cursor's card and wait for the SUMMARY to count it (the product's own word that the pick stands). */
async function toggle(page: Page, expected: number): Promise<void> {
  await press(page, 'Enter', 300);
  await expect.poll(() => picked(page), {timeout: 8000, message: `the sale counts ${expected} card(s)`}).toBe(expected);
}

/** The walk: 0 picks → 1 → 4 → back to 0, the album read at rest at each stop. */
async function walk(page: Page, stops: ReadonlyArray<number>): Promise<Record<number, Album>> {
  const out: Record<number, Album> = {};
  const seen = async (n: number, what: string) => {
    if (stops.includes(n) && out[n] === undefined) {
      out[n] = await album(page, what);
    }
  };
  await seen(0, '0 picks');
  await toggle(page, 1);
  await seen(1, '1 pick');
  if (stops.some((n) => n > 1 || n < 0)) {
    for (let i = 2; i <= 4; i++) {
      await press(page, 'ArrowRight', 300);
      await toggle(page, i);
    }
    await seen(4, '4 picks');
    await toggle(page, 3);
    for (let i = 2; i >= 0; i--) {
      await press(page, 'ArrowLeft', 300);
      await toggle(page, i);
    }
    if (stops.includes(-1)) {
      out[-1] = await album(page, 'un-picked back to 0');
    }
  }
  return out;
}

const edges = (a: Box, b: Box) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.x + a.w - b.x - b.w), Math.abs(a.y + a.h - b.y - b.h));
const says = (name: string, a: Album) =>
  `${name}: page ${a.page.x},${a.page.y} ${a.page.w}×${a.page.h} · card ${a.card.x},${a.card.y} ${a.card.w}×${a.card.h} · bar ${a.bar.x},${a.bar.y} ${a.bar.w}×${a.bar.h} in a row ${a.row.x},${a.row.y} ${a.row.w}×${a.row.h}`;

for (const preset of [TV, FHD]) {
  test.describe(`console · the hand's head keeps its tiers under a mode bar · ${preset.id}`, () => {
    test.use({viewport: preset.viewport});

    test('the patent sale: the album and the card under the thumb stand still at 0, 1 and 4 picks and back at 0', async ({page, request}) => {
      test.setTimeout(240_000);
      await bootFixtureSeats(page, request, 'research-startups-sale', {query: preset.query});
      await settle(page);
      await openSale(page);
      const at = await walk(page, [0, 1, 4, -1]);
      const table = [says('0 picks', at[0]), says('1 pick', at[1]), says('4 picks', at[4]), says('back at 0', at[-1])].join('\n');
      console.log(`[head-tiers · ${preset.id}]\n${table}`);
      expect(at[0].page.w, `the album page was read\n${table}`).toBeGreaterThan(0);
      expect(at[0].card.w, `the cursor's card was read\n${table}`).toBeGreaterThan(0);
      for (const [name, stop] of [['1 pick', at[1]], ['4 picks', at[4]], ['back at 0', at[-1]]] as const) {
        expect(edges(at[0].page, stop.page), `the album page stands where it stood at 0 picks · ${name}\n${table}`).toBeLessThanOrEqual(1);
      }
      // (The cursor is on the first card at 0 and at 1 picks, and back on it after the un-pick: the same card, the same box.)
      expect(edges(at[0].card, at[1].card), `the pressed card keeps its box at the press\n${table}`).toBeLessThanOrEqual(1);
      expect(edges(at[0].card, at[-1].card), `…and after the last un-pick\n${table}`).toBeLessThanOrEqual(1);
      expect(at[0].card.h, `a card is the same height in every state\n${table}`).toBe(at[4].card.h);
      // THE BAR NEVER RUNS PAST ITS ROW (a bar that outgrows it yields inside, by an ellipsis of its own).
      for (const [name, stop] of [['0 picks', at[0]], ['1 pick', at[1]], ['4 picks', at[4]]] as const) {
        expect(stop.bar.x + stop.bar.w, `the bar ends inside its row · ${name}\n${table}`).toBeLessThanOrEqual(stop.row.x + stop.row.w + 1);
      }
    });
  });
}

test.describe(`console · the hand's head keeps its tiers under a mode bar · CONTROL · ${TV.id}`, () => {
  test.use({viewport: TV.viewport});

  test('PLANTED: the bar laid out as it was (an inline member of the wrapping line) moves the album at the first pick', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixtureSeats(page, request, 'research-startups-sale', {query: TV.query});
    await settle(page);
    await page.addStyleTag({content: BAR_AS_IT_WAS});
    await openSale(page);
    const at = await walk(page, [0, 1]);
    const table = [says('0 picks', at[0]), says('1 pick', at[1])].join('\n');
    console.log(`[head-tiers · control · ${TV.id}]\n${table}`);
    expect(edges(at[0].page, at[1].page), `the defect is THERE without the law: the page moves at the first pick\n${table}`).toBeGreaterThanOrEqual(50);
  });
});
