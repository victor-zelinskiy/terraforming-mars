import {expect} from 'chai';
import {Phase} from '@/common/Phase';
import {SpaceModel} from '@/common/models/SpaceModel';
import {TileType} from '@/common/TileType';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {
  descendWorkspaceFrame, enterWorkspace, resetWorkspaceStack, resumeStackFromBoard, stackYieldedToBoard, workspaceFrameYielded,
  workspaceStackState, yieldStackToBoard,
} from '@/client/console/consoleWorkspaceStack';
import {abortRemotePlacements, remoteLandingOwed, remotePlacementState, stageRemotePlacements} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {clearRemoteRevealHolds} from '@/client/console/tilePlacement/remoteRevealHold';
import {noteSittingRise, SITTING_RISE_NET_MS, sittingRiseOwed, sittingRiseStood} from '@/client/console/parliament/sittingRise';
import {waitScreenOwedQuiet} from '@/client/console/screenHandoff';
import {createWorkspaceController, WorkspacePort} from '@/client/console/shell/workspaceController';
import {createRouterController, RouterPort} from '@/client/console/shell/routerController';
import {ConsoleTask} from '@/client/console/consoleTaskRouter';
import {handoffPendingEntries} from '@/client/console/shell/shellFlowState';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {parliamentFlow, resetParliamentFlow} from '@/client/console/parliament/consoleParliamentFlow';

/*
 * THE SITTING IS NEVER A LOOK THAT STOOD ASIDE BEFORE IT ROSE (FREEZE ZERO · #215 — the bottle's game ap0:795, read
 * whole: a WAIT CYCLE that only the rise's net broke).
 *
 * The road, read in the bottle at the doors themselves: the player looked into the Parliament («Отправить делегата» —
 * a lateral look, `anchor: always`, at `configure`); a placement took the board and the look stepped ASIDE for it
 * (`yieldStackToBoard` — the kind declares it for the sitting's own tile); the answer done, the yielded stack's return
 * waited for another seat's tile. The generation ended into its sitting (+33.694 s), and four waits closed a circle:
 * the return kept the look aside until the tile landed; the tile parked for the sitting on its way up
 * (`boardCoverTerms` ⊃ `sitting-rise`); the rise stood until the sitting stood; and every door into the sitting refused
 * while a Parliament frame stood aside for the board (#138's one-instance rule — the plate's A at +46.186 s:
 * `enterWorkspaceAfterHandoff refused parliament anywhere=true`; the phase's gate: `stackYieldedToBoard`). Only the
 * rise's net broke it, to the millisecond (+48.694 s, fifteen seconds after its seed), and said nothing — the game's
 * record read `records: []`.
 *
 * The law: while the sitting rises, a Parliament frame standing aside for the board never hosted it — the phase
 * supersedes it at every door, the return that waited to bring it back is void with it, and the door enters the
 * sitting at once. #138's rule keeps a frame that IS the sitting (entered for the phase, or one the sitting stood up
 * in). And a door the rule still refuses leaves the rise to the console: its net is then a ceiling that is SAID.
 *
 * Real modules — the stack, the landing, the rise, the director's wait, the workspace and router controllers' own doors
 * over stub ports — on the kernel's manual clock; nothing is mounted (the section's «the sitting stands» edge is
 * `sittingRiseStood`, called where the section would).
 */
function space(id: string, over: Partial<SpaceModel> = {}): SpaceModel {
  return {id, x: 0, y: 0, spaceType: 'land', bonus: [], ...over} as unknown as SpaceModel;
}

function view(sitting: boolean): PlayerViewModel {
  return {
    game: {generation: 1, phase: sitting ? Phase.PARLIAMENT : Phase.ACTION, parliament: sitting ? {phase: {generation: 1, step: 'winner', final: false}} : {}},
    thisPlayer: {color: 'red'},
  } as unknown as PlayerViewModel;
}

