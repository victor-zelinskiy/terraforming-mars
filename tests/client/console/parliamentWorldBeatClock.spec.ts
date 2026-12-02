import {expect} from 'chai';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ParliamentEnactOutcomeModel} from '@/common/models/ParliamentModel';
import {
  enterWorldBeatSitting, resetParliamentWorldBeat, runWorldMoveBeat, seedWorldMoveBeat, WORLD_DOOR_RETURN_MAX_MS, WORLD_STORY_HARD_MAX_MS,
  WORLD_STORY_MAX_MS,
} from '@/client/console/parliament/parliamentWorldBeat';
import {closePhaseRoot, enterWorkspace, leaveWorkspace, resetWorkspaceStack, stackYieldedToBoard} from '@/client/console/consoleWorkspaceStack';
import {resetBoardBeatPark} from '@/client/console/boardBeatPark';
import {remoteLandingBehindScreen, remotePlacementState} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {consoleParliamentUi} from '@/client/console/parliament/consoleParliamentFlow';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';

/*
 * THE WORLD BEAT'S WAIT COUNTS FROM THE STORY'S PROGRESS, never from the yield (FLAKE ZERO Ф4, class N). The sitting
 * steps aside for the board's story and comes back when it is quiet — bounded. The bound used to run from the YIELD:
 * on a slow renderer a queue of landings (another seat's city of the law, PL-764) or the scales' drain outlasted it and
 * the sitting came back over the board mid-story. A story being TOLD (a landing on the remote stage, the park's drain)
 * restarts the budget; a story only OWED (a landing parked for a covered board) spends it; a hard ceiling ends one that
 * never ends.
 */
function world(step: string): ParliamentEnactOutcomeModel {
  return {step, part: 'world', kind: 'globalParameter', amount: -1, parameter: {id: 'oxygen', before: 5, after: 4}, unrewarded: true} as ParliamentEnactOutcomeModel;
}

function view(outcomes: Array<ParliamentEnactOutcomeModel>): PlayerViewModel {
  return {
    thisPlayer: {color: 'blue'},
    game: {parliament: {phase: {generation: 3, final: false, step: 'effects', outcomes, summary: {generation: 3, seq: 1, support: [], refreshed: [], lobbyRefilled: [], outcomes}}}},
  } as unknown as PlayerViewModel;
}

