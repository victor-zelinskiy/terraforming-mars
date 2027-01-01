import {test, expect, Page} from './consoleTest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {bootIntoGame, placeTile, press, settle, soloGameConfig} from './consoleStart';
import {armWitness} from './witness';
import {readSettled} from './settledRead';

/**
 * Console-native · the corporation's MANDATORY FIRST ACTION — the Game Start
 * Workspace's own final conditional stage.
 *
 * Drives a real solo game (Tharsis Republic forced via customCorporationsList)
 * to the player's first turn, where the `corporationInitialAction` prompt must
 * now be served INSIDE the start flow: the workspace's «ПЕРВОЕ ДЕЙСТВИЕ» stage
 * — the corporation card on its source seat, the briefing beside it, ONE clear
 * CTA — and NOT by the retired standalone confirm modal, and NOT behind a
 * mandatory announce plate (the workspace itself is the presentation).
 *
 * Asserts: the stage panel (mandatory framing + the printed ask + the honest
 * placement follow-up note), the seated corporation card, the continuous
 * breadcrumb, the ABSENCE of the modal/announce, that A submits the option
 * (the workspace yields to the city placement), and the COMPLETION BARRIER:
 * the workspace never paints again while the placement's own chain (the
 * commit flight, the follow-ups) is still running — it returns exactly once.
 */

const OUT_DIR = path.resolve('screenshots', 'console-corp-first-action');

/**
 * A deterministic solo game whose only dealable corp is Tharsis Republic:
 * exactly ONE dealable corporation, so the wizard's corp step is forced to the
 * subject — a corporation whose first action ("Place a city tile") exercises
 * the stage's ask + the placement follow-up + the completion barrier.
 *
 * PRELUDES ARE ON, and projects are bought, ON PURPOSE: that is the flow's
 * WIDEST journey composition (КОРПОРАЦИЯ + ПРОЕКТЫ + ПРОЛОГИ + ПЕРВОЕ
 * ДЕЙСТВИЕ + ГОТОВО), which is the only shape in which the rail's fixed
 * geometry reserve can clip its last stage — the reported «ГОТОВО обрезан».
 * A no-prelude game fits in any reserve and would have watched that bug ship.
 * It also puts the stage where it belongs in the order: after the preludes.
 */
const GAME_CONFIG = soloGameConfig({
  players: [{name: 'FirstActionTester', color: 'red', beginner: false, handicap: 0, first: true}],
  seed: 0.42,
  startingCorporations: 1,
  customCorporationsList: ['Tharsis Republic'],
  expansions: {corpera: true, prelude: true},
  customPreludes: ['Donation', 'Loan', 'Martian Industries', 'Metals Company'],
  startingPreludes: 4,
});

async function shoot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(OUT_DIR, {recursive: true});
  await page.screenshot({path: path.join(OUT_DIR, `${name}.png`)});
}

async function key(page: Page, code: string, settleMs = 450): Promise<void> {
  await press(page, code, settleMs);
}

/** The start workspace is PAINTED (mounted-and-hidden is the yield pose). */
async function startPainted(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const el = document.querySelector('.con-start');
    return el !== null &&
      (el as HTMLElement).checkVisibility({opacityProperty: true, visibilityProperty: true});
  }).catch(() => false);
}

/** The journey rail's fit: every item inside the rail's box, and the items' labels. */
async function railFitOf(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector('.con-jrail');
    if (root === null) {
      return {ok: false, reason: 'no rail', overflowing: [] as Array<string>};
    }
    const box = root.getBoundingClientRect();
    const items = Array.from(document.querySelectorAll('.con-jrail__item'));
    const overflowing = items
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5);
      })
      .map((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim());
    return {
      ok: items.length > 0,
      reason: '',
      overflowing,
      labels: items.map((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim()),
    };
  });
}

