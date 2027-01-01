/*
 * «БОНУС ВЕНЕРЫ ПРИХОДИТ С ЯЧЕЙКИ» — the resource the player chose for the alternative Venus board's bonus is born on
 * the BONUS CELL of the scale it was earned on (`v18 … v28`, the 30 % `v30-final` cube) and flies to its rail row (a
 * wild resource on a card — to that card), the row ticking on the touchdown (P89 · ledger EE, PL-1436 — the owner,
 * 2026-11-02: «выбранный ресурс бонуса … вылетает из ячейки на маркере»).
 *
 * THE GAP IT CLOSES. The bonus is a QUESTION (the player picks the resource), so its answer is a separate response —
 * and the rows it paid ticked in the frame that response applied: under the hosting workspace, before the step that
 * earned it had even been told on the board (the park held the marker on 16 % while «+1 steel» was already in the
 * rail). A gain with no cause on screen is the one thing the console's physical causality forbids.
 *
 * THE BEATS, in the park's causal order: the bonus is answered (inside its host — the question inside, the story
 * after) → the host leaves → the park drains: the marker GLIDES to the cell → the step's RATING tokens fly
 * (`scaleStepRatingBeat` — this beat waits for it) → the marker's breath → ONE TOKEN PER RESOURCE is born on the cell
 * the step reached (several steps: the cells in turn) and lands on its row; the rows tick on the touchdowns. A
 * standalone band (no host — a reload) is answered over a board that already told the step: the stage stands at once.
 *
 * HOLDS — the rating beat's shape, for the same reason: the PROMISE is ARMED at the answer (the surface knows exactly
 * what it sent — `armVenusBonusCell`) and CHECKED against the two views in the transport's apply block
 * (`verifyRailReward` — a row that moved otherwise is not held and names itself); the rows are held on the PANEL
 * (`beginPanelRewardHold`), the named hold is NOTIFICATION-ONLY (a decision never waits on a story — the liveness
 * law), the beat is a member of the park's story (the cover waits for it) and a ledger debt that degrades (the player
 * never came back to the board → the rows tick, nothing flies). Reduced motion holds nothing.
 */
import {reactive} from 'vue';
import {noteStepAway, scaleStepStageAway, ScaleStepWitness, stepWitness} from '@/client/console/scaleStepReward/scaleStepStageAway';
import {motionSpan} from '@/client/console/session/sessionWaits';
import {CardName} from '@/common/cards/CardName';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {MAX_VENUS_SCALE} from '@/common/constants';
import {BoardName} from '@/common/boards/BoardName';
import {getGlobalParameterMaximums} from '@/common/boards/GlobalParameterMaximums';
import {altVenusResourceCells} from '@/common/venus/altVenusBonus';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {motionMs} from '@/client/components/motion/motionTokens';
import {scaleMarkerArrived, scaleMarkerPoses} from '@/client/components/board/scaleMarkerArrival';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {BoardStageDebt, waitForBoardStage} from '@/client/console/boardStoryStage';
import {boardBeatBoardWatchable, boardCoverReasonsNow, boardBeatHoldsParam, boardBeatParkState, registerBoardBeatStoryMember, scalesWaitForTheHand} from '@/client/console/boardBeatPark';
import {verifyRailReward} from '@/client/console/resourceTransfer/railReward';
import {beginPanelRewardHold, releasePanelRewardHold} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {ResourceTransferSpec, TransferPoint} from '@/client/console/resourceTransfer/resourceTransferModel';
import {SCALE_STEP_BREATH_MS, SCALE_STEP_STAGE_DUE_MS} from '@/client/console/scaleStepReward/scaleStepRewardModel';
import {scaleStepRatingBusy, scaleStepRatingQuiet} from '@/client/console/scaleStepReward/scaleStepRatingBeat';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {settled} from '@/client/console/kernel/flowScope';
import {declareStory} from '@/client/console/story/storyBook';
import {deriveFlowRun} from '@/client/console/session/flowRun';
import {owedAnswer} from '@/client/console/session/owedAnswer';
import {flightNotBegun, runToldTransfers} from '@/client/console/resourceTransfer/toldTransfers';
import {railRowKey} from '@/client/console/resourceTransfer/resourceTransferModel';
import {terraformedInterfaceAway} from '@/client/console/terraformedScene/terraformedScene';
import {pageNow} from '@/client/console/kernel/flowClock';

