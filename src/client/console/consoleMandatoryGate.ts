/**
 * @console-shared LIVE — console native stands on this file, so it is NOT covered
 * by the desktop-UI deprecation. Full quality bar applies (tests, guards, i18n).
 *
 * MANDATORY ANNOUNCEMENT GATE — the ONE mechanism that turns an INTERRUPTIVE
 * mandatory prompt from a surface that POPS OPEN abruptly into one that is
 * gently ANNOUNCED first and only OPENED on the player's explicit press (B).
 *
 * WHY: in console-native mode every mandatory prompt used to auto-mount its
 * surface the instant `taskFor` classified it — the corporation's first action
 * modal appeared over the still-running prelude/intake animations, and a colony
 * bonus (Pluto: draw then discard) flung the hand discard open. That reads as
 * "modal spam" and yanks the player away from whatever they were watching.
 *
 * THE MODEL — a per-DECISION "beat". At any moment there is at most ONE current
 * mandatory action BEAT, drawn from TWO derivations in a fixed, deterministic
 * order: an interruptive TASK beat (one server prompt), else the first pending
 * FLOW beat (a whole workspace flow the player must OPEN — the between-
 * generations draft). The gate HOLDS the beat closed (its surface is
 * suppressed, only the player's chip status shows) until the player
 * ACKNOWLEDGES it (opens it with A). Beats advance one at a time; no server
 * change is needed (the beats are derived from the client state the server
 * already sends). Because a beat is DERIVED, registration is idempotent by
 * construction: equivalent server updates re-derive the same key, a reconnect
 * re-derives the pending action, and a beat whose source state has moved on
 * simply stops existing (invalidation without a stale plate).
 *
 * A BEAT'S LIFECYCLE (the asymmetric presentation boundary):
 *   pending  — derived, but its FIRST presentation has not happened yet: the
 *              shell waits for the ordinary-notification feed to finish
 *              completely (nothing visible, empty queue, exit animations done)
 *              before showing the announcement / lighting the chip. Ordinary
 *              notifications and mandatory actions NEVER share a queue — the
 *              feed keeps flowing while the beat waits beside it.
 *   presented— the announcement (board home) or the chip beacon (anywhere
 *              else) has appeared ONCE (`presentedKey`). From here the rule
 *              flips: NEW notifications keep presenting over/beside it, but
 *              can no longer hide the plate, reset it to pending, or replay
 *              its entrance. The plate hides only for the player's own
 *              location changes (another screen → the chip carries it).
 *   acknowledged — the player pressed A: the surface opens (task kinds mount
 *              their host/section; a FLOW beat runs its open route — the
 *              draft workspace's enterWorkspace). Exactly once: the press
 *              flips `mandatoryGateHeld` off synchronously, so a second A
 *              finds no plate and no branch.
 *   gone     — the derivation stops returning the key (answered / flow over /
 *              no longer relevant): `noteMandatoryBeatIdentity` then clears
 *              both latches, so a LATER beat with the same key (an admin
 *              rollback replaying the same draft) starts a fresh cycle.
 *
 * ⚠️ A DRAWN-CARDS REVEAL IS NEVER A BEAT. The reveal overlay is the continuous
 * ENDPOINT of a draw CINEMATIC (the deck-draw scene literally *assembles into*
 * it — the cards peel off the deck and fly into the reveal's own slots; the
 * board-card-bonus scene does the same off a tile/colony). Gating the reveal
 * would SPLIT that one cinematic — the animation plays, then stops mid-flight
 * and demands a B to "review the cards" — which is exactly the abrupt break the
 * gate exists to remove. So the gate covers only genuine DECISION prompts; a
 * reveal always flows straight through from its animation. The Pluto discard is
 * still gated — but it is a distinct SURFACE (the hand) reached only after the
 * reveal cinematic has fully settled + the card physically landed, so it is a
 * real decision boundary, not a mid-animation split.
 *
 * SCOPE (Option A — "all interruptive / triggered"): the corporation first
 * action, a forced hand pick (discard / keep / place), any triggered
 * sub-prompt (pick a player / amount / target) that arrives OUTSIDE the viewer's
 * own active turn, and EVERY ask of an ENACTED RESOLUTION (Turmoil Redux — its
 * payout's recipient card, the winner's ocean, whatever the widget): the
 * political phase is nobody's action turn, so the player first SEES that the
 * resolution asks (the plate names it as the source), presses A on the board
 * home, and only then makes the choice — the between-generations draft's
 * pattern, one prompt at a time. The viewer's OWN turn — the action menu, a
 * tile placement after their own play, the steps of a composer they opened —
 * is NEVER gated.
 * And no task announcement can appear mid-animation (the shell's visibility gate
 * requires `!isAnimationHoldActive()`), so a decision never interrupts a scene.
 *
 * This module is PURE + a tiny reactive store (mirrors journalState / the
 * presentation policy): the beat DERIVATION is pure functions the shell feeds
 * with its own signals, so it is unit-testable under the server runner.
 */
import {reactive, shallowRef} from 'vue';
import {FlowScope} from '@/client/console/kernel/flowScope';
import {sessionChild, sessionState} from '@/client/console/session/consoleSession';
import {FlowActor, startFlowActor} from '@/client/console/kernel/flowMachine';
import {flowClock, pageNow} from '@/client/console/kernel/flowClock';
import {ANNOUNCE_HARD_CEILING_MS, ANNOUNCE_LOOK_MS, ANNOUNCE_PENDING_MAX_MS, announceMachine} from '@/client/console/consoleMandatoryAnnounce';
import {BoardWaitClock, boardWaitClock} from '@/client/console/boardCoverWitness';
import {pageStarvedNow} from '@/client/console/kernel/frameWitness';
import {ConsoleTask, TaskKind} from '@/client/console/consoleTaskRouter';
import {PlayerInputModel} from '@/common/models/PlayerInputModel';
import {sittingAskResolution} from '@/client/console/promptSource';
import {onSubmitTicket} from '@/client/console/transport/submitTicket';

/**
 * The FLOW-scoped mandatory action kinds — workspace flows the player must
 * OPEN explicitly (never auto-mounted). Each kind is an open route the shell's
 * `openMandatoryAnnounce` knows how to run. Today: the between-generations
 * draft. A new flow = a value here + a derivation the shell feeds into
 * `MandatoryBeatInput.flows` + an open-route branch.
 */
export type MandatoryFlowKind =
  | 'draft'
  /**
   * THE PARLIAMENT'S SITTING (Turmoil Redux): the political phase, from the
   * assembly gate through every ask of the enacted resolution to the adjourn
   * gate — ONE beat per generation (`parliament:gen<N>`, derived in
   * `consoleSittingFlow.parliamentSittingFlowBeat`), announced once
   * («ПАРЛАМЕНТ · Заседание»), opened by A into the Parliament's
   * sitting flow. Its asks are STEPS of that flow (`followUp` doors inside the
   * open workspace), never beats of their own — see `mandatoryBeatFor`.
   */
  | 'parliament-phase';

