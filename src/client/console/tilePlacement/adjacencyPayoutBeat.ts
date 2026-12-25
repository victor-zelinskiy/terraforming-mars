/*
 * THE ADJACENCY PAYOUT BEAT — "I built next to it, so THAT neighbour paid me".
 *
 * TWO MATERIALS, ONE PHYSICAL STATEMENT. The water pays by the engine's own
 * rule; a GROVE pays only while an enacted resolution says so (Turmoil Redux,
 * «Forestry Support»). Both are the same event — a neighbour answers the tile
 * that just landed beside it — so they share this module's every mechanic
 * (the shoreline pulse, the condensation, the handoff to the Resource
 * Transfer Framework, the one-shot release discipline) and differ only in
 * their MATERIAL: the palette in CSS (the Ares wake's precedent — one
 * language, `--ares` / `--grove` repaint it) and WHAT condenses (the water
 * yields one coin; a grove yields a coin AND a plant).
 *
 * THE OCEAN HALF, unchanged:
 *
 * ONE implementation, TWO callers. The server grants the M€ and names WHICH
 * neighbours paid (`thisPlayer.lastOceanBonus`) for every placement that runs
 * through `Game.grantPlacementBonuses` — and that includes the placements
 * where NO TILE lands: Mars Nomads moving its camp collects the destination's
 * placement bonus «as if placing a special tile there», ocean adjacency
 * included. So the beat cannot live inside the tile-placement transaction:
 * the camp hop is the same physical statement about the same water, and it
 * must be the SAME animation, never a second dialect of it.
 *
 * (What is NOT here is equally load-bearing: Ares adjacency, Turmoil
 * placement bonuses and the Arcadian M€ are gated on `space.tile !== undefined`
 * server-side, so a camp move earns none of them — the card's own published
 * ruling. A scene that flew them would be lying about money.)
 *
 * Anatomy per paying ocean: the shoreline it shares with the placement WAKES
 * (a local swell that drifts to the shore under an opening ring), an M€ coin
 * CONDENSES out of that light just inside the water, and the coin is handed
 * to the shared Resource Transfer Framework — same arc, same halo, same
 * touchdown as every other reward in the game. One ocean → one coin, always.
 *
 * The DELTA CHIP is deliberately AGGREGATED by the CALLER: the panel hold
 * covers the whole payout and is released ONCE, when the last coin lands, so
 * the counter announces «+2/+4/+6 M€» once — the individual sources are told
 * by the coins themselves.
 *
 * Ownership: the staging state + this choreography live here; the DOM is the
 * board payout stage (`ConsoleTilePlacementLayer`, which registers its ocean
 * pieces through `registerOceanBeatStage`); the tweens are the shared
 * tilePlacementDirector.
 */

import {reactive, nextTick} from 'vue';
import {OceanAdjacencyBonusModel} from '@/common/models/OceanAdjacencyBonusModel';
import {GreeneryAdjacencyBonusModel} from '@/common/models/GreeneryAdjacencyBonusModel';
import {motionMs} from '@/client/components/motion/motionTokens';
import {
  TileRect,
  OCEAN_PULSE_MS, OCEAN_COIN_LEAD_MS, OCEAN_COIN_FORM_MS, OCEAN_BEAT_BREATH_MS,
  OCEAN_COIN_LIFT_PX, OCEAN_COIN_SPARKS, OCEAN_COIN_T, OCEAN_PULSE_T, OCEAN_PULSE_DRIFT,
  oceanEdgePoint, oceanShoreDirection, oceanTransferSpecs, oceanWaveLeadMs,
} from '@/client/console/tilePlacement/tilePlacementModel';
import {
  playOceanActivation, playOceanCoinMaterialize, playOceanCoinHandoff, killOceanTweens,
} from '@/client/console/tilePlacement/tilePlacementDirector';
import {ResourceTransferSpec, TransferEndLike, TransferPoint, transferWaveDelayMs} from '@/client/console/resourceTransfer/resourceTransferModel';
import {span} from '@/client/console/session/sessionWaits';
import {sessionState} from '@/client/console/session/consoleSession';
import {flightNotBegun, runToldTransfers} from '@/client/console/resourceTransfer/toldTransfers';
import {declareStory} from '@/client/console/story/storyBook';

