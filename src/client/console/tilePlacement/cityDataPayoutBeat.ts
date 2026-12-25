/*
 * «ГОРОДА ПЛАТЯТ» — the scene of a card reward THE CELL DECIDES (Turmoil Redux
 * TR21 Arboretum; the pure half and the grammar: `cityDataPayoutModel.ts`).
 *
 * THE OWN SCENE, after the ordinary landing beats (tile → the cell's bonus →
 * water → Ares → the law's wave):
 *  1. RISE — the receiving card (its premium face, a LIVE model frozen at the
 *     payout's `before`, its resource capsule visible) rises out of the
 *     «ДОП. РЕСУРСЫ» satellite's data cell — «your cards with data» — and stands
 *     by the field, beside the greenery, covering neither it nor a paying city;
 *  2. PAY — each paying city wakes once per token it sends (the ocean's
 *     shoreline swell in the city's register), a data token condenses at its
 *     edge toward the greenery and rides the shared Resource Transfer
 *     Framework into the card's capsule; the capsule's counter ticks on each
 *     TOUCHDOWN (`cardResourceLandings`), never before;
 *  3. READ — «2 → 5» stands (the `CARDLAND_READ_MS` class);
 *  4. RETURN — the card goes home to its cell, and the cell's counter ticks
 *     there (the satellite's data hold, seeded at the commit, is released on
 *     the landing);
 *  5. what the TABLE answered (Martian Fiber's M€ — the SERVER measured it,
 *     `payout.reactions`) flies from that cell to the rail, ticking on touchdown.
 *
 * THE REMOTE SCENE (another seat's play on the viewer's board): the same wakes
 * and tokens, flying to that seat's chip in the status strip — their card never
 * rises on somebody else's screen.
 *
 * ONE named hold (`city-data-payout`, reactive, `expire` + `diagnose`), released
 * by the scene's own end — never a timer. Reduced motion: nothing flies, the
 * counters tick with the commit (the callers never seed). Nothing measurable
 * (no satellite, no hex): `degraded` (the layer's `data-city-payout-degraded`)
 * and every hold is released at once — the numbers tick, nothing flies.
 */
import {reactive, nextTick} from 'vue';
import {gsap} from 'gsap';
import {CardAdjacencyPayoutModel} from '@/common/models/CardAdjacencyPayoutModel';
import {CardModel} from '@/common/models/CardModel';
import {CardName} from '@/common/cards/CardName';
import {Color} from '@/common/Color';
import {Units} from '@/common/Units';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {motionMs} from '@/client/components/motion/motionTokens';
import {
  TileRect, OCEAN_PULSE_MS, OCEAN_COIN_LEAD_MS, OCEAN_COIN_FORM_MS, OCEAN_COIN_LIFT_PX, OCEAN_COIN_SPARKS,
  OCEAN_COIN_T, OCEAN_PULSE_T, OCEAN_PULSE_DRIFT, oceanEdgePoint, oceanShoreDirection, oceanWaveLeadMs,
} from '@/client/console/tilePlacement/tilePlacementModel';
import {
  playOceanActivation, playOceanCoinMaterialize, playOceanCoinHandoff, killOceanTweens,
} from '@/client/console/tilePlacement/tilePlacementDirector';
import {noteTransferTrail, transferEndPointNow} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {acceptSeatIntake, openSeatIntake, seatIntakeEnd} from '@/client/console/statusIntake';
import {preloadPremiumCardArt} from '@/client/cards/cardArt';
import {boardStoryProgress, boardStorySettling, waitConsoleQuiet} from '@/client/console/rewardPayoutQuiet';
import {registerBoardSceneMember, registerBoardSceneOwed} from '@/client/console/boardSceneMembers';
import {boardBeatParkWhy, boardCoverReasonsNow, boardStoryHeldByPlayer, boardStoryWaitsUnderACover} from '@/client/console/boardBeatPark';
import {ResourceTransferSpec, TransferEnd, TransferEndLike, TransferPoint, cardResourceKey, transferWaveDelayMs} from '@/client/console/resourceTransfer/resourceTransferModel';
import {resolveEffectIconEnds} from '@/client/console/cardReaction/effectIconEnds';
import {CardReceiveOutcome, runCardReceive} from '@/client/console/cardReceive/cardReceiveDirector';
import {
  CITY_PAYOUT_BREATH_MS, CITY_PAYOUT_READ_MS, CITY_PAYOUT_RETURN_MS, CITY_PAYOUT_RISE_MS, CITY_PAYOUT_TICK_GAP_MS,
  Rect, SELF_TOKEN_REACH, SELF_WAKE_REACH, cityPayoutPlate, cityPayoutTickAt, cityTokenPlan, directionToward, pointToward,
  sentByTheTile, tokenSpread,
} from '@/client/console/tilePlacement/cityDataPayoutModel';
import {motionSpan, span} from '@/client/console/session/sessionWaits';
import {deriveFlowRun} from '@/client/console/session/flowRun';
import {flowClock} from '@/client/console/kernel/flowClock';
import {flowAnomaly} from '@/client/console/kernel/flowTrace';
import {flightNotBegun, runToldTransfers} from '@/client/console/resourceTransfer/toldTransfers';
import {declareStory} from '@/client/console/story/storyBook';
import {railRowKey} from '@/client/console/resourceTransfer/resourceTransferModel';

