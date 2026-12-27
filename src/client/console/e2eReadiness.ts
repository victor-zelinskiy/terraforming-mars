/**
 * @console-shared LIVE — console native stands on this file.
 *
 * E2E READINESS PROBE — `window.__conReady`, ONE read-only snapshot of every
 * «is the console busy?» fact the product already tracks internally:
 *
 *   · the NAMED animation holds (`animationHold.ts` — every critical cinematic
 *     registers there by contract, and every hold names itself);
 *   · the transport (in-flight request, cinematic gates, the live prompt's
 *     identity, the server's own change counters `gameAge`/`undoCount`);
 *   · the workspace stack depth;
 *   · the notification feed's settled predicate;
 *   · the input-echo counters (`inputEcho.ts` — folded in so one read answers
 *     «did my press arrive AND is the screen quiet»).
 *
 * WHY: e2e drivers used to GUESS at readiness with fixed sleeps (2213 of
 * them, 2767 s of literal sleep — docs/E2E_ARCHITECTURE_REWORK.md phase 2).
 * This probe replaces the guess with the product's own facts, and a settle
 * timeout can finally say WHICH hold was open instead of «timed out».
 *
 * Read-only by construction: every source is a snapshot getter; nothing here
 * subscribes, watches or mutates. Cost is zero until something calls it.
 *
 * Installed from ConsoleShell's mount — the shell already stands on every
 * module imported here, so this file adds no NEW edges to any import graph
 * (a static chain reaching a webpack-chunk consumer would silently zero
 * mochapack spec files; the menu-safe half lives in `inputEcho.ts` alone).
 */
import {handRevealState} from '@/client/console/handDock/handRevealState';
import {handRevealRunningSince, isHandRevealEpisodeRunning, runningHandRevealKind} from '@/client/console/handDock/handRevealDirector';
import {remoteLandingBehindScreen, remotePlacementState} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {botStagingState} from '@/client/components/marsbot/marsBotStagedCommits';
import {boardGeometryStable} from '@/client/console/boardSpaceGeometry';
import {activeAnimationHoldLabels} from '@/client/components/presentation/animationHold';
import {transportDiagFacts} from '@/client/console/transport/gameTransport';
import {stackYieldedToBoard, workspaceStackDepth, workspaceStackState} from '@/client/console/consoleWorkspaceStack';
import {notificationsSettled} from '@/client/components/notifications/notificationState';
import {InputEchoSnapshot, inputEchoSnapshot} from '@/client/console/inputEcho';
import {activeInputAbsorbers} from '@/client/console/inputAbsorb';
import {parliamentRewardDiag} from '@/client/console/parliament/parliamentRewardBeat';
import {sittingDirectorDiag} from '@/client/console/parliament/sittingDirector';
import {pageStarvedNow} from '@/client/console/kernel/frameWitness';
import {boardCardBonusDiag} from '@/client/console/boardCardBonus/consoleBoardCardBonus';
import {colonyTrackWaveDiag} from '@/client/console/colonyTrade/consoleColonyTrade';
import {railRewardDiag} from '@/client/console/resourceTransfer/railReward';
import {actionCommitRailState} from '@/client/console/consoleActionCommitRail';
import {transferTrailTail} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {reactionIdentitySnapshot} from '@/client/console/cardReaction/reactionIdentity';
import {cardReactionState} from '@/client/console/cardReaction/cardReactionStage';
import {playedHeroState} from '@/client/console/played/consolePlayedHero';
import {workspaceOutcomeLastChainClose, workspaceOutcomeState, workspaceOutcomeZone} from '@/client/console/consoleWorkspaceOutcome';
import {boardBeatParkState} from '@/client/console/boardBeatPark';
import {scaleStepRatingState} from '@/client/console/scaleStepReward/scaleStepRatingBeat';
import {presentationLedgerSnapshot} from '@/client/console/presentationLedger';
import {planetFocusState} from '@/client/console/planetFocus';
import {ColonyFirstFocus, colonyFirstFocus} from '@/client/console/colonyFirstFocus';
import {pageNow} from '@/client/console/kernel/flowClock';

