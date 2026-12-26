import {CanAffordOptions, IPlayer} from '../IPlayer';
import {sumTRSources} from '../../common/cards/TRSource';
import {IGame} from '../IGame';
import {Space} from './Space';
import {Board, isSpecialTile} from './Board';
import {LiftedCity, adjacentCitySpaces, adjacentCityTiers, liftTopCity} from './cityStack';
import {buriedOceanOf, liftOcean} from './cellPieces';
import {piecesOf} from '../../common/boards/cellPieces';
import {cityMoveOffer, cityMoveReasoner} from './cityMove';
import {oceanMoveOffer, oceanMoveReasoner} from './oceanMove';
import {TileMoveOffer} from './tileMove';
import {PlacementIllegalReason} from '../../common/inputs/PlacementIllegalReason';
import {SpaceBonus} from '../../common/boards/SpaceBonus';
import {CardResource} from '../../common/CardResource';
import {SpaceType} from '../../common/boards/SpaceType';
import {CITY_TILES, OCEAN_TILES, GREENERY_TILES, HAZARD_TILES, TileType, tileTypeToString} from '../../common/TileType';
import {HAZARD_STEPS, hazardSeverity, hazardSeverityWhenPlaced} from '../../common/AresTileType';
import {CardName, baseCardName} from '../../common/cards/CardName';
import {PlacementType} from './PlacementType';
import {PlacementPreviewContext} from './PlacementPreviewContext';
import {PlacementEffect} from '../../common/models/PlayerInputModel';
import {AresHandler} from '../ares/AresHandler';
import {AresHazards} from '../ares/AresHazards';
import {HazardData} from '../../common/ares/AresData';
import {ICard} from '../cards/ICard';
import {newCard} from '../createCard';
import {Phase} from '../../common/Phase';
import {Resource} from '../../common/Resource';
import * as constants from '../../common/constants';
import {PartyName} from '../../common/turmoil/PartyName';
import {GREENERY_TILE_TR_SOURCE_NAME, REDUX_GREENERY_TILE_TR} from '../../common/parliament/winnerReward';
import {GREENS_MEGACREDITS_PER_TR} from '../parliament/parties/PartyEffects';
import {PlaceDelegatesOnResolution} from '../parliament/PlaceDelegatesOnResolution';
import {divertsTerraforming} from '../parliament/divertedTerraformingGate';
import {
  BoardCellInfo,
  BoardCellStatus,
  CellPortrait,
  CellPortraitPiece,
  BoardFact,
  BoardFactDelta,
  BoardFactRecipient,
  BoardPlacementKind,
  BoardPlacementPreview,
  ZoneProtection,
  ZonePlayerProtection,
} from '../../common/boards/BoardInformationFacts';
import {Color} from '../../common/Color';
import {SpaceId} from '../../common/Types';
import {crossesTrackBonus} from './GlobalParameterTracks';
import {AutomaCorporations} from '../automa/corps/AutomaCorporations';
import {marsBotOf} from '../automa/AutomaUtil';
import * as placementPreviews from '../cards/placementPreviews';
import {RATING_SKIP_FORECAST_TITLE, RATING_SKIP_REASON, ratingSkipArmed} from '../cards/prelude2/preservationProgramSkip';
import {isOncePerOperation} from '../cards/effectForecastPreviews';
import {EffectForecastFact} from '../../common/models/EffectForecastModel';
import {landingFactsOf} from '../deferredActions/AddResourcesToCard';
import {cardResourceForIcon, grantReactionFacts, ratingReactionFacts} from '../models/effectForecast';
import {highestOtherRating, ratingVetoLaw} from '../parliament/ratingVetoGate';
import {lawRepeatsOfPrint, unpaidPlanOf} from './marsSelectSpaceHelper';

/**
 * BoardInformationEngine — the read-only fact collector behind the premium
 * "board explains itself" layer. Given a player + space (+ a placement kind for
 * the active-placement preview) it returns explainable {@link BoardFact}s
 * WITHOUT mutating game state and WITHOUT re-implementing rules: it leans on the
 * SAME helpers the live commit / scoring path uses
 * (`MarsBoard.oceanAdjacencyBonus` / `placementCostInfo` / `illegalReasonFor`,
 * the `Board.is*Space` predicates + `getAdjacentSpaces`, the `constants.*` bonus
 * costs, and the `space.bonus` printed-bonus list).
 *
 * PURITY CONTRACT (enforced by `tests/server/boards/BoardInformationEngine.spec.ts`):
 *   - NEVER call `Game.grantPlacementBonuses` / `grantSpaceBonus` / `addTile` /
 *     `simpleAddTile` (they mutate stock/production/tiles + emit events).
 *   - NEVER enter `game.events` scopes (`withSource` / `beginAction` / `record*`).
 *   - NEVER `game.defer(...)`. Deferred / interactive bonuses are DESCRIBED, not run.
 *
 * Ares: ADAPTED (no longer an extension point). `aresAdjacencyFacts` reads
 * `space.adjacency` GENERICALLY — never "special tile = source" — and emits
 * `ares-adjacency-bonus` / `tile-owner-benefit` / `hazard-cleanup` facts;
 * hazard identity + the adjacency production penalty ride `hazardHoverFacts` /
 * `placementCostFacts`, whose costs come from the REAL `placementCostInfo`
 * gated by the SHARED `AresHandler.subjectToHazardAdjacency` /
 * `placementCostsWaived` predicates. All of it is inert when the module is off.
 */

// ---------------------------------------------------------------------------
// Public surface
// ---------------------------------------------------------------------------

/** Hover info for a cell — what IS here + the standing rules (no placement context). */
export function boardCellInfo(player: IPlayer, space: Space): BoardCellInfo {
  const facts: Array<BoardFact> = [];
  const status = cellStatus(player, space);

  // Standing special-zone / reserved / restricted rules. Placement restrictions
  // (volcanic / reserved / restricted — "what may be placed here") are stale once
  // a tile covers the cell, so suppress them for an occupied cell; only the
  // ongoing Deflection-Zone rule survives.
  facts.push(...specialZoneFacts(player, space, {includePlacementRules: space.tile === undefined}));
  // If THIS tile is an Ares adjacency SOURCE, explain what neighbours + its owner
  // get (so hovering e.g. a Metallic Asteroid shows its adjacency bonus, not just lore).
  facts.push(...aresAdjacencySourceFacts(player, space));

  if (isHazard(space)) {
    // A hazard tile is NOT a "real tile" and the cell isn't placeable, so it
    // falls through both branches below — explain the hazard explicitly.
    facts.push(...hazardHoverFacts(player, space));
  } else if (Board.hasRealTile(space)) {
    if (status.external === true) {
      // Off the Mars grid (reserved off-Mars city slot): no Mars adjacency, so
      // NEVER the city-greenery / ocean-adjacency facts — `countsAs` is shown
      // separately by the client; here we explain why scoring doesn't apply.
      facts.push(externalAreaFact());
    } else {
      // What's already here scores at endgame — show for whom.
      facts.push(...existingTileScoringFacts(player, space));
      // …and what lies UNDER the tile (К-E1): the printed bonus the cell will pay again should the tile leave.
      facts.push(...coveredBonusFacts(space));
      // Hovering an OCEAN tile: explain that it's an adjacency SOURCE (the base
      // for the future Ares "source nearby" language).
      if (Board.isOceanSpace(space)) {
        facts.push(oceanNeighbourRuleFact(player));
      }
    }
  } else if (isPlaceable(space)) {
    // An empty placeable cell: what placing ANY tile here would grant (PASSIVE —
    // the popover frames these as "При размещении здесь", not "Вы получите").
    facts.push(...printedBonusFacts(player, space, false));
    const ocean = oceanAdjacencyFact(player, space);
    if (ocean !== undefined) {
      facts.push(ocean);
    }
  }
  const zoneProtection = space.spaceType === SpaceType.DEFLECTION_ZONE ?
    buildZoneProtection(player) : undefined;
  if (zoneProtection !== undefined) {
    // The console's dossier reads FACTS on one chassis: who the zone shelters RIGHT NOW is a row per seat of the zone's
    // own section (the viewer first — `buildZoneProtection`'s order), beside the standing rule.
    facts.push(...zoneStatusFacts(zoneProtection));
  }
  return {space: space.id, status, description: cellDescription(space, status), zoneProtection, facts, portrait: cellPortrait(player, space)};
}

/**
 * THE CELL'S PORTRAIT (Turmoil Redux TR67 «КЛЕТКА — ОДНО ДОСЬЕ») — the square
 * as the console's cell dossier draws it: its printed kind and bonus, the
 * piece on top (the same top the board's `SpaceModel` publishes), its owner,
 * the card that put the tile there, and its six neighbours in the engine's own
 * clockwise geometry (`getAdjacentSpacesClockwise` — the very call adjacency
 * is computed from, so the ring can never draw a neighbour the rules do not
 * know). Read-only: nothing is computed that the board model does not hold.
 */
export function cellPortrait(player: IPlayer, space: Space): CellPortrait {
  const board = player.game.board;
  const onGrid = board.onMarsGrid(space);
  const neighbours = onGrid ? board.getAdjacentSpacesClockwise(space).map((n) => n === undefined ? null : portraitPiece(player, n)) : [];
  const card = space.tile?.card;
  return {
    ...portraitPiece(player, space),
    ...(card !== undefined && Board.hasRealTile(space) ? {sourceCard: card} : {}),
    neighbours,
  };
}

function portraitPiece(player: IPlayer, space: Space): CellPortraitPiece {
  const piece: CellPortraitPiece = {space: space.id, spaceType: space.spaceType, bonus: [...space.bonus]};
  if (space.volcanic === true) {
    piece.volcanic = true;
  }
  const tileType = space.tile?.tileType;
  if (tileType !== undefined) {
    piece.tileType = tileType;
    if (!Board.hasRealTile(space)) {
      piece.hazard = true;
    }
  }
  const owner = space.player?.color ?? space.coOwner?.color;
  if (owner !== undefined) {
    piece.ownerColor = owner;
  }
  // TR44 — the plain ocean under the city, read the way the board's SpaceModel reads it (the common pieces rule).
  const under = buriedOceanOf(space)?.tileType;
  if (under !== undefined) {
    piece.under = under;
  }
  if (space.stackHeight !== undefined && space.stackHeight > 1) {
    piece.stackHeight = space.stackHeight;
  }
  const reserved = baseCellStatus(player, space).reserved;
  if (reserved !== undefined) {
    piece.reserved = reserved;
  }
  return piece;
}

/**
 * Active-placement preview — the consequences of placing `kind` on `space`.
 *
 * `options.cleared` marks a REMOVE-AND-REPLACE placement (KaguyaTech "remove a
 * greenery, place a city regardless of placement rules", LunarMineUrbanization):
 * the cell's existing tile is removed BEFORE the new tile is placed, so unlike an
 * overlay it is NOT a covering placement — the player DOES gain the cell's printed
 * bonus + normal adjacency scoring, "as usual". Such a placement also bypasses the
 * normal legality rules (the card already chose this exact target), so it is shown
 * as legal with the full reward, never a stale "No placement bonus" / "occupied".
 *
 * `options.canAffordOptions` marks a STAGED placement (the cell is picked BEFORE
 * the card driving it is paid — see docs/TILE_PLAY_STAGED_COMMIT.md): the card's
 * own unpaid cost plan (`player.affordOptionsForCard`) folds into every
 * affordability judgement, exactly as `StandardProjectPlacement` prices its
 * pay-on-commit targets. Threads to the SAME two real sources the live path
 * uses (`getAvailableSpacesForType` for legality, `placementCostInfo` for the
 * cost/deficit facts) — never a re-implemented rule.
 */
/**
 * THE WORLD GOVERNMENT PLACES THIS TILE (P67 · ledger GK). The engine's own gate is the phase (`Game.addTile` grants
 * the cell's printed bonus and ocean adjacency only outside SOLAR; `increase*` pay no rating in it). A card's ACTION
 * that acts as the World Government is previewed BEFORE its press — in the action phase — so the dossier is told the
 * mode (`boardCellPreview({government})`) and reads it through this ONE predicate, never the phase alone. A read-only
 * dynamic scope: nothing of the game is touched.
 */
let governmentReading = 0;

function governmentActs(game: IPlayer['game']): boolean {
  return game.phase === Phase.SOLAR || governmentReading > 0;
}

export function boardCellPreview(
  player: IPlayer,
  space: Space,
  kind: BoardPlacementKind,
  options?: Parameters<typeof boardCellPreviewOf>[3] & {government?: boolean}): BoardPlacementPreview {
  if (options?.government !== true) {
    return boardCellPreviewOf(player, space, kind, options);
  }
  governmentReading++;
  try {
    return boardCellPreviewOf(player, space, kind, options);
  } finally {
    governmentReading--;
  }
}

/**
 * THE DOSSIER OF A CELL CHOSEN FOR ANOTHER SEAT (`SelectSpaceModel.creditedTo`): computed as that seat's placement, and
 * every line addressed as the CHOOSER reads it — the owner's gains to the owner, the chooser's own (their Pets answering
 * the tile) to «you».
 */
export function boardCellPreviewFor(viewer: IPlayer, credited: IPlayer, space: Space, kind: BoardPlacementKind, options?: Parameters<typeof boardCellPreview>[3]): BoardPlacementPreview {
  // (A STANDARD PROJECT IS PAID BY THE PRESS ON ITS CELL: while the player looks around, its price still lies in the purse. The
  //  standing prompt knows it, the page that asks does not — without it the cell promised a second paid step nobody could pay.)
  const unpaid = options?.canAffordOptions ?? (viewer.id === credited.id ? unpaidPlanOf(viewer, kind) : undefined);
  const preview = boardCellPreview(credited, space, kind, unpaid === undefined ? options : {...options, canAffordOptions: unpaid});
  if (viewer.id === credited.id) {
    return preview;
  }
  const readdressed = (fact: BoardFact): BoardFact => {
    const to = fact.recipient;
    return to.kind === 'current-player' ? {...fact, recipient: {kind: 'player', color: credited.color}} :
      (to.kind === 'player' || to.kind === 'tile-owner') && to.color === viewer.color ? {...fact, recipient: {kind: 'current-player'}} : fact;
  };
  const immediate = [...preview.immediateFacts, ...preview.recipientFacts].map(readdressed);
  return {
    ...preview,
    immediateFacts: immediate.filter((fact) => fact.recipient.kind === 'current-player'),
    recipientFacts: immediate.filter((fact) => fact.recipient.kind !== 'current-player'),
    costFacts: preview.costFacts.map(readdressed),
    warningFacts: preview.warningFacts.map(readdressed),
    futureScoringFacts: preview.futureScoringFacts.map(readdressed),
    // (Its milestones and awards are the owner's race, not the chooser's.)
    progressFacts: [],
  };
}

function boardCellPreviewOf(
  player: IPlayer,
  space: Space,
  kind: BoardPlacementKind,
  options?: {
    cleared?: boolean,
    tileType?: TileType,
    sourceCard?: CardName,
    placementEffect?: PlacementEffect,
    canAffordOptions?: CanAffordOptions,
    /** The prompt's `printedBonusMultiplier` (TR79 Ferrus Academy's first city: 2) — see `PlacementPreviewContext`. */
    printedBonusMultiplier?: number,
    /**
     * A MOVE (`kind: 'city-move'`, Turmoil Redux TR14; `'ocean-move'`, TR39):
     * the cell the tile LEAVES. Absent → the SOURCE reading of `space` (may
     * this tile move, and where); present → the DESTINATION reading of `space`
     * for that tile.
     */
    movedFrom?: Space},
  /** The M€ this very tile brings the placer before its second PAY-TO-USE offer is asked (the pass below). */
  brought = 0): BoardPlacementPreview {
  if (kind === 'city-move' || kind === 'ocean-move') {
    return tileMovePreview(player, space, kind, options);
  }
  const board = player.game.board;
  const cleared = options?.cleared === true;
  // A CITY TIER (Skyscrapers) lands on the player's own city: the cell is
  // occupied by design, pays nothing again, and scores as a stack.
  const stacking = kind === 'city-tier';
  const legalSpaces = cleared ? [] : legalSpacesForKind(player, kind, options?.canAffordOptions);
  const legal = cleared || legalSpaces.some((s) => s.id === space.id);
  // A cleared cell's tile is removed first → treat as an empty cell (grant the
  // bonus), NOT a covering placement (which suppresses it).
  const covering = Board.hasRealTile(space) && !cleared;
  // A HAZARD tile also keeps the printed bonuses covered: `Game.addTile`
  // computes `coveringExistingTile` from `space.tile !== undefined`, and Mars
  // Nomads' own move treats a hazard cell the same way — so the preview must
  // not promise a bonus either commit path skips. Distinct from `covering`,
  // which mirrors the placed tile's `covers` field (a removed hazard never
  // sets it) — the flag the survey-family hooks read.
  const bonusesCovered = space.tile !== undefined && !cleared;
  const ctx = previewContext(kind, options?.tileType, cleared, covering, bonusesCovered, options?.placementEffect, stacking, options?.printedBonusMultiplier,
    governmentActs(player.game));

  if (ctx.removesTile) {
    // A REMOVAL is its own reading: nothing is paid, placed, triggered or
    // scored FOR the picker — every fact is the departing tile's. The cost,
    // bonus, adjacency, trigger and zone families below all describe a tile
    // ARRIVING and would promise what the commit never does.
    const preview = classifyPlacementFacts(tileRemovalFacts(player, space, ctx), player, space.id, kind, legal);
    preview.placesTile = false;
    if (!legal) {
      preview.illegalReason = board.illegalReasonFor(player, kind as PlacementType, space);
    }
    return preview;
  }

  const facts: Array<BoardFact> = [];
  if (!stacking) {
    // A tier is charged nothing of the cell (`Game.addTile` skips the Ares
    // costs for it) — no cost line may promise a charge the commit skips.
    facts.push(...placementCostFacts(player, space, ctx, options?.canAffordOptions));
  }
  if (ctx.grantsPlacementBonus) {
    facts.push(...printedBonusFacts(player, space, ctx.bonusesCovered, ctx.printedBonusMultiplier, options?.sourceCard, {
      // (A PAY-TO-USE print is offered again by the law too — with a bill of its own, so no plain echo of the first line.)
      lawRepeats: ctx.placesTile && !governmentActs(player.game) && space.spaceType !== SpaceType.COLONY ? lawRepeatsOfPrint(player) : 1,
      warmed: oxygenWarms(player, ctx) ? 1 : 0,
      purse: {
        plan: options?.canAffordOptions,
        owed: facts.find((fact) => fact.id === 'cost-mc' || fact.id === 'cost-mc-total')?.delta?.amount ?? 0,
        brought,
      },
    }));
    // A REMOVE-AND-REPLACE (Kaguya Tech): what the doomed tile uncovers is collected at once — said in one line
    // (the gain itself is the printed bonus above) so the see-through and the dossier agree (the «ПРОСВЕТ» law, TR47).
    if (cleared) {
      facts.push(...uncoverFacts(space, 'top', 'cleared'));
    }
  } else if (stacking) {
    // NO SILENT LOSS: the cell's printed bonus was collected by the first
    // city — the tier says so out loud where an ordinary landing lists it.
    // The water beside the cell still pays (the ocean fact below).
    facts.push(rule('tier-no-bonus', 'placement-effect', 'No placement bonus', 'The cell\'s printed bonus was collected by the first city — a tier does not pay it again. The oceans beside it still pay.', 'neutral'));
  }
  facts.push(...placementEffectFacts(player, space, ctx));
  facts.push(...greeneryRevisionFacts(player, ctx));
  if (kind === 'city-over-ocean' && legal) {
    // TR44: what tells this placement from an Ocean City's — the ocean under the city is a tile of its own and
    // keeps paying the neighbours (the same rule, the same rate `oceanNeighbourRuleFact` states on a hovered ocean).
    facts.push(oceanUnderCityFact(player));
  }
  // Adjacency-dependent facts (ocean M€ + city-greenery scoring) apply ONLY on
  // the Mars hex grid — an off-grid reserved slot scores 0 for adjacency
  // (`Board.onMarsGrid` — the gate that keeps `countsAs` SEPARATE from scoring).
  if (board.onMarsGrid(space)) {
    // A city TIER pays the water too (`Game.addTile` with `stacking` grants it): it is a rule of placing a tile
    // beside an ocean, not a reward of the cell the first city already took.
    const ocean = ctx.grantsPlacementBonus || ctx.stacking ? oceanAdjacencyFact(player, space) : undefined;
    if (ocean !== undefined) {
      facts.push(ocean);
    }
    facts.push(...placementScoringFacts(player, space, ctx));
  }
  // Ares adjacency is earned by a TILE, not by a placement bonus — `Game
  // .grantPlacementBonuses` gates it on `space.tile !== undefined`, and the
  // Mars Nomads ruling says the same ("adjacency bonuses are not placement
  // bonuses"). A marker move earns none; a city TIER earns none either (the
  // first city on the cell already did).
  // (…nor does one the World Government lays: the engine pays the neighbours of a seat's own placement only.)
  if (ctx.placesTile && !ctx.stacking && !governmentActs(player.game)) {
    facts.push(...aresAdjacencyFacts(player, space, options?.canAffordOptions?.hazardsMadeSevere, options?.sourceCard));
  }
  // What the CARD that owns this placement does about THIS cell, and what every
  // player's tile-placement triggers pay out — the two things the cell alone
  // can never say. Both are co-located, read-only card hooks.
  facts.push(...sourceCardFacts(player, space, options?.sourceCard, ctx));
  facts.push(...tileTriggerFacts(player, space, ctx, options?.sourceCard));
  facts.push(...markedAreaFacts(player, space, covering, ctx));
  // …and what answers THOSE gains on each seat's table, read under the row it answers.
  facts.push(...gainReactionLines(player, facts, options?.sourceCard));
  // A RATING THE FUNNEL WILL REFUSE IS NO PROMISE (RX42's veto, P57's skip): judged before the party answers it.
  facts.splice(0, facts.length, ...withRefusedRatings(player, facts));
  facts.push(...ratingReactionLines(player, facts));
  // The parliament's party effects react to what the facts above already
  // say this placement pays (its TR, its production steps) — so they come
  // after every fact that could move those pools.
  const party = partyReactionFacts(player, space, ctx, facts);
  // (…and what answers the party's own gain: the ruling Greens' M€ production, and Manutech's M€ for it.)
  facts.push(...party, ...gainReactionLines(player, party, options?.sourceCard, facts));
  // …and the ENACTED RESOLUTION's passive answers the placement through its
  // own declared twin, fed the same facts (Development Craze repeats the
  // cell's bonuses) — after the party facts, which it does not double.
  // (A gain the law pays a second time is a gain like the first: Meat Industry answers the echoed animal, Topsoil Contract the
  //  echoed microbe — each under the line it answers.)
  const law = resolutionPassiveFacts(player, space, ctx, facts);
  facts.push(...law, ...gainReactionLines(player, law, options?.sourceCard, facts), ...ratingReactionLines(player, law));
  // THE SECOND OFFER IS PAID OUT OF WHAT THE TILE HAS BROUGHT: the water beside the cell, the law's echo of it and what
  // the first step itself paid are in the purse when the next bill comes up. Told with them, until nothing is added.
  if (ctx.grantsPlacementBonus && !ctx.bonusesCovered && space.bonus.some((bonus) => PRINTED_OFFER.has(bonus))) {
    const now = facts.reduce((sum, fact) => sum + (fact.timing === 'immediate' && fact.recipient.kind === 'current-player' &&
      fact.delta?.icon === 'megacredits' && fact.delta.production !== true && fact.delta.direction === 'gain' ? fact.delta.amount : 0), 0);
    if (now > brought) {
      return boardCellPreviewOf(player, space, kind, options, now);
    }
  }
  facts.push(...milestoneAwardFacts(player, space, ctx));
  // Deflection-zone protection is a function of the player's OWNED TILES
  // (`Board.spaceOwnedBy`) — a camp/claim marker neither activates nor breaks
  // it, so a marker pick outside the zone must not threaten «disables your
  // protection».
  if (ctx.placesTile) {
    const deflection = deflectionPlacementFact(player, space);
    if (deflection !== undefined) {
      facts.push(deflection);
    }
  }
  // A remove-and-replace placement ignores the cell's placement-restriction rules
  // (it places "regardless of placement rules"), so don't surface volcanic /
  // reserved / restricted notes that no longer apply — nor for a tier on an
  // occupied cell, whose placement rules were settled by the first city.
  // What THIS placement does to the viewer's shelter (`deflection-impact`) carries the zone's condition in its own
  // sentence — the standing rule beside it was the same title a second time (the panel is finite: a fact earns its
  // line). A pick that places no tile states no impact, and keeps the rule.
  const impactStated = facts.some((f) => f.id === 'deflection-impact');
  facts.push(...specialZoneFacts(player, space, {includePlacementRules: !cleared && !stacking})
    .filter((f) => !(impactStated && f.id === 'deflection-zone')));

  const preview = classifyPlacementFacts(stripRedundantSource(facts, options?.sourceCard), player, space.id, kind, legal);
  // What this pick PUTS DOWN — so the panel's "nothing else happens" line can
  // name the right object (a claim / a camp move lands a marker, not a tile).
  preview.placesTile = ctx.placesTile;
  if (!legal) {
    preview.illegalReason = board.illegalReasonFor(player, kind as PlacementType, space);
  }
  return preview;
}

