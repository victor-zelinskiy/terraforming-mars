import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {announceSubmitTicket} from '@/client/console/transport/submitTicket';
import {
  HydroCommitRecord, HydroFlowProbe, advanceHydroCommitPhase, beginHydroCommit, closeHydroStep,
  healHydroCeremony, healHydroFlowStuck, hydroCeremonyOwed, hydroCeremonyWitnessLying,
  hydroDraftFresh, hydroFlowSetAside, hydroFlowState, hydroFlowStuckLying, hydroPhaseOf,
  hydroResolutionBusyOf, hydroWorkspaceBackVerb,
  hydroWorkspacePhase, hydroWorkspaceRestorePlan, installHydroFlowWitnesses, markHydroCeremonyPlayed,
  noteHydroDraftTouched,
  openHydroStep, registerHydroCeremonyStarter, registerHydroFlowProbe, resetHydroFlow,
  resolutionKindFor, rollbackHydroCommit, setHydroCeremonyActive,
  setHydroRepeatBridge,
} from '@/client/console/hydroFlow/consoleHydroFlow';
import {hydroMarkerState, resetHydroMarker} from '@/client/console/hydroMarker/consoleHydroMarker';
import {enterWorkspace, resetWorkspaceStack, resumeStackFromBoard, yieldStackForStagedPlay} from '@/client/console/consoleWorkspaceStack';
import {presentationLedgerSnapshot} from '@/client/console/presentationLedger';
import {setQuestionAside, takeUpQuestion} from '@/client/console/setAside';
// THE ROUTER HANDS THE STACK ITS «SET ASIDE» FLAG at its module's load (`registerWorkspaceTaskSetAside` — the stack cannot
// import the router). The rows below set the question aside and ask `hydroFlowSetAside()`; alone in a bundle nothing
// had loaded the router, the stack answered «not aside», and two rows were red — green only behind a spec that had
// imported it. The spec loads what it stands on.
import '@/client/console/consoleRouter';

function commitRec(over: Partial<Omit<HydroCommitRecord, 'phase'>> = {}): Omit<HydroCommitRecord, 'phase'> {
  return {
    kind: 'plain',
    fromPosition: 0,
    toPosition: 3,
    spend: 3,
    spendSteel: 0,
    rewardChoice: undefined,
    selectedCard: undefined,
    composedRepeat: false,
    targetBefore: undefined,
    rewardLines: [],
    vp: undefined,
    stageNameKey: 'Terran Hydro Standards',
    ...over,
  };
}

