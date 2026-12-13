import {OCEAN_UPGRADE_TILES, TileType} from '../../common/TileType';
import {SpaceType} from '../../common/boards/SpaceType';
import {CanAffordOptions, IPlayer} from '../IPlayer';
import {Board, SpaceCosts} from './Board';
import {Space} from './Space';
import {PlacementType} from './PlacementType';
import {AresHandler} from '../ares/AresHandler';
import {CardName} from '../../common/cards/CardName';
import {SpaceId} from '../../common/Types';
import {oneWayDifference} from '../../common/utils/utils';
import {countCityTiers} from './cityStack';
import {cityMoveOffer} from './cityMove';
import {oceanMoveOffer} from './oceanMove';
import {tileMoveDestinations} from './tileMove';
import {Tile} from '../Tile';
import {SpaceBonus} from '../../common/boards/SpaceBonus';
import {PlacementIllegalReason, PlacementIllegalSpace} from '../../common/inputs/PlacementIllegalReason';
import * as constants from '../../common/constants';
import {GlobalParameterMaximums, getGlobalParameterMaximums} from '../../common/boards/GlobalParameterMaximums';
import {BoardName} from '../../common/boards/BoardName';

/**
 * The M€ an in-flight action has already earmarked, as the PLAYER would count it:
 * cash, plus heat when heat IS money for them (Helion). Steel or titanium reserved
 * for a project's own price are deliberately not counted — they could never have
 * paid a placement cost, so naming them would misexplain the shortfall.
 */
function committedMegacredits(player: IPlayer, canAffordOptions?: CanAffordOptions): number {
  const reserved = canAffordOptions?.reserveUnits;
  if (reserved === undefined) {
    return 0;
  }
  return reserved.megacredits + (player.canUseHeatAsMegaCredits ? reserved.heat : 0);
}

// Coordinate labels for the standard nine-row maps.
const MARS_A9 = {
  '03': 'A1',
  '04': 'A2',
  '05': 'A3',
  '06': 'A4',
  '07': 'A5',
  '08': 'B1',
  '09': 'B2',
  '10': 'B3',
  '11': 'B4',
  '12': 'B5',
  '13': 'B6',
  '14': 'C1',
  '15': 'C2',
  '16': 'C3',
  '17': 'C4',
  '18': 'C5',
  '19': 'C6',
  '20': 'C7',
  '21': 'D1',
  '22': 'D2',
  '23': 'D3',
  '24': 'D4',
  '25': 'D5',
  '26': 'D6',
  '27': 'D7',
  '28': 'D8',
  '29': 'E1',
  '30': 'E2',
  '31': 'E3',
  '32': 'E4',
  '33': 'E5',
  '34': 'E6',
  '35': 'E7',
  '36': 'E8',
  '37': 'E9',
  '38': 'F1',
  '39': 'F2',
  '40': 'F3',
  '41': 'F4',
  '42': 'F5',
  '43': 'F6',
  '44': 'F7',
  '45': 'F8',
  '46': 'G1',
  '47': 'G2',
  '48': 'G3',
  '49': 'G4',
  '50': 'G5',
  '51': 'G6',
  '52': 'G7',
  '53': 'H1',
  '54': 'H2',
  '55': 'H3',
  '56': 'H4',
  '57': 'H5',
  '58': 'H6',
  '59': 'J1',
  '60': 'J2',
  '61': 'J3',
  '62': 'J4',
  '63': 'J5',
} as const;

export class MarsBoard extends Board {
  private readonly edges: ReadonlyArray<Space>;
  private readonly edgeIds: ReadonlySet<SpaceId>;
  public readonly max: Readonly<GlobalParameterMaximums>;
  public readonly A9: Readonly<Partial<Record<SpaceId, string>>> = MARS_A9;

  public constructor(
    spaces: ReadonlyArray<Space>,
    noctisCitySpaceId?: SpaceId | undefined,
    max: Readonly<GlobalParameterMaximums> = getGlobalParameterMaximums(BoardName.THARSIS)) {
    super(spaces, noctisCitySpaceId);
    this.max = max;
    this.edges = this.computeEdges();
    this.edgeIds = new Set(this.edges.map((space) => space.id));
  }

  public getCitiesOffMars(player?: IPlayer): Array<Space> {
    return this.getCities(player).filter((space) => space.spaceType === SpaceType.COLONY);
  }

  public getCitiesOnMars(player?: IPlayer): Array<Space> {
    return this.getCities(player).filter((space) => space.spaceType !== SpaceType.COLONY);
  }

  public getCities(player?: IPlayer): Array<Space> {
    let cities = this.spaces.filter(Board.isCitySpace);
    if (player !== undefined) {
      cities = cities.filter(Board.ownedBy(player));
    }
    return cities;
  }

  /**
   * THE QUANTITY OF CITIES — the one function every «how many cities» reads
   * (Mayor, Metropolist, Constructor, the cities requirement, Vermin,
   * Hospitals, Star Vegas, New Holland, Strong Society, Election, the
   * `cities` countable, the player model). `getCities` stays the list of
   * CELLS (a predicate's, an adjacency's, a filter's instrument); this sums
   * the STACKS standing on them (Skyscrapers: two cities on one cell are two
   * cities everywhere a number is asked — `Board.cityTiersOf`). Two sources of
   * truth about the count must never exist: one panel saying «2 cities» while
   * another says «1» is the defect this function prevents.
   */
  public countCities(player?: IPlayer, where: 'everywhere' | 'onmars' | 'offmars' = 'everywhere'): number {
    const cities = where === 'onmars' ? this.getCitiesOnMars(player) :
      where === 'offmars' ? this.getCitiesOffMars(player) : this.getCities(player);
    return MarsBoard.countCityTiers(cities);
  }

  /** The cities standing on a LIST of cells — the stacks summed (the `nextToThis` countable's instrument; `cityStack.ts`). */
  public static countCityTiers(spaces: ReadonlyArray<Space>): number {
    return countCityTiers(spaces);
  }

