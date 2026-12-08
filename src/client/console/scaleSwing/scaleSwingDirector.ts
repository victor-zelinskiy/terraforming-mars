/*
 * «ОБРАТНЫЙ ХОД» — the director of a PARAMETER SWING's scene (Turmoil Redux
 * TR47 Ecological Experiment; the pure half: `scaleSwingModel.ts`; contract:
 * docs/TURMOIL_REDUX_ECOLOGICAL_EXPERIMENT.md §5).
 *
 * The owner's accent of 2026-10-14: «шкалы должны подняться у всех игроков, а
 * затем те, что не на максимуме, уменьшиться обратно (полученный бонус шкал
 * остаётся) — честно и на глазах у всех». So the scene is ONE story told on the
 * board, in the card's printed order, on the mover's screen and on every
 * other seat's alike (all of them read the SAME server record):
 *
 *   SEED   — the transport's apply block (the SAME synchronous block as the
 *            view apply, own submit and poll alike): a fresh record (consumed
 *            once by `seq`) is planned against the two views; the board and
 *            the status strip are told to keep PRESENTING the scene's start
 *            (`setBoardSwingDisplay` — the park's display merge, under the
 *            park's own held values); the rating the scene itself flies (a
 *            raise that arrived together with its fall — the diff reads zero)
 *            is held on the panel, checked against the views first;
 *   STAGE  — the board the player can see (`boardBeatBoardWatchable`), the
 *            park done with these scales (a raise it held is ITS story), no
 *            board scene still playing (the removed ocean's departure first);
 *   UP     — each raise the scene owns: the value goes to the peak, the marker
 *            glides, and once it has ARRIVED the rating tokens are born on its
 *            rim and fly to the rating cell (the cell ticks per touchdown);
 *   DOWN   — after every raise's story (the scale beat's own tokens included):
 *            the fall in the record's order — the ocean count, then the
 *            temperature, then the oxygen — each leg one beat: its tag «−1 ·
 *            РТ остаётся» at its marker, the value steps down, the marker
 *            glides back, the HUD flips down; a parameter LEFT at its maximum
 *            is named «МАКС» in place and does not move;
 *   READ   — the tags stand for one read, then the display lets go (the live
 *            values are what it presented by then — nothing moves).
 *
 * HOLDS: while the scene PLAYS it is a blocking hold and a board-scene member
 * (the next prompt, a notification, another board story wait for it); while it
 * merely WAITS for its stage it is notification-only (a decision the player
 * owes is never delayed by a beat that waits for the board). Every wait is
 * bounded and owned by the scene's run: the stage is a presentation-ledger debt
 * that degrades honestly (the display lets go, the held rating ticks, nothing
 * flies), and every leg's arrival has its own ceiling. Reduced motion seeds
 * nothing — the values snap.
 */
