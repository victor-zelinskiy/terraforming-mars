import {IProjectCard} from '../IProjectCard';
import {IActionCard} from '../ICard';
import {Tag} from '../../../common/cards/Tag';
import {Card} from '../Card';
import {CardType} from '../../../common/cards/CardType';
import {IPlayer} from '../../IPlayer';
import {CardResource} from '../../../common/CardResource';
import {CardName} from '../../../common/cards/CardName';
import {Resource} from '../../../common/Resource';
import {CardRenderer} from '../render/CardRenderer';
import * as actionReason from '../actionReasons';
import * as actionPreviews from '../actionPreviews';

export class SaturnSurfing extends Card implements IActionCard, IProjectCard {
  constructor() {
    super({
      type: CardType.ACTIVE,
      name: CardName.SATURN_SURFING,
      cost: 13,
      tags: [Tag.JOVIAN, Tag.EARTH],
      resourceType: CardResource.FLOATER,
      victoryPoints: 1,

      behavior: {
        addResources: {tag: Tag.EARTH},
      },

      metadata: {
        cardNumber: 'X11',
        infoText: [{kind: 'action-short', text: 'Spend a floater: 1 M€ per floater here'}],
        renderData: CardRenderer.builder((b) => {
          b.action('Spend 1 floater from here to gain 1 M€ from each floater here, INCLUDING THE PAID FLOATER. Max 5.', (eb) => {
            eb.resource(CardResource.FLOATER).startAction.megacredits(1).slash().resource(CardResource.FLOATER);
            eb.asterix().text('max 5');
          }).br;
          b.resource(CardResource.FLOATER).slash().tag(Tag.EARTH);
        }),
        description: 'Add 1 floater here for every Earth tag you have, including this.',
      },
    });
  }

  public canAct(): boolean {
    return this.resourceCount > 0;
  }
  public actionUnavailableReason() {
    return actionReason.noResourcesHere();
  }

  public actionPreview(player: IPlayer) {
    return actionPreviews.singleBranch(this, player, [], [
      actionPreviews.cardCost(this, 1),
      actionPreviews.stockGain(player, Resource.MEGACREDITS, Math.min(5, this.resourceCount)),
    ]);
  }

  public action(player: IPlayer) {
    // (Counted before the floater leaves: «1 M€ per floater here», the one paid included.)
    const gain = Math.min(5, this.resourceCount);
    player.removeResourceFrom(this, 1, {log: false});
    player.stock.add(Resource.MEGACREDITS, gain, {log: true});
    return undefined;
  }
}
