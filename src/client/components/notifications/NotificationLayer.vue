<!--
@console-shared LIVE — console native stands on this file, so it is NOT covered
by the desktop-UI deprecation. Full quality bar applies (tests, guards, i18n).
Before changing it, check the console consumers in docs/DESKTOP_DEPRECATION_AUDIT.md.
-->
<template>
  <Teleport to="body">
    <div class="notifications-layer"
         :class="{'notifications-layer--journal-open': journalOpen, 'notifications-layer--corner-yield': cornerYield}"
         :style="{'--con-plate-foot': `${plateFoot}px`}"
         aria-live="polite">
      <!-- Pinned singleton turn card (your turn / action required) — kept above
           the transient feed so a mandatory prompt is never crowded out.
           P16: NOT rendered in console mode at all — the console shell has
           its own pending-decision surfaces (task frames + the amber chip). -->
      <Transition name="notification-pop">
        <NotificationCard
          v-if="turn !== undefined && !consoleEnabled"
          :key="turn.id"
          :notification="turn"
          :players="players"
          :viewer-color="viewerColor"
          @dismiss="onDismiss"
          @toggle="onToggle"
          @cta="onCta"
          @cta-secondary="onSecondaryCta"
          @cancel="onCancel" />
      </Transition>

      <!-- Transient feed (normal / important / warning). P16: ONE brain, two
           shells — console mode swaps the PRESENTATION to the console-native
           card (same model/props; it only ever emits dismiss). -->
      <!-- The leave hooks feed the feed's SETTLED signal (notificationsSettled):
           a mandatory action's first presentation waits for the LAST card's exit
           animation too, so a plate can never rise over a card still leaving. -->
      <TransitionGroup name="notification-pop" tag="div" class="notifications-layer__stack"
                       @before-leave="onCardLeaveStart"
                       @after-leave="onCardLeaveEnd"
                       @leave-cancelled="onCardLeaveEnd">
        <component
          :is="cardComponent"
          v-for="n in transient"
          :key="n.id"
          :notification="n"
          :players="players"
          :viewer-color="viewerColor"
          @dismiss="onDismiss"
          @toggle="onToggle"
          @cta="onCta"
          @cta-secondary="onSecondaryCta" />
      </TransitionGroup>

      <!-- CONSOLE pending-queue TAIL: a quiet service chip riding UNDER the
           stack — visually bound to the surface whose backlog it counts,
           never a centre-stage banner competing with the event being read.
           CONTEXTUAL by contract: it exists ONLY under an active card («after
           the current one there are N more») and leaves WITH it — with no
           active card the backlog signal is the top-bar event glyph instead
           (ConsoleStatusStrip), never this chip floating alone in a corner.
           Informational only (the cards advance FIFO on their own); the
           critical accent marks a hostile loss / AI turn waiting. -->
      <Transition name="notification-pop">
        <div v-if="consoleEnabled && transient.length > 0 && pending.count > 0"
             class="con-notifq"
             :class="{'con-notifq--critical': pending.critical}"
             role="status"
             :aria-label="$t('Pending events')">
          <span class="con-notifq__dot" aria-hidden="true"></span>
          <span v-i18n>Next up</span>
          <span class="con-notifq__count">+{{ pending.count }}</span>
        </div>
      </Transition>

      <!-- Pending-queue indicator: a quiet clickable pill under the feed —
           events are waiting their FIFO turn behind the active foreground
           item. Click → open the journal (the canonical event center); the
           queued ordinary cards are dropped there, critical ones stay.
           Desktop only — the console feed shows the tail chip above. -->
      <Transition name="notification-pop">
        <button v-if="!consoleEnabled && pending.count > 0"
                class="notif-pending"
                :class="{'notif-pending--critical': pending.critical}"
                type="button"
                :aria-label="$t('Pending events')"
                @click="onPendingClick">
          <span class="notif-pending__dot" aria-hidden="true"></span>
          <span class="notif-pending__count">+{{ pending.count }}</span>
          <span class="notif-pending__label" v-i18n>Pending events</span>
        </button>
      </Transition>
    </div>
  </Teleport>
</template>

