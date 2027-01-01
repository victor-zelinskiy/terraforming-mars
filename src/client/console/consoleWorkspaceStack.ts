/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE WORKSPACE STACK — the ONE model of «how deep am I, and inside what».
 *
 * ── WHY A STACK AND NOT FOUR PARALLEL MODELS ────────────────────────────────
 *
 * The console already had four answers to that question — `consoleState.section`
 * / `.sheet`, a `workspaceStage` record (the pre-commit descent),
 * `workspaceOutcomeState` (the post-commit claim) and a `workspaceEmbed` record
 * (a whole screen hosted as a step) — plus a shell-local latch per case. Two of
 * those modules were DELETED into this one; none of them expressed DEPTH, so
 * every consumer re-derived it from a different subset of the flags, and B was a
 * twelve-branch chain that had to guess which of them was in charge.
 *
 * That is not a style problem. It shipped a soft-lock that cost a turn:
 *
 *   Playing «Торговая колония» from the hand, the card's SelectColony follow-up
 *   teleports the colonies INTO the hand's stage zone. Pressing B closed the
 *   hand section, but a guard (added so the sponsor chain would not tear down
 *   mid-prompt) deliberately kept the STAGE claim alive across that section
 *   change. So the flow OWNED a zone whose host was no longer mounted: the
 *   colonies rendered nowhere, the "stranded" self-heal could not fire (the
 *   claim still named a host), and nothing was deferred, so no card offered the
 *   way back. The prompt was live and unreachable.
 *
 * The two truths that disagreed were OWNERSHIP («the flow claims this zone»)
 * and PRESENCE («the host is on screen»). This module removes the disagreement
 * by making one derive from the other:
 *
 *   ▸ INVARIANT 1 — PRESENCE IS DERIVED FROM THE STACK. A surface mounts
 *     because a frame of its kind is in the stack, and for no other reason.
 *     «Own a zone whose host is unmounted» stops being expressible: the frame's
 *     existence IS what mounts the host, so the zone is always on its way.
 *     Embed rule 4's «render nowhere» goes back to being genuinely ONE FRAME —
 *     the gap between a claim and its slot — instead of a terminal state.
 *
 *   ▸ INVARIANT 2 — A FRAME LIVES ONLY WHILE ITS ANCHOR HOLDS. Every frame
 *     carries a serializable, STRUCTURAL proof of its right to exist (never a
 *     title — see CLAUDE.md § cross-cutting invariant 1). One reconciler
 *     truncates the stack at the first frame whose anchor no longer checks out
 *     against server truth. That single rule replaces the per-case stranded
 *     predicates, the liveness latches and the safety timers — AND it is what
 *     makes a RELOAD honest: the same walk that heals a dead claim in-session
 *     is the one that decides how much of a persisted stack may come back.
 *
 *   ▸ INVARIANT 3 (architecture v2) — A FRAME IS A SCOPE. Every frame owns a `FlowScope`, opened by the verb that
 *     creates the frame (a child of the frame below it) and ended by every way the frame goes — pop, truncate, an
 *     anchor drop, a discarded park, a closed phase, a reset. Whatever belongs to the frame is opened IN that scope
 *     (`workspaceFrameScope(kind)`): it ends with the frame, wherever the frame stands at that moment — the live
 *     stack, the park, aside for the board. «A thing that outlived its host» (a claim, a lent zone, a module's flow
 *     record) stops being expressible. The frame's PHASE is the scope's machine (`consoleWorkspaceFrame.ts`): its
 *     beats are bounded, and a press that did not land puts the frame back by one rule (§ the beat's lease).
 *
 * Everything else falls out of those two. B is `pop`. «Свернуть» parks the
 * WHOLE stack rather than closing one surface. The breadcrumb is the stack read
 * left to right. Nesting is `slot of the frame below me`. «Does anything serve
 * this prompt?» is `stackServes(kind)`.
 *
 * ── PERSISTED vs RUNTIME ────────────────────────────────────────────────────
 *
 * A frame is plain data: no DOM node, no closure, no timer. `slot` is the one
 * exception and is RUNTIME — it names an element that exists only while the
 * host is mounted, so it is deliberately excluded from `serializeWorkspaceStack`
 * and comes back empty after a cold restore. Anything a running cinematic owns
 * (arrival gates, beat flags, expected counts) stays where it already lives; a
 * restored stack must never wait on a beat that nobody is going to play.
 *
 * PURE-ish: one reactive record + pure accessors. No DOM, no Vue components,
 * no i18n. The surfaces own rendering; this owns the shape of the flow.
 */
import {reactive, shallowRef, toRaw} from 'vue';
import {reactivePredicate} from '@/client/components/presentation/reactivityWitness';
import {
  WorkspacePhase,
  WorkspaceBackVerb,
  acceptsInput,
  backVerbFor,
  isCommitted,
} from '@/client/console/consoleWorkspaceFlow';
// TYPE-ONLY, both of them. `consoleRouter` IMPORTS this module (its
// `section`/`sheet` are projections of the stack, and `closeConsoleLayers`
// closes sheet frames), so a value import either way would close a runtime
// cycle. At runtime this file depends on nothing but Vue and the phase model.
import type {TaskKind} from '@/client/console/consoleTaskRouter';
import type {ConsoleSection, ConsoleSheetId} from '@/client/console/consoleRouter';
import {FlowScope, until} from '@/client/console/kernel/flowScope';
import {beginCeilingWait} from '@/client/console/waitGraph/ceilingWait';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {sessionChild, sessionState} from '@/client/console/session/consoleSession';
import {questionKeyStanding} from '@/client/console/session/questionScope';
import {FlowActor, startFlowActor} from '@/client/console/kernel/flowMachine';
import {frameMachine, frameMoveOnProtocol, isBeatPhase} from '@/client/console/consoleWorkspaceFrame';
import {surfacePhaseOf} from '@/client/console/workspaceBeatStall';
import {onSubmitTicket, submitDidNotLand, SubmitTicket} from '@/client/console/transport/submitTicket';
import {pageNow} from '@/client/console/kernel/flowClock';

/**
 * The screens that can be a frame. A CLOSED union on purpose: a frame has to
 * bring a root name, a mount condition and an anchor, so a new one is a
 * deliberate addition — never a string that silently starts matching.
 */
export type WorkspaceFrameKind =
  /** «ДЕЙСТВИЯ КАРТ» — the action centre (ConsoleCardActions + composer). */
  | 'card-actions'
  /** «КАРТЫ В РУКЕ» — the hand carousel and the play-a-card flow. */
  | 'hand'
  /** «КОЛОНИИ» — the colony rail, standalone or hosted as a step. */
  | 'colonies'
  /** «ГИДРОСЕТЬ» — the Delta Project track. */
  | 'hydro'
  /** «ПАРЛАМЕНТ» — the Mars Parliament (Turmoil Redux): the vote, the party effects and actions. */
  | 'parliament'
  /** The GAME START WORKSPACE — the whole opening. */
  | 'start'
  /** «ДРАФТ» — the between-generations draft + research buy, one flow. */
  | 'draft'
  /** «СТАНДАРТНЫЕ ПРОЕКТЫ» — the premium standard-projects screen. */
  | 'standard-projects'
  /** «ВЕХИ» / «НАГРАДЫ» — the premium MA screen, one kind each. */
  | 'milestones'
  | 'awards'
  /**
   * «ПОВТОР ДЕЙСТВИЯ» — the action centre reused to pick an ALREADY-ACTIVATED
   * action to copy (Viron, «Проверка проекта», the Hydronetwork's stage 7).
   *
   * A KIND OF ITS OWN even though it shares the card centre's chassis, for the
   * same reason milestones and awards are two kinds on one root: to the player
   * it is a different screen, and — decisively — it is always a STEP INSIDE
   * the flow that asked for it. As a frame it inherits the whole contract for
   * free: the crumb reads the stack («ДЕЙСТВИЯ КАРТ › ШТОРМОВОЙ БАРЬЕР ›
   * ПОВТОР ДЕЙСТВИЯ»), B pops exactly one level, and its host cannot fold
   * under it. While it was a bare neighbour on a module flag it had none of
   * those: it titled itself, its host stayed posed mid-handoff, and the second
   * `ConsoleCardActions` answered «has a step taken my screen?» with the
   * GLOBAL stack — so the browser dissolved its own body.
   */
  | 'repeat-pick'
  /**
   * «ДОБОР КАРТЫ» — the mandatory take of an EXTERNAL draw (cards another
   * player's action — MarsBot included — drew for the viewer: Solar Logistics
   * on a foreign space event, Sponsored Academies). A PROMPT-anchored root:
   * it exists exactly while the server's `externalDrawPrompt` SelectCard
   * stands, and the take is the only way out (never minimized, never closed).
   */
  | 'external-draw'
  /** «ФИНАЛЬНЫЙ ПОДСЧЁТ» — the post-game scoring ceremony + action list. */
  | 'endgame';

/**
 * THE WORKSPACE REGISTRY — one row per workspace, and the reason this file
 * exists as much as the stack itself.
 *
 * Everything that used to be re-stated per case now lives here: the crumb root,
 * the DOM root the leak detector probes for, and which of the shell's two legacy
 * navigation axes the frame projects onto. ADDING A WORKSPACE IS A ROW — not a
 * new latch in the shell, not a new arm in `handleSectionBack`, not a new entry
 * in `KIND_SURFACES`, not a new «is my host still alive» computed.
 *
 * The three things deliberately NOT in here, because they are genuinely not
 * constant per workspace:
 *  · `serves` — a frame earns the right to serve a prompt at runtime (an action
 *    only serves a card pick once its preview promised cards), so it lives on
 *    the FRAME;
 *  · `slot` — a host can publish DIFFERENT zones for different children (the
 *    start scene has one zone for a hosted hand and another for hosted
 *    colonies), so the host publishes it at runtime;
 *  · the anchor — it depends on what the frame is carrying, not on its kind.
 */
type WorkspaceKindSpec = {
  /** Breadcrumb root. An EXISTING i18n key the host already passes to
   *  `ConsoleWsHead` (English text IS the key) — nothing new is coined. */
  root: string,
  /**
   * The surface's own DOM root. The leak detector's presence probe, and the
   * one place it is written down — a workspace that renders somewhere the
   * detector cannot see is exactly how a stranded prompt goes unnoticed.
   */
  rootSelector: string,
  /** The legacy `consoleState.section` this frame projects onto, if any. */
  section?: ConsoleSection,
  /** The legacy `consoleState.sheet` this frame projects onto, if any. */
  sheet?: ConsoleSheetId,
  /**
   * What a FRESH frame of this kind is entitled to serve. A DEFAULT, not the
   * truth: a frame earns and loses prompts at runtime (an action only serves a
   * card pick once its preview promised cards), so the live list is on the
   * frame. This is what «enter this workspace» starts from.
   */
  serves: ReadonlyArray<TaskKind>,
  /**
   * MAY THIS WORKSPACE HOST ANOTHER SCREEN as a step of its own flow — i.e.
   * does it publish a `[data-embed-slot]` zone? `'inFlow'` means only while it
   * is genuinely inside one (the hand's zone IS its card-play stage; at its
   * browse layer there is no flow for a follow-up to belong to, so the
   * follow-up is a screen of its own). The phase is the one the frame REALLY stands
   * in (`surfacePhaseOf`). Absent = never a host.
   *
   * This is «the host is the NEAREST live unfinished step, never the outermost
   * root» stated once, for every workspace, instead of a depth-first `if`
   * chain that had to be re-authored each time a new host appeared.
   */
  hosts?: 'always' | 'inFlow',
  /**
   * The workspace's IDENTITY SYMBOL (a `BarButtonIcon` name) and, when that
   * symbol is a wheel flight's landing anchor, its `data-wheel-anchor` id.
   *
   * It lives here rather than only in the host's own markup because it is part
   * of the CRUMB'S PARENT ANCHOR, and a nested screen draws the crumb of the
   * frame the player actually started in: a card's Hydronetwork step reads
   * «⚡ ДЕЙСТВИЯ КАРТ › <карта> › ПРОДВИЖЕНИЕ», symbol included. A per-case
   * table in the nested surface would be one more thing a new host silently
   * fails to update.
   */
  emblem?: string,
  wheelAnchor?: string,
  /**
   * DOES THIS ROOT YIELD THE SCREEN TO THE BOARD AND COME BACK?
   *
   * A board placement needs the board, so every workspace gets out of its way —
   * but «the board needs the screen» is not «this flow is over», and until now
   * those were the same code (`goBoardHome`, which THROWS THE FRAMES AWAY).
   * That is right for a flow whose last act IS the placement; it is wrong for a
   * flow the placement happens INSIDE. A Hydronetwork stage-7 repeat that moves
   * the Mars Nomads asks for its space in the middle of a traversal that still
   * owes its own reward wave and result read: unwound there, the player's walk
   * simply ended on the board — no return, no payoff, and nothing to go back to.
   *
   * A kind that declares this steps ASIDE instead (`yieldStackToBoard`): the
   * frames are moved out of the live stack, so nothing renders over the board
   * and nothing else can reach them, and they come back at the SAME depth when
   * the board's business is done. Deliberately a REGISTRY row and not a check
   * at the placement watcher — «which workspaces survive somebody else's
   * business» is a property of the workspace, and the one that already had it
   * (the start scene, via its phase anchor) proved that a per-case answer is
   * how the next one gets forgotten.
   */
  yieldsToBoard?: boolean,
  /**
   * HOW THIS HOST CARRIES A NESTED **WORKSPACE**.
   *
   * `hosts` says WHETHER a step may stand inside; this says WHERE. Two shapes,
   * and the line between them is what the guest IS:
   *
   *  · `'embed'` (default) — the guest teleports into the host's own zone. Right
   *    for an OUTCOME surface (a reveal, a deck pick, a task host): a card row
   *    is a small thing beside the flow that produced it, and the host's frame
   *    is the room.
   *  · `'scene'` — a nested FULL SCREEN takes the scene outright (`overlay`),
   *    and the nesting is stated where nesting belongs: in the HEADER. Right for
   *    a host that is itself a full-height instrument. The Hydronetwork's track
   *    strip occupies the top third of the workspace, so the colonies a repeated
   *    «Летающая платформа» opens got the remainder — a whole colony screen
   *    squeezed under a track it has nothing to do with, its own fit fighting
   *    the host's. Handing over the scene is also simply FEWER MOVING PARTS: no
   *    teleport, no zone, no seat reserve, no two fit engines in one box.
   *
   * OUTCOME surfaces are unaffected either way — they ride
   * `workspaceOutcomeState.embedSlot`, not the frame stack, so a draw or a
   * reveal stays embedded exactly as before. This decides FRAMES only.
   *
   * The PER-GUEST form exists because the answer is a property of the PAIR:
   * the start workspace embeds the hand (a card row fits its deploy zone) but
   * hands the whole scene to the awards screen (a full-height instrument grid
   * — Vitor's free sponsorship is a STEP of «ПЕРВОЕ ДЕЙСТВИЕ», and squeezing
   * that dashboard into the deploy zone would give it a second fit engine and
   * a smaller room for no reason). A guest absent from the record embeds.
   */
  frameSteps?: 'embed' | 'scene' | Partial<Record<WorkspaceFrameKind, 'embed' | 'scene'>>,
  /**
   * DOES A PARKED CHAIN OF THIS KIND OWN A MODULE-LEVEL FLOW RECORD?
   *
   * The default is NO, and the console's documented law follows from it: a
   * wheel open while something is parked is «посмотреть», never «вернуться» —
   * the player gets the workspace's ordinary browse layer, read-only, and
   * RESUME keeps exactly two doors (the board-home restore card and the
   * notification CTA). `card-actions` and `standard-projects` earn that by
   * RESETTING on a fresh open, so their second instance is genuinely fresh.
   *
   * The Hydronetwork cannot: its flow record is a LIVE TRAVERSAL parked at a
   * stop, with a prompt the parked chain still owes — resetting it would throw
   * away a move the server has already made. So a second instance beside its
   * own park is not expressible, and it did not degrade gracefully: it adopted
   * the committed record and rendered a workspace with no content, «Ⓐ
   * Выполняется» as its only verb and B dead by phase.
   *
   * A kind that declares this routes a lateral open through the park's OWN
   * door instead — which is also the only reading the press can have: you
   * cannot be inside the same workspace twice.
   */
  parkOwnsFlow?: boolean,
};

const WORKSPACE_KINDS: Record<WorkspaceFrameKind, WorkspaceKindSpec> = {
  'card-actions': {
    root: 'Card actions', rootSelector: '.con-cardactions', sheet: 'cardActions',
    serves: [], hosts: 'inFlow',
    emblem: 'actions',
    wheelAnchor: 'card-actions',
  },
  'hand': {
    root: 'Cards in hand', rootSelector: '.con-hand', section: 'hand',
    serves: ['projectCard', 'handSelect'], hosts: 'inFlow',
  },
  'colonies': {
    root: 'Colonies', rootSelector: '.con-colonies', section: 'colonies',
    // (`handSelect` is EARNED at runtime, never a default: the shell adds it
    // to the live frame's `serves` for the span of a colony RESOLUTION —
    // Pluto's «draw 1, discard 1» — so a colonies screen idling at its browse
    // layer can never mask an unrelated stranded hand pick.)
    serves: ['colony'],
    // A colony flow hosts steps of its own resolution (the Pluto discard runs
    // on the real hand INSIDE this workspace). `inFlow`: at the browse layer
    // there is no flow for a follow-up to belong to.
    hosts: 'inFlow',
    emblem: 'colonies',
    wheelAnchor: 'trading',
  },
  'hydro': {
    root: 'Mars Hydronetwork', rootSelector: '.con-hydro', section: 'hydro',
    // (`deckSelect` etc. are EARNED at runtime, never a default: the shell
    // sets the live frame's `serves` for the span of a committed advance —
    // the landed stage's follow-up — so a hydro screen idling at its browse
    // layer can never mask an unrelated stranded pick.)
    serves: [],
    // The track hosts steps of its own resolution (a repeated action's colony
    // trade runs INSIDE this workspace). `inFlow`: at the browse layer there
    // is no flow for a follow-up to belong to.
    hosts: 'inFlow',
    // A TRAVERSAL IS A SEQUENCE THE BOARD CAN INTERRUPT. The stage-7 repeat can
    // copy an action whose target is a SPACE («Кочевники Марса»), and that
    // question is answered on the board — with the walk still parked on cell 7,
    // its reward wave unplayed and its result unread. The track steps aside for
    // the placement and takes the screen back after it.
    yieldsToBoard: true,
    // …AND ITS FLOW RECORD OUTLIVES ITS FRAME: a parked traversal cannot be
    // reset, so a second instance beside the park is not expressible.
    parkOwnsFlow: true,
    // …AND A NESTED FULL SCREEN GETS THE SCENE, not the leftovers under the
    // track. The reveal and the deck pick still embed (they are outcomes, not
    // frames) — this is only about a workspace standing inside this one.
    frameSteps: 'scene',
    emblem: 'hydronetwork',
    wheelAnchor: 'hydro',
  },
  'parliament': {
    root: 'Parliament', rootSelector: '.con-parl', section: 'parliament',
    // The chairman's seat pick and the SITTING'S TWO GATES (Turmoil Redux —
    // the political phase's `assembly` / `adjourn` prompts, `parliamentPhase`)
    // are the stand-alone parliament prompts; the vote and the party actions
    // are branches of the action menu, served from inside the workspace's own
    // stages. The enacted resolution's asks (a pick, a take, a tile) are
    // STEPS of the sitting: hosted in its stage zone, never served by name.
    serves: ['party', 'parliamentPhase', 'chairmanQuest'],
    // The Parliament's own stages (the vote, the seat, the SITTING) host their
    // follow-up (a paid vote's payment, the resolution's payout pick / take)
    // in the stage zone. `inFlow`: at the browse layer there is no flow for a
    // follow-up to belong to — and the sitting is never at browse (every one
    // of its stages stands past the commit boundary), so inside the political
    // phase this reads as `always` by construction.
    hosts: 'inFlow',
    // THE WINNER'S TILE IS PLACED ON THE BOARD, INSIDE THE SITTING: the flow
    // steps aside for the placement and comes back at the same depth to its
    // reward stage's «received» pose — a placement is a step of the sitting,
    // never its end (the Hydronetwork's reasoning, one row up).
    yieldsToBoard: true,
    // …AND A PARKED SITTING IS THE ONLY SITTING: its stage is the server's
    // step, so a second instance beside the park would be the same sitting
    // twice. The wheel's open routes through the park's own door instead — the
    // one honest reading of «open the Parliament» while it is set aside.
    parkOwnsFlow: true,
    // A PARTY ACTION taken from the Parliament is the ACTION WORKSPACE standing
    // inside this one (`parliament ⊃ card-actions`): the ONE execution point
    // every party action has, whichever door opened it. A full-height
    // instrument takes the scene (the hydro row's reasoning) and the header
    // says whose flow it is («ПАРЛАМЕНТ › ИНДУСТРИАЛИСТЫ › НАСТРОЙКА»); the
    // action's own follow-ups (the Unity trade's colonies, the Reds' discard)
    // nest one level deeper, inside the action workspace, exactly as they do
    // from the action menu. The frames that stand DIRECTLY on the Parliament
    // are the SITTING's own steps and EMBED in its stage zone (`[data-embed-slot
    // ="parliament-stage"]`, published by the step's door): the hand in its
    // discard mode (Colonial Affairs) and the colonies for the winner's free
    // colony (Colony Contest) — the hero card and the band stand, the step
    // takes the body. Nothing else can stand directly on the Parliament past
    // its browse layer: a party action's colonies nest under `card-actions`.
    frameSteps: {'card-actions': 'scene', 'colonies': 'embed', 'hand': 'embed'},
    emblem: 'parliament',
    wheelAnchor: 'parliament',
  },
  // The start workspace is a full-bleed scene: it owns the screen outright and
  // projects onto neither axis.
  'start': {
    root: 'Start of the game', rootSelector: '.con-start',
    serves: ['startSequence', 'initialDraft', 'corpFirstAction'], hosts: 'always',
    // The hand / colonies steps EMBED (the deploy zone is their room); the
    // AWARDS screen — Vitor's free-sponsorship first action — takes the whole
    // scene, and the nesting is stated in the HEADER («СТАРТ ПАРТИИ › ВИТОР ›
    // НАГРАДЫ»). The tiles keep the exact full-scene composition of the
    // standalone screen — that is the point of the scene handover.
    // The PARLIAMENT — Septem Tribus:redux's first action («a cube on the banner of any party») — takes the scene the
    // same way («СТАРТ ПАРТИИ › SEPTEM TRIBUS › ЗНАМЯ»).
    frameSteps: {awards: 'scene', parliament: 'scene'},
  },
  // The DRAFT workspace — a PHASE-anchored root like 'start': it IS the
  // between-generations sequence (picks → waits → research buy → done) and
  // projects onto neither navigation axis (the board stays its backdrop).
  // (`payment` is EARNED at runtime for the span of the post-buy SelectPayment
  // — Helion heat / Luna titanium; the shell's draftPaymentServeSignal watcher
  // sets DRAFT_PAYMENT_SERVES — so the frame's rendered root is the honest
  // serving surface for the payment it embeds, while the registry default
  // keeps an idle draft from masking an unrelated stranded payment.)
  'draft': {
    root: 'Draft', rootSelector: '.con-draftws',
    serves: ['cardSelect', 'draftWait'],
    // A ZONE-LESS HOST YIELDS THE SCENE BY CONSTRUCTION (the law the
    // repeat-pick row states in full): no `hosts` machinery ⇒ no embed zone ⇒
    // any frame ever standing on this one can only be a full screen. No such
    // guest exists today — the declaration is the honest default for the day
    // one appears, and the registry guard pins it for every zone-less kind.
    frameSteps: 'scene',
  },
  'standard-projects': {
    root: 'Standard Projects', rootSelector: '.con-stdp', sheet: 'standardProjects',
    // (`space` is EARNED at runtime, never a default: the shell adds it to the
    // live frame's `serves` for the span of a submitted pay-on-commit project —
    // City / Ocean / Greenery — so an idle browse layer can never mask an
    // unrelated stranded placement.)
    serves: ['projectCard'],
    // A standard project's own follow-up (the Build-Colony pick, the patent
    // sale's hand, the alt-resource payment) is a STEP of this flow, not a
    // screen of its own. `inFlow`: at the browse layer there is no flow for a
    // follow-up to belong to.
    hosts: 'inFlow',
    emblem: 'standard-projects',
  },
  // Milestones and awards are two kinds on one chassis — the same DOM root,
  // two sheet identities, because they are two different screens to the player.
  'milestones': {
    root: 'Milestones', rootSelector: '.con-ma', sheet: 'milestones',
    serves: [],
    // Zone-less ⇒ scene (see the 'draft' row).
    frameSteps: 'scene',
  },
  'awards': {
    root: 'Awards', rootSelector: '.con-ma', sheet: 'awards',
    serves: ['awardFunding'],
    // Zone-less ⇒ scene (see the 'draft' row).
    frameSteps: 'scene',
  },
  // The FINAL SCORING workspace — a PHASE-anchored root like 'start'/'draft':
  // it IS the post-game (the ceremony, the ranking, the action list), owns the
  // screen outright and projects onto neither navigation axis. It serves no
  // prompt: at Phase.END the transport is down and nothing is ever owed.
  // The repeat pick shares the action centre's DOM root (one chassis, two
  // screens — the milestones/awards precedent) and its sheet projection: what
  // the player is looking at IS a card-actions-shaped surface, so the axis
  // must say so, or the command bar and the input router disagree with the
  // screen. It never hosts and never serves: it is a pure client PICK.
  'repeat-pick': {
    root: 'Repeat action', rootSelector: '.con-cardactions', sheet: 'cardActions',
    serves: [],
    // A NESTED FRAME TAKES THE SCENE. The repeat browser publishes NO embed
    // zone at all, so a workspace frame standing on it can only be a full
    // screen — and one genuinely stands here: the inner composer's
    // Hydronetwork picks (the Dutch Mountains stage-reward claim, a plan's
    // landing pre-select) push a `hydro` overlay frame over this one. Left
    // undeclared, nobody yielded: the browser is an absolute band at z11480
    // while `.con-hydro` is an IN-FLOW flex child of `.con-main`, so the
    // track mounted BEHIND the still-painted browser — «гидросеть открылась
    // на фоне как второй workspace» (the 2026-09-06 Viron → Dutch Mountains
    // report). The browser hides itself off this yield (`v-show` in the
    // shell — captures and the inner composer survive the round trip).
    frameSteps: 'scene',
  },
  // The EXTERNAL-DRAW take workspace — a PROMPT-anchored root serving exactly
  // its own marker-routed kind. Zone-less: it hosts nothing (the cards, the
  // cause line and the availability rail are its whole body).
  'external-draw': {
    root: 'Card draw', rootSelector: '.con-extdraw',
    serves: ['externalDraw'],
    // Zone-less ⇒ scene (see the 'draft' row).
    frameSteps: 'scene',
  },
  'endgame': {
    root: 'Final scoring', rootSelector: '.con-endgame',
    serves: [],
    // Zone-less ⇒ scene (see the 'draft' row).
    frameSteps: 'scene',
  },
};

/** Every registered workspace, for the guards that must be exhaustive. */
export const WORKSPACE_FRAME_KINDS =
  Object.keys(WORKSPACE_KINDS) as ReadonlyArray<WorkspaceFrameKind>;

/**
 * The registry row of one workspace kind — READ-ONLY, for the guards that must
 * check a declaration rather than a behaviour («does every hostable workspace
 * say HOW it hosts?»). The table itself stays private: it is a declaration, not
 * a thing to reach into at runtime.
 */
export function workspaceKindSpec(kind: WorkspaceFrameKind): Readonly<WorkspaceKindSpec> {
  return WORKSPACE_KINDS[kind];
}

/** The DOM root a mounted frame of this kind renders (leak-detector probe). */
export function workspaceFrameSelector(kind: WorkspaceFrameKind): string {
  return WORKSPACE_KINDS[kind].rootSelector;
}

/** The DOM roots of every workspace, as one selector. */
export const WORKSPACE_ROOTS = [...new Set(Object.values(WORKSPACE_KINDS).map((spec) => spec.rootSelector))].join(', ');

/**
 * The DOM roots of every workspace entitled to serve this prompt kind — the
 * leak detector's per-kind probe, DERIVED from the registry.
 *
 * A new workspace must not mean a new row in `KIND_SURFACES` as well: that
 * list is invisible to the compiler and fails only at runtime, hours later,
 * as an amber guard over a screen that is working perfectly.
 */
export function workspaceSurfacesFor(kind: TaskKind): ReadonlyArray<string> {
  const seen = new Set<string>();
  for (const spec of Object.values(WORKSPACE_KINDS)) {
    if (spec.serves.includes(kind)) {
      seen.add(spec.rootSelector);
    }
  }
  // …AND THE SERVES A LIVE FRAME HAS EARNED. The registry row is only the
  // DEFAULT: several workspaces deliberately declare `serves: []` and take a
  // kind at runtime for the span of one prompt (the Hydronetwork's
  // card-granted bonus offer, the landed stage's follow-up), precisely so an
  // idling screen cannot mask an unrelated stranded prompt. Reading the
  // registry alone made the detector blind to exactly those spans — the amber
  // guard rose over a Hydronetwork that was rendering the offer correctly
  // underneath it. A parked frame counts too: its surface comes back with it.
  for (const frame of [...workspaceStackState.frames, ...workspaceStackState.parked]) {
    if (frame.serves.includes(kind)) {
      seen.add(WORKSPACE_KINDS[frame.kind].rootSelector);
    }
  }
  return [...seen];
}

/**
 * WHY THIS FRAME IS ALLOWED TO EXIST — a structural, serializable proof that
 * can be re-checked against a fresh `playerView`.
 *
 * Deliberately NOT `promptIdentityKey`: that key interpolates the TRANSLATED
 * title (`turnIntents.ts`), so it changes with the interface language and would
 * truncate a perfectly live stack the first time somebody switches to English.
 * Anchors name structure — a prompt TYPE, a card, a phase.
 */
export type FrameAnchor =
  /** A browse layer that is always legitimate while the player has a turn
   *  (the action menu, the colony rail the player walked into themselves). */
  | {type: 'always'}
  /** A play-from-hand stage: the carried card must still be IN HAND. */
  | {type: 'cardInHand', card: string}
  /** An activation: the acting card must still be on the table. */
  | {type: 'actionAvailable', card: string}
  /** A surface that only exists to answer a prompt of this `waitingFor.type`. */
  | {type: 'prompt', promptType: string}
  /** A phase-scoped workspace (the start workspace IS the opening phases). */
  | {type: 'phase', phase: string};

/**
 * One place the player can stand.
 *
 * Everything except `slot` is STRUCTURAL and survives serialization. `slot` is
 * RUNTIME — see the file header.
 */
export interface WorkspaceFrame {
  readonly kind: WorkspaceFrameKind;
  /** The carried object — a CardName / ColonyName. '' on a browse layer. */
  subject: string;
  /**
   * This frame's own step name (an i18n key), published UP by whatever is
   * rendering inside it. The crumb's TAIL while this frame is on top.
   */
  stage: string;
  /** Where this frame stands relative to its commit — B's verb comes from it. */
  phase: WorkspacePhase;
  /** Which server prompt kinds this frame is entitled to serve. */
  serves: ReadonlyArray<TaskKind>;
  /** The proof of life re-checked by `reconcileWorkspaceStack`. */
  anchor: FrameAnchor;
  /**
   * This frame stands OVER its host instead of INSIDE it.
   *
   * The client PICK BRIDGE is the case: a composer asks the real hand for a
   * card, so the hand takes the whole screen and the composer waits underneath
   * with its captures intact — it is still the frame below, it just is not
   * hosting a zone. An EMBEDDED frame teleports into the host's zone and must
   * wait for it (embed rule 4); an overlay frame has no zone to wait for, so
   * making it wait would hold it off screen forever.
   */
  overlay: boolean;
  /**
   * RUNTIME. The CSS selector of the zone this frame publishes for the frame
   * ABOVE it, or '' while that zone is not standing.
   *
   * Reactive on purpose and published `flush: 'post'` by the host (embed rule
   * 4): the host's mount is what makes the target real, and a `querySelector`
   * inside a consumer's computed would never re-run when the node appears. A
   * teleport whose target does not exist yet drops its content on the floor.
   */
  slot: string;
  /**
   * THE CARD THIS FRAME'S STEP IS BEING DONE FOR — the answer to «почему я
   * здесь?» for anything hosted INSIDE it, and the target of the console-wide
   * `L3 Источник`.
   *
   * PUBLISHED BY THE HOST, never guessed by the guest. It used to be guessed:
   * `colonyEmbedSourceCard` read `workspaceFrameSubject(host)` and carved out
   * the one host it knew was different (`card-actions` keeps its card in the
   * outcome claim, not in the crumb). That is a per-case `if` masquerading as a
   * rule, and it was already wrong for a third host — a Hydronetwork traversal's
   * subject is its STAGE NAME («Микробная фиксация»), so a colony step opened by
   * a repeated action would have offered `L3 Источник` on a string that is not a
   * card at all.
   *
   * A host that carries a card publishes it here; a host that carries none
   * publishes nothing and the verb simply is not offered. A NEW workspace joins
   * by publishing — there is no table to extend and nothing to remember.
   *
   * '' = this frame's step is not being done for a card.
   */
  sourceCard: string;
  /**
   * A NESTED SAME-KIND INSTRUMENT — a second frame of a kind that is already
   * standing (the Hydronetwork opened as a SELECTION surface from inside a
   * flow that itself stands on the Hydronetwork: DM's stage-7 reuse pick
   * hosting Modular Floodgates' blockade target pick).
   *
   * A workspace kind is a SCREEN, not a purpose — the same screen serves many
   * roles per invocation (plan flow, reward pick, target pick, execution), so
   * «one kind — one frame» was an over-restriction: `pushWorkspaceFrame`
   * treated the second push as a re-entry and TRUNCATED the stack over the
   * very flow the player was inside. A `nested` frame instead STACKS: the
   * by-kind readers resolve to the DEEPEST frame (the role the player sees),
   * the outer frame's module state is SUSPENDED by the door that opened the
   * instrument and restored on its resolve/cancel, and the kind's flow EPOCH
   * is not bumped (the instrument borrows the screen; it never owns the
   * kind's flow record).
   *
   * RUNTIME-ONLY: nested frames are dropped from serialization — their whole
   * substance (bridge callbacks, suspended module state) is client memory, so
   * a reload lands honestly on the outer flow and the ask re-opens fresh.
   */
  nested: boolean;
  /**
   * RUNTIME. A frame ADOPTED by a flow for its question (`adoptWorkspaceFrame`) carries what it was before — its own
   * anchor, phase and serves — for the length of the LOAN: at the flow's end it is handed back
   * (`releaseAdoptedFrame`) or the frame is concluded with it. Never an input, never serialized (a reload lands on the
   * question's anchor: the frame ends as the question's).
   */
  loan?: FrameLoan;
  /** RUNTIME. The phase its surface stood in when the frame stepped aside for the board (`stepAsideForBoard`); read only while it is aside. */
  asideIn?: WorkspacePhase;
  /** RUNTIME. A press was SENT while the frame stood live (`onSubmitTicket`), and it has not been folded to its browse layer since: what the server asks
   *  next may be its own step. Without it a frame at `configure` is a page the player is laying out — nobody's question belongs to it (`hostsAStep`). */
  sent?: true;
}

/** What an adopted frame was before its adoption — handed back at the flow's end. */
export type FrameLoan = {anchor: FrameAnchor, phase: WorkspacePhase, serves: ReadonlyArray<TaskKind>};

/** What `pushWorkspaceFrame` is given — `slot` is never an input, and a frame
 *  is EMBEDDED unless it says otherwise. `nest: true` = a same-kind push
 *  STACKS as a nested instrument instead of re-entering (see
 *  {@link WorkspaceFrame.nested}). */
export type NewWorkspaceFrame =
  Omit<WorkspaceFrame, 'slot' | 'overlay' | 'sourceCard' | 'nested' | 'loan'> &
  {overlay?: boolean, sourceCard?: string, nest?: boolean};

export const workspaceStackState = reactive({
  /** Outermost first. `frames[0]` is the workspace the player entered. */
  frames: [] as Array<WorkspaceFrame>,
  /**
   * THE PARKED STACK — «свернуть» sets the whole flow ASIDE at full depth.
   *
   * A SEPARATE stack, not a flag on the live one, and that is the whole point:
   * the player parks precisely so they can go and open other screens. While it
   * was a flag, the first lateral move (`enterWorkspace` → `goBoardHome`) wiped
   * the parked frames, so «свернуть» silently became «закрыть» — the sponsor's
   * card-play step was lost by walking to the colonies and back, and A returned
   * the player to the deployment instead of their own unfinished play.
   *
   * Restoring re-shows exactly these frames: same subject, same picks, no
   * replayed cinematic and no second trip to the server.
   */
  parked: [] as Array<WorkspaceFrame>,
  /** The question the standing park was made over — read through `parkedChainQuestion()`, which knows of «no park». */
  parkedOver: '',
});

// ── reading the stack ───────────────────────────────────────────────────────

export function workspaceStackDepth(): number {
  return workspaceStackState.frames.length;
}

/** Is the player inside a workspace at all (parked or not)? */
export function workspaceStackActive(): boolean {
  return workspaceStackState.frames.length > 0;
}

export function workspaceStackCollapsed(): boolean {
  return workspaceStackState.parked.length > 0;
}

/** Is a frame of this kind anywhere — live OR parked? (A parked chain still
 *  owns its workspace; standing a SECOND one up beside it is a duplicate.) */
export function workspaceFrameKnown(kind: WorkspaceFrameKind): boolean {
  return workspaceFrameIndex(kind) !== -1 || workspaceFrameParked(kind);
}

/**
 * Is this kind set ASIDE — owned by the park rather than on screen?
 *
 * The question every «is my surface gone?» reader actually means, and the one
 * the global `workspaceStackCollapsed()` cannot answer: that one says «somebody,
 * somewhere is parked», so a reader asking it about ITSELF acts on a different
 * player's flow. Hiding a live workspace on it is what put a correct command bar
 * over a blank screen; skipping a claim release on it is what orphans a claim
 * whose own host is perfectly alive.
 */
export function workspaceFrameParked(kind: WorkspaceFrameKind): boolean {
  return workspaceStackState.parked.some((f) => f.kind === kind);
}

export function workspaceFrameAt(depth: number): WorkspaceFrame | undefined {
  return workspaceStackState.frames[depth];
}

export function workspaceStackTop(): WorkspaceFrame | undefined {
  return workspaceStackState.frames[workspaceStackState.frames.length - 1];
}

/**
 * THE IDENTITIES OF THE LIVE FRAMES right now (raw records, never proxies) — a witness a caller keeps to ask LATER
 * «is this frame one that stood then?» (`scaleStepStageAway`: a frame entered after a step is the player's own screen).
 * Reactive in the frames array (a reader inside a watcher wakes on a push / a pop).
 */
export function liveFrameIdentities(): ReadonlySet<object> {
  return new Set(workspaceStackState.frames.map((frame) => toRaw(frame) as object));
}

/** …and of every frame STANDING anywhere — live, parked by the player, aside for the board (one instance per home). */
export function standingFrameIdentities(): ReadonlySet<object> {
  return new Set([...workspaceStackState.frames, ...workspaceStackState.parked, ...boardYielded].map((frame) => toRaw(frame) as object));
}

/** Has the player FOLDED any of these frames since (they stand in the park now)? `stood` — `liveFrameIdentities()` of the moment asked about. */
export function foldedSince(stood: ReadonlySet<object>): boolean {
  return workspaceStackState.parked.some((frame) => stood.has(toRaw(frame)));
}

/** The identities of the frames the player has SET ASIDE right now — `takenUpSince` asks of them later. */
export function asideFrameIdentities(): ReadonlySet<object> {
  return new Set(workspaceStackState.parked.map((frame) => toRaw(frame) as object));
}

/** …and has the player TAKEN UP any of them again (they stand on the screen now, over what was there)? A park is given back by their press alone. */
export function takenUpSince(aside: ReadonlySet<object>): boolean {
  return workspaceStackState.frames.some((frame) => aside.has(toRaw(frame)));
}

export function workspaceStackRoot(): WorkspaceFrame | undefined {
  return workspaceStackState.frames[0];
}

/**
 * The depth of `kind`'s frame, or -1 — the DEEPEST one, which with nested
 * same-kind instruments is the role the player actually sees (a kind is
 * unique in a stack EXCEPT for `nested` instrument frames, and every by-kind
 * reader means «the one on screen»). With no nesting this is the only frame,
 * so the deepest-wins rule is byte-identical to the old unique lookup.
 */
export function workspaceFrameIndex(kind: WorkspaceFrameKind): number {
  const frames = workspaceStackState.frames;
  for (let i = frames.length - 1; i >= 0; i--) {
    if (frames[i].kind === kind) {
      return i;
    }
  }
  return -1;
}

/** The depth of `kind`'s OUTERMOST frame, or -1 — the flow-owning instance
 *  under any nested instruments (the re-entry branch keys on this). */
export function workspaceFrameOuterIndex(kind: WorkspaceFrameKind): number {
  return workspaceStackState.frames.findIndex((f) => f.kind === kind);
}

/**
 * THE PRESENCE PREDICATE (invariant 1). A hostable surface's `v-if` is this and
 * nothing else — never `consoleState.section`, never a latch, never a
 * conjunction of the two.
 *
 * A COLLAPSED stack answers false: the surfaces are genuinely gone (that is
 * what makes the board live and the restore card appear), and the frames are
 * what brings them back untouched.
 */
export function workspaceFrameMounted(kind: WorkspaceFrameKind): boolean {
  return workspaceFrameIndex(kind) !== -1;
}

/**
 * The TELEPORT TARGET for `kind` — the zone published by the frame directly
 * below it. `undefined` at depth 0 (the frame stands in its own band) and
 * `undefined` while the parent's zone has not mounted yet.
 *
 * OWNERSHIP AND READINESS STAY SEPARATE QUESTIONS (embed rule 4): a claimant
 * that treats «no slot yet» as «not mine» hands the surface to the standalone
 * band for one frame, which is exactly the modal-on-top-of-modal impression the
 * embed architecture removes. What invariant 1 buys is that the gap is now
 * PROVABLY transient — the parent frame exists, so the parent is mounted, so
 * its zone is coming.
 */
export function workspaceFrameTarget(kind: WorkspaceFrameKind): string | undefined {
  const depth = workspaceFrameIndex(kind);
  if (depth <= 0 || workspaceStackState.frames[depth].overlay) {
    return undefined;
  }
  const slot = workspaceStackState.frames[depth - 1].slot;
  return slot === '' ? undefined : slot;
}

/** Does this frame stand OVER its host rather than inside it? */
export function workspaceFrameIsOverlay(kind: WorkspaceFrameKind): boolean {
  const depth = workspaceFrameIndex(kind);
  return depth > 0 && workspaceStackState.frames[depth].overlay;
}

/** Does a frame stand OVER this one — itself an overlay, or a step inside an overlay above it? What is covered takes no press. */
export function workspaceFrameCovered(kind: WorkspaceFrameKind): boolean {
  const depth = workspaceFrameIndex(kind);
  return depth !== -1 && workspaceStackState.frames.some((frame, at) => at > depth && frame.overlay);
}

/**
 * MAY THIS SURFACE RENDER RIGHT NOW? The ONE `v-if` of every hostable console
 * screen — and the death of the `…HeldForWorkspace` family.
 *
 * A frame at depth 0 stands in its own band. A NESTED frame must wait for its
 * host's zone. A native `<Teleport>` RE-TARGETED to a missing node keeps its
 * content where it was, and the later arrival of the target does NOT reliably
 * relocate an already-mounted subtree — that is how a restored workspace once
 * stood up around a hand trapped under its own plate. (One MOUNTED enabled
 * into a missing node is worse: it mounts nothing and the next patch crashes —
 * every console teleport into a target that can be absent is therefore a
 * `ConsoleTeleport`, which renders nowhere until the target exists — the field
 * crash of game-pdb19bfa, 2026-11-07.) So the claimant renders
 * NOWHERE for the gap frame (embed rule 4), never in its standalone band
 * first, and invariant 1 is what makes that gap provably transient: the host
 * frame exists, so the host is mounted, so its zone is coming.
 */
export function workspaceFrameRenders(kind: WorkspaceFrameKind): boolean {
  const depth = workspaceFrameIndex(kind);
  if (depth === -1) {
    return false;
  }
  return depth === 0 || workspaceStackState.frames[depth].overlay ||
    workspaceFrameTarget(kind) !== undefined;
}

/**
 * THE STEP ON TOP OF THE STACK WAITS FOR ITS ZONE — its kind, or `undefined` (the top frame renders, or nothing stands).
 *
 * OWNERSHIP AND READINESS ARE SEPARATE QUESTIONS (embed rule 4): a step's frame is pushed the moment the flow owes it
 * — the question is its — and it renders nowhere until its host's zone stands. «Provably transient» is a frame in
 * most hosts; in a SITTING it is the whole flight of the payout that came with the question (the stage's field
 * stands once the tokens have landed): seconds. For those seconds `section` — the projection of the deepest frame —
 * names a screen that is not on screen. Everything that speaks for «the surface the player sees» asks this first:
 * the pad (the press is a beat's, never a blind press into a grid nobody can see), the bar (it advertises nothing),
 * and the one-owner function (the step owns the question and WAITS — `QuestionFacts.zoneAwaited`).
 */
export function workspaceStackAwaitsZone(): WorkspaceFrameKind | undefined {
  const top = workspaceStackTop();
  return top !== undefined && !workspaceFrameRenders(top.kind) ? top.kind : undefined;
}

/**
 * IS THIS HOST CURRENTLY HANDING THE SCENE OVER?
 *
 * True while a host that declares `frameSteps: 'scene'` has a nested frame
 * standing on it. The host stays MOUNTED (its state, its module directors and
 * its marker layer are mid-flow and must survive) and simply stops being drawn
 * — `v-show`, never `v-if`: what the guest needs is the screen, not the host's
 * destruction, and a remount here would tear down a traversal presentation that
 * is merely parked.
 *
 * The nesting itself does not disappear with the pixels: the frame is still in
 * the stack, so `workspaceStackCrumb()` still roots the guest's header at this
 * workspace. That is the whole trade — the scene is the guest's, the HEADER is
 * where the flow is stated.
 */
export function workspaceHostYieldsScene(kind: WorkspaceFrameKind): boolean {
  const depth = workspaceFrameIndex(kind);
  const guest = depth === -1 ? undefined : workspaceStackState.frames[depth + 1];
  return guest !== undefined && frameStepFor(kind, guest.kind) === 'scene';
}

/**
 * HOW this host carries this guest — the `frameSteps` declaration resolved
 * for one PAIR (the per-guest record form answers per kind; the plain form
 * answers for every guest; absent = embed).
 */
function frameStepFor(host: WorkspaceFrameKind, guest: WorkspaceFrameKind): 'embed' | 'scene' {
  const steps = WORKSPACE_KINDS[host].frameSteps;
  if (steps === undefined) {
    return 'embed';
  }
  return typeof steps === 'string' ? steps : (steps[guest] ?? 'embed');
}

/**
 * Is anything standing INSIDE this frame?
 *
 * THE ONE FORM OF «the chain is not over yet» — the shell carried five
 * hand-written copies of it (each spelling out a different subset of latch +
 * prompt + transaction flags), and the copy that was never written is the
 * soft-lock this module exists to remove. A host may not fold, release its
 * claim or let its zone go while a step it is hosting is still up: an inner
 * frame cannot outlive its host, so the host cannot leave first.
 */
export function workspaceFrameHasNested(kind: WorkspaceFrameKind): boolean {
  const depth = workspaceFrameIndex(kind);
  return depth !== -1 && depth < workspaceStackState.frames.length - 1;
}

/**
 * IS THE STEP THIS HOST CARRIES ON ITS OWN LEAVE — the frame that shows the screen (the TOP one) is `completing`: its
 * result is leaving, a typed beat whose end is judged elsewhere whoever asks here (its frame's own bound, the wait
 * graph's node `surface:<kind>`, the liveness arbiter)? The phase is the one the frame REALLY stands in
 * (`surfacePhaseOf`). ONE fact for every step a host can carry, never a list of the surfaces somebody remembered: the
 * start's two judges knew the hand's leave and nobody else's, so the Standard Projects concluding over the opening
 * were «the game must serve, a step stands» for the 160 ms of every such leave (the ×16 walk on 31706cf38a, 11 walks
 * of 16). `executing` is no leave — the step still owns its question until the answer comes — and a frame BELOW the
 * top is not what the player sees.
 */
export function hostedStepLeaving(host: WorkspaceFrameKind): boolean {
  if (!workspaceFrameHasNested(host)) {
    return false;
  }
  const top = workspaceStackState.frames[workspaceStackState.frames.length - 1];
  return (surfacePhaseOf(top.kind) ?? top.phase) === 'completing';
}

/**
 * IS WHAT STANDS ON THIS HOST THE PLAYER'S OWN LOOK — nothing but screens the player went to themselves? «The player
 * goes to a screen» (`enterWorkspace`) over a phase root that survives the move leaves exactly one shape: an OVERLAY
 * (it stands OVER the root, never in its zone), anchored `always`, in `browse` — B closes it. A STEP a flow opened
 * nests with `pushWorkspaceFrame` INSIDE the host (the hand for a prelude, a colony pick anchored to its `prompt`);
 * a look is none of that, and nothing of the host's flow waits inside it: whoever asks «what is the host waiting
 * for» is told THE PLAYER (the stage-1 law — who is waited for decides the wait).
 *
 * CI's two-window pass, 2026-11-18, `fz3` · `duo` · `parliament`, 11 walks of 11: the second seat opened the colonies
 * over a start that had nothing left to ask, the server asked the action menu, and the start's watchdog read the
 * player's own rail as «a step left standing past its prompt» — a strand, a finding, a «cure» that released the
 * start from under what the player was reading, a failed walk. The line's own evidence: `above:
 * ["colonies@always/overlay"]`, `painted: .con-colonies` at all five points of the screen, nothing in flight.
 */
export function hostCarriesPlayersLook(host: WorkspaceFrameKind): boolean {
  const depth = workspaceFrameIndex(host);
  const above = depth === -1 ? [] : workspaceStackState.frames.slice(depth + 1);
  if (above.length === 0) {
    return false;
  }
  return above.every((frame) => frame.overlay && frame.anchor.type === 'always' && frame.phase === 'browse');
}

/**
 * Does everything standing ABOVE this frame stand INSIDE its zone — embedded steps all the way up, none an overlay and
 * none handed a whole scene? False when nothing stands above it.
 *
 * The question a frame asks before it covers its own stage: what it pauses there (`--stagepaused`) is then exactly
 * the frames above it, so the surface it shows instead is the one ON TOP — even though the stack's projection
 * (`workspaceStackSection`, the deepest frame) still names the hidden step. A hand pick standing on the hand that
 * hosts a played card's colony step is the case (the field lock of 2026-10-14).
 */
export function workspaceStepsEmbeddedIn(kind: WorkspaceFrameKind): boolean {
  const frames = workspaceStackState.frames;
  const depth = workspaceFrameIndex(kind);
  if (depth === -1 || depth >= frames.length - 1) {
    return false;
  }
  for (let i = depth + 1; i < frames.length; i++) {
    if (frames[i].overlay || frameStepFor(frames[i - 1].kind, frames[i].kind) !== 'embed') {
      return false;
    }
  }
  return true;
}

/** The frame's OWN zone — what it publishes for whatever stands inside it
 *  (a descent's composer, or the frame above). '' while it is not standing. */
export function workspaceFrameSlot(kind: WorkspaceFrameKind): string {
  const depth = workspaceFrameIndex(kind);
  return depth === -1 ? '' : workspaceStackState.frames[depth].slot;
}

/** The object this frame carries ('' at its browse layer). */
export function workspaceFrameSubject(kind: WorkspaceFrameKind): string {
  const depth = workspaceFrameIndex(kind);
  return depth === -1 ? '' : workspaceStackState.frames[depth].subject;
}

/** This frame's own step name (the crumb tail while it is on top). */
export function workspaceFrameStage(kind: WorkspaceFrameKind): string {
  const depth = workspaceFrameIndex(kind);
  return depth === -1 ? '' : workspaceStackState.frames[depth].stage;
}

/** WHO IS HOSTING ME — the kind of the frame directly below, or undefined
 *  when this frame stands on its own (depth 0 / absent). */
export function workspaceFrameHost(kind: WorkspaceFrameKind): WorkspaceFrameKind | undefined {
  const depth = workspaceFrameIndex(kind);
  return depth <= 0 ? undefined : workspaceStackState.frames[depth - 1].kind;
}

/**
 * WHY this frame is allowed to exist. Its first consumer is «did the PROMPT
 * bring the player here, or did they walk in themselves» — a frame the server
 * demanded returns the screen when the demand is met, a frame the player chose
 * stays exactly where they left it. That used to be a shell data field
 * (`colonyOpenedByPrompt`) somebody had to remember to clear.
 */
export function workspaceFrameAnchor(kind: WorkspaceFrameKind): FrameAnchor | undefined {
  const depth = workspaceFrameIndex(kind);
  return depth === -1 ? undefined : workspaceStackState.frames[depth].anchor;
}

/** Where this frame stands relative to its commit (`undefined` = no frame). */
export function workspaceFramePhase(kind: WorkspaceFrameKind): WorkspacePhase | undefined {
  const depth = workspaceFrameIndex(kind);
  return depth === -1 ? undefined : workspaceStackState.frames[depth].phase;
}

/**
 * The phase of this frame WHEREVER it stands — live or PARKED.
 *
 * A park is a frame set aside, not a frame gone, so «what stage is it on» has
 * the same answer either way; a reader that only consults the live stack gets
 * `undefined` for a workspace the player is one press away from returning to,
 * which reads as «browse» to anything that defaults.
 */
export function workspaceFrameKnownPhase(kind: WorkspaceFrameKind): WorkspacePhase | undefined {
  return workspaceFramePhase(kind) ??
    workspaceStackState.parked.find((f) => f.kind === kind)?.phase;
}

/** Has the player descended INSIDE this screen (picked an object up)? */
export function workspaceFrameDescended(kind: WorkspaceFrameKind): boolean {
  const phase = workspaceFramePhase(kind);
  return phase !== undefined && phase !== 'browse';
}

/**
 * Does ANY frame serve this prompt kind? The leak detector's question — and a
 * PARKED stack still answers yes: a decision the player deliberately set aside
 * is not stranded, its way back is the board-home restore card.
 */
export function stackServes(kind: TaskKind): boolean {
  return workspaceStackState.frames.some((f) => f.serves.includes(kind)) ||
    // A PARKED chain still serves: a decision the player deliberately set aside
    // is not stranded — its way back is the board-home restore card.
    workspaceStackState.parked.some((f) => f.serves.includes(kind));
}

/**
 * The frames that stepped ASIDE for the board (`yieldStackToBoard`) still serve their prompts: a sitting away for
 * another seat's tile of the law (PL-764) keeps the seat's confirmation — its way back is the landing's own end. The
 * same fact as a PARKED chain, stated for the other store (the leak detector asks both).
 */
export function yieldedStackServes(kind: TaskKind): boolean {
  return boardYielded.some((f) => f.serves.includes(kind)) || yieldedStackHosts(kind);
}

/** The questions that open as a STEP of the flow that raised them — wherever that flow stands at the moment. */
const STEPS_OF_A_RETURNING_FLOW: ReadonlySet<TaskKind> = new Set(['colony', 'handSelect']);

/**
 * THE FLOW ASIDE FOR THE BOARD HOSTS THIS QUESTION THE MOMENT IT IS BACK (#399 — the bottle's game ap0:244013). The
 * sitting stepped aside for its winner's tile; the tile drew a card, and behind it the same answer asked a colony. The
 * frame waited for the board to be quiet, the question's door did not wait for the frame: with nothing on the live
 * stack to host it, «Колонии» opened as a root of its own beside a sitting whose step it was. From there every road
 * loses it — the return REPLACES the live stack, and a park over a park drops the first: «took the way back to the
 * question still asked: colonies».
 *
 * So the question waits for its host, whose return is bounded and owned (`resumeYieldedStackOverQuietBoard`), and opens
 * at the end of the trip, whichever end it is (`whenStackYieldedToBoardChanges`). A frame whose phase is over does not
 * come back, and holds nothing.
 */
export function yieldedStackHosts(kind: TaskKind): boolean {
  const top = boardYielded[boardYielded.length - 1];
  return top !== undefined && STEPS_OF_A_RETURNING_FLOW.has(kind) && hostsAStep(top, {aside: true}) &&
    !boardYielded.some((frame) => anchorDead(frame.anchor));
}

/**
 * WHAT STANDS ASIDE IS ONLY A LOOK: opened by the player (never a phase's own, never a question's), nothing of it sent and nothing past its commit. It
 * comes back over a quiet board — and never over a question that has opened on a screen of its own meanwhile: a return REPLACES the live stack.
 */
export function yieldedStackIsALook(): boolean {
  return boardYielded.length > 0 && boardYielded.every((frame) => frame.anchor.type === 'always' && frame.sent !== true &&
    ['browse', 'configure'].includes(frame.asideIn ?? frame.phase));
}

/** Which frame serves `kind`, if any (for routing a prompt to its host) —
 *  including a PARKED one, which is still that prompt's home. `answers` — and can answer it: a kind may be served in
 *  several MODES (`consoleTaskRouter.screenAnswersTask`). */
export function frameServing(kind: TaskKind, answers: (frame: WorkspaceFrameKind) => boolean = () => true): WorkspaceFrame | undefined {
  const home = (f: WorkspaceFrame): boolean => f.serves.includes(kind) && answers(f.kind);
  return workspaceStackState.frames.find(home) ?? workspaceStackState.parked.find(home);
}

/**
 * THE QUESTION's OWN SURFACE STANDS NOWHERE ON THE LIVE STACK — a kind some workspace DECLARES (its registry row
 * serves it: the hand for a pick from the hand, the awards for a funding, the colonies for a colony), and no live frame
 * of such a kind stands. A frame that only EARNED the kind at runtime (the colonies hosting a resolution's discard) is
 * the step's HOST, never its surface — the serves list is not a surface (the box's game 3032: «colonies serves» over a
 * trade grid with no hand in it). A kind no workspace declares (a colony bonus's collect, served by the colonies'
 * own stage) is never «absent» here. Reactive.
 */
export function questionSurfaceAbsent(kind: TaskKind): boolean {
  const homes = WORKSPACE_FRAME_KINDS.filter((home) => WORKSPACE_KINDS[home].serves.includes(kind));
  return homes.length > 0 && !workspaceStackState.frames.some((frame) => homes.includes(frame.kind));
}

/**
 * Does the PARKED chain serve this prompt kind? The question `discardWorkspacePark`'s
 * caller has to ask FIRST: the discard fires on «the server asked for something
 * else», and a prompt the park itself serves is not something else — it is the
 * parked flow's own next step (the pick a claimed draw promised, the payment of
 * a pick-then-pay). Discarding there threw the player's set-aside decision away
 * at the exact moment it became answerable, orphaned the claim whose host lived
 * in the park (`workspaceFrameKnown` went false → the adoption net released it),
 * and the prompt then rose as a standalone band with no way back to the flow.
 */
export function parkServes(kind: TaskKind): boolean {
  return workspaceStackState.parked.some((f) => f.serves.includes(kind));
}

/**
 * WHERE A FOLLOW-UP BELONGS — the deepest frame that may host a step of its own
 * flow right now, or `undefined` when the follow-up is a screen of its own.
 *
 * THE CONTINUATION RULE, stated once. Inside the start's play-from-hand prelude
 * a played card's SelectColony belongs to the CARD-PLAY step, not to the start
 * — so the colonies land one level deeper in the SAME teleport chain
 * (start ⊃ hand ⊃ colonies). Getting that wrong used to overwrite the sponsor's
 * own claim, tear the hand out and show the start screen with the project's
 * effect still unresolved. Registry-driven, so a new host is a row.
 */
export function workspaceHostForStep(of: 'question' | 'player' = 'question'): WorkspaceFrameKind | undefined {
  // THE TOP FRAME OR NOBODY. A step teleports into the zone published by the
  // frame IMMEDIATELY below it, so walking further down would name a host whose
  // zone the new frame can never reach — it would render nowhere, forever,
  // which is the exact shape of the strand this module exists to remove.
  const top = workspaceStackState.frames[workspaceStackState.frames.length - 1];
  return top !== undefined && hostsAStep(top, {of}) ? top.kind : undefined;
}

/**
 * May a step of its own flow be pushed onto this frame now? The phase asked is the one the frame REALLY stands in: «Действия карт» derives its phase inside the
 * surface and its record says «browse» all flow long. While it was a host whatever it stood in, a question the list did not cause — asked by the seat's own press
 * on another device — was pushed into a list that is only READ: no place for a step is published there, the colonies rendered nowhere, and the pilot's game 315113
 * stood twenty-five seconds with no button lit. `aside` — the frame stands off the live stack, where no surface reports for it.
 *
 * NOR INTO A PAGE THE PLAYER IS STILL LAYING OUT (the monkey with a life elsewhere, 2026-12-28 — `parliament-results-colonial-three`): the vote stood
 * open in the Parliament with no delegate sent, a card was played on another device, and its colony was pushed into the vote, which publishes no
 * place for one — four seconds of a screen with no button lit. `configure` is before the commit: a question of the server's is this flow's own step
 * only if a press of it was sent (`frame.sent`). A step the PLAYER opens from it (`of: 'player'` — a card of the hand chosen for the composer) sends
 * nothing, and is its own at any phase past the list.
 */
function hostsAStep(frame: WorkspaceFrame, {of = 'question', aside = false}: {of?: 'question' | 'player', aside?: boolean} = {}): boolean {
  const hosts = WORKSPACE_KINDS[frame.kind].hosts;
  const phase = (aside ? frame.asideIn : surfacePhaseOf(frame.kind)) ?? frame.phase;
  return hosts === 'always' || (hosts === 'inFlow' && phase !== 'browse' && (phase !== 'configure' || of === 'player' || frame.sent === true));
}

// ── the breadcrumb ──────────────────────────────────────────────────────────

/**
 * The crumb for the WHOLE stack, in the one grammar every workspace uses:
 * STABLE CONTEXT BEFORE MUTABLE STAGE.
 *
 *   root    — the outermost frame: what the player entered. Never changes.
 *   subject — the DEEPEST carried object. A nested step that carries nothing of
 *             its own (the colonies answering a played card's effect) keeps
 *             naming the card that owes it, which is what makes three levels
 *             read as one flow instead of three screens.
 *   stage   — the TOP frame's step name. The only segment that animates.
 *
 * Feeds `buildWorkspaceHeader` unchanged.
 */
export function workspaceStackCrumb(): {
  root: string,
  subject?: {text: string, translate?: boolean},
  stage?: string,
  committed: boolean,
} | undefined {
  const frames = workspaceStackState.frames;
  const root = frames[0];
  if (root === undefined) {
    return undefined;
  }
  const top = frames[frames.length - 1];
  let subject = '';
  for (const frame of frames) {
    if (frame.subject !== '') {
      subject = frame.subject;
    }
  }
  return {
    root: WORKSPACE_KINDS[root.kind].root,
    subject: subject === '' ? undefined : {text: subject},
    stage: top.stage === '' ? undefined : top.stage,
    committed: isCommitted(top.phase),
  };
}

/** The root i18n key for a kind (hosts that draw their own head read this). */
export function workspaceFrameRoot(kind: WorkspaceFrameKind): string {
  return WORKSPACE_KINDS[kind].root;
}

/**
 * THE SCREEN A HOSTED STEP BELONGS TO — the frame its chain of hosts begins at, or `undefined` (the frame is no step: it stands on its
 * own, or OVER its host). The bar's corner reads it: a vote inside a colony's trade inside «Стандартные проекты» is a step of the
 * standard projects at every depth, as its crumb says (the corner named the nearest host — «КОЛОНИИ» under «СТАНДАРТНЫЕ ПРОЕКТЫ ›»).
 */
export function workspaceStepRoot(kind: WorkspaceFrameKind): WorkspaceFrameKind | undefined {
  if (workspaceFrameIsOverlay(kind)) {
    return undefined;
  }
  let root: WorkspaceFrameKind | undefined;
  for (let depth = workspaceFrameIndex(kind); depth > 0; depth--) {
    const host = workspaceStackState.frames[depth - 1];
    // (A guest standing OVER a host that gave it the SCENE is still the host's flow — the action workspace of the Parliament's door.)
    if (workspaceStackState.frames[depth].overlay && frameStepFor(host.kind, workspaceStackState.frames[depth].kind) !== 'scene') {
      break;
    }
    root = host.kind;
  }
  return root;
}

/**
 * The OUTERMOST frame's kind — what the whole chain is a flow of.
 *
 * A nested step draws the identity symbol of the workspace it belongs to, and
 * that symbol belongs to the PARENT: it must be the same box, in the same
 * place, before and after the step opened. Asking the stack for its root is
 * the only way to get that without every step naming its possible hosts.
 */
export function workspaceStackRootKind(): WorkspaceFrameKind | undefined {
  return workspaceStackState.frames[0]?.kind;
}

/** The identity symbol of a kind's parent anchor (+ its wheel anchor id). */
export function workspaceFrameEmblem(kind: WorkspaceFrameKind): {emblem?: string, wheelAnchor?: string} {
  const spec = WORKSPACE_KINDS[kind];
  return {emblem: spec.emblem, wheelAnchor: spec.wheelAnchor};
}

// ── the projections onto the shell's two legacy navigation axes ─────────────

/*
 * `consoleState.section` and `.sheet` were two of the FIVE parallel answers to
 * «where am I». From stage D they stop being independent state and become these
 * two reads, which is what makes «the player drives the surface they SEE» true
 * by construction instead of by a per-case `…Embedded` flag.
 *
 * The DEEPEST projecting frame wins, not the root: standing on colonies hosted
 * inside a card play, the player IS on the colonies, and every section-keyed
 * branch in the shell should agree with their eyes.
 *
 * A PARKED stack projects to the board home with no sheet — deliberately BOTH,
 * because a park that left `sheet` set is precisely the documented
 * «half-collapse» (`workspace-band.md`): the restore card keys off `sheet`
 * being clear, so input kept routing into an invisible workspace.
 */

export function workspaceStackSection(): ConsoleSection {
  for (let i = workspaceStackState.frames.length - 1; i >= 0; i--) {
    const section = WORKSPACE_KINDS[workspaceStackState.frames[i].kind].section;
    if (section !== undefined) {
      return section;
    }
  }
  return 'board';
}

export function workspaceStackSheet(): ConsoleSheetId | undefined {
  for (let i = workspaceStackState.frames.length - 1; i >= 0; i--) {
    const sheet = WORKSPACE_KINDS[workspaceStackState.frames[i].kind].sheet;
    if (sheet !== undefined) {
      return sheet;
    }
  }
  return undefined;
}

/**
 * WHICH AXIS THE PLAYER IS ACTUALLY DRIVING — the axis the DEEPEST projecting
 * frame publishes on.
 *
 * `section` and `sheet` each answer «what is open on my axis», and both can be
 * set at once (`card-actions ⊃ colonies` publishes sheet `cardActions` AND
 * section `colonies`). Every consumer that has to pick ONE — input routing
 * above all — needs the tie broken by DEPTH, exactly as presence is: the
 * surface the player sees on top is the surface their presses belong to.
 * Hand-ordering the two checks instead is how a hosted colony grid ended up
 * handing its d-pad to the composer parked underneath it.
 */
export function workspaceStackTopAxis(): 'section' | 'sheet' | undefined {
  for (let i = workspaceStackState.frames.length - 1; i >= 0; i--) {
    const spec = WORKSPACE_KINDS[workspaceStackState.frames[i].kind];
    if (spec.section !== undefined) {
      return 'section';
    }
    if (spec.sheet !== undefined) {
      return 'sheet';
    }
  }
  return undefined;
}

// ── B, and what it means at this depth ──────────────────────────────────────

/**
 * WHAT B DOES HERE — derived from the top frame's phase, never hand-rolled at a
 * call site. `undefined` = the stack has no opinion (no workspace is open), and
 * the shell's other B branches own the press.
 */
export function workspaceStackBackVerb(): WorkspaceBackVerb | undefined {
  const top = workspaceStackTop();
  if (top === undefined) {
    return undefined;
  }
  return backVerbFor(top.phase);
}

/**
 * A LATERAL SCREEN OVER ANOTHER FRAME — B THERE IS ONE LEVEL BACK, to the frame under it.
 *
 * A lateral move unwinds the stack, but a PHASE-ANCHORED root survives it (the opening, the Parliament's sitting, the
 * draft): the screen the player walked into then stands OVER that root (`overlay`). At its own browse layer B closes
 * it — one logical level — and what comes back is the root, never the board. Returns the kind of the frame the
 * player lands on; `undefined` when the top is no such screen (no frame under it, a hosted step, past its commit),
 * or when `asked` — the kind of the question standing un-set-aside — is served by the TOP itself (then B is that
 * question's own «свернуть», the whole stack's).
 *
 * WHY IT IS ASKED HERE, ONCE (the autopilot's game 18, 2026-11-24): the pad took B on such a screen for «a shell
 * task is live → minimize the whole workspace» wherever the player stood. In the Colonies opened over a sitting
 * that asked its confirmation, B («На поле») parked BOTH frames, «A Вернуться к заседанию» restored both — the
 * Colonies on top again — and the sitting's own page, where the answer is, could not be reached by any press. The
 * pad's B and the bar's label both read this function: the button cannot say one thing and do another.
 */
export function workspaceLateralBackTarget(asked?: TaskKind): WorkspaceFrameKind | undefined {
  const frames = workspaceStackState.frames;
  const top = frames[frames.length - 1];
  if (top === undefined || frames.length < 2 || !top.overlay || backVerbFor(top.phase) !== 'close') {
    return undefined;
  }
  if (asked !== undefined && top.serves.includes(asked)) {
    return undefined;
  }
  return frames[frames.length - 2].kind;
}

/**
 * THE FRAME A REVERSIBLE PAGE WAS OPENED OVER — a pick of the flow under it (which action to repeat, over the Hydronetwork that will repeat it), or a
 * look: B leads back to that frame either way, and nothing on the page is past its commit. `undefined`: the top is no such page.
 */
export function workspacePageOver(): WorkspaceFrameKind | undefined {
  const frames = workspaceStackState.frames;
  const top = frames[frames.length - 1];
  return top === undefined || frames.length < 2 || !top.overlay || !['close', 'back'].includes(backVerbFor(top.phase)) ? undefined : frames[frames.length - 2].kind;
}

/**
 * THE PLAYER's OWN LOOK BESIDE A FLOW THAT IS ASIDE FOR THE BOARD (#399 — the bottle's game ap0:244013, the stack's own
 * trail). The sitting stepped aside for its winner's tile; over the board the player opened «Колонии» from the wheel to
 * look, and B there minimized it AS THE QUESTION's CHAIN: the sitting's question was set aside, «Вернуться к решению»
 * led to a trade grid that answers nothing, and the sitting — back a moment later and minimized in its turn — dropped
 * that park: «took the way back to the question still asked: colonies».
 *
 * The question's home is the flow that is away (`yieldedStackServes`), and nothing on the live stack is: frames at their
 * browse layer, opened meanwhile. B closes them, one level at a time, like any look over the board.
 */
export function workspaceLookBesideYieldedFlow(asked: TaskKind | undefined): boolean {
  const frames = workspaceStackState.frames;
  return asked !== undefined && frames.length > 0 && yieldedStackServes(asked) &&
    frames.every((frame) => backVerbFor(frame.phase) === 'close');
}

/**
 * PERFORM B. One function, so the button can never do one thing and say
 * another: the command bar labels itself from `workspaceStackBackVerb` and this
 * executes exactly that verb.
 *
 * Returns what it did, so the caller knows whether the press was consumed.
 */
export function workspaceStackBack(): WorkspaceBackVerb | undefined {
  const verb = workspaceStackBackVerb();
  switch (verb) {
  // The BROWSE layer is the bottom of this screen: there is nothing under us
  // inside it, so B leaves the frame entirely.
  case 'close':
    popWorkspaceFrame();
    return verb;
  // ONE reversible level. A descent into an object is a PHASE of its screen,
  // not a second screen (the hand's browse grid is parked, never unmounted —
  // which is exactly why its selection, filter and scroll survive the fold),
  // so folding is a phase change and popping would throw away the workspace
  // the player is still standing in.
  case 'back':
    foldWorkspaceFrame();
    return verb;
  case 'collapse':
    collapseWorkspaceStack();
    return verb;
  // 'none' — a beat is in flight: the press is ABSORBED (a double submit is
  // impossible by construction rather than by a flag somebody remembers to
  // check), but it is still consumed so it cannot reach the board underneath.
  case 'none':
    return verb;
  default:
    return undefined;
  }
}

/** Is the pad live at the current depth? */
export function workspaceStackAcceptsInput(): boolean {
  const top = workspaceStackTop();
  return top === undefined ? true : acceptsInput(top.phase);
}

// ── mutating the stack ──────────────────────────────────────────────────────

/**
 * Enter a frame. Pushing a kind that is already in the stack is a no-op on the
 * SHAPE — the existing frame is updated in place and the stack is truncated to
 * it, which is the honest meaning of «go there»: you cannot be inside the same
 * workspace twice, and re-entering it means leaving whatever you opened on top.
 */
export function pushWorkspaceFrame(frame: NewWorkspaceFrame): number {
  const existing = workspaceFrameOuterIndex(frame.kind);
  // A SAME-KIND PUSH IS A RE-ENTRY — unless the caller declares NESTING.
  // Re-entry is the lateral «go there» semantic (update in place, truncate
  // above); a `nest: true` push STACKS a second frame of the kind instead:
  // the screen borrowed as an instrument by a flow that itself stands on it
  // (see WorkspaceFrame.nested — the DM → stage-7 → Modular Floodgates
  // collapse is what an undeclared second push used to do here).
  if (existing !== -1 && frame.nest !== true) {
    const live = workspaceStackState.frames[existing];
    live.subject = frame.subject;
    live.stage = frame.stage;
    writeFramePhase(live, frame.phase);
    live.serves = [...frame.serves];
    // (A re-entry gives the frame a new purpose: whatever it was lent to is over.)
    delete live.loan;
    live.anchor = frame.anchor;
    live.overlay = frame.overlay === true || hostHandsOverTheScene(existing, frame.kind);
    truncateWorkspaceStack(existing + 1, 'enterWorkspace');
    return existing;
  }
  const isNestedInstrument = frame.nest === true && existing !== -1;
  if (!isNestedInstrument) {
    // The kind's flow-record identity. A nested INSTRUMENT never bumps it:
    // the epoch answers «is this module flow record MINE?» for the OUTER
    // flow-owning frame, and an instrument borrowing the screen must not make
    // that flow read as orphaned when the instrument closes.
    frameEpochs[frame.kind] = (frameEpochs[frame.kind] ?? 0) + 1;
  }
  workspaceStackState.frames.push({
    ...frame,
    serves: [...frame.serves],
    // THE HOST DECIDES WHERE ITS GUEST STANDS, not the call site. A host that
    // declares `frameSteps: 'scene'` turns every nested frame into an overlay
    // — one registry row instead of an `overlay: true` somebody has to remember
    // at each of the doors that can push this step (and there are several:
    // a prompt, a resume, a lateral visit).
    overlay: frame.overlay === true || hostHandsOverTheScene(workspaceStackState.frames.length, frame.kind),
    slot: '',
    sourceCard: frame.sourceCard ?? '',
    nested: isNestedInstrument,
  });
  syncFrameLifetimes();
  return workspaceStackState.frames.length - 1;
}

/*
 * ── FRAME IDENTITY ────────────────────────────────────────────────────────
 *
 * A counter per kind, bumped only when a frame is genuinely CREATED. Updating
 * an existing frame in place (re-entering the same workspace), parking and
 * restoring it, or standing it aside for the board all keep the SAME frame and
 * therefore the same epoch — because in every one of those the player is still
 * inside the instance they started.
 *
 * What it exists for: a workspace whose FLOW RECORD is module state outliving
 * its frame (`parkOwnsFlow`). Such a record must be presented by the frame that
 * MADE it and by no other — a later, unrelated frame that adopts it renders a
 * committed workspace whose content lives somewhere else: no body, «Ⓐ
 * Выполняется» as the only verb, B dead by phase. Stamping the record with the
 * epoch turns «is this mine?» into an equality instead of a guess about timing.
 */
/** REACTIVE: a live computed («is this flow still mine?») reads it. */
const frameEpochs = reactive<Partial<Record<WorkspaceFrameKind, number>>>({});

/** The identity of the CURRENT frame of `kind` (0 = never created). */
export function workspaceFrameEpoch(kind: WorkspaceFrameKind): number {
  return frameEpochs[kind] ?? 0;
}

/**
 * WOULD A FRAME OF `kind` PUSHED ON TOP NOW STAND INSIDE ITS OWN SURFACE? A hostable surface is ONE component, and a
 * frame embedded in a host is that component TELEPORTED into the host's zone. So a chain of EMBEDDED frames from the
 * top down to a frame of the same kind means the surface would be moved into a node inside itself — the DOM refuses
 * («the new child element contains the parent»), the teleport throws, and the surface is on screen nowhere.
 *
 * The chain is broken by an OVERLAY: a frame that takes the scene stands over its host, outside the host's surface
 * (`parliament ⊃ card-actions(scene) ⊃ colonies` — the Unity door's trade — may nest a Parliament step in the
 * colonies; `parliament ⊃ colonies(embedded in the sitting's stage)` may not).
 *
 * (The autopilot in a real browser, CI run 45464328216 — game 55, 2026-11-24: a sitting's law built a colony inside
 * the sitting's own stage, A «Построить» and then B inside the answer's flight; the next question — the law's
 * delegate — was opened as a Parliament step of those colonies. `HierarchyRequestError`, the section gone, the
 * question stranded with no verb on the bar: issues #134 · #135 · #136.)
 */
export function pushWouldNestInItself(kind: WorkspaceFrameKind): boolean {
  const frames = workspaceStackState.frames;
  // (The pushed frame itself may be handed the scene by the top — then it stands over it, inside nothing.)
  if (hostHandsOverTheScene(frames.length, kind)) {
    return false;
  }
  for (let depth = frames.length - 1; depth >= 0; depth--) {
    if (frames[depth].kind === kind) {
      return true;
    }
    if (depth === 0 || frames[depth].overlay) {
      return false;
    }
  }
  return false;
}

/** Does the frame BELOW `depth` hand the whole scene to THIS guest? */
function hostHandsOverTheScene(depth: number, guest: WorkspaceFrameKind): boolean {
  const host = depth > 0 ? workspaceStackState.frames[depth - 1] : undefined;
  return host !== undefined && frameStepFor(host.kind, guest) === 'scene';
}

/**
 * ── THE NAVIGATION VERBS ────────────────────────────────────────────────────
 *
 * `consoleState.section = X` was the console's whole navigation vocabulary, and
 * it is a LOSSY verb: it cannot tell «park this, I want to read the board» from
 * «this flow is finished» from «take me to that screen». All three wrote
 * `'board'`, so every consumer had to re-guess which had happened — and B, the
 * one button whose entire job is to answer that question, ended up as a
 * twelve-branch chain that guessed differently from the branch next to it.
 *
 * These are those three intents, named. A navigation site now DECLARES what it
 * meant, and the stack — not the reader — remembers it.
 */

/**
 * THE PLAYER GOES TO A SCREEN. The stack becomes exactly `[kind]`.
 *
 * A lateral move between top-level screens is NOT a descent — walking from the
 * colonies to the hydro track does not make the colonies the hydro's host. Only
 * a FLOW nests, and a flow nests with `pushWorkspaceFrame` (the start workspace
 * hosting the hand for a prelude, a played card hosting the colony pick).
 * Keeping the two verbs apart is what stops «go there» from quietly building a
 * chain nobody meant.
 *
 * The unwind is UNCONDITIONAL and atomic, and that is the whole point. The old
 * section watcher did the same thing by hand and GUARDED it («…unless a colony
 * follow-up is live inside the hand»), which is exactly how a step came to
 * outlive the host it was standing in.
 */
export function enterWorkspace(
  kind: WorkspaceFrameKind,
  opts?: {subject?: string, serves?: ReadonlyArray<TaskKind>, anchor?: FrameAnchor},
): void {
  // ONE INSTANCE OF A KIND, WHEREVER IT STANDS (CI #138 — game 64): a kind standing ASIDE for the board (the sitting's
  // world trip) is not entered beside itself — a door that asked only the live stack and the park stood a SECOND
  // Parliament up over the board its first instance had yielded to. The instance aside comes back by its own door
  // (`resumeStackFromBoard`); every door into the kind is refused here, once, by the stack.
  if (workspaceFrameYielded(kind)) {
    traceVerb(`enterWorkspace:${kind} refused — it stands aside for the board`);
    return;
  }
  // `goBoardHome`, not `resetWorkspaceStack`: a PHASE-anchored root survives a
  // lateral move for the same reason it survives a finished flow — walking from
  // the deployment to the colonies does not end the opening. (A root whose phase
  // is OVER does not — the next screen never stands over a dead phase, #200.)
  goBoardHome();
  pushWorkspaceFrame({
    kind,
    subject: opts?.subject ?? '',
    stage: '',
    phase: 'browse',
    serves: opts?.serves ?? WORKSPACE_KINDS[kind].serves,
    anchor: opts?.anchor ?? {type: 'always'},
    // A LATERAL MOVE NEVER BECOMES A HOSTED STEP. If a phase-anchored root
    // survived the unwind, this screen stands OVER it — it must not wait for a
    // zone that root never offered it, which would hold it off screen forever.
    // Only a FLOW nests, and a flow nests with `pushWorkspaceFrame`.
    overlay: workspaceStackState.frames.length > 0,
  });
  // …AND THE BOARD's WHEEL ENDS WITH ITS TURN, at the way IN as at the way back (§ THE RETURN TAKES THE SCREEN BACK WHOLE). A
  // wheel's own choice closes it before it comes here; a screen that opens BY ITSELF did not — the draft rose over the wheel
  // the player had open when the generation turned, and the wheel stood under every one of its steps (the screen census: game
  // 311002, fifteen screens at rest), to be there again on the board after it. The wheel alone: the confirm card may be the very
  // plate this screen is entered from.
  boardWheelClose();
}

/** Leave the deepest workspace — one screen back towards the board. */
/**
 * OPT-IN VERB TRACE for a diagnostic (an e2e sets `window.__wsTrace = true` and
 * reads the console): every verb that removes frames names itself with its
 * caller's stack — «who popped the parliament» is then a fact, never a guess.
 */
let lastStackVerb = '';
/** The last verb that took frames off the live stack — what the fold's witness names (`witnessFrameLeft`). */
export function workspaceLastVerb(): string {
  return lastStackVerb;
}

/**
 * …AND THE LAST FEW, WITH WHEN AND AT WHAT DEPTH (FREEZE ZERO — the level door's trail): «who took the hosted step off
 * the hand» is a fact the door can SAY, never a replay one game in four. Diagnostics only — plain module state, never
 * reactive, never read by a decision.
 */
const VERB_TRAIL_LENGTH = 8;
const verbTrail: Array<{verb: string, at: number, depth: number, callers: string}> = [];
/**
 * The trail as one line: `−1.20s leaveWorkspace@2 › …` (the oldest first; `''` — no verb yet). A POP carries its callers'
 * frames (`[main.js:1:2208616<…]` — a release build's positions, read back by the build's own frame symbols,
 * `src/client/diagnostics/frameSymbols.ts`): «which road popped the step» is a fact of the line, never a second replay.
 */
export function workspaceVerbTrail(now = pageNow()): string {
  return verbTrail.map((row) => `−${((now - row.at) / 1000).toFixed(2)}s ${row.verb}@${row.depth}${row.callers === '' ? '' : `[${row.callers}]`}`).join(' › ');
}

/** The frames that called the verb, as `file:line:column` — at most eight (a release bundle is one file: the first few are this module's own). */
function verbCallers(): string {
  const out: Array<string> = [];
  for (const line of (new Error().stack ?? '').split('\n').slice(1)) {
    const at = /([\w.@-]+\.(?:js|ts|vue)):(\d+):(\d+)\)?\s*$/.exec(line.trim());
    if (at === null || /consoleWorkspaceStack/.test(line)) {
      continue;
    }
    out.push(`${at[1]}:${at[2]}:${at[3]}`);
    if (out.length >= 8) {
      break;
    }
  }
  return out.join('<');
}

