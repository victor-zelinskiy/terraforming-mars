/*
 * CONSOLE HYDRO MARKER — controller + reactive state for the hydronetwork
 * marker-advance micro-interaction (the "the marker physically moved along
 * the track" premium moment). The engineering-flavoured sibling of the
 * colony trade-fleet launch (consoleTradeFleet): same GATE architecture,
 * calmer motion (a token gliding along a rail, not a ship flying an arc).
 *
 * This is the transition GATE for a console hydro advance — mirrors the
 * energy→heat / trade-fleet holds in WaitingFor.vue: the glide is
 * CLIENT-armed at the confirm modal (so the marker moves immediately,
 * independent of the server), then the commit of the new view (delta chips,
 * the new track position, the next prompt) is BLOCKED until the marker
 * physically LOCKS IN on the new stop.
 *
 * Two legs compose:
 *   1. arm (confirm)  — charge → glide → ARRIVE hold (client-side, plays at
 *      once; the marker hovers on the new stop if the server is still working);
 *   2. run (response) — WaitingFor detects the armed advance, fires the final
 *      LOCK-IN pulse, and resolves the gate → the view commits.
 *
 * Ownership split (mirrors consoleTradeFleet / energyConversionTransition):
 *   - PURE timings live in `hydroMarkerModel.ts` (unit-tested);
 *   - this module owns the reactive `hydroMarkerState` (the layer + section
 *     read it), the director handle, the gate Promise, the arm/detect/run/
 *     release/end lifecycle, and the poll re-entrancy guard.
 *
 * DESKTOP SAFETY: `armHydroMarker` is ONLY called by the console shell, so on
 * desktop (and every non-hydro submit) `hydroMarkerState.active` is false and
 * `detectHydroMarker` returns undefined → the WaitingFor hold never engages.
 */

