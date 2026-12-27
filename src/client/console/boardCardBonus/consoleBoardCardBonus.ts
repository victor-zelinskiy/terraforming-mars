/*
 * CONSOLE BOARD CARD-BONUS — the controller + gates of the "card-bonus
 * cover lifts off its source and flips into the received cards" cinematic
 * (console-native only). ONE premium language for two sources:
 *
 *  board-cell  — the player places a tile on a cell printed with a card
 *      bonus. The shell ARMs at SUBMIT time (`armBoardCardBonus`), so the
 *      cover separates BEFORE the tile covers it; the arriving reveal
 *      (source `tile`) is claimed.
 *  venus-scale — the Venus scale crosses 8% (the "draw a card" reward).
 *      There is no tile race, so the layer SELF-ARMs reactively when the
 *      reveal (source `globalParameter`/venus) arrives, lifting the cover
 *      off the 8% marker.
 *
 * Either way: the commit is NOT delayed — the reveal batch is STAGED (the
 * overlay mounts veiled + held), the cover travels into the reveal space,
 * flips into the real received cards, and only the handoff makes the static
 * cards visible/interactive. A single card hands over to the fullscreen
 * viewer (the existing zoom FLIP physically lifts it from the scene).
 *
 * Module-level reactive (survives remounts, one scene at a time — mirrors
 * consoleTradeFleet / consoleHydroMarker). The DESKTOP path is untouched:
 * the layer is console-only, so nothing arms there, and every read gate
 * degrades to a no-op while `active` is false.
 */

import {reactive} from 'vue';
import {CardDrawRevealSource} from '@/common/models/CardDrawRevealModel';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {createFlowRun} from '@/client/console/session/flowRun';
import {sessionState} from '@/client/console/session/consoleSession';
import {onPressUnlanded} from '@/client/console/transport/pressUnwind';
import {CardSceneEnd, endBatchScene, resetBatchSceneRecord} from '@/client/console/cardScene/batchSceneRecord';
import {workspaceFrameRenders, workspaceSceneOnStage} from '@/client/console/consoleWorkspaceStack';
import {pageNow} from '@/client/console/kernel/flowClock';

/**
 * WHERE the lifting cover comes from. `board-cell` carries the placed
 * space's id (its `.board-space-bonus--card` icon is the anchor); the
 * `venus-scale` marker is a fixed anchor (`[data-arc-marker="venus-8"]`);
 * `colony-cell` carries the built colony + slot (the build slot's benefit
 * glyph is the anchor — the Pluto DRAW_CARDS build bonus); `board-tile`
 * carries a NEIGHBOURING tile that paid a card draw (the Ares adjacency
 * bonus — Restricted Area:ares) — the cover rises out of the tile itself
 * (no printed icon exists there), anchored on its hex.
 */
export type BonusCoverSource =
  | {kind: 'board-cell', spaceId: string}
  | {kind: 'board-tile', spaceId: string}
  /**
   * A SCALE's printed card (`parameter`, default Venus): the Venus 8 % marker, or Amazonis Planitia's oxygen 7 % — the
   * cover lifts off that scale's own `[data-arc-marker="<scale>-<step>"]` pictogram.
   */
  | {kind: 'venus-scale', parameter?: 'venus' | 'oxygen'}
  | {kind: 'colony-cell', colonyName: string, slotIndex: number}
  /**
   * The Parliament's Agenda track (Turmoil Redux): a card step the viewer's
   * marker reached — the cover lifts off the step's card glyph. `landed` is
   * the WALK's own arm (`agendaWalkDirector.deliverAgendaStepReward`, at the
   * marker's LOCK on that step — TR37's card step in the middle of a walk):
   * the marker IS on the step, the cover lifts at once. A scene the reveal
   * self-arms (the sitting's and the quest's one-step walks, a reload) has no
   * such signal and waits for the track to settle.
   */
  | {kind: 'agenda-step', step: number, landed?: true};

/** The reveal source an `agenda-step` scene claims (the Agenda track's card reward). */
export function isAgendaReveal(source: CardDrawRevealSource | undefined): boolean {
  return source?.type === 'agenda';
}

