import {IProjectCard} from '../IProjectCard';
import {Tag} from '../../../common/cards/Tag';
import {Card} from '../Card';
import {CardType} from '../../../common/cards/CardType';
import {CanAffordOptions, IPlayer} from '../../IPlayer';
import {Space} from '../../boards/Space';
import {PlaceCityTile} from '../../deferredActions/PlaceCityTile';
import {Resource} from '../../../common/Resource';
import {Units} from '../../../common/Units';
import {CardName} from '../../../common/cards/CardName';
import {TileType} from '../../../common/TileType';
import {Priority} from '../../deferredActions/Priority';
import {GainProduction} from '../../deferredActions/GainProduction';
import {Board} from '../../boards/Board';
import {CardRenderer} from '../render/CardRenderer';
import {all} from '../Options';
import {MarsBoard} from '../../boards/MarsBoard';
import {UnplayableReason} from '../../../common/cards/UnplayableReason';
import {ActionPreview} from '../../../common/models/ActionPreviewModel';
import {BoardFact} from '../../../common/boards/BoardInformationFacts';
import {PlacementPreviewContext} from '../../boards/PlacementPreviewContext';
import * as reason from '../actionReasons';
import * as actionPreviews from '../actionPreviews';
import * as placementPreviews from '../placementPreviews';
import * as forecast from '../effectForecastPreviews';
import {EffectForecastFact} from '../../../common/models/EffectForecastModel';
import {EffectForecastTile} from '../EffectForecastContext';

export class ImmigrantCity extends Card implements IProjectCard {
  constructor() {
    super({
      type: CardType.ACTIVE,
      // The printed class «a card that places a tile» (`cards/cardPlacesTile.ts`): the placement is bespoke, so the
      // declaration says it here, beside `bespokePlay` — read by the one predicate, whatever the card's colour.
      placesTile: true,
      name: CardName.IMMIGRANT_CITY,
      tags: [Tag.CITY, Tag.BUILDING],
      cost: 13,

      metadata: {
        cardNumber: '200',
        renderData: CardRenderer.builder((b) => {
          b.effect('When a city tile is placed, including this, increase your M€ production 1 step.', (eb) => {
            eb.city({all}).startEffect.production((pb) => pb.megacredits(1));
          }).br;
          b.production((pb) => pb.minus().energy(1).megacredits(-2)).city();
        }),
        description: 'Decrease your energy production 1 step and decrease your M€ production 2 steps. Place a city tile.',
        infoText: [
          {text: 'Decrease your energy production 1 step.', tokens: ['production(energy', 'production(']},
          {text: 'Decrease your M€ production 2 steps.', tokens: ['production(megacredits', 'production(']},
          {text: 'Place a city tile.', tokens: ['city', 'tile-city']},
          {kind: 'effect-short', text: 'Any city placed: +1 M€ production'},
        ],
      },
    });
  }

  public productionBox() {
    return Units.of({energy: -1, megacredits: -2});
  }

  /**
   * The M€ production this play takes out of what the seat HAS: two steps, less the one this card gives its own city
   * first — and less the one of Tharsis Republic, for any city on Mars.
   */
  private megacreditsOwed(player: IPlayer): number {
    return player.tableau.has(CardName.THARSIS_REPUBLIC) ? 0 : 1;
  }

  /** The cities whose hazards what is left after this card's own price can pay (#425). */
  private payableSpaces(player: IPlayer, canAffordOptions?: CanAffordOptions): ReadonlyArray<Space> {
    return player.game.board.getAvailableSpacesForCity(player, MarsBoard.owingProduction(1 + this.megacreditsOwed(player), canAffordOptions));
  }

  public override bespokeCanPlay(player: IPlayer, canAffordOptions?: CanAffordOptions): boolean {
    const canDecreaseMcProduction = player.production.megacredits >= this.megacreditsOwed(player) - 5;
    return canDecreaseMcProduction && this.availableSpaces(player, canAffordOptions).length > 0;
  }