describe('consoleHydroFlow', () => {
  beforeEach(() => resetHydroFlow());
  // Module state is bundle-shared in mochapack — a leaked commit would poison
  // every later spec (an open flow keeps its holds and phases live).
  after(() => resetHydroFlow());

  it('maps the landed position onto its resolution kind', () => {
    expect(resolutionKindFor(10, {composedRepeat: false, selectedCard: undefined})).eq('ceremony');
    expect(resolutionKindFor(11, {composedRepeat: false, selectedCard: undefined})).eq('ceremony');
    expect(resolutionKindFor(5, {composedRepeat: false, selectedCard: undefined})).eq('deck-draw');
    expect(resolutionKindFor(7, {composedRepeat: true, selectedCard: CardName.VIRON})).eq('repeat');
    expect(resolutionKindFor(7, {composedRepeat: false, selectedCard: CardName.VIRON})).eq('repeat');
    // No candidate at all → the reward fizzles server-side: a plain advance.
    expect(resolutionKindFor(7, {composedRepeat: false, selectedCard: undefined})).eq('plain');
    expect(resolutionKindFor(9, {composedRepeat: false, selectedCard: CardName.BIRDS})).eq('card-resource');
    expect(resolutionKindFor(9, {composedRepeat: false, selectedCard: undefined})).eq('plain');
    expect(resolutionKindFor(3, {composedRepeat: false, selectedCard: undefined})).eq('plain');
  });

  it('derives the workspace phase from the flow state', () => {
    expect(hydroPhaseOf({step: undefined, repeatBridge: false, commit: undefined}, false)).eq('browse');
    expect(hydroPhaseOf({step: 'reward', repeatBridge: false, commit: undefined}, false)).eq('configure');
    expect(hydroPhaseOf({step: undefined, repeatBridge: true, commit: undefined}, false)).eq('configure');
    const moving: HydroCommitRecord = {...commitRec(), phase: 'moving'};
    expect(hydroPhaseOf({step: undefined, repeatBridge: false, commit: moving}, false)).eq('executing');
    const resolving: HydroCommitRecord = {...commitRec(), phase: 'resolving'};
    // A transient beat with nothing to answer absorbs input…
    expect(hydroPhaseOf({step: undefined, repeatBridge: false, commit: resolving}, false)).eq('executing');
    // …but a STANDING follow-up decision makes it the collapsible phase.
    expect(hydroPhaseOf({step: undefined, repeatBridge: false, commit: resolving}, true)).eq('committed');
    const result: HydroCommitRecord = {...commitRec(), phase: 'result'};
    expect(hydroPhaseOf({step: undefined, repeatBridge: false, commit: result}, false)).eq('completing');
    // …and a move PARKED ON ANOTHER PLAYER's decision (Corporate Espionage: the target's own landing reward) is past
    // the boundary but no beat: it waits for as long as THEY think — B collapses to the board (#211: «hydro:executing»
    // stood quiet with nothing in flight while the rival chose, and a human rival's minute would read as a stall).
    expect(hydroPhaseOf({step: undefined, repeatBridge: false, commit: moving}, false, true)).eq('committed');
  });

  it('B follows the phase: close → back → none → collapse', () => {
    expect(hydroWorkspaceBackVerb(false)).eq('close');
    openHydroStep('reward');
    expect(hydroWorkspaceBackVerb(false)).eq('back');
    beginHydroCommit(commitRec({kind: 'deck-draw', toPosition: 5, spend: 5}));
    expect(hydroWorkspaceBackVerb(false), 'moving absorbs').eq('none');
    advanceHydroCommitPhase('resolving');
    expect(hydroWorkspaceBackVerb(true), 'a standing follow-up may collapse').eq('collapse');
    advanceHydroCommitPhase('result');
    expect(hydroWorkspaceBackVerb(false), 'the result hold absorbs').eq('none');
  });

  it('the commit boundary closes every pre-select step', () => {
    openHydroStep('target');
    setHydroRepeatBridge(true);
    beginHydroCommit(commitRec());
    expect(hydroFlowState.step).eq(undefined);
    expect(hydroFlowState.repeatBridge).eq(false);
    expect(hydroFlowState.commit?.phase).eq('moving');
    // Past the boundary nothing re-opens a pre-select.
    openHydroStep('reward');
    expect(hydroFlowState.step).eq(undefined);
  });

  it('the commit phase is forward-only', () => {
    beginHydroCommit(commitRec());
    advanceHydroCommitPhase('resolving');
    expect(hydroFlowState.commit?.phase).eq('resolving');
    // A stray late signal can never resurrect a spent beat.
    advanceHydroCommitPhase('moving' as never);
    expect(hydroFlowState.commit?.phase).eq('resolving');
    advanceHydroCommitPhase('result');
    expect(hydroFlowState.commit?.phase).eq('result');
    advanceHydroCommitPhase('resolving');
    expect(hydroFlowState.commit?.phase).eq('result');
  });

  it('a server refusal rolls the flow back to the reversible side', () => {
    openHydroStep('reward');
    beginHydroCommit(commitRec());
    setHydroCeremonyActive(true);
    rollbackHydroCommit();
    expect(hydroFlowState.commit).eq(undefined);
    expect(hydroFlowState.ceremonyActive).eq(false);
    expect(hydroWorkspacePhase(false)).eq('browse');
  });

  it('a draft is fresh only against the exact world version it was composed in', () => {
    expect(hydroDraftFresh('1:2:0'), 'nothing noted yet').eq(false);
    noteHydroDraftTouched('1:2:0');
    expect(hydroDraftFresh('1:2:0')).eq(true);
    expect(hydroDraftFresh('1:3:0'), 'the world moved on').eq(false);
  });

  it('the restore plan is host-scoped and honest', () => {
    const mine = {ownedByThisFrame: true};
    expect(hydroWorkspaceRestorePlan({commit: undefined, claimHost: undefined, followUpInteractive: false, ...mine})).eq('none');
    const c: HydroCommitRecord = {...commitRec({kind: 'deck-draw', toPosition: 5}), phase: 'resolving'};
    expect(hydroWorkspaceRestorePlan({commit: c, claimHost: 'hydro', followUpInteractive: false, ...mine}),
      'our claim → re-seat the commit scene').eq('seat-commit');
    expect(hydroWorkspaceRestorePlan({commit: c, claimHost: undefined, followUpInteractive: true, ...mine}),
      'a standing follow-up → re-seat').eq('seat-commit');
    expect(hydroWorkspaceRestorePlan({commit: c, claimHost: 'card-actions', followUpInteractive: false, ...mine}),
      'a foreign claim is never adopted').eq('fold');
    expect(hydroWorkspaceRestorePlan({commit: c, claimHost: undefined, followUpInteractive: false, ...mine}),
      'nothing live under the record → fold honestly').eq('fold');
    // …AND OWNERSHIP OUTRANKS EVERY SIGN OF LIFE. A record this frame did not
    // make cannot be presented HERE whatever is standing: its content lives
    // where the flow does. Adopted anyway (the wheel's lateral re-entry after
    // the park was discarded) it renders a committed workspace with no body,
    // «Ⓐ Выполняется» as its only verb and B dead by phase.
    expect(hydroWorkspaceRestorePlan({commit: c, claimHost: 'hydro', followUpInteractive: true, ownedByThisFrame: false}),
      'an ORPHANED record folds even with a claim AND a follow-up').eq('fold');
    // THE ESPIONAGE EXECUTION (Corporate Espionage): its frame is pushed AT
    // the commit, so the section's very mount is the presentation's first
    // frame — no claim and no follow-up exist yet, and the ordinary «nothing
    // live → fold» reading would reset the flow it is about to present.
    expect(hydroWorkspaceRestorePlan({commit: c, claimHost: undefined, followUpInteractive: false, espionageExecution: true, ...mine}),
      'an OWNED espionage execution always seats').eq('seat-commit');
    expect(hydroWorkspaceRestorePlan({commit: c, claimHost: undefined, followUpInteractive: false, espionageExecution: true, ownedByThisFrame: false}),
      '…but ownership still outranks it').eq('fold');
  });

  it('closeHydroStep folds one level and keeps the rest', () => {
    openHydroStep('target');
    closeHydroStep();
    expect(hydroFlowState.step).eq(undefined);
    expect(hydroWorkspacePhase(false)).eq('browse');
  });
});