/** The beat's own name — its notification-only hold, its ledger story, its park membership. */
export const VENUS_BONUS_CELL_KEY = 'venus-bonus-cell';

/** What the bonus surface SENT — the promise the views are checked against. */
export type VenusBonusCellArm = {
  /** Standard resources per row (the lanes' picks, the wild taken as a standard one folded in). */
  units: Partial<Record<string, number>>,
  /** The wild resource put on a card — the card and its resource (the `cardResourceIcon` form). */
  card?: {name: CardName, resource: string},
  /** The raise that earned the bonus (`VenusBonusPromptMeta.step`) — which cells the tokens are born on. */
  step?: {from: number, to: number},
  /**
   * PRE-SELECTED in a composer (P89 · ledger EL): the answer rides the commit's batch, so no bonus prompt ever
   * stands — the response that APPLIES it is the one in which Venus reached `step.to` (and no bonus is asked).
   */
  preselected?: true,
  /**
   * THE BATCH's OTHER MOVES ON THE RAIL, by `railRowKey` (#389): a pre-selected answer rides the commit, so the response
   * that applies it also carries the play's price, its chips and the table's answer on the same rows — the check allows
   * for exactly these (the scheduled Autopilot 48382632700, game 235004: «stock:megacredits: expected +1, applied −12»,
   * the card's 13 M€ beside the bonus's one). A live answer (the band, a hosted step) is a response of its own: none.
   */
  known?: Readonly<Record<string, number>>,
};

/** A pre-selected promise the commit never redeemed (a refused batch, a cancelled play) does not outlive its press. */
const PRESELECT_ARM_MAX_MS = 60_000;

/**
 * THE STORY — the chosen Venus bonus comes OFF ITS CELL: one token per unit from the bonus cell the step reached onto
 * its row / card (FREEZE ZERO, stage 8 — `story/storyBook.ts`). Told by its DOOR only today (slice 1b): a unit the
 * views did not keep is said untold in every build — it was a line behind a build flag.
 */
const VENUS_BONUS_CELL_STORY = declareStory('token:venus-bonus-cell', {
  says: 'the bonus of the alternative Venus board: one token per unit off the bonus cell the step reached, onto its row or card',
  witness: 'touchdown',
  measured: true,
});

/**
 * THE CELLS a raise reached, in the scale's order — the board's own chip keys (`Board.bonusZoneProps`:
 * `<scale>-<step>` → `venus-18 … venus-30` (`venus-24 … venus-33` on Amazonis Planitia), the finish's gold cube included; `data-arc-marker` on the chip). Pure. Empty
 * when the raise reached no resource cell (no step known — an older save).
 */
export function venusBonusCells(step: {from: number, to: number} | undefined, maxVenus: number = MAX_VENUS_SCALE): Array<string> {
  if (step === undefined) {
    return [];
  }
  // The MAP's seven cells (`altVenusResourceCells` — 18 … 30 classic, 24 … 33 on Amazonis Planitia's longer track).
  return altVenusResourceCells(maxVenus).filter((level) => level > step.from && level <= step.to).map((level) => `venus-${level}`);
}

/** The Venus maximum of the board a view plays on (the cells of its alternative board). */
function maxVenusOf(view: PlayerViewModel | undefined): number {
  return getGlobalParameterMaximums(view?.game.gameOptions?.boardName ?? BoardName.THARSIS).venus;
}

/**
 * THE SPECS of an arm, in birth order — one token per unit (the standard rows in the rail's order, the card last) — and
 * the cell each is born on (the cells in turn; more tokens than cells ride the last one). Pure.
 */
export function venusBonusCellPlan(arm: VenusBonusCellArm, maxVenus: number = MAX_VENUS_SCALE): Array<{spec: ResourceTransferSpec, cell: string | undefined}> {
  const cells = venusBonusCells(arm.step, maxVenus);
  const order = ['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat'];
  const specs: Array<ResourceTransferSpec> = [];
  for (const unit of order) {
    for (let i = 0; i < (arm.units[unit] ?? 0); i++) {
      specs.push({channel: 'stock', resource: unit, amount: 1});
    }
  }
  if (arm.card !== undefined) {
    specs.push({channel: 'card-resource', resource: arm.card.resource, amount: 1, targetCard: arm.card.name});
  }
  return specs.map((spec, i) => ({spec, cell: cells.length === 0 ? undefined : cells[Math.min(i, cells.length - 1)]}));
}

