import {CorporationCard} from './CorporationCard';
import {IActionCard} from '../ICard';
import {Tag} from '../../../common/cards/Tag';
import {IPlayer} from '../../IPlayer';
import {ICorporationCard} from './ICorporationCard';
import {CardName} from '../../../common/cards/CardName';
import {CardRenderer} from '../render/CardRenderer';
import {SelectPaymentDeferred} from '../../deferredActions/SelectPaymentDeferred';
import {cardSource} from '../../inputs/choiceContext';
import {TITLES} from '../../inputs/titles';
import {UnplayableReason} from '../../../common/cards/UnplayableReason';
import {Resource} from '../../../common/Resource';
import * as actionPreviews from '../actionPreviews';
import {ActionFutility} from '../../../common/models/ActionFutilityModel';
import {ratingVetoFutility} from '../../models/vetoedRating';
import {ratingSkipFutility} from '../../models/skippedRating';
export const ACTION_COST = 3;
export class UnitedNationsMarsInitiative extends CorporationCard implements IActionCard, ICorporationCard {
  constructor() {
    super({
      name: CardName.UNITED_NATIONS_MARS_INITIATIVE,
      tags: [Tag.EARTH],
      startingMegaCredits: 40,

      metadata: {
        cardNumber: 'R32',
        description: 'You start with 40 M€.',
        infoText: [{kind: 'action-short', text: 'Pay 3 M€ to raise your TR one more step'}],
        renderData: CardRenderer.builder((b) => {
          // TODO(chosta): find a not so hacky solutions to spacing
          // b.br.br.br;
          b.empty().megacredits(40);
          b.corpBox('action', (ce) => {
            ce.action('If your Terraform Rating was raised this generation, you may pay 3 M€ to raise it 1 step more.', (eb) => {
              eb.megacredits(3).startAction.tr(1).asterix();
            });
          });
        }),
      },
    });
  }

  public canAct(player: IPlayer): boolean {
    return player.hasIncreasedTerraformRatingThisGeneration && player.canAfford({cost: ACTION_COST, tr: {tr: 1}});
  }

  // Structured reason for the Actions overlay when the action is unavailable.
  public actionUnavailableReason(player: IPlayer): UnplayableReason | undefined {
    if (!player.hasIncreasedTerraformRatingThisGeneration) {
      return {type: 'rule', message: 'Your terraform rating was not raised this generation'};
    }
    if (!player.canAfford({cost: ACTION_COST, tr: {tr: 1}})) {
      return {type: 'megacredits', message: 'Need ${0} more M€', params: [String(Math.max(1, ACTION_COST - player.spendableMegacredits()))]};
    }
    return undefined;
  }
  // Pay 3 M€ to raise your TR 1 step more (only if TR was raised this generation).
  // A seat that may pay with more than M€ (Helion beside it — a second corporation of a campaign, a merger) chooses HOW
  // inside the composer, as with every paid action: told «−3 M€» it was asked after the press, and paid in heat (#426).
  public actionPreview(player: IPlayer) {
    const pay = actionPreviews.paymentStep(player, ACTION_COST, this.paymentOptions);
    const rating = actionPreviews.trGain(player, 1);
    return pay !== undefined ?
      actionPreviews.singleBranch(this, player, [pay], [rating]) :
      actionPreviews.singleBranch(this, player, [], [actionPreviews.stockCost(player, Resource.MEGACREDITS, ACTION_COST), rating]);
  }

  /** The bill of the action — one for the composer's step and the live question: a collected answer is addressed by them. */
  private get paymentOptions() {
    return {title: TITLES.payForCardAction(this.name), cause: cardSource(this)};
  }

  /**
   * NO EFFECT under the rating veto (Turmoil Redux RX42 UNMI Veto, decision Р5): the action's whole result is a
   * rating, and a seat first by rating gains none — 3 M€ for nothing. The action stays available (the player may
   * take it on purpose); the tile and the composer say why it changes nothing.
   */
  public actionFutility(player: IPlayer): ActionFutility | undefined {
    // …and its one step eaten by a card's standing skip (P57 Preservation Program — the first TR of this generation's
    // action phase): the same 3 M€ for nothing, named by the card.
    const verdict = ratingVetoFutility(player) ?? ratingSkipFutility(player);
    return verdict === undefined ? undefined : {verdict};
  }

  public action(player: IPlayer) {
    player.game.defer(new SelectPaymentDeferred(player, ACTION_COST, this.paymentOptions))
      .andThen(() => player.increaseTerraformRating());
    return undefined;
  }
}
