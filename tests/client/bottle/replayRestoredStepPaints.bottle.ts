/*
 * A STEP THAT COMES BACK FROM THE PARK IS PAINTED — however soon it comes back (FREEZE ZERO — issues #110 and #134).
 *
 * THE FIELD — CI's autopilot, run 46565299549 (bottle game 175043), one event under two issues: «Sponsoring Nation» was
 * played from the hand, its two delegates asked their vote as a step INSIDE the hand (`hand ⊃ parliament`), and the
 * player pressed the source, B and A. The stack was in the park for 200 ms. It came back with both frames, the one
 * function named the Parliament as the question's owner — and only the hand was on the screen. The leak detector filed
 * a stranded prompt; the one-owner law filed its only MISS of the run.
 *
 * Here the same card on its own fixture, by the player's keys. Only the time between B and A, and whether the source was
 * looked at first, differ. In each of them the vote must be on the screen again, inside the hand, and be answered.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const CARD = 'Sponsoring Nation';
/** Past everything that judges a standing screen. */
const JUDGED_MS = 12_000;

describe('A STEP THAT COMES BACK FROM THE PARK IS PAINTED — the vote inside the hand', function() {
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
  const voteInside = (): boolean => has('.con-hand .con-parl--embedded [data-parl-vote-door="card"]');
  const asks = (live: ConsoleBottle) => bottleServer().seatTruth(live.seatId);
  const slots = (live: ConsoleBottle): string =>
    live.pageModules.consoleWorkspaceStack.workspaceStackState.frames.map((frame) => `${frame.kind}«${frame.slot}»`).join(' > ');
  const told = (live: ConsoleBottle): string =>
    `frames [${live.frames().join(' > ')}] slots ${slots(live)} · the hand ${has('.con-hand')} its stage ${has('.con-hand [data-embed-slot="hand-play"]')} ` +
    `· the Parliament ${has('.con-parl')} inside ${voteInside()} · asks ${asks(live).waitingFor}#${asks(live).promptId} bar «${live.bar().slice(0, 90)}» ` +
    `· ${live.pageModules.consoleWorkspaceStack.workspaceVerbTrail().slice(-700)}`;

  async function press(live: ConsoleBottle, key: BottleKey, ms: number): Promise<void> {
    await live.press(key);
    await live.advance(ms);
  }

  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, what: string, tries = 10): Promise<void> {
    for (let i = 0; i < tries && !done(); i++) {
      await press(live, key, 1_200);
    }
    expect(done(), `${what} · ${told(live)}`).to.equal(true);
  }

  /** The card played from the hand: its vote stands as a step inside it. */
  async function standInTheVote(): Promise<ConsoleBottle> {
    const live = await bootBottle(await bottleServer().bootFixture('sponsoring-nation'));
    await live.advance(4_000);
    await press(live, 'Period', 1_000);
    await press(live, 'Enter', 2_500);
    expect(has('.con-hand'), `the hand opens · ${told(live)}`).to.equal(true);
    await pressUntil(live, 'ArrowRight', () => doc().querySelector('.con-hand__slot--selected[data-zoom-slot]')?.getAttribute('data-zoom-slot') === CARD,
      `the cursor reaches ${CARD}`, 12);
    await pressUntil(live, 'Enter', () => has('.con-composer--play'), 'the composer opens', 3);
    await live.press('Enter');
    expect(await live.until(voteInside, 60_000, 100), `the vote stands inside the hand · ${told(live)}`).to.equal(true);
    await live.advance(2_500);
    return live;
  }

  async function answered(live: ConsoleBottle, asked: number | undefined): Promise<void> {
    await live.advance(JUDGED_MS);
    expect(asks(live).promptId, 'the server asks the very same question').to.equal(asked);
    expect({
      inside: voteInside(), frames: live.frames(),
      filed: live.liveness().defects.map((defect) => defect.cls), standing: live.liveness().standing,
    }, `the vote that came back is on the screen, and serves · ${told(live)}`)
      .to.deep.equal({inside: true, frames: ['hand:committed', 'parliament:committed'], filed: [], standing: []});
    await pressUntil(live, 'Enter', () => asks(live).promptId !== asked, 'the vote is cast', 6);
  }

  for (const look of [false, true]) {
    for (const ms of [3_000, 1_000, 200, 60, 20]) {
      it(`${look ? 'the source was looked at, then ' : ''}B, and A ${ms} ms later${ms >= 3_000 ? ' — the CONTROL: the step\'s leave is over' : ''}`, async () => {
        const live = await standInTheVote();
        const asked = asks(live).promptId;
        if (look) {
          await press(live, 'KeyV', 1_450);
        }
        await live.press('Escape');
        if (look && live.frames().length > 0) {
          // (The look was open over the step: the first B closed it, and the next one puts the step away.)
          await live.advance(600);
          await live.press('Escape');
        }
        expect(live.frames(), `B put it away · ${told(live)}`).to.deep.equal([]);
        await live.advance(ms);
        await live.press('Enter');
        await answered(live, asked);
      });
    }
  }
});