/**
 * ══ THE WORKSPACE MAY NOT CLOSE BEFORE ITS ANIMATION CHAIN IS OVER ════════
 *
 * The only door out of a committed hydro flow is the RESULT stage, and the
 * only thing that opens it is the FALLING EDGE of this predicate. So «the
 * workspace waits for the animation» is exactly «every way the move is still
 * on screen is a term here» — which is why it is one pure function and not a
 * condition spelled out at the shell's watcher.
 *
 * The defect these pin: a card-granted bonus move used to submit and close in
 * the same breath. Nothing was busy because nothing had been ARMED — the
 * predicate was right, its inputs were empty — so the marker never moved, the
 * reward never flew, and the whole advance happened off screen.
 */
describe('the hydro close gate', () => {
  const QUIET = {
    committed: true, markerGliding: false, rewardHeld: false,
    transfersFlying: false, ceremony: false, followUpInteractive: false,
  };

  /** Each signal on its OWN must hold the flow — a table, so a new one that
   *  someone forgets to add here is a visible gap rather than a silent one. */
  const SIGNALS: ReadonlyArray<[string, keyof typeof QUIET]> = [
    ['the marker is gliding between the stops', 'markerGliding'],
    ['the granted reward is held off the counter', 'rewardHeld'],
    ['the reward chips are in the air', 'transfersFlying'],
    ['the VP ceremony is running', 'ceremony'],
    ['the landed stage is asking something', 'followUpInteractive'],
  ];

  for (const [what, key] of SIGNALS) {
    it(`holds the flow while ${what}`, () => {
      expect(hydroResolutionBusyOf({...QUIET, [key]: true}), key).eq(true);
    });
  }

  it('holds the flow while a TRAVERSAL plan still has legs — its pauses included', () => {
    // A parked stop can momentarily hold no other signal (the marker idle,
    // nothing flying) — the plan itself is what keeps the flow honest.
    expect(hydroResolutionBusyOf({...QUIET, traversalPending: true})).eq(true);
  });

  it('holds the flow while the TAKEN CARD is still flying to the dock', () => {
    // `consoleRevealMode` ends a tick after the take press, ~a second before
    // the card physically lands — the delivery flights are the only signal
    // that spans it, so a repeated action's flow (and a paused traversal's
    // resume) may not conclude over a card still in the air.
    expect(hydroResolutionBusyOf({...QUIET, intakeFlying: true})).eq(true);
  });

  it('holds the flow while a terminal CULMINATION is still OWED — the settle gap included', () => {
    // Distinct from `ceremony` (running): owed is true from the commit until
    // the ceremony has finished PRESENTING, so the gap between the marker
    // settling and the ceremony's own next-tick start can never read as
    // «resolution over» — the exact frame the summary used to be skipped in.
    expect(hydroResolutionBusyOf({...QUIET, ceremonyOwed: true})).eq(true);
  });

  it('releases only when EVERY one of them has settled', () => {
    expect(hydroResolutionBusyOf(QUIET)).eq(false);
  });

  it('says nothing about a flow that has not committed', () => {
    // Before the boundary these signals belong to somebody else's scene.
    expect(hydroResolutionBusyOf({
      ...QUIET, committed: false, markerGliding: true, transfersFlying: true,
    })).eq(false);
  });

  /**
   * THE WALK, in the order the shell drives it. `result` is the phase the
   * command bar offers «Продолжить» on and the only one `finishHydroFlow`
   * accepts — so «the flow cannot be finished early» is «the phase machine
   * cannot reach `result` while the chain is busy».
   */
  it('REGRESSION: the flow cannot reach its result stage while the chain is busy', () => {
    resetHydroFlow();
    beginHydroCommit(commitRec());
    expect(hydroFlowState.commit?.phase).eq('moving');

    // The glide owns the beat: the shell's watcher does not advance here.
    let busy = hydroResolutionBusyOf({...QUIET, markerGliding: true});
    expect(busy, 'gliding').eq(true);
    expect(hydroWorkspacePhase(false), 'a beat in flight, not a destination').eq('executing');

    // The token locks in → the landed stage may pay out.
    advanceHydroCommitPhase('resolving');
    busy = hydroResolutionBusyOf({...QUIET, rewardHeld: true, transfersFlying: true});
    expect(busy, 'the reward is still flying').eq(true);
    // …and the shell only advances on `!busy`, so the phase stays put.
    if (!busy) {
      advanceHydroCommitPhase('result');
    }
    expect(hydroFlowState.commit?.phase, 'still resolving').eq('resolving');

    // Everything has landed — now, and only now, the result stage opens.
    busy = hydroResolutionBusyOf(QUIET);
    expect(busy).eq(false);
    advanceHydroCommitPhase('result');
    expect(hydroFlowState.commit?.phase).eq('result');
    expect(hydroWorkspacePhase(false)).eq('completing');
    resetHydroFlow();
  });

  /**
   * THE TERMINAL SEQUENCE: marker arrival → ceremony → SUMMARY → close. The
   * ceremony is the beat BEFORE the summary, never a substitute ending — its
   * completion releases the owed term, the ordinary falling edge advances the
   * phase, and the result stage (with the awarded VP in its ledger) is the
   * only door out. The stray-completion guard rides the same state: a played
   * mark belongs to ONE commit and dies with it.
   */
  it('REGRESSION: a ceremony landing reaches the summary through the same busy edge', () => {
    resetHydroFlow();
    beginHydroCommit(commitRec({kind: 'ceremony', toPosition: 11, vp: 5}));
    advanceHydroCommitPhase('resolving');

    // The marker settled; the ceremony has not started its choreography yet
    // (its start lives on a next tick) — the owed term spans the gap.
    expect(hydroCeremonyOwed(), 'owed from the commit').eq(true);
    expect(hydroResolutionBusyOf({...QUIET, ceremonyOwed: hydroCeremonyOwed()}),
      'the settle gap cannot read as «resolution over»').eq(true);

    // The choreography runs…
    setHydroCeremonyActive(true);
    expect(hydroResolutionBusyOf({...QUIET, ceremony: true, ceremonyOwed: hydroCeremonyOwed()})).eq(true);

    // …and its completion — never a timeout — releases the owed term.
    setHydroCeremonyActive(false);
    markHydroCeremonyPlayed();
    expect(hydroCeremonyOwed()).eq(false);
    const busy = hydroResolutionBusyOf({...QUIET, ceremonyOwed: hydroCeremonyOwed()});
    expect(busy).eq(false);
    advanceHydroCommitPhase('result');
    expect(hydroFlowState.commit?.phase, 'the summary stage stands').eq('result');
    expect(hydroWorkspacePhase(false)).eq('completing');

    // A stale completion cannot touch the NEXT resolution: the mark died
    // with its commit.
    resetHydroFlow();
    markHydroCeremonyPlayed();
    expect(hydroFlowState.ceremonyPlayed, 'no commit → nothing to mark').eq(false);
    beginHydroCommit(commitRec({kind: 'ceremony', toPosition: 10, vp: 2}));
    expect(hydroCeremonyOwed(), 'a fresh terminal commit owes its own culmination').eq(true);
    resetHydroFlow();
  });
});

