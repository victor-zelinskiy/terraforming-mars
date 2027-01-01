/*
 * CONSOLE TILE PLACEMENT — the animation TRANSACTION behind the premium
 * "the tile physically lands on Mars and the field pays its printed
 * bonuses" hero scene (console-native only).
 *
 * The gate follows the established played-hero / patent-sale contract:
 *
 *   SelectSpace ARMS the transaction at the space submit (armTilePlacement
 *   — console-gated, BEFORE the POST; nothing visual happens yet — this
 *   covers EVERY console placement source: a card's follow-up placement, a
 *   standard project, a card action, WGT's ocean, convert-plants — they all
 *   funnel through the ONE headless SelectSpace). WaitingFor DETECTS it
 *   once per response (detectTilePlacement — consumes the arm and VERIFIES
 *   the server actually put a tile on the armed space: a refused placement
 *   / a hazard / a covered-tile case unwinds with zero trace), CAPTURES the
 *   cell's live geometry + printed bonus icons while the cell is still
 *   uncovered, HOLDS the commit through the flight (await runTilePlacement
 *   — supply lift-off → the low carried arc → touchdown → settle → the REAL
 *   tile paints silently under the proxy), SEEDS the panel reward hold for
 *   the printed stock bonuses, then COMMITS (payment / TR / everything else
 *   fires normally — the bonuses stay held), and finally endTilePlacement()
 *   plays the post-commit REWARD BEATS, in sequence:
 *     1. PRINTED bonuses — the cell's own icons rise through the placed tile,
 *        materialize into physical resource chips (the shared Resource
 *        Transfer Framework, per-icon origins) and pay out; each touchdown
 *        releases its metric, firing that delta chip at the contact.
 *     2. OCEAN ADJACENCY — every neighbouring ocean the SERVER says paid
 *        (`thisPlayer.lastOceanBonus`) wakes at the shore it shares with the
 *        new tile and condenses ONE M€ coin, which rides the SAME framework
 *        onto the M€ row. Its delta chip is AGGREGATED (one release at the
 *        last coin's touchdown), because the per-ocean story is told by the
 *        coins, not by three identical «+2 M€» chips.
 *   abortTilePlacement() is wired into every error path and a safety timer.
 *
 *   REMOVE-AND-REPLACE (Kaguya Tech on Mars, Lunar Mine Urbanization on the
 *   Moon — "remove 1 of yours and place this there, gain placement bonuses as
 *   usual") prefixes ONE beat to that sequence and changes nothing else: the
 *   arm carries the prompt's own `hiddenTiles` declaration, `verifyPlacement`
 *   is thereby licensed to read the tile→tile diff as a placement, and the
 *   scene opens with the REMOVAL — the doomed tile's proxy takes it over, the
 *   cell blanks to a bare hex with its printed bonus surfacing, the tile rises
 *   away carrying its owner cube, one breath, and then the ordinary flight
 *   brings the replacement in. Unlike an ocean COVER the cell was EMPTIED, so
 *   the printed bonuses are granted and paid out as for any bare hex — they
 *   are just captured a frame later, because they do not exist until the
 *   removal uncovers them. Contract: docs/claude/console/tile-replacement.md.
 *
 *   A CITY TIER (Turmoil Redux — Skyscrapers: "a city tile placed on top of
 *   your existing city") is the THIRD legal case of the same arm, declared
 *   the same way: the prompt's `placementType: 'city-tier'` licenses
 *   `verifyPlacement` to read a same-tile diff whose STACK grew by one as a
 *   landing (`stacks`). The scene is a different landing, not a prefix: the
 *   tier swings over the site with its horizontal speed dying out, HANGS
 *   while the base takes the load (the real cell reacts through
 *   `cityStackScene` — contour tight, the standing tile settling, the counter
 *   appearing at «×1»), comes STRAIGHT DOWN like a block on a crane, and
 *   CONTACTS: the real tile paints AND the counter ticks «×2» in that frame,
 *   a dust ring bursts from under the tier, the cell jolts once, the seam
 *   under the new tier shows as the dust settles, and the owner cube drops
 *   onto the new top. The cell PAYS NOTHING again (no printed bonus, no
 *   adjacency — the server's own reading), so there is no reward beat and
 *   nothing is captured or held: the dossier said so before the press, the
 *   sitting's receipt says so after. Reduced motion / an unmeasurable board:
 *   the paint with its tick, one short beat.
 *
 *   A MOVE (Turmoil Redux — TR14 Re-settlement: "remove your city tile on
 *   Mars and place it on an adjacent space") is the FOURTH legal case of the
 *   same arm, declared the same way: the pick names the city that travels
 *   (`movedFrom`), which licenses `verifyPlacement` to read exactly that PAIR
 *   of diffs — the city left A, a city of the same owner stands on B — as ONE
 *   relocation. The scene is neither a landing nor a departure: ONE proxy is
 *   born 1:1 over the real tile on A (the real cell becoming, in that same
 *   synchronous turn, what the server left there — a bare hex with its printed
 *   bonus, or the same stack one tier lower), LIFTS straight up, is CARRIED
 *   across the shared edge on one low arc — level and material the whole way,
 *   its owner cube riding on it — and is LOWERED onto B with the landing's own
 *   contact. A settles once when the tile has cleared it; B pays exactly what a
 *   landing pays, through the very same reward beats (the server placed a city
 *   there — `addTile`). Nothing arrives «from the table», nothing tilts or
 *   dissolves, no cube is thrown: it never left its tile. A stack source is
 *   «the crane, reversed» (`cityStackScene` `released` / `unloading`).
 *   Reduced motion / an unmeasurable board: both cells at their final poses,
 *   one short beat. Contract: docs/claude/console/tile-replacement.md § THE
 *   FOURTH CASE.
 *
 *   A TILE BOUGHT WITH A RESOURCE OFF THE RAIL (PL-306 — the conversion of
 *   plants into a greenery: the standard action, the FINAL GREENERY) prefixes
 *   ONE beat and changes the landing: the arm carries the price the shell
 *   declared (`price` — the dossier's own exchange, `8 [plants] → 1
 *   [greenery]`), detect checks it against the two views (the row moved by
 *   exactly the price plus what this placement is known to pay back onto it —
 *   `placementPriceVerdict`; anything else is not flown and names itself),
 *   and the scene opens with the PRICE: the «−8» token is born on the plants
 *   row's ink, leaves SIDEWAYS (PL-104) and is drawn QUICKLY into the cell
 *   (PL-140 — a price into the result it buys), the row ticking on the
 *   DEPARTURE through a departure hold (the view is not applied yet; the
 *   commit's block releases it with no transition). Then the greenery GROWS
 *   OUT OF THE CELL (`playTileSprout`) instead of flying in from the table —
 *   nothing was carried: the plants became the forest. Reduced motion: no
 *   token, the row ticks with the commit, the ordinary paint.
 *
 * Ownership map:
 *   - phases / geometry / bonus extraction → tilePlacementModel (pure);
 *   - GSAP work on the stage              → tilePlacementDirector;
 *   - the fixed proxy stage               → ConsoleTilePlacementLayer.vue;
 *   - the silent under-proxy tile paint   → applySpacePreview (model), the
 *     targeted twin of the shared applyTilePlacementPreview — the generic
 *     placement animation stays UNARMED, so desktop's own entrance is
 *     byte-identical and console never double-animates.
 *
 * DESKTOP SAFETY: `armTilePlacement` is only ever called when
 * `consoleModeState.enabled` (the SelectSpace hook is gated), so on desktop
 * `tilePlacementState.active` is false and `detectTilePlacement` returns
 * undefined → the WaitingFor hold never engages.
 */

