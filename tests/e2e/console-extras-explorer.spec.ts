import {test, expect, Page} from './consoleTest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {bootFixture, bootIntoGame, closeZoomViewer, openZoomViewer, playCardFromHand, press, pressUntil, settle, soloGameConfig, waitForTurn} from './consoleStart';
import {readSettled} from './settledRead';
import {armWitness, Witness} from './witness';

/**
 * THE EXTRAS EXPLORER — the «Доп. ресурсы» rework probe.
 *
 * The contract under test (the extras rework):
 *  1. THE PIXEL CONTRACT — the rail satellite (`.con-res-aux`) is the ONE
 *     physical body of the extras zone: through the whole flow «board →
 *     Y summary → extras screen → B → Y close» every cell's icon and value
 *     keep their exact coordinates and their exact text — sampled EVERY
 *     ~40 ms, intermediate transition frames included. A one-frame jump,
 *     blink or intermediate zero is a failure, not a tolerance.
 *  2. THE SCREEN — the satellite is the type navigation (cursor / selected
 *     are distinct states painted on the cells), the gallery shows EVERY
 *     holder (zeros included), the fact strip speaks the server's own VP
 *     rows (per-card flooring: Pets at 1 animal under «2 → 1 VP» reads 0),
 *     a no-VP holder is named honestly, X inspects through the one zoom
 *     viewer and B lands back on the same card.
 *  3. THE RING — blocks open through focus + A only (no per-block button
 *     badges anywhere), B returns to the summary with the ring on the
 *     extras group.
 *
 * Cards: Pets (1 animal on play, 1 VP per 2), Tardigrades (0 microbes — the
 * mandatory zero holder), Nitrite Reducing Bacteria (3 microbes, NO VP) and
 * Search For Life (0 science, a special clause). All base/corpEra, no
 * requirements a fresh board fails.
 */

const OUT_ROOT = path.resolve('screenshots', 'extras-explorer');

type Preset = {
  id: string;
  viewport: {width: number, height: number};
  profileQuery: string;
};

const PRESETS: ReadonlyArray<Preset> = [
  {id: 'standard-1080', viewport: {width: 1920, height: 1080}, profileQuery: '&consoleProfile=auto'},
  {id: 'tv-4k', viewport: {width: 3840, height: 2160}, profileQuery: '&consoleProfile=tv'},
  {id: 'deck-handheld', viewport: {width: 1280, height: 800}, profileQuery: '&consoleProfile=handheld'},
];

const HOLDERS = ['Pets', 'Tardigrades', 'Nitrite Reducing Bacteria', 'Search For Life'] as const;

const GAME_CONFIG = soloGameConfig({
  players: [{name: 'ExtrasTester', color: 'red', beginner: false, handicap: 0, first: true}],
  automa: {difficulty: 'normal'},
  // The dev seam: the four holders ride the TOP of the deck, so the first
  // deal offers them (four specific cards never meet in a random deal).
  customProjectCards: [...HOLDERS],
});

/** Every press is echoed + paced through the shared driver primitive —
 *  never a bare keyboard.press + a duration guess. */
async function key(page: Page, code: string, settleMs = 420): Promise<void> {
  await press(page, code, settleMs);
}

async function shoot(page: Page, preset: Preset, name: string): Promise<void> {
  const dir = path.join(OUT_ROOT, preset.id);
  fs.mkdirSync(dir, {recursive: true});
  await page.screenshot({path: path.join(dir, `${name}.png`)});
}

/** Open the Information workspace through whatever cinematic still stands
 *  (the bot's own beats can own the pad — acknowledge and retry). */
async function openInfo(page: Page): Promise<void> {
  const workspace = page.locator('.con-info');
  for (let i = 0; i < 10 && await workspace.count() === 0; i++) {
    if (i > 0) {
      await key(page, 'Enter', 600);
      await key(page, 'Escape', 450);
    }
    await key(page, 'KeyY', 1000);
  }
  await expect(workspace).toHaveCount(1);
}

