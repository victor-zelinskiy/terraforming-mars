import {IProjectCard} from '../IProjectCard';
import {Tag} from '../../../common/cards/Tag';
import {Card} from '../Card';
import {CardType} from '../../../common/cards/CardType';
import {IPlayer} from '../../IPlayer';
import {CardName} from '../../../common/cards/CardName';
import {CardRenderer} from '../render/CardRenderer';
import {CardResource} from '../../../common/CardResource';
import {all} from '../Options';
import {Resource} from '../../../common/Resource';
import {Board} from '../../boards/Board';
import {Space} from '../../boards/Space';
import {OrOptions} from '../../inputs/OrOptions';
import {SelectOption} from '../../inputs/SelectOption';
import {SelectPaymentDeferred} from '../../deferredActions/SelectPaymentDeferred';
import {chip, optionResult, skip} from '../../inputs/optionMetadata';
import {cardEffect, cardSource} from '../../inputs/choiceContext';
import {cardResourceIcon} from '../actionPreviews';
import {Size} from '../../../common/cards/render/Size';
import {Priority} from '../../deferredActions/Priority';
import {BoardFact} from '../../../common/boards/BoardInformationFacts';
import {PlacementPreviewContext} from '../../boards/PlacementPreviewContext';
import * as placementPreviews from '../placementPreviews';
import * as actionPreviews from '../actionPreviews';
import * as forecast from '../effectForecastPreviews';
import {EffectForecastFact} from '../../../common/models/EffectForecastModel';
import {EffectForecastTile} from '../EffectForecastContext';

export class NeptunianPowerConsultants extends Card implements IProjectCard {
  constructor() {
    super({
      type: CardType.ACTIVE,
      name: CardName.NEPTUNIAN_POWER_CONSULTANTS,
      tags: [Tag.POWER],
      cost: 14,
      resourceType: CardResource.HYDROELECTRIC_RESOURCE,
      victoryPoints: {resourcesHere: {}},

      metadata: {

        infoText: [

          {kind: 'effect', text: 'When any ocean is placed, you may pay 5 M€ (steel may be used) to raise your energy production 1 step and add 1 hydroelectric resource to this card.', tokens: ['oceans']},

          {kind: 'effect-short', text: 'Any ocean: may pay 5 M€ for +1 energy production'},

        ],
        cardNumber: 'X61',
        renderData: CardRenderer.builder((b) => {
          b.oceans(1, {all, size: Size.SMALL}).asterix()
            .colon()
            .minus().megacredits(5).super((b) => b.steel(1));
          b.br;
          b.nbsp.nbsp.plus().production((pb) => pb.energy(1)).plus().resource(CardResource.HYDROELECTRIC_RESOURCE);
          b.br;
          b.plainText('(Effect: When any ocean is placed, you MAY pay 5 M€ (steel may be used), to ' +
            'raise energy production 1 step and add 1 hydroelectric resource to this card.)');
        }),
        description: '1 VP per hydroelectric resource on this card',
      },
    });
  }

  public onTilePlaced(cardOwner: IPlayer, activePlayer: IPlayer, space: Space) {
    const game = cardOwner.game;
    if (Board.isUncoveredOceanSpace(space)) {
      cardOwner.defer(() => {
        if (!cardOwner.canAfford({cost: 5, steel: true})) {
          game.log('${0} cannot afford to use the ${1} effect', (b) => b.player(cardOwner).card(this));
          return undefined;
        }
        const orOptions = new OrOptions();
        // A PAID branch is a LEAF option, never a nested `SelectPayment` (the
        // St. Joseph rule, CHOICE_CONTEXT_AUDIT): one press decides, the chips
        // state the price and both payouts, and `SelectPaymentDeferred` raises
        // the dial only when the player genuinely has a payment choice (steel).
        orOptions.options.push(new SelectOption(
          'Spend 5 M€ for one energy production and hydroelectric resource')
          .withMetadata(optionResult({
            effects: [
              chip('cost', 'megacredits', 5),
              chip('gain', 'energy', 1, {note: 'production'}),
              chip('gain', cardResourceIcon(CardResource.HYDROELECTRIC_RESOURCE), 1),
            ],
          }))
          .andThen(() => {
            // AFFORDED WHEN IT WAS OFFERED, PAID LATER: two oceans of one chain are offered one after the other, both
            // while the purse still holds the five — and the second bill then came due on a purse the first had
            // emptied: a payment nobody could make, a question with no answer (the engine fuzz, FREEZE ZERO stage 5 —
            // seed 55496). An OFFER the seat can no longer pay is skipped, and said.
            cardOwner.game.defer(new SelectPaymentDeferred(cardOwner, 5, {
              canUseSteel: true,
              title: 'Spend 5 M€ for one energy production and hydroelectric resource',
              cause: cardSource(this),
              skipIfUnaffordable: 'The Neptunian Power Consultants effect is skipped — ${0} cannot pay ${1} M€',
            })).andThen(() => {
              cardOwner.production.add(Resource.ENERGY, 1, {log: true});
              cardOwner.addResourceTo(this, {qty: 1, log: true});
            });
            return undefined;
          }));
        orOptions.options.push(new SelectOption('Do not use card effect').withMetadata(skip()).andThen(() => {
          game.log('${0} declined to use the ${1} effect', (b) => b.player(cardOwner).card(this));
          return undefined;
        }));
        orOptions.markChoiceContext(cardEffect(this, 'An ocean tile was placed.', 'optional-effect'));
        return orOptions;
      }, cardOwner.id !== activePlayer.id ? Priority.OPPONENT_TRIGGER : Priority.LOSE_RESOURCE_OR_PRODUCTION);
    }
  }

