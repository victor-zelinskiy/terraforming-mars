import {expect} from 'chai';
import {gsap} from 'gsap';
import {setReduceMotionOverride} from '@/client/utils/reducedMotion';
import {
  killSittingMotion, playSittingStage, resetSittingDirector, SittingDirectorContext, sittingMotionActive, SittingStageEnd,
} from '@/client/console/parliament/sittingDirector';
import {careerGrantState, CareerWalkOwed, resetCareerGrantBeat} from '@/client/console/parliament/careerGrantBeat';
import {parliamentHolds, resetParliamentHolds} from '@/client/console/parliament/parliamentDisplayHolds';
import {resetParliamentRewards} from '@/client/console/parliament/parliamentRewardBeat';
import type {AgendaWalkHooks, AgendaWalkRecordLike} from '@/client/console/parliament/agendaWalkDirector';
import {activeAnimationHoldLabels} from '@/client/components/presentation/animationHold';
import {waitTable} from '@/client/console/kernel/flowScope';
import {__resetFrameWitnessForTesting} from '@/client/console/kernel/frameWitness';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * A FINISHED RUN ENDS ITS FLIGHT WAIT (FREEZE ZERO, stage 3 — the wait census, `sittingDirector.ts`: `runBeat`,
 * `awaitFlights`, the career's `next`).
 *
 * A beat's run is AT REST only once the waves it launched have touched down (`pending`). The look at them re-armed
 * itself on the probe clock and ended only when the MODULE's run pointer moved — never on the run's own end. The hold's
 * CEILING settles a run without its kills, so a wave that never reported kept the look re-arming after the beat had
 * come to rest — and on a page's LAST beat no newer run ever comes to move the pointer: it re-armed for good.
 *
 * The wave here is a seat's walk of the Career (Reds Budget's КАРЬЕРА beat — the reward page's last when nothing else
 * is owed) whose tier never reports its landing: the tier's `skip()` (its unmount) does not call the landing hook. The
 * career's chain stood on it until the beat's ceiling too, and the ceiling ran none of its teardown: the walking seat's
 * marker stayed held and the walk's phase stood over a page at rest.
 *
 * Now the run waits AS ITS HOLD — the storyboard, then the flights, rows of the hold's scope — and the career's walks
 * are a run of that scope: whatever ends the beat ends every wait of it, and the walks' end releases what they held.
 *
 * Both clocks are the spec's (`installMotionClock`): the kernel's and GSAP's move only when the spec advances them.
 */

/** The career beat's hold ceiling (`CAREER_HOLD_CEILING_MS`), and a frame past it. */
const CAREER_CEILING_MS = 40_000;

const WALK: CareerWalkOwed = {key: 'red:2::agenda', player: 'red', from: 1, to: 2, steps: [{to: 2}], generation: 3, viewer: false};

/** The rows that stood before the row began — another spec's, on clocks of its own (never this row's to judge). */
let foreign: Array<string> = [];

/** Every row of the wait table standing now that was not there when the row began, by owner and what it waits for. */
function rows(): Array<string> {
  const before = [...foreign];
  return waitTable().map((row) => `${row.owner} «${row.what}»`).filter((row) => {
    const at = before.indexOf(row);
    if (at === -1) {
      return true;
    }
    before.splice(at, 1);
    return false;
  });
}

function sittingHolds(): Array<string> {
  return activeAnimationHoldLabels().filter((label) => label.startsWith('parliament-sitting'));
}

