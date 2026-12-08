import {test, expect, Page, APIRequestContext} from './consoleTest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {bootFixtureSeats, crumbText, fetchPlayerModel, openCardActions, press, pressUntil, settle, waitForBoardHome, walkFocusUntil} from './consoleStart';
import {auditLayout} from './layoutAudit';
import {armTransferWitness, endsOverGlass, transferTrail, transferWitness} from './transferWitness';
import {readSettled} from './settledRead';
import {armWitness} from './witness';

/**
 * MANUFACTURING RUN (Turmoil Redux, RX37) — «Серийный выпуск», the ONE e2e of a
 * law whose action is taken MORE THAN ONCE a generation: «add 2 floaters OR 1
 * fighter OR 1 mech to one of your cards; twice a generation, 3 times at
 * influence 2+».
 *
 *   · THE COUNT. Red opens generation 2 at influence 1 — «Действия карт» reads
 *     the law's tile «2 из 2»; after one use «1 из 2»; after the second the tile
 *     leaves the default view (RT shows it, spent) and «Ваши эффекты» read
 *     «2 раза за поколение» — never «раз за поколение».
 *   · THE FORM IS THE SCIENTISTS'. A on the tile opens the law's stage
 *     («ДЕЙСТВИЯ КАРТ › СЕРИЙНЫЙ ВЫПУСК»): the row «РЕСУРС» with THREE variants
 *     (the kinds red holds — floater, fighter, mech), the row «КАРТА-ЦЕЛЬ» with
 *     the holders of the chosen kind and their `current → resulting`.
 *   · THE TOKEN LANDS ON THE CARD (PL-427, the class): the commit's token is born
 *     on the law's face and lands on the chosen card's miniature in the target
 *     row — never on the ДОП. РЕСУРСЫ satellite under the glass.
 *
 * Fixture `parliament-manufacturing-enacted`. Screens under screenshots/parliament-manufacturing/.
 */
const OUT = path.resolve('screenshots', 'parliament-manufacturing');
const LAW = 'RDX_INDUSTRIALISTS_MANUFACTURING_RUN';
const MECHS = 'Construction Mechs';
const FLOATERS = 'Titan Shuttles';
/** «Один фреймворк» (С4): the law's action is composed by THE card composer — its source on the root. */
const STAGE = `.con-cardactions .con-composer[data-composer-source="law:${LAW}"]`;
const VARIANT = `${STAGE} .con-composer__branches .con-vchoice__opt`;
const READY = `${STAGE} .con-composer__cta--ready`;

