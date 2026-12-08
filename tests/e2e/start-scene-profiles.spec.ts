import {test, expect, Page} from './consoleTest';
import {fillPicks, press, waitStepDealSettled} from './consoleStart';
import {readSettled} from './settledRead';
import {auditLayout} from './layoutAudit';
import {layoutLines} from './layoutAuditJudge';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * START-SCENE polish verification — REALISTIC card counts (NOT testMode: the
 * memory rule is "never calibrate console fit on testMode", so this deals a
 * full 2-corp / 4-prelude / 10-project setup) across the 4 target display
 * profiles. Produces screenshots/start-scene/<preset>/ for the Preludes /
 * Projects / Summary review; a Playwright render is a SANITY check (no
 * overflow / scroll / broken layout, root-pinned rail, cards larger) — the couch
 * read is still the real TV.
 */

const OUT_ROOT = path.resolve('screenshots', 'start-scene');

type Preset = {id: string, viewport: {width: number, height: number}, dpr: number, q: string};

const PRESETS: ReadonlyArray<Preset> = [
  {id: 'tv-4k', viewport: {width: 3840, height: 2160}, dpr: 1, q: ''},
  {id: 'standard-1080', viewport: {width: 1920, height: 1080}, dpr: 1, q: '&consoleProfile=auto'},
  {id: 'small-720', viewport: {width: 1280, height: 720}, dpr: 1, q: ''},
  {id: 'deck-800', viewport: {width: 1280, height: 800}, dpr: 1, q: ''},
];

/** A realistic solo base+prelude game: 2 corps, 4 preludes, 10 project buy. */
function newGameConfig() {
  const expansions: Record<string, boolean> = {
    corpera: true, promo: false, venus: false, colonies: false,
    prelude: true, prelude2: false, turmoil: false, community: false,
    ares: false, moon: false, pathfinders: false, ceo: false,
    starwars: false, underworld: false, deltaProject: false,
  };
  return {
    players: [{name: 'SetupTester', color: 'red', beginner: false, handicap: 0, first: true}],
    expansions, board: 'tharsis', seed: 0.42, randomFirstPlayer: false, clonedGamedId: undefined,
    undoOption: false, showTimers: false, fastModeOption: false, showOtherPlayersVP: false,
    testMode: false, aresExtremeVariant: false, politicalAgendasExtension: 'Standard',
    solarPhaseOption: false, removeNegativeGlobalEventsOption: false, modularMA: false,
    draftVariant: false, initialDraft: false, preludeDraftVariant: false, ceosDraftVariant: false,
    startingCorporations: 2, shuffleMapOption: false, randomMA: 'No randomization', includeFanMA: false,
    soloTR: false, customCorporationsList: [], bannedCards: [], includedCards: [], customColoniesList: [],
    customPreludes: [], requiresMoonTrackCompletion: false, requiresVenusTrackCompletion: false,
    moonStandardProjectVariant: false, moonStandardProjectVariant1: false, altVenusBoard: false,
    escapeVelocity: undefined, twoCorpsVariant: false, customCeos: [], startingCeos: 3, startingPreludes: 4,
  };
}

async function shoot(page: Page, preset: Preset, name: string): Promise<void> {
  const dir = path.join(OUT_ROOT, preset.id);
  fs.mkdirSync(dir, {recursive: true});
  await page.screenshot({path: path.join(dir, `${name}.png`)});
}

async function key(page: Page, code: string, settleMs = 700): Promise<void> {
  await press(page, code, settleMs);
}

/**
 * THE CURSOR IS WHOLE (2026-12-05) — the summary's first tile of a row stands on the very edge of the pane, and the
 * cursor rings a tile OUTSIDE its box (a lift of 4 % and a hard ring): on the 4K screenshot of this very spec the ring
 * had a top, a right side and a bottom — and no left side (the pane is a scroller: it clips sideways too). The layout
 * audit's second question (`layoutAudit.ts` — every cursor of the screen, its hard ring against its clipping
 * ancestors), asked once the cursor HAS ARRIVED: the tile's ring layer fully lit and no transition of the tile — its
 * lift, its ring — still running (a STATE; a read mid-arrival would find no ring at all and call that «whole»).
 */