import {afterAnswer} from '@/client/console/session/pressState';
import {nextTick, reactive, shallowRef} from 'vue';
import {beginCeilingWait} from '@/client/console/waitGraph/ceilingWait';
import {CardName} from '@/common/cards/CardName';
import {CardDrawRevealSource} from '@/common/models/CardDrawRevealModel';
import {Color} from '@/common/Color';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {
  HydroStepLedger, hydroActiveStepSource, hydroStepOwnerPosition, hydroStepQueued, revealSourceCard,
} from '@/client/console/hydroMarker/hydroStepAdmission';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import type {HydroMarkerDirectorHandle} from '@/client/console/hydroMarker/hydroMarkerDirector';
import {arriveReadyMs, markerTimings, reducedMarkerTimings} from '@/client/console/hydroMarker/hydroMarkerModel';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {FlowScope, until} from '@/client/console/kernel/flowScope';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {createFlowRun} from '@/client/console/session/flowRun';
import {ResourceTransferSpec, railRowKey} from '@/client/console/resourceTransfer/resourceTransferModel';
import {
  beginPanelRewardHold, releasePanelRewardHold,
  clearPanelRewardHold, abortResourceTransfers, declareHeldAnswers,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {onPressUnlanded} from '@/client/console/transport/pressUnwind';
import {owedAnswer} from '@/client/console/session/owedAnswer';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {verifyRailReward} from '@/client/console/resourceTransfer/railReward';
import type {RowMoves} from '@/client/console/resourceTransfer/otherTellers';
import {declareStory} from '@/client/console/story/storyBook';
import {runToldTransfers} from '@/client/console/resourceTransfer/toldTransfers';

export type MarkerPhase = 'idle' | 'charge' | 'glide' | 'arrive' | 'lock' | 'pulse';

type HydroMarkerState = {
  /** Any non-idle phase — the input gate + poll re-entrancy guard. */
  active: boolean;
  phase: MarkerPhase;
  /** The stop the marker glides FROM (its viewer marker is hidden there). */
  fromPosition: number;
  /** The stop the marker glides TO (the landing anchor). */
  toPosition: number;
  /** The viewer's marker colour (the gliding token). */
  color: Color | '';
  /** Bumped per advance — the layer re-measures the anchors + re-runs. */
  nonce: number;
  reducedMotion: boolean;
  /** Briefly the just-advanced stop AFTER the commit — a one-shot settle glow
   *  on the now-real marker (the handoff from proxy to board state). */
  settledPosition: number;
  /**
   * ── THE TRAVERSAL PLAN (Delta Surge) ────────────────────────────────────
   * A multi-reward advance runs as a SEQUENCE of single-cell legs: glide →
   * lock → the cell's own reward wave (awaited) → the next leg — pausing at
   * every interactive stop and resuming on the shell's explicit signal.
   * `planCursor === -1` ⇔ no plan (the historical single-leg move).
   */
  planCursor: number;
  planLength: number;
  /** The sequence is parked at an interactive stop (deck pick / follow-up):
   *  `active` is false there so the player can interact — the plan itself is
   *  what keeps the flow's close gate honest (`traversalPending`). */
  planPaused: boolean;
  /**
   * THE FLOW'S OWN REWARD WORK (the hydro resolution's busy reads THESE, never the global panel / transfer facts):
   * its reward hold seeded on the panel and not yet flown, and its own waves still in the air. A foreign scene's hold
   * (another seat's tile paying the viewer — parked for a board this very workspace covers) used to make the flow
   * «busy» forever: the owner's freeze of 2026-10-31, cured only by the board-home watchdog.
   */
  rewardHoldOwed: boolean;
  wavesActive: number;
  /**
   * WHERE THE VIEWER'S MARKER VISUALLY STANDS while a plan runs — the
   * settled cell of the last completed leg. The section renders the viewer's
   * marker (and the current-position chip) from THIS, never from the server
   * position, which already holds the destination. −1 = no plan.
   */
  visualPosition: number;
  /**
   * THE CELL THE SEQUENCE IS PARKED ON — the step that currently OWNS the
   * scene, or −1 while the marker is walking. Distinct from `visualPosition`
   * (which keeps naming the last settled cell all through the next glide's
   * charge frames): only a step that has opened its stop may present a child
   * surface or show its source card. Written by `pauseTraversal`, cleared by
   * the resume.
   */
  parkedAt: number;
  /**
   * THE CARD THE STOP'S CLOSING WAVE PAYS, while it is paid (`presentReceiver`): a copied action's own resource lands on a
   * card, and the network shows none — the section stands it on stage. `amount` — what the wave brings it, so its counter
   * starts where the wave found it. `undefined` — the wave pays the rail alone.
   */
  receiving: HydroReceiver | undefined;
};

export type HydroReceiver = {position: number, card: CardName, resource: string, amount: number};

export const hydroMarkerState = reactive<HydroMarkerState>({
  active: false,
  phase: 'idle',
  fromPosition: 0,
  toPosition: 0,
  color: '',
  nonce: 0,
  reducedMotion: false,
  settledPosition: -1,
  planCursor: -1,
  planLength: 0,
  planPaused: false,
  visualPosition: -1,
  parkedAt: -1,
  receiving: undefined,
  rewardHoldOwed: false,
  wavesActive: 0,
});

/** The flow's OWN rewards are still owed or flying — the hydro resolution's scoped «reward» term. */
export function hydroRewardHoldOwed(): boolean {
  return hydroMarkerState.rewardHoldOwed;
}

export function hydroRewardWaveActive(): boolean {
  return hydroMarkerState.wavesActive > 0;
}

/**
 * One leg of a traversal plan: the cell it ARRIVES at (legs are single-cell
 * hops in path order), the wave to fly there, and how the sequence behaves on
 * arrival. `stop` parks the sequence for an interactive resolution — resumed
 * ONLY by the shell's completion signal, never a timeout. `excluded` is the
 * crossed 2 VP cell: the marker physically crosses it (settle, a calm dwell),
 * nothing flies, the omission is stated by the workspace.
 */
export type HydroMarkerLegPlan = {
  position: number;
  transfers: ReadonlyArray<ResourceTransferSpec>;
  /** The part of `transfers` that is a card's answer to the movement (`withMovementBonusOnFirstAnswer`) — declared at
   *  the hold seed, never held twice (see `pendingAnswers`). */
  answers?: ReadonlyArray<ResourceTransferSpec>;
  stop?: 'deck-draw' | 'repeat' | 'prompt';
  excluded?: boolean;
  /**
   * THE CARD THIS STEP REPEATS (a `repeat` stop's pre-selected pick). It is
   * the step's OWNERSHIP KEY: the server attributes every surface the copied
   * action raises to this same `CardName`, so the admission gate can tell «this
   * batch belongs to a stage the marker has not reached» from «this batch is
   * the current stop's own content» — structurally, never by prompt text.
   * See `hydroStepAdmission`.
   */
  sourceCard?: CardName;
  /**
   * ── THE MULTI-ACTOR EXTENSION (Corporate Espionage) ─────────────────────
   * A leg that moves ANOTHER PLAYER's marker: `color` is that token's own
   * colour (absent = the plan's base colour, the viewer), `fromOverride` its
   * real departure cell (a foreign token does not start where the viewer's
   * visual cursor stands), and `foreign` keeps the leg out of everything that
   * belongs to the VIEWER's walk — the visual cursor, the activation ledger.
   * `beatMs` is a readable HANDOFF dwell after the leg settles (the pause
   * between the target's retreat and the owner's advance — short, never a
   * dramatic hold).
   */
  color?: Color;
  fromOverride?: number;
  foreign?: true;
  beatMs?: number;
};

let handle: HydroMarkerDirectorHandle | undefined;
const lockResolve = owedAnswer('hydro-marker:lock', {orphaned: () => []});
/**
 * A LOCK REQUESTED BEFORE THE DIRECTOR EXISTED.
 *
 * The client leg is armed synchronously at the confirm, but the glide itself
 * cannot start until the layer has re-rendered AND both stop anchors measure
 * stable (two agreeing rAF samples) — a handful of frames. The RESPONSE now
 * routinely beats that: the WebSocket channel is the primary update signal, so
 * the server's answer arrives in about one frame where the old 1-second poll
 * gave the glide its whole run for free. `runHydroMarker` then found no handle,
 * fell through its 100 ms fallback, the view committed, `endHydroMarker`
 * finalized and the layer unmounted — and the marker simply appeared on the new
 * stop, one frame, every time.
 *
 * So a lock asked for too early is REMEMBERED and handed to the director the
 * moment it registers. The director already owns the other half of the same
 * rule (`lockRequested && arriveReached`), so the glide still plays out in
 * full and the gate opens on its real landing.
 */
let pendingLock: (() => void) | undefined;
/** Which parked lock's guarantee stands (served, cleared or aborted — the guarantee is withdrawn). */
let pendingLockSeq = 0;
let claimed = false; // detectHydroMarker consumes the arm exactly once
const NO_TIMER = (): void => {};
let cancelArmSafety: () => void = NO_TIMER;
/** The settled stop's one-shot glow outlives the glide by design: which landing's glow stands. */
let settleSeq = 0;

/**
 * THE TRANSACTION'S RUN IN THE FLOW TREE (architecture v2 — PLAN §10 · C4): `scene:hydro-marker#n` in the session —
 * one advance from its arm to its handoff, or a whole TRAVERSAL from its arm to its last leg, the stops it parks at
 * included (the plan stands through them, so does its run). It OWNS the module's nets — the arm's safety, the claim
 * net, the plan's progress net — and the sequence's pacing beats: each is taken back when the run ends, on every path,
 * and when the game screen leaves under it the marker is recalled (`orphaned` → `abortHydroMarker`). The guarantees
 * that must answer even then (a parked lock, the settled glow) are RELEASES — spans, never timers that can be taken
 * back with the release still owed.
 */
const markerFlow = createFlowRun('hydro-marker', {orphaned: () => abortHydroMarker()});

/**
 * «THE MARKER IS GLIDING» — the module's `active` flag, as a RUN of its own (`flowRun.ts` § THE FLAG IS THE RUN'S LIFE).
 * It is not the traversal's life: a plan parked on a cell waits for the PLAYER with the flag down and its run standing,
 * and rises again with the next leg. So each glide opens this run and each stop ends it; the flag is written nowhere
 * else, and whichever way a glide ends — its lock, a pause, a recall, the game screen leaving — it falls with it.
 */
const glide = createFlowRun('hydro-marker:glide', {
  flag: (up) => {
    hydroMarkerState.active = up;
  },
  orphaned: () => abortHydroMarker(),
});

/** The run that stands — opened when nothing stands yet (a net is never armed into nothing). */
function markerRun(): FlowScope<'scene'> {
  return markerFlow.scope ?? markerFlow.begin();
}

/**
 * The OWNER of a wait that serves the advance from outside the module — the layer's measure of the two stops
 * (`stableRect`): the transaction's run that stands, so the measure ends with the advance by every path. Never opens
 * one (a measure is no net); with no advance standing, the session's.
 */
export function hydroMarkerOwner(): FlowScope {
  return markerFlow.scope ?? consoleSessionScope();
}
/** The reward the advance grants — flown to the panel when the marker locks
 *  (the resource-transfer reward beat). Empty for a tag / VP / flow reward. */
let pendingRewards: ReadonlyArray<ResourceTransferSpec> = [];
/**
 * The part of `pendingRewards` that is a CARD'S ANSWER to the movement (Social Heating's heat — a passive effect the
 * server records as a card reaction): the marker's wave flies it, so the hold seed DECLARES it
 * (`declareHeldAnswers`) — the card-reaction seeder then attaches the record to this host instead of holding the
 * same row a second time (CI 2026-11-01: the rail read 500 → 497 «−3» at the commit, two holds of one +3).
 */
let pendingAnswers: ReadonlyArray<ResourceTransferSpec> = [];
let rewardHoldSeeded = false;
/**
 * WHAT ELSE THE MOVE ITSELF TAKES OR PAYS on the rail's rows in the response the next seed reads — its price (energy, the
 * floodgates' steel), a copied action's own costs. The promise is checked beside them (`checkHydroPromise`); one response
 * only: the ranges after an interactive stop pay no price.
 */
let pendingKnown: RowMoves = {};
/** THE STAGE'S REWARD on the rail (FREEZE ZERO stage 8, slice 3 — it was held BLIND). Told by its door only. */
const HYDRO_REWARD_STORY = declareStory('token:hydro-reward', {
  says: 'the Hydronetwork marker reaches a stage and its reward leaves the cell for the rail — the very amount the stage said',
  witness: 'touchdown',
  measured: true,
});
/** The traversal plan's legs (module-level: render state is the reactive
 *  cursor above; the legs themselves never change once armed). */
const planLegs = shallowRef<ReadonlyArray<HydroMarkerLegPlan>>([]);
/** The plan's base gliding-token colour (the viewer) — a leg's own `color`
 *  overrides it for exactly that leg (a foreign marker's hop). */
let planBaseColor: Color | '' = '';
/** The next leg index whose rewards have NOT been seeded into the panel hold
 *  yet — ranges split at hidden-information stops (their rewards arrive in
 *  the response that answers them). */
let planSeedFrom = 0;
/** Invalidates a stale async leg loop after an abort/reset. */
let planEpoch = 0;
/** An interactive stop's own gains, flown as its CLOSING beat at resume. */
let pendingResumeWave: {position: number, transfers: ReadonlyArray<ResourceTransferSpec>} | undefined;

/*
 * ── THE ACTIVATION LEDGER (the stage-bound execution contract) ─────────────
 *
 * `activatedSteps` is the set of cells whose leg has ARRIVED AND SETTLED. It is
 * the ONE fact the admission gate reads (`hydroStepAdmission`), and it is
 * written in exactly one place — the locked leg's handoff from the glide proxy
 * to the real marker. Reactive, because the shell's presentation predicates are
 * computeds: a `Set` mutated inside `reactive()` tracks its own membership, so
 * an admission that flips when the marker lands re-renders on that landing and
 * on nothing else.
 *
 * WHY A SET AND NOT `visualPosition`: activation only ever HARDENS. A step's
 * own surfaces (its drawn batch, its follow-up) must keep presenting while the
 * sequence walks on — a batch yanked off the scene because the marker moved is
 * the same defect in the other direction.
 */
const activationLedger = reactive({
  activated: new Set<number>(),
  /** Bumped on every ledger write — the computeds' dependency handle. */
  rev: 0,
});

/**
 * THE ORDERED EVENT TRACE — opt-in, bounded, silent.
 *
 * The stage-bound contract is a statement about ORDER («the copied action's
 * batch mounts strictly after the marker settled on its cell»), and order is
 * exactly what a final-state assertion cannot see. Tests turn this on and read
 * the sequence back; production never allocates (the recorder returns on a
 * `false` flag) and nothing is ever logged.
 */
let traceOn = false;
let trace: Array<string> = [];

/**
 * THE GATE'S OWN LIVENESS NET — a recovery, never a mechanism.
 *
 * The gate holds a future step's surfaces off screen, and its release is the
 * walk's own progress: an activation, a stop opening, a stop resolving. That is
 * a completion signal and not a timer, which is exactly right — but it means a
 * sequence that STALLS (a killed tween whose `onComplete` never fires, a
 * director that never registers) would hold a real, answerable batch invisible
 * for the rest of the session. An invisible prompt is a soft-lock, and the one
 * defect worse than showing a batch at the wrong moment is never showing it.
 *
 * So the plan carries a progress deadline: every real advance re-arms it, and
 * only a plan that has stopped advancing altogether trips it — into the module's
 * existing `abortHydroMarker`, which drops the plan, yields the visual cursor to
 * the server's truth and opens the gate by construction (`planLegs` is what
 * makes a source owned). Generous on purpose: it must never be reachable by a
 * slow machine, only by a dead sequence.
 */
const PLAN_PROGRESS_MAX_MS = 30_000;
let cancelPlanProgress: () => void = NO_TIMER;
let planNetArmed = false;

function armPlanProgressNet(): void {
  clearPlanProgressNet();
  planNetArmed = true;
  cancelPlanProgress = markerRun().after(PLAN_PROGRESS_MAX_MS, 'the plan\'s progress (a walk that stopped advancing)', () => {
    planNetArmed = false;
    recordHydroStepEvent('traversal:stalled');
    abortHydroMarker();
  });
}

function clearPlanProgressNet(): void {
  cancelPlanProgress();
  cancelPlanProgress = NO_TIMER;
  planNetArmed = false;
}

/**
 * THE CLAIM-WINDOW NET — the single-glide transaction's own bound.
 *
 * `armHydroMarker`'s 10 s safety is CLEARED at `detectHydroMarker` (the
 * transport claimed the arm), and from there a SINGLE glide's remaining path
 * — lock → view apply → `endHydroMarker` — had no whole-transaction bound at
 * all: the lock and the release each carry their own small nets, but a
 * transport chain that never REACHES `endHydroMarker` (an exception between
 * the claim and the handoff) left `active` true forever, with only the 35 s
 * animation-hold ceiling to mask it. This net covers exactly that window:
 * armed at the claim, cleared the moment `endHydroMarker` takes over (a
 * traversal then lives under the plan net; a single glide's finalize is
 * release-net-bounded from there). The degrade is the module's own honest
 * recall. Generous — it must only ever catch a dead transaction.
 */
const CLAIM_PROGRESS_MAX_MS = 15_000;
let cancelClaimNet: () => void = NO_TIMER;
let claimNetArmed = false;

/*
 * THE NET IS A WAIT OF THE GRAPH (2026-11-19): the window it bounds holds the glide's LOCK — a motion — and a bound
 * over a motion is judged against the frames the page painted (`ceilingWait.ts`). For one day its line was an
 * invariant behind a bare timer on the wall: fifteen seconds behind another window «broke» it. A dead transaction on
 * a page that painted is the defect it always was; the recall is the same either way.
 */
function armClaimNet(): void {
  clearClaimNet();
  claimNetArmed = true;
  // What the claimed advance stands on: whose marker, the glide's span and the module's own phase.
  const standing = (): string => `${hydroMarkerState.color} marker ${hydroMarkerState.fromPosition} → ${hydroMarkerState.toPosition} · phase ${hydroMarkerState.phase} · ` +
    `visual ${hydroMarkerState.visualPosition} · plan ${hydroMarkerState.planCursor}/${hydroMarkerState.planLength}${hydroMarkerState.planPaused ? ' paused' : ''}`;
  const wait = beginCeilingWait({
    id: 'hydro-marker:claim', owner: 'consoleHydroMarker', what: 'the claimed advance reaching its handoff', maxMs: CLAIM_PROGRESS_MAX_MS,
    detail: standing(),
  });
  const cancelTimer = markerRun().after(CLAIM_PROGRESS_MAX_MS, 'the claimed advance reaching its handoff', () => {
    claimNetArmed = false;
    recordHydroStepEvent('claim:stalled');
    wait.update(standing());
    wait.ceiling();
    abortHydroMarker();
  });
  cancelClaimNet = () => {
    cancelTimer();
    // (The handoff came, or the run is gone — after the ceiling's own word this is a no-op.)
    wait.end();
  };
}

function clearClaimNet(): void {
  cancelClaimNet();
  cancelClaimNet = NO_TIMER;
  claimNetArmed = false;
}

/** Diagnostics/spec probe: which of the module's liveness nets stand armed. */
export function hydroMarkerNetsArmed(): {claim: boolean, plan: boolean} {
  return {claim: claimNetArmed, plan: planNetArmed};
}

export function enableHydroStepTrace(on: boolean): void {
  traceOn = on;
  trace = [];
}

export function hydroStepTrace(): ReadonlyArray<string> {
  return trace;
}

export function recordHydroStepEvent(event: string): void {
  if (traceOn) {
    trace.push(event);
  }
}

/*
 * ── THE PRESENTED TARGET CARD'S OWN LIFECYCLE (pos 9) ─────────────────────
 *
 * The stage-9 reward lands ON a card the section physically stands on stage,
 * and that card's presence must span the WHOLE payout: mounted at the
 * marker's arrival (never during the glide TOWARDS the cell), standing for
 * every chip's flight and impact, and released only once its leave motion has
 * finished — the next leg may not start over a face that is still saying
 * goodbye, and a chip may never fly at a slot that has already unmounted.
 *
 * The section REPORTS presence (`noteHydroLandPresence`: the card-land block
 * mounted / finished its leave); the sequence WAITS for absence
 * (`awaitHydroLandExit`) after the wave, before the cursor moves on. A card
 * that never presented (collapsed workspace, reduced screen) is no wait at
 * all — the wait is keyed on REPORTED presence, never on a guess about the
 * DOM. The presence is REACTIVE: the wait is a level of it.
 */
const landPresence = reactive(new Set<number>());

/** The pos-9 card's leave — `.con-hydro-landexit-leave-active` (`calc(240ms * var(--motion-scale, 1))`). */
const LAND_EXIT_LEAVE_MS = 240;
/** What the leave's REPORT may take beyond the leave itself: the cursor's render, the transition's frames and its end
 *  on a starved renderer. */
const LAND_EXIT_REPORT_SLACK_MS = 1000;

/** The section's card-land block for `position` is on stage (true) or has
 *  fully left — its leave transition ENDED (false). */
export function noteHydroLandPresence(position: number, on: boolean): void {
  if (on) {
    landPresence.add(position);
  } else {
    landPresence.delete(position);
  }
}

/**
 * Wait until the presented card of `position` has fully LEFT the stage — no wait when it never presented. A WAIT OF THE
 * WALK's RUN (`scene:hydro-marker`) and a node of the wait graph (`hydro-marker:land-exit`), bounded by the leave's
 * ceiling (`motionCeilingMs` — scaled up with a slower motion setting, never down): a leave that never reports (a leave
 * hook that never ran) costs that ceiling, is said once (`[wait-graph] ceiling hydro-marker:land-exit …`), and the walk
 * goes on DEGRADED — the card's presence is let go (a late report changes nothing) and the next leg glides. It used to
 * be a raw single-slot waiter whose only bound was the plan's progress net: thirty seconds of a marker standing on its
 * cell, then the abort of the whole walk — the «завис и отлип сам» class. Whatever ends the walk (its abort, the game
 * screen leaving) ends the wait: the caller's epoch guard then stops the sequence.
 */
async function awaitHydroLandExit(position: number): Promise<void> {
  const walk = markerFlow.scope;
  if (walk === undefined || !landPresence.has(position)) {
    return;
  }
  const what = `the presented card of stage ${position} left the stage`;
  const maxMs = motionCeilingMs(LAND_EXIT_LEAVE_MS) + LAND_EXIT_REPORT_SLACK_MS;
  const node = beginCeilingWait({
    id: 'hydro-marker:land-exit', owner: 'consoleHydroMarker', what, maxMs,
    detail: `the section's leave of the stage-${position} card · plan ${hydroMarkerState.planCursor}/${hydroMarkerState.planLength}`,
  });
  const left = await walk.wait(until(what, () => !landPresence.has(position)), {bound: {ms: maxMs, quiet: 'said by the ceiling line'}});
  if (left.status === 'met') {
    node.met();
  } else if (left.status === 'bound') {
    node.ceiling();
    landPresence.delete(position);
  } else {
    node.end();
  }
}

/** The presented cards are let go, and their presence with them (the walk aborted, a new one armed, the module reset). */
function clearLandPresence(): void {
  landPresence.clear();
  hydroMarkerState.receiving = undefined;
}
/** A short readable dwell on the crossed-without-reward cell (the 2 VP
 *  exclusion): pacing inside the sequence, never a business signal. */
const EXCLUDED_DWELL_MS = 420;

export function isHydroMarkerActive(): boolean {
  return hydroMarkerState.active;
}

// The glide is VISUAL from the arm itself (the marker charges at confirm —
// the client-side leg), so the whole active window holds the presentation;
// releases the instant end/abort drops `active` (lock = the GSAP signal).
// The ceiling's owner recovery is the module's own recall — past every net
// a still-active marker is a dead transaction, and masking the hold alone
// left the input gate and the flow's close gate wedged on `active`.
registerAnimationHoldSupplier('hydro-marker', isHydroMarkerActive, {
  // Waits for the SERVER — never judged as a still motion (`motionWitness.ts`): the arm waits for the response's lock.
  waitsFor: 'server',
  diagnose: () => ({
    phase: hydroMarkerState.phase,
    from: hydroMarkerState.fromPosition,
    to: hydroMarkerState.toPosition,
    planCursor: hydroMarkerState.planCursor,
    planPaused: hydroMarkerState.planPaused,
    parkedAt: hydroMarkerState.parkedAt,
    claimed,
    nets: hydroMarkerNetsArmed(),
  }),
  // (Whatever the recall throws, the glide is over with it: the flag falls in the `finally`.)
  expire: () => {
    try {
      abortHydroMarker();
    } finally {
      glide.end({how: 'expired', bound: 'its hold outlived the ceiling'});
    }
  },
});

/** The director registers its handle so the controller can drive lock/skip. */
export function registerHydroMarkerHandle(h: HydroMarkerDirectorHandle | undefined): void {
  handle = h;
  // …and a lock that arrived before the glide existed is served NOW, so the
  // move the player is watching is the one the gate is waiting on.
  if (h !== undefined && pendingLock !== undefined) {
    const done = pendingLock;
    pendingLock = undefined;
    clearPendingLockSafety();
    h.lock(done);
  }
}

function clearPendingLockSafety(): void {
  pendingLockSeq++; // the parked lock's guarantee is withdrawn (it was served, or the transaction is over)
}

/** The director reports phase transitions (charge → glide → arrive). */
export function setHydroMarkerPhase(phase: MarkerPhase): void {
  if (hydroMarkerState.active) {
    hydroMarkerState.phase = phase;
  }
}

function clearArmSafety(): void {
  cancelArmSafety();
  cancelArmSafety = NO_TIMER;
}

/**
 * ARM (confirm modal) — start the client-side leg immediately (the marker
 * charges, lifts off `from`, glides to `to`, then hovers on arrival). Sets
 * `active` SYNCHRONOUSLY so the input gate closes at once (no double submit)
 * and the poll guard is live. A safety net aborts an advance the server never
 * confirms.
 */
export function armHydroMarker(
  fromPosition: number, toPosition: number, color: Color,
  rewards: ReadonlyArray<ResourceTransferSpec> = [], answers: ReadonlyArray<ResourceTransferSpec> = [], known: RowMoves = {}): void {
  if (!pressArm.mayArm()) {
    return; // (a press while another is on its way: the funnel refuses it, so it arms — and overwrites — nothing)
  }
  clearArmSafety();
  claimed = false;
  hydroMarkerState.receiving = undefined;
  pendingRewards = rewards;
  pendingAnswers = answers;
  pendingKnown = known;
  rewardHoldSeeded = false;
  hydroMarkerState.rewardHoldOwed = false;
  glide.begin();
  hydroMarkerState.phase = 'charge';
  pressArm.raise(); // (for THIS press — pressUnwind.ts)
  hydroMarkerState.fromPosition = fromPosition;
  hydroMarkerState.toPosition = toPosition;
  hydroMarkerState.color = color;
  hydroMarkerState.reducedMotion = consoleReducedMotionActive();
  hydroMarkerState.nonce++;
  cancelArmSafety = afterAnswer(markerRun(), 10000, 'the arm\'s safety (no answer confirmed the advance)', () => abortHydroMarker());
}

/**
 * ARM A TRAVERSAL (Delta Surge) — the multi-leg sibling of `armHydroMarker`:
 * the same synchronous input-gate close, the same transport gate on the FIRST
 * leg (the view stays held until its lock, exactly like a single-step move),
 * then `endHydroMarker` runs the remaining legs sequentially, each with its
 * own glide → lock → reward wave, pausing at every interactive stop.
 *
 * The panel hold is seeded in RANGES split at hidden-information stops: the
 * first response grants everything up to (and including) the first deck-draw
 * stop, the response answering that stop grants the next range, and so on —
 * so a held counter always describes rewards the server has actually granted.
 */
export function armHydroMarkerTraversal(
  fromPosition: number, legs: ReadonlyArray<HydroMarkerLegPlan>, color: Color, known: RowMoves = {}): void {
  if (legs.length === 0 || !pressArm.mayArm()) {
    return; // (…nor a press while another is on its way: it arms — and overwrites — nothing)
  }
  clearArmSafety();
  claimed = false;
  planLegs.value = legs;
  planBaseColor = color;
  planEpoch++;
  hydroMarkerState.receiving = undefined;
  // A NEW PLAN OWNS NOTHING YET. The ledger is emptied here and nowhere else
  // in the happy path: every step of this traversal must earn its activation
  // by physically arriving, including one that repeats a card the PREVIOUS
  // traversal already activated.
  activationLedger.activated.clear();
  activationLedger.rev++;
  hydroMarkerState.planCursor = 0;
  hydroMarkerState.planLength = legs.length;
  hydroMarkerState.planPaused = false;
  hydroMarkerState.parkedAt = -1;
  hydroMarkerState.visualPosition = fromPosition;
  const firstFrom = legs[0].fromOverride ?? fromPosition;
  recordHydroStepEvent(`move:${firstFrom}-${legs[0].position}:start`);
  const range = seedRangeFrom(0);
  pendingRewards = range.transfers;
  pendingAnswers = range.answers;
  pendingKnown = known;
  planSeedFrom = range.nextFrom;
  rewardHoldSeeded = false;
  hydroMarkerState.rewardHoldOwed = false;
  glide.begin();
  hydroMarkerState.phase = 'charge';
  pressArm.raise(); // (for THIS press — pressUnwind.ts)
  hydroMarkerState.fromPosition = firstFrom;
  hydroMarkerState.toPosition = legs[0].position;
  hydroMarkerState.color = legs[0].color ?? color;
  hydroMarkerState.reducedMotion = consoleReducedMotionActive();
  hydroMarkerState.nonce++;
  cancelArmSafety = afterAnswer(markerRun(), 10000, 'the arm\'s safety (no answer confirmed the advance)', () => abortHydroMarker());
  armPlanProgressNet();
}

/** The transfers granted by ONE response, starting at leg `from`: everything
 *  up to (and including) the next hidden-information stop — its own transfers
 *  are empty, and the rewards past it ride the response that answers it. */
function seedRangeFrom(from: number): {transfers: Array<ResourceTransferSpec>, answers: Array<ResourceTransferSpec>, nextFrom: number} {
  const transfers: Array<ResourceTransferSpec> = [];
  const answers: Array<ResourceTransferSpec> = [];
  for (let i = from; i < planLegs.value.length; i++) {
    transfers.push(...planLegs.value[i].transfers);
    answers.push(...(planLegs.value[i].answers ?? []));
    // A `prompt` stop splits the range for the same reason a deck stop does:
    // everything past it is granted only by the response that ANSWERS it (an
    // espionage target's own decision) — a hold seeded earlier would describe
    // rewards the server has not committed.
    if (planLegs.value[i].stop === 'deck-draw' || planLegs.value[i].stop === 'prompt') {
      return {transfers, answers, nextFrom: i + 1};
    }
  }
  return {transfers, answers, nextFrom: planLegs.value.length};
}

/**
 * Seed the PANEL REWARD HOLD for the stage's granted resources — the caller
 * MUST call this in the SAME SYNCHRONOUS BLOCK as `updatePlayerView` (via
 * WaitingFor.seedRewardHolds), never from the flight's promise chain: the
 * panel shows `committed − held`, so seeding a micro-task early flushes a
 * phantom −N chip the commit immediately undoes. Idempotent; a no-op for a
 * reward with no panel metric / reduced motion (those ride the commit).
 * The two views are what the promise is CHECKED against (`checkHydroPromise`).
 */
export function seedHydroMarkerRewardHold(before?: PlayerViewModel, after?: PlayerViewModel): void {
  // A PAUSED traversal is also awaiting a seed: the response that answers its
  // interactive stop is the one carrying the next range's rewards, and it is
  // the only response that can apply while the sequence is parked (the stop's
  // prompt is the single live question of the player's own turn).
  const awaiting = hydroMarkerState.active || hydroMarkerState.planPaused;
  if (!awaiting || rewardHoldSeeded || pendingRewards.length === 0) {
    return;
  }
  if (hydroMarkerState.reducedMotion) {
    pendingRewards = [];
    pendingAnswers = [];
    return;
  }
  rewardHoldSeeded = true;
  hydroMarkerState.rewardHoldOwed = true;
  beginPanelRewardHold(pendingRewards);
  declareHeldAnswers(pendingAnswers);
  checkHydroPromise(before, after);
  pendingAnswers = [];
  pendingKnown = {};
}

/**
 * THE PROMISE AGAINST THE ANSWER. The stage's «Вы получите» is what the marker holds and flies — and until 2026-12-12 it
 * was held BLIND: nothing compared it with what the server paid. The owner's game of 2026-12-10 read «plants 5 → 6» and
 * was paid two (a wild tag the client did not count): the token flew with +1, the second plant ticked beside it, and no
 * check in any pass had a word for it. A row the answer did not move by the promise is said in every build, for the
 * pilots' zero bar and the field alike. The token still flies — the stage was reached and the player is owed its
 * picture; its NUMBER is what was wrong, and that is a defect of whoever made the promise. Nothing to compare without a
 * pair of views (a spec, a caller off the apply block).
 */
function checkHydroPromise(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): void {
  if (before === undefined || after === undefined) {
    return;
  }
  const answers = [...pendingAnswers];
  // (The answers ride the rewards' own list — the wave flies both; the verdict takes each once, AS WHAT IT IS. Told that the
  //  movement's bonus is the table's answer, it can tell it from the answer it was not promised: Development Manager pays a
  //  walk of 2+ steps AND the stage-3 production of 2 M€, «expected +2, applied +4» — the second is the card stage's own.)
  const cause = pendingRewards.map((spec) => {
    const answered = answers.filter((a) => railRowKey(a) === railRowKey(spec) && a.targetCard === spec.targetCard && a.direction === spec.direction)
      .reduce((sum, a) => sum + a.amount, 0);
    return {...spec, amount: spec.amount - answered};
  });
  const verdict = verifyRailReward({cause, reactions: answers, known: pendingKnown}, before, after);
  if (verdict.mismatches.length > 0) {
    recordHydroStepEvent(`promise:broken:${verdict.mismatches.join(';')}`);
    HYDRO_REWARD_STORY.untold('mismatch', 'synthetic',
      `stage ${hydroMarkerState.toPosition}: ${verdict.mismatches.join('; ')}${answers.length > 0 ? ' (a movement bonus among them)' : ''}`);
  }
}

/**
 * THE CARD THE STAGE PAYS IS ON SCREEN BEFORE ITS TOKENS LEAVE (#515 — Autopilot, game 357001). Stage 9 stands the chosen card up as the glide ends, and the
 * wave left in the glide's very last step — one render too early: it measured a place not in the document, and the two animals ticked onto the card in
 * silence, on every landing there. One render, and only for a card: a rail's row stands already.
 */
async function receiverRendered(rewards: ReadonlyArray<ResourceTransferSpec>): Promise<void> {
  if (rewards.some((spec) => spec.channel === 'card-resource' && spec.targetCard !== undefined)) {
    await nextTick();
  }
}

/** The reward beat: the granted resources emerge from the just-reached stop
 *  and pay out onto the panel — each touchdown releases its metric, firing
 *  that delta chip at the contact. Fire-and-forget; degrades honestly. */
function runHydroRewardWave(stopPosition: number, rewards: ReadonlyArray<ResourceTransferSpec>): void {
  rewardHoldSeeded = false;
  hydroMarkerState.rewardHoldOwed = false;
  if (rewards.length === 0) {
    clearPanelRewardHold();
    return;
  }
  hydroMarkerState.wavesActive++; // (raised in the glide's own last step: the landing is never «quiet» between the two)
  void receiverRendered(rewards).then(() => runToldTransfers(HYDRO_REWARD_STORY, `stage ${stopPosition}`, {
    specs: rewards,
    source: {selectors: [`[data-hydro-marker="${stopPosition}"]`]},
    arrival: 'auto',
    onArrive: (spec) => releasePanelRewardHold(spec),
  })).then(() => {
    // Belt-and-braces: any hold a degraded transfer left snaps to truth now.
    clearPanelRewardHold();
  }).finally(() => {
    hydroMarkerState.wavesActive = Math.max(0, hydroMarkerState.wavesActive - 1);
  });
}

/**
 * DETECT (WaitingFor commit path) — is there an armed console advance to gate
 * this response behind? Returns a lightweight event exactly ONCE per arm.
 * Undefined on desktop / for every non-hydro submit (never armed).
 */
export function detectHydroMarker(): {toPosition: number} | undefined {
  if (!hydroMarkerState.active || claimed) {
    return undefined;
  }
  claimed = true;
  clearArmSafety();
  // The arm safety hands over to the claim net — the transaction stays
  // bounded through the lock + apply + handoff window (see the net's doc).
  armClaimNet();
  return {toPosition: hydroMarkerState.toPosition};
}

/**
 * RUN (WaitingFor await) — the server confirmed the advance: fire the final
 * LOCK-IN pulse and resolve when the marker is seated. The caller commits the
 * new view right after (delta chips fire on a marker already locked in).
 */
export function runHydroMarker(): Promise<void> {
  const promise = new Promise<void>((resolve) => {
    lockResolve.arm(resolve);
  });
  const done = () => {
    const r = lockResolve.take();
    r?.();
  };
  if (handle !== undefined) {
    handle.lock(done);
  } else {
    // WAIT for the director rather than resolving past it (see `pendingLock`).
    // The safety is a BACKSTOP for the one case that genuinely has no glide —
    // no believable anchors, a stalled rAF — and is sized to the whole
    // client leg plus the lock, so it can never cut a running glide short.
    pendingLock = done;
    clearPendingLockSafety();
    const t = hydroMarkerState.reducedMotion ? reducedMarkerTimings() : markerTimings();
    // A RELEASE (the transport's gate hangs on it): it answers when the span has passed OR the run has ended —
    // never a timer that could be taken back with the lock still owed.
    const seq = pendingLockSeq;
    void markerRun().sleep(motionMs(arriveReadyMs(t) + t.lockMs) + 600).then(() => {
      if (seq !== pendingLockSeq) {
        return;
      }
      const cb = pendingLock;
      pendingLock = undefined;
      cb?.();
    });
  }
  return promise;
}

/**
 * END (next tick, after the view committed) — the REAL marker has now
 * materialized on the new stop UNDER the locked proxy. CROSSFADE the proxy
 * out onto it (`handle.release`), and only when the fade completes CLEAR the
 * flight + fire the one-shot settle glow. Idempotent.
 *
 * A TRAVERSAL PLAN branches here: the first leg is the one the transport gate
 * held the view for; the sequence then runs the remaining legs itself.
 */
export function endHydroMarker(): void {
  clearArmSafety();
  clearClaimNet(); // the handoff happened — the finalize/plan nets own the rest
  clearPendingLockSafety();
  pendingLock = undefined;
  if (hydroMarkerState.planCursor >= 0) {
    void runTraversalLockedLeg();
    return;
  }
  const settled = hydroMarkerState.toPosition;
  const rewards = pendingRewards;
  pendingRewards = [];
  pendingAnswers = [];
  pendingKnown = {};
  const finalize = () => {
    glide.end();
    hydroMarkerState.phase = 'idle';
    hydroMarkerState.color = '';
    handle = undefined;
    claimed = false;
    markerFlow.end(); // the single glide's transaction is over — its nets go with it
    markSettledGlow(settled);
    // The marker has locked in — pay the reward out of the settled stop
    // (the panel showed committed − held since the commit; each touchdown
    // releases its metric so the delta chip fires at the exact contact).
    runHydroRewardWave(settled, rewards);
  };
  if (handle !== undefined) {
    handle.release(finalize);
  } else {
    finalize();
  }
}

// ── THE TRAVERSAL SEQUENCE (Delta Surge) ──────────────────────────────────

/** A LOCKED leg pays out: settle → (dwell for an excluded cell) → the cell's
 *  reward wave (awaited — the next leg never starts over a flight) → advance
 *  the cursor; then pause at a stop, finish at the end, or glide on. */
async function runTraversalLockedLeg(): Promise<void> {
  const epoch = planEpoch;
  const cursor = hydroMarkerState.planCursor;
  const leg = planLegs.value[cursor];
  if (leg === undefined) {
    finalizeTraversal();
    return;
  }
  // The real marker takes the cell BEFORE the proxy fades — a true handoff.
  // A FOREIGN leg (another player's marker) never moves the VIEWER's visual
  // cursor: their token's landing is the server view's own truth (already
  // applied under the release), while the viewer's marker stays parked where
  // the plan's base cursor holds it.
  if (leg.foreign !== true) {
    hydroMarkerState.visualPosition = leg.position;
  }
  markLegSettled(leg.position);
  await releaseProxy();
  if (planEpoch !== epoch) {
    return;
  }
  // ── ARRIVED AND SETTLED — the step's ACTIVATION, and the only place it is
  //    written. Everything this cell's reward produces becomes admissible from
  //    this line and not one frame earlier: the token has physically taken the
  //    cell and the glide proxy has handed over. A cell can never be activated
  //    twice (a Set), and the sequence is serial by construction. A FOREIGN
  //    leg activates nothing — the ledger describes the VIEWER's walk.
  if (leg.foreign !== true) {
    activationLedger.activated.add(leg.position);
    activationLedger.rev++;
  }
  armPlanProgressNet();
  recordHydroStepEvent(`stage:${leg.position}:arrivedAndSettled`);
  // The READABLE HANDOFF between two actors' moves — a short beat, pacing
  // only, after the leg has fully settled.
  if (leg.beatMs !== undefined && leg.beatMs > 0) {
    await markerFlow.sleep(motionMs(leg.beatMs));
    if (planEpoch !== epoch) {
      return;
    }
  }
  if (leg.excluded === true) {
    // The marker physically crossed the cell; nothing flies, the workspace
    // names the exclusion. A short readable beat, pacing only.
    await markerFlow.sleep(motionMs(EXCLUDED_DWELL_MS));
    if (planEpoch !== epoch) {
      return;
    }
  }
  if (leg.stop !== undefined) {
    // An INTERACTIVE stop's own gains fly on the way OUT, not on arrival:
    // a repeated action's rewards exist only once its whole presentation
    // (reveal, picks, the hand intake) has finished — the wave is the stop's
    // closing beat, played by the resume before the next cell.
    // A DECK-DRAW stop has no gain of its own: what its leg carries is the MOVEMENT's bonus, paid by the answer that
    // moved the marker — it flies on arrival, before the cards, never behind the player's choice of them.
    if (leg.stop === 'deck-draw' && leg.transfers.length > 0) {
      await runLegRewardWave(leg.position, leg.transfers);
      if (planEpoch !== epoch) {
        return;
      }
    }
    pendingResumeWave = leg.stop !== 'deck-draw' && leg.transfers.length > 0 ? {position: leg.position, transfers: leg.transfers} : undefined;
    hydroMarkerState.planCursor = cursor + 1;
    pauseTraversal(leg.position);
    return;
  }
  // THE CELL'S OWN PAYOUT PLAYS WITH THE CURSOR STILL ON THE CELL. The cursor
  // is what the section presents from (the current-segment card of pos 9, the
  // lit traversal chip), so advancing it first unmounted the very face the
  // chips were flying at — the animals landed on a detached rect while the
  // scene already narrated the next cell. Order is the contract: settle →
  // wave (each impact awaited by the run itself) → the presented card's full
  // EXIT → only then the cursor, and with it the next leg.
  if (leg.transfers.length > 0) {
    await runLegRewardWave(leg.position, leg.transfers);
    if (planEpoch !== epoch) {
      return;
    }
  }
  hydroMarkerState.planCursor = cursor + 1;
  // ⚠️ THE LAST LEG NEVER AWAITS ITS PRESENTED CARD'S EXIT. The exit wait
  // exists for the MIDDLE of a walk («the next leg may not start over a face
  // still saying goodbye») and it is the cursor advance above that triggers
  // it — the presentation follows the cursor to the NEXT segment and the
  // card's leave reports the release. Past the FINAL leg there is no next
  // segment: the presentation falls back to the DESTINATION — the same cell —
  // so the card legitimately STAYS as the landing's own result face, and its
  // leave only comes with the flow's result stage… which is gated on this
  // very finalize. Awaiting it here was a deadlock (field wedge 2026-09-10:
  // a Delta-Surge 3→9 finished all six segments, the animals landed, and the
  // track stood on «Маркер движется по треку» for ~30 s until the plan net
  // aborted the walk — the exact reported «завис и отлип сам»).
  if (cursor + 1 >= planLegs.value.length) {
    finalizeTraversal();
    return;
  }
  await awaitHydroLandExit(leg.position);
  if (planEpoch !== epoch) {
    return;
  }
  await startNextLeg();
}

/** Glide the next single-cell leg: the same layer/director/lock machinery the
 *  first leg used — one language, one proxy chassis, per cell. */
async function startNextLeg(): Promise<void> {
  const epoch = planEpoch;
  const leg = planLegs.value[hydroMarkerState.planCursor];
  if (leg === undefined) {
    finalizeTraversal();
    return;
  }
  claimed = true; // the transport gate belongs to the FIRST leg only
  hydroMarkerState.fromPosition = leg.fromOverride ?? hydroMarkerState.visualPosition;
  hydroMarkerState.toPosition = leg.position;
  hydroMarkerState.color = leg.color ?? planBaseColor;
  recordHydroStepEvent(`move:${hydroMarkerState.fromPosition}-${leg.position}:start`);
  hydroMarkerState.phase = 'charge';
  hydroMarkerState.nonce++;
  await runHydroMarker();
  if (planEpoch !== epoch) {
    return;
  }
  await runTraversalLockedLeg();
}

/** Park at an interactive stop: the input gate OPENS (the player must answer
 *  the stop), the plan stands (`traversalPending` keeps the flow's close gate
 *  honest), and the NEXT response's seed carries the following reward range. */
function pauseTraversal(position: number): void {
  hydroMarkerState.planPaused = true;
  // The parked cell is what the STOP owns: its own surfaces are admitted, and
  // its source card is the one the workspace stands beside them.
  hydroMarkerState.parkedAt = position;
  glide.end();
  hydroMarkerState.phase = 'idle';
  // A parked plan is waiting on the PLAYER — and a player may take as long as
  // they like. The net covers the sequence's own motion, never a decision.
  clearPlanProgressNet();
  recordHydroStepEvent(`stage:${position}:stopOpened`);
  const range = seedRangeFrom(planSeedFrom);
  pendingRewards = range.transfers;
  pendingAnswers = range.answers;
  pendingKnown = {}; // the price was the first answer's
  planSeedFrom = range.nextFrom;
  rewardHoldSeeded = false;
  hydroMarkerState.rewardHoldOwed = false;
}

/**
 * RESUME (the shell) — the stop's own completion signal fired: the deck
 * pick's closing beats finished, the repeated action's follow-up chain went
 * quiet, the taken card physically landed in the dock. Never a timeout.
 * Plays the stop's own CLOSING WAVE first (a repeated action's rewards fly
 * from its cell, counters release per touchdown), then glides on.
 */
export function resumeHydroMarkerTraversal(): void {
  if (!hydroMarkerState.planPaused || hydroMarkerState.planCursor < 0) {
    return;
  }
  hydroMarkerState.planPaused = false;
  armPlanProgressNet();
  recordHydroStepEvent(`stage:${hydroMarkerState.parkedAt}:presentationComplete`);
  hydroMarkerState.parkedAt = -1;
  const epoch = planEpoch;
  const wave = pendingResumeWave;
  pendingResumeWave = undefined;
  void (async () => {
    if (wave !== undefined) {
      await presentReceiver(wave.position, wave.transfers);
      if (planEpoch !== epoch) {
        return;
      }
      await runLegRewardWave(wave.position, wave.transfers);
      if (planEpoch !== epoch) {
        return;
      }
    }
    if (hydroMarkerState.planCursor >= planLegs.value.length) {
      // (The paid card stays as the landing's own face, as stage 9's does: the flow's result takes it down.)
      finalizeTraversal();
      return;
    }
    if (wave !== undefined && hydroMarkerState.receiving !== undefined) {
      hydroMarkerState.receiving = undefined;
      await awaitHydroLandExit(wave.position);
      if (planEpoch !== epoch) {
        return;
      }
    }
    glide.begin();
    await startNextLeg();
  })();
}

function finalizeTraversal(): void {
  glide.end();
  hydroMarkerState.phase = 'idle';
  hydroMarkerState.color = '';
  handle = undefined;
  claimed = false;
  hydroMarkerState.planCursor = -1;
  hydroMarkerState.planLength = 0;
  hydroMarkerState.planPaused = false;
  hydroMarkerState.parkedAt = -1;
  hydroMarkerState.visualPosition = -1;
  clearPlanProgressNet();
  recordHydroStepEvent('traversal:complete');
  // ⚠️ THE LEDGER OUTLIVES THE PLAN, deliberately. `planLegs` is what makes a
  // source «owned» at all, and it is cleared right here — so the gate falls
  // open by construction the moment the walk ends, and a surface still on
  // screen is never re-queued by its own plan finishing under it.
  planLegs.value = [];
  planSeedFrom = 0;
  pendingResumeWave = undefined;
  pendingRewards = [];
  pendingAnswers = [];
  pendingKnown = {};
  rewardHoldSeeded = false;
  // Belt-and-braces: any hold a degraded leg left snaps to truth now.
  clearPanelRewardHold();
  planBaseColor = '';
  markerFlow.end(); // the traversal's run is over
}

function markLegSettled(position: number): void {
  markSettledGlow(position);
}

/**
 * The settled stop's one-shot glow. It outlives the glide (and a single advance's whole run) by design, so its span is
 * the SESSION's — and taking the mark down is a release: when the span has passed or the game screen has left,
 * whichever comes first. A newer landing supersedes it.
 */
function markSettledGlow(position: number): void {
  hydroMarkerState.settledPosition = position;
  const seq = ++settleSeq;
  void consoleSessionScope().sleep(800).then(() => {
    if (seq === settleSeq) {
      hydroMarkerState.settledPosition = -1;
    }
  });
}

function releaseProxy(): Promise<void> {
  return new Promise((resolve) => {
    const h = handle;
    handle = undefined;
    if (h !== undefined) {
      h.release(resolve);
    } else {
      resolve();
    }
  });
}

/**
 * THE CARD A COPIED ACTION PAYS STANDS ON STAGE WHILE IT IS PAID (Autopilot 51904951597, game 305003). Stage 9 presents the card its
 * animals land on; stage 7 repeated «add 1 microbe to this card» with no card in sight, and the microbe ticked in silence.
 * One render, so the wave measures the face it is to land on; a collapsed workspace presents nothing, and the wave says so itself.
 */
async function presentReceiver(position: number, transfers: ReadonlyArray<ResourceTransferSpec>): Promise<void> {
  const paid = transfers.filter((spec) => spec.channel === 'card-resource' && spec.direction !== 'loss' && spec.targetCard !== undefined);
  const card = paid[0]?.targetCard;
  if (card === undefined || hydroMarkerState.reducedMotion) {
    return;
  }
  const {resource} = paid[0];
  hydroMarkerState.receiving = {
    position, card, resource,
    amount: paid.filter((spec) => spec.targetCard === card && spec.resource === resource).reduce((sum, spec) => sum + spec.amount, 0),
  };
  recordHydroStepEvent(`stage:${position}:receiver:${card}`);
  await nextTick();
}

/** One leg's wave — the SAME transfer framework, awaited; holds release per
 *  touchdown and are NEVER cleared here (later legs still own theirs). */
function runLegRewardWave(stopPosition: number, rewards: ReadonlyArray<ResourceTransferSpec>): Promise<void> {
  hydroMarkerState.rewardHoldOwed = false;
  hydroMarkerState.wavesActive++;
  return runToldTransfers(HYDRO_REWARD_STORY, `stage ${stopPosition}, on the way`, {
    specs: rewards,
    source: {selectors: [`[data-hydro-marker="${stopPosition}"]`]},
    arrival: 'auto',
    onArrive: (spec) => releasePanelRewardHold(spec),
  }).then(() => undefined).finally(() => {
    hydroMarkerState.wavesActive = Math.max(0, hydroMarkerState.wavesActive - 1);
  });
}

/** A traversal plan stands (legs left, pauses included) — a term of the
 *  flow's close gate: it may only fall on the plan's own completion. */
export function hydroTraversalPending(): boolean {
  return hydroMarkerState.planCursor >= 0;
}

// ── THE ACTIVATION GATE, as the shell asks it ─────────────────────────────

/** The ledger the pure decisions read (see `hydroStepAdmission`). */
function stepLedger(): HydroStepLedger {
  // `rev` is touched so a computed reading this tracks the Set's mutations
  // (a `Set` inside `reactive()` tracks membership, but a caller that only
  // ever asks `has()` for a MISSING key would otherwise not re-run on the add).
  void activationLedger.rev;
  return {
    steps: planLegs.value,
    activated: activationLedger.activated,
    parkedAt: hydroMarkerState.parkedAt,
  };
}

/**
 * THE ONE PREDICATE THE SHELL ASKS: is this surface owned by a traversal step
 * the marker has not physically reached? A queued surface may not present, may
 * not take focus, and may not be counted as the current stop's live follow-up.
 *
 * Takes either the server's reveal source or a bare `CardName` (a prompt's
 * `choiceContext` source), so the drawn batch, the target pick and the resource
 * placement of one copied action are all judged by the same rule.
 */
export function hydroStepQueuedFor(
  source: CardDrawRevealSource | CardName | undefined): boolean {
  const card = typeof source === 'string' ? source as CardName :
    revealSourceCard(source);
  return hydroStepQueued(stepLedger(), card);
}

/** The cell that owes this surface, or −1 — the diagnostic form of the gate. */
export function hydroStepOwnerFor(
  source: CardDrawRevealSource | CardName | undefined): number {
  const card = typeof source === 'string' ? source as CardName :
    revealSourceCard(source);
  return hydroStepOwnerPosition(stepLedger(), card);
}

/**
 * The STANDING PLAN declares this source as one of its own steps — queued OR
 * already activated (unlike `hydroStepQueuedFor`, which answers only for the
 * not-yet-reached half). This is the ownership witness the flow's close gate
 * reads beside the claim: a claim is released/retained per batch and can
 * lawfully be between homes for a flush, while the plan is the walk's own
 * ledger for its whole life. An empty plan owns nothing by construction.
 */
export function hydroPlanDeclaresSource(
  source: CardDrawRevealSource | CardName | undefined): boolean {
  // (`planLegs` is an edge of its own: with the cursor alone as its reactive shadow, a read between the cursor's last move and
  // the plan's clearing kept «a later step owns this source» for good, and the batch waited for a walk that was over.)
  void hydroMarkerState.planCursor;
  const card = typeof source === 'string' ? source as CardName :
    revealSourceCard(source);
  return card !== undefined && planLegs.value.some((l) => l.sourceCard === card);
}

/**
 * THE SOURCE CARD OF THE ACTIVE STEP — the card whose action the stage the
 * marker is standing on repeats. This is what the workspace shows beside the
 * copied action's own prompt («ИСТОЧНИК · Центр ИИ»), and it exists exactly
 * while that step owns the scene.
 */
export function hydroActiveStepSourceCard(): CardName | undefined {
  return hydroActiveStepSource(stepLedger());
}

/** A step's cell has ARRIVED AND SETTLED — the activation ledger, read. */
export function hydroStepActivated(position: number): boolean {
  void activationLedger.rev;
  return activationLedger.activated.has(position);
}

export function hydroTraversalPaused(): boolean {
  return hydroMarkerState.planPaused;
}

/**
 * THE PLAN IS PARKED ON A FOREIGN ACTOR'S PROMPT STOP (Corporate Espionage:
 * the target's own interactive landing reward) — the actor's flow waits for a
 * decision that is not theirs, and the shell resumes it on the SERVER's own
 * evidence (the owner's committed position), never a timeout.
 */
export function hydroParkedForeignStop(): boolean {
  if (!hydroMarkerState.planPaused) {
    return false;
  }
  const parked = planLegs.value.find((l) => l.position === hydroMarkerState.parkedAt);
  return parked?.foreign === true && parked.stop === 'prompt';
}

/** The presentation's own marker cursor (−1 = no plan → server truth). */
export function hydroVisualTrackPosition(): number {
  return hydroMarkerState.planCursor >= 0 ? hydroMarkerState.visualPosition : -1;
}

/**
 * ABORT (submit error / stall) — recall the marker gracefully: the director
 * dissolves the proxy, the section restores, the WaitingFor error alert (if
 * any) explains. Never a false lock-in. Idempotent.
 */
export function abortHydroMarker(): void {
  clearArmSafety();
  clearClaimNet();
  clearPendingLockSafety();
  if (!hydroMarkerState.active && !lockResolve.armed && pendingLock === undefined &&
      hydroMarkerState.planCursor < 0) {
    return;
  }
  // A lock still owed to a director that never arrived is answered here, or
  // the transport's gate would hold the whole view behind a dead flight.
  const owed = pendingLock;
  pendingLock = undefined;
  owed?.();
  handle?.skip();
  handle = undefined;
  claimed = false;
  glide.end();
  hydroMarkerState.phase = 'idle';
  hydroMarkerState.color = '';
  // A traversal plan dies with the abort: the loop's epoch invalidates any
  // in-flight leg, the visual cursor yields to the server truth (the section
  // renders the real position again — the recovery-net semantics).
  planEpoch++;
  planLegs.value = [];
  planBaseColor = '';
  planSeedFrom = 0;
  pendingResumeWave = undefined;
  hydroMarkerState.planCursor = -1;
  hydroMarkerState.planLength = 0;
  hydroMarkerState.planPaused = false;
  hydroMarkerState.parkedAt = -1;
  hydroMarkerState.visualPosition = -1;
  // The gate is OPEN after an abort by construction (`planLegs` is what makes a
  // source owned), but the ledger is cleared too so a later plan cannot inherit
  // an activation this one earned.
  activationLedger.activated.clear();
  activationLedger.rev++;
  clearPlanProgressNet();
  recordHydroStepEvent('traversal:abort');
  pendingRewards = [];
  pendingAnswers = [];
  pendingKnown = {};
  rewardHoldSeeded = false;
  clearLandPresence();
  abortResourceTransfers();
  clearPanelRewardHold();
  const r = lockResolve.take();
  r?.();
  markerFlow.end({how: 'cancelled', reason: 'the marker was recalled'});
}

/** Test-only full reset. */
export function resetHydroMarker(): void {
  clearArmSafety();
  clearClaimNet();
  clearPendingLockSafety();
  clearPlanProgressNet();
  pendingLock = undefined;
  clearLandPresence();
  settleSeq++; // a glow still owed is not this game's any more
  markerFlow.end({how: 'cancelled', reason: 'reset'});
  handle = undefined;
  lockResolve.drop();
  claimed = false;
  pendingRewards = [];
  pendingAnswers = [];
  pendingKnown = {};
  rewardHoldSeeded = false;
  hydroMarkerState.rewardHoldOwed = false;
  hydroMarkerState.wavesActive = 0;
  planEpoch++;
  planLegs.value = [];
  planBaseColor = '';
  planSeedFrom = 0;
  pendingResumeWave = undefined;
  glide.end();
  hydroMarkerState.phase = 'idle';
  hydroMarkerState.fromPosition = 0;
  hydroMarkerState.toPosition = 0;
  hydroMarkerState.color = '';
  hydroMarkerState.nonce = 0;
  hydroMarkerState.reducedMotion = false;
  hydroMarkerState.settledPosition = -1;
  hydroMarkerState.planCursor = -1;
  hydroMarkerState.planLength = 0;
  hydroMarkerState.planPaused = false;
  hydroMarkerState.parkedAt = -1;
  hydroMarkerState.visualPosition = -1;
  activationLedger.activated.clear();
  activationLedger.rev++;
  trace = [];
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// Recall any in-flight marker glide (zombie-safe)
sessionState('hydro-marker', abortHydroMarker, 500);

// A PRESS THAT DID NOT LAND (refused, lost): what this module armed for it unwinds — declared here, run by the
// transport's ordered pass (architecture v2 — PLAN §5 · L1; the number is its place — `unwindUnlandedPress`).
const pressArm = onPressUnlanded('hydro-marker', abortHydroMarker, 30);
