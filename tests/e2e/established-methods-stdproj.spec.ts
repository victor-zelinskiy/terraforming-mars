import {test, expect, APIRequestContext, Page} from './consoleTest';
import {
  cinematicBeat,
  createGameWithCards,
  openConsole,
  pickCards,
  playQueueCard,
  press,
  pressUntil,
  reloadConsole,
  submitSummary,
  walkToSummary,
} from './consoleStart';
import {readSettled} from './settledRead';
import {armWitness} from './witness';

// Regression: Established Methods makes the player perform TWO standard
// projects in sequence. Both top-level projectCard prompts must be served by
// the console-native Standard Projects workspace, never the stranded guard.

const EM = 'Established Methods';
const PRELUDES = [EM, 'Donation'];

function newGameConfig() {
  const expansions: Record<string, boolean> = {
    corpera: true, promo: true, venus: false, colonies: false,
    prelude: true, prelude2: false, turmoil: false, community: false,
    ares: false, moon: false, pathfinders: false, ceo: false,
    starwars: false, underworld: false, deltaProject: false,
  };
  return {
    players: [{name: 'EMTester', color: 'red', beginner: false, handicap: 0, first: true}],
    expansions, board: 'tharsis', seed: 0.42, randomFirstPlayer: false,
    clonedGamedId: undefined, undoOption: false, showTimers: false,
    fastModeOption: false, showOtherPlayersVP: false, testMode: true,
    aresExtremeVariant: false, politicalAgendasExtension: 'Standard',
    solarPhaseOption: false, removeNegativeGlobalEventsOption: false,
    modularMA: false, draftVariant: false, initialDraft: false,
    preludeDraftVariant: false, ceosDraftVariant: false, startingCorporations: 1,
    shuffleMapOption: false, randomMA: 'No randomization', includeFanMA: false,
    soloTR: false, customCorporationsList: ['Ecoline'], bannedCards: [], includedCards: [],
    customColoniesList: [],
    customPreludes: [EM, 'Donation', 'Loan', 'Martian Industries'],
    requiresMoonTrackCompletion: false, requiresVenusTrackCompletion: false,
    moonStandardProjectVariant: false, moonStandardProjectVariant1: false,
    altVenusBoard: false, escapeVelocity: undefined, twoCorpsVariant: false,
    customCeos: [], startingCeos: 3, startingPreludes: 4,
  };
}

async function prepareEstablishedMethods(page: Page, request: APIRequestContext): Promise<string> {
  const playerId = await createGameWithCards(request, [], {config: newGameConfig()});
  await openConsole(page, playerId);
  await walkToSummary(page, {
    onStep: async (stepPage, kind) => {
      if (kind === 'corporation') {
        const picked = await pickCards(stepPage, ['Ecoline']);
        expect(picked, 'the controlled corporation must be offered').toContain('Ecoline');
      } else if (kind === 'prelude') {
        const picked = await pickCards(stepPage, PRELUDES);
        expect(picked, 'the start deal must offer both controlled preludes')
          .toEqual(expect.arrayContaining(PRELUDES));
      }
    },
  });
  await submitSummary(page);

  // Resolve the known corporation and harmless companion Prelude first, then
  // press precisely Established Methods. Leaving another startup card queued
  // correctly blocks standard-project activation even though its prompt is
  // visible. Drive these identities directly: during a queue reflow cards
  // briefly leave the DOM, so a generic "play until target" helper can mistake
  // that seam for absence.
  const queued = (name: string) => page.locator(`.con-start__queue [data-queue-slot="${name}"]`);
  await expect(queued('Ecoline'), 'Ecoline arrived in the deployment queue')
    .toBeVisible({timeout: 30_000});
  expect(await playQueueCard(page, 'Ecoline'),
    'Ecoline never left the deployment queue').toBeTruthy();
  await expect(queued('Donation'), 'Donation arrived after the corporation')
    .toBeVisible({timeout: 30_000});
  expect(await playQueueCard(page, 'Donation'),
    'Donation never left the deployment queue').toBeTruthy();
  await expect(queued(EM),
    'Established Methods arrived in the deployment queue').toBeVisible({timeout: 30_000});
  expect(await playQueueCard(page, EM),
    'Established Methods never left the deployment queue').toBeTruthy();
  return playerId;
}