import {reactive, watch, WatchStopHandle} from 'vue';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {motionNet, motionSpan} from '@/client/console/session/sessionWaits';
import {Color} from '@/common/Color';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {scaleMarkerPoses, scaleMarkerRestsOn} from '@/client/components/board/scaleMarkerArrival';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {LEDGER_TICK_MS, OwedStoryHandle, owePresentation, STORY_TELLING_GRACE_MS} from '@/client/console/presentationLedger';
import {captureGlobalParams, HeldGlobalParams} from '@/client/console/planetFocus';
import {
  boardBeatBoardWatchable, boardBeatParkWhy, boardCoverReasonsNow, boardOutOfViewForStory, boardBeatHoldsParam, boardBeatParkState, boardStoryHeldByPlayer, setBoardSwingDisplay,
} from '@/client/console/boardBeatPark';
import {registerBoardSceneMember} from '@/client/console/boardSceneMembers';
import {boardSceneSettling} from '@/client/console/rewardPayoutQuiet';
import {scaleStepRatingBusy, scaleStepRatingStageCovered} from '@/client/console/scaleStepReward/scaleStepRatingBeat';
import {scaleStepTokenOrigins} from '@/client/console/scaleStepReward/scaleStepRewardModel';
import {verifyRailReward} from '@/client/console/resourceTransfer/railReward';
import {
  beginPanelRewardHold, heldStock, releasePanelRewardHold, runResourceTransfers,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {RATING_RAIL_KEY, ResourceTransferSpec, TransferPoint, railRowKey} from '@/client/console/resourceTransfer/resourceTransferModel';
import {
  SWING_ARRIVAL_MAX_MS, SWING_HUD_FLIP_MS, SWING_LEG_GAP_MS, SWING_LIMIT_READ_MS, SWING_READ_MS, SWING_STAGE_DUE_MS,
  SwingLeg, SwingPlan, SwingTagKind, freshParameterSwings, swingPlanOf, swingPlanPlays, swingTagOf,
} from '@/client/console/scaleSwing/scaleSwingModel';
import {beginCeilingWait} from '@/client/console/waitGraph/ceilingWait';
import {deriveFlowRun} from '@/client/console/session/flowRun';
import {owedAnswer} from '@/client/console/session/owedAnswer';
import {until, WaitResult} from '@/client/console/kernel/flowScope';
import {flowClock} from '@/client/console/kernel/flowClock';
import {declareStory} from '@/client/console/story/storyBook';

/** The scene's own name — its holds, its ledger story. */
export const SCALE_SWING_KEY = 'scale-swing';

export type ScaleSwingPhase = 'idle' | 'waiting' | 'playing';

/** A tag standing at a marker (or at the HUD readout of a rail-less scale): the fall's «−1 · РТ остаётся», a limit's «МАКС». */
export type ScaleSwingTag = {
  id: number;
  accent: SwingLeg['accent'];
  kind: SwingTagKind;
  amount: number;
  /** The scale's own unit (°C · % · none for the ocean count). */
  unit: string;
  x: number;
  y: number;
  /** Where it stands: beside the board's marker, or under the status strip's readout. */
  anchor: 'marker' | 'hud';
};

export const scaleSwingState = reactive({
  phase: 'idle' as ScaleSwingPhase,
  /** The record the scene is telling (0 when idle). */
  seq: 0,
  /** The leg on stage (`up:temperature` · `down:oceans` · `max:oxygen`), '' between legs. */
  leg: '',
  /** Every leg the scene has played for the current record, in order — the probes' witness of the ORDER. */
  played: [] as Array<string>,
  tags: [] as Array<ScaleSwingTag>,
  /** The rating tokens the current record flies (0 when none). */
  tokens: 0,
  /** Past the stage's due — the player never came back to the board: the display let go, nothing flew. */
  due: false,
  /** The last record degraded somewhere (no stage, a promise the views did not keep, no marker to be born on). */
  degraded: false,
  /** Bumped by a redrive (the stage wait re-asks) and by the abort (a marker's arrival wait re-asks, and ends). */
  nudge: 0,
});

/*
 * THE FLOW IS A RUN OF THE TREE (architecture v2 — PLAN §10 · C4, the phase-keyed flows): DERIVED from its own phase,
 * so every writer of the phase moves the run by construction. It stands in the flow tree with its age while the
 * flow plays and ends with its session; the module's own reset (its session state) brings it to rest.
 *
 * …AND THE STAGE WAIT IS THE RUN's (FREEZE ZERO, stage 3 — every wait bounded and OWNED): it stands on this run's
 * scope, so whatever ends the scene ends it in the same stroke — the reset and the hold's ceiling put the phase back to
 * idle (the run ends), a session that ends under the scene ends the run (and `orphaned` brings the module to rest: a
 * shell that died without its leave pass, a player's own screen over the board — no hold of the scene's stood to be
 * recovered). No plain counter has to be heard for it to end, and its node cannot stand over a scene that is over.
 */
const swingRun = deriveFlowRun('scale-swing', () => scaleSwingState.phase !== 'idle', {kind: 'story', orphaned: () => resetScaleSwing()});

type Entry = {
  plan: SwingPlan;
  /** The rating tokens still held on the panel (one spec per token, released on its touchdown). */
  rating: Array<ResourceTransferSpec>;
  /** The claim map the board presents until the scene's raises have played (the threshold capture plays on the glide). */
  claims?: Record<string, Color>;
};

const queue: Array<Entry> = [];
const claimed = new Set<number>();
/** What the board presents for the queued records (first write wins per key — the scene glides from what was seen). */
let display: Partial<HeldGlobalParams> = {};
let displayClaims: Record<string, Color> | undefined;
let epoch = 0;
let running = false;
let tagSeq = 0;
/** The rating tokens in flight right now (spliced off their entry, released on touchdown) — the ceiling releases them. */
let flyingOwed: Set<ResourceTransferSpec> | undefined;
let debt: OwedStoryHandle | undefined;
const quietResolve = owedAnswer('scale-swing:quiet', {orphaned: () => []});
let quietPromise: Promise<void> = Promise.resolve();

function publishDisplay(): void {
  setBoardSwingDisplay(Object.keys(display).length > 0 ? display : undefined, displayClaims);
}

function openQuiet(): void {
  if (!quietResolve.armed) {
    quietPromise = new Promise<void>((resolve) => {
      quietResolve.arm(resolve);
    });
  }
}

function resolveQuiet(): void {
  const r = quietResolve.take();
  r?.();
}

/** The scene is ON STAGE (a blocking hold, a board-scene member). */
export function scaleSwingPlaying(): boolean {
  return scaleSwingState.phase === 'playing';
}

/** The scene is owed or playing. */
export function scaleSwingBusy(): boolean {
  return scaleSwingState.phase !== 'idle';
}

/** Resolves once the scene is quiet (at once when idle). */
export function scaleSwingQuiet(): Promise<void> {
  return scaleSwingState.phase === 'idle' ? Promise.resolve() : quietPromise;
}

// THE CEILING ENDS THE WEDGE, NOT JUST THE COUNT (both holds): a leg whose arrival / flight never reported, or a
// stage nobody granted, ends by the scene's own abort — every display key let go (the board and the HUD read the
// applied view), every held and in-flight rating released, the quiet resolved, the wedged run let go (epoch).
registerAnimationHoldSupplier(SCALE_SWING_KEY, scaleSwingPlaying, {
  diagnose: () => ({seq: scaleSwingState.seq, leg: scaleSwingState.leg, played: scaleSwingState.played.join(',')}),
  expire: () => {
    if (scaleSwingState.phase !== 'playing') {
      return;
    }
    console.warn(`[scaleSwingDirector] parameter swing scene (seq ${scaleSwingState.seq}, ${scaleSwingState.leg || 'between legs'}): outlived its ceiling — ended`);
    endScaleSwing();
  },
});
// Waiting for the board is NOTIFICATION-ONLY: a workspace whose conclusion waits on blocking holds must never wait
// for a scene that waits for the workspace to leave.
// …AND ONLY WHILE THE STORY WILL PLAY (the scale step's rating's law — #150): a swing owed behind the player's OWN
// screen waits for a stage only they can uncover, and the feed does not wait with it; its ceiling, if one is ever
// reached, says it waited for the player (#164 — CI's bottle, game 270: the oxygen's swing «held for over 35000 ms —
// leaked hold?» over a board the player kept covered by their section and a workspace).
registerAnimationHoldSupplier(`${SCALE_SWING_KEY}-owed`, () => scaleSwingState.phase === 'waiting' && boardStoryHeldByPlayer() === undefined, {
  scope: 'notification-only',
  heldForPlayer: boardStoryHeldByPlayer,
  diagnose: () => ({seq: scaleSwingState.seq, watchable: boardBeatBoardWatchable(), coveredBy: boardCoverReasonsNow(), settling: boardSceneSettling()}),
  expire: () => {
    if (scaleSwingState.phase !== 'waiting') {
      return;
    }
    console.warn(`[scaleSwingDirector] parameter swing stage wait (seq ${scaleSwingState.seq}): outlived its ceiling — ended`);
    endScaleSwing();
  },
});
registerBoardSceneMember(scaleSwingPlaying);

/**
 * SEED — the transport's apply block (own submit and poll alike), BEFORE the scale-step rating beat's seed: a
 * rating this scene holds is never held twice. Idempotent over echo frames (a record is claimed once).
 */
export function seedParameterSwings(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): void {
  if (after === undefined || before === undefined) {
    return;
  }
  const viewer = after.thisPlayer?.color;
  const sameSeat = before.id === after.id && before.thisPlayer?.color === viewer;
  const fresh = freshParameterSwings(before.game.parameterSwings, after.game.parameterSwings, sameSeat);
  let queued = false;
  for (const record of fresh) {
    if (claimed.has(record.seq)) {
      continue;
    }
    claimed.add(record.seq);
    const plan = swingPlanOf(record, captureGlobalParams(before.game), after.game, viewer);
    if (!swingPlanPlays(plan) || typeof document === 'undefined' || consoleReducedMotionActive()) {
      continue;
    }
    const entry: Entry = {plan, rating: []};
    if (plan.rating > 0) {
      // The raise's rating the scene flies itself (the fall arrived with it, so no diff reads it) — checked against
      // the views with what other owners already hold on that row as the known move.
      const cause: Array<ResourceTransferSpec> = Array.from({length: plan.rating}, () => ({channel: 'stock', resource: RATING_RAIL_KEY, amount: 1}));
      const already = heldStock(RATING_RAIL_KEY);
      const verdict = verifyRailReward({cause, reactions: [], ...(already > 0 ? {known: {[railRowKey(cause[0])]: already}} : {})}, before, after);
      if (verdict.cause.length > 0) {
        beginPanelRewardHold(verdict.cause);
        entry.rating = [...verdict.cause];
      } else {
        scaleSwingState.degraded = true;
        SWING_RATING_STORY.untold('mismatch', 'ticked', verdict.mismatches.join('; '), {units: plan.rating});
      }
    }
    if (plan.legs.some((leg) => leg.kind === 'up') && displayClaims === undefined) {
      entry.claims = {...(before.game.scaleBonusClaims ?? {})};
      displayClaims = entry.claims;
    }
    for (const [key, value] of Object.entries(plan.start) as Array<[keyof HeldGlobalParams, number]>) {
      if (display[key] === undefined) {
        display = {...display, [key]: value};
      }
    }
    queue.push(entry);
    queued = true;
  }
  if (claimed.size > 64) {
    const keep = [...claimed].slice(-32);
    claimed.clear();
    keep.forEach((seq) => claimed.add(seq));
  }
  if (queued) {
    publishDisplay();
    openQuiet();
    if (scaleSwingState.phase === 'idle') {
      scaleSwingState.phase = 'waiting';
    }
    void run();
  }
}

/** The stage stands: the board in view, the park done with these scales, no board scene still telling its part. */
function stageReady(e: Entry): boolean {
  void scaleSwingState.nudge;
  void boardBeatParkState.heldParams;
  if (!boardBeatBoardWatchable() || boardBeatParkState.draining || boardSceneSettling()) {
    return false;
  }
  return !e.plan.legs.some((leg) => boardBeatHoldsParam(leg.key));
}

/** A bounded wait on a reactive predicate — `true` when it held, `false` at the ceiling or an abort. */
function waitUntil(predicate: () => boolean, maxMs: number, myEpoch: number, node: {id: string, what: string, standing: () => string}): Promise<boolean> {
  if (predicate()) {
    return Promise.resolve(true);
  }
  // A wait that has to wait is a node of the wait graph; its ceiling ending it is said (`ceilingWait.ts`) — with what it stood on.
  const wait = beginCeilingWait({id: node.id, owner: 'scaleSwingDirector', what: node.what, maxMs: Math.max(50, maxMs), detail: node.standing()});
  return new Promise<boolean>((resolve) => {
    let done = false;
    // Both handles are read only from callbacks that fire after this block (a non-immediate watch, a delayed call).
    const finish = (ok: boolean) => {
      if (!done) {
        done = true;
        stop();
        cancelCeiling();
        forget();
        resolve(ok);
      }
    };
    // The ceiling SAYS itself when it fires, and it is a NET on the motion clock (a `timer` row, never «in flight»: the
    // swing's own predicate ends the wait, the net only names one that never came); the game screen leaving first lets
    // the wait go silently — its promise is resolved all the same.
    const owner = consoleSessionScope();
    const cancelCeiling = motionNet(Math.max(50, maxMs), `scaleSwingDirector: ${node.what}`, () => {
      wait.update(node.standing());
      wait.ceiling();
      finish(false);
    }, owner);
    const forget = owner.defer(() => {
      wait.end();
      finish(false);
    });
    // (`nudge` is the abort's reactive edge — `epoch` is a plain counter no watcher hears: an abort after the arm ended
    // this wait only at its net, and the net said a ceiling over a run that was over.)
    const stop: WatchStopHandle = watch(() => {
      void scaleSwingState.nudge;
      return epoch !== myEpoch ? 'abort' : predicate() ? 'yes' : 'no';
    }, (v) => {
      if (v !== 'no') {
        if (v === 'yes') {
          wait.met();
        } else {
          wait.end();
        }
        finish(v === 'yes');
      }
    });
  });
}

/** A wait on the GSAP clock — the clock the markers and the tokens animate on. */
function beat(ms: number): Promise<void> {
  return motionSpan(ms);
}

/** What the stage wait reads: the ledger's due came (the player never came back), the stage stands — or not yet. */
function stageVerdict(e: Entry): 'ready' | 'due' | undefined {
  return scaleSwingState.due ? 'due' : stageReady(e) ? 'ready' : undefined;
}

/**
 * THE STAGE WAIT's OWN BOUND. Its honest end is the ledger's due (the debt's `degrade` writes `due`, the wait reads it),
 * said by the ledger's heartbeat within a tick; this bound stands a few ticks past the LATEST the ledger can say it — the
 * due, and the grace of a story being told (the park's drain gliding these very scales when the due falls). It ends a
 * wait whose due never came — a debt the ledger no longer keeps — and never a healthy one. It is counted on the DEBT's
 * age (`OwedStoryHandle.owedMs`), never the wall: a spell of the player's screen ages neither (#377).
 */
const STAGE_BOUND_MS = SWING_STAGE_DUE_MS + STORY_TELLING_GRACE_MS + 4 * LEDGER_TICK_MS;

/**
 * THE STORY — the raise of a parameter swing pays its rating: one token per step off the marker onto the rating cell
 * (FREEZE ZERO, stage 8 — `story/storyBook.ts`). Told by its DOOR only today (slice 1b): a rating the views did not keep
 * ticks, said untold in every build — it was a line behind a build flag.
 */
const SWING_RATING_STORY = declareStory('token:swing-rating', {
  says: 'the raise of a parameter swing pays its rating: one token per step off the marker onto the rating cell',
  witness: 'touchdown',
  measured: true,
});

/** How a stage wait ended: the stage stood, its due came (or its bound), or the scene was over under it. */
type StageEnd = 'ready' | 'due' | 'over';

type Stage = {
  /** Decided at once (the stage stands — nothing is owed), or `undefined`: the run waits for it (`run`). */
  readonly now: StageEnd | undefined,
  /** What is left of the entry's ONE bound — a wait taken up again never starts a fresh one. */
  leftMs(): number,
  /**
   * The run's wait came back: close the books and say how it ended — or `undefined` when the stage it met is gone again
   * by the time the run reads it (the wait reads its condition INSIDE the stretch that moved it, the run moves on a
   * microtask later: the edge that gave the board back may also have opened the park's drain). The run then waits again,
   * within the same bound.
   */
  take(result: WaitResult<'ready' | 'due'>): StageEnd | undefined,
};

/**
 * STAGE — the books of the run's wait for it: the ledger's debt (its redrive, its due, its degrade) and the wait graph's
 * node (what holds it, the player's spells off its bound). The wait itself is the run's (`run`): it ends with the scene.
 */
function openStage(e: Entry): Stage {
  if (stageReady(e)) {
    return {now: 'ready', leftMs: () => 0, take: () => 'ready'};
  }
  debt?.settle();
  const mine = owePresentation({
    id: SCALE_SWING_KEY,
    ready: () => stageReady(e),
    redrive: () => {
      scaleSwingState.nudge++;
    },
    dueMs: SWING_STAGE_DUE_MS,
    // THE SWING IS A STORY OWED ON THE BOARD — like every other (`boardOutOfViewForStory`: the park's, a scale step's,
    // a cell's): behind a screen of the player's own its debt does not age, and it is told when they come back. It aged
    // there (#377, the bottle's game 229015: thirty-eight seconds in the player's section and workspace, then the board
    // back and the park's drain opening on it — and the due fell 1.1 s into the drain: «degraded after 40s — watchable,
    // draining», a story nobody was shown, filed a defect).
    waitsOn: () => boardOutOfViewForStory(),
    // …AND THE PARK GLIDING THESE SCALES IS THE SWING's OWN BEGINNING (a raise the park held is ITS story — the stage
    // waits for it): a due that falls inside the drain is the story being told, given the ledger's bounded grace.
    telling: () => boardBeatParkState.draining,
    degrade: () => {
      scaleSwingState.due = true;
    },
    diagnose: () => ({
      seq: e.plan.seq, watchable: boardBeatBoardWatchable(), coveredBy: boardCoverReasonsNow(), draining: boardBeatParkState.draining, settling: boardSceneSettling(),
      held: e.plan.legs.filter((leg) => boardBeatHoldsParam(leg.key)).map((leg) => leg.key),
    }),
  });
  debt = mine;
  // The wait waits: a node of the wait graph beside its ledger story, the due ending it said (`ceilingWait.ts`).
  // Which of the stage's conditions holds the swing: the board's cover, the park's drain, a board scene, the held scales.
  const standing = (): string => {
    const held = e.plan.legs.filter((leg) => boardBeatHoldsParam(leg.key)).map((leg) => leg.key);
    // (A drain that holds the stage is named by its STEP — #377: «park draining» 40 s over a board in plain view, and the
    // line could not say which step of the drain never came.)
    return `swing ${e.plan.seq} · ${e.plan.legs.length} legs · board ${boardBeatBoardWatchable() ? 'watchable' : 'covered'}` +
      `${boardBeatParkState.draining ? ` · park draining (${boardBeatParkWhy()})` : ''}` +
      `${boardSceneSettling() ? ' · a board scene settling' : ''}${held.length > 0 ? ` · parked ${held.join(', ')}` : ''}`;
  };
  const wait = beginCeilingWait({id: 'scale-swing:stage', owner: 'scaleSwingDirector', what: 'the stage of the scale swing', maxMs: SWING_STAGE_DUE_MS + STORY_TELLING_GRACE_MS, detail: standing()});
  // THE PLAYER's TIME IS NOT THE WAIT's (the landing law — #165, CI's bottle game 270: «overdue ceiling:scale-swing:stage
  // … board covered · parked oxygenLevel — past its 40 s bound — standing 42 s»): the story's own due stops while the
  // player keeps the board covered by a screen of theirs (`waitsOn` above), and the node's bound stops with it — on
  // every spell the debt stops on, and under the player's own aim besides.
  const offPlayer: WatchStopHandle = watch(() => boardOutOfViewForStory() ?? boardStoryHeldByPlayer(), (why) => wait.heldByPlayer(why), {immediate: true});
  // (The debt's age, as its due counts it — `undefined` once the ledger no longer keeps it: the bound is all that is left.)
  const owedLeftMs = (): number | undefined => {
    const owed = mine.owedMs();
    return owed === undefined ? undefined : Math.max(0, STAGE_BOUND_MS - owed);
  };
  const deadline = flowClock().now() + STAGE_BOUND_MS;
  return {
    now: undefined,
    leftMs: () => owedLeftMs() ?? Math.max(0, deadline - flowClock().now()),
    take: (result) => {
      const met = result.status === 'met' ? result.value : undefined;
      if (met === 'ready' && stageVerdict(e) !== 'ready') {
        return undefined;
      }
      // A bound reached while the debt is still young — the player's screen stopped its age, never the wall — is waited
      // again, for what is left of it.
      if (result.status === 'bound' && (owedLeftMs() ?? 0) > 0) {
        return undefined;
      }
      offPlayer();
      // (Its OWN debt — a run ended under its wait comes back a microtask later, after a run seeded in the abort's task
      // opened one.)
      mine.settle();
      if (debt === mine) {
        debt = undefined;
      }
      if (met === 'ready') {
        wait.met();
        return 'ready';
      }
      if (met === 'due' || result.status === 'bound') {
        wait.update(standing());
        // (…THE DUE OVER THE PLAYER's OWN SCREEN is the story they did not watch — applied untold, a planned end,
        // never a defect: #167, CI's bottle game 270 again, the swing's due met with the board under the player's
        // section and workspace. With the board in plain view the same due is still a defect.)
        wait.ceiling(boardStoryHeldByPlayer());
        return 'due';
      }
      // The scene's run ended under the wait (the abort, the session): nothing is said — the run that ended it says why.
      wait.end();
      return 'over';
    },
  };
}

function markerOf(accent: SwingLeg['accent']): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.querySelector<HTMLElement>(`.scale-marker[data-scale-marker="${accent}"]`);
}