  /**
   * May a CITY TIER be built onto `space` by `player` (Skyscrapers)? The cell
   * must carry the player's OWN city ON MARS — never another player's, never
   * a reserved off-Mars city slot, never an empty cell. The one predicate the
   * legal set, the commit (`Game.addCityTier`) and the reason pipeline share.
   */
  public static canStackCity(space: Space, player: IPlayer): boolean {
    return space.spaceType !== SpaceType.COLONY && Board.isCitySpace(space) && space.player === player;
  }

  /** The cells a city tier may land on: the player's own cities on Mars (the stack's candidate set). */
  public getAvailableSpacesForCityTier(player: IPlayer): ReadonlyArray<Space> {
    return this.getCitiesOnMars(player).filter((space) => MarsBoard.canStackCity(space, player));
  }

  public getGreeneries(player?: IPlayer): Array<Space> {
    let greeneries = this.spaces.filter((space) => Board.isGreenerySpace(space));
    if (player !== undefined) {
      greeneries = greeneries.filter(Board.ownedBy(player));
    }
    return greeneries;
  }

  public getAvailableSpacesForType(player: IPlayer, type: PlacementType, canAffordOptions?: CanAffordOptions | undefined): ReadonlyArray<Space> {
    switch (type) {
    case 'land': return this.getAvailableSpacesOnLand(player, canAffordOptions);
    // …and only the cells its seat can pay for, as every land type is filtered (`payableOceans`).
    case 'ocean': return this.payableOceans(player, this.getAvailableSpacesForOcean(player), canAffordOptions);
    case 'greenery': return this.getAvailableSpacesForGreenery(player, canAffordOptions);
    case 'city': return this.getAvailableSpacesForCity(player, canAffordOptions);
    case 'away-from-cities': return this.getSpacesAwayFromCities(player, canAffordOptions);
    case 'isolated': return this.getAvailableIsolatedSpaces(player, canAffordOptions);
    case 'volcanic': return this.getAvailableVolcanicSpaces(player, canAffordOptions);
    // A COVER lands ON TOP of a plain ocean with nothing on it: a cell already
    // carrying a composite (Ocean City) or a city over its ocean (TR44) is
    // occupied, however much it still counts as an ocean.
    //
    // …AND ONLY WHERE THE PLAYER CAN PAY TO PLACE IT (Ares — the M€ a neighbour's adjacency charges, a hazard's
    // production): every land type is filtered by `canAfford`, and the covers were not — an ocean beside a tile that
    // charges 2 M€ was offered to a player who had just spent their last M€ on the card, and the pick made the engine
    // THROW («Placing here costs 2 M€») instead of never being a pick (the engine fuzz, seed 2078201324 — Ocean Farm;
    // finding #133). With no cell the player can pay for, the card is not playable (`canAffordOptions` carries its cost).
    case 'upgradeable-ocean': return this.affordableTops(player, canAffordOptions);
    // A REMOVAL picks a plain ocean tile to take OFF the board — the very
    // filter `RemoveOceanTile` reads (an upgraded ocean is never removed; the
    // ocean UNDER a TR44 city is — only the ocean leaves, `Game.removeTile`).
    case 'ocean-removal': return this.getOceanSpaces({upgradedOceans: false});
    case 'upgradeable-ocean-new-holland': {
      const oceanSpaces = this.affordableTops(player, canAffordOptions);
      const filtered = this.getAvailableSpacesForCity(player, undefined, oceanSpaces);
      return filtered;
    }
    // A CITY OVER AN OCEAN (Turmoil Redux TR44 Aquatic Research Station):
    // any plain ocean in play with nothing on it — whoever placed it, on a
    // reserve or on land — «ignoring other placement restrictions» (a city
    // beside is no bar). The cell keeps both pieces (`Game.addTile` with
    // `overOcean`).
    case 'city-over-ocean': return this.affordableTops(player, canAffordOptions);
    case 'city-tier': return this.getAvailableSpacesForCityTier(player);
    // A CITY MOVE (TR14): every cell SOME city of the player's may travel to.
    case 'city-move': return tileMoveDestinations(cityMoveOffer(player, canAffordOptions));
    // AN OCEAN MOVE (TR39): every cell SOME plain ocean may travel to — an empty ocean reserve or land, beside it.
    case 'ocean-move': return tileMoveDestinations(oceanMoveOffer(player, canAffordOptions));
    default: throw new Error('unknown type ' + type);
    }
  }

  /**
   * The cells whose TOP is a plain ocean with nothing on it — what a tile may
   * be placed ON TOP OF (an Ares composite, New Holland, a TR44 city). Never
   * a colony slot; never a cell that already carries a cover.
   */
  public getPlainOceanTops(): ReadonlyArray<Space> {
    return this.spaces.filter((space) => space.spaceType !== SpaceType.COLONY && Board.isPlainOceanTop(space));
  }

  /** …of them, the ones this player can pay to build on (`Board.canAfford` — the check every land placement passes). */
  private affordableTops(player: IPlayer, canAffordOptions?: CanAffordOptions): ReadonlyArray<Space> {
    return this.getPlainOceanTops().filter((space) => this.canAfford(player, space, canAffordOptions));
  }

  /*
   * Returns spaces on the board with ocean tiles.
   *
   * The default condition is to return those oceans used to count toward the global parameter, so
   * upgraded oceans are included, but Wetlands is not. That's why the boolean values have different defaults.
   *
   * A plain ocean lying UNDER an ordinary city (TR44) is an ocean of its own
   * (`Board.isOceanSpace` reads the pieces): counted toward the parameter, and
   * listed among the PLAIN oceans a removal or a move may take.
   */
  public getOceanSpaces(include?: {upgradedOceans?: boolean, wetlands?: boolean}): ReadonlyArray<Space> {
    const spaces = this.spaces.filter((space) => {
      if (!Board.isOceanSpace(space)) {
        return false;
      }
      if (space.tile?.tileType === undefined) {
        return false;
      }

      const tileType = space.tile.tileType;
      if (OCEAN_UPGRADE_TILES.has(tileType)) {
        return include?.upgradedOceans ?? true;
      }
      if (tileType === TileType.WETLANDS) {
        return include?.wetlands ?? false;
      }
      return true;
    });
    return spaces;
  }

