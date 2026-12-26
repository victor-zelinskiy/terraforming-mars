/*
 * CONSOLE TASK ROUTER — CTS phase T0 (docs/CONSOLE_MODE_CONCEPT.md §CTS-1/2).
 *
 * The ONE place that knows which console surface owns a server prompt.
 * `taskFor(view)` maps `playerView.waitingFor` to a typed `ConsoleTask` —
 * re-centralizing the routing knowledge that is scattered across
 * `WaitingFor.useModalForCurrentInput`, PlayerHome's dedicated-surface
 * predicates and the App-level flow gates, as one PURE, exhaustively
 * tested table (tests/client/components/console/consoleTaskRouter.spec.ts
 * enumerates every CTS-2 row; its printed red list IS the work queue).
 *
 * `TaskKind` is a CLOSED union — the completeness anchor: a new server
 * prompt shape must either map to a kind or land on the honest `unknown`
 * guard (never a silent pill). The router NEVER mutates anything and NEVER
 * submits — it only classifies.
 */

import {OrOptionsModel, PlayerInputModel} from '@/common/models/PlayerInputModel';
import {Phase} from '@/common/Phase';
import {CardName} from '@/common/cards/CardName';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {viewerHasPassed} from '@/client/console/offTurnReason';
import {actionTurnsOver} from '@/common/game/generationPhase';
import {CardType} from '@/common/cards/CardType';
import {getCard} from '@/client/cards/ClientCardManifest';
import {inputTitleText} from '@/client/console/turnIntents';
import {isActionMenuTitle} from '@/common/inputs/actionMenuTitles';
import {ParliamentPhaseStage} from '@/common/parliament/ParliamentTypes';
import {isDivertedPick} from '@/client/console/consoleMandatoryGate';
import {sittingAskResolution} from '@/client/console/promptSource';
import {agendaReactionOf, agendaReactionStageKey} from '@/client/console/parliament/agendaReaction';
import {supportStepStageOf} from '@/client/console/parliament/supportPickModel';
import {bannerStepStageOf} from '@/client/console/parliament/bannerPickModel';
import {delegateStepStageOf} from '@/client/console/parliament/delegatePickModel';

/**
 * `distribute` — the card-target chassis in LAYOUT MODE: N units of one card
 * resource spread over the player's holders (the shared `AddResourcesToCards`
 * step's `and`, routed off its `cardResourceDistributionPrompt` marker). The
 * SAME component as `target` — the grid of real faces and the status line —
 * with a counter per card and the remaining count; never a second surface.
 */
export type CardSelectMode = 'draft' | 'buy' | 'target' | 'distribute';

export type ConsoleTask =
  /** The per-turn action menu — natively handled by the Turn verbs. */
  | {kind: 'actionMenu'}
  /** Board placement — natively handled by the console placement mode. */
  | {kind: 'space'}
  /**
   * `deltaBonus` — a card is offering a BONUS MOVE on the Hydronetwork track.
   * It has a DEDICATED workspace (the track itself), so it is never a modal:
   * the flavor exists so `taskServedByHost` can decline it structurally, off
   * the server's own `deltaBonusPrompt` marker, rather than by a title.
   * `espionage` — the standalone Corporate Espionage ask (a batch divergence /
   * reconnect): the SAME dedicated workspace serves it through the espionage
   * pick door; structural off the input's own `deltaEspionage` type.
   */
  | {kind: 'choice', flavor: 'generic' | 'contextual' | 'wgt' | 'confirm' | 'deltaBonus' | 'espionage' | 'placementOrder'}
  /** FREE award funding (Vitor's start action) — served by the premium
   *  awards MA screen in free-sponsorship mode, NOT the generic task host
   *  (the desktop routes it to AwardsOverlay for the same reason). */
  | {kind: 'awardFunding'}
  | {kind: 'player'}
  | {kind: 'amount', flavor: 'generic' | 'delta'}
  | {kind: 'resource'}
  | {kind: 'distribute', mode: 'resources' | 'production'}
  | {kind: 'payment'}
  /** OPTIONAL draft re-pick (server lets you change until all pick) — the fork
   *  does NOT surface re-pick; the shell shows a calm "waiting for others" state
   *  (mirrors the desktop DraftFlowOverlay suppression). */
  | {kind: 'draftWait'}
  | {kind: 'cardSelect', mode: CardSelectMode}
  /**
   * LOOK AT N CARDS OFF THE DECK AND KEEP K — «Корпоративные архивы» (7→2),
   * «Деловые контакты» (4→2), «Конкурс изобретений» (3→1), the Leavitt colony,
   * the Delta science stage, the discard-pile diggers.
   *
   * A family of its own, not a `cardSelect` flavour, because it is a different
   * OBJECT: these cards belong to nobody. They came out of the deck a moment
   * ago for this one decision, the picks go to the hand and the rest is
   * discarded — so the surface owes the player a deck to come out of, a source
   * card that explains why, and a physical journey into the dock. The generic
   * card browser can honour none of that, and `mode: 'target'` (its `else`
   * branch) said the opposite of the truth: nothing is being targeted.
   *
   * Routed off the SERVER's `deckPickPrompt` marker — never off the title.
   */
  | {kind: 'deckSelect'}
  /**
   * MANDATORY "pick from your OWN hand" (discard / reveal / keep / copy /
   * place onto Self-Replicating Robots): every candidate is already in the
   * player's hand, so it is served by the HAND SECTION in select mode — the
   * console twin of the desktop КАРТЫ В РУКЕ select overlay — NOT the generic
   * card browser. The player picks on the real hand carousel; a narrowed
   * (conditional) prompt opens with a "suitable only" filter and a single-card
   * pick submits on one A press (no toggle-then-confirm). A shell-section kind.
   */
  | {kind: 'handSelect'}
  | {kind: 'projectCard', mode: 'playFromHand' | 'standardProject' | 'generic'}
  | {kind: 'colony'}
  /**
   * COLLECT THE COLONY BONUS ANOTHER PLAYER'S TRADE PAID YOU (Miranda's «take
   * a card»). A one-press delivery, but a real prompt: the server draws the
   * cards inside the answer, so nothing lands in a hand its owner has not
   * looked at. Served by the COLONY WORKSPACE — answering takes the player to
   * the colony that paid, where the payout presents like every other one.
   * Routed off the server's `colonyBonusPrompt` marker, never the title.
   */
  | {kind: 'colonyBonus'}
  /**
   * A STAND-ALONE PARTY PICK of the Mars Parliament (Turmoil Redux) — the new
   * chairman choosing which own resolution gives up a delegate for the seat.
   * (The VOTE and the party actions are never top-level: they are branches of
   * the action menu, found by the Parliament workspace through their markers.)
   * Served by the PARLIAMENT workspace, off the server's `votePrompt` marker.
   */
  | {kind: 'party'}
  /**
   * THE SITTING'S CONFIRMATION (Turmoil Redux, the soft gates —
   * docs/claude/console/parliament-soft-gates.md): ONE prompt of the seat at
   * the sitting's end, «Закрыть заседание» (`close`) — never a barrier: the
   * next generation already runs and this seat is admitted to it on its
   * answer. A plain `option` on the wire, routed off the server's own
   * `parliamentPhasePrompt` marker — never its title. Served INSIDE the
   * Parliament workspace's sitting flow («ПАРЛАМЕНТ › ЗАСЕДАНИЕ › ИТОГИ»): A on
   * the results is the answer.
   */
  | {kind: 'parliamentPhase', stage: ParliamentPhaseStage}
  /**
   * THE CHAIRMAN-QUEST GATE (Turmoil Redux): the quest's count was reached
   * inside the player's own action and the server has applied NOTHING — the
   * seat, the Agenda step and its bonus all wait for this confirm. A plain
   * `option` on the wire, routed off the server's `chairmanQuestPrompt`
   * marker. Served INSIDE the Parliament workspace by the «ПРЕДСЕДАТЕЛЬСТВО»
   * flow, which is the whole point of the gate: the presentation of the step
   * lives in that section, and a section that is not on screen plays it into
   * nothing.
   */
  | {kind: 'chairmanQuest'}
  /**
   * TAKE THE CARDS AN EXTERNAL EFFECT DREW FOR YOU — another player's action
   * (MarsBot included) fired an effect that granted the viewer cards (Solar
   * Logistics on a foreign space event, Sponsored Academies' «all opponents
   * draw»). The cards were drawn at the trigger and are withheld from the
   * hand; this `SelectCard` is the mandatory take. Served by the dedicated
   * «Добор карты» workspace — announced first, opened by the player's A,
   * non-minimizable once open (the take is the only way out). Routed off the
   * SERVER's `externalDrawPrompt` marker, never the title.
   */
  | {kind: 'externalDraw'}
  /**
   * The Venus ALT-TRACK bonus. Two server SHAPES for one decision — the base
   * bonus is an `and` of six amounts, the 30 % final bonus is an `or` whose
   * branches decide where the extra WILD resource goes — so the MARKER routes
   * it, never the type (the same structural rule `startGamePrompt` follows).
   */
  | {kind: 'venusBonus', mode: 'standard' | 'final'}
  /** Stormcraft: cover N heat with stock heat (1 each) and floaters (2 each). */
  | {kind: 'spendHeat'}
  /**
   * A MARSBOT ATTACK the player must answer — «выберите свою карту и снимите с
   * неё ресурс». On the wire it is an ordinary `SelectCard` over the victim's
   * own tableau, which the router used to classify as `cardSelect: 'target'`
   * and serve through the generic full-screen card browser: one card blown up
   * to half a 4K screen, under a raw English title whose only mention of the
   * attacker was the source card's English name in brackets.
   *
   * Its own family, because it is a different EVENT: nothing is being gained,
   * the player did not ask for it, and the three questions it owes — who did
   * this, with what, and what does it cost me — are answered by nothing in the
   * generic browser. Routed off the SERVER's `botAttackPrompt` marker.
   */
  | {kind: 'botAttack'}
  | {kind: 'composite'}
  | {kind: 'initialDraft'}
  | {kind: 'startSequence', prompt: 'corporationPlay' | 'corporationPay' | 'corporationSelection' | 'preludeSelection'
      | 'corporationMerge' | 'campaignBonus' | 'campaignLegacy' | 'tenderCompensation'}
  /**
   * The corporation's MANDATORY FIRST ACTION ('Take first action of X') —
   * it arrives on the player's own FIRST TURN (after the opponent moved).
   * Inside the START FLOW (`corpFirstActionInStartFlow`) it is the Game
   * Start Workspace's own final conditional stage — the scene serves it
   * seamlessly after the preludes. Outside the start flow (a mid-game
   * merger chain acquiring a corp with a first action) the dedicated
   * confirm modal serves it, exactly as before.
   */
  | {kind: 'corpFirstAction'}
  | {kind: 'aresGlobal'}
  /** Out-of-scope / unmapped — renders the honest guard panel, NEVER silence. */
  | {kind: 'unknown', inputType: string};

