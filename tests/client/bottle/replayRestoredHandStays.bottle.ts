/*
 * AN EPISODE OF THE HAND TAKES DOWN ONLY THE HAND IT WAS PLAYED FOR (FREEZE ZERO — issue #252).
 *
 * THE FIELD — CI's autopilot, run 46565299549 (bottle game 175017), five times in one game: the Reds' discard stood in
 * the hand inside «Действия карт». The player came back to it (A on the board's plate), pressed B 250 ms later, while
 * the cards were still flying out of the dock, and A again half a second after that. The flight turned home by B ended
 * THEN — and its own ending («the hand goes away») took down the hand that had just come back. «Действия карт» stood on
 * its set-up, the server still asked the discard, and the mandatory gate said that the loan of `handSelect` was
 * returned: no home of the question stood anywhere.
 *
 * Here the same road on the fixture of the payout (Habitat Science, Pluto's discard in the hand of «Действия карт»),
 * by the player's keys. What differs between the tests is only the time between B and A:
 *  · THE CONTROL: A comes after the flight home has ended (the hand comes back over a dock at rest);
 *  · THE CLASS: A comes while the flight is still going home, at several moments of it.
 * In each of them the question must stand in its hand, the album open, and be answered by the next press.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const CARD = 'Habitat Science';
/** Past everything that judges a standing screen. */
const JUDGED_MS = 12_000;

