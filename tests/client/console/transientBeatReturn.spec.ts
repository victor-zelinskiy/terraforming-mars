/*
 * A FRAME IN A TRANSIENT BEAT YIELDED TO THE BOARD COMES BACK UNCOVERED — AND ITS ENDING TAKES ITS OWN FRAME
 * (FREEZE ZERO — issues #218 / #219; the bottle's seed `ap0:154036`, deterministic on the head and on the one-owner law).
 *
 * The road, read off the stack's own trail in that game: the opening hosts a Prelude campaign's rally as the start's
 * scene step — `start ⊃ parliament:executing` — and the corporation's first action (Philares' greenery) takes the board
 * in the same flush: the whole stack steps ASIDE before the step's section has mounted (`yieldStackToBoard`). On the
 * board home the player presses RT: the board's own quick wheel opens. The greenery is placed and the stack comes BACK —
 * the rally still owed, the frame rightly `executing` (the section mounts and plays it) — and the wheel is STILL STANDING
 * over it: the bar reads the wheel's «LT Basic actions · B Close» over a beat. Its slot «Карты» put the hand INTO the
 * beat as the Parliament's own EMBEDDED step (`openHandWorkspace` asks `workspaceHostForStep`: the Parliament hosts in
 * flow, and a beat is not browse) — the step took the section's stage, and the rally's span closed at 48 ms of its
 * 688. The rally ended, and its own ending popped THE TOP — the hand: `parliament:rally-complete › popWorkspaceFrame |
 * live start > parliament:executing > hand:browse`. What stood was `parliament:executing` with nothing in flight under
 * it — «A Выполняется…» for 10 s, then the arbiter tore it down (`liveness/stall/unserved/actionmenu/parliament:
 * executing/beat`, the beat law's 12 176 ms quiet).
 *
 * Nothing of the frame was stale: its record was its own (one epoch through the yield and back), its phase was the
 * beat the rally it owed was about to play, and the rally's conclusion was not missed — it fired, on the wrong frame.
 * TWO LAWS, each red on the code as it stood:
 *  ① THE RETURN TAKES THE SCREEN BACK WHOLE — at BOTH return doors, the yield's (`resumeStackFromBoard`) and the park's
 *    (`restoreWorkspaceStack`): what the board home opened while the stack stood off stage ends with the board's turn —
 *    its frames (the live stack is replaced, as it always was) AND its layers (the quick wheel, the confirm card). A
 *    layer of the board left over a returned workspace offers the board's doors over a screen that is not the board —
 *    over a beat, the one state that refuses every door by contract. A pick the confirm plate HOSTS goes by its own
 *    law: an unanswered one folds (nothing was sent) and the plate closes with it; an ANSWERED one keeps its plate —
 *    its batch is on the wire and its scene plays inside it.
 *  ② AN ENDING TAKES ITS OWN FRAME (`endWorkspaceStep`): a hosted step's ending removes the frame of ITS kind with what
 *    stands on it (an inner frame never outlives its host) — never «one level off the top, whoever's it is». The
 *    Parliament's two endings and the standard projects' two flow-driven ones (the colony step's cancel leg, the
 *    sale's close); the structural guard is `tests/console/stepEndingGuard.spec.ts`.
 */
import {expect} from 'chai';
import {effectScope, EffectScope} from 'vue';
import {
  collapseWorkspaceStack,
  enterWorkspace,
  pushWorkspaceFrame,
  registerBoardHomeLayers,
  registerFrameAnchorDead,
  resetWorkspaceStack,
  restoreWorkspaceStack,
  resumeStackFromBoard,
  setWorkspaceFramePhase,
  stackYieldedToBoard,
  workspaceFrameHost,
  workspaceHostForStep,
  workspaceStackCollapsed,
  workspaceStackState,
  yieldStackToBoard,
} from '@/client/console/consoleWorkspaceStack';
import {closeBoardHomeLayers, ConfirmHostedPick, consoleState} from '@/client/console/consoleRouter';
import {createParliamentController, ParliamentPort} from '@/client/console/shell/parliamentController';
import {createStdProjectsController, StdProjectsPort} from '@/client/console/shell/stdProjectsController';
import {createViewApplyController, ViewApplyPort} from '@/client/console/shell/viewApplyController';
import {beginStdProjectSubmit, markStdProjectTarget, requestStdProjectCancel, resetStdProjectsFlow, stdProjectsFlow} from '@/client/console/consoleStdProjects';
import {PlayerViewModel} from '@/common/models/PlayerModel';