/** A line of the trail. (`traceVerb` for a verb that MOVES frames — it also names itself the last verb.) */
function noteTrail(verb: string, callers = ''): void {
  verbTrail.push({verb, at: pageNow(), depth: workspaceStackState.frames.length, callers});
  if (verbTrail.length > VERB_TRAIL_LENGTH) {
    verbTrail.shift();
  }
}

function traceVerb(verb: string): void {
  lastStackVerb = verb;
  // (The callers of a POP only — the one verb that takes a single level off the top, whoever's frame it was.)
  noteTrail(verb, verb.endsWith('popWorkspaceFrame') ? verbCallers() : '');
  if (typeof window !== 'undefined' && (window as unknown as {__wsTrace?: boolean}).__wsTrace === true) {
    console.warn('[ws-stack] ' + verb + ' depth=' + workspaceStackState.frames.length, new Error().stack);
  }
}

export function leaveWorkspace(): void {
  traceVerb('leaveWorkspace');
  popWorkspaceFrame();
}

/**
 * The flow is FINISHED — unwind to the board home.
 *
 * Distinct from `collapseWorkspaceStack` on purpose: this one throws the frames
 * away, so there is nothing to come back to and no restore card is offered.
 * Using it where a park was meant is how a live decision gets silently dropped.
 *
 * ⚠️ A PHASE-ANCHORED ROOT SURVIVES, and that is not an exception — it is the
 * definition. Such a frame is not part of any flow: it IS the game phase (the
 * start workspace is the whole opening), so a step INSIDE it can never finish
 * it. It yields the screen to the board and comes back by itself when the
 * board's business is done; only its own anchor going dead ends it. Unwinding
 * it here is what would make a placement mid-deployment look like «the start
 * screen is gone», with the deployment still owed.
 *
 * …AND ONLY WHILE ITS PHASE LASTS (FREEZE ZERO · #200 — the box's game 120 on
 * `983c3b60d0`). A root whose anchor is DEAD is nobody's phase any more: it
 * stands only until its lifecycle owner (or the 1 Hz reaper, when an edge was
 * missed) closes it. Kept here, it let a LATERAL move stand the next phase OVER
 * it — the draft entered over a sitting root whose phase was over, as an overlay
 * — and the root's close then took the draft with it: the reaper's truncate,
 * and B «Свернуть» parking the two for the prune to cut at the dead root
 * (`frames [], parked []` at once, the draft's question with no surface). A
 * dead root goes with the move, as the reaper would take it a pass later — the
 * next screen stands over a clean stack, and nothing is left to take it.
 */
