/**
 * @console-shared LIVE — console native stands on this file, so it is NOT covered
 * by the desktop-UI deprecation. Full quality bar applies (tests, guards, i18n).
 * Before changing it, check the console consumers in docs/DESKTOP_DEPRECATION_AUDIT.md.
 */
/*
 * COLONY TRADE PLAN — the PURE shared brain behind the colony-trade confirm
 * surfaces (once the desktop payment modal too; today the console trade
 * composer). It turns the server-authoritative ColonyTradePreviewModel
 * (`/api/game/colony-trade-preview`) + the colony manifest metadata into:
 *
 *   - `tradeSteps`      — the interactive PRE-COLLECT steps, in live prompt
 *                         order (payment → track choice → card targets);
 *   - `tradeNotices`    — display-only lines (auto targets, lost resources,
 *                         "after confirming" notes);
 *   - `buildTradeBatch` — the ONE ordered response array for
 *                         `PlayerInputBatch`, byte-identical to answering the
 *                         live prompts one at a time. The array is truncated
 *                         at the first uncaptured step (graceful fallback —
 *                         the leftover prompt arrives live, nothing breaks).
 *
 * No Vue / DOM / i18n — unit-tested under the server mocha runner
 * (tests/client/components/colonies/colonyTradePlan.spec.ts).
 */

import {CardName} from '@/common/cards/CardName';
import {ColonyBenefit} from '@/common/colonies/ColonyBenefit';
import {ColonyName} from '@/common/colonies/ColonyName';
import {buildBenefitAt, ColonyMetadata, colonyCardResources, tradeBenefitAt, tradeBenefitTypes, tradeFixedIncome} from '@/common/colonies/ColonyMetadata';
import {ColonyModel} from '@/common/models/ColonyModel';
import {Color} from '@/common/Color';
import {InputResponse} from '@/common/inputs/InputResponse';
import {Payment} from '@/common/inputs/Payment';
import {
  ColonyTradeFollowUpModel, ColonyTradeFollowUpRole, ColonyTradePreviewModel, TradePaymentPreviewModel,
} from '@/common/models/ColonyTradePreviewModel';
import {PlayerInputModel, SelectCardModel, SelectPaymentModel} from '@/common/models/PlayerInputModel';
import {PreselectAddress, addressed} from '@/common/inputs/preselectAddress';

// ── Interactive pre-collect steps ────────────────────────────────────────────

export type TradeStep =
  | {kind: 'payment', model: SelectPaymentModel}
  /** The ENERGY path's Delta Works mix — ONE linked value (the steel share;
   *  energy is the remainder). Present only when the server will ASK
   *  (minSteel < maxSteel); a single valid mix is shown, never asked. */
  | {kind: 'energyMix', cost: number, minSteel: number, maxSteel: number, card: CardName}
  /** `minSteps` = the fewest steps the colony lets this player choose (0 = «don't» is legal). */
  | {kind: 'trackChoice', steps: number, minSteps: number}
  | {
      kind: 'cardTarget',
      role: ColonyTradeFollowUpRole,
      resource: string | undefined,
      /** SEVERAL kinds, one pick (the Redux Vesta) — each candidate's unit is its own `resourceType`. */
      resources?: ReadonlyArray<string>,
      amount: number,
      pick: SelectCardModel,
      /** The pick answer's address (the server's — `ColonyTradeFollowUpModel.for`). */
      for?: PreselectAddress,
    }
  /**
   * THE VENUS BONUS the trade's fixed step earns (the Redux «Venus» on the alternative board — P89 · ledger EL):
   * pre-collected on the stage (the spread, and the 30 % wild as its own row), answered by ONE composed response
   * (`venusPreselectResponse`), addressed by the role `venusBonus`.
   */
  | {kind: 'venusBonus', input: PlayerInputModel, for?: PreselectAddress};

/** The interactive steps ONE follow-up list contributes, in its own order. */
function followUpSteps(followUps: ReadonlyArray<ColonyTradeFollowUpModel>): Array<TradeStep> {
  const steps: Array<TradeStep> = [];
  for (const followUp of followUps) {
    if (followUp.kind === 'trackChoice') {
      steps.push({kind: 'trackChoice', steps: followUp.steps, minSteps: followUp.minSteps ?? 0});
    } else if (followUp.kind === 'venusBonus') {
      steps.push({kind: 'venusBonus', input: followUp.input, ...(followUp.for !== undefined ? {for: followUp.for} : {})});
    } else if (followUp.kind === 'cardTarget' && followUp.pick !== undefined) {
      steps.push({
        kind: 'cardTarget',
        role: followUp.role,
        resource: followUp.resource,
        ...(followUp.resources !== undefined ? {resources: followUp.resources} : {}),
        amount: followUp.amount,
        pick: followUp.pick,
        ...(followUp.for !== undefined ? {for: followUp.for} : {}),
      });
    }
  }
  return steps;
}

/**
 * What `tradeSteps` reads — the part a COLONY's preview and a fleet DOCK's
 * preview share: the fee's own two prompts and the destination's follow-ups.
 * (A trade whose fleet goes to a card pays the same fee and may ask the same
 * kind of question — `FleetDockPreviewModel`.)
 */
export type TradeStepsPreview = TradePaymentPreviewModel & {followUps: ReadonlyArray<ColonyTradeFollowUpModel>};

/**
 * The interactive steps the confirm surface must collect BEFORE submitting,
 * in live prompt order. `useMegacredits` = the player picked the M€ payment
 * path (the only path whose payment can itself prompt).
 */
