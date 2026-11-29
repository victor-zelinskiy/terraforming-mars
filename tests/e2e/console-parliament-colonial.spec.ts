import {test, expect, Page, APIRequestContext} from './consoleTest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {bootFixtureSeats, crumbText, fetchPlayerModel, openMandatoryAnnounce, press, pressUntil, settle} from './consoleStart';
import {
  answerAsksAs, armLeakWitness, closeSitting, closeSittingAs, enterSittingByPass, expectParliamentFits, sittingStage, strandedReports,
  waitSittingAtRest,
} from './parliamentDrive';
import {readSettled} from './settledRead';
import {armWitness, pageNow, witnessOf} from './witness';

/**
 * COLONIAL AFFAIRS (Turmoil Redux, RX07) — «gain all your colony bonuses 2 times +
 * 1/2 influence»: the first resolution with a PLAN OF STEPS PER PLAYER, the first
 * whose reward stage reads a LEDGER (a row per tile, ×k) as its BODY, the first
 * whose chips leave the LEDGER'S ROWS, and the first to host the hand's DISCARD as
 * a step of the sitting. ONE e2e, the whole reward stage on one profile (the
 * owner's budget: one new e2e per new mechanic, a few frames of the NEW):
 *
 *   ① the LEDGER is the body: the resolution stands as the hero on the left, a
 *     row per tile (Luna · Titan · Miranda · Pluto) with «× 3» and the multiplier
 *     read from the influence — before anything flies;
 *   ② the WAVE leaves the ROW: Luna's chips are born on the row's printed bonus
 *     cell, the row is the one marked while they fly, the M€ counter ticks on the
 *     TOUCHDOWN (never before), the row reads «получено» only after it;
 *   ③ the delta chip on the M€ row lands OFF the digits and INSIDE the row (the
 *     delta-chip anchor law);
 *   ④ the DISTRIBUTION (Titan's floaters over two holders) opens INSIDE the
 *     sitting's zone — the ledger yields to it, the crumb says «РАСКЛАДКА»;
 *   ⑤ the TAKE of THREE (Miranda's «draw 1 card» ×3 — ONE intake of k) inside the
 *     sitting — «ПОЛУЧЕНИЕ», the embedded take, no plate of its own;
 *   ⑥ the TAKE of ONE (Pluto's first draw — a pair is never merged with the next);
 *   ⑦ the DISCARD — the HAND stands as a step INSIDE the sitting's zone, in its
 *     discard mode, the crumb «ПАРЛАМЕНТ › ЗАСЕДАНИЕ › СБРОС», the header names
 *     Pluto and «1 из 3», B is «Свернуть» (never a close), A discards the focused
 *     card — the card leaves for the pile, the hand pops, the next take stands;
 *   ⑧ the RESULTS group blue's payouts by tile; the band never moved, the body
 *     never stood empty, nothing stranded, the ledger read every row received.
 *
 * Fixture: `parliament-colonial-assembly` (blue: Luna + Titan (Atmo Collectors,
 * Jovian Lanterns) + Miranda + Pluto, Agenda step 4 → influence 3 → k = 3; red:
 * Luna, k = 2). Screenshots under screenshots/parliament-colonial/.
 */
const OUT_ROOT = path.resolve('screenshots', 'parliament-colonial');
const PRESET = {id: 'standard-1080', viewport: {width: 1920, height: 1080}, query: '&consoleProfile=auto'} as const;
const STAGE = '.con-parl [data-embed-slot="parliament-stage"]';
const LEDGER = '.con-parl [data-sit-ledger]';

async function shoot(page: Page, name: string): Promise<void> {
  const dir = path.join(OUT_ROOT, PRESET.id);
  fs.mkdirSync(dir, {recursive: true});
  await page.screenshot({path: path.join(dir, `${name}.png`)});
}

type Outcome = {player: string, step: string, kind: string, amount?: number, colony?: string, multiplier?: number, card?: string, cards?: Array<{card: string, amount: number}>, reason?: string};
type Wire = {
  thisPlayer: {color: string, megacredits: number, tableau: Array<{name: string, resources?: number}>, cardsInHandNbr?: number},
  cardsInHand?: Array<{name: string}>,
  game: {generation: number, phase: string, parliament: {phase?: {step: string, outcomes?: Array<Outcome>}, lastPhase?: {outcomes?: Array<Outcome>}}},
  waitingFor?: {type?: string, discardPrompt?: unknown, externalDrawPrompt?: unknown, cardResourceDistributionPrompt?: unknown},
};
const wireOf = async (request: APIRequestContext, id: string): Promise<Wire> => await fetchPlayerModel(request, id) as unknown as Wire;

