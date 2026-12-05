import {Space} from './Space';
import {CanAffordOptions, IPlayer} from '../IPlayer';
import type {IGame} from '../IGame';
import {PlayerId, SpaceId} from '../../common/Types';
import {SpaceType} from '../../common/boards/SpaceType';
import {SpaceBonus} from '../../common/boards/SpaceBonus';
import {BASE_OCEAN_TILES, CITY_TILES, CUBE_TILES, GREENERY_TILES, HAZARD_TILES, isSpecialTile, TileType} from '../../common/TileType';
import {countsAsOcean, hasPlainOcean, isPlainOceanTop} from '../../common/boards/cellPieces';
import {SerializedBoard, SerializedSpace} from './SerializedBoard';
import {CardName} from '../../common/cards/CardName';
import {AresHandler} from '../ares/AresHandler';
import {Units} from '../../common/Units';
import {hazardSeverityWhenPlaced} from '../../common/AresTileType';
import {sumTRSources, TR_SOURCES, TRSource} from '../../common/cards/TRSource';
import {sum} from '../../common/utils/utils';
import {cityTiersOf, tiersOf} from './cityStack';

/**
 * The bonus costs to place a tile on a space. For instance, spending 6MC to place an ocean,
 * or spending production to cover an Ares hazard.
 */
export type SpaceCosts = {
  megacredits: number,
  production: number,
  tr: TRSource,
  /**
   * The adjacent hazards that produced `production`, counted by severity. Filled
   * in the SAME loop that charges the penalty, so the read-only preview can spell
   * out "3 adjacent hazards, −1 each" without re-deriving (and thus never
   * describe a breakdown the commit path doesn't charge). Absent when nothing
   * adjacent is hazardous or the placement is exempt.
   */
  hazardAdjacency?: {mild: number, severe: number},
};

/**
 * A representation of any hex board. This is normally Mars (Tharsis, Hellas, Elysium) but can also be The Moon.
 *
 * It also includes additional spaces, known as Colonies, that are not adjacent to other spaces.
 */
export abstract class Board {
  private maxX: number = 0;
  private maxY: number = 0;
  private map: Map<SpaceId, Space> = new Map();
  public readonly volcanicSpaceIds: ReadonlyArray<SpaceId>;
  public readonly bottomRow: number;
  public readonly equatorRow: number;
  /** Each space's coordinate label on the printed map (e.g. 'A9'). Off-board spaces have none. */
  public abstract readonly A9: Readonly<Partial<Record<SpaceId, string>>>;

  // stores adjacent spaces in clockwise order starting from the top left
  private readonly adjacentSpaces = new Map<SpaceId, ReadonlyArray<Space>>();

  public constructor(
    public readonly spaces: ReadonlyArray<Space>,
    public readonly noctisCitySpaceId?: SpaceId | undefined) {
    this.maxX = Math.max(...spaces.map((s) => s.x));
    this.maxY = Math.max(...spaces.map((s) => s.y));
    spaces.forEach((space) => {
      const adjacentSpaces = this.computeAdjacentSpaces(space);
      const filtered = adjacentSpaces.filter((space) => space !== undefined);
      this.adjacentSpaces.set(space.id, filtered);
      this.map.set(space.id, space);
    });

    this.volcanicSpaceIds = this.spaces.filter((space) => space.volcanic).map((space) => space.id);
    this.bottomRow = this.maxY;
    this.equatorRow = this.bottomRow / 2;
  }

  /* Returns the space given a Space ID. */
  public getSpaceOrThrow(id: SpaceId): Space {
    const space = this.map.get(id);
    if (space === undefined) {
      throw new Error(`Can't find space with id ${id}`);
    }
    return space;
  }

