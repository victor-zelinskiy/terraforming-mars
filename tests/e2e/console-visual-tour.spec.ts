import {test, expect, Page, APIRequestContext} from './consoleTest';
import {createCampaign, campaignModelAs, devCommit, launchMission, openMapAs} from './campaignFixtures';
import {
  answerPrompt, bootFixtureSeats, cinematicBeat, createGameWithCards, fetchPlayerModel, finiteMotion, focusInfoZone, openConsole, openQuickWheel, press, seedGameOverApi, settle,
  soloGameConfig, startStepCount,
} from './consoleStart';
import {createTable, drive, getModel, journeyToEndgame, terraformed} from './consoleEndgameHarness';
import {connectionWasReset} from './replaySafe';
import {answerSeat, passOf, replyOf, SeatDoor} from '../testing/rivalSeat';
import {SeatView} from '../fuzz/wireSeatFacts';
import {TENDER_IDS} from '../../src/common/campaign/tenders';
import {InputResponse} from '../../src/common/inputs/InputResponse';
import {SeededRandom} from '../../src/common/utils/Random';

/**
 * THE VISUAL TOUR — A PASS THAT STANDS ON THE STATES NO OTHER PASS STANDS ON (the screen census's companion:
 * `screenCensus.ts`; the layout audit: `layoutAudit.ts`).
 *
 * The census reads every screen a pass stands on — and a defect is still not found on a screen no pass walks. Six of
 * them reached a player first (2026-12-06): the start of a campaign's later mission — its legacy overview, its tenders,
 * the summary's notice, a pile of three corporations under the first action — is walked by one autopilot game in
 * eight, and never opened where a pilot has nothing to press (an overview is read, not played); the Information of a
 * table in its MIDDLE — the bot's page with two-digit tracks — is opened by a pilot seldom and by a spec on a fresh
 * table only; and «Марс терраформирован» on a table that plays Venus stands on its fourth scale in no fixture.
 *
 * So this pass does not play: it STANDS. It builds the field's state with the product's own doors and walks it as a
 * reader would:
 *  · THE START of a campaign's second mission (the first one committed over the dev door — three corporations carried,
 *    two projects, three tenders granted): every step of the wizard, the legacy overview and the tenders door from it,
 *    the summary with the start pressed ONCE (what the notice says before the second press), then — the other seat's
 *    opening answered over the API, as a second device answers it — the opening's own stages with their played piles;
 *  · THE INFORMATION of a table against the bot, played to its middle over the API by the seat's own answerer: every
 *    seat, every stop of the summary's ring, and what each stop opens;
 *  · «МАРС ТЕРРАФОРМИРОВАН» on a table that plays Venus: the brink fixture with Venus switched on, the rival's last
 *    step from the API — the scene held on the viewer's page.
 * At each stop it waits for rest and a beat longer — the census takes its read there; the pass asserts nothing of the
 * layout itself (the audit's classes are the judge, the census file the record).
 *
 * OPT-IN — `TM_E2E_VISUAL_TOUR=1`, with `TM_E2E_VISUAL_CENSUS=1` (without the census the tour reads nothing). It is a
 * census pass: it never stands for a verdict of the suite.
 */
const ENABLED = process.env.TM_E2E_VISUAL_TOUR === '1';

const RASTERS = [
  // THE FIELD'S OWN: the couch's layout on a 1920×1080 page.
  {id: 'field-tv-1080', viewport: {width: 1920, height: 1080}, query: '&consoleProfile=tv'},
  {id: 'tv-4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'},
];

/**
 * Stand on the screen: rest, then the beat the census needs to call it a screen and read it. (`game: false` — the screens before a
 * game have no readiness probe, and `settle` waits its whole budget out on each: nine stops took the walk's ten minutes.)
 */
async function stand(page: Page, what: string, game = true): Promise<void> {
  if (game) {
    await settle(page).catch(() => undefined);
  } else {
    await expect.poll(() => finiteMotion(page), {timeout: 4_000}).toBe(0).catch(() => undefined);
  }
  await cinematicBeat(page, 1800, `the tour stands on ${what} — the census reads a screen at rest`);
}

const crumbOf = async (page: Page, within = ''): Promise<string> =>
  ((await page.locator(`${within} .con-wshead`.trim()).first().textContent({timeout: 1_500}).catch(() => '')) ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);

