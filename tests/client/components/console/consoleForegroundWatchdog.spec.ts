import {expect} from 'chai';
import {AdmissionSignals} from '@/client/console/consolePromptAdmission';
import {
  ANIMATION_STALL_GRACE_MS,
  RECOVERY_COOLDOWN_TICKS,
  STALL_CONFIRM_TICKS,
  foregroundWatchdogState,
  guardedAdmissionSignals,
  noteAdmissionSignals,
  resetForegroundWatchdog,
  runForegroundWatchdog,
  setConsoleBoardHomeIdle,
} from '@/client/console/consoleForegroundWatchdog';
import {
  acquireForegroundLease,
  currentBlockReason,
  resetPresentationLeases,
} from '@/client/components/presentation/presentationFlow';
import {
  activeAnimationHoldLabels,
  animationHoldCount,
  beginAnimationHold,
  registerAnimationHoldSupplier,
  resetAnimationHoldsForTest,
  unregisterAnimationHoldSupplier,
} from '@/client/components/presentation/animationHold';
import {QUEUE_STARVATION_MS, clearTransient, notificationState} from '@/client/components/notifications/notificationState';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {NOTIFICATION_PRIORITY} from '@/client/components/notifications/notificationTypes';

function signals(partial: Partial<AdmissionSignals> = {}): AdmissionSignals {
  return {
    revealOpen: false,
    revealPending: false,
    playedHero: false,
    tileHero: false,
    cardArrival: false,
    boardBonus: false,
    cardDiscard: false,
    presentation: false,
    announceGate: false,
    stageGated: false,
    anyAnimation: false,
    boardStory: false,
    remoteLanding: false,
    landingLeadIn: false,
    tableAnswer: false,
    ...partial,
  };
}

/** Run `n` watchdog passes with the same observations; returns recovery count. */
function tick(n: number, pass: {surfaceRendered: boolean, promptLive: boolean, pageStarved?: string, answerInFlight?: boolean}): number {
  let recovered = 0;
  for (let i = 0; i < n; i++) {
    if (runForegroundWatchdog(pass)) {
      recovered++;
    }
  }
  return recovered;
}

const STALLED = {surfaceRendered: false, promptLive: true};