export function tradeSteps(preview: TradeStepsPreview | undefined, useMegacredits: boolean, useEnergy = false): Array<TradeStep> {
  if (preview === undefined) {
    return [];
  }
  const steps: Array<TradeStep> = [];
  if (useMegacredits && preview.megacreditsPayment !== undefined) {
    steps.push({kind: 'payment', model: preview.megacreditsPayment});
  }
  // The energy path's Delta Works mix prompt — deferred by the server exactly
  // like the M€ payment, and ONLY when there is a real choice to make.
  const mix = preview.energyMix;
  if (useEnergy && mix !== undefined && mix.minSteel < mix.maxSteel && mix.cost > 0) {
    steps.push({kind: 'energyMix', cost: mix.cost, minSteel: mix.minSteel, maxSteel: mix.maxSteel, card: mix.card});
  }
  steps.push(...followUpSteps(preview.followUps));
  return steps;
}

/**
 * …and the steps BUILDING here would ask for (the placement bonus of the slot
 * the cube would take). The SAME shape as a trade step, deliberately: a
 * «положи N аэростатов на карту» is one decision whichever act raised it, so
 * it rides the same pre-collect, the same picker and the same batch tail —
 * never a detached prompt after the cube has already landed.
 */
export function buildSteps(preview: ColonyTradePreviewModel | undefined): Array<TradeStep> {
  return followUpSteps(preview?.buildFollowUps ?? []);
}

// ── Display-only notices ─────────────────────────────────────────────────────

export type TradeNotice =
  | {kind: 'autoTarget', role: ColonyTradeFollowUpRole, resource: string | undefined, amount: number, card: CardName}
  | {kind: 'lostResource', role: ColonyTradeFollowUpRole, resource: string | undefined, amount: number}
  | {kind: 'afterConfirm', note: string};

/**
 * WHAT IS LOST, ONCE A RESOURCE — the income of a trade and each settlement's bonus are steps of their own, and a table with no
 * card for the floaters of Titan printed one sentence three times. `totalSaysIt`: the outcome's own line already says that the
 * trade's reward is lost (over the sum that holds the bonuses of the same resource), so that resource is not named again.
 */
export function lostResourceNotices(notices: ReadonlyArray<TradeNotice>, totalSaysIt: boolean): Array<string | undefined> {
  const lost = notices.filter((n) => n.kind === 'lostResource');
  const said = totalSaysIt ? lost.filter((n) => n.role === 'tradeReward').map((n) => n.resource) : [];
  return Array.from(new Set(lost.map((n) => n.resource))).filter((resource) => !said.includes(resource));
}

/** English i18n keys for the "after confirming" note kinds. */
const NOTE_TEXT: Record<string, string> = {
  steal: 'After confirming: choose who to steal from',
  opponentDiscard: 'After confirming: choose a player to discard a card',
  drawAndKeep: 'After confirming: choose which drawn card to keep',
  drawAndDiscard: 'After confirming: choose which card to discard',
  drawAndBuy: 'After confirming: you may buy the drawn card',
  copyTrade: 'After confirming: choose a colony to copy its trade income',
  placeOcean: 'After confirming: place an ocean tile',
  placeDelegates: 'After confirming: place delegates',
  placeDelegatesOnResolution: 'After confirming: add delegates to a resolution',
  placeHazard: 'After confirming: place a hazard tile',
  wgt: 'After confirming: place an ocean tile',
};

/**
 * Display-only outcomes of the trade the player can't (or needn't) decide:
 * the explicit single-candidate auto target, the honest "resource is lost"
 * warning, and the "after confirming" follow-ups the modal can't pre-collect.
 */
export function tradeNotices(preview: ColonyTradePreviewModel | undefined): Array<TradeNotice> {
  return followUpNotices(preview?.followUps ?? []);
}

/** The same display-only reading for what BUILDING here would do (an auto
 *  single-candidate target, or an honest «некуда положить»). */
export function buildNotices(preview: ColonyTradePreviewModel | undefined): Array<TradeNotice> {
  return followUpNotices(preview?.buildFollowUps ?? []);
}

/**
 * The «after confirming» lines of a follow-up list, as English i18n keys —
 * the ONE table (`NOTE_TEXT`) behind every stage that names what a trade
 * raises next: the colony stage's notices and the fleet-dock stage's note. A
 * stage that kept its own copy of one row is how the two would drift.
 */
export function afterConfirmNotes(followUps: ReadonlyArray<ColonyTradeFollowUpModel>): Array<string> {
  const notes: Array<string> = [];
  for (const notice of followUpNotices(followUps)) {
    if (notice.kind === 'afterConfirm') {
      notes.push(notice.note);
    }
  }
  return notes;
}

function followUpNotices(followUps: ReadonlyArray<ColonyTradeFollowUpModel>): Array<TradeNotice> {
  const notices: Array<TradeNotice> = [];
  for (const followUp of followUps) {
    if (followUp.kind === 'cardTarget') {
      if (followUp.lost) {
        notices.push({kind: 'lostResource', role: followUp.role, resource: followUp.resource, amount: followUp.amount});
      } else if (followUp.auto !== undefined) {
        notices.push({kind: 'autoTarget', role: followUp.role, resource: followUp.resource, amount: followUp.amount, card: followUp.auto});
      }
    } else if (followUp.kind === 'note') {
      notices.push({kind: 'afterConfirm', note: NOTE_TEXT[followUp.note] ?? NOTE_TEXT.steal});
    }
  }
  return notices;
}

// ── Batch responses ──────────────────────────────────────────────────────────

/** The response answering one collected TradeStep. */
export function stepResponse(step: TradeStep, capture: unknown): InputResponse | undefined {
  switch (step.kind) {
  case 'payment':
    return capture === undefined ? undefined : {type: 'payment', payment: capture as Payment};
  case 'energyMix':
    return capture === undefined ? undefined : {type: 'amount', amount: capture as number};
  case 'trackChoice':
    return capture === undefined ? undefined : trackChoiceResponse(step.steps, capture as number);
  case 'cardTarget':
    // ADDRESSED: the reward's own pick — never offered to a question of another asker in front of it.
    return capture === undefined ? undefined : addressed<InputResponse>({type: 'card', cards: [capture as CardName]}, step.for);
  case 'venusBonus':
    // The stage's composed answer (both parts — the wild and the spread), ADDRESSED to the bonus alone.
    return capture === undefined ? undefined : addressed(capture as InputResponse, step.for);
  default:
    return undefined;
  }
}

