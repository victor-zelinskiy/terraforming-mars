/*
 * receivingStageModel — PURE, DOM-free composition math for the PLAYED TABLEAU
 * RECEIVING & EFFECT RESOLUTION STAGE: the specialized final scene of the Card
 * Play Workspace (iteration 2 of the workspace landing).
 *
 * WHY A SPECIALIZED SCENE AND NOT THE EMBEDDED OVERVIEW. The full «Разыграно»
 * layout answers «what has this player played?» — five equal columns, real
 * piles, scroll. The landing needs to answer a different question: «where does
 * THIS card physically go, and where does its effect then arrive?». So the
 * stage composes around exactly that:
 *
 *   - ONE SHELF ROW in canonical family order, every pile bottom-anchored to
 *     the same table line with its caption in a fixed lane underneath — the
 *     DESTINATION stands IN ITS OWN SLOT of that row, simply promoted (large),
 *     so «где лежат остальные категории» and «куда легла карта» are one
 *     picture;
 *   - the DESTINATION STACK is the protagonist: a capped strip column
 *     receding upward + the open top card + a RESERVED FRONT ANCHOR the new
 *     card lands into, at a STABLE height whatever the stack holds;
 *   - every other family is a COMPACT PILE: the top card's real HEAD BAND
 *     (cost + name + tags — a face crop, never a deformation) over
 *     closed-pile depth edges; events show the sleeve's own top band the same
 *     way — peripheral tabletop context, never content columns;
 *   - the TOP CARD HANDOFF is geometric, not animated re-layout: the final
 *     stack silhouette (strips + the previous top's future strip + the front
 *     card) is laid out from the first frame; before the dock the previous
 *     top simply OVERFLOWS its strip downward (it is still the open card),
 *     and the arriving card covers it back to a strip — nothing ever moves;
 *   - effect targets (a card in this stack, a mini family, another player's
 *     card) are located by the same strip identity, emerge from it and
 *     return into it.
 *
 * All px knobs are authored for the 1080p logical space and multiplied by
 * `uiScale` (conUiScale()), mirroring the sibling planners.
 */

import {CardName} from '@/common/cards/CardName';
import {Tag} from '@/common/cards/Tag';
import {EffectForecastFact} from '@/common/models/EffectForecastModel';
import {CardType} from '@/common/cards/CardType';
import {CardModel} from '@/common/models/CardModel';
import {Color} from '@/common/Color';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import type {OrOptionsModel, PlayerInputModel, SelectCardModel} from '@/common/models/PlayerInputModel';
import {PlayedZones, PLAYED_CARD_NATURAL_W, PLAYED_CARD_NATURAL_H, PLAYED_PEEK_NATURAL} from '@/client/components/console/consolePlayedModel';
import {PlayedCategoryKey} from '@/client/components/console/consolePlayedCategoryModel';
import {ResourceTransferSpec, railRewardSpecs, railRowKey} from '@/client/console/resourceTransfer/resourceTransferModel';
import type {RailAnswerCause} from '@/client/console/resourceTransfer/railReward';

export {PLAYED_CARD_NATURAL_W, PLAYED_CARD_NATURAL_H, PLAYED_PEEK_NATURAL};

/**
 * The DESTINATION family of a card being played — resolved from its manifest
 * TYPE, never from tableau membership: before the commit the card is not in
 * the tableau at all, and the destination must be known from the arm.
 */
export function familyForCardType(type: CardType | undefined): PlayedCategoryKey | undefined {
  switch (type) {
  case CardType.CORPORATION: return 'corporation';
  case CardType.PRELUDE: return 'prelude';
  case CardType.CEO: return 'ceo';
  case CardType.ACTIVE: return 'active';
  case CardType.AUTOMATED: return 'automated';
  case CardType.EVENT: return 'events';
  default: return undefined;
  }
}