async function expectCursorWhole(page: Page, preset: Preset, what: string): Promise<void> {
  await expect.poll(() => page.evaluate(() => {
    const tile = document.querySelector('.con-start__summary .con-start__mini--focused');
    if (tile === null) {
      return 'no focused tile';
    }
    const own = tile.getAnimations({subtree: true}).filter((a) => a.playState === 'running' && (a.effect as KeyframeEffect | null)?.target === tile);
    return own.length > 0 ? 'arriving' : getComputedStyle(tile, '::after').opacity;
  }), {message: `${preset.id}: ${what} — the cursor arrives`, timeout: 10_000}).toBe('1');
  const audit = await auditLayout(page, `${preset.id}: ${what}`);
  const rings = audit.read.rings ?? [];
  console.log(`[cursor whole] ${preset.id} · ${what}:`, JSON.stringify(rings));
  // (The read holds its subject — the summary's cursor, with an outer ring — or it proves nothing.)
  expect(rings.filter((r) => r.sig.includes('con-start__mini')).length, `${preset.id}: ${what} — the summary's cursor was read`).toBe(1);
  // (Soft: the walk goes on to the next tile whatever this one says — every tile of the walk is asked in one pass.)
  expect.soft(layoutLines(audit.findings.filter((f) => f.kind === 'cursor-cut')), `${preset.id}: ${what} — the cursor's ring is whole`).toEqual([]);
}

/** The live wizard step — the workspace breadcrumb's SUBJECT (lower-cased;
 *  '' while the deal cinematic still owns the frame). */
async function activeSubject(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.querySelector('.con-wshead__layer--deep .con-wshead__subject');
    return (el?.textContent ?? '').trim().toLowerCase();
  });
}

/** No native scrollbar anywhere (console-native invariant). Non-fatal: logs
 *  so every screen is still captured for the visual review even on overflow. */
async function assertNoScroll(page: Page, label: string): Promise<void> {
  const overflow = await page.evaluate(() => {
    const d = document.documentElement;
    // The wizard CARD body must NOT scroll internally (the cards fit); the
    // summary/ceremony body may (overflow-y:auto) — only check the card body.
    const cards = document.querySelector('.con-start__body--cards');
    const bodyScroll = cards !== null && cards.scrollHeight > cards.clientHeight + 1;
    return {
      x: d.scrollWidth > d.clientWidth + 1, y: d.scrollHeight > d.clientHeight + 1,
      bodyScroll, sw: d.scrollWidth, cw: d.clientWidth, sh: d.scrollHeight, ch: d.clientHeight,
    };
  });
  if (overflow.x || overflow.y || overflow.bodyScroll) {
    console.warn(`[overflow] ${label}: doc-x=${overflow.x} doc-y=${overflow.y} ` +
      `cardBody=${overflow.bodyScroll} (${overflow.sw}×${overflow.sh} vs ${overflow.cw}×${overflow.ch})`);
  } else {
    console.log(`[ok] ${label}: no document / card-body scroll`);
  }
}

/** The flow is one header child on the fixed second tier. Its LEFT edge is the
 *  connector hand-off under the root marker on every profile; the active
 *  chapter remains expanded even when secondary chrome tightens. Read AT REST
 *  (`readSettled` — two equal reads a frame apart, FLAKE ZERO class C): the
 *  journey rail's chapter swap and the step's entrance are boxes still moving. */