const framesNow = (): Array<string> => workspaceStackState.frames.map((frame) => `${frame.kind}:${frame.phase}`);
/** …with how each frame stands in its host (`(overlay)` — over it; nothing — embedded in its zone, or a root). */
const framesStanding = (): Array<string> => workspaceStackState.frames.map((frame) => `${frame.kind}:${frame.phase}${frame.overlay === true ? '(overlay)' : ''}`);

/** The opening hosting a Prelude's rally as its scene step (`startController.enterStartHostedStep`). */
function startHostingTheRally(): void {
  pushWorkspaceFrame({kind: 'start', subject: '', stage: '', phase: 'browse', serves: [], anchor: {type: 'phase', phase: 'start'}});
  pushWorkspaceFrame({kind: 'parliament', subject: '', stage: 'Delegates', phase: 'executing', serves: [], anchor: {type: 'always'}});
}

/**
 * The hand opened over whatever stands on top — pushed exactly as `handController.openHandWorkspace` pushes it with no
 * options (the wheel's «Карты»): a top frame that hosts a step takes it as ITS step (`workspaceHostForStep`), and only
 * a frame mid-flow that cannot host earns an overlay.
 */
function handOpenedOnTop(): void {
  const host = workspaceHostForStep();
  pushWorkspaceFrame({kind: 'hand', subject: '', stage: '', phase: 'browse', serves: ['projectCard', 'handSelect'], anchor: {type: 'always'}, overlay: host === undefined});
}

/** The pick the confirm plate hosts, as the shell's wiring hands it to the board home's close (`wiringController.confirmHostedPick`). */
let confirmPick: ConfirmHostedPick | undefined;
let folds = 0;
function plateHostsAPick(answered: boolean): void {
  folds = 0;
  confirmPick = {answered, fold: () => {
    folds += 1;
    confirmPick = undefined;
  }};
}

function resetAll(): void {
  registerFrameAnchorDead(undefined);
  registerBoardHomeLayers(undefined);
  resetWorkspaceStack();
  resetStdProjectsFlow();
  consoleState.quick = undefined;
  consoleState.confirm = undefined;
  consoleState.sale.active = false;
  consoleState.sale.selected = [];
  confirmPick = undefined;
  folds = 0;
}

