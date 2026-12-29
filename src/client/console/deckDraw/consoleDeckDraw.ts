/*
 * CONSOLE DECK-DRAW — the controller + gates of the "cards physically come
 * off the top-bar project deck" cinematic (console-native only).
 *
 * It composes the two mechanisms this fork already trusts, and invents
 * neither:
 *
 *  · Like the BOARD CARD-BONUS scene, the state commit is NOT delayed. The
 *    reveal batch is STAGED — the overlay mounts veiled so its slots are
 *    measurable, the flying proxies land in them, and only the handoff makes
 *    the real cards visible. So the server is never waiting on the animation.
 *  · Like the TILE-PLACEMENT hold, the reveal overlay does not even MOUNT
 *    while the cards are still coming off the deck (`deckDrawHolds()` feeds
 *    ConsoleShell.consoleRevealMode). The player watches the board, the deck
 *    and the hold zone — the modal only assembles once the search is over.
 *
 * The scene SELF-ARMS reactively from the arriving reveal (like the Venus
 * card-bonus path): a draw has no single client submit point to arm from
 * (it can be a prelude, a card action, a colony bonus, a poll from another
 * player's turn), so the arriving batch IS the trigger.
 *
 * WHAT IT NEVER DOES: decide the order. `CardDrawRevealModel.sequence` is the
 * server's own record of the search; the scene replays it verbatim.
 *
 * Module-level reactive (survives remounts, one scene at a time — mirrors
 * consoleBoardCardBonus / consoleTradeFleet). The DESKTOP path is untouched:
 * the layer is console-only, so nothing arms there, and every read gate
 * degrades to a no-op while `active` is false.
 */

import {reactive} from 'vue';
import {CardDrawRevealSource} from '@/common/models/CardDrawRevealModel';
import {CardName} from '@/common/cards/CardName';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {holdDeckDisplay, releaseDeckDisplay, releaseDeckSeed, seedDeckDisplay} from '@/client/console/consoleDeckDisplay';
import type {PlayerViewModel} from '@/common/models/PlayerModel';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {createFlowRun} from '@/client/console/session/flowRun';
import {batchHadItsScene, CardSceneEnd, endBatchScene, resetBatchSceneRecord} from '@/client/console/cardScene/batchSceneRecord';
import {currentRevealEvent} from '@/client/components/drawnCards/drawnCardsState';
import {markWorkspaceOutcomeArrivalDone, workspaceClaimOwnsArrival, workspaceClaimsRevealBatch, workspaceOutcomeArrivalFlown} from '@/client/console/consoleWorkspaceOutcome';

export type DeckDrawPhase =
  | 'idle'
  /** Cards are peeling off the deck and being routed. The reveal is WITHHELD. */
  | 'search'
  /** The search is over; the found cards stand in the hold zone (hero beat). */
  | 'settle'
  /** The reveal is staged (veiled); the held cards fly into its real slots. */
  | 'assemble'
  /** The frame materializes AROUND the landed cards. */
  | 'frame'
  /** Proxy → real card crossfade. */
  | 'handoff'
  | 'done';

/**
 * A reveal batch is OURS when the cards come off the project deck. A tile /
 * Venus-scale bonus is the board card-bonus scene's (the cover lifts off the
 * cell or the marker, not off the deck) — the two can never both claim one
 * batch.
 */
export function isDeckDrawSource(source: CardDrawRevealSource | undefined): boolean {
  return source === undefined || (source.type !== 'tile' && source.type !== 'globalParameter');
}

export type DeckDrawHandle = {
  /** Kill the live timelines, drop the proxies, release every gate. */
  abort: () => void,
};

