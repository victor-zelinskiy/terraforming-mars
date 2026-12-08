/*
 * @console-shared LIVE — console native stands on this file.
 *
 * «КЛЕТКА ОТДАЁТ ВЫБРАННЫЙ РЕСУРС» — Amazonis Planitia's «a standard resource of your choice» cells (E3, E9, K3;
 * phase 1 of the board's adaptation, `docs/claude/amazonis-planitia-phase-1.md` § the standard-resource cell).
 *
 * THE GAP IT CLOSES. Every other printed stock bonus is told by the landing's ONE wave (a token per printed icon, off
 * the cell — `placementBonuses`). This one is a QUESTION: the cell asks (its source plate in the task host — the
 * server marks the `SelectResource` with the cell as `choiceContext.source`), and the answer lands in a LATER response
 * than the tile. Without this beat the rail row ticked in the frame the answer applied — a gain with no cause on
 * screen, the one thing physical causality forbids.
 *
 * THE RECORD. The server publishes the answer (`GameModel.cellResourcePayouts` — who chose, which resource, which
 * cell; a ring consumed once by `seq`). Read in the apply block (`seedCellResourceHolds` — the transport's own submit
 * and `App.update`'s poll / WS frame alike): the VIEWER's unit is checked against the two views (`verifyRailReward` —
 * a row that moved otherwise is not held and names itself) and held on the panel; ANOTHER seat's flies to that seat's
 * intake plaque (`openSeatIntake` — «что есть для своего хода, должно быть и для чужого»).
 *
 * THE BEAT. The stage is a board the player can SEE (`boardBeatBoardWatchable` — the question's own plate has left)
 * with the cell painted; then ONE token is born on the cell and lands on its row (the row ticks on the touchdown) or
 * on the seat's plaque. A ledger debt: the player never coming back to the board degrades honestly (the row ticks,
 * nothing flies). NOTIFICATION-ONLY hold (a decision never waits on a story). Reduced motion holds nothing. Every wait
 * of the beat — the stage, the flight — is bounded and owned by the beat's run: whatever ends the beat ends them.
 */
import {reactive} from 'vue';
import {CellResourcePayoutModel} from '@/common/models/TilePlacementRecordModel';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {Color} from '@/common/Color';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {LEDGER_TICK_MS, OwedStoryHandle, owePresentation} from '@/client/console/presentationLedger';
import {boardBeatBoardWatchable, boardCoverReasonsNow} from '@/client/console/boardBeatPark';
import {verifyRailReward} from '@/client/console/resourceTransfer/railReward';
import {beginPanelRewardHold, releasePanelRewardHold, runResourceTransfers} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {ResourceTransferSpec, TransferPoint} from '@/client/console/resourceTransfer/resourceTransferModel';
import {acceptSeatIntake, openSeatIntake, seatIntakeEnd} from '@/client/console/statusIntake';
import {beginCeilingWait} from '@/client/console/waitGraph/ceilingWait';
import {deriveFlowRun, SCENE_RUN_CEILING_MS} from '@/client/console/session/flowRun';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {until, WaitResult} from '@/client/console/kernel/flowScope';
import {flowClock} from '@/client/console/kernel/flowClock';
import {declareStory} from '@/client/console/story/storyBook';

/** The beat's own name — its notification-only hold, its ledger story. */
export const CELL_RESOURCE_KEY = 'cell-resource';

/**
 * THE STORY — a cell pays the viewer a resource: its token from the cell onto its row (FREEZE ZERO, stage 8 — the one
 * book, `story/storyBook.ts`). Declared beside its teller; today it is told by its DOOR only: a promise the views did
 * not keep is said untold in every build (slice 1b — it was a line behind a build flag, compiled out of every build
 * that is measured).
 */
const CELL_RESOURCE_STORY = declareStory('token:cell-resource', {
  says: 'a cell pays the viewer a resource: one token from the cell onto its row of the rail',
  witness: 'touchdown',
  measured: true,
});
/** How long a beat may wait for a watchable board before the rows tick honestly. */
const STAGE_DUE_MS = 30_000;

type Entry = {record: CellResourcePayoutModel, spec: ResourceTransferSpec, own: boolean, held: boolean};

