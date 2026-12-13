import {IProjectCard} from '../IProjectCard';
import {Tag} from '../../../common/cards/Tag';
import {Card} from '../Card';
import {CardType} from '../../../common/cards/CardType';
import {CanAffordOptions, IPlayer} from '../../IPlayer';
import {Space} from '../../boards/Space';
import {PlaceCityTile} from '../../deferredActions/PlaceCityTile';
import {CardName} from '../../../common/cards/CardName';
import {TileType} from '../../../common/TileType';
import {Board} from '../../boards/Board';
import {CardRenderer} from '../render/CardRenderer';
import {Resource} from '../../../common/Resource';
import {MarsBoard} from '../../boards/MarsBoard';
import {Units} from '../../../common/Units';
import {UnplayableReason} from '../../../common/cards/UnplayableReason';
import {PlacementIllegalReason} from '../../../common/inputs/PlacementIllegalReason';
import {ActionPreview} from '../../../common/models/ActionPreviewModel';
import {BoardFact} from '../../../common/boards/BoardInformationFacts';
import * as reason from '../actionReasons';
import * as actionPreviews from '../actionPreviews';
import * as placementPreviews from '../placementPreviews';

export class UrbanizedArea extends Card implements IProjectCard {
  constructor() {
    super({
      type: CardType.AUTOMATED,
      // The printed class «a card that places a tile» (`cards/cardPlacesTile.ts`): the placement is bespoke, so the
      // declaration says it here, beside `bespokePlay` — TR80 Hartlan Heating reads it live and in the forecast.
      placesTile: true,
      name: CardName.URBANIZED_AREA,
      tags: [Tag.CITY, Tag.BUILDING],
      cost: 10,

      behavior: {
        production: {megacredits: 2},
      },

      metadata: {

        infoText: [

          {text: 'Decrease your energy production 1 step.', tokens: ['production(']},

          {text: 'Increase your M€ production 2 steps.', tokens: ['production(']},

          {text: 'Place a city tile adjacent to at least 2 other city tiles.', tokens: ['city']},

        ],
        cardNumber: '120',
        renderData: CardRenderer.builder((b) => {
          b.production((pb) => {
            pb.minus().energy(1).br;
            pb.plus().megacredits(2);
          }).city().asterix();
        }),
        description: 'Decrease your energy production 1 step and increase your M€ production 2 steps. Place a city tile ADJACENT TO AT LEAST 2 OTHER CITY TILES.',
      },
    });
  }
  public productionBox() {
    return Units.of({energy: -1, megacredits: 2});
  }

  private getAvailableSpaces(player: IPlayer, canAffordOptions?: CanAffordOptions): ReadonlyArray<Space> {
    // (The energy step is taken once the tile is down: the hazards beside the cell are paid with what it leaves, #425.)
    return player.game.board.getAvailableSpacesOnLand(player, MarsBoard.owingProduction(1, canAffordOptions))
      .filter((space) => player.game.board.getAdjacentSpaces(space).filter((adjacentSpace) => Board.isCitySpace(adjacentSpace)).length >= 2);
  }

  public override bespokeCanPlay(player: IPlayer, canAffordOptions: CanAffordOptions): boolean {
    const available = this.getAvailableSpaces(player, canAffordOptions);
    if (available.length === 0) {
      return false;
    }
    return MarsBoard.hasEnergyCoverage(player, available);
  }

  // The bespoke block: a city placement that must sit next to ≥2 cities, gated by
  // energy coverage. Name whichever is missing rather than the generic fallback.
  public unplayableReason(player: IPlayer): UnplayableReason | undefined {
    const spaces = this.getAvailableSpaces(player);
    if (spaces.length === 0) {
      return reason.placementReason('No space adjacent to at least 2 cities');
    }
    if (!MarsBoard.hasEnergyCoverage(player, spaces)) {
      return reason.noEnergyProduction();
    }
    return undefined;
  }

  /** The exact set the live prompt offers: ≥2 adjacent cities, energy-covered —
   *  shared by `bespokePlay` and the staged preview. */
  private placeableSpaces(player: IPlayer, canAffordOptions?: CanAffordOptions): ReadonlyArray<Space> {
    return MarsBoard.filterForEnergy(player, this.getAvailableSpaces(player, canAffordOptions));
  }

  public override bespokePlay(player: IPlayer) {
    player.game.defer(new PlaceCityTile(player, {
      title: 'Select space next to at least 2 other city tiles',
      spaces: this.placeableSpaces(player),
      // Names the card to the placement preview, so its `placementPreview` hook
      // (the −1 energy production of `productionPrice` below) is reachable.
      sourceCard: this.name,
      customReasoner: this.placementReasoner(player),
      productionPrice: [{resource: Resource.ENERGY, count: 1}],
    }));
    return undefined;
  }

  /** The per-cell «why not» — shared by the live prompt (`bespokePlay`) and the
   *  staged preview so the two can never disagree: a city-placeable cell that
   *  simply doesn't have 2 adjacent cities. (A qualifying cell filtered out by
   *  energy coverage keeps the generic reason.) */
  private placementReasoner(player: IPlayer): (space: Space) => PlacementIllegalReason | undefined {
    const board = player.game.board;
    const cityPlaceable = new Set(board.getAvailableSpacesForCity(player).map((s) => s.id));
    return (space) => {
      if (cityPlaceable.has(space.id) && board.getAdjacentSpaces(space).filter((s) => Board.isCitySpace(s)).length < 2) {
        return 'requires-2-adjacent-cities';
      }
      return undefined;
    };
  }

  public cardPlayPreview(player: IPlayer): ActionPreview {
    return actionPreviews.placementPreview(this, player, {
      tile: TileType.CITY,
      // (The +2 M€ production is declarative; the energy step is lost after the tile and no cell decides it.)
      effects: [actionPreviews.productionChange(player, Resource.ENERGY, -1)],
      constraint: 'next to at least 2 other cities',
      staged: {
        spaces: (canAffordOptions) => this.placeableSpaces(player, canAffordOptions),
        placementType: 'city',
        reasoner: this.placementReasoner(player),
      },
    });
  }

  /**
   * The energy production step is lost in `bespokePlay`'s `andThen` — i.e. AFTER
   * the space is chosen — so nothing in the cell preview would otherwise mention
   * it. (The play modal states it too, beside the declarative +2 M€ production.)
   */
  public placementPreview(player: IPlayer): ReadonlyArray<BoardFact> {
    // No description: the title plus the chip's real `N → N-1 production` say it.
    return [placementPreviews.productionChange(player, this, Resource.ENERGY, -1,
      'Energy production decreases')];
  }
}
