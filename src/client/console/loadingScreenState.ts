/*
 * SCENE TRANSITION DIRECTOR — the console-native lifecycle of every screen
 * boundary (menu ⇄ game ⇄ campaign). Reworked from the P10 loading curtain
 * into a real readiness-gated state machine.
 *
 * The GAME BOUNDARY stays a deliberate full reload (App.navigateInApp doc:
 * a fresh page guarantees clean per-game module state — five board baseline
 * modules and the notification ledgers depend on it). This module makes the
 * boundary a DIRECTED SCENE instead of a raw reload:
 *
 *   idle → covering → revealing → idle          (+ the error/retry state)
 *
 *  - `navigateWithCurtain(url, stage, context)` raises the curtain FIRST
 *    (one painted frame — the double-rAF), hands the typed context to the
 *    NEXT page via sessionStorage (including the press timestamp, so the
 *    text policy spans the reload), then navigates. The player never sees
 *    the outgoing page tear down.
 *  - On the next page App reads `consumeBootFlags()` during mount — BEFORE
 *    the first route resolution — so the curtain is up from the very first
 *    Vue paint.
 *  - THE CURTAIN NEVER DROPS ON «data arrived». A destination screen owns
 *    its own visual readiness: it registers HOLDS (`deferSceneReveal`) and
 *    ARMS itself (`armSceneDestination`); the reveal happens only when the
 *    destination is armed, every hold is released, and the frame has been
 *    SETTLED (two painted frames — bounded — with the conditions re-verified after them).
 *    Route resolution only reports itself (`noteScreenResolved`); legacy
 *    screens that never learned the contract reveal immediately, readiness-
 *    aware ones wait — with a bounded watchdog, because an unbounded hold
 *    is a hang, not a ceremony.
 *  - TEXT POLICY: a load that finishes fast shows NO text at all (a status
 *    line that exists for 200 ms is a flash, not information). The status
 *    block appears only after `TEXT_APPEAR_MS` of covering, and once shown
 *    it is held readable (`TEXT_MIN_DWELL_MS`) before the reveal may start.
 *  - Every hold is BOUNDED and names itself; stale releases are epoch-
 *    guarded; a second navigation while one is departing is ignored.
 *
 * `fullscreenLost` drives the RESTORE prompt inside the curtain: a browser
 * drops fullscreen on navigation BY SPEC. Inside Electron the window
 * fullscreen survives the reload natively.
 *
 * Module-level reactive — survives the playerkey epoch like every other
 * console state.
 */

import {raceCeiling} from '@/client/console/waitGraph/ceilingWait';
import {reactive} from 'vue';
import {motionMs} from '@/client/components/motion/motionTokens';
import {fastBootRequested} from '@/client/components/boot/bootWarmupState';
import {PROBE_TICK_FALLBACK_MS} from '@/client/console/probeTick';
import {flowClock} from '@/client/console/kernel/flowClock';
import {FlowScope} from '@/client/console/kernel/flowScope';
import {consoleAppScope, sessionState} from '@/client/console/session/consoleSession';
import {deriveFlowRun} from '@/client/console/session/flowRun';
import {whenPainted} from '@/client/console/session/sessionWaits';
import {untilPageServed} from '@/client/console/session/pageServed';
import {supportsNativeFullscreen} from '@/client/console/runtimeMode';
import {consoleLayoutState} from '@/client/console/consoleLayoutProfile';
import {curtainOverlayAvailable, showCurtainOverlay, hideCurtainOverlay, CurtainOverlayPayload} from '@/client/console/curtainOverlayBridge';
import {translateText, translateTextWithParams} from '@/client/directives/i18n';

const BOOT_FLAG = 'tm_boot_curtain';
const FS_FLAG = 'tm_fs_restore';

/** Legacy stage vocabulary — kept as the call sites' shorthand; each stage
 *  maps to a default transition context (see `contextForStage`). */