export const venusBonusCellState = reactive({
  phase: 'idle' as 'idle' | 'waiting' | 'flying',
  /** Past its due — the rows ticked, nothing flew. */
  due: false,
  /** The last beat degraded: no cell on screen, or a promise the views did not keep. */
  degraded: false,
  nudge: 0,
});

/*
 * THE FLOW IS A RUN OF THE TREE (architecture v2 — PLAN §10 · C4, the phase-keyed flows): DERIVED from its own phase,
 * so every writer of the phase moves the run by construction. It stands in the flow tree with its age while the
 * flow plays and ends with its session; the module's own reset (its session state) brings it to rest.
 */
const venusRun = deriveFlowRun('venus-bonus-cell', () => venusBonusCellState.phase !== 'idle', {kind: 'story'});

type Entry = {plan: Array<{spec: ResourceTransferSpec, cell: string | undefined}>, held: Array<ResourceTransferSpec>, to: number, madeUnder: ScaleStepWitness};

let armed: VenusBonusCellArm | undefined;
let armedAt = 0;
let entry: Entry | undefined;
let epoch = 0;
let running = false;
/** The epoch of the run that owns `running` — a run the ceiling let go never clears a newer run's flag. */
let runOwner = 0;
/** The entry whose tokens are in flight (taken off `entry`; its unflown tokens still held). */
let paying: Entry | undefined;
const debt: BoardStageDebt = {};
const quietResolve = owedAnswer('venus-bonus-cell:quiet', {orphaned: () => []});
let quietPromise: Promise<void> = Promise.resolve();

/** ARM — the bonus surface, at the answer it sends (never on the server's clock). */
export function armVenusBonusCell(arm: VenusBonusCellArm): void {
  armed = arm;
  armedAt = pageNow();
}

/** The server still holds the pre-selected bonus PARKED behind another question (`preselectParkedRoles`). */
function bonusAnswerParked(view: PlayerViewModel | undefined): boolean {
  return view?.preselectParkedRoles?.includes('venusBonus') === true;
}

/**
 * IS THIS RESPONSE THE ONE THAT APPLIED THE ARMED ANSWER? The live surface's answer: a bonus was asked before and is
 * not after. A PRE-SELECTED answer (the composer's batch — no bonus prompt ever stands): Venus reached the raise's
 * cell in this very response and nothing asks the bonus after it (a refused batch asks it live — the surface re-arms).
 *
 * …UNLESS THE SERVER HOLDS IT BEHIND ANOTHER QUESTION (#401 — the owner's game of 2026-12-11, both its trades on Venus):
 * the scale moves with the commit, the colony's own «draw 1, then discard 1» is asked first, and the pre-selected bonus
 * waits parked for its turn. The commit's response was read as the one that paid it — «stock:titanium: expected +1,
 * applied +0», the story said untold — and the titanium came a minute later with no token. It is applied by the response
 * in which the server no longer holds it.
 */
export function venusBonusAnswerApplied(arm: VenusBonusCellArm, before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): boolean {
  if (after?.waitingFor?.venusBonusPrompt !== undefined || bonusAnswerParked(after)) {
    return false;
  }
  if (before?.waitingFor?.venusBonusPrompt !== undefined) {
    return true;
  }
  if (arm.preselected !== true || arm.step === undefined) {
    return false;
  }
  const was = before?.game.venusScaleLevel;
  const now = after?.game.venusScaleLevel;
  return was !== undefined && now !== undefined && now >= arm.step.to && (was < arm.step.to || bonusAnswerParked(before));
}

export function venusBonusCellBusy(): boolean {
  void venusBonusCellState.phase;
  return venusBonusCellState.phase !== 'idle';
}

export function venusBonusCellQuiet(): Promise<void> {
  return venusBonusCellState.phase === 'idle' ? Promise.resolve() : quietPromise;
}

registerBoardBeatStoryMember(VENUS_BONUS_CELL_KEY, {busy: venusBonusCellBusy, quiet: venusBonusCellQuiet});
/** The beat waits for a board the PLAYER keeps covered — their time (the rating's own law, `scaleStepRatingHeldForPlayer`). */
function venusBonusCellHeldForPlayer(): string | undefined {
  if (venusBonusCellState.phase !== 'waiting') {
    return undefined;
  }
  return boardBeatBoardWatchable() ? scalesWaitForTheHand() : 'the player keeps the board covered — the bonus waits for its stage';
}

