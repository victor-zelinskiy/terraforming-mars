/*
 * TR69 «ФИНАЛ — ЭТО ЦЕРЕМОНИЯ» — the finale as a PODIUM, end to end, on the SATURATED fixtures (every base score
 * category, the winner not the viewer — `finale-rich-5p` / `-2p`).
 *
 *  A · the results of FIVE players at 4K / FHD / Deck: the winner is the hero (≥ a third of the opening's height, the
 *      tallest seat, a face), five seats with five corporation faces, the content reaching the opening's foot (≥ 85 %),
 *      no empty band over a third of the height, no scroll, no text under the couch floor outside a card face;
 *  B · the DUEL: two side-by-side seats, the hero ≥ a third, both faces;
 *  C′ · THE COUNT ARRIVES AS LIGHT (T08): a witness armed before the journey (the replace-proof recorder — the
 *      product's own writes and frames, from the mount) sees ONE light per category and never a body crossing the
 *      stage, the seats' medallions igniting IN TURN left to right (a cascade, never «all at once»), and a seat's
 *      total standing until ITS ignition; the server's totals;
 *  H · X HURRIES, never skips (CI — its OWN choreography: one pass of the light, an odometer): the remainder after X is
 *      a fraction of the natural categories, the pass is over before the ranking, the ranking FLIP and the crowning
 *      FLIP play at the full pace, the bar drops X; the server's totals (the light budget of both paces is
 *      `console-finale-flash-budget`);
 *  D · the overview's «Счёт» and «Игроки» fill the opening with the same objects (faces, medallions);
 *  G · reduced motion: no light ever falls, the result is the same; I · reduced motion + X HURRIES too — the same pass
 *      with no light, the ranking and the crowning still reached (the atomic jump is the net's / a reload's only).
 * The hidden score opens HERE: the totals on the podium are the server's own breakdown totals. TIMING class
 * (`timingSpecs.ts` — the stagger, the hurry's share and the crowning's pace are motion): `--exclusive --workers=1`.
 */
import {test, expect, Page} from './consoleTest';
import {fixtureTable, getModel, journeyToEndgame, pumpFrames, shoot, storyboard, waitWithFrames} from './consoleEndgameHarness';
import {pressUntil, settle} from './consoleStart';
import {readSettled} from './settledRead';
import {armWitness, pageNow, witnessOf} from './witness';

const SHOT_DIR = 'screenshots/console-finale-podium';

type Shares = {
  rootH: number,
  contentBottom: number,
  heroHeight: number,
  maxVoid: number,
  scrolls: boolean,
  below: Array<string>,
  seats: number,
  faces: number,
};

/**
 * The opening's shares: the content's foot, the hero's height, the largest empty band, the type under the floor —
 * read AT REST (`readSettled`, FLAKE ZERO class C: two equal reads a frame apart; the callers stand on a scene at rest
 * already, this is the read's own last word).
 */
async function shares(page: Page, rootSel: string, tv: boolean): Promise<Shares> {
  return await readSettled(page, () => page.evaluate(({sel, tv}) => {
    const root = document.querySelector<HTMLElement>(sel)!;
    const rr = root.getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const floorPx = tv ? parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--con-t-floor')) * rem : 0;
    const spans: Array<[number, number]> = [];
    const below: Array<string> = [];
    let bottom = rr.top;
    for (const el of Array.from(root.querySelectorAll<HTMLElement>('*'))) {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || Number(cs.opacity) === 0) {
        continue;
      }
      const own = Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '');
      const object = own || el.tagName === 'IMG' || el.classList.contains('pcard') || cs.backgroundImage.includes('url(');
      if (object) {
        spans.push([Math.max(r.top, rr.top), Math.min(r.bottom, rr.bottom)]);
        bottom = Math.max(bottom, Math.min(r.bottom, rr.bottom));
      }
      if (tv && own && el.closest('svg') === null && el.closest('.pcard') === null && el.closest('.gp-glyph') === null) {
        const z = (el as unknown as {currentCSSZoom?: number}).currentCSSZoom ?? 1;
        const px = parseFloat(cs.fontSize) * z;
        if (px + 0.5 < floorPx) {
          below.push(`${el.className.toString().split(' ')[0]} «${(el.textContent ?? '').trim().slice(0, 20)}» ${Math.round(px)}px`);
        }
      }
    }
    spans.sort((a, b) => a[0] - b[0]);
    let maxVoid = 0;
    let reach = rr.top;
    for (const [top, end] of spans) {
      maxVoid = Math.max(maxVoid, top - reach);
      reach = Math.max(reach, end);
    }
    const hero = document.querySelector<HTMLElement>('.con-eg__row--hero, .con-ovpl__hero');
    return {
      rootH: rr.height,
      contentBottom: (bottom - rr.top) / rr.height,
      heroHeight: hero === null ? 0 : hero.getBoundingClientRect().height / rr.height,
      maxVoid: maxVoid / rr.height,
      scrolls: root.scrollHeight > root.clientHeight + 1,
      below,
      seats: document.querySelectorAll('.con-eg__row').length,
      faces: document.querySelectorAll('.con-eg__face .pcard').length,
    };
  }, {sel: rootSel, tv}), {message: `the opening's shares under ${rootSel}`});
}

