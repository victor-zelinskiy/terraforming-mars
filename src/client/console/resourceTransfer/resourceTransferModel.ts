/*
 * resourceTransferModel — PURE, DOM-free vocabulary + math of the console
 * RESOURCE TRANSFER framework: the ONE premium visual language of receiving
 * resources —
 *
 *   reward source → a physical resource chip carrying its amount → the exact
 *   destination zone in the left panel → the delta chip.
 *
 * Consumers today: the patent-sale payout (the M€ chip out of the trade
 * terminal) and the played-card reward beat (everything a card grants
 * immediately on play). The vocabulary is deliberately focused on the three
 * REAL destination channels of the left panel — a stock value, a production
 * zone, an additional-resource target — not a speculative any-event bus.
 *
 * This module owns everything unit-testable: the transfer spec + merging
 * rules, the wave staggering, the arc geometry + chip scale profile, the
 * in-card spawn spread, and the play-preview reward EXTRACTION (which of a
 * card's preview chips are immediate resource gains, and which pre-selected
 * target each additional resource goes to). GSAP lives in
 * resourceTransferDirector; the run lifecycle in consoleResourceTransfer.
 */

import {CardName} from '@/common/cards/CardName';
import {ActionEffect, ActionPreviewStep} from '@/common/models/ActionPreviewModel';
import {OrOptionsModel} from '@/common/models/PlayerInputModel';

/**
 * The three destination channels of the left panel. `stock` lands on the
 * resource's CURRENT-amount zone, `production` on its brown production zone,
 * `card-resource` on the pre-selected host card (or the additional-resources
 * satellite when the card isn't on screen).
 */
export type TransferChannel = 'stock' | 'production' | 'card-resource';

export type ResourceTransferSpec = {
  channel: TransferChannel;
  /**
   * The resource key: a standard resource (`megacredits`/`steel`/…) for
   * stock/production, or the normalized card-resource icon key
   * (`microbe`/`animal`/`floater`/… — the `cardResourceIcon` form) for
   * `card-resource`.
   */
  resource: string;
  /** Units transferred — always positive; WHICH WAY they move is `direction`. */
  amount: number;
  /** `card-resource` only: the pre-selected host card the resource lands on. */
  targetCard?: CardName;
  /**
   * THE WAY THE CHIP FLIES. Absent / `gain` — the ordinary language: born on
   * the source, landing on the panel row, the counter ticking on the
   * touchdown. `loss` — the SAME language walked backwards (a parliament
   * LEVY, «lose 10 M€»): the chip is born on the panel row, flies to the
   * source (the law's own printed icon) and is absorbed there; the counter
   * ticks the moment the chip LEAVES the row — a departure is fixed at the
   * start, an arrival at the touchdown. The chip reads «−N». The panel hold
   * of a loss is signed: the row keeps showing the pre-loss value until the
   * departure (`heldStock` = gains held − losses held).
   */
  direction?: 'gain' | 'loss';
  /**
   * THE PRINTED ICON THE TOKEN IS BORN ON when it is not the resource's own
   * (Turmoil Redux RX35 — a law REPLACES the card's step or tile with data):
   * the struck scale / tile icon of the operation (`temperature` / `oxygen` /
   * `oceans` / `greenery`), so the data visibly comes OUT of the step it
   * replaced — never «out of nowhere» (a data icon most faces do not print).
   * An icon key of `iconNeedlesFor`'s vocabulary. Absent: the resource's own icon.
   */
  bornOn?: string;
};

/** The signed amount a spec moves on its row: negative for a loss. */
export function transferSignedAmount(spec: ResourceTransferSpec): number {
  return spec.direction === 'loss' ? -spec.amount : spec.amount;
}

export type TransferPoint = {x: number, y: number};
export type TransferRect = {x: number, y: number, w: number, h: number};

/**
 * A FLIGHT END IS AN OBJECT (T06 «ОБА КОНЦА ПОЛЁТА — ЖИВЫЕ», the owner's direction 2026-10-21): the element a token is
 * born on or lands on, and the place inside its box — fractions of its width and height (a printed icon's centre is
 * ½ · ½; a card's spawn band ½ · 0.72). It is RE-MEASURED in the frame the end matters — the birth, the final
 * approach, the touchdown — never a point cached at the press: a point has no verdict (the object may have folded,
 * moved or unmounted since), an object has one (`transferEndVerdict`). An end whose object is gone is no end: the
 * token re-homes to a stand-in of the SAME object or is absorbed in place with its tick — never flown into the old pose.
 */
export type TransferEnd = {el: Element, fx: number, fy: number};
/** A bare point is still accepted (a board cell's icon, an explicit stage point) — but only an OBJECT is re-measured. */
export type TransferEndLike = TransferPoint | TransferEnd;

export function isTransferEnd(end: TransferEndLike | undefined): end is TransferEnd {
  return end !== undefined && (end as TransferEnd).el !== undefined;
}

/**
 * The end of `el` at a point measured in its box NOW (the fractions are kept, the box is re-read later) — or at the
 * given fractions (default its centre). A point outside the box is clamped onto its edge: an end is ON its object.
 */
export function transferEndOf(el: Element, rect: TransferRect, point?: TransferPoint): TransferEnd {
  if (point === undefined || rect.w <= 0 || rect.h <= 0) {
    return {el, fx: 0.5, fy: 0.5};
  }
  return {el, fx: clamp(0, 1, (point.x - rect.x) / rect.w), fy: clamp(0, 1, (point.y - rect.y) / rect.h)};
}

/** The point of an end inside its object's CURRENT box. */
export function transferEndPoint(rect: TransferRect, end: Pick<TransferEnd, 'fx' | 'fy'>): TransferPoint {
  return {x: rect.x + rect.w * end.fx, y: rect.y + rect.h * end.fy};
}