/** What of this module is promised as a flight of tokens (FREEZE ZERO, stage 8): not flown, it is said — by whose it was. */
const CITY_PAYOUT_STORY = declareStory('token:city-payout', {
  says: 'the tiles pay a card: tokens rise from the cities (or the landed tile) and land on the card',
  witness: 'touchdown',
  measured: true,
});
const CITY_PAYOUT_ANSWER_STORY = declareStory('token:city-payout-answer', {
  says: 'the table answers that payment: tokens leave the card\'s cell for the rail',
  witness: 'touchdown',
  measured: true,
});

export type CityPayoutPhase = 'idle' | 'waiting' | 'rising' | 'paying' | 'reading' | 'returning' | 'answering';

/** One WAKE of a paying city — one per token it sends (a stack answers twice). */
export type CityWake = {id: number, city: number, pulseAt: TransferPoint, pulseSize: number, shore: TransferPoint, drift: number};
/** One data TOKEN, condensing at its city's edge toward the greenery. */
export type CityTokenProxy = {id: number, city: number, at: TransferPoint};

export const cityPayoutState = reactive({
  phase: 'idle' as CityPayoutPhase,
  /** `own` — the card rises; `remote` — the tokens go to a seat's chip. */
  mode: undefined as 'own' | 'remote' | undefined,
  wakes: [] as Array<CityWake>,
  tokens: [] as Array<CityTokenProxy>,
  /** The receiving card on the field (own scene only): its name, its frozen model, its plate. */
  card: undefined as {name: CardName, model: CardModel | undefined, before: number, plate: Rect} | undefined,
  /** The card resource the record moves, as an icon key (`data`, `animal`) — the tokens' face and the reading's icon. */
  resource: 'data',
  /** Tokens that have TOUCHED the card's capsule — the counter reads `before + landed`. */
  landed: 0,
  /** Nothing measurable: the numbers ticked, nothing flew (a probe's witness; a reduced run is not a degrade). */
  degraded: false,
  /** The record being played (a probe reads which). */
  seq: undefined as number | undefined,
  /**
   * The scene plays a live pick's ANSWER (TR53 iteration — the card carried out of the plate): the transport's gate
   * already holds the commit and the plate stands under the scene, so the scene's hold is NOT a blocking one — a
   * blocking hold retracts every mandatory surface, and the plate unmounted under its own answer (then flashed back
   * for a frame before the commit). The director's notification-only `card-receive` hold carries the feed.
   */
  inPrompt: false,
});

/*
 * THE FLOW IS A RUN OF THE TREE (architecture v2 — PLAN §10 · C4, the phase-keyed flows): DERIVED from its own phase,
 * so every writer of the phase moves the run by construction. It stands in the flow tree with its age while the
 * flow plays and ends with its session; the module's own reset (its session state) brings it to rest.
 */
deriveFlowRun('city-data-payout', () => cityPayoutState.phase !== 'idle', {kind: 'story'});

/** The scene is ON STAGE (a blocking presentation — prompts and surfaces wait for it). */
export function cityPayoutActive(): boolean {
  return cityPayoutState.phase !== 'idle' && cityPayoutState.phase !== 'waiting';
}

/** The scene is OWED: the landing is over, the scales are still telling their story (the feed waits, nothing else). */
export function cityPayoutWaiting(): boolean {
  return cityPayoutState.phase === 'waiting';
}

/**
 * How long the scene waits for the scales' story before it plays anyway (bounded — a story never strands it) — from
 * the story's last PROGRESS (`boardStoryProgress`: the camera's exit began, the drain started, a landing reached its
 * rewards), never from the landing (FLAKE ZERO Ф4, class N): on a slow frame the story outlasted six seconds counted
 * from the landing and the city answered in the middle of it. The ceiling bounds a story that keeps moving.
 */
export const CITY_PAYOUT_SCALES_WAIT_MS = 6000;
export const CITY_PAYOUT_SCALES_CEILING_MS = 15000;

/** Releases the running scene still owes (abort pays them all — a hold may never strand). */
let owed: Array<() => void> = [];

function payOwed(): void {
  const list = owed;
  owed = [];
  for (const release of list) {
    release();
  }
}

/** Bumped by abort — a scene mid-await sees the change and stops. */
let epoch = 0;

registerAnimationHoldSupplier('city-data-payout', () => cityPayoutActive() && !cityPayoutState.inPrompt, {
  diagnose: () => ({phase: cityPayoutState.phase, mode: cityPayoutState.mode, tokens: cityPayoutState.tokens.length, landed: cityPayoutState.landed}),
  expire: () => abortCityPayoutBeat(),
});
// While it WAITS for the scales it holds the feed only: a blocking hold here would hold the very board-beat drain
// (and the planet focus's exit) the scales' story needs — the scene waits for them, never they for it. …And not even
// the feed while the player keeps the board covered: nothing of the field plays behind their own screen, and the toasts
// do not wait for a stage the player has not gone back to (the story waits for it — `boardStoryHeldByPlayer`).
registerAnimationHoldSupplier('city-data-payout-pending', () => cityPayoutWaiting() && boardStoryHeldByPlayer() === undefined, {
  scope: 'notification-only',
  expire: () => abortCityPayoutBeat(),
});
// ON STAGE it is a piece of the board's story: an automatic workspace transition (a yielded stack's return, the
// endgame open) waits it out instead of covering the card standing by the field.
registerBoardSceneMember(cityPayoutActive);
// …and while it WAITS it is already the board's story: what plays after the board (the card reaction chain) waits for
// it from here on, never only once it stands (`boardSceneOwedBusy` — never read by the board's own quiet).
registerBoardSceneOwed(cityPayoutWaiting);

