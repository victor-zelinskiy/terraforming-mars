import {expect, Page, test} from './consoleTest';
import {createGameWithCards, soloGameConfig} from './consoleStart';
import {createCampaign, launchMission, seedIdentity} from './campaignFixtures';
import type {ObservedSample} from './observeCore';
import {armWitness, witnessOf} from './witness';

/**
 * SCENE TRANSITION LIFECYCLE — the readiness-gated curtain of every screen
 * boundary (menu ⇄ game ⇄ campaign).
 *
 * What is pinned here, per the director's contract:
 *  1. The destination is COMPOSED before it is shown: at the frame the
 *     curtain starts its reveal dissolve, the destination's root (and, for a
 *     new game, the start workspace) already exists — never a bare star
 *     texture the scene then pops onto.
 *  2. The anti-flash text policy: a fast load shows NO status text at all;
 *     once text is shown (a slow load) it stays readable — the reveal may not
 *     start under the minimum dwell.
 *  3. The exit funnel: leaving a game goes UNDER the curtain (no raw
 *     teardown), and a campaign mission's exit lands on ITS campaign map,
 *     not the generic menu.
 *
 * The probe is a MutationObserver armed BEFORE the first navigation (an
 * after-the-fact query cannot testify about the reveal frame), sampling in
 * the same mutation batch — per the testing rules, never rAF.
 */

type SceneSnapshot = {
  conRoot: boolean;
  startFrame: boolean;
  menu: boolean;
  campaignMap: boolean;
};

type SceneProbe = {
  sawCurtain: boolean;
  /** The STATIC pre-Vue curtain (#boot-curtain) stood at DOMContentLoaded —
   *  i.e. the very first painted frame was already the transition scene,
   *  never dark frames the Vue curtain then blinks over. */
  staticCurtainAtStart: boolean;
  footShownAt: number;
  revealStartAt: number;
  curtainRemovedAt: number;
  atRevealStart: SceneSnapshot | null;
};

async function armTransitionProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const probe = {
      sawCurtain: false,
      staticCurtainAtStart: false,
      footShownAt: 0,
      revealStartAt: 0,
      curtainRemovedAt: 0,
      atRevealStart: null as unknown,
    };
    (window as unknown as {__sceneProbe: unknown}).__sceneProbe = probe;
    const snapshot = () => ({
      conRoot: document.querySelector('.con-root') !== null,
      startFrame: document.querySelector('.con-start__frame') !== null,
      menu: document.querySelector('.cm-menu') !== null,
      campaignMap: document.querySelector('.cmap__card') !== null,
    });
    const check = () => {
      const load = document.querySelector('.con-load');
      if (load !== null) {
        probe.sawCurtain = true;
        if (probe.footShownAt === 0 && load.querySelector('.con-load__foot--shown') !== null) {
          probe.footShownAt = performance.now();
        }
        if (probe.revealStartAt === 0 && load.classList.contains('con-load-fade-leave-active')) {
          probe.revealStartAt = performance.now();
          probe.atRevealStart = snapshot();
        }
      } else if (probe.sawCurtain && probe.curtainRemovedAt === 0) {
        probe.curtainRemovedAt = performance.now();
        if (probe.atRevealStart === null) {
          // The leave class lasts one fade — if a mutation batch skipped it,
          // the removal frame is the (later, stricter) witness.
          probe.atRevealStart = snapshot();
          probe.revealStartAt = probe.curtainRemovedAt;
        }
      }
    };
    const mo = new MutationObserver(check);
    const start = () => {
      probe.staticCurtainAtStart = document.getElementById('boot-curtain') !== null &&
        document.documentElement.classList.contains('tm-boot-cover');
      mo.observe(document.documentElement, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['class'],
      });
      check();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else {
      start();
    }
  });
}

function readProbe(page: Page): Promise<SceneProbe> {
  return page.evaluate(() => (window as unknown as {__sceneProbe: SceneProbe}).__sceneProbe);
}

const EMBLEM_WITNESS = 'scene-transition:emblem';
type EmblemSeen = {native: boolean, widths: Array<number>};

/** The emblem's story in the LAST document (the boot's own — an earlier one is the blank page the recording was armed
 *  on): console-native at its first sample, the min / max width over every sample that saw the emblem. */
