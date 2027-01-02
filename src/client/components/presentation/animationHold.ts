/**
 * @console-shared LIVE — console native stands on this file, so it is NOT covered
 * by the desktop-UI deprecation. Full quality bar applies (tests, guards, i18n).
 * Before changing it, check the console consumers in docs/DESKTOP_DEPRECATION_AUDIT.md.
 */
/*
 * ANIMATION HOLD — the ONE registry through which every CRITICAL premium
 * animation (card deal / reveal, tile flight, resource-chip transfers, marker
 * glides, ceremonies, future scenes) reports "I own the screen right now" to
 * the presentation orchestrator (presentationFlow) — WITHOUT the game logic
 * ever knowing how the animation is implemented (GSAP / rAF / CSS).
 *
 * WHY: the per-flow module states already gate the COMMIT (the WaitingFor
 * `holdingFor*` promises resolve on the real GSAP completion), but the
 * POST-COMMIT halves (reveal beats, reward chips, ceremonies) and the
 * poll-driven notification feed were invisible to the orchestrator — a new
 * modal / toast could mount OVER a still-running scene. Registering a hold
 * makes the scene a first-class foreground occupant: notifications queue
 * behind it, mandatory surfaces (task host / draft / mandatory modal) wait,
 * and the moment the LAST hold releases, the orchestrator's existing
 * freed-transition drains the queue. There is NO timer in this chain: the
 * release IS the flow's own completion signal (GSAP onComplete → the flow's
 * `active`/phase flag drops); the ceiling below is a leak net, never pacing.
 *
 * TWO ATTACHMENT STYLES (pick one per animation):
 *
 *  1. SUPPLIER — for module-state flows that already expose a reactive
 *     "the scene owns the foreground" predicate:
 *         registerAnimationHoldSupplier('played-hero', playedHeroHolding);
 *     The predicate's own lifecycle (end / abort / safety timers) releases
 *     the hold on EVERY path with zero extra bookkeeping — skip, reduced
 *     motion, unmount and errors are handled wherever the flow already
 *     handles them.
 *
 *  2. HANDLE — for component beats / one-off timelines:
 *         const hold = beginAnimationHold('terraforming-ceremony');
 *         ... hold.release();   // idempotent — call from every exit path
 *     Convenience wrappers: `holdAnimationWhile(label, promise)` releases on
 *     settle (resolve OR reject); `holdForGsapAnimation(label, tl)` releases
 *     on the timeline's natural completion AND on kill/interrupt (chained —
 *     it never clobbers an existing onInterrupt), so composed timelines and
 *     skip contracts work without any extra code.
 *
 * TWO SCOPES:
 *  - 'blocking' (default) — the scene lives OUTSIDE the mandatory surfaces:
 *    it blocks notification delivery AND holds mandatory surfaces
 *    (isMandatoryPromptsHeld) until it completes.
 *  - 'notification-only' — the cinematic runs INSIDE a mandatory surface
 *    (the card-deal inside the task host / start scene): it must block
 *    notifications but MUST NOT hold the very surface that hosts it —
 *    holding it would unmount the scene's own stage (a self-deadlock).
 *
 * SAFETY CEILING: a hold (or a supplier stuck true) longer than `maxHoldMs`
 * (default 35 s — deliberately ABOVE every flow's own safety timer, so the
 * flow's abort always fires first and cleans up its visuals) is force-
 * released with a console.warn. The game can never be frozen by a leaked
 * hold; a ceiling release only risks a modal over a stuck animation — the
 * honest degraded mode.
 *
 * The registry is Vue-reactive: presentationFlow folds the counts into its
 * occupancy flags, so the existing blocked/freed broadcast (which drains the
 * notification queue and re-mounts held surfaces) fires the instant the last
 * hold releases — the UI continues immediately, never a fixed delay.
 *
 * EVERY HOLD IS A RUN OF THE FLOW TREE (architecture v2 — docs/claude/console/architecture-v2/PLAN.md §10 · C2). A
 * hold that stands is a `scene` scope of the flow kernel, opened in the session that stands when it rises
 * (`scene:hold:<label>#n` under `session:game#n`; under the lobby when no game screen is up): the tree names every scene
 * that owns the foreground and since when, the ceiling is a timer OWNED by that scope (the kernel's clock — one
 * clock, a manual one in a spec), and the run ends exactly once — `done` when its flow lets go, `expired` at the
 * ceiling (or when a net ends it), `cancelled` when ITS SESSION ENDS UNDER IT. That last end is the one the registry
 * did not have: a hold raised in a game that is gone used to stand into the next one for the rest of its 35 s (a
 * supplier whose module nobody reset — for ever, masked only by the ceiling). Now the session's end is the ceiling:
 * the hold is taken down through its owner's recovery, the same door the ceiling uses, at the moment the game screen
 * leaves. A manual hold's handle carries its scope (`hold.scope`) — a beat's own timers and waits belong IN it
 * (`hold.scope.after(…)`), and end with it.
 */
import {computed, reactive, watch} from 'vue';
import {ReactivePredicate, reactivePredicate} from '@/client/components/presentation/reactivityWitness';
import {FlowScope, ScopeEnd} from '@/client/console/kernel/flowScope';
import {traceFlow} from '@/client/console/kernel/flowTrace';
import {FrameWatch, watchFrames} from '@/client/console/kernel/frameWitness';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {pageNow} from '@/client/console/kernel/flowClock';

export type AnimationHoldScope = 'blocking' | 'notification-only';

