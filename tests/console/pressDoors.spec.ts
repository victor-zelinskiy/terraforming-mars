import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {beginInputDispatch, endInputDispatch} from '@/client/console/inputAbsorb';
import {handPickSends} from '@/client/console/consoleHandPick';
import {computed, shallowRef} from 'vue';
import type {FlowScope} from '@/client/console/kernel/flowScope';
import {pressMayBeSent} from '@/client/console/transport/pressGate';
import {automaticAnswerMayLeave, pressCanBeTaken, pressesCanBeMade, runKeepingPressesBack} from '@/client/console/transport/pressUnwind';
import {startPressRefusal} from '@/client/console/consoleStartUi';
import {pressPointsOf, PressPoint, questionsOf, scriptOf} from './pressDoors';

/*
 * EVERY PRESS THAT ANSWERS THE SERVER ASKS FIRST (FREEZE ZERO — issue #255).
 *
 * The funnel refuses a press made while another answer is on its way (it is busy until that answer is PRESENTED). The
 * arms ask before their first write (`pressUnwind.spec`), and that was not enough: their DOORS write too, and earlier.
 * A placement confirmed in that stretch took the handlers off every cell and dimmed the board, the arm said no, the
 * submit was refused — and nobody wired the board again: no cell could be chosen, and nothing else on the screen asked.
 *
 * `pressDoors.ts` finds every point by the syntax: a send, an arm, a surface's own «sent» lock. Each one has asked
 * `pressMayBeSent()` before anything was written — in its own function, or in every door that calls it. What has not is
 * named here, with the reason; a name that no longer stands is an error too.
 */
const V = 'src/client/components/console/';
const C = 'src/client/console/';
const START = 'THE START ASKS BY ITS OWN RULE: `startPressRefusal` reads the transport\'s own mirror of it (`requestInProgress`), names the press ' +
  '(`start-press-refusal`) and dims A for it — before the press writes anything (checked below). Outside the ceremony it refuses ' +
  'nothing, and nothing can be pressed there: no row is focusable, and no order step stands';
const SCENE = 'no press: a scene raises its own cover as it plays an answer (`armBoardCardBonus(…, \'scene\')`)';
const AUTO = 'no press: an automatic answer. Nobody would press it again, so it goes out only when nothing is on its way — ' +
  'what triggers it reads `automaticAnswerMayLeave()` or, behind a press, `pressCanBeTaken()` (checked below)';
const LATE = 'the press asked (`commitSinglePick`, `commitPickSet`, `confirmPurchase`). Both ask again ' +
  'at their send, by their own arm (`commitPick` of the draft tray, `submitPurchase`)';
const SOURCES = 'the ticket of the cards an exit hides: its host asked before it lifted them, and with a press on its way already the ticket ' +
  'binds itself to nothing (`sourcesOfThePress` reads `pressCanBeTaken`)';
const ADOPT = 'no press: a claim adopted for an answer already in, or for a step that stands (`withoutPress`)';
const ALBUM = 'the album\'s press resolves it, and asks before the album lets its pick go (`handSelectExecuteSingle`, ' +
  '`confirmHandSelect`, the pad\'s RT)';

