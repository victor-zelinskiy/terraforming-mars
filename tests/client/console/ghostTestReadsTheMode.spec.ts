/*
 * THE FORCED TEARDOWN SPARES THE SCREEN THAT CAN ANSWER — by the question's kind AND its mode.
 *
 * `stuckWorkspaceIsGhost` (the supervisor) refuses to tear down a frame that serves the live question on a screen that
 * takes input (`outcomeController.frameServesLiveQuestion`). Two workspaces serve the kind `projectCard`: the hand
 * plays a card, the Standard Projects choose a project. Read by the kind alone, the first of them on the stack was
 * «the one that serves it», whatever was asked. So the other, the only one that could answer, had no protection, and
 * the one that could not answer kept it. A GENERIC one is the task host's: no workspace answers it, so it protects none.
 *
 * Each case stands both frames, in both orders, and asks the controller's own predicate.
 */
import {expect} from 'chai';
import {effectScope, EffectScope} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {createOutcomeController, OutcomePort} from '@/client/console/shell/outcomeController';
import {taskFor} from '@/client/console/consoleTaskRouter';
import {pushWorkspaceFrame, resetWorkspaceStack, workspaceKindSpec, WorkspaceFrameKind} from '@/client/console/consoleWorkspaceStack';
import {PlayerViewModel} from '@/common/models/PlayerModel';

type Mode = 'playFromHand' | 'standardProject' | 'generic';

/** A view whose question is a `projectCard` of that mode: its card is in the hand, or is a standard project, or neither. */
function viewOf(mode: Mode): PlayerViewModel {
  const name = mode === 'standardProject' ? CardName.ASTEROID_STANDARD_PROJECT : CardName.ALGAE;
  return {
    cardsInHand: mode === 'playFromHand' ? [{name}] : [],
    preludeCardsInHand: [],
    ceoCardsInHand: [],
    thisPlayer: {selfReplicatingRobotsCards: [], tableau: []},
    waitingFor: {type: 'projectCard', title: '', buttonLabel: '', cards: [{name}]},
  } as unknown as PlayerViewModel;
}

describe('the forced teardown spares the screen that can answer the question', () => {
  let es: EffectScope;

  beforeEach(() => {
    resetWorkspaceStack();
    es = effectScope();
  });
  afterEach(() => {
    es.stop();
    resetWorkspaceStack();
  });

  /** Which of the two frames the controller's predicate protects, with both on the stack in that order. */
  function protectedBy(mode: Mode, order: ReadonlyArray<WorkspaceFrameKind>): Array<WorkspaceFrameKind> {
    for (const kind of order) {
      pushWorkspaceFrame({kind, subject: '', stage: '', phase: 'browse', serves: [...workspaceKindSpec(kind).serves],
        anchor: {type: 'always'}});
    }
    const playerView = viewOf(mode);
    expect(taskFor(playerView), 'the fixture asks this question').to.deep.equal({kind: 'projectCard', mode});
    const controller = es.run(() => createOutcomeController({playerView, lastLivenessAccepting: true} as unknown as OutcomePort))!;
    return order.filter((kind) => controller.frameServesLiveQuestion(kind));
  }

  const ORDERS: ReadonlyArray<ReadonlyArray<WorkspaceFrameKind>> = [['hand', 'standard-projects'], ['standard-projects', 'hand']];
  for (const order of ORDERS) {
    it(`${order.join(' under ')}: a standard project is the Standard Projects' to answer`, () => {
      expect(protectedBy('standardProject', order)).to.deep.equal(['standard-projects']);
    });

    it(`${order.join(' under ')}: a card from the hand is the hand's to answer`, () => {
      expect(protectedBy('playFromHand', order)).to.deep.equal(['hand']);
    });

    it(`${order.join(' under ')}: a generic question is neither's to answer`, () => {
      expect(protectedBy('generic', order)).to.deep.equal([]);
    });
  }
});