/**
 * THE WORKSPACE EACH FLOW'S PLATE OPENS — total over the flow kinds (a new flow cannot compile without its row).
 * A flow beat's plate has ONE verb, «open the flow's workspace»; so while that plate stands, every road the player
 * takes into that very workspace IS the plate's door (`heldFlowWorkspaceOf`, `workspaceController.
 * enterOrRestoreWorkspace`) — you cannot be inside the same workspace twice.
 */
export const FLOW_BEAT_WORKSPACE = {
  'draft': 'draft',
  'parliament-phase': 'parliament',
} as const satisfies Record<MandatoryFlowKind, string>;

/** The workspace a HELD flow beat announces — `undefined` for a task beat, an opened beat, no beat. PURE. */
export function heldFlowWorkspaceOf(beat: MandatoryBeat | undefined): (typeof FLOW_BEAT_WORKSPACE)[MandatoryFlowKind] | undefined {
  return beat?.flow !== undefined && isMandatoryBeatHeld(beat) ? FLOW_BEAT_WORKSPACE[beat.flow] : undefined;
}

/**
 * A FLOW'S BEAT HELD WHILE THE FLOW'S OWN WORKSPACE STANDS ON STAGE — its key, or `undefined`. PURE.
 *
 * The plate of a flow has one verb, «open the flow's workspace». A player ALREADY STANDING in that workspace — they
 * opened the Parliament from the wheel a moment before the political phase began — has nothing to open, and the plate
 * has nowhere to show (it lives on the board, under the workspace): the beat stood held, the question behind its
 * gate, the frame waiting for its question — plate → surface → question → plate — until the wait graph confirmed the
 * cycle and acknowledged the beat seconds later. Named by the net in the field, twice in one game (the box,
 * 2026-11-18, generations 1 and 3: `wait-graph/cycle/announce:parliament:genN/question:parliamentphase/
 * surface:parliament` — the road the row of 2026-11-14 left to the net «if it ever fires»). The law written there: a
 * flow's beat born while the flow's own workspace stands on stage is ACKNOWLEDGED AT BIRTH — an edge of the beat and
 * the stage, never a net's timer. Only FLOW beats: an interruptive task beat over a frame that is concluding keeps
 * its plate (the frame leaves within a second and the plate rises on the board).
 */
export function flowBeatServedInPlace(beat: MandatoryBeat | undefined, standsOnStage: (workspace: (typeof FLOW_BEAT_WORKSPACE)[MandatoryFlowKind]) => boolean): string | undefined {
  const workspace = heldFlowWorkspaceOf(beat);
  return beat !== undefined && workspace !== undefined && standsOnStage(workspace) ? beat.key : undefined;
}

/**
 * A HELD BEAT WHOSE QUESTION's OWN HOME STANDS ON STAGE — its key, or `undefined`. PURE. ONE predicate for the EDGE
 * (the shell's `flowBeatInPlace`) and the plate's DOOR (`yieldAnnounceInCycle` — the wait graph's cure and the pending
 * bound): the edge reads what the door reads, or the net does what the edge would not.
 *
 * The player walked to the question's surface by another road (the wheel's «Колонии» while the plate of a free colony
 * stood on the board — the box's game 5022, issue #216; the sitting's winner's colony, #192): the plate cannot paint
 * over a workspace, the question waits behind it, the workspace for its question — plate → surface → question → plate,
 * a dead screen until the graph's door acknowledged the beat by this very rule seconds later. A FLOW beat and a TASK
 * beat alike: written for flows alone (#192), the task's plate kept the cycle for the net. Safe for a task beat by
 * construction: a home past its commit carries no beat at all (`mandatoryBeat` — the question is a step of what the
 * player is doing), so a home on stage under a held beat is a browse or a configure the player stands in, never a frame
 * that is concluding.
 */
export function heldBeatServedInPlace(beat: MandatoryBeat | undefined, questionHomeOnStage: boolean): string | undefined {
  return beat !== undefined && isMandatoryBeatHeld(beat) && questionHomeOnStage ? beat.key : undefined;
}

/** What a TASK beat's key begins with (a flow beat's is the flow's own — `draft:gen2`). */
const TASK_BEAT = 'task:';

/** One interruptive mandatory DECISION beat — a stable identity + its task kind. */
export type MandatoryBeat = {
  /** Stable key for the beat (advances when the pending decision changes). */
  key: string;
  /** The task kind (drives the open path on acknowledge). */
  taskKind: TaskKind;
  /** Set on a FLOW beat: the open route the acknowledge takes (absent = task). */
  flow?: MandatoryFlowKind;
};

/**
 * A pending FLOW-scoped mandatory action, as derived by its own module (the
 * draft flow derives its from `betweenGenDraftLive`). The KEY is the whole
 * flow's stable semantic identity (`draft:gen<N>`) — deliberately NOT a prompt
 * identity, because one flow spans many prompts (pick rounds → the research
 * buy) and must be announced/acknowledged ONCE, not once per round.
 */
export type MandatoryFlowBeat = {
  key: string;
  taskKind: TaskKind;
  flow: MandatoryFlowKind;
};

/**
 * The gate's ONLY mutable state: the key of the beat the player has already
 * OPENED (acknowledged). A beat is "held" while its key differs from this — or
 * while the loan it was opened on is returned (`loanKey`).
 * Module-level so it survives the App-level `playerkey` remount (mirrors
 * journalState / the other console module singletons).
 */
export const mandatoryGateState = reactive({
  acknowledgedKey: '' as string,
  /**
   * The key of the beat whose FIRST PRESENTATION has happened (the plate rose
   * on the board home, or the chip beacon lit elsewhere). One string, not a
   * set: there is at most one current beat, and a SUPERSEDED beat returning
   * later deserves a fresh presentation cycle anyway (see
   * noteMandatoryBeatIdentity). This is the asymmetric boundary's latch — the
   * pre-presentation quiet (wait out the notification feed) applies exactly
   * while the current beat's key differs from this.
   */
  presentedKey: '' as string,
  /**
   * The key of the beat whose chip BEACON the screen director lit (`forceMandatoryBeacon`): a presented decision whose
   * announcement stood nowhere — no plate (the player is not on the board home) and no beacon (a surface wrongly
   * counted as serving it). The beacon is the existing reminder and only that: it opens nothing, acknowledges nothing,
   * and the player answers when they choose (A on the plate once the screen they stand in is done). As durable as the
   * beat it names (`noteMandatoryBeatIdentity`).
   */
  beaconKey: '' as string,
  /**
   * A live mirror of the shell's `mandatoryGateHeld` computed. The leak detector
   * runs on a 1 s timer and cannot recompute the shell signals (reveal state /
   * forced-reaction / taskFor), so the shell keeps this in sync and the detector
   * reads it to treat a held prompt as legitimately served (the announcement /
   * chip is its surface — it opens on A). See setMandatoryGateHeld.
   */
  held: false,
  /**
   * The key of the beat whose acknowledgement is a LOAN — a FLOW's (the door that took it stood the flow's workspace
   * up, or owes its entry) or a TASK's (its question came alive in its own home): the acknowledgement stands only
   * while what it is lent to does (§ THE ACKNOWLEDGEMENT IS A LOAN, below).
   * As durable as the beat it names (`noteMandatoryBeatIdentity`).
   */
  loanKey: '' as string,
});