describe('sitting director — a finished run ends its flight wait (stage 3)', function() {
  // (Forty-odd seconds of the motion clock, driven frame by frame.)
  // eslint-disable-next-line no-invalid-this
  this.timeout(60_000);
  let clock: MotionClock;
  const mounted: Array<HTMLElement> = [];
  /** The walks the tier was asked to play — their hooks, never called back unless a row lands one. */
  let walks: Array<{record: AgendaWalkRecordLike, hooks: AgendaWalkHooks}> = [];

  /** The reward page with one seat's walk of the Career owed, the tier's walk a fake that only records it. */
  function playReward(): {ended: () => SittingStageEnd | 'pending'} {
    const root = document.createElement('div');
    document.body.appendChild(root);
    mounted.push(root);
    careerGrantState.owed.push({...WALK});
    const ctx = {root, playAgendaWalk: (record: AgendaWalkRecordLike, hooks: AgendaWalkHooks) => {
      walks.push({record, hooks});
    }} as unknown as SittingDirectorContext;
    let ended: SittingStageEnd | 'pending' = 'pending';
    void playSittingStage('reward', [], ctx, {compact: false}).then((end) => {
      ended = end;
    });
    return {ended: () => ended};
  }

  beforeEach(() => {
    resetSittingDirector();
    resetCareerGrantBeat();
    resetParliamentHolds();
    resetParliamentRewards();
    setReduceMotionOverride(false);
    // (The page's frame witness is the page's: a watch an earlier spec left standing keeps ITS frame armed on every
    // clock. This spec judges what the sitting's run leaves armed, so it starts from a page nobody watches.)
    __resetFrameWitnessForTesting();
    clock = installMotionClock();
    walks = [];
    foreign = [];
    foreign = rows();
  });

  afterEach(async () => {
    if (gsap.globalTimeline.paused()) {
      gsap.globalTimeline.resume();
    }
    resetSittingDirector();
    // (…and whatever the reset let go runs out on THIS spec's clocks — a row armed on them never stands into the next.)
    await clock.advance(100);
    resetCareerGrantBeat();
    resetParliamentHolds();
    resetParliamentRewards();
    for (const el of mounted.splice(0)) {
      el.remove();
    }
    clock.uninstall();
  });

  it('a walk that never lands: the CEILING brings the beat to rest — and nothing of its run stands or re-arms after', async () => {
    const play = playReward();
    await clock.until(() => walks.length === 1, 'the seat\'s walk is handed to the tier');
    expect(careerGrantState.current?.phase, 'the seat is walking').eq('walk');
    expect(parliamentHolds.agendaAwaits?.player, 'its marker is the walk\'s').eq('red');
    // The tier never reports the landing (its `skip()` calls no hook). The beat's hold ceiling, on the kernel's clock:
    await clock.advance(CAREER_CEILING_MS + 1_000);
    expect(play.ended(), 'the ceiling brought the reward page to rest').eq('settled');
    expect(sittingMotionActive(), 'the director is at rest').eq(false);
    expect(sittingHolds(), 'the beat\'s hold let go').deep.eq([]);
    // …AND THE RUN IS OVER: nothing of it looks for its flights any more — not now, not on a later frame.
    await clock.advance(2_000);
    expect(rows(), 'no wait of the finished run stands — its flight look ended with it').deep.eq([]);
    expect(clock.flow.pending(), 'nothing of it is armed on the kernel\'s clock either').eq(0);
  });

  it('…and the walks\' end releases what they held: the walking seat\'s marker and the walk\'s phase', async () => {
    const play = playReward();
    await clock.until(() => walks.length === 1, 'the seat\'s walk is handed to the tier');
    await clock.advance(CAREER_CEILING_MS + 1_000);
    expect(play.ended()).eq('settled');
    expect(careerGrantState.current, 'no walk is playing on a page at rest').eq(undefined);
    expect(parliamentHolds.agendaAwaits, 'the walking seat\'s marker is no longer held').eq(undefined);
    // A landing that comes after the beat ended tells nothing: the page is at rest.
    walks[0].hooks.onLanded();
    expect(careerGrantState.current, 'a late landing writes no phase').eq(undefined);
  });

  it('while the walk is in the air it is a wait OF THE BEAT — and a kill ends it at once, with everything it held', async () => {
    const play = playReward();
    await clock.until(() => walks.length === 1, 'the seat\'s walk is handed to the tier');
    expect(rows().filter((row) => row.startsWith('task:the career walks#') && row.includes('«the career walk of red to step 2')),
      'the walk\'s landing stands as a wait of the career\'s walks — a run of the beat\'s hold').to.have.length(1);
    killSittingMotion();
    await clock.advance(32);
    expect(play.ended()).eq('killed');
    expect(rows(), 'nothing of the cut beat stands').deep.eq([]);
    expect(careerGrantState.current).eq(undefined);
    expect(parliamentHolds.agendaAwaits).eq(undefined);
  });

  it('a walk that LANDS: the next seat\'s gap, then the run comes to rest on its own — no ceiling, nothing left standing', async () => {
    const play = playReward();
    await clock.until(() => walks.length === 1, 'the seat\'s walk is handed to the tier');
    walks[0].hooks.onLanded();
    expect(careerGrantState.current?.phase, 'the walk has landed').eq('landed');
    const took = await clock.until(() => play.ended() !== 'pending', 'the reward page at rest', 5_000);
    expect(play.ended()).eq('settled');
    expect(took, 'well under the beat\'s ceiling').below(5_000);
    expect(careerGrantState.current).eq(undefined);
    expect(sittingHolds()).deep.eq([]);
    expect(rows()).deep.eq([]);
  });
});
