import {Space} from '../boards/Space';
import {IGame} from '../IGame';
import {LogHelper} from '../LogHelper';
import {Phase} from '../../common/Phase';
import {IPlayer} from '../IPlayer';
import {TileType} from '../../common/TileType';
import {AresData, HazardConstraint} from '../../common/ares/AresData';
import {UnderworldExpansion} from '../underworld/UnderworldExpansion';
import {crossesTrackBonus} from '../../common/boards/GlobalParameterTracks';
import {divertsTerraforming} from '../parliament/divertedTerraformingGate';

/**
 * Support for placing and upgrading hazard tiles.
 */
export class AresHazards {
  public static putHazardAt(game: IGame, space: Space, tileType: TileType) {
    space.tile = {tileType: tileType, protectedHazard: false};
    UnderworldExpansion.onTilePlaced(game, space);
  }

  /**
   * The free land a random hazard may land on. READ-ONLY, and the ONE filter: the placement counts over it, and the
   * ocean's preview promises no more tiles than it has cells.
   */
  public static spacesForRandomHazard(game: IGame): ReadonlyArray<Space> {
    return game.board.availableLandSpaces((space) => this.mayTakeRandomHazard(game, space));
  }

  private static mayTakeRandomHazard(game: IGame, space: Space): boolean {
    return game.nomadSpace !== space.id;
  }

  /**
   * A hazard on a random free land cell. WITH NO FREE LAND IT IS NOT PLACED (`undefined`), and no card is drawn for it.
   * This runs inside somebody's placement (an ocean past the threshold), where a throw left the tile down and the rest
   * of their move undone, and the next ocean threw again (the engine fuzz, seed 1400020255; #250, #251).
   * The caller says what was not placed.
   */
  public static randomlyPlaceHazard(game: IGame, tileType: TileType, direction: 'top' | 'bottom', cardCount: 1 | 2 = 1): Space | undefined {
    if (this.spacesForRandomHazard(game).length === 0) {
      return undefined;
    }
    const cost = game.discardForCost(cardCount, tileType);
    const distance = Math.max(cost - 1, 0); // Some cards cost zero.
    const space = game.board.getNthAvailableLandSpace(
      distance, direction,
      (space) => this.mayTakeRandomHazard(game, space));

    this.putHazardAt(game, space, tileType);
    return space;
  }

  // Upgrade every mild hazard of a type to its severe form; returns how many were
  // upgraded. The log is emitted by the caller (inside the planetary-event scope)
  // ONLY when something actually changed — so a consumed-but-empty threshold makes
  // no journal noise.
  public static makeSevere(game: IGame, from: TileType, to: TileType): number {
    let count = 0;
    this.spacesToMakeSevere(game, from)
      .forEach((s) => {
        if (s.tile !== undefined) {
          s.tile.tileType = to;
          count++;
        }
      });
    return count;
  }

  /**
   * The tiles {@link makeSevere} would upgrade. Split out READ-ONLY so the
   * placement preview can say "3 dust storms would become severe" through the
   * very filter that upgrades them, instead of re-deriving it.
   */
  public static spacesToMakeSevere(game: IGame, from: TileType): ReadonlyArray<Space> {
    return game.board.spaces.filter((s) => s.tile?.tileType === from);
  }

