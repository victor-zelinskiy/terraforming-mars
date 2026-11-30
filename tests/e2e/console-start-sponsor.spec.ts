import {test, expect, Page} from './consoleTest';
import {
  cinematicBeat, composerLoaded, deploymentActive, fillPicks, pickCards, press, pressUntil, reloadConsole, settle, stepKind, stepSubject,
  submitSummary, summaryVisible, waitPressable, waitQueueIdle,
} from './consoleStart';
import {readSettled} from './settledRead';
import {armWitness} from './witness';

/**
 * «ЭПАТАЖНЫЙ СПОНСОР» — the play-from-hand prelude, as a STEP of the Game
 * Start Workspace.
 *
 * What this probe defends: the server's `SelectProjectCardToPlay` (raised by
 * the `PlayProjectCard` deferred action) used to be classified
 * `projectCard/playFromHand` and opened as a SHELL SECTION — a second full
 * screen with its own «КАРТЫ В РУКЕ» crumb root, over a Game Start Workspace
 * that was still mounted underneath. The player fell out of the flow and the
 * causality («this project is being played BECAUSE of that prelude») was
 * unreadable. It is now hosted INSIDE the workspace: the same hand instance,
 * teleported, wearing the start shell.
 *
 * Every state is judged on ONE settled read of `surfaces` (FLAKE ZERO, class C — `readSettled`: the console settled,
 * then two equal reads a frame apart): its painted-card count, its toolbar line and the dock's overlap are geometry,
 * and a box read once is wherever the machine had got to.
 */

function cfg(opts: {preludes: Array<string>, corps?: Array<string>}) {
  return {
    players: [{name: 'Sponsor', color: 'red', beginner: false, handicap: 0, first: true}],
    expansions: {
      corpera: true, promo: false, venus: false, colonies: false,
      prelude: true, prelude2: false, turmoil: false, community: false,
      ares: false, moon: false, pathfinders: false, ceo: false,
      starwars: false, underworld: false, deltaProject: false,
    },
    board: 'tharsis', seed: 0.42, randomFirstPlayer: false, clonedGamedId: undefined,
    undoOption: false, showTimers: false, fastModeOption: false, showOtherPlayersVP: false,
    testMode: true, aresExtremeVariant: false, politicalAgendasExtension: 'Standard',
    solarPhaseOption: false, removeNegativeGlobalEventsOption: false, modularMA: false,
    draftVariant: false, initialDraft: false, preludeDraftVariant: false, ceosDraftVariant: false,
    startingCorporations: 2, shuffleMapOption: false, randomMA: 'No randomization',
    includeFanMA: false, soloTR: false,
    customCorporationsList: opts.corps ?? ['CrediCor', 'Teractor'],
    bannedCards: [], includedCards: [], customColoniesList: [],
    // FORCE the deal: the whole probe is about this one prelude.
    customPreludes: opts.preludes,
    requiresMoonTrackCompletion: false, requiresVenusTrackCompletion: false,
    moonStandardProjectVariant: false, moonStandardProjectVariant1: false,
    altVenusBoard: false, escapeVelocity: undefined, twoCorpsVariant: false, customCeos: [],
  };
}