/** What of this module is promised as a flight of tokens (FREEZE ZERO, stage 8): not flown, it is said — by whose it was. */
const OCEAN_PAYOUT_STORY = declareStory('token:ocean-payout', {
  says: 'the water beside the tile pays its neighbour: coins rise from the oceans and fly to the rail',
  witness: 'touchdown',
  measured: true,
});
const GROVE_PAYOUT_STORY = declareStory('token:grove-payout', {
  says: 'the greeneries beside the tile pay by the law: chips rise from the groves and fly to the rail',
  witness: 'touchdown',
  measured: true,
});

/**
 * THE REACTOR AS THE BIRTH PLACE («СРАБАТЫВАНИЕ КАРТЫ», iteration 4): a payout an ENACTED LAW makes (Forestry
 * Support's groves, Development Craze's water again) is the law's reaction — the caller hands the attached reactor
 * flight's `originOf` in, and when EVERY chip of the beat has a printed icon on the risen (or in-place) face to be
 * born on, the chips leave THAT face: the neighbours still WAKE (the pulse is the cause), nothing condenses in them,
 * and the token is not a board-sourced one (it leaves a face over the board, lit). One end short → the whole beat
 * keeps its own choreography (the chips condense in the neighbours), never half of each.
 */
export type ReactorOrigin = (spec: ResourceTransferSpec) => TransferEndLike | undefined;

function reactorEndsFor(originOf: ReactorOrigin | undefined, specs: ReadonlyArray<ResourceTransferSpec>): Array<TransferEndLike> | undefined {
  if (originOf === undefined) {
    return undefined;
  }
  const ends = specs.map((spec) => originOf(spec));
  return ends.every((e): e is TransferEndLike => e !== undefined) ? ends : undefined;
}

/**
 * ONE paying ocean, ready to be staged: where its water wakes, where its coin
 * condenses, and which way the shore faces. All viewport-space (measured live
 * from the real hexes), so board zoom / TV scale need no compensation.
 */
export type OceanCoinProxy = {
  id: number,
  /** The M€ this single ocean pays (the numeral struck on its coin). */
  amount: number,
  /** The coin's birth point — just inside the water, lifted off the surface. */
  at: TransferPoint,
  /** The activation pulse's centre — nearer the shared shore. */
  pulseAt: TransferPoint,
  /** The pulse's box size (proportional to the ocean hex, never fixed px). */
  pulseSize: number,
  /** Unit vector ocean → placement (the light drifts along it). */
  shore: TransferPoint,
  /** How far back into the water the pulse's light starts, in px. */
  drift: number,
};

/** The staged coins the payout stage renders (empty = the beat is not up). */
export const oceanBeatState = reactive({
  coins: [] as Array<OceanCoinProxy>,
});

export function isOceanBeatStaged(): boolean {
  return oceanBeatState.coins.length > 0;
}

/** The DOM the payout stage lends this beat, index-aligned with `coins`. */
export type OceanStageEls = {
  pulses: ReadonlyArray<HTMLElement>,
  coins: ReadonlyArray<HTMLElement>,
};

let stage: {els: () => OceanStageEls | undefined} | undefined;

export function registerOceanBeatStage(handle: {els: () => OceanStageEls | undefined}): () => void {
  stage = handle;
  return () => {
    if (stage === handle) {
      stage = undefined;
    }
  };
}

export type OceanBeatOpts = {
  /** The SERVER's own breakdown for THIS placement (already matched to it). */
  bonus: OceanAdjacencyBonusModel,
  /** The live rect of the hex that was placed on / moved onto. */
  tileRect: TileRect,
  uiScale: number,
  /** Wave tempo (≤1 = quicker — the caller's concurrent-payout decision);
   *  paces the coin cascade AND the chips together. Default 1. */
  pace?: number,
  /** Is the CALLING transaction still alive? (an abort must strand nothing). */
  alive: () => boolean,
  /** Release the aggregated panel hold — called EXACTLY once, however the
   *  beat ends (all coins landed, degraded, aborted). */
  release: () => void,
  /** The calm breath before the water wakes (default `OCEAN_BEAT_BREATH_MS`). A member of the landing's ONE wave
   *  (the tile language, W6) passes 0 — the wave's own stagger is its beat. */
  breathMs?: number,
  /** The attached REACTOR's birth places (the law's face) — see `ReactorOrigin`. */
  originOf?: ReactorOrigin,
};

/** The groves' payout has nowhere to be told — said for its host, whose landing could not be measured, as for this beat. */
export function groveNotShown(what: string): void {
  flightNotBegun(GROVE_PAYOUT_STORY, 'not-measured', what);
}