/**
 * The IncreaseColonyTrack OrOptions lists its options as
 * [steps, steps-1, …, 1, "Don't increase"] — chosen advance N maps to index
 * `steps - N`, and 0 ("don't") to the last index (`steps`).
 */
export function trackChoiceResponse(steps: number, chosen: number): InputResponse {
  const index = chosen > 0 ? steps - chosen : steps;
  return {type: 'or', index, response: {type: 'option'}};
}

/**
 * WHERE THE TRADE GOES — a colony tile, or a fleet-dock CARD of the player's
 * own (Turmoil Redux TR06 Water Hauling and its sisters). Exactly one of the
 * two: the wire form of the colony answer (`SelectColonyResponse`).
 */
export type TradeBatchDestination = {colonyName: ColonyName, fleetDock?: undefined} | {fleetDock: CardName, colonyName?: undefined};

export type TradeBatchArgs = TradeBatchDestination & {
  /** OR indices from the action-menu root to the trade AndOptions. */
  tradePath: ReadonlyArray<number>;
  /** The chosen index within the inner "Pay trade fee" OrOptions. */
  paymentIndex: number;
  /** The interactive steps, in `tradeSteps` order. */
  steps: ReadonlyArray<TradeStep>;
  /** Captured values by step index (payment: Payment, trackChoice: number, cardTarget: CardName). */
  captures: Readonly<Record<number, unknown>>;
};

/** The answer to the trade's destination pick — a colony tile or a fleet-dock card. */
export function tradeDestinationResponse(destination: TradeBatchDestination): InputResponse {
  return destination.fleetDock !== undefined ?
    {type: 'colony', fleetDock: destination.fleetDock} :
    {type: 'colony', colonyName: destination.colonyName};
}

/**
 * The ONE ordered response array for PlayerInputBatch: the wrapped trade
 * AndOptions response, then each collected step's response in live prompt
 * order. Truncates at the first uncaptured step — the pre-collected answers
 * BEFORE the gap still apply; everything after it arrives as live prompts
 * (never out of order, never guessed).
 */
export function buildTradeBatch(args: TradeBatchArgs): Array<InputResponse> {
  let trade: InputResponse = {
    type: 'and',
    responses: [
      {type: 'or', index: args.paymentIndex, response: {type: 'option'}},
      tradeDestinationResponse(args),
    ],
  };
  for (let i = args.tradePath.length - 1; i >= 0; i--) {
    trade = {type: 'or', index: args.tradePath[i], response: trade};
  }
  const responses: Array<InputResponse> = [trade];
  for (let i = 0; i < args.steps.length; i++) {
    const response = stepResponse(args.steps[i], args.captures[i]);
    if (response === undefined) {
      break;
    }
    responses.push(response);
  }
  return responses;
}

/** True when every interactive step has a captured answer. */
export function allStepsCaptured(steps: ReadonlyArray<TradeStep>, captures: Readonly<Record<number, unknown>>): boolean {
  return steps.every((_, i) => captures[i] !== undefined);
}

// ── Shared read helpers (tiles / panels / inspect) ───────────────────────────

export type TradeRewardAt = {
  /** The benefit KIND at that position (the Redux Pluto: data low, cards high). */
  type: ColonyBenefit;
  quantity: number;
  /** The standard resource granted (single or per-position array resolved). */
  resource: string | undefined;
  /**
   * The card resource(s) added (Enceladus microbes, Titan floaters, …) as
   * ICON KEYS — a LIST, always: one entry for every ordinary tile, several
   * for the Redux Vesta («mech», «asteroid», «fighter»), empty for a tile
   * whose benefits add nothing to a card. One icon standing for three kinds
   * would be a lie, so no reader takes `[0]` as «the» kind.
   */
  cardResources: ReadonlyArray<string>;
};

/** The icon keys of a tile's card resource(s) — `colonyCardResources` normalised the way every chip icon is. */
export function cardResourceIcons(metadata: ColonyMetadata): ReadonlyArray<string> {
  return colonyCardResources(metadata).map((kind) => kind.toString().toLowerCase().replace(/ /g, '-'));
}

/** The trade reward at one track position, straight from the manifest — the shared `tradeBenefitAt` reading. */
export function rewardAtPosition(metadata: ColonyMetadata, position: number): TradeRewardAt {
  const income = tradeBenefitAt(metadata, position);
  return {
    type: income.type,
    quantity: income.quantity,
    resource: typeof income.resource === 'string' ? income.resource : undefined,
    cardResources: cardResourceIcons(metadata),
  };
}

/**
 * The track position a trade would read its reward at RIGHT NOW for a player
 * with `tradeOffset` — mirrors `Colony.trade`'s auto-advance (an `ask` colony
 * previews at max advance, matching the server preview's default).
 */
export function effectiveTradePosition(colony: ColonyModel, metadata: ColonyMetadata, tradeOffset: number): number {
  const max = metadata.trade.quantity.length - 1;
  const target = Math.min(colony.trackPosition + Math.max(0, tradeOffset), max);
  if (metadata.shouldIncreaseTrack === 'no') {
    return Math.min(colony.trackPosition, max);
  }
  return target;
}

/**
 * THE RETURN BASE — the track position a colony's marker falls back to after
 * a trade: the number of colonies BUILT there (`Colony.trade()` sets
 * `trackPosition = colonies.length`; `Colony.decreaseTrack` floors at the same
 * number). Capped at the track's last position for safety.
 *
 * This is the rule the colony focus stage DRAWS — the ⟲ anchor under a real
 * cell, and the «⟲ N» each empty berth advertises. It lives here, beside
 * `effectiveTradePosition`, because a presentation that teaches a rule must
 * read the rule from the same place every other surface does.
 */
export function trackResetPosition(colony: Pick<ColonyModel, 'colonies'>, metadata: ColonyMetadata): number {
  return Math.min(colony.colonies.length, metadata.trade.quantity.length - 1);
}