// ---------------------------------------------------------------------------
// Cell status (hover header)
// ---------------------------------------------------------------------------

function cellStatus(player: IPlayer, space: Space): BoardCellStatus {
  const status = baseCellStatus(player, space);
  status.header = headerFor(space, status);
  return status;
}

/** The popover KICKER for a cell (distinct from the long zone descriptions). */
function headerFor(space: Space, status: BoardCellStatus): string {
  switch (status.reserved) {
  case 'nomad': return 'Mars Nomads camp';
  case 'noctis': return 'Reserved';
  case 'colony': return 'Colony space';
  case 'restricted': return 'Restricted area';
  }
  // A SPECIAL / composite tile never degrades to "City"/"Ocean" — it reads as a
  // special (city) tile, with its NAME shown beside the header.
  if (status.special === true) {
    return status.countsAs?.includes('city') === true ? 'Special city' : 'Special tile';
  }
  switch (status.content) {
  case 'ocean': return 'Ocean';
  case 'city': return status.stackHeight !== undefined ? 'City stack' : 'City';
  case 'greenery': return 'Greenery';
  case 'special-tile': return 'Special tile';
  case 'hazard': {
    const tt = space.tile?.tileType;
    return (tt === TileType.EROSION_SEVERE || tt === TileType.DUST_STORM_SEVERE) ? 'Severe hazard zone' : 'Hazard zone';
  }
  case 'empty':
  default:
    if (space.spaceType === SpaceType.OCEAN) {
      return 'Ocean area';
    }
    if (space.spaceType === SpaceType.DEFLECTION_ZONE) {
      return 'Deflection Zone';
    }
    if (space.spaceType === SpaceType.COVE) {
      return 'Cove';
    }
    return hasPrintedBonus(space) ? 'Land with a bonus' : 'Empty land';
  }
}

function hasPrintedBonus(space: Space): boolean {
  return space.bonus.some((b) => b !== SpaceBonus._RESTRICTED);
}

/**
 * What the CELL counts AS for rules/scoring — a composite tile is several
 * (Ocean City: one tile, city and ocean), and so is a city standing on its
 * ocean (TR44: two pieces, the same two words — `cellPieces.ts` reads both).
 */
function countsAsFor(space: Space): Array<'city' | 'ocean' | 'greenery'> {
  const out: Array<'city' | 'ocean' | 'greenery'> = [];
  if (Board.isCitySpace(space)) {
    out.push('city');
  }
  if (Board.isOceanSpace(space)) {
    out.push('ocean');
  }
  if (Board.isGreenerySpace(space)) {
    out.push('greenery');
  }
  return out;
}

/** A neutral "this tile is off the Mars surface" explainer (replaces the false
 *  Mars-adjacency facts for an occupied off-grid city). */
function externalAreaFact(): BoardFact {
  return {
    id: 'external-area',
    category: 'external-area',
    timing: 'rule',
    severity: 'info',
    recipient: {kind: 'neutral'},
    title: 'External area',
    description: 'This tile is outside the normal Mars surface. Normal Mars adjacency does not apply.',
  };
}

/** A passive one-liner under the header — never says "Вы получите" (hover, no action). */
function cellDescription(space: Space, status: BoardCellStatus): string | undefined {
  if (status.under === 'ocean') {
    // TR44: the one sentence that tells this cell from an Ocean City — two pieces, and the water still pays.
    return 'Two tiles: a city stands on an ocean tile. The ocean still pays its neighbours and still counts.';
  }
  if (status.special === true && status.countsAs?.includes('city') === true && status.countsAs.includes('ocean')) {
    // …and the composite says the other half (К-W1): ONE tile, counting as both.
    return 'One special tile: it counts as a city and as an ocean.';
  }
  if (status.content === 'ocean') {
    return 'This cell is occupied by an ocean.';
  }
  if (status.content === 'empty' && status.reserved === undefined) {
    if (space.spaceType === SpaceType.OCEAN) {
      return 'Only an ocean tile can be placed here.';
    }
    if (space.spaceType !== SpaceType.DEFLECTION_ZONE && !hasPrintedBonus(space)) {
      return 'A tile can be placed here when an action allows it.';
    }
  }
  return undefined;
}

function baseCellStatus(player: IPlayer, space: Space): BoardCellStatus {
  const board = player.game.board;
  if (space.id === player.game.nomadSpace) {
    return {content: 'special-tile', reserved: 'nomad', spaceTypeLabel: 'Mars Nomads camp'};
  }
  // "Reserved" describes an EMPTY reserved cell. Once a tile is placed (an
  // off-Mars city slot like Maxwell Base / Ganymede Colony, or Noctis City),
  // the OCCUPIED cell flows to the tile branch below, which shows the real tile
  // identity (and, for off-grid slots, marks it external instead of "reserved").
  if (space.tile === undefined) {
    if (space.id === board.noctisCitySpaceId) {
      return {content: 'empty', reserved: 'noctis', spaceTypeLabel: 'Reserved for Noctis City'};
    }
    if (space.spaceType === SpaceType.COLONY) {
      return {content: 'empty', reserved: 'colony', spaceTypeLabel: 'Colony space'};
    }
    if (space.spaceType === SpaceType.RESTRICTED) {
      return {content: 'empty', reserved: 'restricted', spaceTypeLabel: 'Restricted area'};
    }
  }
  if (space.tile !== undefined) {
    const ownerColor = space.player?.color ?? space.coOwner?.color;
    if (!Board.hasRealTile(space)) {
      return {content: 'hazard', spaceTypeLabel: spaceTypeLabel(space.spaceType)};
    }
    const tileType = space.tile.tileType;
    // OFF the Mars adjacency grid? A reserved off-Mars city slot (Maxwell Base,
    // Ganymede Colony, the Venus city slots) has no adjacency, so it never scores
    // for greeneries / grants ocean M€ even though it `countsAs` a city. Such a
    // tile is inherently SPECIAL even when its TileType is a plain CITY.
    const external = !board.onMarsGrid(space);
    const special = isSpecialTile(tileType) || external;
    const countsAs = countsAsFor(space);
    // A CITY STACK (Skyscrapers) names its height in the header — «Город ×2».
    const tiers = Board.tiersOf(space);
    const stack = tiers > 1 ? {stackHeight: tiers} : {};
    // TWO TILES ON ONE CELL (TR44): the plain ocean under the city is a piece of its own — the inspector says so.
    const under = buriedOceanOf(space) !== undefined ? {under: 'ocean' as const} : {};
    // Prefer the recorded SOURCE card (set by `behavior.city`/`behavior.tile`);
    // fall back to the canonical tile-type name for a special TileType, but NEVER
    // the generic 'city'/'ocean'/'greenery' pseudo-names (an ordinary CITY tile
    // off-grid — Maxwell Base — is named only by its source card). Ordinary
    // on-grid tiles keep their placing card but never SHOW it (special !== true).
    // The card name is stripped to its base (Nuclear Zone:ares → Nuclear Zone) so
    // the UI never shows the expansion suffix / an untranslated variant id.
    const tileLabel = space.tile.card !== undefined ?
      baseCardName(space.tile.card) :
      (isSpecialTile(tileType) ? tileTypeToString[tileType] : undefined);
    // City wins the dot/content for a COMPOSITE (New Holland / Ocean City count
    // as both) — they read as city-like, not plain ocean.
    const content = Board.isCitySpace(space) ? 'city' :
      Board.isOceanSpace(space) ? 'ocean' :
        Board.isGreenerySpace(space) ? 'greenery' : 'special-tile';
    return {content, ownerColor, tileLabel, special, countsAs, external, ...stack, ...under};
  }
  return {content: 'empty', spaceTypeLabel: spaceTypeLabel(space.spaceType)};
}

function spaceTypeLabel(spaceType: SpaceType): string {
  switch (spaceType) {
  case SpaceType.OCEAN: return 'Ocean';
  case SpaceType.COVE: return 'Cove';
  case SpaceType.DEFLECTION_ZONE: return 'Deflection Zone';
  case SpaceType.COLONY: return 'Colony space';
  case SpaceType.RESTRICTED: return 'Restricted area';
  case SpaceType.LUNAR_MINE: return 'Lunar mine';
  default: return 'Land';
  }
}

// ---------------------------------------------------------------------------
// Special zones / reserved / restricted (standing rules)
// ---------------------------------------------------------------------------

/**
 * Standing map-zone rules for a cell. Two distinct kinds:
 *  - The Deflection Zone is an ONGOING rule (plant protection via
 *    `player.plantsAreProtected`) — relevant whether or not the cell holds a
 *    tile, so it is ALWAYS emitted.
 *  - Everything else (Noctis / colony reserve / restricted / volcanic) is a
 *    PLACEMENT restriction — what may (not) be placed here. Once a tile covers
 *    the cell those rules are stale and no longer affect anything, so the hover
 *    passes `includePlacementRules: false` to drop them. The placement PREVIEW
 *    keeps them (there the player is actively deciding to place on this cell).
 */