export function goBoardHome(): void {
  traceVerb('goBoardHome');
  const root = workspaceStackState.frames[0];
  const keepRoot = root !== undefined && root.anchor.type === 'phase' && !frameAnchorDead(root.anchor);
  truncateWorkspaceStack(keepRoot ? 1 : 0, 'goBoardHome');
  // The PARK is deliberately untouched: it is a different flow, set aside on
  // purpose, and finishing the one the player is looking at says nothing about
  // it. (Wiping it here is the same bug as wiping it on a lateral move.)
}

/**
 * DESCEND inside the top frame: the player picked up an object in the screen
 * they are already standing in (a card in the hand, an action in the centre).
 *
 * This is deliberately a PHASE of the same frame rather than a new one. The
 * browse layer is parked, not unmounted — which is what makes its selection,
 * filter and scroll survive the descent for free, and it keeps `kind` unique
 * within the stack so `workspaceFrameMounted` stays a straight answer.
 */
export function descendWorkspaceFrame(
  kind: WorkspaceFrameKind,
  subject: string,
  stage: string,
  anchor?: FrameAnchor,
): void {
  const depth = workspaceFrameIndex(kind);
  if (depth === -1) {
    return;
  }
  const frame = workspaceStackState.frames[depth];
  frame.subject = subject;
  frame.stage = stage;
  writeFramePhase(frame, 'configure');
  if (anchor !== undefined) {
    // The frame's right to exist now depends on the object it picked up: a
    // card that leaves the hand takes its own configure stage with it.
    frame.anchor = anchor;
  }
}

