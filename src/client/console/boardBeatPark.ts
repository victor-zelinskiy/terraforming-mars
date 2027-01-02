/*
 * BOARD BEAT PARK — «полевой пакет» ждёт доску, которую игрок ВИДИТ.
 *
 * A server response that lands while the player stands inside a workspace
 * routinely carries BOARD-BORN presentation alongside the workspace's own
 * outcome: a global-parameter scale moved, a scale-threshold bonus was
 * claimed (the Venus 8% chip), and — for the Venus 8% crossing — a card was
 * drawn whose ONLY honest presentation is the cover lifting off the scale's
 * own marker. All three presenters are plain reactive consumers, so before
 * this module they fired IMMEDIATELY:
 *
 *  · the scale marker SNAPped behind `display: none` (unseen, correct per its
 *    own invariant — but the story was gone by the time the player returned);
 *  · the claim chip's capture flash played invisible;
 *  · the cover-lift scene armed against a hidden board, measured a 0×0
 *    anchor, aborted — and the fullscreen viewer then opened `mandatory` OVER
 *    the open workspace with a textual entrance, while the batch's presence
 *    wedged the workspace-outcome witnesses («workspace завис пустой»).
 *
 * THE LAW (the same one the auto tile landing already states): a board beat
 * WAITS for a board the player can see. While the board is covered, this
 * module
 *
 *  1. HOLDS THE PRESENTED VALUES of the changed global parameters (and the
 *     scale-bonus claim map) — the board section and the status strip read
 *     through `boardBeatDisplayParams` / `boardBeatDisplayClaims` (since the
 *     one-owner merge this module is the ONLY presenter of the law: an
 *     engaged Planet Focus counts as a covered board through the shell's
 *     watchable probe, so mid-focus commits seed here too);
 *  2. PARKS the batch a `globalParameter` source produced: it presents
 *     NOWHERE (`rawDrawnRevealPending` subtracts it — the colony-bonus park's
 *     own pattern), it does not silence the feed (the shell's reveal-park
 *     supplier includes this verdict), and no scene arms for it;
 *  3. DRAINS on the «board watchable» rising edge, in causal order: settle →
 *     the held values release (the marker glides, the fill advances, the chip
 *     plays its capture) → the scale beat runs its window → what the step
 *     PAID is told (the STORY MEMBERS — Turmoil Redux TR24 Venusian Census:
 *     the tokens born at the marker once it has arrived; the window stretches
 *     by the wave's own landing signal, never by a number) → the batch
 *     un-parks, and the cover-lift scene self-arms against a board it can
 *     actually measure.
 *
 * EVERY HOLD IS BOUNDED AND NAMES ITSELF: the park's safety releases
 * everything after `PARK_SAFETY_MS` (degrade = the pre-park behaviour — a
 * snap and a standalone reveal; a hidden card is a worse lie than a missed
 * animation), and the drain itself registers a notification-only animation
 * hold for exactly its own window.
 *
 * The «watchable» verdict is INJECTED by the shell (section, stack, overlays
 * — console domain this module must not import). No probe registered → the
 * board is treated as watchable and every read degrades to the historical
 * behaviour (desktop, tests, a torn-down shell).
 */

import {reactive, ref, shallowRef} from 'vue';
import {until, WaitResult} from '@/client/console/kernel/flowScope';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {deriveFlowRun} from '@/client/console/session/flowRun';
import {reactivePredicate} from '@/client/components/presentation/reactivityWitness';
import {Color} from '@/common/Color';
import {CardDrawRevealSource} from '@/common/models/CardDrawRevealModel';
import {GameModel} from '@/common/models/GameModel';
import {boardCoversAreThePlayers} from '@/common/diagnostics/shapes';
import {SELF_BOUNDED_COVERS} from '@/client/console/boardCoverWitness';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {consoleMotionMs} from '@/client/console/composables/useConsoleReducedMotion';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {flowClock} from '@/client/console/kernel/flowClock';
import {HeldGlobalParams, planetFocusState} from '@/client/console/planetFocus';
import {OwedStoryHandle, owePresentation} from '@/client/console/presentationLedger';
import {scaleMarkerPoses} from '@/client/components/board/scaleMarkerArrival';
import {cardsWaitForPlayer, pendingRevealEvents} from '@/client/components/drawnCards/drawnCardsState';

/** The leaving surface settles before the story starts (the auto-landing's
 *  own `BOARD_SETTLE_MS` beat — the board must not still be condensing). */
export const BOARD_BEAT_SETTLE_MS = 360;
/** The scale story's window: marker glide (≤1280) + the capture flash tail.
 *  The parked batch waits it out so the cover lifts off a marker that has
 *  already ARRIVED at its new step. */
export const BOARD_BEAT_SCALE_MS = 1250;
/** The park's whole-life ceiling. A board that never becomes watchable (a
 *  workspace that genuinely cannot conclude) must not withhold a drawn card
 *  forever — past this the park releases honestly, without the show. */
export const BOARD_BEAT_PARK_SAFETY_MS = 30_000;
/**
 * HOW LONG THE SCALES WAIT FOR A PLAYER WHO READS (#74 — the nightly monkey, `parliament-openip-enacted`, 8 runs of 8):
 * cards were shown over the board and not taken yet, the drain stood at that gate 58 looks of 60, and at thirty seconds
 * the scale snapped under the reveal, its story filed as a defect. Reading four cards takes longer than that. The time
 * is the player's, so the debt does not age under it (`playerReadsTheReveal`) — and it is bounded: a board in view does
 * not show an old scale for the length of an evening (state delivery: a presented lie is the board's own, bounded).
 */
export const BOARD_BEAT_READING_MAX_MS = 120_000;

export const boardBeatParkState = reactive({
  /** The PRESENTED (pre-change) values of the parameters that moved while
   *  the board was covered. First write wins per parameter — several
   *  responses may land during one workspace flow, and the drain must glide
   *  from the value the player last SAW. `undefined` = nothing held. */
  heldParams: undefined as Partial<HeldGlobalParams> | undefined,
  /** The PRESENTED (pre-change) scale-bonus claim map, held so the chip's
   *  one-shot capture flash plays on the release, in front of the player. */
  heldClaims: undefined as Record<string, Color> | undefined,
  /** The drain sequence owns the board (settle → glide → batch release). */
  draining: false,
  /** The glide half has released but the batch still waits out the scale
   *  beat — the cover must lift off a marker that has finished moving. */
  batchHeldByDrain: false,
  /**
   * THE BATCHES THE PARK LET GO UNDER A COVER (their ids): the safety's word is «a card the player has drawn is never held
   * for a board they are not looking at», and it was not true of the card (#149). The release dropped the held values,
   * the covered board went on parking the batch by itself, and the line said it was released.
   */
  letGo: [] as ReadonlyArray<number>,
  /**
   * The SCALE STORY window: from the drain's start (when values are held)
   * until the glide window closes. A BLOCKING hold — follow-up prompts,
   * announcements and notifications wait for the scales to finish their
   * story (the contract Planet Focus's own beat used to carry). Bounded by
   * the drain's own timers (settle + glide ≈ 1.6 s).
   */
  scaleStory: false,
  /** Bumped per drain — lets a spec (or a future scene) key on the run. */
  nonce: 0,
  /**
   * A SCENE OWNS THE HELD VALUES (TR70 «Марс терраформирован» — `terraformedScene.ts`): the last step of the
   * scales is held on an uncovered board too, until the scene's stage stands (the interface receded, the
   * planet in focus) and the scene itself asks for the release (`releaseBoardScaleForScene`). The ordinary
   * drain stands aside while it is set; the park's safety still bounds it.
   */
  sceneHeld: false,
  /**
   * «ОБРАТНЫЙ ХОД» (TR47 — `scaleSwing/scaleSwingDirector.ts`): the values a PARAMETER SWING presents until each
   * leg's own turn — the peak the fall starts from, or the value a raise that arrived with its fall glides up
   * from. Written by the swing director ONLY (never by the drain), merged UNDER the park's held values: a raise
   * the park still holds is the drain's story, and the swing's display takes over once the drain lets it go.
   */
  swingParams: undefined as Partial<HeldGlobalParams> | undefined,
  /** …and the scale-bonus claim map as it stood before a raise the swing plays itself (its capture plays on the glide). */
  swingClaims: undefined as Record<string, Color> | undefined,
});

