import {ICard} from './ICard';
import {CanAffordOptions, IPlayer} from '../IPlayer';
import {Resource} from '../../common/Resource';
import {Units} from '../../common/Units';
import {CardResource} from '../../common/CardResource';
import {CardType} from '../../common/cards/CardType';
import {AdditionalProjectCosts} from '../../common/cards/Types';

export interface IProjectCard extends ICard {
  // The only card that is going to call this is Oumuamua Type Object Survey.
  canPlayPostRequirements(player: IPlayer, canAffordOptions?: CanAffordOptions): boolean;
  cost: number;

  /**
   * The bonus resource gained when playing this card. This value is a serialized value.
   *
   * This field serves two purposes.
   * It's used by Robotic Workforce to track production bonuses that are game-specific.
   * Applies to
   *   Mining Rights, Mining Area,
   *   their Ares equivalents
   *   Pathfinders' Specialized Settlement
   *   Underworld's Deepmining.
   *
   * It's also used when rendering the card to indicate which production bonus it might have received, as
   * a visual cue for someone playing Robotic Workforce.
   */
  bonusResource?: Array<Resource>;

  /**
   * Resources held in reserve when paying for a card.
   *
   * Cards that require a unit of steel while playing, for instance.
   * Added for the expansion The Moon, but now used with Local Heat Trapping,
   * the Convert Heat standard action, and other cards.
   */
  reserveUnits?: Units;

  /**
   * THE PLAY'S PRICE OFF A CARD (#484): playing this card also takes `count` of `resource` off ONE card, its owner's (`self`)
   * or anybody's (`all`). A resource that can pay for the card may be the very one the play has to take: Dirigibles'
   * floaters under Stratospheric Birds, Psychrophiles' microbes under Soil Enrichment, Supercomputer's data under
   * Scientific Breakthrough. Declared beside the removal it describes; `Player.keptOnCards` reads it for the gate, for
   * the payment the page offers and for the payment the server takes.
   */
  takesOffACard?: {readonly resource: CardResource, readonly count: number, readonly from: 'self' | 'all'};

  /**
   * Per-instance state-specific additional costs to play this card.
   *
   * This is ephemeral data that gets reset between evaluations.
   * It is not serialized.
   *
   * See: ICard.warnings.
   */
  additionalProjectCosts?: AdditionalProjectCosts;
}

export function isIProjectCard(card: ICard): card is IProjectCard {
  return card.type === CardType.AUTOMATED ||
    card.type === CardType.ACTIVE ||
    card.type === CardType.EVENT;
}
