import {test, expect, Page} from './consoleTest';
import {createCampaign, campaignModelAs, devCommit, launchMission} from './campaignFixtures';
import {cinematicBeat, openConsole, press, settle} from './consoleStart';
import {TENDER_IDS} from '../../src/common/campaign/tenders';

/**
 * THE VISUAL TOUR — A PASS THAT STANDS ON THE STATES NO OTHER PASS STANDS ON (the screen census's companion:
 * `screenCensus.ts`; the layout audit: `layoutAudit.ts`).
 *
 * The census reads every screen a pass stands on — and a defect is still not found on a screen no pass walks. Six of
 * them reached a player first (2026-12-06): the start of a campaign's later mission — its legacy overview, its tenders,
 * the summary's notice, a pile of three corporations under the first action — is walked by one autopilot game in
 * eight, and never opened where a pilot has nothing to press (an overview is read, not played).
 *
 * So this pass does not play: it STANDS. It builds the field's state with the campaign's own doors (the first mission
 * committed over the dev door — two corporations carried, three tenders granted) and walks the second mission's start
 * as a reader would: every step of the wizard, the legacy overview and the tenders door from it, the summary with the
 * start pressed ONCE (what the notice says before the second press), and the first screens of the game. At each stop
 * it waits for rest and a beat longer — the census takes its read there; the pass asserts nothing of the layout
 * itself (the audit's classes are the judge, the census file the record).
 *
 * OPT-IN — `TM_E2E_VISUAL_TOUR=1`, with `TM_E2E_VISUAL_CENSUS=1` (without the census the tour reads nothing). It is a
 * census pass: it never stands for a verdict of the suite.
 */
const ENABLED = process.env.TM_E2E_VISUAL_TOUR === '1';

const RASTERS = [
  // THE FIELD'S OWN: the couch's layout on a 1920×1080 page.
  {id: 'field-tv-1080', viewport: {width: 1920, height: 1080}, query: '&consoleProfile=tv'},
  {id: 'tv-4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'},
  {id: 'handheld', viewport: {width: 1280, height: 800}, query: '&consoleProfile=handheld'},
];

/** Stand on the screen: rest, then the beat the census needs to call it a screen and read it. */
async function stand(page: Page, what: string): Promise<void> {
  await settle(page).catch(() => undefined);
  await cinematicBeat(page, 1800, `the tour stands on ${what} — the census reads a screen at rest`);
}

const crumbOf = async (page: Page): Promise<string> =>
  ((await page.locator('.con-wshead').first().textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);

test.describe('THE VISUAL TOUR — the start of a campaign\'s second mission, stood on', () => {
  for (const raster of RASTERS) {
    test(`the wizard, the legacy overview, the tenders, the summary's notice, the first screens · ${raster.id}`, async ({page, request}) => {
      test.skip(!ENABLED, 'opt-in: TM_E2E_VISUAL_TOUR=1 (with TM_E2E_VISUAL_CENSUS=1)');
      test.setTimeout(600_000);
      await page.setViewportSize(raster.viewport);

      // ── THE FIELD'S STATE: a «Тендеры» campaign, its first mission committed — two corporations carried by the
      //    viewer's line, three tenders in its portfolio — and the second mission launched.
      const {id} = await createCampaign(request, {}, {missionCount: 3, rewardMode: 'tenders'});
      await launchMission(request, id);
      // (Two corporations AND two projects carried: the legacy overview's row of FOUR is the one the field saw cut.)
      await devCommit(request, id, [0, 1], {
        lineages: {0: ['Ecoline', 'Thorgate', 'PhoboLog'], 1: ['Helion']},
        carryover: {0: ['Asteroid Mining', 'Solar Wind Power']},
        tenders: {0: [TENDER_IDS[0], TENDER_IDS[1], TENDER_IDS[2]]},
      });
      const {yourPlayerId} = await launchMission(request, id);
      expect(yourPlayerId, 'the second mission seats the viewer').toBeTruthy();
      expect((await campaignModelAs(request, id, 'Alice')).missions.length, 'the campaign has its second mission').toBeGreaterThan(1);

      await openConsole(page, String(yourPlayerId), raster.query);
      const start = page.locator('.con-start__frame');
      await expect(start, 'the start wizard stands').toHaveCount(1, {timeout: 60_000});
      const stops: Array<string> = [];
      const note = async (what: string): Promise<void> => {
        await stand(page, what);
        stops.push(`${what} · «${await crumbOf(page)}»`);
        // (The stop as the eye has it — beside the census's word, for whoever reads a finding of this pass.)
        await page.screenshot({path: test.info().outputPath(`stop-${String(stops.length).padStart(2, '0')}.png`)}).catch(() => undefined);
      };
      await note('the wizard\'s first step');

      // ── THE LEGACY OVERVIEW (R3) and THE TENDERS (L3) — read-only doors of the wizard: opened, stood on, left.
      await press(page, 'KeyV', 900);
      await note('the legacy overview');
      await press(page, 'Escape', 900);
      await note('back from the legacy overview');
      // (B on the wizard itself COLLAPSES the start — so a door is left by B only when the crumb says it opened.)
      const wizard = await crumbOf(page);
      await press(page, 'KeyC', 900);
      await note('the tenders');
      if (await crumbOf(page) !== wizard) {
        await press(page, 'Escape', 900);
        await note('back from the tenders');
      }

      // ── THE WIZARD, step by step, as far as A and RT carry it: A commits a single-pick step, RT advances a
      //    multi-pick one. At the summary the start is pressed ONCE and the screen stood on — the notice, if the
      //    table has one to give — before the second press begins the game.
      let summaryPressed = false;
      for (let i = 0; i < 28; i++) {
        const crumb = await crumbOf(page);
        if (!/Старт партии|Start of/i.test(crumb)) {
          break;
        }
        if (/Сводка|Summary/i.test(crumb) && !summaryPressed) {
          summaryPressed = true;
          await note('the summary');
          await press(page, 'Enter', 900);
          await note('the summary after the first press of the start');
          continue;
        }
        await press(page, i % 2 === 0 ? 'Enter' : 'Period', 900);
        await note(`the wizard after press ${i + 1}`);
      }

      // ── THE FIRST SCREENS OF THE GAME — the first action's stage with its played piles, then whatever A opens.
      for (let i = 0; i < 6; i++) {
        await note(`the game, stop ${i + 1}`);
        await press(page, 'Enter', 900);
      }
      console.log(`[visual tour · ${raster.id}] ${stops.length} stop(s):\n  ${stops.join('\n  ')}`);
      expect(stops.length, 'the tour stood on the start').toBeGreaterThan(6);
    });
  }
});