/** Let the promise chain of a resolved wait run (the beat's `finally` resumes the stack a few microtasks later). */
async function microtasks(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

describe('parliamentWorldBeat — the story wait counts from the story\'s progress (FLAKE ZERO Ф4)', () => {
  let clock: ManualFlowClock;

  function reset(): void {
    remotePlacementState.active = false;
    remotePlacementState.waitingForBoard = false;
    remotePlacementState.awaitingGeometry = false;
    remotePlacementState.queued = 0;
    consoleParliamentUi.stageStanding = false;
    resetParliamentWorldBeat();
    resetWorkspaceStack();
    resetBoardBeatPark();
  }

  beforeEach(() => {
    reset();
    clock = createManualClock(0);
    setFlowClock(clock);
    enterWorkspace('parliament');
    enterWorldBeatSitting('3:1');
    seedWorldMoveBeat(view([]), view([world('oxygen')]));
  });

  afterEach(async () => {
    // Every wait still standing runs out on the manual clock before the real one comes back.
    reset();
    await microtasks();
    clock.advance(WORLD_STORY_HARD_MAX_MS * 2);
    await microtasks();
    setFlowClock(undefined);
  });

  it('a landing STILL ON STAGE past the budget keeps the frame aside — it comes back on the story\'s own end', async () => {
    // Another seat's city is on the remote stage (the queue lands at the machine's pace).
    remotePlacementState.active = true;
    const run = runWorldMoveBeat('3:1');
    expect(stackYieldedToBoard(), 'the sitting stepped aside').is.true;
    clock.advance(WORLD_STORY_MAX_MS + 4000);
    await microtasks();
    expect(stackYieldedToBoard(), 'the story is still being told: the frame stays aside').is.true;
    // The landing ends → the story is quiet → the frame comes back.
    remotePlacementState.active = false;
    clock.advance(100);
    expect(await run).is.true;
    expect(stackYieldedToBoard(), 'back over a quiet board').is.false;
  });

  /*
   * …AND A LANDING WAITING ON THE BOARD IN VIEW FOR A CALM BOARD IS BEING TOLD (FREEZE ZERO, the box's game 3097): that
   * wait holds no blocking hold any more (the hold is for the flight), yet it is the story's own time — the camera
   * comes to rest under the tile, in plain view. The budget keeps extending through it, as it did when the hold stood.
   */
  it('a landing waiting on the board in view for a CALM board is a story being told: the budget extends through that wait', async () => {
    remotePlacementState.queued = 1;
    remotePlacementState.awaitingGeometry = true;
    const run = runWorldMoveBeat('3:1');
    clock.advance(WORLD_STORY_MAX_MS + 4000);
    await microtasks();
    expect(stackYieldedToBoard(), 'the landing is still told — its wait for a calm board included: the frame stays aside').is.true;
    // The board comes to rest, the tile lands → the story is quiet → the frame comes back.
    remotePlacementState.awaitingGeometry = false;
    remotePlacementState.queued = 0;
    clock.advance(100);
    expect(await run).is.true;
    expect(stackYieldedToBoard(), 'back over a quiet board').is.false;
  });

  it('a story OWED but not told (a landing parked for a board the viewer keeps covered) spends the budget as before', async () => {
    remotePlacementState.waitingForBoard = true;
    remotePlacementState.queued = 1;
    const run = runWorldMoveBeat('3:1');
    clock.advance(WORLD_STORY_MAX_MS - 500);
    await microtasks();
    expect(stackYieldedToBoard(), 'within the budget').is.true;
    clock.advance(1000);
    expect(await run).is.true;
    expect(stackYieldedToBoard(), 'the budget ran out: the frame came back').is.false;
  });

  /*
   * WHOSE TIME THE CEILING WAS (FREEZE ZERO, the autopilot's game 3 — three humans, 2026-11-24): the frame stepped
   * aside for the story while the player stood in the Colonies they had opened over the Parliament; the board stayed
   * covered for as long as they chose, the wait ran to its ceiling by design — and was said as a defect. The cover's
   * witness reads it (the law the foreign tile's wait already keeps): the player's own workspace → planned; a board
   * in plain view for the story's whole budget → the story's own defect.
   */
  describe('the ceiling says whose time it was', () => {
    const lines: Array<string> = [];
    const realWarn = console.warn;
    beforeEach(() => {
      lines.splice(0);
      console.warn = (...args: Array<unknown>) => {
        lines.push(args.map(String).join(' '));
      };
    });
    afterEach(() => {
      console.warn = realWarn;
    });
    const ceilingLine = () => lines.find((line) => line.includes('ceiling parliament-world:story-quiet'));

    /*
     * …AND THE PLAYER's TIME IS NOT THE WAIT's (the zero bar — CI's autopilot, browser game 790: «ceiling
     * parliament-world:story-quiet … (planned: the viewer kept the board covered by workspace»). A planned ceiling was
     * still a net firing on schedule: the frame came back over a board whose story had never been told, the scales
     * glided later under nobody's eyes. The wait's clock is the board's own (`boardCoverWitness.boardWaitClock` — the
     * law the foreign tile's and the nomad's waits keep): behind the player's own screen it stands, however long, and
     * the frame comes back when the story has been told.
     */
    it('behind a workspace of the player\'s own the clock stands: no ceiling however long — the board back, the story told, the frame back, nothing said', async () => {
      remotePlacementState.waitingForBoard = true;
      remotePlacementState.queued = 1;
      const run = runWorldMoveBeat('3:1');
      await microtasks();
      // The player opens the Colonies over the Parliament that stepped aside — and reads them for a long time. (The wait
      // takes its look on the cover's edge, in the stretch that wrote it — before any time passes, as in the browser.)
      enterWorkspace('colonies');
      await microtasks();
      clock.advance(WORLD_STORY_HARD_MAX_MS * 3);
      await microtasks();
      expect(ceilingLine(), 'nothing is said over the player\'s own time').is.undefined;
      expect(stackYieldedToBoard(), 'the frame stays aside: the story is still owed').is.true;
      // The player closes the Colonies; the board is in view and the landing flies — the story is quiet.
      leaveWorkspace();
      clock.advance(1000);
      await microtasks();
      remotePlacementState.waitingForBoard = false;
      remotePlacementState.queued = 0;
      clock.advance(100);
      expect(await run).is.true;
      expect(ceilingLine(), 'met, never a ceiling').is.undefined;
      expect(stackYieldedToBoard(), 'back over a quiet board').is.false;
    });

    it('…the budget is spent only in the board\'s own time: past the player\'s screen a story that never comes is the story\'s own defect', async () => {
      remotePlacementState.waitingForBoard = true;
      remotePlacementState.queued = 1;
      const run = runWorldMoveBeat('3:1');
      await microtasks();
      enterWorkspace('colonies');
      await microtasks();
      clock.advance(20_000);
      await microtasks();
      leaveWorkspace();
      await microtasks();
      clock.advance(WORLD_STORY_MAX_MS - 500);
      await microtasks();
      expect(stackYieldedToBoard(), 'the twenty seconds behind the Colonies were the player\'s: still within the budget').is.true;
      expect(ceilingLine()).is.undefined;
      clock.advance(1000);
      expect(await run).is.true;
      expect(ceilingLine(), 'the ceiling is said').is.not.undefined;
      expect(ceilingLine()).to.not.contain('planned');
      expect(ceilingLine()).to.contain('in plain view for');
    });

    it('…and the line says the limit that ended it: the budget, with the wait\'s own time, never the twenty seconds behind the Colonies (#25)', async () => {
      remotePlacementState.waitingForBoard = true;
      remotePlacementState.queued = 1;
      const run = runWorldMoveBeat('3:1');
      await microtasks();
      enterWorkspace('colonies');
      await microtasks();
      clock.advance(20_000);
      await microtasks();
      leaveWorkspace();
      await microtasks();
      clock.advance(WORLD_STORY_MAX_MS + 100);
      expect(await run).is.true;
      const line = ceilingLine() ?? '';
      expect(line).to.contain(`: its budget of ${WORLD_STORY_MAX_MS} ms from the last sign of it; its bound is ${WORLD_STORY_HARD_MAX_MS} ms`);
      expect(Number(/did not come in (\d+) ms/.exec(line)?.[1]), line).to.be.within(WORLD_STORY_MAX_MS, WORLD_STORY_MAX_MS + 1_000);
    });

    it('the trip is over when its frame no longer stands aside (the sitting closed under it): the wait ends, silently', async () => {
      remotePlacementState.waitingForBoard = true;
      remotePlacementState.queued = 1;
      const run = runWorldMoveBeat('3:1');
      await microtasks();
      enterWorkspace('colonies');
      clock.advance(5000);
      await microtasks();
      expect(consoleParliamentUi.worldTripHoldsDoor, 'away: the door is held').is.true;
      closePhaseRoot('parliament');
      clock.advance(100);
      expect(await run).is.true;
      expect(ceilingLine(), 'nothing was late').is.undefined;
      expect(consoleParliamentUi.worldTripHoldsDoor, 'a frame that is gone holds no door').is.false;
    });

    it('…and another seat\'s tile waiting under the trip is the player\'s time too: behind their screen, never kept on the sitting\'s clock', async () => {
      remotePlacementState.waitingForBoard = true;
      remotePlacementState.queued = 1;
      const run = runWorldMoveBeat('3:1');
      await microtasks();
      expect(remoteLandingBehindScreen(), 'the board in view: nothing is behind a screen').is.false;
      enterWorkspace('colonies');
      expect(remoteLandingBehindScreen(), 'the sitting has stepped aside: what covers the board now is the player\'s own').is.true;
      leaveWorkspace();
      remotePlacementState.waitingForBoard = false;
      remotePlacementState.queued = 0;
      clock.advance(100);
      expect(await run).is.true;
    });

    it('a board in plain view for the whole budget and a story that did not fall quiet: a defect, said with what stood', async () => {
      remotePlacementState.active = true;
      const run = runWorldMoveBeat('3:1');
      clock.advance(WORLD_STORY_HARD_MAX_MS + 1000);
      expect(await run).is.true;
      expect(ceilingLine(), 'the ceiling is said').is.not.undefined;
      expect(ceilingLine()).to.not.contain('planned');
      expect(ceilingLine()).to.contain('in plain view for');
    });
  });

  /*
   * THE DOOR GOES BACK ON THE STAGE's OWN EDGE (the wall-poll worklist — game 3097's road): the trip is over, the frame is
   * back, and the seat's own tile waits until the returning stage STANDS. It was a probe-tick poll on the wall clock
   * that let go in silence; it is a wait of the kernel on the stage's edge, and the net that ends it is said.
   */
  describe('the door the trip held goes back to the returning stage', () => {
    const lines: Array<string> = [];
    const realWarn = console.warn;
    beforeEach(() => {
      lines.splice(0);
      console.warn = (...args: Array<unknown>) => {
        lines.push(args.map(String).join(' '));
      };
    });
    afterEach(() => {
      console.warn = realWarn;
    });
    const doorLine = () => lines.find((line) => line.includes('ceiling parliament-world:door-return'));

    async function tripBack(): Promise<void> {
      remotePlacementState.active = true;
      const run = runWorldMoveBeat('3:1');
      await microtasks();
      remotePlacementState.active = false;
      clock.advance(100);
      expect(await run).is.true;
      expect(stackYieldedToBoard(), 'the frame is back').is.false;
      expect(consoleParliamentUi.worldTripHoldsDoor, 'the door waits for the returning stage').is.true;
    }

    it('the stage STANDS → the door goes back at once: on its edge, never on a tick', async () => {
      await tripBack();
      consoleParliamentUi.stageStanding = true;
      await microtasks();
      expect(consoleParliamentUi.worldTripHoldsDoor, 'handed back on the edge, no clock moved').is.false;
      expect(doorLine(), 'nothing was late').is.undefined;
    });

    it('a stage that never stands lets the door go at its bound — and SAYS so', async () => {
      await tripBack();
      clock.advance(WORLD_DOOR_RETURN_MAX_MS - 500);
      await microtasks();
      expect(consoleParliamentUi.worldTripHoldsDoor, 'inside the bound the door stays').is.true;
      clock.advance(WORLD_DOOR_RETURN_MAX_MS * 3);
      await microtasks();
      expect(consoleParliamentUi.worldTripHoldsDoor, 'the net let the door go').is.false;
      expect(doorLine(), 'a net that fires is said').is.not.undefined;
    });
  });

  it('a story that never ends is bounded by the hard ceiling', async () => {
    remotePlacementState.active = true;
    const run = runWorldMoveBeat('3:1');
    clock.advance(WORLD_STORY_HARD_MAX_MS - 1000);
    await microtasks();
    expect(stackYieldedToBoard(), 'still told, still under the ceiling').is.true;
    clock.advance(2000);
    expect(await run).is.true;
    expect(stackYieldedToBoard(), 'the ceiling brought the frame back').is.false;
  });
});