export type AnimationHoldOptions = {
  /** Default 'blocking' — see the scope contract above. */
  scope?: AnimationHoldScope,
  /** Leak-net ceiling; keep it ABOVE the flow's own safety timer. */
  maxHoldMs?: number,
  /**
   * Optional leak-diagnosis hook. Called ONCE, the instant the safety ceiling
   * force-releases this hold, and its return value is appended to the warn —
   * so a leaked hold prints WHY it was still held (which flights / flags were
   * stuck), never a bare "leaked hold?". Must not throw (guarded) and must be
   * cheap (it runs on the ceiling path only). Reuse for any hold that can leak.
   */
  diagnose?: () => unknown,
  /**
   * THE OWNER'S HONEST RECOVERY, run when the ceiling fires (and when the
   * foreground watchdog expires the hold). The ceiling used to only MASK a
   * leaked supplier — exclude it from the counts while the owning module's
   * state stayed wedged: the input gates, busy conjunctions and close gates
   * reading that state directly stayed stuck long past the "release" (field
   * log 2026-09-10: «tile-placement-remote» and «hydro-marker» each held
   * 35 s, were "force-released", and their flows stayed frozen regardless).
   * A supplier whose module HAS an abort/recall registers it here; the
   * ceiling then ends the WEDGE, not just the hold. Guarded (a throw is
   * warned, never propagated); called once per rising edge.
   */
  expire?: () => void,
  /**
   * WHAT THE HOLD WAITS FOR when it is not an animation (the wait graph's target — `waitGraphSources.ts`): `player` —
   * its release is the player's (a press, a reading); `server` — another seat's / the server's event. Undeclared = a
   * VISIBLE motion: a blocking hold standing with nothing moving on the page is then a dead end, ended through `expire`
   * (`motionWitness.ts`). Declare it on any hold that may honestly stand STILL.
   */
  waitsFor?: 'player' | 'server',
  /**
   * WHY THE HOLD WAITS ON THE PLAYER RIGHT NOW — the dynamic half of `waitsFor: 'player'` (FREEZE ZERO, PLAN § 8
   * stage 1: a line's tier is decided by WHO OWNS the wait, never by how long it stood). A hold that is usually a
   * motion and sometimes stands behind the player's own choice — a score share whose token waits for a board the
   * player keeps covered — says so here (`undefined` = it does not). A net that would call a long hold «leaked»
   * asks `playerOwnedHolds()` first.
   */
  heldForPlayer?: () => string | undefined,
  /**
   * THE HOLD IS A DOOR HELD SHUT, NOT A SCENE PLAYING — its owner has played and now stands in the screen's handoff
   * (`console/screenHandoff.ts`), keeping the foreground while what the screen still OWES the player finishes under
   * it. An owed story never waits FOR such a hold: the hold waits for the story. Asked through
   * `blockingHoldsPlaying()` by whoever «waits out every scene that owns the screen».
   * WHY: the generation scene's rise waits for every hold but its own (the handoff's `animation` reason), and the card
   * reaction's chain — whose hold stands while it WAITS — waited for every blocking hold, the scene's included: a
   * mutual wait, ended only by the reaction's 12 s ceiling (`wait-graph/ceiling/card-reaction:blocking-quiet`,
   * `console-terraforming-deal` (D) on CI — 8 repeats of 78 once a seat's reaction and the generation's change could
   * arrive in ONE view; never in 30 before).
   */
  handsOver?: () => boolean,
  /**
   * THE STEP THE FLOW IS ON — for a hold that stands over a CHAIN of steps, each bounded by its own wait (a card's
   * reaction: the cause's scenes, the rating's touchdown, the rise, the payouts). The word's CHANGE is progress: a net
   * that asks «did this hold outlive one animation?» counts from the last step (`movedAt`), never from the first — the
   * law the chain's own waits already keep (#260). A flow stuck on one step changes nothing and is a leak as before; the
   * hold's ceiling counts from the rising edge whatever the steps. Built of the flow's own reactive facts, never of time.
   * WHY: the feed called a reaction «leaked» at 12.6 s while it was rising — it had waited out the play, its pay-back and
   * the rating one after another, each in its bound (#415, a whole game played by a pad).
   */
  step?: () => string,
};

/**
 * Idempotent release token — safe to call from every exit path, twice over. `scope` is the hold's run in the flow
 * tree: it lives exactly as long as the hold stands (released, expired, or its session gone), so a timer or a wait
 * opened in it can never outlive the beat it serves.
 */
export type AnimationHold = {release: () => void, readonly scope: FlowScope<'scene'>};

/** Above every per-flow safety timer (largest today: the deck-draw 30 s). */
export const DEFAULT_MAX_HOLD_MS = 35_000;

type SupplierEntry = {
  scope: AnimationHoldScope,
  waitsFor: 'player' | 'server' | undefined,
  maxHoldMs: number,
  /** The flow's predicate, DECLARED through the reactivity witness (see `registerAnimationHoldSupplier`). */
  supplier: ReactivePredicate<boolean>,
  diagnose: (() => unknown) | undefined,
  heldForPlayer: (() => string | undefined) | undefined,
  handsOver: (() => boolean) | undefined,
  expire: (() => void) | undefined,
  /** The flow's own step (`AnimationHoldOptions.step`), the last word it said and when that word came. */
  step: (() => string) | undefined,
  stepSaid: string | undefined,
  stepSince: number | undefined,
  stop: () => void,
  /** The hold's run while it stands and is bounded (the ceiling is a timer owned by it). `undefined` = not holding,
   *  or past its ceiling (masked until an honest false). */
  run: FlowScope<'scene'> | undefined,
  /** Epoch ms of the current rising edge (undefined = not holding). */
  heldSince: number | undefined,
  /** …and since when its bound runs, where the bound was given anew (`keepsTheDoorForThePlayer`). */
  boundSince?: number,
};

/** A hold's run: a `scene` scope in the session that stands NOW (the game's; the lobby's when no game screen is up). */
function openHoldRun(label: string): FlowScope<'scene'> {
  return consoleSessionScope().open('scene', `hold:${label}`);
}

/** The ceiling's name in the wait table (`⟵ waits «the hold's ceiling» 1.2s/35s`). */
const CEILING = 'the hold\'s ceiling';

/** Run a hold's owner recovery safely — its failure is warned, never thrown
 *  into the ceiling timer / the watchdog. */
function safeExpireRecovery(label: string, expire: (() => void) | undefined): void {
  if (expire === undefined) {
    return;
  }
  try {
    expire();
  } catch (e) {
    console.warn(`[animation-hold] the "${label}" owner recovery threw`, e);
  }
}

/** Run a hold's diagnose hook safely — a throwing/absent hook degrades to ''. */
function safeDiagnose(diagnose: (() => unknown) | undefined): string {
  if (diagnose === undefined) {
    return '';
  }
  try {
    const info = diagnose();
    return info === undefined ? '' : ` — ${typeof info === 'string' ? info : JSON.stringify(info)}`;
  } catch (e) {
    return ` — (diagnose threw: ${String(e)})`;
  }
}

