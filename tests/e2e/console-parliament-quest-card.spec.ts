import {test, expect} from './consoleTest';
import {bootFixtureSeats, openMandatoryAnnounce, pressUntil, settle} from './consoleStart';
import {auditLayout} from './layoutAudit';
import {readSettled} from './settledRead';

/**
 * «ПРЕДСЕДАТЕЛЬСТВО» — A CAREER STEP THAT GIVES A CARD: THE RECEIVED CARD STANDS WHOLE IN ITS STAGE (#285).
 *
 * The field report (2026-12-05, 1920×1080, Parliament › Chairmanship › Career): «Получена карта» showed the received
 * project card cut by the bottom edge of its stage — its effect box and its victory points ran under the Career band
 * below. The card is the whole subject of that stage; its bottom third was missing.
 *
 * The other passes that reach the Parliament's draw stage («ПРИЁМКА») stand in the HAND's embedded Parliament (a
 * card's walk) or in the sitting's reward layer — rooms of another height. This one stands where the field stood: the
 * Parliament's own workspace, the chairman's quest paid by an Agenda step that draws (the fixture's marker is one step
 * below the track's first CARD reward).
 *
 * What is asked, at rest, with the card ready to take:
 *  · the layout audit names no CUT UNIT and no cut text of a face in the draw stage (the audit's own clip chain — it
 *    knows which ancestor really clips which box);
 *  · nothing that is not the stage's own stands over the face (three points along its foot, where the band stood);
 *  · the face keeps a size a player reads (a card fitted to nothing is no card either).
 */
const PRESETS = [
  {id: 'couch-1080', viewport: {width: 1920, height: 1080}, query: '&consoleProfile=tv'},
  {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'},
  {id: 'deck', viewport: {width: 1280, height: 800}, query: '&consoleProfile=handheld'},
];

type Laid = {
  /** The face was found and has a box. */
  found: boolean,
  /** The face's own box (CSS px). */
  face: {w: number, h: number},
  /** What stands over the face's foot that is not the draw stage's own (class names; empty = nothing). */
  over: Array<string>,
};

for (const preset of PRESETS) {
  test.describe(`«ПРЕДСЕДАТЕЛЬСТВО» — a Career step that gives a card · ${preset.id}`, () => {
    test.use({viewport: preset.viewport, screen: preset.viewport});

    test('the received card stands WHOLE in the draw stage of the Parliament — the audit names no cut of it, nothing stands over its foot', async ({page, request}) => {
      test.setTimeout(300_000);
      await bootFixtureSeats(page, request, 'parliament-chairman-quest-card', {landing: 'prompt', query: preset.query});
      await expect(page.locator('.con-mandatory'), 'the gate is announced').toHaveCount(1, {timeout: 25_000});
      expect(await openMandatoryAnnounce(page), 'A on the plate opens the Parliament').toBeTruthy();

      // THE DRAW STAGE: the Career's step is a card — dealt off the deck into the Parliament's own stage, ready to take.
      const stage = page.locator('.con-parl [data-parl-draw]');
      const reveal = stage.locator('.con-reveal--embedded');
      await expect.poll(async () => await reveal.getAttribute('data-take').catch(() => null), {timeout: 90_000, message: 'the card of the Career step stands in the draw stage, ready to take'})
        .toBe('ready');
      await expect(page.locator('.con-deckdraw'), 'the deal has handed the card over').toHaveCount(0, {timeout: 30_000});
      await expect.poll(() => page.locator('.con-cmdbar').innerText(), {timeout: 15_000, message: 'the bar offers the take'}).toMatch(/взять/i);

      // THE AUDIT's WORD on the screen at rest: no unit cut, no text of a face cut, by the draw stage or anything in it.
      const audit = await auditLayout(page, 'the draw stage of the Parliament');
      const cuts = audit.findings
        .filter((f) => (f.kind === 'unit-cut' || f.kind === 'cut') && /con-parl__stage--draw|con-pdraw|con-reveal/.test(f.detail))
        .map((f) => `${f.cls} · ${f.px} px · ${f.detail.slice(0, 120)}`);
      expect(cuts, 'the draw stage cuts nothing of the received card').toEqual([]);

      const laid = await readSettled<Laid>(page, () => page.evaluate(() => {
        const stageEl = document.querySelector<HTMLElement>('.con-parl [data-parl-draw]');
        const face = stageEl?.querySelector<HTMLElement>('.con-reveal--embedded .pcard') ?? null;
        if (stageEl === null || face === null) {
          return {found: false, face: {w: 0, h: 0}, over: []};
        }
        const box = face.getBoundingClientRect();
        // WHAT STANDS OVER ITS FOOT: three points just inside the face's bottom edge — each must answer the stage's own.
        const over: Array<string> = [];
        for (const share of [0.15, 0.5, 0.85]) {
          const x = box.left + box.width * share;
          const y = box.bottom - Math.max(3, box.height * 0.02);
          if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) {
            over.push('(off the screen)');
            continue;
          }
          const hit = document.elementFromPoint(x, y);
          if (hit !== null && !stageEl.contains(hit)) {
            over.push((hit.className.toString().split(' ')[0] || hit.tagName.toLowerCase()));
          }
        }
        return {found: box.width > 0 && box.height > 0, face: {w: Math.round(box.width), h: Math.round(box.height)}, over};
      }), {message: 'the received card at rest in its stage'});

      const said = JSON.stringify(laid);
      expect(laid.found, `the received card's face stands in the draw stage · ${said}`).toBe(true);
      expect(laid.over, `nothing but the stage's own stands over the card's foot · ${said}`).toEqual([]);
      // (A card fitted to nothing is no card either: the face keeps a size a player reads.)
      expect(laid.face.h, `the face is fitted, not collapsed · ${said}`).toBeGreaterThan(preset.viewport.height * 0.2);

      // A — «Взять»: the card leaves the stage, and the flow goes on to its end.
      expect(await pressUntil(page, 'Enter', async () => await stage.count() === 0, {settleMs: 1500}), 'the take ends the draw stage').toBe(true);
      await settle(page, {timeoutMs: 25_000});
      expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-parl').count() === 0, {tries: 6, settleMs: 1200}),
        'the finished flow leaves').toBe(true);
    });
  });
}
