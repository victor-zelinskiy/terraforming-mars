import {test, expect} from './consoleTest';
import {bootFixture, focusCard, press, pressUntil, settle} from './consoleStart';
import {auditLayout} from './layoutAudit';
import {readSettled} from './settledRead';

/**
 * THE VOTE HOSTED BY THE HAND HOLDS ITS READING ON A LOW FRAME (#371).
 *
 * «Карты в руке › Делегаты Юпитера › Голосование»: the block «ДЛЯ ВАС ПРИ ПРИНЯТИИ» is a frame that never grows (the
 * stability law) and clips. On 1280×720, under the reading and its note, the law's standing — «ПОКА ПРИНЯТА» and its
 * row — lost the row to the frame's edge (the screen census: `text/cut/b.con-lawst__num` 14 px; a sliver showed). On
 * the handheld profile the standing's kicker now stands beside its row, one line given back.
 *
 * Asked at the vote, at rest: the block holds its content (nothing under its clipping edge), and the audit names
 * nothing of the standing or the block cut.
 */
const CARD = 'Jovian Envoys';
const FRAMES = [
  {id: 'hd-720', viewport: {width: 1280, height: 720}, query: ''},
  {id: 'deck-800', viewport: {width: 1280, height: 800}, query: '&consoleProfile=handheld'},
] as const;

for (const frame of FRAMES) {
  test.describe(`console · the vote hosted by the hand · ${frame.id}`, () => {
    test.use({viewport: frame.viewport, deviceScaleFactor: 1, screen: frame.viewport});

    test('the reading «ДЛЯ ВАС ПРИ ПРИНЯТИИ» holds the law\'s standing whole', async ({page, request}) => {
      test.setTimeout(240_000);
      const posts: Array<string> = [];
      page.on('request', (r) => {
        if (r.method() === 'POST' && /\/player\/input/.test(r.url())) {
          posts.push(r.postData() ?? '');
        }
      });
      await bootFixture(page, request, 'jovian-envoys-overtake', {query: frame.query});
      await settle(page);
      for (let i = 0; i < 4 && await page.locator(`.con-hand [data-zoom-slot="${CARD}"]`).count() === 0; i++) {
        await press(page, 'Period', 600);
        await press(page, 'Enter', 1600);
      }
      await page.locator('.con-hand:not(.con-hand--transit)').waitFor({state: 'visible', timeout: 15_000});
      await settle(page);
      expect(await focusCard(page, CARD, 20), `${CARD} is focused`).toBe(true);
      await press(page, 'Enter', 1200);
      await page.locator('.con-composer--play').waitFor({timeout: 15_000});
      expect(await pressUntil(page, 'Enter', async () => posts.length > 0, {tries: 3, settleMs: 3_000}), 'A plays the card').toBe(true);
      await page.locator('.con-hand .con-parl--embedded [data-parl-vote-door="card"]').waitFor({timeout: 60_000});
      await expect(page.locator('.con-hand .con-parl--embedded [data-parl-vote-standing]'), 'the law\'s standing is read').toHaveCount(1, {timeout: 30_000});
      await settle(page, {timeoutMs: 30_000});

      const read = await readSettled(page, () => page.evaluate(() => {
        const own = document.querySelector<HTMLElement>('.con-hand .con-parl--embedded .con-parl__info-own');
        const st = document.querySelector('.con-hand .con-parl--embedded [data-parl-vote-standing]');
        const r = (el: Element | null) => (el === null ? null : (({top, bottom}) => [Math.round(top), Math.round(bottom)])(el.getBoundingClientRect()));
        // (The vote panel's law (г): the seats are TABS on a row of their own — never on the kicker's line.)
        const kicker = own?.querySelector('[data-parl-kicker="reading"]')?.getBoundingClientRect();
        const seats = own?.querySelector('[data-parl-vote-ledger-row]')?.getBoundingClientRect();
        const onKickerLine = kicker !== undefined && seats !== undefined && seats.top < kicker.bottom - 1 && seats.bottom > kicker.top + 1;
        return own === null ? null : {fit: own.getAttribute('data-own-fit') ?? '', client: own.clientHeight, scroll: own.scrollHeight, box: r(own), standing: r(st), onKickerLine};
      }), {message: 'the hosted vote\'s reading at rest'});
      const said = JSON.stringify(read);
      test.info().annotations.push({type: 'hosted-reading', description: `${frame.id}: ${said}`});
      expect(read, 'the reading block stands').not.toBeNull();
      // 1 · THE BLOCK HOLDS ITS CONTENT — nothing under its clipping edge.
      expect(read!.scroll, `the reading block holds its content · ${said}`).toBeLessThanOrEqual(read!.client + 1);
      expect(read!.onKickerLine, `the seats stand on a row of their own, never on the kicker's line · ${said}`).toBe(false);
      // 2 · THE AUDIT'S WORD.
      const audit = await auditLayout(page, `the hosted vote on ${frame.id}`);
      const own = audit.findings.filter((f) => /con-lawst|con-parl__info-own/.test(`${f.cls} ${f.detail}`) && f.kind !== 'warning-sign')
        .map((f) => `${f.cls} · ${f.detail.slice(0, 110)}`);
      expect(own, `the audit finds the standing whole · ${said}`).toEqual([]);
    });
  });
}