export const deckDrawState = reactive({
  active: false,
  /**
   * A DISCARD STREAM is in flight (PL-261 — the layer deals a workspace's rejects onto the pile): from the request to
   * the LAST toss's landing. A reveal pulls the pile up to the server's count only once no stream is landing cards
   * (PL-280: in reduced motion the find stood before the stream's tosses touched down — the reveal set the count to
   * 2, then the two landings ticked it to 4).
   */
  streaming: false,
  phase: 'idle' as DeckDrawPhase,
  /** Bumped per arm — the layer (re-)starts its scene on this. */
  nonce: 0,
  /**
   * The claimed reveal batch id. KEPT after the scene ends — the overlay's
   * staged-entrance mode (which suppresses the stock deal-in for THIS batch)
   * must persist for the batch's whole on-screen life, else removing it would
   * replay the entrance. Cleared on the next arm / abort / reset.
   */
  stagedEventId: undefined as number | undefined,
  /**
   * THE SCENE IS PHYSICALLY DEALING — cards are coming off the deck RIGHT NOW.
   *
   * Deliberately NOT `active`: the batch is claimed at the response, but the
   * scene then WAITS for whatever earned this draw to finish telling its story
   * (`waitForStage`), and during that wait nothing has moved yet. This is the
   * moment the deck actually starts, and it is what a hosting workspace reads
   * to let its own stage go: the card-play landing tableau dissolves HERE, so
   * the room is free by the time the drawn cards need it.
   */
  dealing: false,
  /** True when the server sequence contains at least one discarded card. */
  hasDiscards: false,
  /** The deck size BEFORE this draw — what the counter shows until a card leaves. */
  preDrawSize: 0,
  /** Discarded cards that have physically landed in the tray so far. */
  trayCount: 0,
  /** Snapshot taken at arm — one scene stays internally consistent. */
  reducedMotion: false,
  /**
   * SINGLE-card batches: flips true when the card has arrived in the hold
   * zone. The reveal is HEADLESS there (the fullscreen viewer IS the reveal),
   * so its auto-open is held until then and opens with a PHYSICAL origin
   * resolving to our proxy — the viewer lifts the very card that flew, never
   * a fresh copy appearing over a dissolving one.
   */
  zoomEntryReady: false,
  /**
   * BATCHES SOMEBODY ELSE FLEW — remembered past that owner's own lifetime.
   *
   * Every «not ours» answer this scene gives is derived from a LIVE fact (a
   * claim, another scene's active flag), and a batch outlives all of them: the
   * reveal stays `currentRevealEvent()` until the player has taken every card,
   * and an embedded workspace deliberately drops its claim ONE TICK BEFORE
   * that (`result-detached` — the card lifts, the frame folds under it). In
   * that window a batch whose cards had already been dealt, landed and read
   * suddenly looked unowned, and this scene dealt it a SECOND time: the HUD
   * counter jumped back to the pre-draw number, a second «−1» chip fired and a
   * ghost card flew off the pile across the take that was already in flight.
   *
   * The two scenes that came before this one each hand-rolled the same memory
   * for the same reason (`isBonusRevealStaged`, `isColonyTradeRevealStaged`,
   * both documented «persisted past the scene's end»); this is that fact for
   * every owner, including the ones whose ownership is a claim rather than a
   * scene. An id is only ever ADDED, never revoked — ownership of a batch's
   * arrival is decided once and can only harden.
   *
   * Bounded: the game plays hundreds of batches and only the ones still on
   * screen can ever be asked about.
   */
  foreign: [] as Array<number>,
});

/** How many finished batches the «somebody else flew it» memory keeps. */
const FOREIGN_MEMORY = 8;

let handle: DeckDrawHandle | undefined;
let zoomOriginResolver: (() => HTMLElement | null) | undefined;
/**
 * THE SCENE'S RUN (architecture v2 — PLAN §10 · C4): `scene:deck-draw#n` in the session, from the arm to the scene's
 * end (clean, aborted, reset). It owns the scene's two safeties — the whole scene's, and the tighter one on the deal's
 * start — taken back when the scene ends, on every path; when the game screen leaves under it the scene is aborted
 * (`orphaned`). The HOLD stays derived from `active`.
 */
const run = createFlowRun('deck-draw', {
  // THE FLAG IS THE RUN'S LIFE (`flowRun.ts`) — written nowhere else: it falls with the run, on every path.
  flag: (up) => {
    deckDrawState.active = up;
  },
  orphaned: () => abortDeckDraw({kind: 'left'}),
});

/**
 * The whole-scene safety backstop. A stall (lost element, stuck timeline,
 * a backgrounded tab freezing rAF) can never withhold the reveal forever:
 * the abort releases every gate and the batch falls back to the stock modal.
 */