/** The shell mirrors its live `mandatoryGateHeld` computed here for the detector. */
export function setMandatoryGateHeld(held: boolean): void {
  mandatoryGateState.held = held;
}

/** Is an interruptive mandatory beat currently HELD (announced, not opened)? */
export function isMandatoryGateHeld(): boolean {
  return mandatoryGateState.held;
}

/**
 * Task kinds that are ALWAYS interruptive — announced regardless of whose turn
 * it is. `corpFirstAction` here covers ONLY its MID-GAME shape (a merger chain
 * acquiring a corp that still owes its opening move — the confirm modal):
 * inside the START FLOW the shell filters the task out of the beat input
 * before it reaches this module (`ConsoleShell.mandatoryBeat`), because the
 * Game Start Workspace's own «ПЕРВОЕ ДЕЙСТВИЕ» stage is the presentation —
 * exactly like the never-gated `startSequence` prompts. `handSelect` is a
 * forced hand pick (a VOLUNTARY hand pick — sell patents, an on-play discard —
 * is client-initiated or pre-collected in the play composer, so it never
 * reaches here as a top-level `handSelect` prompt).
 */
const ALWAYS_INTERRUPTIVE: ReadonlySet<TaskKind> = new Set<TaskKind>([
  'corpFirstAction', 'handSelect',
  // A COLONY-BONUS DELIVERY only ever arises from SOMEBODY ELSE's trade (the
  // trader's own cube resolves inline, with no prompt at all), so it is an
  // interruption by construction — and the whole point of the prompt is that
  // the card waits until its owner goes and takes it.
  'colonyBonus',
  // A MARSBOT ATTACK is an interruption by construction too: it is raised
  // during the BOT's turn, on a player who did not ask for it. Announcing it
  // (rather than opening it) is what keeps a hostile effect from tearing the
  // player out of whatever workspace they were working in — the chip carries
  // the demand until they choose to answer it.
  'botAttack',
  // An EXTERNAL-DRAW take exists only because SOMEBODY ELSE's action fired
  // the effect (a foreign play, a bot card resolution) — an interruption by
  // construction, and announcing it is what ended the old «fullscreen draw
  // tears the player out of their workspace» behaviour: the cards wait until
  // their owner walks in by A.
  'externalDraw',
  // THE CHAIRMAN-QUEST GATE (Turmoil Redux) arrives at the END of the very
  // action that completed the quest — the last tag of a card, the last tile of
  // a placement — so opening it would cut into that card's own cinematic. The
  // plate waits; the player finishes their move and walks into the Parliament
  // by A, which is where the step's presentation lives.
  'chairmanQuest',
]);

/**
 * Task kinds gated ONLY when they arrive as an OFF-TURN FORCED REACTION (the
 * viewer's status is `forcedaction`, not their own `turn`) — e.g. an opponent's
 * card forces you to pick a player / lose production / discard a target. During
 * the viewer's OWN active turn these are continuations of an action they drove,
 * so they open immediately (never gated).
 */
const FORCED_REACTION_INTERRUPTIVE: ReadonlySet<TaskKind> = new Set<TaskKind>([
  'choice', 'player', 'amount', 'resource', 'distribute', 'payment', 'projectCard', 'colony', 'composite',
]);

// The three DEDICATED composite surfaces are deliberately NOT here. Each is a
// continuation of an action the viewer is already taking — spending heat pays a
// bill they chose to raise, the Venus alt-track bonus rewards the step THEY
// crossed, and the planetary thresholds shift on their own World Government
// beat. None can arrive as an off-turn forced reaction, so gating them would
// only add a press to a decision the player is already mid-way through.

// Deliberately NEVER gated (open immediately): 'actionMenu' (the turn UI is not
// a modal), 'space' (a placement — a continuation of the player's own play, and
// it has its own banner flow), 'cardSelect' (draft / buy / target inside the
// player's own action) — both of the last two UNLESS an enacted resolution asks
// (RESOLUTION_ASK_KINDS), 'draftWait' / 'initialDraft' / 'startSequence' (their
// own full-screen flows), 'awardFunding' (the player's own award screen),
// 'aresGlobal', and 'unknown' (the honest guard owns it).

/**
 * The DECISION kinds an ENACTED RESOLUTION can ask through — each ALWAYS
 * announced when a resolution is its source (`resolutionPrompt`), `space`
 * included: the winner's ocean is not a continuation of anything the player
 * did, it is the resolution's own demand, so it waits on the plate like the
 * payout pick before it. An explicit inclusion list, so a future kind is gated
 * only once somebody decides it is a decision (the turn menu, the honest
 * `unknown` guard and the start flows can never carry a resolution source).
 */
const RESOLUTION_ASK_KINDS: ReadonlySet<TaskKind> = new Set<TaskKind>([
  'space', 'cardSelect', 'deckSelect', 'handSelect', 'choice', 'player', 'amount', 'resource',
  'distribute', 'payment', 'projectCard', 'colony', 'composite',
]);

/**
 * AN ENACTED RESOLUTION'S ASK — the prompt the SITTING raises for a seat (the
 * payout's recipient pick, the winner's ocean), always announced. Its
 * structural source is the resolution (`promptSourceResolution`) — BUT a
 * prompt of the resolution's own ACTION is not the sitting's ask: it is the
 * player's own move, a member of the party-action family (`resolutionActionPrompt`
 * — the menu's pick at stage `choose`, the BILL a paid action defers at stage
 * `pay`), and it carries the law as its `cause` only so the surface can name
 * it. Announcing that bill held the payment host closed behind a chip while
 * the player stood in the very stage it belongs to (Trade Industries).
 */
export function isResolutionAsk(wf: PlayerInputModel | undefined): boolean {
  // …and a card's answer to the law's step of the Career (TR78 under RX39) is a question of the law's sitting too.
  return sittingAskResolution(wf) !== undefined && wf?.resolutionActionPrompt === undefined && !isDivertedPick(wf);
}

