import {test, expect, Page, APIRequestContext} from './consoleTest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {bootFixtureSeats, crumbText, openMandatoryAnnounce, placementState, placeTile, press, pressUntil, settle} from './consoleStart';
import {readSettled} from './settledRead';
import {armWitness, witnessOf} from './witness';
import {
  answerAsksAs, armLeakWitness, awaitSittingUp, enterSittingByPass, expectParliamentFits, hotVerb, mandatoryPlate, parliament, PARLIAMENT_PRESETS,
  parliamentWire, passAs, sittingStage, sittingStep, strandedReports, turnTo, waitSittingAtRest,
} from './parliamentDrive';


/**
 * THE REWARD STAGE — Э5 (docs/TURMOIL_REDUX_PARLIAMENT_ASSEMBLY.md §4, §6
 * «НАГРАДА»; docs/TURMOIL_REDUX_PARLIAMENT_FINISH.md § Э5): every reward
 * arrives by its ADDRESS as a physical event, on three profiles, for the
 * five resolutions of the catalog.
 *
 *   · BEFORE the record the reading speaks of «this payout» (`resolving`);
 *   · a production / stock record arrives as a WAVE: every chip is BORN inside
 *     the carrier card's printed mechanic, LANDS on its own cell of the rail,
 *     TRAVELS the whole way (≥ 20 % of the viewport's height, or ≥ 85 % of
 *     the icon → cell chord when the carrier stands beside the rail), and the
 *     rail's counter ticks in the frame of its LANDING (never its dissolve)
 *     with its delta chip; the ruling party's answer leaves the government's
 *     plaque after the card's own chips have landed; the reading then says
 *     «received»;
 *   · the surfaces go IN TURN: the take (Climate Research) deals only after
 *     the wave, inside the stage's zone — no second source dock, no ghost
 *     seat, a real 3D turn on the deal, L3 opening the resolution, and after
 *     a take the survivors re-seat centred ONLY after the landing;
 *   · the winner's tile (Biodome Contest) takes the board after the wave and
 *     the frame comes back to the reward stage in its «received» pose (the
 *     parameter, the TR) before the renewal;
 *   · a resolution that asks nothing (Architecture Award, Central Power Grid)
 *     brings the adjourn in the same response: the reward page HOLDS while
 *     the chips fly, then the renewal enters;
 *   · every `parliament-sitting:*` hold is released at rest; nothing of the
 *     parliament sticks out or scrolls, on every pose.
 *
 * The probe is a RECORDING (`armWitness`, `settled`) — never a sampler of our own; every box
 * read outside it is read at rest (`readSettled`).
 * Screenshots under screenshots/parliament-sitting-reward/<preset>/.
 */
const OUT_ROOT = path.resolve('screenshots', 'parliament-sitting-reward');

async function shoot(page: Page, preset: string, name: string): Promise<void> {
  const dir = path.join(OUT_ROOT, preset);
  fs.mkdirSync(dir, {recursive: true});
  await page.screenshot({path: path.join(dir, `${name}.png`)});
}

type Rect = {x: number, y: number, w: number, h: number};
type Chip = {id: string, x: number, y: number, res: string, amt: string};
type Cells = Record<string, {prod: Rect | undefined, stock: Rect | undefined}>;
type Sample = {
  t: number; stage: string; step: string; chips: Array<Chip>; card: Rect | undefined; mech: Rect | undefined; ruler: Rect | undefined;
  rail: Record<string, {prod: string, stock: string}>; cells: Cells; trCell: Rect | undefined; tr: string; deltas: Record<string, number>; contexts: Array<string>;
  extdraw: number; zone: number; deals: Array<number>; placing: boolean; parl: boolean; winner: string | undefined; holds: Array<string>;
  /** The voting columns as SHOWN: every slot's instance and its delegate count (the held table under a held reward pose — registry R-25в). */
  slots: string;
  /** The card-bonus witnesses: the deck-draw scene (phase), the bonus cover lift, the reveal, the plate, the hand dock's total. */
  deckdraw: string; cover: boolean; reveal: boolean; shown: boolean; plate: boolean; hand: string;
};
type Probe = {samples: Array<Sample>};

/** One moment as the reader sees it — the sample without its clock (the recording stamps the page's time). */
type Seen = Omit<Sample, 't'>;
const REWARD_WITNESS = 'parliament-sitting-reward';

/**
 * THE PROBE — armed BEFORE the gate is answered, RECORDED (FLAKE ZERO — `armWitness`: the product's own writes observed
 * in the task that makes them, a frame tick for what only a computed style moves, every change kept with the page's
 * time). The claims are about ORDER (the counter after its chip's touchdown, the take / the renewal after the landing,
 * the answer after the rating) — `settled`: a sample is the state a task leaves, the state a frame can paint. The
 * samples' INDICES are their order; every duration is read off their `t` (the page's clock).
 */
