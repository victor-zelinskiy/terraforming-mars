/*
 * THE WAY BACK LEADS TO THE ANSWER — AND KEEPS THE HOST IT LEADS INTO (FREEZE ZERO, the one-owner law · L3 b; the
 * build's attack, finding «the restore's door pops the SHEET host it just restored»).
 *
 * `mandatoryController.restoreDeferredTask` brings the parked chain back and, when the live section question's own
 * surface stands on no restored frame, opens it through the router's ONE door — the step stands INSIDE the restored
 * host. Written for the START alone (#160 / #111), the build made it the rule for EVERY host. But the router's door
 * begins by closing the layers (`openShellTaskSurface` → `closeConsoleLayers()` before every kind branch but six), and
 * that close pops every SHEET-shaped frame on top — the action centre, standard projects: «A Вернуться к решению» on a
 * parked card action brought `[card-actions]` back and the very door meant to stand its step unwound it (the step a
 * root of its own; the flow's crumb, claim and conclusion gone). Shown in memory by the attack (`sheet-host-probe`).
 *
 * THE TABLE, built from the registry (a new host is a row by itself): every kind that can host a step, parked past
 * its commit, × every question kind some workspace declares; the question set aside with the chain, then the restore
 * card's verb itself. The router's door is the fake's one fact the finding is about — it closes the layers first, as
 * the real one does — and the assertion is the law's: the restore never unwinds the host it restored, and where the
 * host survives that close the owed step is still asked for (#160 — the start's free funding).
 */
import {expect} from 'chai';
import {effectScope, EffectScope} from 'vue';
import {createMandatoryController, MandatoryPort} from '@/client/console/shell/mandatoryController';
import {
  FrameAnchor,
  pushWorkspaceFrame,
  resetWorkspaceStack,
  workspaceKindSpec,
  workspaceStackCollapsed,
  workspaceStackState,
  WORKSPACE_FRAME_KINDS,
  WorkspaceFrameKind,
} from '@/client/console/consoleWorkspaceStack';
import {closeConsoleLayers} from '@/client/console/consoleRouter';
import {parkQuestionChain, questionSetAside, takeUpQuestion} from '@/client/console/setAside';
import {ConsoleTask, TaskKind} from '@/client/console/consoleTaskRouter';
import {PromptSurface} from '@/client/console/consolePromptAdmission';

/** The kinds that can host a step (a registry row with `hosts`). */
const HOSTS = WORKSPACE_FRAME_KINDS.filter((kind) => workspaceKindSpec(kind).hosts !== undefined);
/** Every question kind some workspace DECLARES — the questions whose own surface is a frame. */
const DECLARED: ReadonlyArray<TaskKind> = [...new Set(WORKSPACE_FRAME_KINDS.flatMap((kind) => workspaceKindSpec(kind).serves))];

const anchorOf = (kind: WorkspaceFrameKind): FrameAnchor => (kind === 'start' ? {type: 'phase', phase: 'start'} : {type: 'always'});

describe('the way back keeps the host it leads into — every host × every declared question (the restore card\'s verb)', () => {
  let es: EffectScope;
  let opened: Array<string>;
  let admitted: boolean;
  let task: ConsoleTask | undefined;

  function port(): MandatoryPort {
    return {
      finaleCollapsed: false,
      colonyFollowUpLive: false,
      settleColonyFollowUp: () => {},
      replayHandOpenReveal: async () => {},
      get shellTask() {
        return task;
      },
      hostTask: undefined,
      admits: (surface: PromptSurface) => surface !== 'followUp' || admitted,
      colonyResolutionLive: false,
      colonyResolutionColonyName: '',
      seatAwardFundingSurface: () => {},
      // THE ROUTER's ONE DOOR, as far as this law goes: it closes the layers before it stands anything
      // (`routerController.openShellTaskSurface` → `closeConsoleLayers()`).
      openShellTaskSurface: (asked: ConsoleTask) => {
        opened.push(asked.kind);
        closeConsoleLayers();
      },
    } as unknown as MandatoryPort;
  }

  /** The host parked past its commit with the question set aside, then the restore card's A. */
  function restoreInto(host: WorkspaceFrameKind, kind: TaskKind): {stands: Array<string>, opened: Array<string>} {
    resetWorkspaceStack();
    takeUpQuestion('question-changed');
    opened = [];
    task = {kind} as ConsoleTask;
    pushWorkspaceFrame({kind: host, subject: '', stage: '', phase: 'committed', serves: [], anchor: anchorOf(host)});
    parkQuestionChain();
    expect({parked: workspaceStackCollapsed(), aside: questionSetAside()}, `${host}: parked with its record`).to.deep.equal({parked: true, aside: true});
    const controller = es.run(() => createMandatoryController(port()))!;
    controller.restoreDeferredTask();
    return {stands: workspaceStackState.frames.map((frame) => frame.kind), opened};
  }

  beforeEach(() => {
    es = effectScope();
    admitted = true;
  });
  afterEach(() => {
    es.stop();
    resetWorkspaceStack();
    takeUpQuestion('question-changed');
  });

  it('reads a real registry (anti-vacuous): hosts with and without a sheet, and the questions they declare', () => {
    expect(HOSTS.filter((kind) => workspaceKindSpec(kind).sheet !== undefined), 'sheet-shaped hosts').to.include.members(['card-actions', 'standard-projects']);
    expect(HOSTS, 'hosts the layers\' close keeps').to.include.members(['start', 'colonies', 'parliament']);
    expect(DECLARED).to.include.members(['handSelect', 'awardFunding', 'colony', 'projectCard']);
  });

  it('the restore never unwinds the host it restored — for every host and every declared question', () => {
    const unwound: Array<string> = [];
    for (const host of HOSTS) {
      for (const kind of DECLARED) {
        const {stands, opened: asked} = restoreInto(host, kind);
        if (!stands.includes(host)) {
          unwound.push(`${host} × ${kind}: stands [${stands.join(', ')}] after the door for [${asked.join(', ')}]`);
        }
      }
    }
    expect(unwound, 'the way back undid itself').to.deep.equal([]);
  });

  it('…and where the host survives the door, the step it owes is still asked for (#160 — the start\'s free funding; the sitting\'s discard)', () => {
    expect(restoreInto('start', 'awardFunding').opened, 'the start owes the funding its step').to.deep.equal(['awardFunding']);
    expect(restoreInto('parliament', 'handSelect').opened, 'the sitting owes its discard the hand').to.deep.equal(['handSelect']);
    expect(restoreInto('colonies', 'handSelect').opened, 'the colonies owe their discard the hand').to.deep.equal(['handSelect']);
  });

  it('…and a step owed while the arrival chain is still in flight waits for the foreground\'s own door — the restore opens nothing over it', () => {
    admitted = false;
    expect(restoreInto('start', 'awardFunding').opened, 'nothing opened over a card still flying').to.deep.equal([]);
  });
});
