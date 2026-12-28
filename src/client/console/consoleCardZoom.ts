/*
 * CONSOLE CARD FULLSCREEN — the global «X = открыть карту» rule (P13/P15).
 *
 * ONE module-level state drives ONE reused desktop CardZoomModal (mounted
 * in ConsoleShell) for EVERY console card context: the start wizard, the
 * card browser, the hand, reveals, the play confirm, the ceremony.
 *
 * P15: the viewer is CONTROLLER-NATIVE — while it is open the shell owns
 * the pad (carve-out BEFORE resolveScope): LB/RB and ←/→ page through the
 * SAME visible list, B (or X again) closes, and — ONLY when the opener
 * passed a `select` context — A toggles the zoomed card's selection
 * without leaving the viewer. Read-only contexts (ceremony candidates,
 * reveals, opponent info) pass NO context, so A can never fire a game
 * action from fullscreen. Because every selection state lives in module
 * state / components that stay mounted, closing ALWAYS restores the exact
 * previous context. Callers pass only cards ALREADY visible to the viewer
 * (hidden-info safe by construction).
 */

import type {PlayedTargetDossier} from '@/client/console/played/playedTargetDossier';
import {reactive} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {ZoomCard} from '@/client/components/card/cardZoomTypes';
import {ActionInspectHistory} from '@/client/components/actions/actionInspectHistory';
import {Color} from '@/common/Color';
import {ParliamentModel} from '@/common/models/ParliamentModel';
import {WinnerRewardTable} from '@/common/parliament/winnerReward';
import type {DrawDiscardVerdict} from '@/client/console/deckDraw/drawSearchReading';
import type {FlowScope} from '@/client/console/kernel/flowScope';

/**
 * WHOSE THE VERB IS — required of every bridge that lets a press of the viewer DO something. The viewer outlives the surface it was opened from: the
 * opening was finished on another device while a prelude stood full-screen, the scene left, and «A Play now» stood on over it and played a card for a
 * scene that was gone (the monkey, 2026-12-28 — `space-lanes-start`). The run is the owner's own (`useFlowScope`): when it ends, its verbs are taken
 * back at once (`lendVerbs`), the card stays to be read, and what was on its way to be executed is not (`zoomExecuteAction`).
 */
type LentVerb = {owner: FlowScope};

/** A SAFE selection bridge from the opening context (P15). */
export type ConsoleZoomSelect = LentVerb & {
  /** Is the given card currently picked in the source context? */
  isSelected: (name: CardName) => boolean,
  /** Toggle the pick — must be a pure selection-state flip, NEVER a submit. */
  toggle: (name: CardName) => void,
  /**
   * WOULD A CHANGE ANYTHING for this card? `false` — the seats are full, the price is not covered, nothing may be chosen at all: the viewer's A is dim
   * then, as the strip's is under it. (Every opener answers: a toggle that returns in silence lit the A of seven viewers — the pilot's game 314046.)
   */
  takes: (name: CardName) => boolean,
  /** The A-hint verb (i18n key); defaults to Select / Deselect. */
  selectLabel?: string,
  deselectLabel?: string,
};

/**
 * A context ACTION bridge (P17 — desktop parity): the opener may attach a
 * per-card primary action (e.g. «Play now» for a playable hand card). A
 * card with NO action label instead surfaces its structured «why not»
 * reasons — the viewer is never mute about playability. `execute` hands
 * off to the EXISTING flow (the play confirm) — the viewer itself never
 * submits anything.
 */
export type ConsoleZoomAction = LentVerb & {
  /** The A-verb (i18n key) for the given card, or undefined → not actionable. */
  labelFor: (name: CardName) => string | undefined,
  /** Translated "why not" lines for a non-actionable card (empty → silent). */
  reasonsFor: (name: CardName) => ReadonlyArray<string>,
  /** Hand off to the existing flow (called AFTER the viewer closes). */
  execute: (name: CardName) => void,
  /**
   * Present when `execute` OPENS a surface that shows this very card (the
   * play-confirm composer): return a CSS selector of that surface's card
   * slot. The fullscreen card then FLIES INTO the new modal (execute fires
   * FIRST, the modal mounts UNDER the top-layer dialog, the card lands in
   * its slot, the viewer closes) instead of returning to the table — see
   * consoleZoomMotion.playZoomHandoff. Undefined → the normal close flight.
   */
  handoffTarget?: (name: CardName) => string | undefined,
};