/**
 * THE RETARGET OF THE FINAL APPROACH (the card flights' `final-approach` discipline, applied to tokens): past
 * `TRANSFER_RETARGET_AT` of the arc the destination is re-measured once; the difference to the planned landing is
 * RAMPED IN over the rest of the flight (zero at the read, whole at the touchdown) — the token follows an object that
 * moved under it (a rail shifted by a leaving workspace, a seat chip carried along its ribbon) without a jerk.
 */
export const TRANSFER_RETARGET_AT = 0.8;
/** A move below this is measuring noise, not a moved object (px). */
export const TRANSFER_RETARGET_EPS = 2;

/** The share of the correction applied at arc progress `q`, given the progress it was read at (0 before it; 1 at the touchdown). */
export function transferRetargetWeight(q: number, readAt: number): number {
  if (readAt < 0 || readAt >= 1 || q <= readAt) {
    return 0;
  }
  const k = clamp(0, 1, (q - readAt) / (1 - readAt));
  return k * k * (3 - 2 * k);
}

/** Is the destination's move worth a correction (more than measuring noise)? */
export function transferEndMoved(planned: TransferPoint, live: TransferPoint): boolean {
  return Math.hypot(live.x - planned.x, live.y - planned.y) > TRANSFER_RETARGET_EPS;
}

// ── THE PAINT OF A FLIGHT (T12 / CA — «жетон никогда не красится под поверхностью, на которую садится») ─────────────
//
// A token has TWO ends and they live in different paint: a board cell under a standing workspace is the shade's
// (background — the 09-03 alarm was a chip «materializing out of the UI» over the glass), the rail it lands on is LIT
// (11520 under `--ws-open` — a chip under it was the owner's «ресурс летит ПОД панель»). One z for the whole flight
// cannot be right for both, so the layer has a SHADED TWIN (`.con-transfer--under`, under the shade) and the token is
// HANDED OVER between the two where it crosses the edge of the covered area: the axis is the DESTINATION — a token
// lands in its destination's paint — and the birth keeps its own.

/** Which of the two twin layers a token paints in. */
export type TransferPaintLayer = 'lit' | 'under';

/**
 * THE COVERED AREA — what paints over the board while a workspace stands: the shade's opening and every standing band
 * surface (`.con-ws`), viewport px, measured once at the token's birth. `everything` — the endgame scene, full-bleed:
 * the whole screen is cover and a board story stays under it to the end (the 09-03 net under the finale).
 */
export type TransferCover = {rects: ReadonlyArray<TransferRect>, everything: boolean};

export const NO_TRANSFER_COVER: TransferCover = {rects: [], everything: false};