async function microtasks(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

async function advance(clock: ManualFlowClock, ms: number): Promise<void> {
  for (let t = 0; t < ms; t += 16) {
    clock.advance(Math.min(16, ms - t));
    await microtasks();
  }
}

const PHASE_ANCHOR = {anchor: {type: 'phase' as const, phase: Phase.PARLIAMENT}};
const GATE = {kind: 'parliamentPhase', stage: 'assembly'} as unknown as ConsoleTask;

describe('the sitting is never a look that stood aside before it rose (#215)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(60_000);
  let clock: ManualFlowClock;
  const warns: Array<string> = [];
  const realWarn = console.warn;
  const realLog = console.log;
  const riseCeilings = (): Array<string> => warns.filter((line) => line.includes('[wait-graph] ceiling sitting-rise'));
  const returnCeilings = (): Array<string> => warns.filter((line) => line.includes('[wait-graph] ceiling quiet:board-beat-settle'));
  const live = (): Array<string> => workspaceStackState.frames.map((f) => `${f.kind}:${f.anchor.type}`);

  /** The doors as the shell wires them: the workspace controller's entry, the router's gate on top of it. */
  function doors() {
    const workspace = createWorkspaceController({
      playerView: view(true),
      frameAnchorIsDead: () => false,
      restoreDeferredTask: () => undefined,
    } as unknown as WorkspacePort);
    const router = createRouterController({
      playerView: view(true),
      restoreParkedWorkspace: workspace.restoreParkedWorkspace,
      enterWorkspaceAfterHandoff: workspace.enterWorkspaceAfterHandoff,
    } as unknown as RouterPort);
    return {plate: () => workspace.enterWorkspaceAfterHandoff('parliament', PHASE_ANCHOR), gate: () => router.openShellTaskSurface(GATE)};
  }

  /**
   * The field's road up to the door: a LOOK into the Parliament at `configure`, stepped aside for a placement; the
   * response that runs the sitting; another seat's tile parked for the rise; the yielded stack's return waiting for it
   * (the placement controller's own wait — `resumeYieldedStackOverQuietBoard`).
   */
  async function lookAsideWhileTheSittingRises(): Promise<{returned: () => boolean}> {
    enterWorkspace('parliament');
    descendWorkspaceFrame('parliament', '', 'Send a delegate');
    expect(yieldStackToBoard(), 'the look steps aside for the placement — the kind yields to the board').is.true;
    noteSittingRise(view(false), view(true));
    expect(sittingRiseOwed(), 'the response that ran the sitting: it rises').is.true;
    stageRemotePlacements([space('61')], [space('61', {tileType: TileType.CITY, color: 'blue'})], {gamePhase: 'action'});
    await advance(clock, 400);
    expect(remotePlacementState.waitingForBoard, 'another seat\'s tile parks for the board the rise covers').is.true;
    let resumed = false;
    void waitScreenOwedQuiet('board-beat-settle', {ignoreReasons: ['animation']}, {
      alive: () => stackYieldedToBoard(), maxMs: 45_000,
    }).then(() => {
      if (stackYieldedToBoard()) {
        resumed = resumeStackFromBoard();
      }
    });
    await advance(clock, 400);
    return {returned: () => resumed};
  }

  beforeEach(() => {
    resetWorkspaceStack();
    handoffPendingEntries.clear();
    warns.splice(0);
    console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
    // (The stack's verb trail and the landing's breadcrumbs are not this spec's to read.)
    console.log = () => undefined;
    clock = createManualClock(0);
    setFlowClock(clock);
  });

  afterEach(async () => {
    console.warn = realWarn;
    console.log = realLog;
    abortRemotePlacements();
    clearRemoteRevealHolds();
    sittingRiseStood();
    resetWorkspaceStack();
    resetParliamentFlow();
    handoffPendingEntries.clear();
    await microtasks();
    clock.advance(120_000);
    await microtasks();
    setFlowClock(undefined);
  });

  it('the PLATE\'s door: the look aside is superseded, the sitting stands for its phase at the press, the return is void', async () => {
    const road = await lookAsideWhileTheSittingRises();
    doors().plate();
    expect(live(), 'the sitting stands — for its PHASE, at the press').deep.eq(['parliament:phase']);
    expect(workspaceFrameYielded('parliament'), 'the look aside is gone with it').is.false;
    expect(stackYieldedToBoard(), 'nothing stands aside for the board').is.false;
    // The section stands the sitting up (its own edge): the rise is over, nothing of it is left to a net.
    sittingRiseStood();
    await advance(clock, SITTING_RISE_NET_MS + 2_000);
    expect(road.returned(), 'the void return brings nothing back over the sitting').is.false;
    expect(live(), 'one Parliament — the sitting').deep.eq(['parliament:phase']);
    expect(riseCeilings(), 'no net did the flow\'s work').deep.eq([]);
    expect(returnCeilings()).deep.eq([]);
  });

  it('the PHASE\'s gate: the same law — the look aside is no sitting, the gate enters it', async () => {
    await lookAsideWhileTheSittingRises();
    doors().gate();
    expect(live(), 'the gate enters the sitting for its phase').deep.eq(['parliament:phase']);
    expect(stackYieldedToBoard()).is.false;
  });

  it('the cycle as it stood is gone: no door is left refused until the net, and the stale look never comes back to host the sitting', async () => {
    // The field's order: the press comes twelve seconds into the rise, the net would have come at fifteen.
    const road = await lookAsideWhileTheSittingRises();
    await advance(clock, 12_000);
    expect(sittingRiseOwed(), 'still rising').is.true;
    expect(remoteLandingOwed(), 'the tile still waits for the rise').is.true;
    doors().plate();
    expect(live()).deep.eq(['parliament:phase']);
    sittingRiseStood();
    await advance(clock, 6_000);
    expect(road.returned(), 'never the look\'s `always` frame over the sitting').is.false;
    expect(live().filter((f) => f === 'parliament:always'), 'no look on the stack').deep.eq([]);
    expect(riseCeilings()).deep.eq([]);
  });

  it('a look aside OVER a phase root (generation 1: the start still owed): the look goes, the root comes back, and the sitting stands over it — the stack it would have found', async () => {
    enterWorkspace('start', {anchor: {type: 'phase', phase: 'start'}});
    enterWorkspace('parliament');
    expect(live(), 'the look stands over the surviving start').deep.eq(['start:phase', 'parliament:always']);
    expect(yieldStackToBoard(), 'a placement: the stack steps aside whole').is.true;
    noteSittingRise(view(false), view(true));
    doors().plate();
    expect(stackYieldedToBoard(), 'nothing is left aside to come back over the sitting').is.false;
    expect(live(), 'the start back at the root, the sitting over it').deep.eq(['start:phase', 'parliament:phase']);
  });

  it('#138 HOLDS — a sitting ENTERED for its phase and standing aside for the board is never superseded: the door adds nothing beside it', async () => {
    enterWorkspace('parliament', PHASE_ANCHOR);
    sittingRiseStood();
    expect(yieldStackToBoard(), 'the sitting steps aside for the winner\'s tile').is.true;
    doors().plate();
    doors().gate();
    expect(live(), 'no second Parliament over the placement').deep.eq([]);
    expect(workspaceFrameYielded('parliament'), 'the sitting is still aside, coming back by its own door').is.true;
  });

  it('#138 HOLDS while it rises too — a frame entered for the phase IS the sitting, whatever the rise says', async () => {
    enterWorkspace('parliament', PHASE_ANCHOR);
    expect(yieldStackToBoard()).is.true;
    noteSittingRise(view(false), view(true));
    doors().plate();
    expect(live(), 'refused — the sitting aside is the sitting').deep.eq([]);
    expect(workspaceFrameYielded('parliament')).is.true;
  });

  it('#138 HOLDS for a look the sitting STOOD UP in: once it has stood, the frame aside is the sitting', async () => {
    enterWorkspace('parliament');
    noteSittingRise(view(false), view(true));
    sittingRiseStood(); // the section, mounted in the look, stood the sitting up
    expect(yieldStackToBoard(), 'its world trip steps aside').is.true;
    doors().plate();
    doors().gate();
    expect(live(), 'no fresh sitting stands up beside the one away on its trip').deep.eq([]);
    expect(workspaceFrameYielded('parliament')).is.true;
  });

  it('a door REFUSED while the sitting rises leaves the rise to the console: its net is a ceiling that is said — once', async () => {
    // A Parliament frame stands (live) and no sitting stands up in it: the press is refused by the one-instance rule.
    enterWorkspace('parliament');
    noteSittingRise(view(false), view(true));
    doors().plate();
    expect(live(), 'refused — a Parliament already stands').deep.eq(['parliament:always']);
    await advance(clock, SITTING_RISE_NET_MS + 1_000);
    expect(sittingRiseOwed(), 'the net gave the board back').is.false;
    expect(riseCeilings(), 'the net did the flow\'s work — and says so').to.have.length(1);
    expect(riseCeilings()[0]).to.include('(sittingRise: a Parliament frame stands with no sitting up)');
    expect(riseCeilings()[0]).to.include('«the sitting stands» did not come in 15000 ms');
    expect(riseCeilings()[0], 'a defect: no reason excuses it').not.to.include('(planned:');
  });

  /*
   * #275 — THE PLAYER READS IN THE PARLIAMENT WHILE THE SITTING RISES (the autopilot's browser game 192014, run
   * 47588317840: a look into the Parliament, its own effects open — «Другие эффекты» — through the rise; the door into
   * the sitting refused by the one-instance rule, and fifteen seconds later the net's ceiling filed a defect. Three B
   * later the sitting stood in that very look). A live Parliament whose stage is the player's reading hosts the sitting
   * itself on its browse edge: no refusal, no line — the time is the player's.
   */
  it('a LIVE Parliament the player READS in is no refused door: the sitting rises in it on their browse edge, and nothing is said (#275)', async () => {
    enterWorkspace('parliament');
    parliamentFlow.stage = 'effects'; // the player's own effects, a dossier open
    noteSittingRise(view(false), view(true));
    doors().plate();
    expect(live(), 'the reading stands — the door adds nothing beside it').deep.eq(['parliament:always']);
    await advance(clock, SITTING_RISE_NET_MS + 1_000);
    expect(riseCeilings(), 'the player\'s reading is no defect').deep.eq([]);
    // (…and the same live frame in its BROWSE layer with no sitting up IS a refusal — the row above: the section owed it.)
  });

  it('a rise nobody asked to see is the player\'s to leave behind its plate: the net gives the board back, and nothing is said', async () => {
    noteSittingRise(view(false), view(true));
    await advance(clock, SITTING_RISE_NET_MS + 1_000);
    expect(sittingRiseOwed(), 'the board is given back at the net').is.false;
    expect(riseCeilings(), 'the designed release («left behind its plate»)').deep.eq([]);
  });

  it('a refused door whose sitting then stands owes nothing: the wait is met, no line', async () => {
    enterWorkspace('parliament');
    noteSittingRise(view(false), view(true));
    doors().plate();
    await advance(clock, 2_000);
    sittingRiseStood();
    await advance(clock, SITTING_RISE_NET_MS);
    expect(riseCeilings()).deep.eq([]);
  });
});