/** Fold the top frame back to its browse layer (the reversible level of B). */
export function foldWorkspaceFrame(): void {
  const frame = workspaceStackTop();
  if (frame === undefined) {
    return;
  }
  frame.subject = '';
  frame.stage = '';
  writeFramePhase(frame, 'browse');
}

/**
 * A FINISHED FLOW HANDS ITS FRAME TO THE QUESTION STANDING ON IT (`shellTaskSurface.ts` law 2): the flow's stage is
 * released (no carried object, no stage, no source) and the frame stands at its browse layer — the surface the live
 * question is answered on. Its proof of life becomes the browse layer's own (`always`): the object the flow carried
 * (a card played out of the hand) is gone, and the frame no longer exists because of it.
 */
export function handFrameToQuestion(kind: WorkspaceFrameKind): void {
  traceVerb('handFrameToQuestion:' + kind);
  const frame = workspaceStackState.frames.find((f) => f.kind === kind);
  if (frame === undefined) {
    return;
  }
  frame.subject = '';
  frame.stage = '';
  frame.sourceCard = '';
  writeFramePhase(frame, 'browse');
  frame.anchor = {type: 'always'};
}

/**
 * …AND ONE THAT STAYS OPEN AFTER ITS QUESTION IS THE PLAYER's LOOK: the chairman's delegate is given up, the chamber stands on to be read. Left on the
 * question's anchor, everything done there afterwards was judged as that question's — the turn's own vote, opened on it, read as a choice nobody asks for.
 */