export const DECK_DRAW_SCENE_SAFETY_MS = 30_000;

/**
 * …AND A MUCH TIGHTER ONE ON THE PART THAT WITHHOLDS A SURFACE.
 *
 * `deckDrawHolds()` is true only in `search`/`settle`, i.e. from the arm until
 * the first card physically leaves the pile — and while it is true the reveal
 * overlay does not even MOUNT. The whole-scene safety is the wrong bound for
 * that window: a scene that stalls BEFORE it deals (a probe waiting on a frame
 * a quiet compositor never paints, an anchor that never lays out) hides a
 * mandatory surface for thirty seconds, which reads as a dead screen, not as a
 * cinematic. The deal either starts promptly or this scene has nothing to show.
 *
 * …AND THE WINDOW OPENS WHEN THE STAGE IS OURS, never at the claim (FLAKE ZERO Ф4,
 * class N). The deal first waits for the scene that EARNED it (the layer's stage
 * wait — `DECK_DRAW_STAGE_WAIT_MS`), and during that wait the earning scene IS on
 * screen: nothing is withheld from a dead one. Counted from the claim, these six
 * seconds ran out inside a hero scene a slow frame had stretched past them, and
 * the abort opened the reveal with no deck flight while the counter jumped. The
 * layer reports the stage (`markDeckDrawStageReady`) and this window starts there;
 * the claim arms only the «never happened» net — the stage wait's own ceiling plus
 * this window.
 */
const DEAL_START_SAFETY_MS = 6_000;

/**
 * HOW LONG THE DEAL WAITS FOR THE SCENE THAT EARNED IT — counted from that scene's
 * last PROGRESS (a phase it moved to), never from the claim: a hero scene still
 * landing, paying back and closing at the machine's pace is a story the deal
 * follows, never one it cuts in on. A scene that stops moving for this long is a
 * stuck neighbour, and the deal plays anyway.
 */
export const DECK_DRAW_STAGE_WAIT_MS = 9_000;
/**
 * …and the hard ceiling of that wait, from its start: a neighbour that keeps
 * «progressing» forever never withholds the reveal past it. Both are ceilings —
 * scaled UP with a slower motion, never down (`motionCeilingMs`).
 */
export const DECK_DRAW_STAGE_CEILING_MS = 15_000;

/**
 * THE SEED'S NET (PL-088): the apply-block seed is taken over by the flight
 * that deals the batch (`armDeckDraw` → `holdDeckDisplay`, the same value) or
 * dropped by a foreign verdict. A batch neither answers within this long
 * (a door the player has not opened yet) lets the counter fall to the
 * server's number — the pre-seed behaviour, honest and never stuck.
 * (A breath, as every figure kept for the player's time has: `parliamentController.SITTING_BREATH_MS`,
 * `cardReactionDirector.REACTION_ROWS_BREATH_MS`.)
 */
const SEED_SAFETY_MS = 10_000;
/** Which seed's net stands (a newer seed, or a reset, supersedes it). The seed precedes every scene, so its span is the
 *  SESSION's — and letting the counter fall is a RELEASE: it happens when the span has passed or the game screen has left. */
let seedSeq = 0;

/**
 * SEED the deck counter in the SAME SYNCHRONOUS BLOCK as the commit (the
 * transport's `seedRewardHolds` for the viewer's own submit, `App.update` for
 * a poll / WS frame): a NEW batch of cards off the project deck keeps them on
 * the counter until the flight deals them. Without it the HUD renders the
 * smaller count a beat before the scene arms its hold, and the counter flips
 * UP with a «+N» chip (PL-088). A first view seeds nothing (a reload never
 * replays a draw); a standing hold (a composer's own, armed at its submit) is
 * never replaced. A batch its workspace has ALREADY flown (the beat covers the
 * round-trip — the cards left the pile before the answer) seeds nothing: no
 * flight is left to let the number go, and the pile said «185» over the card
 * that stood drawn until the seed's own fifteen seconds.
 */