  public getAvailableSpacesForCity(player: IPlayer, canAffordOptions?: CanAffordOptions, spaces?: ReadonlyArray<Space>): ReadonlyArray<Space> {
    const spacesOnLand = spaces ?? this.getAvailableSpacesOnLand(player, canAffordOptions);
    // Gordon CEO can ignore placement restrictions for Cities+Greenery
    if (player.tableau.has(CardName.GORDON)) {
      return spacesOnLand;
    }
    // Kingdom of Tauraro can place cities next to cities, but also must place them
    // next to tiles they own or have an excavation marker, if possible.
    if (player.tableau.has(CardName.KINGDOM_OF_TAURARO)) {
      const spacesNextToMySpaces = spacesOnLand.filter(
        (space) => this.getAdjacentSpaces(space).some(
          (adj) => (adj.tile !== undefined && adj.player === player || adj.excavator?.id === player.id)));

      return (spacesNextToMySpaces.length > 0) ? spacesNextToMySpaces : spacesOnLand;
    }
    // A city cannot be adjacent to another city
    return spacesOnLand.filter(
      (space) => this.getAdjacentSpaces(space).some((adjacentSpace) => Board.isCitySpace(adjacentSpace)) === false,
    );
  }

  /**
   * Does this cell PAY the one energy production a city costs? Its print does — unless something covers it: a hazard's
   * cell gives no printed bonus (`Game.addTile`), and a city built on one for nothing paid no energy at all (#429).
   */
  private static paysEnergy(space: Space): boolean {
    return space.tile === undefined && space.bonus.includes(SpaceBonus.ENERGY_PRODUCTION);
  }

  /**
   * Returns true when the player can cover -1 energy production cost via
   * an available city space that carries an ENERGY_PRODUCTION bonus.
   */
  public static hasEnergyCoverage(player: IPlayer, spaces: ReadonlyArray<Space>): boolean {
    return player.production.energy >= 1 ||
      spaces.some((s) => MarsBoard.paysEnergy(s));
  }

  /**
   * When a player has 0 energy production (relying on a placement bonus to cover
   * the -1 cost), constrain city placement to only energy-production spaces.
   * Otherwise returns the full set unchanged.
   */
  public static filterForEnergy(player: IPlayer, spaces: ReadonlyArray<Space>): ReadonlyArray<Space> {
    if (player.production.energy > 0) {
      return spaces;
    }
    return spaces.filter((s) => MarsBoard.paysEnergy(s));
  }

  /**
   * The same plan with `steps` more of the play's own production price — what it takes once its tile is down
   * (`PlaceCityTile.productionPrice`), which no declared `behavior.production` says (`CanAffordOptions.productionOwed`).
   */
  public static owingProduction(steps: number, canAffordOptions?: CanAffordOptions): CanAffordOptions {
    return {...(canAffordOptions ?? {cost: 0}), productionOwed: (canAffordOptions?.productionOwed ?? 0) + steps};
  }

  public getSpacesAwayFromCities(player: IPlayer, canAffordOptions?: CanAffordOptions): ReadonlyArray<Space> {
    const spacesOnLand = this.getAvailableSpacesOnLand(player, canAffordOptions);

    return spacesOnLand.filter(
      (space) => this.getAdjacentSpaces(space).some((adjacentSpace) => Board.isCitySpace(adjacentSpace)) === false,
    );
  }

  public filterSpacesAroundRedCity(spaces: ReadonlyArray<Space>): ReadonlyArray<Space> {
    const redCity = this.getSpaceByTileCard(CardName.RED_CITY);
    if (redCity === undefined) {
      return spaces;
    }
    const adjacentSpaces = this.getAdjacentSpaces(redCity);
    return oneWayDifference(spaces, adjacentSpaces);
  }

  public getAvailableSpacesForGreenery(player: IPlayer, canAffordOptions?: CanAffordOptions): ReadonlyArray<Space> {
    let availableLandSpaces = this.getAvailableSpacesOnLand(player, canAffordOptions);
    // Gordon CEO can ignore placement restrictions for Cities+Greenery
    if (player.tableau.has(CardName.GORDON)) {
      return availableLandSpaces;
    }
    // Spaces next to Red City are always unavialable for Greeneries.
    availableLandSpaces = this.filterSpacesAroundRedCity(availableLandSpaces);

    // player can place a greenery in an available land space that is next
    // to a tile the player already owns.
    const spacesForGreenery = availableLandSpaces.filter((space) => {
      return this.getAdjacentSpaces(space).some((adj) => {
        return MarsBoard.hasRealTile(adj) && adj.player === player;
      });
    });

    // Spaces next to tiles you own
    if (spacesForGreenery.length > 0) {
      return spacesForGreenery;
    }
    // Place anywhere if no space owned
    return availableLandSpaces;
  }

  public getAvailableSpacesForOcean(player: IPlayer): ReadonlyArray<Space> {
    return this.getSpaces(SpaceType.OCEAN)
      .filter((space) => space.tile === undefined && (space.player === undefined || space.player === player));
  }

  /**
   * The cells of `spaces` an ocean for `payer` may take: those whose neighbours' charge (Ares) they can pay. `addOcean`
   * charges the seat the ocean is FOR, whoever chooses (Icy Impactors); offered all the same, a dear cell made the
   * engine throw at the pick («Placing here costs 2 M€»). An ocean never pays for a hazard beside it.
   */
  public payableOceans(payer: IPlayer, spaces: ReadonlyArray<Space>, canAffordOptions?: CanAffordOptions): ReadonlyArray<Space> {
    return AresHandler.placementCostsWaived(payer.game) ? spaces :
      spaces.filter((space) => this.canAfford(payer, space, canAffordOptions, false));
  }

