import {IProjectCard} from '../IProjectCard';
import {Tag} from '../../../common/cards/Tag';
import {Card} from '../Card';
import {CardType} from '../../../common/cards/CardType';
import {TileType} from '../../../common/TileType';
import {CanAffordOptions, IPlayer} from '../../IPlayer';
import {Space} from '../../boards/Space';
import {SpaceId} from '../../../common/Types';
import {PlaceCityTile} from '../../deferredActions/PlaceCityTile';
import {CardName} from '../../../common/cards/CardName';
import {CardRenderer} from '../render/CardRenderer';
import {message} from '../../logs/MessageBuilder';
import {Resource} from '../../../common/Resource';
import {Units} from '../../../common/Units';
import {MarsBoard} from '../../boards/MarsBoard';
import {ActionPreview} from '../../../common/models/ActionPreviewModel';
import {BoardFact} from '../../../common/boards/BoardInformationFacts';
import * as actionPreviews from '../actionPreviews';
import * as placementPreviews from '../placementPreviews';
import {UnplayableReason} from '../../../common/cards/UnplayableReason';
import * as reason from '../actionReasons';

export class NoctisCity extends Card implements IProjectCard {
  constructor() {
    super({
      type: CardType.AUTOMATED,
      // The printed class «a card that places a tile» (`cards/cardPlacesTile.ts`): the placement is bespoke, so the
      // declaration says it here, beside `bespokePlay` — TR80 Hartlan Heating reads it live and in the forecast.
      placesTile: true,
      name: CardName.NOCTIS_CITY,
      tags: [Tag.CITY, Tag.BUILDING],
      cost: 18,

      behavior: {
        production: {megacredits: 3},
      },

      metadata: {

        infoText: [

          {text: 'Decrease your energy production 1 step.', tokens: ['production(']},

          {text: 'Increase your M€ production 3 steps.', tokens: ['production(']},

          {text: 'Place a city tile on the reserved Noctis City area, disregarding normal placement restrictions.', tokens: ['city']},

        ],
        cardNumber: '017',
        renderData: CardRenderer.builder((b) => {
          b.production((pb) => {
            pb.minus().energy(1).br;
            pb.plus().megacredits(3);
          }).nbsp.city().asterix();
        }),
        description: 'Decrease your energy production 1 step and increase your M€ production 3 steps. Place a city tile ON THE RESERVED AREA, disregarding normal placement restrictions.',
      },
    });
  }

  public productionBox() {
    return Units.of({energy: -1, megacredits: 3});
  }

  /**
   * THE RESERVED AREA's OWN PRICE (Ares): «disregarding normal placement restrictions» frees the city of its neighbours,
   * never of their bill — a tile beside the area may charge M€ for a placement next to it. There is one cell and no
   * choice, so a price the seat cannot pay beside the card's is a card it cannot play (#406: the play was offered, paid,
   * and the placement threw half-way — «Placing here costs 2 M€»).
   */
  private reservedAreaPrice(player: IPlayer, spaceId: SpaceId, canAffordOptions?: CanAffordOptions) {
    return player.game.board.placementCostInfo(player, player.game.board.getSpaceOrThrow(spaceId), {
      canAffordOptions: MarsBoard.owingProduction(1, canAffordOptions), tileType: TileType.CITY,
    });
  }

  public override bespokeCanPlay(player: IPlayer, canAffordOptions?: CanAffordOptions): boolean {
    const noctisCitySpaceId = player.game.board.noctisCitySpaceId;
    if (noctisCitySpaceId !== undefined) {
      // Noctis reserved space has no energy production bonus; player must already have >= 1.
      return player.production.energy >= 1 && this.reservedAreaPrice(player, noctisCitySpaceId, canAffordOptions).affordable;
    }
    return this.placeableSpaces(player, canAffordOptions).length > 0;
  }

  /** The cities of a board without the area: the energy step covered, the hazards beside them paid with the rest (#425). */
  private payableSpaces(player: IPlayer, canAffordOptions?: CanAffordOptions): ReadonlyArray<Space> {
    return player.game.board.getAvailableSpacesForCity(player, MarsBoard.owingProduction(1, canAffordOptions));
  }