export type LoadingStage =
  | 'expedition' // leaving for a new game
  | 'sync' // re-entering an existing game / opening a settled one
  | 'map' // legacy alias (unused by new callers)
  | 'draft' // legacy alias (unused by new callers)
  | 'interface' // leaving a game for the menu
  | 'controls'; // legacy alias (unused by new callers)

/** What the transition is ABOUT — drives the curtain's composition. */
export type TransitionContextKind =
  | 'new-game'
  | 'resume-game'
  | 'campaign-mission'
  | 'campaign-map'
  | 'main-menu';

export type TransitionContext = {
  kind: TransitionContextKind;
  /** Campaign mission being entered (1-based), when known. */
  mission?: number;
  /** Total missions of the campaign, when known. */
  missionCount?: number;
  /** campaign-mission only: re-entering a mission already underway. */
  resume?: boolean;
};

export type SceneTransitionPhase = 'idle' | 'covering' | 'revealing';

// ── Timing (base ms; motion-scaled at schedule time) ────────────────────────
/** Status text appears only after this much covering — a faster load shows
 *  no text at all (the anti-flash rule). */
/**
 * The curtain's COSMETIC minima (the text's appearance, its readable dwell, the reveal dissolve) — motion-scaled,
 * and ZERO under `?fastboot=1` (`bootWarmupState.fastBootRequested`: the e2e boot — a fresh context per test,
 * nobody to protect from a flash). The readiness holds and the two-frame settle are NOT minima and stay.
 */
function curtainMs(base: number): number {
  return fastBootRequested() ? 0 : motionMs(base);
}

export const TEXT_APPEAR_MS = 900;
/** Once shown, the status text is held readable before the reveal starts. */
export const TEXT_MIN_DWELL_MS = 1150;
/** A genuinely long wait swaps the status line to the long-wait phrasing. */
export const LONG_WAIT_MS = 9000;
/** The curtain's reveal dissolve — MUST mirror `.con-load-fade-leave-active`. */
export const REVEAL_MS = 620;
/** A hold that was never released is a bug, not a ceremony. */
export const DEFAULT_HOLD_MAX_MS = 12000;
/** Screen resolved to a readiness-aware destination that never armed. */
export const ARM_WATCHDOG_MS = 10000;
/** Covering with no route resolution at all — a hung boot fetch. */
export const BOOT_STALL_MS = 45000;
/** The orbital sweep's period. Deliberately NOT motion-scaled: the phase is a
 *  pure function of wall clock (`-(Date.now() % ORBIT_MS)` as a negative
 *  animation-delay), so every curtain surface — the departing page, the static
 *  boot node, the next page's Vue curtain, the Electron overlay — shows the
 *  SAME satellite angle and the handoffs are invisible by construction. */
export const ORBIT_MS = 5200;
/** The status pulse-bar period (base ms; its CSS duration IS motion-scaled,
 *  so the phase formula must use `motionMs(PULSE_MS)`). */
export const PULSE_MS = 1600;
/** The bounded wait for the Electron overlay's «painted» ack before the
 *  navigation proceeds anyway — the overlay must never delay the boundary. */
const OVERLAY_SHOW_MAX_MS = 350;

/** Wall-clock orbit phase — the shared formula (see ORBIT_MS). */
export function orbitPhaseDelayMs(now: number = Date.now()): number {
  return -(now % ORBIT_MS);
}

// ── Curtain copy (ONE source — the Vue curtain and the Electron overlay both
//    render these; a per-surface copy fork is how handoffs stop being
//    pixel-identical). Pure key/params helpers; translation happens at the
//    render site (component) or at payload-build time (overlay). ───────────
export function curtainKickerKey(ctx: TransitionContext | undefined): string {
  switch (ctx?.kind) {
  case 'new-game':
    return 'New expedition';
  case 'campaign-mission':
  case 'campaign-map':
    return 'Campaign';
  case 'main-menu':
    return 'Main menu';
  case 'resume-game':
  default:
    return 'Returning to the game';
  }
}