  /**
   * THE SEA KEEPS ROOM FOR ITS OCEANS — true while every free ocean-reserved cell is owed to an ocean still to be
   * placed (free cells ≤ oceans left), so a tile that is NO ocean may not take one.
   *
   * The printed game never meets it: twelve cells, nine oceans, three cards that build on the sea (Mohole Area,
   * Mangrove, Protected Valley). This fork's MarsBot wins up to three polders from the sea too (PolderTECH Dutch —
   * which keeps this very law for itself: `MarsBotPolderTechDutch.drainableSpaces`), and a seat's Mohole Area then
   * took the ninth ocean's cell: `canAddOcean` said yes for the rest of the game with nowhere to put it — a paid
   * Lake Marineris was refused half-played («No available spaces»), and a table that ends when Mars is terraformed
   * could not end (the engine fuzz, FREEZE ZERO stage 5 — seed 50926).
   */
  public seaKeepsItsCells(player: IPlayer): boolean {
    const free = this.getSpaces(SpaceType.OCEAN).filter((space) => space.tile === undefined).length;
    const oceansLeft = Math.max(0, player.game.max.oceans - this.getOceanSpaces().length);
    return free > 0 && free <= oceansLeft;
  }

  /**
   * THE CELLS A TILE THAT IS NO OCEAN MAY TAKE for `type` — `getAvailableSpacesForType` under the sea's law above.
   * Asked by everything that judges or offers such a tile (`Executor.canExecute`, the two reason engines, the
   * greenery's and the special tile's prompts), so the card's gate, its named reason and its grid read ONE set.
   * (An OCEAN asks `getAvailableSpacesForType` / `getAvailableSpacesForOcean` — the cells are kept for it.)
   */
  public getAvailableSpacesForTile(player: IPlayer, type: PlacementType, canAffordOptions?: CanAffordOptions | undefined): ReadonlyArray<Space> {
    if (type === 'ocean' && this.seaKeepsItsCells(player)) {
      return [];
    }
    const spaces = this.getAvailableSpacesForType(player, type, canAffordOptions);
    // (The sea's cells are listed as an OCEAN's, which never pays for a hazard beside it — the tile asked about here does.)
    return type === 'ocean' ? spaces.filter((space) => this.canAfford(player, space, canAffordOptions)) : spaces;
  }

  /**
   * Pure, read-only: the M€ a player would gain from oceans ADJACENT to `space`
   * (NOT applied). The single source of truth for the ocean-adjacency rule —
   * called by BOTH the live grant path (`Game.grantPlacementBonuses`) and the
   * read-only `BoardInformationEngine` preview, so the two can never drift.
   *
   * `spaceIds` names the paying neighbours (board clockwise order). It costs
   * nothing here — the filter already computed them — and it is what lets the
   * grant path publish an honest per-ocean breakdown to the client
   * (`OceanAdjacencyBonusModel`) instead of a bare count, without anyone
   * re-implementing the adjacency rule.
   */
  public oceanAdjacencyBonus(player: IPlayer, space: Space): {oceans: number, megacredits: number, spaceIds: ReadonlyArray<SpaceId>} {
    const spaceIds = this.getAdjacentSpaces(space).filter(Board.isOceanSpace).map((s) => s.id);
    return {oceans: spaceIds.length, megacredits: spaceIds.length * player.oceanBonus, spaceIds};
  }

  /**
   * THE GREENERY TWIN of {@link oceanAdjacencyBonus} (Turmoil Redux, «Forestry
   * Support»): pure, read-only, what the GREENERIES adjacent to `space` would
   * pay at `rate` (NOT applied). The single source of truth for the greenery-
   * adjacency rule — called by the live passive, by its dossier twin and by the
   * specs, so a promise and a payout cannot drift.
   *
   * Two things are deliberately NOT the ocean's. The payers are found by the
   * canonical tile predicate (`Board.isGreenerySpace` — greenery + Wetlands),
   * never a re-implementation; and the rate is the LAW's (a greenery pays two
   * resources), not a player attribute, so it is handed in by the card that
   * prints it. ANY owner's greenery pays, exactly as any owner's ocean does.
   *
   * `spaceIds` names the paying neighbours (board clockwise order) — what lets
   * the grant path publish an honest per-greenery breakdown
   * ({@link GreeneryAdjacencyBonusModel}) instead of a bare count.
   */
  public greeneryAdjacencyBonus(
    space: Space,
    rate: {megacredits: number, plants: number},
  ): {greeneries: number, megacredits: number, plants: number, spaceIds: ReadonlyArray<SpaceId>} {
    const spaceIds = this.getAdjacentSpaces(space).filter(Board.isGreenerySpace).map((s) => s.id);
    return {
      greeneries: spaceIds.length,
      megacredits: spaceIds.length * rate.megacredits,
      plants: spaceIds.length * rate.plants,
      spaceIds,
    };
  }

