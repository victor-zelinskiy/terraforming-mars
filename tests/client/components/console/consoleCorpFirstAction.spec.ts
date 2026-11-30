import {expect} from 'chai';
import {taskFor, SHELL_SECTION_KINDS, NATIVE_KINDS, taskServedByHost, corpFirstActionInStartFlow, firstActionPassedOver} from '@/client/console/consoleTaskRouter';
import {runLeakDetection, leakDetectorState, stopConsoleLeakDetector} from '@/client/console/consoleLeakDetector';
import {beginAnimationHold, expireActiveAnimationHolds, isAnimationHoldActive, resetAnimationHoldsForTest} from '@/client/components/presentation/animationHold';
import {setMandatoryGateHeld, resetMandatoryGate} from '@/client/console/consoleMandatoryGate';
import {resetGovScaleFocus} from '@/client/console/consoleGovScaleFocus';
import {resetConsoleHandPick} from '@/client/console/consoleHandPick';
import {resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {Phase} from '@/common/Phase';
import {PlayerViewModel} from '@/common/models/PlayerModel';

/**
 * The corporation's MANDATORY FIRST ACTION has TWO serving surfaces that never
 * compete:
 *  · inside the START FLOW (`corpFirstActionInStartFlow` — generation 1, zero
 *    actions taken) it is the Game Start Workspace's own final conditional
 *    stage «ПЕРВОЕ ДЕЙСТВИЕ» — the confirm modal must never appear there;
 *  · outside it (a mid-game merger chain acquiring a corp that still owes its
 *    opening move) the dedicated confirm modal remains the serving surface.
 * The prompt arrives as an OrOptions with NO title of its own — so it MUST be
 * routed by its structural marker; the untitled prompt is exactly what used to
 * fall through to the honest stranded guard.
 */
function corpActionView(opts: {generation: number}): PlayerViewModel {
  return {
    id: 'p1',
    cardsInHand: [],
    game: {generation: opts.generation, phase: Phase.ACTION},
    thisPlayer: {
      color: 'red',
      tableau: [{name: 'Tharsis Republic'}],
      selfReplicatingRobotsCards: [],
    },
    pendingInitialActions: ['Tharsis Republic'],
    waitingFor: {
      type: 'or',
      // The REAL prompt carries no title (Player.takeAction builds a bare
      // OrOptions) — the client renders «Select one option» for it.
      title: '',
      options: [],
      startGamePrompt: {kind: 'corporationInitialAction'},
    },
  } as unknown as PlayerViewModel;
}

/** The START-FLOW shape: generation 1 — the start of the game. */
const startFlowView = () => corpActionView({generation: 1});
/** The MID-GAME shape: a merger chain long past the start. */
const midGameView = () => corpActionView({generation: 3});

describe('corporation first action (console routing)', () => {
  // EVERY foreground claim the detector consults is BUNDLE-SHARED module state in
  // mochapack, and «this prompt has NO serving surface» is only a fact once none of
  // them is up — so this spec ESTABLISHES that, it does not assume it. Clearing two
  // of them was not enough: a sibling's cinematic that is still running when this
  // block starts makes `runLeakDetection` return at its first early exit, and all
  // four stranded assertions read `undefined` (seen only on a loaded machine, where
  // a release timer lands a spec file late — exactly the order-dependent verdict
  // bundleSetup.ts exists to forbid).
  //
  // `resetAnimationHoldsForTest` drops MANUAL holds only — a SUPPLIER mirrors its
  // flow's own state, so each flow is reset by name first and `expireActiveAnimationHolds`
  // then neutralises anything left true that this spec has no handle on. The afterEach
  // reset clears that expiry again, so nothing of it reaches a sibling.
  function clearForegroundClaims(): void {
    resetGovScaleFocus();
    resetConsoleHandPick();
    resetWorkspaceStack();
    stopConsoleLeakDetector(); // the deferred + space-placement mirrors
    // `held` is a SHELL-OWNED mirror that `resetMandatoryGate` deliberately leaves
    // alone (only the shell's own unmount clears it) — so it has to be cleared by
    // name. Calling the reset alone, as this spec used to, cleared the two beat keys
    // and left the one flag the detector actually reads: any sibling that mounted the
    // shell with a held beat silenced every stranded assertion below.
    setMandatoryGateHeld(false);
    resetMandatoryGate();
    resetAnimationHoldsForTest();
  }
  beforeEach(() => {
    clearForegroundClaims();
    // …and whatever is still true with no handle here. The expiry lives only for
    // this test — the afterEach reset clears it before the next spec runs.
    expireActiveAnimationHolds();
  });
  afterEach(clearForegroundClaims);

  it('routes the untitled corp-action OrOptions by its structural marker, never the host', () => {
    const view = startFlowView();
    const task = taskFor(view);
    expect(task?.kind).to.eq('corpFirstAction');
    expect(NATIVE_KINDS.has('corpFirstAction')).to.be.true;
    expect(SHELL_SECTION_KINDS.has('corpFirstAction'), 'the mid-game modal path stays a shell section').to.be.true;
    expect(taskServedByHost(view)).to.eq(undefined);
  });

  it('the START FLOW discriminator is domain state: generation 1 IS the start of the game', () => {
    expect(corpFirstActionInStartFlow(startFlowView()), 'gen 1 → the start workspace stage').to.be.true;
    expect(corpFirstActionInStartFlow(midGameView()), 'mid-game merger chain → the confirm modal').to.be.false;
    // Deliberately NOT actions-counted: this fork counts the deferred corp
    // play and every prelude as taken actions, so the counter is already
    // past zero when the first-action prompt stands (the live-game finding).
    expect(corpFirstActionInStartFlow(corpActionView({generation: 2}))).to.be.false;
  });

  it('a seat that PASSED over its first action has left the opening — even in generation 1 (CI autopilot, game 333)', () => {
    const passed = startFlowView();
    (passed.game as unknown as {passedPlayers: Array<string>}).passedPlayers = ['red'];
    expect(corpFirstActionInStartFlow(passed), "the first action is the next generation's menu now, never the opening's stage").to.be.false;
    const other = startFlowView();
    (other.game as unknown as {passedPlayers: Array<string>}).passedPlayers = ['blue'];
    expect(corpFirstActionInStartFlow(other), "another seat's pass is not this one's").to.be.true;
  });

  // The server clears the passes when the action phase ends, and generation 1 goes on to its sitting: the same seat read
  // as still in its opening, and the start's frame stood up again under the sitting (`console-parliament-water` on CI).
  it('…and the opening does not come back when the server clears the passes: generation 1 past its turns is not it', () => {
    const at = (phase: Phase, act?: object): boolean => {
      const view = startFlowView();
      Object.assign(view.game, {phase, passedPlayers: [], worldGovernmentAct: act});
      return corpFirstActionInStartFlow(view);
    };
    const inOpening = [Phase.INITIALDRAFTING, Phase.RESEARCH, Phase.DRAFTING, Phase.PRELUDES, Phase.CEOS, Phase.ACTION];
    for (const phase of Object.values(Phase)) {
      expect(at(phase), phase).to.equal(inOpening.includes(phase));
    }
    expect(at(Phase.SOLAR, {player: 'red'}), 'a SOLAR borrowed in the middle of an action').to.be.true;
  });

  // What says «this seat passed over its first action» once the list of passes is cleared — the ledger. A first action
  // taken where this page could not see it has drained it, and that stays news.
  it('a first action still owed once the opening is over was PASSED OVER — with the pass on the list, or cleared off it', () => {
    const passedOver = (game: object, owed: Array<string>): boolean => {
      const view = startFlowView();
      Object.assign(view.game, game);
      Object.assign(view, {pendingInitialActions: owed});
      return firstActionPassedOver(view);
    };
    const owed = ['Tharsis Republic'];
    expect(passedOver({phase: Phase.ACTION}, owed), 'the opening: the seat may still take it').to.be.false;
    expect(passedOver({phase: Phase.ACTION, passedPlayers: ['red']}, owed), 'passed, and the list says so').to.be.true;
    expect(passedOver({phase: Phase.PARLIAMENT, passedPlayers: []}, owed), 'the turns are over, the list is cleared').to.be.true;
    expect(passedOver({phase: Phase.ACTION, generation: 2, passedPlayers: []}, owed), 'a later generation').to.be.true;
    expect(passedOver({phase: Phase.ACTION, generation: 2, passedPlayers: []}, []), 'taken elsewhere: the ledger is drained').to.be.false;
    expect(passedOver({phase: Phase.PARLIAMENT, passedPlayers: []}, []), '…before the generation turns, too').to.be.false;
  });

  it('inside the start flow the GAME START WORKSPACE is the serving surface (never the modal)', () => {
    const view = startFlowView();
    document.body.innerHTML = '';
    runLeakDetection(view);
    runLeakDetection(view); // the guard is debounced by 2 consecutive passes
    expect(leakDetectorState.stranded?.taskKind).to.eq('corpFirstAction');

    // The start workspace on screen IS the surface — the registry row
    // (`WORKSPACE_KINDS.start.serves` includes 'corpFirstAction') derives it;
    // no modal is required anywhere in the start flow. But a MOUNTED scene is
    // not a serving one (PL-1112): it counts only while it answers a surface —
    // here its first-action stage. An EMPTY scene over the question stays
    // stranded (the owner's field hang of 2026-10-28).
    const scene = document.createElement('div');
    scene.className = 'con-start';
    scene.setAttribute('data-start-serves', 'none');
    scene.getClientRects = () => ([{}] as unknown as DOMRectList);
    document.body.appendChild(scene);
    runLeakDetection(view);
    runLeakDetection(view);
    expect(leakDetectorState.stranded?.taskKind, 'an empty start scene serves nothing').to.eq('corpFirstAction');
    scene.setAttribute('data-start-serves', 'stage');
    runLeakDetection(view);
    expect(leakDetectorState.stranded).to.eq(undefined);
    document.body.innerHTML = '';
  });

  it('mid-game (merger chain) the dedicated confirm modal is the serving surface', () => {
    const view = midGameView();
    document.body.innerHTML = '';
    runLeakDetection(view);
    runLeakDetection(view);
    expect(leakDetectorState.stranded?.taskKind).to.eq('corpFirstAction');

    const modal = document.createElement('div');
    modal.className = 'con-composer con-composer--corpfirst';
    modal.getClientRects = () => ([{}] as unknown as DOMRectList);
    document.body.appendChild(modal);
    runLeakDetection(view);
    expect(leakDetectorState.stranded).to.eq(undefined);
    document.body.innerHTML = '';
  });

  it('does NOT strand the corp-action prompt while a critical animation owns the foreground', () => {
    const view = midGameView();
    // No serving surface on screen — but a 'notification-only' hold is laying
    // cards into the dock. The confirm is deliberately withheld until it
    // settles, so the prompt is legitimately held BEHIND the beat.
    document.body.innerHTML = '';
    const hold = beginAnimationHold('test-corp-intake', {scope: 'notification-only'});
    expect(isAnimationHoldActive()).to.be.true;
    runLeakDetection(view);
    runLeakDetection(view); // even past the 2-pass debounce
    expect(leakDetectorState.stranded).to.eq(undefined);

    // Once the beat settles and there is STILL no serving surface, the honest
    // guard returns (the ceiling-bounded hold can never hide a real strand).
    hold.release();
    expect(isAnimationHoldActive()).to.be.false;
    runLeakDetection(view);
    runLeakDetection(view);
    expect(leakDetectorState.stranded?.taskKind).to.eq('corpFirstAction');

    resetAnimationHoldsForTest();
    document.body.innerHTML = '';
  });

  it('does NOT strand the corp-action prompt while the mandatory gate holds it announced', () => {
    const view = midGameView();
    // The gate holds the mid-game corp first action CLOSED — it is announced
    // (the plate + the chip status) and opens only on the player's press. With
    // no surface rendered the prompt is legitimately served by the
    // announcement, never stranded. (Inside the START FLOW there is no beat at
    // all — the workspace stage is the presentation.)
    document.body.innerHTML = '';
    setMandatoryGateHeld(true);
    runLeakDetection(view);
    runLeakDetection(view); // past the 2-pass debounce
    expect(leakDetectorState.stranded).to.eq(undefined);

    // Once the player opens it (gate released) and there is STILL no surface,
    // the honest guard returns.
    setMandatoryGateHeld(false);
    runLeakDetection(view);
    runLeakDetection(view);
    expect(leakDetectorState.stranded?.taskKind).to.eq('corpFirstAction');

    resetMandatoryGate();
    document.body.innerHTML = '';
  });
});
