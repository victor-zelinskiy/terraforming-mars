/*
 * tilePlacementModel — PURE, DOM-free vocabulary + math of the console TILE
 * PLACEMENT hero scene: the player's chosen tile physically travels to the
 * picked hex, touches down with mass, and the cell's PRINTED resource
 * bonuses are physically collected — the visible field icons materialize
 * into resource chips and ride the shared Resource Transfer Framework onto
 * the exact left-panel stock zones.
 *
 * Design contract (the premium direction, in one paragraph): after the
 * SERVER confirms the placement, the tile lifts off the table edge (the
 * neutral supply every placement source shares), crosses the board on one
 * confident low arc — big and close to the camera at departure, easing down
 * into the board's scale for the approach — unwinds square, and lands in
 * the exact live hex geometry with a shadow that tightens from hover to
 * contact. The REAL board tile paints silently under the landed proxy
 * (frame-perfect handoff, the project idiom), the commit lands under the
 * PANEL REWARD HOLD, and then the cell's printed icons rise through the
 * placed tile, become physical chips and pay out. A bonus-less cell gets
 * the same landing and NOT ONE extra millisecond.
 *
 * This module owns everything unit-testable: the phase vocabulary, the
 * flight geometry/scale/tilt/shadow profiles, the timing constants, the
 * printed-bonus → transfer extraction (stock resources ONLY — cards keep
 * their own cinematic, everything else rides the ordinary commit), and the
 * targeted silent-preview helper. GSAP lives in tilePlacementDirector; the
 * transaction lifecycle in consoleTilePlacement.
 */

import {Color} from '@/common/Color';
import {SpaceId} from '@/common/Types';
import {SpaceBonus} from '@/common/boards/SpaceBonus';
import {PlacementLawPayoutModel} from '@/common/models/PlacementLawPayoutModel';
import {ResolutionId} from '@/common/parliament/ParliamentTypes';
import {GreeneryAdjacencyBonusModel} from '@/common/models/GreeneryAdjacencyBonusModel';
import {OceanAdjacencyBonusModel} from '@/common/models/OceanAdjacencyBonusModel';
import {SpaceModel} from '@/common/models/SpaceModel';
import {TilePlacementRecordModel} from '@/common/models/TilePlacementRecordModel';
import {TileType, CITY_TILES, HAZARD_TILES} from '@/common/TileType';
import {stackTopTile} from '@/common/boards/cityStack';
import {isHostedSpace} from '@/common/boards/hostedSpaces';
import {ResourceTransferSpec, TransferPoint} from '@/client/console/resourceTransfer/resourceTransferModel';

/**
 * The explicit, observable lifecycle of ONE placement transaction:
 *  - the flight NEVER starts before the server proved the tile landed on
 *    the armed space (`approaching` implies server success);
 *  - the real board tile paints (silently) only at `landed` — under the
 *    settled proxy, never beside it;
 *  - the playerView commit happens between `landed` and `rewarding`, under
 *    the panel reward hold, so the printed bonuses' delta chips fire only
 *    when their chips physically arrive;
 *  - a bonus-less placement goes `landed` → `done` with no reward beat.
 */
export type TilePlacementPhase =
  | 'idle'
  | 'armed' // space pick submitted — nothing visual yet
  | 'departing' // remove-and-replace: the doomed tile lifts off the cell
  | 'moving' // a MOVE: the one proxy carries the city from its cell to the armed one
  | 'paying' // the placement's own PRICE leaves the rail for the cell (PL-306 — a greenery bought with plants)
  | 'approaching' // server success proven; the tile flies to the hex
  | 'landed' // touchdown + settle done; real tile painted under the proxy
  | 'rewarding' // post-commit: printed bonuses materialize + pay out
  | 'done'
  | 'failed'; // refused placement / stall — transaction unwound, zero trace

/** Timings (ms @ motion scale 1). The landing reads in ≈0.75 s; a bonus
 *  cell adds a compact ≈0.8–1.0 s reward beat, a bare cell adds NOTHING. */
export const TILE_FLIGHT_MS = 520;
export const TILE_SETTLE_MS = 150;
/** The touch confirmation (surface brightness + shadow snap) overlaps the
 *  settle — a beat INSIDE the landing, never an extra pause. */
export const TILE_TOUCH_MS = 180;
/** Reduced motion: one short controlled transition (the console 160 ms cap
 *  convention), same commit semantics. Raw ms — never preset-scaled. */
export const TILE_REDUCED_MS = 160;
/** A submit the server never answers can't strand the scene (arm net). */
export const TILE_ARM_SAFETY_MS = 12000;

/**
 * The printed bonuses are DISPLACED UPWARD by the arriving tile — the
 * "card revealed from under the tile" beat: the icon proxies seamlessly
 * replace the printed icons (same rects, same sprites), rise off the
 * surface WHILE the tile descends into the hex (the tile slides UNDER
 * them — a bonus is never covered and never pops out from beneath), hover
 * over the seated tile through the commit, and hand off to their chips.
 */
/** When the rise starts, as a fraction of the flight (the tile is already
 *  descending into the hex — the displacement reads as caused by it). */
export const BONUS_PRELIFT_START_T = 0.52;
/** The rise duration (finishes ≈ at touchdown — guard-tested). */
export const BONUS_RISE_MS = 240;
/** The hover height over the seated tile (px @ uiScale 1). */
export const BONUS_HOVER_PX = 14;
/** The breath between the commit and the chip wave — the player reads the
 *  hovering bonuses over the placed tile for one calm beat. */
export const BONUS_HANDOFF_BREATH_MS = 90;

/**
 * OCEAN ADJACENCY — "I built next to water, so THAT water paid me".
 *
 * A second, self-contained reward beat that runs AFTER the printed-bonus one
 * (never on top of it): each ocean the server says paid (`lastOceanBonus`)
 * wakes locally at the shore it shares with the new tile, condenses ONE M€
 * coin out of that light, and hands it to the shared Resource Transfer
 * Framework — one ocean, one coin, always. The flight, the halo, the touchdown
 * and the delta chip are the framework's, unchanged; only this entrance is new.
 */
/** The water's response at the shared shore (glow + expanding ring). */
export const OCEAN_PULSE_MS = 300;
/** How far into the pulse the coin starts condensing out of the lit water. */
export const OCEAN_COIN_LEAD_MS = 120;
/** Condensation → contour → gold mass → numeral + sheen (the whole birth). */
export const OCEAN_COIN_FORM_MS = 420;
/** The calm breath before the water wakes (after the tile — or the printed
 *  bonuses — has settled). The cause is read before the consequence starts. */
export const OCEAN_BEAT_BREATH_MS = 140;
/** The pause between the engine's last touchdown and the LAW's first chip —
 *  long enough to read as a SECOND statement about the same cell, short
 *  enough to stay one beat of the same placement. */
export const LAW_WAVE_BREATH_MS = 320;
/** Coin float above the water surface at birth (px @ uiScale 1). */
export const OCEAN_COIN_LIFT_PX = 12;
/** Number of condensation particles per coin — a hint of matter, not confetti. */
export const OCEAN_COIN_SPARKS = 6;

/**
 * Where along the ocean→tile axis a coin is BORN: 0 = the ocean's centre,
 * 0.5 = the shared border (the midpoint between two adjacent hex centres).
 * Kept inside the water so the coin visually BELONGS to the ocean and never
 * overlaps the tile that was just placed.
 */
export const OCEAN_COIN_T = 0.30;
/** Where the water's own response is centred — nearer the shared shore. */
export const OCEAN_PULSE_T = 0.40;
/** How far back INTO the ocean the pulse's light starts before sliding to the
 *  shore (as a fraction of the ocean hex width) — the directional sheen. */
export const OCEAN_PULSE_DRIFT = 0.22;

/** When the ocean beat's transfer wave launches, relative to the beat's start:
 *  the first coin has just finished forming. Later coins ride the SAME per-index
 *  stagger as the wave itself, so every chip is born on its own finished coin. */
export function oceanWaveLeadMs(): number {
  return OCEAN_COIN_LEAD_MS + OCEAN_COIN_FORM_MS;
}