import {afterAnswer} from '@/client/console/session/pressState';
import {reactive, nextTick} from 'vue';
import {Color} from '@/common/Color';
import {SpaceId} from '@/common/Types';
import {TileType} from '@/common/TileType';
import {SpaceModel} from '@/common/models/SpaceModel';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {
  holdCubeForHeroPlacement, dropCubeForHeroPlacement, restCubeForHeroPlacement,
} from '@/client/components/board/cubeDropState';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {FlowScope, settled} from '@/client/console/kernel/flowScope';
import {createFlowRun} from '@/client/console/session/flowRun';
import {conUiScale} from '@/client/console/consoleLayoutProfile';
import {OceanAdjacencyBonusModel} from '@/common/models/OceanAdjacencyBonusModel';
import {TilePlacementRecordModel} from '@/common/models/TilePlacementRecordModel';
import {
  TilePlacementPhase, PlacementBonus, TileRect,
  paidPrintedBonuses, placementBonuses, printedBonusRepeats, verifyPlacement, findSpace, applySpacePreview, applyVacatePreview,
  MOVE_LIFT_MS, MOVE_CARRY_MS, MOVE_LAND_MS, moveSceneMs, moveSourceRect,
  TILE_FLIGHT_MS, TILE_SETTLE_MS, TILE_REDUCED_MS, TILE_ARM_SAFETY_MS,
  PlacementPrice, StockReading, placementPriceVerdict, SPROUT_PROFILE, TILE_SPROUT_MS, SPROUT_BONUS_LIFT_T,
  TILE_DEPART_MS, TILE_DEPART_SCALE, TILE_DEPART_TILT_DEG, TILE_DEPART_FADE_T,
  TILE_DEPART_REVEAL_T, TILE_DEPART_BREATH_MS, departureLiftPx, departingCubePose, DepartingCubePose,
  BONUS_PRELIFT_START_T, BONUS_RISE_MS, BONUS_HOVER_PX, BONUS_HANDOFF_BREATH_MS, REWARD_WAVE_STAGGER_MS,
  OCEAN_BEAT_BREATH_MS, OCEAN_COIN_LIFT_PX, OCEAN_COIN_T, OCEAN_PULSE_T, OCEAN_PULSE_DRIFT,
  OCEAN_PULSE_MS, OCEAN_SPLASH_MS,
  oceanEdgePoint, oceanShoreDirection,
  PlacementLawWave, lawWaveFor, LAW_WAVE_BREATH_MS,
  TIER_APPROACH_MS, TIER_HOVER_MS, TIER_DESCENT_MS, TIER_CONTACT_MS, TIER_DUST_MS, TIER_SETTLE_MS,
  stackLandingRect, tierHoverPoint, coverDescentPlan, tileContactKind,
} from '@/client/console/tilePlacement/tilePlacementModel';
import {beginStackLoad, stackContact, clearStackScene, stackRelease, clearStackRelease, stackDried} from '@/client/console/tilePlacement/cityStackScene';
import {markCellLanded, markCellVacated} from '@/client/console/tilePlacement/remoteRevealHold';
import {claimTileMove, tileMoveRecordFor} from '@/client/console/tilePlacement/tileMoveRecords';
import {TileMoveRecordModel} from '@/common/boards/TileMove';
import {PROBE_TICK_FALLBACK_MS} from '@/client/console/probeTick';
import {
  setPlacementHiddenTiles, clearPlacementHiddenTiles,
} from '@/client/components/board/placementRenderState';
import {
  abortGroveBeat, abortOceanBeat, oceanBonusFor, groveNotShown, runGreeneryAdjacencyBeat, runOceanAdjacencyBeat,
} from '@/client/console/tilePlacement/adjacencyPayoutBeat';
import {
  AresAdjacencyFlight, ARES_WAVE_LEAD_MS,
  claimAresGrant, latestAresGrantFor, viewerAresAdjacencyFlights,
} from '@/client/console/tilePlacement/aresAdjacencyFlights';
import {AresAdjacencyGrantModel} from '@/common/models/AresAdjacencyGrantModel';
import {GreeneryAdjacencyBonusModel} from '@/common/models/GreeneryAdjacencyBonusModel';
import {PlacementLawPayoutModel} from '@/common/models/PlacementLawPayoutModel';
import {CardAdjacencyPayoutModel} from '@/common/models/CardAdjacencyPayoutModel';
import {CardModel} from '@/common/models/CardModel';
import {claimCityPayout, cityPayoutVpSteps, cityPayoutsFor} from '@/client/console/tilePlacement/cityDataPayoutModel';
import {
  abortCityPayoutBeat, cityPayoutReactionSpecs, cityPayoutState, runCityPayoutBeat, runCityPayoutSequence, runRemoteCityPayoutBeat,
} from '@/client/console/tilePlacement/cityDataPayoutBeat';
import {
  TileStageEls, placeTileProxy, playTileFlight, disposeTileProxy,
  placeBonusProxies, playBonusPreLift, playBonusHandoff, killTileTweens,
  playAresSourcePulses, playCoverSplash,
  placeDepartProxy, playTileDeparture,
  playTierApproach, playTierDescent, playStackDust,
  placeMoveProxy, playTileMove, removeMoveProxy, placeStayingCover, hideStayingCover,
  playTileSprout,
} from '@/client/console/tilePlacement/tilePlacementDirector';
import {
  abortResourceTransfers, beginPanelRewardHold, declareHeldAnswers, releasePanelRewardHold, clearPanelRewardHold,
  beginPanelVpHold, releasePanelVpHold,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {accumulatedVp} from '@/client/components/additionalResources/additionalResources';
import {claimVpShares, dropVpClaim, flyVpShares, holdsVpShares, isBoardVpShare, noteVpHeldElsewhere, releaseVpShares} from '@/client/console/scoreCell/vpShareLedger';

/**
 * The score cell's ledger owner of the viewer's OWN landing (TR55): what the tile changed in the score — a city's
 * adjacency, a greenery's own point (outside the Redux revision), a card whose points read the board (Capital, a
 * penalty per city) — is born on the landed tile once the cell's own payouts have spoken. A card's own play outranks it.
 */
export const TILE_VP_OWNER = 'tile';
const TILE_VP_RANK = 1;
import {
  ResourceTransferSpec, TransferEnd, TransferPoint, cardResourceKey, transferWaveDelayMs, TRANSFER_CONCURRENT_PACE,
  RATING_RAIL_KEY, TOUCHDOWN_TICK_GAP_MS, isStandardResource, railRowKey,
} from '@/client/console/resourceTransfer/resourceTransferModel';
import {cardReactionAnswerFlight} from '@/client/console/cardReaction/cardReactionDirector';
import {ReactorOrigin} from '@/client/console/tilePlacement/adjacencyPayoutBeat';
import {boardGeometryStable, boardSpaceEpoch, waitBoardGeometryStable} from '@/client/console/boardSpaceGeometry';
import {TileMoveRewardModel} from '@/common/models/TileMoveRewardModel';
import {isBoardCardBonusActive} from '@/client/console/boardCardBonus/consoleBoardCardBonus';
import {snapPlanetFocusSettled} from '@/client/console/planetFocus';
import {sessionState} from '@/client/console/session/consoleSession';
import {onPressUnlanded} from '@/client/console/transport/pressUnwind';
import {owedAnswer} from '@/client/console/session/owedAnswer';
import {whenPainted} from '@/client/console/session/sessionWaits';
import {declareStory} from '@/client/console/story/storyBook';
import type {RowMoves} from '@/client/console/resourceTransfer/otherTellers';
import {flightNotBegun, runToldTransfers} from '@/client/console/resourceTransfer/toldTransfers';

/** What of this module is promised as a flight of tokens (FREEZE ZERO, stage 8): not flown, it is said — by whose it was. */
const TILE_MOVE_RATING_STORY = declareStory('token:tile-move-rating', {
  says: 'a moved tile pays its rating: the token leaves the landed tile for the score cell',
  witness: 'touchdown',
  measured: true,
});
const TILE_BONUS_STORY = declareStory('token:tile-bonus', {
  says: 'the cell pays its tile: the printed bonuses fly to the rail',
  witness: 'touchdown',
  measured: true,
});
const TILE_ADJACENCY_STORY = declareStory('token:tile-adjacency', {
  says: 'the tiles beside the landing pay (or are paid): tokens leave them for the rail',
  witness: 'touchdown',
  measured: true,
});

/** THE TILE'S PRICE (PL-306): told by its DOOR only (FREEZE ZERO stage 8, slice 3) — a price the rows did not keep is said untold. */
const TILE_PRICE_STORY = declareStory('token:tile-price', {
  says: 'a tile bought with the player\'s own resources: the price leaves its row as a token and is drawn into the very cell',
  witness: 'touchdown',
  measured: true,
});

export type BonusProxy = {
  id: number,
  /** The board sprite suffix (`board-space-bonus--<icon>`). */
  icon: string,
  /** The printed icon's LIVE rect, captured while the cell was uncovered. */
  rect: TileRect,
};

/**
 * ONE paying Ares neighbour, ready to be staged: where the tile's wake
 * pulses, where its chip is born, and which way the shared edge faces. The
 * same shoreline geometry as the ocean beat — a different answer (warm
 * infrastructure, not water), the same physical language.
 */
export type AresSourceWake = {
  id: number,
  /** The chip's birth point — just inside the paying tile, lifted. */
  at: TransferPoint,
  /** The wake pulse's centre — nearer the shared edge. */
  pulseAt: TransferPoint,
  /** The pulse's box size (proportional to the source hex, never fixed px). */
  pulseSize: number,
  /** Unit vector source tile → placed tile (the light drifts along it). */
  shore: TransferPoint,
  /** How far back into the source tile the pulse's light starts, in px. */
  drift: number,
};

export const tilePlacementState = reactive({
  /** TRUE from arm until finish/abort — the transaction lock. */
  active: false,
  phase: 'idle' as TilePlacementPhase,
  nonce: 0,
  spaceId: '' as string,
  /** Set at detect (server-proven) — drives the proxy's tile art. */
  tileType: undefined as TileType | undefined,
  /** The plain ocean the placed tile landed ON (Ares ocean covers): the
   *  cell keeps painting the water through the flight (the commit is held
   *  anyway) and the touchdown answers with the landing splash. */
  coveredTile: undefined as TileType | undefined,
  /** REMOVE-AND-REPLACE (Kaguya Tech / Lunar Mine Urbanization): the tile the
   *  server took OFF the armed cell before placing on it. Set at detect —
   *  drives the departure proxy's art and, by its presence, the whole opening
   *  beat. Undefined for every ordinary landing. */
  departingTile: undefined as TileType | undefined,
  /** The owner marker standing on that doomed tile — it leaves ON it, so the
   *  proxy carries a twin posed for the live hex. */
  departingCube: undefined as DepartingCubePose | undefined,
  /** TWO PIECES (TR44): the piece that STAYS while the piece under it leaves — the city over the water a move takes.
   *  Set at arm, it mounts the cover the director poses over the departing water (`placeStayingCover`). */
  stayingCover: undefined as {tileType: TileType, cube: DepartingCubePose | undefined} | undefined,
  /** A CITY TIER (Skyscrapers): the stack's height before and after — set at
   *  detect (server-proven), it selects the crane descent over the ordinary
   *  landing and is what the counter ticks between. Undefined otherwise. */
  stack: undefined as {from: number, to: number} | undefined,
  /** A MOVE (TR14 Re-settlement): the cell the city LEFT and — when that cell
   *  was a stack — its height before and after. Set at detect (server-proven);
   *  it selects the relocation over the ordinary landing, and its presence is
   *  what the board section reads to let the pick's vector be eaten behind
   *  the tile. Undefined otherwise. */
  move: undefined as {from: SpaceId, stack?: {from: number, to: number}, stays?: {tileType: TileType, color: Color | undefined}} | undefined,
  /** The move could NOT be played as one carried object (no measurable hex, no
   *  stage): both cells went straight to their final poses. A probe's witness
   *  (`data-tile-move-degraded`) — reduced motion is not a degrade. */
  moveDegraded: false,
  aresExtension: false,
  /** The printed stock-bonus icons that rise + pay out after the commit. */
  bonusProxies: [] as Array<BonusProxy>,
  /** The paying Ares neighbours, staged for the adjacency beat. */
  aresSources: [] as Array<AresSourceWake>,
  /** THE LAW'S WAVE is playing: the enacted resolution's own payout of this
   *  same cell (a probe's witness that the two waves went IN TURN). */
  lawWave: false,
  /** THE PRICE BEAT's own account (PL-306): '' (none) · `flying` · `flown` · `reduced` · `mismatch: …` · `degraded: …`.
   *  A probe's witness (`data-tile-price` on the layer) — every end names itself, never a silent skip. */
  price: '' as string,
  /** THE CONTACT (the tile language, W1): the flying / growing tile has TOUCHED its cell — the frame the landing marker
   *  lets go of the place (it held the place while the tile was in the air; past the contact the tile holds it). */
  touched: false,
  reducedMotion: false,
});

/** One-shot claim per response (mirrors the sibling transactions). */
let claimed = false;
/**
 * THE PLACEMENT'S RUN (architecture v2 — PLAN §10 · C4): `scene:tile-placement#n` in the session, from the arm (the
 * confirm, before the POST) to the placement's end — landed and paid out, refused, aborted. It OWNS the arm's safety,
 * the scene's safety and every still beat of the landing and of its reward waves (`placementRun.after` / `.sleep`):
 * they are taken back when the placement ends, on every path; a newer arm ends the older run first — a safety of the
 * placement that is over can never abort the next one; and when the game screen leaves under it the placement is
 * aborted (`orphaned`). The HOLD stays derived from the transaction's state.
 */
const placementRun = createFlowRun('tile-placement', {
  // THE FLAG IS THE RUN'S LIFE (`flowRun.ts`) — written nowhere else: it falls with the run, on every path.
  flag: (up) => {
    tilePlacementState.active = up;
  },
  orphaned: () => abortTilePlacement(),
});
let cancelArmSafety: () => void = () => {};
let cancelSceneSafety: () => void = () => {};
/** Resolves the WaitingFor commit gate (abort must always free it). */
const runResolve = owedAnswer('tile-placement:gate', {orphaned: () => []});
/** The printed bonuses the reward beat carries (captured at detect). */
let pendingBonuses: ReadonlyArray<PlacementBonus> = [];
/** How many times the cell's printed icons paid (`printedBonusRepeats` — TR79's doubled first city); 1 otherwise. */
let pendingBonusRepeats = 1;
/** The SERVER's ocean-adjacency breakdown for THIS placement (captured at
 *  detect, matched on the armed space) — the ocean beat's manifest. */
let pendingOceanBonus: OceanAdjacencyBonusModel | undefined;
/** The SERVER's LAW PAYOUT for THIS placement — what the enacted resolution
 *  paid over and above the engine's own bonuses (captured at detect, matched
 *  on the armed space): the law wave's manifest. */
let pendingLawWave: PlacementLawWave | undefined;
/**
 * What the MOVE ITSELF paid beyond the cell (Turmoil Redux TR39 Canyon Carving:
 * the ocean's +1 TR, and the table's MEASURED answer to it — the Greens' M€),
 * the SERVER's record (`thisPlayer.lastTileMoveReward`, matched on the armed
 * pair at detect). The landing's LAST beats, after everything the cell paid:
 * the engine grants the cell, the water, the neighbours and the law inside
 * `addTile`, and the rating after it — so the token flies after them, and the
 * answer ticks one beat after its touchdown, never before its cause (PL-002).
 */
type PendingMoveReward = {rating: ResourceTransferSpec | undefined, reactions: ReadonlyArray<ResourceTransferSpec>};
let pendingMoveReward: PendingMoveReward | undefined;

/** The move's own reward, accepted only when the server's record names the PAIR we armed — never a stale one. */
function moveRewardFor(reward: TileMoveRewardModel | undefined, from: string, spaceId: string): PendingMoveReward | undefined {
  if (reward === undefined || reward.spaceId !== spaceId || reward.from !== from) {
    return undefined;
  }
  const rating: ResourceTransferSpec | undefined = reward.rating > 0 ?
    {channel: 'stock', resource: RATING_RAIL_KEY, amount: reward.rating} : undefined;
  const reactions: Array<ResourceTransferSpec> = reward.reactions
    .filter((r) => r.amount > 0 && isStandardResource(r.resource))
    .map((r) => ({channel: 'stock', resource: r.resource, amount: r.amount}));
  return rating === undefined && reactions.length === 0 ? undefined : {rating, reactions};
}
/**
 * The SERVER's «A TILE PAYS A CARD» records of THIS placement (`cards/tilePayout.ts`
 * — TR21 Arboretum's neighbouring cities, TR30 Red Museum / Pets / Martian Census
 * answering the tile itself), claimed at detect, in the engine's order: the
 * viewer's OWN records rise their card (`cardModel` — its face), another seat's
 * fly to that seat's chip. The «tile pays» scene's script.
 */
type PendingCityPayout = {payout: CardAdjacencyPayoutModel, own: boolean, cardModel: CardModel | undefined, vpSteps: ReadonlyArray<number>};
let pendingCityPayouts: ReadonlyArray<PendingCityPayout> = [];
/** The price the ARM declared (PL-306) — checked at detect, then flown as the scene's opening beat. */
let armedPrice: PlacementPrice | undefined;
/** The price the ANSWER confirmed — the opening beat's manifest (undefined: no price beat). */
let pendingPrice: PlacementPrice | undefined;
/** The departure holds the price beat seeded (gain-shaped, against the not-yet-applied view) — released by the
 *  commit's block (`seedTilePlacementRewardHold`), or let go with every hold by an abort. */
const priceDepartures: Array<ResourceTransferSpec> = [];

/** The satellite's hold of a card payout (the receiving card's home cell ticks when the card comes back). */
function cityPayoutHoldSpec(payout: CardAdjacencyPayoutModel): ResourceTransferSpec {
  return {channel: 'card-resource', resource: cardResourceKey(payout.resource), amount: payout.amount};
}

/** Every hold the viewer's OWN records of a placement seed: each card's satellite cell and what the table answered. */
function ownCityPayoutHolds(list: ReadonlyArray<PendingCityPayout>): Array<ResourceTransferSpec> {
  return list.filter((p) => p.own).flatMap((p) => [cityPayoutHoldSpec(p.payout), ...cityPayoutReactionSpecs(p.payout)]);
}

/** The points the viewer's OWN records bring their cards — the rail's VP cell keeps them back until their touchdowns. */
function ownCityPayoutVp(list: ReadonlyArray<PendingCityPayout>): number {
  return list.filter((p) => p.own).reduce((sum, p) => sum + p.vpSteps.reduce((a, b) => a + b, 0), 0);
}
/** The SERVER's Ares adjacency manifest for THIS placement, reduced to the
 *  viewer's own flights (captured + claimed at detect) — the ares beat. */
let pendingAresFlights: ReadonlyArray<AresAdjacencyFlight> = [];
/** The armed hex's live rect (captured at detect — post pan/zoom truth). */
let hexRect: TileRect | undefined;
/** The board's coordinate-space version `hexRect` was taken in (`boardSpaceGeometry`) — a later epoch means it is stale. */
let hexRectEpoch = 0;
/** The REAL printed-icon container we blanked under the proxies (the
 *  `con-deal-hold` swap discipline) — restored on abort/finish. */
let heldBonusEl: HTMLElement | undefined;
/** The landed tile's owner (captured at detect) — drives the premium cube
 *  drop after the touchdown (undefined for oceans / neutral tiles). */
let landedColor: Color | undefined;
/** TRUE while the owner cube is explicitly held for THIS transaction —
 *  abort must release it (rest) so a cube can never stay invisible. */
let cubeHeld = false;
/** TRUE once the pre-lift ran — the icons already HOVER over the seated
 *  tile when the reward beat starts (no second rise). */
let bonusesHovering = false;
/** The hold was seeded for THIS transaction (the commit path's one-shot). */
let bonusHoldSeeded = false;
/** The armed pick named a DECLARED remove-and-replace cell (the prompt's
 *  `hiddenTiles` marker). Only such an arm may read a tile→tile diff as a
 *  placement — see `verifyPlacement`. */
let armedReplacing = false;
/** The armed pick is a DECLARED city TIER (the prompt's `placementType:
 *  'city-tier'`). Only such an arm may read a stack growing as a landing. */
let armedStacking = false;
/** The prompt declared a city ON TOP OF an ocean (TR44): the landing aims at the pile's lift over the water. */
let armedOverOcean = false;
/** The armed pick DECLARED a move: the cell of the city that travels (the
 *  answer's `movedFrom`). Only such an arm may read the pair «left A · stands
 *  on B» as a relocation. */
let armedMovedFrom: string | undefined;
/** A move's SOURCE hex, measured at detect — raw, while the city still stands on it. */
let moveSourceHex: TileRect | undefined;
/** The source cell's printed-icon container we set the one-shot surfacing class on. */
let vacatedBonusEl: HTMLElement | undefined;
/** TRUE while THIS transaction is the one hiding the armed cell's tile
 *  (the removal window). Released the moment the new tile paints. */
let clearedCellHeld = false;
/** The printed-icon container we set the one-shot surfacing class on. */
let revealedBonusEl: HTMLElement | undefined;

// ── stage registry (the layer plugs in) ─────────────────────────────────────

type TileStageHandle = {
  els: () => TileStageEls | undefined,
  /** The REMOTE flight's own proxy set (consoleRemotePlacement) — separate
   *  elements so a remote landing can overlap the own transaction's reward
   *  beat without fighting over refs. */
  remoteEls?: () => TileStageEls | undefined,
};
let stage: TileStageHandle | undefined;

export function registerTilePlacementStage(handle: TileStageHandle): () => void {
  stage = handle;
  return () => {
    if (stage === handle) {
      stage = undefined;
    }
  };
}

/** The remote-flight proxy set, when the console stage is mounted. */
export function tileStageRemoteEls(): TileStageEls | undefined {
  return stage?.remoteEls?.();
}

// ── predicates ──────────────────────────────────────────────────────────────

export function isTilePlacementActive(): boolean {
  return tilePlacementState.active;
}

/** TRUE while the scene owns the foreground (pad inert, surfaces held).
 *  `armed` deliberately does NOT hold — nothing visual happened yet. */
export function tilePlacementHolding(): boolean {
  const p = tilePlacementState.phase;
  return tilePlacementState.active && p !== 'idle' && p !== 'armed' && p !== 'failed';
}

// The flight + the post-commit reward beat hold the presentation; releases
// the instant the phase drops on end/abort (the scene's completion signal).
// THE CEILING ENDS THE WEDGE, NOT JUST THE COUNT: a landing / reward beat that
// never reached `finish` runs the transaction's own abort (the safety timers'
// path) — the stage dropped, every held reward / price / VP share released to
// the applied view, the hidden cell and cube restored, the commit gate free.
registerAnimationHoldSupplier('tile-placement', tilePlacementHolding, {
  diagnose: () => ({phase: tilePlacementState.phase, space: tilePlacementState.spaceId,
    tile: tilePlacementState.tileType, gatePending: runResolve.armed}),
  expire: () => {
    if (!tilePlacementHolding()) {
      return;
    }
    console.warn(`[consoleTilePlacement] tile placement (${tilePlacementState.phase}): outlived its ceiling — ended`);
    // (Whatever the recovery throws, the run is over with it: the flag falls in the `finally`.)
    try {
      abortTilePlacement();
    } finally {
      placementRun.end({how: 'expired', bound: 'its hold outlived the ceiling'});
    }
  },
});

/**
 * Resource rewards of the LIVE placement are still OWED or PAYING OUT —
 * captured at detect, not yet flown (`pending*`), or the reward beat itself
 * is running (`rewarding`). The card-bonus scene reads this (via
 * `rewardPayoutQuiet.concurrentResourcePayout`) to tell "this cover flies
 * CONCURRENTLY with chips" apart from a plain card-only landing — the broad
 * `tilePlacementHolding()` is true through every landing and would slow a
 * card that flies alone.
 */
export function tilePlacementRewardsSettling(): boolean {
  return tilePlacementState.active && (
    tilePlacementState.phase === 'rewarding' ||
    pendingBonuses.length > 0 || pendingOceanBonus !== undefined || pendingAresFlights.length > 0 || pendingLawWave !== undefined ||
    pendingCityPayouts.length > 0);
}

/**
 * The wave tempo of THIS placement's resource payouts. While the placed
 * cell's card-bonus cover is ALSO in flight (the board-card-bonus scene is
 * live — armed at this very submit), the chips run slightly quicker: the
 * resources stay ahead of the calmer card and land first, so the card's
 * covering surfaces never open over money still in the air (the concurrency
 * contract). A placement with no card keeps the standard tempo — same arcs,
 * same easing, same language either way.
 */
export function tileRewardTransferPace(): number {
  return isBoardCardBonusActive() ? TRANSFER_CONCURRENT_PACE : 1;
}

// ── the lifecycle ───────────────────────────────────────────────────────────

/**
 * ARM (SelectSpace's console-gated submit funnel, BEFORE the POST).
 * Nothing visual happens until the server proves the tile landed on the
 * armed space. Sets `active` synchronously — the input gate closes at once.
 */
export function armTilePlacement(opts: {
  spaceId: string,
  /** The prompt DECLARED this cell a remove-and-replace target (its
   *  `hiddenTiles` names it): the tile standing there is removed before the
   *  new one is placed, so the scene opens with the departure beat. */
  replacing?: boolean,
  /** The prompt DECLARED a city TIER (`placementType: 'city-tier'`): the tile
   *  lands ON TOP of the player's own city — the crane descent, no bonus. */
  stacking?: boolean,
  /** The pick DECLARED a MOVE (`placementEffect: 'move'`): the cell of the city
   *  that travels to `spaceId` — one proxy carried across the shared edge. */
  movedFrom?: string,
  /** The prompt DECLARED a city ON TOP OF an ocean (`placementType: 'city-over-ocean'`, TR44): the tile lands INTO
   *  the pile's lift over the water — the splash at contact, the cell's one jolt, the water never gone for a frame. */
  overOcean?: boolean,
  /** The tile is BOUGHT with a resource off the rail (PL-306 — the shell's conversion of plants into a greenery):
   *  the price leaves its row for this cell before the tile grows out of it. */
  price?: PlacementPrice,
}): void {
  if (!pressArm.mayArm()) {
    return; // (a press while another is on its way: the funnel refuses it, so it arms — and overwrites — nothing)
  }
  // A confirm that lands while Planet Focus is still GROWING the board
  // snaps the transition to its settled state NOW — the detect measures the
  // target hex right after the response, and the flight must never aim at
  // a board that is still moving. No-op outside the enter transition.
  snapPlanetFocusSettled();
  placementRun.begin(opts.spaceId); // a run still standing ends here — its timers with it
  pressArm.raise(); // (for THIS press — pressUnwind.ts)
  claimed = false;
  pendingBonuses = [];
  pendingBonusRepeats = 1;
  pendingOceanBonus = undefined;
  pendingAresFlights = [];
  pendingLawWave = undefined;
  pendingMoveReward = undefined;
  pendingCityPayouts = [];
  tilePlacementState.lawWave = false;
  hexRect = undefined;
  restoreHeldBonuses();
  releaseClearedCell();
  bonusesHovering = false;
  bonusHoldSeeded = false;
  landedColor = undefined;
  cubeHeld = false;
  armedReplacing = opts.replacing === true;
  armedStacking = opts.stacking === true;
  armedOverOcean = opts.overOcean === true;
  armedPrice = opts.price !== undefined && opts.price.amount > 0 ? {...opts.price} : undefined;
  pendingPrice = undefined;
  priceDepartures.length = 0;
  tilePlacementState.price = '';
  tilePlacementState.touched = false;
  clearMoveScene();
  armedMovedFrom = opts.movedFrom;
  clearStackScene();
  tilePlacementState.phase = 'armed';
  tilePlacementState.nonce++;
  tilePlacementState.spaceId = opts.spaceId;
  tilePlacementState.tileType = undefined;
  tilePlacementState.coveredTile = undefined;
  tilePlacementState.departingTile = undefined;
  tilePlacementState.departingCube = undefined;
  tilePlacementState.stayingCover = undefined;
  tilePlacementState.stack = undefined;
  tilePlacementState.bonusProxies = [];
  tilePlacementState.aresSources = [];
  tilePlacementState.reducedMotion = consoleReducedMotionActive();
  // THE SCORE CELL (TR55): the board's share of this landing's score change is the tile's to show.
  releaseVpShares(TILE_VP_OWNER, {untold: {reason: 'superseded', what: 'the next landing was armed over it'}});
  claimVpShares(TILE_VP_OWNER, isBoardVpShare, TILE_VP_RANK);
  cancelArmSafety = afterAnswer(placementRun, TILE_ARM_SAFETY_MS, 'the arm\'s safety (no answer claimed it)', () => abortTilePlacement());
}

/**
 * DETECT (WaitingFor commit path) — consume the arm exactly once per
 * response. VERIFIES the server actually put a tile on the armed space
 * (empty → tiled; hazards and covered-tile replacements ride their own
 * premium sequences), then CAPTURES the cell's live geometry + printed
 * bonus icons while the cell is still uncovered on the displayed board.
 *
 * `opts.oceanBonus` is the SERVER's own ocean-adjacency breakdown for this
 * response (`thisPlayer.lastOceanBonus`): it is accepted only when it names
 * the space WE armed, so a stale snapshot from an earlier input — or the
 * second tile of a two-tile card — can never mis-attribute a payout.
 */
export function detectTilePlacement(
  prevSpaces: ReadonlyArray<SpaceModel> | undefined,
  newSpaces: ReadonlyArray<SpaceModel> | undefined,
  opts?: {
    aresExtension?: boolean,
    oceanBonus?: OceanAdjacencyBonusModel,
    /** The SERVER's Ares adjacency manifest ring (`game.aresAdjacencyGrants`)
     *  — matched on the armed space + consumed once (`claimAresGrant`). */
    aresGrants?: ReadonlyArray<AresAdjacencyGrantModel>,
    viewerColor?: Color,
    /** What the enacted LAW paid on this placement
     *  (`thisPlayer.lastPlacementLawPayout`): accepted only when it names the
     *  space WE armed — the law's wave never re-derives what a law did. */
    lawPayout?: PlacementLawPayoutModel,
    /** The SERVER's move ring (`game.tileMoves`): the record of THIS move is
     *  claimed here, so the remote stage can never replay what the hero played. */
    tileMoves?: ReadonlyArray<TileMoveRecordModel>,
    /** What the MOVE itself paid beyond the cell (`thisPlayer.lastTileMoveReward`, TR39):
     *  accepted only when it names the pair WE armed — the landing's own last beats. */
    moveReward?: TileMoveRewardModel,
    /** The SERVER's per-neighbour card payout ring (`game.cardAdjacencyPayouts`, TR21): THIS
     *  cell's record for the viewer is claimed here — the hero plays it, the remote stage never will. */
    cardPayouts?: ReadonlyArray<CardAdjacencyPayoutModel>,
    /** The PREVIOUS view's ring — a record of THIS placement is one it did not carry. */
    prevCardPayouts?: ReadonlyArray<CardAdjacencyPayoutModel>,
    /** The viewer's tableau — where the receiving card's face comes from. */
    viewerCards?: ReadonlyArray<CardModel>,
    /** The viewer's stock rows in the APPLIED view and in the ANSWER — what the price's promise is checked against. */
    viewerStock?: {before: StockReading, after: StockReading},
    /** What the REST of this response did to the viewer's rows (`otherTellers.ts`): the other seats' turns, the table's answers. */
    others?: {seats: RowMoves, answers: RowMoves},
    /** The SERVER's ring of tiles placed (`game.tilePlacements`): what THIS cell's printed bonus paid — a multiple too. */
    placements?: ReadonlyArray<TilePlacementRecordModel>,
  },
): {spaceId: string} | undefined {
  if (!tilePlacementState.active || claimed) {
    return undefined;
  }
  claimed = true;
  cancelArmSafety();
  const spaceId = tilePlacementState.spaceId;
  const landed = prevSpaces !== undefined && newSpaces !== undefined ?
    verifyPlacement(prevSpaces, newSpaces, spaceId, {replacing: armedReplacing, stacking: armedStacking, movedFrom: armedMovedFrom}) : undefined;
  if (landed === undefined) {
    abortTilePlacement();
    return undefined;
  }
  tilePlacementState.tileType = landed.tileType;
  tilePlacementState.coveredTile = landed.covers;
  tilePlacementState.stack = landed.stacks;
  tilePlacementState.aresExtension = opts?.aresExtension === true;
  landedColor = landed.color;
  hexRect = measureBoardHexRect(spaceId);
  hexRectEpoch = boardSpaceEpoch();
  if (landed.moves !== undefined) {
    // A MOVE: the city that stood on `from` is the object — its art and its
    // owner cube ride the one proxy (the twin's socket is derived from the
    // proxy's own box, which is the DESTINATION hex). The source is measured
    // RAW, now, while the city still stands on it. The server's record of this
    // move is claimed: the hero plays it, the remote stage never will.
    tilePlacementState.move = {from: landed.moves.from, stack: landed.moves.stack, ...(landed.moves.stays !== undefined ? {stays: landed.moves.stays} : {})};
    tilePlacementState.departingTile = landed.moves.tileType;
    tilePlacementState.departingCube = departingCubePose(landed.moves.color, hexRect);
    moveSourceHex = measureBoardHexRect(landed.moves.from);
    // The water out from UNDER a city: the city that stays is painted over the leaving water (the cover).
    const stays = landed.moves.stays;
    tilePlacementState.stayingCover = stays !== undefined && stays.tileType !== TileType.OCEAN ?
      {tileType: stays.tileType, cube: departingCubePose(stays.color, moveSourceHex)} :
      undefined;
    const record = tileMoveRecordFor(opts?.tileMoves, landed.moves.from, spaceId);
    if (record !== undefined) {
      claimTileMove(record.seq);
    }
    // …and what the move ITSELF paid beyond the cell (its rating, the table's answer): held to the landing, paid last.
    pendingMoveReward = moveRewardFor(opts?.moveReward, landed.moves.from, spaceId);
  }
  if (landed.stacks !== undefined) {
    // A CITY TIER pays no printed bonus again and no Ares neighbour (the
    // server's own reading: the first city collected the cell) — nothing of
    // the cell is captured. The WATER beside it does pay (`Game.addTile` with
    // `stacking`), and an enacted law that repeats bonuses repeats that water:
    // both are the server's own records of THIS cell, played as for any tile.
    pendingBonuses = [];
    tilePlacementState.bonusProxies = [];
    pendingOceanBonus = oceanBonusFor(opts?.oceanBonus, spaceId);
    pendingLawWave = lawWaveFor(opts?.lawPayout, spaceId, []);
    pendingAresFlights = [];
    // …but a CARD that answers «a city tile placed» still pays (TR30 Red Museum, Pets, Martian Census — FAQ
    // p.19: a tier is a tile placed): the tier itself is what sends its units.
    pendingCityPayouts = claimCityPayouts(spaceId, opts);
    return {spaceId};
  }
  // The cell is still UNCOVERED on the displayed board — capture the hex +
  // every printed stock icon's live rect now (post pan/zoom truth). The
  // reward beat replays these exact positions over the placed tile.
  // An OCEAN COVER grants no printed bonuses (the server skipped them:
  // `coveringExistingTile`) — flying them would be a lie about money.
  const space = prevSpaces !== undefined ? findSpace(prevSpaces, spaceId) : undefined;
  pendingBonuses = landed.covers === undefined && space !== undefined ? paidPrintedBonuses(opts?.placements, spaceId, placementBonuses(space.bonus), opts?.viewerColor) : [];
  // A MULTIPLIED printed bonus (TR79): the server's record of THIS placement says how many times each icon paid.
  pendingBonusRepeats = printedBonusRepeats(opts?.placements, spaceId, pendingBonuses);
  if (landed.replaces !== undefined) {
    // A REMOVE-AND-REPLACE cell is the one case where the printed icons are
    // NOT on screen yet: the doomed tile is still standing on them (the
    // server emptied the cell, so they ARE granted — `coveringExistingTile`
    // was false). Their rects are captured by the departure beat instead, the
    // frame after the removal uncovers them; here we only stage what leaves.
    tilePlacementState.departingTile = landed.replaces.tileType;
    tilePlacementState.departingCube = departingCubePose(landed.replaces.color, hexRect);
    tilePlacementState.bonusProxies = [];
  } else {
    tilePlacementState.bonusProxies = captureBonusIcons(spaceId, pendingBonuses);
  }
  const ocean = opts?.oceanBonus;
  pendingOceanBonus = oceanBonusFor(ocean, spaceId);
  // THE LAW'S OWN WAVE: what the enacted resolution paid for THIS cell — the
  // same icons and the same water once more (a law that repeats), or the
  // paying GROVES (a law that introduces an adjacency). Nothing guessed here.
  pendingLawWave = lawWaveFor(opts?.lawPayout, spaceId, pendingBonuses);
  // The Ares adjacency manifest: the newest grant CAUSED BY this placement,
  // consumed exactly once per client (the remote scene shares the ledger).
  const grant = latestAresGrantFor(opts?.aresGrants, spaceId);
  pendingAresFlights = grant !== undefined && opts?.viewerColor !== undefined && claimAresGrant(grant.seq) ?
    viewerAresAdjacencyFlights(grant, opts.viewerColor) : [];
  // …and every CARD this tile paid (TR21's neighbouring cities, TR30 / Pets / Martian Census answering the
  // tile itself): the server's records of THIS cell.
  pendingCityPayouts = claimCityPayouts(spaceId, opts);
  // THE PRICE (PL-306): flown only when the row it leaves moved by exactly the price plus what this very placement
  // pays back onto it (read off the beats captured above). Anything else ticks with the commit and names itself.
  const priceRow = armedPrice === undefined ? '' : railRowKey({channel: 'stock', resource: armedPrice.resource});
  const verdict = placementPriceVerdict(armedPrice, opts?.viewerStock?.before, opts?.viewerStock?.after,
    armedPrice === undefined ? 0 : pendingStockGains(armedPrice.resource),
    {seats: opts?.others?.seats[priceRow] ?? 0, answers: opts?.others?.answers[priceRow] ?? 0});
  armedPrice = undefined;
  if (verdict !== undefined && 'mismatch' in verdict) {
    tilePlacementState.price = `mismatch: ${verdict.mismatch}`;
    // A DOOR (stage 8, slice 3): the row this check reads carries other tellers' units of the same response — a bot's
    // turn that ends the player's own (the bottle's replayPressWhileAnswering: B01 Meteor Shower took the cell's plant
    // back, «plants 8 → 0, the price promised 1») — and they are COUNTED now, as the server recorded them. What is still
    // unexplained is a price nobody showed.
    TILE_PRICE_STORY.untold('mismatch', 'ticked', verdict.mismatch);
  } else if (verdict !== undefined) {
    pendingPrice = verdict.price;
  }
  return {spaceId};
}

/** The printed bonuses' specs, `repeats` times over (one hold / one known move per pass of the printed beat). */
function repeatedSpecs(bonuses: ReadonlyArray<PlacementBonus>, repeats: number): Array<ResourceTransferSpec> {
  const out: Array<ResourceTransferSpec> = [];
  for (let pass = 0; pass < repeats; pass++) {
    out.push(...bonuses.map((b) => b.spec));
  }
  return out;
}

/**
 * What THIS placement is known to pay back onto a stock row (PL-306's promise): the cell's printed bonuses, the
 * water, the Ares neighbours, the law's wave, the move's answer — exactly the specs the reward hold will hold.
 */
function pendingStockGains(resource: string): number {
  const specs: Array<ResourceTransferSpec> = [...repeatedSpecs(pendingBonuses, pendingBonusRepeats), ...pendingAresFlights.map((f) => f.spec)];
  if (pendingOceanBonus !== undefined) {
    specs.push({channel: 'stock', resource: 'megacredits', amount: pendingOceanBonus.megacredits});
  }
  if (pendingLawWave !== undefined) {
    specs.push(...repeatedSpecs(pendingLawWave.printed, pendingLawWave.repeats));
    if (pendingLawWave.ocean !== undefined) {
      specs.push({channel: 'stock', resource: 'megacredits', amount: pendingLawWave.ocean.megacredits});
    }
    if (pendingLawWave.greeneries !== undefined) {
      specs.push({channel: 'stock', resource: 'megacredits', amount: pendingLawWave.greeneries.megacredits});
      specs.push({channel: 'stock', resource: 'plants', amount: pendingLawWave.greeneries.plants});
    }
  }
  if (pendingMoveReward !== undefined) {
    specs.push(...pendingMoveReward.reactions);
  }
  return specs
    .filter((spec) => spec.channel === 'stock' && spec.resource === resource && spec.direction !== 'loss')
    .reduce((sum, spec) => sum + spec.amount, 0);
}

/**
 * Claim THIS placement's «tile pays a card» records — every seat's, once each
 * (the hero plays them all, so the remote stage never will): the viewer's own
 * rise their card, another seat's fly to their chip.
 */
function claimCityPayouts(
  spaceId: string,
  opts: {cardPayouts?: ReadonlyArray<CardAdjacencyPayoutModel>, prevCardPayouts?: ReadonlyArray<CardAdjacencyPayoutModel>,
    viewerColor?: Color, viewerCards?: ReadonlyArray<CardModel>} | undefined,
): Array<PendingCityPayout> {
  return cityPayoutsFor(opts?.cardPayouts, spaceId, undefined, opts?.prevCardPayouts)
    .filter((payout) => claimCityPayout(payout.seq))
    .map((payout) => {
      const own = opts?.viewerColor !== undefined && payout.color === opts.viewerColor;
      return {
        payout, own,
        cardModel: own ? opts?.viewerCards?.find((c) => c.name === payout.target) : undefined,
        vpSteps: own ? cityPayoutVpSteps(payout.before, payout.amount, (count) => accumulatedVp(payout.target, count)) : [],
      };
    });
}

/**
 * RUN (WaitingFor await) — the PRE-COMMIT half: the tile lifts off the
 * table edge, crosses the board on one carried arc, touches down in the
 * live hex and settles; the REAL board tile paints SILENTLY under the
 * landed proxy (the targeted preview — the generic placement animation
 * stays unarmed). Resolves after seeding the panel reward hold — the
 * caller commits right after, then calls endTilePlacement() on nextTick.
 * NEVER rejects; every failure degrades and the gate can never hang.
 */
export function runTilePlacement(
  prevSpaces: ReadonlyArray<SpaceModel>,
  newSpaces: ReadonlyArray<SpaceModel>,
): Promise<void> {
  return new Promise<void>((resolve) => {
    runResolve.arm(resolve);
    // The budget covers the LONGEST landing this transaction may play: the ordinary flight, or a city
    // tier's swing + hang + lowering + contact + settle (the crane is slower than the arc by design).
    const longest = Math.max(
      TILE_FLIGHT_MS + TILE_SETTLE_MS,
      TIER_APPROACH_MS + TIER_HOVER_MS + TIER_DESCENT_MS + TIER_CONTACT_MS + TIER_SETTLE_MS,
      moveSceneMs());
    // rAF stall — force the gate open, degrade gracefully.
    cancelSceneSafety = placementRun.guarantee(motionMs(longest) + 3000, 'the scene\'s safety (the commit gate)', () => freeRunGate());
    void executeApproach(prevSpaces, newSpaces).finally(() => freeRunGate());
  });
}

async function executeApproach(
  prevSpaces: ReadonlyArray<SpaceModel>,
  newSpaces: ReadonlyArray<SpaceModel>,
): Promise<void> {
  if (!tilePlacementState.active) {
    return;
  }
  const move = tilePlacementState.move;
  const departing = move === undefined && tilePlacementState.departingTile !== undefined;
  tilePlacementState.phase = move !== undefined ? 'moving' : departing ? 'departing' : pendingPrice !== undefined ? 'paying' : 'approaching';
  // The removal window closes in the SAME synchronous turn the new tile
  // paints: the cell must never be simultaneously "cleared" and carrying its
  // replacement (that would blank the tile that just landed).
  const paintRealTile = () => {
    releaseClearedCell();
    applySpacePreview(prevSpaces, newSpaces, tilePlacementState.spaceId);
  };

  // A MOVE's other half: the source cell becomes what the server left there
  // (a bare hex, or the same stack one tier lower — and then its counter ticks
  // down in this very turn). The pick's own «leaving from here» pose has let
  // go already — the board section releases it the moment this scene owns the
  // move (`phase` left `armed`), without touching the pick's state.
  const vacateSource = () => {
    if (move === undefined) {
      return;
    }
    applyVacatePreview(prevSpaces, newSpaces, move.from);
    if (move.stack !== undefined) {
      stackRelease(move.from);
    }
    // THE WATER LEFT FROM UNDER THE CITY (TR44): the city that stays settles onto the ground in this very turn.
    if (move.stays !== undefined && move.stays.tileType !== TileType.OCEAN) {
      stackDried(move.from);
    }
  };

  const stack = tilePlacementState.stack;
  if (tilePlacementState.reducedMotion || hexRect === undefined || typeof document === 'undefined') {
    // Reduced / unmeasurable: the tile appears in place with a short
    // controlled beat — same commit semantics, no proxies. A city tier keeps
    // its one informational beat: the counter ticks at the paint. A move puts
    // BOTH cells at their final poses in one turn — never a frame with two
    // cities, never one with none.
    if (stack !== undefined) {
      stackContact(tilePlacementState.spaceId as SpaceId);
    }
    if (move !== undefined && !tilePlacementState.reducedMotion) {
      tilePlacementState.moveDegraded = true;
    }
    // THE PRICE (PL-306) has no token here: the row ticks with the commit, and the account says why.
    if (pendingPrice !== undefined) {
      pendingPrice = undefined;
      tilePlacementState.price = tilePlacementState.reducedMotion ? 'reduced' : 'degraded: no measurable cell';
    }
    vacateSource();
    paintRealTile();
    tilePlacementState.phase = 'landed';
    await placementRun.sleep(tilePlacementState.reducedMotion ? TILE_REDUCED_MS : 60);
    return;
  }
  await nextTick(); // the layer mounts the proxy
  if (!tilePlacementState.active) {
    return;
  }
  // THE BOARD MAY STILL BE MOVING UNDER THE SCENE (the finale's Planet Focus, a fit pass after a surface left): the rect
  // measured at the verify is versioned by the coordinate space it was taken in, so the landing waits for a calm board
  // and measures again — the remote stage's own rule (`flyRemote`). Aimed at the stale rect, the plants' «−8» was drawn
  // into the NEIGHBOUR cell while the greenery grew in its own (console-final-greenery, under a loaded 4K run).
  hexRect = await settledHexRect(tilePlacementState.spaceId, hexRect);
  if (!tilePlacementState.active) {
    return;
  }
  if (move !== undefined) {
    await runMove(hexRect, move, vacateSource, paintRealTile);
    return;
  }
  if (stack !== undefined) {
    await runTierDescent(hexRect, stack.to, paintRealTile);
    return;
  }
  if (departing) {
    // The doomed tile lifts off and the emptied cell surfaces its printed
    // bonus — the beat that makes "remove yours, place this there" physical.
    await runDeparture(hexRect);
    if (!tilePlacementState.active) {
      return;
    }
    tilePlacementState.phase = 'approaching';
    await nextTick(); // …and the bonus proxies the departure just staged mount
    if (!tilePlacementState.active) {
      return;
    }
  }
  const els = stage?.els();
  const ui = conUiScale();
  // A CITY ON TOP OF AN OCEAN (TR44): the tile lands INTO the pile's lift over the water — where the board paints
  // the top of a two-piece cell (`stackLandingRect`, the same geometry the reticle's afloat pose and the tier's
  // landing use) — never onto the full hex: the water stays the ground, painted the whole way.
  const afloat = armedOverOcean && tilePlacementState.coveredTile === TileType.OCEAN && tilePlacementState.tileType === TileType.CITY;
  let landingRect = afloat ? stackLandingRect(hexRect, 2) : hexRect;
  // THE PRICE FIRST (PL-306): the plants leave the rail for this very cell, the row ticking on the departure; the
  // tile is then born OUT of the cell (the sprout) — a greenery bought with plants is never fetched from the table.
  // …and a GREENERY is never fetched from the table at all (the tile language, W7 — the owner, 2026-10-20): bought
  // with M€, given by a card, it is planted, so it GROWS out of its cell whatever paid for it.
  const kind = tileContactKind(tilePlacementState.tileType);
  const sprout = (pendingPrice !== undefined || kind === 'sprout') && tilePlacementState.coveredTile === undefined && !afloat;
  if (pendingPrice !== undefined) {
    const price = pendingPrice;
    pendingPrice = undefined;
    await runPriceBeat(landingRect, price);
    if (!tilePlacementState.active) {
      return; // aborted mid-payment — the abort already let every hold go
    }
    tilePlacementState.phase = 'approaching';
    // The price was a beat in the air: a board that moved meanwhile seats the sprout on the cell as it stands NOW.
    hexRect = await settledHexRect(tilePlacementState.spaceId, hexRect);
    if (!tilePlacementState.active) {
      return;
    }
    landingRect = afloat ? stackLandingRect(hexRect, 2) : hexRect;
  }
  const tileFrom = sprout ? {x: landingRect.x + landingRect.w / 2, y: landingRect.y + landingRect.h / 2} : tableSupplyPoint(ui);
  if (els === undefined || !placeTileProxy(els, {
    hex: landingRect,
    from: tileFrom,
    ...(sprout ? {profile: SPROUT_PROFILE} : {}),
  })) {
    if (afloat) {
      stackContact(tilePlacementState.spaceId as SpaceId);
    }
    paintRealTile();
    tilePlacementState.phase = 'landed';
    await placementRun.sleep(60);
    return;
  }
  const flightMs = motionMs(sprout ? TILE_SPROUT_MS : TILE_FLIGHT_MS);
  if (els.bonusIcons.length > 0) {
    // The "revealed from under the tile" beat: the icon proxies take over
    // the printed icons 1:1 (the REAL ones blank in this same synchronous
    // turn — the swap discipline, no double vision), then the arriving
    // tile DISPLACES them upward — they rise while it descends and HOVER
    // over the seated tile; a bonus is never covered, never pops out from
    // beneath. Fire-and-forget: the rise rides the flight in parallel.
    placeBonusProxies(els.bonusIcons);
    holdRealBonuses();
    bonusesHovering = true;
    playBonusPreLift(els.bonusIcons, {
      delayMs: Math.round(flightMs * (sprout ? SPROUT_BONUS_LIFT_T : BONUS_PRELIFT_START_T)),
      riseMs: motionMs(BONUS_RISE_MS),
      hoverPx: Math.round(BONUS_HOVER_PX * ui),
    });
  }
  // THE CONTACT BY KIND (W7), in the frame the tile touches: a city squeezes the tier's dust out from under it, an
  // ocean answers with the water's ring (a cover keeps its own splash, played at the handoff below).
  const onContact = (): void => {
    tilePlacementState.touched = true;
    if (tilePlacementState.coveredTile !== undefined || afloat) {
      return;
    }
    if (kind === 'dust') {
      playStackDust(els, {hex: landingRect, uiScale: ui, dustMs: motionMs(TIER_DUST_MS)});
    } else if (kind === 'splash') {
      playCoverSplash(els, {hex: hexRect ?? landingRect, uiScale: ui, splashMs: motionMs(OCEAN_SPLASH_MS)});
    }
  };
  await (sprout ?
    playTileSprout(els, {hex: landingRect, uiScale: ui, sproutMs: flightMs, settleMs: motionMs(TILE_SETTLE_MS), onContact}) :
    playTileFlight(els, {
      hex: landingRect,
      from: tableSupplyPoint(ui),
      uiScale: ui,
      flightMs,
      settleMs: motionMs(TILE_SETTLE_MS),
      onContact,
    }));
  if (!tilePlacementState.active) {
    return; // aborted mid-flight — abort already cleaned up
  }
  // Frame-perfect handoff: the REAL tile paints under the settled proxy
  // (identical geometry, silent — the generic entrance stays unarmed),
  // then the proxy dissolves on it. The owner CUBE is held through the
  // handoff (same synchronous block as the colour paint — observeCube
  // respects a phase already in flight) and DROPS once the proxy is gone:
  // tile seats first, then the cube lands on it (the old choreography,
  // now in the hero's language).
  if (landedColor !== undefined) {
    holdCubeForHeroPlacement(tilePlacementState.spaceId as SpaceId);
    cubeHeld = true;
  }
  if (tilePlacementState.coveredTile !== undefined) {
    // The tile landed ON the water — the sea acknowledges the mass with one
    // calm ring while the proxy dissolves onto the committed tile. The ring is
    // the WATER's (the full hex), whatever the tile's own landing rect.
    playCoverSplash(els, {hex: hexRect, uiScale: ui, splashMs: motionMs(OCEAN_SPLASH_MS)});
  }
  if (afloat) {
    // THE FRAME OF CONTACT on the water: the cell takes its one micro-jolt (the stack scene's own — a city settling
    // onto its ground; no counter here, so nothing ticks) in the same synchronous turn the pile paints.
    stackContact(tilePlacementState.spaceId as SpaceId);
  }
  paintRealTile();
  tilePlacementState.phase = 'landed';
  await nextTick();
  await disposeTileProxy(els, motionMs(110));
  if (cubeHeld && tilePlacementState.active) {
    cubeHeld = false;
    dropCubeForHeroPlacement(tilePlacementState.spaceId as SpaceId);
  }
}

/**
 * THE PRICE BEAT (PL-306 — the PL-099 law at the placement door): the price token is born on its row's ink, leaves
 * SIDEWAYS at its own row's height (the transfer language's loss launch, PL-104), and is drawn QUICKLY into the cell
 * the tile is about to grow out of (`absorb: 'quick'`, PL-140 — a price into the result it buys, no settle). The row
 * ticks on the DEPARTURE: the view is not applied yet (the commit waits for the landing), so a departure hold makes it
 * read `committed − amount` from the launch, and the commit's block releases that hold against the applied view —
 * the same number, no transition, no second chip. Resolves at the TOUCHDOWN (the growth starts out of the absorb).
 */
async function runPriceBeat(hex: TileRect, price: PlacementPrice): Promise<void> {
  const spec: ResourceTransferSpec = {channel: 'stock', resource: price.resource, amount: price.amount, direction: 'loss'};
  tilePlacementState.price = 'flying';
  let degraded: string | undefined;
  // The cell is an OBJECT end (T06 — re-measured on the approach and at the touchdown), never the point the press
  // cached: a board that moves while the token is in the air still receives it in the cell it was paid for.
  const cell = cellEndOf(tilePlacementState.spaceId);
  await runToldTransfers(TILE_PRICE_STORY, `${price.resource} −${price.amount}`, {
    specs: [spec],
    // A LOSS walks the geometry backwards: born on the row, absorbed at the run's source — the cell.
    source: cell !== undefined ? {end: cell} : {point: {x: hex.x + hex.w / 2, y: hex.y + hex.h / 2}},
    arrival: 'auto',
    absorb: 'quick',
    onArrive: (s) => {
      if (tilePlacementState.active) {
        seedPriceDeparture(s);
      }
    },
    onDegrade: (_s, why) => {
      degraded = why;
    },
  });
  if (tilePlacementState.active) {
    tilePlacementState.price = degraded === undefined ? 'flown' : `degraded: ${degraded}`;
  }
}

/** Seed ONE departure hold: from here the row reads `committed − amount` — the pre-commit value minus what just left. */
function seedPriceDeparture(spec: ResourceTransferSpec): void {
  const hold: ResourceTransferSpec = {channel: 'stock', resource: spec.resource, amount: spec.amount};
  priceDepartures.push(hold);
  beginPanelRewardHold([hold]);
}

/** The prices that have left their rows ahead of the commit — no promise of a gain (`railTruth.ts`). */
export function priceDeparturesHeld(): ReadonlyArray<ResourceTransferSpec> {
  return [...priceDepartures];
}

/** Let go of the price's departure holds (the commit's block — the rows already read the applied number). */
function releasePriceDepartures(): void {
  for (const hold of priceDepartures.splice(0)) {
    releasePanelRewardHold(hold);
  }
}

/**
 * THE CITY TIER'S LANDING (Turmoil Redux — Skyscrapers): the third legal case
 * of the arm, a different landing rather than a prefix to the ordinary one.
 *
 * Choreography, in the project's own physical grammar:
 *   1. THE SWING — the proxy (sized to where the board will paint the new
 *      TOP tile: the stack's lifted rect, `stackLandingRect`) leaves the
 *      supply and swings over the site on one low arc, its horizontal speed
 *      dying out, and hangs straight above the stack (`tierHoverPoint`);
 *   2. THE BASE TAKES THE LOAD — the real cell reacts (`cityStackScene`
 *      `loading`: the contour tightens, the standing tile settles a pixel and
 *      compresses to the stack's scale, the counter appears at its current
 *      height «×1»); the owner cube is held (it is about to be covered); only
 *      this cell moves — a neighbour never blinks;
 *   3. THE LOWERING — straight down, x fixed, the tier lowered INTO the
 *      board's scale, the ground shadow tightening to contact;
 *   4. CONTACT — dense and short: the thickness compresses, one quiet
 *      brightness pass, a damped settle; in THAT synchronous turn the real
 *      tile paints (the stack is now N+1: the tier under, the top lifted) and
 *      the counter ticks «×2» (`stackContact`) — never before (a lie), never
 *      later (cause and effect come apart); the dust ring bursts from under
 *      the tier and the cell jolts once;
 *   5. SETTLE — the proxy dissolves onto the painted top tile, the cube drops
 *      onto the new top, the dust falls and the seam under the tier shows.
 *
 * Degrades at every step: no stage / no proxy → the paint with its tick and
 * one short beat; an abort mid-descent clears the cell's load state (its
 * counter would otherwise lie) and rests the cube.
 */
async function runTierDescent(hex: TileRect, tiers: number, paintRealTile: () => void): Promise<void> {
  const spaceId = tilePlacementState.spaceId as SpaceId;
  const els = stage?.els();
  const ui = conUiScale();
  const landing = stackLandingRect(hex, tiers);
  const hover = tierHoverPoint(landing);
  if (els === undefined || !placeTileProxy(els, {hex: landing, from: tableSupplyPoint(ui)})) {
    stackContact(spaceId);
    paintRealTile();
    tilePlacementState.phase = 'landed';
    await placementRun.sleep(60);
    return;
  }
  // 1. The swing — over the site, speed dying out.
  await playTierApproach(els, {landing, hover, from: tableSupplyPoint(ui), approachMs: motionMs(TIER_APPROACH_MS)});
  if (!tilePlacementState.active) {
    return;
  }
  // 2. The base takes the load — the real cell's own beat; the cube is about to be covered.
  beginStackLoad(spaceId);
  if (landedColor !== undefined) {
    holdCubeForHeroPlacement(spaceId);
    cubeHeld = true;
  }
  await placementRun.sleep(motionMs(TIER_HOVER_MS));
  if (!tilePlacementState.active) {
    return;
  }
  // 3 + 4. The lowering and the contact.
  await playTierDescent(els, {landing, hover, uiScale: ui, descentMs: motionMs(TIER_DESCENT_MS), contactMs: motionMs(TIER_CONTACT_MS)});
  if (!tilePlacementState.active) {
    return;
  }
  // THE FRAME OF CONTACT: the real stack paints under the settled proxy and
  // the counter ticks to the new height in this very synchronous turn.
  stackContact(spaceId);
  paintRealTile();
  tilePlacementState.phase = 'landed';
  playStackDust(els, {hex, uiScale: ui, dustMs: motionMs(TIER_DUST_MS)});
  await nextTick();
  await disposeTileProxy(els, motionMs(110));
  if (!tilePlacementState.active) {
    return;
  }
  // 5. The settle: the cube drops onto the new top while the dust falls.
  if (cubeHeld) {
    cubeHeld = false;
    dropCubeForHeroPlacement(spaceId);
  }
  await placementRun.sleep(motionMs(TIER_SETTLE_MS));
}

/**
 * THE MOVE (Turmoil Redux — TR14 Re-settlement): the fourth legal case of the
 * arm. One object from A to B — see the model's § THE MOVE for the grammar.
 *
 *   HANDOFF (0)  the proxy is posed 1:1 over the real tile on A and, in that
 *                same synchronous turn, the real cell becomes what the server
 *                left there (`vacateSource`): nothing is seen to change. A
 *                stack's counter ticks down in this turn — the frame its top
 *                tier stops painting. One tick later A's printed icons exist,
 *                and they SURFACE under the lifting tile (the removal's own
 *                one-shot); B's printed icons are taken over by their proxies.
 *   LIFT → CARRY → LANDING  `playTileMove`: one timeline. A settles once
 *                (`--vacated`) when the tile has cleared its contour; B's
 *                icons pre-lift at the landing's own fraction of the carry.
 *   CONTACT      the REAL tile paints under the settled proxy — owner cube at
 *                rest on it (it rode the tile; there is no drop) — and the
 *                proxy is gone the frame after. No dissolve.
 *
 * The reward beats that follow are the landing's own (`endTilePlacement`).
 * Degrades at every step: no stage / no source rect → both cells at their
 * final poses, the degrade named (`moveDegraded`); an abort mid-carry leaves
 * A vacated and the commit paints B — a city is never lost.
 */
async function runMove(
  hex: TileRect,
  move: {from: SpaceId, stack?: {from: number, to: number}, stays?: {tileType: TileType, color: Color | undefined}},
  vacateSource: () => void,
  paintRealTile: () => void,
): Promise<void> {
  const els = stage?.els();
  const ui = conUiScale();
  // TWO TILES ON ONE CELL (TR44): a city leaving its WATER starts in the pile's lift (the top of a two-piece cell —
  // `stackLandingRect`, exactly where the board paints it); the water leaving from UNDER a city starts on the full
  // hex it is the ground of. The piece that stays is painted the whole way — the cell is never bare for a frame.
  const sourceTiers = move.stack?.from ?? (move.stays?.tileType === TileType.OCEAN ? 2 : 1);
  const source = moveSourceHex === undefined ? undefined : moveSourceRect(moveSourceHex, sourceTiers);
  const stays = move.stays !== undefined;
  if (els === undefined || source === undefined || !placeMoveProxy(els, source, hex)) {
    tilePlacementState.moveDegraded = true;
    vacateSource();
    paintRealTile();
    tilePlacementState.phase = 'landed';
    await placementRun.sleep(60);
    return;
  }
  // THE COVER of the piece that stays (the water out from under a city): posed over the water's proxy in this same
  // turn, settling with the real tier's dry beat, hidden once the water has cleared the hex (`onCleared`).
  if (tilePlacementState.stayingCover !== undefined && moveSourceHex !== undefined) {
    placeStayingCover(els, coverDescentPlan(moveSourceHex));
  }
  // THE HANDOFF — same synchronous turn as the pose above.
  vacateSource();
  await nextTick(); // A repaints: a bare hex with its printed icons, the lower stack — or the piece that stays
  if (!tilePlacementState.active) {
    return;
  }
  const liftMs = motionMs(MOVE_LIFT_MS);
  const carryMs = motionMs(MOVE_CARRY_MS);
  if (move.stack === undefined && !stays) {
    // The bare hex SURFACES under the lifting tile (the removal's own one-shot).
    revealVacatedBonuses(move.from, Math.round(liftMs * TILE_DEPART_REVEAL_T));
  }
  if (els.bonusIcons.length > 0) {
    // B's printed icons: the same takeover + displacement as for any landing —
    // they rise while the tile comes down on them, never covered.
    placeBonusProxies(els.bonusIcons);
    holdRealBonuses();
    bonusesHovering = true;
    playBonusPreLift(els.bonusIcons, {
      delayMs: liftMs + Math.round(carryMs * BONUS_PRELIFT_START_T),
      riseMs: motionMs(BONUS_RISE_MS),
      hoverPx: Math.round(BONUS_HOVER_PX * ui),
    });
  }
  await playTileMove(els, {
    source,
    dest: hex,
    uiScale: ui,
    liftMs,
    carryMs,
    landMs: motionMs(MOVE_LAND_MS),
    onCleared: () => {
      // The tile has left A's contour: the vacated cell settles once. A stack
      // answered already (its counter, its base) — it is not vacated; nor is
      // a cell whose other piece stays (TR44) — its cover lets go here instead.
      hideStayingCover(els);
      if (tilePlacementState.active && move.stack === undefined && !stays) {
        markCellVacated(move.from);
      }
    },
  });
  if (!tilePlacementState.active) {
    return; // aborted mid-move — abort already cleaned up; the commit paints B
  }
  // CONTACT: the real tile paints under the settled proxy (identical geometry,
  // its cube at rest — the hero paints outside the armed window), and the
  // proxy goes on the next painted frame. Show, then remove — never a fade.
  paintRealTile();
  if (tilePlacementState.spaceId !== undefined) {
    markCellLanded(tilePlacementState.spaceId);
  }
  tilePlacementState.phase = 'landed';
  await nextTick();
  await whenPainted(1, PROBE_TICK_FALLBACK_MS);
  removeMoveProxy(els);
}

/**
 * THE REMOVAL (the opening beat of a remove-and-replace placement).
 *
 * Choreography, in the project's own physical grammar:
 *   1. a proxy of the doomed tile is posed 1:1 over it and the REAL cell is
 *      blanked in that same synchronous turn (the `con-deal-hold` swap
 *      discipline) — nothing is seen to change, but from now on the cell
 *      underneath is a bare hex WITH its printed bonuses;
 *   2. the owner marker is held: it leaves ON the tile it was marking, so the
 *      proxy carries the twin and the cell keeps none;
 *   3. those printed icons' rects are captured (they exist only now — the
 *      reward beat at the end replays these exact positions);
 *   4. the tile UNSEATS and rises away while the bonus it was standing on
 *      SURFACES underneath it (a one-shot CSS reveal, started partway into
 *      the lift so it reads as uncovered BY the departure);
 *   5. one calm breath on the cleared cell — then the ordinary flight brings
 *      the replacement in, exactly as for any empty hex.
 *
 * Degrades at every step: a missing stage still clears the cell and captures
 * the icons, so the landing + reward beat are never lost — only the lift is.
 */
async function runDeparture(hex: TileRect): Promise<void> {
  const spaceId = tilePlacementState.spaceId;
  const els = stage?.els();
  const posed = els !== undefined && placeDepartProxy(els, hex);
  holdClearedCell();
  if (tilePlacementState.departingCube !== undefined) {
    holdCubeForHeroPlacement(spaceId as SpaceId);
    cubeHeld = true;
  }
  await nextTick(); // the cell repaints as a bare hex — its icons exist now
  if (!tilePlacementState.active) {
    return;
  }
  tilePlacementState.bonusProxies = captureBonusIcons(spaceId, pendingBonuses);
  if (!posed || els === undefined) {
    return; // no lift to play; the cell is cleared and the landing follows
  }
  const departMs = motionMs(TILE_DEPART_MS);
  revealClearedBonuses(Math.round(departMs * TILE_DEPART_REVEAL_T));
  await playTileDeparture(els, {
    hex,
    liftPx: departureLiftPx(hex),
    departMs,
    fadeAt: TILE_DEPART_FADE_T,
    tiltDeg: TILE_DEPART_TILT_DEG,
    scale: TILE_DEPART_SCALE,
  });
  if (!tilePlacementState.active) {
    return;
  }
  await placementRun.sleep(motionMs(TILE_DEPART_BREATH_MS));
}

/**
 * Seed the PANEL REWARD HOLD for the cell's printed bonuses AND the ocean
 * adjacency M€ — the caller MUST
 * call this in the SAME SYNCHRONOUS BLOCK as `updatePlayerView` (WaitingFor's
 * commit path), never from inside the flight's promise chain: the panel shows
 * `committed − held`, so seeding a micro-task early lets Vue flush a frame
 * where the value is still the PRE-commit number minus the reward — an honest
 * but PHANTOM −N chip, immediately undone by the commit. Same block ⇒ one
 * transition (pre-reward → pre-reward: no chip), and the only real one is the
 * release at each chip's touchdown → +N.
 *
 * Idempotent; a no-op for a bonus-less cell / reduced motion (the honest
 * defaults — those chips ride the commit).
 */
export function seedTilePlacementRewardHold(): void {
  // THE PRICE'S DEPARTURE HOLDS END HERE (PL-306) — in the commit's own block: the row the price left already reads
  // the applied number, so the release is no transition (and never a chip). Before the early returns: a placement
  // with nothing else to hold still paid.
  if (tilePlacementState.active) {
    releasePriceDepartures();
  }
  if (!tilePlacementState.active || bonusHoldSeeded ||
      (pendingBonuses.length === 0 && pendingOceanBonus === undefined && pendingAresFlights.length === 0 && pendingLawWave === undefined &&
       pendingMoveReward === undefined && pendingCityPayouts.length === 0)) {
    return;
  }
  if (tilePlacementState.reducedMotion) {
    pendingBonuses = [];
    pendingOceanBonus = undefined;
    pendingAresFlights = [];
    pendingLawWave = undefined;
    pendingMoveReward = undefined;
    pendingCityPayouts = [];
    return;
  }
  bonusHoldSeeded = true;
  // A multiplied printed bonus is held whole: every pass of the printed beat releases its own share on its touchdowns.
  const specs = repeatedSpecs(pendingBonuses, pendingBonusRepeats);
  if (pendingOceanBonus !== undefined) {
    // ONE hold entry for the whole ocean payout (the map is keyed by resource
    // and additive, so this composes with a printed M€ bonus). It is released
    // in ONE go at the LAST coin's touchdown — which is exactly what makes the
    // delta chip read «+6 M€», not three separate «+2 M€».
    specs.push({channel: 'stock', resource: 'megacredits', amount: pendingOceanBonus.megacredits});
  }
  // The Ares adjacency flights release per chip — each paying tile's own
  // touchdown ticks its own metric (the neighbourhood pays tile by tile).
  specs.push(...pendingAresFlights.map((f) => f.spec));
  // THE LAW'S share is held too — the map is keyed by resource and additive,
  // so its chips release their half at THEIR OWN touchdowns: every counter
  // ticks a second time at the second contact, never once by a summed number.
  if (pendingLawWave !== undefined) {
    specs.push(...repeatedSpecs(pendingLawWave.printed, pendingLawWave.repeats));
    if (pendingLawWave.ocean !== undefined) {
      specs.push({channel: 'stock', resource: 'megacredits', amount: pendingLawWave.ocean.megacredits});
    }
    if (pendingLawWave.greeneries !== undefined) {
      specs.push({channel: 'stock', resource: 'megacredits', amount: pendingLawWave.greeneries.megacredits});
      specs.push({channel: 'stock', resource: 'plants', amount: pendingLawWave.greeneries.plants});
    }
  }
  // EVERY CARD THE TILE PAID the viewer (TR21's cities, TR30 / Pets / Martian Census): the satellite's cell keeps
  // its pre-payout count until the receiving card comes HOME; what the table answered (Martian Fiber's M€) waits
  // for its own flight. Another seat's records hold nothing here — their chip is not this panel.
  specs.push(...ownCityPayoutHolds(pendingCityPayouts));
  // THE MOVE'S OWN share (TR39): the rating it pays and the table's answer are held to the landing too — the score
  // cell keeps its pre-move value until the token touches down, and the answer waits for that touchdown (so the
  // card's price leaves the M€ row ALONE at the response, never netted with an answer that has no cause yet).
  if (pendingMoveReward !== undefined) {
    if (pendingMoveReward.rating !== undefined) {
      specs.push(pendingMoveReward.rating);
    }
    specs.push(...pendingMoveReward.reactions);
  }
  beginPanelRewardHold(specs);
  // DECLARED for the card-reaction seeder (CN): the shares this scene flies ITSELF that a card's record also names —
  // the doubled printed bonus (TR79 Ferrus — the second pass is the card's), the Ares neighbours a card's tile pays,
  // the table's answers to a city's payout (Martian Fiber's M€) — so the chain never flies them a second time. The
  // cell's own printed bonus and the move's rating stay the scene's own promise, never a reaction's share.
  declareHeldAnswers([
    ...repeatedSpecs(pendingBonuses, Math.max(0, pendingBonusRepeats - 1)),
    ...pendingAresFlights.map((f) => f.spec),
    ...pendingCityPayouts.filter((p) => p.own).flatMap((p) => cityPayoutReactionSpecs(p.payout)),
    ...(pendingMoveReward?.reactions ?? []),
  ]);
  // …and what the ENACTED LAW paid for the cell («СРАБАТЫВАНИЕ КАРТЫ», iteration 4): the law's record names the same rows —
  // declared IN ITS NAME, the seeder ATTACHES the law to this scene, and the law's wave asks for it.
  declareHeldAnswers(lawWaveSpecsOf(pendingLawWave), pendingLawWave?.resolution);
  // …and the points they bring their cards (the museum's «1 per 2 data»): the VP cell is derived (PL-014 / PL-073).
  beginPanelVpHold(ownCityPayoutVp(pendingCityPayouts));
  // The score cell's ledger nets them out of each card's share — the payout's own token brings them (TR55, К-V3:
  // the client's count is checked against the server's attribution there, a disagreement named in its trace).
  for (const item of pendingCityPayouts) {
    if (item.own) {
      noteVpHeldElsewhere({kind: 'card', card: item.payout.target}, item.vpSteps.reduce((a, b) => a + b, 0));
    }
  }
}

/**
 * END (next tick, after the view committed) — the REWARD BEAT: the cell's
 * printed icons rise through the placed tile from their exact captured
 * positions, materialize into physical resource chips (the shared
 * framework, per-icon origins) and pay out onto the panel — each
 * touchdown releases its metric, firing that delta chip at the contact.
 * A bonus-less placement finishes IMMEDIATELY — not one extra frame.
 */
export async function endTilePlacement(): Promise<void> {
  if (!tilePlacementState.active) {
    return;
  }
  const bonuses = pendingBonuses;
  const repeats = pendingBonusRepeats;
  const ocean = pendingOceanBonus;
  const aresFlights = pendingAresFlights;
  const lawWave = pendingLawWave;
  const cityPayouts = pendingCityPayouts;
  const moveReward = pendingMoveReward;
  pendingBonuses = [];
  pendingOceanBonus = undefined;
  pendingAresFlights = [];
  pendingLawWave = undefined;
  pendingMoveReward = undefined;
  pendingCityPayouts = [];
  tilePlacementState.lawWave = false;
  // THE TILE PAYS AFTER THE FIELD HAS SPOKEN (TR21, TR30): the cards' scene is not a beat of this transaction —
  // it plays once the landing is over AND the scales have told what this tile raised, so it is kicked at every
  // way out of here, its holds re-seeded across the transaction's own belt-and-braces clear.
  // (Measured only when there IS a payout: every other placement leaves here exactly as before.)
  const tileRect = cityPayouts.length > 0 ? hexRect ?? measureBoardHexRect(tilePlacementState.spaceId) : undefined;
  const kickCityPayout = () => {
    if (cityPayouts.length > 0) {
      startCityPayouts(cityPayouts, tileRect);
    }
  };
  const vpOwed = holdsVpShares(TILE_VP_OWNER);
  if (tilePlacementState.reducedMotion ||
      (bonuses.length === 0 && ocean === undefined && aresFlights.length === 0 && lawWave === undefined && moveReward === undefined && !vpOwed)) {
    finish();
    kickCityPayout();
    return;
  }
  tilePlacementState.phase = 'rewarding';
  // THE LANDING'S ONE WAVE (the tile language, W6 — the owner, 2026-10-20): what the CELL was printed with, what the
  // NEIGHBOURING WATER pays, what the NEIGHBOURING TILES pay (the Ares adjacency beat) and what the tile changed in the
  // SCORE (TR55) are one statement — launched together in the engine's order, each member `REWARD_WAVE_STAGGER_MS`
  // after the one before it, each awaiting its own touchdowns; the wave is over at the LAST touchdown. They used to go
  // one after another's touchdowns, each with its own breath: a greenery beside two oceans read as four events.
  const wave: Array<() => Promise<void>> = [];
  if (bonuses.length > 0) {
    // A MULTIPLIED printed bonus (TR79 — the owner's decision: every icon pays twice) is the printed beat played once per
    // multiple: each icon sends one token per pass, the counter ticking on every touchdown — never one token marked «×2».
    wave.push(() => runPrintedBonusPasses(bonuses, repeats));
  }
  if (ocean !== undefined) {
    wave.push(() => runOceanBonusBeat(ocean, 0));
  }
  if (aresFlights.length > 0) {
    wave.push(() => runAresAdjacencyBeat(aresFlights, 0));
  }
  // The score's shares ride the wave only when NOTHING follows it: a law or a move is a second statement, and the
  // score (the engine's last word) keeps its place after them.
  const vpInWave = vpOwed && lawWave === undefined && moveReward === undefined;
  if (vpInWave) {
    wave.push(() => runTileVpBeat());
  }
  await runRewardWave(wave);
  // …and then, IN TURN, what the enacted LAW paid for the very same cell.
  if (lawWave !== undefined && tilePlacementState.active) {
    await runLawWave(lawWave);
  }
  // …and LAST, what the MOVE itself paid (TR39) — the engine's order: the cell, the water, the neighbours and the law
  // are `addTile`'s, the rating comes after it. The token condenses out of the landed tile and flies to the score
  // cell; the table's answer ticks one beat after its touchdown, never before its cause (PL-002).
  if (moveReward !== undefined && tilePlacementState.active) {
    await runMoveRewardBeat(moveReward);
  }
  // …and what the tile changed in the SCORE (TR55): the city it is (or stands beside), a card that reads the board —
  // one token per share born on the landed tile, the score cell ticking on the touchdown (a loss on its departure).
  if (vpOwed && !vpInWave && tilePlacementState.active) {
    await runTileVpBeat();
  }
  // Belt-and-braces: any hold a degraded transfer left behind snaps to the
  // committed truth now (its chip fires marginally late, never lost).
  clearPanelRewardHold();
  finish();
  kickCityPayout();
}

/**
 * THE ONE WAVE (W6): every member launched in order, `REWARD_WAVE_STAGGER_MS` apart, the wave resolving at the last
 * member's own end (its touchdowns). A member whose transaction died before its launch never starts — the abort has
 * already released every hold.
 */
async function runRewardWave(members: ReadonlyArray<() => Promise<void>>): Promise<void> {
  await Promise.all(members.map(async (run, i) => {
    if (i > 0) {
      await placementRun.sleep(motionMs(REWARD_WAVE_STAGGER_MS * i));
      if (!tilePlacementState.active) {
        return;
      }
    }
    await run();
  }));
}

/**
 * THE LAW'S WAVE — what the ENACTED RESOLUTION paid for the SAME cell, after
 * everything the engine itself paid. It reads as a second statement, never as
 * a bigger first one: one breath after the engine's last touchdown, then the
 * law's own payouts in the engine's own order — the same printed icons again
 * (nothing is left to dissolve: the proxies' captured rects are the origins),
 * the same water again, and the GROVES the law itself made pay. Each
 * touchdown releases its own share of the hold, so every counter ticks a
 * second time at the second contact. The waves go in turn, as every payout of
 * one placement does.
 */
async function runLawWave(wave: PlacementLawWave): Promise<void> {
  tilePlacementState.lawWave = true;
  // THE LAW IS THE REACTOR («СРАБАТЫВАНИЕ КАРТЫ», iteration 4 — the owner, 2026-10-27): the wave's rows were DECLARED
  // at the seed, so the law's record is ATTACHED to this scene; its flight brings the law forward — the government's
  // card or a composer's law hero lifted IN ITS PLACE when one stands on screen, else the law's face risen at the
  // stage — reads it for a beat, and every beat below births its chips on the law's printed icons (`originOf`); the
  // neighbours still wake as the cause. No record attached (reduced motion, a reload) → the beats as they were.
  const flight = cardReactionAnswerFlight({rows: [...new Set(lawWaveSpecsOf(wave).map((spec) => railRowKey(spec)))], repeatsTheHost: true});
  const originOf: ReactorOrigin | undefined = flight === undefined ? undefined : (spec) => flight.originOf(spec);
  try {
    await placementRun.sleep(motionMs(LAW_WAVE_BREATH_MS));
    if (!tilePlacementState.active) {
      return;
    }
    await flight?.prepare?.();
    if (!tilePlacementState.active) {
      return;
    }
    // The law repeats the payout WHOLE — a multiplied printed bonus (P74 / TR79) is its beat once per multiple, the
    // counter ticking on every touchdown, as the landing's own wave plays it.
    if (wave.printed.length > 0) {
      await runPrintedBonusPasses(wave.printed, wave.repeats, originOf);
    }
    if (wave.ocean !== undefined && tilePlacementState.active) {
      await runOceanBonusBeat(wave.ocean, undefined, originOf);
    }
    if (wave.greeneries !== undefined && tilePlacementState.active) {
      await runGroveBonusBeat(wave.greeneries, originOf);
    }
  } finally {
    tilePlacementState.lawWave = false;
    // The law settles and recedes on its own clock (the counters' deltas land under the eye first); an aborted scene
    // ends it at once — nothing of the layer's can hang on this transaction.
    flight?.onDone?.();
  }
}

/** The rail rows an enacted law's wave moves, as the scene flies them — the same specs the apply block holds. */
function lawWaveSpecsOf(wave: PlacementLawWave | undefined): Array<ResourceTransferSpec> {
  if (wave === undefined) {
    return [];
  }
  const specs: Array<ResourceTransferSpec> = repeatedSpecs(wave.printed, wave.repeats);
  if (wave.ocean !== undefined) {
    specs.push({channel: 'stock', resource: 'megacredits', amount: wave.ocean.megacredits});
  }
  if (wave.greeneries !== undefined) {
    specs.push({channel: 'stock', resource: 'megacredits', amount: wave.greeneries.megacredits});
    specs.push({channel: 'stock', resource: 'plants', amount: wave.greeneries.plants});
  }
  return specs;
}

/**
 * THE TILE'S SCORE BEAT (TR55 — docs/claude/console/score-cell.md): every share the landing changed in the viewer's
 * score — the city's adjacency, a greenery's point, a card that reads the board — leaves the LANDED TILE as one token
 * and lands on the score cell's ink. The tile is the cause («what counts»), so it is the source; no measurable tile →
 * the shares tick, named.
 */
async function runTileVpBeat(): Promise<void> {
  const rect = hexRect ?? measureBoardHexRect(tilePlacementState.spaceId);
  const centre = rect === undefined ? undefined : {x: rect.x + rect.w / 2, y: rect.y + rect.h / 2};
  await flyVpShares(TILE_VP_OWNER, () => centre, {fromBoard: true, pace: tileRewardTransferPace()});
}

/**
 * THE MOVE'S OWN BEAT (Turmoil Redux TR39 Canyon Carving) — «the ocean I
 * carried paid its rating, and the table answered». The rating token is born
 * at the LANDED tile (the move is what pays it — the parameter never moved, so
 * no scale tells this story) and rides the shared Resource Transfer Framework
 * onto the score cell, which ticks at the touchdown. The table's answer (the
 * Greens' M€ for the step) is released ONE tick-gap after that touchdown: an
 * answer may never tick before its cause, and a beat — not a frame — is what
 * lets the player read two statements. No stage / no rect → both release at
 * once (the honest tick, no flight). Nothing here decides an amount: the
 * server measured both (`TileMoveRewardModel`).
 */
async function runMoveRewardBeat(reward: PendingMoveReward): Promise<void> {
  const releaseReactions = () => reward.reactions.forEach((spec) => releasePanelRewardHold(spec));
  if (reward.rating !== undefined) {
    const tileRect = hexRect ?? measureBoardHexRect(tilePlacementState.spaceId);
    if (tileRect === undefined) {
      flightNotBegun(TILE_MOVE_RATING_STORY, 'not-measured', `the landed tile at ${tilePlacementState.spaceId} could not be measured`);
      releasePanelRewardHold(reward.rating);
    } else {
      const centre = {x: tileRect.x + tileRect.w / 2, y: tileRect.y + tileRect.h / 2};
      await runToldTransfers(TILE_MOVE_RATING_STORY, `at ${tilePlacementState.spaceId}`, {
        specs: [reward.rating],
        source: {point: centre},
        arrival: 'auto',
        pace: tileRewardTransferPace(),
        fromBoard: true,
        onArrive: (spec) => releasePanelRewardHold(spec),
      });
      if (!tilePlacementState.active) {
        releaseReactions();
        return;
      }
      await placementRun.sleep(motionMs(TOUCHDOWN_TICK_GAP_MS));
    }
  }
  releaseReactions();
}

/**
 * «ТАЙЛ ПЛАТИТ КАРТЕ» — handed over at the END of the landing, one record at a
 * time in the engine's order (`runCityPayoutSequence`): the viewer's OWN card
 * rises out of its satellite cell and receives its units — from the
 * neighbouring cities (TR21) or from the tile that just landed (TR30, Pets,
 * Martian Census) — then goes home; another seat's card is not on this screen,
 * so its units fly to that seat's chip. Called right after `finish()` in the
 * SAME synchronous block, so re-seeding the own records' holds (each
 * satellite cell, the table's answer) across the transaction's
 * belt-and-braces clear paints nothing; each scene releases its own (the units
 * when the card lands home, each reaction at its own touchdown), a record the
 * sequence never reached is released at once, and the first scene waits for
 * the scales' story before it starts.
 */
function startCityPayouts(list: ReadonlyArray<PendingCityPayout>, tileRect: TileRect | undefined): void {
  if (tileRect === undefined || consoleReducedMotionActive()) {
    return; // nothing re-seeded: the counters already show the committed truth
  }
  beginPanelRewardHold(ownCityPayoutHolds(list));
  beginPanelVpHold(ownCityPayoutVp(list));
  const ui = conUiScale();
  void runCityPayoutSequence(list.map((item) => {
    // WHAT THIS RECORD's SCENE HAS LET GO — the sequence's release pays only the rest. The rail's holds are counters:
    // a hold taken twice takes ANOTHER record's share, and that record's row ticks before its token lands (a scene that
    // threw midway, then released by the sequence, would have done it).
    const letGo = new Set<string>();
    let vpLetGo = 0;
    const releaseSpec = (spec: ResourceTransferSpec): void => {
      const key = JSON.stringify(spec);
      if (!letGo.has(key)) {
        letGo.add(key);
        releasePanelRewardHold(spec);
      }
    };
    const releaseVp = (points: number): void => {
      vpLetGo += points;
      releasePanelVpHold(points);
    };
    return {
      play: () => item.own ? runCityPayoutBeat({
        payout: item.payout,
        tileRect,
        cardModel: item.cardModel,
        uiScale: ui,
        pace: 1,
        alive: () => true,
        releaseCard: () => releaseSpec(cityPayoutHoldSpec(item.payout)),
        releaseReaction: (spec) => releaseSpec(spec),
        vpSteps: item.vpSteps,
        releaseVp,
      }) : runRemoteCityPayoutBeat({
        payout: item.payout,
        tileRect,
        uiScale: ui,
        seat: item.payout.color,
      }),
      release: () => {
        ownCityPayoutHolds([item]).forEach(releaseSpec);
        const rest = ownCityPayoutVp([item]) - vpLetGo;
        if (rest > 0) {
          releaseVp(rest);
        }
      },
    };
  }));
}

/**
 * The GROVE ADJACENCY beat — "I built next to a grove, so THAT grove paid me".
 *
 * The choreography is SHARED with the water's (`adjacencyPayoutBeat.ts`): one
 * physical statement, the canopy's material, two chips per payer. This is the
 * tile scene's half of the contract — its rect, its liveness, its hold release
 * (ONE aggregated release per resource, so each counter announces its whole
 * share once the last chip has physically arrived).
 */
async function runGroveBonusBeat(bonus: GreeneryAdjacencyBonusModel, originOf?: ReactorOrigin): Promise<void> {
  const releaseAll = () => {
    releasePanelRewardHold({channel: 'stock', resource: 'megacredits', amount: bonus.megacredits});
    releasePanelRewardHold({channel: 'stock', resource: 'plants', amount: bonus.plants});
  };
  const tileRect = hexRect ?? measureBoardHexRect(tilePlacementState.spaceId);
  if (tileRect === undefined) {
    groveNotShown(`the landed tile at ${tilePlacementState.spaceId} could not be measured`);
    releaseAll();
    return;
  }
  await runGreeneryAdjacencyBeat({
    bonus,
    tileRect,
    uiScale: conUiScale(),
    pace: tileRewardTransferPace(),
    alive: () => tilePlacementState.active,
    release: releaseAll,
    originOf,
  });
}

/**
 * How long ONE pass of the printed icons may stand before it is called lost — far past its breath and its wave, whose
 * touchdowns the transfer framework guarantees by their own budget (a few seconds). A ceiling: never shrunk by a faster
 * motion setting.
 */
const PRINTED_PASS_CEILING_MS = 15000;

/**
 * THE CELL'S PRINTED ICONS, ONCE PER MULTIPLE (TR79's doubled first city; a law that repeats the payout — P74 / TR79):
 * the printed beat played once per pass, the counter ticking on every touchdown. EACH PASS IS A RUN OF THE PLACEMENT's
 * (`task:tile-placement:printed bonus pass <n>`), its beat a wait of that run: whatever ends the placement ends the
 * pass, and a pass that THROWS is its run's failed end, said once by the kernel — the landing goes on to its next beat
 * and to its end (`finish`). A throw used to reject the whole reward beat: `endTilePlacement` never reached `finish`,
 * the placement stood `rewarding` under its blocking hold until the hold registry's ceiling ran its abort, and the throw
 * reached nobody (an unhandled rejection). A pass past `PRINTED_PASS_CEILING_MS` is said once (`[flow] bound …`) and
 * the landing goes on: what it still holds snaps to the truth at the landing's end (`clearPanelRewardHold`).
 */
async function runPrintedBonusPasses(bonuses: ReadonlyArray<PlacementBonus>, repeats: number, originOf?: ReactorOrigin): Promise<void> {
  const placement = placementRun.scope;
  for (let n = 1; n <= repeats && placement !== undefined && placementRun.scope === placement; n++) {
    await placement.run(`tile-placement:printed bonus pass ${n}`, async (pass) => {
      const played = await pass.wait(settled(`the cell's printed icons, pass ${n} of ${repeats}`, runPrintedBonusBeat(bonuses, pass, originOf), 'motion'),
        {bound: {ms: motionCeilingMs(PRINTED_PASS_CEILING_MS)}});
      if (played.status === 'met' && !played.value.ok) {
        throw played.value.error; // the pass's failed end — said once by the kernel
      }
    });
  }
}

/**
 * The PRINTED-BONUS beat (the cell's own icons) — one pass of it (`runPrintedBonusPasses`), its breath a wait of that
 * pass.
 */
async function runPrintedBonusBeat(bonuses: ReadonlyArray<PlacementBonus>, pass: FlowScope, originOf?: ReactorOrigin): Promise<void> {
  const els = stage?.els();
  const ui = conUiScale();
  const hoverPx = Math.round(BONUS_HOVER_PX * ui);
  // The icons ALREADY hover over the seated tile (displaced during the
  // approach) — each chip is born exactly at its hover point, and the icon
  // dissolves under it on the same wave stagger (the handoff): one
  // continuous printed-icon → physical-chip materialization.
  const origins: Array<TransferPoint | undefined> = bonuses.map((b) => {
    const proxy = tilePlacementState.bonusProxies.find((p) => p.id === b.bonusIndex);
    if (proxy === undefined) {
      return hexRect !== undefined ?
        {x: hexRect.x + hexRect.w / 2, y: hexRect.y + hexRect.h / 2 - hoverPx} : undefined;
    }
    return {x: proxy.rect.x + proxy.rect.w / 2, y: proxy.rect.y + proxy.rect.h / 2 - hoverPx};
  });
  // One calm breath: the player reads the bonuses hovering over the placed
  // tile (the commit just ticked the non-held metrics), then the wave goes.
  if (!await pass.sleep(motionMs(BONUS_HANDOFF_BREATH_MS)) || !tilePlacementState.active) {
    return;
  }
  if (els !== undefined && bonusesHovering) {
    playBonusHandoff(els.bonusIcons, {count: bonuses.length});
  }
  // THE LAW'S OWN FACE as the birth place (iteration 4 — a law that pays the printed bonuses AGAIN): every chip off
  // the law's printed icons, or the beat as it was (the icons' hover points over the tile).
  const reactorEnds = originOf === undefined ? undefined : bonuses.map((b) => originOf(b.spec));
  const fromReactor = reactorEnds !== undefined && reactorEnds.every((e) => e !== undefined);
  await runToldTransfers(TILE_BONUS_STORY, `${bonuses.map((b) => railRowKey(b.spec)).join(', ')} at ${tilePlacementState.spaceId}`, {
    specs: bonuses.map((b) => b.spec),
    origins: fromReactor ? reactorEnds : origins,
    source: fromReactor ? {} : {point: hexRect !== undefined ?
      {x: hexRect.x + hexRect.w / 2, y: hexRect.y + hexRect.h / 2} : undefined},
    arrival: 'auto',
    pace: tileRewardTransferPace(),
    fromBoard: !fromReactor,
    onArrive: (spec) => releasePanelRewardHold(spec),
  });
}

/**
 * The OCEAN ADJACENCY beat — "I built next to water, so THAT water paid me".
 *
 * The choreography itself is SHARED (`adjacencyPayoutBeat.ts`): the very same
 * water pays a Mars Nomads camp that merely MOVES onto the cell, so the two
 * scenes must play one animation, not two dialects of it. This is the tile
 * scene's half of the contract — its rect, its liveness, its hold release.
 */
async function runOceanBonusBeat(bonus: OceanAdjacencyBonusModel, breathMs?: number, originOf?: ReactorOrigin): Promise<void> {
  const tileRect = hexRect ?? measureBoardHexRect(tilePlacementState.spaceId);
  if (tileRect === undefined) {
    releasePanelRewardHold({channel: 'stock', resource: 'megacredits', amount: bonus.megacredits});
    return;
  }
  await runOceanAdjacencyBeat({
    bonus,
    tileRect,
    uiScale: conUiScale(),
    pace: tileRewardTransferPace(),
    alive: () => tilePlacementState.active,
    breathMs,
    originOf,
    // ONE aggregated release: the counter moves after the money has physically
    // arrived and announces «+2/+4/+6 M€» once — the individual sources are
    // told by the coins themselves.
    release: () => releasePanelRewardHold(
      {channel: 'stock', resource: 'megacredits', amount: bonus.megacredits}),
  });
}

/**
 * The ARES ADJACENCY beat — "the neighbourhood answers the new tile".
 *
 * The server already granted everything and already named WHICH tile paid
 * WHAT to WHOM (`AresAdjacencyGrantModel`); this only stages the viewer's
 * own flights. Per paying tile: the shared edge WAKES (the same shoreline
 * pulse language as the ocean beat, in the tile's warm register — printed
 * infrastructure answering, not water), and the chip is born just inside
 * that tile, riding the shared Resource Transfer Framework onto the exact
 * panel zone — stock rows, or the single eligible card for an animal /
 * microbe. Each chip's touchdown releases its own metric.
 *
 * Degrades honestly at every step: an unmeasurable source tile flies its
 * chip from the placed tile itself; no stage at all releases the holds and
 * the reward is announced by its delta chips alone.
 */
async function runAresAdjacencyBeat(flights: ReadonlyArray<AresAdjacencyFlight>, breathMs?: number): Promise<void> {
  const releaseAll = () => flights.forEach((f) => releasePanelRewardHold(f.spec));
  const ui = conUiScale();
  const tileRect = hexRect ?? measureBoardHexRect(tilePlacementState.spaceId);
  const notShown = (reason: 'not-measured' | 'host-gone', what: string) =>
    flightNotBegun(TILE_ADJACENCY_STORY, reason, `${flights.map((f) => railRowKey(f.spec)).join(', ')} at ${tilePlacementState.spaceId} — ${what}`, flights.length);
  if (tileRect === undefined || typeof document === 'undefined') {
    notShown('not-measured', 'the landed tile could not be measured');
    releaseAll();
    return;
  }
  // One wave stagger for pulses AND chips — index-aligned per FLIGHT, so a
  // tile's wake and its chip always share a launch beat (both sides carry
  // the same concurrent pace, or the wakes would outlive their chips).
  const pace = tileRewardTransferPace();
  const delays = flights.map((_, i) => Math.round(motionMs(transferWaveDelayMs(i, flights.length)) * pace));
  const lift = Math.round(OCEAN_COIN_LIFT_PX * ui);
  const wakes: Array<AresSourceWake> = [];
  const pulseDelays: Array<number> = [];
  const origins: Array<TransferPoint | undefined> = flights.map((f, i) => {
    const rect = measureBoardHexRect(f.sourceSpaceId);
    if (rect === undefined) {
      return undefined; // chip falls back to the placed tile — money never lost
    }
    wakes.push({
      id: i,
      at: oceanEdgePoint(rect, tileRect, OCEAN_COIN_T, lift),
      pulseAt: oceanEdgePoint(rect, tileRect, OCEAN_PULSE_T),
      pulseSize: Math.round(rect.w * 0.66),
      shore: oceanShoreDirection(rect, tileRect),
      drift: Math.round(rect.w * OCEAN_PULSE_DRIFT),
    });
    pulseDelays.push(delays[i]);
    return oceanEdgePoint(rect, tileRect, OCEAN_COIN_T, lift);
  });

  // One calm breath after the previous beat, then the neighbourhood answers (a member of the ONE wave: its stagger).
  await placementRun.sleep(motionMs(breathMs ?? OCEAN_BEAT_BREATH_MS));
  if (!tilePlacementState.active) {
    notShown('host-gone', 'the landing was over before its neighbours answered');
    releaseAll();
    return;
  }
  tilePlacementState.aresSources = wakes;
  await nextTick(); // the layer mounts the wake pulses
  const els = stage?.els();
  if (els !== undefined && els.aresPulses.length === wakes.length && wakes.length > 0) {
    playAresSourcePulses(els.aresPulses, {
      delays: pulseDelays,
      shores: wakes.map((w) => w.shore),
      drifts: wakes.map((w) => w.drift),
      pulseMs: motionMs(OCEAN_PULSE_MS),
    });
    await placementRun.sleep(Math.round(motionMs(ARES_WAVE_LEAD_MS) * pace));
    if (!tilePlacementState.active) {
      tilePlacementState.aresSources = [];
      notShown('host-gone', 'the landing was over before its neighbours answered');
      releaseAll();
      return;
    }
  }
  await runToldTransfers(TILE_ADJACENCY_STORY, `${flights.map((f) => railRowKey(f.spec)).join(', ')} at ${tilePlacementState.spaceId}`, {
    specs: flights.map((f) => f.spec),
    origins,
    source: {point: {x: tileRect.x + tileRect.w / 2, y: tileRect.y + tileRect.h / 2}},
    arrival: 'auto',
    pace,
    fromBoard: true,
    onArrive: (spec) => releasePanelRewardHold(spec),
  });
  tilePlacementState.aresSources = [];
}

/**
 * ABORT — refused placement, network failure, safety timer, unmount. Drops
 * the stage, the pending bonuses and any seeded hold; frees the commit
 * gate; flags `failed` for one flush. The board itself was never touched
 * before server proof, so there is nothing to restore.
 */
export function abortTilePlacement(): void {
  if (!tilePlacementState.active && !runResolve.armed) {
    return;
  }
  clearTimers();
  const els = stage?.els();
  if (els !== undefined) {
    killTileTweens(els);
  }
  abortResourceTransfers();
  abortOceanBeat(); // …and the shared water beat this placement may have staged
  abortGroveBeat(); // …and the groves the law made pay
  if (cityPayoutState.mode === 'own') {
    abortCityPayoutBeat(); // …and the cities that paid the card (TR21)
  }
  releaseVpShares(TILE_VP_OWNER, {untold: {reason: 'host-gone', what: 'the landing was aborted'}});
  dropVpClaim(TILE_VP_OWNER);
  clearPanelRewardHold();
  // …the price's departure holds went with it (the row returns to the truth — a refused placement paid nothing).
  priceDepartures.length = 0;
  armedPrice = undefined;
  pendingPrice = undefined;
  restoreHeldBonuses(); // the printed icons un-blank — the field is intact
  // …and a removal caught mid-lift puts the doomed tile back: the server may
  // have refused the placement, in which case that tile is still standing.
  releaseClearedCell();
  if (cubeHeld) {
    // The tile was already painted when the cube was held — show the cube
    // at rest (no drop beat) rather than leaving it stranded invisible.
    cubeHeld = false;
    restCubeForHeroPlacement(tilePlacementState.spaceId as SpaceId);
  }
  bonusesHovering = false;
  bonusHoldSeeded = false;
  pendingBonuses = [];
  pendingOceanBonus = undefined;
  pendingAresFlights = [];
  pendingLawWave = undefined;
  pendingMoveReward = undefined;
  pendingCityPayouts = [];
  tilePlacementState.lawWave = false;
  hexRect = undefined;
  armedReplacing = false;
  armedStacking = false;
  // A cell caught mid-load must not be left «loading» (its counter would lie) or «contact» (its jolt would replay).
  clearStackScene();
  // …and a move caught mid-carry leaves no state of its own behind (the source's release, its surfacing icons).
  clearMoveScene();
  tilePlacementState.stack = undefined;
  tilePlacementState.phase = 'failed';
  tilePlacementState.bonusProxies = [];
  tilePlacementState.aresSources = [];
  freeRunGate();
  placementRun.end({how: 'cancelled', reason: 'the placement was aborted'});
  void nextTick(() => {
    if (tilePlacementState.phase === 'failed') {
      tilePlacementState.phase = 'idle';
      tilePlacementState.spaceId = '';
      tilePlacementState.tileType = undefined;
      tilePlacementState.coveredTile = undefined;
      tilePlacementState.departingTile = undefined;
      tilePlacementState.departingCube = undefined;
    }
  });
}

function finish(): void {
  clearTimers();
  // The score cell's shares this landing held and did not fly tick now, named (TR55).
  releaseVpShares(TILE_VP_OWNER, {untold: {reason: 'interrupted', what: 'the landing ended before its score beat'}});
  dropVpClaim(TILE_VP_OWNER);
  clearPanelRewardHold(); // safety — the reward beat leaves it empty
  priceDepartures.length = 0;
  armedPrice = undefined;
  pendingPrice = undefined;
  // Un-blank the printed icons: the placed tile's art covers them on the
  // real board anyway (same as every pre-existing tile) — invisible swap.
  restoreHeldBonuses();
  // Belt-and-braces: the removal window normally closes at the handoff paint.
  releaseClearedCell();
  if (cubeHeld) {
    // Belt-and-braces: the drop normally fires at the proxy handoff.
    cubeHeld = false;
    dropCubeForHeroPlacement(tilePlacementState.spaceId as SpaceId);
  }
  bonusesHovering = false;
  bonusHoldSeeded = false;
  pendingBonuses = [];
  pendingOceanBonus = undefined;
  pendingAresFlights = [];
  pendingLawWave = undefined;
  pendingMoveReward = undefined;
  pendingCityPayouts = [];
  tilePlacementState.lawWave = false;
  hexRect = undefined;
  armedReplacing = false;
  armedStacking = false;
  // The tier has settled: the cell's contact state (the tick, the jolt) has played — release it.
  clearStackScene();
  // …and so has a move's source (the counter's tick down, the base's return, the surfaced icons).
  clearMoveScene();
  tilePlacementState.stack = undefined;
  tilePlacementState.phase = 'done';
  tilePlacementState.bonusProxies = [];
  tilePlacementState.aresSources = [];
  placementRun.end();
  void nextTick(() => {
    if (tilePlacementState.phase === 'done') {
      tilePlacementState.phase = 'idle';
      tilePlacementState.spaceId = '';
      tilePlacementState.tileType = undefined;
      tilePlacementState.coveredTile = undefined;
      tilePlacementState.departingTile = undefined;
      tilePlacementState.departingCube = undefined;
    }
  });
}

// ── internals ───────────────────────────────────────────────────────────────

/** The neutral table-edge supply every OWN placement source shares (the
 *  same bottom-centre geography as the sale terminal / the player zone).
 *  Exported for the remote scene's "own tile without a SelectSpace" case
 *  (an auto-placed reserved-slot city) — same departure, same provenance. */
export function tableSupplyPoint(uiScale: number): TransferPoint {
  return {
    x: window.innerWidth / 2,
    y: window.innerHeight - Math.round(96 * uiScale),
  };
}

function escapeId(id: string): string {
  return typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ?
    CSS.escape(id) : id.replace(/"/g, '\\"');
}

/** The armed cell's printed-icon container (present only while the cell
 *  reads as empty — an occupied cell renders no bonuses at all). */
function bonusContainerEl(): HTMLElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  return document.querySelector<HTMLElement>(
    `.board-space[data_space_id="${escapeId(tilePlacementState.spaceId)}"] .board-space-bonuses`);
}

/** Blank the REAL printed-icon container the same synchronous turn the
 *  proxies stand over it (the shared `con-deal-hold` swap discipline) —
 *  the takeover is 1:1, never a double vision. */
function holdRealBonuses(): void {
  const el = bonusContainerEl();
  if (el !== null) {
    heldBonusEl = el;
    el.classList.add('con-deal-hold');
  }
}

function restoreHeldBonuses(): void {
  heldBonusEl?.classList.remove('con-deal-hold');
  heldBonusEl = undefined;
}

/**
 * THE REMOVAL WINDOW. `placementRenderState.hiddenTiles` is the board's own
 * "this cell renders WITHOUT its tile graphic, with its placement bonus
 * instead" switch, and this transaction is its ONE owner: it opens the window
 * as the doomed tile's proxy takes over and closes it in the same synchronous
 * turn the replacement paints. (It also silences the generic placement chrome
 * on that cell — `BoardSpaceTile.refreshPlacement` reads the module state
 * directly — so no ring can flash over an apparently-empty hex.)
 */
function holdClearedCell(): void {
  clearedCellHeld = true;
  setPlacementHiddenTiles([tilePlacementState.spaceId as SpaceId]);
}

function releaseClearedCell(): void {
  clearBonusReveal();
  if (!clearedCellHeld) {
    return;
  }
  clearedCellHeld = false;
  clearPlacementHiddenTiles();
}

/** The uncovered bonus SURFACES (one-shot CSS, started partway into the lift
 *  — see `.board-space-bonuses.con-tileplace-reveal`). Applied AFTER the
 *  rects are captured: the keyframe scales the container, and a mid-animation
 *  `getBoundingClientRect` would hand the reward beat a shrunken origin. */
function revealClearedBonuses(delayMs: number): void {
  const el = bonusContainerEl();
  if (el === null) {
    return;
  }
  revealedBonusEl = el;
  el.style.setProperty('--con-tileplace-reveal-delay', `${delayMs}ms`);
  el.classList.add('con-tileplace-reveal');
}

function clearBonusReveal(): void {
  revealedBonusEl?.classList.remove('con-tileplace-reveal');
  revealedBonusEl?.style.removeProperty('--con-tileplace-reveal-delay');
  revealedBonusEl = undefined;
}

/** A MOVE's source: the printed icons of the cell the city left SURFACE under
 *  the lifting tile — the same one-shot as the removal's, on the OTHER cell
 *  (the armed one is the destination). Nobody is paid by them: they are simply
 *  there again. */
function revealVacatedBonuses(spaceId: string, delayMs: number): void {
  if (typeof document === 'undefined') {
    return;
  }
  const el = document.querySelector<HTMLElement>(`.board-space[data_space_id="${escapeId(spaceId)}"] .board-space-bonuses`);
  if (el === null) {
    return;
  }
  vacatedBonusEl = el;
  el.style.setProperty('--con-tileplace-reveal-delay', `${delayMs}ms`);
  el.classList.add('con-tileplace-reveal');
}

/** Everything a move marks outside the armed cell — released at finish, abort and the next arm. */
function clearMoveScene(): void {
  vacatedBonusEl?.classList.remove('con-tileplace-reveal');
  vacatedBonusEl?.style.removeProperty('--con-tileplace-reveal-delay');
  vacatedBonusEl = undefined;
  const move = tilePlacementState.move;
  if (move !== undefined) {
    clearStackRelease(move.from);
  }
  tilePlacementState.move = undefined;
  tilePlacementState.moveDegraded = false;
  moveSourceHex = undefined;
  armedMovedFrom = undefined;
}

/** The live rect of a board hex (post pan/zoom truth) — shared with the
 *  remote-placement scene (consoleRemotePlacement). */
/**
 * The armed hex as it stands NOW: the stored rect while the board is calm and its coordinate space has not moved since
 * the measure; otherwise a bounded wait for a stable board (`waitBoardGeometryStable` — short: the run gate's own
 * safety bounds the scene) and a fresh measure. Never worse than the stored rect — an unmeasurable cell keeps it.
 */
async function settledHexRect(spaceId: string, stored: TileRect): Promise<TileRect> {
  if (boardGeometryStable() && boardSpaceEpoch() === hexRectEpoch) {
    return stored;
  }
  // (A wait of the placement's own run, on the calm verdict's edge — its end takes the wait back.)
  await waitBoardGeometryStable({maxMs: 1200, alive: () => tilePlacementState.active, owner: placementRun.scope});
  const live = measureBoardHexRect(spaceId);
  if (live === undefined) {
    return stored;
  }
  hexRectEpoch = boardSpaceEpoch();
  return live;
}

/** The landing's own re-measure, for the unit suite (it reads the module's measure epoch). */
export function settledHexRectForTest(spaceId: string, stored: TileRect): Promise<TileRect> {
  return settledHexRect(spaceId, stored);
}

/**
 * The armed cell as a transfer END — its element, aimed at its centre. Never a fraction derived from a stored rect:
 * a stale rect against the live element would aim OUTSIDE the cell, which is the very defect the end exists to remove.
 */
function cellEndOf(spaceId: string): TransferEnd | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }
  const el = document.querySelector<HTMLElement>(`.board-space[data_space_id="${escapeId(spaceId)}"]`);
  return el === null ? undefined : {el, fx: 0.5, fy: 0.5};
}