/** Where the return base would move if ONE more colony were built here. */
export function trackResetAfterBuild(colony: Pick<ColonyModel, 'colonies'>, metadata: ColonyMetadata): number {
  return Math.min(colony.colonies.length + 1, metadata.trade.quantity.length - 1);
}

/**
 * Colony benefits that put CARDS on the table — i.e. the ones whose payout
 * arrives as a `CardDrawReveal` batch and therefore needs a workspace claim
 * so the reveal presents INSIDE the colony workspace instead of as a
 * full-bleed band over it.
 */
const CARD_BENEFITS: ReadonlySet<ColonyBenefit> = new Set([
  ColonyBenefit.DRAW_CARDS,
  ColonyBenefit.DRAW_CARDS_AND_BUY_ONE,
  ColonyBenefit.DRAW_CARDS_AND_DISCARD_ONE,
  ColonyBenefit.DRAW_CARDS_AND_KEEP_ONE,
  ColonyBenefit.DRAW_EARTH_CARD,
]);

/** TRUE when BUILDING here deals cards (Pluto's «возьмите 2 карты»). The
 *  claim is derived from this, never from the colony's name. */
export function colonyBuildDrawsCards(metadata: ColonyMetadata, slotIndex: number): boolean {
  return CARD_BENEFITS.has(metadata.build.type) && buildBenefitAt(metadata, slotIndex).quantity > 0;
}

/** TRUE when a TRADE here deals cards at `position`. */
export function colonyTradeDrawsCards(metadata: ColonyMetadata, position: number): boolean {
  const reward = rewardAtPosition(metadata, position);
  return CARD_BENEFITS.has(reward.type) && reward.quantity > 0;
}

/**
 * TRUE when a trade STARTED at `position` can still deal cards — here, or at
 * any position it could yet advance to.
 *
 * The trade's final position is not knowable at submit time (a chosen track
 * advance, an `ask` colony's auto-advance and a standing offset all move the
 * marker FORWARD before the reward is read), so the claim asks the only
 * question with a stable answer: is there a card-dealing position at or past
 * the one the marker stands on. It can never under-claim — an under-claimed
 * payout escapes its workspace and lands as a full-bleed band over it — and
 * an over-claim is now released by the outcome reconcile a tick after the
 * answer, instead of standing as an empty stage until the 20 s backstop.
 */
export function colonyTradeMayDrawCards(metadata: ColonyMetadata, position: number): boolean {
  if (!tradeBenefitTypes(metadata).some((type) => CARD_BENEFITS.has(type))) {
    return false;
  }
  for (let i = Math.max(0, position); i < metadata.trade.quantity.length; i++) {
    if (colonyTradeDrawsCards(metadata, i)) {
      return true;
    }
  }
  return false;
}

/** TRUE when the colony's OWNER bonus deals cards (Pluto: draw 1, discard 1). */
export function colonyOwnerBonusDrawsCards(metadata: ColonyMetadata): boolean {
  return CARD_BENEFITS.has(metadata.colony.type);
}

/** The benefits whose reward lands ON a card the player points at. */
const CARD_TARGET_BENEFITS: ReadonlySet<ColonyBenefit> = new Set([
  ColonyBenefit.ADD_RESOURCES_TO_CARD,
  ColonyBenefit.ADD_RESOURCES_TO_VENUS_CARD,
]);

/**
 * TRUE when trading here can raise a CARD-TARGET pick for the viewer — the
 * trade income lands on a card (Titan's floaters, Enceladus' microbes), or
 * the viewer's own settlement's bonus does. The composer pre-collects those
 * picks into the batch, so normally no prompt ever surfaces; what this feeds
 * is the workspace's `pick` CLAIM — the defense for the one that still does
 * (a capture pruned mid-flight, an older server): it must land inside the
 * colony workspace, never rise as a standalone band over it.
 */
export function colonyTradeAsksCardTargets(metadata: ColonyMetadata, viewerOwnsSettlement: boolean): boolean {
  // A CLAIM may over-claim (it is released by the reconcile), so a track that
  // lands on a card at ANY position counts — the final position is not known
  // at submit time.
  return tradeBenefitTypes(metadata).some((type) => CARD_TARGET_BENEFITS.has(type)) ||
    (viewerOwnsSettlement && CARD_TARGET_BENEFITS.has(metadata.colony.type));
}

/** TRUE when BUILDING into this slot lands its bonus on a card the player points at. */
export function colonyBuildAsksCardTarget(metadata: ColonyMetadata, slotIndex: number): boolean {
  return CARD_TARGET_BENEFITS.has(metadata.build.type) && buildBenefitAt(metadata, slotIndex).quantity > 0;
}

/** Free trade fleets = the player's fleet size minus the fleets already out. */
export function freeTradeFleets(player: {fleetSize: number, tradesThisGeneration: number}): number {
  return Math.max(0, player.fleetSize - player.tradesThisGeneration);
}

// ── The trade outcome ("Итог торговли") ──────────────────────────────────────

/**
 * One outcome line — shape-compatible with `ActionEffect` where an icon
 * exists (`ActionEffectChip` renders it); `label` lines cover the benefits
 * with no sprite (VP / influence / card discount / science tag).
 */
export type TradeOutcomeChip = {
  direction: 'cost' | 'gain';
  icon?: string;
  /**
   * A unit of SEVERAL kinds (the Redux Vesta's «mech or asteroid or
   * fighter») — the icons in the tile's order, drawn «or»-joined as ONE
   * unit. `icon` is then absent: one icon for three kinds is a lie.
   */
  icons?: ReadonlyArray<string>;
  label?: string;
  amount: number;
  current?: number;
  resulting?: number;
  /** The gain is production, not stock (drawn in a production frame). */
  production?: boolean;
  /** English i18n note under the value ('to a card', 'stolen', …). */
  note?: string;
  /** WHICH part of the trade paid this chip (the reward package groups by it). */
  source?: RewardSourceKind;
  /** The benefit that produced it — the package's grouping + destination key. */
  benefit?: ColonyBenefit;
  /** A flat every-trade modifier's card (source `'card'`). */
  card?: string;
};