export type TaskKind = ConsoleTask['kind'];

/**
 * Kinds served natively today: the shell's own surfaces (actionMenu/space)
 * + the T1 ConsoleTaskHost primitives + T2 cardSelect + T3 payment/
 * projectCard + T4 colony + T5 initialDraft/startSequence (the start
 * scene). The red-list spec mirrors this set.
 */
export const NATIVE_KINDS: ReadonlySet<TaskKind> = new Set<TaskKind>([
  'actionMenu', 'space',
  'choice', 'player', 'amount', 'resource', 'distribute',
  'cardSelect', 'deckSelect', 'handSelect', 'payment', 'draftWait',
  'projectCard', 'colony', 'colonyBonus', 'externalDraw', 'awardFunding',
  'initialDraft', 'startSequence', 'corpFirstAction',
  // The Mars Parliament's stand-alone party pick, the sitting's two gates and
  // the chairman-quest gate (Turmoil Redux).
  'party', 'parliamentPhase', 'chairmanQuest',
  // The three that used to fall through to the DESKTOP modal inside the
  // console shell — each now has its own console-native surface.
  'venusBonus', 'spendHeat', 'aresGlobal',
  // …and the MarsBot attack, which used to be served by the generic card
  // browser with none of its context.
  'botAttack',
]);

/** Kinds handled by shell surfaces that need NO task host (detector base). */
export const SHELL_NATIVE_KINDS: ReadonlySet<TaskKind> = new Set<TaskKind>(['actionMenu', 'space']);

/**
 * Kinds served by SHELL SECTIONS (not the task host): the play-from-hand /
 * standard-project prompts ride the hand carousel & the standard-projects
 * sheet; a MANDATORY hand pick (`handSelect` — discard / reveal / place)
 * rides the hand carousel in select mode; a colony pick rides the colonies
 * rail in pick mode; FREE award funding (Vitor) rides the premium awards MA
 * screen in free-sponsorship mode. The shell auto-opens the surface;
 * navigating away DEFERS the task (amber chip).
 */
export const SHELL_SECTION_KINDS: ReadonlySet<TaskKind> = new Set<TaskKind>(['projectCard', 'handSelect', 'colony', 'colonyBonus', 'externalDraw', 'awardFunding', 'corpFirstAction', 'party', 'parliamentPhase', 'chairmanQuest']);

/**
 * …of those, the kinds whose console surface ALWAYS exists — the answer to
 * «may the DESKTOP fallback modal rise for this prompt?».
 *
 * A section prompt has a deliberate window in which none of its DOM is
 * mounted: it is ANNOUNCED first (`consoleMandatoryGate`) and its screen opens
 * on the player's press. Judging «is this served?» by what is on screen makes
 * that window look unserved, and the legacy `MandatoryInputModal` rises into
 * it — which is how the remote colony-bonus collect («Заберите 1 карту с
 * колонии Миранда») shipped as a legacy dialog over the board, and answering
 * it THERE bypassed the console's own door: no entry armed, no claim, so the
 * card flew to a full-bleed reveal instead of into the colony that paid it.
 *
 * `projectCard` joined the set in desktop-removal wave 2: its two real
 * shapes (play from hand / a standard project) are section-served as before,
 * and the DEGENERATE third — candidates that are neither, or an empty list —
 * now has a native console surface (`mode: 'generic'`, served by
 * ConsoleTaskHost's card browser + payment stage), so the legacy modal has
 * no remaining role and was deleted with the radio stack.
 */
export const SECTION_SERVED_KINDS: ReadonlySet<TaskKind> = new Set<TaskKind>(['projectCard', 'handSelect', 'colony', 'colonyBonus', 'externalDraw', 'awardFunding', 'corpFirstAction', 'party', 'parliamentPhase']);

