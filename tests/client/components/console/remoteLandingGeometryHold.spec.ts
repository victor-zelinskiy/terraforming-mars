import {expect} from 'chai';
import {ref} from 'vue';
import {SpaceModel} from '@/common/models/SpaceModel';
import {TileType} from '@/common/TileType';
import {
  abortRemotePlacements, isRemotePlacementActive, registerBoardCoveredByLook, remoteLandingLeadIn, remoteLandingOwed, remotePlacementState,
  REMOTE_LANDING_MAX_MS, stageRemotePlacements,
} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {clearRemoteRevealHolds, isRemoteRevealHeld} from '@/client/console/tilePlacement/remoteRevealHold';
import {BOARD_GEOMETRY_CEILING_MS, registerBoardGeometryProbe, resetBoardSpaceGeometry} from '@/client/console/boardSpaceGeometry';
import {boardSceneSettling} from '@/client/console/rewardPayoutQuiet';
import {resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {activeAnimationHoldLabels, isAnimationHoldActive, refreshAnimationHolds} from '@/client/components/presentation/animationHold';
import {isMandatoryPromptsHeld} from '@/client/components/presentation/presentationFlow';
import {AdmissionSignals, promptAdmissionBlock, PromptSurface} from '@/client/console/consolePromptAdmission';
import {WAIT_ADMISSION_BOUND_MS} from '@/client/console/waitGraph/waitGraphShellBounds';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {waitTable} from '@/client/console/kernel/flowScope';

/*
 * THE HOLD IS FOR THE FLIGHT, NEVER FOR THE WAIT — for the wait for a CALM board too (FREEZE ZERO, the box's game 3097:
 * `wait-graph/ceiling/board-geometry:stable`).
 *
 * Another seat's landing that found its board in view went on waiting for the board's coordinate space to come to
 * rest (a camera entering, a fit gliding) — and it waited holding the BLOCKING `tile-placement-remote` hold for as
 * long as the wait stood. The file's own law, written for the wait for a watchable board, was not applied to the
 * wait for a calm one. The screen-shadow of game 3097 read the `space` question «held: animation-hold» on 9 looks, the
 * longest run 4 — the ceiling's four seconds.
 *
 * Three halves, all kept: the PRESENTATION's blocking hold does not stand through that wait; the board's TRUTH still
 * lands before anything new — no new surface comes alive before the tile and the feed queues behind it (the order the
 * blocking hold used to keep, now an ENTRY block, `landing-lead-in`, and a notification-only hold); and the BOARD's
 * story (the scales' drain, a yielded stack's return) still waits for the tile, as it always did (Water Export's
 * observer: 0/9 read a beat before the ocean lifted). The wait itself is a row of the landing's OWN run, on the calm
 * verdict's edge.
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

describe('another seat\'s landing waiting for a CALM board holds nothing — the board\'s story still waits for it (game 3097)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);
  let clock: ManualFlowClock;
  let unregister: () => void = () => {};
  /** The section's calm verdict — a reactive value, as the real one is (`boardGeometryCalm`). */
  const calm = ref(false);

  beforeEach(() => {
    resetWorkspaceStack();
    clock = createManualClock(0);
    setFlowClock(clock);
    calm.value = false;
    unregister = registerBoardGeometryProbe(() => calm.value);
  });

  afterEach(async () => {
    unregister();
    abortRemotePlacements();
    clearRemoteRevealHolds();
    resetBoardSpaceGeometry();
    await microtasks();
    clock.advance(60_000);
    await microtasks();
    setFlowClock(undefined);
  });

  it('the camera still moves under a board in view: the landing waits WITHOUT the blocking hold, and lands on the calm edge', async () => {
    stageRemotePlacements([space('41')], [space('41', {tileType: TileType.GREENERY, color: 'blue'})], {gamePhase: 'action'});
    // The first look (one tick), then the board is in view and its coordinate space still moves.
    await advance(clock, 400);
    expect(remotePlacementState.queued, 'the greenery is owed to the board').eq(1);
    expect(remotePlacementState.waitingForBoard, 'not parked — the board is in view').is.false;
    expect(remoteLandingOwed(), 'a landing is owed: the viewer\'s own grid stays held behind it (invariant 16)').is.true;

    expect(isRemotePlacementActive(), 'THE HOLD IS FOR THE FLIGHT — nothing flies while the board comes to rest').is.false;
    refreshAnimationHolds();
    expect(activeAnimationHoldLabels(), 'no BLOCKING hold stands for a wait').to.not.include('tile-placement-remote[blocking]');
    expect(isMandatoryPromptsHeld(), 'the presentation is not held by the wait').is.false;
    // …YET THE BOARD's TRUTH STILL LANDS FIRST: the feed queues behind the tile it is about (a notification-only hold
    // of the lead-in — it holds no mandatory surface), and no NEW surface comes alive before it (the admission's
    // `landing-lead-in` — `consolePromptAdmission.spec`).
    expect(activeAnimationHoldLabels(), 'the feed waits for the tile').to.include('tile-placement-remote:lead-in[notification-only]');
    expect(boardSceneSettling(), '…and the board\'s story still waits for the tile, as before').is.true;

    const rows = waitTable().filter((row) => /tile-placement-remote/.test(row.owner) && row.family === 'condition');
    expect(rows.map((row) => row.what), 'the wait is a row of the landing\'s own run, on the calm verdict — never a poll of the session\'s')
      .to.have.length(1);

    // The camera settles: the edge itself ends the wait — no clock has to move for it.
    calm.value = true;
    await microtasks();
    await advance(clock, 200);
    expect(remotePlacementState.queued, 'landed (degraded: no measurable cell in jsdom)').eq(0);
    expect(isRemoteRevealHeld('41')).is.false;
    expect(isRemotePlacementActive()).is.false;
    expect(boardSceneSettling()).is.false;
    expect(activeAnimationHoldLabels(), 'the feed flows again').to.not.include('tile-placement-remote:lead-in[notification-only]');
  });

  /** The admission's signals as the shell builds them, from the modules this road moves (no placement live yet). */
  function signals(): AdmissionSignals {
    return {
      revealOpen: false, revealPending: false, playedHero: false, tileHero: false, cardArrival: false, boardBonus: false,
      cardDiscard: false, presentation: isMandatoryPromptsHeld(), announceGate: false, stageGated: false,
      anyAnimation: isAnimationHoldActive(), boardStory: false, remoteLanding: remoteLandingOwed(),
      landingLeadIn: remoteLandingLeadIn(), tableAnswer: false,
    };
  }
  const FAMILIES: ReadonlyArray<PromptSurface> = ['host', 'section', 'standaloneModal', 'scene', 'placement', 'followUp', 'scaleBonus'];
  /** The shell's «the placement takes the board for the landing» (`placementController.placementTakesBoardForLanding`). */
  const placementTakesBoard = (): boolean => promptAdmissionBlock('placement', signals()) === 'remote-landing';

  /*
   * GAME 3097's OWN ROAD, at the modules: the viewer's `space` question is pending (the camera comes in for it), another
   * seat's tile waits on the board in view for a calm coordinate space — then A «Вернуться к заседанию» restores a
   * parked sitting over the board. While the board is in view nothing new comes alive before the tile and the shell's
   * edge does NOT rise (it closes the player's layers and yields the stack — never over a board the player already
   * sees); when the restore covers the board the landing parks, and THAT is the edge — the stack yields for the tile, as
   * it always did. Without the lead-in the edge rose at the start of every such wait and never at the park.
   */
  it('game 3097\'s road: over a board in view nothing new overtakes the tile and the placement never takes the board; the park is the edge', async () => {
    const covered = ref(false);
    registerBoardCoveredByLook(() => covered.value);
    try {
      expect(WAIT_ADMISSION_BOUND_MS['remote-landing'], 'and its bound on a landing covers both of the landing\'s own ceilings').to.be.at.least(REMOTE_LANDING_MAX_MS);
      expect(WAIT_ADMISSION_BOUND_MS['landing-lead-in'], 'the graph\'s bound covers the wait\'s ceiling at the slowest motion setting')
        .to.be.at.least(BOARD_GEOMETRY_CEILING_MS * 2);
      stageRemotePlacements([space('42')], [space('42', {tileType: TileType.CITY, color: 'blue'})], {gamePhase: 'action'});
      await advance(clock, 400);
      expect(remotePlacementState.awaitingGeometry, 'the landing waits on the board in view for a calm board').is.true;
      expect(placementTakesBoard(), 'the placement does not take a board the player already sees').is.false;
      for (const family of FAMILIES) {
        expect(promptAdmissionBlock(family, signals()), `${family}: nothing new comes alive before the tile`).to.equal('landing-lead-in');
      }
      expect(remoteLandingLeadIn()).is.true;

      // A restores the parked sitting: the board is covered, the landing parks for it.
      covered.value = true;
      await advance(clock, 32);
      expect(remotePlacementState.waitingForBoard, 'parked for the covered board').is.true;
      expect(remoteLandingLeadIn(), 'a parked landing has no lead-in').is.false;
      expect(isAnimationHoldActive(), 'a parked landing holds nothing at all').is.false;
      expect(placementTakesBoard(), 'THE PARK IS THE EDGE: the placement takes the board for the tile').is.true;

      // The stack yields — the board is back; the landing takes its stage again and lands on the calm edge.
      covered.value = false;
      await advance(clock, 800);
      expect(remotePlacementState.waitingForBoard).is.false;
      calm.value = true;
      await advance(clock, 400);
      expect(remotePlacementState.queued, 'landed').eq(0);
      expect(isRemoteRevealHeld('42')).is.false;
      expect(remoteLandingLeadIn()).is.false;
    } finally {
      registerBoardCoveredByLook(undefined);
    }
  });
});