async function assertFlowGeometry(page: Page, preset: Preset): Promise<void> {
  const flow = await readSettled(page, () => page.evaluate(() => {
    const head = document.querySelector('.con-start__wshead')?.getBoundingClientRect();
    const flowTierEl = document.querySelector<HTMLElement>('.con-start__wshead .con-wshead__flow');
    const flowTier = flowTierEl?.getBoundingClientRect();
    const rail = document.querySelector('.con-start__wshead .con-jrail')?.getBoundingClientRect();
    const mark = document.querySelector('.con-start__wshead .con-wshead__mark')?.getBoundingClientRect();
    const stem = document.querySelector('.con-start__wshead .con-wshead__flow-stem')?.getBoundingClientRect();
    const opacity = (selector: string) =>
      Number(getComputedStyle(document.querySelector(selector) as Element).opacity);
    const breadcrumbFits = Array.from(document.querySelectorAll<HTMLElement>(
      '.con-start__wshead .con-wshead__subject, .con-start__wshead .con-wshead__step',
    )).every((el) => el.scrollWidth <= el.clientWidth + 1);
    const flowLabelsFit = Array.from(document.querySelectorAll<HTMLElement>(
      '.con-jrail__phase--open .con-jrail__label',
    )).every((el) => el.scrollWidth <= el.clientWidth + 1);
    /* A label span is content-sized, so the check above can only ever be
       true — what actually cuts a stage off is the rail's own INVISIBLE
       RESERVE. Both edges are fixed widths with `overflow: hidden` (root
       --con-jrail-expanded-w, open chapter max-width), so a profile that
       raises the type ladder has to be measured against them: past either
       one the last stages vanish silently instead of being named.
       ⚠ NEITHER edge is readable through `scrollWidth` on the element the
       content lives in: `__view` is `overflow: visible`, so the browser
       reports scrollWidth === clientWidth however far the chapters spill,
       and the clip happens one level up on the ROOT. Measured naively this
       returns a constant 0 on a perfectly fitting rail AND on a butchered
       one. Compare real edges instead: the rightmost chapter box against
       the reserve, and the chapter's content against its own cap. */
    const railRoom = (() => {
      const root = document.querySelector<HTMLElement>('.con-start__wshead .con-jrail');
      const view = document.querySelector<HTMLElement>('.con-jrail__view--expanded');
      if (root === null || view === null) {
        return -999;
      }
      const right = Array.from(view.children).reduce(
        (max, el) => Math.max(max, el.getBoundingClientRect().right),
        view.getBoundingClientRect().left);
      return Math.round(root.getBoundingClientRect().right - right);
    })();
    const chapterRoom = (() => {
      const body = document.querySelector<HTMLElement>('.con-jrail__phase--open .con-jrail__phase-body');
      if (body === null) {
        return -999;
      }
      // THE OPEN CHAPTER SHOWS ALL OF ITS MAP: its body is as wide as what it holds (the fold opens to its content —
      // it was a cap, and a long opening lost its last step to it). What the body has against what it wants.
      return Math.round(body.clientWidth - body.scrollWidth);
    })();
    return {
      count: document.querySelectorAll('.con-start__wshead .con-jrail').length,
      connectorCount: document.querySelectorAll('.con-start__wshead .con-wshead__flow-connector').length,
      leftHandoffGap: flowTier === undefined || flowTierEl === null || rail === undefined ? -999 :
        Math.round(rail.left - flowTier.left - parseFloat(getComputedStyle(flowTierEl).paddingLeft)),
      rootAxisGap: mark === undefined || stem === undefined ? -999 :
        Math.round((mark.left + mark.width / 2) - (stem.left + stem.width / 2)),
      inside: head !== undefined && rail !== undefined &&
        rail.top >= head.top - 1 && rail.bottom <= head.bottom + 1,
      secondTier: flowTier !== undefined && rail !== undefined && mark !== undefined &&
        rail.top > mark.top + mark.height / 2 && flowTier.top >= mark.top,
      breadcrumbFits,
      flowLabelsFit,
      railRoom,
      chapterRoom,
      expandedOpacity: opacity('.con-jrail__view--expanded'),
      compactOpacity: opacity('.con-jrail__view--compact'),
      /* THE PROFILE'S OWN SCALE. Every length below is a CSS pixel, and the
         console authors its whole layout in rem against `--con-ui-scale` — so
         a sub-pixel authoring residue is worth 1px at 1080 and 2px at 4K. A
         flat pixel tolerance is therefore a guard that gets STRICTER the
         bigger the screen, which is how `tv-4k` alone failed «connector
         follows the root diamond axis» at 3px while every other profile
         passed at ≤2. Budget in the console's own logical units instead. */
      uiScale: Number(getComputedStyle(document.documentElement)
        .getPropertyValue('--con-ui-scale').trim() || '1') || 1,
    };
  }), {message: `${preset.id}: the journey rail`});
  expect(flow.count, `${preset.id}: one flow instance`).toBe(1);
  expect(flow.connectorCount, `${preset.id}: one root-to-flow connector`).toBe(1);
  // ⚠️ TOLERANCES IN LOGICAL UNITS, never in raw CSS pixels — see `uiScale`.
  const slack = Math.max(2, Math.ceil(2 * flow.uiScale));
  expect(Math.abs(flow.leftHandoffGap),
    `${preset.id}: stable left rail hand-off (scale ${flow.uiScale})`).toBeLessThanOrEqual(slack);
  expect(Math.abs(flow.rootAxisGap),
    `${preset.id}: connector follows the root diamond axis (scale ${flow.uiScale})`).toBeLessThanOrEqual(slack);
  expect(flow.inside, `${preset.id}: flow tier stays inside WorkspaceHeader`).toBeTruthy();
  expect(flow.secondTier, `${preset.id}: flow is below the breadcrumb row`).toBeTruthy();
  expect(flow.breadcrumbFits, `${preset.id}: flow never clips the local breadcrumb`).toBeTruthy();
  expect(flow.expandedOpacity, `${preset.id}: top-level active chapter stays expanded`).toBeGreaterThan(flow.compactOpacity);
  expect(flow.flowLabelsFit, `${preset.id}: expanded flow keeps every active stage named`).toBeTruthy();
  expect(flow.railRoom, `${preset.id}: the journey fits its geometry reserve (px to spare)`).toBeGreaterThanOrEqual(0);
  expect(flow.chapterRoom, `${preset.id}: the open chapter's body holds its whole map (px clipped: none)`).toBeGreaterThanOrEqual(0);
  // Report the MARGIN, not just the verdict: these two reserves are what a
  // type-ladder change spends, and a pass with 2px left is worth seeing.
  console.log(`[ok] ${preset.id} journey: ${flow.railRoom}px reserve / ${flow.chapterRoom}px chapter to spare`);
}