type AuxSample = {
  t: number;
  cells: Array<{key: string, x: number, y: number, w: number, h: number, text: string, opacity: string, visibility: string}>;
};

/**
 * Arm the satellite's RECORD (FLAKE ZERO — `armWitness`): every state of the cells the product writes, recorded in the
 * task that writes it (a CSS-only motion through the frame tick) — a 40 ms sampler could sleep through a one-frame
 * blink, the record cannot. `settled`: «never vanishes for a single frame» is a claim about PAINTED states — the state
 * a task LEAVES is what a frame can paint.
 */
async function armAuxRecord(page: Page, key: string): Promise<Witness<Omit<AuxSample, 't'>>> {
  return armWitness<Omit<AuxSample, 't'>>(page, `extras-aux-${key}`, () => ({
    cells: Array.from(document.querySelectorAll<HTMLElement>('.con-res-aux__cell')).map((cell) => {
      const r = cell.getBoundingClientRect();
      const value = cell.querySelector<HTMLElement>('.con-res-aux__value');
      const cs = value !== null ? getComputedStyle(value) : undefined;
      return {
        key: cell.getAttribute('data-exr-type') ?? '',
        x: r.left, y: r.top, w: r.width, h: r.height,
        text: (value?.textContent ?? '').trim(),
        opacity: cs?.opacity ?? '',
        visibility: cs?.visibility ?? '',
      };
    }),
  }), {settled: true, max: 20_000});
}

/** Stop the record and hand back every recorded state (the page's clock). */
async function takeAuxRecord(record: Witness<Omit<AuxSample, 't'>>): Promise<Array<AuxSample>> {
  return (await record.stop()).map((x) => ({t: x.t, cells: x.v.cells}));
}

// The flow video — continuity evidence for the transition review. Kept at
// retain-on-failure for the suite's ordinary life; a local evidence run can
// flip it to 'on' (top-level by Playwright's rule — a describe-level video
// forces a new worker and is refused outright).
test.use({video: {mode: 'retain-on-failure', size: {width: 1280, height: 720}}});

