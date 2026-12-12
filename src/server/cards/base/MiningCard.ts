import {Card, productionBoxWithBonusResource} from '../Card';
import {CardMetadata} from '../../../common/cards/CardMetadata';
import {CardName} from '../../../common/cards/CardName';
import {CardType} from '../../../common/cards/CardType';
import {AdjacencyBonus} from '../../ares/AdjacencyBonus';
import {IProjectCard} from '../../cards/IProjectCard';
import {Space} from '../../boards/Space';
import {CanAffordOptions, IPlayer} from '../../IPlayer';
import {Resource} from '../../../common/Resource';
import {SelectSpace} from '../../inputs/SelectSpace';
import {createMarsSelectSpace} from '../../boards/marsSelectSpaceHelper';
import {Tag} from '../../../common/cards/Tag';
import {SpaceBonus} from '../../../common/boards/SpaceBonus';
import {TileType} from '../../../common/TileType';
import {SelectResourceTypeDeferred} from '../../deferredActions/SelectResourceTypeDeferred';
import {cardSource} from '../../inputs/choiceContext';
import {UnplayableReason} from '../../../common/cards/UnplayableReason';
import {PlacementIllegalReason} from '../../../common/inputs/PlacementIllegalReason';
import {ActionPreview} from '../../../common/models/ActionPreviewModel';
import {BoardFact} from '../../../common/boards/BoardInformationFacts';
import * as reason from '../actionReasons';
import * as actionPreviews from '../actionPreviews';
import * as placementPreviews from '../placementPreviews';

export abstract class MiningCard extends Card implements IProjectCard {
  public bonusResource: Array<Resource> | undefined;
  protected abstract readonly title: string;
  protected readonly isAres: boolean = false;
  protected readonly placeTile: boolean = true;
  // Hand-overlay "can't play" message when no qualifying space is left. The base
  // (Mining Rights) just needs a steel/titanium-bonus cell; Mining Area overrides
  // this to add the "adjacent to your tiles" clause.
  protected readonly placementUnavailableMessage: string = 'No space with a steel or titanium bonus';

  constructor(
    name: CardName,
    cost: number,
    metadata: CardMetadata) {
    super({
      type: CardType.AUTOMATED,
      // The printed class «a card that places a tile» (`cards/cardPlacesTile.ts`): the placement is bespoke, so the
      // declaration says it here, beside `bespokePlay` — TR80 Hartlan Heating reads it live and in the forecast.
      placesTile: true,
      name,
      tags: [Tag.BUILDING],
      cost,
      metadata,
    });
  }
  public override bespokeCanPlay(player: IPlayer, canAffordOptions: CanAffordOptions): boolean {
    return this.getAvailableSpaces(player, canAffordOptions).length > 0;
  }

  // The tile is placed bespoke (not declarative `behavior.tile`), so the generic
  // explainer can't see the steel/titanium-bonus (and, for Mining Area, adjacency)
  // requirement — name it instead of the generic "unmet conditions".
  public unplayableReason(player: IPlayer): UnplayableReason | undefined {
    if (this.getAvailableSpaces(player).length === 0) {
      return reason.placementReason(this.placementUnavailableMessage);
    }
    return undefined;
  }

  // The tile is placed bespoke (a `SelectSpace`, not declarative `behavior.tile`),
  // so the generic preview walker can't emit the "you'll place a tile" note. Surface
  // it here so the play modal isn't mute about the board interaction that follows
  // confirming (the matching steel/titanium production is chosen after placement).
  public cardPlayPreview(player: IPlayer): ActionPreview {
    // The card's OWN tile identity (Mining Area / Mining Rights). In an Ares game
    // the placed `TileType` additionally encodes which bonus the chosen space had
    // (`MINING_STEEL_BONUS`/`MINING_TITANIUM_BONUS`), but that is only known AFTER
    // the space is picked — naming either one here would be a guess, and both are
    // the same tile to the player.
    return actionPreviews.placementPreview(this, player, {
      tile: this.name === CardName.MINING_RIGHTS ? TileType.MINING_RIGHTS : TileType.MINING_AREA,
      constraint: 'on a steel or titanium bonus area',
      // The space prompt is the play's FIRST prompt; the steel-vs-titanium pick
      // (and only then the tile) follows it, so staged covers the space set only.
      staged: {
        spaces: (canAffordOptions) => this.getAvailableSpaces(player, canAffordOptions),
        placementType: 'land',
        reasoner: this.placementReasoner(player),
      },
    });
  }

  /** The bonus resources the chosen area offers — the SAME derivation
   *  `spaceSelected` uses to build the production choice. */
  private bonusResourcesFor(space: Space): Array<Resource> {
    // A standard resource placement bonus (Amazonis Planitia) can be steel or titanium (upstream 49716e6782).
    const anyResource = space.bonus.includes(SpaceBonus.STANDARD_RESOURCE);
    const out: Array<Resource> = [];
    if (anyResource || space.bonus.includes(SpaceBonus.STEEL)) {
      out.push(Resource.STEEL);
    }
    if (anyResource || space.bonus.includes(SpaceBonus.TITANIUM)) {
      out.push(Resource.TITANIUM);
    }
    return out;
  }

