import {test, expect, Page, APIRequestContext} from './consoleTest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  bootFixture, bootFixtureSeats, closeZoomViewer, crumbText, fetchPlayerModel, openMandatoryAnnounce, openQuickWheel,
  openZoomViewer, press, pressUntil, settle,
} from './consoleStart';
import {expectDossierIsRules, expectInspectorFooterWhole} from './parliamentDrive';
import {readSettled} from './settledRead';
import {armWitness, type Witness} from './witness';
import {wordsOf} from './wordsOf';

/**
 * CLIMATE RESEARCH (Turmoil Redux, RX05) — the first SEQUENTIAL resolution:
 * part two is divided from the total part one leaves behind. End to end at the
 * console's real surface, on the three display profiles:
 *
 *   · the FACE: its own 3:2 art (RX05), the Greens' tree emblem, two rows for
 *     two readings — «[heat PRODUCTION] / [influence]» and «[project card] /
 *     3 [heat PRODUCTION]» (the production plate both times, never the bare
 *     heat cube; no «max» row — this card has no cap), and the +3 heat
 *     production quest as a graphic;
 *   · the VOTE: the viewer's own chain — «[influence] 2 → +2 [heat production]»
 *     and «[heat production] 4 → 6 → +2 [card]» — plus the RULING PARTY's
 *     answer stated apart from it: the Greens' +2 M€ production;
 *   · the ENACTMENT: the mandatory plate names the resolution, A walks into the
 *     Parliament, and the premium TAKE surface stands INSIDE the enactment
 *     stage (one crumb, «ПАРЛАМЕНТ › ПРИНЯТИЕ › ПОЛУЧЕНИЕ», never a second
 *     workspace over it); the cards are withheld from the hand until taken,
 *     X inspects, and the political phase waits for all of it;
 *   · the RESULTS SCENE: both halves of every seat's result are named.
 *
 * Fixtures: `parliament-climate-vote` (blue: Agenda 3 = influence 2, heat
 * production 4 → 6 → 2 cards), `parliament-climate-enact` (the phase stopped
 * inside blue's take) and `parliament-climate-recap` (generation 2).
 * Screenshots under screenshots/parliament-climate/<preset>/.
 */
const OUT_ROOT = path.resolve('screenshots', 'parliament-climate');
const VIDEO = process.env.PARL_VIDEO === '1';
if (VIDEO) {
  test.use({video: {mode: 'on', size: {width: 1920, height: 1080}}});
}

const CLIMATE_ID = 'RDX_GREENS_CLIMATE_RESEARCH';
const CLIMATE_INSTANCE = `${CLIMATE_ID}#0`;
const CLIMATE_CLASS = /rdx-greens-climate-research/;

async function shoot(page: Page, preset: string, name: string): Promise<void> {
  if (VIDEO) {
    return;
  }
  const dir = path.join(OUT_ROOT, preset);
  fs.mkdirSync(dir, {recursive: true});
  await page.screenshot({path: path.join(dir, `${name}.png`)});
}

const parliament = (page: Page) => page.locator('.con-parl');

/** Open the Parliament from the wheel (RT → down). */
async function openParliament(page: Page): Promise<void> {
  for (let i = 0; i < 6 && await parliament(page).count() === 0; i++) {
    await openQuickWheel(page);
    // On a quick wheel the press IS the activation: its effect is the Parliament up, or the wheel gone.
    await pressUntil(page, 'ArrowDown', async () => await parliament(page).count() > 0 || await page.locator('.con-quick').count() === 0,
      {tries: 1, settleMs: 1400});
  }
  await expect(parliament(page)).toHaveCount(1, {timeout: 15_000});
  await settle(page, {timeoutMs: 15_000});
}

type Reading = {
  context: string | null, influence: string | null, amount: string | null,
  before: string | null, after: string | null, skipped: string | null,
};

/** Every reading a yield block prints — with the sequential total it stands on. */
const readingsIn = (page: Page, scope: string) => page.evaluate((sel) => {
  return Array.from(document.querySelectorAll<HTMLElement>(`${sel} [data-yield-context]`)).map((el) => ({
    context: el.getAttribute('data-yield-context'),
    influence: el.getAttribute('data-yield-influence'),
    amount: el.getAttribute('data-yield-amount'),
    before: el.getAttribute('data-yield-total-before'),
    after: el.getAttribute('data-yield-total-after'),
    skipped: el.getAttribute('data-yield-skipped'),
  }));
}, scope) as Promise<Array<Reading>>;

