import {expect} from 'chai';
import {computed, nextTick} from 'vue';
import {advanceQuestion, resetQuestionScope} from '@/client/console/session/questionScope';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {ceilingStats, resetCeilingStats} from '@/client/console/waitGraph/ceilingWait';
import {announceSubmitTicket, SubmitSettle} from '@/client/console/transport/submitTicket';
import {collectWaitNodes} from '@/client/console/waitGraph/waitGraph';
import {flightsInTheAir} from '@/client/console/waitGraph/flightsInTheAir';
import {
  adoptWorkspaceFrame,
  releaseAdoptedFrame,
  workspaceFrameAnchor,
  workspaceFrameCovered,
  workspaceFrameOnLoan,
  workspaceFramePushedByPrompt,
  closePhaseRoot,
  deadLiveFrames,
  offStageDeadFrames,
  parkedChainQuestion,
  phaseRootAnywhere,
  pruneOffStageDeadFrames,
  registerAnchorDropListener,
  registerFrameAnchorDead,
  registerOffStageAnchorDead,
  stackYieldedToBoard,
  yieldStackToBoard,
  resumeStackFromBoard,
  setWorkspaceFrameSubject,
  workspaceFrameOffStage,
  workspaceFramePhase,
  workspaceFrameKnownPhase,
  workspaceSceneHidden,
  workspaceSceneOnStage,
  yieldStackForStagedPlay,
  FrameAnchor,
  WORKSPACE_FRAME_KINDS,
  WORKSPACE_STACK_SCHEMA,
  collapseWorkspaceStack,
  frameServing,
  hydrateWorkspaceStack,
  popWorkspaceFrame,
  descendWorkspaceFrame,
  enterWorkspace,
  goBoardHome,
  leaveWorkspace,
  probeWorkspacePresence,
  pushWorkspaceFrame,
  questionSurfaceAbsent,
  reconcileWorkspaceStack,
  resetWorkspaceStack,
  restoreWorkspaceStack,
  workspaceLateralBackTarget,
  serializeWorkspaceStack,
  setWorkspaceFramePhase,
  setWorkspaceFrameServes,
  setWorkspaceFrameSlot,
  setWorkspaceFrameStage,
  stackServes,
  truncateWorkspaceStack,
  closeWorkspaceRoot,
  closeWorkspaceSheet,
  workspaceFrameHasNested,
  workspaceFrameHost,
  workspaceStepRoot,
  workspaceFrameIndex,
  workspaceFrameIsOverlay,
  workspaceFrameMounted,
  workspaceFrameParked,
  workspaceFrameAnywhere,
  workspaceFrameKnown,
  workspaceFrameRenders,
  workspaceFlowFrameMounted,
  workspaceFrameIsLookBesidePark,
  workspaceStackAwaitsZone,
  workspaceHostForStep,
  yieldedStackHosts,
  yieldedStackIsALook,
  foldStepsOf,
  workspaceHostYieldsScene,
  workspaceKindSpec,
  workspaceSurfacesFor,
  workspaceFrameRoot,
  workspaceFrameSelector,
  workspaceFrameTarget,
  workspacePresentDepth,
  workspaceStackAcceptsInput,
  workspaceStackBack,
  workspaceStackBackVerb,
  discardWorkspacePark,
  workspaceStackCollapsed,
  workspaceStackCrumb,
  workspaceStackDepth,
  workspaceStackSection,
  workspaceStackSheet,
  workspaceStackState,
  workspaceStackTop,
  workspaceStepsEmbeddedIn,
  hostedStepLeaving,
} from '@/client/console/consoleWorkspaceStack';
import {reportSurfaceBeat} from '@/client/console/workspaceBeatStall';
import type {WorkspaceFrameKind} from '@/client/console/consoleWorkspaceStack';
import type {TaskKind} from '@/client/console/consoleTaskRouter';
import {buildWorkspaceHeader} from '@/client/console/consoleWorkspaceHeader';
import {workspaceConclusionFor} from '@/client/console/consoleWorkspaceFlow';
import {setQuestionAside, takeUpQuestion} from '@/client/console/setAside';
// (THE ROUTER hands the stack its «the player set the task aside» reader at import — `registerWorkspaceTaskSetAside`:
// without it this spec passed only in the order of the whole bundle, where another spec had imported the router.)
import '@/client/console/consoleRouter';

const ALWAYS: FrameAnchor = {type: 'always'};

/** The hand, with the player descended into the card they are playing. */
function openHandPlayingTradingColony(): void {
  pushWorkspaceFrame({
    kind: 'hand', subject: '', stage: '', phase: 'browse',
    serves: ['projectCard'], anchor: ALWAYS,
  });
  descendWorkspaceFrame('hand', 'Trading Colony', 'Playing',
    {type: 'cardInHand', card: 'Trading Colony'});
}

/** The card is played and now owes a colony — the step the bug lived in. */
function addColonyStep(): void {
  setWorkspaceFramePhase('hand', 'committed');
  pushWorkspaceFrame({
    kind: 'colonies', subject: '', stage: 'Colonies', phase: 'committed',
    serves: ['colony'], anchor: {type: 'prompt', promptType: 'colony'},
  });
}