// The DRAIN is a real board cinematic: notifications queue behind it exactly
// as they do behind the cover-lift scene it hands over to. Deliberately only
// the drain — a PARK can outlive any reasonable silence (the player may sit
// in a workspace for minutes) and the feed must keep flowing there.
//
// THE CEILING ENDS THE WEDGE, NOT JUST THE COUNT (both holds): a drain whose
// own timers / members never closed runs the park's honest degrade — the one
// its ledger story's `degrade` and the game switch run: every held value let
// go (the HUD reads the applied view), the parked batch un-parks.
registerAnimationHoldSupplier('board-beat-drain',
  () => boardBeatParkState.draining, {
    scope: 'notification-only',
    diagnose: () => boardBeatParkDiagnosis(),
    expire: () => {
      if (!boardBeatParkState.draining) {
        return;
      }
      console.warn('[boardBeatPark] board-beat drain: outlived its ceiling — ended');
      releaseBoardBeatPark();
    },
  });

// …and the SCALE STORY holds BLOCKING for its own bounded window: a follow-up
// modal or a bot-turn card must not cover the gliding scales (the defect the
// old planet-focus beat existed to prevent, now stated once for every drain
// that releases held values).
registerAnimationHoldSupplier('board-beat-scale-story',
  () => boardBeatParkState.scaleStory, {
    diagnose: () => boardBeatParkDiagnosis(),
    // …standing behind the player's own surface it is THEIR time (`scaleStoryHeldByPlayer`), never a still motion.
    heldForPlayer: () => scaleStoryHeldByPlayer(),
    expire: () => {
      if (!boardBeatParkState.scaleStory) {
        return;
      }
      console.warn('[boardBeatPark] board-beat scale story: outlived its ceiling — ended');
      releaseBoardBeatPark();
    },
  });

function boardBeatParkDiagnosis(): unknown {
  return {
    nonce: boardBeatParkState.nonce,
    draining: boardBeatParkState.draining,
    scaleStory: boardBeatParkState.scaleStory,
    batchHeldByDrain: boardBeatParkState.batchHeldByDrain,
    sceneHeld: boardBeatParkState.sceneHeld,
    held: Object.keys(boardBeatParkState.heldParams ?? {}),
    members: [...storyMembers.entries()].filter(([, m]) => m.busy()).map(([id]) => id),
    // WHERE A STANDING DRAIN IS (CI's autopilot, game 1040 — issues #187 / #189: `draining` up 35 s with nothing held,
    // no member busy, no batch: the line could not say which step never came): its last step, its age, and whether
    // the story's run — the scope its steps are timers of — still stands.
    ...(boardBeatParkState.draining ? {
      step: parkWindow.drainStep, standsMs: flowClock().now() - parkWindow.drainAt, run: boardStoryRun.scope !== undefined, steps: drainTimers.length,
    } : {}),
  };
}

/** The html accent class suffix per changed parameter (shared CSS —
 *  `con-scale-focus-<accent>`, the Government-Support beat's own language). */
const ACCENT_OF_PARAM: ReadonlyArray<{key: keyof HeldGlobalParams, accent: string}> = [
  {key: 'temperature', accent: 'temperature'},
  {key: 'oxygenLevel', accent: 'oxygen'},
  {key: 'oceans', accent: 'oceans'},
  {key: 'venusScaleLevel', accent: 'venus'},
];

/** The accent suffixes of the parameters that changed held → live. A held
 *  key with no live source counts as changed (it was seeded BY a change). */
export function changedGlobalParams(
  held: Partial<HeldGlobalParams>, live: HeldGlobalParams | undefined): Array<string> {
  return ACCENT_OF_PARAM
    .filter(({key}) => held[key] !== undefined && (live === undefined || held[key] !== live[key]))
    .map(({accent}) => accent);
}

function applyScaleAccents(accents: ReadonlyArray<string>): void {
  if (typeof document === 'undefined') {
    return;
  }
  for (const accent of accents) {
    document.documentElement.classList.add('con-scale-focus-' + accent);
  }
}

function clearScaleAccents(): void {
  if (typeof document === 'undefined') {
    return;
  }
  for (const {accent} of ACCENT_OF_PARAM) {
    document.documentElement.classList.remove('con-scale-focus-' + accent);
  }
}

/** The live committed values, read at the drain's release (the playerView
 *  root identity changes per response, so this module can never hold a
 *  stale object reference — the shell registers a reader). */
let liveParamsSource: (() => HeldGlobalParams) | undefined;

export function registerBoardBeatLiveParams(source: () => HeldGlobalParams): () => void {
  liveParamsSource = source;
  return () => {
    if (liveParamsSource === source) {
      liveParamsSource = undefined;
    }
  };
}

/** The ledger's redrive entry — the SHELL registers its guarded drain (the
 *  one that waits out board cinematics); the bare `drainBoardBeatsIfDue` is
 *  the desktop/test default. */
let redriveHook: (() => void) | undefined;

export function registerBoardBeatRedrive(hook: (() => void) | undefined): void {
  redriveHook = hook;
}

/** The injected «board watchable» verdict (shell-owned). Undefined → always
 *  watchable → this module is inert (desktop / tests / a dead shell). */
/**
 * A SHALLOW REF, never a plain `let`: the probe is registered at the shell's mount — after its first render — and
 * `boardBeatParkPending` (read by the shell's cached `board-story` admission term) short-circuits on it; a plain `let`
 * left that term cached at «no story» for a reload that landed with a parked batch (the `reactivityWitness.ts` class).
 */
const watchableProbeRef = shallowRef<(() => boolean) | undefined>(undefined);

export function registerBoardWatchableProbe(probe: (() => boolean) | undefined): void {
  watchableProbeRef.value = probe;
}

function boardWatchable(): boolean {
  return watchableProbeRef.value === undefined || watchableProbeRef.value();
}

/**
 * WHAT COVERS THE BOARD right now — the names of the watchable verdict's terms that are false (the shell's own, beside
 * the verdict: `placementController.boardCoverReasons`). Read only by the degrade's diagnose: «the board was covered»
 * is a defect or an honest wait depending on WHO covered it (the tier audit of 2026-11-18, row 1 — the box's
 * `watchable: false` with the player on the board and no frame standing was filed as an honest wait).
 */
let coverReasonsProbe: (() => ReadonlyArray<string>) | undefined;

export function registerBoardCoverReasons(probe: (() => ReadonlyArray<string>) | undefined): void {
  coverReasonsProbe = probe;
}

/**
 * WHO OF THE GAME WAITS FOR THE BOARD's STORY — a question of the server's whose surface stands behind the scales'
 * telling (the Venus bonus band, a placement held for the story): the shell's word, `undefined` when nobody does.
 * While somebody waits the story's debt AGES as it always did, wherever the board is: a question of the game is never
 * held for a board the player may not come back to (`boardOutOfView`).
 */
let storyWaiterProbe: (() => string | undefined) | undefined;

export function registerBoardStoryWaiter(probe: (() => string | undefined) | undefined): void {
  storyWaiterProbe = probe;
}

/**
 * THE GAME ASKS THE PLAYER A QUESTION RIGHT NOW (the shell's word: a prompt that is not the action menu, with no reveal in
 * front of it and nothing of the game holding it — a placement still held for this very story asks nothing yet) — asked by a story that holds rows of the RAIL (`boardStoryStage.playersScreen`): while the
 * player READS, its held number misleads nobody; while they CHOOSE, the rail is what they choose by.
 */
let playerAskedProbe: (() => boolean) | undefined;

export function registerPlayerAskedProbe(probe: (() => boolean) | undefined): void {
  playerAskedProbe = probe;
}

export function playerIsAsked(): boolean {
  return playerAskedProbe?.() === true;
}

/** Who covers the board right now — for every board story's degrade diagnose (`coveredBy`; empty when watchable / no shell). */
export function boardCoverReasonsNow(): Array<string> {
  return [...(coverReasonsProbe?.() ?? [])];
}

/**
 * THE SCALES' STORY IS BEING TOLD AND STANDS UNDER A COVER OF ITS OWN END: the drain runs, and a member it waits for
 * says the place of its story is covered (`BoardBeatStoryMember.endCovered` — the rating's marker under a decision's
 * plate). Whoever must wait for the scales AND owns that cover cannot wait: it waits for itself.
 *
 * THE CYCLE THIS NAMES (the whole suite on CI, 2026-11-22 — `console-arabia-terra`, «printed DATA, two holders»;
 * fifteen seconds of a frozen plate after the player's answer, every time): the landing raises «on which card» in
 * the same response as its oxygen step; the plate stands over the board while the step is told, so the rating's token
 * waits for a marker the player can see; the answer starts the payout, which waits for the scales' story (the field
 * speaks first); the scales' drain waits for its member, the rating; and the plate — the cover — does not leave
 * until the payout has carried its card out of it. Three waits in a ring, each right alone, broken only by the
 * payout's ceiling. None of them named another as a node — a count of members, a cover read off the DOM.
 */