/** The one context line that carries REAL data (mission identity), or undefined. */
export function curtainTitleParts(ctx: TransitionContext | undefined): {key: string, params: string[]} | undefined {
  if (ctx?.kind !== 'campaign-mission' || ctx.mission === undefined) {
    return undefined;
  }
  if (ctx.missionCount !== undefined) {
    return {key: 'Mission ${0} of ${1}', params: [String(ctx.mission), String(ctx.missionCount)]};
  }
  return {key: 'Mission ${0}', params: [String(ctx.mission)]};
}

export function curtainStatusKey(ctx: TransitionContext | undefined, longWait: boolean, unserved = false): string {
  if (unserved) {
    return 'No connection to the server. Everything goes on as soon as it is back.';
  }
  if (longWait) {
    return 'Still preparing the scene…';
  }
  switch (ctx?.kind) {
  case 'new-game':
    return 'Preparing the expedition…';
  case 'campaign-mission':
    return ctx.resume === true ? 'Synchronizing the game state…' : 'Preparing the expedition…';
  case 'campaign-map':
    return 'Loading the campaign…';
  case 'main-menu':
    return 'Returning to the main menu…';
  case 'resume-game':
  default:
    return 'Synchronizing the game state…';
  }
}

/** Screens whose destination components implement the readiness contract
 *  (they call `armSceneDestination()`); every other screen reveals the moment
 *  it resolves — the legacy behaviour, correct for screens with no boot work. */
const READINESS_AWARE_SCREENS: ReadonlySet<string> = new Set(['player-home', 'main-menu', 'campaign']);

export const loadingScreenState = reactive({
  active: false,
  phase: 'idle' as SceneTransitionPhase,
  /** A failed load — the curtain becomes the premium error/retry state. */
  error: '' as string,
  /** The previous page was fullscreen → offer the gesture-based restore. */
  fullscreenLost: false,
  /** What this transition is about (curtain composition). */
  context: undefined as TransitionContext | undefined,
  /** The status block is visible (appears only past TEXT_APPEAR_MS). */
  textShown: false,
  /** The wait is genuinely long — the status line changes phrasing. */
  longWait: false,
  /** The page is leaving and the next one is not served (no network, a server that went down): the curtain says so and waits. */
  unserved: false,
});

/**
 * THE TRANSITION'S RUN: `scene:scene-transition#n` under the page's scope, DERIVED from the director's own state — it
 * stands exactly while the curtain is up (`active`), whoever raised or dropped it.
 */
const transitionRun = deriveFlowRun('scene-transition', () => loadingScreenState.active, {
  owner: () => consoleAppScope(),
  detail: () => loadingScreenState.phase,
});

/**
 * THE DIRECTOR STANDS ON THE FLOW KERNEL (architecture v2 — PLAN §10 · C4; FREEZE ZERO, stage 3 — every wait bounded and
 * owned): every wait of the director — a beat, a hold's bound, the text's readable dwell, the settle's painted frames —
 * is a wait of the TRANSITION's run while the curtain is up (the PAGE's scope otherwise: a transition crosses game
 * screens, so none of it is ever a game session's), a row of the wait table while it stands, taken back with the run.
 * «Now» is the kernel's clock as well, so ONE clock drives the whole director — a spec installs a manual one
 * (`setFlowClock`). The director keeps its epoch guard: a beat of a superseded transition stays quiet.
 */
function transitionScope(): FlowScope {
  return transitionRun.scope ?? consoleAppScope();
}

function now(): number {
  return flowClock().now();
}

/** The settle's bound: a page that paints no frame goes on after the two probe ticks it was always given. */
const SETTLE_BOUND_MS = 2 * PROBE_TICK_FALLBACK_MS;