/** Registered flow predicates (functions — kept OUTSIDE the reactive store). */
const suppliers = new Map<string, SupplierEntry>();
/**
 * A MANUAL hold's diagnosis and owner recovery (kept off the reactive store — functions, not state). The options'
 * contract is the supplier's: «run when the ceiling fires (and when the foreground watchdog expires the hold)» — a
 * manual hold that dropped its handle at the ceiling while its owner stayed wedged was the sitting's freeze of
 * 2026-10-26 (the director's run kept waiting on a beat nobody would finish; only an unmount ended it).
 */
const manualRecovery = new Map<number, {diagnose: (() => unknown) | undefined, expire: (() => void) | undefined}>();
/** A manual hold's run in the flow tree (kept off the reactive store — a scope, not state). */
const manualRuns = new Map<number, FlowScope<'scene'>>();

const store = reactive({
  /** Bumped on (un)register so the counts computed re-scans the Map. */
  version: 0,
  /** Live imperative holds (beginAnimationHold). */
  manual: new Map<number, {label: string, scope: AnimationHoldScope, since: number, maxHoldMs: number, waitsFor?: 'player' | 'server'}>(),
  /** Supplier labels past the safety ceiling — excluded until they go false. */
  expired: new Set<string>(),
  /**
   * Labels excluded for the REST OF THE SESSION — a recurring leak the console
   * foreground watchdog gave up on. Unlike `expired` this is never lifted by a
   * falling edge, and it covers MANUAL holds by label too: a source that
   * re-creates `beginAnimationHold('x')` in a loop defeats any expiry that only
   * deletes the current handle. Quarantining costs that one animation its
   * serialization; leaving it costs the player a frozen event queue.
   */
  quarantined: new Set<string>(),
});

let nextHoldId = 1;

const supplierWarned = new Set<string>();

/** A throwing supplier must never break the orchestrator's flags(). */
function safeRead(label: string, supplier: () => boolean): boolean {
  try {
    return supplier();
  } catch (e) {
    if (!supplierWarned.has(label)) {
      supplierWarned.add(label);
      console.warn(`[animation-hold] supplier "${label}" threw — treated as not holding`, e);
    }
    return false;
  }
}

const counts = computed((prev: {all: number, blocking: number} | undefined) => {
  void store.version;
  let all = 0;
  let blocking = 0;
  for (const [label, entry] of suppliers) {
    if (store.expired.has(label) || store.quarantined.has(label) || !safeRead(label, entry.supplier)) {
      continue;
    }
    all++;
    if (entry.scope === 'blocking') {
      blocking++;
    }
  }
  for (const hold of store.manual.values()) {
    if (store.quarantined.has(hold.label)) {
      continue;
    }
    all++;
    if (hold.scope === 'blocking') {
      blocking++;
    }
  }
  // IDENTITY-STABLE when nothing changed. The console watchdog bumps
  // `store.version` every second (the phantom-hold net — see
  // refreshAnimationHolds), and a fresh {all, blocking} object every bump made
  // every dependent — the admission signals, the idle flags, presentationFlow —
  // re-derive once a second on a perfectly quiet board. Returning the previous
  // object keeps Vue's value-change check false, so the re-poll of the supplier
  // predicates (the net itself, cheap) is where the tick now ENDS.
  if (prev !== undefined && prev.all === all && prev.blocking === blocking) {
    return prev;
  }
  return {all, blocking};
});

// ── the contract ─────────────────────────────────────────────────────────────

/**
 * Register a flow's reactive "the scene owns the foreground" predicate.
 * Idempotent by label (a re-register replaces the previous entry — safe under
 * HMR / shared test bundles). The predicate is polled REACTIVELY (it reads
 * the flow's own reactive state), so the hold releases the instant the flow's
 * completion signal drops the flag — end, abort, skip, safety, unmount alike.
 */
export function registerAnimationHoldSupplier(label: string, supplier: () => boolean, options?: AnimationHoldOptions): void {
  unregisterAnimationHoldSupplier(label);
  const entry: SupplierEntry = {
    scope: options?.scope ?? 'blocking',
    waitsFor: options?.waitsFor,
    maxHoldMs: options?.maxHoldMs ?? DEFAULT_MAX_HOLD_MS,
    // EVERY SUPPLIER IS WITNESSED (`reactivityWitness.ts`): the counts and the ceiling's watch below are caches over
    // a predicate the registry does not own, so a non-reactive term in it is a latch — the witness names it and
    // heals both caches through the predicate's own epoch. The sweep (`refreshAnimationHolds`) stays the net.
    supplier: reactivePredicate(`hold:${label}`, supplier),
    diagnose: options?.diagnose,
    heldForPlayer: options?.heldForPlayer,
    handsOver: options?.handsOver,
    expire: options?.expire,
    step: options?.step,
    stepSaid: undefined,
    stepSince: undefined,
    stop: () => {},
    run: undefined,
    heldSince: undefined,
  };
  // The ceiling: a supplier stuck true past maxHoldMs is EXPIRED (excluded
  // from the counts, with a warn) until it honestly goes false again — and
  // its OWNER RECOVERY runs, so the wedge behind the hold ends too, not just
  // the hold's own count. The watch is the FAST PATH; the sweep in
  // `refreshAnimationHolds` is the truth (see armCeiling/disarmCeiling).
  const stopHolding = watch(() => safeRead(label, supplier), (holding) => {
    if (holding) {
      armCeiling(label, entry);
    } else {
      disarmCeiling(label, entry);
    }
  }, {immediate: true});
  // (The flow's steps are read at their own edges, and by the sweep as the net — `noteHoldStep`.)
  const stopSteps = entry.step === undefined ? undefined : watch(() => sayStep(entry), () => noteHoldStep(entry));
  entry.stop = () => {
    stopHolding();
    stopSteps?.();
  };
  suppliers.set(label, entry);
  store.version++;
}

/** The word of the flow's step right now — a throwing hook says nothing. */
function sayStep(entry: SupplierEntry): string | undefined {
  try {
    return entry.step?.();
  } catch {
    return undefined;
  }
}

/** A standing hold whose flow came to ANOTHER step moved now (its first word is the rising edge's own, no step). */
function noteHoldStep(entry: SupplierEntry): void {
  if (entry.step === undefined || entry.heldSince === undefined) {
    return;
  }
  const said = sayStep(entry);
  if (said === undefined || said === entry.stepSaid) {
    return;
  }
  if (entry.stepSaid !== undefined) {
    entry.stepSince = pageNow();
  }
  entry.stepSaid = said;
}