/**
 * THE VOTE VERB of a Parliament resolution (Turmoil Redux) — the fullscreen
 * viewer opened from the vote mode offers A «Отправить делегата» on the card
 * it shows. The viewer owns NO rule: the bridge answers with the vote mode's
 * own reading (the server's vote option — its source, its cost, its reason)
 * and hands the send to the vote mode's own submit, AFTER the viewer has
 * closed back into the card's slot. One operation, two doors.
 */
export type ConsoleZoomVoteVerb = {
  /** The delegate can be sent to this card right now. */
  available: boolean;
  /** Why not: the server's refusal (`rule`) or only the viewer's closed action window (`turn`). */
  gate: 'rule' | 'turn' | undefined;
  /** Where the delegate leaves from (the server's own answer; 'none' = nothing to send). */
  source: 'lobby' | 'reserve' | 'none';
  /** The M€ the delegate costs (0 from the lobby). */
  cost: number;
  /** The translated reason the send is not possible now (undefined when available). */
  reason: string | undefined;
  /** The door the verb answers when it is not the viewer's own vote (`VoteVerbVm.door`). */
  door?: 'grant' | 'card';
};

export type ConsoleZoomVote = LentVerb & {
  /** The verb for the card at viewer `index` — undefined hides it (no vote can concern this card). */
  verbAt: (index: number) => ConsoleZoomVoteVerb | undefined;
  /** Send the delegate to the card at `index` (the viewer is already closed). */
  execute: (index: number) => void;
};

/**
 * A card-RECEIVE bridge (the «Получены карты» reveal). The opener lets A take
 * the card at the viewer's CURRENT index and RT take everything, WITHOUT
 * leaving the viewer for a non-final take. Taking mutates the SHARED
 * drawnCardsState; the opener keeps `consoleCardZoom.cards` synced to the live
 * untaken list, so the CardZoomModal's «consume» swap advances to the next
 * card, and closes the viewer + releases the batch when the last card is taken.
 * The take LOGIC is the opener's — the viewer only routes the button.
 */
export type ConsoleZoomReceive = LentVerb & {
  /** The A-verb (i18n key), e.g. «Take card». */
  takeLabel: string,
  /** Take the card currently at fullscreen `index` in the viewer's list. */
  takeAt: (index: number) => void,
  /** The RT-verb (i18n key) — omit to hide the take-all affordance. */
  takeAllLabel?: string,
  /** Take every remaining card (closes the viewer). Omit → no take-all. */
  takeAll?: () => void,
  /**
   * SINGLE-CARD reveal: the take DEPARTS from fullscreen INTO THE HAND (the
   * hand-intake flight — the card arcs off the stage rect into the dock,
   * flipping to its back), instead of closing back to a source slot.
   * `takeAt` is then the BARE commit — the premium flight is
   * `playZoomDepart`, run by the shell (the dialog closes the frame the
   * flight proxy takes over). The multi-card fullscreen take (omit this)
   * closes first, then the reveal modal's own hand intake lifts the card
   * off its strip slot.
   */
  departFromFullscreen?: boolean,
};

/**
 * A ROLE-SWAP bridge (the single-card «Получены карты» reveal). L3 flips the
 * fullscreen between the two paired cards — the RECEIVED card ⇄ the DRAW
 * SOURCE — without a nested viewer or a full recreation (the shell crossfades
 * the same stage via `CardZoomModal.runSwap`). The opener re-points the module
 * state inside `swap()` (received: receive bridge + take, source: read-only).
 */
export type ConsoleZoomSwap = {
  /** The L3-verb naming the OTHER role (i18n key): «Source» / «Received card». */
  label: string,
  /** The OTHER card's name — the swap chip shows it («ИСТОЧНИК · <name>»). */
  otherName: CardName,
  /** Re-point the viewer to the other paired card (received ⇄ source). */
  swap: () => void,
};

