/**
 * @console-shared LIVE — console native stands on this file, so it is NOT covered
 * by the desktop-UI deprecation. Full quality bar applies (tests, guards, i18n).
 * Before changing it, check the console consumers in docs/DESKTOP_DEPRECATION_AUDIT.md.
 */
import {reactive, ref, shallowRef, watch} from 'vue';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {Color} from '@/common/Color';
import {NotificationModel, LiveNotification, NotificationKind, MAX_VISIBLE_TRANSIENT, NOTIFICATION_PRIORITY, NOTIFICATION_TTL} from './notificationTypes';
import {ImpactSign} from './notificationSemantics';
import {notificationFeedModeState} from './notificationFeedMode';
import {quickToastAllowed} from './notificationFeedPolicy';
import {notificationContentModeState} from './notificationContentMode';
import {presentedContent} from './notificationContentPolicy';
import {
  currentBlockReason,
  isNotificationDeliveryBlocked,
  onForegroundFreed,
  registerFlowHoldSupplier,
} from '@/client/components/presentation/presentationFlow';
import {activeAnimationHoldDetails, activeAnimationHoldLabels, activeAnimationHoldWaits, holdWaitsForPlayer, playerOwnedHolds} from '@/client/components/presentation/animationHold';
import {FrameWatch, watchFrames} from '@/client/console/kernel/frameWitness';
import {submitInFlight} from '@/client/console/session/pressState';
import {PendingQueueSummary, pendingQueueSummary} from '@/client/components/presentation/presentationPolicy';
import {ackBotTurn} from '@/client/components/marsbot/botTurnAck';
import {invariantBroken} from '@/client/diagnostics/invariant';
import {pageNow} from '@/client/console/kernel/flowClock';

/**
 * notificationState — the module-level reactive NotificationCenter store.
 *
 * WHY module scope (mirrors `journalState` / `playedCardsViewState`): the layer
 * is mounted at App level so the `:key="playerkey"` remount on every server
 * response can't tear it down, and the seen-set / queue / live cards must
 * survive that remount too. The Vue surface (`NotificationLayer.vue`) only
 * READS this store + drives the lifecycle through these functions; the pure
 * mappers (`notificationModel.ts`) produce the models.
 *
 * Two channels:
 *  - `turn` — the SINGLETON your-turn / action-required card (persistent until
 *    the prompt resolves). `waitingFor` is one thing, so only one is live.
 *  - `transient` — the feed of normal / important / warning cards (capped at
 *    {@link MAX_VISIBLE_TRANSIENT}; the overflow waits in `queue`).
 */

export type NotificationSettings = {
  /** Master switch. */
  enabled: boolean;
  /** Show ordinary root-event feed cards. */
  showNormal: boolean;
  /** Show important highlights (generation / pass / milestone / award). */
  showImportant: boolean;
  /** Show the your-turn / action-required card. */
  showTurn: boolean;
  /** Show hostile cards (the viewer lost something to another player). */
  showNegative: boolean;
};

type NotificationStore = {
  turn: LiveNotification | undefined;
  transient: Array<LiveNotification>;
  queue: Array<NotificationModel>;
  /**
   * The PREPARATION stage — upstream of the FIFO queue. A root-event model
   * whose causal chain the server reports as STILL OPEN (`openEventCorrelations`
   * — pending deferred actions / a pending sub-prompt inside the action) waits
   * here, keyed by correlationId, and is REBUILT from the fresh stream on every
   * diff. It enters the queue only when the chain closes, so the first visible
   * frame always carries the COMPLETE semantics (sign, hero, source) — the
   * atomic-presentation contract. Not part of the FIFO: an event still being
   * computed has no delivery position yet.
   */
  preparing: Map<number, NotificationModel>;
  /** When each preparing entry started waiting (epoch ms) — the ceiling net. */
  preparingSince: Map<number, number>;
  /**
   * A turn-card id the player explicitly acknowledged — kept hidden until the
   * prompt CHANGES (a new id), so a re-asserted same-turn card doesn't reappear.
   */
  dismissedTurnId: string | undefined;
  /** Root `correlationId`s already processed (so they never re-pop). */
  seenRootIds: Set<number>;
  /** Correlation ids whose VIEWER-LOSS was already surfaced (separate id space). */
  seenNegativeIds: Set<number>;
  /** String keys of public card reveals already surfaced (separate id space). */
  seenRevealIds: Set<string>;
  /** Whether the initial seed (no-spam-on-load) has run. */
  seeded: boolean;
  /** Last generation observed — drives the "new generation" highlight. */
  lastGeneration: number | undefined;
  /** Colours already announced as passed this generation. */
  passedSeen: Set<string>;
  /**
   * Transient cards whose LEAVE animation is still playing. The card leaves
   * `transient` at dismiss time but its DOM exits over the next few hundred
   * ms — a consumer that must wait for the feed to FINISH (the mandatory-
   * action first presentation) waits on this too, so a plate can never rise
   * over a card that is still animating out. Maintained by the layer's
   * transition hooks (event-driven, never a timer).
   */
  leaving: number;
  settings: NotificationSettings;
  /**
   * The LOCAL (viewing) player's colour — what the feed-mode policy compares
   * `affects` against. Set by the layer from `playerView.thisPlayer` on every
   * update; NEVER the active player (during a bot's or an opponent's turn the
   * two differ, and filtering by the active player is exactly the bug the
   * policy forbids). `undefined` (pre-first-update) fails open.
   */
  viewerColor: Color | undefined;
};