/** The status strip's readout of a parameter (the rail-less ocean count's only on-screen home). */
function hudCellOf(accent: SwingLeg['accent']): HTMLElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const icon = accent === 'oceans' ? 'ocean' : accent;
  return document.querySelector<HTMLElement>(`.con-status__param .wgt-icon--${icon}`)?.closest<HTMLElement>('.con-status__param') ?? null;
}

function visibleBox(el: HTMLElement | null): DOMRect | undefined {
  const box = el?.getBoundingClientRect();
  return box !== undefined && box.width > 1 && box.height > 1 && box.bottom > 0 && box.top < window.innerHeight ? box : undefined;
}

/** Stand a tag where the leg is seen: beside its marker, else under its HUD readout. */
function showTag(leg: SwingLeg): void {
  const tag = swingTagOf(leg);
  if (tag === undefined) {
    return;
  }
  const marker = leg.accent === 'oceans' ? undefined : visibleBox(markerOf(leg.accent));
  const hud = marker === undefined ? visibleBox(hudCellOf(leg.accent)) : undefined;
  const box = marker ?? hud;
  if (box === undefined) {
    scaleSwingState.degraded = true;
    return;
  }
  scaleSwingState.tags = [...scaleSwingState.tags, {
    id: ++tagSeq,
    accent: leg.accent,
    kind: tag.kind,
    amount: tag.amount,
    unit: tag.unit,
    // Beside the marker (its right rim, its centre line); under the readout (its centre, its foot).
    x: marker !== undefined ? box.right + box.width * 0.15 : box.left + box.width / 2,
    y: marker !== undefined ? box.top + box.height / 2 : box.bottom + 4,
    anchor: marker !== undefined ? 'marker' : 'hud',
  }];
}