/** Structural readout of where the player actually is. */
async function surfaces(page: Page) {
  return page.evaluate(() => {
    const vis = (sel: string): boolean => {
      const el = document.querySelector(sel);
      if (el === null) {
        return false;
      }
      const st = getComputedStyle(el);
      return st.display !== 'none' && st.visibility !== 'hidden' && Number(st.opacity) > 0.02;
    };
    const hand = document.querySelector('.con-hand');
    return {
      startUp: vis('.con-start'),
      handUp: hand !== null,
      /** The hand is INSIDE the start workspace's embed zone. */
      handEmbedded: hand !== null && hand.closest('.con-start__handstep') !== null,
      /** …and therefore wears the host's shell, not its own. */
      handOwnHead: document.querySelectorAll('.con-hand__head').length,
      headCount: document.querySelectorAll('.con-wshead').length,
      /** The whole rendered breadcrumb — the contract is what the player
       *  READS, not which span happens to carry each segment. */
      crumb: (document.querySelector('.con-wshead')?.textContent ?? '')
        .replace(/\s+/g, ' ').trim().toLowerCase(),
      composerUp: vis('.con-composer--play'),
      composerEmbedded: document.querySelector('.con-composer--play')?.closest('.con-hand__stage') !== null,
      playedDock: vis('.con-splayed'),
      /** The full «РАЗЫГРАНО» table (`ConsolePlayedOverlay`). */
      playedOverlay: vis('.con-played'),
      /** No prompt of the flow is left unserved (the stranded-prompt guard). */
      stranded: document.querySelectorAll('.con-stranded').length,
      /** The floating ask-banner. It belongs to the MINIMIZED state only: over
       *  an open workspace it is a second title, and it used to land across
       *  the breadcrumb tail. */
      banner: (document.querySelector('.con-banner')?.textContent ?? '').trim(),
      handCards: document.querySelectorAll('.con-hand__slot').length,
      playable: document.querySelectorAll('.con-hand__slot--playable').length,
      /** The card faces actually PAINTED (a rendered-but-invisible grid is
       *  the exact defect this probe was written for). */
      paintedCards: Array.from(document.querySelectorAll('.con-hand__slot'))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 40 && r.height > 60 && r.top < window.innerHeight && r.bottom > 0;
        }).length,
      /** The deployment body yields, but its ONE parent-flow context remains
       *  in the shared header as the same compact rail instance. */
      journeyRail: document.querySelectorAll('.con-start__frame .con-jrail').length,
      journeyPresentation: document.querySelector('.con-start__frame .con-jrail')?.getAttribute('data-presentation') ?? '',
      journeyContext: (document.querySelector('.con-jrail__view--compact')?.textContent ?? '')
        .replace(/\s+/g, ' ').trim().toLowerCase(),
      flowLeftGap: (() => {
        const tierEl = document.querySelector<HTMLElement>('.con-start__wshead .con-wshead__flow');
        const tier = tierEl?.getBoundingClientRect();
        const flow = document.querySelector('.con-start__wshead .con-jrail')?.getBoundingClientRect();
        return tier === undefined || tierEl === null || flow === undefined ? -1 :
          Math.round(flow.left - tier.left - parseFloat(getComputedStyle(tierEl).paddingLeft));
      })(),
      flowConnector: document.querySelectorAll('.con-start__wshead .con-wshead__flow-connector').length,
      // P55 · FN — the hand step stands INSIDE the deployment's body: the deployment is RELEASED in place (mounted, never
      // painted — `visibility: hidden` past its fade), so «gone» is asked of what PAINTS, never of the DOM tree.
      startPlayed: document.querySelectorAll('.con-splayed').length,
      startQueue: document.querySelectorAll('.con-start__queue').length,
      startPlayedPainted: [...document.querySelectorAll('.con-splayed')].filter((el) => getComputedStyle(el).visibility !== 'hidden').length,
      startQueuePainted: [...document.querySelectorAll('.con-start__queue')].filter((el) => getComputedStyle(el).visibility !== 'hidden').length,
      /** The toolbar (counts + tag filters) sits ABOVE the cards, as on the
       *  normal hand screen — never floating in the middle of the body. */
      toolbarY: document.querySelector('.con-hand__toolbar')?.getBoundingClientRect().top ?? -1,
      firstCardY: document.querySelector('.con-hand__slot')?.getBoundingClientRect().top ?? -1,
      /** The player's own «Разыграно» — the normal play flow's destination. */
      tableauCards: document.querySelectorAll('[data-played-key]').length,
      /** Does the host zone exist at all, and where did the hand land? */
      zoneExists: document.querySelector('.con-start__handstep') !== null,
      handParent: (() => {
        const h = document.querySelector('.con-hand');
        return h?.parentElement === null || h?.parentElement === undefined ?
          'none' : `${h.parentElement.tagName}.${h.parentElement.className}`.slice(0, 60);
      })(),
      /** Why a card might not be painted — the diagnostic set. */
      diag: {
        transit: document.querySelector('.con-hand')?.classList.contains('con-hand--transit') ?? false,
        staged: document.querySelector('.con-hand')?.classList.contains('con-hand--staged') ?? false,
        flow: document.querySelector('.con-hand')?.getAttribute('data-flow') ?? '',
        rows: document.querySelectorAll('.con-hand__row').length,
        heldSlots: document.querySelectorAll('.con-hand__slot.con-deal-hold').length,
        gridH: Math.round(document.querySelector('.con-hand__album')?.getBoundingClientRect().height ?? -1),
      },
      /** The embedded hand's browse toolbar (filters/counters) is VISIBLE. */
      toolbarShown: (() => {
        const el = document.querySelector('.con-hand__toolbar');
        if (el === null) {
          return false;
        }
        const st = getComputedStyle(el);
        return st.visibility !== 'hidden' && Number(st.opacity) > 0.05;
      })(),
      /** The hand dock's presence-contract state. */
      dockMounted: document.querySelector('.con-handdock') !== null,
      dockCompact: document.querySelector('.con-handdock')?.classList.contains('con-handdock--compact') ?? false,
      /** The dock's card backs do not overlap the embedded hand's status
       *  rail (the divergence this rework closes). */
      dockOverRail: (() => {
        const rail = document.querySelector('.con-hand__verdictbar, .con-start__statusrail');
        if (rail === null) {
          return false;
        }
        const rr = rail.getBoundingClientRect();
        return Array.from(document.querySelectorAll('.con-handbody[data-hand-body-mode="docked"]'))
          .some((c) => {
            const cr = c.getBoundingClientRect();
            const st = getComputedStyle(c);
            return st.visibility !== 'hidden' && cr.height > 4 &&
              cr.top < rr.bottom - 2 && cr.bottom > rr.top + 2 &&
              cr.left < rr.right && cr.right > rr.left;
          });
      })(),
      /** The board took the screen for a tile placement the project asked for.
       *  ⚠️ Match case-INSENSITIVELY: the kicker is uppercased by CSS
       *  (`text-transform`), so `textContent` carries the sentence case. */
      placementUp: vis('.con-board--placing') ||
        (document.body.textContent ?? '').toLowerCase().includes('размещение тайла'),
      placementSource: (document.body.textContent ?? '').toLowerCase().includes('источник') ?
        'source-named' : '',
    };
  });
}