describe('consoleWorkspaceStack — the ONE depth model of a workspace', () => {
  // Module state is bundle-shared under mochapack: never leave a stack behind.
  afterEach(() => resetWorkspaceStack());

  it('starts empty — no frame, no crumb, no opinion about B', () => {
    expect(workspaceStackDepth()).to.eq(0);
    expect(workspaceStackTop()).to.eq(undefined);
    expect(workspaceStackCrumb()).to.eq(undefined);
    expect(workspaceStackBackVerb()).to.eq(undefined);
    expect(workspaceStackBack()).to.eq(undefined);
    expect(workspaceStackAcceptsInput()).to.eq(true);
  });

  /*
   * INVARIANT 1 — PRESENCE IS DERIVED FROM THE STACK.
   *
   * This is the regression fence for the soft-lock that cost a turn: playing
   * «Торговая колония» from the hand, B on the embedded colonies closed the hand
   * section while a guard kept the stage CLAIM alive, so the flow owned a zone
   * whose host was gone — colonies rendered nowhere, the stranded self-heal
   * could not fire, nothing was deferred. Here that state is not expressible:
   * a nested frame IMPLIES its parent is mounted, because both facts are the
   * same fact.
   */
  it('a nested frame implies its parent is mounted — the two truths are one', () => {
    pushWorkspaceFrame({
      kind: 'hand', subject: 'Trading Colony', stage: 'Playing', phase: 'committed',
      serves: ['projectCard'], anchor: ALWAYS,
    });
    pushWorkspaceFrame({
      kind: 'colonies', subject: '', stage: 'Colonies', phase: 'committed',
      serves: ['colony'], anchor: {type: 'prompt', promptType: 'colony'},
    });
    expect(workspaceFrameMounted('colonies'), 'the child is mounted').to.eq(true);
    expect(workspaceFrameMounted('hand'), 'so its host must be too').to.eq(true);
    // …and the only way to unmount the host is to drop the child with it.
    popWorkspaceFrame();
    expect(workspaceFrameMounted('colonies')).to.eq(false);
    expect(workspaceFrameMounted('hand')).to.eq(true);
  });

  it('the teleport target is the zone published by the frame BELOW', () => {
    openHandPlayingTradingColony();
    addColonyStep();
    // Ownership ≠ readiness (embed rule 4): claimed, but the zone is not up.
    expect(workspaceFrameTarget('colonies')).to.eq(undefined);
    setWorkspaceFrameSlot('hand', '[data-embed-slot="hand-play"]');
    expect(workspaceFrameTarget('colonies')).to.eq('[data-embed-slot="hand-play"]');
    // The ROOT frame stands in its own band — it teleports nowhere.
    expect(workspaceFrameTarget('hand')).to.eq(undefined);
  });

  it('re-entering a kind already in the stack truncates to it instead of nesting', () => {
    openHandPlayingTradingColony();
    pushWorkspaceFrame({
      kind: 'colonies', subject: '', stage: 'Colonies', phase: 'committed',
      serves: ['colony'], anchor: ALWAYS,
    });
    expect(workspaceStackDepth()).to.eq(2);
    pushWorkspaceFrame({
      kind: 'hand', subject: '', stage: '', phase: 'browse',
      serves: ['projectCard'], anchor: ALWAYS,
    });
    expect(workspaceStackDepth(), 'you cannot be inside the same workspace twice').to.eq(1);
    expect(workspaceFrameIndex('colonies')).to.eq(-1);
  });

  // ── B ─────────────────────────────────────────────────────────────────────

  it('B is derived from the top frame phase — never hand-rolled', () => {
    pushWorkspaceFrame({
      kind: 'card-actions', subject: '', stage: '', phase: 'browse',
      serves: [], anchor: ALWAYS,
    });
    expect(workspaceStackBackVerb()).to.eq('close');
    setWorkspaceFramePhase('card-actions', 'configure');
    expect(workspaceStackBackVerb()).to.eq('back');
    setWorkspaceFramePhase('card-actions', 'executing');
    expect(workspaceStackBackVerb()).to.eq('none');
    setWorkspaceFramePhase('card-actions', 'committed');
    expect(workspaceStackBackVerb()).to.eq('collapse');
  });

  /*
   * ONE logical level per press — and the level below a descent is the screen's
   * own browse layer, not "no screen". Popping the frame there would throw away
   * the workspace the player is still standing in.
   */
  it('B folds a descent to its browse layer, and only then leaves the frame', () => {
    openHandPlayingTradingColony();
    expect(workspaceStackDepth()).to.eq(1);
    expect(workspaceStackBack()).to.eq('back');
    expect(workspaceStackDepth(), 'still in the hand').to.eq(1);
    expect(workspaceStackTop()?.phase).to.eq('browse');
    expect(workspaceStackTop()?.subject, 'the carried card is put down').to.eq('');
    expect(workspaceStackBack()).to.eq('close');
    expect(workspaceStackDepth()).to.eq(0);
  });

  it('B on a nested step leaves the step, not the whole flow', () => {
    openHandPlayingTradingColony();
    pushWorkspaceFrame({
      kind: 'colonies', subject: '', stage: 'Colonies', phase: 'browse',
      serves: ['colony'], anchor: ALWAYS,
    });
    expect(workspaceStackBack()).to.eq('close');
    expect(workspaceStackDepth(), 'back inside the hand').to.eq(1);
    expect(workspaceStackTop()?.subject, 'the carried card survived').to.eq('Trading Colony');
  });

  it('a beat in flight ABSORBS B — a double submit is impossible by construction', () => {
    pushWorkspaceFrame({
      kind: 'card-actions', subject: 'AI Central', stage: 'Drawing', phase: 'executing',
      serves: [], anchor: ALWAYS,
    });
    expect(workspaceStackAcceptsInput()).to.eq(false);
    expect(workspaceStackBack(), 'consumed, so it cannot reach the board').to.eq('none');
    expect(workspaceStackDepth(), 'but nothing was undone').to.eq(1);
  });

  // ── collapse ──────────────────────────────────────────────────────────────

  /*
   * THE SOFT-LOCK'S REPLACEMENT. B on the embedded colonies used to close the
   * hand section underneath them; here the move past the commit boundary cannot
   * unmake anything, so B parks the whole chain and the board becomes readable
   * with the decision still live at full depth.
   */
  it('collapse parks the WHOLE stack at its depth; restore lands on the same decision', () => {
    openHandPlayingTradingColony();
    addColonyStep();
    setWorkspaceFrameSlot('hand', '[data-embed-slot="hand-play"]');
    expect(workspaceStackBack()).to.eq('collapse');

    expect(workspaceStackCollapsed()).to.eq(true);
    expect(workspaceStackState.parked, 'the frames are set aside, not torn down').to.have.length(2);
    expect(workspaceStackDepth(), 'and the LIVE stack is free to go anywhere').to.eq(0);
    expect(workspaceFrameMounted('hand'), 'nothing renders while parked').to.eq(false);
    expect(workspaceFrameMounted('colonies')).to.eq(false);
    expect(workspaceStackBackVerb(), 'a parked stack has no B of its own').to.eq(undefined);

    restoreWorkspaceStack();
    expect(workspaceStackCollapsed()).to.eq(false);
    expect(workspaceStackDepth()).to.eq(2);
    expect(workspaceFrameMounted('colonies'), 'the same step comes back').to.eq(true);
    expect(workspaceStackCrumb()?.subject?.text).to.eq('Trading Colony');
    expect(workspaceStackState.frames[0].slot, 'hosts re-publish on re-mount').to.eq('');
  });

  /*
   * THE PARK IS A SEPARATE STACK, and this is the whole reason why: the player
   * parks precisely so they can go and open other screens. While it was a FLAG
   * on the live stack, the first lateral move wiped the parked frames — walking
   * from the minimized sponsor step to the colonies and back left A returning
   * the player to the deployment instead of their own unfinished card play, and
   * «свернуть» had silently become «закрыть».
   */
  it('a parked flow survives everything the player does while it waits', () => {
    openHandPlayingTradingColony();
    collapseWorkspaceStack();

    enterWorkspace('colonies');
    expect(workspaceStackCollapsed(), 'still parked while browsing').to.eq(true);
    expect(workspaceFrameMounted('colonies'), 'and the browse screen is live').to.eq(true);
    leaveWorkspace();
    goBoardHome();
    expect(workspaceStackCollapsed(), 'going home ends THAT flow, not the parked one').to.eq(true);

    restoreWorkspaceStack();
    expect(workspaceStackTop()?.subject, 'the same card, still being played').to.eq('Trading Colony');
    expect(workspaceStackCollapsed()).to.eq(false);
  });

  /*
   * …and it is dropped exactly once: when the SERVER moves on. Restoring a flow
   * whose prompt no longer exists would put the player inside a decision that
   * is gone.
   */
  it('a parked flow is discarded when the prompt it belongs to is over', () => {
    openHandPlayingTradingColony();
    collapseWorkspaceStack();
    discardWorkspacePark();
    expect(workspaceStackCollapsed()).to.eq(false);
    restoreWorkspaceStack();
    expect(workspaceStackDepth(), 'nothing came back — there was nothing to').to.eq(0);
  });

  /*
   * …but a PHASE-ANCHORED ROOT is not a flow the server can move on from — it
   * IS the phase, and the new prompt is usually its own next step. This is the
   * same exception `goBoardHome` makes, and its absence here was a hard freeze:
   * park the opening during «ожидаем остальных», let the table finish, and the
   * deployment arrived to a frame that was in NEITHER stack. The shell's
   * `startFrameLive` watcher only re-enters on a rising edge and the lifetime
   * hold never dropped, so the scene stayed unmounted while still claiming the
   * pad — every press swallowed until the player reloaded.
   */
  it('discarding the park spares a PHASE-anchored root and drops the flow on it', () => {
    pushWorkspaceFrame({
      kind: 'start', subject: '', stage: '', phase: 'browse',
      serves: ['startSequence'], anchor: {type: 'phase', phase: 'start'},
    });
    pushWorkspaceFrame({
      kind: 'hand', subject: 'Flashy Sponsor', stage: 'Playing', phase: 'committed',
      serves: ['projectCard'], anchor: {type: 'cardInHand', card: 'Flashy Sponsor'},
    });
    collapseWorkspaceStack();

    discardWorkspacePark();
    expect(workspaceStackCollapsed(), 'the opening still has a way back').to.eq(true);
    expect(workspaceFrameParked('start')).to.eq(true);
    expect(workspaceFrameParked('hand'), 'the flow ON it is what went stale').to.eq(false);

    restoreWorkspaceStack();
    expect(workspaceStackDepth()).to.eq(1);
    expect(workspaceFrameMounted('start')).to.eq(true);
  });

  /*
   * «Is MY surface set aside» — the question `workspaceStackCollapsed()` cannot
   * answer. Reading the global flag about oneself acts on somebody else's flow:
   * it hid a live workspace behind `display:none` (correct command bar, blank
   * screen) and skipped an outcome claim's release forever.
   */
  it('parked is a question about a KIND, never a global mood', () => {
    enterWorkspace('hand');
    collapseWorkspaceStack();
    enterWorkspace('colonies');
    expect(workspaceStackCollapsed(), 'globally: something is parked').to.eq(true);
    expect(workspaceFrameParked('hand'), 'and it is the hand').to.eq(true);
    expect(workspaceFrameParked('colonies'), 'the colonies are on screen').to.eq(false);
  });

  /*
   * B ON A LATERAL SCREEN IS ONE LEVEL (the autopilot's game 18, 2026-11-24): the Colonies opened over a sitting that
   * asked its confirmation minimized the WHOLE stack on B, and the way back restored both — the lateral screen on top
   * again. The pad's B and the bar's label read one function.
   */
  it('a lateral screen over a surviving root: B goes one level back to the root — unless that screen itself serves what is asked', () => {
    pushWorkspaceFrame({
      kind: 'parliament', subject: '', stage: 'Sitting', phase: 'committed',
      serves: ['parliamentPhase', 'party', 'chairmanQuest'], anchor: {type: 'phase', phase: 'parliament'},
    });
    expect(workspaceLateralBackTarget('parliamentPhase'), 'the root alone: nothing lateral').to.eq(undefined);
    // The player walks into the Colonies: the phase root survives the unwind, the screen stands OVER it.
    enterWorkspace('colonies');
    expect(workspaceStackState.frames.map((frame) => frame.kind)).to.deep.eq(['parliament', 'colonies']);
    expect(workspaceLateralBackTarget('parliamentPhase'), 'the sitting asks: B lands on the sitting').to.eq('parliament');
    expect(workspaceLateralBackTarget(), 'nothing asked: one level all the same').to.eq('parliament');
    expect(workspaceLateralBackTarget('colony'), 'the lateral screen serves the question itself: its own minimize').to.eq(undefined);
    // Past its commit the lateral screen is a flow of its own — its B is the flow's.
    setWorkspaceFramePhase('colonies', 'committed');
    expect(workspaceLateralBackTarget('parliamentPhase')).to.eq(undefined);
    setWorkspaceFramePhase('colonies', 'browse');
    // The function's word is what B does: one frame leaves, the root stands, nothing is parked.
    popWorkspaceFrame();
    expect(workspaceStackState.frames.map((frame) => frame.kind)).to.deep.eq(['parliament']);
    expect(workspaceStackCollapsed()).to.eq(false);
    // …and a HOSTED step (a flow's own nesting) is never «lateral».
    pushWorkspaceFrame({kind: 'colonies', subject: '', stage: 'Colonies', phase: 'browse', serves: ['colony'], anchor: {type: 'always'}});
    expect(workspaceLateralBackTarget('parliamentPhase')).to.eq(undefined);
  });

  it('a collapsed stack still SERVES — a deferred decision is never stranded', () => {
    pushWorkspaceFrame({
      kind: 'colonies', subject: '', stage: 'Colonies', phase: 'committed',
      serves: ['colony'], anchor: {type: 'prompt', promptType: 'colony'},
    });
    expect(stackServes('colony')).to.eq(true);
    collapseWorkspaceStack();
    expect(stackServes('colony'), 'set aside \u2260 stranded').to.eq(true);
    expect(frameServing('colony')?.kind, 'and the parked frame is still its host').to.eq('colonies');
    expect(stackServes('payment')).to.eq(false);
  });

  it('parking an empty stack is nothing, and restoring nothing is nothing', () => {
    collapseWorkspaceStack();
    expect(workspaceStackCollapsed(), 'there was nothing to set aside').to.eq(false);
    restoreWorkspaceStack();
    expect(workspaceStackDepth()).to.eq(0);
  });

  // ── the crumb ─────────────────────────────────────────────────────────────

  it('the crumb is root + DEEPEST subject + top stage — one line, three levels', () => {
    openHandPlayingTradingColony();
    pushWorkspaceFrame({
      kind: 'colonies', subject: '', stage: 'Colonies', phase: 'committed',
      serves: ['colony'], anchor: ALWAYS,
    });
    const crumb = workspaceStackCrumb();
    expect(crumb?.root).to.eq('Cards in hand');
    // The colonies carry nothing of their own, so the card that OWES the step
    // keeps naming it — that is what makes three levels read as one flow.
    expect(crumb?.subject?.text).to.eq('Trading Colony');
    expect(crumb?.stage).to.eq('Colonies');
    expect(crumb?.committed).to.eq(true);

    const header = buildWorkspaceHeader(crumb!);
    expect(header.segments.map((s) => s.role)).to.deep.eq(['root', 'subject', 'stage']);
    expect(header.segments.map((s) => s.text)).to.deep.eq(['Cards in hand', 'Trading Colony', 'Colonies']);
  });

  it('the crumb only ever gains a tail — the browse layer is just the root', () => {
    pushWorkspaceFrame({
      kind: 'card-actions', subject: '', stage: '', phase: 'browse',
      serves: [], anchor: ALWAYS,
    });
    expect(buildWorkspaceHeader(workspaceStackCrumb()!).segments.map((s) => s.role)).to.deep.eq(['root']);
    setWorkspaceFrameStage('card-actions', 'Setup');
    expect(buildWorkspaceHeader(workspaceStackCrumb()!).segments.map((s) => s.role)).to.deep.eq(['root', 'stage']);
  });

  // ── the navigation verbs ──────────────────────────────────────────────────

  /*
   * `section = 'board'` meant three different things, and every reader had to
   * re-guess which. These are those intents, named — and the difference between
   * them is exactly the difference between «the decision waits for you» and
   * «the decision is gone».
   */
  it('park KEEPS the decision, go-home THROWS IT AWAY — the lost distinction', () => {
    openHandPlayingTradingColony();
    addColonyStep();

    collapseWorkspaceStack();
    expect(workspaceStackSection()).to.eq('board');
    expect(workspaceStackCollapsed(), 'parked: there is something to come back to').to.eq(true);
    expect(stackServes('colony'), 'and it still serves').to.eq(true);

    restoreWorkspaceStack();
    goBoardHome();
    expect(workspaceStackSection()).to.eq('board');
    expect(workspaceStackDepth(), 'finished: nothing to come back to').to.eq(0);
    expect(stackServes('colony')).to.eq(false);
  });

  /*
   * The truncation is UNCONDITIONAL. The old section watcher did the same thing
   * by hand and GUARDED it («…unless a colony follow-up is live inside the
   * hand»), which is precisely how a step came to outlive its host.
   */
  it('entering a workspace unwinds whatever stood on top of it — no exceptions', () => {
    openHandPlayingTradingColony();
    addColonyStep();
    enterWorkspace('hand');
    expect(workspaceStackDepth()).to.eq(1);
    expect(workspaceFrameIndex('colonies')).to.eq(-1);
    expect(workspaceStackTop()?.phase, 'and it lands on its browse layer').to.eq('browse');
  });

  /*
   * …and it does NOT touch a parked one. Walking somewhere else is the whole
   * point of parking; un-parking here is what turned «свернуть» into «закрыть».
   */
  it('entering a DIFFERENT workspace leaves a parked one exactly where it is', () => {
    enterWorkspace('hand');
    collapseWorkspaceStack();
    enterWorkspace('colonies');
    expect(workspaceStackCollapsed(), 'still waiting for the player').to.eq(true);
    expect(workspaceStackSection(), 'and the new screen is what they see').to.eq('colonies');
    // …and «what they see» means SEEN. The park is a separate stack, so
    // presence alone already hides the parked frames — a surface that ALSO
    // hid itself on the global «is anything parked» flag rendered live and
    // invisible: opening ДЕЙСТВИЯ КАРТ with the start selection minimized
    // gave the right command bar over a blank screen.
    expect(workspaceFrameRenders('colonies'), 'the new workspace is visible').to.eq(true);
    expect(workspaceFrameRenders('hand'), 'the parked one is not').to.eq(false);
  });

  /*
   * A LOOK BESIDE ITS OWN PARK (game 1210 of the fourth hundred). The player collapses a card action's discard step
   * and opens «Действия карт» from the wheel: by the wheel's law a FRESH browse stands beside the parked flow. The
   * look is mounted — and it is not the flow: the readers that ask «is my flow's frame on stage» must not take it
   * for one (the Reds' discard was said to be OWED to the look; the wait graph named a dead end).
   */
  it('a look opened beside its own parked flow is mounted and owns no flow — until the flow itself comes back', () => {
    enterWorkspace('card-actions');
    pushWorkspaceFrame({kind: 'hand', subject: '', stage: '', phase: 'browse', serves: ['handSelect'], anchor: ALWAYS});
    expect(workspaceFlowFrameMounted('card-actions'), 'the flow stands').to.eq(true);
    collapseWorkspaceStack();
    expect(workspaceFlowFrameMounted('card-actions'), 'parked: nothing of it is on stage').to.eq(false);
    // The wheel: a fresh look of the same kind.
    enterWorkspace('card-actions');
    expect(workspaceFrameMounted('card-actions'), 'the look is mounted').to.eq(true);
    expect(workspaceFrameIsLookBesidePark('card-actions'), 'and it is a look beside its own park').to.eq(true);
    expect(workspaceFlowFrameMounted('card-actions'), 'the FLOW is still in the park').to.eq(false);
    expect(workspaceFrameParked('card-actions')).to.eq(true);
    // B closes the look; the plate restores the flow — the only frame of its kind again.
    goBoardHome();
    restoreWorkspaceStack();
    expect(workspaceFrameIsLookBesidePark('card-actions')).to.eq(false);
    expect(workspaceFlowFrameMounted('card-actions'), 'the flow is back on stage').to.eq(true);
    // (A different kind beside a park is no look of that park.)
    collapseWorkspaceStack();
    enterWorkspace('colonies');
    expect(workspaceFrameIsLookBesidePark('colonies')).to.eq(false);
    expect(workspaceFlowFrameMounted('colonies')).to.eq(true);
  });

  it('a fresh frame starts from its registered serves', () => {
    enterWorkspace('colonies');
    expect(stackServes('colony')).to.eq(true);
    expect(workspaceStackDepth()).to.eq(1);
  });

  /*
   * A LATERAL move is not a descent. Walking from the colonies to the hydro
   * track does not make the colonies the hydro's host — only a FLOW nests, and
   * a flow nests with `pushWorkspaceFrame`. Conflating the two is how «go
   * there» quietly builds a chain nobody meant.
   */
  it('a lateral move REPLACES the screen — it never nests under the old one', () => {
    enterWorkspace('colonies');
    enterWorkspace('hydro');
    expect(workspaceStackDepth()).to.eq(1);
    expect(workspaceStackSection()).to.eq('hydro');
    expect(stackServes('colony'), 'the colonies are gone, not underneath').to.eq(false);
  });

  it('leaveWorkspace is one screen back, not a reset', () => {
    enterWorkspace('hand');
    pushWorkspaceFrame({
      kind: 'colonies', subject: '', stage: 'Colonies', phase: 'committed',
      serves: ['colony'], anchor: ALWAYS,
    });
    leaveWorkspace();
    expect(workspaceStackSection()).to.eq('hand');
    expect(workspaceStackDepth()).to.eq(1);
  });

  // ── the registry, and the two legacy axes it projects onto ────────────────

  /*
   * ADDING A WORKSPACE IS A ROW. This spec is the worklist that says so: a new
   * kind fails the compile until `WORKSPACE_KINDS` has an entry, and fails here
   * until that entry actually names a crumb root and a DOM root the leak
   * detector can probe for.
   */
  it('every registered workspace declares a crumb root and a DOM root', () => {
    expect(WORKSPACE_FRAME_KINDS.length).to.be.greaterThan(0);
    for (const kind of WORKSPACE_FRAME_KINDS) {
      expect(workspaceFrameRoot(kind), `${kind} has no crumb root`).to.not.eq('');
      expect(workspaceFrameSelector(kind), `${kind} has no DOM root`).to.match(/^\./);
    }
  });

  /*
   * The DEEPEST projecting frame wins, not the root. Standing on colonies hosted
   * inside a card play the player IS on the colonies — and today's
   * `handEmbedded` / `coloniesEmbedded` flags exist only because `section` used
   * to say otherwise.
   */
  it('section projects the DEEPEST frame — the player drives what they SEE', () => {
    openHandPlayingTradingColony();
    expect(workspaceStackSection()).to.eq('hand');
    addColonyStep();
    expect(workspaceStackSection(), 'the colonies are what is on screen').to.eq('colonies');
    popWorkspaceFrame();
    expect(workspaceStackSection()).to.eq('hand');
  });

  it('a full-bleed workspace projects onto neither axis', () => {
    pushWorkspaceFrame({
      kind: 'start', subject: '', stage: '', phase: 'browse',
      serves: ['startSequence'], anchor: {type: 'phase', phase: 'preludes'},
    });
    expect(workspaceStackSection()).to.eq('board');
    expect(workspaceStackSheet()).to.eq(undefined);
  });

  /*
   * THE HALF-COLLAPSE FENCE. A park that left `sheet` set is the documented
   * bug where the restore card never appeared (it keys off `sheet` being clear)
   * while input still routed into an invisible workspace. Both axes clear, or
   * the class comes back.
   */
  it('a parked stack projects to the board home with NO sheet', () => {
    pushWorkspaceFrame({
      kind: 'card-actions', subject: 'AI Central', stage: 'Purchase', phase: 'committed',
      serves: ['cardSelect'], anchor: ALWAYS,
    });
    expect(workspaceStackSheet()).to.eq('cardActions');
    collapseWorkspaceStack();
    expect(workspaceStackSection()).to.eq('board');
    expect(workspaceStackSheet(), 'a half-collapse is what shipped the lock').to.eq(undefined);
    restoreWorkspaceStack();
    expect(workspaceStackSheet()).to.eq('cardActions');
  });

  it('section and sheet are independent axes of one stack', () => {
    pushWorkspaceFrame({
      kind: 'card-actions', subject: '', stage: '', phase: 'committed',
      serves: [], anchor: ALWAYS,
    });
    pushWorkspaceFrame({
      kind: 'colonies', subject: '', stage: 'Colonies', phase: 'committed',
      serves: ['colony'], anchor: ALWAYS,
    });
    expect(workspaceStackSheet()).to.eq('cardActions');
    expect(workspaceStackSection()).to.eq('colonies');
  });

  // ── invariant 2: anchors ──────────────────────────────────────────────────

  /*
   * A frame's meaning depends on its ancestors, so the walk goes OUTWARDS and
   * TRUNCATES. Dropping only the dead frame would leave a step hanging under a
   * parent that no longer exists — the exact shape of the bug this file is for.
   */
  it('reconcile truncates at the first dead anchor, taking everything above it', () => {
    // The sponsor chain, three deep: start ⊃ hand ⊃ colonies.
    pushWorkspaceFrame({
      kind: 'start', subject: '', stage: '', phase: 'browse',
      serves: ['startSequence'], anchor: {type: 'phase', phase: 'preludes'},
    });
    openHandPlayingTradingColony();
    addColonyStep();
    expect(workspaceStackDepth()).to.eq(3);

    // The card left the hand — the stage under the colonies loses its anchor.
    const depth = reconcileWorkspaceStack((a) => a.type !== 'cardInHand');
    expect(depth).to.eq(1);
    expect(workspaceStackDepth()).to.eq(1);
    expect(workspaceFrameIndex('colonies'), 'a step cannot outlive its host').to.eq(-1);
    expect(workspaceFrameIndex('start'), 'but the ancestor that still holds stays').to.eq(0);
  });

  it('reconcile keeps a fully-justified stack untouched', () => {
    openHandPlayingTradingColony();
    addColonyStep();
    expect(reconcileWorkspaceStack(() => true)).to.eq(2);
    expect(workspaceStackDepth()).to.eq(2);
  });

  it('truncate is clamped at both ends', () => {
    openHandPlayingTradingColony();
    addColonyStep();
    truncateWorkspaceStack(99);
    expect(workspaceStackDepth()).to.eq(2);
    truncateWorkspaceStack(-1);
    expect(workspaceStackDepth()).to.eq(0);
  });

  /*
   * THE CLASS GUARD. The shell used to approximate this invariant with five
   * hand-copied «the chain is not over yet» conditions, and the soft-lock was
   * one of them disagreeing with another. Here it is a property of the module:
   * drive every exported mutator in every order and assert, after each call,
   * that no frame is left standing over a host that is gone.
   */
  it('NO mutator can orphan a frame — every frame keeps a host beneath it', () => {
    const kinds = ['start', 'hand', 'colonies', 'card-actions'] as const;
    const mutate: ReadonlyArray<() => void> = [
      () => pushWorkspaceFrame({
        kind: 'hand', subject: '', stage: '', phase: 'browse', serves: ['projectCard'], anchor: ALWAYS,
      }),
      () => pushWorkspaceFrame({
        kind: 'colonies', subject: '', stage: 'Colonies', phase: 'committed',
        serves: ['colony'], anchor: {type: 'prompt', promptType: 'colony'},
      }),
      () => pushWorkspaceFrame({
        kind: 'start', subject: '', stage: '', phase: 'browse',
        serves: ['startSequence'], anchor: {type: 'phase', phase: 'preludes'},
      }),
      () => descendWorkspaceFrame('hand', 'Trading Colony', 'Playing'),
      () => workspaceStackBack(),
      () => popWorkspaceFrame(),
      () => collapseWorkspaceStack(),
      () => restoreWorkspaceStack(),
      () => truncateWorkspaceStack(1),
      () => reconcileWorkspaceStack((a) => a.type !== 'prompt'),
      () => setWorkspaceFramePhase('hand', 'committed'),
      () => setWorkspaceFrameSlot('hand', '[data-embed-slot="hand-play"]'),
    ];
    // A deterministic walk over every ordered pair-of-pairs — no Math.random,
    // so a failure is reproducible from the printed step.
    for (let a = 0; a < mutate.length; a++) {
      for (let b = 0; b < mutate.length; b++) {
        for (let c = 0; c < mutate.length; c++) {
          resetWorkspaceStack();
          for (const step of [a, b, c]) {
            mutate[step]();
            const frames = workspaceStackState.frames;
            for (let i = 1; i < frames.length; i++) {
              expect(frames[i - 1], `orphan at depth ${i} after steps ${a},${b},${c}`).to.not.eq(undefined);
            }
            // Kind uniqueness is what makes `workspaceFrameMounted` a straight
            // answer — two frames of one kind would make "is it on screen?"
            // ambiguous, which is where the old model's two truths came from.
            const seen = frames.map((f) => f.kind);
            expect(new Set(seen).size, `duplicate kind after steps ${a},${b},${c}`).to.eq(seen.length);
            // A child may only ever teleport into a host that is really there.
            for (const kind of kinds) {
              if (workspaceFrameTarget(kind) !== undefined) {
                expect(workspaceFrameMounted(kind), `${kind} targets a zone while unmounted`).to.eq(true);
              }
            }
          }
        }
      }
    }
  });

  /*
   * The probe is the runtime half of invariant 1, and it is written against the
   * EXACT state that shipped the soft-lock: the stack says the hand hosts the
   * colonies, the hand's DOM root is gone. Before, that state was silent —
   * `colonyPromptStranded` could not see it, because the claim still named a
   * host. Here it is a named, truncatable fault.
   */
  it('the presence probe names a frame the stack believes in and the DOM does not', () => {
    openHandPlayingTradingColony();
    addColonyStep();
    const present = new Set(['.con-hand', '.con-colonies']);
    expect(probeWorkspacePresence((s) => present.has(s))).to.deep.eq([]);
    expect(workspacePresentDepth((s) => present.has(s))).to.eq(2);

    // The hand section unmounted underneath its own step — the old soft-lock.
    present.delete('.con-hand');
    expect(probeWorkspacePresence((s) => present.has(s))).to.deep.eq(['hand']);
    expect(workspacePresentDepth((s) => present.has(s)),
      'a step cannot be on screen without its host').to.eq(0);
  });

  it('a parked stack is not supposed to be on screen, so it never probes as missing', () => {
    openHandPlayingTradingColony();
    collapseWorkspaceStack();
    expect(probeWorkspacePresence(() => false)).to.deep.eq([]);
  });

  // ── persistence ───────────────────────────────────────────────────────────

  /*
   * RUNTIME STATE MUST NOT TRAVEL. `slot` names an element that only exists
   * while a host is mounted; a restored stack that believed in it would
   * teleport into a detached node. Fields are listed explicitly in
   * `serializeWorkspaceStack` precisely so this stays true when a field is added.
   */
  it('serialization carries the STRUCTURE and never the runtime slot', () => {
    openHandPlayingTradingColony();
    addColonyStep();
    setWorkspaceFrameSlot('hand', '[data-embed-slot="hand-play"]');
    const data = serializeWorkspaceStack();
    expect(data.v).to.eq(WORKSPACE_STACK_SCHEMA);
    expect(data.frames).to.have.length(2);
    for (const frame of data.frames) {
      expect(Object.keys(frame).sort()).to.deep.eq(
        ['anchor', 'kind', 'overlay', 'phase', 'serves', 'stage', 'subject']);
    }
  });

  it('a round trip restores the same depth, subject and crumb', () => {
    openHandPlayingTradingColony();
    addColonyStep();
    const data = serializeWorkspaceStack();
    resetWorkspaceStack();
    expect(hydrateWorkspaceStack(data, () => true)).to.eq(2);
    expect(workspaceStackDepth()).to.eq(2);
    expect(workspaceStackCrumb()?.subject?.text).to.eq('Trading Colony');
    expect(workspaceStackState.frames[1].slot, 'cold: nothing is mounted yet').to.eq('');
  });

  /*
   * A beat and a completion are things that were HAPPENING. After a reload
   * nothing is in flight, and a frame parked in a transient phase would swallow
   * every press (`acceptsInput` is false there) waiting for a signal whose
   * sender no longer exists.
   */
  it('a transient phase is re-seated at committed on a cold restore', () => {
    pushWorkspaceFrame({
      kind: 'card-actions', subject: 'AI Central', stage: 'Drawing', phase: 'executing',
      serves: [], anchor: ALWAYS,
    });
    const data = serializeWorkspaceStack();
    resetWorkspaceStack();
    hydrateWorkspaceStack(data, () => true);
    expect(workspaceStackTop()?.phase).to.eq('committed');
    expect(workspaceStackAcceptsInput(), 'the pad must be live again').to.eq(true);
    expect(workspaceStackBackVerb()).to.eq('collapse');
  });

  /*
   * After a server restart the nested input is genuinely gone (`Game.deserialize`
   * re-derives a top-level prompt from the phase), so the stack must degrade to
   * what still holds rather than stand a step over nothing.
   */
  it('hydration truncates by anchor, exactly like the in-session reconciler', () => {
    pushWorkspaceFrame({
      kind: 'card-actions', subject: '', stage: '', phase: 'browse',
      serves: [], anchor: ALWAYS,
    });
    pushWorkspaceFrame({
      kind: 'colonies', subject: '', stage: 'Colonies', phase: 'committed',
      serves: ['colony'], anchor: {type: 'prompt', promptType: 'colony'},
    });
    const data = serializeWorkspaceStack();
    resetWorkspaceStack();
    expect(hydrateWorkspaceStack(data, (a) => a.type === 'always')).to.eq(1);
    expect(workspaceStackDepth()).to.eq(1);
    expect(workspaceFrameIndex('card-actions')).to.eq(0);
  });

  it('a stack that survives nothing does not come back collapsed', () => {
    openHandPlayingTradingColony();
    collapseWorkspaceStack();
    const data = serializeWorkspaceStack();
    expect(data.parked, 'a parked flow is what gets stored').to.have.length(1);
    resetWorkspaceStack();
    expect(hydrateWorkspaceStack(data, () => false)).to.eq(0);
    expect(workspaceStackCollapsed(), 'nothing to restore ⇒ no restore card').to.eq(false);
  });

  it('a stored stack from another schema is DROPPED, never migrated', () => {
    openHandPlayingTradingColony();
    const data = {...serializeWorkspaceStack(), v: WORKSPACE_STACK_SCHEMA + 1};
    resetWorkspaceStack();
    expect(hydrateWorkspaceStack(data, () => true)).to.eq(0);
    expect(hydrateWorkspaceStack(undefined, () => true)).to.eq(0);
  });
  // -- STAGE B: what the shell now leans on ---------------------------------

  /*
   * THE ONE FORM OF the-chain-is-not-over-yet. The shell carried FIVE
   * hand-written copies of this question, each spelling out a different subset
   * of latch + prompt + transaction flags; the soft-lock was one of them
   * disagreeing with another, and the sixth copy was simply never written.
   */
  it('a host knows when something is standing inside it - one predicate, not five', () => {
    openHandPlayingTradingColony();
    expect(workspaceFrameHasNested('hand'), 'nothing inside it yet').to.eq(false);
    addColonyStep();
    expect(workspaceFrameHasNested('hand')).to.eq(true);
    expect(workspaceFrameHasNested('colonies'), 'the top frame hosts nothing').to.eq(false);
    leaveWorkspace();
    expect(workspaceFrameHasNested('hand'), 'the chain is over now').to.eq(false);
  });

  /*
   * WHAT A FRAME'S PAUSED STAGE HIDES (the field lock of 2026-10-14). A hand pick stood on the hand's own shelf while
   * a played card's colony step still stood INSIDE that hand: the projection named the hidden step («colonies») and
   * every press but B went into it. The shell asks this predicate before it treats the shelf as the surface on top —
   * true only when everything above the frame is an EMBEDDED step (an overlay stands over it; nothing above, nothing
   * to cover).
   */
  it('steps embedded IN a frame are what its paused stage hides — never an overlay, never nothing', () => {
    openHandPlayingTradingColony();
    expect(workspaceStepsEmbeddedIn('hand'), 'nothing stands above the hand').to.eq(false);
    addColonyStep();
    expect(workspaceStepsEmbeddedIn('hand'), 'the colony step stands inside the hand').to.eq(true);
    expect(workspaceStackSection(), 'the projection names the deepest frame — the step').to.eq('colonies');
    expect(workspaceStepsEmbeddedIn('colonies'), 'the top frame covers nothing').to.eq(false);
    expect(workspaceStepsEmbeddedIn('start'), 'an absent frame covers nothing').to.eq(false);
    resetWorkspaceStack();
    pushWorkspaceFrame({
      kind: 'card-actions', subject: '', stage: '', phase: 'configure',
      serves: [], anchor: ALWAYS,
    });
    pushWorkspaceFrame({
      kind: 'hand', subject: '', stage: '', phase: 'browse',
      serves: ['projectCard'], anchor: ALWAYS, overlay: true,
    });
    expect(workspaceStepsEmbeddedIn('card-actions'), 'an OVERLAY stands over its host, not inside its stage').to.eq(false);
  });

  /*
   * INVARIANT 1, as the surfaces actually ask it. A nested frame renders NOWHERE
   * until its host zone genuinely stands (embed rule 4) - never in its own band
   * first, which is the modal-then-embed flash the architecture removes.
   */
  it('a surface renders only when its host zone is really standing', () => {
    openHandPlayingTradingColony();
    expect(workspaceFrameRenders('hand'), 'the root stands in its own band').to.eq(true);
    addColonyStep();
    expect(workspaceFrameRenders('colonies'), 'claimed, zone not up: nowhere').to.eq(false);
    // …AND WHOEVER SPEAKS FOR «THE SURFACE THE PLAYER SEES» IS TOLD SO (the pad, the bar, the one-owner function): the
    // projection already names the step — a screen that is not on screen (the third hundred's game 1013).
    expect(workspaceStackSection(), 'the projection names the step at once').to.eq('colonies');
    expect(workspaceStackAwaitsZone(), 'and the stack says it waits for its zone').to.eq('colonies');
    setWorkspaceFrameSlot('hand', '[data-embed-slot="hand-play"]');
    expect(workspaceFrameRenders('colonies')).to.eq(true);
    expect(workspaceStackAwaitsZone(), 'the zone stands: nobody waits').to.eq(undefined);
    collapseWorkspaceStack();
    expect(workspaceFrameRenders('hand'), 'a parked stack shows nothing').to.eq(false);
    expect(workspaceFrameRenders('colonies')).to.eq(false);
  });

  /*
   * …AND THOSE SECONDS ARE A DECLARED WAIT (FREEZE ZERO, stage 3 — the command bar's step (c)): a step waiting for its
   * host's zone is a node of the wait graph on its own scope, a flight the stall judge counts (`flightsInTheAir`) —
   * met when the zone stands, ended silently when the step leaves, said at its ceiling.
   */
  describe('the zone\'s arrival is a declared wait', () => {
    let clock: ManualFlowClock;
    const zoneNodes = (): Array<string> => collectWaitNodes(Date.now()).map((node) => node.id).filter((id) => id.startsWith('ceiling:stack:zone-arrival'));
    const settle = async (): Promise<void> => {
      await nextTick();
      for (let i = 0; i < 20; i++) {
        await Promise.resolve();
      }
    };
    beforeEach(() => {
      resetCeilingStats();
      clock = createManualClock(1_000);
      setFlowClock(clock);
    });
    afterEach(() => {
      resetWorkspaceStack();
      clock.advance(120_000);
      setFlowClock(undefined);
    });

    it('a step whose zone is still coming waits for it as a flight — met the moment the zone stands', async () => {
      openHandPlayingTradingColony();
      expect(zoneNodes(), 'the root renders in its own band: no wait').to.deep.eq([]);
      addColonyStep();
      expect(workspaceStackAwaitsZone(), 'the premise: the step waits for its zone').to.eq('colonies');
      expect(zoneNodes(), 'its wait is a node of the wait graph').to.have.length(1);
      expect(flightsInTheAir(), 'the judge counts it in flight').to.match(/stack:zone-arrival/);
      setWorkspaceFrameSlot('hand', '[data-embed-slot="hand-play"]');
      await settle();
      expect(zoneNodes(), 'the zone stands: the wait is over').to.deep.eq([]);
      expect(ceilingStats.met, 'met, not ended by its ceiling').to.eq(1);
      expect(ceilingStats.hits).to.eq(0);
    });

    it('a step that leaves the live stack before its zone came ends its wait silently', async () => {
      openHandPlayingTradingColony();
      addColonyStep();
      expect(zoneNodes(), 'the premise: the wait stands').to.have.length(1);
      collapseWorkspaceStack();
      await settle();
      expect(zoneNodes(), 'the step is aside: nothing waits on the stage').to.deep.eq([]);
      expect(ceilingStats.hits, 'no ceiling is said for a step that left').to.eq(0);
    });

    it('a zone that never comes is SAID at its ceiling — and from then on nothing claims the seconds', async () => {
      openHandPlayingTradingColony();
      addColonyStep();
      expect(zoneNodes(), 'the premise: the wait stands').to.have.length(1);
      clock.advance(14_000);
      await settle();
      expect(zoneNodes(), 'inside its bound the wait stands').to.have.length(1);
      clock.advance(60_000);
      await settle();
      expect(ceilingStats.hits, 'its ceiling is said').to.eq(1);
      expect(zoneNodes(), 'the node is ended by the ceiling').to.deep.eq([]);
      expect(flightsInTheAir(), 'nothing claims the frozen seconds any more').to.not.match(/stack:zone-arrival/);
    });
  });

  /*
   * THE PICK BRIDGE. A composer asks the real hand for a card: the hand takes
   * the screen and the composer waits UNDERNEATH with its captures intact. It
   * is still a frame relationship - both projections are exactly what the old
   * two-axis juggling produced - but there is no zone to wait for, so the
   * overlay must not be held off screen.
   */
  it('an OVERLAY frame stands over its host instead of inside it', () => {
    pushWorkspaceFrame({
      kind: 'card-actions', subject: '', stage: '', phase: 'configure',
      serves: [], anchor: ALWAYS,
    });
    pushWorkspaceFrame({
      kind: 'hand', subject: '', stage: '', phase: 'browse',
      serves: ['projectCard'], anchor: ALWAYS, overlay: true,
    });
    expect(workspaceFrameIsOverlay('hand')).to.eq(true);
    expect(workspaceFrameTarget('hand'), 'never teleported').to.eq(undefined);
    expect(workspaceFrameRenders('hand'), 'and never held off screen').to.eq(true);
    expect(workspaceStackSection(), 'the player sees the hand').to.eq('hand');
    expect(workspaceStackSheet(), 'the composer is still open under it').to.eq('cardActions');
    leaveWorkspace();
    expect(workspaceFrameMounted('card-actions'), 'the origin was never left').to.eq(true);
  });

  /*
   * `frameSteps` IS A PROPERTY OF THE PAIR (the per-guest record form). The
   * start EMBEDS the hand (the deploy zone is its room) but hands the WHOLE
   * SCENE to the awards screen — Vitor's free-sponsorship first action: a
   * full-height instrument grid squeezed into the deploy zone would get a
   * second fit engine and a smaller room for no reason, while the nesting is
   * stated in the HEADER («СТАРТ ПАРТИИ › ВИТОР › НАГРАДЫ»).
   */
  it('a scene handover is decided per host-guest PAIR, never per host alone', () => {
    pushWorkspaceFrame({
      kind: 'start', subject: '', stage: '', phase: 'browse',
      serves: ['startSequence', 'corpFirstAction'], anchor: {type: 'phase', phase: 'start'},
    });
    // The hand step EMBEDS: it waits for the start's zone like any step.
    pushWorkspaceFrame({
      kind: 'hand', subject: '', stage: '', phase: 'browse',
      serves: ['projectCard'], anchor: ALWAYS,
    });
    expect(workspaceFrameIsOverlay('hand'), 'the hand embeds').to.eq(false);
    expect(workspaceHostYieldsScene('start'), 'so the start keeps its pixels').to.eq(false);
    leaveWorkspace();
    // The awards step takes the SCENE: overlay by the host's declaration (the
    // call site never has to remember it), the start hides, the tiles keep the
    // exact full-scene composition of the standalone screen.
    pushWorkspaceFrame({
      kind: 'awards', subject: 'Vitor', stage: 'Awards', phase: 'committed',
      serves: ['awardFunding'], anchor: {type: 'prompt', promptType: 'or'},
    });
    expect(workspaceFrameIsOverlay('awards'), 'the awards frame stands over the start').to.eq(true);
    expect(workspaceFrameRenders('awards'), 'and renders at once — no zone to wait for').to.eq(true);
    expect(workspaceHostYieldsScene('start'), 'the start hands the scene over').to.eq(true);
    expect(workspaceStackSheet(), 'the player drives the awards surface').to.eq('awards');
    const crumb = workspaceStackCrumb();
    expect(crumb?.root, 'the header states the flow the player entered').to.eq('Start of the game');
    expect(crumb?.subject?.text, 'the corporation whose action this is').to.eq('Vitor');
    expect(crumb?.stage).to.eq('Awards');
    expect(crumb?.committed, 'past the first action\'s commit boundary').to.eq(true);
    // The step ends with its frame: one pop, the start owns the scene again.
    leaveWorkspace();
    expect(workspaceHostYieldsScene('start')).to.eq(false);
    expect(workspaceFrameMounted('start'), 'untouched underneath the whole step').to.eq(true);
  });

  /*
   * THE PARLIAMENT'S DOOR (Turmoil Redux): a party action opens the action
   * workspace INSIDE the Parliament — the ONE execution point every party
   * action has — as a scene the host hands over, with the header rooted at the
   * Parliament. The action's own follow-ups (the Reds' discard) nest one level
   * deeper, embedded in the action workspace.
   */
  it('the Parliament hands the scene to a nested action workspace, whose crumb roots at the Parliament', () => {
    pushWorkspaceFrame({
      kind: 'parliament', subject: '', stage: '', phase: 'browse',
      serves: ['party'], anchor: ALWAYS,
    });
    pushWorkspaceFrame({
      kind: 'card-actions', subject: 'Industrialists', stage: 'Setup', phase: 'configure',
      serves: [], anchor: ALWAYS,
    });
    expect(workspaceFrameIsOverlay('card-actions'), 'the action workspace stands OVER the Parliament').to.eq(true);
    expect(workspaceFrameRenders('card-actions'), 'and renders at once').to.eq(true);
    expect(workspaceHostYieldsScene('parliament'), 'the Parliament yields the scene').to.eq(true);
    expect(workspaceFrameHost('card-actions'), 'hosted by the Parliament').to.eq('parliament');
    const crumb = workspaceStackCrumb();
    expect(crumb?.root, 'the header states the flow the player entered').to.eq('Parliament');
    expect(crumb?.subject?.text).to.eq('Industrialists');
    expect(crumb?.stage).to.eq('Setup');
    // The Reds' discard: the hand EMBEDS in the action workspace (its default pair).
    pushWorkspaceFrame({
      kind: 'hand', subject: '', stage: 'Card discard', phase: 'browse',
      serves: ['handSelect'], anchor: ALWAYS,
    });
    expect(workspaceFrameHost('hand'), 'the hand is the action workspace step').to.eq('card-actions');
    expect(workspaceFrameIsOverlay('hand'), 'embedded, waiting for the composer zone').to.eq(false);
    expect(workspaceStackCrumb()?.stage, 'the crumb tail is the step own').to.eq('Card discard');
    expect(workspaceStepRoot('hand'), 'the bar\'s corner: the same root as the crumb, through the host that gave its scene').to.eq('parliament');
    expect(workspaceStepRoot('card-actions'), 'a guest standing over its host is no step').to.eq(undefined);
    leaveWorkspace();
    leaveWorkspace();
    expect(workspaceHostYieldsScene('parliament'), 'the Parliament owns the scene again').to.eq(false);
    expect(workspaceFrameMounted('parliament'), 'untouched underneath the whole flow').to.eq(true);
  });

  it('a step three deep belongs to the screen the player entered — the vote of a colony\'s trade inside the standard projects', () => {
    pushWorkspaceFrame({kind: 'standard-projects', subject: '', stage: '', phase: 'configure', serves: [], anchor: ALWAYS});
    pushWorkspaceFrame({kind: 'colonies', subject: 'Venus', stage: 'Trade', phase: 'configure', serves: [], anchor: ALWAYS});
    pushWorkspaceFrame({kind: 'parliament', subject: '', stage: 'Vote', phase: 'configure', serves: [], anchor: ALWAYS});
    expect(workspaceFrameHost('parliament'), 'the nearest host').to.eq('colonies');
    expect(workspaceStepRoot('parliament'), 'the screen of the whole chain — the crumb\'s own root').to.eq('standard-projects');
    expect(workspaceStepRoot('colonies')).to.eq('standard-projects');
    expect(workspaceStepRoot('standard-projects'), 'a frame on its own is no step').to.eq(undefined);
  });

  /*
   * THE SITTING'S COLONY STEP (Colony Contest): the colonies frame the winner's
   * free colony pushes stands DIRECTLY on the Parliament — and EMBEDS in its
   * stage zone (the hand's discard's own shape), never a scene hand-over: the
   * hero card, the band and the crumb's subject («ЗАСЕДАНИЕ») stand while the
   * grid takes the body. While it stands the Parliament hosts a step and may
   * not conclude; when it leaves, the Parliament is untouched underneath.
   */
  it('parliament ⊃ colonies: the sitting\'s colony step EMBEDS in the Parliament\'s stage slot, holds its conclusion, and leaves it standing', () => {
    pushWorkspaceFrame({
      kind: 'parliament', subject: 'Sitting', stage: 'Reward', phase: 'committed',
      serves: ['parliamentPhase'], anchor: {type: 'phase', phase: 'parliament'},
    });
    expect(workspaceHostForStep(), 'the sitting is past the browse layer: it hosts').to.eq('parliament');
    pushWorkspaceFrame({
      kind: 'colonies', subject: '', stage: 'Colonies', phase: 'committed',
      serves: ['colony'], anchor: {type: 'prompt', promptType: 'colony'},
    });
    expect(workspaceFrameHost('colonies'), 'hosted by the Parliament').to.eq('parliament');
    expect(workspaceFrameIsOverlay('colonies'), 'EMBEDDED — no scene hand-over').to.eq(false);
    expect(workspaceHostYieldsScene('parliament'), 'the Parliament keeps its scene').to.eq(false);
    // Ownership ≠ readiness: the frame renders nowhere until the step's door publishes the stage zone.
    expect(workspaceFrameRenders('colonies')).to.eq(false);
    setWorkspaceFrameSlot('parliament', '.con-parl [data-embed-slot="parliament-stage"]');
    expect(workspaceFrameTarget('colonies'), 'the door: the Parliament\'s stage zone').to.eq('.con-parl [data-embed-slot="parliament-stage"]');
    expect(workspaceFrameRenders('colonies')).to.eq(true);
    const crumb = workspaceStackCrumb();
    expect(crumb?.root).to.eq('Parliament');
    expect(crumb?.subject?.text, 'the sitting stays the subject — the frame carries none').to.eq('Sitting');
    expect(crumb?.stage, 'the tail is the step\'s one word').to.eq('Colonies');
    expect(workspaceFrameHasNested('parliament')).to.eq(true);
    expect(workspaceConclusionFor({nested: workspaceFrameHasNested('parliament'), outcomeLive: false, ownsPrompt: false, parked: false}),
      'a step is standing inside: the flow may not conclude').to.deep.eq({verdict: 'hold', reason: 'nested-step'});
    leaveWorkspace();
    expect(workspaceFrameHasNested('parliament')).to.eq(false);
    expect(workspaceFrameMounted('parliament'), 'untouched underneath the step').to.eq(true);
    expect(workspaceStackCrumb()?.stage, 'the Parliament\'s own tail again').to.eq('Reward');
    expect(workspaceConclusionFor({nested: false, outcomeLive: false, ownsPrompt: false, parked: false})).to.deep.eq({verdict: 'dismiss'});
  });

  /*
   * THE CONTINUATION RULE, stated once. Inside the start's play-from-hand
   * prelude a played card's SelectColony belongs to the CARD-PLAY step, not to
   * the start - so the colonies land one level deeper in the SAME chain.
   * Getting this wrong used to overwrite the sponsor claim and show the start
   * screen with the project effect still unresolved.
   */
  it('a follow-up belongs to the NEAREST live step, never the outermost root', () => {
    expect(workspaceHostForStep(), 'nothing open: it is a screen of its own').to.eq(undefined);
    pushWorkspaceFrame({
      kind: 'start', subject: 'Eccentric Sponsor', stage: '', phase: 'browse',
      serves: ['startSequence'], anchor: {type: 'phase', phase: 'preludes'},
    });
    expect(workspaceHostForStep(), 'the start hosts always').to.eq('start');
    pushWorkspaceFrame({
      kind: 'hand', subject: '', stage: '', phase: 'browse',
      serves: ['projectCard'], anchor: ALWAYS,
    });
    // …and NOT the start any more: a step teleports into the zone of the frame
    // IMMEDIATELY below it, so naming a deeper ancestor would hand it a zone it
    // can never reach — it would render nowhere, forever.
    expect(workspaceHostForStep(), 'a BROWSE hand hosts nothing, and hides the start').to.eq(undefined);
    descendWorkspaceFrame('hand', 'Trading Colony', 'Playing');
    expect([workspaceHostForStep(), workspaceHostForStep('player')], 'the card is being laid out: a step the player opens is its own, a question is nobody\'s').to.deep.eq([undefined, 'hand']);
    announceSubmitTicket({accepted: true, id: 'submit#1', settled: Promise.resolve({id: 'submit#1', status: 'applied'})});
    expect(workspaceHostForStep(), 'the play is sent: now the card-play step owns the follow-up').to.eq('hand');
  });

  /*
   * A PAGE BEING LAID OUT IS NOBODY'S HOST (the monkey with a life elsewhere, 2026-12-28 — `parliament-results-colonial-three`): the vote stood open with no
   * delegate sent, and the colony a card on another device asked for was pushed into it, where no place for one is published.
   */
  it('a question belongs to the flow whose press was SENT — and to none whose press did not land, or whose flow is over', async () => {
    enterWorkspace('parliament');
    setWorkspaceFramePhase('parliament', 'configure');
    expect(workspaceHostForStep(), 'the vote is open, nothing sent').to.eq(undefined);
    let settle: (end: SubmitSettle) => void = () => {};
    const send = (id: string): void => announceSubmitTicket({accepted: true, id, settled: new Promise((resolve) => {
      settle = resolve;
    })});
    announceSubmitTicket({accepted: false, id: '', settled: Promise.resolve({id: '', status: 'rejected'})});
    expect(workspaceHostForStep(), 'a press the funnel did not take is no press').to.eq(undefined);
    send('submit#1');
    expect(workspaceHostForStep()).to.eq('parliament');
    settle({id: 'submit#1', status: 'refused'});
    await nextTick();
    expect(workspaceHostForStep(), 'the server refused it: the page is being laid out again').to.eq(undefined);
    send('submit#2');
    settle({id: 'submit#2', status: 'applied'});
    await nextTick();
    expect(workspaceHostForStep(), 'it landed: what is asked next is its step').to.eq('parliament');
    setWorkspaceFramePhase('parliament', 'browse');
    setWorkspaceFramePhase('parliament', 'configure');
    expect(workspaceHostForStep(), 'the next vote has sent nothing yet').to.eq(undefined);
  });

  /*
   * THE PAGE A STEP STOOD IN HAS FOLDED (the monkey, 2026-12-28 — `colonial-envoys`; `replayStepOutlivedItsComposer.bottle.ts`): Unity's trade opened the colonies
   * inside the action, the turn ended elsewhere, the action's page went, and its step stood on with nowhere to be drawn.
   */
  it('a step goes with the page it stood in — never one past its commit, nor one standing OVER its host', () => {
    const step = (over: Partial<Parameters<typeof pushWorkspaceFrame>[0]> = {}): void => {
      resetWorkspaceStack();
      enterWorkspace('card-actions');
      pushWorkspaceFrame({kind: 'colonies', subject: '', stage: '', phase: 'browse', serves: ['colony'], anchor: ALWAYS, ...over});
    };
    const left = (): Array<string> => workspaceStackState.frames.map((frame) => frame.kind);
    step();
    expect([foldStepsOf('card-actions'), left()]).to.deep.eq([true, ['card-actions']]);
    expect(foldStepsOf('card-actions'), 'nothing stands in it').to.eq(false);
    step({phase: 'committed'});
    expect([foldStepsOf('card-actions'), left()], 'the trade is made: its flow is its own').to.deep.eq([false, ['card-actions', 'colonies']]);
    step({overlay: true});
    expect([foldStepsOf('card-actions'), left()], 'it needs no place there').to.deep.eq([false, ['card-actions', 'colonies']]);
    resetWorkspaceStack();
    expect(foldStepsOf('card-actions'), 'no such host').to.eq(false);
  });

  it('what stands aside for the board is only a look — unless a press of it was sent, or it is a phase\'s own', () => {
    enterWorkspace('parliament');
    setWorkspaceFramePhase('parliament', 'configure');
    expect(yieldedStackIsALook(), 'nothing is aside').to.eq(false);
    expect(yieldStackToBoard()).to.eq(true);
    expect([yieldedStackIsALook(), yieldedStackHosts('colony')]).to.deep.eq([true, false]);
    expect(resumeStackFromBoard()).to.eq(true);
    announceSubmitTicket({accepted: true, id: 'submit#3', settled: Promise.resolve({id: 'submit#3', status: 'applied'})});
    expect(yieldStackToBoard()).to.eq(true);
    expect([yieldedStackIsALook(), yieldedStackHosts('colony')], 'its own flow').to.deep.eq([false, true]);
  });

  /*
   * A PHASE-anchored root is not part of any flow - it IS the game phase, so a
   * step inside it can never finish it. Unwinding it on a placement mid
   * deployment is what would read as "the start screen is gone" with the
   * deployment still owed.
   */
  it('going home unwinds every flow but yields to a phase-anchored root', () => {
    pushWorkspaceFrame({
      kind: 'start', subject: '', stage: '', phase: 'browse',
      serves: ['startSequence'], anchor: {type: 'phase', phase: 'preludes'},
    });
    pushWorkspaceFrame({
      kind: 'hand', subject: '', stage: '', phase: 'browse',
      serves: ['projectCard'], anchor: ALWAYS,
    });
    goBoardHome();
    expect(workspaceStackDepth(), 'the opening survives its own step').to.eq(1);
    expect(workspaceFrameIndex('start')).to.eq(0);
    // ...and a lateral move does not end it either.
    enterWorkspace('colonies');
    expect(workspaceFrameIndex('start')).to.eq(0);
    expect(workspaceFrameHost('colonies')).to.eq('start');
    resetWorkspaceStack();
    enterWorkspace('hand');
    goBoardHome();
    expect(workspaceStackDepth(), 'an ordinary flow goes all the way home').to.eq(0);
  });

  /*
   * …but its OWN lifecycle owner must still be able to end it. Protecting a
   * phase root from `goBoardHome` AND from the watcher that owns it means the
   * frame can never be dropped at all — the start scene stays mounted over the
   * rest of the game, which is a far louder bug than the one being prevented.
   */
  it('a phase-anchored root still ends when its OWN anchor dies', () => {
    pushWorkspaceFrame({
      kind: 'start', subject: '', stage: '', phase: 'browse',
      serves: ['startSequence'], anchor: {type: 'phase', phase: 'preludes'},
    });
    pushWorkspaceFrame({
      kind: 'hand', subject: '', stage: '', phase: 'browse',
      serves: ['projectCard'], anchor: ALWAYS,
    });
    closeWorkspaceRoot('start');
    expect(workspaceStackDepth(), 'it takes its whole chain with it').to.eq(0);
    // Idempotent: a kind that is not in the stack is simply nothing to close.
    closeWorkspaceRoot('start');
    expect(workspaceStackDepth()).to.eq(0);
  });

  /*
   * closeConsoleLayers()'s sheet half - registry-driven: popping the sheet
   * frames uncovers the SECTION frame standing beneath them, no per-sheet
   * special case.
   */
  it('closing the sheets uncovers the screen beneath them', () => {
    enterWorkspace('hydro');
    pushWorkspaceFrame({
      kind: 'standard-projects', subject: '', stage: '', phase: 'browse',
      serves: [], anchor: ALWAYS, overlay: true,
    });
    expect(workspaceStackSheet()).to.eq('standardProjects');
    closeWorkspaceSheet();
    expect(workspaceStackSheet()).to.eq(undefined);
    expect(workspaceStackSection(), 'the track it was opened from').to.eq('hydro');
    closeWorkspaceSheet();
    expect(workspaceStackSection(), 'a section frame is not a sheet').to.eq('hydro');
  });

  /*
   * Un-parking a stack that was never parked must not clear the slots: the
   * hosts are already mounted and would never re-publish, so a live teleport
   * would lose its target for good.
   */
  it('restore is idempotent - it never clears a live slot', () => {
    openHandPlayingTradingColony();
    addColonyStep();
    setWorkspaceFrameSlot('hand', '[data-embed-slot="hand-play"]');
    restoreWorkspaceStack();
    expect(workspaceFrameTarget('colonies')).to.eq('[data-embed-slot="hand-play"]');
    collapseWorkspaceStack();
    restoreWorkspaceStack();
    expect(workspaceFrameTarget('colonies'), 'a real un-park re-asks for the zone').to.eq(undefined);
  });

  /*
   * The leak detector per-kind probe comes from the registry: adding a
   * workspace must not also mean adding a row to a list the compiler cannot
   * see, which fails only at runtime as an amber guard over a working screen.
   */
  it('the detector probes are derived from the registry, not re-listed', () => {
    expect(workspaceSurfacesFor('colony')).to.deep.eq([workspaceFrameSelector('colonies')]);
    expect(workspaceSurfacesFor('handSelect')).to.deep.eq([workspaceFrameSelector('hand')]);
    expect(workspaceSurfacesFor('projectCard')).to.have.members(
      [workspaceFrameSelector('hand'), workspaceFrameSelector('standard-projects')]);
    expect(workspaceSurfacesFor('awardFunding')).to.deep.eq([workspaceFrameSelector('awards')]);
    expect(workspaceSurfacesFor('payment'), 'no registry default claims it').to.deep.eq([]);
  });

  /*
   * THE RUNTIME-EARNED `payment` SERVE (the Helion post-buy window). The draft
   * frame earns it for the span of the SelectPayment its pay slot embeds, so
   * the detector / foreground watchdog count the rendered workspace as the
   * prompt's serving surface — without it the watchdog saw «claimed + nothing
   * rendered + a live prompt» over a working pay stage and announced «Экран
   * завис». Revoking restores the registry default, so an idle draft can never
   * mask an unrelated stranded payment.
   */
  it('a live frame earns `payment` for the span of the grant, park included', () => {
    enterWorkspace('draft', {anchor: {type: 'phase', phase: 'draft'}});
    expect(workspaceSurfacesFor('payment')).to.deep.eq([]);
    setWorkspaceFrameServes('draft', ['cardSelect', 'draftWait', 'payment']);
    expect(workspaceSurfacesFor('payment')).to.deep.eq([workspaceFrameSelector('draft')]);
    expect(stackServes('payment')).is.true;
    // «Свернуть» keeps the earned serve: the parked chain is still the
    // prompt's home (that is what keeps the deferred window out of the guard).
    collapseWorkspaceStack();
    expect(workspaceSurfacesFor('payment')).to.deep.eq([workspaceFrameSelector('draft')]);
    restoreWorkspaceStack();
    // The revoke (the payment answered) drops it back to the defaults.
    setWorkspaceFrameServes('draft', ['cardSelect', 'draftWait']);
    expect(workspaceSurfacesFor('payment')).to.deep.eq([]);
  });

  /**
   * THE REGISTRY GUARD: A ZONE-LESS HOST YIELDS THE SCENE BY CONSTRUCTION.
   *
   * A kind without `hosts` has no embed-zone machinery (no `workspaceFrameSlot`
   * publisher, no teleport target), so a frame standing on it can only be a
   * FULL SCREEN — and a pair left undeclared defaults to 'embed', which means
   * NOBODY yields: the guest mounts behind the still-painted host. That is not
   * a theory — the repeat-pick browser shipped exactly that hole (the inner
   * composer's Dutch Mountains reward pick pushed a hydro frame over it, and
   * the track rendered BEHIND the browser band: «гидросеть на фоне как второй
   * workspace», 2026-09-06). The registry cannot know statically which bridges
   * will push frames tomorrow, so the honest default is pinned for every
   * zone-less kind: any guest takes the scene.
   */
  it('every kind WITHOUT `hosts` declares plain frameSteps: "scene"', () => {
    for (const kind of WORKSPACE_FRAME_KINDS) {
      const spec = workspaceKindSpec(kind);
      if (spec.hosts !== undefined) {
        continue; // a hosting kind owns real zones — its pairs are its own law
      }
      expect(spec.frameSteps, `'${kind}' is zone-less: a guest frame standing on it can only ` +
        'take the scene, and an undeclared pair silently reads as \'embed\' (the repeat-pick hole)')
        .to.eq('scene');
    }
  });
});