// (…and no feed waits for a stage the player has not gone back to: the hold stands for a story that will play now.)
registerAnimationHoldSupplier(VENUS_BONUS_CELL_KEY, () => venusBonusCellBusy() && venusBonusCellHeldForPlayer() === undefined, {
  scope: 'notification-only',
  heldForPlayer: venusBonusCellHeldForPlayer,
  diagnose: () => ({phase: venusBonusCellState.phase, due: venusBonusCellState.due, owed: entry !== undefined, paying: paying !== undefined}),
  // THE CEILING ENDS THE WEDGE, NOT JUST THE COUNT: a flight that never reported its touchdowns (or a stage wait nobody
  // ended) runs the abort of the beat — every held row released (the HUD reads the applied view), the quiet resolved so
  // the drain of the park goes on, `running` of the wedged run let go. A NEWER arm (of the next answer) is left alone.
  expire: () => {
    if (venusBonusCellState.phase === 'idle') {
      return;
    }
    console.warn(`[venusBonusCellBeat] venus bonus-cell beat (${venusBonusCellState.phase}): outlived its ceiling — ended`);
    endVenusBonusCellBeat();
  },
});

/** The beat's abort (`resetVenusBonusCell` less the arm), plus the entry in flight. */
function endVenusBonusCellBeat(): void {
  epoch++;
  // THE ABORT IS A REACTIVE EDGE (invariant 17): `epoch` is a plain counter the stage wait's watcher reads — bumped
  // alone it woke nobody, and a run standing in that wait stood on. The nudge is the edge the watcher already rides
  // (the rating beat's own abort, `resetScaleStepRating`).
  venusBonusCellState.nudge++;
  for (const e of [entry, paying]) {
    if (e !== undefined) {
      releaseHeld(e);
    }
  }
  entry = undefined;
  paying = undefined;
  debt.current?.settle();
  debt.current = undefined;
  running = false;
  venusBonusCellState.phase = 'idle';
  venusBonusCellState.due = false;
  venusBonusCellState.degraded = true;
  const r = quietResolve.take();
  r?.();
}

/**
 * SEED — the transport's apply block, beside the rating beat: the response that ANSWERED the bonus (the view before
 * asked it, the view after no longer does) and an arm the surface set. The rows are checked against the views and held.
 */
export function seedVenusBonusCellHold(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): void {
  const arm = armed;
  if (arm?.preselected === true && bonusAnswerParked(after)) {
    // THE SERVER HOLDS IT: the promise stands for as long as the question in front of it does — the player's time.
    armedAt = pageNow();
  }
  if (arm?.preselected === true && pageNow() - armedAt > PRESELECT_ARM_MAX_MS) {
    armed = undefined;
    return;
  }
  if (arm === undefined || !venusBonusAnswerApplied(arm, before, after)) {
    return;
  }
  armed = undefined;
  if (typeof document === 'undefined' || consoleReducedMotionActive()) {
    return;
  }
  const plan = venusBonusCellPlan(arm, maxVenusOf(after));
  if (plan.length === 0) {
    return;
  }
  // (The commit's other moves rode the COMMIT's response: an answer that waited parked comes alone.)
  const known = bonusAnswerParked(before) ? undefined : arm.known;
  const verdict = verifyRailReward({cause: plan.map((p) => p.spec), reactions: [], ...(known !== undefined ? {known} : {})}, before, after);
  const held = verdict.cause;
  if (verdict.mismatches.length > 0) {
    // THE DOOR, for the units the views did not keep (their rows tick with no token) — the rest still fly.
    VENUS_BONUS_CELL_STORY.untold('mismatch', 'ticked', verdict.mismatches.join('; '), {units: Math.max(1, plan.length - held.length)});
  }
  if (held.length === 0) {
    venusBonusCellState.degraded = true;
    return;
  }
  beginPanelRewardHold(held);
  entry = {plan: plan.filter((p) => held.includes(p.spec)), held: [...held], to: arm.step?.to ?? MAX_VENUS_SCALE, madeUnder: stepWitness()};
  venusBonusCellState.due = false;
  venusBonusCellState.degraded = false;
  if (!quietResolve.armed) {
    quietPromise = new Promise<void>((resolve) => {
      quietResolve.arm(resolve);
    });
  }
  venusBonusCellState.phase = 'waiting';
  void run();
}

function releaseHeld(e: Entry): void {
  for (const spec of e.held.splice(0)) {
    releasePanelRewardHold(spec);
  }
}

