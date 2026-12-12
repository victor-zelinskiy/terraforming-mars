import {Tag} from '../../../common/cards/Tag';
import {IPlayer} from '../../IPlayer';
import {CorporationCard} from './CorporationCard';
import {Phase} from '../../../common/Phase';
import {Space} from '../../boards/Space';
import {tiersOf} from '../../boards/cityStack';
import {SpaceBonus} from '../../../common/boards/SpaceBonus';
import {Resource} from '../../../common/Resource';
import {CardName} from '../../../common/cards/CardName';
import {GainProduction} from '../../deferredActions/GainProduction';
import {CardRenderer} from '../render/CardRenderer';
import {BoardType} from '../../boards/BoardType';
import {digit} from '../Options';
import {AresHandler} from '../../ares/AresHandler';
import {ICorporationCard} from './ICorporationCard';
import {BoardFact} from '../../../common/boards/BoardInformationFacts';
import {PlacementPreviewContext} from '../../boards/PlacementPreviewContext';
import * as placementPreviews from '../placementPreviews';
import * as forecast from '../effectForecastPreviews';
import {EffectForecastFact} from '../../../common/models/EffectForecastModel';
import {EffectForecastTile} from '../EffectForecastContext';

export class MiningGuild extends CorporationCard implements ICorporationCard {
  constructor() {
    super({
      name: CardName.MINING_GUILD,
      tags: [Tag.BUILDING, Tag.BUILDING],
      startingMegaCredits: 30,

      behavior: {
        production: {steel: 1},
        stock: {steel: 5},
      },

      metadata: {
        cardNumber: 'R24',
        infoText: [{kind: 'effect-short', text: 'Steel/titanium bonus tile: +1 steel production'}],
        description: 'You start with 30 M€, 5 steel and 1 steel production.',
        renderData: CardRenderer.builder((b) => {
          b.br.br;
          b.megacredits(30).nbsp.steel(5, {digit}).nbsp.production((pb) => pb.steel(1));
          b.corpBox('effect', (ce) => {
            ce.effect('Each time you place a tile on an area with a steel or titanium placement bonus, increase your steel production 1 step', (eb) => {
              eb.steel(1).asterix().slash().titanium(1).asterix();
              eb.startEffect.production((pb) => pb.steel(1));
            });
          });
        }),
      },
    });
  }

  public onTilePlaced(cardOwner: IPlayer, activePlayer: IPlayer, space: Space, boardType: BoardType) {
    // Nerfing on The Moon.
    if (boardType !== BoardType.MARS) {
      return;
    }
    if (this.applies(cardOwner, activePlayer, space) && this.givesSteelOrTitanium(cardOwner, space)) {
      cardOwner.game.defer(new GainProduction(cardOwner, Resource.STEEL));
    }
  }

  private applies(cardOwner: IPlayer, activePlayer: IPlayer, space: Space): boolean {
    if (cardOwner.id !== activePlayer.id || cardOwner.game.phase === Phase.SOLAR) {
      return false;
    }
    // Don't grant a bonus for Mars Nomads (no tile actually placed)
    if (cardOwner.game.nomadSpace === space.id && space.tile === undefined) {
      return false;
    }
    // A CITY TIER (Turmoil Redux — Skyscrapers) collects no placement bonus: the first city did. Nothing to answer.
    if (tiersOf(space) > 1) {
      return false;
    }
    // Don't grant a bonus if the card is overplaced (like Ares Ocean City)
    if (space.tile?.covers !== undefined) {
      return false;
    }
    return true;
  }

  private givesSteelOrTitanium(cardOwner: IPlayer, space: Space): boolean {
    const board = cardOwner.game.board;
    return space.bonus.some((bonus) => bonus === SpaceBonus.STEEL || bonus === SpaceBonus.TITANIUM) ||
      AresHandler.anyAdjacentSpaceGivesBonus(board, space, SpaceBonus.STEEL) ||
      AresHandler.anyAdjacentSpaceGivesBonus(board, space, SpaceBonus.TITANIUM);
  }