<script setup vapor lang="ts">
import {computed, onBeforeUnmount, onMounted, PropType, ref, watch} from 'vue';
import {paths} from '@/common/app/paths';
import {ACTION_MENU_FIRST_TITLE} from '@/common/inputs/actionMenuTitles';
import {apiUrl} from '@/client/utils/runtimeConfig';
import {Color} from '@/common/Color';
import {Phase} from '@/common/Phase';
import {LogMessage} from '@/common/logs/LogMessage';
import {GameEvent} from '@/common/events/GameEvent';
import {PlayerViewModel, PublicPlayerModel} from '@/common/models/PlayerModel';
import {PlayerInputModel} from '@/common/models/PlayerInputModel';
import {journalState, openJournalToEvent} from '@/client/components/journal/journalState';
import {NotificationCtaAction, NotificationModel} from '@/client/components/notifications/notificationTypes';
import {
  buildTurnNotification,
  buildGenerationNotification,
  buildPassNotification,
  buildTerraformingCompleteNotification,
} from '@/client/components/notifications/notificationModel';
import {applyNotificationDiff, resetNotificationIngest} from '@/client/components/notifications/notificationIngest';
import type {ReadVersion} from '@/client/components/notifications/notificationIngest';
import {
  observeTerraformingProgress,
  resetTerraformingCelebration,
  terraformingCelebrationState,
} from '@/client/components/gameProgress/terraformingCelebration';
import {resetScaleBonusClaimsSeen} from '@/client/components/board/scaleBonusClaimState';
import {observeMaCeremony, resetMaCeremony} from '@/client/components/ma/maCeremonyState';
import {observeQuestCeremony, resetQuestCeremony} from '@/client/console/parliament/questCeremony';
import {isPlayerPanelVisible} from '@/client/components/overview/turnHandoffState';
import {openRevealViewer} from '@/client/components/notifications/revealViewerState';
import {startRealtimePoller} from '@/client/components/realtime/realtimePoller';
import {realtimePollIntervalMs} from '@/client/components/realtime/realtimeService';
import {
  notificationState,
  pushTransient,
  setTurn,
  setNotificationViewer,
  dismiss,
  toggleExpanded,
  resetNotifications,
  pendingSummary,
  drainQueueToJournal,
  promoteFromQueue,
  noteNotificationLeaveStart,
  noteNotificationLeaveEnd,
  noteOpenCorrelationHolders,
  notificationCornerTaken,
  notificationPlateFoot,
} from '@/client/components/notifications/notificationState';
import {PendingQueueSummary} from '@/client/components/presentation/presentationPolicy';
import {currentBlockReason, isNotificationDeliveryBlocked} from '@/client/components/presentation/presentationFlow';
import {notificationFeedModeState} from '@/client/components/notifications/notificationFeedMode';
import {ensureBotPresentationLiveness, openBotTurnReviewByKey} from '@/client/components/marsbot/marsBotPresentation';
import {resetBotStaging} from '@/client/components/marsbot/marsBotStagedCommits';
import {resetMarsBotArchive} from '@/client/components/marsbot/marsBotTurnArchive';
import {closeBotTurnReview} from '@/client/components/marsbot/botTurnReviewState';
import {ackBotTurn, setBotAckViewer} from '@/client/components/marsbot/botTurnAck';
import NotificationCard from '@/client/components/notifications/NotificationCard.vue';
import {notificationBus} from '@/client/components/notifications/notificationBus';
import ConsoleNotificationCard from '@/client/components/console/ConsoleNotificationCard.vue';
import {consoleModeState} from '@/client/console/consoleModeState';
import {$t} from '@/client/directives/i18n';
import {vI18n} from '@/client/directives/vDirectives';

const POLL_INTERVAL_MS = 2200;

/**
 * NotificationLayer — the App-level NotificationCenter surface. Mounted as a
 * sibling of <player-home> (like the journal) so the `:key="playerkey"` remount
 * can't tear it down; reads the module-level `notificationState` and drives the
 * lifecycle. The data SOURCE is the journal's own per-generation streams
 * (`/api/game/logs` + `/api/game/journal-events`) diffed by `correlationId`,
 * plus the client's `waitingFor` / generation / passed-players signals. No
 * server change — `correlationId` is already the stable root-event id.
 *
 * A light poll catches opponent actions during phases where the viewer's
 * playerView doesn't refresh (simultaneous research / draft), mirroring the
 * journal's own live-poll.
 */