export function boardStoryWaitsUnderACover(): boolean {
  return boardBeatParkState.draining && [...storyMembers.values()].some((member) => member.busy() && member.endCovered?.() === true);
}

/**
 * WHAT THE PARK IS DOING RIGHT NOW, in a phrase — for the node of whoever waits for the scales' story (a ceiling's
 * line then names the gate that never opened instead of «the console quiet did not come»): what is held, whether a
 * drain runs or a scene holds the values, what gated the drain at its last look, how many drains this window opened.
 */
export function boardBeatParkWhy(): string {
  return `park held ${Object.keys(boardBeatParkState.heldParams ?? {}).join('+') || 'nothing'}` +
    `${boardBeatParkState.heldClaims !== undefined ? ' +claims' : ''}${parkedBatchPending() ? ' +batch' : ''}` +
    `${boardBeatParkState.draining ? ' · draining' : ''}${boardBeatParkState.sceneHeld ? ' · held for a scene' : ''}` +
    `${boardBeatParkState.scaleStory ? ' · scale story' : ''}${boardBeatParkState.batchHeldByDrain ? ' · batch held by the drain' : ''}` +
    `${boardBeatParkState.draining ? ` · the drain stands ${Math.round((flowClock().now() - parkWindow.drainAt) / 100) / 10}s at «${parkWindow.drainStep}»` : ''}` +
    ` · members busy [${[...storyMembers.entries()].filter(([, member]) => member.busy()).map(([key]) => key).join(', ')}]` +
    ` · gated by [${[...parkWindow.gatedBy].join(', ')}] ×${parkWindow.gated} · drains ${parkWindow.drains} · looks ${parkWindow.seen}/${parkWindow.looks}`;
}

/**
 * THE BOARD's STORY WAITS FOR THE PLAYER — the board is covered right now, and only by what the PLAYER looks at
 * (`boardCoversAreThePlayers`: a section, a sheet, a workspace, a placement of theirs and the camera that serves it —
 * never the game's own scene, a sitting on its way up or the camera alone). A phrase for a wait's ceiling (`QuietWaitOpts.heldByPlayer`): whoever waits
 * for the scales' story then reached its bound over the player's own time; `undefined` — the board is in view, or
 * what covers it is the game's, and a bound reached there is a story that never ended.
 */
export function boardStoryHeldByPlayer(): string | undefined {
  const covers = boardCoverReasonsNow();
  if (!boardCoversAreThePlayers(covers)) {
    return undefined;
  }
  return `the player keeps the board covered by ${covers.join(' + ')} — the scales' story waits for the board they uncover`;
}

/** Was the board watchable at ANY look of the owed story's window? (A degrade's verdict is the whole window's, never one snapshot's.) */
let watchableSeen = false;

/**
 * WHAT THE DRAIN DID WITH THE BOARD IT SAW, over the owed story's window. «Seen» alone cannot tell two windows apart:
 * a board that stood open while the drain never ran (a defect), and a board the player CROSSED — open for less than
 * the drain's own settle (`BOARD_BEAT_SETTLE_MS`, after a leaving surface), then covered again, which re-parks by
 * design (the monkey under a reload, 2026-11-18: `watchableSeen: true` behind a section and a workspace, filed as a
 * defect with nothing in the line to say which). The drain itself is the witness: how many looks saw the board, how
 * many drains it opened, how many of them ended «covered again before anything released», and BY WHAT.
 *
 * …AND WHY A BOARD THAT WAS SEEN OPENED NO DRAIN (the box's plain pass, `fz0` · `parliament-bot-lobby`, 2026-11-19:
 * «looks 3/117 · drains 0» — three looks of a board the player was crossing, and the line could not say whether the
 * drain was refused by a wedge or stood behind its own lawful gate). The drain the shell registers is GATED — the
 * board's own scene settling, a reveal above it, cards in transit — and each gated re-drive says by what
 * (`noteBoardBeatDrainGated`): `gated` looks, `gatedBy` reasons. The gate has its own bound and its own line.
 *
 * EVERY TIME OF THE WINDOW IS THE KERNEL's (`flowClock`) — the clock the drain's steps run on (`schedule` is the
 * story run's `after`). A decision over those steps on the wall (the gate's freshness, the sole cover's age) judged a
 * beat by a clock it does not run on, and its spec could not move them together.
 */
const parkWindow = {
  looks: 0, seen: 0, drains: 0, coveredAgain: 0, coveredAgainBy: new Set<string>(), gated: 0, gatedBy: new Set<string>(),
  /** When the drain that runs now began, and where it stands (its last step — for the line of whoever waits for it). */
  drainAt: 0, drainStep: '',
  /** The gate's LAST word: when the guarded drain last stood behind it, and whether that gate ends by itself. */
  gatedAt: 0, gateEndsByItself: false,
  /** Since when the gate has been the player's own reveal, look after look (0 — it is not). */
  readingSince: 0,
  /** The board's ONE cover while it is a self-bounded cover of the game's own, and since when (`boardGivenBackSoon`). */
  soleCover: '', soleCoverSince: 0,
};

/** A gate's word older than this is no longer «now» (the ledger re-asks every `LEDGER_REDRIVE_MIN_GAP_MS`). */
const DRAIN_GATE_FRESH_MS = 1500;

/**
 * THE DRAIN STANDS AT ITS OWN GATE over a board in view, and that gate ENDS BY ITSELF (the board's scene settling,
 * cards in transit — each bounded by its own net): the story is about to be told. A reveal standing for the player
 * is not such a gate — it ends on the player's take, at no bound of the game's.
 */
function drainStandsAtItsGate(): boolean {
  return parkWindow.gateEndsByItself && flowClock().now() - parkWindow.gatedAt <= DRAIN_GATE_FRESH_MS && boardWatchable();
}

/** The shell's guarded drain found the board watchable and did NOT open — held by its own gate (`reasons`, never empty). */
export function noteBoardBeatDrainGated(reasons: ReadonlyArray<string>): void {
  parkWindow.gated++;
  for (const reason of reasons) {
    parkWindow.gatedBy.add(reason);
  }
  parkWindow.gatedAt = flowClock().now();
  parkWindow.gateEndsByItself = !reasons.includes('reveal-open') && !reasons.includes('reveal-pending');
  parkWindow.readingSince = !reasons.includes('reveal-open') ? 0 : parkWindow.readingSince === 0 ? flowClock().now() : parkWindow.readingSince;
}

/** The drain stands NOW at a reveal the player has open over the board in view — how long they have been reading it. */
function readingForMs(): number | undefined {
  const now = flowClock().now();
  return parkWindow.readingSince !== 0 && now - parkWindow.gatedAt <= DRAIN_GATE_FRESH_MS && boardWatchable() ? now - parkWindow.readingSince : undefined;
}

/**
 * THE PLAYER READS WHAT THEY WERE SHOWN, and the scales go after it — in turn, in front of them, the moment they take
 * the cards. Their time, not the story's: the debt does not age (`waitsOn`), up to `BOARD_BEAT_READING_MAX_MS`. Never
 * over a parked batch (a hidden card is a worse lie than a missed glide), a scene that holds the values, or a question
 * of the game that waits for the story — the same three that keep the wall's clock behind a screen of the player's.
 * (…a parked batch that could be SHOWN: behind cards the player has still to take it is not hidden from them, it is next. Counted as hidden, thirty seconds
 * of reading three cards cut the scales that stood behind them — the gate's dense4, `venus-trade`, 2027-01-02.)
 */
function playerReadsTheReveal(): string | undefined {
  if ((parkedBatchPending() && !cardsWaitForPlayer()) || boardBeatParkState.sceneHeld || storyWaiterProbe?.() !== undefined) {
    return undefined;
  }
  const reading = readingForMs();
  return reading !== undefined && reading < BOARD_BEAT_READING_MAX_MS ? 'the player reads the cards they were shown over the board' : undefined;
}

/**
 * THE SCALES THE PARK HOLDS WAIT FOR THE PLAYER's HAND: the cards they were shown lie over the board, and the scales go after the take. Whoever waits for those
 * scales waits for the same hand. The park knew it of its own debt alone: the swing behind it counted the reader's thirty-five seconds as a leak of its own, and its
 * story was cut under their cards (the gate's dense3, scenario-board). Reactive end to end — a hold asks it.
 */
export function scalesWaitForTheHand(): string | undefined {
  const held = boardBeatParkState.heldParams !== undefined || boardBeatParkState.heldClaims !== undefined;
  return held && !boardBeatParkState.sceneHeld && cardsWaitForPlayer() ?
    'the player reads the cards they were shown — the scales go after the take' : undefined;
}