export const notificationState = reactive<NotificationStore>({
  turn: undefined,
  transient: [],
  queue: [],
  preparing: new Map<number, NotificationModel>(),
  preparingSince: new Map<number, number>(),
  dismissedTurnId: undefined,
  seenRootIds: new Set<number>(),
  seenNegativeIds: new Set<number>(),
  seenRevealIds: new Set<string>(),
  seeded: false,
  lastGeneration: undefined,
  passedSeen: new Set<string>(),
  leaving: 0,
  settings: {
    enabled: true,
    showNormal: true,
    showImportant: true,
    showTurn: true,
    showNegative: true,
  },
  viewerColor: undefined,
});

/** Keep the feed-mode policy pointed at the LOCAL viewer (layer update path). */
export function setNotificationViewer(color: Color | undefined): void {
  notificationState.viewerColor = color;
}

let warningSeq = 0;

function settingAllows(kind: NotificationKind, sign: ImpactSign = 'neutral'): boolean {
  const s = notificationState.settings;
  if (!s.enabled) {
    return false;
  }
  switch (kind) {
  case 'your-turn':
  case 'action-required':
    return s.showTurn;
  case 'negative':
    return s.showNegative;
  case 'important':
    return s.showImportant;
  case 'warning':
    return true; // warnings are always allowed when enabled
  case 'normal':
  default:
    // «Show ordinary notifications» filters NOISE, never signal: a card whose
    // SIGN is personal (the viewer GAINED something from another player's
    // action) rides kind 'normal' but is exactly as unmissable as a loss —
    // which the 'negative' kind already exempts. Turning the ordinary feed
    // off used to silence gains while losses kept presenting (asymmetric,
    // and the 2026-09-04 audit's hole C).
    return s.showNormal || sign !== 'neutral';
  }
}

/**
 * The feed-MODE gate — the ONE call site of the central filter policy
 * (`notificationFeedPolicy.quickToastAllowed`). Only the transient toast feed
 * asks it; the singleton turn card (`setTurn`) deliberately never does — a
 * mandatory prompt is not noise, whatever the mode.
 */
function feedModeAllows(model: NotificationModel): boolean {
  return quickToastAllowed(model, notificationFeedModeState.mode, notificationState.viewerColor);
}

/**
 * THE CONTENT GATE (TR59 «ОДИН ВЗГЛЯД») — what a card CARRIES under the player's content mode, decided at the one
 * moment a model becomes VISIBLE (here and in `promoteFromQueue`). A queued model keeps its whole content, so a mode
 * change reaches the next card; a visible one is never re-rendered in place (ITERATION 3).
 */
function presentable(model: NotificationModel): NotificationModel {
  return presentedContent(model, notificationContentModeState.mode, notificationState.viewerColor);
}

function knownId(id: string): boolean {
  return notificationState.turn?.id === id ||
    notificationState.transient.some((n) => n.id === id) ||
    notificationState.queue.some((n) => n.id === id);
}

/** Is a notification with this id anywhere in the presentation (visible or
 *  queued)? Public for liveness checks (staged bot commits). */
export function notificationKnownId(id: string): boolean {
  return knownId(id);
}

/**
 * How long a NON-EMPTY queue may stay undelivered behind an ANIMATION block
 * before it is delivered anyway. Every real cinematic is a few seconds; twelve
 * is far past any of them and far short of the 35 s hold ceiling — which, as
 * production proved, does not help at all when the leaking flag is re-raised
 * faster than it expires.
 */
export const QUEUE_STARVATION_MS = 12_000;

/** What the holds behind a starved queue say of themselves — WHO holds and for what (the label alone names no cause). */
function holdsSay(): string {
  const details = activeAnimationHoldDetails();
  return details.length === 0 ? '' : ` — ${details.join(' · ')}`;
}

/**
 * When the current undelivered backlog started waiting BEHIND AN ANIMATION (undefined = flowing, or held by something
 * a player is looking at). The escape's twelve seconds are an ANIMATION's — the clock of the thing it bounds (freeze
 * zero, stage 1): it used to start with ANY block, so a backlog that stood a minute behind a surface the player was
 * reading was «held behind an ANIMATION hold for over 12000ms» the tick a cinematic began, delivered over that
 * cinematic's first frames and filed as its leak (the bottle's monkey, seed `fz5` · `sagitta-start`, 2026-11-18:
 * «leaked hold: hand-delivery» over a hand delivery that had stood under five seconds).
 *
 * …WITH WHAT THE PAGE PAINTED OVER THAT SAME SPAN (`frameWitness.watchFrames`, from the moment the clock starts): «the
 * page was not painting» is a verdict over the WHOLE twelve seconds. It used to be read off the supervisor's last
 * one-second look — where a single frame gap over half a second reads «starved» — so one GC pause in the second the
 * escape fired turned a leaked hold into an honest end (the tier audit of 2026-11-18, row 4).
 */
let queueBlocked: {since: number, painted: FrameWatch} | undefined;

function clearQueueBlocked(): void {
  queueBlocked?.painted.stop();
  queueBlocked = undefined;
}

/**
 * WHO STANDS BEHIND A STARVED QUEUE, WITH THEIR AGES (pure) — and whether it is a SUCCESSION: some hold stands, and
 * none of them has itself stood the escape's bound. The bound is one animation's lifetime; a chain of scenes each
 * within its own is no leak of the one that happens to stand at the twelfth second. And one hold may stand over a
 * whole chain by itself: its age is then its STEP's (`movedAt` — the flow came to another step), #415.
 */
