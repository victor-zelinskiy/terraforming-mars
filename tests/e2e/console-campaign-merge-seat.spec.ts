import {expect, test, Page, APIRequestContext} from './consoleTest';
import {campaignModelAs, createCampaign, devCommit, launchMission} from './campaignFixtures';
import {
  answerPrompt, fetchPlayerModel, openConsole, pickCards, press, sendPlayerInput, submitSummary, syncClient, takeRevealCards,
  waitQueueIdle, walkToSummary,
} from './consoleStart';
import {armWitness, Witness} from './witness';
import {ObservedSample} from './observeCore';
import {startShelfFaceSelector} from './startShelfFace';

/**
 * THE CAMPAIGN MERGE WHOSE PLAY DRAWS — the field road of FREEZE ZERO stage 8 (box game 3021, seed ap0:3021: mission
 * 2, Ecoline the lineage, Pharmacy Union merged on top; CI game 594 is the second road).
 *
 * What the field saw: the merge card's play preview was never asked, so its draw («reveal until a science card») was
 * undeclared at the press; no effect-source seat stood, the hero flew Pharmacy Union to «РАЗЫГРАНО», and the answer's
 * reveal asked the seat to EMERGE it from a shelf face the shelf does not paint before the hero's reveal — two ticks,
 * then «[start-emerge] degraded to teleport» (a note nobody counted) and the card simply stood in its seat. Where the
 * face was found, the seat card was unveiled at the START of the reseat flight: two of the card for the whole flight.
 *
 * The laws this spec observes on the real page, on BOTH roads a press can take:
 *  · DECLARED — the merge card's preview is in before the press: the seat stands from the press and the hero flies
 *    INTO it (the merge plays exactly like the corporation play `start-effect-flow-probe` already pins);
 *  · UNDECLARED — the preview held back until after the press (the road a press made before its preview returned
 *    takes, and the one a draw no preview announces takes — Point Luna's own Earth tag, CI game 594): the ANSWER seats
 *    it — the hero lifts only once the server has answered, so it still flies INTO the seat;
 *  · on both, ONE FLIGHT: whenever the hero was in the air its seat stood, and nothing re-seated the card before the
 *    step presented; ONE PICTURE of the card, read in PAINT (the seat's opacity times its ancestors') — no recorded
 *    state, the settle home included, paints the seat's Pharmacy Union beside another of it, and in the frame the hero's
 *    proxy goes the seat stands painted whole (≥ .97 — the hand-over is two identical frames, never a fade-in);
 *    the reveal presents in the workspace's zone with the card in its seat; and no untold story is said — no
 *    `[invariant] start-emerge:…`, no `[start-emerge]`, no ceiling of the emerge's face or of the hero's landing place.
 *
 * The other seat («Bruno» or «Alice», whichever was not dealt the card) is answered over the API.
 */
const MERGED = 'Pharmacy Union';

type Box = {x: number, y: number, w: number};
/** One recorded state of the merge, in the task that wrote it. */
type MergeSeen = {
  /** The seat of the merged card stands (mounted). */
  seat: boolean,
  /**
   * The seat card's PAINTED opacity — its own computed opacity times every ancestor's (two decimals; 0 with no seat):
   * what the frame shows, never what a class says. A hold class SNAPS the card under its proxy; a fade under it (the
   * seat's own transition, a zone still entering) is a crossfade — two pictures — and a dip at the hand-over.
   */
  seatOpacity: number,
  /** …the seat paints its card at all (`seatOpacity > 0`) — a picture of it. */
  seatPainted: boolean,
  seatBox: Box | null,
  /** The played hero's proxy in the air — the press's own flight. */
  heroProxies: Array<Box>,
  /** The start dock's proxies in the air — a reseat (the emerge out of the shelf, the settle into it). */
  reseats: Array<Box>,
  /**
   * The merged card's face stands painted on «РАЗЫГРАНО» — the face the shelf PAINTS for it (`startShelfFaceSelector`:
   * the top slot that SHOWS it, or its depth strip), never the face under the slot that merely keeps its key.
   */
  shelfFace: boolean,
  /**
   * The card the slot KEYED by the merged card paints instead of it, while that slot is painted ('' when it paints the
   * merged card or nothing): the loan — the card presides in the seat, the slot keeps its key for the flight home and
   * shows the card beneath. Recorded so a red names the shelf as it was painted.
   */
  loanShows: string,
  /** The reveal presents inside the start workspace's zone. */
  revealInZone: boolean,
};

