import {test, expect, APIRequestContext, Page} from './consoleTest';
import {createCampaign, campaignModelAs, devCommit, launchMission} from './campaignFixtures';
import {answerPrompt, cinematicBeat, fetchPlayerModel, openConsole, press, settle, startStepCount, waitQueueIdle} from './consoleStart';
import {auditLayout} from './layoutAudit';
import {readSettled} from './settledRead';
import {connectionWasReset} from './replaySafe';
import {answerSeat, replyOf, SeatDoor} from '../testing/rivalSeat';
import {SeatView} from '../fuzz/wireSeatFacts';
import {TENDER_IDS} from '../../src/common/campaign/tenders';
import {InputResponse} from '../../src/common/inputs/InputResponse';
import {SeededRandom} from '../../src/common/utils/Random';

/**
 * «СТАРТ ПАРТИИ › СЛИЯНИЕ › РОЗЫГРЫШ» ON THE DECK — A TIGHT QUEUE'S FEE IS READ (#378).
 *
 * A campaign's second mission whose line carried three corporations: the deployment's queue holds the corporation and
 * its merger candidates beside «Куплено карт» and «Наследие», and on the Deck that row is TIGHT (its cards at their
 * hard minimum, #373). The band «ЗАПЛАТИТЕ 42 М€.» rode each candidate at the card's own scale — about 5 px tall:
 * whole, and not read, and the fee is said nowhere else on that screen. On a tight row the band is scaled once (the
 * profile's own band type) and says the amount alone.
 *
 * The law, at rest on the queue: every fee band of a candidate is drawn at a type the Deck reads (≥ 9 px), stands
 * within its card's width, and the audit names nothing of a band.
 */
const DECK = {width: 1280, height: 800} as const;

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

/** The other seat's opening, answered over the API until nothing is asked of it. */
async function rivalAnswers(request: APIRequestContext, seat: string, rng: SeededRandom): Promise<void> {
  const door = seatDoor(request, seat);
  for (let round = 0; round < 8; round++) {
    const move = await answerSeat(door, (seen) => seen.waitingFor?.type !== 'initialCards' ? [] :
      [{answer: answerPrompt(seen.waitingFor as never, {buy: 2}) as unknown as InputResponse, word: 'the opening hand'}], rng);
    if (move.kind !== 'answered') {
      return;
    }
  }
}

/**
 * The second mission of a campaign whose line carried three corporations, its wizard walked, the other seat answered: the
 * deployment comes to its queue — the corporation, three to merge, two preludes, «Карты к оплате» and «Наследие».
 */
async function openMergeStart(page: Page, request: APIRequestContext, query: string): Promise<{viewer: string, rival: string | undefined}> {
  const {id} = await createCampaign(request, {
    expansions: {
      corpera: true, promo: false, venus: false, colonies: false, prelude: true, prelude2: false, turmoil: false, community: false, ares: false,
      moon: false, pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false,
    },
    customCorporationsList: ['Tharsis Republic', 'Inventrix', 'Vitor', 'Valley Trust'],
  }, {missionCount: 3, rewardMode: 'tenders'});
  await launchMission(request, id);
  await devCommit(request, id, [0, 1], {
    lineages: {0: ['Ecoline', 'Thorgate', 'PhoboLog'], 1: ['Helion']},
    carryover: {0: ['Asteroid Mining', 'Solar Wind Power']},
    tenders: {0: [TENDER_IDS[0], TENDER_IDS[1], TENDER_IDS[2]]},
  });
  const {yourPlayerId} = await launchMission(request, id);
  expect(yourPlayerId, 'the second mission seats the viewer').toBeTruthy();
  await openConsole(page, String(yourPlayerId), query);
  await expect(page.locator('.con-start__frame'), 'the start wizard stands').toHaveCount(1, {timeout: 60_000});

  // THE WIZARD, walked as the visual tour walks this very start (the drivers' walker does not know a campaign's later
  // mission): A commits a single-pick step, RT advances a multi-pick one; at the summary the start is pressed twice
  // (its notice, then the start). The crumb is the START FRAME's own head (the scene is a fixed layer: a witness that
  // filters heads by `offsetParent` reads none of it); every step it read is logged.
  const startCrumb = () => page.evaluate(() => (document.querySelector('.con-start__wshead')?.textContent ?? '').replace(/\s+/g, ' ').trim());
  await settle(page).catch(() => undefined);
  await cinematicBeat(page, 1500, 'the start\'s deal lands before its first press');
  let summaryPresses = 0;
  let stoodOn = '';
  let refused = 0;
  for (let i = 0; i < 30 && summaryPresses < 2; i++) {
    await settle(page).catch(() => undefined);
    const crumb = await startCrumb();
    console.log(`[merge-band walk] ${i} «${crumb.slice(0, 120)}»`);
    if (!/Старт партии/i.test(crumb)) {
      break;
    }
    // (The STAGE, never the step strip the head also holds — «4 Сводка» stands there on every step.)
    if (/Старт партии\s*›\s*Сводка/i.test(crumb)) {
      summaryPresses += 1;
      await press(page, 'Enter', 900);
      continue;
    }
    const said = await startStepCount(page);
    const picked = said?.picked ?? 0;
    const wanted = Math.min(said?.of ?? 1, 2);
    refused = crumb === stoodOn ? refused + 1 : 0;
    stoodOn = crumb;
    if (picked < wanted && refused < 2) {
      await press(page, 'Enter', 900);
      await press(page, 'ArrowRight', 500);
    } else {
      await press(page, 'Period', 900);
      refused = 0;
    }
  }
  // THE OTHER SEAT answers its opening; the viewer's deployment comes to its queue with the merger candidates.
  const bruno = (await campaignModelAs(request, id, 'Bruno')).missions[1]?.yourPlayerId;
  if (bruno !== undefined) {
    await rivalAnswers(request, bruno, new SeededRandom(0.7313));
  }
  return {viewer: String(yourPlayerId), rival: bruno};
}