export function starvationHolds(
  waits: ReadonlyArray<{label: string, scope: string, since: number, movedAt?: number}>, now: number,
  waitsForPlayer?: (label: string) => string | undefined,
): {ages: string, succession: boolean, owned?: string} {
  const stood = (w: {since: number, movedAt?: number}): number => now - Math.max(w.since, w.movedAt ?? w.since);
  const oldest = waits.reduce((most, w) => Math.max(most, stood(w)), 0);
  // …AND THE MIXED CASE: the holds that DID stand the bound all wait for the player, and whatever stands beside them
  // is a scene younger than the bound. Neither rule alone covered it — «every hold waits for the player» was refused
  // by the young scene, «a succession» by the old hold — and the line called both «leaked» (the counting pass of
  // whole games, 2026-11-24 — game 618: a score share thirteen seconds behind a tile that waited for a board the
  // player kept covered by the sitting, beside the sitting's own beat 0.8 s old).
  const old = waits.filter((w) => stood(w) >= QUEUE_STARVATION_MS);
  const reasons = old.map((w) => {
    const why = waitsForPlayer?.(w.label);
    return why === undefined ? undefined : `${w.label}: ${why}`;
  });
  const owned = old.length > 0 && reasons.every((reason) => reason !== undefined) ? reasons.join(' · ') : undefined;
  return {
    ages: waits.map((w) => `${w.label}[${w.scope}] ${(Math.max(0, now - w.since) / 1000).toFixed(1)}s` +
      (w.movedAt === undefined ? '' : `, its step ${(Math.max(0, stood(w)) / 1000).toFixed(1)}s`)).join(', '),
    succession: waits.length > 0 && oldest < QUEUE_STARVATION_MS,
    ...(owned !== undefined ? {owned} : {}),
  };
}

/** Said once per starvation — and armed again the moment the queue FLOWS (it was armed again only at the endgame, so
 *  after one line every later leak of the same game printed nothing: the same audit row). */
let starvationWarned = false;

/**
 * Promote queued models into freed transient slots — HIGHEST priority first,
 * FIFO within a priority (`findIndex`-style stable pick). A no-op while the
 * presentation flow reports a blocking foreground (result modal / mandatory
 * choice / theater) — the queue drains the moment it clears.
 *
 * STARVATION ESCAPE. "The queue drains the moment it clears" is only true if
 * the blocker ever clears. A leaked animation hold froze it indefinitely — the
 * player watched «СОБЫТИЯ В ОЧЕРЕДИ» climb past +17 with nothing on screen — so
 * a backlog blocked by an `'animation'` reason for {@link QUEUE_STARVATION_MS}
 * is delivered ANYWAY, with a warn.
 *
 * Deliberately ONLY the animation reason: a result modal, a mandatory choice
 * and the theater all mean a PLAYER is looking at something and may legitimately
 * take minutes, and floating toasts over them would break the very serialization
 * this queue exists for. An animation has no player in the loop, so past a
 * bounded lifetime it is always a leak. A toast over a stuck scene is the honest
 * degraded mode; a permanently frozen queue is not.
 */
export function promoteFromQueue(): void {
  // FK — a surface standing in the card's corner: the backlog waits for it (no starvation escape — a PLAYER is
  // reading that surface, exactly like a result modal).
  if (notificationCornerTaken()) {
    return;
  }
  if (isNotificationDeliveryBlocked()) {
    if (notificationState.queue.length === 0) {
      clearQueueBlocked();
      return;
    }
    // (A block that is NOT an animation's is a player's time: the escape's clock does not run under it, and starts
    // from nothing when an animation takes the block over.)
    if (currentBlockReason() !== 'animation') {
      clearQueueBlocked();
      return;
    }
    const now = pageNow();
    if (queueBlocked === undefined) {
      queueBlocked = {since: now, painted: watchFrames()};
      return;
    }
    if (now - queueBlocked.since < QUEUE_STARVATION_MS) {
      return;
    }
    // …AND THE ESCAPE's CLOCK IS THE PAGE's PAINT, as a hold's ceiling is (`animationHold.whenPaintedCeilingDue` — CI's
    // autopilot on `4d74b4f9a0`, game 570: a tab hidden twelve seconds under the sitting's verdict, the backlog
    // delivered «anyway» over a page nobody was looking at). On a page that gave the animations less than the bound,
    // nothing has leaked yet and nobody would read a toast: the backlog waits for the page to paint.
    if (queueBlocked.painted.starved() !== undefined && queueBlocked.painted.motionMs() < QUEUE_STARVATION_MS) {
      return;
    }
    if (!starvationWarned) {
      starvationWarned = true;
      // WHO OWNS THE WAIT decides what the line is (FREEZE ZERO, stage 1). «An animation has no player in the loop» —
      // the premise of this escape — is false of a hold that says it waits on the player (a score share whose token
      // waits for a board the player keeps covered): the delivery at the bound is then the DESIGNED degraded mode,
      // said as such (counted, never an event). A hold nobody is waited for is the leak it always was.
      const owned = playerOwnedHolds();
      // …and A PAGE THAT IS NOT PAINTING ends no animation at all (behind another window, a hidden tab): every hold on
      // it outlives twelve seconds, and none of them leaked — read over the whole span the queue stood blocked.
      // …and A SCENE THE PLAYER'S OWN PRESS ARMED WAITS FOR THE SERVER while its answer is on the wire (a lost one is a minute: the fleet stood before its
      // colony, and a card's news was held «behind a leaked hold» — the gate's wire6, 2027-01-02). The answer has its own bound, and the scene its ceiling.
      const starved = queueBlocked.painted.starved() ?? (submitInFlight() ? 'the answer to the press is on the wire, and its scene waits for it' : undefined);
      if (owned !== undefined) {
        console.warn(
          `[notifications] ${notificationState.queue.length} queued event(s) held behind an ANIMATION ` +
          `hold for over ${QUEUE_STARVATION_MS}ms — delivering anyway${holdsSay()} (the holds wait for the player: ${owned})`);
      } else if (starved !== undefined) {
        console.warn(
          `[notifications] ${notificationState.queue.length} queued event(s) held behind an ANIMATION ` +
          `hold for over ${QUEUE_STARVATION_MS}ms — delivering anyway${holdsSay()} (planned: ${starved})`);
      } else {
        // …and A SUCCESSION OF SCENES IS NOT ONE LEAKED HOLD. The escape's clock runs for as long as SOME animation
        // blocks the queue — a city carried across the board, its landing, the card that then flies into the hand —
        // and the line named whichever hold happened to stand at the twelfth second as «leaked» (`hand-delivery`, under
        // a green `console-re-settlement`, the whole suite on CI 2026-11-22: a flight under a second old). «Past a
        // bounded lifetime it is always a leak» is a statement about ONE animation's lifetime: when no standing hold
        // has itself stood the bound, nothing leaked — the delivery at the bound is the designed mode over a long
        // chain of honest scenes, and each hold keeps its OWN ceiling as its leak line. Every hold says its age.
        const {ages, succession, owned: oldOwned} = starvationHolds(activeAnimationHoldWaits(), now, holdWaitsForPlayer);
        if (oldOwned !== undefined) {
          console.warn(
            `[notifications] ${notificationState.queue.length} queued event(s) held behind an ANIMATION ` +
            `hold for over ${QUEUE_STARVATION_MS}ms — delivering anyway${holdsSay()} (the holds wait for the player: ${oldOwned} — ` +
            `beside scenes younger than the bound; ${ages})`);
        } else if (succession) {
          console.warn(
            `[notifications] ${notificationState.queue.length} queued event(s) held behind an ANIMATION ` +
            `hold for over ${QUEUE_STARVATION_MS}ms — delivering anyway${holdsSay()} (planned: a succession of scenes — ` +
            `no standing hold is itself older than the bound; ${ages})`);
        } else {
          console.warn(
            `[notifications] ${notificationState.queue.length} queued event(s) held behind an ANIMATION ` +
            `hold for over ${QUEUE_STARVATION_MS}ms — delivering anyway${holdsSay()} — standing ${ages || 'none'} (leaked hold: ` +
            `${activeAnimationHoldLabels().join(', ') || 'none named'})`);
        }
      }
    }
  } else {
    // THE QUEUE FLOWS: whatever starved it is over, and the next starvation is a new one to say.
    starvationWarned = false;
  }
  clearQueueBlocked();
  while (notificationState.transient.length < MAX_VISIBLE_TRANSIENT && notificationState.queue.length > 0) {
    let bestIdx = 0;
    notificationState.queue.forEach((n, i) => {
      if (n.priority < notificationState.queue[bestIdx].priority) {
        bestIdx = i;
      }
    });
    const next = notificationState.queue.splice(bestIdx, 1)[0];
    notificationState.transient.push({...presentable(next), expanded: false, presentedAt: pageNow()});
    armDecisionReadBeat();
  }
}

