import {CanAffordOptions, IPlayer} from '../IPlayer';
import {Message} from '../../common/logs/Message';
import {Space} from './Space';
import {SelectSpace} from '../inputs/SelectSpace';
import {PlacementType} from './PlacementType';
import {TileType} from '../../common/TileType';
import {PlacementIllegalReason} from '../../common/inputs/PlacementIllegalReason';
import {PlacementContext, PlacementEffect} from '../../common/models/PlayerInputModel';
import {StagedPlacementModel} from '../../common/models/ActionPreviewModel';
import {CardName} from '../../common/cards/CardName';
import {committedPlacement} from '../inputs/placementContext';
import {toID} from '../../common/utils/utils';
import {TileMoveOffer, tileMovePromptModel} from './tileMove';

/**
 * How many times in ALL a multiplied placement's printed bonus pays `player` (`SelectSpaceModel.printedBonusTimes`):
 * the placement's multiple × (1 + what the ENACTED law repeats — `ResolutionPassive.printedPlacementBonusRepeats`,
 * for a seat that runs the law). A pure query (the live repeat is the law's `onTilePlaced`); undefined for an ordinary
 * placement — no mark on the board. Reads `game.parliament` (no handler import: this module sits under the cards).
 */
export function printedPlacementBonusTimes(player: IPlayer, multiplier: number | undefined): number | undefined {
  return multiplier === undefined || multiplier <= 1 ? undefined : multiplier * lawRepeatsOfPrint(player);
}

/** …and what the ENACTED law alone makes of any placement's print: 1 — nothing, 2 — Development Craze pays it again. */
export function lawRepeatsOfPrint(player: IPlayer): number {
  const parliament = player.game.parliament;
  const repeats = parliament?.enactedDefinition()?.passive?.printedPlacementBonusRepeats ?? 0;
  const runsLaw = parliament !== undefined && repeats > 0 && parliament.participates(player, 'enactment');
  return runsLaw ? 1 + repeats : 1;
}

/**
 * Construct a SelectSpace for a Mars-board placement with `illegalSpaces`
 * auto-computed via `MarsBoard.computeIllegalReasons(...)`. The resulting
 * model lets the client render native browser tooltips ("why is this
 * cell unavailable?") + a `cursor: not-allowed` cue on every dimmed
 * cell during placement.
 *
 * USAGE — basic (covers ~half the cards):
 *   return createMarsSelectSpace(player, title, spaces, {placementType: 'greenery'});
 *
 * USAGE — with card-specific reasons:
 *   return createMarsSelectSpace(player, title, spaces, {
 *     placementType: 'land',
 *     customReasoner: (space) => {
 *       if (space.tile !== undefined) return undefined; // generic 'occupied'
 *       if (countAdjacentCities(space) > 1) return 'too-many-adjacent-cities';
 *       return undefined;
 *     },
 *   });
 *
 * The customReasoner is per-cell and runs BEFORE the generic pipeline.
 * Return undefined to fall through (let generic pick reason); return a
 * specific enum value to override. Use undefined for cells where a more
 * basic reason ('occupied', 'reserved-noctis', etc.) should win.
 *
 * When to NOT use this helper:
 * - Moon board placements (`MoonBoard`, separate file) — different board
 *   type, this helper assumes `player.game.board` is MarsBoard.
 * - SelectSpace prompts whose semantics don't map to Mars cells at all
 *   (e.g. DesperateMeasures selects an already-occupied hazard to
 *   protect — the generic 'occupied' reason would be wrong there).
 *
 * `hideExistingTile`: set true for a "remove your tile, then place a new one
 * on the same cell" card (KaguyaTech). It marks EVERY legal target so the
 * client hides the doomed tile graphic and shows the placement bonus instead.
 * Leave false (default) for an overlay / pick-a-tile placement, where the
 * existing tile must stay visible.
 */