/**
 * Does THIS agenda-step cover have to wait for «the track has settled»
 * before it lifts? Only a scene without the walk's own signal: armed at the
 * marker's lock (`landed`), the cover lifts off a step the marker already
 * stands on — waiting for the END of the whole walk there is exactly the
 * «honestly late» TR04 left open. Pure; guarded by the layer's spec.
 */
export function agendaCoverWaitsForSettle(source: BonusCoverSource): boolean {
  return source.kind === 'agenda-step' && source.landed !== true;
}

/**
 * The Parliament's Agenda track is ON SCREEN (the workspace open, not handed
 * over to a nested scene) — the one place an `agenda` reveal lifts its cover
 * off the step the marker reached. Read by the cover scene AND the deck-draw
 * verdict, so the two can never disagree about who presents the card.
 */
export function agendaTrackOnScreen(): boolean {
  // THE FRAME FIRST, AND REACTIVE (CI's Autopilot, games 192011 · 193019 · 205003 — `card-scene:board-card-bonus-
  // no-stable-rect` in three of four whole passes): «on screen» was the section's PRESENCE in the document, and a
  // Parliament the player had just folded away («Свернуть», `collapseWorkspaceStack`) is still in the document for its
  // whole leave. A card reward arriving in that leave armed its cover off a step that was leaving the screen; the cover
  // probed a rect that never stood, gave up, and the batch was shown without its scene. The stack knows the moment
  // the frame goes — parked, aside for the board, the task set aside — and a cache reading this re-reads on that edge.
  return workspaceSceneOnStage('parliament') && workspaceFrameRenders('parliament') &&
    typeof document !== 'undefined' && document.querySelector('.con-parl:not(.con-parl--handed-over) [data-parl-agenda]') !== null;
}

/** The reveal source a `venus-scale` scene claims — a SCALE's printed card (the Venus 8 %; Amazonis Planitia's oxygen 7 %). */
export function isVenusScaleReveal(source: CardDrawRevealSource | undefined): boolean {
  return source?.type === 'globalParameter' && (source.parameter === 'venus' || source.parameter === 'oxygen');
}

/** Does a reveal batch belong to a scene armed from `sceneSource`? */
export function revealMatchesSource(
  revealSource: CardDrawRevealSource | undefined,
  sceneSource: BonusCoverSource,
): boolean {
  if (sceneSource.kind === 'board-cell') {
    // A modern reveal names its paying cell — an armed cell claims ONLY its
    // own draw, so an adjacency draw in the same response is never grabbed.
    // A legacy source without `spaceId` keeps the old blanket match.
    return revealSource?.type === 'tile' &&
      (revealSource.spaceId === undefined || revealSource.spaceId === sceneSource.spaceId);
  }
  if (sceneSource.kind === 'board-tile') {
    return revealSource?.type === 'tile' && revealSource.spaceId === sceneSource.spaceId;
  }
  if (sceneSource.kind === 'colony-cell') {
    return revealSource?.type === 'colony' && revealSource.colonyName === sceneSource.colonyName;
  }
  if (sceneSource.kind === 'agenda-step') {
    // …the batch of THIS step (a walk's two card steps are two batches); a legacy source without `step` matches any.
    return revealSource?.type === 'agenda' && (revealSource.step === undefined || revealSource.step === sceneSource.step);
  }
  return isVenusScaleReveal(revealSource);
}

/**
 * Will the ACTIVE board-card-bonus scene claim this reveal? The deck-draw
 * cinematic consults this so it never ALSO grabs a reveal the cover-lift owns
 * (a colony BUILD card bonus lifts off the colony cell — NOT off the deck). A
 * colony reveal with no such scene (a Pluto TRADE bonus) stays the deck-draw's.
 */
export function boardCardBonusClaimsReveal(source: CardDrawRevealSource | undefined): boolean {
  return boardCardBonusState.active && revealMatchesSource(source, boardCardBonusState.source);
}

export type BoardCardBonusPhase =
  | 'idle'
  /** The cover separates from the cell (client-armed at submit). */
  | 'lift'
  /** Hovering above the cell — the honest pending pose (server thinking). */
  | 'hover'
  /** The covers travel toward the reveal space (multi: the packed leg). */
  | 'gather'
  /** Multi: the covers fan into their exact reveal slots, flipping. */
  | 'fan'
  /** The reveal frame/backdrop materializes AROUND the landed cards. */
  | 'frame'
  /** Proxy → real card crossfade (static cards become visible). */
  | 'handoff'
  | 'done';

