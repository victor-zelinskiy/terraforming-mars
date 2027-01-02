/*
 * THE HAND COMES BACK WHILE ITS LAST FLIGHT GOES HOME — on the field's own question (FREEZE ZERO — issue #252).
 *
 * THE FIELD — CI's autopilot, run 46565299549, bottle game 175017: five times in one game the mandatory gate said that
 * the loan of `handSelect` was returned with no home of its question standing anywhere. The question was the Reds'
 * discard, a hand step inside «Действия карт».
 *
 * `replayRestoredHandStays` holds the law on Pluto's discard, where main leaves an album open with no hand under it.
 * This is the field's question, by the player's keys on the fixture of the Reds' own specs; what differs between the
 * rows is only the time between B and A, as there.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** Past everything that judges a standing screen. */
const JUDGED_MS = 12_000;
/** The flight home is long over. */
const HOME_MS = 3_000;

describe('THE HAND COMES BACK while its last flight goes home — the Reds\' discard, the field\'s own question', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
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
  const reveal = (live: ConsoleBottle) => live.pageModules.handRevealState.handRevealState;
  const handStep = (): boolean => has('.con-hand.con-hand--embedded');
  const asks = (live: ConsoleBottle) => bottleServer().seatTruth(live.seatId);
  const tile = (): string => doc().querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-party') ?? '';
  const told = (live: ConsoleBottle): string =>
    `frames [${live.frames().join(' > ')}] tile «${tile()}» hand ${handStep()} flight «${reveal(live).phase}» asks ${asks(live).waitingFor}#${asks(live).promptId} ` +
    `bar «${live.bar().slice(0, 90)}» · ${live.pageModules.consoleWorkspaceStack.workspaceVerbTrail().slice(-900)}`;

  async function press(live: ConsoleBottle, key: BottleKey, ms: number): Promise<void> {
    await live.press(key);
    await live.advance(ms);
  }

  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, what: string, tries = 8): Promise<void> {
    for (let i = 0; i < tries && !done(); i++) {
      await press(live, key, 1_200);
    }
    expect(done(), `${what} · ${told(live)}`).to.equal(true);
  }

  /** The Reds' action made, its cards taken: the hand stands in «Действия карт» with the discard it owes. */
  async function standInTheDiscard(): Promise<ConsoleBottle> {
    const live = await bootBottle(await bottleServer().bootFixture('parliament-actions'));
    await live.advance(4_000);
    await press(live, 'Period', 800);
    await press(live, 'ArrowUp', 1_500);
    expect(has('.con-cardactions'), `the card actions open · ${told(live)}`).to.equal(true);
    // (Every direction in turn until the cursor stands on the tile: the bottle has no geometry to aim by.)
    for (const key of ['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowDown', 'ArrowRight'] as const) {
      for (let i = 0; i < 12 && tile() !== 'Reds'; i++) {
        await press(live, key, 300);
      }
    }
    expect(tile(), `the cursor reaches the Reds · ${told(live)}`).to.equal('Reds');
    await pressUntil(live, 'Enter', () => has('.con-composer[data-composer-source="party:Reds"]'), 'the Reds\' composer opens', 3);
    await pressUntil(live, 'Enter', () => asks(live).waitingFor === 'card', 'the action draws', 3);
    await pressUntil(live, 'Enter', () => handStep() && reveal(live).phase === 'open', 'the cards are taken, and the hand opens for the discard', 12);
    await live.advance(1_500);
    return live;
  }

  /**
   * B puts the hand away and A brings it back; the next B lands `flownMs` after that A, while its cards fly out. (The
   * draw's own notices take B first, one press each — the console's law: the first B here is pressed until the hand
   * leaves, and every later one is the hand's.)
   */
  async function backToTheOpening(live: ConsoleBottle, flownMs: number): Promise<void> {
    await pressUntil(live, 'Escape', () => live.frames().length === 0, 'B puts the hand away', 12);
    await live.advance(2_500);
    expect({hand: handStep(), flight: reveal(live).phase}, `the cards are home · ${told(live)}`).to.deep.equal({hand: false, flight: 'docked'});
    await live.press('Enter');
    await live.advance(flownMs);
    expect({hand: handStep(), flight: reveal(live).phase}, `A brought it back, its cards fly out · ${told(live)}`).to.deep.equal({hand: true, flight: 'opening'});
    await live.press('Escape');
    expect(live.frames(), `B put it away · ${told(live)}`).to.deep.equal([]);
  }

  /**
   * …AND THE OTHER WAY ROUND: the hand is taken away by another door while its cards still fly OUT. The discard is
   * answered elsewhere, and the page learns it (its poll, held until then) in the middle of the flight: the step leaves
   * with its question, and its cards go home — never an album with no hand under it.
   */
  it('its question is answered ELSEWHERE while its cards fly out: the hand leaves, and they go home', async () => {
    const live = await standInTheDiscard();
    const asked = asks(live).promptId;
    await pressUntil(live, 'Escape', () => live.frames().length === 0, 'B puts the hand away', 12);
    await live.advance(2_500);
    const wf = live.view()?.waitingFor;
    expect(wf?.type, `the discard is asked · ${told(live)}`).to.equal('card');
    const release = live.wire.hold((_method, url) => url.startsWith('/api/waitingfor'));
    if (wf?.type === 'card') {
      await bottleServer().answerAs(live.seatId, {type: 'card', cards: wf.cards.slice(0, wf.min).map((card) => card.name)});
    }
    expect(asks(live).promptId, 'it is answered on the server, and the page does not know it').to.not.equal(asked);
    await live.advance(1_500);
    await live.press('Enter');
    await live.advance(200);
    expect({hand: handStep(), flight: reveal(live).phase}, `A brought it back, its cards fly out · ${told(live)}`).to.deep.equal({hand: true, flight: 'opening'});
    release();
    const trail: Array<string> = [];
    expect(await live.until(() => {
      trail.push(reveal(live).phase);
      return !handStep();
    }, 5_000, 20), `the page learns it, and the step leaves · ${told(live)}`).to.equal(true);
    expect(trail[trail.length - 2], `it left in the middle of the flight: ${[...new Set(trail)].join(' → ')} · ${told(live)}`).to.equal('opening');
    await live.advance(JUDGED_MS);
    expect({
      frames: live.frames(), hand: handStep(), flight: reveal(live).phase, held: reveal(live).holdSlots,
      filed: live.liveness().defects.map((defect) => defect.cls), standing: live.liveness().standing,
    }, `its cards are home · ${told(live)}`).to.deep.equal({frames: [], hand: false, flight: 'docked', held: false, filed: [], standing: []});
  });

  /**
   * …AND WHILE THE HAND STANDS (#602, the census's seed 5007004): the step left with its question, and the workspace took the view it learnt that from for the one
   * BEFORE the answer. It waited for a next view under «Card actions» with no name on it and nothing to press but B. The answer has come: the flow is over.
   */
  for (const road of ['the action\'s own', 'the plate\'s, on a page opened anew'] as const) {
    it(`its question is answered ELSEWHERE while the hand stands (${road} way in): the workspace leaves with the step, its line whole to the end`, async () => {
      let live = await standInTheDiscard();
      if (road !== 'the action\'s own') {
        live = await live.reload();
        await live.advance(6_000);
        await pressUntil(live, 'Enter', () => handStep() && reveal(live).phase === 'open', 'A on the plate brings the discard back');
        await live.advance(1_500);
      }
      const wf = live.view()?.waitingFor;
      expect(wf?.type, `the discard is asked · ${told(live)}`).to.equal('card');
      const subject = (): string => [...doc().querySelectorAll('.con-cardactions .con-wshead__subject')].at(-1)?.textContent?.trim() ?? '';
      expect(subject(), `premise: the line names the party · ${told(live)}`).to.not.equal('');
      if (wf?.type === 'card') {
        await bottleServer().answerAs(live.seatId, {type: 'card', cards: wf.cards.slice(0, wf.min).map((card) => card.name)});
      }
      expect(await live.until(() => !handStep(), 25_000, 50), `the page learns it, and the step leaves · ${told(live)}`).to.equal(true);
      expect(await live.until(() => live.frames().length === 0, 4_000, 50), `the workspace leaves with it · ${told(live)}`).to.equal(true);
      await live.advance(JUDGED_MS);
      expect({frames: live.frames(), filed: live.liveness().defects.map((defect) => defect.cls), standing: live.liveness().standing}, told(live))
        .to.deep.equal({frames: [], filed: [], standing: []});
    });
  }

  // (The field's own pair first: A, B 340 ms later, A 251 ms after that.)
  for (const [flown, ms] of [[340, HOME_MS], [340, 251], [340, 120], [340, 20], [520, 400], [520, 60]] as const) {
    it(ms === HOME_MS ? 'CONTROL — A comes after the flight home has ended' :
      `THE CLASS — B ${flown} ms after the hand came back, A ${ms} ms after B, while the flight still goes home`, async () => {
      const live = await standInTheDiscard();
      const asked = asks(live).promptId;
      await backToTheOpening(live, flown);
      await live.advance(ms);
      const flight = reveal(live).phase;
      await live.press('Enter');
      // (The state the row is about: with the flight already over, it would be the control again.)
      expect(flight, `where the flight was when A came · ${told(live)}`).to.equal(ms === HOME_MS ? 'docked' : 'closing');
      if (ms !== HOME_MS) {
        // THE CARDS TURN ROUND WHERE THEY ARE — never home first and an album out of nowhere after.
        await live.advance(20);
        expect({hand: handStep(), flight: reveal(live).phase}, `the flight goes out again, from where it is · ${told(live)}`)
          .to.deep.equal({hand: true, flight: 'opening'});
      }
      await live.advance(JUDGED_MS);
      expect({
        asked: asks(live).promptId, hand: handStep(), flight: reveal(live).phase,
        filed: live.liveness().defects.map((defect) => defect.cls), standing: live.liveness().standing,
      }, `the hand that came back stands with its album, and serves · ${told(live)}`)
        .to.deep.equal({asked, hand: true, flight: 'open', filed: [], standing: []});
    });
  }
});
