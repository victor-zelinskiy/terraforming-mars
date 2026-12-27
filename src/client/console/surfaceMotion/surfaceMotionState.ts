/*
 * CONSOLE SURFACE MOTION — the reactive store + DOM capture bridge.
 *
 * One module-level store (survives any remount, mirrors journalState et al.)
 * that the shell, the director and the migrated surfaces share:
 *
 *  - SHADE ownership: the ONE full-viewport dim behind every MIGRATED band
 *    surface (`.con-shade` in ConsoleShell). Owners register through the
 *    director's enter/leave hooks; while ≥1 owner (or an awaiting handoff)
 *    is live the shade is ON — so a surface swap never blinks the darkness
 *    (the counter goes 1→1 across a handoff, never through 0 long enough to
 *    fade). `pickSuppressed` mirrors the shell's hand / repeat-action pick
 *    bridges, which HIDE the owning composer via v-show: the picked-in
 *    surface owns the screen, the shade yields — and the director reads the
 *    same flag to know that the enter/leave pair `v-show` fires is the
 *    bridge's beat rather than a real entrance.
 *  - DEPARTURE captures: measured once, synchronously, while the outgoing
 *    DOM is still alive (the shell's pre-flush watcher / submit path); the
 *    incoming surface's enter consumes them to FLIP shared anchors.
 *  - the AWAITING handoff (the composer's committed hold) — begun on submit,
 *    resolved by the shell's playerView watcher via the pure model.
 *  - the WHEEL handoff origin — the chosen slot's centre, consumed by the
 *    next surface's directional entry.
 *
 * DOM access is confined to the capture helpers (JSDOM-safe no-ops).
 */

import {reactive} from 'vue';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {onPressUnanswered} from '@/client/console/transport/pressUnwind';
import {
  AwaitingHandoff,
  CapturedRect,
  SurfaceDeparture,
  SurfaceMotionId,
  WheelHandoffOrigin,
  departureUsable,
  wheelOriginUsable,
} from '@/client/console/surfaceMotion/surfaceMotionModel';
import {pageNow} from '@/client/console/kernel/flowClock';

/** (The page's own time, as every judge of an age reads it: the arbiter takes `startedAt` from its own «now» — off another clock an awaited
 *  hand-over was fifty years old at its first look, and never counted as in flight.) */
const now = pageNow;

export const surfaceMotionState = reactive({
  /** Live shade owners (Set semantics — enter adds, leave removes). */
  shadeOwners: [] as Array<SurfaceMotionId>,
  /**
   * A client pick bridge (hand / repeat-action) hides the owning composer via
   * v-show — the shade yields to the picked-in surface for its lifetime.
   *
   * It is also the DIRECTOR's «that enter/leave was a bridge flip, not a real
   * entrance» verdict (`isPickBridgeHidden`): `v-show` DOES fire the pair, so
   * a bridge the director cannot recognise gets posed like a dismissal and
   * only half-restored. Published by the shell from the SAME computed its
   * `v-show`s bind to, so the two can never name different bridges.
   */
  pickSuppressed: false,
  /** A board-bonus / deck-draw / colony-trade scene VEILS the mounted reveal
   *  (its frame is measured but invisible while the cards still fly) — the
   *  shade must stay dark-free with it, else the field dims before the
   *  scene hands over. Reported by ConsoleRevealOverlay's veil watcher. */
  revealVeilSuppressed: false,
  /** The committed composer hold (see surfaceMotionModel). */
  awaiting: undefined as AwaitingHandoff | undefined,
  /** The latest outgoing-surface capture (undefined once consumed/stale). */
  departure: undefined as SurfaceDeparture | undefined,
  /** The chosen quick-wheel slot's centre (undefined once consumed/stale). */
  wheelOrigin: undefined as WheelHandoffOrigin | undefined,
  /** The slot id chosen on the wheel — the leave hook plays its commit. */
  wheelChosenSlot: undefined as string | undefined,
  /** The destination emblem to ECHO (`data-wheel-anchor` id) — the incoming
   *  surface's enter materializes it a beat into the reveal. */
  wheelEcho: undefined as string | undefined,
  /** A carried object is crossing between two surfaces (see `armAnchorCarry`). */
  carrying: false,
});

/*
 * (No owner's dim is the WHOLE SHELL any more — TR57. The one member of the old
 * «full-bleed owners» set was the card reveal, which painted a full-width plate
 * over both rails; it stands in the central opening now, so the shade covers
 * exactly the stage between the four hull members for every owner.)
 */