type Rect = {x: number, y: number, w: number, h: number};
type Sample = {
  /** The page's clock at the sample (the recording's `t`) and its place in the record — ORDER is judged on `i`. */
  t: number;
  i: number;
  stage: string;
  step: string;
  crumb: string;
  /** The ledger pane is on screen (laid out and visible). */
  ledgerShown: boolean;
  k: string;
  rows: Record<string, {state: string, active: boolean}>;
  lunaCell: Rect | undefined;
  /** What stands in the stage's zone right now. */
  zone: {task: boolean, extdraw: boolean, hand: boolean, handDiscard: boolean};
  chips: Array<{id: string, x: number, y: number, res: string, text: string}>;
  mc: string;
  /** The M€ row's delta chip against the law: its box, the digits' ink, the row's frame (px² of overlap / outside). */
  mcDelta: {overDigits: number, outsideRow: number} | undefined;
  bandH: number;
  /** The section itself is painted (laid out, displayed, not `visibility: hidden`) — the frame the body is judged in. */
  sectionShown: boolean;
  /**
   * The section STANDS (laid out — not folded away, not a warm mount) and is NOT painted, outside its entrance pose (the
   * cursor's entry gate — `data-cursor-pending="entry"` — marks the materialize for its whole length): a sitting gone
   * blank on screen. Never counted as an empty body, so it is a claim of its own.
   */
  sectionVeiled: boolean;
  bodyEmpty: boolean;
  hero: boolean;
};
type Probe = {samples: Array<Sample>};
type Seen = Omit<Sample, 't' | 'i'>;
const PROBE = 'parliament-colonial';

/**
 * THE PROBE — a RECORDING (FLAKE ZERO — `armWitness`, armed BEFORE the gate is answered): the reader returns what stands
 * now, every change is kept with the page's time. The claims are about ORDER (the counter never ticks before the chips
 * are in the air) and about what a FRAME shows (the body never empty, the delta chip never over the digits), so the
 * record is `settled` — the state a task leaves, the state a frame can paint.
 */
async function armProbe(page: Page): Promise<void> {
  await armWitness<Seen, {stage: string, ledger: string}>(page, PROBE, ({stage, ledger}) => {
    const rectOf = (el: Element | null): Rect | undefined => {
      if (el === null) {
        return undefined;
      }
      const r = el.getBoundingClientRect();
      return r.width < 2 ? undefined : {x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height)};
    };
    const visible = (el: Element | null): boolean => {
      if (el === null) {
        return false;
      }
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) {
        return false;
      }
      for (let n: Element | null = el; n !== null && n !== document.body; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) {
          return false;
        }
      }
      return true;
    };
    const overlap = (a: DOMRect, b: DOMRect): number =>
      Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    const ledgerEl = document.querySelector<HTMLElement>(ledger);
    const rows: Record<string, {state: string, active: boolean}> = {};
    for (const row of Array.from(document.querySelectorAll<HTMLElement>(`${ledger} [data-colony-row]`))) {
      rows[row.dataset.colonyRow ?? ''] = {state: row.dataset.colonyRowState ?? '', active: row.hasAttribute('data-colony-row-active')};
    }
    const chips = Array.from(document.querySelectorAll<HTMLElement>('.con-transfer__chip')).filter((el) => el.style.transform !== '').map((el) => {
      const r = el.getBoundingClientRect();
      const icon = el.querySelector<HTMLElement>('.con-transfer__icon');
      // A M€ chip draws its coin without the resource sprite — the reward probe's own reading (no icon = megacredits).
      const res = icon === null ? 'megacredits' : (Array.from(icon.classList).find((c) => c.startsWith('resource_icon--')) ?? '').replace('resource_icon--', '');
      return {id: el.dataset.transferId ?? '?', x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), res, text: el.textContent?.trim() ?? ''};
    });
    const mcRow = document.querySelector<HTMLElement>('.con-res__row--megacredits');
    const digits = mcRow?.querySelector<HTMLElement>('.con-res__digits') ?? null;
    const delta = mcRow?.querySelector<HTMLElement>('.delta-chip') ?? null;
    let mcDelta: {overDigits: number, outsideRow: number} | undefined;
    if (mcRow !== null && mcRow !== undefined && digits !== null && delta !== null) {
      const range = document.createRange();
      range.selectNodeContents(digits.firstChild ?? digits);
      const ink = range.getBoundingClientRect();
      const chip = delta.getBoundingClientRect();
      const row = mcRow.getBoundingClientRect();
      mcDelta = {overDigits: Math.round(overlap(chip, ink)), outsideRow: Math.round(chip.width * chip.height - overlap(chip, row))};
    }
    const heads = Array.from(document.querySelectorAll<HTMLElement>('.con-wshead')).filter((el) => el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden');
    const head = heads[heads.length - 1];
    const painted = (el: Element): boolean => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
    };
    // THE BODY IS JUDGED INSIDE A SECTION ON SCREEN. `visibility` is INHERITED: a section in its own entrance pose — the
    // workspace family's materialize (`surfaceEnterHook`: `autoAlpha: 0`, written inline on `.con-parl` before the first
    // tick) — reads every member of its body hidden although nothing of the body went. ⑦′'s way back IS such an entrance
    // (the park takes the frame off the stack, the section leaves; the restore mounts a fresh one), and the probe counted
    // that one pose as «the body stood empty» (CI, the one-owner branch: «Expected 0, Received 1», 3 of 3). A whole
    // surface not yet painted is not a body emptied inside a sitting on screen — the state, read in the bottle:
    // `tests/client/bottle/replaySittingRestoreBody.bottle.ts`.
    const section = document.querySelector('.con-parl');
    const sectionShown = section !== null && painted(section);
    // …AND ONLY THE ENTRANCE MAY VEIL IT: a section laid out on screen, not a warm mount, with no entry gate on it, that
    // is still not painted is a sitting gone blank — the one thing judging the body only inside a painted section could
    // otherwise let through.
    const laidOut = (el: Element): boolean => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) {
        return false;
      }
      for (let n: Element | null = el; n !== null; n = n.parentElement) {
        if (getComputedStyle(n).display === 'none') {
          return false;
        }
      }
      return true;
    };
    const sectionVeiled = section !== null && !sectionShown && laidOut(section) && !section.classList.contains('con-parl--warm') &&
      section.closest('[data-cursor-pending="entry"]') === null;
    const body = document.querySelector<HTMLElement>('.con-parl__bodyzone');
    const bodyEmpty = sectionShown && body !== null && !Array.from(body.children).some(painted);
    return {
      stage: document.querySelector('.con-parl')?.getAttribute('data-sitting-stage') ?? '',
      step: document.querySelector('.con-sit')?.getAttribute('data-sit-step') ?? '',
      crumb: head === undefined ? '' : (head.textContent ?? '').replace(/\s+/g, ' ').trim(),
      ledgerShown: visible(ledgerEl),
      k: ledgerEl?.querySelector('[data-colony-ledger]')?.getAttribute('data-colony-ledger-multiplier') ?? '',
      rows,
      lunaCell: rectOf(document.querySelector(`${ledger} [data-colony-row="Luna"] [data-colony-bonus]`)),
      zone: {
        task: document.querySelector(`${stage} .con-task`) !== null,
        extdraw: document.querySelector(`${stage} .con-extdraw`) !== null,
        hand: document.querySelector(`${stage} .con-hand`) !== null,
        handDiscard: document.querySelector(`${stage} .con-hand.con-hand--discard`) !== null,
      },
      chips,
      mc: digits?.textContent?.trim() ?? '',
      mcDelta,
      bandH: Math.round(document.querySelector('.con-band')?.getBoundingClientRect().height ?? 0),
      sectionShown,
      sectionVeiled,
      bodyEmpty,
      hero: document.querySelector('[data-parl-sit-hero] .con-parl__gov-card .pcard') !== null,
    };
  }, {args: {stage: STAGE, ledger: LEDGER}, settled: true, max: 40_000});
}