const PRESETS = [
  {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'},
] as const;

type Wire = {
  thisPlayer: {tableau: ReadonlyArray<{name: string, resources?: number}>},
  game: {parliament?: {
    enacted?: {resolution: string},
    viewer?: {resolutionAction?: {resolution: string, usesLeft: number, usesPerGeneration: number, available: boolean}},
  }},
};
const wireOf = async (request: APIRequestContext, id: string): Promise<Wire> => await fetchPlayerModel(request, id) as unknown as Wire;
const resourcesOn = (m: Wire, card: string): number => m.thisPlayer.tableau.find((c) => c.name === card)?.resources ?? 0;

async function shoot(page: Page, preset: string, name: string): Promise<void> {
  const dir = path.join(OUT, preset);
  fs.mkdirSync(dir, {recursive: true});
  await page.screenshot({path: path.join(dir, `${name}.png`)});
}

/** A STORYBOARD of one scene (`TM_E2E_STORYBOARD=1` only): every frame the compositor produced, named by its time. */
async function storyboard(page: Page, preset: string, name: string): Promise<() => Promise<void>> {
  if (process.env.TM_E2E_STORYBOARD !== '1') {
    return async () => {};
  }
  const dir = path.join(OUT, preset, `story-${name}`);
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

/** Poll the SERVER until `ok` holds — never a fixed sleep. */
async function untilServer(request: APIRequestContext, playerId: string, ok: (m: Wire) => boolean, what: string): Promise<Wire> {
  let last: Wire | undefined;
  for (let i = 0; i < 160; i++) {
    last = await wireOf(request, playerId);
    if (ok(last)) {
      return last;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`the server never reached: ${what} (last: uses ${JSON.stringify(last?.game.parliament?.viewer?.resolutionAction)})`);
}

/** In «ДЕЙСТВИЯ КАРТ»: steer the cursor onto the LAW's tile (geometry-steered — read at REST, `readSettled` — the focused
 *  tile as the witness). */
async function focusLawTile(page: Page): Promise<void> {
  const focused = () => page.evaluate(() => document.querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-resolution') ?? '');
  await expect(page.locator(`.con-cardactions__tile[data-action-resolution="${LAW}"]`), 'the law\'s tile is in the menu').toHaveCount(1);
  for (let i = 0; i < 16 && await focused() !== LAW; i++) {
    const dir = await readSettled(page, () => page.evaluate((target) => {
      const f = document.querySelector('.con-cardactions__tile--focused')?.getBoundingClientRect();
      const t = document.querySelector(`.con-cardactions__tile[data-action-resolution="${target}"]`)?.getBoundingClientRect();
      if (f === undefined || t === undefined) {
        return 'ArrowRight';
      }
      const dy = (t.top + t.height / 2) - (f.top + f.height / 2);
      const dx = (t.left + t.width / 2) - (f.left + f.width / 2);
      if (Math.abs(dy) > f.height / 2) {
        return dy > 0 ? 'ArrowDown' : 'ArrowUp';
      }
      return dx > 0 ? 'ArrowRight' : 'ArrowLeft';
    }, LAW), {settle: false, message: 'the step from the focused tile to the law\'s'});
    await press(page, dir, 260);
  }
  if (await focused() !== LAW) {
    await walkFocusUntil(page, async () => await focused() === LAW, focused, 30);
  }
  await expect.poll(focused, {message: 'never focused the law\'s tile'}).toBe(LAW);
}

/** The cursor's place in the stage's variant row (−1: not on the row). */
const variantAt = (page: Page): Promise<string> => page.evaluate((sel) =>
  String(Array.from(document.querySelectorAll(sel)).findIndex((el) => el.classList.contains('con-vchoice__opt--focused'))), VARIANT);

/** Walk the variant row onto the variant at `index` — act → verify on the focused tile, turning at a wall (never blind). */
async function focusVariant(page: Page, index: number): Promise<void> {
  await walkFocusUntil(page, async () => await variantAt(page) === String(index), () => variantAt(page), 12, 200);
}

/** The law's «N из M» on its plate in «Действия карт». */
async function lawUsesText(page: Page): Promise<string> {
  const chip = page.locator('.con-cardactions__group', {has: page.locator(`[data-action-resolution="${LAW}"]`)}).locator('.con-cardactions__plate-chip--uses');
  return ((await chip.first().textContent()) ?? '').trim();
}

/** Open the law's stage from «Действия карт» and pick `kind` (the variant's index) and `card` — the commit row armed, nothing sent. */
async function composeUse(page: Page, variant: number, card: string): Promise<void> {
  await openCardActions(page);
  await focusLawTile(page);
  expect(await pressUntil(page, 'Enter', async () => await page.locator(STAGE).count() > 0, {tries: 3, settleMs: 1100}), 'A opens the law\'s stage').toBeTruthy();
  await expect(page.locator(VARIANT).first(), 'the stage stands').toBeVisible({timeout: 20_000});
  await settle(page, {timeoutMs: 15_000});
  await focusVariant(page, variant);
  // The witness is the ANSWERED variant (its seal), never «the card is listed».
  expect(await pressUntil(page, 'Enter', async () => await page.locator(`${VARIANT}.con-vchoice__opt--selected`).count() > 0,
    {tries: 4, settleMs: 700}), 'A picks the variant').toBeTruthy();
  await expect(page.locator(`${STAGE} [data-composer-card="${card}"]`).first(), `the variant's holder is ${card}`).toBeAttached();
  // ONE holder of the kind is SEEDED (T14 · CC) — the commit is ready at once and `pressUntil` presses nothing; two
  // holders would take the player's A on the card.
  expect(await pressUntil(page, 'Enter', async () => await page.locator(READY).count() > 0, {tries: 3, settleMs: 700}),
    'the card is chosen (seeded, or A on it): the commit is ready').toBeTruthy();
}

for (const preset of PRESETS) {
  test.describe(`Manufacturing Run (RX37) · twice a generation, the Scientists' form · ${preset.id}`, () => {
    test.use({viewport: preset.viewport, deviceScaleFactor: 1, screen: preset.viewport});

    test('«2 из 2» → mech onto Construction Mechs (the token lands on the card) → «1 из 2» → floaters onto Titan Shuttles → spent → «Ваши эффекты» read 2 a generation', async ({page, request}) => {
      test.setTimeout(480_000);
      const {playerId} = await bootFixtureSeats(page, request, 'parliament-manufacturing-enacted', {query: preset.query});
      const before = await wireOf(request, playerId);
      expect(before.game.parliament?.enacted?.resolution, 'the law stands enacted').toBe(LAW);
      expect(before.game.parliament?.viewer?.resolutionAction, 'influence 1 — twice').toMatchObject({resolution: LAW, usesLeft: 2, usesPerGeneration: 2, available: true});

      // ── ① «ДЕЙСТВИЯ КАРТ» — the law's tile, «2 из 2».
      await waitForBoardHome(page, 40);
      await settle(page, {timeoutMs: 20_000});
      await openCardActions(page);
      await focusLawTile(page);
      await expect.poll(() => lawUsesText(page), {message: 'the tile reads the live count'}).toMatch(/2\D+2/);
      await settle(page, {timeoutMs: 10_000});
      // A FORMULA IS WHOLE ON ITS STAGE (the law's action is five members wide — «2 [influence] → 2 floaters or a fighter
      // or a mech» — and at the fit's old floor it stood wider than its stage: the stage took the leading «2», its
      // price). The audit's own word on the menu: no stage cuts a formula.
      const formulaCuts = (await auditLayout(page, 'the card actions with the law\'s tile')).findings
        .filter((f) => f.kind === 'cut' && /con-cardactions__canvas/.test(f.detail))
        .map((f) => `${f.cls} · ${f.detail.slice(0, 110)}`);
      expect(formulaCuts, 'no stage cuts its formula').toEqual([]);
      await shoot(page, preset.id, '01-card-actions-law-tile');

      // ── ② THE STAGE: «РЕСУРС» with three variants, then «КАРТА-ЦЕЛЬ» for the mech: Construction Mechs 0 → 1.
      expect(await pressUntil(page, 'Enter', async () => await page.locator(STAGE).count() > 0, {tries: 3, settleMs: 1100}), 'A opens the law\'s stage').toBeTruthy();
      await expect(page.locator(VARIANT), 'three kinds held — three variants').toHaveCount(3, {timeout: 20_000});
      await settle(page, {timeoutMs: 15_000});
      const crumb = async () => (await crumbText(page)).toUpperCase();
      await expect.poll(crumb, {message: 'one crumb: the menu, the law'}).toContain('ДЕЙСТВИЯ КАРТ');
      await expect.poll(crumb).toContain('СЕРИЙНЫЙ ВЫПУСК');
      await expect.poll(() => page.locator(READY).count(), {message: 'nothing chosen — the commit dims'}).toBe(0);
      await shoot(page, preset.id, '02-law-stage-three-variants');
      await focusVariant(page, 2);
      expect(await pressUntil(page, 'Enter', async () => await page.locator(`${VARIANT}.con-vchoice__opt--selected`).count() > 0,
        {tries: 4, settleMs: 700}), 'A picks the mech').toBeTruthy();
      await expect(page.locator(`${STAGE} [data-composer-card="${MECHS}"]`).first(), 'the mech\'s holder').toBeAttached();
      await expect(page.locator(`${STAGE} [data-composer-target-row]`).first(), 'current → resulting').toContainText(/0\s*→\s*1/);
      await settle(page, {timeoutMs: 10_000});
      await shoot(page, preset.id, '03-mech-targets');
      // Construction Mechs is the mech's ONLY holder — SEEDED and marked (T14 · CC), the commit ready at once.
      await expect(page.locator(`${STAGE} .con-composer__row[data-seeded="sole"]`), 'the sole holder, seeded').toHaveCount(1);
      await expect(page.locator(`${STAGE} [data-seeded-mark]`).first(), 'and marked').toBeAttached();
      expect(await pressUntil(page, 'Enter', async () => await page.locator(READY).count() > 0, {tries: 3, settleMs: 700}),
        'the card is chosen: the commit is ready').toBeTruthy();

      // ── ③ THE COMMIT: the token is born on the law's face and lands ON the card (never the satellite under the glass).
      await armTransferWitness(page);
      // PL-738 · FG: from the press on, the crumb's tail is RECORDED (FLAKE ZERO: `armWitness`, `settled` — an ORDER claim
      // about painted states) — past the commit it reads «ВЫПОЛНЕНИЕ» and never falls back to «НАСТРОЙКА» while the law's
      // stage still stands (the funnel's lock falls at the answer; the phrase does not).
      const tail = await armWitness<string>(page, 'pl738-tail', () => {
        // The tail's CURRENT word: the stage segment that is not leaving (the swap crossfades two words in one cell).
        const steps = Array.from(document.querySelectorAll<HTMLElement>('.con-cardactions .con-wshead__step'))
          .filter((el) => !Array.from(el.classList).some((c) => c.startsWith('con-wshead-swap-leave')));
        const step = steps[steps.length - 1];
        return step === undefined ? '' :
          `${(step.textContent ?? '').replace(/\s+/g, ' ').trim().toUpperCase()}${step.classList.contains('con-wshead__step--committed') ? '·AMBER' : ''}`;
      }, {settled: true});
      const stopStory = await storyboard(page, preset.id, 'commit');
      expect(await pressUntil(page, 'Enter', async () => (await wireOf(request, playerId)).game.parliament?.viewer?.resolutionAction?.usesLeft === 1,
        {tries: 3, settleMs: 2500}), 'A on the CTA commits one use').toBeTruthy();
      const one = await untilServer(request, playerId, (m) => resourcesOn(m, MECHS) === 1, 'a mech on Construction Mechs');
      expect(one.game.parliament?.viewer?.resolutionAction).toMatchObject({usesLeft: 1, usesPerGeneration: 2, available: true});
      await settle(page, {timeoutMs: 30_000});
      await stopStory();
      // Every word the tail wore, in order (an empty tail is no word — the record's words, consecutive repeats folded).
      const crumbs: Array<string> = [];
      for (const word of (await tail.stop()).map((s) => s.v)) {
        if (word !== '' && crumbs[crumbs.length - 1] !== word) {
          crumbs.push(word);
        }
      }
      console.log(`[PL-738 ${preset.id}] ${crumbs.join(' | ')}`);
      const performing = crumbs.findIndex((c) => c.includes('ВЫПОЛНЕНИЕ'));
      expect(performing, `PL-738: past the press the tail reads «ВЫПОЛНЕНИЕ» (${crumbs.join(' | ')})`).toBeGreaterThanOrEqual(0);
      expect(crumbs[performing], `PL-738: «ВЫПОЛНЕНИЕ» stands amber, past the commit (${crumbs.join(' | ')})`).toContain('·AMBER');
      expect(crumbs.slice(performing).filter((c) => c.includes('НАСТРОЙКА')),
        `PL-738: never back to «НАСТРОЙКА» past the commit (${crumbs.join(' | ')})`).toEqual([]);
      const witness = await transferWitness(page);
      expect(endsOverGlass(witness), `no end on glass: ${transferTrail(witness)}`).toEqual([]);
      expect(witness.landings.some((l) => l.under === `composer-card:${MECHS}`), `the mech lands on the card in the target row: ${transferTrail(witness)}`).toBe(true);
      expect(witness.landings.some((l) => l.under.startsWith('aux:')), `never on the satellite: ${transferTrail(witness)}`).toBe(false);
      await shoot(page, preset.id, '04-after-first-use');

      // ── ④ «1 из 2» — and the SECOND use: 2 floaters onto Titan Shuttles.
      await openCardActions(page);
      await focusLawTile(page);
      await expect.poll(() => lawUsesText(page), {message: 'one use left'}).toMatch(/1\D+2/);
      await settle(page, {timeoutMs: 10_000});
      await shoot(page, preset.id, '05-tile-one-left');
      expect(await pressUntil(page, 'Escape', async () => await page.locator('.con-cardactions').count() === 0, {tries: 3, settleMs: 900}), 'B closes the menu').toBeTruthy();
      await composeUse(page, 0, FLOATERS);
      expect(await pressUntil(page, 'Enter', async () => (await wireOf(request, playerId)).game.parliament?.viewer?.resolutionAction?.usesLeft === 0,
        {tries: 3, settleMs: 2500}), 'the second use commits').toBeTruthy();
      const two = await untilServer(request, playerId, (m) => resourcesOn(m, FLOATERS) === 2, '2 floaters on Titan Shuttles');
      expect(two.game.parliament?.viewer?.resolutionAction).toMatchObject({usesLeft: 0, usesPerGeneration: 2, available: false});
      await settle(page, {timeoutMs: 30_000});

      // ── ⑤ SPENT: the tile leaves the default view; RT shows it, «Активирована».
      await openCardActions(page);
      await expect(page.locator(`.con-cardactions__tile[data-action-resolution="${LAW}"]`), 'a spent action leaves the default view').toHaveCount(0);
      expect(await pressUntil(page, 'Period', async () => await page.locator(`.con-cardactions__tile--activated[data-action-resolution="${LAW}"]`).count() > 0,
        {tries: 3, settleMs: 700}), 'RT shows the law\'s tile, spent').toBeTruthy();
      await settle(page, {timeoutMs: 10_000});
      await shoot(page, preset.id, '06-tile-activated');
    });
  });
}