/**
 * A LAW'S «where» for the data a seat's OWN terraforming became (Turmoil Redux RX35 Diverted Research — the server's
 * structural marker `resourceGainPrompt.diverted`): the law asks it, but inside the seat's own action, never at a
 * sitting — no announce, no sitting stage, the plate's own scene. ONE reader for every surface that tells a law's
 * enactment payout from this.
 */
export function isDivertedPick(wf: PlayerInputModel | undefined): boolean {
  return wf?.type === 'card' && (wf as {resourceGainPrompt?: {diverted?: unknown}}).resourceGainPrompt?.diverted !== undefined;
}

/**
 * Is this task an INTERRUPTIVE mandatory prompt (→ announce, don't auto-open)?
 * `forcedReaction` = the viewer's status is an off-turn forced reaction
 * (`actionLabelForPlayer(...) === 'forcedaction'`), computed by the shell.
 * `resolutionPrompt` = an enacted resolution raised it (the server's own
 * source marker — `isResolutionAsk`, never the raw source: a prompt of the
 * law's own ACTION is the player's move).
 */
export function isInterruptiveMandatoryTask(task: ConsoleTask | undefined, forcedReaction: boolean, resolutionPrompt = false): boolean {
  if (task === undefined) {
    return false;
  }
  if (ALWAYS_INTERRUPTIVE.has(task.kind)) {
    return true;
  }
  if (resolutionPrompt && RESOLUTION_ASK_KINDS.has(task.kind)) {
    return true;
  }
  if (FORCED_REACTION_INTERRUPTIVE.has(task.kind)) {
    return forcedReaction;
  }
  return false;
}

/** The signals the shell feeds the pure beat derivation. */
export type MandatoryBeatInput = {
  /** The current top-level task (taskFor(view)). */
  task: ConsoleTask | undefined;
  /** A stable identity for the current prompt (the shell's `type|title` key). */
  taskKey: string;
  /** The viewer's status is an off-turn forced reaction (see above). */
  forcedReaction: boolean;
  /** An ENACTED RESOLUTION raised the prompt (Turmoil Redux — see RESOLUTION_ASK_KINDS). */
  resolutionPrompt?: boolean;
  /**
   * Pending FLOW-scoped mandatory actions, in the shell's deterministic order.
   * At most one is ever CURRENT: a task beat (the server's immediate demand,
   * which nothing else can proceed past) outranks every flow beat, and among
   * flows the array order decides. When the current one completes, the next
   * derives on its own and runs a fresh pending → presented cycle.
   */
  flows?: ReadonlyArray<MandatoryFlowBeat>;
};

/**
 * The CURRENT mandatory action beat, or undefined. A drawn-cards reveal is
 * deliberately NOT a beat (see the module header) — it flows straight through
 * from its draw cinematic. PURE.
 */
export function mandatoryBeatFor(input: MandatoryBeatInput): MandatoryBeat | undefined {
  const flow = input.flows?.[0];
  // AN ENACTED RESOLUTION'S ASK INSIDE A LIVE SITTING IS THE SITTING'S OWN
  // STEP (Turmoil Redux, Э3): the political phase was announced ONCE as a
  // flow, and its payout pick / draw / tile arrive INSIDE the open workspace
  // through the `followUp` door. A task beat here would raise a SECOND plate
  // over the sitting the player is standing in, and — keyed on the prompt —
  // re-announce every ask of one phase. So the flow beat covers them: the
  // same key stays acknowledged, the door opens on its own admission.
  const sittingCoversAsk = flow?.flow === 'parliament-phase' && input.resolutionPrompt === true;
  if (!sittingCoversAsk && isInterruptiveMandatoryTask(input.task, input.forcedReaction, input.resolutionPrompt === true) && input.task !== undefined) {
    return {key: TASK_BEAT + input.taskKey, taskKind: input.task.kind};
  }
  if (flow !== undefined) {
    return {key: flow.key, taskKind: flow.taskKind, flow: flow.flow};
  }
  return undefined;
}

/*
 * ── THE CURRENT BEAT'S RUN (architecture v2, lifecycle 3 — `consoleMandatoryAnnounce.ts`) ───────────────────────────
 *
 * The three keys above say WHERE a beat stands; the run below is the beat in TIME: one scope with its machine per beat
 * key (`noteMandatoryBeatIdentity` starts it, a new key or no beat ends it). Every function that writes a key tells
 * the machine in the same call, so the two cannot disagree — and the machine owns what the keys never had: the bound
 * of `pending`. A gate whose first presentation never came (a leaked raw signal — inventory A1) no longer stands
 * PENDING for ever with its surface suppressed: at the bound the plate's DOOR is run (the shell registers it —
 * acknowledge where the question's own surface already stands and serves it, else light the chip's beacon).
 */
type LiveAnnounce = {
  key: string,
  scope: FlowScope<'announce'>,
  flow: FlowActor<typeof announceMachine>,
  /** When the beat began (the kernel's clock) — the wall the hard ceiling is counted on. */
  since: number,
  /** THE GAME's CLOCK of the window — what the bound counts; `undefined` until its first look (§ THE BOUND below). */
  own: BoardWaitClock | undefined,
  /** The machine's bound has passed (`late`): from here a look that finds the game's own time spent runs the door. */
  pastBound: boolean,
  /** Takes back the looks and the ceiling — a presentation, an opening, the door run (idempotent). */
  stopClock: () => void,
};
let liveAnnounce: LiveAnnounce | undefined;
let announceRoot: FlowScope<'chain'> | undefined;
let announceDoor: {run: (key: string) => void, whoseTime?: () => string} | undefined;

/**
 * The plate's DOOR — what is done for a beat whose first presentation is overdue (the shell: `yieldAnnounceInCycle`).
 * `whoseTime` — asked at every look of the plate's clock: the reason when the presentation waits for nothing but what
 * the PLAYER keeps open (the turn review they opened, a reveal that waits for their take), '' otherwise. The time it
 * names is the player's and is given back to the bound (§ THE BOUND below).
 */
export function registerAnnounceDoor(door: ((key: string) => void) | undefined, whoseTime?: () => string): void {
  announceDoor = door === undefined ? undefined : {run: door, ...(whoseTime !== undefined ? {whoseTime} : {})};
}

function endAnnounceRun(reason: string): void {
  const run = liveAnnounce;
  liveAnnounce = undefined;
  run?.scope.end({how: 'cancelled', reason});
}

/** The player's time as the door reads it (`whoseTime`) — '' when it is the game's, or when the door cannot tell. */
function announcePlayersTime(): string {
  try {
    return announceDoor?.whoseTime?.() ?? '';
  } catch (error) {
    console.warn('[mandatory-gate] the plate\'s door threw', error);
    return '';
  }
}

