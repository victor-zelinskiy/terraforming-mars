import {IProjectCard} from '../IProjectCard';
import {Tag} from '../../../common/cards/Tag';
import {Card} from '../Card';
import {CardType} from '../../../common/cards/CardType';
import {IPlayer} from '../../IPlayer';
import {CardName} from '../../../common/cards/CardName';
import {CardRenderer} from '../render/CardRenderer';
import {IStandardProjectCard} from '../IStandardProjectCard';
import {Resource} from '../../../common/Resource';
import {EffectForecastFact} from '../../../common/models/EffectForecastModel';
import * as actionPreviews from '../actionPreviews';
import * as forecast from '../effectForecastPreviews';

export class StandardTechnology extends Card implements IProjectCard {
  constructor() {
    super({
      type: CardType.ACTIVE,
      name: CardName.STANDARD_TECHNOLOGY,
      tags: [Tag.SCIENCE],
      cost: 6,

      metadata: {
        cardNumber: '156',
        infoText: [{kind: 'effect-short', text: 'Standard project: gain 3 M€ back (not patents)'}],
        renderData: CardRenderer.builder((b) => {
          b.effect('After you pay for a standard project, except selling patents, you gain 3 M€.', (eb) => {
            eb.plate('Standard projects').startEffect.megacredits(3);
          });
        }),
      },
    });
  }
  public onStandardProject(player: IPlayer, projectType: IStandardProjectCard) {
    if (projectType.name !== CardName.SELL_PATENTS_STANDARD_PROJECT) {
      player.stock.add(Resource.MEGACREDITS, 3, {log: true, from: {card: this}});
    }
  }
  /** Mirrors `onStandardProject`: any standard project but the sale of patents pays 3 M€ back. */
  public standardProjectForecast(owner: IPlayer, project: IStandardProjectCard): ReadonlyArray<EffectForecastFact> {
    if (project.name === CardName.SELL_PATENTS_STANDARD_PROJECT) {
      return [];
    }
    return [forecast.exact(forecast.sourceOf(this, owner, 'standard-project'),
      [actionPreviews.stockGain(owner, Resource.MEGACREDITS, 3)],
      'You pay for a standard project')];
  }
}