  /**
   * Read-only cost descriptor for placing on `space`: the tile's OWN additional
   * costs (Ares hazard removal / `spaceCosts` overrides like Hellas ocean 6 M€ /
   * Vastitas temperature 3 M€ / Ares adjacency `cost`), whether the player can
   * afford it, and the honest M€ shortfall otherwise. Wraps the protected
   * `computeAdditionalCosts` + `canAfford` + private `placementMegacreditDeficit`
   * so `BoardInformationEngine` (a sibling module, not a subclass) can surface
   * placement cost without re-implementing the rule.
   *
   * `options.tileType` — the tile actually being placed. It resolves the two
   * Ares waivers `Game.addTile` applies at commit time (an OCEAN tile / Athena's
   * owner never pay the hazard-adjacency production penalty) through the SHARED
   * `AresHandler.subjectToHazardAdjacency` predicate, so the preview cannot
   * promise a cost the commit path waives. Omitted → the charged default.
   * The solar phase (WGT places for free) waives the Ares costs wholesale.
   *
   * `options.placesTile: false` — the pick puts down NO tile (a Mars Nomads camp
   * move, `placementEffect: 'bonus-only'`), so every cost `Game.addTile` charges
   * — hazard cleanup, adjacency M€ surcharges, the hazard-adjacency production
   * penalty — is simply never on the bill. What such a pick still pays is what
   * `grantSpaceBonuses` will defer: the map's own PAY-TO-USE bonus transactions
   * (Hellas ocean 6 M€, Vastitas temperature 3 M€ …), i.e. the `spaceCosts`
   * override — affordability then follows `canAffordPlacementBonuses`, the same
   * predicate the bonus-granting cards filter their destinations with.
   */
  public placementCostInfo(player: IPlayer, space: Space, options?: {
    canAffordOptions?: CanAffordOptions, tileType?: TileType, placesTile?: boolean,
  }): {
    megacredits: number, production: number, tr: SpaceCosts['tr'], affordable: boolean, deficit: number,
    hazardAdjacency?: SpaceCosts['hazardAdjacency'],
  } {
    const canAffordOptions = options?.canAffordOptions;
    const placesTile = options?.placesTile !== false;
    // No tile → the Ares placement costs never apply; the spaceCosts override
    // (the bonus's own price) survives via `computeAdditionalCosts(…, false)`.
    const aresCostsApply = placesTile &&
      player.game.gameOptions.aresExtension && !AresHandler.placementCostsWaived(player.game);
    const costs = this.computeAdditionalCosts(space, aresCostsApply, canAffordOptions?.bonusMultiplier, {
      subjectToHazardAdjacency: AresHandler.subjectToHazardAdjacency(player, options?.tileType),
      game: player.game,
      hazardsMadeSevere: canAffordOptions?.hazardsMadeSevere,
    });
    const affordable = placesTile ?
      this.canAfford(player, space, canAffordOptions) :
      MarsBoard.canAffordPlacementBonuses(player, space);
    const deficit = affordable ? 0 :
      this.placementMegacreditDeficit(player, space, placesTile ? 'cannot-afford' : 'cannot-afford-bonus', canAffordOptions);
    return {
      megacredits: costs.megacredits, production: costs.production, tr: costs.tr, affordable, deficit,
      hazardAdjacency: costs.hazardAdjacency,
    };
  }

  /**
   * Public wrapper over the private `deriveIllegalReason` for a SINGLE cell — so
   * the preview engine can explain ONE hovered illegal cell without re-walking
   * every space via `computeIllegalReasons`.
   */
  public illegalReasonFor(
    player: IPlayer,
    placementType: PlacementType | undefined,
    space: Space,
    canAffordOptions?: CanAffordOptions): PlacementIllegalReason {
    return this.deriveIllegalReason(player, placementType, space, canAffordOptions);
  }

  /**
   * Returns true when the player can afford the M€ (and Reds TR tax) that each of the
   * space's placement bonuses will charge.
   *
   * Used by cards that hand the player a non-tile-placement choice of space and then call
   * `grantSpaceBonuses` (Mars Nomads, Gagarin Mobile Base, Survey Mission). Without this
   * filter, picking e.g. the Hellas ocean space without 6 M€ leaves the player stuck on
   * the ocean-bonus prompt because `SelectPaymentDeferred` throws. See #7218.
   *
   * Tile placement itself goes through `Board.canAfford`/`spaceCosts` and is unaffected.
   */
  public static canAffordPlacementBonuses(player: IPlayer, space: Space): boolean {
    const game = player.game;
    if (space.bonus.includes(SpaceBonus.OCEAN) && game.canAddOcean()) {
      if (!player.canAfford({cost: constants.HELLAS_BONUS_OCEAN_COST, tr: {oceans: 1}})) {
        return false;
      }
    }
    if (space.bonus.includes(SpaceBonus.TEMPERATURE_4MC) && game.getTemperature() < game.max.temperature) {
      if (!player.canAfford({cost: constants.VASTITAS_BOREALIS_NOVA_BONUS_TEMPERATURE_COST, tr: {temperature: 1}})) {
        return false;
      }
    }
    if (space.bonus.includes(SpaceBonus.COLONY)) {
      if (!player.canAfford({cost: constants.TERRA_CIMMERIA_COLONY_COST})) {
        return false;
      }
    }
    return true;
  }

  private computeEdges(): ReadonlyArray<Space> {
    const boardSpaces = this.spaces.filter((s) => s.spaceType !== SpaceType.COLONY);
    if (boardSpaces.length === 0) {
      return [];
    }
    const maxY = Math.max(...boardSpaces.map((s) => s.y));
    const maxX = Math.max(...boardSpaces.map((s) => s.x));
    const halfY = maxY / 2;
    return boardSpaces.filter((space) => {
      // top and bottom rows
      if (space.y === 0 || space.y === maxY) {
        return true;
      }
      // right column
      if (space.x === maxX) {
        return true;
      }
      // top-left diagonal: y + x = halfY
      if (space.y + space.x === halfY) {
        return true;
      }
      // bottom-left diagonal: y - x = halfY
      if (space.y - space.x === halfY) {
        return true;
      }
      return false;
    });
  }

  public getEdges(): ReadonlyArray<Space> {
    return this.edges;
  }

  /**
   * Is this space on the board's EDGE? The membership twin of
   * {@link getEdges}, derived from the same `computeEdges` result — the list
   * and the predicate can never disagree.
   *
   * THE one source for every edge rule: the Edgedancer award («Suburban» on
   * the Utopia Planitia MarsBot reference card) counts these tiles, MarsBot's
   * Utopia placement tiebreaker treats them as carrying one EXTRA reward icon
   * (Adding Expansions p.10 step 4), and B11's Suburban helper is
   * hard-constrained to them.
   */
  public isEdge(space: Space): boolean {
    return this.edgeIds.has(space.id);
  }