  /**
   * THE HAZARDS A PLAY'S OWN RAISE MAKES SEVERE before its tile is placed — READ-ONLY (#267, #268). A card that
   * declares `global` raises the scales at once and places its tile after (`Executor.execute`); when the raise crosses
   * the severe-erosion temperature or the severe-dust-storm oxygen, every mild hazard of that kind is severe by the
   * time the tile's cell is paid for: twice the cover, twice a neighbour's production, twice the rating cleared. The
   * play's gate, its reason and its preview price the cell at that severity (`CanAffordOptions.hazardsMadeSevere`),
   * or the play passes its gate, raises the scale, and its tile finds no cell the seat can pay for (Lava Flows on an
   * Ares board: «No available spaces» after the temperature had moved — the engine fuzz, seed 2079010672).
   *
   * The raise is walked as `Game.increaseTemperature` / `increaseOxygenLevel` walk it: the temperature first, then the
   * oxygen with the map's oxygen step that raises the temperature too, each stopped at its top; only a raise that
   * moves a scale tests its threshold, and a raise a standing law replaces moves nothing (`divertsTerraforming`). The
   * trip is the live rule's own (`wouldFire`), and the list names the tile types `makeSevere` upgrades.
   */
  public static madeSevereBy(player: IPlayer, raise: {temperature?: number, oxygen?: number} | undefined): ReadonlyArray<TileType> {
    const game = player.game;
    const hazardData = game.gameOptions.aresExtension === true ? game.aresData?.hazardData : undefined;
    if (hazardData === undefined || raise === undefined || divertsTerraforming(player)) {
      return [];
    }
    let temperature = game.getTemperature();
    let temperatureMoved = false;
    const raiseTemperature = (steps: number): void => {
      if (steps > 0 && temperature < game.max.temperature) {
        temperature = Math.min(game.max.temperature, temperature + steps * 2);
        temperatureMoved = true;
      }
    };
    raiseTemperature(raise.temperature ?? 0);
    let oxygen = game.getOxygenLevel();
    let oxygenMoved = false;
    if ((raise.oxygen ?? 0) > 0 && oxygen < game.max.oxygen) {
      const from = oxygen;
      oxygen = Math.min(game.max.oxygen, oxygen + (raise.oxygen ?? 0));
      oxygenMoved = true;
      if (crossesTrackBonus(game.globalParameterTracks, 'oxygen', 'temperature', from, oxygen)) {
        raiseTemperature(1);
      }
    }
    return [
      ...(temperatureMoved && this.wouldFire(hazardData.severeErosionTemperature, temperature) ? [TileType.EROSION_MILD] : []),
      ...(oxygenMoved && this.wouldFire(hazardData.severeDustStormOxygen, oxygen) ? [TileType.DUST_STORM_MILD] : []),
    ];
  }

  /**
   * The hazards the ocean-count "dust storms recede" event clears. A PROTECTED
   * hazard survives it — the same exception {@link testToRemoveDustStorms}
   * applies, kept in ONE predicate so the preview's count matches the commit's.
   */
  public static spacesToClearDustStorms(game: IGame): ReadonlyArray<Space> {
    return game.board.spaces.filter((s) => {
      const tileType = s.tile?.tileType;
      return (tileType === TileType.DUST_STORM_MILD || tileType === TileType.DUST_STORM_SEVERE) &&
        s.tile?.protectedHazard !== true;
    });
  }

  /**
   * The read-only half of {@link testConstraint}: would `testValue` trip this
   * threshold? `testConstraint` routes through it, so the placement preview can
   * promise a planetary event on the EXACT condition that fires it and the two
   * can never drift.
   */
  public static wouldFire(constraint: HazardConstraint, testValue: number): boolean {
    return constraint.available === true && testValue >= constraint.threshold;
  }

  /**
   * Whether the ocean-count threshold may drop new erosions at all — the extra
   * gate {@link testToPlaceErosionTiles} checks before its constraint. HOW MANY
   * it drops is the free land's word ({@link spacesForRandomHazard}).
   */
  public static erosionPlacementEnabled(game: IGame): boolean {
    return game.gameOptions.aresHazards !== false;
  }

  // Wrap an Ares PLANETARY EVENT in its own journal root scope so it groups under
  // a single "Planetary event" entry (correlationId + category) and surfaces as a
  // premium notification — never an attribution-less bare log.
  private static planetaryEvent(player: IPlayer, fn: () => void): void {
    player.game.events.beginAction(player, {kind: 'system'}, {category: 'planetary-event'});
    try {
      fn();
    } finally {
      player.game.events.endScope();
    }
  }