/** Take a supplier's run off the entry and end it (idempotent) — the registry's own endings all go through here, so
 *  the run's end listener can tell them from the one ending it does not make: its session going. */
function endSupplierRun(entry: SupplierEntry, end: ScopeEnd): void {
  const run = entry.run;
  entry.run = undefined;
  run?.end(end);
}

/**
 * CAN THE PLAYER ANSWER right now — does the screen take a press (the liveness arbiter's own `accepting`: no beat in
 * flight absorbing input, no stranded question, no hand-over owed)? Injected by the console's supervisor: this module
 * stands below the console and imports nothing of it. With no shell (the desktop tree, a unit test) nobody says
 * otherwise, and a hold's own word stands.
 */
let playerCanAnswerProbe: {canAnswer: () => boolean, answerOnTheWire?: () => boolean} | undefined;

/**
 * `answerOnTheWire` — the SECOND fact the supervisor knows and this module cannot: a submit is on the wire and the
 * server has not answered it. A hold that stands meanwhile stands behind that answer, and the answer's bound is the
 * transport's own (its minute of silence): the hold's ceiling does not come due under it (`whenCeilingDue`).
 */
export function registerPlayerCanAnswerProbe(probe: (() => boolean) | undefined, answerOnTheWire?: () => boolean): void {
  playerCanAnswerProbe = probe === undefined ? undefined : {canAnswer: probe, answerOnTheWire};
}

export function playerCanAnswerNow(): boolean {
  try {
    return playerCanAnswerProbe?.canAnswer() !== false;
  } catch {
    return true;
  }
}

function answerOnTheWireNow(): boolean {
  try {
    return playerCanAnswerProbe?.answerOnTheWire?.() === true;
  } catch {
    return false;
  }
}

/** How often a ceiling that came due under an unanswered submit looks again. */
const CEILING_WIRE_RECHECK_MS = 1000;
/** The least a ceiling re-armed over a starved page waits before it asks again (the page's paint is read per look). */
const CEILING_REARM_MIN_MS = 1000;

/**
 * THE CEILING COMES DUE — but never under a submit the server has not answered, and never counting that silence. The
 * silence is the transport's to bound; a hold that stood behind it has not had ITS time yet — what it waits for (the
 * answer's story, the player's next press once the stage is handed back) starts when the wire goes quiet. So a
 * ceiling that comes due under the silence waits for the quiet (looking once a second) and then gives the hold its
 * own bound again, whole; a hold that outlives THAT is the leak it always was.
 * (FREEZE ZERO, stage 4 — the fault pass: `animation-hold/ceiling/parliament-reward-owed`, thirty-five seconds into
 * a server silent for the transport's sixty — and then a second after it, over a seat that had just been handed its
 * answer back.)
 */
function whenCeilingDue(run: {after(ms: number, what: string, fn: () => void): unknown}, ms: number, due: () => void, silenced = false): void {
  run.after(silenced ? CEILING_WIRE_RECHECK_MS : ms, CEILING, () => {
    if (answerOnTheWireNow()) {
      whenCeilingDue(run, ms, due, true);
      return;
    }
    if (silenced) {
      whenCeilingDue(run, ms, due);
      return;
    }
    due();
  });
}

/**
 * THE CEILING COUNTS THE TIME THE PAGE GAVE THE MOTION, never the wall (CI's autopilot on `4d74b4f9a0`, game 570: the
 * tab hidden for twelve seconds under the sitting's verdict, «parliament-sitting:verdict» ended by its ceiling — a
 * planned line over a page that painted nothing, and the feed's starvation behind it). A hold claims a story is
 * PLAYING; on a page that does not paint the story cannot play, so its bound waits: when the wall bound comes over a
 * starved page (`FrameWatch.starved`), the ceiling is armed again for what the motion has not yet been given. A page
 * that paints spends the budget and the ceiling ends a leak as before; a page never painted again ends nothing —
 * nobody is looking at it.
 *
 * …AND NEVER THE PLAYER'S TIME AT A DOOR (#40, 2027-01-02): a hold that has PLAYED and keeps a door shut (`handsOver`) while the player still takes what
 * they are owed has no motion to bound — the door's own wait is (`screenHandoff`, which stops its clock for them). Counted as a leak, the generation's
 * scene was ended under a card the player was reading in the viewer, and the draft it was to stand up never rose. The bound is given again, whole.
 */
function whenPaintedCeilingDue(run: {after(ms: number, what: string, fn: () => void): unknown}, maxHoldMs: number, painted: FrameWatch, due: () => void,
  atThePlayersDoor: () => boolean = () => false): void {
  const check = (): void => {
    if (atThePlayersDoor()) {
      whenCeilingDue(run, maxHoldMs, check);
      return;
    }
    const given = painted.motionMs();
    if (painted.starved() !== undefined && given < maxHoldMs) {
      whenCeilingDue(run, Math.max(CEILING_REARM_MIN_MS, maxHoldMs - given), check);
      return;
    }
    due();
  };
  whenCeilingDue(run, maxHoldMs, check);
}

/**
 * WHY a ceiling ended a hold — in the line's own words. WHO OWNS THE WAIT DECIDES WHAT THE LINE IS (FREEZE ZERO,
 * PLAN § 8 stage 1), and the ceiling asks the hold itself first: a hold that waits on the PLAYER right now
 * (`heldForPlayer` — said in the present tense, with its reason) ended on a bound over somebody's reading, never on a
 * leak: `(planned: the hold waits for the player — …)`. Then the page: `(planned: the page painted …)` when it was
 * not painting while the hold stood (`kernel/frameWitness.ts`). The old suspicion only when neither is true.
 */
function ceilingWhy(painted: FrameWatch, heldForPlayer: (() => string | undefined) | undefined): string {
  let player: string | undefined;
  try {
    player = heldForPlayer?.();
  } catch {
    player = undefined;
  }
  if (player !== undefined) {
    // …AND THE PLAYER MUST BE ABLE TO ANSWER (the tier audit of 2026-11-18, row 2): «waits for the player» over a
    // screen whose pad is shut — a beat in flight absorbs every press, the question is stranded, a hand-over is owed —
    // waits for nobody. That ceiling is a DEFECT, and the line says both halves.
    if (!playerCanAnswerNow()) {
      return `(the hold says it waits for the player — ${player.replace(/[()]/g, '')} — but nothing on screen takes a press)`;
    }
    return `(planned: the hold waits for the player — ${player.replace(/[()]/g, '')})`;
  }
  const starved = painted.starved();
  return starved === undefined ? '(leaked hold?)' : `(planned: ${starved})`;
}