// ── Director internals (non-reactive) ──────────────────────────────────────
/** Stale-async guard: every scheduled callback captures the epoch. */
let epoch = 0;
let coverT0 = 0;
let textShownAt = 0;
let armed = false;
let screenState: 'none' | 'aware' | 'unaware' = 'none';
let settling = false;
let navPending = false;
const holds = new Map<string, () => void>(); // name → its bound's cancel
const timers = new Set<() => void>();
let revealedCallbacks: Array<() => void> = [];

/** `fn` after `ms` — a beat of the transition (`what` names its row); a beat of a superseded transition stays quiet. */
function schedule(ms: number, what: string, fn: () => void): void {
  const at = epoch;
  const cancel = transitionScope().after(ms, what, () => {
    timers.delete(cancel);
    if (at === epoch) {
      fn();
    }
  });
  timers.add(cancel);
}

function clearAllTimers(): void {
  for (const cancel of timers) {
    cancel();
  }
  timers.clear();
  for (const cancel of holds.values()) {
    cancel();
  }
  holds.clear();
}

function resetMachine(): void {
  epoch++;
  clearAllTimers();
  armed = false;
  screenState = 'none';
  settling = false;
  textShownAt = 0;
  revealedCallbacks = [];
}

function contextForStage(stage: LoadingStage): TransitionContext {
  switch (stage) {
  case 'expedition':
    return {kind: 'new-game'};
  case 'interface':
    return {kind: 'main-menu'};
  default:
    return {kind: 'resume-game'};
  }
}

// ── The lifecycle ──────────────────────────────────────────────────────────

/**
 * Raise the curtain. `t0` (when given — the boot handoff) is the ORIGINAL
 * press timestamp from the departing page, so the text-appearance policy
 * counts the whole boundary, not just this page's share of it.
 */
export function beginLoading(stage: LoadingStage = 'sync', context?: TransitionContext, t0?: number): void {
  resetMachine();
  loadingScreenState.active = true;
  loadingScreenState.phase = 'covering';
  loadingScreenState.error = '';
  loadingScreenState.context = context ?? contextForStage(stage);
  loadingScreenState.textShown = false;
  loadingScreenState.longWait = false;
  loadingScreenState.unserved = false;
  coverT0 = t0 ?? now();
  const elapsed = Math.max(0, now() - coverT0);
  // The status block appears only if the wait is real; once shown it is held
  // readable by the dwell rule inside maybeReveal().
  schedule(Math.max(0, curtainMs(TEXT_APPEAR_MS) - elapsed), 'the status line of the curtain appears', () => {
    if (loadingScreenState.phase === 'covering') {
      loadingScreenState.textShown = true;
      textShownAt = now();
    }
  });
  // (A LOAD's length — a wall-clock fact, never motion-scaled.)
  schedule(Math.max(0, LONG_WAIT_MS - elapsed), 'the long-wait phrasing of the curtain', () => {
    if (loadingScreenState.phase === 'covering') {
      loadingScreenState.longWait = true;
    }
  });
  // A boot whose route never resolves is a hung fetch — become the error
  // state instead of an infinite atmosphere loop.
  schedule(BOOT_STALL_MS, 'a boot whose route never resolves', () => {
    // (A page that waits for its server says so by itself, and leaves as soon as it answers: `navigateWithCurtain`.)
    if (loadingScreenState.phase === 'covering' && screenState === 'none' && !loadingScreenState.unserved) {
      failLoading('Error getting game data');
    }
  });
}

/**
 * Route resolution reports itself (App's `screen` watcher). This NEVER drops
 * the curtain by itself for a readiness-aware destination — it only starts
 * the arm watchdog; a legacy screen reveals right away (it has no boot work).
 */
