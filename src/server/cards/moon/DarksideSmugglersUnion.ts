import {CardName} from '../../../common/cards/CardName';
import {CardType} from '../../../common/cards/CardType';
import {Tag} from '../../../common/cards/Tag';
import {CardRenderer} from '../render/CardRenderer';
import {Card} from '../Card';
import {IProjectCard} from '../IProjectCard';
import {IActionCard} from '../ICard';
import {IPlayer} from '../../IPlayer';
import {IColonyTrader} from '../../colonies/IColonyTrader';
import {IColony} from '../../colonies/IColony';
import {ITradeDestination} from '../../colonies/ITradeDestination';
import {ColoniesHandler} from '../../colonies/ColoniesHandler';
import {message} from '../../logs/MessageBuilder';

export class DarksideSmugglersUnion extends Card implements IProjectCard, IActionCard {
  constructor() {
    super({
      name: CardName.DARKSIDE_SMUGGLERS_UNION,
      type: CardType.ACTIVE,
      tags: [Tag.SPACE],
      cost: 17,

      behavior: {
        moon: {logisticRate: 1},
      },

      metadata: {
        description: 'raise the logistic rate 1 step.',
        cardNumber: 'M80',
        renderData: CardRenderer.builder((b) => {
          b.action('Perform a trade action.', (ab) => ab.empty().startAction.trade());
          b.br;
          b.moonLogisticRate();
        }),
      },
    });
  }

  public canAct(player: IPlayer): boolean {
    // This door offers COLONIES alone (out of the fleet-dock scope): a free dock must not open an empty pick.
    return player.colonies.canTrade({colonyOnly: true, terms: {}});
  }

  public action(player: IPlayer) {
    return ColoniesHandler.tradeColonyPick(player, 'Select colony tile to trade with for free', 'Select')
      .andThen((colony: IColony) => {
        player.game.log('${0} traded with ${1}', (b) => b.player(player).colony(colony));
        colony.trade(player);
        return undefined;
      });
  }
}

export class TradeWithDarksideSmugglersUnion implements IColonyTrader {
  constructor(private player: IPlayer) {}

  public canUse() {
    return this.player.tableau.get(CardName.DARKSIDE_SMUGGLERS_UNION) !== undefined &&
      !this.player.actionsThisGeneration.has(CardName.DARKSIDE_SMUGGLERS_UNION);
  }

  public optionText() {
    return message('Trade for free (use ${0} action)', (b) => b.cardName(CardName.DARKSIDE_SMUGGLERS_UNION));
  }

  /** Mirrors `canUse`. `undefined` = not owned, so the option stays hidden. */
  public disabledReason() {
    if (this.player.tableau.get(CardName.DARKSIDE_SMUGGLERS_UNION) === undefined) {
      return undefined;
    }
    return 'This card\'s action was already used this generation';
  }

  public trade(destination: ITradeDestination) {
    this.player.actionsThisGeneration.add(CardName.DARKSIDE_SMUGGLERS_UNION);
    this.player.game.log('${0} used ${1} action to trade with ${2}', (b) => b.player(this.player).cardName(CardName.DARKSIDE_SMUGGLERS_UNION).tradeDestination(destination));
    destination.trade(this.player);
  }
}
