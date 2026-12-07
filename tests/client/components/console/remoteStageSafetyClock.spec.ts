import {expect} from 'chai';
import {ref} from 'vue';
import {SpaceModel} from '@/common/models/SpaceModel';
import {SpaceId} from '@/common/Types';
import {TileType} from '@/common/TileType';
import {
  abortRemotePlacements, registerBoardCoveredByLook, REMOTE_STAGE_SAFETY_MS, remotePlacementState, stageRemotePlacements,
} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {clearRemoteRevealHolds, isRemoteRevealHeld} from '@/client/console/tilePlacement/remoteRevealHold';
import {cubePhase, HERO_CUBE_HOLD_SAFETY_MS} from '@/client/components/board/cubeDropState';
import {BOARD_GEOMETRY_CEILING_MS, registerBoardGeometryProbe} from '@/client/console/boardSpaceGeometry';
import {resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {ceilingStats, resetCeilingStats} from '@/client/console/waitGraph/ceilingWait';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';

/*
 * THE REMOTE STAGE'S SAFETY BOUNDS ONE LANDING, and a held cube waits for ITS landing (FLAKE ZERO Ф4, class N).
 *
 * A queue of another seat's tiles lands in turn, each at the machine's pace. The stage's 15 s safety used to be armed
 * at the STAGING only: on a slow renderer three landings outlasted it, and the abort revealed the rest at once,
 * mid-flight. And a cube held at the staging dropped on its own 10 s clock onto a cell whose tile was still held — a
 * cube standing on an empty hex before its city flew in.
 *
 * Here every landing waits on a board whose coordinate space KEEPS MOVING (the section's verdict held «unstable» by the
 * spec). Since the wait for a calm board is bound to its event (FREEZE ZERO — the box's game 3097) a landing cannot
 * wait on it for ever: each ends on its own geometry ceiling (said), the longest a landing may now wait on a moving
 * board — so it takes a queue of them, not one, to outlast the stage's safety.
 */
function space(id: string, over: Partial<SpaceModel> = {}): SpaceModel {
  return {id, x: 0, y: 0, spaceType: 'land', bonus: [], ...over} as unknown as SpaceModel;
}

async function microtasks(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

/** Advance the kernel's clock in frames, letting each landing's promise chain run between them. */
async function advance(clock: ManualFlowClock, ms: number): Promise<void> {
  for (let t = 0; t < ms; t += 16) {
    clock.advance(Math.min(16, ms - t));
    await microtasks();
  }
}

describe('the remote stage — its safety bounds ONE landing; a held cube waits for its landing (FLAKE ZERO Ф4)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(30_000);
  let clock: ManualFlowClock;
  let unregister: () => void = () => {};
  /** The section's calm verdict — reactive, as the real one is; held unstable until the spec lets the board rest. */
  const calm = ref(false);
  /** How long ONE landing waits on a board that keeps moving: its geometry wait's ceiling. */
  const perLanding = motionCeilingMs(BOARD_GEOMETRY_CEILING_MS);

  beforeEach(() => {
    resetWorkspaceStack();
    resetCeilingStats();
    clock = createManualClock(0);
    setFlowClock(clock);
    calm.value = false;
    unregister = registerBoardGeometryProbe(() => calm.value);
  });

  afterEach(async () => {
    unregister();
    abortRemotePlacements();
    clearRemoteRevealHolds();
    await microtasks();
    clock.advance(60_000);
    await microtasks();
    setFlowClock(undefined);
  });

  it('slow landings outlast the stage\'s safety TOGETHER, never one by one: nothing is aborted, every cube waits', async () => {
    // Enough of them that the queue outlasts the safety counted from the staging by two landings.
    const count = Math.ceil(REMOTE_STAGE_SAFETY_MS / perLanding) + 2;
    const ids = Array.from({length: count}, (_, i) => String(21 + i)) as Array<SpaceId>;
    stageRemotePlacements(ids.map((id) => space(id)), ids.map((id) => space(id, {tileType: TileType.CITY, color: 'red'})), {gamePhase: 'action'});
    expect(remotePlacementState.queued, 'every landing queued').eq(count);

    // The first landing waits for a calm board — inside its ceiling it is still owed.
    await advance(clock, Math.round(perLanding / 2));
    expect(remotePlacementState.queued).eq(count);
    await advance(clock, perLanding);
    expect(remotePlacementState.queued, 'the first landing is done — on its geometry ceiling, said').eq(count - 1);
    expect(ceilingStats.recent.map((hit) => hit.id)).to.deep.eq(['board-geometry:stable']);

    // The queue is now past the safety counted from the staging — and past the cubes' own clock.
    await advance(clock, REMOTE_STAGE_SAFETY_MS + 1000 - Math.round(perLanding * 1.5));
    const owed = ids.filter((id) => isRemoteRevealHeld(id));
    expect(remotePlacementState.queued, 'the stage was not aborted: the safety bounds ONE landing').to.be.greaterThan(0);
    expect(owed, 'the tiles still owed are exactly the queue — nothing revealed at once').has.length(remotePlacementState.queued);
    expect(ceilingStats.hits, 'every landing that is done ended on its own ceiling — none by an abort').eq(count - remotePlacementState.queued);
    expect(owed.map((id) => cubePhase(id)), `past ${HERO_CUBE_HOLD_SAFETY_MS} ms the cubes of the owed landings stay hidden`)
      .deep.eq(owed.map(() => 'hidden'));

    // The board settles: the rest land, each cube with its tile.
    calm.value = true;
    await advance(clock, 2000);
    expect(remotePlacementState.queued, 'the queue landed').eq(0);
    expect(ids.every((id) => !isRemoteRevealHeld(id))).is.true;
    expect(ids.map((id) => cubePhase(id))).deep.eq(ids.map(() => 'rest'));
  });

  it('a board that NEVER settles is still bounded: every landing ends on its own geometry ceiling, every tile and cube shown', async () => {
    const ids = ['31', '32'] as Array<SpaceId>;
    stageRemotePlacements(ids.map((id) => space(id)), ids.map((id) => space(id, {tileType: TileType.CITY, color: 'red'})), {gamePhase: 'action'});
    await advance(clock, REMOTE_STAGE_SAFETY_MS + 500);
    expect(remotePlacementState.queued, 'landed').eq(0);
    expect(ids.every((id) => !isRemoteRevealHeld(id))).is.true;
    expect(ids.map((id) => cubePhase(id))).deep.eq(['rest', 'rest']);
    expect(ceilingStats.recent.map((hit) => hit.id), 'each said by its ceiling — never a silent wait').to.deep.eq(['board-geometry:stable', 'board-geometry:stable']);
  });

  /*
   * …AND A LANDING THAT NEVER ENDS BY ITSELF IS STILL BOUNDED — the stage's safety is the one bound of the road below,
   * and it aborts it. The board's cover BLINKS: a look opened and closed again inside one look of the landing (game
   * 3097's round trip through «hidden» inside one long frame), over and over. Each blink ends the geometry wait it
   * interrupts (its waiter gone — silently) and is over again before the landing's next look at the board: the landing
   * parks, finds the board free at its next look, and starts a NEW geometry wait with its own whole ceiling. The
   * watchable-board wait excuses from the landing's ONE safety only a look that finds the board BUSY, so nothing is
   * excused here: the landing never lands, no ceiling of its own ever comes — only the safety ends it (and every lap is
   * spent from it — `remoteLandingRun.spec` has the laps whose busy looks the old safety's re-arm renewed for ever).
   */
  it('a landing that NEVER ends by itself is still bounded: the stage\'s safety aborts it, every tile and cube shown', async () => {
    const covered = ref(false);
    registerBoardCoveredByLook(() => covered.value);
    try {
      const ids = ['33', '34'] as Array<SpaceId>;
      stageRemotePlacements(ids.map((id) => space(id)), ids.map((id) => space(id, {tileType: TileType.CITY, color: 'red'})), {gamePhase: 'action'});
      const safety = motionCeilingMs(REMOTE_STAGE_SAFETY_MS);
      // Every blink lands well inside a geometry wait's ceiling: no wait ever runs to it.
      const blinkEvery = Math.round(perLanding / 3);
      let blinks = 0;
      let elapsed = 0;
      while (elapsed + blinkEvery < safety - 300) {
        await advance(clock, blinkEvery);
        elapsed += blinkEvery;
        expect(remotePlacementState.awaitingGeometry, `blink ${blinks}: the landing waits for a calm board`).is.true;
        covered.value = true;
        // The landing answers the cover in the same task chain (its wait's waiter is gone): it parks for the board.
        for (let i = 0; i < 200 && !remotePlacementState.waitingForBoard; i++) {
          await Promise.resolve();
        }
        expect(remotePlacementState.waitingForBoard, `blink ${blinks}: the landing parked for the covered board`).is.true;
        covered.value = false;
        blinks++;
      }
      expect(blinks, 'the board blinked over the whole life of the safety').to.be.at.least(10);
      // Just short of the safety: the landing is still owed — no ceiling of its own came, nothing aborted it.
      await advance(clock, safety - 300 - elapsed);
      expect(remotePlacementState.queued, 'inside the safety the landing is still owed').eq(ids.length);
      expect(ids.every((id) => isRemoteRevealHeld(id)), 'its tiles still held').is.true;
      expect(ceilingStats.recent.map((hit) => hit.id), 'no geometry wait ran to its ceiling').to.not.include('board-geometry:stable');

      await advance(clock, 600);
      expect(remotePlacementState.queued, `aborted by the stage's safety at ${safety} ms`).eq(0);
      expect(ids.every((id) => !isRemoteRevealHeld(id)), 'every tile shown').is.true;
      expect(ids.map((id) => cubePhase(id)), 'every cube set down').deep.eq(['rest', 'rest']);
    } finally {
      registerBoardCoveredByLook(undefined);
    }
  });
});