/*
 * THE HIDDEN-SCENE CLASS (2026-11-05 — the Hydronetwork's stage-7 copied tile, 2454d07888). A frame leaves the screen
 * three ways (the park, aside for the board, the deferred plate); the stack answers «is the scene on stage?» once for
 * all of them, a write to an absent frame lands on it, and the return is ONE reactive edge.
 */
describe('the step a host carries is on its own leave (`hostedStepLeaving`) — one fact for every step', () => {
  const step = (kind: WorkspaceFrameKind, phase: 'browse' | 'executing' | 'committed' | 'completing') =>
    pushWorkspaceFrame({kind, subject: '', stage: '', phase, serves: [], anchor: ALWAYS});

  beforeEach(() => {
    resetWorkspaceStack();
    enterWorkspace('start', {anchor: ALWAYS});
  });
  afterEach(() => {
    reportSurfaceBeat('card-actions', undefined);
    resetWorkspaceStack();
  });

  it('the TOP step `completing` — and only that phase of it', () => {
    expect(hostedStepLeaving('start'), 'a host with nothing on it').to.equal(false);
    step('standard-projects', 'executing');
    expect(hostedStepLeaving('start'), 'the step still owns its question until the answer comes').to.equal(false);
    setWorkspaceFramePhase('standard-projects', 'completing');
    expect(hostedStepLeaving('start')).to.equal(true);
    setWorkspaceFramePhase('standard-projects', 'committed');
    expect(hostedStepLeaving('start'), 'a stage the player acts on').to.equal(false);
    expect(hostedStepLeaving('hand'), 'a host that is not on the stack').to.equal(false);
  });

  it('a frame below the top is not what the player sees; the host\'s own leave is not a step\'s', () => {
    step('standard-projects', 'completing');
    step('colonies', 'browse');
    expect(hostedStepLeaving('start'), 'the step on top is at rest').to.equal(false);
    popWorkspaceFrame();
    popWorkspaceFrame();
    setWorkspaceFramePhase('start', 'completing');
    expect(hostedStepLeaving('start')).to.equal(false);
  });

  it('a surface that derives its phase itself is read by its own report, not by its record', () => {
    step('card-actions', 'browse');
    expect(hostedStepLeaving('start')).to.equal(false);
    reportSurfaceBeat('card-actions', 'completing');
    expect(hostedStepLeaving('start')).to.equal(true);
  });
});