async function armProbe(page: Page): Promise<void> {
  await armWitness<Seen>(page, REWARD_WITNESS, () => {
    const w = window as unknown as {__conReady?: () => {holds: Array<string>}};
    const rectOf = (el: Element | null): Rect | undefined => {
      if (el === null) {
        return undefined;
      }
      const r = el.getBoundingClientRect();
      return r.width < 2 ? undefined : {x: r.left, y: r.top, w: r.width, h: r.height};
    };
    const sample = (): Seen => {
      // A chip is sampled only once the director has POSED it (its inline
      // transform is written on the tick after its mount) — the observer fires
      // on the mount itself, when the element still sits at the layer's origin.
      // A chip's identity is the layer's own flight id (`data-transfer-id`) —
      // a list index shifts the moment an earlier chip is absorbed.
      const chips = Array.from(document.querySelectorAll<HTMLElement>('.con-transfer__chip')).filter((el) => el.style.transform !== '').map((el) => {
        const r = el.getBoundingClientRect();
        const icon = el.querySelector<HTMLElement>('.con-transfer__icon');
        const res = icon === null ? 'megacredits' : (Array.from(icon.classList).find((c) => c.startsWith('resource_icon--')) ?? '').replace('resource_icon--', '');
        return {id: `${el.dataset.transferId ?? '?'}:${res}`, x: r.left + r.width / 2, y: r.top + r.height / 2, res, amt: el.textContent?.trim() ?? ''};
      });
      const card = document.querySelector('[data-parl-sit-hero] .con-parl__gov-card .pcard') ?? document.querySelector('.con-parl [data-parl-gov-carry] .con-parl__gov-card .pcard');
      const rail: Record<string, {prod: string, stock: string}> = {};
      const cells: Cells = {};
      const deltas: Record<string, number> = {};
      for (const key of ['heat', 'plants', 'megacredits']) {
        const row = document.querySelector(`.con-res__row--${key}`);
        rail[key] = {prod: row?.querySelector('.con-res__prod')?.textContent?.trim() ?? '', stock: row?.querySelector('.con-res__stockwrap')?.textContent?.trim() ?? ''};
        cells[key] = {prod: rectOf(row?.querySelector('.con-res__prod') ?? null), stock: rectOf(row?.querySelector('.con-res__stockwrap') ?? null)};
        deltas[key] = row?.querySelectorAll('.delta-chip').length ?? 0;
      }
      deltas.rating = document.querySelectorAll('.con-res .con-score__cell--tr .delta-chip').length;
      return {
        stage: document.querySelector('.con-parl')?.getAttribute('data-sitting-stage') ?? '',
        step: document.querySelector('.con-sit')?.getAttribute('data-sit-step') ?? '',
        chips,
        card: rectOf(card),
        mech: rectOf(card?.querySelector('.pcard__mech') ?? null),
        ruler: rectOf(document.querySelector('[data-parl-ruler]')),
        rail,
        cells,
        trCell: rectOf(document.querySelector('.con-res .con-score__cell--tr .con-score__valwrap') ?? document.querySelector('.con-res .con-score__cell--tr')),
        tr: document.querySelector('.con-res .con-score__value--tr')?.textContent?.trim() ?? '',
        deltas,
        // v5: the reward's reading lives in the BAND, not in a panel.
        contexts: Array.from(document.querySelectorAll('.con-band [data-yield-context]')).map((el) => el.getAttribute('data-yield-context') ?? ''),
        extdraw: document.querySelectorAll('.con-parl [data-embed-slot="parliament-stage"] .con-extdraw--embedded').length,
        zone: document.querySelectorAll('.con-sit__zone--on').length,
        deals: Array.from(document.querySelectorAll<HTMLElement>('.con-deckpick-fly .con-deal-proxy__flip')).map((el) => {
          const m = /rotateY\(([-\d.]+)deg\)/.exec(el.style.transform);
          return m === null ? -1 : Number(m[1]);
        }),
        placing: document.querySelector('.con-board--placing, .con-board--locked') !== null,
        parl: document.querySelector('.con-parl') !== null,
        winner: document.querySelector('.con-band [data-winner-reward]')?.getAttribute('data-winner-context') ?? undefined,
        // THE PLACES, not the cards: a slot whose card has been enacted keeps its HOME and renders an explicit
        // empty place in it («Пустой слот · Принята — ушла со стола», v3 В6), so a reading that counted
        // `.con-parl__slot` saw the table lose a column at the enactment — the one thing the home exists to
        // prevent. The home's own reading is the card's vote count, or «empty» when the card has left.
        slots: Array.from(document.querySelectorAll('.con-parl__slots .con-parl__slot-home')).map((el) =>
          `${el.getAttribute('data-home')}@${el.querySelector('.con-parl__slot')?.getAttribute('data-votes') ?? 'empty'}`).join('|'),
        holds: (w.__conReady?.().holds ?? []).filter((h) => h.startsWith('parliament-sitting') || h.startsWith('resource-transfer')),
        deckdraw: document.querySelector('.con-deckdraw')?.getAttribute('data-dd-phase') ?? '',
        cover: ((el) => el !== null && el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).opacity !== '0')(document.querySelector<HTMLElement>('.con-bonusfly-cover')),
        reveal: document.querySelector('.con-reveal, dialog.con-zoom[open]') !== null,
        // The card is SHOWN: the viewer, or the reveal scene with its veil lifted (TR57 — a lone reward card is the
        // standalone SCENE, the fullscreen viewer is X's; before TR57 the viewer opened by itself).
        shown: document.querySelector('dialog.con-zoom[open]') !== null ||
          ((el) => el !== null && !el.classList.contains('con-reveal--bonus-veiled'))(document.querySelector('.con-reveal')),
        plate: document.querySelector('.con-mandatory') !== null,
        hand: document.querySelector('[data-hand-total]')?.getAttribute('data-hand-total') ?? '',
      };
    };
    return sample();
  }, {settled: true, max: 20_000});
}
/** The recording in the probe's old shape: `t` is the page's clock. */
async function readProbe(page: Page): Promise<Probe> {
  const samples = await witnessOf<Seen>(page, REWARD_WITNESS).samples();
  return {samples: samples.map((s) => ({...s.v, t: s.t}))};
}

/** A red run carries its own evidence: the probe's tail rides the report. */
test.afterEach(async ({page}, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) {
    return;
  }
  // The recording lives on the Node side — it outlives a page that died with the red.
  const samples = (await readProbe(page).catch(() => ({samples: []}))).samples.slice(-4000);
  const ready = await page.evaluate(() => (window as unknown as {__conReady?: () => unknown}).__conReady?.()).catch(() => undefined);
  const evidence = samples.length > 0 || ready !== undefined ? {samples, ready} : undefined;
  if (evidence !== undefined) {
    // A `path` attachment is written to disk beside the screenshot (a `body` one lives only in the report).
    const file = testInfo.outputPath('reward-probe.json');
    fs.writeFileSync(file, JSON.stringify(evidence));
    await testInfo.attach('reward-probe', {path: file, contentType: 'application/json'});
  }
});

function inside(p: {x: number, y: number}, r: Rect | undefined, slack = 2): boolean {
  return r !== undefined && p.x >= r.x - slack && p.x <= r.x + r.w + slack && p.y >= r.y - slack && p.y <= r.y + r.h + slack;
}

const centreOf = (r: Rect | undefined) => r === undefined ? undefined : {x: r.x + r.w / 2, y: r.y + r.h / 2};

/** The probe's px tolerances scale with the profile (1080 = 1). */
const px = (viewport: {width: number}, at1080: number) => Math.max(2, at1080 * viewport.width / 1920);

/**
 * THE LANDING FRAME of a chip: the first sample from which it stays AT REST
 * where it ends — the flight's touchdown is a damped 2.5 px weight over the
 * last 140 ms, and the contact beat fires when that settle is over; the
 * absorb then scales it IN PLACE (its centre no longer moves). The counter's
 * tick is measured against this, never against the chip's last DOM frame,
 * which is the end of its dissolve.
 */
function landingIndex(track: ReadonlyArray<{i: number, c: Chip}>, slack: number): number {
  const end = track[track.length - 1].c;
  let rest = track.length - 1;
  while (rest > 0 && Math.hypot(track[rest - 1].c.x - end.x, track[rest - 1].c.y - end.y) <= slack) {
    rest--;
  }
  return track[rest].i;
}
/**
 * The winner's tile — and whatever the board CHAINS onto it (a greenery's
 * oxygen step can hand out a temperature bonus's ocean): every cell the server
 * asks for, by the server's own prompt ids, until its next demand is not a cell.
 */
async function placeChainedTiles(page: Page, request: APIRequestContext, playerId: string): Promise<number> {
  let placed = 0;
  for (let i = 0; i < 4; i++) {
    const before = (await parliamentWire(request, playerId)).waitingFor;
    if (before?.type !== 'space') {
      return placed;
    }
    await expect.poll(() => placementState(page), {timeout: 40_000, message: `the board is live for cell ${i + 1}`}).not.toBe('none');
    expect(await placeTile(page), `tile ${i + 1} is placed`).toBe(true);
    placed++;
    await expect.poll(async () => (await parliamentWire(request, playerId)).waitingFor?.promptId, {timeout: 30_000, message: `cell ${i + 1} was answered`}).not.toBe(before.promptId);
  }
  return placed;
}

/** At rest a chip's centre is exactly still (the absorb scales it from its centre); the touchdown's own 2.5 px·scale weight is motion. */
const REST_SLACK_PX = 1;
/** The counter may tick one frame before the rest is sampled (a mutation-driven sample) and up to the settle's own tail after it. */
const TICK_WINDOW_BEFORE_MS = 34;
/* Measured on a quiet 1080 box the tick lands ≤ 60 ms after the chip's rest; a 4K page at the tail of a
   two-hour run showed 186 ms (Э9). A quarter second is still «on contact» to the eye (the absorb tail alone is
   ~600 ms) and far from «a number that changed while you were reading». */