/** The stops of one tour: each stood on, named with its crumb, and shot (the stop as the eye has it, beside the census's word). */
function stopsOf(page: Page, game = true): {note: (what: string) => Promise<void>, stops: Array<string>} {
  const stops: Array<string> = [];
  return {
    stops,
    note: async (what) => {
      await stand(page, what, game);
      stops.push(`${what} · «${await crumbOf(page)}»`);
      await page.screenshot({path: test.info().outputPath(`stop-${String(stops.length).padStart(2, '0')}.png`)}).catch(() => undefined);
    },
  };
}

/**
 * A press on a screen with NO GAME behind it. The drivers' `press` waits for the console's own word that a press is taken, and the
 * menu has no such probe: every key of the walk cost half a minute, and ten minutes ended on the fifth door.
 */
async function menuPress(page: Page, code: string, beatMs: number): Promise<void> {
  await page.keyboard.press(code);
  await cinematicBeat(page, beatMs, 'the menu answers a key within its own motion');
  await expect.poll(() => finiteMotion(page), {timeout: 3_000}).toBe(0).catch(() => undefined);
}

/** ANOTHER HUMAN SEAT'S OWN DOOR (`tests/testing/rivalSeat.ts`) — its view, and its answer stamped with its question's number. */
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

/**
 * THE OTHER SEAT ANSWERS WHAT IT IS ASKED, over the API — its opening hand by the drivers' calm buy, everything after
 * it (a campaign's opening asks each seat more than a hand: its legacy, its purchase, its preludes) by the seat's own
 * answerer — until nothing is asked of it. A question no answer was taken for ends the walk where it stands.
 */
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
 * A SEAT PLAYED OVER THE API to the action menu of generation `generation` — by the seat's own answerer (the engine
 * fuzz's generator over the page's facts, the pass last). Returns the generation it stands in: a question no answer
 * was taken for ends the walk where it stands — that table is still a table of the field.
 */
async function playTo(page: Page, request: APIRequestContext, seats: ReadonlyArray<string>, generation: number): Promise<number> {
  const doors = seats.map((seat) => seatDoor(request, seat));
  const rng = new SeededRandom(0.4217);
  let at = 1;
  for (let rounds = 0; rounds < 1600; rounds++) {
    // THE VIEWER (the first seat) on its action menu in the generation asked for: the table stands where a reader opens it.
    const view = await doors[0].read();
    at = view.game.generation;
    if (at >= generation && view.waitingFor !== undefined && view.waitingFor.type === 'or' && passOf(view.waitingFor) >= 0) {
      return at;
    }
    let answered = false;
    for (const door of doors) {
      // (The opening hand is the drivers' own answer — a calm buy; everything after it is the generator's.)
      const move = await answerSeat(door, (seen) => seen.waitingFor?.type !== 'initialCards' ? [] :
        [{answer: answerPrompt(seen.waitingFor as never, {buy: 3}) as unknown as InputResponse, word: 'the opening hand'}], rng);
      if (move.kind === 'unanswered') {
        return at;
      }
      answered = answered || move.kind === 'answered';
    }
    if (!answered) {
      await cinematicBeat(page, 300, 'nobody of the humans is asked — the bot\'s turn is the server\'s to play');
    }
  }
  return at;
}

/**
 * A MISSION'S START FROM ITS WIZARD TO ITS TABLE, stood on at every step: the picks, the summary (pressed once and read, pressed
 * again), the other seat's answers from a second device, and every stage the opening brings.
 */
async function walkOpening(page: Page, request: APIRequestContext, {id, mission, note}: {id: string, mission: number, note: (what: string) => Promise<void>}): Promise<void> {
  // ── THE WIZARD, step by step, as far as A and RT carry it: A commits a single-pick step, RT advances a
  //    multi-pick one. At the summary the start is pressed ONCE and the screen stood on — the notice, if the
  //    table has one to give — before the second press begins the game.
  let summaryPressed = false;
  let launched = false;
  let stoodOn = '';
  let refused = 0;
  for (let i = 0; i < 28 && !launched; i++) {
    const crumb = await crumbOf(page);
    if (!/Старт партии|Start of/i.test(crumb)) {
      break;
    }
    if (/Сводка|Summary/i.test(crumb)) {
      if (!summaryPressed) {
        summaryPressed = true;
        await note('the summary');
        await press(page, 'Enter', 900);
        await note('the summary after the first press of the start');
        continue;
      }
      await press(page, 'Enter', 900);
      launched = true;
      continue;
    }
    // A STEP SAYS HOW MANY IT WANTS («1 из 2»): a pick is A on the card under the cursor, and the NEXT pick is
    // another card (A on the same one takes the pick back) — so the cursor steps on after every pick; a step that
    // has what it asked for (two of an «up to ten» are enough for a reader) is advanced by RT.
    // (A step that takes no pick — a purse that buys nothing — is advanced all the same: two presses that picked
    // nothing are the step's answer, and a reader goes on.)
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
    await note(`the wizard after press ${i + 1}`);
  }

  // ── THE OTHER SEAT ANSWERS ITS OPENING, as a second device answers it — and the table begins: what the viewer's
  //    own opening still owes comes to the start's stage (its preludes, its corporation's first action), over the
  //    «РАЗЫГРАНО» band and the piles of a line that carried three corporations.
  await note('the start, the other seat still choosing');
  const bruno = (await campaignModelAs(request, id, 'Bruno')).missions[mission]?.yourPlayerId;
  const rivalRng = new SeededRandom(0.7313);
  for (let i = 0; i < 18; i++) {
    // (Before every stop: a stage of the viewer's opening that waits for the other seat is answered from there.)
    if (bruno !== undefined) {
      await rivalAnswers(request, bruno, rivalRng);
    }
    await note(`the opening, stop ${i + 1}`);
    await press(page, 'Enter', 900);
  }
}