async function openStandardProjectPrompt(page: Page, ordinal: string): Promise<void> {
  const standardProjects = page.locator('.con-stdp');
  const mandatory = page.locator('.con-mandatory');
  const stranded = page.locator('.con-stranded');
  const started = Date.now();

  // A new interruptive prompt may first be announced. Only acknowledge that
  // structural surface; never press through an animation or a start-queue card.
  while (Date.now() - started < 30_000 && !(await standardProjects.isVisible().catch(() => false))) {
    await expect(stranded, `${ordinal} prompt was declared stranded before opening`).toHaveCount(0);
    if (await mandatory.isVisible().catch(() => false)) {
      await press(page, 'Enter', 700);
    } else {
      // The loop's tick is a STATE — the workspace or its announcement standing (bounded: the loop re-checks the guard).
      await expect.poll(async () => await standardProjects.isVisible().catch(() => false) || await mandatory.isVisible().catch(() => false),
        {timeout: 2_000}).toBe(true).catch(() => undefined);
    }
  }

  await expect(standardProjects, `${ordinal} prompt opened the Standard Projects workspace`)
    .toBeVisible({timeout: 5_000});
  await expect(page.locator('.con-stdp__card--focused.con-stdp__card--go'),
    `${ordinal} prompt focused an available standard project`).toHaveCount(1);

  // The leak detector confirms a stranded prompt after two one-second ticks.
  // Keep the real workspace standing beyond that boundary and prove the guard
  // never competes with it — the window IS the claim (the detector publishes no
  // tick of its own to wait for).
  await cinematicBeat(page, 2_750, 'the workspace stands past the leak detector\'s two-tick confirmation window');
  await expect(standardProjects).toBeVisible();
  await expect(stranded, `${ordinal} prompt showed the stranded guard`).toHaveCount(0);
}

test('EstablishedMethods: both std-project prompts served by .con-stdp, never stranded', async ({page, request}) => {
  test.setTimeout(300_000);
  const playerId = await prepareEstablishedMethods(page, request);

  await openStandardProjectPrompt(page, 'first');

  // The first server-authorized row is Power Plant (the energy icon). Test mode
  // supplies ample M€, so A submits it directly. The workspace intentionally
  // stays mounted and accepts the second prompt in place; prove the boundary
  // from authoritative game state, not from a transient DOM unmount.
  await expect(page.locator('.con-stdp__card--focused .std-icon--energy')).toHaveCount(1);
  const before = await (await request.get(`/api/player?id=${playerId}`)).json() as
    {thisPlayer: {energyProduction: number}};
  const target = {energyProduction: before.thisPlayer.energyProduction + 1, promptType: 'projectCard'};
  const posts: Array<string> = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('player/input')) {
      posts.push((r.postData() ?? '').slice(0, 200));
    }
  });
  // THE SCREEN OF THE NEXT QUESTION NEVER LEAVES (CI #224 / #225): recorded from before the press — the answer to the
  // first project IS the second question, this workspace's own. It once folded home and waited for a re-open.
  const stands = await armWitness(page, 'em-stdp-stands', () => document.querySelector('.con-stdp') !== null);
  let resolved = false;
  // Keep what the server ACTUALLY said, so a failure names the half that did not
  // happen (production vs the next prompt) instead of a bare boolean.
  let seen = '(never polled)';
  // The server's answer to one press — the press's own witness (and what a failure names).
  const serverResolved = async (): Promise<boolean> => {
    const view = await (await request.get(`/api/player?id=${playerId}`)).json() as
      {thisPlayer: {energyProduction: number}, waitingFor?: {type?: string, title?: unknown}};
    seen = `energyProduction=${view.thisPlayer.energyProduction} (want ${target.energyProduction}), ` +
      `waitingFor.type=${String(view.waitingFor?.type)} (want ${target.promptType})`;
    return view.thisPlayer.energyProduction === target.energyProduction && view.waitingFor?.type === target.promptType;
  };
  for (let attempt = 0; attempt < 4 && !resolved; attempt++) {
    await page.keyboard.press('Enter');
    // act → verify: the whole 6 s window for the server to move on, polled — then a retry only on the same row.
    resolved = await expect.poll(serverResolved, {timeout: 6_000, intervals: [150]}).toBe(true).then(() => true, () => false);
    if (!resolved) {
      await expect(page.locator('.con-stdp__card--focused .std-icon--energy'),
        'Power Plant stayed actionable after a guarded press').toHaveCount(1);
    }
  }
  console.log(`  [stdp] input POSTs during the presses: ${posts.length}`);
  posts.forEach((p) => console.log(`    ${p}`));
  expect(resolved,
    `the first project resolved and the second projectCard prompt became current — server said: ${seen}; ` +
    `${posts.length} input POST(s) were sent`)
    .toBeTruthy();

  await openStandardProjectPrompt(page, 'second');
  const seenStanding = (await stands.stop()).map((sample) => sample.v);
  expect(seenStanding.length, 'the record is not empty (a witness of nothing proves nothing)').toBeGreaterThan(0);
  expect(seenStanding.filter((v) => v !== true).length,
    'the Standard Projects never left the screen between the first project and the second question').toBe(0);
});