/** Move the presented value of one parameter (the board and the HUD read it — the marker glides, the HUD flips). */
function present(key: keyof HeldGlobalParams, value: number): void {
  display = {...display, [key]: value};
  publishDisplay();
}

/** The leg's own arrival: the marker resting on the value, or — a rail-less scale — the HUD's flip. */
async function arrival(leg: SwingLeg, value: number, myEpoch: number): Promise<void> {
  if (leg.accent === 'oceans' || markerOf(leg.accent) === null) {
    await beat(motionMs(SWING_HUD_FLIP_MS));
    return;
  }
  const accent = leg.accent;
  const arrived = await waitUntil(() => {
    void scaleMarkerPoses[accent];
    return scaleMarkerRestsOn(accent, value);
  }, motionCeilingMs(SWING_ARRIVAL_MAX_MS), myEpoch, {id: 'scale-swing:arrival', what: 'the marker resting on its value',
    standing: () => `${accent} marker to ${value} · pose ${scaleMarkerPoses[accent].moving ? `moving to ${scaleMarkerPoses[accent].target ?? ''}` : `resting on ${scaleMarkerPoses[accent].value ?? 'no value'}`}`});
  if (!arrived && epoch === myEpoch) {
    scaleSwingState.degraded = true;
  }
}

/** The raise's rating, one token per step, born on the marker's rim once it has arrived — the cell ticks per touchdown. */
async function flyRating(e: Entry, leg: SwingLeg & {kind: 'up'}): Promise<void> {
  const specs = e.rating.splice(0, Math.min(leg.tr, e.rating.length));
  if (specs.length === 0) {
    return;
  }
  const box = visibleBox(leg.accent === 'oceans' ? hudCellOf(leg.accent) : markerOf(leg.accent));
  if (box === undefined) {
    scaleSwingState.degraded = true;
    specs.forEach((spec) => releasePanelRewardHold(spec));
    return;
  }
  const origins: Array<TransferPoint> = scaleStepTokenOrigins({x: box.left, y: box.top, w: box.width, h: box.height}, specs.length);
  const owed = new Set(specs);
  flyingOwed = owed;
  await runResourceTransfers({
    specs,
    origins,
    source: {},
    arrival: 'auto',
    fromBoard: true,
    onArrive: (spec) => {
      if (owed.delete(spec)) {
        releasePanelRewardHold(spec);
      }
    },
    onDegrade: () => {
      scaleSwingState.degraded = true;
    },
  });
  // Whatever a token's honest fallback did not release — never strand a counter.
  owed.forEach((spec) => releasePanelRewardHold(spec));
  owed.clear();
  if (flyingOwed === owed) {
    flyingOwed = undefined;
  }
}