/** The stage: the board in plain view, the park done with Venus, the marker RESTING on the cell, the rating told. */
function stageReady(e: Entry): boolean {
  void boardBeatParkState.heldParams;
  void scaleMarkerPoses.venus;
  if (!boardBeatBoardWatchable() || boardBeatHoldsParam('venusScaleLevel') || scaleStepRatingBusy() || terraformedInterfaceAway()) {
    return false;
  }
  const marker = document.querySelector('.scale-marker[data-scale-marker="venus"]');
  return marker === null || scaleMarkerArrived('venus', e.to);
}

async function waitForStage(e: Entry, myEpoch: number): Promise<boolean> {
  // A RUN THE ABORT ALREADY ENDED never enters: its watcher's first verdict would be «abort» — a value that never
  // changes again, so its callback never comes — and on its way in it would settle the debt of a NEWER run and open an
  // orphan one whose degrade marks the next bonus «due».
  if (epoch !== myEpoch) {
    return false;
  }
  if (stageReady(e)) {
    return true;
  }
  // THE PLAYER HAS GONE TO DO SOMETHING ELSE (`scaleStepStageAway`): the rail is an instrument in view — the hold is let
  // go at once (the cell ticks, nothing flies), never kept for a stage that is not coming.
  const away = scaleStepStageAway(e.madeUnder);
  if (away !== undefined) {
    noteStepAway('venus-bonus-cell', away);
    return false;
  }
  // Which of the stage's conditions holds the cell: the board's cover, the park, the step's rating, the marker.
  const markerAbsent = (): boolean => document.querySelector('.scale-marker[data-scale-marker="venus"]') === null;
  const end = await waitForBoardStage<'ready' | 'away'>({
    id: VENUS_BONUS_CELL_KEY, wait: 'venus-bonus-cell:stage', owner: 'venusBonusCellBeat', what: 'the stage of the Venus bonus cell',
    dueMs: SCALE_STEP_STAGE_DUE_MS, run: venusRun.scope ?? consoleSessionScope(), debt,
    over: () => epoch !== myEpoch,
    read: () => {
      void venusBonusCellState.nudge;
      return scaleStepStageAway(e.madeUnder) !== undefined ? 'away' : stageReady(e) ? 'ready' : undefined;
    },
    ready: () => stageReady(e),
    redrive: () => {
      venusBonusCellState.nudge++;
    },
    // (The marker on its way to the cell, or the step's own rating being told before it.)
    telling: () => terraformedInterfaceAway() || scaleMarkerPoses.venus.moving || boardBeatBoardWatchable() && scaleStepRatingBusy(),
    onDue: () => {
      venusBonusCellState.due = true;
    },
    diagnose: () => ({to: e.to, watchable: boardBeatBoardWatchable(), coveredBy: boardCoverReasonsNow(), parked: boardBeatHoldsParam('venusScaleLevel'), rating: scaleStepRatingBusy()}),
    standing: () => `Venus cell ${e.to} · ${e.plan.length} rewards held · board ${boardBeatBoardWatchable() ? 'watchable' : 'covered'}` +
      `${boardBeatHoldsParam('venusScaleLevel') ? ' · parked' : ''} · rating ${scaleStepRatingBusy() ? 'still owed' : 'told'} · ` +
      `marker ${markerAbsent() ? 'absent' : scaleMarkerArrived('venus', e.to) ? 'arrived' : 'not arrived'}`,
    planned: () => boardBeatBoardWatchable() ? scalesWaitForTheHand() : 'the player keeps the board covered — the bonus is applied at its due, untold',
  });
  if (end === 'away') {
    noteStepAway('venus-bonus-cell', scaleStepStageAway(e.madeUnder) ?? 'away');
  }
  return end === 'ready';
}

function gsapWait(ms: number): Promise<void> {
  return motionSpan(ms);
}

/** The centre of a bonus cell as painted, or undefined (no cell on screen). */
function cellPoint(key: string | undefined): TransferPoint | undefined {
  if (key === undefined) {
    return undefined;
  }
  const box = document.querySelector<HTMLElement>(`.bonus-zone[data-arc-marker="${key}"]`)?.getBoundingClientRect();
  if (box === undefined || box.width < 2 || box.height < 2 || box.bottom < 0 || box.top > window.innerHeight) {
    return undefined;
  }
  return {x: box.left + box.width / 2, y: box.top + box.height / 2};
}

