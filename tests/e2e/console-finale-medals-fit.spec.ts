import {test, expect} from './consoleTest';
import {fixtureTable, journeyToEndgame} from './consoleEndgameHarness';
import {auditLayout} from './layoutAudit';
import {readSettled} from './settledRead';

/**
 * «ИТОГИ ПАРТИИ» ON A NARROW SEAT — EVERY CATEGORY'S MEDALLION STANDS ON ITS SEAT (#378).
 *
 * Five seats on a 1280 frame are about 228 px wide; two rows of medallions at the regular size held four of the
 * seven categories, and «Города», «Карты», «Штрафы» stood under the row's edge (`text/cut/b.con-eg__medal-val`, the
 * finale's re-read on 1280×720, 2026-12-09) — a category whose light reached that seat ignited out of sight. The
 * medallions measure their box and take the compact size where the seven do not stand in two rows.
 *
 * The law, at rest on the results (X): every medallion of every seat inside its medallions' box; the audit names
 * nothing of a medallion. The 720 frame and the Deck's 800 — five seats.
 */
const FRAMES = [
  {id: 'hd-720', viewport: {width: 1280, height: 720}},
  {id: 'deck-800', viewport: {width: 1280, height: 800}},
] as const;

for (const frame of FRAMES) {
  test.describe(`console finale · the medallions on a narrow seat · ${frame.id}`, () => {
    test.use({viewport: frame.viewport, deviceScaleFactor: 1});

    test('five seats: every category\'s medallion stands on its seat, the audit silent', async ({page, request}) => {
      test.setTimeout(600_000);
      const ids = await fixtureTable(request, 'finale-rich-5p');
      await journeyToEndgame(page, request, ids);
      await page.keyboard.press('KeyX');
      await expect(page.locator('.con-endgame'), 'the finale stands').toHaveCount(1, {timeout: 60_000});
      await expect(page.locator('.con-eg__medal--on'), 'every medallion ignited').toHaveCount(5 * 7, {timeout: 60_000});
      const seats = await readSettled(page, () => page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('[data-eg-row]')).map((row) => {
        const box = row.querySelector<HTMLElement>('.con-eg__medals');
        const b = box?.getBoundingClientRect();
        const medals = Array.from(row.querySelectorAll<HTMLElement>('[data-eg-medal]'));
        const outside = b === undefined ? medals.map((m) => m.getAttribute('data-eg-medal') ?? '') : medals.filter((m) => {
          const r = m.getBoundingClientRect();
          return r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1;
        }).map((m) => m.getAttribute('data-eg-medal') ?? '');
        return {seat: row.getAttribute('data-eg-row') ?? '', medals: medals.length, outside, compact: box?.hasAttribute('data-eg-medals-compact') ?? false,
          width: b === undefined ? 0 : Math.round(b.width)};
      })), {message: 'the seats\' medallions at rest'});
      const said = JSON.stringify(seats);
      test.info().annotations.push({type: 'medals', description: `${frame.id}: ${said}`});
      expect(seats.length, `five seats · ${said}`).toBe(5);
      expect(seats.flatMap((s) => s.outside.map((m) => `${s.seat}:${m}`)), `every medallion inside its seat's box · ${said}`).toEqual([]);
      const audit = await auditLayout(page, `the finale on ${frame.id}`);
      expect(audit.findings.filter((f) => f.cls.includes('con-eg__medal')).map((f) => `${f.cls} · ${f.detail.slice(0, 100)}`),
        `the audit names nothing of a medallion · ${said}`).toEqual([]);
    });
  });
}