export function handFrameToPlayer(kind: WorkspaceFrameKind): void {
  const frame = workspaceStackState.frames.find((f) => f.kind === kind);
  if (frame === undefined || frame.anchor.type !== 'prompt' || frame.loan !== undefined) {
    return;
  }
  traceVerb('handFrameToPlayer:' + kind);
  frame.anchor = {type: 'always'};
  frame.serves = [...WORKSPACE_KINDS[kind].serves];
}

/*
 * ── ADOPTION — A FRAME EARNS THE SERVER's QUESTION ONLY THROUGH THE QUESTION's DOOR (L1) ──────────────────────────────
 * The owning flow may take a frame that already STANDS for its question, in place — the colonies the player opened from
 * the wheel when another seat's trade pays their settlement (CI's browser game 678, generation 17), the Parliament the
 * player walked into when the sitting begins (the box's 3038 · 3014), a staged step whose card's own question is asked
 * live again. That is ONE verb, and it writes everything that says whose the frame now is in the same write: its phase,
 * what it serves, and its ANCHOR — the proof of life every reader judges it by (the turn's rule, `goBoardHome`,
 * `discardWorkspacePark`, a phase's own close). A lifecycle edge that wrote the phase and the serves alone left the
 * player's look on the anchor of the player's TURN, serving the server's question: the turn's rule dropped it under the
 * player's B once they had passed, and the question had no home.
 *
 * …AND ADOPTION IS A LOAN. What the frame was before is kept on it (`loan`): at the flow's end the frame is handed back —
 * its own anchor, its own serves, its browse layer (`releaseAdoptedFrame`) — or concluded with it. A look the player
 * opened is still the player's look when the question is answered: the readers that hand a frame the PROMPT pushed back
 * to its host ask `workspaceFramePushedByPrompt`, which a lent look never is.
 */

/**
 * The frame of `kind` takes the question: its phase, its serves and its anchor in ONE write; what it was is kept as the
 * loan. `lend: false` — a step its own flow pushed takes its card's question live for good (a staged door re-asked: the
 * play's step now answers the prompt and ends as the prompt's step); nothing is lent, nothing is handed back.
 */
export function adoptWorkspaceFrame(kind: WorkspaceFrameKind, take: {phase: WorkspacePhase, serves: ReadonlyArray<TaskKind>, anchor: FrameAnchor, lend?: boolean}): boolean {
  const depth = workspaceFrameIndex(kind);
  if (depth === -1) {
    return false;
  }
  const frame = workspaceStackState.frames[depth];
  traceVerb('adoptWorkspaceFrame:' + kind);
  // (A frame that already lives on the question's anchor is the question's own — nothing to lend; a second adoption
  // keeps the FIRST loan: what the frame was before the flow took it.)
  if (take.lend !== false && frame.loan === undefined && frame.anchor.type !== take.anchor.type) {
    frame.loan = {anchor: frame.anchor, phase: frame.phase, serves: [...frame.serves]};
  }
  writeFramePhase(frame, take.phase);
  frame.serves = [...take.serves];
  frame.anchor = take.anchor;
  return true;
}

/**
 * THE LOAN IS HANDED BACK — the flow that adopted the frame is over: its own anchor and serves again, and its own depth
 * (`phase` — the browse layer it was lent from, or the caller's, while a step still stands on it). False when the frame
 * is not on loan (it was the flow's own: the flow's own ending takes it).
 */
export function releaseAdoptedFrame(kind: WorkspaceFrameKind, phase?: WorkspacePhase): boolean {
  const depth = workspaceFrameIndex(kind);
  const frame = depth === -1 ? undefined : workspaceStackState.frames[depth];
  const loan = frame?.loan;
  if (frame === undefined || loan === undefined) {
    return false;
  }
  traceVerb('releaseAdoptedFrame:' + kind);
  delete frame.loan;
  frame.anchor = loan.anchor;
  frame.serves = [...loan.serves];
  if (!workspaceFrameHasNested(kind)) {
    writeFramePhase(frame, phase ?? loan.phase);
  }
  return true;
}

/** Is the frame of `kind` on loan to a flow (adopted, not yet handed back)? Reactive. */
export function workspaceFrameOnLoan(kind: WorkspaceFrameKind): boolean {
  const depth = workspaceFrameIndex(kind);
  return depth !== -1 && workspaceStackState.frames[depth].loan !== undefined;
}

/**
 * DID THE PROMPT BRING THE PLAYER HERE? The frame's anchor is a prompt's, and it is not a frame of the player's own LENT
 * to the question (a lent frame goes back to what it was, never away with the prompt). Reactive.
 */
export function workspaceFramePushedByPrompt(kind: WorkspaceFrameKind): boolean {
  const depth = workspaceFrameIndex(kind);
  const frame = depth === -1 ? undefined : workspaceStackState.frames[depth];
  return frame !== undefined && frame.anchor.type === 'prompt' && frame.loan === undefined;
}

/**
 * Close the SHEET-shaped frames sitting on top — the quick screens (the action
 * centre, standard projects, milestones/awards, the hydro card pick) — and
 * leave whatever full screen stands beneath them.
 *
 * REGISTRY-DRIVEN, not a list: «which screens are sheets» is already stated
 * once, in `WORKSPACE_KINDS`. This is what `closeConsoleLayers()` means by
 * «the transient layers go away», and it is why the hydro pick needs no
 * `stayInSection` special case — closing the pick simply uncovers the track.
 */
export function closeWorkspaceSheet(): void {
  traceVerb('closeWorkspaceSheet');
  let keep = workspaceStackState.frames.length;
  while (keep > 0 && WORKSPACE_KINDS[workspaceStackState.frames[keep - 1].kind].sheet !== undefined) {
    keep--;
  }
  truncateWorkspaceStack(keep, 'closeWorkspaceSheet');
}

/** Leave the top frame — one logical level (`by` — the ending that asked, for the trail). */
export function popWorkspaceFrame(by = ''): void {
  traceVerb(by === '' ? 'popWorkspaceFrame' : `${by} › popWorkspaceFrame`);
  workspaceStackState.frames.pop();
  syncFrameLifetimes();
}

/**
 * A STEP's ENDING TAKES ITS OWN FRAME — the step of `kind` is over: its frame leaves, and whatever stands ON it leaves
 * with it (an inner frame never outlives its host — the reconciler's rule); the host below goes on. Never «one level
 * off the top, whoever's it is»: an ending reported by a FLOW (a rally's last cube, a walk's read beat) is the frame's,
 * and the top of the stack is whoever came last.
 *
 * The bottle's seed `ap0:154036` (issues #218 / #219): the start's rally step stood `executing`, the board's wheel made
 * the hand a step embedded in it, and the rally's end popped the top — `parliament:rally-complete › popWorkspaceFrame |
 * start > parliament:executing > hand` — leaving the step's own beat standing with nothing in flight under it for the
 * arbiter to tear down. A kind that is not on the live stack takes nothing (its ending is not this stack's to act on).
 * Every ending that knows its frame BY KIND speaks this verb, never a pop (guard `stepEndingGuard.spec`).
 */
export function endWorkspaceStep(kind: WorkspaceFrameKind, by: string): void {
  const depth = workspaceFrameIndex(kind);
  traceVerb(`${by} › endWorkspaceStep:${kind}${depth === -1 ? ' (not on the live stack)' : ''}`);
  if (depth !== -1) {
    truncateWorkspaceStack(depth, `${by} › endWorkspaceStep:${kind}`);
  }
}

/** A step its flow has pushed and will end itself — known by IDENTITY: the same kind may stand under it as well. */
export type OwnStep = {readonly frame: object, readonly kind: WorkspaceFrameKind};

/** Push a step the flow keeps the end of (`endOwnStep`). */
export function pushOwnStep(frame: NewWorkspaceFrame): OwnStep {
  return {frame: toRaw(workspaceStackState.frames[pushWorkspaceFrame(frame)]), kind: frame.kind};
}

/**
 * …AND ITS ENDING TAKES THAT VERY FRAME, wherever it lives — on the live stack, in the park, aside for the board — and whatever stands on it. By
 * identity, for a pick that borrows a screen as an instrument stands ON a frame of the same kind: «the hydro on top» was the flow's own when the
 * instrument had gone already, and with the hand open over the pick there was none on top at all: the pick was let go, its empty frame
 * stayed, and every press went to it (the pilot's game 600426). A frame that is gone already takes nothing.
 */
export function endOwnStep(step: OwnStep | undefined, by: string): void {
  if (step === undefined) {
    return;
  }
  const at = (home: ReadonlyArray<WorkspaceFrame>): number => home.findIndex((frame) => toRaw(frame) === step.frame);
  const live = at(workspaceStackState.frames);
  if (live !== -1) {
    truncateWorkspaceStack(live, `${by} › endOwnStep:${step.kind}`);
    return;
  }
  for (const home of [workspaceStackState.parked, boardYielded]) {
    const away = at(home);
    if (away !== -1) {
      traceVerb(`${by} › endOwnStep:${step.kind} (off the stage)`);
      home.splice(away);
      syncFrameLifetimes();
      return;
    }
  }
}

/**
 * THIS WORKSPACE IS OVER — it goes, and takes everything standing inside it.
 *
 * The ONE call that may unwind a PHASE-anchored root, and the reason it has to
 * exist: `goBoardHome` protects such a root from being FINISHED BY A STEP
 * INSIDE IT (a placement mid deployment is not the end of the opening). It must
 * not protect it from its own lifecycle owner too — that way the frame could
 * never be dropped at all, and the start scene would stay mounted over the rest
 * of the game.
 */
export function closeWorkspaceRoot(kind: WorkspaceFrameKind): void {
  traceVerb('closeWorkspaceRoot:' + kind);
  const depth = workspaceFrameIndex(kind);
  if (depth !== -1) {
    truncateWorkspaceStack(depth, 'closeWorkspaceRoot:' + kind);
  }
}

/**
 * Keep the first `depth` frames and drop the rest.
 *
 * The ONE way the stack ever shrinks from above — used by re-entry into an
 * existing frame, by the anchor reconciler and by rehydration, so «a flow
 * degraded» always looks the same to every consumer.
 */
export function truncateWorkspaceStack(depth: number, by = ''): void {
  const keep = Math.max(0, Math.min(depth, workspaceStackState.frames.length));
  if (keep === workspaceStackState.frames.length) {
    return;
  }
  // (`by` — the verb that asked: the fold's witness names it, `witnessFrameLeft`.)
  traceVerb((by === '' ? '' : by + ' › ') + 'truncate:' + keep + ' drops ' + workspaceStackState.frames.slice(keep).map((f) => f.kind + '/' + f.anchor.type).join(','));
  workspaceStackState.frames.splice(keep);
  syncFrameLifetimes();
}

/**
 * THE PAGE A STEP STOOD IN HAS FOLDED — said by the host as its own page goes (an action's composer): what stood in the page's place, with nothing
 * committed, goes with it. The step's frame is drawn in a zone that page publishes; left standing, it is a frame with nowhere to be drawn, over a list
 * that hands it the pad: no verb lit, for good (the monkey with a life elsewhere, 2026-12-28 — `colonial-envoys`). A step past its commit is a flow of
 * its own, and one standing OVER its host (`overlay`) needs no place there: neither is touched. Returns whether anything went.
 */
export function foldStepsOf(host: WorkspaceFrameKind): boolean {
  const at = workspaceFrameIndex(host);
  const steps = at === -1 ? [] : workspaceStackState.frames.slice(at + 1);
  if (steps.length === 0 || steps[0].overlay || steps.some((frame) => isCommitted(frame.phase) || isBeatPhase(frame.phase))) {
    return false;
  }
  truncateWorkspaceStack(at + 1, `foldStepsOf:${host}`);
  return true;
}

/**
 * THE FRAME OF THIS KIND WHEREVER IT LIVES — the live stack (the deepest), the park, or aside for the board.
 *
 * THE HIDDEN-SCENE CLASS (2026-11-05 — the Hydronetwork's stage-7 copied tile, 2454d07888): every setter here used to
 * address `workspaceFrameIndex` alone — the LIVE stack — so a write to a frame that had stepped aside for the board, or
 * been parked, was dropped without a word, and the frame came back with the phase it left with (`executing`, an
 * absorbing beat with nothing behind it, torn down only by the beat stall guard and the liveness arbiter). A frame's
 * meaning (its phase, its stage, what it carries, what it serves) belongs to the FRAME, not to the screen it happens to
 * stand on: the write lands where the frame is, and «a phase written while away is lost» stops being expressible. A
 * live frame wins over a parked one of the same kind (a fresh instance opened beside the park is the one on screen).
 */
function frameAnywhere(kind: WorkspaceFrameKind): WorkspaceFrame | undefined {
  const depth = workspaceFrameIndex(kind);
  if (depth !== -1) {
    return workspaceStackState.frames[depth];
  }
  const away = (list: ReadonlyArray<WorkspaceFrame>) => {
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].kind === kind) {
        return list[i];
      }
    }
    return undefined;
  };
  return away(workspaceStackState.parked) ?? away(boardYielded);
}

/** The top frame names the step it is showing (the crumb's tail). */
export function setWorkspaceFrameStage(kind: WorkspaceFrameKind, stage: string): void {
  const frame = frameAnywhere(kind);
  if (frame !== undefined) {
    frame.stage = stage;
  }
}

/**
 * The carried object changed (a different card picked up in the same frame). WHETHER IT SURVIVES ITS COMMIT («A WORKSPACE IS ONE
 * FLOW», law 4) is judged where the player reads it, on the painted line (`supervisor/crumbWitness.ts`), never here: a flow of
 * several objects — a sitting's steps, the opening's preludes, a repeated action — changes hands by design (166 times in one whole E2E).
 */
export function setWorkspaceFrameSubject(kind: WorkspaceFrameKind, subject: string): void {
  const frame = frameAnywhere(kind);
  if (frame === undefined) {
    return;
  }
  frame.subject = subject;
}

/** The host publishes the card its step is being done FOR (see the field). */
export function setWorkspaceFrameSourceCard(kind: WorkspaceFrameKind, card: string): void {
  const frame = frameAnywhere(kind);
  if (frame !== undefined) {
    frame.sourceCard = card;
  }
}

/**
 * THE CARD A NESTED STEP IS BEING DONE FOR — asked by the step, answered by its
 * HOST. One question, one answer, whatever the host is: that is what makes
 * `L3 Источник` work the same in a colony step opened from the hand, from the
 * action centre and from the Hydronetwork without any of them knowing about the
 * others.
 *
 * The fallback is the crumb SUBJECT, and it is deliberately narrow: it holds
 * only while the subject really is a card (every host that carries one puts it
 * there), so a host whose subject is a stage name contributes nothing rather
 * than a broken zoom target. A host with a card that does NOT live in its crumb
 * publishes it explicitly.
 */