test.describe('console · the start\'s tight queue on the Deck: a merger candidate\'s fee is read', () => {
  test.use({viewport: DECK, deviceScaleFactor: 1, screen: DECK});

  test('«Слияние › Розыгрыш»: every fee band stands at a read type, inside its card, the audit silent', async ({page, request}) => {
    test.setTimeout(600_000);
    await openMergeStart(page, request, '&consoleProfile=handheld');
    await expect.poll(() => page.locator('.con-start__qcard .con-cards__pickband', {hasText: '42'}).count(),
      {timeout: 120_000, message: 'the queue stands with the merger candidates\' fee bands'}).toBeGreaterThan(0);
    await expect(page.locator('.con-start__queue[data-queue-tight]'), 'the Deck\'s row of three corporations is tight').toHaveCount(1, {timeout: 20_000});
    await settle(page, {timeoutMs: 30_000});
    await cinematicBeat(page, 1200, 'the deal into the queue lands before its bands are read');

    const bands = await readSettled(page, () => page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('.con-start__qcard .con-cards__pickband'))
      .filter((band) => (band.textContent ?? '').includes('42'))
      .map((band) => {
        const card = band.closest('.con-start__qcard')?.getBoundingClientRect();
        const b = band.getBoundingClientRect();
        const shown = Array.from(band.children).find((c) => getComputedStyle(c).display !== 'none') ?? band;
        const zoom = (band as HTMLElement & {currentCSSZoom?: number}).currentCSSZoom ?? 1;
        return {
          text: (shown?.textContent ?? '').trim(),
          px: Math.round(parseFloat(getComputedStyle(band).fontSize) * zoom * 10) / 10,
          inside: card === undefined ? false : b.left >= card.left - 2 && b.right <= card.right + 2,
          band: [Math.round(b.left), Math.round(b.width)], card: card === undefined ? null : [Math.round(card.left), Math.round(card.width)],
        };
      })), {message: 'the fee bands at rest'});
    const said = JSON.stringify(bands);
    test.info().annotations.push({type: 'merge-bands', description: said});
    expect(bands.length, `the candidates' fee bands · ${said}`).toBeGreaterThan(0);
    expect(bands.filter((b) => b.px < 9).map((b) => `${b.text} ${b.px}px`), `every fee band at a type the Deck reads · ${said}`).toEqual([]);
    expect(bands.filter((b) => !b.inside).map((b) => b.text), `every fee band inside its card · ${said}`).toEqual([]);
    expect(bands.every((b) => /42/.test(b.text)), `the band says the fee · ${said}`).toBe(true);
    const audit = await auditLayout(page, 'the tight queue\'s fee bands');
    expect(audit.findings.filter((f) => f.cls.includes('pickband')).map((f) => `${f.cls} · ${f.detail.slice(0, 100)}`), `the audit names nothing of a band · ${said}`).toEqual([]);
  });
});