/*
 * ── THE DELIVERY GATE IS NOT A VISIBILITY GATE (the 2026-09-01 rework) ──────
 *
 * A presented notification is DELIVERED: from its first visible frame it may
 * leave only by its own timer or the player's explicit B. The presentation
 * blockers (a tile-placement animation, a reveal, the theater, a ceremony)
 * gate exactly ONE transition — queued → presented — and never touch the
 * already-active card.
 *
 * The old `holdVisibleTransient` (re-queue the visible cards when a blocker
 * OPENS) violated that contract twice over: a player animation yanked an
 * already-read card back behind «ДАЛЬШЕ +N», and — worse — the bot-turn card's
 * own delivery TRIGGERS the bot's tile animation (`deliverBotTurnVisual`), so
 * the very card explaining the tile evicted itself, then re-entered with a
 * fresh entrance and a restarted TTL: the «two versions of one event» defect.
 * It is deleted; the monotonic lifecycle (created → prepared → queued →
 * presented → dismissed/expired) has no backward edges.
 */

/** The forward-only lifecycle stages of a notification (documentation +
 *  regression-spec vocabulary; the store fields ARE the stages). */
export type NotificationLifecycleStage = 'preparing' | 'queued' | 'presented';

// ── The PREPARATION stage (atomic presentation) ─────────────────────────────

/**
 * How long a model may wait in PREPARING before it is released anyway (warn).
 * The open-correlation signal is server-authoritative, so a chain legitimately
 * held open by a slow human pick can take a while — but a leak (a correlation
 * that never closes) must not swallow the event forever. Mirrors the bounded-
 * hold philosophy everywhere else in this console.
 */
export const PREPARING_MAX_MS = 90_000;

/**
 * WHO keeps each open chain open — the server's named holders from the last coherent events read (a pending
 * deferred action's class, a player's prompt). Diagnostics only: the ceiling's warn names them, so a field log of a
 * leaked chain says what held it instead of «leaked open chain?» (PL-297 — the Ares planetary event held 90 s).
 */
let openCorrelationHolders: ReadonlyArray<{id: number, holder: string}> = [];

export function noteOpenCorrelationHolders(holders: ReadonlyArray<{id: number, holder: string}> | undefined): void {
  openCorrelationHolders = holders ?? [];
}

/** Stash (or refresh) a model whose causal chain is still open. */
export function stashPreparing(model: NotificationModel, now: number): void {
  if (model.correlationId === undefined) {
    return;
  }
  notificationState.preparing.set(model.correlationId, model);
  if (!notificationState.preparingSince.has(model.correlationId)) {
    notificationState.preparingSince.set(model.correlationId, now);
  }
}

/** Drop a preparing entry (the event was undone / superseded). */
export function dropPreparing(correlationId: number): void {
  notificationState.preparing.delete(correlationId);
  notificationState.preparingSince.delete(correlationId);
  anonymousHoldSaid.delete(correlationId);
}