/** The covers that take the board OUT OF THE PLAYER's VIEW: another screen, a sheet, a workspace (the shell's names). */
const OUT_OF_VIEW_COVERS: ReadonlySet<string> = new Set(['section', 'sheet', 'workspace']);

/**
 * THE BOARD IS OUT OF THE PLAYER's VIEW — by a screen of the player's own (named), and the park holds nothing the
 * player is owed in their HAND. The story then waits for its stage and its debt does not age (`OwedStory.waitsOn`):
 * the held values lie to nobody — the board is not on screen, and every instrument outside it reads the truth (the
 * top strip, the validations: state delivery) — and the scales glide when the player comes back, however long that
 * takes. `undefined` — the debt runs:
 *  · the board is in view (watchable, or behind a cover that leaves it VISIBLE: the player's aim, the camera, a
 *    sitting on its way up) — a lie on a board the player is looking at is bounded, as it always was;
 *  · a BATCH is parked (a card the player has drawn and does not hold yet) — a hidden card is a worse lie than a
 *    missed animation, so its safety keeps the wall's clock;
 *  · a SCENE holds the values (TR70) — the scene's own stage releases them, with its own bound;
 *  · A QUESTION OF THE GAME WAITS FOR THE STORY (`registerBoardStoryWaiter`) — the debt is somebody's then.
 */
function boardOutOfView(): string | undefined {
  if (parkedBatchPending() || boardBeatParkState.sceneHeld) {
    return undefined;
  }
  return boardOutOfViewForStory();
}

/**
 * The same answer for EVERY story owed on the board (the park's own, a scale step's token, a cell's resource, a
 * city's payout — each an `OwedStory` with this as its `waitsOn`): the board is out of the player's view by a screen
 * of their own, and nothing of the game waits for the story. `undefined` — the story's debt runs.
 */
export function boardOutOfViewForStory(): string | undefined {
  if (storyWaiterProbe?.() !== undefined) {
    return undefined;
  }
  const covers = (coverReasonsProbe?.() ?? []).filter((cover) => OUT_OF_VIEW_COVERS.has(cover));
  return covers.length > 0 ? `the board out of view: ${covers.join(' + ')}` : undefined;
}

/**
 * THE BOARD IS ABOUT TO BE GIVEN BACK — its ONE cover is a cover of the game's own that ends by itself, and it is
 * still inside its bound (`boardCoverWitness.SELF_BOUNDED_COVERS`: a sitting on its way up — fifteen seconds, then
 * the board is handed back or the sitting stands and tells the scales itself). Since when, by the park's own looks.
 *
 * WHY THE STORY ASKS. A step parked under another seat's turn spends most of its thirty seconds behind that turn;
 * the sitting then begins, covers the board for its rise — and the story's due falls inside the rise. Each cover was
 * lawful and bounded; their SUM was not the story's to answer for, and the degrade snapped the scale seconds before
 * the board came back to tell it (the autopilot's browser half on CI, 2026-11-24 — game 58, run 45433101055: «degraded
 * after 30s … coveredBy: [sitting-rise] … held: [oceans]», the player on the board home beside the sitting's plate,
 * filed as a defect). A story whose board is about to be given back WAITS for it — the ledger's bounded grace, the
 * same one a telling in progress takes — and a due that still comes inside the cover's bound says so (`selfBounded`).
 */
function boardGivenBackSoon(): string | undefined {
  const cover = parkWindow.soleCover;
  if (cover === '') {
    return undefined;
  }
  const stood = flowClock().now() - parkWindow.soleCoverSince;
  return stood < (SELF_BOUNDED_COVERS.get(cover) ?? 0) ? `${cover} ${Math.round(stood / 1000)}s` : undefined;
}

/**
 * THE CAMERA IS GIVING THE BOARD BACK — its way home after a placement is all that stands over the board: a second, and every story of the board can be
 * told. A due that falls inside it would cut a story on the very edge of its telling (the gate's brink, 2027-01-02: the rating of a step to 0 °C, aged by
 * the ocean it asked for, let go 0.4 s before the scales went). Read by `boardStoryStage` as a telling begun — the ledger's own grace bounds it.
 */
export function cameraGivesTheBoardBack(): boolean {
  const covers = coverReasonsProbe?.() ?? [];
  return covers.length === 1 && covers[0] === 'planet-focus';
}

/** One look of the window at WHO covers the board: a sole self-bounded cover of the game's is timed from its first look. */
function noteSoleCover(): void {
  const covers = coverReasonsProbe?.() ?? [];
  const sole = covers.length === 1 && SELF_BOUNDED_COVERS.has(covers[0]) ? covers[0] : '';
  if (sole !== parkWindow.soleCover) {
    parkWindow.soleCover = sole;
    parkWindow.soleCoverSince = flowClock().now();
  }
}

function resetParkWindow(): void {
  watchableSeen = false;
  parkWindow.soleCover = '';
  parkWindow.soleCoverSince = 0;
  parkWindow.looks = 0;
  parkWindow.seen = 0;
  parkWindow.drains = 0;
  parkWindow.coveredAgain = 0;
  parkWindow.coveredAgainBy.clear();
  parkWindow.gated = 0;
  parkWindow.gatedBy.clear();
  parkWindow.gatedAt = 0;
  parkWindow.gateEndsByItself = false;
  parkWindow.readingSince = 0;
}

/** Is the park LIVE — a shell registered its watchable verdict? Without one the module is inert (desktop / tests). */
export function boardBeatParkLive(): boolean {
  return watchableProbeRef.value !== undefined;
}

/** The «board watchable» verdict, for a board scene that must wait for the player's view (TR24's scale-step tokens). */
export function boardBeatBoardWatchable(): boolean {
  return boardWatchable();
}

/** Is this parameter's PRESENTED value still held (its marker has not been released to glide)? */
export function boardBeatHoldsParam(key: keyof HeldGlobalParams): boolean {
  return boardBeatParkState.heldParams?.[key] !== undefined;
}

/**
 * THE SCALE STORY'S MEMBERS — a scene that tells what the released step PAID
 * (TR24 Venusian Census / Aphrodite: the tokens born at the scale's marker once
 * it has arrived). The drain asks every member after the scale window: a busy
 * one STRETCHES the window by its own landing signal (`quiet`) — the blocking
 * scale story stands, and a parked batch (the Venus 8 % card) un-parks only
 * after the last token has landed. Bounded (`BOARD_BEAT_MEMBER_WAIT_MAX_MS`):
 * a member that never settles cannot wedge the drain.
 */
export type BoardBeatStoryMember = {
  busy: () => boolean,
  quiet: () => Promise<void>,
  /**
   * THE MEMBER WAITS UNDER A COVER OF ITS OWN END — it is busy because the place its story is told on (a scale's
   * marker) is covered by a surface standing over the board in view: a decision's plate, by the law that a decision
   * never waits on a story. Said by the member, asked through `boardStoryWaitsUnderACover`.
   */
  endCovered?: () => boolean,
  /**
   * …and WHAT covers it, by name (`transferEndVerdict` — a `.con-ws`, a decision's plate, a full-screen overlay: the
   * transport's alert, the system menu, the card viewer) — every surface that can cover an end over a board in view is
   * the PLAYER's own, so a member waiting there waits on the player (`scaleStoryHeldByPlayer`).
   */
  endCoveredBy?: () => string | undefined,
};
const storyMembers = new Map<string, BoardBeatStoryMember>();

/**
 * THE GLIDE IS PART OF THE SCALES' STORY, whoever else tells one. The members wait for the marker before they pay, so a
 * drain with a member ended after the marker by construction — and a drain with NONE ended on a fixed span of the glide's
 * own arithmetic: a slow page was still gliding when the placement held for the story lit its grid. The drain asks the
 * markers themselves, beside its members, and once more when those have told theirs (one may let go in mid-glide).
 */
const theGlide: BoardBeatStoryMember = {
  busy: () => Object.values(scaleMarkerPoses).some((pose) => pose.moving),
  quiet: async () => {
    await (boardStoryRun.scope ?? consoleSessionScope()).wait(until('the scales\' markers at rest', () => !theGlide.busy()), {
      bound: {ms: motionCeilingMs(BOARD_BEAT_MEMBER_WAIT_MAX_MS), quiet: 'a glide that never reports its end never wedges the board\'s story'},
    });
  },
};