/*
 * THE BOUND OF A FIRST PRESENTATION IS THE GAME's, NEVER THE PLAYER's — COUNTED ON THE GAME's CLOCK OVER THE WHOLE
 * WINDOW (the landing law — `boardCoverWitness.boardWaitClock`; FREEZE ZERO, the autopilot's zero bar).
 *  · While all that stands in front of the plate is the player's own (the turn review, a reveal to take), nothing is
 *    said and nothing is done: the plate presents itself the moment they close it («the first presentation of
 *    draft:gen2 did not come in its bound (planned: the player keeps the turn review open)» — a door run over a look
 *    the player had opened themselves).
 *  · The bound is FIFTEEN SECONDS OF THE GAME's OWN TIME, never a question asked at one instant. It was: whose time it
 *    was at the instant of the wall's bound — #116 (CI Autopilot 47042010672, browser game 185012): the pilot read the
 *    bot's turn review for 14.4 s of the 15, the review closed, a feed card came, the bound fell 1.0 s into its 1.5 s
 *    read beat — «nobody's» at that instant, and a defect was filed one beat before the plate. So the plate's clock
 *    LOOKS every `ANNOUNCE_LOOK_MS` from the beat's start (`whoseTime`, the same rule): the span between two looks is
 *    the time of whoever the earlier look found; the player's share is given back, and past the machine's bound the
 *    door runs only at a look of the game's that finds the game's own time of the window spent. A latch the player's
 *    time hid is still the door's to run, said as the defect it is.
 *  · …AND NEVER THE PAGE's: A SPAN THE PAGE DID NOT PAINT IS NOBODY's TIME (the nightly monkey's `hidden` pass on main,
 *    run 48360584475 — `parliament-bot-chair`: «the first presentation of parliament:gen1 did not come in its bound»,
 *    the door run 266 ms after the page came back from 21 s behind another window, over a presentation that waited for
 *    `resource-transfer` — tokens, which fly on frames). A first presentation waits for the game's scenes to let the
 *    screen go, and no scene moves on a page that does not paint: a look taken on a page that is not painting
 *    (`frameWitness.pageStarvedNow` — the standing witness every judge of the screen reads) books the span since the
 *    look before as the PAGE's (`BoardWaitClock.unpaintedMs` — the wait graph's own book, `waitGraph.stampOffClock`),
 *    and such a look runs no door: it is not a look of the game's. The bound stays the game's fifteen PAINTED seconds;
 *    the door it ran there lit a beacon over a plate nobody was looking at.
 *  · THE HARD CEILING (`ANNOUNCE_HARD_CEILING_MS`, on the wall since the beat began): a «player's time» that never ends
 *    must not keep the plate for ever — at the ceiling the door runs whatever the game's clock says, and its line says
 *    it was the ceiling, with the player's share of the wait.
 * (`whoseTime` reads a registry with no reactive edge — imperatively only, at a look: `announceWhoseTime.ts`.)
 */

/** Is the run's first presentation still owed — its beat the current one, neither presented nor opened? */
function announceOwed(run: LiveAnnounce): boolean {
  return liveAnnounce === run && mandatoryGateState.presentedKey !== run.key && mandatoryGateState.acknowledgedKey !== run.key;
}

/**
 * One LOOK of the plate's clock: the span since the previous look goes to whoever's time it was — the page's, when this
 * look is taken on a page that is not painting (`unpainted`). Returns the game's own time.
 */
function announceLook(run: LiveAnnounce, players: string, unpainted: boolean): number {
  const at = flowClock().now();
  if (run.own === undefined) {
    // The first look speaks for the span before it: the clock is seeded at the beat's start with this look's verdict.
    run.own = boardWaitClock(run.since);
    run.own.look(players !== '', run.since);
  }
  return run.own.look(players !== '', at, unpainted);
}

function runAnnounceDoor(run: LiveAnnounce, how: string): void {
  console.warn(`[mandatory-gate] the first presentation of «${run.key}» did not come in its bound — the plate's door is run${how}`);
  try {
    announceDoor?.run(run.key);
  } catch (error) {
    console.warn('[mandatory-gate] the plate\'s door threw', error);
  }
}

/** A look of the plate's clock, and — past the machine's bound — its judgement. Returns whether the clock looks on. */
function announceJudge(run: LiveAnnounce): boolean {
  if (!announceOwed(run)) {
    run.stopClock();
    return false;
  }
  const players = announcePlayersTime();
  const unpainted = pageStarvedNow() !== undefined;
  const gameMs = announceLook(run, players, unpainted);
  if (!run.pastBound || players !== '' || unpainted || gameMs < ANNOUNCE_PENDING_MAX_MS) {
    return true;
  }
  run.stopClock();
  runAnnounceDoor(run, '');
  return false;
}

/** THE HARD CEILING: the door runs whatever the game's clock says — and the line says the ceiling ended the wait. */
function announceCeiling(run: LiveAnnounce): void {
  if (!announceOwed(run)) {
    run.stopClock();
    return;
  }
  const players = announcePlayersTime();
  announceLook(run, players, pageStarvedNow() !== undefined);
  run.stopClock();
  const playersMs = run.own?.behindMs() ?? 0;
  const pageMs = run.own?.unpaintedMs() ?? 0;
  runAnnounceDoor(run, ` at its hard ceiling — ${Math.round(ANNOUNCE_HARD_CEILING_MS / 1000)} s since the beat, ` +
    `${Math.round(playersMs / 1000)} s of them the player's own${players !== '' ? `: ${players}` : ''}` +
    (pageMs > 0 ? `, ${Math.round(pageMs / 1000)} s on a page that did not paint` : ''));
}

/**
 * The plate's clock for a run whose machine stands in `pending`: a look every `ANNOUNCE_LOOK_MS` and the hard ceiling —
 * both owned by the run's scope (they end with it), and taken back the moment the machine leaves `pending` / `late`
 * (presented, opened — whoever sent it) or the door has run.
 */
function armAnnounceClock(run: LiveAnnounce): void {
  if (run.flow.snapshot.value.value !== 'pending') {
    return;
  }
  const stopLooks = run.scope.every(ANNOUNCE_LOOK_MS, 'the plate\'s bound looks whose time it is', () => announceJudge(run));
  const stopCeiling = run.scope.after(ANNOUNCE_HARD_CEILING_MS, 'the plate\'s hard ceiling', () => announceCeiling(run));
  const left = run.flow.actor.subscribe((snapshot) => {
    if (snapshot.value !== 'pending' && snapshot.value !== 'late') {
      run.stopClock();
    }
  });
  run.stopClock = () => {
    stopLooks();
    stopCeiling();
    left.unsubscribe();
  };
}