/**
 * THE CLIENT's OWN HOLDERS of a chain (#282) — what holds a chain in PREPARING that the server does not name: the
 * applied view that is OLDER than the events read (`view-behind` — the transport has a newer view to bring), a view
 * NEWER than the read (`view-ahead` — the next read catches up), a view on a server that sends no read version
 * (`view`), the stream-skew guard (`skew`), the ring grace (`ring-grace`). The server's holders name the rest
 * (`noteOpenCorrelationHolders` — a pending deferred action, a player's prompt).
 */
export type ClientChainHolders = ReadonlyMap<number, ReadonlyArray<string>>;

/** The server's holders of the chain, read with the events (a pending deferred action, a player's prompt). */
function serverHoldersOf(corrId: number): Array<string> {
  return openCorrelationHolders.filter((h) => h.id === corrId).map((h) => h.holder);
}

/** The chains already said held with no holder (once per chain — the line is the contract's, not a heartbeat). */
const anonymousHoldSaid = new Set<number>();
// (The game screen's end takes the book down with the feed's own state — a rebuilt console says a new hold anew.)
sessionState('notification-anonymous-holds', () => anonymousHoldSaid.clear(), 413);

/**
 * Release every preparing model whose chain is NO LONGER open (or that hit
 * the {@link PREPARING_MAX_MS} ceiling — warned, never silent). Returns the
 * released models in first-held order; the caller pushes them through the
 * ordinary presentation pipeline.
 *
 * EVERY CHAIN HELD HAS A NAMED HOLDER (#282 — the field's «correlation 657 stayed open for over 90000ms … held by
 * unknown»: an applied view older than the events read held a chain the read had already closed, and nobody named it,
 * so the ceiling released it as a leak). A chain held with no name — neither the server's nor one of the client's
 * (`clientHolders`) — breaks the contract, and the game says so when it holds it, never ninety seconds later.
 */
export function takePreparedModels(openCorrelations: ReadonlySet<number>, now: number, clientHolders: ClientChainHolders = new Map()): Array<NotificationModel> {
  const released: Array<NotificationModel> = [];
  for (const [corrId, model] of notificationState.preparing) {
    const open = openCorrelations.has(corrId);
    const server = open ? serverHoldersOf(corrId) : [];
    const holders = open ? [...server, ...(clientHolders.get(corrId) ?? [])] : [];
    // WHO HOLDS IT DECIDES (freeze zero, stage 1 — a line's tier is decided by who owns the wait, never by a duration).
    // A chain the server names as held by a player's prompt is not leaked: a seat is being asked a question INSIDE
    // the action (the action menu never carries a chain — `Player.takeAction`), and the answer is that player's time.
    // Releasing its card would present half a story and FREEZE it — what the answer pays afterwards has no channel left
    // (the very loss the atomic gate exists against; the bottle's monkey, 2026-11-18 · `field-start-sbp-triton`: Ecology
    // Experts' own «play a card» step stood unanswered for a minute and a half, and its chain was called a leak). And it
    // SAYS NOTHING (the autopilot's zero bar — «a planned firing is debt», the owner 2026-11-25): a player thinking is the
    // game working.
    // …SO THE PLAYER's TIME IS GIVEN BACK AT EVERY PASS, never only at the ceiling (#282): the ceiling counts from the last
    // pass the player held the chain. A chain whose answer came and whose NEXT holder (a view still on its way —
    // `view-behind`) holds it a moment longer was released by the ceiling as a leak, the player's minute and a half
    // counted against the view's second.
    // (The SERVER's word decides it — a view that lists the same chain open only echoes the question the server asks.)
    // …AND WHAT QUEUES BEHIND THE QUESTION WAITS FOR THE SAME PLAYER: the server's queue is one, and it stands while the question does. Read as «ONLY a
    // prompt», Philares' second bonus, deferred behind the first, called the player's thinking a leak and froze the city's card half-told (314026).
    if (server.some((holder) => holder.startsWith('prompt:'))) {
      notificationState.preparingSince.set(corrId, now);
      continue;
    }
    // …AND A HOLD UNTIL THE EVENTS ARE READ IS BOUNDED BY THE READS (`notificationIngest.skewBook`: two more settle it), never by the clock: with the
    // network out nothing is read, and the first pass after it called the outage a leak — one read before the chain's own events came (314010).
    if (holders.length > 0 && holders.every((holder) => holder === 'skew')) {
      notificationState.preparingSince.set(corrId, now);
      continue;
    }
    const since = notificationState.preparingSince.get(corrId) ?? now;
    const overdue = now - since >= PREPARING_MAX_MS;
    if (open && !overdue) {
      if (holders.length === 0 && !anonymousHoldSaid.has(corrId)) {
        anonymousHoldSaid.add(corrId);
        invariantBroken('notifications:anonymous-hold',
          `correlation ${corrId} is held in preparation and nobody names its holder — neither the server's last read nor a holder of the client's`);
      }
      continue;
    }
    if (overdue && open) {
      // A chain held by anything else — a deferred action, a holder of the client's, nobody — is released at the
      // ceiling, by name (the class is its holders: `view-behind` there is a transport that did not bring the view).
      console.warn(
        `[notifications] correlation ${corrId} stayed open for over ${PREPARING_MAX_MS}ms — ` +
        'releasing its prepared notification anyway (leaked open chain?) — held by ' +
        (holders.length > 0 ? holders.join(', ') : 'unknown (no holders in the last read)'));
    }
    released.push(model);
    notificationState.preparing.delete(corrId);
    notificationState.preparingSince.delete(corrId);
    anonymousHoldSaid.delete(corrId);
  }
  return released;
}

/**
 * TIME THE PAGE COULD NOT READ IN is no part of a chain's ceiling: with the network out nobody can close the chain or bring the view that closed it. The first read
 * after a minute and a half of silence called the outage a leak and told half a story, one view apply before the whole of it (the pilot's game 315213).
 */