/** What the start's press knows of its play right now (the scene's read-only probe — `__conStartDiag().press`). */
type PressKnowledge = {previews: Array<string>, draws: Record<string, number>};

function gameAgeOf(model: unknown): number {
  return (model as {game?: {gameAge?: number}}).game?.gameAge ?? -1;
}

async function pressKnowledge(page: Page): Promise<PressKnowledge | null> {
  return page.evaluate(() => {
    const diag = (window as unknown as {__conStartDiag?: () => {press?: PressKnowledge}}).__conStartDiag;
    return diag?.()?.press ?? null;
  });
}

/**
 * Mission 2 up to the merge press: the campaign (mission 1 committed by the dev door — Ecoline · Helion the lineages;
 * mission 2 deals Pharmacy Union off the top of the corporation deck), the viewer who was dealt it, the wizard, and the
 * deployment's presses before the merge — each acted, then VERIFIED by the server moving on.
 */
async function standOnTheMerge(page: Page, request: APIRequestContext): Promise<string> {
  const {id} = await createCampaign(request, {
    expansions: {
      corpera: true, promo: true, venus: false, colonies: false, prelude: false,
      prelude2: false, turmoil: false, community: false, ares: false, moon: false,
      pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false,
    },
    customCorporationsList: [MERGED],
  });
  await launchMission(request, id);
  await devCommit(request, id, [0, 1], {lineages: {0: ['Ecoline'], 1: ['Helion']}});
  const {yourPlayerId: alice} = await launchMission(request, id);
  const bruno = (await campaignModelAs(request, id, 'Bruno')).missions[1]?.yourPlayerId;
  expect(alice, 'mission 2 seats Alice').toBeTruthy();
  expect(bruno, 'mission 2 seats Bruno').toBeTruthy();

  // ── Whoever was dealt the card is the viewer; the other seat answers its setup over the API.
  const dealt = async (seat: string): Promise<boolean> => {
    const wf = (await fetchPlayerModel(request, seat)).waitingFor;
    return (wf?.options ?? []).some((o) => (o.cards ?? []).some((c) => c.name === MERGED));
  };
  const viewer = await dealt(alice!) ? alice! : bruno!;
  const other = viewer === alice ? bruno! : alice!;
  expect(await dealt(viewer), `${MERGED} was dealt to a seat of mission 2`).toBeTruthy();
  const otherSetup = (await fetchPlayerModel(request, other)).waitingFor;
  expect(otherSetup?.type, 'the other seat stands on its setup').toBe('initialCards');
  await sendPlayerInput(request, other, answerPrompt(otherSetup!, {}));

  await openConsole(page, viewer);
  await walkToSummary(page, {
    onStep: async (p, kind) => {
      if (kind === 'corporation') {
        expect(await pickCards(p, [MERGED]), `the corp deal held ${MERGED}`).toContain(MERGED);
      }
    },
  });
  await submitSummary(page);
  await page.waitForSelector('.con-start__queue [data-queue-slot]', {timeout: 30_000});

  const mergeStands = async (): Promise<boolean> => {
    const wf = (await fetchPlayerModel(request, viewer)).waitingFor;
    return wf?.startGamePrompt?.kind === 'corporationMerge' && (wf.cards ?? []).some((c) => c.name === MERGED);
  };
  for (let step = 0; step < 6 && !await mergeStands(); step++) {
    const before = gameAgeOf(await fetchPlayerModel(request, viewer));
    await waitQueueIdle(page);
    if (await page.locator('.con-start .con-reveal').count() > 0) {
      await takeRevealCards(page);
      continue;
    }
    await press(page, 'Enter', 700);
    await expect.poll(async () => gameAgeOf(await fetchPlayerModel(request, viewer)),
      {timeout: 30_000, message: 'the deployment press moved the server on'}).toBeGreaterThan(before);
  }
  expect(await mergeStands(), `the server asks the merge of ${MERGED}`).toBeTruthy();
  await syncClient(page, request, viewer);
  await waitQueueIdle(page);
  return viewer;
}