/**
 * WHO PAID a gain: the colony's TRACK (the trade income), one of the VIEWER's
 * own settlements here, or a card that pays on every trade (Venus Trade Hub).
 */
/** `trackFixed` = the part a tile pays on EVERY trade, whatever the marker's position
 *  (`ColonyMetadata.trade.fixed` — the Redux Venus's «Продвиньте трек Венеры на 1 шаг»);
 *  `track` = the part the marker's position decides. Two sources, because the breakdown
 *  printed «Торговый трек» twice for one composite income and the player could not tell
 *  which line was which. */
export type RewardSourceKind = 'track' | 'trackFixed' | 'ownColony' | 'card';

export type TradeOutcomeArgs = {
  metadata: ColonyMetadata;
  /** The reward track position the trade will read (track choice applied). */
  rewardPosition: number;
  /**
   * The chosen payment's ACTUAL parts, in spend order — ONE part for every
   * ordinary path, TWO for the Delta Works energy/steel mix (the summary must
   * show the real resource deltas of the dialed composition, never an
   * energy-first «−3» over a mix that spends steel). `resource` is the
   * SERVER's own `current → resulting` for that part — the only possible
   * source when the fee is paid from a CARD (a floater on Titan Floating
   * Launch-Pad, data on Collegium Copernicus): the viewer's rail knows
   * nothing about it, so the summary printed a bare «−1» beside
   * fully-dressed resource rows.
   */
  payments: ReadonlyArray<{icon: string, amount: number, resource?: {current: number, resulting: number}}>;
  /** The viewer's own colonies on this tile (each yields the colony bonus). */
  ownColonyCount: number;
  /** The viewer's live stocks, for `current → resulting` on standard gains. */
  stocks: Readonly<Partial<Record<string, number>>>;
  /** The viewer's live production, for production gains. */
  production: Readonly<Partial<Record<string, number>>>;
  /** Flat every-trade card modifiers (Venus Trade Hub +3 M€) from the preview. */
  flatBonuses?: ReadonlyArray<{card: string, resource: string, amount: number}>;
  /** The rating the income's scale step pays (`ColonyTradePreviewModel.scaleRating` — the server's word). */
  scaleRating?: {amount: number, current?: number, resulting?: number};
};

/**
 * The standard (auto-resolving) money/resource lines of the trade — the
 * payment, the trade reward and the viewer's own colony bonuses — as
 * `current → resulting` chips computed in SEQUENCE (payment first, then
 * gains), so paying 3 energy into a 4-energy reward reads honestly
 * (3 → 0, then 0 → 4). Card-target rewards are rendered by the composer's
 * own target rows (they carry the per-card before → after) — here they only
 * appear as icon+note chips when NO explicit target row will show.
 */