  public getAvailableIsolatedSpaces(player: IPlayer, canAffordOptions?: CanAffordOptions): ReadonlyArray<Space> {
    return this.getAvailableSpacesOnLand(player, canAffordOptions)
      .filter((space: Space) => this.getAdjacentSpaces(space).every((adjacent) => adjacent.tile === undefined || Board.isCubeSpace(adjacent)));
  }

  public getAvailableVolcanicSpaces(player: IPlayer, canAffordOptions?: CanAffordOptions): ReadonlyArray<Space> {
    const spaces = this.getAvailableSpacesOnLand(player, canAffordOptions);
    if (this.volcanicSpaceIds.length > 0) {
      return spaces.filter((space) => space.volcanic === true);
    }
    return spaces;
  }

  /**
   * Almost the same as getAvailableSpacesOnLand, but doesn't apply to any player.
   */
  public getNonReservedLandSpaces(): ReadonlyArray<Space> {
    return this.spaces.filter((space) => this.isNonReservedLand(space));
  }

  /**
   * May a player's cube RESERVE this cell? — THE ONE PREDICATE of a marker (Land Claim's claim, Arcadian
   * Communities' community, the ring of cubes Ferrus Academy lays around its campus): land (a cove, a deflection
   * zone), not Noctis, no tile on it (a hazard does not count — Ares), no cube of anyone's. Never restated.
   */
  public isNonReservedLand(space: Space): boolean {
    if (space.id === this.noctisCitySpaceId) {
      return false;
    }
    return (space.spaceType === SpaceType.LAND || space.spaceType === SpaceType.COVE || space.spaceType === SpaceType.DEFLECTION_ZONE) &&
      (space.tile === undefined || AresHandler.hasHazardTile(space)) &&
      space.player === undefined;
  }

  /**
   * For each board space NOT in `legalSpaces`, derive a structured reason
   * it's not a valid placement target. Used by the client to render a
   * native-tooltip explanation + a `cursor: not-allowed` cue on illegal
   * cells during placement.
   *
   * Best-effort heuristic: the same filter logic that
   * `getAvailableSpacesForX()` runs is re-walked here, returning the
   * FIRST (most specific) failure reason per cell. Cells with no
   * derivable reason get `'unavailable'` as the generic fallback.
   *
   * Extensible: add new `PlacementIllegalReason` values + corresponding
   * checks below. Keep priority order most-specific-first so the
   * tooltip text always answers "WHY is this cell off-limits" cleanly.
   *
   * `placementType` is optional because some custom placement paths
   * (cards that pass `spaces` directly to `PlaceTile`) don't have a
   * single PlacementType — for those the type-specific branches just
   * fall through to the generic fallback.
   */
  public computeIllegalReasons(
    player: IPlayer,
    placementType: PlacementType | undefined,
    legalSpaces: ReadonlyArray<Space>,
    options?: {
      canAffordOptions?: CanAffordOptions,
      /**
       * Optional card-specific reasoner. Runs PER illegal cell BEFORE the
       * generic pipeline. Return a `PlacementIllegalReason` to use it; return
       * `undefined` to fall through to the generic derivation (occupied /
       * reserved-* / wrong-terrain / cannot-afford / etc.).
       *
       * Use this for filters the generic helper can't see (card-state-
       * dependent, like Gagarin's `visited` history or St Joseph's cathedral
       * set). Return undefined for cells where a more basic reason (like
       * `occupied`) should win — the generic pipeline will catch them.
       */
      customReasoner?: (space: Space) => PlacementIllegalReason | undefined,
    }): ReadonlyArray<PlacementIllegalSpace> {
    const legalIds = new Set(legalSpaces.map((s) => s.id));
    const out: Array<PlacementIllegalSpace> = [];
    for (const space of this.spaces) {
      if (legalIds.has(space.id)) {
        continue;
      }
      const custom = options?.customReasoner?.(space);
      const reason = custom ?? this.deriveIllegalReason(player, placementType, space, options?.canAffordOptions);
      const entry: PlacementIllegalSpace = {spaceId: space.id, reason};
      // Mirror the hand card's "Need X more M€": attach the exact M€ gap for
      // affordability blocks so the placement popover can show it.
      if (reason === 'cannot-afford' || reason === 'cannot-afford-bonus') {
        const deficit = this.placementMegacreditDeficit(player, space, reason, options?.canAffordOptions);
        if (deficit > 0) {
          entry.deficit = deficit;
          // …and NAME the M€ that is already spoken for, or the gap is arithmetic
          // the player cannot check against their own bank (see PlacementIllegalSpace).
          const committed = committedMegacredits(player, options?.canAffordOptions);
          if (committed > 0) {
            entry.committed = committed;
          }
        }
      }
      out.push(entry);
    }
    return out;
  }