/** The record, in order: each sample with the page's time (`t`) and its place in the record (`i`). */
const readProbe = async (page: Page): Promise<Probe> =>
  ({samples: (await witnessOf<Seen>(page, PROBE).samples()).map((s, i) => ({...s.v, t: s.t, i}))});

test.describe(`Colonial Affairs · ${PRESET.id}`, () => {
  test.use({viewport: PRESET.viewport});

  test('the ledger is the body; the wave leaves the rows; the layout, the pick, the take and the DISCARD stand inside the sitting in turn; the results by tile', async ({page, request}) => {
    test.setTimeout(600_000);
    // The table stands ONE PASS before its sitting (the soft gates): the viewer's own pass carries the chain — the
    // enactment's beats, then the REWARD page — and the walk turns its pages by itself.
    const {playerId, seats} = await bootFixtureSeats(page, request, 'parliament-colonial-assembly', {query: PRESET.query});
    const red = seats[1];
    await armLeakWitness(page);
    const before = await wireOf(request, playerId);
    await enterSittingByPass(page, request, playerId);
    // Armed once the sitting is up: the pass paid the production phase first, and its M€ tick is not the ledger's.
    await armProbe(page);

    // ── ① THE LEDGER IS THE BODY of the reward stage — the hero on the left, a row per tile, × 3.
    await expect(page.locator(`${LEDGER} [data-colony-ledger]`), 'the ledger stands in the stage').toBeVisible({timeout: 60_000});
    await expect(page.locator('[data-parl-sit-hero] .con-parl__gov-card .pcard'), 'the resolution is the hero on the left').toHaveClass(/rdx-unity-colonial-affairs/);
    await expect(page.locator(`${LEDGER} [data-colony-row]`)).toHaveCount(4);
    expect(await page.locator(`${LEDGER} [data-colony-row]`).evaluateAll((els) => els.map((el) => el.getAttribute('data-colony-row'))),
      'the rows are the table\'s tiles, in the table\'s order').toEqual(['Luna', 'Titan', 'Miranda', 'Pluto']);
    await expect(page.locator(`${LEDGER} [data-colony-ledger]`)).toHaveAttribute('data-colony-ledger-multiplier', '3');
    await expect(page.locator(`${LEDGER} [data-colony-row="Luna"] [data-colony-row-times]`)).toHaveText(/3/);
    await expect(page.locator(`${LEDGER} [data-colony-ledger-none]`), 'never «no colonies» here').toHaveCount(0);
    await expect.poll(() => crumbText(page), {message: 'the crumb: the sitting, its reward stage', timeout: 10_000}).toMatch(/заседание|sitting/i);
    await shoot(page, '01-ledger');

    // ── ② THE WAVE LEAVES THE ROW — Luna pays 6 M€: the chips are born on the row's bonus cell, the row is
    // marked while they fly, the M€ counter ticks on the touchdown, the row reads «получено» after it.
    await expect.poll(async () => (await readProbe(page)).samples.some((s) => s.rows.Luna?.state === 'received'), {timeout: 40_000, message: 'Luna\'s row received its payout'}).toBe(true);
    let probe = await readProbe(page);
    const mcChips = probe.samples.flatMap((s) => s.chips.filter((c) => c.res === 'megacredits').map((c) => ({...c, t: s.t, i: s.i, lunaActive: s.rows.Luna?.active === true, cell: s.lunaCell})));
    if (mcChips.length === 0) {
      // Name the state the flight was missed IN: every chip the probe ever saw, the ledger's trail, the console's own readiness facts.
      const ready = await page.evaluate(() => {
        const w = window as unknown as {__conReady?: () => unknown};
        return typeof w.__conReady === 'function' ? w.__conReady() : undefined;
      });
      const diag = {chips: probe.samples.flatMap((s) => s.chips).slice(0, 12), samples: probe.samples.length, ready: JSON.stringify(ready ?? null).slice(0, 2500)};
      throw new Error(`the M€ chips never flew: ${JSON.stringify(diag)}`);
    }
    const firstMc = mcChips[0];
    expect(firstMc.lunaActive, 'Luna\'s row is the one marked while its chips fly').toBe(true);
    expect(firstMc.cell, 'the row\'s bonus cell is on screen at the birth').not.toBe(undefined);
    if (firstMc.cell !== undefined) {
      const rem = 20;
      expect(Math.abs(firstMc.x - (firstMc.cell.x + firstMc.cell.w / 2)) <= 3 * rem && Math.abs(firstMc.y - (firstMc.cell.y + firstMc.cell.h / 2)) <= 2 * rem,
        `the first chip is born on Luna's bonus cell (chip ${firstMc.x.toFixed(0)},${firstMc.y.toFixed(0)} vs cell ${JSON.stringify(firstMc.cell)})`).toBe(true);
    }
    // The rail paints «committed − held» until the touchdown: the baseline is what the rail showed as the first chip was
    // born (the pass paid the production phase before the sitting — that income is not the ledger's tick). ORDER is read
    // off the record's own order (`i`) — the page's clock is a millisecond one, and two samples may share a millisecond.
    const mcBase = [...probe.samples].reverse().find((s) => s.i < firstMc.i && s.mc !== '')?.mc ?? '';
    const tickSample = probe.samples.find((s) => s.i >= firstMc.i && s.mc !== mcBase && s.mc !== '');
    const earlier = probe.samples.filter((s) => s.i < firstMc.i && s.mc !== '');
    test.info().annotations.push({type: 'mc before the ledger', description: [...new Set(earlier.map((s) => s.mc))].join(' → ')});
    expect(tickSample, 'the M€ counter ticked').not.toBe(undefined);
    expect(tickSample!.i, `the tick (${tickSample!.mc}) came with the touchdown, never before the chips were in the air (tick ${tickSample!.t.toFixed(0)} vs first chip ${firstMc.t.toFixed(0)})`).toBeGreaterThan(firstMc.i);
    const receivedSample = probe.samples.find((s) => s.rows.Luna?.state === 'received');
    expect(receivedSample!.t, 'the row reads «получено» on the touchdown, never on the record\'s arrival').toBeGreaterThanOrEqual(tickSample!.t - 40);
    // A chip still on screen once the row reads «получено» is ABSORBING at the rail (the touchdown's own tail), never still crossing the stage.
    // The rail's width at rest (mid-sitting: a blocking hold of the reward page legitimately stands — no settle).
    const railX = await readSettled(page, () => page.locator('.con-res').boundingBox().then((b) => Math.round(b?.width ?? 320)),
      {settle: false, message: 'the player rail\'s width'});
    const strays = probe.samples.filter((s) => s.rows.Luna?.state === 'received').flatMap((s) => s.chips.filter((c) => c.res === 'megacredits' && c.x > railX + 40));
    expect(strays, 'no M€ chip is still crossing the stage once the row reads received').toEqual([]);
    // ── ③ THE DELTA CHIP ON THE M€ ROW obeys the anchor law in every sample it was seen in.
    // The LEDGER's own chip — from its first token on (the pass ran the production phase first: the income's chip on the
    // same row belongs to the generation scene and to its own guard, `console-delta-chip-anchor`).
    const deltas = probe.samples.filter((s) => s.i >= firstMc.i).map((s) => s.mcDelta).filter((d): d is NonNullable<Sample['mcDelta']> => d !== undefined);
    const worst = (key: 'overDigits' | 'outsideRow') => deltas.reduce((m, d) => Math.max(m, d[key]), 0);
    expect(deltas.length, 'the M€ row showed its delta chip').toBeGreaterThan(0);
    expect(deltas.every((d) => d.overDigits <= 1), `the delta chip never covered the digits (worst ${worst('overDigits')} px)`).toBe(true);
    expect(deltas.every((d) => d.outsideRow <= 1), `the delta chip stayed inside the row (worst ${worst('outsideRow')} px)`).toBe(true);
    await shoot(page, '02-luna-received');

    // ── ④ THE DISTRIBUTION — Titan's three floaters over two holders, INSIDE the sitting: the ledger yields, «РАСКЛАДКА».
    await expect(page.locator(`${STAGE} .con-task`), 'the layout stands inside the sitting').toHaveCount(1, {timeout: 40_000});
    await expect(page.locator(`${STAGE} [data-spread-blocked]`), 'opens with everything still to place').toHaveCount(1, {timeout: 20_000});
    await expect(page.locator(LEDGER), 'the ledger yielded the zone to the step').toBeHidden();
    await expect(page.locator('[data-parl-sit-hero] .con-parl__gov-card .pcard'), 'the hero stays').toHaveCount(1);
    await expect.poll(() => crumbText(page), {message: 'the crumb\'s tail names the layout', timeout: 10_000}).toMatch(/раскладка|distribution/i);
    await expectParliamentFits(page, `${PRESET.id} layout`);
    await shoot(page, '03-layout');
    await press(page, 'KeyE', 500);
    await press(page, 'KeyE', 500);
    await press(page, 'ArrowRight', 500);
    await press(page, 'Period', 700);
    await expect(page.locator(`${STAGE} [data-spread-ready]`)).toHaveCount(1);
    await press(page, 'Enter', 1200);
    const titanPaid = async () => (await wireOf(request, playerId)).game.parliament.phase?.outcomes?.some((o) => o.player === before.thisPlayer.color && o.colony === 'Titan' && o.kind === 'cardResource') === true;
    await expect.poll(titanPaid, {timeout: 30_000, message: 'Titan\'s record carries the layout'}).toBe(true);

    // ── ⑤ THE TAKE OF THREE — Miranda's «draw 1 card» ×3 is ONE intake of k: the embedded take inside the sitting, «ПОЛУЧЕНИЕ».
    await expect(page.locator(`${STAGE} .con-extdraw`), 'the take stands inside the sitting').toHaveCount(1, {timeout: 40_000});
    await expect(page.locator(`${STAGE} .con-extdraw`), 'host-agnostic: no plate of its own').toHaveClass(/con-extdraw--embedded/);
    await expect(page.locator(`${STAGE} .con-extdraw .con-cards__slot`), 'three cards were drawn at once').toHaveCount(3, {timeout: 20_000});
    await expect(page.locator(LEDGER), 'the ledger yielded').toBeHidden();
    await expect.poll(() => crumbText(page), {message: 'the crumb\'s tail names the take', timeout: 10_000}).toMatch(/получение|intake/i);
    await waitSittingAtRest(page, 30_000);
    await shoot(page, '04-take-three');
    const plutoTakeStands = async () => {
      const wf = (await wireOf(request, playerId)).waitingFor;
      const intake = wf?.externalDrawPrompt as {count?: number} | undefined;
      return intake !== undefined && intake.count === 1;
    };
    expect(await pressUntil(page, 'Enter', plutoTakeStands, {tries: 6, settleMs: 1800}), 'A takes the three one by one — Pluto\'s first draw follows').toBe(true);

    // ── ⑥ THE TAKE OF ONE — Pluto's first draw: a pair is never merged with the next.
    await expect(page.locator(`${STAGE} .con-extdraw .con-cards__slot`), 'one card was drawn').toHaveCount(1, {timeout: 40_000});
    await expect.poll(() => crumbText(page), {timeout: 10_000}).toMatch(/получение|intake/i);
    await waitSittingAtRest(page, 30_000);
    await shoot(page, '05-take-one');
    // THE ZONE'S OVERFLOW, RECORDED FROM THE PRESS (`armWitness`): every change of the sitting's zone scrolling by more
    // than 2 px, with the CSS animations running in it then — so a clip is told apart as an ENTRY POSE (a chrome rising
    // on a transform) or a standing layout. A diagnosis for the annotation, never a claim.
    const zoneT0 = await pageNow(page);
    const zoneOverflow = await armWitness<string | null>(page, 'parliament-colonial-zone-overflow', () => {
      const zone = document.querySelector<HTMLElement>('.con-sit__zone');
      if (zone === null || zone.scrollHeight <= zone.clientHeight + 2) {
        return null;
      }
      const anims = zone.getAnimations({subtree: true}).filter((a) => a.playState === 'running')
        .map((a) => (a as CSSAnimation).animationName ?? 'waapi').join(',');
      return `${zone.scrollHeight}>${zone.clientHeight} [${anims}]`;
    });
    expect(await pressUntil(page, 'Enter', async () => (await wireOf(request, playerId)).waitingFor?.discardPrompt !== undefined, {tries: 4, settleMs: 1800}),
      'A takes the card — the server asks for the discard').toBe(true);

    // ── ⑦ THE DISCARD — the HAND stands as a step INSIDE the sitting's zone, in its discard mode.
    const hand = page.locator(`${STAGE} .con-hand.con-hand--embedded`);
    await expect(hand, 'the hand is a step of the sitting, in the stage\'s own zone').toHaveCount(1, {timeout: 60_000});
    await expect(hand, 'in its discard mode').toHaveClass(/con-hand--discard/);
    await expect(page.locator(`${STAGE} .con-hand .con-wshead`), 'host-agnostic: no head of its own').toHaveCount(0);
    await expect(page.locator(LEDGER), 'the ledger yielded').toBeHidden();
    await expect(page.locator('[data-parl-sit-hero] .con-parl__gov-card .pcard'), 'the hero stays through the discard').toHaveCount(1);
    await expect(page.locator('.con-hand__discard-src'), 'the header names the tile that demands it').toHaveText(/Плутон|Pluto/);
    await expect(page.locator('.con-hand__discard-seq'), '…and the pair\'s position').toHaveText(/1 из 3|1 of 3/);
    // The crumb and the bar republish a frame after the step stands — read through a poll, never once.
    await expect.poll(() => crumbText(page), {message: 'ONE continuous crumb: the workspace, the sitting, then the step', timeout: 10_000}).toMatch(/парламент|parliament/i);
    await expect.poll(() => crumbText(page), {timeout: 10_000}).toMatch(/заседание|sitting/i);
    await expect.poll(() => crumbText(page), {timeout: 10_000}).toMatch(/сброс|discarding/i);
    const barLabels = async () => (await page.locator('.con-cmdbar__label').allTextContents()).map((t) => t.trim()).join(' | ');
    await expect.poll(barLabels, {message: 'B is «Свернуть» past the commit, never a close', timeout: 10_000}).toMatch(/свернуть|minimi[sz]e/i);
    await expect.poll(barLabels, {timeout: 10_000}).not.toMatch(/закрыть|^close$/i);
    await shoot(page, '06-discard');
    try {
      await expectParliamentFits(page, `${PRESET.id} discard`);
      const zoneLog = (await zoneOverflow.stop()).filter((s) => s.v !== null).map((s) => `${Math.round(s.t - zoneT0)}ms ${s.v}`);
      test.info().annotations.push({type: 'zone-overflow', description: zoneLog.length === 0 ? 'none' : `${zoneLog.length}: ${zoneLog.slice(0, 6).join(' · ')}`});
      // The boxes at rest (inside the sitting's chain — no settle); a diagnosis, so a read that never stills says so.
      const rest = await readSettled(page, () => page.evaluate((stage) => {
        const box = (sel: string) => {
          const el = document.querySelector(sel);
          const r = el?.getBoundingClientRect();
          return r === undefined ? '-' : `${Math.round(r.top)}..${Math.round(r.bottom)}`;
        };
        const kids = Array.from(document.querySelector(`${stage} .con-hand__browse`)?.children ?? [])
          .map((c) => `${c.className.toString().split(' ')[0]}:${Math.round(c.getBoundingClientRect().height)}`).join(',');
        return `zone ${box('.con-sit__zone')} browse ${box(`${stage} .con-hand__browse`)} [${kids}]`;
      }, STAGE), {settle: false, message: 'the discard boxes'}).catch((e: Error) => `never still — ${e.message}`);
      test.info().annotations.push({type: 'discard-boxes', description: rest});
    } catch (error) {
      // Name the box the hand did not fit IN: the zone, the embed slot, the hand and every child of its frame.
      const boxes = await readSettled(page, () => page.evaluate((stage) => {
        const read = (el: Element | null, label: string) => {
          if (el === null) {
            return `${label}: -`;
          }
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return `${label}: ${Math.round(r.top)}..${Math.round(r.bottom)} h${Math.round(r.height)} sh${(el as HTMLElement).scrollHeight} ch${(el as HTMLElement).clientHeight} ${cs.display}/${cs.position}/${cs.overflowY}`;
        };
        const zone = document.querySelector('.con-sit__zone');
        const hand = document.querySelector(`${stage} .con-hand`);
        const frame = hand?.querySelector('.con-hand__frame') ?? null;
        return [read(zone, 'zone'), read(document.querySelector(stage), 'embed'), read(hand, 'hand'), read(frame, 'frame'),
          ...Array.from(frame?.children ?? []).map((c) => read(c, 'frame>' + c.className.split(' ')[0])),
          ...Array.from(frame?.querySelectorAll('.con-hand__browse, .con-hand__stagewrap, .con-cards__strip, .con-hand__album') ?? []).map((c) => read(c, c.className.split(' ')[0])),
          // What the browse layer holds beside the album — the row that does not fit is one of these.
          ...Array.from(frame?.querySelector('.con-hand__browse')?.children ?? []).map((c) => read(c, 'browse>' + c.className.toString().split(' ')[0]))].join('\n');
      }, STAGE), {settle: false, message: 'the hand boxes'}).catch((e: Error) => `never still — ${e.message}`);
      throw new Error(`${(error as Error).message}\n[hand boxes]\n${boxes}`);
    }
    const handBefore = (await wireOf(request, playerId)).cardsInHand?.length ?? -1;
    // The hand OPENS physically (dock → album, a named `hand-open` hold): A waits that scene out by design, so the press
    // is made once the album has settled.
    await settle(page, {timeoutMs: 15_000});
    await press(page, 'Enter', 600);
    await expect(page.locator('.con-discard-proxy'), 'the card physically leaves the hand for the pile').toHaveCount(1, {timeout: 15_000});
    await expect.poll(async () => (await wireOf(request, playerId)).cardsInHand?.length ?? -1, {timeout: 30_000}).toBe(handBefore - 1);
    // …the hand pops and the NEXT take (pair 2) stands in the same zone; the zone never stood empty.
    await expect(page.locator(`${STAGE} .con-extdraw`), 'the second pair\'s take stands inside the sitting').toHaveCount(1, {timeout: 60_000});
    await expect(page.locator(`${STAGE} .con-hand`), 'the hand step left').toHaveCount(0, {timeout: 30_000});
    probe = await readProbe(page);
    expect(probe.samples.some((s) => s.zone.handDiscard), 'the probe saw the hand in its discard mode inside the zone').toBe(true);
    expect(probe.samples.filter((s) => s.stage === 'reward' && s.step !== 'reading').every((s) => s.hero), 'the hero never left the stage').toBe(true);

    // ── ⑦′ THE WAY BACK LEADS TO THE ANSWER (the box's game 3011 — B1), on the SECOND pair (⑦ walked the first discard as
    // it first stood): A takes the pair's card, the hand stands again; B «Свернуть» on the hosted discard parks the
    // sitting WITH its step; the board offers «Вернуться к заседанию»; A brings the sitting back and the hand stands in
    // its stage again — a step is its host's, never the turn's (the viewer has passed) — and A discards there.
    await waitSittingAtRest(page, 30_000);
    expect(await pressUntil(page, 'Enter', async () => (await wireOf(request, playerId)).waitingFor?.discardPrompt !== undefined, {tries: 4, settleMs: 1800}),
      'A takes the second pair\'s card — the server asks for its discard').toBe(true);
    await expect(hand, 'the second pair\'s hand stands as the sitting\'s step').toHaveCount(1, {timeout: 60_000});
    await expect(hand, 'in its discard mode').toHaveClass(/con-hand--discard/);
    await settle(page, {timeoutMs: 15_000});
    expect(await pressUntil(page, 'Escape', async () => await page.locator('.con-mandatory').count() > 0, {tries: 3, settleMs: 1500}),
      'B folds the sitting with its step — the board offers the way back').toBe(true);
    await expect(page.locator('.con-mandatory .con-mandatory__open'), 'the plate is the restore card').toHaveText(/Вернуться к заседанию|Return to the sitting/i);
    expect(await openMandatoryAnnounce(page), 'A on the plate brings the sitting back').toBe(true);
    await expect(hand, 'the hand stands in the sitting\'s stage again — the way back leads to the answer').toHaveCount(1, {timeout: 30_000});
    await expect(hand, 'in its discard mode').toHaveClass(/con-hand--discard/);
    const handBeforeSecond = (await wireOf(request, playerId)).cardsInHand?.length ?? -1;
    await settle(page, {timeoutMs: 15_000});
    await press(page, 'Enter', 600);
    await expect.poll(async () => (await wireOf(request, playerId)).cardsInHand?.length ?? -1, {timeout: 30_000, message: 'A discarded on the restored step'})
      .toBe(handBeforeSecond - 1);

    // ── The rest of blue's pairs over the API (the surface is the subject, not the repetition); red owes nothing.
    await answerAsksAs(request, playerId, 12);
    await answerAsksAs(request, red);
    try {
      await expect.poll(() => sittingStage(page), {timeout: 90_000}).toBe('results');
    } catch (error) {
      // NAME THE STATE the sitting stood in: the server's question per seat, the sitting's own attributes, the holds.
      const seatAsk = async (seat: string) => {
        const w = await wireOf(request, seat);
        return `${w.thisPlayer.color}: wf=${w.waitingFor?.type ?? '-'}${w.waitingFor?.discardPrompt !== undefined ? '(discard)' : ''}` +
          `${w.waitingFor?.externalDrawPrompt !== undefined ? '(draw)' : ''} phase=${w.game.parliament.phase?.step ?? '-'}`;
      };
      const ui = await page.evaluate(() => {
        const w = window as unknown as {__conReady?: () => unknown};
        const parl = document.querySelector('.con-parl');
        const sit = document.querySelector('.con-sit');
        const attrs = (el: Element | null) => el === null ? '-' : Array.from(el.attributes)
          .filter((a) => a.name.startsWith('data-')).map((a) => `${a.name}=${a.value}`).join(' ');
        return `parl[${attrs(parl)}] sit[${attrs(sit)}] stage>${Array.from(document.querySelectorAll('[data-embed-slot="parliament-stage"] > *')).map((e) => e.className.toString().split(' ')[0]).join(',')} ready=${JSON.stringify(w.__conReady?.() ?? null)}`;
      });
      throw new Error(`${(error as Error).message}\n[sitting stall] ${await seatAsk(playerId)} | ${await seatAsk(red)}\n${ui}`);
    }
    await waitSittingAtRest(page, 30_000);

    // ── ⑧ THE RESULTS group blue's payouts by tile; the ledger read every row received before it left.
    probe = await readProbe(page);
    const lastLedger = [...probe.samples].reverse().find((s) => s.stage === 'reward' && s.ledgerShown);
    expect(lastLedger, 'the ledger came back after the steps').not.toBe(undefined);
    expect(Object.entries(lastLedger!.rows).map(([colony, r]) => `${colony}:${r.state}`).sort(), 'every row received').toEqual(['Luna:received', 'Miranda:received', 'Pluto:received', 'Titan:received']);
    // …and it was READ, not flashed: the ledger stood with every row received for a beat (the read beat, ≥ 1 s on the
    // PAGE's clock). The record keeps only changes, so the count says the state was recorded (> 0, never a number of
    // frames) and the beat runs from its first sample to the change that ended its last stand (now, if none did).
    const finished = (s: Sample) => s.stage === 'reward' && s.ledgerShown && Object.values(s.rows).every((r) => r.state === 'received');
    const readSamples = probe.samples.filter(finished);
    expect(readSamples.length, 'the finished ledger stood long enough to read').toBeGreaterThan(0);
    const lastRead = readSamples[readSamples.length - 1];
    const readEnd = probe.samples.find((s) => s.i > lastRead.i)?.t ?? await pageNow(page);
    expect(readEnd - readSamples[0].t, 'the read beat lasted').toBeGreaterThanOrEqual(900);
    // The ledger prints blue's TOTALS and, under them, WHERE they came from — a planet mark per tile with its ×k (P71 · CY).
    const blueTiles = await page.locator(`.con-sit [data-sit-payout-seat="${before.thisPlayer.color}"] [data-sit-total-source][data-sit-total-source-kind="colony"]`)
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-sit-total-source-of') ?? ''));
    expect(blueTiles.join(' | '), 'the results mark blue\'s payouts by tile').toMatch(/Luna/);
    expect(blueTiles.length, 'four tiles, one mark each').toBe(4);
    const bandHeights = Array.from(new Set(probe.samples.map((s) => s.bandH).filter((h) => h > 0)));
    expect(Math.max(...bandHeights) - Math.min(...bandHeights), `the band kept its height (${bandHeights.join(', ')})`).toBeLessThanOrEqual(1);
    // (A red names the state it stood in: the sitting's stage and step, the zone's members, the page's time.)
    const empties = probe.samples.filter((s) => s.bodyEmpty);
    expect(empties.length, `the body zone never stood empty (${empties.map((s) => `${s.stage}/${s.step} zone ${JSON.stringify(s.zone)} +${Math.round(s.t - probe.samples[0].t)}ms`).join(' · ')})`).toBe(0);
    const veiled = probe.samples.filter((s) => s.sectionVeiled);
    expect(veiled.length, `the sitting never went blank outside its entrance (${veiled.map((s) => `${s.stage}/${s.step} +${Math.round(s.t - probe.samples[0].t)}ms`).join(' · ')})`).toBe(0);
    expect(await strandedReports(page), 'nothing stranded').toEqual([]);
    await expectParliamentFits(page, `${PRESET.id} results`);
    await shoot(page, '07-results');

    // ── «Закрыть заседание» for both seats: the viewer on screen, red over the API — the next generation runs.
    await closeSitting(page, request, playerId);
    await closeSittingAs(request, red);
    await expect.poll(async () => (await wireOf(request, playerId)).game.generation, {timeout: 60_000}).toBe(2);
    const after = await wireOf(request, playerId);
    const mine = after.game.parliament.lastPhase?.outcomes?.filter((o) => o.player === after.thisPlayer.color) ?? [];
    expect(mine.filter((o) => o.kind === 'discard').length, 'three discards recorded').toBe(3);
    expect(mine.find((o) => o.colony === 'Luna')?.amount, 'Luna paid 2 × 3').toBe(6);
    await settle(page, {timeoutMs: 30_000});
  });
});