  /**
   * WHICH production this card raises is decided by the area — that is the whole
   * choice the player is making. The generic cell preview only shows the one-off
   * steel/titanium the cell prints; the PERMANENT production step (and, on an
   * area printing both, the fact that a follow-up asks which one) lives here.
   */
  public placementPreview(player: IPlayer, space: Space): ReadonlyArray<BoardFact> {
    const resources = this.bonusResourcesFor(space);
    if (resources.length === 0) {
      // Not reachable through the card's own legal set, but a hovered ILLEGAL
      // cell reaches the preview too — say why it is worth nothing here.
      return [placementPreviews.noEffectHere(this, 'No steel or titanium bonus on this area')];
    }
    if (resources.length === 1) {
      return [placementPreviews.productionChange(player, this, resources[0], 1,
        'Production from the area\'s bonus')];
    }
    return [
      placementPreviews.upcomingChoice(this, 'This area prints both — you choose which production to raise'),
      placementPreviews.productionChange(player, this, Resource.STEEL, 1, 'If you choose steel'),
      placementPreviews.productionChange(player, this, Resource.TITANIUM, 1, 'If you choose titanium'),
    ];
  }

  private getAdjacencyBonus(bonusType: SpaceBonus): AdjacencyBonus | undefined {
    if (this.isAres) {
      return {bonus: [bonusType]};
    }
    return undefined;
  }
  protected getAvailableSpaces(player: IPlayer, canAffordOptions?: CanAffordOptions): ReadonlyArray<Space> {
    return player.game.board.getAvailableSpacesOnLand(player, canAffordOptions)
      // Ares-only: exclude spaces already covered (which is only returned if the tile is a hazard tile.)
      .filter((space) => space.tile === undefined)
      .filter((space) => space.bonus.includes(SpaceBonus.STEEL) || space.bonus.includes(SpaceBonus.TITANIUM) ||
        space.bonus.includes(SpaceBonus.STANDARD_RESOURCE));
  }

  private getTileType(bonus: SpaceBonus.STEEL | SpaceBonus.TITANIUM): TileType {
    if (this.isAres) {
      return bonus === SpaceBonus.STEEL ? TileType.MINING_STEEL_BONUS : TileType.MINING_TITANIUM_BONUS;
    }
    if (this.name === CardName.MINING_RIGHTS) {
      return TileType.MINING_RIGHTS;
    }
    return TileType.MINING_AREA;
  }

  public productionBox() {
    return productionBoxWithBonusResource(this);
  }

  /** The per-cell «why not» — shared by the live prompt (`bespokePlay`) and the
   *  staged preview so the two can never disagree. 'wrong-bonus-type' ONLY for a
   *  genuinely placeable land cell (not reserved / occupied / ocean — those fall
   *  through to generic) that simply lacks the steel/titanium bonus. A cell that
   *  HAS the bonus but is illegal for another reason (e.g. MiningArea's adjacency
   *  rule) keeps its generic reason rather than a misleading "no bonus". */
  private placementReasoner(player: IPlayer): (space: Space) => PlacementIllegalReason | undefined {
    const placeable = new Set(player.game.board.getAvailableSpacesOnLand(player).map((s) => s.id));
    return (space) => {
      if (placeable.has(space.id) &&
          !space.bonus.includes(SpaceBonus.STEEL) &&
          !space.bonus.includes(SpaceBonus.TITANIUM) &&
          !space.bonus.includes(SpaceBonus.STANDARD_RESOURCE)) {
        return 'wrong-bonus-type';
      }
      return undefined;
    };
  }

  public override bespokePlay(player: IPlayer): SelectSpace {
    return createMarsSelectSpace(player, this.title, this.getAvailableSpaces(player), {
      placementType: 'land',
      // …the tile itself, as the composer names it: without it nobody who answers «a tile beside mine» could be told.
      tileType: this.name === CardName.MINING_RIGHTS ? TileType.MINING_RIGHTS : TileType.MINING_AREA,
      // The tile is placed bespoke (after the steel/titanium choice), so nothing
      // else can tell the preview which card is asking.
      sourceCard: this.name,
      customReasoner: this.placementReasoner(player),
    })
      .andThen((space) => {
        this.spaceSelected(player, space);
        return undefined;
      });
  }

  protected spaceSelected(player: IPlayer, space: Space): void {
    // A standard resource placement bonus can be steel or titanium.
    const anyResource = space.bonus.includes(SpaceBonus.STANDARD_RESOURCE);
    const bonusResources: Array<Resource> = [];
    if (anyResource || space.bonus.includes(SpaceBonus.STEEL)) {
      bonusResources.push(Resource.STEEL);
    }
    if (anyResource || space.bonus.includes(SpaceBonus.TITANIUM)) {
      bonusResources.push(Resource.TITANIUM);
    }

    player.game.defer(
      new SelectResourceTypeDeferred(
        player,
        bonusResources,
        'Select a resource to gain 1 unit of production',
        cardSource(this)))
      .andThen((resource) => {
        player.production.add(resource, 1, {log: true});
        this.bonusResource = [resource];
        if (this.placeTile) {
          const spaceBonus = resource === Resource.TITANIUM ? SpaceBonus.TITANIUM : SpaceBonus.STEEL;
          // The tile records the card that placed it (TR59): an Ares mining tile pays its owner for every
          // neighbour, and that payout names its source — the card — like every other card-placed tile.
          player.game.addTile(player, space, {tileType: this.getTileType(spaceBonus), card: this.name});
          space.adjacency = this.getAdjacencyBonus(spaceBonus);
        }
      });
  }
}