/** THE WITNESS, armed before the merge press: every state the product writes, in the task that writes it. */
function armMergeWitness(page: Page): Promise<Witness<MergeSeen>> {
  return armWitness<MergeSeen, {name: string, face: string}>(page, 'campaign-merge-seat', ({name, face: faceSelector}) => {
    const painted = (el: Element | null): boolean =>
      el !== null && (el as HTMLElement).checkVisibility({opacityProperty: true, visibilityProperty: true});
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return {x: r.left, y: r.top, w: r.width};
    };
    const flying = (selector: string) => Array.from(document.querySelectorAll(selector))
      .filter((el) => painted(el) && el.getBoundingClientRect().width > 10)
      .map(box);
    /** The opacity a frame paints the element at: its own computed opacity times every ancestor's. */
    const paintedOpacity = (el: Element): number => {
      let op = 1;
      for (let n: Element | null = el; n !== null; n = n.parentElement) {
        op *= Number(getComputedStyle(n).opacity);
      }
      return Math.round(op * 100) / 100;
    };
    const seat = document.querySelector(`[data-embed-source-slot][data-start-seat-card="${name}"]`);
    const seatOpacity = seat !== null && painted(seat) ? paintedOpacity(seat) : 0;
    // The card's face as the shelf PAINTS it — never the face under the slot that only keeps its key (the loan).
    const face = document.querySelector(faceSelector);
    const keyed = document.querySelector(`.con-start__played .con-splayed__top[data-played-key="${name}"]`);
    const keyedFace = keyed?.querySelector(':scope > .con-splayed__face') ?? null;
    const shows = keyed?.getAttribute('data-played-face') ?? '';
    const reveal = document.querySelector('.con-reveal');
    return {
      seat: seat !== null,
      seatOpacity,
      seatPainted: seatOpacity > 0,
      seatBox: seat === null ? null : box(seat),
      heroProxies: flying('.con-played-hero__proxy'),
      reseats: flying('.con-startdock-proxy'),
      shelfFace: face !== null && !face.classList.contains('con-deal-hold') && painted(face),
      loanShows: shows !== name && keyedFace !== null && !keyedFace.classList.contains('con-deal-hold') && painted(keyedFace) ? shows : '',
      revealInZone: reveal !== null && reveal.closest('.con-start__embed') !== null && painted(reveal),
    };
  }, {args: {name: MERGED, face: startShelfFaceSelector(MERGED)}, settled: true, max: 20_000});
}

/**
 * The merge press, VERIFIED by the server moving on; then the draw presents with its source seated, is taken — and the
 * settle carries the card home to «РАЗЫГРАНО», still recorded: «one picture» covers the seat's departure (its reseat
 * proxy leaves a seat that paints nothing) as well as its arrival.
 */
async function pressTheMerge(page: Page, request: APIRequestContext, viewer: string, witness: Witness<MergeSeen>): Promise<Array<ObservedSample<MergeSeen>>> {
  const mergeAge = gameAgeOf(await fetchPlayerModel(request, viewer));
  await press(page, 'Enter', 400);
  await expect.poll(async () => gameAgeOf(await fetchPlayerModel(request, viewer)),
    {timeout: 30_000, message: 'the merge was answered'}).toBeGreaterThan(mergeAge);
  await witness.waitFor((s) => s.revealInZone && s.seatPainted, {timeoutMs: 30_000, message: 'the reveal presented beside the seated card'});
  await takeRevealCards(page);
  await witness.waitFor((s) => !s.seat && s.shelfFace, {timeoutMs: 30_000, message: `the settle carried ${MERGED} home to «РАЗЫГРАНО»`});
  return witness.stop();
}