export function workspaceStepSourceCard(kind: WorkspaceFrameKind, isCard: (name: string) => boolean): string {
  const depth = workspaceFrameIndex(kind);
  if (depth === -1) {
    return '';
  }
  const frame = workspaceStackState.frames[depth];
  if (frame.sourceCard !== '') {
    return frame.sourceCard;
  }
  return isCard(frame.subject) ? frame.subject : '';
}

/**
 * Move a frame across the commit boundary (or back, when the server refuses).
 *
 * A rollback is a PEER of the commit, not an afterthought: leaving a refused
 * move past the boundary strands the player in a state where B does nothing and
 * the crumb claims a move that was never made.
 */
export function setWorkspaceFramePhase(kind: WorkspaceFrameKind, phase: WorkspacePhase): void {
  const frame = frameAnywhere(kind);
  if (frame !== undefined) {
    writeFramePhase(frame, phase);
  }
}

/** What this frame is entitled to serve changed (a follow-up was promised). */
export function setWorkspaceFrameServes(kind: WorkspaceFrameKind, serves: ReadonlyArray<TaskKind>): void {
  const frame = frameAnywhere(kind);
  if (frame !== undefined) {
    frame.serves = [...serves];
  }
}

/**
 * The frame's zone mounted (or went away) — publish the target for its child. LIVE frames only, deliberately: a slot
 * is a DOM selector, and a frame off the stack has no DOM — every door that brings a frame back clears its slot for
 * the re-mounted host to publish again (`restoreWorkspaceStack`, `resumeStackFromBoard`).
 */
export function setWorkspaceFrameSlot(kind: WorkspaceFrameKind, selector: string): void {
  const depth = workspaceFrameIndex(kind);
  if (depth === -1) {
    return;
  }
  workspaceStackState.frames[depth].slot = selector;
  // A ZONE TAKEN AWAY from the step that stands in it is waited for as one that has not come (`awaitZone`): declared only at the step's arrival, a step
  // whose host withdrew its page later stood nowhere for good, and nothing said so (#567 — a trade's step over a sitting).
  const step = selector === '' ? workspaceStackState.frames[depth + 1] : undefined;
  const runtime = step === undefined ? undefined : frameRuntimes.get(toRaw(step));
  if (runtime !== undefined && runtime.scope.ended === undefined) {
    awaitZone(runtime);
  }
}

/*
 * ── YIELDED TO THE BOARD ──────────────────────────────────────────────────
 *
 * NOT a park. `parked` is the PLAYER's «свернуть»: they set a decision aside to
 * go and look at something, it is reachable from the board-home restore card,
 * and it is legitimately DISCARDED the moment the server asks for something
 * else (a set-aside decision that no longer exists must not be restorable).
 *
 * This is the same flow, mid-step, with the step happening somewhere the
 * workspace cannot draw — so all three of those are false for it: there is no
 * restore card (the player is answering the very thing that took the screen),
 * and the server asking for something else is precisely the EXPECTED state, not
 * evidence of staleness. Keeping the frames in `parked` would have them thrown
 * away by `discardWorkspacePark` on the placement's own prompt identity.
 *
 * Module-level and deliberately NOT serialized: a reload during a placement
 * lands on the board with the server's prompt intact, which is the honest
 * recovery — a resurrected mid-walk workspace would be a lie about a client
 * sequence the server never knew about.
 *
 * REACTIVE (2026-11-05): it was a plain array, so a predicate over it read by a cached computed was a LATCH
 * (invariant 17) and «is my frame aside?» could only be asked from a method at an edge. The off-stage predicate
 * (`workspaceFrameOffStage`) reads it, and the frame's return is that predicate's falling edge.
 */
const boardYielded: Array<WorkspaceFrame> = reactive([]);

/** The live stack steps aside, each frame with the phase its surface stood in: the surface unmounts, and its report goes with it. */
function stepAsideForBoard(): void {
  for (const frame of workspaceStackState.frames) {
    frame.asideIn = surfacePhaseOf(frame.kind);
  }
  boardYielded.push(...workspaceStackState.frames.splice(0));
}

/**
 * The board is taking the screen. If the root DECLARES that it yields (see
 * `yieldsToBoard`), step aside and report `true`; otherwise report `false` and
 * let the caller finish the flow the way it always has.
 *
 * …AND A YIELDING FLOW STANDING OVER A SURVIVING PHASE ROOT YIELDS AS A WHOLE.
 * `enterWorkspace` is lateral and never nests, so a sitting can stand OVER
 * another phase's root — the stack read [start, parliament] for a seat that had
 * passed over its first action (the start stood up again after its pass; gone
 * since, `replayOpeningAfterPass`) — and the root's word alone said «no». For
 * the winner's TILE that «no» tore the
 * sitting down (`goBoardHome`) and the gate re-entered it fresh after the
 * landing; for a WORLD move (Water Export's ocean leaving the board) there is
 * no re-entry — the story played to a covered board, the walk stood still on
 * the reward page, and the tile vanished under the 20 s ceiling. The TOP
 * frame's declaration counts too: the whole stack steps aside and comes back
 * at the same depth, exactly as a lone sitting does.
 */
export function yieldStackToBoard(): boolean {
  if (boardYielded.length > 0) {
    return true; // already aside — a second placement inside the same step
  }
  const frames = workspaceStackState.frames;
  const root = frames[0];
  const top = frames[frames.length - 1];
  if (root === undefined || top === undefined) {
    return false;
  }
  if (workspaceKindSpec(root.kind).yieldsToBoard !== true && workspaceKindSpec(top.kind).yieldsToBoard !== true) {
    return false;
  }
  traceVerb('yieldStackToBoard');
  stepAsideForBoard();
  syncFrameLifetimes();
  return true;
}

/**
 * STAGED PLAY takes the screen (docs/TILE_PLAY_STAGED_COMMIT.md): the play's
 * cell pick is about to run on the board and the workspace the play was
 * composed in steps aside — UNCONDITIONALLY, root registry notwithstanding.
 * `yieldsToBoard` answers «does a SERVER placement displace this root?»; here
 * the displacement is the flow's OWN next step, initiated by the very press
 * the workspace hosted, so every root qualifies. Same `boardYielded` store,
 * same resume door — and the shell's `placementActive` rising edge then finds
 * the stack already aside (the `boardYielded.length > 0` fast path above) and
 * never `goBoardHome`s the frames away.
 *
 * Returns whether anything actually moved (a standalone-band play has no
 * frames to yield — B then only restores the band, not a stack).
 */
export function yieldStackForStagedPlay(): boolean {
  if (boardYielded.length > 0) {
    return true;
  }
  if (workspaceStackState.frames.length === 0) {
    return false;
  }
  traceVerb('yieldStackForStagedPlay');
  stepAsideForBoard();
  syncFrameLifetimes();
  return true;
}

/**
 * A staged play COMMITTED: the flow ends on the board (D-decision — the
 * workspace never comes back for a bow), so the yielded frames are dropped
 * instead of resumed. No-op when nothing is aside.
 */
export function discardYieldedStack(): void {
  boardYielded.splice(0);
  syncFrameLifetimes();
}

/*
 * ── THE RETURN TAKES THE SCREEN BACK WHOLE — AT BOTH DOORS ────────────────
 * While the stack stands off stage — aside for the board, or in the park — the BOARD is home, and the board home opens
 * what it always opens: a sheet (a frame on the live stack), the quick wheels, the confirm card (layers of the router's
 * state). A return REPLACES the live stack — a sheet the board opened has always gone with it — and the board's LAYERS
 * must go the same way: they are the board home's, and the screen is no longer the board's (the yield closed the
 * stack's own layers on the way out, `closeConsoleLayers()` beside every `yieldStackToBoard`; this is the same law on
 * the way back). Both doors (`resumeStackFromBoard` · `restoreWorkspaceStack`) close them in the write that brings the
 * frames back, and only when something DID come back.
 *
 * The bottle's seed `ap0:154036` (issues #218 / #219): the start's rally step stood aside for Philares' greenery, the
 * player opened RT on the board, the stack came back with the wheel still standing over the step's beat — the bar read
 * the wheel's «LT Basic actions · B Close» where the beat's «A Выполняется…» belonged — and the wheel's «Карты» made
 * the hand the BEAT's own embedded step (`workspaceHostForStep`: the Parliament hosts in flow, a beat is not browse): it
 * took the section's stage, the rally's span closed at 48 ms of its 688, and its ending popped the hand in its place.
 * The beat refuses every door by contract; a layer of another screen standing over it is a door it never saw. The
 * park's door is the same door the other way round: the notification's CTA brings a folded flow back by a DOM event
 * that never meets the pad ladder, under whatever the board home had open.
 *
 * The layers are the router's state and the router cannot be imported here: the shell's wiring hands the router's close
 * over at its mount and takes it back at its end (`registerBoardHomeLayers(() => closeBoardHomeLayers(…))` — the
 * anchor rule's form, `registerFrameAnchorDead`; guard `hiddenSceneGuard.spec` ⑤ ⑥).
 */
let boardHomeLayersClose: () => void = () => undefined;

/** What the board home opens over itself, closed when an off-stage stack takes the screen back (the shell's, while it stands). */
export function registerBoardHomeLayers(close: (() => void) | undefined): void {
  boardHomeLayersClose = close ?? (() => undefined);
}

/** The board's quick wheel, closed when a screen is ENTERED (`enterWorkspace`) — the router's own word, handed over at its load. */
let boardWheelClose: () => void = () => undefined;
export function registerBoardWheel(close: () => void): void {
  boardWheelClose = close;
}

/**
 * THE THIRD DOOR (#25). A workspace can also stand aside for the board without leaving the live stack: only its SCENE
 * hides, its frame stays (the start's board trip). Its return brings no frame back, so neither door above runs, and what
 * the board home had open stayed over it: the RT wheel stood over the returned start, whose own rung took every press.
 * Whoever owns such a hiding says here that the board's turn is over.
 */
export function endBoardHomeTurn(): void {
  boardHomeLayersClose();
}

/** The board's business is over — take the screen back at the SAME depth (and the board home's layers end with its turn). */
export function resumeStackFromBoard(): boolean {
  // THE RETURN DOOR ASKS THE ANCHOR (the Parliament field lock of 2026-11-06): a frame that stepped aside for the board
  // may come back only for a phase that still stands — the sitting's world trip outlived the sitting, the frame came
  // back over the next generation's action menu, and no edge was left to close it.
  dropDeadAnchoredFrom(boardYielded, 'aside');
  if (boardYielded.length === 0) {
    syncFrameLifetimes();
    return false;
  }
  const frames = boardYielded.splice(0);
  for (const frame of frames) {
    // The hosts are about to re-mount and must re-publish; a stale selector
    // would teleport a surface into a detached node. (Same reason as
    // `restoreWorkspaceStack` — one rule, stated at both doors.)
    frame.slot = '';
  }
  traceVerb('resumeStackFromBoard ' + frames.map((f) => f.kind).join(','));
  workspaceStackState.frames.splice(0, workspaceStackState.frames.length, ...frames);
  // …and in the same write the board home's layers go: the screen is the stack's again (see above).
  boardHomeLayersClose();
  syncFrameLifetimes();
  return true;
}

/**
 * A PHASE SUPERSEDES A FRAME THAT STOOD ASIDE BEFORE IT BEGAN (FREEZE ZERO · #215 — the bottle's game ap0:795): the
 * frame of `kind` standing aside for the board leaves that home with whatever stood above it, and what stood BELOW it
 * (a phase root the flow stood over — the start of generation 1) comes back to the live stack, so the phase's door
 * enters over exactly the stack it would have found had that frame never stepped aside. A frame ENTERED for its phase
 * (a phase-anchored root) is never superseded: it IS the phase's own, and #138's one-instance rule keeps it. The stack
 * cannot tell a sitting from a look — the CALLER says the frame is not the phase's flow
 * (`sittingRise.supersedeLookAsideForSitting`). Returns the kinds it dropped.
 */
export function supersedeYieldedFrame(kind: WorkspaceFrameKind): ReadonlyArray<WorkspaceFrameKind> {
  const at = boardYielded.findIndex((f) => f.kind === kind);
  if (at === -1 || boardYielded[at].anchor.type === 'phase') {
    return [];
  }
  const kinds = boardYielded.splice(at).map((f) => f.kind);
  traceVerb(`supersedeYieldedFrame:${kind} › drops ${kinds.join(',')}`);
  if (boardYielded.length === 0 || !resumeStackFromBoard()) {
    syncFrameLifetimes();
  }
  return kinds;
}

/** Is a flow currently standing aside for the board? */
export function stackYieldedToBoard(): boolean {
  return boardYielded.length > 0;
}

/**
 * CAN THE BOARD BE TAKEN FROM THIS STACK — would `yieldStackToBoard` / `goBoardHome` leave no frame standing over it?
 * A PHASE-anchored root that does not yield to the board (the start, the draft, the endgame) survives both, so the
 * board stays covered by its frame (the park's `boardBeatsWatchable` reads `workspaceScreenUp`) for as long as the
 * phase lasts: a placement must never be held for a scale story under such a cover (PL-1840 — the start's prelude city
 * and Great Aquifer's second ocean waited out the park's 30 s safety). Reactive (reads the frames).
 */
export function boardTakeableFromStack(): boolean {
  const frames = workspaceStackState.frames;
  const root = frames[0];
  if (root === undefined || root.anchor.type !== 'phase') {
    return true;
  }
  const top = frames[frames.length - 1];
  return workspaceKindSpec(root.kind).yieldsToBoard === true || workspaceKindSpec(top.kind).yieldsToBoard === true;
}

/** Is a frame of this kind standing aside for the board — off screen, coming back at the same depth? (Reactive.) */
export function workspaceFrameYielded(kind: WorkspaceFrameKind): boolean {
  return boardYielded.some((f) => f.kind === kind);
}

/*
 * ── A FRAME LIVES ONLY WHILE ITS ANCHOR HOLDS — wherever it stands, at every moment ─────────────────────────────────
 * The Parliament field lock (2026-11-06, game gc0de10842197): the sitting's world trip stood the stack ASIDE for the
 * board, the server closed the sitting, drafted, researched and asked the next generation's action menu — and the
 * trip's end put `parliament:committed` back over all of it. A PHASE root's life was decided by EDGE watchers (one per
 * kind) that addressed only the live stack (`closeWorkspaceRoot`) or the live stack + the park (`workspaceFrameKnown`):
 * a frame off stage when its phase ended was never closed, and the return door brought it back for a phase that no
 * longer existed. The screen stood on a dead frame that «accepted» input, so even the liveness arbiter looked away.
 *
 * The anchor is now judged as a LEVEL, in all three homes: the shell registers what is PROVABLY over
 * (`registerFrameAnchorDead` — the phase anchors, from the server's own facts), the return doors drop a dead frame
 * before it can come back (`resumeStackFromBoard` / `restoreWorkspaceStack`), the off-stage homes are pruned the moment
 * a phase ends (`pruneOffStageDeadFrames`), a phase's lifecycle owner closes its root wherever it stands
 * (`closePhaseRoot`), and a live frame whose anchor is dead is named for the shell's backstop (`deadLiveFrames`).
 * An inner frame never outlives an outer one: a home is cut at its first dead frame (the reconciler's rule).
 */
let anchorDead: (anchor: FrameAnchor) => boolean = () => false;

/** The shell's word on which anchors are PROVABLY over (a false here keeps a frame — the predicate must be sure). */
export function registerFrameAnchorDead(predicate: ((anchor: FrameAnchor) => boolean) | undefined): void {
  anchorDead = predicate ?? (() => false);
}

export function frameAnchorDead(anchor: FrameAnchor): boolean {
  return anchorDead(anchor);
}

/**
 * …AND WHAT ONLY AN OFF-STAGE FRAME DIES OF (the turn over for a frame of the turn — `wiringController.turnAnchorsDead`):
 * a PARKED action composer after its player passed has nothing to come back to, while a LIVE frame of the same anchor
 * is the player looking (the hand browsed during the others' turns) — never dead, never «not accepting».
 */
export type OffStageHome = 'parked' | 'aside';
let offStageAnchorDead: (anchor: FrameAnchor, home: OffStageHome) => boolean = () => false;
export function registerOffStageAnchorDead(predicate: ((anchor: FrameAnchor, home: OffStageHome) => boolean) | undefined): void {
  offStageAnchorDead = predicate ?? (() => false);
}

/**
 * THE QUESTION THE PARK WAS MADE OVER — its structural identity (`promptIdentityKey`, the question scope's key), or ''
 * with no park (or with no question at the time). THE PARK CARRIES IT, not the «set aside» record: the way back takes
 * the record up BEFORE it brings the frames back (`restoreDeferredTask`), and a rule that asked the record there would
 * drop the very chain the player is returning to. It is never re-stamped for a park that outlived its question — that
 * park is not the new question's. Reactive.
 */
export function parkedChainQuestion(): string {
  return workspaceStackState.parked.length === 0 ? '' : workspaceStackState.parkedOver;
}

/**
 * An off-stage frame's phase is over. The registered rule (a frame of the TURN, the turn over) never takes a kind whose
 * PARK OWNS ITS FLOW (`parkOwnsFlow` — the Parliament's sitting, the Hydronetwork mid-resolution): its park holds the
 * SERVER's step, not the player's turn (#201 / #203 — the bottle's game 657: the sitting's law asked a pick in the
 * Parliament the player had walked into, B parked it, and the turn rule dropped the park — the question had no host and
 * no door). Their own anchors still die with their phase (`anchorDead`).
 *
 * …AND A FRAME's ANCHOR IS WHOSE TIME IT LIVES ON: A STEP IS ITS HOST's (L2 — the box's game 3011, CI's browser game 678
 * generation 19, the box's 3032). The turn's rule judges a home by its ROOT: a frame standing INSIDE another (a hosted
 * step, a pick bridge, a nested instrument) has no turn of its own — it goes with its host (the cut takes everything
 * above), or by a typed anchor a server fact proves dead (`anchorDead`, at any depth). The hand pushed as a STEP of a
 * sitting or of a colony resolution carries `always` — the browse layer's own anchor — and the rule read that alone: B
 * «Свернуть» on the discard parked the chain, the park was cut AT THE STEP, and the way back restored the host with
 * nothing in it that answers. A parked root of the turn still dies with its whole chain (#180 / #191).
 *
 * …AND THE END OF A TURN NEVER TAKES THE WAY BACK TO A QUESTION THE SERVER STILL ASKS (CI #224): a park made over a
 * question is the one road to it while that very question stands — by its IDENTITY (`parkedChainQuestion`), never by its
 * kind: a finished action parked and ANOTHER question asked is #180's own case, and still dies. Read by the shell's
 * registered rule, which knows what is asked (`wiringController.parkHoldsLiveQuestion`).
 */
function offStageDead(frame: {kind: WorkspaceFrameKind, anchor: FrameAnchor}, depth: number, home: OffStageHome): boolean {
  return anchorDead(frame.anchor) ||
    (depth === 0 && WORKSPACE_KINDS[frame.kind].parkOwnsFlow !== true && offStageAnchorDead(frame.anchor, home));
}

/** What the anchor rule dropped, and from where — the shell names it (`[workspace-anchor] …`). */
export type DroppedFrames = {
  home: 'live' | 'parked' | 'aside',
  kinds: ReadonlyArray<WorkspaceFrameKind>,
  /** A park's drop: the question it was made over (`parkedChainQuestion`, read before it went). */
  over?: string,
};
let anchorDropListener: ((dropped: DroppedFrames) => void) | undefined;
export function registerAnchorDropListener(listener: ((dropped: DroppedFrames) => void) | undefined): void {
  anchorDropListener = listener;
}

/** Cut a home at its first dead-anchored frame (everything above it goes too). */
function dropDeadAnchoredFrom(home: Array<WorkspaceFrame>, name: OffStageHome): ReadonlyArray<WorkspaceFrameKind> {
  const at = home.findIndex((f, depth) => offStageDead(f, depth, name));
  if (at === -1) {
    return [];
  }
  const over = name === 'parked' ? parkedChainQuestion() : '';
  const kinds = home.splice(at).map((f) => f.kind);
  traceVerb(`anchor-drop:${name} ` + kinds.join(','));
  anchorDropListener?.({home: name, kinds, over});
  return kinds;
}

/** The OFF-STAGE homes (the park, aside for the board) cut at their first dead frame — a frame off screen has nothing
 *  left to show once its phase is over, so it goes at once. Returns what went. */
export function pruneOffStageDeadFrames(): ReadonlyArray<WorkspaceFrameKind> {
  const dropped = [
    ...dropDeadAnchoredFrom(workspaceStackState.parked, 'parked'),
    ...dropDeadAnchoredFrom(boardYielded, 'aside'),
  ];
  if (dropped.length > 0) {
    syncFrameLifetimes();
  }
  return dropped;
}