  protected computeAdjacentSpaces(space: Space): ReadonlyArray<Space | undefined> {
    // Expects an odd number of rows. If a funny shape appears, it can be addressed.
    const middleRow = this.maxY / 2;
    if (space.spaceType !== SpaceType.COLONY) {
      if (space.y < 0 || space.y > this.maxY) {
        throw new Error('Unexpected space y value: ' + space.y);
      }
      if (space.x < 0 || space.x > this.maxX) {
        throw new Error('Unexpected space x value: ' + space.x);
      }
      const leftSpace: Array<number> = [space.x - 1, space.y];
      const rightSpace: Array<number> = [space.x + 1, space.y];
      const topLeftSpace: Array<number> = [space.x, space.y - 1];
      const topRightSpace: Array<number> = [space.x, space.y - 1];
      const bottomLeftSpace: Array<number> = [space.x, space.y + 1];
      const bottomRightSpace: Array<number> = [space.x, space.y + 1];
      if (space.y < middleRow) {
        bottomLeftSpace[0]--;
        topRightSpace[0]++;
      } else if (space.y === middleRow) {
        bottomRightSpace[0]++;
        topRightSpace[0]++;
      } else {
        bottomRightSpace[0]++;
        topLeftSpace[0]--;
      }
      // Coordinates are in clockwise order. Order only ever matters during solo game set-up when
      // placing starting forests. Since that is the only case where ordering matters, it is
      // adopted here.
      const coords = [
        topLeftSpace,
        topRightSpace,
        rightSpace,
        bottomRightSpace,
        bottomLeftSpace,
        leftSpace,
      ];
      const spaces = coords.map(([x, y]) =>
        this.spaces.find((adj) =>
          adj.x === x && adj.y === y &&
          space !== adj && adj.spaceType !== SpaceType.COLONY,
        ));
      return spaces;
    }
    return [];
  }

  // Returns adjacent spaces in clockwise order starting from the top left.
  public getAdjacentSpaces(space: Space): ReadonlyArray<Space> {
    const spaces = this.adjacentSpaces.get(space.id);
    if (spaces === undefined) {
      throw new Error(`Unexpected space ID ${space.id}`);
    }
    return spaces;
  }

  /**
   * ON THE MARS GRID — the cell takes part in the board's hex adjacency graph.
   * The ONE reading of «on Mars» for anything that counts neighbours: every
   * off-board cell (`SpaceType.COLONY` — Ganymede, Phobos, the Venus slots,
   * a tile on a colony tile, Aurora Station's cell beside the Venus track)
   * has none, so a tile there scores no adjacency and answers no «on Mars,
   * beside …» rule. The read-only explainer gates its adjacency facts on it
   * and a card hook reads the same function (Turmoil Redux TR30 Red Museum).
   */
  public onMarsGrid(space: Space): boolean {
    return this.getAdjacentSpaces(space).length > 0;
  }

  //  Returns spaces in order from the top left.
  //
  //   0 1
  //  5 x 2
  //   4 3
  //
  // If there is no space in that spot, the index is undefined.
  // If the space is invalid or is a colony, this returns an unreliable value.
  public getAdjacentSpacesClockwise(space: Space): ReadonlyArray<Space | undefined> {
    return this.computeAdjacentSpaces(space);
  }

  public getSpaceByTileCard(cardName: CardName): Space | undefined {
    return this.spaces.find((space) => space.tile?.card === cardName);
  }

  public getSpaces(spaceType: SpaceType): ReadonlyArray<Space> {
    return this.spaces.filter((space) => space.spaceType === spaceType);
  }

  /**
   * Update `costs` with any costs for this `space`.
   *
   * `game` — the table the cost is asked against, when the caller has it: a printed bonus that CANNOT happen now
   * (Vastitas Borealis' temperature step with the scale full, Hellas' ocean with all nine down) charges nothing —
   * `Game.grantSpaceBonus` skips it — so it may not make the cell unaffordable either. Without a game the cost is
   * the printed one (the conservative reading).
   *
   * @returns `true` when costs has changed, `false` when it has not.
   */
  protected spaceCosts(_space: Space, _game?: IGame): SpaceCosts {
    return {megacredits: 0, production: 0, tr: {}};
  }