defineOptions({name: 'NotificationLayer'});
const props = defineProps({
  playerView: {
    type: Object as PropType<PlayerViewModel>,
    required: true,
  },
});

let logsAbort: AbortController | undefined;
let eventsAbort: AbortController | undefined;
let stopPoller: (() => void) | undefined;
// A1 (docs/PERFORMANCE_AUDIT.md): the last (gameAge:undoCount) version the
// update()-path fetched for. The log/event streams can only grow when the
// game advanced, so a playerView re-commit that did NOT advance the game
// (structural-sharing re-swap, same-state repoll, a PoV read) must not
// re-run the 2 network fetches + full diff.
const lastFetchVersion = ref<string | undefined>(undefined);

const turn = computed(() => {
  return notificationState.turn;
});
const transient = computed(() => {
  return notificationState.transient;
});
/** P16: one brain, two shells — the console posture swaps the card. */
const consoleEnabled = computed((): boolean => {
  return consoleModeState.enabled;
});
const cardComponent = computed(() => {
  return consoleEnabled.value ? ConsoleNotificationCard : NotificationCard;
});
const players = computed((): ReadonlyArray<PublicPlayerModel> => {
  return props.playerView.players;
});
const journalOpen = computed((): boolean => {
  return journalState.open;
});
/** FL — a surface stands in the card's corner (a full-bleed inspection, the received-cards reveal's head): the
 *  feed yields to the opening's BOTTOM-right corner — the journal-open precedent (a delivered card stays, it
 *  only moves out of the way), and new cards wait in the queue meanwhile. */
const cornerYield = computed((): boolean => {
  return notificationCornerTaken();
});
/** Where the cards hang from (`notificationPlateFoot`). Taken when the first card comes and moved only DOWN while any stands: a plate that rises
 *  pushes them under itself, a plate that leaves lets them stay — a card never jumps up under the eye. */
const plateFoot = ref(0);
watch([() => transient.value.length, notificationPlateFoot] as const, ([cards, foot], before) => {
  if (cards > 0) {
    plateFoot.value = (before[0] ?? 0) === 0 ? foot : Math.max(plateFoot.value, foot);
  }
}, {immediate: true});
const pending = computed((): PendingQueueSummary => {
  return pendingSummary();
});
const viewerColor = computed((): Color => {
  return props.playerView.thisPlayer.color;
});
const generation = computed((): number => {
  return props.playerView.game.generation;
});