/**
 * THE FIELD SPEAKS FIRST: the tile and the oxygen it raised are the board's own
 * beats — the scales' story (the board-beat park's drain, the planet focus's
 * exit) plays before any city answers. Bounded; resolves at once when no story
 * is owed.
 */
function waitForTheScales(myEpoch: number): Promise<void> {
  // …EXCEPT A STORY THAT WAITS UNDER THIS PAYOUT's OWN PLATE (`boardBeatPark.boardStoryWaitsUnderACover`): a payout
  // answered IN A PROMPT carries its card out of the plate that asked «on which card» — and that plate, standing over
  // the board, is what keeps the scale step's rating from being told. The field cannot speak first there: its last
  // word waits for the plate to leave, and the plate leaves with this scene. The marker has glided, the values are
  // released; the payout plays, the plate goes, the rating is told on a dial the player can see.
  const ownPlateHoldsTheStory = (): boolean => cityPayoutState.inPrompt && boardStoryWaitsUnderACover();
  return waitConsoleQuiet(() => boardStorySettling() && !ownPlateHoldsTheStory(), {
    maxMs: CITY_PAYOUT_SCALES_WAIT_MS, alive: () => epoch === myEpoch, who: 'city-payout:scales',
    progress: boardStoryProgress, ceilingMs: CITY_PAYOUT_SCALES_CEILING_MS,
    // WHO KEEPS THE SCALES FROM SPEAKING: a board the player covers with a screen of their own (the plate that asks
    // «on which card» is answered in a workspace — Arabia Terra's printed data, two holders) holds the park, and the
    // cities' answer reaches its bound over the player's own decision — this wait's honest end, said as such.
    heldByPlayer: boardStoryHeldByPlayer,
    // (What the scales' story is doing and who covers the board — on the node, for the ceiling's line.)
    whyNot: () => `story ${boardStoryProgress()} · covered by [${boardCoverReasonsNow().join(', ')}] · ${boardBeatParkWhy()}`,
  });
}

// ── the stage (the layer plugs in) ──────────────────────────────────────────

export type CityPayoutStageEls = {
  wakes: ReadonlyArray<HTMLElement>,
  tokens: ReadonlyArray<HTMLElement>,
  card?: HTMLElement,
};
let stage: {els: () => CityPayoutStageEls | undefined} | undefined;

export function registerCityPayoutStage(handle: {els: () => CityPayoutStageEls | undefined}): () => void {
  stage = handle;
  return () => {
    if (stage === handle) {
      stage = undefined;
    }
  };
}

// ── geometry ────────────────────────────────────────────────────────────────

function escapeId(id: string): string {
  return typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(id) : id;
}

function measure(selector: string): Rect | undefined {
  const el = document.querySelector<HTMLElement>(selector);
  if (el === null) {
    return undefined;
  }
  const r = el.getBoundingClientRect();
  return r.width > 2 && r.height > 2 ? {x: r.left, y: r.top, w: r.width, h: r.height} : undefined;
}

function measureHex(spaceId: string): Rect | undefined {
  const r = measure(`.board-space[data_space_id="${escapeId(spaceId)}"]`);
  return r !== undefined && r.w > 8 && r.h > 8 ? r : undefined;
}

/**
 * A SEAT's chip in the top status strip as the DESTINATION OF ANOTHER PLAYER'S UNITS (T06 — «оба конца живые»): the
 * chip's own seat dot as an OBJECT end — re-measured on the token's final approach (the ribbon carries the chip along
 * on a change of generation order) and judged by the visible-end verdict. No chip on screen — no destination: the
 * caller does not fly (never the synthetic «top centre of the screen» of the tile births).
 */
export function seatChipEnd(color: Color | undefined): TransferEnd | undefined {
  if (typeof document === 'undefined' || color === undefined) {
    return undefined;
  }
  const dot = document.querySelector<HTMLElement>(`.con-status__player .player_bg_color_${color}`);
  if (dot === null) {
    return undefined;
  }
  const r = dot.getBoundingClientRect();
  return r.width > 2 && r.height > 2 ? {el: dot, fx: 0.5, fy: 0.5} : undefined;
}

/**
 * A SEAT's chip in the top status strip — where a remote TILE departs from (the opponents live in the top HUD; the
 * tile's own supply, never a resource's destination — those land on `seatChipEnd`). An ownerless tile or an unmounted
 * strip departs from the neutral top table edge, the mirror of the viewer's own bottom-centre supply.
 */
export function seatChipPoint(color: Color | undefined, ui: number): TransferPoint {
  if (typeof document !== 'undefined' && color !== undefined) {
    const dot = document.querySelector<HTMLElement>(`.con-status__player .player_bg_color_${color}`);
    if (dot !== null) {
      const r = dot.getBoundingClientRect();
      if (r.width > 2 && r.height > 2) {
        return {x: r.left + r.width / 2, y: r.bottom + Math.round(16 * ui)};
      }
    }
  }
  return {x: window.innerWidth / 2, y: Math.round(72 * ui)};
}

/**
 * The satellite's cell of a card resource — «your cards with data / animals», the receiving card's home. A resource
 * whose holders SPLIT by role keys its cells `<resource>:<role>[:…]` (`holderRoles.holderGroupKey` — Dirigibles'
 * floaters are tender, `floater:payment`); the bare key is tried first, then the first cell of that resource
 * (TR53 iteration: the home was looked up by the bare key only, so a split resource had NO home — the board scene
 * degraded and the live pick's card had nowhere to go).
 */
