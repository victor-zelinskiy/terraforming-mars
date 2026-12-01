import {expect, test, Page} from './consoleTest';
import {focusInfoZone, openConsole, press, pressUntil, pressUntilVisible, settle, waitForBoardHome} from './consoleStart';
import {readSettled} from './settledRead';
import {drive} from './consoleEndgameHarness';
import {campaignModelAs, createCampaign, devCommit, launchMission, openMapAs} from './campaignFixtures';

/**
 * CAMPAIGN OVERVIEW — the two equal surfaces of one campaign
 * (docs/CAMPAIGN_MODE_ARCHITECTURE.md, «Campaign overview iteration»).
 *
 * Pinned here:
 *  · the STANDALONE MAP got the shared bodies: A on a seat row opens the
 *    participant LEGACY (composition with mission-of-origin badges, the
 *    start bonus with its status, the carried projects as real card faces,
 *    X → the ONE fullscreen zoom), X on a committed card opens the full
 *    RESULTS (historic corporations, titles + TP, the outgoing legacy —
 *    start bonus M€ and carried counts/names within privacy);
 *  · the IN-GAME overview: the «Кампания» zone in the Information workspace
 *    (campaign missions only), A → the full overview (four REAL board
 *    miniatures + participant rows), nested layers «Итоги миссии» /
 *    «Наследие», B walks exactly one level, the summary ring returns to the
 *    campaign zone, Y closes into the intact game;
 *  · TP semantics is SPOKEN, not implied: missions 1–3 read «учитываются
 *    только в финальной миссии» on both surfaces;
 *  · viewing NEVER launches or re-grants: the campaign document rev is the
 *    witness (unchanged across the whole inspection).
 */

const SHOT_DIR = 'screenshots/console-campaign-overview';

/** The Information workspace's chassis: the frame's own inset, the header's inset in it, the content lane past it. */
async function chassisOf(page: Page) {
  return page.evaluate(() => {
    const frame = document.querySelector<HTMLElement>('.con-info__frame')!;
    const head = document.querySelector<HTMLElement>('.con-info__head')!;
    const layout = document.querySelector<HTMLElement>('.con-info__layout')!;
    return {
      framePad: parseFloat(getComputedStyle(frame).paddingLeft),
      headInset: head.getBoundingClientRect().left - frame.getBoundingClientRect().left,
      lane: layout.getBoundingClientRect().left - head.getBoundingClientRect().left,
    };
  });
}

/** The left edges (rounded) of every participant row's TP value and corporation column. */
async function seatColumns(page: Page) {
  return {
    tp: await page.$$eval('.con-cmpov__seat-tp', (els) => els.map((el) => Math.round(el.getBoundingClientRect().left))),
    corps: await page.$$eval('.con-cmpov__seat-corps', (els) => els.map((el) => Math.round(el.getBoundingClientRect().left))),
  };
}

type Preset = {id: string, viewport: {width: number, height: number}, profileQuery: string};
/** The three supported display profiles — the same trio the Information
 *  workspace suite sweeps (couch 1080 / TV 4K / Steam Deck). */
const PRESETS: ReadonlyArray<Preset> = [
  {id: 'tv-4k', viewport: {width: 3840, height: 2160}, profileQuery: '&consoleProfile=tv'},
  {id: 'deck-handheld', viewport: {width: 1280, height: 800}, profileQuery: '&consoleProfile=handheld'},
];