/** The hold has played, it keeps the screen's door (`handsOver`), and what it waits for there is the player's own press — one the screen takes. */
function keepsTheDoorForThePlayer(label: string, entry: SupplierEntry): boolean {
  if (entry.handsOver === undefined || entry.heldForPlayer === undefined || !safeRead(label, entry.handsOver)) {
    return false;
  }
  try {
    return entry.heldForPlayer() !== undefined && playerCanAnswerNow();
  } catch {
    return false;
  }
}

/** Arm the ceiling for a supplier's rising edge (idempotent): the hold's run opens, bounded. */
function armCeiling(label: string, entry: SupplierEntry): void {
  if (entry.run !== undefined || store.expired.has(label) || store.quarantined.has(label)) {
    return;
  }
  entry.heldSince = entry.heldSince ?? pageNow();
  entry.boundSince = undefined;
  noteHoldStep(entry);
  const run = openHoldRun(label);
  entry.run = run;
  // (A hold claims a story is PLAYING: the page's paint is witnessed for as long as it stands — see the ceiling below.)
  const painted = watchFrames();
  run.onEnd(() => painted.stop());
  // (The ceiling counts the time the page GAVE the motion — `whenPaintedCeilingDue`.)
  const due = (): void => {
    if (entry.run !== run) {
      return;
    }
    entry.run = undefined;
    store.expired.add(label);
    console.warn(`[animation-hold] "${label}" held for over ${entry.maxHoldMs}ms — force-released by the safety ceiling ${ceilingWhy(painted, entry.heldForPlayer)}${safeDiagnose(entry.diagnose)}`);
    safeExpireRecovery(label, entry.expire);
    run.end({how: 'expired', bound: `the ${entry.maxHoldMs} ms ceiling`});
  };
  whenPaintedCeilingDue(run, entry.maxHoldMs, painted, due, () => {
    const at = keepsTheDoorForThePlayer(label, entry);
    if (at) {
      entry.boundSince = pageNow(); // (the bound begins anew, and every reader of it is told so: `ActiveHoldWait.since`)
    }
    return at;
  });
  run.onEnd(() => {
    if (entry.run !== run) {
      return; // ended by the registry — the falling edge, the ceiling, a net, an unregister
    }
    // ITS SESSION ENDED UNDER IT. The flow still says it owns the foreground of a game screen that is gone: that is the
    // ceiling's case, met NOW instead of 35 s into the next game — masked until an honest false, and the owner's
    // recovery ends the wedge behind it.
    entry.run = undefined;
    if (suppliers.get(label) === entry && !store.expired.has(label) && !store.quarantined.has(label) && safeRead(label, entry.supplier)) {
      store.expired.add(label);
      traceFlow(pageNow(), 'cancel', run.id, 'still held when its session ended — ended through its owner\'s recovery');
      safeExpireRecovery(label, entry.expire);
    }
  });
}

/** Disarm the ceiling on a supplier's falling edge (idempotent): the hold's run is done. */
function disarmCeiling(label: string, entry: SupplierEntry): void {
  endSupplierRun(entry, {how: 'done'});
  entry.heldSince = undefined;
  entry.stepSaid = undefined;
  entry.stepSince = undefined;
  store.expired.delete(label);
}

/** Remove a registered supplier (per-instance flows / test cleanup). */
export function unregisterAnimationHoldSupplier(label: string): void {
  const entry = suppliers.get(label);
  if (entry === undefined) {
    return;
  }
  entry.stop();
  entry.supplier.dispose();
  endSupplierRun(entry, {how: 'cancelled', reason: 'its supplier was unregistered'});
  suppliers.delete(label);
  store.expired.delete(label);
  store.version++;
}

/**
 * Take a manual hold out of the registry and end its run (idempotent — `undefined` when it is already gone). Every
 * ending of a manual hold goes through here: the registry forgets it FIRST, so the run's own end listener — which
 * exists for the one ending the registry does not make, its session going — finds nothing left to do.
 */
function dropManualHold(id: number, end: ScopeEnd): {label: string, diagnose: (() => unknown) | undefined, expire: (() => void) | undefined} | undefined {
  const hold = store.manual.get(id);
  if (hold === undefined) {
    return undefined;
  }
  store.manual.delete(id);
  const recovery = manualRecovery.get(id);
  manualRecovery.delete(id);
  const run = manualRuns.get(id);
  manualRuns.delete(id);
  run?.end(end);
  return {label: hold.label, diagnose: recovery?.diagnose, expire: recovery?.expire};
}

/**
 * Begin an imperative hold (component beats / one-off animations). The
 * returned release is idempotent; the ceiling auto-releases a leaked handle.
 */
export function beginAnimationHold(label: string, options?: AnimationHoldOptions): AnimationHold {
  const id = nextHoldId++;
  const maxHoldMs = options?.maxHoldMs ?? DEFAULT_MAX_HOLD_MS;
  store.manual.set(id, {label, scope: options?.scope ?? 'blocking', since: pageNow(), maxHoldMs, waitsFor: options?.waitsFor});
  if (options?.diagnose !== undefined || options?.expire !== undefined) {
    manualRecovery.set(id, {diagnose: options.diagnose, expire: options.expire});
  }
  const run = openHoldRun(label);
  manualRuns.set(id, run);
  const painted = watchFrames();
  run.onEnd(() => painted.stop());
  whenPaintedCeilingDue(run, maxHoldMs, painted, () => {
    const why = ceilingWhy(painted, options?.heldForPlayer);
    const dropped = dropManualHold(id, {how: 'expired', bound: `the ${maxHoldMs} ms ceiling`});
    if (dropped !== undefined) {
      console.warn(`[animation-hold] "${label}" held for over ${maxHoldMs}ms — force-released by the safety ceiling ${why}${safeDiagnose(dropped.diagnose)}`);
      // The ceiling ends the WEDGE, not just the count: the owner's recovery runs (the supplier's contract).
      safeExpireRecovery(label, dropped.expire);
    }
  });
  run.onEnd((end) => {
    // Still in the registry = nobody released it and no net ended it: ITS SESSION ENDED UNDER IT. A handle cannot stand
    // into the next game — it goes with the game screen that raised it, through its owner's recovery (the wedge behind
    // it — a director's run awaiting a beat nobody will finish — ends too).
    const dropped = dropManualHold(id, end);
    if (dropped !== undefined) {
      traceFlow(pageNow(), 'cancel', run.id, 'still held when its session ended — released with it');
      safeExpireRecovery(label, dropped.expire);
    }
  });
  return {
    scope: run,
    release: () => {
      dropManualHold(id, {how: 'done'});
    },
  };
}