/** Every measured object under `sel` (a seat, a face, a board line, the players' hero) as one signature. */
async function restSignature(page: Page, sel: string): Promise<string> {
  return page.evaluate((s) => Array.from(document.querySelectorAll<HTMLElement>(
    `${s} .pcard, ${s} [data-eg-row], ${s} .con-ovs__line, ${s} .con-ovpl__hero, ${s} .con-ovpl__group`))
    .map((el) => {
      const r = el.getBoundingClientRect();
      return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)},${getComputedStyle(el).opacity}`;
    }).join('|'), sel);
}

/**
 * The scene is AT REST: two consecutive equal reads, a frame apart, of every measured object under `sel` — a state,
 * never a duration (a FLIP / a crowning / a fit still moving reads differently). An empty signature is no scene.
 */
async function layoutAtRest(page: Page, sel: string, what: string): Promise<void> {
  await readSettled(page, () => restSignature(page, sel), {
    message: what, timeoutMs: 20_000, same: (a, b) => a !== '' && a === b,
  });
}

async function settled(page: Page): Promise<void> {
  await waitWithFrames(page, async () => (await page.locator('.con-eg__actions').count()) > 0, 150_000, 'the settled results');
  await layoutAtRest(page, '.con-endgame', 'the podium at rest');
}

/** Turn the overview's tabs with E until `name` is the active one — each press waits for the tab to change. */
async function overviewTab(page: Page, name: RegExp): Promise<void> {
  const active = async () => (await page.locator('.con-egov__tab--active').first().textContent()) ?? '';
  for (let i = 0; i < 7 && !name.test(await active()); i++) {
    const before = await active();
    await page.keyboard.press('KeyE');
    await waitWithFrames(page, async () => (await active()) !== before, 8_000, `the overview's tab after «${before.trim()}»`);
  }
  await expect.poll(active, {message: `the overview's tab ${name}`}).toMatch(name);
}

async function serverTotals(request: Parameters<typeof getModel>[0], id: string): Promise<Array<number>> {
  const model = await getModel(request, id);
  return model.players.map((p) => p.victoryPointsBreakdown?.total ?? -1).sort((a, b) => b - a);
}

async function shownTotals(page: Page): Promise<Array<number>> {
  return (await page.locator('.con-eg__total-num').allTextContents()).map((t) => Number(t.trim())).sort((a, b) => b - a);
}

/** The hidden score opens HERE: the podium's totals are the server's own (a poll — the seats' digits are live text). */
async function expectServerTotals(page: Page, request: Parameters<typeof getModel>[0], id: string): Promise<void> {
  const server = await serverTotals(request, id);
  await expect.poll(() => shownTotals(page), {message: 'the podium\'s totals are the server\'s'}).toEqual(server);
}

for (const profile of [
  {name: 'tv4k', viewport: {width: 3840, height: 2160}, tv: true},
  {name: 'fhd', viewport: {width: 1920, height: 1080}, tv: false},
  {name: 'deck', viewport: {width: 1280, height: 800}, tv: false},
] as const) {
  test.describe(`console finale podium — five players · ${profile.name}`, () => {
    test.use({viewport: profile.viewport, deviceScaleFactor: 1});

    test('A · the hero, five faces on the horizon, the opening filled, the type at the floor', async ({page, request}) => {
      test.setTimeout(600_000);
      const ids = await fixtureTable(request, 'finale-rich-5p');
      await journeyToEndgame(page, request, ids);
      await page.keyboard.press('KeyX'); // the count is C's subject — land on the canonical results
      await settled(page);
      await shoot(page, SHOT_DIR, `${profile.name}-5p-results`);
      const s = await shares(page, '.con-endgame', profile.tv);
      expect(s.seats, 'five seats').toBe(5);
      expect(s.faces, 'five corporation faces').toBe(5);
      expect(s.scrolls, 'five players stay one screen, no scroll').toBe(false);
      expect(s.heroHeight, `the hero is a third of the opening (${s.heroHeight.toFixed(2)})`).toBeGreaterThanOrEqual(1 / 3);
      expect(s.contentBottom, `the content reaches the opening's foot (${s.contentBottom.toFixed(2)})`).toBeGreaterThanOrEqual(0.85);
      expect(s.maxVoid, `no empty band over a third (${s.maxVoid.toFixed(2)})`).toBeLessThanOrEqual(1 / 3);
      expect(s.below, 'no text under the couch floor outside a card face').toEqual([]);
      // The hero is the TALLEST seat; the winner's ribbon stands on it.
      const heights = await readSettled(page, () => page.locator('.con-eg__row').evaluateAll((els) => els.map((el) => ({
        hero: el.classList.contains('con-eg__row--hero'), h: el.getBoundingClientRect().height,
      }))), {message: 'the seats\' heights'});
      const heroH = Math.max(...heights.filter((x) => x.hero).map((x) => x.h));
      expect(heights.filter((x) => !x.hero).every((x) => x.h < heroH)).toBe(true);
      await expect(page.locator('.con-eg__row--hero .con-eg__ribbon')).toHaveCount(1);
      // The hidden score opens HERE — the server's own totals.
      await expectServerTotals(page, request, ids[0]);
    });
  });
}

