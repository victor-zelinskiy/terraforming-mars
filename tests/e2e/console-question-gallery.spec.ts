import * as fs from 'fs';
import {test, expect, Page} from './consoleTest';
import {cinematicBeat, composerLoaded, openActionFocus, openCardActions, openConsole, openHandPlayComposer, press, settle, waitForBoardHome, walkFocusUntil} from './consoleStart';
import {noveltyWalk, walkMemory} from './noveltyWalk';
import {openColoniesSection} from './cardTradeDoor';
import {seedIdentity} from './campaignFixtures';

/**
 * THE GALLERY OF THE QUESTIONS — every KIND of question the server can ask, opened on the couch's layout and looked at (the screen census's
 * companion, beside the gallery of the saved games). The console composes most questions before the press, so a pilot's game never sees them
 * standing alone — and a page reloaded in the middle of one, a seat asked out of turn, a batch the server took halfway all do. The kinds are
 * found by the engine's fuzz (`tests/fuzz/questionAtlas.ts`), and the table behind each page is live (`tests/fuzz/atlasServer.ts`): its
 * previews answer, and a press plays on.
 *
 * …AND EVERY KIND OF NOTICE (`tests/fuzz/noticeAtlas.ts`): the seat stands on the table one answer before it, and the answer comes while it looks.
 *
 * …AND EVERY KIND OF SHEET A TURN OPENS ITSELF (`tests/fuzz/pressAtlas.ts`): a card played from the hand, an action of a card on the table, the
 * plan of the Hydronetwork, the stage of a colony. The seat stands at its menu, and the sheet is opened by the suite's own hands.
 *
 * …AND EVERY KIND OF SCREEN A CAMPAIGN HAS (`tests/fuzz/campaignAtlas.ts`): its map between two missions, the end of a mission with its lots and
 * its cards to carry, the start of a mission that begins with a legacy.
 *
 * It asserts that the console stands over the question — never a stranded one — and nothing more: the census is the judge of what it saw.
 *
 * OPT-IN — `TM_E2E_ATLAS=<the atlas's file>` with the atlas's server as the shared one (`TM_E2E_SHARED_SERVER=1 BASE_URL=…`) and
 * `TM_E2E_VISUAL_CENSUS=1`; `TM_E2E_GALLERY_PART=2/6` takes every sixth kind, from the second; `TM_E2E_GALLERY_TABLES='22 422'` — these
 * numbers alone, whatever the part. No test stands here without it.
 */
const ATLAS = process.env.TM_E2E_ATLAS ?? '';
const memory = walkMemory();

type AtlasPage = {kind: string, seed: number, step: number, seat: string, card?: string, name?: string};

/** The sheets a turn opens itself (`pressAtlas.ts`). */
const isSheet = (kind: string): boolean => /^(?:play|action|hydro|colony) /.test(kind);

/** Walk a grid's cursor onto `hit` — a snake over its rows (an arrow stops at the end of one). */
async function walkGrid(page: Page, hit: () => Promise<boolean>, where: () => Promise<string>, tiles: number): Promise<boolean> {
  let vertical: 'ArrowDown' | 'ArrowUp' = 'ArrowDown';
  for (let row = 0; row < 8; row++) {
    if (await walkFocusUntil(page, hit, where, Math.max(tiles, 4) + 2)) {
      return true;
    }
    const was = await where();
    await press(page, vertical, 260);
    if (await where() === was) {
      vertical = vertical === 'ArrowDown' ? 'ArrowUp' : 'ArrowDown';
      await press(page, vertical, 260);
    }
  }
  return hit();
}

/** Open the sheet from the board home: the play of `card`, its action, a colony's stage — or, with no card, the Hydronetwork's plan. */
async function openSheet(page: Page, card: string | undefined, what: string): Promise<void> {
  // (A game played with no page has cards nobody took: the page hands them over first, batch by batch.)
  await waitForBoardHome(page);
  if (card === undefined) {
    const plan = page.locator('.con-hydro');
    for (let i = 0; i < 4 && await plan.count() === 0; i++) {
      await press(page, 'Period', 1_100); // RT → the quick wheel
      await press(page, 'ArrowLeft', 1_600); // its left slot → the Hydronetwork
    }
    await plan.waitFor({timeout: 15_000});
    return;
  }
  if (what === 'colony') {
    await openColoniesSection(page);
    const focused = () => page.evaluate(() => document.querySelector('.con-coltile--focused')?.getAttribute('data-test') ?? '');
    const tiles = await page.locator('.con-coltile').count();
    expect(await walkGrid(page, async () => await focused() === `con-colony-${card}`, focused, tiles), `«${card}» is focused among the colonies`).toBe(true);
    // (A opens its trade; where no fleet may go it opens the colony itself, and an idle one may keep its place: whatever stands is looked at.)
    await press(page, 'Enter', 1_200);
    return;
  }
  if (what === 'play') {
    await openHandPlayComposer(page, card);
    return;
  }
  await openCardActions(page);
  // (A card of two actions is two tiles, and the one the rules keep shut answers no A: «Automated Convoys» without the energy of its first.)
  const focused = () => page.evaluate(() => {
    const tile = document.querySelector('.con-cardactions__tile--focused');
    const open = !['rules', 'activated'].includes(tile?.getAttribute('data-action-verdict') ?? '');
    return `${tile?.getAttribute('data-action-card') ?? ''}${open ? '' : ' (shut)'}`;
  });
  const tiles = await page.locator('.con-cardactions__tile[data-action-card]').count();
  expect(await walkGrid(page, async () => await focused() === card, focused, tiles), `«${card}» is focused among the actions`).toBe(true);
  await openActionFocus(page);
  await composerLoaded(page);
}