/**
 * Abort flavours (the visual is the layer's; the mode names the honest
 * story): `return` — nothing happened, the cover flies back onto its cell;
 * `absorb` — the tile IS placed but no cards came (deck empty / stale arm),
 * the cover sinks into the fresh tile; `instant` — teardown (errors,
 * unmount): a short fade, no theatrics.
 */
export type BoardCardBonusAbortMode = 'return' | 'absorb' | 'instant';

export type BoardCardBonusHandle = {
  /** Kill the live timelines + play the abort visual + restore the board icon. */
  abort: (mode: BoardCardBonusAbortMode) => void,
};

export const boardCardBonusState = reactive({
  active: false,
  phase: 'idle' as BoardCardBonusPhase,
  /** WHERE the cover lifts from (the placed cell, or the Venus 8% marker). */
  source: {kind: 'board-cell', spaceId: ''} as BonusCoverSource,
  /** Bumped per arm — the layer (re-)starts its scene on this. */
  nonce: 0,
  /**
   * The claimed reveal batch (drawnCardsState event id). KEPT after the
   * scene ends — the overlay's `bonus-mode` (which suppresses the stock
   * deal-in entrance for THIS batch) must persist for the batch's whole
   * on-screen life, else removing it would replay the entrance animation.
   * Cleared on the next arm / abort / reset.
   */
  stagedEventId: undefined as number | undefined,
  stagedCount: 0,
  /**
   * SINGLE-card: flips true when the cover has arrived at the presentation
   * point — the reveal overlay's fullscreen auto-open is HELD until then,
   * and opens with a PHYSICAL origin resolving to the cover proxy (the
   * existing zoom FLIP lifts the real card out of the scene).
   */
  zoomEntryReady: false,
});

let handle: BoardCardBonusHandle | undefined;
let zoomOriginResolver: (() => HTMLElement | null) | undefined;
/** The abort of a scene whose game screen left: nothing is decided about its batch (`CardSceneEnd` `left`). */
const SCREEN_LEFT = 'the game screen left';
/**
 * THE SCENE'S RUN (architecture v2 — PLAN §10 · C4): `scene:board-card-bonus#n` in the session, from the arm to the
 * scene's end (clean, aborted, reset). It owns the arm's safety — taken back when the scene ends, on every path — and
 * when the game screen leaves under it the scene is aborted (`orphaned`). The HOLD stays derived from `active`.
 */
const run = createFlowRun('board-card-bonus', {
  // THE FLAG IS THE RUN'S LIFE (`flowRun.ts`) — written nowhere else: it falls with the run, on every path.
  flag: (up) => {
    boardCardBonusState.active = up;
  },
  orphaned: () => abortBoardCardBonus('instant', SCREEN_LEFT),
});

/**
 * The whole-scene safety backstop: arm → the server must stage a reveal
 * and the scene must finish well inside this window; a stall (lost
 * response, stuck timeline) can never gate input forever.
 */
const ARM_SAFETY_MS = 15_000;

/** The input gate — the shell blocks pad input + commands while true. */
/**
 * The scene is still ON THE FIELD: a cover lifted off a placed BOARD CELL
 * is hovering over it or travelling away from it. Once the covers fan into
 * the reveal space ('fan'/'frame'/'handoff') the story belongs to the
 * overlay, not the board. Planet Focus uses this to keep the enlarged
 * stage up exactly as long as the field is performing.
 */
export function isBoardCardBonusFieldPhase(): boolean {
  return boardCardBonusState.active &&
    (boardCardBonusState.source.kind === 'board-cell' ||
     boardCardBonusState.source.kind === 'board-tile') &&
    (boardCardBonusState.phase === 'lift' ||
     boardCardBonusState.phase === 'hover' ||
     boardCardBonusState.phase === 'gather');
}

export function isBoardCardBonusActive(): boolean {
  return boardCardBonusState.active;
}

