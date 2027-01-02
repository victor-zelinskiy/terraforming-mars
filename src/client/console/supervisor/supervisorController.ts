/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE SUPERVISOR — the console's ONE sampler (1 Hz) and what hangs off it: the liveness arbiter's tick and the shell's
 * rungs of its ladder, the wait graph's shell source and its recovery doors, the reaper of a frame of a phase that is
 * over, the forced recovery of a stuck workspace and the two directors' cures.
 *
 * Taken out of ConsoleShell.vue by scripts/shell-extract.mjs (architecture v2 — docs/claude/console/architecture-v2/
 * PLAN.md §5 · S1). THE PORT BELOW IS THE POINT OF THE SLICE: it is everything the supervisor reads of the shell, as a
 * list — every row is a fact some net samples because no owner ends it (PLAN §6 says which slice makes each row go).
 * The nets shrink by rows of this port; nothing may be added to it.
 */
import {ref} from 'vue';
import {scopedState} from '@/client/console/session/scopedState';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {SelectCardModel} from '@/common/models/PlayerInputModel';
import {consoleCardActionsUi} from '@/client/console/consoleCardActions';
import {serverUnreachable, transportDiagFacts, transportState, undeliveredQuestionSince} from '@/client/console/transport/gameTransport';
import {lookAtViewDebt, ViewDebtLook, viewFetchOnWire} from '@/client/console/transport/viewDelivery';
import {drawnRevealOffersTake} from '@/client/components/console/consoleRevealOverlayState';
import {frameAsideForBoard, remoteLandingHeldByPlayerAlone} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {scenesHoldingView} from '@/client/components/deferredViewRefresh';
import {liveViewScenes} from '@/client/components/viewScenes';
import {botStagingState} from '@/client/components/marsbot/marsBotStagedCommits';
import {presentationLedgerSnapshot} from '@/client/console/presentationLedger';
import {activeAnimationHoldDetails, activeAnimationHoldLabels, activeAnimationHoldWaits, AnimationHold, beginAnimationHold, blockingAnimationHoldCount, holdWaitsForPlayer, registerPlayerCanAnswerProbe} from '@/client/components/presentation/animationHold';
import {isTransientBeat, resetBeatStall, transientSurfaceBeats, WORKSPACE_BEAT_STALL_MS} from '@/client/console/workspaceBeatStall';
import {registerWaitRecovery, registerWaitSource, tickWaitGraph, waitGraphArming, waitGraphCures, waitGraphDigest, WaitNodeInput} from '@/client/console/waitGraph/waitGraph';
import {flowTreeDigest} from '@/client/console/kernel/flowScope';
import {WaitTarget} from '@/client/console/waitGraph/waitGraphModel';
import {setStartHostedStepHolder} from '@/client/console/parliament/startHostedHold';
import {startHostedStepToEnter} from '@/client/console/parliament/hostedParliamentStep';
import {cardReactionWaitsForTheBoard} from '@/client/console/cardReaction/cardReactionDirector';
import {cardReactionWords} from '@/client/console/cardReaction/cardReactionStage';
import {cardReactionState} from '@/client/console/cardReaction/cardReactionStage';
import {CONCLUSION_HOLD_EDGE, WAIT_ADMISSION_BOUND_MS} from '@/client/console/waitGraph/waitGraphShellBounds';
import {registerConstructionWaitSources} from '@/client/console/waitGraph/waitGraphSources';
import {holdsJudgedStill, observeStillHold, pageMoves, StillHoldState} from '@/client/console/waitGraph/motionWitness';
import {advanceLivenessRung, LAST_LINE_REST, LastLineState, lastLineStep, LIVENESS_GRACE_MS, storiesInFlight, LIVENESS_TRANSPORT_GRACE_MS, livenessStateSnapshot, PAD_OWNING_OVERLAY_SELECTOR, PLAYER_LOOK_SELECTOR, registerLivenessRelease, resetLiveness, runLivenessRung, tickLiveness} from '@/client/console/consoleLiveness';
import {barWords, BarVerb, initialStatusStanding, observeStatusStanding, statusWithoutBeat} from '@/client/console/supervisor/statusWithoutBeat';
import {initialPromiseSpell, isPromiseNeeds, observeScreenPromise, PaintedPromise} from '@/client/console/supervisor/screenPromise';
import {initialIntentSpell, observeUnansweredIntent} from '@/client/console/supervisor/unansweredIntent';
import {initialCursorSpell, observeCursor, readCursors} from '@/client/console/supervisor/cursorWitness';
import {CEREMONIES, initialCrumbSpell, observeCrumb, painted, readCrumb} from '@/client/console/supervisor/crumbWitness';
import {initialTwinSpell, observeTwin} from '@/client/console/supervisor/twinWitness';
import {initialUnpaintedSpell, observeUnpainted} from '@/client/console/supervisor/unpaintedWitness';
import {initialHiddenSpell, observeHiddenCards, readHiddenCards} from '@/client/console/supervisor/hiddenCardWitness';
import {noteLooked, noteShadow} from '@/client/console/supervisor/shadowBook';
import {consoleEndgameUi} from '@/client/console/endgame/consoleEndgameState';
import {boardPeekState} from '@/client/console/boardPeek';
import {initialLandingSpell, observeLanding} from '@/client/console/supervisor/landingWitness';
import {initialOutlivedSpell, observeOutlived} from '@/client/console/supervisor/outlivedWitness';
import {parliamentChoiceOutlived} from '@/client/console/parliament/consoleParliamentFlow';
import {parliamentPromptBridge} from '@/client/console/parliament/consoleParliamentModel';
import {submitInFlight} from '@/client/console/session/pressState';
import {pageLeaves} from '@/client/console/loadingScreenState';
import {invariantBroken} from '@/client/diagnostics/invariant';
import {rebuildConsoleSession} from '@/client/console/session/sessionRebuild';
import {noteSupervisorPass, noteSupervisorStarted, noteSupervisorStopped} from '@/client/console/session/supervisorPulse';
import {recordFieldHeartbeat} from '@/client/console/fieldRecorder';
import {inputTrailCount, inputTrailLine} from '@/client/console/inputEcho';
import {observeOscillation, OSCILLATION_REST, oscillationTurns, OscillationState} from '@/client/console/livenessOscillation';
import {PICTURE_SURFACES, SurfaceEdges, watchSurfaceEdges} from '@/client/console/supervisor/surfaceEdges';
import {isTurnTheaterOpen} from '@/client/components/presentation/presentationFlow';
import {notePageLook, pageStarvedNow, standPagePaintWitness} from '@/client/console/kernel/frameWitness';
import {unanswerableReason} from '@/common/inputs/promptAnswerable';
import {captureDiagEvidence, setDiagEvidenceProvider, withDiagEvidence} from '@/client/diagnostics/diagnosticsCapture';
import {DiagEvidence} from '@/common/diagnostics/DiagnosticModel';
import {buildStallEvidence, stallHolder, StallHolderFacts} from '@/client/console/supervisor/stallEvidence';
import {inputEchoSnapshot, setPressPictureProbe} from '@/client/console/inputEcho';
import {ANIMATION_STALL_GRACE_MS, paintedAnimationHoldAgeMs} from '@/client/console/consoleForegroundWatchdog';
import {ConsoleRevealMode} from '@/client/components/console/consoleRevealOverlayTypes';
import {closePhaseRoot, closeWorkspaceRoot, deadLiveFrames, pruneOffStageDeadFrames, stackYieldedToBoard, frameServing, workspaceFrameOnLoan, goBoardHome, popWorkspaceFrame, workspaceFrameHasNested, workspaceStackTop, workspaceStackAwaitsZone, workspaceFrameAnchor, workspaceFrameKnown, workspaceFrameAnywhere, workspaceFrameParked, workspaceStackCollapsed, workspaceStackState, workspaceFrameOffStage, workspaceFrameSelector, WORKSPACE_ROOTS, workspaceFrameStand, WorkspaceFrameKind, workspaceHostForStep, workspaceVerbTrail} from '@/client/console/consoleWorkspaceStack';
import {frameAnswering} from '@/client/console/questionHome';
import {openFrameQuestionDoor} from '@/client/console/frameQuestionDoor';
import {Phase} from '@/common/Phase';
import {isPlayedHeroActive} from '@/client/console/played/consolePlayedHero';
import {consoleStartState, releaseStartScene} from '@/client/console/consoleStartState';
import {isResourceTransferActive} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {resetConsoleActionComposerUi} from '@/client/console/consoleActionComposerUi';
import {cardsWaitForPlayer, currentRevealEvent} from '@/client/components/drawnCards/drawnCardsState';
import {ConsoleTask, corpFirstActionInStartFlow, taskFor} from '@/client/console/consoleTaskRouter';
import {leakDetectorState, runScreenCure} from '@/client/console/consoleLeakDetector';
import {expectedScreenOwners, ScreenCurePlan} from '@/client/console/screenDirector';
import {workspaceOutcomeClaimed, workspaceOutcomeBeatPending, claimWorkspaceOutcome, releaseWorkspaceOutcome, workspaceOutcomeState, workspaceOutcomeZone, workspaceClaimsRevealBatch} from '@/client/console/consoleWorkspaceOutcome';
import {releaseDiscardExchange} from '@/client/console/cardDiscard/discardExchangeBeat';
import {consoleState, closeConsoleLayers} from '@/client/console/consoleRouter';
import {isSurfaceAwaitingHandoff, surfaceMotionState} from '@/client/console/surfaceMotion/surfaceMotionState';
import {AWAITING_SAFETY_MS} from '@/client/console/surfaceMotion/surfaceMotionModel';
import {conclusionRefusalOf, handoffPendingEntries, OWED_CONCLUSION_BOUND_MS} from '@/client/console/shell/shellFlowState';
import {promptIdentityKey} from '@/client/console/turnIntents';
import {MandatoryBeat, isMandatoryBeatPresented, forceMandatoryBeacon, isMandatoryBeaconForced, registerAnnounceDoor} from '@/client/console/consoleMandatoryGate';
import {ActualStartOwner, StartOwner, StartShadowFinding, startDirectorCure, startShadowInScope, startShadowVerdict} from '@/client/console/startDirector';
import {AdmissionSignals, PromptSurface, promptAdmissionBlock} from '@/client/console/consolePromptAdmission';
import {stagedPlayState} from '@/client/console/stagedPlay';
import {owedConclusions, reaskOwedConclusion, withdrawConclusionOwe} from '@/client/console/workspaceConclusionOwe';
import type {SurfaceRegistry} from '@/client/console/shell/surfaceRegistry';
import {parkQuestionChain, setAsideRecord, takeUpQuestion} from '@/client/console/setAside';
import {flightsInTheAir} from '@/client/console/waitGraph/flightsInTheAir';
import {inputAbsorbSnapshot} from '@/client/console/inputAbsorb';
import {pageNow} from '@/client/console/kernel/flowClock';

/** How long an owed commit fold counts as «in flight» for the liveness arbiter (its tokens' 9 s fold ceiling + a beat). */
const COMMIT_FOLD_OWED_GRACE_MS = 12_000;

/** The wait graph's standing frame: the phase it is in and since when (a plain module holder — read only by the 1 Hz source). */
const waitSurfacePhase = {key: '', since: 0};

/** Since when blocking holds stood with NOTHING moving on the page (`motionWitness.ts`) — the graph's `stillMs`; read only by the 1 Hz tick. */
let pageStill: StillHoldState = {since: 0, named: false};

/**
 * THE CONTROL STAND'S DECLARED DEFECT (`?screenControl=1` only — `__conScreenControl.declareDefect(ms)`): until this
 * moment a positive control has taken a question's surface off the screen ON PURPOSE, so the liveness arbiter counts the
 * window as a NAMED thing in flight (`screen-control-defect`) instead of curing it — bounded, never longer than
 * `SCREEN_CONTROL_DEFECT_MAX_MS`. Read only by the 1 Hz liveness tick.
 */
let screenControlDefectUntil = 0;

const SCREEN_CONTROL_DEFECT_MAX_MS = 15_000;

/**
 * WHAT THIS CONTROLLER READS OF THE REST OF THE SHELL — its port. Every member here is a dependency the monolith
 * hid behind `this`; a row marked WRITTEN is state this domain changes but does not own (the next thing to untangle).
 */
export type SupervisorPort = {
  workspaceHeldForThePlayer(kind: WorkspaceFrameKind): boolean,
  $nextTick(fn?: () => void): Promise<void>,
  surfaces: SurfaceRegistry,
  readonly admissionSignals: AdmissionSignals,
  commitFoldOwed: boolean,
  readonly consoleRevealMode: ConsoleRevealMode | undefined,
  readonly deckPickActive: boolean,
  drainBoardBeats(): void,
  frameServesLiveQuestion(kind: WorkspaceFrameKind): boolean,
  readonly hostTask: ConsoleTask | undefined,
  readonly mandatoryAnnounceVisible: boolean,
  readonly mandatoryBeat: MandatoryBeat | undefined,
  readonly mandatoryChipAttention: boolean,
  readonly mandatoryDeferredActive: boolean,
  readonly mandatoryGateHeld: boolean,
  readonly nativeCompositeTask: ConsoleTask | undefined,
  openShellTaskSurface(task: ConsoleTask): void,
  parliamentLeaving: boolean,
  readonly placementActive: boolean,
  readonly playerView: PlayerViewModel,
  restoreDeferredTask(): void,
  readonly startSceneMounted: boolean,
  readonly startShadowNow: {expected: StartOwner, actual: ActualStartOwner, held: string | undefined, prompt: string},
  /** WRITTEN here. */ startStrandPrompt: number | undefined,
  /** WRITTEN here. */ startStrandYield: boolean,
  readonly taskHeldForWorkspace: boolean,
  readonly taskHostRendered: boolean,
  readonly workspaceOutcomeServingNow: boolean,
  yieldAnnounceInCycle(ask?: 'whose-time'): string,
};

/**
 * NOTHING MOVES ON THE SURFACE THAT STANDS: the board gliding to its framing UNDER a workspace is out of sight, and is no unrest of it. The
 * witnesses of a screen at rest counted it, and on a page whose glide found no rest they never looked at all (the bottle's synthetic layout,
 * 2026-12-26: one look in ten seconds of a standing question).
 */
export function stillOverTheBoard(flights: string): boolean {
  return flights.split('+').every((flight) => flight === '' || flight.startsWith('flow:ceiling:board-glide:'));
}