/** Hold for a promise's whole lifetime — releases on resolve AND reject. */
export function holdAnimationWhile<T>(label: string, work: Promise<T>, options?: AnimationHoldOptions): Promise<T> {
  const hold = beginAnimationHold(label, options);
  return work.finally(() => hold.release());
}

/**
 * The minimal completion surface of a GSAP animation (Tween / Timeline),
 * typed STRUCTURALLY so this module never depends on gsap itself — the
 * contract is "something that completes or gets interrupted", not GSAP.
 */
export type GsapLikeAnimation = {
  /** GSAP animations are thenable — resolves on NATURAL completion only. */
  then(onFulfilled?: (value: unknown) => unknown): PromiseLike<unknown>;
  /** GSAP's callback accessor — getter with 1 arg, setter with 2. */
  eventCallback(type: string, callback?: ((...args: Array<unknown>) => void) | null): unknown;
};

/**
 * Attach a hold to a GSAP animation for its whole critical lifetime:
 * releases on natural completion (`.then()` — works for single tweens and
 * composed timelines alike) AND on kill/interrupt (`onInterrupt`, chained so
 * an existing handler keeps firing). A `.then()` never fires for a killed
 * animation — that is exactly what the interrupt path and the ceiling cover.
 */
export function holdForGsapAnimation(label: string, animation: GsapLikeAnimation, options?: AnimationHoldOptions): AnimationHold {
  const hold = beginAnimationHold(label, options);
  void animation.then(() => hold.release());
  const previous = animation.eventCallback('onInterrupt');
  animation.eventCallback('onInterrupt', function(this: unknown, ...args: Array<unknown>) {
    if (typeof previous === 'function') {
      previous.apply(this, args);
    }
    hold.release();
  });
  return hold;
}

// ── reads (the orchestrator + diagnostics) ──────────────────────────────────

/**
 * Force the counts to re-derive, whatever the suppliers read.
 *
 * THE HAZARD THIS CLOSES. `counts` is a Vue `computed` over predicates the
 * registry does not own, and the ceiling is a `watch` over the same predicates.
 * Both silently assume every supplier reads REACTIVE state — and a supplier
 * that reads a plain module `let` invalidates neither. The cached count then
 * sticks at whatever it last was: `foregroundBlockReason()` reports 'animation'
 * with nothing holding, the ceiling never arms, and an expiry finds nothing to
 * expire (reading the predicate directly correctly says false), so it can never
 * be cured. That shipped as a dead game — `hand-delivery`'s `activeRuns`.
 *
 * The predicate contract still stands and is still the fix at the source; this
 * is the net under it. The console's 1 s tick calls it, so the registry can
 * never be more than one second stale for ANY supplier, present or future.
 *
 * …AND THE CEILING GETS THE SAME NET (2026-09-12). The ceiling used to live
 * ONLY in the per-supplier `watch`, which fires on REACTIVE edges — and both
 * of its failure modes shipped in one field log:
 *  · a MISSED FALLING edge (the remote-placement queue drains through its
 *    degrade path, touching no reactive field) leaves a stale ceiling timer
 *    that fires at 35 s over an honestly idle module — a false
 *    «force-released» alarm, and `oldestAnimationHoldAgeMs` (the watchdog's
 *    leak-vs-slow discriminator) lies for the whole window;
 *  · a MISSED RISING edge is the dangerous direction — the counts (this
 *    sweep) DO see the hold, so it blocks notifications and mandatory
 *    surfaces, while the ceiling that would bound it NEVER ARMS: an
 *    unbounded freeze with no safety and no owner recovery.
 * So the same sweep that re-derives the counts now RECONCILES every
 * supplier's ceiling against a fresh predicate read: predicate true with no
 * timer → arm (the hold is bounded from at most one tick late); predicate
 * false with a timer → disarm quietly (the routine case for a non-reactive
 * term — never a warn). The watch stays as the zero-latency fast path.
 */
export function refreshAnimationHolds(): void {
  store.version++;
  for (const [label, entry] of suppliers) {
    if (store.quarantined.has(label)) {
      disarmCeiling(label, entry); // a quarantined label needs no ceiling
      continue;
    }
    if (safeRead(label, entry.supplier)) {
      armCeiling(label, entry); // no-op while expired — the mask holds until an honest false
      noteHoldStep(entry);
    } else {
      disarmCeiling(label, entry);
    }
  }
}

/** Every live hold (both scopes) — blocks notification delivery. */
export function animationHoldCount(): number {
  return counts.value.all;
}

/** The 'blocking'-scope subset — additionally holds MANDATORY surfaces. */
export function blockingAnimationHoldCount(): number {
  return counts.value.blocking;
}

export function isAnimationHoldActive(): boolean {
  return counts.value.all > 0;
}

/**
 * Force the CEILING right now, for every hold that is currently live — the
 * console foreground watchdog has PROVEN that nothing is rendered behind them.
 * Returns the labels expired, for the recovery warn.
 *
 * Same semantics as the timed ceiling: a supplier is EXPIRED (excluded from the
 * counts until it goes honestly false again), a manual handle is dropped (it has
 * no falling edge, exactly as the ceiling treats it). Without this the watchdog
 * could clear every lease and admission signal and STILL leave the notification
 * queue blocked — `foregroundBlockReason()` returns 'animation' first — for the
 * remainder of the 35 s ceiling, which is the freeze it exists to end.
 */
