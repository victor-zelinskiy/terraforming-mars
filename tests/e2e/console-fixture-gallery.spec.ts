import * as fs from 'fs';
import * as path from 'path';
import {test, expect, Page} from './consoleTest';
import {cinematicBeat, fetchPlayerModel, FixtureName, loadFixtureSeats, openConsole, press, settle} from './consoleStart';

/**
 * THE GALLERY OF THE FIXTURES — every saved game of this suite, opened on the couch's layout and looked at (the screen census's
 * companion, beside the visual tour).
 *
 * A fixture is a table somebody arranged to stand on a rare screen, and the spec it was made for asks one thing of it: it presses
 * through, and the census reads what stood still on the way. Half of the states no 4K screen at rest had ever drawn (2026-12-25:
 * 1085 of 8529) belong to such tables — a step's second row, a candidate the rules refuse, the thing a card opens. So each is
 * opened at the seat that is asked, looked over with the cursor, inspected, taken two steps in and led back out.
 *
 * It asserts that the console stands, and nothing more: the census is the judge of what it saw. A press may end the question —
 * the table is a copy of its own, and nobody plays it on.
 *
 * OPT-IN — `TM_E2E_FIXTURE_GALLERY=1`, with `TM_E2E_VISUAL_CENSUS=1`; `TM_E2E_GALLERY_PART=2/6` takes every sixth one, from the
 * second. No test stands here without it: six hundred skipped ones would be the suite's longest line.
 */
const ENABLED = process.env.TM_E2E_FIXTURE_GALLERY === '1';

const RASTER = {viewport: {width: 1920, height: 1080}, query: '&consoleProfile=tv'};

function fixturesOfThisPart(): ReadonlyArray<FixtureName> {
  const part = /^(\d+)\/(\d+)$/.exec(process.env.TM_E2E_GALLERY_PART ?? '1/1');
  const [at, of] = part === null ? [1, 1] : [Number(part[1]), Number(part[2])];
  return fs.readdirSync(path.resolve(__dirname, 'fixtures')).filter((file) => file.endsWith('.json')).sort()
    .filter((_, i) => i % of === at - 1).map((file) => file.slice(0, -'.json'.length) as FixtureName);
}

/** Rest, then the beat the census needs to call it a screen and read it. */
async function look(page: Page, what: string): Promise<void> {
  await settle(page, {timeoutMs: 12_000}).catch(() => undefined);
  await cinematicBeat(page, 1500, `the gallery looks at ${what} — the census reads a screen at rest`);
}

/** What a hand does with a screen it does not know: look along it, look into it, go in, come back. */
const WALK: ReadonlyArray<readonly [string, string]> = [
  ['KeyX', 'the thing under the cursor, inspected'], ['Escape', 'back from it'],
  ['ArrowRight', 'the next one'], ['ArrowDown', 'the one below'], ['KeyX', 'that one, inspected'], ['Escape', 'back from it'],
  ['Enter', 'a step in'], ['ArrowRight', 'the next one of the step'], ['KeyE', 'the next section'], ['Enter', 'a second step'],
  ['Escape', 'a level back'], ['Escape', 'another level back'],
];

if (ENABLED) {
  test.describe('THE GALLERY OF THE FIXTURES — every saved game looked at on the couch\'s layout', () => {
    for (const fixture of fixturesOfThisPart()) {
      test(`the gallery · ${fixture}`, async ({page, request}) => {
        test.setTimeout(150_000);
        await page.setViewportSize(RASTER.viewport);
        const seats = await loadFixtureSeats(request, fixture);
        // (The seat that is asked: its page is the one the table was arranged for.)
        let viewer = seats[0];
        for (const seat of seats) {
          if ((await fetchPlayerModel(request, seat)).waitingFor !== undefined) {
            viewer = seat;
            break;
          }
        }
        await openConsole(page, viewer, RASTER.query);
        await look(page, `${fixture}, as it stands`);
        for (const [key, what] of WALK) {
          await press(page, key, 500);
          await look(page, `${fixture}: ${what}`);
        }
        await expect(page.locator('.con-root, .con-start__frame').first(), 'the console stands').toBeVisible();
      });
    }
  });
}