for (const profile of [
  {name: 'tv4k', viewport: {width: 3840, height: 2160}, tv: true},
  {name: 'fhd', viewport: {width: 1920, height: 1080}, tv: false},
  {name: 'deck', viewport: {width: 1280, height: 800}, tv: false},
] as const) {
  test.describe(`console finale podium — the duel · ${profile.name}`, () => {
    test.use({viewport: profile.viewport, deviceScaleFactor: 1});

    test('B · two heroes side by side; D · the overview\'s Score and Players fill the opening with faces', async ({page, request}) => {
      test.setTimeout(600_000);
      const ids = await fixtureTable(request, 'finale-rich-2p');
      await journeyToEndgame(page, request, ids);
      await page.keyboard.press('KeyX');
      await settled(page);
      await shoot(page, SHOT_DIR, `${profile.name}-2p-results`);
      await expect(page.locator('.con-eg__rows--side')).toHaveCount(1);
      const s = await shares(page, '.con-endgame', profile.tv);
      expect(s.seats).toBe(2);
      expect(s.faces).toBe(2);
      expect(s.heroHeight, `the duel's hero is a third of the opening (${s.heroHeight.toFixed(2)})`).toBeGreaterThanOrEqual(1 / 3);
      expect(s.contentBottom).toBeGreaterThanOrEqual(0.85);
      expect(s.below).toEqual([]);
      // Every seat HOLDS its reading column (the name over the seat and the medallions over the actions on a narrow box
      // were the Deck's defect) — and nothing of a seat reaches into the actions below.
      const spill = await readSettled(page, () => page.evaluate(() => {
        const out: Array<string> = [];
        const actions = document.querySelector('.con-eg__actions')?.getBoundingClientRect();
        for (const row of Array.from(document.querySelectorAll<HTMLElement>('.con-eg__row'))) {
          const seat = row.getBoundingClientRect();
          const read = row.querySelector('.con-eg__read')?.getBoundingClientRect();
          if (read !== undefined && (read.top < seat.top - 1 || read.bottom > seat.bottom + 1)) {
            out.push(`${row.dataset.egRow}: read ${Math.round(read.top)}–${Math.round(read.bottom)} vs seat ${Math.round(seat.top)}–${Math.round(seat.bottom)}`);
          }
          const overlapsX = actions !== undefined && seat.right > actions.left && seat.left < actions.right;
          if (actions !== undefined && overlapsX && seat.bottom > actions.top + 1) {
            out.push(`${row.dataset.egRow}: seat foot ${Math.round(seat.bottom)} under the actions' top ${Math.round(actions.top)}`);
          }
        }
        return out;
      }), {message: 'the seats\' reading columns'});
      expect(spill, 'every seat holds its reading column, clear of the actions').toEqual([]);

      // D · «Обзор партии» → «Счёт»: the board with a face per place, filling the opening.
      await page.keyboard.press('Enter');
      await waitWithFrames(page, async () => (await page.locator('.con-egov').count()) > 0, 15_000, 'the overview');
      await overviewTab(page, /Счёт/i);
      await waitWithFrames(page, async () => (await page.locator('.con-ovs__board').count()) > 0, 8_000, 'the score board');
      await layoutAtRest(page, '.con-egov', 'the score board at rest');
      await shoot(page, SHOT_DIR, `${profile.name}-2p-ov-score`);
      await expect.poll(() => page.locator('.con-ovs__seat .pcard').count(), {message: 'a face per place'}).toBe(2);
      const score = await shares(page, '.con-egov', profile.tv);
      expect(score.contentBottom, `the board reaches the opening's foot (${score.contentBottom.toFixed(2)})`).toBeGreaterThanOrEqual(0.85);
      expect(score.below).toEqual([]);
      // «Игроки»: the participant's face as the hero, the milestones / awards as medallions.
      await overviewTab(page, /Игроки/i);
      await waitWithFrames(page, async () => (await page.locator('.con-ovpl__hero').count()) > 0, 8_000, 'the players sheet');
      await layoutAtRest(page, '.con-egov', 'the players sheet at rest');
      await shoot(page, SHOT_DIR, `${profile.name}-2p-ov-players`);
      await expect.poll(() => page.locator('.con-ovpl__hero .pcard').count(), {message: 'the participant\'s face'}).toBe(1);
      const players = await shares(page, '.con-egov', profile.tv);
      expect(players.contentBottom).toBeGreaterThanOrEqual(0.85);
      expect(players.below).toEqual([]);
    });
  });
}

/** One frame of the count — the observation the count WITNESS records (`countReader`). */
type CountFrame = {
  phase: string,
  beat: string,
  cat: number,
  /** The active rail chip's category key ('' when none). */
  active: string,
  hurried: string,
  /** color → the shown total. */
  totals: Record<string, string>,
  /** color → the active category's medallion is lit on that seat. */
  lit: Record<string, boolean>,
  /** color → the seat's left edge (the cascade's order is the order on screen). */
  left: Record<string, number>,
  /** Children of the light layer, and how many of them paint (the count's moving bodies). */
  lightChildren: number,
  lightVisible: number,
  /** The hero seat's inline transform (the crowning FLIP's own tween), '' at rest. */
  heroTransform: string,
  /** Every seat's inline transform — the ranking FLIP's own tween, so each of its frames is a recorded state. */
  seatTransforms: Array<string>,
  /** Seats carrying an inline transform (the ranking FLIP). */
  movingSeats: number,
  /** The command bar offers X «Ускорить подсчёт». */
  hurryVerb: boolean,
};

/** A recorded frame of the count, its `t` on the PAGE's clock relative to the count's first recorded frame. */
type CountSample = CountFrame & {t: number};

const COUNT_KEY = 'finale-count';

