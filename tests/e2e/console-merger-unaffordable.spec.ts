import {test, expect} from './consoleTest';
import {answerPrompt, createGameWithCards, fetchPlayerModel, openConsole, SeedPlan, sendPlayerInput, settle, soloGameConfig} from './consoleStart';
import {auditLayout} from './layoutAudit';
import {readSettled} from './settledRead';

/**
 * «СЛИЯНИЕ» — A CORPORATION THE PLAYER CANNOT PAY FOR SAYS WHY, IN A WORD SCALED ONCE (#376).
 *
 * Merger draws four corporations into the start's deployment queue; one the player cannot afford (its own money and
 * the player's do not make the 42 M€ fee) is dimmed and wears the server's reason on its card — «Недостаточно M€».
 * That plate is a rem word inside the queue card, and the card's `zoom` is the queue's solved size, which CARRIES the
 * profile's scale: the word was drawn at under half a rem on a 1080p frame (7–8 px) and at nearly a whole one on the
 * couch's 4K. Every other word hung on a queue card — the reading line, the A pill — is counter-zoomed to the root
 * rem («the card's zoom never sizes a word»); the reason takes the same line.
 *
 * The scene: a plain game (no test money — the fee must bite). PhoboLog starts with 23 M€ and buys five projects
 * (8 M€ left); Mining Guild and Interplanetary Cinematics bring 30 M€ each — 38 of the 42 — and are refused; CrediCor
 * and Ecoline can be merged.
 */

const BASE = 'PhoboLog';
const REFUSED = ['Mining Guild', 'Interplanetary Cinematics'];
const CANDIDATES = ['Mining Guild', 'CrediCor', 'Interplanetary Cinematics', 'Ecoline'];

const CONFIG = soloGameConfig({
  players: [{name: 'MergerShort', color: 'red', beginner: false, handicap: 0, first: true}],
  seed: 0.42,
  startingCorporations: 1,
  // NOT test mode: it deals nine corporations to the wizard (the list would be eaten before Merger draws) and 500 M€
  // (nothing would be refused).
  testMode: false,
  customCorporationsList: [BASE, ...CANDIDATES],
  expansions: {corpera: true, prelude: true, promo: true},
  customPreludes: ['Merger', 'Metals Company', 'Loan', 'Donation'],
  startingPreludes: 4,
});

const PLAN: SeedPlan = {corporation: BASE, preludes: ['Merger', 'Metals Company'], first: 'Merger', buy: 5};

const PRESETS = [
  {id: 'standard-1080', viewport: {width: 1920, height: 1080}, query: '&consoleProfile=auto', rem: 0.75},
  {id: 'tv-4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv', rem: 0.75},
  // (The handheld's ladder gives this plate .6rem — its own, older rule; the queue keeps it.)
  {id: 'deck-handheld', viewport: {width: 1280, height: 800}, query: '&consoleProfile=handheld', rem: 0.6},
] as const;

type Plate = {slot: string, text: string, zoom: number, drawn: number, plate: [number, number, number, number], card: [number, number, number, number], art: [number, number, number, number] | null};