const TICK_WINDOW_AFTER_MS = 260;
/**
 * «ON CONTACT» is a fact about the TOKEN, not only about a clock: the counter moved while its chip was still standing on
 * it. A starved renderer (CI's 4K software raster) stretches the absorb's frames, so the tick can come 280–320 ms after
 * the sampled rest (CI run 40306704981) — still under the chip, which is what the eye reads as «the token paid it». A
 * tick past the window AND after the chip has gone is the defect this guards: a number that changed on its own.
 */
function tickRidesTheToken(tickLag: number, tickAt: number, chipLastSample: number): boolean {
  return tickLag <= TICK_WINDOW_AFTER_MS || tickAt <= chipLastSample;
}

/** Every chip's samples in order, by its id. */
function chipTracks(samples: ReadonlyArray<Sample>): Map<string, Array<{i: number, s: Sample, c: Chip}>> {
  const out = new Map<string, Array<{i: number, s: Sample, c: Chip}>>();
  samples.forEach((s, i) => {
    for (const c of s.chips) {
      out.set(c.id, [...(out.get(c.id) ?? []), {i, s, c}]);
    }
  });
  return out;
}

type Case = {
  rx: string;
  fixture: 'parliament-climate-assembly' | 'parliament-aquifer-assembly' | 'parliament-biodome-assembly' | 'parliament-architecture-assembly' | 'parliament-powergrid-assembly';
  /** The rail rows the wave lands on (`production` / `stock` keys), the ruling party's answer last. */
  waves: Array<{channel: 'production' | 'stock', res: 'heat' | 'plants' | 'megacredits', reaction?: boolean}>;
  follow: 'take' | 'pick' | 'tile' | 'none';
  /** The winner's step is the VIEWER's TR step under the ruling Greens: the table's answer (M€) the summary must carry — pinned, so the ПОВЕСТКА witness can never go vacuous. */
  agendaAnswer?: number;
};

const CASES: ReadonlyArray<Case> = [
  {rx: 'RX05', fixture: 'parliament-climate-assembly', waves: [{channel: 'production', res: 'heat'}, {channel: 'production', res: 'megacredits', reaction: true}], follow: 'take', agendaAnswer: 2},
  {rx: 'RX03', fixture: 'parliament-biodome-assembly', waves: [{channel: 'stock', res: 'plants'}], follow: 'tile'},
  {rx: 'RX02', fixture: 'parliament-architecture-assembly', waves: [{channel: 'production', res: 'megacredits'}], follow: 'none'},
  {rx: 'RX04', fixture: 'parliament-powergrid-assembly', waves: [{channel: 'production', res: 'megacredits'}], follow: 'none'},
  {rx: 'RX01', fixture: 'parliament-aquifer-assembly', waves: [], follow: 'pick'},
];