/**
 * THE COUNT, AS THE PAGE HAS IT NOW (null while no results workspace stands). Runs IN THE PAGE (self-contained): the
 * recorder calls it on every write of the product and on every frame, and keeps each DISTINCT state with its time.
 * The seats' left edges are measured ONCE — at the first frame that shows the seats — exactly as the cascade's order
 * on screen was always read; that one write goes to `window`, never to the DOM.
 */
function countReader(): CountFrame | null {
  const root = document.querySelector<HTMLElement>('.con-endgame');
  if (root === null) {
    return null;
  }
  const w = window as unknown as {__countLeft?: Record<string, number>};
  const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-eg-row]'));
  const measureLeft = w.__countLeft === undefined && rows.length > 0;
  const left: Record<string, number> = w.__countLeft ?? {};
  const phase = Array.from(root.classList)
    .find((c) => /^con-endgame--(idle|entering|scoring|settling|ranking|tiebreak|winner|champion|actions)$/.test(c))?.slice(13) ?? '';
  const active = document.querySelector<HTMLElement>('.con-eg__lchip--active')?.dataset.egRail ?? '';
  const totals: Record<string, string> = {};
  const lit: Record<string, boolean> = {};
  const seatTransforms: Array<string> = [];
  let movingSeats = 0;
  for (const row of rows) {
    const color = row.dataset.egRow ?? '';
    totals[color] = row.querySelector('[data-eg-total]')?.textContent ?? '';
    lit[color] = active !== '' && row.querySelector(`[data-eg-medal="${active}"]`)?.classList.contains('con-eg__medal--on') === true;
    if (measureLeft) {
      left[color] = Math.round(row.getBoundingClientRect().left);
    }
    seatTransforms.push(row.style.transform);
    if (row.style.transform !== '' && row.style.transform !== 'none') {
      movingSeats++;
    }
  }
  if (measureLeft) {
    w.__countLeft = left;
  }
  const layer = document.querySelector<HTMLElement>('.con-eg__light');
  let lightVisible = 0;
  for (const el of Array.from(layer?.querySelectorAll<HTMLElement>('.con-eg__beam-wash') ?? [])) {
    if (Number(getComputedStyle(el).opacity) > 0.05) {
      lightVisible++;
    }
  }
  const hero = document.querySelector<HTMLElement>('.con-eg__row--hero');
  return {
    phase, beat: root.dataset.egBeat ?? '', cat: Number(root.dataset.egCat ?? -1),
    active, hurried: root.dataset.egHurried ?? '', totals, lit, left,
    lightChildren: layer?.querySelectorAll('*').length ?? 0, lightVisible,
    heroTransform: hero !== null && hero.style.transform !== 'none' ? hero.style.transform : '',
    seatTransforms,
    movingSeats,
    hurryVerb: /Ускорить подсчёт/i.test(document.querySelector('.con-cmdbar')?.textContent ?? ''),
  };
}

/** How many of the count's light washes paint now (runs IN THE PAGE — the reduced-motion witness's reader). */
function beamLightReader(): number {
  let lit = 0;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('.con-eg__beam-wash'))) {
    if (Number(getComputedStyle(el).opacity) > 0.05) {
      lit++;
    }
  }
  return lit;
}

/** A long animation frame, stamped on the page's EPOCH clock (`timeOrigin + startTime` — the witness's `t` clock). */
type LongFrame = {at: number, dur: number, render: number, style: number, script: string};

/**
 * Arm the count's WITNESS and its FRAME LEDGER before the journey (the console navigates: both live in every new
 * document of the page). The witness records `countReader` `settled` — every state is one a task LEAVES, the state a
 * frame can paint: the claims below are about order and coexistence (seats igniting in turn, one light at a time, a
 * total standing until its own ignition). The ledger keeps THE FRAMES the page did not get (a motion claim is only as
 * good as its frames): every LONG ANIMATION FRAME once the workspace stands — its end, its length, its heaviest script
 * — read beside the verdict (a cascade inside a stall is the frame's verdict), never asserted. LoAF, not a rAF clock:
 * the box's stalls were main-thread frames blocked on the GPU's commit (`WaitForCommitCompletion`), exactly what LoAF
 * measures.
 */
async function armCountProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const loaf: Array<{at: number, dur: number, render: number, style: number, script: string}> = [];
    let standing = false;
    try {
      new PerformanceObserver((list) => {
        standing = standing || document.querySelector('.con-endgame') !== null;
        if (!standing) {
          return;
        }
        for (const e of list.getEntries() as Array<PerformanceEntry & {renderStart?: number, styleAndLayoutStart?: number, scripts?: Array<{duration: number, sourceFunctionName?: string, invoker?: string}>}>) {
          const top = [...(e.scripts ?? [])].sort((a, b) => b.duration - a.duration)[0];
          loaf.push({
            at: Math.round(performance.timeOrigin + e.startTime), dur: Math.round(e.duration),
            render: Math.round((e.renderStart ?? e.startTime) - e.startTime),
            style: Math.round(e.startTime + e.duration - (e.styleAndLayoutStart ?? e.startTime + e.duration)),
            script: top === undefined ? '' : `${Math.round(top.duration)} ${top.invoker ?? ''} ${top.sourceFunctionName ?? ''}`,
          });
        }
      }).observe({type: 'long-animation-frame', buffered: false});
    } catch { /* no LoAF */ }
    (window as unknown as {__countFrames: unknown}).__countFrames = loaf;
  });
  await armWitness(page, COUNT_KEY, countReader, {settled: true, max: 50_000});
}