test.describe('THE VISUAL TOUR — the states no other pass stands on', () => {
  for (const raster of RASTERS) {
    test(`the screens before a game: the menu's every door, the rollback of a game, the creator's decks and pickers · ${raster.id}`, async ({page, request}) => {
      test.skip(!ENABLED, 'opt-in: TM_E2E_VISUAL_TOUR=1 (with TM_E2E_VISUAL_CENSUS=1)');
      test.setTimeout(600_000);
      await page.setViewportSize(raster.viewport);

      // ── A SERVER WITH A GAME ON IT (the rollback lists what is hosted here), a seat whose name opens the admin's doors, and
      //    two more profiles on the device.
      const host = await createGameWithCards(request, [], {config: soloGameConfig({
        players: [{name: 'admin', color: 'blue', beginner: false, handicap: 0, first: true}], seed: 0.4417, testMode: true})});
      await seedGameOverApi(request, host, {buy: 1});
      await page.addInitScript(() => {
        window.localStorage.setItem('tm_player_identity', JSON.stringify({displayName: 'admin', cubeColor: 'blue'}));
        window.localStorage.setItem('tm_player_profiles', JSON.stringify({activeId: 'pa', profiles: [
          {id: 'pa', displayName: 'admin', cubeColor: 'blue'}, {id: 'pb', displayName: 'Bob', cubeColor: 'red'}, {id: 'pc', displayName: 'Carol', cubeColor: 'green'}]}));
      });
      await page.goto(`/?x=1${raster.query}`);
      await page.waitForSelector('.cm-menu__items', {timeout: 60_000});
      await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => undefined);
      const {note, stops} = stopsOf(page, false);
      await note('the menu');

      const doors = await page.$$eval('[data-menu-item]', (els) => els.map((el) => el.getAttribute('data-menu-item') ?? ''));
      const cursorOn = async () => await page.locator('.cm-item--cursor').first().getAttribute('data-menu-item', {timeout: 2_000}).catch(() => null);
      const atMenu = async () => await page.locator('.cm-overlay, .cm-lobby, .cm-create, .con-sys').count() === 0 && await cursorOn() !== null;
      /** B, one level at a time, until the menu's own column has the cursor. */
      const home = async () => {
        for (let i = 0; i < 6 && !await atMenu(); i++) {
          await menuPress(page, 'Escape', 700);
        }
      };
      /** The menu's cursor on a door, and A. */
      const enter = async (door: string): Promise<boolean> => {
        for (let i = 0; i < doors.length + 2 && await cursorOn() !== door; i++) {
          await menuPress(page, 'ArrowDown', 200);
        }
        if (await cursorOn() !== door) {
          return false;
        }
        await menuPress(page, 'Enter', 900);
        return true;
      };

      // ── EVERY DOOR that stays on this page (a game to continue, the library and the exit lead out of it), and one level
      //    deeper where A goes on.
      for (const door of doors.filter((d) => !['continue', 'create', 'steam', 'quit'].includes(d))) {
        if (!await enter(door)) {
          continue;
        }
        await note(`«${door}»`);
        if (door === 'games' || door === 'campaigns') {
          await menuPress(page, 'KeyC', 900); // (L3: the finished ones)
          await note(`«${door}», the finished`);
        } else if (door === 'playground') {
          // (The developer's stands behind it are no screens of the game.)
        } else if (door === 'options') {
          // (A on a row CHANGES it — the display's own profile first: the settings are looked at, a tab at a time.)
          for (let i = 1; i < await page.locator('.con-set__tab').count(); i++) {
            await menuPress(page, 'KeyE', 700);
            await note(`«options», tab ${i + 1}`);
          }
        } else {
          await menuPress(page, 'Enter', 900);
          await note(`«${door}», one level deeper`);
        }
        if (door === 'admin') {
          // The history of the game: its generations, its saves — another save chosen, the rollback asked, never confirmed.
          for (const key of ['ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowDown', 'Enter']) {
            await menuPress(page, key, 500);
          }
          await note('«admin», a save chosen and the rollback asked');
        }
        await home();
      }

      // ── THE CREATOR: the mode, the crew with a seat added (the pickers), every deck, the test mode's card picker.
      if (await enter('create')) {
        await note('the creator, the mode');
        await menuPress(page, 'Enter', 900);
        await note('the creator, the crew');
        const adding = page.locator('.cm-type');
        for (let i = 0; i < 6 && await adding.count() === 0; i++) {
          await menuPress(page, 'ArrowDown', 250);
          await menuPress(page, 'Enter', 700);
          await note(`the creator, the crew's row ${i + 2}`);
          if (await adding.count() === 0) {
            await menuPress(page, 'Escape', 700);
          }
        }
        for (const seat of ['a player', 'the bot']) {
          if (await adding.count() === 0) {
            await menuPress(page, 'Enter', 700);
          }
          if (seat === 'the bot') {
            await menuPress(page, 'ArrowRight', 300);
          }
          await menuPress(page, 'Enter', 900);
          await note(`the creator, ${seat} taken from the picker`);
          await menuPress(page, 'Escape', 700);
          await note(`the creator, the crew after ${seat}`);
        }
        for (let deck = 0; deck < 4; deck++) {
          await menuPress(page, 'KeyE', 900);
          await note(`the creator, deck ${deck + 2}`);
          for (const key of ['ArrowDown', 'ArrowRight', 'Enter']) {
            await menuPress(page, key, 400);
          }
          await note(`the creator, deck ${deck + 2}, a row pressed`);
        }
      }
      console.log(`[visual tour · before a game · ${raster.id}] ${stops.length} stop(s):\n  ${stops.join('\n  ')}`);
      expect(stops.length, 'the tour stood on the screens before a game').toBeGreaterThan(12);
    });

    test(`the start of a campaign's second mission: the wizard, the legacy overview, the tenders, the summary's notice, the opening with its piles · ${raster.id}`, async ({page, request}) => {
      test.skip(!ENABLED, 'opt-in: TM_E2E_VISUAL_TOUR=1 (with TM_E2E_VISUAL_CENSUS=1)');
      test.setTimeout(900_000);
      await page.setViewportSize(raster.viewport);

      // ── THE FIELD'S STATE: a «Тендеры» campaign that plays preludes, its first mission committed — three corporations
      //    carried by the viewer's line, two projects, three tenders in its portfolio — and the second mission launched.
      //    (Every corporation the table deals has a first action: the opening ends on that stage, over its piles.)
      const {id} = await createCampaign(request, {
        expansions: {
          corpera: true, promo: false, venus: false, colonies: false, prelude: true, prelude2: false, turmoil: false, community: false, ares: false,
          moon: false, pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false,
        },
        customCorporationsList: ['Tharsis Republic', 'Inventrix', 'Vitor', 'Valley Trust'],
      }, {missionCount: 3, rewardMode: 'tenders'});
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
      const {note, stops} = stopsOf(page);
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

      await walkOpening(page, request, {id, mission: 1, note});
      console.log(`[visual tour · start · ${raster.id}] ${stops.length} stop(s):\n  ${stops.join('\n  ')}`);
      expect(stops.length, 'the tour stood on the start').toBeGreaterThan(6);
      // (The lineage above names «Thorgate» in its OLD spelling — #366: the dev door now writes the card's own name, so
      // the opening deploys and hands the screen to the free turn; the strand guard of the fixture judges it.)
    });

    test(`the finale of a «Тендеры» campaign: the tenders executed, the bonus of the seat behind, the compensation for what was not · ${raster.id}`, async ({page, request}) => {
      test.skip(!ENABLED, 'opt-in: TM_E2E_VISUAL_TOUR=1 (with TM_E2E_VISUAL_CENSUS=1)');
      test.setTimeout(900_000);
      await page.setViewportSize(raster.viewport);
      const {id} = await createCampaign(request, {
        expansions: {
          corpera: true, promo: false, venus: false, colonies: false, prelude: true, prelude2: false, turmoil: false, community: false, ares: false,
          moon: false, pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false,
        },
        customCorporationsList: ['Tharsis Republic', 'Inventrix', 'Vitor', 'Valley Trust'],
      }, {missionCount: 3, rewardMode: 'tenders'});
      // (The viewer comes SECOND in both missions: the mission after it opens on the bonus of the seat behind.)
      await launchMission(request, id);
      await devCommit(request, id, [1, 0], {lineages: {0: ['Ecoline'], 1: ['Helion']}});
      await launchMission(request, id);
      await devCommit(request, id, [1, 0], {
        lineages: {0: ['Ecoline', 'ThorGate'], 1: ['Helion']},
        carryover: {0: ['Asteroid Mining', 'Solar Wind Power']},
        tenders: {0: [TENDER_IDS[0], TENDER_IDS[1], TENDER_IDS[2], TENDER_IDS[3]]},
      });
      const {yourPlayerId} = await launchMission(request, id);
      expect(yourPlayerId, 'the finale seats the viewer').toBeTruthy();
      await openConsole(page, String(yourPlayerId), raster.query);
      await expect(page.locator('.con-start__frame'), 'the start wizard stands').toHaveCount(1, {timeout: 60_000});
      const {note, stops} = stopsOf(page);
      await note('the finale\'s wizard');
      await walkOpening(page, request, {id, mission: 2, note});
      console.log(`[visual tour · finale · ${raster.id}] ${stops.length} stop(s):\n  ${stops.join('\n  ')}`);
      expect(stops.length, 'the tour stood on the finale\'s start').toBeGreaterThan(6);
    });

    test(`the map of a campaign: a mission played and read, the whole route behind, its champion · ${raster.id}`, async ({page, request}) => {
      test.skip(!ENABLED, 'opt-in: TM_E2E_VISUAL_TOUR=1 (with TM_E2E_VISUAL_CENSUS=1)');
      test.setTimeout(600_000);
      await page.setViewportSize(raster.viewport);
      const {id} = await createCampaign(request, {}, {missionCount: 4, rewardMode: 'titles'});
      await launchMission(request, id);
      await devCommit(request, id, [0, 1], {lineages: {0: ['Ecoline'], 1: ['Helion']}, carryover: {0: ['Asteroid Mining', 'Solar Wind Power'], 1: ['Ants']}});
      await openMapAs(page, id, 'Alice');
      const {note, stops} = stopsOf(page, false);
      const map = page.locator('.cmap__card');
      const dossier = page.locator('.cmap__dossier');
      /** Every mission of the route under the cursor, its dossier (X) opened and read where it has one. */
      const walkRoute = async (what: string) => {
        await note(what);
        const missions = await map.count();
        for (let i = 0; i < missions; i++) {
          await menuPress(page, 'ArrowLeft', 400);
        }
        for (let i = 0; i < missions; i++) {
          await menuPress(page, 'KeyX', 700);
          await note(`${what}, mission ${i + 1}`);
          for (let back = 0; back < 3 && await dossier.count() > 0; back++) {
            await menuPress(page, 'Escape', 600);
          }
          await menuPress(page, 'ArrowRight', 400);
        }
      };
      await walkRoute('the map after the first mission');
      // (The seats' own shelves: what a line has carried.)
      await menuPress(page, 'ArrowDown', 500);
      await menuPress(page, 'KeyX', 700);
      await note('the map, a seat read');
      for (const places of [[1, 0], [0, 1], [0, 1]]) {
        await devCommit(request, id, places, {lineages: {0: ['Ecoline', 'ThorGate'], 1: ['Helion', 'PhoboLog']}});
      }
      await openMapAs(page, id, 'Alice');
      await expect(page.locator('.cmap--chronicle'), 'the campaign is behind').toHaveCount(1, {timeout: 20_000});
      await walkRoute('the chronicle');
      console.log(`[visual tour · campaign map · ${raster.id}] ${stops.length} stop(s):\n  ${stops.join('\n  ')}`);
      expect(stops.length, 'the tour stood on the map').toBeGreaterThan(6);
    });

    test(`the finished game: its results and every sheet of the overview, a thing opened on each · ${raster.id}`, async ({page, request}) => {
      test.skip(!ENABLED, 'opt-in: TM_E2E_VISUAL_TOUR=1 (with TM_E2E_VISUAL_CENSUS=1)');
      test.setTimeout(900_000);
      await page.setViewportSize(raster.viewport);
      // (A table with a story behind it: three generations played, then terraformed over the API. Seats of five hundred each may end
      // the game themselves on the way — then it is opened as it stands.)
      const ids = await createTable(request, ['red', 'blue'], {venus: true, colonies: true});
      await playTo(page, request, ids, 3);
      if ((await getModel(request, ids[0])).game.phase === 'end') {
        await openConsole(page, ids[0], raster.query);
      } else {
        await journeyToEndgame(page, request, ids, raster.query);
      }
      const {note, stops} = stopsOf(page);
      const owed = page.locator('.con-reveal');
      // (A card still owed is the player's to take, and the finale waits for them however long it stands — `screenHandoff`.)
      await expect(async () => {
        if (await owed.count() > 0) {
          await note('a card before the results');
          await press(page, 'Enter', 1500);
        }
        await expect(page.locator('.con-endgame'), 'the results stand').toHaveCount(1, {timeout: 3_000});
      }).toPass({timeout: 120_000});
      await note('the results, on their way');
      // (…and one of a game opened after its end stands over them, and takes every press first.)
      // (A batch rises when the one before it has flown: between the two nothing stands, and the results are not the player's yet.)
      for (let i = 0, quiet = 0; i < 24 && quiet < 3; i++) {
        if (await owed.count() > 0) {
          quiet = 0;
          await note(`a card over the results, press ${i + 1}`);
          await press(page, 'Enter', 1500);
        } else {
          quiet++;
          await settle(page, {timeoutMs: 10_000});
        }
      }
      await press(page, 'KeyX', 900);
      await expect(page.locator('.con-eg__actions'), 'the results are settled').toHaveCount(1, {timeout: 60_000});
      await note('the results');
      const overview = page.locator('.con-egov');
      const tab = async () => (await page.locator('.con-egov__tab--active').first().textContent({timeout: 2_000}).catch(() => '') ?? '').trim();
      await press(page, 'Enter', 1200);
      await expect(overview, 'the overview opened').toHaveCount(1);
      const tabs = await page.locator('.con-egov__tab').count();
      for (let i = 0; i < tabs; i++) {
        const name = await tab();
        await note(`the overview, «${name}»`);
        for (const way of ['ArrowDown', 'ArrowRight', 'ArrowDown']) {
          await press(page, way, 500);
          const before = await overview.innerText();
          await press(page, 'Enter', 900);
          if (await overview.count() > 0 && await overview.innerText() !== before) {
            await note(`the overview, «${name}», a thing opened`);
            await press(page, 'Escape', 800);
          }
          // (B past the sheet's own level hides the overview: it is opened again on the sheet it was left at.)
          for (let again = 0; again < 3 && await overview.count() === 0; again++) {
            await press(page, 'Enter', 1200);
          }
        }
        for (let step = 0; step < tabs && await tab() === name; step++) {
          await press(page, 'KeyE', 900);
        }
      }
      console.log(`[visual tour · finished game · ${raster.id}] ${stops.length} stop(s):\n  ${stops.join('\n  ')}`);
      expect(stops.length, 'the tour stood on the finished game').toBeGreaterThan(6);
    });

    for (const table of ['plain', 'campaign'] as const) {
      test(`the Information of a ${table} table against the bot, in its middle: every seat, every stop of the ring and what it opens · ${raster.id}`, async ({page, request}) => {
        test.skip(!ENABLED, 'opt-in: TM_E2E_VISUAL_TOUR=1 (with TM_E2E_VISUAL_CENSUS=1)');
        test.setTimeout(900_000);
        await page.setViewportSize(raster.viewport);

        // ── THE FIELD'S TABLE: the bot, Venus, the colonies, the preludes, the Parliament — a real economy, played to
        //    the middle of the game over the API (the bot's tracks in two digits, a tableau on every side).
        //    · PLAIN: the viewer alone against the bot — the summary's lower row is two tiles;
        //    · CAMPAIGN: a mission of a «Тендеры» campaign, two humans and the bot — the row is THREE tiles («Экран
        //      бота», «Парламент», «Кампания»), the one the field saw with the bot's counters under their own icons.
        const expansions = {
          corpera: true, promo: true, venus: true, colonies: true, prelude: true, prelude2: false, turmoil: false, community: false, ares: false,
          moon: false, pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false, turmoilRedux: true,
        };
        const automa = {difficulty: 'hard', secondShift: true, extraCorporations: true};
        let viewer: string;
        let humans: Array<string>;
        if (table === 'plain') {
          const config = soloGameConfig({
            players: [{name: 'Tourist', color: 'red', beginner: false, handicap: 0, first: true}],
            expansions, seed: 0.6131, testMode: false, automa,
          });
          viewer = await createGameWithCards(request, [], {config});
          await seedGameOverApi(request, viewer, {buy: 4});
          humans = [viewer];
        } else {
          const {id} = await createCampaign(request, {expansions, automa}, {missionCount: 4, rewardMode: 'tenders'});
          await launchMission(request, id);
          // (Three seats — the two humans and the bot — in the place order of the committed mission.)
          await devCommit(request, id, [0, 1, 2], {lineages: {0: ['Ecoline'], 1: ['Helion']}, tenders: {0: [TENDER_IDS[0], TENDER_IDS[1]]}});
          const {yourPlayerId} = await launchMission(request, id);
          expect(yourPlayerId, 'the second mission seats the viewer').toBeTruthy();
          viewer = String(yourPlayerId);
          const bruno = (await campaignModelAs(request, id, 'Bruno')).missions[1]?.yourPlayerId;
          humans = bruno === undefined ? [viewer] : [viewer, bruno];
        }
        const generation = await playTo(page, request, humans, 7);

        await openConsole(page, viewer, raster.query);
        const {note, stops} = stopsOf(page);
        await note(`the board, generation ${generation}`);

        // ── OPEN THE WORKSPACE (Y) — through whatever still stands on the page (a review is confirmed, a toast cleared).
        const info = page.locator('.con-info');
        for (let i = 0; i < 10 && await info.count() === 0; i++) {
          if (i > 0) {
            await press(page, 'Enter', 700);
            await press(page, 'Escape', 500);
          }
          await press(page, 'KeyY', 1100);
        }
        await expect(info, 'the Information workspace opened').toHaveCount(1);

        const infoCrumb = () => crumbOf(page, '.con-info');
        const zonesOf = () => page.$$eval('.con-info [data-zone]', (els) => Array.from(new Set(els.map((el) => el.getAttribute('data-zone') ?? ''))).filter((z) => z !== ''));
        // (Every seat on the ring: the viewer, the other human of a campaign's table, the bot.)
        for (let seat = 0; seat < humans.length + 1; seat++) {
          const summary = await infoCrumb();
          await note(`the Information, seat ${seat + 1}`);
          for (const zone of await zonesOf()) {
            if (await info.count() === 0 || !await focusInfoZone(page, zone)) {
              continue;
            }
            await note(`seat ${seat + 1}, the cursor on «${zone}»`);
            await press(page, 'Enter', 900);
            if (await infoCrumb() !== summary) {
              await note(`seat ${seat + 1}, «${zone}» opened`);
              // (One level deeper where A goes on — the bot's screen hub opens its printed board.)
              const opened = await infoCrumb();
              await press(page, 'Enter', 900);
              if (await infoCrumb() !== opened) {
                await note(`seat ${seat + 1}, «${zone}» one level deeper`);
              }
              // EVERY SOURCE OF THE POINTS, and one thing inside it — the milestones, the awards, the cities, the cards: the viewer's
              // own seat (the others print the same sheets).
              const tiles = seat === 0 ? await page.locator('.con-vpx__tile').count() : 0;
              for (let tile = 1; tile < tiles; tile++) {
                for (let back = 0; back < 3 && await infoCrumb() !== opened; back++) {
                  await press(page, 'Escape', 800);
                }
                await press(page, 'ArrowRight', 500);
                await press(page, 'Enter', 900);
                const inside = await infoCrumb();
                if (inside !== opened) {
                  await note(`the points, source ${tile + 1}`);
                  await press(page, 'Enter', 900);
                  if (await infoCrumb() !== inside || await page.locator('.con-vpx__inspect').count() > 0) {
                    await note(`the points, source ${tile + 1}, a thing of it`);
                    await press(page, 'Escape', 800);
                  }
                }
              }
            }
            // BACK TO THE SUMMARY — a viewer that opened over it first, then one level at a time; never past the summary
            // (B on the summary closes the workspace).
            for (let back = 0; back < 5 && await info.count() > 0 && (await page.locator('.con-zoom__prov').count() > 0 || await infoCrumb() !== summary); back++) {
              await press(page, 'Escape', 800);
            }
          }
          if (await info.count() === 0) {
            await press(page, 'KeyY', 1100);
          }
          await press(page, 'KeyE', 900);
        }

        // ── THE JOURNAL of a game in its middle: an entry opened beside its row, the seats' filter, the map behind it, the summary,
        //    an older generation.
        const closeTo = async (selector: string) => {
          for (let i = 0; i < 5 && await page.locator(selector).count() > 0; i++) {
            await press(page, 'Escape', 700);
          }
        };
        await closeTo('.con-info');
        // (Cards still owed are taken first: a standing reveal owns every key, and the journal never opened behind one — nor behind
        // the next batch, which rises when the one before it has flown.)
        const reveal = page.locator('.con-reveal');
        const journal = page.locator('.con-journal');
        for (let i = 0; i < 40 && await journal.count() === 0; i++) {
          await press(page, await reveal.count() > 0 ? 'Enter' : 'KeyR', 1200);
        }
        await expect(journal, 'the journal opened').toHaveCount(1);
        if (await journal.count() > 0) {
          await note('the journal');
          for (let i = 0; i < 3; i++) {
            await press(page, 'ArrowUp', 350);
            await press(page, 'KeyX', 800);
            await note(`the journal, entry ${i + 1} inspected`);
            await press(page, 'Escape', 600);
            if (await journal.count() === 0) {
              await press(page, 'KeyR', 1000);
            }
          }
          for (const [key, what] of [['KeyV', 'the seats\' filter'], ['ArrowDown', 'the filter, a seat'], ['Enter', 'one seat\'s journal'], ['KeyC', 'the entry on the map'],
            ['Escape', 'back from the map'], ['KeyE', 'the summary'], ['Comma', 'an older generation']] as const) {
            await press(page, key, 900);
            await note(`the journal, ${what}`);
          }
        }
        await closeTo('.con-journal');

        // ── THE PARLIAMENT, read: the cursor over its zones, and what X opens from each (a resolution, the quest, the ruler).
        // (The journal's last key opens the LEFT wheel when the map had closed the journal before it — «down» leads to the awards there:
        // whatever stands is closed first, and once more should the way lead elsewhere.)
        const parliament = page.locator('.con-parl');
        for (let i = 0; i < 5 && await parliament.count() === 0; i++) {
          for (let back = 0; back < 4 && await page.locator('.con-quick, .con-ma').count() > 0; back++) {
            await press(page, 'Escape', 700);
          }
          await openQuickWheel(page);
          await press(page, 'ArrowDown', 1400);
        }
        if (await parliament.count() > 0) {
          await note('the Parliament');
          for (const [i, way] of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowUp', 'ArrowUp'].entries()) {
            await press(page, way, 500);
            const at = await crumbOf(page, '.con-parl');
            await press(page, 'KeyX', 1000);
            await note(`the Parliament, zone ${i + 1} inspected`);
            for (let back = 0; back < 4 && (await page.locator('.con-zoom__prov').count() > 0 || await crumbOf(page, '.con-parl') !== at); back++) {
              await press(page, 'Escape', 700);
            }
          }
        }
        console.log(`[visual tour · information · ${table} · ${raster.id}] generation ${generation}, ${stops.length} stop(s):\n  ${stops.join('\n  ')}`);
        expect(stops.length, 'the tour stood on the Information').toBeGreaterThan(4);
      });
    }

    test(`«Марс терраформирован» on a table that plays Venus: the scene held on the viewer's page · ${raster.id}`, async ({page, request}) => {
      test.skip(!ENABLED, 'opt-in: TM_E2E_VISUAL_TOUR=1 (with TM_E2E_VISUAL_CENSUS=1)');
      test.setTimeout(480_000);
      await page.setViewportSize(raster.viewport);

      // ── THE BRINK, WITH VENUS: two scales at their end, eight oceans, the rival on the move — and the table's fourth
      //    scale switched on (ONE declared difference from the generated fixture: the engine still judges the game).
      const {seats} = await bootFixtureSeats(page, request, 'terraformed-brink-rival', {
        query: raster.query,
        arrange: (serialized) => {
          const options = serialized.gameOptions as {expansions: Record<string, boolean>, venusNextExtension?: boolean};
          options.expansions.venus = true;
          if (options.venusNextExtension !== undefined) {
            options.venusNextExtension = true;
          }
        },
      });
      const {note, stops} = stopsOf(page);
      await note('the board at the brink');

      // ── THE RIVAL'S LAST STEP, from the API: the viewer's page plays the scene off the frame it is sent. The tour
      //    STANDS through it — the census reads a scene's held frame by itself (`screenReader.ts`), a press would skip it.
      const last = await drive(request, seats, terraformed);
      expect((last.game as {isTerraformed?: boolean}).isTerraformed, 'the server\'s word: the planet is terraformed').toBe(true);
      await cinematicBeat(page, 9000, 'the scene plays whole — recede, the camera, the scales\' last step, the title, the return');
      await note('the board after the scene');
      console.log(`[visual tour · terraformed · ${raster.id}] ${stops.length} stop(s):\n  ${stops.join('\n  ')}`);
      expect(stops.length, 'the tour stood before and after the scene').toBe(2);
    });
  }
});
