/*
 * THE MARKER OF A TRADED COLONY WALKS ON A STAGE THE PLAYER SEES (FREEZE ZERO, stage 8 — the first E2E over the colony
 * trade's stories, 2026-12-25: `story/untold/scale:colony-track-glide/not-measured`, five tests, each on every attempt).
 *
 * The marker steps twice in a trade, and each step had a scene take its track away:
 *  · FORWARD, before the reward is read (the Unity action, Trading Colony) — the payout's cards were in the answer, and the
 *    stage handed its working area to them in the very flush of the claim: «is the marker on its way?» asked only whether
 *    the step had BEGUN, and it begins a moment after the claim that owes it;
 *  · HOME, after everything is paid (the Redux Venus's delegates) — the vote stands over the receded stage, its answer
 *    commits the reset, and the marker set out under the vote's own cubes: nobody had said the stage was away.
 * In both the wait for a standing track ran out and the marker stood at its new cell at once.
 *
 * The bottle has no pixels: the replay reads the stage's own poses (`--handing`, `--receded`) at every look of the walk.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

type Look = {at: number, leg: string, pose: string};

describe('replay · the marker of a traded colony walks on a stage the player sees', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  const frames = (live: ConsoleBottle): string => live.frames().join('>');
  const state = (live: ConsoleBottle): string => `${frames(live)} · bar «${live.bar()}»`;
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 6): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(1_000);
    }
    return done();
  }
  /** Time goes by, and at every look the marker's leg on its way is read against the pose of its stage. */
  function watch(live: ConsoleBottle): {looks: Array<Look>, until(done: () => boolean, maxMs: number): Promise<boolean>} {
    const looks: Array<Look> = [];
    let at = 0;
    const look = (): void => {
      const trade = live.pageModules.consoleColonyTrade.colonyTradeState;
      if (!trade.active || (trade.phase !== 'advance' && trade.phase !== 'glide')) {
        return;
      }
      const stage = doc().querySelector('.con-colfocus');
      const away = ['--receded', '--handing', '--carding'].filter((pose) => stage?.classList.contains(`con-colfocus${pose}`));
      looks.push({at, leg: trade.glideKind, pose: stage === null ? 'no stage' : away.join(' ')});
    };
    return {
      looks,
      until: async (done, maxMs) => {
        for (let spent = 0; spent < maxMs && !done(); spent += 50, at += 50) {
          await live.advance(50);
          look();
        }
        return done();
      },
    };
  }
  const onTile = (colony: string): boolean => has(`.con-coltile--focused[data-test="con-colony-${colony}"]`);
  /** The opening's last presses: the bare board, the player's own moment, the quick wheel. */
  async function toTheWheel(live: ConsoleBottle): Promise<void> {
    const onBoard = (): boolean => live.frames().length === 0 && live.offered().some((o) => o.key === 'Period');
    for (let i = 0; i < 60 && !onBoard(); i++) {
      if (onTile('Venus Redux') && live.view()?.waitingFor?.type === 'colony') {
        await live.press('ArrowRight'); // the solo table's «remove a colony»: any but the one this replay is about
      } else if (live.offered().some((o) => o.key === 'Enter')) {
        await live.press('Enter');
      }
      await live.advance(1_000);
    }
    expect(onBoard(), `the board is the player's (${state(live)})`).to.equal(true);
    expect(await pressUntil(live, 'Period', () => has('.con-quick'), 4), `RT opens the quick wheel (${state(live)})`).to.equal(true);
  }
  /** The cursor walks the given road until it stands where it should. */
  async function walkTo(live: ConsoleBottle, there: () => boolean, road: ReadonlyArray<BottleKey>, what: string): Promise<void> {
    const passed: Array<string> = [];
    for (const key of road) {
      if (there()) {
        break;
      }
      await live.press(key);
      await live.advance(400);
      const at = doc().querySelector('.con-coltile--focused, .con-cardactions__tile--focused');
      passed.push(at?.getAttribute('data-test') ?? at?.getAttribute('data-action-party') ?? at?.getAttribute('data-action-card') ?? '-');
    }
    expect(there(), `the cursor stands on ${what} (${passed.join(' · ')} | of ${[...doc().querySelectorAll('.con-coltile, .con-cardactions__tile')].map((el) => el.getAttribute('data-test') ?? el.getAttribute('data-action-party') ?? el.getAttribute('data-action-card')).join(', ')} | ${state(live)})`).to.equal(true);
  }
  const ROUND: ReadonlyArray<BottleKey> = ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowUp', 'ArrowUp'];
  /** The colonies stand: the cursor walks to Venus, its stage opens, every row is answered, X confirms — the trade is sent. */
  async function tradeOnVenus(live: ConsoleBottle, seen: ReturnType<typeof watch>): Promise<void> {
    await live.advance(1_500);
    await walkTo(live, () => onTile('Venus Redux'), ROUND, 'Venus');
    const age = bottleServer().seatTruth(live.seatId).gameAge;
    const sent = (): boolean => bottleServer().seatTruth(live.seatId).gameAge !== age;
    for (let i = 0; i < 30 && !sent(); i++) {
      const offered = live.offered();
      if (offered.some((o) => o.key === 'KeyX' && /Confirm trade/i.test(o.label))) {
        await live.press('KeyX');
        break;
      }
      await live.press(offered.some((o) => o.key === 'Enter') ? 'Enter' : 'ArrowDown');
      await live.advance(1_200);
    }
    expect(await seen.until(sent, 10_000), `the trade was sent (${state(live)})`).to.equal(true);
  }
  /** What the page said of a story that was not told — and any error of its own (a scene that threw says no story at all). */
  const untold = (live: ConsoleBottle): Array<string> => [
    ...live.lines().filter((line) => /\[story\] (?:untold|never)/.test(line)),
    ...live.journal().filter((entry) => entry.kind === 'error').map((entry) => entry.text),
  ];

  it('FORWARD, by the Unity action: the cards of the payout wait for the step that decides what is paid', async () => {
    const table = await bottleServer().bootFixture('venus-trade-unity-bonus');
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    const seen = watch(live);
    await toTheWheel(live);
    expect(await pressUntil(live, 'ArrowUp', () => has('.con-cardactions'), 6), `↑ opens the card actions (${state(live)})`).to.equal(true);
    await live.advance(1_500);
    await walkTo(live, () => doc().querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-party') === 'Unity',
      ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'KeyE', 'ArrowDown', 'KeyE', 'ArrowDown'], 'the Unity action');
    expect(await pressUntil(live, 'Enter', () => has('.con-colonies'), 6), `the Unity action opens the colonies (${state(live)})`).to.equal(true);
    await tradeOnVenus(live, seen);
    await seen.until(() => /Take/i.test(live.bar()), 14_000);
    const forward = seen.looks.filter((l) => l.leg === 'advance');
    expect(forward.length, `premise: the marker owed a step forward (${state(live)})`).to.be.greaterThan(0);
    expect(forward.filter((l) => l.pose !== ''), 'the stage stood under the marker at every look').to.deep.equal([]);
    expect(untold(live), 'nothing untold').to.deep.equal([]);
  });

  it('HOME: the vote on the delegates is read for a minute and a half — and the marker sets out when the stage is back', async () => {
    const table = await bottleServer().bootFixture('venus-trade-delegates');
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    const seen = watch(live);
    await toTheWheel(live);
    expect(await pressUntil(live, 'ArrowRight', () => has('.con-colonies'), 6), `→ opens the trading grid (${state(live)})`).to.equal(true);
    await tradeOnVenus(live, seen);
    const voting = (): boolean => /parliament:/.test(frames(live));
    expect(await seen.until(voting, 20_000), `the vote stands inside the colonies (${state(live)})`).to.equal(true);
    // The player reads — longer than the trade's own ceiling: their time is not the trade's.
    await seen.until(() => false, 90_000);
    expect(live.pageModules.consoleColonyTrade.colonyTradeState.active, `the trade waits for the player (${state(live)})`).to.equal(true);
    expect(untold(live), 'the reading costs the trade nothing').to.deep.equal([]);
    const age = bottleServer().seatTruth(live.seatId).gameAge;
    for (let i = 0; i < 6 && bottleServer().seatTruth(live.seatId).gameAge === age; i++) {
      await live.press('Enter');
      await seen.until(() => bottleServer().seatTruth(live.seatId).gameAge !== age, 1_500);
    }
    expect(await seen.until(() => live.frames().length === 0, 25_000), `the whole flow has left for the board (${state(live)})`).to.equal(true);
    const home = seen.looks.filter((l) => l.leg === 'reset');
    expect(home.length, 'the marker walked home').to.be.greaterThan(0);
    expect(home.filter((l) => l.pose !== ''), 'the stage stood under the marker at every look').to.deep.equal([]);
    expect(untold(live), 'nothing untold').to.deep.equal([]);
  });
});