  /**
   * `options.subjectToHazardAdjacency` — whether the hazard-ADJACENCY production
   * penalty applies (an OCEAN tile and Athena's owner are exempt; see
   * `AresHandler.subjectToHazardAdjacency`, the shared predicate). DEFAULTS to
   * `true`, the charged case: a caller that doesn't know which tile is being
   * placed must not under-report the cost.
   */
  protected computeAdditionalCosts(
    space: Space,
    aresExtension: boolean,
    multiplier: number | undefined,
    options?: {subjectToHazardAdjacency?: boolean, game?: IGame, hazardsMadeSevere?: ReadonlyArray<TileType>}): SpaceCosts {
    const costs: SpaceCosts = this.spaceCosts(space, options?.game);
    // The severity a hazard will have when the tile lands — the play's own raise included (#267).
    const severityOf = (tileType: TileType | undefined) => hazardSeverityWhenPlaced(tileType, options?.hazardsMadeSevere);
    if (multiplier !== undefined) {
      costs.megacredits *= multiplier;
      for (const key of TR_SOURCES) {
        const val = costs.tr[key];
        if (val !== undefined) {
          costs.tr[key] = val * multiplier;
        }
      }
    }

    if (aresExtension === false) {
      return costs;
    }

    switch (severityOf(space.tile?.tileType)) {
    case 'mild':
      costs.megacredits += 8;
      costs.tr.tr = (costs.tr.tr ?? 0) + 1;
      break;
    case 'severe':
      costs.megacredits += 16;
      costs.tr.tr = (costs.tr.tr ?? 0) + 2;
      break;
    }

    const subjectToHazardAdjacency = options?.subjectToHazardAdjacency ?? true;
    let mildHazards = 0;
    let severeHazards = 0;
    for (const adjacentSpace of this.getAdjacentSpaces(space)) {
      if (subjectToHazardAdjacency) {
        switch (severityOf(adjacentSpace.tile?.tileType)) {
        case 'mild':
          costs.production += 1;
          mildHazards++;
          break;
        case 'severe':
          costs.production += 2;
          severeHazards++;
          break;
        }
      }
      if (adjacentSpace.adjacency !== undefined) {
        const adjacency = adjacentSpace.adjacency;
        costs.megacredits += adjacency.cost ?? 0;
        // TODO(kberg): offset costs with heat and MC bonuses.
        // for (const bonus of adjacency.bonus) {
        //   case (bonus) {
        //     switch SpaceBonus.MEGACREDITS:
        //       costs.stock.megacredits--;
        //     switch SpaceBonus.MEGACREDITS:
        //       costs.stock.megacredits--;
        //   }
        // }
      }
    }
    if (mildHazards + severeHazards > 0) {
      costs.hazardAdjacency = {mild: mildHazards, severe: severeHazards};
    }
    return costs;
  }

  /**
   * Whether `player` can pay the additional costs of placing a tile on `space`.
   *
   * `subjectToHazardAdjacency` is false for OCEAN tiles, which never pay the Ares
   * hazard-adjacency production cost; Athena's owner never pays it either — the
   * ONE predicate `AresHandler.subjectToHazardAdjacency` decides, exactly as the
   * commit path (`Game.addTile`) charges, so a cell is never hidden for a cost
   * the placement would not take (upstream 2815fd6882 / 02c902577a).
   */
  public canAfford(player: IPlayer, space: Space, canAffordOptions?: CanAffordOptions, subjectToHazardAdjacency: boolean = true) {
    const additionalCosts = this.computeAdditionalCosts(space, player.game.gameOptions.aresExtension, canAffordOptions?.bonusMultiplier, {
      subjectToHazardAdjacency: subjectToHazardAdjacency && AresHandler.subjectToHazardAdjacency(player, undefined),
      game: player.game,
      hazardsMadeSevere: canAffordOptions?.hazardsMadeSevere,
    });
    if (additionalCosts.megacredits > 0) {
      const plan: CanAffordOptions = canAffordOptions !== undefined ? {...canAffordOptions} : {cost: 0, tr: {}};
      plan.cost += additionalCosts.megacredits;
      // The cell is paid for apart from the card, with money alone: the card's steel never reaches it.
      plan.moneyOnly = (plan.moneyOnly ?? 0) + additionalCosts.megacredits;
      // SUM, never replace: the caller's TR (the card / standard project about to
      // terraform) and the space's TR (clearing its hazard) are both owed, and the
      // Reds tax is charged on the total. Dropping the caller's half approves a
      // placement whose deferred Reds payment then has nothing left to take.
      plan.tr = sumTRSources(canAffordOptions?.tr, additionalCosts.tr);

      if (space.undergroundResources === 'place6mc') {
        plan.cost -= 6;
        plan.moneyOnly = Math.max(0, plan.moneyOnly - 6);
      }

      const afford = player.canAfford(plan);
      if (afford === false) {
        return false;
      }
    }
    if (additionalCosts.production > 0) {
      // MarsBot has no production — its hazard-adjacency cost is the random
      // tag-track regression house rule (AutomaAres), never a production
      // payment, so the affordability math must not hide spaces from it.
      if (player.isMarsBot) {
        return true;
      }
      // +5 because megacredits goes to -5.
      // `>=`, matching `AresHandler.assertCanPay` — the check that actually
      // CHARGES this. Demanding one unit more hid a cell the rule allows (shed
      // EXACTLY everything you have), and an option removed with no way to ask
      // why is worse than one shown and refused with a reason.
      // …and what its earlier placements of this chain already owe is spoken for.
      const availableProduction = sum(Units.values(player.production)) + 5 - AresHandler.owedProduction(player);
      return availableProduction >= additionalCosts.production;
    }
    return true;
  }