export const cellResourceState = reactive({
  phase: 'idle' as 'idle' | 'waiting' | 'flying',
  /** Bumped by a ledger redrive and by its due (the stage wait re-asks: the cell's box is layout, no reaction tells of it). */
  nudge: 0,
  /** The last beat degraded (no cell on screen / a promise the views did not keep / past due). */
  degraded: false,
});

/*
 * THE FLOW IS A RUN OF THE TREE (architecture v2 — PLAN §10 · C4, the phase-keyed flows): DERIVED from its own phase,
 * so every writer of the phase moves the run by construction. It stands in the flow tree with its age while the
 * flow plays and ends with its session; the module's own reset (its session state) brings it to rest.
 *
 * …AND THE BEAT's WAITS ARE THE RUN's (FREEZE ZERO, stage 3 — every wait bounded and OWNED): the stage wait and the
 * flight stand on this run's scope, so whatever ends the beat ends them in the same stroke — the reset and the hold's
 * ceiling put the phase back to idle (the run ends), a session that ends under the beat ends the run (and `orphaned`
 * brings the module to rest: a shell that died without its leave pass took the ledger's debt with it, and no hold of
 * the beat's stands while it waits). No plain counter has to be heard for them to end, and the stage's node cannot
 * stand over a beat that is over.
 */
const beatRun = deriveFlowRun('cell-resource-beat', () => cellResourceState.phase !== 'idle', {kind: 'story', orphaned: () => resetCellResourceBeat()});

let queue: Array<Entry> = [];
let consumedSeq: number | undefined;
let running = false;
let debt: OwedStoryHandle | undefined;
/** Bumped by the ceiling's recovery — a run of an older generation lets go at its next await (never a newer run's). */
let generation = 0;
/** The entry being paid right now (shifted off the queue, its unit still held until the touchdown). */
let current: Entry | undefined;

/**
 * THE FRESH RECORDS of a response (pure): the records with a `seq` above the last one consumed. The FIRST view seen
 * only sets the baseline (a reload never replays an old answer).
 */
export function freshCellResourcePayouts(
  records: ReadonlyArray<CellResourcePayoutModel> | undefined, consumed: number | undefined,
): {fresh: Array<CellResourcePayoutModel>, consumed: number | undefined} {
  const list = records ?? [];
  const top = list.reduce((max, r) => Math.max(max, r.seq), consumed ?? -1);
  if (consumed === undefined) {
    return {fresh: [], consumed: list.length === 0 ? -1 : top};
  }
  return {fresh: list.filter((r) => r.seq > consumed).sort((a, b) => a.seq - b.seq), consumed: top};
}

/** The token of a record — one stock unit of the chosen resource. */
export function cellResourceSpec(record: CellResourcePayoutModel): ResourceTransferSpec {
  return {channel: 'stock', resource: record.resource, amount: record.amount};
}

/**
 * THE BEAT AT REST — the session's end (`sessionState` below) and the tests. It used to forget only what was consumed:
 * a run WAITING for its stage stood on (`running`, its stage wait, its ledger debt), and the next game's — or the next
 * test's — first payout found `running` and never ran (FREEZE ZERO: the module was not reached by the session's end at
 * all). The run of this generation is ended here (the phase written idle ends the beat's run, and its waits with it);
 * its continuation sees the new generation and writes nothing. Every unit it still holds is let go: a session that
 * ended under the beat with no leave pass (its run's `orphaned`) leaves no row held back behind it.
 */
export function resetCellResourceBeat(): void {
  generation++;
  debt?.settle();
  debt = undefined;
  letGoOfHeld();
  running = false;
  consumedSeq = undefined;
  cellResourceState.phase = 'idle';
  cellResourceState.degraded = false;
}

/**
 * THE HOLD IS THE FLIGHT, NEVER THE WAIT (FREEZE ZERO, the zero bar — CI #141). The notification-only hold keeps the
 * feed from talking over a token in the air. It used to stand from the seed — through the whole WAIT for a stage too:
 * a story that was not playing held the feed for up to thirty seconds behind the player's own screen (the starvation
 * net at 12 s, the foreground watchdog at its grace: «busy with NOTHING rendered»), and raised `anyAnimation` for the
 * admissions that wait on it. The wait keeps what it owns besides — its ledger debt and its node of the wait graph.
 */
export function cellResourceBusy(): boolean {
  void cellResourceState.phase;
  return cellResourceState.phase === 'flying';
}