async function play(e: Entry, myEpoch: number): Promise<void> {
  scaleSwingState.played = [];
  scaleSwingState.tokens = e.rating.length;
  const ups = e.plan.legs.filter((leg): leg is SwingLeg & {kind: 'up'} => leg.kind === 'up');
  const falls = e.plan.legs.filter((leg) => leg.kind !== 'up');
  // UP — every raise the scene owns, the rating born on its marker once it has arrived.
  for (const leg of ups) {
    scaleSwingState.leg = `up:${leg.parameter}`;
    present(leg.key, leg.to);
    await arrival(leg, leg.to, myEpoch);
    if (epoch !== myEpoch) {
      return;
    }
    scaleSwingState.played = [...scaleSwingState.played, `up:${leg.parameter}`];
    if (leg.tr > 0) {
      await flyRating(e, leg);
      if (epoch !== myEpoch) {
        return;
      }
    }
    scaleSwingState.leg = '';
    await beat(motionMs(SWING_LEG_GAP_MS));
    // (A run aborted in the gap writes nothing more: its next leg would present a story value over the truth the abort
    // gave the board back — module state the next game's board reads.)
    if (epoch !== myEpoch) {
      return;
    }
  }
  if (e.claims !== undefined && displayClaims === e.claims) {
    displayClaims = undefined;
    publishDisplay();
  }
  // The raise's story told by the ordinary scale beat (an earlier response's tokens, born at the peak) lands first.
  await waitUntil(() => !scaleStepRatingBusy(), motionCeilingMs(SWING_ARRIVAL_MAX_MS * 3), myEpoch,
    {id: 'scale-swing:rating-landed', what: 'the landing of the scale rating tokens',
      standing: () => `swing ${e.plan.seq} · the scale step rating beat ${scaleStepRatingBusy() ? 'still owed or flying' : 'quiet'} · ` +
        `${scaleStepRatingStageCovered() || 'its stage in view'}`});
  if (epoch !== myEpoch) {
    return;
  }
  // DOWN — the fall in the record's order: the ocean count, the temperature, the oxygen; a limit named in place.
  for (const leg of falls) {
    scaleSwingState.leg = `${leg.kind}:${leg.parameter}`;
    showTag(leg);
    if (leg.kind === 'down') {
      present(leg.key, leg.to);
      await arrival(leg, leg.to, myEpoch);
    } else {
      await beat(motionMs(SWING_LIMIT_READ_MS));
    }
    if (epoch !== myEpoch) {
      return;
    }
    scaleSwingState.played = [...scaleSwingState.played, `${leg.kind}:${leg.parameter}`];
    scaleSwingState.leg = '';
    await beat(motionMs(SWING_LEG_GAP_MS));
    if (epoch !== myEpoch) {
      return;
    }
  }
  // READ — the tags stand for one read; then the display lets go (it presents the live values by now).
  await beat(motionMs(SWING_READ_MS));
}