describe('THE HAND COMES BACK while its last flight goes home — it stays, and serves its question', function() {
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
  const claim = (live: ConsoleBottle) => live.pageModules.consoleWorkspaceOutcome.workspaceOutcomeState;
  const reveal = (live: ConsoleBottle) => live.pageModules.handRevealState.handRevealState;
  const handStep = (): boolean => has('.con-hand.con-hand--embedded');
  const paint = (place: number): string =>
    doc().querySelector(`.con-reveal [data-settlement-place="${place}"]`)?.getAttribute('data-settlement-paint') ?? '';
  const asks = (live: ConsoleBottle) => bottleServer().seatTruth(live.seatId);
  const told = (live: ConsoleBottle): string =>
    `frames [${live.frames().join(' > ')}] hand ${handStep()} flight «${reveal(live).phase}» slots held ${reveal(live).holdSlots} ` +
    `asks ${asks(live).waitingFor}#${asks(live).promptId} bar «${live.bar().slice(0, 90)}» · ${live.pageModules.consoleWorkspaceStack.workspaceVerbTrail().slice(-900)}`;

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

  /** The payout's first discard: the hand stands in «Действия карт», its album open, its question the server's. */
  async function standInTheDiscard(): Promise<ConsoleBottle> {
    const live = await bootBottle(await bottleServer().bootFixture('habitat-science-pluto2'));
    await live.advance(4_000);
    await press(live, 'Period', 800);
    await press(live, 'ArrowUp', 1_500);
    expect(has('.con-cardactions'), `the card actions open · ${told(live)}`).to.equal(true);
    await pressUntil(live, 'ArrowDown', () => doc().querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') === CARD,
      `the cursor reaches ${CARD}`);
    await pressUntil(live, 'Enter', () => has('.con-cardactions__stagewrap .con-composer--stage'), 'the action opens');
    await pressUntil(live, 'ArrowDown', () => has('.con-cardactions .con-composer__cta--focused'), 'the cursor reaches the commit');
    await press(live, 'Enter', 1_000);
    expect(await live.until(() => paint(1) === 'open' && claim(live).arrivalDone, 60_000, 100),
      `the first card is open and can be taken · ${told(live)}`).to.equal(true);
    await press(live, 'Enter', 1_000);
    expect(await live.until(() => handStep() && reveal(live).phase === 'open', 30_000, 100), `the take opens the hand · ${told(live)}`).to.equal(true);
    await live.advance(1_500);
    return live;
  }

  /** B puts the hand away and A brings it back; the next B lands `flownMs` after that A, while its cards fly out. */
  async function backToTheOpening(live: ConsoleBottle, flownMs: number): Promise<void> {
    await press(live, 'Escape', 2_500);
    expect({hand: handStep(), flight: reveal(live).phase}, `B put it away, the cards are home · ${told(live)}`).to.deep.equal({hand: false, flight: 'docked'});
    await live.press('Enter');
    await live.advance(flownMs);
    expect({hand: handStep(), flight: reveal(live).phase}, `A brought it back, its cards fly out · ${told(live)}`).to.deep.equal({hand: true, flight: 'opening'});
    expect(reveal(live).phase, `B lands while they still fly · ${told(live)}`).to.equal('opening');
    await live.press('Escape');
    expect(live.frames(), `B put it away · ${told(live)}`).to.deep.equal([]);
  }

  async function served(live: ConsoleBottle, asked: number | undefined): Promise<void> {
    await live.advance(JUDGED_MS);
    expect(asks(live).promptId, 'the server asks the very same question').to.equal(asked);
    expect({
      hand: handStep(), flight: reveal(live).phase, held: reveal(live).holdSlots,
      filed: live.liveness().defects.map((defect) => defect.cls), standing: live.liveness().standing,
    }, `the hand that came back stands with its album, and serves · ${told(live)}`)
      .to.deep.equal({hand: true, flight: 'open', held: false, filed: [], standing: []});
    await pressUntil(live, 'Enter', () => asks(live).promptId !== asked, 'the discard is made', 4);
  }

  it('CONTROL — A comes after the flight home has ended', async () => {
    const live = await standInTheDiscard();
    const asked = asks(live).promptId;
    await backToTheOpening(live, 340);
    await live.advance(3_000);
    expect(reveal(live).phase, `the flight has ended · ${told(live)}`).to.equal('docked');
    await live.press('Enter');
    await served(live, asked);
  });

  // (The first pair is the field's, word for word: A, B 340 ms later, A 251 ms after that.)
  for (const [flown, ms] of [[340, 251], [340, 120], [340, 20], [520, 400], [520, 60]] as const) {
    it(`THE CLASS — B ${flown} ms after the hand came back, A ${ms} ms after B, while the flight still goes home`, async () => {
      const live = await standInTheDiscard();
      const asked = asks(live).promptId;
      await backToTheOpening(live, flown);
      await live.advance(ms);
      const flight = reveal(live).phase;
      await live.press('Enter');
      // (The state the test is about: if the flight had already ended, this would be the control again.)
      expect(flight, `A lands on a flight still going home · ${told(live)}`).to.equal('closing');
      // THE CARDS TURN ROUND WHERE THEY ARE — never home first and an album out of nowhere after.
      await live.advance(20);
      expect({hand: handStep(), flight: reveal(live).phase}, `the flight goes out again, from where it is · ${told(live)}`)
        .to.deep.equal({hand: true, flight: 'opening'});
      await served(live, asked);
    });
  }

  /**
   * AT THE STACK'S OWN VERBS. The player's keys have no road on which a flight goes home past a hand that has come back:
   * the hand that comes back turns it round. One that comes back with its album put aside does not (nothing of it is to
   * be shown), and the flight ends at home as it began — over a hand that is not its own. No keys found bring a hand back
   * that way in half a second, so the stack is asked directly, on the real shell.
   */
  it('a hand that comes back with its album put aside turns no flight, and the flight that ends at home leaves it standing', async () => {
    const live = await standInTheDiscard();
    await backToTheOpening(live, 340);
    await live.advance(60);
    const stack = live.pageModules.consoleWorkspaceStack;
    expect(reveal(live).phase, `the flight goes home · ${told(live)}`).to.equal('closing');
    stack.restoreWorkspaceStack();
    stack.setWorkspaceFramePhase('hand', 'configure'); // (its stage stands over the shelf: `handAlbumParked`)
    const back = stack.workspaceFrameStand('hand');
    await live.advance(20);
    expect({flight: reveal(live).phase, stand: stack.workspaceFrameStand('hand')}, `back, and nothing turned the flight · ${told(live)}`)
      .to.deep.equal({flight: 'closing', stand: back});
    expect(await live.until(() => reveal(live).phase !== 'closing', 5_000, 20), `the flight ends · ${told(live)}`).to.equal(true);
    await live.advance(500);
    expect({frames: live.frames().map((frame) => frame.replace(/:.*/, '')), stand: stack.workspaceFrameStand('hand')},
      `the hand that came back is the one that stands · ${told(live)}`).to.deep.equal({frames: ['card-actions', 'hand'], stand: back});
  });
});