for (const preset of PARLIAMENT_PRESETS) {
  test.describe(`the reward stage (${preset.id})`, () => {
    test.use({viewport: preset.viewport});

    for (const c of CASES) {
      test(`${c.rx}: «this payout» → the wave from the card → the counter ticks on contact → «received» → the follow-up in turn (${c.follow})`, async ({page, request}) => {
        test.setTimeout(420_000);
        // ONE PASS before its sitting (the soft gates): red has passed, blue holds its action menu.
        const {playerId, seats} = await bootFixtureSeats(page, request, c.fixture, {query: preset.query});
        const red = seats[1];
        await armLeakWitness(page);
        const before = await parliamentWire(request, playerId);
        expect(before.game.parliament?.phase, 'no sitting yet').toBeUndefined();
        const viewer = before.thisPlayer.color;

        // ── THE PASS runs the sitting; the walk turns its pages by itself: the reading says «this payout» BEFORE the record.
        await armProbe(page);
        await enterSittingByPass(page, request, playerId);
        const iWin = (await parliamentWire(request, playerId)).game.parliament?.phase?.summary?.winner.player === viewer;
        // The rail AS THE VERDICT READ IT — the generation's income (the pass ran the production phase) already landed.
        await expect.poll(async () => (await readProbe(page)).samples.some((s) => s.stage === 'verdict'), {timeout: 20_000, message: 'the verdict was sampled'}).toBe(true);
        const verdictSample = (await readProbe(page)).samples.find((s) => s.stage === 'verdict')!;
        const rowBefore: Record<string, {prod: string, stock: string}> = verdictSample.rail;
        // A tick is looked for from the verdict on (time, not index — the recording sheds its oldest samples).
        const railFromT = verdictSample.t;

        if (c.waves.length > 0) {
          // ── THE WAVE: chips born on the card's own graphic, travelling to their rows; the counter ticks on contact.
          await expect.poll(async () => (await readProbe(page)).samples.some((s) => s.chips.length > 0), {timeout: 30_000, message: 'the wave left the card'}).toBe(true);
          await waitSittingAtRest(page, 30_000);
          const probe = await readProbe(page);
          const tracks = chipTracks(probe.samples);
          expect(tracks.size, 'chips flew').toBeGreaterThan(0);
          // THE READING BEFORE THE RECORD: the first reward samples read «this payout» (`resolving`) — «received» comes with the touchdown.
          const firstReading = probe.samples.findIndex((s) => s.stage === 'reward' && s.contexts.length > 0);
          expect(firstReading, 'the reward page read what was coming').toBeGreaterThanOrEqual(0);
          expect(probe.samples[firstReading].contexts.every((ctx) => ctx === 'resolving'), `the reading speaks of THIS payout before the record, got ${probe.samples[firstReading].contexts.join(',')}`).toBe(true);
          const own = c.waves.filter((wv) => wv.reaction !== true);
          const reactions = c.waves.filter((wv) => wv.reaction === true);
          const ownIds = new Set<string>();
          let ownLanded = 0;
          for (const wv of own) {
            // The LAW's chip — born from the verdict on (the pass's production income flies the same rows before it).
            const track = Array.from(tracks.values()).find((tr) => tr[0].c.res === wv.res && tr[0].s.t >= railFromT);
            expect(track, `a ${wv.res} chip flew`).toBeDefined();
            ownIds.add(track![0].c.id);
            const first = track![0];
            const last = track![track!.length - 1];
            expect(inside({x: first.c.x, y: first.c.y}, first.s.mech ?? first.s.card, px(preset.viewport, 6)),
              `the ${wv.res} chip is BORN inside the carrier card's printed mechanic (${JSON.stringify({chip: [first.c.x, first.c.y], mech: first.s.mech, card: first.s.card})})`).toBe(true);
            // …and LANDS on its own cell of the rail: the address is physical at both ends.
            const field = wv.channel === 'production' ? 'prod' : 'stock';
            const cell = last.s.cells[wv.res][field];
            expect(inside({x: last.c.x, y: last.c.y}, cell, px(preset.viewport, 10)),
              `the ${wv.res} chip LANDED on the rail's ${field} cell (${JSON.stringify({chip: [last.c.x, last.c.y], cell})})`).toBe(true);
            // The travel is the whole icon → cell distance (a carrier standing beside
            // the rail flies a short, direct chord — the 20 % rule is for a far source).
            const travel = Math.hypot(last.c.x - first.c.x, last.c.y - first.c.y);
            const cc = centreOf(cell);
            const chord = cc === undefined ? Infinity : Math.hypot(cc.x - first.c.x, cc.y - first.c.y);
            expect(travel, `the ${wv.res} chip TRAVELLED (${Math.round(travel)} px; icon → cell ${Math.round(chord)} px; ${preset.viewport.height} px high)`)
              .toBeGreaterThan(Math.min(preset.viewport.height * 0.2, chord * 0.85));
            // THE COUNTER TICKS ON CONTACT: the row's value changes within a few samples of the chip's LANDING frame.
            const was = rowBefore[wv.res][field];
            const tickAt = probe.samples.findIndex((s) => s.t >= railFromT && s.rail[wv.res][field] !== was);
            const landedAt = landingIndex(track!, REST_SLACK_PX);
            ownLanded = Math.max(ownLanded, landedAt);
            expect(tickAt, `the ${wv.res} ${field} counter ticked (was «${was}»)`).toBeGreaterThan(0);
            // Measured in TIME: the sampler is mutation-driven and takes several samples per frame mid-animation.
            const tickLag = probe.samples[tickAt].t - probe.samples[landedAt].t;
            expect(tickLag, `the tick rides the touchdown (tick @${tickAt}, landing @${landedAt}, chip last seen @${last.i}: ${Math.round(tickLag)} ms after the rest)`).toBeGreaterThanOrEqual(-TICK_WINDOW_BEFORE_MS);
            expect(tickRidesTheToken(tickLag, tickAt, last.i), `the tick rides the touchdown — within ${TICK_WINDOW_AFTER_MS} ms of the rest or while the chip still stands on the counter (tick @${tickAt}, landing @${landedAt}, chip last seen @${last.i}: ${Math.round(tickLag)} ms after the rest)`).toBe(true);
            expect(tickAt, 'the counter never moved BEFORE its chip left the card').toBeGreaterThanOrEqual(first.i);
            expect(probe.samples.some((s) => s.deltas[wv.res] > 0), `a delta chip fired on the ${wv.res} row`).toBe(true);
          }
          // THE WINNER'S STEP'S ANSWER (the ruling Greens' M€ for its rating — the server's `summary.agenda.answer`) is
          // told in ПОВЕСТКА, on the ENACTMENT page, after the step's own rating chip — attached to the step, never the
          // reaction chain's story after the sitting (it rose at the end of the reward page before 2026-10-28).
          const agendaAnswer = (await parliamentWire(request, playerId)).game.parliament?.phase?.summary?.agenda?.answer?.stock?.megacredits ?? 0;
          console.log(`[${preset.id} ${c.rx}] the winner's step: ${iWin ? 'the viewer' : 'another seat'} · the table's answer ${agendaAnswer} M€`);
          if (c.agendaAnswer !== undefined) {
            expect(agendaAnswer, 'the fixture\'s winner step is the viewer\'s TR step, answered by the ruling Greens').toBe(c.agendaAnswer);
          }
          if (iWin && agendaAnswer > 0) {
            const ratingTrack = Array.from(tracks.values()).find((tr) => tr[0].c.res === 'rating');
            const answerTracks = Array.from(tracks.values()).filter((tr) => tr[0].c.res === 'megacredits' && tr[0].s.stage === 'enact');
            expect(ratingTrack, 'the step\'s rating chip flew').toBeDefined();
            expect(answerTracks.length, `the Greens' answer to the step (${agendaAnswer} M€) flew on the enactment page — ПОВЕСТКА`).toBeGreaterThan(0);
            const ratingLanded = landingIndex(ratingTrack!, REST_SLACK_PX);
            expect(Math.min(...answerTracks.map((tr) => tr[0].i)), `the answer is born AFTER the rating's own chip landed (@${ratingLanded})`).toBeGreaterThanOrEqual(ratingLanded - 2);
            console.log(`[${preset.id} ${c.rx}] ПОВЕСТКА: ${answerTracks.length} answer chip(s) on the enactment page after the rating (@${ratingLanded})`);
          }
          const reactionIds = new Set<string>();
          for (const wv of reactions) {
            // The answer leaves the plaque once the card's own chips have LANDED (their dissolve may still be running).
            const track = Array.from(tracks.values()).find((tr) => tr[0].c.res === wv.res && !ownIds.has(tr[0].c.id) && tr[0].i >= ownLanded - 2);
            if (track !== undefined) {
              reactionIds.add(track[0].c.id);
            }
            expect(track, `the ruling party's ${wv.res} answer flew AFTER the card's own chips landed (@${ownLanded})`).toBeDefined();
            const first = track![0];
            const last = track![track!.length - 1];
            expect(inside({x: first.c.x, y: first.c.y}, first.s.ruler, px(preset.viewport, 8)), `the answer is BORN on the ruling party's plaque (${JSON.stringify({chip: [first.c.x, first.c.y], ruler: first.s.ruler})})`).toBe(true);
            const field = wv.channel === 'production' ? 'prod' : 'stock';
            expect(inside({x: last.c.x, y: last.c.y}, last.s.cells[wv.res][field], px(preset.viewport, 10)), `the answer LANDED on the rail's ${wv.res} ${field} cell`).toBe(true);
          }
          // THE REWARD PAGE HELD WHILE **ITS OWN** CHIPS FLEW (a step that arrived with the record waits its
          // turn); a landed chip's dissolve may overlap the next page's entry — the decision was made at the
          // landing. Scoped to the resolution's own payout and the ruling party's answer on purpose: the AGENDA
          // STEP's bonus is a beat of ПОВЕСТКА and leaves the reached STEP (not the carrier card) on the
          // enactment page — that is the documented order, not a page that failed to hold. What is asked of
          // EVERY chip instead is that its whole flight happened on ONE page: no chip may straddle a change.
          for (const [id, tr] of tracks) {
            const landedAt = landingIndex(tr, REST_SLACK_PX);
            const flew = tr.filter((p) => p.i < landedAt);
            if (flew.length === 0) {
              continue;
            }
            const pages = Array.from(new Set(flew.map((p) => p.s.stage)));
            expect(pages.length, `chip ${id} flew on ONE page (${pages.join(', ')}; landing @${landedAt})`).toBe(1);
            if (ownIds.has(id) || reactionIds.has(id)) {
              expect(pages[0], `the reward page stood while chip ${id} flew (landing @${landedAt})`).toBe('reward');
            }
          }
          // …and nothing of the parliament or the wave is held once the page has rested — read LIVE until it RELEASES
          // (a sample can lag a release by one tick). The walk turns to the RESULTS page on its own once the reward
          // page has rested, and that page's own beat (`parliament-sitting:results`) is its hold, not a leak of this
          // one: by the time the probe above has been read, a law with no follow-up (RX02, RX04) is already there —
          // 6 of 12 «leaks» at one worker were that. THE REACTION CHAIN IS WAITED OUT TOO (iteration 6 — a party is a
          // reactor): the Greens' M€ for the winner's TR step is a record no wave of the sitting declares, so the
          // framework's own chain rises the charter at the rail's edge a beat AFTER the plaque's chip has landed —
          // `waitSittingAtRest` reads «rest» inside that gap; its hold (`card-reaction`) and the tokens it flies release
          // on their own within the chain's budget. A red names what stands: the holds, the rail's held rewards, the
          // reward beat and the flights' own trail.
          type Ready = {holds: Array<string>, transfer: unknown, railReward: unknown, parliamentReward: unknown, scaleStory: unknown};
          const readyNow = () => page.evaluate(() => (window as unknown as {__conReady: () => Ready}).__conReady());
          const restHoldsOf = (ready: Ready) => ready.holds
            .filter((h) => (h.startsWith('parliament-sitting') && !h.startsWith('parliament-sitting:results')) || h.startsWith('resource-transfer') || h.startsWith('card-reaction'));
          try {
            await expect.poll(async () => restHoldsOf(await readyNow()), {timeout: 20_000}).toEqual([]);
          } catch (e) {
            const ready = await readyNow();
            throw new Error(`every hold released at rest — still standing: ${restHoldsOf(ready).join(', ')}\n${JSON.stringify({holds: ready.holds, railReward: ready.railReward, parliamentReward: ready.parliamentReward, scaleStory: ready.scaleStory}, null, 1)}\n${JSON.stringify(ready.transfer, null, 1)}\n${String(e)}`);
          }
        }
        await shoot(page, preset.id, `${c.rx}-02-after-wave`);

        // ── THE FOLLOW-UP, in turn.
        if (c.follow === 'take') {
          await expect(page.locator('.con-parl [data-embed-slot="parliament-stage"] .con-extdraw--embedded'), 'the take stands in the zone').toHaveCount(1, {timeout: 30_000});
          const probe = await readProbe(page);
          const firstTake = probe.samples.findIndex((s) => s.extdraw > 0);
          for (const wv of c.waves) {
            const field = wv.channel === 'production' ? 'prod' : 'stock';
            const was = rowBefore[wv.res][field];
            const tickAt = probe.samples.findIndex((s) => s.t >= railFromT && s.rail[wv.res][field] !== was);
            expect(firstTake, `the take DEALT only after the ${wv.res} chip had landed (take @${firstTake}, tick @${tickAt})`).toBeGreaterThanOrEqual(tickAt);
          }
          await expect(page.locator('.con-extdraw__source'), 'no second source dock beside the carrier').toBeHidden();
          // WHO pays is the carrier standing beside the take — the resolution's own card, named and drawn; the status line says
          // what is left to do and how much («Заберите карты: 2»), never the cause a second time (its sentence was cut mid-word there).
          await expect(page.locator('.con-extdraw__cause'), 'no cause plate inside the stage').toHaveCount(0);
          await expect(page.locator('.con-extdraw__status-cause'), 'the line repeats no cause').toHaveCount(0);
          await expect(page.locator('.con-extdraw__status')).toContainText(/карт|card/i);
          expect((await crumbText(page)).toUpperCase()).toMatch(/ПОЛУЧЕНИЕ|INTAKE/);
          await settle(page, {timeoutMs: 30_000});
          // THE DEAL IS A 3D TURN — the JOURNEY, read off the recording: the take's cards flew as bodies turned on their
          // flip (`rotateY` written there — never an image swap) and were BORN face-down. That the turn passes through
          // every angle is the director's tween, proven on the animation clock (`tests/client/console/cardDealTurn.spec.ts`):
          // the whole turn is ≈ 231 ms, and whether a painted frame lands inside it is the renderer's speed — a 300 ms
          // software frame went 170° → 2° in one tick (CI 43998786293) and a «mid-angle sample» called a real turn a snap.
          const deals = (await readProbe(page)).samples.flatMap((s) => s.deals).filter((r) => r >= 0);
          expect(deals.length, 'the take\'s cards flew as bodies turned on their flip (a rotateY written on it)').toBeGreaterThan(0);
          expect(deals.some((r) => r >= 160), `the deal was BORN face-down (rotateY samples ${deals.slice(0, 12).map(Math.round).join(',')}…)`).toBe(true);
          await expectParliamentFits(page, `${preset.id} ${c.rx} take`);
          await shoot(page, preset.id, `${c.rx}-03-take`);
          // L3 = the SOURCE: the resolution's own inspector opens over the stage.
          await press(page, 'KeyC', 1200);
          await expect(page.locator('dialog.con-zoom[open].con-zoom--parliament'), 'L3 opens the carrier resolution fullscreen').toHaveCount(1, {timeout: 10_000});
          await shoot(page, preset.id, `${c.rx}-04-source`);
          await press(page, 'Escape', 1200);
          await expect(page.locator('dialog.con-zoom[open]')).toHaveCount(0, {timeout: 10_000});
          await expect(page.locator('.con-parl [data-embed-slot="parliament-stage"] .con-extdraw--embedded'), 'the take survived the round trip').toHaveCount(1);
          // A takes ONE: the survivor re-seats CENTRED — only after the landing.
          const total = await page.locator('.con-extdraw .con-cards__slot').count();
          expect(total).toBeGreaterThan(1);
          await press(page, 'Enter', 600);
          await expect.poll(() => page.locator('.con-extdraw .con-cards__slot').count(), {timeout: 20_000}).toBe(total - 1);
          await expect.poll(() => page.locator('.con-handdelivery-layer .con-deal-proxy').count(), {timeout: 20_000}).toBe(0);
          await settle(page, {timeoutMs: 20_000});
          // Measured at REST (`readSettled`): the re-seat's glide over, the same boxes two frames apart.
          const centred = await readSettled(page, () => page.evaluate(() => {
            const row = document.querySelector('.con-extdraw__row');
            const slots = Array.from(document.querySelectorAll('.con-extdraw .con-cards__slot'));
            if (row === null || slots.length === 0) {
              return {ok: false, why: 'no row'};
            }
            const r = row.getBoundingClientRect();
            const first = slots[0].getBoundingClientRect();
            const last = slots[slots.length - 1].getBoundingClientRect();
            const groupCentre = (first.left + last.right) / 2;
            const rowCentre = r.left + r.width / 2;
            return {ok: Math.abs(groupCentre - rowCentre) < 6, why: `group ${Math.round(groupCentre)} vs row ${Math.round(rowCentre)}`};
          }), {message: 'the survivors\' row'});
          expect(centred.ok, `the survivors stand centred after the landing (${centred.why})`).toBe(true);
          await expect(page.locator('.con-extdraw__status')).toContainText(/Забрано|Taken/i);
          await shoot(page, preset.id, `${c.rx}-05-after-take`);
          expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-extdraw').count() === 0, {tries: 8, settleMs: 2200}), 'the rest is taken').toBe(true);
          await settle(page, {timeoutMs: 30_000});
          await expect.poll(() => sittingStep(page), {timeout: 20_000}).toMatch(/received|waiting/);
          await answerAsksAs(request, red);
        }
        if (c.follow === 'pick') {
          await expect(page.locator('.con-parl [data-embed-slot="parliament-stage"] .con-task'), 'the recipient pick stands in the zone').toHaveCount(1, {timeout: 30_000});
          expect((await crumbText(page)).toUpperCase()).toMatch(/ВЫБОР|CHOICE/);
          await settle(page, {timeoutMs: 20_000});
          await expectParliamentFits(page, `${preset.id} ${c.rx} pick`);
          await shoot(page, preset.id, `${c.rx}-03-pick`);
          // A on the recipient: act → verify → retry (tests.md). One A in six went nowhere at one worker — consumed by
          // the console, nothing sent, the pick standing with «A ВЫБРАТЬ» 30 s later. A retry fires ONLY when the press
          // moved nothing at all (no record, no request in flight, no hold — the receive scene raises one), so it can
          // never land on what an answered pick opens; each swallowed press names the state it met.
          const pickLive = page.locator('.con-parl [data-embed-slot="parliament-stage"] .con-task .con-cards__slot--focused');
          await expect(pickLive, 'the pick is live — a focused candidate, no arrival / pick beat holding it').toHaveCount(1, {timeout: 15_000});
          const paidOut = async () => ((await parliamentWire(request, playerId)).game.parliament?.phase?.outcomes ?? []).some((o) => o.player === viewer && o.kind === 'cardResource');
          // THE PRESS REACHED THE SERVER — a POST of the answer, or its record. «Any hold stands» is not that witness: the
          // sitting's own reward page keeps holds of its own up while the pick waits, so a swallowed A read as «moved»,
          // no retry followed, and the record never came (CI 2026-11-03, deck-handheld RX01: `paidOut` false for 30 s).
          let answerPosts = 0;
          const onAnswer = (r: {method: () => string, url: () => string}) => {
            if (r.method() === 'POST' && /\/player\/input/.test(r.url())) {
              answerPosts++;
            }
          };
          page.on('request', onAnswer);
          const moved = async () => answerPosts > 0 || await paidOut();
          const swallowed: Array<string> = [];
          let answered = false;
          for (let attempt = 0; attempt < 3 && !answered; attempt++) {
            answered = await pressUntil(page, 'Enter', moved, {tries: 1, settleMs: 2500});
            if (!answered) {
              swallowed.push(await page.evaluate(() => {
                const w = window as unknown as {
                  __conReady?: () => {input: {seq: number, last?: {code: string, outcome: string}}, holds: Array<string>, outcome?: unknown},
                  __conPromptSequence?: () => {settleLeftMs: number, current?: {key: string}},
                };
                const r = w.__conReady?.();
                const s = w.__conPromptSequence?.();
                return JSON.stringify({
                  input: r?.input, holds: r?.holds, outcome: r?.outcome, settleLeft: s?.settleLeftMs, prompt: s?.current?.key,
                  focused: document.querySelectorAll('.con-parl [data-embed-slot="parliament-stage"] .con-cards__slot--focused').length,
                  held: document.querySelectorAll('.con-parl [data-embed-slot="parliament-stage"] .con-cards__verdictbar--held').length,
                });
              }));
            }
          }
          if (swallowed.length > 0) {
            console.log(`[${preset.id} ${c.rx}] the recipient pick swallowed ${swallowed.length} press(es): ${swallowed.join(' · ')}`);
          }
          page.off('request', onAnswer);
          expect(answered, `A on the recipient pick reaches the server (swallowed: ${swallowed.join(' · ')})`).toBe(true);
          // The chip lands on the chosen card; the record is in.
          await expect.poll(paidOut, {timeout: 30_000}).toBe(true);
          await settle(page, {timeoutMs: 30_000});
        }
        if (c.follow === 'tile' || (c.follow === 'pick' && iWin)) {
          // ── THE WINNER'S TILE (v2): the reward page STOPS on the tile behind «К полю» — the board is NOT live until the
          //    player's own press; the frame comes BACK to the reward stage in its «received» pose.
          await expect.poll(() => sittingStep(page), {timeout: 40_000}).toBe('placement');
          // v5: the tile is a chip of the BAND; the door's verb stays on the command bar.
          await expect(page.locator('.con-band [data-parl-band-chip="tile"]'), 'the band names the tile').toHaveCount(1);
          await expect.poll(() => hotVerb(page), {timeout: 10_000}).toMatch(/К полю|Onto the board/i);
          await settle(page, {timeoutMs: 20_000});
          const probe = await readProbe(page);
          expect(probe.samples.some((s) => s.placing), 'the board never went live by itself').toBe(false);
          await shoot(page, preset.id, `${c.rx}-05-door`);
          await press(page, 'Enter', 800);
          await expect.poll(() => page.evaluate(() => document.querySelector('.con-board--placing, .con-board--locked') !== null), {timeout: 40_000, message: 'the board is live after the press'}).toBe(true);
          await expect(parliament(page), 'the sitting stepped aside for the board').toHaveCount(0, {timeout: 20_000});
          await shoot(page, preset.id, `${c.rx}-06-board`);
          const placed = await placeChainedTiles(page, request, playerId);
          expect(placed, 'the winner\'s tile (and any cell the board chained onto it) is placed').toBeGreaterThan(0);
          console.log(`[${c.rx}] cells placed: ${placed}`);
          await expect(parliament(page), 'the sitting is back').toHaveCount(1, {timeout: 60_000});
          await expect.poll(async () => (await readProbe(page)).samples.some((s) => s.parl && s.stage === 'reward' && s.winner === 'applied'),
            {timeout: 30_000, message: 'the reward stage showed the tile\'s receipt (the winner reading applied) on the way back'}).toBe(true);
          await shoot(page, preset.id, `${c.rx}-07-after-tile`);
          // The OTHER seat may still owe its own pick: the reward page WAITS on it, naming the seat with its chip.
          const redWire = await parliamentWire(request, red);
          if (redWire.waitingFor?.type === 'card') {
            await expect.poll(() => sittingStep(page), {timeout: 20_000}).toBe('waiting');
            await expect(page.locator('.con-band [data-sit-asking]'), 'the band waits on the other seat — the law asks it (the one honest wait of a sitting)').toHaveCount(1);
            await expectParliamentFits(page, `${preset.id} ${c.rx} waiting`);
            await shoot(page, preset.id, `${c.rx}-07b-waiting`);
            await answerAsksAs(request, red);
          }
          await expect.poll(() => sittingStage(page), {timeout: 60_000}).toBe('results');
          await shoot(page, preset.id, `${c.rx}-07c-results`);
        }
        if (c.follow === 'none') {
          // A resolution that asks nothing: the adjourn arrived WITH the record — the results enter after the wave has LANDED.
          await expect.poll(() => sittingStage(page), {timeout: 60_000}).toBe('results');
          const probe = await readProbe(page);
          const firstRenewal = probe.samples.findIndex((s) => s.stage === 'renewal');
          // THE TABLE AS IT STOOD (registry R-25в): the server refreshed the slots with the adjourn, yet every
          // sample of the HELD reward pose still shows the losers with their delegate counts — the columns
          // change only when the renewal enters and its beat moves them.
          // The base is the table AS THE REWARD PAGE FOUND IT: the enactment legitimately empties the winner's
          // home one page earlier (that IS the beat), and what R-25в forbids is the ADJOURN's refresh reaching
          // the columns while the reward pose still holds.
          const rewardSamples = probe.samples.filter((s) => s.parl && s.stage === 'reward');
          const tableBefore = rewardSamples[0]?.slots ?? '';
          expect(tableBefore, 'the probe saw the table under the reward pose').not.toBe('');
          const changedUnderHold = probe.samples.slice(0, Math.max(0, firstRenewal)).filter((s) => s.parl && s.stage === 'reward' && s.slots !== tableBefore);
          expect(changedUnderHold.length, `the columns kept the table as it stood under the held reward pose (${changedUnderHold.length} samples showed ${changedUnderHold[0]?.slots} instead of ${tableBefore})`).toBe(0);
          for (const wv of c.waves) {
            const field = wv.channel === 'production' ? 'prod' : 'stock';
            const was = rowBefore[wv.res][field];
            const tickAt = probe.samples.findIndex((s) => s.t >= railFromT && s.rail[wv.res][field] !== was);
            expect(firstRenewal, `the renewal entered only after the ${wv.res} chip had landed (renewal @${firstRenewal}, tick @${tickAt})`).toBeGreaterThanOrEqual(tickAt);
          }
          await shoot(page, preset.id, `${c.rx}-06-results`);
        }

        // ── AT REST: the record reads «received», nothing is held, nothing sticks out.
        await waitSittingAtRest(page, 30_000);
        await settle(page, {timeoutMs: 30_000});
        const contextsAfter = await page.locator('.con-band [data-yield-context]').evaluateAll((els) => els.map((el) => el.getAttribute('data-yield-context')));
        if (contextsAfter.length > 0 && await sittingStage(page) === 'reward') {
          expect(contextsAfter.every((ctx) => ctx === 'applied'), `the reading says «received» at rest, got ${contextsAfter.join(',')}`).toBe(true);
          await expect(page.locator('.con-band [data-parl-band-state]')).toHaveText(/Получено|Received/i);
        }
        await expectParliamentFits(page, `${preset.id} ${c.rx} rest`);
        await shoot(page, preset.id, `${c.rx}-08-rest`);
        expect(await strandedReports(page)).toEqual([]);
      });
    }
  });
}