function startAnnounceRun(key: string): void {
  announceRoot = sessionChild(announceRoot, 'chain', 'announce');
  const scope = announceRoot.open('announce', key);
  const flow = startFlowActor(scope, announceMachine, {
    input: {key, acknowledged: mandatoryGateState.acknowledgedKey === key}, endScopeOnDone: false,
  });
  const run: LiveAnnounce = {key, scope, flow, since: flowClock().now(), own: undefined, pastBound: false, stopClock: () => {}};
  liveAnnounce = run;
  // The machine's bound: from here the plate's clock judges (the door runs only once the game's own time is spent).
  flow.actor.on('overdue', () => {
    run.pastBound = true;
    announceJudge(run);
  });
  if (mandatoryGateState.presentedKey === key) {
    flow.send({type: 'PRESENTED'});
  }
  if (mandatoryGateState.beaconKey === key) {
    flow.send({type: 'BEACON'});
  }
  armAnnounceClock(run);
}

/**
 * Is this beat still HELD (announced but not yet opened by the player)? A beat whose LOAN is returned reads held
 * again (§ THE ACKNOWLEDGEMENT IS A LOAN) — a level of the gate and its holder, reactive end to end.
 */
export function isMandatoryBeatHeld(beat: MandatoryBeat | undefined): boolean {
  return beat !== undefined && (beat.key !== mandatoryGateState.acknowledgedKey || beatLoanReturned(beat));
}

/*
 * ── THE ACKNOWLEDGEMENT OF A FLOW's BEAT IS A LOAN TO WHAT THE DOOR STOOD UP (FREEZE ZERO · #200) ──────────────────────
 * A flow's plate has ONE verb — «open the flow's workspace» — and the door that answers it acknowledges the beat: the
 * plate's A, the generation scene's rise, the sitting's «К драфту», the workspace standing in place. That acknowledgement
 * was a latch for the beat's whole life, so what the door had stood up could go WITHOUT ITS ANSWER and leave the beat
 * opened over nothing: the box's game 120 on `983c3b60d0` — the draft entered over a sitting root whose phase was over
 * (a lateral move keeps a phase root and stands over it), B «Свернуть» parked the two, the park was cut at its dead root
 * (`frames [], parked []` at once), and the draft's question stood with no plate, no «A Открыть», no restore card and no
 * door until the page was rebuilt. The reaper's close of such a root, an entry the screen hand-over let die
 * (`enterWorkspaceAfterHandoff`'s `dead`), any remover of the frame — the same picture.
 * THE LAW: once the flow's workspace (or its entry owed to the hand-over) has STOOD for the acknowledged beat, the
 * acknowledgement is a LOAN to it (`noteFlowBeatLoan`) — it stands while the workspace stands in ANY home (live, the park,
 * aside for the board) or its entry is still owed. When neither does, the loan is RETURNED: the beat reads HELD again
 * (`isMandatoryBeatHeld`), its plate is the way back, A opens the flow anew; the shell then settles it into a plain held
 * beat with a fresh run, and says it — naming the ending that took the workspace (`settleReturnedFlowBeatLoan`). An
 * acknowledgement no workspace ever held — the plate's A that sends the player to the board for the sitting's tile, a
 * question another workspace serves in place — is no loan and stands as it always did, until the flow's own frame
 * stands for it (the shell lends it there too, whatever door stood the frame up). The holder is the shell's word
 * (`registerFlowBeatHolder`); without it no loan is taken and none returns.
 * The CAUSE the box's game 120 met first — a lateral move that kept a sitting root whose phase was over and stood the
 * draft over it — is cured where it was made (`consoleWorkspaceStack.goBoardHome`: a phase root survives a move only
 * while its phase lasts); this law is the net for whatever else takes a flow's workspace without its answer, and its
 * line names that ending.
 *
 * …AND A TASK's BEAT IS LENT TO THE HOME ITS QUESTION CAME ALIVE IN (the meeting of #216 and #200). However the beat was
 * opened — acknowledged in place, the plate's A, a kind's own door — its acknowledgement was a latch for as long as the
 * question is asked: a home taken off the stack with the question alive in it left the beat opened over nothing (no
 * plate, no restore card) until the leak detector's net. It is the SAME loan — one key, one return, one settle — with
 * its own holder: a frame that serves the question, in ANY home (`registerTaskBeatHome`).
 * WHAT ENDS IT WITHOUT A RETURN (`endTaskBeatLoan`), each in the very write that makes it so — a legitimate ending files
 * nothing: the player's own SET-ASIDE (their park, a navigation that defers the question: the restore card is the way
 * back, and the acknowledgement is plain again — what becomes of a park afterwards is the park's law, never this one)
 * and an ANSWER SENT (an answered question is never held again; one that did not land is lent anew where its home still
 * stands). A question not yet alive in its home (a scene holds it) is lent nothing: B there is the look's own close.
 */

/** The workspace a flow's plate opens — what may hold its acknowledgement. */
export type FlowBeatWorkspace = (typeof FLOW_BEAT_WORKSPACE)[MandatoryFlowKind];

/**
 * The shell's word on the loan's holder — a REACTIVE slot (invariant 17: the gate's cached «held» reads it, so its
 * registration and its withdrawal are edges), EMPTY until the shell's mount: the rows that take a loan are `immediate`
 * and run at the shell's set-up, before it — a loan taken there would be taken against nobody's word.
 */
const flowBeatHolder = shallowRef<((workspace: FlowBeatWorkspace) => boolean) | undefined>(undefined);

/** The shell's word on what holds a flow beat's loan: the flow's workspace in any home, or its entry owed (reactive). */
export function registerFlowBeatHolder(stands: ((workspace: FlowBeatWorkspace) => boolean) | undefined): void {
  flowBeatHolder.value = stands;
}

/** …and on a TASK beat's: does a frame that serves this kind stand in any home? The same slot, the same law. */
const taskBeatHome = shallowRef<((kind: TaskKind) => boolean) | undefined>(undefined);

/** The shell's word on what holds a task beat's loan: a frame that serves its question, in any home (reactive). */
export function registerTaskBeatHome(stands: ((kind: TaskKind) => boolean) | undefined): void {
  taskBeatHome.value = stands;
}

/** The loan's holder stands — `undefined` while the shell has given no word on a beat of this sort. */
function loanHolderStands(beat: MandatoryBeat): boolean | undefined {
  return beat.flow !== undefined ? flowBeatHolder.value?.(FLOW_BEAT_WORKSPACE[beat.flow]) : taskBeatHome.value?.(beat.taskKind);
}

/** The beat's loan is RETURNED: lent for this very beat, and nothing that took it stands any more (a word to ask). */
function beatLoanReturned(beat: MandatoryBeat): boolean {
  return mandatoryGateState.loanKey === beat.key && mandatoryGateState.acknowledgedKey === beat.key && loanHolderStands(beat) === false;
}