/** The zone a tableau card belongs to (structural, via the built zones). */
export function receivingFamilyOf(zones: PlayedZones, name: string): PlayedCategoryKey | undefined {
  if (zones.events.some((c) => c.name === name)) {
    return 'events';
  }
  if (zones.corporations.some((c) => c.name === name)) {
    return 'corporation';
  }
  if (zones.preludes.some((c) => c.name === name)) {
    return 'prelude';
  }
  if (zones.ceos.some((c) => c.name === name)) {
    return 'ceo';
  }
  if (zones.active.some((c) => c.name === name)) {
    return 'active';
  }
  if (zones.automated.some((c) => c.name === name)) {
    return 'automated';
  }
  return undefined;
}

export function zoneCards(zones: PlayedZones, key: PlayedCategoryKey): ReadonlyArray<CardModel> {
  switch (key) {
  case 'corporation': return zones.corporations;
  case 'prelude': return zones.preludes;
  case 'ceo': return zones.ceos;
  case 'active': return zones.active;
  case 'automated': return zones.automated;
  case 'events': return zones.events;
  }
}

// ── the destination stack view ──────────────────────────────────────────────

/**
 * The stack as the scene renders it. STABLE ACROSS THE COMMIT by
 * construction: the incoming card is excluded from the lying cards whether or
 * not the authoritative tableau already carries it, so the strips and the
 * previous top never change identity mid-scene — the only thing that happens
 * at the reveal is the front anchor gaining its occupant.
 */
export type ReceivingStackView = {
  /** Cards older than the visible strips — drawn as thin depth slivers. */
  hiddenCount: number;
  /** Visible title strips, oldest → newest (the previous top NOT included). */
  strips: ReadonlyArray<CardName>;
  /** The card lying OPEN on top before the dock (undefined — empty stack).
   *  Its future strip position is part of the final silhouette; until the
   *  reveal it overflows that strip downward as the full open card. */
  prevTop?: CardName;
};

export function receivingStackView(
  cards: ReadonlyArray<CardModel>,
  incoming: CardName,
  maxStrips: number,
): ReceivingStackView {
  const lying = cards.filter((c) => c.name !== incoming);
  const prevTop = lying.length > 0 ? (lying[lying.length - 1].name as CardName) : undefined;
  const rest = lying.slice(0, Math.max(0, lying.length - 1));
  const strips = rest.slice(Math.max(0, rest.length - maxStrips)).map((c) => c.name as CardName);
  return {
    hiddenCount: rest.length - strips.length,
    strips,
    prevTop,
  };
}

// ── the layout plan ─────────────────────────────────────────────────────────

/** Depth sliver height (px @ uiScale 1) for cards beyond the strip cap. */
export const RECEIVING_DEPTH_SLIVER = 5;
/** The caption lane UNDER every pile (family label + count), logical px. */
const CAPTION_LANE_H = 34;
/** Air kept above the tallest stack (the crumb needs to breathe), logical px. */
const TOP_AIR = 36;
/** Shelf padding below the caption lane, logical px. */
const SHELF_PAD_B = 10;
/**
 * The destination zoom ladder — largest that fits wins. THE PROTAGONIST IS A THIRD OF THE ZONE (PL-126, the owner's
 * decision 2026-10-10): the ladder once topped out at 0.68, so a roomy zone (every TV stage; the 1080 band too) got
 * the same small stack a cramped one did — on 4K a 230 × 330 px pile at the foot of a 3500 × 1900 px zone for the
 * whole landing. The top rungs let the stack grow with the room; the fit (height, then the shelf's width) still
 * decides, so a cramped zone steps down exactly as before.
 */
const ZOOM_LADDER = [1.0, 0.9, 0.8, 0.68, 0.63, 0.58, 0.53, 0.48];
/** Visible strip cap — enough history to read the stack, never a column. */
export const RECEIVING_MAX_STRIPS = 5;
/**
 * The mini piles' zoom ladder — sized for couch readability of the top
 * card's HEAD BAND (cost + name + tags), stepping down only when the whole
 * shelf row cannot fit the width. Never below the last rung: a pile that
 * cannot fit at the floor overflows honestly (it cannot happen inside the
 * band geometry this stage is given).
 */
const MINI_ZOOM_LADDER = [0.6, 0.53, 0.46, 0.42, 0.38, 0.34];
/** Closed-pile depth edge step (thickness under the top card), logical px. */
export const RECEIVING_MINI_DEPTH = 4;
/** Shelf row gaps, logical px (between minis / around the destination). */
const MINI_GAP = 28;
const DEST_GAP = 44;