export function noteScreenResolved(screen: string): void {
  if (!loadingScreenState.active || loadingScreenState.phase !== 'covering' || loadingScreenState.error !== '') {
    return;
  }
  if (screenState !== 'none') {
    return;
  }
  screenState = READINESS_AWARE_SCREENS.has(screen) ? 'aware' : 'unaware';
  if (screenState === 'aware') {
    schedule(ARM_WATCHDOG_MS, 'the destination arms itself', () => {
      if (loadingScreenState.phase === 'covering' && !armed) {
        console.warn('[scene-transition] destination never armed — revealing anyway');
        armed = true;
        for (const cancel of holds.values()) {
          cancel();
        }
        holds.clear();
        maybeReveal();
      }
    });
  }
  maybeReveal();
}

/**
 * The destination declares «I am mounted and every hold I need is
 * registered». Registering holds BEFORE arming is the contract — an armed
 * destination with zero holds is considered visually ready (modulo settle).
 */
export function armSceneDestination(): void {
  if (!loadingScreenState.active || loadingScreenState.phase !== 'covering') {
    return;
  }
  armed = true;
  maybeReveal();
}

/**
 * Register a named readiness hold. Returns the release function. Every hold
 * is BOUNDED: past `maxMs` it force-releases with a dev warning — a curtain
 * that never lifts is strictly worse than one that lifts a beat early.
 *
 * `standing` is the hold's OWN WORD for the bound's line: what it was still waiting for when its time ran out. A
 * bound that only says «hit its bound» names a symptom — the next reader has to rebuild the case from nothing
 * (`board-fit` stood under green tests of the whole suite for two nights, and once in thirty on a repeat).
 */
export function deferSceneReveal(name: string, maxMs: number = DEFAULT_HOLD_MAX_MS, standing?: () => string): () => void {
  if (!loadingScreenState.active || loadingScreenState.phase !== 'covering') {
    return () => {};
  }
  const at = epoch;
  let key = name;
  for (let i = 2; holds.has(key); i++) {
    key = `${name}#${i}`;
  }
  const release = () => {
    const cancelBound = holds.get(key);
    if (at !== epoch || cancelBound === undefined) {
      return;
    }
    cancelBound();
    holds.delete(key);
    maybeReveal();
  };
  holds.set(key, transitionScope().after(maxMs, `the readiness hold «${key}»'s bound`, () => {
    if (at === epoch && holds.has(key)) {
      console.warn(`[scene-transition] hold "${key}" hit its ${maxMs}ms bound — force-released${standingWord(standing)}`);
      holds.delete(key);
      maybeReveal();
    }
  }));
  return release;
}