export function expireActiveAnimationHolds(permanent = false): ReadonlyArray<string> {
  const expired: Array<string> = [];
  for (const [label, entry] of suppliers) {
    if (!store.expired.has(label) && !store.quarantined.has(label) && safeRead(label, entry.supplier)) {
      store.expired.add(label);
      if (permanent) {
        store.quarantined.add(label);
      }
      // Its run ends HERE: the ceiling's timer goes with it, so the owner's recovery runs once — not again at 35 s.
      endSupplierRun(entry, {how: 'expired', bound: 'the foreground watchdog'});
      safeExpireRecovery(label, entry.expire);
      expired.push(`animation:${label}${permanent ? ' (quarantined)' : ''}`);
    }
  }
  for (const [id, hold] of [...store.manual]) {
    const dropped = dropManualHold(id, {how: 'expired', bound: 'the foreground watchdog'});
    safeExpireRecovery(hold.label, dropped?.expire);
    if (permanent) {
      store.quarantined.add(hold.label);
    }
    expired.push(`animation:${hold.label}${permanent ? ' (quarantined)' : ''}`);
  }
  return expired;
}

/**
 * How long the LONGEST-running live hold has been up (0 when nothing holds).
 *
 * WHY THE CONSUMER NEEDS THIS. An animation hold is self-bounded BY CONTRACT
 * (its flow's own completion or safety timer releases it), and some legitimately
 * run with NOTHING on screen — `planet-focus` deliberately keeps a blocking hold
 * through its owed scale beat, up to its own 15 s safety, while the board looks
 * perfectly idle. To a DOM-evidence stall check that is indistinguishable from a
 * leak, so the console watchdog cried "the screen was stuck" over a working
 * cinematic. Age is the discriminator: past every flow's own safety, a hold is
 * a leak; before it, it is just slow.
 */
export function oldestAnimationHoldAgeMs(): number {
  const now = pageNow();
  let oldest = 0;
  for (const [label, entry] of suppliers) {
    if (store.expired.has(label) || store.quarantined.has(label) || entry.heldSince === undefined) {
      continue;
    }
    if (safeRead(label, entry.supplier)) {
      oldest = Math.max(oldest, now - entry.heldSince);
    }
  }
  for (const hold of store.manual.values()) {
    if (!store.quarantined.has(hold.label)) {
      oldest = Math.max(oldest, now - hold.since);
    }
  }
  return oldest;
}

/** Diagnostics (?gpDebug / dev): what is holding right now. */
export function activeAnimationHoldLabels(): Array<string> {
  void store.version;
  const labels: Array<string> = [];
  for (const [label, entry] of suppliers) {
    if (!store.expired.has(label) && !store.quarantined.has(label) && safeRead(label, entry.supplier)) {
      labels.push(`${label}[${entry.scope}]`);
    }
  }
  for (const hold of store.manual.values()) {
    if (!store.quarantined.has(hold.label)) {
      labels.push(`${hold.label}[${hold.scope}]`);
    }
  }
  return labels;
}

/**
 * THE BLOCKING HOLDS THAT ARE SCENES PLAYING — every live blocking hold but the ones that only hold the door through
 * the screen's handoff (`AnimationHoldOptions.handsOver`). What a story owed to the player waits out before it rises:
 * it never cuts into a scene that owns the screen, and it never waits for a scene that is waiting for IT.
 */
export function blockingHoldsPlaying(): Array<string> {
  void store.version;
  const labels: Array<string> = [];
  for (const [label, entry] of suppliers) {
    if (entry.scope === 'blocking' && !store.expired.has(label) && !store.quarantined.has(label) && safeRead(label, entry.supplier) &&
        !(entry.handsOver !== undefined && safeRead(label, entry.handsOver))) {
      labels.push(label);
    }
  }
  for (const hold of store.manual.values()) {
    if (hold.scope === 'blocking' && !store.quarantined.has(hold.label)) {
      labels.push(hold.label);
    }
  }
  return labels;
}

/**
 * DO THE STANDING HOLDS ALL WAIT ON THE PLAYER? The reasons, joined — or `undefined` when none stands or at least one
 * is a motion nobody is waited for (then a long hold is what the nets always took it for). A supplier's hold says so
 * dynamically (`heldForPlayer`) or by declaration (`waitsFor: 'player'`); a manual hold by its declaration.
 */
export function playerOwnedHolds(): string | undefined {
  // (A hold «waits for the player» only while the player can answer — `playerCanAnswerNow`.)
  if (!playerCanAnswerNow()) {
    return undefined;
  }
  const reasons: Array<string> = [];
  for (const [label, entry] of suppliers) {
    if (store.expired.has(label) || store.quarantined.has(label) || !safeRead(label, entry.supplier)) {
      continue;
    }
    let why: string | undefined;
    try {
      why = entry.heldForPlayer?.();
    } catch {
      why = undefined;
    }
    if (why === undefined && entry.waitsFor !== 'player') {
      return undefined;
    }
    reasons.push(`${label}: ${why ?? 'waits for the player'}`);
  }
  for (const hold of store.manual.values()) {
    if (store.quarantined.has(hold.label)) {
      continue;
    }
    if (hold.waitsFor !== 'player') {
      return undefined;
    }
    reasons.push(`${hold.label}: waits for the player`);
  }
  return reasons.length === 0 ? undefined : reasons.join(' · ').replace(/[()]/g, '');
}

/**
 * IS THIS ONE STANDING HOLD THE PLAYER'S RIGHT NOW? A supplier that has a present-tense word (`heldForPlayer`) is taken
 * on that word ALONE: its declaration covers its motion too (a score share's token flies, then waits for the board the
 * player keeps covered), and the word is what tells the two apart. A supplier with no such word, or a manual hold, is
 * taken on its declaration (`waitsFor: 'player'`): reading such a hold's motion as the player's time costs a reader
 * only its own clock for that hold's life, which the registry's ceiling bounds. For a reader that must tell the
 * player's time from a motion (#260).
 */
export function holdHeldForPlayerNow(label: string): string | undefined {
  if (!playerCanAnswerNow()) {
    return undefined;
  }
  const entry = suppliers.get(label);
  if (entry !== undefined) {
    if (entry.heldForPlayer === undefined) {
      return entry.waitsFor === 'player' ? 'waits for the player' : undefined;
    }
    try {
      return entry.heldForPlayer()?.replace(/[()]/g, '');
    } catch {
      return undefined;
    }
  }
  for (const hold of store.manual.values()) {
    if (hold.label === label) {
      return hold.waitsFor === 'player' ? 'waits for the player' : undefined;
    }
  }
  return undefined;
}