/**
 * THE SCALES' STORY WAITS ON THE PLAYER — the blocking story window stands and a member it waits for is busy behind a
 * surface of the player's own over its end (CI's autopilot, browser games 157005 / 157014: a refused submit raised the
 * transport's alert over the board while a scale step's rating waited for its marker; the alert stood until the player
 * dismissed it, the story with it — and the still-hold judge named a story nobody was stuck in: `[liveness] still
 * hold — board-beat-scale-story[blocking] stand 6s with nothing moving on the page`). Or the board itself is behind the
 * player's own screen. `undefined` — the story is the game's own motion.
 */
export function scaleStoryHeldByPlayer(): string | undefined {
  if (!boardBeatParkState.scaleStory) {
    return undefined;
  }
  for (const member of storyMembers.values()) {
    if (member.busy()) {
      const by = member.endCoveredBy?.();
      if (by !== undefined) {
        return `the scales' story waits for a marker the player's own ${by} covers`;
      }
    }
  }
  return boardStoryHeldByPlayer();
}

export function registerBoardBeatStoryMember(id: string, member: BoardBeatStoryMember): () => void {
  storyMembers.set(id, member);
  return () => {
    if (storyMembers.get(id) === member) {
      storyMembers.delete(id);
    }
  };
}

/**
 * The longest the drain waits for its members after the scale window — COUNTED FROM THE LAST MEMBER'S QUIET, never from
 * the window's end alone (FLAKE ZERO Ф4, class N): the members tell what the step paid IN TURN (the rating's tokens,
 * then the step's reward, then the Venus bonus cell — each waits for the one before), at the machine's pace, and on a
 * slow renderer the chain outlasted one budget: the cover rose and the blocking story let go over tokens still in the
 * air. Each member that goes quiet re-arms it, bounded by `BOARD_BEAT_MEMBERS_HARD_MAX_MS`. A ceiling — never scaled
 * down with a faster motion setting (it halved to 4 s in every functional e2e while a CI frame does not halve).
 */
export const BOARD_BEAT_MEMBER_WAIT_MAX_MS = 8000;
/** …and the hard ceiling of the whole members' story. */
export const BOARD_BEAT_MEMBERS_HARD_MAX_MS = 20_000;

/**
 * The injected «a surface is still LEAVING» verdict (shell-owned —
 * `conWsPresence.wsOpen`, which counts a `.con-ws` through its whole leave).
 * The stack empties on the frame the workspace STARTS fading, so a drain
 * scheduled off that edge alone released the scales under a surface still
 * painting its fade (measured: the Venus strip read 6 % → 8 % ~130 ms before
 * the colony workspace's root left the DOM). The settle starts only once the
 * board is genuinely uncovered; bounded, so a stuck leave can never wedge it.
 */
let surfaceLeavingProbe: (() => boolean) | undefined;

export function registerBoardBeatSurfaceProbe(probe: (() => boolean) | undefined): void {
  surfaceLeavingProbe = probe;
}

/** The longest a drain waits for a leaving surface before it goes on anyway. */
export const BOARD_BEAT_LEAVE_WAIT_MAX_MS = 1200;

let ledgerStory: OwedStoryHandle | undefined;
/** The story's steps — each the cancel of a timer the STORY'S RUN owns (`boardStoryRun`). */
let drainTimers: Array<() => void> = [];

function clearSafety(): void {
  ledgerStory?.settle();
  ledgerStory = undefined;
  resetParkWindow();
}

function clearDrainTimers(): void {
  for (const cancel of drainTimers) {
    cancel();
  }
  drainTimers = [];
}

/**
 * The park's whole-life bound, restated as a PRESENTATION-LEDGER story
 * (mechanism B): the heartbeat re-drives the drain whenever the board is
 * watchable and something is owed (a missed watchable edge costs one tick,
 * never the 30 s safety), and past the ceiling the degrade releases
 * honestly — WITH a named warn, where the old private timer snapped in
 * silence.
 */
function armSafety(): void {
  if (ledgerStory !== undefined) {
    return;
  }
  resetParkWindow();
  ledgerStory = owePresentation({
    id: 'board-beat-park',
    ready: () => {
      // Every look of the ledger's heartbeat is a sample of the window — the degrade reports whether ANY saw the board.
      const watchable = boardWatchable();
      parkWindow.looks++;
      noteSoleCover();
      if (watchable) {
        watchableSeen = true;
        parkWindow.seen++;
      }
      return watchable && boardBeatParkPending() && !boardBeatParkState.draining && !boardBeatParkState.sceneHeld;
    },
    redrive: () => (redriveHook ?? drainBoardBeatsIfDue)(),
    dueMs: BOARD_BEAT_PARK_SAFETY_MS,
    // A DRAIN RUNNING AT THE DUE IS THE STORY BEING TOLD — it finishes (bounded by the ledger's grace), never cut.
    // …AND SO IS A DRAIN STANDING AT ITS OWN GATE OVER A BOARD IN VIEW: the player came back to the board in the
    // window's last seconds, a landing was still settling on it, and the due snapped the scales the drain was about
    // to glide (the box's whole games, 2026-11-24 — game 143: «watchable: true, looks 8/112, drains 0, gated ×10 by
    // scene-settling»). The same bounded grace; a gate that outlives it is a wedge, degraded and named.
    // …AND SO IS A BOARD ABOUT TO BE GIVEN BACK (`boardGivenBackSoon` — a sitting on its way up, inside its bound):
    // the story waits for the board it is owed on instead of snapping seconds before it.
    telling: () => boardBeatParkState.draining || drainStandsAtItsGate() || boardGivenBackSoon() !== undefined,
    // THE STORY IS OWED ON THE BOARD, AND THE BOARD IS OUT OF THE PLAYER's VIEW (`boardOutOfView`): it waits for its
    // stage — the debt does not age behind a screen the player chose to look at, nor while they read a reveal.
    waitsOn: () => boardOutOfView() ?? playerReadsTheReveal(),
    degrade: () => releaseBoardBeatPark(),
    // The degrade names WHICH gate never opened: `watchable: false` is the
    // honest multiplayer wait (the viewer sat in a screen while an opponent
    // moved a scale — the park released the values without the show, by
    // design); `watchable: true` is the interesting case — the drain was
    // re-driven for 30 s over an open board and something in its own quiet
    // gate (scene settling / read admission) never let it run.
    // `coveredBy` + `watchableSeen` + what the drain did decide the TIER (`shapes.ts` story-due): an honest wait only
    // when the player's own choices covered the board — for the whole window, or again each time the drain opened
    // (`drains` === `coveredAgain`, every `coveredAgainBy` the player's); anything else is a defect.
    diagnose: () => ({
      watchable: boardWatchable(),
      watchableSeen,
      looks: `${parkWindow.seen}/${parkWindow.looks}`,
      drains: parkWindow.drains,
      coveredAgain: parkWindow.coveredAgain,
      coveredAgainBy: [...parkWindow.coveredAgainBy],
      gated: parkWindow.gated,
      gatedBy: [...parkWindow.gatedBy],
      coveredBy: [...(coverReasonsProbe?.() ?? [])],
      ...(boardGivenBackSoon() !== undefined ? {selfBounded: boardGivenBackSoon()} : {}),
      // (Only past its own bound: a degrade under a reading that is still inside it is somebody else's — a batch, a scene.)
      ...((readingForMs() ?? 0) >= BOARD_BEAT_READING_MAX_MS ? {reading: `${Math.round((readingForMs() ?? 0) / 1000)}s`} : {}),
      pending: boardBeatParkPending(),
      draining: boardBeatParkState.draining,
      sceneHeld: boardBeatParkState.sceneHeld,
      held: Object.keys(boardBeatParkState.heldParams ?? {}),
      claims: boardBeatParkState.heldClaims !== undefined,
      batch: parkedBatchPending(),
    }),
  });
}

const PARAM_KEYS: ReadonlyArray<keyof HeldGlobalParams> =
  ['temperature', 'oxygenLevel', 'oceans', 'venusScaleLevel'];

function claimsChanged(oldClaims: Record<string, Color>, newClaims: Record<string, Color>): boolean {
  const oldKeys = Object.keys(oldClaims);
  const newKeys = Object.keys(newClaims);
  return oldKeys.length !== newKeys.length ||
    newKeys.some((k) => oldClaims[k] !== newClaims[k]);
}

/**
 * The shell's per-view observer: a global parameter (or the claim map) moved
 * between two applied views. While the board is WATCHABLE this is a no-op —
 * the reactive bindings tell the story themselves, exactly as before. While
 * it is covered, the OLD value is held for the drain to release.
 */