export function auxCellRect(resource: string, card?: string): Rect | undefined {
  const key = cardResourceKey(resource);
  // THE CARD'S OWN CELL first — the chip that counts it (`data-aux-cards`): a resource split by role has a cell per
  // role, and a card goes home to the one it lives in, never to its neighbour's.
  if (card !== undefined && typeof document !== 'undefined') {
    for (const el of document.querySelectorAll<HTMLElement>(`.con-res-aux__cell[data-aux-resource^="${key}"]`)) {
      if ((el.dataset.auxCards ?? '').split('|').includes(card)) {
        const r = el.getBoundingClientRect();
        if (r.width > 2 && r.height > 2) {
          return {x: r.left, y: r.top, w: r.width, h: r.height};
        }
      }
    }
  }
  return measure(`.con-res-aux__cell[data-aux-resource="${key}"]`) ??
    measure(`.con-res-aux__cell[data-aux-resource^="${key}:"]`);
}

function centre(r: Rect): TransferPoint {
  return {x: r.x + r.w / 2, y: r.y + r.h / 2};
}

/** The cells that SEND the units, measured live (a neighbour, or the placed tile itself); `undefined` when one is not on screen. */
function senderRects(payout: CardAdjacencyPayoutModel): Array<Rect> | undefined {
  const out: Array<Rect> = [];
  for (const n of payout.neighbours) {
    const rect = measureHex(n.spaceId);
    if (rect === undefined) {
      return undefined;
    }
    out.push(rect);
  }
  return out;
}

/**
 * The wakes and the tokens of a payout. A NEIGHBOUR wakes at the edge it
 * shares with the placed tile and its token condenses inside it, toward the
 * tile (the ocean's anatomy); the PLACED TILE ITSELF (`sentByTheTile`) wakes
 * and condenses at its own edge toward `toward` — the card that receives the
 * units, or the seat's chip — since it has no neighbour to face. Several
 * tokens of one sender sit side by side ACROSS that edge, never one on the other.
 */
function tokenGeometry(payout: CardAdjacencyPayoutModel, senders: ReadonlyArray<Rect>, tile: TileRect, ui: number, toward: TransferPoint | undefined):
  {wakes: Array<CityWake>, tokens: Array<CityTokenProxy>} {
  const lift = Math.round(OCEAN_COIN_LIFT_PX * ui);
  const wakes: Array<CityWake> = [];
  const tokens: Array<CityTokenProxy> = [];
  for (const t of cityTokenPlan(payout)) {
    const rect = senders[t.city];
    const self = sentByTheTile(payout, t.spaceId);
    const shore = self ? directionToward(rect, toward ?? {x: rect.x + rect.w / 2, y: rect.y - rect.h}) : oceanShoreDirection(rect, tile);
    const base = self ? pointToward(rect, shore, SELF_TOKEN_REACH, lift) : oceanEdgePoint(rect, tile, OCEAN_COIN_T, lift);
    const spread = Math.round(rect.w * 0.22) * tokenSpread(t.unit, t.units);
    const perp = {x: -shore.y, y: shore.x};
    wakes.push({
      id: t.id,
      city: t.city,
      pulseAt: self ? pointToward(rect, shore, SELF_WAKE_REACH) : oceanEdgePoint(rect, tile, OCEAN_PULSE_T),
      pulseSize: Math.round(rect.w * 0.66),
      shore,
      drift: Math.round(rect.w * OCEAN_PULSE_DRIFT),
    });
    tokens.push({id: t.id, city: t.city, at: {x: base.x + perp.x * spread, y: base.y + perp.y * spread}});
  }
  return {wakes, tokens};
}

function wait(ms: number): Promise<void> {
  return span(ms);
}

/** A wait on the GSAP clock (the clock every proxy of the scene animates on). */
function gsapWait(ms: number): Promise<void> {
  return motionSpan(ms);
}

/** A GSAP tween as a promise that settles on completion AND on interruption (an abort never strands a caller). */
function tweenTo(el: HTMLElement, vars: gsap.TweenVars): Promise<void> {
  return new Promise<void>((resolve) => {
    gsap.to(el, {...vars, onComplete: () => resolve(), onInterrupt: () => resolve()});
  });
}

// ── the wakes + tokens (shared by both scenes) ─────────────────────────────

/**
 * Stage the wakes and the tokens, play them, and hand every token to the
 * Resource Transfer Framework. Resolves when the last token has TOUCHED.
 * `false` when the stage could not be lent (the caller degrades).
 */
