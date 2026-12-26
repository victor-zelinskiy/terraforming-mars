import * as fs from 'fs';
import {test, expect} from './consoleTest';
import {cinematicBeat, openConsole, settle} from './consoleStart';
import {noveltyWalk, walkMemory} from './noveltyWalk';

/**
 * THE GALLERY OF THE QUESTIONS — every KIND of question the server can ask, opened on the couch's layout and looked at (the screen census's
 * companion, beside the gallery of the saved games). The console composes most questions before the press, so a pilot's game never sees them
 * standing alone — and a page reloaded in the middle of one, a seat asked out of turn, a batch the server took halfway all do. The kinds are
 * found by the engine's fuzz (`tests/fuzz/questionAtlas.ts`), and the table behind each page is live (`tests/fuzz/atlasServer.ts`): its
 * previews answer, and a press plays on.
 *
 * …AND EVERY KIND OF NOTICE (`tests/fuzz/noticeAtlas.ts`): the seat stands on the table one answer before it, and the answer comes while it looks.
 *
 * It asserts that the console stands over the question — never a stranded one — and nothing more: the census is the judge of what it saw.
 *
 * OPT-IN — `TM_E2E_ATLAS=<the atlas's file>` with the atlas's server as the shared one (`TM_E2E_SHARED_SERVER=1 BASE_URL=…`) and
 * `TM_E2E_VISUAL_CENSUS=1`; `TM_E2E_GALLERY_PART=2/6` takes every sixth kind, from the second; `TM_E2E_GALLERY_TABLES='22 422'` — these
 * numbers alone, whatever the part. No test stands here without it.
 */
const ATLAS = process.env.TM_E2E_ATLAS ?? '';
const memory = walkMemory();

type AtlasPage = {kind: string, seed: number, step: number, seat: string};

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
      test(`the question ${at} · ${asked.kind.slice(0, 90)}`, async ({page, request}) => {
        test.setTimeout(300_000);
        await page.setViewportSize({width: 1920, height: 1080});
        const stood = await request.post(`/atlas/stand?page=${at}`);
        expect(stood.ok(), `the table stands on its question: ${stood.ok() ? '' : await stood.text()}`).toBe(true);
        test.info().annotations.push({type: 'question', description: `${asked.kind} · seed ${asked.seed}, answer ${asked.step}`});
        await openConsole(page, asked.seat, '&consoleProfile=tv&realtime=0');
        await settle(page, {timeoutMs: 12_000}).catch(() => undefined);
        await cinematicBeat(page, 1_500, 'the question as it stands — the census reads a screen at rest');
        await expect(page.locator('.con-stranded'), 'a question the console has no surface for').toHaveCount(0);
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