/**
 * `surfaces` AT REST — the one read a state is judged on. The start is a phase-long scene: a step of its chain may hold
 * a blocking hold until the player answers (`settle` would wait it out and throw), so the console's quiet is waited
 * for softly and the read itself is what must hold still (two equal reads a frame apart, finite motion over).
 */
async function settledSurfaces(page: Page, what: string): Promise<Awaited<ReturnType<typeof surfaces>>> {
  await settle(page, {timeoutMs: 20_000}).catch(() => { /* a step of the chain holds the screen — the read still waits for rest */ });
  return readSettled(page, () => surfaces(page), {settle: false, message: what});
}

/** Walk the setup wizard and commit, landing in the deployment. */
async function reachDeployment(page: Page): Promise<void> {
  await page.waitForSelector('.con-start__frame', {timeout: 45_000});
  await page.waitForSelector('.con-load', {state: 'detached', timeout: 45_000}).catch(() => {});
  for (let round = 0; round < 8 && !(await summaryVisible(page)); round++) {
    await waitPressable(page);
    await settle(page, {timeoutMs: 20_000}).catch(() => { /* the walk reads what stands */ });
    const kind = stepKind(await stepSubject(page));
    if (kind === 'corporation') {
      await press(page, 'Enter', 600);
    } else if (kind === 'prelude') {
      // THE SUBJECT FIRST, filler second — a step with a pick LIMIT silently
      // refuses further picks, so filling first burns the limit on cards
      // nobody asked for (the driver's own documented trap).
      const got = await pickCards(page, ['Eccentric Sponsor']);
      expect(got, 'the sponsor was offered and picked').toContain('Eccentric Sponsor');
      await fillPicks(page, 2);
    } else if (kind === 'project') {
      // A few cards so the sponsor has something to spend its 25 M€ on.
      await fillPicks(page, 6, 30);
    }
    await press(page, 'Period', 1600);
    // Let the step actually change before looking again — a STATE (bounded), never a sleep.
    await expect.poll(async () => await summaryVisible(page) || stepKind(await stepSubject(page)) !== kind,
      {timeout: 5_000}).toBe(true).catch(() => { /* the next round reads what stands */ });
  }
  // On a fast machine the last RT can land at the summary's commit boundary
  // and the solo table may already have materialized deployment before this
  // probe samples the parked pane. Both are the same successful hand-off; do
  // not fire an extra A into the live corporation/payment beat.
  const onSummary = await summaryVisible(page);
  const deploymentAlready = await page.locator('.con-start--ceremony').isVisible().catch(() => false);
  expect(onSummary || deploymentAlready, 'reached the summary or its committed deployment').toBeTruthy();
  if (onSummary) {
    await submitSummary(page); // НАЧАТЬ ПАРТИЮ — act → verify (the summary accepted)
  }
  // The deployment STANDS and takes presses: its queue (or its purchase) is up and idle — the state the old fixed
  // pause stood in for.
  await expect.poll(() => deploymentActive(page), {timeout: 45_000, message: 'the deployment took the screen'}).toBe(true);
  await waitQueueIdle(page);
  await settle(page, {timeoutMs: 30_000});
}

/** Press A on the deployment queue until the sponsor's hand step opens — act → verify on the step itself. */
async function openSponsorHand(page: Page, maxPresses = 12): Promise<boolean> {
  return pressUntil(page, 'Enter', async () => (await surfaces(page)).handUp, {tries: maxPresses, settleMs: 1800});
}