  public static onTemperatureChange(game: IGame, aresData: AresData, player: IPlayer) {
    // This will have no effect if the erosions don't exist, but that's OK --
    // the check for placing erosions will take this into account.
    this.testConstraint(
      aresData.hazardData.severeErosionTemperature,
      game.getTemperature(),
      player,
      () => {
        const count = this.makeSevere(game, TileType.EROSION_MILD, TileType.EROSION_SEVERE);
        if (count > 0) {
          this.planetaryEvent(player, () => {
            game.log('Planetary event: erosions intensify into severe hazards. Affected: ${0}', (b) => b.number(count));
          });
        }
      },
    );
  }

  public static onOceanPlaced(aresData: AresData, player: IPlayer) {
    this.testToPlaceErosionTiles(aresData, player);
    this.testToRemoveDustStorms(aresData, player);
  }

  public static onOxygenChange(game: IGame, aresData: AresData, player: IPlayer) {
    this.testConstraint(aresData.hazardData.severeDustStormOxygen, game.getOxygenLevel(), player, () => {
      const count = this.makeSevere(game, TileType.DUST_STORM_MILD, TileType.DUST_STORM_SEVERE);
      if (count > 0) {
        this.planetaryEvent(player, () => {
          game.log('Planetary event: dust storms intensify into severe hazards. Affected: ${0}', (b) => b.number(count));
        });
      }
    });
  }

  private static testToPlaceErosionTiles(aresData: AresData, player: IPlayer) {
    if (!this.erosionPlacementEnabled(player.game)) {
      return;
    }

    this.testConstraint(
      aresData.hazardData.erosionOceanCount,
      player.game.board.getOceanSpaces().length,
      player,
      () => {
        this.planetaryEvent(player, () => {
          // (No silent loss: an erosion that has nowhere to stand is said, and the event is spent as ever.)
          if (this.spacesForRandomHazard(player.game).length === 0) {
            player.game.log('Planetary event: erosions would appear, but the map has no free land.');
            return;
          }
          player.game.log('Planetary event: erosions appear on the surface.');
          let type = TileType.EROSION_MILD;
          if (aresData.hazardData.severeErosionTemperature.available !== true) {
            type = TileType.EROSION_SEVERE;
          }

          const space1 = this.randomlyPlaceHazard(player.game, type, 'top');
          const space2 = this.randomlyPlaceHazard(player.game, type, 'bottom');
          [space1, space2].forEach((space) => {
            if (space !== undefined) {
              LogHelper.logTilePlacement(player, space, type);
            }
          });
          if (space2 === undefined) {
            player.game.log('No free land is left for the second erosion tile.');
          }
        });
      },
    );
  }

  private static testToRemoveDustStorms(aresData: AresData, player: IPlayer) {
    this.testConstraint(
      aresData.hazardData.removeDustStormsOceanCount,
      player.game.board.getOceanSpaces().length,
      player,
      () => {
        this.planetaryEvent(player, () => {
          this.spacesToClearDustStorms(player.game).forEach((space) => {
            space.tile = undefined;
          });
          player.game.log('Planetary event: dust storms recede across the surface.');

          if (player.game.phase !== Phase.SOLAR) {
            // Attribute to the hazard-clearing VP segment, NOT whatever card/scope
            // happened to be active when the ocean crossed the threshold.
            player.increaseTerraformRating(1, {trAttribution: {sourceType: 'ares-hazard', sourceName: 'Hazard cleanup'}});
            player.game.log('${0}\'s TR increases 1 step for eliminating dust storms.', (b) => b.player(player));
          }
        });
      },
    );
  }

  private static testConstraint(constraint: HazardConstraint, testValue: number, player: IPlayer, cb: () => void) {
    if (this.wouldFire(constraint, testValue)) {
      cb();
      constraint.available = false;
      // Record WHO crossed the threshold (the player whose action raised the
      // parameter), so a reward-bearing planetary event can be painted in their
      // colour on the scale marker. Stored as the colour — the client never gets
      // other players' ids.
      constraint.triggeredByColor = player.color;
    }
  }
}