  /**
   * M€-equivalent shortfall to place on `space` given an affordability block.
   * `cannot-afford` reflects the tile's own placement cost (Ares hazard
   * removal / adjacency); `cannot-afford-bonus` reflects the special-space
   * bonus costs (Hellas ocean, Vastitas temperature, Terra Cimmeria colony).
   * Read-only. Reds TR tax is intentionally omitted — the figure is an honest
   * lower bound on the M€ still needed. Returns 0 when the block isn't a pure
   * M€ gap (e.g. a production-cost block), so the popover keeps the generic
   * "can't afford" line in that case.
   *
   * `canAffordOptions` is honoured the way {@link canAfford} combines it: a
   * PAY-ON-COMMIT standard project reserves its own still-unspent price in
   * `reserveUnits`, and a STAGED card play (the cell is picked BEFORE the card
   * is paid) carries its unpaid price in `cost` — either way the gap reported
   * is the one the player actually faces («need 6 more M€») instead of 0,
   * because money already spoken for cannot also pay for the tile.
   */
  private placementMegacreditDeficit(
    player: IPlayer,
    space: Space,
    reason: PlacementIllegalReason,
    canAffordOptions?: CanAffordOptions): number {
    // Mirror `canAfford`'s combined plan — the caller's own still-unpaid price
    // (`canAffordOptions.cost`, a staged card play) PLUS the space's cost — with
    // the caller's payment substitutes riding along: the CARD half of that plan
    // is payable with its steel/seeds, so an M€-only gap would over-report it — and
    // the SPACE half is money's alone (`moneyOnly`): a gap steel seems to close is
    // a gap all the same.
    // The figure stays an honest lower bound (`tr: {}` — the Reds tax stays
    // omitted, see above; substitutes can only shrink the gap, never inflate it).
    const gap = (cost: number) => player.affordabilityDeficitFor(
      {...(canAffordOptions ?? {}), cost: cost + (canAffordOptions?.cost ?? 0),
        moneyOnly: cost + (canAffordOptions?.moneyOnly ?? 0), tr: {}});
    if (reason === 'cannot-afford') {
      const costs = this.computeAdditionalCosts(space, player.game.gameOptions.aresExtension, canAffordOptions?.bonusMultiplier, {
        game: player.game, hazardsMadeSevere: canAffordOptions?.hazardsMadeSevere,
      });
      let cost = costs.megacredits;
      if (space.undergroundResources === 'place6mc') {
        cost -= 6;
      }
      return gap(cost);
    }
    // cannot-afford-bonus — sum the M€ bonus costs this space would charge
    // (mirrors MarsBoard.canAffordPlacementBonuses).
    const game = player.game;
    let cost = 0;
    if (space.bonus.includes(SpaceBonus.OCEAN) && game.canAddOcean()) {
      cost += constants.HELLAS_BONUS_OCEAN_COST;
    }
    if (space.bonus.includes(SpaceBonus.TEMPERATURE_4MC) && game.getTemperature() < game.max.temperature) {
      cost += constants.VASTITAS_BOREALIS_NOVA_BONUS_TEMPERATURE_COST;
    }
    if (space.bonus.includes(SpaceBonus.COLONY)) {
      cost += constants.TERRA_CIMMERIA_COLONY_COST;
    }
    return gap(cost);
  }

