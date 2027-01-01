/*
 * CONSOLE PLAYED-CARD HERO — the animation TRANSACTION behind the signature
 * "the card physically lands on my tableau" scene (console-native only).
 *
 * The gate follows the established trade-fleet / hydro-marker contract, byte
 * for byte in spirit:
 *
 *   ConsoleShell ARMS the transaction at submit time (armPlayedHero — BEFORE
 *   the batch POST; nothing visual happens yet), WaitingFor DETECTS it once
 *   per response (detectPlayedHero — consumes the arm, and VERIFIES the
 *   server actually put the card into the tableau: no server success → no
 *   scene, ever), HOLDS the commit through the pre-commit half of the scene
 *   (await runPlayedHero — lift → overlay swap → hero arc → landing), then
 *   COMMITS the authoritative view (delta-chips fire HERE, strictly after
 *   touchdown — the chip gate IS the commit hold, the project idiom), and
 *   finally endPlayedHero() plays the post-commit half (frame-perfect proxy →
 *   real-slot swap, the result beat, the auto-close). abortPlayedHero() is
 *   wired into every error path and a safety timer — the gate can never hang
 *   and a failed play never leaves a ghost card or a stuck lock.
 *
 * Ownership map:
 *   - phases / geometry / speed profile → playedHeroModel (pure, tested);
 *   - GSAP work on the proxy            → playedHeroDirector;
 *   - the fixed proxy stage             → ConsolePlayedHeroLayer.vue;
 *   - the reserved slot + reveal        → ConsolePlayedOverlay (hero props);
 *   - composer close / table open      → ConsoleShell watchers on `phase`.
 *
 * TWO SCENERIES, one transaction (`host`, decided at arm):
 *   - 'overlay'   — the standalone table opens over the board (a play with
 *     no workspace behind it: the playFromHand band, the start scene, or a
 *     manually-open table);
 *   - 'workspace' — the CARD PLAY WORKSPACE final stage: the hand workspace
 *     never closes, its right zone becomes the EMBEDDED «Разыграно»
 *     (ConsolePlayedLandingStage inside the composer), the card is laid onto
 *     its real pile INSIDE the same frame, and the workspace folds to the
 *     board only after the result beat. The external overlay never opens.
 */