  // None of the three blocks are declarative `behavior`, so name the precise one:
  // no city space, no energy production to cover the −1, or M€ production already
  // at the −5 floor (waived by Tharsis Republic).
  public unplayableReason(player: IPlayer): UnplayableReason | undefined {
    const spaces = this.payableSpaces(player, player.affordOptionsForCard(this));
    if (spaces.length === 0) {
      return reason.placementReason('No space available for the tile');
    }
    if (!MarsBoard.hasEnergyCoverage(player, spaces)) {
      return reason.noEnergyProduction();
    }
    if (player.production.megacredits < this.megacreditsOwed(player) - 5) {
      return reason.cannotReduceMcProduction();
    }
    return undefined;
  }

  public onTilePlaced(cardOwner: IPlayer, activePlayer: IPlayer, space: Space) {
    if (Board.isCitySpace(space)) {
      cardOwner.game.defer(
        new GainProduction(cardOwner, Resource.MEGACREDITS),
        cardOwner.id !== activePlayer.id ? Priority.OPPONENT_TRIGGER : undefined,
      );
    }
  }

  /** The forecast mirror of `onTilePlaced`: +1 M€ production per city ANYONE places. */
  public tilePlacedForecast(cardOwner: IPlayer, activePlayer: IPlayer, tile: EffectForecastTile): ReadonlyArray<EffectForecastFact> {
    if (!tile.countsAsCity) {
      return [];
    }
    return [forecast.deferred(forecast.sourceOf(this, cardOwner, 'tile-placed'),
      [actionPreviews.productionChange(cardOwner, Resource.MEGACREDITS, tile.count)],
      'A city tile is placed', {
        recipient: forecast.recipientOf(activePlayer, cardOwner),
        sequence: forecast.triggerSequence(cardOwner, activePlayer),
      })];
  }

  /** Mirrors `onTilePlaced`: ANY city, placed by anyone, pays the owner. */
  public tilePlacedPreview(cardOwner: IPlayer, activePlayer: IPlayer, _space: Space, ctx: PlacementPreviewContext): ReadonlyArray<BoardFact> {
    if (!ctx.countsAsCity) {
      return [];
    }
    return [placementPreviews.productionChange(cardOwner, this, Resource.MEGACREDITS, 1, 'City placed anywhere', {
      recipient: placementPreviews.recipientOf(activePlayer, cardOwner),
    })];
  }

  /**
   * The card's OWN follow-up (`bespokePlay`'s `.andThen`): the tile lands first,
   * then energy production drops 1 step and M€ production drops 2. Surfaced here
   * so the placement panel states the real net cost — the trigger above adds
   * exactly 1 M€ production back for this very city.
   */
  public placementPreview(player: IPlayer): ReadonlyArray<BoardFact> {
    return [
      placementPreviews.productionChange(player, this, Resource.ENERGY, -1,
        'Energy production paid for this city',
        {description: 'Applied right after the tile is placed.'}),
      placementPreviews.productionChange(player, this, Resource.MEGACREDITS, -2,
        'M€ production paid for this city',
        {description: 'Applied right after the tile is placed; this card\'s own trigger adds 1 M€ production back.'}),
    ];
  }

  /** The exact set the live prompt offers — city-legal cells that can cover the
   *  −1 energy production. Shared by `bespokePlay` and the staged preview. */
  private availableSpaces(player: IPlayer, canAffordOptions?: CanAffordOptions): ReadonlyArray<Space> {
    return MarsBoard.filterForEnergy(player, this.payableSpaces(player, canAffordOptions));
  }

  public override bespokePlay(player: IPlayer) {
    player.game.defer(new PlaceCityTile(player, {
      spaces: this.availableSpaces(player),
      sourceCard: this.name,
      productionPrice: [
        {resource: Resource.ENERGY, count: 1},
        {resource: Resource.MEGACREDITS, count: 2, owed: this.megacreditsOwed(player)},
      ],
    }));
    return undefined;
  }

  public cardPlayPreview(player: IPlayer): ActionPreview {
    return actionPreviews.placementPreview(this, player, {
      tile: TileType.CITY,
      // No cell decides the price: the sheet states it, and the dossier restates it beside what the cell gives.
      effects: [
        actionPreviews.productionChange(player, Resource.ENERGY, -1),
        actionPreviews.productionChange(player, Resource.MEGACREDITS, -2),
      ],
      staged: {
        spaces: (canAffordOptions) => this.availableSpaces(player, canAffordOptions),
        placementType: 'city',
      },
    });
  }
}