for (const preset of PRESETS) {
  test.describe(`extras explorer · ${preset.id}`, () => {
    test.use({
      viewport: preset.viewport,
      deviceScaleFactor: 1,
      screen: preset.viewport,
    });

    test('satellite pixel contract + the extras screen journey', async ({page, request}) => {
      test.setTimeout(480_000);

      await bootIntoGame(page, request, {
        config: GAME_CONFIG,
        query: preset.profileQuery,
        cards: [...HOLDERS],
        buy: 4,
      });

      // ── ARRANGE: put four holders on the table (testMode money). ──────
      for (const card of HOLDERS) {
        await waitForTurn(page);
        expect(await playCardFromHand(page, card), `${card} must reach the tableau`).toBeTruthy();
        await settle(page, {timeoutMs: 30_000});
      }

      // The board satellite: the lanes in PLAY order — animal (Pets) → microbe (Tardigrades' store) → the ACTION lane
      // of NRB's microbes (PL-135: a holder whose resource BUYS its action's good is its own lane, «[microbe] 3 · [TR]»,
      // never merged into the plain store) → science (SFL); totals live (Pets 1 · Tardigrades 0 · NRB 3 · SFL 0).
      const satellite = page.locator('.con-res-aux');
      await expect(satellite).toBeVisible();
      const cellKeys = () => page.$$eval('.con-res-aux__cell',
        (els) => els.map((e) => e.getAttribute('data-exr-type')));
      const LANES = ['animal', 'microbe', 'microbe:action', 'science'];
      expect(await cellKeys()).toEqual(LANES);
      await shoot(page, preset, '01-board-satellite');

      // ── THE PIXEL PROBE: record the cells through the WHOLE flow. ─────
      const flowRecord = await armAuxRecord(page, 'flow');

      await openInfo(page);
      await settle(page, {timeoutMs: 20_000});
      // The ring starts on the score zone (the historical anchor) — the
      // satellite is one step LEFT; the CHIPS are individual ring stops
      // (stable-chassis iteration): the cursor ring stands on the first
      // chip and the bottom bar's A hint names ITS resource type.
      await key(page, 'ArrowLeft', 450);
      await expect(satellite).toHaveClass(/con-res-aux--focused/);
      await expect(satellite.locator('.con-res-aux__cell--cursor')).toHaveCount(1);
      await expect(page.locator('.con-cmdbar')).toContainText(/Открыть: Животное/i);
      // Down walks the column chip by chip — the hint follows the cursor.
      await key(page, 'ArrowDown', 450);
      await expect(page.locator('.con-cmdbar')).toContainText(/Открыть: (Бактерия|Микроб)/i);
      await key(page, 'ArrowUp', 450);
      await expect(page.locator('.con-cmdbar')).toContainText(/Открыть: Животное/i);
      // No caption over the column — the chips are the label.
      await expect(satellite.filter({hasText: /Доп\. ресурсы/i})).toHaveCount(0);
      await shoot(page, preset, '02-summary-extras-focused');

      await key(page, 'Enter', 900); // A → the extras screen
      const explorer = page.locator('.con-exr');
      await expect(explorer).toHaveCount(1);
      await expect(page.locator('.con-info .con-wshead__step')).toHaveText(/Доп\. ресурсы/i);
      await settle(page, {timeoutMs: 20_000});
      await shoot(page, preset, '03-extras-animal');

      // ── The selected type (first = animal): hero + gallery + strip. ───
      await expect(explorer.locator('.con-exr__hero-total')).toHaveText('1');
      await expect(explorer.locator('.con-exr__slot')).toHaveCount(1);
      const petsSlot = explorer.locator('[data-exr-card="Pets"]');
      await expect(petsSlot.locator('.con-exr__slot-count')).toHaveText(/×1/);
      // Per-card flooring: 1 animal under «2 → 1 VP» is honestly 0.
      await expect(petsSlot.locator('.con-exr__slot-vp')).toHaveText(/0 ПО/);
      // A WORD IS SCALED ONCE — the plate under a card rides the card's scale, on every frame (the couch's 4K, read
      // against this very screen at 1080: the count's pill stood at twice its size beside the card — the slot's zoom
      // and the rem both carried the UI scale). One proportion on the three frames: the pill is a fourteenth of its
      // card's height, give or take a ladder's own type step (measured: 0.069 at 1080, 0.079 on the couch); scaled
      // twice it was a sixth (0.158).
      const plate = await readSettled(page, () => page.evaluate(() => {
        const slot = document.querySelector('.con-exr [data-exr-card="Pets"]');
        const face = slot?.querySelector('.pcard, .card-container')?.getBoundingClientRect();
        const pill = slot?.querySelector('.con-exr__slot-count')?.getBoundingClientRect();
        return face === undefined || pill === undefined || face.height === 0 ? {ratio: 0, face: 0, pill: 0} :
          {ratio: pill.height / face.height, face: Math.round(face.height), pill: Math.round(pill.height)};
      }), {message: 'the plate under the card'});
      expect(plate.ratio, `${preset.id}: the count's pill (${plate.pill}px) beside its card (${plate.face}px)`).toBeGreaterThan(0.035);
      expect(plate.ratio, `${preset.id}: the count's pill (${plate.pill}px) is scaled once with its card (${plate.face}px)`).toBeLessThan(0.1);
      await expect(explorer.locator('.con-exr__detail-count')).toHaveText(/×1/);
      await expect(explorer.locator('.con-exr__detail-now')).toHaveText(/Сейчас: 0 ПО/);
      await expect(explorer.locator('.con-exr__detail-next')).toHaveText(/1 до следующего ПО/);
      // The satellite cell wears the SELECTION accent (cursor = selected here).
      await expect(page.locator('[data-exr-type="animal"]')).toHaveClass(/con-res-aux__cell--active/);

      // ── Category change: down the column + A (cursor ≠ selection). ────
      await key(page, 'ArrowDown', 450);
      await expect(page.locator('[data-exr-type="microbe"]')).toHaveClass(/con-res-aux__cell--cursor/);
      await expect(page.locator('[data-exr-type="animal"]'), 'the selection stands until A').toHaveClass(/con-res-aux__cell--active/);
      await key(page, 'Enter', 800);
      await expect(page.locator('[data-exr-type="microbe"]')).toHaveClass(/con-res-aux__cell--active/);
      await settle(page, {timeoutMs: 20_000});
      await shoot(page, preset, '04-extras-microbe');

      // The ZERO holder a first-class citizen: the plain microbe lane is Tardigrades alone (NRB's microbes are the
      // ACTION lane below — PL-135).
      await expect(explorer.locator('.con-exr__hero-total')).toHaveText('0');
      await expect(explorer.locator('.con-exr__slot')).toHaveCount(1);
      const tardigrades = explorer.locator('[data-exr-card="Tardigrades"]');
      await expect(tardigrades.locator('.con-exr__slot-count')).toHaveText(/×0/);
      await expect(tardigrades.locator('.con-exr__slot-vp')).toHaveText(/0 ПО/);

      // THE GALLERY FITS ITS PAGE — the profile scale ladder is PROBED,
      // never eyeballed: every slot (face + meta plate) sits fully inside
      // the page box (CSS `zoom` under-reports height to flex, which is
      // exactly how two profiles shipped clipped meta plates once).
      // Both sides read AT REST (a comparison is as settled as its least settled side).
      const gallery = await readSettled(page, async () => ({
        page: await explorer.locator('.con-exr__page').boundingBox(),
        slots: await Promise.all((await explorer.locator('.con-exr__slot').all()).map((slot) => slot.boundingBox())),
      }), {message: 'the gallery page and its slots'});
      const pageBox = gallery.page;
      expect(pageBox, 'the gallery page is measurable').toBeTruthy();
      for (const b of gallery.slots) {
        expect(b, 'a slot is measurable').toBeTruthy();
        if (pageBox && b) {
          expect(b.y, `slot top inside the page (Δ=${(pageBox.y - b.y).toFixed(1)}px)`).toBeGreaterThanOrEqual(pageBox.y - 1);
          expect(b.y + b.height, `slot bottom inside the page (Δ=${(b.y + b.height - pageBox.y - pageBox.height).toFixed(1)}px over)`)
            .toBeLessThanOrEqual(pageBox.y + pageBox.height + 1);
        }
      }

      // ── The gallery zone + the one zoom inspector round trip. ─────────
      await key(page, 'ArrowRight', 450); // cross into the gallery
      await expect(explorer.locator('.con-exr__slot--focused')).toHaveCount(1);
      // The focused (first) card is the ZERO holder — inspection is not
      // gated on the count.
      await expect(explorer.locator('.con-exr__slot--focused')).toHaveAttribute('data-exr-card', 'Tardigrades');

      await openZoomViewer(page, 'KeyX'); // the one console zoom viewer
      await shoot(page, preset, '05-zoom-inspect');
      await closeZoomViewer(page); // B lands the card back in ITS slot
      await expect(explorer, 'the extras screen survived the inspection').toHaveCount(1);
      await expect(explorer.locator('.con-exr__slot--focused')).toHaveAttribute('data-exr-card', 'Tardigrades');
      await expect(page.locator('[data-exr-type="microbe"]'), 'category survived too').toHaveClass(/con-res-aux__cell--active/);

      // ── The ACTION lane (PL-135): NRB's three microbes buy its TR — their own lane, their own reading. ──
      // act → verify → retry (tests.md): the card is still flying back from the viewer when the first arrow is pressed,
      // and that press can be the one the return swallows (CI run 40255070349: the cursor stayed in the gallery).
      expect(await pressUntil(page, 'ArrowLeft', async () => await page.locator('.con-res-aux__cell--cursor').count() > 0,
        {tries: 3, settleMs: 1500}), 'the gallery\'s first slot → back into the type column').toBe(true);
      expect(await pressUntil(page, 'ArrowDown', async () => /con-res-aux__cell--cursor/.test(
        await page.locator('[data-exr-type="microbe:action"]').getAttribute('class') ?? ''), {tries: 3, settleMs: 1500}),
      'the cursor steps down onto the action lane').toBe(true);
      await key(page, 'Enter', 800);
      await expect(page.locator('[data-exr-type="microbe:action"]')).toHaveClass(/con-res-aux__cell--active/);
      await settle(page, {timeoutMs: 20_000});
      await expect(explorer.locator('.con-exr__hero-total')).toHaveText('3');
      await expect(explorer.locator('.con-exr__slot')).toHaveCount(1);
      const nrb = explorer.locator('[data-exr-card="Nitrite Reducing Bacteria"]');
      await expect(nrb.locator('.con-exr__slot-count')).toHaveText(/×3/);
      await expect(nrb.locator('.con-exr__slot-vp'), 'no VP clause — no VP chip').toHaveCount(0);
      // The no-VP holder's own strip line: honest about its resources' role.
      await key(page, 'ArrowRight', 450);
      await expect(explorer.locator('.con-exr__slot--focused')).toHaveAttribute('data-exr-card', 'Nitrite Reducing Bacteria');
      await expect(explorer.locator('.con-exr__detail-none')).toHaveText(/не дают ПО/i);
      await expect(explorer.locator('.con-exr__detail-chips')).toContainText(/Действие/);
      await shoot(page, preset, '04b-extras-microbe-action');

      // ── B: back to the summary with the ring ON the very chip whose
      // type the player was reading (the carried object survives B). ────
      await key(page, 'Escape', 900);
      await expect(page.locator('.con-info__layout')).toHaveCount(1);
      await expect(satellite).toHaveClass(/con-res-aux--focused/);
      await expect(page.locator('[data-exr-type="microbe:action"]')).toHaveClass(/con-res-aux__cell--cursor/);
      await expect(page.locator('.con-cmdbar')).toContainText(/Открыть: (Бактерия|Микроб)/i);
      await settle(page, {timeoutMs: 20_000});

      // ── Y: close — the board home, the satellite still standing. ──────
      await key(page, 'KeyY', 900);
      await expect(page.locator('.con-info')).toHaveCount(0);
      await expect(satellite).toBeVisible();
      await settle(page, {timeoutMs: 20_000});
      await shoot(page, preset, '06-board-restored');

      // ── THE PIXEL VERDICT over every sampled frame. ───────────────────
      const samples = await takeAuxRecord(flowRecord);
      // (a record keeps distinct states, not ticks — only a recorder that never ran has none)
      expect(samples.length, 'the recorder must have lived through the flow').toBeGreaterThan(0);
      const byKey = new Map<string, Array<{x: number, y: number, w: number, h: number, text: string, opacity: string, visibility: string}>>();
      for (const s of samples) {
        for (const c of s.cells) {
          const list = byKey.get(c.key) ?? [];
          list.push(c);
          byKey.set(c.key, list);
        }
      }
      for (const type of LANES) {
        const list = byKey.get(type) ?? [];
        expect(list.length, `${type}: the cell may not vanish for a single frame ` +
          `(present in ${list.length}/${samples.length} recorded states)`).toBe(samples.length);
        const first = list[0];
        for (const c of list) {
          expect(Math.abs(c.x - first.x), `${type}: x must hold (Δ=${Math.abs(c.x - first.x)}px)`).toBeLessThanOrEqual(1);
          expect(Math.abs(c.y - first.y), `${type}: y must hold`).toBeLessThanOrEqual(1);
          expect(Math.abs(c.w - first.w), `${type}: width must hold`).toBeLessThanOrEqual(1);
          expect(Math.abs(c.h - first.h), `${type}: height must hold`).toBeLessThanOrEqual(1);
          expect(c.text, `${type}: the value may not blink to another number`).toBe(first.text);
          expect(Number(c.opacity), `${type}: no fade may touch the value`).toBeGreaterThan(0.99);
          expect(c.visibility, `${type}: never hidden`).toBe('visible');
        }
      }

      // ── The seat ring: the bot's honest state at the same route. ──────
      await openInfo(page);
      await key(page, 'ArrowLeft', 450);
      await key(page, 'Enter', 900);
      await expect(explorer).toHaveCount(1);
      await key(page, 'KeyE', 1000); // RB → the bot seat, route survives
      // A fresh bot may have no card-type pools yet — the ROUTE presents
      // the full empty room (never a bare frame), while the satellite
      // COLUMN simply does not exist for an empty seat: no ghost plate,
      // no leftover focus contour (the ring skips the zone).
      const emptyOrTypes = await Promise.race([
        explorer.locator('.con-exr__void-title').waitFor({state: 'visible', timeout: 8_000}).then(() => 'void' as const),
        explorer.locator('.con-exr__hero').waitFor({state: 'visible', timeout: 8_000}).then(() => 'types' as const),
      ]).catch(() => 'neither' as const);
      expect(emptyOrTypes, 'the bot seat presents SOMETHING honest at the same depth').not.toBe('neither');
      await expect(page.locator('.con-res-aux:not(:has(.con-res-aux__cell))'), 'the ghost plate is retired').toHaveCount(0);
      if (emptyOrTypes === 'void') {
        await expect(page.locator('.con-res-aux'), 'an empty seat keeps the lane calm — no column at all').toHaveCount(0);
      }
      await shoot(page, preset, '07-bot-extras');

      // ── THE SEAT-SWITCH FRAME CONTRACT: RB again returns to the human —
      // the incoming composition must own its FINAL slots from the first
      // painted frame («mounted below the departing cells, then rose» is
      // the removed defect). Record every state through the whole switch — to
      // its END: the human composition back whole and the screen at rest — and
      // demand every painted cell sits ON the canonical slot grid captured
      // during the earlier flow. ─────────────────────────────────────────
      const switchRecord = await armAuxRecord(page, 'switch');
      await key(page, 'KeyE', 1100); // RB → the ring wraps back to the human
      await expect.poll(async () => (await switchRecord.last())?.cells.map((c) => c.key), {
        timeout: 15_000, message: 'the switch ends on the human composition',
      }).toEqual(LANES);
      await settle(page, {timeoutMs: 20_000});
      const switchSamples = await takeAuxRecord(switchRecord);
      const canonical = LANES
        .map((k) => (byKey.get(k) ?? [])[0])
        .filter((f): f is NonNullable<typeof f> => f !== undefined);
      expect(canonical.length, 'the earlier flow captured the slot grid').toBe(LANES.length);
      // The column's x and the slot band's y range: a shared type may make
      // one small FLIP move WITHIN the column (bot slot → human slot), but
      // nothing may ever paint below the band (the «entered under the
      // departing cells, then rose» phase) or off the column's axis.
      const colX = canonical[0].x;
      const minY = Math.min(...canonical.map((f) => f.y));
      const maxY = Math.max(...canonical.map((f) => f.y));
      let seenCells = 0;
      for (const s of switchSamples) {
        for (const c of s.cells) {
          seenCells++;
          expect(Math.abs(c.x - colX), `«${c.key}» left the column axis at x=${Math.round(c.x)}`).toBeLessThanOrEqual(2);
          expect(c.y, `«${c.key}» painted ABOVE the slot band at y=${Math.round(c.y)}`).toBeGreaterThanOrEqual(minY - 2);
          expect(c.y, `«${c.key}» painted BELOW the slot band at y=${Math.round(c.y)} — ` +
            'a seat switch must own the final layout from its first frame').toBeLessThanOrEqual(maxY + 2);
        }
      }
      expect(seenCells, 'the record saw the human chips arrive').toBeGreaterThan(0);
      expect(await cellKeys(), 'the human composition is back whole').toEqual(LANES);
      await key(page, 'Escape', 800);
      await key(page, 'KeyY', 800);
      await expect(page.locator('.con-info')).toHaveCount(0);
    });
  });
}

