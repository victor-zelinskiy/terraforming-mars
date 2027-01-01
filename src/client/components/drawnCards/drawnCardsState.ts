import {answerInTime} from '@/client/console/session/answerInTime';
import {reactive, shallowReactive, shallowRef} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {CardModel} from '@/common/models/CardModel';
import {CardDrawRevealModel, CardDrawRevealSource, CardDrawRevealStep, CardIntakeBatchRef, CardIntakePendingAnswer, CardIntakeSegment, ColonyTradeRevealSegment, DrawSearchModel, tradeSegmentsOf} from '@/common/models/CardDrawRevealModel';
import {paths} from '@/common/app/paths';
import {apiUrl} from '@/client/utils/runtimeConfig';
import {requestFailed, requestRefused} from '@/client/diagnostics/requestFailure';
import {whenPainted} from '@/client/console/session/sessionWaits';

/**
 * Module-level reactive state for the "you drew cards" reveal flow
 * (DrawCardRevealFlow). Lives at module scope — NOT in any component's
 * `data()` — so it survives the `<player-home :key="playerkey">` remount that
 * fires on every server response (same trick as `journalState` /
 * `sellPatentsState`). The flow component is mounted at App level for the same
 * reason, so the deal/collect animation and the per-card "taken" progress are
 * never destroyed by a poll mid-reveal.
 *
 * Source of truth for WHICH batches exist is the server (the owner-only
 * `playerView.cardDrawReveals`, reconciled below). The per-card "taken" flag is
 * a CLIENT-ONLY visual staging concept: the server already put the cards in the
 * hand at draw time, but until the player presses ВЗЯТЬ they are subtracted from
 * the hand count + overlay so the "КАРТЫ" badge only ticks up on the actual take.
 */
export type DrawnCardEntry = {
  id: number;
  /** The action root the batch was merged under (server truth — CardDrawRevealModel.actionId). */
  actionId?: number;
  /** The FIRST segment's source — the batch's root cause (server truth). */
  source?: CardDrawRevealSource;
  /**
   * THE CAUSES («ОДНО ДЕЙСТВИЕ — ОДИН ЗАБОР», server truth — CardDrawRevealModel.segments): the runs of `cards` by
   * source, in dealing order. A claim answers for the batch when ANY segment is its; a park holds the batch by its
   * ROOT; the assembly scene starts every run from its own place. Always present (a plain draw is one segment).
   */
  segments: ReadonlyArray<CardIntakeSegment>;
  /** Closed to further merging — a mandatory input stood after it (server truth — CardDrawRevealModel.sealed). */
  sealed?: true;
  /** What sealed it, when the rule names it (server truth — CardDrawRevealModel.pendingAnswer). */
  pendingAnswer?: CardIntakePendingAnswer;
  cards: ReadonlyArray<CardModel>;
  /**
   * The conditional search's reveal order (server truth — see
   * CardDrawRevealModel.sequence). Present only when the search really
   * discarded something; the console draw cinematic replays it verbatim.
   */
  sequence?: ReadonlyArray<CardDrawRevealStep>;
  /** A filtered search's RULE (server truth — CardDrawRevealModel.search), on every batch it produced. */
  search?: DrawSearchModel;
  /** The search ran out of cards first (server truth — CardDrawRevealModel.exhausted). */
  exhausted?: true;
  /**
   * A trade-merged batch's income/bonus split — DERIVED from `segments`
   * (`tradeSegmentsOf`: the segments carrying a trade `role`; undefined off
   * a trade). The console trade cinematic launches each wave's covers from
   * its own area of the colony tile.
   */
  tradeSegments?: ReadonlyArray<ColonyTradeRevealSegment>;
  /** Cards the RULES already discarded (server truth — CardDrawRevealModel.autoDiscarded): shown leaving, never taken. */
  autoDiscarded?: ReadonlyArray<CardName>;
  /** Indices within `cards` the player has already taken (client-only). */
  takenIndices: Set<number>;
  /** True between firing the ack POST and its response landing. */
  acking: boolean;
  /**
   * Client-only: the batch is fully taken and has been dismissed from view
   * immediately (before the server ack round-trip lands), so the modal closes
   * without flashing an empty card tray. The entry lingers until the ack
   * response reconciles it out; reconcile preserves this flag so a poll
   * arriving mid-ack can't flicker the modal back.
   */
  dismissed: boolean;
};

