import {test, expect, Page, APIRequestContext} from './consoleTest';
import {createCampaign, campaignModelAs, devCommit, launchMission} from './campaignFixtures';
import {answerPrompt, cinematicBeat, fetchPlayerModel, openConsole, pressUntil, settle} from './consoleStart';
import {auditLayout} from './layoutAudit';
import {readSettled} from './settledRead';
import {connectionWasReset} from './replaySafe';
import {answerSeat, passOf, replyOf, SeatDoor} from '../testing/rivalSeat';
import {SeatView} from '../fuzz/wireSeatFacts';
import {TENDER_IDS} from '../../src/common/campaign/tenders';
import {InputResponse} from '../../src/common/inputs/InputResponse';
import {SeededRandom} from '../../src/common/utils/Random';

/**
 * «ИНФОРМАЦИЯ» — THE LOWER ROW OF FOUR PLATES (#378).
 *
 * A campaign table against the bot with the Parliament puts FOUR plates in the overview's lower row — «Действия»,
 * «Эффекты», «Парламент», «Кампания» — and on the Deck each is about 235 px wide. The visual tour's census and its
 * pictures named what that width does: an empty «Действия» runs its line past the plate («Карт с действием на столе
 * нет», 39 px), the effects' counters cut their words («Три…» / «Ски…»), the campaign's last line («2 Корпорации»)
 * stands under the plate's edge, and an action tile's name is two letters. The tour's table is played to its middle
 * by a generator and is never the same twice; this one is the campaign's second mission at its first action, the
 * viewer's corporations without an action of their own — the plate under test is the EMPTY «Действия» every time.
 *
 * THE COUCH'S 4K ONLY (the owner, 2026-12-10: the couch is finished first, the other profiles are kept from falling). The
 * table was written on the Deck, where a plate is 235 px and the campaign's deal decides what stands in it — the same
 * check named another word on every run. Every deal's words have their room on the couch, and that is what is asked.
 *
 * The law asked of every plate of the row: nothing of its content outside it, no word of it
 * cut or ended by an ellipsis (a counter's word is two or three syllables — a plate that cannot hold it gives it a
 * line of its own) — save an action tile's NAME, which may end in one (the zone opened names it whole) on a tile never
 * narrower than four root rem — and the layout audit names nothing of the four plates.
 */