export function tradeOutcome(args: TradeOutcomeArgs): {cost: Array<TradeOutcomeChip>, gains: Array<TradeOutcomeChip>} {
  const cost: Array<TradeOutcomeChip> = [];
  const gains: Array<TradeOutcomeChip> = [];
  // Track the viewer's stocks through the sequence (payment → gains).
  const running: Partial<Record<string, number>> = {...args.stocks};

  for (const payment of args.payments) {
    // A STOCK fee is tracked through the sequence (paying 3 energy into a
    // 4-energy reward must read 3 → 0, then 0 → 4) — and a MIX's parts track
    // through it one after another, so each part carries its own honest
    // before → after. A CARD fee is not on the rail at all, so its pair can
    // only be the server's — and without it the row printed a bare «−1»
    // while every resource sibling carried its own before → after.
    const onRail = Object.prototype.hasOwnProperty.call(running, payment.icon);
    const current = onRail ? running[payment.icon] : payment.resource?.current;
    const resulting = onRail ?
      (current !== undefined ? Math.max(0, current - payment.amount) : undefined) :
      payment.resource?.resulting;
    cost.push({direction: 'cost', icon: payment.icon, amount: payment.amount, current, resulting});
    if (onRail && resulting !== undefined) {
      running[payment.icon] = resulting;
    }
  }

  // WHO IS PAYING the chips being pushed right now — stamped onto every gain
  // so the reward package can group «your total» by source without
  // re-deriving the trade a second time (the two would drift).
  let source: RewardSourceKind = 'track';
  const pushBenefit = (type: ColonyBenefit, quantity: number, resource: string | undefined, note?: string) => {
    if (quantity <= 0 && type !== ColonyBenefit.GAIN_CARD_DISCOUNT) {
      return;
    }
    const tag = {source, benefit: type};
    switch (type) {
    case ColonyBenefit.GAIN_RESOURCES: {
      if (resource === undefined) {
        return;
      }
      const current = running[resource];
      const resulting = current !== undefined ? current + quantity : undefined;
      gains.push({...tag, direction: 'gain', icon: resource, amount: quantity, current, resulting, note});
      if (resulting !== undefined) {
        running[resource] = resulting;
      }
      return;
    }
    case ColonyBenefit.GAIN_PRODUCTION: {
      if (resource === undefined) {
        return;
      }
      const current = args.production[resource];
      gains.push({
        direction: 'gain', icon: resource, amount: quantity, production: true,
        current, resulting: current !== undefined ? current + quantity : undefined, note,
      });
      return;
    }
    case ColonyBenefit.LOSE_RESOURCES: {
      if (resource === undefined) {
        return;
      }
      const current = running[resource];
      const lost = current !== undefined ? Math.min(current, quantity) : quantity;
      cost.push({
        direction: 'cost', icon: resource, amount: lost,
        current, resulting: current !== undefined ? Math.max(0, current - lost) : undefined, note,
      });
      if (current !== undefined) {
        running[resource] = Math.max(0, current - lost);
      }
      return;
    }
    case ColonyBenefit.ADD_RESOURCES_TO_CARD: {
      const icons = cardResourceIcons(args.metadata);
      gains.push({...tag, direction: 'gain', ...cardResourceIconFields(icons), amount: quantity, note: note ?? 'to a card'});
      return;
    }
    case ColonyBenefit.ADD_RESOURCES_TO_VENUS_CARD:
      gains.push({...tag, direction: 'gain', label: 'Resources to a Venus card', amount: quantity, note});
      return;
    case ColonyBenefit.STEAL_RESOURCES:
      if (resource !== undefined) {
        gains.push({...tag, direction: 'gain', icon: resource, amount: quantity, note: 'stolen'});
      }
      return;
    case ColonyBenefit.DRAW_CARDS:
    case ColonyBenefit.DRAW_CARDS_AND_KEEP_ONE:
    case ColonyBenefit.DRAW_CARDS_AND_BUY_ONE:
    case ColonyBenefit.DRAW_CARDS_AND_DISCARD_ONE:
    case ColonyBenefit.DRAW_EARTH_CARD:
      gains.push({...tag, direction: 'gain', icon: 'cards', amount: quantity, note});
      return;
    case ColonyBenefit.GAIN_TR:
      gains.push({...tag, direction: 'gain', icon: 'tr', amount: quantity, note});
      return;
    case ColonyBenefit.INCREASE_VENUS_SCALE:
      gains.push({...tag, direction: 'gain', icon: 'venus', amount: quantity, note});
      return;
    case ColonyBenefit.GAIN_VP:
      gains.push({...tag, direction: 'gain', label: 'VP', amount: quantity, note});
      return;
    case ColonyBenefit.GAIN_INFLUENCE:
      gains.push({...tag, direction: 'gain', label: 'Influence', amount: Math.max(1, quantity), note});
      return;
    case ColonyBenefit.GAIN_CARD_DISCOUNT:
      gains.push({...tag, direction: 'gain', label: 'Card discount this generation', amount: 1, note});
      return;
    case ColonyBenefit.GAIN_SCIENCE_TAG:
    case ColonyBenefit.GAIN_SCIENCE_TAGS_AND_CLONE_TAG:
      gains.push({...tag, direction: 'gain', label: 'Science tag', amount: type === ColonyBenefit.GAIN_SCIENCE_TAGS_AND_CLONE_TAG ? 2 : 1, note});
      return;
    case ColonyBenefit.PLACE_DELEGATES_ON_RESOLUTION:
      // Turmoil Redux: the delegates are a REWARD the player will address in
      // the Parliament's vote step (hosted inside the workspace) — a chip with
      // the count, so «ВЫ ПОЛУЧИТЕ» names it like every other payout.
      // (…and the Parliament's own delegate for its picture: a reward with only WORDS for a unit stood in the result's
      // glyph slot as a sentence — «+2 ДЕЛЕГАТЫ НА РЕЗОЛЮЦИЮ» across the whole panel on the couch's 4K.)
      gains.push({...tag, direction: 'gain', icon: 'delegate', label: 'Delegates to a resolution', amount: quantity, note});
      return;
    default:
      // Board / turmoil follow-ups (ocean, delegates, hazards, WGT) surface
      // as "after confirming" notices — no chip here.
      return;
    }
  };

  // THE FIXED PART FIRST — the printed order («Terraform Venus 1 step, AND gain
  // the bonus indicated by the marker») is the paid order and the read order.
  const fixed = tradeFixedIncome(args.metadata);
  if (fixed !== undefined) {
    source = 'trackFixed';
    pushBenefit(fixed.type, fixed.quantity, typeof fixed.resource === 'string' ? fixed.resource : undefined);
    source = 'track';
  }
  const reward = rewardAtPosition(args.metadata, args.rewardPosition);
  pushBenefit(reward.type, reward.quantity, reward.resource);
  // …and the RATING its scale step pays, right after the scale that pays it.
  if (args.scaleRating !== undefined) {
    const at = gains.map((g) => g.benefit).lastIndexOf(ColonyBenefit.INCREASE_VENUS_SCALE);
    gains.splice(at + 1, 0, {
      direction: 'gain', icon: 'tr', amount: args.scaleRating.amount, current: args.scaleRating.current, resulting: args.scaleRating.resulting,
      source: gains[at]?.source ?? 'track', benefit: ColonyBenefit.GAIN_TR,
    });
  }

  const colonyBonus = args.metadata.colony;
  const bonusResource = Array.isArray(colonyBonus.resource) ? colonyBonus.resource[0] : colonyBonus.resource;
  source = 'ownColony';
  for (let i = 0; i < args.ownColonyCount; i++) {
    pushBenefit(colonyBonus.type, colonyBonus.quantity ?? 1, typeof bonusResource === 'string' ? bonusResource : undefined, 'colony bonus');
  }

  // Flat every-trade card modifiers (Venus Trade Hub) — named by their card.
  for (const bonus of args.flatBonuses ?? []) {
    const current = running[bonus.resource];
    const resulting = current !== undefined ? current + bonus.amount : undefined;
    gains.push({
      direction: 'gain', icon: bonus.resource, amount: bonus.amount, current, resulting,
      note: bonus.card, source: 'card', benefit: ColonyBenefit.GAIN_RESOURCES, card: bonus.card,
    });
    if (resulting !== undefined) {
      running[bonus.resource] = resulting;
    }
  }

  return {cost, gains};
}

// ── THE REWARD PACKAGE (the summary rail) ────────────────────────────────────

/**
 * WHERE A REWARD GOES when there is no number to show. A stock gain answers
 * «сколько станет» with its own `current → resulting`; everything else has to
 * SAY where it lands, or the row is an amount with no meaning («+2 животных»
 * — куда?). English i18n keys; `undefined` = the amount speaks for itself.
 */
/** Does this benefit land on a CARD the player points at? (Both shapes: the
 *  colony's own card resource and the Venus «any resource on a Venus card».) */