  private placeableSpaces(player: IPlayer, canAffordOptions?: CanAffordOptions): ReadonlyArray<Space> {
    return MarsBoard.filterForEnergy(player, this.payableSpaces(player, canAffordOptions));
  }

  // The bespoke block is the city placement gated by energy coverage — neither is
  // declarative, so name the precise blocker (no space, or no energy production).
  public unplayableReason(player: IPlayer): UnplayableReason | undefined {
    const board = player.game.board;
    if (board.noctisCitySpaceId !== undefined) {
      if (player.production.energy < 1) {
        return reason.noEnergyProduction();
      }
      const price = this.reservedAreaPrice(player, board.noctisCitySpaceId, player.affordOptionsForCard(this));
      return price.affordable ? undefined :
        price.deficit > 0 ? {type: 'megacredits', message: 'Need ${0} more M€', params: [String(price.deficit)]} :
          reason.placementReason('No space available for the tile');
    }
    const spaces = this.payableSpaces(player, player.affordOptionsForCard(this));
    if (spaces.length === 0) {
      return reason.placementReason('No space available for the tile');
    }
    if (!MarsBoard.hasEnergyCoverage(player, spaces)) {
      return reason.noEnergyProduction();
    }
    return undefined;
  }

  public override bespokePlay(player: IPlayer) {
    const noctisCitySpaceId = player.game.board.noctisCitySpaceId;
    if (noctisCitySpaceId !== undefined) {
      const space = player.game.board.getSpaceOrThrow(noctisCitySpaceId);
      // (Before the city: the hazards beside it are paid with what is left.)
      player.production.add(Resource.ENERGY, -1, {log: true});
      player.game.addCity(player, space);
    } else {
      player.game.defer(
        new PlaceCityTile(player, {
          title: message('Select space for ${0}', (b) => b.card(this)),
          spaces: this.placeableSpaces(player),
          productionPrice: [{resource: Resource.ENERGY, count: 1}],
          // Names the card to the placement preview, so its `placementPreview`
          // hook (the −1 energy production below) is reachable.
          sourceCard: this.name,
        }),
      );
    }
    return undefined;
  }

  // The on-play preview: the declarative +3 M€ production chip auto-includes;
  // we add the bespoke −1 energy production (`bespokePlay`'s `LoseProduction` /
  // direct add, not in `behavior`) so the modal shows the full production swing.
  //
  // STAGED PLAY: on a board WITH the reserved Noctis area the cell is FIXED but
  // ON-GRID — the player still goes to the board to inspect it (Ares zones,
  // neighbours) and confirm; `fixed: true` means the batch carries NO space tail
  // (bespokePlay places it itself, no SelectSpace ever exists). On boards
  // without the area it is an ordinary staged city pick, mirroring
  // `bespokePlay`'s energy-coverage filter.
  public cardPlayPreview(player: IPlayer): ActionPreview {
    const board = player.game.board;
    const noctisCitySpaceId = board.noctisCitySpaceId;
    return actionPreviews.placementPreview(this, player, {
      tile: TileType.CITY,
      effects: [actionPreviews.productionChange(player, Resource.ENERGY, -1)],
      staged: noctisCitySpaceId !== undefined ?
        // (A city, named as one: without its kind the board asks no dossier, and the cell said «plants +2» of a city that also
        // wakes Tharsis Republic, Immigrant City and the rest of the table.)
        {spaces: () => [board.getSpaceOrThrow(noctisCitySpaceId)], fixed: true, placementType: 'city'} :
        {
          spaces: (canAffordOptions) =>
            this.placeableSpaces(player, canAffordOptions),
          placementType: 'city',
        },
    });
  }

  /**
   * BOTH `bespokePlay` branches cost 1 energy production, and the branch that
   * asks for a space takes it once the tile is down (`productionPrice`) — so the
   * cell preview would otherwise show the placement without its price.
   */
  public placementPreview(player: IPlayer): ReadonlyArray<BoardFact> {
    // No description: the title plus the chip's real `N → N-1 production` say it.
    return [placementPreviews.productionChange(player, this, Resource.ENERGY, -1,
      'Energy production decreases')];
  }
}