export function createSupervisorController(shell: SupervisorPort) {
  // ── state ────────────────────────────────────────────────────────────────────────────────────────────────────────
  /**
   * THE VERBS A GATE SWALLOWED OVER NOTHING (`LivenessSample.absorbed`). A deliberate gate stands over a flight — a
   * batch landing, a take's turn, a card's way home — and every such flight is a wait the graph knows (stage 3: every
   * wait declared). So a press a gate swallowed is evidence only when the graph says NOTHING IS IN FLIGHT at this look
   * (`flightsInTheAir` — the level doors' own reader: the graph's motion and server waits, the wire, the kernel's
   * beats): then the gate stands over nothing, and it will not open by itself. A press swallowed under a declared
   * flight is the gate doing its work, however long the flight takes (a claim's arrival waiting for its surface, five
   * seconds at its bound — the bottle's `nobel-prize`, the first table the bare count named falsely).
   *
   * …AND ONLY WHILE A GATE STILL STANDS. A gate that never opens is, at every look, a gate that is closed NOW: a press
   * swallowed by a gate that has opened since is the gate having done its work (the viewer's open and close flights —
   * a third of a second each, with no node of their own in the graph: three of them over a quarter of a minute of one
   * unchanged board were «three presses with no effect» on the gate's seed `fz0`, `backroom-deal`). The standing
   * gates are part of the PICTURE too (`signature`): a gate closing or opening is the screen changing state.
   *
   * …OF THE GATES NOBODY HAS READ YET. A gate that says what moves under it is judged AT EACH PRESS it takes
   * (`inputGateLaw.ts`): with nothing of its own moving the press counts, whatever this look would see; with its own
   * motion in the air it never does. Both halves are one count.
   */
  let unprovenSeen = 0;
  let unprovenOverNothing = 0;
  function quietAbsorbed(): number {
    const echo = inputEchoSnapshot();
    if (echo.verbAbsorbedUnproven > unprovenSeen && inputAbsorbSnapshot().active.length > 0 && flightsInTheAir() === '') {
      unprovenOverNothing += echo.verbAbsorbedUnproven - unprovenSeen;
    }
    unprovenSeen = echo.verbAbsorbedUnproven;
    return unprovenOverNothing + echo.verbAbsorbedStill;
  }
  /** The LIVENESS ARBITER's 1 Hz sampler (`consoleLiveness.ts`; the beat stall guard is one of its witnesses). */
  /** The sampler's stop — the tick is an owned tick of the SESSION (it cannot go on sampling a game screen that left). */
  const beatStallTimer = ref(undefined as (() => void) | undefined);
  /** The shell's own rungs of the liveness ladder — unregistered with the shell. */
  const livenessRungStops = ref([] as Array<() => void>);
  /** The last line's own clock (`consoleLiveness.lastLineStep`): at rest while the ladder still acts or nothing stalls. */
  let lastLine: LastLineState = LAST_LINE_REST;
  /** THE PULSE's CONTROL (`?waitGraphControl=strand` only — `__conBreakSupervisorPass()`): the pass throws from then on. */
  let passBrokenOnPurpose = false;
  /** A SCREEN THAT MOVES AND GOES NOWHERE (`livenessOscillation.ts`) — the spell being watched, one look a second. */
  let oscillation: OscillationState = OSCILLATION_REST;
  /** The picture's own edges — every mount and unmount of its surfaces, counted as it happens (`surfaceEdges.ts`). */
  let surfaceEdges: SurfaceEdges | undefined;
  /** The page's own paint, witnessed while the game screen stands (`frameWitness.standPagePaintWitness`). */
  let stopPagePaint: (() => void) | undefined;
  /** A QUESTION NOBODY CAN ANSWER (`promptAnswerable.ts`) — the question it was said of (one line per question). */
  let unanswerableTold = '';
  /** A STATUS WITH NO BEAT (`statusWithoutBeat.ts`) — the spell it was said of (`<question>|<top>`; one line per spell). */
  let statusSpellTold = '';
  /** …and since when that statement has held, unbroken — its grace is counted on the STATUS itself (`observeStatusStanding`). */
  let statusStanding = initialStatusStanding();
  let statusIdleStanding = initialStatusStanding();
  let unpaintedSpell = initialUnpaintedSpell();
  /** A VERB THAT PROMISES WHAT THE SERVER DOES NOT ASK (`screenPromise.ts`) — the broken promise standing, and the one said. */
  let promiseSpell = initialPromiseSpell();
  /** AN OFFERED A THAT IS TAKEN AND DOES NOTHING (`unansweredIntent.ts`) — the question's book of A presses. */
  let intentSpell = initialIntentSpell();
  /** The cursor of the standing screen (`cursorWitness.ts`) — a page fact of one screen, never a game's. */
  let cursorSpell = initialCursorSpell();
  /** The one line of the standing flow (`crumbWitness.ts`) — a page fact of one flow, never a game's. */
  let crumbSpell = initialCrumbSpell();
  /** Where the flow of the standing frame landed (`landingWitness.ts`) — the same. */
  let landingSpell = initialLandingSpell();
  let outlivedSpell = initialOutlivedSpell();
  /** One surface painted twice (`twinWitness.ts`) — the same. */
  let twinSpell = initialTwinSpell();
  /** A card left hidden (`hiddenCardWitness.ts`) — the same. */
  let hiddenSpell = initialHiddenSpell();
  /** The liveness arbiter's last `accepting` (a surface takes input for the live question) — read by the ghost gate. */
  const lastLivenessAccepting = ref(true);
  /** Consecutive 1 Hz passes a LIVE frame of a phase that is over has stood with no leave pending (`reapDeadPhaseFrames`). */
  const deadLiveFramePasses = ref(0);
  /** When the owed fold was first seen by the liveness tick (0 = none) — its in-flight credit is bounded. A span of the
   *  flow tree while it runs (`step:commit-fold-owed-since`), back at rest with the session. */
  const commitFoldOwedSince = scopedState('commit-fold-owed-since', 0);

  // ── verbs ────────────────────────────────────────────────────────────────────────────────────────────────────────
  /**
   * IS A FINISHED-BUT-HELD WORKSPACE A GHOST — nothing the player could be
   * acting on stands inside it? The force-teardown's airtight safety gate:
   * every term here is «the player has something genuine to do / see», so
   * their conjunction being FALSE means the workspace is holding on a phantom.
   * The witness's continuous grace guarantees this held for the whole window,
   * never a one-flush blink.
   */
  function stuckWorkspaceIsGhost(kind: WorkspaceFrameKind): boolean {
    return !workspaceFrameHasNested(kind) &&
      !workspaceFrameParked(kind) &&
      // A frame AWAY for the board is waiting for the board, not a phantom — its return re-asks the conclusion.
      !workspaceFrameOffStage(kind) &&
      !shell.workspaceOutcomeServingNow && // no live prompt/batch it serves
      // …and none of the conclusion's NAMED HOLDS that vouch for the workspace — a second effect still owed a door, a
      // walk / rally owed or playing in the hand (TR04 / TR31), the card composer's own: a party's discard still owed,
      // its payout awaited or held on the rail, a colony ledger still paying (TR23), the enacted law's step (RX36). ONE
      // table (`FRAME_HOLDS`, the outcome controller): the conclusion holds on each of them by name, and a ghost test
      // that kept its own copy called a working flow a phantom whenever the copy missed one (the Reds' payout, field
      // 2026-10-24 / 25).
      !shell.workspaceHeldForThePlayer(kind) &&
      !shell.placementActive &&
      shell.consoleRevealMode === undefined &&
      !currentRevealEvent() &&
      !isPlayedHeroActive() &&
      // …and a frame that SERVES the live question on a screen that ACCEPTS input is the player's place to answer it,
      // never a phantom (wait-graph inventory W1: the force tore down a hand serving the next `projectCard` at 10.5 s).
      !shell.frameServesLiveQuestion(kind);
  }

  /**
   * FORCE a proven-ghost workspace to board home — bypassing the guarded
   * conclusion's holds, because those holds are exactly the phantom keeping
   * it stuck. Releases the host's claim with force, drops the owed intent,
   * and NAMES everything it tore down (the leak-detector discipline: a
   * recovery that heals invisibly would have hidden this bug). This is a NET,
   * not a mechanism — every ordinary ending still routes through
   * `concludeWorkspaceFlow`; this runs only through the ghost's own door by level
   * (`workspaceConclusionOwe.drive`) and the arbiter's rung.
   */
  function forceRecoverStuckWorkspace(kind: WorkspaceFrameKind, why?: string, owedForMs = 0): void {
    const refused = conclusionRefusalOf(kind);
    console.warn(why ?? (
      `[workspace-stall] «${kind}» reported finished but could not dismiss for ` +
      `${Math.round(owedForMs / 1000)}s with nothing served — ` +
      `forcing teardown (held: ${refused})`));
    if (workspaceOutcomeState.host === kind) {
      releaseWorkspaceOutcome('workspace-stall-recovery', {force: true});
    }
    // …and what the torn-down workspace owned on the rail: a party discard's payout its composer will never fly now.
    if (kind === 'card-actions') {
      releaseDiscardExchange(consoleCardActionsUi.draft?.cardName, 'workspace-stall-recovery');
    }
    resetConsoleActionComposerUi();
    withdrawConclusionOwe(kind);
    if (workspaceFrameAnchor(kind)?.type === 'phase') {
      goBoardHome();
    } else {
      closeWorkspaceRoot(kind);
    }
    closeConsoleLayers();
    // The board is watchable again → drain any board-beat park that was
    // waiting behind this very workspace.
    void shell.$nextTick(() => shell.drainBoardBeats());
  }

  /**
   * THE LIVENESS ARBITER's sample (`consoleLiveness.ts`, 1 Hz) — the one invariant: the player can act, or something
   * is provably in flight. Every term is the console's own fact; the beat stall guard's verdict is one of the «not
   * accepting» witnesses, the leak detector's stranded verdict another.
   */
  /*
   * (THE STALE FREE-TURN REAPER stood here until 2026-11-23 — FREEZE ZERO, stage 2: a finished frame over the free
   * turn was concluded after eight seconds with nothing moving, and a claim that answered for nothing let go. Both its
   * cures are the conclusion's own DOORS BY LEVEL now — `outcomeController.lookAtConclusionDoor`: a quarter of a
   * second of painted quiet, read under the frame's own waits — and a workspace that owes its ending and reads a
   * ghost is the debt's own door (`workspaceConclusionOwe.drive`). What it named of a HELD frame is the conclude
   * track's (`servingOwnerMeasure`). The arbiter's ladder stands behind them, as behind everything.)
   */
  /**
   * THE ANCHOR RULE'S BACKSTOP (1 Hz, beside the arbiter): the off-stage homes are pruned again (a level, never an
   * edge), and a LIVE phase root whose phase is over — past its own leave — is closed by its phase's verb. A phase's
   * own leave keeps its frame for a bounded beat (the sitting's frozen results while the card it owes lands —
   * `handoffPendingEntries`; the section's own dissolve — `parliamentLeaving`), so a live dead frame is closed only
   * after three passes with no such leave pending. A close here means a lifecycle edge was missed: it is named.
   */
  function reapDeadPhaseFrames(): void {
    pruneOffStageDeadFrames();
    const dead = deadLiveFrames();
    if (dead.length === 0 || handoffPendingEntries.size > 0 || shell.parliamentLeaving) {
      deadLiveFramePasses.value = 0;
      return;
    }
    deadLiveFramePasses.value++;
    if (deadLiveFramePasses.value < 3) {
      return;
    }
    deadLiveFramePasses.value = 0;
    const stood = captureDiagEvidence();
    for (const kind of dead) {
      closePhaseRoot(kind);
    }
    closeConsoleLayers();
    withDiagEvidence(stood, () => console.warn(`[workspace-anchor] reaped a live frame of a phase that is over: ${dead.join(', ')} — ` +
      `asked: ${shell.playerView.waitingFor?.type ?? 'none'}; a lifecycle edge was missed`));
  }

  /**
   * THE SUPERVISOR STARTS WITH THE SHELL'S MOUNT (called from `mounted`, in the row it always stood in): the rungs
   * and the wait graph's sources are registered, and the one 1 Hz sampler of the console begins.
   */
  function startSupervisor(): void {
    registerLivenessRungs();
    // What stands on this game screen, for the record of a defect (`stallEvidence.ts`) — read only when one is named.
    setDiagEvidenceProvider(() => evidenceNow());
    beatStallTimer.value?.();
    // THE PULSE (`session/supervisorPulse.ts`): a pass that ran to its END is counted — the witness outside the shell
    // reads the count, and a game screen whose supervisor completes none is rebuilt by the same last line. A pass
    // that throws is said by the kernel (the tick goes on) and is NOT one: the arbiter was never reached.
    noteSupervisorStarted();
    surfaceEdges?.stop();
    surfaceEdges = watchSurfaceEdges(document.body);
    stopPagePaint?.();
    stopPagePaint = standPagePaintWitness();
    // (A hold's «I wait for the player» is believed only while the screen takes a press — the arbiter's own reading.)
    registerPlayerCanAnswerProbe(() => lastLivenessAccepting.value, () => transportState.requestInProgress && !transportState.responseArrived);
    beatStallTimer.value = consoleSessionScope().every(1000, 'the supervisor\'s tick', () => {
      if (passBrokenOnPurpose) {
        throw new Error('the supervisor\'s pass is broken on purpose (the pulse\'s control)');
      }
      // (One look: the page's paint in the second that just ended is judged before anything reads the screen.)
      notePageLook();
      // (…and none of it while the page is on its way out: its screen is a curtain, and what it asked for is another page.)
      if (!pageLeaves()) {
        checkLiveness();
      }
      noteSupervisorPass();
    });
  }

  /** …and ends with it: the sampler, every registration, the arbiter's and the beat guard's own state. */
  function stopSupervisor(): void {
    noteSupervisorStopped();
    passBrokenOnPurpose = false;
    oscillation = OSCILLATION_REST;
    surfaceEdges?.stop();
    surfaceEdges = undefined;
    stopPagePaint?.();
    stopPagePaint = undefined;
    registerPlayerCanAnswerProbe(undefined);
    unanswerableTold = '';
    statusSpellTold = '';
    statusStanding = initialStatusStanding();
    statusIdleStanding = initialStatusStanding();
    unpaintedSpell = initialUnpaintedSpell();
    promiseSpell = initialPromiseSpell();
    intentSpell = initialIntentSpell();
    cursorSpell = initialCursorSpell();
    crumbSpell = initialCrumbSpell();
    landingSpell = initialLandingSpell();
    twinSpell = initialTwinSpell();
    hiddenSpell = initialHiddenSpell();
    setDiagEvidenceProvider(undefined);
    beatStallTimer.value?.();
    beatStallTimer.value = undefined;
    for (const stop of livenessRungStops.value) {
      stop();
    }
    livenessRungStops.value = [];
    resetBeatStall();
    resetLiveness();
  }

  /** The control stand declares a defect it put in on purpose (`__conScreenControl.declareDefect`): named, bounded; `0` ends it. */
  function declareScreenControlDefect(ms: number): void {
    screenControlDefectUntil = ms <= 0 ? 0 : pageNow() + Math.min(ms, SCREEN_CONTROL_DEFECT_MAX_MS);
  }

  /** The claim as the arbiter's line names it: who holds it, for which card, how far its gates are. */
  function claimLine(): string {
    return workspaceOutcomeState.sourceCard === '' ? 'none' :
      `${workspaceOutcomeState.host}/${workspaceOutcomeState.sourceCard} [${workspaceOutcomeState.kinds.join(',')}] ${workspaceOutcomeState.stage}` +
      ` (zone ${workspaceOutcomeState.embedSlot === '' ? '-' : workspaceOutcomeZone() === '' ? 'unmounted' : 'up'}` +
      `, beat ${workspaceOutcomeBeatPending() ? 'pending' : 'done'}, arrival ${workspaceOutcomeState.arrivalDone ? 'done' : 'pending'}` +
      `, task ${shell.hostTask?.kind ?? (shell.nativeCompositeTask?.kind ?? '-')}${shell.taskHeldForWorkspace ? ' held' : ''}` +
      `${shell.taskHostRendered ? ' rendered' : ''}${shell.deckPickActive ? ' deckpick' : ''})`;
  }

  /** The admission block holding the live question's surface ('' = none) — what the heartbeat and the holder both read. */
  function questionBlock(): string {
    const wf = shell.playerView.waitingFor;
    return wf === undefined ? '' : promptAdmissionBlock(wf.type === 'space' ? 'placement' : 'host', shell.admissionSignals) ?? '';
  }

  /** The deepest frame on stage as `<kind>:<phase>` — `board` when no frame stands there. */
  function topWord(): string {
    const top = workspaceStackCollapsed() || stackYieldedToBoard() ? undefined : workspaceStackTop();
    return top === undefined ? 'board' : `${top.kind}:${top.phase}`;
  }

  /** WHO HOLDS THE QUESTION — the facts the holder's word is named from (`stallHolder`), every one already sampled here. */
  function holderFacts(beat: string | undefined, deaf: boolean, view: string, status = false): StallHolderFacts {
    const dead = deadLiveFrames();
    const blocking = activeAnimationHoldWaits().filter((h) => h.scope === 'blocking').sort((a, b) => a.since - b.since)[0];
    return {
      view,
      stranded: leakDetectorState.stranded !== undefined,
      claim: workspaceOutcomeClaimed() ? `${workspaceOutcomeState.host ?? ''}:${workspaceOutcomeState.stage}` : '',
      deadFrame: dead.length > 0 && handoffPendingEntries.size === 0 && !shell.parliamentLeaving ? dead[0] : '',
      status,
      beat: beat !== undefined,
      awaiting: isSurfaceAwaitingHandoff() ? surfaceMotionState.awaiting?.from ?? 'surface' : '',
      block: questionBlock(),
      hold: blocking?.label ?? '',
      deaf,
    };
  }

  /**
   * WHAT STANDS, FOR A DEFECT'S RECORD (`stallEvidence.ts`): the question with who may serve it and who does, and
   * everybody who holds anything — the holder the class names first, each with its age. Read only when a defect's line
   * is printed (the interceptor asks), never by the tick.
   */
  function evidenceNow(): DiagEvidence {
    const now = pageNow();
    const age = (since: number): string => `${Math.max(0, (now - since) / 1000).toFixed(1)}s`;
    const wf = shell.playerView.waitingFor;
    const task = taskFor(shell.playerView);
    const expected = task === undefined ? [] : expectedScreenOwners(task);
    const serving = task === undefined ? undefined : frameServing(task.kind);
    const debt = viewDebtNow();
    const question = wf === undefined ? (debt.undelivered ? `the SERVER asks — the view was not delivered (${debt.holder})` : 'nothing asked') :
      `asked ${wf.type}#${wf.promptId ?? ''}${wf.optional === true ? ' (optional)' : ''} · task ${task?.kind ?? 'none'} · ` +
      `may serve: ${typeof expected === 'string' ? `scope ${expected}` : expected.join(',') || 'nobody'} · ` +
      `serving frame: ${serving === undefined ? 'none' : `${serving.kind}:${serving.phase}`} · top: ${topWord()} · ` +
      `section: ${consoleState.section}/${consoleState.sheet ?? ''} · stranded: ${leakDetectorState.stranded?.inputType ?? 'no'} · ` +
      `set aside: ${consoleState.task.deferred ? 'yes' : 'no'}`;
    const beat = judgedTransientBeat();
    const holders: Array<string> = [`holder: ${stallHolder(holderFacts(beat, false, debt.holder))}`];
    if (beat !== undefined) {
      holders.push(`beat ${beat}`);
    }
    const hostBlock = wf === undefined ? undefined : promptAdmissionBlock('host', shell.admissionSignals);
    const placementBlock = wf === undefined ? undefined : promptAdmissionBlock('placement', shell.admissionSignals);
    if (hostBlock !== undefined) {
      holders.push(`admission host: ${hostBlock}`);
    }
    if (placementBlock !== undefined) {
      holders.push(`admission placement: ${placementBlock}`);
    }
    if (shell.mandatoryGateHeld) {
      holders.push(`announce gate: ${shell.mandatoryBeat?.key ?? '?'}${shell.mandatoryAnnounceVisible ? ' (plate visible)' : ''}${shell.mandatoryChipAttention ? ' (beacon)' : ''}`);
    }
    if (workspaceOutcomeClaimed()) {
      holders.push(`claim ${claimLine()}`);
    }
    for (const hold of activeAnimationHoldWaits().sort((a, b) => a.since - b.since)) {
      holders.push(`hold ${hold.label} [${hold.scope}]${hold.waitsFor !== undefined ? ` waits for the ${hold.waitsFor}` : ''} ${age(hold.since)} of ${Math.round(hold.maxHoldMs / 1000)}s`);
    }
    for (const story of presentationLedgerSnapshot().stories) {
      holders.push(`story ${story.id} ${(story.ageMs / 1000).toFixed(1)}s of ${Math.round(story.dueMs / 1000)}s${story.why !== '' ? ` — ${story.why}` : ''}`);
    }
    for (const owed of owedConclusions()) {
      holders.push(`conclusion of ${owed.kind} owed ${age(owed.since)} — held: ${conclusionRefusalOf(owed.kind)}`);
    }
    if (transportState.requestInProgress) {
      holders.push(`transport: ${transportState.responseArrived ? 'the answer is in, its gates play' : 'on the wire'} ${age(transportState.requestSince)}`);
    }
    if (surfaceMotionState.awaiting !== undefined) {
      holders.push(`awaiting a hand-over from ${surfaceMotionState.awaiting.from} ${age(surfaceMotionState.awaiting.startedAt)}`);
    }
    holders.push(`frames: ${workspaceStackState.frames.map((f) => `${f.kind}:${f.phase}`).join(';') || 'none'}` +
      `${workspaceStackCollapsed() ? ' (collapsed)' : ''}${stackYieldedToBoard() ? ' (aside for the board)' : ''}${shell.placementActive ? ' (placement)' : ''}`);
    return buildStallEvidence({question, holders}, now);
  }

  /** THE VIEW'S DEBT as it stands (`transport/viewDelivery.ts`): the server asks, the applied view does not know — and who holds it. */
  function viewDebtNow(): ViewDebtLook {
    const owedSince = undeliveredQuestionSince();
    return lookAtViewDebt({
      since: owedSince,
      fetching: owedSince !== 0 && viewFetchOnWire(),
      scenes: owedSince === 0 ? '' : scenesHoldingView(liveViewScenes()).join('+'),
      botRun: owedSince !== 0 && botStagingState.active,
      unreachable: owedSince !== 0 && serverUnreachable(),
    }, pageNow());
  }

  function checkLiveness(): void {
    reapDeadPhaseFrames();
    const wf = shell.playerView.waitingFor;
    const beat = judgedTransientBeat();
    const inFlight: Array<string> = [];
    const transport = transportDiagFacts();
    if (transport?.requestInProgress === true) {
      // A request on the wire, or an answer whose gates still play — young; an old one is the transport rung's.
      const age = pageNow() - transportState.requestSince;
      if (!transportState.responseArrived || age < LIVENESS_TRANSPORT_GRACE_MS) {
        inFlight.push(`transport@${Math.round(age / 1000)}s`);
      }
    }
    if (surfaceMotionState.awaiting !== undefined && pageNow() - surfaceMotionState.awaiting.startedAt < AWAITING_SAFETY_MS + 500) {
      inFlight.push(`awaiting:${surfaceMotionState.awaiting.from}`);
    }
    // An owed fold is in flight only within its bound (wait-graph inventory R10): a fold that never runs must not hide a
    // stall from the arbiter until the next commit.
    if (shell.commitFoldOwed) {
      if (commitFoldOwedSince.value === 0) {
        commitFoldOwedSince.value = pageNow();
      }
      if (pageNow() - commitFoldOwedSince.value < COMMIT_FOLD_OWED_GRACE_MS) {
        inFlight.push('commit-fold-owed');
      }
    } else {
      commitFoldOwedSince.value = 0;
    }
    // (On the PAINTED clock, the watchdog's own: a scene on a page that paints a frame a second is working — #89.)
    if (blockingAnimationHoldCount() > 0 && paintedAnimationHoldAgeMs() < ANIMATION_STALL_GRACE_MS) {
      inFlight.push(...activeAnimationHoldLabels().filter((l) => l.endsWith('[blocking]')));
    }
    // THE MOTION WITNESS (shadow): a blocking hold claims a story is playing — is anything on the page moving at all?
    // A hold that stood STILL is named once; the arbiter still counts it in flight until it is measured (`motionWitness.ts`).
    // Asked ONLY while a blocking hold stands (the one wait it judges): `getAnimations()` forces a style recalc, never
    // paid on a screen with nothing to judge. …and only by the holds that claim a MOTION now: a hold standing on the
    // player's time (`holdWaitsForPlayer`) may honestly stand still (`holdsJudgedStill`).
    const blocking = blockingAnimationHoldCount() > 0 ? holdsJudgedStill(activeAnimationHoldLabels(), holdWaitsForPlayer) : [];
    const blockingHeld = blocking.length > 0;
    const pageMoving = !blockingHeld || transport?.requestInProgress === true || pageMoves();
    const page = observeStillHold(pageStill, pageNow(), blockingHeld, pageMoving, pageStarvedNow() !== undefined);
    pageStill = page.state;
    if (page.cross) {
      // …AND WHAT EACH OF THEM SAYS OF ITSELF (its owner's `diagnose` — the park's step, its members, its age): the line
      // named a label and sent its reader to reproduce the game (CI's autopilot, browser game 157005).
      const names = new Set(blocking.map((l) => l.replace(/\[blocking\]$/, '')));
      const said = activeAnimationHoldDetails().filter((d) => names.has(d.slice(0, d.indexOf(':'))));
      console.warn(`[liveness] still hold — ${blocking.join(', ')} ` +
        `stand ${Math.round(page.stillMs / 1000)}s with nothing moving on the page — the wait graph judges them (dead end → hold-expire)` +
        (said.length > 0 ? ` · ${said.join(' · ')}` : ''));
    }
    if (isResourceTransferActive()) {
      inFlight.push('resource-transfer');
    }
    if (pageNow() < screenControlDefectUntil) {
      inFlight.push('screen-control-defect');
    }
    inFlight.push(...storiesInFlight(presentationLedgerSnapshot().stories));
    // ASKED IS THE SERVER'S WORD (`transport/viewDelivery.ts`): the poll says «you are being waited on» while the
    // applied view asks nothing — the view was not DELIVERED (a commit that threw, a scene flag that never released,
    // a fetch that never came back). The page reads «the other seat's turn» and accepts; the server waits for this
    // player. Judged like any unserved question — in flight while somebody provably holds it, within the bound.
    const viewDebt = viewDebtNow();
    if (viewDebt.inFlight !== '') {
      inFlight.push(viewDebt.inFlight);
    }
    const dom = (s: string) => document.querySelectorAll(s).length;
    const focused = document.querySelector('[class*="--focused"]');
    const signature = [
      wf === undefined ? 'none' : `${promptIdentityKey(wf)}#${wf.promptId ?? ''}`,
      workspaceStackState.frames.map((f) => f.kind + ':' + f.phase).join(';'),
      `${consoleState.section}/${consoleState.sheet ?? ''}`,
      PICTURE_SURFACES.map((name) => dom(`.${name}`)).join(','),
      (document.querySelector('.con-cmdbar, .con-bar, [data-command-bar]')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120),
      focused === null ? '' : `${focused.className.toString().slice(0, 40)}:${(focused.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)}`,
      String(transport?.requestInProgress ?? false),
      // …and the deliberate gates standing over the pad right now (`inputAbsorb.ts`): a gate that closes or opens is
      // the screen changing state, whatever is painted (`quietAbsorbed` — a gate that never opens stands in every look).
      inputAbsorbSnapshot().active.join(','),
    ].join('|');
    // …and a screen standing on a frame of a phase that is OVER serves nothing, whatever its own handlers take (the
    // Parliament field lock of 2026-11-06 read `accepting: true` for three minutes over the next action menu).
    // (A phase's own bounded leave — the sitting's frozen results while its card lands, the section's dissolve — is
    // not that state: it is the hand-over the screen director names and bounds.)
    const standsOnDeadFrame = deadLiveFrames().length > 0 && handoffPendingEntries.size === 0 && !shell.parliamentLeaving;
    // …AND A SCREEN THAT OFFERS ONLY A STATUS IS A BEAT, WHOEVER'S FLAG SAYS SO (`statusWithoutBeat.ts` — issue #212).
    // Everything above reads the FRAME; the bar and the pad are driven by the SURFACE, and the two can disagree for
    // ever (CI's game 632: `parliament:browse` over a section's stale `rally` stage — «Ⓐ Выполняется» the only verb,
    // 2 854 presses each «taken», `accepting: true` at every look). The WHOLE bar is the pad's own word, as B is
    // below (`backOwedOnStandingFrame`): the server asks this seat, nothing is in flight by any book, and no enabled
    // verb is offered. Counted on the STATUS's own standing (unbroken, and still — the picture's signature), for the
    // arbiter's grace and never before it: a status that stands a second between two beats is a pause, and the
    // heartbeat (which every gate reads) must not call it a stall.
    const quietMs = pageNow() - livenessStateSnapshot().progressAt;
    const bar = barVerbs();
    const statusFacts = {
      bar,
      beat: beat !== undefined,
      inFlight,
      holds: activeAnimationHoldLabels().length > 0,
      submitInFlight: submitInFlight() || transport?.requestInProgress === true,
      flights: flightsInTheAir(),
      leaving: shell.parliamentLeaving || isSurfaceAwaitingHandoff(),
      stackOffStage: workspaceStackCollapsed() || stackYieldedToBoard() || shell.placementActive,
      padOwnedElsewhere: document.querySelector(PAD_OWNING_OVERLAY_SELECTOR) !== null,
      barStands: workspaceStackTop() !== undefined && document.querySelector('.con-cmdbar') !== null,
    };
    const statusOnly = statusWithoutBeat({asked: wf !== undefined && wf.optional !== true, ...statusFacts});
    // (The grace is the STATUS's own standing, never the picture's stillness before it: a player who thought for a
    //  minute on an enabled bar must not have the first second of a status judged — `observeStatusStanding`.)
    const statusStood = observeStatusStanding(statusStanding, pageNow(), statusOnly, signature);
    statusStanding = statusStood.state;
    const statusJudged = statusOnly && statusStood.stoodMs >= LIVENESS_GRACE_MS;
    // THE SAME SCREEN WHILE NOBODY HERE IS ASKED — measured, judged by nothing yet (`shadowBook.ts`): another seat's turn makes a status true, and a workspace
    // that offers no way out of itself for ten seconds is a trap all the same, whoever is moving. How many healthy screens stand so is what the book will say.
    const statusIdle = !statusOnly && workspaceStackTop() !== undefined && statusWithoutBeat({asked: true, ...statusFacts});
    const idleStood = observeStatusStanding(statusIdleStanding, pageNow(), statusIdle, signature);
    statusIdleStanding = idleStood.state;
    if (statusIdle && idleStood.stoodMs >= LIVENESS_GRACE_MS) {
      noteShadow(`status-nobody-asked:${workspaceStackState.frames.map((frame) => `${frame.kind}:${frame.phase}`).join('>')}`,
        `bar «${barWords(bar)}» · ${Math.round(idleStood.stoodMs / 1000)} s`);
    }
    // (…AND A STEP DRAWN NOWHERE takes no press: the pad is its, and absorbs every one — `workspaceStackAwaitsZone`. Believed by its phase alone, a step whose
    // zone had gone for good read as a screen that accepts, and seventy seconds of an empty bar over a sitting's question were nobody's stall — #567.)
    const accepting = beat === undefined && leakDetectorState.stranded === undefined && !isSurfaceAwaitingHandoff() &&
      !standsOnDeadFrame && !statusJudged && workspaceStackAwaitsZone() === undefined;
    // THE FIELD FLIGHT RECORDER's heartbeat (phase 2): what the arbiter sees, once a second, kept across a reload.
    const quietS = Math.round(quietMs / 1000);
    recordFieldHeartbeat({
      prompt: wf === undefined ? '' : `${promptIdentityKey(wf)}#${wf.promptId ?? ''}`,
      accepting, inFlight,
      frames: workspaceStackState.frames.map((f) => `${f.kind}:${f.phase}`),
      section: `${consoleState.section}/${consoleState.sheet ?? ''}`,
      quietS,
      presses: livenessStateSnapshot().pressesSinceProgress,
      // What a wait waits FOR, and what the opening says it serves — the two facts the 2026-11-01 13:50 freeze lacked.
      block: questionBlock(),
      start: shell.startSceneMounted ? consoleStartState.serves ?? '' : '',
      graph: waitGraphDigest(8),
      // …and the kernel's own tree, once the picture has stood for two seconds: what stands, in what, waiting for what.
      ...(quietS >= 2 ? {flow: flowTreeDigest(14).slice(0, 900)} : {}),
    });
    // TWO THINGS THE ARBITER CANNOT SEE BY CONSTRUCTION — named here, with what stood (FREEZE ZERO, PLAN §4):
    const asked = wf === undefined ? '' : `${wf.type}#${wf.promptId ?? ''}`;
    //  · A QUESTION NOBODY CAN ANSWER: served perfectly, and it has no answer (the engine asked without checking).
    //    No rebuild helps — the next page is asked the same — so it is NAMED, once, with the game's save beside it.
    const dead = unanswerableReason(wf);
    if (dead === undefined) {
      unanswerableTold = '';
    } else if (unanswerableTold !== asked) {
      unanswerableTold = asked;
      withDiagEvidence(captureDiagEvidence(), () => console.warn(`[question] unanswerable — «${taskFor(shell.playerView)?.kind ?? 'none'}» (${wf?.type ?? 'none'}#${wf?.promptId ?? ''}): ${dead}`));
    }
    //  · A STATUS WITH NO BEAT (`statusWithoutBeat.ts`): the broken statement itself, said ONCE per spell through the
    //    one door for it — with what stood (the arbiter's own line follows in this very tick and its ladder acts). The
    //    spell is over when the statement no longer holds: a verb came back, something took flight, the screen changed.
    if (!statusOnly) {
      statusSpellTold = '';
    } else if (statusJudged && statusSpellTold !== `${asked}|${topWord()}`) {
      statusSpellTold = `${asked}|${topWord()}`;
      withDiagEvidence(captureDiagEvidence(), () => invariantBroken(`status-without-beat:${workspaceStackTop()?.kind ?? 'board'}`,
        `the server asks «${taskFor(shell.playerView)?.kind ?? 'none'}» (${wf?.type ?? 'none'}), nothing is in flight, and the bar offers no enabled verb ` +
        `(${barWords(bar)}) — top: ${topWord()}; section: ${consoleState.section}/${consoleState.sheet ?? ''}; the status stood ${Math.round(statusStood.stoodMs / 1000)}s. ` +
        'A status with no beat behind it: a surface\'s own stage disagrees with its frame, or a beat ended without handing the bar back'));
    }
    //  · A VERB THAT PROMISES WHAT THE SERVER DOES NOT ASK (`screenPromise.ts` — #279: the finale's plate promised
    //    «Разместить озеленение» over a law's option, the board took no focus, and every book above read a healthy
    //    screen). Every ENABLED verb of the bar that carries a promise is held to the applied view's question; a broken
    //    one is said ONCE per spell through the one door for it, with what stood. It names and cures nothing — whether
    //    the screen can still be answered is the arbiter's to judge, above.
    const promiseLook = observeScreenPromise(promiseSpell, pageNow(), barPromises(), wf, asked === '' ? 'nothing' : asked);
    promiseSpell = promiseLook.state;
    const promiseSaid = promiseLook.say;
    if (promiseSaid !== undefined) {
      withDiagEvidence(captureDiagEvidence(), () => invariantBroken(`screen-promise:${promiseSaid.cls}`,
        `${promiseSaid.what} — task «${taskFor(shell.playerView)?.kind ?? 'none'}»; plate ${shell.mandatoryAnnounceVisible ? 'visible' : 'not visible'}; ` +
        `top: ${topWord()}; section: ${consoleState.section}/${consoleState.sheet ?? ''}. ` +
        'A verb that promises an input the question does not hold: the branch that named it read another signal than the server asked by'));
    }
    //  · AN OFFERED VERB TAKEN FOR NOTHING (`unansweredIntent.ts` — #294: the draft's «A Пропустить» over the research buy,
    //    A pressed and taken up to nineteen times, nothing moved, until the seat went home and came back). The bar's A
    //    enabled, pressed and taken `UNANSWERED_PRESSES` times on one question, and no press of it moved the picture: said
    //    ONCE per question through the one door for it, with what stood. The arbiter, above, counts only what no handler
    //    took; this is the press a handler took and dropped.
    const echo = inputEchoSnapshot();
    const intentLook = observeUnansweredIntent(intentSpell, {asked, type: wf?.type ?? 'none', byVerb: echo.takenByVerb});
    intentSpell = intentLook.state;
    const intentSaid = intentLook.say;
    if (intentSaid !== undefined) {
      withDiagEvidence(captureDiagEvidence(), () => invariantBroken(`unanswered-intent:${intentSaid.cls}`,
        `${intentSaid.what} — task «${taskFor(shell.playerView)?.kind ?? 'none'}»; top: ${topWord()}; section: ${consoleState.section}/${consoleState.sheet ?? ''}; ` +
        `presses: ${inputTrailLine()}. An offered verb whose press a surface took and did nothing with: the bar and the surface that takes the pad disagree`));
    }
    //  THE SCREEN'S LAWS (stage 9), on every page: judged on the stack's own top surface AT REST. Each was a shadow first
    //  (`shadowBook.ts`: counted on a pilot's page until it was measured), and says itself once, with what stood.
    //  (…and the results of a finished game are PUT BY while the player walks its board: their frame stands on in the stack, and what is on the
    //   screen — the table of played cards, a colony — is no part of it. A campaign's pilot, 2026-12-28: «cursor-lost» of results nobody saw.)
    //  (…and the OPENING steps aside for the board: a decision put by, a placement, the scales — its frame stands, its scene is hidden by its own
    //   word. The gate's else15, 2026-12-29: a resource's choice put by, the wheel opened over the board, and «the line is gone» of a scene that was away.)
    const cursorFrame = workspaceStackCollapsed() || stackYieldedToBoard() || frameAsideForBoard() || (consoleEndgameUi.collapsed && workspaceStackTop()?.kind === 'endgame') ? undefined : workspaceStackTop();
    const cursorRoot = cursorFrame === undefined ? null : [...document.querySelectorAll(workspaceFrameSelector(cursorFrame.kind))].at(-1) ?? null;
    if (cursorFrame !== undefined && cursorRoot !== null) {
      const rest = accepting && inFlight.length === 0 && quietMs >= 1_000 && activeAnimationHoldLabels().length === 0 && !shell.placementActive &&
        stillOverTheBoard(flightsInTheAir()) && document.querySelector(PAD_OWNING_OVERLAY_SELECTOR) === null &&
        // (A look at the board from under the workspace: it recedes by opacity, by design.)
        boardPeekState.peek === undefined;
      const lawBroken = (id: string, what: string): void => withDiagEvidence(captureDiagEvidence(), () =>
        invariantBroken(id, `${what}; asked: ${asked === '' ? 'nothing' : asked}`));
      //  · A CURSOR THAT WAS THERE AND IS NOT (`cursorWitness.ts`): against that very screen's past.
      const cursors = rest ? readCursors(cursorRoot, WORKSPACE_ROOTS) : {marked: 0, painted: 0};
      if (cursors.painted > 0) {
        noteLooked('cursor');
      }
      const cursorLook = observeCursor(cursorSpell, {
        ...cursors,
        screen: `${workspaceStackState.frames.map((frame) => frame.kind).join('>')}:${cursorFrame.phase}/${cursorFrame.stage}|${asked}`, cls: `${cursorFrame.kind}:${cursorFrame.phase}`,
        // (A screen owes a cursor where A would act on it: an empty list, a verdict to read offer none.)
        rest: rest && bar.some((verb) => verb.control === 'confirm' && verb.enabled),
      });
      cursorSpell = cursorLook.state;
      if (cursorLook.say !== undefined) {
        lawBroken(`cursor-lost:${cursorLook.say.kind}:${cursorLook.say.cls}`, `${cursorLook.say.what}; bar: ${barWords(bar)}`);
      }
      //  · THE FLOW'S ONE LINE (`crumbWitness.ts` — stage 9): what is PAINTED of it, against this flow's own past.
      const flowFrames = workspaceStackState.frames.slice(Math.max(0, workspaceStackState.frames.findLastIndex((frame) => frame.overlay)));
      const lineRest = rest && !CEREMONIES.has(flowFrames[0].kind);
      const flowSurface = lineRest ? [...document.querySelectorAll(workspaceFrameSelector(flowFrames[0].kind))].at(-1) : undefined;
      const crumb = flowSurface === undefined ? {lines: 0, root: '', subject: '', stage: ''} : readCrumb(flowSurface);
      if (crumb.lines > 0) {
        noteLooked('crumb');
      }
      const crumbLook = observeCrumb(crumbSpell, {
        ...crumb,
        flow: `${flowFrames[0].kind}#${workspaceFrameStand(flowFrames[0].kind)}`, cls: `${flowFrames.map((frame) => frame.kind).join('>')}:${cursorFrame.phase}`,
        committed: cursorFrame.phase === 'committed' || cursorFrame.phase === 'completing', rest: lineRest,
      });
      crumbSpell = crumbLook.state;
      if (crumbLook.say !== undefined) {
        lawBroken(`flow-line:${crumbLook.say.kind}:${crumbLook.say.cls}`, crumbLook.say.what);
      }
      //  · WHERE A FINISHED FLOW LANDS (`landingWitness.ts` — stage 9): past its commit, and on its own list again over a free turn.
      const landingLook = observeLanding(landingSpell, {
        frame: `${cursorFrame.kind}#${workspaceFrameStand(cursorFrame.kind)}`, kind: cursorFrame.kind, phase: cursorFrame.phase,
        ofPhase: workspaceFrameAnchor(cursorFrame.kind)?.type === 'phase',
        // (…and a look no press of this page ever answered from: its commit was made on another device, and the look is the player's again.)
        lent: workspaceFrameOnLoan(cursorFrame.kind) || !workspaceStackState.frames.some((frame) => frame.sent === true),
        // (The menu is a task by the router's word: read as «no task» alone, the law looked only while nobody was asked.)
        free: ['actionMenu', undefined].includes(taskFor(shell.playerView)?.kind), rest,
      });
      landingSpell = landingLook.state;
      if (rest && (cursorFrame.phase === 'committed' || cursorFrame.phase === 'completing')) {
        noteLooked('landing');
      }
      if (landingLook.say !== undefined) {
        lawBroken(`flow-landing:${landingLook.say.cls}`, landingLook.say.what);
      }
      //  · NO OPENING OUTLIVES ITS GENERATION, NO CHOICE ITS QUESTION (`outlivedWitness.ts` — stage 9): at rest past the server's word that it is over.
      const choiceOver = cursorFrame.kind === 'parliament' && workspaceFrameAnchor('parliament')?.type === 'prompt' &&
        parliamentChoiceOutlived(parliamentPromptBridge(shell.playerView.waitingFor)); // (a staged door stands on no question's anchor)
      const outlivedLook = observeOutlived(outlivedSpell, {
        frame: `${cursorFrame.kind}#${workspaceFrameStand(cursorFrame.kind)}`,
        // (Cards the opening drew and the player has not taken keep it: it leaves with the last of them — while their source is being read, too.)
        over: cursorFrame.kind === 'start' && !corpFirstActionInStartFlow(shell.playerView) && !cardsWaitForPlayer() ? 'opening' :
          choiceOver ? 'choice' : undefined,
        // (Whoever has the pad: the plate of the next question was already up under the dead opening, and every other law read «the pad is elsewhere».)
        rest: accepting && inFlight.length === 0 && quietMs >= 1_000 && activeAnimationHoldLabels().length === 0,
      });
      outlivedSpell = outlivedLook.state;
      if (outlivedLook.say !== undefined) {
        lawBroken(outlivedLook.say.law, outlivedLook.say.what);
      }
      //  · THE SCREEN THAT TAKES THE PAD IS PAINTED (`unpaintedWitness.ts` — measured). The opening steps behind the board with a question put by: then it is not
      //    the screen the pad is on, and the bar says so itself.
      const unpaintedLook = observeUnpainted(unpaintedSpell, {
        frame: `${cursorFrame.kind}#${workspaceFrameStand(cursorFrame.kind)}`, painted: !rest || painted(cursorRoot),
        rest: rest && !(cursorFrame.kind === 'start' && consoleState.task.deferred),
      });
      unpaintedSpell = unpaintedLook.state;
      if (rest) {
        noteLooked('unpainted');
      }
      if (unpaintedLook.say) {
        noteShadow(`unpainted:${workspaceStackState.frames.map((frame) => frame.kind).join('>')}:${cursorFrame.phase}`,
          `bar «${barWords(bar)}» · ${cursorRoot.className.toString().slice(0, 120)} · asked ${asked === '' ? 'nothing' : asked}`);
      }
      //  · ONE STAGE, ONE INSTANCE (`twinWitness.ts` — stage 9): a surface of the stack painted more often than it has frames.
      const kinds = [...new Set(workspaceStackState.frames.map((frame) => frame.kind))];
      const twinLook = observeTwin(twinSpell, {
        screen: workspaceStackState.frames.map((frame) => frame.kind).join('>'), rest,
        painted: !rest ? [] : kinds.map((kind) => ({
          kind, frames: workspaceStackState.frames.filter((frame) => frame.kind === kind).length,
          surfaces: [...document.querySelectorAll(workspaceFrameSelector(kind))].filter((el) => painted(el)).length,
        })),
      });
      twinSpell = twinLook.state;
      if (rest) {
        noteLooked('twin');
      }
      if (twinLook.say !== undefined) {
        lawBroken(`stage-twice:${twinLook.say.kind}`, twinLook.say.what);
      }
      //  · WHAT THE SCREEN OFFERS IS THERE TO BE SEEN (`hiddenCardWitness.ts` — stage 9): a card still hidden for a flight, or thrown away; and it is what is asked.
      const question = shell.playerView.waitingFor;
      const hiddenLook = observeHiddenCards(hiddenSpell, {
        screen: `${workspaceStackState.frames.map((frame) => frame.kind).join('>')}:${cursorFrame.phase}|${asked}`,
        // (Asked only of a row A acts on: what is already picked is laid out to be looked at — the draft's «Drafted» — and no question offers it.)
        cards: rest ? readHiddenCards(cursorRoot, question?.type === 'card' && bar.some((verb) => verb.control === 'confirm' && verb.enabled) ?
          (question as SelectCardModel).cards.map((card) => card.name) : undefined) :
          {hidden: [], rejected: [], unasked: []}, rest,
      });
      hiddenSpell = hiddenLook.state;
      if (rest) {
        noteLooked('hidden-card');
      }
      if (hiddenLook.say !== undefined) {
        lawBroken(`card-hidden:${hiddenLook.say.kind}:${cursorFrame.kind}:${cursorFrame.phase}`, hiddenLook.say.what);
      }
    }
    //  · A SCREEN THAT MOVES AND GOES NOWHERE: the picture flips between the same few states by itself, so «the
    //    picture moved» restarts the stall clock every second and no rung ever runs. Named here (the line and its
    //    evidence) — and, if it goes on for as long again, ended by THE LAST LINE, asked directly: NEVER through the
    //    ladder. (The ladder releases what waits; a loop is not a wait. Fed to the arbiter as a stall, on a real
    //    page its rungs changed the picture — the loop read as «healed», came back, was named again — and every
    //    twenty seconds the «stack home» rung took the player's serving surface away, for ever: a livelock of the
    //    cure, found by `console-stall-cause` on the box, 2026-11-15. A page that turns by itself is client state
    //    that stopped following the server's truth — exactly what a rebuilt page does not have.)
    // (…counted on the picture's own EDGES too: a surface that left and came back between two looks is a round trip
    //  no look sees — `livenessOscillation.ts`, `surfaceEdges.ts`.)
    const loop = observeOscillation(oscillation, {
      promptLive: wf !== undefined && wf.optional !== true, question: asked, signature, inputs: inputTrailCount(), edges: surfaceEdges?.count() ?? 0,
    });
    oscillation = loop.state;
    const edgesTurned = surfaceEdges?.turned() ?? '';
    if (loop.verdict.oscillating && loop.verdict.first) {
      const seen = loop.verdict;
      const turning = seen.roundTrips > 0 ? `${oscillationTurns(seen.states)}; ${seen.roundTrips} round trip(s) between looks — ${edgesTurned}` : oscillationTurns(seen.states);
      withDiagEvidence(captureDiagEvidence(), () => console.warn(
        `[liveness] oscillating — the picture changed ${seen.flips} times in ${seen.looks}s among ${seen.states.length} state(s) with no press; ` +
        `asked: ${asked}; task: ${taskFor(shell.playerView)?.kind ?? 'none'}; top: ${topWord()} — turning: ${turning}`));
    }
    if (loop.verdict.oscillating && loop.verdict.due) {
      rebuildConsoleSession({
        by: 'liveness', seat: shell.playerView.id ?? '', question: asked, task: taskFor(shell.playerView)?.kind ?? 'none',
        why: `the picture turned in a loop for ${loop.verdict.standing + loop.verdict.looks - 1}s with no press — ${loop.verdict.states.length} picture(s), nothing of them an answer`,
      });
    }
    // THE WAIT GRAPH (Э2 — a shadow): the same second's waits, judged structurally — a cycle, a dangling wait, a dead
    // end, an overdue one — logged `[wait-graph] …` once per confirmed finding; nothing is acted on yet.
    lastLivenessAccepting.value = accepting;
    // (The graph's last cure before this pass: a newer one after `tickWaitGraph` is a door that acted in it.)
    const cureBefore = waitGraphCures.at(-1);
    tickWaitGraph({
      now: pageNow(), accepting,
      // (Who holds the pad when nothing accepts — a dead end of a wait for the player names it.)
      // (…with the beat BY NAME: «held by beat» alone sent its reader to replay the whole game — #209.)
      ...(accepting ? {} : {
        notAccepting: stallHolder(holderFacts(beat, false, viewDebt.holder, statusJudged)).replace(/[()]/g, '') +
          (beat === undefined ? '' : ` «${beat}», in flight ${inFlight.join(' + ') || 'nothing'}`),
      }),
      requestInFlight: transport?.requestInProgress === true,
      serverOwes: wf === undefined && shell.playerView.game.phase !== Phase.END,
      motionInFlight: inFlight.length > 0,
      // …and whether the pad is a beat's: its own node (`shellWaitNodes` — `surface:<kind>`) carries the bound.
      beatStands: beat !== undefined,
      // …and how long nothing has moved on the page: a blocking hold claiming a story while nothing plays is a dead end.
      stillMs: page.stillMs,
      // …unless the page itself is not painting: nobody is looking at it, and nothing on it is dead.
      pageStarved: pageStarvedNow() !== undefined,
      // …and a submit the server has not answered yet: what stands behind it is bounded by the transport's own minute.
      answerOnTheWire: transportState.requestInProgress && !transportState.responseArrived,
    });
    // THE PASS A DOOR ACTED IN IS NOT JUDGED (#261). A door acts inside `tickWaitGraph`, at once: the dead end's
    // «question-open» stands the question's frame again and begins its opening. Everything the arbiter reads above was
    // read BEFORE that door. When a stranded question's grace ran out in the same pass, the arbiter called a stall on the
    // screen as it stood before the cure, and its ladder's foreground rung ended the opening a few milliseconds old. (On
    // CI one strand in sixteen: the leak detector's tick and this one each re-arm after their own tick, so the gap
    // wanders; when this look sees the strand before the detector's tick does, the door and the grace meet in one
    // pass.) The next look judges what the door left
    // (`LivenessSample.doorActed`). The picture is never read again after the door: a door undone before any look would
    // then read as two moves of the screen, and a door coming back every few passes would hide a stall from the
    // arbiter and from the oscillation detector alike.
    const doorActed = waitGraphCures.at(-1) !== cureBefore;
    const verdict = tickLiveness({
      now: pageNow(),
      // …asked by the applied view — or by the server's own word the view has not heard: nothing on the page can
      // accept a question the page was never given.
      promptLive: (wf !== undefined && wf.optional !== true) || viewDebt.undelivered,
      accepting: accepting && !viewDebt.undelivered,
      inFlight,
      // A / B on any device — an optional verb with nothing to do is an honest no-op, never a wedge; an accepting
      // screen is judged only by the A / B nobody took.
      presses: inputEchoSnapshot().verbPresses,
      dropped: inputEchoSnapshot().verbDropped,
      // …and a B a handler TOOK on a frame past its commit, the server asking the player and nothing in flight: B
      // collapses such a frame by contract (`backVerbFor('committed')`), so a taken B that moved nothing is a handler
      // swallowing the verb over a wedged flow (the chairman quest's leaked beat, the owner's field lock of 2026-11-07).
      // (…judged by the press itself — the picture it found against the picture after its render, `backUnmoved`: a
      // quick B that let a pick go is no dead one, whatever the 1 Hz look happens to land on.)
      backTaken: inputEchoSnapshot().backUnmoved,
      // …and an A / B a DELIBERATE GATE swallowed WITH NOTHING DECLARED IN FLIGHT (`quietAbsorbed`).
      absorbed: quietAbsorbed(),
      backJudged: backOwedOnStandingFrame(),
      // …and a transient beat owes its end even when nobody is asked (the two-campaign rally, ledger HC).
      // …and so does a status the bar has shown for the grace with nothing behind it (`statusJudged` — a beat by the
      // pad's own word).
      beatOwed: beat !== undefined || statusJudged,
      stranded: leakDetectorState.stranded !== undefined,
      // …and a look the player opened is the player's time, whatever waits under it (`LivenessSample.playerLook`) — as a
      // drawn card is that offers its take.
      playerLook: playerLookStands() || drawnRevealOffersTake(),
      doorActed,
      signature,
    });
    if (!verdict.stalled) {
      // (A pass left unjudged is no recovery: the last line's own clock goes on — a door coming back cannot reset it.)
      if (verdict.unjudged === true) {
        return;
      }
      lastLine = LAST_LINE_REST;
      // The stall's END is evidence too: the field export reads the time-to-cure, not only that a cure ran.
      if (verdict.recovered !== undefined) {
        console.warn(`[liveness] recovered after ${Math.round(verdict.recovered.afterMs / 1000)}s, ${verdict.recovered.rungs} rung(s) run`);
      }
      return;
    }
    if (verdict.rung === undefined) {
      return;
    }
    // WHAT STOOD is read BEFORE the rung runs — the holder's word and the claim for the line (the cause class reads them:
    // `common/diagnostics/shapes.ts`), and on the stall's first line the whole evidence (`stallEvidence.ts`). Read after
    // the rung they would describe the cure: a claim the rung released would name no claim at all.
    const holder = stallHolder(holderFacts(beat, verdict.reason === 'presses-no-effect' && accepting, viewDebt.holder, statusJudged));
    const top = topWord();
    const task = taskFor(shell.playerView)?.kind ?? 'none';
    const claim = claimLine();
    const holds = activeAnimationHoldLabels().join(', ') || 'none';
    const stood = verdict.first ? captureDiagEvidence() : undefined;
    // A rung with NOTHING to release costs no gap — the next one runs in the same tick, so the first rung that acts acts
    // at once (the Hi-Tech Lab field freeze: three empty rungs cost 6 s before the claim's own release was reached).
    let rungIndex = verdict.rung;
    const empties: Array<string> = [];
    let did = runLivenessRung(rungIndex);
    while (did !== undefined && did.endsWith('nothing to release')) {
      empties.push(did);
      rungIndex++;
      did = runLivenessRung(rungIndex);
    }
    if (rungIndex !== verdict.rung) {
      advanceLivenessRung(rungIndex + 1);
    }
    const spent = did === undefined;
    if (empties.length > 0) {
      did = did === undefined ? `${empties.join(' · ')} — the ladder is spent` : `${empties.join(' · ')} · ${did}`;
    }
    // …and the claim's own GATES (CI 2026-11-09, P88's max-0 purchase: «claim … awaiting, holds: none» named no cause):
    // the zone it publishes (and whether that node stands), the beat, the arrival — and what the host prompt did with it
    // (`claimLine`, read above — before the rung). `task` · `top` · `holder` are the words the cause class is made of.
    withDiagEvidence(stood, () => console.warn(`[liveness] stall (${verdict.reason}): ${Math.round(verdict.quietMs / 1000)}s without progress, ${verdict.presses} presses; ` +
      `asked: ${wf?.type ?? (viewDebt.undelivered ? 'undelivered' : 'none')}; task: ${task}; top: ${top}; holder: ${holder}; beat: ${beat ?? 'none'}; stranded: ${leakDetectorState.stranded?.inputType ?? 'no'}; ` +
      `last in flight: ${verdict.lastInFlight.join(', ') || 'nothing'}; claim: ${claim}; holds: ${holds} — ` +
      (did === undefined ? 'the ladder is spent' : `rung ${verdict.rung}: ${did}`)));
    // NO NOTICE TO THE PLAYER (the owner, 2026-11-07: «чтобы для пользователя выглядело как будто зависания нет»):
    // the screen simply comes back. The line above is the evidence — the field log and every e2e spec read it.
    //
    // PAST THE LAST RUNG — THE LAST LINE (`session/sessionRebuild.ts`, FREEZE ZERO §4 · 6). Nothing serves the
    // question, the ladder has nothing left to release, and the screen still stands `LIVENESS_REBUILD_AFTER_MS`
    // later: the console session is rebuilt from the server's view. There was NOTHING here before — a line, and a
    // player who had to close the game. An UNSERVED screen (the player CANNOT act — the verdict's fact, whatever its
    // name) is due by time alone; a DEAF one (it says it accepts and takes no A / B) only when the player pressed
    // AGAIN past the spent ladder and that press moved nothing either (`lastLineStep` — the decision and its reasons).
    const line = lastLineStep(lastLine, {spent, unserved: verdict.unserved, presses: verdict.presses, now: pageNow()});
    lastLine = line.state;
    if (line.due) {
      rebuildConsoleSession({
        by: 'liveness', seat: shell.playerView.id ?? '',
        question: wf !== undefined ? `${wf.type}#${wf.promptId ?? ''}` : viewDebt.undelivered ? `undelivered@${shell.playerView.game.gameAge}` : '', task,
        why: verdict.unserved ?
          `the ladder is spent and the screen stood ${Math.round(verdict.quietMs / 1000)}s` :
          `the ladder is spent and ${verdict.presses} presses moved nothing in ${Math.round(verdict.quietMs / 1000)}s`,
      });
    }
  }

  /**
   * MUST B MOVE SOMETHING RIGHT NOW? The deepest live frame stands PAST ITS COMMIT (`committed` — B collapses it,
   * `backVerbFor`), on screen (no park, no yield, no placement owning the pad), and the server asks the player a
   * question. A `verdict` (B = none) and a transient beat (the pad absorbed by contract) are not judged here.
   */
  /** A view the PLAYER opened to read owns the pad (`consoleLiveness.PLAYER_LOOK_SELECTOR`) — the screen is theirs. */
  function playerLookStands(): boolean {
    return document.querySelector(PLAYER_LOOK_SELECTOR) !== null;
  }

  function backOwedOnStandingFrame(): boolean {
    const wf = shell.playerView.waitingFor;
    if (wf === undefined || wf.optional === true || workspaceStackCollapsed() || stackYieldedToBoard() || shell.placementActive) {
      return false;
    }
    if (workspaceStackTop()?.phase !== 'committed') {
      return false;
    }
    // A surface of its OWN standing over the frame takes B by its own contract (a reveal is taken with A, the
    // announce plate is answered, the viewer / journal / system menu / information screen own the pad): there B may
    // honestly do nothing — `consoleLiveness.PAD_OWNING_OVERLAYS`, each with its reason.
    if (document.querySelector(PAD_OWNING_OVERLAY_SELECTOR) !== null) {
      return false;
    }
    // …AND B IS OWED ONLY WHERE THE BAR OFFERS IT. A step that stands INSIDE the committed frame and must be answered
    // (the sitting's «ПРИЁМКА» of one drawn card: «A Забрать карту · L3 Источник» — no B) says so on the bar, and the
    // bar is the pad's own word (stage 2 — one function); a B pressed there is the player trying a door the screen
    // never offered, and eight of them are no deaf screen. (The box's whole games in a real browser, 2026-11-24 —
    // game 175: «stall (presses-no-effect): 5s without progress, 8 presses … task: externalDraw; top:
    // parliament:committed; holder: deaf» — and the ladder took the Parliament home under a draw that A was taking.)
    return barOffersBack();
  }

  /** Does the command bar offer B right now (`ConsoleCommandBar` — `data-cmd`, the command's semantic control)? */
  function barOffersBack(): boolean {
    return document.querySelector('.con-cmdbar__cmd[data-cmd="back"]:not(.con-cmdbar__cmd--disabled)') !== null;
  }

  /**
   * THE WHOLE BAR, as it is painted — every command of every bar on the page (the shell's one bar; a look's own bar
   * is that look's and is never judged): its semantic control and whether the pad may press it. The same DOM the
   * question above reads — the bar is the pad's own word (`statusWithoutBeat.ts`).
   */
  function barVerbs(): Array<BarVerb> {
    return [...document.querySelectorAll('.con-cmdbar__cmd')].map((cmd) => ({
      control: cmd.getAttribute('data-cmd') ?? '',
      enabled: !cmd.classList.contains('con-cmdbar__cmd--disabled'),
    }));
  }

  /**
   * The PROMISES the bar paints (`screenPromise.ts` — `data-promise` / `data-promise-verb`, beside the verb they belong
   * to): an ENABLED command's only — a disabled verb says the act is blocked, with its reason, and promises nothing.
   */
  function barPromises(): Array<PaintedPromise> {
    const painted: Array<PaintedPromise> = [];
    for (const cmd of document.querySelectorAll('.con-cmdbar__cmd[data-promise]:not(.con-cmdbar__cmd--disabled)')) {
      const needs = cmd.getAttribute('data-promise');
      if (isPromiseNeeds(needs)) {
        painted.push({control: cmd.getAttribute('data-cmd') ?? '', promise: {verb: cmd.getAttribute('data-promise-verb') ?? '', needs}});
      }
    }
    return painted;
  }

  /** The transient beat the arbiter judges (`workspaceBeatStall.ts`): the stack's TOP frame's (`<kind>:<phase>`), or
   *  the surface report of the kind that IS the top frame (card-actions derives its phase inside the component). */
  function judgedTransientBeat(): string | undefined {
    if (workspaceStackCollapsed() || stackYieldedToBoard() || shell.placementActive) {
      return undefined;
    }
    const top = workspaceStackTop();
    if (top === undefined) {
      return undefined;
    }
    if (isTransientBeat(top.phase)) {
      return `${top.kind}:${top.phase}`;
    }
    const reported = transientSurfaceBeats().find(([kind]) => kind === top.kind);
    return reported === undefined ? undefined : `${reported[0]}:${reported[1]}`;
  }

  /**
   * THE SHELL'S OWN RUNGS of the liveness ladder: a stalled transient beat is torn down through the one force path
   * (rank 25 — the beat stall guard's cure, now a rung), and the stack goes HOME as the last resort (rank 30 — the
   * mandatory plate re-announces whatever the server still asks; nothing of the game is lost, only the screen).
   */
  /**
   * THE START DIRECTOR'S CURE (phase 1 — `startDirectorCure`): `heal` runs the scene's own doors (the strand's
   * `healStrand`), and a door that opens nothing yields; `yield` hands the question to the shell's surfaces (the
   * strand's own yield, released on the next prompt). Named in the log under the shadow's prefix (the e2e harness
   * files it with the findings); idempotent — a cure that changes nothing reports nothing.
   */
  /**
   * A STEP OF THE START THAT NOTHING HOSTS ANY MORE (the monkey's wg2 table `field-start-sbp-triton`, 3/3 — inventory
   * R15): the server still asks the step's question (Ecology Experts' «play a card from your hand»), the start knows it
   * owes the step, but the step's own frame is gone and no new prompt edge comes to re-open it — a yield alone handed the
   * question to surfaces nobody opened (every liveness rung: «nothing to release»). The cure is the router's OWN door for
   * that question (`openShellTaskSurface` — for a play-from-hand it pushes the hand INTO the start again, the very road
   * the prompt took the first time), never while the player set the question aside (the restore card is their way back).
   */
  function reopenStartStep(): string {
    if (workspaceFrameHasNested('start')) {
      return '';
    }
    return reopenOrphanQuestion();
  }

  /**
   * THE QUESTION GETS ITS SURFACE BACK — the router's own door (`openShellTaskSurface`, the road the prompt took when it
   * arrived), for a live question no frame serves (or only the start's root, which hosts its steps in nested frames),
   * never while the player set it aside (the restore card is theirs) or a staged door owns the screen. Says what now
   * serves it ('' — nothing changed: the caller's net goes on).
   *
   * «Serves» is asked of the kind AND the mode (`frameAnswering`): read by the kind alone, a standing hand passed for
   * the home of a standard project, and the question never got its screen back. A GENERIC one is the task host's, and
   * the router's door closes the layers for it and opens nothing — so a standing frame of its kind still leaves it alone.
   */
  function reopenOrphanQuestion(): string {
    const task = taskFor(shell.playerView);
    if (task === undefined || consoleState.task.deferred || stagedPlayState.arm !== undefined) {
      return '';
    }
    const generic = task.kind === 'projectCard' && task.mode === 'generic';
    const serving = generic ? frameServing(task.kind) : frameAnswering(task);
    if (serving !== undefined && serving.kind !== 'start') {
      return '';
    }
    // A QUESTION ITS WORKSPACE HOLDS FOR ITS CLAIMED STAGE IS NO ORPHAN: it renders nowhere on purpose while the
    // stage's beat plays, and this door closes the layers — the very workspace about to host it (see `claimHoldsQuestion`).
    if (shell.taskHeldForWorkspace) {
      return '';
    }
    shell.openShellTaskSurface(task);
    const now = frameAnswering(task);
    return now !== undefined && now.kind !== 'start' ? `reopened the «${task.kind}» question in «${now.kind}»` : '';
  }

  function runStartDirectorCure(finding: Pick<StartShadowFinding, 'kind' | 'expected' | 'actual'>, by: 'liveness' | 'level'): string {
    const cure = startDirectorCure(finding);
    if (cure === 'none' || !shell.startSceneMounted) {
      return '';
    }
    const yieldNow = (): string => {
      if (shell.startStrandYield) {
        return '';
      }
      shell.startStrandPrompt = shell.playerView.waitingFor?.promptId;
      shell.startStrandYield = true;
      return 'yielded';
    };
    let did = '';
    // (…what held the deployment from settling, read BEFORE the cure — the release clears it: the box's game 2503 said
    // «expected game, on screen none: released» and nothing of the term that never settled.)
    const unsettled = shell.surfaces.at<{deploymentSettleBlockers?: () => Array<string>}>('startScene')?.deploymentSettleBlockers?.() ?? [];
    if (cure === 'release') {
      const scene = shell.surfaces.at<{releaseByDirector?: () => string}>('startScene');
      did = scene?.releaseByDirector?.() ?? '';
      if (did === '') {
        // No scene instance to ask (unmounted under a park) — the lifetime hold itself lets go.
        releaseStartScene();
        did = 'hold-released';
      }
      // A yield left by an earlier cure goes with it: the start is over, nothing is to be handed back.
      shell.startStrandYield = false;
      shell.startStrandPrompt = undefined;
    } else if (cure === 'heal') {
      const scene = shell.surfaces.at<{healStrand?: () => string}>('startScene');
      const healed = scene?.healStrand?.() ?? 'no-scene';
      did = healed === 'nothing-to-heal' || healed === 'no-scene' ? [healed, yieldNow()].filter((x) => x !== '').join(' → ') : healed;
    } else if (finding.expected === 'step' && finding.actual === 'none') {
      did = reopenStartStep() || yieldNow();
    } else {
      did = yieldNow();
    }
    if (did === '') {
      return '';
    }
    // (…AND ITS TRAIL — the stack's last verbs and what stands parked: «why does the start stand serving nothing» is the
    // road that left it there, the level door's own reading (`workspaceVerbTrail`).)
    const parked = workspaceStackState.parked.map((f) => `${f.kind}:${f.phase}`).join('>') || 'none';
    console.warn(`[start-shadow] cure «${cure}» by ${by} — expected «${finding.expected}», on screen «${finding.actual}»: ${did} · ` +
      `verbs: ${workspaceVerbTrail() || 'none'} · parked: ${parked}${unsettled.length > 0 ? ` · unsettled: ${unsettled.join(', ')}` : ''}`);
    return `${cure}: ${did}`;
  }

  /**
   * THE SCREEN DIRECTOR'S DOORS (step 4, prepared — `planScreenCure`): the detector plans, this executes an ARMED
   * plan through the doors that already stand a prompt up. Nothing is armed by default (`?screenCure=<verb,…>`).
   */
  function runScreenDirectorCure(plan: ScreenCurePlan): string {
    const task = taskFor(shell.playerView);
    if (task === undefined || plan.verb === 'none') {
      return '';
    }
    if (plan.verb === 'restore') {
      shell.restoreDeferredTask();
      return 'the parked chain restored';
    }
    if (plan.verb === 'announce') {
      // The ANNOUNCEMENT made visible — the chip's beacon, the existing reminder. Never the plate's A: the question
      // opens when the player chooses (the screen they stand in done, A on the plate), never over a draw they take.
      const beat = shell.mandatoryBeat;
      if (!shell.mandatoryGateHeld || beat === undefined || isMandatoryBeaconForced(beat)) {
        return '';
      }
      forceMandatoryBeacon(beat.key);
      return `the chip's beacon lit for «${task.kind}»`;
    }
    if (plan.verb === 'open') {
      shell.openShellTaskSurface(task);
      return `the router's door opened for «${task.kind}»`;
    }
    const then = plan.verb === 'yield' ? plan.then : undefined;
    const frames = workspaceStackState.frames.map((fr) => fr.kind).join(',');
    if (plan.door === 'goBoardHome') {
      goBoardHome();
    } else {
      closeConsoleLayers();
    }
    if (then !== undefined) {
      shell.openShellTaskSurface(task);
    }
    return `${plan.door} (was «${frames || 'no frame'}»)${then !== undefined ? ` → the router's door for «${task.kind}»` : ''}`;
  }

  /**
   * THE WAIT GRAPH's SHELL SOURCE (Э2 — a shadow; docs/claude/console/wait-graph.md): the waits the shell owns, read
   * off the state they already live in — the live question, the plate, «set aside», the standing frame, a held or
   * owed conclusion, a claim, the submit funnel, an admission block. Every edge names what the wait waits FOR, so a
   * mutual wait closes a cycle the graph sees the tick it stands (the chairman quest's field lock is
   * question → announce → surface → conclusion → question).
   */
  function shellWaitNodes(): Array<WaitNodeInput> {
    const out: Array<WaitNodeInput> = [];
    const wf = shell.playerView.waitingFor;
    const task = taskFor(shell.playerView);
    const top = workspaceStackTop();
    const signals = shell.admissionSignals;
    const beat = shell.mandatoryBeat;
    const questionId = wf === undefined || wf.optional === true ? undefined : `question:${task?.kind ?? wf.type}#${wf.promptId ?? ''}`;
    const announceId = shell.mandatoryGateHeld && beat !== undefined ? `announce:${beat.key}` : undefined;
    const deferredId = consoleState.task.deferred && wf !== undefined ? `deferred:${wf.promptId ?? ''}` : undefined;
    const owedNow = owedConclusions();
    // THE PAD IS THE BEAT'S while the top frame plays one (the arbiter's reading — `judgedTransientBeat`): whatever waits
    // for a press meanwhile waits for that frame, whose own node carries the beat's bound.
    const padOfTheBeat = top !== undefined && judgedTransientBeat() !== undefined ? `surface:${top.kind}` : undefined;
    const admission = (family: PromptSurface): string | undefined => {
      const block = promptAdmissionBlock(family, signals);
      if (block === undefined) {
        return undefined;
      }
      if (block === 'announce-gate') {
        return announceId;
      }
      // …AND THE TURN REVIEW IS THE PLAYER'S TIME (#443 — the freeze gate's `spire-table`): opened from the journal, it holds
      // «presentation» exactly as a cinematic does, and the graph gave the player's reading a cinematic's thirty-five
      // seconds — «overdue» over a table where nothing was wrong. The review takes its own press; no clock runs over it.
      // (A node of its own: a cinematic still owed when the review closes begins its own bound then, not half a minute ago.)
      const reviewStands = block === 'presentation' && isTurnTheaterOpen();
      // …AND SO IS A SCREEN OF THEIR OWN OVER THE BOARD ANOTHER SEAT'S TILE WAITS FOR («РАЗЫГРАНО», an album): the landing's own clock stands behind it, and
      // the placement held by that landing is held by the player's look (the gate's `parliament-research-vote`, 2026-12-29: thirty-eight seconds of a card
      // being read said as a landing that is late). The tile lands when they close it; a node of its own, for the same reason.
      const lookStands = block === 'remote-landing' && remoteLandingHeldByPlayerAlone();
      const id = `admission:${family}:${block}${reviewStands ? ':review' : lookStands ? ':look' : ''}`;
      // (One node per family: the question, a held conclusion and the start's hosted step may all wait on the same door.)
      if (out.some((node) => node.id === id)) {
        return id;
      }
      // THE REVEAL TAKES ITS OWN PRESS (freeze zero, stage 1 — the seed of the day on CI, 2026-11-18 ·
      // `red-lawyers-tr-first`, issue #47): «Получена карта» stood in the Parliament with «A Взять · B Взять всё» on
      // the bar, over the played card's own transient beat — the world's one «accepting» is false there (a beat
      // absorbs the pad), and the graph read a press that was being offered as one that «cannot come». The reveal on
      // screen is the surface of this press; only a reveal that is mounted nowhere leaves it to the world's answer.
      const revealStands = block === 'reveal' && document.querySelector('.con-reveal') !== null;
      out.push({
        id, family: 'admission', owner: 'consolePromptAdmission',
        targets: block === 'reveal' ? [{kind: 'player', what: 'take the revealed cards', ...(revealStands ? {accepts: true} : {})}] :
          reviewStands ? [{kind: 'player', what: 'close the turn review', accepts: true}] :
            lookStands ? [{kind: 'player', what: 'close the screen of their own over the board', accepts: true}] : [{kind: 'motion', what: block}],
        ...(block === 'reveal' || reviewStands || lookStands ? {} : {boundMs: WAIT_ADMISSION_BOUND_MS[block]}),
        detail: `${family} held by ${block}${reviewStands ? ' — the turn review the player reads' : ''}${block === 'table-answer' ? ` — ${cardReactionWords()}` : ''}`,
      });
      return id;
    };
    // THE START'S HOSTED STEP — a rally or a walk owed to the start opens at its follow-up door: the door's node is
    // published here, the step's own node waits on it (`startHostedHold.ts`, `startHostedStepHold`).
    if (startHostedStepToEnter() !== undefined && workspaceHostForStep() === 'start' && deferredId === undefined) {
      admission('followUp');
    }
    // THE QUESTION — answered by a press on whatever serves it, or held by what holds it.
    if (questionId !== undefined) {
      // …AND A CLAIM HOLDS THE QUESTION IT WILL HOST. A press that draws-then-asks («reveal two, buy the rest») claims
      // its outcome, and the purchase the same response asks renders NOWHERE until the stage's execution beat has
      // played (`taskHeldForWorkspace` — the router's own hold, bounded by the claim's machine). Read as «nothing holds
      // it», that question was a `dead-end` two seconds in — on a frame slow enough for the beat to outlast the
      // confirmation (CI; the box pinned to two cores, 4 / 6) — and its armed door opened the router's surface for
      // it: the layers closed, the workspace left under its own live claim, and the purchase rose as a standalone band
      // (`console-venus-orbital-survey`, «the purchase is EMBEDDED in the workspace»). The question waits on the CLAIM:
      // the claim's node carries the bound and the claim's own door.
      const claimHoldsQuestion = shell.taskHeldForWorkspace && workspaceOutcomeClaimed() ? `claim:${workspaceOutcomeState.host}` : undefined;
      // …AND A FRAME's BEAT HOLDS THE QUESTION BEHIND IT. A frame that does not serve the question stands on top in a
      // transient beat (the arbiter's reading — `judgedTransientBeat`): the pad is the beat's, and the question waits
      // for the frame to finish it, not for a press. Read as «answer the question» it was a `dead-end` the length of
      // the beat (the Hydronetwork's ceremony under the free turn — two green tests of the whole suite, CI run
      // 45093794154: «the screen takes no press: held by beat»). The frame's own node carries the beat's bound.
      const beatHoldsQuestion = top !== undefined && frameAnswering(task)?.kind !== top.kind ? padOfTheBeat : undefined;
      const held = announceId ?? deferredId ?? admission(task?.kind === 'space' ? 'placement' : 'host') ?? claimHoldsQuestion ?? beatHoldsQuestion;
      out.push({
        id: questionId, family: 'question', owner: 'server',
        targets: held !== undefined ? [{kind: 'node', id: held}] : [{kind: 'player', what: 'answer the question'}],
        // A question nothing holds is answered on its surface — its door opens that surface (a dead end: nothing accepts).
        ...(held === undefined ? {recovery: 'question-open'} : {}),
        detail: `${wf?.type ?? ''}${task !== undefined ? ` / ${task.kind}` : ''}`,
      });
    }
    // THE PLATE — the player's A on it, while it can be seen; else what hides it. The chip's beacon asks for a walk to the
    // board, and no press walks anywhere out of a beat: read as the player's, the plate over a play still drawing its
    // cards was a `dead-end` five seconds in (#416 — Stratospheric Expedition closed the chairman's quest and drew two).
    if (announceId !== undefined) {
      const targets: Array<WaitTarget> = shell.mandatoryAnnounceVisible ? [{kind: 'player', what: 'A on the plate'}] :
        padOfTheBeat !== undefined ? [{kind: 'node', id: padOfTheBeat}] :
          shell.mandatoryChipAttention ? [{kind: 'player', what: 'the chip\'s beacon → the board home'}] :
            top !== undefined ? [{kind: 'node', id: `surface:${top.kind}`}] :
              [{kind: 'motion', what: 'the first presentation'}];
      out.push({
        // (No bound here: the first presentation's bound is the announce machine's own state — `pending` → `late`.)
        id: announceId, family: 'announce', owner: 'consoleMandatoryGate', targets, recovery: 'announce-serve',
        detail: isMandatoryBeatPresented(beat) ? 'presented' : 'pending',
      });
    }
    // «SET ASIDE» — its way back is the restore card; with no card the wait points at nothing (dangling, A2).
    // …or, for A MINIMIZED FINALE WHOSE OWN PROMPT IS ASKED, the plate of that prompt: the beat is born by the minimize
    // itself (the session kept the prompt from the gate while the player stood in it), the plate carries the prompt's
    // own words, and its A is the way back into the session (`openMandatoryAnnounce`) — the announce node above is
    // where that wait stands. (The record says WHAT was set aside — no other deferral has a beat of its own question.)
    if (deferredId !== undefined) {
      const finalePlate = !shell.mandatoryDeferredActive && announceId !== undefined && setAsideRecord()?.what === 'finale';
      out.push({
        id: deferredId, family: 'surface', owner: 'shell:deferred',
        targets: shell.mandatoryDeferredActive ? [{kind: 'player', what: 'the restore card'}] :
          finalePlate ? [{kind: 'node', id: announceId}] : [{kind: 'node', id: 'surface:restore-card'}],
        // No restore card (inventory A2) — the set-aside question has no way back: its door un-defers it and opens its surface.
        ...(shell.mandatoryDeferredActive || finalePlate ? {} : {recovery: 'deferred-restore'}),
      });
    }
    // THE STANDING FRAME — past its commit it waits for its ending, a transient beat for its motion; a reversible
    // frame (browse / configure) is the player's own time. EVERY top frame is a node: a plate or a nested step that
    // waits for «the frame to leave» points at a frame that IS there (the field export of 2026-11-08 read five false
    // `dangling … surface:card-actions — not there` while the player browsed «Действия карт» over a pending plate).
    if (top !== undefined) {
      // THE FRAME'S PHASE AS THE ARBITER JUDGES IT (`judgedTransientBeat`): a surface that derives its phase inside the
      // component (card-actions) reports its beat and writes nothing to its frame — the node read the frame's `browse`
      // and said «the player browses — B leaves» of a composer paying a ledger, its pad absorbed by the beat: a dead
      // end that named a wait nobody had (`wait-graph/dead-end/surface:card-actions — held by beat` under a green
      // `console-draw-one-batch-sealed-ledger`, CI 2026-11-22). One reading of «is this frame in a beat» for both.
      const beatPhase = isTransientBeat(top.phase) ? top.phase : transientSurfaceBeats().find(([kind]) => kind === top.kind)?.[1];
      const inBeat = beatPhase !== undefined;
      const reversible = !inBeat && top.phase !== 'committed';
      // A BEAT WHOSE STAGE SHOWS A REVEAL waits for the player's take, not for a motion (freeze zero, stage 1 — CI,
      // the seed of the day · `red-lawyers-tr-first`, 6 of 6: «overdue surface:parliament (executing) — past its 12 s
      // bound» while «Получена карта» stood with «A Взять» on the bar). The reveal takes its own press; the beat ends
      // with it. A beat with no reveal over it is the bounded motion it always was.
      const revealOverBeat = inBeat && !owedNow.some((o) => o.kind === top.kind) && document.querySelector('.con-reveal') !== null;
      const targets: Array<WaitTarget> = owedNow.some((o) => o.kind === top.kind) ? [{kind: 'node', id: `conclusion:${top.kind}`}] :
        revealOverBeat ? [{kind: 'player', what: 'take the revealed cards', accepts: true}] :
          inBeat ? [{kind: 'motion', what: `${top.kind}:${beatPhase}`}] :
            questionId !== undefined && frameAnswering(task)?.kind === top.kind ? [{kind: 'node', id: questionId}] :
              reversible ? [{kind: 'player', what: 'the player browses — B leaves'}] :
                [{kind: 'player', what: 'B collapses / A continues'}];
      // The node's age is the age of THIS PHASE of the frame, never of the frame (a hand that stood `committed` and then
      // `executing` read 47 s of a 12 s beat — the monkey's wg2 `stratospheric-expedition-sole`): its id stays the frame's
      // (the plate and the conclusion point at it), its `since` is re-stamped at every phase change.
      const phaseKey = `${top.kind}:${beatPhase ?? top.phase}`;
      if (waitSurfacePhase.key !== phaseKey) {
        waitSurfacePhase.key = phaseKey;
        waitSurfacePhase.since = pageNow();
      }
      out.push({
        id: `surface:${top.kind}`, family: 'surface', owner: `workspace:${top.kind}`, targets, since: waitSurfacePhase.since,
        ...(inBeat && !owedNow.some((o) => o.kind === top.kind) && !revealOverBeat ? {boundMs: WORKSPACE_BEAT_STALL_MS} : {}),
        detail: beatPhase ?? top.phase,
      });
    }
    // A HELD / OWED CONCLUSION — by the reason it held on. One node per frame that owes (a debt is the frame's own
    // run now — `workspaceConclusionOwe.ts`; two workspaces owe independently).
    for (const owed of owedNow) {
      const reason = conclusionRefusalOf(owed.kind);
      const claimed = workspaceOutcomeState.host === owed.kind && workspaceOutcomeClaimed();
      // The edge by the hold's REASON — one typed table (`CONCLUSION_HOLD_EDGE`, exhaustive: a new reason names its edge).
      const edge = (CONCLUSION_HOLD_EDGE as Partial<Record<string, string>>)[reason] ?? 'motion';
      const followUp = edge === 'follow-up' ? admission('followUp') : undefined;
      const targets: Array<WaitTarget> =
        edge === 'question' ? [{kind: 'node', id: questionId ?? 'question:none'}] :
          edge === 'nested' && top !== undefined && top.kind !== owed.kind ? [{kind: 'node', id: `surface:${top.kind}`}] :
            edge === 'claim' && claimed ? [{kind: 'node', id: `claim:${owed.kind}`}] :
              edge === 'follow-up' ? [followUp !== undefined ? {kind: 'node', id: followUp} : {kind: 'server', what: 'the follow-up step'}] :
                edge === 'player' ? [{kind: 'player', what: 'restore the parked flow'}] :
                  [{kind: 'motion', what: `held: ${reason}`}];
      out.push({
        id: `conclusion:${owed.kind}`, family: 'conclusion', owner: `workspace:${owed.kind}`, targets,
        since: owed.since,
        // A conclusion that DELEGATES its wait (a nested step, its claim, the question, the player's restore of a parked
        // flow) carries no clock of its own — the node it waits on does; only a motion edge is the conclusion's own
        // escalation. Bounded throughout, it read `overdue` behind a nested step the player was answering and behind a
        // minimized start nobody had restored yet (the monkey's wg2 pass: `red-lawyers-tr-first`, `pluto-settlements-2`).
        ...(targets[0]?.kind === 'motion' ? {boundMs: OWED_CONCLUSION_BOUND_MS} : {}),
        recovery: 'workspace-conclusion', detail: reason,
      });
    }
    // A CLAIM — awaiting its answer (bounded by its safety), or presenting its outcome to the player.
    if (workspaceOutcomeClaimed()) {
      const awaiting = workspaceOutcomeState.stage === 'awaiting';
      // An answer already IN waits for its presentation (the reconciler's tick, the arrival), never for the server —
      // read as the server's, every optimistic play claim was a false `dead-end` (the field export of 2026-11-08).
      const answered = awaiting && workspaceOutcomeState.answerIn;
      // A claim whose HOST is gone waits on a surface that is not there — dangling (the Hi-Tech Lab field freeze).
      const hostGone = workspaceOutcomeState.host !== undefined && !workspaceFrameAnywhere(workspaceOutcomeState.host);
      // …and an answer still ON THE WIRE is the SUBMIT's to wait for: the claim waits on the funnel's own node, whose
      // bound is the transport's (its minute of silence) — a private twenty seconds over it read `overdue` under a
      // server that was merely slow to the transport's own measure (FREEZE ZERO, stage 4 — the fault pass).
      const onTheWire = awaiting && !answered && transportState.requestInProgress && !transportState.responseArrived;
      // …and an answer the claim awaits that is the PLAYER's to give: nothing on the wire, the server asking the seat a
      // question of its own — the claim's next view comes after that answer, and the question's node carries the wait
      // (the freeze gate's seed of the day, `d20261128:habitat-science-pluto2` — issue #196: Habitat Science's ledger
      // drew for Pluto and asked the discard, the player looked away, and at twenty seconds the graph filed
      // `wait-graph/overdue/claim:card-actions … [draw] awaiting` over a question standing for the player).
      // (Never where the question itself waits on this claim — `claimHoldsQuestion`: the two would wait on each other.)
      // (…whether or not the press's own answer is IN: a claim whose answer arrived carrying that question presents the
      // rest of its outcome after the player's answer — the draw's take, then the discard of the same ledger.)
      // (…and never the action MENU: the server back at the turn's menu says the action is over — what the claim owes
      // then is its own presentation, the motion below.)
      const askedOfThePlayer = awaiting && !onTheWire && !transportState.requestInProgress && questionId !== undefined &&
        task?.kind !== 'actionMenu' && !shell.taskHeldForWorkspace;
      // …and a claim whose HOST the player set aside («Свернуть» — the board's plate «A Открыть» brings it back): the
      // question it holds waits for that return, the player's wait, and a player's wait has no bound (the same seed:
      // the player left the discard for the board, and the bound ran over the plate).
      const hostAside = awaiting && !answered && !onTheWire && workspaceOutcomeState.host !== undefined &&
        workspaceFrameParked(workspaceOutcomeState.host);
      // …and a claim whose outcome stands IN LINE behind cards that are not its own, open for the player to take (the monkey's `else9:field-hydro-terminal`: a card
      // played on another device drew two, a rival's trade paid a colony's bonus after it — and the bonus was «overdue» at twenty seconds of the player's reading).
      const inLineBehind = awaiting && !onTheWire ? currentRevealEvent() : undefined;
      const behindAnotherTake = inLineBehind !== undefined && !workspaceClaimsRevealBatch(inLineBehind) && document.querySelector('.con-reveal') !== null;
      out.push({
        id: `claim:${workspaceOutcomeState.host}`, family: 'claim', owner: 'consoleWorkspaceOutcome',
        targets: behindAnotherTake ? [{kind: 'player', what: 'take the cards that stand before it', accepts: true}] : hostAside ? [{kind: 'player', what: `bring the ${workspaceOutcomeState.host} back (its plate)`}] :
          hostGone ? [{kind: 'node', id: `surface:${workspaceOutcomeState.host}`}] :
            askedOfThePlayer ? [{kind: 'node', id: questionId}] :
              answered ? [{kind: 'motion', what: 'the claimed outcome presents (or the reconciler lets it go)'}] :
                onTheWire ? [{kind: 'node', id: 'transport:submit'}] :
                  awaiting ? [{kind: 'server', what: 'the claimed answer'}] : [{kind: 'player', what: 'take the claimed outcome'}],
        ...(awaiting && !onTheWire && !askedOfThePlayer && !hostAside && !behindAnotherTake ? {boundMs: 20_000} : {}), recovery: 'workspace-outcome',
        detail: `${workspaceOutcomeState.sourceCard} [${workspaceOutcomeState.kinds.join(',')}] ${workspaceOutcomeState.stage}`,
      });
    }
    // THE SUBMIT FUNNEL — the wire, then the answer's own gates.
    if (transportState.requestInProgress) {
      out.push({
        id: 'transport:submit', family: 'transport', owner: 'gameTransport',
        targets: transportState.responseArrived ? [{kind: 'motion', what: 'the answer\'s cinematic gates'}] : [{kind: 'server', what: 'the answer'}],
        since: transportState.requestSince > 0 ? transportState.requestSince : undefined,
        boundMs: transportState.responseArrived ? LIVENESS_TRANSPORT_GRACE_MS : 60_000, recovery: 'transport-funnel',
      });
    }
    return out;
  }

  /**
   * WHAT HOLDS THE START'S HOSTED STEP — the gates of its door (`startController.startHostedStepDue`) read in their
   * order, each answered by the node that IS that gate (`startHostedHold.ts`): the frame standing above the start, the
   * question set aside, the follow-up family's admission (published by `shellWaitNodes` in the same tick), a card
   * reaction playing first. Undefined when nothing holds it — its open is owed now.
   */
  function startHostedStepHold(): WaitTarget | undefined {
    if (startHostedStepToEnter() === undefined) {
      return undefined;
    }
    const top = workspaceStackTop();
    if (workspaceHostForStep() !== 'start') {
      return top !== undefined ? {kind: 'node', id: `surface:${top.kind}`} : undefined;
    }
    const wf = shell.playerView.waitingFor;
    if (consoleState.task.deferred && wf !== undefined) {
      return {kind: 'node', id: `deferred:${wf.promptId ?? ''}`};
    }
    const block = promptAdmissionBlock('followUp', shell.admissionSignals);
    if (block === 'announce-gate') {
      const beat = shell.mandatoryBeat;
      return shell.mandatoryGateHeld && beat !== undefined ? {kind: 'node', id: `announce:${beat.key}`} : {kind: 'motion', what: 'the announce gate'};
    }
    if (block !== undefined) {
      return {kind: 'node', id: `admission:followUp:${block}`};
    }
    return cardReactionState.phase !== 'idle' && !cardReactionWaitsForTheBoard() ? {kind: 'motion', what: `a card reaction plays first (${cardReactionState.phase})`} : undefined;
  }

  /** The picture a B is judged against (`inputEcho.setPressPictureProbe`): the question, the stack, the bar, the focus. */
  function pressPicture(): string {
    const wf = shell.playerView.waitingFor;
    const focused = document.querySelector('[class*="--focused"]');
    return [
      wf === undefined ? 'none' : `${wf.type}#${wf.promptId ?? ''}`,
      workspaceStackState.frames.map((f) => f.kind + ':' + f.phase).join(';'),
      `${consoleState.section}/${consoleState.sheet ?? ''}`,
      (document.querySelector('.con-cmdbar')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 160),
      focused === null ? '' : `${focused.className.toString().slice(0, 40)}:${(focused.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)}`,
    ].join('|');
  }

  function registerLivenessRungs(): void {
    setPressPictureProbe(pressPicture);
    livenessRungStops.value = [
      () => setPressPictureProbe(undefined),
      setStartHostedStepHolder(startHostedStepHold),
      registerWaitSource('shell', () => shellWaitNodes()),
      // …and the registries every presentation wait goes through — holds, ledger stories, the park — BY CONSTRUCTION (Э4).
      ...registerConstructionWaitSources(),
      // THE WAIT GRAPH's DOORS (Э3): what the shell's own waits yield through when a confirmed cycle names them — every
      // one an EXISTING path (the plate acknowledged where its question's surface already stands, the conclusion's
      // question door, the claim's forced release), never a press on the player's behalf.
      registerWaitRecovery('announce-serve', () => shell.yieldAnnounceInCycle()),
      // …and the same door for a plate whose FIRST PRESENTATION is overdue: the bound is the announce machine's own
      // (`consoleMandatoryAnnounce.ts` — `pending` is a beat), no longer the wait graph's `overdue` judgement.
      (() => {
        registerAnnounceDoor(() => {
          const did = shell.yieldAnnounceInCycle();
          if (did !== '') {
            console.warn(`[mandatory-gate] the plate's door — ${did}`);
          }
        }, () => shell.yieldAnnounceInCycle('whose-time'));
        return () => registerAnnounceDoor(undefined);
      })(),
      registerWaitRecovery('workspace-conclusion', (node) => {
        const kind = node.id.slice('conclusion:'.length) as WorkspaceFrameKind;
        const result = openFrameQuestionDoor(kind);
        if (result === 'served') {
          reaskOwedConclusion(kind);
          return `«${kind}»'s question door opened the question in place`;
        }
        return '';
      }),
      registerWaitRecovery('workspace-outcome', () => (releaseWorkspaceOutcome('wait-graph', {force: true}) ? 'the claim released' : '')),
      // A QUESTION ASKED OF NOBODY (a dead end — nothing on screen accepts, nothing holds it, nothing in flight): the
      // router's own door for that question, the road it took when it arrived (R15 generalized — the start's step lost
      // to a B mid-open was its first field shape).
      registerWaitRecovery('question-open', () => reopenOrphanQuestion()),
      // «SET ASIDE» WITH NO WAY BACK (inventory A2 — no restore card: no minimizable live task, nothing parked, the start
      // not serving): the question is un-set-aside and its surface opened through the router — the player is handed the
      // decision they could not reach, never answered for.
      registerWaitRecovery('deferred-restore', () => {
        if (!consoleState.task.deferred || shell.mandatoryDeferredActive) {
          return '';
        }
        takeUpQuestion('recovered');
        const did = reopenOrphanQuestion();
        return did !== '' ? `un-set-aside — ${did}` : 'un-set-aside (the question stands for its plate)';
      }),
      // THE DEAD END's POSITIVE CONTROL (`?waitGraphControl=strand` — never in a game): `__conStrandQuestion()` takes the
      // frame that serves the live question off the stack WITHOUT setting it aside — the R15 shape on demand; the graph
      // must give the question its surface back by itself.
      ...(new URLSearchParams(window.location.search).get('waitGraphControl') === 'strand' ? ((): Array<() => void> => {
        (window as unknown as {__conStrandQuestion?: () => string}).__conStrandQuestion = () => {
          const task = taskFor(shell.playerView);
          const frame = task === undefined ? undefined : frameServing(task.kind);
          if (frame === undefined || workspaceStackTop()?.kind !== frame.kind) {
            return '';
          }
          popWorkspaceFrame();
          return frame.kind;
        };
        // …and THE ORPHANED CLAIM on demand (the Hi-Tech Lab freeze): a claim placed for a host that is nowhere.
        (window as unknown as {__conOrphanClaim?: () => boolean}).__conOrphanClaim = () => {
          if (workspaceOutcomeClaimed() || workspaceFrameKnown('card-actions')) {
            return false;
          }
          claimWorkspaceOutcome('card-actions', 'Hi-Tech Lab', ['draw', 'pick'], 0, 1, 'card');
          return true;
        };
        // …and THE STILL HOLD on demand (the motion witness's control): a blocking hold with nothing on the page moving.
        let still: AnimationHold | undefined;
        (window as unknown as {__conStillHold?: () => boolean}).__conStillHold = () => {
          still?.release();
          // The control's own recovery: a ceiling (or a rung) that ends the hold drops the handle — nothing else stood on it.
          still = beginAnimationHold('wait-graph-control:still', {maxHoldMs: 25_000, expire: () => {
            still = undefined;
          }});
          return true;
        };
        // …and THE ARBITER'S OWN CASE on demand (the control of a stall's CAUSE and OUTCOME — `console-stall-cause.spec`):
        // the graph stops acting on what it finds, so a question stranded by the seam above is the arbiter's to judge.
        (window as unknown as {__conDisarmWaitCures?: () => void}).__conDisarmWaitCures = () => {
          waitGraphArming.armed = new Set();
        };
        // …and THE WATCHER THAT DOES NOT RUN on demand (the pulse's control — `supervisorPulse.ts`): every pass of the
        // supervisor throws from now on, so nothing inside the shell can ask for the last line — the witness must.
        (window as unknown as {__conBreakSupervisorPass?: () => void}).__conBreakSupervisorPass = () => {
          passBrokenOnPurpose = true;
        };
        // …and A SCREEN THAT MOVES AND GOES NOWHERE on demand (the oscillation's control — `livenessOscillation.ts`): a
        // surface of the arbiter's own picture (the journal's panel, empty and unseen) comes and goes once a second by
        // itself — the blinking modal. A tick of the session: it ends with the game screen, like the loop it stands for.
        let stopBlink: (() => void) | undefined;
        const ghost = document.createElement('div');
        ghost.className = 'con-journal';
        ghost.style.display = 'none';
        (window as unknown as {__conBlinkSurface?: () => void}).__conBlinkSurface = () => {
          stopBlink?.();
          stopBlink = consoleSessionScope().every(1_000, 'the blink of the oscillation control', () => {
            if (ghost.isConnected) {
              ghost.remove();
            } else {
              document.body.appendChild(ghost);
            }
          });
        };
        return [() => {
          stopBlink?.();
          ghost.remove();
          delete (window as unknown as {__conBlinkSurface?: unknown}).__conBlinkSurface;
          still?.release();
          delete (window as unknown as {__conBreakSupervisorPass?: unknown}).__conBreakSupervisorPass;
          delete (window as unknown as {__conDisarmWaitCures?: unknown}).__conDisarmWaitCures;
          delete (window as unknown as {__conStrandQuestion?: unknown}).__conStrandQuestion;
          delete (window as unknown as {__conOrphanClaim?: unknown}).__conOrphanClaim;
          delete (window as unknown as {__conStillHold?: unknown}).__conStillHold;
        }];
      })() : []),
      // THE WAIT GRAPH's POSITIVE CONTROL (`?waitGraphControl=1` — never in a game): a mutual wait put in on purpose (the
      // chairman quest's field shape), so a stand proves the shadow sees, confirms and logs a cycle end to end.
      // Its plate carries a door (Э3): the graph breaks the planted cycle through it, and the cycle is gone after.
      ...(new URLSearchParams(window.location.search).get('waitGraphControl') === '1' ? ((): Array<() => void> => {
        const control = {broken: false};
        return [
          registerWaitSource('control', () => (control.broken ? [] : [
            {id: 'control:conclusion', family: 'conclusion', owner: 'control', targets: [{kind: 'node', id: 'control:question'}]},
            {id: 'control:question', family: 'question', owner: 'control', targets: [{kind: 'node', id: 'control:plate'}]},
            {id: 'control:plate', family: 'announce', owner: 'control', targets: [{kind: 'node', id: 'control:conclusion'}], recovery: 'control-door'},
          ] as Array<WaitNodeInput>)),
          registerWaitRecovery('control-door', () => {
            control.broken = true;
            return 'the planted plate yielded';
          }),
        ];
      })() : []),
      registerLivenessRelease({
        rank: 15,
        name: 'start-director',
        release: () => {
          // A standing DISAGREEMENT of the start shadow on a stalled screen — cured through the existing doors.
          const s = shell.startShadowNow;
          if (!startShadowInScope(s.expected, s.actual) || startShadowVerdict(s.expected, s.actual, s.held) !== 'disagree') {
            return '';
          }
          return runStartDirectorCure({kind: 'disagree', expected: s.expected, actual: s.actual}, 'liveness');
        },
      }),
      registerLivenessRelease({
        rank: 17,
        name: 'screen-director',
        // A CONFIRMED screen-shadow finding still standing on a stalled screen: its planned cure through the owner's
        // door — executed only when its verb is armed (step 4, prepared); the dry run names the plan and does nothing.
        release: () => runScreenCure('liveness'),
      }),
      registerLivenessRelease({
        rank: 25,
        name: 'workspace-beat',
        release: () => {
          const beat = judgedTransientBeat();
          if (beat === undefined) {
            return '';
          }
          const kind = beat.split(':')[0] as WorkspaceFrameKind;
          forceRecoverStuckWorkspace(kind, `[workspace-stall] beat «${beat}» torn down by the liveness arbiter`);
          return `tore down ${beat}`;
        },
      }),
      registerLivenessRelease({
        rank: 30,
        name: 'stack-home',
        release: () => {
          const away = workspaceStackState.frames.length > 0 || consoleState.section !== 'board' || consoleState.sheet !== undefined;
          if (!away) {
            return '';
          }
          const where = `${consoleState.section}/${consoleState.sheet ?? ''} [${workspaceStackState.frames.map((f) => f.kind).join(';')}]`;
          resetConsoleActionComposerUi();
          goBoardHome();
          closeConsoleLayers();
          return `home from ${where}`;
        },
      }),
      registerLivenessRelease({
        // THE PHASE ROOT THAT STAYED (2026-11-07): `goBoardHome` keeps a phase-anchored root by definition (it IS the
        // phase), so a sitting / draft / opening whose own surface went deaf survived every rung above. It is PARKED —
        // never closed: its phase still stands, the plate re-announces it, and the player's restore mounts the section
        // FRESH (its unmount kills whatever run was wedged). Nothing is answered for the player.
        rank: 31,
        name: 'phase-root-park',
        release: () => {
          const root = workspaceStackState.frames[0];
          if (root === undefined || root.anchor.type !== 'phase') {
            return '';
          }
          const kinds = workspaceStackState.frames.map((f) => f.kind).join(';');
          // (PARKING IS ONE VERB, AND IT CARRIES ITS RECORD — the box's game 3011: the bare stack verb left the board home
          // with the sitting parked and nothing set aside, no plate and no restore card, for nineteen seconds.)
          parkQuestionChain();
          closeConsoleLayers();
          return `parked the phase root [${kinds}]`;
        },
      }),
    ];
  }

  return {
    beatStallTimer,
    livenessRungStops,
    lastLivenessAccepting,
    deadLiveFramePasses,
    commitFoldOwedSince,
    stuckWorkspaceIsGhost,
    forceRecoverStuckWorkspace,
    reapDeadPhaseFrames,
    startSupervisor,
    stopSupervisor,
    declareScreenControlDefect,
    checkLiveness,
    backOwedOnStandingFrame,
    judgedTransientBeat,
    reopenStartStep,
    reopenOrphanQuestion,
    runStartDirectorCure,
    runScreenDirectorCure,
    shellWaitNodes,
    registerLivenessRungs,
  };
}

export type SupervisorController = ReturnType<typeof createSupervisorController>;