for (const preset of PRESETS) {
  test.describe(`console · the start's queue: a refused Merger candidate · ${preset.id}`, () => {
    test.use({viewport: preset.viewport, deviceScaleFactor: 1, screen: preset.viewport});

    test('the reason on a corporation the player cannot pay for is a word scaled once, inside its card, whole', async ({page, request}) => {
      test.setTimeout(300_000);
      const playerId = await createGameWithCards(request, [BASE], {config: CONFIG});
      // The pregame over the API, up to Merger's own pick — the four drawn corporations standing as candidates.
      let model = await fetchPlayerModel(request, playerId);
      const road: Array<string> = [];
      for (let round = 0; round < 24; round++) {
        const prompt = model.waitingFor;
        expect(prompt, `the table asks something on the road to Merger's pick (answered so far: ${road.join(' → ')})`).toBeDefined();
        if (prompt === undefined || (prompt.type === 'card' && prompt.startGamePrompt?.kind === 'corporationSelection')) {
          break;
        }
        road.push(`${prompt.type}${prompt.startGamePrompt !== undefined ? `/${prompt.startGamePrompt.kind}` : ''}`);
        model = await sendPlayerInput(request, playerId, answerPrompt(prompt, PLAN));
      }
      const pick = model.waitingFor;
      expect(pick?.startGamePrompt?.kind, `Merger's pick stands (the road: ${road.join(' → ')})`).toBe('corporationSelection');
      expect((pick?.cards ?? []).map((c) => c.name).sort(), 'Merger drew the four corporations of the list').toEqual([...CANDIDATES].sort());

      await openConsole(page, playerId, preset.query);
      await page.waitForSelector('.con-start__queue [data-queue-slot]', {timeout: 60_000});
      for (const name of CANDIDATES) {
        await expect(page.locator(`.con-start__qcard[data-queue-slot="${name}"]`), `the candidate ${name} stands in the queue`).toHaveCount(1, {timeout: 30_000});
      }
      await expect(page.locator('.con-start__qcard > .con-cards__reason'), 'the two refused corporations wear their reason').toHaveCount(REFUSED.length, {timeout: 30_000});
      await settle(page, {timeoutMs: 30_000});

      const read = await readSettled(page, () => page.evaluate(() => {
        const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const box = (el: Element): [number, number, number, number] => {
          const r = el.getBoundingClientRect();
          return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
        };
        const plates = Array.from(document.querySelectorAll<HTMLElement>('.con-start__qcard > .con-cards__reason')).map((el) => {
          const card = el.closest('.con-start__qcard') as HTMLElement;
          const zoom = (el as unknown as {currentCSSZoom?: number}).currentCSSZoom ?? 1;
          return {
            slot: card.getAttribute('data-queue-slot') ?? '',
            text: (el.textContent ?? '').trim(),
            zoom: Math.round(zoom * 1000) / 1000,
            drawn: Math.round(parseFloat(getComputedStyle(el).fontSize) * zoom / root * 1000) / 1000,
            plate: box(el),
            card: box(card),
            art: card.querySelector('.pcard__art') === null ? null : box(card.querySelector('.pcard__art') as Element),
          };
        });
        return {root, plates};
      }));
      const plates: Array<Plate> = read.plates;
      const said = `root ${read.root}px · ${plates.map((p) => `${p.slot}: «${p.text}» zoom ${p.zoom}, drawn ${p.drawn} rem, plate ${p.plate.join(',')} in card ${p.card.join(',')}`).join(' · ')}`;
      test.info().annotations.push({type: 'reason-plates', description: said});
      expect(plates.map((p) => p.slot).sort(), `the refused corporations are the two that cannot be paid for · ${said}`).toEqual([...REFUSED].sort());
      for (const p of plates) {
        expect(p.text.length, `the plate says why · ${said}`).toBeGreaterThan(0);
        // 1 · THE WORD IS SCALED ONCE — the zoom it stands under is 1, whatever the card's zoom; and it is drawn at the
        //     profile's own rem for this plate (.75 on the couch's two rasters, .6 on the handheld).
        expect(Math.abs(p.zoom - 1), `the reason of ${p.slot} stands under a zoom of 1 (${p.zoom}) — the card's zoom does not size a word · ${said}`).toBeLessThanOrEqual(0.02);
        expect(Math.abs(p.drawn - preset.rem), `the reason of ${p.slot} is drawn at ${preset.rem}rem of the root (${p.drawn}) · ${said}`).toBeLessThanOrEqual(0.04);
        // 2 · THE PLATE IS ITS CARD'S.
        expect(p.plate[0], `the plate of ${p.slot} stands inside its card (left) · ${said}`).toBeGreaterThanOrEqual(p.card[0] - 1);
        expect(p.plate[2], `the plate of ${p.slot} stands inside its card (right) · ${said}`).toBeLessThanOrEqual(p.card[2] + 1);
        expect(p.plate[1], `the plate of ${p.slot} stands inside its card (top) · ${said}`).toBeGreaterThanOrEqual(p.card[1] - 1);
        expect(p.plate[3], `the plate of ${p.slot} stands inside its card (bottom) · ${said}`).toBeLessThanOrEqual(p.card[3] + 1);
        expect(p.plate[3] - p.plate[1], `the plate of ${p.slot} does not swallow the face · ${said}`).toBeLessThanOrEqual(0.3 * (p.card[3] - p.card[1]));
        // …AND IT STANDS ON THE PICTURE, NEVER ON THE PRINT: its foot on the bottom edge of the card's picture (the
        // album's grammar for a reason) — the refused corporation's own numbers under the picture stay readable.
        expect(p.art, `the refused card of ${p.slot} shows its picture · ${said}`).not.toBeNull();
        expect(p.plate[3], `the plate of ${p.slot} ends on its card's picture (${JSON.stringify(p.art)}) · ${said}`).toBeLessThanOrEqual(p.art![3] + 1);
        expect(p.plate[1], `the plate of ${p.slot} begins on its card's picture (${JSON.stringify(p.art)}) · ${said}`).toBeGreaterThanOrEqual(p.art![1] - 1);
      }
      // 3 · THE WORD IS WHOLE — the audit's own word for the plate's run.
      const audit = await auditLayout(page, `the refused Merger candidates on the start's queue (${preset.id})`);
      const own = audit.findings.filter((f) => f.sig.includes('con-cards__reason'));
      expect(own.map((f) => `${f.cls} · ${f.detail}`), `the audit finds the reason whole · ${said}`).toEqual([]);
      // …and nothing of a card's print stands under the plate.
      const under = audit.findings.filter((f) => f.kind === 'covered' && f.cls.endsWith('/div.con-cards__reason'));
      expect(under.map((f) => `${f.cls} · ${f.detail.slice(0, 90)}`), `no print of a card stands under its reason · ${said}`).toEqual([]);
    });
  });
}