export function seedDeckDrawHold(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): void {
  if (before === undefined || after === undefined || before.id !== after.id) {
    return;
  }
  const known = new Set((before.cardDrawReveals ?? []).map((r) => r.id));
  let owed = 0;
  for (const r of after.cardDrawReveals ?? []) {
    if (!known.has(r.id) && isDeckDrawSource(r.source) && !(workspaceOutcomeArrivalFlown() && workspaceClaimOwnsArrival(r))) {
      owed += r.sequence?.length ?? r.cards.length;
    }
  }
  if (owed === 0 || !seedDeckDisplay(after.game.deckSize + owed)) {
    return;
  }
  const seq = ++seedSeq;
  void consoleSessionScope().sleep(SEED_SAFETY_MS).then(() => {
    if (seq === seedSeq) {
      releaseDeckSeed();
    }
  });
}

/** A foreign owner flies this batch: its cards leave the counter now (the seed only — never a flight's hold). */
export function releaseDeckDrawSeed(): void {
  releaseDeckSeed();
}

let cancelDealStartSafety: () => void = () => {};

function clearDealStartSafety(): void {
  cancelDealStartSafety();
  cancelDealStartSafety = () => {};
}

/** (Re-)arm the deal's start window — `ms` from now, on the scene's run. */
function armDealStartSafety(ms: number): void {
  clearDealStartSafety();
  cancelDealStartSafety = run.after(ms, 'the deal\'s start (the reveal is withheld until then)', () => {
    if (deckDrawState.active && !deckDrawState.dealing) {
      abortDeckDraw({kind: 'given-up', why: 'deal-never-started'});
    }
  });
}

/** The input gate — the shell blocks pad input + commands while true. */
export function isDeckDrawActive(): boolean {
  return deckDrawState.active;
}

// While cards physically come off the deck, notifications queue behind the
// scene. 'notification-only': the scene STAGES the reveal overlay (a mandatory
// result surface) around its landed cards — a blocking hold would withhold the
// very surface the scene assembles into. Surface coordination stays with the
// shell (`consoleRevealMode` reads `deckDrawHolds()`).
registerAnimationHoldSupplier('deck-draw', isDeckDrawActive, {
  scope: 'notification-only',
  // A scene standing past the ceiling takes its own safety's path (`abortDeckDraw`): the staging clears, the reveal
  // unveils its cards — still takeable — and the deck counter falls to the server's number.
  expire: () => {
    if (!deckDrawState.active) {
      return;
    }
    console.warn(`[deck-draw] scene for batch ${String(deckDrawState.stagedEventId)} (${deckDrawState.phase}): outlived its ceiling — ended`);
    // (Whatever the recovery throws, the run is over with it: the flag falls in the `finally`.)
    try {
      abortDeckDraw({kind: 'given-up', why: 'hold-ceiling'});
    } finally {
      run.end({how: 'expired', bound: 'its hold outlived the ceiling'});
    }
  },
});

/**
 * The reveal overlay must not MOUNT while cards are still coming off the deck
 * (ConsoleShell.consoleRevealMode reads this, exactly like tilePlacementHolds).
 * It releases at 'assemble', where the overlay mounts veiled so the director
 * can measure its slots.
 */
export function deckDrawHolds(): boolean {
  return deckDrawState.active &&
    (deckDrawState.phase === 'search' || deckDrawState.phase === 'settle');
}

/** The layer registers its live-scene handle (idempotent re-register). */
export function registerDeckDrawHandle(h: DeckDrawHandle | undefined): void {
  handle = h;
}

/** The layer registers the held card's proxy for the zoom FLIP origin. */
export function registerDeckDrawZoomOrigin(fn: (() => HTMLElement | null) | undefined): void {
  zoomOriginResolver = fn;
}

/** The single-card fullscreen's physical origin (the arrived proxy). */
export function deckDrawZoomOriginEl(): HTMLElement | null {
  return zoomOriginResolver?.() ?? null;
}

/**
 * SINGLE-card: the reveal overlay HOLDS its fullscreen auto-open while the
 * card is still travelling; the flag drops the moment it stands in the hold
 * zone (or the scene aborts — never a stranded reveal).
 */
export function deckDrawHoldingSingleZoom(eventId: number | undefined): boolean {
  return deckDrawState.active && isDeckDrawStaged(eventId) && !deckDrawState.zoomEntryReady;
}