/** The Standard Projects workspace is the screen the player SEES — mounted,
 *  visible, and on top at its focused row (a hit test, never a computed style:
 *  the «Корпоративные архивы» blocker was a surface that was mounted, owned the
 *  pad and was painted over). */
async function stdpStands(page: Page): Promise<{ok: boolean, state: string}> {
  const s = await page.evaluate(() => {
    const root = document.querySelector('.con-stdp');
    const card = document.querySelector('.con-stdp__card--focused');
    const r = card?.getBoundingClientRect();
    const hit = r === undefined ? null : document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const start = document.querySelector('.con-start');
    return {
      stdp: root !== null,
      stdpVisible: root !== null && (root as HTMLElement).getClientRects().length > 0 &&
        getComputedStyle(root).visibility !== 'hidden' && Number(getComputedStyle(root).opacity) > 0.5,
      focused: card !== null,
      onTop: hit !== null && root !== null && root.contains(hit),
      hitClass: hit === null ? '' : String((hit as HTMLElement).className).slice(0, 80),
      start: start !== null,
      startVisible: start !== null && getComputedStyle(start).visibility !== 'hidden',
      mandatory: document.querySelector('.con-mandatory') !== null,
      stranded: document.querySelector('.con-stranded') !== null,
      crumb: (document.querySelector('.con-wshead')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120),
    };
  });
  return {ok: s.stdp && s.stdpVisible && s.focused && s.onTop && !s.stranded, state: JSON.stringify(s)};
}

test('EstablishedMethods: B → A brings the Standard Projects workspace back on top; a reload too', async ({page, request}) => {
  test.setTimeout(360_000);
  await prepareEstablishedMethods(page, request);
  await openStandardProjectPrompt(page, 'first');
  // Read AT REST (C — `readSettled`: the hit test at the focused row, the same answer twice).
  const standing = await readSettled(page, () => stdpStands(page), {message: 'the Standard Projects before the round trip'});
  expect(standing.ok, `before the round trip — ${standing.state}`).toBeTruthy();

  for (let round = 1; round <= 2; round++) {
    // B — «свернуть»: the decision is set aside, the board home carries the way back.
    const parked = await pressUntil(page, 'Escape', async () => !(await page.locator('.con-stdp').isVisible().catch(() => false)),
      {tries: 3, settleMs: 1200});
    await page.screenshot({path: `test-results/em-collapse-${round}-board.png`});
    expect(parked, `B minimized the Standard Projects (round ${round}) — ${(await stdpStands(page)).state}`).toBeTruthy();
    // A — back to the decision.
    await pressUntil(page, 'Enter', async () => (await stdpStands(page)).ok, {tries: 3, settleMs: 1800});
    await expect.poll(async () => (await stdpStands(page)).ok, {timeout: 15_000, intervals: [250]}).toBe(true)
      .catch(() => undefined);
    const back = await readSettled(page, () => stdpStands(page), {message: `the Standard Projects after B → A (round ${round})`});
    await page.screenshot({path: `test-results/em-collapse-${round}-restored.png`});
    expect(back.ok, `B → A (round ${round}): the Standard Projects stand on top — ${back.state}`).toBeTruthy();
  }

  await reloadConsole(page);
  if (!(await page.locator('.con-stdp').isVisible().catch(() => false)) &&
      await page.locator('.con-mandatory').isVisible().catch(() => false)) {
    await pressUntil(page, 'Enter', async () => (await stdpStands(page)).ok, {tries: 3, settleMs: 1800});
  }
  await expect.poll(async () => (await stdpStands(page)).ok, {timeout: 30_000, intervals: [250]}).toBe(true)
    .catch(() => undefined);
  const reloaded = await readSettled(page, () => stdpStands(page), {message: 'the Standard Projects after the reload'});
  await page.screenshot({path: 'test-results/em-collapse-reloaded.png'});
  expect(reloaded.ok, `after a reload the Standard Projects stand on top — ${reloaded.state}`).toBeTruthy();
});