export interface ReceivingPlanInput {
  /** Stage box (screen px). */
  availW: number;
  availH: number;
  /** Cards lying in the destination BEFORE the play (excl. incoming). */
  stackCount: number;
  /** Peripheral piles standing beside the destination (incl. foreign). */
  miniCount?: number;
  /** conUiScale() — 1 on non-tv profiles. */
  uiScale?: number;
}

export interface ReceivingPlan {
  /** Destination card zoom (CSS `zoom` on the faces). */
  zoom: number;
  slotW: number;
  cardH: number;
  stripH: number;
  /** How many strips (above the previous top) may show. */
  maxStrips: number;
  /** Depth sliver height (screen px). */
  sliverH: number;
  /** Mini piles: top-band face zoom + box metrics (screen px). */
  miniZoom: number;
  miniW: number;
  /** The visible head band of a mini pile (one card's title lane). */
  miniBandH: number;
  /** One closed-pile depth edge (screen px). */
  miniDepthH: number;
}

function clamp(lo: number, hi: number, v: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Plan the stage. Every pile stands on ONE SHELF LINE (bottom-anchored row,
 * captions in a fixed lane under it), so the reserved front anchor sits at a
 * STABLE height whatever the stack holds — the strips recede upward. The
 * destination fits by HEIGHT (first the strip count, then the zoom ladder);
 * the minis then fit by WIDTH on their own ladder. Deterministic;
 * unit-guarded for monotonicity.
 */
export function planReceivingStage(input: ReceivingPlanInput): ReceivingPlan {
  const s = input.uiScale !== undefined && input.uiScale > 0 ? input.uiScale : 1;
  const budget = Math.max(220 * s, input.availH - (CAPTION_LANE_H + TOP_AIR + SHELF_PAD_B) * s);
  const wantStrips = clamp(0, RECEIVING_MAX_STRIPS, input.stackCount - 1);
  const sliverH = Math.round(RECEIVING_DEPTH_SLIVER * s);
  const slivers = input.stackCount - 1 > wantStrips ? 2 * sliverH : 0;

  // THE SHELF MUST FIT BESIDE THE PROTAGONIST (PL-126): with the ladder reaching 1.0 a roomy-by-height but
  // narrow zone (the Deck's) could let the destination's slot push the minis — even at their floor rung — past
  // the width. A rung whose slot leaves the shelf no room steps down; the last rung stands, as it always did.
  const minis = Math.max(0, input.miniCount ?? 0);
  const shelfAtFloorW = minis > 0 ?
    2 * DEST_GAP * s + minis * PLAYED_CARD_NATURAL_W * MINI_ZOOM_LADDER[MINI_ZOOM_LADDER.length - 1] * s + (minis - 1) * MINI_GAP * s :
    0;
  const rowCapW = input.availW - 24 * s;

  let zoom = ZOOM_LADDER[ZOOM_LADDER.length - 1] * s;
  let maxStrips = 0;
  for (const step of ZOOM_LADDER) {
    const z = step * s;
    const cardH = PLAYED_CARD_NATURAL_H * z;
    const stripH = PLAYED_PEEK_NATURAL * z;
    // prev top occupies ONE strip slot; the front card the full height.
    const prevStrip = input.stackCount > 0 ? stripH : 0;
    const fit = Math.floor((budget - cardH - prevStrip - slivers) / stripH);
    // The rung under test stands until a better one is found — the ladder's last rung whatever the fit.
    zoom = z;
    maxStrips = clamp(0, wantStrips, Math.max(0, fit));
    if (PLAYED_CARD_NATURAL_W * z + shelfAtFloorW > rowCapW) {
      continue;
    }
    if (fit >= wantStrips) {
      break;
    }
    // The largest zoom that still shows at least a couple of strips wins over
    // a smaller zoom with full history — the stack is a scene, not a browser.
    if (maxStrips >= 2 || wantStrips < 2) {
      break;
    }
  }
  const slotW = PLAYED_CARD_NATURAL_W * zoom;

  // Minis fit by WIDTH beside the solved destination — the ladder steps down
  // only when the whole shelf row would not fit; the last rung stands.
  let miniZoom = MINI_ZOOM_LADDER[MINI_ZOOM_LADDER.length - 1] * s;
  for (const step of MINI_ZOOM_LADDER) {
    const mz = step * s;
    const rowW = slotW + (minis > 0 ? 2 * DEST_GAP * s : 0) +
      minis * PLAYED_CARD_NATURAL_W * mz + Math.max(0, minis - 1) * MINI_GAP * s;
    if (rowW <= rowCapW) {
      miniZoom = mz;
      break;
    }
  }
  return {
    zoom,
    slotW,
    cardH: PLAYED_CARD_NATURAL_H * zoom,
    stripH: PLAYED_PEEK_NATURAL * zoom,
    maxStrips,
    sliverH,
    miniZoom,
    miniW: Math.round(PLAYED_CARD_NATURAL_W * miniZoom),
    miniBandH: Math.round(PLAYED_PEEK_NATURAL * miniZoom),
    miniDepthH: Math.max(2, Math.round(RECEIVING_MINI_DEPTH * s)),
  };
}

// ── the compact helper minis ────────────────────────────────────────────────

export type ReceivingMini = {
  /** DOM key — family, or family + owner colour for a foreign tableau. */
  id: string;
  family: PlayedCategoryKey;
  count: number;
  /**
   * The card whose HEAD BAND identifies the pile — the TOP card of the
   * family (undefined for events: a face-down pile is identified by the
   * sleeve, never a printed head).
   */
  topName?: CardName;
  isEvents: boolean;
  /** Closed-pile depth edges to draw under the top card (0–2, honest ≤). */
  depth: number;
  /** Present on a FOREIGN owner's mini (an effect target's tableau). */
  ownerColor?: Color;
  ownerName?: string;
};

/** Depth edges an N-card pile shows — bounded by design, never per-card. */
export function miniDepthFor(count: number): number {
  return clamp(0, 2, count - 1);
}

const FAMILY_ORDER: ReadonlyArray<PlayedCategoryKey> =
  ['corporation', 'prelude', 'ceo', 'active', 'automated', 'events'];

/** The viewer's peripheral families — every non-empty family EXCEPT the
 *  destination, in canonical table order. */
export function receivingMinis(zones: PlayedZones, destination: PlayedCategoryKey): ReadonlyArray<ReceivingMini> {
  const out: Array<ReceivingMini> = [];
  for (const key of FAMILY_ORDER) {
    if (key === destination) {
      continue;
    }
    const cards = zoneCards(zones, key);
    if (cards.length === 0) {
      continue;
    }
    out.push({
      id: key,
      family: key,
      count: cards.length,
      topName: key === 'events' ? undefined : (cards[cards.length - 1].name as CardName),
      isEvents: key === 'events',
      depth: miniDepthFor(cards.length),
    });
  }
  return out;
}

/**
 * Minis for FOREIGN effect targets: one per (owner, family) that holds a
 * target card — the other player's tableau enters the scene as the same
 * compact primitive, named and colour-marked. Prepared at prewarm (targets
 * are known at arm), so a foreign delivery never mounts UI mid-flight.
 */
export function foreignTargetMinis(
  players: ReadonlyArray<PublicPlayerModel>,
  viewerColor: Color,
  targets: ReadonlyArray<CardName>,
  zonesOf: (tableau: ReadonlyArray<CardModel>) => PlayedZones,
): ReadonlyArray<ReceivingMini> {
  const out: Array<ReceivingMini> = [];
  for (const p of players) {
    if (p.color === viewerColor) {
      continue;
    }
    const owned = targets.filter((t) => p.tableau.some((c) => c.name === t));
    if (owned.length === 0) {
      continue;
    }
    const zones = zonesOf(p.tableau);
    const families = new Set<PlayedCategoryKey>();
    for (const t of owned) {
      const fam = receivingFamilyOf(zones, t);
      if (fam !== undefined) {
        families.add(fam);
      }
    }
    for (const fam of FAMILY_ORDER) {
      if (!families.has(fam)) {
        continue;
      }
      const cards = zoneCards(zones, fam);
      out.push({
        id: `${fam}:${p.color}`,
        family: fam,
        count: cards.length,
        topName: fam === 'events' ? undefined : (cards[cards.length - 1].name as CardName),
        isEvents: fam === 'events',
        depth: miniDepthFor(cards.length),
        ownerColor: p.color,
        ownerName: p.name,
      });
    }
  }
  return out;
}

// ── effect delivery grouping ────────────────────────────────────────────────

export type CardTargetGroup = {
  target: CardName;
  specs: ReadonlyArray<ResourceTransferSpec>;
  /** The target IS the newly played card (no emergence — it is the front). */
  self: boolean;
};

/** Split a play's reward wave into the RAIL half (stock / production — the
 *  left panel) and the CARD half (resources landing on physical cards). */
export function splitPlayRewards(specs: ReadonlyArray<ResourceTransferSpec>): {
  railSpecs: ReadonlyArray<ResourceTransferSpec>,
  cardSpecs: ReadonlyArray<ResourceTransferSpec>,
} {
  const railSpecs = specs.filter((s) => s.channel !== 'card-resource');
  const cardSpecs = specs.filter((s) => s.channel === 'card-resource' && s.targetCard !== undefined);
  return {railSpecs, cardSpecs};
}

/** Group the card half by physical target, SELF first (the front card is
 *  already the protagonist — its own gain is the natural opening beat),
 *  then the other targets in first-seen order. */
export function cardTargetGroups(
  cardSpecs: ReadonlyArray<ResourceTransferSpec>,
  playedCard: CardName,
): ReadonlyArray<CardTargetGroup> {
  const order: Array<CardName> = [];
  const byTarget = new Map<CardName, Array<ResourceTransferSpec>>();
  for (const spec of cardSpecs) {
    const target = spec.targetCard;
    if (target === undefined) {
      continue;
    }
    if (!byTarget.has(target)) {
      byTarget.set(target, []);
      order.push(target);
    }
    byTarget.get(target)?.push(spec);
  }
  order.sort((a, b) => Number(b === playedCard) - Number(a === playedCard));
  return order.map((target) => ({
    target,
    specs: byTarget.get(target) ?? [],
    self: target === playedCard,
  }));
}

/**
 * THE STEPS OF A RECEIVING SEQUENCE (PL-1146 — P78 «a resource on 3 different cards»). One play can feed SEVERAL cards
 * of the table; played one card after another (emerge · pay · read · settle, ×N) the scene grew by a whole phrase per
 * card, and before this the extractor handed the stage the FIRST card only — the other two landed unseen. The law:
 *   · the played card ITSELF is its own step (it IS the front — nothing emerges);
 *   · every OTHER card of the same wave is ONE step — they rise TOGETHER and stand side by side, the tokens fly as ONE
 *     wave (each onto its own card's capsule, the transfer framework's own stagger), ONE read, they settle together —
 *     so three cards cost one phrase plus a stagger, never three phrases;
 *   · a host without the wave hooks keeps the old one-by-one sequence (honest, only longer).
 * Pure over the groups — the order of `cardTargetGroups` (the played card first) is kept.
 */
export type ReceiveStep = {kind: 'one', group: CardTargetGroup} | {kind: 'wave', groups: ReadonlyArray<CardTargetGroup>};

export function receiveSteps(groups: ReadonlyArray<CardTargetGroup>, hooks: {emergeTargets?: unknown, settleTargets?: unknown}): Array<ReceiveStep> {
  const self = groups.filter((g) => g.self);
  const others = groups.filter((g) => !g.self);
  const out: Array<ReceiveStep> = self.map((group) => ({kind: 'one', group}));
  if (others.length > 1 && hooks.emergeTargets !== undefined && hooks.settleTargets !== undefined) {
    out.push({kind: 'wave', groups: others});
  } else {
    out.push(...others.map((group): ReceiveStep => ({kind: 'one', group})));
  }
  return out;
}

// ── THE TABLE'S ANSWER TO A PLAY (К-S1 — PL-124) ────────────────────────────

/**
 * A REACTION OF THE TABLE to the play — a card of the viewer's own tableau
 * that the play woke (a holder paid by the played card's tag: TR05's science
 * data, Decomposers' microbe, TR38's microbe / animal data), read off the
 * EXACT forecast facts the composer showed BEFORE the press and verified
 * against the two views in the apply block (the rail's own class,
 * `verifyRailReward` — a counter that moved otherwise is never flown). The
 * spec lands on the holder's capsule; `tag` names the PRINTED TAG of the
 * landed card the chip is born on — the cause, where the eye looks for it —
 * and is absent for a hook that names no tag (the chip is born on the card).
 */
export type PlayReaction = {spec: ResourceTransferSpec, tag?: Tag};

/**
 * The reactions the forecast PROMISES this seat (pure): only an `exact` fact
 * addressed to «you» whose source is a CARD — a CORPORATION included (TR81
 * Lotus Innovations' data on itself for a play's rating: the corporation lies
 * in the receiving stage's own zone and rises out of it) — and only its «on this card»
 * gains of a real card resource. A question (`asks`), a deferred payout, an
 * uncomputed reaction (`unknown`) and another seat's gain are named on the
 * composer and NEVER flown — a flight of a number the server may not apply is
 * a lie. Order: the forecast's own (the server's reactor order).
 */
/**
 * THE TABLE'S RAIL ANSWERS THAT HAVE A CAUSE PRINTED ON THE PLAYED CARD (T06 GMO Contract — «Сработает: +2 M€ ·
 * Контракты на ГМО»): every EXACT fact addressed to «you», sourced by a CARD and woken by a TAG of the played card
 * (`reasonTag` — a hook that pays per tag states one fact per printed tag), as its rail row's CAUSES — the tag and the
 * share it pays. The play scene births one token per cause on the landed card's printed tag. Pure.
 */
export function railAnswerTags(facts: ReadonlyArray<EffectForecastFact> | undefined): Partial<Record<string, Array<RailAnswerCause>>> {
  const out: Partial<Record<string, Array<RailAnswerCause>>> = {};
  for (const fact of facts ?? []) {
    if (fact.certainty !== 'exact' || fact.recipient.kind !== 'you' || fact.source.kind !== 'card' || fact.reasonTag === undefined) {
      continue;
    }
    for (const spec of railRewardSpecs(fact.effects)) {
      (out[railRowKey(spec)] ??= []).push({tag: fact.reasonTag, amount: spec.amount});
    }
  }
  return out;
}

/**
 * THE RATING'S CARD ANSWERS (TR81 Lotus Innovations — «a data here for every step of your rating»): an exact fact
 * addressed to «you», sourced by a card or a corporation on the RATING channel (`tr-increase`), its «on this card»
 * gains of a real card resource as CAPSULE rows. They are the answer to the play's TR, so they ride the play's rail half
 * with the other answers to it (the Greens' M€): held and declared in the apply block, born on the reactor's effect row
 * one beat after the TR's touchdown — the reactor risen out of its place on the receiving stage. Pure.
 */
export function ratingAnswerSpecs(facts: ReadonlyArray<EffectForecastFact> | undefined): Array<ResourceTransferSpec> {
  const out: Array<ResourceTransferSpec> = [];
  for (const fact of facts ?? []) {
    if (fact.certainty !== 'exact' || fact.recipient.kind !== 'you' || fact.source.channel !== 'tr-increase' ||
        (fact.source.kind !== 'card' && fact.source.kind !== 'corporation')) {
      continue;
    }
    for (const effect of fact.effects) {
      if (effect.direction === 'gain' && effect.amount > 0 && effect.note === 'on this card' && effect.icon !== 'resources' && effect.unit === undefined) {
        out.push({channel: 'card-resource', resource: effect.icon, amount: effect.amount, targetCard: fact.source.name as CardName});
      }
    }
  }
  return out;
}

/**
 * WHAT THE PLAYER's ANSWERS LAID ON CARDS (#387, the player's game 298000). A question of the table answered in the composer
 * may name a CARD — EcoTec's «a microbe to ANY card» — and its unit lands in the play's own response, on the very capsule an
 * exact answer promises: Decomposers played under EcoTec takes one for its own tag and one the player put there. The unit is
 * the reactor's to show (the chain flies it off its card); the landing scene only has to KNOW of it, or its check reads +2
 * against its own +1 and refuses a true answer. Pure.
 */
export function answeredCardGains(
  answered: ReadonlyArray<{input: PlayerInputModel, response: unknown}>, kindOf: (card: CardName) => string | undefined,
): Array<ResourceTransferSpec> {
  const out: Array<ResourceTransferSpec> = [];
  type Answer = {type?: string, index?: number, response?: Answer, cards?: ReadonlyArray<string>};
  for (const {input, response} of answered) {
    const answer = response as Answer | undefined;
    const pick = answer?.type === 'or' && input.type === 'or' ? {input: (input as OrOptionsModel).options[answer.index ?? -1], response: answer.response} :
      {input, response: answer};
    const gain = pick.input?.type === 'card' ? (pick.input as SelectCardModel).resourceGainPrompt : undefined;
    if (gain === undefined || pick.response?.type !== 'card') {
      continue;
    }
    for (const card of pick.response.cards ?? []) {
      const resource = kindOf(card as CardName);
      if (resource !== undefined) {
        out.push({channel: 'card-resource', resource, amount: gain.amount ?? 1, targetCard: card as CardName});
      }
    }
  }
  return out;
}

/**
 * …AND WHAT THE TABLE'S ANSWERS TAKE OFF CARDS, as the losses they are (the campaign's pilot, 2026-12-28: Regolith Eaters under Pharmacy Union — the science tag
 * removes a disease for a TR, the microbe tag adds one: a capsule promised +1 stood where it was, and its token was refused). Flown by nobody here — the loss is the
 * reactor's own story; the check of an answer landing on the same capsule knows it.
 */
export function playCardReactionPrices(facts: ReadonlyArray<EffectForecastFact> | undefined): Array<ResourceTransferSpec> {
  return (facts ?? [])
    .filter((fact) => fact.certainty === 'exact' && fact.recipient.kind === 'you' && (fact.source.kind === 'card' || fact.source.kind === 'corporation'))
    .flatMap((fact) => fact.effects.flatMap((effect) => {
      const target = (effect.host ?? (effect.note === 'on this card' ? fact.source.name : undefined)) as CardName | undefined;
      return effect.direction !== 'cost' || effect.amount <= 0 || target === undefined || effect.icon === 'resources' || effect.unit !== undefined ? [] :
        [{channel: 'card-resource' as const, resource: effect.icon, amount: effect.amount, targetCard: target, direction: 'loss' as const}];
    }));
}

export function playCardReactions(facts: ReadonlyArray<EffectForecastFact> | undefined): Array<PlayReaction> {
  const out: Array<PlayReaction> = [];
  for (const fact of facts ?? []) {
    if (fact.certainty !== 'exact' || fact.recipient.kind !== 'you' || (fact.source.kind !== 'card' && fact.source.kind !== 'corporation')) {
      continue;
    }
    // An answer to the RATING the play gains is the rating's answer (`ratingAnswerSpecs`) — it rides the rail half after
    // the TR's own touchdown, never the holders' group BEFORE the TR (a reaction never lands before its cause).
    if (fact.source.channel === 'tr-increase') {
      continue;
    }
    for (const effect of fact.effects) {
      // THE CARD IT LANDS ON is the chip's HOST — the engine stamps it from the builders' own vocabulary: «on this card»
      // is the reacting source's own pool, «on the played card» the card being played (#396 — Viral Enhancers' answered
      // «a microbe on THAT card»). A chip with no host (a target a later step chooses) is never promised.
      const target = (effect.host ?? (effect.note === 'on this card' ? fact.source.name : undefined)) as CardName | undefined;
      if (effect.direction !== 'gain' || effect.amount <= 0 || target === undefined || effect.icon === 'resources' || effect.unit !== undefined) {
        continue;
      }
      out.push({
        spec: {channel: 'card-resource', resource: effect.icon, amount: effect.amount, targetCard: target},
        ...(fact.reasonTag !== undefined ? {tag: fact.reasonTag} : {}),
      });
    }
  }
  return out;
}