const NOT_ASKED: Readonly<Record<string, string>> = {
  // ── no press at all ────────────────────────────────────────────────────────────────────────────────────────────────
  [`${V}boardCardBonus/ConsoleBoardCardBonusLayer.vue · (top) · arm armBoardCardBonus`]: SCENE,
  [`${C}colonyBuild/consoleColonyBuild.ts · startBonusExit · arm armBoardCardBonus`]: SCENE,
  [`${C}nomads/consoleNomadMove.ts · executeHop · arm armBoardCardBonus`]: SCENE,
  [`${C}parliament/agendaWalkDirector.ts · deliverAgendaCardStep · arm armBoardCardBonus`]: SCENE,
  [`${C}shell/stagedController.ts · beginStagedLawLanding · arm armPlayedHero`]:
    'no press goes out: the law\'s card lands on its stack and can be taken back; the ritual disowns its arm (`ritual: true`)',
  [`${V}ConsoleActionComposer.vue · (top) · lock submitting.value`]:
    'no press: the vote\'s own commit (asked in `commitStagedVote`) locks this composer, and a restored payout locks it at its mount',
  [`${V}ConsoleActionComposer.vue · (top) · lock stagedVoteSent.value`]: 'the same reaction to a staged vote\'s commit (asked in `commitStagedVote`)',
  [`${V}ConsoleActionComposer.vue · playCommitBeat · arm armActionCommit`]:
    'two callers: the composer\'s `submit`, which asks, and the reaction to a staged VOTE\'s commit. That commit has one door, ' +
    '`commitStagedVote` (the only one that commits a staged vote), and it asks',
  [`${V}ConsoleStartScene.vue · adoptOrphanStep · arm claimWorkspaceOutcome`]: ADOPT,
  [`${C}consoleOutcomeAdoption.ts · applyOutcomeAdoption · arm claimWorkspaceOutcome`]: ADOPT,
  [`${C}shell/colonyController.ts · whenTradePayoutIncomingChanges · arm claimWorkspaceOutcome`]: ADOPT,
  [`${C}supervisor/supervisorController.ts · registerLivenessRungs · arm claimWorkspaceOutcome`]: ADOPT,
  [`${C}cardDeal/cardExitDirector.ts · commitOver · arm sourcesOfThePress`]: SOURCES,
  [`${C}handDock/handDeliveryDirector.ts · runCommit · arm sourcesOfThePress`]: SOURCES,
  [`${C}handDock/handDeliveryDirector.ts · hideSources · arm sourcesOfThePress`]: SOURCES,
  // ── the automatic answers ──────────────────────────────────────────────────────────────────────────────────────────
  [`${C}shell/colonyController.ts · enterColonyBonusStage · arm claimWorkspaceOutcome`]:
    'the stage of a payout that is already owed; its collect goes out only when nothing is on its way (`openColonyBonusCollect`)',
  [`${C}shell/colonyController.ts · openColonyBonusCollect · send submit`]: AUTO,
  [`${C}shell/colonyController.ts · whenColonyBonusAutoCollectChanges · send submit`]: AUTO,
  [`${C}shell/hydroController.ts · whenEspionagePromptDoorSignalChanges · send submitInput`]:
    AUTO + '; the pick with a target is resolved by `onHydroEspionagePicked`, which asks',
  [`${C}shell/hydroController.ts · whenBlockadePromptDoorSignalChanges · send submitInput`]:
    'the pick is resolved by `onHydroBlockadePicked`, which asks',
  // ── the door asks another way ──────────────────────────────────────────────────────────────────────────────────────
  [`${V}ConsoleStartScene.vue · onOrderPick · send emit submit`]: START,
  [`${V}ConsoleStartScene.vue · onOrderPick · lock orderSent.value`]: START,
  [`${V}ConsoleStartScene.vue · onVariantPick · lock variantSealed.value`]: START + '; the seal is taken back at once when the press is refused',
  [`${V}ConsoleStartScene.vue · actByName · send emit submit`]: START,
  [`${V}ConsoleStartScene.vue · submit · send emit submit`]: START,
  [`${V}ConsoleStartScene.vue · submit · send emit submit-batch`]: START,
  [`${V}ConsoleStartScene.vue · armStartHero · arm armPlayedHero`]: START,
  [`${C}played/consolePlayOutcomeClaim.ts · claimPlayOutcome · arm claimWorkspaceOutcome`]:
    'its callers ask: the play\'s confirm, the staged commit, the start (`startPressRefusal`); `routerController` adopts one with no press',
  [`${C}shell/placementController.ts · armBoardBonusIfCardCell · arm armBoardCardBonus`]:
    'its callers ask; the pad\'s (`handleSectionConfirm`) asks right before it, after a running hand filter was brought to its end',
  [`${V}ConsoleParliamentSection.vue · emitSubmit · send emit submit`]:
    'THE SITTING PARKS ITS PRESS instead: the answer goes out once nothing is on its way, and its wait is bounded (`parkedSubmit`)',
  [`${C}shell/parliamentController.ts · submitParliament · send submitInput`]: 'what the sitting sends (`emitSubmit`) — nothing is written before it',
  [`${C}shell/playCardController.ts · noteClientPickSent · arm notePromptReceiveSent`]:
    'said at two sends whose doors ask: the plate\'s «where» (`onTaskSubmit`) and a standard project (`submitStandardProjectPayment`)',
  [`${C}shell/playCardController.ts · onAnswer · send submitBatch`]: 'the plate\'s «where» is answered through `onTaskSubmit`, which asks',
  [`${C}shell/routerController.ts · onTaskHandPick · arm markDecisionPickAnswered`]: ALBUM,
  [`${C}shell/routerController.ts · onTaskHandPick · send submit`]: ALBUM,
  [`${C}shell/handSelectController.ts · armDiscardScene · arm armCardDiscard`]:
    'its callers ask: both album confirms, and the composer whose commit arms a pre-selected discard (`registerPreselectedDiscardArm`)',
  [`${V}draft/ConsoleDraftWorkspace.vue · submitCards · lock submitting.value`]: LATE,
  [`${V}draft/ConsoleDraftWorkspace.vue · submitCards · send emit submit`]: LATE,
  // ── not a door of the funnel ───────────────────────────────────────────────────────────────────────────────────────
  [`${V}ConsoleBoardBinder.vue · submit · send submitInput`]: 'the board input\'s `onTileSelected` and its dialog ask before they touch the board',
  [`${C}shell/wiringController.ts · submit · send submitInput`]: 'the shell\'s own way into the funnel (`shell.submit`) — its callers are the doors',
  [`${V}parliament/ConsoleParliamentSeatPick.vue · submit · send emit submit`]: 'an event to its section, which sends it through `send`',
  [`${V}menu/adminRollbackState.ts · performAdminRollback · lock adminRollbackState.submitting`]: 'another request, with its own lock',
  ['src/client/components/rematch/rematchState.ts · submitRematch · lock rematchState.submitting']: 'another request, with its own lock',
  [`${V}campaign/ConsoleCampaignMap.vue · executeTender · lock tenderBusy.value`]: 'another request (the campaign\'s), with its own lock',
  ['src/client/components/desktop/steamShortcutState.ts · addToSteam · lock steamShortcutState.busy']: 'another request (the desktop shell\'s), with its own lock',
  // ── a name like a lock's, and no press behind it ───────────────────────────────────────────────────────────────────
  [`${V}ConsoleTaskHost.vue · (top) · lock submitting.value`]: 'the port through which the host\'s own logic writes its lock; each write there is a point of its own',
  [`${V}ConsoleStartScene.vue · advanceWithCollect · lock dockBusy.value`]: 'a step of the draft is turned: its cards fly, nothing is answered',
  [`${V}ConsoleStartScene.vue · backWithReturn · lock dockBusy.value`]: 'a step of the draft is turned back: its cards fly, nothing is answered',
  [`${V}played/ConsolePlayedOverlay.vue · (top) · lock consolePlayedUi.categoryBusy`]: 'what the bar reads: a category is opening or closing',
  ['src/client/components/drawnCards/drawnCardsState.ts · reconcileDrawnCards · lock existing.sealed']: 'the server\'s own word about a drawn batch',
  [`${C}colonyFleet/consoleTradeFleet.ts · setTradeFleetLaunchPending · lock launchPending`]: 'the fleet\'s layer is measuring its launch',
  [`${C}colonyTrade/settlementTable.ts · noteSettlementFocusSealed · lock settlementTable.focusSealed`]: 'the place the cursor stands on, sealed or not',
  [`${C}preludeVariant/preludeVariantModel.ts · placementOrderStepOf · lock row.sealed`]: 'a row whose tile already stands: read, never pressed',
  ['src/client/diagnostics/diagnosticsContext.ts · publishDiagContext · lock lastSent']: 'the last context the journal was given',
  ['src/client/gamepad/gamepadCore.ts · syncNativePadsWanted · lock nativePadsWantedSent']: 'the last word the desktop shell was given',
};

