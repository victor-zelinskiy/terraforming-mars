/*
 * HAND INTAKE DIRECTOR — the ONE "cards physically arrive in the player's
 * hand" cinematic of the console shell. Every flow that puts project cards
 * into the hand ends HERE, with the same physical gesture: the face-up card
 * lifts off its surface, arcs down toward the bottom-centre hand dock,
 * flips face → back through the flight's heart (the hand is backs) and LAYS
 * DOWN onto its real slot in the pack — a soft decelerating placement with
 * a settle press, never a dive off-screen.
 *
 * Clients:
 *  - the STARTING-CARDS delivery (armDeliveryHold + runHandDelivery — the
 *    ceremony payment confirm flies the paid cards from the pay grid);
 *  - the reveal modal's takes («взять» = one cascade flight, «взять все» =
 *    the stack gesture: gather → flip → descend → peel into slots);
 *  - the SINGLE-CARD fullscreen take (consoleZoomMotion.playZoomDepart
 *    delegates the flight here — the inspected card itself flies into the
 *    hand);
 *  - the research/buy purchase confirm (ConsoleTaskHost) — the kept cards
 *    fly into the dock while the server processes the submit.
 *
 * ── THE THREE CONTRACTS ────────────────────────────────────────────────
 *
 * 1. THE COUNTER TICKS ONLY ON A PHYSICAL LANDING. `runHandIntake` fires
 *    `commit` (the host's submit / take state change) synchronously, then
 *    registers every name in `handDeliveryState.inFlight` in the SAME
 *    synchronous block — so the dock keeps the card hidden (with layout)
 *    and out of the shown count no matter when the server response lands.
 *    Each touchdown releases ONE copy: the real dock card materializes
 *    under the proxy (its own 260ms fade) and the «КАРТЫ» count ticks up.
 *    State is never delayed behind animation — only its PRESENTATION is.
 *
 * 2. DOCK ORDER IS THE LAW. Flights are sorted by the card's position in
 *    the hand pack (oldest → newest): a card lower in the pack departs and
 *    lands FIRST, each next card lands ON TOP of the one it covers in the
 *    final hand, and the proxies carry matching z — mid-flight overlap can
 *    never contradict the final stacking.
 *
 * 3. TARGETS ARE POLLED, NEVER ASSUMED. A delivered card may not be in
 *    `cardsInHand` yet (the research buy submits at lift — the response
 *    lands mid-flight). Each flight lifts off immediately and POLLS for its
 *    real dock slot (mounted held-hidden once the server response lands),
 *    arcing in the moment the slot's rect is stable. A card that never
 *    reaches the hand (or an unmeasurable dock) degrades to a quiet fade —
 *    the hold is released on every path, the dock can never stick withheld.
 *    A host whose card cannot be withheld on the answer (a free take) may
 *    opt into `aimAhead`: the arc then leaves on time toward the PREDICTED
 *    slot and still LANDS only on the polled one — the aim may be assumed,
 *    the landing never is.
 *
 * Reduced motion → instant commit + release (no proxies), the project
 * convention. A safety timeout force-finishes a stalled run.
 */

import {nextTick, reactive} from 'vue';
import {netEnded} from '@/client/diagnostics/netEnded';
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import type {PlayerViewModel} from '@/common/models/PlayerModel';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {beginDockIntakeAccent} from '@/client/console/handDock/consoleDockAccent';
import {conUiScale} from '@/client/console/consoleLayoutProfile';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {CARD_NATURAL_W} from '@/client/console/cardDeal/cardDealModel';
import {dockFaceRotation} from '@/client/console/handDock/handDockPresentation';
import {handBodiesOracle, BodyPose} from '@/client/console/handDock/handBodies';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {PROBE_TICK_FALLBACK_MS} from '@/client/console/probeTick';
import {FlowScope, motion, polled} from '@/client/console/kernel/flowScope';
import {STABLE_RECT_LOOK_MS} from '@/client/console/stableRect';
import {sourcesOfThePress, SourcesTicket} from '@/client/console/cardFlight/hiddenSources';
import {
  deliveryEl, handDeliveryState, nextDeliveryId, clearDeliveryFlights,
  releaseInFlight, removeDeliveryFlights,
} from '@/client/console/handDock/handDeliveryState';
import {span, whenPainted} from '@/client/console/session/sessionWaits';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {noteTransferTrail, transferTrailTail} from '@/client/console/resourceTransfer/consoleResourceTransfer';

export type HandIntakeRect = {left: number, top: number, width: number, height: number};

export type HandIntakeEntry = {
  name: CardName,
  /** The LIVE source slot (reveal strip / buy strip): measured AND held
   *  hidden (`.con-deal-hold`) the frame its proxy stands over it. */
  el?: HTMLElement,
  /** A pre-measured departure rect for a source that unmounts on commit
   *  (the pay grid, the fullscreen stage). Ignored when `el` is given. */
  rect?: HandIntakeRect,
  /**
   * The card is ALREADY face-down at its source (a take-in-place slot the
   * player flipped earlier) — its proxy spawns back side out, so a flipped
   * card never flashes open. The flight's own face→back turn is a no-op on
   * it (tween to the rotation it already holds).
   */
  back?: boolean,
};

export type HandIntakeOptions = {
  /**
   * The host's state commit (submit / mark-taken / dismiss). Fired
   * synchronously BEFORE the in-flight hold registers — the two land in one
   * reactive flush, so the arriving card is never visible in the dock
   * between "committed" and "landed".
   */
  commit?: () => void,
  /**
   * WHEN the commit fires.
   *
   * 'now' (default) — the historical contract above: before the proxies
   * exist. Correct when the commit does NOT remove the card from the screen
   * (a buy submit leaves its strip up until the server answers).
   *
   * 'staged' — inside the SAME synchronous block that positions the proxies
   * over the live cards and hides the originals. Use it whenever the commit
   * ITSELF unmounts the card (a drawn-reveal take drops it from the batch,
   * and the embedded reveal closes with it): committing three frames early
   * left a hole where the card had been — the card blinked out, the surface
   * folded, and only then did the flight begin. The in-flight hold still
   * registers up front, so the dock cannot show the card early either way.
   */
  commitAt?: 'now' | 'staged',
  /**
   * 'cascade' (default) — every card flies its own staggered arc (dock
   * order). 'stack' — «взять все»: the fan gathers into one back-stack
   * above the dock, pulses, then peels bottom-first into the slots.
   */
  mode?: 'cascade' | 'stack',
  /**
   * Fires once every proxy is positioned + visible (before the first flight
   * frame). The fullscreen depart hides its stage + closes the dialog here
   * — the proxy takes over in the same paint. Guaranteed to fire once on
   * EVERY path (incl. reduced motion / degenerate).
   */
  onStaged?: () => void,
  /**
   * THE ARC DOES NOT WAIT FOR THE WIRE. By default a flight (contract 3)
   * hovers over its source until the server's answer has put the card in the
   * hand and its pose has settled — invisible on a fast machine (the answer
   * lands inside the 240 ms lift), a card visibly HANGING IN THE AIR wherever
   * the answer or its apply is slow (a Deck-class CPU, a loaded machine, a
   * remote host). With `aimAhead` the leg leaves on time, aimed at where the
   * card WILL lie (`poseForIncoming`: appended at the hand's end, the order the
   * server keeps), and still LANDS only on the confirmed pose — the touchdown
   * re-reads it, and a card that never reaches the hand degrades exactly as
   * before. Opt in only where nothing can withhold the card on the answer (a
   * free take); a purchase can be refuted behind a payment
   * (`refuteWithheldIntake`), and flying such a card into the hand first
   * would show a card the player does not have.
   */
  aimAhead?: boolean,
};

/* ── run bookkeeping ─────────────────────────────────────────────────── */

/**
 * ⚠️ REACTIVE ON PURPOSE. This counter is read by an animation-hold SUPPLIER,
 * and that registry's whole contract is that a predicate reads REACTIVE state:
 * the count of live holds is a Vue `computed`, and the safety ceiling is a
 * `watch` over the predicate. A plain module `let` (what this was) tracks
 * nothing, so neither ever re-evaluates — the cached count sticks at whatever
 * it last happened to be, `foregroundBlockReason()` returns `'animation'`
 * forever with NOTHING actually holding, the 35 s ceiling never arms, and the
 * watchdog's expiry finds nothing to expire because reading the predicate
 * directly correctly reports false. That is precisely the reported deadlock:
 * «1 queued event(s) held behind an ANIMATION hold … (leaked hold: none named)»
 * — a count with no holds behind it.
 */