type Wire = {
  thisPlayer: {color: string, heatProduction: number, megacreditProduction: number, cardsInHandNbr: number},
  game: {generation: number, parliament: {enacted?: {resolution: string}, lastPhase?: {outcomes?: Array<{
    player: string, step: string, kind: string, amount?: number, drawn?: number, influence?: number,
    before?: number, after?: number, total?: {before: number, after: number},
  }>}}},
};

async function wireOf(request: APIRequestContext, playerId: string): Promise<Wire> {
  return await fetchPlayerModel(request, playerId) as unknown as Wire;
}

/** Nothing of the workspace sticks out of the viewport and no block spills — read AT REST (`readSettled`). */
async function expectFits(page: Page, label: string): Promise<void> {
  const problems = await readSettled(page, () => fitProblems(page), {message: `${label}: the fit`});
  expect(problems, `${label}: layout problems`).toEqual([]);
}

/** The blocks of the workspace off screen or spilling, as one reading. */
async function fitProblems(page: Page): Promise<Array<string>> {
  return page.evaluate(() => {
    const root = document.querySelector('.con-parl');
    if (root === null) {
      return ['no root'];
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const out: Array<string> = [];
    const name = (el: Element) => el.className.toString().split(' ')[0];
    const blocks = '.con-parl__gov, .con-parl__slot, .con-parl__info, .con-parl__info-block, .con-parl__info-own,' +
      ' .con-parl__stage, .con-iyield, .con-iyield__reading, .con-preact,' +
      ' .con-sit__hero, .con-extdraw__cards, .con-cards__slot';
    for (const el of Array.from(root.querySelectorAll<HTMLElement>(blocks))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === 'hidden') {
        continue;
      }
      if (r.right > vw + 1 || r.bottom > vh + 1 || r.left < -1 || r.top < -1) {
        out.push(`off-screen ${name(el)} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.right)},${Math.round(r.bottom)}`);
      }
      if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible') {
        out.push(`clipped-x ${name(el)} ${el.scrollWidth}>${el.clientWidth}`);
      }
    }
    return out;
  });
}

/** The shared surface-motion dim is up (`.con-shade--on`). */
const shadeOn = (page: Page) => page.evaluate(() => document.querySelector('.con-shade')?.classList.contains('con-shade--on') ?? false);

type Pose = {x: number, y: number, s: number};
type TakeProbe = {samples: Array<{t: number, p: Pose, b: Pose | null}>, totals: Array<string>, shade: number, longTasks: Array<string>};
/** One recorded state of the take: the VISIBLE proxy's pose (null while none is shown), its dock body's, the dock's
 *  «КАРТЫ» total, the shared dim. */
type TakeSeen = {p: Pose | null, b: Pose | null, total: string, shade: boolean};

/**
 * THE TAKE PROBE — a RECORDING armed BEFORE the press (FLAKE ZERO — `armWitness`, `settled`: «the proxy lands ON its
 * body» compares two poses of ONE frame), and it READS NO LAYOUT: the proxy and the dock body are both posed by inline
 * transforms in viewport pixels, so the witness cannot become the long task it is watching (a sampler that forced a
 * layout per tick measurably slowed the very flight it recorded). EVERY POSE THE DIRECTOR WRITES is a sample — the
 * settle-back tween's LAST write (the exact body pose) and the hide that follows on the next frame fell between two
 * ticks of a starved sampler (CI 2026-11-03: the last TICKED pose was mid-settle, 4 px and 2.8 % off the body — the
 * press's own offset); the recording takes the state each write leaves, so the landing is judged on the pose the
 * product actually wrote last. Folded on the Node side (`readTakeProbe`):
 *  - `samples`: the VISIBLE proxy's pose + the taken card's dock body pose;
 *  - `totals`: every distinct value of the dock's «КАРТЫ» total;
 *  - `shade`: recorded states with the shared dim on.
 */