/**
 * OCEAN COVER SPLASH — a tile landing ON the water (Ocean City and family).
 * The sea acknowledges the mass: one ring opens from under the seated tile
 * and a soft wash brightens the shoreline, then everything settles. Calm,
 * transform/opacity only, and strictly one-shot.
 */
export const OCEAN_SPLASH_MS = 460;

/**
 * A point on the segment from the OCEAN's centre toward the placed tile's
 * centre, at fraction `t`, lifted `liftPx` off the surface.
 *
 * Everything is viewport space (both rects come from `getBoundingClientRect`),
 * so board pan/zoom, the `--board-scale` transform and the TV `--con-ui-scale`
 * are already baked in — there is no second coordinate system to keep in sync.
 * Degenerate input (coincident centres) degrades to the ocean's own centre.
 */
export function oceanEdgePoint(ocean: TileRect, tile: TileRect, t: number, liftPx = 0): TransferPoint {
  const ox = ocean.x + ocean.w / 2;
  const oy = ocean.y + ocean.h / 2;
  const dx = (tile.x + tile.w / 2) - ox;
  const dy = (tile.y + tile.h / 2) - oy;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) {
    return {x: ox, y: oy - liftPx};
  }
  return {x: ox + dx * t, y: oy + dy * t - liftPx};
}

/** The unit vector ocean → tile (the shore direction), for the pulse's drift. */
export function oceanShoreDirection(ocean: TileRect, tile: TileRect): TransferPoint {
  const dx = (tile.x + tile.w / 2) - (ocean.x + ocean.w / 2);
  const dy = (tile.y + tile.h / 2) - (ocean.y + ocean.h / 2);
  const dist = Math.hypot(dx, dy);
  return dist < 1 ? {x: 0, y: -1} : {x: dx / dist, y: dy / dist};
}

/**
 * The transfer manifest of an ocean payout: ONE `perOcean` M€ spec per paying
 * ocean — never merged into a single fat chip, because the whole point is that
 * the player sees each ocean contribute its own share. (The DELTA CHIP is
 * aggregated separately, by releasing the panel hold once at the last
 * touchdown — see `consoleTilePlacement.runOceanBonusBeat`.)
 */
export function oceanTransferSpecs(count: number, perOcean: number): Array<ResourceTransferSpec> {
  const out: Array<ResourceTransferSpec> = [];
  for (let i = 0; i < count; i++) {
    out.push({channel: 'stock', resource: 'megacredits', amount: perOcean});
  }
  return out;
}

/**
 * TILE DEPARTURE — the opening beat of a REMOVE-AND-REPLACE placement
 * ("remove 1 of your greenery tiles and place a city there": Kaguya Tech on
 * Mars, Lunar Mine Urbanization on the Moon).
 *
 * The card does two physical things to ONE cell, so the scene shows two: the
 * standing tile is UNSEATED — it releases from the surface, rises off the
 * plane toward the camera with its thickness edge decompressing (the exact
 * inverse of the landing's contact squash), tips a little as it clears, and
 * fades out on its way — and the cell it leaves behind is a bare hex with its
 * PRINTED BONUS surfacing, which is precisely what the player is about to be
 * paid ("gain placement bonuses as usual"). Only then does the ordinary
 * flight bring the new tile in, and the ordinary reward beat pays those very
 * icons. Nothing about the arrival is special-cased: the removal is a
 * PREFIX, not a second dialect of landing.
 */
/** The lift-off (the whole unseating reads inside it). */
export const TILE_DEPART_MS = 380;
/** How far the tile rises, as a fraction of the hex height — proportional,
 *  so it survives board zoom and every display profile (never fixed px). */
export const TILE_DEPART_LIFT = 0.62;
/** …growing as it comes toward the camera (mirrors the arrival's cruise). */
export const TILE_DEPART_SCALE = 1.16;
/** …with a small carried tip, the mirror of the landing's unwinding tilt. */
export const TILE_DEPART_TILT_DEG = -4.5;
/** Where in the lift the tile starts to fade (it clears the cell first). */
export const TILE_DEPART_FADE_T = 0.42;
/** When the emptied cell's printed bonus starts surfacing, as a fraction of
 *  the lift — early enough to read as UNCOVERED BY the departure, late
 *  enough that the tile is no longer sitting on top of it. */
export const TILE_DEPART_REVEAL_T = 0.34;
/** The bonus reveal's own duration (the CSS one-shot mirrors this). */
export const TILE_DEPART_REVEAL_MS = 280;
/** One calm breath on the cleared cell — the player reads WHAT the removal
 *  uncovered before the replacement tile starts its approach. */
export const TILE_DEPART_BREATH_MS = 130;

/** The departing tile's lift in px for a live hex — proportional to the hex
 *  itself (post pan/zoom truth), with a floor so a tiny board still reads. */
export function departureLiftPx(hex: TileRect): number {
  return Math.max(16, Math.round(hex.h * TILE_DEPART_LIFT));
}

/**
 * THE CITY TIER — the THIRD legal case of the arm (Turmoil Redux — Skyscrapers:
 * «a city tile placed on top of your existing city»). The prompt DECLARES it
 * (`placementType: 'city-tier'`), so `verifyPlacement` may read a same-tile
 * diff whose STACK grew by one as a placement; without the declaration a
 * height change is refused exactly like any unexplained tile→tile change.
 *
 * The scene is NOT the ordinary landing: a tier arrives like a block on a
 * crane — it swings over the site with its horizontal speed dying out, HANGS
 * for a breath while the base takes the load (the real cell reacts:
 * `cityStackScene`), then comes STRAIGHT DOWN onto the top of the stack.
 * Contact is dense and short (the thickness compresses, one dust ring around
 * the hex, one micro-jolt of the whole cell), the counter ticks «1 → 2» IN
 * THAT FRAME (the real tile paints at the touchdown), and the dust settles
 * while the seam under the new tier shows. No printed bonus, no adjacency,
 * no reward beat — the dossier said so before the press, the sitting's
 * receipt says so after.
 */
/** Supply → the hover point over the site: the swing, decelerating. */
export const TIER_APPROACH_MS = 380;
/** The tier hangs; the base takes the load (the real cell's own beat). */
export const TIER_HOVER_MS = 130;
/** The vertical descent onto the stack — a crane, not a drop. */
export const TIER_DESCENT_MS = 360;
/** The contact: compression + the surface-acceptance pass, inside the settle window. */
export const TIER_CONTACT_MS = 160;
/** The dust ring's whole life (burst → fall → gone). */
export const TIER_DUST_MS = 460;
/** After the touchdown: the dust falls, the seam shows, the cube drops onto the new top. */
export const TIER_SETTLE_MS = 220;
/** How high over the LANDING the tier hangs, as a fraction of the landing rect's height. */
export const TIER_HOVER_LIFT = 0.95;
/** The carried scale while it swings in and hangs (close to the camera, then lowered INTO the board's scale). */
export const TIER_CRUISE_SCALE = 1.14;
/** Dust motes around the hex perimeter — a burst, not confetti. */
export const TIER_DUST_MOTES = 8;
/**
 * THE STACK'S OWN GEOMETRY, mirrored from `board.less` (`@stack-step` /
 * `@stack-scale`): a stacked cell scales its whole pile to fit the hex and
 * lifts the top tile one step per lower tier. The landing rect of a tier is
 * therefore NOT the hex — it is where the board will paint the new top tile.
 * ⚠ Change one, change both.
 */
export const STACK_STEP_PX = 3.5;
export const STACK_SCALE = 0.86;
/** The DRY beat (`board-stack-dry`, board.less): a city whose water left from under it settles from the rung to the
 *  ground — the JS mirror of the keyframe's duration, so the cover on the flight layer descends in step with it. */
export const STACK_DRY_MS = 260;

/**
 * THE COVER OF THE PIECE THAT STAYS (TR44 — the water leaving from UNDER a city). The board paints the city, but the
 * flight layer paints the water's proxy above the board, so without a cover the water would surface THROUGH the city
 * for the lift. The cover is the city painted once more on the flight layer: born 1:1 over the city's rung, it settles
 * to the ground in step with the real tier's dry beat and is hidden the moment the water has cleared the hex (the real
 * city underneath is then identical). It never travels.
 */
