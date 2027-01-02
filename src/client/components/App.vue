<template>
  <div :class="'topmost-'+screen">
    <!--
      Dev-only visual stands, deep-linked by URL for e2e / visual verification
      (?cubePlayground / ?premiumCardsPlayground / ?lorePlayground). The menu
      door is the admin-only «Playground» hub (ConsolePlaygroundHub); both
      doors mount the SAME console-native stand chassis (pad scroll, section
      jumps, no native scrollbar). B here exits to the main menu.
    -->
    <ConsolePlaygroundStand v-if="showCubePlayground" standalone titleKey="Player cubes showcase" sectionSelector=".cube-playground__section-head" @close="closePlaygroundDeepLink">
      <PlayerCubePlayground embedded />
    </ConsolePlaygroundStand>
    <ConsolePlaygroundStand v-if="showPremiumCardsPlayground" standalone titleKey="Premium cards showcase" @close="closePlaygroundDeepLink">
      <PremiumCardsPlayground embedded />
    </ConsolePlaygroundStand>
    <ConsolePlaygroundStand v-if="showLorePlayground" standalone titleKey="Card lore showcase" sectionSelector=".lore-playground__caption" @close="closePlaygroundDeepLink">
      <CardLorePlayground embedded />
    </ConsolePlaygroundStand>
    <!-- The Turmoil Redux resolutions stand (?resolutionsPlayground) — interactive, so it takes the pad first (`padTarget`). -->
    <ConsolePlaygroundStand v-if="showResolutionsPlayground" standalone titleKey="Redux resolutions showcase" :padTarget="resolutionsPlaygroundTarget" @close="closePlaygroundDeepLink">
      <ConsoleResolutionsPlayground ref="resolutionsPg" embedded />
    </ConsolePlaygroundStand>
    <!-- The campaign tenders stand (?tendersPlayground) — interactive too (the catalog cursor, the simulated table). -->
    <ConsolePlaygroundStand v-if="showTendersPlayground" standalone titleKey="Tenders showcase" :padTarget="tendersPlaygroundTarget" @close="closePlaygroundDeepLink">
      <ConsoleTendersPlayground ref="tendersPg" embedded />
    </ConsolePlaygroundStand>
    <!--
      Game-screen atmosphere backdrop. Mounted ONLY on the in-game screen
      (player-home) — start / create / load / the-end
      each have their own backdrop styling and don't want the layered
      space scene. `v-if` keeps DOM cost zero outside game screens.
      The component itself uses `position: fixed; z-index: -50..-44`
      so it sits behind all UI without affecting layout / hitbox.
    -->
    <GameAtmosphere v-if="screen === 'player-home'" />
    <!-- SCENE TRANSITION SURFACE: covers the deliberate game-boundary reload,
         the boot fetch AND the destination's whole readiness window (the
         scene-transition director decides the reveal — never route
         resolution alone). Hosts the fullscreen-restore prompt and the
         error/retry state. Above everything (its own z). -->
    <transition name="con-load-fade">
      <ConsoleLoadingScreen v-if="loadingScreenState.active" />
    </transition>
    <!-- APP BOOT LOADER: premium launch screen + GPU shader warm-up, shown once
         per session over everything (its own z=13000), then fades out. -->
    <transition name="boot-fade">
      <AppBootLoader v-if="bootWarmupState.active" />
    </transition>
    <section>
      <dialog id="alert-dialog" class="alert-dialog">
        <form method="dialog">
          <p id="alert-title" class="title" v-i18n>Error with input</p>
          <p id="alert-dialog-message"></p>
          <menu class="dialog-menu centered-content">
            <button id="alert-dialog-button" class="btn btn-lg btn-primary">OK</button>
          </menu>
        </form>
      </dialog>
    </section>
    <div class="main-container">
      <!--
        Pre-game screens are console-native shells — state-based pad
        navigation, own command bar, no DOM-focus dependence. The desktop
        counterparts (premium menu / premium create / the upstream create
        form) were cut in desktop-removal wave 3; paths.NEW_GAME now lands
        in the same console creator as paths.NEW_GAME_PREMIUM.
      -->
      <!-- A deep-linked dev stand IS the screen: the menu must not mount under
           it — registerConsoleIntentHandler is a single slot, and whichever of
           the two mounted last would own the pad (mount order is template
           order, so the MENU would win and drive itself invisibly). -->
      <console-main-menu
        v-if="screen === 'main-menu' && !playgroundDeepLinkActive"
      ></console-main-menu>
      <console-create-game
        v-else-if="screen === 'premium-create-game'"
      ></console-create-game>
      <!-- Campaign mode: the standalone Campaign Map screen (route маршрут +
           interlude + chronicle). The same component is embedded as a scene of
           the endgame workspace between missions. -->
      <console-campaign-map
        v-else-if="screen === 'campaign'"
      ></console-campaign-map>
      <start-screen v-else-if="screen === 'start-screen'"></start-screen>
      <load-game-form v-else-if="screen === 'load'"></load-game-form>
      <game-home
        v-else-if="screen === 'game-home' && game !== undefined"
        :game="game"
      ></game-home>
      <!--
        No-remount update model (docs/REMOUNT_ANIMATION_REWORK_DESIGN.md, Phase 1):
        the game subtree is NOT keyed on `playerkey` — a fresh playerView
        snapshot applies reactively and the tree lives across server
        responses. `playerkey` is the transient-UI RESET EPOCH: bumping it
        triggers the explicit transient-UI reset (close overlays / pending
        prompts) exactly where the historical keyed remount used to fire —
        same bump sites, same preserve guards, same semantics.
      -->
      <!--
        Console Mode (docs/CONSOLE_MODE_CONCEPT.md): the ONE in-game shell.
        The frozen desktop <player-home> branch and its App-level overlay
        stack were CUT in desktop-removal wave 1 (2026-08-22) — console is
        unconditional now; the future desktop UI will be built FROM this
        shell. Files remain on disk until the later deletion waves.
      -->
      <ConsoleShell
        v-else-if="screen === 'player-home' && playerView !== undefined"
        :player-view="playerView"
        :waiting-on-players="playersWaitingFor"
      ></ConsoleShell>
      <!-- Desktop-removal wave 1: DraftFlowOverlay / StartGameFlowOverlay /
           DrawCardRevealFlow / RevealResultOverlay / MaCeremonyOverlay (all
           gated `!consoleModeState.enabled`) were cut — the console serves
           every one of these flows natively (ConsoleTaskHost / start scene /
           ConsoleRevealOverlay / the MA ceremony in ConsoleShell). -->
      <!--
        End-of-generation Energy → Heat conversion transition. App-level so
        no server-response update can tear down the arrow / paired chips
        mid-animation. Self-gates via
        energyConversionState.active; positions itself from the live energy /
        heat resource-cell rects.
      -->
      <EnergyConversionOverlay
        v-if="screen === 'player-home' && playerView !== undefined" />
      <!-- Desktop-removal wave 1: BotTurnReviewOverlay cut — the console
           renders the same botTurnReviewState through ConsoleBotTurnReview. -->
      <!--
        Hazard-cleanup sequence overlay. App-level so it survives every
        server response; self-gates via hazardCleanupState.active; positions itself over
        the cleared board hex. Visible for own AND opponent cleanups (poll path).
      -->
      <HazardCleanupOverlay
        v-if="screen === 'player-home'" />
      <!--
        Detailed "additional resource" summary overlay. App-level (like the
        journal) so no server-response update can tear it down while
        open. Driven entirely by module-level additionalResourcesState, which
        the ДОП. РЕСУРСЫ side panel writes when a row is clicked; the overlay
        re-resolves the live player by colour so it tracks resource changes.
      -->
      <AdditionalResourceDetailOverlay
        v-if="screen === 'player-home' && playerView !== undefined"
        :player-view="playerView" />
      <!--
        Persistent "exit to main menu" corner button. App-level so it survives
        every server response AND is available during the initial draft (where
        the right sidebar isn't present). Hidden once the game is over — the
        endgame screen provides its own "to main menu" control then.
      -->
      <GameExitButton
        v-if="screen === 'player-home' && endgameView === undefined" />
      <!--
        Rematch coordination layer. App-level (like the endgame experience) so it
        survives every server response and keeps polling `/api/game/rematch`
        while the game is over. Hosts the "accept rematch?" prompt + the "rematch
        ready" / "declined" notices. Its own `v-if` (independent of the endgame
        v-if/v-else-if screen chain below).
      -->
      <RematchLayer
        v-if="endgameView !== undefined"
        :view="endgameView"
        :headless="endgameConsoleNative" />
      <!--
        (The end of a game is the CONSOLE's own: the scoring ceremony and «Обзор партии» stand inside
        `ConsoleEndgameWorkspace`, which asks for the endgame facts itself. The desktop reveal / results overlay and
        the legacy `/the-end` page that stood here left with the desktop.)
      -->
      <games-overview
        v-if="screen === 'games-overview'"
      ></games-overview>
      <card-list v-else-if="screen === 'cards'"></card-list>
      <admin-home v-else-if="screen === 'admin'"></admin-home>
      <login-home v-else-if="screen === 'login-home'"></login-home>
      <help v-else-if="screen === 'help'"></help>

      <!-- Desktop-removal wave 1: the desktop JournalPanel cut — the console
           journal shell (ConsoleJournalPanel, mounted by ConsoleShell) reads
           the same shared journal data source. -->

      <!--
        Premium NOTIFICATION layer. App-level (like the journal) so no
        server-response update can tear it
        down — the queue / seen-set / live cards must survive it. Surfaces
        important game events (opponents' plays, your turn, mandatory
        decisions, milestones, …) as floating sci-fi cards even when the
        journal is collapsed. Driven entirely by module-level
        notificationState + the same journal streams it links back to.
      -->
      <NotificationLayer
        v-if="screen === 'player-home' && playerView !== undefined"
        :player-view="playerView" />

      <!--
        TurnHandoff presentation layer. App-level (like NotificationLayer) so it
        survives every server response. Drives the start-of-turn
        "command activation" on the active player's card (cube ignition +
        command brackets + a transient status burst), the inactivity-only idle
        reminder, and the optional handoff beam — the start of a turn becomes a
        change of interface STATE, not another toast.
      -->
      <TurnHandoffLayer
        v-if="screen === 'player-home' && playerView !== undefined"
        :player-view="playerView" />

      <!-- Desktop-removal wave 1: the desktop RevealedCardsModal cut — the
           console serves reveal viewing through its own overlay family. -->

      <!--
        Per-effect detail modal opened from a «сработал эффект» notification —
        shows ONE card's passive effect (graphic + description + per-game stats),
        reusing the Эффекты overlay's EffectDetailsPanel.
      -->
      <EffectDetailOverlay
        v-if="screen === 'player-home' && playerView !== undefined"
        :viewer-id="playerView.id"
        :players="playerView.players" />

      <!--
        Phase 1 realtime transport layer (WebSocket diagnostics only — NO
        gameplay behaviour change). App-level so the singleton service survives
        every server response. Owns the realtime service lifecycle (start/stop
        tied to being on a game screen) + a dev-only connection-status chip.
        Gated by the client realtime flag (default OFF): inert when disabled.
      -->
      <RealtimeLayer
        v-if="screen === 'player-home' && realtimeParticipantId !== ''"
        :participant-id="realtimeParticipantId" />

      <!--
        Premium GAMEPAD layer (docs/GAMEPAD_SUPPORT_DESIGN.md). App-level (like
        NotificationLayer) so the controller mode / focus survives
        every server response. Mounted on EVERY
        screen (full console lifecycle: menu → create → lobby → game →
        endgame — docs/CONSOLE_MODE_CONCEPT.md). Fully inert until a pad button
        is pressed; `?gp=0` / the gamepad_enabled preference kill it
        entirely (mouse/keyboard players byte-identical).
      -->
      <GamepadLayer v-if="screen !== 'empty'" :screen="screen" />
      <!-- DIAGNOSTICS (docs/claude/diagnostics.md): the developer's notice and the page's context for the hub —
           app-level, like the two layers above, so it stands on every screen and while the shell does not. -->
      <DiagnosticsLayer :screen="screen" :player-view="playerView" />
      <!--
        The shared fullscreen card viewer for PRE-GAME console screens (the
        campaign map's carryover picker, the dev card picker, …): the same
        `consoleCardZoom` module the in-game shell serves — mounted here only
        while the shell is NOT (one instance ever). See ConsoleMenuZoomHost.
      -->
      <console-menu-zoom-host v-if="screen !== 'player-home' && screen !== 'empty'" />
      <!-- Desktop-only (Electron) mandatory-update overlay. Inert on the web. -->
      <desktop-update-overlay />
    </div>
  </div>
</template>

<script setup vapor lang="ts">
import {answerInTime} from '@/client/console/session/answerInTime';
import {computed, nextTick, onErrorCaptured, onMounted, onUnmounted, provide, ref, useTemplateRef, watch} from 'vue';
import * as constants from '@/common/constants';

// The root's lazy screens and layers (each a chunk of its own) — module state, so they live in the sibling
// `appAsync.ts`: a wrapper keeps the component it resolved, and must be created once per module.
import {
  AdminHome,
  CardList,
  CardLorePlayground,
  ConsoleCampaignMap,
  ConsoleCreateGame,
  ConsoleMainMenu,
  ConsoleMenuZoomHost,
  ConsolePlaygroundStand,
  ConsoleResolutionsPlayground,
  ConsoleShell,
  ConsoleTendersPlayground,
  GameHome,
  GamesOverview,
  Help,
  LoadGameForm,
  LoginHome,
  PlayerCubePlayground,
  PremiumCardsPlayground,
  StartScreen,
} from '@/client/components/appAsync';
import AppBootLoader from '@/client/components/boot/AppBootLoader.vue';
import {bootWarmupState, shouldRunBootWarmup, beginBootWarmup} from '@/client/components/boot/bootWarmupState';
import RematchLayer from '@/client/components/rematch/RematchLayer.vue';
import GameExitButton from '@/client/components/GameExitButton.vue';
import EnergyConversionOverlay from '@/client/components/feedback/EnergyConversionOverlay.vue';
import HazardCleanupOverlay from '@/client/components/feedback/HazardCleanupOverlay.vue';
import {
  detectEnergyConversion,
  endEnergyConversion,
  runEnergyConversion,
} from '@/client/components/feedback/energyConversionTransition';
import {stageRemoteNomadMove} from '@/client/console/nomads/consoleNomadMove';
import {presentFreshBotTurns} from '@/client/components/marsbot/marsBotPresentation';
import {armDeferredViewRefresh, disarmDeferredViewRefresh, scenesHoldingView} from '@/client/components/deferredViewRefresh';
import {liveViewScenes} from '@/client/components/viewScenes';
import {viewFailed} from '@/client/components/viewFailure';
import {HttpStatusError, isNetworkFailure, isStaleChunkFailure, requestFailed, staleChunkNoted} from '@/client/diagnostics/requestFailure';
import {consoleAppScope} from '@/client/console/session/consoleSession';
import {watchSupervisorPulse} from '@/client/console/session/supervisorPulse';
import {noteViewFetch, parkedViewIsAhead, viewFetchLanded, viewFetchLost, viewOvertaken, viewsShown} from '@/client/console/transport/viewDelivery';
import {
  applyHazardTileSwap,
  detectHazardCleanup,
  endHazardCleanup,
  runHazardCleanup,
} from '@/client/components/feedback/hazardCleanupTransition';
import NotificationLayer from '@/client/components/notifications/NotificationLayer.vue';
import GamepadLayer from '@/client/components/gamepad/GamepadLayer.vue';
import DiagnosticsLayer from '@/client/components/console/diagnostics/DiagnosticsLayer.vue';
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';
import {consoleModeState, requestConsoleFullscreen} from '@/client/console/consoleModeState';
import {showConsoleAlert} from '@/client/console/consoleSystemAlertState';
import ConsoleLoadingScreen from '@/client/components/console/ConsoleLoadingScreen.vue';
import {beginLoading, consumeBootFlags, dismissStaticBootCurtain, failLoading, loadingScreenState, navigateWithCurtain, noteScreenResolved, reloadWithCurtain} from '@/client/console/loadingScreenState';
import {noteSeatAnswers, openingAnsweredElsewhere, opensAnewFor} from '@/client/console/transport/seatElsewhere';
import {submitInFlight} from '@/client/console/session/pressState';
import TurnHandoffLayer from '@/client/components/overview/TurnHandoffLayer.vue';
import EffectDetailOverlay from '@/client/components/notifications/EffectDetailOverlay.vue';
import RealtimeLayer from '@/client/components/realtime/RealtimeLayer.vue';
import DesktopUpdateOverlay from '@/client/components/desktop/DesktopUpdateOverlay.vue';
import {initDesktopUpdates} from '@/client/components/desktop/desktopUpdateState';
import {perfMark} from '@/client/utils/perfMarks';
import {nextViewSnapshot} from '@/client/utils/viewSnapshotShare';
import {reconcileDrawnCards} from '@/client/components/drawnCards/drawnCardsState';
import AdditionalResourceDetailOverlay from '@/client/components/additionalResources/AdditionalResourceDetailOverlay.vue';
import {setLiveCardResources} from '@/client/components/card/liveCardResources';
import {bindPrivateScoreGame} from '@/client/components/overview/privateScoreState';
import GameAtmosphere from '@/client/components/GameAtmosphere.vue';
import {$t, setTranslationContext} from '@/client/directives/i18n';
import {paths} from '@/common/app/paths';
import {apiUrl, identitySearch} from '@/client/utils/runtimeConfig';
import {shouldPreserveCardPickModal} from '@/client/components/draftWaitState';
import {shouldPreserveInitialDraftOverlay} from '@/client/components/initialDraft/initialDraftSharedState';
import {shouldPreserveSaleOverlay} from '@/client/components/handCards/sellPatentsState';
import {
  armPlacementAnimations,
  shouldHoldForTilePlacement,
} from '@/client/components/board/tilePlacementAnimation';
import {shouldHoldForMarkerPlacement} from '@/client/components/board/markerPlacementAnimation';
import {shouldHoldForOwnerCubePlacement} from '@/client/components/board/cubeDropState';
import {stageRemotePlacements} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {seedParliamentRewardHold} from '@/client/console/parliament/parliamentRewardBeat';
import {enterParliamentSittingHolds, seedParliamentSittingHolds} from '@/client/console/parliament/parliamentSittingSeed';
import {seedBannerCubeHolds} from '@/client/console/parliament/bannerCubeScene';
import {noteSittingRise} from '@/client/console/parliament/sittingRise';
import {seedRevealRewardHold} from '@/client/console/revealHandoff';
import {seedActionCommitRail} from '@/client/console/consoleActionCommitRail';
import {seedMaPriceRail} from '@/client/console/maPriceRail';
import {seedFirstActionRail} from '@/client/console/startFirstActionRail';
import {seedColonyRosterHolds} from '@/client/console/colonyRoster/consoleColonyRoster';
import {seedColonyCityHolds} from '@/client/console/colonyCity/consoleColonyCity';
import {seedScaleStepRewardHolds} from '@/client/console/scaleStepReward/scaleStepRewardBeat';
import {seedParameterSwings} from '@/client/console/scaleSwing/scaleSwingDirector';
import {seedDeckDrawHold} from '@/client/console/deckDraw/consoleDeckDraw';
import {seedVpShares} from '@/client/console/scoreCell/vpShareLedger';
import {noteAppliedView} from '@/client/console/transport/appliedView';
import {auditRailTruth, openRailBlock} from '@/client/console/resourceTransfer/railTruth';
import {openReactionSeedBlock, seedCardReactionHolds, snapshotRailHolds} from '@/client/console/cardReaction/cardReactionDirector';
import {seedTerraformedScene} from '@/client/console/terraformedScene/terraformedScene';
import {installFlowCoverageProbe} from '@/client/console/flowCoverageProbe';
import {seedChairmanQuestHolds} from '@/client/console/parliament/consoleChairmanQuest';
import {seedAgendaWalkHolds} from '@/client/console/parliament/agendaWalk';
import {seedCellResourceHolds} from '@/client/console/cellResource/cellResourceBeat';
import {seedNeutralRallyHolds} from '@/client/console/parliament/neutralRally';
import {seedSupportDiscardHolds} from '@/client/console/parliament/supportDiscard';
import {seedDelegateRemovalHolds} from '@/client/console/parliament/delegateRemoval';
import {seedRivalVotes} from '@/client/console/parliament/parliamentRivalVotes';
import {provideMaArtTable} from '@/client/console/maArt';
import {endgameAvailable} from '@/client/components/endgame/endgameState';
import {PlayerViewModel, ViewModel} from '@/common/models/PlayerModel';
import {SimpleGameModel} from '@/common/models/SimpleGameModel';
import {APP_ROOT, AppRoot, AppScreen} from '@/client/components/appRoot';
import type {TransportRoot} from '@/client/console/transport/gameTransport';
import {Color} from '@/common/Color';
import {hasShowModal, showModal} from './HTMLDialogElementCompatibility';

import {setDocumentTitle} from '../utils/documentTitle';
import {vI18n} from '@/client/directives/vDirectives';

type Screen = AppScreen;
// NOTE: this simplistic truncation to the last segment might cause issues if
// this page starts supporting paths more than one level deep.
function getLastPathSegment() {
  // Leave only the last part of /path
  return window.location.pathname.replace(/.*\//g, '');
}

defineOptions({name: 'App'});

// HOW MUCH OF THE KERNEL'S STATE SPACE A WALK WENT THROUGH (`flowCoverageProbe.ts` — a no-op unless the e2e harness asks,
// idempotent). At the APP's root, before any screen mounts: the game screen used to install it alone, so every flow of
// a screen OUTSIDE a game — the menu, the creator, the campaign map, the carryover picker, the card list — was walked
// by the suite's specs and counted by nobody, and stood on the ledger of the unwalked «with a reason» (FREEZE ZERO,
// stage 4: «walked or declared» is a number only where the instrument can see).
installFlowCoverageProbe();

const resolutionsPg = useTemplateRef<{handleIntent?: (intent: GamepadIntent) => boolean}>('resolutionsPg');
const tendersPg = useTemplateRef<{handleIntent?: (intent: GamepadIntent) => boolean}>('tendersPg');
const screen = ref<Screen>('empty');
// The transient-UI RESET EPOCH. Historically this was the `:key` of the
// desktop <player-home> — bumping it forced a full remount per server
// response. Since the no-remount rework
// (docs/REMOUNT_ANIMATION_REWORK_DESIGN.md) nothing is keyed on it:
// a bump only triggers the explicit transient-UI reset (close overlays /
// pending prompts — the same reset the remount used to perform
// implicitly). The bump SITES and the preserve guards around them are
// unchanged, so "when the UI resets" is byte-identical to the legacy
// behavior.
const playerkey = ref(0);
// A request to the server is in flight — WRITTEN by the game transport through the root's port (below).
const isServerSideRequestInProgress = ref(false);
const componentsVisibility = ref<{[x: string]: boolean}>({
  'milestones': true,
  'awards_list': true,
  'tags_concise': false,
  'pinned_player_0': false,
  'pinned_player_1': false,
  'pinned_player_2': false,
  'pinned_player_3': false,
  'pinned_player_4': false,
  'turmoil_parties': false,
} as {[x: string]: boolean});
const game = ref<SimpleGameModel | undefined>(undefined);
/** The applied view of the running game — set once the route has loaded it, replaced by every update. */
const playerView = ref<PlayerViewModel | undefined>(undefined);
// (A milestone's emblem prints its threshold, and the table decides one of them — Terraformer under Turmoil.)
provideMaArtTable(() => playerView.value?.game.milestones);
/**
 * Live list of players the SERVER is currently waiting on for input.
 * Updated every poll from `/api/waitingFor` (the game transport writes it through the root's port), even
 * while the viewer themselves is mid-prompt — that way the spinning
 * cube and status label stay in sync across simultaneous-action phases
 * (drafting / research) without forcing a full playerView refresh that
 * would reset the viewer's partial input state.
 */
const playersWaitingFor = ref<ReadonlyArray<Color>>([]);

// Participant id (playerId) for the realtime transport layer.
// Empty string when not on a game screen, which keeps the layer inert.
const realtimeParticipantId = computed((): string => {
  return playerView.value?.id ?? '';
});
// Dev-only: render the player-cube playground when the URL carries
// `?cubePlayground`. Never shown in normal play.
const showCubePlayground = computed((): boolean => {
  return window.location.search.includes('cubePlayground');
});
// Dev-only: render the premium-card-face showcase when the URL carries
// `?premiumCardsPlayground`. Never shown in normal play.
const showPremiumCardsPlayground = computed((): boolean => {
  return window.location.search.includes('premiumCardsPlayground');
});
// Dev-only: render the archive-entry (card lore) showcase when the URL
// carries `?lorePlayground`. Never shown in normal play.
const showLorePlayground = computed((): boolean => {
  return window.location.search.includes('lorePlayground');
});
// Dev-only: the Turmoil Redux resolutions showcase (`?resolutionsPlayground`).
const showResolutionsPlayground = computed((): boolean => {
  return window.location.search.includes('resolutionsPlayground');
});
// Dev-only: the campaign tenders showcase (`?tendersPlayground`).
const showTendersPlayground = computed((): boolean => {
  return window.location.search.includes('tendersPlayground');
});
/** Any deep-linked dev stand is up — the main menu must not mount under it
 *  (single console-intent slot; see the template note). */
const playgroundDeepLinkActive = computed((): boolean => {
  return showCubePlayground.value || showPremiumCardsPlayground.value || showLorePlayground.value || showResolutionsPlayground.value || showTendersPlayground.value;
});
// The active player view ONLY when its game has ended — the rematch layer's and the exit button's gate. Undefined
// mid-game.
const endgameView = computed((): ViewModel | undefined => {
  if (screen.value === 'player-home' && endgameAvailable(playerView.value)) {
    return playerView.value;
  }
  return undefined;
});
// The CONSOLE SHELL owns the post-game (its own scoring workspace): the
// desktop endgame surfaces go headless there.
const endgameConsoleNative = computed((): boolean => {
  return screen.value === 'player-home' && consoleModeState.enabled;
});

/** B on a deep-linked dev stand: drop the ?…Playground query → main menu. */
function closePlaygroundDeepLink(): void {
  navigateWithCurtain('/', 'interface');
}
/** The resolutions stand's pad target — the slotted showcase (resolved late: it mounts async). */
function resolutionsPlaygroundTarget(): {handleIntent?: (intent: GamepadIntent) => boolean} | undefined {
  return resolutionsPg.value ?? undefined;
}
/** The tenders stand's pad target — the same late resolution. */
function tendersPlaygroundTarget(): {handleIntent?: (intent: GamepadIntent) => boolean} | undefined {
  return tendersPg.value ?? undefined;
}
function showAlert(title: string, message: string, cb: () => void = () => {}): void | (() => void) {
  // Console mode: the native <dialog> OK button is unreachable by the pad,
  // so a server error froze the shell. Route to the pad-navigable
  // console-native alert instead (dismiss with A/B).
  if (consoleModeState.enabled) {
    return showConsoleAlert(title, message, cb);
  }
  const dialogElement: HTMLElement | null = document.getElementById('alert-dialog');
  const buttonElement: HTMLElement | null = document.getElementById('alert-dialog-button');
  const messageElement: HTMLElement | null = document.getElementById('alert-dialog-message');
  const titleElement: HTMLElement | null = document.getElementById('alert-dialog-title');
  if (buttonElement !== null && titleElement !== null && messageElement !== null && dialogElement !== null && hasShowModal(dialogElement)) {
    messageElement.innerHTML = $t(message);
    titleElement.textContent = $t(title);
    const handler = () => {
      buttonElement.removeEventListener('click', handler);
      cb();
    };
    buttonElement.addEventListener('click', handler);
    showModal(dialogElement);
  } else {
    // (Never the browser's own `alert`: a blocking dialog no pad reaches — `nativeDialogGuard.spec`.)
    return showConsoleAlert(title, message, cb);
  }
}
function setVisibilityState(targetVar: string, isVisible: boolean) {
  if (isVisible === getVisibilityState(targetVar)) {
    return;
  }
  componentsVisibility.value[targetVar] = isVisible;
}
function getVisibilityState(targetVar: string): boolean {
  return componentsVisibility.value[targetVar] ? true : false;
}
/** The view's fetch is cut at this bound: a request that neither answers nor fails is a failure, said. */
const VIEW_FETCH_TIMEOUT_MS = 15_000;

/** The view's failure, said and ended (`viewFailure.ts` — never a native dialog). */
const viewFailedHere = (phase: 'fetch' | 'apply', err: unknown) => viewFailed(phase, err, playerView.value as PlayerViewModel | undefined);

/**
 * `parked` — the view a scene on stage kept from being shown (`deferredViewRefresh.ts`). What happened since is asked for first; when the
 * network has gone meanwhile, the view already here is the newest there is: it was thrown away with the failed fetch, and the page stood on a
 * table older than the one it had, with a question the player had been asked and could not see.
 */
function update(path: typeof paths.PLAYER, parked?: ViewModel): void {
  const currentPathname = getLastPathSegment();

  const url = apiUrl('api/' + path) + identitySearch().replace('&noredirect', '');

  // Ingest-phase marks (perfMarks — no-ops unless ?perf=1): the probe reads
  // fetch → json → commit → flush deltas off these to attribute a model
  // update's cost between network/server, parse, reactive apply and render.
  perfMark('ingest:fetch:start');
  // THE FETCH IS BOUNDED AND COUNTED (`console/transport/viewDelivery.ts`): a request that neither answers nor fails
  // is cut at its bound, and the arbiter's delivery judge knows a view is on the wire while it is.
  const cut = typeof AbortController === 'function' ? new AbortController() : undefined;
  let phase: 'fetch' | 'apply' = 'fetch';
  let onWire = true;
  const askedAt = viewsShown();
  noteViewFetch(true);
  const stopBound = consoleAppScope().after(VIEW_FETCH_TIMEOUT_MS, 'the view\'s fetch', () => cut?.abort());
  const landed = (): void => {
    if (onWire) {
      onWire = false;
      noteViewFetch(false);
      stopBound();
    }
  };
  fetch(url, cut === undefined ? undefined : {signal: cut.signal})
    .then((resp) => {
      if (!resp.ok) {
        throw new Error(`Error getting game data: ${resp.statusText}`);
      }
      perfMark('ingest:fetch:resp');
      return resp.json();
    })
    .catch((err) => {
      const lost = isNetworkFailure(err);
      landed(); // (…first: what is asked again sees no fetch on the wire)
      viewFetchLost(lost ? 'nobody' : 'no-view');
      if (!lost || parked === undefined || !parkedViewIsAhead(parked as PlayerViewModel, playerView.value as PlayerViewModel | undefined)) {
        throw err;
      }
      return parked;
    })
    .then((model: ViewModel) => {
      landed();
      viewFetchLanded();
      phase = 'apply';
      perfMark('ingest:json:done');
      // OVERTAKEN ON ITS WAY: the page has shown a newer table since this one was asked for. It is no news, and no retry is owed — the poll asks with the age
      // of what is on screen.
      const standing = playerView.value as PlayerViewModel | undefined;
      if (viewOvertaken(model as PlayerViewModel, standing, askedAt, viewsShown())) {
        console.info(`[transport] a table of age ${model.game.gameAge} came after the one on screen (${standing?.game.gameAge}) was asked for and shown — overtaken, not shown`);
        return;
      }
      // THE SEAT WENT ON ELSEWHERE while this page stood, or THE SERVER CAME BACK ON ITS LAST SAVE (`transport/seatElsewhere.ts`): the page
      // opens anew on the table as it is. (Said in this very task: every page-side witness goes with the old document. And once: the poll
      // goes on asking under the curtain.)
      const shownNow = playerView.value as PlayerViewModel | undefined;
      const anew = opensAnewFor(shownNow, model as PlayerViewModel) ?? openingAnsweredElsewhere(shownNow, model as PlayerViewModel);
      if (anew !== undefined) {
        if (navigateWithCurtain(window.location.href, 'sync')) {
          console.warn(`[transport] reload — ${anew}`);
        }
        return;
      }
      /*
       * Re-entrancy guard for live scene transitions: while one is
       * animating we must NOT swap playerView (that would pop panels to
       * their final values mid-animation and open the next-phase modal
       * over a running scene).
       *
       * ⚠️ A REFUSED REFRESH IS A DEBT, NEVER A DROP. This response
       * routinely carries the player's own next prompt (the bot's paced
       * turn resolves ~200 ms after a turn-ending card play and lands
       * exactly while that play's cinematic runs), and the WS wake that
       * triggered this fetch is already consumed — with a healthy socket
       * the next fallback poll is ~20 s away. Dropping the model here
       * measured 21.4 s from «screen free» to «control back». So the
       * refusal parks a retry that re-runs `update()` the moment the
       * scenes release (bounded — see deferredViewRefresh.ts).
       */
      // (The scenes are NAMED: a park that runs to its ceiling says which flag never released — and a flag that held
      // the view for a scene's whole legal life holds it no longer: `deferredViewRefresh.scenesHoldingView`.)
      const scenes = (): Array<string> => scenesHoldingView(liveViewScenes());
      const sceneBlocked = () => scenes().length > 0;
      if (sceneBlocked()) {
        armDeferredViewRefresh(sceneBlocked, () => update(path, model), () => scenes().join('+'));
        return;
      }
      // A refresh is committing — any parked retry is superseded by it.
      disarmDeferredViewRefresh();
      /*
       * Same preserve logic as WaitingFor.updatePlayerView:
       * if we're continuing within a card-pick flow, swap
       * playerView reactively without bumping the reset epoch so
       * the flow's transient UI survives the update.
       */
      const preserveCardPickModal =
        shouldPreserveCardPickModal(model as PlayerViewModel) ||
        shouldPreserveInitialDraftOverlay(model as PlayerViewModel) ||
        shouldPreserveSaleOverlay();
      /*
       * Informational overlays (cards, played cards, achievements,
       * awards, effects, actions, colonies, VP) live inside
       * <player-home>. A poll-driven update from another player's action
       * used to bump playerkey and destroy that subtree, resetting
       * PlayerHome.data().activeOverlay / coloniesOverlayOpen to closed.
       *
       * Skip only THIS App.update reset-epoch path while an overlay is
       * already open. The fresh playerView is still swapped reactively, so board,
       * side panels and the overlay contents update in place. Own action
       * POST responses still go through WaitingFor.updatePlayerView(), so
       * the existing "submit from overlay closes the overlay" behavior is
       * preserved.
       */
      // Desktop-removal wave 1: PlayerHome (and its overlay stack) no
      // longer mounts, so there is no desktop overlay left to preserve.
      const preserveOpenOverlay = false;
      /*
       * Arm the Board Placement Animation gate if this polling
       * update introduces a new tile vs. the currently displayed
       * spaces — this is the path that fires when ANOTHER player
       * places a tile (your client just polled and got back a
       * playerView with their new tile). Without arming, the
       * fresh tile would commit reactively with the animation
       * gate still closed (it only opens for the local player's
       * own submits via WaitingFor.fetchPlayerInput), and
       * observers would see the tile pop in instantly.
       *
       * Skipped on initial load (`playerView === undefined`)
       * — that's the F5 case
       * where the whole board hydrates at once; armed should
       * stay false so existing tiles silently establish their
       * baseline rather than triggering N parallel impact rings.
       */
      const prevView: ViewModel | undefined = playerView.value;

      const commit = () => {
        perfMark('playerView:commit');
        // Every rail row held BEFORE this block (P46 — «СРАБАТЫВАНИЕ КАРТЫ» on this road): the card-reaction seeder,
        // run after every seeder below, tells a reaction row a host of THIS block holds from one nobody holds.
        const railHeldBefore = snapshotRailHolds();
        const railSidesBefore = openRailBlock();
        noteSeatAnswers(model as PlayerViewModel, submitInFlight());
        openReactionSeedBlock();
        /*
         * Console: fresh tiles from OTHER players (this poll path is how
         * an opponent's placement arrives; the staged bot batch's LAST
         * turn also commits through this closure) land with the premium
         * REMOTE flight. Staged in this SAME synchronous block as the
         * commit below, so the tiles commit HIDDEN behind the reveal
         * hold and each becomes visible at its proxy's touchdown — the
         * generic impact entrance below then only serves hazards. A
         * no-op on desktop / reduced motion / no fresh tiles.
         */
        stageRemotePlacements(prevView?.game.spaces, model.game.spaces, {
          aresExtension: model.game.gameOptions?.expansions?.ares === true,
          gamePhase: model.game.phase,
          viewerColor: (model as PlayerViewModel).thisPlayer?.color,
          aresGrants: model.game.aresAdjacencyGrants,
          // …and the server's word that a removal + a landing are ONE move (TR14).
          tileMoves: model.game.tileMoves,
          // …and its per-neighbour card payouts (TR21 — another seat's cities paying their card).
          cardPayouts: model.game.cardAdjacencyPayouts,
          prevCardPayouts: prevView?.game.cardAdjacencyPayouts,
          viewerCards: (model as PlayerViewModel).thisPlayer?.tableau,
          // …and its record of who placed each tile and what the cell paid them (the tile language).
          placements: model.game.tilePlacements ?? [],
          prevPlacements: prevView?.game.tilePlacements,
          players: prevView !== undefined ? {before: prevView.players, after: model.players} : undefined,
        });
        // …and a REMOTE nomad hop (another player moved the camp — this
        // poll path is how it arrives; an undo restore lands here too and
        // the camp honestly walks back). Staged in this same synchronous
        // block: the source keeps a ghost, the destination commits
        // hidden, the committed token reveals at the proxy's touchdown.
        stageRemoteNomadMove(prevView?.game.spaces, model.game.spaces, {
          gamePhase: model.game.phase,
        });
        // …and an OVERLAY MARKER an opponent just placed (a cathedral in
        // one of their cities) gets its own landing instead of popping in —
        // as does a PLAYER MARKER on an empty cell (their Land Claim / an
        // Arcadian community), which is a colour-only diff and so matches
        // neither of the tile-shaped predicates.
        if (prevView !== undefined &&
            (shouldHoldForTilePlacement(prevView.game.spaces, model.game.spaces) ||
             shouldHoldForMarkerPlacement(prevView.game.spaces, model.game.spaces) ||
             shouldHoldForOwnerCubePlacement(prevView.game.spaces, model.game.spaces))) {
          armPlacementAnimations();
        }
        // Structural sharing (viewSnapshotShare.ts): the assigned tree is
        // content-identical to the fresh snapshot, but unchanged branches
        // keep their previous references so child components skip
        // re-rendering. The ROOT identity still changes, so this watcher-
        // visible commit behaves exactly like a wholesale swap.
        /*
         * THE PROMPT-PRESERVING EPOCH RULE (mid-prompt refresh, mechanism
         * A of presentation-reconciliation): a fetched view whose
         * `waitingFor.promptId` equals the displayed one is the SAME
         * server prompt object still standing — the refresh only brings
         * the world around it up to date (another player's tile, moved
         * scales, opponents' tableaus). Bumping the reset epoch would
         * wipe the viewer's partial input (selections, picks, a locked
         * placement cell) for a prompt that never changed, so the epoch
         * is skipped — the generalization of the named preserve guards
         * above from «these known pick flows» to «any unchanged prompt».
         * A CHANGED promptId keeps the ordinary bump: the server
         * replaced the prompt, and stale partial input must reset.
         */
        const prevPromptId = (prevView as PlayerViewModel | undefined)?.waitingFor?.promptId;
        const promptPreserved = prevPromptId !== undefined &&
          prevPromptId === (model as PlayerViewModel).waitingFor?.promptId;
        // THE PARLIAMENT SITTING's reward (Turmoil Redux): this poll path is
        // how the viewer learns that ANOTHER seat's gate answer paid them —
        // the rail is held in the SAME synchronous block as the commit
        // (the transport's `seedRewardHolds` does the same for the
        // viewer's own submit), or the panel flushes a phantom −N chip.
        // FIRST: a frame that RAN the sitting (another seat's pass) covers the board until the sitting stands.
        noteSittingRise(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // A NEW sitting drops the old holds BEFORE anything of this frame seeds its own (the reward ledger's included).
        enterParliamentSittingHolds(model as PlayerViewModel);
        seedParliamentRewardHold(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and its display holds (v2): the other seat's answer moved the phase — the table as it stood is
        // kept until the director's beats have moved it (the same block as the apply, on THIS path too).
        seedParliamentSittingHolds(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and a cube that appeared on a party's BANNER (Septem Tribus:redux) — held until its flight lands.
        seedBannerCubeHolds(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and «ПРЕДСЕДАТЕЛЬСТВО»'s (a quest gate answered through a poll / WS frame).
        seedChairmanQuestHolds(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and «КАРЬЕРА»'s (a card's walk whose answer arrived through a poll / WS frame — the same block as the apply).
        seedAgendaWalkHolds(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and a cell's chosen standard resource (Amazonis Planitia) — another seat's answer reaches this screen here.
        seedCellResourceHolds(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and «ДЕЛЕГАТЫ»'s (a card's rally of neutral delegates, TR31 — the same block as the apply).
        seedNeutralRallyHolds(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and a stripped support area (TR12) whose answer arrived through this frame (a parked tail landing later).
        seedSupportDiscardHolds(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and a figure a card took off the table (TR72) whose record arrived through this frame.
        seedDelegateRemovalHolds(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and a rival's delegate that arrived through this poll / WS frame (the same block as the apply).
        seedRivalVotes(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and a deck-check verdict's stock reward (TR13) whose answer arrived through this frame.
        seedRevealRewardHold(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and a CARD ACTION's rail half (T09 / BY — H5): the first view that PAYS the press may come through THIS road
        // (a WebSocket wake or a poll applied ahead of the submit's own answer) — seeded only in the transport's block,
        // the half was never held, never flown, and the shell folded at once. Idempotent: a plan is seeded once, and a
        // view that has paid nothing of it yet (the press's own state) leaves the plan armed for the view that does.
        seedActionCommitRail(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and a MILESTONE / AWARD's price (PL-1621) — the view that pays the claim may come through this road too.
        seedMaPriceRail(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and the START STAGE's first action (TR81): its rail half, armed at the press, paid by whichever view comes first.
        seedFirstActionRail(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and a COLONY ROSTER somebody else changed (a tile replaced / added / removed): held at the old table
        // while the colony grid on screen plays the planet out and in — only when that grid stands.
        seedColonyRosterHolds(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and a CITY somebody laid on a colony tile (TR22): landed on its seat — only when a seat of that tile stands.
        seedColonyCityHolds(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and «МАРС ТЕРРАФОРМИРОВАН» (TR70): the SERVER's word arriving through a poll / WS frame — a rival's
        // last step, a world move — arms the scene and holds the scales' last step in the park from this very
        // block (the transport's `seedRewardHolds` does the same for the viewer's own submit).
        seedTerraformedScene(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and what a SCALE STEP paid (TR24 — another seat's raise, a world move, the Solar Phase): the
        // viewer's counter waits for the tokens born at the marker (the same block as the apply).
        seedScaleStepRewardHolds(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and a PARAMETER SWING another seat played (TR47 «ОБРАТНЫЙ ХОД» — the server's record): every seat watches
        // the same story — the scene's start is presented from this very block, or the fall paints before its beat.
        seedParameterSwings(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and the DECK COUNTER (PL-088): a draw that arrived through this frame keeps its cards on the counter
        // until the flight that deals them (the same block as the apply).
        seedDeckDrawHold(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        // …and THE SCORE CELL (TR55), the very LAST: what another seat's move did to the viewer's score is
        // attributed off the server's two breakdowns — a share whose cause a scene will show (a rival's tile
        // beside the viewer's city) waits for its token, every other one ticks now with its cause named.
        // …and WHICH CARD REACTED to a move that arrived through this frame (P46 Colony Trade Hub, 2026-11-03 — «и на
        // срабатывания от хода других игроков»): another seat's colony on the viewer's hub, a rival's play waking a
        // card, a bot's lone turn — the viewer's own reactors play their chain (the cause named on a plate when the
        // cause is another seat's), a rival's reactor rises at its chip. Before this road seeded nothing, so a card
        // reaction reached the screen only through the viewer's OWN submit (the transport's `seedRewardHolds`). Only
        // records under ANOTHER seat's root are taken here: the viewer's own press is the transport's (its hosts
        // claim their answers in the submit's block — a WS frame that outran the answer must not tell it first).
        // …AND WHAT NOBODY's PRESS CAUSED (a root with no player — the political phase's enactment): the last pass was
        // another seat's, so no submit of the viewer will ever bring it. Left out, the record was told by no road: the
        // Greens paid for the rating of a change of power with a number that changed (`token:ruling-table-answer`).
        const viewerColor = (model as PlayerViewModel).thisPlayer?.color;
        seedCardReactionHolds(prevView as PlayerViewModel | undefined, model as PlayerViewModel, railHeldBefore,
          {only: (r) => r.root.player !== viewerColor});
        seedVpShares(prevView as PlayerViewModel | undefined, model as PlayerViewModel);
        auditRailTruth(prevView as PlayerViewModel | undefined, model as PlayerViewModel, railSidesBefore);
        playerView.value = nextViewSnapshot(playerView.value, model as PlayerViewModel);
        // The books that read questions hear of this view too (`appliedView.ts` — the answer's road tells them the same).
        noteAppliedView(playerView.value);
        setTranslationContext(playerView.value);
        if (!preserveCardPickModal && !preserveOpenOverlay && !promptPreserved) {
          playerkey.value++;
        }
        // (An old `/the-end` link lands here too: the console's own endgame is the end of a game — the URL becomes
        // the player's.)
        screen.value = 'player-home';
        if (currentPathname !== path) {
          window.history.replaceState(
            model,
            `${constants.APP_NAME} - Game`,
            `${path}?id=${model.id}`,
          );
        }
        perfMark('ingest:commit:done');
        void nextTick(() => perfMark('ingest:flush:done'));
      };

      /*
       * MarsBot turns (poll path) — NOTIFICATION-FIRST, and STAGED only
       * when there is something to SEQUENCE. A response carrying SEVERAL
       * fresh turns is not committed here: it is buffered by the staging
       * window, and each turn's visual footprint (tiles / parameters /
       * resource deltas) applies to the PRESENTED view exactly when that
       * turn's compact card is DELIVERED; the LAST pending turn's delivery
       * performs this full `commit`. Consequences never precede their
       * explanation, and the queued turns' changes are never visible ahead
       * of their card. While a window is open, later polls only refresh the
       * buffered latest (also handled inside — returns true).
       *
       * A response carrying ONE fresh turn falls through to the immediate
       * commit like any other: there is no order to keep, and buffering it
       * only made the player wait out the card's own delivery for their own
       * next prompt. So does a response with no fresh turns and no window.
       */
      if (presentFreshBotTurns(prevView, model as PlayerViewModel, {commitLatest: commit})) {
        return;
      }
      /*
       * Energy→heat conversion gate (poll path). When ANOTHER player's
       * action advanced the game into production, the viewer's own
       * conversion arrives via this poll. Play the paired animation and
       * hold the commit (and therefore the research / draft / endgame
       * screen, which all key off playerView) until it finishes. The
       * re-entrancy guard above keeps a concurrent poll from committing
       * mid-animation.
       */
      // Desktop-removal wave 1: the desktop staged setup reveal
      // (primeStartSetupReveal) is gone — the console carries the beat
      // through the deferred corporationPlay + hero landing.
      const conversionEvent = detectEnergyConversion(prevView, model as PlayerViewModel);
      if (conversionEvent !== undefined) {
        // (The scene's END never rides the commit: a commit that throws is the view's failure — said, cured by the
        // last line — and the flag is lowered all the same.)
        runEnergyConversion(conversionEvent).then(commit)
          .catch((err) => viewFailedHere('apply', err))
          .finally(() => nextTick(() => endEnergyConversion()));
        return;
      }
      /*
       * Hazard-cleanup gate (poll path). When ANOTHER player builds over a
       * hazard, the viewer sees it via this poll — play the
       * cleanup sequence and hold the commit until it finishes, so the
       * opponent's cleanup is just as legible as the viewer's own. The
       * re-entrancy guard above stops a concurrent poll committing mid-run;
       * the shared dedup set stops a double-run with the viewer's own submit.
       */
      const hazardCleanups = detectHazardCleanup(prevView, model as ViewModel);
      if (hazardCleanups.length > 0 && prevView !== undefined) {
        runHazardCleanup(
          hazardCleanups,
          () => applyHazardTileSwap(prevView.game.spaces, model.game.spaces, hazardCleanups),
        ).then(commit)
          .catch((err) => viewFailedHere('apply', err))
          .finally(() => nextTick(() => endHazardCleanup()));
        return;
      }
      commit();
    })
    .catch((err) => {
      landed();
      viewFailedHere(phase, err);
    });
}
function updatePlayer() {
  update(paths.PLAYER);
}
// In-app SPA routing: resolve the `screen` (and trigger the right data load)
// from the CURRENT url. Called on initial mount, on in-app navigation
// (`navigateInApp`), and on browser back/forward (`popstate`). Faithfully
// reproduces the historical mount-time resolution.
function applyRoute(): void {
  const currentPathname = getLastPathSegment();
  if (currentPathname === paths.PLAYER) {
    updatePlayer();
  } else if (currentPathname === paths.THE_END) {
    updatePlayer();
  } else if (currentPathname === paths.GAME) {
    const url = apiUrl(paths.API_GAME) + identitySearch();
    answerInTime('the game\'s own page', async (signal) => {
      const resp = await fetch(url, {signal});
      if (!resp.ok) {
        throw new HttpStatusError(resp.status, resp.statusText);
      }
      return await resp.json() as SimpleGameModel;
    })
      .then((appGame) => {
        screen.value = 'game-home';
        game.value = appGame;
        window.history.replaceState(
          appGame,
          `${constants.APP_NAME} - Game`,
          `${paths.GAME}?id=${appGame.id}`,
        );
      })
      .catch((err) => {
        // The route's own boot fetch: its failure is the loading curtain's error state — never a native dialog.
        failLoading('Error getting game data');
        requestFailed('the game route\'s boot fetch', err);
      });
  } else if (currentPathname === paths.GAMES_OVERVIEW) {
    screen.value = 'games-overview';
  } else if (currentPathname === paths.NEW_GAME) {
    // Desktop-removal wave 3: the upstream desktop create form is gone.
    // The URL keeps working — it lands in the same console creator.
    screen.value = 'premium-create-game';
  } else if (currentPathname === paths.NEW_GAME_PREMIUM) {
    screen.value = 'premium-create-game';
  } else if (currentPathname === paths.CAMPAIGN) {
    // Campaign mode: the Campaign Map — a console-native pre-game shell
    // (also embedded as an endgame scene inside ConsoleShell).
    screen.value = 'campaign';
  } else if (currentPathname === paths.LOAD) {
    screen.value = 'load';
  } else if (currentPathname === paths.CARDS) {
    screen.value = 'cards';
  } else if (currentPathname === paths.HELP) {
    screen.value = 'help';
  } else if (currentPathname === paths.LEGACY) {
    screen.value = 'start-screen';
  } else if (currentPathname === paths.ADMIN) {
    screen.value = 'admin';
  } else if (currentPathname === paths.LOGIN) {
    screen.value = 'login-home';
  } else {
    screen.value = 'main-menu';
  }
}
// Navigate WITHOUT a full page reload: push a history entry, then re-resolve
// the screen from the new url. Used by the premium home↔create transitions
// (SPA-clean, Electron-ready). The GAME-BOUNDARY navigations (enter/leave a
// game) intentionally stay full reloads for now — a fresh page guarantees
// clean per-game module state; making them in-app needs a
// resetGameSessionState() audit (see WEBSOCKET_MIGRATION_PLAN §E-Phase 13).
function navigateInApp(path: string): void {
  window.history.pushState({}, '', path);
  applyRoute();
}
function onPopState(): void {
  applyRoute();
}

// THE APP ROOT'S PORT (`appRoot.ts`). What the tree may ask of its root comes DOWN by injection — a `<script setup>` /
// Vapor component has no `$root` to climb to, and the root itself has no instance to hand down. So the port is ONE
// object of ACCESSORS over the root's own state and of its functions: a consumer that reads `root.screen` reads the
// ref (and tracks it), one that writes it writes the ref. Two consumers take this one injection — `useAppRoot()` (the
// interface `AppRoot`) and the game transport (`useTransportRoot()`, the contract `TransportRoot` it declares for
// itself and WRITES through: the applied view, the reset epoch, the busy flag, who the server waits for). `satisfies`
// is the proof that this object provides every member of both (the transport's `playerView` is typed present — it
// runs only inside a game; here it is absent until the route has loaded one).
const root = {
  get screen(): Screen {
    return screen.value;
  },
  set screen(now: Screen) {
    screen.value = now;
  },
  get game(): SimpleGameModel | undefined {
    return game.value;
  },
  set game(now: SimpleGameModel | undefined) {
    game.value = now;
  },
  get playerView(): PlayerViewModel | undefined {
    return playerView.value;
  },
  set playerView(now: PlayerViewModel | undefined) {
    playerView.value = now;
  },
  get playerkey(): number {
    return playerkey.value;
  },
  set playerkey(now: number) {
    playerkey.value = now;
  },
  get playersWaitingFor(): Array<Color> {
    return playersWaitingFor.value as Array<Color>;
  },
  set playersWaitingFor(now: Array<Color>) {
    playersWaitingFor.value = now;
  },
  get isServerSideRequestInProgress(): boolean {
    return isServerSideRequestInProgress.value;
  },
  set isServerSideRequestInProgress(now: boolean) {
    isServerSideRequestInProgress.value = now;
  },
  navigateInApp,
  setVisibilityState,
  getVisibilityState,
  updatePlayer,
  showAlert,
  /** A poll's / a route's refresh of the view (the root's own verb — the specs drive it). */
  update,
} satisfies AppRoot & Omit<TransportRoot, 'playerView'> & {update(path: typeof paths.PLAYER): void};
provide(APP_ROOT, root);

// SCENE TRANSITION: route resolution only REPORTS itself to the
// director. A readiness-aware destination (game shell / menu / campaign
// map) then holds the curtain until its first frame is genuinely ready
// (armSceneDestination + released holds + a settled paint); a legacy
// screen reveals immediately — it has no boot work. A failed load keeps
// the curtain in its error/retry state instead.
watch(() => screen.value, (now: Screen) => {
  if (now !== 'empty' && loadingScreenState.active && loadingScreenState.error === '') {
    noteScreenResolved(now);
  }
});
// The reveal is the moment the player is ABOUT to see the destination —
// the right moment to hand a lost fullscreen to the shared trusted-
// gesture retry (the next real click/key brings it back; on the Xbox
// browser the pad sends real keys).
watch(() => loadingScreenState.phase, (phase: string) => {
  if (phase === 'revealing' && loadingScreenState.fullscreenLost && consoleModeState.enabled) {
    requestConsoleFullscreen();
    loadingScreenState.fullscreenLost = false;
  }
});
// Single point that reconciles the server's reveal list into the
// module-level drawnCardsState, regardless of WHICH update path replaced
// playerView (poll App.update, POST-input WaitingFor.updatePlayerView,
// DraftFlowOverlay, the reveal ack response, undo). playerView is replaced
// wholesale each update so this shallow watch always fires. On initial
// load / refresh the server queue is empty (transient) → no modal.
watch(() => playerView.value, (view: PlayerViewModel | undefined) => {
  reconcileDrawnCards(view?.cardDrawReveals ?? []);
  // Refresh the global name→live-resource map so card popups / fullscreens
  // (journal, etc.) render the real resource count, not 0. See
  // liveCardResources.ts. Fires on EVERY playerView replacement.
  setLiveCardResources(view);
  // Bind the PER-GAME "private score" preference to this game (the viewer's
  // participant id). Idempotent — only a real game switch re-loads the
  // stored value; leaving the game (view undefined) resets it to OFF. The
  // central spot both shells (console + desktop) share.
  bindPrivateScoreGame(view?.id);
});

// WHO WATCHES THE WATCHER (`console/session/supervisorPulse.ts`). The game screen stands ⇔ the route is the game's
// AND its view is in — the one condition the shell is rendered under (the template's `v-else-if`). A screen that
// stands in plain view while its supervisor completes no pass (no shell at all, or a pass that throws) is rebuilt by
// the console's one last line: nothing inside the shell could have asked for it.
const stopPulseWitness = watchSupervisorPulse(() => {
  const view = playerView.value;
  if (screen.value !== 'player-home' || view === undefined) {
    return undefined;
  }
  const wf = view.waitingFor;
  return {seat: view.id ?? '', question: wf === undefined ? '' : `${wf.type}#${wf.promptId ?? ''}`};
});
// (The root never unmounts in the product; a spec's root does, and takes its witness with it.)
onUnmounted(stopPulseWitness);

onMounted(() => {
  setDocumentTitle();
  // Premium launch screen + GPU shader warm-up — ONCE per session (survives the
  // in-game reloads via sessionStorage). Overlays everything at z=13000 while it
  // compiles the heavy Graphite pipelines; it does NOT block route/data loading
  // (the real screen loads underneath and is revealed when the loader fades out).
  if (shouldRunBootWarmup()) {
    beginBootWarmup();
  }
  // P10: raise the loading curtain BEFORE the first route resolution —
  // either continuing the previous page's handoff (join / create / exit
  // navigations set the sessionStorage flags) or covering a direct /
  // reconnect load of a game page. The player never sees a raw texture.
  const bootFlags = consumeBootFlags();
  const pathNow = getLastPathSegment();
  if (bootFlags !== undefined) {
    beginLoading(bootFlags.stage, bootFlags.context, bootFlags.t0);
  } else if (pathNow === paths.PLAYER || pathNow === paths.THE_END) {
    beginLoading('sync');
  } else {
    // No transition on this boot — the static pre-Vue curtain (raised by
    // the index.html inline script on the same conditions) must not
    // outlive the decision. Normally the mounted Vue curtain replaces it;
    // this is the belt for the storage-unavailable edge.
    dismissStaticBootCurtain();
  }
  applyRoute();
  // Browser back/forward re-resolves the screen in-app (no reload) for the
  // navigations that use navigateInApp. App is the root and never unmounts,
  // so no removal is needed.
  window.addEventListener('popstate', onPopState);
  // Desktop (Electron) update subscription — inert on the web (no desktopBridge).
  initDesktopUpdates();
});
onErrorCaptured((err: unknown) => {
  // Chunk errors occur when the server is redeployed with new chunk names
  // and the client doesn't know about them. In that case, reload the page.
  // (`isStaleChunkFailure` — what the BROWSER rejects a dynamic import with: the old check named webpack's
  // `ChunkLoadError`, which the Vite build never throws, so this branch was dead and the reload was never offered.)
  if (isStaleChunkFailure(err)) {
    staleChunkNoted(err);
    // A RELEASE of the PAGE's scope: once OK is pressed the reload is owed, whatever game screen comes or goes.
    showAlert('Page out of date', 'This page is out of date. Click OK to refresh it.', () => {
      consoleAppScope().guarantee(100, 'the reload after a chunk load error', () => void reloadWithCurtain());
    });
    // (Said, and answered: it does not go on to the error handler as an exception of the game.)
    return false;
  }
  return undefined;
});

// THE ROOT'S PUBLIC SURFACE IS ITS PORT: what a holder of the root reaches (its unit specs — the application itself
// holds no ref on it) is exactly the object the tree is given.
defineExpose(root);
</script>