/**
 * WHERE the fullscreen opened from — drives the open/close choreography
 * (consoleZoomMotion.ts). Three documented modes:
 *
 *  physical — opened from a VISIBLE card tile under focus. The viewer card
 *      physically lifts OUT of that slot and, on close, returns INTO the
 *      slot of the card currently on screen (`resolve(index)` — re-queried
 *      live, so browsing then closing lands on the RIGHT slot). A null /
 *      zero-rect resolve gracefully falls back to the textual entrance.
 *  textual — opened from a name chip / link / summary (journal, bot turn,
 *      composer source) where no card tile exists. A premium "inspector"
 *      rise-from-depth entrance; close is the mirrored dive — never a fake
 *      collapse into a nonexistent slot.
 *  none — no source semantics at all (defensive default; same visuals as
 *      textual).
 */
export type ZoomOrigin = {
  kind: 'physical' | 'textual' | 'none',
  /** The live slot element for the card at `index` in the zoom list. */
  resolve?: (index: number) => HTMLElement | null,
  /**
   * Keep the UNDERLYING focus in lockstep while the player browses LB/RB —
   * the host moves its own cursor (and scrolls it into view), so closing
   * lands the focus on the card the player looked at LAST, and the close
   * flight has a visible slot to return into.
   */
  onBrowse?: (index: number) => void,
};

/**
 * Build a physical origin for hosts whose card slots carry a
 * `data-zoom-slot` attribute. `keyOf(i)` derives the slot key for the
 * zoom-list index (usually the card name; append `#i` when the list can
 * contain duplicates). Resolution is LIVE and scoped to the host root.
 */
