import {CardResource} from '../../common/CardResource';
import {Resource} from '../../common/Resource';
import {TileType} from '../../common/TileType';
import {GlobalParameter} from '../../common/GlobalParameter';
import {SpaceId} from '../../common/Types';
import {ICard} from './ICard';

/**
 * What the CO-LOCATED forecast hooks (`ICard.cardPlayedForecast` /
 * `grantForecast` / `tilePlacedForecast`, `MarsBotCorp.humanCardPlayedForecast`)
 * are told about the operation being previewed — the analog of
 * `PlacementPreviewContext` for the effect forecast.
 *
 * A hook reads the SAME predicates its live twin reads (the played card's
 * tags / type / printed cost, the reacting card's own resource count, the
 * owner's stock) and answers with facts. It must never defer, log, add or
 * mutate — the engine's purity guard serializes the game before and after.
 */
export type EffectForecastContext = {
  /** A card PLAY (hand / prelude / corporation) or a card ACTION activation. */
  operation: 'play' | 'action';
  /**
   * The card the operation is about — played, or whose action runs. ABSENT
   * for a reward paid by no card at all (a colony's trade income or build
   * bonus): the table's reactors are then the seats' tableaux alone.
   */
  card?: ICard;
  /**
   * The operation is the WORLD's — an enactment's unrewarded move of a scale
   * (Gas Export's Venus, PL-052): nobody is the raiser, so the raiser's own
   * `onGlobalParameterIncrease` reactors, the party effects, the implied
   * rating and the bonus steps are nobody's either; only the reactors that
   * answer ANY player's raise (Aphrodite) are asked, every seat's.
   */
  world?: true;
  /**
   * The tiles this operation will put down (from the preview's board
   * placement steps / staged placement) — what the tile triggers react to.
   * Empty when nothing is placed.
   */
  tiles: ReadonlyArray<EffectForecastTile>;
  /**
   * The branch the facts are being computed for (its POSITION in
   * `ActionPreview.branches`), when the operation has several. `undefined`
   * for the branch-independent pass.
   */
  branchPos?: number;
  /** The operation draws cards by its own effect — they are in hand before a question that comes after it (Mars University's). */
  draws?: true;
  /** The M€ the play itself has brought its owner before an answer queued behind it reads the purse (`buildForecast`). */
  brought?: number;
};

/** One tile the operation places, as the tile triggers see it. */
export type EffectForecastTile = {
  tileType?: TileType;
  /** How many identical tiles this step places (Lake Marineris: 2). */
  count: number;
  countsAsCity: boolean;
  countsAsOcean: boolean;
  countsAsGreenery: boolean;
  /** The eligibility kind of the placement prompt (`city` / `ocean` / `land` / …). */
  placementType?: string;
  /**
   * The tile lands on a RESERVED OFF-MARS slot (Ganymede Colony, Phobos Space
   * Haven — `behavior.city.space` names a `SpaceType.COLONY` cell, placed
   * with no prompt). The live hooks that read `space.spaceType` (Tharsis
   * Republic's production step) key on it; a Mars placement is `false`.
   * Also `true` for a tile placed on a colony tile (Turmoil Redux TR22 Nova
   * City — its cell is a `SpaceType.COLONY` cell too).
   */
  offMars: boolean;
  /**
   * THE CELL, where the placement asks none of the board: a reserved slot
   * (`behavior.city.space`) or a hosted cell (`tileSite.space`). Absent for a
   * tile whose cell the player still chooses. Read by the play's VP projection
   * (`cardVictoryPointsAtPlay` — «which cities will be counted»).
   */
  space?: SpaceId;
};

/**
 * ONE thing the operation GRANTS its actor — the input of the second-order
 * hooks (`onProductionGain` → Manutech / Development Manager,
 * `onResourceAdded` → Meat Industry / Topsoil Contract). Built by the engine
 * FROM the preview's own `ActionEffect` chips (the server already computed
 * them) and from the exact first-order facts; a hook never re-reads the
 * card's behavior.
 */
export type EffectForecastGrant =
  | {kind: 'production', resource: Resource, amount: number}
  | {kind: 'stock', resource: Resource, amount: number}
  | {kind: 'cardResource', resource: CardResource, amount: number, target: 'self' | 'any'}
  | {kind: 'tr', amount: number}
  /**
   * The operation RAISES a scale: `steps` are SCALE STEPS actually made (a
   * Venus chip «+4 %» is 2, a raise the ceiling cuts counts only the steps up to
   * it — `effectForecast.scaleStepsOf`); the oceans count tiles. Offered to the
   * raiser's `onGlobalParameterIncrease` reactors and to EVERY seat's
   * `onGlobalParameterRaised` reactors (`effectForecast.scaleRaiseFacts`).
   */
  | {kind: 'global', parameter: GlobalParameter, steps: number, /** The seat gains no rating for it — the veto refuses the step (`scaleBonusPass`). */ unrated?: true}
  /**
   * The operation BUILDS colonies — `count` cubes placed through the engine's
   * `Colony.addColony` (a declarative `colonies.buildColony`, or a colony pick
   * whose prompt carries `buildSites` — `effectForecast.colonyBuildsOfBranch`).
   * Offered to EVERY seat's `onColonyAddedByAnyPlayer` reactors, in the live
   * loop's order (`effectForecast.colonyBuiltFacts`). WHICH tile is not known
   * before the pick, so the tile's own build bonus is never part of it.
   */
  | {kind: 'colony', count: number}
  | {kind: 'cards', amount: number};