  /** `subjectToHazardAdjacency` — false when the tile to place is an OCEAN (see `canAfford`). */
  public getAvailableSpacesOnLand(player: IPlayer, canAffordOptions?: CanAffordOptions, subjectToHazardAdjacency: boolean = true): ReadonlyArray<Space> {
    // Does this also apply to cove spaces?
    const landSpaces = this.getSpaces(SpaceType.LAND).filter((space) => {
      // A space is available if it doesn't have a player marker on it, or it belongs to |player|
      if (space.player !== undefined && space.player !== player) {
        return false;
      }

      if (space.id === this.noctisCitySpaceId) {
        return false;
      }

      const playableSpace = space.tile === undefined || (AresHandler.hasHazardTile(space) && space.tile?.protectedHazard !== true);

      if (!playableSpace) {
        return false;
      }

      if (space.id === player.game.nomadSpace) {
        return false;
      }

      return this.canAfford(player, space, canAffordOptions, subjectToHazardAdjacency);
    });
    return landSpaces;
  }

  // |distance| represents the number of eligible spaces from the top left (or bottom right)
  // to count. So distance 0 means the first available space.
  // |direction| describes whether counting starts from the top left or bottom right.
  // |predicate| allows callers to provide additional filtering of eligible spaces.
  public getNthAvailableLandSpace(
    distance: number,
    direction: 'top' | 'bottom',
    predicate: (value: Space) => boolean = (_x) => true): Space {
    const spaces = this.availableLandSpaces(predicate);
    if (spaces.length === 0) {
      throw new Error('no spaces available');
    }
    let idx = (direction === 'top') ? distance : (spaces.length - (distance + 1));
    while (idx < 0) {
      idx += spaces.length;
    }
    while (idx >= spaces.length) {
      idx -= spaces.length;
    }
    return spaces[idx];
  }

  /** The free land cells a random placement counts over (`getNthAvailableLandSpace`) — read-only, in the board's order. */
  public availableLandSpaces(predicate: (value: Space) => boolean = (_x) => true): ReadonlyArray<Space> {
    return this.spaces.filter((space) => {
      return this.canPlaceTile(space) && space.player === undefined;
    }).filter(predicate);
  }

  public canPlaceTile(space: Space): boolean {
    return space.tile === undefined && space.spaceType === SpaceType.LAND && space.id !== this.noctisCitySpaceId;
  }

  public static isCitySpace(space: Space): boolean {
    return space.tile !== undefined && CITY_TILES.has(space.tile.tileType);
  }

  /**
   * HOW MANY TILES stand on the cell — the city STACK's height (Skyscrapers:
   * a tier built onto one's own city), 1 for any other tile, 0 for an empty
   * cell (`cityStack.ts` — the one reader of `Space.stackHeight`): a quantity
   * of tiles / cities sums this; a predicate about the cell never asks it.
   */
  public static tiersOf(space: Space): number {
    return tiersOf(space);
  }

  /** HOW MANY CITIES stand on the cell: the stack's height for a city, 0 for anything else. */
  public static cityTiersOf(space: Space): number {
    return cityTiersOf(space);
  }

  /**
   * Does the cell COUNT AS an ocean — an ocean tile or any derivative on top
   * (Ocean City, Wetlands), or a plain ocean lying UNDER an ordinary city
   * (Turmoil Redux TR44 Aquatic Research Station — two tiles on one cell).
   * The ONE reading (`common/boards/cellPieces.ts`): the nine-ocean count,
   * the adjacency M€, the Capital's VP, every «next to an ocean» rule and the
   * client's picture of the cell all stand on it.
   */
  public static isOceanSpace(space: Space): boolean {
    return countsAsOcean(space);
  }