/**
 * Play it. Degrades honestly at every step (no stage, unmeasurable hexes, an
 * rAF stall): the hold is released and the reward is announced by its delta
 * chip alone. Never rejects.
 */
export async function runOceanAdjacencyBeat(opts: OceanBeatOpts): Promise<void> {
  let released = false;
  const release = () => {
    if (!released) {
      released = true;
      opts.release();
    }
  };
  if (typeof document === 'undefined') {
    release();
    return;
  }
  const coins = buildOceanCoins(opts.bonus, opts.tileRect, opts.uiScale);
  if (coins.length === 0) {
    flightNotBegun(OCEAN_PAYOUT_STORY, 'not-measured', 'no ocean beside the tile could be measured');
    release();
    return;
  }

  // One calm breath after the cause (the tile — or the camp — has settled),
  // then the water responds.
  await wait(motionMs(opts.breathMs ?? OCEAN_BEAT_BREATH_MS));
  if (!opts.alive()) {
    flightNotBegun(OCEAN_PAYOUT_STORY, 'host-gone', 'the landing was over before the water answered', coins.length);
    release();
    return;
  }
  oceanBeatState.coins = coins;
  await nextTick(); // the stage mounts the pulses + coins
  const els = stage?.els();
  if (!opts.alive() || els === undefined ||
      els.coins.length !== coins.length || els.pulses.length !== coins.length) {
    oceanBeatState.coins = [];
    flightNotBegun(OCEAN_PAYOUT_STORY, opts.alive() ? 'not-measured' : 'host-gone', opts.alive() ? 'the stage did not mount its coins' : 'the landing was over before the water answered', coins.length);
    release();
    return;
  }

  // The cascade uses the framework's OWN per-index wave stagger, so each coin
  // finishes forming exactly as its chip is born on it — for any ocean count,
  // and compressing automatically when several oceans pay at once. The
  // caller's pace rides both halves (coins + chips) so they stay one event.
  const pace = opts.pace ?? 1;
  const delays = coins.map((_, i) => Math.round(motionMs(transferWaveDelayMs(i, coins.length)) * pace));
  const specs = oceanTransferSpecs(coins.length, opts.bonus.perOcean);
  // THE LAW'S OWN FACE as the birth place (iteration 4): the water wakes as the cause, nothing condenses in it.
  const reactorEnds = reactorEndsFor(opts.originOf, specs);
  playOceanActivation(els.pulses, {
    delays,
    shores: coins.map((c) => c.shore),
    drifts: coins.map((c) => c.drift),
    pulseMs: motionMs(OCEAN_PULSE_MS),
  });
  if (reactorEnds === undefined) {
    playOceanCoinMaterialize(els.coins, {
      delays,
      leadMs: motionMs(OCEAN_COIN_LEAD_MS),
      formMs: motionMs(OCEAN_COIN_FORM_MS),
      sparks: OCEAN_COIN_SPARKS,
    });
  }
  await wait(motionMs(oceanWaveLeadMs()));
  if (!opts.alive()) {
    oceanBeatState.coins = [];
    release();
    return;
  }
  if (reactorEnds === undefined) {
    playOceanCoinHandoff(els.coins, {delays, uiScale: opts.uiScale});
  }

  let arrived = 0;
  await runToldTransfers(OCEAN_PAYOUT_STORY, `${coins.length} coin(s)`, {
    specs,
    origins: reactorEnds ?? coins.map((c) => c.at),
    source: reactorEnds !== undefined ? {} : {point: {x: opts.tileRect.x + opts.tileRect.w / 2, y: opts.tileRect.y + opts.tileRect.h / 2}},
    arrival: 'auto',
    pace,
    fromBoard: reactorEnds === undefined,
    // ONE aggregated release, only once EVERY coin of this bonus has landed.
    // (`onArrive` can legitimately fire more than once per spec — the wave's
    // safety net re-releases everything — hence the guard inside `release`.)
    onArrive: () => {
      arrived++;
      if (arrived >= coins.length) {
        release();
      }
    },
  });
  release(); // no-op when the arrivals already did it
  oceanBeatState.coins = [];
}

/** Abort/unmount: drop the staged coins and kill their tweens (idempotent). */
export function abortOceanBeat(): void {
  const els = stage?.els();
  if (els !== undefined) {
    killOceanTweens([...els.pulses, ...els.coins]);
  }
  oceanBeatState.coins = [];
}