/**
 * WHAT A QUIET STATEMENT CALLS before a question (`pressDoors.ts` § `reads`), each read once by hand: none of them writes.
 * (`guardBusy` may show its notice, and only on the branch that ends the press.) A new name is red until it has been read.
 */
const READ_BEFORE_A_QUESTION = [
  'botAttackPressIntent', 'burns', 'cardDeltaAdvanceCard', 'colonyRosterPending', 'commitRedirectTarget', 'consoleActionOf',
  'corpActionOptionIndexFor', 'decisionPressIntent', 'find', 'findAwardOptionPath', 'findConvertHeatOption', 'findEndTurnPath',
  'findHydroActionPath', 'findIndex', 'findMilestoneOptionPath', 'findPerformActionCard', 'findSellPatentsAction', 'getAttribute',
  'guardBusy', 'handPickSends', 'includes', 'inputTitleText', 'isCardDiscardActive', 'isColonyBuildActive', 'isHydroMarkerActive',
  'isPatentSaleActive', 'isPlayedHeroActive', 'isTradeFleetActive', 'maFocusCommitArmed', 'maPayFromCounts', 'maPayMcAvailable',
  'mayArm', 'placementCommitReady', 'placementMoveLevel', 'preludeVariantOf', 'some', 'stagedColonyOf', 'stagedPlacementOf',
  'stagedPlayActive', 'startFlowCorpPrompt',
];

