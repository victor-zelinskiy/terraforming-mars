import {test, expect, Page} from './consoleTest';
import {bootFixtureSeats, press, pressUntil, settle} from './consoleStart';
import {readSettled} from './settledRead';
import {auditLayout} from './layoutAudit';
import {focusParliamentZone, openParliament, PARLIAMENT_PRESETS} from './parliamentDrive';

/*
 * A BILL'S RIBBON SHOWS EVERY DELEGATE WHOLE — on every frame (the census of 2026-12-08: on the Deck «×1» of a
 * five-seat table lost its whole height to the ribbon, 32 screens; two figures of a bill's six stood under it unseen).
 *
 * The ribbon's box is the rail's — it never grows by what stands in it — so a piece that does not fit is a piece the
 * player does not see: a delegate that is on the bill and not on the screen, an owner whose count is gone. The table
 * `parliament-ribbon-crowd` holds the three forms a ribbon takes, each at its ceiling:
 *   · V1 — twelve FIGURES (the dozen that still draws as figures);
 *   · V2 — six OWNERS' COUNTS (every seat and the neutrals — theirs in two digits);
 *   · V3 — seven figures (a seventh opens the second row).
 * …and in the vote mode the bill under the cursor draws the hollow PLACE of the next delegate — the thirteenth piece
 * of V1, the seventh of V2.
 *
 * The law, measured at rest on the three frames: every piece of every ribbon stands INSIDE the ribbon's content box,
 * in at most two rows, and a figure keeps a height it is read at — eighteen logical pixels on the overview (the
 * figure's own floor), fifteen in the two rarest crowds of the vote mode (a dozen figures and the place; six counts
 * and the place).
 */
type Piece = {kind: 'figure' | 'count' | 'place', text: string, out: number, figure: number, row: number};
type Ribbon = {instance: string, selected: boolean, box: string, pieces: Array<Piece>};
type RibbonRead = {scale: number, ribbons: Array<Ribbon>};

/** Every ribbon of the table at rest: its content box, and each piece's worst overhang past it. */
const readRibbons = (page: Page, what: string): Promise<RibbonRead> => readSettled(page, () => page.evaluate(() => {
  const px = (v: string): number => parseFloat(v) || 0;
  const ribbons = Array.from(document.querySelectorAll<HTMLElement>('.con-parl__slot[data-instance]')).map((slot) => {
    const ribbon = slot.querySelector<HTMLElement>('.con-parl__ribbon');
    const instance = slot.getAttribute('data-instance') ?? '';
    if (ribbon === null) {
      return {instance, selected: false, box: 'no ribbon', pieces: []};
    }
    const r = ribbon.getBoundingClientRect();
    const cs = getComputedStyle(ribbon);
    const box = {left: r.left + px(cs.paddingLeft), right: r.right - px(cs.paddingRight), top: r.top + px(cs.paddingTop), bottom: r.bottom - px(cs.paddingBottom)};
    const pieces = Array.from(ribbon.children).map((child) => {
      const c = child.getBoundingClientRect();
      const figure = child.querySelector('.player-delegate')?.getBoundingClientRect().height ?? 0;
      const out = Math.max(box.left - c.left, c.right - box.right, box.top - c.top, c.bottom - box.bottom, 0);
      const kind = child.hasAttribute('data-parl-vote-place') ? 'place' : child.classList.contains('con-parl__vote-stack') ? 'count' : 'figure';
      return {kind, text: (child.textContent ?? '').trim(), out: Math.round(out * 10) / 10, figure: Math.round(figure * 10) / 10, row: Math.round(c.top + c.height / 2)};
    });
    return {instance, selected: ribbon.hasAttribute('data-parl-vote-ribbon'), box: `${Math.round(box.right - box.left)}×${Math.round(box.bottom - box.top)}`, pieces};
  });
  return {scale: parseFloat(getComputedStyle(document.documentElement).fontSize) / 20, ribbons};
}) as Promise<RibbonRead>, {message: what});

const shapeOf = (ribbon: Ribbon): string => (['figure', 'count', 'place'] as const).map((kind) => ribbon.pieces.filter((p) => p.kind === kind).length).join('+');
const said = (ribbon: Ribbon): string =>
  `${ribbon.instance} (content ${ribbon.box}): ${ribbon.pieces.map((p) => `${p.kind}${p.text === '' ? '' : ` «${p.text}»`} out ${p.out} fig ${p.figure}`).join(' · ')}`;