/** Where the player is standing right now, as the surface map sees it. */
export type ShellSurfaceContext = {
  /** `consoleState.section`. */
  section: string,
  /** `consoleState.sheet` (undefined = no sheet open). */
  sheet: string | undefined,
  /** The corporation's first-action confirm is up (it has no section). */
  corpFirstActionOpen: boolean,
  /** The external-draw take workspace renders (a zone-less scene — it
   *  projects onto neither navigation axis, so the axes cannot say it). */
  externalDrawOpen: boolean,
  /*
   * (`handEmbedded` / `coloniesEmbedded` are GONE. They existed for exactly one
   * reason: `section` used to LIE when a screen was hosted as a step of another
   * flow — the hand teleported into the start still reported `section: 'board'`,
   * so the central ask banner painted itself across the host's breadcrumb tail.
   * `section` is a projection of the workspace stack now, and the DEEPEST
   * projecting frame wins, so «the player is standing where the pick is
   * answered» is what it already says.)
   */
};

/**
 * IS THE PLAYER STANDING WHERE THIS TASK IS ANSWERED?
 *
 * Every shell-section kind has exactly ONE target surface — the screen
 * `openShellTaskSurface` opens for it. This is that map, stated once.
 *
 * It exists because the alternative is an inline gate expression, and the
 * console has already paid for four of those drifting apart
 * (`consolePromptAdmission`). Its consumer is the central ask BANNER, whose
 * whole meaning is «what you owe is NOT on the screen you are looking at»:
 * on the target surface the ask is already stated by that surface's own
 * header and command bar, so repeating it is noise; anywhere else it is the
 * only thing that says where to go back to.
 */
export function shellTaskOnSurface(task: ConsoleTask | undefined, ctx: ShellSurfaceContext): boolean {
  if (task === undefined) {
    return false;
  }
  switch (task.kind) {
  case 'projectCard':
    // GENERIC is HOST-served (taskServedByHost) — it has no section surface,
    // so standing on the std sheet must not read as «answered here».
    if (task.mode === 'generic') {
      return false;
    }
    return task.mode === 'playFromHand' ?
      ctx.section === 'hand' :
      ctx.sheet === 'standardProjects';
  case 'handSelect':
    return ctx.section === 'hand';
  case 'colony':
  case 'colonyBonus':
    return ctx.section === 'colonies';
  case 'awardFunding':
    return ctx.sheet === 'awards';
  case 'corpFirstAction':
    return ctx.corpFirstActionOpen;
  case 'externalDraw':
    return ctx.externalDrawOpen;
  case 'party':
  case 'parliamentPhase':
    return ctx.section === 'parliament';
  default:
    // Not a shell-section kind — it has no surface of this family at all.
    return false;
  }
}

/**
 * CAN THIS SCREEN ANSWER THIS TASK — by its MODE, never by its kind alone. Two workspaces serve the kind `projectCard`:
 * the hand plays a card from it, the Standard Projects choose a project, and neither answers for the other (a generic
 * one is the task host's, no workspace's). Read by the kind, a standard project asked while the player looked at their
 * hand was «served in place» by the hand: no plate, and the Standard Projects opened in place of what they looked at.
 * The same truth as `shellTaskOnSurface`, asked of a frame instead of the axes. PURE.
 */
export function screenAnswersTask(frame: string, task: ConsoleTask): boolean {
  if (task.kind !== 'projectCard') {
    return true;
  }
  switch (task.mode) {
  case 'standardProject': return frame === 'standard-projects';
  case 'playFromHand': return frame !== 'standard-projects';
  default: return false;
  }
}

/**
 * A FOLLOW-UP STEP — the prompt kinds whose surface opens as a STEP INSIDE the
 * flow that produced it, together with the crumb tail that step carries.
 *
 * ONE PRESS CAN PRODUCE SEVERAL EFFECTS, and the server sends them in one
 * response: «Научная колония» draws 2 cards and defers a `SelectColony`. The
 * draw's surface must be worked through first (`followUp` in
 * consolePromptAdmission holds the step's door), which makes «a step is OWED»
 * a real state of the flow — and while it lasts:
 *
 *   · the flow may not CONCLUDE (`owed-step` in consoleWorkspaceFlow) — its
 *     workspace is the step's host-to-be;
 *   · the host may not fold its descent — the zone the step will teleport into
 *     is that descent's own;
 *   · the CRUMB names the step already, because a breadcrumb only ever moves
 *     FORWARD: falling back to «РОЗЫГРЫШ» for the gap between the batch leaving
 *     and the door opening would step backwards through a flow that does not.
 *     The value is the SAME key `openColoniesForPrompt` pushes as the frame's
 *     stage, so the line animates once and then stands still.
 *
 * A table rather than a `=== 'colony'` at three call sites: a new step-shaped
 * follow-up is a row here, and the crumb / the hold / the door read the one
 * answer. Deliberately NOT `handSelect` — a discard the played card forced is
 * not a step of the play (it needs the hand's own browse layer, which the
 * play's descent has parked; see `servedPromptHolds` in `concludeWorkspaceFlow`).
 */
/**
 * The crumb tail of a hosted DELEGATE GRANT step — the Parliament's own word
 * for its vote mode (`parliamentCrumbSubject`), so the hosted step and the
 * standalone screen name the same place.
 */
export const DELEGATE_GRANT_STEP_STAGE = 'Voting';

/**
 * THE PARTY QUESTIONS THE PARLIAMENT SERVES, by the marker each one carries — ONE list, read by everybody who asks «is this one of the
 * Parliament's» (the route of a live question, its step inside the play that raised it, the door that stands the workspace up). It was written
 * out four times, and one of the four forgot `supportPrompt`: a page opened on «Партийные санкции» had its mode, its door and its stage, and
 * the route called the question unknown («Этот запрос пока недоступен в консольном режиме», the questions' gallery, 2026-12-26). A party question
 * with none of them is classic Turmoil's — the honest guard.
 */
const PARLIAMENT_PARTY_MARKERS = ['votePrompt', 'supportPrompt', 'delegatePrompt', 'bannerPrompt'] as const satisfies ReadonlyArray<keyof PlayerInputModel>;
export function parliamentPartyPrompt(prompt: PlayerInputModel | undefined): boolean {
  return prompt !== undefined && PARLIAMENT_PARTY_MARKERS.some((marker) => prompt[marker] !== undefined);
}
/** …and those of them that are a STEP of some play — every one but the sitting's own pick of the chairman's seat. */
export function parliamentPartyStep(prompt: PlayerInputModel | undefined): boolean {
  return parliamentPartyPrompt(prompt) && (prompt?.votePrompt === undefined || prompt.votePrompt.source === 'grant');
}

/**
 * A PARTY STEP OF THE FIRST ACTION — the Parliament question a corporation's first action raises AFTER its confirm:
 * Septem Tribus:redux's banner pick (`bannerPrompt`) and The Deimos Group's delegate grant (TR83 — «add a delegate to
 * any resolution», `votePrompt.source === 'grant'`). Keyed on the structural markers only; the shell opens it as a
 * scene step of the START workspace (`startPartyStepDue`), never as a Parliament standing over the start.
 */
export function firstActionPartyStep(prompt: PlayerInputModel | undefined): boolean {
  return prompt?.bannerPrompt !== undefined || prompt?.votePrompt?.source === 'grant';
}

/**
 * The crumb tail of a hosted PARTY PICK — the Parliament's own word for the
 * mode that serves it: a delegate grant's VOTE («ГОЛОСОВАНИЕ») or a card's
 * SUPPORT-AREA pick (TR12 — «САНКЦИИ», by what the pick does to the area).
 * Keyed on the prompt's structural marker; one answer for the staged door's
 * frame and the live door's.
 */