async function armTakeProbe(page: Page, name: string): Promise<Witness<TakeSeen>> {
  // Diagnostics only: a starved main thread is the one honest reason a flight can look cut — the failure message names it.
  await page.evaluate(() => {
    const w = window as unknown as {__takeLongTasks: Array<string>};
    w.__takeLongTasks = [];
    const t0 = performance.now();
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          w.__takeLongTasks.push(`${Math.round(e.startTime - t0)}+${Math.round(e.duration)}`);
        }
      }).observe({entryTypes: ['longtask']});
    } catch {
      // no Long Tasks API — the samples still carry their own times
    }
  });
  return armWitness<TakeSeen, string>(page, 'climate-take', (cardName) => {
    const pose = (el: HTMLElement): Pose | null => {
      const t = el.style.transform;
      const m = /translate(?:3d)?\(\s*([-\d.]+)px,\s*([-\d.]+)px/.exec(t);
      const s = /scale\(\s*([-\d.]+)/.exec(t);
      return m === null ? null : {x: Number(m[1]), y: Number(m[2]), s: s === null ? 1 : Number(s[1])};
    };
    // The proxy is FOLLOWED once found (a later proxy never takes its place while it stands).
    const w = window as unknown as {__tmTakeProxy?: HTMLElement | null};
    let proxy = w.__tmTakeProxy ?? null;
    if (proxy === null || !proxy.isConnected) {
      proxy = document.querySelector<HTMLElement>('.con-handdelivery-layer .con-deal-proxy');
      w.__tmTakeProxy = proxy;
    }
    const shown = proxy !== null && proxy.style.visibility !== 'hidden' && proxy.style.opacity !== '0';
    const p = shown && proxy !== null ? pose(proxy) : null;
    let b: Pose | null = null;
    if (p !== null) {
      const bodies = document.querySelectorAll<HTMLElement>(`.con-handreveal-layer [data-hand-dock-card="${CSS.escape(cardName)}"]`);
      const body = bodies.length > 0 ? bodies[bodies.length - 1] : undefined;
      b = body === undefined ? null : pose(body);
    }
    return {
      p,
      b,
      total: document.querySelector('.con-handdock__ratio .con-handdock__num--total')?.textContent?.trim() ?? '',
      shade: document.querySelector('.con-shade.con-shade--on') !== null,
    };
  }, {args: name, settled: true});
}

async function readTakeProbe(page: Page, take: Witness<TakeSeen>): Promise<TakeProbe> {
  const seen = await take.stop();
  const t0 = seen[0]?.t ?? 0;
  const totals = seen.map((s) => s.v.total).filter((v) => v !== '').filter((v, i, all) => i === 0 || v !== all[i - 1]);
  const longTasks = await page.evaluate(() => (window as unknown as {__takeLongTasks?: Array<string>}).__takeLongTasks ?? []);
  return {
    samples: seen.flatMap((s) => s.v.p === null ? [] : [{t: s.t - t0, p: s.v.p, b: s.v.b}]),
    totals,
    shade: seen.filter((s) => s.v.shade).length,
    longTasks,
  };
}

/** PL-766's layout of the vote panel: the answer beside the number, the reading under its kicker (rounded). */
async function voteLayout(page: Page): Promise<{rem: number, beside: boolean, gap: number}> {
  return page.evaluate(() => {
    const box = (sel: string) => document.querySelector(sel)?.getBoundingClientRect();
    const y = box('[data-parl-vote-yield]');
    const r = box('[data-parl-vote-reaction]');
    const head = box('.con-parl__info-own-head');
    const readings = box('.con-parl__info-readings');
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const mid = r === undefined ? Number.NaN : (r.top + r.bottom) / 2;
    return {rem, beside: y !== undefined && mid >= y.top && mid <= y.bottom,
      gap: head === undefined || readings === undefined ? Number.NaN : Math.round((readings.top - head.bottom) * 10) / 10};
  });
}

/** The big draw's slots against the sitting's ONE stage zone (Э3) — the take stands inside it. */
async function bigDrawVerdict(page: Page): Promise<{zoneH: number, faces: number, minH: number, overflow: number}> {
  return page.evaluate(() => {
    const zone = document.querySelector<HTMLElement>('.con-parl [data-embed-slot="parliament-stage"]');
    const slots = Array.from(document.querySelectorAll<HTMLElement>('.con-extdraw .con-cards__slot'));
    const zoneBox = zone?.getBoundingClientRect();
    return {
      zoneH: Math.round(zoneBox?.height ?? 0),
      faces: slots.filter((s) => s.querySelector('.pcard') !== null).length,
      minH: Math.min(...slots.map((s) => Math.round(s.getBoundingClientRect().height))),
      overflow: slots.filter((s) => {
        const r = s.getBoundingClientRect();
        return zoneBox === undefined || r.bottom > zoneBox.bottom + 1 || r.top < zoneBox.top - 1 ||
          r.right > zoneBox.right + 1 || r.left < zoneBox.left - 1;
      }).length,
    };
  });
}

const PRESETS = [
  {id: 'tv-4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'},
  {id: 'deck-handheld', viewport: {width: 1280, height: 800}, query: '&consoleProfile=handheld'},
] as const;

for (const preset of PRESETS) {
  test.describe(`Climate Research · ${preset.id}`, () => {
    test.use({viewport: preset.viewport});

    test(`the face, the chained vote reading and the ruling party's answer (${preset.id})`, async ({page, request}) => {
      test.setTimeout(300_000);
      await bootFixture(page, request, 'parliament-climate-vote', {query: preset.query});
      await openParliament(page);

      // ── THE FACE: its own art (keyed by RX05), the Greens' emblem, and the
      //    two printed rows — PRODUCTION plates, a project card, no cap.
      const face = page.locator(`.con-parl__slot[data-instance="${CLIMATE_INSTANCE}"] .pcard`);
      await expect(face, 'Climate Research stands in the voting area').toHaveCount(1);
      await expect(face).toHaveClass(/pcard--resolution-art/);
      await expect.poll(() => face.locator('.pcard__art img').getAttribute('src'), {message: 'the 3:2 art is keyed by the printed code'}).toContain('RX05');
      await expect.poll(() => face.locator('.pcard__party-emblem').getAttribute('src'), {message: 'the Greens\' tree'}).toContain('greens');
      const prodBoxes = face.locator('.pcard__mech .pcard-prod');
      await expect(prodBoxes, 'BOTH rows read production, never the bare heat cube').toHaveCount(2);
      // The draw's object is the PROJECT CARD cover (never the resolution deck's back).
      const drawGlyph = face.locator('.pcard__mech .pcard-ic').filter({has: page.locator('nothing')});
      expect(await face.locator('.pcard__mech .pcard-ic').evaluateAll(
        (els) => els.filter((el) => getComputedStyle(el).backgroundImage.includes('card')).length),
      'the project card of the draw').toBeGreaterThan(0);
      expect(drawGlyph).toBeDefined();
      await expect(face.locator('.pcard__mech'), 'this card has no maximum').not.toContainText(/макс|max/i);
      await expect(face.locator('.pcard__quest-graphic'), 'the +3 heat production quest as a graphic').toHaveCount(1);
      await shoot(page, preset.id, '01-overview');

      // ── THE VOTE MODE: the whole chain, and the ruling party's answer apart from it.
      expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-parl__vote.con-parl__vote--up').count() > 0, {tries: 4, settleMs: 1200}),
        'the vote mode opens').toBe(true);
      await settle(page, {timeoutMs: 15_000});
      await expect(page.locator('[data-parl-vote-yield]'), 'the chained reading block').toHaveCount(1);
      // Blue: Agenda 3 = influence 2 (winning → step 4 keeps influence 2, so no
      // second forecast), heat production 4 → 6 → 2 cards.
      await expect.poll(() => readingsIn(page, '[data-parl-vote-yield]')).toEqual([
        {context: 'estimate', influence: '2', amount: '2', before: null, after: null, skipped: null},
        {context: 'estimate', influence: '2', amount: '2', before: '4', after: '6', skipped: null},
      ]);
      await expect(page.locator('[data-parl-vote-yield] .con-iyield__unit--prod').first(), 'the raise is PRODUCTION (the brown plate)').toBeVisible();
      // ONE NUMBER: the chain is one reading; step 4 is a TR step, so the win raises nothing — no suffix, and never a forecast plate.
      await expect(page.locator('[data-parl-vote-reading]'), 'one reading').toHaveCount(1);
      await expect(page.locator('[data-parl-vote-yield] [data-parl-vote-suffix]'), 'no raise — no suffix').toHaveCount(0);
      await expect(page.locator('[data-parl-vote-yield] .con-iyield__reading--forecast'), 'a forecast is never a plate on the panel').toHaveCount(0);
      // …and the Greens' own answer to the raise: +2 M€ PRODUCTION.
      const reaction = page.locator('[data-parl-vote-reaction]');
      await expect(reaction, 'the ruling party answers the raise').toHaveCount(1);
      await expect(reaction).toHaveAttribute('data-reaction-party', 'Greens');
      await expect(reaction).toHaveAttribute('data-reaction-amount', '2');
      await expect(reaction.locator('.con-preact__unit--prod').first(), 'M€ PRODUCTION, never cash').toBeVisible();
      // PL-766 · FG: the answer stands BESIDE the number (its row's middle inside the number's box), and the reading
      // stands right under its kicker — never centred down the fixed box with an empty band above it.
      const pl766 = await readSettled(page, () => voteLayout(page), {message: 'PL-766: the vote panel\'s layout'});
      expect(pl766.beside, `PL-766: the Greens' answer stands beside the number (${JSON.stringify(pl766)})`).toBe(true);
      expect(pl766.gap, `PL-766: the reading stands under its kicker (${JSON.stringify(pl766)})`).toBeLessThanOrEqual(1.2 * pl766.rem);
      await expectFits(page, `${preset.id} vote mode`);
      await shoot(page, preset.id, '02-vote-reading');

      // ── THE FULLSCREEN INSPECTOR (Парламент v8, the owner's point 9): the RULES — both halves in words; the numbers,
      //    the vote's facts and the party's answer are the panel's (read above), never a plate here.
      await openZoomViewer(page);
      const zoom = page.locator('dialog.con-zoom[open]');
      await expect(zoom.locator('.card-zoom-stage .pcard').first(), 'the resolution on the stage').toHaveClass(CLIMATE_CLASS);
      await expectDossierIsRules(page, preset.id);
      const rules = zoom.locator('.con-zoom-rules').last();
      await expect.poll(() => wordsOf(rules), {message: 'the rules state both halves in words'}).toMatch(/производство тепла|heat production/i);
      await expect.poll(() => wordsOf(rules), {message: '…including the second half'}).toMatch(/3 шага|3 steps/i);
      await expect(zoom.locator('[data-rules-group="group:vote"]'), 'no vote block in the columns').toHaveCount(0);
      // The footer is verbs only: it stands whole inside the scene's fixed actions band and clear of the card.
      await expectInspectorFooterWhole(page, `${preset.id} climate inspector`);
      await shoot(page, preset.id, '03-fullscreen');
      await closeZoomViewer(page);
      await press(page, 'Escape', 900);
    });

    test(`the enactment: the take stands INSIDE the stage, the cards reach the hand, the phase waits (${preset.id})`, async ({page, request}) => {
      test.setTimeout(300_000);
      // The fixture resumes ON the take — a prompt that owns the screen, so the
      // driver waits for quiet instead of walking to a board home the player
      // never lands on.
      const {playerId} = await bootFixtureSeats(page, request, 'parliament-climate-enact', {query: preset.query, landing: 'prompt'});
      const before = await wireOf(request, playerId);
      expect(before.thisPlayer.heatProduction, 'the raise already landed (4 + influence 2)').toBe(6);
      expect(before.thisPlayer.megacreditProduction, 'the ruling Greens answered it').toBeGreaterThanOrEqual(2);
      // The seat bought cards during the start flow, so the hand is not empty —
      // what matters is that the DRAWN pair is not in it yet.
      const handBefore = before.thisPlayer.cardsInHandNbr;

      // ── The mandatory PLATE names the resolution and A walks into the
      //    Parliament — unless the resume already landed the player inside the
      //    flow they never left, which is what this fixture models.
      if (await parliament(page).count() === 0) {
        expect(await openMandatoryAnnounce(page), 'the take is announced, never auto-opened').toBe(true);
        await settle(page, {timeoutMs: 20_000});
      }
      await expect(parliament(page), 'the Parliament hosts it — never a second workspace over it').toHaveCount(1, {timeout: 20_000});

      // ── THE TAKE IS EMBEDDED: one instance, inside the stage's own zone.
      const take = page.locator('.con-extdraw');
      await expect(take, 'the premium take surface is on screen').toHaveCount(1, {timeout: 20_000});
      await expect(take, '…host-agnostic: no plate of its own').toHaveClass(/con-extdraw--embedded/);
      await expect(page.locator('.con-extdraw .con-wshead'), 'the crumb belongs to the host').toHaveCount(0);
      await expect.poll(() => page.locator('.con-parl [data-embed-slot="parliament-stage"] .con-extdraw').count(), {message: 'the surface stands in the enactment stage\'s own zone'}).toBe(1);
      await expect.poll(async () => (await crumbText(page)).toUpperCase(), {message: 'one continuous crumb'}).toMatch(/ПАРЛАМЕНТ|PARLIAMENT/);
      await expect.poll(async () => (await crumbText(page)).toUpperCase(), {message: 'its tail is the take'}).toMatch(/ПОЛУЧЕНИЕ|INTAKE/);
      // The SOURCE is the resolution — its own face, not a project card.
      await expect(page.locator('.con-extdraw__source .pcard').first(), 'the source dock draws the resolution').toHaveClass(CLIMATE_CLASS);
      await expect(page.locator('.con-extdraw .con-cards__slot'), 'two cards were drawn (production 6 / 3)').toHaveCount(2);
      // ── …and the HOST STAYS LIT. An embedded step is not a band surface: it
      //    must not claim the shared dim (it once did — the root kept its
      //    `data-motion-surface` id and the whole Parliament, the take
      //    included, went dark for the entire draw).
      await expect.poll(() => page.locator('.con-extdraw').getAttribute('data-motion-surface'), {message: 'the embedded take strips its motion-surface id'}).toBeNull();
      expect(await shadeOn(page), 'the embedded take dims nothing — not its host, not itself').toBe(false);
      await expectFits(page, `${preset.id} enactment take`);
      await shoot(page, preset.id, '10-enact-take');

      // ── X inspects and comes back with the batch untouched.
      await openZoomViewer(page);
      await expect(page.locator('dialog.con-zoom[open]')).toHaveCount(1, {timeout: 10_000});
      await shoot(page, preset.id, '11-enact-inspect');
      await closeZoomViewer(page);
      // The close is a flight: the row is measured again on the way back, so the
      // claim is polled (a one-shot count can land inside the handoff frame).
      await expect.poll(() => page.locator('.con-extdraw .con-cards__slot').count(), {timeout: 20_000, intervals: [150]})
        .toBe(2);
      expect((await wireOf(request, playerId)).thisPlayer.cardsInHandNbr, 'and took nothing').toBe(handBefore);

      // ── A takes one, the row keeps its layout (a ghost seat), the phase still waits.
      //    The take is a FLIGHT into the hand, witnessed by a probe armed BEFORE
      //    the press (see `armTakeProbe`).
      expect(await page.evaluate(() => document.fonts.check('1em "Russo One"')),
        'the HUD display face was warmed at boot — never loaded mid-flight').toBe(true);
      const taken = await page.locator('.con-extdraw .con-cards__slot--focused').getAttribute('data-extdraw-slot');
      expect(taken, 'a focused card to take').not.toBeNull();
      const takeProbe = await armTakeProbe(page, taken as string);
      // ACT → VERIFY on the surface's OWN gate (`data-flow`): the take answers A only while `ready` — the zoom's close is
      // a flight that re-poses the row, and an A in that window is swallowed by design (CI 2026-11-01: «the take press
      // never landed», the server's hand flat for 20 s). Stand on `ready`, then a press counts only once the flow LEFT
      // it (`sending`) or the row lost the card — a retry happens only while the same take still stands ready.
      // …AND THE SERVER is the witness that ends the retries (CI 2026-11-10, run 42841378154: the row read 0, both
      // cards gone). On a starved 4K frame the take's flight outlasts the 1.6 s settle: the answer is back, the flow
      // is `ready` again for the NEXT card and the taken one still stands in the row until its flight lands — the
      // client-side witness read «not landed» and the retry's A took the second card. A press counts once the
      // server's hand grew; only a take the server never saw is pressed again.
      const takeSurface = page.locator('.con-extdraw');
      await expect(takeSurface, 'the take is ready for A').toHaveAttribute('data-flow', 'ready', {timeout: 20_000});
      expect(await pressUntil(page, 'Enter', async () =>
        (await wireOf(request, playerId)).thisPlayer.cardsInHandNbr > handBefore ||
        await takeSurface.getAttribute('data-flow').catch(() => null) !== 'ready' ||
        await page.locator('.con-extdraw .con-cards__slot').count() < 2, {tries: 3, settleMs: 1600}), 'A took the card').toBe(true);
      expect((await wireOf(request, playerId)).thisPlayer.cardsInHandNbr, 'ONE press took ONE card — never the retry\'s second')
        .toBeLessThanOrEqual(handBefore + 1);
      await settle(page, {timeoutMs: 20_000});
      await expect.poll(async () => (await wireOf(request, playerId)).thisPlayer.cardsInHandNbr, {timeout: 20_000})
        .toBeGreaterThanOrEqual(handBefore + 1);
      await expect(page.locator('.con-extdraw .con-cards__slot'), 'the taken card left the row — no ghost seat (Э5)').toHaveCount(1, {timeout: 10_000});
      await expect.poll(() => page.locator('.con-handdelivery-layer .con-deal-proxy:visible').count(), {timeout: 15_000})
        .toBe(0);
      const flight = await readTakeProbe(page, takeProbe);
      const why = `samples=${flight.samples.length} totals=${flight.totals.join('→')} shade=${flight.shade}` +
        ` first=${JSON.stringify(flight.samples[0])} last=${JSON.stringify(flight.samples[flight.samples.length - 1])}` +
        ` longTasks=[${flight.longTasks.join(' ')}]`;
      console.log(`[climate take · ${preset.id}] ${why}`);
      // It FLEW: the proxy was seen in the air and travelled to the dock (a
      // card that materialized in the hand would leave no samples at all). The recording holds DISTINCT poses, never
      // frames — «seen in the air» is «ever», and the travel below is what tells a flight from a teleport.
      expect(flight.samples.length, `the take is a flight, never a teleport (${why})`).toBeGreaterThan(0);
      const first = flight.samples[0];
      const last = flight.samples[flight.samples.length - 1];
      expect(Math.hypot(last.p.x - first.p.x, last.p.y - first.p.y), `…from its seat down to the dock (${why})`)
        .toBeGreaterThan(preset.viewport.height * 0.2);
      // …and LANDED on the card's own body in the fan — the handoff frame,
      // where the real body is revealed under the proxy (never beside it).
      expect(last.b, `the taken card has a body in the dock (${why})`).not.toBeNull();
      const body = last.b as {x: number, y: number, s: number};
      expect(Math.hypot(last.p.x - body.x, last.p.y - body.y), `the proxy lands ON its body (${why})`).toBeLessThanOrEqual(2);
      expect(Math.abs(last.p.s - body.s) / body.s, `…at the body's own scale (${why})`).toBeLessThanOrEqual(0.02);
      // The dock's «КАРТЫ» counter ticks ONCE, on the physical landing — the
      // card is in flight from the press but in the hand only from the
      // answer, and that gap once read as «−1» then «+2».
      const counts = flight.totals.map(Number);
      expect(Math.min(...counts), `the counter never dips under the starting count (${why})`).toBeGreaterThanOrEqual(counts[0]);
      expect(counts[counts.length - 1], `…and ends one card up (${why})`).toBe(counts[0] + 1);
      expect(flight.shade, `the shared dim stayed off through the whole take (${why})`).toBe(0);

      // ── …and the rest: the political phase moves on only when the take is done.
      // The same law for the last card: once the server holds both, a retry would land on whatever comes next.
      await pressUntil(page, 'Enter', async () =>
        (await wireOf(request, playerId)).thisPlayer.cardsInHandNbr >= handBefore + 2 ||
        await page.locator('.con-extdraw').count() === 0, {tries: 6, settleMs: 1600});
      await settle(page, {timeoutMs: 25_000});
      const after = await wireOf(request, playerId);
      expect(after.thisPlayer.cardsInHandNbr, 'both drawn cards reached the hand').toBe(handBefore + 2);
      await shoot(page, preset.id, '12-enact-done');
    });

    test(`a BIG draw shows every card at a readable size, nothing trimmed (${preset.id})`, async ({page, request}) => {
      test.setTimeout(300_000);
      const {playerId} = await bootFixtureSeats(page, request, 'parliament-climate-big', {query: preset.query, landing: 'prompt'});
      expect((await wireOf(request, playerId)).thisPlayer.heatProduction, '17 + influence 2').toBe(19);
      if (await parliament(page).count() === 0) {
        expect(await openMandatoryAnnounce(page)).toBe(true);
        await settle(page, {timeoutMs: 20_000});
      }
      await expect(page.locator('.con-extdraw'), 'the take stands').toHaveCount(1, {timeout: 20_000});
      await expect(page.locator('.con-extdraw .con-cards__slot'), '19 / 3 = SIX cards, none trimmed to fit').toHaveCount(6, {timeout: 20_000});
      await settle(page, {timeoutMs: 20_000});
      // Every card is a READABLE object: a real face, and no slot smaller than a
      // fifth of the stage zone's height (the fit engine wraps, it never drops).
      const verdict = await readSettled(page, () => bigDrawVerdict(page), {message: 'the big draw\'s slots'});
      expect(verdict.faces, `every slot draws a real card face (${JSON.stringify(verdict)})`).toBe(6);
      expect(verdict.overflow, `no card is cut by the stage zone (${JSON.stringify(verdict)})`).toBe(0);
      expect(verdict.minH, `no card is shrunk below a readable size (${JSON.stringify(verdict)})`)
        .toBeGreaterThan(verdict.zoneH / 5);
      await expectFits(page, `${preset.id} big draw`);
      await shoot(page, preset.id, '13-enact-big-draw');
    });

    test(`after the phase: the enacted research stands in the government, its recorded result is the rail's — the live beats are the sitting's (${preset.id})`, async ({page, request}) => {
      test.setTimeout(180_000);
      const {playerId} = await bootFixtureSeats(page, request, 'parliament-climate-recap', {query: preset.query});
      const wire = await wireOf(request, playerId);
      expect(wire.game.parliament.enacted?.resolution).toBe(CLIMATE_ID);
      const outcomes = wire.game.parliament.lastPhase?.outcomes ?? [];
      const raise = outcomes.find((o) => o.player === wire.thisPlayer.color && o.step === 'heat-production');
      const draw = outcomes.find((o) => o.player === wire.thisPlayer.color && o.step === 'draw');
      expect(raise, 'the server recorded the raise').toMatchObject({kind: 'production'});
      expect(draw, 'and the draw it was divided into').toMatchObject({kind: 'cards'});
      expect(draw?.total, 'with the total the division stood on').toBeDefined();
      // Э3 retired the results scene: the phase plays LIVE as the sitting — the enactment beat carries the card
      // into the government and the reward wave flies the result into the rail (asserted in
      // `console-parliament-sitting-reward.spec.ts`, photographed by `console-parliament-gallery.spec.ts`).
      // After the phase the Parliament opens on the OVERVIEW with the law already standing.
      await openParliament(page);
      await expect(page.locator('.con-parl__stage[data-parl-stage="recap"]'), 'no results scene').toHaveCount(0);
      await expect(page.locator('[data-parl-gov] .con-parl__gov-card .pcard'), 'the enacted card stands in the government').toHaveCount(1);
      await expect.poll(async () => (await crumbText(page)).toUpperCase(), {message: 'the overview names itself'}).toContain('ОБЗОР');
      await expectFits(page, `${preset.id} after the phase`);
      await shoot(page, preset.id, '20-after-phase');
    });
  });
}

