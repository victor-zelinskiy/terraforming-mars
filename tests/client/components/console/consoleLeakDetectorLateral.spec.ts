import {expect} from 'chai';
import {runLeakDetection, leakDetectorState, stopConsoleLeakDetector} from '@/client/console/consoleLeakDetector';
import {expireActiveAnimationHolds, resetAnimationHoldsForTest} from '@/client/components/presentation/animationHold';
import {setMandatoryGateHeld, resetMandatoryGate} from '@/client/console/consoleMandatoryGate';
import {resetGovScaleFocus} from '@/client/console/consoleGovScaleFocus';
import {resetConsoleHandPick} from '@/client/console/consoleHandPick';
import {popWorkspaceFrame, pushWorkspaceFrame, resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {PlayerViewModel} from '@/common/models/PlayerModel';

/**
 * THE PLAYER's OWN LATERAL LOOK HOLDS THE QUESTION (FREEZE ZERO — #214, the bottle's autopilot game 806): the opening's
 * corporation placed its city next to an Ares hazard, the board asked «which production to lose» — and the player had
 * already opened the quick wheel's «Колонии» OVER the start (a reversible overlay: `browse`, B closes it). The board's
 * production-loss surface does not paint under the Colonies, and the leak detector filed `stranded-prompt/distribute`
 * three passes later; one B later the surface stood with its «A −1». The question was one press away the whole time,
 * by the router's own rule (`workspaceLateralBackTarget` — «a lateral screen over the flow that asks: B is ONE level»).
 * The law: a lateral overlay over the question's home is the player's look — held, never stranded; the moment it
 * closes, a surface that still does not stand IS stranded.
 */
function productionLossView(): PlayerViewModel {
  return {
    id: 'p1',
    cardsInHand: [],
    game: {generation: 1},
    thisPlayer: {color: 'red', tableau: [], selfReplicatingRobotsCards: []},
    waitingFor: {type: 'productionToLose', title: 'Choose 1 unit(s) of production to lose', options: []},
  } as unknown as PlayerViewModel;
}

describe('the leak detector — a lateral look over the question\'s home', () => {
  function clearForegroundClaims(): void {
    resetGovScaleFocus();
    resetConsoleHandPick();
    resetWorkspaceStack();
    stopConsoleLeakDetector();
    setMandatoryGateHeld(false);
    resetMandatoryGate();
    resetAnimationHoldsForTest();
  }
  beforeEach(() => {
    clearForegroundClaims();
    expireActiveAnimationHolds();
    document.body.innerHTML = '';
  });
  afterEach(clearForegroundClaims);

  const home = () => pushWorkspaceFrame({kind: 'hand', subject: '', stage: '', phase: 'browse', serves: [], anchor: {type: 'always'}});
  const lateral = () => pushWorkspaceFrame({kind: 'colonies', subject: '', stage: '', phase: 'browse', serves: ['colony'], anchor: {type: 'always'}, overlay: true});

  it('no surface and no look: the question IS stranded (the control)', () => {
    home();
    const view = productionLossView();
    runLeakDetection(view);
    runLeakDetection(view);
    expect(leakDetectorState.stranded?.taskKind).to.eq('distribute');
  });

  it('the player\'s lateral Colonies over it: held by their look — and stranded again the moment B closes it with no surface', () => {
    home();
    lateral();
    const view = productionLossView();
    runLeakDetection(view);
    runLeakDetection(view);
    runLeakDetection(view);
    expect(leakDetectorState.stranded, 'one B from the question — the player\'s own look').to.eq(undefined);
    popWorkspaceFrame();
    runLeakDetection(view);
    runLeakDetection(view);
    expect(leakDetectorState.stranded?.taskKind, 'back on the home, nothing serves: a strand').to.eq('distribute');
  });

  it('a lateral screen that serves the question itself is no excuse for not serving it', () => {
    home();
    pushWorkspaceFrame({kind: 'colonies', subject: '', stage: '', phase: 'browse', serves: ['distribute'], anchor: {type: 'always'}, overlay: true});
    const view = productionLossView();
    runLeakDetection(view);
    runLeakDetection(view);
    expect(leakDetectorState.stranded?.taskKind).to.eq('distribute');
  });
});
