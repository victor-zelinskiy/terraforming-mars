/*
 * B ON THE SERVER's OWN STANDARD PROJECT MINIMIZES — THE QUESTION DECIDES, NEVER THE ADMISSION (CI #224 / #225 — the
 * monkey's walk `field-start-deploy-leave`, seed fz0 under a 400 ms network; reproduced on the box under the CI profile,
 * 1 walk of 8: «STRANDED PROMPT: waitingFor "projectCard" has NO serving surface», the screen shadow «unserved —
 * expected standard-projects, on screen nothing, frames []», healed only by the wait graph's net two seconds later).
 *
 * «Проверенные методы» asks a standard project as the TOP-LEVEL prompt. B on that screen must MINIMIZE (park the stack,
 * the plate «вернуться» stays — the question is still owed); B on a visit the player opened CLOSES. The verb read
 * `shellTask` — and `shellTask` is `undefined` while a presentation gate holds the section (a reveal, a card arriving,
 * an announce: `admits('section')`). A B pressed in that gap CLOSED the screen of the server's own question, and nothing
 * served it any more. The verb now reads the question itself (`taskFor(playerView)`).
 */
import {expect} from 'chai';
import {effectScope, EffectScope} from 'vue';
import {createStdProjectsController, StdProjectsPort} from '@/client/console/shell/stdProjectsController';
import {resetStdProjectsFlow} from '@/client/console/consoleStdProjects';
import {resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardName} from '@/common/cards/CardName';

/** `shellTask` — what the shell's ADMITTED task would read (undefined under a presentation gate); the controller must not care. */
function controllerOver(waitingFor: unknown, shellTask: unknown): {label: () => string, rows: () => number, stop: () => void} {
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
    playerView: {waitingFor, cardsInHand: [], thisPlayer: {megacredits: 40, selfReplicatingRobotsCards: []}} as unknown as PlayerViewModel,
    shellTask,
    showNotice: () => undefined,
    submit: () => ({accepted: true}),
    submitBatch: () => ({accepted: true}),
    thisPlayer: {megacredits: 40, patentSalesThisGeneration: 0},
    viewerPassed: false,
  } as unknown as StdProjectsPort;
  const es: EffectScope = effectScope();
  const controller = es.run(() => createStdProjectsController(port))!;
  return {
    label: () => controller.stdBackLabel.value,
    rows: () => controller.standardProjectsAction.value?.input.cards.length ?? 0,
    stop: () => es.stop(),
  };
}

describe('standard projects · B on the server\'s own question minimizes — the question decides, never the admission', () => {
  const ASKED = {type: 'projectCard', promptId: 21, title: '', cards: [{name: CardName.POWER_PLANT_STANDARD_PROJECT}, {name: CardName.ASTEROID_STANDARD_PROJECT}]};

  beforeEach(() => {
    resetStdProjectsFlow();
    resetWorkspaceStack();
  });

  it('the question asked, the section admitted: Minimize', () => {
    const c = controllerOver(ASKED, {kind: 'projectCard', mode: 'standardProject'});
    try {
      expect(c.label()).to.eq('Minimize');
    } finally {
      c.stop();
    }
  });

  it('the question asked while a presentation gate holds the section (`shellTask` undefined): STILL Minimize — B never closes the question\'s screen', () => {
    const c = controllerOver(ASKED, undefined);
    try {
      expect(c.label(), 'the gate is presentation; the question is the server\'s').to.eq('Minimize');
      expect(c.rows(), 'the screen keeps its rows (and its A) through the gap').to.eq(2);
    } finally {
      c.stop();
    }
  });

  it('a visit the player opened (the action menu asked, no standard project question): Close', () => {
    const c = controllerOver({type: 'or', promptId: 4, title: '', options: []}, undefined);
    try {
      expect(c.label()).to.eq('Close');
    } finally {
      c.stop();
    }
  });
});