export function partyStepStageOf(prompt: PlayerInputModel | undefined): string {
  // …and Septem Tribus:redux's BANNER pick (the first action's cube — «ЗНАМЯ»).
  if (prompt?.bannerPrompt !== undefined) {
    return bannerStepStageOf(prompt.bannerPrompt);
  }
  if (prompt?.delegatePrompt !== undefined) {
    // …and a card's DELEGATE pick (TR72 — «ИЗГНАНИЕ», by what the pick does to the figure).
    return delegateStepStageOf(prompt.delegatePrompt);
  }
  return prompt?.supportPrompt !== undefined ? supportStepStageOf(prompt.supportPrompt) : DELEGATE_GRANT_STEP_STAGE;
}

/**
 * The crumb tail of a hosted AGENDA WALK (Turmoil Redux TR04 — a card that
 * walks the marker by being played): the track's own word, the one the tier's
 * kicker and the band print (`AGENDA_WALK_STAGE_KEY`). NOT a row of
 * `FOLLOW_UP_STEP_STAGES`: that table is keyed by a PROMPT's kind, and the
 * walk asks nothing — it is owed by the play's own preview step
 * (`agendaWalk`) and paid by the answer's record (`agendaWalk.ts`).
 */
export const AGENDA_WALK_STEP_STAGE = 'Agenda track';

/**
 * …and its FIRST beat when the same play took the CHAIR (TR76 Vote Of No Confidence:redux — «remove the current
 * Chairman, seat your own from the reserve, advance 1 step»): «КРЕСЛО», the glossary's word for the office's step (§4).
 * The section's crumb advances it to `AGENDA_WALK_STEP_STAGE` once the delegate has sat down.
 */
export const AGENDA_WALK_SEAT_STEP_STAGE = 'Seat';

/**
 * …and of a hosted RALLY OF NEUTRAL DELEGATES (Turmoil Redux TR31 Nationalist
 * Movement — a card that places neutral cubes by being played): «ДЕЛЕГАТЫ»,
 * one word (owner's decision 3) — the stage, never an echo of the root's noun
 * or of the card's name; the band's kicker says «НЕЙТРАЛЬНЫЕ ДЕЛЕГАТЫ». The
 * same key `consoleParliamentFlow.NEUTRAL_RALLY_STAGE_KEY` prints for the stage.
 */
export const NEUTRAL_RALLY_STEP_STAGE = 'Delegates';

const FOLLOW_UP_STEP_STAGES: Partial<Record<TaskKind, string>> = {
  // The name `ConsoleColoniesSection` publishes UP for an embedded pick (its
  // `embeddedCrumb` default) and the one `openColoniesForPrompt` pushes — ONE
  // stage, ONE word, so the tail animates once and then stands still. It said
  // «КОЛОНИИ» here and the section corrected it to «ВЫБОР КОЛОНИИ» a frame
  // later: two animations to say one thing.
  colony: 'Colony selection',
};

/**
 * …and the SAME table for a prompt an ENACTED RESOLUTION raised (Turmoil
 * Redux): every ask of the political phase — the payout's recipient pick, the
 * mandatory take of the cards it drew, the winner's tile — is a STEP of the
 * Parliament's sitting flow, under the stage name the sitting publishes for it
 * (`consoleSittingFlow.sittingStageKey`, one key here and there). Keyed on the
 * prompt's structural SOURCE, never on its title: the same `cardSelect` from a
 * card action is nobody's step.
 */
const RESOLUTION_STEP_STAGES: Partial<Record<TaskKind, string>> = {
  cardSelect: 'Choice',
  choice: 'Choice',
  externalDraw: 'Intake',
  // A DISCARD from hand the resolution demands (Pluto's «draw 1, then discard 1» — Colonial Affairs): the
  // HAND is the hosted step, in its discard mode, under one word — unlike a card's forced discard (above),
  // which is nobody's step. The same key `consoleSittingFlow.sittingStageKey` prints for the step.
  handSelect: 'Discarding',
  // The winner's COLONY (Colony Contest): the colonies SCREEN is the hosted step, under one word — the same key
  // `consoleSittingFlow.sittingStageKey` prints for the step and `openColoniesForPrompt` pushes for the frame.
  colony: 'Colonies',
  space: 'Placement',
};

/**
 * Does this prompt open as a step INSIDE the flow that produced it, and under
 * what crumb tail? `undefined` = not a step-shaped follow-up. With the prompt
 * itself (`wf`) a RESOLUTION-sourced ask answers from its own table; without
 * it only the source-less follow-ups are known.
 */
export function followUpStepStage(kind: TaskKind | undefined, wf?: PlayerInputModel): string | undefined {
  if (kind === undefined) {
    return undefined;
  }
  // A TABLE'S ANSWER TO A STEP OF THE CAREER (TR78 Arwind Inc.): a step of the flow that walked the marker (the quest,
  // the sitting, a law's seat step, a card's play), under the word of WHAT is put down («ИСТРЕБИТЕЛЬ») — never the
  // law's generic «ВЫБОР». Keyed on the marker, before the law's own table.
  if (wf !== undefined && agendaReactionOf(wf) !== undefined) {
    return agendaReactionStageKey(wf);
  }
  // A replaced unit's «where» (RX35) is the seat's own follow-up, not a sitting's step — no stage of the sitting.
  if (wf !== undefined && sittingAskResolution(wf) !== undefined && !isDivertedPick(wf)) {
    // A DISTRIBUTION is the card pick's layout mode: its own one-word stage
    // (`consoleSittingFlow.sittingStageKey`, the same key there and here).
    if (wf.cardResourceDistributionPrompt !== undefined) {
      return 'Distribution';
    }
    return RESOLUTION_STEP_STAGES[kind];
  }
  // A DELEGATE GRANT (Turmoil Redux — the Venus tile's «add 2 delegates to a
  // resolution», `votePrompt.source === 'grant'`): the Parliament's VOTE step
  // opens INSIDE the flow that paid it («КОЛОНИИ › ВЕНЕРА › ГОЛОСОВАНИЕ»), under
  // the same word the Parliament itself uses for the mode. Keyed on the
  // marker: the chairman-seat pick is the same input type and nobody's step.
  if (kind === 'party' && wf?.votePrompt?.source === 'grant') {
    return DELEGATE_GRANT_STEP_STAGE;
  }
  // …and a card's SUPPORT-AREA pick (TR12 Party Sanctions, `supportPrompt`): the Parliament's support-area mode,
  // inside the flow that raised it, under that mode's own word.
  if (kind === 'party' && parliamentPartyStep(wf)) {
    return partyStepStageOf(wf);
  }
  // …and a PARTY ACTION's mandatory discard (the Reds' «then discard 2» — `partyActionPrompt.stage === 'discard'`): a
  // step of the action that drew the cards, under the stage word the hand publishes for it («СБРОС КАРТ» — the
  // glossary reserves it for this tail). Keyed on the marker's FAMILY, never on the party.
  if (kind === 'handSelect' && wf?.partyActionPrompt?.stage === 'discard') {
    return PARTY_DISCARD_STEP_STAGE;
  }
  return FOLLOW_UP_STEP_STAGES[kind];
}

/** The crumb tail of a party action's mandatory discard (glossary §5 — «СБРОС КАРТ», the Reds' tail). */
export const PARTY_DISCARD_STEP_STAGE = 'Card discard';

/**
 * Kinds served by the full-screen START SCENE (T5): the `initialCards`
 * wizard (corporation / preludes / CEO / project buy / summary) and the
 * marked start-sequence prompts (play preludes one by one, apply the corp
 * first action, Merger's corp pick). The shell mounts ConsoleStartScene
 * and routes input to it; B defers to the amber chip like every task.
 */