async function payTokens(
  geometry: {wakes: Array<CityWake>, tokens: Array<CityTokenProxy>},
  tile: TileRect,
  ui: number,
  pace: number,
  specOf: (token: CityTokenProxy) => ResourceTransferSpec,
  destination: TransferEndLike | undefined,
  onLanded: () => void,
  myEpoch: number,
): Promise<boolean> {
  cityPayoutState.wakes = geometry.wakes;
  cityPayoutState.tokens = geometry.tokens;
  await nextTick(); // the layer mounts the wakes + tokens
  const els = stage?.els();
  if (epoch !== myEpoch || els === undefined ||
      els.wakes.length !== geometry.wakes.length || els.tokens.length !== geometry.tokens.length) {
    noteTransferTrail('city-payout:no-stage', {epoch: epoch === myEpoch, els: els !== undefined, wakes: [els?.wakes.length, geometry.wakes.length], tokens: [els?.tokens.length, geometry.tokens.length]});
    return false;
  }
  // ONE CADENCE: the framework's own wave stagger over the TOKENS, so each
  // token finishes forming as its flight is born on it; each wake rides its
  // own token's delay — a stack's city answers twice, one beat apart.
  const delays = geometry.tokens.map((_, i) => Math.round(motionMs(transferWaveDelayMs(i, geometry.tokens.length)) * pace));
  playOceanActivation(els.wakes, {
    delays,
    shores: geometry.wakes.map((w) => w.shore),
    drifts: geometry.wakes.map((w) => w.drift),
    pulseMs: motionMs(OCEAN_PULSE_MS),
  });
  playOceanCoinMaterialize(els.tokens, {
    delays,
    leadMs: motionMs(OCEAN_COIN_LEAD_MS),
    formMs: motionMs(OCEAN_COIN_FORM_MS),
    sparks: OCEAN_COIN_SPARKS,
  });
  // The lead is waited on the GSAP clock — the one the tokens FORM on. A wall-clock wait drifts ahead of it on a
  // starved renderer (GSAP's lag smoothing slows its own time), and the handoff then dissolved a token that had
  // not formed yet: measured on the opponent's 4K screen, 1 run in 4 — a token flew with no source ever painted.
  await gsapWait(motionMs(oceanWaveLeadMs()));
  if (epoch !== myEpoch) {
    return false;
  }
  playOceanCoinHandoff(els.tokens, {delays, uiScale: ui});
  await runToldTransfers(CITY_PAYOUT_STORY, `${geometry.tokens.length} token(s)`, {
    specs: geometry.tokens.map(specOf),
    origins: geometry.tokens.map((t) => t.at),
    source: {point: centre(tile)},
    arrival: 'auto',
    pace,
    fromBoard: true,
    // A live pick's answer plays under the transport's own gate (the commit is held): its tokens hold the FEED only.
    // A BLOCKING transfer hold retracted the task host mid-scene and mounted it again after the touchdown (a blink of
    // the plate it had stepped out of — the field-microbe probe, host 1 → 0 → 1).
    ...(cityPayoutState.inPrompt ? {inSurface: true} : {}),
    ...(destination !== undefined ? {destination} : {}),
    onArrive: () => {
      if (epoch === myEpoch) {
        onLanded();
      }
    },
  });
  cityPayoutState.wakes = [];
  cityPayoutState.tokens = [];
  return true;
}

// ── THE OWN SCENE ───────────────────────────────────────────────────────────

export type OwnCityPayoutOpts = {
  /** The SERVER's record of this placement's payout (claimed by the caller). */
  payout: CardAdjacencyPayoutModel,
  /** The placed hex. */
  tileRect: TileRect,
  /** The receiving card's committed model (its face; the count is frozen at `payout.before`). */
  cardModel: CardModel | undefined,
  uiScale: number,
  pace: number,
  alive: () => boolean,
  /** Release the satellite's data hold — called EXACTLY once (the card's landing home, or a degrade). */
  releaseCard: () => void,
  /** Release ONE reaction's stock hold (each at its own touchdown, or at a degrade). */
  releaseReaction: (spec: ResourceTransferSpec) => void,
  /**
   * The points each unit brings its card (`cityPayoutVpSteps`) and their release: the rail's VP cell keeps them
   * back and ticks on the touchdown that crosses a point; whatever is still held at a degrade / an abort is released.
   */
  vpSteps?: ReadonlyArray<number>,
  releaseVp?: (points: number) => void,
  /**
   * WHERE THE CARD RISES FROM when the player has just CHOSEN it (the live «on which card» pick the field raised —
   * TR53 iteration, case 3): the card's box in the standing plate. Absent → its satellite cell (the engine chose).
   * The card still goes HOME to its satellite cell either way.
   */
  riseFrom?: Rect,
  /** The frame the card stands over its rise origin, at full opacity (the host lets its own copy go under it). */
  onRise?: () => void,
  /** The scene's verdict, once (the caller's probe). */
  onEnd?: (outcome: CardReceiveOutcome) => void,
  /** It plays a live pick's answer under the transport's gate (see `cityPayoutState.inPrompt`). */
  inPrompt?: boolean,
};

/** The reactions of a record as stock specs (what the table paid, the server's measure). */
export function cityPayoutReactionSpecs(payout: CardAdjacencyPayoutModel): Array<ResourceTransferSpec> {
  const out: Array<ResourceTransferSpec> = [];
  for (const [resource, amount] of Object.entries(payout.reactions ?? {}) as Array<[keyof Units, number]>) {
    if (amount > 0) {
      out.push({channel: 'stock', resource, amount});
    }
  }
  return out;
}

/**
 * Play it. Never rejects; degrades honestly (every hold released, the numbers
 * tick, `degraded` raised) whenever something it must see is not there.
 */