  /** Is a PLAIN ocean on the cell at all — on top, or under an ordinary city? (the move's and the removal's source test) */
  public static hasPlainOcean(space: Space): boolean {
    return hasPlainOcean(space);
  }

  /** Is the TOP of the cell a plain ocean with nothing on it? (what an ocean cover may be placed ON) */
  public static isPlainOceanTop(space: Space): boolean {
    return isPlainOceanTop(space);
  }

  /**
   *  Returns true when the space is an ocean tile that is not used to cover another ocean.
   *
   * Used for benefits associated with "when a player places an ocean tile"
   */
  public static isUncoveredOceanSpace(space: Space): boolean {
    return space.tile !== undefined && BASE_OCEAN_TILES.has(space.tile.tileType);
  }

  public static isGreenerySpace(space: Space): boolean {
    return space.tile !== undefined && GREENERY_TILES.has(space.tile.tileType);
  }

  /**
   * ELYSIUM'S SOUTHERN REGION — «the bottom four rows» (rows 5–8 of the nine).
   *
   * THE one predicate: the Desert Settler award counts tiles here, the MarsBot
   * Elysium placement tiebreaker prefers spaces here (Adding Expansions p.10
   * step 5) and the B10 Corporate Competition Desert Settler helper is HARD
   * CONSTRAINED to it. Three readings of one printed region can never disagree
   * if there is only one of them.
   */
  public static isSouthernRegion(space: Space): boolean {
    return space.y >= 5 && space.y <= 8;
  }

  /**
   * HELLAS' POLAR REGION — «the bottom two rows» (rows 7–8). Read by the Polar
   * Explorer milestone and by the Hellas placement tiebreaker (Adding
   * Expansions p.10 step 2); the southern twin above.
   */
  public static isPolarRegion(space: Space): boolean {
    return space.y >= 7 && space.y <= 8;
  }

  /**
   * AMAZONIS PLANITIA'S EQUATORIAL REGION — «the middle 3 equatorial rows»
   * (rows 3–5 of the nine). Read by the Tropicalist milestone and by the
   * fan-made Amazonis MarsBot placement tiebreaker (the Hellas Polar step's
   * shape, docs/AUTOMA_DATA_AUDIT.md §18.4); the southern / polar twins above.
   */
  public static isEquatorialRegion(space: Space): boolean {
    return space.y >= 3 && space.y <= 5;
  }

  /*
   * THE BOARD'S OWN REGIONS (upstream b79b41c674) — the three statics above read the NINE-row maps' rows; these read
   * this board's geometry (`bottomRow` / `equatorRow`), so they hold on the eleven-row Amazonis Planitia too. The
   * milestones / awards score through these; MarsBot's map profiles keep the statics (every MarsBot map has nine rows
   * — tests/boards/boardRegions.spec.ts pins that both readings agree there).
   */
  /** South of the equator — the rows below the middle row (Desert Settler). */
  public isSouthern(space: Space): boolean {
    return space.y > this.equatorRow;
  }

  /** The bottom two rows (Polar Explorer). */
  public isPolar(space: Space): boolean {
    return space.y >= this.bottomRow - 1;
  }

  /** The middle three rows (Tropicalist). */
  public isEquatorial(space: Space): boolean {
    return space.y >= this.equatorRow - 1 && space.y <= this.equatorRow + 1;
  }

  /**
   * An EMPTY AREA of the map — a cell a tile could still come to: on Mars (not
   * a colony slot), not the restricted centre, nothing real standing on it.
   * THE one predicate of «empty spaces adjacent to your tiles»: Red Tourism
   * Wave's count, the Tourist award and the Amazonis MarsBot tiebreaker read it.
   */
  public static isEmptyArea(space: Space): boolean {
    return space.spaceType !== SpaceType.COLONY && space.spaceType !== SpaceType.RESTRICTED && !Board.hasRealTile(space);
  }

  /**
   * Returns true when the space holds a neutral player cube (e.g. Martian Nature Wonders.)
   *
   * Cubes are stored in `space.tile` so they render, but they are not tiles.
   */
  public static isCubeSpace(space: Space): boolean {
    return space.tile !== undefined && CUBE_TILES.has(space.tile.tileType);
  }

