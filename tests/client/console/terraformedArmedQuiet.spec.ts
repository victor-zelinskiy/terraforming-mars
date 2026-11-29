/*
 * «МАРС ТЕРРАФОРМИРОВАН» — THE ARMED SCENE WAITS FOR A QUIET WORLD ON ITS EDGE (the wall-poll worklist —
 * `ceilingPollRatchet.spec`; `terraformedScene.scheduleStart`).
 *
 * The scene is armed the moment the planet is terraformed and plays once the field has told its story. That wait was
 * a probe-tick poll on a wall deadline of its own, and a field that never fell quiet let it go in silence. It is a wait
 * of the kernel now: the world falling quiet starts the scene on that edge, and a field still busy at the bound is SAID
 * (`terraformed:armed-quiet`) — the announce plays anyway, a wedged field never withholds it.
 */
import {expect} from 'chai';
import {ref} from 'vue';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {GameModel} from '@/common/models/GameModel';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {
  registerTerraformedSceneProbes, resetTerraformedScene, seedTerraformedScene, TERRAFORMED_ARMED_WAIT_MAX_MS, terraformedSceneState,
} from '@/client/console/terraformedScene/terraformedScene';
import {registerBoardBeatLiveParams, registerBoardWatchableProbe, resetBoardBeatPark} from '@/client/console/boardBeatPark';
import {resetPlanetFocus} from '@/client/console/planetFocus';

function view(over: Partial<GameModel> = {}): PlayerViewModel {
  return {
    game: {
      temperature: 8, oxygenLevel: 14, oceans: 8, venusScaleLevel: 0, isTerraformed: false, generation: 9, lastSoloGeneration: 14,
      scaleBonusClaims: {}, ...over,
    },
    players: [{color: 'red'}, {color: 'blue'}],
  } as unknown as PlayerViewModel;
}

async function microtasks(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

describe('the terraformed scene · the armed wait for a quiet world is bound to its edge', () => {
  let clock: ManualFlowClock;
  const busy = ref(true);
  const lines: Array<string> = [];
  const realWarn = console.warn;

  beforeEach(() => {
    resetTerraformedScene();
    resetBoardBeatPark();
    resetPlanetFocus();
    clock = createManualClock(0);
    setFlowClock(clock);
    busy.value = true;
    lines.splice(0);
    console.warn = (...args: Array<unknown>) => {
      lines.push(args.map(String).join(' '));
    };
    // The field's story still told (a reactive verdict — the shell's admission signals are).
    registerTerraformedSceneProbes({quiet: () => !busy.value, sectionCovered: () => false, playerOwned: () => false});
    registerBoardWatchableProbe(() => true);
    registerBoardBeatLiveParams(() => ({temperature: 8, oxygenLevel: 14, oceans: 9, venusScaleLevel: 0}));
    seedTerraformedScene(undefined, view());
  });

  afterEach(async () => {
    console.warn = realWarn;
    resetTerraformedScene();
    resetBoardBeatPark();
    resetPlanetFocus();
    registerTerraformedSceneProbes(undefined);
    clock.advance(TERRAFORMED_ARMED_WAIT_MAX_MS * 3);
    await microtasks();
    setFlowClock(undefined);
  });

  const ceilingLine = () => lines.find((line) => line.includes('ceiling terraformed:armed-quiet'));

  it('the world falling quiet starts the scene on that edge — no clock moved, nothing said', async () => {
    expect(seedTerraformedScene(view(), view({oceans: 9, isTerraformed: true}))).to.eq(true);
    await microtasks();
    expect(terraformedSceneState.phase, 'armed while the field is busy').to.eq('armed');
    busy.value = false;
    await microtasks();
    expect(terraformedSceneState.phase, 'the quiet is the edge: the scene is under way').to.not.eq('armed');
    expect(ceilingLine(), 'nothing was late').to.eq(undefined);
  });

  it('a field that never falls quiet is SAID at the bound — and the scene plays anyway', async () => {
    seedTerraformedScene(view(), view({oceans: 9, isTerraformed: true}));
    clock.advance(TERRAFORMED_ARMED_WAIT_MAX_MS - 500);
    await microtasks();
    expect(terraformedSceneState.phase, 'inside the bound the scene stays armed').to.eq('armed');
    // (Step by step: a continuation runs between the manual clock's timers, as it does between real ones.)
    for (let t = 0; t < 2000; t += 100) {
      clock.advance(100);
      await microtasks();
    }
    expect(terraformedSceneState.phase, 'a wedged field never withholds the announce').to.not.eq('armed');
    expect(ceilingLine(), 'the wedged field is said').to.not.eq(undefined);
  });
});