/**
 * THE STATES A VERDICT IS ABOUT, NAMED (FLAKE ZERO law 10 — a red names its cause): each offending state with the two
 * recorded either side of it, by index and page time, in the order the product wrote them.
 */
function statesAround(samples: ReadonlyArray<ObservedSample<MergeSeen>>, hits: ReadonlyArray<number>): string {
  if (hits.length === 0) {
    return '';
  }
  const t0 = samples[0]?.t ?? 0;
  const shown = new Set<number>();
  for (const at of hits) {
    for (let i = Math.max(0, at - 2); i <= Math.min(samples.length - 1, at + 2); i++) {
      shown.add(i);
    }
  }
  return [...shown].sort((a, b) => a - b)
    .map((i) => `${hits.includes(i) ? '▶' : ' '} #${i} +${samples[i].t - t0}ms ${JSON.stringify(samples[i].v)}`)
    .join('\n');
}

/** The indices of the samples whose state satisfies `pred`. */
function indicesWhere(samples: ReadonlyArray<ObservedSample<MergeSeen>>, pred: (s: MergeSeen) => boolean, from = 0, to = samples.length): Array<number> {
  const out: Array<number> = [];
  for (let i = from; i < to; i++) {
    if (pred(samples[i].v)) {
      out.push(i);
    }
  }
  return out;
}

/** The verdicts both roads share — one flight into the seat, one picture of the card, the story told. */
function judgeOneFlight(samples: ReadonlyArray<ObservedSample<MergeSeen>>, pageLines: ReadonlyArray<string>, road: string): void {
  const states = samples.map((s) => s.v);
  // The story of the press's FLIGHT ends where the step presents: the settle that carries the card home after the take
  // is a flight of its own (seat → shelf) — judged here by «one picture» only.
  const presented = states.findIndex((s) => s.revealInZone);
  expect(presented, `${road}: the reveal presented in the workspace`).toBeGreaterThan(-1);
  // 1 · ONE FLIGHT, into the seat: the hero flew, and whenever it was in the air its seat already stood.
  const flying = indicesWhere(samples, (s) => s.heroProxies.length > 0, 0, presented);
  expect(flying.length, `${road}: the merge press flew its card`).toBeGreaterThan(0);
  const unseated = flying.filter((i) => !states[i].seat);
  expect(unseated.length, `${road}: states with the hero in the air and no seat — it flew to the shelf first\n` +
    statesAround(samples, unseated)).toBe(0);
  // …and nothing re-seated it before the step presented: no emerge out of the shelf, the hero brought it.
  const reseated = indicesWhere(samples, (s) => s.reseats.length > 0, 0, presented);
  expect(reseated.length, `${road}: states with a reseat in the air before the step presented\n` +
    statesAround(samples, reseated)).toBe(0);
  // 2 · ONE PICTURE OF THE CARD, the whole recording — the settle home included: the seat paints it (at ANY opacity —
  // a fade is a picture) only where no other picture of it stands.
  const twins = indicesWhere(samples, (s) => s.seatPainted && s.seatBox !== null && (s.shelfFace ||
    [...s.heroProxies, ...s.reseats].some((p) => Math.abs(p.x - s.seatBox!.x) > 8 || Math.abs(p.y - s.seatBox!.y) > 8)));
  expect(twins.length, `${road}: states painting two of ${MERGED} (the seat and another picture)\n` +
    statesAround(samples, twins)).toBe(0);
  // …AND THE HAND-OVER IS ONE PICTURE IN PAINT: in the frame the hero's proxy goes, the seat stands at its full painted
  // opacity — never a card still fading in (its own hold's fade, a zone still entering: ~0.2 was measured) under a proxy
  // that has gone.
  const handOvers = indicesWhere(samples, (s) => s.seat && s.heroProxies.length === 0, 1, presented)
    .filter((i) => states[i - 1].heroProxies.length > 0);
  expect(handOvers.length, `${road}: the hero handed the card over to its seat`).toBeGreaterThan(0);
  const dipped = handOvers.filter((i) => states[i].seatOpacity < 0.97);
  expect(dipped.length, `${road}: hand-overs where the seat was not painted whole as the proxy went\n` +
    statesAround(samples, dipped)).toBe(0);
  // (THE LOAN, said for the record: the shelf's return before the settle shows the card beneath under the seated
  // card's key — one card in the seat, another on the shelf. The reader once counted that as a twin.)
  const loan = indicesWhere(samples, (s) => s.seatPainted && s.loanShows !== '');
  console.log(`[merge-seat] ${road}: ${loan.length} state(s) with ${MERGED} seated while its shelf slot shows ` +
    `${[...new Set(loan.map((i) => states[i].loanShows))].join(', ') || 'nothing else'} (the loan — one picture of the card)`);
  // 3 · The source presided over its step.
  expect(states.some((s) => s.revealInZone && s.seatPainted), `${road}: the reveal stood beside the seated card`).toBeTruthy();
  // 4 · No untold story was said — not as the old note, not as a counted defect, not as a wait that ran out.
  expect(pageLines.filter((line) => /^\[invariant\] start-emerge:|^\[start-emerge\]|ceiling start:emerge-face|ceiling played-hero:target/.test(line) ||
    (line.startsWith('[flow]') && line.includes(MERGED))), `${road}: the press's untold-story lines`).toEqual([]);
}