/** The hold's own word, joined to its bound's line — never a throw out of a timer, never a bracket (a line's shape). */
function standingWord(standing: (() => string) | undefined): string {
  if (standing === undefined) {
    return '';
  }
  try {
    const word = standing().replace(/[()[\]"]/g, '');
    return word === '' ? '' : ` · standing: ${word}`;
  } catch (err) {
    return ' · standing: its own word threw';
  }
}

function readyNow(): boolean {
  if (!loadingScreenState.active || loadingScreenState.phase !== 'covering' || loadingScreenState.error !== '') {
    return false;
  }
  if (screenState === 'none') {
    return false;
  }
  if (screenState === 'aware' && (!armed || holds.size > 0)) {
    return false;
  }
  return true;
}

/**
 * The status text has been PAINTED (the curtain's own surface calls this a settled tick after its foot turned
 * visible). The dwell is a promise about what the player READ, so it counts from the paint, never from the flag:
 * a boot busy enough to show the text is busy enough to render it late (measured on the box — the flag at t, the
 * paint ~500 ms later, the reveal at t + dwell: the line stood 649 ms of its 1150). Only ever moves the start LATER.
 */
export function noteCurtainTextPainted(): void {
  if (loadingScreenState.textShown && loadingScreenState.phase === 'covering') {
    textShownAt = Math.max(textShownAt, now());
  }
}

function maybeReveal(): void {
  if (!readyNow() || settling) {
    return;
  }
  // The dwell rule: text that was shown must have been readable.
  if (loadingScreenState.textShown) {
    const dwellLeft = textShownAt + curtainMs(TEXT_MIN_DWELL_MS) - now();
    if (dwellLeft > 0) {
      schedule(dwellLeft, 'the status line is held readable', maybeReveal);
      return;
    }
  }
  void settleThenReveal();
}

/**
 * SETTLE: two painted frames, then RE-verify — a hold registered while we were settling (a late-mounting surface)
 * postpones the reveal honestly. The frames are a wait of the TRANSITION (`whenPainted` on its run — a page that paints
 * none goes on at the bound): never the game screen's, whose end would stand in for a painted frame and whose wait
 * table would carry the curtain's settle. `settling` falls with the wait however it ends (a superseded transition's
 * settle leaves the next one's alone).
 */
async function settleThenReveal(): Promise<void> {
  settling = true;
  const at = epoch;
  try {
    await whenPainted(2, SETTLE_BOUND_MS, transitionScope());
  } finally {
    if (at === epoch) {
      settling = false;
    }
  }
  if (at !== epoch || !readyNow()) {
    return; // the releasing hold will re-trigger maybeReveal
  }
  startReveal();
}

function startReveal(): void {
  // The Electron overlay (when present) drops FIRST: beneath it stands this
  // page's own curtain — pixel-identical (same wall-clock orbit phase, same
  // copy source) — which then plays the ordinary reveal dissolve. The swap
  // itself is therefore invisible; the overlay needs no fade of its own.
  hideCurtainOverlay();
  loadingScreenState.phase = 'revealing';
  const cbs = revealedCallbacks;
  revealedCallbacks = [];
  for (const cb of cbs) {
    try {
      cb();
    } catch (e) {
      console.warn('[scene-transition] onSceneRevealed callback failed', e);
    }
  }
  schedule(curtainMs(REVEAL_MS), 'the reveal dissolve of the curtain', () => endLoading());
}

/** Tear the curtain down (also the terminal step of a finished reveal). */
export function endLoading(): void {
  resetMachine();
  loadingScreenState.active = false;
  loadingScreenState.phase = 'idle';
  loadingScreenState.error = '';
  loadingScreenState.context = undefined;
  loadingScreenState.textShown = false;
  loadingScreenState.longWait = false;
}

export function failLoading(message: string): void {
  // The error is actionable UI — it lives in THIS page's curtain, so the
  // opaque overlay above (if any) must let go at once.
  hideCurtainOverlay();
  resetMachine();
  navPending = false;
  loadingScreenState.active = true;
  loadingScreenState.phase = 'covering';
  loadingScreenState.error = message;
  // The error is information the player must read — no appear delay.
  loadingScreenState.textShown = true;
}

/**
 * One-shot «the destination is being revealed» subscription — for surfaces
 * whose own opening cinematic must start AT the reveal, not under the
 * curtain (the campaign map's creation reveal). Called immediately when no
 * transition is in flight.
 */
export function onSceneRevealed(cb: () => void): void {
  if (!loadingScreenState.active || loadingScreenState.phase === 'revealing') {
    cb();
    return;
  }
  revealedCallbacks.push(cb);
}

/**
 * The ONE gameplay-input gate of a transition: while the curtain owns the
 * frame, console intents are swallowed centrally (consoleRouter) so a
 * buffered press can never drive the invisible scene underneath. The
 * curtain's own retry / fullscreen buttons ride the DOM focus engine
 * (scope `loadingScreen`) and are not affected.
 */
export function sceneTransitionInputLocked(): boolean {
  return loadingScreenState.active && loadingScreenState.error === '';
}

export function clearFullscreenLost(): void {
  loadingScreenState.fullscreenLost = false;
}

/**
 * Remove the STATIC pre-Vue curtain (src/client/index.html `#boot-curtain`) —
 * the node that covers the reload→mount gap so a transition never blinks
 * through dark frames. Called by the mounted Vue curtain once ITS first
 * frame has painted (the two are pixel-identical, so the swap is invisible),
 * and by App as the belt when no curtain turned out to be needed. Idempotent.
 */
export function dismissStaticBootCurtain(): void {
  if (typeof document === 'undefined') {
    return;
  }
  document.getElementById('boot-curtain')?.remove();
  document.documentElement.classList.remove('tm-boot-cover');
}

// ── The game-boundary navigation ───────────────────────────────────────────

/**
 * Curtain up → typed context + press timestamp handed to the next page →
 * hard navigate (the deliberate reload). The double-rAF guarantees the
 * curtain actually PAINTS before the browser tears the page down. A repeat
 * command while one navigation is departing is ignored deterministically: `false`.
 *
 * AND ONLY FOR SOMEWHERE (`session/pageServed.ts`): with no network the browser's own error page would stand in the game's place, and a
 * gamepad has no way back from it. The curtain stands, and says why, until the server answers. EVERY replacing of the page goes by this road
 * (`pageLeavesByOneRoad.spec`).
 */
export function navigateWithCurtain(url: string, stage: LoadingStage = 'expedition', context?: TransitionContext): boolean {
  if (navPending) {
    return false;
  }
  navPending = true;
  const t0 = Date.now();
  beginLoading(stage, context, t0);
  try {
    sessionStorage.setItem(BOOT_FLAG, JSON.stringify({stage, context: loadingScreenState.context, t0}));
    // The restore handoff is BROWSER-ONLY by design: the native shell's
    // window fullscreen survives the reload, so flagging it there only
    // produced a phantom «restore fullscreen» plate on every transition
    // (DOM fullscreen state never survives a navigation BY SPEC).
    if (!supportsNativeFullscreen() &&
        typeof document !== 'undefined' && document.fullscreenElement !== null) {
      sessionStorage.setItem(FS_FLAG, '1');
    }
  } catch {
    // sessionStorage unavailable — the next page just boots without the handoff.
  }
  // One painted frame under the curtain, then go — BOUNDED: a window that does not paint still navigates (the bare
  // double frame never came there, and the curtain stood over a page that never left).
  const mine = epoch;
  const served = () => untilPageServed(url, () => epoch === mine, (on) => {
    loadingScreenState.unserved = on;
    if (on) {
      // (The words stand in THIS page's curtain: the overlay of the app, above it, lets go.)
      hideCurtainOverlay();
      loadingScreenState.textShown = true;
    }
  });
  const navigate = () => void whenPainted(2, 400, consoleAppScope()).then(served).then((go) => {
    if (!go) {
      return;
    }
    // (The page's own address again is a RELOAD, said as one: assigned, an address that carries a `#` only scrolls.)
    if (url === window.location.href) {
      window.location.reload();
    } else {
      window.location.assign(url);
    }
  });
  // ELECTRON: raise the persistent overlay curtain (its own renderer process —
  // its animation cannot freeze while THIS document tears down and the next
  // one parses). This page's own curtain is already up beneath it, so a late
  // overlay frame can never expose a gap; the wait for the «painted» ack is
  // bounded and best-effort.
  if (curtainOverlayAvailable()) {
    const shown = showCurtainOverlay(buildOverlayPayload(t0));
    void raceCeiling({id: 'curtain:overlay-shown', owner: 'loadingScreen', what: 'the overlay curtain shown before the navigation', maxMs: OVERLAY_SHOW_MAX_MS}, shown).then(navigate, navigate);
  } else {
    navigate();
  }
  return true;
}

/**
 * THE PAGE IS ON ITS WAY OUT: asked to be replaced, and standing under its curtain until the next one is served, or under the curtain that says the
 * next one never came. Nobody judges its screen any more.
 */
export function pageLeaves(): boolean {
  return navPending || curtainAsks();
}

/** THE CURTAIN HAS FAILED AND ASKS THE PLAYER («Error · Retry»): its button is all there is to press, whatever still stands under it. */
export function curtainAsks(): boolean {
  return loadingScreenState.active && loadingScreenState.error !== '';
}

/** This very page, anew. */
export function reloadWithCurtain(stage: LoadingStage = 'sync'): boolean {
  return navigateWithCurtain(window.location.href, stage);
}

/** The full render recipe of the overlay curtain — everything it needs to be
 *  pixel-identical to the in-page curtains on BOTH sides of the boundary. */
function buildOverlayPayload(t0: number): CurtainOverlayPayload {
  const ctx = loadingScreenState.context;
  const title = curtainTitleParts(ctx);
  return {
    t0,
    profile: consoleLayoutState.profile,
    uiScale: consoleLayoutState.uiScale,
    orbitMs: ORBIT_MS,
    pulseMs: motionMs(PULSE_MS),
    textAppearAtMs: t0 + curtainMs(TEXT_APPEAR_MS),
    longWaitAtMs: t0 + LONG_WAIT_MS,
    kicker: translateText(curtainKickerKey(ctx)),
    title: title === undefined ? '' : translateTextWithParams(title.key, title.params),
    status: translateText(curtainStatusKey(ctx, false)),
    statusLong: translateText(curtainStatusKey(ctx, true)),
  };
}

export type BootFlags = {
  stage: LoadingStage;
  context?: TransitionContext;
  t0?: number;
};

/**
 * Read + CLEAR the boot handoff (called once from App.mounted, before the
 * first route resolution). Returns the flags to open the curtain with, or
 * undefined when this is a plain page load.
 */
export function consumeBootFlags(): BootFlags | undefined {
  try {
    const raw = sessionStorage.getItem(BOOT_FLAG);
    const fs = sessionStorage.getItem(FS_FLAG);
    sessionStorage.removeItem(BOOT_FLAG);
    sessionStorage.removeItem(FS_FLAG);
    // Belt to the writer-side gate above: inside the native shell the window
    // fullscreen is intact — never raise the restore prompt there.
    if (fs === '1' && !supportsNativeFullscreen() &&
        typeof document !== 'undefined' && document.fullscreenElement === null) {
      loadingScreenState.fullscreenLost = true;
    }
    if (raw === null) {
      return undefined;
    }
    if (raw.startsWith('{')) {
      const parsed = JSON.parse(raw) as BootFlags;
      return {stage: parsed.stage ?? 'sync', context: parsed.context, t0: parsed.t0};
    }
    // A legacy plain-string flag from a pre-rework page (mixed-version edge).
    return {stage: raw as LoadingStage};
  } catch {
    return undefined;
  }
}

// ── The ONE exit funnel ────────────────────────────────────────────────────

let exitTarget: {url: string; stage: LoadingStage; context: TransitionContext} | undefined;

/**
 * The in-game shell registers where «выйти из партии» actually leads: the
 * main menu for an ordinary game, the campaign map for a campaign mission.
 * Every exit door (system menu, corner button) goes through `exitGameToMenu`
 * so the destination can never diverge between doors.
 */
export function registerGameExitTarget(url: string, context: TransitionContext, stage: LoadingStage = 'interface'): void {
  exitTarget = {url, stage, context};
}

export function clearGameExitTarget(): void {
  exitTarget = undefined;
}

export function exitGameToMenu(): void {
  const t = exitTarget ?? {url: '/', stage: 'interface' as LoadingStage, context: {kind: 'main-menu' as TransitionContextKind}};
  navigateWithCurtain(t.url, t.stage, t.context);
}

/** TEST ONLY — full reset of the module state between specs. */
export function resetSceneTransitionForTest(): void {
  resetMachine();
  navPending = false;
  exitTarget = undefined;
  loadingScreenState.active = false;
  loadingScreenState.phase = 'idle';
  loadingScreenState.error = '';
  loadingScreenState.fullscreenLost = false;
  loadingScreenState.context = undefined;
  loadingScreenState.textShown = false;
  loadingScreenState.longWait = false;
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// The exit funnel must not outlive the game it points from
sessionState('game-exit-target', clearGameExitTarget, 10);