function update(): void {
  // Keep the bot-turn ack helper pointed at the current viewer (it POSTs the
  // soft ack when a bot-turn notification finishes — see onDismiss).
  setBotAckViewer(props.playerView.id);
  // …and the feed-mode filter at the LOCAL viewer's colour (thisPlayer —
  // never the active player, which differs during opponents'/bot turns).
  setNotificationViewer(viewerColor.value);
  // Game over: the endgame experience owns the screen — silence everything.
  if (props.playerView.game.phase === Phase.END) {
    setTurn(undefined);
    return;
  }
  // Presentation-flow self-heal: drain the queue whenever the foreground
  // is free. The blocked→free transition watcher is the primary driver;
  // this covers the degenerate case of a blocker opening AND closing
  // within one tick (invisible to the watcher). No-op while blocked.
  promoteFromQueue();
  // Staged bot commits liveness: a staging window whose pending cards all
  // left the presentation (queue-dismissed, never shown) would never
  // drain — commit the buffered authoritative state. No-op otherwise.
  ensureBotPresentationLiveness();
  const now = Date.now();
  // 1) Turn signal (synchronous — the highest-priority card). "Your turn"
  // announces ONLY at the START of a fresh turn: the action menu titled
  // 'Take your first action' (NOT 'Take your next action', the continuation
  // after a sub-prompt / a 2nd action), AND only when the turn was actually
  // handed off — NOT when the viewer is the lone non-passed player repeating
  // turns. This is a STRUCTURAL signal (title + passedPlayers), robust to the
  // server not always emitting a waitingFor-cleared update between turns
  // (which made the old transition-tracking show "your turn" only every other
  // turn).
  const waitingFor = props.playerView.waitingFor;
  const isFirstAction = waitingFor?.type === 'or' && titleText(waitingFor) === ACTION_MENU_FIRST_TITLE;
  const freshTurn = isFirstAction && !isLonePlayer();
  if (notificationState.settings.showTurn) {
    let turnModel = buildTurnNotification(waitingFor, {generation: generation.value, createdAt: now, freshTurn});
    // Start-of-turn is now a change of interface STATE on the active
    // player's CARD (TurnHandoffLayer), not a toast — suppress the
    // `your-turn` card whenever that card can present it (desktop, panel
    // on-screen, tab visible). It stays as a FALLBACK only when the player
    // card can't be seen (panel hidden / narrow layout / inactive tab). The
    // `action-required` card (a mandatory sub-prompt) is a different concern
    // and always toasts.
    if (turnModel?.kind === 'your-turn' && isPlayerPanelVisible()) {
      turnModel = undefined;
    }
    setTurn(turnModel);
  } else {
    setTurn(undefined);
  }
  // 2) Generation / pass highlights (from the public game model).
  handleGenerationAndPass(now);
  // 2b) Terraforming completed (Temperature + Oxygen + Oceans first maxed).
  // (The old standalone scale-bonus toast is GONE: a claim rides the
  // claiming action's own correlation — the server logs it inside the live
  // scope — so it presents as part of that action's/turn's story, never as
  // a detached late announcement with the zone's imperative rule text.)
  handleTerraformingComplete(now);
  // 2d) Milestone/award post-confirm ceremony — fires ONLY when the fresh
  // view proves the viewer's OWN armed claim/fund resolved (both shells
  // watch the shared nonce; a lost race / rejection drops the arm).
  observeMaCeremony(props.playerView, now);
  // 2e) The chairman quest completed by ANOTHER seat — the milestone family's remote strip, in the quest's own style.
  observeQuestCeremony(props.playerView, now);
  // 3) Root-event feed (async). A1: gate the network fetch on a
  // (gameAge, undoCount) change — the streams can't have grown otherwise, so
  // a re-commit at the same version is a no-op fetch. The 2.2s poller
  // (mounted) stays the UNCONDITIONAL fallback for simultaneous phases
  // (research / draft) where opponents advance a gameAge the viewer's own
  // stale playerView hasn't caught up to yet.
  const version = `${props.playerView.game.gameAge}:${props.playerView.game.undoCount}`;
  if (version !== lastFetchVersion.value) {
    lastFetchVersion.value = version;
    void fetchAndDiff();
  }
}
// The one-shot "Terraforming complete" event — detected from the
// AUTHORITATIVE public game state (server-computed parameters +
// isTerraformed), seeded silently on first load / reconnect (an
// already-terraformed game shows only the persistent markers, never the
// cinematic) and fired exactly once on the live transition. The shared
// celebration module drives the HUD's persistent state (the gold rail at
// 100 %, the final-generation marker); in CONSOLE mode the presentation is
// the terraformed SCENE on the real planet (TR70 — `terraformedScene.ts`,
// armed in the transport's apply block off the server's `isTerraformed`),
// so the desktop card is not pushed there.
function handleTerraformingComplete(now: number): void {
  const fresh = observeTerraformingProgress(props.playerView);
  if (!fresh) {
    return;
  }
  if (!consoleEnabled.value) {
    // Deliberately NOT gated on journalOpen — like a hostile loss, the
    // single biggest announcement of the game must not be missed.
    pushTransient(buildTerraformingCompleteNotification(
      terraformingCelebrationState.celebrationGeneration,
      terraformingCelebrationState.celebrationFinal,
      now));
  }
}
function titleText(waitingFor: PlayerInputModel): string | undefined {
  const t = waitingFor.title;
  return typeof t === 'string' ? t : t?.message;
}
// True when the viewer is the ONLY player who hasn't passed — their repeated
// turns are not a hand-off, so "your turn" should not re-announce each one.
function isLonePlayer(): boolean {
  const passed = props.playerView.game.passedPlayers ?? [];
  const active = players.value.filter((p) => !passed.includes(p.color));
  return active.length === 1 && active[0].color === viewerColor.value;
}
function handleGenerationAndPass(now: number): void {
  const gen = generation.value;
  // Generation went backwards → a different game / a load was opened in the
  // same session. Drop the stale seen-set so old correlationIds can't
  // suppress the new game (and re-seed silently — no spam).
  if (notificationState.lastGeneration !== undefined && gen < notificationState.lastGeneration) {
    resetNotifications();
    resetTerraformingCelebration(); // same boundary — a different game opened in-session
    resetMaCeremony();
    resetQuestCeremony();
    resetMarsBotArchive(); // stale turn scripts belong to the previous game
    // …and the review RENDERS from that archive: left open across the
    // boundary it holds the foreground ('turn-theater') over a game it can
    // no longer describe, and nothing else in the client ever closes it.
    closeBotTurnReview();
    resetBotStaging(); // a stale staging window must not swallow the new game's commits
    resetScaleBonusClaimsSeen(); // the new game's scale-bonus chips seed their own baseline
    lastFetchVersion.value = undefined; // A1: force a re-seed fetch for the new game
    resetNotificationIngest(); // …and a full re-diff for it too
  }
  const canToast = notificationState.seeded && !journalOpen.value && notificationState.settings.showImportant;
  if (notificationState.lastGeneration === undefined) {
    notificationState.lastGeneration = gen; // seed, no toast
  } else if (gen > notificationState.lastGeneration) {
    notificationState.lastGeneration = gen;
    notificationState.passedSeen = new Set<string>(); // passes reset each generation
    // Console-native replaces the "new generation" toast with the top-HUD
    // flip-swap of the generation value itself (ConsoleFlipValue) — the
    // number announces its own change, no card. Desktop keeps the toast.
    if (canToast && !consoleEnabled.value) {
      pushTransient(buildGenerationNotification(gen, now));
    }
  }
  const passed = props.playerView.game.passedPlayers ?? [];
  for (const color of passed) {
    const key = `${gen}:${color}`;
    if (notificationState.passedSeen.has(key)) {
      continue;
    }
    notificationState.passedSeen.add(key);
    // Console-native has no pass CARD (TR59 decision 9): the status strip's «СПАСОВАЛ» pill already says it, the
    // journal keeps the line — a card for it was one more toast in front of the ones that touch the player.
    if (canToast && color !== viewerColor.value && !consoleEnabled.value) {
      pushTransient(buildPassNotification(color, gen, now));
    }
  }
}
async function fetchAndDiff(): Promise<void> {
  const id = props.playerView.id;
  if (id === undefined) {
    return;
  }
  const generationNow = generation.value;
  logsAbort?.abort();
  eventsAbort?.abort();
  const logsAbortNow = new AbortController();
  const eventsAbortNow = new AbortController();
  logsAbort = logsAbortNow;
  eventsAbort = eventsAbortNow;
  try {
    // meta=1: the events response carries the open-correlation set captured
    // in the SAME server read — the coherent pair the atomic gate needs.
    // The playerView's copy comes from a THIRD moment (the transport's last
    // apply) and may be older than the fetched streams; it stays only as
    // the degraded-mode fallback for a server without meta support.
    const [messages, eventsPayload] = await Promise.all([
      fetch(`${apiUrl(paths.API_GAME_LOGS)}?id=${id}&generation=${generationNow}`, {signal: logsAbortNow.signal})
        .then((r) => r.json() as Promise<ReadonlyArray<LogMessage> | null>),
      fetch(`${apiUrl(paths.API_GAME_JOURNAL_EVENTS)}?id=${id}&generation=${generationNow}&meta=1`, {signal: eventsAbortNow.signal})
        .then((r) => r.json() as Promise<{
          events: ReadonlyArray<GameEvent>; openEventCorrelations: ReadonlyArray<number>; openEventCorrelationHolders?: ReadonlyArray<{id: number, holder: string}>;
          gameAge?: number; undoCount?: number;
        } | ReadonlyArray<GameEvent> | null>),
    ]);
    let events: ReadonlyArray<GameEvent> = [];
    let coherentOpen: ReadonlyArray<number> | undefined;
    let readVersion: ReadVersion | undefined;
    if (eventsPayload !== null) {
      if ('events' in eventsPayload) {
        events = eventsPayload.events;
        coherentOpen = eventsPayload.openEventCorrelations;
        noteOpenCorrelationHolders(eventsPayload.openEventCorrelationHolders);
        // …and WHEN the server served it (#282): the applied view holds a chain this read closed only while it is older.
        if (typeof eventsPayload.gameAge === 'number' && typeof eventsPayload.undoCount === 'number') {
          readVersion = {gameAge: eventsPayload.gameAge, undoCount: eventsPayload.undoCount};
        }
      } else {
        events = eventsPayload; // an older server answered the bare array
      }
    }
    applyDiff(messages ?? [], events, generationNow, coherentOpen, readVersion);
  } catch (e) {
    // Aborted fetch (a newer one superseded it) or a transient network blip —
    // ignore; the next update / poll will reconcile.
  }
}
function applyDiff(messages: ReadonlyArray<LogMessage>, events: ReadonlyArray<GameEvent>, generation: number, coherentOpen?: ReadonlyArray<number>, readVersion?: ReadVersion): void {
  // The consumer's whole decision core lives in notificationIngest.ts
  // (extracted so the delivery orchestration is testable against a real
  // game across real update sequences) — this component only feeds it the
  // fetched payload + the current view signals.
  applyNotificationDiff({
    messages,
    events,
    generation,
    undoCount: props.playerView.game.undoCount,
    openEventCorrelations: coherentOpen ?? props.playerView.game.openEventCorrelations,
    // …and the APPLIED view's own open-set: a chain it still lists as open is held until the view catches up.
    viewOpenCorrelations: props.playerView.game.openEventCorrelations,
    // …held only while that view is behind the read (#282 — `viewHeldChains`).
    ...(readVersion !== undefined ? {readVersion} : {}),
    viewVersion: {gameAge: props.playerView.game.gameAge, undoCount: props.playerView.game.undoCount},
    cardReactions: props.playerView.game.cardReactions,
    viewerColor: viewerColor.value,
    journalOpen: journalOpen.value,
    now: Date.now(),
    // The persistent delivery ledger key — what lets an app restart tell
    // «old news» from «landed or queued while I was away».
    ledgerKey: props.playerView.id,
  });
}
function onDismiss(id: string): void {
  // A finished bot-turn notification (manual close OR TTL expiry) is one of
  // the three "notification finished" signals — soft-ack it so the server
  // needn't extend the next paced bot turn on this client. Look the key up
  // BEFORE dismiss removes the card. Best-effort; deduped; never gates.
  const notification = notificationState.transient.find((n) => n.id === id);
  if (notification?.botTurnKey !== undefined) {
    ackBotTurn(notification.botTurnKey);
  }
  dismiss(id);
}
// The transient stack's leave hooks — the feed's SETTLED signal counts a
// card as "still presenting" through its whole exit animation.
function onCardLeaveStart(el: Element): void {
  noteNotificationLeaveStart(el);
}
function onCardLeaveEnd(el: Element): void {
  noteNotificationLeaveEnd(el);
}
function onToggle(id: string): void {
  toggleExpanded(id);
}
function onCta(notification: NotificationModel): void {
  performCta(notification.cta?.action, notification);
}
function onSecondaryCta(notification: NotificationModel): void {
  performCta(notification.secondaryCta?.action, notification);
}
function performCta(action: NotificationCtaAction | undefined, notification: NotificationModel): void {
  switch (action) {
  case 'open-journal':
    if (notification.correlationId !== undefined) {
      openJournalToEvent(notification.correlationId, notification.generation);
    } else {
      // Cards without a root event (generation / terraforming-complete):
      // the journal itself is the destination.
      journalState.open = true;
    }
    dismiss(notification.id);
    break;
  case 'focus-actions':
    // Your turn acknowledged — draw the eye to the action area, then hide
    // the card for the remainder of THIS turn (it returns when the turn
    // changes — see notificationState.setTurn / dismissed-turn handling).
    notificationBus.focusActions.emit();
    dismiss(notification.id);
    break;
  case 'go-to-action':
    // Best-effort: surface the pending mandatory prompt (restore a minimized
    // modal / reveal the board). The card itself clears when the prompt
    // resolves, so it is NOT dismissed here.
    if (journalOpen.value) {
      journalState.open = false;
    }
    notificationBus.goToAction.emit();
    break;
  case 'open-parliament':
    // THE OBJECT, not the record: the Mars Parliament reads as it stands
    // now. Nothing is replayed there — the beats belonged to the player
    // whose quest it was.
    if (journalOpen.value) {
      journalState.open = false;
    }
    notificationBus.openParliament.emit();
    dismiss(notification.id);
    break;
  case 'inspect-resolution':
    // THE SOURCE, not the record: the enacted resolution's own inspector
    // (party column, rules, standing) — the same viewer the Parliament's X opens.
    if (notification.effectSource?.kind === 'resolution') {
      notificationBus.inspectResolution.emit(notification.effectSource.resolution);
    }
    dismiss(notification.id);
    break;
  case 'view-reveal':
    if (notification.reveal !== undefined) {
      openRevealViewer(notification.reveal);
    }
    dismiss(notification.id); // the viewer is now the focus; journal keeps the record
    break;
  case 'expand-theater':
    // The compact bot-turn card opens the «Разбор хода» review of the SAME
    // archived script. The review flips open before the card is dismissed,
    // so the next queued card can't sneak under it.
    openBotTurnReviewByKey(notification.botTurnKey);
    break;
  case 'dismiss':
  default:
    dismiss(notification.id);
    break;
  }
}
// The calm "Cancel" affordance on a cancellable pending placement. The actual
// cancel is submitted by PlayerHome (which owns the WaitingFor ref) — the card
// is NOT dismissed here; it clears when the server resolves the prompt.
function onCancel(_notification: NotificationModel): void {
  notificationBus.cancel.emit();
}
// The pending pill: open the journal — the canonical event center. The
// journalOpen watcher then drops the queued ordinary cards (they are all
// visible in the journal); critical items stay queued and present later.
function onPendingClick(): void {
  journalState.open = true;
}

