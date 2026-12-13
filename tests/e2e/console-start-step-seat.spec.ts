import {test, expect} from './consoleTest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {createGameWithCards, fetchPlayerModel, openConsole, pickCards, playQueueCard, queueCards, settle, soloGameConfig, submitSummary, waitQueueIdle, walkToSummary} from './consoleStart';
import {readSettled} from './settledRead';

/*
 * A STEP OF THE START STANDS BESIDE ITS SOURCE — a PAYMENT too (Galilean Mining's 5 M€, Helion's heat making it a choice).
 * The card that asks sits in the seat on the left, the shelf «РАЗЫГРАНО» has stepped back, and the WHOLE payment — its head, its
 * lanes, its «Оплачено» line — stands clear of the seat and of the word over it. (Two defects in a row: the payment came up with an
 * empty seat and the shelf over its lanes; seated, the card lay on «ОПЛАЧЕНО» — a check of the lanes alone was green over it.)
 */
const GALILEAN_MINING = 'Galilean Mining';
const OTHER_PRELUDE = 'Allied Bank';
const HELION = 'Helion';
const OUT_DIR = path.resolve('screenshots', 'start-step-seat');

for (const [profile, viewport] of [['tv-4k', {width: 3840, height: 2160}], ['fhd', {width: 1920, height: 1080}]] as const) {
  test.describe(`start — a payment stands beside its source (${profile})`, () => {
    test.use({viewport});

    test('Galilean Mining asks its 5 M€: the card in the seat, the shelf stepped back, the lanes clear of both', async ({page, request}) => {
      test.setTimeout(300_000);
      const playerId = await createGameWithCards(request, [], {config: soloGameConfig({
        expansions: {corpera: true, promo: true, prelude: true},
        customCorporationsList: [HELION], customPreludes: [GALILEAN_MINING, OTHER_PRELUDE], startingPreludes: 2,
      })});
      await openConsole(page, playerId);
      await walkToSummary(page, {
        onStep: async (p, kind) => {
          if (kind === 'corporation') {
            expect(await pickCards(p, [HELION], undefined, {exclusive: true})).toEqual([HELION]);
          } else if (kind === 'prelude') {
            expect(await pickCards(p, [GALILEAN_MINING, OTHER_PRELUDE])).toEqual(expect.arrayContaining([GALILEAN_MINING, OTHER_PRELUDE]));
          }
        },
      });
      await submitSummary(page);
      await page.locator('.con-start--ceremony').waitFor({timeout: 90_000});
      await waitQueueIdle(page);
      if ((await queueCards(page)).includes(HELION)) {
        expect(await playQueueCard(page, HELION), 'the corporation is down').toBe(true);
        await waitQueueIdle(page);
      }
      await settle(page, {timeoutMs: 30_000});
      expect(await playQueueCard(page, GALILEAN_MINING), 'Galilean Mining played from the queue').toBe(true);
      await expect.poll(async () => ((await fetchPlayerModel(request, playerId)).waitingFor as {type?: string} | undefined)?.type,
        {timeout: 30_000, message: 'the server asks the payment'}).toBe('payment');
      await expect(page.locator('[data-pay-unit]').first(), 'the lanes stand').toBeVisible({timeout: 30_000});
      await expect(page.locator(`[data-start-seat-card="${GALILEAN_MINING}"]`), 'the card that asks sits in the seat').toHaveCount(1, {timeout: 20_000});
      await settle(page, {timeoutMs: 30_000});

      const room = await readSettled(page, () => page.evaluate(() => {
        const box = (el: Element | null | undefined) => {
          const r = el?.getBoundingClientRect();
          return r === undefined ? undefined : {left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom)};
        };
        const shelf = document.querySelector('.con-splayed');
        return {
          seat: box(document.querySelector('[data-start-seat-card] .pcard')),
          caption: box(document.querySelector('.con-start__embedsource-cap')),
          lanes: document.querySelectorAll('[data-pay-unit]').length,
          panel: box(document.querySelector('.con-start .con-pay')),
          shelfShown: shelf !== null && getComputedStyle(shelf).visibility !== 'hidden' && Number(getComputedStyle(shelf).opacity) > 0.05,
          view: [window.innerWidth, window.innerHeight],
        };
      }), {message: 'the payment beside its source'});
      fs.mkdirSync(OUT_DIR, {recursive: true});
      await page.screenshot({path: path.join(OUT_DIR, `${profile}-payment.png`)});

      expect(room.lanes, 'heat and M€').toBeGreaterThan(1);
      expect(room.shelfShown, 'the shelf has stepped back').toBe(false);
      const panel = room.panel;
      if (room.seat === undefined || room.caption === undefined || panel === undefined) {
        throw new Error(`the source, its word and the payment are drawn: ${JSON.stringify(room)}`);
      }
      for (const [what, box] of [['the source card', room.seat], ['the word over it', room.caption]] as const) {
        const clear = panel.left >= box.right || panel.right <= box.left || panel.top >= box.bottom || panel.bottom <= box.top;
        expect(clear, `${what} lies on no part of the payment: ${JSON.stringify(room)}`).toBe(true);
      }
      expect(panel.left >= 0 && panel.right <= room.view[0] && panel.bottom <= room.view[1], `the payment is on the screen: ${JSON.stringify(room)}`).toBe(true);
    });
  });
}