/**
 * A LOCK FALLS WITH ITS PRESS. The surface of a question writes «sent» on itself and lowered it on the next view — and an answer that did not
 * land brings none: fourteen screens stood with their button lit and dead over the question the server still asked (the census of the faults,
 * 2026-12-26: the attack's target, the Venus bonus, Ares' thresholds, the purchase). So a lock IS a `pressState` — or its own road back is
 * named here.
 */
const NO_PRESS = 'nothing of an answer to the server: see the doors above';
const LOWERED_BY: Readonly<Record<string, string>> = {
  [`${V}ConsoleActionComposer.vue · submitting.value`]: 'the commit\'s unwind (`abortConsoleActionCommit` → `abortNonce`)',
  [`${V}ConsoleActionComposer.vue · commitSent.value`]: 'the same: `commitActive` falls with the commit',
  [`${V}ConsoleActionComposer.vue · stagedVoteSent.value`]: 'the staged play\'s unwind (`abortStagedPlayCommit`): the vote\'s commit is no longer mine',
  [`${V}ConsolePlayCardConfirm.vue · submitting.value`]: 'the hero\'s unwind calls `resetSubmitting` (`abortPlayedHero`)',
  [`${V}ConsoleStartScene.vue · variantSealed.value`]: 'taken back in the press itself',
  [`${V}ConsoleStartScene.vue · state.tenderBusy`]: 'the tender\'s unwind (`abortStartTender`)',
  [`${V}deckPick/ConsoleDeckPick.vue · submitting.value`]: 'the pick\'s own end reads whether the question moved (`endOutgoing`)',
  [`${V}draft/ConsoleDraftWorkspace.vue · submitting.value`]: 'the draft\'s unwinds (`draft-pick`, `draft-purchase`)',
  [`${V}externalDraw/ConsoleExternalDrawWorkspace.vue · submitting.value`]: 'the take\'s own end reads the settle (`runTakeBeats`)',
  [`${C}consoleColoniesModel.ts · colonyFocusState.committing`]: 'the live stage\'s own unwind (`colony-stage-commit`), a staged play\'s return (`whenStagedColonyCommittingChanges`)',
  [`${C}consoleStartState.ts · consoleStartState.firstAct.submitting`]: 'the first action\'s unwind (`abortStartTender`) and its safety',
  [`${C}deckPick/consoleDeckPick.ts · deckPickState.committing`]: 'the pick\'s own end (`rollbackDeckPickCommit`)',
  [`${C}externalDraw/consoleExternalDraw.ts · externalDrawState.committing`]: 'the take\'s own end (`rollbackExternalDrawSend`)',
  [`${C}stagedPlay.ts · stagedPlayState.committing`]: 'the staged play\'s unwind (`abortStagedPlayCommit`)',
  [`${V}ConsoleStartScene.vue · dockBusy.value`]: NO_PRESS,
  [`${V}campaign/ConsoleCampaignMap.vue · tenderBusy.value`]: 'another request: its own `finally`',
  [`${V}menu/adminRollbackState.ts · adminRollbackState.submitting`]: 'another request: its own `finally`',
  [`${V}played/ConsolePlayedOverlay.vue · consolePlayedUi.categoryBusy`]: NO_PRESS,
  ['src/client/components/desktop/steamShortcutState.ts · steamShortcutState.busy']: 'another request: its own `finally`',
  ['src/client/components/drawnCards/drawnCardsState.ts · existing.sealed']: NO_PRESS,
  ['src/client/components/rematch/rematchState.ts · rematchState.submitting']: 'another request: its own ends',
  [`${C}colonyFleet/consoleTradeFleet.ts · launchPending`]: NO_PRESS,
  [`${C}colonyTrade/settlementTable.ts · settlementTable.focusSealed`]: NO_PRESS,
  [`${C}preludeVariant/preludeVariantModel.ts · row.sealed`]: NO_PRESS,
  ['src/client/diagnostics/diagnosticsContext.ts · lastSent']: NO_PRESS,
  ['src/client/gamepad/gamepadCore.ts · nativePadsWantedSent']: NO_PRESS,
};

const keyOf = (point: PressPoint): string => `${point.file} · ${point.fn === '' ? '(top)' : point.fn} · ${point.kind} ${point.what}`;