/**
 * Measure the paying oceans and derive each coin's staging geometry. Oceans
 * whose hex isn't on screen (an off-grid slot, a mid-scroll measurement) are
 * skipped — their share still rides the aggregated delta chip, so the money is
 * never misreported, only its source is not illustrated.
 */
export function buildOceanCoins(
  bonus: OceanAdjacencyBonusModel,
  tileRect: TileRect,
  uiScale: number,
): Array<OceanCoinProxy> {
  const lift = Math.round(OCEAN_COIN_LIFT_PX * uiScale);
  const out: Array<OceanCoinProxy> = [];
  bonus.oceanSpaceIds.forEach((id, i) => {
    const rect = measureHex(id);
    if (rect === undefined) {
      return;
    }
    out.push({
      id: i,
      amount: bonus.perOcean,
      at: oceanEdgePoint(rect, tileRect, OCEAN_COIN_T, lift),
      pulseAt: oceanEdgePoint(rect, tileRect, OCEAN_PULSE_T),
      pulseSize: Math.round(rect.w * 0.66),
      shore: oceanShoreDirection(rect, tileRect),
      drift: Math.round(rect.w * OCEAN_PULSE_DRIFT),
    });
  });
  return out;
}

/**
 * The SERVER's breakdown, accepted only when it names the space THIS
 * transaction acted on and actually paid — a stale snapshot from an earlier
 * input (or the second tile of a two-tile card) can never mis-attribute a
 * payout. Both callers ask this one question.
 */
export function oceanBonusFor(
  bonus: OceanAdjacencyBonusModel | undefined,
  spaceId: string,
): OceanAdjacencyBonusModel | undefined {
  return bonus !== undefined && bonus.spaceId === spaceId &&
    bonus.megacredits > 0 && bonus.oceanSpaceIds.length > 0 ? bonus : undefined;
}

/** The live rect of a board hex (post pan/zoom truth). A local twin of the
 *  placement scene's measurer on purpose: this module is shared BY that
 *  transaction and by the nomad move, so it may import neither. */
function measureHex(spaceId: string): TileRect | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }
  const esc = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ?
    CSS.escape(spaceId) : spaceId;
  const el = document.querySelector<HTMLElement>(`.board-space[data_space_id="${esc}"]`);
  if (el === null) {
    return undefined;
  }
  const r = el.getBoundingClientRect();
  return r.width > 8 && r.height > 8 ? {x: r.left, y: r.top, w: r.width, h: r.height} : undefined;
}

function wait(ms: number): Promise<void> {
  return span(ms);
}

// ───────────────────────── THE GROVE HALF ──────────────────────────────────
/*
 * "I built next to a grove, so THAT grove paid me" — the law's adjacency
 * (Turmoil Redux, «Forestry Support»). Physically the ocean's beat: the shared
 * edge wakes, the value condenses just inside the payer, the chips ride the
 * shared Resource Transfer Framework. Two things differ, both declared:
 *  · the MATERIAL is the canopy — the SAME pulse element with the `--grove`
 *    palette, the Ares wake's precedent (one physics, the colour in CSS);
 *  · a grove pays TWO resources, so it condenses TWO chips, placed
 *    symmetrically across the shore line so neither hides the other.
 */

/** One paying GROVE, staged: where its canopy wakes and which way the edge faces. */
export type GrovePayerProxy = {
  id: number,
  /** The activation pulse's centre — nearer the shared edge. */
  pulseAt: TransferPoint,
  /** The pulse's box size (proportional to the grove hex, never fixed px). */
  pulseSize: number,
  /** Unit vector grove → placement (the light drifts along it). */
  shore: TransferPoint,
  /** How far back into the grove the pulse's light starts, in px. */
  drift: number,
};

/** ONE chip condensing out of a grove — the rate's two halves, one element each. */
export type GroveChipProxy = {
  id: number,
  /** The grove it condenses out of (its pulse's id). */
  grove: number,
  kind: 'megacredits' | 'plants',
  amount: number,
  /** The chip's birth point — just inside the canopy, off the shore line. */
  at: TransferPoint,
};

/** The staged groves + chips the payout stage renders (empty = the beat is not up). */
export const groveBeatState = reactive({
  groves: [] as Array<GrovePayerProxy>,
  chips: [] as Array<GroveChipProxy>,
});

