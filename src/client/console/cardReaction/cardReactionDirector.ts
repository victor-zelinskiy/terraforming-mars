/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE CARD-REACTION DIRECTOR — «СРАБАТЫВАНИЕ КАРТЫ — ОДИН ФРЕЙМВОРК» (Turmoil
 * Redux TR80 Hartlan Heating, 2026-10-26; iteration 3 «МЕСТО · ТЕМП ·
 * НЕПРЕРЫВНОСТЬ», the owner's field report of 2026-10-27; contract
 * `docs/claude/console/card-reaction.md`). The server's record
 * (`GameModel.cardReactions`) says WHICH card's printed effect fired and WHAT
 * it paid; this module turns the fresh records of a response into ONE scene,
 * in two shapes:
 *
 *  ATTACHED  — a host already HOLDS the reaction's rows on the rail (the play
 *              scene's rail half, the action commit's — their «table's
 *              answer», promised by the forecast and verified against the two
 *              views): the host asks for an ANSWER FLIGHT and gets one whose
 *              tokens are born on the REACTOR — risen at `prepare`, IN ITS
 *              PLACE when its face stands on screen, else at THE STAGE —
 *              instead of on the cause (the played card's tag, the composer's
 *              chip — those are MARKED, the owner's decision 2). The rail
 *              module keeps its holds, its order and its release; this module
 *              keeps the faces.
 *  STANDALONE — nobody holds the rows (a standard project's city waking
 *              Tharsis, a reaction with no host scene): the seeder holds the
 *              viewer's own rows in the apply block and plays the chain itself
 *              after the board's own story — rise → read → birth on the effect
 *              row → fly → tick on touchdown → settle → recede, group after
 *              group, each step started by the PREVIOUS step's event (its last
 *              birth, its slot's recede) under the wall-clock ceiling
 *              (`planReactionChain`).
 *
 * The laws of iteration 3:
 *  - ONE PLACE. A reactor whose face is on screen (`reactorPlaces`) lifts
 *    THAT face — never a second instance; every other reactor rises at the
 *    centre of the central opening (`reactionStageSlots`), in a workspace's
 *    band too, a rival's at the same stage with its seat's caption.
 *  - TWO TEMPI. One or two reactors play CALM (≈ 2.2 s a card: the lift, a
 *    READ beat with the effect row lit, the births, the touchdowns, a settle,
 *    the recede); from three the chain is QUICK and overlaps.
 *  - A HURRY IS A PACE, NEVER A CUT. A press or a navigation while the chain
 *    plays makes what is left play at `REACTION_HURRY_PACE` — every face
 *    still rises, every token still flies; a SECOND hurry completes at once.
 *  - A RISE STARTS ON A PAINTED FACE. The faces are WARMED at the seed and
 *    the tweens begin on a painted frame; the chain is sequenced by EVENTS,
 *    never by absolute times — a slow device stretches it, it never swallows
 *    a rise.
 *
 * Honesties: the amounts are the SERVER's (never a counter's delta read
 * back); an impact the scene cannot fly is named `elsewhere` and ticks; a
 * face that cannot be painted degrades THAT group by name; every hold is
 * bounded (the registry's ceiling) and NOTIFICATION-ONLY — a reaction never
 * holds a question; reduced motion holds nothing and flies nothing.
 */
import {CardName} from '@/common/cards/CardName';
import {Color} from '@/common/Color';
import {displayNameForColor} from '@/client/components/marsbot/marsBotDisplay';
import {CardModel} from '@/common/models/CardModel';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardReactionRecord} from '@/common/models/CardReactionModel';
import {DEFAULT_MAX_HOLD_MS, activeAnimationHoldLabels, blockingHoldsPlaying, holdHeldForPlayerNow, playerCanAnswerNow, registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {MOTION_SCALE_MAX, motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {noteSittingView, sittingAwaitsPlayer, sittingStillOwesBeats, sittingWalkProgress} from '@/client/console/parliament/sittingWalkOwed';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {conUiScale, consoleLayoutState} from '@/client/console/consoleLayoutProfile';
import {cssLengthPx} from '@/client/console/cssUnits';
import {preloadPremiumCardArt} from '@/client/cards/cardArt';
import {markReactionTold, registerReactionScenePlays} from '@/client/console/cardReaction/reactionToldOnStage';
import {cardReactionScopeState, rivalReactionShown} from '@/client/console/cardReaction/cardReactionScope';
import {firstVisibleEnd} from '@/client/console/resourceTransfer/transferEndVisible';
import {acceptSeatIntake, foldSeatIntake, openSeatIntake, seatIntakeEnd} from '@/client/console/statusIntake';
import {CardResource} from '@/common/CardResource';
import {
  RATING_RAIL_KEY, ResourceTransferSpec, TOUCHDOWN_TICK_GAP_MS, TRANSFER_ARC_MS, TRANSFER_POP_MS, TransferEndLike, cardResourceKey, railRowKey,
} from '@/client/console/resourceTransfer/resourceTransferModel';
import {
  beginPanelRewardHold, heldCardResource, heldProduction, heldStock, noteTransferTrail, oweSurfaceTokens, registerRewardHoldKeeper, releasePanelRewardHold,
  playersOwnScreen, settleSurfaceDebt, takeDeclaredAnswers, transferHomePainted,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {RailAnswerFlight} from '@/client/console/resourceTransfer/railReward';
import {waitRewardPayoutQuiet} from '@/client/console/rewardPayoutQuiet';
import {beginCeilingWait, CeilingWait, endedByBudget} from '@/client/console/waitGraph/ceilingWait';
import {flowClock} from '@/client/console/kernel/flowClock';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {declareStory} from '@/client/console/story/storyBook';
import {FlightStage, runToldTransfers} from '@/client/console/resourceTransfer/toldTransfers';
import {netEnded} from '@/client/diagnostics/netEnded';
import {ReactionRun, RunBody, reactionRuns} from '@/client/console/cardReaction/reactionRun';
import {boardSceneMemberBusy, boardSceneOwedBusy} from '@/client/console/boardSceneMembers';
import {boardOutOfViewForStory, boardStoryHeldByPlayer} from '@/client/console/boardBeatPark';
import {scaleStepRatingBusy, scaleStepRatingStageCovered} from '@/client/console/scaleStepReward/scaleStepRatingBeat';
import {SCALE_STEP_STAGE_DUE_MS} from '@/client/console/scaleStepReward/scaleStepRewardModel';
import {STORY_TELLING_GRACE_MS} from '@/client/console/presentationLedger';
import {hydroCeremonyOwed, hydroFlowState} from '@/client/console/hydroFlow/consoleHydroFlow';
import {hydroTraversalPaused, hydroTraversalPending, isHydroMarkerActive} from '@/client/console/hydroMarker/consoleHydroMarker';
import {RectLike} from '@/client/console/cardIntake/intakeAssemblyPlan';
import {
  CardReactionGroup, HydroStoryTurn, REACTION_HURRY_PACE, REACTION_RIVAL_SCALE, ReactionTempo, freshCardReactions, groupCardReactions, hydroStoryStep,
  planReactionChain, ratingTouchdownStep, reactionAnswerGroups, splitReactionShare,
  reactionRisers, reactionImpactSpec, reactionStageSlots, reactionTempo, reactionTokensOf, reducedReactionTempo,
} from '@/client/console/cardReaction/cardReactionModel';
import {
  ReactorCaption, ReactorFace, cardReactionStageMounted, cardReactionStageRect, cardReactionState, dropWarmFacesOf, dropWarmReactors, killReactorTweens, markReactionRow,
  nextPaintedFrame, paceReactorTweens, reactorEl, recedeReactor, riseReactor, seatReactor, unseatAllReactors, unseatReactor, warmReactorFaces,
} from '@/client/console/cardReaction/cardReactionStage';
import {ReactorEmergence, describeReactorPlaces, findReactorPlace, reactorPlaceArriving, settleInPlace} from '@/client/console/cardReaction/reactorPlaces';
import {facePrints, resolveEffectIconEnds} from '@/client/console/cardReaction/effectIconEnds';
import {ReactionCausePlate, causePlateOf} from '@/client/console/cardReaction/reactionCausePlate';
import {buildCardReactionSummaryNotification} from '@/client/console/cardReaction/cardReactionSummary';
import {pushTransient} from '@/client/components/notifications/notificationState';
import {liveStageRightPx} from '@/client/console/composables/useWorkspaceBandGeometry';
import {
  CARD_FACE_HOOKS, checkReactionIdentity, clearDeclaredReactors, declaredReactors, hookCardOf, noteReactionLetGo, noteReactorRising, noteReactorSettled,
  noteReactorSettling, SETTLING_LIFT,
} from '@/client/console/cardReaction/reactionIdentity';

export type {ReactorEmergence} from '@/client/console/cardReaction/reactorPlaces';

/**
 * THE STORIES OF A REACTION (FREEZE ZERO, stage 8): «a card answers» is the most told story of the game, and until
 * 2026-12-25 its own «not shown as recorded» was compiled out of every build that ships. The tokens this stage flies
 * itself are one story a reactor; a flight ATTACHED to a host is the host's to tell — what is this stage's there is the
 * reactor coming forward.
 */
const REACTION_TOKEN_STORY = declareStory('token:card-reaction', {
  says: 'a card answers: its tokens leave its printed effect for the rail, a card or a seat',
  witness: 'touchdown',
  measured: true,
});
const REACTOR_RISE_STORY = declareStory('card:reactor-rise', {
  says: 'the card that answers comes forward, in its place or at the stage',
  witness: 'edge',
  measured: true,
});

/** The rail rows the seeder measures: the six resources' stock and production, and the rating. */
const RAIL_RESOURCES = ['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat'];

/**
 * THE ROWS HELD RIGHT NOW, by `railRowKey` (a card resource by its kind — the satellite's cell) — the transport
 * snapshots it before the hosts seed, so the seeder can tell a row a host holds from a row nobody does.
 */
export function snapshotRailHolds(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const resource of RAIL_RESOURCES) {
    out[railRowKey({channel: 'stock', resource})] = heldStock(resource);
    out[railRowKey({channel: 'production', resource})] = heldProduction(resource);
  }
  out[railRowKey({channel: 'stock', resource: RATING_RAIL_KEY})] = heldStock(RATING_RAIL_KEY);
  for (const kind of Object.values(CardResource)) {
    const resource = cardResourceKey(kind);
    out[railRowKey({channel: 'card-resource', resource})] = heldCardResource(resource);
  }
  return out;
}

type Attached = {
  group: CardReactionGroup;
  /**
   * THE ANSWER it belongs to — the apply block that attached it (`openReactionSeedBlock`). A group lives ONE answer: a
   * host's flight takes only its own block's groups (`ReactionAnswerOptions.block`), and a group nobody claimed whose
   * rows nobody holds any more is let go, by name, at the next answer (`reaction:expired`) — never risen beside a
   * later press's reactor (P82 · H1, the owner's «рядом поднимаются ЛЕВЫЕ карты»).
   */
  block: number;
  /** The rows of the group a host holds (its answer) — the join key for the host's flight. */
  rows: Set<string>;
  claimed: boolean;
  /**
   * RESERVED for ONE host (TR78 — «ОТВЕТ СТОЛА»): a group the answer stage will play itself, or one the player's own
   * scene has already told. An unfiltered claim (the play scene's — «every attached group») skips it; only a flight
   * asking with the same reservation takes it. Set at the seed from `reserveCardReaction`.
   */
  reserved?: string;
};

/** The reservations the hosts stated BEFORE the seed, by the record's `seq` (bounded like the claimed set). */
const reservations = new Map<number, string>();

/**
 * A host that will play a record's reaction ITSELF — or whose scene has already told it — reserves the record by `seq`
 * before the seeder runs (its own seed is earlier in the apply block): the attached group is then skipped by every
 * unfiltered claim and taken only by a flight asking with the same `reserved` name.
 */
export function reserveCardReaction(seq: number, host: string): void {
  reservations.set(seq, host);
  if (reservations.size > 64) {
    const keep = [...reservations.entries()].slice(-32);
    reservations.clear();
    keep.forEach(([k, v]) => reservations.set(k, v));
  }
}

type Standalone = {
  group: CardReactionGroup;
  /** The group's rail specs nobody else held — held here, released on the touchdowns. */
  held: Array<ResourceTransferSpec>;
};

/** A reactor on stage: how it came forward and the face its tokens are born on. */
type Risen = {
  group: CardReactionGroup;
  key: string;
  face: HTMLElement | undefined;
  via: 'place' | 'seat' | 'none';
  seat?: RectLike;
  emergence?: ReactorEmergence;
};

const claimedSeqs = new Set<number>();
let attached: Array<Attached> = [];
/** Every reactor brought forward and not yet let go — a cut settles the ones lifted IN THEIR PLACE (never left raised). */
const liveRisen = new Map<string, Risen>();
/**
 * THE SEATS A RISE HAS TAKEN AND NOT YET REGISTERED — its seat and its rise are awaited before `liveRisen` holds it, and
 * the free-slot reading counted only the registered ones: two groups that lost their place (a party has no face — CI's
 * browser on `9db45debcb`, game 565, issue #190: «stacked-faces: Greens+Greens … overlap 100 %») took the same last free
 * slot in the same beat. A seat is claimed in the very call that picks it.
 */
const seatsClaimed = new Set<RectLike>();
/**
 * Host flights (ATTACHED) whose faces stand right now — the stage is theirs; the chain and the rivals wait (P82 · H5/H7).
 * Kept BY RUN, never as a count: a counter written by hand was zeroed by the cut, raised by the next flight — and
 * lowered again by the cut flight's own ending, which its host still called after the cut; the chain then rose into
 * the slots the next flight's faces stood in. A run takes out only ITSELF, and the cut empties the set.
 */
const flightsOnStage = new Set<ReactionRun>();

/** The apply block's number — opened by the transport at the top of `seedRewardHolds`, before any host seeds. */
let seedBlock = 0;
/** A block is OPEN from `openReactionSeedBlock` to the seeder's own run — a host declaring inside it belongs to it. */
let seedBlockOpen = false;

/** The transport opens an apply block (before any host seeds its rewards). Returns its number. */
export function openReactionSeedBlock(): number {
  seedBlock++;
  seedBlockOpen = true;
  return seedBlock;
}

/**
 * THE BLOCK A HOST'S DECLARATION BELONGS TO — asked by a host beside its `declareHeldAnswers` and handed back to
 * `cardReactionAnswerFlight({block})`: inside an open apply block it is that block; a declaration made outside one
 * (`App.update`'s seed) is taken by the NEXT block's seeder, so it is that one.
 */
export function reactionDeclarationBlock(): number {
  return seedBlockOpen ? seedBlock : seedBlock + 1;
}
const standaloneQueue: Array<Standalone> = [];
/** The batch the chain is playing right now — its `held` rows are exactly what has not touched down yet. */
let running: Array<Standalone> = [];

/**
 * A RIVAL's reactor (the record's owner is another seat — PL-1057): nothing of the viewer's is held; after the viewer's
 * own chain it rises at the same stage, a step smaller, under a caption naming its seat (the owner, 2026-10-27 — one
 * place for everyone), and its tokens are born on its effect row and land on the chip's INTAKE plaque (the owner's M1
 * — `statusIntake`), each ticking the plaque's number.
 */
type Rival = {group: CardReactionGroup; owner: Color; specs: Array<ResourceTransferSpec>};
const rivalQueue: Array<Rival> = [];

/** A record the SITTING caused — its root is the political phase (#260): it is told after the sitting's walk. */
function sittingCaused(entry: {group: CardReactionGroup}): boolean {
  return entry.group.record.root?.category === 'political-phase';
}

/** Every queued record, the viewer's and the rivals'. */
function queuedEntries(): Array<{group: CardReactionGroup}> {
  return [...standaloneQueue, ...rivalQueue];
}

/**
 * THE VIEW THE FACES ARE READ OFF — the last one applied (every seed of an applied view brings it, a reaction in it or not) or
 * delivered by a staged turn: the viewer's reactor off the viewer's tableau, a rival's off ITS seat's, its caption off its
 * seat's name. ONE source, never a caller's: of a dozen hosts one handed its view over, and every other face rose with no
 * model — a «0» on a card with four diseases (the census of the lost network, 2026-12-27).
 */
let lastView: PlayerViewModel | undefined;
/** The seat this screen shows (every seed's view) — the scope's «does it reach me» is asked of it. */
let viewerSeat: Color | undefined;
/**
 * The standalone chain plays after every BLOCKING scene (a landing, a sitting's tail) — bounded; then it plays anyway. The
 * budget runs from the last CHANGE of what plays (#260): a succession of different scenes is progress, never a stall.
 */
const BLOCKING_QUIET_MAX_MS = 12000;
/** …and the hard bound over a succession that never ends. */
const BLOCKING_QUIET_HARD_MS = 40000;
/** How many runs in a row the sitting's run may yield to a record it did not cause, with nothing played between (#260). */
const SITTING_YIELDS_MAX = 3;
/**
 * The sitting's beats are each bounded by their own ceiling — a longer wait on them than the generic one is safe: the
 * budget from the walk's last step (the longest stage's own ceiling — the receipt's, 24 s — with room), and the hard bound
 * of the chain's own time over the whole sitting.
 */
const SITTING_STEP_MAX_MS = 30000;
const SITTING_QUIET_MAX_MS = 90000;
/** …and after a DECISION standing at the centre (a drawn card to take, a deck pick) — a reactor never covers a card the player is choosing; bounded. */
const DECISION_WAIT_MAX_MS = 6000;
/**
 * How long a reactor waits for its own face being dealt in before it rises at the stage instead (PL-1098) — from the
 * last moment that arrival was LIVE (a deal still carrying the face in, an entrance still running), never from the
 * question (FLAKE ZERO Ф4); the ceiling bounds an arrival that never ends.
 */
const PLACE_ARRIVAL_WAIT_MS = 2400;
const PLACE_ARRIVAL_CEILING_MS = 8000;
/** How often a reaction with nowhere to land yet looks for its place (`waitPlaceToLand`) — it may stand for as long as the player reads. */
const PLACE_LOOK_MS = 200;
const DECISION_SURFACES = '.con-reveal, .con-deckpick';
/** A handheld's opening holds two slots; every other profile up to the model's cap. */
const HANDHELD_MAX_SLOTS = 2;
/**
 * THE CHAIN'S RUNS — A CUT RUN NEVER ACTS AGAIN (`reactionRun.ts`; FREEZE ZERO · B2, the box's game 3025): the standalone
 * chain's play and every host flight's faces are runs of the flow tree, and every function of the chain is a BODY its
 * run drives (`function*`, first parameter the run): it waits only by `yield* run.step(…)` / `run.later(…)` /
 * `run.all(…)` / another body, and is resumed by the run in the very turn the run is asked — a cut at any microtask
 * leaves it where it stood; a callback it hands out is `run.hook(…)` (or a named release). The cut ends them all. A run
 * whose game screen left under it brings the director to rest (its abort).
 */
const chainRuns = reactionRuns({orphaned: () => abortCardReactions()});
let faceSeq = 0;
/** THE HURRY: a press / a navigation while the chain plays. Reset when the chain goes idle. */
let hurried = false;
let hurriedEpoch = -1;
/** How a cut made by the PLAYER ends its reason: the second press over a risen face (`hurryCardReactions`). */
const SKIPPED = ':again';
let hurriedAt = 0;
/** The cut generation a press was last IGNORED in (nothing on stage) — the trail names it once per chain. */
let hurryIgnoredEpoch = -1;
/** When the player last PRESSED (a navigation within the gesture window rides that press; any other is the product's). */
let lastPlayerPressAt = Number.NEGATIVE_INFINITY;
/** One gesture, one hurry: a press that opens a sheet is a press AND a navigation — within this window the second call is the same gesture. */
const HURRY_REPEAT_WINDOW_MS = 700;

/**
 * THE TABLE'S ANSWER IS BEING TOLD — the prompt admission's `table-answer` (the owner, 2026-11-01: «модалка от промта
 * исчезает на время анимации срабатывания эффекта и опять появляется»). A decision asked in the same response as a
 * card's reaction comes to the screen AFTER the reaction, once — never in the frame the cause's scene let go and the
 * reaction had not risen yet (Neptunian Power Consultants' question stood 650 ms, then the Greens' token flight took it
 * down). True while the chain is on stage, and while it WAITS for the same scenes a decision waits for (the cause's
 * landing and payout, a blocking scene); false while it waits on something long of its OWN (a sitting's beats, the
 * rating's story, a decision standing, an attached host) — a decision never waits on a story that waits elsewhere.
 * Reactive (the phase and `waitingOnOther` are the state's), so the admission reads it in a computed.
 */
export function cardReactionTellsTableAnswer(): boolean {
  const phase = cardReactionState.phase;
  return phase === 'rising' || phase === 'paying' || phase === 'receding' ||
    (phase === 'waiting' && !cardReactionState.waitingOnOther);
}

export function cardReactionPending(): boolean {
  return cardReactionState.phase !== 'idle' || standaloneQueue.length > 0 || rivalQueue.length > 0;
}

/** A rival's record is pending (its rise at the stage is owed). */
export function rivalReactionPending(): boolean {
  return rivalQueue.length > 0;
}

/** The chain plays hurried right now (a probe's read). */
export function cardReactionHurried(): boolean {
  return hurried;
}

/** The gains a RIVAL's reactor paid that seat — the impacts addressed to the record's owner, as transfer specs. */
export function rivalSpecsOf(group: CardReactionGroup): Array<ResourceTransferSpec> {
  const out: Array<ResourceTransferSpec> = [];
  for (const impact of group.elsewhere) {
    if (impact.to !== group.record.owner || (impact.kind !== 'stock' && impact.kind !== 'production' && impact.kind !== 'tr')) {
      continue;
    }
    const spec = reactionImpactSpec(impact);
    if (spec !== undefined && spec.direction !== 'loss') {
      out.push(spec);
    }
  }
  return out;
}

/**
 * THE CEILING OF THE CHAIN's OWN HOLD stands ABOVE the chain's own bounded waits — the registry's law for every flow
 * (`DEFAULT_MAX_HOLD_MS`: «above every per-flow safety timer»), which this hold did not keep: it took the default 35 s,
 * while the waits it stands through are each bounded and together far longer — the board's scenes, the blocking
 * scenes, a sitting's walk (its own time, from its last step — #260), the rating's own story on a stage the player keeps covered (its due, 32 s, and the
 * touchdown after it), the Hydronetwork's story, the decision at the centre, an attached host. A chain that waited
 * honestly was ended by its own hold's ceiling, as «a leaked hold?», and its `expire` ABORTED it — the table's answer
 * never told (the whole suite on CI, 2026-11-22: `animation-hold/ceiling/card-reaction` under a green
 * `console-atmospheric-enhancers` E — `phase: waiting`, the Greens, WG Project's prelude pick covering the rating's
 * stage). The sum of the waits' bounds, and the default above it for the chain's own play.
 */
// (#260: the generic blocking wait stands to its HARD bound now, and the blocking and sitting waits are `motionCeilingMs` —
// longer on a slower setting — so the sum is taken at the largest motion scale the page accepts, a URL's included.)
const CARD_REACTION_HOLD_MAX_MS = Math.ceil((3 * BLOCKING_QUIET_MAX_MS + BLOCKING_QUIET_HARD_MS + SITTING_QUIET_MAX_MS + SCALE_STEP_STAGE_DUE_MS +
  BLOCKING_QUIET_MAX_MS + DECISION_WAIT_MAX_MS) * MOTION_SCALE_MAX) + DEFAULT_MAX_HOLD_MS;

/** The chain waits on the PLAYER (their screen over the stage, their decision) — the reason, or `undefined`. */
function cardReactionWaitsOnPlayer(): string | undefined {
  return cardReactionState.phase === 'waiting' && cardReactionState.waitingOnPlayer !== '' ? cardReactionState.waitingOnPlayer : undefined;
}

// (…and a chain that waits on the PLAYER holds no feed: nothing of it plays until they move, and the toasts do not wait
// for a stage the player has not gone back to — the law of the score's shares and the scales' rating, `scaleStepRatingBeat`.)
// …AND A CHAIN THAT WAITS FOR ITS PLACE HOLDS NOBODY. The satellite its tokens land on stands under a workspace, that workspace
// leaves once its next question is answered, and the question's plate rises only over a page with no animation standing: with
// the hold up the two waited for each other to the place's twelve seconds — a dead screen over an action's follow-up question
// (CI's autopilot, the bottle's game 300018, 2026-12-25). Nothing plays while it waits, so there is nothing to wait out.
registerAnimationHoldSupplier('card-reaction', () => cardReactionState.phase !== 'idle' && !cardReactionState.waitsForPlace && cardReactionWaitsOnPlayer() === undefined, {
  scope: 'notification-only',
  maxHoldMs: CARD_REACTION_HOLD_MAX_MS,
  // WHO OWNS THE WAIT (stage 1's law): while the chain waits on the PLAYER, the hold is theirs — said in the present
  // tense, so a net that would call a long hold «leaked» (the feed's starvation, this ceiling) reads the reason.
  heldForPlayer: cardReactionWaitsOnPlayer,
  // ONE hold over the whole chain: what it waits out, then the rise, the payouts, the recede — each in its own bound.
  step: () => [cardReactionState.phase, cardReactionState.waitsOut, cardReactionState.waitingOnOther, cardReactionState.waitsForBoard,
    cardReactionState.waitingOnPlayer, cardReactionState.chain?.landed ?? 0, cardReactionState.chain?.cards.length ?? 0, cardReactionState.runs].join('|'),
  diagnose: () => ({phase: cardReactionState.phase, chain: cardReactionState.chain, hurried, faces: cardReactionState.faces.map((f) => f.name)}),
  expire: () => abortCardReactions(),
});

// The chain's rows survive a foreign scene's belt-and-braces clear (a tile scene's «safety» at its end — the first
// field run ticked Tharsis Republic's 3 M€ a beat before its tokens were born): released only by their touchdowns,
// a second hurry, or the registry's ceiling above.
registerRewardHoldKeeper(() => [...running, ...standaloneQueue].flatMap((entry) => entry.held));

// The feed's order-independent half (PL-1090): the server's ring tells a reaction only while THIS client can play it —
// and, for a seat named, only while the scope plays THAT seat's reactor (a rival's reactor the «only me» scope skips
// keeps its feed card: never told by a scene that did not play).
registerReactionScenePlays((owner) => cardReactionStageMounted() && !consoleReducedMotionActive() &&
  (owner === undefined || owner === viewerSeat || cardReactionScopeState.scope === 'all'));

/** The viewer's own LIVE model of a card (the capsule's count) — the pristine print when the tableau does not hold it. */
function liveModelOf(view: PlayerViewModel | undefined, card: CardName): CardModel | undefined {
  return view?.thisPlayer?.tableau.find((c) => c.name === card);
}

/** The takers that make `amount` up EXACTLY — the fewest records past over, the first in line kept first; none — undefined. (Pure.) */
export function exactShare<T extends {amount: number}>(takers: ReadonlyArray<T>, amount: number): ReadonlyArray<T> | undefined {
  // (A row is answered by a handful of cards; past a dozen the line's own order is as good a guess.)
  if (takers.length === 0 || takers.length > 12) {
    return undefined;
  }
  let best: ReadonlyArray<T> | undefined;
  for (let mask = 1; mask < 1 << takers.length; mask++) {
    const share = takers.filter((_, i) => (mask & (1 << i)) !== 0);
    if (share.reduce((sum, taker) => sum + taker.amount, 0) === amount && (best === undefined || share.length > best.length)) {
      best = share;
    }
  }
  return best;
}

// ── SEED (the apply block) ─────────────────────────────────────────────────

/**
 * Called from the transport's apply block AFTER every host seeded its own rewards: the fresh records are claimed once
 * (by `seq`); a group whose rows a host holds is ATTACHED (the host's flight will ask for it); a group with rows nobody
 * holds is held here and queued for the STANDALONE chain. The faces are WARMED here (the layer mounts them hidden at
 * the stage's size, the art decoded) so a rise starts on a laid-out face. Reduced motion claims the records and holds
 * nothing.
 */
export function seedCardReactionHolds(
  before: PlayerViewModel | undefined, after: PlayerViewModel | undefined, heldBefore: Record<string, number>,
  opts?: {only?: (record: CardReactionRecord) => boolean, buffered?: boolean},
): void {
  // The answers the hosts PROMISED in this block — taken every block, so a declaration never outlives its response.
  const declared = takeDeclaredAnswers();
  const block = seedBlockOpen ? seedBlock : ++seedBlock;
  seedBlockOpen = false;
  if (after === undefined) {
    return;
  }
  // (The sitting's walk is judged against the APPLIED view — #260, `parliament/sittingWalkOwed.ts`. A BUFFERED seed is a staged
  // turn's delivery: its `after` is not on screen yet. A partial seed of an applied view — the poll's, the socket's — notes it.)
  if (opts?.buffered !== true) {
    noteSittingView(after);
    lastView = after;
  }
  const viewer = after.thisPlayer?.color;
  viewerSeat = viewer;
  const sameSeat = before !== undefined && before.thisPlayer?.color === viewer;
  // A PARTIAL seed (a staged MarsBot turn's delivery — `opts.only` its own records) claims only what it names: the rest
  // stays fresh for the run's full commit.
  const fresh = freshCardReactions(before?.game?.cardReactions, after.game?.cardReactions, sameSeat)
    .filter((r) => !claimedSeqs.has(r.seq) && (opts?.only === undefined || opts.only(r)));
  if (fresh.length === 0) {
    return;
  }
  // A NEW ANSWER: what an earlier answer attached and nobody claimed — and nobody holds any more — is let go now.
  expireAttached(block, heldBefore);
  fresh.forEach((r) => claimedSeqs.add(r.seq));
  if (claimedSeqs.size > 128) {
    const keep = [...claimedSeqs].slice(-64);
    claimedSeqs.clear();
    keep.forEach((s) => claimedSeqs.add(s));
  }
  lastView = after;
  const all = groupCardReactions(fresh, viewer);
  // A group whose whole impact is a REFUSED unit (P57's skipped rating — `skips`) still rises: nothing flies, the card
  // is seen answering and its printed struck icon is marked.
  const groups = all.filter((g) => g.own && (g.rail.length > 0 || g.cards.length > 0 || g.skips.length > 0));
  // THE SCOPE (the players' report, 2026-11-07): by default a rival's reactor rises only when its record reaches the
  // viewer — one paying only its own seat ticks with the view and keeps its feed card (`cardReactionScope.ts`).
  const rivals: Array<Rival> = all.filter((g) => !g.own && g.record.owner !== viewer && rivalReactionShown(g.record, viewer))
    .map((g) => ({group: g, owner: g.record.owner, specs: rivalSpecsOf(g)}))
    .filter((r) => r.specs.length > 0);
  if ((groups.length === 0 && rivals.length === 0) || consoleReducedMotionActive() || typeof document === 'undefined') {
    return;
  }
  // TOLD BY THE SCENE (iteration 4): every OWN reaction this block admits is marked for the feed NOW — a standalone
  // group plays through the chain, an attached one through the host that DECLARED its rows (a declaration is the
  // host's word that it presents that payout itself); the feed, which ingests this response after the apply block
  // (and holds a chain the applied view still lists as open — PL-1090), builds no «Сработал эффект» card for it. A
  // rival's reaction keeps its card: that card is about the rival's move, not the reactor. No layer, no face: not told.
  if (cardReactionStageMounted()) {
    groups.forEach((g) => markReactionTold(g.record));
  }
  const heldNow = snapshotRailHolds();
  // What a host holds OF THE REACTIONS in this block, per row. A rail row counts only what a host DECLARED as a
  // promised answer (`declareHeldAnswers` — the rail module's verified reactions, the hero's PL-035 answers): a host's
  // OWN promise on the same row (a standard project's production step beside Tharsis Republic's, the first field
  // run) is never the reaction's share — attributed to it, the share ticked unseen under the host's release. A
  // holder's cell keeps the raw-hold attribution: the hero's card half and the board's cell scene hold AND fly those
  // themselves (the cell scene from the CELL — named in the contract as not migrated).
  const hostHeld: Record<string, number> = {};
  // …and what a host declared IN A REACTOR's NAME is that reactor's alone, whoever stands first in line for the row.
  const namedHeld = new Map<string, number>();
  const named = (reactor: string, row: string): string => `${reactor} ${row}`;
  for (const spec of declared) {
    const row = railRowKey(spec);
    if (spec.answerOf !== undefined) {
      namedHeld.set(named(spec.answerOf, row), (namedHeld.get(named(spec.answerOf, row)) ?? 0) + spec.amount);
      continue;
    }
    hostHeld[row] = Math.max(0, (hostHeld[row] ?? 0) + (spec.direction === 'loss' ? -spec.amount : spec.amount));
  }
  for (const row of Object.keys(heldNow)) {
    if (row.startsWith('card-resource:')) {
      // …never LESS than a host's declaration on the same row: a scene that told the answer with the commit held (the
      // live pick's receive — TR78) declares the row and holds nothing, and used to be zeroed here into a second chain.
      const inNames = [...namedHeld].reduce((sum, [key, n]) => key.endsWith(` ${row}`) ? sum + n : sum, 0);
      hostHeld[row] = Math.max(hostHeld[row] ?? 0, heldNow[row] - (heldBefore[row] ?? 0) - inNames);
    }
  }
  // WHOSE SHARE A DECLARATION WITH NO NAME IS: the records whose sums make it up exactly, where there are such — never simply the
  // first in line (a row two answers paid went to the wrong one, and the other was held twice).
  const shares = new Map<string, ReadonlySet<CardReactionGroup>>();
  for (const [row, amount] of Object.entries(hostHeld)) {
    const takers = groups.map((group) => ({group, amount: [...group.rail, ...group.cards]
      .filter((spec) => railRowKey(spec) === row && spec.direction !== 'loss' && namedHeld.get(named(group.card, row)) === undefined)
      .reduce((sum, spec) => sum + spec.amount, 0)})).filter((taker) => taker.amount > 0);
    const exact = amount > 0 ? exactShare(takers, amount) : undefined;
    if (exact !== undefined) {
      shares.set(row, new Set(exact.map((taker) => taker.group)));
    }
  }
  let queued = false;
  for (const group of groups) {
    const rows = new Set<string>();
    const own: Array<ResourceTransferSpec> = [];
    // The rail rows AND the holders' cells (a card resource the reactor pays onto a card — its satellite cell / capsule).
    for (const spec of [...group.rail, ...group.cards]) {
      const row = railRowKey(spec);
      const signed = spec.direction === 'loss' ? -spec.amount : spec.amount;
      const inName = namedHeld.get(named(group.card, row)) ?? 0;
      if (signed > 0 && inName >= signed) {
        namedHeld.set(named(group.card, row), inName - signed);
        rows.add(row);
      } else if (signed > 0 && (hostHeld[row] ?? 0) >= signed && shares.get(row)?.has(group) !== false) {
        hostHeld[row] -= signed;
        rows.add(row);
      } else if (signed > 0) {
        own.push(spec);
      }
      // A LOSS a reaction took is the counter's own departure — not flown from here (it ticked with the commit).
    }
    if (rows.size > 0) {
      const reserved = reservations.get(group.record.seq);
      attached.push({group, rows, claimed: false, block, ...(reserved === undefined ? {} : {reserved})});
    }
    if (own.length > 0) {
      beginPanelRewardHold(own);
      standaloneQueue.push({group, held: own});
      queued = true;
    } else if (group.skips.length > 0 && rows.size === 0) {
      // A SKIP alone: nothing to hold (nothing lands), the rise and the mark only.
      standaloneQueue.push({group, held: []});
      queued = true;
    }
  }
  // The trail names a standalone row some host ALSO holds undeclared — a second flight in the making (the audit of
  // 2026-10-26 found four such hosts; a new one shows up here first).
  const overRaw = standaloneQueue.flatMap((s) => s.held.map((spec) => railRowKey(spec)))
    .filter((row) => !row.startsWith('card-resource:') && (heldNow[row] ?? 0) - (heldBefore[row] ?? 0) > 0);
  noteTransferTrail('reaction:seed', {
    attached: attached.filter((a) => !a.claimed).map((a) => a.group.card), standalone: standaloneQueue.map((s) => s.group.card),
    ...(overRaw.length > 0 ? {standaloneOverRawHold: [...new Set(overRaw)]} : {}),
  });
  // A resolution's / a party's face is built from the parliament manifest (`resolutionPremiumVm` / `partyPremiumVm`),
  // not the card art index.
  preloadPremiumCardArt([...groups, ...rivals.map((r) => r.group)].filter((g) => g.record.kind === 'card' || g.record.kind === 'corporation').map((g) => g.card));
  // THE FACES ARE WARMED NOW (iteration 3): mounted hidden in the layer at the stage's size — the layout and the
  // decode happen under the cause's own scene, never in the rise's first frame. A card that will rise in its place
  // never needs the warm face; it is dropped unused when the chain ends.
  warmFaces([
    ...groups.map((g) => ({name: g.card, kind: g.record.kind, card: liveModelOf(after, g.card), seq: g.record.seq})),
    ...rivals.map((r) => ({name: r.group.card, kind: r.group.record.kind, card: seatModelOf(after, r.owner, r.group.card), seq: r.group.record.seq})),
  ]);
  // Attached groups nobody claims within the response's own scene are let go (no hold of ours stands behind them).
  if (attached.length > 24) {
    attached = attached.slice(-12);
  }
  if (rivals.length > 0) {
    rivalQueue.push(...rivals);
    noteTransferTrail('reaction:rivals', {cards: rivals.map((r) => `${r.owner}:${r.group.card}`)});
    queued = true;
  }
  if (queued) {
    void runStandalone();
  }
}

/**
 * ONE ANSWER'S GROUPS (P82 · H1): an attached group of an EARLIER block that nobody claimed is let go at the next answer
 * — unless a host still holds one of its rows (its scene may still ask: the hold behind the group is what makes it
 * claimable) or it is reserved for one named host (only that host can ever take it). Named in the trail
 * (`reaction:expired`) and on the identity readout — the host that held the rows told (or ticked) them itself.
 */
function expireAttached(block: number, heldBefore: Record<string, number>): void {
  const expired = attached.filter((a) => !a.claimed && a.reserved === undefined && a.block < block && ![...a.rows].some((row) => (heldBefore[row] ?? 0) > 0));
  if (expired.length === 0) {
    return;
  }
  attached = attached.filter((a) => !expired.includes(a));
  expired.forEach((a) => noteReactionLetGo(a.group.card, a.group.record.seq, 'expired'));
  dropWarmFacesOf(expired.map((a) => a.group.record.seq));
  noteTransferTrail('reaction:expired', {cards: expired.map((a) => a.group.card), blocks: expired.map((a) => a.block)});
}

function warmFaces(faces: Array<Pick<ReactorFace, 'name' | 'card' | 'kind' | 'seq'>>): void {
  if (!cardReactionStageMounted()) {
    return;
  }
  const [slot] = stageSlotsFor(1);
  if (slot !== undefined) {
    warmReactorFaces(faces, slot);
  }
}

// ── THE STAGE AND THE TEMPO ────────────────────────────────────────────────

/** The current tempo: reduced → the crossfade; hurried → the quick numbers; else by the chain's size. */
function tempoFor(groups: number): ReactionTempo {
  if (consoleReducedMotionActive()) {
    return reducedReactionTempo();
  }
  return hurried ? reactionTempo(Number.MAX_SAFE_INTEGER) : reactionTempo(groups);
}

/** The pace multiplier of every wait and tween right now (1 = as planned; the hurry divides). */
function paceNow(planPace = 1): number {
  return planPace * (hurried ? REACTION_HURRY_PACE : 1);
}

/**
 * A wait that follows the pace LIVE: a hurry arriving mid-wait shortens what is left. Never bare rAF. A beat of the
 * RUN: once the run is cut the beat is over and its body never comes back from it (the box's game 3025 — the step's
 * settle beat outlived the cut and its recede followed).
 */
function* pacedWait(run: ReactionRun, baseMs: number, planPace = 1): RunBody<void> {
  const started = typeof performance === 'undefined' ? 0 : performance.now();
  for (;;) {
    const need = motionMs(baseMs) / paceNow(planPace);
    const elapsed = typeof performance === 'undefined' ? need : performance.now() - started;
    if (elapsed >= need) {
      return;
    }
    yield* run.step(nextPaintedFrame());
  }
}

/**
 * THE CENTRAL OPENING — the box the four hull members enclose, as the band geometry mirror publishes it
 * (`--con-stage-t/-b/-l/-r` on `<html>`; a workspace's band stands in the same box, so the stage is the same place
 * in every state). The layer's own rect (the viewport) is the pre-mount fallback.
 */
function openingRect(): RectLike {
  const stage = cardReactionStageRect();
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') {
    return stage;
  }
  const cs = getComputedStyle(document.documentElement);
  const read = (name: string): number => cssLengthPx(cs.getPropertyValue(name).trim(), NaN);
  const t = read('--con-stage-t');
  const b = read('--con-stage-b');
  const l = read('--con-stage-l');
  // (The edge AS IT IS NOW: `<html>` keeps the inset of a rail that left under a workspace — `liveStageRightPx`.)
  const r = liveStageRightPx(read('--con-stage-r'));
  if ([t, b, l, r].some((v) => !Number.isFinite(v))) {
    return stage;
  }
  const width = stage.width - l - r;
  const height = stage.height - t - b;
  return width > 40 && height > 40 ? {left: stage.left + l, top: stage.top + t, width, height} : stage;
}

/**
 * THE HERO COLUMNS a workspace stands at the band's left edge — the stage starts PAST them (the owner, 2026-10-27:
 * «сдвиг за героя» — one place by meaning: the free canvas's edge). Judged by the one visibility verdict: a hero
 * parked under a hosted step (faded) does not move the edge. Asked as OCCUPANCY (`painted`): a column whose workspace
 * is on its leave still paints through the dissolve, and the stage stands clear of it until it is gone.
 */
const STAGE_EDGE_OCCUPANTS = ['.con-composer__actcardwrap', '.con-composer__actlaw', '.con-composer__actparty', '.con-composer__playcard', '.con-hydro__ctx'];

/**
 * THE RAIL'S EDGE AND LINE (iteration 5): the row starts at the opening's left edge past any hero column standing
 * there, and stands on the rail's resource block (the M€ … heat rows' span) — the line every token lands on.
 */
function stageAnchor(opening: RectLike): {left: number, centreY?: number} {
  const pad = Math.max(8, opening.width * 0.012);
  let left = opening.left + pad;
  if (typeof document === 'undefined') {
    return {left};
  }
  for (const selector of STAGE_EDGE_OCCUPANTS) {
    const r = firstVisibleEnd(selector, undefined, {painted: true})?.getBoundingClientRect();
    if (r !== undefined && r.width > 4 && r.left < opening.left + opening.width * 0.45 && r.right + pad > left) {
      left = r.right + pad;
    }
  }
  const first = document.querySelector('.con-res__row--megacredits')?.getBoundingClientRect();
  const last = document.querySelector('.con-res__row--heat')?.getBoundingClientRect();
  if (first !== undefined && last !== undefined && first.height > 0 && last.height > 0) {
    return {left, centreY: (Math.min(first.top, last.top) + Math.max(first.bottom, last.bottom)) / 2};
  }
  return {left};
}

/** The slots of the stage for `n` reactors (a rival's at its own scale) — at the rail's edge, on its line. */
function stageSlotsFor(n: number, scale = 1): Array<RectLike> {
  const opening = openingRect();
  return reactionStageSlots(opening, n, {
    uiScale: conUiScale(), scale, maxSlots: consoleLayoutState.profile === 'handheld' ? HANDHELD_MAX_SLOTS : undefined,
    anchor: stageAnchor(opening),
  });
}

/** The chip's dot as a flight end — a rival's token lands on it when no intake plaque is painted. */
function seatChipFallbackEnd(color: Color): TransferEndLike | undefined {
  const dot = document.querySelector<HTMLElement>(`.con-status__player .player_bg_color_${color}`);
  const r = dot?.getBoundingClientRect();
  return dot === null || dot === undefined || r === undefined || r.width < 2 ? undefined : {el: dot, fx: 0.5, fy: 0.5};
}

/** A seat's LIVE model of a card (a rival's reactor is read off that seat's tableau). */
function seatModelOf(view: PlayerViewModel | undefined, owner: Color, card: CardName): CardModel | undefined {
  return view?.players?.find((p) => p.color === owner)?.tableau.find((c) => c.name === card);
}

/** The cause plate of a group told at the stage — what ANOTHER seat did that woke the card (`reactionCausePlate.ts`). */
function causePlateFor(group: CardReactionGroup): ReactionCausePlate | undefined {
  const seats = (lastView?.players ?? []).map((p) => ({color: p.color, name: p.name, isMarsBot: p.isMarsBot}));
  return causePlateOf(group.record, lastView?.thisPlayer?.color, seats);
}

/** A rival's caption: its seat's colour and name. */
function seatCaptionOf(view: PlayerViewModel | undefined, owner: Color): ReactorCaption {
  return {color: owner, name: displayNameForColor(view?.players ?? [], owner)};
}

// ── THE RISE (shared by both shapes) ───────────────────────────────────────

type RiseOpts = {
  /** The stage's slots for this chain (`stageSlotsFor`) — the group takes `slot % slots.length`. */
  slots: ReadonlyArray<RectLike>;
  model?: CardModel;
  caption?: ReactorCaption;
  /** What another seat did that woke the card (`causePlateOf`) — painted under a face risen at the stage. */
  cause?: ReactionCausePlate;
  /** The read beat the effect row is lit for. */
  readMs: number;
  /**
   * THE PLACE, DECIDED ONCE (P82 · H6): a flight that planned its stage slots decides each group's place before it rises
   * and hands it here — `null` = the stage. Omitted: decided here, at the rise.
   */
  place?: ReactorEmergence | null;
  /**
   * THE DEBT OF THE FACE (`oweSurfaceTokens`): the key the risen face owes its surface the tokens it will bear under —
   * declared the moment the face is known, BEFORE its effect row is lit (`runStep` — the read beat a fold must wait out).
   */
  owe?: string;
};

/**
 * Bring ONE reactor forward: IN ITS PLACE when a host's stage or a painted face holds it (the host's own emergence
 * first — the receiving stage, the start seat — then the DOM's: the composer's hero, a target miniature, the played
 * table), else at the stage. The effect row that fired is lit for the read beat either way.
 */
function* rise(run: ReactionRun, group: CardReactionGroup, slot: number, emergence: ReactorEmergence | undefined,
  opts: RiseOpts): RunBody<Risen> {
  const key = `${group.record.seq}:${++faceSeq}`;
  const specs = [...group.rail, ...group.cards];
  const place = opts.place !== undefined ? opts.place ?? undefined : placeOf(group, emergence);
  // A RISE BELONGS TO THE CHAIN IT STARTED IN. Every wait below can outlive that chain: a place waits for its face
  // (bounded in SECONDS — the start's corporation, eight of them), a seat waits for a painted frame — and a cut
  // meanwhile has already unseated every face and cleared every declaration (`cutCardReactions`). A rise that came back
  // after it seated a face NOBODY would ever recede: the reactor stood on the stage for the rest of the game, and the
  // next chain's reactor rose into the same slot on top of it («stacked-faces … overlap 100 %» — CI's CPU x4 pass,
  // `field-start-sbp-triton`, 8 runs of 8, 2026-11-17). Every wait is the RUN's step: past a cut the rise never comes
  // back — it seats nothing and lifts nothing; and what it declares below, it declares only in a turn its run stood in
  // (a cut that came between the rise's question and its first act once left a ghost: a reactor declared and kept in
  // `liveRisen` after the cut — the next chain's first press a hurry with nothing on screen).
  if (place !== undefined) {
    // DECLARED before the face moves — the identity sentinel (and the e2e witness) read every lift against this.
    noteReactorRising({key, seq: group.record.seq, card: group.card, via: 'place'});
    // ONE INSTANCE (H2/H6): the group rises IN ITS PLACE — its warm face at the stage is let go in this very moment.
    dropWarmFacesOf([group.record.seq]);
    const risen: Risen = {group, key, face: undefined, via: 'place', emergence: place};
    liveRisen.set(key, risen);
    // THE PLACE'S WAIT IS THE RUN'S: it holds the run's signal — a place that waits for its face (the start, while its
    // ceremony brings the corporation) never lifts for a run that was cut meanwhile; the cut itself settles whatever
    // stands lifted in `liveRisen`.
    yield* run.step(place.emergeTarget(group.card, run.signal));
    risen.face = place.emergedFaceEl(group.card);
    if (risen.face === undefined) {
      // A PLACE THAT SHOWS NO FACE IS NO PLACE (P64 · GF): a registered host may promise the card (the start holds every
      // prelude of its tableau) while its face stands where the player cannot see it — the shelf parked behind the same
      // play's draw. Its bounded wait gave nothing to lift and nothing to be born on, so the tokens ticked with no cause
      // on screen. The reactor rises at the layer's stage instead — the stage's own slot, or the last free one.
      liveRisen.delete(key);
      noteTransferTrail('reaction:place-faceless', {card: group.card, places: describeReactorPlaces(group.card)});
      // …AND WHAT THE PLACE LIFTED, IT SETTLES FIRST (LAW B — CI's game 599, #199, road 2): «shows no face» is read AFTER
      // the emergence, and a place may have lifted by then — the start lifted the corporation's face, then the opening
      // was minimised inside the 220 ms lift and the start reported no visible face. The declaration was let go and the
      // reactor rose at the stage; nobody ever asked the place to settle what it lifted, and the lift stood for good (a
      // face lifted that no rise declared — and, over a mounted layer, one card in two places). The place settles what it
      // lifted (a place that lifted nothing answers at once) and its declaration ends with that settle; only then the stage.
      yield* run.step(noteReactorSettling(key, place.settleTarget(group.card)));
      return yield* rise(run, group, slot >= 0 ? slot : freeStageSlot(opts.slots), emergence, {...opts, place: null});
    }
    if (opts.owe !== undefined) {
      oweSurfaceTokens(opts.owe, risen.face);
    }
    markReactionRow(risen.face, group.record.printedEffect, specs, opts.readMs);
    noteTransferTrail('reaction:rise', {card: group.card, via: 'place'});
    checkReactionIdentity(`rise:${group.card}`);
    return risen;
  }
  if (!cardReactionStageMounted() || opts.slots.length === 0 || slot < 0) {
    dropWarmFacesOf([group.record.seq]);
    return {group, key, face: undefined, via: 'none'};
  }
  const seat = opts.slots[slot % opts.slots.length];
  seatsClaimed.add(seat);
  try {
    return yield* riseAtSeat(run, group, key, seat, opts, specs);
  } finally {
    seatsClaimed.delete(seat);
  }
}

/** The stage half of `rise`: the reactor seated in `seat` (claimed by the caller for the whole of it) and lifted. */
function* riseAtSeat(run: ReactionRun, group: CardReactionGroup, key: string, seat: RectLike, opts: RiseOpts,
  specs: ReadonlyArray<ResourceTransferSpec>): RunBody<Risen> {
  const face: ReactorFace = {key, name: group.card, seq: group.record.seq, kind: group.record.kind, card: opts.model ?? liveModelOf(lastView, group.card), seat, caption: opts.caption, cause: opts.cause};
  const seated = yield* run.step(seatReactor(face));
  if (seated === undefined) {
    dropWarmFacesOf([group.record.seq]);
    return {group, key, face: undefined, via: 'none'};
  }
  noteReactorRising({key: seated.key, seq: group.record.seq, card: group.card, via: 'seat'});
  yield* run.step(riseReactor(seated.el, seat, tempoFor(cardReactionState.chain?.cards.length ?? 1), consoleReducedMotionActive(), run.signal, run.owner()));
  if (opts.owe !== undefined) {
    oweSurfaceTokens(opts.owe, seated.el);
  }
  markReactionRow(seated.el, group.record.printedEffect, specs, opts.readMs);
  noteTransferTrail('reaction:rise', {card: group.card, via: 'stage', places: describeReactorPlaces(group.card)});
  checkReactionIdentity(`rise:${group.card}`);
  const risen: Risen = {group, key: seated.key, face: seated.el, via: 'seat', seat};
  liveRisen.set(seated.key, risen);
  return risen;
}

/**
 * NO FACE IS LEFT RAISED (P82 · DB — the start shelf's settle looked its face up again, found another, and the face that
 * rose stayed lifted for good): once the last group of `card` lifted in its place has settled, a face of that card
 * still wearing the lift settles too — and is SAID (the identity sentinel's marker, red on every e2e spec), because a
 * place whose settle missed its own face is a defect at that place. A face WEARING A SETTLE is coming down — its settle
 * carries it (LAW C) — and is never stranded.
 */
function settleStrandedLifts(card: CardName): Promise<Array<void>> {
  if (typeof document === 'undefined' || declaredReactors().some((d) => d.card === card && d.via === 'place' && d.settling !== true)) {
    return Promise.all([]);
  }
  const stranded = Array.from(document.querySelectorAll<HTMLElement>(`[data-reaction-lifted]:not([data-reaction-lifted="${SETTLING_LIFT}"])`)).filter((el) => {
    const hook = el.matches(CARD_FACE_HOOKS) ? el : el.closest(CARD_FACE_HOOKS);
    return hook !== null && hookCardOf(hook) === card;
  });
  if (stranded.length === 0) {
    return Promise.all([]);
  }
  console.warn(`[reaction-identity] foreign face — stranded-lift: ${card} (its place settled another face; the lifted one is settled now)`);
  noteTransferTrail('reaction:stranded-lift', {card, n: stranded.length});
  return Promise.all(stranded.map((el) => settleInPlace(el)));
}

/**
 * The stage slot a group that lost its place rises in — the LAST slot no live reactor sits in (the plan hands stage
 * groups the first slots); none left → -1 (the group rises nowhere and is named, the overflow's own reading).
 */
function freeStageSlot(slots: ReadonlyArray<RectLike>): number {
  const taken = new Set([...[...liveRisen.values()].map((r) => r.seat).filter((s) => s !== undefined), ...seatsClaimed]);
  for (let i = slots.length - 1; i >= 0; i--) {
    if (!taken.has(slots[i])) {
      return i;
    }
  }
  return -1;
}

/** Where the group stands on screen — the host's own stage first, else a painted face; `undefined` = the stage. */
function placeOf(group: CardReactionGroup, emergence: ReactorEmergence | undefined): ReactorEmergence | undefined {
  return emergence !== undefined && emergence.standsIn(group.card) ? emergence : findReactorPlace(group.card);
}

function* recede(run: ReactionRun, risen: Risen): RunBody<void> {
  liveRisen.delete(risen.key);
  // A CUT IN THE RECEDE OWNS THE FACES (PC02 · GQ): it unseats every face and clears every declaration in its own
  // synchronous half, and its `killReactorTweens` resolves this recede through `onInterrupt` — so a continuation would
  // run BEFORE Vue's flush takes the faces out of the DOM, and a settle check there read the chain's OWN face, still
  // painted, as a foreign one (`[reaction-identity] foreign face` on every double press during a space event's answer).
  // Each wait is the run's step: a recede the cut came into never resumes. And a recede is only ever STARTED by a run
  // that stands — its settle is asked in the turn the run was asked in (the box's game 3025: one started after the cut
  // asked the place a second time; a settle handed to a step was once started BEFORE the run was asked).
  // THE DECLARATION IS THE SETTLE'S (LAW C — CI's game 599): a cut that lands inside this settle drops the chain's
  // standing reactors, never a face its settle is still bringing down — the declaration ends with the settle itself.
  if (risen.via === 'place' && risen.emergence !== undefined) {
    yield* run.step(noteReactorSettling(risen.key, risen.emergence.settleTarget(risen.group.card)));
    yield* run.step(settleStrandedLifts(risen.group.card));
    checkReactionIdentity(`settle:${risen.group.card}`);
    return;
  }
  const el = reactorEl(risen.key);
  if (el !== undefined) {
    yield* run.step(recedeReactor(el, risen.seat, tempoFor(cardReactionState.chain?.cards.length ?? 1), consoleReducedMotionActive()));
  }
  unseatReactor(risen.key);
  noteReactorSettled(risen.key);
  checkReactionIdentity(`settle:${risen.group.card}`);
}

/** The stage of a reaction's tokens: the chain they are of may be SKIPPED by the player while they wait to leave (`hurryCardReactions`, the second press). */
function reactionStage(run: ReactionRun): FlightStage {
  return {coveredByPlayer: playersOwnScreen, takenDown: () => run.signal.aborted && String(run.signal.reason).endsWith(SKIPPED) ? 'hurry' : undefined};
}

/**
 * THE CARD THAT PAYS IS ON STAGE — a token its face prints no icon for is born off the FACE. A tile that pays its owner for a
 * neighbour's (Ares: Lava Flows, Metallic Asteroid, Mining Area — 1 M€ the card never prints) rose, paid with a number that
 * changed, and receded (CI's autopilot, the browser's game 300008, 2026-12-25). Only the chain's own road: a host's flight has a
 * birth place of its own for such a token.
 */
function bornOfTheReactor(risen: Risen, specs: ReadonlyArray<ResourceTransferSpec>): Array<TransferEndLike | undefined> {
  const face = risen.face;
  return birthEnds(risen, specs).map((end) => end ?? (face === undefined ? undefined : {el: face.querySelector<HTMLElement>('.pcard') ?? face, fx: 0.5, fy: 0.5}));
}

function birthEnds(risen: Risen, specs: ReadonlyArray<ResourceTransferSpec>): Array<TransferEndLike | undefined> {
  if (risen.face === undefined) {
    return specs.map(() => undefined);
  }
  return resolveEffectIconEnds(risen.face, risen.group.record.printedEffect, specs);
}

// ── ATTACHED: the host's answer flight ─────────────────────────────────────

export type ReactionAnswerOptions = {
  /** The rail rows the host holds as its answer — the attached groups on these rows are this flight's. */
  rows?: ReadonlyArray<string>;
  /**
   * THE ANSWER the host seeded in (`reactionDeclarationBlock()` beside its declaration): only that block's groups are
   * this flight's. Omitted with `rows` omitted too: only the NEWEST answer's groups — never every group on record.
   */
  block?: number;
  /** The host's RESERVATION (`reserveCardReaction`): a reserved group is this flight's only under the same name. */
  reserved?: string;
  /** The host's stage, when it can bring a reactor forward out of its own place (the play scene's receiving stage). */
  emergence?: ReactorEmergence;
  /**
   * WHAT THIS LEG OWES (a walk that pays in legs — the Agenda's steps): the flight takes that much of the attached records
   * and leaves the rest for the next leg (`splitReactionShare`). Its rows are the ask's when `rows` is not given.
   */
  owes?: ReadonlyArray<ResourceTransferSpec>;
  /**
   * THE REACTOR MAKES THE HOST's OWN PAYOUT HAPPEN AGAIN (a law that pays a placement twice — Development Craze): its row
   * prints «the placement's bonus», not steel or plants. Such a token is born where the host pays from — the cell — and
   * that is its telling, no road taken for want of an icon. A kind the face DOES print is still born on its icon.
   */
  repeatsTheHost?: boolean;
};

/**
 * THE ANSWER FLIGHT for a host that holds the reaction's rows (`railReward.answerRailReward`'s `RailAnswerFlight`):
 * `prepare` rises every claimed reactor (in its place or at the stage), `tokensOf` splits a held answer into the
 * groups' own tokens (a wave of heat — one per unit), `originOf` births each on its group's effect row, `onDone`
 * settles and recedes the faces. `undefined` when no fresh record is attached to the host's rows — the host keeps its
 * old flight.
 */
export function cardReactionAnswerFlight(opts: ReactionAnswerOptions = {}): RailAnswerFlight | undefined {
  // ONE ANSWER (P82 · H1): a host's flight takes the groups of ITS block — an unfiltered ask once took every group on
  // record, and a group an earlier press left unclaimed rose beside this press's reactor. The one question is pure.
  const byCandidate = new Map(attached.map((a) => [a.group.record.seq, a]));
  const rows = opts.rows ?? (opts.owes === undefined ? undefined : [...new Set(opts.owes.map((spec) => railRowKey(spec)))]);
  const mine = reactionAnswerGroups(attached.map((a) => ({seq: a.group.record.seq, block: a.block, rows: [...a.rows], claimed: a.claimed, reserved: a.reserved})), {...opts, rows})
    .map((c) => byCandidate.get(c.seq))
    .filter((a): a is Attached => a !== undefined);
  if (mine.length === 0) {
    return undefined;
  }
  const groups: Array<CardReactionGroup> = [];
  const rests: Array<Attached> = [];
  const left = opts.owes === undefined ? undefined : new Map<string, number>();
  opts.owes?.forEach((spec) => left?.set(railRowKey(spec), (left.get(railRowKey(spec)) ?? 0) + spec.amount));
  for (const a of mine) {
    if (left === undefined) {
      a.claimed = true;
      groups.push(a.group);
      continue;
    }
    const share = splitReactionShare(a.group, left);
    if (share.taken.rail.length + share.taken.cards.length === 0) {
      continue; // (this leg owes none of it — it waits for its own)
    }
    a.claimed = true;
    groups.push(share.taken);
    if (share.rest !== undefined) {
      rests.push({...a, claimed: false, group: share.rest, rows: new Set([...share.rest.rail, ...share.rest.cards].map((spec) => railRowKey(spec)))});
    }
  }
  attached = [...attached.filter((a) => !a.claimed), ...rests];
  if (groups.length === 0) {
    return undefined;
  }
  // Claimed = played: the host brings the reactor forward and births on it — the feed's card about the same chain is
  // not built (iteration 4). Not under reduced motion (nothing rises), not without the layer (nothing can).
  if (cardReactionStageMounted() && !consoleReducedMotionActive()) {
    groups.forEach((group) => markReactionTold(group.record));
  }
  const risen: Array<Risen> = [];
  const tokenGroup = new WeakMap<ResourceTransferSpec, CardReactionGroup>();
  /**
   * WHAT EACH GROUP IS STILL OWED, per row, across the whole flight (P90 · EF — the dock's held answer reaches the flight
   * as ONE-UNIT specs, so every per-call share computation handed each unit to the FIRST group on the row: the ruling
   * Greens took Venus Trade Hub's three M€ too). The split and the origin's fallback CONSUME it, in group order.
   */
  const owed = new Map<CardReactionGroup, Map<string, number>>();
  const owedOf = (group: CardReactionGroup, row: string): number => {
    let rows = owed.get(group);
    if (rows === undefined) {
      rows = new Map();
      owed.set(group, rows);
    }
    if (!rows.has(row)) {
      rows.set(row, [...group.rail, ...group.cards].filter((s) => railRowKey(s) === row && s.direction !== 'loss').reduce((sum, s) => sum + s.amount, 0));
    }
    return rows.get(row) ?? 0;
  };
  const consume = (group: CardReactionGroup, row: string, amount: number): void => {
    owed.get(group)?.set(row, Math.max(0, owedOf(group, row) - amount));
  };
  /**
   * THE SPLIT'S ORDER, per row — the group each token of `tokensOf` was given, in the order given. A host may hand the
   * launch tokens that are not the very objects the split returned (the dock's rail entry did: every token then fell
   * through to «the first group on the row» and the Greens' charter was born Venus Trade Hub's three M€); the origin
   * takes the next group of this queue before any other fallback.
   */
  const splitOrder = new Map<string, Array<CardReactionGroup>>();
  /** The tokens whose place in the split's order is already spent (an origin may be asked twice of one token). */
  const placed = new WeakSet<ResourceTransferSpec>();
  /**
   * THE FLIGHT'S RUN — begun at the claim (a cut after it: the flight never plays), opened by `prepare`, ended with the
   * last recede of the settle `onDone` starts — or by the cut. Every wait of it is its step, every stagger its turn.
   */
  const run = chainRuns.begin('flight');
  const started = typeof performance === 'undefined' ? 0 : performance.now();
  let done = false;
  let prepared = false;
  const finish = (): void => {
    if (done) {
      return;
    }
    done = true;
    if (!prepared) {
      dropWarmFacesOf(groups.map((g) => g.record.seq));
      // CLAIMED AND FINISHED without a rise (the enactment tail's `rulingChangeDraw`, the reward wave's plaque — the
      // host tells the answer its own way): the record is told, the phase was never touched — nothing to settle, nothing
      // to recede. The settle's own wait used to flip the phase 'receding' → 'idle' a beat later: a `card-reaction` hold
      // rising out of nothing after the host had moved on (and after a spec had ended).
      run.end();
      return;
    }
    const faces = [...risen];
    risen.length = 0;
    void run.play(function*() {
      try {
        // The settle: the counters' deltas land under the eye before the faces let go. A beat of the RUN — a cut in it
        // (a reset, a second press) owns the phase and the faces from then on, and nothing below it runs (a stale
        // continuation that wrote `receding` after it left the `card-reaction` hold standing for good).
        yield* pacedWait(run, tempoFor(groups.length).settleMs);
        if (!setReactionPhase(run, 'receding')) {
          return;
        }
        // Each face recedes in ITS TURN OF THE RUN (M1 of the box's game 3025: a delayed call that fired whatever had
        // happened meanwhile receded, after a cut, a face the cut had already settled — its place asked twice).
        yield* run.all(faces.map((r, i) => run.later(motionMs(60 * i) / paceNow(), 'a reactor\'s face recedes in its turn', () => recede(run, r))));
        // (The stage goes back to whoever still stands — a chain that waits, another host's flight; nobody: idle.)
        leaveReactionPhase(run);
        if (cardReactionState.phase === 'idle' && !chainStands()) {
          hurried = false;
          cardReactionState.hurried = false;
          dropWarmReactors();
        }
        cardReactionState.lastWallMs = typeof performance === 'undefined' ? undefined : Math.round(performance.now() - started);
        cardReactionState.runs++;
      } finally {
        // (Releases: the flight takes only ITSELF off the stage, and its run is over.)
        flightsOnStage.delete(run);
        leaveReactionPhase(run);
        run.end();
      }
    });
  };
  return {
    prepare: () => run.play(function*() {
      if (consoleReducedMotionActive()) {
        return;
      }
      const t = tempoFor(groups.length);
      // …AND NEVER WHILE A PLACE IS STILL ARRIVING: «decided once» is decided on what the player is about to see, so a
      // face dealt in or surfacing with its page is waited for first — bounded, the chain's own wait (PL-1098; the
      // sitting's receipt on a slow frame: decided a beat early, the reactor rose at the stage and the answer was told
      // twice). Nothing arriving: no wait at all.
      yield* run.all(groups.map((g) => waitPlaceArrival(run, g.card)));
      // THE PLACES ARE DECIDED ONCE, BEFORE ANY RISE (P82 · H6/H7): a group standing on screen lifts there; every other
      // takes its OWN stage slot — never `i % slots`: with more groups than slots two faces shared a box («a card with
      // another UNDER it»). A group past the last slot rises nowhere: its tokens tick, its name stands on the state.
      const plan = reactionRisers(groups.map((g) => ({placed: placeOf(g, opts.emergence) !== undefined})), stageSlotsFor(Math.max(1, groups.length)).length);
      const places = groups.map((g, i) => (plan[i].via === 'place' ? placeOf(g, opts.emergence) ?? null : null));
      const slots = stageSlotsFor(Math.max(1, plan.filter((p) => p.via === 'stage').length));
      const overflow = groups.filter((_, i) => plan[i].via === 'none');
      // The decision, on the trail: who lifts where — and, for a group sent to the stage, what its hooks showed.
      noteTransferTrail('reaction:plan', {
        plan: groups.map((g, i) => `${g.card}:${plan[i].via}`),
        unseen: groups.filter((_, i) => plan[i].via !== 'place').map((g) => ({card: g.card, places: describeReactorPlaces(g.card)})),
      });
      prepared = true;
      flightsOnStage.add(run);
      if (!setReactionPhase(run, 'rising')) {
        flightsOnStage.delete(run);
        return;
      }
      cardReactionState.chain = {cards: groups.map((g) => g.card), landed: 0, summarized: overflow.map((g) => g.card), seats: slots.length, pace: 1};
      overflow.forEach((g) => noteReactionLetGo(g.card, g.record.seq, 'no-slot'));
      // Every claimed reactor comes forward together, a beat apart — each in ITS TURN OF THE RUN (M1 of the box's game
      // 3025: a delayed call that fired whatever had happened meanwhile raised, after a cut, a face nobody would ever
      // recede); the answer's own stagger then orders the births.
      const out = yield* run.all(groups.map((group, i) => run.later(motionMs(80 * i) / paceNow(), 'a reactor rises in its turn', () => {
        const p = plan[i];
        return rise(run, group, p.via === 'stage' ? p.slot : -1, opts.emergence, {slots, readMs: t.holdMs + TRANSFER_POP_MS, place: p.via === 'place' ? places[i] : null});
      })));
      risen.push(...out);
      // (A group past the last slot rises nowhere by the plan — its name stands on the state; the rest promised a rise.)
      out.forEach((r, i) => {
        if (r.face !== undefined) {
          return;
        }
        noteDegrade(`${r.group.card}: no face to be born on`);
        if (plan[i].via !== 'none') {
          REACTOR_RISE_STORY.untold('not-measured', 'nothing', `${r.group.card} answers and did not come forward (by its ${plan[i].via})`);
        }
      });
      if (!setReactionPhase(run, 'paying')) {
        return;
      }
      // The eye reads WHICH card and WHY before anything leaves it (the read beat of the rise — the effect row is lit).
      yield* pacedWait(run, t.holdMs);
    }),
    tokensOf: (spec) => {
      // The shares are the RECORDS' (the server's numbers) — a group whose face could not be painted still gets its
      // tokens, which then tick with no birth place, by name.
      const row = railRowKey(spec);
      const out: Array<ResourceTransferSpec> = [];
      let left = spec.amount;
      for (const group of groups) {
        const take = Math.min(left, owedOf(group, row));
        if (take <= 0) {
          continue;
        }
        consume(group, row, take);
        for (const token of reactionTokensOf({...spec, amount: take})) {
          tokenGroup.set(token, group);
          out.push(token);
          splitOrder.set(row, [...(splitOrder.get(row) ?? []), group]);
        }
        left -= take;
      }
      if (left > 0) {
        // What no reactor of this flight paid (a party's share, a rule's) keeps the tick.
        out.push({...spec, amount: left});
      }
      noteTransferTrail('reaction:split', {row, to: out.map((t) => `${tokenGroup.get(t)?.card ?? '-'}:${t.amount}`)});
      return out;
    },
    originOf: (spec) => {
      // A token `tokensOf` split belongs to its group; a host flying a CAUSE spec as given (the generation scene's
      // hook payout — one token of six) finds the risen group whose record moves that row.
      const row = railRowKey(spec);
      // An unsplit token takes the next group still OWED on its row (never the first group again — the shares are the
      // records'); a row no group is owed any more falls back to the first group that moves it.
      let group = tokenGroup.get(spec);
      if (!placed.has(spec)) {
        placed.add(spec);
        const queue = splitOrder.get(row);
        if (group !== undefined) {
          // The split's own object: its place in the queue is spent.
          const at = queue?.indexOf(group) ?? -1;
          if (queue !== undefined && at >= 0) {
            queue.splice(at, 1);
          }
        } else {
          group = queue?.shift() ??
            groups.find((g) => owedOf(g, row) >= spec.amount) ?? groups.find((g) => [...g.rail, ...g.cards].some((s) => railRowKey(s) === row));
          if (group !== undefined) {
            tokenGroup.set(spec, group);
          }
        }
      }
      const r = group === undefined ? undefined : risen.find((x) => x.group === group);
      if (group === undefined) {
        return undefined;
      }
      // (A flight whose run was cut is born on no face — the cut let the faces go — and says nothing: the host's own
      // origin takes the token.)
      if (r === undefined || !run.stands()) {
        return undefined;
      }
      const end = birthEnds(r, [spec])[0];
      if (end === undefined && !(opts.repeatsTheHost === true && r.face !== undefined && !facePrints(r.face, spec))) {
        noteDegrade(`${r.group.card}: its effect row prints no ${spec.resource}`);
        if (r.face !== undefined) {
          REACTION_TOKEN_STORY.untold('no-source', 'plain-road', `${r.group.card}: its effect row prints no ${spec.resource} to be born on — the host's own origin takes it`);
        }
      }
      return end;
    },
    onLeft: () => {},
    onDone: finish,
  };
}

/**
 * Two flights as one: the PRIMARY answers first (a reactor's birth), the FALLBACK takes what it declines (the cause's
 * own tag / chip). `prepare` / `onLeft` / `onDone` reach both; `tokensOf` is the primary's (the fallback keeps the
 * merged token). `undefined` when neither is given.
 */
export function composeAnswerFlights(primary: RailAnswerFlight | undefined, fallback: RailAnswerFlight | undefined): RailAnswerFlight | undefined {
  if (primary === undefined) {
    return fallback;
  }
  if (fallback === undefined) {
    return primary;
  }
  return {
    prepare: async () => {
      await primary.prepare?.();
      await fallback.prepare?.();
    },
    tokensOf: (spec) => primary.tokensOf?.(spec) ?? fallback.tokensOf?.(spec),
    originOf: (spec) => primary.originOf(spec) ?? fallback.originOf(spec),
    onLeft: () => {
      primary.onLeft();
      fallback.onLeft();
    },
    onDone: () => {
      primary.onDone?.();
      fallback.onDone?.();
    },
  };
}

/**
 * MARK THE CAUSE (the owner's decision 2): the element that woke the reactor — the played card's tag, the composer's
 * «Сработает» chip — wears a one-shot kant while the token is born on the reactor. Idempotent per element.
 */
export function markReactionCause(el: Element | null | undefined): void {
  if (el === null || el === undefined || !(el instanceof HTMLElement)) {
    return;
  }
  el.removeAttribute('data-reaction-cause');
  // Re-trigger the one-shot animation on a re-mark (a reflow between the removal and the set).
  void el.offsetWidth;
  el.setAttribute('data-reaction-cause', '1');
  // A RELEASE (the mark stands on an element this module does not own): it comes off at its beat, or when the game
  // screen leaves.
  consoleSessionScope().guarantee(motionMs(700), 'the reaction cause\'s one-shot mark comes off', () => el.removeAttribute('data-reaction-cause'));
}

/**
 * THE REFUSED UNIT, TOLD WITHOUT A TOKEN (P57 Preservation Program): the reactor's printed struck rating icon (the
 * face's `.pcard-ic` the rating resolver finds) and the rail's rating cell each wear the one-shot cause mark — the
 * card is seen refusing, the cell that did not move is named. Nothing is born, nothing ticks.
 */
function markSkippedUnits(risen: Risen): void {
  if (risen.face !== undefined) {
    const [end] = resolveEffectIconEnds(risen.face, risen.group.record.printedEffect, [{channel: 'stock', resource: RATING_RAIL_KEY, amount: 1}]);
    if (end !== undefined) {
      markReactionCause(end.el);
    }
  }
  if (typeof document !== 'undefined') {
    markReactionCause(document.querySelector('.con-score__cell--tr'));
  }
  noteTransferTrail('reaction:skip', {card: risen.group.card, units: risen.group.skips.reduce((sum, s) => sum + s.amount, 0)});
}

// ── STANDALONE: the chain ──────────────────────────────────────────────────

/** The last reaction that was not shown as recorded — the probe's word; the BOOK says it to everybody (the stories above). */
function noteDegrade(why: string): void {
  cardReactionState.degraded = why;
}

/** One step of the chain in flight: its last token has LEFT the face (the next may rise), its slot is free again. */
type StepRun = {launched: Promise<void>; done: Promise<void>};

/**
 * THE STANDALONE CHAIN STANDS — its run (a flag written by hand stayed up after a cut until the dead run's last wait
 * came back, and a reaction seeded meanwhile never started: its row stayed HELD, the rail showing the value before the
 * gain, until some later reaction came along).
 */
function chainStands(): boolean {
  return chainRuns.standing().some((r) => r.label === 'chain');
}

function runStandalone(): void {
  if (chainStands()) {
    return;
  }
  playersTime = undefined;
  const run = chainRuns.begin('chain');
  let batch: Array<Standalone> | undefined;
  // THE RUN SERVES ONE KIND (#260): a run whose queue holds any record the sitting did NOT cause serves those — no wait for
  // the sitting; the sitting's own records stay queued for a run of their own, after its walk. Each run takes only its kind.
  const forSitting = queuedEntries().length > 0 && queuedEntries().every(sittingCaused);
  void run.play(function*() {
    try {
      setReactionPhase(run, 'waiting');
      cardReactionState.waitingOnOther = false;
      cardReactionState.waitingOnPlayer = '';
      // The board's own story first (a tile's landing, its cell's payout) — a reaction never cuts into the cause's scene;
      // and every BLOCKING scene (a sitting's beats, a landing) plays out before the chain — bounded, never a session.
      yield* run.step(waitRewardPayoutQuiet({who: 'card-reaction:queue', alive: () => run.stands() && (standaloneQueue.length > 0 || rivalQueue.length > 0)}));
      yield* waitBoardScenesOwedQuiet(run);
      // (The sitting first, by its walk — its stages are blocking scenes, and a sitting outlasts the generic budget, #260.)
      if (forSitting) {
        yield* waitSittingQuiet(run);
        // A record the sitting did not cause arrived meanwhile: this run yields, and the next one (the finally) serves it at
        // once. BOUNDED — a run that yields to a record that itself waits behind the sitting would yield for good: past the
        // bound with nothing played between, it goes on with its own kind and says so.
        if (queuedEntries().some((entry) => !sittingCaused(entry))) {
          if (cardReactionState.sittingYields < SITTING_YIELDS_MAX) {
            cardReactionState.sittingYields++;
            endChain(run);
            return;
          }
          noteTransferTrail('reaction:yield-bounded', {yields: cardReactionState.sittingYields});
          netEnded('card-reaction:sitting-yields',
            `the sitting's run yielded ${cardReactionState.sittingYields} times with nothing played — it keeps its place and waits for the walk`);
          // (It keeps the order it exists for: its records still wait for the walk — only it no longer yields.)
          yield* waitSittingQuiet(run, false);
        }
      }
      yield* waitBlockingQuiet(run);
      yield* waitRatingStoryQuiet(run);
      yield* waitHydroStoryQuiet(run);
      yield* waitDecisionClear(run);
      yield* waitPlaceToLand(run, forSitting);
      yield* waitAttachedQuiet(run);
      cardReactionState.waitingOnOther = false;
      cardReactionState.waitingOnPlayer = '';
      // (The queue is taken in a turn this run stands in — a dead body that came back between two of its waits once took
      // the queue of a reaction seeded in the cut's own turn, and its rows went with it, held for good.)
      // (Only this run's kind is taken — the other kind's records stay queued for their own run.)
      // (…and one that has nowhere to land yet stays behind the ones that have — for a run that waits for its place.)
      const mine = standaloneQueue.filter((entry) => sittingCaused(entry) === forSitting);
      const seen = mine.filter((entry) => !landsNowhere(entry));
      batch = seen.length > 0 ? seen : mine;
      const taken = new Set(batch);
      const kept = standaloneQueue.filter((entry) => !taken.has(entry));
      standaloneQueue.splice(0, standaloneQueue.length, ...kept);
      running = batch;
      // (Something of this run's kind is taken — the yields' count starts again.)
      if (batch.length > 0 || rivalQueue.some((entry) => sittingCaused(entry) === forSitting)) {
        cardReactionState.sittingYields = 0;
      }
      if (batch.length === 0) {
        yield* playRivals(run, forSitting);
        endChain(run);
        return;
      }
      yield* playBatch(run, batch);
      yield* playRivals(run, forSitting);
      endChain(run);
    } finally {
      // (Releases only: the batch this run took is let go — never a later run's — and the run is over. A record queued
      // while it played, with no chain standing for it, gets its chain: a queue is never stranded behind a run — the
      // other kind's records left by this run included.)
      if (batch !== undefined && running === batch) {
        running = [];
      }
      leaveReactionPhase(run);
      run.end();
      if (queuedEntries().length > 0 && !chainStands()) {
        runStandalone();
      }
    }
  });
}

/** The chain's batch, step after step — by EVENT, under the plan's ceiling. */
function* playBatch(run: ReactionRun, batch: Array<Standalone>): RunBody<void> {
  const t = tempoFor(batch.length);
  const slots = stageSlotsFor(batch.length);
  const plan = planReactionChain(
    batch.map((s) => ({tokens: s.held.flatMap((spec) => reactionTokensOf(spec)).length})),
    t, {popMs: TRANSFER_POP_MS, arcMs: TRANSFER_ARC_MS}, {slots: slots.length});
  const started = typeof performance === 'undefined' ? 0 : performance.now();
  cardReactionState.chain = {
    cards: batch.map((s) => s.group.card), landed: 0,
    summarized: plan.summarized.map((i) => batch[i].group.card), seats: slots.length, pace: plan.pace,
  };
  // Past the ceiling: the counters tick now, the names stand on the state and ONE feed card tells them (PL-1056 —
  // the viewer's merged deltas leading, a line per reactor; never a card per reactor, never a silent tick).
  for (const i of plan.summarized) {
    batch[i].held.splice(0).forEach((spec) => releasePanelRewardHold(spec));
    noteTransferTrail('reaction:summarized', {card: batch[i].group.card});
    noteReactionLetGo(batch[i].group.card, batch[i].group.record.seq, 'summarized');
  }
  dropWarmFacesOf(plan.summarized.map((i) => batch[i].group.record.seq));
  if (plan.summarized.length > 0) {
    const summarized = plan.summarized.map((i) => batch[i].group);
    const card = buildCardReactionSummaryNotification(summarized, summarized[0]?.record.owner, Date.now(), lastView?.game.generation ?? 0);
    if (card !== undefined) {
      pushTransient(card);
    }
  }
  if (!setReactionPhase(run, 'rising')) {
    return;
  }
  // THE STEPS GO BY EVENT (iteration 3): the next group rises once the previous group's last token has LEFT its
  // face and the overlap's share of the flight has passed (never at a time computed at the plan's start — a slow
  // device stretches the chain, it never bunches the rises), and never before its own slot has receded.
  const slotFree: Array<Promise<void>> = new Array(Math.max(1, slots.length)).fill(Promise.resolve());
  const dones: Array<Promise<void>> = [];
  let prev: StepRun | undefined;
  for (const step of plan.steps) {
    if (prev !== undefined) {
      yield* run.step(prev.launched);
      yield* pacedWait(run, Math.max(0, TRANSFER_POP_MS + TRANSFER_ARC_MS - t.overlapMs), plan.pace);
    }
    yield* run.step(slotFree[step.seat % slotFree.length]);
    const one = runStep(run, batch[step.index], step.seat, t, slots, plan.pace);
    slotFree[step.seat % slotFree.length] = one.done;
    dones.push(one.done);
    prev = one;
  }
  yield* run.step(Promise.all(dones));
  cardReactionState.lastWallMs = typeof performance === 'undefined' ? undefined : Math.round(performance.now() - started);
  cardReactionState.runs++;
}

/** The chain is over: idle, the hurry forgotten, the warm faces nobody rose dropped. */
/**
 * THE ONE WRITER OF THE CHAIN's PHASE — owned by its run (FREEZE ZERO, the box's game 1431: a second «hurry» cut a rival
 * reaction inside its read beat — the cut set the phase `idle` and moved the epoch — and the old continuation, past its
 * last await, still wrote `paying`: nothing ever wrote it again, the hold (`phase !== 'idle'`) stood with nothing on
 * screen until the foreground watchdog expired it, and the draft's question waited behind it). A run that does not
 * stand writes NOTHING (said to the trail); the caller returns. Only the cut writes past it (`cutCardReactions`). (Since
 * the box's game 3025 no continuation of a cut run comes this far at all — every wait is the run's step; the refusal
 * stays the writer's own law.)
 *
 * …AND A RUN WRITES ITS OWN PHASE, never another's. The chain and a host's flight stand at once: the flight wrote
 * `receding` over the chain's `waiting` and left it there because the chain still stood — the start waited for a reaction
 * that was «receding» for good, the reaction for the board that start covered (the bottle's opening 500002, 2026-12-26).
 * The word on the state is READ OFF the runs that stand (`readReactionPhase`), so a run that leaves gives the stage back.
 */
function setReactionPhase(run: ReactionRun, phase: typeof cardReactionState.phase): boolean {
  if (!run.stands()) {
    noteTransferTrail('reaction:stale-phase', {run: run.label, generation: chainRuns.generation(), phase});
    return false;
  }
  // (Written anew at the end of the order: of two runs on the stage the one that moved last is the one told.)
  phaseOfRun.delete(run);
  phaseOfRun.set(run, phase);
  readReactionPhase();
  return true;
}

/** The phase each standing run is in, the last to move last. */
const phaseOfRun = new Map<ReactionRun, typeof cardReactionState.phase>();

/** `run` has no phase any more — its faces are gone, or it let the stage go. */
function leaveReactionPhase(run: ReactionRun): void {
  if (phaseOfRun.delete(run)) {
    readReactionPhase();
  }
}

/** The word on the state: what stands ON THE STAGE (the last run that moved), else a chain that waits, else nothing. */
function readReactionPhase(): void {
  const phases = [...phaseOfRun.values()];
  cardReactionState.phase = phases.findLast((phase) => phase !== 'idle' && phase !== 'waiting') ??
    (phases.includes('waiting') ? 'waiting' : 'idle');
}

function endChain(run: ReactionRun): void {
  if (!setReactionPhase(run, 'idle')) {
    return;
  }
  hurried = false;
  cardReactionState.hurried = false;
  dropWarmReactors();
}

/**
 * ONE step of the chain: rise → read → births on the effect row → the touchdowns → settle → recede. Not a body itself —
 * the step's OWNER: it plays the step's body on the run and hands the batch the step's two events (its last token LEFT
 * the face; the step is over).
 */
function runStep(run: ReactionRun, entry: Standalone, slot: number, t: ReactionTempo, slots: ReadonlyArray<RectLike>, planPace: number): StepRun {
  let launchedResolve: () => void = () => {};
  const launched = new Promise<void>((resolve) => {
    launchedResolve = resolve;
  });
  // THE FACE OWES ITS SURFACE THE TOKENS IT IS ABOUT TO BEAR (the law of the fold — CI's autopilot on `c975ec4ff6`, game
  // 11, issue #184: a corporation's reaction rose IN its place in the start, held its read beat, and B folded the start
  // in that beat — the tokens were born over a surface that was gone, `transfer/surface-folded/birth`). From the face
  // known (`rise` declares it before the effect row is lit) until the last token has LEFT the face, a fold of the surface
  // around it waits (`surfaceClear` — the collapse's own B, owed).
  const debt = `card-reaction:${entry.group.record.seq}:${slot}`;
  const done = run.play(function*() {
    try {
      yield* waitPlaceArrival(run, entry.group.card);
      const risen = yield* rise(run, entry.group, slot, undefined, {
        slots, readMs: t.holdMs + TRANSFER_POP_MS, cause: causePlateFor(entry.group), ...(entry.held.length > 0 ? {owe: debt} : {}),
      });
      // The read beat is measured from a PAINTED frame of the risen face (a stall before it never eats the read).
      yield* run.step(nextPaintedFrame());
      yield* pacedWait(run, t.holdMs, planPace);
      if (!setReactionPhase(run, 'paying')) {
        return;
      }
      // A REFUSED unit (P57 — the skipped rating step): the printed struck icon is marked once and the rating cell wears
      // the cause — no token is born, nothing ticks (invariant 16: a rating that will not come never flies).
      if (entry.group.skips.length > 0) {
        markSkippedUnits(risen);
        launchedResolve();
      }
      // From here the entry holds TOKEN by token — what has not touched down yet is exactly what stays held
      // (the keeper above re-seeds it across a foreign clear; a cut releases it at once).
      const tokens = entry.held.flatMap((spec) => reactionTokensOf(spec));
      entry.held = [...tokens];
      const origins = bornOfTheReactor(risen, tokens);
      if (risen.face === undefined) {
        noteDegrade(`${entry.group.card}: no face to be born on`);
      }
      // THE CHAIN'S COUNT OF TOUCHDOWNS AND ITS DEGRADE NOTES ARE THE RUN'S (the hooks): tokens in flight are not killed
      // by a cut, and a cut run's late touchdown counted into whichever chain stood by then — the NEXT one's `landed`,
      // which the layer publishes (`data-reaction-landed`) — and its degrade was said after the cut.
      const counted = run.hook(() => {
        if (cardReactionState.chain !== undefined) {
          cardReactionState.chain.landed++;
        }
      });
      // (The tokens are a story of their FLIGHT — a cut kills none in the air: `toldTransfers.ts`.)
      yield* run.step(runToldTransfers(REACTION_TOKEN_STORY, `${entry.group.card}: ${tokens.map(railRowKey).join(', ')}`, {
        specs: tokens, source: {}, origins, arrival: 'auto', pace: 1 / paceNow(planPace),
        // (Releases: the surface's debt and «the token has left», whatever happened to the run.)
        onLeft: () => {
          settleSurfaceDebt(debt);
          launchedResolve();
        },
        onArrive: (spec: ResourceTransferSpec) => {
          // (A release first — a row this entry still holds comes off on its touchdown, whatever happened to the run; a
          // cut has released them all. Then the run's count.)
          const at = entry.held.indexOf(spec);
          if (at >= 0) {
            entry.held.splice(at, 1);
            releasePanelRewardHold(spec);
          }
          counted();
        },
        onDegrade: run.hook((spec: ResourceTransferSpec, why: string) => noteDegrade(`${entry.group.card}: ${spec.resource} ${why}`)),
      }, reactionStage(run)));
      // Whatever the wave left held (it never does — the framework releases every spec) ticks now.
      entry.held.splice(0).forEach((spec) => releasePanelRewardHold(spec));
      // The settle: the counter's delta lands under the eye before the card lets go — a beat of the RUN: a cut inside it
      // (the box's game 3025 — B «Свернуть», the chain's second hurry) ends the step here, and nothing recedes after it.
      yield* pacedWait(run, t.settleMs, planPace);
      yield* recede(run, risen);
    } finally {
      settleSurfaceDebt(debt);
      launchedResolve();
    }
  });
  return {launched, done};
}

/**
 * The frame-loop waits below: one that has to wait is a node of the wait graph, its bound ending it said
 * (`ceilingWait.ts`); the loop left on its condition is met while the run still stands, abandoned once the run was cut.
 * Each loop's frame is the RUN's step, so a cut leaves the loop through its `finally` — where the node is closed (a
 * release: a node left open would stand in the wait graph and be judged overdue).
 */
function closeReactionWait(wait: CeilingWait | undefined, run: ReactionRun): void {
  if (run.stands()) {
    wait?.met();
  } else {
    wait?.end();
  }
}

/** The rail's rows wait for a chain that waits for the PLAYER so long: before a door they stand at… */
export const REACTION_ROWS_BREATH_MS = 10_000;
/** …and beside a screen of their own (the board's tellers keep the same: `boardStoryStage.ASKED_DUE_MS`). */
export const REACTION_ROWS_ELSEWHERE_MS = 2_500;
let playersTime: {since: number, elsewhere: boolean} | undefined;

/**
 * THE PLAYER'S TIME HAS NO END, AND THE RAIL TELLS THE TRUTH (CLAUDE.md, invariant 16). A chain waits for the sitting, the sitting waits for
 * the player, and the player reads their hand: the rows a reaction is to pay stood behind the game for as long as they liked, the money,
 * the rating and the points of a sitting that had already paid (six games of sixty with an evening beside them, 2026-12-27). The sitting's own
 * rewards keep this law (`parliamentController`: `sittingRewardsLeftBehind`, `SITTING_BREATH_MS`), and so does the chain of its answers:
 *  · a player who left for a screen of their own has skipped it (the owner, 2026-12-26): the rows go, and the reaction with them;
 *  · one who stays where they are sees the truth after a breath, and the card rises when its turn comes, with nothing left to pay.
 * Asked by every wait of the chain at every look, with the reason the player holds it (`undefined`: the game's own time).
 */
function keepPlayersTime(at: number, players: string | undefined): void {
  if (players === undefined) {
    playersTime = undefined;
    return;
  }
  const elsewhere = playersOwnScreen() !== undefined;
  if (playersTime === undefined || playersTime.elsewhere !== elsewhere) {
    playersTime = {since: at, elsewhere};
  }
  if (at - playersTime.since < (elsewhere ? REACTION_ROWS_ELSEWHERE_MS : REACTION_ROWS_BREATH_MS)) {
    return;
  }
  // (A reaction paid onto a CARD keeps its count: no number of the rail waits with it, and it waits for the card to be seen.)
  const paying = standaloneQueue.filter((entry) => entry.held.some((spec) => spec.channel !== 'card-resource'));
  if (paying.length === 0) {
    return;
  }
  noteTransferTrail('reaction:let-go', {cards: paying.map((entry) => entry.group.card), elsewhere, players});
  for (const entry of paying) {
    entry.held.splice(0).forEach((spec) => releasePanelRewardHold(spec));
    if (elsewhere) {
      standaloneQueue.splice(standaloneQueue.indexOf(entry), 1);
    }
  }
}

/**
 * THE BOARD'S OWN SCENES FIRST — OWED ONES INCLUDED (CI 2026-11-04, `console-red-museum` · Nuclear Zone): a scene the
 * response decided but that still WAITS for the field (the tile's payout to its card waits for the scales' story first)
 * holds the feed only — no blocking hold, no payout flag — so the chain slipped through that window and rose INTO the
 * scene once it stood (the ruling Greens' answer to the rating landing on the M€ row between the museum's data and
 * Martian Fiber's +2), while on a slower frame the blocking wait below caught the scene and the answer came after it.
 * The order was the machine's. The chain now waits for every owed or standing board scene (`boardSceneMembers`) —
 * the board's own story, then the table's answer. Bounded like the blocking wait.
 */
function* waitBoardScenesOwedQuiet(run: ReactionRun): RunBody<void> {
  // (Its clock runs only while the board's owed story is NOT the player's to uncover — the landing law, as the scene it
  // waits for keeps it: a story behind the player's own screen waits for its stage, and so does what plays after it.)
  const now = (): number => typeof performance === 'undefined' ? 0 : performance.now();
  let last = now();
  let ownMs = 0;
  let wait: CeilingWait | undefined;
  try {
    while (boardSceneOwedBusy() || boardSceneMemberBusy()) {
      const players = boardSceneMemberBusy() ? undefined : boardStoryHeldByPlayer();
      const at = now();
      keepPlayersTime(at, players);
      if (players === undefined) {
        ownMs += at - last;
      }
      last = at;
      if (typeof performance !== 'undefined' && ownMs > BLOCKING_QUIET_MAX_MS) {
        wait?.ceiling();
        return;
      }
      cardReactionState.waitingOnOther = true;
      wait ??= beginCeilingWait({id: 'card-reaction:board-scenes-quiet', owner: 'cardReactionDirector', what: 'the board scenes quiet, owed ones included', maxMs: BLOCKING_QUIET_MAX_MS});
      wait.heldByPlayer(players);
      yield* run.step(nextPaintedFrame());
    }
  } finally {
    // (The word is this wait's, and goes with it — left up, it stood through the blocking wait behind it, and a question of
    // the same answer was let in ahead of the reaction that was about to rise: `cardReactionTellsTableAnswer`.)
    if (run.stands()) {
      cardReactionState.waitingOnOther = false;
    }
    closeReactionWait(wait, run);
  }
}

/**
 * Wait out every BLOCKING animation hold that is a scene PLAYING (bounded) — the chain never cuts into a scene that owns
 * the screen. A hold that only keeps the door through the screen's handoff is not one (`blockingHoldsPlaying`): its
 * owner is waiting for THIS chain's story to be told — waited for, the two stood in each other's way to the ceiling.
 *
 * A BOUND IS MEASURED ON THE CLOCK OF THE THING IT BOUNDS (#260, FREEZE ZERO stage 1's law): what this wait bounds is ONE
 * scene that never ends — so its budget runs from the last CHANGE of the scenes playing, and a succession of different
 * ones back to back is progress (a remote landing then a payout; a sitting's tail, its transfer, the board's scale
 * story). One unchanged set standing for the whole budget is said, naming that set; the hard bound ends a succession
 * that never stops. Both are ceilings over a motion (`motionCeilingMs` — longer on a slower setting, never shorter).
 *
 * …AND A HOLD THAT OWNS THE PLAYER'S TIME IS NO MOTION (#303 — the monkey's `parliament-biodome-enact`, seed d20261206:
 * the one hold that stood was `parliament-reward-owed`, the sitting's rewards waiting for its walk, the walk on this
 * seat's answer — and the budget ran out over the player's reading, a defect line over a screen doing what the law
 * says). The same law as the sitting's own wait below: this wait's OWN clock runs only while a playing hold is a motion
 * (`holdHeldForPlayerNow` — a hold's present-tense word, else its declaration; only while the player can answer); while
 * every hold that stands waits for the player, the clock stands, and the node says who holds it (`heldByPlayer`).
 */
function* waitBlockingQuiet(run: ReactionRun): RunBody<void> {
  const now = (): number => typeof performance === 'undefined' ? 0 : performance.now();
  const budgetMs = motionCeilingMs(BLOCKING_QUIET_MAX_MS);
  const hard = motionCeilingMs(BLOCKING_QUIET_HARD_MS);
  let ownMs = 0;
  let last = now();
  let deadline = budgetMs;
  let playing = '';
  let wait: CeilingWait | undefined;
  try {
    while (blockingHoldsPlaying().length > 0) {
      const at = now();
      const holds = blockingHoldsPlaying();
      const set = [...holds].sort().join('+');
      // (Every hold that stands is the player's — their reading, never a scene that does not end.)
      const players = !playerCanAnswerNow() ? undefined : playersOwnAll(holds);
      keepPlayersTime(at, players);
      if (players === undefined) {
        ownMs += at - last;
      }
      last = at;
      if (set !== playing) {
        playing = set;
        deadline = Math.min(hard, Math.max(deadline, ownMs + budgetMs));
        cardReactionState.waitsOut = set;
        wait?.update(set);
      }
      if (typeof performance !== 'undefined' && ownMs > deadline) {
        wait?.ceiling(undefined, endedByBudget(budgetMs, ownMs, {deadline, hard}));
        return;
      }
      // (The line names what it waited for — a ceiling that says only «every hold» sends its reader to reproduce it.)
      wait ??= beginCeilingWait({
        id: 'card-reaction:blocking-quiet', owner: 'cardReactionDirector', what: 'every blocking animation hold released', maxMs: hard,
        detail: set,
      });
      wait.heldByPlayer(players);
      yield* run.step(nextPaintedFrame());
    }
  } finally {
    // (A run the cut ended writes nothing — the cut cleared it.)
    if (run.stands()) {
      cardReactionState.waitsOut = '';
    }
    closeReactionWait(wait, run);
  }
}

/** Every hold given waits for the player right now — their reasons, joined — or `undefined` when one is a motion. */
function playersOwnAll(holds: ReadonlyArray<string>): string | undefined {
  const reasons: Array<string> = [];
  for (const label of holds) {
    const why = holdHeldForPlayerNow(label);
    if (why === undefined) {
      return undefined;
    }
    reasons.push(`${label}: ${why}`);
  }
  return reasons.length === 0 ? undefined : reasons.join(' · ');
}

/**
 * THE SITTING'S OWN BEATS FIRST (TR78's regression run, 2026-10-28): a record of the sitting's response nobody's wave
 * declared — the ruling Greens' M€ for the winner's TR step (the summary's `agenda` carries no answer, so ПОВЕСТКА cannot
 * fly it attached the way a card's walk does) — rises at the rail's edge only once the sitting's own beats have played,
 * never INTO them: the generic blocking wait above is capped at 12 s and a sitting (the verdict's read, ПОВЕСТКА,
 * ПОДДЕРЖКА, ПРИНЯТИЕ, НАГРАДА) runs longer, so the charter rose BESIDE the plaque's own chip of the reward wave
 * (`console-parliament-sitting-reward` RX05).
 *
 * READ OFF THE SITTING'S WALK, NEVER ITS LABELS (#260): a hold label stands only while a stage plays, and the sitting
 * has gaps with none — between two stages, and its trip to the board for the law's own story; the chain rose in such a
 * gap and told its answer under the returning sitting's reward and results. «The sitting still owes beats» is the walk's
 * own answer (`parliament/sittingWalkOwed.ts`), from the response that carries the sitting to its last page played; a
 * stage label playing still counts. And it is asked BEFORE the generic blocking wait, so that wait's budget is never
 * spent on the sitting. Only a chain the sitting CAUSED waits (its records' root is the political phase). Its budget runs
 * from the walk's last step on its own clock, which stands still while the sitting waits for the PLAYER (the wait is then
 * theirs: the hold claims no feed, the node says who holds it); a walk that never says its end ends on the hard bound.
 */
function* waitSittingQuiet(run: ReactionRun, yieldToOthers = true): RunBody<void> {
  const now = (): number => typeof performance === 'undefined' ? 0 : performance.now();
  // ITS OWN CLOCK RUNS ONLY WHILE THE SITTING MOVES OR SHOULD: the player's time (the plate, a question it does not host,
  // its stage folded, a card it drew standing for the take — `sittingAwaitsPlayer`, asked only while nothing of the sitting
  // plays but what waits for the player, and only while the player can answer) is the player's. The budget runs from the
  // walk's last step (a stage begun, a label set, the trip to the board left or come back, the end said), under a hard
  // bound of its own time. (Only a run the sitting's records alone fill stands here — `runStandalone`.)
  const budgetMs = motionCeilingMs(SITTING_STEP_MAX_MS);
  const hard = motionCeilingMs(SITTING_QUIET_MAX_MS);
  let ownMs = 0;
  let deadline = budgetMs;
  let last = now();
  let step = '';
  let wait: CeilingWait | undefined;
  const sittingLabels = (): Array<string> => activeAnimationHoldLabels().filter((label) => label.startsWith('parliament-sitting:'));
  const sittingPlays = (): boolean => sittingStillOwesBeats() || sittingLabels().length > 0;
  // (A record the sitting did not cause, arriving meanwhile, ends this wait: the run yields to a run that tells it at once.)
  const othersQueued = (): boolean => yieldToOthers && queuedEntries().some((entry) => !sittingCaused(entry));
  try {
    while (sittingPlays() && !othersQueued()) {
      const at = now();
      const labels = sittingLabels();
      // (Nothing of the sitting plays but what waits for the player — a hold that owns the player's time is no motion.)
      const moving = labels.length > 0 || blockingHoldsPlaying().some((label) => holdHeldForPlayerNow(label) === undefined);
      const players = moving || !playerCanAnswerNow() ? undefined : sittingAwaitsPlayer();
      keepPlayersTime(at, players);
      if (players === undefined) {
        ownMs += at - last;
      }
      last = at;
      const moved = `${labels.slice().sort().join('+')}|${sittingWalkProgress()}|${players === undefined ? 'own' : 'player'}`;
      const detail = labels.join('+') || (players ?? 'the walk has not played its last page');
      if (moved !== step) {
        step = moved;
        deadline = Math.min(hard, Math.max(deadline, ownMs + budgetMs));
        wait?.update(detail);
      }
      if (typeof performance !== 'undefined' && ownMs > deadline) {
        wait?.ceiling(undefined, endedByBudget(budgetMs, ownMs, {deadline, hard}));
        return;
      }
      // (`waitingOnOther` stands through the player's time too — every wait that holds on the player keeps it: the table's
      // answer is never told as on stage while the chain waits, `cardReactionTellsTableAnswer`.)
      cardReactionState.waitingOnPlayer = players ?? '';
      cardReactionState.waitingOnOther = true;
      wait ??= beginCeilingWait({
        id: 'card-reaction:sitting-quiet', owner: 'cardReactionDirector', what: 'the beats of the sitting played', maxMs: hard,
        detail,
      });
      wait.heldByPlayer(players);
      yield* run.step(nextPaintedFrame());
    }
  } finally {
    // (The next wait starts from the same state as before this one — the table's answer is told while nothing else waits.)
    cardReactionState.waitingOnOther = false;
    cardReactionState.waitingOnPlayer = '';
    closeReactionWait(wait, run);
  }
}

/**
 * THE HYDRONETWORK'S OWN STORY FIRST (iteration 6 — the owner, 2026-10-27: «после результата»): an advance's commit is
 * the marker's glide onto the stage, a traversal's legs, the terminal ceremony — and its reward wave, which
 * `waitRewardPayoutQuiet` above already waits out — and only THEN the table's answer to that reward (the ruling Greens'
 * M€ production for a heat production step) rises at the rail's edge: never over the glide, never over the wave. The
 * OPENING of the flow's RESULT stage is deliberately NOT waited for: it opens on the falling edge of the rail's holds,
 * and the chain holds the party's row until its token lands — a wait for `result` was a mutual wait, broken by the bound
 * (the charter rose 13 s into `resolving` on the box). The hydro ceremony's hold is notification-only (the blocking
 * wait above never sees it), so the flow's own facts are asked. Bounded like the blocking wait.
 * …BUT ONCE THE RESULT STANDS, IT IS WAITED THROUGH (CI 2026-11-05, `console-delta-surge` · `console-hydro-copied-tile`):
 * the traversal's own term falls on the very edge that opens the result, so the chain rose 10–17 ms after it — at the
 * opening's centre, OVER the summary — and the result's read hold ran out under the reaction (a press during the stop
 * used to hurry the chain out of the way first; PL-1799 rightly stopped that). Past that edge nothing of the flow waits
 * for the chain any more — the result ends on its own hold — so this is no mutual wait: the answer rises after the result.
 */
function* waitHydroStoryQuiet(run: ReactionRun): RunBody<void> {
  const clock = (): number => typeof performance === 'undefined' ? 0 : performance.now();
  let turn: HydroStoryTurn | undefined;
  let wait: CeilingWait | undefined;
  const busy = (): boolean => hydroFlowState.commit !== undefined &&
    (hydroFlowState.commit.phase === 'moving' || hydroFlowState.commit.phase === 'result' || isHydroMarkerActive() ||
      hydroTraversalPending() || hydroFlowState.ceremonyActive || hydroCeremonyOwed());
  // WHO IS WAITED FOR. A traversal PARKED on an interactive stop (`hydroTraversalPaused` — resumed only by the answer,
  // never a timeout) is the player's time: the story is «busy» for as long as they think, and the chain's bound over
  // it is its honest end by its nature — past it the chain plays beside the stop. Named so, like the decision at the
  // centre; it was «the hydronetwork story did not come in 12 s», a defect, in every flow whose stage asks something
  // (the whole suite on CI, 2026-11-22: `console-hydro-copied-colony`, `console-hydro-stage-bound-repeat`). A marker
  // gliding, a ceremony, a result still opening are the story's own motion — their bound is a defect's, as before.
  // Each of the two has its OWN clock, as each is a node of its own (`hydroStoryStep`).
  const parked = (): boolean => hydroTraversalPaused() && !isHydroMarkerActive();
  let withPlayer: CeilingWait | undefined;
  try {
    while (busy()) {
      const players = parked();
      const step = hydroStoryStep(turn, {now: clock(), players}, BLOCKING_QUIET_MAX_MS);
      turn = step.turn;
      if (step.overdue) {
        cardReactionState.waitingOnPlayer = '';
        if (players) {
          wait?.end();
          withPlayer?.ceiling();
        } else {
          withPlayer?.end();
          wait?.ceiling();
        }
        return;
      }
      cardReactionState.waitingOnOther = true;
      cardReactionState.waitingOnPlayer = players ? 'the Hydronetwork\'s traversal is parked on a stop the player resolves' : '';
      keepPlayersTime(clock(), players ? 'a stop of the traversal' : undefined);
      if (players) {
        wait?.end();
        wait = undefined;
        withPlayer ??= beginCeilingWait({
          id: 'card-reaction:hydro-stop-answered', owner: 'cardReactionDirector', what: 'the stop of the hydronetwork traversal answered', maxMs: BLOCKING_QUIET_MAX_MS,
          target: 'player', planned: 'the player keeps the traversal parked on its stop — past its bound the chain plays beside it',
        });
      } else {
        withPlayer?.met();
        withPlayer = undefined;
        wait ??= beginCeilingWait({id: 'card-reaction:hydro-story-quiet', owner: 'cardReactionDirector', what: 'the hydronetwork story quiet', maxMs: BLOCKING_QUIET_MAX_MS});
      }
      yield* run.step(nextPaintedFrame());
    }
    cardReactionState.waitingOnPlayer = '';
  } finally {
    closeReactionWait(wait, run);
    closeReactionWait(withPlayer, run);
  }
}

/**
 * A RATING reactor answers the rating's OWN touchdown (TR81 Lotus Innovations — `onIncreaseTerraformRatingByAnyPlayer`):
 * a scale step's TR is the scale-step rating beat's, born on the marker once it has ARRIVED — a NOTIFICATION-ONLY hold
 * the blocking wait above never sees, so the chain rose and paid before its cause had landed.
 *
 * ONE DUE (`ratingTouchdownStep`): on a stage in plain view the touchdown is owed within the blocking bound — past it,
 * a ceiling and a defect. While the player keeps the rating's stage COVERED the wait is the story's own: its due ends
 * it (the rating is applied, the beat goes idle, this loop is over) — the reactor used to run out twenty seconds
 * before that and pay for a rating that had not landed. Each of the two is a node of the wait graph with ITS bound.
 */
/**
 * THE CHAIN WAITS FOR THE BOARD — for a story the BOARD must tell first (the scale step's rating, its token born on the
 * marker): while it does, the chain holds nothing a workspace owes its own leave to. A workspace covering the board
 * (the opening after its last stage) that waited for this chain waited for ITSELF — CI's autopilot on `9b18aa2259`, game
 * 553: Philares' first action raised the oxygen, a rating reactor queued behind the step's TR, the rating's story
 * waited for a board the start covered, and the start's stage would not leave while the chain stood — until the
 * story's 32 s due (`presentation-ledger/story-due`, the foreground's lease over nothing). Read by the start's barrier.
 */
export function cardReactionWaitsForTheBoard(): boolean {
  return cardReactionState.waitsForBoard && cardReactionState.phase === 'waiting';
}

function* waitRatingStoryQuiet(run: ReactionRun): RunBody<void> {
  cardReactionState.waitsForBoard = true;
  try {
    yield* waitRatingStoryLoop(run);
  } finally {
    // (A run the cut ended writes nothing — the cut lowered it.)
    if (run.stands()) {
      cardReactionState.waitsForBoard = false;
    }
  }
}

function* waitRatingStoryLoop(run: ReactionRun): RunBody<void> {
  const clock = (): number => (typeof performance === 'undefined' ? 0 : performance.now());
  let owedSince = clock();
  /** The touchdown owed on a stage in plain view — the reactor's own bound. */
  let wait: CeilingWait | undefined;
  /** The rating's story in its own bounded wait for a covered stage — the bound is the story's due. */
  let withStory: CeilingWait | undefined;
  try {
    while (scaleStepRatingBusy() && standaloneQueue.some((s) => s.group.record.channel === 'tr-increase')) {
      const covered = scaleStepRatingStageCovered() !== '';
      const step = ratingTouchdownStep(owedSince, {now: clock(), covered}, BLOCKING_QUIET_MAX_MS);
      owedSince = step.owedSince;
      if (step.overdue) {
        cardReactionState.waitingOnPlayer = '';
        wait?.ceiling();
        withStory?.end();
        return;
      }
      cardReactionState.waitingOnOther = true;
      cardReactionState.waitingOnPlayer = covered ? 'the rating\'s stage is covered — its story keeps its own due' : '';
      keepPlayersTime(clock(), covered ? 'the rating\'s stage is covered' : undefined);
      if (covered) {
        wait?.end();
        wait = undefined;
        // What covers the rating's stage, and how many rating reactions stand behind its touchdown.
        const standing = `${scaleStepRatingStageCovered()} · ${standaloneQueue.filter((s) => s.group.record.channel === 'tr-increase').length} tr-increase reactions owed`;
        withStory ??= beginCeilingWait({
          id: 'card-reaction:rating-story-covered', owner: 'cardReactionDirector', what: 'the due of the rating\'s own story (its stage is covered)',
          maxMs: SCALE_STEP_STAGE_DUE_MS + STORY_TELLING_GRACE_MS + BLOCKING_QUIET_MAX_MS,
          detail: standing,
        });
        withStory.update(standing);
        // (The rating's own clock stops under the player's screen — `boardStoryStage.ts` — and so does this node's.)
        withStory.heldByPlayer(boardOutOfViewForStory());
      } else {
        withStory?.met();
        withStory = undefined;
        wait ??= beginCeilingWait({id: 'card-reaction:rating-story-quiet', owner: 'cardReactionDirector', what: 'the touchdown of the scale rating', maxMs: BLOCKING_QUIET_MAX_MS});
      }
      yield* run.step(nextPaintedFrame());
    }
    cardReactionState.waitingOnPlayer = '';
  } finally {
    closeReactionWait(wait, run);
    closeReactionWait(withStory, run);
  }
}

/**
 * THE STAGE IS A HOST'S WHILE ITS FLIGHT STANDS (P82 · H5/H7): the chain's slots and a host flight's slots are the same
 * boxes, so the chain (and a rival after it) waits for the host's faces to let go — bounded like the blocking wait.
 */
function* waitAttachedQuiet(run: ReactionRun): RunBody<void> {
  const started = typeof performance === 'undefined' ? 0 : performance.now();
  let wait: CeilingWait | undefined;
  try {
    while (flightsOnStage.size > 0) {
      if (typeof performance !== 'undefined' && performance.now() - started > BLOCKING_QUIET_MAX_MS) {
        wait?.ceiling();
        // (The chain takes the stage from a flight its host never let go: such a flight has no say in the phase any more.)
        flightsOnStage.forEach(leaveReactionPhase);
        return;
      }
      cardReactionState.waitingOnOther = true;
      wait ??= beginCeilingWait({
        id: 'card-reaction:attached-quiet', owner: 'cardReactionDirector', what: 'the host flight letting the stage go', maxMs: BLOCKING_QUIET_MAX_MS,
        detail: `${flightsOnStage.size} host flight(s) standing on the stage`,
      });
      yield* run.step(nextPaintedFrame());
    }
  } finally {
    closeReactionWait(wait, run);
  }
}

/** A decision surface stands at the centre (a drawn card to take, a deck pick). */
function decisionStands(): boolean {
  const el = document.querySelector<HTMLElement>(DECISION_SURFACES);
  if (el === null) {
    return false;
  }
  const r = el.getBoundingClientRect();
  return r.width > 2 && r.height > 2;
}

/**
 * A REACTOR'S OWN PLACE IS ARRIVING (PL-1098 — TR84 Titan Holdings answers its own play in the SAME response that seats
 * it and opens the solo colony step): its face is mounted but still under the deal's hold. The chain waits for the
 * landing — bounded; past the bound the reactor rises at the stage as before — so it lifts IN its place and its tokens
 * find their capsule (one physical card, law 3).
 */
function* waitPlaceArrival(run: ReactionRun, card: CardName): RunBody<void> {
  const arrival = yield* run.step(awaitArrivingFace({
    find: () => findReactorPlace(card),
    live: () => reactorPlaceArriving(card),
    // Nothing arriving any more is the stage's at once; a run that was cut is no longer this question's.
    over: () => !run.stands() || !reactorPlaceArriving(card),
    budgetMs: PLACE_ARRIVAL_WAIT_MS,
    ceilingMs: PLACE_ARRIVAL_CEILING_MS,
    node: {id: 'card-reaction:place-arrival', owner: 'cardReactionDirector', what: 'the landing of the reactor in its place'},
    abandoned: () => !run.stands(),
  }));
  if (arrival.late) {
    noteTransferTrail('reaction:place-late', {card});
  } else if (arrival.waited) {
    noteTransferTrail('reaction:place-landed', {card});
  }
}

/** One reactor face's arrival, waited for (`awaitArrivingFace`). */
export type ArrivingFaceWait<T> = {
  /** The face standing in its place — once it does. */
  find: () => T | undefined,
  /** Its arrival is LIVE right now: a deal still carrying it in (its hold), an entrance still running on it. */
  live: () => boolean,
  /** The wait is over with no face (its run is gone; for a place that must be arriving, nothing arrives any more). */
  over: () => boolean,
  /** The budget — from the last moment the arrival was live (from the start, before it ever was). */
  budgetMs: number,
  /** The hard ceiling, from the start: an arrival that never ends. */
  ceilingMs: number,
  /** The wait's node of the wait graph, once it has to wait (bound: the ceiling; a ceiling hit is said). */
  node: {id: string, owner: string, what: string},
  /** An `over` that means «the run is gone» (the node is abandoned, not met). */
  abandoned?: () => boolean,
  /**
   * WHY THE FACE IS NOT THERE, right now (one phrase, no parentheses) — kept on the wait's node and named by its
   * ceiling line: a ceiling that says only «did not come» sends its reader to guess.
   */
  whyNot?: () => string,
};

/**
 * A REACTOR'S FACE THAT IS ARRIVING (PL-1098), waited for on the probe tick — resolves the face `find` found, or none
 * (`late` past the bound). The budget counts from the last moment the arrival was LIVE, never from the question
 * (FLAKE ZERO Ф4, class N): 2.4 s counted from the question ran out under a deal a slow frame had stretched, and the
 * reactor rose at the stage — a second instance of a card that was about to stand in its place, or a token with no
 * face to come out of. The ceiling bounds an arrival that never ends (a hold nobody lets go). Both the chain's own
 * place wait and the start's corporation face (`ConsoleStartScene`) stand on it. A PURE WAIT: its body asks `find` /
 * `live` / `over` and keeps its own node — it acts on nothing; a caller of the chain awaits it through its run (and
 * hands an `over` that ends it with the run).
 */
export async function awaitArrivingFace<T>(spec: ArrivingFaceWait<T>): Promise<{face: T | undefined, waited: boolean, late: boolean}> {
  const start = flowClock().now();
  const hard = start + Math.max(spec.budgetMs, spec.ceilingMs);
  let deadline = start + spec.budgetMs;
  let wait: CeilingWait | undefined;
  let waited = false;
  for (;;) {
    const face = spec.find();
    if (face !== undefined || spec.over()) {
      if (face === undefined && spec.abandoned?.() === true) {
        wait?.end();
      } else {
        wait?.met();
      }
      return {face, waited, late: false};
    }
    const now = flowClock().now();
    if (spec.live()) {
      deadline = Math.min(hard, Math.max(deadline, now + spec.budgetMs));
    }
    if (now > deadline) {
      // (The budget was to end first: the line says that budget, and how long the wait really stood. After one late
      // frame the hard bound may have passed as well.)
      wait?.ceiling(undefined, endedByBudget(spec.budgetMs, now - start, {deadline, hard}));
      return {face: undefined, waited, late: true};
    }
    waited = true;
    // A wait that has to wait is a node of the wait graph; its ceiling ending it is said (`ceilingWait.ts`).
    wait ??= beginCeilingWait({...spec.node, maxMs: hard - start});
    if (spec.whyNot !== undefined) {
      wait.update(spec.whyNot().replace(/[()]/g, '').slice(0, 300));
    }
    await nextPaintedFrame();
  }
}

/**
 * A reactor never covers a card the player is choosing (the stage is the opening's centre — where a drawn card
 * stands for its take): the chain waits for the decision, bounded — past the bound it plays (the take's press
 * hurries it).
 */
function* waitDecisionClear(run: ReactionRun): RunBody<void> {
  const started = typeof performance === 'undefined' ? 0 : performance.now();
  let wait: CeilingWait | undefined;
  try {
    while (decisionStands()) {
      if (typeof performance !== 'undefined' && performance.now() - started > DECISION_WAIT_MAX_MS) {
        // PAST THE BOUND THE CHAIN PLAYS BESIDE THE DECISION — the design's own step, never a net that caught something
        // (CI's autopilot on `4d74b4f9a0`, game 581: the player read the drawn cards at the centre for six seconds and the
        // wait «ended on its ceiling (planned: …)» — a line for a rule working as written). The wait ends in silence.
        cardReactionState.waitingOnPlayer = '';
        wait?.end();
        return;
      }
      cardReactionState.waitingOnOther = true;
      cardReactionState.waitingOnPlayer = 'the decision at the centre';
      // (WHO IS WAITED FOR: the player, deciding over the card at the centre. The bound is this wait's honest end by its
      // nature — «past the bound it plays»: the chain goes on beside the decision. Said as such, never an event — the
      // seed of the day on CI, 2026-11-18 · `parliament-urban-enacted`, issue #55.)
      wait ??= beginCeilingWait({
        id: 'card-reaction:decision-clear', owner: 'cardReactionDirector', what: 'the decision at the centre taken', maxMs: DECISION_WAIT_MAX_MS,
        target: 'player', planned: 'the player keeps the decision at the centre — past its bound the chain plays beside it',
      });
      yield* run.step(nextPaintedFrame());
    }
    cardReactionState.waitingOnPlayer = '';
  } finally {
    closeReactionWait(wait, run);
  }
}

/**
 * A REACTION PAID ONTO A CARD THAT CANNOT BE SEEN: every token it bears lands on a card, and neither that card's capsule nor
 * its satellite is painted — the satellite stands with the board alone, so any workspace takes it away.
 */
function landsNowhere(entry: Standalone): boolean {
  // (A page that lays nothing out paints no place at all: the wait would stand as long as anything covers the board — the bottle's opening, game 315012. Asked
  // of the page itself: a replay with a layout of its own has places, and the wait for them is what it proves.)
  return document.body.getBoundingClientRect().width > 0 && entry.held.length > 0 && entry.held.every((spec) => spec.channel === 'card-resource') &&
    entry.held.some((spec) => !transferHomePainted(spec));
}

/**
 * …IT WAITS FOR THE PLACE, NEVER PLAYS TO NOBODY. Medical Institute answered Research's two Science tags under the two drawn
 * cards: six seconds beside the decision, then the Institute rose and its microbes ticked with nowhere to land; and a wait
 * counted from the take ended before the hand workspace had let the board back (E2E 2026-12-25, both times). The wait is
 * bound to its event — the place painted. No number of the rail waits with it (such an entry holds none: a record that pays
 * the rail is played at once, and this one stays queued for a run of its own). What the player keeps over the board is their
 * time; what is the game's own is bounded, and then the chain plays and says what was not seen. Meanwhile the chain says it
 * waits for the BOARD (`cardReactionWaitsForTheBoard`): no workspace owes its leave to it, or each would wait for the other.
 */
function* waitPlaceToLand(run: ReactionRun, forSitting: boolean): RunBody<void> {
  const clock = (): number => (typeof performance === 'undefined' ? 0 : performance.now());
  const placeless = (): boolean => {
    const mine = standaloneQueue.filter((entry) => sittingCaused(entry) === forSitting);
    return mine.length > 0 && mine.every(landsNowhere);
  };
  let wait: CeilingWait | undefined;
  let last = clock();
  let ownMs = 0;
  try {
    while (placeless()) {
      const players = decisionStands() ? 'the decision at the centre' : boardStoryHeldByPlayer();
      const now = clock();
      // (The player's time stops the count, it does not begin it again: the wait's own node counts the same.)
      ownMs += players === undefined ? now - last : 0;
      last = now;
      keepPlayersTime(last, players);
      if (ownMs > motionCeilingMs(BLOCKING_QUIET_MAX_MS)) {
        // The place never came. The chain plays, and each token says itself that it had nowhere to land (`token:card-reaction`):
        // the loss has its teller, the wait adds no second line.
        noteTransferTrail('reaction:place-never-came', {cards: standaloneQueue.map((entry) => entry.group.card)});
        return;
      }
      cardReactionState.waitsForBoard = true;
      cardReactionState.waitsForPlace = true;
      cardReactionState.waitingOnOther = true;
      cardReactionState.waitingOnPlayer = players ?? '';
      wait ??= beginCeilingWait({
        id: 'card-reaction:place-to-land', owner: 'cardReactionDirector', what: 'the card its tokens land on, or its satellite, on screen',
        maxMs: motionCeilingMs(BLOCKING_QUIET_MAX_MS),
      });
      wait.heldByPlayer(players);
      yield* pacedWait(run, PLACE_LOOK_MS); // (five looks a second, never one a frame of a long read)
    }
  } finally {
    // (A run the cut ended writes nothing — the cut lowered them.)
    if (run.stands()) {
      cardReactionState.waitsForBoard = false;
      cardReactionState.waitsForPlace = false;
      cardReactionState.waitingOnOther = false;
      cardReactionState.waitingOnPlayer = '';
    }
    closeReactionWait(wait, run);
  }
}

/**
 * THE RIVALS' TURN — after the viewer's own chain: each rival reactor in the records' order rises at the stage a step
 * smaller under its seat's caption (the intake plaque opened first — EXPECTING), its tokens born on its effect row
 * land on the plaque's number (the chip's dot when no plaque is painted), the plaque ticks and folds, the face
 * recedes. Nothing of the viewer's is held.
 */
function* playRivals(run: ReactionRun, forSitting: boolean): RunBody<void> {
  for (;;) {
    // (The rivals of THIS run's kind, in their order — the other kind's stay queued for their own run, #260.)
    const at = rivalQueue.findIndex((entry) => sittingCaused(entry) === forSitting);
    if (at < 0) {
      break;
    }
    const entry = rivalQueue.splice(at, 1)[0];
    yield* waitAttachedQuiet(run);
    const t = tempoFor(1);
    if (!setReactionPhase(run, 'rising')) {
      return;
    }
    cardReactionState.chain = {cards: [entry.group.card], landed: 0, summarized: [], seats: 1, pace: 1};
    const risen = yield* riseAndPayRival(run, entry, t);
    if (risen === undefined) {
      return;
    }
    // (The settle beat and the recede are the run's — the rival twin of the box's game 3025's road: a cut inside the
    // beat ends the rival here, and nothing recedes after it.)
    yield* pacedWait(run, t.settleMs);
    yield* recede(run, risen);
  }
}

/**
 * A rival's reactor brought forward and its tokens flown onto its seat's plaque — the plaque the run opened folds after
 * them, or at the cut. `undefined`: the phase's writer refused the run.
 */
function* riseAndPayRival(run: ReactionRun, entry: Rival, t: ReactionTempo): RunBody<Risen | undefined> {
  // The plaque reads STOCK (its items are a resource and a count); a production step lands on the chip's dot itself,
  // its token wearing the production frame — never a plaque that would print a step as money.
  const stock = entry.specs.filter((spec) => spec.channel === 'stock');
  try {
    if (stock.length > 0) {
      yield* run.step(openSeatIntake(entry.owner, stock));
    }
    const risen = yield* rise(run, entry.group, 0, undefined, {
      slots: stageSlotsFor(1, REACTION_RIVAL_SCALE),
      model: seatModelOf(lastView, entry.owner, entry.group.card),
      caption: seatCaptionOf(lastView, entry.owner),
      cause: causePlateFor(entry.group),
      readMs: t.holdMs + TRANSFER_POP_MS,
    });
    yield* run.step(nextPaintedFrame());
    yield* pacedWait(run, t.holdMs);
    if (!setReactionPhase(run, 'paying')) {
      return undefined;
    }
    const tokens = entry.specs.flatMap((spec) => reactionTokensOf(spec));
    const origins = bornOfTheReactor(risen, tokens);
    if (risen.face === undefined) {
      noteDegrade(`${entry.group.card}: no face to be born on`);
    }
    yield* run.step(runToldTransfers(REACTION_TOKEN_STORY, `${entry.owner} · ${entry.group.card}: ${tokens.map(railRowKey).join(', ')}`, {
      specs: tokens, source: {}, origins, arrival: 'auto', pace: 1 / paceNow(),
      destinationOf: (spec) => (spec.channel === 'stock' ? seatIntakeEnd(entry.owner, spec.resource) : undefined) ?? seatChipFallbackEnd(entry.owner),
      // (The plaque ticks for the RUN — a token of a cut run that lands later moves no number.)
      onArrive: run.hook((spec: ResourceTransferSpec) => {
        if (spec.channel === 'stock') {
          acceptSeatIntake(entry.owner, spec);
        }
      }),
      onDegrade: run.hook((spec: ResourceTransferSpec, why: string) => noteDegrade(`${entry.group.card}: ${spec.resource} ${why}`)),
    }, reactionStage(run)));
    return risen;
  } finally {
    // (A release: the plaque this run opened folds into its chip — after its tokens, or at the cut.)
    if (stock.length > 0) {
      foldSeatIntake(entry.owner);
    }
  }
}

// ── HURRY / CUT / ABORT ────────────────────────────────────────────────────

/**
 * A REACTION STANDS ON SCREEN — a face lifted in its place or seated at the stage (never a warm face: it is painted
 * invisible). What a press may hurry; a chain with none is still owed, not playing (P64 · PL-1799).
 */
function reactionOnStage(): boolean {
  return liveRisen.size > 0 || cardReactionState.faces.some((f) => f.warm !== true);
}

/**
 * A PRESS or a NAVIGATION while reactions play (the owner, 2026-10-27): the FIRST hurry is a PACE — what is left plays
 * at `REACTION_HURRY_PACE` (the read beats shorten, the tweens in flight speed up, every face still rises, every
 * token still flies); the SECOND completes at once (`cutCardReactions`). The hosts' own holds are theirs.
 */
export function hurryCardReactions(reason = 'press'): void {
  if (cardReactionState.phase === 'idle' && standaloneQueue.length === 0 && rivalQueue.length === 0) {
    return;
  }
  const at = typeof performance === 'undefined' ? 0 : performance.now();
  if (reason === 'press') {
    lastPlayerPressAt = at;
  } else if (reason === 'navigation' && at - lastPlayerPressAt > HURRY_REPEAT_WINDOW_MS) {
    // THE PRODUCT MOVED THE SCREEN, NOT THE PLAYER (P64 · PL-1799): a sitting that steps out to the board for a scale's
    // story and comes back, a door the server's next phase opens — no press of the player's made that navigation, so it
    // is nobody's hurry. Counted, it spent the chain's one pace and the player's next press (the sitting's «adjourn»)
    // CUT the card's answer mid-flight. A navigation the player made rides their press (the same gesture).
    noteTransferTrail('reaction:hurry-ignored', {reason: 'navigation:product', phase: cardReactionState.phase});
    return;
  }
  // NOTHING ON STAGE, NOTHING TO HURRY (P64 · PL-1799 — judged by a FACE, never by the phase word: `rising` is written when
  // the chain is PLANNED, before any face is seated): a chain still WAITING (a sitting's beats, a decision standing, the
  // rating's story, the cause's own scene) shows the player nothing, so a press then answers the surface the chain waits
  // FOR — the sitting's gates, the decision — never the reaction. Counted, it hurried the chain unseen and the next
  // press CUT it before it rose: a card's answer on the sitting ticked with no story. The waits stay bounded
  // (`SITTING_QUIET_MAX_MS`, `BLOCKING_QUIET_MAX_MS`, the hold registry's ceiling), so nothing can hang on this.
  if (!reactionOnStage()) {
    if (hurryIgnoredEpoch !== chainRuns.generation()) {
      hurryIgnoredEpoch = chainRuns.generation();
      noteTransferTrail('reaction:hurry-ignored', {reason, phase: cardReactionState.phase});
    }
    return;
  }
  const now = typeof performance === 'undefined' ? 0 : performance.now();
  if (hurried && hurriedEpoch === chainRuns.generation()) {
    if (now - hurriedAt < HURRY_REPEAT_WINDOW_MS) {
      return; // the same gesture (a press that opened a sheet reports twice)
    }
    cutCardReactions(`${reason}${SKIPPED}`);
    return;
  }
  hurried = true;
  hurriedEpoch = chainRuns.generation();
  hurriedAt = now;
  cardReactionState.hurried = true;
  paceReactorTweens(REACTION_HURRY_PACE);
  noteTransferTrail('reaction:hurry', {reason, phase: cardReactionState.phase});
}

/**
 * Whatever is still owed ticks at once, the faces let go — a second hurry, the ceiling, a teardown. EVERY RUN OF THE
 * CHAIN ENDS HERE (A CUT RUN NEVER ACTS AGAIN — the box's game 3025): a wait it stands in never comes back to its body,
 * a turn it scheduled never comes, a place waiting for it is told; what follows is the cut's own synchronous half —
 * the rows released, the lifted faces settled ONCE, the stage cleared.
 */
export function cutCardReactions(reason = 'cut'): void {
  if (cardReactionState.phase === 'idle' && standaloneQueue.length === 0 && rivalQueue.length === 0 && chainRuns.standing().length === 0) {
    return;
  }
  noteTransferTrail('reaction:cut', {reason, phase: cardReactionState.phase});
  chainRuns.cut(reason);
  // (The yields' count goes with the runs it counted — a cut between a yield and the plain run's take never leaves it.)
  cardReactionState.sittingYields = 0;
  // The queue AND the batch in flight: a step still waiting for its rise would otherwise keep its rows held for good.
  for (const entry of [...running.splice(0), ...standaloneQueue.splice(0)]) {
    entry.held.splice(0).forEach((spec) => releasePanelRewardHold(spec));
  }
  rivalQueue.splice(0);
  // A face lifted IN ITS PLACE is never left raised by a cut: it settles (the card is the player's own object on screen).
  // THE DECLARATION OF A LIFT ENDS WITH ITS SETTLE (LAW C — CI's game 599, #199: the autopilot's B «Свернуть» — a hurry,
  // then this cut — during Poseidon's opening colony): the settle is a tween, the face wears its lift until it ends, and
  // the declarations were dropped below in this very half — the witness read the chain's own face as a lift nobody
  // declared, `foreign-face:Poseidon ×2`. Each settle takes its declaration with it; `clearDeclaredReactors` leaves it.
  for (const r of liveRisen.values()) {
    if (r.via === 'place' && r.emergence !== undefined) {
      void noteReactorSettling(r.key, r.emergence.settleTarget(r.group.card));
    }
  }
  liveRisen.clear();
  seatsClaimed.clear();
  flightsOnStage.clear();
  killReactorTweens();
  unseatAllReactors();
  // (The chain's STANDING reactors — a face a settle above is bringing down stays its settle's.)
  clearDeclaredReactors();
  hurried = false;
  cardReactionState.hurried = false;
  cardReactionState.waitsForBoard = false;
  cardReactionState.waitsForPlace = false;
  cardReactionState.waitingOnOther = false;
  cardReactionState.waitingOnPlayer = '';
  cardReactionState.waitsOut = '';
  phaseOfRun.clear();
  playersTime = undefined;
  cardReactionState.phase = 'idle';
}

/** The ceiling / a teardown: everything held here ticks, the faces leave, nothing can hang. */
export function abortCardReactions(): void {
  cutCardReactions('abort');
  attached = [];
  reservations.clear();
}

/** Test-only reset. */
export function resetCardReactions(): void {
  abortCardReactions();
  lastPlayerPressAt = Number.NEGATIVE_INFINITY;
  claimedSeqs.clear();
  seedBlockOpen = false;
  takeDeclaredAnswers();
  unseatAllReactors();
  cardReactionState.chain = undefined;
  cardReactionState.degraded = undefined;
  cardReactionState.lastWallMs = undefined;
  cardReactionState.runs = 0;
  cardReactionState.sittingYields = 0;
}

/** The answer's beat after the cause (re-exported for the hosts' own waits). */
export const REACTION_ANSWER_GAP_MS = TOUCHDOWN_TICK_GAP_MS;