export function forgivePreparingSilence(ms: number): void {
  for (const [corrId, since] of [...notificationState.preparingSince]) {
    notificationState.preparingSince.set(corrId, since + ms);
  }
}

/** The correlation ids currently held in preparation (diff rebuild input). */
export function preparingIds(): Set<number> {
  return new Set(notificationState.preparing.keys());
}

/** The queue backlog, for the pending indicator (count + critical accent). */
export function pendingSummary(): PendingQueueSummary {
  return pendingQueueSummary(notificationState.queue);
}

/**
 * The player ACTED (submitted an input) — playing on implicitly acknowledges
 * any visible flow-holding card (the compact AI-turn notification): it is
 * dismissed so the follow-up prompt of the submit is never held behind it.
 * The journal keeps the turn replayable; queued (not yet shown) cards stay.
 */
export function acknowledgeFlowHoldingCards(): void {
  const holding = notificationState.transient.filter((n) => n.holdsFlow === true);
  for (const n of holding) {
    // Playing on IS one of the "notification finished" signals — soft-ack the
    // bot turn (mirrors NotificationLayer.onDismiss) BEFORE removing the card,
    // so the server doesn't keep extending the NEXT paced bot turn waiting on an
    // ack that would otherwise never arrive (the card is gone from the UI, but a
    // raw `dismiss` never told the server). `ackBotTurn` no-ops on a missing key.
    ackBotTurn(n.botTurnKey);
    dismiss(n.id);
  }
}

/**
 * The player opened the journal (the canonical event center) — the queued
 * ordinary cards are already fully visible there, so drop them instead of
 * replaying stale toasts afterwards. Gameplay-critical items are KEPT: hostile
 * losses, flow-holding AI-turn cards AND any card whose sign is PERSONAL for
 * the viewer (a gain from another player's action) — a personal delta must
 * present, not be something to be discovered by reading the feed.
 */
export function drainQueueToJournal(): void {
  notificationState.queue = notificationState.queue.filter(
    (n) => n.kind === 'negative' || n.holdsFlow === true || n.sign !== 'neutral');
}

/**
 * Push one transient (negative/normal/important/warning) card. De-duped by id.
 * Delivery is GATED by the presentation flow: while a blocking foreground item
 * is up, the card waits in the FIFO queue (never dropped).
 *
 * A PRESENTED card is never evicted — not even by a higher-priority arrival.
 * The old eviction (a hostile loss shoved the visible ordinary card back into
 * the queue, to re-present later with a fresh entrance and a fresh lifetime)
 * was a backward edge in the lifecycle: the player watched a card they were
 * reading vanish and return. Priority now acts ONLY inside the queue
 * (`promoteFromQueue` picks the highest-priority waiter) — a critical card
 * waits out at most one card's remaining lifetime, which the monotonic
 * delivery contract deems the smaller cost.
 */
export function pushTransient(model: NotificationModel): void {
  if (!settingAllows(model.kind, model.sign) || !feedModeAllows(model) || knownId(model.id)) {
    return;
  }
  if (isNotificationDeliveryBlocked() || notificationCornerTaken() || notificationState.transient.length >= MAX_VISIBLE_TRANSIENT) {
    notificationState.queue.push(model);
    return;
  }
  notificationState.transient.push({...presentable(model), expanded: false, presentedAt: pageNow()});
  armDecisionReadBeat();
}

export function pushMany(models: ReadonlyArray<NotificationModel>): void {
  for (const m of models) {
    pushTransient(m);
  }
}

/** Set / replace / clear the singleton turn card. */
export function setTurn(model: NotificationModel | undefined): void {
  if (model === undefined) {
    notificationState.turn = undefined;
    notificationState.dismissedTurnId = undefined; // no prompt → forget any ack
    return;
  }
  if (!settingAllows(model.kind)) {
    notificationState.turn = undefined;
    return;
  }
  // A DIFFERENT prompt than the one acknowledged → the ack no longer applies.
  if (notificationState.dismissedTurnId !== undefined && notificationState.dismissedTurnId !== model.id) {
    notificationState.dismissedTurnId = undefined;
  }
  if (notificationState.dismissedTurnId === model.id) {
    notificationState.turn = undefined; // acknowledged this turn — stay hidden
    return;
  }
  const current = notificationState.turn;
  if (current !== undefined && current.id === model.id) {
    // Same kind of prompt — update content in place WITHOUT re-triggering the
    // entrance animation (the keyed <Transition> only animates on id change).
    notificationState.turn = {...model, expanded: current.expanded};
  } else {
    notificationState.turn = {...model, expanded: false};
  }
}

/** Raise a transient warning card. */
export function pushWarning(text: string): void {
  warningSeq++;
  pushTransient({
    id: `warn:${warningSeq}`,
    kind: 'warning',
    variant: 'warning',
    priority: NOTIFICATION_PRIORITY['warning'],
    sign: 'neutral',
    importance: 'attention',
    typeLabelKey: 'Problem',
    prompt: text,
    pills: [],
    detailCount: 0,
    generation: notificationState.lastGeneration ?? 0,
    ttl: NOTIFICATION_TTL['warning'],
    persistent: false,
    createdAt: Date.now(),
  });
}

export function dismiss(id: string): void {
  if (notificationState.turn?.id === id) {
    // Acknowledge this turn card — hide it AND remember the id so the next
    // update's setTurn doesn't re-assert the same prompt. It returns naturally
    // when the prompt changes to a different id.
    notificationState.turn = undefined;
    notificationState.dismissedTurnId = id;
    return;
  }
  const idx = notificationState.transient.findIndex((n) => n.id === id);
  if (idx !== -1) {
    notificationState.transient.splice(idx, 1);
    promoteFromQueue();
    return;
  }
  const qIdx = notificationState.queue.findIndex((n) => n.id === id);
  if (qIdx !== -1) {
    notificationState.queue.splice(qIdx, 1);
  }
}