export async function runCityPayoutBeat(opts: OwnCityPayoutOpts): Promise<void> {
  const myEpoch = ++epoch;
  // The receiving card's face is LITE (the thumb): decode it now — the breath and the measure come first, and a face
  // mounted on bytes still on the wire rises with a black art box (a door that knew the card earlier warmed it then).
  preloadPremiumCardArt([opts.payout.target], ['thumb']);
  const reactions = cityPayoutReactionSpecs(opts.payout);
  let cardReleased = false;
  const releaseCard = () => {
    if (!cardReleased) {
      cardReleased = true;
      opts.releaseCard();
    }
  };
  const pendingReactions = new Set(reactions);
  const releaseReaction = (spec: ResourceTransferSpec) => {
    if (pendingReactions.delete(spec)) {
      opts.releaseReaction(spec);
    }
  };
  // The points the units bring: released on the touchdown that crosses them, the rest at any way out.
  const vpSteps = [...(opts.vpSteps ?? [])];
  const releaseVpThrough = (landed: number) => {
    let points = 0;
    for (let k = 0; k < Math.min(landed, vpSteps.length); k++) {
      points += vpSteps[k];
      vpSteps[k] = 0;
    }
    if (points !== 0) {
      opts.releaseVp?.(points);
    }
  };
  const releaseAll = () => {
    releaseVpThrough(vpSteps.length);
    releaseCard();
    for (const spec of [...pendingReactions]) {
      releaseReaction(spec);
    }
  };
  owed = [releaseAll];
  let verdict: CardReceiveOutcome | undefined;
  let told = false;
  const tell = () => {
    if (!told) {
      told = true;
      opts.onEnd?.(verdict ?? 'aborted');
    }
  };
  const end = () => {
    if (epoch === myEpoch) {
      cityPayoutState.phase = 'idle';
      cityPayoutState.mode = undefined;
      cityPayoutState.wakes = [];
      cityPayoutState.tokens = [];
      cityPayoutState.card = undefined;
      cityPayoutState.seq = undefined;
      cityPayoutState.inPrompt = false;
      payOwed();
    }
    tell();
  };
  let flown = false;
  const degrade = () => {
    cityPayoutState.degraded = true;
    verdict = 'degraded';
    if (!flown) {
      // (Once its tokens fly each ends the story itself; a card that never rose has none in the air.)
      flightNotBegun(CITY_PAYOUT_STORY, 'not-measured', `${opts.payout.target}: the card did not rise to be paid`);
    }
    end();
  };
  cityPayoutState.degraded = false;
  cityPayoutState.landed = 0;
  cityPayoutState.seq = opts.payout.seq;
  cityPayoutState.resource = cardResourceKey(opts.payout.resource);
  if (typeof document === 'undefined') {
    end();
    return;
  }
  cityPayoutState.mode = 'own';
  cityPayoutState.inPrompt = opts.inPrompt === true;
  cityPayoutState.phase = 'waiting';
  await waitForTheScales(myEpoch);
  if (epoch !== myEpoch) {
    tell();
    return;
  }

  // THE ONE GRAMMAR (`cardReceive/cardReceiveDirector.ts`): RISE (present) · PAY · READ · RETURN — the director owns
  // the order and the read beat; the moves below are the board host's own (unchanged frames — A/B).
  let cardEl: HTMLElement | undefined;
  let fromX = 0;
  let fromY = 0;
  let fromScale = 1;
  let geometry: {wakes: Array<CityWake>, tokens: Array<CityTokenProxy>} | undefined;
  const live = () => epoch === myEpoch && opts.alive();
  verdict = await runCardReceive({
    host: 'board',
    card: opts.payout.target,
    readMs: CITY_PAYOUT_READ_MS,
    alive: live,
    // 1. RISE — mount the card invisible, measure its box, stand it by the field.
    present: async () => {
      cityPayoutState.phase = 'rising';
      await wait(motionMs(CITY_PAYOUT_BREATH_MS));
      if (!live()) {
        noteTransferTrail('city-payout:rise', {why: 'not-live'});
        return false;
      }
      const home = auxCellRect(opts.payout.resource, opts.payout.target);
      const senders = senderRects(opts.payout);
      if (home === undefined || senders === undefined) {
        noteTransferTrail('city-payout:rise', {why: 'no-home-or-senders', home: home !== undefined, senders: senders !== undefined});
        return false;
      }
      cityPayoutState.card = {name: opts.payout.target, model: opts.cardModel, before: opts.payout.before, plate: {x: 0, y: 0, w: 0, h: 0}};
      await nextTick();
      cardEl = stage?.els()?.card;
      if (epoch !== myEpoch || cardEl === undefined) {
        noteTransferTrail('city-payout:rise', {why: 'no-card-el', epoch: epoch === myEpoch});
        return false;
      }
      const box = cardEl.getBoundingClientRect();
      if (box.width < 4 || box.height < 4) {
        noteTransferTrail('city-payout:rise', {why: 'card-unmeasurable', w: box.width, h: box.height});
        return false;
      }
      const board = measure('.con-board') ?? measure('.board-cont') ?? {x: 0, y: 0, w: window.innerWidth, h: window.innerHeight};
      // The card's place on the field includes its reading under it («2 → 6») — neither may cover the tile or a payer.
      const read = cardEl.querySelector('[data-city-payout-read]')?.getBoundingClientRect();
      const height = read !== undefined && read.height > 0 ? Math.max(box.height, read.bottom - box.top) : box.height;
      const plate = cityPayoutPlate(opts.tileRect, senders, {w: box.width, h: height}, board, Math.round(14 * opts.uiScale));
      // The tokens are placed once the card's stand is known: a tile that pays its own card sends them out by the edge facing it.
      geometry = tokenGeometry(opts.payout, senders, opts.tileRect, opts.uiScale, centre(plate));
      cityPayoutState.card = {...cityPayoutState.card, plate};
      await nextTick(); // the plate's own left/top are in the DOM
      if (epoch !== myEpoch) {
        return false;
      }
      fromScale = Math.max(0.12, Math.min(home.w / plate.w, home.h / plate.h));
      fromX = centre(home).x - centre(plate).x;
      fromY = centre(home).y - centre(plate).y;
      // WHERE IT COMES FROM: its satellite cell (the engine chose), or — the player CHOSE it on a plate — that card's
      // own box in the plate: the card the player picked is the card that travels, never a copy out of nowhere.
      const origin = opts.riseFrom;
      const riseScale = origin === undefined ? fromScale : Math.max(0.12, origin.w / plate.w);
      const riseX = origin === undefined ? fromX : origin.x + origin.w / 2 - centre(plate).x;
      const riseY = origin === undefined ? fromY : origin.y + origin.h / 2 - centre(plate).y;
      // The card COMES OUT of its place: its first painted frame is the origin's own box, at full opacity — the
      // source is seen before anything moves; only then does it grow (or settle) toward the field.
      gsap.set(cardEl, {x: riseX, y: riseY, scale: riseScale, autoAlpha: 1, transformOrigin: '50% 50%'});
      opts.onRise?.();
      await tweenTo(cardEl, {x: 0, y: 0, scale: 1, duration: motionMs(CITY_PAYOUT_RISE_MS) / 1000, ease: 'power2.inOut'});
      return live();
    },
    // 2. PAY — every token born at its own city, landing in the capsule; each touchdown is its own tick.
    pay: async () => {
      if (geometry === undefined) {
        return false;
      }
      flown = true;
      cityPayoutState.phase = 'paying';
      // «СРАБАТЫВАНИЕ КАРТЫ» (CN, the board's family): the tokens are BORN on the HOLDER's printed icon of the resource
      // — the card that pays, standing on its plate — while the paying cities answer with their wakes (the cause,
      // marked); a face that prints no such icon keeps the city's edge as the birth place.
      if (cardEl !== undefined) {
        const spec: ResourceTransferSpec = {channel: 'card-resource', resource: cardResourceKey(opts.payout.resource), amount: 1, targetCard: opts.payout.target};
        const ends = resolveEffectIconEnds(cardEl, undefined, geometry.tokens.map(() => spec));
        geometry = {
          wakes: geometry.wakes,
          tokens: geometry.tokens.map((t, i) => {
            const end = ends[i];
            if (end === undefined) {
              return t;
            }
            const r = end.el.getBoundingClientRect();
            return r.width < 2 ? t : {...t, at: {x: r.left + r.width * end.fx, y: r.top + r.height * end.fy}};
          }),
        };
      }
      const tickGap = motionMs(CITY_PAYOUT_TICK_GAP_MS);
      let lastTick = -Infinity;
      let ticks: Promise<unknown> = Promise.resolve();
      const tick = () => {
        if (epoch === myEpoch) {
          cityPayoutState.landed = Math.min(opts.payout.amount, cityPayoutState.landed + 1);
          releaseVpThrough(cityPayoutState.landed);
        }
      };
      const paid = await payTokens(geometry, opts.tileRect, opts.uiScale, opts.pace,
        () => ({channel: 'card-resource', resource: cardResourceKey(opts.payout.resource), amount: 1, targetCard: opts.payout.target}),
        undefined,
        () => {
          const now = performance.now();
          lastTick = cityPayoutTickAt(now, lastTick, tickGap);
          if (lastTick <= now) {
            tick();
          } else {
            ticks = Promise.all([ticks, wait(lastTick - now).then(tick)]);
          }
        },
        myEpoch);
      await ticks;
      if (!paid) {
        return false;
      }
      cityPayoutState.landed = opts.payout.amount;
      releaseVpThrough(opts.payout.amount);
      // 3. READ — «before → after» stands (the director's beat).
      cityPayoutState.phase = 'reading';
      return true;
    },
    // 4. RETURN — the card goes home, and the satellite's counter ticks on its landing.
    ret: async () => {
      if (cardEl === undefined) {
        return;
      }
      cityPayoutState.phase = 'returning';
      // …and it goes back INTO it: it lands on the cell's box, and only there leaves the screen.
      await tweenTo(cardEl, {x: fromX, y: fromY, scale: fromScale, duration: motionMs(CITY_PAYOUT_RETURN_MS) / 1000, ease: 'power2.in'});
      gsap.set(cardEl, {autoAlpha: 0});
      releaseCard();
    },
  });
  if (epoch !== myEpoch) {
    tell();
    return;
  }
  if (verdict !== 'done' && verdict !== 'reduced') {
    noteTransferTrail('city-payout:verdict', {target: opts.payout.target, seq: opts.payout.seq, verdict});
  }
  if (verdict === 'reduced') {
    end(); // reduced motion: nothing flew by design — every hold released, the numbers tick (never a degrade)
    return;
  }
  if (verdict !== 'done') {
    degrade();
    return;
  }
  cityPayoutState.card = undefined;

  // 5. What the TABLE answered — from the cell the card went home to, to the rail.
  const home = auxCellRect(opts.payout.resource, opts.payout.target);
  if (reactions.length > 0 && home !== undefined) {
    cityPayoutState.phase = 'answering';
    await runToldTransfers(CITY_PAYOUT_ANSWER_STORY, `${opts.payout.target}: ${reactions.map(railRowKey).join(', ')}`, {
      specs: reactions,
      source: {point: centre(home)},
      arrival: 'auto',
      onArrive: (spec) => releaseReaction(spec),
    });
  }
  end();
}

