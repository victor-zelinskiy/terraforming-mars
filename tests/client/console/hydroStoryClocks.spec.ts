import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {Resource} from '@/common/Resource';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardReactionRecord} from '@/common/models/CardReactionModel';
import {clearPanelRewardHold} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {resetCardReactions, seedCardReactionHolds, snapshotRailHolds} from '@/client/console/cardReaction/cardReactionDirector';
import {cardReactionState} from '@/client/console/cardReaction/cardReactionStage';
import {resetReactionIdentity} from '@/client/console/cardReaction/reactionIdentity';
import {resetReactionTold} from '@/client/console/cardReaction/reactionToldOnStage';
import {HydroCommitRecord, hydroFlowState, resetHydroFlow} from '@/client/console/hydroFlow/consoleHydroFlow';
import {hydroMarkerState, resetHydroMarker} from '@/client/console/hydroMarker/consoleHydroMarker';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {ceilingStats} from '@/client/console/waitGraph/ceilingWait';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/** The clocks a row waits on — the kernel's and GSAP's, driven by the row (`motionClock`), never the wall's. */
let motion: MotionClock;

/*
 * The chain waits for the Hydronetwork's story: the marker's own motion, and the player at a stop of the traversal. The
 * walks of `console-hydro-stage-bound-repeat` ended that wait now on the player's bound, now on the story's (a defect):
 * one clock ran through both. The rule itself is `hydroStoryStep` (`cardReactionModel.spec`); here the real director
 * keeps it — a real chain, the page's clock and the kernel's frames driven by hand, the flow's facts placed by state.
 */
const BLUE = 'blue';

function view(reactions: ReadonlyArray<CardReactionRecord>): PlayerViewModel {
  return {id: 'p-viewer', thisPlayer: {color: BLUE, tableau: []}, game: {cardReactions: reactions}} as unknown as PlayerViewModel;
}

function record(seq: number): CardReactionRecord {
  return {seq, root: {}, owner: BLUE, kind: 'card', card: CardName.POSEIDON, channel: 'card-played', printedEffect: 0,
    impacts: [{kind: 'production', resource: Resource.MEGACREDITS, amount: 1, to: BLUE}]};
}

describe('the chain waits for the Hydronetwork — the player at a stop and the story\'s own motion have a clock each', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  const realNow = performance.now;
  let clock: ManualFlowClock;
  let ahead = 0;
  let hitsBefore = 0;

  /** `seconds` of the page's clock, half a second to a frame. */
  const pass = async (seconds: number): Promise<void> => {
    for (let i = 0; i < seconds * 2; i++) {
      ahead += 500;
      clock.advance(16);
      await motion.advance(2);
    }
  };
  /** Frames, with the page's clock standing, until the chain stands where the test needs it. */
  const frames = async (until: () => boolean): Promise<boolean> => {
    for (let i = 0; i < 200 && !until(); i++) {
      clock.advance(16);
      await motion.advance(2);
    }
    return until();
  };
  const ended = (): Array<string> => ceilingStats.recent.slice(ceilingStats.recent.length - (ceilingStats.hits - hitsBefore))
    .map((hit) => hit.id).filter((id) => id.startsWith('card-reaction:'));
  /** The traversal parks on a stop the player answers · its marker walks on. */
  const park = (): void => {
    hydroMarkerState.planPaused = true;
  };
  const walk = (): void => {
    hydroMarkerState.planPaused = false;
  };
  const atTheStop = (): boolean => cardReactionState.phase === 'waiting' && cardReactionState.waitingOnPlayer.includes('parked on a stop');
  const waitsForTheStory = (): boolean => cardReactionState.phase === 'waiting' && cardReactionState.waitingOnPlayer === '' && cardReactionState.waitingOnOther;

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    ahead = 0;
    performance.now = () => realNow.call(performance) + ahead;
    ceilingStats.recent.splice(0);
    hitsBefore = ceilingStats.hits;
    hydroFlowState.commit = {phase: 'resolving', kind: 'plain'} as HydroCommitRecord;
    hydroMarkerState.planCursor = 1;
    park();
  });

  afterEach(() => {
    performance.now = realNow;
    resetCardReactions();
    resetReactionTold();
    resetReactionIdentity();
    clearPanelRewardHold();
    resetHydroMarker();
    resetHydroFlow();
    setFlowClock(undefined);
  });

  async function chainAtTheStop(seq: number): Promise<void> {
    seedCardReactionHolds(view([]), view([record(seq)]), snapshotRailHolds());
    expect(await frames(atTheStop), `the chain waits on the player at the stop (phase ${cardReactionState.phase})`).eq(true);
  }

  afterEach(() => {
    motion.uninstall();
  });

  it('eleven seconds at the stop, then the marker walks on for five: the story has its whole bound, and no wait ends on one', async () => {
    await chainAtTheStop(701);
    await pass(11);
    expect(atTheStop(), 'the player is still thinking').eq(true);
    walk();
    await pass(5);
    expect(ended(), 'no wait ended on its bound').deep.eq([]);
    expect(waitsForTheStory(), 'the chain still waits for the story').eq(true);
  });

  it('a story that stalls after the stop is still named, on a bound counted from the answer', async () => {
    await chainAtTheStop(702);
    await pass(11);
    walk();
    await pass(11);
    expect(ended(), 'eleven seconds of its own').deep.eq([]);
    await pass(2);
    expect(ended(), 'past its own bound').deep.eq(['card-reaction:hydro-story-quiet']);
  });

  it('a stop the player keeps past its bound ends on the player\'s node', async () => {
    await chainAtTheStop(703);
    await pass(13);
    expect(ended()).deep.eq(['card-reaction:hydro-stop-answered']);
  });

  it('the marker\'s walk to a stop leaves the player their whole bound', async () => {
    walk();
    seedCardReactionHolds(view([]), view([record(704)]), snapshotRailHolds());
    expect(await frames(waitsForTheStory), `the chain waits for the story (phase ${cardReactionState.phase})`).eq(true);
    await pass(8);
    park();
    await pass(11);
    expect(ended(), 'no wait ended on its bound').deep.eq([]);
    expect(atTheStop(), 'the chain still waits on the player').eq(true);
  });
});