export function isCardDestination(benefit: ColonyBenefit | undefined): boolean {
  return benefit === ColonyBenefit.ADD_RESOURCES_TO_CARD ||
    benefit === ColonyBenefit.ADD_RESOURCES_TO_VENUS_CARD;
}

export function rewardDestinationKey(benefit: ColonyBenefit | undefined): string | undefined {
  switch (benefit) {
  case ColonyBenefit.ADD_RESOURCES_TO_CARD:
    return 'To the chosen card';
  case ColonyBenefit.ADD_RESOURCES_TO_VENUS_CARD:
    return 'To a Venus card';
  case ColonyBenefit.DRAW_CARDS:
  case ColonyBenefit.DRAW_CARDS_AND_KEEP_ONE:
  case ColonyBenefit.DRAW_CARDS_AND_BUY_ONE:
  case ColonyBenefit.DRAW_EARTH_CARD:
    return 'To your hand';
  // AN EXCHANGE, never a gain of the hand: Pluto's owner draws one and discards one. Summed with the track's cards it
  // promised «+5 В руку» to a hand that grew by three (the 4K pictures, 2026-12-12).
  case ColonyBenefit.DRAW_CARDS_AND_DISCARD_ONE:
    return 'Draw one, discard one';
  case ColonyBenefit.STEAL_RESOURCES:
    return 'Taken from an opponent';
  case ColonyBenefit.PLACE_DELEGATES_ON_RESOLUTION:
    return 'To a resolution';
  default:
    return undefined;
  }
}

/**
 * The icon field(s) of a card-resource chip: ONE kind names `icon`, SEVERAL
 * name `icons` (never `icon` = the first — the reward package would then
 * merge Vesta's unit with a one-kind tile's and draw one sprite for three).
 */
function cardResourceIconFields(icons: ReadonlyArray<string>): {icon?: string, icons?: ReadonlyArray<string>} {
  if (icons.length === 1) {
    return {icon: icons[0]};
  }
  return icons.length > 1 ? {icons} : {};
}

/** One line of «ВАШ ИТОГ» — one reward TYPE going to one DESTINATION. */
export type RewardTotal = {
  key: string;
  icon?: string;
  /** SEVERAL kinds as one unit (see `TradeOutcomeChip.icons`). */
  icons?: ReadonlyArray<string>;
  label?: string;
  amount: number;
  production?: boolean;
  /** Shown when there is no honest `current → resulting` pair. */
  destinationKey?: string;
  current?: number;
  resulting?: number;
  /**
   * This total lands ON A CARD the player picks (or the server auto-picks).
   *
   * The destination of such a line is not a phrase but a LIST — «На карту:
   * Карта ветров 0 → 2» — so the surface that has the picks renders it as a
   * sub-block under this total instead of the generic note. Flagged here (the
   * benefit is known only while the chips are being merged) rather than
   * re-derived from the destination KEY at the call site.
   */
  cardDestination?: boolean;
  /** Drawn and discarded again — an exchange: no «+», the cycle's mark on its glyph. */
  exchange?: boolean;
};

/** Drawn and discarded again: what the line brings is a choice, never one more card. */
export function isExchange(benefit: ColonyBenefit | undefined): boolean {
  return benefit === ColonyBenefit.DRAW_CARDS_AND_DISCARD_ONE;
}

/** One line of «СОСТАВ НАГРАДЫ» — what that total is made of. */
export type RewardSourceRow = {
  key: string;
  kind: RewardSourceKind;
  /** How many of the viewer's settlements pay it (`ownColony` only). */
  count: number;
  /** The paying card (`card` only). */
  card?: string;
  amount: number;
  icon?: string;
  icons?: ReadonlyArray<string>;
  label?: string;
  production?: boolean;
  exchange?: boolean;
};

/** One line of «ДРУГИМ ИГРОКАМ» — never part of the viewer's total. */
export type RewardOtherRow = {
  color: Color;
  /** Their settlements here — the multiplier of the per-cube bonus. */
  count: number;
  amount: number;
  icon?: string;
  icons?: ReadonlyArray<string>;
  label?: string;
  production?: boolean;
  exchange?: boolean;
};

export type ColonyRewardPackage = {
  totals: ReadonlyArray<RewardTotal>;
  sources: ReadonlyArray<RewardSourceRow>;
  others: ReadonlyArray<RewardOtherRow>;
};

/** The identity of a reward LINE: same thing, same place → one line. A unit of SEVERAL kinds is its own thing — never merged with a one-kind line or another list. */
function rewardKey(chip: {icon?: string, icons?: ReadonlyArray<string>, label?: string, production?: boolean, benefit?: ColonyBenefit}): string {
  return [
    chip.icon ?? (chip.icons !== undefined && chip.icons.length > 0 ? chip.icons.join('+') : undefined) ?? chip.label ?? '?',
    chip.production === true ? 'prod' : 'stock',
    rewardDestinationKey(chip.benefit) ?? '',
  ].join('|');
}

/**
 * THE REWARD PACKAGE — one trade, read as «что получу Я», «из чего это» and
 * «что получат остальные».
 *
 * Two rules carry it, and both were the report:
 *  · YOUR total is the trade income PLUS your own settlements' bonuses, summed
 *    per reward TYPE AND DESTINATION — «+6 тепла» from the track and «+2
 *    тепла» from your colony are ONE «+8 тепла», while Miranda's «+2
 *    животных» and «+1 карта» stay two lines because they are two different
 *    things going to two different places.
 *  · OTHER owners are a separate section and are NEVER in your total: the rail
 *    used to print the colony's per-cube rate beside every name, which read as
 *    part of the payout the player was about to receive.
 *
 * `current → resulting` survives the merge honestly: the chips were computed
 * in sequence, so the first chip's `current` and the last one's `resulting`
 * bracket the whole line. A line with no numeric stock (cards, card
 * resources, VP) carries its DESTINATION instead — never a bare amount.
 */
