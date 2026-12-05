/*
 * A CAMPAIGN's MISSION 1 PLAYED, ITS BIDDING PICKED BY KEYS, MISSION 2 OPENED (FREEZE ZERO, stage M ⑨ —
 * `tests/e2e/pilotRuleLedger.json`, rule `mission-one-api`).
 *
 * The browser's autopilot skips mission 1 and its bidding: it commits mission 1 by the admin's dev door and plays
 * mission 2 (`campaignMission` in console-autopilot.spec.ts); `console-campaign-bidding` reaches mission 1's end through
 * the API. Walked here instead, in the bottle: a two-human «Тендеры» campaign (every seat picks — the offer «all»)
 * created and launched through the server's own door, mission 1 PLAYED to its end by the bottle's autopilot on the
 * viewer's console (`autopilotGame` — the player's keys, the other seat answering by the door), the bidding the endgame
 * opens by itself picked by the viewer's A when its turn comes (the other seat's pick through the server's door), the
 * viewer's carryover by keys on the same page (B back to the results, A on «Next mission», RT on the carryover step the
 * map scene opens; the other seat's through the door), and mission 2 launched through the door and its opening walked
 * by keys on a page of its own (the bottle stops at a page load, so the new mission is a new page).
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {autopilotGame} from './autopilot';
import {campaignNewGameConfig} from '../../testing/campaignTable';

type Bidding = {order: Array<number>, pointer: number, done: boolean, yourTurn: boolean, offer: Array<{instance: string, takenBy?: number, withdrawn?: boolean}>};
type CampaignView = {bidding?: Bidding, missions: Array<{gameId?: string, yourPlayerId?: string, bidding?: {done: boolean}}>,
  progression?: {tenders?: Record<number, Array<{instance: string, status: string}>>},
  carryover?: {bySeat: Array<{seat: number, status: string}>}};

describe('replay · a campaign\'s mission 1 played, its bidding picked by keys, mission 2 opened (pilot rule mission-one-api)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(1_800_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.61);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
    bottleServer().reset();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  const attr = (selector: string, name: string): string | undefined => doc().querySelector(selector)?.getAttribute(name) ?? undefined;

  async function campaignAs(id: string, name: string): Promise<CampaignView> {
    const read = await bottleServer().request('GET', `/api/campaign?id=${id}&name=${name}`);
    expect(read.status, read.body.slice(0, 200)).to.equal(200);
    return JSON.parse(read.body) as CampaignView;
  }
  async function launch(id: string): Promise<{gameId: string, viewer: string}> {
    const launched = await bottleServer().request('POST', `/api/campaign/launch?id=${id}&name=Alice`);
    expect(launched.status, `the mission is launched (${launched.body.slice(0, 200)})`).to.equal(200);
    const body = JSON.parse(launched.body) as {gameId: string, yourPlayerId?: string};
    return {gameId: body.gameId, viewer: String(body.yourPlayerId)};
  }
  async function open(gameId: string, viewer: string): Promise<{live: ConsoleBottle, seats: Array<{id: string, color: string, name: string}>}> {
    const table = bottleServer().tableOfGame(gameId);
    expect(table, 'the mission\'s game stands in the server').to.not.equal(undefined);
    const seats = table?.seats ?? [];
    const live = await bootBottle({gameId, seats}, {seat: seats.findIndex((s) => s.id === viewer)});
    await live.advance(4_000);
    return {live, seats};
  }
  /** The opening by the pilots' hands (a card taken, RT on, the launch) until the first move's menu stands. */
  async function throughTheOpening(live: ConsoleBottle, viewer: string, between: () => Promise<void>): Promise<boolean> {
    const start = live.pageModules.consoleStartState.consoleStartState;
    for (let i = 0; i < 160 && !(bottleServer().seatPlayed(viewer).length > 0 && bottleServer().seatTruth(viewer).waitingFor === 'or'); i++) {
      await between();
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

  it('mission 1 played to its end by keys, the bidding picked by A, mission 2 launched and its opening walked', async () => {
    const created = await bottleServer().request('POST', '/api/campaign/create', JSON.stringify({
      // (The offer «all»: every seat picks, so the viewer's A is pressed whatever its place in mission 1. The pilot's own
      // offer — one lot fewer than the seats — gives a two-seat table ONE pick, the winner's: a played game decides who.)
      key: 'bottle-mission-one', name: 'Alice', config: campaignNewGameConfig(), options: {rewardMode: 'tenders', missionCount: 3, tenderOffer: 'all'},
    }));
    expect(created.status, created.body.slice(0, 200)).to.equal(200);
    const id = String((JSON.parse(created.body) as {id: string}).id);
    const first = await launch(id);
    const {live, seats} = await open(first.gameId, first.viewer);
    const bruno = seats.find((s) => s.id !== first.viewer)?.id ?? '';
    expect(live.view()?.game.gameOptions.campaign?.missionSlot, 'the premise: mission 1 of a tenders campaign').to.equal(0);

    // ── MISSION 1, PLAYED: the viewer's keys from the first press to the end; the other seat by the door. ──
    // WALKS PILOT-RULE mission-one-api
    const played = await autopilotGame(live, seats, 'campaign-mission-one', {finalePresses: 0});
    expect({end: played.end, phase: bottleServer().seatTruth(first.viewer).phase},
      `mission 1 is played to its end (generation ${played.generation}, ${played.presses} presses; ${played.findings.slice(0, 3).map((f) => f.cls).join(' / ')})`)
      .to.deep.equal({end: 'finished', phase: 'end'});

    // ── THE BIDDING, opened by itself after the ceremony: the viewer's pick by A, the other seat's by the door. ──
    expect(await live.until(() => has('[data-eg-bidding-scene] [data-bidding-stage]'), 180_000, 200), `the bidding scene opens (bar «${live.bar()}»)`).to.equal(true);
    expect(await live.until(() => !has('[data-bidding-stage].con-bidding--revealing'), 60_000, 200), 'the deal\'s reveal ends on its own').to.equal(true);
    let viewerPicked = false;
    for (let i = 0; i < 6 && attr('[data-bidding-stage]', 'data-bidding-done') !== 'yes'; i++) {
      const view = await campaignAs(id, 'Alice');
      if (view.bidding === undefined || view.bidding.done) {
        break;
      }
      if (view.bidding.yourTurn) {
        // The page learns the turn by its own channel (the other seat's pick arrives by the push): A only once the PAGE
        // shows the viewer's turn and offers the pick (the bar's verb — its key, the bottle's page speaks the keys).
        const offered = await live.until(() => attr('[data-bidding-stage]', 'data-bidding-turn') === String(view.bidding?.order[view.bidding.pointer]) &&
          /Take the tender|Взять тендер/i.test(live.bar()), 30_000, 200);
        expect(offered, `the page shows the viewer's turn and offers the pick (bar «${live.bar()}»)`).to.equal(true);
        const before = JSON.stringify(view.bidding.offer);
        await live.press('Enter');
        let taken = false;
        for (let k = 0; k < 30 && !taken; k++) {
          await live.advance(500);
          const now = (await campaignAs(id, 'Alice')).bidding;
          taken = now === undefined || JSON.stringify(now.offer) !== before;
        }
        expect(taken, 'the server takes the viewer\'s pick').to.equal(true);
        viewerPicked = true;
      } else {
        const lot = view.bidding.offer.find((o) => o.takenBy === undefined && o.withdrawn !== true);
        const brunoSeat = (await campaignAs(id, 'Bruno')).missions[0]?.yourPlayerId ?? bruno;
        const bid = await bottleServer().request('POST', `/api/campaign/bid?id=${id}`, JSON.stringify({playerId: brunoSeat, instance: lot?.instance}));
        expect(bid.status, `the other seat's pick through the door (${bid.body.slice(0, 160)})`).to.equal(200);
        await live.advance(2_000);
      }
    }
    expect(await live.until(() => attr('[data-bidding-stage]', 'data-bidding-done') === 'yes', 30_000, 200), 'the bidding closes on the page').to.equal(true);
    const after = await campaignAs(id, 'Alice');
    expect({live: after.bidding, done: after.missions[0]?.bidding?.done}, 'the server closed the bidding').to.deep.equal({live: undefined, done: true});
    expect(viewerPicked, 'the viewer picked by A').to.equal(true);
    expect(after.progression?.tenders?.[0]?.map((t) => t.status), 'the viewer holds the tender it took').to.deep.equal(['held']);

    // ── THE INTERLUDE, by keys on the same page: B back to the results, A on «Next mission» (the campaign's one
    // continuation, the head of the actions), the map scene opens its carryover step by itself, RT confirms it. ──
    const carryStatus = async (seat: number): Promise<string | undefined> =>
      (await campaignAs(id, 'Alice')).carryover?.bySeat.find((s) => s.seat === seat)?.status;
    for (let i = 0; i < 3 && has('[data-eg-bidding-scene]'); i++) {
      await live.press('Escape');
      await live.advance(1_200);
    }
    expect(await live.until(() => has('.con-eg__action--focused'), 30_000, 200), `back on the results, an action in focus (bar «${live.bar()}»)`).to.equal(true);
    expect(doc().querySelector('.con-eg__action--focused')?.textContent ?? '', 'the focus stands on the campaign\'s continuation').to.match(/Next mission|Следующая миссия/i);
    for (let i = 0; i < 3 && !has('.con-eg-campaign-scene'); i++) {
      await live.press('Enter');
      await live.advance(1_500);
    }
    expect(await live.until(() => has('.con-eg-campaign-scene .cmap'), 30_000, 200), `A opens the campaign map inside the endgame (bar «${live.bar()}»)`).to.equal(true);
    await live.advance(3_000);
    // WALKS PILOT-RULE mission-one-api
    for (let i = 0; i < 3 && await carryStatus(0) !== 'confirmed'; i++) {
      await live.press('Period');
      for (let k = 0; k < 10 && await carryStatus(0) !== 'confirmed'; k++) {
        await live.advance(500);
      }
    }
    expect(await carryStatus(0), `RT confirms the viewer's carryover (bar «${live.bar()}»)`).to.equal('confirmed');
    await disposeLiveBottle();

    // ── The other seat's carryover through the server's door. ──
    const carried = await bottleServer().request('POST', `/api/campaign/carryover?id=${id}`, JSON.stringify({playerId: bruno, cards: []}));
    expect(carried.status, `the other seat's carryover through the door (${carried.body.slice(0, 160)})`).to.equal(200);

    // ── MISSION 2, LAUNCHED: its opening walked by keys on a page of its own, the other seat by the door. ──
    const second = await launch(id);
    const next = await open(second.gameId, second.viewer);
    expect(next.live.view()?.game.gameOptions.campaign?.missionSlot, 'the premise: mission 2').to.equal(1);
    let seed = 3;
    const others = async (): Promise<void> => {
      for (const other of next.seats.filter((s) => s.id !== second.viewer)) {
        if (bottleServer().seatTruth(other.id).waitingFor !== undefined) {
          await bottleServer().seatAnswersRandomly(other.id, seed++);
          await next.live.clock.drain();
        }
      }
    };
    expect(await throughTheOpening(next.live, second.viewer, others), `mission 2 is founded and its first move asked (bar «${next.live.bar()}»)`).to.equal(true);
  });
});