export function toggleExpanded(id: string): void {
  if (notificationState.turn?.id === id) {
    notificationState.turn.expanded = !notificationState.turn.expanded;
    return;
  }
  const n = notificationState.transient.find((x) => x.id === id);
  if (n !== undefined) {
    n.expanded = !n.expanded;
  }
}

export function setExpanded(id: string, expanded: boolean): void {
  if (notificationState.turn?.id === id) {
    notificationState.turn.expanded = expanded;
    return;
  }
  const n = notificationState.transient.find((x) => x.id === id);
  if (n !== undefined) {
    n.expanded = expanded;
  }
}

/** Clear all transient + queued cards (keeps the turn card + seen-set). */
export function clearTransient(): void {
  notificationState.transient = [];
  notificationState.queue = [];
  notificationState.preparing = new Map<number, NotificationModel>();
  notificationState.preparingSince = new Map<number, number>();
  anonymousHoldSaid.clear();
  notificationState.leaving = 0;
  clearQueueBlocked();
  starvationWarned = false;
}

// ── The feed's SETTLED signal (the ordinary-notification boundary) ──────────

/**
 * Elements whose leave START was counted — the end hook decrements only a
 * counted element, so an unbalanced hook pair (or a reset racing a live leave)
 * can never drive `leaving` negative or double-count one card.
 */
const leaveTracked = new WeakSet<Element>();

/** A transient card's DOM exit began (the layer's @before-leave). */
export function noteNotificationLeaveStart(el: Element): void {
  if (!leaveTracked.has(el)) {
    leaveTracked.add(el);
    notificationState.leaving++;
  }
}

/** …and finished or was cancelled (@after-leave / @leave-cancelled). */
export function noteNotificationLeaveEnd(el: Element): void {
  if (leaveTracked.has(el)) {
    leaveTracked.delete(el);
    notificationState.leaving = Math.max(0, notificationState.leaving - 1);
  }
}

/**
 * THE ORDINARY-NOTIFICATION FEED IS COMPLETELY FINISHED: nothing on screen,
 * nothing queued behind a blocker, and no card still animating out. The e2e
 * readiness probe's «quiet» — and NO LONGER the boundary a pending MANDATORY
 * action's first presentation waits behind: that waits for the visible card's
 * read beat only (`notificationFeedReadForDecision`, PL-290 — the whole feed in
 * front of a decision was a 20 s queue). Notifications never queue behind a
 * pending mandatory action, and a mandatory action never enters this feed.
 *
 * The singleton `turn` card is deliberately NOT part of the answer: it mirrors
 * `waitingFor` itself, so it stands exactly as long as the pending decision
 * does — waiting on it would deadlock the presentation forever.
 */
export function notificationsSettled(): boolean {
  return notificationState.transient.length === 0 &&
    notificationState.queue.length === 0 &&
    notificationState.leaving === 0;
}

// ── The DECISION READ BEAT (the feed is never a queue in front of a decision) ─

/**
 * How long a card must have been ON SCREEN before a pending mandatory decision may present beside it.
 *
 * ⚠ A DECISION DOES NOT WAIT FOR THE FEED'S TAIL (2026-10-14, PL-290). The first presentation of a mandatory beat
 * used to wait for the WHOLE feed (`notificationsSettled`): nothing visible, nothing queued. The feed is serialized
 * (one card at a time) and its cards live 5–13 s, so every event of the closing turn stood IN FRONT of the decision —
 * measured on the field's own table (two humans + MarsBot, the last generation): «Бот сыграл Электростанция» 5 s,
 * «Бот спасовал» 5 s, «player2 спасовал» 9.6 s, and only then «Выполнить финальное озеленение» — 23 s after the
 * prompt had reached the client, with nothing on screen to say why (the field report «долгая задержка перед
 * промтом на финальное озеленение»; the between-generations draft waited the same way every generation).
 *
 * The plate never covers a toast (it is a top card on the board home; a toast claims B, the plate A), so what the
 * decision owes the feed is ONE thing: the card the player is looking at gets a beat to be read. The queue behind it
 * keeps presenting BESIDE the standing plate — the lifecycle's existing «once presented, later cards show beside it».
 */
export const DECISION_READ_BEAT_MS = 1500;

/** Bumped once a visible card's read beat has run out — the reactive edge `notificationFeedReadForDecision` rides. */
const decisionReadBeatClock = reactive({tick: 0});

function armDecisionReadBeat(): void {
  // A RELEASE: a decision waiting beside the feed re-asks on this tick — it comes at its time, or when the game screen
  // leaves (the kernel's guaranteed release).
  consoleSessionScope().guarantee(DECISION_READ_BEAT_MS + 30, 'a visible notification\'s read beat', () => {
    decisionReadBeatClock.tick++;
  });
}

/**
 * MAY A PENDING DECISION PRESENT BESIDE THE FEED NOW? Every VISIBLE card has been on screen for its read beat and
 * none is EXPANDED (the player is reading one in detail). The queue is NOT a term — it presents beside the plate.
 * Vacuously true over an empty screen.
 */
export function notificationFeedReadForDecision(now: number = pageNow()): boolean {
  void decisionReadBeatClock.tick;
  return notificationState.transient.every((n) => !n.expanded && now - (n.presentedAt ?? 0) >= DECISION_READ_BEAT_MS);
}

// ── Presentation-flow wiring (module init) ──────────────────────────────────
// The orchestrator never imports this store (acyclic graph): it learns about
// the visible flow-holding card via the injected supplier, and this store
// reacts to foreground transitions via the subscriptions below.
/** The real supplier — exported so tests that override it can restore it. */
export function notificationFlowHoldSupplier(): boolean {
  return notificationState.transient.some((n) => n.holdsFlow === true);
}
registerFlowHoldSupplier(notificationFlowHoldSupplier);
// Deliberately NO onForegroundBlocked subscription: a blocker opening gates
// only the NEXT delivery (pushTransient / promoteFromQueue already ask
// isNotificationDeliveryBlocked). The already-presented card stays — see the
// delivery-gate contract above.
onForegroundFreed(() => promoteFromQueue());