function pointCovered(x: number, y: number, cover: TransferCover): boolean {
  return cover.rects.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

/** Is the whole box under the cover (its four corners — the union of the shade and the bands is a convex-enough shape)? */
export function boxInsideCover(box: TransferRect, cover: TransferCover): boolean {
  if (cover.everything) {
    return true;
  }
  return pointCovered(box.x, box.y, cover) && pointCovered(box.x + box.w, box.y, cover) &&
    pointCovered(box.x, box.y + box.h, cover) && pointCovered(box.x + box.w, box.y + box.h, cover);
}

/**
 * The plan of one token's paint: the layer it is BORN in, the layer it must LAND in, and the one way it turns between
 * them (`up` — out from under the glass into the lit layer; `down` — a token drawn INTO a covered cell dives under it).
 * A token turns at most once; it never goes back.
 */
export type TransferPaintPlan = {birth: TransferPaintLayer, end: TransferPaintLayer, turn: 'up' | 'down' | 'none'};

export type TransferPaintInput = {
  /** The flight's SOURCE belongs to the board's story (a gain of a board-sourced wave — a cell's printed bonus…). */
  sourceOnBoard: boolean,
  /** The flight's DESTINATION belongs to it (a board-sourced LOSS drawn back into its cell, a card standing in a demoted layer). */
  destinationOnBoard: boolean,
  /** The token's box at its birth, and its destination's box (both viewport px). */
  birthBox: TransferRect,
  destinationBox: TransferRect | undefined,
  cover: TransferCover,
};

/**
 * WHERE A TOKEN PAINTS. A board end under the cover paints UNDER (it is the board's own background story); every
 * other end paints LIT — the rail, a card's capsule, the satellite, a seat's plaque: a token lands over its
 * destination's paint, never under it. Under the endgame scene a board-born story keeps its layer to the end (the
 * finale is full-bleed, the rail is not on screen).
 */
export function transferPaintPlan(input: TransferPaintInput): TransferPaintPlan {
  const {cover} = input;
  if (!cover.everything && cover.rects.length === 0) {
    return {birth: 'lit', end: 'lit', turn: 'none'};
  }
  const birth: TransferPaintLayer = input.sourceOnBoard && boxInsideCover(input.birthBox, cover) ? 'under' : 'lit';
  if (cover.everything) {
    return {birth, end: birth, turn: 'none'};
  }
  const end: TransferPaintLayer = input.destinationOnBoard && input.destinationBox !== undefined && boxInsideCover(input.destinationBox, cover) ? 'under' : 'lit';
  return {birth, end, turn: birth === end ? 'none' : birth === 'under' ? 'up' : 'down'};
}

/** Does the box touch any of the rects (an edge shared is no touch)? */
export function boxTouchesAny(box: TransferRect, rects: ReadonlyArray<TransferRect>): boolean {
  return rects.some((r) => box.x < r.x + r.w && box.x + box.w > r.x && box.y < r.y + r.h && box.y + box.h > r.y);
}

/**
 * THE BOX A TURN ASKS — the token as it will PAINT, never only the upright box of the frame it stands in (CI's
 * chromium-timing, run 48518065949: «2022 ms under aside.con-res» once more, after the live hull). Two things grow it:
 * the TILT (a chip flies up to 7° off square — its painted corners stand past the upright box by `sin` of the tilt) and
 * the FRAME AHEAD (a slow frame carries a token tens of pixels: asked only where it stands, it crosses the hull's edge
 * between two frames and paints one of them under — so the box reaches as far ahead as the last frame carried it).
 * A turn decided a frame early is invisible (the token surfaces at the shade's own brightness); a frame late is a
 * token under the rail. Right on a slow frame by construction.
 */
export function transferTurnBox(box: TransferRect, prev: TransferRect | undefined, tiltDeg: number): TransferRect {
  const t = Math.abs(tiltDeg) * Math.PI / 180;
  const gx = (box.w * Math.cos(t) + box.h * Math.sin(t) - box.w) / 2;
  const gy = (box.h * Math.cos(t) + box.w * Math.sin(t) - box.h) / 2;
  let x0 = box.x - Math.max(0, gx);
  let y0 = box.y - Math.max(0, gy);
  let x1 = box.x + box.w + Math.max(0, gx);
  let y1 = box.y + box.h + Math.max(0, gy);
  if (prev !== undefined) {
    const dx = box.x - prev.x;
    const dy = box.y - prev.y;
    x0 = Math.min(x0, x0 + dx);
    y0 = Math.min(y0, y0 + dy);
    x1 = Math.max(x1, x1 + dx);
    y1 = Math.max(y1, y1 + dy);
  }
  return {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
}

/**
 * IS THE TURN DUE NOW? `up` — the moment the token's box is no longer wholly under the cover (it surfaces at the edge
 * of the glass, before any part of it could slide under the lit rail), and at the final approach at the latest (a lit
 * destination standing INSIDE the covered area — the satellite under the rail's edge — is still landed on, not under);
 * `down` — once the box is wholly under the cover (the token dives under the glass whole, never half over the rail),
 * and at the touchdown at the latest.
 *
 * …and `up` THE MOMENT THE BOX TOUCHES THE HULL AS IT STANDS NOW (`hull` — the rail, the strip, the bars, read live): the
 * cover is the shade's box measured ONCE, at the birth, and the hull it is bounded by may stand wider by the time the
 * token passes it (a start scene's rows settling, the rail's own intake) — a token still «inside» that stale cover slid
 * UNDER the rail for a sample (CI's chromium-timing, runs 45162252640 and 45746036892: `lit→under→lit`, «2018 ms
 * aside.con-res»). The hull paints over the glass and under the lit layer: touching it, a token is lit — by
 * construction, whatever the cover said at the birth.
 */
export function transferTurnDue(turn: TransferPaintPlan['turn'], box: TransferRect, cover: TransferCover, q: number,
  hull: ReadonlyArray<TransferRect> = []): boolean {
  if (turn === 'up') {
    return q >= TRANSFER_RETARGET_AT || !boxInsideCover(box, cover) || boxTouchesAny(box, hull);
  }
  if (turn === 'down') {
    return q >= 1 || boxInsideCover(box, cover);
  }
  return false;
}

/**
 * The surfacing's own beat (ms @ motion scale 1): a token handed UP out of the shade arrives at the shade's brightness
 * and reaches full paint in this ramp — never a flash from the dim glass to the lit rail in one frame.
 */
export const TRANSFER_HANDOVER_MS = 120;
/** The paint a surfacing token starts the ramp at — about what the band's dim lets through (`.con-backdrop-dim()`, 0.74). */
export const TRANSFER_HANDOVER_FROM = 0.3;

/** Timings (ms @ motion scale 1). One flight reads in ~0.6 s; a wave of
 *  several rewards stays ≈1 s via the capped stagger. */
export const TRANSFER_POP_MS = 150;
export const TRANSFER_ARC_MS = 470;
export const TRANSFER_SETTLE_MS = 140;
/** The contact beat at the destination (halo + the chip being absorbed). */
export const TRANSFER_BEAT_MS = 320;
/**
 * The QUICK absorb (PL-140): a price token drawn INTO the printed result it buys — no settle, one short beat — so the
 * result is born out of it at once instead of after a token standing on the box for a third of a second.
 */
export const TRANSFER_QUICK_ABSORB_MS = 180;
/** The quiet "read the landed card" beat BEFORE a play-reward wave starts. */
export const TRANSFER_READ_MS = 240;
/**
 * THE DETACHED WAIT (PL-165): how long a token born on its visible source may wait in the app-level layer for a
 * destination COVERED by the standing surface that produced it — the surface's own read and departure (the colony
 * ledger's 1.4 s read + the conclusion + the band's dissolve on a loaded 4K frame). Past it the destination never
 * opened: the token is absorbed where it stands and its counter ticks — never a flight into glass.
 */
export const TRANSFER_DETACH_WAIT_MS = 3200;
/**
 * …AND THAT WAIT IS COUNTED FROM THE SURFACE'S DEPARTURE, never from the token's birth (CI 2026-11-15,
 * `console-habitat-science` on SwiftShader at 4K): the surface that produced the token reads, concludes and dissolves
 * at the MACHINE's pace — on a slow renderer that alone outlasted `TRANSFER_DETACH_WAIT_MS`, the token was absorbed in
 * place over Titan's cell, and the satellite it was promised to opened a second later with nobody flying to it. So
 * while a surface that stood at the token's birth is still in the document, the wait goes on; the budget above
 * starts when it has gone. This is the hard ceiling of that extension — a surface that NEVER leaves (a workspace the
 * player keeps open) ends the wait here, absorbed in place, as before.
 */
export const TRANSFER_DETACH_COVER_MAX_MS = 15_000;
/** The residual result pause AFTER a play-reward wave (the scene breathes,
 *  never snaps shut on the last delta chip). */
export const TRANSFER_RESIDUAL_PAUSE_MS = 220;

/** One full flight's motion budget (pop + arc + settle), for safety timers. */
export function transferFlightBudgetMs(): number {
  return TRANSFER_POP_MS + TRANSFER_ARC_MS + TRANSFER_SETTLE_MS;
}

/**
 * The CONCURRENT wave tempo: a wave flying at the same time as a card cover
 * (a placement that pays a card AND resources) runs slightly quicker, so the
 * chips stay ahead of the calmer card and land first — never a different
 * trajectory or easing, only the same flight a touch brisker. Scales every
 * duration of a run (pop/arc/settle, stagger, absorb).
 */
export const TRANSFER_CONCURRENT_PACE = 0.85;

/**
 * The FEATURED tempo: a token that is the beat's whole subject, standing alone on a calm screen (a corporation's
 * production payout — Pristar's 6 M€ born out of its mark while the standard income has already ticked) flies a
 * touch slower, so the eye follows it from the mark to the row. The same arc and easing, every duration longer —
 * and the ceiling of the band: slower would read as a stall.
 */
export const TRANSFER_FEATURED_PACE = 1.35;

/** Normalize a run's `pace`: absent → the standard tempo; a stray value is
 *  clamped to a sane band (a pace can quicken or be featured, never freeze or teleport). */
export function clampTransferPace(pace: number | undefined): number {
  if (pace === undefined || !Number.isFinite(pace)) {
    return 1;
  }
  return Math.min(TRANSFER_FEATURED_PACE, Math.max(0.5, pace));
}

const STANDARD_RESOURCES: ReadonlySet<string> =
  new Set(['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat']);

export function isStandardResource(key: string): boolean {
  return STANDARD_RESOURCES.has(key);
}

/**
 * The rail's key for the TERRAFORM RATING (the score cell) — the ONE key the
 * transfer layer, the panel's hold and every seeder share. The rating rides the
 * `stock` channel under it: its home is the score header's TR cell, not a
 * resource row.
 */
export const RATING_RAIL_KEY = 'rating';

/**
 * The rail's key for the VICTORY POINTS — the score cell's own token (TR55, docs/claude/console/score-cell.md). It
 * rides the `stock` channel like the rating, but its hold is the panel's ONE victory-point hold
 * (`panelRewardHold.vp` / `vpLoss`, signed by `direction`) — never a second map — and it lands on the VP cell's ink.
 */
export const VP_RAIL_KEY = 'vp';

/** Is this spec the score cell's VP token? */
export function isVpTransfer(spec: Pick<ResourceTransferSpec, 'channel' | 'resource'>): boolean {
  return spec.channel === 'stock' && spec.resource === VP_RAIL_KEY;
}

/** The VP token for a signed number of points (a loss walks the same token backwards). */
export function vpTransferSpec(points: number): ResourceTransferSpec {
  return {channel: 'stock', resource: VP_RAIL_KEY, amount: Math.abs(points), ...(points < 0 ? {direction: 'loss' as const} : {})};
}

/**
 * THE RAIL-BOUND GAINS OF A REWARD'S CHIPS — what a «reward on the rail» flies
 * (`railReward.ts`): a standard resource's stock / production gain on its own
 * row, and a TERRAFORM RATING gain on the score cell. Read off the server's
 * own `ActionEffect` vocabulary (the chips the stage showed before the press),
 * so every amount is the server's. Everything else — a cost, a card resource,
 * a card draw, a global parameter, an untyped «any resource» — is not a rail
 * gain and is not listed (`extractPlayRewards` keeps the card-resource half
 * for the surfaces that own a target).
 */
export function railRewardSpecs(effects: ReadonlyArray<ActionEffect>): Array<ResourceTransferSpec> {
  const out: Array<ResourceTransferSpec> = [];
  for (const e of effects) {
    // An IMPLIED chip restates a scale's own step (an ocean's TR beside the ocean): that tick belongs to the board's
    // story, never to a rail flight of its own.
    if (e.direction !== 'gain' || e.amount <= 0 || e.unit !== undefined || e.implied === true) {
      continue;
    }
    if (e.icon === 'tr' && e.note === undefined) {
      out.push({channel: 'stock', resource: RATING_RAIL_KEY, amount: e.amount});
    } else if (e.note === 'production' && isStandardResource(e.icon)) {
      out.push({channel: 'production', resource: e.icon, amount: e.amount});
    } else if (e.note === undefined && isStandardResource(e.icon)) {
      out.push({channel: 'stock', resource: e.icon, amount: e.amount});
    }
  }
  return mergeTransferSpecs(out);
}

/** The rail ROW a spec lands on (`stock:megacredits`, `production:heat`, `stock:rating`) — the key a reward's diff check speaks. */
export function railRowKey(spec: Pick<ResourceTransferSpec, 'channel' | 'resource'>): string {
  return `${spec.channel}:${spec.resource}`;
}

/** The normalized card-resource key (`CardResource` value → icon key) — the
 *  SAME lowercase-hyphen form the server's `cardResourceIcon` produces. */
export function cardResourceKey(value: string): string {
  return value.toLowerCase().replace(/ /g, '-');
}

/**
 * Merge specs that are the SAME game change — one channel, one resource, one
 * target — into a single chip with the summed amount (a wave never flies two
 * identical chips). DELIBERATELY kept apart: stock vs production of the same
 * resource (two different destinations), and the same card-resource going to
 * DIFFERENT chosen hosts. First-seen order is preserved (the card's own
 * reading order); non-positive amounts are dropped.
 */
export function mergeTransferSpecs(specs: ReadonlyArray<ResourceTransferSpec>): Array<ResourceTransferSpec> {
  const out: Array<ResourceTransferSpec> = [];
  for (const spec of specs) {
    if (spec.amount <= 0) {
      continue;
    }
    // A LOSS and a GAIN of one resource are two chips going two ways — never one summed chip.
    const existing = out.find((s) =>
      s.channel === spec.channel && s.resource === spec.resource && s.targetCard === spec.targetCard && (s.direction ?? 'gain') === (spec.direction ?? 'gain'));
    if (existing !== undefined) {
      existing.amount += spec.amount;
    } else {
      out.push({...spec});
    }
  }
  return out;
}

/**
 * Launch delay of flight `i` in a wave of `n` — a compact organized wave:
 * a readable stagger for a few rewards, COMPRESSING as the wave grows so a
 * rich card never stretches into a multi-second parade (the whole wave's
 * spread stays ≈½ s).
 */
/**
 * THE COUNTER'S TICK CADENCE at the touchdowns of one wave: two chips can land
 * in the same frame (a near flight is shorter than a far one launched earlier,
 * a starved renderer folds several frames into one), and one render then shows
 * «4 → 6» — a count no frame ever read as 5. Each tick stands at least this
 * long before the next; a tick is never AHEAD of its touchdown, at most this
 * much behind it. Shared by every scene that ticks a counter per token
 * (TR21's «cities pay», TR24's «the scale step pays»).
 */
export const TOUCHDOWN_TICK_GAP_MS = 90;
/** When a touchdown at `now` may tick, given the previous tick at `last`. */
export function touchdownTickAt(now: number, last: number, gapMs: number): number {
  return Math.max(now, last + gapMs);
}

export function transferWaveDelayMs(i: number, n: number): number {
  const stagger = n <= 4 ? 110 : Math.max(64, Math.round(440 / n));
  return i * stagger;
}

/** Per-flight apex-lift bias — parallel arcs in one wave separate vertically
 *  instead of stacking on one curve (deterministic, hair-sized). */
export function transferLiftBias(i: number): number {
  return ((i % 3) - 1) * 0.18;
}

/**
 * HOW A CHIP LEAVES ITS SOURCE. `toss` — the reward language: a clean upward
 * throw over the higher end (a gain born on a card, flying to the rail). `side`
 * — a DEPARTURE FROM A RAIL ROW (PL-104, the TR35 walk: a price paid off the
 * rail, PL-099's class): the rail is a column of counters, and a toss from one
 * row climbed over the rows above it — the titanium token crossed the steel
 * row and topped out on the M€ plate before falling to the card, reading as a
 * price that passed through the money. A side launch leaves HORIZONTALLY at
 * its own row's height and bends toward its target only once clear of the
 * column, so it never crosses another counter.
 */
export type TransferLaunch = 'toss' | 'side';

/**
 * WHICH LAUNCH a flight takes: a LOSS that leaves a rail row — the stock / production channel, flying from the row's
 * own ink (`targetPointFor`), no run-level destination standing in for the row — leaves SIDEWAYS; everything else
 * (every gain, a card-resource spend leaving a card's face, a run whose «row» is some other surface) is the toss.
 */
export function transferLaunchFor(spec: Pick<ResourceTransferSpec, 'channel' | 'direction'>, runDestination: boolean): TransferLaunch {
  if (spec.direction !== 'loss') {
    return 'toss';
  }
  // A price off the RAIL leaves its row sideways (PL-104); a price off a CARD'S CAPSULE bound for the printed result
  // beside it (PL-140 — TR29 / TR38 / TR40 B) leaves the same way: the side arc never rises above the higher of its
  // two ends, so the token crosses to the result box without an apex over the printed rows above it.
  if (!runDestination) {
    return spec.channel === 'stock' || spec.channel === 'production' ? 'side' : 'toss';
  }
  return spec.channel === 'card-resource' ? 'side' : 'toss';
}

/** How far along the horizontal span the side launch's control point stands — the share of the trip spent «leaving». */
const SIDE_LAUNCH_REACH = 0.75;

/**
 * The SIDE launch: a quadratic whose control point stands at the SOURCE's
 * height, `SIDE_LAUNCH_REACH` of the way across — the tangent at the source is
 * horizontal, y moves as t² (never beyond either end: the curve cannot rise
 * above the higher endpoint nor sink below the lower), x moves monotonically.
 */
export function transferSideArcPlan(from: TransferPoint, to: TransferPoint): TransferArcPlan {
  return {
    p0: from,
    c: {x: from.x + (to.x - from.x) * SIDE_LAUNCH_REACH, y: from.y},
    p1: to,
  };
}

export interface TransferArcPlan {
  /** Quadratic Bézier: P0 = source, C = control, P1 = destination. */
  p0: TransferPoint;
  c: TransferPoint;
  p1: TransferPoint;
}

function clamp(lo: number, hi: number, v: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Plan a transfer arc: a clean upward toss from the source to the panel
 * zone. The apex lift is proportional to the travel, clamped to a calm band
 * (`liftBias` spreads simultaneous arcs of one wave).
 *
 * `ceilingY` — the highest line the chip's CENTRE may reach (the director
 * passes the top of the screen plus the chip's own half). The toss is lifted
 * over the HIGHER endpoint, and a curve through that apex keeps rising past
 * it toward the destination — so every flight into the rail's TOP rows (the
 * rating cell, the M€ row) from lower on the screen left the viewport at the
 * top and came back down onto its row: for a quarter of a second the reward
 * was nowhere, and the player saw a chip arrive out of the bezel rather than
 * out of its cause. An arc that would cross the ceiling is flattened to TOUCH
 * it (the same toss, lower); an arc that stays inside is byte for byte the
 * one it always was. An endpoint already above the line cannot be helped.
 */
export function transferArcPlan(from: TransferPoint, to: TransferPoint, liftBias = 0, ceilingY?: number, launch: TransferLaunch = 'toss'): TransferArcPlan {
  if (launch === 'side') {
    return transferSideArcPlan(from, to);
  }
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const lift = clamp(44, 160, dist * 0.30) * (1 + liftBias);
  const apex = {
    x: (from.x + to.x) / 2,
    y: Math.min(from.y, to.y) - lift,
  };
  // Quadratic control point so the curve PASSES through the apex at t=0.5.
  let cy = 2 * apex.y - (from.y + to.y) / 2;
  if (ceilingY !== undefined && from.y > ceilingY && to.y > ceilingY) {
    // The curve's own minimum is y0 − (y0 − cy)² / (y0 − 2·cy + y1); it equals the ceiling at
    // cy = m − √((y0 − m)(y1 − m)), and rises with cy — so the control point may not go above that.
    cy = Math.max(cy, ceilingY - Math.sqrt((from.y - ceilingY) * (to.y - ceilingY)));
  }
  return {
    p0: from,
    c: {
      x: 2 * apex.x - (from.x + to.x) / 2,
      y: cy,
    },
    p1: to,
  };
}

/**
 * The highest line a chip's centre may reach under `topEdge`: the chip's own half at its largest (the bloom of
 * `transferChipScaleAt`, 1.14) and a hair of air — so the whole token is painted at the top of its arc.
 */
export function transferCeilingY(chipHeight: number, uiScale: number, topEdge = 0): number {
  return topEdge + chipHeight * 0.5 * 1.14 + 6 * uiScale;
}

/**
 * THE CEILING OF ONE FLIGHT: under the cockpit's top rail (`railBottom` — the flight layer paints UNDER the HUD
 * rails, so a chip above that edge is a chip cut in half) when both ends of the flight stand below that line; else
 * under the top of the screen (a row tucked right beneath the rail must still be reachable by a toss); else none —
 * `transferArcPlan` cannot help an endpoint that is itself above the line.
 */
export function transferCeilingFor(from: TransferPoint, to: TransferPoint, chipHeight: number, uiScale: number, railBottom: number): number | undefined {
  for (const edge of [railBottom, 0]) {
    const ceiling = transferCeilingY(chipHeight, uiScale, edge);
    if (from.y > ceiling && to.y > ceiling) {
      return ceiling;
    }
  }
  return undefined;
}

/** The highest point (the smallest y) an arc reaches — its own minimum, endpoints included. */
export function transferArcTop(plan: TransferArcPlan): number {
  const denom = plan.p0.y - 2 * plan.c.y + plan.p1.y;
  const t = denom === 0 ? 0 : (plan.p0.y - plan.c.y) / denom;
  const inner = t > 0 && t < 1 ? transferArcPoint(plan, t).y : Infinity;
  return Math.min(plan.p0.y, plan.p1.y, inner);
}

/** Point on the arc at t ∈ [0,1]. */
export function transferArcPoint(plan: TransferArcPlan, t: number): TransferPoint {
  const u = 1 - t;
  return {
    x: u * u * plan.p0.x + 2 * u * t * plan.c.x + t * t * plan.p1.x,
    y: u * u * plan.p0.y + 2 * u * t * plan.c.y + t * t * plan.p1.y,
  };
}

/**
 * Chip scale along the flight (relative to its natural CSS size): ejected
 * small from the source, blooms just past the pop so the amount is READ at
 * the apex, then settles slightly under natural for the touchdown —
 * approaching the panel, never inflating over it.
 */
export function transferChipScaleAt(t: number): number {
  const k = clamp(0, 1, t);
  if (k <= 0.22) {
    return 0.45 + (1.14 - 0.45) * easeOut(k / 0.22);
  }
  return 1.14 + (0.9 - 1.14) * easeInOut((k - 0.22) / 0.78);
}

/**
 * Spawn point of flight `i` (of `n`) inside the source card's box: the
 * rewards emerge from the card's LOWER (mechanics) band, spread across it so
 * simultaneous chips never hatch from one pixel — the visual truth stays
 * "the reward comes out of the played card".
 */
export function sourceSpawnPoint(rect: TransferRect, i: number, n: number): TransferPoint {
  const spread = n <= 1 ? 0 : (i - (n - 1) / 2) * Math.min(0.16, 0.6 / n);
  return {
    x: rect.x + rect.w * (0.5 + spread),
    y: rect.y + rect.h * 0.72,
  };
}

function easeOut(k: number): number {
  return 1 - (1 - k) * (1 - k);
}

function easeInOut(k: number): number {
  return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
}

// ── play-reward EXTRACTION (the played-card client) ─────────────────────────

export type ExtractPlayRewardsArgs = {
  /**
   * The played card (the target of an `'on this card'` gain) — `undefined` for a source that holds no resource
   * (a party / the enacted law: Turmoil Redux «один фреймворк»), whose chips never land «on this card».
   */
  cardName: CardName | undefined;
  /** The SELECTED branch's preview chips (costs + gains). */
  effects: ReadonlyArray<ActionEffect>;
  /** The selected branch's steps (card-target picks carry `cardResource`). */
  steps: ReadonlyArray<ActionPreviewStep>;
  /** Captured step responses, keyed by step index (the composer's map). */
  stepResponses: Readonly<Record<number, unknown>>;
};

/**
 * The card resource a card-target step ADDS: the server's explicit icon when it
 * set one (the declarative walker does), else the PICKED CARD'S OWN type, read
 * off that card's model in the step's own candidate list.
 *
 * The fallback is what makes the bespoke family work at all, and it is the only
 * HONEST answer for it: Freyja Biodomes adds a microbe or an animal depending on
 * which card you chose, so no single icon could have been stated up front.
 */
/** The step is a replacing law's «where» pick (RX35) — read off the server's own marker, never the title. */
export function divertedStep(step: ActionPreviewStep): boolean {
  return step.kind === 'input' && (step.input as {resourceGainPrompt?: {diverted?: unknown}}).resourceGainPrompt?.diverted !== undefined;
}

function stepCardResource(step: ActionPreviewStep, picked: CardName): string | undefined {
  if (step.kind !== 'input') {
    return undefined;
  }
  if (step.cardResource !== undefined) {
    return step.cardResource;
  }
  // THE SERVER'S PER-CANDIDATE KIND (`resourceGainPrompt.cardResourceByCard` — an «any resource» step, TR53 Frontier
  // Labs: the unit is the CHOSEN card's own kind). A card model carries no `resourceType`, so without the marker the
  // pick's unit flew nowhere: the action's commit carried the price alone (the TR53 e2e witness).
  const input = step.input as {
    cards?: ReadonlyArray<{name: CardName, resourceType?: string}>,
    resourceGainPrompt?: {cardResource?: string, cardResourceByCard?: Partial<Record<CardName, string>>},
  };
  return input.resourceGainPrompt?.cardResourceByCard?.[picked] ?? input.resourceGainPrompt?.cardResource ??
    input.cards?.find((c) => c.name === picked)?.resourceType;
}

/**
 * The premium chips of the option a captured `{type:'or', index, …}` response
 * picked — the server's `OptionMetadata.effects` for that one outcome. Absent
 * response / non-or response / an option with no metadata → `undefined`.
 */
function chosenOptionOf(model: OrOptionsModel, response: unknown): ReadonlyArray<ActionEffect> | undefined {
  const r = response as {type?: string, index?: number} | undefined;
  if (r === undefined || r.type !== 'or' || typeof r.index !== 'number') {
    return undefined;
  }
  const opt = model.options[r.index] as {metadata?: {effects?: ReadonlyArray<ActionEffect>}} | undefined;
  return opt?.metadata?.effects;
}

/**
 * THE CARD A STEP'S ANSWER PICKED — the ONE reader (the reward extractor, the commit rail's spends and VP). An
 * answer may be wrapped: an OPTIONAL CHOICE's pick (TR44's «may add 1 data to ANY card» — `{or, 0, {card}}`) is the
 * same pick one level down, and the data it adds lands on that card's miniature in the composer row (PL-162) —
 * read bare, the wrapper hid the target and the gain fell to the satellite's counter. A declined optional choice
 * (`{or, i, {option}}`) names no card.
 */
export function pickedCardOf(response: unknown): CardName | undefined {
  const r = response as {type?: string, cards?: ReadonlyArray<string>, response?: unknown} | undefined;
  if (r === undefined) {
    return undefined;
  }
  if (r.type === 'or') {
    return pickedCardOf(r.response);
  }
  if (r.type === 'card' && Array.isArray(r.cards) && r.cards.length > 0) {
    return r.cards[0] as CardName;
  }
  return undefined;
}

/**
 * EVERY card a step's answer picked, in the answer's order — a MULTI pick (P78's «a resource on 3 different cards»,
 * the merged `{type: 'card', cards: [A, B, C]}`) names several, and each of them receives the step's amount. The same
 * unwrapping as `pickedCardOf` (an optional choice's pick one level down); a decline names none.
 */
export function pickedCardsOf(response: unknown): ReadonlyArray<CardName> {
  const r = response as {type?: string, cards?: ReadonlyArray<string>, response?: unknown} | undefined;
  if (r === undefined) {
    return [];
  }
  if (r.type === 'or') {
    return pickedCardsOf(r.response);
  }
  return r.type === 'card' && Array.isArray(r.cards) ? r.cards as ReadonlyArray<CardName> : [];
}

/** An optional choice answered with its DECLINE: the effect it offered is not made — nothing to fly. */
export function declinedOptionalChoice(response: unknown): boolean {
  const r = response as {type?: string, response?: {type?: string}} | undefined;
  return r?.type === 'or' && r.response?.type === 'option';
}

/**
 * Which of a play preview's chips are IMMEDIATE resource gains the reward
 * beat should carry — and where each one lands. Reads the server-computed
 * `ActionEffect` vocabulary (the same chips the composer showed), so the
 * amounts are authoritative previews, never client re-derivations:
 *  - a plain standard-resource gain            → `stock`;
 *  - a standard-resource gain noted 'production' → `production`;
 *  - a card-resource gain noted 'on this card'  → the played card itself;
 *  - a card-resource gain noted 'to a card'     → the PRE-SELECTED host,
 *    matched to its card-target step (`step.cardResource === chip.icon`,
 *    steps claimed in order — the desktop `resolveCardTargetChips` rule)
 *    and read from that step's captured `{type:'card', cards:[X]}` response;
 *  - a copy-production pick (`copyProductionBox`) → the CHOSEN card's units
 *    as production specs (what Robotic Workforce actually copies).
 * Everything else — costs, TR, card draws, global parameters, untyped
 * "any resource" gains — is deliberately NOT a transfer (it rides the
 * ordinary commit feedback).
 */
export function extractPlayRewards(args: ExtractPlayRewardsArgs): Array<ResourceTransferSpec> {
  const out: Array<ResourceTransferSpec> = [];
  const claimedSteps = new Set<number>();

  const claimTargetStep = (icon: string): {card: CardName | undefined, declined: boolean} => {
    for (let i = 0; i < args.steps.length; i++) {
      const step = args.steps[i];
      if (claimedSteps.has(i) || step.kind !== 'input') {
        continue;
      }
      // The step's kind is the PICKED card's where the step names none for all of them (a pick over several kinds).
      const picked = pickedCardOf(args.stepResponses[i]);
      if ((picked === undefined ? step.cardResource : stepCardResource(step, picked)) !== icon) {
        continue;
      }
      if ((step.amount ?? 0) <= 0) {
        continue; // a REMOVE pick — never a reward target
      }
      claimedSteps.add(i);
      return {card: picked, declined: declinedOptionalChoice(args.stepResponses[i])};
    }
    return {card: undefined, declined: false};
  };

  for (const e of args.effects) {
    if (e.direction !== 'gain' || e.amount <= 0) {
      continue;
    }
    if (e.note === 'production' && isStandardResource(e.icon)) {
      out.push({channel: 'production', resource: e.icon, amount: e.amount});
    } else if (e.note === undefined && e.unit === undefined && isStandardResource(e.icon)) {
      out.push({channel: 'stock', resource: e.icon, amount: e.amount});
    } else if (e.note === 'on this card' && e.icon !== 'resources') {
      if (args.cardName !== undefined) {
        out.push({channel: 'card-resource', resource: e.icon, amount: e.amount, targetCard: args.cardName});
      }
    } else if (e.icon === 'wild' && e.note === 'of your choice') {
      // «N units of a standard resource of your choice» (`standardResource` — P43): the kind is the answer of the
      // branch's own `resource` step (`{type: 'resource', resource}`), pre-collected — so it flies like any stock gain.
      // A SPEND step (`spendAmount` — P50: «spend 1 ?, … gain 1 ?») is never the gain's: the resource it names LEAVES.
      const at = args.steps.findIndex((step, i) => !claimedSteps.has(i) && step.kind === 'input' && step.input.type === 'resource' &&
        (step.input as {spendAmount?: number}).spendAmount === undefined);
      const answer = at < 0 ? undefined : args.stepResponses[at] as {type?: string, resource?: string} | undefined;
      if (at >= 0 && answer?.type === 'resource' && answer.resource !== undefined && isStandardResource(answer.resource)) {
        claimedSteps.add(at);
        out.push({channel: 'stock', resource: answer.resource, amount: e.amount});
      }
    } else if (e.note === 'to a card' && e.icon !== 'resources') {
      const target = claimTargetStep(e.icon);
      if (target.declined) {
        continue; // «Do not add …» — the player refused the gain; it is not made and must not be flown
      }
      out.push({channel: 'card-resource', resource: e.icon, amount: e.amount, targetCard: target.card});
    }
  }

  /*
   * BESPOKE card-target steps — "pick a card, add N resources to it" with NO
   * gain chip behind them (Freyja Biodomes, Venusian Plants, …). Those cards
   * state the move as the STEP ITSELF (`selectCardStep` with a positive
   * `amount`), not as an `ActionEffect`, so the chip loop above finds nothing
   * and the resources landed on the target with no flight at all — the reward
   * beat's card-to-card machinery was never handed a spec.
   *
   * This reads the SAME fact `selectCardStep` already trusts unconditionally:
   * it derives `vpBox` from this very `amount` because "a step that moves a card
   * resource ALWAYS knows what that does to the card's victory points". If the
   * amount is authoritative enough to compute VP from, it is authoritative
   * enough to fly. Excluded, because their amount means something else: a
   * copy-production pick (handled below) and a repeat-action pick (the
   * candidates are ACTIONS, not resource targets).
   */
  args.steps.forEach((step, i) => {
    if (claimedSteps.has(i) || step.kind !== 'input' || step.repeatAction === true ||
        step.copyProductionBox !== undefined) {
      return;
    }
    const amount = step.amount ?? 0;
    if (amount <= 0) {
      return; // a REMOVE pick is never a reward
    }
    // EVERY picked card receives the step's amount — a MULTI pick (P78: one resource on each of 3 different cards, its
    // own kind on each) is one spec per card, never the first card alone (PL-1146: the other two landed unseen).
    const picked = pickedCardsOf(args.stepResponses[i]);
    if (picked.length === 0) {
      return;
    }
    // A LAW'S «where» (RX35 — the step's marker `resourceGainPrompt.diverted`): the data's token is born on the
    // struck printed unit it replaced — the branch's first struck chip — never on a data icon the face has none of.
    const bornOn = divertedStep(step) ? args.effects.find((e) => e.diverted !== undefined)?.icon : undefined;
    for (const card of picked) {
      const resource = stepCardResource(step, card);
      if (resource === undefined || resource === 'resources') {
        continue;
      }
      claimedSteps.add(i);
      out.push({channel: 'card-resource', resource, amount, targetCard: card, ...(bornOn !== undefined ? {bornOn} : {})});
    }
  });

  /*
   * OR-STEP picks — the branch says WHAT KIND of thing is gained and the step
   * says WHICH ONE («получите любой стандартный ресурс» → titanium). The
   * branch's own chips cannot state it: at preview time the resource does not
   * exist yet, so the chip loop above finds nothing and the reward wave was
   * handed no spec at all — the counters ticked with nothing flying to them,
   * which is the one thing every other gain in the console does not do.
   *
   * The CHOSEN option's `OptionMetadata.effects` are the server's own chips for
   * exactly this outcome (`gainStock` / `gainProduction`), so this reads the
   * same authoritative vocabulary as `args.effects` — never a re-derivation
   * from the option's title.
   */
  args.steps.forEach((step, i) => {
    if (claimedSteps.has(i) || step.kind !== 'input' || step.input.type !== 'or') {
      return;
    }
    const chosen = chosenOptionOf(step.input as OrOptionsModel, args.stepResponses[i]);
    if (chosen === undefined) {
      return;
    }
    claimedSteps.add(i);
    for (const e of chosen) {
      if (e.direction !== 'gain' || e.amount <= 0 || e.unit !== undefined || !isStandardResource(e.icon)) {
        continue;
      }
      out.push({channel: e.note === 'production' ? 'production' : 'stock', resource: e.icon, amount: e.amount});
    }
  });

  // Copy-production picks (Robotic Workforce / Cyberia Systems): the chosen
  // card's positive copied units are REAL immediate production gains.
  args.steps.forEach((step, i) => {
    if (step.kind !== 'input' || step.copyProductionBox === undefined) {
      return;
    }
    const chosen = pickedCardOf(args.stepResponses[i]);
    const units = chosen !== undefined ? step.copyProductionBox[chosen] : undefined;
    if (units === undefined) {
      return;
    }
    for (const key of ['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat'] as const) {
      const n = units[key] ?? 0;
      if (n > 0) {
        out.push({channel: 'production', resource: key, amount: n});
      }
    }
  });

  return mergeTransferSpecs(out);
}