export const SCENE_KINDS: ReadonlySet<TaskKind> = new Set<TaskKind>(['initialDraft', 'startSequence']);

/**
 * The DEDICATED COMPOSITE surfaces — the prompts that used to fall through to
 * the desktop modal inside the console shell and now each have a console-native
 * band surface of their own: the Venus alt-track bonus, Stormcraft's spend-heat,
 * the planetary-event thresholds and «посмотри N карт колоды, оставь K».
 *
 * They are their OWN family: not host-served (`taskServedByHost` returns
 * undefined for every one of them), not a shell section, not a scene.
 * Membership says three things: the desktop fallback modal stays suppressed for
 * them, the shell counts them as a busy screen (footer under-scene, hand dock
 * compact), and — the one that was missing — they can be MINIMIZED, so the
 * shell owes them a way back. It lived as a private const inside ConsoleShell,
 * which is exactly how the shell's «where do I come back to?» predicate came to
 * enumerate three families and miss the fourth — see `taskMinimizable`.
 */
export const NATIVE_COMPOSITE_KINDS: ReadonlySet<TaskKind> =
  new Set<TaskKind>(['venusBonus', 'spendHeat', 'aresGlobal', 'deckSelect', 'botAttack']);

/**
 * CAN THE PLAYER MINIMIZE THIS PROMPT — and therefore, must the shell offer a
 * way BACK to it? The completeness anchor for «B СВЕРНУТЬ».
 *
 * Every surface that advertises «свернуть» hides itself on
 * `consoleState.task.deferred`, so the ONLY door back is the board-home
 * restore card (`.con-mandatory`), which renders on the shell's
 * `mandatoryDeferredActive`. A kind that can be minimized but is NOT
 * represented there is a SOFT-LOCK, and a silent one: the surface unmounts, no
 * card offers the return, B on the board home does nothing, and the leak
 * detector stays quiet on purpose (a deferred task is deliberately set aside,
 * never stranded). Only a reload recovers.
 *
 * That shipped for the whole NATIVE COMPOSITE family: the predicate listed the
 * task host, the shell sections and the start scene, and «Разместите бонус
 * шкалы Венеры» belongs to none of the three — one press of B and the bonus was
 * unreachable for the rest of the session.
 *
 * TRUE for the four families the shell reads live, in this order:
 *  · the ConsoleTaskHost (and every panel that cascades off it — Government
 *    Support, production loss, the effect decision, the finale);
 *  · a SHELL SECTION (`SHELL_SECTION_KINDS`);
 *  · the full-screen START SCENE (`SCENE_KINDS`);
 *  · a DEDICATED COMPOSITE (`NATIVE_COMPOSITE_KINDS`).
 *
 * FALSE for the rest, and each for its own reason: `actionMenu` / `space` are
 * served by an ALWAYS-MOUNTED surface (there is no panel to fold, so there is
 * nothing to come back to); `draftWait` minimizes as a WORKSPACE, where the
 * parked stack is what offers the way back; `composite` / `unknown` have no
 * console surface at all (the desktop fallback modal / the honest stranded
 * guard), and neither offers «свернуть».
 *
 * Exhaustive over `TaskKind` (no default): a new kind does not compile until it
 * declares which side it is on.
 */
export function taskMinimizable(kind: TaskKind): boolean {
  switch (kind) {
  case 'choice':
  case 'player':
  case 'amount':
  case 'resource':
  case 'distribute':
  case 'payment':
  case 'cardSelect':
  case 'projectCard':
  case 'handSelect':
  case 'colony':
  case 'colonyBonus':
  case 'awardFunding':
  case 'corpFirstAction':
  case 'initialDraft':
  case 'startSequence':
  case 'venusBonus':
  case 'spendHeat':
  case 'aresGlobal':
  case 'deckSelect':
  case 'botAttack':
  case 'party': // the Parliament's chairman-seat pick — a section kind, restored through the Parliament workspace
  case 'parliamentPhase': // the sitting's gate — B collapses the Parliament workspace; the board-home card restores the same stage
    return true;
  // The external-draw take is LOCKED once its workspace is open (the take is
  // the only way out); before opening, the announce plate stands and the
  // player roams freely — «свернуть» never exists for it. The chairman-quest
  // gate is locked on the same reasoning: its flow is one uninterrupted
  // phrase past the commit, and the plate covers the window before it opens.
  case 'chairmanQuest':
  case 'externalDraw':
  case 'actionMenu':
  case 'space':
  case 'draftWait':
  case 'composite':
  case 'unknown':
    return false;
  }
}

/**
 * Is a `corpFirstAction` prompt part of the GAME START FLOW — i.e. served by
 * the Game Start Workspace's own «ПЕРВОЕ ДЕЙСТВИЕ» stage rather than the
 * standalone confirm modal?
 *
 * The honest domain discriminator, not a client latch (it must survive a
 * reload): GENERATION 1 *is* the start of the game. Deliberately NOT
 * `actionsTakenThisGame === 0` — this fork counts the deferred corporation
 * play and every prelude as taken actions (`Player.incrementActionsTaken`
 * fires inside their own runWhenEmpty), so the counter is already past zero
 * when the first-action prompt stands. A first-action prompt in a LATER
 * generation is a mid-game acquisition chain (a merger picking up a corp
 * that still owes its opening move) or a first action the seat PASSED over
 * (below) — those keep the dedicated modal: resurrecting the start
 * workspace mid-game would be a lie about where the player is.
 *
 * …AND A SEAT THAT PASSED HAS LEFT THE OPENING (CI's autopilot on `6593366`,
 * game 333 — Inventrix, the pilot's pass by the wheel over «draw 3 cards»):
 * the server's menu is «the first action | pass» for as long as it is owed,
 * so a pass in generation 1 leaves the ledger standing — and every rule that
 * read «generation 1 + owed» kept the opening alive through the rest of the
 * generation and into the next: the draft opened OVER the start's frame and
 * the start director cured it by level. Past the pass the first action is
 * the next generation's menu, never the opening's last stage.
 *
 * …FOR THE WHOLE OF GENERATION 1, AND THE LIST OF PASSES IS NOT: the server
 * clears it when the action phase ends (`Game.gotoProductionPhase`), so from
 * there to generation 2 that seat read as still in its opening. The start's
 * frame stood up again under the first sitting; at generation 2 its anchor was
 * dead, and the stack's cut at its first dead frame took the sitting with it
 * (`mandatory-gate/loan-returned/parliament`, `console-parliament-water`).
 * The turns being over (`actionTurnsOver`) ends the opening too, for any seat.
 */
export function corpFirstActionInStartFlow(view: PlayerViewModel): boolean {
  return view.game.generation === 1 && !viewerHasPassed(view) && !actionTurnsOver(view.game);
}

/**
 * THE SEAT PASSED OVER ITS FIRST ACTION — read off the LEDGER, which outlives
 * the list of passes: a pass that ends the generation is cleared in the very
 * answer that brings it, so no view ever lists it (a solo seat's always is).
 * The opening ends for a seat only by its pass or with the turns, the turns end
 * only when every seat has passed, and a pass leaves the ledger as it is. So a
 * first action still owed once the opening is over was passed over. One taken
 * where this page could not see it has drained the ledger: that is the news.
 */
export function firstActionPassedOver(view: PlayerViewModel): boolean {
  return (view.pendingInitialActions ?? []).length > 0 && !corpFirstActionInStartFlow(view);
}