describe('① the return takes the screen back whole — the board home\'s layers end with the board\'s turn, at both doors', () => {
  beforeEach(() => {
    resetAll();
    // The shell's wiring hands the router's close to the stack at its mount, with the plate's hosted pick read at the
    // moment of the return (`wiringController.shellMounted` — its form is guarded by `hiddenSceneGuard` ⑥).
    registerBoardHomeLayers(() => closeBoardHomeLayers(confirmPick));
  });
  afterEach(resetAll);

  it('GAME 154036 — the quick wheel the board opened while the stack stood aside is gone when the stack comes back over its beat', () => {
    startHostingTheRally();
    expect(yieldStackToBoard(), 'the Parliament step takes the stack aside for the board').to.equal(true);
    // The board home, the stack aside: RT opens the board's own wheel; LT's «convert heat» its confirm card.
    consoleState.quick = 'actions';
    consoleState.confirm = 'convertHeat';
    expect(resumeStackFromBoard(), 'the board\'s business is over — the stack comes back').to.equal(true);
    expect({frames: framesNow(), quick: consoleState.quick, confirm: consoleState.confirm},
      'what stands over the returned beat').to.deep.equal({frames: ['start:browse', 'parliament:executing'], quick: undefined, confirm: undefined});
  });

  it('…and a board that is still home keeps its layers: a return that brings nothing back (its frames\' phase is over) closes nothing', () => {
    startHostingTheRally();
    expect(yieldStackToBoard()).to.equal(true);
    consoleState.quick = 'actions';
    // The opening ended while the stack stood aside: its frames are dropped at the door, the board stays home.
    registerFrameAnchorDead((anchor) => anchor.type === 'phase' && anchor.phase === 'start');
    expect(resumeStackFromBoard(), 'nothing comes back').to.equal(false);
    expect({frames: framesNow(), aside: stackYieldedToBoard(), quick: consoleState.quick})
      .to.deep.equal({frames: [], aside: false, quick: 'actions'});
  });

  it('THE WAY IN: a screen that opens by itself ends the board\'s wheel — the draft rising over the wheel the player had open (game 311002)', () => {
    consoleState.quick = 'actions';
    enterWorkspace('draft', {anchor: {type: 'phase', phase: 'draft'}});
    expect({frames: framesNow(), quick: consoleState.quick}).to.deep.equal({frames: ['draft:browse'], quick: undefined});
  });

  it('…the wheel alone: the plate a screen may be entered from keeps its place', () => {
    consoleState.confirm = 'convertHeat';
    enterWorkspace('hand');
    expect(consoleState.confirm).to.equal('convertHeat');
  });

  it('…and a screen that is refused (it stands aside for the board) closes nothing', () => {
    startHostingTheRally();
    expect(yieldStackToBoard()).to.equal(true);
    consoleState.quick = 'actions';
    enterWorkspace('parliament');
    expect({frames: framesNow(), quick: consoleState.quick}).to.deep.equal({frames: [], quick: 'actions'});
  });

  it('…and the board home with nothing aside is untouched by the door (no return, no close)', () => {
    consoleState.quick = 'basics';
    expect(resumeStackFromBoard()).to.equal(false);
    expect(consoleState.quick).to.equal('basics');
  });

  /** A flow the player folded away past its commit («свернуть» — B on a committed stage): the board is home, the flow parked. */
  function foldedAwayAction(): void {
    enterWorkspace('card-actions');
    setWorkspaceFramePhase('card-actions', 'committed');
    collapseWorkspaceStack();
    expect({frames: framesNow(), collapsed: workspaceStackCollapsed()}, 'the board is home, the flow in the park').to.deep.equal({frames: [], collapsed: true});
  }

  it('THE PARK\'S DOOR IS A RETURN TOO — the wheel and the confirm card the board home opened over a folded flow are gone when the way back brings it', () => {
    foldedAwayAction();
    // The board home: RT opens the wheel; the pass confirm stands. The way back is the notification's CTA — a DOM event
    // that never meets the pad ladder (`wiringController.onNotificationGoToAction` → `restoreDeferredTask`).
    consoleState.quick = 'actions';
    consoleState.confirm = 'pass';
    restoreWorkspaceStack();
    expect({frames: framesNow(), quick: consoleState.quick, confirm: consoleState.confirm},
      'what stands over the restored flow').to.deep.equal({frames: ['card-actions:committed'], quick: undefined, confirm: undefined});
  });

  it('…and a way back that brings nothing (nothing parked, or the park\'s phase is over) closes nothing', () => {
    consoleState.quick = 'basics';
    restoreWorkspaceStack();
    expect(consoleState.quick, 'nothing parked').to.equal('basics');
    pushWorkspaceFrame({kind: 'start', subject: '', stage: '', phase: 'browse', serves: [], anchor: {type: 'phase', phase: 'start'}});
    collapseWorkspaceStack();
    registerFrameAnchorDead((anchor) => anchor.type === 'phase' && anchor.phase === 'start');
    restoreWorkspaceStack();
    expect({frames: framesNow(), collapsed: workspaceStackCollapsed(), quick: consoleState.quick}, 'the park\'s phase is over')
      .to.deep.equal({frames: [], collapsed: false, quick: 'basics'});
  });

  it('A PICK THE CONFIRM PLATE HOSTS, UNANSWERED (RX35\'s «where»): it folds through its own door — nothing was sent — and the plate closes with it', () => {
    startHostingTheRally();
    expect(yieldStackToBoard()).to.equal(true);
    consoleState.confirm = 'convertHeat';
    plateHostsAPick(false);
    expect(resumeStackFromBoard()).to.equal(true);
    expect({folds, pick: confirmPick, confirm: consoleState.confirm}, 'no pick left standing in a zone that is gone')
      .to.deep.equal({folds: 1, pick: undefined, confirm: undefined});
  });

  it('…and an ANSWERED one keeps its plate: its batch is on the wire and its scene plays inside it (the pick\'s own settle closes it) — the wheel still goes', () => {
    startHostingTheRally();
    expect(yieldStackToBoard()).to.equal(true);
    consoleState.quick = 'basics';
    consoleState.confirm = 'convertHeat';
    plateHostsAPick(true);
    expect(resumeStackFromBoard()).to.equal(true);
    expect({folds, confirm: consoleState.confirm, quick: consoleState.quick}).to.deep.equal({folds: 0, confirm: 'convertHeat', quick: undefined});
  });

  it('…by the same law at the park\'s door', () => {
    foldedAwayAction();
    consoleState.confirm = 'convertPlants';
    plateHostsAPick(false);
    restoreWorkspaceStack();
    expect({folds, confirm: consoleState.confirm}).to.deep.equal({folds: 1, confirm: undefined});
  });
});