const FRAMES = [
  {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'},
] as const;
/**
 * Corporations without an action of their own — the viewer's «Действия» is USUALLY empty at the first action. Not
 * always: the campaign's deal can hand the viewer an action card of its own (four flakes in seventeen runs, #392 /
 * #394 — the plate stood with a tile where the check asked the empty state), so the plate is read as it stands, empty
 * or with its tiles; what is asked is that every word of it stands inside it.
 */
const NO_ACTION_CORPS = ['CrediCor', 'Ecoline', 'Helion', 'Tharsis Republic', 'Saturn Systems', 'Teractor', 'Thorgate', 'Mining Guild', 'PhoboLog', 'Interplanetary Cinematics'];
/** …and corporations WITH an action of their own — the viewer's «Действия» holds a tile (the tour's tile read «Ar…»). */
const ACTION_CORPS = ['United Nations Mars Initiative', 'Robinson Industries', 'Viron', 'Celestic', 'Stormcraft Incorporated'];
const TABLES = [
  {id: 'quiet', corps: NO_ACTION_CORPS, actions: 'what the deal gives a seat with no action of its own'},
  {id: 'held', corps: ACTION_CORPS, actions: 'a tile'},
] as const;
const LOWER = ['actions', 'effects', 'parliament', 'campaign'] as const;
const PLATE_SIGS = /con-dacts|con-dact__|con-deff|con-dcmp|con-dpar|con-info__zone--(actions|effects|parliament|campaign)/;

/** ANOTHER HUMAN SEAT'S OWN DOOR (`tests/testing/rivalSeat.ts`) — its view, and its answer stamped with its question. */
function seatDoor(request: APIRequestContext, seat: string): SeatDoor {
  return {
    read: async () => await fetchPlayerModel(request, seat) as unknown as SeatView,
    send: async (answer, promptId) => {
      try {
        const res = await request.post(`/player/input?id=${seat}`, {data: {...answer, promptId}});
        return replyOf(res.status(), await res.text());
      } catch (err) {
        if (connectionWasReset(err)) {
          return {kind: 'lost'};
        }
        throw err;
      }
    },
  };
}

/** Every human seat answered over the API until the viewer stands on its first action menu. */
async function toFirstAction(page: Page, request: APIRequestContext, seats: ReadonlyArray<string>): Promise<void> {
  const doors = seats.map((seat) => seatDoor(request, seat));
  const rng = new SeededRandom(0.4217);
  for (let rounds = 0; rounds < 400; rounds++) {
    const view = await doors[0].read();
    if (view.waitingFor !== undefined && view.waitingFor.type === 'or' && passOf(view.waitingFor) >= 0) {
      return;
    }
    let answered = false;
    for (const door of doors) {
      // (The opening hand: a calm buy, played by nobody — the hand is not «Действия».)
      const move = await answerSeat(door, (seen) => seen.waitingFor?.type !== 'initialCards' ? [] :
        [{answer: answerPrompt(seen.waitingFor as never, {buy: 2}) as unknown as InputResponse, word: 'the opening hand'}], rng);
      if (move.kind === 'unanswered') {
        throw new Error(`a question no answer was taken for: ${JSON.stringify(view.waitingFor?.type)}`);
      }
      answered = answered || move.kind === 'answered';
    }
    if (!answered) {
      await cinematicBeat(page, 300, 'nobody of the humans is asked — the bot\'s turn is the server\'s to play');
    }
  }
  throw new Error('the viewer never reached its first action menu');
}

for (const frame of FRAMES) {
  test.describe(`console · Information · the lower row of four plates · ${frame.id}`, () => {
    test.use({viewport: frame.viewport, deviceScaleFactor: 1, screen: frame.viewport});

    for (const table of TABLES) {
      test(`every plate of the row holds its content whole — «Действия» with ${table.actions}, the effects' counters, the campaign's lines (${table.id})`, async ({page, request}) => {
        test.setTimeout(420_000);
        const expansions = {
          corpera: true, promo: true, venus: true, colonies: true, prelude: true, prelude2: false, turmoil: false, community: false, ares: false,
          moon: false, pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false, turmoilRedux: true,
        };
        const automa = {difficulty: 'hard', secondShift: true, extraCorporations: true};
        const {id} = await createCampaign(request, {expansions, automa, customCorporationsList: [...table.corps]}, {missionCount: 4, rewardMode: 'tenders'});
        await launchMission(request, id);
        await devCommit(request, id, [0, 1, 2], {lineages: {0: ['Ecoline'], 1: ['Helion']}, tenders: {0: [TENDER_IDS[0], TENDER_IDS[1]]}});
        const {yourPlayerId} = await launchMission(request, id);
        expect(yourPlayerId, 'the second mission seats the viewer').toBeTruthy();
        const viewer = String(yourPlayerId);
        const bruno = (await campaignModelAs(request, id, 'Bruno')).missions[1]?.yourPlayerId;
        await toFirstAction(page, request, bruno === undefined ? [viewer] : [viewer, bruno]);

        await openConsole(page, viewer, frame.query);
        await settle(page, {timeoutMs: 40_000});
        expect(await pressUntil(page, 'KeyY', async () => await page.locator('.con-info [data-dossier]').count() > 0, {tries: 6, settleMs: 1100}),
          'the Information workspace opens on Y').toBe(true);
        for (const zone of LOWER) {
          await expect(page.locator(`.con-info [data-zone="${zone}"]`), `the lower row holds «${zone}»`).toHaveCount(1, {timeout: 20_000});
        }
        if (table.id === 'quiet') {
          await expect.poll(() => page.evaluate(() => document.querySelectorAll('[data-zone="actions"] [data-dossier-empty="actions"], [data-zone="actions"] .con-dact:not(.con-dact--ghost)').length),
            {timeout: 20_000, message: 'the viewer\'s «Действия» stands — its empty state or its tiles'}).toBeGreaterThan(0);
        } else {
          await expect.poll(() => page.locator('[data-zone="actions"] .con-dact').count(), {timeout: 20_000, message: 'the viewer\'s «Действия» holds a tile'})
            .toBeGreaterThan(0);
        }
        await settle(page, {timeoutMs: 20_000});

        // EACH PLATE AT REST: its box, and every text of it — what stands outside the plate, what is cut by its own box.
        const plates = await readSettled(page, () => page.evaluate((zones) => zones.map((zone) => {
          const plate = document.querySelector(`.con-info [data-zone="${zone}"]`);
          const pr = plate?.getBoundingClientRect();
          const issues: Array<string> = [];
          if (plate !== null && plate !== undefined && pr !== undefined) {
            const walker = document.createTreeWalker(plate, NodeFilter.SHOW_TEXT);
            for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
              const text = (node.nodeValue ?? '').trim();
              const host = node.parentElement;
              if (text === '' || host === null || host.getClientRects().length === 0 || getComputedStyle(host).visibility === 'hidden') {
                continue;
              }
              const range = document.createRange();
              range.selectNodeContents(node);
              const laid = range.getBoundingClientRect();
              // (An action tile's NAME ends in an ellipsis inside its own box — the honest cut below: what it paints is
              // that box, never the laid-out run behind it. The run of «Локальное затенение» stood «outside» the plate
              // by the width the ellipsis hides, on whichever deal handed the viewer a long name — a flake by the deal.)
              // (On the couch the clip is the text's own box: a third line of a name stands above the name's two, over the picture.)
              const clip = [host.closest('.con-dact__nametext'), host.closest('.con-dact__name')].find((box) => box !== null && getComputedStyle(box).overflow !== 'visible');
              const cb = clip === undefined || clip === null ? undefined : clip.getBoundingClientRect();
              const r = cb === undefined ? laid : {
                left: Math.max(laid.left, cb.left), right: Math.min(laid.right, cb.right),
                top: Math.max(laid.top, cb.top), bottom: Math.min(laid.bottom, cb.bottom),
                width: Math.max(0, Math.min(laid.right, cb.right) - Math.max(laid.left, cb.left)),
                height: Math.max(0, Math.min(laid.bottom, cb.bottom) - Math.max(laid.top, cb.top)),
              };
              if (r.width === 0 || r.height === 0) {
                continue;
              }
              if (r.left < pr.left - 1 || r.right > pr.right + 1 || r.top < pr.top - 1 || r.bottom > pr.bottom + 1) {
                issues.push(`«${text}» outside (${Math.round(r.left - pr.left)},${Math.round(r.top - pr.top)} ${Math.round(r.width)}×${Math.round(r.height)})`);
              }
              // (An action tile's NAME may end in an ellipsis — the zone opened names it whole. Every other word of the row
              // is whole.)
              if (!host.matches('.con-dact__name') && host.scrollWidth > host.clientWidth + 1 && getComputedStyle(host).overflow !== 'visible') {
                issues.push(`«${text}» cut by its own box (${host.scrollWidth} > ${host.clientWidth})`);
              }
            }
          }
          const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
          const tiles = Array.from(plate?.querySelectorAll<HTMLElement>('.con-dact:not(.con-dact--ghost)') ?? []).map((t) => Math.round(t.getBoundingClientRect().width));
          if (tiles.some((w) => w < 4 * rem - 1)) {
            issues.push(`a tile narrower than a name (${tiles.join(' · ')} px; the floor ${Math.round(4 * rem)})`);
          }
          return {zone, box: pr === undefined ? null : [Math.round(pr.left), Math.round(pr.top), Math.round(pr.width), Math.round(pr.height)], tiles, issues};
        }), [...LOWER]), {message: 'the lower row\'s plates at rest'});
        const said = JSON.stringify(plates);
        test.info().annotations.push({type: 'lower-tier', description: `${frame.id}: ${said}`});
        expect(plates.flatMap((p) => p.issues.map((i) => `${p.zone}: ${i}`)), `every plate holds its words whole · ${said}`).toEqual([]);
        const audit = await auditLayout(page, `the lower row on ${frame.id}`);
        // (The same exemption as above: an action tile's name ended by an ellipsis is the tile's honest cut.)
        const own = audit.findings.filter((f) => PLATE_SIGS.test(f.cls) && !(f.kind === 'ellipsis' && f.sig.includes('con-dact__name')))
          .map((f) => `${f.cls} · ${f.detail.slice(0, 110)}`);
        expect(own, `the audit names nothing of the four plates · ${said}`).toEqual([]);
      });
    }
  });
}
