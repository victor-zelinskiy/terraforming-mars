import * as fs from 'fs';
import * as path from 'path';
import {test, expect, Page} from './consoleTest';
import {cinematicBeat, fetchPlayerModel, FixtureName, loadFixtureSeats, openConsole, press, settle} from './consoleStart';
import {noveltyWalk, walkMemory} from './noveltyWalk';

/**
 * THE GALLERY OF THE FIXTURES — every saved game of this suite, opened on the couch's layout and looked at (the screen census's
 * companion, beside the visual tour).
 *
 * A fixture is a table somebody arranged to stand on a rare screen, and the spec it was made for asks one thing of it: it presses
 * through, and the census reads what stood still on the way. Half of the states no 4K screen at rest had ever drawn (2026-12-25:
 * 1085 of 8529) belong to such tables — a step's second row, a candidate the rules refuse, the thing a card opens. So each is
 * opened at the seat that is asked: a question is walked two steps in, and at the seat's own turn every card it holds — in the
 * hand, on the table — is taken as far as its question, and the last one played.
 *
 * It asserts that the console stands, and nothing more: the census is the judge of what it saw. A press may end the question —
 * the table is a copy of its own, and nobody plays it on.
 *
 * OPT-IN — `TM_E2E_FIXTURE_GALLERY=1`, with `TM_E2E_VISUAL_CENSUS=1`; `TM_E2E_GALLERY_PART=2/6` takes every sixth one, from the
 * second; `TM_E2E_GALLERY_TABLES="cargo-mechs fringe-colony"` takes these alone (a cure is looked at in minutes). `TM_E2E_GALLERY_WALK=wide`
 * looks round instead of through the cards: `noveltyWalk.ts`. No test stands here without the switch: six hundred skipped ones would be the suite's longest line.
 */
const ENABLED = process.env.TM_E2E_FIXTURE_GALLERY === '1';
const WIDE = process.env.TM_E2E_GALLERY_WALK === 'wide';
/** One memory for the worker: a table is pressed where the one before it was not. */
const memory = walkMemory();

const RASTER = {viewport: {width: 1920, height: 1080}, query: '&consoleProfile=tv'};

function fixturesOfThisPart(): ReadonlyArray<FixtureName> {
  const part = /^(\d+)\/(\d+)$/.exec(process.env.TM_E2E_GALLERY_PART ?? '1/1');
  const [at, of] = part === null ? [1, 1] : [Number(part[1]), Number(part[2])];
  const asked = (process.env.TM_E2E_GALLERY_TABLES ?? '').split(/\s+/).filter((name) => name !== '');
  return fs.readdirSync(path.resolve(__dirname, 'fixtures')).filter((file) => file.endsWith('.json')).map((file) => file.slice(0, -'.json'.length)).sort()
    .filter((name) => asked.length === 0 || asked.includes(name)).filter((_, i) => i % of === at - 1).map((name) => name as FixtureName);
}

/** Rest, then the beat the census needs to call it a screen and read it. */
async function look(page: Page, what: string): Promise<void> {
  await settle(page, {timeoutMs: 12_000}).catch(() => undefined);
  await cinematicBeat(page, 1500, `the gallery looks at ${what} — the census reads a screen at rest`);
}

/** What a hand does with a screen it does not know: look along it, look into it, go in, come back. */
const WALK: ReadonlyArray<readonly [string, string]> = [
  ['KeyX', 'the thing under the cursor, inspected'], ['Escape', 'back from it'],
  ['ArrowRight', 'the next one'], ['ArrowDown', 'the one below'],
  ['Enter', 'a step in'], ['ArrowRight', 'the next one of the step'], ['Enter', 'a second step'], ['Enter', 'a third'],
];

/**
 * THE TABLE IS AT ITS OWN TURN: what the fixture was arranged for is a card of the seat's — in the hand, or on the table with an
 * action. (The first gallery pressed along the board and opened the awards six hundred times: 62 tables gave two states no pass
 * had drawn, 2026-12-25.) Every card is taken as far as its question and led back; the last one is played.
 */
async function throughTheCards(page: Page, fixture: string, screen: string, wheel: string, along: string, most: number): Promise<boolean> {
  const stands = page.locator(screen);
  for (let i = 0; i < 2 && await stands.count() === 0; i++) {
    await press(page, 'Period', 700);
    await press(page, wheel, 1400);
  }
  if (await stands.count() === 0) {
    return false;
  }
  await look(page, `${fixture}: ${screen}`);
  const composer = page.locator('.con-composer, .con-cardactions__stagewrap');
  let asked = false;
  for (let i = 0; i < most && await stands.count() > 0; i++) {
    await press(page, 'Enter', 1200);
    if (await composer.count() > 0) {
      asked = true;
      await look(page, `${fixture}: card ${i + 1} of ${screen} asks`);
      await press(page, 'ArrowDown', 400);
      await look(page, `${fixture}: card ${i + 1}, the next row`);
      if (i === most - 1) {
        break;
      }
      await press(page, 'Escape', 1000);
    }
    await press(page, along, 500);
  }
  return asked;
}

/** The step that stands is confirmed, and what it brings is looked at. */
async function commit(page: Page, fixture: string): Promise<void> {
  for (const what of ['the press', 'what it brought', 'and what that brought']) {
    await press(page, 'Enter', 1500);
    await look(page, `${fixture}: ${what}`);
  }
}

/** One level at a time to the board (a finished step may have left it already). */
async function toTheBoard(page: Page): Promise<void> {
  for (let i = 0; i < 5 && await page.locator('.con-hand, .con-cardactions, .con-composer').count() > 0; i++) {
    await press(page, 'Escape', 900);
  }
}

if (ENABLED) {
  test.describe('THE GALLERY OF THE FIXTURES — every saved game looked at on the couch\'s layout', () => {
    for (const fixture of fixturesOfThisPart()) {
      test(`the gallery · ${fixture}`, async ({page, request}) => {
        test.setTimeout(WIDE ? 420_000 : 240_000);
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
        if (WIDE) {
          const walked = await noveltyWalk(page, memory, fixture, 200_000);
          test.info().annotations.push({type: 'walk', description: `${fixture}: ${walked.presses} presses, ${walked.looks} looks`});
          await expect(page.locator('body'), 'the page is alive').toBeVisible();
          return;
        }
        // (A question of the table's own is walked as it stands; at the seat's own turn the cards are.)
        const menu = (await fetchPlayerModel(request, viewer)).waitingFor;
        if (menu !== undefined && menu.type === 'or' && await page.locator('.con-start__frame, .con-task-host, .con-reveal, .con-parl, .con-hand').count() === 0) {
          if (await throughTheCards(page, fixture, '.con-cardactions', 'ArrowUp', 'ArrowDown', 3)) {
            await commit(page, fixture);
          }
          await toTheBoard(page);
          if (await throughTheCards(page, fixture, '.con-hand', 'Enter', 'ArrowRight', 3)) {
            await commit(page, fixture);
          }
        } else {
          for (const [key, what] of WALK) {
            await press(page, key, 500);
            await look(page, `${fixture}: ${what}`);
          }
        }
        // (A LONG LAST LOOK: what the last press set in motion lands, and every figure stands against the server's word. A walk that ended
        // on the press read a token still in the air as a face that lies.)
        await look(page, `${fixture}: at the end`);
        await cinematicBeat(page, 6_000, 'the last look outlives every story the last press began');
        await look(page, `${fixture}: when all has landed`);
        await expect(page.locator('.con-root, .con-start__frame').first(), 'the console stands').toBeVisible();
      });
    }
  });
}