/**
 * A LATE TABLE (`info-rich-lists`): more holders of one resource than a page has places, and a bot with a stock of its own — the two faces of
 * this screen no table had ever given it on the couch (2026-12-25).
 */
test.describe('extras explorer · a late table', () => {
  test.use({viewport: {width: 1920, height: 1080}});

  test('seven holders are two pages, turned by the cursor; the bot\'s own stock is one pool', async ({page, request}) => {
    test.setTimeout(240_000);
    await bootFixture(page, request, 'info-rich-lists', {query: '&consoleProfile=tv'});
    await settle(page);
    await openInfo(page);
    await settle(page);
    await pressUntil(page, 'ArrowLeft', async () => await page.locator('.con-res-aux--focused').count() > 0, {tries: 2, settleMs: 1200});
    const onAnimals = page.locator('.con-cmdbar').filter({hasText: /Открыть: Животн/i});
    expect(await pressUntil(page, 'ArrowDown', async () => await onAnimals.count() > 0, {tries: 8, settleMs: 700}), 'the animals\' chip').toBe(true);
    await pressUntil(page, 'Enter', async () => await page.locator('.con-exr').count() > 0, {tries: 2, settleMs: 1500});
    await settle(page);

    const names = () => page.locator('.con-exr__slot').evaluateAll((els) => els.map((el) => el.getAttribute('data-exr-card') ?? ''));
    const first = await names();
    expect(first, 'a page of four').toHaveLength(4);
    // (Four holders at the couch's own size were wider than the stage: the first lost its price, the last its half.)
    const wide = await readSettled(page, async () => ({
      page: await page.locator('.con-exr__page').boundingBox(),
      slots: await Promise.all((await page.locator('.con-exr__slot').all()).map((slot) => slot.boundingBox())),
    }), {message: 'the full page and its slots'});
    for (const slot of wide.slots) {
      expect(slot!.x, 'no slot stands past the left edge').toBeGreaterThanOrEqual(wide.page!.x - 1);
      expect(slot!.x + slot!.width, '…nor past the right one').toBeLessThanOrEqual(wide.page!.x + wide.page!.width + 1);
    }
    await expect(page.locator('.con-exr__pager'), 'the pages are counted').toBeVisible();
    await expect(page.locator('.con-exr__pager-dot')).toHaveCount(2);
    // (The cursor starts on the type's head or on the first card: it is walked to the page's end by what it stands on.)
    expect(await pressUntil(page, 'ArrowRight', async () => !(await names()).includes(first[0]), {tries: 8, settleMs: 700}), 'the next page').toBe(true);
    await settle(page);
    const second = await names();
    expect(second, 'the rest of the seven').toHaveLength(3);
    expect(second.filter((name) => first.includes(name)), 'no holder stands on both').toEqual([]);

    const bot = page.locator('.con-exr--bot');
    expect(await pressUntil(page, 'KeyE', async () => await bot.count() > 0, {tries: 3, settleMs: 1500}), 'RB → the bot, the route survives').toBe(true);
    await settle(page);
    await expect(bot.locator('.con-exr__botpool')).toHaveCount(1);
    await expect(bot.locator('.con-exr__botpool-amount')).toHaveText('4');
  });
});