export function coverDescentPlan(hex: TileRect): {from: TileRect, to: TileRect, ms: number} {
  return {from: stackLandingRect(hex, 2), to: hex, ms: STACK_DRY_MS};
}
/** The board cell's authored height (board px) — the step scales with the live hex. */
const BOARD_HEX_H_PX = 51;

/** Where the board paints the TOP tile of a stack of `tiers` on the live hex `hex` — the tier's landing rect. */
export function stackLandingRect(hex: TileRect, tiers: number): TileRect {
  const w = hex.w * STACK_SCALE;
  const h = hex.h * STACK_SCALE;
  const step = STACK_STEP_PX * (hex.h / BOARD_HEX_H_PX);
  return {
    x: hex.x + (hex.w - w) / 2,
    y: hex.y + (hex.h - h) / 2 - step * Math.max(0, Math.min(3, tiers) - 1),
    w,
    h,
  };
}

/** The point the tier HANGS at before the descent: straight above the landing's centre. */
export function tierHoverPoint(landing: TileRect): TransferPoint {
  return {x: landing.x + landing.w / 2, y: landing.y + landing.h / 2 - landing.h * TIER_HOVER_LIFT};
}

/** The tier's scale through the DESCENT (q 0..1): from the carried size down to exactly 1 at contact — monotone. */
export function tierDescentScaleAt(q: number): number {
  const k = clamp(0, 1, q);
  return TIER_CRUISE_SCALE - (TIER_CRUISE_SCALE - 1) * easeInOut(k);
}