/** The card stands ready — release the held fullscreen auto-open. */
export function markDeckDrawZoomReady(): void {
  if (deckDrawState.active) {
    deckDrawState.zoomEntryReady = true;
  }
}

/**
 * ARM — the layer calls this when a deck-sourced reveal batch arrives.
 * Synchronous `active` so the gates close in the same tick the batch lands
 * (no frame where the stock modal could flash). One scene at a time.
 */
export function armDeckDraw(eventId: number, opts: {hasDiscards: boolean, preDrawSize: number, reducedMotion: boolean}): boolean {
  if (deckDrawState.active) {
    return false;
  }
  // (The run begins where the scene goes live — its flag with it.)
  run.begin(`batch ${eventId}`);
  deckDrawState.phase = 'search';
  deckDrawState.dealing = false;
  deckDrawState.stagedEventId = eventId;
  deckDrawState.hasDiscards = opts.hasDiscards;
  deckDrawState.preDrawSize = opts.preDrawSize;
  deckDrawState.trayCount = 0;
  deckDrawState.reducedMotion = opts.reducedMotion;
  deckDrawState.zoomEntryReady = false;
  deckDrawState.nonce++;
  // The authoritative deckSize has ALREADY dropped (the server drew before it
  // answered). Hold the pre-draw number so the counter ticks down with the
  // cards physically leaving, then release to the server's truth at the end.
  holdDeckDisplay(opts.preDrawSize);
  run.after(DECK_DRAW_SCENE_SAFETY_MS, 'the scene\'s safety', () => abortDeckDraw({kind: 'given-up', why: 'scene-safety'}));
  // The deal's start window opens when the stage is ours (`markDeckDrawStageReady`); until then only the «never
  // happened» net stands — the stage wait's own ceiling plus the window.
  armDealStartSafety(motionCeilingMs(DECK_DRAW_STAGE_CEILING_MS) + DEAL_START_SAFETY_MS);
  return true;
}

/**
 * THE STAGE IS OURS — the scene that earned this draw has finished telling its story (or the layer's stage wait gave
 * up on it). The deal's start window (`DEAL_START_SAFETY_MS`) is counted from HERE.
 */
export function markDeckDrawStageReady(): void {
  if (deckDrawState.active && !deckDrawState.dealing) {
    armDealStartSafety(DEAL_START_SAFETY_MS);
  }
}

/** Phase transitions only apply to a LIVE scene (zombie-safe). */
export function setDeckDrawPhase(phase: DeckDrawPhase): void {
  if (deckDrawState.active) {
    deckDrawState.phase = phase;
  }
}

/**
 * THE DEAL HAS BEGUN — the scene stopped waiting for whoever earned this draw
 * and the first card is coming off the deck. The stage is the scene's from
 * here, which is what a hosting workspace needs to know to let its own go.
 */
export function markDeckDrawDealing(): void {
  if (deckDrawState.active) {
    deckDrawState.dealing = true;
    // Past the withholding window — the whole-scene safety guards the rest.
    clearDealStartSafety();
  }
}

/** Are cards physically coming off the deck right now? */
export function deckDrawDealing(): boolean {
  return deckDrawState.active && deckDrawState.dealing;
}

/** One card has physically left the deck — tick the held counter down. */
export function markDeckCardDrawn(remaining: number): void {
  if (deckDrawState.active) {
    holdDeckDisplay(remaining);
  }
}

/** One discarded card has landed in the tray (drives its count + thickness). */
export function markDeckDrawDiscarded(): void {
  if (deckDrawState.active) {
    deckDrawState.trayCount++;
  }
}

/** Is THIS reveal batch the scene's staged one (drives the overlay classes)? */
export function isDeckDrawStaged(eventId: number | undefined): boolean {
  return eventId !== undefined && deckDrawState.stagedEventId === eventId;
}

/** Remember that another owner flies this batch's arrival (see `foreign`). */
export function noteDeckDrawForeign(eventId: number): void {
  if (deckDrawState.foreign.includes(eventId)) {
    return;
  }
  deckDrawState.foreign.push(eventId);
  const over = deckDrawState.foreign.length - FOREIGN_MEMORY;
  if (over > 0) {
    deckDrawState.foreign.splice(0, over);
  }
}