export function createMarsSelectSpace(
  player: IPlayer,
  title: string | Message,
  legalSpaces: ReadonlyArray<Space>,
  options?: {
    placementType?: PlacementType,
    customReasoner?: (space: Space) => PlacementIllegalReason | undefined,
    hideExistingTile?: boolean,
    /**
     * The TileType being placed. Lets the premium preview show a composite
     * over-ocean tile's identity-based city VP (Ocean City / New Holland count
     * as a city; Ocean Farm / Ocean Sanctuary do not — the placement type alone
     * can't tell them apart). Optional; absent → kind-derived scoring.
     */
    tileType?: TileType,
    /**
     * The card driving this placement. Threaded to the client so the placement
     * preview can ask the CARD what it will do on the hovered cell — a
     * space-dependent consequence (Solar Farm's energy production per plant
     * bonus, Mining Area's steel-or-titanium production) that the generic cell
     * explainer cannot derive from the cell + tile alone. Also fills the
     * `placementContext.source`, so the console task summary can name the card.
     */
    sourceCard?: CardName,
    /**
     * What picking a cell DOES — defaults to `'tile'`. A prompt that only moves
     * a marker must say so (`'bonus-only'` for Mars Nomads, `'marker'` for Land
     * Claim / Arcadian Communities / St. Joseph), else the preview promises the
     * tile-driven effects the commit will not produce.
     */
    placementEffect?: PlacementEffect,
    /**
     * Whether this placement can be cancelled before it commits (drives the
     * PlacementBanner's cancel UI). DEFAULTS to a COMMITTED marker: by the time a
     * placement reached through this helper is shown, the action that triggered it
     * (a played card / a paid standard project) has already run, so the player
     * can't take it back without undo. A flow that genuinely hasn't committed yet
     * (the standard-project pay-on-commit refactor) passes `cancellablePlacement`.
     */
    placementContext?: PlacementContext,
    /** Cancel handler for a cancellable placement (see SelectSpace.onCancel). */
    onCancel?: () => void,
    /** See `SelectSpace.followUpPlacements` — the SAME action's later
     *  placements, announced by the dossier during THIS pick. */
    followUpPlacements?: ReadonlyArray<{tileType?: TileType}>,
    /**
     * The affordability basis this placement filtered its legal spaces with, so
     * every cell it excluded for MONEY explains itself as «cannot-afford» (with
     * the honest M€ gap) instead of falling through to a vaguer reason. Matters
     * for a PAY-ON-COMMIT standard project, whose own cost is still unspent while
     * the list is built: without it a hazard cell excluded because the player
     * cannot pay BOTH the project and the removal reads as merely `unavailable`.
     */
    canAffordOptions?: CanAffordOptions,
    /**
     * A MOVE prompt's offer (`SelectSpace.tileMove`, Turmoil Redux TR14): which
     * cities may travel and where. `legalSpaces` must be the union of their
     * destinations (`tileMoveDestinations`); the caller sets `onMove`.
     */
    tileMove?: TileMoveOffer,
    /**
     * The cell's printed bonus pays this many times on the commit (`SelectSpace.printedBonusMultiplier`) — the
     * caller's `addTile` passes the same number (TR79 Ferrus Academy).
     */
    printedBonusMultiplier?: number,
    /**
     * THE LEGAL SET, RE-DERIVED (`SelectSpace.liveSpaces`): the producer's own derivation of `legalSpaces`, called
     * again whenever the prompt is read — at every model serialization and at the answer — so a cell another seat
     * took while this prompt stood leaves the offer, with its per-cell reason re-derived beside it. The `Place*Tile`
     * actions pass the exact call their `execute` made; a producer that passes nothing gets the generic occupancy
     * rule (a cell offered empty that carries a tile now is gone).
     */
    liveSpaces?: () => ReadonlyArray<Space>,
  },
): SelectSpace {
  const reasonsOf = (legal: ReadonlyArray<Space>) => player.game.board.computeIllegalReasons(
    player,
    options?.placementType,
    legal,
    {customReasoner: options?.customReasoner, canAffordOptions: options?.canAffordOptions});
  const selectSpace = new SelectSpace(title, legalSpaces, reasonsOf(legalSpaces));
  if (options?.liveSpaces !== undefined) {
    selectSpace.liveSpaces = options.liveSpaces;
    selectSpace.liveIllegalSpaces = reasonsOf;
  }
  selectSpace.placementType = options?.placementType;
  selectSpace.unpaidPlan = options?.canAffordOptions;
  selectSpace.tileType = options?.tileType;
  selectSpace.sourceCard = options?.sourceCard;
  selectSpace.placementEffect = options?.placementEffect;
  // The default committed marker also NAMES the card when we know it — the
  // console task summary already reads `placementContext.source.card` and had
  // nothing to read for card placements until now.
  selectSpace.placementContext = options?.placementContext ??
    committedPlacement(
      'This placement is part of an action already underway and cannot be cancelled.',
      options?.sourceCard === undefined ? undefined : {kind: 'card', card: options.sourceCard});
  selectSpace.onCancel = options?.onCancel;
  selectSpace.followUpPlacements = options?.followUpPlacements;
  if (options?.hideExistingTile === true) {
    selectSpace.hiddenTiles = legalSpaces.map(toID);
  }
  if (options?.tileMove !== undefined) {
    selectSpace.tileMove = options.tileMove;
  }
  if (options?.printedBonusMultiplier !== undefined) {
    selectSpace.printedBonusMultiplier = options.printedBonusMultiplier;
    selectSpace.printedBonusTimes = printedPlacementBonusTimes(player, options.printedBonusMultiplier);
  }
  return selectSpace;
}

/**
 * What the player's STANDING prompt will take with the press on a cell (`SelectSpace.unpaidPlan`) — for a cell asked as `kind`;
 * undefined when no such prompt stands, or when its play is paid already. Read-only.
 */
export function unpaidPlanOf(player: IPlayer, kind: string): CanAffordOptions | undefined {
  const prompt = player.getWaitingFor();
  return prompt instanceof SelectSpace && prompt.placementType === kind ? prompt.unpaidPlan : undefined;
}

