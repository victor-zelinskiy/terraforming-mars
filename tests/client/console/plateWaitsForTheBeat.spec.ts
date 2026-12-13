/*
 * THE PLATE OVER A BEAT WAITS FOR THE BEAT (#416 — a whole game played by a pad, generation 6: Stratospheric Expedition,
 * played from the hand, closed the chairman's quest and drew two cards). The plate had been shown, its chip's beacon
 * stood lit, and the hand was still drawing: the graph read the wait as the PLAYER's («the chip's beacon → the board
 * home»), found a pad that takes no press, and called it a dead end five seconds in. A press walks nowhere out of a beat;
 * the plate waits for the frame that plays it, and that frame's node carries the beat's bound.
 *
 * The real controller and the real judge over a stub port.
 */
import {expect} from 'chai';
import {effectScope, EffectScope} from 'vue';
import {createSupervisorController, SupervisorPort} from '@/client/console/supervisor/supervisorController';
import {pushWorkspaceFrame, resetWorkspaceStack, setWorkspaceFramePhase, workspaceKindSpec} from '@/client/console/consoleWorkspaceStack';
import {judgeWaitGraph, WaitNode} from '@/client/console/waitGraph/waitGraphModel';
import {PlayerViewModel} from '@/common/models/PlayerModel';

const PLATE = 'announce:task:option|quest';

describe('the plate over a beat waits for the beat (#416)', () => {
  let es: EffectScope;

  beforeEach(() => {
    resetWorkspaceStack();
    es = effectScope();
  });
  afterEach(() => {
    es.stop();
    resetWorkspaceStack();
  });

  /** The graph of a plate that was shown and left, its beacon lit, over the hand in that phase. */
  function graph(phase: 'executing' | 'browse', seen = false): Array<WaitNode> {
    pushWorkspaceFrame({kind: 'hand', subject: '', stage: '', phase: 'browse', serves: [...workspaceKindSpec('hand').serves], anchor: {type: 'always'}});
    setWorkspaceFramePhase('hand', phase);
    const controller = es.run(() => createSupervisorController({
      playerView: {
        cardsInHand: [], preludeCardsInHand: [], ceoCardsInHand: [], thisPlayer: {selfReplicatingRobotsCards: [], tableau: []},
        waitingFor: {type: 'option', title: '', buttonLabel: '', promptId: 115},
      } as unknown as PlayerViewModel,
      admissionSignals: {},
      taskHeldForWorkspace: false,
      mandatoryGateHeld: true, mandatoryBeat: {key: 'task:option|quest'}, mandatoryAnnounceVisible: seen, mandatoryChipAttention: true,
      mandatoryDeferredActive: false,
    } as unknown as SupervisorPort))!;
    return controller.shellWaitNodes().map((node) => ({since: 0, ...node}));
  }
  const targets = (nodes: ReadonlyArray<WaitNode>): WaitNode['targets'] | undefined => nodes.find((node) => node.id === PLATE)?.targets;
  const judged = (nodes: ReadonlyArray<WaitNode>, accepting: boolean) =>
    judgeWaitGraph(nodes, {now: 5_000, accepting, notAccepting: 'beat', requestInFlight: false, serverOwes: false}).filter((finding) => finding.members.includes(PLATE));

  it('the hand still plays its card: the plate waits for the hand — no dead end', () => {
    const nodes = graph('executing');
    expect(targets(nodes)).to.deep.eq([{kind: 'node', id: 'surface:hand'}]);
    expect(nodes.find((node) => node.id === 'surface:hand')?.boundMs, 'and the hand\'s own node carries the beat\'s bound').to.be.greaterThan(0);
    expect(judged(nodes, false)).to.deep.eq([]);
  });

  it('CONTROL — the player browses the hand: the beacon is theirs to follow, and a pad that takes nothing is still a dead end', () => {
    const nodes = graph('browse');
    expect(targets(nodes)?.map((target) => target.kind)).to.deep.eq(['player']);
    expect(judged(nodes, true)).to.deep.eq([]);
    expect(judged(nodes, false).map((finding) => finding.kind)).to.deep.eq(['dead-end']);
  });

  it('CONTROL — the plate in sight is the player\'s, whatever stands under it', () => {
    expect(targets(graph('executing', true))).to.deep.eq([{kind: 'player', what: 'A on the plate'}]);
  });
});