function specialZoneFacts(
  player: IPlayer,
  space: Space,
  options: {includePlacementRules: boolean} = {includePlacementRules: true}): Array<BoardFact> {
  const out: Array<BoardFact> = [];
  const board = player.game.board;
  if (space.spaceType === SpaceType.DEFLECTION_ZONE) {
    out.push(rule('deflection-zone', 'map-special-zone', 'Deflection Zone', 'Protects you from plant destruction while ALL your tiles are inside this zone.', 'neutral'));
    return out;
  }
  if (!options.includePlacementRules) {
    return out;
  }
  if (space.id === board.noctisCitySpaceId) {
    out.push(rule('reserved-noctis', 'reserved-area', 'Reserved for Noctis City', 'This space is permanently reserved for the Noctis City card and cannot host any other tile.', 'nobody'));
  } else if (space.spaceType === SpaceType.COLONY) {
    out.push(rule('reserved-colony', 'reserved-area', 'Colony space', 'A reserved colony location — tiles cannot be placed here.', 'nobody'));
  } else if (space.spaceType === SpaceType.RESTRICTED) {
    out.push(rule('restricted', 'restriction', 'Restricted area', 'No tiles can ever be placed on this space.', 'nobody'));
  } else if (space.volcanic === true) {
    // The first half ("A volcanic space") only repeated the title.
    out.push(rule('volcanic', 'map-special-zone', 'Volcanic area', 'Some cards may only place their tile on a volcanic space.', 'neutral'));
  }
  // A COVE (Arabia Terra) is BOTH families at once — the map's own rule, and the one fact its look cannot say. It may
  // be volcanic too (the cove on the eastern rim), so it is told beside the volcanic rule, never instead of it.
  if (space.spaceType === SpaceType.COVE) {
    out.push(rule('cove', 'map-special-zone', 'Cove', 'An ocean tile or a land tile may be placed here.', 'neutral'));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Printed placement bonuses
// ---------------------------------------------------------------------------

/** `lawRepeats` — how many times in all the enacted law has the print paid; `warmed` — degrees (in steps) this very tile raises before the print does. */
function printedBonusFacts(player: IPlayer, space: Space, covering: boolean, multiplier = 1, sourceCard?: CardName,
  scene: {lawRepeats: number, warmed: number, purse?: OfferPurse} = {lawRepeats: 1, warmed: 0}): Array<BoardFact> {
  if (covering) {
    // Only worth a line when the cell actually prints a bonus the cover
    // suppresses — «no bonus» on a bonus-less cell is a non-event. A cover
    // over an OCEAN says WHY (К-W2): the ocean already collected it.
    if (!hasPrintedBonus(space)) {
      return [];
    }
    const why = Board.isOceanSpace(space) ?
      'The ocean already took the printed cell bonus.' :
      'Placing over an existing tile does not grant the printed cell bonuses.';
    return [rule('cover-no-bonus', 'placement-effect', 'No placement bonus', why, 'neutral')];
  }
  const out: Array<BoardFact> = [];
  for (const [bonus, printed] of countBonuses(space.bonus)) {
    // A bonus whose payout depends on the TABLE (Vastitas Borealis' North Pole and Viking hexes) says what it
    // will really do for this player now — never a promise the commit refuses (the «no silent loss» law).
    const offer = PRINTED_OFFER.get(bonus);
    const offers = printed * multiplier * scene.lawRepeats;
    const taken = offer === undefined ? printed * multiplier : offers === 1 ? 1 : offersTaken(player, offer, offers, scene.warmed, scene.purse);
    const again = offer === undefined ? 0 : (taken - 1) * offer.price;
    if (again > 0) {
      // (The first bill is the cell's own cost line — `spaceCosts`; every offer after it brings a bill of its own.)
      out.push({
        id: `printed-${bonus}-again`,
        category: 'placement-cost',
        timing: 'cost',
        severity: 'warning',
        recipient: {kind: 'current-player'},
        title: 'Placement cost',
        description: 'The printed bonus counts ×${0}',
        params: [String(taken)],
        delta: {icon: 'megacredits', amount: again, direction: 'cost'},
        source: {type: 'board-cell', label: 'Cell bonus'},
      });
    }
    const contextual = contextualBonusFacts(player, bonus, taken, sourceCard, scene.warmed);
    if (contextual !== undefined) {
      out.push(...contextual);
      continue;
    }
    // A MULTIPLIED printed bonus (`AddTileOptions.printedBonusMultiplier` — the commit's own count) states the
    // honest sum AND says why: the source that doubles it rides its own fact (the card's `placementPreview`).
    const d = describeSpaceBonus(bonus, taken);
    out.push({
      id: `printed-${bonus}`,
      category: 'printed-placement-bonus',
      timing: 'immediate',
      severity: d.deferred ? 'info' : 'positive',
      recipient: {kind: 'current-player'},
      title: d.title,
      ...(multiplier > 1 ?
        {description: 'The printed bonus counts ×${0}', params: [String(multiplier)]} :
        {description: d.description, ...(d.params === undefined ? {} : {params: d.params})}),
      delta: d.delta,
      source: {type: 'board-cell', label: 'Cell bonus'},
    });
  }
  return out;
}

/**
 * The two printed bonuses whose outcome the TABLE decides — read off the same rules the commit runs
 * (`Game.grantSpaceBonus`), never re-implemented:
 *  · TEMPERATURE_4MC (Vastitas Borealis' North Pole): pays 4 M€ (the cost line) for one temperature step — the
 *    step's own chain (°C, TR, the heat / ocean bonus steps) is the shared `temperatureRaiseFacts`; with the
 *    scale already full (and no law taking the step) the bonus does nothing, and says so;
 *  · DELEGATE (Viking 1 / 2): under Turmoil Redux the delegate goes onto a resolution of the voting area — the
 *    Parliament's own grant, whose refusal reasons (`PlaceDelegatesOnResolution.previewSkip`) name the loss;
 *    classic Turmoil sends it to a party; with neither, the printed rule says «ignore».
 * `undefined` = the bonus has no table-dependent reading — the generic description applies.
 */
/**
 * The printed cell bonuses that land on a CARD of the player's (`Game.grantSpaceBonus` → `cardBonus`): Amazonis'
 * microbes and animals, Arabia Terra's data and science, the asteroid. One table, so a new such bonus is one row.
 */
const PRINTED_CARD_RESOURCE: ReadonlyMap<SpaceBonus, CardResource> = new Map([
  [SpaceBonus.MICROBE, CardResource.MICROBE],
  [SpaceBonus.ANIMAL, CardResource.ANIMAL],
  [SpaceBonus.DATA, CardResource.DATA],
  [SpaceBonus.SCIENCE, CardResource.SCIENCE],
  [SpaceBonus.ASTEROID, CardResource.ASTEROID],
]);

/**
 * THE PAY-TO-USE PRINTS (`Game.grantSpaceBonus` — a bill, then the thing): the price of one offer and how many the planet
 * has room for. A multiplied print offers each again with a bill of its own, and an offer nobody can pay is skipped.
 */
const PRINTED_OFFER: ReadonlyMap<SpaceBonus, {price: number, room: (game: IGame) => number, tr?: 'oceans' | 'temperature'}> = new Map([
  [SpaceBonus.OCEAN, {price: constants.HELLAS_BONUS_OCEAN_COST, room: (game: IGame) => game.canAddOcean() ? game.max.oceans - game.board.getOceanSpaces().length : 0, tr: 'oceans' as const}],
  [SpaceBonus.TEMPERATURE_4MC, {price: constants.VASTITAS_BOREALIS_NOVA_BONUS_TEMPERATURE_COST, room: (game: IGame) => (game.max.temperature - game.getTemperature()) / 2, tr: 'temperature' as const}],
  [SpaceBonus.COLONY, {price: constants.TERRA_CIMMERIA_COLONY_COST, room: () => Infinity}],
]);

/**
 * The purse the next offer is paid from: the play the cell is asked under (`plan` — a staged card still unpaid), the
 * cell's own bill (`owed` — the first offer is in it) and the M€ the tile brings before the next bill (`brought`).
 */
type OfferPurse = {plan: CanAffordOptions | undefined, owed: number, brought: number};

function offersTaken(player: IPlayer, offer: {price: number, room: (game: IGame) => number, tr?: 'oceans' | 'temperature'}, offers: number, warmed = 0,
  purse: OfferPurse = {plan: undefined, owed: offer.price, brought: 0}): number {
  const most = Math.max(1, Math.min(offers, offer.room(player.game) - (offer.tr === 'temperature' ? warmed : 0)));
  const payable = (count: number): boolean => {
    const bills = Math.max(0, Math.max(purse.owed, offer.price) + offer.price * (count - 1) - purse.brought);
    return player.canAfford({
      ...purse.plan,
      cost: (purse.plan?.cost ?? 0) + bills,
      moneyOnly: (purse.plan?.moneyOnly ?? 0) + bills,
      tr: sumTRSources(purse.plan?.tr, offer.tr === undefined ? {} : {[offer.tr]: count}),
    });
  };
  let taken = 1;
  while (taken < most && payable(taken + 1)) {
    taken++;
  }
  return taken;
}

/** Nothing of the player's takes the unit — nor the very card this tile is placed by, still in hand under the composer. */
function noHolderFor(player: IPlayer, resource: CardResource, sourceCard: CardName | undefined): boolean {
  return player.getResourceCards(resource).length === 0 &&
    ![...player.cardsInHand, ...player.preludeCardsInHand].some((card) => card.name === sourceCard && card.resourceType === resource);
}

function contextualBonusFacts(player: IPlayer, bonus: SpaceBonus, count: number, sourceCard?: CardName, warmed = 0): Array<BoardFact> | undefined {
  const game = player.game;
  const source = {type: 'board-cell' as const, label: 'Cell bonus'};
  // A printed CARD-RESOURCE bonus (Amazonis' microbes and animals) lands on a card of the player's — and with no card
  // that can hold it the engine SKIPS it by name (`AddResourcesToCard` → `SKIP_REASON.noHolder`). The dossier says so
  // before the press instead of promising a resource that will be lost.
  const holderless = PRINTED_CARD_RESOURCE.get(bonus);
  if (holderless !== undefined) {
    if (noHolderFor(player, holderless, sourceCard)) {
      return [{
        ...rule('printed-card-resource-skipped', 'printed-placement-bonus', 'Add to a card',
          'No card of yours can hold it — this bonus will be skipped.', 'neutral'),
        source,
      }];
    }
    return undefined;
  }
  if (bonus === SpaceBonus.TEMPERATURE_4MC) {
    if (divertsTerraforming(player)) {
      return undefined; // A standing law takes the step — its own fact family speaks for it.
    }
    if (game.getTemperature() + warmed * 2 >= game.max.temperature) {
      return [{
        ...rule('printed-temperature-maxed', 'printed-placement-bonus', 'Raise temperature',
          'The temperature is already at its maximum — this cell bonus does nothing.', 'neutral'),
        source,
      }];
    }
    return [{
      id: 'printed-temperature',
      category: 'printed-placement-bonus',
      timing: 'immediate',
      severity: 'info',
      recipient: {kind: 'current-player'},
      title: 'Raise temperature',
      description: 'Pay ${0} M€ to raise the temperature one step (+1 TR)',
      params: offerParams(bonus),
      source,
    }, ...temperatureRaiseFacts(player, 'printed-temperature', count, warmed)];
  }
  if (bonus === SpaceBonus.DELEGATE) {
    if (game.parliament !== undefined) {
      const grant = new PlaceDelegatesOnResolution(player, count, {kind: 'system'});
      const skip = grant.previewSkip();
      if (skip !== undefined) {
        return [{...rule('printed-delegate-skipped', 'printed-placement-bonus', 'Add a delegate to a resolution', skip.reason, 'neutral'), source}];
      }
      return [{
        id: 'printed-delegate',
        category: 'printed-placement-bonus',
        timing: 'immediate',
        severity: 'info',
        recipient: {kind: 'current-player'},
        title: 'Add a delegate to a resolution',
        description: 'Free, from your reserve — you choose the resolution',
        delta: {icon: 'delegate', amount: count, direction: 'gain'},
        source,
      }];
    }
    if (game.turmoil === undefined) {
      return [{...rule('printed-delegate-ignored', 'printed-placement-bonus', 'Send a delegate',
        'Without Turmoil this cell bonus is ignored.', 'neutral'), source}];
    }
    return undefined;
  }
  return undefined;
}

type BonusDescription = {title: string, delta?: BoardFactDelta, deferred: boolean, description?: string, params?: Array<string>};

/** The words of a pay-to-use print name its PRICE — the bill `PRINTED_OFFER` knows, never a bare «pay M€». */
function offerParams(bonus: SpaceBonus): Array<string> {
  return [String(PRINTED_OFFER.get(bonus)?.price ?? 0)];
}

function describeSpaceBonus(bonus: SpaceBonus, count: number): BonusDescription {
  const gain = (icon: string, production = false): BoardFactDelta => ({icon, amount: count, direction: 'gain', production});
  switch (bonus) {
  case SpaceBonus.PLANT: return {title: 'Cell bonus', deferred: false, delta: gain('plants')};
  case SpaceBonus.STEEL: return {title: 'Cell bonus', deferred: false, delta: gain('steel')};
  case SpaceBonus.TITANIUM: return {title: 'Cell bonus', deferred: false, delta: gain('titanium')};
  case SpaceBonus.HEAT: return {title: 'Cell bonus', deferred: false, delta: gain('heat')};
  case SpaceBonus.ENERGY: return {title: 'Cell bonus', deferred: false, delta: gain('energy')};
  case SpaceBonus.DRAW_CARD: return {title: 'Cell bonus', deferred: false, delta: gain('cards')};
  case SpaceBonus.MEGACREDITS: return {title: 'Cell bonus', deferred: false, delta: gain('megacredits')};
  // No descriptions below: the chip already renders the production frame, and
  // "Added to a card you choose" only said the title ("Add to a card") again —
  // five identical restatements when a cell prints several card resources.
  case SpaceBonus.ENERGY_PRODUCTION: return {title: 'Cell bonus', deferred: false, delta: gain('energy', true)};
  case SpaceBonus.MICROBE: return {title: 'Add to a card', deferred: true, delta: gain('microbe')};
  case SpaceBonus.ANIMAL: return {title: 'Add to a card', deferred: true, delta: gain('animal')};
  case SpaceBonus.DATA: return {title: 'Add to a card', deferred: true, delta: gain('data')};
  case SpaceBonus.SCIENCE: return {title: 'Add to a card', deferred: true, delta: gain('science')};
  case SpaceBonus.ASTEROID: return {title: 'Add to a card', deferred: true, delta: gain('asteroid')};
  case SpaceBonus.OCEAN: return {title: 'Place an ocean tile', deferred: true, description: 'Pay ${0} M€ to place an ocean tile', params: offerParams(bonus)};
  case SpaceBonus.TEMPERATURE_4MC: return {title: 'Raise temperature', deferred: true, description: 'Pay ${0} M€ to raise the temperature one step (+1 TR)', params: offerParams(bonus)};
  case SpaceBonus.COLONY: return {title: 'Build a colony', deferred: true, description: 'Pay ${0} M€ to build a colony', params: offerParams(bonus)};
  case SpaceBonus.DELEGATE: return {title: 'Send a delegate', deferred: true};
  // Amazonis Planitia's cell asks AFTER the tile lands («a standard resource of your choice») — the dossier names the
  // choice with the board's own «?» face, never a silent «Cell bonus».
  case SpaceBonus.STANDARD_RESOURCE: return {title: 'Cell bonus', deferred: true, delta: gain('wild'), description: 'Gain a standard resource of your choice'};
  case SpaceBonus._RESTRICTED:
  default: return {title: 'Cell bonus', deferred: false};
  }
}

function countBonuses(bonuses: ReadonlyArray<SpaceBonus>): ReadonlyArray<[SpaceBonus, number]> {
  const counts = new Map<SpaceBonus, number>();
  for (const bonus of bonuses) {
    if (bonus === SpaceBonus._RESTRICTED) {
      continue;
    }
    counts.set(bonus, (counts.get(bonus) ?? 0) + 1);
  }
  // A Map preserves insertion (first-seen) order, so entries() is already ordered.
  return [...counts.entries()];
}

// ---------------------------------------------------------------------------
// Ocean adjacency M€
// ---------------------------------------------------------------------------

function oceanAdjacencyFact(player: IPlayer, space: Space): BoardFact | undefined {
  const {oceans, megacredits, spaceIds} = player.game.board.oceanAdjacencyBonus(player, space);
  if (megacredits <= 0) {
    return undefined;
  }
  return {
    id: 'ocean-adjacency',
    category: 'ocean-adjacency-bonus',
    timing: 'immediate',
    severity: 'positive',
    recipient: {kind: 'current-player'},
    title: 'Adjacent to ocean',
    // The old description ("a tile placed next to an ocean grants M€") only said
    // the title again, and the `Ocean adjacency` source tag said it a THIRD time.
    // What the chip's total genuinely cannot show is the ARITHMETIC — and the
    // per-ocean rate is not always 2 (cards move `oceanBonus`). One ocean needs
    // no breakdown, so it spends no line.
    ...(oceans > 1 ?
      {description: 'Adjacent oceans: ${0} × ${1} M€', params: [String(oceans), String(player.oceanBonus)]} :
      {}),
    delta: {icon: 'megacredits', amount: megacredits, direction: 'gain'},
    // The paying neighbours, from the SAME call that priced them — and what ONE of them pays (TR67's ring).
    spaces: spaceIds,
    each: {delta: {icon: 'megacredits', amount: player.oceanBonus, direction: 'gain'}},
  };
}

/** Passive rule shown when HOVERING an ocean tile — it is an adjacency SOURCE (the
 *  base for the future Ares "source nearby" language). Not a gain to anyone yet. */
function oceanNeighbourRuleFact(player: IPlayer): BoardFact {
  return {
    id: 'ocean-neighbour-rule',
    category: 'ocean-adjacency-bonus',
    timing: 'rule',
    severity: 'info',
    recipient: {kind: 'neutral'},
    title: 'Adjacent placement',
    description: 'A tile placed next to an ocean grants M€ to the player who places it.',
    delta: {icon: 'megacredits', amount: player.oceanBonus, direction: 'gain'},
    source: {type: 'global-rule', label: 'Ocean adjacency'},
  };
}

/**
 * TWO TILES ON ONE CELL (Turmoil Redux TR44 Aquatic Research Station): the
 * placement's own statement that the ocean it covers is NOT replaced — it
 * stays a tile of its own under the city, counts toward nine, and keeps
 * paying every tile placed beside it (`Board.isOceanSpace` reads the pieces).
 * The rate is the same rule `oceanNeighbourRuleFact` states, so the two can
 * never quote different money.
 */
function oceanUnderCityFact(player: IPlayer): BoardFact {
  return {
    id: 'ocean-under-city',
    category: 'ocean-adjacency-bonus',
    timing: 'rule',
    severity: 'info',
    recipient: {kind: 'neutral'},
    title: 'The ocean stays under the city',
    description: 'Two tiles: the ocean still counts and still pays its neighbours.',
    delta: {icon: 'megacredits', amount: player.oceanBonus, direction: 'gain'},
    source: {type: 'global-rule', label: 'Ocean adjacency'},
  };
}

// ---------------------------------------------------------------------------
// Placement's own global-parameter / TR effect
// ---------------------------------------------------------------------------

/** The tile's own oxygen step sets the temperature off (8 %; the map's own threshold) — before the cell's print is paid. */
function oxygenWarms(player: IPlayer, ctx: PlacementPreviewContext): boolean {
  const game = player.game;
  const oxygen = game.getOxygenLevel();
  return ctx.tileType === TileType.GREENERY && ctx.placesTile && oxygen < game.max.oxygen && game.getTemperature() < game.max.temperature &&
    crossesTrackBonus(game.globalParameterTracks, 'oxygen', 'temperature', oxygen, oxygen + 1);
}

/**
 * The global-parameter bump a placement makes is intrinsic to the TILE, not to
 * the eligibility kind. A greenery raises oxygen and a plain ocean raises the
 * ocean parameter EVEN when placed on a cell reserved for the other (Protected
 * Valley / Mangrove put a greenery on an ocean-reserved cell → oxygen, never the
 * ocean track; an ocean can be placed on land → the ocean track). A special
 * tile placed on an ocean cell (Mohole Area) touches NEITHER parameter — its
 * card owns any effect — so keying off the exact tile (not `kind === 'ocean'`)
 * also stops the old false "ocean +1" on those.
 */
function placementEffectFacts(player: IPlayer, space: Space, ctx: PlacementPreviewContext): Array<BoardFact> {
  const game = player.game;
  const out: Array<BoardFact> = [];
  if (ctx.tileType === TileType.GREENERY) {
    out.push(...oxygenRaiseFacts(player, 'effect'));
  } else if (ctx.tileType === TileType.OCEAN) {
    if (game.canAddOcean()) {
      const current = game.board.getOceanSpaces().length;
      out.push(gainFact('effect-ocean', 'placement-effect', 'Raises the ocean parameter',
        {icon: 'ocean', amount: 1, direction: 'gain', current, resulting: current + 1}));
      out.push(...terraformRatingFact(player, 'effect-tr-ocean', 1, 'Oceans'));
      // `onOceanPlaced` tests the count AFTER the tile is down, so the preview
      // asks about the resulting count.
      out.push(...oceanPlanetaryEventFacts(player, space, current + 1));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Turmoil Redux — the greenery revision and the party effects' reactions
// ---------------------------------------------------------------------------

/**
 * THE GREENERY REVISION (Turmoil Redux, rulebook p.3): a greenery is worth
 * `REDUX_GREENERY_TILE_TR` for the TILE itself, on top of the oxygen it
 * raises — the constant `ParliamentHandler.onGreeneryPlaced` pays, in every
 * phase. Without it the preview said +1 TR where the commit paid +2, and a
 * greenery with oxygen maxed read as «nothing happens» while it still pays 1.
 */
function greeneryRevisionFacts(player: IPlayer, ctx: PlacementPreviewContext): Array<BoardFact> {
  if (player.game.parliament === undefined || ctx.tileType !== TileType.GREENERY) {
    return [];
  }
  const current = player.terraformRating;
  return [{
    ...gainFact('redux-greenery-tile-tr', 'placement-effect', 'Terraform rating',
      {icon: 'tr', amount: REDUX_GREENERY_TILE_TR, direction: 'gain', current, resulting: current + REDUX_GREENERY_TILE_TR}),
    reason: GREENERY_TILE_TR_SOURCE_NAME,
  }];
}

/**
 * THE PARTY EFFECTS the placing seat HOLDS right now (Turmoil Redux) — read
 * through the predicate the live hooks read (`Parliament.hasPartyEffect`),
 * paid by the rules `PartyEffects.ts` declares:
 *   · the Greens: 2 M€ per TR step and +1 M€ production per plant / heat
 *     production step — both summed from the facts this preview ALREADY
 *     states (the oxygen step, the chained temperature step, a revision
 *     greenery's own TR, a heat-production bonus step), so the payout can
 *     never disagree with the TR row above it;
 *   · Mars First: 1 steel for a tile placed on Mars, and a card for a city
 *     (`onTilePlaced`, which the engine runs for a placed tile outside the
 *     World Government's phase).
 * Nothing for a seat outside the parliament, nothing without the effect.
 */
function partyReactionFacts(player: IPlayer, space: Space, ctx: PlacementPreviewContext, facts: ReadonlyArray<BoardFact>): Array<BoardFact> {
  const parliament = player.game.parliament;
  if (parliament === undefined || !parliament.participates(player, 'party-effects')) {
    return [];
  }
  const out: Array<BoardFact> = [];
  const mine = facts.filter((f) => f.recipient.kind === 'current-player' && f.delta !== undefined && f.delta.direction === 'gain' &&
    (f.timing === 'immediate' || f.timing === 'on-confirm'));
  if (parliament.hasPartyEffect(player, PartyName.GREENS)) {
    const tr = mine.filter((f) => f.delta?.icon === 'tr').reduce((sum, f) => sum + (f.delta?.amount ?? 0), 0);
    if (tr > 0) {
      out.push({
        ...gainFact('redux-greens-tr', 'placement-effect', 'Greens',
          {icon: 'megacredits', amount: GREENS_MEGACREDITS_PER_TR * tr, direction: 'gain'}),
        description: 'Party effect: 2 M€ for each TR step you gain',
      });
    }
    const steps = mine.filter((f) => f.delta?.production === true && (f.delta.icon === 'plants' || f.delta.icon === 'heat'))
      .reduce((sum, f) => sum + (f.delta?.amount ?? 0), 0);
    if (steps > 0) {
      out.push({
        ...gainFact('redux-greens-production', 'placement-effect', 'Greens',
          {icon: 'megacredits', amount: steps, direction: 'gain', production: true}),
        description: 'Party effect: your M€ production rises with your plant or heat production',
      });
    }
  }
  // The party answers A TILE PLACED on Mars (never a marker) — a city TIER
  // (Skyscrapers) is one too, though the cell itself pays it nothing again.
  if (parliament.hasPartyEffect(player, PartyName.MARS) && ctx.placesTile && ctx.firesTileTriggers &&
      !governmentActs(player.game) && space.spaceType !== SpaceType.COLONY) {
    out.push({
      ...gainFact('redux-mars-first-steel', 'placement-effect', 'Mars First', {icon: 'steel', amount: 1, direction: 'gain'}),
      description: 'Party effect: 1 steel for each tile you place on Mars',
    });
    if (ctx.countsAsCity) {
      out.push({
        ...gainFact('redux-mars-first-card', 'placement-effect', 'Mars First', {icon: 'cards', amount: 1, direction: 'gain'}),
        description: 'Party effect: draw a card for each city you place on Mars',
      });
    }
  }
  return out;
}

/**
 * THE ENACTED RESOLUTION's passive in the dossier (Turmoil Redux) — through
 * the resolution's OWN twin (`ResolutionPassive.placementFacts`, co-located
 * with the live hook), fed the facts this preview already states for the
 * cell, so the promise and the payout stand on one reading. Nothing for a
 * seat outside the parliament, nothing without a tile passive.
 */
function resolutionPassiveFacts(player: IPlayer, space: Space, ctx: PlacementPreviewContext, facts: ReadonlyArray<BoardFact>): Array<BoardFact> {
  const parliament = player.game.parliament;
  const enacted = parliament?.enactedDefinition();
  const passive = enacted?.passive;
  if (parliament === undefined || enacted === undefined || passive?.placementFacts === undefined || !parliament.participates(player, 'enactment')) {
    return [];
  }
  const mine = facts.filter((f) => f.recipient.kind === 'current-player' && f.delta !== undefined && f.delta.direction === 'gain' &&
    (f.timing === 'immediate' || f.timing === 'on-confirm'));
  return passive.placementFacts({
    player,
    space,
    onMars: space.spaceType !== SpaceType.COLONY,
    placesTile: ctx.placesTile,
    firesTilePassive: ctx.placesTile && !governmentActs(player.game),
    grantsPlacementBonus: ctx.grantsPlacementBonus && !governmentActs(player.game),
    countsAsCity: ctx.countsAsCity,
    facts: mine,
    owners: facts.filter((f) => f.category === 'tile-owner-benefit' && f.recipient.kind !== 'current-player' && f.delta !== undefined),
    gain: (id, delta, description, opts) => ({
      ...gainFact(`redux-resolution-${id}`, 'placement-effect', enacted.text.name, delta),
      ...(description !== undefined ? {description} : {}),
      ...(opts?.params !== undefined ? {params: opts.params} : {}),
      ...(opts?.spaces !== undefined ? {spaces: opts.spaces} : {}),
    }),
  });
}

// ---------------------------------------------------------------------------
// Ares PLANETARY EVENTS — the board-wide consequence of moving a parameter
// ---------------------------------------------------------------------------

/**
 * One tile can set off an event that rewrites the whole map: the 6th ocean wipes
 * every dust storm AND pays the placer +1 TR; a later ocean count drops two new
 * erosions; the oxygen / temperature thresholds turn every existing hazard of a
 * kind SEVERE, which doubles what each one charges every future neighbour.
 *
 * None of it used to be previewed — the player met a second, board-wide event
 * only after confirming, which is precisely the surprise this panel exists to
 * prevent. The trip condition is `AresHazards.wouldFire` (the predicate the live
 * `testConstraint` runs) and the affected counts come from the same filters the
 * mutators walk, so the promise cannot drift from the commit.
 */
function hazardDataFor(player: IPlayer): HazardData | undefined {
  const game = player.game;
  if (game.gameOptions.aresExtension !== true) {
    return undefined;
  }
  return game.aresData?.hazardData;
}

/** What the erosion event places, with `free` land cells left for it. */
function erosionsAppearText(free: number, severe: boolean): string {
  if (free === 0) {
    return 'No erosion tile is placed: the map has no free land';
  }
  if (free === 1) {
    return severe ?
      'One SEVERE erosion tile is placed on the map: no free land is left for the second' :
      'One erosion tile is placed on the map: no free land is left for the second';
  }
  return severe ?
    'Two SEVERE erosion tiles are placed on the map' :
    'Two erosion tiles are placed on the map';
}

/** The two events an OCEAN placement can trigger via the ocean COUNT. */
function oceanPlanetaryEventFacts(player: IPlayer, target: Space, resultingOceans: number): Array<BoardFact> {
  const hazardData = hazardDataFor(player);
  if (hazardData === undefined) {
    return [];
  }
  const game = player.game;
  const out: Array<BoardFact> = [];

  if (AresHazards.wouldFire(hazardData.removeDustStormsOceanCount, resultingOceans)) {
    const cleared = AresHazards.spacesToClearDustStorms(game);
    out.push({
      id: 'ares-event-dust-storms-recede',
      category: 'hazard-cleanup',
      timing: 'immediate',
      severity: 'premium',
      recipient: {kind: 'current-player'},
      title: 'Planetary event: dust storms recede',
      // The TR is granted whether or not any storm is actually on the board, so
      // the count is a detail of the event, never its precondition.
      ...(cleared.length > 0 ? {description: 'Clears every dust storm · ${0} on the board', params: [String(cleared.length)]} : {}),
      // The very tiles the event wipes — from the same filter the mutator walks.
      ...(cleared.length > 0 ? {spaces: cleared.map((s) => s.id)} : {}),
    });
    // Reuses the solar-phase waiver: WGT crosses thresholds without paying TR.
    // (Paid to whoever's ocean the count is read behind — the bot's, where its corporation answers this ocean with its own.)
    const taker = AutomaCorporations.answersOceanWithOcean(game) ? marsBotOf(game) : player;
    out.push(...terraformRatingFact(taker, 'ares-event-dust-storms-tr', 1, 'Planetary event')
      .map((fact): BoardFact => (taker.id === player.id ? fact : {...fact, recipient: {kind: 'player', color: taker.color}})));
  }

  // Ordered as `onOceanPlaced` runs them: erosions appear, then storms recede.
  // Listed after the reward on purpose — the RISK block is where it lands.
  if (AresHazards.erosionPlacementEnabled(game) &&
      AresHazards.wouldFire(hazardData.erosionOceanCount, resultingOceans)) {
    // The live rule drops SEVERE erosions once the severe-erosion temperature
    // threshold has already been consumed.
    const severe = hazardData.severeErosionTemperature.available !== true;
    // …and as many as there is free land for — the placement's own filter, less the cell this very ocean takes.
    const free = AresHazards.spacesForRandomHazard(game).filter((s) => s.id !== target.id).length;
    out.push({
      id: 'ares-event-erosions-appear',
      category: 'hazard-penalty',
      timing: 'warning',
      severity: free === 0 ? 'info' : 'warning',
      recipient: {kind: 'neutral'},
      title: 'Planetary event: erosions appear',
      description: erosionsAppearText(free, severe),
    });
  }
  return out;
}

/**
 * The "every hazard of this kind becomes severe" events. Emitted ONLY when
 * something would actually change — the live rule consumes the threshold either
 * way but only logs a real upgrade, and announcing "0 affected" would spend a
 * line of a finite panel on a non-event.
 */
function intensifyEventFact(
  player: IPlayer,
  id: string,
  title: string,
  from: TileType,
  fires: boolean): Array<BoardFact> {
  if (!fires) {
    return [];
  }
  const affected = AresHazards.spacesToMakeSevere(player.game, from);
  if (affected.length === 0) {
    return [];
  }
  return [{
    id,
    category: 'hazard-penalty',
    timing: 'warning',
    severity: 'warning',
    recipient: {kind: 'neutral'},
    title,
    description: 'Becomes severe: ${0} · building next to one then costs −2',
    params: [String(affected.length)],
    // The hazards the event upgrades — from the same filter the mutator walks.
    spaces: affected.map((s) => s.id),
  }];
}

/**
 * `+N TR` — suppressed during the World Government phase, which raises the
 * parameter WITHOUT awarding terraform rating (`Game.increaseOxygenLevel` /
 * `increaseTemperature` gate the whole rating block on `phase !== SOLAR`).
 * Showing a TR gain that the commit won't grant is exactly the surprise this
 * preview exists to prevent.
 */
function terraformRatingFact(player: IPlayer, id: string, steps: number, reason: string): Array<BoardFact> {
  if (governmentActs(player.game)) {
    return [];
  }
  const current = player.terraformRating;
  // `reason` names what moved the TR pool — several of these merge into ONE
  // «TR 20 → 22» row, and the breakdown must say «Oxygen +1 · Greenery tile +1».
  return [{...gainFact(id, 'placement-effect', 'Terraform rating',
    {icon: 'tr', amount: steps, direction: 'gain', current, resulting: current + steps}), reason}];
}

/**
 * Raising OXYGEN, plus the CHAIN it can set off. Crossing 8% raises the
 * temperature for free (`Game.increaseOxygenLevel`), which can itself cross a
 * heat-production step or the 0 °C free-ocean step. The player is about to place
 * ONE greenery; without this they discover a second terraforming action (and a
 * second TR) only after confirming.
 */
function oxygenRaiseFacts(player: IPlayer, idPrefix: string, steps = 1): Array<BoardFact> {
  const game = player.game;
  const current = game.getOxygenLevel();
  if (current >= game.max.oxygen) {
    return [];
  }
  const applied = Math.min(steps, game.max.oxygen - current);
  const resulting = current + applied;
  const out: Array<BoardFact> = [
    gainFact(`${idPrefix}-oxygen`, 'placement-effect', 'Raises oxygen',
      {icon: 'oxygen', amount: applied, direction: 'gain', unit: '%', current, resulting}),
    ...terraformRatingFact(player, `${idPrefix}-tr-oxygen`, applied, 'Oxygen'),
  ];
  // The 8% bonus step. NOT gated on the solar phase — `increaseOxygenLevel`
  // raises the temperature outside its `phase !== SOLAR` block.
  // Amazonis Planitia's 7 % card — inside the reward gate (`Game.increaseOxygenLevel`), never for MarsBot (no hand).
  if (!governmentActs(game) && !player.isMarsBot &&
    crossesTrackBonus(game.globalParameterTracks, 'oxygen', 'drawcard', current, resulting)) {
    out.push({
      ...gainFact(`${idPrefix}-oxygen-card`, 'placement-effect', 'Oxygen bonus step', {icon: 'cards', amount: 1, direction: 'gain'}),
      description: 'Crossing the bonus step draws you a card.',
    });
  }
  // The map's own step (8 %; 11 % on Amazonis Planitia — `game.globalParameterTracks`), named at the map's threshold.
  if (crossesTrackBonus(game.globalParameterTracks, 'oxygen', 'temperature', current, resulting)) {
    const eleven = game.globalParameterTracks.oxygen.some((t) => t.bonus === 'temperature' && t.value === 11);
    out.push(chainNote(`${idPrefix}-oxygen-chain`, 'Oxygen bonus step',
      eleven ? 'Reaching 11% oxygen also raises the temperature one step.' : 'Reaching 8% oxygen also raises the temperature one step.'));
    out.push(...temperatureRaiseFacts(player, `${idPrefix}-oxygen-bonus`, 1));
  }
  // Ares: `increaseOxygenLevel` runs `onOxygenChange` LAST, after the 8%
  // temperature chain — the facts mirror that order.
  const hazardData = hazardDataFor(player);
  if (hazardData !== undefined) {
    out.push(...intensifyEventFact(player, `${idPrefix}-ares-dust-storms-severe`,
      'Planetary event: dust storms intensify', TileType.DUST_STORM_MILD,
      AresHazards.wouldFire(hazardData.severeDustStormOxygen, resulting)));
  }
  return out;
}

/**
 * Raising TEMPERATURE, plus its own bonus steps: heat production at −24 °C and
 * −20 °C, and a FREE ocean placement at 0 °C (`Game.increaseTemperature`).
 */
function temperatureRaiseFacts(player: IPlayer, idPrefix: string, steps = 1, warmed = 0): Array<BoardFact> {
  const game = player.game;
  // (`warmed` — the steps this very placement has raised by then: the greenery's oxygen warms Mars, and the North Pole's
  // own degree behind it starts where that one ended — the −24 °C heat step was promised to both.)
  const current = game.getTemperature() + warmed * 2;
  if (current >= game.max.temperature) {
    return [];
  }
  const applied = Math.min(steps, (game.max.temperature - current) / 2);
  const resulting = current + applied * 2;
  const out: Array<BoardFact> = [
    gainFact(`${idPrefix}-temperature`, 'placement-effect', 'Raises temperature',
      {icon: 'temperature', amount: applied * 2, direction: 'gain', unit: '°C', current, resulting}),
    ...terraformRatingFact(player, `${idPrefix}-tr-temperature`, applied, 'Temperature'),
  ];
  // Heat production steps are inside the `phase !== SOLAR` block upstream.
  if (!governmentActs(game)) {
    const crossed = [constants.TEMPERATURE_BONUS_FOR_HEAT_1, constants.TEMPERATURE_BONUS_FOR_HEAT_2]
      .filter((threshold) => current < threshold && resulting >= threshold).length;
    if (crossed > 0) {
      const heat = player.production.get(Resource.HEAT);
      out.push({
        ...gainFact(`${idPrefix}-temperature-heat`, 'placement-effect', 'Temperature bonus step',
          {icon: 'heat', amount: crossed, direction: 'gain', production: true, current: heat, resulting: heat + crossed}),
        description: 'Crossing the bonus step raises your heat production.',
      });
    }
    // Amazonis Planitia's −12 °C plant production (MarsBot takes 2 M€ instead — the engine's substitution).
    if (!player.isMarsBot && crossesTrackBonus(game.globalParameterTracks, 'temperature', 'plant', current, resulting)) {
      const plants = player.production.get(Resource.PLANTS);
      out.push({
        ...gainFact(`${idPrefix}-temperature-plant`, 'placement-effect', 'Temperature bonus step',
          {icon: 'plants', amount: 1, direction: 'gain', production: true, current: plants, resulting: plants + 1}),
        description: 'Crossing the bonus step raises your plant production.',
      });
    }
  }
  if (current < constants.TEMPERATURE_FOR_OCEAN_BONUS && resulting >= constants.TEMPERATURE_FOR_OCEAN_BONUS && game.canAddOcean()) {
    out.push(chainNote(`${idPrefix}-temperature-ocean`, 'Temperature bonus step',
      'Reaching 0 °C lets you place a free ocean tile.'));
  }
  // Ares: the temperature this placement drives can also intensify erosions —
  // reachable from a GREENERY through the 8% oxygen chain.
  const hazardData = hazardDataFor(player);
  if (hazardData !== undefined) {
    out.push(...intensifyEventFact(player, `${idPrefix}-ares-erosions-severe`,
      'Planetary event: erosions intensify', TileType.EROSION_MILD,
      AresHazards.wouldFire(hazardData.severeErosionTemperature, resulting)));
  }
  return out;
}

/** A quiet "and this triggers …" line that introduces a chained bonus step. */
function chainNote(id: string, title: string, description: string): BoardFact {
  return {
    id,
    category: 'placement-effect',
    timing: 'immediate',
    severity: 'premium',
    recipient: {kind: 'current-player'},
    title,
    description,
  };
}

// ---------------------------------------------------------------------------
// City / greenery endgame VP scoring (recipient-aware)
// ---------------------------------------------------------------------------

/** For an EXISTING tile (hover): who scores it at endgame. */
function existingTileScoringFacts(player: IPlayer, space: Space): Array<BoardFact> {
  const board = player.game.board;
  const out: Array<BoardFact> = [];
  const rawOwner = space.player?.color ?? space.coOwner?.color;
  // The NEUTRAL owner (a solo game's setup cities/greeneries) is not a scoring
  // participant — its city scores nobody at game end, so a fact promising it
  // «+1 VP» is false, and the client rendered its recipient as a raw «NEUTRAL».
  // (MarsBot's bronze IS a scoring participant and stays.)
  const ownerColor = rawOwner === 'neutral' ? undefined : rawOwner;
  // Turmoil Redux (the greenery revision): a greenery is worth 1 TR when
  // placed and NO endgame VP — the same rule `calculateVictoryPoints` reads.
  if (Board.isGreenerySpace(space) && ownerColor !== undefined && player.game.parliament === undefined) {
    out.push(vpFact('score-greenery', 'city-greenery-scoring', 'Greenery scores at game end', recipientFor(player, ownerColor), 0, 1, '+1 VP at game end for its owner.'));
  }
  // …and what the greenery is worth to its NEIGHBOURS (TR67): every adjacent city scores it at the end for ITS owner
  // — once per tier of a stack, a NEUTRAL city for nobody (`calculateVictoryPoints`; the placement preview's twin).
  // Under Turmoil Redux this is the only point a greenery is worth at all.
  if (Board.isGreenerySpace(space)) {
    for (const adj of adjacentCitySpaces(board, space)) {
      const cityOwner = adj.player?.color ?? adj.coOwner?.color;
      if (cityOwner !== undefined && cityOwner !== 'neutral') {
        out.push({
          ...vpFact(`score-greenery-city-${adj.id}`, 'city-greenery-scoring', 'Adjacent city scores at game end',
            recipientFor(player, cityOwner), 0, Board.cityTiersOf(adj)),
          spaces: [adj.id],
        });
      }
    }
  }
  if (Board.isCitySpace(space) && ownerColor !== undefined) {
    const greeneries = board.getAdjacentSpaces(space).filter(Board.isGreenerySpace);
    const tiers = Board.cityTiersOf(space);
    if (tiers > 1) {
      // A CITY STACK (Skyscrapers): every tier scores the cell's adjacent
      // greeneries on its own — one fact per tier, the same rows the score
      // explorer prints, so the popover and the final breakdown agree.
      for (let tier = 1; tier <= tiers; tier++) {
        out.push(cityTierScoringFact(`score-city-tier-${tier}`, recipientFor(player, ownerColor), greeneries.length, tier, tiers, greeneries.map((s) => s.id)));
      }
    } else {
      out.push(cityScoringFact('score-city', recipientFor(player, ownerColor), greeneries.length, false, greeneries.map((s) => s.id)));
    }
  }
  // Special-tile own scoring — shown SEPARATELY from (and in addition to) the
  // city-greenery rule above. Capital ALSO counts as a city, so it gets BOTH.
  const tt = space.tile?.tileType;
  if (ownerColor !== undefined) {
    out.push(...specialTileAdjacencyVpFacts(board, space, tt, recipientFor(player, ownerColor), 'score'));
  }
  // Neural Instance (MarsBot's Local Neural Instance): +1 VP per adjacent space
  // NOT occupied by the human — i.e. empty or holding a MarsBot tile — at game
  // end (mirrors AutomaScoring). Its placement rule forbids reserved neighbors,
  // so the empty/bot-tile reading is total.
  if (tt === TileType.NEURAL_INSTANCE && ownerColor !== undefined) {
    const unoccupied = board.getAdjacentSpaces(space)
      .filter((adj) => adj.tile === undefined || adj.player?.color === ownerColor)
      .length;
    out.push(adjacencyVpFact('score-neural-instance', recipientFor(player, ownerColor), unoccupied,
      'Neural Instance scores for unoccupied neighbors',
      'Scores +1 VP for MarsBot per adjacent space you do not occupy (empty or a MarsBot tile) at game end.',
      'No qualifying adjacent spaces yet.'));
  }
  return out;
}

/**
 * A special tile's OWN adjacency-based endgame VP — Capital scores per adjacent
 * OCEAN, Commercial District per adjacent CITY (`victoryPoints: {oceans|cities,
 * nextToThis}` on those cards). Shared by the hover ("what this tile scores") and
 * the placement preview ("what it WILL score here"), so the two can never drift:
 * before this existed, hovering a placed Capital explained its ocean VP but the
 * preview that decided WHERE to put it said nothing.
 */
function specialTileAdjacencyVpFacts(
  board: Board,
  space: Space,
  tileType: TileType | undefined,
  recipient: BoardFactRecipient,
  idPrefix: 'score' | 'place'): Array<BoardFact> {
  const future = idPrefix === 'place';
  if (tileType === TileType.CAPITAL) {
    const oceans = board.getAdjacentSpaces(space).filter(Board.isOceanSpace);
    return [adjacencyVpFact(`${idPrefix}-capital`, recipient, oceans.length,
      future ? 'Capital will score for adjacent oceans' : 'Capital scores for adjacent oceans',
      future ?
        'Scores +1 VP per adjacent ocean at game end (including oceans placed next to it later).' :
        'Scores +1 VP per adjacent ocean at game end.',
      'No adjacent oceans yet.',
      oceans.map((s) => s.id), 1)];
  }
  if (tileType === TileType.COMMERCIAL_DISTRICT) {
    // The QUANTITY its card scores (`Counter`: `cities` with `nextToThis`) —
    // a stack beside the district is as many cities as it has tiers; the
    // lit cells stay the cells.
    const cities = adjacentCitySpaces(board, space);
    return [adjacencyVpFact(`${idPrefix}-commercial`, recipient, adjacentCityTiers(board, space),
      future ? 'Commercial District will score for adjacent cities' : 'Commercial District scores for adjacent cities',
      future ?
        'Scores +1 VP per adjacent city at game end (any player\'s, including cities placed next to it later).' :
        'Scores +1 VP per adjacent city at game end.',
      'No adjacent cities yet.',
      cities.map((s) => s.id))];
  }
  return [];
}

/** A generic "+N VP per adjacent X" endgame fact (no +0 badge when the count is 0).
 *  `spaces` — the qualifying neighbours (attached only with the badge, so a
 *  zero-count line never lights cells). */
function adjacencyVpFact(id: string, recipient: BoardFactRecipient, count: number, title: string, descWith: string, descNone: string, spaces?: ReadonlyArray<SpaceId>, eachVp?: number): BoardFact {
  if (count > 0) {
    const fact = vpFact(id, 'future-scoring', title, recipient, 0, count, descWith);
    // `eachVp` — what ONE named neighbour is worth, when every one is worth the same (Capital's oceans; TR67's ring).
    return spaces !== undefined && spaces.length > 0 ? {...fact, spaces, ...(eachVp !== undefined ? {each: {vp: eachVp}} : {})} : fact;
  }
  return {id, category: 'future-scoring', timing: 'endgame', severity: 'info', recipient, title, description: descNone};
}

/**
 * One city-scoring fact, recipient-aware. With ≥1 adjacent greenery it shows the
 * `+N VP` endgame badge; with NONE it shows an honest count line — NEVER a "+0 VP"
 * reward chip (which reads as a null bonus).
 */
function cityScoringFact(id: string, recipient: BoardFactRecipient, greeneries: number, future: boolean, spaces?: ReadonlyArray<SpaceId>): BoardFact {
  const title = future ? 'City will score for adjacent greeneries' : 'City scores for adjacent greeneries';
  if (greeneries > 0) {
    const fact = vpFact(id, 'city-greenery-scoring', title, recipient, 0, greeneries,
      future ?
        'Scores +1 VP per adjacent greenery at game end (and any placed next to it later).' :
        'Scores +1 VP per adjacent greenery at game end.');
    return spaces !== undefined && spaces.length > 0 ? {...fact, spaces, each: {vp: 1}} : fact;
  }
  return {
    id,
    category: 'city-greenery-scoring',
    timing: 'endgame',
    severity: 'info',
    recipient,
    title,
    description: 'No adjacent greeneries yet.',
  };
}

/**
 * ONE TIER of a city STACK (Skyscrapers) scoring the cell's adjacent
 * greeneries on its own — the hover's per-tier row («Tier 2 of 2 scores for
 * adjacent greeneries · +3 VP»), one per tier, so the popover reads the same
 * rows the final score breakdown prints.
 */
function cityTierScoringFact(id: string, recipient: BoardFactRecipient, greeneries: number, tier: number, tiers: number, spaces: ReadonlyArray<SpaceId>): BoardFact {
  const params = [String(tier), String(tiers)];
  if (greeneries > 0) {
    const fact = vpFact(id, 'city-greenery-scoring', 'Tier ${0} of ${1} scores for adjacent greeneries', recipient, 0, greeneries,
      'Each tier of the stack scores +1 VP per adjacent greenery at game end, separately.');
    return {...fact, params, ...(spaces.length > 0 ? {spaces, each: {vp: 1}} : {})};
  }
  return {
    id,
    category: 'city-greenery-scoring',
    timing: 'endgame',
    severity: 'info',
    recipient,
    title: 'Tier ${0} of ${1} scores for adjacent greeneries',
    params,
    description: 'No adjacent greeneries yet.',
  };
}

/**
 * The PLACEMENT preview of a city TIER (Skyscrapers): what the stack will
 * score once the tier stands — the cell's adjacent greeneries once more, on
 * top of what the stack scores today («2 tiers: 3 → 6 VP»). Honest at zero:
 * a stack beside no greenery scores nothing for now.
 */
function cityTierPlacementFact(greeneries: ReadonlyArray<Space>, tiers: number): BoardFact {
  const params = [String(tiers), String(tiers + 1)];
  const spaces = greeneries.map((s) => s.id);
  if (greeneries.length > 0) {
    const fact = vpFact('place-city-tier', 'city-greenery-scoring', 'City stack: ${0} → ${1} tiers', {kind: 'current-player'},
      greeneries.length * tiers, greeneries.length * (tiers + 1),
      'The new tier scores +1 VP per adjacent greenery at game end, separately from the cities under it (and any greenery placed next to the stack later).');
    return {...fact, params, spaces};
  }
  return {
    id: 'place-city-tier',
    category: 'city-greenery-scoring',
    timing: 'endgame',
    severity: 'info',
    recipient: {kind: 'current-player'},
    title: 'City stack: ${0} → ${1} tiers',
    params,
    description: 'No adjacent greeneries yet — every tier will score each greenery placed next to the stack later.',
  };
}

/**
 * For a PLACEMENT preview: the endgame VP this placement creates, and for whom.
 * `tileType` (when known) identifies a COMPOSITE tile whose scoring its placement
 * `kind` can't convey — an `upgradeable-ocean` placement is Ocean City (counts as
 * a CITY → scores for adjacent greeneries) OR Ocean Farm / Ocean Sanctuary (do
 * not). New Holland (its own kind) likewise counts as a city.
 */
function placementScoringFacts(player: IPlayer, space: Space, ctx: PlacementPreviewContext): Array<BoardFact> {
  const board = player.game.board;
  const out: Array<BoardFact> = [];
  // Scoring follows what the tile COUNTS AS, derived from the real tile identity
  // (the eligibility kind can't tell Ocean City from Ocean Farm, nor a greenery
  // placed on an ocean cell / a city placed on an isolated cell from the plain
  // kind). `previewContext` resolves the exact tile; the `*_TILES` sets say what
  // it counts as. A composite over-ocean tile that counts as a CITY scores for
  // adjacent greeneries exactly like a city.
  const {countsAsCity, countsAsGreenery} = ctx;
  if (ctx.stacking) {
    // A CITY TIER: the stack's scoring, not a fresh city's — the tile's own
    // special VP (Capital's oceans) belongs to the base tile and stays as is.
    const greeneries = board.getAdjacentSpaces(space).filter(Board.isGreenerySpace);
    out.push(cityTierPlacementFact(greeneries, Board.cityTiersOf(space)));
    return out;
  }
  // The tile's OWN adjacency VP (Capital / Commercial District) — the same rule
  // the hover shows for an already-placed one.
  out.push(...specialTileAdjacencyVpFacts(board, space, ctx.tileType, {kind: 'current-player'}, 'place'));
  if (countsAsCity) {
    const greeneries = board.getAdjacentSpaces(space).filter(Board.isGreenerySpace);
    out.push(cityScoringFact('place-city', {kind: 'current-player'}, greeneries.length, true, greeneries.map((s) => s.id)));
  }
  if (countsAsGreenery) {
    // The greenery itself scores +1 VP for the placing player. NO description:
    // the title, the `+1 VP` badge and the "At game end" section heading already
    // said it three times over. Under Turmoil Redux the greenery revision
    // trades that VP for +1 TR at placement — no endgame fact to promise.
    if (player.game.parliament === undefined) {
      out.push(vpFact('place-greenery-self', 'city-greenery-scoring', 'Greenery scores at game end', {kind: 'current-player'}, 0, 1));
    }
    // Each adjacent city scores +1 more for ITS owner — possibly an opponent.
    // The recipient GROUP names the owner, so a description repeating "for its
    // owner" adds nothing the layout doesn't carry. A NEUTRAL city (a solo
    // game's setup city) scores NOBODY — promising it a VP was false, and the
    // client rendered the recipient as a raw «NEUTRAL». A STACK scores the
    // greenery once PER TIER (`calculateVictoryPoints` — «each city in the
    // stack scores separately»), so its owner gets as many VP as it has tiers.
    for (const adj of adjacentCitySpaces(board, space)) {
      const ownerColor = adj.player?.color ?? adj.coOwner?.color;
      if (ownerColor !== undefined && ownerColor !== 'neutral') {
        out.push({
          ...vpFact(
            `place-greenery-city-${adj.id}`,
            'city-greenery-scoring',
            'Adjacent city scores at game end',
            recipientFor(player, ownerColor),
            0, Board.cityTiersOf(adj)),
          spaces: [adj.id],
        });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Card-driven facts — the placing card + everyone's placement triggers
// ---------------------------------------------------------------------------

/** What the previewed placement will actually put down, resolved once. */
function previewContext(
  kind: BoardPlacementKind,
  tileType: TileType | undefined,
  cleared: boolean,
  covering: boolean,
  bonusesCovered: boolean,
  placementEffect: PlacementEffect = 'tile',
  stacking = false,
  printedBonusMultiplier = 1,
  government = false): PlacementPreviewContext {
  const placesTile = placementEffect === 'tile';
  const removesTile = placementEffect === 'remove';
  const tile = placesTile ? placedTileType(kind, tileType) : undefined;
  return {
    kind,
    tileType: tile,
    cleared,
    covering,
    bonusesCovered,
    countsAsCity: tile !== undefined && CITY_TILES.has(tile),
    countsAsOcean: tile !== undefined && OCEAN_TILES.has(tile),
    countsAsGreenery: tile !== undefined && GREENERY_TILES.has(tile),
    placesTile,
    // A city TIER pays no printed bonus again — `Game.addTile` with `stacking`
    // never reaches `grantPlacementBonuses` (it grants the ocean adjacency
    // alone, which the ocean fact reads off `stacking`). A REMOVAL grants nothing either:
    // the cell's bonuses were paid at the placement and are not returned.
    // …nor does the WORLD GOVERNMENT's tile (`Game.addTile` — the bonuses only outside SOLAR; P67 · GK).
    grantsPlacementBonus: placementEffect !== 'marker' && !removesTile && !stacking && !government,
    firesTileTriggers: placementEffect !== 'marker' && !removesTile,
    stacking,
    removesTile,
    printedBonusMultiplier: Math.max(1, Math.floor(printedBonusMultiplier)),
  };
}

/**
 * WHAT A REMOVAL DOES (`placementEffect: 'remove'` — Water Export's «the
 * First Player removes 1 ocean tile»): the facts of a tile LEAVING the cell,
 * read from the same rule sources the commit will act by — never a guess.
 *  · the ocean count drops by one (it is read off the board, `Game.removeTile`
 *    moves nothing else), so the parameter's own line reads current → current − 1;
 *  · NOBODY loses a terraform rating (a rating is never taken back), and the
 *    cell's printed bonuses are not returned — stated out loud, because a
 *    silent removal is exactly the defect;
 *  · the special tiles that SCORE PER ADJACENT OCEAN (Capital) lose one point
 *    for their owner at the end — the same predicate `specialTileAdjacencyVpFacts`
 *    counts on the way in, walked over the neighbours on the way out.
 * Only for a cell that carries a plain ocean: any other cell is not a legal pick
 * and gets its illegal reason instead.
 */
function tileRemovalFacts(player: IPlayer, space: Space, ctx: PlacementPreviewContext): Array<BoardFact> {
  if (!ctx.removesTile || !Board.hasPlainOcean(space)) {
    return [];
  }
  const game = player.game;
  const board = game.board;
  const out: Array<BoardFact> = [];
  const current = board.getOceanSpaces().length;
  out.push({
    id: 'remove-ocean', category: 'placement-effect', timing: 'immediate', severity: 'warning', recipient: {kind: 'nobody'},
    title: 'The ocean tile leaves the board',
    description: 'The ocean count drops by one. The cell\'s bonuses are not returned; an ocean placed here later pays them again.',
    delta: {icon: 'ocean', amount: 1, direction: 'cost', current, resulting: current - 1},
  });
  // WHAT THE REMOVAL UNCOVERS — the see-through's words (the «ПРОСВЕТ» law, TR47); under a TR44 city that is the
  // city staying, said ONCE under the family's own id (К-W1, PL-335).
  out.push(...uncoverFacts(space, 'ocean', 'removal', buriedOceanOf(space) !== undefined ? 'remove-ocean-under-city' : undefined));
  out.push(rule('remove-ocean-no-tr', 'placement-effect', 'Nobody loses TR',
    'The player who placed the ocean keeps the terraform rating it paid.', 'nobody'));
  // The neighbours that SCORE PER ADJACENT OCEAN — their owner is one point poorer at the end.
  out.push(...capitalOceanLossFacts(board, space, 'remove-capital'));
  return out;
}

/**
 * WHAT A LIFTED PIECE UNCOVERS — «ЧТО ОТКРОЕТСЯ» (the owner's accent of
 * 2026-10-14, Turmoil Redux TR47: «the player must ALWAYS understand what
 * exactly they uncover on the board and which placement bonus becomes
 * available again»). ONE function for every picker that lifts a piece off a
 * cell — an ocean removal (RX33, the Reds, TR47), a move's SOURCE level
 * (TR39's ocean, TR14's city), a remove-and-replace (Kaguya Tech) — so the
 * field's see-through (the cell's own `--peek` class) and the dossier's
 * «ОТКРОЕТСЯ» section say the same thing, from the same pieces reading
 * (`cellPieces.piecesOf`):
 *  · a SINGLE piece leaves: the cell is bare again — its PRINTED BONUS pays
 *    again to whoever takes it next (one neutral chip per bonus kind, the
 *    `describeSpaceBonus` words every surface already prints), an ocean
 *    RESERVE takes an ocean again (its TR and the bonus with it), land is
 *    free again; a cell with no printed bonus says so, never silence;
 *  · the water leaves from UNDER a city (TR44): NOTHING is uncovered — the
 *    city stays on the cell; a city leaves OFF its water: the ocean stays;
 *    a stack's top tier leaves: the cities under it stay;
 *  · a remove-and-replace (`cleared`): the bonus is uncovered AND collected
 *    at once — the gain is in «ВЫ ПОЛУЧИТЕ» already, so this is one line.
 * Addressed to NOBODY (a statement about the cell, never a gain of the
 * picker's), `timing: 'future'` on the chips (the next tile's), and under its
 * own category so the dossier can seat the section between the cell's toll
 * and the other players. Read-only; the printed bonus is the cell's own.
 *
 * THE PIECE THAT STAYS is said ONCE (PL-335): a TR44 pair's «the city stays» /
 * «the ocean stays» was its family's own rule fact AND this section's line —
 * two sentences for one fact in one panel. The family's id (`stays`) now rides
 * this ONE line, which carries the whole explanation.
 */
function uncoverFacts(space: Space, lifted: 'top' | 'ocean', mode: 'removal' | 'source' | 'cleared', stays?: string): Array<BoardFact> {
  const pieces = piecesOf(space);
  if (pieces.tile === undefined) {
    return [];
  }
  if (mode === 'cleared') {
    // A cell with nothing printed uncovers nothing — said, never a line promising a bonus the commit cannot pay.
    if (uncoveredBonusChips(space, 'uncover', '', 'future').length === 0) {
      return [{...rule('uncover-collected-none', 'uncovered-bonus', 'No printed bonus — nothing is uncovered', '', 'nobody'), description: undefined}];
    }
    return [rule('uncover-collected', 'uncovered-bonus', 'The printed bonus — collected at once',
      'The tile leaves first; the cell\'s printed bonus is paid by the placement.', 'nobody')];
  }
  if (lifted === 'ocean' && pieces.under === TileType.OCEAN) {
    return [rule(stays ?? 'uncover-city-stays', 'uncovered-bonus', 'Nothing is uncovered — a city stays on the cell',
      'Only the ocean under the city leaves. The city, its owner and its stack stay in place; the cell no longer counts as an ocean.', 'nobody')];
  }
  if (lifted === 'top' && pieces.under === TileType.OCEAN) {
    return [rule(stays ?? 'uncover-ocean-stays', 'uncovered-bonus', 'Nothing is uncovered — the ocean stays on the cell',
      'Only the city leaves. The ocean under it stays in place, nobody\'s, and still counts.', 'nobody')];
  }
  if (lifted === 'top' && pieces.tiers > 1) {
    return [rule('uncover-stack-stays', 'uncovered-bonus', 'Nothing is uncovered — the stack stays',
      'Only the top tier leaves; the cities under it keep the cell.', 'nobody')];
  }
  const out = uncoveredBonusChips(space, 'uncover', 'Cell bonus available again', 'future');
  if (space.spaceType === SpaceType.OCEAN) {
    out.push({
      ...rule('uncover-reserve', 'uncovered-bonus', 'The ocean reserve will take an ocean again', '+1 TR and the cell bonus again.', 'nobody'),
      timing: 'future',
    });
  } else if (out.length > 0) {
    out.push({...rule('uncover-land', 'uncovered-bonus', 'The land is free again', '', 'nobody'), timing: 'future', description: undefined});
  } else {
    out.push({...rule('uncover-land', 'uncovered-bonus', 'No printed bonus — the land is free again', '', 'nobody'), timing: 'future', description: undefined});
  }
  return out;
}

/** The cell's printed bonuses as NEUTRAL chips (one per kind) — the words `describeSpaceBonus` prints everywhere. */
function uncoveredBonusChips(space: Space, idPrefix: string, title: string, timing: BoardFact['timing']): Array<BoardFact> {
  const out: Array<BoardFact> = [];
  for (const [bonus, count] of countBonuses(space.bonus)) {
    const d = describeSpaceBonus(bonus, count);
    if (d.delta === undefined) {
      continue;
    }
    out.push({
      id: `${idPrefix}-${d.delta.icon}`, category: 'uncovered-bonus', timing, severity: 'info', recipient: {kind: 'nobody'},
      title, delta: d.delta, source: {type: 'board-cell', label: 'Cell bonus'},
    });
  }
  return out;
}

/**
 * THE HOVER OF AN OCCUPIED CELL says what lies UNDER its tile (К-E1): the
 * printed bonus a single tile covers — paid once to whoever placed it, paid
 * again to the next tile should this one leave. A two-piece cell and a stack
 * carry their own mark (the miniature under the pile) and say nothing here.
 */
function coveredBonusFacts(space: Space): Array<BoardFact> {
  const pieces = piecesOf(space);
  if (pieces.tile === undefined || pieces.under !== undefined || pieces.tiers > 1 || !hasPrintedBonus(space)) {
    return [];
  }
  return uncoveredBonusChips(space, 'under-tile', 'Under the tile', 'rule');
}

/**
 * The live card instance, so a hook sees the card's real state. A card being
 * PLAYED right now is not in the tableau yet (its `SelectSpace` runs inside
 * `play()`), so fall back to a fresh instance — every hook is a pure function of
 * (player, space, ctx), so a stateless copy answers identically.
 *
 * A STANDARD PROJECT is never in a tableau and lives in its own manifest, which
 * `newCard` does not search — the game's own (freshly instantiated, read-only)
 * project list is the way to reach its hook.
 */
function resolveCard(player: IPlayer, name: CardName): ICard | undefined {
  const owned = player.tableau.get(name);
  if (owned !== undefined) {
    return owned;
  }
  try {
    return newCard(name);
  } catch {
    return player.game.getStandardProjects().find((project) => project.name === name);
  }
}

/**
 * What the card DRIVING this placement does about this particular cell — Solar
 * Farm's energy production per plant bonus, Mining Area's steel-or-titanium
 * production. Read-only, co-located in the card (`ICard.placementPreview`).
 */
function sourceCardFacts(
  player: IPlayer,
  space: Space,
  sourceCard: CardName | undefined,
  ctx: PlacementPreviewContext): Array<BoardFact> {
  if (sourceCard === undefined) {
    return [];
  }
  const card = resolveCard(player, sourceCard);
  if (card === undefined) {
    return [];
  }
  return [
    // «Your tile will grant/impose …» presumes a tile lands — a marker prompt
    // sourced by a card with a tile adjacency declaration must not say it.
    ...(ctx.placesTile ? placedTileAdjacencyFacts(player, card) : []),
    ...(card.placementPreview?.(player, space, ctx) ?? []),
  ];
}

/**
 * What the tile ABOUT TO BE PLACED will hand to its future neighbours (Ares) —
 * derived GENERICALLY from the card's own declaration (`behavior.tile
 * .adjacencyBonus`, or the `Card.adjacencyBonus` property the bespoke placers
 * use), never a per-tile table. The mirror of `aresAdjacencySourceFacts`, which
 * says the same thing about a tile already on the board.
 *
 * It matters BEFORE placing: a Nuclear Zone taxes every future neighbour 2 M€
 * (including your own), and a bonus tile is worth more where you can still build
 * around it.
 */
function placedTileAdjacencyFacts(player: IPlayer, card: ICard): Array<BoardFact> {
  if (player.game.gameOptions.aresExtension !== true) {
    return [];
  }
  const adjacency = card.behavior?.tile?.adjacencyBonus ?? card.adjacencyBonus;
  if (adjacency === undefined) {
    return [];
  }
  const out: Array<BoardFact> = [];
  const concrete = adjacency.bonus.filter((b): b is SpaceBonus => b !== 'callback');
  for (const [bonus, count] of countBonuses(concrete)) {
    const d = describeSpaceBonus(bonus, count);
    if (d.delta === undefined) {
      continue;
    }
    out.push({
      id: `place-adj-${bonus}`,
      category: 'ares-adjacency-bonus',
      timing: 'rule',
      severity: 'positive',
      recipient: {kind: 'neutral'},
      title: 'Your tile will grant an adjacency bonus',
      description: 'Whoever places a tile next to it gains this — and you gain M€.',
      delta: d.delta,
      source: {type: 'card', id: card.name, label: card.name},
    });
  }
  const cost = adjacency.cost ?? 0;
  if (cost > 0) {
    out.push({
      id: 'place-adj-cost',
      category: 'ares-adjacency-bonus',
      timing: 'rule',
      severity: 'warning',
      recipient: {kind: 'neutral'},
      title: 'Your tile will impose an adjacency cost',
      description: 'Anyone placing a tile next to it — including you — pays extra M€.',
      delta: {icon: 'megacredits', amount: cost, direction: 'cost'},
      source: {type: 'card', id: card.name, label: card.name},
    });
  }
  return out;
}

/**
 * What EVERY player's tile-placement triggers pay out for this placement —
 * the read-only mirror of the `onTilePlaced` fan-out in `Game.addTile` (same
 * `tableau` walk, same generation order). This is the block that stops a
 * placement from quietly enriching an opponent: their Arctic Algae takes 2 plants
 * off your ocean, their Tharsis Republic takes M€ production off your city.
 *
 * Facts addressed to another player are classified into "Other players receive".
 *
 * …AND THE CARD BEING PLAYED IS ON THE TABLE BEFORE ITS TILE IS (`Player.playCard`): at a cell chosen before the play is sent it still lies in the
 * hand, and it answers its own tile like every other — Immigrant City's «including this».
 */
function tileTriggerFacts(player: IPlayer, space: Space, ctx: PlacementPreviewContext, sourceCard?: CardName): Array<BoardFact> {
  // A pure marker never runs the `onTilePlaced` fan-out (Land Claim / an
  // Arcadian marker / the nomads' first landing commit without it), so no
  // trigger may be promised — a survey card's «extra resource from the
  // placement bonus» was leaking onto claim cells through this walk.
  if (!ctx.firesTileTriggers) {
    return [];
  }
  const out: Array<BoardFact> = [];
  const played = [...player.cardsInHand, ...player.preludeCardsInHand].find((card) => card.name === sourceCard);
  for (const owner of player.game.playersInGenerationOrder) {
    for (const card of owner === player && played !== undefined ? [...owner.tableau, played] : owner.tableau) {
      // (A tile the World Government lays answers no marker: `Game.addTile` asks the marked area outside the solar phase alone.)
      const facts = card.tilePlacedPreview?.(owner, player, space, ctx)?.filter((fact) => !governmentActs(player.game) || !fact.id.startsWith('marked-area'));
      if (facts !== undefined) {
        // Namespace by owner: two players holding the same card must not collide
        // on the fact id (the client keys its `v-for` on it). A reply names the
        // fact it answers by that same id, so its link is namespaced with it.
        // The placer's OWN card answering the tile is the table's answer («Сработает» — T15 · CD), never the cell's gain.
        out.push(...facts.map((fact) => ({
          ...fact,
          id: `${owner.color}-${fact.id}`,
          ...(fact.answers !== undefined ? {answers: `${owner.color}-${fact.answers}`} : {}),
          ...(owner.id === player.id ? {tableAnswer: true} : {}),
        })));
      }
    }
  }
  // …and the MarsBot CORPORATION, which stands in no tableau (`MarsBotCorp.tilePlacedPreview`).
  out.push(...AutomaCorporations.tilePlacedPreview(player.game, player, space, ctx));
  return out;
}

/**
 * THE SECOND-ORDER ANSWERS TO WHAT THIS TILE BRINGS: every gain the lines above state — a production (Suitable
 * Infrastructure, Manutech), a resource onto a card (Meat Industry for Pets' animal, Martian Fiber for a data), a step of
 * a scale (Homeostasis Bureau, anyone's Aphrodite) — offered to the reactors of the seat that gains it, through the
 * forecast's own pass (`grantReactionFacts`). The composers state these answers before the press; the dossier of the cell
 * named the gain alone (the engine fuzz's cell judge). One order deep; a rating is the pass after this one.
 * `said` — the lines that stand already: a «once per action» reactor that answered one of THEM answers nothing here.
 */
function gainReactionLines(player: IPlayer, facts: ReadonlyArray<BoardFact>, sourceCard: CardName | undefined, said: ReadonlyArray<BoardFact> = []): Array<BoardFact> {
  const answered = new Set(facts.flatMap((fact) => fact.answers ?? []));
  const card = sourceCard === undefined ? undefined : player.tableau.get(sourceCard) ?? player.cardsInHand.find((c) => c.name === sourceCard);
  const out = new Map<string, BoardFact>();
  const stands = new Set(said.map((fact) => fact.id));
  for (const fact of facts) {
    const delta = fact.delta;
    if (delta === undefined || delta.direction !== 'gain' || delta.icon === 'tr' || fact.reaction === true || answered.has(fact.id) ||
        (fact.timing !== 'immediate' && fact.timing !== 'on-confirm')) {
      continue;
    }
    const to = fact.recipient;
    const owner = to.kind === 'current-player' ? player : 'color' in to ? player.game.players.find((p) => p.color === to.color) : undefined;
    if (owner === undefined || owner.isMarsBot) {
      continue;
    }
    const effect = {
      direction: 'gain' as const, icon: delta.icon, amount: delta.amount, ...(delta.production === true ? {note: 'production'} : {}),
      ...(delta.current !== undefined && delta.resulting !== undefined ? {current: delta.current, resulting: delta.resulting} : {}),
    };
    const asked = owner.id === player.id ? card : undefined;
    for (const answer of [...grantReactionFacts(owner, asked, [effect]), ...soleHolderAnswers(owner, asked, effect)]) {
      const line = placementPreviews.forecastReaction(answer, fact.id);
      if (line === undefined) {
        continue;
      }
      const recipient: BoardFact['recipient'] = line.recipient.kind === 'current-player' && owner.id !== player.id ? {kind: 'player', color: owner.color} :
        line.recipient.kind === 'player' && line.recipient.color === player.color ? {kind: 'current-player'} : line.recipient;
      // (A «once per action» reactor is asked by each gain and answers once; every other answers each of them.)
      const id = isOncePerOperation(answer) ? line.id : `${line.id}-${fact.id}`;
      if (!out.has(id) && !stands.has(id)) {
        out.set(id, {...line, id, recipient});
      }
    }
  }
  return [...out.values()];
}

/**
 * A UNIT WITH ONE CARD TO LAND ON asks nobody, so that card's own answer to it is known before the tile (an asteroid
 * beside a placed Deimos Down pays Main Belt Asteroids a titanium). Two holders, or the card of this very tile holding
 * the unit too — the pick says it, candidate by candidate (`AddResourcesToCard`).
 */
function soleHolderAnswers(owner: IPlayer, placing: ICard | undefined, effect: {icon: string, amount: number}): ReadonlyArray<EffectForecastFact> {
  const resource = cardResourceForIcon(effect.icon);
  if (resource === undefined) {
    return [];
  }
  const holders = owner.getResourceCards(resource);
  return holders.length === 1 && (placing === undefined || placing === holders[0] || placing.resourceType !== resource) ?
    landingFactsOf(owner, holders[0], effect.amount) : [];
}

/** WHO ANSWERS THE RATING this tile brings — Terraforming Deal's two M€ per step, Lotus Innovations' data — every seat's. */
function ratingReactionLines(player: IPlayer, facts: ReadonlyArray<BoardFact>): Array<BoardFact> {
  const gains = facts.filter((fact) => fact.recipient.kind === 'current-player' && fact.delta?.icon === 'tr' && fact.delta.direction === 'gain' &&
    (fact.timing === 'immediate' || fact.timing === 'on-confirm'));
  const steps = gains.reduce((sum, fact) => sum + (fact.delta?.amount ?? 0), 0);
  return steps === 0 ? [] : ratingReactionFacts(player, steps).flatMap((answer) => placementPreviews.forecastReaction(answer, gains[0].id) ?? []);
}

/** Why the law refuses a rating — the forecast's own words (RX42). */
const RATING_VETO_REASON = 'Your terraform rating is the highest — the enacted resolution ignores the gain';

/**
 * EVERY RATING OF THE PLACER, judged event by event as the funnel will (`Player.increaseTerraformRating`): the law first —
 * a seat first by rating gains nothing (RX42) — then the card that eats the first step of the generation (P57). A refused
 * step leaves the gains and stands as a NAMED loss: the dossier promised «+1 TR» for an ocean, and the composer beside it
 * had the same chip struck.
 */
function withRefusedRatings(player: IPlayer, facts: ReadonlyArray<BoardFact>): Array<BoardFact> {
  const law = ratingVetoLaw(player);
  let skips = ratingSkipArmed(player);
  if (law === undefined && !skips) {
    return [...facts];
  }
  const others = highestOtherRating(player);
  let rating = player.terraformRating;
  const refused = (fact: BoardFact, reason: {title?: string, description?: string}): BoardFact => {
    const {delta: _, reason: __, ...rest} = fact;
    return {...rest, id: `${fact.id}-refused`, category: 'placement-penalty', timing: 'warning', severity: 'warning', title: reason.title ?? fact.title, description: reason.description};
  };
  return facts.flatMap((fact): Array<BoardFact> => {
    const delta = fact.delta;
    if (delta === undefined || delta.icon !== 'tr' || delta.direction !== 'gain' || fact.recipient.kind !== 'current-player' ||
        (fact.timing !== 'immediate' && fact.timing !== 'on-confirm')) {
      return [fact];
    }
    if (law !== undefined && rating >= others) {
      return [refused(fact, {description: RATING_VETO_REASON})];
    }
    const taken = skips ? 1 : 0;
    skips = false;
    const gained = delta.amount - taken;
    rating += gained;
    return [
      // (`current` stays the rating as it stands: the dossier merges the steps of one pool into ONE row by it.)
      ...(gained > 0 ? [{...fact, delta: {...delta, amount: gained, ...(delta.current !== undefined ? {resulting: delta.current + gained} : {})}}] : []),
      ...(taken > 0 ? [refused(fact, {title: RATING_SKIP_FORECAST_TITLE, description: RATING_SKIP_REASON})] : []),
    ];
  });
}

/**
 * THE MARKED AREA — building on a cell YOUR OWN cube reserved. The cube is ONE board state whoever laid it (Land
 * Claim, Arcadian Communities, Ferrus Academy), and the engine reads it once (`Game.addTile` → `builtOnOwnMarker`).
 * Its receivers each say their line here: the ENGINE's +3 M€ (Arcadian Communities — granted by `Game.addTile`
 * itself, not a card hook, so it belongs to the engine's own facts); a card that answers it through
 * `ICard.onOwnMarkerBuilt` says its line through its own `tilePlacedPreview` (`tileTriggerFacts`). Both stand side
 * by side when one player holds both (Merger, a campaign's several corporations).
 */
function markedAreaFacts(player: IPlayer, space: Space, covering: boolean, ctx: PlacementPreviewContext): Array<BoardFact> {
  // `Game.grantPlacementBonuses` gates the M€ on `space.tile !== undefined`, so
  // a marker move onto your own reserved area collects nothing. (A cell the same placement CLEARS — Kaguya Tech — is the
  // player's by its tile, and the tile takes the claim with it: no reserved area is left to build on.)
  // (…nor does a tile of the World Government — it pays its placer nothing, engine fuzz 2082030288.)
  if (governmentActs(player.game) || !ctx.placesTile || ctx.stacking || ctx.cleared || covering || space.player?.id !== player.id || !player.tableau.has(CardName.ARCADIAN_COMMUNITIES)) {
    return [];
  }
  const current = player.stock.megacredits;
  return [{
    id: 'marked-area-arcadian',
    category: 'card-trigger',
    timing: 'immediate',
    severity: 'positive',
    recipient: {kind: 'current-player'},
    title: 'Your marked area',
    description: 'Building on an area you reserved grants M€.',
    delta: {icon: 'megacredits', amount: 3, direction: 'gain', current, resulting: current + 3},
    source: {type: 'card', id: CardName.ARCADIAN_COMMUNITIES, label: CardName.ARCADIAN_COMMUNITIES},
  }];
}

// ---------------------------------------------------------------------------
// Milestone / award progress
// ---------------------------------------------------------------------------

/**
 * How this placement moves the player along the game's MILESTONES and AWARDS.
 *
 * The scores are read from the REAL `IMilestone.getScore` / `IAward.getScore`
 * implementations — nothing here re-implements "Mayor counts cities". To ask
 * them about a board that does not exist yet, {@link withHypotheticalTile}
 * installs the prospective tile on the space, reads, and restores the exact
 * fields it touched. That keeps the engine's purity contract (state is identical
 * before and after — guarded by the purity spec) while keeping the rule single-
 * sourced, which is the stronger invariant of the two.
 *
 * Only a milestone/award whose score actually MOVES is reported, and a milestone
 * that becomes claimable is called out — a placement that completes Mayor is
 * information the player wants before, not after.
 */
function milestoneAwardFacts(player: IPlayer, space: Space, ctx: PlacementPreviewContext): Array<BoardFact> {
  if (ctx.tileType === undefined) {
    return [];
  }
  const before = progressScores(player);
  const after = withHypotheticalTile(player, space, ctx, () => progressScores(player));
  return progressFacts(player, before, after);
}

/** The player's standing on every UNCLAIMED milestone and every award — the two columns `progressFacts` compares. */
type ProgressScores = {milestones: ReadonlyArray<number>, awards: ReadonlyArray<number>};

function openMilestones(player: IPlayer) {
  const game = player.game;
  return game.milestones.filter((m) => !game.milestoneClaimed(m));
}

/** Read the real `getScore`s against the board as it stands RIGHT NOW (possibly a hypothesis the caller installed). */
function progressScores(player: IPlayer): ProgressScores {
  return {
    milestones: openMilestones(player).map((m) => m.getScore(player)),
    awards: player.game.awards.map((a) => a.getScore(player)),
  };
}

/**
 * The milestones / awards whose standing MOVES between two readings. A
 * placement can only add, so by default only a rise is reported; a MOVE
 * (`losses`) takes a tile off one cell as it puts it on another, and an award
 * of PLACE can fall — reported too, in the warning tone, because a silent
 * loss of standing is exactly what the panel exists to prevent.
 */
function progressFacts(player: IPlayer, before: ProgressScores, after: ProgressScores, options?: {losses?: boolean}): Array<BoardFact> {
  const game = player.game;
  const moved = (from: number, to: number) => options?.losses === true ? to !== from : to > from;
  const out: Array<BoardFact> = [];
  openMilestones(player).forEach((milestone, i) => {
    const from = before.milestones[i];
    const to = after.milestones[i];
    if (!moved(from, to)) {
      return;
    }
    const threshold = milestone.getThreshold?.(game) ?? (milestone as {threshold?: number}).threshold;
    const claimable = threshold !== undefined && from < threshold && to >= threshold;
    out.push({
      id: `milestone-${milestone.name}`,
      category: 'milestone-progress',
      timing: 'future',
      severity: to < from ? 'warning' : claimable ? 'premium' : 'info',
      recipient: {kind: 'current-player'},
      title: milestone.name,
      // Only the CLAIMABLE case earns a line — "Milestone progress" under a
      // block already titled "Milestones and awards" is pure repetition, and the
      // `from → to / target` badge already states the progress.
      description: claimable ? 'This placement completes the milestone' : undefined,
      progress: {from, to, target: threshold},
    });
  });
  game.awards.forEach((award, i) => {
    const from = before.awards[i];
    const to = after.awards[i];
    if (!moved(from, to)) {
      return;
    }
    out.push({
      id: `award-${award.name}`,
      category: 'milestone-progress',
      timing: 'future',
      severity: to < from ? 'warning' : 'info',
      recipient: {kind: 'current-player'},
      title: award.name,
      progress: {from, to},
    });
  });
  return out;
}

/**
 * Run `read` against the board as it WOULD look with the previewed tile in place,
 * then put the space back exactly as it was.
 *
 * This is the one place the engine touches a mutable field, and it is deliberate:
 * the alternative — hand-computing "which milestones a greenery advances" — would
 * duplicate every milestone's rule in a file that never merges with them. The
 * three fields written here are the same three `Game.simpleAddTile` writes, they
 * are captured before and restored in a `finally`, and NOTHING inside `read` is
 * allowed to mutate (milestone/award `getScore` are pure counts).
 */
function withHypotheticalTile<T>(player: IPlayer, space: Space, ctx: PlacementPreviewContext, read: () => T): T {
  const tile = ctx.tileType;
  if (tile === undefined) {
    return read();
  }
  const savedTile = space.tile;
  const savedPlayer = space.player;
  const savedHeight = space.stackHeight;
  // A cell nothing ever stood on has NO `tile` / `player` key at all — the
  // restore below must leave it that way, not with a key holding undefined.
  const hadTile = Object.prototype.hasOwnProperty.call(space, 'tile');
  const hadPlayer = Object.prototype.hasOwnProperty.call(space, 'player');
  try {
    if (ctx.stacking) {
      // Mirrors `Game.simpleAddCityTier`: the cell keeps its tile and its
      // owner, its stack grows by one — Mayor and Metropolist count the tier.
      space.stackHeight = Board.tiersOf(space) + 1;
    } else {
      space.tile = {tileType: tile, covers: ctx.covering ? savedTile : undefined};
      // Mirrors `Game.simpleAddTile`: an ocean (and the two unowned special tiles)
      // belongs to nobody, so it must NOT count towards the placer's tile awards.
      space.player = UNOWNED_TILES.has(tile) ? undefined : player;
      delete space.stackHeight;
    }
    return read();
  } finally {
    if (hadTile) {
      space.tile = savedTile;
    } else {
      delete space.tile;
    }
    if (hadPlayer) {
      space.player = savedPlayer;
    } else {
      delete space.player;
    }
    // Restore the KEY, not just the value: an absent stackHeight must stay absent (the shape a reload produces).
    if (savedHeight === undefined) {
      delete space.stackHeight;
    } else {
      space.stackHeight = savedHeight;
    }
  }
}

/** Tile types `Game.simpleAddTile` leaves unowned (`space.player = undefined`). */
const UNOWNED_TILES: ReadonlySet<TileType> = new Set([
  TileType.OCEAN,
  TileType.MARTIAN_NATURE_WONDERS,
  TileType.REY_SKYWALKER,
]);

// ---------------------------------------------------------------------------
// A TILE MOVE (Turmoil Redux TR14 Re-settlement — a city; TR39 Canyon Carving
// — an ocean) — the two readings of a move
// ---------------------------------------------------------------------------

/** The kinds of move the preview reads — the same two the shared step raises (`MoveTile`). */
type MoveKind = Extract<BoardPlacementKind, 'city-move' | 'ocean-move'>;

/** What a move's family answers for the preview: its set, its far-cell reason, and what every other cell is by exclusion. */
type MoveFamily = {
  offer(player: IPlayer, canAffordOptions?: CanAffordOptions): TileMoveOffer;
  reasoner(player: IPlayer, offer: TileMoveOffer): (space: Space) => PlacementIllegalReason | undefined;
  /** The SOURCE-level reason of a cell that is neither a source nor a disabled source — the marker's own exclusion. */
  notASource: PlacementIllegalReason;
};

const MOVE_FAMILIES: Readonly<Record<MoveKind, MoveFamily>> = {
  'city-move': {offer: cityMoveOffer, reasoner: cityMoveReasoner, notASource: 'not-your-city'},
  'ocean-move': {offer: oceanMoveOffer, reasoner: oceanMoveReasoner, notASource: 'not-an-ocean-tile'},
};

/** What `withTileLifted` took off a cell — a city's whole lift (`LiftedCity`), or a bare ocean with no owner and height 1. */
type LiftedTile = LiftedCity;

/**
 * THE PREVIEW OF A MOVE is asked about a PAIR of cells, and has two readings:
 *
 *  · no `movedFrom` — THE SOURCE (the tile under the cursor on the «which
 *    tile» level): may it move, where to (`spaces` = its destinations, so the
 *    field lights them), and what its leaving changes where it stands — a
 *    city's own score, a stack's top tier; for an ocean, the Capital beside it
 *    (whoever owns it) that loses one adjacent ocean. A tile that cannot move
 *    states its ONE reason.
 *  · with `movedFrom` — THE DESTINATION: everything an ordinary placement of
 *    that tile on this cell would say, read against the board AS IT WILL BE —
 *    the tile already lifted off its old cell — plus what the OLD cell stops
 *    giving. An ocean's move adds its own TR (the card's bracket) and never
 *    the ocean parameter's line: the count is the same before and after.
 *
 * Who may move and where is the family's set (`boards/cityMove.ts`,
 * `boards/oceanMove.ts` — the one reading the prompt and the commit use); the
 * hypothesis is the commit's own lift, run and exactly undone.
 */
function tileMovePreview(
  player: IPlayer,
  space: Space,
  kind: MoveKind,
  options: {movedFrom?: Space, sourceCard?: CardName, canAffordOptions?: CanAffordOptions} | undefined): BoardPlacementPreview {
  const family = MOVE_FAMILIES[kind];
  const offer = family.offer(player, options?.canAffordOptions);
  const from = options?.movedFrom;
  return from === undefined ?
    moveSourcePreview(player, space, kind, offer) :
    moveDestinationPreview(player, from, space, kind, offer, options);
}

/** The endgame VP ONE city tile scores on `space`: +1 per adjacent greenery, and the Capital's own +1 per adjacent ocean. */
function cityScoringCells(board: Board, space: Space, tileType: TileType): ReadonlyArray<Space> {
  const adjacent = board.getAdjacentSpaces(space);
  const greeneries = adjacent.filter(Board.isGreenerySpace);
  return tileType === TileType.CAPITAL ? [...greeneries, ...adjacent.filter(Board.isOceanSpace)] : greeneries;
}

/*
 * TWO TILES ON ONE CELL — WHAT STAYS WHEN ONE PIECE LEAVES (TR44, the set's FAQ p. 18; К-W1). The ocean leaving from
 * UNDER a city (TR39's move, RX33 / the Reds' removal): the city, its owner and its stack stay, and the cell stops
 * counting as an ocean — its neighbours are paid no more, the Capital beside it is a point poorer. The city leaving
 * OFF the water (TR14's move): the ocean stays, nobody's, and keeps counting. ONE fact each, stated by every family
 * that lifts a piece — since TR47 it is the «ОТКРОЕТСЯ» line itself (`uncoverFacts(…, stays)`, PL-335): one sentence
 * for one fact, never a rule line beside it.
 */

/** THE SOURCE reading — see {@link tileMovePreview}. */
function moveSourcePreview(player: IPlayer, space: Space, kind: MoveKind, offer: TileMoveOffer): BoardPlacementPreview {
  const board = player.game.board;
  const source = offer.sources.find((candidate) => candidate.from.id === space.id);
  const disabled = offer.disabledSources.find((entry) => entry.space.id === space.id);
  const facts: Array<BoardFact> = [];
  if (source !== undefined) {
    facts.push({
      id: 'move-reach', category: 'tile-move', timing: 'rule', severity: 'info', recipient: {kind: 'neutral'},
      // The family's own word for the move (RU: a city «переселяется», an ocean «переносится»).
      title: kind === 'ocean-move' ? 'Spaces to move the ocean to: ${0}' : 'Spaces to move to: ${0}',
      params: [String(source.to.length)],
      spaces: source.to.map((to) => to.id),
    });
  }
  if ((source !== undefined || disabled !== undefined) && space.tile !== undefined) {
    if (kind === 'city-move') {
      const tiers = Board.tiersOf(space);
      // What the tile that would TRAVEL scores here: a stack's top tier is a plain city.
      const travels = tiers > 1 ? TileType.CITY : space.tile.tileType;
      facts.push({
        id: 'move-scores-now', category: 'tile-move', timing: 'rule', severity: 'info', recipient: {kind: 'neutral'},
        title: 'Scores now: ${0} VP',
        params: [String(cityScoringCells(board, space, travels).length)],
      });
      if (tiers > 1) {
        facts.push({
          id: 'move-stack', category: 'tile-move', timing: 'rule', severity: 'info', recipient: {kind: 'neutral'},
          title: 'Only the top tier moves — the stack stays: ×${0} → ×${1}',
          params: [String(tiers), String(tiers - 1)],
        });
      }
      // WHAT THE LIFT UNCOVERS on the former cell — the see-through's words (the «ПРОСВЕТ» law, TR47); off a TR44
      // water that is the ocean staying, said ONCE under the family's own id (К-W1, PL-335).
      if (source !== undefined) {
        facts.push(...uncoverFacts(space, 'top', 'source', buriedOceanOf(space) !== undefined ? 'move-city-off-water' : undefined));
      }
    } else if (source !== undefined) {
      // An ocean scores nothing of its own; what its leaving changes is the
      // Capital beside it — the removal's own reading, whoever owns the Capital.
      facts.push(...capitalOceanLossFacts(board, space, 'move-capital'));
      // WHAT THE LIFT UNCOVERS on the former cell — the see-through's words (the «ПРОСВЕТ» law, TR47); from under a
      // TR44 city that is the city staying, said ONCE under the family's own id (К-W1, PL-335).
      facts.push(...uncoverFacts(space, 'ocean', 'source', buriedOceanOf(space) !== undefined ? 'move-ocean-under-city' : undefined));
    }
  }
  const preview = classifyPlacementFacts(facts, player, space.id, kind, source !== undefined);
  // Lifting a tile puts nothing down yet — the «nothing else happens» line must not name a tile.
  preview.placesTile = false;
  if (source === undefined) {
    preview.illegalReason = disabled?.reason ?? MOVE_FAMILIES[kind].notASource;
  }
  return preview;
}

/** THE DESTINATION reading — see {@link tileMovePreview}. */
function moveDestinationPreview(
  player: IPlayer,
  from: Space,
  to: Space,
  kind: MoveKind,
  offer: TileMoveOffer,
  options: {sourceCard?: CardName, canAffordOptions?: CanAffordOptions} | undefined): BoardPlacementPreview {
  const board = player.game.board;
  const source = offer.sources.find((candidate) => candidate.from.id === from.id);
  if (source === undefined) {
    // The tile named cannot move (any more) — nothing may be promised about a move that does not exist.
    const preview = classifyPlacementFacts([], player, to.id, kind, false);
    preview.illegalReason = 'unavailable';
    return preview;
  }
  if (to.id === from.id) {
    // The cursor stands on the tile being moved: it cannot move onto itself, and there is no «move» to describe.
    const preview = classifyPlacementFacts([], player, to.id, kind, false);
    preview.illegalReason = 'occupied';
    return preview;
  }
  const legal = source.to.some((space) => space.id === to.id);
  const arrives = source.arrives;

  // ── read against the board AS IT STANDS (before the lift) ────────────────
  const progressBefore = progressScores(player);
  const districts = kind === 'city-move' ? commercialDistrictsBeside(board, [from, to]) : [];
  const districtsBefore = districts.map((district) => adjacentCityTiers(board, district));
  const capitals = kind === 'ocean-move' ? capitalsBeside(board, [from, to]) : [];
  const capitalsBefore = capitals.map((capital) => adjacentOceans(board, capital));

  const facts = withTileLifted(kind, from, (lifted): Array<BoardFact> => {
    // `to` is read exactly as an ordinary placement of the tile reads its cell — with the old cell already vacated.
    const covering = Board.hasRealTile(to);
    const ctx = previewContext(kind, arrives, false, covering, to.tile !== undefined, 'tile');
    const out: Array<BoardFact> = [];
    out.push(...placementCostFacts(player, to, ctx, options?.canAffordOptions));
    out.push(...printedBonusFacts(player, to, ctx.bonusesCovered));
    if (board.onMarsGrid(to)) {
      // With the source lifted, only the OTHER oceans pay — a destination beside the source never counts it.
      const ocean = oceanAdjacencyFact(player, to);
      if (ocean !== undefined) {
        out.push(ocean);
      }
    }
    // The lift took the travelling tile's own Ares adjacency with it, so the
    // Capital is never promised its own bonus for landing beside itself.
    out.push(...aresAdjacencyFacts(player, to));
    out.push(...sourceCardFacts(player, to, options?.sourceCard, ctx));
    out.push(...tileTriggerFacts(player, to, ctx, options?.sourceCard));
    out.push(...markedAreaFacts(player, to, covering, ctx));
    if (kind === 'ocean-move') {
      // THE MOVE'S OWN TR (TR39's bracket: «you gain TR for this») — stated
      // BEFORE the parties read the facts, so the Greens' answer sees it. The
      // ocean parameter's own line never appears: the count does not change.
      out.push(...terraformRatingFact(player, 'move-tr', 1, 'Tile relocation'));
    }
    out.push(...partyReactionFacts(player, to, ctx, out));
    out.push(...resolutionPassiveFacts(player, to, ctx, out));
    if (kind === 'city-move') {
      out.push(...cityMoveScoringFacts(board, from, to, arrives));
    }
    // Milestones / awards and the neighbours that count by the board: read with the tile LANDED too.
    const landed = withHypotheticalTile(player, to, ctx, () => ({
      progress: progressScores(player),
      districts: districts.map((district) => adjacentCityTiers(board, district)),
      capitals: capitals.map((capital) => adjacentOceans(board, capital)),
    }));
    out.push(...commercialDistrictFacts(player, districts, districtsBefore, landed.districts));
    out.push(...capitalMoveFacts(player, capitals, capitalsBefore, landed.capitals));
    out.push(...departureFacts(from, lifted));
    out.push(...progressFacts(player, progressBefore, landed.progress, {losses: true}));
    const deflection = deflectionPlacementFact(player, to);
    if (deflection !== undefined) {
      out.push(deflection);
    }
    out.push(...specialZoneFacts(player, to, {includePlacementRules: true}));
    return out;
  });

  const preview = classifyPlacementFacts(stripRedundantSource(facts, options?.sourceCard), player, to.id, kind, legal);
  preview.placesTile = true;
  if (!legal) {
    preview.illegalReason = source.illegal.find((entry) => entry.spaceId === to.id)?.reason ??
      (MOVE_FAMILIES[kind].reasoner(player, offer)(to) ?? board.illegalReasonFor(player, kind, to, options?.canAffordOptions));
  }
  return preview;
}

/**
 * Run `read` against the board with the TOP CITY LIFTED off `from` — the
 * first half of the move, by the commit's own `liftTopCity` — then put the
 * cell back EXACTLY as it was: the same tile object, owner, co-owner, Ares
 * adjacency and stack height, and the same KEYS (an absent `stackHeight` /
 * `adjacency` / `coOwner` stays absent — the shape a reload produces).
 * Nothing inside `read` may mutate.
 */
function withCityLifted<T>(from: Space, read: (lifted: LiftedCity) => T): T {
  const saved = {
    tile: from.tile,
    player: from.player,
    stackHeight: Object.prototype.hasOwnProperty.call(from, 'stackHeight') ? {value: from.stackHeight} : undefined,
    adjacency: Object.prototype.hasOwnProperty.call(from, 'adjacency') ? {value: from.adjacency} : undefined,
    coOwner: Object.prototype.hasOwnProperty.call(from, 'coOwner') ? {value: from.coOwner} : undefined,
  };
  try {
    return read(liftTopCity(from));
  } finally {
    from.tile = saved.tile;
    from.player = saved.player;
    if (saved.stackHeight === undefined) {
      delete from.stackHeight;
    } else {
      from.stackHeight = saved.stackHeight.value;
    }
    if (saved.adjacency === undefined) {
      delete from.adjacency;
    } else {
      from.adjacency = saved.adjacency.value;
    }
    if (saved.coOwner === undefined) {
      delete from.coOwner;
    } else {
      from.coOwner = saved.coOwner.value;
    }
  }
}

/**
 * Run `read` against the board with the OCEAN LIFTED off `from` — the first
 * half of `Game.moveOceanTile` (`liftOcean`: an ocean has no owner, no stack,
 * no adjacency, no co-owner — the lift is the tile alone; from UNDER a TR44
 * city the city stays and the cell's tile is rebuilt without its cover) —
 * then put the very same tile object back. Nothing inside `read` may mutate.
 */
function withOceanLifted<T>(from: Space, read: (lifted: LiftedTile) => T): T {
  const tile = from.tile;
  if (tile === undefined) {
    throw new Error('No tile to lift on ' + from.id);
  }
  const ocean = liftOcean(from);
  try {
    return read({tile: ocean, tiers: {before: 1, after: 0}});
  } finally {
    from.tile = tile;
  }
}

/** The lift of the move's kind — the commit's own first half, run and exactly undone. */
function withTileLifted<T>(kind: MoveKind, from: Space, read: (lifted: LiftedTile) => T): T {
  return kind === 'ocean-move' ? withOceanLifted(from, read) : withCityLifted(from, read);
}

/**
 * THE HYPOTHESIS OF A MOVE, whole: the tile lifted off `from` AND standing on
 * `to` — what the board reads as once the move has run. The kind is the
 * tile's: an ocean on `from` is the ocean's move, anything else the city's —
 * a city standing on its ocean (TR44) may be the source of EITHER, so the
 * caller that knows which says so (`kind`); unnamed, the city moves.
 * The destination preview composes the same two halves (it reads some facts
 * between them); this is the form a caller that needs only «the board after
 * the move» takes. Restores both cells exactly.
 */
export function withHypotheticalMove<T>(player: IPlayer, from: Space, to: Space, read: () => T, kind?: MoveKind): T {
  kind ??= Board.isPlainOceanTop(from) ? 'ocean-move' : 'city-move';
  return withTileLifted(kind, from, (lifted) => {
    const ctx = previewContext(kind, lifted.tile.tileType, false, Board.hasRealTile(to), to.tile !== undefined, 'tile');
    return withHypotheticalTile(player, to, ctx, read);
  });
}

/**
 * THE MOVING CITY'S OWN ENDGAME VP — ONE parameter, so ONE vector. The city
 * scores `from`'s neighbours today and will score `to`'s; a neighbour of BOTH
 * cells keeps scoring and is no part of the change. The two members share the
 * pool («City VP» from the same current value) and each names its side as its
 * `reason`, so the panel merges them into one `current → resulting` with «at
 * the new space +2 · at the former space −1» under it — never two rows. Each
 * member names its own cells: the ones the city STARTS scoring, and the ones
 * it STOPS scoring (a `tile-departure` — a loss must read as one on the field).
 */
function cityMoveScoringFacts(board: Board, from: Space, to: Space, arrives: TileType): Array<BoardFact> {
  const before = cityScoringCells(board, from, arrives);
  const after = cityScoringCells(board, to, arrives);
  const beforeIds = new Set(before.map((space) => space.id));
  const afterIds = new Set(after.map((space) => space.id));
  const gained = after.filter((space) => !beforeIds.has(space.id));
  const lost = before.filter((space) => !afterIds.has(space.id));
  const current = before.length;
  if (gained.length === 0 && lost.length === 0) {
    return [{
      id: 'move-city-vp', category: 'city-greenery-scoring', timing: 'endgame', severity: 'info', recipient: {kind: 'current-player'},
      title: 'City VP',
      description: 'Unchanged: ${0} VP',
      params: [String(current)],
    }];
  }
  const out: Array<BoardFact> = [];
  if (gained.length > 0) {
    out.push({
      ...vpFact('move-city-vp-gain', 'city-greenery-scoring', 'City VP', {kind: 'current-player'}, current, current + gained.length),
      reason: 'At the new space',
      spaces: gained.map((space) => space.id),
    });
  }
  if (lost.length > 0) {
    out.push({
      ...vpFact('move-city-vp-loss', 'tile-departure', 'City VP', {kind: 'current-player'}, current, current - lost.length),
      severity: 'warning',
      reason: 'At the former space',
      spaces: lost.map((space) => space.id),
    });
  }
  return out;
}

/** The Commercial Districts standing beside any of `cells` — every one whose count of adjacent cities a move between them can change. */
function commercialDistrictsBeside(board: Board, cells: ReadonlyArray<Space>): ReadonlyArray<Space> {
  const seen = new Map<SpaceId, Space>();
  for (const cell of cells) {
    for (const adj of board.getAdjacentSpaces(cell)) {
      if (adj.tile?.tileType === TileType.COMMERCIAL_DISTRICT) {
        seen.set(adj.id, adj);
      }
    }
  }
  return [...seen.values()];
}

/**
 * A neighbour that SCORES PER ADJACENT CITY (Commercial District) recounts by
 * the move: one fewer beside the old cell, one more beside the new. Addressed
 * to the district's OWNER — another player's lands under «Other players», the
 * mover's own in their endgame block. A district beside both cells is not
 * mentioned: its count does not change.
 */
function commercialDistrictFacts(
  player: IPlayer,
  districts: ReadonlyArray<Space>,
  before: ReadonlyArray<number>,
  after: ReadonlyArray<number>): Array<BoardFact> {
  const out: Array<BoardFact> = [];
  districts.forEach((district, i) => {
    const owner = district.player?.color;
    if (owner === undefined || owner === 'neutral' || before[i] === after[i]) {
      return;
    }
    const loss = after[i] < before[i];
    const own = owner === player.color;
    out.push({
      // Only the mover's OWN loss is a departure in the field's sense (a cost to them); another player's recount is scoring.
      ...vpFact(`move-commercial-${district.id}`, loss && own ? 'tile-departure' : 'future-scoring',
        loss ? 'Commercial District loses an adjacent city' : 'Commercial District gains an adjacent city',
        recipientFor(player, owner), before[i], after[i]),
      // A loss to oneself is a warning, a gain to an opponent is one too (`vpFact`'s own rule) — a loss to an opponent is neither.
      severity: loss ? (own ? 'warning' : 'info') : (own ? 'positive' : 'warning'),
      spaces: [district.id],
    });
  });
  return out;
}

/** The OWNED Capitals standing beside any of `cells` — every one whose count of adjacent oceans a move between them can change. */
function capitalsBeside(board: Board, cells: ReadonlyArray<Space>): ReadonlyArray<Space> {
  const seen = new Map<SpaceId, Space>();
  for (const cell of cells) {
    for (const adj of board.getAdjacentSpaces(cell)) {
      if (adj.tile?.tileType === TileType.CAPITAL && adj.player !== undefined && adj.player.color !== 'neutral') {
        seen.set(adj.id, adj);
      }
    }
  }
  return [...seen.values()];
}

/** How many oceans stand beside `space` — the Capital's own scoring predicate (`specialTileAdjacencyVpFacts` reads the same). */
function adjacentOceans(board: Board, space: Space): number {
  return board.getAdjacentSpaces(space).filter(Board.isOceanSpace).length;
}

/**
 * THE CAPITALS THAT SCORE PER ADJACENT OCEAN recount by an OCEAN'S move — the
 * player's own or ANOTHER player's: one fewer beside the old cell, one more
 * beside the new, and a Capital beside BOTH cells keeps its score — stated
 * calmly in ONE line, because the player pointing at the cell is asking
 * exactly that («does the Capital lose by this?»). Addressed to the Capital's
 * OWNER — another player's lands under «Other players». A loss is told as a
 * loss on the field (`tile-departure` for the mover's own).
 */
function capitalMoveFacts(
  player: IPlayer,
  capitals: ReadonlyArray<Space>,
  before: ReadonlyArray<number>,
  after: ReadonlyArray<number>): Array<BoardFact> {
  const out: Array<BoardFact> = [];
  capitals.forEach((capital, i) => {
    const owner = capital.player?.color;
    if (owner === undefined || owner === 'neutral') {
      return;
    }
    const recipient = recipientFor(player, owner);
    if (before[i] === after[i]) {
      out.push({
        id: `move-capital-${capital.id}`, category: 'future-scoring', timing: 'endgame', severity: 'info', recipient,
        title: 'Capital VP',
        description: 'Capital: unchanged, ${0} VP',
        params: [String(before[i])],
        spaces: [capital.id],
      });
      return;
    }
    const loss = after[i] < before[i];
    const own = owner === player.color;
    // No description: the title names the event, the VP badge its size, the block heading its time — and the move's
    // destination reading is the fullest dossier of the family (the cell's own result, the parties, the former cell);
    // the rule's sentence sat under this row as four lines at 4K and pushed «ПРЕЖНЯЯ КЛЕТКА» off the panel (PL-132).
    out.push({
      ...vpFact(`move-capital-${capital.id}`, loss && own ? 'tile-departure' : 'future-scoring',
        loss ? 'Capital loses an adjacent ocean' : 'Capital gains an adjacent ocean',
        recipient, before[i], after[i]),
      severity: loss ? (own ? 'warning' : 'info') : (own ? 'positive' : 'warning'),
      spaces: [capital.id],
    });
  });
  return out;
}

/**
 * THE CAPITALS BESIDE A LEAVING OCEAN — their owner is one point poorer at
 * the end: the same predicate `specialTileAdjacencyVpFacts` counts on the way
 * in, walked over the neighbours on the way out. Shared by the removal's facts
 * (Water Export) and the SOURCE reading of an ocean's move (the destination
 * reading refines it into one vector per Capital — {@link capitalMoveFacts}).
 */
function capitalOceanLossFacts(board: Board, space: Space, idPrefix: string): Array<BoardFact> {
  const out: Array<BoardFact> = [];
  for (const neighbour of board.getAdjacentSpaces(space)) {
    if (neighbour.tile?.tileType !== TileType.CAPITAL || neighbour.player === undefined) {
      continue;
    }
    const oceans = adjacentOceans(board, neighbour);
    out.push({
      ...vpFact(`${idPrefix}-${neighbour.id}`, 'future-scoring', 'Capital loses an adjacent ocean', {kind: 'tile-owner', color: neighbour.player.color},
        oceans, oceans - 1, 'Capital scores +1 VP per adjacent ocean at game end — one fewer once this tile is gone.'),
      spaces: [neighbour.id],
    });
  }
  return out;
}

/**
 * WHAT THE FORMER CELL IS LEFT AS — the standing facts of the departure:
 *  · a STACK keeps its base and stands one tier shorter;
 *  · a single tile frees the cell: it is bare again — land, or an ocean
 *    reserve that will accept an ocean again — and its printed bonus goes to
 *    whoever places a tile there next (a property of the cell — the freed
 *    cell's own bonus icons ride the fact as chips addressed to nobody, so no
 *    gain is promised to the mover).
 */
function departureFacts(from: Space, lifted: LiftedTile): Array<BoardFact> {
  if (lifted.tiers.after > 0) {
    return [{
      id: 'move-stack', category: 'tile-move', timing: 'rule', severity: 'info', recipient: {kind: 'neutral'},
      title: 'City stack: ×${0} → ×${1}',
      params: [String(lifted.tiers.before), String(lifted.tiers.after)],
      description: 'Only the top tier moves — the cities under it stay.',
      spaces: [from.id],
    }];
  }
  const bonuses = countBonuses(from.bonus).map(([bonus, count]) => ({bonus, described: describeSpaceBonus(bonus, count)}));
  const freed: BoardFact = {
    id: 'move-vacated', category: 'tile-move', timing: 'rule', severity: 'info', recipient: {kind: 'nobody'},
    title: 'The space is freed',
    ...(bonuses.length > 0 ? {description: 'Its placement bonus goes again to whoever places a tile there next.'} : {}),
    spaces: [from.id],
  };
  // The freed cell's own printed icons ride as chips addressed to NOBODY —
  // what the next tile there collects, never a gain of the mover's. A cell
  // that prints ONE kind of bonus (most do) says it on the «freed» line
  // itself; several kinds take a line each under it.
  if (bonuses.length === 1 && bonuses[0].described.delta !== undefined) {
    return [{...freed, delta: bonuses[0].described.delta}];
  }
  const chips = bonuses.map(({bonus, described}): BoardFact => ({
    id: `move-vacated-${bonus}`,
    category: 'tile-move',
    timing: 'rule',
    severity: 'info',
    recipient: {kind: 'nobody'},
    title: described.title,
    delta: described.delta,
    spaces: [from.id],
  }));
  return [freed, ...chips];
}

// ---------------------------------------------------------------------------
// Ares facts (adapted — inert when the module is off)
// ---------------------------------------------------------------------------

/**
 * Ares ADJACENCY + hazard-cleanup facts for an active PLACEMENT preview. Reads
 * each neighbour's GENERIC `space.adjacency` metadata (NOT a hardcoded "special
 * tile = source" rule), mirroring `AresHandler.earnAdjacencyBonus`:
 *   - `ares-adjacency-bonus` — what the PLACING player gains from an adjacent
 *     tile's `adjacency.bonus` (recipient `current-player`), and
 *   - `tile-owner-benefit` — the M€ the adjacent tile's OWNER earns when a tile is
 *     placed next to it (1, or 2 with Marketing Experts; recipient `tile-owner`).
 * When the placement COVERS a hazard, the cleanup TR REWARD is surfaced here
 * (the M€ cost already flows through `placementCostFacts`). Read-only.
 */
function aresAdjacencyFacts(player: IPlayer, space: Space, hazardsMadeSevere?: ReadonlyArray<TileType>, sourceCard?: CardName): Array<BoardFact> {
  if (player.game.gameOptions.aresExtension !== true) {
    return [];
  }
  const board = player.game.board;
  const out: Array<BoardFact> = [];

  // Building on a hazard clears it → +N TR (cost is in placementCostFacts) — at the severity the play's own raise
  // leaves it (#267: a staged placement's plan names it).
  if (isHazard(space)) {
    const steps = HAZARD_STEPS[hazardSeverityWhenPlaced(space.tile?.tileType, hazardsMadeSevere)];
    if (steps > 0) {
      out.push(gainFact('hazard-cleanup-tr', 'hazard-cleanup', 'Clears the hazard', {icon: 'tr', amount: steps, direction: 'gain'}));
    }
  }

  for (const adj of board.getAdjacentSpaces(space)) {
    const adjacency = adj.adjacency;
    if (adjacency === undefined || adjacency.bonus.length === 0) {
      continue;
    }
    const ownerColor = adj.player?.color;
    const tileLabel = adj.tile?.card ?? (adj.tile !== undefined ? tileTypeToString[adj.tile.tileType] : undefined);
    const src: BoardFact['source'] = {type: 'adjacent-tile', id: adj.id, label: tileLabel, ownerColor};

    // What the PLACING player gains (the adjacency bonus). 'callback' bonuses
    // (Crashlanding) are dynamic and out of scope — skip them.
    const concrete = adjacency.bonus.filter((b): b is SpaceBonus => b !== 'callback');
    for (const [bonus, count] of countBonuses(concrete)) {
      const d = describeSpaceBonus(bonus, count);
      if (d.delta === undefined) {
        continue;
      }
      // (A unit no card of the player's can hold is skipped by name, exactly as the printed one — Bio-Fertilizer's microbe.)
      const resource = PRINTED_CARD_RESOURCE.get(bonus);
      if (resource !== undefined && noHolderFor(player, resource, sourceCard)) {
        out.push({
          ...rule(`ares-adj-${adj.id}-${bonus}-skipped`, 'ares-adjacency-bonus', 'Adjacent tile bonus',
            'No card of yours can hold it — this bonus will be skipped.', 'neutral'),
          source: src,
          spaces: [adj.id],
        });
        continue;
      }
      out.push({
        id: `ares-adj-${adj.id}-${bonus}`,
        category: 'ares-adjacency-bonus',
        timing: 'immediate',
        severity: 'positive',
        recipient: {kind: 'current-player'},
        title: 'Adjacent tile bonus',
        delta: d.delta,
        source: src,
        spaces: [adj.id],
      });
    }

    // What the adjacent tile's OWNER gains (1 M€, or 2 with Marketing Experts).
    if (ownerColor !== undefined) {
      const ownerBonus = adj.player?.tableau.has(CardName.MARKETING_EXPERTS) === true ? 2 : 1;
      out.push({
        id: `ares-adj-owner-${adj.id}`,
        category: 'tile-owner-benefit',
        timing: 'immediate',
        severity: 'positive',
        recipient: recipientFor(player, ownerColor),
        title: 'Tile owner gains M€',
        delta: {icon: 'megacredits', amount: ownerBonus, direction: 'gain'},
        source: src,
        spaces: [adj.id],
      });
    }
  }
  return out;
}

/**
 * HOVER facts for a tile that IS an Ares adjacency SOURCE — what a tile placed
 * next to it earns (the adjacency bonus) and what its OWNER earns (1/2 M€). The
 * mirror of `aresAdjacencyFacts` (which is the placer's view during placement);
 * here the source tile explains itself on hover. Read-only, aresExtension-gated.
 */
function aresAdjacencySourceFacts(player: IPlayer, space: Space): Array<BoardFact> {
  if (player.game.gameOptions.aresExtension !== true) {
    return [];
  }
  const adjacency = space.adjacency;
  if (adjacency === undefined) {
    return [];
  }
  const out: Array<BoardFact> = [];
  const concrete = adjacency.bonus.filter((b): b is SpaceBonus => b !== 'callback');
  // A neighbour earns the adjacency bonus + the OWNER earns M€ — but ONLY when
  // there is a bonus (mirrors `AresHandler.earnAdjacencyBonus`, which skips an
  // empty bonus, so a cost-only tile like Nuclear Zone pays its owner nothing).
  if (concrete.length > 0) {
    for (const [bonus, count] of countBonuses(concrete)) {
      const d = describeSpaceBonus(bonus, count);
      if (d.delta === undefined) {
        continue;
      }
      out.push({
        id: `ares-src-${bonus}`,
        category: 'ares-adjacency-bonus',
        timing: 'rule',
        severity: 'positive',
        recipient: {kind: 'neutral'},
        title: 'Bonus to an adjacent tile',
        description: 'Granted to whoever places a tile next to this.',
        delta: d.delta,
      });
    }
    const ownerColor = space.player?.color;
    if (ownerColor !== undefined) {
      const ownerBonus = space.player?.tableau.has(CardName.MARKETING_EXPERTS) === true ? 2 : 1;
      out.push({
        id: 'ares-src-owner',
        category: 'tile-owner-benefit',
        timing: 'rule',
        severity: 'positive',
        recipient: recipientFor(player, ownerColor),
        title: 'Bonus to the owner',
        description: 'The owner gains M€ when a tile is placed next to this.',
        delta: {icon: 'megacredits', amount: ownerBonus, direction: 'gain'},
      });
    }
  }
  // A neighbour PAYS extra to place next to this (Nuclear Zone: adjacency.cost).
  const adjacencyCost = adjacency.cost ?? 0;
  if (adjacencyCost > 0) {
    out.push({
      id: 'ares-src-cost',
      category: 'ares-adjacency-bonus',
      timing: 'rule',
      severity: 'warning',
      recipient: {kind: 'neutral'},
      title: 'Adjacency cost',
      description: 'Placing a tile next to this costs extra M€.',
      delta: {icon: 'megacredits', amount: adjacencyCost, direction: 'cost'},
    });
  }
  return out;
}

/** Whether a hazard tile (dust storm / erosion) occupies the cell. */
function isHazard(space: Space): boolean {
  return space.tile !== undefined && HAZARD_TILES.has(space.tile.tileType);
}

/**
 * Hover facts for a hazard cell: identity (erosion / dust storm), how building
 * here clears it (+N TR, − M€ cleanup cost), and the adjacent-placement
 * production penalty. The M€ cost reuses the REAL `placementCostInfo` source.
 */
function hazardHoverFacts(player: IPlayer, space: Space): Array<BoardFact> {
  const tt = space.tile?.tileType;
  const severe = tt === TileType.EROSION_SEVERE || tt === TileType.DUST_STORM_SEVERE;
  const erosion = tt === TileType.EROSION_MILD || tt === TileType.EROSION_SEVERE;
  const steps = HAZARD_STEPS[hazardSeverity(tt)];
  const cleanupCost = player.game.board.placementCostInfo(player, space).megacredits;
  const out: Array<BoardFact> = [];

  out.push({
    id: 'hazard-identity',
    category: 'hazard-penalty',
    timing: 'rule',
    severity: 'warning',
    recipient: {kind: 'neutral'},
    title: erosion ? 'Erosion' : 'Dust storm',
    description: severe ? 'A severe hazard zone.' : 'A hazard zone.',
  });
  out.push({
    id: 'hazard-cleanup-reward',
    category: 'hazard-cleanup',
    timing: 'rule',
    severity: 'positive',
    recipient: {kind: 'current-player'},
    title: 'Build here to clear it',
    description: 'Building a tile here removes the hazard.',
    delta: {icon: 'tr', amount: steps, direction: 'gain'},
  });
  // The build cost (hazard cleanup + any adjacency surcharge) — broken down when
  // composed, so a price changed by an adjacent Nuclear Zone is explained.
  out.push(...megacreditCostFacts(player, space, cleanupCost, 'hazard-cleanup', true));
  out.push({
    id: 'hazard-adjacency',
    category: 'hazard-penalty',
    timing: 'rule',
    severity: 'warning',
    recipient: {kind: 'neutral'},
    title: 'Placing adjacent costs production',
    description: severe ?
      'Placing a tile next to this hazard costs 2 production of your choice.' :
      'Placing a tile next to this hazard costs 1 production of your choice.',
  });
  return out;
}

// ---------------------------------------------------------------------------
// Hollandia Asteroid Deflection Zone — plant-destruction protection
// ---------------------------------------------------------------------------
// Mirrors the REAL rule (`Game.ts` sets `player.withinDeflectionZone`, consumed by
// `Player.plantsAreProtected`): a player is protected from plant destruction while
// ALL their owned tiles are inside the zone.

function deflectionCounts(p: IPlayer): {inside: number, outside: number} {
  let inside = 0;
  let outside = 0;
  for (const space of p.game.board.spaces) {
    if (!Board.spaceOwnedBy(space, p)) {
      continue;
    }
    if (space.spaceType === SpaceType.DEFLECTION_ZONE) {
      inside++;
    } else {
      outside++;
    }
  }
  return {inside, outside};
}

function deflectionStatusOf(p: IPlayer): ZonePlayerProtection['status'] {
  const {inside, outside} = deflectionCounts(p);
  if (inside > 0 && outside === 0) {
    return 'active';
  }
  if (inside === 0) {
    return 'inactive-no-zone-tiles';
  }
  return 'inactive-has-tiles-outside';
}

/** Per-player deflection-zone protection status, the viewing player first. */
function buildZoneProtection(player: IPlayer): ZoneProtection {
  const players = [...player.game.players];
  players.sort((a, b) => (a.id === player.id ? -1 : b.id === player.id ? 1 : 0));
  const statuses: Array<ZonePlayerProtection> = players.map((p) => ({color: p.color, status: deflectionStatusOf(p)}));
  return {zoneName: 'Deflection Zone', statuses};
}

const ZONE_STATUS_TITLE: Record<ZonePlayerProtection['status'], string> = {
  'active': 'Plants are protected',
  'inactive-no-zone-tiles': 'No tiles in the zone',
  'inactive-has-tiles-outside': 'Tiles outside the zone',
};

/** One fact per seat — the zone's shelter as it stands (MarsBot is a seat: the rule holds for it as for any player). */
function zoneStatusFacts(zone: ZoneProtection): Array<BoardFact> {
  return zone.statuses.map((s): BoardFact => ({
    id: `deflection-status-${s.color}`,
    category: 'map-special-zone',
    timing: 'rule',
    severity: s.status === 'active' ? 'positive' : 'info',
    recipient: {kind: 'player', color: s.color},
    title: ZONE_STATUS_TITLE[s.status],
  }));
}

/** The impact of placing on `space` on the CURRENT player's deflection protection. */
function deflectionPlacementFact(player: IPlayer, space: Space): BoardFact | undefined {
  if (space.spaceType === SpaceType.DEFLECTION_ZONE) {
    const {inside, outside} = deflectionCounts(player);
    if (outside > 0) {
      return zoneImpact('warning', 'Plant protection will not be restored — you have tiles outside the zone.');
    }
    if (inside > 0) {
      return zoneImpact('rule', 'Keeps your protection from plant destruction.');
    }
    return zoneImpact('rule', 'Activates protection from plant destruction (while all your tiles stay in the zone).');
  }
  // Placing OUTSIDE the zone while currently protected by it loses the protection.
  if (player.withinDeflectionZone === true) {
    return zoneImpact('warning', 'Disables your protection from plant destruction (a tile outside the zone).');
  }
  return undefined;
}

function zoneImpact(timing: 'warning' | 'rule', description: string): BoardFact {
  return {
    id: 'deflection-impact',
    category: 'map-special-zone',
    timing,
    severity: timing === 'warning' ? 'warning' : 'info',
    recipient: {kind: 'current-player'},
    title: 'Deflection Zone',
    description,
  };
}

// ---------------------------------------------------------------------------
// Placement cost
// ---------------------------------------------------------------------------

// Per-step hazard cleanup M€ (mild = 1 step = 8 M€, severe = 2 steps = 16 M€).
// Mirrors Board.computeAdditionalCosts.
const HAZARD_MEGACREDITS_PER_STEP = 8;

/**
 * Whether Ares placement costs are charged at all right now — the module is on
 * AND the solar phase isn't waiving them (WGT places its tiles for free). The
 * breakdown must not attribute a cost the commit path never charges.
 */
function aresCostsApply(player: IPlayer): boolean {
  return player.game.gameOptions.aresExtension === true && !AresHandler.placementCostsWaived(player.game);
}

type McCostFactor = {id: string, kind: 'cleanup' | 'adjacency' | 'base', amount: number, cardName?: string, spaceId?: SpaceId};

/**
 * Decompose the M€ placement cost into its explainable factors — hazard cleanup
 * (placing ON a hazard), each adjacent tile's surcharge (Nuclear Zone), and the
 * printed cell cost — so the player sees WHY the price differs from the base. The
 * TOTAL is authoritative (`placementCostInfo`); `base` is the reconciling remainder,
 * so the factors always sum to the total. Generic: works for ANY adjacency-cost tile.
 */
function megacreditCostFactors(
  player: IPlayer, space: Space, total: number, placesTile: boolean, hazardsMadeSevere?: ReadonlyArray<TileType>): ReadonlyArray<McCostFactor> {
  const board = player.game.board;
  const factors: Array<McCostFactor> = [];
  // Both factor kinds are ARES costs — attribute neither when Ares isn't
  // charging (module off / solar phase / no tile lands), else the
  // remainder-based `base` would mislabel an ordinary printed cell cost as
  // "Cleanup cost".
  const ares = placesTile && aresCostsApply(player);
  // …at the severity the total was priced at (`placementCostInfo` reads the same plan), or the remainder lies.
  const cleanupSteps = ares ? HAZARD_STEPS[hazardSeverityWhenPlaced(space.tile?.tileType, hazardsMadeSevere)] : 0;
  if (cleanupSteps > 0) {
    factors.push({id: 'mc-cleanup', kind: 'cleanup', amount: cleanupSteps * HAZARD_MEGACREDITS_PER_STEP});
  }
  for (const adj of board.getAdjacentSpaces(space)) {
    const adjCost = ares ? (adj.adjacency?.cost ?? 0) : 0;
    if (adjCost > 0) {
      const cardName = adj.tile?.card !== undefined ?
        baseCardName(adj.tile.card) :
        (adj.tile !== undefined ? tileTypeToString[adj.tile.tileType] : undefined);
      factors.push({id: `mc-adj-${adj.id}`, kind: 'adjacency', amount: adjCost, cardName, spaceId: adj.id});
    }
  }
  const accounted = factors.reduce((sum, f) => sum + f.amount, 0);
  const base = total - accounted;
  if (base > 0) {
    factors.unshift({id: 'mc-base', kind: 'base', amount: base});
  }
  return factors;
}

function mcFactorTitle(f: McCostFactor): string {
  switch (f.kind) {
  case 'cleanup': return 'Cleanup cost';
  case 'adjacency': return f.cardName ?? 'Adjacent tile';
  case 'base': return 'Placement cost';
  }
}

/**
 * The M€ placement cost as premium facts: a SINGLE labelled line when one factor
 * makes up the price, else a "Total placement cost" header + the contributing
 * factors — so a price bumped by an adjacent Nuclear Zone / a hazard cleanup is
 * EXPLAINED, not silently shown. `category` lets the same breakdown render in the
 * placement-preview cost section OR the hover hazard section.
 */
function megacreditCostFacts(
  player: IPlayer, space: Space, total: number, category: BoardFact['category'], affordable: boolean, placesTile = true,
  hazardsMadeSevere?: ReadonlyArray<TileType>): Array<BoardFact> {
  if (total <= 0) {
    return [];
  }
  const factors = megacreditCostFactors(player, space, total, placesTile, hazardsMadeSevere);
  const headSeverity = affordable ? 'warning' : 'danger';
  if (factors.length <= 1) {
    const f = factors[0];
    return [{
      id: 'cost-mc',
      category,
      timing: 'cost',
      severity: headSeverity,
      recipient: {kind: 'current-player'},
      title: f === undefined ? 'Placement cost' : mcFactorTitle(f),
      description: f?.kind === 'adjacency' ? 'Adjacency cost' : undefined,
      delta: {icon: 'megacredits', amount: total, direction: 'cost'},
      source: {type: 'map-rule', label: 'Placement cost'},
      ...(f?.spaceId !== undefined ? {spaces: [f.spaceId]} : {}),
    }];
  }
  const out: Array<BoardFact> = [{
    id: 'cost-mc-total',
    category,
    timing: 'cost',
    severity: headSeverity,
    recipient: {kind: 'current-player'},
    title: 'Total placement cost',
    description: 'Adjusted by the factors below.',
    delta: {icon: 'megacredits', amount: total, direction: 'cost'},
    source: {type: 'map-rule', label: 'Placement cost'},
  }];
  for (const f of factors) {
    out.push({
      id: f.id,
      category,
      timing: 'cost',
      severity: 'info',
      recipient: {kind: 'current-player'},
      title: mcFactorTitle(f),
      description: f.kind === 'adjacency' ? 'Adjacency cost' : undefined,
      delta: {icon: 'megacredits', amount: f.amount, direction: 'cost'},
      ...(f.spaceId !== undefined ? {spaces: [f.spaceId]} : {}),
    });
  }
  return out;
}

/**
 * The «why is it this much» line under the forced production loss.
 *
 * The old copy said "reduce ONE production of your choice", which was simply
 * false on any cell touching two hazards or a single severe one — the exact
 * surprise this preview exists to prevent. It now names the COUNT and the RATE,
 * and the mixed case names BOTH rates instead of averaging them into a lie.
 *
 * The count is rendered as `hazards: N` / `×N` rather than a counted noun on
 * purpose: a substituted `${0}` carries no Russian plural agreement, and this
 * text has to render 1..6 zones.
 */
function hazardAdjacencyBreakdown(
  hazards: {mild: number, severe: number} | undefined): {description: string, params: ReadonlyArray<string>} {
  if (hazards === undefined || hazards.mild + hazards.severe === 0) {
    // Defensive: a production cost with no hazard behind it can only come from a
    // future rule, so say the one thing that is still certainly true.
    return {description: 'Your choice of production.', params: []};
  }
  if (hazards.mild > 0 && hazards.severe > 0) {
    return {
      description: 'Your choice · mild ×${0} (−1), severe ×${1} (−2)',
      params: [String(hazards.mild), String(hazards.severe)],
    };
  }
  // Uniform severity — the rate comes from WHICH severity is present, never from
  // dividing the total (a future board-specific production cost would skew that).
  return {
    description: 'Your choice · adjacent hazards: ${0}, −${1} each',
    params: [String(hazards.mild + hazards.severe), hazards.severe > 0 ? '2' : '1'],
  };
}

/**
 * `ctx.tileType` is what makes the cost HONEST: the hazard-adjacency production
 * penalty is waived for an OCEAN tile and for Athena's owner, exactly as
 * `Game.addTile` will charge it (both read the shared
 * `AresHandler.subjectToHazardAdjacency` predicate).
 *
 * `ctx.placesTile` is the other half of the same honesty: every one of the Ares
 * placement costs — hazard cleanup, the adjacency M€ surcharge, the
 * hazard-adjacency production penalty — is charged by `Game.addTile` and ONLY
 * by it. A pick that lands no tile (a Mars Nomads camp move, a claim marker)
 * never reaches that code, so promising «Reduce production −1» for a camp
 * moving next to a hazard was a debt the commit never collects. What a
 * bonus-collecting pick still pays is the map's own PAY-TO-USE bonus price
 * (`grantSpaceBonuses` defers it), which `placementCostInfo` keeps on the bill;
 * a pure marker (`grantsPlacementBonus: false`) charges nothing at all — and a
 * bonus-only pick onto a hazard-covered cell collects no bonuses either, so it
 * owes no bonus price.
 */
function placementCostFacts(player: IPlayer, space: Space, ctx: PlacementPreviewContext, canAffordOptions?: CanAffordOptions): Array<BoardFact> {
  if (!ctx.placesTile && (!ctx.grantsPlacementBonus || ctx.bonusesCovered)) {
    return [];
  }
  const info = player.game.board.placementCostInfo(player, space, {tileType: ctx.tileType, placesTile: ctx.placesTile, canAffordOptions});
  const out: Array<BoardFact> = [];
  out.push(...megacreditCostFacts(player, space, info.megacredits, 'placement-cost', info.affordable, ctx.placesTile, canAffordOptions?.hazardsMadeSevere));
  if (info.production > 0) {
    // A FORCED negative: placing next to a hazard makes you reduce production.
    // The TOTAL rides the same premium chip every gain on this panel uses (red,
    // because the row's severity is danger) so the Ares penalty stops reading in
    // a different language than the rest of the board; the line under it carries
    // the WHY the chip can't: how many hazards touch this cell and what each one
    // charges.
    out.push({
      id: 'cost-production',
      category: 'placement-penalty',
      timing: 'cost',
      severity: 'danger',
      recipient: {kind: 'current-player'},
      title: 'Reduce production',
      ...hazardAdjacencyBreakdown(info.hazardAdjacency),
      // No icon: the player picks WHICH production to lose, so there is no one
      // resource sprite that would be honest here.
      delta: {icon: '', amount: info.production, direction: 'cost'},
      source: {type: 'map-rule', label: 'Hazard adjacency'},
      // The taxing neighbours. The penalty exists ⇔ hazards touch this cell
      // (`SpaceCosts.hazardAdjacency` counts exactly the adjacent hazard
      // tiles), so the same adjacency read names them.
      spaces: player.game.board.getAdjacentSpaces(space).filter(isHazard).map((s) => s.id),
    });
  }
  if (!info.affordable && info.deficit > 0) {
    out.push({
      id: 'cost-deficit',
      category: 'placement-cost',
      timing: 'warning',
      severity: 'danger',
      recipient: {kind: 'current-player'},
      title: 'Cannot afford the placement cost',
      // The chip carries the shortfall; "you need more M€" only said the title.
      delta: {icon: 'megacredits', amount: info.deficit, direction: 'cost'},
      source: {type: 'map-rule', label: 'Placement cost'},
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Fact classification → BoardPlacementPreview groups
// ---------------------------------------------------------------------------

/**
 * Drop the card-attribution tag when it only repeats the prompt. The panel's
 * title already reads "Select space for the «Solar Farm» tile", so tagging that
 * card's own facts with "Solar Farm" printed the same name three times on one
 * screen. The tag stays where it EARNS its space: another player's trigger, a
 * corporation, a card that is not the one being placed.
 */
function stripRedundantSource(facts: ReadonlyArray<BoardFact>, sourceCard: CardName | undefined): ReadonlyArray<BoardFact> {
  if (sourceCard === undefined) {
    return facts;
  }
  return facts.map((fact) =>
    (fact.source?.type === 'card' && fact.source.id === sourceCard) ?
      {...fact, source: undefined} :
      fact);
}

function classifyPlacementFacts(
  facts: ReadonlyArray<BoardFact>,
  player: IPlayer,
  spaceId: string,
  kind: BoardPlacementKind,
  legal: boolean): BoardPlacementPreview {
  const preview: BoardPlacementPreview = {
    space: spaceId as BoardPlacementPreview['space'],
    kind,
    legal,
    costFacts: [],
    immediateFacts: [],
    recipientFacts: [],
    warningFacts: [],
    futureScoringFacts: [],
    ruleFacts: [],
    progressFacts: [],
  };
  for (const fact of facts) {
    const isOther = (fact.recipient.kind === 'player' || fact.recipient.kind === 'tile-owner') &&
      fact.recipient.color !== player.color;
    // Milestone / award progress is its own block — it is neither an immediate
    // gain nor endgame scoring, and burying it in either misreads the timing.
    if (fact.category === 'milestone-progress') {
      (preview.progressFacts as Array<BoardFact>).push(fact);
    } else if (fact.timing === 'cost') {
      (preview.costFacts as Array<BoardFact>).push(fact);
    } else if (fact.timing === 'warning' || fact.severity === 'danger') {
      (preview.warningFacts as Array<BoardFact>).push(fact);
    } else if (isOther) {
      (preview.recipientFacts as Array<BoardFact>).push(fact);
    } else if (fact.timing === 'rule' || fact.recipient.kind === 'neutral' || fact.recipient.kind === 'nobody') {
      (preview.ruleFacts as Array<BoardFact>).push(fact);
    } else if (fact.timing === 'endgame' || fact.timing === 'future') {
      (preview.futureScoringFacts as Array<BoardFact>).push(fact);
    } else {
      (preview.immediateFacts as Array<BoardFact>).push(fact);
    }
  }
  return preview;
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

/**
 * The TileType this placement will actually put down: the caller's concrete
 * tile when it knows it (`SelectSpace.tileType` — a composite over-ocean tile,
 * a card's special tile), else the kind's own canonical tile.
 *
 * Only OCEAN changes any cost rule, so the kinds whose tile is card-specific
 * ('land' / 'isolated' / 'volcanic' / the upgradeable-ocean pair, which place
 * Ocean City / Ocean Farm / … — NOT an ocean) resolve to undefined = the
 * charged default. Never guess an OCEAN we aren't sure about: that would
 * under-report the cost.
 */
function placedTileType(kind: BoardPlacementKind, tileType: TileType | undefined): TileType | undefined {
  if (tileType !== undefined) {
    return tileType;
  }
  switch (kind) {
  case 'ocean':
  case 'ocean-move': return TileType.OCEAN;
  case 'greenery': return TileType.GREENERY;
  case 'city':
  case 'city-tier':
  case 'city-move':
  case 'city-over-ocean':
  case 'away-from-cities': return TileType.CITY;
  default: return undefined;
  }
}

function legalSpacesForKind(player: IPlayer, kind: BoardPlacementKind, canAffordOptions?: CanAffordOptions): ReadonlyArray<Space> {
  try {
    return player.game.board.getAvailableSpacesForType(player, kind as PlacementType, canAffordOptions);
  } catch {
    return [];
  }
}

function isPlaceable(space: Space): boolean {
  return space.tile === undefined &&
    space.spaceType !== SpaceType.COLONY &&
    space.spaceType !== SpaceType.RESTRICTED;
}

function recipientFor(player: IPlayer, ownerColor: Color): BoardFactRecipient {
  return ownerColor === player.color ? {kind: 'current-player'} : {kind: 'tile-owner', color: ownerColor};
}

function rule(id: string, category: BoardFact['category'], title: string, description: string, recipient: 'neutral' | 'nobody'): BoardFact {
  return {id, category, timing: 'rule', severity: 'info', recipient: {kind: recipient}, title, description};
}

function gainFact(id: string, category: BoardFact['category'], title: string, delta: BoardFactDelta): BoardFact {
  return {id, category, timing: 'immediate', severity: 'positive', recipient: {kind: 'current-player'}, title, delta};
}

function vpFact(
  id: string,
  category: BoardFact['category'],
  title: string,
  recipient: BoardFactRecipient,
  from: number,
  to: number,
  /** Omit when the title + the `VP` badge + the block heading already say it. */
  description?: string): BoardFact {
  return {
    id,
    category,
    timing: 'endgame',
    severity: recipient.kind === 'current-player' ? 'positive' : 'warning',
    recipient,
    title,
    description,
    vp: {from, to},
  };
}