export function measureBoardHexRect(spaceId: string): TileRect | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }
  const el = document.querySelector<HTMLElement>(`.board-space[data_space_id="${escapeId(spaceId)}"]`);
  if (el === null) {
    return undefined;
  }
  const r = el.getBoundingClientRect();
  return r.width > 8 && r.height > 8 ? {x: r.left, y: r.top, w: r.width, h: r.height} : undefined;
}

/** The printed icons' LIVE rects, index-aligned with `space.bonus` (the
 *  board renders one `.board-space-bonus` per entry, in order). Captured
 *  BEFORE the tile covers them — the reward beat replays these positions. */
function captureBonusIcons(spaceId: string, bonuses: ReadonlyArray<PlacementBonus>): Array<BonusProxy> {
  if (typeof document === 'undefined' || bonuses.length === 0) {
    return [];
  }
  const icons = document.querySelectorAll<HTMLElement>(
    `.board-space[data_space_id="${escapeId(spaceId)}"] .board-space-bonus`);
  const out: Array<BonusProxy> = [];
  for (const b of bonuses) {
    if (b.icon === undefined) {
      continue; // no printed sprite (Ares M€) — hex-centre origin fallback
    }
    const el = icons[b.bonusIndex];
    if (el === undefined) {
      continue;
    }
    const r = el.getBoundingClientRect();
    if (r.width > 3 && r.height > 3) {
      out.push({id: b.bonusIndex, icon: b.icon, rect: {x: r.left, y: r.top, w: r.width, h: r.height}});
    }
  }
  return out;
}

function freeRunGate(): void {
  cancelSceneSafety();
  const r = runResolve.take();
  r?.();
}

function clearTimers(): void {
  cancelArmSafety();
  cancelSceneSafety();
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
sessionState('tile-placement', abortTilePlacement, 570);

// A PRESS THAT DID NOT LAND (refused, lost): what this module armed for it unwinds — declared here, run by the
// transport's ordered pass (architecture v2 — PLAN §5 · L1; the number is its place — `unwindUnlandedPress`).
// The tile-placement hero: no tile flies, no bonus is collected.
const pressArm = onPressUnlanded('tile-placement', abortTilePlacement, 130);