test.describe('the big draw on the Deck (deck-handheld)', () => {
  test.use({viewport: {width: 1280, height: 800}});

  test('six owed cards deal into the stage\'s zone in TWO rows at a readable size — nothing trimmed, nothing scrolls, no second source, no ghost', async ({page, request}) => {
    test.setTimeout(240_000);
    const {playerId} = await bootFixtureSeats(page, request, 'parliament-climate-big', {query: '&consoleProfile=handheld', landing: 'prompt'});
    await armLeakWitness(page);
    expect((await parliamentWire(request, playerId)).waitingFor?.type).toBe('card');
    await expect(mandatoryPlate(page)).toHaveCount(1, {timeout: 30_000});
    expect(await openMandatoryAnnounce(page)).toBe(true);
    await expect(page.locator('.con-parl [data-embed-slot="parliament-stage"] .con-extdraw--embedded')).toHaveCount(1, {timeout: 30_000});
    await expect(page.locator('.con-extdraw .con-cards__slot')).toHaveCount(6, {timeout: 30_000});
    await settle(page, {timeoutMs: 30_000});
    const shape = await readSettled(page, () => page.evaluate(() => {
      const row = document.querySelector<HTMLElement>('.con-extdraw__row');
      const zone = document.querySelector('.con-sit__zone--on')?.getBoundingClientRect();
      const slots = Array.from(document.querySelectorAll<HTMLElement>('.con-extdraw .con-cards__slot')).map((el) => el.getBoundingClientRect());
      // A ROW is a cluster of tops: the focused card rides a few px higher on its own emphasis, and that is not a row.
      const tops = slots.map((r) => r.top).sort((a, b) => a - b).reduce<Array<number>>((rows, top) => {
        if (rows.length === 0 || top - rows[rows.length - 1] > 24) {
          rows.push(top);
        }
        return rows;
      }, []);
      const insideZone = zone === undefined ? false : slots.every((r) => r.left >= zone.left - 1 && r.right <= zone.right + 1 && r.top >= zone.top - 1 && r.bottom <= zone.bottom + 1);
      return {perRow: row?.style.getPropertyValue('--con-ws-stage-per-row') ?? '', rows: tops.length, insideZone, minW: Math.min(...slots.map((r) => r.width))};
    }), {message: 'the big draw\'s rows'});
    expect(shape.rows, `two rows (slot tops: ${shape.rows}, per-row ${shape.perRow})`).toBe(2);
    expect(shape.insideZone, 'every card inside the zone').toBe(true);
    expect(shape.minW, 'a readable card (≥ 96 px wide on the Deck)').toBeGreaterThan(96);
    await expect(page.locator('.con-extdraw__source')).toBeHidden();
    await expect(page.locator('.con-extdraw__cause')).toHaveCount(0);
    await expectParliamentFits(page, 'deck big draw');
    await shoot(page, 'deck-handheld', 'RX05-big-draw');
    expect(await strandedReports(page)).toEqual([]);
  });
});