export type ConsoleReadinessSnapshot = {
  input: InputEchoSnapshot;
  /** The deliberate input gates swallowing a press RIGHT NOW (`inputAbsorb.ts`) — a timeout names them. */
  absorbers: Array<string>;
  /** Names of every live animation hold — empty when the screen owes nothing. */
  holds: Array<string>;
  transport: ReturnType<typeof transportDiagFacts>;
  wsDepth: number;
  /** The stack's frames, outermost first: `kind:phase` + `/overlay` · `/nested` · `@<slot>` — «who stands inside whom» as a fact. */
  wsFrames: Array<string>;
  /**
   * The frames the PLAYER PARKED (B on a workspace — «свернуть»), outermost first, by kind: off the live stack, and still
   * standing. (`wsFrames` is the live stack only: a parked frame and one that was dropped read the same there.)
   */
  wsParked: Array<string>;
  /** The workspace stack stands ASIDE for a board placement (its frames wait to come back at the same depth). */
  wsYielded: boolean;
  notificationsSettled: boolean;
  /** The parliament's reward ledger — what the sitting still owes and what it did with each record (Turmoil Redux). */
  parliamentReward: ReturnType<typeof parliamentRewardDiag>;
  /** The sitting director's position — its stage, beat, play, run, and the pauses between beats still pending. */
  sitting: ReturnType<typeof sittingDirectorDiag>;
  /** Is the page painting — '' when it is, else the frame witness's own reason (a hidden tab, a starved compositor). */
  paint: string;
  /** The board-card-bonus scene (cover lifts) — its phase, its source and why its last scene ended. */
  cardBonus: ReturnType<typeof boardCardBonusDiag>;
  /** A law's WAVE over every colony track (Turmoil Redux, Unity Budget) — on stage, and how the last one ended. */
  colonyTrackWave: ReturnType<typeof colonyTrackWaveDiag>;
  /** The rewards still held ON THE RAIL (a gain shown arriving — `railReward.ts`) and the last one that degraded, by name. */
  railReward: ReturnType<typeof railRewardDiag>;
  /** A card action's RAIL HALF (a direct TR, a capsule timeline — TR28): whose, its phase, the link in the air, why the last one ended early. */
  actionCommitRail: {card: string, phase: string, link: number, lastEnd: string, capsules: Array<string>, fallback: string};
  /** The flights' own trail (T09, decision 8): the runs, their ends, the seeds' verdicts (`rail:seed`), the halves' ends (`rail:end`), the fold's waits. */
  transfer: {trail: ReadonlyArray<unknown>};
  /**
   * «СРАБАТЫВАНИЕ КАРТЫ» (P82 — the identity of a rise): the chain's phase and cards, every reactor the director has
   * DECLARED on screen (its group's `seq`, how it came forward) and the groups let go without a rise — what the e2e
   * witness (`tests/e2e/reactionWitness.ts`) reads every painted / lifted face against.
   */
  reaction: {phase: string, chain: Array<string>} & ReturnType<typeof reactionIdentitySnapshot>;
  /** The card PLAY's landing scene: its phase and how its SHIPMENT BEAT (the price taken off the rail — PL-107) ended, by name. */
  playedHero: {phase: string, shipment: string, bill: string, host: string};
  /** The workspace OUTCOME claim's gates — who holds it, how far the answer / the beat / the arrival are (an embedded stage swallows presses while `arrivalDone` is false). */
  outcome: {host: string, stage: string, answerIn: boolean, beatDone: boolean, arrivalDone: boolean, arrivalFlown: boolean,
    /** The kinds the claim still admits, and why / when its press's chain was last closed (`closeWorkspaceOutcomeChain`). */
    kinds: Array<string>, chainClose: string,
    /** The zone the claim publishes, and whether its node stands (`''` = claimed but not ready — the surface renders nowhere). */
    slot: string, zone: string};
  /**
   * THE OPTIONAL EFFECT DECISION as the shell sees it (the field lock of 2026-11-02): read off the raw prompt, admitted,
   * owned by a workspace claim, held for it, rendered — and the announce's own facts (the gate, the presentation, the
   * beacon, «served here»). Undefined until the shell registers it.
   */
  decision?: unknown;
  /**
   * THE SCALES' STORY (PL-778): the camera's phase, the park (draining · the parameters it still holds), the step-rating
   * beat's phase, and every owed presentation story with the reason it still waits — a late token names its cause.
   */
  scaleStory: {camera: string, storyReady: boolean, draining: boolean, held: string, rating: string,
    owed: Array<{id: string, ageMs: number, why: string, waitsOn?: string}>};
  /**
   * ANOTHER SEAT's LANDING owed to this board: queued · on stage · parked for the board · and parked BEHIND the
   * viewer's own screen (its clock stands — `consoleRemotePlacement.remoteLandingBehindScreen`) · waiting, on a board in
   * view, for the board's coordinate space to come to rest (`geometry` — a wait: it holds nothing) · and the board's
   * own calm verdict (`calm` — `boardSpaceGeometry.boardGeometryStable`).
   */
  remoteLanding: {queued: number, active: boolean, waiting: boolean, behind: boolean, geometry: boolean, calm: boolean};
  /**
   * THE BOT'S RUN (`marsBotStagedCommits`): its turns still to be shown. While any is, the page shows the state of the turn on the
   * board — the server's view is applied with the last of them, and a figure behind it is the run's story, never a lie.
   */
  botRun: number;
  /**
   * THE HAND's REVEAL EPISODE — the album's phase, whether an episode runs and of which kind, and whether a close is
   * being prepared. (A running episode OWNS B — «mid-close it is swallowed»: an episode that never ends is a B that
   * does nothing under a bar that offers it.)
   */
  handReveal: {phase: string, running: boolean, kind: string, sinceMs: number};
  /**
   * THE COLONY PICK's FIRST FOCUS (`colonyFirstFocus.ts`): the question, the tile the cursor stood on when the grid
   * landed and whether the pick takes it — the composer law «a pick opens on a candidate it takes», as a fact.
   * `undefined` before a colony pick landed in this session.
   */
  colonyFirstFocus: ColonyFirstFocus | undefined;
  at: number;
};