test.describe('Climate Research · the Polygon stand', () => {
  test.use({viewport: {width: 1920, height: 1080}});

  test('the sequential family reads on the stand: the chain, the party answer and the catalog entry', async ({page}) => {
    test.setTimeout(240_000);
    await page.goto('/?resolutionsPlayground&consoleProfile=auto');
    await expect(page.locator('[data-resolutions-playground]')).toHaveCount(1, {timeout: 30_000});
    // ▶ …: RX05, addressed BY CODE — the catalog grows, the code does not move.
    const onRx05 = await pressUntil(page, 'ArrowRight',
      async () => await page.locator('[data-rxpg-catalog] .con-rxpg__slot--cursor[data-rxpg-code="RX05"]').count() > 0,
      {tries: 10, settleMs: 350});
    expect(onRx05, 'the catalog cursor reaches RX05').toBe(true);
    const slot = page.locator('[data-rxpg-catalog] .con-rxpg__slot[data-rxpg-code="RX05"]');
    await expect(slot.locator('.pcard')).toHaveClass(/pcard--resolution-art/);
    await expect(slot.locator('.pcard__mech .pcard-prod'), 'both rows read production').toHaveCount(2);
    await shoot(page, 'polygon', '30-catalog');
    // RB → the face at the three sizes + the inspector's columns; RB again → the scenario section.
    await press(page, 'BracketRight', 700);
    await press(page, 'BracketRight', 700);

    // ── The family's opening scenario: heat production 4 → 6 → 2 cards.
    await expect(page.locator('[data-rxpg-scenario="seq-4-to-6"]'), 'the family opens on «4 → 6 — two cards»')
      .toHaveClass(/con-rxpg__scenario--active/, {timeout: 15_000});
    const readings = await readingsIn(page, '[data-rxpg-yield]');
    expect(readings.some((r) => r.before === '4' && r.after === '6' && r.amount === '2'),
      `the chained reading is drawn, got ${JSON.stringify(readings)}`).toBe(true);
    await expect(page.locator('[data-rxpg-reaction]'), 'the ruling party answers beside it').not.toHaveCount(0);
    await shoot(page, 'polygon', '31-stand');
  });
});
