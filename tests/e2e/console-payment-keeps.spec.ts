import * as fs from 'node:fs';
import * as path from 'node:path';
import {test, expect, Page} from './consoleTest';
import {bootFixture, fetchPlayerModel, openHandPlayComposer, placeTile, press, pressUntil} from './consoleStart';
import {readSettled} from './settledRead';
import {TileType} from '../../src/common/TileType';

/**
 * WHAT A PAYMENT LEAVES MUST STILL PLAY THE CARD — at the sheet (#248; the engine fuzz's seed 2078700509, as a player
 * meets it). Fixture `payment-keeps-cell`: 9 M€ and 12 steel, Industrial Center (4 M€, a building) in hand, and cities
 * whose every free neighbour is a mild hazard: wherever its tile goes, its cell costs 8 M€, and only money pays for a
 * cell.
 *
 *  1. The sheet says what it keeps back and what for, beside the rows; the M€ row still reads the whole wallet
 *     («9 → 9»): nothing is spent of it.
 *  2. One steel less does not turn those 8 M€ into the card's: the mix is SHORT, the play is refused on the sheet, and
 *     nothing on it moves (the panel's layout contract).
 *  3. The mix it offers plays the card to its end: its cell is paid for, the tile stands, the server agrees.
 *
 * Screenshots → `screenshots/payment-keeps/`.
 */
const CARD = 'Industrial Center:ares';
const OUT = path.resolve('screenshots', 'payment-keeps');
const SHEET = '.con-composer--play';

type Wire = {
  thisPlayer: {megacredits: number, steel: number, tableau: Array<{name: string}>},
  game: {gameAge?: number, spaces: Array<{id: string, tileType?: number}>},
};

/**
 * The boxes a changing mix may not move, UNROUNDED (a pin that rounded moved the whole sheet by half a pixel at the
 * first press). The commit is read by its right edge and its line: a refused one says its reason in place of its
 * verb, so it grows to the left by design.
 */
async function boxes(page: Page): Promise<Record<string, Array<number>>> {
  return readSettled(page, () => page.evaluate((sheet) => {
    const rect = (selector: string) => document.querySelector(`${sheet} ${selector}`)?.getBoundingClientRect();
    const box = (selector: string): Array<number> => {
      const r = rect(selector);
      return r === undefined ? [] : [r.x, r.y, r.width, r.height].map((n) => Number(n.toFixed(2)));
    };
    const commit = rect('.con-composer__cta');
    return {
      kept: box('[data-pay-kept]'), rows: box('.con-pay__rows'), verdict: box('.con-paystatus'),
      commitLine: commit === undefined ? [] : [commit.right, commit.top, commit.height].map((n) => Number(n.toFixed(2))),
    };
  }, SHEET));
}

for (const preset of [
  {id: 'fhd', viewport: {width: 1920, height: 1080}, query: '&consoleProfile=auto'},
  {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'},
] as const) {
  test.describe(`what a payment leaves must still play the card · ${preset.id}`, () => {
    test.use({viewport: preset.viewport});

    test(`the sheet keeps the cell's price back, says so, and plays to the end (${preset.id})`, async ({page, request}) => {
      test.setTimeout(300_000);
      const playerId = await bootFixture(page, request, 'payment-keeps-cell', {query: preset.query});
      const wire = async () => await fetchPlayerModel(request, playerId) as unknown as Wire;
      await openHandPlayComposer(page, CARD);

      const sheet = page.locator(SHEET);
      const kept = sheet.locator('[data-pay-kept]');
      const steel = sheet.locator('.con-payrow[data-pay-unit="steel"] .con-payrow__used');
      const money = sheet.locator('.con-payrow[data-pay-unit="megacredits"]');
      const status = sheet.locator('.con-paystatus');
      const commit = sheet.locator('.con-composer__cta');

      // 1 · what is kept back, what for, and the whole wallet.
      await expect(kept, 'one line says what the sheet keeps back').toHaveCount(1);
      await expect(kept).toContainText(/не тратить\s*8/i);
      await expect(kept).toContainText('плата за место тайла');
      await expect(steel, 'steel pays for the card').toHaveText('2');
      await expect(money.locator('.con-payrow__before'), 'nothing is taken: one figure, never «9 → 9»').toHaveCount(0);
      await expect(money.locator('.con-payrow__after'), 'the wallet is whole: what is kept is not spent').toHaveText('9');
      await expect(status).toHaveClass(/con-paystatus--exact/);
      fs.mkdirSync(OUT, {recursive: true});
      await page.screenshot({path: path.join(OUT, `${preset.id}-1-kept.png`)});
      const before = await boxes(page);
      expect([before.kept.length, before.commitLine.length], 'the kept line and the commit have boxes').toEqual([4, 3]);
      const age = (await wire()).game.gameAge;

      // 2 · one steel less: short, refused on the sheet, nothing moved, nothing sent.
      await pressUntil(page, 'KeyQ', async () => (await steel.textContent())?.trim() === '1', {tries: 4});
      await expect(status, '1 steel and the 1 M€ that may be spent pay 3 of 4').toHaveClass(/con-paystatus--short/);
      await expect(commit).toHaveClass(/con-composer__cta--off/);
      await expect(kept).toContainText(/не тратить\s*8/i);
      expect(await boxes(page), 'a changing mix moves nothing').toEqual(before);
      await page.screenshot({path: path.join(OUT, `${preset.id}-2-short.png`)});
      expect((await wire()).game.gameAge, 'nothing was sent').toBe(age);

      // 3 · the mix the sheet offers, to the tile on the board.
      await pressUntil(page, 'KeyE', async () => (await steel.textContent())?.trim() === '2', {tries: 4});
      await expect(status).toHaveClass(/con-paystatus--exact/);
      await expect(commit).toHaveClass(/con-composer__cta--ready/);
      await press(page, 'Enter', 900);
      await expect(page.locator('.con-context'), 'the board asks for the cell').toContainText(/размещение тайла/i, {timeout: 30_000});
      expect(await placeTile(page), 'the tile is placed').toBe(true);
      await expect.poll(async () => (await wire()).game.spaces.filter((s) => s.tileType === TileType.INDUSTRIAL_CENTER).length,
        {message: 'the tile stands', timeout: 30_000}).toBe(1);
      await expect.poll(async () => (await wire()).thisPlayer.megacredits, {message: 'its cell is paid for: 9 − 8', timeout: 30_000}).toBe(1);
      expect((await wire()).thisPlayer.tableau.map((c) => c.name), 'and the card is played').toContain(CARD);
    });
  });
}