type DrawnCardsState = {
  events: Array<DrawnCardEntry>;
  /** Card currently open fullscreen, or null. */
  fullscreen: {eventId: number, index: number} | null;
};

export const drawnCardsState: DrawnCardsState = reactive({
  events: [],
  fullscreen: null,
});

/**
 * Merge the server's reveal list into the local store on every playerView
 * update. New batches are added (empty taken set); batches the server no longer
 * reports (acked / undone / reset) are dropped; existing batches keep their
 * client-side taken/acking state but refresh their card models.
 */
export function reconcileDrawnCards(reveals: ReadonlyArray<CardDrawRevealModel>): void {
  const incomingIds = new Set(reveals.map((r) => r.id));
  drawnCardsState.events = drawnCardsState.events.filter((e) => incomingIds.has(e.id));
  for (const r of reveals) {
    const existing = drawnCardsState.events.find((e) => e.id === r.id);
    if (existing === undefined) {
      drawnCardsState.events.push({
        id: r.id,
        actionId: r.actionId,
        source: r.source,
        segments: r.segments ?? [{source: r.source, count: r.cards.length}],
        sealed: r.sealed,
        pendingAnswer: r.pendingAnswer,
        cards: r.cards,
        sequence: r.sequence,
        search: r.search,
        exhausted: r.exhausted,
        tradeSegments: tradeSegmentsOf(r.segments),
        autoDiscarded: r.autoDiscarded,
        takenIndices: new Set<number>(),
        acking: false,
        dismissed: false,
      });
    } else {
      // Cost / unplayable reasons can shift between polls — refresh the models,
      // preserving the client-only take progress. The sequence is immutable
      // history (what the deck did when the batch was drawn), but refresh it
      // too so the batch stays one consistent server snapshot. A trade-merged
      // batch can legitimately GROW here (a same-trade draw appended while it
      // is still pending) — the segments ride along.
      // ⚠️ A BATCH THAT GREW HAS SOMETHING THE PLAYER HAS NOT SEEN. The server
      // seals a batch whose payout owes a mandatory answer, so a cross-response
      // append should no longer be reachable — but `dismissed` is a CLIENT
      // latch set the instant the last card is taken, and a batch that gained a
      // card while wearing it would be a card drawn and never shown («no silent
      // loss»). Growth un-dismisses; the take progress rides along untouched
      // (indices are stable under an append), so only the new card is owed.
      const grew = r.cards.length > existing.cards.length;
      existing.cards = r.cards;
      existing.actionId = r.actionId;
      existing.source = r.source;
      existing.segments = r.segments ?? [{source: r.source, count: r.cards.length}];
      existing.sealed = r.sealed;
      existing.pendingAnswer = r.pendingAnswer;
      existing.sequence = r.sequence;
      existing.search = r.search;
      existing.exhausted = r.exhausted;
      existing.tradeSegments = tradeSegmentsOf(r.segments);
      existing.autoDiscarded = r.autoDiscarded;
      if (grew && existing.dismissed) {
        existing.dismissed = false;
        existing.acking = false;
      }
    }
  }
  // Deterministic FIFO (server ids are monotonic).
  drawnCardsState.events.sort((a, b) => a.id - b.id);
  if (drawnCardsState.events.length === 0) {
    drawnCardsState.fullscreen = null;
  }
  // A follow-up hold can only ever hold a batch that still EXISTS. Its own doc
  // says "or the batch is gone", but nothing enforced it: the id is a module
  // value with no reset path, and its single release runs off a CTA gated on a
  // server prompt (`discardPrompt.colonyBonus`). When that prompt vanished — an
  // undo, a poll that resolved it elsewhere — the CTA never enabled, the batch
  // stayed "current" with every card taken, and `hasVisibleReveal()` blocked the
  // whole presentation for the rest of the session. The server dropping the
  // batch IS the honest end of the hold.
  if (followUpHoldId.value !== undefined && !incomingIds.has(followUpHoldId.value)) {
    followUpHoldId.value = undefined;
  }
  // The presented latch follows the batches it describes (bounded set).
  for (const id of presentedIds) {
    if (!incomingIds.has(id)) {
      presentedIds.delete(id);
    }
  }
}