test.describe('campaign merge · a drawing corporation merged on top is ONE flight into its seat', () => {
  test.use({viewport: {width: 1920, height: 1080}});

  test('DECLARED — the merge card\'s preview is in at the press: the seat stands from the press, one picture of the card', async ({page, request}) => {
    test.setTimeout(300_000);
    const pageLines: Array<string> = [];
    page.on('console', (m) => pageLines.push(m.text()));
    const viewer = await standOnTheMerge(page, request);

    // THE PRESS KNOWS — waited for as a STATE (FLAKE ZERO law 1): the merge card's preview is in, and it declares the
    // draw. The press never waits for it in the product (the prefetch never gates a press); this road is the one where
    // it came first.
    // (Polled whole: a red prints the press's last knowledge — which previews were in, which draws they declared.)
    await expect.poll(() => pressKnowledge(page),
      {timeout: 30_000, message: 'the merge card\'s play preview declared its draw before the press'})
      .toHaveProperty(['draws', MERGED], 1);

    const witness = await armMergeWitness(page);
    const samples = await pressTheMerge(page, request, viewer, witness);
    judgeOneFlight(samples, pageLines, 'declared');
  });

  test('UNDECLARED — the merge card\'s preview held back until after the press: the ANSWER seats it, still one flight', async ({page, request}) => {
    test.setTimeout(300_000);
    const pageLines: Array<string> = [];
    page.on('console', (m) => pageLines.push(m.text()));
    // THE PREVIEW IS HELD at the route until the merge has been answered: the press cannot know the draw — the road a
    // press made before its preview returned takes, and the one a draw no preview announces takes (CI game 594).
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let held = 0;
    await page.route('**/api/card-play-preview*', async (route) => {
      if (new URL(route.request().url()).searchParams.get('card') === MERGED) {
        held++;
        await gate;
      }
      await route.continue();
    });
    const viewer = await standOnTheMerge(page, request);

    // The press is made with the preview ASKED and HELD — a state, waited for; the press knows nothing of the draw.
    await expect.poll(() => held, {timeout: 30_000, message: 'the scene asked the merge card\'s play preview'}).toBeGreaterThan(0);
    const knowledge = await pressKnowledge(page);
    expect(knowledge?.draws[MERGED], `the press does not know the draw (the press's knowledge: ${JSON.stringify(knowledge)})`).toBeUndefined();

    const witness = await armMergeWitness(page);
    let samples: Array<ObservedSample<MergeSeen>>;
    try {
      samples = await pressTheMerge(page, request, viewer, witness);
    } finally {
      release();
    }
    judgeOneFlight(samples, pageLines, 'undeclared');
  });
});
