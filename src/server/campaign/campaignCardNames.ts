import {CardName} from '../../common/cards/CardName';
import {resolveCardName} from '../../common/cards/CardRenames';
import {ICard} from '../cards/ICard';
import {newCorporationCard, newPrelude, newProjectCard} from '../createCard';
import {SerializedCampaign} from './Campaign';

/*
 * A CAMPAIGN SPEAKS CANONICAL CARD NAMES (#366).
 *
 * The engine takes the old spelling of a renamed card wherever a name enters it (`common/cards/CardRenames.ts` —
 * «Thorgate» for «ThorGate», «EcoLine» for «Ecoline»): `createCard` resolves it, so the server plays the right card
 * whatever was written. The client has no rename table, and it compares names as they come. The start's merge queue
 * asks «is this lineage corporation on the table yet?» by name, and a lineage written «Thorgate» never was: the card
 * lay on the table as «ThorGate». So the purchase window stood open for the rest of the opening, the hand was withheld
 * as «bought» cards, and the start served nothing over the action menu (the visual tour's second mission, three of
 * three profiles).
 *
 * So the campaign STORES canonical names. The dev door writes them canonical and refuses a name no card answers. A
 * stored campaign is read canonical whatever wrote it (`canonicalizeCampaignCardNames` on every load). The one reader
 * the deployment and the self model ask (`campaignLineageOf`) answers canonical names even for a game launched with an
 * older contract.
 */

/** Names as the cards spell them (an unknown name passes through: the reader that instantiates it says so). */
export function canonicalCardNames(names: ReadonlyArray<CardName>): Array<CardName> {
  return names.map((name) => resolveCardName(name));
}

/** A stored campaign's corporation names, canonical: its lineages and the standings it recorded. Idempotent. */
export function canonicalizeCampaignCardNames(campaign: SerializedCampaign): void {
  for (const [seat, lineage] of Object.entries(campaign.progression.lineages)) {
    campaign.progression.lineages[Number(seat)] = canonicalCardNames(lineage);
  }
  for (const slot of campaign.missions) {
    if (slot.result !== undefined) {
      slot.result.standings = slot.result.standings.map((s) => ({...s, corporations: canonicalCardNames(s.corporations)}));
    }
  }
}

type DevNameKind = 'corporation' | 'project' | 'prelude';
const DEV_CARD_OF: Record<DevNameKind, (name: CardName) => ICard | undefined> = {
  corporation: newCorporationCard,
  project: newProjectCard,
  prelude: newPrelude,
};

/**
 * THE DEV DOOR's names: each one the name of the card that answers it, and refused when none does. A fixture typo is
 * a 400 at the door, never a mission that cannot deploy (or a lineage the client never finds on the table).
 */
export function devCardNames(names: ReadonlyArray<CardName>, kind: DevNameKind): Array<CardName> {
  return names.map((name) => {
    const card = DEV_CARD_OF[kind](name);
    if (card === undefined) {
      throw new Error(`Unknown ${kind} card: ${name}`);
    }
    return card.name;
  });
}

/** Every list of a per-seat name map through `devCardNames`. */
export function devCardNamesBySeat(bySeat: Record<number, Array<CardName>> | undefined, kind: DevNameKind): Record<number, Array<CardName>> | undefined {
  if (bySeat === undefined) {
    return undefined;
  }
  const out: Record<number, Array<CardName>> = {};
  for (const [seat, names] of Object.entries(bySeat)) {
    out[Number(seat)] = devCardNames(names, kind);
  }
  return out;
}