registerAnimationHoldSupplier(CELL_RESOURCE_KEY, cellResourceBusy, {
  scope: 'notification-only',
  diagnose: () => ({phase: cellResourceState.phase, queued: queue.length, paying: current?.record.spaceId}),
  // THE CEILING ENDS THE WEDGE, NOT JUST THE COUNT: a flight that never reported its touchdown (or a seat plaque that
  // never opened) ends by the degrade of the beat — every held unit let go (the row ticks to the applied view), the
  // stage debt settled, the queue dropped, the beat idle; the wedged run lets go at once (the beat's run ended under its
  // flight) and writes nothing (generation).
  expire: () => {
    if (cellResourceState.phase === 'idle') {
      return;
    }
    console.warn(`[cellResourceBeat] cell resource beat (${cellResourceState.phase}): outlived its ceiling — ended`);
    endCellResourceBeat();
  },
});

/** Every unit the beat still holds on the panel, let go (its row reads the applied view) — the queue with them. */
function letGoOfHeld(): void {
  if (current !== undefined) {
    release(current);
    current = undefined;
  }
  for (const e of queue) {
    release(e);
  }
  queue = [];
}

/** The beat's honest degrade, run by the hold's ceiling (or the flight's last bound): nothing flies, every held row reads the truth. */
function endCellResourceBeat(): void {
  generation++;
  debt?.settle();
  debt = undefined;
  letGoOfHeld();
  running = false;
  cellResourceState.degraded = true;
  cellResourceState.phase = 'idle';
}

/**
 * SEED — the apply block (the transport's `seedRewardHolds`, `App.update`): the fresh records of this response; the
 * viewer's own unit held on its row when the views keep the promise.
 */
export function seedCellResourceHolds(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): void {
  if (after === undefined) {
    return;
  }
  const {fresh, consumed} = freshCellResourcePayouts(after.game.cellResourcePayouts, consumedSeq);
  consumedSeq = consumed;
  if (fresh.length === 0 || typeof document === 'undefined' || consoleReducedMotionActive()) {
    return;
  }
  const viewer: Color | undefined = after.thisPlayer?.color;
  for (const record of fresh) {
    const spec = cellResourceSpec(record);
    const own = record.color === viewer;
    let held = false;
    if (own) {
      const verdict = verifyRailReward({cause: [spec], reactions: []}, before, after);
      if (verdict.cause.length === 0) {
        // THE DOOR: the views did not keep the promise — the row ticks with no token, said untold in every build.
        CELL_RESOURCE_STORY.untold('mismatch', 'ticked', verdict.mismatches.join('; '));
        cellResourceState.degraded = true;
        continue;
      }
      beginPanelRewardHold(verdict.cause);
      held = true;
    }
    queue.push({record, spec, own, held});
  }
  if (queue.length > 0) {
    cellResourceState.phase = 'waiting';
    void run();
  }
}

/** The painted centre of the cell, or undefined (not on screen). */
function cellPoint(spaceId: string): TransferPoint | undefined {
  const box = document.querySelector<HTMLElement>(`#main_board [data_space_id="${spaceId}"]`)?.getBoundingClientRect();
  if (box === undefined || box.width < 2 || box.height < 2 || box.bottom < 0 || box.top > window.innerHeight) {
    return undefined;
  }
  return {x: box.left + box.width / 2, y: box.top + box.height / 2};
}

function stageReady(e: Entry): boolean {
  return boardBeatBoardWatchable() && cellPoint(e.record.spaceId) !== undefined;
}

/**
 * THE STAGE THAT IS NOT COMING: the board is in the player's view and the cell stands in its DOM with NO BOX AT ALL —
 * not laid out (a page with no layout: the console in the bottle; a board section rendered but not laid out). Nothing
 * will ever measure it; waiting thirty seconds for it is a clock doing the flow's work. (A cell merely OFF the screen —
 * the camera on another part of the board — has a box: that stage may still come, and is waited for.)
 */
function stageNeverComes(e: Entry): boolean {
  if (!boardBeatBoardWatchable()) {
    return false;
  }
  const box = document.querySelector<HTMLElement>(`#main_board [data_space_id="${e.record.spaceId}"]`)?.getBoundingClientRect();
  return box !== undefined && box.width < 2 && box.height < 2;
}

/** The stage stands: the flight is decided in this very task — the hold rises with it, no feed card slips between. */
function stageTaken(): void {
  cellResourceState.phase = 'flying';
}