/** The frames the page did NOT get (a long frame over 100 ms ends at `t`) — the last probe read's, on the count's clock. */
let lastStalls: Array<{t: number, gap: number}> = [];
/** The page time of the count's first recorded frame — the zero of every `t` the last probe read returned. */
let countT0 = 0;

async function readCountProbe(page: Page): Promise<Array<CountSample>> {
  const recorded = (await witnessOf<CountFrame | null>(page, COUNT_KEY).stop())
    .flatMap((s) => s.v === null ? [] : [{t: s.t, v: s.v}]);
  countT0 = recorded[0]?.t ?? 0;
  const loaf = await page.evaluate(() => (window as unknown as {__countFrames?: Array<LongFrame>}).__countFrames ?? []);
  lastStalls = loaf.filter((e) => e.dur > 100).map((e) => ({t: e.at + e.dur - countT0, gap: e.dur}));
  // The frames beside the verdict: the long frames and what filled them.
  const frames = {
    over100: loaf.filter((e) => e.dur > 100).length,
    over200: loaf.filter((e) => e.dur > 200).length,
    over500: loaf.filter((e) => e.dur > 500).length,
    loaf: [...loaf].sort((a, b) => b.dur - a.dur).slice(0, 8).map(({at, ...rest}) => ({t: at - countT0, ...rest})),
  };
  test.info().annotations.push({type: 'frames', description: JSON.stringify(frames)});
  console.log('[frames]', JSON.stringify(frames));
  return recorded.map((s) => ({...s.v, t: s.t - countT0}));
}

/** The time the count's FIRST sample of each (category, seat) shows the seat lit — the ignition, as painted. */
function ignitionTimes(samples: ReadonlyArray<CountSample>): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const s of samples) {
    if (s.phase !== 'scoring' || s.active === '') {
      continue;
    }
    const seats = out.get(s.active) ?? new Map<string, number>();
    out.set(s.active, seats);
    for (const [color, on] of Object.entries(s.lit)) {
      if (on && !seats.has(color)) {
        seats.set(color, s.t);
      }
    }
  }
  return out;
}

/** The time each category first took the rail's spotlight. */
function focusTimes(samples: ReadonlyArray<CountSample>): Array<{key: string, t: number}> {
  const out: Array<{key: string, t: number}> = [];
  for (const s of samples) {
    if (s.phase === 'scoring' && s.active !== '' && out[out.length - 1]?.key !== s.active) {
      out.push({key: s.active, t: s.t});
    }
  }
  return out;
}

