/*
 * PURE response builders for console tasks — CTS T1 (§CTS-3.3: submission
 * BYTE-PARITY). Every builder produces exactly the payload the desktop
 * premium input would POST for the same choice; guarded by
 * tests/client/components/console/taskResponses.spec.ts.
 */

import {Units} from '@/common/Units';
import {Color} from '@/common/Color';
import {Payment} from '@/common/inputs/Payment';
import {DeltaAdvancePayment} from '@/common/models/PlayerInputModel';
import {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';

export function emptyUnits(): Units {
  return {megacredits: 0, steel: 0, titanium: 0, plants: 0, energy: 0, heat: 0};
}

export const STANDARD_UNITS: ReadonlyArray<keyof Units> =
  ['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat'];

/** A leaf SelectOption confirm. */
export function optionConfirmResponse(): {type: 'option'} {
  return {type: 'option'};
}

/** Pick option `index` of a top-level OrOptions (leaf confirm inside). */
export function orOptionResponse(index: number): unknown {
  return {type: 'or' as const, index, response: {type: 'option' as const}};
}

/** Wrap ANY inner response as option `index` of a top-level OrOptions. */
export function orWrappedResponse(index: number, inner: unknown): unknown {
  return {type: 'or' as const, index, response: inner};
}

/**
 * An AndOptions answer — one child response per option, IN THE SERVER'S OWN
 * OPTION ORDER. The server zips them positionally, so a reordered array is a
 * silently wrong answer, not an error.
 */
export function andResponse(responses: ReadonlyArray<unknown>): unknown {
  return {type: 'and' as const, responses: [...responses]};
}

export function playerResponse(player: Color | 'NEUTRAL'): {type: 'player', player: Color | 'NEUTRAL'} {
  return {type: 'player', player};
}

export function amountResponse(amount: number): {type: 'amount', amount: number} {
  return {type: 'amount', amount};
}

/** The Hydronetwork stepper variant of the amount family: the count of steps, and the steel of the mix the question states for it (`DeltaProjectInputModel.payments`). */
export function deltaProjectResponse(amount: number, payment?: DeltaAdvancePayment): {type: 'deltaProject', amount: number, steel?: number, cardSteel?: number} {
  return {type: 'deltaProject', amount,
    ...(payment !== undefined && payment.steel > 0 ? {steel: payment.steel} : {}),
    ...(payment !== undefined && payment.cardSteel > 0 ? {cardSteel: payment.cardSteel} : {})};
}

export function resourceResponse(resource: keyof Units): {type: 'resource', resource: keyof Units} {
  return {type: 'resource', resource};
}

/** Full-Units payload from a (possibly partial) lane map. */
export function unitsFrom(partial: Partial<Record<keyof Units, number>>): Units {
  const units = emptyUnits();
  for (const key of STANDARD_UNITS) {
    units[key] = partial[key] ?? 0;
  }
  return units;
}

export function resourcesResponse(partial: Partial<Record<keyof Units, number>>): {type: 'resources', units: Units} {
  return {type: 'resources', units: unitsFrom(partial)};
}

export function productionToLoseResponse(partial: Partial<Record<keyof Units, number>>): {type: 'productionToLose', units: Units} {
  return {type: 'productionToLose', units: unitsFrom(partial)};
}

/** A SelectCard answer — the picked names, in pick order (T2). */
export function cardsResponse(cards: ReadonlyArray<CardName>): {type: 'card', cards: ReadonlyArray<CardName>} {
  return {type: 'card', cards: [...cards]};
}

/**
 * A card-resource DISTRIBUTION answer (the shared `AddResourcesToCards`
 * step): one amount per candidate, IN THE SERVER'S OWN CARD ORDER — the
 * `and`'s options are positional. BUILT ONLY FROM A COMPLETE LAYOUT: a sum
 * other than `amount` yields `undefined` (nothing to send), so an incomplete
 * layout can never reach the transport whatever pressed the commit. The
 * server refuses the same sum with an `InputError`; this builder is the
 * client's half of one rule, never a substitute for it.
 */
export function cardResourceDistributionResponse(
  order: ReadonlyArray<CardName>,
  placed: Readonly<Record<string, number>>,
  amount: number,
): {type: 'and', responses: Array<{type: 'amount', amount: number}>} | undefined {
  const responses = order.map((card) => ({type: 'amount' as const, amount: placed[card] ?? 0}));
  const sum = responses.reduce((acc, r) => acc + r.amount, 0);
  if (amount <= 0 || sum !== amount || responses.some((r) => r.amount < 0)) {
    return undefined;
  }
  return {type: 'and', responses};
}

/** A SelectPayment answer (T3) — the dialed-in resource mix. */
/** The bare top-level {type:'projectCard'} the desktop SelectProjectCardToPlay
 *  used to POST — the generic task-host fallback submits byte-identically. */
export function projectCardResponse(card: CardName, payment: Payment): {type: 'projectCard', card: CardName, payment: Payment} {
  return {type: 'projectCard', card, payment};
}

export function paymentResponse(payment: Payment): {type: 'payment', payment: Payment} {
  return {type: 'payment', payment};
}

/** A SelectColony answer (T4). */
export function colonyResponse(colonyName: ColonyName): {type: 'colony', colonyName: ColonyName} {
  return {type: 'colony', colonyName};
}

/**
 * The pay-on-commit CANCEL (SelectSpace / SelectColony with a server
 * `placementContext.cancellable` marker) — byte-identical to the desktop
 * PlacementBanner / ColoniesOverlay cancel path.
 */
export function cancelResponse(): {type: 'cancel'} {
  return {type: 'cancel'};
}