/** The kinds of this part, each with its place in the atlas. The turn's own menu is the board home: every game stands on it. */
function pagesOfThisPart(): ReadonlyArray<{at: number, page: AtlasPage}> {
  const part = /^(\d+)\/(\d+)$/.exec(process.env.TM_E2E_GALLERY_PART ?? '1/1');
  const [at, of] = part === null ? [1, 1] : [Number(part[1]), Number(part[2])];
  const asked = (process.env.TM_E2E_GALLERY_TABLES ?? '').split(/[\s,]+/).filter((n) => n !== '').map(Number);
  const pages = (JSON.parse(fs.readFileSync(ATLAS, 'utf8')) as ReadonlyArray<AtlasPage>).map((page, i) => ({at: i, page})).filter(({page}) => page.kind !== 'or:menu');
  return asked.length > 0 ? pages.filter((page) => asked.includes(page.at)) : pages.filter((_, i) => i % of === at - 1);
}

if (ATLAS !== '') {
  test.describe('THE GALLERY OF THE QUESTIONS — every kind the server asks, on the couch\'s layout', () => {
    for (const {at, page: asked} of pagesOfThisPart()) {
      test(`the question ${at} · ${asked.card === undefined ? '' : `${asked.card} · `}${asked.kind.slice(0, 90)}`, async ({page, request}) => {
        test.setTimeout(300_000);
        await page.setViewportSize({width: 1920, height: 1080});
        // (A campaign is played again up to its page: its missions one after another.)
        const stood = await request.post(`/atlas/stand?page=${at}`, {timeout: 180_000});
        expect(stood.ok(), `the table stands on its question: ${stood.ok() ? '' : await stood.text()}`).toBe(true);
        test.info().annotations.push({type: 'question', description: `${asked.kind} · seed ${asked.seed}, answer ${asked.step}`});
        if (asked.name !== undefined) {
          await seedIdentity(page, asked.name);
        }
        if (asked.kind.startsWith('campaign map ')) {
          await page.goto(`/campaign?id=${asked.seat}&consoleProfile=tv`);
          await page.locator('.cmap__card').first().waitFor({timeout: 60_000});
          await page.locator('.boot-loader').waitFor({state: 'detached', timeout: 60_000}).catch(() => undefined);
          await settle(page, {timeoutMs: 12_000}).catch(() => undefined);
          await cinematicBeat(page, 1_500, 'the map as it stands — the census reads a screen at rest');
          await noveltyWalk(page, memory, `campaign ${at}`, 25_000);
          return;
        }
        await openConsole(page, asked.seat, '&consoleProfile=tv&realtime=0');
        await settle(page, {timeoutMs: 12_000}).catch(() => undefined);
        await cinematicBeat(page, 1_500, 'the question as it stands — the census reads a screen at rest');
        await expect(page.locator('.con-stranded'), 'a question the console has no surface for').toHaveCount(0);
        if (isSheet(asked.kind)) {
          await openSheet(page, asked.card, asked.kind.slice(0, asked.kind.indexOf(' ')));
          await settle(page, {timeoutMs: 8_000}).catch(() => undefined);
          await cinematicBeat(page, 1_500, 'the sheet as it opens — the census reads a screen at rest');
          await noveltyWalk(page, memory, `sheet ${at}`, 15_000);
          await expect(page.locator('.con-stranded'), 'a sheet that left the console without a surface').toHaveCount(0);
          return;
        }
        if (asked.kind.startsWith('notice ')) {
          const came = await request.post(`/atlas/next?page=${at}`);
          expect(came.ok(), `the answer comes: ${came.ok() ? '' : await came.text()}`).toBe(true);
          // (A notice may wait for its scene, or be told by it: what stands is the census's to read, not this file's to demand.)
          await page.locator('.con-notif').first().waitFor({state: 'visible', timeout: 25_000}).catch(() => undefined);
          test.info().annotations.push({type: 'notice', description: `${await page.locator('.con-notif').count()} on the screen`});
          await cinematicBeat(page, 2_500, 'the notice stands — the census reads it');
          await noveltyWalk(page, memory, `notice ${at}`, 12_000);
          return;
        }
        // (The end of a game is a ceremony and a workspace of its own behind it: it takes the time of several questions.)
        const walked = await noveltyWalk(page, memory, `question ${at}`, asked.kind.startsWith('over') ? 150_000 : 30_000);
        test.info().annotations.push({type: 'walk', description: `${walked.presses} presses, ${walked.looks} looks`});
        // (A finished game has a way out, and the hand that looks round takes it: the menu, the next game's creation. No table asks there.)
        const home = asked.kind.startsWith('over') ? '.con-root, .con-start__frame, [data-screen-pane^="menu:"], [data-screen-pane^="create:"]' : '.con-root, .con-start__frame';
        await expect(page.locator(home).first(), 'the console stands').toBeVisible();
        // (A question may stand behind the scene the page opened with: it is asked for its surface again once the hand has looked round.)
        await expect(page.locator('.con-stranded'), 'a question the console has no surface for, behind what stood first').toHaveCount(0);
      });
    }
  });
}
