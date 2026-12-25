/*
 * A BEAT IS NEVER SET ASIDE — B IS `none` THERE, AT EVERY DOOR THAT PARKS (FREEZE ZERO — the frame machine's
 * `executing.away` / `completing.away`).
 *
 * The commit boundary's law (`consoleWorkspaceFlow.backVerbFor`): during a beat in flight (`executing` · `completing`)
 * and on a terminal verdict B is `none` — it absorbs, nothing folds; a completing flow LEAVES by its conclusion, it is
 * never set aside. Three doors parked the stack for the player WITHOUT asking that verb:
 *  ① the collapse OWED on flying tokens (`workspaceController.collapseWorkspace`): a B pressed while a band surface
 *    still carried tokens was replayed when they landed — on whatever the frame had become meanwhile (a terminal
 *    project confirmed under the token: `completing`; the sitting's walk gone on to its results: `verdict`), or on a
 *    screen that stood up after the frame it was pressed on had concluded;
 *  ② B on a hosted hand step (`padRouterController.handleSectionBack`): «minimize the whole host», whatever the step's
 *    phase;
 *  ③ B on a live shell task (the same handler): «minimize», whatever the phase.
 * A parked beat is what made the frame machine's `executing.away` / `completing.away` reachable — and through the
 * beat's lease, a refused press then rolled an AWAY frame back (`{"executing":"away"} → configure`).
 *
 * Each door now asks the stack's own verb at the moment it would park (`workspaceSetAsideRefused`); an owed collapse
 * whose frame entered a beat or concluded is DROPPED, said in the trail, never replayed later. The control rows keep
 * the doors honest the other way: where B is «свернуть» they still park.
 *
 * Real modules — the stack, the frame machine, the tokens' registry, the lease, the workspace and pad-router
 * controllers' own doors over stub ports — on the kernel's manual clock; nothing is mounted.
 */
import {expect} from 'chai';
import {effectScope, EffectScope} from 'vue';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {FRAME_BEAT_MAX_MS} from '@/client/console/consoleWorkspaceFrame';
import {
  descendWorkspaceFrame, enterWorkspace, popWorkspaceFrame, pushWorkspaceFrame, resetWorkspaceStack, setWorkspaceFramePhase,
  workspaceFramePhase, workspaceFrameScope, workspaceStackState, workspaceVerbTrail, WorkspaceFrameKind,
} from '@/client/console/consoleWorkspaceStack';
import {oweSurfaceTokens, settleSurfaceDebt} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {announceSubmitTicket, SubmitSettle, SubmitTicket} from '@/client/console/transport/submitTicket';
import {createWorkspaceController, WorkspacePort} from '@/client/console/shell/workspaceController';
import {createPadRouterController, PadRouterPort} from '@/client/console/shell/padRouterController';
import {flowTrace, resetFlowTrace} from '@/client/console/kernel/flowTrace';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {takeUpQuestion} from '@/client/console/setAside';

const VIEW = {game: {generation: 1}, thisPlayer: {color: 'red'}} as unknown as PlayerViewModel;