// While the cover lifts / travels / flips, notifications queue behind the
// scene. 'notification-only': the scene STAGES the reveal overlay (a mandatory
// result surface) around its landed cards — a blocking hold would withhold the
// very surface the scene assembles into.
// THE CEILING ENDS THE WEDGE, NOT JUST THE COUNT: a scene its own arm safety
// did not end runs the scene's teardown abort — the staging cleared so the
// reveal unveils its cards, the board icon restored, the input gate open.
registerAnimationHoldSupplier('board-card-bonus', isBoardCardBonusActive, {
  scope: 'notification-only',
  diagnose: () => ({phase: boardCardBonusState.phase, source: boardCardBonusState.source,
    staged: boardCardBonusState.stagedEventId, zoomEntryReady: boardCardBonusState.zoomEntryReady}),
  expire: () => {
    if (!boardCardBonusState.active) {
      return;
    }
    console.warn('[consoleBoardCardBonus] board card-bonus scene: outlived its ceiling — ended');
    // (Whatever the recovery throws, the run is over with it: the flag falls in the `finally`.)
    try {
      abortBoardCardBonus('instant', 'hold-ceiling');
    } finally {
      run.end({how: 'expired', bound: 'its hold outlived the ceiling'});
    }
  },
});

/** The layer registers its live-scene handle (idempotent re-register). */
export function registerBoardCardBonusHandle(h: BoardCardBonusHandle | undefined): void {
  handle = h;
}

/** The layer registers the cover-proxy element for the zoom FLIP origin. */
export function registerBonusZoomOrigin(fn: (() => HTMLElement | null) | undefined): void {
  zoomOriginResolver = fn;
}

/** The single-card fullscreen's physical origin (the cover proxy). */
export function bonusZoomOriginEl(): HTMLElement | null {
  return zoomOriginResolver?.() ?? null;
}

/**
 * ARM the scene — called by the shell RIGHT BEFORE submitting a placement
 * (board-cell), or by the layer when a Venus-scale reveal arrives
 * (venus-scale). Synchronous `active` so the input gate closes at once (no
 * double confirm). One scene at a time.
 */
export function armBoardCardBonus(source: BonusCoverSource, by: 'press' | 'answer' | 'scene' = 'scene'): void {
  if (boardCardBonusState.active || (by === 'press' && !pressArm.mayArm())) {
    return; // (…nor for a press while another is on its way: the funnel refuses it)
  }
  // A new scene supersedes the previous batch's staging memory.
  boardCardBonusState.stagedEventId = undefined;
  boardCardBonusState.stagedCount = 0;
  boardCardBonusState.zoomEntryReady = false;
  boardCardBonusState.source = source;
  boardCardBonusState.phase = 'lift';
  // (The run begins where the scene goes live — its flag with it.)
  run.begin(source.kind);
  boardCardBonusState.nonce++;
  if (by === 'press') {
    pressArm.raise(); // (for THIS press — pressUnwind.ts; a scene of its own is nobody's press)
  } else if (by === 'answer') {
    pressArm.raiseForAnswer();
  } else {
    pressArm.disown();
  }
  run.after(ARM_SAFETY_MS, 'the arm\'s safety (no reveal was staged, or the scene never finished)', () => abortBoardCardBonus('instant', 'arm-safety'));
}

/** Phase transitions only apply to a LIVE scene (zombie-safe). */
export function setBoardCardBonusPhase(phase: BoardCardBonusPhase): void {
  if (boardCardBonusState.active) {
    boardCardBonusState.phase = phase;
  }
}

/**
 * CLAIM the arrived tile-bonus reveal batch for the scene. Exactly once,
 * and only while the cover is still at the cell (lift/hover) — a batch
 * arriving mid-transfer (impossible in practice) falls through to the
 * standard instant reveal instead of corrupting a running scene.
 */
export function stageBoardCardBonusReveal(eventId: number, cardCount: number): boolean {
  if (!boardCardBonusState.active || boardCardBonusState.stagedEventId !== undefined) {
    return false;
  }
  if (boardCardBonusState.phase !== 'lift' && boardCardBonusState.phase !== 'hover') {
    return false;
  }
  boardCardBonusState.stagedEventId = eventId;
  boardCardBonusState.stagedCount = Math.max(1, cardCount);
  return true;
}

/** Is THIS reveal batch the scene's staged one (drives the overlay classes)? */
export function isBonusRevealStaged(eventId: number | undefined): boolean {
  return eventId !== undefined && boardCardBonusState.stagedEventId === eventId;
}

/**
 * SINGLE-card: the reveal overlay HOLDS its fullscreen auto-open while the
 * cover is still travelling; the flag drops the moment the cover stands at
 * the presentation point (or the scene aborts — never a stranded reveal).
 */
