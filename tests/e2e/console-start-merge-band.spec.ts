import {test, expect, APIRequestContext} from './consoleTest';
import {createCampaign, campaignModelAs, devCommit, launchMission} from './campaignFixtures';
import {answerPrompt, cinematicBeat, fetchPlayerModel, openConsole, press, settle} from './consoleStart';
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

test.describe('console · the start\'s tight queue on the Deck: a merger candidate\'s fee is read', () => {
  test.use({viewport: DECK, deviceScaleFactor: 1, screen: DECK});

  test('«Слияние › Розыгрыш»: every fee band stands at a read type, inside its card, the audit silent', async ({page, request}) => {
    test.setTimeout(600_000);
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
    await openConsole(page, String(yourPlayerId), '&consoleProfile=handheld');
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
      const said = /Выбрано\s*(\d+)\s*из\s*(\d+)/.exec(crumb);
      const picked = Number(said?.[1] ?? 0);
      const wanted = Math.min(Number(said?.[2] ?? 1), 2);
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
