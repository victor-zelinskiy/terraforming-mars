/*
 * THE CAMPAIGN's OTHER SHAPES, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`, rule `campaign-shape`).
 *
 * The browser's autopilot plays ONE campaign shape: two humans, «Тендеры», three missions, and only the second mission
 * (`campaignMission` in console-autopilot.spec.ts). The shapes it never plays are what the rule avoids. Each replay here
 * creates a campaign of another shape through the server's own door (the bottle routes `/api/campaign/*` like any
 * request; the manager keeps the campaign in its cache), launches the mission, and walks the viewer's opening by the
 * player's keys — every step's first card taken, RT on, the summary's launch — until the server has founded the game
 * and asks the first move; then the first pass lands. The other humans answer by the server's door.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {campaignNewGameConfig} from '../../testing/campaignTable';

describe('replay · the campaign\'s other shapes (pilot rule campaign-shape)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  let restoreRandom: (() => void) | undefined;
  let campaigns = 0;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.37);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
    // Every table and every campaign forgotten: the seeded process random gives each test's mission the SAME game id,
    // and a loader that still held the last test's game would serve it to this one's page.
    bottleServer().reset();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;

  type CampaignOptions = {missionCount?: number, rewardMode?: 'titles' | 'tenders'};
  /** A campaign through the server's door: created by «Alice» (the first seat), its id. */
  async function createCampaign(config: Record<string, unknown>, options: CampaignOptions): Promise<string> {
    const key = `bottle-shape-${campaigns++}`;
    const created = await bottleServer().request('POST', '/api/campaign/create', JSON.stringify({key, name: 'Alice', config, options}));
    expect(created.status, `the campaign is created (${created.body.slice(0, 200)})`).to.equal(200);
    return String((JSON.parse(created.body) as {id: string}).id);
  }
  /** The campaign's next mission launched by its creator: the game and the viewer's seat. */
  async function launch(id: string): Promise<{gameId: string, viewer: string}> {
    const launched = await bottleServer().request('POST', `/api/campaign/launch?id=${id}&name=Alice`);
    expect(launched.status, `the mission is launched (${launched.body.slice(0, 200)})`).to.equal(200);
    const body = JSON.parse(launched.body) as {gameId: string, yourPlayerId?: string};
    expect(body.yourPlayerId, 'the creator is seated at the mission').to.be.a('string');
    return {gameId: body.gameId, viewer: String(body.yourPlayerId)};
  }
  /** The viewer's page on the mission, the other seats answered by the door whenever they are asked. */
  async function open(gameId: string, viewer: string, layout: 'none' | 'synthetic' = 'none'): Promise<{live: ConsoleBottle, others: () => Promise<void>, seats: number}> {
    const table = bottleServer().tableOfGame(gameId);
    expect(table, 'the mission\'s game stands in the server').to.not.equal(undefined);
    const seats = table?.seats ?? [];
    const seat = seats.findIndex((s) => s.id === viewer);
    expect(seat, 'the viewer sits at the mission').to.be.greaterThan(-1);
    const live = await bootBottle({gameId, seats}, {seat, layout, ...(layout === 'synthetic' ? {onscreen: ['[data-tender-compensation]', '.con-res__row--megacredits']} : {})});
    await live.advance(4_000);
    let seed = 7;
    const others = async (): Promise<void> => {
      for (const other of seats.filter((s) => s.id !== viewer)) {
        if (bottleServer().seatTruth(other.id).waitingFor !== undefined) {
          await bottleServer().seatAnswersRandomly(other.id, seed++);
          await live.clock.drain();
        }
      }
    };
    return {live, others, seats: seats.length};
  }

  /** The mission's campaign as the page reads it (`gameOptions.campaign`) — the premise of every shape. */
  function contractOf(live: ConsoleBottle): {campaignId: string, missionSlot: number, missionCount: number, rewardMode: string, final: boolean} | undefined {
    const contract = live.view()?.game.gameOptions.campaign;
    return contract === undefined ? undefined :
      {campaignId: contract.campaignId, missionSlot: contract.missionSlot, missionCount: contract.missionCount, rewardMode: contract.rewardMode ?? 'titles', final: contract.final};
  }
  /** The admin's fast-forward of the mission that stands (the dev door — what the pilot uses to reach mission 2). */
  async function devCommit(id: string, body: Record<string, unknown> = {}): Promise<void> {
    const committed = await bottleServer().request('POST', '/api/campaign/dev?name=admin', JSON.stringify({campaignId: id, placements: [0, 1], ...body}));
    expect(committed.status, `the mission is committed by the dev door (${committed.body.slice(0, 200)})`).to.equal(200);
  }

  /** The opening by the pilots' hands (a card taken, RT on, the launch), then every question answered until the first move's menu stands. */
  async function throughTheOpening(live: ConsoleBottle, viewer: string, between: () => Promise<void>, until: () => boolean = () => false): Promise<boolean> {
    const start = live.pageModules.consoleStartState.consoleStartState;
    for (let i = 0; i < 160 && !(bottleServer().seatPlayed(viewer).length > 0 && bottleServer().seatTruth(viewer).waitingFor === 'or'); i++) {
      await between();
      if (until()) {
        return false;
      }
      const offered = live.offered();
      const a = offered.find((o) => o.key === 'Enter')?.label ?? '';
      const opening = start.stepIds.length > 0 && start.stepIdx < start.stepIds.length;
      const key: BottleKey = opening ?
        (/^(Select|Choose|Pick)$/.test(a) && !(start.stepIds[start.stepIdx] === 'corp' && start.corp !== undefined) ? 'Enter' : offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowRight') :
        (offered.some((o) => o.key === 'Enter') ? 'Enter' : offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowRight');
      await live.press(key);
      await live.advance(900);
    }
    return bottleServer().seatPlayed(viewer).length > 0 && bottleServer().seatTruth(viewer).waitingFor === 'or';
  }
  /** LT, ↓ onto «Пас», A — the pass lands. */
  async function passLands(live: ConsoleBottle, viewer: string): Promise<boolean> {
    for (let i = 0; i < 4 && live.frames().length > 0; i++) {
      await live.press('Escape');
      await live.advance(700);
    }
    const age = bottleServer().seatTruth(viewer).gameAge;
    for (let i = 0; i < 3 && !has('.con-quick'); i++) {
      await live.press('Comma');
      await live.advance(900);
    }
    for (let i = 0; i < 3 && !has('.con-confirm'); i++) {
      await live.press('ArrowDown');
      await live.advance(900);
    }
    await live.press('Enter');
    return await live.until(() => bottleServer().seatTruth(viewer).gameAge !== age, 10_000, 50);
  }

  it('three humans: mission 1\'s opening walked while the two others answer by the door, then the pass lands', async () => {
    const config = campaignNewGameConfig({players: [
      {name: 'Alice', color: 'blue', beginner: false, handicap: 0, first: true},
      {name: 'Bruno', color: 'red', beginner: false, handicap: 0, first: false},
      {name: 'Carla', color: 'green', beginner: false, handicap: 0, first: false},
    ]});
    const id = await createCampaign(config, {rewardMode: 'tenders', missionCount: 3});
    const {gameId, viewer} = await launch(id);
    const {live, others, seats} = await open(gameId, viewer);
    expect(seats, 'the premise: three humans sit at the mission').to.equal(3);
    expect(contractOf(live), 'the premise: mission 1 of a three-mission tenders campaign').to.deep.equal({campaignId: id, missionSlot: 0, missionCount: 3, rewardMode: 'tenders', final: false});
    // WALKS PILOT-RULE campaign-shape
    expect(await throughTheOpening(live, viewer, others), `the mission is founded and the first move asked (bar «${live.bar()}»)`).to.equal(true);
    expect(await passLands(live, viewer), `the pass lands (bar «${live.bar()}»)`).to.equal(true);
  });

  it('titles instead of tenders: mission 1\'s opening walked, then the pass lands', async () => {
    const id = await createCampaign(campaignNewGameConfig(), {rewardMode: 'titles', missionCount: 3});
    const {gameId, viewer} = await launch(id);
    const {live, others} = await open(gameId, viewer);
    expect(contractOf(live), 'the premise: a titles campaign').to.deep.equal({campaignId: id, missionSlot: 0, missionCount: 3, rewardMode: 'titles', final: false});
    // WALKS PILOT-RULE campaign-shape
    expect(await throughTheOpening(live, viewer, others), `the mission is founded and the first move asked (bar «${live.bar()}»)`).to.equal(true);
    expect(await passLands(live, viewer), `the pass lands (bar «${live.bar()}»)`).to.equal(true);
  });

  it('another mission count (six, the longest): mission 1\'s opening walked, then the pass lands', async () => {
    const id = await createCampaign(campaignNewGameConfig(), {rewardMode: 'tenders', missionCount: 6});
    const {gameId, viewer} = await launch(id);
    const {live, others} = await open(gameId, viewer);
    expect(contractOf(live), 'the premise: a six-mission campaign').to.deep.equal({campaignId: id, missionSlot: 0, missionCount: 6, rewardMode: 'tenders', final: false});
    // WALKS PILOT-RULE campaign-shape
    expect(await throughTheOpening(live, viewer, others), `the mission is founded and the first move asked (bar «${live.bar()}»)`).to.equal(true);
    expect(await passLands(live, viewer), `the pass lands (bar «${live.bar()}»)`).to.equal(true);
  });

  it('a mission other than the second — the FINALE (mission 3 of 3): its opening walked, then the pass lands', async () => {
    const id = await createCampaign(campaignNewGameConfig(), {rewardMode: 'tenders', missionCount: 3});
    // Missions 1 and 2 by the dev door, each seat's lineage growing, as the pilot reaches its mission 2.
    await devCommit(id, {lineages: {0: ['Ecoline'], 1: ['Helion']}});
    await devCommit(id, {lineages: {0: ['Ecoline', 'Mining Guild'], 1: ['Helion', 'Saturn Systems']}});
    const {gameId, viewer} = await launch(id);
    const {live, others} = await open(gameId, viewer);
    expect(contractOf(live), 'the premise: the third mission, the finale').to.deep.equal({campaignId: id, missionSlot: 2, missionCount: 3, rewardMode: 'tenders', final: true});
    // WALKS PILOT-RULE campaign-shape
    expect(await throughTheOpening(live, viewer, others), `the finale is founded and the first move asked (bar «${live.bar()}»)`).to.equal(true);
    expect(await passLands(live, viewer), `the pass lands (bar «${live.bar()}»)`).to.equal(true);
  });

  /*
   * THE LAST PRESS OF A FINALE's OPENING BUYS THE UNEXECUTED TENDERS BACK (the visual tour of 2026-12-27: `token:start-compensation` untold for the
   * second certificate and the third). One answer cashes them all; the certificates pay in turn, so the plate stands until the last has paid,
   * and the rail lets the sum go coin by coin (`startBuyout.ts`).
   */
  it('the finale with several tenders never executed: each certificate pays from its own chip, and only then does the plate leave', async () => {
    const id = await createCampaign(campaignNewGameConfig(), {rewardMode: 'tenders', missionCount: 3});
    await devCommit(id, {lineages: {0: ['Ecoline'], 1: ['Helion']}});
    await devCommit(id, {lineages: {0: ['Ecoline', 'Mining Guild'], 1: ['Helion', 'Saturn Systems']}, tenders: {0: ['preludeReview', 'projectReview', 'openCall']}});
    const {gameId, viewer} = await launch(id);
    const {live, others} = await open(gameId, viewer, 'synthetic');
    const plate = (): Element | null => doc().querySelector('[data-tender-compensation]');
    const asked = (): boolean => plate() !== null && !(plate()?.classList.contains('con-start__bonusplate--awaiting') ?? true);
    const cashed = (): number => (live.view()?.campaignTenders ?? []).filter((t) => t.status === 'cashed').length;
    await throughTheOpening(live, viewer, others, asked);
    expect(asked(), `the premise: the Committee offers to buy them back (bar «${live.bar()}»)`).to.equal(true);
    const all = (live.view()?.campaignTenders ?? []).filter((t) => t.status === 'held').length;
    expect(all, 'the premise: several of them').to.be.above(2);
    await live.press('Enter');
    const states: Array<string> = [];
    for (let ms = 0; ms < 12_000; ms += 40) {
      const stamped = doc().querySelectorAll('[data-buyout-card].con-tchip--cashing').length;
      const now = `${cashed()} cashed · ${plate() === null ? 'no plate' : `${doc().querySelectorAll('[data-buyout-card]').length} certificates, ${stamped} paying`} · ` +
        `held back ${live.pageModules.consoleResourceTransfer.heldStock('megacredits')}`;
      if (now !== states.at(-1)) {
        states.push(now);
      }
      await live.advance(40);
    }
    const said = states.join('\n  ');
    const answered = states.filter((state) => state.startsWith(`${all} cashed`));
    expect(answered.length, `the premise: the answer cashed them all:\n  ${said}`).to.be.above(0);
    expect(answered.filter((state) => state.includes('no plate') && !state.endsWith('held back 0')), `the plate stands while a coin is owed:\n  ${said}`).to.deep.equal([]);
    expect(answered.some((state) => state.includes(`${all} certificates, ${all} paying`)), `the last pays from its own chip too:\n  ${said}`).to.equal(true);
    expect(answered.at(-1), `…and then it leaves:\n  ${said}`).to.equal(`${all} cashed · no plate · held back 0`);
  });
});