/** Let go of an entry: its display keys (no other queued record still presents them), whatever rating it still holds. */
function release(e: Entry): void {
  e.rating.splice(0).forEach((spec) => releasePanelRewardHold(spec));
  if (displayClaims === e.claims) {
    displayClaims = undefined;
  }
  const stillPresented = new Set(queue.filter((other) => other !== e).flatMap((other) => Object.keys(other.plan.start)));
  const next: Partial<HeldGlobalParams> = {};
  for (const [key, value] of Object.entries(display) as Array<[keyof HeldGlobalParams, number]>) {
    if (stillPresented.has(key)) {
      next[key] = value;
    }
  }
  display = next;
  publishDisplay();
}

async function run(): Promise<void> {
  if (running) {
    return;
  }
  running = true;
  const myEpoch = ++epoch;
  try {
    while (epoch === myEpoch && queue.length > 0) {
      const e = queue[0];
      scaleSwingState.phase = 'waiting';
      scaleSwingState.seq = e.plan.seq;
      scaleSwingState.due = false;
      // STAGE — a wait of the scene's OWN RUN (`swingRun`), bounded, its books beside it (`openStage`). Whatever ends the
      // scene ends the run, and the run's end cancels the wait in that very stroke. (The owner is taken ONCE: a wait
      // taken up again after an abort asks an ended run, and comes back cancelled at once — never a fresh wait elsewhere.)
      const owner = swingRun.scope ?? consoleSessionScope();
      const stage = openStage(e);
      let end = stage.now;
      while (end === undefined) {
        const result = await owner.wait(until('the stage of the scale swing', () => stageVerdict(e)), {bound: {ms: stage.leftMs(), quiet: 'said by the ceiling line'}});
        end = stage.take(epoch === myEpoch ? result : {status: 'cancelled', reason: 'the scene was aborted'});
      }
      if (epoch !== myEpoch) {
        return;
      }
      if (end === 'ready') {
        scaleSwingState.phase = 'playing';
        await play(e, myEpoch);
        if (epoch !== myEpoch) {
          return;
        }
      } else {
        // Past its due: the player never came back to the board — the display lets go, the rating ticks. (Or the run
        // ended under the wait with no abort of the module's: the same honest letting go.)
        scaleSwingState.degraded = true;
      }
      queue.shift();
      release(e);
      scaleSwingState.tags = [];
      scaleSwingState.leg = '';
    }
  } finally {
    // An aborted run never touches the flag: the reset already cleared it, and a run seeded since owns it now.
    if (epoch === myEpoch) {
      running = false;
      scaleSwingState.phase = 'idle';
      scaleSwingState.seq = 0;
      scaleSwingState.tokens = 0;
      resolveQuiet();
    }
  }
}