/** The ONE shade predicate the shell binds (`.con-shade--on`). */
export function surfaceShadeOn(): boolean {
  if (surfaceMotionState.pickSuppressed || surfaceMotionState.revealVeilSuppressed) {
    return false;
  }
  return surfaceMotionState.shadeOwners.length > 0 || surfaceMotionState.awaiting !== undefined;
}

export function addShadeOwner(id: SurfaceMotionId): void {
  if (!surfaceMotionState.shadeOwners.includes(id)) {
    surfaceMotionState.shadeOwners.push(id);
  }
}

export function removeShadeOwner(id: SurfaceMotionId): void {
  const i = surfaceMotionState.shadeOwners.indexOf(id);
  if (i !== -1) {
    surfaceMotionState.shadeOwners.splice(i, 1);
  }
}

export function setPickSuppressed(on: boolean): void {
  surfaceMotionState.pickSuppressed = on;
}

export function setRevealVeilSuppressed(on: boolean): void {
  surfaceMotionState.revealVeilSuppressed = on;
}

// ── departure capture (DOM measure — call while the outgoing DOM is live) ───

function rectOf(el: Element): CapturedRect {
  const r = el.getBoundingClientRect();
  return {left: r.left, top: r.top, width: r.width, height: r.height};
}

/**
 * Measure the outgoing surface's panel + anchors in ONE synchronous read
 * batch. `root` is the surface's live root (or any element containing the
 * panel); a missing/unmeasurable root simply records no capture.
 */
export function captureSurfaceDeparture(from: SurfaceMotionId, root: Element | null): void {
  if (root === null || typeof window === 'undefined') {
    return;
  }
  const panelEl = root.querySelector('[data-motion-panel]') ?? root;
  const panelRect = rectOf(panelEl);
  if (panelRect.width < 10 || panelRect.height < 10) {
    return; // hidden / display:none — not a believable departure
  }
  const anchors = new Map<string, CapturedRect>();
  const nodes: Array<HTMLElement> = [];
  for (const el of root.querySelectorAll<HTMLElement>('[data-motion-anchor]')) {
    const id = el.dataset.motionAnchor;
    const r = rectOf(el);
    if (id !== undefined && id !== '' && r.width >= 10 && r.height >= 10) {
      anchors.set(id, r);
      nodes.push(el);
    }
  }
  departingAnchorNodes = nodes;
  surfaceMotionState.departure = {from, at: now(), panel: panelRect, anchors};
  if (anchors.size > 0) {
    armAnchorCarry();
  }
}

/**
 * A CARRIED OBJECT IS BETWEEN TWO SURFACES RIGHT NOW — reactive, because the
 * surfaces it crosses have to POSE for it.
 *
 * An ancestor's `opacity` is multiplicative, so a surface that fades its body
 * back in also fades the one object that must never blink. The receiving side
 * reads this to suppress that fade for the length of the carry (and to play
 * its content back in some other way instead). It is deliberately NOT
 * `departure !== undefined`: the capture is CONSUMED at the start of the
 * travel, while the pose has to hold until the travel ends.
 */
/** The carry's bound — a GUARANTEED release of the session (the pose is dropped at the bound, or when the game screen leaves). */
let disarmCarry: () => void = () => {};

/** The carry may never outlive this — a capture nobody consumed, an unmount
 *  mid-travel, a killed tween: the pose must not stick. */
const CARRY_MAX_MS = 2500;

function armAnchorCarry(): void {
  surfaceMotionState.carrying = true;
  disarmCarry();
  disarmCarry = consoleSessionScope().guarantee(CARRY_MAX_MS, 'the anchor carry', endAnchorCarry);
}

/** The carried objects are home (or the carry died) — drop the pose. */
export function endAnchorCarry(): void {
  disarmCarry();
  disarmCarry = () => {};
  surfaceMotionState.carrying = false;
}

/** When a departure was last CONSUMED (an incoming FLIP claimed it) — the
 *  outgoing surface's leave hides its own anchors so the travelling card
 *  never shows double. Module-level, not reactive (read once per hook). */
let departureTakenAt = -Infinity;