/** What stands in the queue's row, and the shelf under it — each box as it is drawn. */
function rowBoxes(page: Page): Promise<{kids: Array<{name: string, top: number, bottom: number, left: number, right: number, bought: number}>, shelf: number, stage: [number, number]}> {
  return page.evaluate(() => ({
    kids: Array.from(document.querySelectorAll<HTMLElement>('.con-start__queue-row > *'))
      .filter((el) => !el.classList.contains('con-start-shift-leave-active'))
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {name: el.getAttribute('data-queue-slot') ?? el.className.split(' ').slice(0, 2).join('.'), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right),
          // (A group: the width of one of its cards — what stands beside the row's own.)
          bought: Math.round(el.querySelector('.con-start__buycard .pcard')?.getBoundingClientRect().width ?? 0)};
      }).concat(Array.from(document.querySelectorAll<HTMLElement>('.con-start__queue-row .con-start__slot-a')).map((el) => {
        const r = el.getBoundingClientRect();
        return {name: 'its button', top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), bought: -1};
      })),
    stage: ((r) => [Math.round(r?.left ?? 0), Math.round(r?.right ?? 0)] as [number, number])(document.querySelector('.con-start__ceremony')?.getBoundingClientRect()),
    shelf: Math.round(document.querySelector('.con-start__played')?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY),
  }));
}

/**
 * THE SAME START ON THE COUCH — ONE LINE IS ONE LINE (the census, 2026-12-29). Two roads broke it: two lines won the solve by a hair, and one prelude
 * stood alone under the row; and four cards solved to the last pixel of the line were rounded past it — at the merger the last lay over «РАЗЫГРАНО».
 */
// (BOTH RASTERS, for the defect was a rounding: at 1080 the same line held its four cards by four hundredths of a pixel, at 4K it was over.)
for (const [name, viewport] of [['4K', {width: 3840, height: 2160}], ['1080p', {width: 1920, height: 1080}]] as const) {
  test.describe(`console · the start's queue beside its groups, on the couch, ${name}`, () => {
    test.use({viewport, deviceScaleFactor: 1, screen: viewport});

    test('the corporation, the mergers, the purchase: every card stands on the row\'s one line, none over the shelf', async ({page, request}) => {
      test.setTimeout(600_000);
      const {viewer, rival} = await openMergeStart(page, request, '&consoleProfile=tv');
      await expect(page.locator('.con-start__queue-row .con-start__buy'), 'the premise: the purchase and the legacy stand in the row').toHaveCount(2, {timeout: 60_000});
      const laid = async (): Promise<number> => (await fetchPlayerModel(request, viewer) as unknown as {thisPlayer: {tableau: Array<unknown>}}).thisPlayer.tableau.length;
      const rng = new SeededRandom(0.4177);
      for (let step = 0; step < 4; step++) {
        await waitQueueIdle(page);
        await settle(page, {timeoutMs: 30_000}).catch(() => undefined);
        const {kids: all, shelf, stage} = await readSettled(page, () => rowBoxes(page), {message: `the queue's row, ${step} corporation(s) laid`});
        const kids = all.filter((k) => k.bought >= 0);
        const said = `${step} laid · the shelf from ${shelf} · ${kids.map((k) => `${k.name} ${k.top}–${k.bottom}`).join(' · ')}`;
        console.log(`[queue-line] ${said}`);
        const lineEnds = Math.min(...kids.map((k) => k.bottom));
        expect(kids.filter((k) => k.top >= lineEnds).map((k) => k.name), `nothing fell under the row's line · ${said}`).toEqual([]);
        expect(kids.filter((k) => k.bottom > shelf + 1).map((k) => k.name), `nothing lies over «РАЗЫГРАНО» · ${said}`).toEqual([]);
        expect(all.filter((k) => k.left < stage[0] || k.right > stage[1]).map((k) => `${k.name} ${k.left}–${k.right}`), `whole inside the stage ${stage.join('–')} · ${said}`).toEqual([]);
        const own = Math.min(...kids.filter((k) => k.bought === 0).map((k) => k.right - k.left));
        expect(kids.filter((k) => k.bought > own + 1).map((k) => `${k.name} ${k.bought}`), `no bought card is larger than the row's own (${own} px) · ${said}`).toEqual([]);
        const before = await laid();
        await press(page, 'Enter', 700);
        await expect.poll(async () => {
          if (rival !== undefined) {
            await rivalAnswers(request, rival, rng);
          }
          return laid();
        }, {timeout: 60_000, message: `corporation ${step + 1} of four is laid`}).toBeGreaterThan(before);
      }
    });
  });
}