for (const preset of PRESETS) {
  test.describe(`start-scene · ${preset.id}`, () => {
    test.use({viewport: preset.viewport, deviceScaleFactor: preset.dpr, screen: preset.viewport});

    test('preludes / projects / summary layout', async ({page, request}) => {
      test.setTimeout(preset.viewport.width >= 3840 ? 300_000 : 150_000);
      const created = await request.post('/api/creategame', {data: newGameConfig()});
      expect(created.ok(), `create-game failed: ${created.status()}`).toBeTruthy();
      const model = await created.json() as {players: Array<{id: string}>};
      const id = model.players[0].id;

      await page.goto(`/player?id=${id}&console=1${preset.q}`);
      await page.waitForSelector('.con-start__frame', {timeout: 45_000});
      await page.waitForSelector('.con-load', {state: 'detached', timeout: 45_000}).catch(() => {});
      // What the old 4 s pause waited for, as STATES: the boot veil gone (the GPU warm-up paints the console under it
      // and swallows every key until it unmounts — `openConsole`'s own boundary), then the first step's deal ON SCREEN
      // and still (the step's own markers — the deal cinematic + fit).
      await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 150_000});
      await waitStepDealSettled(page);

      // Adaptive walk on the breadcrumb SUBJECT: A selects, RT (Period)
      // advances with the physical collect. Capture each screen.
      let shotPre = false;
      let shotProj = false;
      for (let round = 0; round < 26; round++) {
        if (await page.locator('.con-start__frame').count() === 0) {
          break;
        }
        const subject = await activeSubject(page);
        const onSummary = subject.includes('сводка') &&
          await page.locator('.con-start > .con-start__frame .con-start__summary').isVisible().catch(() => false);
        if (subject.includes('пролог') && !shotPre) {
          // The step's deal landed and stopped (the next A is aimed at a card that has ARRIVED).
          await waitStepDealSettled(page);
          await assertFlowGeometry(page, preset);
          await shoot(page, preset, '01-preludes');
          await assertNoScroll(page, preset.id + ' preludes');
          shotPre = true;
          // pick two preludes then advance (RT — the collect flight); each pick verified by the step's own slots
          await fillPicks(page, 2);
          await expect(page.locator(
            '.con-jrail [data-phase="selection"] [data-item="projects"]',
          ), 'projects unlock after the mandatory picks').toHaveClass(/con-jrail__item--available/);
          await expect(page.locator(
            '.con-jrail [data-phase="selection"] [data-item="summary"]',
          ), 'summary stays locked until Projects has been presented').toHaveClass(/con-jrail__item--locked/);
          await shoot(page, preset, '01b-preludes-ready');
          await key(page, 'Period', 1600);
          continue;
        }
        if (subject.includes('проект') && !shotProj) {
          await waitStepDealSettled(page);
          await expect(page.locator(
            '.con-jrail [data-phase="selection"] [data-item="summary"]',
          ), 'opening Projects unlocks the summary destination').toHaveClass(/con-jrail__item--available/);
          await assertFlowGeometry(page, preset);
          await shoot(page, preset, '02-projects');
          await assertNoScroll(page, preset.id + ' projects');
          shotProj = true;
          // buy a few projects (three, each verified by the step's own slots) then advance
          await fillPicks(page, 3);
          await key(page, 'Period', 1600);
          continue;
        }
        if (onSummary) {
          // The summary is no deal: `assertFlowGeometry` reads it at rest before the shot.
          await assertFlowGeometry(page, preset);
          await shoot(page, preset, '03-summary');
          await assertNoScroll(page, preset.id + ' summary');
          // The cursor arrives on the corporation — the first tile of the first row…
          await expectCursorWhole(page, preset, 'the summary, the cursor on the corporation (the first tile of its row)');
          // …and is walked down to the first project: the first tile of the row below.
          await key(page, 'ArrowDown', 500);
          await expect(page.locator('.con-start__summary .con-start__minirow--wrap .con-start__mini--focused'),
            `${preset.id}: the cursor walked down to a project`).toHaveCount(1);
          await expectCursorWhole(page, preset, 'the summary, the cursor on the first project of its row');
          await shoot(page, preset, '03b-summary-first-project');
          break;
        }
        if (subject.includes('корпорац')) {
          // A = select the focused corporation, RT = advance with collect.
          await key(page, 'Enter', 700);
          await key(page, 'Period', 1600);
          continue;
        }
        // Mid-deal — a press skips the cinematic.
        await key(page, 'Enter', 900);
      }

      expect(shotPre, 'reached the preludes step').toBeTruthy();
      expect(shotProj, 'reached the projects step').toBeTruthy();
    });
  });
}