/**
 * The outgoing surface's anchor NODES of the latest capture — module-level and
 * never reactive (DOM elements). They are blanked by the CLAIM, not by the
 * capture: a capture is taken unconditionally (the shell cannot know at the
 * dismissal whether anything will carry the card on), and blanking on the mere
 * capture made the source card vanish in the first frame of EVERY fold to the
 * board — an action's hero gone while its own reward tokens were still being
 * born on its printed icons (TR28's TR, any commit wave). A card nobody claims
 * now leaves WITH its surface.
 */
let departingAnchorNodes: Array<HTMLElement> = [];

/** Consume the capture for an incoming surface (fresh + phase-linked only). */
export function takeSurfaceDeparture(to: SurfaceMotionId): SurfaceDeparture | undefined {
  const dep = surfaceMotionState.departure;
  if (!departureUsable(dep, to, now())) {
    return undefined;
  }
  surfaceMotionState.departure = undefined;
  departureTakenAt = now();
  return dep;
}

/**
 * THE CLAIM BLANKS THE OUTGOING COPY: the claimant (the surface whose FLIP now
 * carries the card) hides the departed anchors — never its own (`except`: a
 * `v-show` surface coming back is both the departure and the claimant, and its
 * anchors are the very objects it is about to carry home). Idempotent.
 */
export function blankDepartedAnchors(except?: Element): void {
  for (const node of departingAnchorNodes) {
    if (node.isConnected && except?.contains(node) !== true) {
      node.style.opacity = '0';
    }
  }
  departingAnchorNodes = [];
}

/** An anchored FLIP is in flight right now (claimed within the last beat) —
 *  or a capture is pending for one. An INCOMING surface consults this to hold
 *  its own anchors until the FLIP that brings them starts (`holdCarriedAnchors`). */
export function isAnchorHandoffLive(): boolean {
  return surfaceMotionState.departure !== undefined || now() - departureTakenAt < 600;
}

/** A capture was CLAIMED within the last beat — the one case an outgoing leave blanks its own anchors. */
export function isAnchorHandoffClaimed(): boolean {
  return now() - departureTakenAt < 600;
}

/** How long a carried object may stay held before it is shown regardless. */
const CARRY_HOLD_MAX_MS = 900;

/**
 * HOLD THE OBJECTS THIS SURFACE IS RECEIVING, from its own `mounted()`.
 *
 * A carried card must not PAINT at its destination before the FLIP that
 * brings it there has started: the eye then sees a second card appear beside
 * the first and only afterwards jump back to be animated. The enter hook is
 * too late to prevent that — it races the surface's own first paint, and a
 * screen that lays itself out (a scene layer, a published zone, a re-fitted
 * rail) can beat it by two or three frames. `mounted()` cannot: it runs
 * before the component has painted anything.
 *
 * Deliberately plain style writes, not GSAP: the FLIP's own `autoAlpha: 1`
 * overwrites them, and the SAFETY below is what guarantees an object is never
 * left invisible by a travel that never happened.
 */
export function holdCarriedAnchors(root: Element | null | undefined): void {
  if (root === null || root === undefined || typeof window === 'undefined' || !isAnchorHandoffLive()) {
    return;
  }
  // …EXCEPT one the FLIP has already pinned. `mounted()` and the transition's
  // `@enter` fire in the same flush and their order is not ours to choose, so
  // a hold applied after the pin would blank an object that is already
  // standing at its departure rect — the very frame this exists to protect.
  const anchors = Array.from(root.querySelectorAll<HTMLElement>('[data-motion-anchor]'))
    .filter((node) => node.dataset.motionCarried !== '1');
  if (anchors.length === 0) {
    return;
  }
  for (const node of anchors) {
    node.style.opacity = '0';
    node.style.visibility = 'hidden';
  }
  consoleSessionScope().guarantee(CARRY_HOLD_MAX_MS, 'the carried anchors\' hold', () => {
    for (const node of anchors) {
      // Only OUR hold is released — a FLIP that ran has already replaced both.
      if (node.style.opacity === '0' && node.style.visibility === 'hidden') {
        node.style.removeProperty('opacity');
        node.style.removeProperty('visibility');
      }
    }
  });
}

// ── the awaiting handoff ────────────────────────────────────────────────────

