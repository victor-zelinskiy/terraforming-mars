/*
 * «RESULT DETACHED» HAS TWO SEAMS — the reveal overlay's, and the one every host shares (#280).
 *
 * The take of a card ends a workspace's outcome claim: the result detaches, the claim is released, the workspace folds.
 * The reveal overlay hosted in the PARLIAMENT («ПРИЁМКА») is nobody's workspace outcome, and its latch
 * (`revealParliamentLatch`) says the overlay last stood there. That latch was read on the seam EVERY host shares
 * (`outcomeController.onWorkspaceResultDetached`) — so after one card was taken in the Parliament, the task host's
 * purchase stage (Business Network, Inventors' Guild: «buy or discard the top card») released nothing: the card-actions
 * claim stood `presenting`, the bar read «БЕРЁМ КАРТЫ ИЗ КОЛОДЫ…», and only the arbiter's net ended it (a real campaign
 * game, 2026-12-06 — `liveness/stall/unserved/actionmenu/card-actions:browse/status`). The latch is the overlay's word,
 * said at the overlay's own seam (`revealController.onRevealResultDetached`).
 */
import {expect} from 'chai';
import {effectScope, EffectScope} from 'vue';
import {createOutcomeController, OutcomePort} from '@/client/console/shell/outcomeController';
import {createRevealController, RevealPort} from '@/client/console/shell/revealController';
import {claimWorkspaceOutcome, resetWorkspaceOutcome, workspaceOutcomeClaimed, workspaceOutcomeState} from '@/client/console/consoleWorkspaceOutcome';
import {resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {PlayerViewModel} from '@/common/models/PlayerModel';

const VIEW = {
  thisPlayer: {tableau: [], selfReplicatingRobotsCards: []},
  cardsInHand: [],
  preludeCardsInHand: [],
  ceoCardsInHand: [],
  waitingFor: undefined,
} as unknown as PlayerViewModel;

describe('«result detached» — the overlay\'s seam and the one every host shares (#280)', () => {
  let es: EffectScope;

  beforeEach(() => {
    resetWorkspaceStack();
    resetWorkspaceOutcome();
    es = effectScope();
  });
  afterEach(() => {
    es.stop();
    resetWorkspaceOutcome();
    resetWorkspaceStack();
  });

  /** The shared seam over a shell whose Parliament once hosted a draw (the latch up), nothing else owed. */
  function sharedSeam(latch: boolean) {
    const port = {
      playerView: VIEW,
      revealParliamentLatch: latch,
      colonyResolutionLive: false,
      ledgerPayoutClaimed: false,
      playEffectOwed: false,
      partyDiscardStepOwed: false,
      lastLivenessAccepting: true,
    } as unknown as OutcomePort;
    return es.run(() => createOutcomeController(port))!;
  }

  it('the task host\'s purchase ends the card-actions claim even after the Parliament hosted a draw', () => {
    claimWorkspaceOutcome('card-actions', 'Business Network', ['draw'], 0, 1);
    expect(workspaceOutcomeClaimed(), 'the premise: Business Network\'s draw holds the outcome').to.equal(true);
    expect(workspaceOutcomeState.host).to.equal('card-actions');
    sharedSeam(true).onWorkspaceResultDetached();
    expect(workspaceOutcomeClaimed(), 'the purchase\'s take released the claim — the latch is no word of this seam').to.equal(false);
  });

  it('the overlay\'s own seam: a take the Parliament hosted releases nothing; any other goes to the shared seam', () => {
    let shared = 0;
    const port = (latch: boolean) => ({
      playerView: VIEW,
      revealParliamentLatch: latch,
      onWorkspaceResultDetached: () => {
        shared++;
      },
    } as unknown as RevealPort);
    es.run(() => createRevealController(port(true)))!.onRevealResultDetached();
    expect(shared, 'the Parliament\'s «ПРИЁМКА»: nobody\'s workspace outcome').to.equal(0);
    es.run(() => createRevealController(port(false)))!.onRevealResultDetached();
    expect(shared, 'the overlay in a workspace: the shared seam answers').to.equal(1);
  });
});
