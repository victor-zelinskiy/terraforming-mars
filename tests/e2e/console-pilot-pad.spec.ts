import {Page} from '@playwright/test';
import {GLYPH_SETS, GlyphSetId} from '@/client/gamepad/glyphSets';
import {allGlyphLabels, HandsPage, padHands, padPageScript} from '../testing/padHands';
import {bootFixture, settle} from './consoleStart';
import {expect, test} from './consoleTest';

/**
 * THE PILOT's PAD ON A REAL PAGE (FREEZE ZERO, stage M ⑧ — `tests/testing/padHands.ts`, the hands of the Autopilot's
 * player lane). What a unit test cannot hold: the product's own poll reads this pad, its own gate makes the first press
 * the pad's first appearance, and the bar takes that pad's labels.
 *
 * The walk is the shortest there is: the basic actions' wheel opened by the trigger and closed by B, on each family of
 * pad, with not one key pressed. Then again on a starved page (×6): a press is never lost and never seen twice there
 * either, or the wheel would not stand where the press left it.
 */
const FAMILIES = Object.keys(GLYPH_SETS) as ReadonlyArray<GlyphSetId>;

/** The page with this family's pad, every key it hears counted, and the hands that press the pad. */
async function pageWithPad(page: Page, family: GlyphSetId): Promise<{hands: ReturnType<typeof padHands>, problems: Array<string>}> {
  await page.addInitScript(() => {
    const w = window as unknown as {__keysHeard: number};
    w.__keysHeard = 0;
    window.addEventListener('keydown', () => w.__keysHeard++, true);
  });
  await page.addInitScript({content: padPageScript(family)});
  const problems: Array<string> = [];
  return {hands: padHands(page as unknown as HandsPage, (what) => problems.push(what)), problems};
}
const keysHeard = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as {__keysHeard: number}).__keysHeard);
const barLabels = (page: Page): Promise<Array<string>> =>
  page.evaluate(() => [...document.querySelectorAll('.con-cmdbar__cmd .gp-glyph')].map((glyph) => (glyph.textContent ?? '').trim()));
const labelsOf = (family: GlyphSetId): ReadonlySet<string> => new Set(Object.values(GLYPH_SETS[family]).map((spec) => spec.label));

test.describe('the pilot\'s pad on a real page', () => {
  for (const family of FAMILIES) {
    test(`${family} · the product reads the pad: a press opens, B closes, the bar takes its labels, and no key is pressed`, async ({page, request}) => {
      const {hands, problems} = await pageWithPad(page, family);
      await bootFixture(page, request, 'aerial-mappers', {landing: 'board'});
      await settle(page);
      const before = await keysHeard(page);
      // The browser's gate: until a button goes down no page knows of a pad, and the bar prints the default set.
      const first = await barLabels(page);
      expect(first.length, 'the board home has commands').toBeGreaterThan(0);
      expect(first.filter((label) => !labelsOf('xbox').has(label)), 'the default set, before the first press').toEqual([]);

      await hands.tap('Comma');
      await expect(page.locator('.con-quick'), 'the trigger opened the wheel').toBeVisible();
      // The first press IS the pad's first appearance: from then on every label of the bar is that pad's own.
      await expect.poll(async () => (await barLabels(page)).filter((label) => !labelsOf(family).has(label)),
        {message: `the bar's labels are the ${family} pad's`}).toEqual([]);
      const open = await barLabels(page);
      expect(open, 'the way out of the wheel, by that pad\'s own label').toContain(GLYPH_SETS[family].back.label);
      expect(open.filter((label) => !allGlyphLabels().has(label)), 'and the pilot has a word for each').toEqual([]);

      await hands.tap('Escape');
      await expect(page.locator('.con-quick'), 'B closed it').toHaveCount(0);
      expect(problems, 'every press was read through by the page').toEqual([]);
      expect(await keysHeard(page), 'the pad pressed no key').toBe(before);
    });
  }

  test('a starved page (×6) reads every press once: the wheel opens and closes each time', async ({page, request}) => {
    const {hands, problems} = await pageWithPad(page, 'playstation');
    await bootFixture(page, request, 'aerial-mappers', {landing: 'board'});
    await settle(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', {rate: 6});
    try {
      for (let round = 1; round <= 3; round++) {
        await hands.tap('Comma');
        await expect(page.locator('.con-quick'), `round ${round}: one press opened it`).toBeVisible();
        await settle(page);
        await expect(page.locator('.con-quick'), `round ${round}: and no second press closed it`).toBeVisible();
        await hands.tap('Escape');
        await expect(page.locator('.con-quick'), `round ${round}: B closed it`).toHaveCount(0);
        await settle(page);
      }
    } finally {
      await cdp.send('Emulation.setCPUThrottlingRate', {rate: 1});
    }
    expect(problems, 'every press was read through by the page').toEqual([]);
  });
});
