/*
 * THE NEXT STANDARD PROJECT IS THIS SCREEN'S OWN QUESTION (CI #224 / #225 / #153 — the monkey's `field-start-deploy-leave`,
 * seed fz0 under net400: «STRANDED PROMPT: waitingFor "projectCard"», the screen shadow «expected standard-projects, on
 * screen nothing, frames []», the screen shot «Выберите второй стандартный проект» — healed only by the wait graph's net).
 *
 * «Проверенные методы» asks TWO standard projects, one after the other. The answer to the first is the server asking the
 * second — another `projectCard` whose candidates are all standard projects. The flow's reconciler knew the colony step, the
 * placement, the action menu (terminal) and the Venus bonus, and folded EVERYTHING ELSE «honestly to its own home»
 * (`goBoardHome`) — but this question's home IS the standard-projects screen it just folded, and the shell's open edge
 * does not fire for a task of the same shape (nothing re-opened it). Now the first project plays its terminal beat (the
 * row's gold — that project is done), and the flow returns to browse on the SAME screen, over the second question's rows;
 * nothing is concluded, nothing goes home.
 */
import {expect} from 'chai';
import {effectScope, EffectScope} from 'vue';
import {createStdProjectsController, StdProjectsPort} from '@/client/console/shell/stdProjectsController';
import {beginStdProjectSubmit, resetStdProjectsFlow, stdProjectsFlow} from '@/client/console/consoleStdProjects';
import {enterWorkspace, resetWorkspaceStack, setWorkspaceFramePhase, workspaceStackState} from '@/client/console/consoleWorkspaceStack';
import {armStdProjectCommit, releaseStdProjectCommit, stdProjectCommitState} from '@/client/console/consoleStdProjectCommit';
import {createRouterController, RouterPort} from '@/client/console/shell/routerController';
import {consoleState} from '@/client/console/consoleRouter';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardName} from '@/common/cards/CardName';
import {ACTION_MENU_NEXT_TITLE} from '@/common/inputs/actionMenuTitles';

const framesNow = (): Array<string> => workspaceStackState.frames.map((f) => `${f.kind}:${f.phase}`);
const settle = async (): Promise<void> => {
  for (let i = 0; i < 6; i++) {
    await Promise.resolve();
  }
};