async function pay(e: Entry, myEpoch: number): Promise<void> {
  venusBonusCellState.phase = 'flying';
  const points = e.plan.map((p) => cellPoint(p.cell));
  if (points.some((p) => p === undefined)) {
    // No cell to be born on (a board without the alternative cells on screen) — the rows tick now, honestly.
    venusBonusCellState.degraded = true;
    flightNotBegun(VENUS_BONUS_CELL_STORY, 'no-source', `${e.plan.map((p) => p.cell).join(', ')}: no such cell on screen to be born on`, e.plan.length);
    releaseHeld(e);
    return;
  }
  await runToldTransfers(VENUS_BONUS_CELL_STORY, e.plan.map((p) => `${railRowKey(p.spec)} at ${p.cell}`).join(', '), {
    specs: e.plan.map((p) => p.spec),
    origins: points,
    source: {},
    arrival: 'auto',
    fromBoard: true,
    onArrive: (spec) => {
      const index = e.held.indexOf(spec);
      if (index >= 0) {
        e.held.splice(index, 1);
        releasePanelRewardHold(spec);
      }
    },
    onDegrade: () => {
      venusBonusCellState.degraded = true;
    },
  });
  if (epoch === myEpoch) {
    releaseHeld(e);
  }
}

async function run(): Promise<void> {
  if (running) {
    return;
  }
  running = true;
  const myEpoch = ++epoch;
  runOwner = myEpoch;
  try {
    while (epoch === myEpoch && entry !== undefined) {
      const e = entry;
      venusBonusCellState.phase = 'waiting';
      // The step's rating tells first (its tokens off the marker), the chosen resource after it — a wait of this
      // flow's run, so the abort (the hold's ceiling, the game screen leaving) ends it at once, re-read below. Bounded
      // by the rating's own stage due: past it the stage wait still holds the cell for a rating that is busy.
      await (venusRun.scope ?? consoleSessionScope()).wait(settled('the step\'s rating told', scaleStepRatingQuiet()), {
        bound: {ms: SCALE_STEP_STAGE_DUE_MS, quiet: 'the stage wait below still waits for a rating that is busy'},
      });
      if (epoch !== myEpoch) {
        return;
      }
      const ready = await waitForStage(e, myEpoch);
      if (epoch !== myEpoch) {
        return;
      }
      entry = undefined;
      if (!ready) {
        releaseHeld(e);
        continue;
      }
      paying = e;
      await gsapWait(motionMs(SCALE_STEP_BREATH_MS));
      if (epoch !== myEpoch) {
        releaseHeld(e);
        return;
      }
      await pay(e, myEpoch);
      if (paying === e) {
        paying = undefined;
      }
    }
  } finally {
    if (runOwner === myEpoch) {
      running = false;
    }
    if (epoch === myEpoch) {
      venusBonusCellState.phase = 'idle';
      const r = quietResolve.take();
      r?.();
    }
  }
}

/** Abort / game switch: stop and release whatever the panel still holds (a hold never strands a counter). Idempotent. */
export function resetVenusBonusCell(): void {
  epoch++;
  venusBonusCellState.nudge++; // (the abort is a reactive edge — see `endVenusBonusCellBeat`)
  armed = undefined;
  const e = entry;
  entry = undefined;
  if (e !== undefined) {
    releaseHeld(e);
  }
  debt.current?.settle();
  debt.current = undefined;
  // THE ABORT LETS GO OF THE FLAG (as the ceiling's `endVenusBonusCellBeat` does): the run it ended may still stand in a
  // wait that lets it go only later (the step's rating, the breath), and a flag it kept raised turned the NEXT bonus's
  // run away at its door — its rows held until the hold's ceiling. The ended run never lowers a newer run's flag
  // (`runOwner`), and every wait of it re-reads its epoch before it touches anything.
  running = false;
  venusBonusCellState.phase = 'idle';
  venusBonusCellState.due = false;
  const r = quietResolve.take();
  r?.();
}

/**
 * Test seam: does a run of the beat hold its flag (`running`), and is that run the LIVE one — the run of the current
 * epoch, not one an abort already ended (a flag a later bonus's run would find raised and turn back from)?
 */
export function venusBonusCellRunForTest(): {running: boolean, live: boolean} {
  return {running, live: running && runOwner === epoch};
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
sessionState('venus-bonus-cell', resetVenusBonusCell, 70);