/** Off-stage frames whose anchor is dead (reactive — the shell's prune watcher keys on it). */
export function offStageDeadFrames(): ReadonlyArray<WorkspaceFrameKind> {
  const homes: ReadonlyArray<[OffStageHome, ReadonlyArray<WorkspaceFrame>]> = [['parked', workspaceStackState.parked], ['aside', boardYielded]];
  return homes.flatMap(([name, home]) => home.filter((f, depth) => offStageDead(f, depth, name)).map((f) => f.kind));
}

/** LIVE frames whose anchor is dead (reactive) — never a legitimate state past a phase's own leave: the shell's backstop
 *  closes them, and the liveness arbiter never counts a screen standing on one as accepting. */
export function deadLiveFrames(): ReadonlyArray<WorkspaceFrameKind> {
  return workspaceStackState.frames.filter((f) => anchorDead(f.anchor)).map((f) => f.kind);
}

/** Does a PHASE root of this kind stand anywhere (live, parked, aside)? — the lifecycle owners' «is my phase's frame
 *  still somewhere», which `workspaceFrameKnown` + `workspaceFrameAnchor` (live / live + park) answered for part of it. */
export function phaseRootAnywhere(kind: WorkspaceFrameKind): boolean {
  return [...workspaceStackState.frames, ...workspaceStackState.parked, ...boardYielded]
    .some((f) => f.kind === kind && f.anchor.type === 'phase');
}

/** Is a frame of this kind ANYWHERE — on the live stack, in the park, or aside for the board? */
export function workspaceFrameAnywhere(kind: WorkspaceFrameKind): boolean {
  return workspaceFrameKnown(kind) || workspaceFrameYielded(kind);
}

/**
 * A PHASE IS OVER — its root goes from EVERY home it stands in (the live stack, the park, aside for the board), and
 * takes whatever stands above it there. The verb of a phase's lifecycle owner (the start / draft / sitting / endgame
 * watchers): `closeWorkspaceRoot` closes the LIVE instance alone, which is right for a flow (a fresh instance beside
 * a park must not take the park with it) and wrong for a phase, which has exactly one root wherever it stands.
 */
export function closePhaseRoot(kind: WorkspaceFrameKind): void {
  traceVerb('closePhaseRoot:' + kind);
  closeWorkspaceRoot(kind);
  for (const home of [workspaceStackState.parked, boardYielded]) {
    const at = home.findIndex((f) => f.kind === kind);
    if (at !== -1) {
      home.splice(at);
    }
  }
  syncFrameLifetimes();
}

/*
 * ── IS THE SCENE ON STAGE? — ONE answer for every way a frame leaves the screen ─────────────────────────────────────
 * The hidden-scene class (2026-11-05): «is my scene visible?» had a hand-written answer per flow — the park, the
 * deferred task — and the Hydronetwork's missed the third way off screen, the yield for the board: its result played
 * behind the board, unseen, and the frame came back still `executing`. The question is the STACK's own, so it is
 * answered here, once, for every way out (a new one is a term here, never a flag in a flow):
 *   · `workspaceFrameOffStage(kind)` — the FRAME is off the live stack: parked (this kind, not the global collapse —
 *     a fresh instance opened beside the park is on screen) or aside for the board;
 *   · `workspaceSceneHidden(kind)` — what a FLOW asks: its frame is off stage, or the player set the task aside (the
 *     deferred plate — a minimized decision's surfaces unmount; the router supplies the flag,
 *     `registerWorkspaceTaskSetAside`, the stack cannot import it);
 *   · `workspaceSceneOnStage(kind)` — its frame stands on the live stack and nothing hides it: its RISING EDGE is the
 *     frame's RETURN, whichever door brought it back (the restore card, the board's resume, a deferral lifted) — the
 *     one edge on which a flow re-reads its phase and re-asks its own conclusion.
 * Reactive end to end and declared through the reactivity witness: a cache may read it, and its edges are real.
 */
let taskSetAside: () => boolean = () => false;
/** The router hands the stack its «the player set the task aside» flag (`consoleState.task.deferred`). */
export function registerWorkspaceTaskSetAside(read: () => boolean): void {
  taskSetAside = read;
}

const offStageKinds = reactivePredicate('workspace-off-stage', (): string => {
  const live = new Set<string>(workspaceStackState.frames.map((f) => f.kind));
  const out = new Set<string>();
  for (const f of workspaceStackState.parked) {
    if (!live.has(f.kind)) {
      out.add(f.kind);
    }
  }
  for (const f of boardYielded) {
    out.add(f.kind);
  }
  return [...out].sort().join(',');
});

/** Is the frame of this kind OFF the live stack — parked, or aside for the board? (False for a kind known nowhere.) */
export function workspaceFrameOffStage(kind: WorkspaceFrameKind): boolean {
  return offStageKinds().split(',').includes(kind);
}

/**
 * THE PLAYER FOLDED THIS FRAME AWAY — it stands in the PARK (not on the live stack: a fresh look beside its park is on
 * screen) and the question is set aside with it: «свернуть» (`parkQuestionChain`), never a yield for the board nor a park
 * with no record. What the plate of a set-aside question asks (`mandatoryController.mandatoryBeat` — L3 a).
 */
export function workspaceFrameFoldedAway(kind: WorkspaceFrameKind): boolean {
  return workspaceFrameIndex(kind) === -1 && workspaceFrameParked(kind) && taskSetAside();
}

/** THE flow's question — is its scene hidden from the player (frame off stage, or the task set aside)? */
export function workspaceSceneHidden(kind: WorkspaceFrameKind): boolean {
  return workspaceFrameOffStage(kind) || taskSetAside();
}

/**
 * THE ROUTER's question — is the QUESTION of this kind set aside by the player's own word: the deferred plate, or the
 * workspace that serves it PARKED (a fresh instance of the same workspace standing live is on screen — not aside)?
 * The yield for the board is NOT this: the board took the screen, the player did not put anything away.
 */
export function questionSetAside(kind: TaskKind | undefined): boolean {
  if (taskSetAside()) {
    return true;
  }
  return kind !== undefined && workspaceStackState.parked.some((parked) =>
    parked.serves.includes(kind) && !workspaceStackState.frames.some((live) => live.kind === parked.kind));
}

/**
 * THE LATERAL DOOR's question — would entering a workspace of this kind stand a SECOND instance beside one that is
 * coming back? A frame ASIDE FOR THE BOARD (`yieldStackToBoard`) is the same workspace mid-step: it returns by itself,
 * at the same depth, when the board's business ends. The wheel's door asked the flow's plate and the park and not this
 * home, and «Парламент» stood a second sitting up over the winner's tile (the one-owner law's EXTRA — finding #138).
 * (A PARKED frame is not this: a fresh instance beside the park is the wheel's own law — «посмотреть».)
 */
export function workspaceReturnsFromBoard(kind: WorkspaceFrameKind): boolean {
  return workspaceFrameYielded(kind);
}

/**
 * A LOOK BESIDE ITS OWN PARK — the live frame of `kind` was opened fresh while the FLOW of the same kind stands parked.
 *
 * The wheel's law: a workspace opened from the wheel while something is parked is «посмотреть», never «вернуться»
 * (`card-actions` and `standard-projects` earn it by resetting on a fresh open). So one kind can stand in two homes at
 * once — the look on the live stack, the flow in the park — and the look owns NO flow: no step is owed to it, no
 * outcome plays in it, no prompt is its to serve.
 *
 * The readers that asked «is my flow's frame on stage?» by `workspaceFrameMounted(kind)` took the look for the flow:
 * the Reds' discard — collapsed by the player, its hand parked with it — was said to be OWED to the fresh look the
 * moment the player opened «Действия карт» from the wheel; the conclusion's debt moved from «parked — the player
 * restores it» to «owed-step — the server's follow-up», which could never come, and the wait graph named a dead end
 * over a screen that was doing exactly what the law says (the fourth hundred's game 1210, 2026-11-25).
 */
export function workspaceFrameIsLookBesidePark(kind: WorkspaceFrameKind): boolean {
  return workspaceFrameIndex(kind) !== -1 && workspaceFrameParked(kind);
}

/** THE FRAME THAT OWNS `kind`'s FLOW stands on the live stack — mounted, and not a look beside its own park. */
export function workspaceFlowFrameMounted(kind: WorkspaceFrameKind): boolean {
  return workspaceFrameMounted(kind) && !workspaceFrameIsLookBesidePark(kind);
}

/** Its frame stands on the live stack and nothing hides it — the rising edge is the frame's RETURN. */
export function workspaceSceneOnStage(kind: WorkspaceFrameKind): boolean {
  return workspaceFrameIndex(kind) !== -1 && !workspaceSceneHidden(kind);
}

/**
 * The cards the flow standing aside for the board CARRIES (its frames' subjects and source cards) — what a live
 * follow-up of that flow names as its giver (`cardGrantHost.cardGrantOwedTo`, T03).
 */
export function yieldedStackCards(): Array<string> {
  return boardYielded.flatMap((frame) => [frame.subject, frame.sourceCard]).filter((card) => card !== '');
}

/** Park the whole stack (B past the commit boundary — «свернуть»). */
export function collapseWorkspaceStack(): void {
  traceVerb('collapseWorkspaceStack');
  if (workspaceStackState.frames.length === 0) {
    return;
  }
  // MOVED, not flagged — the live stack is now free for wherever the player
  // wants to go, and the parked one cannot be destroyed by going there.
  // …AND A PARK ALREADY STANDING IS NOT OVERWRITTEN IN SILENCE (CI's bottle on `4d74b4f9a0`, game 558): the opening
  // minimized in generation 1, a sitting stood up beside it and was minimized in turn — the splice replaced the park,
  // the start's frame left both stacks with no word, and its scene's lifetime hold (let go by the scene's own release
  // beat, or by the drop listener) stood to generation 18, the foreground claimed busy with nothing rendered. The
  // frames the new park replaces go through the ONE announced drop: their owners let go of what they held.
  const replacedOver = parkedChainQuestion();
  const asked = questionKeyStanding() ?? '';
  // …AND A PHASE THAT LASTS KEEPS ITS PLACE IN THE PARK (#468–#475 — the opening of a solo game with Colonies, in twelve
  // presses): the root of a phase is not part of anybody's flow (`goBoardHome` and `discardWorkspacePark` say the same),
  // and only another phase takes its place. The opening was set aside at «which colony tile leaves», the player
  // answered it in «Колонии» opened from the wheel, and B there replaced the park by that finished screen: the start was
  // in neither home, the server went on asking the opening's next step, and only a reload brought its scene back.
  const root = workspaceStackState.parked[0];
  const keepsRoot = root !== undefined && root.anchor.type === 'phase' && !frameAnchorDead(root.anchor) &&
    workspaceStackState.frames[0].anchor.type !== 'phase' && !workspaceStackState.frames.some((frame) => frame.kind === root.kind);
  // The question the park was made over still stands: its chain is that question's way back, whole — and what the player
  // opened beside it is a look. It closes; there is nothing in it to set aside.
  // (…a look, and not THE QUESTION's OWN SURFACE: the opening set aside over a colony's discard, its plate opened, and the colonies stood up to serve
  // it, holding the trade's claim. Closed for a look, they left the claim with no host and its cards on a band of their own — the gate's else16, #577.
  // A frame anchored to the prompt stands for the question; it parks over the root, and comes back with it.)
  if (keepsRoot && asked !== '' && replacedOver === asked && workspaceStackState.frames[0].anchor.type !== 'prompt') {
    truncateWorkspaceStack(0, 'collapse-beside-park');
    return;
  }
  const replaced = workspaceStackState.parked.splice(keepsRoot ? 1 : 0);
  if (replaced.length > 0) {
    traceVerb('collapse-replaces-park ' + replaced.map((f) => f.kind).join(','));
    anchorDropListener?.({home: 'parked', kinds: replaced.map((f) => f.kind), over: replacedOver});
  }
  // …AND THE PARK IS STAMPED WITH THE QUESTION IT IS MADE OVER, in the one verb that makes a park (`parkedChainQuestion`).
  workspaceStackState.parkedOver = asked;
  const chain = workspaceStackState.frames.splice(0);
  if (keepsRoot) {
    // (Over the root as the lateral screen it is — the root offered it no zone to stand in.)
    chain[0].overlay = true;
  }
  workspaceStackState.parked.push(...chain);
  syncFrameLifetimes();
}

/**
 * Un-park. The frames were never touched, so the player lands back at the SAME
 * depth on the SAME decision. Slots are deliberately cleared: the hosts are
 * about to re-mount and must re-publish, and a stale selector would teleport a
 * surface into a detached node.
 */
export function restoreWorkspaceStack(): void {
  // The same return-door rule as `resumeStackFromBoard`: a parked frame of a phase that is over never comes back.
  dropDeadAnchoredFrom(workspaceStackState.parked, 'parked');
  if (workspaceStackState.parked.length === 0) {
    syncFrameLifetimes();
    return;
  }
  // Whatever the player was browsing gives way — coming back to a set-aside
  // decision means leaving the screen they went to look at.
  // (The trail names the return too — a frame that came back is half of «who left it standing».)
  traceVerb('restoreWorkspaceStack ' + workspaceStackState.parked.map((f) => f.kind).join(','));
  const frames = workspaceStackState.parked.splice(0);
  for (const frame of frames) {
    // The hosts are about to re-mount and must re-publish; a stale selector
    // would teleport a surface into a detached node.
    frame.slot = '';
  }
  workspaceStackState.frames.splice(0, workspaceStackState.frames.length, ...frames);
  // …and the board home's layers go in the same write — the park's return is a return (§ THE RETURN TAKES THE SCREEN
  // BACK WHOLE — AT BOTH DOORS).
  boardHomeLayersClose();
  syncFrameLifetimes();
}

/**
 * The parked flow is STALE (the server moved on to a different prompt) — drop
 * it, or a restore would put the player back inside a decision that is gone.
 *
 * ⚠️ A PHASE-ANCHORED ROOT SURVIVES, exactly as it does in `goBoardHome`, and
 * for the same reason: it is not part of anybody's flow, it IS the game phase,
 * so «the server asked for something else» is never news about it — the new
 * prompt is usually its own next step. Discarding it left the frame in NEITHER
 * stack while the scene's lifetime hold still said it serves, and the shell's
 * `startFrameLive` watcher only re-enters on a rising edge, so nothing ever
 * stood it back up: park the opening during «ожидаем остальных», let the table
 * finish, and the deployment arrived to an unmounted scene that still owned the
 * pad — every press swallowed, recoverable only by reloading.
 *
 * Whatever was standing ON it still goes: those frames are a flow, and the flow
 * is what the server moved on from.
 *
 * (A parked root whose phase is OVER is kept here too, on purpose — unlike the
 * board home's live root, #200: it is the PRUNE's to drop, at once and ANNOUNCED
 * (`pruneOffStageDeadFrames` → the drop listener, so its owners let go of what
 * they held — the opening's lifetime hold). A silent splice here would skip that.)
 */
export function discardWorkspacePark(): void {
  const root = workspaceStackState.parked[0];
  const keep = root !== undefined && root.anchor.type === 'phase' ? 1 : 0;
  if (workspaceStackState.parked.length > keep) {
    traceVerb('discardWorkspacePark ' + workspaceStackState.parked.slice(keep).map((f) => f.kind).join(','));
  }
  workspaceStackState.parked.splice(keep);
  syncFrameLifetimes();
}

/** Full reset (game switch, shell unmount, test cleanup). */
export function resetWorkspaceStack(): void {
  traceVerb('resetWorkspaceStack');
  workspaceStackState.frames.splice(0);
  workspaceStackState.parked.splice(0);
  workspaceStackState.parkedOver = '';
  boardYielded.splice(0);
  staleRefusalsInARow = 0;
  syncFrameLifetimes();
  lastStackVerb = '';
  verbTrail.splice(0);
}

// ── invariant 3: a frame is a scope, its phase a machine ─────────────────────

/*
 * THE FRAME'S RUNTIME — its scope and its phase machine. Kept BESIDE the record (a map keyed by the raw frame), not in
 * it: the record is plain reactive data that is serialized, spread and compared; a scope is neither.
 *
 * ONE function keeps the two in step — `syncFrameLifetimes`, called at the end of every verb that changes which frames
 * stand where. It is a RECONCILER on purpose, not a hook in each verb: a move (a park, a yield, a restore) takes the
 * frames out of one home and puts them into another, and only the END of the verb can tell a move from a removal. A
 * frame in any home has a runtime; a runtime whose frame is in no home is ended (and takes everything opened in it).
 */
type FrameRuntime = {
  /** The reactive record (the machine's mirror is written through it). */
  frame: WorkspaceFrame,
  /** Which stretch this is of the ones the frame spends on the live stack and away (`workspaceFrameStand`). */
  stand: number,
  scope: FlowScope<'frame'>,
  flow: FlowActor<typeof frameMachine>,
  /** The synchronous stretch the standing beat was entered in (see § the beat's lease). */
  beatStretch: number,
  /** Its wait for its host's zone stands (`awaitZone`). */
  zoneWait: boolean,
};

const frameRuntimes = new Map<object, FrameRuntime>();
/**
 * Bumped whenever a frame's scope opens or ends. `workspaceFrameScope` reads it, so «a frame of this kind has a scope»
 * is a REACTIVE fact (CLAUDE.md invariant 17): the runtimes live in a plain map, and a wait on «the host stands» armed
 * between a frame's push and its scope's opening would otherwise never wake.
 */
const lifetimesEpoch = shallowRef(0);
/** The numbers given so far: a new frame takes the next one, and so does one that leaves the live stack or comes back to it. */
let standsGiven = 0;
let stackScope: FlowScope<'chain'> | undefined;

function stackRootScope(): FlowScope<'chain'> {
  stackScope = sessionChild(stackScope, 'chain', 'workspace');
  return stackScope;
}

/** What a frame's beat does when its bound ends it (the shell registers its recovery — `forceRecoverStuckWorkspace`). */
let beatExpiredHandler: ((kind: WorkspaceFrameKind, phase: WorkspacePhase) => void) | undefined;
export function registerFrameBeatExpired(handler: ((kind: WorkspaceFrameKind, phase: WorkspacePhase) => void) | undefined): void {
  beatExpiredHandler = handler;
}

function openFrameRuntime(frame: WorkspaceFrame, parent: FlowScope, away: boolean): FrameRuntime {
  const scope = parent.open('frame', frame.kind);
  const flow = startFlowActor(scope, frameMachine, {input: {kind: frame.kind, phase: frame.phase, away}, endScopeOnDone: false});
  const runtime: FrameRuntime = {frame, stand: ++standsGiven, scope, flow, beatStretch: isBeatPhase(frame.phase) ? currentStretch() : -1, zoneWait: false};
  // THE MIRROR: whatever moves the machine (a verb here, its own bound) writes the record — one writer.
  flow.actor.subscribe((snapshot) => {
    if (frame.phase !== snapshot.context.phase) {
      frame.phase = snapshot.context.phase;
    }
  });
  flow.actor.on('beatExpired', (event) => {
    console.warn(`[workspace] «${event.kind}» stood in «${event.phase}» on stage past its bound — the beat is over (the frame takes the pad back)`);
    try {
      beatExpiredHandler?.(event.kind as WorkspaceFrameKind, event.phase);
    } catch (error) {
      console.warn('[workspace] the beat-expired handler threw', error);
    }
  });
  frameRuntimes.set(toRaw(frame), runtime);
  return runtime;
}

function syncFrameLifetimes(): void {
  const present = new Set<object>();
  let opened = false;
  let moved = false;
  const homes: ReadonlyArray<{frames: ReadonlyArray<WorkspaceFrame>, away: boolean}> = [
    {frames: workspaceStackState.frames, away: false},
    {frames: workspaceStackState.parked, away: true},
    {frames: boardYielded, away: true},
  ];
  for (const home of homes) {
    let parent: FlowScope = stackRootScope();
    for (const frame of home.frames) {
      const raw = toRaw(frame);
      present.add(raw);
      let runtime = frameRuntimes.get(raw);
      if (runtime === undefined || runtime.scope.ended !== undefined) {
        // A new frame — a child of the frame below it: an inner frame cannot outlive its host by construction.
        runtime = openFrameRuntime(frame, parent, home.away);
        opened = true;
      } else if (runtime.flow.snapshot.value.context.away !== home.away) {
        runtime.flow.send({type: home.away ? 'AWAY' : 'BACK'});
        runtime.stand = ++standsGiven; // (gone or back: either way the stretch it stood in is over)
        moved = true;
      }
      parent = runtime.scope;
    }
  }
  let changed = false;
  for (const [raw, runtime] of [...frameRuntimes]) {
    if (!present.has(raw)) {
      frameRuntimes.delete(raw);
      changed = true;
      runtime.scope.end({how: 'cancelled', reason: 'the frame left the stack'});
    }
  }
  if (changed || opened || moved) {
    lifetimesEpoch.value++;
  }
  // (After the runtimes: a step pushed above its host waits for the host's zone on its own scope.)
  for (const frame of workspaceStackState.frames) {
    const runtime = frameRuntimes.get(toRaw(frame));
    if (runtime !== undefined && runtime.scope.ended === undefined) {
      awaitZone(runtime);
    }
  }
}