const runs = reactive({active: 0});
/** Bumped by resetHandDelivery — in-progress runs abort at their next gate. */
let gen = 0;

/**
 * Targets the SERVER has REFUTED for now — flown cards it turned out to be
 * WITHHOLDING behind a follow-up prompt. The canonical shape is the research
 * buy under Helion (or Luna Trade Federation): the buy submits at lift-off,
 * but `ChooseCards` grants the bought cards only in `SelectPaymentDeferred`'s
 * `andThen`, so the answer is a `payment` prompt and `cardsInHand` does NOT
 * grow. Left alone, each flight would look for its dock pose for the full
 * `TARGET_POSE_BUDGET_MS` — a stale `cardArrival` admission claim GATING the
 * very payment prompt that releases the cards (a deadlock the foreground
 * watchdog then "cures" with «Экран завис»). A refuted target skips the poll
 * and degrades to the honest quiet fade at once.
 */
const refutedTargets = new Set<string>();

/** Is this name's arrival refuted (exported for the specs)? */
export function intakeTargetRefuted(name: CardName): boolean {
  return refutedTargets.has(name as string);
}

/**
 * Called on EVERY applied player view (the shell's playerView observer).
 * STRUCTURAL, never a title: a `payment` question standing while a flown
 * card is absent from `cardsInHand` PROVES the server is withholding that
 * card behind the payment — the server asks one thing at a time, so the
 * card cannot arrive until the payment is answered. A card already granted
 * (in the hand) keeps its flight: the pose it polls for exists.
 */
export function refuteWithheldIntake(view: PlayerViewModel): void {
  if (view.waitingFor?.type !== 'payment' || handDeliveryState.inFlight.length === 0) {
    return;
  }
  const inHand = new Set<string>(view.cardsInHand.map((c) => c.name as string));
  for (const name of handDeliveryState.inFlight) {
    if (!inHand.has(name as string)) {
      refutedTargets.add(name as string);
    }
  }
}

/** True while ANY intake flight is running — the notification hold. */
export function isHandDeliveryActive(): boolean {
  return runs.active > 0;
}

/**
 * READ-ONLY e2e/diagnostics probe (the `__conColonyDiag` idiom): why the
 * `hand-delivery` hold is still up. It is a `notification-only` hold, so a run
 * that never finishes does not freeze the screen — it silently withholds the
 * whole notification feed until the foreground watchdog rescues it, and from
 * the outside that reads only as «the watchdog had to rescue the flow».
 */
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__conIntakeDiag = () => ({
    activeRuns: runs.active,
    episodes: [...episodes.entries()].map(([role, ep]) =>
      ({role, phase: ep.phase, signature: ep.signature, held: [...ep.held]})),
    held: [...handDeliveryState.held],
    inFlight: [...handDeliveryState.inFlight],
    // What the start's press gate and the admission's `card-arrival` block read: the flights still in the air.
    flights: handDeliveryState.flights.length,
    refuted: [...refutedTargets],
    gen,
  });
}

/**
 * IS THE HAND DOCK A REACHABLE DESTINATION RIGHT NOW — mounted, painted and
 * measurable on screen?
 *
 * This is the ONE question a surface releasing cards has to ask before
 * choosing its take grammar, and it is deliberately a property of the DOCK,
 * never of the surface's own identity ("am I embedded?"). A batch whose cards
 * can physically reach the dock lets EVERY take fly there the moment it is
 * taken (the survivors re-flow behind it — the premium grammar); a batch that
 * cannot (the dock unmounted, hidden, or covered off-screen — the pre-game
 * setup, a fullscreen cinematic host) falls back to taking in place and
 * carrying the whole batch at the end.
 *
 * `checkVisibility` is what makes this honest: the dock is a `v-show` layer
 * with ancestors that hide it, so an existence check (or a raw opacity read)
 * would call a dock nobody can see "reachable" and aim flights at nothing.
 */
export function handDockReachable(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return false;
  }
  const dock = document.querySelector<HTMLElement>('.con-handdock');
  if (dock === null) {
    return false;
  }
  if (typeof dock.checkVisibility === 'function' &&
      !dock.checkVisibility({opacityProperty: true, visibilityProperty: true})) {
    return false;
  }
  const r = dock.getBoundingClientRect();
  return r.width > 40 && r.height > 20 && r.bottom > 0 && r.top < window.innerHeight;
}
// The intake plays OVER whatever surface released the cards (its proxies
// land in the always-on-top footer dock) — a blocking hold would withhold
// surfaces the player continues into. Like deck-draw: hold NOTIFICATIONS
// behind the beat only.
registerAnimationHoldSupplier('hand-delivery', isHandDeliveryActive, {scope: 'notification-only', expire: expireHandDelivery, diagnose: handDeliveryStanding});

/**
 * WHAT THE HOLD STANDS ON, IN ITS OWN WORD (the hold's `diagnose` — read by every line that names a standing hold:
 * its own ceiling and the notification queue's starvation). «leaked hold: hand-delivery» under a green
 * `console-re-settlement` named nothing a reader could act on (FREEZE ZERO, the suite's worklist, 2026-11-22): the
 * runs counted, the cards they still carry, the proxies on the layer, and the runs' own last steps with their ages.
 */
function handDeliveryStanding(): unknown {
  const now = typeof performance !== 'undefined' ? Math.round(performance.now()) : 0;
  // (One compact line, the newest step first: the readers of a hold's word keep its first 200 characters.)
  const steps = transferTrailTail(60).filter((e) => e.ev.startsWith('hand-intake:')).slice(-3).reverse()
    .map((e) => `${((now - e.t) / 1000).toFixed(1)}s ago ${e.ev.slice('hand-intake:'.length)}`);
  return `${runs.active} run · carries ${handDeliveryState.inFlight.join(',') || 'nothing'} · ${handDeliveryState.flights.length} proxy · ` +
    `last: ${steps.join(' ← ') || 'no step'} · episodes ${[...episodes.entries()].map(([role, ep]) => `${role}:${ep.phase}`).join(',') || 'none'}`;
}

/**
 * THE LIVE RUNS' OWN ENDINGS — one per intake run, registered while it counts toward `runs.active`. The hold's
 * ceiling (and the foreground watchdog's expiry) used to drop only the COUNT: a run wedged on an await that never
 * settles kept its proxies on the layer, its cards withheld from the dock as `inFlight` and its host's commit unfired.
 * A run's ending is the run's own: it lands every card (the dock shows the hand's truth), fires the commit once,
 * removes ITS proxies and gives back ITS count — exactly once, so the run's late `finally` can never decrement a
 * newer run's count (the clamp in the finally used to hide exactly that).
 */
const liveRunEnds = new Set<() => void>();

/** The `hand-delivery` hold's owner recovery: every run that is part of the held interval ends on its own terms. */
function expireHandDelivery(): void {
  if (liveRunEnds.size === 0) {
    return;
  }
  console.warn(`[hand-delivery] ${liveRunEnds.size} intake run(s) in flight ${JSON.stringify(handDeliveryState.inFlight)}: outlived its ceiling — ended (${String(handDeliveryStanding())})`);
  for (const end of [...liveRunEnds]) {
    end();
  }
}

/* ── choreography (base ms — motionMs scales; a weighty, well-eased beat) ── */
const LIFT_MS = 240; // the card comes off its surface ("picked up")
const ARC_MS = 820; // the long soft carry down into the dock
const FLIP_LEAD = 0.26; // the flip starts at 26% of the arc…
const FLIP_SPAN = 0.5; // …and turns over half of it (through the heart)
const SETTLE_PRESS_MS = 90; // the touchdown presses into the pack…
const SETTLE_BACK_MS = 150; // …and eases back level
const FADE_MS = 200; // budget slack only — the handoff itself is next-frame
const GATHER_MS = 340; // stack mode: the fan converges
const PEEL_MS = 420; // stack mode: one card slips into its slot
const PEEL_STEP_MS = 60; // stack mode: bottom-first landing cascade
/**
 * THE LANDING POSE'S BUDGET (ms of the kernel's clock — the 110 frames of a 60 Hz page it was counted in): covers the
 * research buy's server round-trip + the pack's own 340 ms re-spread transition. A CEILING of «the card never reached
 * the hand» (`motionCeilingMs` — a slower motion setting lengthens it, a faster one never shortens it).
 *
 * It was counted in TICKS of `probeTick` (a frame, or 50 ms when none came — a timer tick cost three frames): 1.8 s on a
 * page that paints at 60 Hz or not at all, and no time anybody wrote down on one that paints slowly — 110 frames of
 * 300 ms are 33 s of a card hovering over a hand it never reaches, while the run's own safety reckoned the look at
 * 1.8 s. Now the look's bound and the safety's share of it are one number, on one clock.
 */