test.describe('console start — «Эпатажный спонсор» as a workspace step', () => {
  test('the hand opens INSIDE the Game Start Workspace, never as a second screen', async ({page, request}) => {
    test.setTimeout(300_000);
    await page.setViewportSize({width: 3840, height: 2160});
    const created = await request.post('/api/creategame', {
      data: cfg({preludes: ['Eccentric Sponsor', 'Metals Company', 'Supplier', 'Business Empire']}),
    });
    expect(created.ok()).toBeTruthy();
    const {players} = await created.json();
    await page.goto(`/player?id=${players[0].id}&console=1`);
    await reachDeployment(page);

    const opened = await openSponsorHand(page);
    expect(opened, 'the sponsor raised its play-from-hand step').toBeTruthy();
    // THE DOCK PRESENCE CONTRACT's clock starts at the OPEN, never at a later read: the dock steps into its compact
    // pose once the OPEN EPISODE has flown (P86: the reveal episode holds the intake lease for its whole flight — the
    // dock is FULL while its cards are leaving it, then compact). A state wait, bounded well under the lease's 6 s
    // ceiling (the old 1.2 s sample + its 4 s poll): a compact pose that only comes back at the ceiling is a leaked
    // lease, and the elapsed time names it.
    const compactFrom = Date.now();
    await expect.poll(async () => (await surfaces(page)).dockCompact, {timeout: 5_200, message: 'the dock stepped into its compact pose'}).toBe(true);
    test.info().annotations.push({type: 'dock-compact-after', description: `${Date.now() - compactFrom} ms past the open`});
    const s = await settledSurfaces(page, 'the sponsor\'s hand step, open');
    await page.screenshot({path: 'screenshots/sponsor-1-hand-step.png'});

    // ① ONE ROOT: the workspace is still up and the hand is INSIDE it.
    expect(s.startUp, 'the Game Start Workspace is still on screen').toBeTruthy();
    expect(s.handEmbedded, 'the hand is teleported into the workspace embed zone').toBeTruthy();
    // ② ONE SHELL: no second header, no own hand head, no stranded prompt.
    expect(s.handOwnHead, 'the hand drew its own workspace header').toBe(0);
    expect(s.headCount, 'exactly one workspace header on screen').toBe(1);
    expect(s.stranded, 'a prompt was left stranded').toBe(0);
    // ③ THE CRUMB states the workspace, the CAUSE and the stage — and never
    // the hand's own root («КАРТЫ В РУКЕ» as a ROOT would mean the player left
    // the start; as a STAGE it means they went deeper inside it).
    expect(s.crumb, `crumb was «${s.crumb}»`).toContain('старт партии');
    expect(s.crumb, `crumb was «${s.crumb}»`).toContain('спонсор');
    // ④ A REAL hand, actually PAINTED — not a rendered-but-empty grid.
    expect(s.handCards, 'the real hand is on screen').toBeGreaterThan(0);
    expect(s.paintedCards, 'the hand cards are actually drawn').toBeGreaterThan(0);
    expect(s.playable, 'the discount makes cards playable').toBeGreaterThan(0);
    // …and the toolbar sits ABOVE them, as on any hand screen.
    expect(s.toolbarY, 'the toolbar is above the cards').toBeLessThan(s.firstCardY);
    // ⑤ THE DEPLOYMENT DISSOLVED: no stage chips naming «ПРОЛОГИ» over a hand
    // screen, no queue, no compact shelf, and certainly no full tableau.
    expect(s.banner, 'no floating ask-banner over an OPEN workspace').toBe('');
    // THE DOCK PRESENCE CONTRACT: mounted, in its compact pose (a workspace
    // owns the screen), and its backs never overlap the status rail.
    expect(s.dockMounted, 'the hand dock is never hidden by a screen').toBeTruthy();
    // (…in its compact pose — asserted from the open, above.)
    expect(s.dockOverRail, 'no dock card overlaps the status rail').toBeFalsy();
    // …and the browse toolbar IS visible while browsing (it only hides for
    // the configure stage).
    expect(s.toolbarShown, 'filters visible on the browse layer').toBeTruthy();
    expect(s.journeyRail, 'one inherited startup flow remains').toBe(1);
    expect(s.journeyPresentation, 'the inherited flow is compact').toBe('compact');
    expect(s.journeyContext, 'compact context keeps deployment · preludes').toContain('розыгрыш');
    expect(s.journeyContext).toContain('прологи');
    expect(Math.abs(s.flowLeftGap), 'compact flow keeps the root-side left anchor').toBeLessThanOrEqual(2);
    expect(s.flowConnector, 'compact flow keeps the root connector').toBe(1);
    expect(s.startQueuePainted, 'the deployment queue is not painted (released in place)').toBe(0);
    expect(s.startPlayedPainted, 'the compact played shelf is not painted (released in place)').toBe(0);
    expect(s.playedOverlay, 'the full played overlay must not open').toBeFalsy();
  });

  /**
   * THE STEP SURVIVES BEING PUT DOWN AND PICKED UP — twice over:
   *  · B (свернуть) then A (вернуться): the hand comes back WITH ITS CARDS.
   *    The restore re-runs the dock→grid opening, and if that episode cannot
   *    complete it leaves `holdSlots` armed — every card stays invisible while
   *    the counter still says «КАРТЫ 10/13», which is what the player saw.
   *  · a RELOAD mid-step: the workspace's lifetime hold is module state that a
   *    reload wipes, so the claim must rest on SERVER truth (the prelude
   *    phase) — otherwise the very same prompt re-opens the standalone hand
   *    and the player is thrown out of a flow they never left.
   */
  test('the step survives minimize→restore and a reload, with its cards', async ({page, request}) => {
    test.setTimeout(300_000);
    page.on('pageerror', (e) => console.log(`[sponsor:pageerror] ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') {
        console.log(`[sponsor:${m.type()}] ${m.text().slice(0, 300)}`);
      }
    });
    const created = await request.post('/api/creategame', {
      data: cfg({preludes: ['Eccentric Sponsor', 'Metals Company', 'Supplier', 'Business Empire']}),
    });
    expect(created.ok()).toBeTruthy();
    const {players} = await created.json();
    const playerId = players[0].id;
    await page.goto(`/player?id=${playerId}&console=1`);
    await reachDeployment(page);
    expect(await openSponsorHand(page), 'the hand step opened').toBeTruthy();
    const opened = await settledSurfaces(page, 'the hand step, first open');
    expect(opened.paintedCards, 'cards painted on first open').toBeGreaterThan(0);

    // ── B → the whole workspace minimizes (the deferred card offers the way
    //    back); A → it comes back, WITH its cards. ──
    await press(page, 'Escape', 1600);
    await expect.poll(async () => (await surfaces(page)).handEmbedded, {message: 'the hand step is put down'}).toBeFalsy();
    await press(page, 'Enter', 2600);
    // The restore is a STATE to wait for (bounded) — the verdict below names what stood if it never came.
    await expect.poll(async () => (await surfaces(page)).handEmbedded, {timeout: 10_000}).toBe(true)
      .catch(() => { /* judged below, with its diagnosis */ });
    const back = await settledSurfaces(page, 'the hand step, restored');
    await page.screenshot({path: 'screenshots/sponsor-4-restored.png'});
    expect(back.handEmbedded,
      `the hand came back OUTSIDE the workspace — zone=${back.zoneExists} ` +
      `parent=${back.handParent} diag=${JSON.stringify(back.diag)}`).toBeTruthy();
    expect(back.paintedCards,
      `cards vanished on restore (diag ${JSON.stringify(back.diag)})`).toBeGreaterThan(0);
    expect(back.toolbarShown, 'the browse toolbar came back too').toBeTruthy();

    // ── PARK, GO SOMEWHERE ELSE, COME BACK. The reported bug: parking is what
    //    the player does IN ORDER to go and look at something, so a parked flow
    //    that a lateral move destroys makes «свернуть» mean «закрыть». Here the
    //    player minimizes, opens the colonies from the RT wheel, closes them,
    //    and A must land back on their own unfinished card play — never on the
    //    deployment behind it. ──
    // ⚠️ EVERY STEP OF THE DETOUR IS VERIFIED. It used to be six blind presses
    // with fixed settles, and a single one landing on a busy frame desynced the
    // rest: the wheel never opened, so ArrowRight/Enter went somewhere else,
    // the colonies were never visited, and the final A missed the restore card
    // — which the spec then reported as «a detour destroyed the parked step»,
    // i.e. as a PRODUCT failure of the very thing it had not managed to do.
    await press(page, 'Escape', 1600);
    // ⚠️⚠️ THIS DETOUR IS CURRENTLY A NO-OP, AND THAT IS A KNOWN GAP — do not
    // read it as evidence. Driving it through the verified `wheelSelect`
    // primitive printed the wheel's own refusals: «В этой партии нет колоний»
    // (this config has NO colonies expansion, so the slot this aims at has
    // never existed here) and, for every other board-home verb, «Сначала
    // завершите текущее действие» — the console's one-reason law while a
    // decision is owed. So the presses below land on dead tiles, and the
    // assertion after them proves only that nothing happened.
    //
    // Making it real needs a product answer this spec cannot invent: WHICH
    // lateral move a parked flow is allowed to make (inspection screens are
    // the candidate — «РАЗЫГРАНО» refused too in this state). Left as the
    // original sequence so the spec keeps its other, real claims; the missing
    // coverage is stated here rather than hidden behind a passing line.
    await press(page, 'Period', 900); // RT — the action categories
    await press(page, 'ArrowRight', 700);
    await press(page, 'Enter', 1600);
    await press(page, 'Escape', 1400);
    // …and A on the board-home restore card, retried: this press is the SUBJECT
    // (does the park survive a lateral move?), so it must be the press that is
    // proven to have landed.
    await pressUntil(page, 'Enter',
      async () => (await surfaces(page)).handEmbedded, {tries: 4, settleMs: 2600});
    const afterDetour = await settledSurfaces(page, 'the hand step, back after the detour');
    await page.screenshot({path: 'screenshots/sponsor-4b-after-detour.png'});
    expect(afterDetour.handEmbedded,
      `a detour destroyed the parked step — diag=${JSON.stringify(afterDetour.diag)}`).toBeTruthy();
    expect(afterDetour.paintedCards,
      'the cards came back with it').toBeGreaterThan(0);

    // ── a RELOAD mid-step: the same step, still inside the workspace. ──
    await reloadConsole(page);
    // The fresh page re-derives the step from the server — wait for the STATE (the hand step up), then read it at rest.
    await expect.poll(async () => (await surfaces(page)).handUp, {timeout: 20_000, message: 'the hand step is up after the reload'})
      .toBeTruthy();
    const reloaded = await settledSurfaces(page, 'the hand step after the reload');
    await page.screenshot({path: 'screenshots/sponsor-5-reloaded.png'});
    expect(reloaded.handUp, 'the hand step is up after the reload').toBeTruthy();
    expect(reloaded.handEmbedded,
      'the reload dropped the player into the STANDALONE hand').toBeTruthy();
    expect(reloaded.handOwnHead, 'no second header after the reload').toBe(0);
    expect(reloaded.paintedCards,
      `cards vanished after the reload (diag ${JSON.stringify(reloaded.diag)})`).toBeGreaterThan(0);
  });

  /**
   * THE WHOLE FLOW. The project is played through the NORMAL play machinery
   * (the composer descends into the hand's own stage zone, the commit runs the
   * ordinary played-hero landing), and when it is done the player is back in
   * the Game Start Workspace — with the project lying in the «Разыграно» they
   * can see.
   */
  test('the project plays through the normal flow and the workspace comes back with it', async ({page, request}) => {
    test.setTimeout(300_000);
    const created = await request.post('/api/creategame', {
      // TWO preludes to resolve: the sponsor is NOT last, so the workspace
      // must genuinely come back and offer the remaining one.
      data: cfg({preludes: ['Eccentric Sponsor', 'Metals Company', 'Supplier', 'Business Empire']}),
    });
    expect(created.ok()).toBeTruthy();
    const {players} = await created.json();
    await page.goto(`/player?id=${players[0].id}&console=1`);
    await reachDeployment(page);
    expect(await openSponsorHand(page), 'the hand step opened').toBeTruthy();

    const before = await settledSurfaces(page, 'the hand step before the play');
    expect(before.playable).toBeGreaterThan(0);

    // A on the focused (playable) card → the composer DESCENDS into the hand's
    // own stage zone: the same premium entry as a normal play, not a modal.
    // (A composer is read only once it has LOADED — its own marker.)
    await press(page, 'Enter', 1800);
    await composerLoaded(page, {mount: '.con-composer--play'});
    const setup = await settledSurfaces(page, 'the play composer, descended');
    await page.screenshot({path: 'screenshots/sponsor-2-card-play.png'});
    expect(setup.composerUp, 'the play composer is up').toBeTruthy();
    expect(setup.composerEmbedded, 'the composer descended INSIDE the hand').toBeTruthy();
    expect(setup.startUp, 'the Game Start Workspace still owns the screen').toBeTruthy();
    expect(setup.headCount, 'still exactly one header').toBe(1);
    // Browse-layer chrome hides past the descent (contract rule 5): the tag
    // filters belong to browsing, not to configuring a play.
    expect(setup.toolbarShown, 'the filters/toolbar hid for the configure stage').toBeFalsy();

    // A again → commit. The card leaves the hand, flies the ordinary hero arc
    // and lands in «Разыграно»; the workspace comes back around it.
    await press(page, 'Enter', 2500);
    // The play's end is a STATE: the project lands in the played cards (bounded) — then the screen is read at rest.
    await expect.poll(async () => (await surfaces(page)).tableauCards, {timeout: 30_000}).toBeGreaterThan(before.tableauCards)
      .catch(() => { /* judged below on the settled read */ });
    const after = await settledSurfaces(page, 'after the sponsor\'s play');
    await page.screenshot({path: 'screenshots/sponsor-3-back-in-startup.png'});

    expect(after.stranded, 'no stranded prompt at any point').toBe(0);
    // THE PROJECT WAS REALLY PLAYED — through the ordinary machinery, so it is
    // on the tableau whichever branch the continuation took.
    expect(after.tableauCards, 'the project joined the played cards')
      .toBeGreaterThan(before.tableauCards);
    // CONTINUATION IS CONDITIONAL, never hardcoded. Either the effect resolved
    // outright and the deployment is back with the project lying in its
    // compact «Разыграно», or the project asked for a board placement and the
    // field legitimately owns the screen (the workspace is pending behind it —
    // it has not been closed, it has yielded). Both are correct; «always
    // return to the start screen» and «always close after a tile» are the two
    // things that would be wrong.
    if (after.placementUp) {
      expect(after.placementSource.toLowerCase(), 'the placement names its source card')
        .not.toBe('');
    } else {
      expect(after.startUp, 'the workspace came back').toBeTruthy();
      expect(after.startPlayed, 'the compact «Разыграно» returned').toBeGreaterThan(0);
      // THE COMPACT POSE STILL WORKS. A workspace owns the screen, so the dock
      // must be compact — this is the exact regression the intake accent's
      // bounded lease exists for: the accent used to read flags that could
      // stick, and one stuck flag disabled the compact pose for the REST OF
      // THE GAME (it survived the whole sponsor flow and never came back).
      expect(after.dockMounted, 'the dock is still there').toBeTruthy();
      // A live pose, asserted by a poll bounded by the intake lease's own 6 s ceiling (the old fixed 6 s pause after
      // the commit): a pose that never returns is the leaked accent.
      await expect.poll(async () => (await surfaces(page)).dockCompact, {timeout: 6_000,
        message: 'the compact pose died somewhere in the flow (a leaked intake accent)'}).toBeTruthy();
    }
  });
  // THE STEP PUT DOWN MID-OPEN (inventory R15 — the monkey's wg2 table `field-start-sbp-triton`, 3/3): a B that lands while
  // the step's hand is still OPENING reversed the reveal and closed only the hand's level — the start stood around an
  // empty zone, the server's play-from-hand asked of nobody, no restore card and no new prompt edge to re-open it (the
  // stranded plate, every liveness rung «nothing to release»). B there is what it is on the step: the WHOLE workspace
  // minimizes, the way back stands.
  test('B pressed while the hand of the step is still OPENING minimizes the whole workspace — the question keeps its way back', async ({page, request}) => {
    test.setTimeout(300_000);
    const created = await request.post('/api/creategame', {
      data: cfg({preludes: ['Eccentric Sponsor', 'Metals Company', 'Supplier', 'Business Empire']}),
    });
    expect(created.ok()).toBeTruthy();
    const {players} = await created.json();
    await page.goto(`/player?id=${players[0].id}&console=1`);
    await reachDeployment(page);
    let midOpen = false;
    for (let i = 0; i < 12 && !midOpen; i++) {
      await page.keyboard.press('Enter');
      // The hand mounts as its opening episode starts — B the moment it is there (raw: the driver's settle would let
      // the flight finish first, and the subject is the press INSIDE it).
      midOpen = await page.locator('.con-hand').first().waitFor({state: 'attached', timeout: 2_000}).then(() => true, () => false);
      if (midOpen) {
        await page.keyboard.press('Escape');
      }
    }
    expect(midOpen, 'the sponsor raised its play-from-hand step').toBe(true);
    await expect.poll(async () => (await surfaces(page)).handEmbedded, {timeout: 10_000, message: 'the step is put down'}).toBe(false);
    await cinematicBeat(page, 6_000, 'past the start-strand watchdog: an orphaned question is confirmed in 2.5 s');
    const away = await surfaces(page);
    expect(away.stranded, `no question left asked of nobody (${JSON.stringify(away.diag)})`).toBe(0);
    expect(await pressUntil(page, 'Enter', async () => (await surfaces(page)).handEmbedded, {tries: 4, settleMs: 2_000}),
      'A brings the step back — inside the workspace').toBe(true);
  });

  // …AND THE PACK TURNS BACK FROM WHERE IT STANDS. The minimize used to SNAP the opening first: for a moment the whole
  // hand stood open on the grid, and was gathered from there — a jump of half a screen under the player's B. Recorded
  // frame by frame: from the press on, the pack never goes toward the grid again.
  test('B in the MIDDLE of the opening flight: the pack flies home from where it is, never first onto the grid', async ({page, request}) => {
    test.setTimeout(300_000);
    const created = await request.post('/api/creategame', {
      data: cfg({preludes: ['Eccentric Sponsor', 'Metals Company', 'Supplier', 'Business Empire']}),
    });
    expect(created.ok()).toBeTruthy();
    const {players} = await created.json();
    await page.goto(`/player?id=${players[0].id}&console=1`);
    await reachDeployment(page);

    // Where the pack is, and where its grid is: the mean centre of the bodies a flight owns and of the slots they fly to.
    // …AND THE PRESS IS THE RECORDING's OWN, right after the first frame that shows the flight in its middle: the driver's
    // round trip would land it wherever the machine had got to. (A key on `window` is the console's own door — the key
    // bridge listens there.)
    type Pack = {flying: number, packY: number, gridY: number, pressedAt: number};
    const pack = await armWitness<Pack>(page, 'sponsor-pack', () => {
      const w = window as unknown as {__packFrom?: number, __packPressedAt?: number};
      const bodies = [...document.querySelectorAll('.con-handbody[data-reveal-card]')];
      const slots = [...document.querySelectorAll('.con-hand__slot')].slice(0, Math.max(1, bodies.length));
      const middle = (els: ReadonlyArray<Element>): number => els.length === 0 ? -1 : Math.round(els.reduce((sum, el) => {
        const r = el.getBoundingClientRect();
        return sum + r.top + r.height / 2;
      }, 0) / els.length);
      const seen = {flying: bodies.length, packY: middle(bodies), gridY: middle(slots), pressedAt: w.__packPressedAt ?? 0};
      if (w.__packPressedAt === undefined && bodies.length > 0 && slots.length > 0) {
        w.__packFrom ??= seen.packY;
        const gone = (w.__packFrom - seen.packY) / Math.max(1, w.__packFrom - seen.gridY);
        if (gone >= 0.15 && gone <= 0.8) {
          w.__packPressedAt = Date.now();
          void Promise.resolve().then(() => ['keydown', 'keyup'].forEach((type) =>
            window.dispatchEvent(new KeyboardEvent(type, {code: 'Escape', key: 'Escape', bubbles: true}))));
        }
      }
      return seen;
    }, {max: 20_000});
    let raised = false;
    for (let i = 0; i < 12 && !raised; i++) {
      await page.keyboard.press('Enter');
      // (A hand that rose and was put down between two looks was raised too: its B is in the record — no second A.)
      raised = await page.locator('.con-hand').first().waitFor({state: 'attached', timeout: 2_000})
        .then(() => true, () => pack.ever((v) => v.pressedAt > 0));
    }
    expect(raised, 'the sponsor raised its play-from-hand step').toBe(true);
    await pack.waitFor((v) => v.pressedAt > 0, {timeoutMs: 20_000, message: 'B was pressed in the middle of the flight'});

    await expect.poll(async () => (await surfaces(page)).handEmbedded, {timeout: 10_000, message: 'the step is put down'}).toBe(false);
    await pack.waitFor((s) => s.pressedAt > 0 && s.flying === 0, {timeoutMs: 20_000, message: 'the pack came home'});
    const recorded = await pack.stop();
    const pressedAt = recorded.find((s) => s.v.pressedAt > 0)?.v.pressedAt ?? 0;
    const before = recorded.filter((s) => s.t <= pressedAt && s.v.flying > 0);
    const from = before[0]?.v;
    const at = before.at(-1)?.v;
    expect(at, 'the pack was in the air under the press').toBeDefined();
    const left = (at?.packY ?? 0) - (at?.gridY ?? 0);
    expect(left, `a snap would show: the grid is still ${left}px away of ${(from?.packY ?? 0) - (at?.gridY ?? 0)}px`).toBeGreaterThan(40);
    const after = recorded.filter((s) => s.t > pressedAt && s.v.flying > 0);
    expect(after.length, 'the way home is a flight, not a cut').toBeGreaterThan(0);
    // (A tenth of the way left: what one late frame of the opening may still show.)
    const towardGrid = after.filter((s) => s.v.packY < (at?.packY ?? 0) - left / 10)
      .map((s) => `+${s.t - pressedAt}ms: ${(at?.packY ?? 0) - s.v.packY}px toward the grid (of ${left})`);
    expect(towardGrid, 'the pack went toward the grid after B').toEqual([]);

    // …and the question keeps its way back, as from any minimize.
    await settle(page, {timeoutMs: 20_000});
    expect((await surfaces(page)).stranded, 'no question left asked of nobody').toBe(0);
    expect(await pressUntil(page, 'Enter', async () => (await surfaces(page)).handEmbedded, {tries: 4, settleMs: 2_000}),
      'A brings the step back — inside the workspace').toBe(true);
  });
});