describe('consoleForegroundWatchdog', () => {
  beforeEach(() => {
    resetForegroundWatchdog();
    resetPresentationLeases();
    resetAnimationHoldsForTest();
    clearTransient();
    setConsoleBoardHomeIdle(true);
  });

  // Module state is bundle-shared in mochapack — a left-over expired signal or
  // lease would block notification delivery in every later spec.
  after(() => {
    resetForegroundWatchdog();
    resetPresentationLeases();
    resetAnimationHoldsForTest();
    clearTransient();
  });

  describe('the stall rule', () => {
    it('recovers a claim that nothing on screen backs, after the debounce', () => {
      noteAdmissionSignals(signals({playedHero: true}));
      expect(tick(STALL_CONFIRM_TICKS - 1, STALLED)).eq(0, 'must not act before the debounce');
      expect(tick(1, STALLED)).eq(1);
      expect(foregroundWatchdogState.expiredSignals.has('playedHero')).eq(true);
    });

    it('never acts while a serving surface IS rendered (a modal being read)', () => {
      noteAdmissionSignals(signals({revealOpen: true}));
      expect(tick(STALL_CONFIRM_TICKS * 3, {surfaceRendered: true, promptLive: true})).eq(0);
      expect(foregroundWatchdogState.expiredSignals.size).eq(0);
    });

    it('never acts when nobody is waiting on the claim', () => {
      noteAdmissionSignals(signals({revealOpen: true}));
      expect(tick(STALL_CONFIRM_TICKS * 3, {surfaceRendered: false, promptLive: false})).eq(0);
    });

    it('a queued event nobody can deliver counts as waiting, with no prompt at all', () => {
      // The lease is both the claim AND what SILENCES the feed, so the backlog
      // genuinely cannot drain — a queue that CAN drain is not a stall. It has
      // to be a silencing kind: a `mandatory-choice` lease means the player is
      // working in a surface, and the feed keeps flowing right past it.
      acquireForegroundLease('ceremony');
      noteAdmissionSignals(signals());
      notificationState.queue.push({
        id: 'q1', kind: 'normal', variant: 'event', priority: NOTIFICATION_PRIORITY['normal'],
        sign: 'neutral', importance: 'ambient', typeLabelKey: 'Problem', prompt: 'x', pills: [], detailCount: 0, generation: 1,
        ttl: 1000, persistent: false, createdAt: 0,
      });
      expect(tick(STALL_CONFIRM_TICKS, {surfaceRendered: false, promptLive: false})).eq(1);
      // The recovery notice legitimately takes the single visible slot first
      // ("explain, then show") — what matters is that delivery is no longer
      // blocked, so the backlog follows instead of waiting forever.
      expect(currentBlockReason()).eq(undefined);
    });

    it('never acts off the board home — a player-opened screen is not "nothing rendered"', () => {
      setConsoleBoardHomeIdle(false);
      noteAdmissionSignals(signals({playedHero: true}));
      expect(tick(STALL_CONFIRM_TICKS * 3, STALLED)).eq(0);
    });

    it('a broken streak has to rebuild from zero', () => {
      noteAdmissionSignals(signals({playedHero: true}));
      tick(STALL_CONFIRM_TICKS - 1, STALLED);
      expect(tick(1, {surfaceRendered: true, promptLive: true})).eq(0);
      expect(foregroundWatchdogState.streak).eq(0);
      expect(tick(STALL_CONFIRM_TICKS - 1, STALLED)).eq(0);
    });

    it('does not re-fire every tick while the underlying flag stays stuck', () => {
      noteAdmissionSignals(signals({playedHero: true}));
      expect(tick(STALL_CONFIRM_TICKS, STALLED)).eq(1);
      expect(tick(STALL_CONFIRM_TICKS, STALLED)).eq(0, 'the cooldown must absorb the next passes');
    });

    it('QUARANTINES a claim that keeps coming back — the production shape', () => {
      // The reported failure: the watchdog "recovered" `anyAnimation` every 13s
      // for four minutes while the queue climbed past +17. Expiring lifts on the
      // falling edge, and the leak re-raised the flag right after — a detector,
      // not a cure. The second identical stall must suppress it for good.
      const stuck = () => {
        noteAdmissionSignals(signals({playedHero: true}));
        return tick(RECOVERY_COOLDOWN_TICKS + STALL_CONFIRM_TICKS, STALLED);
      };
      noteAdmissionSignals(signals({playedHero: true}));
      expect(tick(STALL_CONFIRM_TICKS, STALLED)).eq(1);

      // The flag drops (the mask would lift) and is raised again — the loop.
      noteAdmissionSignals(signals({playedHero: false}));
      expect(stuck()).eq(1, 'the second stall is what escalates');

      // From here the claim must never be able to stall again, flap or not.
      for (let i = 0; i < 5; i++) {
        noteAdmissionSignals(signals({playedHero: false}));
        expect(stuck()).eq(0, 'a quarantined claim can never stall again');
      }
      expect(foregroundWatchdogState.recoveries).eq(2);
      expect(guardedAdmissionSignals(signals({playedHero: true})).playedHero).eq(false);
    });

    it('never recovers a SECOND time for a flag that stays stuck raw forever', () => {
      // The flag never goes false, so the mask never lifts. Once neutralized the
      // screen works — re-"recovering" it every cooldown would just spam the
      // player with a notice for a problem that is already handled.
      noteAdmissionSignals(signals({playedHero: true}));
      expect(tick(STALL_CONFIRM_TICKS, STALLED)).eq(1);
      for (let i = 0; i < 10; i++) {
        noteAdmissionSignals(signals({playedHero: true}));
        tick(RECOVERY_COOLDOWN_TICKS + STALL_CONFIRM_TICKS, STALLED);
      }
      expect(foregroundWatchdogState.recoveries).eq(1);
    });
  });

  describe('the queue starvation deadline (the unconditional guarantee)', () => {
    let realNow: () => number;
    let clock = 0;
    // A PAGE THAT PAINTS (the kernel's manual clock paints a frame every 16 ms as it advances): the escape's clock is
    // the time the page gave the animations, and a leaked hold is a leak on a page somebody is looking at.
    let page: ManualFlowClock;
    const tick = (ms: number): void => {
      clock += ms;
      page.advance(ms);
    };

    beforeEach(() => {
      realNow = Date.now;
      clock = 1_000_000;
      Date.now = () => clock;
      page = createManualClock(clock);
      setFlowClock(page);
    });

    afterEach(() => {
      Date.now = realNow;
      setFlowClock(undefined);
    });

    function queueOne(id: string): void {
      notificationState.queue.push({
        id, kind: 'normal', variant: 'event', priority: NOTIFICATION_PRIORITY['normal'],
        sign: 'neutral', importance: 'ambient', typeLabelKey: 'Problem', prompt: 'x', pills: [], detailCount: 0, generation: 1,
        ttl: 1000, persistent: false, createdAt: 0,
      });
    }

    it('delivers a backlog held behind a LEAKED animation hold, whatever the watchdog does', () => {
      // The exact production symptom: a stuck 'notification-only' hold, so the
      // block reason is 'animation' and the queue never drains. This path does
      // not care WHICH claim lied — it is the floor under the whole design.
      beginAnimationHold('watchdog-spec-leak', {scope: 'notification-only'});
      queueOne('q1');
      setConsoleBoardHomeIdle(false); // scope-independent on purpose

      runForegroundWatchdog({surfaceRendered: true, promptLive: false});
      expect(notificationState.transient.length).eq(0, 'the deadline has not passed yet');

      tick(QUEUE_STARVATION_MS + 1);
      runForegroundWatchdog({surfaceRendered: true, promptLive: false});
      expect(notificationState.transient.map((n) => n.id)).deep.eq(['q1']);
    });

    it('…and on a page that does NOT PAINT (a hidden tab) the backlog waits — nothing leaked yet, nobody would read it (CI\'s game 570)', () => {
      setFlowClock({...page, nextFrame: () => () => undefined}); // the page gives the animations no frame at all
      beginAnimationHold('watchdog-spec-hidden', {scope: 'notification-only'});
      queueOne('q1');
      runForegroundWatchdog({surfaceRendered: true, promptLive: false});
      tick(QUEUE_STARVATION_MS * 2);
      runForegroundWatchdog({surfaceRendered: true, promptLive: false});
      expect(notificationState.transient.length).eq(0, 'no toast over a page nobody looks at');
      expect(notificationState.queue.length).eq(1, 'still queued, never lost');
    });

    it('does NOT force a backlog past a modal the player is reading', () => {
      // A result modal / theater / ceremony means a human is looking at
      // something and may take minutes — floating toasts over it would break the
      // serialization the queue exists for. (A `mandatory-choice` lease is NOT
      // in that set: a decision surface is the player WORKING, and the feed is
      // deliberately delivered right beside it.)
      acquireForegroundLease('ceremony');
      queueOne('q1');

      runForegroundWatchdog({surfaceRendered: true, promptLive: true});
      tick(QUEUE_STARVATION_MS * 5);
      runForegroundWatchdog({surfaceRendered: true, promptLive: true});
      expect(notificationState.transient.length).eq(0);
      expect(notificationState.queue.length).eq(1, 'still queued, never lost');
    });

    /*
     * THE ESCAPE'S TWELVE SECONDS ARE AN ANIMATION'S (freeze zero, stage 1 — the bottle's monkey, seed fz5 ·
     * sagitta-start): a backlog that stood a minute behind a surface the player was reading, then a cinematic began —
     * and at once it was «held behind an ANIMATION hold for over 12000ms», delivered over the cinematic's first frames
     * and filed as that hold's leak.
     */
    it('the clock starts when an ANIMATION takes the block over — a minute behind a surface the player reads is not its time', () => {
      const warned: Array<string> = [];
      const realWarn = console.warn;
      console.warn = (...args: Array<unknown>) => warned.push(args.map(String).join(' '));
      try {
        const reading = acquireForegroundLease('ceremony');
        queueOne('q1');
        runForegroundWatchdog({surfaceRendered: true, promptLive: true});
        tick(QUEUE_STARVATION_MS * 5);
        runForegroundWatchdog({surfaceRendered: true, promptLive: true});
        // The player is done reading; a cinematic begins in the same breath.
        const hold = beginAnimationHold('watchdog-spec-delivery', {scope: 'notification-only'});
        reading();
        runForegroundWatchdog({surfaceRendered: true, promptLive: false});
        tick(1_000);
        runForegroundWatchdog({surfaceRendered: true, promptLive: false});
        expect(notificationState.transient.length, 'a second into the cinematic nothing is forced over it').eq(0);
        expect(warned.filter((line) => line.includes('queued event')), 'and no hold is called a leak').to.deep.eq([]);
        // The cinematic ends in its own time: the backlog flows, nothing was ever said.
        hold.release();
        runForegroundWatchdog({surfaceRendered: true, promptLive: false});
        expect(notificationState.transient.map((n) => n.id)).deep.eq(['q1']);
        expect(warned.filter((line) => line.includes('queued event'))).to.deep.eq([]);
      } finally {
        console.warn = realWarn;
      }
    });

    /*
     * SAID ONCE PER STARVATION — NOT ONCE PER GAME (the tier audit of 2026-11-18, row 4): the flag was armed again
     * only at the endgame, so after one line every later leak of the same game was delivered in silence.
     */
    it('a second starvation of the same game is said again — the flag re-arms when the queue flows', () => {
      const warned: Array<string> = [];
      const realWarn = console.warn;
      console.warn = (...args: Array<unknown>) => warned.push(args.map(String).join(' '));
      try {
        const said = () => warned.filter((line) => line.includes('queued event'));
        const first = beginAnimationHold('watchdog-spec-leak', {scope: 'notification-only'});
        queueOne('q1');
        runForegroundWatchdog({surfaceRendered: true, promptLive: false});
        tick(QUEUE_STARVATION_MS + 1);
        runForegroundWatchdog({surfaceRendered: true, promptLive: false});
        expect(said().length).eq(1);
        // (Which of the escape's three lines it is depends on what the page painted — no frame comes in this runner.)
        // While the SAME starvation stands nothing is repeated…
        tick(3_000);
        queueOne('q2');
        runForegroundWatchdog({surfaceRendered: true, promptLive: false});
        expect(said().length).eq(1);
        // …the hold lets go, the queue flows…
        first.release();
        clearTransient();
        runForegroundWatchdog({surfaceRendered: true, promptLive: false});
        // …and another leak, later in the same game, is a new line.
        beginAnimationHold('watchdog-spec-second', {scope: 'notification-only'});
        queueOne('q3');
        runForegroundWatchdog({surfaceRendered: true, promptLive: false});
        tick(QUEUE_STARVATION_MS + 1);
        runForegroundWatchdog({surfaceRendered: true, promptLive: false});
        expect(said().length).eq(2);
      } finally {
        console.warn = realWarn;
      }
    });
  });

  describe('the staleness mask', () => {
    it('masks an expired signal and leaves the rest of the record untouched', () => {
      const raw = signals({playedHero: true, announceGate: true});
      noteAdmissionSignals(raw);
      tick(STALL_CONFIRM_TICKS, STALLED);
      const guarded = guardedAdmissionSignals(raw);
      expect(guarded.playedHero).eq(false);
      expect(guarded.announceGate).eq(true, 'the announce gate is the player\'s own pending press');
    });

    it('is a no-op copy while nothing is expired', () => {
      const raw = signals({revealOpen: true});
      expect(guardedAdmissionSignals(raw)).eq(raw);
    });

    it('lifts by itself once the claim goes honestly false again', () => {
      noteAdmissionSignals(signals({playedHero: true}));
      tick(STALL_CONFIRM_TICKS, STALLED);
      expect(foregroundWatchdogState.expiredSignals.has('playedHero')).eq(true);

      noteAdmissionSignals(signals({playedHero: false}));
      expect(foregroundWatchdogState.expiredSignals.has('playedHero')).eq(false);
      expect(guardedAdmissionSignals(signals({playedHero: true})).playedHero).eq(true);
    });
  });

  describe('the orchestrator holds', () => {
    it('expires a ghost lease so the notification queue can drain again', () => {
      const release = acquireForegroundLease('mandatory-choice');
      expect(currentBlockReason()).eq('mandatory-choice');

      noteAdmissionSignals(signals());
      expect(tick(STALL_CONFIRM_TICKS, STALLED)).eq(1);
      expect(currentBlockReason()).eq(undefined, 'the queue must be free to promote');

      // The holder keeps a valid, balanced token — releasing later is safe.
      release();
      expect(currentBlockReason()).eq(undefined);
    });

    it('a lease raised AFTER a recovery is honest and blocks normally', () => {
      const ghost = acquireForegroundLease('mandatory-choice');
      noteAdmissionSignals(signals());
      tick(STALL_CONFIRM_TICKS, STALLED);
      expect(currentBlockReason()).eq(undefined);

      const fresh = acquireForegroundLease('mandatory-choice');
      expect(currentBlockReason()).eq('mandatory-choice');
      fresh();
      ghost();
      expect(currentBlockReason()).eq(undefined);
    });

    it('evaporates a PHANTOM count from a NON-REACTIVE supplier (the shipped dead game)', () => {
      // Reproduces the production bug exactly: `hand-delivery`'s predicate read
      // a plain module `let`, so the counts computed never re-derived. It stuck
      // at 1 with no hold behind it — `foregroundBlockReason()` said 'animation'
      // forever, the ceiling never armed, and every expiry found nothing to
      // expire because reading the predicate directly correctly says false
      // («leaked hold: none named»).
      let phantom = false;
      try {
        registerAnimationHoldSupplier('watchdog-spec-phantom', () => phantom);
        phantom = true;
        expect(animationHoldCount()).eq(1, 'the computed caches 1 here');

        phantom = false; // …and NOTHING reactive changed, so the cache survives
        expect(animationHoldCount()).eq(1, 'the stale count — the hazard itself');
        expect(activeAnimationHoldLabels().length).eq(0, 'while the predicate is honest');

        // One watchdog pass forces the registry to re-derive: the phantom goes.
        runForegroundWatchdog({surfaceRendered: true, promptLive: false});
        expect(animationHoldCount()).eq(0);
        expect(currentBlockReason()).eq(undefined);
      } finally {
        unregisterAnimationHoldSupplier('watchdog-spec-phantom');
      }
    });

    it('leaves a YOUNG animation hold alone — a slow cinematic is not a leak', () => {
      // `planet-focus` legitimately holds through its owed scale beat with an
      // idle-looking board. Accusing it printed «Экран завис» over a working
      // scene, which is worse than the wait it was complaining about.
      beginAnimationHold('watchdog-spec-scene');
      noteAdmissionSignals(signals({anyAnimation: true, presentation: true}));
      expect(tick(STALL_CONFIRM_TICKS * 3, STALLED)).eq(0);
    });

    it('a CINEMATIC signal backed by a LIVE hold is a working scene — a slow hand delivery is not a stall (PL-093)', () => {
      // 2026-10-08: «Экран завис» over a card still flying into the dock. The verdict's hand delivery stood 4.1 s
      // on a loaded run (2.3–3.5 s is its ordinary length at 4K), its notification-only hold with it, and the
      // `cardArrival` signal mirroring that very scene had NO grace at all — the third pass expired both.
      const hold = beginAnimationHold('watchdog-spec-delivery', {scope: 'notification-only'});
      noteAdmissionSignals(signals({cardArrival: true, anyAnimation: true}));
      expect(tick(STALL_CONFIRM_TICKS * 3, STALLED)).eq(0, 'a signal its scene still backs is not a claim');
      expect(foregroundWatchdogState.expiredSignals.size).eq(0);
      // The scene ENDED and the flag stayed up: the stuck-flag shape — expired as before.
      hold.release();
      noteAdmissionSignals(signals({cardArrival: true}));
      expect(tick(STALL_CONFIRM_TICKS, STALLED)).eq(1);
      expect(foregroundWatchdogState.expiredSignals.has('cardArrival')).eq(true);
    });

    /*
     * …AND SO IS THE CLAIM OF WHAT WAITS BEHIND IT (the pilot's games 600304 and 600337, 2026-12-27). Two batches of cards stood; the first was
     * taken whole and flew to the hand, two to three and a half seconds of it at 4K; the second, which waits for that flight, kept its claim
     * with nothing of its own on screen, and on the third look this watchdog called it a lie and ended the flight.
     */
    it('a BATCH waiting for the flight of the one before it is no ghost — neither its lease nor its signal', () => {
      const clock = createManualClock(100_000);
      const previous = setFlowClock(clock);
      const flight = beginAnimationHold('watchdog-spec-delivery', {scope: 'notification-only'});
      try {
        acquireForegroundLease('ceremony', () => 'the batch that waits');
        noteAdmissionSignals(signals({revealPending: true, cardArrival: true, anyAnimation: true}));
        for (let i = 0; i < 6; i++) {
          clock.advance(1_000);
          expect(tick(1, STALLED), `look ${i}`).eq(0);
        }
        expect(activeAnimationHoldLabels(), 'the cards still fly').deep.eq(['watchdog-spec-delivery[notification-only]']);
        // The flight is over and the batch still shows nothing: now it is one.
        flight.release();
        noteAdmissionSignals(signals({revealPending: true}));
        expect(currentBlockReason()).eq('ceremony');
        expect(tick(STALL_CONFIRM_TICKS, STALLED)).eq(1);
        expect(currentBlockReason()).eq(undefined);
      } finally {
        flight.release();
        setFlowClock(previous);
      }
    });

    it('…and past every flow\'s own safety the backing hold stops vouching for its signal', () => {
      const realNow = Date.now;
      try {
        let clock = 7_000_000;
        Date.now = () => clock;
        beginAnimationHold('watchdog-spec-delivery', {scope: 'notification-only'});
        noteAdmissionSignals(signals({cardArrival: true, anyAnimation: true}));
        expect(tick(STALL_CONFIRM_TICKS * 2, STALLED)).eq(0);
        clock += ANIMATION_STALL_GRACE_MS + 1;
        expect(tick(STALL_CONFIRM_TICKS, STALLED)).eq(1, 'a hold older than every safety is a leak, signal and all');
        expect(foregroundWatchdogState.lastDiagnosis).contains('admission:cardArrival');
      } finally {
        Date.now = realNow;
      }
    });

    it('expires an animation hold once it is past EVERY flow\'s own safety', () => {
      const realNow = Date.now;
      try {
        let clock = 5_000_000;
        Date.now = () => clock;
        const hold = beginAnimationHold('watchdog-spec-scene');
        expect(currentBlockReason()).eq('animation');

        clock += ANIMATION_STALL_GRACE_MS + 1;
        noteAdmissionSignals(signals({anyAnimation: true}));
        expect(tick(STALL_CONFIRM_TICKS, STALLED)).eq(1);
        expect(currentBlockReason()).eq(undefined,
          'clearing only the leases would leave the queue just as stuck');

        hold.release(); // idempotent — the expiry already dropped it
        expect(currentBlockReason()).eq(undefined);
      } finally {
        Date.now = realNow;
      }
    });

    it('AN ANSWER ON THE WIRE is no stall (the census of the faults, 2026-12-26 — a lost answer to a choice): nothing is expired while the submit stands, and a claim that outlives it is the leak it always was', () => {
      const release = acquireForegroundLease('mandatory-choice');
      noteAdmissionSignals(signals({}));
      expect(tick(60, {...STALLED, answerInFlight: true}), 'the transport bounds its own silence').eq(0);
      expect(tick(STALL_CONFIRM_TICKS, STALLED)).eq(1);
      release();
    });

    /*
     * THE PAGE THAT IS NOT PAINTING (CI's two-window pass, 2026-11-18 — `fz1` · `duo`: a frame a second on the page
     * behind, and `board-beat-drain` + `scale-step-rating`, `resource-transfer` expired as leaks). A hold's age is
     * counted on the clock of what it holds for: frames.
     */
    it('a hold on a page that does not paint is not aged by the wall — and nothing is judged there', () => {
      const realNow = Date.now;
      try {
        let clock = 9_000_000;
        Date.now = () => clock;
        const starved = {...STALLED, pageStarved: 'the page gave the motion 33 of 1000 ms'};
        const hold = beginAnimationHold('watchdog-spec-scene');
        noteAdmissionSignals(signals({anyAnimation: true, presentation: true}));
        tick(1, starved);
        // A MINUTE of wall time behind another window: a pass a second, each finding the page not painting.
        for (let i = 0; i < 60; i++) {
          clock += 1_000;
          expect(tick(1, starved), 'nothing is expired on a page nobody is looking at').eq(0);
        }
        expect(foregroundWatchdogState.streak).eq(0);
        // THE PAGE IS IN FRONT AGAIN: the story has had no frames yet — the hold is YOUNG, whatever the wall says.
        for (let i = 0; i < STALL_CONFIRM_TICKS * 2; i++) {
          clock += 1_000;
          expect(tick(1, STALLED), 'a story that is only now getting its frames is not a leak').eq(0);
        }
        expect(currentBlockReason()).eq('animation');
        // …and a hold that then stands past every flow's own safety ON A PAINTING PAGE is the leak it always was.
        clock += ANIMATION_STALL_GRACE_MS;
        expect(tick(STALL_CONFIRM_TICKS, STALLED)).eq(1);
        expect(foregroundWatchdogState.lastDiagnosis).contains('animation:watchdog-spec-scene');
        hold.release();
      } finally {
        Date.now = realNow;
      }
    });

    it('a claim with NO hold behind it is not judged on a starved page either — and is cured three passes after it paints', () => {
      noteAdmissionSignals(signals({playedHero: true}));
      expect(tick(STALL_CONFIRM_TICKS * 4, {...STALLED, pageStarved: 'hidden'})).eq(0);
      expect(tick(STALL_CONFIRM_TICKS - 1, STALLED)).eq(0);
      expect(tick(1, STALLED)).eq(1);
    });

    it('names what it expired instead of a bare "something was stuck"', () => {
      acquireForegroundLease('mandatory-choice');
      noteAdmissionSignals(signals({playedHero: true}));
      tick(STALL_CONFIRM_TICKS, STALLED);
      expect(foregroundWatchdogState.lastDiagnosis).contains('lease:mandatory-choice');
      expect(foregroundWatchdogState.lastDiagnosis).contains('admission:playedHero');
      expect(foregroundWatchdogState.recoveries).eq(1);
    });
  });
});