/** What the stage wait can meet: the stage stands, it never will (a cell with no box), or the ledger's due came. */
type StageVerdict = 'ready' | 'never' | 'due';

/** How a stage wait ended: one of its verdicts (its own bound reads as the due), or the beat was over under it. */
type StageEnd = StageVerdict | 'over';

/** What the stage wait is called — its row of the kernel's wait table. */
const STAGE_WHAT = 'the stage of the cell resource';

/**
 * THE STAGE WAIT's OWN BOUND. Its honest end is the ledger's due (the debt's `degrade` marks it, the wait reads it), said
 * by the ledger's heartbeat within a tick; this bound stands a few ticks past it. It ends a wait whose due never came —
 * a debt the ledger no longer keeps — and never a healthy one.
 */
const STAGE_BOUND_MS = STAGE_DUE_MS + 4 * LEDGER_TICK_MS;

type Stage = {
  /** Decided at once (the stage stands, or never will — nothing is owed), or `undefined`: the run waits for it (`run`). */
  readonly now: StageEnd | undefined,
  /** The wait's condition: the due came, the stage stands, it never will — or not yet. */
  read(): StageVerdict | undefined,
  /** What is left of the entry's ONE bound — a wait taken up again never starts a fresh one. */
  leftMs(): number,
  /**
   * The run's wait came back: close the books and say how it ended — or `undefined` when the stage it met is not what
   * the stage is by the time the run reads it (the wait reads its condition INSIDE the stretch that moved it, the run
   * moves on a microtask later: the edge that gave the board back may also have taken the cell's box away). The run
   * then waits again, within the same bound.
   */
  take(result: WaitResult<StageVerdict>): StageEnd | undefined,
};

/**
 * STAGE — the books of the run's wait for it: the ledger's debt (its redrive, its due) and the wait graph's node (what
 * the stage stands on). The wait itself is the run's (`run`): it ends with the beat. A stage taken here is taken in the
 * caller's own task (the seed's: the hold rises with it, no feed card slips between).
 */
function openStage(e: Entry): Stage {
  if (stageReady(e)) {
    stageTaken();
    return {now: 'ready', read: () => 'ready', leftMs: () => 0, take: () => 'ready'};
  }
  if (stageNeverComes(e)) {
    return {now: 'never', read: () => 'never', leftMs: () => 0, take: () => 'never'};
  }
  let due = false;
  debt?.settle();
  const mine = owePresentation({
    id: CELL_RESOURCE_KEY,
    ready: () => stageReady(e),
    redrive: () => {
      cellResourceState.nudge++;
    },
    dueMs: STAGE_DUE_MS,
    degrade: () => {
      due = true;
      cellResourceState.nudge++;
    },
    diagnose: () => ({space: e.record.spaceId, watchable: boardBeatBoardWatchable(), coveredBy: boardCoverReasonsNow()}),
  });
  debt = mine;
  // The wait waits: a node of the wait graph beside its ledger story, the due ending it said (`ceilingWait.ts`).
  // What the stage stands on: the cell, the board's cover and whether the cell is measurable on screen.
  const standing = (): string => `cell ${e.record.spaceId} · ${e.spec.amount} ${e.spec.resource} · board ` +
    `${boardBeatBoardWatchable() ? 'watchable' : `covered: ${boardCoverReasonsNow().join('; ').replace(/[()]/g, '')}`} · cell ${cellPoint(e.record.spaceId) !== undefined ? 'on screen' : 'not measurable'}`;
  const wait = beginCeilingWait({id: 'cell-resource:stage', owner: 'cellResourceBeat', what: STAGE_WHAT, maxMs: STAGE_DUE_MS, detail: standing()});
  const deadline = flowClock().now() + STAGE_BOUND_MS;
  const read = (): StageVerdict | undefined => {
    // (The nudge is the edge the ledger's redrive and its due ride: the cell's box is layout, read again on it.)
    void cellResourceState.nudge;
    if (due) {
      return 'due';
    }
    if (stageReady(e)) {
      return 'ready';
    }
    return stageNeverComes(e) ? 'never' : undefined;
  };
  return {
    now: undefined,
    read,
    leftMs: () => Math.max(0, deadline - flowClock().now()),
    take: (result) => {
      const met = result.status === 'met' ? result.value : undefined;
      if ((met === 'ready' || met === 'never') && read() !== met) {
        return undefined;
      }
      // (Its OWN debt — a run ended under its wait comes back a microtask later, after a run seeded in the reset's task
      // opened one.)
      mine.settle();
      if (debt === mine) {
        debt = undefined;
      }
      if (met === 'ready') {
        stageTaken();
        wait.met();
        return 'ready';
      }
      if (met === 'never') {
        wait.end();
        return 'never';
      }
      if (met === 'due' || result.status === 'bound') {
        wait.update(standing());
        wait.ceiling();
        return 'due';
      }
      // The beat's run ended under the wait (the reset, the hold's ceiling, the session): nothing is said — whatever
      // ended it says why.
      wait.end();
      return 'over';
    },
  };
}

