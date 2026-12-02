/*
 * A REFUSED ANSWER UNDOES ITS OWN PRESS, NEVER THE FLOW AN EARLIER PRESS BEGAN (FREEZE ZERO — issue #255).
 *
 * THE FIELD — CI's autopilot, run 46565299549 on `f3ff215547`, a real browser, storm game 175065: a card's action that
 * pays «all your colony bonuses» was taken and ACCEPTED. Its payout drew a card, the card was taken, the hand opened
 * inside the card actions for the discard, and the discard's submit got a 503. Two and a half seconds later the hand
 * was gone, the card actions offered «Подтвердить выполнение» for an action already made (the press sends nothing:
 * «SelectCard not found in waitingFor tree»), the server still asked the discard, and the wait graph filed
 * `dead-end/announce:task:card`.
 *
 * Everything here is the player's keys on the fixture of `replayPayoutStageAfterDiscard` (Habitat Science, two pairs on
 * Pluto). Only the wire is ours: one fault on one submit.
 *
 *  · THE CONTROL: the fault takes the ACTION's own press. That press did not land, so its payout must be undone.
 *  · THE CLASS: the fault takes the DISCARD's answer, by every way the wire leaves the move unmade. The action's press
 *    landed long ago. The very same question must stand where it stood, be answerable, and the payout go on to its end.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {armFault} from './monkeyWalk';
import type {WireFault} from './bottleNet';

const CARD = 'Habitat Science';
/** The transport gives a request the server never answers up after its minute (`submitMachine.SUBMIT_NO_RESPONSE_MS`). */
const SILENCE_MS = 61_000;
/** Past everything that judges a standing screen: the graph's dead end, the leak detector, the plate's lease. */
const JUDGED_MS = 20_000;