// ── THE REMOTE SCENE ────────────────────────────────────────────────────────

export type RemoteCityPayoutOpts = {
  payout: CardAdjacencyPayoutModel,
  tileRect: TileRect,
  uiScale: number,
  /** Whose chip the tokens land on: ANOTHER seat's (its chip in the status strip — `seatChipEnd`, an object end, no
   *  chip on screen → no flight), or `undefined` for the viewer's own satellite cell (a parked pin landing on the
   *  remote stage). */
  seat: Color | undefined,
  /** The viewer's own holds, when the payout is theirs (released per token / at a degrade). */
  release?: () => void,
};

export async function runRemoteCityPayoutBeat(opts: RemoteCityPayoutOpts): Promise<void> {
  const myEpoch = ++epoch;
  let released = false;
  const release = () => {
    if (!released) {
      released = true;
      opts.release?.();
    }
  };
  owed = [release];
  const end = () => {
    if (epoch === myEpoch) {
      cityPayoutState.phase = 'idle';
      cityPayoutState.mode = undefined;
      cityPayoutState.wakes = [];
      cityPayoutState.tokens = [];
      cityPayoutState.seq = undefined;
      payOwed();
    }
  };
  cityPayoutState.degraded = false;
  cityPayoutState.seq = opts.payout.seq;
  cityPayoutState.resource = cardResourceKey(opts.payout.resource);
  if (typeof document === 'undefined') {
    end();
    return;
  }
  cityPayoutState.mode = 'remote';
  cityPayoutState.phase = 'waiting';
  await waitForTheScales(myEpoch);
  if (epoch !== myEpoch) {
    return;
  }
  cityPayoutState.phase = 'paying';
  await wait(motionMs(CITY_PAYOUT_BREATH_MS));
  const senders = epoch === myEpoch ? senderRects(opts.payout) : undefined;
  // Where the units are going: the seat's chip, or — the viewer's own payout — their satellite cell. Another seat with
  // no chip on screen is NO destination (T06): the scene degrades, never a token into the air under a missing chip.
  const destination = opts.seat === undefined ? undefined : seatChipEnd(opts.seat);
  if (opts.seat !== undefined && destination === undefined) {
    cityPayoutState.degraded = true;
    end();
    return;
  }
  const home = destination === undefined ? auxCellRect(opts.payout.resource, opts.payout.target) : undefined;
  const toward = (destination === undefined ? undefined : transferEndPointNow(destination)) ?? (home !== undefined ? centre(home) : undefined);
  const geometry = senders !== undefined ? tokenGeometry(opts.payout, senders, opts.tileRect, opts.uiScale, toward) : undefined;
  if (geometry === undefined) {
    if (epoch === myEpoch) {
      cityPayoutState.degraded = true;
    }
    end();
    return;
  }
  const resource = cardResourceKey(opts.payout.resource);
  const seat = opts.seat;
  // ANOTHER SEAT's units land on its chip's INTAKE (the owner's M1): the plaque opens before the tokens are born, each
  // token lands on its number and ticks it; with no plaque painted they land on the chip itself.
  if (seat !== undefined) {
    await openSeatIntake(seat, geometry.tokens.map(() => ({resource, amount: 1})));
  }
  const paid = await payTokens(geometry, opts.tileRect, opts.uiScale, 1,
    () => ({channel: 'card-resource', resource, amount: 1}),
    seat === undefined ? destination : (seatIntakeEnd(seat, resource) ?? destination),
    () => {
      if (seat !== undefined) {
        acceptSeatIntake(seat, {resource, amount: 1});
      }
    },
    myEpoch);
  if (!paid && epoch === myEpoch) {
    cityPayoutState.degraded = true;
  }
  end();
}