/**
 * P55 · FN — A START PRELUDE'S OWN DISCARD (Old Mining Colony: «… Place 1 colony. Discard 1 card.»): the live
 * `handSelect` whose server marker names a PRELUDE as the demanding card (`discardPrompt.source.kind === 'card'`),
 * never a colony's own bonus discard (`colonyBonus` / `colonyRepeat` — those are steps of the colony resolution), in
 * the opening generation. It is a STEP of the start workspace that played the prelude — hosted INSIDE the deployment's
 * body (`start ⊃ hand`), never an interruption to announce. Structural only: the marker and the card's type, never a
 * title. Returns the prelude's name, or undefined.
 *
 * …AND A STARTING CORPORATION'S FIRST ACTION THAT DISCARDS (PC05 Spire · GW — «draw 4 cards, then discard 3 cards»):
 * the same step of the same start, its subject the CORPORATION — the draw is taken first (`followUp` waits for the
 * reveal), then the hand opens INSIDE the start's body, never a plate over it. Returns the corporation's name then.
 */
export function startStepDiscardOf(view: PlayerViewModel): string | undefined {
  const meta = view.waitingFor?.discardPrompt;
  const source = meta?.source;
  if (meta === undefined || source === undefined || source.card === undefined ||
      meta.colonyBonus !== undefined || meta.colonyRepeat !== undefined || !corpFirstActionInStartFlow(view)) {
    return undefined;
  }
  // The server's marker names its kind: a prelude is a `card`, a corporation a `corporation` (`cardDiscard`).
  const type = getCard(source.card)?.type;
  if (source.kind === 'card' && type === CardType.PRELUDE) {
    return source.card;
  }
  return source.kind === 'corporation' && type === CardType.CORPORATION ? source.card : undefined;
}

/**
 * P58 · FS — A START PRELUDE'S «WHICH TILE NEXT» (Project Eden: «Place 1 ocean tile, 1 city tile, and 1 greenery
 * tile» — the order the player's): the live `OrOptions` marked `placementOrderPrompt`, asked by a PRELUDE in the
 * opening's PRELUDES phase. It is a STEP of the start workspace that played the prelude — the scene hosts it in its
 * own body («СТАРТ ПАРТИИ › <пролог> › ОЧЕРЁДНОСТЬ k / n»), never a band of the task host. Structural only (the
 * marker, the card's type, the phase). Returns the prelude's name, or undefined.
 */
export function startPlacementOrderOf(view: PlayerViewModel): CardName | undefined {
  const wf = view.waitingFor;
  const meta = wf?.type === 'or' ? (wf as OrOptionsModel).placementOrderPrompt : undefined;
  if (meta === undefined || !corpFirstActionInStartFlow(view) || view.game.phase !== Phase.PRELUDES) {
    return undefined;
  }
  return getCard(meta.source)?.type === CardType.PRELUDE ? meta.source : undefined;
}

/**
 * Option types the task host can serve inside a `choice` (T9 one-level
 * wizard): leaves, board picks, and every nested input it has a native
 * body for. NOT here (→ the desktop modal): `and` composites (combined
 * multi-child submit) and deeper `or` nesting.
 */
const NESTABLE_OPTION_TYPES: ReadonlySet<string> = new Set([
  'option', 'space',
  'card', 'payment', 'amount', 'player', 'resource', 'resources', 'productionToLose',
]);

function isHandSubset(view: PlayerViewModel, cards: ReadonlyArray<{name: string}> | undefined): boolean {
  if (cards === undefined || cards.length === 0) {
    return false;
  }
  const hand = new Set<string>([
    ...view.cardsInHand.map((c) => c.name),
    ...(view.thisPlayer.selfReplicatingRobotsCards ?? []).map((c) => c.name),
  ]);
  return cards.every((c) => hand.has(c.name));
}

/**
 * Classify the CURRENT top-level server prompt. `undefined` = nothing
 * pending (client-initiated flows — play card, trade, sale — are owned by
 * the shell, not derived here).
 */