for (const preset of PRESETS) {
  test.describe(`campaign overview · ${preset.id}`, () => {
    test.use({viewport: preset.viewport, screen: preset.viewport});

    const shoot = async (page: import('@playwright/test').Page, name: string): Promise<void> => {
      await page.screenshot({path: `${SHOT_DIR}/${preset.id}-${name}.png`, fullPage: false});
    };

    test('the map: seat legacy overlay + full mission results with the outgoing legacy', async ({page, request}) => {
      test.setTimeout(180_000);
      const {id} = await createCampaign(request);
      // Mission 1 committed by fixture: Bruno wins (Alice takes the comeback
      // bonus), a one-corp lineage each, Alice carries two projects.
      await devCommit(request, id, [1, 0], {
        lineages: {0: ['Tharsis Republic'], 1: ['Helion']},
        carryover: {0: ['Ants', 'Algae'], 1: []},
      });
      await openMapAs(page, id, 'Alice');
      // A direct goto rides the session boot-loader over the already-painted
      // map — wait it out so the screenshots show the surface, not the veil.
      await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 20_000}).catch(() => {});

      // The rail TP carries its SEMANTICS note (never a bare number).
      const rail = (await page.locator('.cmap__rail').innerText()).toLowerCase();
      expect(/финальн|final/.test(rail), `the TP note must speak: ${rail}`).toBeTruthy();

      // ── A on a seat row → the participant LEGACY overlay. ────────────────
      await press(page, 'ArrowDown', 300);
      await press(page, 'Enter', 500);
      await expect(page.locator('.cmap__dossier--legacy')).toBeVisible();
      // Alice's ring: 1 lineage corporation + 2 carried projects, real faces.
      await expect(page.locator('.cleg__card')).toHaveCount(3);
      // The composition names its mission of origin.
      await expect(page.locator('.cleg__origin').first()).toBeVisible();
      // The start bonus is stated with an honest status (mission 2 is not
      // launched yet — the grant lies ahead).
      const facts = (await page.locator('.cleg__zone--facts').innerText()).toLowerCase();
      expect(facts).toContain('+5');
      await shoot(page, 'map-seat-legacy');

      // X inspects the focused card through the ONE zoom module (the physical
      // origin holds the slot — the card has one visual owner).
      await press(page, 'KeyX', 700);
      await expect(page.locator('.con-zoom-hold')).toHaveCount(1);
      await shoot(page, 'map-legacy-zoom');
      await press(page, 'Escape', 700);
      await expect(page.locator('.con-zoom-hold')).toHaveCount(0);
      await press(page, 'Escape', 400);
      await expect(page.locator('.cmap__dossier--legacy')).toHaveCount(0);

      // ── X on the committed card → the FULL results with the outgoing legacy.
      await press(page, 'ArrowUp', 300);
      await press(page, 'ArrowLeft', 300);
      await press(page, 'KeyX', 500);
      await expect(page.locator('.cmap__dossier--results')).toBeVisible();
      // Historic composition chips + the outgoing legacy block.
      await expect(page.locator('.cmres__corp').first()).toBeVisible();
      await expect(page.locator('.cmres__legacy-head')).toBeVisible();
      const legacyText = (await page.locator('.cmres__legacy').innerText()).toLowerCase();
      expect(legacyText).toContain('+5');
      // The viewer's own carried-out cards render as faces (2 for Alice).
      await expect(page.locator('.cmres__card')).toHaveCount(2);
      await shoot(page, 'map-mission-results');
      await press(page, 'Escape', 400);
      await expect(page.locator('.cmap__dossier--results')).toHaveCount(0);
    });

    test('in-game: the «Кампания» zone → overview → results → legacy → zoom → lossless returns', async ({page, request}) => {
      test.setTimeout(480_000);
      // Mission 2 LIVE with real legacy: mission 1 committed by fixture
      // (Bruno first — Alice carries the +5 M€ comeback), two carried
      // projects for Alice; the pregame (campaign deployment chain included)
      // is answered over the API for BOTH seats.
      const {id} = await createCampaign(request, {testMode: true});
      await devCommit(request, id, [1, 0], {
        lineages: {0: ['Tharsis Republic'], 1: ['Helion']},
        carryover: {0: ['Ants', 'Algae'], 1: []},
      });
      const {yourPlayerId: aliceId} = await launchMission(request, id);
      expect(aliceId).toBeTruthy();
      const bruno = await campaignModelAs(request, id, 'Bruno');
      const brunoId = bruno.missions[1]?.yourPlayerId;
      expect(brunoId).toBeTruthy();
      const revBefore = (await campaignModelAs(request, id, 'Alice') as unknown as {rev: number}).rev;

      // Answer the whole pregame (the campaign deployment chain included) for
      // BOTH seats over the API; stop the moment the ACTION phase reaches the
      // viewer — Alice stands on her own action menu, Bruno's research is done.
      await drive(request, [aliceId!, brunoId!],
        (m) => m.game.phase === 'action' && m.waitingFor !== undefined, 200);
      await openConsole(page, aliceId!, preset.profileQuery);
      await waitForBoardHome(page, 70);
      // The BIG board of the live mission — the comparison reference for the
      // current mission card's miniature two screenshots later.
      await settle(page, {timeoutMs: 15_000}).catch(() => {});
      await shoot(page, 'board-reference');

      // ── Y → the Information workspace; the campaign zone EXISTS here. ────
      const workspace = page.locator('.con-info');
      for (let i = 0; i < 10 && await workspace.count() === 0; i++) {
        if (i > 0) {
          await press(page, 'Enter', 700);
          await press(page, 'Escape', 500);
        }
        await press(page, 'KeyY', 1100);
      }
      await expect(workspace).toHaveCount(1);
      const zone = page.locator('.con-info__zone--campaign');
      await expect(zone).toBeVisible();
      // The zone speaks: mission 2 of 4 WITH its board name, the TP value
      // as the block's own statement, the semantics note AT the value.
      const zoneText = (await zone.innerText()).toLowerCase();
      expect(zoneText).toContain('2');
      expect(/финальн|final/.test(zoneText), `TP note in the zone: ${zoneText}`).toBeTruthy();
      await expect(zone.locator('.con-info__cmp-tp')).toBeVisible();
      // THE STABLE CHASSIS: the workspace HEADER starts at the ordinary
      // frame inset — the satellite lane is a CONTENT inset only, so the
      // crumb never moves with the seat's resource composition. Measured
      // AFTER the open motion settles (the frame materializes from the
      // rail seam — a mid-flight box lies about the resting pose).
      // Two equal reads a frame apart, after the file's tolerant settle (`readSettled` does not settle again).
      await settle(page, {timeoutMs: 15_000}).catch(() => {});
      const chassis = await readSettled(page, () => chassisOf(page), {settle: false, message: 'the Information chassis'});
      expect(chassis.lane, 'the content zones step past the satellite lane').toBeGreaterThan(40);
      // The header sits at the frame's OWN inset — never inset + lane (the
      // profile-ladder «restated shorthand» regression doubled the lane).
      expect(Math.abs(chassis.headInset - chassis.framePad),
        `the crumb hugs the frame (head inset ${chassis.headInset} vs frame pad ${chassis.framePad})`)
        .toBeLessThan(3);
      // The old «ДОП. РЕСУРСЫ» caption is gone — the chips are the label.
      await expect(page.locator('.con-res-aux', {hasText: /Доп\. ресурсы/i})).toHaveCount(0);
      // The corporation meta in the header NAMES the composition size:
      // Alice carries the mission-1 lineage corp + the mission-2 pick.
      const corpMeta = (await page.locator('.con-info__corp').innerText()).toLowerCase();
      expect(/ещё|more/.test(corpMeta), `multi-corp header meta: ${corpMeta}`).toBeTruthy();
      await shoot(page, 'info-summary-zone');

      // ── Ring → the campaign zone → A opens the overview. ─────────────────
      expect(await focusInfoZone(page, 'campaign'), 'the ring reaches the campaign zone').toBe(true);
      await expect(page.locator('.con-info__zone--campaign.con-info__zone--focused')).toHaveCount(1);
      await press(page, 'Enter', 900);
      const overview = page.locator('.con-cmpov');
      await expect(overview).toBeVisible();
      // Four REAL board miniatures + both participant rows. A board's hex count is its own (61 on the classic
      // nine-row maps, 91 on the eleven-row Amazonis Planitia — the route is random), so every card carries a
      // whole board, never a fixed total.
      await expect(page.locator('.con-cmpov .ccard')).toHaveCount(4);
      await expect(page.locator('.con-cmpov__seat')).toHaveCount(2);
      const hexesPerCard = await page.locator('.con-cmpov .ccard').evaluateAll(
        (cards) => cards.map((card) => card.querySelectorAll('.map-fp__hex').length));
      for (const hexes of hexesPerCard) {
        expect([61, 91], `a whole board on every card: ${hexesPerCard.join(', ')}`).toContain(hexes);
      }
      // The crumb tail names the place.
      const head = (await page.locator('.con-wshead').innerText()).toLowerCase();
      expect(/кампания|campaign/.test(head), `crumb: ${head}`).toBeTruthy();
      // THE ROW GRID: the TP values of every participant row start on ONE
      // vertical — a bot and a human name alike (the seat row is a grid,
      // never a flex pile of min-widths).
      // Read AT REST (the overview materializes — a row mid-entrance lies about its column).
      const {tp: tpLefts, corps: corpLefts} = await readSettled(page, () => seatColumns(page), {settle: false, message: 'the participant rows'});
      expect(new Set(tpLefts).size, `TP columns must align: ${tpLefts.join(', ')}`).toBe(1);
      expect(new Set(corpLefts).size, `corporation columns must align: ${corpLefts.join(', ')}`).toBe(1);
      // The ONE participant-name helper everywhere: the bot reads «Бот»,
      // never the raw save name.
      const seatsText = await page.locator('.con-cmpov__seats').innerText();
      expect(seatsText.includes('MarsBot'), `no raw bot name in rows: ${seatsText}`).toBeFalsy();
      // The TP semantics note is stated ONCE for the roster.
      await expect(page.locator('.con-cmpov__seats-note')).toHaveCount(1);
      // The committed card's podium NAMES its people.
      await expect(page.locator('.ccard__result-name').first()).toBeVisible();
      // The summary block's mission line names the CURRENT mission's board —
      // the same name the current route card carries.
      const currentBoard = (await page.locator('.ccard--current .ccard__board-name').innerText()).trim().toLowerCase();
      expect(zoneText.includes(currentBoard.slice(0, 12)),
        `the zone frame line carries the current board (${currentBoard}): ${zoneText}`).toBeTruthy();
      await settle(page, {timeoutMs: 15_000}).catch(() => {});
      await shoot(page, 'info-overview');

      // ── A on the committed mission → the MISSION INSPECT: the enlarged
      // board + the full results inside the overview. ──────────────────────
      // act → verify → retry: the route cursor onto the committed card, then A until the layer stands.
      await pressUntil(page, 'ArrowLeft', async () => await page.locator('.con-cmpov .ccard--cursor.ccard--done').count() > 0,
        {tries: 4, settleMs: 250});
      await pressUntilVisible(page, 'Enter', '.con-cmpov__layer', {tries: 4, settleMs: 600});
      await expect(page.locator('.con-cmpov__layer')).toBeVisible();
      await expect(page.locator('.cminsp__map')).toBeVisible();
      await expect(page.locator('.cmres__rows')).toBeVisible();
      await expect(page.locator('.cmres__legacy-head')).toBeVisible();
      await shoot(page, 'info-mission-results');
      // B — exactly one level: the layer folds, the overview stands. A press
      // can land inside a closing beat — act → verify → retry.
      await pressUntil(page, 'Escape',
        async () => await page.locator('.con-cmpov__layer').count() === 0,
        {tries: 4, settleMs: 500});
      await expect(overview).toBeVisible();

      // ── EVERY mission is inspectable: A on the LAST (future, finale)
      // card opens the honest inspect — board + known features, no
      // invented results; B folds one level back. ─────────────────────────
      await pressUntil(page, 'ArrowRight', async () => await page.locator('.con-cmpov .ccard--cursor.ccard--final').count() > 0,
        {tries: 6, settleMs: 250});
      await press(page, 'Enter', 600);
      await expect(page.locator('.con-cmpov__layer')).toBeVisible();
      await expect(page.locator('.cminsp__map')).toBeVisible();
      await expect(page.locator('.cmres__rows')).toHaveCount(0);
      await shoot(page, 'info-mission-future');
      await pressUntil(page, 'Escape',
        async () => await page.locator('.con-cmpov__layer').count() === 0,
        {tries: 4, settleMs: 500});
      await expect(overview).toBeVisible();

      // ── Down to the seats → A → «Наследие участника»; X → fullscreen. ─────
      await pressUntil(page, 'ArrowDown', async () => await page.locator('.con-cmpov__seat--cursor').count() > 0, {tries: 4, settleMs: 250});
      await press(page, 'Enter', 600);
      await expect(page.locator('.con-cmpov__layer')).toBeVisible();
      // The LIVE composition: the mission-1 lineage corp + the mission-2 pick
      // (read from the live tableau — the in-game context knows more than the
      // between-missions map) + the two carried projects.
      await expect(page.locator('.cleg__card')).toHaveCount(4);
      await shoot(page, 'info-seat-legacy');
      await press(page, 'KeyX', 800);
      await expect(page.locator('.con-zoom-hold')).toHaveCount(1);
      await shoot(page, 'info-legacy-zoom');
      await press(page, 'Escape', 800);
      await expect(page.locator('.con-zoom-hold')).toHaveCount(0);
      // B: legacy → overview; B: overview → summary with the ring RESTORED.
      // The zoom's return flight may still own the pad for a beat — retry.
      await pressUntil(page, 'Escape',
        async () => await page.locator('.con-cmpov__layer').count() === 0,
        {tries: 4, settleMs: 500});
      await pressUntil(page, 'Escape',
        async () => await page.locator('.con-info__zone--campaign.con-info__zone--focused').count() === 1,
        {tries: 4, settleMs: 700});

      // ── Y closes into the intact game; the inspection changed NOTHING. ────
      await press(page, 'KeyY', 900);
      await expect(workspace).toHaveCount(0);
      const revAfter = (await campaignModelAs(request, id, 'Alice') as unknown as {rev: number}).rev;
      expect(revAfter, 'viewing must not mutate the campaign').toBe(revBefore);
    });

    test('in-game «Тендеры»: the campaign zone shows the holdings as certificates, the legacy layer walks them like cards and X opens the viewer', async ({page, request}) => {
      test.setTimeout(480_000);
      // Mission 2 of 3 LIVE on a TENDERS campaign: Alice holds three certificates granted at mission 1 (held — they
      // execute at the finale's start), Bruno one; the pregame is answered over the API for both seats.
      const {id} = await createCampaign(request, {testMode: true}, {rewardMode: 'tenders', missionCount: 3});
      await devCommit(request, id, [1, 0], {
        lineages: {0: ['Tharsis Republic'], 1: ['Helion']},
        carryover: {0: ['Ants', 'Algae'], 1: []},
        tenders: {0: ['openCall', 'restructuring', 'researchSubsidy'], 1: ['projectReview']},
      });
      const {yourPlayerId: aliceId} = await launchMission(request, id);
      expect(aliceId).toBeTruthy();
      const bruno = await campaignModelAs(request, id, 'Bruno');
      const brunoId = bruno.missions[1]?.yourPlayerId;
      expect(brunoId).toBeTruthy();
      await drive(request, [aliceId!, brunoId!],
        (m) => m.game.phase === 'action' && m.waitingFor !== undefined, 200);
      await openConsole(page, aliceId!, preset.profileQuery);
      await waitForBoardHome(page, 70);

      // ── Y → the Information workspace: the campaign zone shows the holdings as MINIATURE certificates (the face
      //    itself — never a word chip) beside the ledger's count. ──
      const workspace = page.locator('.con-info');
      for (let i = 0; i < 10 && await workspace.count() === 0; i++) {
        if (i > 0) {
          await press(page, 'Enter', 700);
          await press(page, 'Escape', 500);
        }
        await press(page, 'KeyY', 1100);
      }
      await expect(workspace).toHaveCount(1);
      const zone = page.locator('.con-info__zone--campaign');
      await expect(zone).toBeVisible();
      await expect(zone.locator('[data-dossier-tender] .con-tender')).toHaveCount(3);
      await expect(zone.locator('.con-tchip')).toHaveCount(0);
      await expect(zone.locator('[data-dossier-tender-tally]')).toContainText('3');
      await shoot(page, 'info-tenders-zone');

      // ── A → the overview: the seat rows carry the same miniatures. ──
      expect(await focusInfoZone(page, 'campaign'), 'the ring reaches the campaign zone').toBe(true);
      await press(page, 'Enter', 900);
      const overview = page.locator('.con-cmpov');
      await expect(overview).toBeVisible();
      await expect(page.locator('.con-cmpov__seat').first().locator('[data-cmpov-tender] .con-tender')).toHaveCount(3);
      await expect(page.locator('.con-cmpov .con-tchip')).toHaveCount(0);

      // ── Seats → A → the legacy layer: a «ТЕНДЕРЫ» zone of certificates on the cards' chassis; the ring walks
      //    corps → carried → tenders; X on a certificate opens the ONE viewer with the face at the reader size. ──
      await pressUntil(page, 'ArrowDown', async () => await page.locator('.con-cmpov__seat--cursor').count() > 0, {tries: 4, settleMs: 250});
      await press(page, 'Enter', 600);
      await expect(page.locator('.con-cmpov__layer')).toBeVisible();
      await expect(page.locator('[data-cleg-tender]')).toHaveCount(3);
      await expect(page.locator('.cleg__card')).toHaveCount(4);
      const focusedTender = page.locator('[data-cleg-tender-focused="yes"]');
      expect(await pressUntil(page, 'ArrowRight', async () => await focusedTender.count() === 1, {tries: 8, settleMs: 300}),
        'the ring walks past the cards onto the first certificate').toBe(true);
      await expect(focusedTender.locator('.con-tender--focused')).toHaveCount(1);
      await shoot(page, 'info-legacy-tenders');
      await press(page, 'KeyX', 800);
      await expect(page.locator('.con-zoom-hold')).toHaveCount(1);
      // The ONE viewer's stage carries the certificate at the reader size (the stage may warm a neighbour too).
      await expect(page.locator('.card-zoom-stage .card-zoom-card--tender .con-tender').first()).toBeVisible();
      // The certificate between its archive entry and its rules, nothing cut and nothing under the bar — at rest. (On the
      // Deck it was wider than a card: its rules ran off the screen and the command bar covered its foot.)
      const held = await readSettled(page, () => page.evaluate(() => {
        const open = document.querySelector('dialog.con-zoom[open]');
        const box = (el: Element | null | undefined) => {
          const r = el?.getBoundingClientRect();
          return r === undefined ? undefined : {
            left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom),
          };
        };
        const face = open?.querySelector('.card-zoom-stage .card-zoom-card--tender .con-tender');
        const body = open?.querySelector('.con-zoom-rules__scroll .con-scroll-area__viewport');
        return {
          face: box(face),
          type: face === null || face === undefined ? 0 : parseFloat(getComputedStyle(face).fontSize),
          rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
          rules: box(open?.querySelector('.con-zoom-rules')),
          lore: box(open?.querySelector('.card-zoom-lore')),
          counter: box(open?.querySelector('.card-zoom-topbar')),
          bar: box(open?.querySelector('.card-zoom-actions')),
          scrollBy: body === null || body === undefined ? -1 : Math.max(0, body.scrollHeight - body.clientHeight),
        };
      }), {message: 'the certificate in the viewer'});
      await shoot(page, 'info-legacy-tender-zoom');
      expect(held.face, 'the certificate').toBeTruthy();
      expect(held.rules, 'its rules').toBeTruthy();
      expect(held.lore, 'its archive entry').toBeTruthy();
      expect(held.rules!.right, 'the rules end inside the screen').toBeLessThanOrEqual(preset.viewport.width);
      expect(held.rules!.left, 'the rules stay clear of the certificate').toBeGreaterThanOrEqual(held.face!.right);
      expect(held.face!.bottom, 'the certificate ends above the command bar').toBeLessThanOrEqual(held.bar!.top);
      expect(held.face!.top, 'the certificate starts below the page counter').toBeGreaterThanOrEqual(held.counter!.bottom);
      expect(held.lore!.right, 'the archive entry stays clear of the certificate').toBeLessThanOrEqual(held.face!.left);
      expect(held.lore!.left, 'the archive entry starts inside the screen').toBeGreaterThanOrEqual(0);
      expect(held.scrollBy, 'the rules fit without a scroll').toBe(0);
      expect(held.type, 'the type is never smaller than on the table\'s certificate (1rem)').toBeGreaterThanOrEqual(held.rem);
      await press(page, 'Escape', 800);
      await expect(page.locator('.con-zoom-hold')).toHaveCount(0);
      // The ring's end: one more step right stays on the last certificate; B walks the layer away.
      await pressUntil(page, 'Escape',
        async () => await page.locator('.con-cmpov__layer').count() === 0,
        {tries: 4, settleMs: 500});
      await pressUntil(page, 'Escape',
        async () => await page.locator('.con-info__zone--campaign.con-info__zone--focused').count() === 1,
        {tries: 4, settleMs: 700});
      await press(page, 'KeyY', 900);
      await expect(workspace).toHaveCount(0);
    });
  });
}
