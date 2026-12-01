/*
 * A QUESTION IS AN ORPHAN WHEN NO SCREEN CAN ANSWER IT — by its kind AND its mode.
 *
 * `reopenOrphanQuestion` (the supervisor; the start's cure and the liveness recoveries call it) brings back the surface
 * of a live question through the router's one door, and says what serves it now. It looked for a serving frame by the
 * kind alone. Two workspaces serve the kind `projectCard`: the hand plays a card, the Standard Projects choose a
 * project. So the hand passed for the home of a standard project, and the door was never opened.
 *
 * The door of the fake does what the router's does: it stands the frame that answers the question. A GENERIC one is
 * the task host's, no workspace's: the router's door closes the layers for it and opens nothing. So a frame of its
 * kind that stands leaves it alone, as it always did.
 */
import {expect} from 'chai';
import {effectScope, EffectScope} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {createSupervisorController, SupervisorPort} from '@/client/console/supervisor/supervisorController';
import {ConsoleTask, taskFor} from '@/client/console/consoleTaskRouter';
import {takeUpQuestion} from '@/client/console/setAside';
import {pushWorkspaceFrame, resetWorkspaceStack, workspaceKindSpec, WorkspaceFrameKind} from '@/client/console/consoleWorkspaceStack';
import {PlayerViewModel} from '@/common/models/PlayerModel';

type Mode = 'playFromHand' | 'standardProject';
type AnyMode = Mode | 'generic';

const HOME: Readonly<Record<Mode, WorkspaceFrameKind>> = {playFromHand: 'hand', standardProject: 'standard-projects'};

/** A `projectCard` of that mode: its card is in the hand, or is a standard project, or is neither. */
function viewOf(mode: AnyMode): PlayerViewModel {
  const name = mode === 'standardProject' ? CardName.ASTEROID_STANDARD_PROJECT : CardName.ALGAE;
  return {
    cardsInHand: mode === 'playFromHand' ? [{name}] : [],
    preludeCardsInHand: [],
    ceoCardsInHand: [],
    thisPlayer: {selfReplicatingRobotsCards: [], tableau: []},
    waitingFor: {type: 'projectCard', title: '', buttonLabel: '', cards: [{name}]},
  } as unknown as PlayerViewModel;
}

function stand(kind: WorkspaceFrameKind): void {
  pushWorkspaceFrame({kind, subject: '', stage: '', phase: 'browse', serves: [...workspaceKindSpec(kind).serves], anchor: {type: 'always'}});
}

describe('a question no screen can answer is an orphan', () => {
  let es: EffectScope;
  let opened: Array<ConsoleTask>;

  beforeEach(() => {
    resetWorkspaceStack();
    takeUpQuestion('question-changed');
    opened = [];
    es = effectScope();
  });
  afterEach(() => {
    es.stop();
    resetWorkspaceStack();
  });

  function reopen(mode: AnyMode): string {
    const playerView = viewOf(mode);
    expect(taskFor(playerView), 'the fixture asks this question').to.deep.equal({kind: 'projectCard', mode});
    const controller = es.run(() => createSupervisorController({
      playerView,
      taskHeldForWorkspace: false,
      openShellTaskSurface: (task: ConsoleTask) => {
        opened.push(task);
        if (mode !== 'generic') {
          stand(HOME[mode]);
        }
      },
    } as unknown as SupervisorPort))!;
    return controller.reopenOrphanQuestion();
  }

  const OTHER: Readonly<Record<Mode, WorkspaceFrameKind>> = {playFromHand: 'standard-projects', standardProject: 'hand'};
  for (const mode of ['standardProject', 'playFromHand'] as const) {
    it(`${mode}: the other screen stands — the question gets its own, and the answer names it`, () => {
      stand(OTHER[mode]);
      const said = reopen(mode);
      expect(opened, 'the router\'s door is asked once').to.deep.equal([{kind: 'projectCard', mode}]);
      expect(said).to.equal(`reopened the «projectCard» question in «${HOME[mode]}»`);
    });

    it(`${mode}: its own screen stands — nothing is opened`, () => {
      stand(HOME[mode]);
      expect(reopen(mode)).to.equal('');
      expect(opened).to.deep.equal([]);
    });

    it(`${mode}: nothing stands — opened, as before`, () => {
      expect(reopen(mode)).to.equal(`reopened the «projectCard» question in «${HOME[mode]}»`);
      expect(opened).to.have.length(1);
    });
  }

  for (const kind of ['hand', 'standard-projects'] as const) {
    it(`generic: ${kind} stands — left alone (the door would close it and open nothing)`, () => {
      stand(kind);
      expect(reopen('generic')).to.equal('');
      expect(opened).to.deep.equal([]);
    });
  }

  it('generic: nothing stands — the door is asked, and nothing is claimed', () => {
    expect(reopen('generic')).to.equal('');
    expect(opened).to.have.length(1);
  });
});
