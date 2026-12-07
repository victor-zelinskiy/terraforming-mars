/*
 * «МАРС ТЕРРАФОРМИРОВАН» — A BEAT OF THE PHRASE IS A WAIT OF THE SCENE's RUN (FREEZE ZERO, stage 3 — every wait bounded
 * and OWNED; `terraformedScene.ts` `wait` / `waitUnskippable`).
 *
 * The scene is a run derived from its phase, and its phrase (`play()`) paces itself beat by beat. A beat was a promise
 * resolved by `run.after(ms, …, resolve)` — a RELEASE riding a pacing timer: when the run ended first (the hold's
 * ceiling, a reset, the session leaving under the scene) the timer was taken back, the promise never resolved and
 * `play()` stayed suspended for good. Nothing stood on screen (the scene's end had brought it to rest), but a
 * continuation leaked with every scene cut short. A beat is a kernel wait of the run now: the run's end SETTLES it, and
 * the phrase reads that the scene is over and leaves.
 */
import {expect} from 'chai';
import {toRaw} from 'vue';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {GameModel} from '@/common/models/GameModel';
import {waitTable} from '@/client/console/kernel/flowScope';
import {FlowTraceRecord, onFlowTrace} from '@/client/console/kernel/flowTrace';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {
  endTerraformedScene, registerTerraformedSceneProbes, resetTerraformedScene, seedTerraformedScene, skipTerraformedScene, terraformedSceneState,
} from '@/client/console/terraformedScene/terraformedScene';
import {registerBoardBeatLiveParams, registerBoardWatchableProbe, resetBoardBeatPark} from '@/client/console/boardBeatPark';
import {resetPlanetFocus} from '@/client/console/planetFocus';
import {installMotionClock, MotionClock} from '../testing/motionClock';

function view(over: Partial<GameModel> = {}): PlayerViewModel {
  return {
    game: {
      temperature: 8, oxygenLevel: 14, oceans: 8, venusScaleLevel: 0, isTerraformed: false, generation: 9, lastSoloGeneration: 14,
      scaleBonusClaims: {}, ...over,
    },
    players: [{color: 'red'}, {color: 'blue'}],
  } as unknown as PlayerViewModel;
}

const SCENE = 'scene:terraformed-scene';

/** What of the scene's run stands in the kernel's wait table (family · its bound). */
function sceneWaits(): Array<{family: string, boundMs?: number}> {
  return waitTable().filter((row) => row.owner.startsWith(SCENE)).map((row) => ({family: row.family, boundMs: row.boundMs}));
}

/**
 * THE PHRASE's CONTINUATION, SEEN: every step of `play()` after a beat begins by asking whether the scene still stands
 * (`alive()` — the scene's nonce first). The reads of the nonce on the state's raw object are counted from now on; the
 * property is given back as it was.
 */
function countNonceReads(): {reads: () => number, restore: () => void} {
  const raw = toRaw(terraformedSceneState) as {nonce: number};
  let value = raw.nonce;
  let reads = 0;
  Object.defineProperty(raw, 'nonce', {
    configurable: true, enumerable: true,
    get: () => {
      reads++;
      return value;
    },
    set: (next: number) => {
      value = next;
    },
  });
  return {
    reads: () => reads,
    restore: () => Object.defineProperty(raw, 'nonce', {configurable: true, enumerable: true, writable: true, value}),
  };
}