export function slotZoomOrigin(
  getRoot: () => HTMLElement | null | undefined,
  keyOf: (index: number) => string,
  onBrowse?: (index: number) => void,
): ZoomOrigin {
  return {
    kind: 'physical',
    resolve: (index: number) => {
      const root = getRoot();
      if (root === null || root === undefined || typeof root.querySelector !== 'function') {
        return null;
      }
      const key = keyOf(index);
      if (key === '') {
        return null;
      }
      // CSS.escape guards card names with quotes/odd glyphs.
      const esc = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(key) : key.replace(/"/g, '\\"');
      return root.querySelector<HTMLElement>(`[data-zoom-slot="${esc}"]`);
    },
    onBrowse,
  };
}

/**
 * The INSPECT-DOSSIER context (the Action Browser's X-inspect). When present,
 * the fullscreen viewer's right panel becomes a two-tab dossier — ПРАВИЛА
 * (the card's structured rules, the default) ⇄ СТАТИСТИКА (this pre-built
 * per-game history snapshot for the SELECTED action option). LB/RB switch the
 * tab (browsing is never active here — the inspect list is always ONE card).
 * A pure read-only snapshot: the viewer never mutates it.
 */
export type ConsoleZoomInspect = {
  /** The card + selected-option history (card-wide block + action block). */
  history: ActionInspectHistory,
};

export type ConsoleZoomInspectTab = 'rules' | 'history';

/**
 * The PLAYED-TABLE provenance (every fullscreen opened from «Разыграно» —
 * the table's single-card shortcut, the category grid, the embedded
 * workspace table). It answers the one question the bare hero card cannot:
 * "whose table is this card ON, and where does it lie there?"
 *
 *  seatName  — the LOCALIZED participant label («Бот» for the Automa);
 *  seatColor — the player colour (the plate's identity dot + accent);
 *  isBot     — the Automa seat: the card is one it FLIPPED, not chose;
 *  category  — the printed zone (an i18n key: Corporation / Events / …);
 *  ordinal   — position inside that zone, 1-based (`{n, total}`; the whole
 *              chip is omitted when a zone holds one card — "1 / 1" is noise).
 *
 * Read-only metadata: the viewer never acts on it.
 */
export type ConsoleZoomProvenance = {
  seatName: string,
  seatColor: string,
  isBot: boolean,
  category: string,
  ordinal?: {n: number, total: number},
};

/**
 * The AVAILABILITY viewing context — an EXPLICIT opt-in from the opener,
 * never derived from DOM shape or route. It decides the VOICE of the
 * fullscreen availability panel (cardAvailability.ts):
 *
 *  'draft' — the card is being evaluated FOR LATER (draft pick / research
 *      buy / the drafted-shelf browse): printed requirements only, the
 *      «пока не выполнено» / «уже не выполнить» split, never blocking.
 *  'play'  — the player is deciding about an IMMEDIATE play (the hand):
 *      every real blocker is red under «Нельзя разыграть»; the turn window
 *      stays a separate amber note.
 *
 * Absent → the viewer shows NO availability panel: a discard pick, the
 * patent sale, a played card, a resource-target browse — contexts where the
 * card's playability is irrelevant to the decision — pass nothing.
 */
export type ConsoleZoomAvailabilityContext = 'draft' | 'play';

/** Optional extras attached at open time (receive bridge + a caption). */
export type ConsoleZoomExtra = {
  /** Present ⇔ A takes the focused card / RT takes all (reveal flow). */
  receive?: ConsoleZoomReceive,
  /**
   * A caption shown in the viewer bar (i18n key), e.g. «Ход MarsBot» /
   * «Действия карты» — a small read-only marker for an inspector opened from
   * a chip/summary. A never acts on it.
   */
  contextLabel?: string,
  /**
   * A PROMINENT role status (i18n key) shown as a pill in the viewer bar —
   * WHAT the card on screen is: «ПОЛУЧЕННАЯ КАРТА» / «ИСТОЧНИК ДОБОРА». Unlike
   * `contextLabel` (a faint caption), the status leads the bar so the player
   * always tells a received card from the draw source at a glance.
   */
  statusLabel?: string,
  /**
   * Present ⇔ L3 flips the fullscreen between two paired cards (single-card
   * reveal: received ⇄ source). Drives the swap chip + the L3 handler.
   */
  swap?: ConsoleZoomSwap,
  /**
   * MANDATORY: the viewer cannot be dismissed by B / X / Esc / backdrop — the
   * single-card reveal is completed ONLY by taking the received card (A).
   * Every close path is gated so the player can't return to the game with the
   * card untaken.
   */
  mandatory?: boolean,
  /**
   * The «ПОЛУЧЕНО N» count shown in the viewer bar (single-card reveal — for
   * parity with the multi-card modal's header count). 0 / undefined → hidden.
   */
  receivedCount?: number,
  /**
   * A STATIC source chip (i18n `label` + already-translated `name`) for a
   * source that is NOT an inspectable card — e.g. «ИСТОЧНИК · Бонус клетки»
   * (a tile / colony bonus). A card source is shown INTERACTIVELY via `swap`
   * (L3) instead, so this stays undefined for it. Persists across the swap.
   */
  sourceInfo?: {label: string, name: string},
  /**
   * Present ⇔ R3 browses the DISCARD pile of a conditional deck search from
   * the single-card fullscreen reveal (parity with the multi-card modal's R3,
   * which the headless fullscreen presentation otherwise couldn't reach). The
   * callback opens the read-only pile — it REPLACES the viewer (a fresh
   * read-only zoom); B on the pile then returns to the mandatory received card
   * (the reveal overlay re-opens it). Undefined when the batch discarded
   * nothing. Preserved across the L3 role swap, so it works while viewing the
   * source too.
   */
  discards?: () => void,
  /**
   * Present ⇔ the viewer browses a conditional search's DISCARD pile (TR32):
   * WHY the card on screen was thrown away — the tag it carries that the rule
   * excludes, or the rule a positive filter applied — read off the server's
   * own step (`drawDiscardVerdict`). Index-keyed, so LB/RB keeps it honest.
   */
  discardVerdictAt?: (index: number) => DrawDiscardVerdict | undefined,
  /** Open/close choreography source — see ZoomOrigin. Default: 'none'. */
  origin?: ZoomOrigin,
  /** Present ⇔ the viewer shows the availability panel in this VOICE. */
  availability?: ConsoleZoomAvailabilityContext,
  /** Present ⇔ the viewer is an INSPECT DOSSIER (ПРАВИЛА / СТАТИСТИКА tabs). */
  inspect?: ConsoleZoomInspect,
  /** Present ⇔ A sends a delegate to the resolution on screen (the Parliament's vote mode). */
  vote?: ConsoleZoomVote,
  /**
   * The viewer's position `n / N` rides the FOOTER's browse hint instead of
   * the counter plate above the card (a short list of objects read as one
   * scene — the three proposals — whose card must keep its full size).
   */
  counterInFooter?: boolean,
  /**
   * Present ⇔ the fullscreen was opened from the PLAYED TABLE. Static for
   * the seat, but the CATEGORY/ORDINAL follow the browsed card — pass a
   * resolver so LB/RB keeps the plate honest (index → the card's own
   * provenance). A plain object is accepted for a single-card viewer.
   */
  provenance?: ConsoleZoomProvenance | ((index: number) => ConsoleZoomProvenance | undefined),
  /**
   * The PARLIAMENT a resolution scene reads, for a viewer served OUTSIDE a
   * game (the pre-game host has no live table — the resolutions stand passes
   * its synthetic one). The in-game shell reads its own live table.
   */
  parliament?: ConsoleZoomParliament,
  /**
   * Present ⇔ the cards are TARGETS of a «where does it go» step (the target dossier, `playedTargetDossier.ts`): the
   * viewer leads its side column with the card AS A TARGET — whose, what lies on it, what this move does to it.
   */
  target?: (index: number) => PlayedTargetDossier | undefined,
};

/**
 * A parliament READING context: the table + the seat a resolution's standing,
 * access and influence readings are computed for. Getters, so a reading
 * follows the opener's state while the viewer stays open.
 */
export type ConsoleZoomParliament = {
  model: () => ParliamentModel | undefined,
  viewer: () => Color | undefined,
  /** The table's global parameters (a winner tile's reading — `winnerRewardModel`); absent = none known. */
  table?: () => WinnerRewardTable | undefined,
  /** A seat's display name (the winner's recipient caption). */
  nameOf?: (color: Color) => string,
};

export const consoleCardZoom = reactive({
  // A ZoomCard entry: a normal project `CardModel` OR an Automa bonus entry.
  // The select/action/receive bridges below are CardName-based and only ever
  // attached to project-card lists — a bonus list (the bot-turn review) passes
  // none, so a BonusCardId `name` never reaches them.
  card: undefined as ZoomCard | undefined,
  /** The visible list, in on-screen order — enables ←/→ browsing. */
  cards: [] as ReadonlyArray<ZoomCard>,
  index: 0,
  /** Present ⇔ A may select/unselect from fullscreen (selection contexts only). */
  select: undefined as ConsoleZoomSelect | undefined,
  /** Present ⇔ A may fire the context action (play-from-hand parity). */
  action: undefined as ConsoleZoomAction | undefined,
  /** Present ⇔ A takes / RT takes all (the drawn-cards reveal flow). */
  receive: undefined as ConsoleZoomReceive | undefined,
  /** A read-only caption (i18n key) — e.g. the bot-turn / card-actions viewer. */
  contextLabel: undefined as string | undefined,
  /** A prominent role status pill (i18n key) — «ПОЛУЧЕННАЯ КАРТА» / «ИСТОЧНИК ДОБОРА». */
  statusLabel: undefined as string | undefined,
  /** Present ⇔ L3 swaps the paired cards (single-card reveal: received ⇄ source). */
  swap: undefined as ConsoleZoomSwap | undefined,
  /** MANDATORY: no B / X / Esc / backdrop dismissal (single-card reveal). */
  mandatory: false,
  /** The «ПОЛУЧЕНО N» count in the viewer bar (single-card reveal). 0 = hidden. */
  receivedCount: 0,
  /** A static source chip (i18n label + translated name) for a non-card source. */
  sourceInfo: undefined as {label: string, name: string} | undefined,
  /** Present ⇔ R3 browses the discard pile (single-card fullscreen reveal). */
  discards: undefined as (() => void) | undefined,
  /** Present ⇔ the viewer browses a search's discard pile: the reason per card (index → verdict). */
  discardVerdictAt: undefined as ((index: number) => DrawDiscardVerdict | undefined) | undefined,
  /** Open/close choreography source (see ZoomOrigin). */
  origin: {kind: 'none'} as ZoomOrigin,
  /** The availability panel's viewing context (explicit opener opt-in). */
  availability: undefined as ConsoleZoomAvailabilityContext | undefined,
  /** Present ⇔ the viewer is an INSPECT DOSSIER (ПРАВИЛА / СТАТИСТИКА tabs). */
  inspect: undefined as ConsoleZoomInspect | undefined,
  /** The active dossier tab (default ПРАВИЛА — X keeps its familiar meaning). */
  inspectTab: 'rules' as ConsoleZoomInspectTab,
  /** The PLAYED-TABLE provenance resolver (index → plate), if any. */
  provenanceAt: undefined as ((index: number) => ConsoleZoomProvenance | undefined) | undefined,
  /** Present ⇔ A sends a delegate to the resolution on screen. */
  vote: undefined as ConsoleZoomVote | undefined,
  /** The position rides the footer, not a counter above the card. */
  counterInFooter: false,
  /** The parliament a resolution scene reads outside a game (see ConsoleZoomExtra). */
  parliament: undefined as ConsoleZoomParliament | undefined,
  /** The target dossier resolver (index → dossier), when the cards are targets of a step. */
  targetAt: undefined as ((index: number) => PlayedTargetDossier | undefined) | undefined,
  /** Stops listening for the end of whoever lent the verbs. */
  offOwner: undefined as (() => void) | undefined,
});

/** The verbs stand for as long as their owner does (`LentVerb`); a viewer that was held for a take nobody can serve any more may be closed. */
function lendVerbs(owner: FlowScope | undefined): void {
  consoleCardZoom.offOwner?.();
  consoleCardZoom.offOwner = undefined;
  if (owner !== undefined) {
    consoleCardZoom.offOwner = owner.onEnd(() => {
      consoleCardZoom.offOwner = undefined;
      consoleCardZoom.select = undefined;
      consoleCardZoom.action = undefined;
      consoleCardZoom.vote = undefined;
      consoleCardZoom.receive = undefined;
      consoleCardZoom.swap = undefined;
      consoleCardZoom.discards = undefined;
      consoleCardZoom.mandatory = false;
    });
  }
}

/** The provenance plate for the card currently on screen (undefined = the
 *  viewer was not opened from the played table). */
export function consoleZoomProvenance(): ConsoleZoomProvenance | undefined {
  return consoleCardZoom.provenanceAt?.(consoleCardZoom.index);
}

/** Open the fullscreen viewer on `cards[index]` (list = what's on screen). */
export function openConsoleCardZoom(cards: ReadonlyArray<ZoomCard>, index: number, select?: ConsoleZoomSelect, action?: ConsoleZoomAction, extra?: ConsoleZoomExtra): void {
  if (cards.length === 0) {
    return;
  }
  const at = Math.min(Math.max(index, 0), cards.length - 1);
  consoleCardZoom.cards = cards;
  consoleCardZoom.index = at;
  consoleCardZoom.card = cards[at];
  consoleCardZoom.select = select;
  consoleCardZoom.action = action;
  consoleCardZoom.receive = extra?.receive;
  consoleCardZoom.contextLabel = extra?.contextLabel;
  consoleCardZoom.statusLabel = extra?.statusLabel;
  consoleCardZoom.swap = extra?.swap;
  consoleCardZoom.mandatory = extra?.mandatory === true;
  consoleCardZoom.receivedCount = extra?.receivedCount ?? 0;
  consoleCardZoom.sourceInfo = extra?.sourceInfo;
  consoleCardZoom.discards = extra?.discards;
  consoleCardZoom.discardVerdictAt = extra?.discardVerdictAt;
  consoleCardZoom.origin = extra?.origin ?? {kind: 'none'};
  consoleCardZoom.availability = extra?.availability;
  consoleCardZoom.inspect = extra?.inspect;
  consoleCardZoom.inspectTab = 'rules'; // every open starts on ПРАВИЛА
  const provenance = extra?.provenance;
  consoleCardZoom.provenanceAt = provenance === undefined ? undefined :
    typeof provenance === 'function' ? provenance : () => provenance;
  consoleCardZoom.vote = extra?.vote;
  consoleCardZoom.counterInFooter = extra?.counterInFooter === true;
  consoleCardZoom.parliament = extra?.parliament;
  consoleCardZoom.targetAt = extra?.target;
  lendVerbs((select ?? action ?? extra?.vote ?? extra?.receive)?.owner);
}

/** Switch the inspect dossier tab (LB/RB). No-op outside an inspect context. */
export function setConsoleZoomInspectTab(tab: ConsoleZoomInspectTab): void {
  if (consoleCardZoom.inspect !== undefined) {
    consoleCardZoom.inspectTab = tab;
  }
}

/** The viewer navigated — keep the module mirror in sync. */
export function navigateConsoleCardZoom(card: ZoomCard, index: number): void {
  consoleCardZoom.card = card;
  consoleCardZoom.index = index;
}

/**
 * RE-POINT the OPEN viewer to a different single card + bridges WITHOUT
 * re-running the open choreography (the single-card reveal swap: received ⇄
 * source). The dialog stays mounted (`card` never goes undefined, so the
 * shell's undefined→defined open watcher never fires); the caller crossfades
 * the stage via `CardZoomModal.runSwap`. `origin` / `mandatory` / `receivedCount`
 * / `sourceInfo` / `discards` are preserved (stable across the swap — so R3
 * still peeks the pile while viewing the source); `select`/`action`/
 * `contextLabel` stay cleared (a reveal is never a selection/action context).
 */
export function repointConsoleCardZoom(card: ZoomCard, opts: {receive?: ConsoleZoomReceive, swap?: ConsoleZoomSwap, statusLabel?: string, availability?: ConsoleZoomAvailabilityContext}): void {
  consoleCardZoom.card = card;
  consoleCardZoom.cards = [card];
  consoleCardZoom.index = 0;
  consoleCardZoom.receive = opts.receive;
  consoleCardZoom.swap = opts.swap;
  consoleCardZoom.statusLabel = opts.statusLabel;
  // The availability context is the OPENER's verdict about the card it
  // opened; a re-point shows a DIFFERENT card (received ⇄ source), so a
  // carried-over context would silently paint the previous card's viewing
  // intent onto the new one. The caller RE-STATES it per repoint: the swap
  // back to the RECEIVED card re-attaches the draw voice, the swap to the
  // SOURCE (an informational inspect) passes nothing and stays silent.
  consoleCardZoom.availability = opts.availability;
}

export function closeConsoleCardZoom(): void {
  consoleCardZoom.card = undefined;
  consoleCardZoom.cards = [];
  consoleCardZoom.index = 0;
  consoleCardZoom.select = undefined;
  consoleCardZoom.action = undefined;
  consoleCardZoom.receive = undefined;
  consoleCardZoom.contextLabel = undefined;
  consoleCardZoom.statusLabel = undefined;
  consoleCardZoom.swap = undefined;
  consoleCardZoom.mandatory = false;
  consoleCardZoom.receivedCount = 0;
  consoleCardZoom.sourceInfo = undefined;
  consoleCardZoom.discards = undefined;
  consoleCardZoom.discardVerdictAt = undefined;
  consoleCardZoom.origin = {kind: 'none'};
  consoleCardZoom.availability = undefined;
  consoleCardZoom.inspect = undefined;
  consoleCardZoom.inspectTab = 'rules';
  consoleCardZoom.provenanceAt = undefined;
  consoleCardZoom.vote = undefined;
  consoleCardZoom.counterInFooter = false;
  consoleCardZoom.parliament = undefined;
  consoleCardZoom.targetAt = undefined;
  lendVerbs(undefined);
}
