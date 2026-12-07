import {expect} from 'chai';
import {watch} from 'vue';
import {
  armHydroMarkerTraversal, detectHydroMarker, enableHydroStepTrace, endHydroMarker, hydroMarkerState, hydroStepTrace, hydroTraversalPending,
  noteHydroLandPresence, registerHydroMarkerHandle, resetHydroMarker, runHydroMarker,
} from '@/client/console/hydroMarker/consoleHydroMarker';
import {waitTable} from '@/client/console/kernel/flowScope';
import {__resetMotionTokensForTesting, motionCeilingMs, motionScale, setMotionSpeedPreset} from '@/client/components/motion/motionTokens';
import {FakeLocalStorage} from '../components/FakeLocalStorage';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * THE WALK WAITS FOR ITS PRESENTED CARD'S EXIT AS A WAIT OF ITS RUN, BOUNDED BY THE LEAVE'S CEILING (FREEZE ZERO,
 * stage 3 — «every wait bounded and owned»).
 *
 * A Hydronetwork walk that pays a card on stage (pos 9) may not glide its next leg over a face still saying goodbye: the
 * section reports the card's presence, and the walk waits for the leave to report its end. That wait was a raw
 * single-slot waiter whose only bound was the plan's progress net: a leave that never reported (a leave hook that never
 * ran) stood the marker on its cell for thirty seconds and then ABORTED the whole walk — the plan dropped, the cursor
 * snapped to the server's truth: «завис и отлип сам».
 *
 * Now it is a wait of the walk's run (`scene:hydro-marker`) and a node of the wait graph, bounded by the leave's own
 * ceiling (`motionCeilingMs` of the 240 ms leave, plus the report's slack — never shrunk by a faster motion setting); a
 * leave that never reports is said once (`[wait-graph] ceiling hydro-marker:land-exit …`) and the walk goes on, degraded.
 */
/** The leave's ceiling at the setting that stands (×1 and faster: 240 + 1000 ms). */
const leaveCeilingMs = (): number => motionCeilingMs(240) + 1000;

describe('the Hydronetwork walk — the presented card\'s exit is a bounded wait of the walk', () => {
  let motion: MotionClock;
  let storage: FakeLocalStorage;
  const warns: Array<string> = [];
  const realWarn = console.warn;
  let stopDirector: () => void = () => {};

  /** The director the layer registers, landing and releasing at once — one per glide (the nonce re-registers it). */
  function autoDirector(): () => void {
    const serve = () => registerHydroMarkerHandle({
      lock: (onLand) => onLand(),
      release: (onGone) => onGone(),
      skip: () => {},
    });
    serve();
    return watch(() => hydroMarkerState.nonce, () => serve());
  }

  /** A walk 8 → 9 → 10 whose stage-9 card stands on stage: the cell resolved, the cursor moved past it. */
  async function walkPastThePresentedCard(): Promise<void> {
    hydroMarkerState.reducedMotion = true;
    noteHydroLandPresence(9, true);
    armHydroMarkerTraversal(8, [
      {position: 9, transfers: []},
      {position: 10, transfers: []},
    ], 'blue');
    detectHydroMarker();
    await runHydroMarker();
    endHydroMarker();
    await motion.until(() => hydroMarkerState.planCursor === 1, 'the cell resolved, the cursor moved past it');
  }

  /** The ceiling's lines — and any word of the kernel about the walk's run. */
  const ceilingLines = (): Array<string> => warns.filter((line) => line.startsWith('[wait-graph] ceiling hydro-marker:land-exit') ||
    (line.startsWith('[flow]') && line.includes('scene:hydro-marker')));

  beforeEach(() => {
    storage = new FakeLocalStorage();
    FakeLocalStorage.register(storage);
    __resetMotionTokensForTesting();
    resetHydroMarker();
    motion = installMotionClock();
    warns.splice(0);
    console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
    enableHydroStepTrace(true);
    stopDirector = autoDirector();
  });

  afterEach(async () => {
    stopDirector();
    noteHydroLandPresence(9, false);
    resetHydroMarker();
    enableHydroStepTrace(false);
    await motion.advance(1000);
    motion.uninstall();
    console.warn = realWarn;
    __resetMotionTokensForTesting();
    FakeLocalStorage.deregister(storage);
    document.documentElement.style.removeProperty('--motion-scale');
  });

  it('a card whose leave NEVER reports costs its leave\'s ceiling, said once — the walk goes on, never aborted', async () => {
    await walkPastThePresentedCard();
    const since = motion.now();
    // Nobody ever reports the card's leave.
    await motion.until(() => !hydroTraversalPending(), 'the walk goes on past a leave that never reports', 4000);
    expect(motion.now() - since, 'inside the leave\'s ceiling').to.be.at.most(leaveCeilingMs() + 100);
    expect(hydroMarkerState.settledPosition, 'the next leg glided and settled').eq(10);
    expect(hydroStepTrace(), 'the walk completed').to.include('traversal:complete');
    expect(hydroStepTrace().filter((event) => event === 'traversal:stalled' || event === 'traversal:abort'), 'never aborted').deep.eq([]);
    expect(ceilingLines(), 'the lost leave is said once, by its node\'s ceiling').to.have.length(1);
    expect(ceilingLines()[0]).to.include('stage 9');
  });

  it('the wait is a row of the WALK\'s run, bounded by the leave\'s ceiling — the leave\'s report ends it, and nothing of the walk outlives it', async () => {
    await walkPastThePresentedCard();
    const rows = waitTable().filter((row) => row.owner.startsWith('scene:hydro-marker#') && row.what.includes('stage 9'));
    expect(rows.map((row) => `${row.family} ≤${row.boundMs}`), 'one row of the walk').deep.eq([`condition ≤${leaveCeilingMs()}`]);
    noteHydroLandPresence(9, false);
    await motion.until(() => !hydroTraversalPending(), 'the walk ends on the leave\'s report');
    expect(hydroMarkerState.settledPosition).eq(10);
    expect(waitTable().filter((row) => row.owner.startsWith('scene:hydro-marker')), 'nothing of the walk stands after it').deep.eq([]);
    expect(ceilingLines(), 'a reported leave says nothing').deep.eq([]);
  });

  it('the bound is a CEILING: at a faster motion setting a leave that reports late, inside the ×1 ceiling, is still waited for', async () => {
    setMotionSpeedPreset('swift');
    expect(motionScale(), 'a faster motion setting').to.be.lessThan(1);
    await walkPastThePresentedCard();
    const nonce = hydroMarkerState.nonce;
    // Past a bound shrunk with the motion (0.65 × 240 + 1000 ms), inside the true one (240 + 1000 ms).
    await motion.advance(1200);
    expect(hydroMarkerState.nonce, 'no next leg yet: the card is still leaving').eq(nonce);
    expect(hydroTraversalPending()).is.true;
    noteHydroLandPresence(9, false);
    await motion.until(() => !hydroTraversalPending(), 'the walk ends on the leave\'s report');
    expect(hydroMarkerState.settledPosition).eq(10);
    expect(ceilingLines(), 'the ceiling never cut a leave that reported').deep.eq([]);
  });
});