export function bonusHoldingSingleZoom(eventId: number | undefined): boolean {
  return boardCardBonusState.active && isBonusRevealStaged(eventId) &&
    boardCardBonusState.stagedCount === 1 && !boardCardBonusState.zoomEntryReady;
}

/** The cover stands ready — release the held fullscreen auto-open. */
export function markBonusZoomEntryReady(): void {
  if (boardCardBonusState.active) {
    boardCardBonusState.zoomEntryReady = true;
  }
}

/**
 * The scene is over with its cards on screen. `stagedEventId` is deliberately KEPT (see its doc) so the overlay's
 * bonus-mode persists for the batch's on-screen life. `end` — `played`, or `given-up` for a scene that had to show
 * its batch without its flight (the layer's honest degrade).
 */
export function endBoardCardBonus(end: CardSceneEnd = {kind: 'played'}): void {
  if (!boardCardBonusState.active) {
    return;
  }
  endBatchScene('board-card-bonus', boardCardBonusState.stagedEventId, end, () => run.end());
  boardCardBonusState.phase = 'done';
  handle = undefined;
  zoomOriginResolver = undefined;
}

/**
 * ABORT — recall the scene (submit error, no reveal arrived, teardown).
 * Clears the staging so the reveal overlay (if any) instantly unveils and
 * releases its cards — an abort can never leave the UI invisible — and
 * releases a held single-card auto-open the same way.
 */
/** The last scene's end, for a diagnostic (`window.__conReady().cardBonus`): why a cover never lifted is a named reason, never a guess. */
let lastAbort: {source: BonusCoverSource; mode: BoardCardBonusAbortMode; why: string; at: number} | undefined;

export function boardCardBonusDiag(): {active: boolean; phase: BoardCardBonusPhase; source: BonusCoverSource; stagedEventId?: number; zoomEntryReady: boolean; lastAbort?: typeof lastAbort} {
  return {
    active: boardCardBonusState.active,
    phase: boardCardBonusState.phase,
    source: boardCardBonusState.source,
    stagedEventId: boardCardBonusState.stagedEventId,
    zoomEntryReady: boardCardBonusState.zoomEntryReady,
    ...(lastAbort === undefined ? {} : {lastAbort}),
  };
}

export function abortBoardCardBonus(mode: BoardCardBonusAbortMode = 'instant', why = 'aborted'): void {
  if (!boardCardBonusState.active) {
    return;
  }
  lastAbort = {source: boardCardBonusState.source, mode, why, at: pageNow()};
  // (The outcome is written before the run ends and before the staging that names the batch is cleared.)
  endBatchScene('board-card-bonus', boardCardBonusState.stagedEventId, why === SCREEN_LEFT ? {kind: 'left'} : {kind: 'given-up', why},
    () => run.end({how: 'cancelled', reason: `aborted (${why})`}));
  const h = handle;
  handle = undefined;
  zoomOriginResolver = undefined;
  boardCardBonusState.phase = 'idle';
  boardCardBonusState.stagedEventId = undefined;
  boardCardBonusState.stagedCount = 0;
  boardCardBonusState.zoomEntryReady = true;
  h?.abort(mode);
}

/** Full reset (tests / game-switch boundary). */
export function resetBoardCardBonus(): void {
  run.end({how: 'cancelled', reason: 'reset'});
  handle = undefined;
  zoomOriginResolver = undefined;
  boardCardBonusState.phase = 'idle';
  boardCardBonusState.source = {kind: 'board-cell', spaceId: ''};
  boardCardBonusState.stagedEventId = undefined;
  boardCardBonusState.stagedCount = 0;
  boardCardBonusState.zoomEntryReady = false;
  resetBatchSceneRecord();
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// Recall any in-flight bonus cover (zombie-safe)
sessionState('board-card-bonus', () => abortBoardCardBonus('instant', SCREEN_LEFT), 530);

// A PRESS THAT DID NOT LAND (refused, lost): what this module armed for it unwinds — declared here, run by the
// transport's ordered pass (architecture v2 — PLAN §5 · L1; the number is its place — `unwindUnlandedPress`).
const pressArm = onPressUnlanded('board-card-bonus', () => abortBoardCardBonus('return'), 50);