import {afterAnswer} from '@/client/console/session/pressState';
import {reactive, nextTick, shallowRef} from 'vue';
import {pageErrorLine, reportDiagnosticError} from '@/client/diagnostics/diagnosticsCapture';
import {CardName} from '@/common/cards/CardName';
import {CardModel} from '@/common/models/CardModel';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {changeFeedbackManager} from '@/client/components/feedback/changeFeedbackManager';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {conUiScale} from '@/client/console/consoleLayoutProfile';
import {CARD_NATURAL_W} from '@/client/console/cardDeal/cardDealModel';
import {liveMotionsOf, restingRectOf} from '@/client/console/cardFlight/landingRect';
import {preloadPremiumCardArt} from '@/client/cards/cardArt';
import {taskFor} from '@/client/console/consoleTaskRouter';
import {
  HeroRect, PlayedHeroPhase, planHeroPath,
  HERO_LIFT_MS, HERO_FLIGHT_MS, HERO_LAND_MS, HERO_CLOSE_MS,
  HERO_RESULT_PAUSE_MS, HERO_REDUCED_MS, HERO_REDUCED_PAUSE_MS, HERO_SAFETY_TIMEOUT_MS,
} from '@/client/console/played/playedHeroModel';
import {
  placeHeroProxy, playHeroLift, playHeroFlight, playHeroReducedHop, disposeHeroProxy, glideHeroOnto, hideHeroProxyNextFrame, heroPoseNextFrame,
  killHeroTweens, HeroStageEls,
} from '@/client/console/played/playedHeroDirector';
import {
  abortResourceTransfers, beginPanelRewardHold, declareHeldAnswers, giveAnswerUp, registerAnswerHost, releasePanelRewardHold,
  resetCardResourceLandings, noteCardResourceLanding,
  cardResourceLanded, surfaceClear, noteTransferTrail, transferHomePainted,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {
  RATING_RAIL_KEY,
  ResourceTransferSpec, TRANSFER_BEAT_MS, TRANSFER_READ_MS, TRANSFER_RESIDUAL_PAUSE_MS, transferFlightBudgetMs, transferWaveDelayMs,
} from '@/client/console/resourceTransfer/resourceTransferModel';
import {
  abortPlayedCardReturns, capturePlayedCardReturnSource, hasPendingPlayedReturns, runPlayedCardReturns,
} from '@/client/console/played/playedCardReturn';
import {PlayReaction, splitPlayRewards, cardTargetGroups, receiveSteps, ReceiveStep} from '@/client/console/played/receivingStageModel';
import {abortCardReceive, cardReceiveActive, cardReceiveState, runCardReceive} from '@/client/console/cardReceive/cardReceiveDirector';
import {scaleStepsMade} from '@/client/console/scaleStepReward/scaleStepsMade';
import {RailAnswerCause, RailAnswerFlight, RailReward, SCALE_RATING_ICONS, flyRailReward, railRewardPending, RailRelease, releaseRailReward, seedRailReward, verifyRailReward} from '@/client/console/resourceTransfer/railReward';
import {ReactorEmergence, cardReactionAnswerFlight, composeAnswerFlights, markReactionCause, reactionDeclarationBlock} from '@/client/console/cardReaction/cardReactionDirector';
import {resolveEffectIconEnds} from '@/client/console/cardReaction/effectIconEnds';
import {TOUCHDOWN_TICK_GAP_MS, TransferEnd, TransferEndLike, railRowKey} from '@/client/console/resourceTransfer/resourceTransferModel';
import {bareWildIcons, centreEndOf, iconNeedlesFor, resolveActionCommitAnchors, resolvePlayGainIconEnds, resolveSpendIconEnds, wildChosen} from '@/client/console/consoleActionCommitMotion';
import type {PlayCardPrice} from '@/client/console/consoleActionCommit';
import {firstVisibleEnd} from '@/client/console/resourceTransfer/transferEndVisible';
import {polled} from '@/client/console/kernel/flowScope';
import {flowClock} from '@/client/console/kernel/flowClock';
import {declareStory} from '@/client/console/story/storyBook';
import {runToldTransfers} from '@/client/console/resourceTransfer/toldTransfers';
import {notePlayGains, suspectUntold} from '@/client/console/resourceTransfer/oneTeller';
import {paidOnRow} from '@/client/console/resourceTransfer/railTruth';
import {armedEffectsChange, releaseArmedEffectHolds, releaseStagedArmedSpends, settleArmedEffectHolds, shipArmedEffects} from '@/client/console/armedEffectFlight';
import {Tag} from '@/common/cards/Tag';
import {VpShare} from '@/common/game/vpAttribution';
import {claimVpShares, dropVpClaim, flyVpShares, holdsVpShares, releaseVpShares} from '@/client/console/scoreCell/vpShareLedger';
import {beginCeilingWait, raceCeiling} from '@/client/console/waitGraph/ceilingWait';
import {motionBeatGuarantee, motionNetGuarantee, motionSpan, span, whenPainted} from '@/client/console/session/sessionWaits';
import {createFlowRun} from '@/client/console/session/flowRun';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {onPressUnlanded} from '@/client/console/transport/pressUnwind';
import {owedAnswer} from '@/client/console/session/owedAnswer';
import {settleLandingSetupRelease} from '@/client/console/played/landingSetupRelease';

/**
 * The score cell's ledger owner of this scene (TR55 — docs/claude/console/score-cell.md): the played card's own
 * share (its printed VP, a resource the play put on it) flies from its PRINTED badge after the card's own gains; a
 * card the play puts resources on, or wakes, has its share released on the touchdown of its last token.
 */
export const PLAYED_HERO_VP_OWNER = 'played-hero';
/** A card's own play outranks a tile scene of the same response (both may match the card's share). */
const PLAYED_HERO_VP_RANK = 10;

/*
 * THE PLAY's STORIES (FREEZE ZERO, stage 8 — `story/storyBook.ts`): what the card's landing promises the rail, by what
 * is promised. Each is told by its DOOR only today (slice 1b): a part the views did not keep ticks with the commit and is
 * said untold in every build — they were lines behind a build flag. What the play PAYS is told whole (2026-12-25): five
 * prices leave before the card does, and four of them kept «mismatch», «no source», «degraded» in a probe's word alone.
 */
/** The TABLE's answer to the play ON ITS CARDS — the tokens onto the holders' capsules (the rail answer stays the worklist's). */
const PLAYED_ANSWER_STORY = declareStory('token:played-answer', {
  says: 'the table answers the play on its cards: tokens off the answering cards onto the capsules of the cards that hold them',
  witness: 'touchdown',
  measured: true,
});
/**
 * The TABLE's answer to the play ON THE RAIL (PL-035 — a play with no rating to ride: the ruling party's M€, Suitable
 * Infrastructure's). Told by its DOOR only (stage 8, slice 3): a row the views did not keep is suspected and judged at the
 * apply block's end — told by another teller of the response (the card-reaction stage flies a reactor nobody held — P63
 * under Business Empire), or by NOBODY: then said untold.
 */
const PLAYED_RAIL_ANSWER_STORY = declareStory('token:played-rail-answer', {
  says: 'the table answers the play on the rail: an answer token lands on its row a beat after the play\'s own wave',
  witness: 'touchdown',
  measured: true,
});
/** What the landed card GIVES: its gains off its printed icons onto the rail and the cards it feeds. */
const PLAYED_GAIN_STORY = declareStory('token:played-gain', {
  says: 'the landed card pays: its gains leave its printed icons for the rail and the cards it feeds',
  witness: 'touchdown',
  measured: true,
});
/** The play's SHIPMENT — its price off the rail, absorbed into the standing card's printed cost. */
const PLAYED_SHIPMENT_STORY = declareStory('token:played-shipment', {
  says: 'the play ships its price: tokens leave the rail and are absorbed into the printed cost of the standing card',
  witness: 'touchdown',
  measured: true,
});

/** The card's own PRICE paid with more than M€: a resource of a card (a floater of Dirigibles), the alloys of the rail. */
const PLAYED_PRICE_STORY = declareStory('token:played-price', {
  says: 'the card takes its price: tokens leave the pay row or the rail and are absorbed into its printed cost',
  witness: 'touchdown',
  measured: true,
});
/** What the play takes off a card the player CHOSE (TR52 — two data off a rival's census). */
const PLAYED_TARGET_SPEND_STORY = declareStory('token:played-target-spend', {
  says: 'the play takes its price off the chosen card: tokens leave that card and are absorbed into the printed icons',
  witness: 'touchdown',
  measured: true,
});
/** The price of the LAW a card is played through (Live Experiments), before the card's own. */
const LAW_BILL_STORY = declareStory('token:law-bill', {
  says: 'the law takes its price: a token leaves the rail and is absorbed into the law\'s printed cost',
  witness: 'touchdown',
  measured: true,
});

/** Is this share a card row of `cards`? */
function cardShareOf(cards: ReadonlySet<string>): (share: VpShare) => boolean {
  return (share) => share.source.kind === 'card' && cards.has(share.source.card);
}

/** The result beat is SHORT when the server already queued the next decision
 *  — the demonstration yields to the game (spec §13). */
const HERO_RESULT_PAUSE_FOLLOWUP_MS = 220;
/** The RESOLVED-TABLEAU beat of the workspace stage: everything has arrived,
 *  the table stands still, the eye reads the finished state — short. */
const HERO_RESOLVED_BEAT_MS = 260;
/** How long we wait for the table overlay to mount + register its measurer. */
const TARGET_WAIT_BUDGET_MS = 1600;
/** …and the least the FLIGHT still gives a place after a prewarm that spent that budget (a few frames of a mount). */
const TARGET_FLIGHT_FLOOR_MS = 320;
/** A look for the landing place, on the kernel's clock — a frame's length. Re-read, never woken: the place is LAYOUT (the
 *  arm's seat measured at rest) or a plain stack of providers, and no reactive edge says when either changes. */
const TARGET_LOOK_MS = 16;
/** What a registered place's OWN measure may take once it came: its stability loop — at most 30 looks, each a painted
 *  frame or 50 ms on the kernel's clock (the receiving stage, the table's overlay, the start's shelf). */
const TARGET_MEASURE_MAX_MS = 30 * 50;
/** A guarded beat of the hero's director catches its motion up at its budget + this (`playedHeroDirector.guarded`). */
const HERO_BEAT_GUARD_MS = 1200;
/** The lift's source poll (`executeFlight`): at most 26 probe frames, each bounded at 50 ms. */
const HERO_SOURCE_POLL_MAX_MS = 26 * 50;
/** The slack of the flight's bound over the sum of its inner bounds. */
const HERO_FLIGHT_SLACK_MS = 1000;

/**
 * THE BOUND OF THE CARD'S FLIGHT — from the lift's preparation to the touchdown — is the SUM OF ITS OWN INNER BOUNDS
 * (FLAKE ZERO · class N): the source poll, the lift (its guard) beside the target's wait, the arc and landing (its
 * guard), and a slack. It was the motion's length + 3 s, shorter than those bounds together: on a slow renderer the
 * commit gate opened (`runPlayedHero`'s scene safety) or the pay-back's commit half ran (`endPlayedHero`) while the
 * proxy was still in the air — the real card revealed under it. Every inner beat catches its own motion up (law 1), so
 * a bound past all of them can only cut a flight that never ended. Never motion-scaled down.
 */
export function playedHeroFlightBoundMs(): number {
  return HERO_SOURCE_POLL_MAX_MS +
    Math.max(motionCeilingMs(HERO_LIFT_MS) + HERO_BEAT_GUARD_MS, TARGET_WAIT_BUDGET_MS) +
    motionCeilingMs(HERO_FLIGHT_MS + HERO_LAND_MS) + HERO_BEAT_GUARD_MS +
    HERO_FLIGHT_SLACK_MS;
}
/** How long the reward beat waits for the landed card to be PAINTED before it reads it (wall clock, motion-scaled). */
const HERO_PLACE_PAINT_MAX_MS = 1500;
/**
 * How long the hand-over waits for its landing place's own motion to end (`heroPlaceStill` — an embed zone's 260 ms
 * entry, begun a tick before the reveal): a «never happened» ceiling, never the motion's pace.
 */
const HERO_PLACE_STILL_MAX_MS = 1200;

/**
 * THE PICTURE the proxy paints — the premium face's two identity axes that a
 * host may render differently from another (`ConsoleCardFaceLite`'s
 * contract: LITE is a cost budget, never a different picture). A flight
 * leaves wearing the SOURCE's face and lands wearing the DESTINATION's —
 * the swap rides the apex, the card's fastest frame — so the two copies at
 * the handoff are identical by construction.
 */
export type HeroFace = {
  /** The destination grid's quality tier (`pcard--tier-thumb`) vs the
   *  composer's stationary hero (`normal`). */
  lightweight: boolean,
  /** The live model the face draws its service anchors from (the
   *  stored-resource capsule, the discount chip); `undefined` = the printed
   *  name-only face, which is what a name-only host paints. */
  card?: CardModel,
};

/** How the LANDING face is resolved once the server has answered. */
export type HeroLandingFaceSpec = {
  lightweight: boolean,
  /** `'tableau'` — the committed tableau model of the played card (the
   *  receiving stage's capsule-honest face); `'none'` — the destination
   *  paints the name-only face (the start dock, the effect-source seat). */
  model: 'tableau' | 'none',
};

export type PlayedHeroProxy = {
  card: CardName,
  isEvent: boolean,
  rect: HeroRect,
  /** What the proxy paints RIGHT NOW (source face → landing face at the apex). */
  face: HeroFace,
};

/**
 * WHERE the scene presents its tableau:
 *  - 'overlay'   — the classic path: the system opens the standalone
 *    «Разыграно» table over the board (or lands into a manually-open one);
 *  - 'workspace' — the CARD PLAY WORKSPACE path: the hand workspace stays
 *    open, its right context becomes the EMBEDDED «Разыграно» stage, and the
 *    card is laid onto its pile INSIDE the same frame. No external overlay
 *    ever opens; the workspace folds only after the whole episode settles.
 */
export type PlayedHeroHost = 'overlay' | 'workspace';

export const playedHeroState = reactive({
  /** TRUE from arm until finish/abort — the transaction lock. */
  active: false,
  /**
   * THE EVENT'S PAY-BACK BEFORE THE LIFT (P84 · DK), named: '' — none (not an event, or nothing to pay there);
   * `paying` → `paid`; `no-source` / `late` — it could not run there (the landing's half pays off the pile).
   * Published on the hero layer as `data-hero-payback`.
   */
  payback: '' as '' | 'paying' | 'paid' | 'no-source' | 'late',
  phase: 'idle' as PlayedHeroPhase,
  nonce: 0,
  card: undefined as CardName | undefined,
  isEvent: false,
  /** The scenery of this transaction (decided at arm — see PlayedHeroHost). */
  host: 'overlay' as PlayedHeroHost,
  /** The overlay's reserved slot turns visible ONLY here (post-landing). */
  revealed: false,
  /**
   * THE LANDING'S STORY IS TOLD (P72 · CZ): the card is revealed on its place and every beat of its result has played
   * — the gains, the table's answer, the TR and ITS answer — only the reading pause is left. A follow-up the answer
   * already asks (the play's live grant) rises HERE, skipping that pause: never over a token still in the air (P83's
   * order: the TR token, the Greens' M€, THEN the vote), never after a read over an emptied stage (PL-1167).
   */
  told: false,
  /** The SYSTEM-opened table overlay is mounted (play-animation mode).
   *  NEVER true for the 'workspace' host — that is the whole point of it. */
  tableOpen: false,
  /** FALSE ⇔ the player had «Разыграно» open manually — never auto-close it. */
  autoClose: true,
  /** The flying proxy geometry (undefined → no-flight fallback path). */
  proxy: undefined as PlayedHeroProxy | undefined,
  /**
   * TRUE only while the lifted card WAITS for its landing place — the lift is over and the target is not measured yet.
   * The scene's own «I am waiting» (the dead hover a probe budgets), apart from a frame the GPU did not paint during the
   * lift or the arc (PL-625). Published on the hero layer as `data-hero-wait`.
   */
  awaitingTarget: false,
  /**
   * THE SHIPMENT BEAT's outcome, named ('' — the play takes nothing off the
   * rail): `flying` → `flown`, or why it was not shown as promised (`reduced`,
   * `mismatch: …`, `no-source`, `degraded: …`) — the rows ticked with the
   * commit then, honestly late. Read by the e2e probe through the readiness
   * snapshot.
   */
  shipment: '' as string,
  /**
   * THE LAW'S BILL (PL-725 — RX36 Live Experiments: «pay 6 M€ to play a card…»), named: '' — no law paid for this
   * play; `flying` → `flown`; or why its token did not fly (`reduced`, `mismatch: …`, `no-source` — the law's face
   * was not on screen). It departs FIRST: the law's price leaves the rail INTO the law's printed cost, and only then
   * does the card's own shipment and lift begin — the card's price ticks with its landing.
   */
  bill: '' as string,
  /**
   * THE TABLE'S ANSWER ON THE CARDS (К-S1 — PL-124), named: '' — the play woke no holder; `held` — the promised
   * holders verified and held for the beat; `mismatch: …` — a counter that moved otherwise is not flown (it
   * ticked with the commit, honestly late). Read by the e2e probe through the readiness snapshot.
   */
  reactions: '' as string,
  /**
   * THE CARD'S PRICE PAID WITH CARD RESOURCES (PL-163), named: '' — the play paid none; `flying` → `flown`; or why
   * it was not flown (`reduced`, `mismatch: …`, `no-row: <unit>` — the pay row was not on screen, `no-source`).
   */
  price: '' as string,
  /**
   * THE CARD'S OWN PRICE IN ALLOYS (PL-1841 ①), named: '' — the play paid none; `flying` → `flown`; or why it was not
   * flown (`reduced`, `mismatch: …` — the row moved otherwise, `no-source`).
   */
  alloyPrice: '' as string,
  /**
   * THE PRICE OFF A CARD THE COMPOSER CHOSE (PL-268, TR52), named: '' — none; `flying` → `flown`; or why it was not
   * flown (`reduced`, `mismatch: …` — the holder moved otherwise, `no-row` — the target row was not on screen).
   */
  targetSpend: '' as string,
  /**
   * THE PLAY'S CARD PRICE — a discard out of the hand (P86 Unexpected Application: «discard 1 card to …»; PL-1128),
   * named: '' — the play discards nothing before its lift; `leaving` — the pre-selected cards are coming off the dock;
   * `left` — the packet has left (the card lifts now, its landing on the pile runs beside the flight); `late` — the
   * departure did not come within its bound (the card lifts anyway, the pile still takes the packet).
   */
  discard: '' as string,
});

/**
 * THE PLAY'S CARD PRICE (P86, PL-1128 — P68's door carried to the play composer): the departure of a discard the
 * composer pre-selected, handed in by the transport right before the scene runs (`shipPlayDiscard`). The shared
 * discard scene plays it (ONE transaction — the transport's discard gate never plays it twice); the hero only WAITS
 * for its departure as the fourth shipment of `shipPrice`, beside the stock, card and target spends.
 */
let pendingDiscardDeparture: Promise<void> | undefined;
/** The bound of that wait: a departure that never comes never holds the lift (the scene's own net is longer). */
const DISCARD_DEPARTURE_MAX_MS = 4000;

/** The transport hands the play's discard departure to the scene (before `runPlayedHero`). */
export function shipPlayDiscard(departed: Promise<void>): void {
  pendingDiscardDeparture = departed;
}

/** One-shot claim per response (mirrors tradeFleet's `claimed`). */
let claimed = false;
/**
 * THE HERO'S RUN (architecture v2 — PLAN §10 · C4): `scene:played-hero#n` in the session, from the arm (the confirm,
 * before the POST) to the play's end — landed and paid out, refused, aborted. It OWNS the arm's safety and the scene's
 * safety — the gated scene's safety opens the transport's GATE, so it is a guaranteed release of the run; the staged
 * ceremony's aborts, so it is a pacing timer — and when the game screen leaves under it the play is aborted
 * (`orphaned`). The HOLD stays derived from the transaction's state.
 */
const heroRun = createFlowRun('played-hero', {
  // THE FLAG IS THE RUN'S LIFE (`flowRun.ts`) — written nowhere else: it falls with the run, on every path.
  flag: (up) => {
    playedHeroState.active = up;
  },
  orphaned: () => abortPlayedHero(),
});
let cancelArmSafety: () => void = () => {};
let cancelSceneSafety: () => void = () => {};
/** Resolves the WaitingFor commit gate (abort must always free it). */
const runResolve = owedAnswer('played-hero:gate', {orphaned: () => []});
/** Resolves the skippable result beat. */
const pauseResolve = owedAnswer('played-hero:pause', {orphaned: () => []});
/** The server queued a follow-up decision → the result beat shortens. */
let followUpPending = false;
/** The composer card we visually blanked under the proxy (restored on abort). */
let heldSourceEl: HTMLElement | undefined;
/**
 * The play's IMMEDIATE resource gains (composer-extracted from the server
 * preview) — the REWARD BEAT of the scene: once the card has landed and been
 * read, these emerge from it as physical chips and land on the exact left-
 * panel zones; each touchdown releases its metric from the panel reward hold
 * (seeded just before the commit), firing that delta chip at the contact.
 */
let pendingRewards: ReadonlyArray<ResourceTransferSpec> = [];
/** The card's gains are checked against the answer row by row before they are held (`armPlayedHero({rewardsAgainstAnswer})`). */
let rewardsAgainstAnswer = false;
/** The hold was seeded for THIS transaction (the commit path's one-shot). */
let rewardHoldSeeded = false;
/**
 * THE HOLDS THIS SCENE SEEDED AND HAS NOT RELEASED — released one by one at
 * each chip's touchdown, and whatever is left at the beat's end / an abort /
 * the finish. NEVER `clearPanelRewardHold()` here: that drops every hold on
 * the board, including one another flow seeded in the same response for a
 * chip of its own (the Parliament's Agenda walk holds the rating until the
 * marker has reached the step that pays it — TR04; the colony build learned
 * the same lesson). The scene lets go of its OWN and nobody else's.
 */
let heldRewards: Array<ResourceTransferSpec> = [];

/**
 * THE PLAY'S RAIL HALF (PL-001 for plays — `consoleActionCommit.playRailReward`):
 * the branch's DIRECT TR and the table's answer to it, promised at the arm,
 * checked against the two views in the apply block (`railReward.seedRailReward`
 * — a rating that moved otherwise is not held and names itself), flown by the
 * reward beat from the landed card's printed TR — the face-down pile for an
 * event — after the card's own gains, and released by this scene's every
 * ending. The rating, the VP cell derived from it and the table's answer tick
 * on their own touchdowns, never with the commit.
 */
let pendingRail: RailReward | undefined;
/** The rail reward this transaction SEEDED (its owner key) — undefined: nothing of it is held. */
let heldRailKey: string | undefined;
/** The apply block this scene's answers were declared in (`reactionDeclarationBlock`) — its reactor flights ask for that block only (P82 · H1). */
let heroReactionBlock: number | undefined;
/** …and the printed tags its answers were woken by (T06) — the answer flies from them after the rating. */
let heldRailAnswerTags: Readonly<Partial<Record<string, ReadonlyArray<RailAnswerCause>>>> | undefined;

/**
 * THE TABLE'S ANSWER TO THE PLAY ON THE CARDS (К-S1 — PL-124): the HOLDERS of
 * the viewer's own tableau the play wakes (TR05's science data, Decomposers'
 * microbe, TR38's microbe / animal data), promised at the arm off the EXACT
 * forecast facts the composer showed (`receivingStageModel.playCardReactions`),
 * verified in the apply block against the two views EACH ON ITS OWN (the rail's
 * class, `verifyRailReward` on the holder's `card-resource:<kind>@<card>` row —
 * a counter that moved otherwise is never flown, it ticks with the commit and
 * names itself), and flown by the reward beat as FURTHER EFFECT RESOLUTION
 * groups after the card's own gains: the holder EMERGES from its strip, the
 * chip is born on the landed card's PRINTED TAG that woke it (the cause, where
 * the eye looks for it), lands on the holder's capsule — the capsule ticking on
 * the touchdown — and the holder settles back. A question, a deferred payout
 * and an uncomputed reaction never reach here (`playCardReactions` keeps only
 * the exact), so «honestly late» is the only other outcome. The rail's answers
 * (the Greens' M€) ride `pendingRail.reactions` as before — one beat after the
 * cause's last touchdown.
 */
let pendingReactions: ReadonlyArray<PlayReaction> = [];
/** The reactions that VERIFIED — their specs are in `heldRewards` too (released on touchdown / by every ending). */
let heldReactions: ReadonlyArray<PlayReaction> = [];
/**
 * THE TABLE'S ANSWER ON THE RAIL WITH NO RATING TO RIDE (PL-035 — the ruling
 * Greens' M€ production for a heat / plant production step, TR41 Plasma Fans):
 * the play's rail half carries the reactions with an EMPTY cause, which the
 * rail module refuses to hold (an answer needs a cause to be released by), so
 * the plate TICKED WITH THE COMMIT — a second before the production token it
 * answers had landed. Verified here against the two views (the reaction's row
 * moved by exactly the promise plus the known moves), held on the panel, and
 * released ONE BEAT after the scene's own wave has landed; every ending of the
 * scene releases them at once.
 */
let heldAnswers: Array<ResourceTransferSpec> = [];
/**
 * IS THE REWARD BEAT OWED? — ANY of what this scene holds for its landing: the card's own gains, the holders it feeds or
 * wakes, the rail half (a rating to ride), the printed points, and the table's rail answers it held itself (PL-035). The
 * last one was missing (P61 · FZ): a play whose ONLY result is the table's answer in the rail (Ants with Soil Bacteria
 * on the table — no gain of its own, no rating, no points) skipped the beat, the ending released the hold, and the row
 * ticked with its chip while the reactor — an ATTACHED group this scene had declared — never rose and flew nothing.
 */
export function rewardBeatOwed(held: {rewards: number, reactions: number, answers: number, rail: boolean, vp: boolean}): boolean {
  return held.rewards > 0 || held.reactions > 0 || held.answers > 0 || held.rail || held.vp;
}
/**
 * …and WHERE an answer is caused on the landed card (T06 GMO Contract — «Сработает: +2 M€ · Контракты на ГМО»): the
 * printed TAG that woke a card's answer, by its rail row (`RailReward.answerTags`). Such an answer is not a number that
 * changes a beat after the wave — its token is BORN on that tag of the landed card and the row ticks on its touchdown.
 */
let heldAnswerTags: Readonly<Partial<Record<string, ReadonlyArray<RailAnswerCause>>>> = {};

/**
 * THE ABSORBS THE STAGE OWES (T06 — «оба конца живые»): the card-target groups land their tokens ON this scene's cards,
 * and a token's contact beat runs on past its touchdown — the scene closes only once every such token is absorbed
 * (every run's `onAbsorbed` resolves: the director guards each absorb). They are THIS PLAY's: each is settled by the
 * hero's run when it ends (`stageAbsorb`), and only the play that owes them takes them (`endPlayedHero` — the fold asks
 * `mine()` in the turn it takes the list, and waits on its run's ceiling).
 */
const stageAbsorbs: Array<Promise<void>> = [];

/**
 * THE ABSORBS THE STANDING CARD OWES BEFORE IT LIFTS (P84's CI red, 2026-11-01 — diagnosed by the bf session): a
 * shipment's token is drawn INTO the standing card (its printed cost badge, its printed icons), and its absorb runs on
 * past the touchdown the run resolves at. The fixed beat after the touchdowns covered that tail only at motion ×1 (the
 * chip's fade ends 0.02 + min(0.24, beat) s in, the beat is 0.32 s); at ×0.5 the fade ends 20 ms PAST the beat, and on a
 * slow frame the card lifted out from under a token still being absorbed — «−2» left over the hand's glass where the
 * badge had been. The lift waits for the beat AND for every token's own `onAbsorbed` (bounded below).
 */
const shipAbsorbs: Array<Promise<void>> = [];
/** How long past the beat the lift may wait for a shipment's absorbs before it goes anyway (a lost callback) — and the
 *  fold for the stage's (`endPlayedHero`): a token's absorb ends one beat after its touchdown either way. */
const SHIP_ABSORB_GRACE_MS = 400;

/** A shipment run's `onAbsorbed`, registered with the lift — the card stands until it fires. */
function shipAbsorb(): () => void {
  let done: () => void = () => {};
  shipAbsorbs.push(new Promise<void>((resolve) => {
    done = resolve;
  }));
  return () => done();
}

/**
 * A run's `onAbsorbed`, registered with the stage — the close waits for it. Owed to THIS play: the hero's run settles it
 * when it ends (an abort, the safety, the game screen leaving), so nothing of an ended play stands owed.
 */
function stageAbsorb(): () => void {
  let done: () => void = () => {};
  stageAbsorbs.push(new Promise<void>((resolve) => {
    done = resolve;
  }));
  const forget = (heroRun.scope ?? consoleSessionScope()).defer(() => done());
  return () => {
    forget();
    done();
  };
}

/**
 * THE SHIPMENT BEAT (PL-107 — the rail-spend law, PL-099, at the play door):
 * the stock prices the play takes OFF THE RAIL as an EFFECT (X87 Shipment to
 * Earth's 3 plants and 3 steel, Moss's plant — a `cost` chip of a standard
 * resource, never the card's own price), promised at the arm
 * (`consoleActionCommit.playSpendReward`), checked against the two views
 * once the answer is in (`verifyRailReward` — a row that moved otherwise is
 * not flown and names itself), and flown BEFORE THE LIFT: the card still
 * stands in the composer, so each token is born on its row's digits, leaves
 * SIDEWAYS (PL-104) and is absorbed at the printed icon of that very
 * resource on the standing card — the shipment goes INTO the card, then the
 * card goes to the table, and only then the card pays back (the reward beat).
 *
 * The row ticks on the DEPARTURE through a DEPARTURE HOLD: the view is not
 * applied yet (the commit waits for the landing), so from the token's launch
 * the row reads `committed − amount` (a gain-shaped hold on the pre-commit
 * value — the only transition the rail makes, and it is the departure's own),
 * and the commit's block releases the hold against the applied view: the same
 * number, no transition, no second chip. An abort before the commit lets go of
 * it and the row returns to the truth — a failed play ships nothing.
 */
let pendingSpends: RailReward | undefined;
/**
 * THE CARD'S PRICE PAID WITH CARD RESOURCES (PL-163): a floater of Dirigibles, a mech of EVA Mechs — a counter the
 * player cannot see while the hand stands. Its visible double is the composer's own PAY ROW; the token is born on
 * that row's icon and absorbed into the standing card's printed COST badge in the same shipment beat as the stock
 * spends (in parallel — both go INTO the card), before the lift. Checked against the two views like the shipment
 * (`verifyRailReward` — a holder that moved otherwise is not flown and names itself in `playedHeroState.price`).
 */
let pendingPrice: PlayCardPrice | undefined;
/**
 * THE CARD'S OWN PRICE PAID WITH ALLOYS (PL-1841 ① — `playAlloyPriceReward`): the steel / titanium of the payment leave
 * their rail rows as tokens INTO the standing card's printed cost badge in the same shipment beat — the row ticking on
 * the departure (a departure hold, the shipment's own law), the commit's block letting it go against the applied view.
 * M€ keeps the row's delta chip. Checked against the two views first; a row that moved otherwise ticks with the commit.
 */
let pendingAlloyPrice: RailReward | undefined;
/**
 * THE PRICE OFF A CARD THE COMPOSER CHOSE (PL-268, TR52): what the play takes off a holder picked in the composer's
 * own step — any seat's card. Flown in the shipment beat beside the rail's and the pay rows' tokens.
 */
let pendingTargetSpends: ReadonlyArray<ResourceTransferSpec> = [];
/**
 * THE PLAY'S OWN SPENDS OFF CARDS, for the whole episode — the price off a card the composer chose and the card's price
 * paid with card resources, as the losses they are. The table's answer is checked against them (`knownCardRows`) in the
 * commit's block; the shipment beat CONSUMES its own queues (`pendingTargetSpends` / `pendingPrice`) on the answer,
 * BEFORE the gate opens — so a check that read those queues found them empty in the transport's order, every time
 * (#386 · #387: the cure of `7532105e82` read the queues, and its spec seeded without shipping). Written at the arm, read
 * by the check, cleared at the arm, the end and the abort — never by a beat.
 */
let knownCardSpends: ReadonlyArray<ResourceTransferSpec> = [];
/**
 * THE LAW'S BILL (PL-725): a play made THROUGH a law that charges for it (RX36's 6 M€) pays two prices in one answer —
 * the law's and the card's. One «−17» on the rail told neither: the law's price is a departure of its own, born on the
 * M€ row's digits, leaving SIDEWAYS (PL-104) and absorbed at the PRINTED cost of the law's face (`targetSelector` —
 * the stage's hero), the row ticking on the departure (a departure hold, the shipment's own law); the card's price is
 * then the commit's ordinary «−11» at the landing. Checked against the two views first (`verifyRailReward` with the
 * play's own moves as `known`) — a row that moved otherwise flies nothing and names itself in `playedHeroState.bill`.
 */
let pendingBill: PlayedHeroBill | undefined;

/**
 * A PRICE PAID BEFORE THE PLAY (`armPlayedHero({bill})`): the law's (RX36 — stock rows only) and a verdict's (P45 Board
 * of Directors — 12 M€ AND one director off the SOURCE card): `targetSelector` is the standing card whose PRINTED cost
 * absorbs the tokens; `capsuleSelector` is where a card-resource token of the price is BORN (the source card's capsule
 * as the player sees it — a loss walks the geometry backwards: born on its row, absorbed at the origin). The capsule
 * ticks on the departure like a rail row (a departure hold on the card — `playedHeroHoldsCapsule`).
 * `playedSelector` — the card being played, where the price goes when the source does not STAND: a page reloaded on the verdict has the
 * question and no workspace round it (the questions' gallery, 2026-12-26, question 309 — Greens Campaign: «the law's face is not on screen
 * to take it in»). Into its BODY — the cost printed on that card is another price.
 */
export type PlayedHeroBill = {reward: RailReward, targetSelector: string, capsuleSelector?: string, playedSelector?: string};
/** The departure holds this transaction seeded (gain-shaped) — released by the commit's block, or by an abort. */
const departureHolds: Array<ResourceTransferSpec> = [];
/** The applied view the answer is checked against (handed in with the answer — `runPlayedHero`). */
let beforeView: PlayerViewModel | undefined;

/** The shipment beat's longest run — one wave of tokens and the absorb beat — for the scene's safety net. */
function shipmentBudgetMs(): number {
  return motionMs(transferFlightBudgetMs() + transferWaveDelayMs(1, 2) + TRANSFER_BEAT_MS);
}

/** Let go of every departure hold this transaction seeded (the commit's block, an abort, the finish) — idempotent. */
function releaseDepartures(): void {
  const left = departureHolds.splice(0);
  for (const hold of left) {
    releasePanelRewardHold(hold);
  }
}

function playedHeroRailKey(card: CardName): string {
  return `played-hero:${card}`;
}

/** Let go of this scene's rail half (an ending that did not fly it): the rows tick now, honestly late. */
function releaseHeroRail(why: RailRelease): void {
  const key = heldRailKey;
  heldRailKey = undefined;
  pendingRail = undefined;
  if (key !== undefined) {
    releaseRailReward(key, why);
  }
}

/** Release ONE of this scene's holds (a chip's touchdown) — the spec's own metric ticks, the others stay held. */
function releaseHeroReward(spec: ResourceTransferSpec): void {
  const index = heldRewards.indexOf(spec);
  if (index !== -1) {
    heldRewards.splice(index, 1);
    releasePanelRewardHold(spec);
  }
}

/** Release every hold this scene still owns (the beat's end, an abort, the finish) — its chips fire late, never lost; foreign holds untouched. */
function releaseHeroRewards(): void {
  const left = heldRewards.splice(0);
  for (const spec of left) {
    releasePanelRewardHold(spec);
  }
  releaseHeroAnswers();
}

/** Release the table's rail answers at once (an ending) — idempotent. */
function releaseHeroAnswers(): void {
  const left = heldAnswers.splice(0);
  for (const spec of left) {
    releasePanelRewardHold(spec);
  }
}

/**
 * WHAT OF THE PROMISE IS STILL TO BE PAID, WHERE A CHARGE OF THE SAME ANSWER WENT OVER THE ROW (#414 — the browser's game 271021:
 * a campaign's merge plays Viron, +48 M€, and takes the merge's 42 in the same answer)? Only where the start declared
 * that a charge may follow (`rewardsAgainstAnswer`), and only by the server's own count of what it PAID onto the row
 * (`paidOnRow` — a charge does not lower it). `{}` — everything was paid, and the fee rode over it. A row with a rest is a
 * DEBT of the table: the server takes the fee, asks the next question, and pays the merged corporation's answer after it
 * (the player's game 279005: Splice's own 4 M€ behind the purchase's press). It is judged when it is paid, and said if it
 * never is. `undefined` — the server paid less than the card itself gives, or more than anybody promised: said now.
 */
function restUnderTheFee(rail: RailReward, rows: ReadonlyArray<string>, before?: PlayerViewModel, after?: PlayerViewModel): Record<string, number> | undefined {
  if (!rewardsAgainstAnswer || rows.length === 0) {
    return undefined;
  }
  const rest: Record<string, number> = {};
  for (const row of rows) {
    const promised = rail.reactions.reduce((sum, spec) => sum + (railRowKey(spec) === row && spec.direction !== 'loss' ? spec.amount : 0), 0);
    const paid = paidOnRow(before, after, row);
    const left = paid === undefined ? -1 : promised + Math.max(0, rail.known?.[row] ?? 0) - paid;
    if (left < 0 || left > promised) {
      return undefined;
    }
    if (left > 0) {
      rest[row] = left;
    }
  }
  return rest;
}

/**
 * HOLD the table's rail answers of a play with no rating to ride (PL-035): each
 * answer's row checked against the two views with the rail's known moves — a
 * row that moved otherwise is not held, ticks with the commit and names itself.
 */
function holdHeroAnswers(rail: RailReward, before?: PlayerViewModel, after?: PlayerViewModel): void {
  const verdict = verifyRailReward({cause: [], reactions: rail.reactions, known: rail.known}, before, after);
  const rest = restUnderTheFee(rail, verdict.badRows ?? [], before, after);
  if (verdict.mismatches.length > 0 && rest !== undefined && Object.keys(rest).length === 0) {
    // THE MERGER RULE, for the table's answers as for the card's gains (`rewardsTheAnswerPaid`): the answer was paid, and
    // the fee of the merge went off the same row in the same response. The row ticks once, by both; the trail names it.
    noteTransferTrail('hero:answers', {card: playedHeroState.card, refused: verdict.mismatches});
  } else if (verdict.mismatches.length > 0) {
    const card = playedHeroState.card;
    const detail = verdict.mismatches.join('; ');
    playedHeroState.reactions = `mismatch: ${detail}`;
    // A rail answer the views do not keep here can be a unit ANOTHER teller tells — the card reaction stage raises a
    // reactor and flies its own answer (P63 Suitable Infrastructure under Business Empire), the scale's beat its rating;
    // a door here alone said «untold» over a story told (CI 47972890760). So it asks the one-teller ledger (stage 8,
    // slice 3): the apply block's end says it untold only when NOBODY after it held the row.
    const suspected = suspectUntold(after, 'played-hero:rail-answer', verdict.badRows ?? [], () => {
      PLAYED_RAIL_ANSWER_STORY.untold('mismatch', 'ticked', `${card}: the rail answer — ${detail}`);
    }, {...verdict.unpaid, ...rest});
    if (!suspected && process.env.NODE_ENV !== 'production') {
      console.warn(`[played-hero] ${card}: the table's rail answer was not shown as promised — ${detail}`);
    }
  }
  if (verdict.reactions.length === 0) {
    return;
  }
  heldAnswers = [...verdict.reactions];
  heldAnswerTags = rail.answerTags ?? {};
  beginPanelRewardHold(heldAnswers);
  // Declared for the card-reaction seeder: these rows are a PROMISED answer, so the records' shares ride this hold.
  declareHeldAnswers(heldAnswers);
}

/**
 * The table's rail answers, ONE BEAT after the scene's wave has landed (`TOUCHDOWN_TICK_GAP_MS`, on the animation clock):
 * an answer whose cause is PRINTED on the landed card (a tag that woke it — T06 GMO Contract's «+2 M€» for Lichen's
 * plant) is FLOWN from that tag to its row, the row ticking on the touchdown; one with no printed cause (a party's
 * answer) ticks at the beat, as before. Resolves once every flown answer has touched down.
 */
async function answerHeroAfterWave(onCards?: HeroCardAnswers): Promise<void> {
  const answers = heldAnswers.splice(0);
  const tags = heldAnswerTags;
  heldAnswerTags = {};
  if (answers.length === 0 && onCards === undefined) {
    return;
  }
  await motionSpan(motionMs(TOUCHDOWN_TICK_GAP_MS), heroRun.scope ?? consoleSessionScope());
  const card = playedHeroState.card ?? '';
  // «СРАБАТЫВАНИЕ КАРТЫ»: the REACTOR that paid rises first (out of its place on the receiving stage, or at a seat beside
  // the rail) and its share is born on its effect row; the printed tag that woke it is marked. What no reactor records
  // (a party's share) keeps the T06 birth on the tag; what no visible cause covers ticks at the beat.
  const reaction = cardReactionAnswerFlight({block: heroReactionBlock, emergence: playedHeroState.host === 'workspace' && !payingFromStandingCard ? heroEmergence(frontEffectHooks()) : undefined});
  if (reaction !== undefined && playedHeroState.active) {
    await reaction.prepare?.();
  }
  const flown: Array<{spec: ResourceTransferSpec, origin: TransferEnd | TransferEndLike}> = [];
  for (const spec of answers) {
    let covered = 0;
    const causes = tags[railRowKey(spec)] ?? [];
    for (const token of reaction?.tokensOf?.(spec) ?? []) {
      const origin = !playedHeroState.active ? undefined : reaction?.originOf(token);
      if (origin !== undefined && covered + token.amount <= spec.amount) {
        flown.push({spec: token, origin});
        covered += token.amount;
        if (causes[0] !== undefined) {
          markReactionCause(heroRewardPlace(card)?.querySelector(`.pcard-tag[data-tag="${causes[0].tag}"]`));
        }
      }
    }
    // One token per printed cause (a tag and its share — Ecology Research's plant, animal and microbe are three).
    for (const cause of causes) {
      const origin = !playedHeroState.active || covered + cause.amount > spec.amount ? undefined : heroTagOrigin(card, cause.tag);
      if (origin !== undefined) {
        flown.push({spec: {...spec, amount: cause.amount}, origin});
        covered += cause.amount;
      }
    }
    if (covered < spec.amount) {
      releasePanelRewardHold({...spec, amount: spec.amount - covered});
    }
  }
  // …AND WHAT A HOLDER ANSWERED ONTO ITSELF while the play showed no place for it (`flyHeroReactions`): the reactor has risen
  // now, so its token leaves its printed icon and lands in its own capsule — the last rung of the card's landing ladder.
  if (onCards !== undefined) {
    const birth = (spec: ResourceTransferSpec) => (playedHeroState.active ? reaction?.originOf(spec) : undefined) ?? onCards.originOf(spec);
    await runToldTransfers(PLAYED_ANSWER_STORY, gainedAs(onCards.specs), {
      specs: onCards.specs, source: onCards.source, origins: onCards.specs.map(birth), arrival: 'auto', onArrive: onCards.release,
    });
    playedHeroState.reactions = 'flown';
  }
  if (flown.length === 0) {
    reaction?.onDone?.();
    return;
  }
  const left = new Set(flown.map((f) => f.spec));
  await runToldTransfers(PLAYED_RAIL_ANSWER_STORY, `${card}: ${flown.map((f) => railRowKey(f.spec)).join(', ')}`, {
    specs: flown.map((f) => f.spec),
    source: {},
    origins: flown.map((f) => f.origin),
    arrival: 'auto',
    onArrive: (spec) => {
      if (left.delete(spec)) {
        releasePanelRewardHold(spec);
      }
    },
  });
  // Whatever the wave left held (it never does — the framework releases every spec) ticks now.
  left.forEach((spec) => releasePanelRewardHold(spec));
  reaction?.onDone?.();
  playedHeroState.reactions = 'flown';
}

/** The rail answers' flight for a play WITH a rating (the rail module's answer, PL-220's shape): born on the woken tag. */
function heroAnswerFlight(card: string, tags: Readonly<Partial<Record<string, ReadonlyArray<RailAnswerCause>>>> | undefined): RailAnswerFlight | undefined {
  const tagFlight: RailAnswerFlight | undefined = tags === undefined || Object.keys(tags).length === 0 ? undefined : {
    // The rail module flies a held answer as ONE token: born on its first printed cause.
    originOf: (spec) => {
      const cause = tags[railRowKey(spec)]?.[0];
      return cause === undefined ? undefined : heroTagOrigin(card, cause.tag);
    },
    onLeft: () => {},
  };
  // «СРАБАТЫВАНИЕ КАРТЫ» (the owner's decision 2): the token is born on the REACTOR that paid — risen out of its place
  // on the receiving stage, or at a seat beside the rail — and the printed tag that woke it is MARKED, not a birth place.
  const reaction = cardReactionAnswerFlight({block: heroReactionBlock, emergence: playedHeroState.host === 'workspace' && !payingFromStandingCard ? heroEmergence(frontEffectHooks()) : undefined});
  if (reaction === undefined) {
    return tagFlight;
  }
  const marking: RailAnswerFlight = {
    ...reaction,
    originOf: (spec) => {
      const origin = reaction.originOf(spec);
      if (origin !== undefined) {
        const cause = tags?.[railRowKey(spec)]?.[0];
        if (cause !== undefined) {
          markReactionCause(heroRewardPlace(card)?.querySelector(`.pcard-tag[data-tag="${cause.tag}"]`));
        }
      }
      return origin;
    },
  };
  return composeAnswerFlights(marking, tagFlight);
}

// ── stage / target registries (layer + overlay plug in) ────────────────────

type HeroStageHandle = {els: () => HeroStageEls | undefined};
let stage: HeroStageHandle | undefined;

export function registerPlayedHeroStage(handle: HeroStageHandle): () => void {
  stage = handle;
  return () => {
    if (stage === handle) {
      stage = undefined;
    }
  };
}

type HeroTargetMeasure = () => Promise<HeroRect | undefined>;
/** A SYNCHRONOUS read of the landing rect at REST (`restingRectOf`) — the
 *  final-approach retarget's one live look; `undefined` = not readable now. */
type HeroTargetPeek = () => HeroRect | undefined;
type HeroTargetProvider = {measure: HeroTargetMeasure, peek: HeroTargetPeek | undefined};
/**
 * EVERY LANDING PLACE THAT STANDS, in the order it came — the LAST is the one in front.
 *
 * A STACK, never one slot. Three surfaces provide a place: the start's «РАЗЫГРАНО» shelf (for its whole life), the
 * table's overlay and a composer's receiving stage (each for one scene). In one slot the second provider wrote over
 * the first, and LEAVING it took the slot with it: after a play from the hand hosted INSIDE the start (Eccentric
 * Sponsor's project) the shelf's place was gone for the rest of the opening — the next prelude lifted, found «no
 * landing place registered», hung for its whole budget and dissolved where it stood instead of flying onto the shelf
 * (`wait-graph/ceiling/played-hero:target` under a green `console-sponsor-colony`, every run; the line's own word
 * named it once the budget was one — CI run 45131828798). A provider that leaves gives the front back to the one
 * that stood before it.
 */
const targetProviders: Array<HeroTargetProvider> = [];

function frontTarget(): HeroTargetProvider | undefined {
  return targetProviders[targetProviders.length - 1];
}

/**
 * The landing place registers its reserved-slot measurer here (the
 * stability-looped aim taken BEFORE the flight) and, optionally, a cheap
 * synchronous peek the flight re-reads once on its final approach.
 */
export function providePlayedHeroTarget(fn: HeroTargetMeasure, peek?: HeroTargetPeek): () => void {
  const provider: HeroTargetProvider = {measure: fn, peek};
  targetProviders.push(provider);
  return () => {
    const at = targetProviders.indexOf(provider);
    if (at !== -1) {
      targetProviders.splice(at, 1);
    }
  };
}

/** How many landing places stand (a spec's read of the registry). */
export function playedHeroTargetCount(): number {
  return targetProviders.length;
}

/**
 * THE EFFECT DELIVERY HOOKS — the workspace RECEIVING STAGE plugs its
 * physical target choreography in here. For every card the play sends a
 * resource to, the transaction asks the scene to EMERGE the target (the card
 * comes forward out of its strip / its compact mini family — resolved
 * instantly when the card is already open), flies the chips between the two
 * physical anchors, then asks the scene to SETTLE it back. Absent hooks (the
 * overlay host, a degraded scene) fall back to the classic single wave.
 */
export type ReceivingEffectHooks = {
  /** `signal` — the card-reaction RUN a reactor is brought forward for (`ReactorEmergence`): a wave whose run ended lifts nothing. */
  emergeTarget: (card: CardName, signal?: AbortSignal) => Promise<void>,
  settleTarget: (card: CardName) => Promise<void>,
  /** A WAVE (PL-1146): several targets of one play rise TOGETHER and stand side by side — one gesture, one read. */
  emergeTargets?: (cards: ReadonlyArray<CardName>, signal?: AbortSignal) => Promise<void>,
  /** …and settle together. */
  settleTargets?: (cards: ReadonlyArray<CardName>) => Promise<void>,
  /** «СРАБАТЫВАНИЕ КАРТЫ»: the stage holds this card — a reactor rises OUT OF ITS PLACE here, never at a seat elsewhere. */
  holdsCard?: (card: CardName) => boolean,
  /** The emerged (or open) face of `card` on the stage — the reactor's tokens are born on its printed effect row. */
  emergedFaceEl?: (card: CardName) => HTMLElement | undefined,
};

/** The receiving stage's way of bringing a reactor forward (the director's `ReactorEmergence`) — undefined without hooks. */
function heroEmergence(hooks: ReceivingEffectHooks | undefined): ReactorEmergence | undefined {
  if (hooks === undefined || hooks.holdsCard === undefined || hooks.emergedFaceEl === undefined) {
    return undefined;
  }
  const holds = hooks.holdsCard;
  const faceOf = hooks.emergedFaceEl;
  return {
    standsIn: (card) => holds(card),
    emergeTarget: (card, signal) => hooks.emergeTarget(card, signal),
    settleTarget: (card) => hooks.settleTarget(card),
    emergedFaceEl: (card) => faceOf(card),
  };
}
/** The receiving stages that stand, in the order they came — the LAST in front (a stack, as the landing places are:
 *  two composers mount the stage, and one that leaves must not take the other's hooks with it). */
const effectHookStack: Array<ReceivingEffectHooks> = [];

function frontEffectHooks(): ReceivingEffectHooks | undefined {
  return effectHookStack[effectHookStack.length - 1];
}

export function provideReceivingEffectHooks(hooks: ReceivingEffectHooks): () => void {
  effectHookStack.push(hooks);
  return () => {
    const at = effectHookStack.lastIndexOf(hooks);
    if (at !== -1) {
      effectHookStack.splice(at, 1);
    }
  };
}

/**
 * The card-resource TARGETS of the armed play, excluding the played card
 * itself — the receiving stage prepares their emergence anchors (and any
 * foreign owner's mini) at prewarm, so a delivery never mounts UI mid-beat.
 */
export function playedHeroCardTargets(): ReadonlyArray<CardName> {
  if (!playedHeroState.active) {
    return [];
  }
  const {cardSpecs} = splitPlayRewards(pendingWaveSpecs());
  const out: Array<CardName> = [];
  for (const spec of cardSpecs) {
    if (spec.targetCard !== undefined && spec.targetCard !== playedHeroState.card && !out.includes(spec.targetCard)) {
      out.push(spec.targetCard);
    }
  }
  return out;
}

/**
 * Per-card TOTALS of the armed play's card-resource gains (the played card
 * itself included). The receiving stage latches these at the arm and renders
 * every visible target's stored-resource capsule as `committed − still in
 * flight`, ticking it up on each chip's own touchdown
 * (`cardResourceLanded`) — the count changes exactly at the contact, never
 * before the flight.
 */
export function playedHeroCardGainTotals(): Readonly<Record<string, number>> {
  if (!playedHeroState.active) {
    return {};
  }
  const {cardSpecs} = splitPlayRewards(pendingWaveSpecs());
  const out: Record<string, number> = {};
  for (const spec of cardSpecs) {
    if (spec.targetCard !== undefined) {
      out[spec.targetCard] = (out[spec.targetCard] ?? 0) + spec.amount;
    }
  }
  return out;
}

// ── predicates ──────────────────────────────────────────────────────────────

export function isPlayedHeroActive(): boolean {
  return playedHeroState.active;
}

/**
 * ONE MOVER PER CARD — THE ONE RULE OF EVERY SUCCESSOR THAT MOVES A PLAYED CARD (FREEZE ZERO stage 8 — box game 3021:
 * the campaign merge of Pharmacy Union; CI game 594, Point Luna's own draw): a card in a played-hero transaction is
 * the TRANSACTION's until the transaction ENDS. Before the reveal it is in the air, or lies on a landing place that
 * deliberately paints no face for it yet (the start shelf's armed slot) — a successor that sampled the DOM then found
 * nothing by construction, and «degraded to teleport» was exactly that. The reveal is not the end either: the result
 * beat still READS the landed card — its reward wave is born on the card's place (`heroRewardPlace`), its rail token on
 * its printed icon — so a successor that moved the card at the reveal left the tokens to be born off an empty slot.
 *
 * `card` given: that card's transaction stands (the start seat's take of it). Omitted: any transaction stands — the
 * start's stage entries rise only over a quiet deployment. Reactive (the transaction's own flag, the run's life): a
 * wait on it is a level of the kernel (`until`), never a poll.
 */
export function playedHeroOwns(card?: string): boolean {
  return playedHeroState.active && (card === undefined || playedHeroState.card === card);
}

/** TRUE while the scene owns the foreground (surfaces / prompts stay held).
 *  `armed` deliberately does NOT hold — nothing visual happened yet. */
export function playedHeroHolding(): boolean {
  const p = playedHeroState.phase;
  return playedHeroState.active && p !== 'idle' && p !== 'armed' && p !== 'failed';
}

/**
 * The WORKSPACE LANDING STAGE is presenting: the play composer's right zone
 * shows the embedded «Разыграно» tableau and the card is (about to be /
 * being / just) laid onto its pile. Exactly the holding window, gated on the
 * 'workspace' host — the composer renders its landing layer off this.
 */
export function playedHeroLandingUp(): boolean {
  // Not while the shipment leaves the rail: the card still STANDS in the composer then — the stage waits, mounted.
  return playedHeroState.host === 'workspace' && playedHeroHolding() && playedHeroState.phase !== 'shipping';
}

/**
 * The PREWARM window of the workspace landing: the submit is in flight
 * ('armed'), nothing visual has happened, but the embedded tableau should
 * already be MOUNTED (hidden) so the commit's unfold reveals settled
 * geometry — layout done, peek faces painted, arts decoding. After A nothing
 * heavy may happen for the first time.
 */
export function playedHeroLandingPrewarm(): boolean {
  return playedHeroState.host === 'workspace' && playedHeroState.active &&
    (playedHeroState.phase === 'armed' || playedHeroState.phase === 'shipping');
}

/**
 * The incoming card the tableau reserves a slot for — undefined outside the
 * visual window (armed/idle/failed). Shared by BOTH hosts (the shell's
 * standalone overlay and the workspace landing stage) so the two can never
 * disagree about when the reserved slot exists.
 */
export function playedHeroIncomingCard(): {name: CardName} | undefined {
  if (!playedHeroState.active || playedHeroState.card === undefined) {
    return undefined;
  }
  const p = playedHeroState.phase;
  if (p === 'armed' || p === 'shipping' || p === 'idle' || p === 'failed') {
    return undefined;
  }
  return {name: playedHeroState.card};
}

// The whole scene — incl. the POST-COMMIT reveal / reward beat — holds the
// presentation: notifications queue, mandatory surfaces wait. Releases the
// instant `finish`/`abort` drops the phase (the GSAP completion signal).
//
// THE CEILING ENDS THE WEDGE, NOT JUST THE COUNT: a flight / reward beat that
// never reached its end runs the scene's own abort (its safety / unmount path)
// — tweens killed, the source restored, every held reward / rail / VP share /
// departure released so the panel reads the applied view, the dock withhold
// let go, the commit gate free.
registerAnimationHoldSupplier('played-hero', playedHeroHolding, {
  diagnose: () => ({phase: playedHeroState.phase, card: playedHeroState.card, host: playedHeroState.host,
    revealed: playedHeroState.revealed, awaitingTarget: playedHeroState.awaitingTarget, gatePending: runResolve.armed}),
  expire: () => {
    if (!playedHeroHolding()) {
      return;
    }
    console.warn(`[consolePlayedHero] played-card hero (${playedHeroState.phase}): outlived its ceiling — ended`);
    // (Whatever the recovery throws, the run is over with it: the flag falls in the `finally`.)
    try {
      abortPlayedHero();
    } finally {
      heroRun.end({how: 'expired', bound: 'its hold outlived the ceiling'});
    }
  },
});

// ── the lifecycle ───────────────────────────────────────────────────────────

/**
 * Arm BEFORE the submit (the confirm handler of the composer OR a start-scene
 * press). Nothing visual happens until the server proves the play landed in
 * the tableau. `sourceSelector` overrides WHERE the card physically lifts
 * from (default: the play composer's card slot).
 */
export function armPlayedHero(card: CardName, isEvent: boolean, opts: {
  manualTableOpen: boolean,
  /** A staged play's landing ritual: nothing is sent, so no press's refusal may undo it. */
  ritual?: true,
  sourceSelector?: string,
  targetSelector?: string,
  /**
   * THE DESTINATION IS THE ANSWER'S: asked ONCE, with the server's answer and the view it replaces, before the card
   * lifts (the flight starts only after the answer — `runPlayedHero`). A selector it names becomes the landing place
   * (and the host has mounted it); `undefined` keeps the arm's. The press only guesses early what the answer knows.
   */
  landingByAnswer?: (answer: PlayerViewModel, before: PlayerViewModel | undefined) => string | undefined,
  rewards?: ReadonlyArray<ResourceTransferSpec>,
  /**
   * THE ANSWER MAY CHARGE THE SAME ROWS AFTER THE PLAY (the Merger rule — the campaign merge, Merger's corporation
   * pick: the server plays the corporation, THEN takes the fee, in the same answer when the fee pays itself): the
   * card's gains are held only on the rows the answer moved by exactly them (`rewardsTheAnswerPaid`).
   */
  rewardsAgainstAnswer?: boolean,
  /** The table's answer ON THE CARDS — the holders the forecast promised (see `pendingReactions`). */
  reactions?: ReadonlyArray<PlayReaction>,
  /** The play's rail half — its direct TR and the table's answer (see `pendingRail`). */
  rail?: RailReward,
  /** The stock prices the play takes OFF THE RAIL — the shipment beat before the lift (see `pendingSpends`). */
  spends?: RailReward,
  /** The card's price paid with CARD resources — a token off each pay row into the cost badge, before the lift (PL-163). */
  price?: PlayCardPrice,
  /** The card's own price paid with ALLOYS — a token off the steel / titanium row into the cost badge, before the lift (PL-1841 ①). */
  alloyPrice?: RailReward,
  /** The price taken off a card the composer's own step chose — off the answered target row (PL-268). */
  targetSpends?: ReadonlyArray<ResourceTransferSpec>,
  /** What the player's answers to the table's questions laid on cards (`answeredCardGains`) — the reactors' to show, this check's to know. */
  answeredGains?: ReadonlyArray<ResourceTransferSpec>,
  /** The price paid BEFORE this play (PL-725 — RX36's law; P45's verdict): off the rail (and the source card's capsule)
   *  into the printed cost, before anything else. */
  bill?: PlayedHeroBill,
  host?: PlayedHeroHost,
  /** The picture the card wears where it LIFTS from (default: the composer's
   *  stationary hero — `normal` tier, no live model). */
  sourceFace?: HeroFace,
  /** The picture it must wear where it LANDS (default: the receiving stage's
   *  face — `thumb` tier over the committed tableau model). */
  landingFace?: HeroLandingFaceSpec,
}): void {
  if (opts.ritual !== true && !pressArm.mayArm()) {
    return; // (a press while another is on its way: the funnel refuses it, so it arms — and overwrites — nothing)
  }
  heroRun.begin(card); // a run still standing ends here — its timers with it
  if (opts.ritual !== true) {
    pressArm.raise(); // (for THIS press — pressUnwind.ts)
  } else {
    pressArm.disown();
  }
  claimed = false;
  followUpPending = false;
  pendingRewards = opts.rewards ?? [];
  rewardsAgainstAnswer = opts.rewardsAgainstAnswer === true;
  pendingReactions = opts.reactions ?? [];
  stageAbsorbs.splice(0);
  heldAnswerTags = {};
  heldRailAnswerTags = undefined;
  // THE SCORE CELL (TR55): the card's own share and the shares of the cards this play feeds or wakes are this scene's
  // to show — claimed at the press, held by the ledger in the apply block, flown / released by the reward beat.
  releaseVpShares(PLAYED_HERO_VP_OWNER, {untold: {reason: 'superseded', what: 'the next play was armed over it'}});
  claimVpShares(PLAYED_HERO_VP_OWNER, cardShareOf(new Set<string>([
    card,
    ...pendingRewards.flatMap((spec) => (spec.channel === 'card-resource' && spec.targetCard !== undefined ? [spec.targetCard] : [])),
    ...pendingReactions.flatMap((r) => (r.spec.targetCard !== undefined ? [r.spec.targetCard] : [])),
  ])), PLAYED_HERO_VP_RANK);
  heldReactions = [];
  playedHeroState.reactions = '';
  releaseHeroRail('re-armed');
  pendingRail = opts.rail;
  // THE PROMISE THE PRESS ARMED, in the flights' trail: a wave that never flew names whether it was ever promised.
  noteTransferTrail('hero:arm', {card, rewards: pendingRewards.length, rail: opts.rail !== undefined});
  releaseDepartures();
  pendingSpends = opts.spends;
  pendingPrice = opts.price;
  pendingAlloyPrice = opts.alloyPrice;
  pendingTargetSpends = opts.targetSpends ?? [];
  knownCardSpends = [...[...pendingTargetSpends, ...(opts.price?.reward.cause ?? [])].map(asLoss), ...(opts.answeredGains ?? [])];
  pendingBill = opts.bill;
  playedHeroState.bill = '';
  playedHeroState.price = '';
  playedHeroState.alloyPrice = '';
  playedHeroState.targetSpend = '';
  pendingDiscardDeparture = undefined;
  playedHeroState.discard = '';
  beforeView = undefined;
  playedHeroState.shipment = '';
  // THIS payout's touchdown tally starts empty (the colony flows arm the same
  // way) — a stale count would tick a fresh target before its chip ever flew.
  resetCardResourceLandings();
  rewardHoldSeeded = false;
  sourceSelector = opts.sourceSelector ?? COMPOSER_SOURCE_SELECTOR;
  targetSelectorOverride = opts.targetSelector;
  answerLanding = opts.landingByAnswer;
  sourceFace = opts.sourceFace ?? {lightweight: false};
  landingFaceSpec = opts.landingFace ?? {lightweight: true, model: 'tableau'};
  landingView = undefined;
  playedHeroState.phase = 'armed';
  playedHeroState.nonce++;
  playedHeroState.card = card;
  playedHeroState.isEvent = isEvent;
  playedHeroState.host = opts.host ?? 'overlay';
  playedHeroState.revealed = false;
  playedHeroState.told = false;
  playedHeroState.payback = '';
  payingFromStandingCard = false;
  payingComposerView.value = undefined;
  liftGo = undefined;
  payBackBegan = undefined;
  flightDone = undefined;
  playedHeroState.awaitingTarget = false;
  playedHeroState.tableOpen = false;
  playedHeroState.autoClose = !opts.manualTableOpen;
  playedHeroState.proxy = undefined;
  // A response that never detects (error path missed, network limbo) can
  // never wedge the game — the arm self-aborts.
  cancelArmSafety = afterAnswer(heroRun, HERO_SAFETY_TIMEOUT_MS, 'the arm\'s safety (no answer detected the play)', () => abortPlayedHero());
  // THE AIM IS TAKEN DURING THE ROUND TRIP. The workspace landing places are
  // mounted (hidden) at the arm — the receiving stage's front anchor, the
  // start dock's prepared top slot, the effect-source seat — so their REST
  // geometry is measurable while the submit is on the wire. Measured here,
  // the flight starts the instant the lift ends: the card used to hover
  // 70–300 ms after the lift, waiting for a stability loop that was also
  // watching the stage's own entry tween. (The standalone overlay opens only
  // at `preparing`, so it keeps measuring at flight time.)
  prewarmedTarget = playedHeroState.host === 'workspace' ? prewarmTargetRect() : undefined;
  // …and the proxy's picture is DECODED before it is ever born: the flight
  // layer shows the art outright (no load-fade), so the bytes must be there
  // by the time the proxy mounts — the round trip is exactly where that cost
  // is free (the source slot paints the same webp, so this is a cache hit
  // in practice; a cold cache is the case it exists for).
  // Both tiers: the proxy lifts wearing the composer's full-res face and lands wearing the stage's thumb.
  preloadPremiumCardArt([card], ['full', 'thumb']);
}

/**
 * THE AIM, TAKEN AT REST DURING THE ROUND TRIP. The landing place mounts on
 * the arm's own flush (the receiving stage — hidden; the dock's armed slot),
 * so one painted frame later its rest rect is readable through the peek —
 * no stability loop (a loop that watches a stage still laying out at 4K
 * spends hundreds of ms on frames the flight then waits for; any residual
 * drift is the final-approach retarget's business). The looped measurer
 * stays the fallback for a place the peek cannot read yet.
 */
async function prewarmTargetRect(): Promise<{rect: HeroRect | undefined, deadline: number}> {
  // (On the KERNEL's clock, the one every look that spends it runs on: a deadline read off the wall beside looks timed by
  // the kernel is two clocks — where the kernel's clock moves and the wall's does not, the looks went on for ever.)
  const deadline = flowClock().now() + TARGET_WAIT_BUDGET_MS;
  return {rect: await prewarmLook(deadline), deadline};
}

async function prewarmLook(deadline: number): Promise<HeroRect | undefined> {
  // The landing place mounts in the arm's own flush: after `nextTick` it is
  // registered and laid out (the rect read forces layout), and — this is the
  // point — the server cannot have answered yet, so the stage's ENTRY tween
  // has not started shaping the anchor. Read a frame later and a fast local
  // answer (~25 ms) had already flipped the scene to `presenting`: the peek
  // refused (mid-entry) and the flight fell back to the stability loop —
  // the hover this prewarm exists to remove.
  await nextTick();
  let rect = peekTargetRect();
  if (rect !== undefined) {
    return rect;
  }
  // A place that can be PEEKED (or the arm's own seat, which the peek reads) — a wait of the hero's run on the kernel's
  // clock: its end ends the look, and the arm's budget bounds it.
  const run = heroRun.scope;
  if (run === undefined || !playedHeroState.active) {
    return undefined;
  }
  const peekable = await run.wait(
    polled('a landing place the prewarm can peek', () => targetSelectorOverride !== undefined || frontTarget()?.peek !== undefined, TARGET_LOOK_MS),
    {bound: {ms: Math.max(0, deadline - flowClock().now()), quiet: 'the prewarm is a guess taken early — the flight asks for its place at its own time'}});
  if ((peekable.status !== 'met' && peekable.status !== 'bound') || !playedHeroState.active) {
    return undefined;
  }
  rect = peekTargetRect();
  if (rect !== undefined) {
    return rect;
  }
  // THE PREWARM IS A GUESS TAKEN EARLY — ITS MISS IS NOBODY's WAIT. Where no landing place has registered inside the
  // round trip (a play whose shelf comes back only when the step that hosts it has left), the last short look used
  // to be a judged wait of its own: «a measurable landing slot did not come in 200 ms», a ceiling line under a green
  // `console-sponsor-colony` on every run — the line's own word, once it had one: `workspace:lifting · no landing
  // place registered`. Nothing stands on that look: the flight asks for its place at its own time
  // (`prewarmed.then((r) => r ?? awaitTargetRect())`), with the whole budget, and THAT wait is the one the graph
  // judges. The look itself stays — measured, never said.
  return measureTargetRect(Math.max(200, deadline - flowClock().now()));
}

/**
 * Consume the arm exactly once per response (WaitingFor). Returns undefined
 * — and fully aborts — unless the SERVER put the armed card into the
 * viewer's tableau (the authoritative success proof).
 */
export function detectPlayedHero(view: PlayerViewModel): {card: CardName} | undefined {
  if (!playedHeroState.active || claimed || playedHeroState.card === undefined) {
    return undefined;
  }
  claimed = true;
  cancelArmSafety();
  const card = playedHeroState.card;
  const landed = view.thisPlayer?.tableau?.some((c) => c.name === card) === true;
  if (!landed) {
    abortPlayedHero();
    return undefined;
  }
  const task = taskFor(view);
  followUpPending = task !== undefined && task.kind !== 'actionMenu';
  return {card};
}

/**
 * The PRE-COMMIT half of the scene: lift off the composer, swap the scene
 * around the card (composer closes / table opens with the +1 layout), the
 * hero arc, the landing. Resolves at touchdown — the caller then commits the
 * view (delta-chips fire) and calls endPlayedHero() on nextTick.
 * NEVER rejects; every failure degrades to the no-flight fallback and the
 * promise still resolves (the commit gate can never hang).
 */
export function runPlayedHero(view: PlayerViewModel, before?: PlayerViewModel): Promise<void> {
  // The authoritative answer: the LANDING face is drawn from it (the
  // committed tableau model of the played card), so the picture the proxy
  // wears from the apex on is exactly what the destination will paint.
  landingView = view;
  // …and the view it REPLACES: the shipment beat's promise is checked against the diff of the two.
  beforeView = before;
  // THE DESTINATION IS THE ANSWER'S (FREEZE ZERO stage 8): the card has not lifted yet, and the answer is in — a landing
  // place the press could not know is known HERE (the start's effect-source seat for a draw no preview announced: Point
  // Luna's own Earth tag, CI game 594; a press made before its preview returned, box game 3021's road). The aim the
  // round trip took was for the other place, so it is taken again — the flight below waits for the new one as it does
  // for any arm's.
  const answered = playedHeroState.active ? answerLanding?.(view, before) : undefined;
  answerLanding = undefined;
  if (answered !== undefined && answered !== targetSelectorOverride) {
    targetSelectorOverride = answered;
    prewarmedTarget = playedHeroState.host === 'workspace' ? prewarmTargetRect() : undefined;
  }
  return new Promise<void>((resolve) => {
    runResolve.arm(resolve);
    // rAF stall / lost element — force the gate open, degrade gracefully. A RELEASE (the transport's gate hangs on it):
    // at the budget, or when the run ends.
    cancelSceneSafety = heroRun.guarantee(playedHeroFlightBoundMs() +
      (pendingSpends !== undefined ? shipmentBudgetMs() + 1000 : 0) +
      (pendingBill !== undefined ? shipmentBudgetMs() + 1000 : 0) +
      (pendingDiscardDeparture !== undefined ? DISCARD_DEPARTURE_MAX_MS : 0) +
      // The one-play class (TR49): a spend wave, then an arm wave.
      (armedEffectsChange(before, view) ? 2 * shipmentBudgetMs() + 1000 : 0),
    'the scene\'s safety (the commit gate)', () => freeRunGate());
    void executeFlight().finally(() => {
      // PRE-COMMIT, table on screen: measure where the cards this play sends
      // back to hand are lying. The commit removes them from the tableau one
      // frame later — a player whose last events these were loses the pile
      // element entirely, and with it any chance of an honest departure.
      // (An event that paid before its lift was committed already — measured there.)
      if (runResolve.armed) {
        capturePlayedCardReturnSource();
      }
      freeRunGate();
      // …and an event that paid before its lift: its landing is what the commit's half waits for.
      const landed = flightDone;
      flightDone = undefined;
      landed?.();
    });
  });
}

/**
 * Seed the PANEL REWARD HOLD — the caller MUST call this in the SAME
 * SYNCHRONOUS BLOCK as `updatePlayerView` (WaitingFor's commit path), never
 * from inside the flight's promise chain.
 *
 * Why the same block: the panel renders `committed − held`. Seeding one
 * micro-task earlier lets Vue flush a frame where the value is still the
 * PRE-commit number while the hold is already subtracted — i.e. the panel
 * dips by exactly the reward (0 → −1 production) and AnimatedMetricValue
 * honestly fires a phantom −N chip, then the commit brings it back to 0 and
 * the touchdown fires +N. Seeding and committing in one block means Vue sees
 * ONE transition (pre-reward → pre-reward: no chip at all), and the only
 * real transition is the release at the chip's touchdown → +N.
 *
 * Idempotent + a no-op when the card grants nothing immediately, under
 * reduced motion, or after an abort (the chips then simply fire with the
 * commit — the honest default).
 *
 * The RAIL HALF (the direct TR) needs the two views: its promise is checked
 * against the diff the commit applies (`seedRailReward`), so a rating that
 * moved by anything else is never held — it ticks with the commit and names
 * itself.
 */
export function seedPlayedHeroRewardHold(before?: PlayerViewModel, after?: PlayerViewModel): void {
  // THE DEPARTURE HOLDS END HERE — in the commit's own block: the rows the shipment left already read the
  // applied number, so the release is no transition at all (and never a chip). Before the early returns: a
  // play with nothing else to hold still shipped.
  if (playedHeroState.active) {
    // A DEPARTURE'S CHIP IS ITS OWN EVENT (PL-725): the row ticked on its token's launch, and what the commit moves on
    // the same row beside it (the card's price after the law's bill) is a NEW cause — a fresh chip, never the departure's
    // still-visible «−6» swelling into «−17». A row the commit leaves where the departure put it (X87) reports nothing.
    breakDepartureChipMerges(after);
    releaseDepartures();
    // The one-play class (TR49): the shipment presented what the answer arms / spends ahead of the view — the
    // applied view now draws exactly that, so its holds settle in this same block (an arm still in the air keeps the
    // view's own chip invisible until its touchdown).
    settleArmedEffectHolds();
  }
  if (!playedHeroState.active || rewardHoldSeeded || (pendingRewards.length === 0 && pendingRail === undefined && pendingReactions.length === 0)) {
    return;
  }
  if (consoleReducedMotionActive()) {
    pendingRewards = [];
    pendingRail = undefined;
    pendingReactions = [];
    return;
  }
  rewardHoldSeeded = true;
  noteTransferTrail('hero:seed', {card: playedHeroState.card, rewards: pendingRewards.length, rail: pendingRail !== undefined});
  // ONE ANSWER (P82 · H1): the reactors this play's scene raises are THIS block's — never a group an earlier press left.
  heroReactionBlock = reactionDeclarationBlock();
  pendingRewards = rewardsOfThisAnswer(before, after);
  if (pendingRewards.length > 0) {
    heldRewards = [...pendingRewards];
    beginPanelRewardHold(pendingRewards);
  }
  seedReactions(before, after);
  const rail = withTheScalesOwnSteps(pendingRail, before, after);
  const card = playedHeroState.card;
  pendingRail = undefined;
  if (rail !== undefined && card !== undefined && rail.cause.length === 0 && rail.reactions.length > 0) {
    // No rating to ride: the answers are held here and tick one beat after the scene's own wave (PL-035).
    holdHeroAnswers(rail, before, after);
  } else if (rail !== undefined && card !== undefined && seedRailReward(playedHeroRailKey(card), rail, before, after)) {
    heldRailKey = playedHeroRailKey(card);
    heldRailAnswerTags = rail.answerTags;
  }
}

/**
 * A SCALE STEPS ON BY ITSELF, AND THE CARD THAT PUSHED IT TELLS THAT STEP TOO (the pass at the brink, 2026-12-28: Atmospheric Enhancers over 8 % of oxygen — two steps
 * printed, a third from the temperature the mark raises, and the rating told by nobody: +2 promised, +3 paid). In the action phase the field tells every step off
 * the diff; here the board is covered, and the promise is the card's print. The steps made beyond it are born on the icon that caused them — only when the rating
 * rose by exactly all of them.
 */
function withTheScalesOwnSteps(rail: RailReward | undefined, before?: PlayerViewModel, after?: PlayerViewModel): RailReward | undefined {
  const rating = (rail?.cause ?? []).filter((spec) => spec.resource === RATING_RAIL_KEY);
  const ofScales = rating.filter((spec) => spec.bornOn !== undefined && SCALE_RATING_ICONS.has(spec.bornOn));
  const last = ofScales.at(-1);
  const made = last === undefined || before === undefined || after === undefined ? undefined : scaleStepsMade(before.game, after.game);
  if (rail === undefined || last === undefined || made === undefined) {
    return rail;
  }
  const units = (specs: ReadonlyArray<ResourceTransferSpec>): number => specs.reduce((sum, spec) => sum + spec.amount, 0);
  const own = made.steps + (made.venusBonus ? 1 : 0) - units(ofScales);
  if (own <= 0 || (after?.thisPlayer.terraformRating ?? 0) - (before?.thisPlayer.terraformRating ?? 0) !== units(rating) + own) {
    return rail;
  }
  const at = rail.cause.lastIndexOf(last) + 1;
  const steps = Array.from({length: own}, () => ({...last, amount: 1}));
  return {
    ...rail, cause: [...rail.cause.slice(0, at), ...steps, ...rail.cause.slice(at)],
    ...(rail.vp !== undefined ? {vp: [...rail.vp.slice(0, at), ...steps.map(() => 0), ...rail.vp.slice(at)]} : {}),
  };
}

/** The gains the press promised that THIS answer paid. */
function rewardsOfThisAnswer(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): ReadonlyArray<ResourceTransferSpec> {
  const carried = rewardsThisAnswerCarries(pendingRewards, before, after);
  const held = rewardsAgainstAnswer && carried.length > 0 ? rewardsTheAnswerPaid(carried, before, after) : carried;
  const gainsOf = (specs: ReadonlyArray<ResourceTransferSpec>): Record<string, number> => {
    const rows: Record<string, number> = {};
    for (const spec of specs.filter((each) => each.direction !== 'loss')) {
      rows[railRowKey(spec)] = (rows[railRowKey(spec)] ?? 0) + spec.amount;
    }
    return rows;
  };
  // (…and nobody's earlier debt is read as paid by them.)
  notePlayGains(after, gainsOf(carried), gainsOf(held));
  return held;
}

/**
 * A CARD'S GAIN IS HELD WITH THE ANSWER THAT PAYS IT. The preview says what the card gives; the server says when: «Фора»
 * keeps its steel and its M€ for the player's own claim (or the window's end), another card asks a question first. Held
 * with the press's answer all the same, the row dipped by a gain nobody had paid and came back with a chip of its size —
 * and the real payout, told by its own scene later, read as a second one (the autopilot's game 251053). A row the server
 * paid less onto than the card promises leaves the wave: whoever pays it tells it. A server that does not count says
 * nothing, and the promise stands.
 */
function rewardsThisAnswerCarries(
  rewards: ReadonlyArray<ResourceTransferSpec>, before: PlayerViewModel | undefined, after: PlayerViewModel | undefined,
): ReadonlyArray<ResourceTransferSpec> {
  const promised = new Map<string, number>();
  for (const spec of rewards.filter((each) => each.direction !== 'loss')) {
    promised.set(railRowKey(spec), (promised.get(railRowKey(spec)) ?? 0) + spec.amount);
  }
  const unpaid = [...promised].filter(([row, amount]) => (paidOnRow(before, after, row) ?? amount) < amount).map(([row]) => row);
  if (unpaid.length === 0) {
    return rewards;
  }
  noteTransferTrail('hero:unpaid', {card: playedHeroState.card, rows: unpaid});
  return rewards.filter((spec) => spec.direction === 'loss' || !unpaid.includes(railRowKey(spec)));
}

/**
 * A HELD GAIN NEVER READS ITS ROW AT A NUMBER THE SERVER NEVER HELD — the card's gains a play whose answer may charge
 * the same rows after it (`rewardsAgainstAnswer`), checked against the two views row by row (`verifyRailReward`, the
 * rail half's own law). The rail reads «committed − held» through the beat: the campaign merge of Interplanetary
 * Cinematics on Teractor's 60 M€ plays the corporation (+30) and then charges the Merger fee (−42) in the same answer —
 * a held 30 read the rail at 18, a value no state of the game ever had (a lineage holding less than the fee read 0).
 * A row the answer moved by exactly the card's gains is held and its token flies; a row it moved otherwise is NOT held
 * and leaves the wave — its number changes with the commit, the gain and the fee in one, and the trail names it (the
 * fee then stands as a payment of its own, the next answer charges it, and the gain's row verifies and flies).
 */
function rewardsTheAnswerPaid(
  rewards: ReadonlyArray<ResourceTransferSpec>, before: PlayerViewModel | undefined, after: PlayerViewModel | undefined,
): ReadonlyArray<ResourceTransferSpec> {
  const rows = new Map<string, Array<ResourceTransferSpec>>();
  for (const spec of rewards) {
    const row = `${spec.channel}|${spec.resource}|${spec.direction ?? 'gain'}|${spec.targetCard ?? ''}`;
    rows.set(row, [...(rows.get(row) ?? []), spec]);
  }
  const paid: Array<ResourceTransferSpec> = [];
  const refused: Array<string> = [];
  for (const specs of rows.values()) {
    const verdict = verifyRailReward({cause: specs, reactions: []}, before, after);
    if (verdict.cause.length > 0) {
      paid.push(...specs);
    } else {
      refused.push(...verdict.mismatches);
    }
  }
  if (refused.length > 0) {
    noteTransferTrail('hero:gains', {card: playedHeroState.card, held: paid.length, refused});
  }
  return paid;
}

function freeRunGate(): void {
  cancelSceneSafety();
  const r = runResolve.take();
  r?.();
}

async function executeFlight(): Promise<void> {
  const card = playedHeroState.card;
  if (!playedHeroState.active || card === undefined) {
    return;
  }
  /**
   * THIS EPISODE, and nothing else.
   *
   * `active` alone is not a lifetime: `abortPlayedHero()` lowers it, but the
   * NEXT `armPlayedHero()` raises it again — so a continuation still suspended
   * on one of the awaits below wakes up inside a DIFFERENT play and happily
   * drives it (publishing `lifting`, blanking a source that is not its own).
   * The abort resolves the commit gate immediately, which is exactly why this
   * function routinely outlives the transaction that started it.
   *
   * `nonce` is bumped by every arm, so comparing it makes every await point
   * safe BY CONSTRUCTION rather than by remembering to add a check — which is
   * how the source-rect poll below came to be the one that was forgotten.
   */
  const episode = playedHeroState.nonce;
  const mine = () => playedHeroState.active && playedHeroState.nonce === episode;
  // THE SHIPMENT BEAT comes first — the price the play takes off the rail leaves into the card while it still
  // stands in the composer; only then does the card lift. Nothing of the scene below has started yet.
  await shipPrice(mine);
  if (!mine()) {
    return; // aborted during the shipment — the abort already cleaned up
  }
  // THE EVENT PAYS BEFORE IT LEAVES (P84 · DK): the commit is let through NOW, while the card still stands in the
  // composer — the transport applies the view and seeds every hold in its own block, and `endPlayedHero` pays the
  // rewards off the standing card's printed icons, then lets the lift go (`liftGo`).
  if (eventPaysBeforeLift()) {
    await openGateForPayBack(mine);
    if (!mine()) {
      return;
    }
  }
  playedHeroState.phase = 'preparing';
  // The table opens NOW (play-animation mode) so its +1 layout settles while
  // the card lifts; a manually-open table just gains the reserved slot. The
  // WORKSPACE host never opens the standalone overlay — its tableau is the
  // EMBEDDED stage the play composer reveals off this same phase, and the
  // landing target registers from there.
  if (playedHeroState.autoClose && playedHeroState.host === 'overlay') {
    playedHeroState.tableOpen = true;
  }
  const reduced = consoleReducedMotionActive();
  // AN EVENT TURNS OVER IN THE ARC and lands face down on its pile (the owner, 2026-11-01: the arc reads more premium
  // than a face-up landing turned on the stage) — it has already PAID, face up, before the lift (`payBackFromStandingCard`).
  const flipsInFlight = playedHeroState.isEvent;
  let sourceRect = captureSourceRect();
  // The source can be TRANSIENTLY unmeasurable: a fullscreen viewer's
  // close-flight still holds the slot empty (`con-zoom-hold`), a layout is a
  // frame from settling. A single-shot miss here used to degrade the whole
  // play to the no-flight fallback — the card TELEPORTED onto the tableau.
  // Poll briefly (≈430ms — covers the zoom return) before giving up; the
  // proxy then lifts from the settled slot, exactly where the card stands.
  if (sourceRect === undefined) {
    for (let i = 0; i < 26 && sourceRect === undefined && mine(); i++) {
      await frame();
      sourceRect = captureSourceRect();
    }
  }
  // ⚠️ THE POLL IS AN AWAIT POINT, so it needs the guard the scene's other await
  // points have (see the one before the flight below). An abort — an error path,
  // the 6 s arm safety, a play the server refused — can land INSIDE this loop, and
  // everything below then ran anyway: it published `phase = 'lifting'` ON TOP of
  // the abort's `failed`/`idle`, and the shell watches that phase to tear
  // `pendingPlayCard` down. So an aborted play went on driving the transaction it
  // had just cancelled.
  if (!mine()) {
    return; // aborted mid-scene — abort already cleaned up
  }

  if (sourceRect !== undefined) {
    playedHeroState.proxy = {card, isEvent: flipsInFlight, rect: sourceRect, face: {...sourceFace}};
    await nextTick();
  }
  const els = playedHeroState.proxy !== undefined ? stage?.els() : undefined;
  if (els !== undefined && playedHeroState.proxy !== undefined) {
    // Position the proxy pixel-perfect over the source, THEN blank the
    // source under it — same synchronous turn, no double vision, no flash.
    if (placeHeroProxy(els, playedHeroState.proxy.rect)) {
      holdSource();
    } else {
      playedHeroState.proxy = undefined;
    }
  } else {
    playedHeroState.proxy = undefined;
  }

  // The composer closes UNDER the (already independent) card; the shell
  // watcher on this phase tears pendingPlayCard down.
  playedHeroState.phase = 'lifting';

  // Lift and target preparation run in PARALLEL — the scene forms around
  // the moving card, never as sequential steps. The workspace hosts have
  // their aim ALREADY TAKEN (the arm measured the rest geometry during the
  // round trip), so the flight follows the lift with no hover; the standalone
  // overlay measures now, while the lift plays. Reduced motion skips the lift
  // beat (its hop below is the whole controlled transition). With no proxy
  // there is no flight — never stall waiting for a target it can't use.
  const hasProxy = playedHeroState.proxy !== undefined && els !== undefined;
  const prewarmed = prewarmedTarget;
  prewarmedTarget = undefined;
  let targetSettled = false;
  const targetPromise = (hasProxy ?
    // ONE BUDGET FOR THE LANDING PLACE, COUNTED FROM THE ARM. A prewarm that found no place handed the flight a whole
    // budget of its own: with no place to come at all (a play hosted by a step whose shelf is away — the start ⊃ hand ⊃
    // colony chain, `console-sponsor-colony`), the lifted card hung in the air for the prewarm's 1.8 s AND the flight's
    // 1.6 s before it dissolved in place — 3.4 s of a card that had nowhere to go, every run («no landing place
    // registered … did not come in 1600 ms», CI run 45110190541). The flight takes what is LEFT of the arm's budget,
    // and never less than a short floor (a place that registers on the answer's own flush still gets its frames).
    (prewarmed !== undefined ?
      prewarmed.then((aim) => aim.rect ?? awaitTargetRect(Math.max(TARGET_FLIGHT_FLOOR_MS, aim.deadline - flowClock().now()))) :
      awaitTargetRect()) :
    Promise.resolve(undefined)).then((r) => {
    targetSettled = true;
    return r;
  });
  if (hasProxy && els !== undefined && !reduced) {
    await playHeroLift(els, motionMs(HERO_LIFT_MS));
  }
  if (!targetSettled && mine()) {
    playedHeroState.awaitingTarget = true;
  }
  const target = await targetPromise;
  if (mine()) {
    playedHeroState.awaitingTarget = false;
  }

  if (!mine()) {
    return; // aborted mid-scene — abort already cleaned up
  }
  // THE SETUP HAS LET GO WHEN THE CARD LEAVES ITS LIFT (`landingSetupRelease.ts`): whatever is left of the composer's
  // release under the risen stage ends HERE, in the task that publishes the phase past the lift — every exit below.
  // It was a 110 ms fade beside a lift that hands over at 105: a frame in between painted the card flying over a
  // setup that still stood (`console-parliament-live`, 10 of 38 on a loaded box). An order now, not two clocks.
  settleLandingSetupRelease();
  if (playedHeroState.proxy === undefined || els === undefined) {
    // No-flight fallback (lost source element): the table is open, the
    // landing semantics stay — a short controlled beat, then commit.
    playedHeroState.phase = 'landing';
    await wait(reduced ? HERO_REDUCED_MS : 60);
    return;
  }
  if (target === undefined) {
    // Target never became measurable — dissolve the proxy in place and let
    // the reveal happen without a flight (never an approximate landing).
    playedHeroState.phase = 'landing';
    await disposeHeroProxy(els, motionMs(140));
    playedHeroState.proxy = undefined;
    return;
  }

  playedHeroState.phase = 'flying';
  const proxy = playedHeroState.proxy;
  const liveSource = currentProxyRect(els) ?? proxy.rect;
  const plan = planHeroPath({
    source: liveSource,
    // The scale ratio is measured against the box AT REST (the director's
    // base) — `liveSource` is the LIFTED proxy (×1.05), and planning the
    // scale against it landed every card 4.8 % short of its slot.
    sourceRest: proxy.rect,
    target,
    viewportW: window.innerWidth,
    viewportH: window.innerHeight,
    safeTop: 54 * conUiScale(),
  });
  // THE APEX SWAP: from the card's fastest frame on it wears the picture the
  // destination will paint, so the handoff compares two identical faces.
  const landing = landingFace();
  const onApex = () => {
    if (mine() && playedHeroState.proxy === proxy) {
      proxy.face = landing;
    }
  };
  if (reduced) {
    await playHeroReducedHop(els, target, HERO_REDUCED_MS, onApex, flipsInFlight);
  } else {
    await playHeroFlight(els, plan, {
      isEvent: flipsInFlight,
      durationMs: motionMs(HERO_FLIGHT_MS + HERO_LAND_MS),
      uiScale: conUiScale(),
      retarget: () => peekTargetRect(),
      onApex,
    });
  }
  playedHeroState.phase = 'landing';
}

/**
 * THE SHIPMENT BEAT (see `pendingSpends`): the price the play takes off the
 * rail flies into the standing card. Resolves when every token has been
 * absorbed (plus the absorb beat on the animation clock); a beat that cannot
 * be shown as promised resolves at once and names itself — the rows then tick
 * with the commit, honestly late. Never rejects.
 */
async function shipPrice(mine: () => boolean): Promise<void> {
  // THE LAW'S BILL GOES FIRST (PL-725): its token leaves the rail into the law's face and is absorbed there before the
  // card's own shipment starts — two prices, two departures, in the order the server charged them.
  const bill = shipLawBill(mine);
  if (bill !== undefined) {
    playedHeroState.phase = 'shipping';
    await bill;
    if (!mine()) {
      return;
    }
    await motionSpan(motionMs(TRANSFER_BEAT_MS), heroRun.scope ?? consoleSessionScope());
    if (!mine()) {
      return;
    }
    if (playedHeroState.bill === 'flying') {
      playedHeroState.bill = 'flown';
    }
  }
  const price = pendingPrice;
  pendingPrice = undefined;
  shipAbsorbs.splice(0);
  const stock = shipStockSpends(mine);
  const cards = shipCardPrice(price, mine);
  const alloys = shipAlloyPrice(mine);
  const target = shipTargetSpends(mine);
  // THE ONE-PLAY CLASS (TR49): an armed effect this play spends is drawn into the card, and what the card arms
  // leaves its printed glyph for the dock — in the same beat, while the card stands in its composer.
  const armed = shipArmedEffects(standingSourceEl(), beforeView, landingView, mine);
  // THE CARD PRICE OUT OF THE HAND (P86): the pre-selected discard comes off the dock BESIDE the other shipments —
  // the card lifts once the packet has LEFT (its carry started; never its touchdown — PL-099 / PL-104: a row ticks on
  // the departure), and the packet's landing on the pile runs beside the flight. No beat of its own (the P84 budget).
  const discard = shipDiscardPrice(mine);
  if (stock === undefined && cards === undefined && alloys === undefined && target === undefined && armed === undefined && discard === undefined) {
    return;
  }
  playedHeroState.phase = 'shipping';
  await Promise.all([stock, cards, alloys, target, armed, discard]);
  if (!mine()) {
    return;
  }
  // The absorb beat: the card takes the shipment in before it lifts — one beat of the animation clock (the runs
  // resolve at the TOUCHDOWN, so this beat is what keeps the card standing until the last token has been absorbed —
  // a shorter one lifted the card out from under a token still being absorbed: the TR52 transfer witness). An armed
  // spend alone resolves only once ABSORBED (its quick beat is its own) — no second beat (TR49, measured A/B).
  // EVERY shipment absorbed INTO the card is in this list — the alloy price (PL-1841 ①) was not, and the card lifted at
  // its touchdown: five stands saw the steel / titanium token absorbed under the hand's glass (2026-11-06).
  const intoCard = [stock, cards, alloys, target];
  if (intoCard.some((run) => run !== undefined)) {
    const beat = motionSpan(motionMs(TRANSFER_BEAT_MS), heroRun.scope ?? consoleSessionScope());
    // …and every token drawn into the card has finished its absorb (`shipAbsorbs`) — bounded: a guarded absorb always
    // reports, but the lift must never wait on a run that lost its callback.
    const absorbed = raceCeiling({
      id: 'played-hero:ship-absorb', owner: 'playedHero', what: 'every shipped token absorbed into the card',
      // (A CEILING, never a duration: it does not shorten with a faster motion setting — `motionCeilingMs`.)
      maxMs: motionCeilingMs(TRANSFER_BEAT_MS) + SHIP_ABSORB_GRACE_MS, detail: playedHeroState.card ?? '',
    }, Promise.all(shipAbsorbs.splice(0)));
    await Promise.all([beat, absorbed]);
  }
  if (mine() && playedHeroState.shipment === 'flying') {
    playedHeroState.shipment = 'flown';
  }
  if (mine() && playedHeroState.price === 'flying') {
    playedHeroState.price = 'flown';
  }
  if (mine() && playedHeroState.targetSpend === 'flying') {
    playedHeroState.targetSpend = 'flown';
  }
}

/** «Lichen: stock:plants +1» — what the card on stage gives, in its line's words. */
function gainedAs(specs: ReadonlyArray<ResourceTransferSpec>): string {
  return `${playedHeroState.card ?? 'the card'}: ${specs.map((spec) => `${railRowKey(spec)} +${spec.amount}${spec.targetCard !== undefined ? ` @ ${spec.targetCard}` : ''}`).join(', ')}`;
}

/** «Dirigibles: card-resource:floater −2» — a price in its line's words. */
function pricedAs(card: string | undefined, specs: ReadonlyArray<ResourceTransferSpec>): string {
  return `${card ?? 'the card'}: ${specs.map((spec) => `${railRowKey(spec)} −${spec.amount}${spec.targetCard !== undefined ? ` @ ${spec.targetCard}` : ''}`).join(', ')}`;
}

/** The fourth shipment (see `pendingDiscardDeparture`): resolves on the packet's departure, bounded. */
function shipDiscardPrice(mine: () => boolean): Promise<void> | undefined {
  const departed = pendingDiscardDeparture;
  pendingDiscardDeparture = undefined;
  if (departed === undefined) {
    return undefined;
  }
  playedHeroState.discard = 'leaving';
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = (how: 'left' | 'late') => {
      if (done) {
        return;
      }
      done = true;
      disarmBound();
      if (mine()) {
        playedHeroState.discard = how;
      }
      resolve();
    };
    // A GUARANTEED release of the run: the lift is let go at the bound, or when the play ends — never left waiting.
    const disarmBound = heroRun.guarantee(motionCeilingMs(DISCARD_DEPARTURE_MAX_MS), 'the discard\'s departure (the price leaves first)', () => finish('late'));
    void departed.then(() => finish('left'), () => finish('late'));
  });
}

