import {expect} from 'chai';
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import {PartyName} from '@/common/turmoil/PartyName';
import {setReduceMotionOverride} from '@/client/utils/reducedMotion';
import {
  playSittingStage, resetSittingDirector, SittingDirectorContext, SittingStageEnd,
} from '@/client/console/parliament/sittingDirector';
import {careerGrantState, CareerWalkOwed, resetCareerGrantBeat} from '@/client/console/parliament/careerGrantBeat';
import {parliamentHolds, resetParliamentHolds} from '@/client/console/parliament/parliamentDisplayHolds';
import {resetParliamentRewards} from '@/client/console/parliament/parliamentRewardBeat';
import {AgendaWalkHandle, AgendaWalkHooks, AgendaWalkRecordLike, runAgendaWalk} from '@/client/console/parliament/agendaWalkDirector';
import {killParliamentFlights, setParliamentFlightsHurried} from '@/client/console/parliament/parliamentFlights';
import {abortBannerCubeStage, bannerCubeStage, BannerStageCube, bannerCubeStageUp, playBannerCubeStage} from '@/client/console/parliament/bannerCubeStage';
import {resetBannerCubeScene} from '@/client/console/parliament/bannerCubeScene';
import {waitTable} from '@/client/console/kernel/flowScope';
import {beginConsoleSession, consoleSessionLive, endConsoleSession} from '@/client/console/session/consoleSession';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * A SCENE THAT AWAITS THE PARLIAMENT'S HURRIED CLOCK WAITS AS A ROW OF ITS OWN RUN (FREEZE ZERO, stage 3 — the wait
 * census: `parliamentFlights.hurriedParliamentWait`, `agendaWalkDirector.runAgendaWalk`'s `play`,
 * `bannerCubeStage`'s `wait` and `carry`).
 *
 * A hurried beat (`scheduleHurriedParliamentBeat` — «дожать» fires it at once) is dropped UNFIRED by the scene's
 * silent teardown (`killParliamentFlights` — a stage's ceiling forcing its poses, the section's leave). A callback
 * chained on one never runs again:
 *  · the Agenda walk the sitting plays chained its lead and its gaps on that clock, so a teardown inside a lead stood
 *    the walk where it was, and whatever waited for its landing — the Career's next seat, the reward page's rest — stood
 *    until a ceiling (the beat's: forty seconds);
 *  · the banner stage («the corporation rises, the cube leaves it» — Septem Tribus:redux) raced each beat with a net of
 *    the session's beat clock, so a teardown cost the net's whole length — and a session that ended under the phrase
 *    FIRED those nets (a guaranteed release of the session): the phrase played on, act by act, over a screen that had
 *    left, and answered its caller `played`.
 * Now the hurried wait is ONE form — a wait of its owner that hears the teardown as its beat and ends with its owner —
 * the walk's pauses are waits of the walk's run, and the banner stage is a run whose end ends the wait that stands.
 *
 * Both clocks are the spec's (`installMotionClock`): the kernel's and GSAP's move only when the row advances them.
 */

const WALK: CareerWalkOwed = {key: 'red:2::agenda', player: 'red', from: 1, to: 2, steps: [{to: 2}], generation: 3, viewer: false};
const CUBE: BannerStageCube = {party: PartyName.SCIENTISTS, color: 'red', card: CardName.SEPTEM_TRIBUS_REDUX};

/** The rows of the kernel's wait table one owner family stands. */
function rowsOf(prefix: string): Array<string> {
  return waitTable().filter((row) => row.owner.startsWith(prefix)).map((row) => `${row.family} «${row.what}»`);
}

describe('the Parliament\'s hurried clock — a scene that awaits it is a wait of its own run (stage 3)', function() {
  // (Seconds of the motion clock, driven frame by frame.)
  // eslint-disable-next-line no-invalid-this
  this.timeout(60_000);
  let clock: MotionClock;
  const mounted: Array<HTMLElement> = [];

  beforeEach(() => {
    resetSittingDirector();
    resetCareerGrantBeat();
    resetParliamentHolds();
    resetParliamentRewards();
    killParliamentFlights();
    resetBannerCubeScene();
    setReduceMotionOverride(false);
    clock = installMotionClock();
  });

  afterEach(async () => {
    if (gsap.globalTimeline.paused()) {
      gsap.globalTimeline.resume();
    }
    abortBannerCubeStage();
    resetSittingDirector();
    if (consoleSessionLive()) {
      endConsoleSession('the row ended');
    }
    // (…and whatever the resets let go runs out on THIS spec's clocks — a row armed on them never stands into the next.)
    await clock.advance(100);
    setParliamentFlightsHurried(false);
    killParliamentFlights();
    resetCareerGrantBeat();
    resetParliamentHolds();
    resetParliamentRewards();
    resetBannerCubeScene();
    for (const el of mounted.splice(0)) {
      el.remove();
    }
    clock.uninstall();
  });

  describe('the Agenda walk the sitting plays (the Career\'s walk of a seat)', () => {
    /**
     * The reward page with one seat's walk of the Career owed; the tier a fake that plays the REAL walk over the hooks
     * the sitting hands it (its clock among them), with a glide that locks and a release that is gone at once.
     */
    function playCareer(trail: Array<string>, walks: Array<AgendaWalkHandle>): {ended: () => SittingStageEnd | 'pending'} {
      const root = document.createElement('div');
      document.body.appendChild(root);
      mounted.push(root);
      careerGrantState.owed.push({...WALK});
      const ctx = {root, playAgendaWalk: (record: AgendaWalkRecordLike, hooks: AgendaWalkHooks) => {
        walks.push(runAgendaWalk(record, {
          ...hooks,
          onLead: (leg) => trail.push(`lead:${leg.to}`),
          glide: (leg, onLocked) => {
            trail.push(`glide:${leg.to}`);
            onLocked();
          },
          release: (onGone) => {
            trail.push('release');
            onGone();
          },
          rewardStep: hooks.rewardStep ?? ((_leg, done) => done()),
          onLanded: () => {
            trail.push('landed');
            hooks.onLanded();
          },
        }));
      }} as unknown as SittingDirectorContext;
      let ended: SittingStageEnd | 'pending' = 'pending';
      void playSittingStage('reward', [], ctx, {compact: false}).then((end) => {
        ended = end;
      });
      return {ended: () => ended};
    }

    it('the scene\'s TEARDOWN inside the walk\'s lead is heard: the marker walks on and lands, and the page comes to rest on its own — no ceiling', async () => {
      const trail: Array<string> = [];
      const walks: Array<AgendaWalkHandle> = [];
      const play = playCareer(trail, walks);
      await clock.until(() => trail.includes('lead:2'), 'the seat\'s walk leads its first segment');
      expect(trail, 'premise: the lead stands — the marker has not left yet').deep.eq(['lead:2']);
      expect(parliamentHolds.agendaAwaits?.player, 'premise: the seat\'s marker is the walk\'s').eq('red');

      // THE WHOLE SCENE'S SILENT TEARDOWN — what a stage forcing its poses and a section's leave do: every pending
      // hurried beat is dropped UNFIRED.
      killParliamentFlights();

      const took = await clock.until(() => play.ended() !== 'pending', 'the reward page at rest — the walk went on past the teardown', 5_000);
      expect(took, 'well under the beat\'s forty-second ceiling').below(5_000);
      expect(play.ended()).eq('settled');
      expect(trail, 'the walk went on from its lead: it glided, released and landed').deep.eq(['lead:2', 'glide:2', 'release', 'landed']);
      expect(walks[0].active(), 'the walk is over').eq(false);
      expect(careerGrantState.current, 'no walk plays on a page at rest').eq(undefined);
      expect(rowsOf('scene:agenda-walk-phrase#'), 'nothing of the walk stands').deep.eq([]);
    });

    it('while it leads, its pause is a wait of the walk\'s run — and a skip ends it at once', async () => {
      const trail: Array<string> = [];
      const walks: Array<AgendaWalkHandle> = [];
      playCareer(trail, walks);
      await clock.until(() => trail.includes('lead:2'), 'the seat\'s walk leads its first segment');
      expect(rowsOf('scene:agenda-walk-phrase#'), 'the lead is a declared beat of the walk\'s run').deep.eq(['motion «the lead of the segment 1→2»']);
      walks[0].skip();
      await clock.advance(400);
      expect(rowsOf('scene:agenda-walk-phrase#'), 'the skip ended it').deep.eq([]);
      expect(trail, 'nothing of the walk moved after its skip').deep.eq(['lead:2']);
    });
  });

  describe('the banner stage («the corporation rises, the cube leaves it»)', () => {
    beforeEach(() => {
      beginConsoleSession();
    });

    it('its every pause is a wait of ONE run — `scene:banner-cube-stage` — and a cut ends it', async () => {
      const run = playBannerCubeStage([CUBE], {origin: 'play'});
      expect(bannerCubeStage.phase).eq('rise');
      expect(rowsOf('scene:banner-cube-stage#'), 'the rise is a wait of the stage\'s run')
        .deep.eq([`motion «the banner stage — the card of ${CUBE.party}'s cube rises»`]);
      abortBannerCubeStage();
      expect(await clock.drive(run, 'the cut answers its caller')).eq('aborted');
      expect(rowsOf('scene:banner-cube-stage#'), 'nothing of the run stands').deep.eq([]);
    });

    it('the scene\'s TEARDOWN inside a pause is heard: the phrase moves on at once — never after a net of its own', async () => {
      const run = playBannerCubeStage([CUBE], {origin: 'play'});
      await clock.advance(32);
      expect(bannerCubeStage.phase, 'premise: the card is rising').eq('rise');
      killParliamentFlights();
      await clock.advance(32);
      expect(bannerCubeStage.phase, 'the rise\'s beat was dropped unfired — and heard').eq('stand');
      expect(await clock.drive(run, 'the phrase ends'), 'the phrase still plays to its end').eq('played');
      expect(bannerCubeStageUp()).is.false;
    });

    it('a session that ENDS under the phrase brings it to rest: the caller is answered `aborted`, the card goes, and not one more act is played', async () => {
      const landed: Array<string> = [];
      const phases: Array<string> = [];
      const run = playBannerCubeStage([CUBE], {origin: 'play', onLanded: (cube) => landed.push(cube.party)});
      await clock.advance(32);
      expect(bannerCubeStage.phase, 'premise: the card is rising').eq('rise');

      endConsoleSession('the game screen left');
      const result = await clock.drive(run.then((end) => {
        phases.push(bannerCubeStage.phase);
        return end;
      }), 'the stage answers its caller');
      await clock.advance(3_000);

      expect(result, 'the phrase was cut by its session\'s end').eq('aborted');
      expect(landed, 'not one more act: no cube was carried after the screen left').deep.eq([]);
      expect(phases, 'the stage stood down').deep.eq(['']);
      expect(bannerCubeStageUp(), 'the card is gone').is.false;
      expect(rowsOf('scene:banner-cube-stage#')).deep.eq([]);
    });
  });
});
