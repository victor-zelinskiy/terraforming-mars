import {expect} from 'chai';
import {Phase} from '@/common/Phase';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {
  collapseWorkspaceStack, enterWorkspace, parkedChainQuestion, registerFrameAnchorDead, resetWorkspaceStack, resumeStackFromBoard,
  setWorkspaceFramePhase, stackYieldedToBoard, workspaceHostForStep, workspaceLookBesideYieldedFlow, workspaceStackCollapsed, workspaceStackState, yieldedStackHosts, yieldedStackServes, yieldStackToBoard,
} from '@/client/console/consoleWorkspaceStack';
import {createRouterController, RouterPort} from '@/client/console/shell/routerController';
import {createWorkspaceController, WorkspacePort} from '@/client/console/shell/workspaceController';
import {questionSetAside} from '@/client/console/setAside';
import {ConsoleTask, taskFor} from '@/client/console/consoleTaskRouter';

/*
 * THE FLOW IS ASIDE FOR THE BOARD, AND ITS QUESTION STANDS (#399 — the bottle's game ap0:244013, replayed with the stack's
 * own trail). The sitting stepped aside for its winner's tile, and asked its next step. Two things the player could do in
 * that gap lost the way to it:
 *  · a LOOK opened over the board («Колонии» from the wheel) was minimized by B as if it were the question's own chain —
 *    «took the way back to the question still asked: colonies», said when the sitting's own park replaced it;
 *  · a step of that flow (a colony, a hand pick) whose door opened meanwhile stood as a root of its own beside the host it
 *    belongs to, and the host's return replaces the live stack.
 *
 * Real modules — the stack, the set-aside record, the router's and the workspace's own doors over stub ports.
 */
const COLONY = {kind: 'colony'} as unknown as ConsoleTask;

function view(): PlayerViewModel {
  return {game: {generation: 5, phase: Phase.PARLIAMENT, parliament: {}}, thisPlayer: {color: 'red'}} as unknown as PlayerViewModel;
}

describe('a question whose host is aside for the board waits for it (#399)', () => {
  let opened: Array<string | undefined>;
  const realLog = console.log;

  /** The shell's door to a section's question; the colonies' own door says where it would open them. */
  const door = () => createRouterController({
    playerView: view(),
    openColoniesForPrompt: () => opened.push(workspaceHostForStep() ?? 'a screen of its own'),
  } as unknown as RouterPort);

  beforeEach(() => {
    opened = [];
    console.log = () => undefined;
    resetWorkspaceStack();
  });
  afterEach(() => {
    registerFrameAnchorDead(undefined);
    resetWorkspaceStack();
    console.log = realLog;
  });

  function sittingAside(): void {
    enterWorkspace('parliament', {anchor: {type: 'phase', phase: Phase.PARLIAMENT}});
    setWorkspaceFramePhase('parliament', 'committed');
    expect(yieldStackToBoard(), 'the winner\'s tile takes the board').is.true;
    expect(workspaceHostForStep(), 'nothing on the live stack').is.undefined;
  }

  it('the colonies do not open beside the sitting — they open inside it when it is back', () => {
    sittingAside();
    door().openShellTaskSurface(COLONY);
    expect(opened, 'the host is on its way back').deep.eq([]);
    expect(yieldedStackServes('colony'), 'and the question has an owner meanwhile — nobody is stranded').is.true;
    expect(resumeStackFromBoard()).is.true;
    door().openShellTaskSurface(COLONY);
    expect(opened).deep.eq(['parliament']);
  });

  it('a sitting whose phase is over holds nothing: the question opens at once, as a screen of its own', () => {
    sittingAside();
    registerFrameAnchorDead((anchor) => anchor.type === 'phase');
    expect(yieldedStackHosts('colony')).is.false;
    door().openShellTaskSurface(COLONY);
    expect(opened).deep.eq(['a screen of its own']);
  });

  it('a browse that hosts nothing of its own does not hold the question either', () => {
    enterWorkspace('colonies');
    if (yieldStackToBoard()) {
      expect(yieldedStackHosts('handSelect'), 'a browse has no flow for a step to belong to').is.false;
    }
    expect(yieldedStackHosts('payment' as never), 'nor a question that is no step').is.false;
  });

  describe('a look beside it', () => {
    const asksTheSitting = (): PlayerViewModel => ({
      game: {generation: 5, phase: Phase.PARLIAMENT, parliament: {}},
      thisPlayer: {color: 'red'},
      waitingFor: {type: 'option', title: 'x', buttonLabel: 'x', parliamentPhasePrompt: {stage: 'assembly'}},
    }) as unknown as PlayerViewModel;
    const workspace = () => createWorkspaceController({
      playerView: asksTheSitting(), finishedOverFreeTurn: () => false, finishedUnderAnotherQuestion: () => false, frameAnchorIsDead: () => false,
    } as unknown as WorkspacePort);

    it('B closes it: nothing is set aside, and the sitting comes back as it was', () => {
      expect(taskFor(asksTheSitting())?.kind).eq('parliamentPhase');
      sittingAside();
      enterWorkspace('colonies');
      expect(workspaceLookBesideYieldedFlow('parliamentPhase')).is.true;
      workspace().collapseWorkspace();
      expect(workspaceStackState.frames, 'the board').has.length(0);
      expect(workspaceStackCollapsed(), 'no park of a look').is.false;
      expect(questionSetAside(), 'and no decision «set aside»').is.false;
      expect(resumeStackFromBoard()).is.true;
      expect(workspaceStackState.frames.map((frame) => frame.kind)).deep.eq(['parliament']);
    });

    it('a flow of its own past the commit is no look, and neither is the same screen with nobody aside', () => {
      enterWorkspace('colonies');
      expect(workspaceLookBesideYieldedFlow('parliamentPhase'), 'nothing is aside').is.false;
      resetWorkspaceStack();
      sittingAside();
      enterWorkspace('colonies');
      setWorkspaceFramePhase('colonies', 'committed');
      expect(workspaceLookBesideYieldedFlow('parliamentPhase'), 'committed').is.false;
    });
  });

  it('with the question inside its host, one park carries both', () => {
    sittingAside();
    resumeStackFromBoard();
    expect(stackYieldedToBoard()).is.false;
    collapseWorkspaceStack();
    expect(workspaceStackState.parked.map((frame) => frame.kind)).deep.eq(['parliament']);
    expect(parkedChainQuestion(), 'no question known to this stub').eq('');
  });
});