test.describe('console finale podium — the count arrives as light (4K)', () => {
  test.use({viewport: {width: 3840, height: 2160}, deviceScaleFactor: 1});

  test('C′ · one light per category, the seats ignite in turn, a total moves only on its own ignition — no body crosses the stage', async ({page, request}) => {
    test.setTimeout(600_000);
    await armCountProbe(page);
    const ids = await fixtureTable(request, 'finale-rich-5p');
    const unpump = await pumpFrames(page);
    await journeyToEndgame(page, request, ids);
    const stop = await storyboard(page, SHOT_DIR, 'tv4k-5p-count');
    await settled(page);
    await stop();
    await unpump();
    const samples = await readCountProbe(page);
    const counting = samples.filter((s) => s.phase === 'scoring');
    // The recorder's own liveness: it keeps DISTINCT states (never frames), so only a dead recorder fails this floor.
    expect(counting.length, `the probe saw the count (${counting.length} distinct states)`).toBeGreaterThan(0);
    // NO BODY CROSSES THE STAGE: the light layer is ONE beam and nothing else, and at most that one light paints.
    expect(Math.max(...samples.map((s) => s.lightChildren)), 'the light layer holds the beam and its wash only').toBeLessThanOrEqual(2);
    expect(Math.max(...samples.map((s) => s.lightVisible)), 'at most ONE light at a time').toBeLessThanOrEqual(1);
    expect(counting.some((s) => s.lightVisible === 1), 'the category\'s light was seen').toBe(true);
    // THE SEATS IGNITE IN TURN, in the order the player reads them (left to right), one stagger apart.
    const ignitions = ignitionTimes(samples);
    const order = Object.entries(counting[0].left).sort((a, b) => a[1] - b[1]).map(([color]) => color);
    expect(order.length).toBe(5);
    // A cascade is judged where the page HAD its frames: a rAF gap over 200 ms inside the cascade's window means the
    // compositor stood still for most of the cascade and its ignitions land in one painted frame — that is the frame's
    // verdict, never the cascade's (PL-868; the stalls are printed with the frames). The box's ~120 ms vsync misses
    // (GPU-side, the main thread idle — the trace) are short of it, and the cascade must read through them.
    let cascades = 0;
    let staggered = 0;
    const stalled: Array<string> = [];
    const spans: Array<string> = [];
    for (const [key, seats] of ignitions) {
      if (seats.size < order.length) {
        continue; // a category whose first sample came late (the entrance) — read the full cascades only
      }
      const times = order.map((color) => seats.get(color)!);
      for (let i = 1; i < times.length; i++) {
        expect(times[i] - times[i - 1], `${key}: seat ${i} ignites after seat ${i - 1} (${times.join(' / ')})`).toBeGreaterThanOrEqual(0);
      }
      const from = times[0] - 350;
      const to = times[times.length - 1] + 30;
      const stall = lastStalls.find((st) => st.gap > 200 && st.t >= from && st.t - st.gap <= to);
      spans.push(`${key} ${times[times.length - 1] - times[0]}`);
      if (stall !== undefined) {
        stalled.push(`${key} (a ${stall.gap} ms frame at ${stall.t})`);
        continue;
      }
      cascades++;
      // Five seats one stagger apart (40 ms in a sub-step, 60 ms a whole category): never «all at once» — at least two
      // painted frames even where a short stall (< 200 ms) folds part of it; and where the frames allow, a true cascade.
      const distinct = new Set(times).size;
      expect(distinct, `${key}: the cascade reads as a cascade, never «all at once» (${times.join(' / ')})`).toBeGreaterThanOrEqual(2);
      if (times[times.length - 1] - times[0] >= 4 * 30) {
        staggered++;
      }
    }
    test.info().annotations.push({type: 'cascades', description: `judged ${cascades}; spans ${spans.join(', ')}; stalled ${stalled.join(', ') || 'none'}`});
    console.log('[cascades]', `judged ${cascades}; spans ${spans.join(', ')}; stalled ${stalled.join(', ') || 'none'}`);
    // WHAT IS ASKED OF THE PRODUCT, AND WHAT IS ONLY SAID OF THE MACHINE. The floor here used to be «at least three
    // cascades were read on CLEAN frames» — a count of frames the RUNNER managed to paint: on a shard whose renderer
    // gave every category one frame over 200 ms it was red with the product untouched (CI 47453643466, 2026-12-05:
    // «stalled: tr (a 262 ms frame), milestones (203), awards (230), greenery (204), city (208)», green on its retry).
    // The product's part is that the cascades HAPPENED and were recorded seat by seat — every seat's ignition, in order
    // (asserted above for each), in at least three categories. How many of them the frames let the eye separate is the
    // machine's: said — the annotation above, and «not measured» when it was none — never a verdict. Each cascade the
    // frames did allow is still judged in full (never «all at once», and seat by seat for most of them).
    expect(cascades + stalled.length, `the count's cascades were recorded with every seat's ignition (${spans.join(', ') || 'none'})`).toBeGreaterThanOrEqual(3);
    if (cascades === 0) {
      test.info().annotations.push({type: 'cascades-not-measured', description: `every recorded cascade stood inside a frame over 200 ms — the renderer's frames, not the count's stagger: ${stalled.join(', ')}`});
    }
    expect(staggered, `most cascades ignite seat by seat (the first to the last ≥ 120 ms): spans ${spans.join(', ')}`).toBeGreaterThanOrEqual(Math.ceil(cascades / 2));
    // A TOTAL MOVES ONLY ON ITS OWN IGNITION: within each category, a seat's total stands until that seat is lit.
    for (const [key, seats] of ignitions) {
      const during = counting.filter((s) => s.active === key);
      for (const color of order) {
        const litAt = seats.get(color);
        if (litAt === undefined || during.length === 0) {
          continue;
        }
        const before = new Set(during.filter((s) => s.t < litAt).map((s) => s.totals[color]));
        expect(before.size, `${key}: ${color}'s total moved before its ignition: ${[...before].join(' → ')}`).toBeLessThanOrEqual(1);
      }
    }
    // The settled podium carries no light over it, and the server's totals.
    expect(samples[samples.length - 1].lightVisible).toBe(0);
    await expectServerTotals(page, request, ids[0]);
    await expect(page.locator('.con-eg__row--hero')).toHaveCount(1);
  });

  test('H · X HURRIES the count and never skips the crowning: the ranking FLIP, the places and the crown play at the full pace', async ({page, request}) => {
    test.setTimeout(600_000);
    await armCountProbe(page);
    const ids = await fixtureTable(request, 'finale-rich-5p');
    const unpump = await pumpFrames(page);
    await journeyToEndgame(page, request, ids);
    // The first single-beat category (milestones, idx 1) plays at its own pace — the reference; X lands on the next.
    await waitWithFrames(page, async () => Number(await page.locator('.con-endgame').getAttribute('data-eg-cat')) >= 2, 60_000, 'the third category');
    await expect(page.locator('.con-cmdbar'), 'the bar offers the hurry while the count runs').toContainText(/Ускорить подсчёт/i);
    const stop = await storyboard(page, SHOT_DIR, 'tv4k-5p-hurry');
    // X's moment on the PAGE's clock — the clock the witness stamps its states with (never the driver's).
    const xAtPage = await pageNow(page);
    await page.keyboard.press('KeyX');
    await waitWithFrames(page, async () => (await page.locator('.con-endgame[data-eg-hurried="on"]').count()) > 0, 5_000, 'the hurry');
    await page.keyboard.press('KeyX'); // a second X is a no-op
    await settled(page);
    await stop();
    await unpump();
    const samples = await readCountProbe(page);
    const xAt = xAtPage - countT0;
    const after = samples.filter((s) => s.t > xAt);
    // The phases after X: the count goes on (hurried), then the ranking, then the crowning — never a jump to the end.
    const phases: Array<string> = [];
    for (const s of after) {
      if (phases[phases.length - 1] !== s.phase) {
        phases.push(s.phase);
      }
    }
    expect(phases, `the phases after X: ${phases.join(' → ')}`).toEqual(expect.arrayContaining(['ranking', 'winner', 'actions']));
    expect(phases.indexOf('ranking')).toBeLessThan(phases.indexOf('winner'));
    expect(phases.indexOf('winner')).toBeLessThan(phases.indexOf('actions'));
    // The hurried categories: each a fraction of a natural one (≤ ¼ of the first category's focus-to-focus span).
    const focus = focusTimes(samples);
    const natural = focus.length > 2 ? focus[2].t - focus[1].t : 0;
    expect(natural, 'a natural category was measured before X').toBeGreaterThan(800);
    const hurried = focus.filter((f) => f.t > xAt + 50);
    expect(hurried.length, 'hurried categories were seen').toBeGreaterThan(1);
    // The hurried REMAINDER — X to the count's end — against the same categories at their natural pace: ≤ ¼. The box's
    // long frames (LoAF — the GPU commit; once a category whatever the pace) are the frames', never the hurry's, and
    // come off the remainder (they are printed with the frames).
    // The count's END is its first post-count state: the settle — or, when the hurried settle never stood as a state
    // of its own (it ran ×6 under X), the ranking that follows it.
    const settledAt = after.find((s) => s.phase === 'settling' || s.phase === 'ranking')?.t ?? -1;
    expect(settledAt, 'the hurried count reached its end').toBeGreaterThan(xAt);
    const stallMs = lastStalls.filter((st) => st.t >= xAt && st.t - st.gap <= settledAt).reduce((sum, st) => sum + st.gap, 0);
    const remainder = settledAt - xAt - stallMs;
    expect(remainder, `the hurried remainder (${settledAt - xAt} ms − ${stallMs} ms of long frames) vs ${hurried.length + 1} natural categories of ${natural} ms`)
      .toBeLessThanOrEqual(natural * (hurried.length + 1) / 4);
    // THE PACE RETURNS before the ranking: the ranking FLIP and the crowning FLIP play at ×1.
    const rankAt = after.find((s) => s.phase === 'ranking')?.t ?? -1;
    const returned = after.find((s) => s.hurried === 'returned')?.t ?? -1;
    expect(returned, 'the pace returned').toBeGreaterThan(0);
    expect(returned).toBeLessThanOrEqual(rankAt);
    // A FLIP's span is what the witness RECORDED (every frame of the tween is a state — the seats' and the hero's inline
    // transforms) plus the long frames inside it: a 4K render frame starves the main thread while the tween's clock
    // runs on (measured on the box: a 308 + 249 ms pair inside the ranking FLIP left 354 ms of samples of its 820). The
    // same accounting as the remainder's — the frames' time, never the hurry's.
    const seenSpan = (run: Array<CountSample>, from: number): {span: number, stalls: number} => {
      if (run.length === 0) {
        return {span: 0, stalls: 0};
      }
      const first = run[0].t;
      const last = run[run.length - 1].t;
      const stalls = lastStalls.filter((st) => st.t > from && st.t - st.gap < last).reduce((sum, st) => sum + Math.min(st.gap, st.t - from), 0);
      return {span: last - first + stalls, stalls};
    };
    const flip = seenSpan(after.filter((s) => s.phase === 'ranking' && s.movingSeats > 0), rankAt);
    expect(flip.span, `the ranking FLIP ran at the full pace (${flip.span - flip.stalls} ms seen + ${flip.stalls} ms of long frames)`).toBeGreaterThanOrEqual(400);
    const crownRun = after.filter((s) => s.heroTransform !== '');
    const crown = seenSpan(crownRun, crownRun.length > 0 ? after[Math.max(0, after.indexOf(crownRun[0]) - 1)].t : 0);
    expect(crown.span, `the crowning FLIP ran at the full pace — intermediate transforms seen (${crown.span - crown.stalls} ms seen + ${crown.stalls} ms of long frames)`).toBeGreaterThanOrEqual(380);
    // Once hurried, the bar no longer offers X (and never during the ranking / crowning).
    expect(after.filter((s) => s.t > xAt + 200 && s.phase !== 'actions').some((s) => s.hurryVerb), 'no X after the hurry').toBe(false);
    // The server's totals.
    await expectServerTotals(page, request, ids[0]);
    await expect(page.locator('.con-eg__row--hero')).toHaveCount(1);
  });
});