export function taskFor(view: PlayerViewModel): ConsoleTask | undefined {
  const wf: PlayerInputModel | undefined = view.waitingFor;
  if (wf === undefined) {
    return undefined;
  }

  // A SITTING'S EARLY CLOSE IS NOT A DEMAND (the soft gates, Р-1; the owner, 2026-10-28): the server's courtesy
  // offer stands in the slot while the law asks another seat — the sitting's reward page offers it as its A
  // (`sittingPositionOf(...).earlyClose`), and nothing else may announce it, badge it or strand on it. Read by the
  // structural marker, never the title; the server marks it `optional` too (never GO, never a lit chip).
  if (wf.parliamentPhasePrompt?.early === true) {
    return undefined;
  }

  // MARKERS outrank the raw type — the structural rule. The Venus alt-track
  // bonus takes TWO shapes (`and` for the base, `or` for the final wild step)
  // and the spend-heat prompt is an `and` that is really a payment; classifying
  // either by type would drop both back onto the generic composite carve-out.
  if (wf.venusBonusPrompt !== undefined) {
    return {kind: 'venusBonus', mode: wf.venusBonusPrompt.kind};
  }
  if (wf.spendHeatPrompt !== undefined) {
    return {kind: 'spendHeat'};
  }
  // A DISTRIBUTION of a card resource over several cards — an `and` of amounts
  // on the wire, and the marker is the only thing that says the amounts are
  // CARDS (their faces, the sum, the VP of every amount). Classified by type it
  // would fall onto the faceless composite carve-out, which is exactly where
  // it used to land: the card-target chassis serves it in layout mode.
  if (wf.cardResourceDistributionPrompt !== undefined) {
    return {kind: 'cardSelect', mode: 'distribute'};
  }
  // A MARSBOT ATTACK — an ordinary `SelectCard` on the wire, and the marker is
  // the ONLY thing that says the player is being attacked rather than choosing
  // where to put something. Classified by type it lands in the generic card
  // browser (which is exactly where it used to land).
  if (wf.botAttackPrompt !== undefined) {
    return {kind: 'botAttack'};
  }
  // A colony bonus another player's trade owes the viewer: a bare
  // `SelectOption` on the wire, and its whole meaning is the MARKER (which
  // colony pays, whose trade, which cube). Classified by type it would be an
  // anonymous «Подтвердить» with nowhere to go.
  if (wf.colonyBonusPrompt !== undefined) {
    return {kind: 'colonyBonus'};
  }
  // The mandatory TAKE of an external draw — an ordinary `SelectCard` on the
  // wire; the marker carries its whole meaning (cause, initiator, trigger).
  // Classified by type it would land in the generic card browser.
  if (wf.externalDrawPrompt !== undefined) {
    return {kind: 'externalDraw'};
  }

  // Start-of-game markers outrank the raw type (a marked SelectCard is the
  // START SEQUENCE's, not a generic card pick) — the structural-marker rule.
  const start = wf.startGamePrompt;
  if (start !== undefined) {
    // The corp FIRST ACTION is a first-TURN prompt, not a start-scene one:
    // it rides the «Разыграно» overlay's action mode (spec: the mandatory
    // first action belongs to the player's first turn, after the opponent).
    if (start.kind === 'corporationInitialAction') {
      return {kind: 'corpFirstAction'};
    }
    return {kind: 'startSequence', prompt: start.kind};
  }

  // THE SITTING'S GATES (Turmoil Redux) ride a plain `option`; the server's own
  // marker outranks the raw type, exactly as the start-game and vote markers do.
  if (wf.parliamentPhasePrompt !== undefined) {
    return {kind: 'parliamentPhase', stage: wf.parliamentPhasePrompt.stage};
  }
  // …and the CHAIRMAN-QUEST gate, on the same terms (a plain `option` whose
  // whole meaning is its marker).
  if (wf.chairmanQuestPrompt !== undefined) {
    return {kind: 'chairmanQuest'};
  }

  switch (wf.type) {
  case 'initialCards':
    return {kind: 'initialDraft'};

  case 'or': {
    const title = inputTitleText(wf.title) ?? '';
    if (isActionMenuTitle(title)) {
      return {kind: 'actionMenu'};
    }
    if (wf.awardFundingPrompt?.free === true) {
      return {kind: 'awardFunding'};
    }
    // THE WORLD GOVERNMENT'S QUESTION by its MARKER (P67 · GK — never its title): the generation's own step is the
    // «Поддержка правительства» dialog; a card's ACTION acting as the government (World Government Advisor — normally
    // pre-collected by its composer, so this is the reload / API fallback) or a colony's bonus is the source's own
    // contextual choice — a step of the flow that asked it, hosted there, never the solar phase's dialog.
    const wgt = (wf as OrOptionsModel).worldGovernmentPrompt;
    if (wgt !== undefined) {
      return {kind: 'choice', flavor: wgt.source === 'solar-phase' ? 'wgt' : 'contextual'};
    }
    // STRUCTURAL, before the generic fallback: the Hydronetwork owns this one.
    if (wf.deltaBonusPrompt !== undefined) {
      return {kind: 'choice', flavor: 'deltaBonus'};
    }
    // P58 · FS — a card's «which tile next» (`placementOrderPrompt`): a STEP of the play that asked it, hosted by
    // the play's own host (the start — `startPlacementOrderOf` — or the hand's prelude chain); the task host only
    // where nobody hosts it. Before `contextual`: it carries a choiceContext too.
    if ((wf as OrOptionsModel).placementOrderPrompt !== undefined) {
      return {kind: 'choice', flavor: 'placementOrder'};
    }
    return {kind: 'choice', flavor: wf.choiceContext !== undefined ? 'contextual' : 'generic'};
  }

  case 'option':
    return {kind: 'choice', flavor: 'confirm'};
  case 'player':
    return {kind: 'player'};
  case 'amount':
    return {kind: 'amount', flavor: 'generic'};
  case 'deltaProject':
    // The Hydronetwork energy stepper — the amount family (normally
    // pre-answered by the hydro confirm batch; standalone = a divergence).
    return {kind: 'amount', flavor: 'delta'};
  case 'deltaStageReward':
    // The reward-only stage claim (Dutch Mountains) — normally pre-answered
    // by the composer's batch; standalone = a divergence. The amount family
    // serves it as a numbered pick over the claimable positions.
    return {kind: 'amount', flavor: 'delta'};
  case 'deltaEspionage':
    // Corporate Espionage's standalone ask (a refused/stale batch answer, a
    // reconnect): the Hydronetwork workspace serves it through the espionage
    // pick door — never a modal, never the host.
    return {kind: 'choice', flavor: 'espionage'};
  case 'deltaBlockade':
    // Modular Floodgates' standalone target ask — the SAME dedicated
    // workspace serves it through the blockade pick door (the espionage
    // contract); structural off the input's own type.
    return {kind: 'choice', flavor: 'espionage'};
  case 'resource':
    return {kind: 'resource'};
  case 'resources':
    return {kind: 'distribute', mode: 'resources'};
  case 'productionToLose':
    return {kind: 'distribute', mode: 'production'};
  case 'payment':
    return {kind: 'payment'};

  case 'projectCard': {
    // THREE structural shapes (never a title):
    //  · playFromHand — every candidate is in the hand ∪ SRR host
    //    (EccentricSponsor / EcologyExperts) → the hand workspace;
    //  · standardProject — every candidate IS a standard project by the
    //    client manifest's own card type (EstablishedMethods) → the
    //    standard-projects sheet;
    //  · generic — anything else: foreign candidates (Odyssey's played
    //    events) or an empty list → the task host's native browser+payment
    //    surface (desktop-removal wave 2; the legacy modal fallback is gone).
    // The old two-way split silently mis-served foreign candidates as
    // standard-project rows with generic icons.
    if (isHandSubset(view, wf.cards)) {
      return {kind: 'projectCard', mode: 'playFromHand'};
    }
    const cards = wf.cards ?? [];
    const allStandard = cards.length > 0 &&
      cards.every((c) => getCard(c.name)?.type === CardType.STANDARD_PROJECT);
    return {kind: 'projectCard', mode: allStandard ? 'standardProject' : 'generic'};
  }

  case 'card': {
    // OPTIONAL draft re-pick (the ONLY place the server sets `optional`,
    // Draft.ts): the fork deliberately does NOT offer re-picking — surface a
    // calm "waiting for the other players" state instead (desktop parity —
    // DraftFlowOverlay.cardInput suppresses the grid on `optional === true`).
    if (wf.optional === true) {
      return {kind: 'draftWait'};
    }
    // THE DRAFT PICK — the server's own structural marker (Draft.askPlayerToDraft
    // attaches it to every variant's pick), checked before the hand-subset
    // heuristic on purpose: a prelude/CEO draft's candidates can coincide with
    // dealt cards, and a draft pick is never a hand selection. The old
    // `buttonLabel === 'Keep'` sniff (a dead branch — the real prompt says
    // 'Select') is replaced by the marker, so the mode is finally LIVE.
    if (wf.draftPrompt !== undefined) {
      return {kind: 'cardSelect', mode: 'draft'};
    }
    const buttonLabel = wf.buttonLabel ?? '';
    // Every candidate already in hand (incl. Self-Replicating Robots hosts) =>
    // a "pick from your hand" prompt (discard / reveal / keep / place) => the
    // hand section's select mode, NOT the generic card browser.
    if (isHandSubset(view, wf.cards)) {
      return {kind: 'handSelect'};
    }
    if (buttonLabel === 'Keep') {
      return {kind: 'cardSelect', mode: 'draft'};
    }
    // THE DECK REVEAL — the server's own structural marker, checked before the
    // `buyMode` split and before the generic fallthrough.
    //
    // Scoped to the KEEP grammar on purpose. A PAYING reveal (Inventors' Guild,
    // the research buy, Tate) is already a first-class flow — the card-actions
    // workspace's embedded «ПОКУПКА» stage and the research rise — with cost
    // badges, an affordability check and a payment prompt behind it. Those are
    // not missing anything, so they keep their home; the marker rides along on
    // them anyway (it describes what the cards ARE), which is what will let a
    // later iteration unify the two without another server change.
    // …and the MID-GAME PRELUDE PICK (P91 WG Project — mode `play`: the pick is played at once, the rest goes to
    // the prelude discard pile) is the SAME surface on the same engine, dealt off the prelude deck it names.
    if (wf.deckPickPrompt?.mode === 'keep' || wf.deckPickPrompt?.mode === 'play') {
      return {kind: 'deckSelect'};
    }
    // A PAYING reveal is the purchase BY ITS MARKER, whatever it can afford: `buyMode` is false at
    // `max 0` («You cannot afford any cards» / «Ok» — the player still SEES what was turned over and
    // where it goes), and that prompt used to fall through to the generic target browser — no deck,
    // no source, no discard. The purchase stage reads `max 0` itself (nothing pickable, RT = OK).
    if (wf.deckPickPrompt?.mode === 'buy') {
      return {kind: 'cardSelect', mode: 'buy'};
    }
    // Structural buy marker (ChooseCards) — NOT a `title.includes('buy')` sniff,
    // which broke once i18n rewrote the translatable title in place.
    if (wf.buyMode === true) {
      return {kind: 'cardSelect', mode: 'buy'};
    }
    return {kind: 'cardSelect', mode: 'target'};
  }

  case 'space':
    return {kind: 'space'};
  case 'colony':
    return {kind: 'colony'};
  case 'and':
    return {kind: 'composite'};
  case 'aresGlobalParameters':
    return {kind: 'aresGlobal'};

  case 'party':
    // The Mars Parliament's stand-alone party pick (the chairman seat) is
    // served by the Parliament workspace — off its STRUCTURAL marker. A
    // classic-Turmoil party prompt (no marker) stays the honest guard.
    // …and a card's DELEGATE pick (TR72, `delegatePrompt`): the Parliament's delegate mode serves it — a live door
    // (re-asked, a reload) stands on the same section kind as the chairman seat.
    // …and Septem Tribus:redux's BANNER pick (`bannerPrompt` — the first action's cube): the Parliament's banner mode.
    // …and a card's SUPPORT-AREA pick (TR12, `supportPrompt`): the Parliament's support-area mode.
    if (parliamentPartyPrompt(wf)) {
      return {kind: 'party'};
    }
    return {kind: 'unknown', inputType: wf.type};

  // Out-of-module-scope prompt families (Turmoil / Underworld / global
  // events) — the honest guard, never a silent dead end.
  case 'delegate':
  case 'globalEvent':
  case 'claimedUndergroundToken':
  default:
    return {kind: 'unknown', inputType: wf.type};
  }
}