/**
 * DOES THIS ONE STANDING HOLD WAIT ON THE PLAYER? Its reason — its own word (`heldForPlayer`) or its declaration
 * (`waitsFor: 'player'`) — or `undefined`. The single-hold form of `playerOwnedHolds`, for a reader that judges the
 * holds one by one (the feed's starvation: an old hold that waits for the player beside young scenes).
 */
export function holdWaitsForPlayer(label: string): string | undefined {
  if (!playerCanAnswerNow()) {
    return undefined;
  }
  const entry = suppliers.get(label);
  if (entry !== undefined) {
    let why: string | undefined;
    try {
      why = entry.heldForPlayer?.();
    } catch {
      why = undefined;
    }
    return (why ?? (entry.waitsFor === 'player' ? 'waits for the player' : undefined))?.replace(/[()]/g, '');
  }
  for (const hold of store.manual.values()) {
    if (hold.label === label) {
      return hold.waitsFor === 'player' ? 'waits for the player' : undefined;
    }
  }
  return undefined;
}

/**
 * WHAT EACH STANDING HOLD SAYS OF ITSELF (its owner's `diagnose`) — for a line that must name WHO holds and for what,
 * not only the hold's label (the feed's starvation line named «vp-shares» and sent its reader to reproduce it).
 */
export function activeAnimationHoldDetails(): Array<string> {
  const details: Array<string> = [];
  const said = (label: string, diagnose: (() => unknown) | undefined): void => {
    const detail = safeDiagnose(diagnose).replace(/^ — /, '').replace(/[()]/g, '').slice(0, 200);
    if (detail !== '') {
      details.push(`${label}: ${detail}`);
    }
  };
  for (const [label, entry] of suppliers) {
    if (!store.expired.has(label) && !store.quarantined.has(label) && safeRead(label, entry.supplier)) {
      said(label, entry.diagnose);
    }
  }
  for (const [id, hold] of store.manual) {
    if (!store.quarantined.has(hold.label)) {
      said(hold.label, manualRecovery.get(id)?.diagnose);
    }
  }
  return details;
}

/** A live hold as a wait: since when it stands (or since its bound was given anew — `keepsTheDoorForThePlayer`), its bound, whom it waits for — and when its flow last came to another step. */
export type ActiveHoldWait = {
  label: string, scope: AnimationHoldScope, since: number, maxHoldMs: number, waitsFor?: 'player' | 'server', playersNow?: string, movedAt?: number,
};

/**
 * THE HOLDS AS WAITS (the wait graph, Э4 — a mechanism enters the graph BY CONSTRUCTION): every hold standing now, with
 * its scope, since when it holds and its ceiling. Read by the graph's hold source once a tick (never reactive).
 */
export function activeAnimationHoldWaits(): Array<ActiveHoldWait> {
  const out: Array<ActiveHoldWait> = [];
  for (const [label, entry] of suppliers) {
    if (entry.heldSince !== undefined && !store.expired.has(label) && !store.quarantined.has(label)) {
      // …and the DYNAMIC half of `waitsFor: 'player'` (`heldForPlayer` — the hold's own present-tense word, honoured only
      // while the player CAN answer): the wait graph stands such a hold on the player too, never on a still motion alone.
      let playersNow: string | undefined;
      if (entry.heldForPlayer !== undefined && playerCanAnswerNow()) {
        try {
          playersNow = entry.heldForPlayer()?.replace(/[()]/g, '');
        } catch {
          playersNow = undefined;
        }
      }
      out.push({label, scope: entry.scope, since: entry.boundSince ?? entry.heldSince, maxHoldMs: entry.maxHoldMs, waitsFor: entry.waitsFor,
        ...(playersNow !== undefined ? {playersNow} : {}),
        ...(entry.stepSince !== undefined ? {movedAt: entry.stepSince} : {})});
    }
  }
  for (const hold of store.manual.values()) {
    if (!store.quarantined.has(hold.label)) {
      out.push({label: hold.label, scope: hold.scope, since: hold.since, maxHoldMs: hold.maxHoldMs, waitsFor: hold.waitsFor});
    }
  }
  return out;
}

/**
 * END ONE HOLD through its owner's recovery NOW (the wait graph's door for a hold that yields in a cycle, Э3): the same
 * path the ceiling runs — the supplier is excluded until it falls and its `expire` runs; a manual handle is dropped and
 * its `expire` runs. `false` when nothing of that label holds.
 */
export function expireAnimationHoldNow(label: string): boolean {
  let did = false;
  const entry = suppliers.get(label);
  if (entry !== undefined && entry.heldSince !== undefined && !store.expired.has(label)) {
    store.expired.add(label);
    store.version++;
    endSupplierRun(entry, {how: 'expired', bound: 'the wait graph'});
    safeExpireRecovery(label, entry.expire);
    did = true;
  }
  for (const [id, hold] of [...store.manual.entries()]) {
    if (hold.label === label) {
      const dropped = dropManualHold(id, {how: 'expired', bound: 'the wait graph'});
      safeExpireRecovery(label, dropped?.expire);
      did = true;
    }
  }
  return did;
}

// ── settle promise (imperative await for future call sites) ─────────────────

const settleResolvers: Array<() => void> = [];
const idleRef = computed(() => counts.value.all === 0);

watch(idleRef, (idle) => {
  if (idle && settleResolvers.length > 0) {
    const resolvers = settleResolvers.splice(0);
    for (const resolve of resolvers) {
      resolve();
    }
  }
});

/** Resolves the moment every hold has released — IMMEDIATELY when idle. */
export function whenAnimationsSettled(): Promise<void> {
  if (idleRef.value) {
    return Promise.resolve();
  }
  return new Promise((resolve) => settleResolvers.push(resolve));
}

// ── test support ─────────────────────────────────────────────────────────────

/** Test-only: drop every manual hold + expiry (suppliers mirror flow state,
 *  which the specs reset themselves; unregister per-spec labels explicitly). */
export function resetAnimationHoldsForTest(): void {
  for (const id of [...store.manual.keys()]) {
    dropManualHold(id, {how: 'cancelled', reason: 'test reset'});
  }
  manualRecovery.clear();
  manualRuns.clear();
  store.expired.clear();
  store.quarantined.clear();
}