/** A card's stored count in a view — on WHICHEVER seat's tableau holds it (an attack's target is a rival's). */
function cardCountIn(view: PlayerViewModel | undefined, card: string): number | undefined {
  for (const p of view?.players ?? []) {
    const model = p.tableau.find((c) => c.name === card);
    if (model !== undefined) {
      return model.resources ?? 0;
    }
  }
  return undefined;
}

/**
 * THE PRICE OFF A CARD THE COMPOSER CHOSE (PL-268, TR52 — «remove 2 data from ANY player's card»): one token per unit,
 * born on the answered target row's resource icon AS PAINTED (the row stands in the composer until the lift — the
 * visible double of a counter that lives on another seat's card), absorbed into the standing card's PRINTED icons of
 * that resource (the k-th token on the k-th icon — the action commit's icon grammar). Checked against the two views
 * first: the holder must have moved by exactly the promise beside what ELSE the play moves on it (`cardMovesOfThisAnswer`
 * — TR05 answering this card's own Science tag; Decomposers answering Soil Enrichment, #386; the card's price paid with card
 * resources); a holder that moved otherwise flies nothing and `playedHeroState.targetSpend` names why. Undefined — nothing to fly. Never rejects.
 */
function shipTargetSpends(mine: () => boolean): Promise<void> | undefined {
  const specs = pendingTargetSpends;
  pendingTargetSpends = [];
  const card = playedHeroState.card;
  if (specs.length === 0 || card === undefined || !mine()) {
    return undefined;
  }
  if (consoleReducedMotionActive()) {
    playedHeroState.targetSpend = 'reduced';
    return undefined;
  }
  const moves = cardMovesOfThisAnswer();
  const verified = specs.filter((spec) => {
    const a = cardCountIn(beforeView, spec.targetCard ?? '');
    const b = cardCountIn(landingView, spec.targetCard ?? '');
    const besides = (moves[`${railRowKey(spec)}@${spec.targetCard}`] ?? 0) + spec.amount;
    const ok = a !== undefined && b !== undefined && b - a === besides - spec.amount;
    if (!ok) {
      playedHeroState.targetSpend = `mismatch: ${spec.targetCard} ${a ?? '?'} → ${b ?? '?'} (promised −${spec.amount}${besides !== 0 ? `, besides ${besides >= 0 ? '+' : ''}${besides}` : ''})`;
    }
    return ok;
  });
  if (verified.length < specs.length) {
    PLAYED_TARGET_SPEND_STORY.untold('mismatch', 'ticked', `${card}: ${playedHeroState.targetSpend}`, {units: specs.length - verified.length});
  }
  if (verified.length === 0) {
    return undefined;
  }
  const el = standingSourceEl();
  if (el === undefined) {
    playedHeroState.targetSpend = 'no-source';
    PLAYED_TARGET_SPEND_STORY.untold('no-destination', 'ticked', `${pricedAs(card, verified)} — the card is not standing on screen`);
    return undefined;
  }
  // The birth: the card the units leave — the answered target row's MINIATURE of THAT card, as painted; the row's
  // resource icon when no miniature stands (a source-card target); a row not on screen flies nothing.
  const holder = String(verified[0].targetCard ?? '').replace(/["\\]/g, '');
  const icon = firstVisibleEnd(`.con-composer--play .con-composer__target [data-composer-card="${holder}"]`) ??
    firstVisibleEnd('.con-composer--play .con-composer__target .con-ptsel__imp-icon');
  if (icon === undefined) {
    playedHeroState.targetSpend = 'no-row';
    PLAYED_TARGET_SPEND_STORY.untold('no-source', 'ticked', `${pricedAs(card, verified)} — the chosen card's row is not on screen`);
    return undefined;
  }
  const anchors = resolveActionCommitAnchors(el, undefined);
  const origins = resolveSpendIconEnds(anchors, verified);
  playedHeroState.targetSpend = 'flying';
  return runToldTransfers(PLAYED_TARGET_SPEND_STORY, pricedAs(card, verified), {
    specs: verified,
    // A LOSS walks the geometry backwards: born at `destination` (the target row), absorbed at the printed icon —
    // both OBJECTS (T06), re-measured at the birth and on the final approach (the card lifts as the play lands).
    source: {end: bodyEnd(anchors.cardEl)},
    origins,
    destination: {el: icon, fx: 0.5, fy: 0.5},
    arrival: 'auto',
    // Drawn INTO the printed icons of the card they pay for: no settle, the short absorb (PL-140's spend grammar).
    absorb: 'quick',
    onAbsorbed: shipAbsorb(),
    onDegrade: (spec, why) => {
      playedHeroState.targetSpend = `degraded: ${why} (${spec.resource})`;
    },
  });
}

/**
 * The CARD-RESOURCE price (PL-163): one token per paid unit, born on the composer's pay row of that unit (its icon —
 * the satellite's visible double), absorbed into the standing card's printed cost badge. Undefined — nothing to fly.
 */
function shipCardPrice(price: PlayCardPrice | undefined, mine: () => boolean): Promise<void> | undefined {
  const card = playedHeroState.card;
  if (price === undefined || card === undefined || !mine()) {
    return undefined;
  }
  if (consoleReducedMotionActive()) {
    playedHeroState.price = 'reduced';
    return undefined;
  }
  // (…with its own part of those moves taken back out: what is left stands beside it.)
  const known = addCardRows(cardMovesOfThisAnswer(), price.reward.cause.map((spec) => ({...spec, direction: 'gain' as const})));
  const verdict = verifyRailReward({...price.reward, known}, beforeView, landingView);
  if (verdict.cause.length === 0) {
    playedHeroState.price = `mismatch: ${verdict.mismatches.join('; ')}`;
    PLAYED_PRICE_STORY.untold('mismatch', 'ticked', `${card}: ${verdict.mismatches.join('; ')}`);
    return undefined;
  }
  const el = standingSourceEl();
  if (el === undefined) {
    playedHeroState.price = 'no-source';
    PLAYED_PRICE_STORY.untold('no-destination', 'ticked', `${pricedAs(card, verdict.cause)} — the card is not standing on screen`);
    return undefined;
  }
  // The absorb point: the printed COST badge of the standing card (its body when the face prints none).
  const badge = el.querySelector<HTMLElement>('.pcard__cost-badge') ?? el.querySelector<HTMLElement>('.pcard__cost') ?? el;
  // An OBJECT end (T06): the badge is re-measured on the token's final approach.
  const absorb: TransferEnd = {el: badge, fx: 0.5, fy: 0.5};
  const flights: Array<Promise<void>> = [];
  for (const spec of verdict.cause) {
    const unit = price.units[price.reward.cause.indexOf(spec)];
    // The birth: the pay row's icon AS PAINTED (the law of visible ends) — a row not on screen flies nothing.
    const icon = unit === undefined ? undefined :
      firstVisibleEnd(`.con-composer--play .con-payrow[data-pay-unit="${unit}"] .con-payrow__icon`);
    if (icon === undefined) {
      playedHeroState.price = `no-row: ${unit ?? spec.resource}`;
      PLAYED_PRICE_STORY.untold('no-source', 'ticked', `${pricedAs(card, [spec])} — its pay row is not on screen`);
      continue;
    }
    playedHeroState.price = 'flying';
    flights.push(runToldTransfers(PLAYED_PRICE_STORY, pricedAs(card, [spec]), {
      specs: [spec],
      // A LOSS walks the geometry backwards: born at `destination` (the pay row), absorbed at the source — both objects.
      source: {end: absorb},
      destination: {el: icon, fx: 0.5, fy: 0.5},
      arrival: 'auto',
      onAbsorbed: shipAbsorb(),
      onDegrade: (_spec, why) => {
        playedHeroState.price = `degraded: ${why} (${spec.resource})`;
      },
    }));
  }
  return flights.length === 0 ? undefined : Promise.all(flights).then(() => undefined);
}

/**
 * THE CARD'S OWN PRICE IN ALLOYS (PL-1841 ① — see `pendingAlloyPrice`): one token per alloy row, born on the row's
 * digits (the loss walks the geometry backwards — destination the rail row, absorbed at the origin), absorbed into the
 * standing card's printed COST badge, the row ticking on the departure. Undefined — nothing to fly. Never rejects.
 */
function shipAlloyPrice(mine: () => boolean): Promise<void> | undefined {
  const reward = pendingAlloyPrice;
  pendingAlloyPrice = undefined;
  if (reward === undefined || playedHeroState.card === undefined || !mine()) {
    return undefined;
  }
  if (consoleReducedMotionActive()) {
    playedHeroState.alloyPrice = 'reduced';
    return undefined;
  }
  const card = playedHeroState.card;
  const verdict = verifyRailReward(reward, beforeView, landingView);
  if (verdict.cause.length === 0) {
    playedHeroState.alloyPrice = `mismatch: ${verdict.mismatches.join('; ')}`;
    PLAYED_PRICE_STORY.untold('mismatch', 'ticked', `${card}: ${verdict.mismatches.join('; ')}`);
    return undefined;
  }
  const el = standingSourceEl();
  if (el === undefined) {
    playedHeroState.alloyPrice = 'no-source';
    PLAYED_PRICE_STORY.untold('no-destination', 'ticked', `${pricedAs(card, verdict.cause)} — the card is not standing on screen`);
    return undefined;
  }
  const badge = el.querySelector<HTMLElement>('.pcard__cost-badge') ?? el.querySelector<HTMLElement>('.pcard__cost') ?? el;
  const absorb: TransferEnd = {el: badge, fx: 0.5, fy: 0.5};
  playedHeroState.alloyPrice = 'flying';
  return runToldTransfers(PLAYED_PRICE_STORY, pricedAs(card, verdict.cause), {
    specs: verdict.cause,
    source: {end: absorb},
    origins: verdict.cause.map(() => absorb),
    arrival: 'auto',
    absorb: 'quick',
    onArrive: (spec) => {
      if (mine()) {
        seedDeparture(spec);
      }
    },
    onAbsorbed: shipAbsorb(),
    onDegrade: (spec, why) => {
      playedHeroState.alloyPrice = `degraded: ${why} (${spec.resource})`;
    },
  }).then(() => {
    if (mine() && playedHeroState.alloyPrice === 'flying') {
      playedHeroState.alloyPrice = 'flown';
    }
  });
}

/**
 * THE LAW'S BILL (PL-725 — see `pendingBill`): one token per stock row of the law's price, born on its rail row's
 * digits, absorbed at the law face's printed cost (the action commit's icon grammar — the cost part of the action
 * row, then the row, then the face), the row ticking on the departure. Undefined — nothing to fly. Never rejects.
 */
function shipLawBill(mine: () => boolean): Promise<void> | undefined {
  const bill = pendingBill;
  pendingBill = undefined;
  if (bill === undefined || !mine()) {
    return undefined;
  }
  if (consoleReducedMotionActive()) {
    playedHeroState.bill = 'reduced';
    return undefined;
  }
  const verdict = verifyRailReward(bill.reward, beforeView, landingView);
  if (verdict.cause.length === 0) {
    playedHeroState.bill = `mismatch: ${verdict.mismatches.join('; ')}`;
    // (The move the check did not know — «−6 expected, −7 applied», Project Inspection — was the copied action's own price:
    // `repeatedActionMoves`.)
    LAW_BILL_STORY.untold('mismatch', 'ticked', `${playedHeroState.card}: ${verdict.mismatches.join('; ')}`);
    return undefined;
  }
  const standing = firstVisibleEnd(bill.targetSelector) as HTMLElement | undefined;
  const el = standing ?? (bill.playedSelector === undefined ? undefined : firstVisibleEnd(bill.playedSelector) as HTMLElement | undefined);
  if (el === undefined) {
    playedHeroState.bill = 'no-source';
    LAW_BILL_STORY.untold('no-destination', 'ticked', `${pricedAs(playedHeroState.card, verdict.cause)} — the law's face is not on screen to take it in`);
    return undefined;
  }
  const anchors = resolveActionCommitAnchors(el, undefined);
  const specs = verdict.cause;
  const origins = standing === undefined ? undefined : resolveSpendIconEnds(anchors, specs);
  // A card's resource of the price (P45's director) is BORN on that card's capsule as the player sees it — never on the
  // satellite under the workspace's glass; a capsule not painted degrades by name (the counter ticks with the commit).
  const capsule = bill.capsuleSelector;
  const capsuleEnd = (): TransferEndLike | undefined => {
    const at = capsule === undefined ? undefined : firstVisibleEnd(capsule) as HTMLElement | undefined;
    return at === undefined ? undefined : centreEndOf(at);
  };
  playedHeroState.bill = 'flying';
  return runToldTransfers(LAW_BILL_STORY, pricedAs(playedHeroState.card, specs), {
    specs,
    source: {end: bodyEnd(anchors.cardEl)},
    ...(origins === undefined ? {} : {origins}),
    // (With no source standing its capsule is nowhere either: the token is born on the resource's own home, as any other.)
    ...(standing === undefined ? {} : {destinationOf: (spec: ResourceTransferSpec) => (spec.channel === 'card-resource' ? capsuleEnd() : undefined)}),
    arrival: 'auto',
    // A LOSS releases at its LAUNCH: the row ticks the moment the token leaves it (a departure hold — released by the
    // commit's block against the applied view, which then shows only the card's own price moving).
    onArrive: (spec) => {
      if (mine()) {
        seedDeparture(spec);
      }
    },
    onDegrade: (spec, why) => {
      playedHeroState.bill = `degraded: ${why} (${spec.resource})`;
    },
  });
}

/** The STOCK spends of the play's effect (PL-107 — X87's plants and steel off the rail). Undefined — nothing to fly. */
function shipStockSpends(mine: () => boolean): Promise<void> | undefined {
  const reward = pendingSpends;
  pendingSpends = undefined;
  const card = playedHeroState.card;
  if (reward === undefined || card === undefined || !mine()) {
    return undefined;
  }
  if (consoleReducedMotionActive()) {
    playedHeroState.shipment = 'reduced';
    return undefined;
  }
  // The promise against the answer: every row the shipment names must have moved by exactly the shipment plus
  // the response's other known moves (the price). A row that disagrees is not flown — it ticks with the commit.
  const verdict = verifyRailReward(reward, beforeView, landingView);
  if (verdict.cause.length === 0) {
    playedHeroState.shipment = `mismatch: ${verdict.mismatches.join('; ')}`;
    PLAYED_SHIPMENT_STORY.untold('mismatch', 'ticked', `${card}: ${verdict.mismatches.join('; ')}`);
    return undefined;
  }
  // The standing card — the first MEASURABLE match of the source selector (a parked layer may hold the same
  // card identity with a zero rect). Its printed icons are where the tokens are absorbed: the k-th token of a
  // resource on the k-th icon that prints it (the action commit's own icon grammar), the card's body when the
  // face prints none.
  const el = standingSourceEl();
  if (el === undefined) {
    playedHeroState.shipment = 'no-source';
    PLAYED_SHIPMENT_STORY.untold('no-destination', 'ticked', `${card}: the card is not standing on screen to take its shipment in`);
    return undefined;
  }
  const anchors = resolveActionCommitAnchors(el, undefined);
  const specs = verdict.cause;
  const origins = resolveSpendIconEnds(anchors, specs);
  playedHeroState.shipment = 'flying';
  return runToldTransfers(PLAYED_SHIPMENT_STORY, pricedAs(card, specs), {
    specs,
    source: {end: bodyEnd(anchors.cardEl)},
    origins,
    arrival: 'auto',
    // A LOSS releases at its LAUNCH (the transfer language's own law): the row ticks the moment the token leaves
    // it — the departure hold is seeded right there, against the not-yet-applied view.
    onArrive: (spec) => {
      if (mine()) {
        seedDeparture(spec);
      }
    },
    onAbsorbed: shipAbsorb(),
    onDegrade: (spec, why) => {
      playedHeroState.shipment = `degraded: ${why} (${spec.resource})`;
    },
  });
}

/** Each departed stock row's chip merge ends here (the rail's chip key: `runId|color` · `<resource>.stock`). */
function breakDepartureChipMerges(view: PlayerViewModel | undefined): void {
  const runId = view?.runId;
  const color = view?.thisPlayer?.color;
  if (runId === undefined || runId === '' || color === undefined) {
    return;
  }
  for (const hold of departureHolds) {
    if (hold.channel === 'stock') {
      changeFeedbackManager.clearActive(`${runId}|${color}`, `${hold.resource}.stock`);
    }
  }
}

/** Seed ONE departure hold: from here the row reads `committed − amount` — the pre-commit value minus what just left.
 *  A CARD's resource (P45's director) holds that card's capsule the same way (gain-shaped on the card: `heldCardCapsule`
 *  then reads +amount, and the hero's capsule shows `live − amount` until the commit's block applies the view). */
function seedDeparture(spec: ResourceTransferSpec): void {
  const hold: ResourceTransferSpec = spec.channel === 'card-resource' && spec.targetCard !== undefined ?
    {channel: 'card-resource', resource: spec.resource, amount: spec.amount, targetCard: spec.targetCard} :
    {channel: 'stock', resource: spec.resource, amount: spec.amount};
  departureHolds.push(hold);
  beginPanelRewardHold([hold]);
}

/** A departure of THIS card's resource is held right now (the composer's hero reads `heldCardCapsule` only then). */
export function playedHeroHoldsCapsule(card: string): boolean {
  return departureHolds.some((hold) => hold.channel === 'card-resource' && hold.targetCard === card);
}

/**
 * The card standing in the composer (the lift's source) — the first VISIBLE match (T06 — the law of visible ends):
 * a folding stage, a slot under glass are measurable and are not a place a token may leave from or be drawn into.
 */
function standingSourceEl(): HTMLElement | undefined {
  return firstVisibleEnd(sourceSelector) as HTMLElement | undefined;
}

/** The body of the standing card as an OBJECT end (its middle) — the loss chains' card-level fallback. */
function bodyEnd(el: HTMLElement): TransferEnd {
  return {el, fx: 0.5, fy: 0.5};
}

/** The LANDING picture, resolved from the answer (see `HeroLandingFaceSpec`). */
function landingFace(): HeroFace {
  const spec = landingFaceSpec;
  const card = playedHeroState.card;
  const model = spec.model === 'tableau' && card !== undefined ?
    landingView?.thisPlayer?.tableau?.find((c) => c.name === card) : undefined;
  // THE CAPSULE THE STAGE WILL SHOW (PL-191): the committed count MINUS what is still to fly onto it — the receiving
  // stage's own reading (`capsuleModelFor`: committed − in flight). The committed model alone put the RESULT on the
  // landing proxy («14» on TR45's capsule while «+14» had not left yet), the real card under it then read «0», and the
  // capsule ticked to 14 again on the touchdown: a result before its cause, and a 14 → 0 → 14 flicker.
  const owed = card === undefined ? 0 : Math.max(0, (playedHeroCardGainTotals()[card] ?? 0) - cardResourceLanded(card));
  const face = model !== undefined && owed > 0 ? {...model, resources: Math.max(0, (model.resources ?? 0) - owed)} : model;
  return {lightweight: spec.lightweight, card: face};
}

/**
 * The POST-COMMIT half (called on nextTick after updatePlayerView): the
 * reserved slot turns real under the proxy (identical pixels), the proxy
 * dissolves, the result beat plays (delta-chips are already ticking on the
 * committed panel), then the system-opened table closes itself.
 */
export async function endPlayedHero(): Promise<void> {
  if (!playedHeroState.active) {
    return;
  }
  const episode = playedHeroState.nonce;
  const mine = () => playedHeroState.active && playedHeroState.nonce === episode;
  if (liftGo !== undefined) {
    // THE EVENT PAYS BEFORE IT LEAVES (P84 · DK): the view is applied and the holds are seeded — the pay-back plays off
    // the card standing in the composer, then the card lifts, turns over in the arc and lands on its pile; only then
    // does the landing's own half run (a reveal on the pile, the reading beat — nothing left to pay).
    // The gate's lift now waits for the pay-back's END, no longer for its start (`openGateForPayBack`).
    payBackBegan?.();
    payBackBegan = undefined;
    await payBackFromStandingCard(mine);
    if (!mine()) {
      return;
    }
    const landed = new Promise<void>((resolve) => {
      flightDone = resolve;
    });
    const go = liftGo;
    liftGo = undefined;
    payingFromStandingCard = false;
    payingComposerView.value = undefined;
    go?.();
    await raceCeiling({
      id: 'played-hero:payback-flight', owner: 'playedHero', what: 'the landing of the lifted card (the commit half of the pay-back waits for it)',
      maxMs: playedHeroFlightBoundMs() + PAYBACK_FLIGHT_GRACE_MS, detail: playedHeroState.card ?? '',
    }, landed);
    if (!mine()) {
      return;
    }
    // THE TOUCHDOWN IS PAINTED BEFORE THE REVEAL (animations.md § A MOTION IS RIGHT ON A SLOW FRAME, law 9). This half
    // was WAITING on the landing, so it ran in the very task of the flight's last tick: the card's rest pose and the real
    // card's reveal went into one frame, and on a starved frame the last pose the player saw in the air was the one
    // before — a step short of the slot (CI 2026-11-09, `console-play-landing-geometry`: the event alone, 1–3 px at FHD,
    // 47 / 81 px at 4K). Every other card reaches this half a commit later; the event waits for its rest to paint.
    await heroPoseNextFrame();
    if (!mine()) {
      return;
    }
  }
  playedHeroState.phase = 'committing';
  const els = stage?.els();
  if (els !== undefined && playedHeroState.proxy !== undefined) {
    // THE PLACE STANDS FIRST (`heroPlaceStill`) — its own entry has ended before it is measured or revealed: the control
    // measure below reads a place at rest, and the reveal paints the card at its full opacity under the proxy.
    await heroPlaceStill();
    if (!mine()) {
      return;
    }
    // THE CONTROL MEASURE — BEFORE the reveal, never after it. The in-flight
    // retarget lands the card on the slot's rest geometry by construction;
    // what this covers is a slot that moved AFTER the touchdown (a re-fit
    // between the landing and the commit — the embed seat's zoom re-solving
    // when a reveal mounts in the same zone was measured at 3–5 px). Any
    // remainder is TRAVELLED while the proxy is still the only card on
    // screen; a correction over an already painted card is a double image.
    // The read must happen here also because a landing place may stop being
    // addressable once it holds its card (the start dock's `[data-start-front]`
    // is the ARMED slot only).
    if (!consoleReducedMotionActive()) {
      // …AND IT IS A CONTROL OF A PLACE THAT STANDS. With no landing place registered any more (the surface that held
      // the slot left between the touchdown and the commit) and no seat of the arm's own, there is nothing to have
      // moved: the card is where its flight put it, and a wait for «a measurable landing slot» there can only end on
      // its ceiling — filed as a defect of a card that had already landed (the monkey's seed of the day on CI,
      // 2026-11-24 — `frontier-town-locked`, issue #118: «workspace:committing · no landing place registered»).
      const controllable = targetSelectorOverride !== undefined || frontTarget() !== undefined;
      const rest = peekTargetRect() ?? (controllable ? await awaitTargetRect(120) : undefined);
      const cur = currentProxyRect(els);
      if (!mine()) {
        return;
      }
      if (rest !== undefined && cur !== undefined &&
          (Math.abs(rest.x - cur.x) > 1 || Math.abs(rest.y - cur.y) > 1 || Math.abs(rest.w - cur.w) > 1)) {
        if (process.env.NODE_ENV !== 'production') {
          console.warn('[played-hero] the landing slot moved after the touchdown — travelling the remainder before the reveal',
            {dx: Math.round(rest.x - cur.x), dy: Math.round(rest.y - cur.y), dw: Math.round(rest.w - cur.w)});
        }
        await glideHeroOnto(els, rest, motionMs(120));
        if (!mine()) {
          return;
        }
      }
    }
    // THE FRAME-EXACT HANDOFF: the real card paints UNDER the proxy with the
    // same geometry and the same face, and the proxy is removed on the NEXT
    // painted frame — two identical frames, never a crossfade (a crossfade is
    // exactly the window in which every difference between the two copies
    // becomes visible).
    playedHeroState.revealed = true;
    await nextTick();
    if (!mine()) {
      return;
    }
    await hideHeroProxyNextFrame(els);
  } else {
    playedHeroState.revealed = true;
    await nextTick();
  }
  if (!mine()) {
    return;
  }
  playedHeroState.proxy = undefined;
  playedHeroState.phase = 'showing-result';
  const railKey = heldRailKey !== undefined && railRewardPending(heldRailKey) ? heldRailKey : undefined;
  // THE CARD'S PRINTED POINTS (TR55): a card whose play changes nothing but the score (Reds News Outlet, a «2 VP»
  // card with no gain) still owes the beat — its token is the whole story of the landing's result.
  const vpOwed = holdsVpShares(PLAYED_HERO_VP_OWNER);
  noteTransferTrail('hero:beat', {card: playedHeroState.card, rewards: pendingRewards.length, rail: railKey !== undefined, seeded: rewardHoldSeeded});
  if (rewardBeatOwed({rewards: pendingRewards.length, reactions: heldReactions.length, answers: heldAnswers.length, rail: railKey !== undefined, vp: vpOwed}) &&
    !consoleReducedMotionActive()) {
    // THE REWARD BEAT — the final chord of the play: the landed card is read
    // for a quiet moment, then its immediate gains emerge from it as
    // physical resource chips and land where they belong. Each touchdown
    // releases its metric from the panel reward hold, firing that delta chip
    // at the contact — the card is the visible source of the reward until
    // the last transfer completes.
    const rewards = pendingRewards;
    pendingRewards = [];
    // THE READ STARTS ON A PAINTED CARD (CI 2026-11-06, `console-sagitta` A / `console-venus-l1-shade` B2): the handoff
    // releases the landing place's hold, and a place may not have painted it yet — then it was the start's source seat
    // FADING IN on its own 160 ms opacity transition (the seat SNAPS now — the hand-over is one picture), on a starved
    // renderer still unpainted when a wall-clock read was over. Measured then, every rung of the ladder read «faded»,
    // the wave returned early and the printed «+31» / the rating ticked with no token at all. The beat waits for the
    // place it is born on (bounded — a place that never paints degrades exactly as before, by name).
    await heroPlacePainted(playedHeroState.card ?? '');
    if (!mine()) {
      return;
    }
    await wait(motionMs(TRANSFER_READ_MS));
    if (!mine()) {
      return;
    }
    const source = {selectors: heroRewardSourceSelectors(playedHeroState.card ?? '')};
    // A card the play FEEDS or WAKES scores on the touchdown of its own last token (TR27's law, TR55's ledger).
    const releaseFedVp = vpReleaseOnTouchdown(playedHeroState.card ?? '', [...rewards, ...heldReactions.map((r) => r.spec)]);
    const release = (spec: ResourceTransferSpec) => {
      releaseHeroReward(spec);
      releaseFedVp(spec);
    };
    const hooks = frontEffectHooks();
    if (playedHeroState.host === 'workspace' && hooks !== undefined) {
      // THE EFFECT RESOLUTION SEQUENCE (the receiving stage): card targets
      // first — each target physically EMERGES from its strip / its compact
      // mini family, the chips fly between the two card anchors, the target
      // SETTLES back with its gain; the rail wave then closes the beat. The
      // newly played card needs no emergence — it IS the front.
      const {railSpecs, cardSpecs} = splitPlayRewards(rewards);
      // The play's «+N» is born on the PRINTED icon of that resource in its on-play row — the icon the player read the
      // rule on: the card's OWN «+14 microbes» (TR45, PL-190) and a payload put on ANOTHER card alike (TR56 «КУДА
      // ЛЯЖЕТ», П6: «3 [мех] ИЛИ 3 [истребитель] ИЛИ 6 [аэростат]» — the chosen branch's own icon, never the row's
      // first); a card that prints none keeps the shared spawn point.
      const payGains = (specs: ReadonlyArray<ResourceTransferSpec>) => {
        const origins = heroGainOrigins(playedHeroState.card ?? '', specs);
        return runToldTransfers(PLAYED_GAIN_STORY, gainedAs(specs),
          {specs, source, ...(origins !== undefined ? {origins} : {}), arrival: 'auto', onArrive: release, onAbsorbed: stageAbsorb()});
      };
      for (const step of receiveSteps(cardTargetGroups(cardSpecs, playedHeroState.card as CardName), hooks)) {
        if (!mine()) {
          return;
        }
        // A STEP IS A WAIT OF THE HERO'S RUN: the abort and the hold's ceiling end the run, and this wait with it — the
        // beat never waits for a stage's move (an emergence on GSAP's clock stands while the page does not paint). The
        // step's scene is the hero's and leaves with it (`abortPlayedHero`).
        await raceCeiling({
          id: 'played-hero:receive-step', owner: 'playedHero', what: 'a receive step of the played card (a target emerges, is paid, goes home)',
          maxMs: motionCeilingMs(RECEIVE_STEP_MAX_MS), detail: playedHeroState.card ?? '',
        }, receiveStepOnStage(step, hooks, payGains), heroRun.scope ?? consoleSessionScope());
        if (!mine()) {
          return;
        }
      }
      if (mine()) {
        await railWaveWithPrintedVp(railSpecs, source, release);
      }
    } else {
      await railWaveWithPrintedVp(rewards, source, release);
    }
    if (!mine()) {
      return;
    }
    // THE TABLE'S ANSWER ON THE CARDS (К-S1): the holders the play woke, each its own group after the card's own
    // gains — before the TR, which stays last.
    const onCards = await flyHeroReactions(source, release, hooks);
    // THE TABLE'S ANSWER ON THE RAIL with no rating to ride (PL-035): one beat after the wave's last touchdown — FLOWN
    // from the landed card's printed tag that woke it (T06), ticking on its touchdown; a party's answer ticks.
    await answerHeroAfterWave(onCards);
    // Belt-and-braces: any hold of OURS a degraded transfer left behind snaps to
    // the committed truth now (its chip fires marginally late, never lost).
    releaseHeroRewards();
    // …and a fed card's points whose token never reached it tick now, NAMED beside the score cell (TR55).
    releaseVpShares(PLAYED_HERO_VP_OWNER, {untold: {reason: 'no-destination', what: 'the fed card was not reached by its resource\'s token'}});
    if (!mine()) {
      return;
    }
    if (railKey !== undefined) {
      // THE TR, LAST: after the card's own gains, the token is born on the
      // printed TR of the card that just landed (an EVENT's too — it pays face
      // up and turns over only after, P84 · DK), the rating and its VP cell tick on
      // the touchdown, and the table's answer (the ruling Greens' M€) one beat
      // after — `flyRailReward` resolves once all of it has ticked.
      const born = new Map<string, number>();
      await awaitHeroRewardPlace(playedHeroState.card ?? '');
      await flyRailReward(railKey, (spec) => heroRailOrigin(playedHeroState.card ?? '', spec, born),
        heroAnswerFlight(playedHeroState.card ?? '', heldRailAnswerTags));
      heldRailKey = undefined;
      if (!mine()) {
        return;
      }
    }
    playedHeroState.told = true;
    await skippablePause(motionMs(TRANSFER_RESIDUAL_PAUSE_MS));
  } else {
    // The RESOLVED-TABLEAU beat: the workspace stage reads shorter than the
    // standalone overlay's result pause — the player is already inside the
    // scene, the state is on screen, a long hold would be a stall.
    const idlePause = playedHeroState.host === 'workspace' ? HERO_RESOLVED_BEAT_MS : HERO_RESULT_PAUSE_MS;
    const pauseMs = consoleReducedMotionActive() ? HERO_REDUCED_PAUSE_MS :
      (followUpPending ? HERO_RESULT_PAUSE_FOLLOWUP_MS : idlePause);
    playedHeroState.told = true;
    await skippablePause(motionMs(pauseMs));
  }
  if (!mine()) {
    return;
  }
  if (hasPendingPlayedReturns()) {
    // THE RETURN BEAT — the play's closing movement (Astra Mechanica): the
    // cards it sent back to hand rise out of the pile they were lying in,
    // turn face to the camera, and the standard intake carries them into the
    // dock. It runs INSIDE the still-open table (one continuous scene) and
    // the transaction finishes only after they have landed.
    playedHeroState.phase = 'returning';
    // (Where the played card stands NOW — the packet lifts from it when the play's host opened no table.)
    const landed = peekTargetRect();
    await runPlayedCardReturns(landed !== undefined ? {left: landed.x, top: landed.y, width: landed.w, height: landed.h} : undefined);
    if (!mine()) {
      return;
    }
  }
  // THE STAGE STANDS UNTIL ITS OWN TOKENS ARE ABSORBED (T06): a resource landing on a card of this scene finishes its
  // contact beat ON that card — the scene dissolving under it left the token hanging over the board where the card was
  // (the stand: Pets' animal, 1094 px off any object at fhd, 2094 at 4K). Every absorb resolves (the director's guard).
  // …and THE LAW OF THE FOLD (T09 / BY) asks the stage itself: no token still to be born on it (a TR off the landed card,
  // an answer off its printed tag), none still to be absorbed on it — whichever run flew it.
  // THE ABSORBS ARE THIS PLAY'S (FREEZE ZERO, stage 3): the list is taken in the turn this episode was asked for
  // (`mine()` above — a fold that outlived its play never takes the next play's), and the wait is a row of the hero's
  // run, bounded by a ceiling — the twin of the lift's (`played-hero:ship-absorb`): every touchdown is behind us, so what
  // is still owed is one absorb's beat; a run that lost its callback never holds the fold.
  const owed = stageAbsorbs.splice(0);
  if (owed.length > 0) {
    await raceCeiling({
      id: 'played-hero:stage-absorb', owner: 'playedHero', what: 'every token landed on the stage absorbed',
      // (A CEILING, never a duration: it does not shorten with a faster motion setting — `motionCeilingMs`.)
      maxMs: motionCeilingMs(TRANSFER_BEAT_MS) + SHIP_ABSORB_GRACE_MS, detail: playedHeroState.card ?? '',
    }, Promise.all(owed), heroRun.scope ?? consoleSessionScope());
  }
  await surfaceClear(typeof document === 'undefined' ? null : document.querySelector('.con-recv'));
  if (!mine()) {
    return;
  }
  playedHeroState.phase = 'closing';
  if (playedHeroState.autoClose && playedHeroState.tableOpen) {
    playedHeroState.tableOpen = false;
    await wait(motionMs(HERO_CLOSE_MS));
  } else if (playedHeroState.host === 'workspace') {
    // The WORKSPACE folds on this phase (the shell watcher tears the whole
    // hand workspace down to the board) — hold the transaction through its
    // dissolve so follow-up surfaces arrive onto a settled board, mirroring
    // the overlay's own close beat.
    await wait(motionMs(HERO_CLOSE_MS));
  }
  // (Its own play only — a fold that outlived it never finishes the next one.)
  if (!mine()) {
    return;
  }
  finish();
}

// ── THE EVENT PAYS BEFORE IT LEAVES (P84 · DK, the owner's direction of 2026-11-01) ──────────────────────────────
//
// The physical game plays an event FACE UP, applies it, and only then lays it face down. The arc's flip is the scene's
// premium gesture (the owner: «прошлая сцена посадки "в дуге" воспринималась более премиально»), so the turn stays in the
// arc and the event lands face down on its pile — and its pay-back moves to where the face is still up: the card standing
// in the composer, BEFORE the lift (the moment the price's shipment already uses — PL-107). Every token is born on the
// card's PRINTED icon (the one icon grammar, `resolvePlayGainIconEnds`), a card-resource gain lands on the holder the
// composer shows (its target row's miniature), the table's answers come from their reactors as ever, the TR last. The
// commit is let through for it (`openGateForPayBack`) so every hold is the commit block's own — the ordinary machinery,
// no second presentation of a gain ahead of the view. After the landing the beat has nothing left to pay: a reveal on
// the pile and the reading pause. An event that cannot pay there (no standing card, reduced motion, nothing to pay) keeps
// the old road (pays after the landing, off the pile).

/** TRUE while the pay-back plays off the standing card — `heroRewardPlace` answers that card. */
let payingFromStandingCard = false;
/**
 * THE VIEW THE COMPOSER KEEPS while the event pays before its lift: the view the player confirmed the play on. The commit
 * is let through for the pay-back, and a composer reading the applied view re-derives its answered rows against a new
 * state version — the target row lost its answer (`playedTargetResultLive`) and with it the holder's miniature the
 * floaters fly into (the stand's first red of this rework). Reactive (a shallow ref — the view is never made deep).
 */
const payingComposerView = shallowRef<PlayerViewModel | undefined>(undefined);

/** The view the play composer reads while the event pays before its lift; undefined — the live one. */
export function playedHeroComposerView(): PlayerViewModel | undefined {
  return payingComposerView.value;
}
/** The lift's go, given by the pay-back (`endPlayedHero`); set while the flight waits for it. */
let liftGo: (() => void) | undefined;
/** The landing's signal to a commit half that ran BEFORE the flight (the pay-back's). */
let flightDone: (() => void) | undefined;
/** How long the pay-back's commit half waits for the flight beyond its own length (a lost landing never wedges it). */
const PAYBACK_FLIGHT_GRACE_MS = 3000;
/** How long a flight waits for a pay-back that never comes (the commit lost — the event lifts anyway). */
const PAYBACK_WAIT_MAX_MS = 8000;
/**
 * …that bound is the pay-back's START (the answer applied, `endPlayedHero` paying). Once it pays, the lift waits for
 * its END — the pay-back's own bounds come first (every token's guard, the surface clear's 9 s); this is the ceiling of
 * a pay-back that never ends. Never motion-scaled down.
 */
const PAYBACK_PLAY_MAX_MS = 20_000;
/**
 * The ceiling of ONE receive step of the reward beat (a target emerges, is paid, goes home) that never ends — the step's
 * own bounds come first (every leg's, every token's guard, the surface clear's 9 s). Never motion-scaled down.
 */
const RECEIVE_STEP_MAX_MS = 20_000;
/** The pay-back has begun (`endPlayedHero`) — set while the gate's lift waits for it to start. */
let payBackBegan: (() => void) | undefined;

/**
 * THE STAGED LANDING CEREMONY is running (`runStagedPlayedLanding`) — the PRE-COMMIT half of a play whose commit is the
 * board's cell, later. Nothing will be submitted while it runs, so nothing can pay before its lift: waiting for a pay-back
 * there waited for a commit that waits for this very lift (the owner's field freeze of 2026-11-08 — Flooding, −1 VP on its
 * face: the card stood 9 s in the composer, the board opened only past `PAYBACK_WAIT_MAX_MS`). The staged play's gains fly
 * from the placed tile after the real commit (`runStagedSealWave`).
 */
let stagedCeremony = false;

/** Does this play pay before its lift? An EVENT with something to pay, standing in the composer, full motion. */
function eventPaysBeforeLift(): boolean {
  if (!playedHeroState.isEvent || stagedCeremony || consoleReducedMotionActive()) {
    return false;
  }
  const standing = standingSourceEl();
  if (standing === undefined) {
    return false;
  }
  return pendingRewards.length > 0 || pendingRail !== undefined || pendingReactions.length > 0 ||
    standing.querySelector('.pcard__vp') !== null;
}

/**
 * Let the commit through BEFORE the lift and wait for the pay-back's go: the transport applies the view, seeds the holds
 * in its block and calls `endPlayedHero`, which pays and gives the go. Bounded — a commit that never comes lifts anyway.
 */
async function openGateForPayBack(mine: () => boolean): Promise<void> {
  payingFromStandingCard = true;
  payingComposerView.value = beforeView;
  playedHeroState.payback = 'paying';
  // The card still stands in the composer — the pre-lift beat is the shipment's phase (the stage stays down).
  playedHeroState.phase = 'shipping';
  const go = new Promise<void>((resolve) => {
    liftGo = resolve;
  });
  let paying = false;
  const began = new Promise<void>((resolve) => {
    payBackBegan = () => {
      paying = true;
      resolve();
    };
  });
  capturePlayedCardReturnSource();
  freeRunGate();
  // THE WAIT GRAPH (Э4): the lift waits for the play's ANSWER — a node with that target, so a lift waiting for a commit
  // nobody sends ends on its ceiling, said (the target is the TRANSPORT's apply — the wire flag drops before it, and as a
  // «server» target every ordinary pay-back read as a dead end in the field export of 2026-11-09);
  // a pay-back that never came is said once (`[wait-graph] ceiling played-hero:payback`).
  await raceCeiling({
    id: 'played-hero:payback', owner: 'playedHero', what: 'the play\'s answer (the pay-back off the standing card)',
    maxMs: PAYBACK_WAIT_MAX_MS, detail: playedHeroState.card ?? '',
  }, began);
  if (!paying && mine()) {
    payBackBegan = undefined;
  }
  if (liftGo !== undefined && paying && mine()) {
    // THE PAY-BACK IS PLAYING (FLAKE ZERO · class N): the 8 s bounded its START, never its length — counted from the gate
    // over the whole pay-back, it ran out on a slow renderer while tokens were still leaving the card, and the event
    // lifted mid-pay-back. Its go comes at its END; this ceiling only catches one that never ends.
    await raceCeiling({
      id: 'played-hero:payback-play', owner: 'playedHero', what: 'the pay-back off the standing card (its last token left the card)',
      maxMs: motionCeilingMs(PAYBACK_PLAY_MAX_MS), detail: playedHeroState.card ?? '',
    }, go);
  }
  if (liftGo !== undefined && mine()) {
    // The pay-back never came: lift with nothing paid here (the landing's half pays off the pile, the old road).
    liftGo = undefined;
    payingFromStandingCard = false;
    payingComposerView.value = undefined;
    playedHeroState.payback = 'late';
  }
}

/**
 * THE PAY-BACK off the standing card (the view applied, the holds seeded): the card's own gains — every channel on its
 * printed icon, a card-resource gain onto the composer's miniature of its holder —, its printed points, the table's
 * answers, the TR last; the card stands until every token born on it has LEFT it (the fold law).
 */
async function payBackFromStandingCard(mine: () => boolean): Promise<void> {
  const card = playedHeroState.card ?? '';
  const standing = standingSourceEl();
  if (standing === undefined || card === '') {
    payingFromStandingCard = false;
    playedHeroState.payback = 'no-source';
    return;
  }
  const railKey = heldRailKey !== undefined && railRewardPending(heldRailKey) ? heldRailKey : undefined;
  const rewards = pendingRewards;
  pendingRewards = [];
  const source = {selectors: [sourceSelector]};
  const releaseFedVp = vpReleaseOnTouchdown(card, [...rewards, ...heldReactions.map((r) => r.spec)]);
  const release = (spec: ResourceTransferSpec) => {
    releaseHeroReward(spec);
    releaseFedVp(spec);
  };
  // A card-resource gain lands on the holder the composer SHOWS — its target row's miniature (a flight end, PL-162);
  // a holder it does not show keeps the ordinary ladder.
  const onComposerCard = (spec: ResourceTransferSpec): TransferEnd | undefined => {
    if (spec.channel !== 'card-resource' || spec.targetCard === undefined) {
      return undefined;
    }
    const name = escapeName(spec.targetCard);
    // …or the START SHELF's top face (P43 · EN): a prelude's «add N here» lands on its OWN capsule on the shelf it just
    // settled on — the shelf is a receiving host (TR82), so the tokens are born on the printed «6 [science]» and tick it.
    const mini = firstVisibleEnd(`.con-composer--play [data-composer-card="${name}"]`) ??
      firstVisibleEnd(`.con-start__played [data-played-face="${name}"] .con-splayed__face`);
    return mini === undefined ? undefined : {el: mini, fx: 0.5, fy: 0.5};
  };
  await railWaveWithPrintedVp(rewards, source, release, onComposerCard);
  if (!mine()) {
    return;
  }
  await answerHeroAfterWave(await flyHeroReactions(source, release, undefined));
  releaseHeroRewards();
  releaseVpShares(PLAYED_HERO_VP_OWNER, {untold: {reason: 'no-destination', what: 'the fed card was not reached by its resource\'s token'}});
  if (!mine()) {
    return;
  }
  if (railKey !== undefined) {
    const born = new Map<string, number>();
    await awaitHeroRewardPlace(card);
    await flyRailReward(railKey, (spec) => heroRailOrigin(card, spec, born), heroAnswerFlight(card, heldRailAnswerTags));
    heldRailKey = undefined;
  }
  // The card stands until every token born on it has LEFT it, and the composer until every token landing IN it (a holder's
  // miniature) has been ABSORBED there — the CI-like stand (no GPU) saw the floater still fading on the miniature while
  // the composer let go: «+2» over the hand's glass. The fold law (`surfaceClear`) on the whole composer.
  await surfaceClear(standing.closest<HTMLElement>('.con-composer--play') ?? standing);
  if (mine()) {
    playedHeroState.payback = 'paid';
  }
}

/** A / B during the result beat: accelerate the close — never a cancel. */
export function skipPlayedHeroResult(): void {
  pauseResolve.settle();
}

// ── STAGED PLAY (docs/TILE_PLAY_STAGED_COMMIT.md §8-bis) ────────────────────
//
// The tabletop ritual is «карта ложится на стол → тайл на поле», so a STAGED
// play keeps the landing ceremony — the card physically lifts off the composer
// and lands on its family stack — BEFORE anything is submitted. The ceremony
// is the PRE-COMMIT half of this very transaction, run without a server
// response: no detect (there is nothing to verify — nothing happened), no
// reveal (the reserved slot never turns real: the proxy IS the landed card),
// no reward beat (the gains fly from the PLACED TILE after the real commit),
// and no counter ticks (the server was not touched). Reversibility rules:
// B later restores the composer whole; a mid-ceremony failure aborts through
// the ordinary abort (source restored, 'failed' re-arms the CTA).

/**
 * Run the staged landing: lift → arc → touchdown on the family stack.
 * Resolves TRUE when the ceremony completed (the proxy rests on the stack),
 * FALSE when it aborted mid-flight (the abort already cleaned up and the
 * composer is intact). Arm with `armPlayedHero` first (no rewards).
 */
export async function runStagedPlayedLanding(): Promise<boolean> {
  if (!playedHeroState.active || playedHeroState.card === undefined) {
    return false;
  }
  // No response will ever detect this transaction — consume the arm ourselves
  // and drop the arm safety (the scene safety below is the ceremony's bound).
  claimed = true;
  cancelArmSafety();
  const episode = playedHeroState.nonce;
  // A stalled ceremony must not wedge the play — degrade to the abort, which restores the composer for an honest
  // retry. PACING: it must not run once the play is over. Bounded by the flight's own inner bounds
  // (`playedHeroFlightBoundMs`) — never short of them, or a slow ceremony is aborted mid-air.
  cancelSceneSafety = heroRun.after(playedHeroFlightBoundMs(),
    'the staged ceremony\'s safety', () => abortPlayedHero());
  stagedCeremony = true;
  try {
    await executeFlight();
  } finally {
    stagedCeremony = false;
  }
  cancelSceneSafety();
  return playedHeroState.active && playedHeroState.nonce === episode;
}

/**
 * End the staged landing at the HANDOFF to the board: the proxy — the one
 * visible body of the landed card — fades out while the workspace it lies in
 * plays its own leave, so the card dissolves WITH its context (never a lone
 * card floating over the board, never an emptied slot under a still-standing
 * stage). The transaction then finishes with zero reveal ever having
 * happened; the card's REAL tableau entry arrives with the commit, later,
 * on a screen where the tableau is not visible.
 */
export async function finishStagedPlayedLanding(): Promise<void> {
  if (!playedHeroState.active) {
    return;
  }
  const els = stage?.els();
  if (els !== undefined && playedHeroState.proxy !== undefined) {
    await disposeHeroProxy(els, motionMs(200));
  }
  playedHeroState.proxy = undefined;
  finish();
}

/**
 * Abort — server error, network failure, safety timer, unmount. Restores
 * the blanked composer card, drops the proxy, frees the commit gate, and
 * flags `failed` for one flush (the shell re-arms the composer CTA on it).
 */
export function abortPlayedHero(): void {
  if (!playedHeroState.active && !runResolve.armed) {
    return;
  }
  clearTimers();
  const els = stage?.els();
  if (els !== undefined) {
    killHeroTweens(els);
  }
  restoreSource();
  // The reward beat unwinds with the scene: mid-flight chips unmount with
  // zero trace and the panel snaps to the committed truth (any released
  // hold fires its chips in one honest transition — never a stale hold).
  abortResourceTransfers();
  // The return beat unwinds with the scene too — and its dock withhold is
  // released, so cards the server DID move into the hand can never be lost
  // behind a failed animation.
  abortPlayedCardReturns();
  // The receive step on stage is the hero's (a target emerged for this play's gains): it ends with the scene — its
  // notification hold released, its next phase never played (the scene re-reads its epoch after every move).
  if (cardReceiveActive() && cardReceiveState.host === 'played') {
    abortCardReceive();
  }
  releaseHeroRewards();
  releaseHeroRail('aborted');
  // The score cell's shares this scene held tick now, named (a play that landed and was not shown still scored).
  releaseVpShares(PLAYED_HERO_VP_OWNER, {untold: {reason: 'host-gone', what: 'the play\'s scene was aborted'}});
  dropVpClaim(PLAYED_HERO_VP_OWNER);
  releaseArmedEffectHolds();
  // An aborted ritual puts the card back in its composer — what it was drawing out of the dock is armed again.
  releaseStagedArmedSpends();
  pendingReactions = [];
  heldReactions = [];
  // A failed play ships nothing: the rows the shipment left return to the truth (one honest transition).
  releaseDepartures();
  pendingSpends = undefined;
  pendingPrice = undefined;
  knownCardSpends = [];
  pendingAlloyPrice = undefined;
  pendingBill = undefined;
  pendingDiscardDeparture = undefined;
  beforeView = undefined;
  pendingRewards = [];
  rewardsAgainstAnswer = false;
  rewardHoldSeeded = false;
  targetSelectorOverride = undefined;
  answerLanding = undefined;
  prewarmedTarget = undefined;
  landingView = undefined;
  playedHeroState.proxy = undefined;
  playedHeroState.revealed = false;
  playedHeroState.told = false;
  playedHeroState.payback = '';
  payingFromStandingCard = false;
  payingComposerView.value = undefined;
  liftGo = undefined;
  payBackBegan = undefined;
  flightDone = undefined;
  playedHeroState.awaitingTarget = false;
  playedHeroState.tableOpen = false;
  playedHeroState.phase = 'failed';
  pauseResolve.settle();
  freeRunGate();
  heroRun.end({how: 'cancelled', reason: 'the play was aborted'});
  // One flush later the transaction is fully idle (watchers saw 'failed').
  void nextTick(() => {
    if (playedHeroState.phase === 'failed') {
      playedHeroState.phase = 'idle';
      playedHeroState.card = undefined;
      playedHeroState.host = 'overlay';
    }
  });
}

function finish(): void {
  clearTimers();
  restoreSource();
  // Safety — a beat that never ran (a path that skipped the return) must not
  // leave its dock withhold behind; a completed one already cleared itself.
  abortPlayedCardReturns();
  releaseHeroRewards(); // safety — the reward beat leaves it empty
  pendingReactions = [];
  heldReactions = [];
  releaseHeroRail('finished'); // safety — the reward beat flies it; an ending that skipped the beat lets go
  // …and the score cell's shares (TR55): the beat flies / releases them; an ending that skipped it names them.
  releaseVpShares(PLAYED_HERO_VP_OWNER, {untold: {reason: 'interrupted', what: 'the play\'s scene ended before its score beat'}});
  dropVpClaim(PLAYED_HERO_VP_OWNER);
  releaseDepartures(); // safety — the commit's block released them; an ending that skipped the commit lets go
  settleArmedEffectHolds(); // safety — the commit settled them; an ending that skipped the commit lets go (TR49 class)
  pendingSpends = undefined;
  pendingPrice = undefined;
  knownCardSpends = [];
  pendingAlloyPrice = undefined;
  pendingBill = undefined;
  pendingDiscardDeparture = undefined;
  beforeView = undefined;
  pendingRewards = [];
  rewardsAgainstAnswer = false;
  rewardHoldSeeded = false;
  targetSelectorOverride = undefined;
  answerLanding = undefined;
  prewarmedTarget = undefined;
  landingView = undefined;
  playedHeroState.phase = 'idle';
  heroRun.end();
  playedHeroState.card = undefined;
  playedHeroState.isEvent = false;
  playedHeroState.host = 'overlay';
  playedHeroState.revealed = false;
  playedHeroState.told = false;
  playedHeroState.payback = '';
  payingFromStandingCard = false;
  payingComposerView.value = undefined;
  liftGo = undefined;
  payBackBegan = undefined;
  flightDone = undefined;
  playedHeroState.awaitingTarget = false;
  playedHeroState.tableOpen = false;
  playedHeroState.proxy = undefined;
}

// ── internals ───────────────────────────────────────────────────────────────

const COMPOSER_SOURCE_SELECTOR = '.con-composer--play [data-zoom-handoff="play-card"] :is(.card-container, .pcard)';
/** WHERE the current transaction's card lifts from (set at arm). */
let sourceSelector: string = COMPOSER_SOURCE_SELECTOR;
/** An arm-scoped LANDING override (undefined → the registered tableau
 *  anchor). The start scene points a draw-effect play at its source column. */
let targetSelectorOverride: string | undefined;
/** A landing place given by a selector marks itself with this when it lays its card out by a zoom of its own width over
 *  the natural face (the start's effect-source seat). */
export const LANDING_LAID_ATTR = 'data-landing-laid';
/** The arm's question to the ANSWER about its landing place (`landingByAnswer` — asked once, in `runPlayedHero`). */
let answerLanding: ((answer: PlayerViewModel, before: PlayerViewModel | undefined) => string | undefined) | undefined;
/** The faces of the current transaction (set at arm — see `HeroFace`). */
let sourceFace: HeroFace = {lightweight: false};
let landingFaceSpec: HeroLandingFaceSpec = {lightweight: true, model: 'tableau'};
/** The authoritative answer the landing face is drawn from (set at run). */
let landingView: PlayerViewModel | undefined;
/** The aim taken during the round trip (workspace hosts — see the arm). */
let prewarmedTarget: Promise<{rect: HeroRect | undefined, deadline: number}> | undefined;
/** The shared "slot is empty" cascade rule (cardExitDirector.HOLD_CLASS). */
const HOLD_CLASS = 'con-deal-hold';

function captureSourceRect(): HeroRect | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }
  // The first MEASURABLE match wins — never just the first match: a parked
  // (display:none) layer can legitimately hold the same card identity (the
  // Game Start Workspace parks its summary under the deployment), and its
  // zero-rect element shadowing the live slot silently degraded the whole
  // play to the no-flight fallback — the card TELEPORTED onto the tableau.
  const els = document.querySelectorAll<HTMLElement>(sourceSelector);
  for (const el of els) {
    // RAW on purpose: a SOURCE is measured at its current visual position —
    // the proxy must be born over the pixels the player sees. Only the
    // LANDING (awaitTargetRect) uses `restingRectOf`.
    const r = el.getBoundingClientRect();
    if (r.width >= 10 && r.height >= 10) {
      heldSourceEl = el;
      return {x: r.left, y: r.top, w: r.width, h: r.height};
    }
  }
  return undefined;
}