/** A dust mote's burst vector around the hex: deterministic angles, alternating reach so the ring never reads as a stamp. */
export function dustMoteVector(i: number, count: number, hexW: number): {dx: number, dy: number, rise: number} {
  const angle = (i / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
  const reach = hexW * (i % 2 === 0 ? 0.42 : 0.3);
  return {dx: Math.cos(angle) * reach, dy: Math.sin(angle) * reach * 0.55, rise: hexW * 0.08};
}

/**
 * THE MOVE — the FOURTH legal case of the arm (Turmoil Redux — TR14
 * Re-settlement: «remove your city tile on Mars and place it on an ADJACENT
 * space»). The pick DECLARES it (it names the city that moves — `movedFrom`),
 * so `verifyPlacement` may read exactly that PAIR of diffs — the city left A,
 * a city of the same owner stands on B — as ONE relocation; an undeclared
 * pair is refused like any other unexplained change.
 *
 * A move is neither a landing nor a departure and it borrows neither's
 * signature: the tile does not arrive «from the table», and it never tilts or
 * dissolves the way a tile that LEAVES THE GAME does. ONE proxy is born 1:1
 * over the real tile on A and stays level and material the whole way:
 *
 *   LIFT     0 → 200    straight up (≈ 10 board px), scale 1 → 1.08; the bare
 *                       hex of A surfaces under it with its printed bonus;
 *   CARRY    200 → 620  one low arc across the shared edge to B, in-out; the
 *                       ground shadow follows a touch behind; A settles once
 *                       (`--vacated`) when the tile has cleared its contour;
 *                       B's printed icons pre-lift as for any landing;
 *   LANDING  620 → 770  lowered into the board's scale, the shadow tightens to
 *                       contact, the landing's own settle (no bounce); the
 *                       real tile paints UNDER the proxy and the proxy is gone
 *                       the next frame — the owner cube rode the tile.
 *
 * A STACK source is «the crane, reversed» — the mirror of the tier's landing:
 * the proxy is the TOP TIER in its lifted rect (`stackLandingRect`), the lift
 * is strictly vertical, and the real cell answers through `cityStackScene`.
 */
/** The lift off A (the bare hex surfaces under it). */
export const MOVE_LIFT_MS = 200;
/** The carry across the shared edge. */
export const MOVE_CARRY_MS = 420;
/** The lowering onto B + the contact settle. */
export const MOVE_LAND_MS = 150;
/** The lift's height in BOARD px (the cell is authored 46×51) — it rides the live hex's scale. */
export const MOVE_LIFT_PX = 10;
/** The carried scale: lifted off the plane — never «picked up to the camera». */
export const MOVE_CARRY_SCALE = 1.08;
/** How much higher than the lift the arc's apex rides, as a fraction of the hex height — a LOW arc. */
export const MOVE_ARC_RISE = 0.14;
/** Where in the carry the tile has cleared A's contour: the vacated cell settles once. */
export const MOVE_VACATED_T = 0.35;
/** How far behind the tile its ground shadow travels, as a share of the carry. */
export const MOVE_SHADOW_LAG = 0.08;
/** The lowering's share of the landing window; the rest is the contact settle. */
export const MOVE_DESCENT_T = 0.6;

/** The whole relocation, lift to rest (ms @ motion scale 1). */
export function moveSceneMs(): number {
  return MOVE_LIFT_MS + MOVE_CARRY_MS + MOVE_LAND_MS;
}

/** The rect a move STARTS from: the hex itself — or, for a stack, where the board paints its TOP tier. */
export function moveSourceRect(hex: TileRect, tiers: number): TileRect {
  return tiers > 1 ? stackLandingRect(hex, tiers) : hex;
}

/**
 * ONE relocation's geometry. The proxy's box IS the destination hex, so the
 * touchdown is a scale-1 identity with the real tile; over the source it is
 * scaled to the source rect (1 for a plain city on an equal hex, the stack's
 * scale for a top tier).
 */
export type MovePlan = {
  from: TransferPoint,
  to: TransferPoint,
  sourceScale: number,
  liftPx: number,
  arcPx: number,
};

export function movePlan(source: TileRect, dest: TileRect): MovePlan {
  return {
    from: {x: source.x + source.w / 2, y: source.y + source.h / 2},
    to: {x: dest.x + dest.w / 2, y: dest.y + dest.h / 2},
    sourceScale: dest.w > 0 ? source.w / dest.w : 1,
    liftPx: MOVE_LIFT_PX * (dest.h / BOARD_HEX_H_PX),
    arcPx: dest.h * MOVE_ARC_RISE,
  };
}

/** The proxy's CENTRE and scale at one instant of a move. */
export type MovePose = {x: number, y: number, scale: number};

/** LIFT (q 0..1): straight up — x fixed, y monotone, the scale growing to the carried size. */
export function moveLiftPose(plan: MovePlan, q: number): MovePose {
  const k = clamp(0, 1, q);
  return {
    x: plan.from.x,
    y: plan.from.y - plan.liftPx * k,
    scale: plan.sourceScale * (1 + (MOVE_CARRY_SCALE - 1) * k),
  };
}

/** CARRY (q 0..1): lifted-over-A → lifted-over-B on one low arc; the centre's travel along the chord is monotone. */
export function moveCarryPose(plan: MovePlan, q: number): MovePose {
  const k = clamp(0, 1, q);
  const fromScale = plan.sourceScale * MOVE_CARRY_SCALE;
  return {
    x: plan.from.x + (plan.to.x - plan.from.x) * k,
    y: plan.from.y + (plan.to.y - plan.from.y) * k - plan.liftPx - plan.arcPx * 4 * k * (1 - k),
    scale: fromScale + (MOVE_CARRY_SCALE - fromScale) * k,
  };
}

/** LANDING (q 0..1): straight down onto B, lowered INTO the board's scale — exactly 1 at contact. */
export function moveLandPose(plan: MovePlan, q: number): MovePose {
  const k = clamp(0, 1, q);
  return {
    x: plan.to.x,
    y: plan.to.y - plan.liftPx * (1 - k),
    scale: MOVE_CARRY_SCALE - (MOVE_CARRY_SCALE - 1) * k,
  };
}

/** The ground shadow under a tile `height` (0 = seated, 1 = fully lifted): it separates and softens with the lift. */
export function moveShadowAt(height: number): {scale: number, alpha: number} {
  const k = clamp(0, 1, height);
  return {scale: 0.86 + 0.2 * k, alpha: 0.5 - 0.18 * k};
}

/**
 * The OWNER MARKER travels with the tile it was marking, so the departing
 * proxy carries a twin of the cell's cube. The board's own placement is
 * authored in px against the UNSCALED hex (`.board-space` 46×51,
 * `.player-cube.board-owner-cube { right: 7px; bottom: 14px }`, `:size="12"`)
 * and then rides the board's zoom transform; the proxy is a FIXED element
 * posed at the MEASURED (already-scaled) rect, so the same numbers have to be
 * re-derived as a fraction of that live box — otherwise the twin drifts off
 * its socket the moment the board is zoomed.
 */
const BOARD_HEX_W = 46;
const BOARD_HEX_H = 51;
const OWNER_CUBE_RIGHT = 7;
const OWNER_CUBE_BOTTOM = 14;
const OWNER_CUBE_SIZE = 12;

export type DepartingCubePose = {
  color: Color,
  /** `--pc-size` in px for this hex (PlayerCube's footprint prop). */
  size: number,
  right: number,
  bottom: number,
};

export function departingCubePose(color: Color | undefined, hex: TileRect | undefined): DepartingCubePose | undefined {
  if (color === undefined || hex === undefined || hex.w < 8 || hex.h < 8) {
    return undefined;
  }
  return {
    color,
    size: (hex.w / BOARD_HEX_W) * OWNER_CUBE_SIZE,
    right: (hex.w / BOARD_HEX_W) * OWNER_CUBE_RIGHT,
    bottom: (hex.h / BOARD_HEX_H) * OWNER_CUBE_BOTTOM,
  };
}

// ── THE PRICE OF A PLACEMENT, OFF THE RAIL (PL-306) ─────────────────────────

/**
 * A placement whose tile is BOUGHT with a resource off the rail — the conversion of plants into a greenery (the
 * standard action, the final greenery): the price is the one structurally-known exchange the dossier already prints
 * as `8 [plants] → 1 [greenery]` (the live `plantsNeededForGreenery`). Declared by the CLIENT at the arm (the shell
 * knows which pick is a conversion), never derived from a title.
 */
export type PlacementPrice = {resource: string, amount: number};

/** The viewer's stock rows, as two views read them (`megacredits` … `heat`). */
export type StockReading = Partial<Record<string, number>>;

/**
 * THE PROMISE AGAINST THE ANSWER — the price is flown only when the row it leaves moved by exactly the price plus
 * what this very placement is KNOWN to pay back onto that row (the cell's printed plants, a law's groves, an Ares
 * neighbour's plants — `knownGains`, read off the hero's own captured beats). A row that moved otherwise is not flown:
 * it ticks with the commit and the verdict names why (the PL-099 family's law: never a token for a number the server
 * did not move that way). PURE.
 */
export function placementPriceVerdict(
  price: PlacementPrice | undefined,
  before: StockReading | undefined,
  after: StockReading | undefined,
  knownGains: number,
  /**
   * What the REST of the response did to the row (`otherTellers.ts`): another seat's turn (`seats` — the bot's attack on
   * the plants), and a card of the table that answered (`answers` — counted only when it is exactly what is left).
   */
  others: {seats: number, answers: number} = {seats: 0, answers: 0},
): {price: PlacementPrice} | {mismatch: string} | undefined {
  if (price === undefined || price.amount <= 0) {
    return undefined;
  }
  const was = before?.[price.resource];
  const now = after?.[price.resource];
  if (was === undefined || now === undefined) {
    return {mismatch: `no ${price.resource} reading in the two views`};
  }
  const expected = was - price.amount + knownGains + others.seats;
  if (now !== expected && now - expected !== others.answers) {
    return {mismatch: `${price.resource} ${was} → ${now}, the price promised ${expected} (−${price.amount} +${knownGains}${others.seats !== 0 ? `, another seat ${others.seats}` : ''})`};
  }
  return {price};
}

/**
 * THE GREENERY GROWS OUT OF ITS PLANTS (PL-306): a tile bought with plants does not come from the table — the price
 * has just been drawn into its very cell, and the tile rises OUT of it. Born small and clear at the hex, it grows to a
 * hair above the board's scale and settles with the ordinary touch. The flight's own profile shape (scale relative to
 * the hex-fitted landing scale), with no carried tilt — nothing was carried.
 */
export const TILE_SPROUT_MS = 420;
export const SPROUT_START_SCALE = 0.56;
export const SPROUT_PEAK_SCALE = 1.05;
/** Where in the growth the printed bonuses start to rise off the cell (they are displaced by the growing tile). */
export const SPROUT_BONUS_LIFT_T = 0.2;

/** Departure pose: the tile is picked up CLOSE to the camera… */
export const TILE_START_SCALE = 1.32;
/** …with a slight carried tilt that fully unwinds before the approach. */
export const TILE_START_TILT_DEG = -3.5;
/** Landing settle amplitude (px @ uiScale 1) — microscopic, damped. */
export const TILE_SETTLE_PX = 2.5;

/**
 * PROVENANCE is carried by the flight POSE, not a color/glow: the viewer's
 * OWN tile is picked up from their hand — big, close to the camera; a
 * REMOTE tile (an opponent's build, a MarsBot turn) arrives from THEIR side
 * of the table — already near the board's scale, with the carried tilt
 * MIRRORED (the other hand). Same arc, same landing, same physics.
 */
export interface TileFlightProfile {
  startScale: number;
  cruiseScale: number;
  startTiltDeg: number;
}

export const OWN_FLIGHT_PROFILE: TileFlightProfile = {
  startScale: TILE_START_SCALE,
  cruiseScale: 1.22,
  startTiltDeg: TILE_START_TILT_DEG,
};

export const REMOTE_FLIGHT_PROFILE: TileFlightProfile = {
  startScale: 1.14,
  cruiseScale: 1.08,
  startTiltDeg: 3.2,
};

/** The SPROUT's pose (PL-306): born small at its own cell, no tilt — the proxy is posed AT the hex, never carried. */
export const SPROUT_PROFILE: TileFlightProfile = {
  startScale: SPROUT_START_SCALE,
  cruiseScale: SPROUT_PEAK_SCALE,
  startTiltDeg: 0,
};

export type TileRect = {x: number, y: number, w: number, h: number};

export interface TileFlightPlan {
  /** Quadratic Bézier: P0 = supply point, C = control, P1 = hex centre. */
  p0: TransferPoint;
  c: TransferPoint;
  p1: TransferPoint;
}

function clamp(lo: number, hi: number, v: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Plan the tile's flight: ONE confident low arc — a carried component, not
 * a toss (the lift is markedly flatter than the resource chips'), so the
 * tile reads as guided by a steady hand and the landing approach comes in
 * shallow, never dive-bombed.
 */
export function tileFlightPlan(from: TransferPoint, to: TransferPoint): TileFlightPlan {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const lift = clamp(36, 110, dist * 0.18);
  const apex = {
    x: (from.x + to.x) / 2,
    y: Math.min(from.y, to.y) - lift,
  };
  return {
    p0: from,
    c: {
      x: 2 * apex.x - (from.x + to.x) / 2,
      y: 2 * apex.y - (from.y + to.y) / 2,
    },
    p1: to,
  };
}

/**
 * THE DIVE (the tile language, 2026-10-20 — PL-769): the flight of a tile that starts ABOVE its cell — another seat's,
 * born under that seat's chip in the top strip. The lob above lifts its apex over the HIGHER end, which for a start at
 * the top of the screen put a third of the flight behind the screen's top edge. The dive never climbs: the control
 * point stands level with the start, straight over the target's column, so the tile leaves the chip moving across,
 * bends down and drops into the cell — y only ever grows (y(t) = y0 + t²·(y1 − y0)), the whole path inside the
 * opening. A start BELOW the cell (an own tile) keeps the lob.
 */
export function tileDivePlan(from: TransferPoint, to: TransferPoint): TileFlightPlan {
  if (to.y <= from.y) {
    return tileFlightPlan(from, to);
  }
  return {p0: from, c: {x: to.x, y: from.y}, p1: to};
}

/**
 * Where another seat's tile is BORN (PL-769): its CENTRE half a carried tile below the seat's chip point, so the whole
 * proxy stands under the strip from its first frame — the chip point is the strip's lower edge, and a tile centred on
 * it was half hidden behind the strip.
 */
export function remoteBirthPoint(chip: TransferPoint, hexH: number, profile: TileFlightProfile): TransferPoint {
  return {x: chip.x, y: chip.y + (hexH * profile.startScale) / 2};
}

/**
 * HOW A TILE MEETS ITS CELL — the tile language's contact by KIND (the owner's decision W7, 2026-10-20): a city lands
 * firm and squeezes a ring of dust out from under it (the tier's own dust, `playStackDust`); an ocean answers with the
 * water's ring and wash (`playCoverSplash` on the full hex); a greenery is never «placed» — it GROWS out of its cell
 * (`playTileSprout`), whoever paid for it and however; every other tile keeps the one quiet touch.
 */
export type TileContactKind = 'dust' | 'splash' | 'sprout' | 'touch';

export function tileContactKind(tileType: TileType | undefined): TileContactKind {
  if (tileType === undefined) {
    return 'touch';
  }
  if (tileType === TileType.GREENERY) {
    return 'sprout';
  }
  if (tileType === TileType.OCEAN) {
    return 'splash';
  }
  if (CITY_TILES.has(tileType)) {
    return 'dust';
  }
  return 'touch';
}

/**
 * THE LANDING BEACON (W2 — another seat's tile): a ring in the placing seat's colour lights the target cell this long
 * BEFORE the touchdown — on an overview board a 155 px tile dropping onto a 4K screen is found by the eye only if the
 * cell announces it — and fades out over `REMOTE_BEACON_OUT_MS` after the contact. A sprout (no flight) is announced
 * the same lead before it starts to grow.
 */
/**
 * THE LANDING'S ONE WAVE (the tile language, W6 — the owner, 2026-10-20): what the cell was printed with, what the
 * neighbouring water and tiles pay and what the tile changed in the score are ONE statement of the landing — launched
 * together, each member this much after the one before it (the engine's order), never one beat after another's
 * touchdowns (a greenery beside two oceans read as four separate events over ~3.5 s).
 */
export const REWARD_WAVE_STAGGER_MS = 80;

export const REMOTE_BEACON_LEAD_MS = 200;
export const REMOTE_BEACON_OUT_MS = 260;

/** Point on the flight at t ∈ [0,1]. */
export function tileFlightPoint(plan: TileFlightPlan, t: number): TransferPoint {
  const u = 1 - t;
  return {
    x: u * u * plan.p0.x + 2 * u * t * plan.c.x + t * t * plan.p1.x,
    y: u * u * plan.p0.y + 2 * u * t * plan.c.y + t * t * plan.p1.y,
  };
}

/**
 * Scale along the flight, RELATIVE to the hex-fitted landing scale: the
 * tile departs large (picked up, close to the camera), CRUISES near that
 * size through the first half, then eases down into the board's own scale
 * for the whole approach — entering the field's perspective, not shrinking
 * at the last frame. Monotone non-increasing; exactly 1 at touchdown.
 * The profile carries the provenance pose (own = big pick-up, remote =
 * already near the board's scale).
 */
export function tileScaleAt(t: number, profile: TileFlightProfile = OWN_FLIGHT_PROFILE): number {
  const k = clamp(0, 1, t);
  if (k <= 0.45) {
    return profile.startScale - (profile.startScale - profile.cruiseScale) * easeInOut(k / 0.45);
  }
  return profile.cruiseScale - (profile.cruiseScale - 1) * easeInOut((k - 0.45) / 0.55);
}

/** Carried tilt: fully square by 75% of the path — the landing never rolls. */
export function tileTiltAt(t: number, profile: TileFlightProfile = OWN_FLIGHT_PROFILE): number {
  const k = clamp(0, 1, t);
  if (k >= 0.75) {
    return 0;
  }
  return profile.startTiltDeg * (1 - easeInOut(k / 0.75));
}

/**
 * The GROUND SHADOW under the target hex — the altitude cue: wide + faint
 * while the tile is high, tightening + darkening through the approach,
 * reaching contact (scale 1, full alpha) exactly at touchdown.
 */
export function tileShadowAt(t: number): {scale: number, alpha: number} {
  const k = clamp(0, 1, t);
  return {
    scale: 1.45 - 0.45 * easeInOut(k),
    alpha: 0.16 + 0.34 * easeInOut(k),
  };
}

function easeInOut(k: number): number {
  return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
}

// ── printed-bonus extraction (the reward beat's manifest) ───────────────────

/** SpaceBonus → the left panel's stock resource key. These and the printed PRODUCTION below are physically
 *  collected by the placement scene — a card bonus keeps its own cinematic (ConsoleBoardCardBonusLayer), a card
 *  resource the board's «ТАЙЛ ПЛАТИТ КАРТЕ» scene (`space-bonus`), oceans / temperature / delegates their own
 *  offers. */
const STOCK_BONUS: Partial<Record<SpaceBonus, string>> = {
  [SpaceBonus.STEEL]: 'steel',
  [SpaceBonus.TITANIUM]: 'titanium',
  [SpaceBonus.PLANT]: 'plants',
  [SpaceBonus.HEAT]: 'heat',
  [SpaceBonus.ENERGY]: 'energy',
  [SpaceBonus.MEGACREDITS]: 'megacredits',
};

/**
 * SpaceBonus → the rail's PRODUCTION key (Arabia Terra's energy-production cove). A printed production icon is a
 * counter like any other: until 2026-11-05 it «rode the ordinary game flow» — the row's production digit ticked in
 * the frame the view applied, under the landing, with no cause on screen. It is one more token of the printed beat:
 * born on its icon, landing on the production digit, the digit ticking on the touchdown.
 */
const PRODUCTION_BONUS: Partial<Record<SpaceBonus, string>> = {
  [SpaceBonus.ENERGY_PRODUCTION]: 'energy',
};

/** The board's icon css suffix per bonus (Bonus.vue's map, stock subset).
 *  MEGACREDITS has NO printed sprite (the Ares board draws it differently)
 *  → its transfer flies from the hex itself, never from a missing icon. */
const STOCK_BONUS_ICON: Partial<Record<SpaceBonus, string>> = {
  [SpaceBonus.STEEL]: 'steel',
  [SpaceBonus.TITANIUM]: 'titanium',
  [SpaceBonus.PLANT]: 'plant',
  [SpaceBonus.HEAT]: 'heat',
  [SpaceBonus.ENERGY]: 'energy',
  [SpaceBonus.ENERGY_PRODUCTION]: 'energy-production',
};

export type PlacementBonus = {
  /** Index into `space.bonus` — the printed icon's ordinal in the cell
   *  (the DOM renders one `.board-space-bonus` per entry, in order). */
  bonusIndex: number;
  /** The transfer this printed icon becomes: ONE unit per printed icon —
   *  the player collects exactly what is printed, icon by icon. */
  spec: ResourceTransferSpec;
  /** The board sprite suffix (`board-space-bonus--<icon>`); undefined →
   *  no printed sprite exists (Ares M€) → hex-center origin fallback. */
  icon: string | undefined;
};

/**
 * Which of the cell's PRINTED bonuses the placement scene physically
 * collects. One entry per printed stock / production icon (never merged here
 * — each printed symbol lifts off the field itself; the wave stagger + the
 * panel's merge window organize the arrival).
 */
export function placementBonuses(bonus: ReadonlyArray<SpaceBonus>): Array<PlacementBonus> {
  const out: Array<PlacementBonus> = [];
  bonus.forEach((b, i) => {
    const stock = STOCK_BONUS[b];
    const production = PRODUCTION_BONUS[b];
    if (stock === undefined && production === undefined) {
      return;
    }
    out.push({
      bonusIndex: i,
      spec: stock !== undefined ? {channel: 'stock', resource: stock, amount: 1} : {channel: 'production', resource: production as string, amount: 1},
      icon: STOCK_BONUS_ICON[b],
    });
  });
  return out;
}

/**
 * WHICH OF THE PRINTED ICONS THIS PLACEMENT PAID — the server's record of it (`TilePlacementRecordModel.paid` /
 * `.produced`), icon by icon, never the print alone. A tile laid for the WORLD GOVERNMENT collects nothing («you do not
 * get the placement bonuses»): the server writes no record of it, and the cell's plant stays on the print. It flew to the
 * rail all the same, and the row dipped by what nobody paid — named by the rail's judge in a whole game of the autopilot
 * (251038, 2026-12-12: «stock:plants: the scenes of one answer hold +1, the server paid +0»).
 * …and the seat that CHOSE the cell is not always the seat it paid (`SelectSpaceModel.creditedTo` — Icy Impactors: the first
 * player picks where the owner's ocean lands): a record in another seat's name pays nothing on this rail (#431, game 268024).
 * No ring to ask (`undefined` — a caller with no view beside it): the print is taken at its word.
 */
export function paidPrintedBonuses(
  placements: ReadonlyArray<TilePlacementRecordModel> | undefined, spaceId: string, printed: ReadonlyArray<PlacementBonus>, viewer: Color | undefined,
): Array<PlacementBonus> {
  if (placements === undefined) {
    return [...printed];
  }
  const newest = [...placements].reverse().find((p) => p.spaceId === spaceId);
  const record = viewer === undefined || newest?.color === viewer ? newest : undefined;
  const left = new Map<string, number>();
  for (const [channel, sums] of [['stock', record?.paid], ['production', record?.produced]] as const) {
    for (const p of sums ?? []) {
      const key = `${channel}:${p.resource}`;
      left.set(key, (left.get(key) ?? 0) + p.amount);
    }
  }
  return printed.filter((b) => {
    const key = `${b.spec.channel}:${b.spec.resource}`;
    const n = left.get(key) ?? 0;
    left.set(key, n - b.spec.amount);
    return n >= b.spec.amount;
  });
}

/**
 * HOW MANY TIMES THE PRINTED ICONS PAID (TR79 Ferrus Academy's first city — «double the placement bonus»): read off the
 * SERVER's record of THIS placement (`TilePlacementRecordModel.paid` / `.produced` — the commit's own sums), never off the
 * prompt. Every stock / production icon of the cell paying exactly N × its printed count, N ≥ 2, is a MULTIPLE — the scene then plays the printed
 * beat N times (each icon sends one token per pass, the counter ticking on every touchdown). Anything else — no record,
 * an ordinary placement, a sum that does not divide evenly — is 1: the scene never invents a multiple.
 */
export function printedBonusRepeats(
  placements: ReadonlyArray<TilePlacementRecordModel> | undefined,
  spaceId: string,
  printed: ReadonlyArray<PlacementBonus>,
): number {
  if (placements === undefined || printed.length === 0) {
    return 1;
  }
  const record = [...placements].reverse().find((p) => p.spaceId === spaceId);
  if (record === undefined) {
    return 1;
  }
  // One key per (channel, resource): a cell may print energy AND energy production, and they are two counters.
  const printedBy = new Map<string, number>();
  for (const b of printed) {
    if (b.spec.channel === 'stock' || b.spec.channel === 'production') {
      const key = `${b.spec.channel}:${b.spec.resource}`;
      printedBy.set(key, (printedBy.get(key) ?? 0) + b.spec.amount);
    }
  }
  const paidBy = new Map<string, number>();
  for (const p of record.paid) {
    paidBy.set(`stock:${p.resource}`, (paidBy.get(`stock:${p.resource}`) ?? 0) + p.amount);
  }
  for (const p of record.produced ?? []) {
    paidBy.set(`production:${p.resource}`, (paidBy.get(`production:${p.resource}`) ?? 0) + p.amount);
  }
  let repeats: number | undefined;
  for (const [resource, count] of printedBy) {
    const paid = paidBy.get(resource) ?? 0;
    if (count <= 0 || paid % count !== 0) {
      return 1;
    }
    const k = paid / count;
    if (repeats !== undefined && k !== repeats) {
      return 1;
    }
    repeats = k;
  }
  return repeats !== undefined && repeats >= 2 && repeats <= 4 ? repeats : 1;
}

/**
 * THE LAW'S WAVE — what the ENACTED RESOLUTION paid on this placement, over
 * and above the engine's own bonuses, as the scene plays it: the SAME printed
 * icons again (`printed`) and the SAME water again (`ocean`) for a law that
 * REPEATS (Development Craze), the paying GROVES for a law that INTRODUCES an
 * adjacency (Forestry Support). Accepted only when the server's record names
 * the armed space — a stale snapshot from an earlier input can never pay a
 * second wave — and only when there is something to play. The scene never
 * decides what a law did: it plays what the server says it paid.
 */
export type PlacementLawWave = {
  /** The resolution that paid — the name its reaction record carries (`declareHeldAnswers`). */
  resolution: ResolutionId;
  printed: ReadonlyArray<PlacementBonus>;
  /**
   * How many times the law paid the printed icons again — the placement's own multiple (`PlacementLawPayoutModel
   * .printedMultiplier`: P74 Frontier Town 3, TR79 Ferrus 2; the Redux FAQ «six times»). The law's wave plays the
   * printed beat this many times, exactly as the landing's wave does (`printedBonusRepeats`). 1 otherwise.
   */
  repeats: number;
  ocean: OceanAdjacencyBonusModel | undefined;
  greeneries: GreeneryAdjacencyBonusModel | undefined;
};

export function lawWaveFor(
  payout: PlacementLawPayoutModel | undefined,
  spaceId: string,
  printed: ReadonlyArray<PlacementBonus>,
): PlacementLawWave | undefined {
  if (payout === undefined || payout.spaceId !== spaceId) {
    return undefined;
  }
  const again = payout.printed === true ? printed : [];
  const ocean = payout.ocean !== undefined && payout.ocean.spaceId === spaceId &&
    payout.ocean.megacredits > 0 && payout.ocean.oceanSpaceIds.length > 0 ? payout.ocean : undefined;
  const greeneries = payout.greeneries !== undefined && payout.greeneries.spaceId === spaceId &&
    payout.greeneries.greenerySpaceIds.length > 0 ? payout.greeneries : undefined;
  if (again.length === 0 && ocean === undefined && greeneries === undefined) {
    return undefined;
  }
  const repeats = again.length > 0 ? Math.max(1, Math.floor(payout.printedMultiplier ?? 1)) : 1;
  return {resolution: payout.resolution, printed: again, repeats, ocean, greeneries};
}

// ── placement verification + the targeted silent preview ───────────────────

export function findSpace(spaces: ReadonlyArray<SpaceModel>, id: string): SpaceModel | undefined {
  return spaces.find((s) => s.id === id);
}

/** What one verified placement is — and which of the arm's legal cases it turned out to be. */
export type VerifiedPlacement = {
  tileType: TileType,
  color: Color | undefined,
  covers?: TileType,
  replaces?: {tileType: TileType, color: Color | undefined},
  /** A city TIER: the stack's height before and after (the counter's «1 → 2»). */
  stacks?: {from: number, to: number},
  /** A MOVE: the cell the city LEFT, what stood there, and — for a stack — its height before and after («2 → 1»). */
  moves?: VerifiedMove,
};

export type VerifiedMove = {
  from: SpaceId,
  /** The tile that TRAVELS — the proxy's art: the cell's own tile when it leaves whole, a plain city for a stack's
   *  top tier (the Capital underneath never moves, and no piece changes its kind on the way). */
  tileType: TileType,
  color: Color | undefined,
  /** The source was a STACK: only its top tier left. */
  stack?: {from: number, to: number},
  /**
   * TWO TILES ON ONE CELL (TR44): the OTHER piece STAYS on A — the plain ocean when the city leaves the water
   * (TR14: A is that ocean again, nobody's), the city when the ocean leaves from under it (TR39: A keeps the city, its
   * owner and its stack). The scene reads it to keep that piece painted through the lift — never a bare hex for a frame.
   */
  stays?: {tileType: TileType, color: Color | undefined},
};

/**
 * THE MOVE's proof — exactly the declared pair, nothing looser:
 *   B (`to`)   EMPTY → a city of the owner who held A; a tile that left whole
 *              is the SAME tile (a Capital stays the Capital), a stack's top
 *              tier lands as a plain city; for an OCEAN (TR39) — a plain ocean
 *              of nobody's, as the one that left;
 *   A (`from`) a city → EMPTY, or the same city one tier lower; an ocean → EMPTY;
 *              TWO PIECES (TR44): a city over an ocean → that ocean, nobody's
 *              (the city left the water); a city over an ocean → the same city
 *              without its ocean (the ocean left from under it).
 * Anything else (the destination was not empty, the owner differs, the source
 * did not change, a hazard on either side) is not this move.
 */
export function verifyMove(
  prevSpaces: ReadonlyArray<SpaceModel>,
  newSpaces: ReadonlyArray<SpaceModel>,
  from: string,
  to: string,
): VerifiedPlacement | undefined {
  const a = findSpace(prevSpaces, from);
  const a2 = findSpace(newSpaces, from);
  const b = findSpace(prevSpaces, to);
  const b2 = findSpace(newSpaces, to);
  if (a === undefined || a2 === undefined || b === undefined || b2 === undefined || from === to) {
    return undefined;
  }
  if (a.tileType === undefined || b.tileType !== undefined || b2.tileType === undefined) {
    return undefined;
  }
  // AN OCEAN OUT FROM UNDER A CITY (TR39 on a TR44 cell): A keeps the SAME city — its owner, its stack — and loses its
  // ocean; a plain ocean of nobody's stands on B. The proxy is the ocean; the city never leaves the cell.
  if (a.under === TileType.OCEAN && a2.under === undefined && a2.tileType === a.tileType && a2.color === a.color &&
      (a2.stackHeight ?? 1) === (a.stackHeight ?? 1) && b2.tileType === TileType.OCEAN && b2.color === undefined) {
    return {tileType: TileType.OCEAN, color: undefined, moves: {from: a.id, tileType: TileType.OCEAN, color: undefined, stays: {tileType: a.tileType, color: a.color}}};
  }
  // AN OCEAN (TR39 Canyon Carving): a plain ocean of NOBODY'S left A whole and the same plain ocean stands on B —
  // nobody's again. No owner rides it (there is no cube on the proxy), no stack exists for it.
  if (a.tileType === TileType.OCEAN) {
    return a.color === undefined && a2.tileType === undefined && b2.tileType === TileType.OCEAN && b2.color === undefined && (a.stackHeight ?? 1) === 1 ?
      {tileType: TileType.OCEAN, color: undefined, moves: {from: a.id, tileType: TileType.OCEAN, color: undefined}} : undefined;
  }
  if (!CITY_TILES.has(a.tileType) || a.color === undefined) {
    return undefined;
  }
  if (!CITY_TILES.has(b2.tileType) || b2.color !== a.color) {
    return undefined;
  }
  const before = a.stackHeight ?? 1;
  // A CITY OFF THE WATER (TR14 on a TR44 cell): the single city left WHOLE and A is its plain ocean again, nobody's.
  if (a.under === TileType.OCEAN && a2.tileType === TileType.OCEAN && a2.color === undefined && a2.under === undefined) {
    return before === 1 && b2.tileType === a.tileType && b2.under === undefined ?
      {tileType: b2.tileType, color: b2.color, moves: {from: a.id, tileType: a.tileType, color: a.color, stays: {tileType: TileType.OCEAN, color: undefined}}} : undefined;
  }
  if (a2.tileType === undefined) {
    // The tile left WHOLE: the very same tile stands on B. A city that stood on an ocean never leaves the cell EMPTY —
    // the water stays (the pair above) — so an emptied TR44 cell is not this move either.
    return before === 1 && a.under === undefined && b2.tileType === a.tileType ?
      {tileType: b2.tileType, color: b2.color, moves: {from: a.id, tileType: a.tileType, color: a.color}} : undefined;
  }
  // The top TIER left: the same city one tier lower, a plain city on B.
  const after = a2.stackHeight ?? 1;
  if (a2.tileType !== a.tileType || a2.color !== a.color || before < 2 || after !== before - 1 || b2.tileType !== TileType.CITY) {
    return undefined;
  }
  return {tileType: b2.tileType, color: b2.color, moves: {from: a.id, tileType: stackTopTile(a.tileType, before), color: a.color, stack: {from: before, to: after}}};
}

/**
 * The server-authoritative success proof: the armed space went EMPTY →
 * TILED in this response — or OCEAN → an Ares ocean cover (Ocean City /
 * Farm / Sanctuary / New Holland land ON the water; `covers` carries the
 * ocean so the scene can keep the water visible under the flight and play
 * the landing splash). A hazard materializing (erosion / dust storm) is
 * deliberately NOT ours — the hazard has its own ominous entrance — and a
 * hazard being BUILT OVER rides the hazard-cleanup sequence; those return
 * undefined here and the scene unwinds.
 * `color` = the landed tile's owner (undefined for oceans / neutral tiles)
 * — it drives the premium cube drop after the touchdown.
 */
export function verifyPlacement(
  prevSpaces: ReadonlyArray<SpaceModel>,
  newSpaces: ReadonlyArray<SpaceModel>,
  spaceId: string,
  opts?: {
    /**
     * The prompt DECLARED this cell a remove-and-replace target (its
     * `hiddenTiles` names it — the server marker Kaguya Tech / Lunar Mine
     * Urbanization set). Only then may a tile→tile diff be read as "the old
     * tile was removed and the new one placed on the emptied cell"; without
     * the declaration an unexplained type change is still refused, exactly
     * as before, so a hazard cleanup or a server correction can never be
     * mistaken for a placement.
     */
    replacing?: boolean,
    /**
     * The prompt DECLARED this cell a CITY-TIER target (`placementType:
     * 'city-tier'` — Skyscrapers). Only then may a same-tile diff whose STACK
     * grew by exactly one be read as «a tier landed on the stack»; without
     * the declaration a height change is refused like any other unexplained
     * change, so a server correction can never be mistaken for a landing.
     */
    stacking?: boolean,
    /**
     * The pick DECLARED a MOVE (TR14 Re-settlement): the answer named the city
     * that travels (`movedFrom`). Only then may the PAIR «the city left that
     * cell · a city of the same owner stands on this one» be read as ONE
     * relocation — and nothing else may: a declared move that the response
     * does not show exactly is refused, like every undeclared change.
     */
    movedFrom?: string,
  },
): VerifiedPlacement | undefined {
  if (opts?.movedFrom !== undefined) {
    return verifyMove(prevSpaces, newSpaces, opts.movedFrom, spaceId);
  }
  const prev = findSpace(prevSpaces, spaceId);
  const next = findSpace(newSpaces, spaceId);
  if (prev === undefined || next === undefined) {
    return undefined;
  }
  if (next.tileType === undefined || HAZARD_TILES.has(next.tileType)) {
    return undefined;
  }
  if (prev.tileType !== undefined) {
    if (opts?.stacking === true && prev.tileType === next.tileType && CITY_TILES.has(next.tileType)) {
      // A DECLARED tier: the same city, one tier taller — the third legal case.
      // What LANDS is the tier itself — a plain city tile, whatever the base is
      // (a Capital stays the Capital, underneath): the proxy wears the piece.
      const from = prev.stackHeight ?? 1;
      const to = next.stackHeight ?? 1;
      return to === from + 1 ? {tileType: stackTopTile(next.tileType, to), color: next.color, stacks: {from, to}} : undefined;
    }
    if (prev.tileType === next.tileType) {
      return undefined; // nothing changed on the cell — no placement to show
    }
    // A DECLARED removal: the server emptied the cell and placed on it, so
    // the printed bonuses are granted "as usual" — the scene opens with the
    // doomed tile lifting away and pays those icons at the end. A hazard on
    // either side keeps its own ominous language.
    if (opts?.replacing === true && !HAZARD_TILES.has(prev.tileType)) {
      return {
        tileType: next.tileType,
        color: next.color,
        replaces: {tileType: prev.tileType, color: prev.color},
      };
    }
    // The ONE legal UNdeclared non-hazard replacement (`MarsBoard.canCover`):
    // a tile landing on a plain ocean. Everything else keeps its own sequence.
    if (prev.tileType !== TileType.OCEAN || next.tileType === TileType.OCEAN) {
      return undefined;
    }
    return {tileType: next.tileType, color: next.color, covers: prev.tileType};
  }
  return {tileType: next.tileType, color: next.color};
}

/** One fresh tile the response introduced on a previously-empty cell (or on
 *  a plain ocean it covers) — the remote-placement scene's unit of work. */
export type FreshPlacement = {
  spaceId: SpaceId;
  tileType: TileType;
  /** The owner (drives the flight origin — the acting player's chip in the
   *  status strip — and the cube drop). Undefined for oceans / neutral. */
  color: Color | undefined;
  /** The plain ocean this tile landed ON (Ares ocean covers): the held cell
   *  keeps painting the water, and the touchdown plays the splash. */
  covers?: TileType;
  /**
   * A REMOVAL event riding the same queue (`FreshRemoval` — TR44's water from under a city): the piece that STAYS on
   * the cell. Never set on a placement; the remote stage reads it on its removal branch only.
   */
  stays?: {tileType: TileType, color: Color | undefined};
};

/**
 * Every fresh EMPTY → TILED placement in this response, in board order —
 * plus every OCEAN → cover replacement (Ocean City and family land on the
 * water with the same physical language) — the diff the REMOTE placement
 * scene presents (another player's build, a MarsBot turn). Hazards are
 * excluded (their ominous materialization is a separate language), and so
 * is a hazard being built over (the hazard-cleanup sequence). Index-aligned
 * like `shouldHoldForTilePlacement`, defensively guarded against id mismatch.
 */
export function detectFreshPlacements(
  prevSpaces: ReadonlyArray<SpaceModel>,
  newSpaces: ReadonlyArray<SpaceModel>,
): Array<FreshPlacement> {
  const out: Array<FreshPlacement> = [];
  const len = Math.min(prevSpaces.length, newSpaces.length);
  for (let i = 0; i < len; i++) {
    const prev = prevSpaces[i];
    const next = newSpaces[i];
    if (prev.id !== next.id) {
      continue;
    }
    // A HOSTED cell (`common/boards/hostedSpaces.ts` — a city laid on a colony tile, TR22) has no place on the
    // board: nothing may fly at it, and nothing may wait for a board to show it. Its host plays the arrival.
    if (isHostedSpace(next.id)) {
      continue;
    }
    if (next.tileType === undefined || HAZARD_TILES.has(next.tileType)) {
      continue;
    }
    if (prev.tileType !== undefined) {
      if (prev.tileType !== TileType.OCEAN || next.tileType === TileType.OCEAN) {
        continue;
      }
      out.push({spaceId: next.id, tileType: next.tileType, color: next.color, covers: prev.tileType});
      continue;
    }
    out.push({spaceId: next.id, tileType: next.tileType, color: next.color});
  }
  return out;
}

/** One tile the response took OFF a cell (TILED → EMPTY, or the ocean out from UNDER a city) — the removal scene's unit of work. */
export type FreshRemoval = {
  spaceId: SpaceId;
  /** The tile that LEFT — the departure proxy's art. */
  tileType: TileType;
  /** Its owner, when it had one (an ocean never does) — the cube leaves ON the tile. */
  color: Color | undefined;
  /**
   * TWO TILES ON ONE CELL (TR44): the piece that STAYS — the city the ocean was taken from under (RX33, the Reds). The
   * scene keeps it painted through the lift: the cell is never bare, the ocean slides out from under the city.
   */
  stays?: {tileType: TileType, color: Color | undefined};
};

/**
 * Every TILED → EMPTY removal in this response, in board order — the diff the
 * shared REMOVAL scene presents: a tile taken off the board (Water Export's
 * ocean, the Reds' party action, the Dry Deserts event), for the chooser and
 * every observer alike. HAZARDS are excluded — a hazard's disappearance keeps
 * the board's own language, exactly as its materialization does. A cell whose
 * tile CHANGED (a cover, a remove-and-replace) is not a removal: those are
 * placements with their own scenes. Index-aligned like `detectFreshPlacements`.
 */
export function detectFreshRemovals(
  prevSpaces: ReadonlyArray<SpaceModel>,
  newSpaces: ReadonlyArray<SpaceModel>,
): Array<FreshRemoval> {
  const out: Array<FreshRemoval> = [];
  const len = Math.min(prevSpaces.length, newSpaces.length);
  for (let i = 0; i < len; i++) {
    const prev = prevSpaces[i];
    const next = newSpaces[i];
    if (prev.id !== next.id || prev.tileType === undefined || HAZARD_TILES.has(prev.tileType)) {
      continue;
    }
    // …and a hosted cell has no departure scene on the board either (see `detectFreshPlacements`).
    if (isHostedSpace(next.id)) {
      continue;
    }
    // THE OCEAN OUT FROM UNDER A CITY (TR44 — RX33, the Reds): the cell keeps its city, owner and stack, and loses its
    // ocean. What leaves is the ocean; what stays is named, so the scene never paints the cell bare.
    if (prev.under === TileType.OCEAN && next.under === undefined && next.tileType === prev.tileType && next.color === prev.color &&
        (next.stackHeight ?? 1) === (prev.stackHeight ?? 1)) {
      out.push({spaceId: prev.id, tileType: TileType.OCEAN, color: undefined, stays: {tileType: prev.tileType, color: prev.color}});
      continue;
    }
    if (next.tileType !== undefined) {
      continue;
    }
    out.push({spaceId: prev.id, tileType: prev.tileType, color: prev.color});
  }
  return out;
}

/**
 * The targeted counterpart of `applyTilePlacementPreview` (the shared
 * board framework): copy JUST the armed space's fresh tile onto the
 * displayed view — with the placement-animation gate UNARMED, so the real
 * tile paints SILENTLY under the landed proxy (the frame-perfect handoff).
 * Other fresh tiles in the same response (a hazard spawning at a
 * temperature threshold) are left for the existing generic hold, which
 * runs after this and sees only the remaining diff.
 */
export function applySpacePreview(
  prevSpaces: ReadonlyArray<SpaceModel>,
  newSpaces: ReadonlyArray<SpaceModel>,
  spaceId: string,
): void {
  const prev = findSpace(prevSpaces, spaceId);
  const next = findSpace(newSpaces, spaceId);
  if (prev === undefined || next === undefined || next.tileType === undefined) {
    return;
  }
  prev.tileType = next.tileType;
  if (next.color !== undefined) {
    prev.color = next.color;
  }
  if (next.rotated !== undefined) {
    prev.rotated = next.rotated;
  }
  // The city STACK's height rides the same silent paint: the board draws the
  // new tier under the settled proxy and the counter ticks in that frame.
  if (next.stackHeight !== undefined) {
    prev.stackHeight = next.stackHeight;
  }
  // …and so does the OCEAN UNDER a landed city (TR44): the pile paints its water base in the frame the city does.
  if (next.under !== undefined) {
    prev.under = next.under;
  }
  // …and so does a cathedral that TRAVELLED with its city (a move): painted in
  // the frame its tile is, never a beat later on a cell that was already whole.
  if (next.cathedral !== undefined) {
    prev.cathedral = next.cathedral;
  }
}

/**
 * The MIRROR of `applySpacePreview` for the cell a MOVE leaves: copy JUST the
 * source cell's tile state onto the displayed view — in the same synchronous
 * turn the proxy takes the tile over — so the real cell underneath is already
 * what the server left there: a bare hex with its printed bonus, or the same
 * stack one tier lower. Everything a tile carries goes with it (owner, height,
 * a cathedral, a co-owner); nothing else about the cell is touched. The
 * generic placement animation stays unarmed, exactly as for the landing.
 */
export function applyVacatePreview(
  prevSpaces: ReadonlyArray<SpaceModel>,
  newSpaces: ReadonlyArray<SpaceModel>,
  spaceId: string,
): void {
  const prev = findSpace(prevSpaces, spaceId);
  const next = findSpace(newSpaces, spaceId);
  if (prev === undefined || next === undefined) {
    return;
  }
  const carried = ['tileType', 'color', 'stackHeight', 'rotated', 'cathedral', 'coOwner', 'under'] as const;
  for (const key of carried) {
    if (next[key] === undefined) {
      delete prev[key];
    } else {
      (prev as Record<string, unknown>)[key] = next[key];
    }
  }
}