function untakenCount(e: DrawnCardEntry): number {
  return e.cards.length - e.takenIndices.size;
}

/**
 * True while ≥1 non-dismissed batch exists that the given filter does NOT mark
 * as PARKED — the «a reveal owns the screen» half of the presentation flow's
 * `result-modal` occupancy. It goes false the instant the last batch is
 * dismissed (full take / take-all), before the server ack round-trip.
 *
 * The filter exists for exactly one state: a batch parked behind the mandatory
 * colony-bonus announcement is deliberately presented NOWHERE until the
 * player's own press, so it must not count — counted, it silenced the very
 * notification feed its announcement was waiting out (the «Экран завис»
 * deadlock the foreground watchdog kept recovering). See presentationFlow's
 * REVEAL PARK EXEMPTION. (The unfiltered form, historically
 * `hasVisibleReveal()`, is `hasPresentableReveal(() => false)`.)
 */
export function hasPresentableReveal(parked: (batch: CardIntakeBatchRef) => boolean): boolean {
  return drawnCardsState.events.some((e) => !e.dismissed && !parked(e));
}

/**
 * Multiset (by CardName) of cards still staged out of the hand. PlayerHome
 * subtracts these from the displayed hand so pending cards don't appear in the
 * "КАРТЫ" overlay (or its count) until taken. Keyed on takenIndices ONLY (NOT
 * `dismissed`), so closing the modal doesn't release the cards into the hand —
 * closeAndRelease marks them taken a couple of frames later, which is what
 * fires the КАРТЫ delta-chip (on a now-unblurred screen).
 */
export function untakenNameMultiset(): Map<CardName, number> {
  const m = new Map<CardName, number>();
  for (const e of drawnCardsState.events) {
    e.cards.forEach((c, i) => {
      if (!e.takenIndices.has(i)) {
        m.set(c.name, (m.get(c.name) ?? 0) + 1);
      }
    });
  }
  return m;
}

/*
 * FOLLOW-UP HOLD — a batch whose cards are ALL taken but whose payout is not
 * finished: the Pluto colony bonus pays "draw N, then discard N", and the
 * discard is presented as the closing step of the SAME reveal modal (otherwise
 * the player is asked to throw a card away by a prompt that looks unrelated to
 * the trade they just made). While held, the batch stays CURRENT, so the modal
 * keeps the foreground, input stays routed to it, and the follow-up prompt's own
 * surface is not opened behind it. The overlay releases the hold when the player
 * presses the discard CTA — the only way out of the modal.
 *
 * A REF, for `currentRevealEvent` is read by caches: as a plain value the hold was no edge, and whoever read the queue between
 * the last take and the hold kept «no batch» for good — the closing step stood with an A that opened nothing (a trade on Venus,
 * 2026-12-29).
 */
const followUpHoldId = shallowRef<number | undefined>(undefined);

/** Keep a fully-taken batch on screen for its mandatory follow-up step. */
export function holdRevealForFollowUp(id: number): void {
  followUpHoldId.value = id;
}

/**
 * THE LAST CARD OF A BATCH IS TAKEN, and what the batch still owes is decided a tick later: held FIRST, taken second, so there is
 * no moment in between when the batch is gone. The caller releases the hold where nothing is owed.
 */
export function takeLastOfBatch(id: number): void {
  holdRevealForFollowUp(id);
  markAllTaken(id);
}

/** The player took the follow-up step (or the batch is gone) — let it close. */
export function releaseRevealFollowUp(): void {
  followUpHoldId.value = undefined;
}

export function isRevealHeldForFollowUp(id: number | undefined): boolean {
  return id !== undefined && followUpHoldId.value === id;
}

