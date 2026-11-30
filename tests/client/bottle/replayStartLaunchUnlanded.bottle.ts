/*
 * THE START's LAUNCH IS A PRESS, AND A PRESS THAT DID NOT LAND UNWINDS (the stall work of #226 – #232, gate 5 of its
 * table — `start-flow-motion`).
 *
 * «Начать партию» raises `flow: 'committing'` beside its submit: the summary is frozen under the hand-over's snapshot and
 * every button is absorbed. What let it go was the accepted answer — or a safety twenty seconds later, the only reset
 * a refusal had: `onPressUnlanded('start-tender', …)` declares the tender's unwind, never the launch's. So a refused
 * launch (a 400, a lost request, a restarting server) was a still picture with a dead pad for twenty seconds.
 *
 * EVERY FAULT OF THE WIRE, on the real client and server: where the move was NOT made the summary takes the next A at
 * once and that A launches; where the server DID make it (its answer lost, or unreadable) the truth that comes goes on
 * by itself. Nothing here is the clock's: the bound of the first four is the transport's own answer.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import type {WireFault} from './bottleNet';

const isInput = (method: string, url: string): boolean => method === 'POST' && url.includes('player/input');

describe('THE START\'s LAUNCH THAT DID NOT LAND', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  let tables = 0;

  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  const flowOf = (live: ConsoleBottle): string => live.pageModules.consoleStartState.consoleStartState.flow;
  const asked = (viewer: string): string | undefined => bottleServer().seatTruth(viewer).waitingFor;

  /** A's own word on the summary: the launch (at a table of several — the choice handed in). */
  const launchOffered = (live: ConsoleBottle): boolean => live.offered().some((o) => o.key === 'Enter' && (o.label === 'Begin the game' || o.label === 'Submit your choice'));

  /** The steps of the opening, walked by what the bar offers, to the summary at rest. */
  async function standOnTheSummary(seats = 1): Promise<{live: ConsoleBottle, viewer: string}> {
    const table = bottleServer().bootNewGame(seats, {}, `-launch${tables++}`);
    const live = await bootBottle(table);
    await live.advance(4_000);
    const start = live.pageModules.consoleStartState.consoleStartState;
    // (The summary's pane is always MOUNTED: it is asked for by the steps walked, the motion at rest and A's own word.)
    const onSummary = (): boolean =>
      start.stepIds.length > 0 && start.stepIdx >= start.stepIds.length && start.flow === 'idle' && launchOffered(live);
    for (let i = 0; i < 80 && !onSummary(); i++) {
      const offered = live.offered();
      const a = offered.find((o) => o.key === 'Enter')?.label ?? '';
      const key: BottleKey = /^(Select|Choose|Pick)$/.test(a) ? 'Enter' : offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowRight';
      await live.press(key);
      await live.advance(900);
    }
    expect(onSummary(), `the summary stands — bar «${live.bar()}»`).to.equal(true);
    await live.advance(3_000);
    expect(flowOf(live), 'at rest').to.equal('idle');
    expect(asked(table.seats[0].id), 'the server still asks the opening').to.equal('initialCards');
    return {live, viewer: table.seats[0].id};
  }

  for (const fault of ['refused', 'stale', 'network', 'error500'] as const satisfies ReadonlyArray<WireFault>) {
    it(`«${fault}»: the move was not made — the summary takes the next A at once, and that A launches the game`, async () => {
      const {live, viewer} = await standOnTheSummary();
      live.wire.faultNext(isInput, fault);
      expect(await live.press('Enter'), 'A launches').to.equal('consumed');
      expect(await live.until(() => live.wire.faulted.length === 1 && live.wire.inFlight() === 0, 5_000, 20), 'the launch took the fault').to.equal(true);
      // The transport says «not landed» in the answer's own turn; two seconds are the frames of the unwind, never a safety.
      const freed = await live.until(() => flowOf(live) === 'idle', 2_000, 20);
      expect(freed, `the launch let go with its submit — flow «${flowOf(live)}», bar «${live.bar()}»`).to.equal(true);
      expect(asked(viewer), 'nothing was made').to.equal('initialCards');
      // What the transport said of it stands over the summary: the player reads it and puts it away.
      for (let i = 0; i < 4 && !launchOffered(live); i++) {
        await live.press('Enter');
        await live.advance(600);
      }
      expect(launchOffered(live), `the summary offers the launch again — bar «${live.bar()}»`).to.equal(true);
      expect(await live.press('Enter'), 'the next A is taken').to.equal('consumed');
      expect(await live.until(() => asked(viewer) !== 'initialCards', 10_000, 50), 'and it launches the game').to.equal(true);
      await live.advance(8_000);
      expect(flowOf(live), 'the deployment goes on').to.not.equal('committing');
    });
  }

  for (const fault of ['lost', 'malformed'] as const satisfies ReadonlyArray<WireFault>) {
    it(`«${fault}»: the server MADE the move — the truth that comes goes on by itself, the launch is not asked again`, async () => {
      const {live, viewer} = await standOnTheSummary();
      live.wire.faultNext(isInput, fault);
      expect(await live.press('Enter'), 'A launches').to.equal('consumed');
      expect(await live.until(() => asked(viewer) !== 'initialCards', 5_000, 20), 'the server made the move').to.equal(true);
      const went = await live.until(() => flowOf(live) !== 'committing' && live.view()?.waitingFor?.type !== 'initialCards', 60_000, 200);
      expect(went, `the opening goes on — flow «${flowOf(live)}», the page sees «${live.view()?.waitingFor?.type}»`).to.equal(true);
      expect(live.wire.faulted.length, 'one launch, one fault').to.equal(1);
    });
  }

  it('control — the launch was TAKEN and the table is waited for: nothing unwinds, the start keeps the screen it holds', async () => {
    const {live, viewer} = await standOnTheSummary(2);
    expect(await live.press('Enter'), 'A launches').to.equal('consumed');
    expect(await live.until(() => asked(viewer) !== 'initialCards', 5_000, 20), 'the server took it').to.equal(true);
    expect(await live.until(() => flowOf(live) === 'idle', 5_000, 20), `the summary stands waiting — flow «${flowOf(live)}»`).to.equal(true);
    await live.advance(25_000);
    expect(live.pageModules.consoleStartState.consoleStartState.hold, 'the start\'s lifetime hold stands through the wait — past where its safety would have let go').to.equal(true);
    expect(live.frames()[0], 'and the start keeps the screen').to.match(/^start:/);
    expect(launchOffered(live), 'the launch is not asked again').to.equal(false);
  });
});
