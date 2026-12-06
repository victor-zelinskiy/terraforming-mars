import {expect} from 'chai';
import {computed, nextTick, watchEffect} from 'vue';
import {
  followHandStand, handFlightHeading, isHandRevealEpisodeRunning, resetHandReveal, reverseHandReveal, runHandCloseEpisode, runHandOpenEpisode,
  setHandRevealHooks, turnHandFlight,
} from '@/client/console/handDock/handRevealDirector';
import {HandBodiesOracle, setHandBodiesOracle} from '@/client/console/handDock/handBodies';
import {
  collapseWorkspaceStack, enterWorkspace, popWorkspaceFrame, pushWorkspaceFrame, resetWorkspaceStack, restoreWorkspaceStack, resumeStackFromBoard,
  setWorkspaceFramePhase, workspaceFrameStand, yieldStackForStagedPlay,
} from '@/client/console/consoleWorkspaceStack';
import {CardName} from '@/common/cards/CardName';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * A FLIGHT BELONGS TO ONE STAND OF THE HAND (FREEZE ZERO — issue #252).
 *
 * A flight home lasts half a second. In it the player can put the hand away and bring it back — and its end took down
 * the hand that had just come back, with its question unanswered. Turned back out in that half second with nobody
 * standing the hand up, it opened the album over a board with no hand on it.
 *
 * Here a flight is asked about while it is being BUILT (its direction is decided from the first moment); the flights
 * themselves, the stack and the player's keys are `replayRestoredHandStays.bottle.ts`.
 */
describe('A FLIGHT OF THE HAND belongs to one stand of it (#252)', () => {
  let stand = 1;
  let given = 1;
  let calls: Array<string> = [];
  const PAIRS = [{name: CardName.ANTS, target: {left: 10, top: 10, width: 100, height: 150}, visible: true}];
  // The episode's driver steps its flight by the page's own now: the clock moves it too (`pageNow`), with the kernel's
  // frames and GSAP's — never the wall's.
  let motion: MotionClock;

  beforeEach(() => {
    motion = installMotionClock({pageNow: true});
    resetHandReveal();
    stand = 1;
    given = 1;
    calls = [];
    setHandRevealHooks({
      standUp: () => {
        calls.push('stand up');
        if (stand === 0) {
          stand = ++given;
        }
      },
      stand: () => stand,
      leave: (which) => {
        calls.push(`leave ${which}`);
      },
      restoreScroll: () => {},
    });
  });
  afterEach(() => {
    resetHandReveal();
    setHandRevealHooks({standUp: () => {}, stand: () => 0, leave: () => {}, restoreScroll: () => {}});
    motion.uninstall();
  });

  /** The flight out, being built (it is never installed: nothing paints here before the test is over). */
  function opening(): void {
    void runHandOpenEpisode(PAIRS);
    expect({running: isHandRevealEpisodeRunning(), heading: handFlightHeading()}, 'the flight out is being built').to.deep.equal({running: true, heading: 'out'});
  }

  it('asked twice to go one way it turns once, and there is nothing to turn with no flight', () => {
    expect({heading: handFlightHeading(), turned: turnHandFlight('home'), reversed: reverseHandReveal()}).to.deep.equal({heading: undefined, turned: false, reversed: false});
    opening();
    expect({first: turnHandFlight('home'), again: turnHandFlight('home'), heading: handFlightHeading()}).to.deep.equal({first: true, again: false, heading: 'home'});
    expect(reverseHandReveal(), 'the other way than it goes').to.equal(true);
    expect(handFlightHeading()).to.equal('out');
  });

  it('a hand that LEFT takes its cards home; ANOTHER stand of it takes them out again', () => {
    opening();
    stand = 0;
    followHandStand(false);
    expect(handFlightHeading(), 'parked: home').to.equal('home');
    stand = 2;
    followHandStand(true);
    expect({heading: handFlightHeading(), calls}, 'brought back while they still flew: out, with the hand standing').to.deep.equal({heading: 'out', calls: ['stand up']});
  });

  it('THE SAME STAND NEVER UNDOES THE PLAYER\'S B: a screen that covered the hand and left has not brought it back', () => {
    opening();
    expect(turnHandFlight('home'), 'B').to.equal(true);
    followHandStand(false); // another screen covers the hand: it still stands under it
    followHandStand(true); // …and leaves
    expect(handFlightHeading(), 'the cards still go home').to.equal('home');
  });

  it('a hand that came back with its album put aside (a step stands over its shelf) takes nothing out', () => {
    opening();
    stand = 0;
    followHandStand(false);
    stand = 2;
    followHandStand(false);
    expect(handFlightHeading()).to.equal('home');
  });

  it('TURNED OUT WITH NO HAND STANDING, the hand stands up FIRST, and the flight is that stand\'s', () => {
    opening();
    expect(turnHandFlight('home')).to.equal(true);
    stand = 0; // the stack was put away
    expect(turnHandFlight('out')).to.equal(true);
    expect({calls, stand}).to.deep.equal({calls: ['stand up'], stand: 2});
    // Its own stand: nothing about it turns the flight any more.
    expect(turnHandFlight('home')).to.equal(true);
    followHandStand(true);
    expect(handFlightHeading()).to.equal('home');
  });

  it('A FLIGHT THAT ENDS AT HOME takes away ITS stand — never the one that has come back meanwhile and did not turn it', async () => {
    opening();
    expect(turnHandFlight('home'), 'B, before the flight is even installed: it turns as it is').to.equal(true);
    stand = 0; // the stack was put away…
    followHandStand(false);
    stand = ++given; // …and is back with the album put aside (a step stands over its shelf): nothing turns the flight
    followHandStand(false);
    // (The flight is installed two painted frames later, and ends at once: it is at its start already.)
    await motion.until(() => calls.length > 0, 'the flight is installed and ends at home', 3_000);
    expect({calls, running: isHandRevealEpisodeRunning()}, 'the shell is told which stand, and lets another one be')
      .to.deep.equal({calls: ['leave 1'], running: false});
  });

  it('A CLOSE takes away the stand it BEGAN with, whatever has come back by the time it says so', async () => {
    void runHandCloseEpisode([], 0); // (nothing to fly: the short form says it a tick later, as the flight does)
    stand = 0; // the caller parks the stack in the same task
    stand = ++given; // …and the player has it back already
    await nextTick();
    await nextTick();
    expect(calls, 'the shell is told which stand, and lets another one be').to.deep.equal(['leave 1']);
  });

  it('A CLOSE WITH CARDS TO FLY says it the same way — and one turned back out before it says so does not leave', async () => {
    // (The dock's poses are not this test's subject: with none, no card flies, and the close is a close all the same.)
    setHandBodiesOracle({poseFor: () => undefined, reconcile: () => {}} as unknown as HandBodiesOracle);
    try {
      for (const reopened of [false, true]) {
        resetHandReveal();
        calls = [];
        stand = 1;
        void runHandCloseEpisode(PAIRS, 0);
        expect({running: isHandRevealEpisodeRunning(), heading: handFlightHeading()}).to.deep.equal({running: true, heading: 'home'});
        if (reopened) {
          turnHandFlight('out');
        } else {
          stand = 0; // the caller parks the stack in the same task…
          stand = 2; // …and the player has it back already
        }
        calls = calls.filter((call) => call.startsWith('leave'));
        await nextTick();
        await nextTick();
        expect({reopened, calls: calls.filter((call) => call.startsWith('leave'))}).to.deep.equal({reopened, calls: reopened ? [] : ['leave 1']});
      }
    } finally {
      setHandBodiesOracle(undefined);
    }
  });

  it('…and a flight that is OVER before it says so still takes its hand away (only a hand flying OUT stays)', async () => {
    setHandBodiesOracle({poseFor: () => undefined, reconcile: () => {}} as unknown as HandBodiesOracle);
    try {
      void runHandCloseEpisode(PAIRS, 0);
      expect(handFlightHeading()).to.equal('home');
      resetHandReveal(); // (its cards are let go at once, in the same task: no flight is left to say where it goes)
      expect({heading: handFlightHeading(), calls}, 'the hand still stands, with no flight under it').to.deep.equal({heading: undefined, calls: []});
      await nextTick();
      await nextTick();
      expect(calls).to.deep.equal(['leave 1']);
    } finally {
      setHandBodiesOracle(undefined);
    }
  });
});

describe('workspaceFrameStand — which stretch on the live stack is this?', () => {
  beforeEach(() => resetWorkspaceStack());
  afterEach(() => resetWorkspaceStack());

  it('a push begins one; an update in place and a step over it keep it; a pop ends it', () => {
    expect(workspaceFrameStand('hand'), 'none').to.equal(0);
    enterWorkspace('hand');
    const first = workspaceFrameStand('hand');
    expect(first).to.be.greaterThan(0);
    setWorkspaceFramePhase('hand', 'committed');
    expect(workspaceFrameStand('hand'), 'its phase moved').to.equal(first);
    pushWorkspaceFrame({kind: 'parliament', subject: '', stage: '', phase: 'browse', serves: [], anchor: {type: 'always'}});
    expect(workspaceFrameStand('hand'), 'a step stands over it').to.equal(first);
    popWorkspaceFrame();
    expect(workspaceFrameStand('hand')).to.equal(first);
    popWorkspaceFrame();
    expect(workspaceFrameStand('hand'), 'popped').to.equal(0);
  });

  it('a park and a board trip end it, and each return is ANOTHER one — of every frame that came back; a reader hears it', () => {
    enterWorkspace('card-actions');
    setWorkspaceFramePhase('card-actions', 'committed');
    pushWorkspaceFrame({kind: 'hand', subject: '', stage: '', phase: 'browse', serves: [], anchor: {type: 'always'}});
    const heard = computed(() => `${workspaceFrameStand('card-actions')}|${workspaceFrameStand('hand')}`);
    const seen = [heard.value];
    const note = (): void => {
      seen.push(heard.value);
    };
    collapseWorkspaceStack();
    note();
    restoreWorkspaceStack();
    note();
    expect(yieldStackForStagedPlay(), 'it went aside').to.equal(true);
    note();
    expect(resumeStackFromBoard(), 'and came back').to.equal(true);
    note();
    expect([seen[1], seen[3]], 'away: none of them stands').to.deep.equal(['0|0', '0|0']);
    const stands = [seen[0], seen[2], seen[4]].flatMap((row) => row.split('|').map(Number));
    expect(stands.every((n) => n > 0), `they stood, came back and came back again: ${seen.join(' · ')}`).to.equal(true);
    expect(new Set(stands).size, `no stand has another one's number: ${seen.join(' · ')}`).to.equal(stands.length);
  });

  it('a reader that looks IN THE MIDDLE of the return is told again once the stand has its number', () => {
    enterWorkspace('hand');
    const heard: Array<number> = [];
    // (A sync reader runs as the frame lands on the stack — before its number is given. The number is not reactive:
    // told nothing more, whatever caches it would keep the OLD stand for good.)
    const stop = watchEffect(() => {
      heard.push(workspaceFrameStand('hand'));
    }, {flush: 'sync'});
    for (let i = 0; i < 2; i++) {
      collapseWorkspaceStack();
      restoreWorkspaceStack();
      expect(heard[heard.length - 1], `return ${i + 1}: ${heard.join(' · ')}`).to.equal(workspaceFrameStand('hand'));
    }
    expect(new Set(heard).size, `it heard several stands: ${heard.join(' · ')}`).to.be.greaterThan(2);
    stop();
  });
});
