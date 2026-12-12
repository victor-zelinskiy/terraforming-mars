/*
 * THE FLEET DOCK ON THE PREMIUM FACE — the one injection between the card
 * (`PremiumCard`, which knows the card is a dock and whose fleet stands on it)
 * and its mechanics plate (`PremiumMechNode`, which draws the ▲ of the printed
 * «when you trade, you can send the trade fleet to this card» effect).
 *
 * The ▲ carries a MARK SLOT — `[data-fleet-berth="card:<name>"]`, always laid
 * out, absolutely positioned (zero layout: the face never moves for a fleet).
 * It is two things at once: the flight's measured landing anchor (the trade
 * fleet director lands the proxy exactly here) and the home of the real mark
 * that replaces the proxy once the view applies.
 */

import {CardName} from '@/common/cards/CardName';
import {Color} from '@/common/Color';
import {CardModel} from '@/common/models/CardModel';

export const PCARD_FLEET_DOCK_KEY = 'pcardFleetDock';

export type PremiumFleetDockFace = {
  card: CardName,
  /** The fleet on the card (its owner's livery); undefined while the dock is free. */
  color: Color | undefined,
};

/**
 * THE PUBLIC STATE A PRINTED FACE CARRIES — for a host that draws faces
 * NAME-ONLY on purpose (the «РАЗЫГРАНО» table: a resting pile does not
 * re-render for what lies elsewhere). What lies ON the card is not elsewhere:
 * the fleet standing on its dock, the resources stored on it — public pieces,
 * the owner's in their own table and a rival's in the one they inspect. So such
 * a host hands the face THIS — the card's name, its fleet, its stored units,
 * nothing else (no discount chip, no availability) — and only for a card that
 * carries something: every other face stays name-only.
 *
 * THE STORED UNITS ARE HERE BECAUSE THE FACE COUNTS THEM: its capsule prints
 * a figure whatever it is given, and name-only it printed «0» on a card that
 * held two fighters, beside a rail that said 2 (the 4K pass of 2026-12-12).
 */
export function publicFaceModel(card: CardModel | undefined): CardModel | undefined {
  const resources = card?.resources !== undefined && card.resources > 0 ? card.resources : undefined;
  if (card === undefined || (card.fleetDocked === undefined && resources === undefined)) {
    return undefined;
  }
  // ONE object per (card, livery, units): a resting pile re-rendering for somebody else's reason must not hand its
  // face a «new» model every time — the face would re-render for nothing.
  const key = `${card.name}|${card.fleetDocked ?? ''}|${resources ?? ''}`;
  let model = publicFaceModels.get(key);
  if (model === undefined) {
    model = {
      name: card.name,
      ...(card.fleetDocked !== undefined ? {fleetDocked: card.fleetDocked} : {}),
      ...(resources !== undefined ? {resources} : {}),
    } as CardModel;
    publicFaceModels.set(key, model);
  }
  return model;
}

const publicFaceModels = new Map<string, CardModel>();

/** The berth selector value of a dock card (the flight layer resolves the same string). */
export function fleetDockBerthKey(card: CardName | string): string {
  return 'card:' + card;
}