export function consoleReadinessSnapshot(): ConsoleReadinessSnapshot {
  return {
    input: inputEchoSnapshot(),
    absorbers: activeInputAbsorbers(),
    holds: activeAnimationHoldLabels(),
    transport: transportDiagFacts(),
    wsDepth: workspaceStackDepth(),
    wsFrames: workspaceStackState.frames.map((f) => f.kind + ':' + f.phase + (f.overlay ? '/overlay' : '') + (f.nested ? '/nested' : '') + (f.slot !== '' ? '@' + f.slot : '')),
    wsParked: workspaceStackState.parked.map((f) => f.kind),
    wsYielded: stackYieldedToBoard(),
    notificationsSettled: notificationsSettled(),
    parliamentReward: parliamentRewardDiag(),
    sitting: sittingDirectorDiag(),
    paint: pageStarvedNow() ?? '',
    cardBonus: boardCardBonusDiag(),
    colonyTrackWave: colonyTrackWaveDiag(),
    railReward: railRewardDiag(),
    actionCommitRail: {card: actionCommitRailState.card, phase: actionCommitRailState.phase, link: actionCommitRailState.link, lastEnd: actionCommitRailState.lastEnd, capsules: [...actionCommitRailState.capsules], fallback: actionCommitRailState.fallback},
    transfer: {trail: transferTrailTail(40)},
    reaction: {phase: cardReactionState.phase, chain: [...(cardReactionState.chain?.cards ?? [])], ...reactionIdentitySnapshot()},
    playedHero: {phase: playedHeroState.phase, shipment: playedHeroState.shipment, bill: playedHeroState.bill, host: playedHeroState.host},
    outcome: {
      host: workspaceOutcomeState.host ?? '', stage: workspaceOutcomeState.stage, answerIn: workspaceOutcomeState.answerIn,
      beatDone: workspaceOutcomeState.beatDone, arrivalDone: workspaceOutcomeState.arrivalDone, arrivalFlown: workspaceOutcomeState.arrivalFlown,
      kinds: [...workspaceOutcomeState.kinds], chainClose: workspaceOutcomeLastChainClose(),
      slot: workspaceOutcomeState.embedSlot, zone: workspaceOutcomeZone(),
    },
    decision: decisionDiag?.(),
    scaleStory: {
      camera: planetFocusState.phase, storyReady: planetFocusState.storyReady,
      draining: boardBeatParkState.draining, held: Object.keys(boardBeatParkState.heldParams ?? {}).join(','),
      rating: scaleStepRatingState.phase,
      owed: presentationLedgerSnapshot().stories.map((s) => ({id: s.id, ageMs: s.ageMs, why: s.why, ...(s.waitsOn !== undefined ? {waitsOn: s.waitsOn} : {})})),
    },
    handReveal: {
      phase: handRevealState.phase, running: isHandRevealEpisodeRunning(), kind: runningHandRevealKind() ?? '',
      sinceMs: handRevealRunningSince() === undefined ? 0 : pageNow() - (handRevealRunningSince() as number),
    },
    remoteLanding: {
      queued: remotePlacementState.queued, active: remotePlacementState.active, waiting: remotePlacementState.waitingForBoard,
      behind: remoteLandingBehindScreen(), geometry: remotePlacementState.awaitingGeometry, calm: boardGeometryStable(),
    },
    botRun: botStagingState.pendingCount,
    colonyFirstFocus: colonyFirstFocus(),
    at: Date.now(),
  };
}

let decisionDiag: (() => unknown) | undefined;
/** The shell's decision facts for the readout (`ConsoleReadinessSnapshot.decision`). */
export function registerReadinessDecisionDiag(diag: (() => unknown) | undefined): void {
  decisionDiag = diag;
}

/** Idempotent; ConsoleShell installs it on mount. */
export function installConsoleReadinessProbe(): void {
  if (typeof window === 'undefined') {
    return;
  }
  (window as unknown as {__conReady?: () => ConsoleReadinessSnapshot}).__conReady = consoleReadinessSnapshot;
}