export function noteBoardScaleAdvance(oldGame: GameModel, newGame: GameModel): void {
  if (watchableProbeRef.value === undefined || boardWatchable()) {
    return;
  }
  let seeded = false;
  for (const key of PARAM_KEYS) {
    if (oldGame[key] !== newGame[key] && boardBeatParkState.heldParams?.[key] === undefined) {
      boardBeatParkState.heldParams = {
        ...(boardBeatParkState.heldParams ?? {}),
        [key]: oldGame[key],
      };
      seeded = true;
    }
  }
  if (boardBeatParkState.heldClaims === undefined &&
      claimsChanged(oldGame.scaleBonusClaims ?? {}, newGame.scaleBonusClaims ?? {})) {
    boardBeatParkState.heldClaims = {...(oldGame.scaleBonusClaims ?? {})};
    seeded = true;
  }
  if (seeded) {
    armSafety();
  }
}

/**
 * A SCENE'S HOLD (TR70 — the terraformed scene): the parameters that moved between two views keep their
 * PRESENTED pre-change values whether or not the board is covered — the scene's stage is what releases them.
 * First write wins per parameter, like the shell's observer. Returns whether anything is held.
 */
export function holdBoardScaleForScene(oldGame: GameModel, newGame: GameModel): boolean {
  let seeded = false;
  for (const key of PARAM_KEYS) {
    if (oldGame[key] !== newGame[key] && boardBeatParkState.heldParams?.[key] === undefined) {
      boardBeatParkState.heldParams = {
        ...(boardBeatParkState.heldParams ?? {}),
        [key]: oldGame[key],
      };
      seeded = true;
    }
  }
  if (boardBeatParkState.heldParams === undefined && boardBeatParkState.heldClaims === undefined) {
    return false;
  }
  boardBeatParkState.sceneHeld = true;
  if (seeded) {
    armSafety();
  }
  return true;
}

/**
 * THE SCENE'S OWN RELEASE (TR70): the scales' story played NOW, on the scene's stage — the camera standing, the
 * arcs lit (the «watchable» verdict says «covered» for a Planet Focus, which is right for a placement and wrong
 * for the ceremony). The same release the drain plays: the accents on the scales about to move, the values let
 * go (the markers glide, the HUD flips, the chips fire), the blocking story window for the glide. A parked
 * BATCH stays parked for the ordinary drain — the scene owns the values, never the reveal. Returns the story's
 * window in ms (0 when nothing was held).
 */
export function releaseBoardScaleForScene(): number {
  boardBeatParkState.sceneHeld = false;
  const held = boardBeatParkState.heldParams;
  if (held === undefined && boardBeatParkState.heldClaims === undefined) {
    return 0;
  }
  // A DRAIN IN FLIGHT IS CUT HERE — and a drain cut is a drain ENDED (CI's autopilot, browser game 1040, #187 / #189):
  // its timers are the settle and the batch's release, and nothing else ends it, so `draining` stood 35 s with nothing
  // under it (no values, no member, no batch) until the hold's ceiling, the feed starving behind it. The scene tells
  // the values; a parked batch stays parked and the next drain lets it go (`endDrainSafety` re-drives one if anything
  // is still owed).
  const drainCut = boardBeatParkState.draining;
  clearDrainTimers();
  if (drainCut) {
    boardBeatParkState.draining = false;
    boardBeatParkState.batchHeldByDrain = false;
  }
  if (held !== undefined) {
    applyScaleAccents(changedGlobalParams(held, liveParamsSource?.()));
  }
  boardBeatParkState.heldParams = undefined;
  boardBeatParkState.heldClaims = undefined;
  boardBeatParkState.scaleStory = true;
  const windowMs = consoleMotionMs(BOARD_BEAT_SCALE_MS);
  schedule(() => {
    clearScaleAccents();
    boardBeatParkState.scaleStory = false;
    if (!boardBeatParkPending()) {
      clearSafety();
    }
  }, windowMs);
  return windowMs;
}

/** The parameters the board + status strip should DISPLAY: the held
 *  pre-change values over whatever the base presenter (planet focus / live)
 *  already decided. ONE merge for both surfaces. */
export function boardBeatDisplayParams(base: HeldGlobalParams): HeldGlobalParams {
  const held = boardBeatParkState.heldParams;
  const swing = boardBeatParkState.swingParams;
  if (held === undefined && swing === undefined) {
    return base;
  }
  return {...base, ...(swing ?? {}), ...(held ?? {})};
}

/** The scale-bonus claim map the board should DISPLAY (held ?? the swing's ?? live). */
export function boardBeatDisplayClaims(live: Record<string, Color>): Record<string, Color> {
  return boardBeatParkState.heldClaims ?? boardBeatParkState.swingClaims ?? live;
}

/**
 * Does the board / the status strip display anything but the live values right now? The ONE gate both read
 * (the park's held values, the swing's presented ones) — reactive through `boardBeatParkState`.
 */
export function boardBeatDisplayHeld(): boolean {
  return boardBeatParkState.heldParams !== undefined ||
    boardBeatParkState.heldClaims !== undefined ||
    boardBeatParkState.swingParams !== undefined ||
    boardBeatParkState.swingClaims !== undefined;
}

/**
 * The swing director's ONE writer of its display (`undefined` = nothing presented). Never touched by the drain
 * or the park's safety: the swing owns its own bound (its stage due) and its own release.
 */
export function setBoardSwingDisplay(params: Partial<HeldGlobalParams> | undefined, claims?: Record<string, Color>): void {
  boardBeatParkState.swingParams = params !== undefined && Object.keys(params).length > 0 ? {...params} : undefined;
  boardBeatParkState.swingClaims = claims !== undefined ? {...claims} : undefined;
}

/**
 * Is THIS batch parked behind the board-beat drain? True for a
 * `globalParameter`-sourced batch while the board is covered, while values
 * are still held, or while the drain's glide half is still playing. Scoped
 * to the batch it parks (never «the reveal») — the colony park's own law.
 */
export function boardBeatParksReveal(source: CardDrawRevealSource | undefined, id?: number): boolean {
  if (source?.type !== 'globalParameter') {
    return false;
  }
  if (watchableProbeRef.value === undefined || (id !== undefined && boardBeatParkState.letGo.includes(id))) {
    return false;
  }
  // A CLAIMED SIBLING no longer outranks the park. It used to («raise Venus +
  // draw» in one press): the queue presented oldest-first, so a parked bonus
  // batch in FRONT walled the workspace's own batch behind it — and the park
  // yielded, which put the Venus 8 % card FULLSCREEN over the colony trade
  // mid-beat. The queue now skips a parked batch (`registerRevealQueuePark`,
  // the shell registers this very verdict), so the claimed sibling presents
  // in its zone and the parked batch waits for the board — no wall, no yield.
  return !boardWatchable() ||
    boardBeatParkState.heldParams !== undefined ||
    boardBeatParkState.heldClaims !== undefined ||
    boardBeatParkState.batchHeldByDrain;
}

/** Is a batch of this park's family pending right now (drives the drain)? */
function parkedBatchPending(): boolean {
  // The park's own family, read PAST the queue's skip: the queue hides exactly
  // the batch this asks about.
  return heldBatchIds().length > 0;
}
function heldBatchIds(): ReadonlyArray<number> {
  return pendingRevealEvents()
    .filter((ev) => ev.source?.type === 'globalParameter' && !boardBeatParkState.letGo.includes(ev.id)).map((ev) => ev.id);
}

/** Anything owed at all — the drain trigger's cheap pre-check. */
export const boardBeatParkPending = reactivePredicate('board-beat-park-pending', (): boolean => {
  return boardBeatParkState.heldParams !== undefined ||
    boardBeatParkState.heldClaims !== undefined ||
    (watchableProbeRef.value !== undefined && parkedBatchPending());
});

/**
 * IS THE PARK STILL HOLDING ANYTHING — the question of whoever waits FOR the park (the wait graph's node). `Pending` is the
 * drain's own pre-check: a card of the family in the reveal queue answers yes to it even while it stands before the player on
 * an open board. That card is what the player READS, no debt of the park's; its ledger story is over at that very moment
 * (`board-beat-parked-batch` below), and the graph, asking `pending`, found «no story of it in the ledger» and named the
 * player's reading overdue at its thirtieth second (#149 again — the bottle's game 298016, 46 s over a Venus card).
 */
export const boardBeatParkHolds = reactivePredicate('board-beat-park-holds', (): boolean => {
  return boardBeatParkState.heldParams !== undefined || boardBeatParkState.heldClaims !== undefined || boardBeatParkState.draining ||
    (watchableProbeRef.value !== undefined && parkedBatchPending() && !boardWatchable());
});