describe('A REFUSED ANSWER in the middle of a flow — Habitat Science\'s payout, its discard refused', function() {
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
  const payout = (live: ConsoleBottle) => live.pageModules.colonyBonusPayout.colonyBonusPayout;
  const handStep = (): boolean => has('.con-hand.con-hand--embedded');
  const paint = (place: number): string =>
    doc().querySelector(`.con-reveal [data-settlement-place="${place}"]`)?.getAttribute('data-settlement-paint') ?? '';
  const asks = (live: ConsoleBottle) => bottleServer().seatTruth(live.seatId);
  /** The page's own word about an answer it could not read: the fault's, and it HAS to be said. */
  const unreadable = (live: ConsoleBottle): number =>
    live.liveness().defects.filter((defect) => defect.cls === 'error/page-error' && /caught by the submit/.test(defect.text)).length;
  const filed = (live: ConsoleBottle): Array<string> =>
    live.liveness().defects.filter((defect) => defect.cls !== 'transport/server-silent' &&
      !(defect.cls === 'error/page-error' && /caught by the submit/.test(defect.text))).map((defect) => defect.cls);
  const told = (live: ConsoleBottle): string =>
    `frames [${live.frames().join(' > ')}] payout «${payout(live).sourceCard}» row «${payout(live).active}» hand ${handStep()} ` +
    `claim ${claim(live).host}/${claim(live).stage} asks ${asks(live).waitingFor}#${asks(live).promptId} bar «${live.bar().slice(0, 90)}»`;

  async function press(live: ConsoleBottle, key: BottleKey, ms: number): Promise<void> {
    await live.press(key);
    await live.advance(ms);
  }

  /** Press until `done` — only while it is not: the same key never lands on what it opened. */
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, what: string, tries = 8): Promise<void> {
    for (let i = 0; i < tries && !done(); i++) {
      await press(live, key, 1_200);
    }
    expect(done(), `${what} · ${told(live)}`).to.equal(true);
  }

  /** The card actions, the card's set-up open, the cursor on its commit: one press makes the action. */
  async function standAtTheCommit(): Promise<ConsoleBottle> {
    const live = await bootBottle(await bottleServer().bootFixture('habitat-science-pluto2'));
    await live.advance(4_000);
    await press(live, 'Period', 800);
    await press(live, 'ArrowUp', 1_500);
    expect(has('.con-cardactions'), `the card actions open · ${told(live)}`).to.equal(true);
    await pressUntil(live, 'ArrowDown', () => doc().querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') === CARD,
      `the cursor reaches ${CARD}`);
    await pressUntil(live, 'Enter', () => has('.con-cardactions__stagewrap .con-composer--stage'), 'the action opens');
    await pressUntil(live, 'ArrowDown', () => has('.con-cardactions .con-composer__cta--focused'), 'the cursor reaches the commit');
    return live;
  }

  /** The commit, the first pair's card taken: the hand stands as the payout's discard step. */
  async function firstPairToItsDiscard(live: ConsoleBottle): Promise<void> {
    await press(live, 'Enter', 1_000);
    expect(await live.until(() => paint(1) === 'open' && claim(live).arrivalDone, 60_000, 100),
      `the first card is open and can be taken · ${told(live)}`).to.equal(true);
    await press(live, 'Enter', 1_000);
    expect(await live.until(handStep, 30_000, 100), `the take opens the hand · ${told(live)}`).to.equal(true);
    await live.advance(2_000);
  }

  /** From the first pair's discard made: the second pair and the payout's own end. */
  async function payoutGoesOnToItsEnd(live: ConsoleBottle): Promise<void> {
    expect(await live.until(() => paint(2) === 'open' && claim(live).arrivalDone, 60_000, 100),
      `the second card is open and can be taken · ${told(live)}`).to.equal(true);
    await live.advance(1_000);
    await press(live, 'Enter', 1_000);
    expect(await live.until(handStep, 30_000, 100), `the second take opens the hand · ${told(live)}`).to.equal(true);
    await live.advance(2_000);
    await press(live, 'Enter', 1_000);
    expect(await live.until(() => !handStep(), 30_000, 100), `the second discard is made · ${told(live)}`).to.equal(true);
    expect(await live.until(() => claim(live).sourceCard === '' && live.frames().length === 0, 60_000, 100),
      `the payout ends · ${told(live)}`).to.equal(true);
  }

  /** The alert is what the pad answers: A closes it, and the player waits for their screen. */
  async function closeTheAlert(live: ConsoleBottle, fault: WireFault, judgedMs = JUDGED_MS): Promise<void> {
    if (fault === 'silent') {
      await live.advance(SILENCE_MS);
    }
    expect(live.wire.faulted.map((f) => f.fault), 'the submit took the fault').to.deep.equal([fault]);
    expect(live.bar(), `the alert is what the pad answers · ${told(live)}`).to.match(/OK/);
    await live.press('Enter');
    await live.advance(judgedMs);
    expect(live.wire.inFlight(), 'nothing is on the wire').to.equal(0);
  }

  const UNMADE: ReadonlyArray<WireFault> = ['error500', 'network', 'refused', 'stale', 'silent'];

  for (const fault of UNMADE) {
    it(`CONTROL — the ACTION's own press did not land (${fault}): its payout is undone, and the action can be made again`, async () => {
      const live = await standAtTheCommit();
      const asked = asks(live).promptId;
      armFault(live, fault, 'submit');
      await press(live, 'Enter', 1_400);
      await closeTheAlert(live, fault);
      expect(asks(live).promptId, 'the move was not made: the server asks the very same question').to.equal(asked);
      expect(payout(live).sourceCard, `no payout stands for a press that did not land · ${told(live)}`).to.equal('');
      expect(filed(live), `nothing is filed · ${told(live)}`).to.deep.equal([]);

      // …and the same action, made again on a quiet wire, pays to its end.
      await pressUntil(live, 'Enter', () => has('.con-cardactions__stagewrap .con-composer--stage'), 'the action stands open');
      await pressUntil(live, 'ArrowDown', () => has('.con-cardactions .con-composer__cta--focused'), 'the cursor reaches the commit');
      await firstPairToItsDiscard(live);
      await press(live, 'Enter', 1_000);
      expect(await live.until(() => !handStep(), 30_000, 100), `the first discard is made · ${told(live)}`).to.equal(true);
      await payoutGoesOnToItsEnd(live);
    });
  }

  for (const fault of UNMADE) {
    it(`THE CLASS — the DISCARD's answer did not land (${fault}): the same question stands in its hand, is answered, and the payout goes on`, async () => {
      const live = await standAtTheCommit();
      await firstPairToItsDiscard(live);
      const asked = asks(live).promptId;
      expect(payout(live).sourceCard, `the payout of the landed press stands · ${told(live)}`).to.equal(CARD);

      armFault(live, fault, 'submit');
      await press(live, 'Enter', 1_000);
      await closeTheAlert(live, fault);
      expect(asks(live).promptId, 'the discard was not made: the server asks the very same question').to.equal(asked);

      // What the player has: the discard where it stood, inside the flow that asked it — and no verb of a made action.
      expect({hand: handStep(), payout: payout(live).sourceCard, filed: filed(live), standing: live.liveness().standing},
        `the same question stands in its own step · ${told(live)}`)
        .to.deep.equal({hand: true, payout: CARD, filed: [], standing: []});

      // …and it is answered: the server moves on, the second pair comes, the payout ends by itself.
      await pressUntil(live, 'Enter', () => asks(live).promptId !== asked, 'the discard is made on a quiet wire', 4);
      expect(await live.until(() => !handStep(), 30_000, 100), `the hand lets go · ${told(live)}`).to.equal(true);
      await payoutGoesOnToItsEnd(live);
      expect({filed: filed(live), rebuilds: live.rebuildsAsked()}, `nothing is filed, nothing is rebuilt · ${told(live)}`)
        .to.deep.equal({filed: [], rebuilds: 0});
    });
  }

  // The move WAS made and its answer never came, or could not be read: the page catches up by its own re-fetch.
  for (const fault of ['lost', 'malformed'] as const) {
    it(`…and the discard that WAS made, its answer ${fault}: the payout goes on from the server's truth`, async () => {
      const live = await standAtTheCommit();
      await firstPairToItsDiscard(live);
      const asked = asks(live).promptId;
      armFault(live, fault, 'submit');
      await press(live, 'Enter', 1_000);
      if (fault === 'lost') {
        await live.advance(SILENCE_MS);
      }
      expect(live.wire.faulted.map((f) => f.fault), 'the submit took the fault').to.deep.equal([fault]);
      expect(asks(live).promptId, 'the discard was made: the server asks another question').to.not.equal(asked);
      expect(live.bar(), `the alert is what the pad answers · ${told(live)}`).to.match(/OK/);
      await live.press('Enter');
      await payoutGoesOnToItsEnd(live);
      expect({filed: filed(live), unreadable: unreadable(live), rebuilds: live.rebuildsAsked()}, `nothing else is filed, nothing is rebuilt · ${told(live)}`)
        .to.deep.equal({filed: [], unreadable: fault === 'malformed' ? 1 : 0, rebuilds: 0});
    });
  }
});