/*
 * ── A PARKED BATCH IS NOT IN THE QUEUE ───────────────────────────────────────
 *
 * The presentation order used to be strictly oldest-first, and the board-beat
 * park (a Venus 8 % draw held behind a covered board) therefore had to YIELD
 * whenever a workspace's own batch was queued behind it — otherwise the parked
 * batch walled the claimed one, which only presents inside the workspace the
 * park was waiting for (a deadlock by construction). The yield was the bug the
 * player saw: the Venus bonus card rose FULLSCREEN over the colony trade, in
 * the middle of its own beats, because the Redux Venus pays its Venus step
 * FIRST and its owner bonus («draw 1») second — the parked batch is always the
 * older one there.
 *
 * So the queue skips a parked batch instead: «parked» is INJECTED by the
 * console (the same verdict its `rawDrawnRevealPending` subtracts), the
 * workspace's own batch presents in its zone, and the parked one becomes
 * current exactly when its park releases (the board watchable, the drain
 * done). Default: nothing is parked — the historical order, and what every
 * non-console context wants. A shallowRef for the reason `presentationFlow`'s
 * twin is one: the registration lands at shell mount, after a reload's first
 * evaluation.
 */
export type RevealQueuePark = (batch: CardIntakeBatchRef) => boolean;

const QUEUE_NOTHING_PARKED: RevealQueuePark = () => false;

const revealQueuePark = shallowRef<RevealQueuePark>(QUEUE_NOTHING_PARKED);

/** Register the console's park verdict for the QUEUE. Returns the restore fn (idempotent). */
export function registerRevealQueuePark(fn: RevealQueuePark): () => void {
  revealQueuePark.value = fn;
  return () => {
    if (revealQueuePark.value === fn) {
      revealQueuePark.value = QUEUE_NOTHING_PARKED;
    }
  };
}

/** A batch that is still owed a presentation: untaken cards, or held for a mandatory follow-up. */
function revealEventPending(e: DrawnCardEntry): boolean {
  return !e.dismissed && (untakenCount(e) > 0 || isRevealHeldForFollowUp(e.id));
}

/**
 * The oldest pending batch that is NOT parked — or one being HELD for a
 * mandatory follow-up (see above). A parked batch (see the queue park) waits
 * out of line and becomes current the moment its park releases.
 */
export function currentRevealEvent(): DrawnCardEntry | undefined {
  const park = revealQueuePark.value;
  return drawnCardsState.events.find((e) => revealEventPending(e) && !park(e));
}

/**
 * Every pending batch, parked or not, oldest first — for the parks themselves
 * («is a batch of my family still owed?»), which must see what the queue hides.
 */
export function pendingRevealEvents(): ReadonlyArray<DrawnCardEntry> {
  return drawnCardsState.events.filter(revealEventPending);
}

/*
 * THE PRESENTED LATCH — «this batch has taken the working scene», per batch id.
 *
 * The scene-exit barrier (ConsoleShell.revealHeldForWorkspace) holds a batch
 * that has NOT presented yet while the PREVIOUS card stage's exit is still
 * playing (the deck pick's commit beats, the taken cards' dock flights). The
 * latch is what makes that hold one-directional: a batch that IS presenting
 * starts dock flights of its own with every take, and without the latch those
 * flights would re-raise the very barrier and yank the surface mid-batch.
 * Presentation is decided once per batch and only ever hardens — the same
 * discipline as the reveal's `ownedBatchKey`. Cleared with the batch itself
 * (reconcile), never mid-life.
 */
const presentedIds = shallowReactive(new Set<number>());

/** The overlay reports: this batch is ON the scene (its first presenting frame). */
export function markRevealPresented(id: number): void {
  presentedIds.add(id);
}

export function revealPresented(id: number): boolean {
  return presentedIds.has(id);
}

/**
 * THE BATCH WAITS FOR THE PLAYER'S HAND: it is on the scene and still has a card to take — how long it stands is the player's own time. (A batch
 * whose cards are all taken and which is held for its follow-up stands on the console's account, not on theirs.)
 */
export function revealWaitsForPlayer(e: DrawnCardEntry): boolean {
  return !e.dismissed && untakenCount(e) > 0 && revealPresented(e.id);
}

/** …said of the scene as it stands: the batch on it waits for the player's hand — a fact for whoever must not read the queue itself. */
export function cardsWaitForPlayer(): boolean {
  const batch = currentRevealEvent();
  return batch !== undefined && revealWaitsForPlayer(batch);
}