/** Has this batch's arrival already been claimed by somebody else? */
export function isDeckDrawForeign(eventId: number | undefined): boolean {
  return eventId !== undefined && deckDrawState.foreign.includes(eventId);
}

/**
 * WHOSE ARRIVAL IS THE BATCH ON SCREEN — the layer's whole entry decision, as
 * one pure function so it can be spec'd (the layer itself cannot be unit
 * mounted: its card-face import pulls a webpack chunk mochapack cannot load —
 * the same reason `consoleRevealPresentation` exists).
 *
 * The caller supplies the two ownership facts, and the DIFFERENCE between them
 * is the point:
 *  · `foreign` — somebody else flies this batch (another scene, or a workspace
 *    whose own execution beat already pulled these cards off this very pile).
 *    PERMANENT: it is remembered, so the answer survives that owner letting go.
 *  · `waiting` — not ours YET (a door still has to open: a foreign colony
 *    bonus behind its mandatory announce, the next cycle behind a full-stage
 *    discard). NEVER remembered — the whole point is that it is re-asked.
 */
export type DeckDrawOwnership = {
  eventId: number,
  foreign: boolean,
  waiting: boolean,
};

export type DeckDrawVerdict =
  /** Ours, and free to start — run the scene for this batch. */
  | {kind: 'claim', eventId: number}
  /** Somebody else's — record it, so the answer outlives their ownership. */
  | {kind: 'foreign', eventId: number}
  /** Nothing to do this tick (waiting, busy, or already handled). */
  | undefined;

export function deckDrawVerdict(o: DeckDrawOwnership | undefined): DeckDrawVerdict {
  if (o === undefined) {
    return undefined;
  }
  // WHOSE it is, first and once — before any «are we busy» test, so a batch
  // that arrives while this scene is still finishing the previous one is still
  // recorded as somebody else's rather than judged later, when the claim that
  // made it theirs may already be gone.
  if (o.foreign || isDeckDrawForeign(o.eventId)) {
    return {kind: 'foreign', eventId: o.eventId};
  }
  if (o.waiting) {
    return undefined;
  }
  // Ours — but one scene at a time, and a finished scene never re-arms its own
  // batch (the reveal stays current until the last card is taken): what became of a batch's scene — this one's or
  // another's, played or given up — is the shared record's (`cardScene/batchSceneRecord.ts`), never the staging's.
  if (deckDrawState.active || batchHadItsScene(o.eventId)) {
    return undefined;
  }
  return {kind: 'claim', eventId: o.eventId};
}

/**
 * Clean finish. `stagedEventId` is deliberately KEPT (see its doc) so the
 * overlay's staged mode persists for the batch's on-screen life; the deck
 * counter is released to the server's authoritative value.
 */
export function endDeckDraw(): void {
  if (!deckDrawState.active) {
    return;
  }
  endBatchScene('deck-draw', deckDrawState.stagedEventId, {kind: 'played'}, () => run.end());
  releaseDeckDisplay();
  deckDrawState.dealing = false;
  deckDrawState.phase = 'done';
  handle = undefined;
  zoomOriginResolver = undefined;
}

/**
 * ABORT — teardown / safety / an unexpected stall. Clears the staging FIRST
 * so the overlay instantly unveils and releases its cards (an abort can never
 * leave the reveal invisible), then plays the visual teardown.
 */
export function abortDeckDraw(end: CardSceneEnd = {kind: 'given-up', why: 'aborted'}): void {
  if (!deckDrawState.active) {
    return;
  }
  // (The outcome is written before the run ends and before the staging that names the batch is cleared.)
  endBatchScene('deck-draw', deckDrawState.stagedEventId, end, () => run.end());
  // A BATCH WHOSE SCENE GAVE UP HAS ARRIVED ALL THE SAME: its cards stand open in the workspace that claimed it, and nobody else will say so. Its gate waited for
  // the claim's own backstop — «A Take card» lit for five seconds over a stage that took no press (the pilots' measure of 2026-12-28, one play in two).
  const shown = currentRevealEvent();
  if (end.kind === 'given-up' && shown !== undefined && shown.id === deckDrawState.stagedEventId && workspaceClaimsRevealBatch(shown) && !workspaceClaimOwnsArrival(shown)) {
    markWorkspaceOutcomeArrivalDone();
  }
  releaseDeckDisplay();
  const h = handle;
  handle = undefined;
  zoomOriginResolver = undefined;
  deckDrawState.dealing = false;
  deckDrawState.phase = 'idle';
  deckDrawState.stagedEventId = undefined;
  deckDrawState.hasDiscards = false;
  deckDrawState.preDrawSize = 0;
  deckDrawState.trayCount = 0;
  // Release the held single-card auto-open — an abort must never leave the
  // reveal invisible.
  deckDrawState.zoomEntryReady = true;
  h?.abort();
}