describe('a frame off stage — one answer, writes that land, one return edge', () => {
  beforeEach(() => {
    resetWorkspaceStack();
    takeUpQuestion('restored');
  });
  afterEach(() => {
    resetWorkspaceStack();
    takeUpQuestion('restored');
  });

  it('a phase / stage / subject written while the frame stands ASIDE for the board lands on it and comes back with it', () => {
    enterWorkspace('hydro');
    setWorkspaceFramePhase('hydro', 'executing');
    expect(yieldStackForStagedPlay()).eq(true);
    expect(workspaceFrameIndex('hydro'), 'off the live stack').eq(-1);
    setWorkspaceFramePhase('hydro', 'committed');
    setWorkspaceFrameStage('hydro', 'Result');
    setWorkspaceFrameSubject('hydro', 'Ice Asteroid');
    expect(resumeStackFromBoard()).eq(true);
    expect(workspaceFramePhase('hydro'), 'the write made while away was NOT lost').eq('committed');
    expect(workspaceStackState.frames[0].stage).eq('Result');
    expect(workspaceStackState.frames[0].subject).eq('Ice Asteroid');
  });

  it('a frame ASIDE for the board is still SOMEWHERE — the question «is a claim\'s host known nowhere?» asks all three homes', () => {
    // The Hydronetwork's stage-7 copy of Mars Nomads: the track stands aside while the player picks the nomads'
    // cell. `workspaceFrameKnown` (live + park) does not see it — asked that, the orphaned-claim release dropped the
    // track's claim 1.5 s into the pick and the flow folded on its return (`console-hydro-copied-tile`).
    enterWorkspace('hydro');
    expect(yieldStackForStagedPlay()).eq(true);
    expect(workspaceFrameKnown('hydro'), 'live + park only').eq(false);
    expect(workspaceFrameAnywhere('hydro'), 'the aside counts').eq(true);
    collapseWorkspaceStack();
    expect(workspaceFrameAnywhere('hydro'), 'still aside under a park of nothing').eq(true);
    resetWorkspaceStack();
    expect(workspaceFrameAnywhere('hydro'), 'gone means gone').eq(false);
    enterWorkspace('hand');
    collapseWorkspaceStack();
    expect(workspaceFrameAnywhere('hand'), 'the park counts').eq(true);
  });

  it('…and the same for a PARKED frame; a live frame of the kind wins over the parked one', () => {
    enterWorkspace('hand');
    collapseWorkspaceStack();
    setWorkspaceFramePhase('hand', 'committed');
    expect(workspaceFrameKnownPhase('hand'), 'written into the park').eq('committed');
    enterWorkspace('hand'); // a fresh instance beside the park
    setWorkspaceFramePhase('hand', 'configure');
    expect(workspaceFramePhase('hand'), 'the live one took it').eq('configure');
    goBoardHome();
    restoreWorkspaceStack();
    expect(workspaceFramePhase('hand'), 'the parked one kept its own').eq('committed');
  });

  it('a SLOT stays a live-only write — a frame off the stack has no DOM, and every door clears it on return', () => {
    enterWorkspace('hydro');
    expect(yieldStackForStagedPlay()).eq(true);
    setWorkspaceFrameSlot('hydro', '[data-embed-slot="x"]');
    expect(resumeStackFromBoard()).eq(true);
    expect(workspaceStackState.frames[0].slot).eq('');
  });

  it('ONE answer for every way off screen: parked · aside · deferred; a fresh instance beside a park is on stage', () => {
    expect(workspaceFrameOffStage('hydro'), 'known nowhere').eq(false);
    expect(workspaceSceneOnStage('hydro')).eq(false);
    enterWorkspace('hydro');
    expect(workspaceSceneOnStage('hydro'), 'live').eq(true);
    expect(workspaceSceneHidden('hydro')).eq(false);
    yieldStackForStagedPlay();
    expect(workspaceFrameOffStage('hydro'), 'aside for the board').eq(true);
    expect(workspaceSceneHidden('hydro')).eq(true);
    resumeStackFromBoard();
    collapseWorkspaceStack();
    expect(workspaceFrameOffStage('hydro'), 'parked').eq(true);
    enterWorkspace('hydro');
    expect(workspaceFrameOffStage('hydro'), 'a fresh live instance beside the park is on stage').eq(false);
    goBoardHome();
    restoreWorkspaceStack();
    setQuestionAside('question');
    expect(workspaceFrameOffStage('hydro'), 'the frame itself stands').eq(false);
    expect(workspaceSceneHidden('hydro'), 'but the player set the task aside').eq(true);
    expect(workspaceSceneOnStage('hydro')).eq(false);
  });

  it('the RETURN is a reactive edge — a cached computed sees every way out and every way back (no latch)', () => {
    const onStage = computed(() => workspaceSceneOnStage('hydro'));
    const seen: Array<boolean> = [];
    const read = () => seen.push(onStage.value);
    enterWorkspace('hydro');
    read();
    yieldStackForStagedPlay();
    read();
    resumeStackFromBoard();
    read();
    collapseWorkspaceStack();
    read();
    restoreWorkspaceStack();
    read();
    setQuestionAside('question');
    read();
    takeUpQuestion('restored');
    read();
    expect(seen).deep.eq([true, false, true, false, true, false, true]);
  });
});