  /** @returns the first applicable reason this cell is illegal. */
  private deriveIllegalReason(
    player: IPlayer,
    placementType: PlacementType | undefined,
    space: Space,
    canAffordOptions?: CanAffordOptions): PlacementIllegalReason {
    // Upgradeable-ocean placements (Ocean City / Ocean Farm / Ocean Sanctuary /
    // New Venice, and New Holland) go ON TOP of an already-placed ocean tile, so
    // a placed ocean tile is REQUIRED — it is NOT a blocker. Classify these BEFORE
    // the generic "has a tile → occupied" check, otherwise a perfectly valid base
    // ocean that's merely off-limits for ANOTHER reason (New Holland next to a
    // city) would wrongly read as "already occupied".
    // An OCEAN REMOVAL (Water Export) reads the same way: a plain ocean tile is
    // what the pick REQUIRES, and only an upgraded one is «occupied».
    // A CITY OVER AN OCEAN (TR44) reads the same way too: the plain ocean is
    // required, and a cell that already carries a cover — a composite, or a
    // city standing on its ocean — is occupied.
    if (placementType === 'upgradeable-ocean' || placementType === 'upgradeable-ocean-new-holland' ||
        placementType === 'ocean-removal' || placementType === 'city-over-ocean') {
      // No ocean tile to build on: an empty ocean reserve, or a land / colony cell.
      if (space.tile === undefined || !Board.isOceanSpace(space)) {
        return 'requires-ocean-tile';
      }
      // The cell already carries an upgraded / special ocean tile (Ocean City,
      // New Holland, Wetlands, …) — only a plain ocean tile can be upgraded. A
      // removal takes the plain ocean from UNDER a city too, so for it only a
      // cell with no plain ocean at all is occupied.
      if (placementType === 'ocean-removal' ? !Board.hasPlainOcean(space) : !Board.isPlainOceanTop(space)) {
        return 'occupied';
      }
      // New Holland additionally follows normal city placement restrictions:
      // it cannot be adjacent to a city.
      if (placementType === 'upgradeable-ocean-new-holland' &&
          this.getAdjacentSpaces(space).some((adj) => Board.isCitySpace(adj))) {
        return 'adjacent-to-city';
      }
      return 'unavailable';
    }
    // A CITY TIER (Skyscrapers) lands ON one of the player's own cities on
    // Mars — an occupied cell is the requirement, not the blocker, so the
    // ONE reason for every other cell is «not one of your cities on Mars»:
    // an empty cell, another player's city, a reserved off-Mars slot alike.
    if (placementType === 'city-tier') {
      return 'not-your-city';
    }
    // A CITY MOVE (TR14) reads as a land placement from here on: the generic
    // pipeline names the occupied / reserved / unaffordable cell, and the
    // move's own reason (a free cell that is no neighbour of the city) is the
    // prompt's custom reasoner — `boards/cityMove.ts`.
    // Already-placed tiles. A REAL tile (non-hazard) always blocks placement →
    // 'occupied'. An Ares hazard is the exception: a PROTECTED hazard blocks
    // ('protected-hazard'), but an UNPROTECTED hazard does NOT — a new tile can be
    // placed over it (paying the removal cost), exactly as `Board.hasRealTile` /
    // `getAvailableSpacesOnLand`'s `playableSpace` treat it. So an unprotected
    // hazard must fall THROUGH to the REAL reason it's not a legal target
    // (adjacency / affordability / terrain), NEVER short-circuit to 'occupied' —
    // otherwise a coverable hazard reads as "already has a tile", a lie (the whole
    // point of a hazard is that you CAN build on it to clear it). Keep this in
    // sync with `Board.getAvailableSpacesOnLand`.
    if (space.tile !== undefined) {
      if (Board.hasRealTile(space)) {
        return 'occupied';
      }
      if (space.tile.protectedHazard === true) {
        return 'protected-hazard';
      }
      // Unprotected hazard: coverable → fall through to the real reason.
    }
    if (space.id === player.game.nomadSpace) {
      return 'nomad-occupies';
    }
    if (space.id === this.noctisCitySpaceId) {
      return 'reserved-noctis';
    }
    if (space.spaceType === SpaceType.COLONY) {
      return 'reserved-colony';
    }
    if (space.player !== undefined && space.player !== player) {
      return 'owned-by-other';
    }

    // AN OCEAN MOVE (TR39) lands on EITHER family — an empty ocean reserve, or
    // land «not reserved at all» — so neither «ocean-only» nor «needs an ocean
    // space» is true of it. The move's own reason (a cell of the family that is
    // no neighbour of the ocean) is the prompt's custom reasoner
    // (`boards/oceanMove.ts`); what is left here is the land cell's price (an
    // ocean pays a hazard's cleanup, never a hazard-ADJACENCY penalty).
    if (placementType === 'ocean-move') {
      if (space.spaceType === SpaceType.OCEAN) {
        return 'unavailable';
      }
      if (space.spaceType !== SpaceType.LAND) {
        return 'wrong-terrain';
      }
      if (!this.canAfford(player, space, canAffordOptions, false)) {
        return 'cannot-afford';
      }
      return 'unavailable';
    }

    // Placement-type-specific terrain checks.
    if (placementType === 'ocean') {
      if (space.spaceType !== SpaceType.OCEAN) {
        // Placing an ocean on a non-ocean (land) cell.
        return 'needs-ocean-space';
      }
      // (A neighbour's charge — Ares; an ocean never pays for a hazard beside it.)
      if (!this.canAfford(player, space, canAffordOptions, false)) {
        return 'cannot-afford';
      }
      if (!MarsBoard.canAffordPlacementBonuses(player, space)) {
        return 'cannot-afford-bonus';
      }
      // Empty + ocean-type + correct owner + affordable cell and bonus → must be
      // excluded for a reason we can't easily classify (e.g. board
      // variant restriction).
      return 'unavailable';
    }

    if (placementType === 'volcanic' && this.volcanicSpaceIds.length > 0 && space.volcanic !== true) {
      return 'not-volcanic';
    }

    if (placementType === 'isolated' &&
        this.getAdjacentSpaces(space).some((adj) => adj.tile !== undefined)) {
      return 'not-isolated';
    }

    // Land-type checks (city / greenery / land / volcanic / isolated all
    // need a land-ish space). The common non-land cell is an ocean reserve —
    // call that out specifically; only truly exotic cells fall back to the
    // generic wrong-terrain.
    if (space.spaceType !== SpaceType.LAND &&
        space.spaceType !== SpaceType.COVE &&
        space.spaceType !== SpaceType.DEFLECTION_ZONE) {
      return space.spaceType === SpaceType.OCEAN ? 'ocean-only' : 'wrong-terrain';
    }

    // Affordability (Ares hazard removal cost, etc.).
    if (!this.canAfford(player, space, canAffordOptions)) {
      return 'cannot-afford';
    }

    if (placementType === 'city' || placementType === 'away-from-cities') {
      // A city can't sit next to a city; an 'away-from-cities' tile (Deimos Down)
      // likewise can't be adjacent to one.
      if (this.getAdjacentSpaces(space).some((adj) => Board.isCitySpace(adj))) {
        return 'adjacent-to-city';
      }
    }

    if (placementType === 'greenery') {
      const redCity = this.getSpaceByTileCard(CardName.RED_CITY);
      if (redCity !== undefined &&
          this.getAdjacentSpaces(space).some((adj) => adj.id === redCity.id)) {
        return 'adjacent-to-red-city';
      }
      // Greenery must be adjacent to a tile YOU own — but only if you
      // have at least one such adjacency option available across the
      // board. Otherwise greenery is allowed anywhere (server matches).
      const youOwnATile = this.spaces.some((s) => s.player === player && s.tile !== undefined);
      if (youOwnATile) {
        const adjacentToYours = this.getAdjacentSpaces(space)
          .some((adj) => MarsBoard.hasRealTile(adj) && adj.player === player);
        if (!adjacentToYours) {
          return 'not-adjacent-to-yours';
        }
      }
    }

    // Last specific check before the generic fallback: cells whose
    // placement bonuses (Hellas ocean cost, Vastitas temperature cost,
    // Terra Cimmeria colony cost, ± Reds TR tax) the player can't pay.
    // Used by the upstream affordability filter (#8179) on Mars Nomads /
    // Gagarin Mobile Base / Survey Mission / Jansson — when one of those
    // cards forwards its filtered space list through computeIllegalReasons,
    // this branch gives the player a precise tooltip on the dimmed cells.
    if (!MarsBoard.canAffordPlacementBonuses(player, space)) {
      return 'cannot-afford-bonus';
    }

    return 'unavailable';
  }

  /**
   * May `newTile` go on `space`, particularly when the cell already carries
   * a tile? An unprotected hazard is covered (removed) by anything; a PLAIN
   * ocean with nothing on it takes an Ares composite (one tile that counts as
   * both) — or, with `overOcean` (Turmoil Redux TR44 Aquatic Research
   * Station), an ORDINARY city that stands on it as a second piece
   * (`cellPieces.ts`). Nothing else covers anything.
   */
  public static canCover(space: Space, newTile: Tile, options?: {overOcean?: boolean}): boolean {
    if (space.tile === undefined) {
      return true;
    }

    // A hazard protected by the Desperate Measures action can't be covered.
    if (AresHandler.hasHazardTile(space) && space.tile.protectedHazard !== true) {
      return true;
    }
    if (Board.isPlainOceanTop(space)) {
      if (OCEAN_UPGRADE_TILES.has(newTile.tileType)) {
        return true;
      }
      if (options?.overOcean === true && newTile.tileType === TileType.CITY) {
        return true;
      }
    }
    return false;
  }
}