/**
 * THE BOARD'S STORY IS A RUN (architecture v2 — PLAN §10 · C4): derived from the two flags that say it is being told
 * (a drain in flight, a scale story's blocking window), so every writer of them moves the run by construction. Its
 * steps are the run's own timers; a story whose game screen left is RELEASED without the show (`orphaned` — the
 * honest degrade `releaseBoardBeatPark` already is), never left holding the next game's board.
 */
const boardStoryRun = deriveFlowRun('board-beat-story', () => boardBeatParkState.draining || boardBeatParkState.scaleStory, {
  kind: 'story',
  orphaned: () => releaseBoardBeatPark(),
});

/**
 * A CARD PARKED BEHIND A COVERED BOARD IS A DEBT WHATEVER PARKED IT (#149 — the player's game 278005). The book was opened by the
 * seeders of the held VALUES alone. A scale that moved in front of the player holds none; its bonus card, covered by a
 * screen they opened before it was shown, was then hidden with nothing owed for it: no safety ever ran, and the card
 * stayed hidden for as long as the player looked at that screen. The debt is derived from the parking itself: it stands
 * while a card does, and is over the moment the board is back, for what the player reads is not the park's.
 * (The batch first: the board's verdict is read only while there is a card to hold.)
 */
deriveFlowRun('board-beat-parked-batch', () => watchableProbeRef.value !== undefined && parkedBatchPending() && !boardWatchable(), {
  kind: 'story',
  flag: (parked) => {
    if (parked) {
      armSafety();
    } else if (boardBeatParkState.heldParams === undefined && boardBeatParkState.heldClaims === undefined && !boardBeatParkState.draining) {
      clearSafety();
    }
  },
});

/**
 * ONE STEP of the board's story. The next step is armed by the one before it, so a step that THROWS has no next: the drain
 * and its blocking window would stand over nothing to the hold's ceiling (the shape of CI's game 1040, #187 / #189, read
 * off the flag latches). It ends the story instead — the park's own honest release — and the kernel says the throw.
 */
function schedule(run: () => void, ms: number): () => void {
  const cancel = (boardStoryRun.scope ?? consoleSessionScope()).after(ms, 'a step of the board\'s story', () => {
    try {
      run();
    } catch (error) {
      releaseBoardBeatPark();
      throw error;
    }
  });
  drainTimers.push(cancel);
  return cancel;
}

/** The settle, started only once no surface is still leaving (bounded — see `registerBoardBeatSurfaceProbe`). */
function scheduleSettle(run: () => void): void {
  // A drain opened INSIDE the camera's exit (W6 — the story starts with the pullback) owes no settle of its own: the
  // landing camera IS the settle, and the instruments are already readable (`planetFocusStoryReady`).
  const settle = planetFocusState.storyReady ? 0 : consoleMotionMs(BOARD_BEAT_SETTLE_MS);
  const leaving = (): boolean => surfaceLeavingProbe?.() === true;
  if (!leaving()) {
    schedule(run, settle);
    return;
  }
  // BOUND TO ITS EVENT (the wall-poll worklist — `ceilingPollRatchet.spec`): it was a 40 ms look on a wall deadline of
  // its own. The verdict is reactive (`conWsPresence.wsOpen`), so the story's run waits on its edge, bounded by a motion
  // ceiling — a stuck leave never wedges the story. The story taken down under it (`clearDrainTimers`) ends it at once.
  const taken = ref(false);
  drainTimers.push(() => {
    taken.value = true;
  });
  void (boardStoryRun.scope ?? consoleSessionScope()).wait(
    until('no surface still leaving the board — or the story taken down', () => taken.value || !leaving()),
    {bound: {ms: motionCeilingMs(BOARD_BEAT_LEAVE_WAIT_MAX_MS), quiet: 'a leave that outlasts it never wedges the board\'s story: the settle starts anyway'}},
  ).then((result) => {
    // (A wait that was REFUSED takes the bound's path, as the kernel's rule has it: returned from here, it left the drain up
    // with no step after it. A run that ended under the wait has brought the park to rest itself — `orphaned`.)
    if (taken.value || result.status === 'cancelled') {
      return;
    }
    schedule(run, settle);
  });
}

/**
 * THE DRAIN ENDED — its safety goes with it, UNLESS a hold was seeded DURING the drain (a scale raised while the members
 * told the last one — CI #149, game 1168): that hold is a story of its own, owed on the board. Its ledger story and its
 * redrive come back, and the edge the drain swallowed (`if (draining) return` — the board given back mid-drain) is
 * asked again: a park pending over a board in view never stands with nobody to drain it.
 */
function endDrainSafety(): void {
  clearSafety();
  // (VALUES seeded during the drain — never the batch this very drain just released: it stays in the reveal queue
  // until the player takes it, and a re-armed drain would hold it again, round after round.)
  if (boardBeatParkState.heldParams !== undefined || boardBeatParkState.heldClaims !== undefined) {
    armSafety();
    (redriveHook ?? drainBoardBeatsIfDue)();
  }
}

/**
 * DRAIN — the shell calls this on the «board watchable» rising edge (and
 * re-asks after every conclusion; idempotent). Causal order, each step
 * re-checking that the board is still watchable — a workspace re-opened
 * mid-drain simply re-parks what has not been released yet.
 */