/*
 * A FRAME LIVES ONLY WHILE ITS ANCHOR HOLDS — wherever it stands, at every moment (the Parliament field lock of
 * 2026-11-06, game gc0de10842197): the sitting's world trip stood the stack aside for the board, the server ended the
 * sitting, drafted, researched and asked the next action menu, and the trip's end put `parliament:committed` back over
 * all of it — a frame for a phase that no longer existed, which nothing was left to close.
 */
describe('a frame lives only while its anchor holds — in every home, at every return door', () => {
  const SITTING: FrameAnchor = {type: 'phase', phase: 'parliament'};
  let over: Set<string>;
  let dropped: Array<string>;
  beforeEach(() => {
    resetWorkspaceStack();
    over = new Set();
    dropped = [];
    registerFrameAnchorDead((anchor) => anchor.type === 'phase' && over.has(anchor.phase));
    registerAnchorDropListener(({home, kinds}) => dropped.push(`${home}:${kinds.join(',')}`));
  });
  afterEach(() => {
    registerFrameAnchorDead(undefined);
    registerAnchorDropListener(undefined);
    resetWorkspaceStack();
  });

  it('THE FIELD LOCK: the sitting steps aside for the board, the phase ends meanwhile — the trip\'s return brings NOTHING back', () => {
    enterWorkspace('parliament', {anchor: SITTING});
    setWorkspaceFramePhase('parliament', 'committed');
    expect(yieldStackToBoard(), 'the world trip').eq(true);
    over.add('parliament'); // the server closed the sitting while the frame was away
    enterWorkspace('hand'); // …and the player moved on (the next generation's screens)
    expect(resumeStackFromBoard(), 'nothing of a dead phase comes back').eq(false);
    expect(workspaceStackState.frames.map((f) => f.kind), 'the live stack is untouched').deep.eq(['hand']);
    expect(stackYieldedToBoard()).eq(false);
    expect(dropped).deep.eq(['aside:parliament']);
  });

  it('A PARK IS NEVER OVERWRITTEN IN SILENCE: a second collapse beside a parked opening announces what it replaces (CI\'s bottle, game 558)', () => {
    enterWorkspace('start', {anchor: {type: 'phase', phase: 'start'}});
    collapseWorkspaceStack();
    expect(workspaceStackState.parked.map((f) => f.kind), 'the opening minimized').deep.eq(['start']);
    // A sitting stands up beside the park and is minimized in turn: the park is the sitting's now — and the opening it
    // replaced goes through the ONE announced drop (its owners let go of what they held), never with no word.
    enterWorkspace('parliament', {anchor: SITTING});
    setWorkspaceFramePhase('parliament', 'committed');
    collapseWorkspaceStack();
    expect(workspaceStackState.parked.map((f) => f.kind)).deep.eq(['parliament']);
    expect(dropped).deep.eq(['parked:start']);
  });

  it('ONE INSTANCE OF A KIND: a door into the kind standing aside for the board is refused — never a second instance beside it (CI #138)', () => {
    enterWorkspace('parliament', {anchor: SITTING});
    setWorkspaceFramePhase('parliament', 'committed');
    yieldStackToBoard();
    enterWorkspace('parliament');
    expect(workspaceStackState.frames, 'no second Parliament over the board').deep.eq([]);
    expect(resumeStackFromBoard(), 'the instance aside comes back by its own door').eq(true);
    expect(workspaceStackState.frames.map((f) => [f.kind, f.phase])).deep.eq([['parliament', 'committed']]);
  });

  it('…while a sitting still LIVE comes back exactly as it left (the trip\'s ordinary return)', () => {
    enterWorkspace('parliament', {anchor: SITTING});
    setWorkspaceFramePhase('parliament', 'committed');
    yieldStackToBoard();
    expect(resumeStackFromBoard()).eq(true);
    expect(workspaceFramePhase('parliament')).eq('committed');
    expect(dropped).deep.eq([]);
  });

  it('a PARKED frame of a phase that is over never comes back through the restore door', () => {
    enterWorkspace('parliament', {anchor: SITTING});
    collapseWorkspaceStack();
    over.add('parliament');
    restoreWorkspaceStack();
    expect(workspaceStackState.frames).deep.eq([]);
    expect(workspaceStackState.parked).deep.eq([]);
    expect(dropped).deep.eq(['parked:parliament']);
  });

  it('the off-stage homes are pruned as a LEVEL — the park and the aside are cut at their first dead frame, inner frames with it', () => {
    enterWorkspace('parliament', {anchor: SITTING});
    pushWorkspaceFrame({kind: 'card-actions', subject: '', stage: '', phase: 'configure', serves: [], anchor: {type: 'always'}});
    yieldStackToBoard();
    enterWorkspace('draft', {anchor: {type: 'phase', phase: 'draft'}});
    collapseWorkspaceStack();
    expect(pruneOffStageDeadFrames(), 'nothing is over yet').deep.eq([]);
    over.add('parliament');
    expect(pruneOffStageDeadFrames()).deep.eq(['parliament', 'card-actions']);
    expect(stackYieldedToBoard(), 'the aside is empty').eq(false);
    expect(workspaceStackState.parked.map((f) => f.kind), 'the live draft park is untouched').deep.eq(['draft']);
  });

  /*
   * A LATERAL MOVE KEEPS A PHASE ROOT ONLY WHILE ITS PHASE LASTS (FREEZE ZERO · #200 — the box's game 120 on
   * `983c3b60d0`): the draft entered over a sitting root whose phase was over and stood OVER it as a lateral overlay;
   * the reaper's close of the dead root took the draft with it, and B «Свернуть» parked the two for the prune to cut at
   * the dead root — `frames [], parked []` at once, the draft's question with no surface. A phase root survives a step's
   * end because it IS the phase; a root whose phase is over is nobody's, and it goes with the move.
   */
  it('a lateral move over a phase root whose phase is OVER drops it — the draft enters over a clean stack, nothing for the reaper or the prune to take (#200)', () => {
    enterWorkspace('parliament', {anchor: SITTING});
    over.add('parliament'); // the sitting is over, its root not closed yet (a lifecycle edge missed)
    enterWorkspace('draft', {anchor: {type: 'phase', phase: 'draft'}});
    expect(workspaceStackState.frames.map((f) => [f.kind, f.overlay === true]), 'the draft is the root — no overlay over a dead sitting')
      .deep.eq([['draft', false]]);
    expect(deadLiveFrames(), 'nothing for the reaper').deep.eq([]);
    collapseWorkspaceStack();
    expect(pruneOffStageDeadFrames(), 'nothing for the prune').deep.eq([]);
    expect(workspaceStackState.parked.map((f) => f.kind), 'the draft parked whole — its way back stands').deep.eq(['draft']);
  });

  it('…and the board home keeps a phase root only while its phase lasts — a LIVE one survives a step\'s end, a dead one goes', () => {
    enterWorkspace('start', {anchor: {type: 'phase', phase: 'start'}});
    pushWorkspaceFrame({kind: 'hand', subject: '', stage: '', phase: 'browse', serves: ['projectCard'], anchor: {type: 'always'}});
    goBoardHome();
    expect(workspaceStackState.frames.map((f) => f.kind), 'a step inside the opening does not end it').deep.eq(['start']);
    enterWorkspace('colonies');
    expect(workspaceStackState.frames.map((f) => f.kind), 'a lateral move stands over a live phase root').deep.eq(['start', 'colonies']);
    over.add('start');
    goBoardHome();
    expect(workspaceStackState.frames, 'the opening is over — its root goes with the board home').deep.eq([]);
  });

  it('a phase root is closed by its phase\'s verb WHEREVER it stands — `closeWorkspaceRoot` alone reached the live stack only', () => {
    enterWorkspace('parliament', {anchor: SITTING});
    yieldStackToBoard();
    closeWorkspaceRoot('parliament');
    expect(phaseRootAnywhere('parliament'), 'the live-only close missed the frame aside').eq(true);
    closePhaseRoot('parliament');
    expect(phaseRootAnywhere('parliament')).eq(false);
    enterWorkspace('draft', {anchor: {type: 'phase', phase: 'draft'}});
    collapseWorkspaceStack();
    closePhaseRoot('draft');
    expect(workspaceStackState.parked).deep.eq([]);
  });

  /*
   * A PARKED FRAME OF THE TURN, THE TURN OVER (CI's browser game 577 — issues #180 / #191): «Действия карт» parked past
   * its commit, the player passed, and the plate of the sitting's colony restored it — the colony nested in a card action
   * that served nothing. What only an off-stage frame dies of: a LIVE frame of the same anchor is the player looking.
   */
  it('a PARKED frame of the turn dies once the turn is over — a LIVE one of the same anchor never does', () => {
    let turnOver = false;
    registerOffStageAnchorDead((anchor) => anchor.type === 'always' && turnOver);
    try {
      pushWorkspaceFrame({kind: 'card-actions', subject: '', stage: '', phase: 'committed', serves: [], anchor: {type: 'always'}});
      collapseWorkspaceStack();
      expect(pruneOffStageDeadFrames(), 'the turn goes on').deep.eq([]);
      turnOver = true;
      expect(pruneOffStageDeadFrames(), 'the player passed — nothing to come back to').deep.eq(['card-actions']);
      expect(workspaceStackState.parked).deep.eq([]);
      restoreWorkspaceStack();
      expect(workspaceStackState.frames, 'the plate restores nothing of it').deep.eq([]);
      enterWorkspace('hand');
      expect(deadLiveFrames(), 'the hand browsed after the pass is the player looking').deep.eq([]);
    } finally {
      registerOffStageAnchorDead(undefined);
    }
  });

  /*
   * …BUT A FRAME WHOSE PARK OWNS ITS FLOW IS THE SERVER's STEP, NOT THE TURN's (#201 / #203 — CI's autopilot on
   * `74910b95e2`, the bottle's game 657): the sitting's law asked the viewer «add 3 microbes to one of your cards» in the
   * Parliament the player had walked into (anchor `always`); B parked it — and the turn rule dropped the park at once
   * (the phase was the Parliament's, not the action's): the question stood with no host and no door.
   */
  it('a PARKED frame whose park owns its flow (the Parliament, the Hydronetwork) outlives the turn — the server\'s step is in it', () => {
    registerOffStageAnchorDead((anchor) => anchor.type === 'always');
    try {
      enterWorkspace('parliament');
      collapseWorkspaceStack();
      expect(pruneOffStageDeadFrames(), 'the sitting set aside is still the sitting').deep.eq([]);
      expect(workspaceStackState.parked.map((f) => f.kind)).deep.eq(['parliament']);
      goBoardHome();
      enterWorkspace('card-actions');
      collapseWorkspaceStack();
      expect(pruneOffStageDeadFrames(), 'a frame of the turn still goes').deep.eq(['card-actions']);
    } finally {
      registerOffStageAnchorDead(undefined);
    }
  });

  /*
   * …AND A PARK MADE OVER A QUESTION IS THE WAY BACK TO THAT VERY QUESTION (CI #224 / #225 / #153 — the second standard
   * project of Established Methods, set aside with B, its park dropped at once). The park carries the question's
   * identity, stamped by the one verb that makes a park, and the shell's rule reads it WITH the home it judges.
   */
  describe('THE PARK CARRIES THE QUESTION IT WAS MADE OVER — by its identity, for as long as that park stands', () => {
    const FIRST = 'projectCard|Select your second standard project';
    const OTHER = 'colony|Select colony';
    let asked = '';

    beforeEach(() => {
      asked = FIRST;
      // The shell's rule, as `wiringController` registers it: the turn over, never the park over the question still asked.
      registerOffStageAnchorDead((anchor, home) => anchor.type === 'always' && !(home === 'parked' && parkedChainQuestion() !== '' && parkedChainQuestion() === asked));
      advanceQuestion(FIRST);
    });
    afterEach(() => {
      registerOffStageAnchorDead(undefined);
      registerAnchorDropListener(undefined);
      resetQuestionScope();
    });

    it('the question still asked keeps its way back — and the RESTORE door too, which takes the record up before the frames', () => {
      enterWorkspace('standard-projects');
      expect(parkedChainQuestion(), 'no park — no question of a park').eq('');
      collapseWorkspaceStack();
      expect(parkedChainQuestion()).eq(FIRST);
      expect(offStageDeadFrames()).deep.eq([]);
      expect(pruneOffStageDeadFrames(), 'the turn is over, the question is not').deep.eq([]);
      restoreWorkspaceStack();
      expect(workspaceStackState.frames.map((f) => f.kind), 'the player is back over it').deep.eq(['standard-projects']);
      expect(parkedChainQuestion(), 'and the stamp went with the park').eq('');
    });

    it('ANOTHER question under the same park: the park is not its way back, and the turn\'s end takes it (#180 / #191)', () => {
      const dropped: Array<{home: string, kinds: ReadonlyArray<string>, over?: string}> = [];
      registerAnchorDropListener((drop) => dropped.push(drop));
      enterWorkspace('card-actions');
      collapseWorkspaceStack();
      asked = OTHER;
      advanceQuestion(OTHER);
      expect(parkedChainQuestion(), 'a park that outlived its question is never re-stamped').eq(FIRST);
      expect(offStageDeadFrames()).deep.eq(['card-actions']);
      expect(pruneOffStageDeadFrames()).deep.eq(['card-actions']);
      expect(dropped, 'the drop names the question the park was made over').deep.eq([{home: 'parked', kinds: ['card-actions'], over: FIRST}]);
    });

    it('a NEW park is stamped anew, and the one it replaces is announced with its own question', () => {
      const dropped: Array<{home: string, kinds: ReadonlyArray<string>, over?: string}> = [];
      registerAnchorDropListener((drop) => dropped.push(drop));
      enterWorkspace('hand');
      collapseWorkspaceStack();
      asked = OTHER;
      advanceQuestion(OTHER);
      enterWorkspace('standard-projects');
      collapseWorkspaceStack();
      expect(dropped).deep.eq([{home: 'parked', kinds: ['hand'], over: FIRST}]);
      expect({parked: workspaceStackState.parked.map((f) => f.kind), over: parkedChainQuestion()}).deep.eq({parked: ['standard-projects'], over: OTHER});
      expect(pruneOffStageDeadFrames(), 'the new park is the new question\'s way back').deep.eq([]);
    });

    /*
     * A PHASE THAT LASTS KEEPS ITS PLACE IN THE PARK (#468–#475 — the solo opening with Colonies, twelve presses): the opening
     * set aside at «which colony tile leaves», the question answered in «Колонии» opened from the wheel, B on that finished
     * screen — and the start was in neither home. The root of a phase is nobody's flow; only another phase takes its place.
     */
    const OPENING: FrameAnchor = {type: 'phase', phase: 'start'};
    const openingSetAside = (): void => {
      enterWorkspace('start', {anchor: OPENING});
      setWorkspaceFramePhase('start', 'committed');
      pushWorkspaceFrame({kind: 'colonies', subject: '', stage: '', phase: 'committed', serves: ['colony'], anchor: {type: 'prompt', promptType: 'colony'}});
      collapseWorkspaceStack();
    };

    it('a park whose root is a LIVE PHASE: the root stays, its answered steps go announced, the new chain is parked OVER it', () => {
      const dropped: Array<{home: string, kinds: ReadonlyArray<string>, over?: string}> = [];
      registerAnchorDropListener((drop) => dropped.push(drop));
      openingSetAside();
      asked = OTHER;
      advanceQuestion(OTHER);
      enterWorkspace('hand');
      setWorkspaceFramePhase('hand', 'committed');
      collapseWorkspaceStack();
      expect(workspaceStackState.parked.map((f) => f.kind)).deep.eq(['start', 'hand']);
      expect(workspaceStackState.parked[1].overlay, 'over the root as a lateral screen — it is no step of the opening').eq(true);
      expect(dropped, 'what stood on the root was the answered question\'s').deep.eq([{home: 'parked', kinds: ['colonies'], over: FIRST}]);
      expect(parkedChainQuestion()).eq(OTHER);
    });

    it('…and while its question STILL STANDS the park is the way back, whole: a screen collapsed beside it closes', () => {
      const dropped: Array<string> = [];
      registerAnchorDropListener((drop) => dropped.push(...drop.kinds));
      openingSetAside();
      enterWorkspace('hand');
      setWorkspaceFramePhase('hand', 'committed');
      collapseWorkspaceStack();
      expect(workspaceStackState.frames.map((f) => f.kind), 'the look has closed').deep.eq([]);
      expect(workspaceStackState.parked.map((f) => f.kind), 'the opening and its step').deep.eq(['start', 'colonies']);
      expect({dropped, over: parkedChainQuestion()}).deep.eq({dropped: [], over: FIRST});
    });

    it('…unless that screen IS the question\'s own surface: it parks over the root, and comes back with it (#577)', () => {
      enterWorkspace('start', {anchor: OPENING});
      collapseWorkspaceStack();
      enterWorkspace('colonies', {anchor: {type: 'prompt', promptType: 'card'}});
      setWorkspaceFramePhase('colonies', 'committed');
      collapseWorkspaceStack();
      expect(workspaceStackState.parked.map((f) => `${f.kind}${f.overlay ? '/over' : ''}`)).deep.eq(['start', 'colonies/over']);
      restoreWorkspaceStack();
      expect(workspaceStackState.frames.map((f) => f.kind)).deep.eq(['start', 'colonies']);
      expect({start: workspaceFrameCovered('start'), colonies: workspaceFrameCovered('colonies')}, 'what stands over the opening covers it (#580)')
        .deep.eq({start: true, colonies: false});
    });

    it('a root whose phase is OVER holds no place: the new park replaces it, announced', () => {
      const dropped: Array<string> = [];
      registerAnchorDropListener((drop) => dropped.push(...drop.kinds));
      openingSetAside();
      registerFrameAnchorDead((anchor) => anchor.type === 'phase' && anchor.phase === 'start');
      try {
        enterWorkspace('hand');
        setWorkspaceFramePhase('hand', 'committed');
        collapseWorkspaceStack();
        expect(workspaceStackState.parked.map((f) => f.kind)).deep.eq(['hand']);
        expect(dropped).deep.eq(['start', 'colonies']);
      } finally {
        registerFrameAnchorDead(undefined);
      }
    });

    it('the stamp is the PARK\'s alone: a stack standing aside for the board is judged by its own home', () => {
      const homes: Array<string> = [];
      registerOffStageAnchorDead((_anchor, home) => {
        homes.push(home);
        return false;
      });
      enterWorkspace('hand');
      yieldStackForStagedPlay();
      expect(stackYieldedToBoard(), 'the stack stands aside').eq(true);
      offStageDeadFrames();
      expect(homes).deep.eq(['aside']);
      expect(parkedChainQuestion()).eq('');
    });
  });

  /*
   * …AND A STEP IS ITS HOST's (L2 — the box's game 3011, CI's browser game 678 generation 19, the box's 3032): B «Свернуть»
   * on the hand standing as a STEP of a sitting / of a colony resolution parked the chain, and the turn's rule read every
   * frame of the park — the hosted hand is pushed `always` — and cut it AT THE STEP: the way back restored the host alone,
   * with nothing that answers in it. The turn's rule judges a home by its ROOT; a frame standing inside another goes with
   * its host, or by a typed anchor a server fact proves dead.
   */
  it('a STEP parked inside its host comes back with it — the turn rule never cuts a park above its root', () => {
    registerOffStageAnchorDead((anchor) => anchor.type === 'always');
    try {
      enterWorkspace('parliament', {anchor: SITTING});
      setWorkspaceFramePhase('parliament', 'committed');
      pushWorkspaceFrame({kind: 'hand', subject: '', stage: '', phase: 'browse', serves: ['projectCard', 'handSelect'], anchor: {type: 'always'}});
      collapseWorkspaceStack();
      expect(pruneOffStageDeadFrames(), 'the sitting\'s step is not the turn\'s').deep.eq([]);
      restoreWorkspaceStack();
      expect(workspaceStackState.frames.map((f) => f.kind), 'the same depth, the same decision').deep.eq(['parliament', 'hand']);
      resetWorkspaceStack();
      // The colony resolution the plate opened (`prompt` root), its discard's hand inside it.
      pushWorkspaceFrame({kind: 'colonies', subject: 'Pluto', stage: '', phase: 'committed', serves: ['colony', 'handSelect', 'colonyBonus'], anchor: {type: 'prompt', promptType: 'card'}});
      pushWorkspaceFrame({kind: 'hand', subject: '', stage: '', phase: 'browse', serves: ['projectCard', 'handSelect'], anchor: {type: 'always'}});
      collapseWorkspaceStack();
      expect(pruneOffStageDeadFrames(), 'the resolution\'s step is not the turn\'s').deep.eq([]);
      restoreWorkspaceStack();
      expect(workspaceStackState.frames.map((f) => f.kind)).deep.eq(['colonies', 'hand']);
      resetWorkspaceStack();
      // …while a ROOT of the turn still takes its whole chain with it (#180 / #191 — the card action and its colony step).
      pushWorkspaceFrame({kind: 'card-actions', subject: '', stage: '', phase: 'committed', serves: [], anchor: {type: 'always'}});
      pushWorkspaceFrame({kind: 'colonies', subject: '', stage: '', phase: 'configure', serves: ['colony'], anchor: {type: 'always'}});
      collapseWorkspaceStack();
      expect(pruneOffStageDeadFrames(), 'a root of the turn goes, and its step with it').deep.eq(['card-actions', 'colonies']);
    } finally {
      registerOffStageAnchorDead(undefined);
    }
  });

  /*
   * ADOPTION IS ONE VERB, AND IT IS A LOAN (L1 — CI's browser game 678 generation 17; the attack's regress «an adopted
   * look must not END as a prompt step»): the owning flow takes a standing frame for its question — phase, serves and
   * ANCHOR in one write — and at the flow's end hands back exactly what it took.
   */
  it('a look ADOPTED for a question lives on the question\'s anchor, and RELEASED is the same look again (kind, phase, serves, anchor)', () => {
    registerOffStageAnchorDead((anchor) => anchor.type === 'always');
    try {
      enterWorkspace('colonies');
      const look = {...workspaceStackState.frames[0], serves: [...workspaceStackState.frames[0].serves]};
      expect(adoptWorkspaceFrame('colonies', {phase: 'committed', serves: ['colony', 'handSelect', 'colonyBonus'], anchor: {type: 'prompt', promptType: 'card'}})).eq(true);
      expect(workspaceFrameOnLoan('colonies')).eq(true);
      expect(workspaceFramePushedByPrompt('colonies'), 'a lent look is never «brought by the prompt»').eq(false);
      expect(workspaceFrameAnchor('colonies'), 'the question\'s anchor, in the same write').deep.eq({type: 'prompt', promptType: 'card'});
      // …so the turn's rule reads the QUESTION's time: the park survives the viewer's pass.
      collapseWorkspaceStack();
      expect(pruneOffStageDeadFrames(), 'the question\'s frame is not the turn\'s').deep.eq([]);
      restoreWorkspaceStack();
      expect(workspaceFrameOnLoan('colonies'), 'the loan survives a park — the same frame').eq(true);
      expect(releaseAdoptedFrame('colonies')).eq(true);
      const back = workspaceStackState.frames[0];
      expect({kind: back.kind, phase: back.phase, serves: [...back.serves], anchor: back.anchor}, 'the same look')
        .deep.eq({kind: look.kind, phase: look.phase, serves: look.serves, anchor: look.anchor});
      expect(workspaceFrameOnLoan('colonies')).eq(false);
      expect(releaseAdoptedFrame('colonies'), 'nothing left to hand back').eq(false);
    } finally {
      registerOffStageAnchorDead(undefined);
    }
  });

  it('a frame already on the question\'s anchor lends nothing; a step that takes its own card\'s question for good (`lend: false`) lends nothing; a re-entry ends a loan', () => {
    pushWorkspaceFrame({kind: 'colonies', subject: 'Pluto', stage: '', phase: 'committed', serves: ['colony'], anchor: {type: 'prompt', promptType: 'card'}});
    adoptWorkspaceFrame('colonies', {phase: 'committed', serves: ['colony', 'handSelect'], anchor: {type: 'prompt', promptType: 'card'}});
    expect(workspaceFrameOnLoan('colonies'), 'the question\'s own frame').eq(false);
    expect(workspaceFramePushedByPrompt('colonies'), 'the prompt brought it — it goes with the prompt').eq(true);
    resetWorkspaceStack();
    pushWorkspaceFrame({kind: 'colonies', subject: '', stage: '', phase: 'configure', serves: ['colony'], anchor: {type: 'always'}});
    adoptWorkspaceFrame('colonies', {phase: 'committed', serves: ['colony'], anchor: {type: 'prompt', promptType: 'colony'}, lend: false});
    expect(workspaceFrameOnLoan('colonies')).eq(false);
    expect(workspaceFramePushedByPrompt('colonies'), 'a staged step re-asked ends as the prompt\'s step').eq(true);
    resetWorkspaceStack();
    enterWorkspace('colonies');
    adoptWorkspaceFrame('colonies', {phase: 'committed', serves: ['colony', 'handSelect'], anchor: {type: 'prompt', promptType: 'card'}});
    enterWorkspace('colonies');
    expect(workspaceFrameOnLoan('colonies'), 'a re-entry gives the frame a new purpose').eq(false);
  });

  /*
   * …AND THE SITTING's ADOPTION TAKES THE PHASE's ANCHOR (the box's 3038 · 3014 — B3 §8 ③): a Parliament the player
   * walked into from the wheel and the sitting then stood in is the PHASE's frame — every reader of the anchor judges it
   * so, whatever remover comes (a discard of the park at a new question, a board-home unwind of the arbiter's rung).
   */
  it('the sitting adopts the walked-in Parliament: parked, it survives a discard of the park; standing, it survives the board-home unwind', () => {
    registerOffStageAnchorDead((anchor) => anchor.type === 'always');
    try {
      enterWorkspace('parliament');
      adoptWorkspaceFrame('parliament', {phase: 'committed', serves: workspaceKindSpec('parliament').serves, anchor: SITTING, lend: false});
      collapseWorkspaceStack();
      discardWorkspacePark();
      expect(workspaceStackState.parked.map((f) => f.kind), 'a phase root is not the stale flow a new question discards').deep.eq(['parliament']);
      restoreWorkspaceStack();
      goBoardHome();
      expect(workspaceStackState.frames.map((f) => f.kind), 'a phase root survives the board-home unwind').deep.eq(['parliament']);
    } finally {
      registerOffStageAnchorDead(undefined);
    }
  });

  /*
   * THE QUESTION's OWN SURFACE (L3 b — the restore's level door reads it): for every kind a workspace DECLARES, inside
   * every host that can host a step, «the surface is absent» until a frame of the declaring kind stands — and a host that
   * only EARNED the kind (the colonies hosting a resolution's discard) is not its surface. Built from the registry: a new
   * host or a new declared kind is a row of its own.
   */
  it('the question\'s own surface: absent in every host until a frame that DECLARES its kind stands — an earned serve is never a surface', () => {
    const declared = new Map<TaskKind, Array<WorkspaceFrameKind>>();
    for (const home of WORKSPACE_FRAME_KINDS) {
      for (const kind of workspaceKindSpec(home).serves) {
        declared.set(kind, [...(declared.get(kind) ?? []), home]);
      }
    }
    const hosts = WORKSPACE_FRAME_KINDS.filter((kind) => workspaceKindSpec(kind).hosts !== undefined);
    expect(hosts.length, 'the hosts are read').to.be.greaterThan(3);
    expect(declared.get('handSelect'), 'the hand declares a pick from the hand').deep.eq(['hand']);
    const wrong: Array<string> = [];
    for (const host of hosts) {
      for (const [kind, homes] of declared) {
        if (homes.includes(host)) {
          continue;
        }
        resetWorkspaceStack();
        pushWorkspaceFrame({kind: host, subject: '', stage: '', phase: 'committed', serves: [...workspaceKindSpec(host).serves, kind], anchor: {type: 'always'}});
        if (!questionSurfaceAbsent(kind)) {
          wrong.push(`${host} earning ${kind} counted as its surface`);
        }
        const step = homes[0];
        pushWorkspaceFrame({kind: step, subject: '', stage: '', phase: 'browse', serves: [...workspaceKindSpec(step).serves], anchor: {type: 'always'}});
        if (questionSurfaceAbsent(kind)) {
          wrong.push(`${host} ⊃ ${step}: the step stands, the surface is still «absent» for ${kind}`);
        }
      }
    }
    resetWorkspaceStack();
    expect(questionSurfaceAbsent('colonyBonus'), 'a kind no workspace declares is never «absent»').to.equal(false);
    expect(wrong).deep.eq([]);
  });

  it('a LIVE frame of a phase that is over is named (the shell\'s backstop and the liveness arbiter read it); a flow\'s anchor is never judged', () => {
    enterWorkspace('parliament', {anchor: SITTING});
    expect(deadLiveFrames()).deep.eq([]);
    over.add('parliament');
    expect(deadLiveFrames()).deep.eq(['parliament']);
    resetWorkspaceStack();
    enterWorkspace('parliament', {anchor: {type: 'always'}}); // the player walked in on their own
    expect(deadLiveFrames(), 'not the sitting\'s frame').deep.eq([]);
  });
});