function foldEmblem(samples: ReadonlyArray<ObservedSample<EmblemSeen>>): {min: number, max: number, samples: number, nativeAtStart: boolean} {
  const doc = samples.at(-1)?.doc;
  const own = samples.filter((s) => s.doc === doc);
  const seen = own.filter((s) => s.v.widths.length > 0);
  const widths = seen.flatMap((s) => s.v.widths);
  return {
    min: widths.length > 0 ? Math.min(...widths) : Number.POSITIVE_INFINITY,
    max: widths.length > 0 ? Math.max(...widths) : 0,
    samples: seen.length,
    nativeAtStart: own[0]?.v.native === true,
  };
}

/** The dwell the director guarantees once status text was shown (base ms,
 *  minus slack for timer/paint jitter). */
const MIN_TEXT_DWELL_OBSERVED_MS = 950;

/**
 * Leave the game through the system overlay (KeyM → the «To main menu» plate
 * → its confirm card) — the console's one exit door; the desktop corner
 * button is display:none in console mode.
 */
async function exitViaSystemMenu(page: Page): Promise<void> {
  // A single KeyM can land in a busy boot beat — retry the press, but only
  // while the overlay is NOT up (a second press would toggle it closed).
  await expect(async () => {
    if (!(await page.locator('.con-sys--menu').isVisible())) {
      await page.keyboard.press('KeyM');
    }
    await expect(page.locator('.con-sys--menu')).toBeVisible({timeout: 1500});
  }).toPass({timeout: 20_000});
  await page.click('.con-sysact__plate--exit');
  await page.waitForSelector('.con-sysconfirm', {timeout: 5_000});
  await page.keyboard.press('Enter');
}