describe('standard projects · the next standard project the same card asks is this screen\'s own question', () => {
  let clock: ManualFlowClock;
  let es: EffectScope;
  let concluded: Array<string>;
  const warn = console.warn;
  let offProtocol: Array<string>;

  beforeEach(() => {
    offProtocol = [];
    console.warn = (...args: Array<unknown>) => {
      const line = args.map(String).join(' ');
      if (line.includes('off the frame')) {
        offProtocol.push(line);
      } else {
        warn(...args);
      }
    };
    resetStdProjectsFlow();
    resetWorkspaceStack();
    clock = createManualClock(0);
    setFlowClock(clock);
    concluded = [];
  });
  afterEach(() => {
    es?.stop();
    releaseStdProjectCommit();
    resetStdProjectsFlow();
    resetWorkspaceStack();
    setFlowClock(undefined);
    console.warn = warn;
    expect(offProtocol, 'every move is one the frame protocol declares (a completing frame LEAVES)').to.deep.eq([]);
  });

  function answeredWith(waitingFor: unknown): ReturnType<typeof createStdProjectsController> {
    const port = {
      surfaces: {at: () => undefined},
      actionBlockedReason: undefined,
      awaitingInput: true,
      cardsTotalCount: 0,
      colonyResolutionLive: false,
      concludeWorkspaceFlow: (kind: string) => {
        concluded.push(kind);
        return true;
      },
      game: {gameAge: 9, undoCount: 0, gameOptions: {fastModeOption: false}},
      handEntries: [],
      myTurn: true,
      openHandWithReveal: () => Promise.resolve(),
      pendingClientPayment: undefined,
      pendingClientPick: undefined,
      placementActive: false,
      playerView: {waitingFor, cardsInHand: [], thisPlayer: {megacredits: 40, selfReplicatingRobotsCards: []}} as unknown as PlayerViewModel,
      showNotice: () => undefined,
      submit: () => ({accepted: true}),
      submitBatch: () => ({accepted: true}),
      thisPlayer: {megacredits: 40, patentSalesThisGeneration: 0},
      viewerPassed: false,
    } as unknown as StdProjectsPort;
    es = effectScope();
    return es.run(() => createStdProjectsController(port))!;
  }

  const SECOND = {type: 'projectCard', promptId: 4, title: '', cards: [{name: CardName.ASTEROID_STANDARD_PROJECT}, {name: CardName.AQUIFER_STANDARD_PROJECT}]};

  /** The first standard project of «Проверенные методы» on the wire: the screen asked prompt #3, the player took Power Plant. */
  function firstProjectSubmitted(): void {
    enterWorkspace('standard-projects');
    beginStdProjectSubmit(CardName.POWER_PLANT_STANDARD_PROJECT, [], 1, '9|0', 3);
    setWorkspaceFramePhase('standard-projects', 'executing'); // (the press seals the frame — `submitStandardProjectPayment`)
  }

  it('the answer asks the SECOND standard project: the screen stays, the first project plays its beat, the flow returns to browse — nothing concluded, nothing home', async () => {
    firstProjectSubmitted();
    const controller = answeredWith(SECOND);
    controller.reconcileStdProjectsFlow();
    expect(framesNow(), 'the screen of the next question never folds').to.have.length(1);
    expect(framesNow()[0]).to.match(/^standard-projects:/);
    expect(stdProjectsFlow.state, 'the first project is DONE — its terminal beat').to.eq('commit');
    clock.advance(2_000);
    await settle();
    expect({frames: framesNow(), flow: stdProjectsFlow.state, concluded}).to.deep.eq({
      frames: ['standard-projects:browse'], flow: 'idle', concluded: [],
    });
    expect(controller.standardProjectsAction.value?.input.cards.length, 'the second question\'s rows').to.eq(2);
  });

  /*
   * THE OTHER HALF OF THE SAME VIEW: the question changed, so the shell auto-opens its surface right after the reconciler
   * (`viewApplyController` → `openShellTaskSurface` → a FRESH open, which resets the flow). The browser found it (the
   * e2e `established-methods-stdproj`, 3 of 3): the flow was reset under its own beat, the beat let go of nothing, and
   * the first project stood gold «Completed» over the second question — not takeable.
   */
  it('the auto-open of the same view does not re-open the screen under its own beat', () => {
    firstProjectSubmitted();
    const controller = answeredWith(SECOND);
    controller.reconcileStdProjectsFlow();
    const before = workspaceStackState.frames[0];
    const opened: Array<string> = [];
    const router = es.run(() => createRouterController({
      playerView: {waitingFor: SECOND, cardsInHand: [], thisPlayer: {selfReplicatingRobotsCards: []}} as unknown as PlayerViewModel,
      openSheet: (sheet: string) => opened.push(sheet),
    } as unknown as RouterPort))!;
    router.openShellTaskSurface({kind: 'projectCard', mode: 'standardProject'});
    expect({opened, flow: stdProjectsFlow.state}).to.deep.eq({opened: [], flow: 'commit'});
    expect(workspaceStackState.frames[0], 'the same frame').to.eq(before);
  });

  it('control — with no beat under way the same task opens its screen', () => {
    const opened: Array<string> = [];
    es = effectScope();
    const router = es.run(() => createRouterController({
      playerView: {waitingFor: SECOND, cardsInHand: [], thisPlayer: {selfReplicatingRobotsCards: []}} as unknown as PlayerViewModel,
      openSheet: (sheet: string) => opened.push(sheet),
    } as unknown as RouterPort))!;
    router.openShellTaskSurface({kind: 'projectCard', mode: 'standardProject'});
    expect(opened).to.deep.eq(['standard-projects']);
  });

  it('control — a question that arrives under a TERMINAL read is opened: that frame leaves, nothing hands it over', () => {
    firstProjectSubmitted();
    answeredWith({type: 'or', promptId: 4, title: ACTION_MENU_NEXT_TITLE, options: []}).reconcileStdProjectsFlow();
    expect(stdProjectsFlow.state).to.eq('commit');
    const opened: Array<string> = [];
    const router = es.run(() => createRouterController({
      playerView: {waitingFor: SECOND, cardsInHand: [], thisPlayer: {selfReplicatingRobotsCards: []}} as unknown as PlayerViewModel,
      openSheet: (sheet: string) => opened.push(sheet),
    } as unknown as RouterPort))!;
    router.openShellTaskSurface({kind: 'projectCard', mode: 'standardProject'});
    expect(opened).to.deep.eq(['standard-projects']);
  });

  it('THE BEAT LETS GO OF ITS OWN GOLD, whoever reset the flow under it', async () => {
    firstProjectSubmitted();
    armStdProjectCommit(CardName.POWER_PLANT_STANDARD_PROJECT);
    answeredWith(SECOND).reconcileStdProjectsFlow();
    resetStdProjectsFlow();
    clock.advance(2_000);
    await settle();
    expect({phase: stdProjectCommitState.phase, card: stdProjectCommitState.card}).to.deep.eq({phase: 'idle', card: ''});
  });

  it('…and never of the gold of a NEWER press', async () => {
    firstProjectSubmitted();
    armStdProjectCommit(CardName.POWER_PLANT_STANDARD_PROJECT);
    answeredWith(SECOND).reconcileStdProjectsFlow();
    resetStdProjectsFlow();
    beginStdProjectSubmit(CardName.ASTEROID_STANDARD_PROJECT, [], 0, '9|0', 4);
    armStdProjectCommit(CardName.ASTEROID_STANDARD_PROJECT);
    clock.advance(2_000);
    await settle();
    expect({phase: stdProjectCommitState.phase, card: stdProjectCommitState.card})
      .to.deep.eq({phase: 'press', card: CardName.ASTEROID_STANDARD_PROJECT});
  });

  it('the cursor is seated on a row the second question offers (a fresh open did it; the hand-over owes the same)', async () => {
    firstProjectSubmitted();
    consoleState.sheetIndex = 0; // the patent sale — the question does not offer it
    answeredWith(SECOND).reconcileStdProjectsFlow();
    clock.advance(2_000);
    await settle();
    expect(consoleState.sheetIndex, 'the first row that can be taken').to.eq(1);
  });

  it('control — the answer is the action menu (the project was the turn\'s last word): the terminal beat ends the flow through the ONE conclusion', async () => {
    firstProjectSubmitted();
    const controller = answeredWith({type: 'or', promptId: 4, title: ACTION_MENU_NEXT_TITLE, options: []});
    controller.reconcileStdProjectsFlow();
    expect(stdProjectsFlow.state).to.eq('commit');
    clock.advance(2_000);
    await settle();
    expect(concluded).to.deep.eq(['standard-projects']);
  });
});