async function microtasks(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

/** The presses a row announced — each ended in `afterEach` whatever the row's verdict (a ticket left on the wire is module state). */
const presses: Array<(status: SubmitSettle['status']) => void> = [];

function ticket(): {ticket: SubmitTicket, settle: (status: SubmitSettle['status']) => void} {
  let resolve: (settle: SubmitSettle) => void = () => {};
  const settled = new Promise<SubmitSettle>((r) => {
    resolve = r;
  });
  const settle = (status: SubmitSettle['status']) => resolve({id: 'submit#beat', status});
  presses.push(settle);
  return {ticket: {accepted: true, id: 'submit#beat', settled}, settle};
}

/** The frame machine's state value (`{"executing":"onStage"}`) — the scope's detail, wherever the frame stands. */
const machine = (kind: WorkspaceFrameKind): string => workspaceFrameScope(kind)?.detail ?? '';
const parked = (): Array<string> => workspaceStackState.parked.map((f) => `${f.kind}:${f.phase}`);
const live = (): Array<string> => workspaceStackState.frames.map((f) => `${f.kind}:${f.phase}`);
/** The frame machine's moves of `kind` (`{"executing":"away"} → configure`). */
const moves = (kind: WorkspaceFrameKind): Array<string> =>
  flowTrace().filter((r) => r.kind === 'state' && r.scope.startsWith(`frame:${kind}#`)).map((r) => r.detail);
/** …of them, the ones into or out of an AWAY substate. */
const awayMoves = (kind: WorkspaceFrameKind): Array<string> => moves(kind).filter((m) => m.includes('away'));
/** The whole picture of a frame, read at once — a red row shows all of it, not its first difference. */
const picture = (kind: WorkspaceFrameKind) => ({parked: parked(), machine: machine(kind), away: awayMoves(kind)});

describe('a beat is never set aside — B is `none` there, at every door that parks', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(30_000);
  let clock: ManualFlowClock;
  let es: EffectScope;
  const surfaces: Array<HTMLElement> = [];
  const warn = console.warn;

  /** The doors as the shell wires them: the pad's B over the workspace controller's collapse. */
  function doors(task?: {kind: string}) {
    const workspace = createWorkspaceController({
      playerView: VIEW,
      finishedOverFreeTurn: () => false, finishedUnderAnotherQuestion: () => false,
      handAlbumParked: false,
      collapseWithHandGather: async () => undefined,
    } as unknown as WorkspacePort);
    const pad = es.run(() => createPadRouterController({
      handPickActive: false,
      playPickActive: false,
      pendingPlayCard: undefined,
      colonyFocusOpen: false,
      colonyRosterOutgoing: undefined,
      colonyCancellable: false,
      shellTaskActive: task !== undefined,
      shellTask: task,
      collapseWorkspace: () => workspace.collapseWorkspace(),
    } as unknown as PadRouterPort))!;
    return {workspace, pad};
  }

  /** A band surface (`.con-ws`) a host still owes tokens — what the collapse waits for. */
  function carryingSurface(host: string): HTMLElement {
    const el = document.createElement('section');
    el.className = 'con-ws';
    document.body.appendChild(el);
    surfaces.push(el);
    oweSurfaceTokens(host, el);
    return el;
  }

  beforeEach(() => {
    resetWorkspaceStack();
    resetFlowTrace();
    clock = createManualClock(0);
    setFlowClock(clock);
    es = effectScope();
    // (The stack's beat lines, the bound's expiry and Vue's «no instance» note for the pad's hooks are not read here.)
    console.warn = () => undefined;
  });

  afterEach(async () => {
    for (const settle of presses.splice(0)) {
      settle('applied');
    }
    settleSurfaceDebt('spec:wave');
    for (const el of surfaces.splice(0)) {
      el.remove();
    }
    await microtasks();
    es.stop();
    takeUpQuestion('answered');
    resetWorkspaceStack();
    setFlowClock(undefined);
    console.warn = warn;
  });

  describe('① the collapse owed on flying tokens', () => {
    it('a frame that entered its COMPLETING beat before the tokens landed is not parked — the owed B is dropped, said in the trail, and never replayed', async () => {
      const {workspace} = doors();
      // «Свернуть» on the standard projects' browse (Proven Methods — the prompt's own minimize) while a token is
      // still on the surface: the collapse is OWED.
      enterWorkspace('standard-projects');
      carryingSurface('spec:wave');
      workspace.collapseWorkspace();
      expect(parked(), 'owed, not made: the surface still carries its token').deep.eq([]);
      // A on a terminal project before the token lands: the wire, then the result leaving.
      setWorkspaceFramePhase('standard-projects', 'executing');
      setWorkspaceFramePhase('standard-projects', 'completing');
      expect(workspaceFramePhase('standard-projects'), 'PREMISE: the beat stands when the owed B comes due').eq('completing');
      expect(machine('standard-projects')).eq('{"completing":"onStage"}');
      settleSurfaceDebt('spec:wave');
      await microtasks();
      expect(picture('standard-projects'), 'a completing flow LEAVES by its conclusion — it is never set aside: the beat stays on stage')
        .deep.eq({parked: [], machine: '{"completing":"onStage"}', away: []});
      expect(workspaceVerbTrail(), 'the drop is said in the trail').match(/owed collapse dropped — «standard-projects» stands in «completing» \(B is none\)/);
      // …and NEVER REPLAYED: the beat ends (its bound, here) and the frame stands at a place again — nothing parks it.
      clock.advance(FRAME_BEAT_MAX_MS);
      await microtasks();
      expect(workspaceFramePhase('standard-projects'), 'PREMISE: the frame stands at a place again').eq('committed');
      expect(parked(), 'the dropped B does not come back').deep.eq([]);
    });

    it('a frame whose walk went on to its terminal VERDICT before the tokens landed is not parked (B is `none` on a verdict)', async () => {
      const {workspace} = doors();
      // «Свернуть» on the sitting's reward page while the seat's wave flies; the walk goes on to the results.
      enterWorkspace('parliament');
      setWorkspaceFramePhase('parliament', 'committed');
      carryingSurface('spec:wave');
      workspace.collapseWorkspace();
      expect(parked(), 'owed').deep.eq([]);
      setWorkspaceFramePhase('parliament', 'verdict');
      expect(workspaceFramePhase('parliament'), 'PREMISE: the verdict stands when the owed B comes due').eq('verdict');
      settleSurfaceDebt('spec:wave');
      await microtasks();
      expect({parked: parked(), live: live()}, 'a verdict has no decision to keep alive: B is not on offer there')
        .deep.eq({parked: [], live: ['parliament:verdict']});
      expect(workspaceVerbTrail()).match(/owed collapse dropped — «parliament» stands in «verdict» \(B is none\)/);
    });

    it('an owed collapse whose frame CONCLUDED meanwhile never parks the screen that stood up next', async () => {
      const {workspace} = doors();
      enterWorkspace('standard-projects');
      setWorkspaceFramePhase('standard-projects', 'committed');
      carryingSurface('spec:wave');
      workspace.collapseWorkspace();
      expect(parked(), 'owed').deep.eq([]);
      // The flow concludes (it LEAVES), and the next question stands a screen up before the last token lands.
      popWorkspaceFrame('spec:conclusion');
      enterWorkspace('colonies');
      expect(live(), 'PREMISE: the frame the B was pressed on is gone, another screen stands').deep.eq(['colonies:browse']);
      settleSurfaceDebt('spec:wave');
      await microtasks();
      expect({parked: parked(), live: live()}, 'the B was pressed on a frame that is over — it is not the next screen\'s')
        .deep.eq({parked: [], live: ['colonies:browse']});
      expect(workspaceVerbTrail()).match(/owed collapse dropped — «standard-projects» left the stand it was asked on/);
    });

    it('CONTROL — a frame still standing past its commit when the tokens land IS parked (the owed B is «свернуть»)', async () => {
      const {workspace} = doors();
      enterWorkspace('parliament');
      setWorkspaceFramePhase('parliament', 'committed');
      carryingSurface('spec:wave');
      workspace.collapseWorkspace();
      expect(parked()).deep.eq([]);
      settleSurfaceDebt('spec:wave');
      await microtasks();
      expect(parked()).deep.eq(['parliament:committed']);
    });
  });

  describe('② B on a hosted hand step', () => {
    /** `[start, hand]` — the start's play-from-hand step, the card composed and confirmed: `executing`, LEASED. */
    function hostedStepInItsBeat(): {settle: (status: SubmitSettle['status']) => void} {
      enterWorkspace('start', {anchor: {type: 'phase', phase: 'start'}});
      setWorkspaceFramePhase('start', 'committed');
      pushWorkspaceFrame({kind: 'hand', subject: '', stage: '', phase: 'browse', serves: ['projectCard', 'handSelect'], anchor: {type: 'always'}, overlay: false});
      descendWorkspaceFrame('hand', 'Spec Card', 'Play');
      const press = ticket();
      // (The confirm: the commit boundary and the submit in ONE synchronous stretch — the beat is leased to the press.)
      setWorkspaceFramePhase('hand', 'executing');
      announceSubmitTicket(press.ticket);
      return press;
    }

    it('a step in its beat is not set aside: B is absorbed, the beat stays on stage, and a refused press rolls it back ON STAGE', async () => {
      const {pad} = doors({kind: 'projectCard'});
      const press = hostedStepInItsBeat();
      expect(live(), 'PREMISE: the hosted step stands in its beat').deep.eq(['start:committed', 'hand:executing']);
      expect(machine('hand')).eq('{"executing":"onStage"}');
      pad.handleSectionBack();
      const afterB = picture('hand');
      const trail = workspaceVerbTrail();
      press.settle('refused');
      await microtasks();
      // (One picture: B absorbed with the beat on stage, then the refused press put back ON STAGE by its lease — no
      //  away move, neither the beat's nor its rollback's.)
      expect({afterB, afterRefusal: {...picture('hand'), phase: workspaceFramePhase('hand')}}, 'B is `none` during a beat in flight — nothing folds')
        .deep.eq({
          afterB: {parked: [], machine: '{"executing":"onStage"}', away: []},
          afterRefusal: {parked: [], machine: 'configure', away: [], phase: 'configure'},
        });
      expect(trail).match(/B on the hosted hand step refused — «hand» stands in «executing» \(B is none\)/);
    });

    it('CONTROL — B on the step at its browse layer minimizes the whole host', () => {
      const {pad} = doors({kind: 'projectCard'});
      enterWorkspace('start', {anchor: {type: 'phase', phase: 'start'}});
      setWorkspaceFramePhase('start', 'committed');
      pushWorkspaceFrame({kind: 'hand', subject: '', stage: '', phase: 'browse', serves: ['projectCard', 'handSelect'], anchor: {type: 'always'}, overlay: false});
      pad.handleSectionBack();
      expect(parked()).deep.eq(['start:committed', 'hand:browse']);
    });
  });

  describe('③ B on a live shell task', () => {
    it('the hand answering the question in its beat is not set aside: B is absorbed, and a refused press rolls it back ON STAGE', async () => {
      const {pad} = doors({kind: 'projectCard'});
      enterWorkspace('hand');
      descendWorkspaceFrame('hand', 'Spec Card', 'Play');
      const press = ticket();
      setWorkspaceFramePhase('hand', 'executing');
      announceSubmitTicket(press.ticket);
      expect(live(), 'PREMISE: the hand stands alone in its beat, the question live').deep.eq(['hand:executing']);
      expect(machine('hand')).eq('{"executing":"onStage"}');
      pad.handleSectionBack();
      const afterB = picture('hand');
      const trail = workspaceVerbTrail();
      press.settle('refused');
      await microtasks();
      expect({afterB, afterRefusal: {...picture('hand'), phase: workspaceFramePhase('hand')}}, 'B is `none` during a beat in flight — nothing folds')
        .deep.eq({
          afterB: {parked: [], machine: '{"executing":"onStage"}', away: []},
          afterRefusal: {parked: [], machine: 'configure', away: [], phase: 'configure'},
        });
      expect(trail).match(/B on a shell task refused — «hand» stands in «executing» \(B is none\)/);
    });

    it('CONTROL — B on the question\'s hand at its browse layer minimizes it', () => {
      const {pad} = doors({kind: 'projectCard'});
      enterWorkspace('hand');
      pad.handleSectionBack();
      expect(parked()).deep.eq(['hand:browse']);
    });
  });
});