describe('the terraformed scene · a beat of the phrase is a wait of the scene\'s run — the run\'s end settles it, the phrase leaves', () => {
  let motion: MotionClock;
  let covered = false;
  let restoreNonce: (() => void) | undefined;
  let offTrace: (() => void) | undefined;
  const trace: Array<FlowTraceRecord> = [];

  beforeEach(() => {
    resetTerraformedScene();
    resetBoardBeatPark();
    resetPlanetFocus();
    motion = installMotionClock();
    covered = false;
    trace.splice(0);
    offTrace = onFlowTrace((record) => trace.push(record));
    registerTerraformedSceneProbes({quiet: () => true, sectionCovered: () => covered, playerOwned: () => false});
    registerBoardWatchableProbe(() => true);
    registerBoardBeatLiveParams(() => ({temperature: 8, oxygenLevel: 14, oceans: 9, venusScaleLevel: 0}));
    seedTerraformedScene(undefined, view());
  });

  afterEach(() => {
    restoreNonce?.();
    restoreNonce = undefined;
    offTrace?.();
    resetTerraformedScene();
    resetBoardBeatPark();
    resetPlanetFocus();
    registerTerraformedSceneProbes(undefined);
    endConsoleSession('the spec is over');
    motion.uninstall();
  });

  /** The planet is terraformed: the scene arms on a quiet world and recedes at once. */
  async function receding(): Promise<void> {
    expect(seedTerraformedScene(view(), view({oceans: 9, isTerraformed: true}))).to.eq(true);
    await motion.advance(16);
    expect(terraformedSceneState.phase, 'the scene recedes — its first beat stands').to.eq('recede');
  }

  it('a beat is a WAIT of the run — a motion with its own length as its bound, never a pacing timer', async () => {
    await receding();
    expect(sceneWaits(), 'the recede\'s beat (500 ms)').to.deep.eq([{family: 'motion', boundMs: 500}]);
  });

  it('the run ends mid-beat (the hold\'s ceiling): the beat is settled, and the phrase is told — it reads that the scene is over and leaves', async () => {
    await receding();
    const nonce = countNonceReads();
    restoreNonce = nonce.restore;
    endTerraformedScene('expired');
    await motion.advance(48);
    expect(nonce.reads(), 'the phrase went on from its beat: it asked whether the scene still stands').to.be.greaterThan(0);
    expect(trace.filter((r) => r.kind === 'cancel' && r.scope.startsWith(SCENE)).map((r) => r.detail.split(' — ')[0]),
      'the kernel says the beat was let go with its run').to.deep.eq(['«a beat of the terraformed scene (a press skips it)»']);
    expect(sceneWaits(), 'nothing of the scene stands').to.deep.eq([]);
    expect(terraformedSceneState.phase).to.eq('idle');
    expect(terraformedSceneState.lastEnd).to.eq('expired');
  });

  it('the SESSION ends under the scene mid-beat (a shell that died without its hooks): the scene is brought to rest, and the phrase leaves', async () => {
    beginConsoleSession();
    await receding();
    const nonce = countNonceReads();
    restoreNonce = nonce.restore;
    endConsoleSession('the game screen left');
    await motion.advance(48);
    // (Its hold goes with the session through the hold's `expire`, its run's `orphaned` behind it — either ends it.)
    expect(terraformedSceneState.phase, 'the scene is at rest').to.eq('idle');
    expect(terraformedSceneState.lastEnd).to.be.oneOf(['expired', 'orphaned']);
    expect(nonce.reads(), 'the phrase went on from its beat: it asked whether the scene still stands').to.be.greaterThan(0);
    expect(sceneWaits(), 'nothing of the scene stands').to.deep.eq([]);
  });

  it('a run that ends inside the RETURN writes nothing after it — the board stays off its stand-in, the scene at rest', async () => {
    covered = true;
    expect(seedTerraformedScene(view(), view({oceans: 9, isTerraformed: true}))).to.eq(true);
    await motion.until(() => terraformedSceneState.phase === 'focus', 'the camera comes in', 5_000);
    expect(skipTerraformedScene(), 'a press after the camera came in skips').to.eq(true);
    await motion.until(() => terraformedSceneState.phase === 'return', 'the return', 2_000);
    expect(terraformedSceneState.stage, 'the board stands in for the section through the camera\'s exit').to.eq('lit');
    endTerraformedScene('expired');
    await motion.advance(2_000);
    expect(terraformedSceneState.stage, 'no write of a scene that is over').to.eq('off');
    expect(terraformedSceneState.receded).to.eq(false);
    expect(terraformedSceneState.phase).to.eq('idle');
    expect(sceneWaits()).to.deep.eq([]);
  });

  it('a press still SKIPS the show — the beat that stands is woken, the return plays once, the scene concludes', async () => {
    expect(seedTerraformedScene(view(), view({oceans: 9, isTerraformed: true}))).to.eq(true);
    await motion.until(() => terraformedSceneState.phase === 'show', 'the show', 5_000);
    expect(skipTerraformedScene()).to.eq(true);
    await motion.advance(32);
    expect(terraformedSceneState.phase, 'the show cut short — the return at once').to.eq('return');
    await motion.until(() => terraformedSceneState.phase === 'idle', 'the scene\'s landing', 3_000);
    expect(terraformedSceneState.lastEnd).to.eq('concluded');
    expect(sceneWaits()).to.deep.eq([]);
  });
});