/**
 * THE LOAN IS TAKEN — called where the shell sees an acknowledged beat (the gate opening; a beat born opened; the flow's
 * own frame standing): a FLOW beat whose workspace now stands, or whose entry is owed, holds its acknowledgement on that
 * loan. Idempotent; nothing is taken while the shell has given no word.
 */
export function noteFlowBeatLoan(beat: MandatoryBeat | undefined): void {
  const stands = flowBeatHolder.value;
  if (stands === undefined || beat?.flow === undefined || mandatoryGateState.acknowledgedKey !== beat.key || mandatoryGateState.loanKey === beat.key) {
    return;
  }
  if (stands(FLOW_BEAT_WORKSPACE[beat.flow])) {
    mandatoryGateState.loanKey = beat.key;
  }
}

/**
 * A TASK BEAT's LOAN IS TAKEN — called where the shell sees its question ALIVE in its own home (never sooner: before
 * that a B is the look's own close, and there is nothing to return). Idempotent; nothing without the shell's word.
 */
export function noteTaskBeatLoan(beat: MandatoryBeat | undefined): void {
  if (beat !== undefined && beat.flow === undefined && mandatoryGateState.acknowledgedKey === beat.key && loanHolderStands(beat) === true) {
    mandatoryGateState.loanKey = beat.key;
  }
}

/**
 * A TASK BEAT's LOAN ENDS WITHOUT A RETURN — the player set the question aside, or an answer is on its way: the
 * acknowledgement is plain again. Never a flow's loan (its endings are its workspace's). Idempotent.
 */
export function endTaskBeatLoan(): void {
  if (mandatoryGateState.loanKey.startsWith(TASK_BEAT)) {
    mandatoryGateState.loanKey = '';
  }
}

// …IN THE PRESS's OWN TASK: the transport announces every ticket synchronously, so a press that answers and closes the
// home in one write has ended the loan before anything reads the home as gone (a watcher could come after the reader).
onSubmitTicket((ticket) => {
  if (ticket.accepted) {
    endTaskBeatLoan();
  }
});

/**
 * THE RETURNED LOAN IS SETTLED — called where the gate reads held again: the beat becomes a plain HELD beat (no longer
 * acknowledged, no longer lent) and its run starts again — pending, or presented when its plate has met the player
 * already — so the plate's bound and its door are the beat's once more. Said once: a workspace a door stood up went
 * without the flow's answer, and the line names the beat and the ENDING that took it (`how.ending` — the stack's trail,
 * handed over by the shell: «who took it off» is a fact of the line, never a second replay).
 * …AND THE SETTLE OWNS THE ORDER (ONE MUTATION — ONE REACTION; #216's one predicate, `heldBeatServedInPlace`): the return
 * wakes the shell's in-place edge as well, and which of the two Vue runs first is no contract — an edge that
 * acknowledged first would be erased here and never woken again. So the settle reads that very predicate
 * (`how.servedInPlace`, the shell's): where the question's own home serves the beat on stage, the acknowledgement STAYS
 * — a plain one, no loan (no workspace of the flow holds it), its run untouched, the plate never presented again.
 * Returns whether it settled anything.
 */
export function settleReturnedFlowBeatLoan(beat: MandatoryBeat | undefined, how: {servedInPlace: boolean, ending: string}): boolean {
  if (beat === undefined || !beatLoanReturned(beat)) {
    return false;
  }
  const ending = how.ending === '' ? 'the stack was reset (it keeps no trail)' : how.ending;
  // (A task's line is keyed by its KIND: the beat's own key carries the prompt's title, in the player's language.)
  const [lent, gone] = beat.flow === undefined ? [beat.taskKind, `no home of «${beat.taskKind}» stands anywhere, its question alive and unanswered`] :
    [beat.key, `no «${FLOW_BEAT_WORKSPACE[beat.flow]}» stands in any home and no entry is owed`];
  console.warn(`[mandatory-gate] the loan of «${lent}» is returned — ${gone} ` +
    `(what took it: ${ending}): ${how.servedInPlace ? 'its question\'s own home serves it in place' : 'its plate is the way back'}`);
  mandatoryGateState.loanKey = '';
  if (how.servedInPlace) {
    return true;
  }
  mandatoryGateState.acknowledgedKey = '';
  endAnnounceRun('the loan is returned');
  startAnnounceRun(beat.key);
  return true;
}

/**
 * …AND THE PLAYER MAY GIVE IT BACK. A look of their own stood in the chamber as the sitting began, and lent it the beat; they left with their B before it had
 * risen there (it was waiting for the card still flying into their dock). Nothing took the workspace from under the flow: the beat is plainly held again, its
 * plate the way back, and no defect is named (the gate's dense4, 2027-01-02). Idempotent; a beat on no loan is not touched — nor is one lent to ANOTHER
 * workspace than the one that is left (the draft's, whose entry is owed while a stale chamber closes).
 */
export function giveFlowBeatLoanBack(beat: MandatoryBeat | undefined, left: FlowBeatWorkspace): void {
  if (beat?.flow === undefined || FLOW_BEAT_WORKSPACE[beat.flow] !== left || mandatoryGateState.loanKey !== beat.key || mandatoryGateState.acknowledgedKey !== beat.key) {
    return;
  }
  mandatoryGateState.loanKey = '';
  mandatoryGateState.acknowledgedKey = '';
  endAnnounceRun('the player left before it rose');
  startAnnounceRun(beat.key);
}

/** Record that the player OPENED (acknowledged) the beat with this key. */
export function acknowledgeMandatoryBeat(key: string): void {
  mandatoryGateState.acknowledgedKey = key;
  if (liveAnnounce?.key === key) {
    liveAnnounce.flow.send({type: 'ACK'});
  }
}

/** Has this beat had its FIRST PRESENTATION (plate / chip)? PURE. */
export function isMandatoryBeatPresented(beat: MandatoryBeat | undefined): boolean {
  return beat !== undefined && beat.key === mandatoryGateState.presentedKey;
}

/**
 * Record the beat's FIRST presentation. Idempotent (a latch): the shell's
 * readiness watcher fires it once the ordinary-notification feed has fully
 * finished; equivalent later updates re-derive the same key and change nothing.
 */
export function markMandatoryBeatPresented(key: string): void {
  // (A decision presented where no plate can stand begins its life in the beacon's form: its clock starts here.)
  if (mandatoryGateState.presentedKey !== key && !plateStands) {
    plateGoneSince = pageNow();
  }
  mandatoryGateState.presentedKey = key;
  if (liveAnnounce?.key === key) {
    liveAnnounce.flow.send({type: 'PRESENTED'});
  }
}