/**
 * THE CEILING'S END — the abort (`resetScaleSwing`) for a scene that outlived its hold, less the game-switch
 * forgetting: the claimed records stay claimed (an echo frame never replays the story), the tokens in flight released.
 */
function endScaleSwing(): void {
  const flying = flyingOwed;
  flyingOwed = undefined;
  flying?.forEach((spec) => releasePanelRewardHold(spec));
  flying?.clear();
  const keep = [...claimed];
  resetScaleSwing();
  keep.forEach((seq) => claimed.add(seq));
  scaleSwingState.degraded = true;
}

/** Abort / game switch / shell teardown: stop, let go of every display key, release every held rating. Idempotent. */
export function resetScaleSwing(): void {
  epoch++;
  // THE ABORT IS A REACTIVE EDGE (invariant 17): `epoch` is plain, and a wait whose watcher reads it hears nothing. The
  // stage wait is the run's and ends with it (the phase written idle below ends the run); the nudge is the edge a
  // marker's arrival wait rides.
  scaleSwingState.nudge++;
  running = false;
  debt?.settle();
  debt = undefined;
  for (const e of queue.splice(0)) {
    e.rating.splice(0).forEach((spec) => releasePanelRewardHold(spec));
  }
  display = {};
  displayClaims = undefined;
  setBoardSwingDisplay(undefined);
  claimed.clear();
  scaleSwingState.phase = 'idle';
  scaleSwingState.seq = 0;
  scaleSwingState.leg = '';
  scaleSwingState.played = [];
  scaleSwingState.tags = [];
  scaleSwingState.tokens = 0;
  scaleSwingState.due = false;
  scaleSwingState.degraded = false;
  resolveQuiet();
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// A parameter swing's scene (TR47): its display lets go, its held rating ticks.
sessionState('scale-swing', resetScaleSwing, 90);