export function isGroveBeatStaged(): boolean {
  return groveBeatState.chips.length > 0;
}

/** The DOM the payout stage lends this beat (pulses index-aligned with `groves`, chips with `chips`). */
export type GroveStageEls = {
  pulses: ReadonlyArray<HTMLElement>,
  chips: ReadonlyArray<HTMLElement>,
};

let groveStage: {els: () => GroveStageEls | undefined} | undefined;

export function registerGroveBeatStage(handle: {els: () => GroveStageEls | undefined}): () => void {
  groveStage = handle;
  return () => {
    if (groveStage === handle) {
      groveStage = undefined;
    }
  };
}

export type GroveBeatOpts = {
  /** The SERVER's own breakdown for THIS placement (already matched to it). */
  bonus: GreeneryAdjacencyBonusModel,
  /** The live rect of the hex that was placed on. */
  tileRect: TileRect,
  uiScale: number,
  pace?: number,
  alive: () => boolean,
  /** Release the aggregated panel hold — called EXACTLY once, however the beat ends. */
  release: () => void,
  /** The attached REACTOR's birth places (the law's face) — see `ReactorOrigin`. */
  originOf?: ReactorOrigin,
};

/**
 * Play it. Degrades honestly at every step (no stage, unmeasurable hexes, an
 * rAF stall): the hold is released and the reward is announced by its delta
 * chips alone. Never rejects.
 */
export async function runGreeneryAdjacencyBeat(opts: GroveBeatOpts): Promise<void> {
  let released = false;
  const release = () => {
    if (!released) {
      released = true;
      opts.release();
    }
  };
  if (typeof document === 'undefined') {
    release();
    return;
  }
  const staged = buildGroveProxies(opts.bonus, opts.tileRect, opts.uiScale);
  if (staged.chips.length === 0) {
    groveNotShown('no greenery beside the tile could be measured');
    release();
    return;
  }

  await wait(motionMs(OCEAN_BEAT_BREATH_MS));
  if (!opts.alive()) {
    flightNotBegun(GROVE_PAYOUT_STORY, 'host-gone', 'the landing was over before the groves answered', staged.chips.length);
    release();
    return;
  }
  groveBeatState.groves = staged.groves;
  groveBeatState.chips = staged.chips;
  await nextTick(); // the stage mounts the pulses + chips
  const els = groveStage?.els();
  if (!opts.alive() || els === undefined ||
      els.pulses.length !== staged.groves.length || els.chips.length !== staged.chips.length) {
    groveBeatState.groves = [];
    groveBeatState.chips = [];
    flightNotBegun(GROVE_PAYOUT_STORY, opts.alive() ? 'not-measured' : 'host-gone', opts.alive() ? 'the stage did not mount its chips' : 'the landing was over before the groves answered', staged.chips.length);
    release();
    return;
  }

  // The cascade is the framework's OWN per-index wave stagger over the CHIPS,
  // so every chip finishes forming exactly as its transfer is born on it; a
  // grove's pulse rides the delay of its FIRST chip (the canopy wakes, then
  // its two values gather out of the lit leaves).
  const pace = opts.pace ?? 1;
  const delays = staged.chips.map((_, i) => Math.round(motionMs(transferWaveDelayMs(i, staged.chips.length)) * pace));
  const pulseDelays = staged.groves.map((g) => {
    const first = staged.chips.findIndex((c) => c.grove === g.id);
    return delays[first < 0 ? 0 : first] ?? 0;
  });
  const specs = staged.chips.map((c) => ({channel: 'stock' as const, resource: c.kind, amount: c.amount}));
  // THE LAW'S OWN FACE as the birth place (iteration 4 — Forestry Support): the groves wake as the cause, nothing
  // condenses in them; the coin and the plant leave the law's printed «2 M€ 1 plant».
  const reactorEnds = reactorEndsFor(opts.originOf, specs);
  playOceanActivation(els.pulses, {
    delays: pulseDelays,
    shores: staged.groves.map((g) => g.shore),
    drifts: staged.groves.map((g) => g.drift),
    pulseMs: motionMs(OCEAN_PULSE_MS),
  });
  if (reactorEnds === undefined) {
    playOceanCoinMaterialize(els.chips, {
      delays,
      leadMs: motionMs(OCEAN_COIN_LEAD_MS),
      formMs: motionMs(OCEAN_COIN_FORM_MS),
      sparks: OCEAN_COIN_SPARKS,
    });
  }
  await wait(motionMs(oceanWaveLeadMs()));
  if (!opts.alive()) {
    groveBeatState.groves = [];
    groveBeatState.chips = [];
    release();
    return;
  }
  if (reactorEnds === undefined) {
    playOceanCoinHandoff(els.chips, {delays, uiScale: opts.uiScale});
  }

  let arrived = 0;
  await runToldTransfers(GROVE_PAYOUT_STORY, `${staged.chips.length} chip(s)`, {
    specs,
    origins: reactorEnds ?? staged.chips.map((c) => c.at),
    source: reactorEnds !== undefined ? {} : {point: {x: opts.tileRect.x + opts.tileRect.w / 2, y: opts.tileRect.y + opts.tileRect.h / 2}},
    arrival: 'auto',
    pace,
    fromBoard: reactorEnds === undefined,
    // ONE aggregated release per RESOURCE family, only once every chip of this
    // bonus has landed — the two counters tick together at the last touchdown.
    onArrive: () => {
      arrived++;
      if (arrived >= staged.chips.length) {
        release();
      }
    },
  });
  release(); // no-op when the arrivals already did it
  groveBeatState.groves = [];
  groveBeatState.chips = [];
}