/** The screen director's cure for a BLIND announce: light the chip's beacon for this beat (never open it). */
export function forceMandatoryBeacon(key: string): void {
  mandatoryGateState.beaconKey = key;
  if (liveAnnounce?.key === key) {
    liveAnnounce.flow.send({type: 'BEACON'});
  }
}

/** Is the beacon of this beat lit by the director? PURE. */
/**
 * THE BEACON'S DWELL — how long the chip's beacon takes to light after the plate left the screen (the strip debounces
 * it, so a plate covered for a moment never flashes amber), and THE BOUND within which a covered announce owes one
 * of its two forms: the dwell plus a second for the strip's own paint. An announce with neither form for LESS than
 * the bound is in its dwell — a bounded beat, not a door nobody can see (`announceIsBlind`).
 */
export const MANDATORY_BEACON_DWELL_MS = 1200;
export const MANDATORY_FORM_BOUND_MS = MANDATORY_BEACON_DWELL_MS + 1000;

/**
 * IS A PRESENTED ANNOUNCE BLIND — held behind a door nobody can see? PURE.
 *
 * The gate holds a decision it has already presented; its plate does not paint (the player stands elsewhere, or a
 * wheel covers the board) and the chip's beacon does not paint either. That is the field lock of 2026-11-02 — IF it
 * has stood past the beacon's own dwell. The screen shadow used to judge it by three 1 Hz looks, and three looks are
 * not three seconds: «X — Разыграно» for 0.8 s, B, then the LT wheel covered the plate twice inside the dwell with
 * 0.6 s of plate between them that no look fell into — «blind for three passes», a defect event and a forced beacon
 * for a player who was flicking between their own surfaces (FREEZE ZERO — the monkey's second seed,
 * `fz1 · two-player-finale-trigger`, reproduced in a real browser). The law: blindness is measured on the
 * ANNOUNCE's own clock — how long the plate has been gone CONTINUOUSLY (`coveredMs`, stamped on the reactive edge) —
 * never on a sampler's.
 *
 * `coveredMs` undefined = the caller keeps no clock (an older supplier, a spec): judged as before, by the looks.
 */
export function announceIsBlind(f: {held: boolean, presented: boolean, platePaints: boolean, beaconPaints: boolean, coveredMs?: number}): boolean {
  if (!f.held || !f.presented || f.platePaints || f.beaconPaints) {
    return false;
  }
  return f.coveredMs === undefined || f.coveredMs >= MANDATORY_FORM_BOUND_MS;
}

/**
 * THE ANNOUNCE'S OWN CLOCK. Two facts, each stamped where it HAPPENS — never sampled: the plate stands (its own
 * component is mounted — `ConsoleMandatoryAnnounce` says so when it comes and when it goes), and the moment since
 * which a presented decision has had no plate (the plate left; or the decision was presented while the player stood
 * elsewhere, in the beacon's form from the start).
 */
let plateStands = false;
let plateGoneSince = 0;

/** The plate's own component: it is on screen / it has gone. */
export function noteMandatoryPlate(stands: boolean, now: number = pageNow()): void {
  plateStands = stands;
  plateGoneSince = stands ? 0 : now;
}

/**
 * How long the presented announce has had no plate (ms): 0 while the plate stands; `undefined` when no edge was ever
 * seen (nothing presented yet — the shadow then judges by its looks, as before).
 */
export function mandatoryAnnounceCoveredMs(now: number = pageNow()): number | undefined {
  if (plateStands) {
    return 0;
  }
  return plateGoneSince === 0 ? undefined : Math.max(0, now - plateGoneSince);
}

export function isMandatoryBeaconForced(beat: MandatoryBeat | undefined): boolean {
  return beat !== undefined && beat.key === mandatoryGateState.beaconKey;
}

/**
 * The current beat IDENTITY changed (a different key, or no beat at all) —
 * called by the shell's beat-key watcher. Latches referring to a beat that no
 * longer exists are cleared, so:
 *  - an ANSWERED / INVALIDATED action leaves nothing stale behind (its plate
 *    simply unrenders — no empty transition, no ghost acknowledgment);
 *  - the SAME key arising again later (an admin rollback replaying the same
 *    generation's draft) is a NEW pending action: announced again, opened
 *    again — never silently pre-acknowledged into a surface nobody opens.
 * A key that is still the current one is never touched (the latches are
 * exactly as durable as the beat they describe).
 */
export function noteMandatoryBeatIdentity(currentKey: string | undefined): void {
  if (mandatoryGateState.acknowledgedKey !== '' && mandatoryGateState.acknowledgedKey !== currentKey) {
    mandatoryGateState.acknowledgedKey = '';
  }
  if (mandatoryGateState.presentedKey !== '' && mandatoryGateState.presentedKey !== currentKey) {
    mandatoryGateState.presentedKey = '';
  }
  if (mandatoryGateState.beaconKey !== '' && mandatoryGateState.beaconKey !== currentKey) {
    mandatoryGateState.beaconKey = '';
  }
  if (mandatoryGateState.loanKey !== '' && mandatoryGateState.loanKey !== currentKey) {
    mandatoryGateState.loanKey = '';
  }
  // …and the beat's RUN follows its identity: a different key (or no beat) ends the old run with everything it armed;
  // a new key starts a new one — `pending`, unless it was acknowledged before it became the current beat.
  if (liveAnnounce?.key !== currentKey) {
    endAnnounceRun(currentKey === undefined ? 'the beat is gone' : `superseded by ${currentKey}`);
    if (currentKey !== undefined) {
      startAnnounceRun(currentKey);
    }
  }
}

/**
 * Reset the gate (game switch / test cleanup) — clears ONLY the persistent
 * acknowledgment. `held` is a MIRROR owned exclusively by the shell watcher
 * (setMandatoryGateHeld): it is NOT reset here. The shell calls this in mounted()
 * AFTER the immediate `mandatoryGateHeld` watcher has already fired (created),
 * so writing `held = false` here would STOMP the live mirror — the computed does
 * not change afterwards, the watcher never re-fires, and the mirror is stuck
 * false. That desync made the corp-first-action announcement read as "not held"
 * → a stranded-guard false positive the moment the player left the board home
 * (where `.con-mandatory` masked it). The shell owns the mirror's whole
 * lifecycle: the watcher while mounted, an explicit clear on unmount.
 */
export function resetMandatoryGate(): void {
  endAnnounceRun('the gate was reset');
  mandatoryGateState.acknowledgedKey = '';
  mandatoryGateState.presentedKey = '';
  mandatoryGateState.beaconKey = '';
  mandatoryGateState.loanKey = '';
  plateStands = false;
  plateGoneSince = 0;
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// Never carry an acknowledgment across games/sessions
sessionState('mandatory-gate', resetMandatoryGate, 350);