/**
 * Is the current prompt served natively by the console shell already?
 * (Everything else must show SOME surface — a fallback modal during the
 * CTS rollout, the guard panel when nothing exists — the leak detector's
 * stranded-prompt check enforces exactly that.)
 */
export function isNativelyHandled(task: ConsoleTask | undefined): boolean {
  return task !== undefined && NATIVE_KINDS.has(task.kind);
}

/**
 * Does the ConsoleTaskHost FULLY serve this prompt? True for the T1
 * primitives + the T2 card browser + the T3 payment lanes + (T9) a
 * `choice` whose options nest HOSTABLE inputs — the host opens them as a
 * ONE-LEVEL wizard step (pick the branch → complete the nested input →
 * the response is or-wrapped; B returns to the list). The remaining
 * honest carve-out is COMPOSITES: an `and` option (combined multi-child
 * submit — the same gap the desktop premium system defers to its legacy
 * AndOptions.vue) and DEEPER `or` nesting stay on the desktop modal.
 * Leaf options (`option`) and board picks (`space` — routed through the
 * shell's headless SelectSpace) are served as before. The shell
 * suppresses the desktop modal EXACTLY when this returns a task (no dead
 * ends, ever). SHELL_SECTION_KINDS (projectCard / handSelect / colony /
 * awardFunding) are native too but served by shell SECTIONS, not this host.
 */
export function taskServedByHost(view: PlayerViewModel): ConsoleTask | undefined {
  const task = taskFor(view);
  if (task === undefined) {
    return undefined;
  }
  switch (task.kind) {
  case 'player':
  case 'amount':
  case 'resource':
  case 'distribute':
  case 'cardSelect': // T2: the card browser (draft / buy / select / target)
  case 'payment': // T3: the native payment lanes (SelectPayment prompts)
    return task;
  case 'projectCard':
    // Only the GENERIC shape is host-served (wave 2): pick a foreign
    // candidate in the browser, pay, one {type:'projectCard'} submit. The
    // two real shapes stay section-served (hand / standard-projects sheet).
    return task.mode === 'generic' ? task : undefined;
  case 'choice': {
    const wf = view.waitingFor;
    // A dedicated workspace serves it — the host must NOT raise a modal beside
    // it. (Rendering both is exactly what shipped: the contextual-choice modal
    // over a live Hydronetwork zone, one offer, two surfaces.)
    if (task.flavor === 'deltaBonus' || task.flavor === 'espionage') {
      return undefined;
    }
    // P58 · FS — the start's own step in the opening; elsewhere the host serves it (a hand chain teleports it).
    if (task.flavor === 'placementOrder' && startPlacementOrderOf(view) !== undefined) {
      return undefined;
    }
    if (wf?.type === 'option') {
      return task; // bare confirm — always a leaf
    }
    if (wf?.type === 'or') {
      const served = wf.options.every((o) => NESTABLE_OPTION_TYPES.has(o.type));
      return served ? task : undefined;
    }
    return undefined;
  }
  default:
    return undefined;
  }
}

/**
 * DOES A SURFACE OF ITS OWN STAND OVER THE GAME START WORKSPACE FOR THIS
 * PROMPT — and must the workspace therefore hand it the pad and the bar?
 *
 * THE FAILURE THIS EXISTS FOR. The start workspace holds the pad for the WHOLE
 * opening: its lifetime hold spans every gap between beats, so «the scene is
 * up» says nothing about who the server is asking right now. A prelude with a
 * price («Огромный астероид») played by a corporation with an alternative
 * currency (Helion's heat) raises a `SelectPayment`; the task host teleports
 * into the workspace's own zone as its «› ОПЛАТА» stage — and the scene kept
 * the pad. The panel stood there exact and valid while A still read as
 * «РАЗЫГРАТЬ» on the queue behind it and LB/RB walked a card list the player
 * could not see. The opening was structurally unable to accept a decision it
 * was itself displaying.
 *
 * AND IT IS A CLASS, NOT A CARD. Every host-served family can arrive during
 * the opening — the OrOptions a prelude asks, an amount, a resource pick, a
 * target player («Great Escarpment Consortium»), a card buy — plus the
 * dedicated composites a prelude's global parameter can trip (the Venus
 * bonus, the Ares thresholds, Stormcraft's spend-heat).
 *
 * WHAT IS DELIBERATELY NOT HERE. A prompt whose surface is a FRAME — the hand
 * (the sponsor's play-from-hand), the colonies, «Добор карт», the awards
 * sheet, the Parliament — is already yielded to by PRESENCE
 * (`startSponsorEmbed` / `colonyEmbedActive` / `deckPickServing` /
 * `workspaceHostYieldsScene`), which is the stack's own law. Saying «yes» for
 * one of those here would hand the pad over in the window BEFORE its frame is
 * up, and the press would fall through to the board standing behind the
 * scene. Same for `composite` / `unknown`: nothing native serves them, so
 * there is nobody to hand the pad to and the scene must keep absorbing.
 *
 * Built ON `taskServedByHost` instead of restating its carve-outs (the
 * `projectCard` mode split, the nestable-`or` test, the workspace-served
 * `choice` flavours): one classifier, one answer, no second list to drift.
 */
export function promptOutranksStartScene(view: PlayerViewModel): boolean {
  if (taskServedByHost(view) !== undefined) {
    return true;
  }
  const kind = taskFor(view)?.kind;
  if (kind === undefined) {
    return false;
  }
  // The DEDICATED COMPOSITES rise on the same admission as the host and take
  // the whole decision the same way — except `deckSelect`, whose surface is
  // the DRAW & SELECT workspace: it is routed ABOVE the scene and carries its
  // own term (`deckPickServing`), so while it is still coming up the scene is
  // the only thing on screen and must keep absorbing presses.
  return kind !== 'deckSelect' && NATIVE_COMPOSITE_KINDS.has(kind);
}
