import {CardModel} from '@/common/models/CardModel';
import {CardName} from '@/common/cards/CardName';
import {getCard} from '@/client/cards/ClientCardManifest';
import {heldCardCapsule} from '@/client/console/resourceTransfer/consoleResourceTransfer';

/**
 * THE LIVE FACE OF A HOLDER — a played card that stores units, wherever a scene lays it: the committed count minus what is
 * still in the air, so its capsule ticks on each touchdown (TR81 / TR82). A card that stores nothing keeps the name-only face
 * its flights paint (`undefined`).
 *
 * ONE PHRASE FOR EVERY HOST: the start's seat and the shelf's top card had it word for word, and the hosts that had not — the
 * shelf's previous top, lying open while the next card flies to it, and the prelude's seat — printed «0» on a card holding units
 * (the gallery of the fixtures, 4K, 2026-12-25).
 */
export function holderFaceModel(tableau: ReadonlyArray<CardModel> | undefined, name: CardName | undefined): CardModel | undefined {
  if (name === undefined || getCard(name)?.resourceType === undefined) {
    return undefined;
  }
  const model = tableau?.find((card) => card.name === name);
  if (model === undefined) {
    return undefined;
  }
  const held = heldCardCapsule(name);
  return held === 0 ? model : {...model, resources: Math.max(0, (model.resources ?? 0) - held)};
}
