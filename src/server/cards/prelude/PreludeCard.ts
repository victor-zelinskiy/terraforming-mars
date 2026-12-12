import {Card, StaticCardProperties} from '../Card';
import {CardType} from '../../../common/cards/CardType';
import {CardMetadata} from '../../../common/cards/CardMetadata';
import {CardName} from '../../../common/cards/CardName';
import {Tag} from '../../../common/cards/Tag';
import {TileType} from '../../../common/TileType';
import {Behavior} from '../../behavior/Behavior';
import {IPreludeCard} from './IPreludeCard';
import {IPlayer} from '../../IPlayer';
import {cardSource} from '../../inputs/choiceContext';
import {Priority} from '../../deferredActions/Priority';
import {SelectPaymentDeferred} from '../../deferredActions/SelectPaymentDeferred';
import {CardResource} from '../../../common/CardResource';
import {CountableVictoryPoints} from '../../../common/cards/CountableVictoryPoints';
import {CardDiscount, GlobalParameterRequirementBonus} from '../../../common/cards/Types';
import {OneOrArray} from '../../../common/utils/types';
import {TRSource} from '../../../common/cards/TRSource';

export type StaticPreludeProperties = {
  action?: Behavior;
  behavior?: Partial<Behavior>,
  globalParameterRequirementBonus?: GlobalParameterRequirementBonus;
  metadata: CardMetadata;
  name: CardName;
  tags?: Array<Tag>;
  tilesBuilt?: ReadonlyArray<TileType>,
  /** The printed class «a card that places a tile» for a BESPOKE placement (`cards/cardPlacesTile.ts`). */
  placesTile?: true,
  resourceType?: CardResource;
  startingMegacredits?: number,
  victoryPoints?: number | 'special' | CountableVictoryPoints,
  cardDiscount?: OneOrArray<CardDiscount>;
  /**
   * Describes where the card's TR comes from.
   *
   * No need to be explicit about this if all the TR raising
   * comes from `behavior`.
   */
  tr?: TRSource;
}

export abstract class PreludeCard extends Card implements IPreludeCard {
  constructor(properties: StaticPreludeProperties) {
    const startingMegaCredits = properties.startingMegacredits ?? properties.behavior?.stock?.megacredits;
    if (typeof(startingMegaCredits) === 'object') {
      throw new Error('Cannot have a Countable for a Prelude stock MC: ' + properties.name);
    }
    const obj: StaticCardProperties = {
      action: properties.action,
      behavior: properties.behavior,
      type: CardType.PRELUDE,
      name: properties.name,
      tags: properties.tags,
      globalParameterRequirementBonus: properties.globalParameterRequirementBonus,
      metadata: properties.metadata,
      resourceType: properties.resourceType,
      tilesBuilt: properties.tilesBuilt,
      ...(properties.placesTile === undefined ? {} : {placesTile: properties.placesTile}),
      victoryPoints: properties.victoryPoints,
      cardDiscount: properties.cardDiscount,
      tr: properties.tr,
    };
    if (startingMegaCredits !== undefined) {
      obj.startingMegaCredits = startingMegaCredits;
    }
    super(obj);
  }
  public override get type(): CardType.PRELUDE {
    return CardType.PRELUDE;
  }

  /**
   * «PAY N M€» OF A PRELUDE THAT ALSO LAYS A TILE — before anything the prelude brings is asked (`Priority.COST`). Behind
   * the tile the bill found a purse the cell had already emptied: a city on a reserved colony area took its five M€, the
   * engine threw «Player does not have 3 M€» with the tile on the board, and the game stood (the engine fuzz, 2079920639).
   * Paid first, the cells are offered out of what is left.
   */
  protected payPrice(player: IPlayer): void {
    player.game.defer(new SelectPaymentDeferred(player, -this.startingMegaCredits, {cause: cardSource(this)}), Priority.COST);
  }
}