export function beginAwaitingHandoff(from: SurfaceMotionId, fingerprint: {gameAge: number, undoCount: number}): void {
  if (!handoffArm.mayArm()) {
    return; // (a press while another is on its way: the funnel refuses it, so it arms — and overwrites — nothing)
  }
  surfaceMotionState.awaiting = {
    from,
    startedAt: now(),
    gameAge: fingerprint.gameAge,
    undoCount: fingerprint.undoCount,
  };
  handoffArm.raise(); // (for THIS press — pressUnwind.ts)
}

export function clearAwaitingHandoff(): void {
  surfaceMotionState.awaiting = undefined;
}

// THE AWAITING HAND-OFF IS ARMED FOR A PRESS (the composer's commit: «the stage holds until the answer picks the next
// scene» — and the pad is inert under it). A press that did not land has no answer to wait for: the wait ends with it,
// and the surface that armed it stands as it stood — the composer's own rollback gives the player their setup back.
// It used to stand on to its private safety: six seconds of an inert pad under the error alert, then the layers
// CLOSED — the configured action gone with them; and for those seconds the screen read «no surface accepts», so the
// wait graph's door re-opened the question by closing the workspace first (FREEZE ZERO, stage 4 — the fault pass:
// `wait-graph/dead-end/question:actionmenu` · `…/surface:card-actions` after a submit the network lost).
// …NEVER when the answer arrived and could not be read (`answered`): the move was made, the re-fetched view is the
// answer by another road, and it resolves the hand-off as any answer does — cleared here, the stage stood «Выполнение»
// with nobody left to fold it.
const handoffArm = onPressUnanswered('awaiting-handoff', clearAwaitingHandoff, 215);

/** The shell's input gate: while a committed submit is in flight the pad is
 *  inert (B can't cancel an applied action, A can't double-fire). */
export function isSurfaceAwaitingHandoff(): boolean {
  return surfaceMotionState.awaiting !== undefined;
}

// ── the wheel handoff ───────────────────────────────────────────────────────

/** Record the chosen slot (its centre drives the next surface's entry;
 *  `echo` names the destination emblem the enter materializes). */
export function markWheelHandoff(slot: string, el: Element | null, echo?: string): void {
  surfaceMotionState.wheelChosenSlot = slot;
  surfaceMotionState.wheelEcho = echo;
  if (el === null || typeof window === 'undefined') {
    surfaceMotionState.wheelOrigin = undefined;
    return;
  }
  const r = el.getBoundingClientRect();
  surfaceMotionState.wheelOrigin = {x: r.left + r.width / 2, y: r.top + r.height / 2, at: now()};
}

/** The shell retargets the echo when the commit resolves into the shared
 *  confirm card instead (pass always; heat at max temperature). */
export function retargetWheelEcho(echo: string | undefined): void {
  surfaceMotionState.wheelEcho = echo;
}

/** Consume the echo target for the incoming surface's enter (rides the same
 *  freshness window as the wheel origin — a stale echo never fires). */
export function takeWheelEcho(): string | undefined {
  const echo = surfaceMotionState.wheelEcho;
  surfaceMotionState.wheelEcho = undefined;
  return echo;
}

/** Consume the wheel origin for the incoming surface's directional entry. */
export function takeWheelOrigin(): WheelHandoffOrigin | undefined {
  const origin = surfaceMotionState.wheelOrigin;
  if (!wheelOriginUsable(origin, now())) {
    return undefined;
  }
  surfaceMotionState.wheelOrigin = undefined;
  return origin;
}

/** The leave hook reads (and clears) the chosen slot to flash it. */
export function takeWheelChosenSlot(): string | undefined {
  const slot = surfaceMotionState.wheelChosenSlot;
  surfaceMotionState.wheelChosenSlot = undefined;
  return slot;
}

/** Game-switch / shell-unmount reset — never leak a hold across sessions. */
export function resetSurfaceMotion(): void {
  surfaceMotionState.shadeOwners.splice(0);
  surfaceMotionState.pickSuppressed = false;
  surfaceMotionState.revealVeilSuppressed = false;
  surfaceMotionState.awaiting = undefined;
  surfaceMotionState.departure = undefined;
  departingAnchorNodes = [];
  departureTakenAt = -Infinity;
  surfaceMotionState.wheelOrigin = undefined;
  surfaceMotionState.wheelChosenSlot = undefined;
  surfaceMotionState.wheelEcho = undefined;
  // A pose held for a travel that the boundary just cancelled.
  endAnchorCarry();
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// Never leak a held handoff / shade owner across sessions
sessionState('surface-motion', resetSurfaceMotion, 420);
