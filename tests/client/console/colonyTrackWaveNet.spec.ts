/*
 * A LAW'S WAVE OVER EVERY TRACK — ITS NET IS A CEILING OVER A MOTION (FREEZE ZERO, stage 3 · FLAKE ZERO Ф4, class N —
 * `requestColonyTrackWave` in `src/client/console/colonyTrade/consoleColonyTrade.ts`).
 *
 * The wave's net stands PAST the plan's whole length and past the layer's own stand for a table still being hosted
 * (`ConsoleColonyTradeLayer` waits up to `motionCeilingMs(6 s)` for it — never shrunk). It was `motionMs(plan + 8 s)`:
 * at a FASTER motion setting (the swift preset ×0.65, the functional e2e's `?motion=0.5`) it shrank under that stand, and
 * a table that stood late — inside the layer's own stand — had its wave ended by the net in the middle of its glides
 * (every hold released at once, the markers torn down in the air). The net is `motionCeilingMs` now, on the motion's own
 * clock, and the wave is a node of the wait graph: met by its landing, said by its net.
 *
 * The unit page is `about:blank`, so the URL's `?motion=0.5` cannot be given here: the faster setting is the product's own
 * swift preset (×0.65) — the same arithmetic, the same defect. Both clocks are the spec's (`installMotionClock`).
 */
import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {gsap} from 'gsap';
import {globalConfig} from '../components/getLocalVue';
import {FakeLocalStorage} from '../components/FakeLocalStorage';
import {installMotionClock, MotionClock} from '../testing/motionClock';
import {ColonyName} from '@/common/colonies/ColonyName';
import {__resetMotionTokensForTesting, motionScale, setMotionSpeedPreset} from '@/client/components/motion/motionTokens';
import {trackWavePlan} from '@/client/console/colonyTrade/colonyTradeModel';
import {colonyTrackWaveState, finishColonyTrackWave, requestColonyTrackWave, resetColonyTrade} from '@/client/console/colonyTrade/consoleColonyTrade';
import {ceilingStats, resetCeilingStats} from '@/client/console/waitGraph/ceilingWait';
import ConsoleColonyTradeLayer from '@/client/components/console/colonyTrade/ConsoleColonyTradeLayer.vue';

/** Two tiles, two steps each — a law's wave (RX29). */
const MOVES = [
  {colony: ColonyName.LUNA, before: 1, after: 3},
  {colony: ColonyName.TRITON, before: 0, after: 2},
];
const PLAN = trackWavePlan(MOVES, {reduced: false, rhythm: 'wave'});

/** The layer's own stand for a table still being hosted (`TRACK_WAVE_STANDING_WAIT_MS` through `motionCeilingMs`). */
const LAYER_STAND_MS = 6_000;

/**
 * The colonies frame is still being hosted when the wave is requested: its table stands this late — inside the layer's
 * own stand for it, so the layer plays the wave in full.
 */
const TABLE_STANDS_AT_MS = 5_500;