/** Abort/unmount: drop the staged pieces and kill their tweens (idempotent). */
export function abortGroveBeat(): void {
  const els = groveStage?.els();
  if (els !== undefined) {
    killOceanTweens([...els.pulses, ...els.chips]);
  }
  groveBeatState.groves = [];
  groveBeatState.chips = [];
}

/**
 * Measure the paying groves and derive each piece's staging geometry. A grove
 * whose hex isn't on screen is skipped — its share still rides the aggregated
 * delta chips, so the money is never misreported, only its source is not
 * illustrated. The two chips of one grove sit symmetrically ACROSS the shore
 * line, so a coin never stands on its plant.
 */
export function buildGroveProxies(
  bonus: GreeneryAdjacencyBonusModel,
  tileRect: TileRect,
  uiScale: number,
): {groves: Array<GrovePayerProxy>, chips: Array<GroveChipProxy>} {
  const lift = Math.round(OCEAN_COIN_LIFT_PX * uiScale);
  const groves: Array<GrovePayerProxy> = [];
  const chips: Array<GroveChipProxy> = [];
  bonus.greenerySpaceIds.forEach((id, i) => {
    const rect = measureHex(id);
    if (rect === undefined) {
      return;
    }
    const shore = oceanShoreDirection(rect, tileRect);
    const centre = oceanEdgePoint(rect, tileRect, OCEAN_COIN_T, lift);
    // Perpendicular to the shore: the two values gather side by side.
    const spread = Math.round(rect.w * 0.2);
    const perp = {x: -shore.y, y: shore.x};
    groves.push({
      id: i,
      pulseAt: oceanEdgePoint(rect, tileRect, OCEAN_PULSE_T),
      pulseSize: Math.round(rect.w * 0.66),
      shore,
      drift: Math.round(rect.w * OCEAN_PULSE_DRIFT),
    });
    const pair: ReadonlyArray<{kind: 'megacredits' | 'plants', amount: number, sign: number}> = [
      {kind: 'megacredits', amount: bonus.perGreenery.megacredits, sign: -1},
      {kind: 'plants', amount: bonus.perGreenery.plants, sign: 1},
    ];
    for (const p of pair) {
      if (p.amount <= 0) {
        continue;
      }
      chips.push({
        id: chips.length,
        grove: i,
        kind: p.kind,
        amount: p.amount,
        at: {x: centre.x + perp.x * spread * p.sign, y: centre.y + perp.y * spread * p.sign},
      });
    }
  });
  return {groves, chips};
}

/**
 * The SERVER's breakdown, accepted only when it names the space THIS
 * transaction acted on and actually paid — the ocean's own acceptance rule,
 * for the law's adjacency.
 */
export function greeneryBonusFor(
  bonus: GreeneryAdjacencyBonusModel | undefined,
  spaceId: string,
): GreeneryAdjacencyBonusModel | undefined {
  return bonus !== undefined && bonus.spaceId === spaceId &&
    bonus.greenerySpaceIds.length > 0 &&
    (bonus.megacredits > 0 || bonus.plants > 0) ? bonus : undefined;
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
sessionState('ocean-beat', abortOceanBeat, 590);