test.describe('console corp first action — the start workspace stage', () => {
  test.use({viewport: {width: 1920, height: 1080}, deviceScaleFactor: 1, screen: {width: 1920, height: 1080}});

  test('the mandatory first action is the start flow\'s own stage — no modal, one return from the placement', async ({page, request}) => {
    test.setTimeout(300_000);

    // ── The pregame, stopped with the corporationInitialAction prompt live
    //    (the API seed answers everything before it; the console then opens
    //    straight onto the workspace's standing first-action stage).
    await bootIntoGame(page, request, {
      config: GAME_CONFIG,
      // NAMED, never left to the seeder's default: `customCorporationsList`
      // only guarantees the corp is IN the deal, and testMode deals eight — so
      // the default «pick a CALM corporation» would deliberately step around
      // the one corp this spec exists to look at.
      corporation: 'Tharsis Republic',
      preludes: ['Donation', 'Loan'],
      buy: 2,
      until: 'startRelease',
    });

    // ── THE STAGE — the workspace serves the prompt itself, seamlessly.
    const stage = page.locator('.con-start__firstact');
    await stage.waitFor({state: 'visible', timeout: 60_000});
    // The rise + panel entrance settle. The start is a phase-long scene, so its quiet is waited for softly — the reads
    // below that measure wait for rest themselves.
    await settle(page, {timeoutMs: 20_000}).catch(() => { /* the measured reads below still wait for rest */ });
    await shoot(page, '01-first-action-stage');

    // The RETIRED surfaces must never appear in the start flow: the standalone
    // confirm modal and the announce plate (the workspace IS the presentation).
    await expect.poll(() => page.locator('.con-composer--corpfirst').count(), {message: 'the standalone first-action modal must never rise inside the start flow'}).toBe(0);
    await expect.poll(() => page.locator('.con-mandatory').count(), {message: 'no announce plate — the stage presents the action itself'}).toBe(0);

    // The corporation card stands on the SOURCE SEAT (one physical card).
    await expect.poll(() => page.locator('.con-start__embedsource [data-embed-source-slot] :is(.card-container, .pcard, [class*="plite"])').count()).toBeGreaterThan(0);

    // Mandatory framing + the printed ask (Tharsis: place a city tile).
    // AS LARGE AS ITS ROOM HOLDS IT: whatever size the briefing takes on the couch, it ends over «РАЗЫГРАНО» and inside the deployment.
    const over = await readSettled(page, () => stage.evaluate((el) => {
      const [plate, room] = [el.getBoundingClientRect(), (el.parentElement ?? el).getBoundingClientRect()];
      return Math.round(Math.max(0, room.top - plate.top, plate.bottom - room.bottom, plate.right - room.right));
    }));
    expect(over, 'the briefing stands inside its room').toBeLessThanOrEqual(1);
    const kicker = (await stage.locator('.con-start__firstact-kicker').innerText()).toUpperCase();
    expect(kicker).toContain('ОБЯЗАТЕЛЬНО');
    const ask = await stage.locator('.con-start__firstact-ask').innerText();
    expect(ask.trim()).not.toBe('');
    expect(ask).toContain('тайл города');

    // The honest post-confirm follow-up note NAMES the tile + carries its
    // pictogram (the shared «ДАЛЕЕ» presenter — composer parity).
    const notes = await stage.locator('.con-start__firstact-next').allInnerTexts();
    expect(notes.join(' ')).toContain('тайл города');
    await expect.poll(() => stage.locator('.con-start__firstact-next-tile').count()).toBeGreaterThan(0);

    // The continuous breadcrumb: the stage advanced ONLY the tail.
    await expect.poll(async () => (await page.locator('.con-wshead').innerText()).toUpperCase()).toContain('ПЕРВОЕ ДЕЙСТВИЕ');

    // ── THE JOURNEY RAIL MUST NOT EAT ITS LAST STAGE. The rail's width is a
    //    fixed geometry reserve AND an `overflow: hidden` clip, so adding a
    //    conditional stage to the flow can silently push «ГОТОВО» out of the
    //    box (it did — the reported «финальный этап обрезан»). Assert the
    //    INVARIANT, never the reserve's number: every item is fully inside
    //    the rail, and the terminal one is present.
    const railFit = await readSettled(page, () => railFitOf(page), {settle: false, message: 'the journey rail'});
    expect(railFit.ok, railFit.reason).toBeTruthy();
    expect(railFit.overflowing, 'a journey stage is clipped out of the rail').toEqual([]);
    expect((railFit.labels ?? []).join(' ').toUpperCase(),
      'the terminal stage must be on the rail').toContain('ГОТОВО');

    // The ONE clear CTA.
    const cta = (await stage.locator('.con-start__firstact-cta-label').innerText()).toUpperCase();
    expect(cta).toContain('ВЫПОЛНИТЬ ПЕРВОЕ ДЕЙСТВИЕ');

    // ── A performs the action: the workspace yields to the city placement.
    await key(page, 'Enter', 1800);
    // ⚠️ EVERY `.con-context` read here is BOUNDED. The config leaves
    // Playwright's actionTimeout at its default 0 (unlimited), so an
    // `innerText()` against a panel that has UNMOUNTED auto-waits until the
    // TEST timeout kills it — this spec burned its whole 300 s exactly there:
    // the first Enter of the placement loop below landed on the seeded legal
    // cell, `.con-context` left with the placement, and the next read hung
    // forever. An absent panel must read as «not placing», never as a wait.
    // (A poll of the panel's words — within the old loop's own budget, 20 × (2 s read + 0.6 s).)
    const placing = await expect.poll(async () =>
      (await page.locator('.con-context').innerText({timeout: 2000}).catch(() => '')).includes('РАЗМЕЩЕНИЕ ТАЙЛА'),
    {timeout: 52_000, intervals: [600]}).toBe(true).then(() => true, () => false);
    await shoot(page, '02-city-placement');
    expect(placing, 'the city placement follow-up never opened').toBeTruthy();
    await expect.poll(() => startPainted(page), {message: 'the workspace yields to the board placement'}).toBe(false);

    // ── THE COMPLETION BARRIER — pick a legal cell, then SAMPLE the paint:
    //    the workspace must not reappear while the placement's chain (the
    //    tile's commit flight, the reward beat, any follow-up) is running —
    //    it returns exactly once, onto a settled frame.
    // …through the SHARED primitive, never a hand-rolled key loop. Placement
    // is TWO-PHASE (A locks the cell, a SECOND A past the dwell commits) and a
    // d-pad step UNLOCKS and moves in one press — so the obvious
    // «Enter, check, ArrowRight» rotation that used to stand here could never
    // commit anything: it re-locked and un-locked the same cell 24 times and
    // then reported that the workspace «never came back».
    //    RECORDED from the aim (the workspace yielded, asserted above) through the commit press to the return — a
    //    COEXISTENCE claim («painted while the chain stands»), so `settled`: what a frame can paint.
    const barrier = await armWitness(page, 'corp-first-action-barrier', () => {
      const el = document.querySelector('.con-start');
      return {
        painted: el !== null && (el as HTMLElement).checkVisibility({opacityProperty: true, visibilityProperty: true}),
        chainBusy: document.querySelectorAll('.con-tileplace, .con-context__task-kicker').length > 0,
        gone: el === null,
      };
    }, {settled: true});
    expect(await placeTile(page), 'the city placement never resolved').toBeTruthy();
    // The workspace has genuinely returned once the chain is quiet — or it released straight to the board (both are a
    // settled end state). Within the old sampler's own budget (80 rounds of 250 ms plus its reads).
    const back = await barrier.waitFor((v) => (v.painted && !v.chainBusy) || v.gone, {timeoutMs: 25_000}).then((sample) => sample, () => undefined);
    const returned = back !== undefined;
    const midChainFlash = (await barrier.stop()).some((sample) => (back === undefined || sample.t <= back.t) && sample.v.painted && sample.v.chainBusy);
    await shoot(page, '03-back-after-the-chain');
    expect(midChainFlash, 'the workspace flashed back MID-CHAIN (the completion barrier failed)').toBeFalsy();
    expect(returned, 'the workspace never came back after the placement chain').toBeTruthy();
  });
});