export function colonyRewardPackage(args: {
  gains: ReadonlyArray<TradeOutcomeChip>,
  metadata: ColonyMetadata,
  colony: Pick<ColonyModel, 'colonies'>,
  viewer: Color | undefined,
}): ColonyRewardPackage {
  const totals: Array<RewardTotal> = [];
  const byKey = new Map<string, RewardTotal>();
  const sources: Array<RewardSourceRow> = [];
  const sourceByKey = new Map<string, RewardSourceRow>();

  for (const chip of args.gains) {
    const key = rewardKey(chip);
    const total = byKey.get(key);
    if (total === undefined) {
      const fresh: RewardTotal = {
        key,
        icon: chip.icon,
        ...(chip.icons !== undefined ? {icons: chip.icons} : {}),
        label: chip.label,
        amount: chip.amount,
        production: chip.production,
        destinationKey: rewardDestinationKey(chip.benefit),
        cardDestination: isCardDestination(chip.benefit),
        ...(isExchange(chip.benefit) ? {exchange: true} : {}),
        current: chip.current,
        resulting: chip.resulting,
      };
      byKey.set(key, fresh);
      totals.push(fresh);
    } else {
      total.amount += chip.amount;
      // The sequence already walked the stock — the LAST chip of the line
      // holds where it ends up.
      total.resulting = chip.resulting ?? total.resulting;
    }

    // …and the same merge for the breakdown, but keyed by WHO pays: several
    // settlements paying the same bonus are ONE row with a multiplier
    // («Ваша колония ×2»), never two identical lines.
    const sKey = `${chip.source ?? 'track'}|${chip.card ?? ''}|${key}`;
    const row = sourceByKey.get(sKey);
    if (row === undefined) {
      const fresh: RewardSourceRow = {
        key: sKey,
        kind: chip.source ?? 'track',
        count: 1,
        card: chip.card,
        amount: chip.amount,
        icon: chip.icon,
        ...(chip.icons !== undefined ? {icons: chip.icons} : {}),
        label: chip.label,
        production: chip.production,
        ...(isExchange(chip.benefit) ? {exchange: true} : {}),
      };
      sourceByKey.set(sKey, fresh);
      sources.push(fresh);
    } else {
      row.count += 1;
      row.amount += chip.amount;
    }
  }

  // THE OTHER OWNERS. Their bonus is the colony's own per-cube rate — read
  // from the metadata, never from the viewer's chips (those never contain it).
  const bonus = args.metadata.colony;
  const bonusResource = Array.isArray(bonus.resource) ? bonus.resource[0] : bonus.resource;
  const per = describeBenefit(bonus.type, bonus.quantity ?? 1, typeof bonusResource === 'string' ? bonusResource : undefined, args.metadata);
  const others: Array<RewardOtherRow> = [];
  if (per !== undefined) {
    for (const owner of colonyOwnerCounts(args.colony)) {
      if (owner.color === args.viewer) {
        continue;
      }
      others.push({
        color: owner.color,
        count: owner.count,
        amount: per.amount * owner.count,
        icon: per.icon,
        ...(per.icons !== undefined ? {icons: per.icons} : {}),
        label: per.label,
        production: per.production,
        ...(isExchange(bonus.type) ? {exchange: true} : {}),
      });
    }
  }

  return {totals, sources, others};
}

/**
 * The DISPLAY shape of one benefit at one quantity — icon / label / frame,
 * with no stock arithmetic. `tradeOutcome` owns the sequenced version for the
 * viewer's own chips; this is for a reward that is NOT theirs (another
 * owner's bonus), where a `current → resulting` would be meaningless.
 */
export function describeBenefit(
  type: ColonyBenefit,
  quantity: number,
  resource: string | undefined,
  metadata: ColonyMetadata,
): {amount: number, icon?: string, icons?: ReadonlyArray<string>, label?: string, production?: boolean} | undefined {
  const amount = Math.max(0, quantity);
  switch (type) {
  case ColonyBenefit.GAIN_RESOURCES:
    return resource === undefined ? undefined : {amount, icon: resource};
  case ColonyBenefit.GAIN_PRODUCTION:
    return resource === undefined ? undefined : {amount, icon: resource, production: true};
  case ColonyBenefit.ADD_RESOURCES_TO_CARD:
    return {amount, ...cardResourceIconFields(cardResourceIcons(metadata))};
  case ColonyBenefit.DRAW_CARDS:
  case ColonyBenefit.DRAW_CARDS_AND_KEEP_ONE:
  case ColonyBenefit.DRAW_CARDS_AND_BUY_ONE:
  case ColonyBenefit.DRAW_CARDS_AND_DISCARD_ONE:
  case ColonyBenefit.DRAW_EARTH_CARD:
    return {amount, icon: 'cards'};
  case ColonyBenefit.GAIN_TR:
    return {amount, icon: 'tr'};
  case ColonyBenefit.INCREASE_VENUS_SCALE:
    return {amount, icon: 'venus'};
  case ColonyBenefit.GAIN_VP:
    return {amount, label: 'VP'};
  case ColonyBenefit.GAIN_INFLUENCE:
    return {amount: Math.max(1, amount), label: 'Influence'};
  case ColonyBenefit.GAIN_SCIENCE_TAG:
    return {amount: 1, label: 'Science tag'};
  case ColonyBenefit.GAIN_SCIENCE_TAGS_AND_CLONE_TAG:
    return {amount: 2, label: 'Science tag'};
  case ColonyBenefit.PLACE_DELEGATES_ON_RESOLUTION:
    return {amount, icon: 'delegate', label: 'Delegates to a resolution'};
  default:
    // A board / turmoil follow-up has no per-owner amount worth printing.
    return undefined;
  }
}

/** Colony owners grouped by colour (×N for multiple colonies). */
export function colonyOwnerCounts(colony: Pick<ColonyModel, 'colonies'>): Array<{color: Color, count: number}> {
  const counts = new Map<Color, number>();
  for (const color of colony.colonies) {
    counts.set(color, (counts.get(color) ?? 0) + 1);
  }
  return [...counts.entries()].map(([color, count]) => ({color, count}));
}