// Any server response replaces the playerView object — re-evaluate turn /
// generation / pass synchronously and refresh the event diff.
watch(() => props.playerView, (): void => {
  update();
}, {deep: false});
// Opening the journal (by hand or via the pending pill) makes every queued
// ordinary card redundant — the journal IS the event center. Drop them
// (critical items stay queued); see drainQueueToJournal.
watch(() => journalOpen.value, (open: boolean): void => {
  if (open) {
    drainQueueToJournal();
  }
});

onMounted((): void => {
  // READ-ONLY e2e/diagnostics probe (the `__conColonyDiag` idiom): why a card
  // that the SERVER logged never reached the screen. The feed has four places
  // a model can legitimately stop — the atomic PREPARING gate, the seed's
  // «old news» rule, the feed-mode filter and the presentation block — and
  // from the outside all four read as «no notification arrived».
  (window as unknown as Record<string, unknown>).__conNotifDiag = () => ({
    seeded: notificationState.seeded,
    feedMode: notificationFeedModeState.mode,
    blocked: isNotificationDeliveryBlocked(),
    blockReason: currentBlockReason(),
    live: notificationState.transient.map((n) => ({corr: n.correlationId, sign: n.sign, kind: n.kind})),
    queued: notificationState.queue.map((m) => ({corr: m.correlationId, sign: m.sign, kind: m.kind})),
    preparing: [...notificationState.preparing.entries()].map(([corr, held]) => ({corr, gen: held.generation})),
    turn: notificationState.turn?.kind ?? null,
    seenRoots: [...notificationState.seenRootIds].slice(-12),
  });
  update();
  // Refetch on every realtime wake (game change) + a lengthened fallback
  // while WS is healthy; falls back to the safe poll rate when WS is down.
  stopPoller = startRealtimePoller(() => {
    void fetchAndDiff();
  }, POLL_INTERVAL_MS, realtimePollIntervalMs);
});
onBeforeUnmount((): void => {
  delete (window as unknown as Record<string, unknown>).__conNotifDiag;
  if (stopPoller !== undefined) {
    stopPoller();
    stopPoller = undefined;
  }
  logsAbort?.abort();
  eventsAbort?.abort();
});
</script>