/*
 * THE DISCARD STREAM (TR52, PL-261) — a search whose ARRIVAL a workspace's own beat deals («Действия карт»: the
 * composer flies the FOUND cards into its prepared slots) used to show its thrown-away cards nowhere: they never left
 * the deck, the counter fell by everything at once, and the reveal's count appeared from nothing. The owner of the
 * arrival now asks this scene's layer to deal ONLY the thrown-away cards, the same dealer's gesture as a search the
 * scene owns — off the HUD deck, aside onto the table's discard pile, the counter ticking per card — and launches its
 * own found cards once the last thrown-away card has left the deck (`onAllPeeled`). The stream never claims the batch
 * and never withholds a surface; it is one request at a time, and a layer that cannot play it answers `false` (the
 * owner then deals as before — the pile still says the server's count through the reveal).
 */
export type DiscardStreamRequest = {
  eventId: number,
  /** The thrown-away cards to deal, in the server's order (the batch's own unmatched steps). */
  cards: ReadonlyArray<CardName>,
  /** The last thrown-away card has LEFT the deck — the owner's found cards may start now. Fired exactly once. */
  onAllPeeled: () => void,
};

let streamHandler: ((req: DiscardStreamRequest) => boolean) | undefined;

/** The layer registers the player of the stream (idempotent re-register; `undefined` on unmount). */
/** The layer reports the stream's life: true at the request, false once every toss has landed (or the stream was cut). */
export function markDiscardStreaming(on: boolean): void {
  deckDrawState.streaming = on;
}

export function registerDiscardStreamPlayer(fn: ((req: DiscardStreamRequest) => boolean) | undefined): void {
  streamHandler = fn;
}

/** Ask for a discard stream. `false` → nothing will play (no layer, a scene mid-story): deal as before. */
export function requestDiscardStream(req: DiscardStreamRequest): boolean {
  if (streamHandler === undefined || deckDrawState.active || req.cards.length === 0) {
    return false;
  }
  return streamHandler(req);
}

/** Full reset (tests / game-switch boundary). */
export function resetDeckDraw(): void {
  run.end();
  seedSeq++; // a seed's net still standing is not this game's any more
  releaseDeckDisplay();
  handle = undefined;
  zoomOriginResolver = undefined;
  deckDrawState.dealing = false;
  deckDrawState.phase = 'idle';
  deckDrawState.stagedEventId = undefined;
  deckDrawState.hasDiscards = false;
  deckDrawState.preDrawSize = 0;
  deckDrawState.trayCount = 0;
  deckDrawState.reducedMotion = false;
  deckDrawState.zoomEntryReady = false;
  // Only HERE (and when the game screen leaves — below). An abort/end deliberately keeps the memory — a batch
  // somebody else flew stays theirs for its whole on-screen life, which is exactly the window in which their
  // ownership expires. (What became of a batch's SCENE is the shared record's, reset with it.)
  deckDrawState.foreign = [];
  resetBatchSceneRecord();
}

/**
 * THE GAME SCREEN LEAVES — the scene in flight is dropped (zombie-safe), and what was decided about batches is
 * forgotten WITH the screen: a batch id is a small number counted per game, so a memory kept across games would call
 * the next game's first draws «somebody else's» (the shared record of scenes clears itself, right after this). The same game coming back loses nothing by it — the
 * layer mounts again, and a batch already on screen at its mount is marked staged, never dealt a second time.
 */
function leaveDeckDraw(): void {
  abortDeckDraw({kind: 'left'});
  deckDrawState.foreign = [];
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
sessionState('deck-draw', leaveDeckDraw, 540);