test.describe('console finale podium — MarsBot in the race (FHD)', () => {
  test.use({viewport: {width: 1920, height: 1080}, deviceScaleFactor: 1});

  test('E · the bot is a SEAT with its own corporation face; three seats stack; the server\'s totals', async ({page, request}) => {
    test.setTimeout(600_000);
    const ids = await fixtureTable(request, 'finale-rich-bot');
    await journeyToEndgame(page, request, ids);
    await page.keyboard.press('KeyX');
    await settled(page);
    await shoot(page, SHOT_DIR, 'fhd-bot-results');
    const s = await shares(page, '.con-endgame', false);
    expect(s.seats, 'two humans and the bot').toBe(3);
    expect(s.faces, 'a face per seat — the bot\'s own included').toBe(3);
    await expect(page.locator('[data-eg-face="bot"] .pcard'), 'the MarsBot corporation\'s own face').toHaveCount(1);
    await expect(page.locator('[data-eg-face="card"] .pcard'), 'the humans\' corporation cards').toHaveCount(2);
    await expect(page.locator('.con-eg__rows--side'), 'three seats stack').toHaveCount(0);
    expect(s.scrolls).toBe(false);
    expect(s.heroHeight, `the hero is a third of the opening (${s.heroHeight.toFixed(2)})`).toBeGreaterThanOrEqual(1 / 3);
    expect(s.below).toEqual([]);
    await expectServerTotals(page, request, ids[0]);
  });

  // THE LISTS OF A LATE TABLE (`finale-rich-lists`): the overview's «Карты» had never been given more rows than a page, nor a source of the
  // bot — its own words stand where a card's face would (2026-12-25).
  test('E2 · the overview\'s cards: more rows than a page, and the bot\'s own source under the cursor', async ({page, request}) => {
    test.setTimeout(600_000);
    const ids = await fixtureTable(request, 'finale-rich-lists');
    await journeyToEndgame(page, request, ids);
    await page.keyboard.press('KeyX');
    await settled(page);
    await pressUntil(page, 'Enter', async () => await page.locator('.con-egov').count() > 0, {tries: 2, settleMs: 5_000});
    const cards = page.locator('.con-egov__tab--active').filter({hasText: /Карты/i});
    expect(await pressUntil(page, 'KeyE', async () => await cards.count() > 0, {tries: 6, settleMs: 1_500}), 'the cards\' tab').toBe(true);
    await settle(page);
    await expect(page.locator('.con-ovc__row'), 'a full page').toHaveCount(9);
    await expect(page.locator('.con-ovc__pager'), 'the pages are counted').toBeVisible();
    // …and a full page is a page: its ninth row and the words under the card end over the bar of the commands.
    const under = await readSettled(page, () => page.evaluate(() => {
      const bar = document.querySelector('.con-cmdbar')?.getBoundingClientRect().top ?? 0;
      return [...document.querySelectorAll('.con-ovc__row, .con-ovc__impact')].filter((el) => el.getBoundingClientRect().bottom > bar).map((el) => el.className);
    }));
    expect(under, 'nothing of the page stands under the bar').toEqual([]);
    const botSource = page.locator('.con-ovc__botsrc');
    expect(await pressUntil(page, 'ArrowDown', async () => await botSource.count() > 0, {tries: 24, settleMs: 500}), 'a source of the bot under the cursor').toBe(true);
    await settle(page);
    await expect(botSource).not.toHaveText('');
    await pressUntil(page, 'Enter', async () => await page.locator('.con-ovc__botsrc--big').count() > 0, {tries: 2, settleMs: 1_500});
    await expect(page.locator('.con-ovc__botsrc--big'), 'A opens it large').toHaveCount(1);
    await settle(page);
  });
});