/*
 * ── THE CARD'S CORNER (P53 · ledger FK — «КАРТОЧКА В СВОЕЙ ПОЛОСЕ») ─────────
 * The card stands in the top-right corner of the central opening, and some surfaces stand THERE too: a full-bleed
 * inspection (the card / party dossier viewer — its «ДОСТУП» block sat under the party-effect card, PL-680). While one
 * stands, a NEW card is not delivered over it: it waits in the queue, whose tail «ДАЛЬШЕ +N» is the beacon (announce,
 * never open — the foreign-decision law), and it presents the moment the surface leaves. A card ALREADY delivered stays
 * (the delivery contract). The shell registers what takes the corner; nothing does in a spec.
 */
// The holder is REACTIVE (invariant 17): the layer's `cornerYield` computed first evaluates before the shell registers
// its probe — read off a plain `let`, it cached the default «false» forever and the feed never yielded (FL, caught by
// the Pluto stand).
const cornerProbe = shallowRef<() => boolean>(() => false);
/**
 * …and the surfaces that CLAIM the corner themselves (FL — the received-cards reveal standing in the opening on its
 * own: the component knows whether it is embedded or parked; the shell's computeds are never read from here — a
 * sync read of them at the shell's mount, before its suppliers registered, latched their caches and broke the Pluto
 * discard's embedding).
 */
const cornerClaims = reactive(new Set<string>());

function cornerTakenNow(): boolean {
  return cornerProbe.value() || cornerClaims.size > 0;
}

// The free edge re-drives the queue in the same tick the corner empties (no frame of an empty corner) — one watcher
// for both sources, armed once at module init.
watch(cornerTakenNow, (taken) => {
  if (!taken) {
    promoteFromQueue();
  }
}, {flush: 'sync'});

/** The shell: what stands in the card's corner right now (reactive reads only). */
export function registerNotificationCornerProbe(probe: () => boolean): () => void {
  cornerProbe.value = probe;
  return () => {
    if (cornerProbe.value === probe) {
      cornerProbe.value = () => false;
    }
  };
}

/**
 * THE CARD STANDS UNDER THE PLATE THAT ASKS. The announce of a decision («ПОКУПКА · Ⓐ Открыть») is centred in the opening and may be as wide as it:
 * a card delivered beside it covered the one word the plate is for (the census of 2026-12-27). The plate says where its foot is (px of the screen,
 * 0 — no plate), and the layer hangs its cards from there.
 */
const plateFoot = ref(0);
export function noteNotificationPlateFoot(px: number): void {
  plateFoot.value = px;
}
export function notificationPlateFoot(): number {
  return plateFoot.value;
}

/** A surface claims (or releases) the card's corner while it stands there. */
export function claimNotificationCorner(owner: string, on: boolean): void {
  if (on) {
    cornerClaims.add(owner);
  } else {
    cornerClaims.delete(owner);
  }
}

/** Is the card's corner taken by a surface the player is reading? */
export function notificationCornerTaken(): boolean {
  return cornerTakenNow();
}

/**
 * The feed mode CHANGED — re-check the QUEUED (not-yet-shown) models against
 * the new mode, so a card waiting behind a blocker never presents under a
 * setting the player has already left. VISIBLE cards are deliberately kept:
 * an on-screen toast finishes its own lifecycle instead of vanishing under
 * the player's eyes (the setting change usually happens from the settings
 * surface anyway). Switching back to 'all' replays nothing — a filtered
 * model never entered the presentation and its root id is already in the
 * seen-set, so it cannot re-pop.
 *
 * A DROPPED bot-turn card is soft-ACKED (there is no toast left whose finish
 * would ever ack it — mirrors the player's own skip gesture). Its half of the
 * staged-commit timeline is NOT delivered here: the queue mutation wakes the
 * staging module's own liveness watcher, which advances the timeline from the
 * FRONT only — delivering a dropped turn out of order from here could commit
 * a whole buffered batch ahead of a still-queued card's presentation.
 */
export function reconcileQueueWithFeedMode(): void {
  const kept: Array<NotificationModel> = [];
  for (const model of notificationState.queue) {
    if (feedModeAllows(model)) {
      kept.push(model);
      continue;
    }
    ackBotTurn(model.botTurnKey);
  }
  if (kept.length !== notificationState.queue.length) {
    notificationState.queue = kept;
  }
}

watch(() => notificationFeedModeState.mode, () => reconcileQueueWithFeedMode());

/** Full reset (game end / layer teardown for a different game). */
export function resetNotifications(): void {
  notificationState.viewerColor = undefined; // the next game's layer re-sets it
  notificationState.turn = undefined;
  notificationState.dismissedTurnId = undefined;
  notificationState.transient = [];
  notificationState.queue = [];
  notificationState.preparing = new Map<number, NotificationModel>();
  notificationState.preparingSince = new Map<number, number>();
  notificationState.seenRootIds = new Set<number>();
  notificationState.seenNegativeIds = new Set<number>();
  notificationState.seenRevealIds = new Set<string>();
  notificationState.seeded = false;
  notificationState.lastGeneration = undefined;
  notificationState.passedSeen = new Set<string>();
  // A layer torn down mid-leave never fires its @after-leave — zero the count
  // so a NEXT game's settled signal cannot inherit a phantom exit. (A late
  // hook for an already-reset element is absorbed by the WeakSet pairing.)
  notificationState.leaving = 0;
}
