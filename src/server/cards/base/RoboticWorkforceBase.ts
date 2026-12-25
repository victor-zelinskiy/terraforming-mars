import {Tag} from '../../../common/cards/Tag';
import {Card, StaticCardProperties} from '../Card';
import {IPlayer} from '../../IPlayer';
import {SelectCard} from '../../inputs/SelectCard';
import {ICard} from '../ICard';
import {Behavior} from '../../behavior/Behavior';
import {getBehaviorExecutor} from '../../behavior/BehaviorExecutor';
import {PlayerInput} from '../../PlayerInput';
import {CardName} from '../../../common/cards/CardName';
import {CardType} from '../../../common/cards/CardType';
import {UnplayableReason} from '../../../common/cards/UnplayableReason';
import {Units} from '../../../common/Units';
import {copiedProductionUnits} from '../../models/actionPreview';

export abstract class RoboticWorkforceBase extends Card {
  constructor(properties: StaticCardProperties) {
    super(properties);
  }

  // Specific reason for the premium hand overlay: these cards copy the
  // production box of one of YOUR ALREADY-PLAYED cards (the tableau) that
  // carries the BUILDING SYMBOL (tag) — so when no such card is in play the
  // block is "no PLAYED card with the building symbol to copy", not the generic
  // "unmet conditions". The check reads `player.tableau` (cards in front of the
  // player), so the wording says "played" to make clear that building cards
  // still in hand don't count. The building tag is attached so the popover
  // renders its icon, matching the card's wording.
  public unplayableReason(player: IPlayer): UnplayableReason | undefined {
    if (this.getPlayableBuildingCards(player).length === 0) {
      return {
        type: 'target',
        message: 'No played card with the building symbol to copy production from',
        tag: Tag.BUILDING,
      };
    }
    return undefined;
  }

  /**
   * Returns a copy of behavior with just `production` and `decreaseAnyProduction` fields.
   */
  protected productionBehavior(behavior: Behavior): Behavior {
    const filtered: Behavior = {};
    if (behavior.production !== undefined) {
      filtered.production = behavior.production;
    }
    if (behavior.decreaseAnyProduction !== undefined) {
      filtered.decreaseAnyProduction = behavior.decreaseAnyProduction;
    }
    return filtered;
  }

  protected isCardApplicable(card: ICard, player: IPlayer, canAfford: boolean): boolean {
    // Exclude events unless Odyssey is in play.
    if (card.type === CardType.EVENT && !player.tableau.has(CardName.ODYSSEY)) {
      return false;
    }

    if (!card.tags.includes(Tag.BUILDING) && !card.tags.includes(Tag.WILD)) {
      return false;
    }

    // Small Open Pit Mine allows a player to choose between two options. Both are
    // positive production so accept it rather than dig deep.
    if (card.name === CardName.SMALL_OPEN_PIT_MINE) {
      return true;
    }

    if (card.productionBox !== undefined) {
      if (canAfford) {
        return player.production.canAdjust(card.productionBox(player));
      } else {
        return true; // Not checking if the player can afford it.
      }
    }

    if (card.behavior !== undefined) {
      const productionBehavior = this.productionBehavior(card.behavior);
      if (Object.keys(productionBehavior).length > 0) {
        if (canAfford) {
          return getBehaviorExecutor().canExecute(productionBehavior, player, card);
        } else {
          return true; // Not checking if the player can afford it.
        }
      }
    }

    // Card has no production box.
    return false;
  }

  protected getPlayableBuildingCards(player: IPlayer, canAfford: boolean = true): ReadonlyArray<ICard> {
    return player.tableau.filter((card) => this.isCardApplicable(card, player, canAfford));
  }

  /** The production `card` puts into the player's own when it is copied (a box the player chooses only raises it: nothing to count). */
  protected copiedBox(player: IPlayer, card: ICard): Units {
    return card.productionBox?.(player) ?? copiedProductionUnits(player, card) ?? Units.EMPTY;
  }

  /**
   * MAY `card` BE COPIED ONCE THE PRODUCTION HAS MOVED BY `before`? The rule of `isCardApplicable` asked of a production
   * that is not there yet: a copy made earlier in the same play may take the energy this one needs, or bring it.
   */
  protected canCopyAfter(player: IPlayer, card: ICard, before: Units): boolean {
    if (!this.isCardApplicable(card, player, false)) {
      return false;
    }
    const box = this.copiedBox(player, card);
    const moved = Units.of({});
    for (const key of Units.keys) {
      moved[key] = before[key] + box[key];
    }
    const others = card.productionBox === undefined ? card.behavior?.decreaseAnyProduction : undefined;
    return player.production.canAdjust(moved) &&
      (others === undefined || getBehaviorExecutor().canExecute({decreaseAnyProduction: others}, player, card));
  }

  protected selectBuildingCard(player: IPlayer, cards: ReadonlyArray<ICard>, title: string, cb: (card: ICard) => PlayerInput | undefined = () => undefined) {
    if (cards.length === 0) {
      return undefined;
    }
    return new SelectCard(title, 'Copy', cards)
      .andThen(([card]) => {
        player.game.log('${0} copied ${1} production with ${2}', (b) =>
          b.player(player).card(card).card(this));

        // Attribute the copied production to THIS card (as a copy of `card`),
        // forming a copied-action chain for analytics/journal.
        const applyCopy = () => {
          if (card.produce) {
            card.produce(player);
          } else if (card.productionBox) {
            player.production.adjust(card.productionBox(player), {log: true});
          } else if (card.behavior !== undefined) {
            getBehaviorExecutor().execute(this.productionBehavior(card.behavior), player, card);
          }
        };
        const events = player.game?.events;
        if (events !== undefined) {
          events.withCopiedAction(player, this, card, applyCopy);
        } else {
          applyCopy();
        }
        return cb(card);
      });
  }
}