  /**
   * The forecast mirror of `onTilePlaced`: a plain ocean the owner can afford
   * 5 M€ for (steel allowed) opens the OPTIONAL question after the tile lands
   * (`Priority.OPPONENT_TRIGGER`); an owner who cannot pay is `skipped`, as
   * the live path only logs.
   */
  public tilePlacedForecast(cardOwner: IPlayer, activePlayer: IPlayer, tile: EffectForecastTile): ReadonlyArray<EffectForecastFact> {
    if (!forecast.placesUncoveredOcean(tile)) {
      return [];
    }
    const source = forecast.sourceOf(this, cardOwner, 'tile-placed');
    const recipient = forecast.recipientOf(activePlayer, cardOwner);
    if (!cardOwner.canAfford({cost: 5, steel: true})) {
      return [forecast.skipped(source,
        [actionPreviews.productionChange(cardOwner, Resource.ENERGY, 1), actionPreviews.cardGain(this, 1)],
        'The owner cannot afford the 5 M€', {recipient})];
    }
    return [forecast.asks(source,
      [actionPreviews.stockCost(cardOwner, Resource.MEGACREDITS, 5), actionPreviews.productionChange(cardOwner, Resource.ENERGY, 1), actionPreviews.cardGain(this, 1)],
      [{label: 'Do not use card effect', effects: []}],
      'An ocean tile is placed', {recipient, sequence: Priority.OPPONENT_TRIGGER, timing: 'after-placement', note: 'Asked once the tile is down'})];
  }

  /**
   * Read-only mirror of `onTilePlaced`. Two conditions, in the live order: a
   * PLAIN ocean (a composite tile laid over an ocean does not re-trigger), then
   * the owner's ability to pay 5 M€ with steel allowed — reusing `canAfford`, so
   * the preview can never disagree with the prompt the commit will raise. When
   * the owner cannot pay, the live path only logs, so nothing is claimed here.
   *
   * The prompt is OPTIONAL, so it is announced as an upcoming choice AND its two
   * gains are shown — the player decides knowing the price and the payout.
   */
  public tilePlacedPreview(cardOwner: IPlayer, activePlayer: IPlayer, _space: Space, ctx: PlacementPreviewContext): ReadonlyArray<BoardFact> {
    if (!placementPreviews.placesUncoveredOcean(ctx)) {
      return [];
    }
    const recipient = placementPreviews.recipientOf(activePlayer, cardOwner);
    const choice = placementPreviews.upcomingChoice(this, 'Ocean placed anywhere — offers an optional 5 M€ effect', {
      id: `card-${this.name}-ocean-choice`,
      description: 'You may spend 5 M€ (steel may be used) to take the effect below, or decline.',
      recipient,
    });
    // (Short of the five NOW, the owner may hold them by then — the tile's own steel and M€ come first: the question is
    // named, its payout is not promised.)
    if (!cardOwner.canAfford({cost: 5, steel: true})) {
      return [choice];
    }
    return [
      choice,
      placementPreviews.productionChange(cardOwner, this, Resource.ENERGY, 1, 'Energy production if the 5 M€ is paid', {
        id: `card-${this.name}-ocean-energy-prod`,
        recipient,
      }),
      placementPreviews.cardResourceGain(this, CardResource.HYDROELECTRIC_RESOURCE, 1, 'Hydroelectric resource if the 5 M€ is paid', {
        id: `card-${this.name}-ocean-hydroelectric`,
        recipient,
      }),
    ];
  }
}