/**
 * READ-ONLY staged twin of a card placement's `SelectSpace` — the board data
 * for a STAGED PLAY (docs/TILE_PLAY_STAGED_COMMIT.md), where the cell is
 * picked BEFORE the play batch is submitted and rides the batch as its tail.
 *
 * Mirrors the runtime derivation the `Place*Tile` deferred actions perform
 * (`getAvailableSpacesForType` per kind, the greenery Red-City exclusion) plus
 * `createMarsSelectSpace`'s `computeIllegalReasons` — with ONE deliberate
 * difference: the card is NOT paid yet, so `canAffordOptions` (the card's own
 * cost/TR plan, `player.affordOptionsForCard`) is folded into BOTH the legal
 * set and the per-cell «cannot-afford» reasons. `Executor.canExecute` filters
 * playability with the same plan, so the staged set equals the set the
 * committed prompt would offer AFTER paying — parity is guarded by
 * `tests/boards/stagedPlacementParity.spec.ts`; a change to a `Place*Tile`
 * derivation must land here in the same diff.
 *
 * `undefined` means «this play produces no placement prompt right now» (oceans
 * maxed, zero legal cells) — the caller emits no staged payload and the play
 * flows exactly as today. Never mutates anything.
 */
export function stagedMarsSelectSpace(
  player: IPlayer,
  options: {
    /** The title the LIVE prompt would carry (mirror the runtime source). */
    title: string | Message,
    /** Declarative eligibility kind — the staged set derives from the board. */
    on?: PlacementType,
    /**
     * Bespoke pre-derived targets. MUST be cost-aware: the card's own
     * derivation, called WITH the same `canAffordOptions` passed below (the
     * bespoke cards already accept it for `bespokeCanPlay`).
     */
    spaces?: ReadonlyArray<Space>,
    tileType?: TileType,
    sourceCard: CardName,
    customReasoner?: (space: Space) => PlacementIllegalReason | undefined,
    /** Mirror of the live prompt's `placementEffect` (`'bonus-only'` /
     *  `'marker'`) — absent means the default `'tile'`. */
    placementEffect?: PlacementEffect,
    hideExistingTile?: boolean,
    /** Greenery placements exclude the cells around Red City at runtime
     *  (`PlaceGreeneryTile.execute` → `filterSpacesAroundRedCity`). */
    redCityFilter?: boolean,
    /** The UNPAID card's own affordability plan (`affordOptionsForCard`). */
    canAffordOptions?: CanAffordOptions,
    /** Noctis-style reserved on-grid cell: confirm-only, no space tail. */
    fixed?: boolean,
    /** The SAME play's later placements (mirror of the live prompt's
     *  `followUpPlacements`) — the dossier's plan line during the staged pick. */
    followUpPlacements?: ReadonlyArray<{tileType?: TileType}>,
    /** Mirror of the live prompt's `tileMove` (TR14 / TR39) — the SAME offer, built
     *  with the SAME `canAffordOptions`; `spaces` is its destinations. */
    tileMove?: TileMoveOffer,
    /** Mirror of the live prompt's `printedBonusMultiplier` (P74 Frontier Town: 3) — the staged dossier's numbers
     *  and the board's «×N» marks are the commit's. */
    printedBonusMultiplier?: number,
  },
): StagedPlacementModel | undefined {
  const board = player.game.board;
  let spaces = options.spaces ??
    (options.on !== undefined ? board.getAvailableSpacesForType(player, options.on, options.canAffordOptions) : []);
  if (options.redCityFilter === true) {
    spaces = board.filterSpacesAroundRedCity(spaces);
  }
  if (spaces.length === 0) {
    return undefined;
  }
  const illegalSpaces = board.computeIllegalReasons(player, options.on, spaces, {
    customReasoner: options.customReasoner,
    canAffordOptions: options.canAffordOptions,
  });
  const model: StagedPlacementModel = {
    title: options.title,
    spaces: spaces.map(toID),
    illegalSpaces,
    placementType: options.on,
    tileType: options.tileType,
    sourceCard: options.sourceCard,
    placementEffect: options.placementEffect,
  };
  if (options.hideExistingTile === true) {
    model.hiddenTiles = spaces.map(toID);
  }
  if (options.fixed === true) {
    model.fixed = true;
  }
  if (options.followUpPlacements !== undefined && options.followUpPlacements.length > 0) {
    model.followUpPlacements = options.followUpPlacements;
  }
  if (options.tileMove !== undefined) {
    model.tileMove = tileMovePromptModel(options.tileMove);
  }
  if (options.printedBonusMultiplier !== undefined && options.printedBonusMultiplier !== 1) {
    model.printedBonusMultiplier = options.printedBonusMultiplier;
    const times = printedPlacementBonusTimes(player, options.printedBonusMultiplier);
    if (times !== undefined) {
      model.printedBonusTimes = times;
    }
  }
  return model;
}