export function drainBoardBeatsIfDue(): void {
  // A SCENE owns the held values (the terraformed scene): its stage releases them, never the drain.
  if (boardBeatParkState.draining || boardBeatParkState.sceneHeld || !boardBeatParkPending() || !boardWatchable()) {
    return;
  }
  clearDrainTimers();
  boardBeatParkState.draining = true;
  boardBeatParkState.nonce++;
  parkWindow.drains++;
  parkWindow.drainAt = flowClock().now();
  parkWindow.drainStep = 'the settle';
  // The BLOCKING story window opens with the drain when values are owed —
  // a follow-up modal must not land during the settle gap either, or it
  // covers the very release it is about to explain.
  const owesScaleStory = boardBeatParkState.heldParams !== undefined ||
    boardBeatParkState.heldClaims !== undefined;
  boardBeatParkState.scaleStory = owesScaleStory;
  const endScaleStory = () => {
    clearScaleAccents();
    boardBeatParkState.scaleStory = false;
  };
  scheduleSettle(() => {
    if (!boardWatchable()) {
      // Covered again before anything released — everything stays held; the
      // next watchable edge re-runs the whole drain. (Said to the window: WHO covered it decides whose wait this was.)
      parkWindow.coveredAgain++;
      for (const reason of coverReasonsProbe?.() ?? []) {
        parkWindow.coveredAgainBy.add(reason);
      }
      boardBeatParkState.draining = false;
      endScaleStory();
      return;
    }
    const held = boardBeatParkState.heldParams;
    const hadScaleStory = held !== undefined ||
      boardBeatParkState.heldClaims !== undefined;
    if (hadScaleStory && held !== undefined) {
      // The one-shot accent on exactly the scales about to move — applied
      // BEFORE the release so the pulse and the glide are one beat (the
      // planet-focus beat's own language, owned by the drain since the
      // one-owner merge).
      applyScaleAccents(changedGlobalParams(held, liveParamsSource?.()));
    }
    // Release the values: the marker glides, the fill advances, the claim
    // chip plays its capture — plain reactivity from here.
    boardBeatParkState.heldParams = undefined;
    boardBeatParkState.heldClaims = undefined;
    parkWindow.drainStep = 'the values released';
    // THE STORY IS BEING TOLD NOW: the park's whole-life bound (`BOARD_BEAT_PARK_SAFETY_MS`, counted from the SEED — a
    // board kept covered) bounds what is left of the story from HERE (FLAKE ZERO Ф4, class N). A board covered for most
    // of the bound (a Parliament sitting walking to its world trip at a slow renderer's pace) left a story released a
    // few seconds before the due, and the degrade cut it mid-glide: the cover rose over tokens in the air, the frame
    // that stepped aside came back over the board. Once released the values cannot be re-parked — this happens once.
    if (ledgerStory !== undefined) {
      clearSafety();
      armSafety();
    }
    const releaseBatch = () => {
      boardBeatParkState.batchHeldByDrain = false;
      boardBeatParkState.draining = false;
      endScaleStory();
      endDrainSafety();
    };
    // …and what the released step PAID is told before anything after it (the members' own signal).
    const nonce = boardBeatParkState.nonce;
    const afterMembers = (run: () => void) => () => {
      const owed = [...storyMembers.values(), theGlide].filter((m) => m.busy());
      if (owed.length === 0) {
        run();
        return;
      }
      parkWindow.drainStep = 'the members\' story';
      // THE MEMBERS' WAIT IS THE STORY RUN'S (FREEZE ZERO, stage 3 — every wait bounded AND OWNED). It was a bare
      // `watch` on the board, armed inside a timer's callback where no effect scope owned it, and only its own two
      // endings stopped it: a drain taken down mid-story — released without the show (`releaseBoardBeatPark`) or
      // orphaned (the session left under the run) — reached neither, so the watcher re-read the board for the page's
      // life and a member quiet afterwards armed the net on whatever session stood. Now ONE kernel wait of the story's
      // run, bounded by the hard ceiling: the run's end, or the drain's own take-down (`clearDrainTimers` — a release,
      // the scene cutting it, a new drain), ends it on every road.
      const taken = ref(false);
      drainTimers.push(() => {
        taken.value = true;
      });
      const told = ref(false);
      const netCame = ref(false);
      let over = false;
      let cancelNet: () => void = () => {};
      // The net counts from the LAST member's quiet (the chain progressed); the wait's bound is the hard ceiling.
      const armNet = (): void => {
        if (over) {
          return;
        }
        cancelNet();
        cancelNet = schedule(() => {
          netCame.value = true;
        }, motionCeilingMs(BOARD_BEAT_MEMBER_WAIT_MAX_MS));
      };
      const quiets = owed.map((m) => m.quiet());
      for (const quiet of quiets) {
        void quiet.then(armNet, armNet);
      }
      const allQuiet = (): void => {
        told.value = true;
      };
      void Promise.all(quiets).then(allQuiet, allQuiet);
      armNet();
      // A drain released / reset meanwhile (or a NEW drain running), or a run that ended under the wait (whoever ended
      // it brought the park to rest — `orphaned`), is not this one's to end.
      const ours = (result: WaitResult<string>): boolean =>
        result.status !== 'cancelled' && !taken.value && boardBeatParkState.nonce === nonce && boardBeatParkState.draining;
      void (boardStoryRun.scope ?? consoleSessionScope()).wait(
        until('the members\' story told — or its board covered, or the story taken down', () =>
          taken.value ? 'taken' : !boardWatchable() ? 'covered' : told.value ? 'told' : netCame.value ? 'net' : undefined),
        {
          bound: {
            ms: motionCeilingMs(BOARD_BEAT_MEMBERS_HARD_MAX_MS),
            quiet: 'a members\' story that outlasts it never wedges the board\'s: the cover rises anyway — the members keep their own holds',
          },
          // Told in the very task that settles the wait — the net's own timer, the hard bound's: the breath is armed
          // there, never a microtask after the span of the clock that ended the wait.
          onSettle: (result) => {
            over = true;
            cancelNet();
            if (!ours(result) || (result.status === 'met' && result.value === 'covered')) {
              return;
            }
            // Told, its net, or the hard ceiling: ONE BREATH after the last touchdown (PL-146): the member's quiet lands
            // on the counter's own tick, and a cover rising 23 ms later (measured) buries the number it just paid — a
            // settle beat, never the window.
            schedule(() => {
              if (boardBeatParkState.nonce === nonce && boardBeatParkState.draining) {
                (result.status === 'met' && result.value === 'told' && theGlide.busy() ? afterMembers(run) : run)();
              }
            }, consoleMotionMs(BOARD_BEAT_SETTLE_MS));
          },
        },
      ).then((result) => {
        // THE BOARD COVERED DURING THE MEMBERS' STORY (CI #144, game 1182): the park's windows — the BLOCKING story
        // window and the drain — are the board's, and they stood over a screen the player had opened, up to the
        // members' net (8 s, the hard ceiling 20), the screen handoffs and the sitting's world beat waiting on them. The
        // members keep their OWN holds (notification-only) and their own law (`scaleStepStageAway`); the park's part of
        // the story is over the moment its board is gone — the settle's «covered again» rule, kept through the members'
        // story. Acted on after the stretch that covered the board (what it seeds meanwhile is this end's to re-arm —
        // `endDrainSafety`), never inside it.
        if (result.status !== 'met' || result.value !== 'covered' || !ours(result)) {
          return;
        }
        parkWindow.coveredAgain++;
        for (const reason of coverReasonsProbe?.() ?? []) {
          parkWindow.coveredAgainBy.add(reason);
        }
        run();
      });
    };
    // THE WINDOW IS THE MEMBERS' WHEN THERE ARE MEMBERS (PL-146): a story member waits for the marker's
    // arrival itself and then tells what the step paid, so the fixed scale window on top of it was
    // dead time — 1.7 s of silence between the last touchdown and the cover on a 4K frame. The window
    // stays for the EMPTY drain (a scale that moves and nobody answers): the glide's own cover.
    const membersOwed = [...storyMembers.values()].some((m) => m.busy());
    const windowMs = hadScaleStory && !membersOwed ? consoleMotionMs(BOARD_BEAT_SCALE_MS) : 0;
    if (parkedBatchPending()) {
      // The cover lifts only off a marker that has ARRIVED. No scale story →
      // no wait (a reload mid-park holds no values — the batch releases on
      // the settle alone).
      boardBeatParkState.batchHeldByDrain = true;
      schedule(hadScaleStory ? afterMembers(releaseBatch) : releaseBatch, windowMs);
    } else if (hadScaleStory) {
      // Values released with no batch behind them — the hold covers the
      // glide window (or the members' story) so nothing lands on top of the moving scales.
      schedule(afterMembers(() => {
        boardBeatParkState.draining = false;
        endScaleStory();
        endDrainSafety();
      }), windowMs);
    } else {
      boardBeatParkState.draining = false;
      endScaleStory();
      endDrainSafety();
    }
  });
}

/**
 * Release everything WITHOUT the show (the safety, a game switch). The
 * values snap by reactivity; a parked batch un-parks and takes the ordinary
 * standalone presentation wherever the player stands — the pre-park
 * behaviour, and the honest degrade.
 */
export function releaseBoardBeatPark(): void {
  // (The card with the values: a covered board parks a batch by itself, so what is let go here is let go by name.)
  boardBeatParkState.letGo = [...boardBeatParkState.letGo, ...heldBatchIds()];
  clearSafety();
  clearDrainTimers();
  clearScaleAccents();
  boardBeatParkState.heldParams = undefined;
  boardBeatParkState.heldClaims = undefined;
  boardBeatParkState.batchHeldByDrain = false;
  boardBeatParkState.draining = false;
  boardBeatParkState.scaleStory = false;
  boardBeatParkState.sceneHeld = false;
}

/**
 * A scale story is OWED or PLAYING — the automatic-transition gate's term
 * (`boardStorySettling` in rewardPayoutQuiet): a yielded stack's return and
 * the endgame auto-open wait it out, so the story plays on the board they
 * are about to cover instead of dying behind them. Never a term of the
 * drain's own gate (self-wait) or of the watchable probe (reactivity cycle).
 */
/**
 * THE SCALES' STORY IS OWED — wherever the board is. The term of whoever TAKES THE BOARD for the story (the sitting's
 * world beat steps aside for the planet; a placement held for the scales takes the board first): for them a story
 * parked under their own cover is exactly the debt they are about to pay. Everybody else asks `boardBeatStoryPending`.
 */
export function boardBeatStoryOwed(): boolean {
  return boardBeatParkPending() || boardBeatParkState.draining;
}

export function boardBeatStoryPending(): boolean {
  // …AND ONLY A STORY THAT CAN BE TOLD: one that waits for a board out of the player's view (`boardOutOfView`) is
  // nobody's to wait for — no drain can run there, and a transition that waited on it waited for the player to come
  // back to a board it was not taking from them (the endgame held behind a hand left open; a door held to its
  // ceiling). The story is not lost by it: it stands parked and glides when the board is next in view.
  return boardBeatParkState.draining || (boardBeatParkPending() && boardOutOfView() === undefined);
}

/** Full reset (game switch / shell unmount / tests). Also drops the probe —
 *  a dead shell's computeds must never decide the next game's parks. */
export function resetBoardBeatPark(): void {
  releaseBoardBeatPark();
  boardBeatParkState.letGo = [];
  setBoardSwingDisplay(undefined);
  watchableProbeRef.value = undefined;
  coverReasonsProbe = undefined;
  storyWaiterProbe = undefined;
  resetParkWindow();
  surfaceLeavingProbe = undefined;
  redriveHook = undefined;
  liveParamsSource = undefined;
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// The board-beat park dies with the shell (drops the probe too — a dead shell's computeds must never decide the next
// game's parks; held values and a parked batch release honestly, without the show).
sessionState('board-beat-park', resetBoardBeatPark, 40);
