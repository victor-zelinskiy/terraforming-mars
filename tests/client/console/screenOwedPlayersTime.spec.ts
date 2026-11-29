import {expect} from 'chai';
import {SpaceModel} from '@/common/models/SpaceModel';
import {TileType} from '@/common/TileType';
import {
  abortRemotePlacements, remoteLandingBehindScreen, remoteLandingOwed, remotePlacementState, stageRemotePlacements,
} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {clearRemoteRevealHolds, isRemoteRevealHeld} from '@/client/console/tilePlacement/remoteRevealHold';
import {enterWorkspace, resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {sittingRiseState, sittingRiseStood} from '@/client/console/parliament/sittingRise';
import {screenHandoffReasons, waitScreenOwedQuiet} from '@/client/console/screenHandoff';
import {collectWaitNodes} from '@/client/console/waitGraph/waitGraph';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';

/*
 * A WAIT FOR THE OWED SCREEN KEEPS THE BOOK OF WHAT IT WAITS FOR (FREEZE ZERO · #215 — the bottle's game ap0:795:
 * `wait-graph/ceiling/quiet:board-beat-settle`).
 *
 * The road, read at the wait itself: the player looked into the Parliament while a placement was held; the placement
 * rose and the look stepped ASIDE for the board; the answer done, the return waited for what the board still owed —
 * its story, and another seat's tile. The player opened the HAND meanwhile (a fresh screen of their own over the
 * board), played a card, passed, opened the milestones and the awards: every foreign tile of those turns parked
 * BEHIND the player's own screen, where the landing law stops its clock (the tile flies when the board is back —
 * `boardCoverWitness.boardWaitClock`). The return waited for those tiles on a clock of its own — forty-five seconds of
 * the WALL — and said a defect over a player reading their hand: `remoteLanding {queued: 1, active: false, waiting:
 * true, behind: true}` alone.
 *
 * One wait had two books — the landing's (the player's time) and its waiter's (a motion's). The waiter now reads the
 * landing's: while everything still owed is a tile behind the player's own screen — and that screen is ALL that keeps
 * the board from it — the return waits on the PLAYER (no bound, no ceiling) and goes the moment the board has had its
 * story. A scene of the game's own beside the player's screen keeps the clock running: on the same road the awards
 * stood over a sitting on its way up that a wait CYCLE of the console's own kept from standing (the look aside shut
 * the sitting's door — `tests/client/console/sittingLookAside.spec.ts`), and booked as the player's, that cycle would
 * have stood hidden under their screen.
 */
function space(id: string, over: Partial<SpaceModel> = {}): SpaceModel {
  return {id, x: 0, y: 0, spaceType: 'land', bonus: [], ...over} as unknown as SpaceModel;
}

async function microtasks(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

async function advance(clock: ManualFlowClock, ms: number): Promise<void> {
  for (let t = 0; t < ms; t += 16) {
    clock.advance(Math.min(16, ms - t));
    await microtasks();
  }
}

/** The return's own wait, as the placement controller arms it (`resumeYieldedStackOverQuietBoard`). */
const RETURN_HANDOFF = {ignoreReasons: ['animation' as const]};
const RETURN_MAX_MS = 45_000;

describe('a wait for the owed screen keeps the book of what it waits for (#215)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(30_000);
  let clock: ManualFlowClock;
  const warns: Array<string> = [];
  const realWarn = console.warn;
  const ceilings = (): Array<string> => warns.filter((line) => line.includes('[wait-graph] ceiling quiet:board-beat-settle'));
  const node = () => collectWaitNodes(Date.now()).find((n) => n.id.startsWith('ceiling:quiet:board-beat-settle#'));

  beforeEach(() => {
    resetWorkspaceStack();
    warns.splice(0);
    console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
    clock = createManualClock(0);
    setFlowClock(clock);
  });

  afterEach(async () => {
    console.warn = realWarn;
    abortRemotePlacements();
    clearRemoteRevealHolds();
    sittingRiseStood();
    resetWorkspaceStack();
    await microtasks();
    clock.advance(120_000);
    await microtasks();
    setFlowClock(undefined);
  });

  it('a foreign tile behind the player\'s OWN screen: the return waits on the player — no bound, no ceiling — and goes once the board has had it', async () => {
    // The player's own screen over the board (the hand they opened while the look stood aside), another seat's tile.
    enterWorkspace('hand');
    stageRemotePlacements([space('51')], [space('51', {tileType: TileType.GREENERY, color: 'blue'})], {gamePhase: 'action'});
    await advance(clock, 400);
    expect(remoteLandingBehindScreen(), 'the tile waits behind the player\'s own screen (its clock stands)').is.true;
    expect(screenHandoffReasons(RETURN_HANDOFF), 'and it is all the board still owes').deep.eq(['remote-landing']);

    let returned = false;
    void waitScreenOwedQuiet('board-beat-settle', RETURN_HANDOFF, {alive: () => true, maxMs: RETURN_MAX_MS}).then(() => {
      returned = true;
    });
    await advance(clock, 400);
    expect(node()?.targets[0]?.kind, 'the wait says on whom it waits').eq('player');
    expect(node()?.boundMs, 'and carries no clock of its own').eq(undefined);

    // A long read of the hand — past the return's ceiling, and past it again.
    await advance(clock, RETURN_MAX_MS + 15_000);
    expect(ceilings(), 'no ceiling is said over the player\'s own time').deep.eq([]);
    expect(returned, 'the return still waits: the tile has not had its board').is.false;
    expect(isRemoteRevealHeld('51'), 'the tile is still held for its flight').is.true;

    // The player closes the hand: the board is back, the tile lands (degraded here: no measurable cell in jsdom) — and
    // the return goes, on the landing's own end.
    resetWorkspaceStack();
    await advance(clock, 2_000);
    expect(remoteLandingOwed(), 'the tile has landed').is.false;
    expect(returned, 'the return went on the board\'s quiet').is.true;
    expect(ceilings(), 'told on the board, never ended by a clock').deep.eq([]);
  });

  /*
   * The two controls run on a SHORT bound of the same wait: a tile the console keeps off the board has a clock of its own
   * (`BOARD_WAIT_MAX_MS`, twenty seconds) and is shown without its flight at its end — the return then goes on the
   * landing's end. A bound below it lets the return's own clock be read; the law is the same at every bound.
   */
  const SHORT_MAX_MS = 8_000;

  it('a tile the CONSOLE keeps off the board (a sitting on its way up) is the console\'s time: the return\'s clock runs, and its ceiling is said — naming what stood', async () => {
    sittingRiseState.owed = true;
    stageRemotePlacements([space('52')], [space('52', {tileType: TileType.CITY, color: 'blue'})], {gamePhase: 'action'});
    await advance(clock, 400);
    expect(remotePlacementState.waitingForBoard, 'the tile waits for the board').is.true;
    expect(remoteLandingBehindScreen(), 'behind no screen of the player\'s — the console\'s own scene covers it').is.false;

    let returned = false;
    void waitScreenOwedQuiet('board-beat-settle', RETURN_HANDOFF, {alive: () => true, maxMs: SHORT_MAX_MS}).then(() => {
      returned = true;
    });
    await advance(clock, 400);
    expect(node()?.targets[0]?.kind, 'a wait on the console\'s own story').eq('motion');
    expect(node()?.boundMs, 'bounded by its ceiling').eq(SHORT_MAX_MS);

    await advance(clock, SHORT_MAX_MS);
    expect(remotePlacementState.waitingForBoard, 'the tile still waits on its own clock').is.true;
    expect(returned, 'the return\'s ceiling ended its wait').is.true;
    expect(ceilings(), 'said once — and it names the reason that stood').to.have.length(1);
    expect(ceilings()[0]).to.include('(board-beat-settle: remote-landing)');
  });

  it('BOTH covers at once — the player\'s screen AND a sitting on its way up — is the console\'s time: closed, the screen would uncover a board the sitting still keeps', async () => {
    // The field's eleven seconds (+33.8 → +45.6 s of ap0:795): the awards over the board, and beside them the rise.
    enterWorkspace('hand');
    sittingRiseState.owed = true;
    stageRemotePlacements([space('54')], [space('54', {tileType: TileType.CITY, color: 'blue'})], {gamePhase: 'action'});
    await advance(clock, 400);
    expect(remoteLandingBehindScreen(), 'the landing\'s own clock stands — the board is off screen').is.true;
    expect(screenHandoffReasons(RETURN_HANDOFF), 'all the board owes is the tile').deep.eq(['remote-landing']);

    let returned = false;
    void waitScreenOwedQuiet('board-beat-settle', RETURN_HANDOFF, {alive: () => true, maxMs: SHORT_MAX_MS}).then(() => {
      returned = true;
    });
    await advance(clock, 400);
    expect(node()?.targets.map((t) => t.kind), 'the wait is on the console\'s own scene, never on the player').deep.eq(['motion']);
    expect(node()?.boundMs, 'bounded by its ceiling').eq(SHORT_MAX_MS);

    await advance(clock, SHORT_MAX_MS);
    expect(returned, 'the return\'s clock ran under the player\'s screen: its ceiling ended the wait').is.true;
    expect(ceilings(), 'said once').to.have.length(1);
  });

  it('the player\'s time ends where the player\'s screen does: a cover that becomes the console\'s own starts the clock again', async () => {
    // Behind the hand first (the player's), then the hand closes onto a sitting on its way up (the console's): the clock
    // stood through the first, and runs its whole bound through the second — counted from the hand's close.
    enterWorkspace('hand');
    stageRemotePlacements([space('53')], [space('53', {tileType: TileType.GREENERY, color: 'blue'})], {gamePhase: 'action'});
    await advance(clock, 400);
    let returned = false;
    void waitScreenOwedQuiet('board-beat-settle', RETURN_HANDOFF, {alive: () => true, maxMs: SHORT_MAX_MS}).then(() => {
      returned = true;
    });
    await advance(clock, 30_000);
    expect(ceilings(), 'thirty seconds behind the hand: none of them the return\'s').deep.eq([]);
    sittingRiseState.owed = true;
    resetWorkspaceStack();
    await advance(clock, 400);
    expect(remoteLandingBehindScreen(), 'the sitting covers the board now — the console\'s own scene').is.false;
    expect(node()?.targets[0]?.kind, 'back on its own clock').eq('motion');

    await advance(clock, SHORT_MAX_MS - 2_000);
    expect(ceilings(), 'the thirty seconds behind the hand were the player\'s: not counted').deep.eq([]);
    expect(returned).is.false;
    await advance(clock, 3_000);
    expect(returned, 'the whole bound on the console\'s clock, then the ceiling').is.true;
    expect(ceilings()).to.have.length(1);
  });
});