/**
 * SEVERAL CARDS PAID BY ONE TILE play IN TURN, in the engine's order — one
 * stage, one record at a time (the own card rising and going home, then the
 * next). An abort stops the sequence, and what the records not played yet owe
 * is released at once (`release`) — a hold never strands.
 *
 * A RECORD WHOSE SCENE THROWS ENDS ITSELF, NEVER THE SEQUENCE: the throw is
 * said once (`[flow] city-payout — …`, a defect), what that record still owes
 * is released (`release` pays only what its scene had not let go), and the
 * records behind it play as they would have. A throw used to leave the loop:
 * every record behind it never played and never released, their holds
 * frozen on the rail over the committed truth.
 */
export async function runCityPayoutSequence(steps: ReadonlyArray<{play: () => Promise<void>, release: () => void}>): Promise<void> {
  const before = aborts;
  for (let i = 0; i < steps.length; i++) {
    if (aborts !== before) {
      steps.slice(i).forEach((step) => step.release());
      return;
    }
    try {
      await steps[i].play();
    } catch (error) {
      flowAnomaly(flowClock().now(), 'city-payout', `the scene of record ${i + 1} of ${steps.length} threw — what it owed is released, the records behind it play`, error);
      steps[i].release();
    }
  }
}

/** How many times the scene was aborted — a sequence of records reads it to stop with the scene (and pay the rest). */
let aborts = 0;
export function cityPayoutAbortCount(): number {
  return aborts;
}

/** Abort / unmount: stop every tween, pay every owed release, drop the stage (idempotent). */
export function abortCityPayoutBeat(): void {
  epoch++;
  aborts++;
  const els = stage?.els();
  if (els !== undefined) {
    killOceanTweens([...els.wakes, ...els.tokens]);
    if (els.card !== undefined) {
      gsap.killTweensOf(els.card);
    }
  }
  cityPayoutState.phase = 'idle';
  cityPayoutState.mode = undefined;
  cityPayoutState.wakes = [];
  cityPayoutState.tokens = [];
  cityPayoutState.card = undefined;
  cityPayoutState.seq = undefined;
  cityPayoutState.inPrompt = false;
  payOwed();
}
