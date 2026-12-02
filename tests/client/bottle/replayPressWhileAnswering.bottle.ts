/*
 * A PLACEMENT CONFIRMED WHILE ANOTHER ANSWER IS STILL ON ITS WAY (FREEZE ZERO — issue #255).
 *
 * The player's own road, on a slow wire: the heat conversion is ONE press. While its answer is on its way the wheel
 * still opens, and the plant conversion stands its cell pick up on the board at once (nothing is sent for it). The
 * cell is chosen and confirmed — and the funnel, busy with the heat, refuses that confirm. The board had already been
 * taken down for it: the conversion's pick was gone, with nothing said and nothing to press.
 *
 * Everything here is the player's keys, and only the wire is ours: it holds the heat conversion's request. The last row
 * lends one thing more, named there.
 */
import {expect} from 'chai';
import type {SerializedGame} from '@/server/SerializedGame';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The reticle's lock must stand a moment before the second press may place the tile (`LOCK_COMMIT_DWELL_MS`). */
const DWELL_MS = 1_000;

describe('A PLACEMENT CONFIRMED WHILE ANOTHER ANSWER IS ON ITS WAY — the plants, over the heat', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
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
  const flow = (live: ConsoleBottle) => live.pageModules.placementFlow.placementFlowState;
  const busy = (live: ConsoleBottle): boolean => live.ready().transport?.requestInProgress === true;
  const me = (live: ConsoleBottle) => live.view()?.thisPlayer;
  const sent = (live: ConsoleBottle): number => live.wire.log.filter((r) => r.method === 'POST' && r.url.includes('/player/input')).length;
  /** The cells the board offers to a press, and the one the press has locked. */
  const board = (live: ConsoleBottle) => ({
    cells: doc().querySelectorAll('.board-space-selectable.board-space--available').length,
    phase: flow(live).phase,
    locked: flow(live).lockedSpaceId,
  });
  const told = (live: ConsoleBottle): string =>
    `${JSON.stringify(board(live))} sent ${sent(live)} in flight ${live.wire.inFlight()} heat ${me(live)?.heat} plants ${me(live)?.plants} ` +
    `frames [${live.frames().join(' > ')}] bar «${live.bar().slice(0, 90)}»`;
  const filed = (live: ConsoleBottle): Array<string> => live.liveness().defects.map((defect) => defect.cls);

  async function press(live: ConsoleBottle, key: BottleKey, ms: number): Promise<void> {
    await live.press(key);
    await live.advance(ms);
  }

  /** The wheel, its heat conversion (the plate answered when one stands), its request held; then the plants' cell pick. */
  async function pickWhileTheHeatIsHeld(edit: (game: SerializedGame) => void = () => {}): Promise<{
    live: ConsoleBottle, release: () => void, chosen: string | undefined,
  }> {
    const live = await bootBottle(await bottleServer().bootFixture('price-fold-bot', edit));
    await live.advance(5_000);
    expect([me(live)?.heat, me(live)?.plants], `the fixture's stock · ${told(live)}`).to.deep.equal([16, 8]);
    const release = live.wire.hold((method, url) => method === 'POST' && url.includes('/player/input'));
    await press(live, 'Comma', 900);
    expect(has('[data-quick-id="convertHeat"]'), `the wheel offers the heat conversion · ${told(live)}`).to.equal(true);
    await press(live, 'ArrowRight', 900);
    if (has('.con-confirm[data-confirm-kind="convertHeat"]')) {
      await press(live, 'Enter', 600);
    }
    expect(live.wire.inFlight(), `the heat conversion is on its way · ${told(live)}`).to.be.greaterThan(0);
    expect(busy(live), 'and the funnel is busy with it').to.equal(true);

    await press(live, 'Comma', 900);
    expect(has('[data-quick-id="convertPlants"]'), `the wheel offers the plant conversion · ${told(live)}`).to.equal(true);
    await press(live, 'ArrowLeft', 2_000);
    expect(board(live).cells, `the conversion's cells are offered · ${told(live)}`).to.be.greaterThan(0);
    await press(live, 'Enter', DWELL_MS);
    expect(board(live).phase, `the cell is chosen · ${told(live)}`).to.equal('locked');
    const chosen = board(live).locked;
    expect(chosen, 'and it is named').to.not.equal(undefined);
    return {live, release, chosen};
  }

  /** The heat's answer is in: the placement is confirmed, and the tile stands. */
  async function theNextPressPlaces(live: ConsoleBottle, chosen: string | undefined): Promise<void> {
    expect(await live.until(() => !busy(live) && me(live)?.heat === 8, 60_000, 100),
      `the heat conversion is made · ${told(live)}`).to.equal(true);
    await live.advance(8_000); // (the temperature's story)
    const cell = board(live).locked;
    expect([board(live).phase, cell], `the cell the player chose still stands · ${told(live)}`).to.deep.equal(['locked', chosen]);
    await press(live, 'Enter', 1_000);
    expect(await live.until(() => !busy(live) && me(live)?.plants === 0, 60_000, 100),
      `the plants are converted · ${told(live)}`).to.equal(true);
    expect(live.view()?.game.spaces.find((space) => space.id === cell)?.tileType, `the greenery stands on ${cell}`).to.not.equal(undefined);
    await live.advance(20_000); // (past everything that judges a standing screen)
    expect(filed(live), `nothing is filed · ${told(live)}`).to.deep.equal([]);
  }

  it('THE CONTROL: the cell is confirmed after the heat\'s answer is in', async () => {
    const {live, release, chosen} = await pickWhileTheHeatIsHeld();
    release();
    await theNextPressPlaces(live, chosen);
  });

  for (const presses of [1, 3]) {
    it(`confirmed ${presses === 1 ? 'once' : `${presses} times`} while the heat's answer is on its way: the chosen cell stands, and the next press places`, async () => {
      const {live, release, chosen} = await pickWhileTheHeatIsHeld();
      const before = {board: board(live), sent: sent(live)};
      const echoes: Array<string> = [];
      for (let i = 0; i < presses; i++) {
        echoes.push(await live.press('Enter'));
        await live.advance(DWELL_MS);
        expect({board: board(live), sent: sent(live)}, `press ${i + 1} changed nothing · ${echoes.join(' · ')} · ${told(live)}`).to.deep.equal(before);
      }
      expect(echoes.filter((echo) => !echo.includes('answer-on-its-way')), 'and each press says who took it').to.deep.equal([]);
      release();
      await theNextPressPlaces(live, chosen);
    });
  }

  /*
   * THE CELL THAT WAITED IS SENT TO THE MENU THAT STANDS. The pick keeps its cell through the heat's answer, and that
   * answer may move the menu: here it makes a milestone claimable, and the milestones stand BEFORE the plants. The pick
   * kept the place it was opened from, so its press answered the milestones: the server refused it.
   */
  it('the heat\'s answer moves the menu under the pick (a milestone becomes claimable): the cell is still placed', async () => {
    const {live, release, chosen} = await pickWhileTheHeatIsHeld((game) => {
      const me = game.players.find((player) => player.color === 'blue');
      expect(me?.terraformRating, 'the fixture\'s rating').to.equal(20);
      if (me !== undefined) {
        me.terraformRating = 28; // (the table's «Terraformer» asks 29: the conversion's own step gives it)
      }
    });
    const first = (): string => {
      const wf = live.view()?.waitingFor;
      return wf?.type === 'or' ? wf.options[0].type : `${wf?.type}`;
    };
    expect(first(), `the plants stand first in the menu · ${told(live)}`).to.equal('space');
    release();
    expect(await live.until(() => !busy(live) && me(live)?.heat === 8, 60_000, 100), `the heat conversion is made · ${told(live)}`).to.equal(true);
    expect(first(), `and now the milestones do · ${told(live)}`).to.equal('or');
    await theNextPressPlaces(live, chosen);
  });

  /*
   * THE GATE THAT TAKES THESE PRESSES EXCUSES NOTHING THAT STANDS. A press it takes is excused only while something moves
   * under the submit it waits for (`inputGateLaw.judgeSwallow`): otherwise every one counts, and the arbiter names the
   * stall long before the gate of the scene gives up by its own bound. LENT: the answer's presentation is one scene that
   * never ends, inside the transport's own gate.
   */
  it('the answer is in, and its presentation NEVER ENDS: every press is taken by the gate, and the stall is still filed', async () => {
    const {live, release} = await pickWhileTheHeatIsHeld();
    const transport = live.pageModules.gameTransport;
    transport.__setTransportPresenterForTesting((_view, gateOf) =>
      gateOf('hazardCleanup', () => new Promise<void>(() => {})).then(() => 'over' as const));
    release();
    expect(await live.until(() => transport.transportState.responseArrived, 10_000, 50), `the answer is in · ${told(live)}`).to.equal(true);
    const stalls = (): Array<string> => filed(live).filter((cls) => cls.startsWith('liveness/stall/presses-no-effect/'));
    const echoes: Array<string> = [];
    let waitedMs = 0;
    for (; waitedMs < 40_000 && stalls().length === 0; waitedMs += 1_000) {
      // (Up to the stall itself the scene stands in its gate. What ends it then is the arbiter's own ladder.)
      expect({busy: busy(live), gate: transport.transportHolds.hazardCleanup}, `press ${echoes.length + 1}, at ${waitedMs} ms · ${told(live)}`)
        .to.deep.equal({busy: true, gate: true});
      echoes.push(await live.press('Enter'));
      await live.advance(1_000);
    }
    expect(echoes.filter((echo) => !echo.includes('answer-on-its-way')), `who took each press · ${told(live)}`).to.deep.equal([]);
    expect(stalls(), `filed after ${waitedMs} ms of presses · all of it: ${filed(live).join(' · ')} · ${told(live)}`).to.have.length(1);
  });
});
