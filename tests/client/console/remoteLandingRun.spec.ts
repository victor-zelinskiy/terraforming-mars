import {expect} from 'chai';
import {ref} from 'vue';
import {SpaceModel} from '@/common/models/SpaceModel';
import {SpaceId} from '@/common/Types';
import {TileType} from '@/common/TileType';
import {
  abortRemotePlacements, isRemotePlacementActive, registerBoardCoveredByLook, remoteLandingOwed, remotePlacementState, stageRemotePlacements,
} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {clearRemoteRevealHolds, isRemoteRevealHeld} from '@/client/console/tilePlacement/remoteRevealHold';
import {cubePhase} from '@/client/components/board/cubeDropState';
import {registerBoardGeometryProbe, resetBoardSpaceGeometry} from '@/client/console/boardSpaceGeometry';
import {resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {deckDrawState} from '@/client/console/deckDraw/consoleDeckDraw';
import {waitTable} from '@/client/console/kernel/flowScope';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * A LANDING OF ANOTHER SEAT's TILE IS A RUN OF THE REMOTE STAGE (FREEZE ZERO, stage 3 — «every wait bounded and owned»).
 *
 * The stage drained its queue in a loop that awaited each landing bare: a landing that THREW broke out of the loop, the
 * drain's `finally` ended the stage's run — and with it its safety — and every landing still queued behind it stood: its
 * tile held off the board, `queued` up, so the placement admission's `remote-landing` block held the viewer's next grid
 * and the blocking `tile-placement-remote` hold stood over every prompt surface, until the hold registry's ceiling ran
 * the stage's own abort. And the throw reached nobody: an unhandled rejection.
 *
 * …and a landing's laps renewed its own bound. A cover that came and went while the landing waited for a calm board sent
 * it back to the watchable-board wait; every busy look there RE-ARMED the stage's safety and started a new board clock,
 * and the next calm wait had a whole ceiling again — a board the game's scenes kept covering and uncovering kept the
 * landing (and the block it raises) for ever.
 *
 * Now each landing is a run of the stage (`task:tile-placement-remote:landing <space>`): its waits are rows of that run,
 * a throw is its failed end — said once — and the queue goes on; and the landing carries ONE safety, spent by every
 * moment it does not wait on purpose for a covered board, never renewed by a lap.
 */
function space(id: string, over: Partial<SpaceModel> = {}): SpaceModel {
  return {id, x: 0, y: 0, spaceType: 'land', bonus: [], ...over} as unknown as SpaceModel;
}

describe('the remote stage — each landing is a run of it, bounded by ONE safety', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(60_000);
  let motion: MotionClock;
  const warns: Array<string> = [];
  const realWarn = console.warn;
  /** The section's calm verdict — reactive, as the real one is; the spec holds it. */
  const calm = ref(true);
  let unregisterGeometry: () => void = () => {};

  beforeEach(() => {
    resetWorkspaceStack();
    motion = installMotionClock();
    warns.splice(0);
    console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
    calm.value = true;
    unregisterGeometry = registerBoardGeometryProbe(() => calm.value);
  });

  afterEach(async () => {
    registerBoardCoveredByLook(undefined);
    deckDrawState.active = false;
    unregisterGeometry();
    abortRemotePlacements();
    clearRemoteRevealHolds();
    resetBoardSpaceGeometry();
    await motion.advance(100);
    motion.uninstall();
    console.warn = realWarn;
  });

  it('a landing that THROWS is its run\'s failed end, said once: the queue goes on, its tile and cube show, the block falls', async () => {
    const leaked: Array<unknown> = [];
    const watch = (reason: unknown): void => void leaked.push(reason);
    process.on('unhandledRejection', watch);
    try {
      // The board's cover is asked of a probe the shell registers; its FIRST answer throws (the first landing's look).
      let looks = 0;
      registerBoardCoveredByLook(() => {
        looks++;
        if (looks === 1) {
          throw new Error('a look at the board that threw');
        }
        return false;
      });
      stageRemotePlacements([space('61'), space('62')], [
        space('61', {tileType: TileType.CITY, color: 'blue'}),
        space('62', {tileType: TileType.GREENERY, color: 'blue'}),
      ], {gamePhase: 'action'});
      expect(remotePlacementState.queued, 'both landings queued').eq(2);

      await motion.until(() => !isRemoteRevealHeld('62') && !remotePlacementState.draining, 'the landing behind the one that threw lands', 4000);
      expect(remotePlacementState.queued, 'the queue drained').eq(0);
      expect(remoteLandingOwed(), 'nothing is owed: the viewer\'s grid is not held behind a landing that will never come').is.false;
      expect(isRemotePlacementActive(), 'no blocking hold stands').is.false;
      expect(isRemoteRevealHeld('61'), 'the failed landing\'s tile shows').is.false;
      expect(cubePhase('61' as SpaceId), 'its cube is set down with it').eq('rest');
      expect(warns.filter((line) => line.startsWith('[flow]') && line.includes('tile-placement-remote:landing 61') && line.includes('threw')),
        'the throw is said once, by the landing\'s run').to.have.length(1);
    } finally {
      process.off('unhandledRejection', watch);
    }
    expect(leaked.map(String), 'the throw reached the kernel — never an unhandled rejection').to.deep.eq([]);
  });

  it('a cover that comes and goes, lap after lap, never renews the landing\'s safety: the stage ends it, every tile and cube shown', async () => {
    calm.value = false; // the board's coordinate space never comes to rest between two covers
    stageRemotePlacements([space('71'), space('72')], [
      space('71', {tileType: TileType.CITY, color: 'blue'}),
      space('72', {tileType: TileType.CITY, color: 'blue'}),
    ], {gamePhase: 'action'});
    await motion.until(() => remotePlacementState.awaitingGeometry, 'the first landing waits for a calm board');

    // The game's own scene (the deck dealing) covers the board for a moment, then lets it go — again and again.
    let laps = 0;
    while (remotePlacementState.queued > 0 && motion.now() < 90_000) {
      await motion.advance(1000);
      if (remotePlacementState.queued === 0) {
        break;
      }
      deckDrawState.active = true;
      await motion.until(() => remotePlacementState.waitingForBoard || remotePlacementState.queued === 0, 'the landing parks for the covered board', 2000);
      await motion.advance(200);
      deckDrawState.active = false;
      await motion.until(() => remotePlacementState.awaitingGeometry || remotePlacementState.queued === 0, 'the landing waits for a calm board again', 2000);
      laps++;
    }
    expect(laps, 'the cover came and went many times').to.be.at.least(8);
    expect(remotePlacementState.queued, `ended by the stage's safety after ${laps} laps (${motion.now()} ms) — never kept for ever`).eq(0);
    expect(motion.now(), 'inside the landing\'s ONE safety plus the time it waited on purpose for the covered board').to.be.below(30_000);
    expect(['71', '72'].every((id) => !isRemoteRevealHeld(id)), 'every tile shown').is.true;
    expect(['71', '72'].map((id) => cubePhase(id as SpaceId)), 'every cube set down').deep.eq(['rest', 'rest']);
    expect(remoteLandingOwed(), 'the block falls with it').is.false;
  });

  it('the landing\'s waits are rows of ITS run, under the stage\'s — and the stage keeps no safety timer of its own', async () => {
    calm.value = false;
    stageRemotePlacements([space('81')], [space('81', {tileType: TileType.GREENERY, color: 'blue'})], {gamePhase: 'action'});
    await motion.until(() => remotePlacementState.awaitingGeometry, 'the landing waits for a calm board');
    const rows = waitTable();
    expect(rows.filter((row) => row.owner.startsWith('task:tile-placement-remote:landing 81#') && row.family === 'condition').length,
      'the wait for a calm board is a row of the landing\'s run').eq(1);
    expect(rows.filter((row) => row.owner.startsWith('task:tile-placement-remote:landing 81#') && row.family === 'promise').map((row) => (row.boundMs ?? 0) > 0),
      '…bounded by what is left of the landing\'s safety').deep.eq([true]);
    expect(rows.filter((row) => row.owner.startsWith('scene:tile-placement-remote#') && row.family === 'timer'),
      'no timer of the stage stands beside it').deep.eq([]);
    calm.value = true;
    await motion.until(() => remotePlacementState.queued === 0 && !remotePlacementState.draining, 'the landing lands on the calm edge');
    expect(waitTable().filter((row) => row.owner.includes('tile-placement-remote')), 'and nothing of the stage stands after it').deep.eq([]);
  });
});