/**
 * ══ THE FLOW-CLOSE TRUTH WITNESSES ═════════════════════════════════════════
 *
 * The close chain is EDGE-DRIVEN (marker watcher → busy falling edge →
 * section change-watchers → a window timer), and a missed edge used to wedge
 * the workspace — B absorbed by phase, nothing left to fire — until some
 * unrelated 20–30 s safety shook the state. The witnesses state the
 * invariants positively and are pinned here as PURE functions (the ledger's
 * clock/heartbeat is spec'd in its own file): what counts as a lie, what the
 * heal converges to, and that no genuine wait — a glide, a standing plan, a
 * park, a running choreography — ever reads as one.
 */
describe('the hydro flow-close witnesses', () => {
  beforeEach(() => {
    resetHydroFlow();
    resetHydroMarker();
    takeUpQuestion('restored');
  });
  after(() => {
    resetHydroFlow();
    resetHydroMarker();
    resetWorkspaceStack();
    registerHydroFlowProbe(undefined);
    registerHydroCeremonyStarter(undefined);
    takeUpQuestion('restored');
  });

  function probe(over: Partial<HydroFlowProbe> = {}): HydroFlowProbe {
    return {
      busy: () => false,
      resultHoldArmed: () => true,
      serverAtDestination: () => true,
      drive: () => {},
      ...over,
    };
  }

  it('the ceremony witness lies only for an owed, startable, unstarted culmination', () => {
    expect(hydroCeremonyWitnessLying(), 'no commit').eq(false);
    beginHydroCommit(commitRec({kind: 'ceremony', toPosition: 11, vp: 5}));
    expect(hydroCeremonyWitnessLying(), 'moving is the stuck-flow witness’s territory').eq(false);
    advanceHydroCommitPhase('resolving');
    expect(hydroCeremonyWitnessLying(), 'owed + quiet + visible = a lie').eq(true);
    // Every legitimate wait reads as healthy:
    hydroMarkerState.active = true;
    expect(hydroCeremonyWitnessLying(), 'the glide holds it').eq(false);
    hydroMarkerState.active = false;
    hydroMarkerState.planCursor = 1;
    expect(hydroCeremonyWitnessLying(), 'a standing plan holds it — pauses included').eq(false);
    hydroMarkerState.planCursor = -1;
    setQuestionAside('question');
    expect(hydroFlowSetAside()).eq(true);
    expect(hydroCeremonyWitnessLying(), 'a park is not a wedge').eq(false);
    takeUpQuestion('restored');
    // A RUNNING choreography is healthy — until it outlives any possible run.
    setHydroCeremonyActive(true);
    expect(hydroCeremonyWitnessLying(), 'running fresh').eq(false);
    expect(hydroCeremonyWitnessLying(Date.now() + 13_000), 'a killed timeline’s finish never came').eq(true);
    setHydroCeremonyActive(false);
    markHydroCeremonyPlayed();
    expect(hydroCeremonyWitnessLying(), 'played → nothing owed').eq(false);
  });

  it('the ceremony heal converges: starter when a stage stands, the honest skip when none does', () => {
    beginHydroCommit(commitRec({kind: 'ceremony', toPosition: 11, vp: 5}));
    advanceHydroCommitPhase('resolving');
    let asks = 0;
    registerHydroCeremonyStarter(() => {
      asks++;
      setHydroCeremonyActive(true); // the section's ask either starts…
    });
    healHydroCeremony();
    expect(asks).eq(1);
    expect(hydroFlowState.ceremonyActive, 'the starter started it — the lie fell').eq(true);
    // A WEDGED run (finish never fired) is ended honestly by the next heal.
    healHydroCeremony();
    expect(hydroFlowState.ceremonyActive).eq(false);
    expect(hydroFlowState.ceremonyPlayed).eq(true);
    // No stage anywhere → the honest skip, and the flow can move on.
    resetHydroFlow();
    registerHydroCeremonyStarter(undefined);
    beginHydroCommit(commitRec({kind: 'ceremony', toPosition: 10, vp: 2}));
    advanceHydroCommitPhase('resolving');
    healHydroCeremony();
    expect(hydroFlowState.ceremonyPlayed, 'orphaned flow — skipped, never wedged').eq(true);
  });

  it('a starter that moves NOTHING is retried a bounded number of times, then skipped', () => {
    beginHydroCommit(commitRec({kind: 'ceremony', toPosition: 11, vp: 5}));
    advanceHydroCommitPhase('resolving');
    let asks = 0;
    registerHydroCeremonyStarter(() => {
      asks++; // pathological: latched one-shot over a start that threw
    });
    for (let i = 0; i < 6 && !hydroFlowState.ceremonyPlayed; i++) {
      healHydroCeremony();
    }
    expect(asks, 'bounded retries — never a warn-spamming loop').eq(3);
    expect(hydroFlowState.ceremonyPlayed, 'then the honest skip ends the lie').eq(true);
    registerHydroCeremonyStarter(undefined);
  });

  it('the stuck-flow witness covers all three missed edges, and only those', () => {
    registerHydroFlowProbe(probe());
    expect(hydroFlowStuckLying(), 'no commit').eq(false);
    beginHydroCommit(commitRec());
    expect(hydroFlowStuckLying(), 'moving + idle marker = the advance edge was missed').eq(true);
    hydroMarkerState.active = true;
    expect(hydroFlowStuckLying(), 'the glide is healthy').eq(false);
    hydroMarkerState.active = false;
    advanceHydroCommitPhase('resolving');
    registerHydroFlowProbe(probe({busy: () => true}));
    expect(hydroFlowStuckLying(), 'a busy resolution is healthy').eq(false);
    registerHydroFlowProbe(probe({busy: () => false}));
    expect(hydroFlowStuckLying(), 'quiet resolving = the falling edge was missed').eq(true);
    setQuestionAside('question');
    expect(hydroFlowStuckLying(), 'a park is not a wedge').eq(false);
    takeUpQuestion('restored');
    advanceHydroCommitPhase('result');
    expect(hydroFlowStuckLying(), 'the read hold is armed — healthy').eq(false);
    registerHydroFlowProbe(probe({resultHoldArmed: () => false}));
    expect(hydroFlowStuckLying(), 'a dead result timer = the auto-finish edge died').eq(true);
    registerHydroFlowProbe(undefined);
    expect(hydroFlowStuckLying(), 'no probe (no shell) → never guess').eq(false);
  });

  it('AN ANSWER ON THE WIRE is no wedge: the marker moves when it comes, however slow the server — and an advance with no answer to come is one', async () => {
    registerHydroFlowProbe(probe());
    beginHydroCommit(commitRec());
    let settle: (value: {id: string, status: 'applied'}) => void = () => {};
    announceSubmitTicket({accepted: true, id: 'submit#spec-hydro', settled: new Promise((resolve) => {
      settle = resolve;
    })});
    expect(hydroFlowStuckLying(), 'the server has said nothing yet').eq(false);
    settle({id: 'submit#spec-hydro', status: 'applied'});
    await Promise.resolve();
    await Promise.resolve();
    expect(hydroFlowStuckLying(), 'answered, and nothing moves').eq(true);
  });

  it('a frame standing ASIDE for the board is a hidden stage — the result is never walked to behind it', () => {
    // CI 2026-11-05 (`console-hydro-copied-tile`): the stage-7 copy's placement yields the stack, the answer drops the
    // last busy term while the frame is still away, and the result's read hold was spent behind the board.
    registerHydroFlowProbe(probe({busy: () => false}));
    enterWorkspace('hydro');
    beginHydroCommit(commitRec({kind: 'repeat', toPosition: 7}));
    advanceHydroCommitPhase('resolving');
    expect(hydroFlowSetAside(), 'on screen').eq(false);
    expect(yieldStackForStagedPlay(), 'the stack steps aside for the board').eq(true);
    expect(hydroFlowSetAside(), 'a yielded frame is set aside').eq(true);
    expect(hydroFlowStuckLying(), 'quiet resolving while away is a wait, not a wedge').eq(false);
    expect(resumeStackFromBoard(), 'the frame comes back').eq(true);
    expect(hydroFlowSetAside(), 'back on screen').eq(false);
    expect(hydroFlowStuckLying(), 'and a quiet resolving on screen is a missed edge again').eq(true);
    resetWorkspaceStack();
  });

  it('the stuck-flow heal routes each wedge through the flow’s own recovery door', () => {
    // `moving`, the server confirms the destination → the same advance the
    // shell’s own position watcher performs on its (missed) edge.
    registerHydroFlowProbe(probe({serverAtDestination: () => true}));
    beginHydroCommit(commitRec());
    healHydroFlowStuck();
    expect(hydroFlowState.commit?.phase).eq('resolving');
    // `resolving` / `result` → the shell’s drive door.
    let driven = 0;
    registerHydroFlowProbe(probe({drive: () => driven++}));
    healHydroFlowStuck();
    expect(driven).eq(1);
    resetHydroFlow();
    // `moving`, the server never confirmed → the refusal battery’s own
    // answer: the draft returns, B lives again.
    registerHydroFlowProbe(probe({serverAtDestination: () => false}));
    beginHydroCommit(commitRec());
    healHydroFlowStuck();
    expect(hydroFlowState.commit, 'a lost submit rolls back, never invents a result').eq(undefined);
    registerHydroFlowProbe(undefined);
  });

  it('install/uninstall registers both witnesses in the ledger and removes them cleanly', () => {
    const off = installHydroFlowWitnesses();
    try {
      const ids = presentationLedgerSnapshot().witnesses.map((w) => w.id);
      expect(ids).to.include('hydro-ceremony-owed');
      expect(ids).to.include('hydro-flow-stuck');
    } finally {
      off();
    }
    const after = presentationLedgerSnapshot().witnesses.map((w) => w.id);
    expect(after).not.to.include('hydro-ceremony-owed');
    expect(after).not.to.include('hydro-flow-stuck');
  });
});