function release(e: Entry): void {
  if (e.held) {
    e.held = false;
    releasePanelRewardHold(e.spec);
  }
}

async function pay(e: Entry, gen: number): Promise<void> {
  cellResourceState.phase = 'flying';
  const origin = cellPoint(e.record.spaceId);
  if (origin === undefined) {
    cellResourceState.degraded = true;
    release(e);
    return;
  }
  const seat = e.own ? undefined : e.record.color;
  if (seat !== undefined) {
    await openSeatIntake(seat, [{resource: e.spec.resource, amount: e.spec.amount}]);
    if (gen !== generation) {
      release(e);
      return;
    }
  }
  const destination = seat === undefined ? undefined : seatIntakeEnd(seat, e.spec.resource);
  await runResourceTransfers({
    specs: [e.spec],
    origins: [origin],
    source: {},
    arrival: 'auto',
    fromBoard: true,
    ...(destination !== undefined ? {destination} : {}),
    onArrive: () => {
      release(e);
      if (seat !== undefined) {
        acceptSeatIntake(seat, {resource: e.spec.resource, amount: e.spec.amount});
      }
    },
    onDegrade: () => {
      cellResourceState.degraded = true;
    },
  });
  release(e);
}

async function run(): Promise<void> {
  if (running) {
    return;
  }
  running = true;
  const gen = generation;
  try {
    while (queue.length > 0 && gen === generation) {
      const e = queue[0];
      cellResourceState.phase = 'waiting';
      // STAGE — a wait of the beat's OWN RUN (`beatRun`), bounded, its books beside it (`openStage`). Whatever ends the
      // beat ends the run, and the run's end cancels the wait in that very stroke. (The owner is taken ONCE per entry: a
      // wait taken up again after the run ended asks an ended run, and comes back cancelled at once.)
      const owner = beatRun.scope ?? consoleSessionScope();
      const stage = openStage(e);
      let end = stage.now;
      while (end === undefined) {
        const result = await owner.wait(until(STAGE_WHAT, () => stage.read()), {bound: {ms: stage.leftMs(), quiet: 'said by the ceiling line'}});
        end = stage.take(gen === generation ? result : {status: 'cancelled', reason: 'the beat was ended'});
      }
      if (gen !== generation) {
        return;
      }
      queue.shift();
      if (end !== 'ready') {
        // Past its due (the player never came back to the board), a cell that has no box: the row ticks, nothing flies.
        cellResourceState.degraded = true;
        release(e);
        continue;
      }
      current = e;
      // THE FLIGHT — a step of the same run: the beat's end ends it (the hold's ceiling is its honest end — `expire`
      // above); past the last bound a scene has, the beat degrades by the same recovery, said by the kernel by name.
      const flight = await owner.run('the flight of the cell resource', () => pay(e, gen), {bound: {ms: SCENE_RUN_CEILING_MS}});
      if (gen !== generation) {
        return;
      }
      if (flight.status === 'expired') {
        endCellResourceBeat();
        return;
      }
      if (flight.status !== 'done') {
        cellResourceState.degraded = true;
        release(e);
      }
      if (current === e) {
        current = undefined;
      }
    }
  } finally {
    // A run the ceiling ended is not this generation's to close (a newer run may own the phase by now).
    if (gen === generation) {
      running = false;
      cellResourceState.phase = 'idle';
    }
  }
}

// THE GAME SCREEN LEAVES: the beat goes to rest with it — a payout waiting for its stage never outlives its game.
sessionState('cell-resource-beat', resetCellResourceBeat, 75);