/**
 * A server-listed reveal id the client has FULLY CONSUMED: the batch is in the
 * store and stands `dismissed` (every card taken / take-all — the ack may
 * still be on the wire). The workspace-outcome SERVING PROBE reads this:
 * `playerView.cardDrawReveals` is race-proof evidence that a batch is OWED
 * only until the player has consumed it — the ack deliberately does not apply
 * its response, so the applied view keeps listing a finished batch until the
 * next poll/input arrives. Read raw, that echo answered «still serving» for a
 * payout that was over, and the release funnel then refused the colony
 * resolution's own closing release: the claim wedged `presenting`, the browse
 * grid stayed yielded (the reported EMPTY colony list after B), and the
 * workspace never concluded until the 20 s claim safety met a fresh view.
 *
 * A batch the store has never seen stays OUTSTANDING by construction
 * (`undefined` → false): pre-reconcile, «unseen» genuinely means «owed».
 * Growth un-dismisses (see `reconcileDrawnCards`), so a re-opened batch
 * counts again the same instant it owes a card.
 */
export function serverRevealConsumed(id: number): boolean {
  const e = drawnCardsState.events.find((ev) => ev.id === id);
  return e !== undefined && e.dismissed;
}

/**
 * Mark a fully-taken batch dismissed so the modal closes immediately, before
 * the server ack round-trip. The entry stays in the store (so reconcile can
 * preserve the flag against a mid-ack poll) until the ack response removes it.
 */
export function dismissEvent(id: number): void {
  const e = drawnCardsState.events.find((ev) => ev.id === id);
  if (e !== undefined) {
    e.dismissed = true;
  }
}

export function markCardTaken(eventId: number, index: number): void {
  const e = drawnCardsState.events.find((ev) => ev.id === eventId);
  if (e !== undefined) {
    e.takenIndices.add(index);
  }
}

export function markAllTaken(eventId: number): void {
  const e = drawnCardsState.events.find((ev) => ev.id === eventId);
  if (e !== undefined) {
    e.cards.forEach((_c, i) => e.takenIndices.add(i));
  }
}

export function isEventFullyTaken(eventId: number): boolean {
  const e = drawnCardsState.events.find((ev) => ev.id === eventId);
  return e === undefined || untakenCount(e) === 0;
}

export function setAcking(eventId: number, value: boolean): void {
  const e = drawnCardsState.events.find((ev) => ev.id === eventId);
  if (e !== undefined) {
    e.acking = value;
  }
}

/**
 * Fire-and-forget server ack (shared by the desktop flow AND the console
 * reveal overlay — CTS-3.1). The batch is already dismissed client-side;
 * this only clears the server's transient queue. Deliberately does NOT
 * apply the response (a remount could cut the КАРТЫ delta-chip); the
 * lingering hidden entry is reconciled out by the next poll / input.
 */
export function acknowledgeDraw(viewId: string, id: number): void {
  answerInTime('the drawn cards\' acknowledgement', (signal) => fetch(
    apiUrl(paths.ACKNOWLEDGE_DRAW) + '?id=' + viewId + '&revealId=' + id,
    {method: 'POST', signal},
  ))
    .then((resp) => {
      if (!resp.ok) {
        setAcking(id, false);
        requestRefused('the drawn cards acknowledgement', resp.status, resp.statusText);
      }
    })
    .catch((err) => {
      setAcking(id, false);
      requestFailed('the drawn cards acknowledgement', err);
    });
}

/**
 * Close the reveal NOW (dismiss → the hosting surface unmounts via its
 * v-if → the blurred backdrop leaves the DOM), then release the
 * hand-staging (`releaseFn` marks the cards taken → the КАРТЫ count +
 * delta-chip fire) only AFTER the backdrop has painted out (two painted
 * frames = at least one clean frame), then ack. Module-state only — safe
 * to run after the calling component unmounts.
 *
 * The two frames are a wait of the GAME session (`whenPainted` — the running
 * game's drawn cards), and a RELEASE: the staging is let go and the server
 * acked after the frames, at the 400 ms bound in a window that does not paint,
 * or at once when the game screen leaves — never left held by a frame that
 * did not come.
 */
export function closeAndReleaseEvent(viewId: string, id: number, releaseFn: () => void): void {
  const ev = drawnCardsState.events.find((e) => e.id === id);
  if (ev === undefined || ev.acking) {
    return;
  }
  setAcking(id, true);
  dismissEvent(id);
  void whenPainted().then(() => {
    releaseFn();
    acknowledgeDraw(viewId, id);
  });
}