describe('② an ending takes its own frame — a hosted step\'s end never pops the frame standing on it', () => {
  let es: EffectScope;
  beforeEach(() => {
    resetAll();
    es = effectScope();
  });
  afterEach(() => {
    es.stop();
    resetAll();
  });

  /** The controller's ending with nothing of the shell behind it: the branches below read the stack and module state only. */
  function complete(kind: string): void {
    const controller = es.run(() => createParliamentController({} as unknown as ParliamentPort))!;
    controller.onParliamentFlowComplete(kind);
  }

  for (const kind of ['rally', 'walk'] as const) {
    it(`GAME 154036 — the start's ${kind} step ends with the hand embedded in it: the step goes, and what stood on it goes with it`, () => {
      startHostingTheRally();
      handOpenedOnTop();
      expect({frames: framesStanding(), hostOfTheHand: workspaceFrameHost('hand')}, 'the game\'s state: the hand is the beat\'s own embedded step, not an overlay')
        .to.deep.equal({frames: ['start:browse', 'parliament:executing(overlay)', 'hand:browse'], hostOfTheHand: 'parliament'});
      complete(kind);
      expect(framesNow(), 'the opening goes on — no Parliament beat left standing with nothing under it').to.deep.equal(['start:browse']);
    });

    it(`…and the ${kind} step on top ends exactly as it always did (one level, the host stays)`, () => {
      startHostingTheRally();
      complete(kind);
      expect(framesNow()).to.deep.equal(['start:browse']);
    });
  }

  it('a hosted prompt step (the delegate grant\'s vote inside the colonies) ends as itself, with a frame standing on it', () => {
    pushWorkspaceFrame({kind: 'colonies', subject: '', stage: '', phase: 'committed', serves: ['colony'], anchor: {type: 'always'}});
    pushWorkspaceFrame({kind: 'parliament', subject: '', stage: 'Delegates', phase: 'committed', serves: ['party'], anchor: {type: 'prompt', promptType: 'party'}});
    handOpenedOnTop();
    complete('vote');
    expect(framesNow()).to.deep.equal(['colonies:committed']);
  });
});