test.describe('console finale podium — reduced motion (FHD)', () => {
  test.use({viewport: {width: 1920, height: 1080}});

  test('G · no light ever falls; the count still lands on the server\'s totals and the podium forms', async ({page, request}) => {
    test.setTimeout(600_000);
    const ids = await fixtureTable(request, 'finale-rich-5p');
    // The live matchMedia is what the console's reduced motion reads (the context option never reached the page
    // here — the effects-explorer / info-workspace precedent sets it on the page).
    await page.emulateMedia({reducedMotion: 'reduce'});
    await journeyToEndgame(page, request, ids);
    // The precondition, read where the product reads it: the OS preference and the console's own bridge.
    expect(await page.evaluate(() => ({
      media: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      bridge: document.documentElement.classList.contains('con-reduced-motion'),
    })), 'the page runs under reduced motion').toEqual({media: true, bridge: true});
    // Every light the count paints, recorded from here to the settled podium (each state a task leaves).
    const light = await armWitness(page, 'reduced-light', beamLightReader, {settled: true});
    await settled(page);
    const seen = await light.stop();
    // The recorder's own liveness (distinct states, never frames): only a dead recorder fails it.
    expect(seen.length, 'the probe sampled').toBeGreaterThan(0);
    expect(seen.filter((s) => s.v > 0).length, 'reduced motion draws no light').toBe(0);
    await expectServerTotals(page, request, ids[0]);
    await expect(page.locator('.con-eg__row--hero')).toHaveCount(1);
  });

  test('I · reduced motion + X HURRIES (no light): the pass, then the ranking and the crowning, the canonical state', async ({page, request}) => {
    test.setTimeout(600_000);
    await armCountProbe(page);
    const ids = await fixtureTable(request, 'finale-rich-5p');
    await page.emulateMedia({reducedMotion: 'reduce'});
    await journeyToEndgame(page, request, ids);
    await waitWithFrames(page, async () => (await page.locator('.con-endgame--entering, .con-endgame--scoring').count()) > 0, 20_000, 'the count');
    await page.keyboard.press('KeyX');
    await waitWithFrames(page, async () => (await page.locator('.con-eg__actions').count()) > 0, 30_000, 'the hurried count settled');
    // The witness has recorded the settled root (state, not a sleep).
    await witnessOf<CountFrame | null>(page, COUNT_KEY).waitFor((v) => v?.phase === 'actions',
      {timeoutMs: 3_000, message: 'the sampler on the settled root'});
    const samples = await readCountProbe(page);
    const phases: Array<string> = [];
    for (const s of samples) {
      if (phases[phases.length - 1] !== s.phase) {
        phases.push(s.phase);
      }
    }
    expect(phases, `the phases: ${phases.join(' → ')}`).toEqual(expect.arrayContaining(['ranking', 'winner', 'actions']));
    expect(phases[phases.length - 1]).toBe('actions');
    expect(Math.max(...samples.map((x) => x.lightVisible)), 'reduced motion draws no light, hurried or not').toBe(0);
    await expectServerTotals(page, request, ids[0]);
    await expect(page.locator('.con-eg__row--hero')).toHaveCount(1);
  });
});