describe('THE DOORS OF THE PRESSES: none writes before it has asked whether the press can be sent', () => {
  const {arms, points, reads} = pressPointsOf();

  it('the points are found: sends, arms and locks', () => {
    for (const kind of ['send', 'arm', 'lock'] as const) {
      expect(points.filter((point) => point.kind === kind).length, kind).to.be.greaterThan(20);
    }
    expect(arms, 'the arms').to.include.members(['armPlayedHero', 'armColonyTrade', 'armBoardCardBonus', 'claimWorkspaceOutcome', 'beginPlacementCommit']);
  });

  it('every point has asked before its first write — or is named here with its reason', () => {
    const open = points.filter((point) => !point.asked && NOT_ASKED[keyOf(point)] === undefined)
      .map((point) => `${point.file}:${point.line} ${point.fn || '(top)'} · ${point.kind} ${point.what} — before it: ${point.wroteBefore || '(nothing, and it never asks)'}`);
    expect(open, 'ask `pressMayBeSent()` before the first write (transport/pressGate.ts)').to.deep.eq([]);
  });

  it('every lock falls with its press: a `pressState`, or its road back is named here', () => {
    const locks = [...new Set(points.filter((point) => point.kind === 'lock').map((point) => `${point.file} · ${point.what}`))];
    const bound = (key: string): boolean => {
      const [file, what] = key.split(' · ');
      // (The host's logic writes its lock through a port: the lock is the host's.)
      const home = file.endsWith('consoleTaskHostLogic.ts') ? file.replace('consoleTaskHostLogic.ts', 'ConsoleTaskHost.vue') : file;
      const name = what.replace(/^self\./, '').replace(/\.value$/, '');
      const declared = new RegExp(`const ${name.replace(/\./g, '\\.')} = pressState(?:<[^=]*>)?\\(`);
      // (…or the module it is imported from declares it: `startLaunchPending`.)
      const own = fs.readFileSync(path.resolve(__dirname, '../..', home), 'utf8');
      const from = new RegExp(`import \\{[^}]*\\b${name.replace(/\./g, '\\.')}\\b[^}]*\\} from '@/client/([^']+)'`).exec(own)?.[1];
      return declared.test(own) || (from !== undefined && declared.test(fs.readFileSync(path.resolve(__dirname, '../../src/client', `${from}.ts`), 'utf8')));
    };
    expect(locks.filter((key) => !bound(key) && LOWERED_BY[key] === undefined), 'make it a `pressState` (session/pressState.ts)').to.deep.eq([]);
    expect(Object.keys(LOWERED_BY).filter((key) => !locks.includes(key) || bound(key)), 'gone, or bound now: take its row out').to.deep.eq([]);
  });

  it('…and every name still stands', () => {
    const standing = new Set(points.filter((point) => !point.asked).map(keyOf));
    expect(Object.keys(NOT_ASKED).filter((key) => !standing.has(key)), 'asked now, or gone: take its row out').to.deep.eq([]);
  });

  it('what stands before a question only reads: every function it calls has been read by hand', () => {
    expect(reads, 'read a new one before its row is added; take out a row that is gone').to.deep.eq(READ_BEFORE_A_QUESTION);
  });

  it('THE START\'s own rule reads the transport at every press of its own, and refuses the one that would be refused', () => {
    const scene = fs.readFileSync(path.resolve(__dirname, '../..', V, 'ConsoleStartScene.vue'), 'utf8').replace(/\r\n/g, '\n');
    const asked = scene.split('startPressRefusal(').slice(1).map((rest) => rest.slice(0, rest.indexOf('});')));
    expect(asked.map((args) => args.includes('requestInProgress: transportRequestInProgress(),')),
      'the order\'s row, the bar\'s word, the press').to.deep.eq([true, true, true]);
    const free = {
      ceremony: true, shellRevealed: true, embedPresenting: false, queueArriving: false, heroActive: false, requestInProgress: false,
      deliveryPending: false,
    };
    expect(startPressRefusal('prelude', free)).to.eq(undefined);
    expect(startPressRefusal('prelude', {...free, requestInProgress: true})).to.eq('request');
  });

  it('…and every door a reason names asks: the reason is checked, never taken at its word', () => {
    const NAMED: ReadonlyArray<readonly [string, string, number]> = [
      [`${V}draft/ConsoleDraftWorkspace.vue`, 'commitSinglePick', 1],
      [`${V}draft/ConsoleDraftWorkspace.vue`, 'commitPickSet', 1],
      [`${V}draft/ConsoleDraftWorkspace.vue`, 'confirmPurchase', 1],
      [`${V}ConsoleActionComposer.vue`, 'submit', 1],
      [`${V}ConsoleBoardInput.vue`, 'onTileSelected', 2],
      [`${V}ConsoleBoardInput.vue`, 'acceptDialog', 1],
      [`${C}shell/parliamentController.ts`, 'commitStagedVote', 1],
      [`${C}shell/handSelectController.ts`, 'handSelectExecuteSingle', 1],
      [`${C}shell/handSelectController.ts`, 'confirmHandSelect', 2], // (a composer's own pick, and the server's question)
      [`${C}shell/hydroController.ts`, 'onHydroEspionagePicked', 1],
      [`${C}shell/hydroController.ts`, 'onHydroBlockadePicked', 1],
      [`${C}shell/routerController.ts`, 'onTaskSubmit', 1],
      [`${C}shell/stdProjectsController.ts`, 'submitStandardProjectPayment', 1],
      [`${C}shell/padRouterController.ts`, 'handleSectionConfirm', 1],
    ];
    expect(NAMED.filter(([file, fn, asks]) => questionsOf(file, fn) !== asks).map(([file, fn]) => `${file} ${fn}: ${questionsOf(file, fn)}`)).to.deep.eq([]);
    // (The album's refusal is written the other way round: a pre-select's sends nothing; any other is asked, then let go.)
    const pad = fs.readFileSync(path.resolve(__dirname, '../../src/client/console/shell/padRouterController.ts'), 'utf8').replace(/\r\n/g, '\n');
    expect(pad.split('declineConsoleHandPick();').length - 1, 'one way to refuse in the album').to.eq(1);
    expect(pad).to.contain('if (!handPickSends(consoleHandPickState.request) || pressMayBeSent()) {\n              declineConsoleHandPick();\n');
    // (Only a composer's pre-select sends nothing.)
    expect(handPickSends({leaving: 'none'} as never)).to.eq(false);
    for (const leaving of [undefined, 'discard', 'sale']) {
      expect(handPickSends({leaving} as never), String(leaving)).to.eq(true);
    }
    expect(handPickSends(undefined)).to.eq(true);
  });

  it('THE HYDRONETWORK\'s OFFER is locked by the door that sends its answer, right before it sends', () => {
    const doors = fs.readFileSync(path.resolve(__dirname, '../..', C, 'shell/hydroController.ts'), 'utf8').replace(/\r\n/g, '\n');
    const said = doors.split('noteHydroOfferSent(shell.playerView.waitingFor?.promptId);\n').slice(1);
    expect(said.map((next) => /^ {4}(?:if \(responses\.length === 1\) \{\n {6}submitInput\(|shell\.submitBatch\()/.test(next)),
      'the offer\'s door and the card\'s').to.deep.eq([true, true]);
    const section = fs.readFileSync(path.resolve(__dirname, '../..', V, 'ConsoleHydroSection.vue'), 'utf8');
    expect(section, 'never by the section').to.not.match(/bonusSubmitting\.value\s*=[^=]|noteHydroOfferSent\(/);
  });

  it('an automatic answer goes out only when a transport stands and nothing is on its way', () => {
    pressesCanBeMade(undefined);
    expect([pressCanBeTaken(), automaticAnswerMayLeave()], 'no transport: nothing keeps a press back, and nothing takes an answer').to.deep.eq([true, false]);
    pressesCanBeMade(() => false);
    expect(automaticAnswerMayLeave(), 'an answer on its way').to.eq(false);
    pressesCanBeMade(() => true);
    expect(automaticAnswerMayLeave()).to.eq(true);
    pressesCanBeMade(undefined);
    const src = path.resolve(__dirname, '../../src/client/console/shell');
    const body = (file: string, from: string, to: string): string => {
      const text = fs.readFileSync(path.join(src, file), 'utf8').replace(/\r\n/g, '\n');
      const at = text.indexOf(from);
      expect(at, `${file}: ${from}`).to.be.greaterThan(-1);
      return text.slice(at, text.indexOf(to, at));
    };
    expect(body('colonyController.ts', 'const colonyBonusAutoCollect = computed(', '\n  });')).to.contain('!automaticAnswerMayLeave()');
    expect(body('hydroController.ts', 'const espionagePromptDoorSignal = computed(', '\n  });')).to.contain('!automaticAnswerMayLeave()');
    const door = body('colonyController.ts', 'function openColonyBonusCollect(', '\n  }\n');
    expect(door.indexOf('if (!pressCanBeTaken()) {\n      return;'), 'the door waits before it reads the cube as collected')
      .to.be.within(0, door.indexOf('colonyBonusCollected.value ='));
  });

  it('a press is asked of the funnel\'s own check, and the gate that takes it reads the same one', () => {
    const transport = path.resolve(__dirname, '../../src/client/console/transport');
    const gate = fs.readFileSync(path.join(transport, 'pressGate.ts'), 'utf8');
    expect(gate).to.match(/export function pressMayBeSent\(\): boolean \{\s+if \(pressCanBeTaken\(\)\) \{\s+return true;/);
    expect(gate).to.contain('registerInputAbsorber(PRESS_GATE_ABSORBER, () => !pressCanBeTaken(),');
    expect(fs.readFileSync(path.join(transport, 'gameTransport.ts'), 'utf8'), 'the transport lends its one check, and the run that keeps it busy')
      .to.contain('pressesCanBeMade(() => liveSubmit.value === undefined, () => liveSubmit.value?.scope);');
  });

  describe('the gate', () => {
    afterEach(() => pressesCanBeMade(undefined));
    /** One press of the pad: what its door was told, and who is said to have taken it. */
    const pressed = (): {sent: boolean, absorbedBy: ReadonlyArray<string>} => {
      beginInputDispatch();
      const sent = pressMayBeSent();
      return {sent, absorbedBy: endInputDispatch()};
    };

    it('takes a press only while another answer is on its way, and says its name', () => {
      let free = true;
      pressesCanBeMade(() => free);
      expect(pressed()).to.deep.eq({sent: true, absorbedBy: []});
      free = false;
      expect(pressed()).to.deep.eq({sent: false, absorbedBy: ['answer-on-its-way']});
      free = true;
      expect(pressed(), 'free again: the very next press goes').to.deep.eq({sent: true, absorbedBy: []});
    });

    it('is heard by an automatic answer that asked before the transport stood, and after it stopped', () => {
      pressesCanBeMade(undefined);
      const free = shallowRef(true);
      const automatic = computed(() => pressCanBeTaken());
      expect(automatic.value, 'nothing is on its way').to.eq(true);
      pressesCanBeMade(() => free.value);
      free.value = false;
      expect(automatic.value).to.eq(false);
      free.value = true;
      expect(automatic.value).to.eq(true);
      free.value = false;
      pressesCanBeMade(undefined);
      expect(automatic.value).to.eq(true);
    });

    it('with no transport standing nothing is on its way', () => {
      pressesCanBeMade(undefined);
      expect(pressed()).to.deep.eq({sent: true, absorbedBy: []});
      expect(runKeepingPressesBack()).to.eq(undefined);
    });

    it('what moves under it is the submit that keeps the transport busy — and nothing once it stops', () => {
      const submit = {id: 'submit#1'} as unknown as FlowScope;
      pressesCanBeMade(() => false, () => submit);
      expect(runKeepingPressesBack()).to.eq(submit);
      pressesCanBeMade(undefined);
      expect(runKeepingPressesBack()).to.eq(undefined);
    });
  });

  /** One script of a spec's own, read as a controller's file. */
  const read = (text: string, name = 'door.ts'): Array<string> => {
    const script = scriptOf(path.resolve(__dirname, '../..', name), text);
    return pressPointsOf(script === undefined ? [] : [script]).points.map((point) => `${point.kind} ${point.what} ${point.asked}`);
  };

  describe('how a point is read', () => {
    it('the question before the first write; a `const` and an `if` that returns may stand before it', () => {
      expect(read('function door() {\n  const a = read();\n  if (a === 0) {\n    return;\n  }\n  if (!pressMayBeSent()) {\n    return;\n  }\n  close();\n  shell.submit(a);\n}'))
        .to.deep.eq(['send submit true']);
    });
    it('a write before the question is a write before it', () => {
      expect(read('function door() {\n  close();\n  if (!pressMayBeSent()) {\n    return;\n  }\n  shell.submit(1);\n}')).to.deep.eq(['send submit false']);
    });
    it('a `let`, an assignment, or an `if` that goes on is not quiet', () => {
      for (const write of ['let a = 1;', 'x.value = 1;', 'if (a) {\n    close();\n  }', 'if (a) {\n    return;\n  } else {\n    close();\n  }']) {
        expect(read(`function door() {\n  ${write}\n  if (!pressMayBeSent()) {\n    return;\n  }\n  shell.submit(1);\n}`), write).to.deep.eq(['send submit false']);
      }
    });
    it('an answer nobody reads is no question', () => {
      for (const asked of ['pressMayBeSent();', 'const free = pressMayBeSent();', 'if (pressMayBeSent()) {\n    return;\n  }',
        'if (!pressMayBeSent()) {\n    close();\n  }', 'if (!pressMayBeSent() && busy) {\n    return;\n  }']) {
        expect(read(`function door() {\n  ${asked}\n  shell.submit(1);\n}`), asked).to.deep.eq(['send submit false']);
      }
    });
    it('what a quiet statement calls is collected: a const\'s value and an early return\'s condition, a callback passed on — never its branch', () => {
      const script = scriptOf(path.resolve(__dirname, '../..', 'door.ts'), 'function door() {\n  const a = first(list.find((x) => second(x)));\n' +
        '  const later = () => third();\n  if (fourth(a)) {\n    fifth();\n    return;\n  }\n  if (!pressMayBeSent()) {\n    return;\n  }\n  sixth();\n  shell.submit(a);\n}');
      expect(pressPointsOf(script === undefined ? [] : [script]).reads).to.deep.eq(['find', 'first', 'fourth', 'second']);
    });
    it('a question in ANOTHER branch does not cover this one; one in its own block does', () => {
      expect(read('function door(a) {\n  if (a) {\n    if (!pressMayBeSent()) {\n      return;\n    }\n    open();\n  }\n  shell.submit(1);\n}'))
        .to.deep.eq(['send submit false']);
      expect(read('function door(a) {\n  switch (a) {\n  case 1:\n    if (!pressMayBeSent()) {\n      return;\n    }\n    lock();\n    shell.submit(1);\n    return;\n  case 2:\n    shell.submitBatch([1]);\n  }\n}'))
        .to.deep.eq(['send submit true', 'send submitBatch false']);
    });
    it('a helper is covered by its callers — all of them, or none', () => {
      const helper = 'function helper() {\n  close();\n  shell.submit(1);\n}\n';
      const asks = 'function one() {\n  if (!pressMayBeSent()) {\n    return;\n  }\n  helper();\n}\n';
      expect(read(helper + asks)).to.deep.eq(['send submit true']);
      expect(read(helper + asks + 'function two() {\n  helper();\n}\n')).to.deep.eq(['send submit false']);
      expect(read(helper), 'nobody calls it: a template does, it is the door').to.deep.eq(['send submit false']);
      expect(read(helper + 'helper();\n'), 'called at the script\'s own level').to.deep.eq(['send submit false']);
    });
    it('…and a helper that only calls itself is covered by nobody', () => {
      expect(read('function a() {\n  b();\n}\nfunction b() {\n  a();\n  shell.submit(1);\n}')).to.deep.eq(['send submit false']);
    });
    it('a lock, an event and an arm are points; a cell\'s own function of the same name is not', () => {
      expect(read('function door() {\n  submitting.value = true;\n  emit(\'submit\', 1);\n}')).to.deep.eq(['lock submitting.value false', 'send emit submit false']);
      for (const lock of ['bonusSubmitting.value = true', 'state.tenderBusy = instance', 'orderSealed.value = !free', 'offerSent.value = {question}']) {
        expect(read(`function door() {\n  ${lock};\n}`), lock).to.deep.eq([`lock ${lock.slice(0, lock.indexOf(' ='))} false`]);
      }
      for (const rest of ['bonusSubmitting.value = false', 'state.tenderBusy = undefined', 'state.sent = null', 'label = busyWord']) {
        expect(read(`function door() {\n  ${rest};\n}`), rest).to.deep.eq([]);
      }
      expect(read('const arm = onPressUnlanded(\'x\', undo, 1);\nexport function armIt() {\n  arm.raise();\n}\nfunction door() {\n  armIt();\n}'))
        .to.deep.eq(['arm armIt false']);
      expect(read('function door() {\n  submitting.value = false;\n  emit(\'close\');\n  cancelPlacement();\n}')).to.deep.eq([]);
      expect(read('import {cancelPlacement} from \'@/client/console/transport/gameTransport\';\nfunction door() {\n  cancelPlacement();\n}'))
        .to.deep.eq(['send cancelPlacement false']);
    });
    it('a component\'s script is read as one', () => {
      expect(read('<template><i /></template>\n<script setup vapor lang="ts">\nfunction door() {\n  emit(\'submit-batch\', []);\n}\n</script>', 'door.vue'))
        .to.deep.eq(['send emit submit-batch false']);
    });
  });
});