  public onStandardResourcePlacementBonus(cardOwner: IPlayer, activePlayer: IPlayer, space: Space, resource: Resource) {
    if (resource !== Resource.STEEL && resource !== Resource.TITANIUM) {
      return;
    }
    // A space that already gives steel or titanium triggered this once, in onTilePlaced.
    if (this.applies(cardOwner, activePlayer, space) && !this.givesSteelOrTitanium(cardOwner, space)) {
      cardOwner.game.defer(new GainProduction(cardOwner, Resource.STEEL));
    }
  }

  /**
   * The forecast mirror of `onTilePlaced`, before a cell exists: the same
   * owner / solar-phase gates, then an honest cell-dependent `deferred` — the
   * steel production comes only off a steel / titanium bonus area, which the
   * cell dossier states once the player points at one.
   */
  public tilePlacedForecast(cardOwner: IPlayer, activePlayer: IPlayer, _tile: EffectForecastTile): ReadonlyArray<EffectForecastFact> {
    if (cardOwner.id !== activePlayer.id || cardOwner.game.phase === Phase.SOLAR) {
      return [];
    }
    return [forecast.deferred(forecast.sourceOf(this, cardOwner, 'tile-placed'), [],
      'You place a tile on Mars', {
        sequence: forecast.triggerSequence(cardOwner, activePlayer),
        note: 'Depends on the cell — the cell dossier will show the details',
      })];
  }

  /**
   * The read-only mirror of `onTilePlaced` — the SAME early returns and the SAME
   * grant condition (reusing `AresHandler.anyAdjacentSpaceGivesBonus` rather than
   * re-deriving adjacency). The `BoardType` guard has no mirror: the placement
   * preview is always the Mars board.
   *
   * The bonus is entirely space-dependent, which makes it exactly what the cell
   * preview owes the player — so an area that grants nothing SAYS so instead of
   * showing an empty block.
   */
  public tilePlacedPreview(cardOwner: IPlayer, activePlayer: IPlayer, space: Space, ctx: PlacementPreviewContext): ReadonlyArray<BoardFact> {
    if (cardOwner.id !== activePlayer.id || cardOwner.game.phase === Phase.SOLAR) {
      return [];
    }
    // The card reads "each time you PLACE A TILE" — a prompt that only moves a
    // marker earns nothing (the Mars Nomads ruling names this corporation
    // explicitly). The live guard keys off `game.nomadSpace`, which at preview
    // time still points at the camp's CURRENT cell and would therefore promise
    // a production step the commit suppresses; the prompt's own declaration is
    // the honest signal.
    if (!ctx.placesTile) {
      return [];
    }
    // Overplaced tile (Ares Ocean City and friends). At preview time the new
    // tile's `covers` doesn't exist yet, so read the context flag.
    if (ctx.covering) {
      return [];
    }
    const board = cardOwner.game.board;
    const grant = space.bonus.some((bonus) => bonus === SpaceBonus.STEEL || bonus === SpaceBonus.TITANIUM) ||
      AresHandler.anyAdjacentSpaceGivesBonus(board, space, SpaceBonus.STEEL) ||
      AresHandler.anyAdjacentSpaceGivesBonus(board, space, SpaceBonus.TITANIUM);
    const recipient = placementPreviews.recipientOf(activePlayer, cardOwner);
    if (!grant) {
      return [placementPreviews.noEffectHere(this,
        'No steel or titanium bonus here — no steel production',
        {
          description: 'This corporation raises steel production only for a tile placed on an area with a steel or titanium placement bonus.',
          recipient,
        })];
    }
    return [placementPreviews.productionChange(cardOwner, this, Resource.STEEL, 1,
      'Steel or titanium bonus on this area', {recipient})];
  }
}