/**
 * THE ZONE'S ARRIVAL IS A DECLARED WAIT (FREEZE ZERO, stage 3 — asked by the command bar's step (c)). A step's frame is
 * pushed the moment the flow owes it and renders nowhere until its host's zone stands (embed rule 4,
 * `workspaceStackAwaitsZone`): «provably transient» — but in a SITTING it is the whole flight of the payout that came
 * with the question, seconds. Nothing counted those seconds: the pad and the bar went quiet over them, and the stall
 * judge (`supervisor/statusWithoutBeat`) could not tell them from a status with nothing behind it. Now a frame of the
 * live stack that does not render waits for its zone ON ITS OWN SCOPE, as a node of the wait graph whose target is a
 * MOTION (what it waits for is the host's flight landing — `flightsInTheAir` names it): met when the zone stands, ended
 * silently when the frame leaves the live stack (popped, parked, set aside for the board — its scope or the condition),
 * SAID at its ceiling — a zone that never came is a frozen screen, and from then on the judge sees it as one.
 */
const ZONE_ARRIVAL_CEILING_MS = 15_000;

function awaitZone(runtime: FrameRuntime): void {
  const frame = runtime.frame;
  if (runtime.zoneWait || workspaceFrameRenders(frame.kind)) {
    return;
  }
  runtime.zoneWait = true;
  const raw = toRaw(frame);
  const live = (): boolean => workspaceStackState.frames.some((f) => toRaw(f) === raw);
  const depth = workspaceFrameIndex(frame.kind);
  const host = depth > 0 ? workspaceStackState.frames[depth - 1].kind : 'none';
  const maxMs = motionCeilingMs(ZONE_ARRIVAL_CEILING_MS);
  const node = beginCeilingWait({
    id: 'stack:zone-arrival', owner: 'consoleWorkspaceStack', what: `the zone of the ${frame.kind} step`, maxMs,
    detail: `host «${host}» · its zone not published yet`,
  });
  void runtime.scope.wait(until(`the zone of the ${frame.kind} step stands — or the step left the live stack`,
    () => !live() || workspaceFrameRenders(frame.kind)), {bound: {ms: maxMs, quiet: 'said by the ceiling line'}}).then((result) => {
    runtime.zoneWait = false;
    if (result.status === 'met' && live()) {
      node.met();
    } else if (result.status === 'bound') {
      node.ceiling();
    } else {
      node.end();
    }
  });
}

/** THE ONE WRITER of a frame's phase: through its machine when it has one (every frame in a home does). */
function writeFramePhase(frame: WorkspaceFrame, phase: WorkspacePhase): void {
  // …AND A FRAME FOLDED BACK TO ITS BROWSE PHASE (the trail, with its callers): the browse layer's B is «close», so «who
  // folded the frame» is the other half of «who popped it».
  if (phase === 'browse' && frame.phase !== 'browse') {
    noteTrail(`phase:${frame.kind} ${frame.phase}→browse`, verbCallers());
  }
  if (phase === 'browse') {
    delete frame.sent; // (its flow is over: the next object laid out has sent nothing yet)
  }
  const runtime = frameRuntimes.get(toRaw(frame));
  if (runtime === undefined || runtime.scope.ended !== undefined) {
    frame.phase = phase;
    return;
  }
  const before = runtime.flow.snapshot.value.context;
  // A MOVE OFF THE FRAME'S PROTOCOL IS SAID (`consoleWorkspaceFrame.FRAME_PROTOCOL`) — and made all the same: the
  // record's one writer never refuses (a mirror that parted from its record is the worse defect).
  if (!frameMoveOnProtocol(before.phase, phase)) {
    console.warn(`[workspace] «${frame.kind}» moved ${before.phase} → ${phase} off the frame's protocol — a move no walk of the product makes`);
  }
  runtime.flow.send({type: 'PHASE', phase});
  const after = runtime.flow.snapshot.value.context;
  if (after.beat !== before.beat) {
    runtime.beatStretch = currentStretch();
    // The press may have been made a line EARLIER in the same stretch (submit, then «executing»): bind it now.
    if (lastTicket !== undefined && lastTicket.stretch === runtime.beatStretch) {
      leaseBeat(runtime, lastTicket.ticket);
    }
  }
  if (frame.phase !== runtime.flow.snapshot.value.context.phase) {
    frame.phase = runtime.flow.snapshot.value.context.phase;
  }
}

/**
 * THE SCOPE OF A FRAME, wherever it stands (live, parked, aside) — open in it whatever must not outlive the frame: a
 * claim, an owed step, a lent zone, a module's flow record (`scope.defer(reset)`). `undefined` = no such frame.
 */
export function workspaceFrameScope(kind: WorkspaceFrameKind): FlowScope<'frame'> | undefined {
  void lifetimesEpoch.value;
  const frame = frameAnywhere(kind);
  const runtime = frame === undefined ? undefined : frameRuntimes.get(toRaw(frame));
  return runtime !== undefined && runtime.scope.ended === undefined ? runtime.scope : undefined;
}

/**
 * WHICH STAND OF A FRAME IS THIS? — every stretch a frame of `kind` spends on the LIVE stack has a number of its own:
 * a push begins one, and so does each return from the park or from the board. 0 while no frame of the kind stands
 * there. REACTIVE.
 *
 * Narrower than the epoch (`workspaceFrameEpoch`), on purpose: a frame parked and restored is the SAME frame with the
 * same records, and yet what was started for its earlier stretch — a flight's own «the hand goes away», half a second
 * later — is not about this one. A verb that runs LATER than it was decided names the stand it was decided for, and
 * is void when that stand is over (issue #252: it took down the hand the player had just brought back).
 *
 * …AND A HOST THAT OUTLIVES ITS LEAVE PUBLISHES ITS ZONE PER STAND. Both doors back (`restoreWorkspaceStack`,
 * `resumeStackFromBoard`) take the zone off the returning frame: its host is about to re-mount. A section that is ONE instance
 * through its leave (the Parliament, the colonies) is not, when the player is quicker than the leave — it watches this number
 * and publishes again, or its hosted step has nowhere to stand and the screen is dead (#498). Guard: `latchedHostZoneGuard.spec`.
 */
export function workspaceFrameStand(kind: WorkspaceFrameKind): number {
  void lifetimesEpoch.value;
  const depth = workspaceFrameIndex(kind);
  const runtime = depth === -1 ? undefined : frameRuntimes.get(toRaw(workspaceStackState.frames[depth]));
  return runtime !== undefined && runtime.scope.ended === undefined ? runtime.stand : 0;
}

/**
 * WHICH STACK STANDS NOW — its frames, each in its stand. Two looks a second apart that read one word saw ONE stack; a stack
 * folded and taken back between them is another (the detector's counts: a hand-over is counted over the stack it belongs to).
 */
export function workspaceStackStand(): string {
  return workspaceStackState.frames.map((frame) => `${frame.kind}#${frameRuntimes.get(toRaw(frame))?.stand ?? 0}`).join('/');
}

/** What a set-aside decided NOW is decided for: the top frame of the live stack, in its stand (`undefined` — none stands). */
export function workspaceSetAsideAsked(): {kind: WorkspaceFrameKind, stand: number} | undefined {
  const top = workspaceStackTop();
  const runtime = top === undefined ? undefined : frameRuntimes.get(toRaw(top));
  return top === undefined || runtime === undefined || runtime.scope.ended !== undefined ? undefined : {kind: top.kind, stand: runtime.stand};
}

/**
 * A SET-ASIDE IS ASKED OF THE TOP FRAME's OWN B, AT THE MOMENT IT WOULD BE MADE — and a beat is never set aside.
 *
 * The commit boundary's law: during a beat in flight (`executing` · `completing`) and on a terminal verdict B is
 * `none` — it absorbs, nothing folds; a completing flow LEAVES by its conclusion. Three doors park the stack for the
 * player with no phase of their own to read — the collapse OWED on flying tokens, replayed when they land
 * (`workspaceController.collapseWorkspace`), B on a hosted hand step and B on a live shell task
 * (`padRouterController.handleSectionBack`) — and a beat they parked was what made the frame machine's
 * `executing.away` / `completing.away` reachable: the beat's lease then rolled an AWAY frame back on a refused press.
 * Each asks HERE: `true` = refused. The verb is the stack's own (`workspaceStackBackVerb` → `backVerbFor`, the one
 * source of what B means) — never a second rule; only `none` refuses. `close` and `back` stay the door's own semantics
 * (a workspace that owns the question minimizes from its browse layer — `backVerbWithOwedPrompt`).
 *
 * A set-aside decided EARLIER names the frame and the stand it was decided for (`asked` — `workspaceSetAsideAsked()`
 * then; the `workspaceFrameStand` rule): a frame that has left that stand meanwhile — concluded, or parked and brought
 * back — voids it. A refusal is said once in the trail, `by` naming the door; the caller drops the press, it never
 * replays it.
 */
export function workspaceSetAsideRefused(by: string, asked?: {kind: WorkspaceFrameKind, stand: number}): boolean {
  const owed = asked !== undefined;
  if (owed && !workspaceStackState.frames.some((frame) => frameRuntimes.get(toRaw(frame))?.stand === asked.stand)) {
    noteTrail(`${by} dropped — «${asked.kind}» left the stand it was asked on`);
    return true;
  }
  const top = workspaceStackTop();
  if (top === undefined || backVerbFor(top.phase) !== 'none') {
    return false;
  }
  noteTrail(`${by} ${owed ? 'dropped' : 'refused'} — «${top.kind}» stands in «${top.phase}» (B is none)`);
  return true;
}

/*
 * ── THE BEAT'S LEASE — a press that did not land puts the frame back ──────────────────────────────────────────────
 *
 * A frame crosses its commit boundary FOR A PRESS: «executing» is written and the answer is sent in one synchronous
 * stretch. If that press never lands — the funnel was busy and refused it, the server refused it, the network lost it,
 * the server never answered — the frame must come back to where it stood, or it absorbs every press over a move that
 * was never made (the rule «a server refusal rolls the frame's phase back» was a line each surface had to remember to
 * write beside its own `resetSubmitting()`; a busy refusal had no line at all — inventory R11).
 *
 * So the binding is made HERE, once, for every door a press can come through (`onSubmitTicket`): a beat entered in the
 * same synchronous stretch as a press is LEASED to that press's ticket. Unlanded → the frame goes back to the phase the
 * beat came from (`context.before` — only a place, never another beat; a frame BORN in a beat has nowhere to go back
 * to and is its owner's to pop). A surface's own rollback runs first (its watcher is queued before the ticket settles)
 * and then this finds nothing to do; where a surface forgot, this is the rollback.
 */
let stretch = 0;
let stretchScheduled = false;
let lastTicket: {ticket: SubmitTicket, stretch: number} | undefined;

/** A token for «the current synchronous stretch» — it changes at the next microtask checkpoint. */
function currentStretch(): number {
  if (!stretchScheduled) {
    stretchScheduled = true;
    void Promise.resolve().then(() => {
      stretch++;
      stretchScheduled = false;
      lastTicket = undefined;
    });
  }
  return stretch;
}

function rollBackBeat(runtime: FrameRuntime, beat: number, why: string): void {
  const context = runtime.flow.snapshot.value.context;
  if (runtime.scope.ended !== undefined || context.beat !== beat || context.phase !== 'executing' || isBeatPhase(context.before)) {
    return;
  }
  console.warn(`[workspace] «${context.kind}» goes back ${context.phase} → ${context.before} — ${why}`);
  writeFramePhase(runtime.frame, context.before);
}

function leaseBeat(runtime: FrameRuntime, ticket: SubmitTicket): void {
  const context = runtime.flow.snapshot.value.context;
  if (context.phase !== 'executing' || context.leased) {
    return;
  }
  const beat = context.beat;
  if (!ticket.accepted) {
    rollBackBeat(runtime, beat, 'its press was refused (the funnel was busy): nothing was sent');
    return;
  }
  runtime.flow.send({type: 'LEASED'});
  void ticket.settled.then((settle) => {
    if (submitDidNotLand(settle.status)) {
      rollBackBeat(runtime, beat, `its answer did not land (${settle.status}${settle.why !== undefined ? `: ${settle.why}` : ''})${staleRefusalSaid(settle)}`);
    }
  });
}

/**
 * «THE QUESTION HAD MOVED ON» IS HONEST ONCE. A `#stale-prompt` refusal is the designed recovery — another seat acted
 * while this page still showed the old question; the page refetches and puts its frame back — and its line is counted,
 * never an event (`shapes.ts` `workspace/beat-rollback`). The SECOND one in a row, with no answer of this page landed
 * between, is not another seat's doing: the page keeps offering a question the server has left (a view that does not
 * refetch, a prompt id that is never refreshed) — an endless honest-looking refusal, and the player cannot move. From
 * the second on the line says so after the reason, and reads as the defect it is (the tier audit of 2026-11-18, row 6).
 */
let staleRefusalsInARow = 0;

function staleRefusalSaid(settle: {status: string, why?: string}): string {
  if (settle.status !== 'refused' || settle.why !== '#stale-prompt') {
    return '';
  }
  staleRefusalsInARow++;
  return staleRefusalsInARow < 2 ? '' :
    ` — refused ${staleRefusalsInARow} times in a row with no answer landed between: the page keeps offering a question the server has left`;
}

onSubmitTicket((ticket) => {
  // (Any answer that LANDS ends the row: the page and the server agree again.)
  void ticket.settled.then((settle) => {
    if (ticket.accepted && !submitDidNotLand(settle.status)) {
      staleRefusalsInARow = 0;
    }
  });
  // (THE PRESS IS THIS FLOW's: whatever the server asks next may be its step — unless the press did not land.)
  if (ticket.accepted) {
    const frames = [...workspaceStackState.frames];
    frames.forEach((frame) => {
      frame.sent = true;
    });
    void ticket.settled.then((settle) => {
      if (submitDidNotLand(settle.status)) {
        frames.forEach((frame) => {
          delete frame.sent;
        });
      }
    });
  }
  const now = currentStretch();
  lastTicket = {ticket, stretch: now};
  for (const runtime of [...frameRuntimes.values()]) {
    if (runtime.beatStretch === now) {
      leaseBeat(runtime, ticket);
    }
  }
});

// ── invariant 2: the anchor reconciler ──────────────────────────────────────

/**
 * Walk the stack from the ROOT outwards and truncate at the first frame whose
 * anchor no longer holds. Returns the surviving depth.
 *
 * OUTWARDS, not inwards, and truncating rather than filtering: a frame's
 * meaning depends on its ancestors (the colonies inside a card play are that
 * card's follow-up), so an inner frame cannot outlive an outer one. Dropping
 * only the dead frame would leave a step hanging under a parent that no longer
 * exists — which is the shape of the bug this module was written for.
 *
 * The same walk serves three jobs that used to be three mechanisms: healing a
 * claim whose flow ended, degrading an embedded step to standalone, and
 * deciding how much of a PERSISTED stack may come back after a reload.
 */
export function reconcileWorkspaceStack(isAnchorLive: (anchor: FrameAnchor) => boolean): number {
  const frames = workspaceStackState.frames;
  for (let depth = 0; depth < frames.length; depth++) {
    if (!isAnchorLive(frames[depth].anchor)) {
      truncateWorkspaceStack(depth, 'anchor-dead');
      return depth;
    }
  }
  return frames.length;
}

/**
 * THE PRESENCE PROBE — the runtime detector for the entire «ownership without
 * presence» class, and the thing that makes a future regression LOUD.
 *
 * Invariant 1 makes the bad state unexpressible *within this module*: a frame
 * implies its host is mounted. But the DOM is downstream of a render, and a
 * surface can still fail to appear for reasons the stack cannot see — a `v-if`
 * inside a scene, a prompt-admission hold, a component that threw. Rather than
 * trust the invariant, this checks it against the only authority that matters:
 * what is actually on screen.
 *
 * Returns the kinds the stack believes are mounted and the DOM does not show.
 * A caller MUST debounce (the shell's detector confirms over consecutive passes
 * — a single frame gap is the legitimate claim-before-slot window of embed rule
 * 4, not a fault) and then truncate at the shallowest offender, because a frame
 * whose surface is gone cannot host the ones above it.
 *
 * `seen` is injected so this stays pure and unit-testable; the caller passes a
 * `document.querySelector`-backed predicate.
 */
export function probeWorkspacePresence(
  seen: (selector: string) => boolean,
): ReadonlyArray<WorkspaceFrameKind> {
  const missing: Array<WorkspaceFrameKind> = [];
  for (const frame of workspaceStackState.frames) {
    if (!seen(WORKSPACE_KINDS[frame.kind].rootSelector)) {
      missing.push(frame.kind);
    }
  }
  return missing;
}

/**
 * The depth that is still genuinely on screen — the shallowest absent frame
 * bounds it. Feeds the detector's truncation: a prompt may degrade from
 * embedded to standalone, but it may never strand.
 */
export function workspacePresentDepth(seen: (selector: string) => boolean): number {
  const frames = workspaceStackState.frames;
  for (let depth = 0; depth < frames.length; depth++) {
    if (!seen(WORKSPACE_KINDS[frames[depth].kind].rootSelector)) {
      return depth;
    }
  }
  return frames.length;
}

// ── persistence ─────────────────────────────────────────────────────────────

/**
 * Bumped whenever the frame shape changes. A stored stack from an older schema
 * is DROPPED, never migrated: the cost of being wrong is putting the player
 * inside a workspace that does not match their game, and a dropped stack simply
 * means the prompt opens its standalone surface — the pre-stack behaviour.
 */
export const WORKSPACE_STACK_SCHEMA = 1;

/**
 * `slot` and `sourceCard` are RUNTIME, not history: both are PUBLISHED BY THE
 * HOST on mount, so a restore that carried them would be asserting a fact about
 * a component that has not rendered yet. They come back as '' and the host
 * fills them, exactly as it does on a first open.
 */
export type SerializedWorkspaceFrame = Omit<WorkspaceFrame, 'slot' | 'sourceCard' | 'nested' | 'loan' | 'asideIn' | 'sent'>;

export type SerializedWorkspaceStack = {
  v: number,
  frames: ReadonlyArray<SerializedWorkspaceFrame>,
  parked: ReadonlyArray<SerializedWorkspaceFrame>,
};

/**
 * The STRUCTURAL half of the stack, ready for storage.
 *
 * Fields are listed explicitly rather than spread, so a new RUNTIME field
 * cannot silently start being persisted — that is how a restored workspace ends
 * up waiting on a beat nobody is going to play. The spec fences this.
 */
function serializeFrame(f: WorkspaceFrame): SerializedWorkspaceFrame {
  return {
    kind: f.kind,
    subject: f.subject,
    stage: f.stage,
    phase: f.phase,
    serves: [...f.serves],
    anchor: f.anchor,
    overlay: f.overlay,
  };
}

export function serializeWorkspaceStack(): SerializedWorkspaceStack {
  // NESTED INSTRUMENT frames are runtime-only (bridge callbacks + suspended
  // module state — pure client memory): a reload lands on the OUTER flow and
  // the instrument's ask re-opens fresh. Serializing one would rehydrate a
  // frame whose entire substance is gone.
  return {
    v: WORKSPACE_STACK_SCHEMA,
    frames: workspaceStackState.frames.filter((f) => !f.nested).map(serializeFrame),
    parked: workspaceStackState.parked.filter((f) => !f.nested).map(serializeFrame),
  };
}

/**
 * Rebuild from storage, keeping only what server truth still justifies.
 *
 * COLD by construction: `slot` starts empty and every phase past the commit
 * boundary is re-seated at `committed` rather than `executing`/`completing`. A
 * beat and a completion are things that were HAPPENING; after a reload nothing
 * is in flight, and a frame parked in a transient phase would swallow input
 * forever (`acceptsInput` is false there) while waiting for a signal whose
 * sender no longer exists.
 *
 * Returns the depth that survived — 0 means nothing came back, which is a
 * legitimate answer and simply restores the pre-stack behaviour.
 */
export function hydrateWorkspaceStack(
  stored: SerializedWorkspaceStack | undefined,
  isAnchorLive: (anchor: FrameAnchor) => boolean,
): number {
  resetWorkspaceStack();
  if (stored === undefined || stored.v !== WORKSPACE_STACK_SCHEMA) {
    return 0;
  }
  // A stack that was PARKED comes back parked: it was set aside on purpose, and
  // a reload is not the player changing their mind about that.
  const cold = stored.parked.length > 0 ? stored.parked : stored.frames;
  for (const frame of cold) {
    workspaceStackState.frames.push({
      kind: frame.kind,
      subject: frame.subject,
      stage: frame.stage,
      phase: isCommitted(frame.phase) ? 'committed' : frame.phase,
      serves: [...frame.serves],
      anchor: frame.anchor,
      overlay: frame.overlay,
      slot: '',
      sourceCard: '',
      nested: false,
    });
  }
  syncFrameLifetimes();
  const depth = reconcileWorkspaceStack(isAnchorLive);
  if (depth > 0 && stored.parked.length > 0) {
    collapseWorkspaceStack();
  }
  return depth;
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// The stack can never outlive the shell: an orphaned frame suppresses the standalone band, so the next prompt would
// be presented NOWHERE.
sessionState('workspace-stack', resetWorkspaceStack, 190);
