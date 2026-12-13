/*
 * PILOT-RULE bonus-rotation, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * In a bonus-action turn (Head Start: two ordinary actions taken at once, in the preludes' phase) the autopilots go
 * somewhere else every quarter of the question's budget. A long stay in ONE section was walked nowhere: a player who
 * reads a screen at length before acting. `console-bonus-action-handoff` announces the trip and spends the actions
 * without lingering. This replay walks it by the player's keys: CrediCor with Head Start and Allied Bank, taken
 * through the server's own door. The bonus window stands, the player takes the trip, opens the standard projects and
 * walks them for twenty presses (→ / ←, never A), then buys the Power Plant there. Nothing is sent while the player
 * reads; the purchase is ONE answer and the server raises the energy production. Synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {CardName} from '@/common/cards/CardName';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;
const isInput = (method: string, url: string): boolean => method === 'POST' && url.includes('player/input');

describe('replay · a long stay in one section of a bonus turn (pilot rule bonus-rotation)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  const start = (live: ConsoleBottle) => live.pageModules.consoleStartState.consoleStartState;
  const posts = (live: ConsoleBottle): number => live.wire.log.filter((r) => isInput(r.method, r.url)).length;
  const broken = (live: ConsoleBottle): Array<string> => live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d));
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 8, gap = 800): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(gap);
    }
    return done();
  }

  it('Head Start\'s two actions: the trip, the standard projects read for twenty presses, then the Power Plant bought there', async () => {
    const server = bottleServer();
    const table = server.bootNewGame(1, {
      preludeExtension: true, promoCardsOption: true, corporateEra: true,
      customCorporationsList: [CardName.CREDICOR], customPreludes: [CardName.HEAD_START, CardName.ALLIED_BANK],
    }, '-bonus-long-stay');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(3_000);
    const opened = await server.answerAs(viewer, {type: 'initialCards', responses: [
      {type: 'card', cards: [CardName.CREDICOR]}, {type: 'card', cards: [CardName.HEAD_START, CardName.ALLIED_BANK]}, {type: 'card', cards: []},
    ]} as never);
    expect(opened.status, opened.body.slice(0, 200)).to.equal(200);
    for (let i = 0; i < 30 && start(live).bonusAct.stage !== 'standing'; i++) {
      await live.advance(1_000);
      if (start(live).bonusAct.stage === 'idle' && live.offered().some((o) => o.key === 'Enter')) {
        await live.press('Enter');
      }
    }
    expect(start(live).bonusAct.stage, `the bonus window stands — bar «${live.bar()}»`).to.equal('standing');
    // THE CARD'S STEEL AND M€ ARE THE CLAIM'S, not the play's: the server pays them when the player takes them (or at the
    // window's end), and the play's scene once flew them all the same — a dip of the rows and a chip for nothing paid.
    expect(live.view()?.thisPlayer.steel, 'the premise: Head Start is played and its steel is still owed').to.equal(0);
    expect(live.lines().filter((line) => line.includes('rail-truth:')), 'no gain was told before it was paid').to.deep.equal([]);
    await live.advance(1_500);
    // The trip: A until the workspace lets go of the screen and the turn is the player's (the basic actions on LT).
    const trail: Array<string> = [];
    // (The workspace lets go of the screen entirely: the start is not on it while the bonus actions are spent.)
    const free = (): boolean => !has('.con-start');
    for (let i = 0; i < 6 && !free(); i++) {
      trail.push(`A «${live.offered().find((o) => o.key === 'Enter')?.label ?? '-'}» (${start(live).bonusAct.stage})`);
      await live.press('Enter');
      await live.advance(1_500);
    }
    expect(free(), `the trip takes the player to the turn (${trail.join(' / ')}; bar «${live.bar()}»)`).to.equal(true);
    await live.advance(2_000);
    expect(await pressUntil(live, 'Comma', () => has('.con-quick'), 4), `LT opens the basic actions (bar «${live.bar()}»)`).to.equal(true);
    expect(await pressUntil(live, 'Enter', () => has('.con-stdp'), 3), `A on the centre opens the standard projects (bar «${live.bar()}»)`).to.equal(true);
    await live.advance(1_500);
    const sent = posts(live);
    const age = server.seatTruth(viewer).gameAge;
    expect({phase: server.seatTruth(viewer).phase, asked: server.seatTruth(viewer).waitingFor},
      'the premise: the turn is Head Start\'s — an action asked in the preludes\' phase').to.deep.equal({phase: 'preludes', asked: 'or'});
    const focused = (): string => doc().querySelector('.con-stdp__card--focused, .con-stdp__card[data-focused="1"]')?.getAttribute('data-stdp-card') ?? '';
    const read: Array<string> = [];
    // WALKS PILOT-RULE bonus-rotation
    for (let i = 0; i < 20; i++) {
      await live.press(i % 5 === 4 ? 'ArrowLeft' : 'ArrowRight');
      await live.advance(400);
      read.push(focused());
    }
    expect({stays: has('.con-stdp'), sent: posts(live) - sent, age: server.seatTruth(viewer).gameAge},
      `twenty presses read the projects (${[...new Set(read)].join(', ')}): the screen stands, nothing is sent`).to.deep.equal({stays: true, sent: 0, age});
    // …then the Power Plant, bought there: the cursor onto it, A, and the payment's own A or X until the server has it.
    const energy = live.view()?.thisPlayer.energyProduction ?? 0;
    await pressUntil(live, 'ArrowRight', () => /power ?plant/i.test(focused()), 12, 400);
    expect(focused(), 'the cursor stands on the Power Plant').to.match(/power ?plant/i);
    for (let i = 0; i < 6 && server.seatTruth(viewer).gameAge === age; i++) {
      const offered = live.offered();
      await live.press(offered.some((o) => o.key === 'Enter') ? 'Enter' : 'KeyX');
      await live.advance(1_500);
    }
    expect(server.seatTruth(viewer).gameAge, `the purchase was sent (bar «${live.bar()}»)`).to.not.equal(age);
    await live.advance(12_000);
    expect({energy: (live.view()?.thisPlayer.energyProduction ?? 0) - energy, sends: posts(live) - sent},
      'the server raised the energy production, from one answer').to.deep.equal({energy: 1, sends: 1});
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });
});