function holdSource(): void {
  heldSourceEl?.classList.add(HOLD_CLASS);
}

function restoreSource(): void {
  heldSourceEl?.classList.remove(HOLD_CLASS);
  heldSourceEl = undefined;
}

function currentProxyRect(els: HeroStageEls): HeroRect | undefined {
  const r = els.proxy.getBoundingClientRect();
  return r.width > 2 ? {x: r.left, y: r.top, w: r.width, h: r.height} : undefined;
}

function escapeName(name: string): string {
  return typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ?
    CSS.escape(name) : name.replace(/"/g, '\\"');
}

/** WHERE a play's reward chips are born, in resolution order: the receiving
 *  stage's front card / events pile (the workspace scene), else the landed
 *  card on the «Разыграно» table (the overlay scene). An EVENT pays BEFORE its
 *  lift, from the card standing in the composer (`payBackFromStandingCard` —
 *  `heroRewardPlace` answers that card then); the pile is the rung only of an
 *  event whose pay-back could not run there. */
function heroRewardSourceSelectors(card: string): Array<string> {
  const esc = escapeName(card);
  return [
    // The start scene's EFFECT-SOURCE column — a draw-effect play lands (and
    // resolves its rewards) THERE, while its tableau face is still away.
    '[data-embed-source-slot]',
    // The receiving stage (the hand workspace's landing).
    '.con-recv [data-recv-front] .con-recv__face',
    '.con-recv [data-recv-front]',
    '.con-recv .con-recv__backpile',
    // The GAME START workspace's bottom «Разыграно» zone — a start play
    // docks directly into its family pile there.
    `.con-start__played [data-played-key="${esc}"] .con-played__face`,
    `.con-start__played [data-played-key="${esc}"]`,
    `.con-played [data-played-key="${esc}"] .con-played__face`,
    `.con-played [data-played-key="${esc}"]`,
    // An EVENT lands face-down on the events backstack — the degrade rung of an event that could not pay before its
    // lift (the pile is the card's honest on-table location).
    '.con-played .con-played__family--event .con-played__backstack',
  ];
}

/** Every card-resource spec the beat will carry — the card's own gains and the promised holders' (К-S1). */
function pendingWaveSpecs(): ReadonlyArray<ResourceTransferSpec> {
  return [...pendingRewards, ...pendingReactions.map((r) => r.spec)];
}

/** Adds the card-resource moves of `specs` to `known`, by the verifier's row key (`<row>@<card>`; a loss counts negative). */
function addCardRows(known: Record<string, number>, specs: ReadonlyArray<ResourceTransferSpec>): Record<string, number> {
  for (const spec of specs) {
    if (spec.channel === 'card-resource' && spec.targetCard !== undefined) {
      const row = `${railRowKey(spec)}@${spec.targetCard}`;
      known[row] = (known[row] ?? 0) + (spec.direction === 'loss' ? -spec.amount : spec.amount);
    }
  }
  return known;
}

/** A price taken OFF a card, as the loss it is (a target spend is a removal whatever its spec says). */
const asLoss = (spec: ResourceTransferSpec): ResourceTransferSpec => ({...spec, direction: 'loss'});

/**
 * The play's OWN moves on the holders' counters, by the verifier's row key — what a reaction's check must allow for
 * beside the reaction itself: its own card-resource gains, AND the prices it takes off cards — off a card the
 * composer's own step chose, the card's price paid with card resources, and what the player's own answers to the table's
 * questions laid there (`knownCardSpends` — the episode's record,
 * never the shipment's queues, which the beat has emptied by the time the commit's block checks the answer).
 *
 * (The prices were missing — #386 · #387, the scheduled Autopilot 48382632700, game 235003 in the bottle and the
 * browser alike: Soil Enrichment spends a microbe of the card the composer chose, Decomposers, and Decomposers answers
 * the play's Microbe and Plant tags — −1 and +2 on ONE counter. The check read +1 against a promise of +2, the answer
 * ticked with no token, and the book said it untold.)
 */
function knownCardRows(): Record<string, number> {
  return addCardRows(addCardRows({}, pendingRewards), knownCardSpends);
}

/**
 * ALL THIS PLAY'S ANSWER MOVES ON THE CARDS' COUNTERS — the one reading for the prices the scene ships off cards, by the
 * verifier's row key: the play's own gains and the table's answer, and every price it takes off a card (`knownCardSpends`).
 *
 * A PRICE LEAVES BEFORE THE COMMIT, and what the scene HOLDS (`heldRewards` — the gains and the verified answers) is written in
 * the commit's block: until then the two are still the press's promise. Asked only for what was held, the check of a price
 * off the chosen card knew of no answer, read 3 → 4 against «−1», and Soil Enrichment's microbe left Decomposers with no
 * token (the bottle's opening 500009, 2026-12-26 — #386 · #387 from the price's side). The card's price in card resources
 * knew the answer and not the other price: Psychrophiles paying for Soil Enrichment and giving its microbe is one counter too.
 */
function cardMovesOfThisAnswer(): Record<string, number> {
  const promised = rewardHoldSeeded ? heldRewards : [...rewardsOfThisAnswer(beforeView, landingView), ...pendingReactions.map((reaction) => reaction.spec)];
  return addCardRows(addCardRows({}, promised), knownCardSpends);
}

/**
 * SEED the table's answer on the cards (К-S1): each promised holder checked ON
 * ITS OWN against the two views — a counter that moved by exactly the promise
 * (plus the play's own moves on it and the other holders' answers to it) is held for the beat; one that did not is
 * not flown, ticks with the commit, is tallied as landed (the stage's capsule
 * reads the committed count at once) and names itself.
 */
function seedReactions(before?: PlayerViewModel, after?: PlayerViewModel): void {
  const reactions = pendingReactions;
  pendingReactions = [];
  if (reactions.length === 0) {
    return;
  }
  const known = knownCardRows();
  const verified: Array<PlayReaction> = [];
  const mismatches: Array<string> = [];
  for (const reaction of reactions) {
    // …BESIDE THE OTHER ANSWERS ON ITS OWN COUNTER (#387, the bottle's game 281006): Decomposers wakes on its own two tags,
    // two tokens of one microbe on one capsule. Each was read against the whole +2 of the counter, both were refused, and
    // the capsule ticked with no token.
    const others = addCardRows({...known}, reactions.filter((other) => other !== reaction).map((other) => other.spec));
    const verdict = verifyRailReward({cause: [reaction.spec], reactions: [], known: others}, before, after);
    if (verdict.cause.length > 0) {
      verified.push(reaction);
    } else {
      mismatches.push(...verdict.mismatches);
      noteCardResourceLanding(reaction.spec);
    }
  }
  if (mismatches.length > 0) {
    playedHeroState.reactions = `mismatch: ${mismatches.join('; ')}`;
    PLAYED_ANSWER_STORY.untold('mismatch', 'ticked', `${playedHeroState.card}: the capsules — ${mismatches.join('; ')}`);
  } else {
    playedHeroState.reactions = verified.length > 0 ? 'held' : '';
  }
  heldReactions = verified;
  if (verified.length > 0) {
    const specs = verified.map((r) => r.spec);
    heldRewards.push(...specs);
    beginPanelRewardHold(specs);
  }
}

/**
 * THE ANSWERS THIS SCENE PROMISED MAY HAVE A SCENE OF THEIR OWN (`takeAnswersOver`): the holders' capsules it would fly to
 * after the landing, and the rail's answers held for a beat after the wave. Given up before anything flies — the seeders of
 * one apply block run in a row — and told by the scene that asks, which declares the row itself.
 */
registerAnswerHost((asked) => {
  const onCards = giveAnswerUp(heldReactions.map((reaction) => reaction.spec), asked, (spec, left) => {
    heldReactions = heldReactions.flatMap((each) => each.spec !== spec ? [each] : left === undefined ? [] : [{...each, spec: left}]);
    heldRewards = heldRewards.flatMap((each) => each !== spec ? [each] : left === undefined ? [] : [left]);
  });
  const onRail = onCards >= asked.amount ? 0 : giveAnswerUp(heldAnswers, {...asked, amount: asked.amount - onCards}, (spec, left) => {
    heldAnswers = heldAnswers.flatMap((each) => each !== spec ? [each] : left === undefined ? [] : [left]);
    declareHeldAnswers([{...spec, amount: spec.amount - (left?.amount ?? 0), direction: 'loss'}]);
  });
  return onCards + onRail;
});

/**
 * FLY the table's answer on the cards (К-S1): one EFFECT RESOLUTION group per
 * holder — the holder emerges from its strip (the receiving stage's hooks),
 * every chip of the group is born on the landed card's PRINTED TAG that woke
 * the holder (the card itself when the hook names no tag or the tag is not
 * on screen), lands on the holder's capsule, the holder settles back. The
 * overlay host (no hooks) flies the same chips as one wave.
 */
/**
 * ONE CARD-TARGET GROUP of the receiving stage, in the ONE grammar of «a
 * resource lands on a card» (`cardReceive/cardReceiveDirector.ts` — TR53
 * iteration): PRESENT = the target EMERGES out of its strip (the played card
 * itself needs none — it IS the front), PAY = the chips land on its capsule,
 * READ = the settle's confirmation press, RETURN = the settle back into its
 * band. The stage's own moves, unchanged — the director owns the order.
 */
async function receiveOnStage(
  group: {target: CardName, self: boolean},
  hooks: ReceivingEffectHooks,
  pay: () => Promise<void>,
): Promise<void> {
  await runCardReceive({
    host: 'played',
    card: group.target,
    alive: () => playedHeroState.active,
    present: async () => {
      if (!group.self) {
        await hooks.emergeTarget(group.target);
      }
      return true;
    },
    pay: async () => {
      await pay();
      return true;
    },
    ret: async () => {
      if (!group.self) {
        await hooks.settleTarget(group.target);
      }
    },
  });
}

/** Play one step of the sequence — a single card through `receiveOnStage`, a wave as ONE scene of the director. */
async function receiveStepOnStage(
  step: ReceiveStep,
  hooks: ReceivingEffectHooks,
  pay: (specs: ReadonlyArray<ResourceTransferSpec>) => Promise<void>,
): Promise<void> {
  // A CARD NEVER GOES HOME UNDER ITS OWN TOKEN (the surface-clear law): the return waits until every token that lands on
  // an emerged face has been ABSORBED there — the pay resolves at the touchdowns, and a return started then left the
  // last token absorbing in the air where the card had stood (the stand's witness, PL-1146). Bounded by the law's own
  // ceiling.
  const absorbedOn = async (cards: ReadonlyArray<CardName>) => {
    for (const card of cards) {
      await surfaceClear(hooks.emergedFaceEl?.(card));
    }
  };
  if (step.kind === 'one') {
    await receiveOnStage(step.group, hooks, async () => {
      await pay(step.group.specs);
      await absorbedOn([step.group.target]);
    });
    return;
  }
  const cards = step.groups.map((g) => g.target);
  const emerge = hooks.emergeTargets;
  const settle = hooks.settleTargets;
  if (emerge === undefined || settle === undefined) {
    return;
  }
  await runCardReceive({
    host: 'played',
    card: cards.join(' · '),
    alive: () => playedHeroState.active,
    present: async () => {
      await emerge(cards);
      return true;
    },
    pay: async () => {
      await pay(step.groups.flatMap((g) => g.specs));
      await absorbedOn(cards);
      return true;
    },
    ret: async () => {
      await settle(cards);
    },
  });
}

async function flyHeroReactions(
  source: {selectors: Array<string>},
  release: (spec: ResourceTransferSpec) => void,
  hooks: ReceivingEffectHooks | undefined,
): Promise<HeroCardAnswers | undefined> {
  const reactions = heldReactions;
  heldReactions = [];
  if (reactions.length === 0 || !playedHeroState.active) {
    return undefined;
  }
  const card = playedHeroState.card ?? '';
  const tagOf = (spec: ResourceTransferSpec): Tag | undefined => reactions.find((r) => r.spec === spec)?.tag;
  const originsOf = (specs: ReadonlyArray<ResourceTransferSpec>) => specs.map((spec) => {
    const tag = tagOf(spec);
    return tag === undefined ? undefined : heroTagOrigin(card, tag);
  });
  // «СРАБАТЫВАНИЕ КАРТЫ» (PL-124 on the framework, the owner's decision 2): a holder that pays ITSELF on its own hook
  // (Decomposers' microbe) has emerged — its token is born on ITS printed effect row and the woken tag is marked; a
  // holder whose face prints no such icon keeps the T06 birth on the tag.
  const originsOnHolder = (target: CardName, specs: ReadonlyArray<ResourceTransferSpec>): Array<TransferEndLike | undefined> => {
    const face = hooks?.emergedFaceEl?.(target);
    const fallback = originsOf(specs);
    if (face === undefined) {
      return fallback;
    }
    const own = resolveEffectIconEnds(face, undefined, specs);
    return own.map((end, i) => {
      if (end === undefined) {
        return fallback[i];
      }
      const tag = tagOf(specs[i]);
      if (tag !== undefined) {
        markReactionCause(heroRewardPlace(card)?.querySelector(`.pcard-tag[data-tag="${tag}"]`));
      }
      return end;
    });
  };
  const specs = reactions.map((r) => r.spec);
  if (playedHeroState.host === 'workspace' && hooks !== undefined) {
    const payAnswers = (waveSpecs: ReadonlyArray<ResourceTransferSpec>) => runToldTransfers(PLAYED_ANSWER_STORY, gainedAs(waveSpecs), {
      specs: waveSpecs,
      source,
      origins: waveSpecs.map((spec) => originsOnHolder(spec.targetCard as CardName, [spec])[0]),
      arrival: 'auto', onArrive: release, onAbsorbed: stageAbsorb(),
    });
    for (const step of receiveSteps(cardTargetGroups(specs, playedHeroState.card as CardName), hooks)) {
      if (!playedHeroState.active) {
        return undefined;
      }
      await receiveStepOnStage(step, hooks, payAnswers);
      if (!playedHeroState.active) {
        return undefined;
      }
    }
    playedHeroState.reactions = 'flown';
    return undefined;
  }
  // NO STAGE RECEIVES (an event paid off the composer's standing card — P82 Special Permit): a holder the composer does not
  // show has no place on screen yet, and its token ticked with nowhere to land while its own card rose a beat later to pay
  // the rail (E2E 2026-12-25). Such a token waits that beat and goes with its reactor (`answerHeroAfterWave`).
  const seen = specs.filter((spec) => transferHomePainted(spec));
  const unseen = specs.filter((spec) => !seen.includes(spec));
  if (seen.length > 0) {
    await runToldTransfers(PLAYED_ANSWER_STORY, gainedAs(seen), {specs: seen, source, origins: originsOf(seen), arrival: 'auto', onArrive: release});
    playedHeroState.reactions = 'flown';
  }
  return unseen.length === 0 ? undefined : {specs: unseen, source, release, originOf: (spec) => originsOf([spec])[0]};
}

/** The holders' answers that had no place on screen as the play paid — flown with their risen reactors. */
type HeroCardAnswers = {
  specs: ReadonlyArray<ResourceTransferSpec>,
  source: {selectors: Array<string>},
  release: (spec: ResourceTransferSpec) => void,
  /** The printed tag of the played card that woke the holder — the birth of a token whose reactor did not rise. */
  originOf: (spec: ResourceTransferSpec) => TransferEnd | undefined,
};

/**
 * THE PLACE THE PLAY'S REWARDS ARE BORN ON — the FIRST VISIBLE place of the reward ladder (T06 — the law of visible
 * ends: never the first MEASURABLE one; a folding stage, a slot under glass still measure). Undefined when none is
 * painted: the token degrades by name, never out of a place nobody sees.
 */
function heroRewardPlace(card: string): HTMLElement | undefined {
  if (typeof document === 'undefined' || card === '') {
    return undefined;
  }
  // THE EVENT PAYS BEFORE IT LEAVES (P84 · DK): the place is the card standing in the composer, face up.
  if (payingFromStandingCard) {
    const standing = standingSourceEl();
    if (standing !== undefined) {
      return standing;
    }
  }
  for (const selector of heroRewardSourceSelectors(card)) {
    const el = firstVisibleEnd(selector);
    if (el !== undefined) {
      return el as HTMLElement;
    }
  }
  return undefined;
}

/**
 * WHERE a reaction's chip is born: the landed card's printed tag medallion of `tag` — on the front card of the
 * receiving stage, else on the landed card of the «Разыграно» table (the overlay) — as an OBJECT end (T06, re-measured
 * at the birth); undefined when the visible place prints none (the transfer falls back to the card itself).
 */
function heroTagOrigin(card: string, tag: Tag): TransferEnd | undefined {
  return centreEndOf(heroRewardPlace(card)?.querySelector<HTMLElement>(`.pcard-tag[data-tag="${tag}"]`));
}

/**
 * WHERE EACH OF THE PLAY'S GAINS IS BORN (P84 · DK — «НАГРАДА РОЗЫГРЫША — С ПЕЧАТНОГО ЗНАЧКА»; PL-190 / TR56 / TR54
 * before it, for one channel each): on the landed card, the PRINTED icon of that gain in its ON-PLAY row, through the
 * ONE icon grammar the ACTION COMMIT speaks (`resolvePlayGainIconEnds` — never one inside an action or effect frame:
 * TR45 prints two microbes in its action, the play's «+14» is the third). Every channel — a card resource (a row of
 * alternatives prints each branch's own resource, so the chosen branch's icon), a stock gain (M€ on its tile), a
 * production on the production plate, a resource chosen from the face's bare «?» on that «?» — the k-th spec of one
 * resource on the k-th icon. Read on the first VISIBLE place of the reward ladder (an EVENT's face-up landing too — it
 * pays before it turns over); an entry is undefined when the face prints no such icon, and the run's body point stands.
 */
function heroGainOrigins(card: string, specs: ReadonlyArray<ResourceTransferSpec>): Array<TransferEnd | undefined> | undefined {
  const place = heroRewardPlace(card);
  if (place === undefined || specs.length === 0) {
    return undefined;
  }
  const ends = resolvePlayGainIconEnds(place, specs);
  // A standard resource CHOSEN from the face's bare «?» (TR54) is born on that «?» even where the face prints the same
  // resource elsewhere — as the card's own COST (Overclocked Equipment: «−3 [energy] → ?»; «+1 energy» chosen is the
  // «?»'s, never the price's icon). The k-th chosen resource on the k-th bare «?».
  const wilds = bareWildIcons(place).filter((icon) => icon.closest('.pcard-effect') === null);
  if (wilds.length > 0) {
    let k = 0;
    specs.forEach((spec, i) => {
      if (wildChosen(spec)) {
        ends[i] = centreEndOf(wilds[Math.min(k++, wilds.length - 1)]) ?? ends[i];
      }
    });
  }
  return ends.some((end) => end !== undefined) ? ends : undefined;
}

/**
 * A card the play FEEDS (a resource onto another card of the tableau) or WAKES (a reaction) scores its points on
 * the touchdown of ITS LAST token — the counter and the score are one event (TR27's law; TR55 — the ledger holds the
 * share, this releases it). The played card itself is not here: its share flies from its own printed badge.
 */
function vpReleaseOnTouchdown(played: string, specs: ReadonlyArray<ResourceTransferSpec>): (spec: ResourceTransferSpec) => void {
  const left = new Map<string, number>();
  for (const spec of specs) {
    if (spec.channel === 'card-resource' && spec.targetCard !== undefined && spec.targetCard !== played) {
      left.set(spec.targetCard, (left.get(spec.targetCard) ?? 0) + 1);
    }
  }
  return (spec) => {
    const card = spec.targetCard;
    if (spec.channel !== 'card-resource' || card === undefined || card === played || !left.has(card)) {
      return;
    }
    const n = (left.get(card) ?? 0) - 1;
    left.set(card, n);
    if (n <= 0) {
      releaseVpShares(PLAYED_HERO_VP_OWNER, {filter: cardShareOf(new Set([card])), named: false});
    }
  };
}

/**
 * THE CARD'S RAIL WAVE AND ITS PRINTED POINTS (TR55, the owner's decision 4): what the card IS follows what it GAVE —
 * as the NEXT TOKEN OF THE SAME WAVE, one stagger after the gains (`transferWaveDelayMs`), never as a beat of its own:
 * a whole second flight after the wave would lengthen every play by a flight. The token is born on the landed card's
 * printed VP badge (an event's too, face up — P84 · DK), the badge answers with a short press, and the score cell ticks
 * on the touchdown; before the table's answer, before the TR. Resolves once both have touched down.
 */
async function railWaveWithPrintedVp(
  specs: ReadonlyArray<ResourceTransferSpec>,
  source: {selectors: Array<string>},
  release: (spec: ResourceTransferSpec) => void,
  destinationOf?: (spec: ResourceTransferSpec) => TransferEnd | undefined,
): Promise<void> {
  const card = playedHeroState.card ?? '';
  // Every gain on its PRINTED icon (P84 · DK) — a stock gain on its icon, a production on the plate, a standard resource
  // CHOSEN from the face's printed «?» (TR54) on that «?» — never out of the plate's middle while the face prints it.
  const origins = heroGainOrigins(card, specs);
  const wave = specs.length === 0 ? Promise.resolve() :
    runToldTransfers(PLAYED_GAIN_STORY, gainedAs(specs), {
      specs, source, ...(origins !== undefined ? {origins} : {}), ...(destinationOf !== undefined ? {destinationOf} : {}),
      arrival: 'auto', onArrive: release,
    });
  const vp = (specs.length === 0 ? Promise.resolve() : wait(motionMs(transferWaveDelayMs(1, 2))))
    .then(() => (playedHeroState.active ? flyHeroCardVp(card) : undefined));
  await Promise.all([wave, vp]);
}

/** The landed card's own share — one token from its printed VP badge (TR55). Resolves at the touchdown. */
async function flyHeroCardVp(card: string): Promise<void> {
  const own = cardShareOf(new Set([card]));
  if (card === '' || !holdsVpShares(PLAYED_HERO_VP_OWNER, own)) {
    return;
  }
  const badge = heroVpBadgeEl(card);
  if (badge !== undefined) {
    // The badge ANSWERS the birth — one short press (an attribute: the badge's own `:class` never wipes it).
    badge.setAttribute('data-vp-emit', '');
    motionBeatGuarantee(motionMs(VP_EMIT_PRESS_MS), 'the VP badge\'s press comes off', () => badge.removeAttribute('data-vp-emit'), heroRun.scope ?? consoleSessionScope());
  }
  await flyVpShares(PLAYED_HERO_VP_OWNER, () => heroVpOrigin(card), {filter: own});
}

/** The press the printed badge plays as its token is born (ms @ motion scale 1). */
const VP_EMIT_PRESS_MS = 260;

/** The landed card's printed VP badge on the first VISIBLE place of the reward ladder, if its face is up. */
function heroVpBadgeEl(card: string): HTMLElement | undefined {
  const badge = heroRewardPlace(card)?.querySelector<HTMLElement>('.pcard__vp') ?? undefined;
  return centreEndOf(badge) !== undefined ? badge : undefined;
}

/**
 * WHERE THE CARD'S POINTS ARE BORN (TR55): the landed card's printed VP badge — an EVENT's too, on its face-up landing
 * (P84 · DK); a place that prints no badge (the standalone table's face-down pile) is the card's honest location.
 * Object ends (T06).
 */
function heroVpOrigin(card: string): TransferEnd | undefined {
  return centreEndOf(heroVpBadgeEl(card)) ?? centreEndOf(heroRewardPlace(card));
}

/**
 * WHERE THE PLAY'S TR TOKEN IS BORN — measured at fly time on the card that has just landed: the first VISIBLE place of
 * the reward ladder, and inside it the PRINTED TR icon (an EVENT's too — it pays face up before it turns over, P84 · DK);
 * a place that prints none is the card's body. Undefined only when nothing is visible: the rail reward names it.
 * A token BORN ELSEWHERE (`bornOn` — a scale step's rating on the start host, P66 · GJ) is born on THAT printed icon,
 * the k-th token of one icon on its k-th print (`born` counts them across one flight — three Venus icons, three sources).
 */
/** How long the TR may wait for its source card to be painted before it degrades (a deal still arriving). */
const HERO_REWARD_PLACE_WAIT_MS = 1600;

/**
 * THE TR WAITS FOR ITS SOURCE TO BE PAINTED (wait-graph Э2, the P56 Planetary Alliance race — red on more than half its
 * runs): the start's source column was still DEALING its card (`con-deal-hold`, faded) when the rating token looked for
 * it, so the verdict said «faded» and the flight degraded to a bare tick. A step never runs ahead of what it depends on:
 * the token's birth waits — bounded — for the card to stand, then flies; past the bound it degrades honestly as before.
 */
function awaitHeroRewardPlace(card: string): Promise<void> {
  if (card === '' || typeof document === 'undefined' || heroRewardPlace(card) !== undefined) {
    return Promise.resolve();
  }
  const deadline = performance.now() + motionCeilingMs(HERO_REWARD_PLACE_WAIT_MS);
  const node = beginCeilingWait({id: 'played-hero:reward-place', owner: 'playedHero', what: 'the visible source of the rewards of the card', maxMs: motionCeilingMs(HERO_REWARD_PLACE_WAIT_MS), detail: card});
  return new Promise((resolve) => {
    const poll = (): void => {
      if (!playedHeroState.active) {
        node.end();
        resolve();
        return;
      }
      if (heroRewardPlace(card) !== undefined) {
        node.met();
        resolve();
        return;
      }
      if (performance.now() >= deadline) {
        node.ceiling();
        resolve();
        return;
      }
      // The next look — a link of the reward's `await`, so a GUARANTEED one, still on the motion clock.
      motionNetGuarantee(50, 'the rewards\' source card is painted (the next look)', poll, heroRun.scope ?? consoleSessionScope());
    };
    poll();
  });
}

function heroRailOrigin(card: string, spec?: ResourceTransferSpec, born?: Map<string, number>): TransferEnd | undefined {
  const place = heroRewardPlace(card);
  if (place === undefined) {
    return undefined;
  }
  const key = spec?.bornOn ?? 'tr';
  const needles = iconNeedlesFor(key) ?? [];
  const printed = Array.from(place.querySelectorAll<HTMLElement>('.pcard-ic'))
    .filter((icon) => needles.some((needle) => (icon.style.backgroundImage ?? '').includes(needle)));
  const k = born?.get(key) ?? 0;
  born?.set(key, k + 1);
  return centreEndOf(printed[k] ?? printed[0]) ?? centreEndOf(place);
}

/**
 * ONE synchronous look at the landing place's REST rect — the final-approach
 * retarget and the pre-reveal control measure. The arm-scoped override
 * (the effect-source seat) reads its first measurable match at rest; the
 * registered landing place answers through its own `peek`. `undefined` =
 * not readable right now (the caller keeps its plan / falls back to the
 * looped measurer).
 */
function peekTargetRect(): HeroRect | undefined {
  if (typeof document === 'undefined' || !playedHeroState.active) {
    return undefined;
  }
  const override = targetSelectorOverride;
  if (override !== undefined) {
    for (const el of document.querySelectorAll<HTMLElement>(override)) {
      const r = restingRectOf(el);
      if (r.width >= 10 && r.height >= 10) {
        // A SEAT THAT LAYS ITS CARD OUT BY A ZOOM SAYS SO (`data-landing-laid`: the card inside is the natural face
        // under a CSS zoom of «my width over the natural width») — the touchdown is then laid out the same way
        // (`playedHeroDirector.layHeroProxyAs`): a scaled copy over a zoom-laid card is two pictures of one card.
        const zoom = el.hasAttribute(LANDING_LAID_ATTR) ? r.width / CARD_NATURAL_W : undefined;
        return {x: r.left, y: r.top, w: r.width, h: r.height, zoom};
      }
    }
    return undefined;
  }
  try {
    return frontTarget()?.peek?.();
  } catch (e) {
    reportDiagnosticError(pageErrorLine('caught by the played hero\'s landing peek — no landing rect', e), e);
    return undefined;
  }
}

/**
 * THE FLIGHT'S ASK FOR ITS LANDING PLACE, ON THE WAIT GRAPH — ONE node over the whole ask: the look for the place AND
 * the place's own measure. A place that never came and a place that came and measured no slot are the same «no
 * measurable landing slot» for the card (it dissolves where it stands), said once.
 */
async function awaitTargetRect(budgetMs = TARGET_WAIT_BUDGET_MS): Promise<HeroRect | undefined> {
  // (The line says what it stood on — WHICH place was asked, and whether one was there to ask: «did not come in 200 ms»
  // under a green `console-sponsor-colony` named the card and nothing a reader could act on.)
  const standing = (): string => `${playedHeroState.card ?? ''} · ${playedHeroState.host}:${playedHeroState.phase} · ` +
    (targetSelectorOverride !== undefined ? `the arm's own seat «${targetSelectorOverride}» (${document.querySelectorAll(targetSelectorOverride).length} in the DOM)` :
      frontTarget() === undefined ? 'no landing place registered' : `a registered place${frontTarget()?.peek === undefined ? '' : ' with a peek'}`);
  const node = beginCeilingWait({id: 'played-hero:target', owner: 'playedHero', what: 'a measurable landing slot for the card', maxMs: budgetMs, detail: standing()});
  const since = flowClock().now();
  const place = await lookForTargetPlace(budgetMs);
  if (place !== undefined && 'measure' in place) {
    // THE PLACE CAME, AND ITS OWN MEASURE FOLLOWS — a stability loop of its own, up to `TARGET_MEASURE_MAX_MS` more. The
    // node's bound is the one the ask now keeps: left at the look's budget, the graph would judge «overdue» an ask whose
    // place is still measuring inside its own bound.
    node.bound(Math.round(flowClock().now() - since) + TARGET_MEASURE_MAX_MS);
  }
  const rect = place === undefined ? undefined : await rectOfPlace(place);
  if (rect !== undefined) {
    node.met();
  } else if (playedHeroState.active) {
    node.update(standing());
    // (A place that came and measured nothing ended the ask by its ANSWER, not by a budget: the line says so, and when —
    // «did not come in <the budget>» over an answer given at once named a wait that never stood.)
    node.ceiling(undefined, place === undefined ? undefined :
      {limit: 'the landing place came and measured no slot', afterMs: Math.round(flowClock().now() - since)});
  } else {
    node.end();
  }
  return rect;
}

/** The prewarm's look (`prewarmLook`): the same ask, said by nobody — a guess taken early. */
async function measureTargetRect(budgetMs: number): Promise<HeroRect | undefined> {
  const place = await lookForTargetPlace(budgetMs);
  return place === undefined ? undefined : rectOfPlace(place);
}

/** What the look for the landing place found: the arm's own seat, measured at rest — or the place in front of the registry. */
type TargetPlace = {seat: HeroRect} | {measure: HeroTargetMeasure};

/**
 * THE LOOK FOR THE LANDING PLACE — a wait of the hero's RUN on the KERNEL's clock: re-read every `TARGET_LOOK_MS`,
 * bounded by `budgetMs`, ended with the run (FREEZE ZERO, stage 3 — every wait bounded and owned). It was a loop of the
 * session's frames against a deadline of the WALL's clock: two clocks, and where the wall stood still it never ended;
 * the run's end reached it only through a flag it re-read. Quiet: its caller says it — the flight's ask by its ceiling
 * node — or nobody does (the prewarm's guess).
 *
 * An ARM-SCOPED target override (the start scene's effect-source column): this transaction's card deliberately lands
 * at an INTERMEDIATE position — the source seat of the effect it is about to run — instead of the registered tableau
 * anchor. It is looked for until it is measurable (it mounts in the same press that armed us), first measurable match
 * wins. Otherwise the look waits for a place to register, and that place's own measure answers.
 */
async function lookForTargetPlace(budgetMs: number): Promise<TargetPlace | undefined> {
  const run = heroRun.scope;
  if (run === undefined || !playedHeroState.active) {
    return undefined;
  }
  const override = targetSelectorOverride;
  const placeNow = (): TargetPlace | undefined => {
    if (override !== undefined) {
      const seat = seatRestRect(override);
      return seat === undefined ? undefined : {seat};
    }
    const front = frontTarget();
    return front === undefined ? undefined : {measure: front.measure};
  };
  const found = await run.wait(
    polled(override !== undefined ? 'the arm\'s own seat, measurable at rest' : 'a registered landing place', placeNow, TARGET_LOOK_MS),
    {bound: {ms: Math.max(0, budgetMs), quiet: 'said by the caller — the flight\'s ask by its ceiling node, the prewarm\'s guess by nobody'}});
  if (!playedHeroState.active) {
    return undefined;
  }
  // (A place that came in the bound's own task is not lost: the last look is taken at the bound.)
  return found.status === 'met' ? found.value : found.status === 'bound' ? placeNow() : undefined;
}

/** The arm's own seat at REST — the first match measurable, or `undefined`. */
function seatRestRect(override: string): HeroRect | undefined {
  for (const el of document.querySelectorAll<HTMLElement>(override)) {
    // RESTING: the effect-source seat mounts inside a zone that is still running `con-start-embed-in` (translate+scale)
    // at this very frame — a raw first-measurable rect made the hero land where the seat was PASSING, then the card
    // snapped the remaining entry travel.
    const r = restingRectOf(el);
    if (r.width >= 10 && r.height >= 10) {
      return {x: r.left, y: r.top, w: r.width, h: r.height};
    }
  }
  return undefined;
}

/** What the place found answers with: the seat its rest rect, a registered place its own measure. */
async function rectOfPlace(place: TargetPlace): Promise<HeroRect | undefined> {
  if ('seat' in place) {
    return place.seat;
  }
  try {
    return await place.measure();
  } catch (e) {
    reportDiagnosticError(pageErrorLine('caught by the played hero\'s landing measure — no landing rect', e), e);
    return undefined;
  }
}

/** One painted frame — or 50 ms when nothing paints: the polls that ride it re-read their own conditions either way
 *  (an `await` of a bare animation frame stood for ever in a window that does not paint). */
function frame(): Promise<void> {
  return whenPainted(1, 50);
}

function wait(ms: number): Promise<void> {
  return span(ms);
}

/**
 * A HAND-OVER PLACE STANDS PAINTED AND STILL — the other half of the frame-exact handoff (`hideHeroProxyNextFrame`:
 * two IDENTICAL frames, never a crossfade, never a blank). The real card is revealed under the proxy only once the
 * landing place the arm names and every ancestor of it have ended the motion that moves or fades them
 * (`liveMotionsOf`). The start's effect-source seat stands in the embed zone, whose entry (`con-start-embed-in` —
 * opacity 0 → 1, a rise, a scale) begins at the step's PRESENTING edge, the answer's own flush, a tick before this
 * reveal: the seat card was unveiled into a zone painted at ~0.2 and still 3–10 px short of its rest, and the proxy
 * went two frames later — a dip and a settle where one picture was owed (`start-effect-flow-probe` measured it on the
 * declared road; FREEZE ZERO stage 8 routes both merge roads and every answer-seated play into that seat). The wait is
 * bound to the motions' own ends (`Animation.finished`), and bounded by a ceiling that names itself; the proxy stands
 * at the place's rest rect meanwhile — the only picture of the card. A registered landing place answers rects only:
 * its provider keeps it still.
 */
async function heroPlaceStill(): Promise<void> {
  const override = targetSelectorOverride;
  if (override === undefined || typeof document === 'undefined') {
    return;
  }
  const place = Array.from(document.querySelectorAll<HTMLElement>(override)).find((el) => {
    const r = restingRectOf(el);
    return r.width >= 10 && r.height >= 10;
  });
  const motions = place === undefined ? [] : liveMotionsOf(place);
  if (motions.length === 0) {
    return;
  }
  await raceCeiling({
    id: 'played-hero:place-still', owner: 'playedHero', what: 'the landing place standing still and painted — its own entry ended',
    maxMs: motionCeilingMs(HERO_PLACE_STILL_MAX_MS), detail: `${playedHeroState.card ?? ''} · ${override}`,
  }, Promise.all(motions.map((motion) => motion.finished.then(() => undefined, () => undefined))));
}

/**
 * Resolves once the landed card's reward place is PAINTED (`heroRewardPlace`), or at the bound; never rejects.
 *
 * A ROW OF THE WAIT TABLE (the wall-poll worklist — `ceilingPollRatchet.spec`): it was a probe-tick poll on a wall
 * deadline of its own. «Painted» is a measure of the DOM — no reactive edge announces it — so the kernel re-reads it on
 * the clock (`polled`, a frame), bounded on the kernel's clock. THE HERO'S RUN OWNS IT (`playedHeroState.active` is that
 * run's flag): its end ends the wait at once. Owned by the session, an abort was seen only at the next look, and by then
 * a NEW hero may have raised the flag again. (With no run the session owns it, and the flag is what ends it.)
 */
async function heroPlacePainted(card: string): Promise<void> {
  if (typeof document === 'undefined' || card === '' || heroRewardPlace(card) !== undefined) {
    return;
  }
  await (heroRun.scope ?? consoleSessionScope()).wait(
    polled('the landed card\'s reward place painted — or the scene over', () => !playedHeroState.active || heroRewardPlace(card) !== undefined, HERO_PLACE_LOOK_MS),
    {bound: {ms: motionCeilingMs(HERO_PLACE_PAINT_MAX_MS), quiet: 'past it the reward goes on without the painted place — the transfer trail notes it'}});
  noteTransferTrail('hero:place', {card, painted: heroRewardPlace(card) !== undefined});
}

/** How often the reward place's paint is re-read (a frame). */
const HERO_PLACE_LOOK_MS = 16;

function skippablePause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      timer();
      if (pauseResolve.owes(done)) {
        pauseResolve.drop();
      }
      resolve();
    };
    const timer = consoleSessionScope().guarantee(ms, 'consolePlayedHero: a beat\'s safety', done);
    pauseResolve.arm(done);
  });
}

function clearTimers(): void {
  cancelArmSafety();
  cancelSceneSafety();
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// Unwind any in-flight played-card hero scene (zombie-safe)
sessionState('played-hero', abortPlayedHero, 550);

// A PRESS THAT DID NOT LAND (refused, lost): what this module armed for it unwinds — declared here, run by the
// transport's ordered pass (architecture v2 — PLAN §5 · L1; the number is its place — `unwindUnlandedPress`).
// The played-card hero: the play did NOT happen — the armed transaction unwinds with zero visual trace (the composer
// stays open, its CTA re-arms via the shell's 'failed' watcher).
const pressArm = onPressUnlanded('played-hero', abortPlayedHero, 60);