  public static ownedBy(player: IPlayer): (space: Space) => boolean {
    return (space: Space) => space.player?.id === player.id || space.coOwner?.id === player.id;
  }

  public static spaceOwnedBy(space: Space, player: IPlayer): boolean {
    return Board.ownedBy(player)(space);
  }

  public getHazards(): ReadonlyArray<Space> {
    return this.spaces.filter(AresHandler.hasHazardTile);
  }

  public getUnprotectedHazards(): ReadonlyArray<Space> {
    return this.getHazards().filter((space) => space.tile?.protectedHazard !== true);
  }

  /** Hazard tiles don't really count as tiles. */
  public static hasRealTile(space: Space) {
    return space.tile !== undefined && HAZARD_TILES.has(space.tile.tileType) === false;
  }

  public serialize(): SerializedBoard {
    return {
      spaces: this.spaces.map((space) => {
        const serialized: SerializedSpace = {
          id: space.id,
          spaceType: space.spaceType,
          tile: space.tile,
          player: space.player?.id,
          bonus: space.bonus,
          adjacency: space.adjacency,
          x: space.x,
          y: space.y,
        };
        if (space.undergroundResources !== undefined) {
          serialized.undergroundResources = space.undergroundResources;
        }
        if (space.excavator !== undefined) {
          serialized.excavator = space.excavator.id;
        }
        if (space.coOwner !== undefined) {
          serialized.coOwner = space.coOwner.id;
        }
        if (space.volcanic) {
          serialized.volcanic = true;
        }
        // The stack is written only where one stands (2 up): a save from
        // before the field and a cell with one tile look exactly alike.
        if (space.stackHeight !== undefined && space.stackHeight > 1) {
          serialized.stackHeight = space.stackHeight;
        }
        return serialized;
      }),
    };
  }

  private static findPlayer(players: ReadonlyArray<IPlayer>, playerId: PlayerId | undefined) {
    return players.find((p) => p.id === playerId);
  }

  public static deserializeSpace(serialized: SerializedSpace, players: ReadonlyArray<IPlayer>): Space {
    const player = this.findPlayer(players, serialized.player);
    const excavator = this.findPlayer(players, serialized.excavator);
    const coOwner = this.findPlayer(players, serialized.coOwner);
    const space: Space = {
      id: serialized.id,
      spaceType: serialized.spaceType,
      // TODO(kberg): Remove after 2026-12-01
      // _TEMPERATURE_3MC was merged into TEMPERATURE_4MC.
      bonus: serialized.bonus.map((b) => b === SpaceBonus._TEMPERATURE_3MC ? SpaceBonus.TEMPERATURE_4MC : b),
      x: serialized.x,
      y: serialized.y,
    };

    if (serialized.tile !== undefined) {
      space.tile = serialized.tile;
    }
    if (player !== undefined) {
      space.player = player;
    }
    if (serialized.adjacency !== undefined) {
      space.adjacency = serialized.adjacency;
    }
    if (serialized.undergroundResources !== undefined) {
      space.undergroundResources = serialized.undergroundResources;
    }
    if (excavator !== undefined) {
      space.excavator = excavator;
    }
    if (coOwner !== undefined) {
      space.coOwner = coOwner;
    }
    if (serialized.volcanic !== undefined) {
      space.volcanic = serialized.volcanic;
    }
    // An old save without the field reads as height 1 (the field stays absent);
    // a stack survives only on a cell that still carries its tile.
    if (serialized.stackHeight !== undefined && serialized.stackHeight > 1 && space.tile !== undefined) {
      space.stackHeight = serialized.stackHeight;
    }
    return space;
  }

  public static deserialize(board: SerializedBoard, players: ReadonlyArray<IPlayer>): {spaces: Array<Space>} {
    const spaces = board.spaces.map((space) => Board.deserializeSpace(space, players));
    return {spaces};
  }
}

// The classifier itself moved to `common/TileType` (the client needs it too);
// re-exported here so every existing `from '../boards/Board'` importer is unchanged.
export {isSpecialTile};

export function isSpecialTileSpace(space: Space): boolean {
  return isSpecialTile(space.tile?.tileType);
}