describe('② …and the standard projects\' flow-driven endings take their own step — the colony step\'s cancel leg, the sale\'s close', () => {
  let es: EffectScope;
  beforeEach(() => {
    resetAll();
    es = effectScope();
  });
  afterEach(() => {
    es.stop();
    resetAll();
  });

  /** «Колония» from the standard projects: the server asked the colony, the workspace hosts its grid as a step (`configure`). */
  function colonyStepOfAProject(): void {
    enterWorkspace('standard-projects');
    beginStdProjectSubmit('Build Colony:SP', [], 0, '9|0', 3);
    markStdProjectTarget('colony');
    setWorkspaceFramePhase('standard-projects', 'configure');
    pushWorkspaceFrame({kind: 'colonies', subject: '', stage: 'Colony selection', phase: 'configure', serves: ['colony'], anchor: {type: 'prompt', promptType: 'colony'}});
    expect(workspaceFrameHost('colonies')).to.equal('standard-projects');
  }

  /** The colony step's CANCEL LEG — the response to B (the action menu again) reaches the flow's own reconciler. */
  function cancelAnswered(): void {
    requestStdProjectCancel();
    const port = {
      surfaces: {at: () => undefined},
      actionBlockedReason: undefined,
      awaitingInput: true,
      cardsTotalCount: 0,
      colonyResolutionLive: false,
      concludeWorkspaceFlow: () => true,
      game: {gameAge: 9, undoCount: 0, gameOptions: {fastModeOption: false}},
      handEntries: [],
      myTurn: true,
      openHandWithReveal: () => Promise.resolve(),
      pendingClientPayment: undefined,
      pendingClientPick: undefined,
      placementActive: false,
      playerView: {waitingFor: undefined} as unknown as PlayerViewModel,
      shellTask: undefined,
      showNotice: () => undefined,
      submit: () => ({accepted: true}),
      submitBatch: () => ({accepted: true}),
      thisPlayer: {megacredits: 40, patentSalesThisGeneration: 0},
      viewerPassed: false,
    } as unknown as StdProjectsPort;
    es.run(() => createStdProjectsController(port))!.reconcileStdProjectsFlow();
  }

  it('the colony step\'s cancel leg with a frame standing on the step: the step goes WITH it, and the project is back at its browse row', () => {
    colonyStepOfAProject();
    handOpenedOnTop(); // a step of the colonies (the colony resolution's discard — the colonies host in flow)
    cancelAnswered();
    expect({frames: framesNow(), flow: stdProjectsFlow.state}).to.deep.equal({frames: ['standard-projects:browse'], flow: 'idle'});
  });

  it('…and with the step on top it ends exactly as it always did', () => {
    colonyStepOfAProject();
    cancelAnswered();
    expect({frames: framesNow(), flow: stdProjectsFlow.state}).to.deep.equal({frames: ['standard-projects:browse'], flow: 'idle'});
  });

  /** «Продажа патентов» from the standard projects: the hand stands as the project's step, in sale mode. */
  function saleStepOfAProject(): void {
    enterWorkspace('standard-projects');
    setWorkspaceFramePhase('standard-projects', 'configure');
    handOpenedOnTop();
    expect(workspaceFrameHost('hand')).to.equal('standard-projects');
    consoleState.sale.active = true;
  }

  /** The sale's window closes EXTERNALLY — a view whose prompt no longer offers the sale (the view-apply reaction). */
  function saleWindowGone(): Array<string> {
    const rollbacks: Array<string> = [];
    const view = {id: 'p1', waitingFor: undefined, cardsInHand: [], players: [], game: {gameOptions: {boardName: 'tharsis'}}} as unknown as PlayerViewModel;
    const noop = () => undefined;
    const port = {
      $nextTick: () => Promise.resolve(),
      admits: () => true,
      commitFoldOwed: false,
      pendingCommitDismiss: undefined,
      questionChanged: () => false,
      reconcileComposerSerial: noop,
      reconcileConvertPlants: noop,
      reconcileRevealAck: noop,
      reconcileTaskSpacePick: noop,
      releaseFinaleCommitAfterAnswer: noop,
      resolveAnsweredCommit: noop,
      coloniesForRail: [],
      game: view.game,
      handEntries: [],
      lawStepOwed: false,
      loadCellPreview: noop,
      openShellTaskSurface: noop,
      playerView: view,
      politicalPayoutOwed: false,
      reconcileStdProjectsFlow: noop,
      reconcileWorkspaceOutcome: noop,
      rollbackStdProjectFlow: (why: string) => rollbacks.push(why),
      runCommitRewardWave: noop,
      sheetRows: [],
      shellTask: undefined,
      stdProjectItems: [],
      thisPlayer: {color: 'red'},
    } as unknown as ViewApplyPort;
    es.run(() => createViewApplyController(port))!.whenPlayerViewChanges(view, undefined);
    return rollbacks;
  }

  it('the sale\'s close with a frame standing on the hand step: the step goes WITH it, and the project folds back', () => {
    saleStepOfAProject();
    // A step of the hand (a Parliament vote the hand hosts — its prompt step).
    pushWorkspaceFrame({kind: 'parliament', subject: '', stage: 'Delegates', phase: 'configure', serves: ['party'], anchor: {type: 'prompt', promptType: 'party'}});
    const rollbacks = saleWindowGone();
    expect({frames: framesNow(), rollbacks, sale: consoleState.sale.active})
      .to.deep.equal({frames: ['standard-projects:configure'], rollbacks: ['sale-closed'], sale: false});
  });

  it('…and with the hand step on top it ends exactly as it always did', () => {
    saleStepOfAProject();
    const rollbacks = saleWindowGone();
    expect({frames: framesNow(), rollbacks}).to.deep.equal({frames: ['standard-projects:configure'], rollbacks: ['sale-closed']});
  });
});