test.describe('the Agenda step\'s TR bonus (standard-1080)', () => {
  test.use({viewport: {width: 1920, height: 1080}});

  test('the rating is HELD on the rail through the announce and the verdict, and flies from the reached step once the marker has settled', async ({page, request}) => {
    test.setTimeout(300_000);
    // Blue at Agenda 3 wins Climate Research: the step reached is a TR step.
    const {playerId, seats} = await bootFixtureSeats(page, request, 'parliament-climate-vote', {query: '&consoleProfile=auto', landing: 'board'});
    const red = seats[1];
    const trBefore = (await parliamentWire(request, playerId)).thisPlayer.terraformRating;
    await armProbe(page);
    // The generation ends over the API: both seats pass — the political phase starts and the viewer's client learns it through the poll.
    await passAs(request, playerId);
    await expect.poll(async () => (await parliamentWire(request, red)).waitingFor?.type, {timeout: 20_000}).toBe('or');
    await passAs(request, red);
    const t0 = Date.now();
    const since = () => `${((Date.now() - t0) / 1000).toFixed(1)} s after the phase began`;
    // THE LAST PASS RAN THE SITTING (the soft gates): the server has moved the marker and paid — the step it reached is
    // a TR step — while the viewer's screen has not shown any of it yet.
    await expect.poll(async () => (await parliamentWire(request, playerId)).game.parliament?.phase?.summary?.agenda?.bonus,
      {timeout: 30_000}).toBe('tr');
    const wire = await parliamentWire(request, playerId);
    expect(wire.thisPlayer.terraformRating, 'the server paid the rating with the pass').toBe(trBefore + 1);
    await awaitSittingUp(page);
    console.log(`[tr-bonus] the sitting is up ${since()}`);
    expect(await turnTo(page, 'enact')).toBe(true);
    console.log(`[tr-bonus] the enactment page ${since()}`);
    // THE HOLD: the HUD said the old rating while the plate stood and the verdict was read (the samples).
    const held = (await readProbe(page)).samples.filter((s) => s.plate || s.stage === 'verdict');
    expect(held.length, 'the plate / the verdict was sampled').toBeGreaterThan(0);
    expect(held.every((s) => s.tr === String(trBefore)), `still held through the plate and the verdict (${[...new Set(held.map((s) => s.tr))].join(',')})`).toBe(true);
    // The glide, then the chip: the rating ticks on the chip's contact.
    await expect(page.locator('.con-res .con-score__value--tr')).toHaveText(String(trBefore + 1), {timeout: 20_000});
    await waitSittingAtRest(page, 20_000);
    const probe = await readProbe(page);
    const track = Array.from(chipTracks(probe.samples).values()).find((tr) => tr[0].c.res === 'rating');
    const ledger = await page.evaluate(() => JSON.stringify((window as unknown as {__conReady: () => {parliamentReward: unknown}}).__conReady().parliamentReward));
    expect(track, `a rating chip flew (${since()}; ledger ${ledger})`).toBeDefined();
    const first = track![0];
    const last = track![track!.length - 1];
    // The reached step's box, read at REST — without the settle: the walk goes on by itself here, and its own page
    // beats may stand while the Agenda track (which they never move) is measured.
    const stepRect = await readSettled(page, () => page.evaluate((step) => {
      const el = document.querySelector(`.con-parl__step[data-step="${step}"]`);
      const r = el?.getBoundingClientRect();
      return r === undefined ? undefined : {x: r.left, y: r.top, w: r.width, h: r.height};
    }, wire.game.parliament?.phase?.summary?.agenda?.to), {settle: false, message: 'the reached Agenda step'});
    expect(inside({x: first.c.x, y: first.c.y}, stepRect, 10), `the chip is BORN on the reached Agenda step (${JSON.stringify({chip: [first.c.x, first.c.y], step: stepRect})})`).toBe(true);
    expect(inside({x: last.c.x, y: last.c.y}, last.s.trCell, 10), `the chip LANDED on the rail's rating cell (${JSON.stringify({chip: [last.c.x, last.c.y], cell: last.s.trCell})})`).toBe(true);
    const tickAt = probe.samples.findIndex((s) => s.tr === String(trBefore + 1));
    const landedAt = landingIndex(track!, REST_SLACK_PX);
    const tickLag = probe.samples[tickAt].t - probe.samples[landedAt].t;
    expect(tickLag, `the rating ticks on the chip's contact (tick @${tickAt}, landing @${landedAt}, chip last @${last.i}: ${Math.round(tickLag)} ms after the rest)`).toBeGreaterThanOrEqual(-TICK_WINDOW_BEFORE_MS);
    expect(tickRidesTheToken(tickLag, tickAt, last.i), `the rating ticks on the chip's contact — within ${TICK_WINDOW_AFTER_MS} ms of the rest or while the chip still stands on the cell (tick @${tickAt}, landing @${landedAt}, chip last @${last.i}: ${Math.round(tickLag)} ms after the rest)`).toBe(true);
    expect(probe.samples.some((s) => s.deltas.rating > 0), 'the rating\'s delta chip fired').toBe(true);
    expect(['enact', 'reward', 'results'], 'the walk went on by itself after the flight (v2)').toContain(await sittingStage(page));
    await shoot(page, 'standard-1080', 'RX05-tr-bonus-landed');
  });

  test('the Agenda step\'s CARD bonus: the card the step pays reaches the hand PHYSICALLY (a deck deal or the cover lifting off the step), never as a number that changed', async ({page, request}) => {
    test.setTimeout(300_000);
    // Blue at Agenda 6 wins Climate Research: the step reached (7) is a CARD step.
    const {playerId, seats} = await bootFixtureSeats(page, request, 'parliament-climate-cardstep', {query: '&consoleProfile=auto', landing: 'board'});
    const red = seats[1];
    const handBefore = (await parliamentWire(request, playerId)).thisPlayer.cardsInHandNbr;
    await armLeakWitness(page);
    await armProbe(page);
    await passAs(request, playerId);
    await expect.poll(async () => (await parliamentWire(request, red)).waitingFor?.type, {timeout: 20_000}).toBe('or');
    await passAs(request, red);
    const t0 = Date.now();
    const since = () => `${((Date.now() - t0) / 1000).toFixed(1)} s after the phase began`;
    // THE LAST PASS RAN THE SITTING (the soft gates): the step the marker reached is a CARD step, and the server has dealt it.
    await expect.poll(async () => (await parliamentWire(request, playerId)).game.parliament?.phase?.summary?.agenda?.bonus,
      {timeout: 30_000}).toBe('card');
    expect((await parliamentWire(request, playerId)).thisPlayer.cardsInHandNbr, 'the server dealt the card with the pass').toBe(handBefore + 1);
    await awaitSittingUp(page);
    console.log(`[card-bonus] the sitting is up ${since()}`);
    expect(await turnTo(page, 'enact')).toBe(true);
    console.log(`[card-bonus] the enactment page ${since()}`);
    // THE PARK: nothing presented the card while the plate stood or the verdict was read — the dock said the old total.
    const parked = (await readProbe(page)).samples.filter((s) => s.plate || s.stage === 'verdict');
    expect(parked.length, 'the plate / the verdict was sampled').toBeGreaterThan(0);
    expect(parked.every((s) => s.hand === String(handBefore)), 'the dock holds the old total through the plate and the verdict').toBe(true);
    // The glide lands on the card step → the cover lifts off it → the card opens over the sitting → A takes it to the dock.
    await expect(page.locator('.con-reveal, dialog.con-zoom[open]'), 'the step\'s card is presented after the glide').toHaveCount(1, {timeout: 30_000});
    // «ПРИЁМКА» (2026-11-02): received IN the sitting — the reveal stands in the draw stage, a layer of the enactment
    // page, and the walk waits there for the take.
    await expect(page.locator('.con-parl [data-sit-draw-layer] [data-parl-draw] .con-reveal--embedded'), 'the card stands in the sitting\'s draw stage').toHaveCount(1);
    expect(await sittingStage(page), 'the walk waits on the enactment page for the take').toBe('enact');
    await shoot(page, 'standard-1080', 'RX05-card-bonus-reveal');
    expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-reveal, dialog.con-zoom[open]').count() === 0, {tries: 6, settleMs: 1500}), 'A takes the card').toBe(true);
    await expect.poll(() => page.locator('[data-hand-total]').getAttribute('data-hand-total'), {timeout: 30_000}).toBe(String(handBefore + 1));
    await waitSittingAtRest(page, 30_000);
    await settle(page, {timeoutMs: 30_000});
    const probe = await readProbe(page);
    const s = probe.samples;
    const at = (pred: (x: Sample) => boolean) => s.findIndex(pred);
    const t = (i: number) => i < 0 ? 'never' : `${Math.round(s[i].t - s[0].t)} ms`;
    const firstDeal = at((x) => x.deckdraw !== '');
    const firstCover = at((x) => x.cover);
    const firstReveal = at((x) => x.reveal);
    const firstShown = at((x) => x.shown);
    const firstPlate = at((x) => x.plate);
    const firstSitting = at((x) => x.parl);
    const firstEnact = at((x) => x.stage === 'enact');
    const handTick = at((x) => x.hand === String(handBefore + 1));
    console.log(`[card-bonus] timeline: plate ${t(firstPlate)} · sitting ${t(firstSitting)} · enact ${t(firstEnact)} · deck deal ${t(firstDeal)} · cover lift ${t(firstCover)} · reveal mounted ${t(firstReveal)} · card shown ${t(firstShown)} · hand +1 ${t(handTick)}`);
    const sceneDiag = await page.evaluate(() => JSON.stringify((window as unknown as {__conReady: () => {cardBonus: unknown, parliamentReward: unknown}}).__conReady().cardBonus));
    expect(firstDeal, 'the deck never dealt it — the card was dealt with the summary, its source is the step').toBe(-1);
    expect(firstCover, `the cover lifted off the step (scene ${sceneDiag})`).toBeGreaterThanOrEqual(0);
    expect(firstCover, 'the cover lifted only on the enactment page').toBeGreaterThan(firstEnact);
    // The reveal overlay MOUNTS veiled under the scene; the CARD itself is SHOWN (the scene unveiled — since TR57 the lone
    // reward card is the standalone scene and the fullscreen viewer is X's) only once the cover has lifted.
    expect(firstShown, 'the card is shown only after the lift (the viewer, or the scene unveiled)').toBeGreaterThanOrEqual(firstCover);
    if (firstPlate >= 0) {
      expect(firstPlate, 'the plate came first — nothing presented the card over it').toBeLessThan(firstCover);
    }
    expect(firstReveal, 'nothing presented the card before the enactment page').toBeGreaterThan(firstEnact);
    expect(handTick, 'the dock ticked after the card was taken').toBeGreaterThan(firstShown);
    expect(['enact', 'reward', 'results'], 'the walk went on by itself (v2)').toContain(await sittingStage(page));
    await shoot(page, 'standard-1080', 'RX05-card-bonus-landed');
    expect(await strandedReports(page)).toEqual([]);
  });
});