export const TARGET_POSE_BUDGET_MS = 1833;
/** How many times the run's safety net may re-arm while its proxies are
 *  still MOVING (see `armSafety` in `fly`) — bounded, so a stuck run ends. */
export const SAFETY_EXTENSIONS_MAX = 4;

/**
 * The safety net's verdict when its wall-clock budget runs out: a run whose
 * proxies are still MOVING is slow, not stuck — extend (bounded); a run with
 * nothing animating is stuck — cut. Pure, so the rule is pinned by a spec.
 */
export function intakeSafetyExtends(moving: boolean, extensionsSoFar: number): boolean {
  return moving && extensionsSoFar < SAFETY_EXTENSIONS_MAX;
}

/** Bounded cascade window regardless of how many cards arrive. */
function stagger(n: number): number {
  return n <= 3 ? 160 : n <= 6 ? 115 : 82;
}


function esc(name: string): string {
  return typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(name) : name.replace(/"/g, '\\"');
}

function s(ms: number): number {
  return motionMs(ms) / 1000;
}

function delay(ms: number): Promise<void> {
  return span(ms);
}

/*
 * ⚠️ The await below MUST settle on an INTERRUPT, not only on completion.
 * GSAP fires `onComplete` only for a natural finish: a killed tween (element
 * unmounted, `killTweensOf`, an overwrite, a teardown mid-flight) never calls
 * it. A bare `onComplete` promise therefore hangs FOREVER, `fly()` never
 * returns, its `finally` never runs, and `activeRuns` stays incremented — which
 * pins the 'notification-only' `hand-delivery` hold true for the whole session.
 * That is the exact freeze shape the player reported: `foregroundBlockReason()`
 * stuck at 'animation' with nothing on screen and the event queue climbing.
 * Same rule `holdForGsapAnimation` documents for the hold registry.
 */
function tween(el: HTMLElement, vars: gsap.TweenVars): Promise<void> {
  return new Promise((done) => {
    const settle = () => done();
    gsap.to(el, {...vars, onComplete: settle, onInterrupt: settle});
  });
}

/**
 * A LEG OF THE RUN IS A WAIT OF THE RUN — the run's own scope (`scene:hand-intake`) waits for the leg's timeline as a
 * MOTION (`kernel/flowScope.ts` `motion`): met when the leg ends, completed or interrupted, and cancelled the moment the
 * run ends (`finish` — its safety, the hold's ceiling, the flight done, the game screen leaving), whatever GSAP's clock
 * does. A leg used to be a promise of its timeline's own `onComplete` / `onInterrupt`: it ended with the run only
 * because the run's end KILLED the timeline — a motion the run's end did not reach (the stack's pulse: a tween of many
 * proxies, killed one proxy at a time before its first render, is never interrupted) left `fly()` standing on it while
 * GSAP's clock stood, and its callers with it.
 *
 * Its bound is the run's whole HORIZON (`fly`: the safety's budget and every extension it may grant a run still moving),
 * so the safety always ends it first — a slow leg is never cut by its own bound (THE NET CUTS A STALL, NEVER A SLOW
 * FLIGHT); a leg that outlived even that is put where it ends.
 */
async function playLeg(runScope: FlowScope, horizonMs: number, what: string, tl: gsap.core.Timeline): Promise<void> {
  tl.play();
  const ended = await runScope.wait(motion(what, tl), {
    bound: {ms: horizonMs, quiet: 'the run\'s safety ends the run first — its `finish` kills the leg'},
  });
  if (ended.status === 'bound') {
    tl.progress(1);
  }
}

function usable(r: {width: number} | undefined): r is DOMRect {
  return r !== undefined && r.width > 4;
}

/**
 * Resolve the LANDING POSE for one arriving copy of `name` — the bodies
 * layer's ANALYTIC docked pose (position + scale + the fan TILT), looked at
 * until it is defined and STABLE across two consecutive looks (the card
 * joins the hand on the server response; the growing fan re-tunes every
 * pose for a flush or two). This is the SAME pure function that seats the
 * real body, so the handoff is pixel-exact — tilt included — by
 * construction: the card LAYS into its permanent fan position. Copies are
 * claimed from the hand's END (`seqFromEnd` 0 = newest): incoming copies
 * are the newest, so a flight never aims at a copy the player already
 * held. Falls back to a layer-wide rect measure (rotation 0) when the
 * oracle is not installed. Resolves undefined when the card never reaches
 * the hand within the budget (the caller degrades gracefully).
 *
 * (The v1 resolver polled `[data-hand-dock-card]` INSIDE `.con-handdock` —
 * the single-owner rework moved every card body onto the reveal layer, so
 * that query found nothing, every flight «gracefully» degraded and arriving
 * cards simply materialized: the reported «карты испаряются».)
 *
 * A WAIT OF THE RUN (`owner` — the intake run's scope): the looks are taken by the kernel's `polled`, one every
 * `STABLE_RECT_LOOK_MS` (the console's one cadence for «it stands still» — `console/stableRect.ts`), bounded by
 * `TARGET_POSE_BUDGET_MS` on the kernel's clock; the run's end ends it at once, with nothing.
 */
async function stableTargetPose(owner: FlowScope, name: CardName, seqFromEnd: number, isAborted: () => boolean): Promise<BodyPose | undefined> {
  let lastSig = '';
  const result = await owner.wait(polled('the arriving card\'s pose in the hand standing still', (): {pose: BodyPose | undefined} | undefined => {
    // The run was reset under the look (a new generation): nothing to land.
    if (isAborted()) {
      return {pose: undefined};
    }
    // The server refuted this arrival (withheld behind a follow-up payment):
    // waiting out the budget would only stand as a stale card-arrival claim
    // over the prompt that releases the card — degrade NOW, honestly.
    if (refutedTargets.has(name as string)) {
      return {pose: undefined};
    }
    const oracle = handBodiesOracle();
    if (oracle !== undefined) {
      const p = oracle.poseForCopy(name as string, seqFromEnd);
      if (p !== undefined) {
        const sig = `${Math.round(p.x)},${Math.round(p.y)},${p.scale.toFixed(3)},${p.rotation.toFixed(1)}`;
        if (sig === lastSig) {
          return {pose: p};
        }
        lastSig = sig;
      }
    } else {
      const els = document.querySelectorAll<HTMLElement>(`.con-handreveal-layer [data-hand-dock-card="${esc(name)}"]`);
      const el = els[els.length - 1 - seqFromEnd];
      const r = el?.getBoundingClientRect();
      if (usable(r)) {
        const sig = `r${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}`;
        if (sig === lastSig) {
          return {pose: {x: r.left, y: r.top, scale: r.width / CARD_NATURAL_W, rotation: 0}};
        }
        lastSig = sig;
      }
    }
    return undefined;
  }, STABLE_RECT_LOOK_MS), {
    bound: {
      ms: motionCeilingMs(TARGET_POSE_BUDGET_MS),
      quiet: 'a card that never stood still in the hand flies no arc — named in the flights\' trail',
    },
  });
  if (result.status === 'met') {
    return result.value.pose;
  }
  if (result.status === 'bound') {
    // Named in the flights' trail: a card that never stood still in the hand flies no arc (`__conReady().transfer`).
    noteTransferTrail('hand-intake:no-pose', {name, seqFromEnd, oracle: handBodiesOracle() !== undefined, lastSig});
  }
  return undefined;
}

/**
 * Sort key per entry = the card's DOCK position (its index among the
 * BODIES layer's `[data-hand-dock-card]` anchors — DOM order is the hand's
 * append order — claimed end-first per name; a card not in the hand yet
 * keys to the append order after the current tail). Flights run
 * bottom-first in this order and carry matching z — contract 2.
 */
function dockOrderKeys(entries: ReadonlyArray<HandIntakeEntry>): {keys: Array<number>, docked: number} {
  const anchors = Array.from(document.querySelectorAll<HTMLElement>('.con-handreveal-layer [data-hand-dock-card]'));
  const byName = new Map<string, Array<number>>();
  anchors.forEach((el, i) => {
    const n = el.getAttribute('data-hand-dock-card') ?? '';
    const list = byName.get(n) ?? [];
    list.push(i);
    byName.set(n, list);
  });
  let appendSeq = 0;
  const keys = entries.map((e) => {
    const list = byName.get(e.name);
    if (list !== undefined && list.length > 0) {
      return list.pop() as number; // end-claim (the newest copy)
    }
    return anchors.length + appendSeq++;
  });
  // A key at or past `docked` is a card NOT in the hand yet — appended, in
  // entry order: exactly the `poseForIncoming` model the aim-ahead predicts.
  return {keys, docked: anchors.length};
}

/**
 * One flight's LANDING — the confirmed pose (server truth, `stableTargetPose`)
 * polled from the moment the leg is claimed, readable without waiting.
 */
type Landing = {
  confirmed: Promise<BodyPose | undefined>,
  /** The confirmed answer when it has already arrived (`pose` undefined = never reaches the hand). */
  answered: () => {pose: BodyPose | undefined} | undefined,
};

function landingFor(owner: FlowScope, name: CardName, seq: number, isAborted: () => boolean): Landing {
  const confirmed = stableTargetPose(owner, name, seq, isAborted);
  let answer: {pose: BodyPose | undefined} | undefined;
  void confirmed.then((pose) => {
    answer = {pose};
  });
  return {confirmed, answered: () => answer};
}

/**
 * Where the next leg AIMS: the confirmed pose once it is known; before that
 * the PREDICTION when the host opted in (`aimAhead`); otherwise the confirmed
 * pose is awaited — the historical hover.
 */
function aimPose(landing: Landing, predict: (() => BodyPose | undefined) | undefined): Promise<BodyPose | undefined> {
  const known = landing.answered();
  if (known !== undefined) {
    return Promise.resolve(known.pose);
  }
  const predicted = predict?.();
  return predicted !== undefined ? Promise.resolve(predicted) : landing.confirmed;
}

/* ── the generic engine ──────────────────────────────────────────────── */

/**
 * Fly `entries` into the hand dock. Fires `commit` + registers the
 * in-flight hold synchronously (see contract 1), then runs the cinematic;
 * resolves when every card has landed (or degraded). Safe to call from any
 * surface — proxies live on the app-level delivery layer and survive the
 * caller unmounting.
 */
export async function runHandIntake(entries: ReadonlyArray<HandIntakeEntry>, opts?: HandIntakeOptions): Promise<void> {
  // THE INTAKE ACCENT: cards are physically arriving, so the dock stands in
  // its FULL pose for the whole flight whatever screen is open — the landing
  // is the one moment the pack must be seen at size, and this flight MEASURES
  // the dock's rects (a pose change mid-flight would move the targets out
  // from under the proxies). A bounded lease, released on BOTH outcomes and
  // ceiling-capped, so a flight that dies can never disable the compact pose.
  const releaseAccent = beginDockIntakeAccent('hand-intake');
  try {
    return await runHandIntakeInner(entries, opts);
  } finally {
    releaseAccent();
  }
}

async function runHandIntakeInner(entries: ReadonlyArray<HandIntakeEntry>, opts?: HandIntakeOptions): Promise<void> {
  const names = entries.map((e) => e.name);
  // The commit fires EXACTLY ONCE on every path (staged seam, degenerate
  // batch, reduced motion, missing dock, abort) — a take that never commits
  // strands the batch, a double commit double-takes it.
  let committed = false;
  // (The cards hidden under the proxies are the commit's press's: refused, they come back — `cardFlight/hiddenSources.ts`.)
  let sources: SourcesTicket | undefined;
  const runCommit = () => {
    if (!committed) {
      committed = true;
      sources ??= sourcesOfThePress();
      opts?.commit?.();
    }
  };
  const hideSources = (cards: ReadonlyArray<HTMLElement>) => {
    sources ??= sourcesOfThePress();
    sources.hide(cards);
  };
  if (names.length === 0) {
    runCommit();
    opts?.onStaged?.();
    return;
  }
  // Measure every DEPARTURE rect NOW, before the commit — the commit may
  // swap/unmount the source surface (the research buy's submit closes the
  // strip) long before the proxies spawn (~3 frames later). A source still
  // alive at spawn time is re-measured fresh; this snapshot is the fallback
  // that keeps the card visibly lifting OFF ITS SLOT, never teleporting.
  const snapshots = entries.map((e) => {
    if (e.el !== undefined && e.el.isConnected) {
      const card = e.el.querySelector<HTMLElement>(':is(.card-container, .pcard)') ?? e.el;
      const r = card.getBoundingClientRect();
      if (usable(r)) {
        return {left: r.left, top: r.top, width: r.width, height: r.height};
      }
    }
    return e.rect !== undefined && e.rect.width > 4 ? e.rect : undefined;
  });
  // Contract 1: commit first, hold in the SAME synchronous block. With
  // `commitAt: 'staged'` the commit moves to the proxy-staging seam instead
  // (see the option) — the HOLD still registers here either way, so the dock
  // can never show an arriving card before it lands.
  if (opts?.commitAt !== 'staged') {
    runCommit();
  }
  // A NEW intake of a name is a fresh promise — an earlier refutation (the
  // card was withheld behind a payment that has since been answered) must
  // not condemn this flight before it even asks.
  names.forEach((n) => refutedTargets.delete(n as string));
  handDeliveryState.inFlight = [...handDeliveryState.inFlight, ...names];
  const myGen = gen;
  const landed = entries.map(() => false);
  const land = (i: number) => {
    if (!landed[i]) {
      landed[i] = true;
      releaseInFlight(names[i]);
    }
  };
  const releaseRemaining = () => entries.forEach((_e, i) => land(i));

  const dock = document.querySelector<HTMLElement>('.con-handdock');
  noteTransferTrail('hand-intake:run', {names, dock: dock !== null, reduced: consoleReducedMotionActive()});
  if (consoleReducedMotionActive() || dock === null) {
    releaseRemaining();
    runCommit();
    opts?.onStaged?.();
    return;
  }

  // A CARD WITH NO PLACE TO LIFT FROM, on a page that animates and has a dock: it will simply appear in the pack. That
  // is the designed fallback of a source that left before its card could be measured — and it is also exactly what a
  // scene that silently lost its departure looks like (the cards-return beat played from the hand, 2026-11-24: two
  // events «returned» out of nowhere until the first walk that ever played the card read it). Counted, in the
  // waiting room (`netEnded`): the walks say how often each caller comes here, and each is then read.
  const sourceless = entries.filter((_e, i) => snapshots[i] === undefined).length;
  if (sourceless > 0) {
    netEnded('hand-intake:no-source', `${sourceless} of ${entries.length} card(s) reached the hand with no place to lift from — they appear in the pack`);
  }

  runs.active++;
  // THIS run's ending (see `liveRunEnds`): the flight's own `finish` once `fly` has spawned it, then the run's
  // `finally` body — guarded, so the ceiling's recovery and a late `finally` end the run exactly once.
  let flightFinish: (() => void) | undefined;
  let ended = false;
  const endRun = () => {
    if (ended) {
      return;
    }
    ended = true;
    liveRunEnds.delete(endRun);
    flightFinish?.();
    releaseRemaining();
    // A run that aborted before its staging seam must still commit — the
    // player pressed take, and the state may not stay behind the animation.
    runCommit();
    if (gen === myGen) {
      // A reset since (`resetHandDelivery`) zeroed every count — this run's is already gone.
      runs.active = Math.max(0, runs.active - 1);
    }
  };
  liveRunEnds.add(endRun);
  try {
    await fly(entries, snapshots, opts, dock, {myGen, land, releaseRemaining, runCommit, hideSources, onFinish: (fn) => {
      flightFinish = fn;
    }});
  } finally {
    endRun();
  }
}

type RunCtx = {
  myGen: number,
  land: (i: number) => void,
  releaseRemaining: () => void,
  /** Fire the host's commit (once, whichever path gets there first). */
  runCommit: () => void,
  /** Hide the real cards the proxies stand over — for as long as the commit's press stands. */
  hideSources: (cards: ReadonlyArray<HTMLElement>) => void,
  /** The flight hands its own `finish` to the run, so the run's ending (the hold's recovery) can cut it. */
  onFinish: (finish: () => void) => void,
};

async function fly(entries: ReadonlyArray<HandIntakeEntry>, snapshots: ReadonlyArray<HandIntakeRect | undefined>, opts: HandIntakeOptions | undefined, dock: HTMLElement, ctx: RunCtx): Promise<void> {
  // A single card has no fan to gather — the stack gesture degrades to the
  // plain cascade arc.
  const mode = opts?.mode === 'stack' && entries.length > 1 ? 'stack' : 'cascade';
  const ui = conUiScale();

  // Contract 2: dock order — bottom-first departure/landing, matching z.
  const {keys, docked} = dockOrderKeys(entries);
  const order = entries.map((_e, i) => i).sort((a, b) => keys[a] - keys[b]);
  // The aim-ahead's model of the answer (see `aimAhead`): which of these
  // cards the server has yet to put in the hand, and in what append order.
  const incomingRank = new Map<number, number>();
  keys.forEach((k, i) => {
    if (k >= docked) {
      incomingRank.set(i, k - docked);
    }
  });
  const predict = opts?.aimAhead === true ?
    (f: LiveFlight, seq: number): BodyPose | undefined => {
      const oracle = handBodiesOracle();
      // Answered already (the pose merely has not settled yet): aim at the
      // real one — the touchdown re-reads it either way.
      const real = oracle?.poseForCopy(f.name as string, seq);
      if (real !== undefined) {
        return real;
      }
      const rank = incomingRank.get(f.entryIdx);
      return rank === undefined ? undefined : oracle?.poseForIncoming(rank, incomingRank.size);
    } : undefined;

  // Spawn one proxy per entry, z = dock rank inside the layer.
  const flightIds = new Map<number, number>(); // entry idx → flight id
  handDeliveryState.flights = [
    ...handDeliveryState.flights,
    ...order.map((entryIdx, rank) => {
      const id = nextDeliveryId();
      flightIds.set(entryIdx, id);
      return {id, name: entries[entryIdx].name, z: 10 + rank};
    }),
  ];
  const myIds = [...flightIds.values()];
  /** The run's net — a GUARANTEED release of the session (the kernel's); called to disarm it. */
  let safety: (() => void) | undefined;
  /**
   * THE RUN'S TIMELINES — every leg's (`timeline()`), kept so that the run's END kills them: what the run set moving
   * stops with it. The end used to kill only the proxies' own tweens: a leg also holds the flip of the proxy's child,
   * and on a page that does not paint GSAP's clock stands. The AWAIT on a leg is the run's own wait (`playLeg`), so the
   * run's end ends it whether or not the kill reached the leg.
   */
  const timelines = new Set<gsap.core.Timeline>();
  const timeline = (): gsap.core.Timeline => {
    const tl = gsap.timeline();
    timelines.add(tl);
    return tl;
  };
  let aborted = false;
  const isAborted = () => aborted || gen !== ctx.myGen;
  /**
   * THE RUN'S OWN SCOPE (`scene:hand-intake`, in the session that stands) — what the run waits for while its cards are
   * in the air (each card's landing pose, each leg's motion) is a wait of it, and the run's end (`finish` — every ending
   * there is: its safety, the hold's ceiling, the flight done) ends those waits at once. The session's end ends it too.
   */
  const runScope = consoleSessionScope().open('scene', 'hand-intake');
  const finish = () => {
    if (!aborted && gen !== ctx.myGen) {
      noteTransferTrail('hand-intake:aborted', {why: 'reset (a new generation)'});
    }
    aborted = true;
    if (safety !== undefined) {
      safety();
      safety = undefined;
    }
    runScope.end();
    ctx.releaseRemaining();
    // (A leg that already completed is killed for nothing: GSAP interrupts only what has not reached its end.)
    timelines.forEach((tl) => tl.kill());
    timelines.clear();
    myIds.forEach((id) => {
      const el = deliveryEl(id);
      if (el !== undefined) {
        gsap.killTweensOf(el);
      }
    });
    removeDeliveryFlights(myIds);
  };
  ctx.onFinish(finish);

  await nextTick();
  // Two frames so the (held) dock cards have laid out and the proxy
  // elements have registered.
  //
  // ⚠️ `probeTick`, NOT bare rAF — and this one is UNBOUNDED, which is what
  // made it the worse of the two. rAF is driven by the compositor and stops
  // when the screen goes quiet, and a hand intake arms in exactly that state
  // (a remote colony bonus lands while nothing else is animating). The wait
  // then never resolves, `fly()` never returns, its `finally` never runs, and
  // `activeRuns` stays incremented — pinning the `notification-only`
  // `hand-delivery` hold for the rest of the session. That is the freeze this
  // file's own tween() comment describes, reached by a second road: the
  // foreground watchdog had to rescue the flow with nothing rendered
  // (`console-reveal-remote-bonus-collision`, ~3 runs in 4).
  await whenPainted(2, 2 * PROBE_TICK_FALLBACK_MS);
  if (isAborted()) {
    finish();
    return;
  }

  // Position + reveal every proxy over its source in ONE synchronous block;
  // live sources are held hidden in the same frame (no double-vision), then
  // the stage callback lets the host drop its own surface under the proxies.
  // The dock rect anchors the stack point / bank direction — a dock that is
  // somehow unmeasurable (it should never be: a covering overlay only
  // CONCEALS it, layout kept) falls back to the bottom-centre hand zone so
  // a flight can never aim at the (0,0) corner.
  const rawDockR = dock.getBoundingClientRect();
  const dockR = rawDockR.width > 8 ? rawDockR :
    new DOMRect(window.innerWidth / 2 - 160 * ui, window.innerHeight - 110 * ui, 320 * ui, 80 * ui);
  type Live = {entryIdx: number, rank: number, name: CardName, el: HTMLElement, src?: HandIntakeRect, back?: boolean};
  const live: Array<Live> = [];
  // FastDOM TWO-PASS to kill forced synchronous layout on a hand deal. The old
  // single pass read `getBoundingClientRect()` for card N AFTER card N-1's
  // `classList.add(HOLD_CLASS)` + `gsap.set` writes → one forced reflow PER
  // delivered card. Splitting into measure-all-then-write-all keeps ONE reflow.
  // PIXEL-IDENTICAL: `.con-deal-hold` is `opacity:0` (no layout effect), the
  // `gsap.set` targets the separate flight PROXIES (not the measured sources),
  // and the `ctx.land` fallback touches only the DOCK — so every measured rect
  // is byte-for-byte what the interleaved version read.
  type Staged = {entryIdx: number, rank: number, name: CardName, el: HTMLElement, src?: HandIntakeRect, holdCard?: HTMLElement, back?: boolean};
  const staged: Array<Staged> = [];
  const landFallback: Array<number> = [];
  // ── Pass 1 — READ ONLY (measure every source rect; no DOM writes) ──────────
  order.forEach((entryIdx, rank) => {
    const entry = entries[entryIdx];
    const el = deliveryEl(flightIds.get(entryIdx) as number);
    if (el === undefined) {
      landFallback.push(entryIdx);
      return;
    }
    // Prefer a FRESH measure of a still-mounted source (pixel-perfect over
    // the live slot); fall back to the pre-commit snapshot when the commit
    // already unmounted the surface (the card still lifts off the spot the
    // player saw it at — never a teleport into the stack).
    let src: HandIntakeRect | undefined;
    let holdCard: HTMLElement | undefined;
    if (entry.el !== undefined && entry.el.isConnected) {
      const card = entry.el.querySelector<HTMLElement>(':is(.card-container, .pcard)') ?? entry.el;
      const r = card.getBoundingClientRect();
      if (usable(r)) {
        src = r;
        holdCard = card; // held (opacity:0) in pass 2 — no layout effect
      }
    }
    if (src === undefined) {
      src = snapshots[entryIdx];
    }
    staged.push({entryIdx, rank, name: entry.name, el, src, holdCard, back: entry.back});
  });
  // ── Pass 2 — WRITE ONLY (no layout read follows → nothing forces a reflow) ──
  for (const entryIdx of landFallback) {
    ctx.land(entryIdx);
  }
  ctx.hideSources(staged.flatMap((s) => (s.holdCard === undefined ? [] : [s.holdCard])));
  for (const s of staged) {
    if (s.src !== undefined) {
      const scaleFrom = s.src.width / CARD_NATURAL_W;
      gsap.set(s.el, {
        width: CARD_NATURAL_W,
        height: s.src.height / scaleFrom,
        x: s.src.left,
        y: s.src.top,
        scale: scaleFrom,
        rotation: 0,
        autoAlpha: 1,
        transformOrigin: 'top left',
      });
      const flip = s.el.querySelector<HTMLElement>('.con-deal-proxy__flip');
      if (flip !== null) {
        // Face out — the card being taken; BACK out when the source slot is
        // already face-down (take-in-place) so it never flashes open.
        gsap.set(flip, {rotationY: s.back === true ? 180 : 0});
      }
    }
    live.push({entryIdx: s.entryIdx, rank: s.rank, name: s.name, el: s.el, src: s.src, back: s.back});
  }
  // THE SEAM. `commitAt: 'staged'` commits HERE — the proxies already stand
  // over the live cards and the originals are held hidden in this same
  // synchronous block, so a commit that unmounts the source (a drawn take,
  // the reveal closing with it) cannot open a hole: no paint happens between
  // the hold and the commit. `onStaged` then folds the surface UNDER the
  // proxies, exactly as before.
  ctx.runCommit();
  opts?.onStaged?.();
  if (live.length === 0) {
    finish();
    return;
  }

  const n = live.length;
  const step = stagger(n);
  // (The landing pose's own bound — the same ceiling its wait carries: `stableTargetPose`.)
  const pollBudget = motionCeilingMs(TARGET_POSE_BUDGET_MS);
  const budget = mode === 'stack' ?
    motionMs(GATHER_MS + 45 * n + 200 + PEEL_STEP_MS * n + PEEL_MS + SETTLE_PRESS_MS + SETTLE_BACK_MS + FADE_MS) + pollBudget + 2000 :
    motionMs(LIFT_MS + ARC_MS + step * n + SETTLE_PRESS_MS + SETTLE_BACK_MS + FADE_MS) + pollBudget + 2000;
  // THE NET CUTS A STALL, NEVER A SLOW FLIGHT. The budget is wall-clock, and a
  // starved main thread stretches a GSAP timeline past it (lag smoothing counts
  // a frame gap over 500 ms as 33 ms): measured once under parallel 4K load, a
  // take's card was removed at ~80 % of its arc and simply appeared in the hand
  // — the very «it never flew into the hand» this director exists to prevent.
  // So the net asks whether the run is still MOVING before it cuts: while any
  // of its proxies is tweening it re-arms (bounded); a run that is stuck — an
  // await that never settles, nothing animating — ends exactly as before.
  let extensions = 0;
  const armSafety = (ms: number): void => {
    safety = consoleSessionScope().guarantee(ms, 'a delivery run into the hand', () => {
      const moving = myIds.some((id) => {
        const el = deliveryEl(id);
        return el !== undefined && gsap.isTweening(el);
      });
      if (intakeSafetyExtends(moving, extensions)) {
        extensions++;
        armSafety(motionMs(ARC_MS + SETTLE_PRESS_MS + SETTLE_BACK_MS));
        return;
      }
      finish();
    });
  };
  armSafety(budget);
  // THE RUN'S HORIZON — the safety's budget and every extension it may grant a run still moving: the bound of each leg's
  // wait (`playLeg`), which the safety therefore always ends first.
  const horizon = budget + SAFETY_EXTENSIONS_MAX * motionMs(ARC_MS + SETTLE_PRESS_MS + SETTLE_BACK_MS);
  const leg = (what: string, tl: gsap.core.Timeline): Promise<void> => playLeg(runScope, horizon, what, tl);

  // Per-run copy claims: entry k of name X targets that name's k-th copy
  // from the hand's END (the newest copies are the arriving ones).
  const claims = new Map<string, number>();
  const claimSeq = (name: string) => {
    const c = claims.get(name) ?? 0;
    claims.set(name, c + 1);
    return c;
  };
  const touchdown = async (f: Live, pose: BodyPose, seq: number) => {
    // The settle press runs WHILE THE PROXY STILL OWNS THE CARD, and it aims
    // at the LIVE pose, re-read here: the dock's pose can legitimately change
    // during the 820 ms arc (a hover raising the fan, the intake accent
    // expiring), and a press against the pose captured at launch parked the
    // proxy beside the real body instead of on it. The press leg is the
    // retarget — 240 ms of eased travel absorbs the whole drift.
    const fresh = handBodiesOracle()?.poseForCopy(f.name as string, seq) ?? pose;
    const tl = timeline();
    tl.to(f.el, {
      x: fresh.x, y: fresh.y + 2.5 * ui,
      scale: fresh.scale * 1.035, rotation: fresh.rotation,
      duration: s(SETTLE_PRESS_MS), ease: 'power1.out',
    }, 0);
    tl.to(f.el, {y: fresh.y, scale: fresh.scale, duration: s(SETTLE_BACK_MS), ease: 'power2.out'}, s(SETTLE_PRESS_MS));
    await leg('a card\'s settle press into the pack', tl);
    // THE HANDOFF, in the batch family's own grammar: the real body
    // materializes UNDER a proxy standing exactly on its pose, and the proxy
    // leaves on the NEXT painted frame — never a long fade that keeps a
    // second, drifting copy over an already-released card (that fade was the
    // visible «дрожь» at every landing).
    ctx.land(f.entryIdx);
    noteTransferTrail('hand-intake:landed', {name: f.name});
    await whenPainted(1, PROBE_TICK_FALLBACK_MS);
    gsap.set(f.el, {autoAlpha: 0});
  };
  const quietOut = async (f: Live) => {
    // No believable slot (the card never reached the hand / unmeasurable):
    // release honestly + a quiet dip-fade — never a stuck hold or proxy.
    noteTransferTrail('hand-intake:quiet-out', {name: f.name});
    ctx.land(f.entryIdx);
    await tween(f.el, {y: `+=${30 * ui}`, scale: '*=0.9', autoAlpha: 0, duration: s(240), ease: 'power2.in'});
  };

  if (mode === 'stack') {
    await flyStack(live, dockR, {ui, claimSeq, isAborted, touchdown, quietOut, predict, ctx, timeline, leg, runScope});
  } else {
    await flyCascade(live, dockR, {ui, step, claimSeq, isAborted, touchdown, quietOut, predict, ctx, timeline, leg, runScope});
  }
  finish();
}

type LiveFlight = {entryIdx: number, rank: number, name: CardName, el: HTMLElement, src?: HandIntakeRect, back?: boolean};

type FlightTools = {
  ui: number,
  step?: number,
  claimSeq: (name: string) => number,
  isAborted: () => boolean,
  touchdown: (f: LiveFlight, pose: BodyPose, seq: number) => Promise<void>,
  quietOut: (f: LiveFlight) => Promise<void>,
  /** The aim-ahead prediction (`HandIntakeOptions.aimAhead`); absent = legs wait for the confirmed pose. */
  predict?: (f: LiveFlight, seq: number) => BodyPose | undefined,
  ctx: RunCtx,
  /** A leg's timeline, kept by the run — its end kills it (see `fly`). */
  timeline: () => gsap.core.Timeline,
  /** Play a leg's timeline and wait for it — a wait of the run, bounded by the run's horizon (`playLeg`). */
  leg: (what: string, tl: gsap.core.Timeline) => Promise<void>,
  /** The run's own scope — what a leg waits for (its landing pose) is a wait of it (see `fly`). */
  runScope: FlowScope,
};

/**
 * CASCADE — every card flies its own arc, bottom-first with a gentle
 * stagger: lift off the surface, a soft carried descent (lateral ease + a
 * decelerating drop — the card is PLACED, never dropped), the face→back
 * flip through the heart, the settle press.
 */
async function flyCascade(live: Array<LiveFlight>, dockR: DOMRect, t: FlightTools): Promise<void> {
  const step = t.step ?? 100;
  const dockCx = dockR.left + dockR.width / 2;
  await Promise.all(live.map(async (f) => {
    const seq = t.claimSeq(f.name as string);
    if (f.rank > 0) {
      await delay(motionMs(step) * f.rank);
    }
    if (t.isAborted()) {
      return;
    }
    // LIFT: the card comes off the table, banking toward its flight; the
    // target resolves while it hovers (usually instantly — the analytic
    // pose is defined the frame the card joins the hand model). The lift
    // is AWAITED before the arc: two live tweens on one property fight
    // and read as jitter.
    const landing = landingFor(t.runScope, f.name, seq, t.isAborted);
    const lift = f.src !== undefined ?
      tween(f.el, {
        y: f.src.top - 24 * t.ui,
        scale: '*=1.05',
        rotation: (f.src.left + f.src.width / 2) < dockCx ? 2.4 : -2.4,
        duration: s(LIFT_MS),
        ease: 'power2.out',
      }) : Promise.resolve();
    await lift;
    if (t.isAborted()) {
      return;
    }
    // The arc AIMS at the confirmed pose — or, when the host opted in and
    // the answer is still on the wire, at the predicted one (`aimAhead`).
    const pose = await aimPose(landing, t.predict === undefined ? undefined : () => t.predict?.(f, seq));
    if (t.isAborted()) {
      return;
    }
    if (pose === undefined) {
      await t.quietOut(f);
      return;
    }
    if (f.src === undefined) {
      // A source that could not be measured: fabricate a departure just
      // above the slot so the card still visibly ARRIVES, never pops.
      gsap.set(f.el, {
        width: CARD_NATURAL_W,
        height: CARD_NATURAL_W * 1.44,
        x: pose.x,
        y: pose.y - 220 * t.ui,
        scale: pose.scale,
        rotation: 0,
        autoAlpha: 1,
        transformOrigin: 'top left',
      });
      const flipEl = f.el.querySelector<HTMLElement>('.con-deal-proxy__flip');
      if (flipEl !== null) {
        gsap.set(flipEl, {rotationY: f.back === true ? 180 : 0});
      }
    }
    const flight = s(ARC_MS);
    const tl = t.timeline();
    // The carry: X leads laterally, Y is a decelerating descent (inOut — a
    // card LAID into the hand, not dropped), scale eases to the pack size,
    // and the rotation BANKS INTO THE FAN'S OWN TILT over the final
    // approach — the card lands already holding its permanent slot's angle,
    // a physical card slid into a physical fan.
    tl.to(f.el, {x: pose.x, duration: flight, ease: 'power1.inOut'}, 0);
    tl.to(f.el, {y: pose.y, duration: flight, ease: 'power2.inOut'}, 0);
    tl.to(f.el, {scale: pose.scale, duration: flight, ease: 'power2.inOut'}, 0);
    tl.to(f.el, {rotation: pose.rotation, duration: flight * 0.62, ease: 'power2.out'}, flight * 0.3);
    const flipEl = f.el.querySelector<HTMLElement>('.con-deal-proxy__flip');
    if (flipEl !== null) {
      tl.to(flipEl, {
        // A card is LAID into the hand in the dock's resting presentation
        // («Рубашкой» turns it over mid-carry, «Лицом» keeps the face).
        rotationY: dockFaceRotation(),
        duration: flight * FLIP_SPAN,
        ease: 'power2.inOut',
      }, flight * FLIP_LEAD);
    }
    await t.leg('a card\'s carry into the hand', tl);
    await landOnConfirmed(f, landing, seq, t);
  }));
}

/**
 * The end of every leg: LAND only on the CONFIRMED pose — the leg may have
 * left on a prediction (`aimAhead`), and a card the server never put in the
 * hand degrades to the quiet fade, exactly as a leg that waited would have.
 */
async function landOnConfirmed(f: LiveFlight, landing: Landing, seq: number, t: FlightTools): Promise<void> {
  if (t.isAborted()) {
    return;
  }
  const confirmed = await landing.confirmed;
  if (t.isAborted()) {
    return;
  }
  if (confirmed === undefined) {
    await t.quietOut(f);
    return;
  }
  await t.touchdown(f, confirmed, seq);
}

/**
 * STACK — «взять все»: the whole fan GATHERS into one neat stack above the
 * dock (flipping to backs on the way — "I picked them all up"), one
 * confirmation pulse, then the cards PEEL off the stack bottom-first, each
 * slipping into its own slot as the counter ticks up.
 */
async function flyStack(live: Array<LiveFlight>, dockR: DOMRect, t: FlightTools): Promise<void> {
  const n = live.length;
  // Stack sizing from the analytic pose (a PEEK, not a claim — the peel
  // below claims each copy properly).
  const samplePose = handBodiesOracle()?.poseForCopy(live[0].name as string, 0);
  const targetScale = samplePose?.scale ?? (63 * t.ui) / CARD_NATURAL_W;
  const stackScale = targetScale * 1.9;
  const stackW = CARD_NATURAL_W * stackScale;
  const stackX = dockR.left + dockR.width / 2 - stackW / 2;
  const stackY = dockR.top - 235 * t.ui;

  // GATHER: converge into the stack (dock-order micro offsets keep it
  // physical), flipping each card to its back on the way in.
  const gather = t.timeline();
  live.forEach((f, k) => {
    if (f.src === undefined) {
      // No visible departure — start the card inside the forming stack.
      gsap.set(f.el, {
        width: CARD_NATURAL_W,
        height: CARD_NATURAL_W * 1.44,
        x: stackX,
        y: stackY - 40 * t.ui,
        scale: stackScale,
        rotation: 0,
        autoAlpha: 1,
        transformOrigin: 'top left',
      });
      const preFlip = f.el.querySelector<HTMLElement>('.con-deal-proxy__flip');
      if (preFlip !== null) {
        gsap.set(preFlip, {rotationY: f.back === true ? 180 : 0});
      }
    }
    const centered = k - (n - 1) / 2;
    const at = k * s(45);
    gather.to(f.el, {
      x: stackX + centered * 3 * t.ui,
      y: stackY + centered * 2.2 * t.ui,
      rotation: centered * 2.1,
      scale: stackScale,
      duration: s(GATHER_MS),
      ease: 'power2.inOut',
    }, at);
    const flipEl = f.el.querySelector<HTMLElement>('.con-deal-proxy__flip');
    if (flipEl !== null) {
      gather.to(flipEl, {rotationY: 180, duration: s(300), ease: 'power2.inOut'}, at + s(50));
    }
  });
  await t.leg('the fan gathering into one stack', gather);
  if (t.isAborted()) {
    return;
  }

  // The confirmation pulse — the stack acknowledges the take. A leg of the run like every other (its end kills it, and
  // ends the wait on it): it was a tween of its own over every proxy, and the run's end kills the proxies' tweens one
  // proxy at a time — a pulse not yet rendered is never interrupted that way, and the run stood on it.
  const pulse = t.timeline();
  pulse.to(live.map((f) => f.el), {
    scale: stackScale * 1.05,
    duration: s(80),
    yoyo: true,
    repeat: 1,
    ease: 'power1.inOut',
  });
  await t.leg('the stack\'s confirmation pulse', pulse);
  if (t.isAborted()) {
    return;
  }

  // PEEL: bottom-first, each card slips off the stack into its own
  // PERMANENT fan slot (the analytic pose — tilt included), the counter
  // ticking with every landing.
  await Promise.all(live.map(async (f, k) => {
    const seq = t.claimSeq(f.name as string);
    if (k > 0) {
      await delay(motionMs(PEEL_STEP_MS) * k);
    }
    if (t.isAborted()) {
      return;
    }
    const landing = landingFor(t.runScope, f.name, seq, t.isAborted);
    const pose = await aimPose(landing, t.predict === undefined ? undefined : () => t.predict?.(f, seq));
    if (t.isAborted()) {
      return;
    }
    if (pose === undefined) {
      await t.quietOut(f);
      return;
    }
    const tl = t.timeline();
    tl.to(f.el, {x: pose.x, duration: s(PEEL_MS), ease: 'power1.inOut'}, 0);
    tl.to(f.el, {y: pose.y, duration: s(PEEL_MS), ease: 'power2.inOut'}, 0);
    tl.to(f.el, {scale: pose.scale, duration: s(PEEL_MS), ease: 'power2.inOut'}, 0);
    tl.to(f.el, {rotation: pose.rotation, duration: s(PEEL_MS) * 0.7, ease: 'power2.out'}, 0);
    await t.leg('a card peeling off the stack into its slot', tl);
    await landOnConfirmed(f, landing, seq, t);
  }));
}

/* ── the STARTING-CARDS delivery episodes ─────────────────────────────── */

/**
 * THE CEREMONY DELIVERS MORE THAN ONE SET OF CARDS, AND THEY ARE INDEPENDENT —
 * so an EPISODE PER ROLE, never one global slot.
 *
 * The start ceremony can owe the dock two deliveries at once: the PROJECTS the
 * player bought (withheld until the payment is confirmed) and, in a campaign,
 * the LEGACY cards carried over from the previous mission. They are armed by
 * different code, fired by different presses, and neither knows about the
 * other.
 *
 * This used to be ONE `phase` plus ONE `deliveryKey` derived from the CARD
 * NAMES, which makes "a different set of cards" indistinguishable from "a
 * different game" — so the two deliveries collided by construction, in both
 * directions:
 *
 *  - arming the second one took the "new deal" branch, which called
 *    `resetHandDelivery()` — bumping `gen`, so the OTHER delivery's flight
 *    aborted MID-AIR and its proxies were killed and cleared. That is the
 *    reported "the legacy projects hung in the air and then dissolved": they
 *    lifted off, the bought delivery's own idempotent re-arm re-fired
 *    underneath them with its own key, and the flight they were in was torn
 *    down under them;
 *  - and firing one while the other was `flying` was a silent NO-OP (the
 *    `phase !== 'holding'` guard), so that set never flew at all and its cards
 *    simply materialized in the dock.
 *
 * The ROLE is the identity; the SIGNATURE only says which deal it belongs to.
 * One live episode per role: arming a role with a new signature retires the
 * previous one, releasing exactly its own held copies in the same synchronous
 * block — so the dock never sees a frame where the cards are neither withheld
 * nor flying.
 */
export type DeliveryRole = 'bought' | 'legacy';

/** The delivery lifecycle, per role:
 *  - `holding` — the cards are withheld from the dock (shown face-up in the
 *                surface that will fly them), waiting for the press.
 *  - `flying`  — the cinematic is running (proxies in flight).
 *  - `done`    — delivered for this deal; a re-render must NOT re-hold. */
type DeliveryPhase = 'holding' | 'flying' | 'done';

type DeliveryEpisode = {
  phase: DeliveryPhase,
  /** Which deal this episode belongs to (the caller's own signature). */
  signature: string,
  /** THIS episode's own contribution to the shared `held` multiset — released
   *  by name and count, so one episode can never drop another's copies. */
  held: Array<CardName>,
};

const episodes = new Map<DeliveryRole, DeliveryEpisode>();

/**
 * ARM THE HOLD for one ROLE. Withholds its names from the dock so they never
 * show before the press that flies them; the owning surface shows them
 * face-up meanwhile.
 *
 * Idempotent per deal: a re-render re-affirms the SAME hold, and once the
 * flight has run (`flying` / `done`) it is never re-held — re-holding after a
 * landing would flash the cards back out of the pack.
 */
export function armDeliveryHold(
  role: DeliveryRole,
  signature: string,
  names: ReadonlyArray<CardName>,
): void {
  if (names.length === 0) {
    return;
  }
  const ep = episodes.get(role);
  if (ep !== undefined && ep.signature === signature) {
    // Same deal, same role: only (re)affirm while still holding.
    if (ep.phase === 'holding') {
      releaseDockCards(ep.held);
      ep.held = [...names];
      withholdDockCards(ep.held);
    }
    return;
  }
  if (ep !== undefined) {
    // A different deal for THIS role — retire that episode, and only it.
    releaseDockCards(ep.held);
  }
  episodes.set(role, {phase: 'holding', signature, held: [...names]});
  withholdDockCards(names);
}

/**
 * FIRE one ROLE's delivery. `sourceRects` are the face-up card rects captured
 * from the owning surface the instant the player pressed (it unmounts as the
 * response resolves, so they are measured up front). The episodic hold hands
 * over to the flight ledger in the same synchronous block (`held` →
 * `inFlight` — the dock union makes it seamless).
 *
 * No-op unless THIS role is holding, so it can never double-fire — and never
 * again silently because a DIFFERENT role happens to be in the air.
 */
export function runHandDelivery(
  role: DeliveryRole,
  names: ReadonlyArray<CardName>,
  sourceRects: ReadonlyMap<CardName, DOMRect>,
): void {
  const ep = episodes.get(role);
  if (ep === undefined || ep.phase !== 'holding' || names.length === 0) {
    return;
  }
  ep.phase = 'flying';
  releaseDockCards(ep.held);
  ep.held = [];
  const entries = names.map((name) => ({name, rect: sourceRects.get(name)}));
  void runHandIntake(entries, {mode: 'cascade'}).then(() => {
    if (ep.phase === 'flying') {
      ep.phase = 'done';
    }
  });
}

/**
 * WITHHOLD names from the dock OUTSIDE the start-deal episode — for a
 * cinematic that will deliver them itself (the played-card RETURN beat: the
 * server puts the returned cards straight into `cardsInHand`, but they are
 * still physically on the table until the beat carries them down).
 *
 * ADDITIVE on purpose: it composes with the episodic hold instead of
 * replacing it (`armDeliveryHold` owns the whole array for its deal), and
 * the dock reads the union as a MULTISET, so a duplicated name withholds
 * exactly as many copies as were added. Always paired with
 * `releaseDockCards` — fire that from the intake's `commit` so `held` hands
 * over to `inFlight` in ONE reactive flush (no frame where the card is
 * neither withheld nor flying = no flash in the pack).
 */
export function withholdDockCards(names: ReadonlyArray<CardName>): void {
  if (names.length === 0) {
    return;
  }
  handDeliveryState.held = [...handDeliveryState.held, ...names];
}

/** Release a withhold — ONE held copy per name (multiset-correct). */
export function releaseDockCards(names: ReadonlyArray<CardName>): void {
  if (names.length === 0) {
    return;
  }
  const drop = [...names];
  handDeliveryState.held = handDeliveryState.held.filter((n) => {
    const at = drop.indexOf(n as CardName);
    if (at === -1) {
      return true;
    }
    drop.splice(at, 1);
    return false;
  });
}

/**
 * THE HOLD WHOSE PRESS WENT BY ANOTHER ROAD — a role still HOLDING past the moment that was to fly it (the start's
 * bought cards: their pay confirm answered while the start stood folded, from its plate — the box's game 2607): its
 * OWN withheld cards are delivered now (no source rects — the intake's own fallback), never left withheld for the
 * rest of the deal. `true` when it delivered; a no-op for an episode that is not holding (the confirm already flew it).
 */
export function deliverHeldRole(role: DeliveryRole, sourceRects: ReadonlyMap<CardName, DOMRect> = new Map()): boolean {
  const ep = episodes.get(role);
  if (ep === undefined || ep.phase !== 'holding' || ep.held.length === 0) {
    return false;
  }
  runHandDelivery(role, [...ep.held], sourceRects);
  return true;
}

/** A game switch / error / stall: reconcile so the dock never sticks empty. */
export function resetHandDelivery(): void {
  if (runs.active > 0) {
    noteTransferTrail('hand-intake:reset', {runs: runs.active, inFlight: [...handDeliveryState.inFlight]});
  }
  gen++;
  // A teardown ends every run by definition. The `finally` of an in-flight run
  // still decrements (clamped, so it cannot go negative) — but this is what
  // guarantees the hold drops even if a run is wedged somewhere without one.
  runs.active = 0;
  liveRunEnds.clear();
  episodes.clear();
  refutedTargets.clear();
  handDeliveryState.held = [];
  handDeliveryState.inFlight = [];
  handDeliveryState.flights.forEach((f) => {
    const el = deliveryEl(f.id);
    if (el !== undefined) {
      gsap.killTweensOf(el);
    }
  });
  clearDeliveryFlights();
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// Never leak a mid-flight delivery / held dock
sessionState('hand-delivery', resetHandDelivery, 120);
