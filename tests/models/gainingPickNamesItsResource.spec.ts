/*
 * A PICK THAT ADDS A RESOURCE SAYS WHICH ONE — every play and every action of the premium scope, on a table that holds a card of every kind.
 *
 * The console sends a token from the played card to the picked one, and shows «0 → 3» beside the candidate, off the preview alone. Five cards said
 * the amount and not the resource: Air-Scrapping Expedition's three floaters were promised to no card and ticked unseen (the Autopilot of
 * 2026-12-26, game 305000), and Freyja Biodomes' two microbes or animals were promised to nobody. `actionPreviews.selectCardStep` names it
 * by itself now; this holds the steps that are built by hand to the same word.
 */
import {expect} from 'chai';
import {ALL_MODULE_MANIFESTS} from '../../src/server/cards/AllManifests';
import {IActionCard, ICard, isIActionCard} from '../../src/server/cards/ICard';
import {IProjectCard, isIProjectCard} from '../../src/server/cards/IProjectCard';
import {CardResource} from '../../src/common/CardResource';
import {CardName} from '../../src/common/cards/CardName';
import {ActionPreview} from '../../src/common/models/ActionPreviewModel';
import {SelectCardModel} from '../../src/common/models/PlayerInputModel';
import {PREMIUM_SCOPE_MODULES, inPremiumScope} from '../../src/common/cards/premiumScope';
import {actionPreview} from '../../src/server/models/actionPreview';
import {cardPlayPreview} from '../../src/server/models/cardPlayPreview';
import {testGame} from '../TestGame';

type Named = {card: ICard, module: string};

function cardsInScope(): ReadonlyArray<Named> {
  const out: Array<Named> = [];
  for (const manifest of ALL_MODULE_MANIFESTS) {
    if (!PREMIUM_SCOPE_MODULES.includes(manifest.module)) {
      continue;
    }
    for (const group of [manifest.projectCards, manifest.corporationCards, manifest.preludeCards]) {
      for (const [name, entry] of Object.entries(group as Record<string, {Factory: new () => ICard}>)) {
        if (inPremiumScope({module: manifest.module, name: name as CardName}, PREMIUM_SCOPE_MODULES)) {
          out.push({card: new entry.Factory(), module: manifest.module});
        }
      }
    }
  }
  return out;
}

/** The picks of a preview that add a resource and do not say which. */
function unnamedGains(preview: ActionPreview): ReadonlyArray<string> {
  return preview.branches.flatMap((branch) => branch.steps.flatMap((step) => {
    if (step.kind !== 'input' || step.input.type !== 'card' || (step.amount ?? 0) <= 0 || step.repeatAction === true || step.copyProductionBox !== undefined) {
      return [];
    }
    const marker = (step.input as SelectCardModel).resourceGainPrompt;
    const named = step.cardResource !== undefined || marker?.cardResource !== undefined || Object.keys(marker?.cardResourceByCard ?? {}).length > 0;
    return named ? [] : [`+${step.amount} of nothing named`];
  }));
}

describe('A PICK THAT ADDS A RESOURCE SAYS WHICH ONE', () => {
  it('every play and every action of the premium scope', function() {
    // eslint-disable-next-line no-invalid-this
    this.timeout(120_000);
    const scope = cardsInScope();
    // One holder of every kind and of every tag a pick may ask for: the first card of each (kind, first tag).
    const holders = new Map<string, new () => ICard>();
    for (const {card} of scope) {
      const kind: CardResource | undefined = card.resourceType;
      if (kind !== undefined) {
        holders.set(`${kind}|${card.tags[0]}`, card.constructor as new () => ICard);
      }
    }
    let gains = 0;
    const silent: Array<string> = [];
    for (const {card, module} of scope) {
      const [/* game */, player] = testGame(2, {venusNextExtension: true, coloniesExtension: true});
      for (const Holder of holders.values()) {
        const holder = new Holder();
        if (holder.name !== card.name) {
          holder.resourceCount = 5;
          player.playedCards.push(holder);
        }
      }
      const read = (what: string, preview: () => ActionPreview): void => {
        let given: ActionPreview;
        try {
          given = preview();
        } catch {
          return; // (a table this card cannot be read on: its own preview specs hold it)
        }
        gains += given.branches.flatMap((b) => b.steps).filter((s) => s.kind === 'input' && s.input.type === 'card' && (s.amount ?? 0) > 0).length;
        silent.push(...unnamedGains(given).map((line) => `${card.name} [${module}] ${what}: ${line}`));
      };
      if (isIProjectCard(card)) {
        read('play', () => cardPlayPreview(player, card as IProjectCard));
      }
      if (isIActionCard(card)) {
        card.resourceCount = 5;
        player.playedCards.push(card);
        read('action', () => actionPreview(player, card as ICard & IActionCard));
      }
    }
    expect(silent, silent.join('\n')).to.deep.equal([]);
    // The premise: the table does put such picks in front of the reader.
    expect(gains, 'gaining picks read').to.be.greaterThan(20);
  });
});