test.describe('scene transition lifecycle', () => {
  test('a new game reveals INTO its start workspace, with the anti-flash text policy holding', async ({page, request}) => {
    const playerId = await createGameWithCards(request, [], {config: soloGameConfig()});
    await armTransitionProbe(page);
    await page.goto(`/player?id=${playerId}&console=1`);
    await page.waitForSelector('.con-load', {state: 'detached', timeout: 60_000});
    await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 150_000});

    const probe = await readProbe(page);
    expect(probe.sawCurtain, 'the curtain must cover the boot').toBeTruthy();
    expect(probe.staticCurtainAtStart,
      'the STATIC pre-Vue curtain must stand from the document\'s first frame — no dark gap').toBeTruthy();
    expect(probe.atRevealStart, 'the reveal frame must have been witnessed').not.toBeNull();
    // The whole point of the rework: at the FIRST visible frame the shell is
    // already standing and the start workspace is already composed — the
    // player never sees a bare atmosphere or a board a workspace pops over.
    expect(probe.atRevealStart!.conRoot, 'ConsoleShell must exist at the reveal').toBeTruthy();
    expect(probe.atRevealStart!.startFrame, 'the start workspace must be composed at the reveal').toBeTruthy();
    // Anti-flash: either the text never existed (fast load), or it was held
    // readable before the reveal began.
    if (probe.footShownAt !== 0) {
      expect(probe.revealStartAt - probe.footShownAt).toBeGreaterThanOrEqual(MIN_TEXT_DWELL_OBSERVED_MS);
    }
  });

  test('a slow boot fetch shows the readable status line, then reveals', async ({page, request}) => {
    const playerId = await createGameWithCards(request, [], {config: soloGameConfig()});
    await page.route('**/api/player*', async (route) => {
      await new Promise((r) => setTimeout(r, 2600));
      await route.continue();
    });
    await armTransitionProbe(page);
    await page.goto(`/player?id=${playerId}&console=1`);
    // The wait is real → the status block must exist and carry copy.
    const foot = page.locator('.con-load__foot--shown');
    await expect(foot).toBeVisible({timeout: 10_000});
    await expect(page.locator('.con-load__status')).not.toHaveText('');
    await page.waitForSelector('.con-load', {state: 'detached', timeout: 60_000});

    const probe = await readProbe(page);
    expect(probe.footShownAt, 'the status block must have been shown').toBeGreaterThan(0);
    expect(probe.revealStartAt - probe.footShownAt,
      'text that was shown must have been held readable').toBeGreaterThanOrEqual(MIN_TEXT_DWELL_OBSERVED_MS);
    expect(probe.atRevealStart!.conRoot).toBeTruthy();
  });

  test('the curtain emblem holds ONE size through the whole boot (TV profile — the rem base is scaled from the first frame)', async ({page, request}) => {
    const playerId = await createGameWithCards(request, [], {config: soloGameConfig()});
    // A settled TV session: forced profile + the seed the last session left —
    // the scale `computeTvUiScale` gives THIS page's viewport (the device
    // descriptor's 1280×720 → 0.6667; the 4K census pass's 1920×1080 → 1:
    // never a constant, or a pass on another default viewport reads a stale
    // seed corrected mid-boot as the defect). Seeding exactly that makes the
    // live recompute a confirmation, so the ONLY thing that could resize the
    // emblem is the rem-base defect this guard pins (console-native arriving
    // mid-cover used to re-scale every rem member of the curtain — «круг
    // скачет по скейлу»).
    const vp = page.viewportSize() ?? {width: 1280, height: 720};
    const seedScale = Math.round(Math.min(2.5, Math.max(0.4, Math.min(vp.width / 1920, vp.height / 1080))) * 10000) / 10000;
    await page.addInitScript((uiScale) => {
      localStorage.setItem('tm_console_profile', 'tv');
      localStorage.setItem('tm_console_profile_seed', JSON.stringify({profile: 'tv', uiScale}));
    }, seedScale);
    // RECORDED from the document's first element on (`armWitness` — its init script re-installs in every document,
    // samples in the task the product writes and on every frame): the emblem's painted widths and whether the
    // console-native class stands on <html>.
    await armWitness<EmblemSeen>(page, EMBLEM_WITNESS, () => ({
      native: document.documentElement.classList.contains('console-native'),
      widths: Array.from(document.querySelectorAll('.con-load__scene'))
        .map((el) => el.getBoundingClientRect().width)
        .filter((w) => w > 0),
    }));
    await page.goto(`/player?id=${playerId}&console=1`);
    await page.waitForSelector('.con-load', {state: 'detached', timeout: 60_000});

    const probe = foldEmblem(await witnessOf<EmblemSeen>(page, EMBLEM_WITNESS).stop());
    expect(probe.nativeAtStart,
      'console-native must be on <html> from the document\'s first frame — it is what pins the rem base').toBeTruthy();
    // Only a dead recorder reads none (the curtain stands for the whole boot).
    expect(probe.samples).toBeGreaterThan(0);
    expect(probe.max - probe.min,
      `the emblem re-scaled mid-boot (${probe.min}px → ${probe.max}px over ${probe.samples} samples)`)
      .toBeLessThanOrEqual(1);
  });

  test('exiting an ordinary game goes under the curtain and reveals a composed main menu', async ({page, request}) => {
    const playerId = await createGameWithCards(request, [], {config: soloGameConfig()});
    await page.goto(`/player?id=${playerId}&console=1`);
    await page.waitForSelector('.con-load', {state: 'detached', timeout: 60_000});
    await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 150_000});

    // Arm the probe for the NEXT document (the exit reload) before leaving.
    await armTransitionProbe(page);
    await exitViaSystemMenu(page);
    await page.waitForURL((url) => !url.pathname.includes('player'), {timeout: 30_000});
    await page.waitForSelector('.cm-menu', {timeout: 30_000});
    await page.waitForSelector('.con-load', {state: 'detached', timeout: 30_000});

    const probe = await readProbe(page);
    expect(probe.sawCurtain, 'the exit must ride the curtain — never a raw teardown').toBeTruthy();
    expect(probe.staticCurtainAtStart,
      'the exit reload\'s first frame must already be the curtain (no blink)').toBeTruthy();
    expect(probe.atRevealStart!.menu, 'the menu must be composed at the reveal').toBeTruthy();
  });

  test('exiting a campaign mission lands on ITS campaign map, not the generic menu', async ({page, request}) => {
    const campaign = await createCampaign(request);
    const launched = await launchMission(request, campaign.id);
    expect(launched.yourPlayerId).toBeTruthy();

    await seedIdentity(page, 'Alice');
    await page.goto(`/player?id=${launched.yourPlayerId}&console=1`);
    await page.waitForSelector('.con-load', {state: 'detached', timeout: 60_000});
    await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 150_000});

    await armTransitionProbe(page);
    await exitViaSystemMenu(page);
    await page.waitForURL((url) => url.pathname.includes('campaign'), {timeout: 30_000});
    expect(new URL(page.url()).searchParams.get('id')).toBe(campaign.id);
    await page.waitForSelector('.cmap__card', {timeout: 30_000});
    await page.waitForSelector('.con-load', {state: 'detached', timeout: 30_000});

    const probe = await readProbe(page);
    expect(probe.sawCurtain).toBeTruthy();
    expect(probe.staticCurtainAtStart,
      'the exit reload\'s first frame must already be the curtain (no blink)').toBeTruthy();
    expect(probe.atRevealStart!.campaignMap, 'the campaign map must be composed at the reveal').toBeTruthy();
  });
});