/** The law of one ribbon: whole pieces, two rows at most, figures no lower than `floor` logical pixels. */
function expectWhole(ribbon: Ribbon, scale: number, floor: number, label: string): void {
  expect(ribbon.pieces.filter((p) => p.out > 0.5).map((p) => `${p.kind}${p.text === '' ? '' : ` «${p.text}»`} −${p.out}px`),
    `${label}: every piece stands inside its ribbon — ${said(ribbon)}`).toEqual([]);
  expect(new Set(ribbon.pieces.map((p) => p.row)).size, `${label}: the pieces stand in at most two rows — ${said(ribbon)}`).toBeLessThanOrEqual(2);
  expect(ribbon.pieces.filter((p) => p.kind !== 'place' && p.figure < floor * scale - 0.5).map((p) => `${p.kind} ${p.figure}px`),
    `${label}: a figure is no lower than ${floor} logical px (×${scale}) — ${said(ribbon)}`).toEqual([]);
}

for (const preset of PARLIAMENT_PRESETS) {
  test.describe(`parliament · a bill's ribbon shows every delegate whole (${preset.id})`, () => {
    test.use({viewport: preset.viewport});

    test('twelve figures, six owners\' counts and seven figures stand whole on the overview — and with the place of the next delegate in the vote mode', async ({page, request}) => {
      test.setTimeout(240_000);
      await bootFixtureSeats(page, request, 'parliament-ribbon-crowd', {query: preset.query, landing: 'board'});
      await openParliament(page);
      await settle(page, {timeoutMs: 20_000});

      // ── THE OVERVIEW: the three forms at their ceilings ──
      const overview = await readRibbons(page, `${preset.id}: the ribbons of the overview`);
      expect(overview.ribbons.map(shapeOf).sort(), `${preset.id}: the table is the one the ribbon is asked on (figures+counts+place per bill) — ${overview.ribbons.map(said).join(' ‖ ')}`)
        .toEqual(['0+6+0', '12+0+0', '7+0+0']);
      const counts = overview.ribbons.find((ribbon) => shapeOf(ribbon) === '0+6+0');
      expect(counts?.pieces.filter((p) => /^×\d\d$/.test(p.text)).length ?? 0, `${preset.id}: one owner's count is in two digits — ${counts === undefined ? '' : said(counts)}`).toBeGreaterThan(0);
      for (const ribbon of overview.ribbons) {
        expectWhole(ribbon, overview.scale, 18, `${preset.id} · overview`);
      }
      // …and the audit of the whole screen names no cut word of a ribbon (the class the census filed).
      const audit = await auditLayout(page, `${preset.id}: the Parliament's overview of the crowded ribbons`);
      expect(audit.findings.filter((f) => f.sig.includes('con-parl__vote-stack')).map((f) => `${f.cls} · ${f.detail}`),
        `${preset.id}: the layout audit names no count of a ribbon`).toEqual([]);

      // ── THE VOTE MODE: the bill under the cursor adds the hollow place of the next delegate ──
      await focusParliamentZone(page, 'voting');
      expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-parl__vote.con-parl__vote--up').count() > 0, {tries: 4, settleMs: 1200}), `${preset.id}: the vote mode opens`).toBe(true);
      await settle(page, {timeoutMs: 15_000});
      // The cursor to the first bill (a wall there is no error), then across the three.
      await press(page, 'ArrowLeft', 400);
      await press(page, 'ArrowLeft', 400);
      const withPlace: Array<string> = [];
      for (let step = 0; step < 3; step++) {
        const read = await readRibbons(page, `${preset.id}: the ribbons of the vote mode, bill ${step + 1}`);
        const selected = read.ribbons.find((ribbon) => ribbon.selected);
        expect(selected, `${preset.id}: a bill is under the cursor at step ${step + 1}`).toBeDefined();
        if (selected === undefined) {
          break;
        }
        withPlace.push(shapeOf(selected));
        for (const ribbon of read.ribbons) {
          expectWhole(ribbon, read.scale, ribbon.selected ? 15 : 18, `${preset.id} · vote mode, the cursor on ${selected.instance}`);
        }
        if (step < 2) {
          const from = selected.instance;
          expect(await pressUntil(page, 'ArrowRight', async () => await page.locator(`.con-parl__slot[data-instance="${from}"] .con-parl__ribbon[data-parl-vote-ribbon]`).count() === 0,
            {tries: 3, settleMs: 600}), `${preset.id}: the cursor leaves ${from} for the next bill`).toBe(true);
        }
      }
      expect(withPlace.slice().sort(), `${preset.id}: each bill drew the place of the next delegate under the cursor (figures+counts+place)`)
        .toEqual(['0+6+1', '12+0+1', '7+0+1']);
    });
  });
}