describe('a law\'s wave over every track — its net is a ceiling over the motion', () => {
  let motion: MotionClock;
  let storage: FakeLocalStorage;
  let wrapper: {unmount(): void} | undefined;
  let stood: Array<HTMLElement> = [];
  /** The wait graph's ceiling lines of the wave (said once, when its net ends it). */
  const said: Array<string> = [];
  const realWarn = console.warn;

  /** A colony tile's track on the overview, measurable (JSDOM lays nothing out — the layer reads these rects). */
  function standTrack(colony: ColonyName, cells = 7): void {
    const tile = document.createElement('div');
    tile.setAttribute('data-test', `con-colony-${colony}`);
    for (let pos = 0; pos < cells; pos++) {
      const cell = document.createElement('i');
      cell.setAttribute('data-colony-track-cell', `${colony}#${pos}`);
      const left = 100 + pos * 40;
      cell.getBoundingClientRect = () => ({left, top: 300, right: left + 24, bottom: 324, width: 24, height: 24, x: left, y: 300, toJSON: () => ({})});
      tile.appendChild(cell);
    }
    document.body.appendChild(tile);
    stood.push(tile);
  }

  /** Settles the promise chains a move of the kernel's clock alone woke (no frame of the motion moves). */
  async function settle(): Promise<void> {
    for (let i = 0; i < 10; i++) {
      await Promise.resolve();
    }
  }

  beforeEach(() => {
    storage = new FakeLocalStorage();
    FakeLocalStorage.register(storage);
    __resetMotionTokensForTesting();
    setMotionSpeedPreset('swift');
    motion = installMotionClock();
    resetColonyTrade();
    resetCeilingStats();
    colonyTrackWaveState.lastFinish = '';
    said.splice(0);
    console.warn = (...args: Array<unknown>) => {
      const line = args.map(String).join(' ');
      if (line.startsWith('[wait-graph] ceiling colony-track:wave')) {
        said.push(line);
        return;
      }
      realWarn(...args);
    };
  });
  afterEach(async () => {
    finishColonyTrackWave('session');
    wrapper?.unmount();
    wrapper = undefined;
    stood.forEach((el) => el.remove());
    stood = [];
    // The last landing's glow is cleared on the session's clock after the wave — let it pass while the clocks are ours.
    await motion.advance(2_000);
    motion.uninstall();
    resetColonyTrade();
    colonyTrackWaveState.lastFinish = '';
    resetCeilingStats();
    console.warn = realWarn;
    __resetMotionTokensForTesting();
    FakeLocalStorage.deregister(storage);
    document.documentElement.style.removeProperty('--motion-scale');
  });

  it('a HEALTHY wave whose table stands late, inside the layer\'s own stand, lands and is read — the net never cuts it', async () => {
    expect(motionScale(), 'a faster motion setting').to.be.lessThan(1);
    wrapper = mount(ConsoleColonyTradeLayer, {global: {...globalConfig.global, stubs: {ConsoleCardFaceLite: true}}});
    let resolved = false;
    void requestColonyTrackWave(MOVES, {reduced: false}).then(() => {
      resolved = true;
    });
    await motion.advance(TABLE_STANDS_AT_MS);
    expect(colonyTrackWaveState.active, 'the layer still stands for its table').to.eq(true);
    standTrack(ColonyName.LUNA);
    standTrack(ColonyName.TRITON);
    await motion.until(() => !colonyTrackWaveState.active, 'the wave\'s end', 10_000);
    expect(colonyTrackWaveState.lastFinish, 'every marker landed and the table was read — the net did not end it').to.eq('landed');
    expect(resolved, 'the caller\'s answer is given').to.eq(true);
    expect(ceilingStats.met, 'its node of the wait graph met its landing').to.eq(1);
    expect(ceilingStats.hits, 'no ceiling').to.eq(0);
    expect(said).to.deep.eq([]);
  });

  it('a wave that never lands ends on its net — never before the layer\'s stand and the whole plan — and the wait graph says so', async () => {
    // No layer: nothing will ever land it.
    let resolved = false;
    void requestColonyTrackWave(MOVES, {reduced: false}).then(() => {
      resolved = true;
    });
    await motion.advance(LAYER_STAND_MS + PLAN.totalMs);
    expect(colonyTrackWaveState.active, 'a table standing at the end of the layer\'s stand could still play it whole').to.eq(true);
    await motion.until(() => !colonyTrackWaveState.active, 'the wave\'s net', 10_000);
    expect(colonyTrackWaveState.lastFinish).to.eq('net');
    expect(resolved, 'the caller is let go').to.eq(true);
    expect(ceilingStats.recent.map((hit) => hit.id)).to.deep.eq(['colony-track:wave']);
    expect(ceilingStats.met).to.eq(0);
    expect(said).to.have.length(1);
    expect(said[0]).to.contain(`did not come in ${ceilingStats.recent[0].maxMs} ms`);
  });

  it('the net rides the MOTION clock: the kernel\'s clock running ahead of a starved motion never ends the wave', async () => {
    void requestColonyTrackWave(MOVES, {reduced: false});
    const t0 = gsap.globalTimeline.time();
    // GSAP books a starved frame short (`lagSmoothing`): the wall — the kernel's clock — runs far past the net's time
    // (and stays under the hold registry's own ceiling).
    motion.flow.advance(30_000);
    await settle();
    expect(colonyTrackWaveState.active, 'the motion has not had its time').to.eq(true);
    // The motion's clock reaches the net.
    gsap.globalTimeline.time(t0 + 30);
    await settle();
    expect(colonyTrackWaveState.active).to.eq(false);
    expect(colonyTrackWaveState.lastFinish).to.eq('net');
    expect(said).to.have.length(1);
  });
});
