import {expect} from 'chai';
import {ref} from 'vue';
import {SpaceModel} from '@/common/models/SpaceModel';
import {TileType} from '@/common/TileType';
import {
  abortRemotePlacements, registerBoardCoveredByLook, REMOTE_STAGE_SAFETY_MS, remotePlacementState, stageRemotePlacements,
} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {clearRemoteRevealHolds, isRemoteRevealHeld} from '@/client/console/tilePlacement/remoteRevealHold';
import {registerTilePlacementStage} from '@/client/console/tilePlacement/consoleTilePlacement';
import {TileStageEls} from '@/client/console/tilePlacement/tilePlacementDirector';
import {BOARD_GEOMETRY_CEILING_MS, registerBoardGeometryProbe, resetBoardSpaceGeometry} from '@/client/console/boardSpaceGeometry';
import {resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {FlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {__resetFrameWitnessForTesting} from '@/client/console/kernel/frameWitness';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {causeOf} from '@/common/diagnostics/cause';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * ANOTHER SEAT's LANDING IS A MOTION — and its bound is judged against the frames the page painted (law 25; the kernel's
 * `wait` judges a wait of the `motion` family so — `flowScope.ts`).
 *
 * The nightly monkey's `hidden` pass on main (run 48360584475 on e4d429ab83 — `parliament-bot-chair`) named a NEW defect
 * class: «bound task:tile-placement-remote:landing 63#3 — «the landing on 63» did not come in 14948 ms; the wait ended on
 * its bound». The bot's tile was staged and its landing began while the page stood hidden (264 326 → 281 105), and its
 * bound fell inside that spell (265 443 → 280 391): a flight that cannot fly on a page that does not paint, ended — as
 * designed — by the landing's safety, every held tile shown at once. The line was a DEFECT only because the landing's
 * wait was declared a plain promise: the kernel never asked the page's frames about it.
 *
 * Here the landing spends most of its ONE safety on a board whose geometry never comes to rest between two covers (the
 * blink of `remoteStageSafetyClock.spec`), so its flight starts with about a second of the safety left — less than the
 * flight's own beat — and the page goes away (or the tween stops) the moment it starts.
 */
function space(id: string, over: Partial<SpaceModel> = {}): SpaceModel {
  return {id, x: 0, y: 0, spaceType: 'land', bonus: [], ...over} as unknown as SpaceModel;
}

/** One macrotask: the promise chains and Vue's scheduler settle. */
function settleTasks(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

describe('a remote landing\'s bound — judged against the frames the page painted', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(60_000);
  let motion: MotionClock;
  let hidden = false;
  const parked: Array<() => void> = [];
  const calm = ref(false);
  const covered = ref(false);
  const said: Array<string> = [];
  const warn = console.warn;
  const teardown: Array<() => void> = [];
  const perLanding = motionCeilingMs(BOARD_GEOMETRY_CEILING_MS);
  const safety = motionCeilingMs(REMOTE_STAGE_SAFETY_MS);
  const bounds = (): Array<string> => said.filter((line) => line.startsWith('[flow] bound task:tile-placement-remote:landing 51#'));

  /** The kernel's clock alone — GSAP's root is not rendered: the tile's tween does not move. */
  async function kernelOnly(ms: number): Promise<void> {
    for (let left = ms; left > 0; left -= 100) {
      motion.flow.advance(Math.min(100, left));
      await settleTasks();
    }
  }

  /**
   * Stage red's city on 51 over a board whose geometry keeps moving and whose cover BLINKS: every blink ends the geometry
   * wait it interrupts and starts a new one, and nothing is excused — the landing's safety is spent until about
   * `leftMs` of it remain; then the board comes to rest and the flight starts.
   */
  async function flyWithLittleSafetyLeft(leftMs: number): Promise<void> {
    stageRemotePlacements([space('51')], [space('51', {tileType: TileType.CITY, color: 'red'})], {gamePhase: 'action'});
    const blinkEvery = Math.round(perLanding / 3);
    let elapsed = 0;
    while (elapsed + blinkEvery < safety - leftMs) {
      await motion.advance(blinkEvery);
      elapsed += blinkEvery;
      expect(remotePlacementState.awaitingGeometry, 'the landing waits for a calm board').is.true;
      covered.value = true;
      for (let i = 0; i < 200 && !remotePlacementState.waitingForBoard; i++) {
        await Promise.resolve();
      }
      expect(remotePlacementState.waitingForBoard, 'the landing parked for the covered board').is.true;
      covered.value = false;
    }
    await motion.advance(safety - leftMs - elapsed);
    expect(remotePlacementState.awaitingGeometry, 'still waiting for a calm board, inside its ceiling').is.true;
    expect(isRemoteRevealHeld('51'), 'the tile is still held').is.true;
  }

  beforeEach(() => {
    resetWorkspaceStack();
    motion = installMotionClock();
    hidden = false;
    parked.length = 0;
    // A PAGE WHOSE FRAMES CAN STOP — a hidden tab: the clock goes on, no frame is painted until it is shown again.
    const page: FlowClock = {...motion.flow, nextFrame: (fn) => (hidden ? (parked.push(fn), () => {}) : motion.flow.nextFrame(fn))};
    setFlowClock(page);
    __resetFrameWitnessForTesting();
    calm.value = false;
    covered.value = false;
    said.splice(0);
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
    teardown.push(registerBoardGeometryProbe(() => calm.value));
    registerBoardCoveredByLook(() => covered.value);
    // A measurable cell (JSDOM reports every rect 0×0) and the stage's remote proxy set: the landing really flies.
    const cell = document.createElement('div');
    cell.className = 'board-space';
    cell.setAttribute('data_space_id', '51');
    cell.getBoundingClientRect = () => ({x: 400, y: 300, left: 400, top: 300, right: 446, bottom: 351, width: 46, height: 51, toJSON: () => ({})} as DOMRect);
    document.body.appendChild(cell);
    teardown.push(() => cell.remove());
    const tile = document.createElement('div');
    document.body.appendChild(tile);
    teardown.push(() => tile.remove());
    const els: TileStageEls = {
      tile, edge: undefined, touch: undefined, shadow: undefined, bonusIcons: [], aresPulses: [], splash: undefined,
      depart: undefined, departEdge: undefined,
    };
    teardown.push(registerTilePlacementStage({els: () => undefined, remoteEls: () => els}));
  });

  afterEach(async () => {
    console.warn = warn;
    hidden = false;
    registerBoardCoveredByLook(undefined);
    abortRemotePlacements();
    clearRemoteRevealHolds();
    resetBoardSpaceGeometry();
    teardown.splice(0).reverse().forEach((undo) => undo());
    await motion.advance(100);
    motion.uninstall();
    __resetFrameWitnessForTesting();
    setFlowClock(undefined);
  });

  it('the page goes away as the tile starts its flight: the bound is the landing\'s honest end — PLANNED, with the page\'s reason; every held tile shown', async () => {
    await flyWithLittleSafetyLeft(1_300);
    hidden = true;
    calm.value = true; // the board comes to rest — the flight starts on a page nobody looks at
    await kernelOnly(2_500);
    expect(bounds(), 'the landing\'s bound said once').to.have.length(1);
    expect(bounds()[0]).to.contain('«the landing on 51» did not come in');
    expect(bounds()[0], 'the page gave the flight no frame').to.match(/\(planned: the page gave the motion \d+ of \d+ ms/);
    expect(causeOf(bounds()[0], 'warn')?.tier, 'counted, never an event').to.eq('planned');
    expect(remotePlacementState.queued, 'the stage\'s safety ended it').to.eq(0);
    expect(isRemoteRevealHeld('51'), 'its tile shown at once').is.false;
  });

  it('control — on a page that PAINTS, a flight whose tween never moves is the lost signal it always was: a DEFECT', async () => {
    await flyWithLittleSafetyLeft(1_300);
    calm.value = true; // the board comes to rest — the page paints, but the tile's tween stands
    await kernelOnly(2_500);
    expect(bounds()).to.have.length(1);
    expect(bounds()[0]).to.not.contain('(planned:');
    expect(causeOf(bounds()[0], 'warn')?.tier).to.eq('defect');
  });
});
