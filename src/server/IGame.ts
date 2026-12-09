import {MaPrice} from '../common/ma/MaPrice';
import {GlobalParameterMaximums} from '../common/boards/GlobalParameterMaximums';
import {GlobalParameterTracks} from './boards/GlobalParameterTracks';
import {MarsBoard} from './boards/MarsBoard';
import {CardName} from '../common/cards/CardName';
import {ClaimedMilestone} from './milestones/ClaimedMilestone';
import {IColony} from './colonies/IColony';
import {Color} from '../common/Color';
import {FundedAward} from './awards/FundedAward';
import {IAward} from './awards/IAward';
import {IMilestone} from './milestones/IMilestone';
import {Space} from './boards/Space';
import {LogMessageBuilder} from './logs/LogMessageBuilder';
import {LogMessage} from '../common/logs/LogMessage';
import {RevealLogMeta} from '../common/logs/RevealLogMeta';
import {Phase} from '../common/Phase';
import {IPlayer} from './IPlayer';
import {OceanAdjacencyBonusModel} from '../common/models/OceanAdjacencyBonusModel';
import {PlayerId, GameId, SpectatorId, SpaceId, isGameId} from '../common/Types';
import {AndThen, DeferredAction} from './deferredActions/DeferredAction';
import {Priority} from './deferredActions/Priority';
import {DeferredActionsQueue} from './deferredActions/DeferredActionsQueue';
import {EventRecorder} from './events/EventRecorder';
import {SerializedGame} from './SerializedGame';
import {SpaceBonus} from '../common/boards/SpaceBonus';
import {Resource} from '../common/Resource';
import {TileType} from '../common/TileType';
import {ICard} from './cards/ICard';
import {Turmoil} from './turmoil/Turmoil';
import {AresData} from '../common/ares/AresData';
import {AresAdjacencyGrantModel} from '../common/models/AresAdjacencyGrantModel';
import {TileMoveRecordModel} from '../common/boards/TileMove';
import {CardAdjacencyPayoutModel} from '../common/models/CardAdjacencyPayoutModel';
import {CellResourcePayoutModel, TilePlacementPaidResource, TilePlacementRecordModel} from '../common/models/TilePlacementRecordModel';
import {ScaleStepRewardModel} from '../common/models/ScaleStepRewardModel';
import {CardReactionRecord} from '../common/models/CardReactionModel';
import {ParameterSwingDown, ParameterSwingModel} from '../common/models/ParameterSwingModel';
import {MoonData} from './moon/MoonData';
import {SeededRandom} from '../common/utils/Random';
import {PathfindersData} from './pathfinders/PathfindersData';
import {GameOptions} from './game/GameOptions';
import {CorporationDeck, PreludeDeck, ProjectDeck, CeoDeck} from './cards/Deck';
import {Tag} from '../common/cards/Tag';
import {Tile} from './Tile';
import {Logger} from './logs/Logger';
import {GlobalParameter} from '../common/GlobalParameter';
import {UnderworldData} from './underworld/UnderworldData';
import {OrOptions} from './inputs/OrOptions';
import type {WorldGovernmentActAsker, WorldGovernmentPromptMeta} from '../common/models/PlayerInputModel';
import {IStandardProjectCard} from './cards/IStandardProjectCard';
import {AutomaState} from './automa/AutomaState';
import {Parliament} from './parliament/Parliament';
import {PoliticalOps} from './politics/PoliticalOps';

export interface Score {
  corporation: String;
  playerScore: number;
}

/**
 * How `grantSpaceBonus` actually delivered a bonus: straight into a stock
 * pool, as a card draw, or via some other flow (a deferred prompt, an
 * immediate non-stock effect). Presentation metadata only — the branches
 * report what they did, nothing reads it to decide game state.
 */
/**
 * What a cell's PRINTED bonus paid the seat that placed on it, as the tile language's record reads it
 * (`TilePlacementRecordModel`): stock units in the printed order and the cards drawn. A deferred purchase, a card
 * resource, a delegate are their own scenes and are not counted here.
 */
export type CellBonusPaid = {
  paid: Array<{resource: TilePlacementPaidResource, amount: number}>,
  cards: number,
  /** The production the printed bonus raised (an energy-production cell) — absent when none. */
  produced?: Array<{resource: TilePlacementPaidResource, amount: number}>,
};

/**
 * WHO PAYS ONE CELL BONUS: the cell that sends it, the cell the tile landed on (an Ares neighbour), and — for a
 * PLACEMENT's standard resource (Amazonis Planitia) — the reaction to the chosen resource (upstream 279d4eebb6).
 */
export type SpaceBonusSource = {
  spaceId?: SpaceId,
  placedSpaceId?: SpaceId,
  onStandardResource?: (resource: Resource) => void,
};

export type SpaceBonusGrant =
  | {kind: 'stock', resource: Resource}
  | {kind: 'production', resource: Resource}
  | {kind: 'draw'}
  | {kind: 'other'};

/**
 * HOW A PARAMETER RAISE PAYS ITS MOVER. `unrewarded: true` asks EXPLICITLY for
 * the mode the World Government's phase has implicitly (`Phase.SOLAR`): the
 * steps happen, but no terraform rating is granted to anybody, no track bonus
 * is paid (the Venus 8 % card, the 16 % rating, the alt-track resources, the
 * heat production of a temperature step) and a crossed threshold is claimed
 * NEUTRALLY rather than by the mover. It is PARITY with that phase, not a
 * stricter mode of its own — what the World Government still does (the ocean
 * of 0 °C, Aphrodite's M€) an unrewarded move still does.
 *
 * The first caller is an enacted resolution that terraforms for nobody (Gas
 * Export, RX12: «Terraform Venus 2 steps. No one gets the TR for this») — the
 * political phase is `Phase.PARLIAMENT`, so without this flag the rating would
 * silently go to whichever player handed the engine the call.
 *
 * A LOWERING ignores the flag: it never paid anything to begin with.
 */
export type ParameterMoveOptions = {unrewarded?: boolean};

/**
 * WHERE A LANDING TILE TRAVELLED FROM (Turmoil Redux TR14 Re-settlement — set
 * only by `Game.moveCityTile`): the cell it left, and, when that cell was a
 * Skyscrapers stack, the height it was left at.
 */
export type TileMoveOrigin = {
  from: Space,
  stack?: {before: number, after: number},
  /**
   * The Capitals' adjacency VP around BOTH cells as they stood before the move (PL-041 — `boards/capitalAdjacencyVp.ts`):
   * the writer snapshots them before it alters the board, `addTile` reads the board after the landing and states the
   * difference on the `tile-moved` event.
   */
  capitalsBefore?: ReadonlyArray<import('./boards/capitalAdjacencyVp').CapitalAdjacencyVp>,
};

/** The options of `IGame.addTile` — see the method. */
export type AddTileOptions = {
  /** A city TIER onto the player's own city (Skyscrapers, RX20): the cell's stack grows. */
  stacking?: boolean,
  /** The tile TRAVELLED here (TR14 / TR39): the log says «moved», the recorder writes `tile-moved`. */
  moved?: TileMoveOrigin,
  /**
   * An ORDINARY CITY ON TOP OF A PLAIN OCEAN (Turmoil Redux TR44 Aquatic
   * Research Station): `canCover` admits the city, and the cell keeps BOTH
   * pieces — the city on top, the ocean under it in `tile.covers`, each what
   * it was (`common/boards/cellPieces.ts`). Without it a city on an ocean is
   * «occupied», as it always was.
   */
  overOcean?: boolean,
  /**
   * THE PRINTED BONUS COUNTS N TIMES (Turmoil Redux TR79 Ferrus Academy — «double the placement bonus you get from
   * this»): every icon printed on the cell pays `× N` through ONE call (`grantSpaceBonuses`), so the stock, the draw
   * (one batch of 2 cards, never two draws), `CellBonusPaid` and the tile language's record all carry the honest sum.
   * ONLY the printed bonus: the ocean adjacency M€, the Ares neighbours, the party passives and the hazard-removal
   * bonus are not printed on the cell and stay × 1 by construction (none of them is paid by `grantSpaceBonuses`).
   * Absent → 1.
   */
  printedBonusMultiplier?: number,
};

export interface IGame extends Logger {
  readonly id: GameId;
  readonly name: string;
  readonly gameOptions: Readonly<GameOptions>;
  // Game-level data
  lastSaveId: number;
  readonly rng: SeededRandom;
  readonly spectatorId: SpectatorId;
  deferredActions: DeferredActionsQueue;
  createdTime: Date;
  gameAge: number; // Each log event increases it
  gameLog: Array<LogMessage>;
  events: EventRecorder; // Structured analytics event stream
  undoCount: number; // Each undo increases it
  inputsThisRound: number;
  resettable: boolean;
  generation: number;
  readonly players: ReadonlyArray<IPlayer>;
  readonly playersInGenerationOrder: ReadonlyArray<IPlayer>;

  /**
   * Stores the state of each global parameter at the end of each generation.
   *
   * Used for rendering game-end statistics.
   */
  globalsPerGeneration: Array<Partial<Record<GlobalParameter, number>>>;
  // Who claimed each global-parameter SCALE bonus (`<scale>-<step>` → colour /
  // 'neutral'). Surfaced to every client for the premium claimed/government nodes.
  scaleBonusClaims: Map<string, Color>;
  phase: Phase;
  projectDeck: ProjectDeck;
  preludeDeck: PreludeDeck;
  ceoDeck: CeoDeck;
  corporationDeck: CorporationDeck;
  board: MarsBoard;
  activePlayer: IPlayer;
  claimedMilestones: Array<ClaimedMilestone>;
  milestones: Array<IMilestone>;
  fundedAwards: Array<FundedAward>;
  awards: Array<IAward>;
  // Expansion-specific data
  colonies: Array<IColony>;
  discardedColonies: Array<IColony>; // Not serialized
  turmoil: Turmoil | undefined;
  // True when resolving Turmoil phase. Does not need to be serialized since the turmoil phase isn't saved in between.
  inTurmoil: boolean;
  /** Turmoil Redux — the Mars Parliament. Undefined unless `turmoilReduxExpansion` is on. Never set together with `turmoil`. */
  parliament: Parliament | undefined;
  /** The political facade CONTENT calls (Redux over the parliament, classic over Turmoil); undefined without a political engine. */
  readonly politics: PoliticalOps | undefined;
  aresData: AresData | undefined;
  /**
   * Bounded ring of the latest Ares adjacency payouts (presentation manifest
   * for the console placement scenes — see `AresAdjacencyGrantModel`).
   * Not serialized: a restart loses only the animation, never the money.
   */
  aresAdjacencyGrants: Array<AresAdjacencyGrantModel>;
  /**
   * Bounded ring of the latest TILE MOVES (Turmoil Redux TR14 Re-settlement):
   * the server's word that a removal on one cell and a landing on another are
   * ONE relocation, so the board's remote stage plays one tile carried across
   * instead of a lift and a drop — see `TileMoveRecordModel`. Not serialized:
   * a restart loses only the animation, never the rule.
   */
  tileMoves: Array<TileMoveRecordModel>;
  /**
   * Bounded ring of the latest «A TILE PAYS A CARD» payouts (Turmoil Redux TR21
   * Arboretum — the neighbouring cities; TR30 Red Museum — the placed tile
   * itself): which cells sent how many units onto which card — the scene's
   * whole script, read alike by the paid seat and every other viewer. See
   * `CardAdjacencyPayoutModel`. Not serialized: a restart loses only the
   * animation, never the rule.
   */
  cardAdjacencyPayouts: Array<CardAdjacencyPayoutModel>;
  /** Publish one payout into `cardAdjacencyPayouts` (the ring's `seq` law) — called only by `cards/tilePayout.recordTilePayout`. */
  publishCardAdjacencyPayout(payout: Omit<CardAdjacencyPayoutModel, 'seq'>): void;
  /**
   * Bounded ring of the latest TILES PLACED ON MARS (the tile language): who placed each and what the cell's printed
   * bonus paid them — see `TilePlacementRecordModel`. Written by `addTile` alone. Not serialized.
   */
  tilePlacements: Array<TilePlacementRecordModel>;
  /**
   * Bounded ring of the latest CELL STANDARD RESOURCES CHOSEN (Amazonis Planitia's «a standard resource of your
   * choice» cells) — see `CellResourcePayoutModel`. Written by `grantSpaceBonus` alone. Not serialized.
   */
  cellResourcePayouts: Array<CellResourcePayoutModel>;
  publishCellResourcePayout(payout: Omit<CellResourcePayoutModel, 'seq'>): void;
  /**
   * Bounded ring of the latest SCALE-STEP PAYOUTS (Turmoil Redux TR24 Venusian
   * Census, Aphrodite): what a card answering «each time the scale is
   * terraformed» paid its owner — see `ScaleStepRewardModel`. Not serialized:
   * a restart loses only the animation, never the rule.
   */
  scaleStepRewards: Array<ScaleStepRewardModel>;
  /** Publish one payout into `scaleStepRewards` (the ring's `seq` law) — called only by `cards/scaleStepReward.recordScaleStepReward`. */
  publishScaleStepReward(reward: Omit<ScaleStepRewardModel, 'seq'>): void;
  /**
   * Bounded ring of the latest CARD REACTIONS — which card's printed effect
   * fired on which channel, what woke it and what it paid (Turmoil Redux TR80
   * Hartlan Heating, the «card reaction — one framework» iteration): the
   * console's reaction scene's script for the owner and every other viewer
   * alike — see `CardReactionRecord`. Written by the event recorder alone, for
   * every passive-effect scope that produced an impact. Not serialized: a
   * restart loses only the animation, never the rule.
   */
  cardReactions: Array<CardReactionRecord>;
  /** Publish one reaction into `cardReactions` (the ring's `seq` law) and return the stored record — called only by `EventRecorder`. */
  publishCardReaction(record: Omit<CardReactionRecord, 'seq'>): CardReactionRecord;
  /**
   * Bounded ring of the latest PARAMETER SWINGS — «up and back» (Turmoil
   * Redux TR47 Ecological Experiment): the planet raised and lowered by one
   * card, the record the board's scene plays when the two halves land in one
   * response and the view's diff reads zero. See `ParameterSwingModel`. Not
   * serialized: a restart loses only the animation, never the rule.
   */
  parameterSwings: Array<ParameterSwingModel>;
  /** Publish one swing into `parameterSwings` (the ring's `seq` law) — called only by `cards/parameterSwing.recordParameterSwing`. */
  publishParameterSwing(swing: Omit<ParameterSwingModel, 'seq'>): void;
  /**
   * A CARD LOWERS A SCALE one step — the ONE function (TR47): a parameter at
   * its maximum STAYS and is named, the floor is named, otherwise the
   * engine's own negative branch with the player as the author (no rating
   * taken, no threshold re-armed). The oceans' fall is `RemoveOceanTile`.
   */
  lowerParameters(player: IPlayer, parameters: ReadonlyArray<'temperature' | 'oxygen'>): Array<ParameterSwingDown>;
  /**
   * THE ONE DISPATCHER of «a global parameter scale went up»
   * (`ICard.onGlobalParameterRaised`): every seat's tableau in generation
   * order, each call inside `events.withEffect(owner, card, 'global-parameter')`.
   * Called by the three scale functions only; nothing when `steps <= 0`.
   */
  globalParameterRaised(parameter: GlobalParameter, steps: number, by: IPlayer | undefined, level: {before: number, after: number}): void;
  moonData: MoonData | undefined;
  pathfindersData: PathfindersData | undefined;
  underworldData: UnderworldData;
  /** MarsBot (official Automa) runtime state. Undefined ⇒ ordinary game. */
  automa: AutomaState | undefined;

  // Card-specific data

  /* An optimization to see if anyone owns Mons Insurance */
  monsInsuranceOwner: IPlayer | undefined; // Not serialized
  /* For the promo Crash Site. */
  someoneHasRemovedOtherPlayersPlants: boolean;
  // Syndicate Pirate Raids
  syndicatePirateRaider?: PlayerId;
  /**
   * The spaces Gagarin Mobile Base has visited. The zeroeth element contains
   * its current location, and as it moves the new location is added to the front.
   */
  gagarinBase: Array<SpaceId>;
  /**
   * The spaces where a St. Joseph of Cupertino Mission's cathedrals are.
   */
  stJosephCathedrals: Array<SpaceId>;
  // Mars Nomads
  nomadSpace: SpaceId | undefined;
  /** When true, players may not trade for the rest of this generation. */
  tradeEmbargo: boolean;
  /** True when Behold The Emperor is in effect this coming Turmoil phase */
  beholdTheEmperor: boolean;
  /** Double Down: tracking when an action is due to double down. Does not need to be serialized. */
  inDoubleDown: boolean;
  /**
   * Double Down: once the prelude is chosen, it's set here to be tracked during its play.
   *
   * Pretty much if you double down on New Partner, and draw a prelude, then the app
   * needs to differentiate between New Partner and this one.  doubleDownPrelude: CardName;

   */
  doubleDownPrelude: CardName | undefined;

  /** If Vermin is in play and it has 10 or more animals */
  verminInEffect: boolean;
  /** If Exploitation of Venus is in effect */
  exploitationOfVenusInEffect: boolean;

  /** The set of tags available in this game. */
  readonly tags: ReadonlyArray<Tag>;
  /** Initiates the first research phase, which is when a player chooses their starting hand, corps and preludes. */
  gotoInitialResearchPhase(): void;
  gotoResearchPhase(): void;
  /**
   * THE SOFT GATES' ADMISSION: `player` closed the last sitting — give it the
   * first prompt of what the game already runs (the World Government's step it
   * owes, its draft pick, its research buy), or nothing when there is none yet.
   */
  admitToGeneration(player: IPlayer): void;
  /** Does the game end the moment this generation turns over, with no final greeneries (MarsBot's clock)? */
  endsBehindThisGeneration(): boolean;
  /** Where the game goes once the Mars Parliament has resolved (the final greeneries, or the next generation). */
  continueAfterParliamentPhase(final: boolean): void;
  save(): void;
  /**
   * Emit a realtime "game state advanced" invalidation WITHOUT persisting.
   * Used for a fully-resolved action that bumped `gameAge` but is not being
   * saved (an intermediate action with undo disabled), so other players' WS
   * clients still see it immediately instead of waiting on the fallback poll.
   */
  notifyStateChange(): void;
  serialize(): SerializedGame;
  isSoloMode() :boolean;
  // Retrieve a player by its id
  getPlayerById(id: PlayerId): IPlayer;
  defer<T>(action: DeferredAction<T>, priority?: Priority): AndThen<T>;
  milestoneClaimed(milestone: IMilestone): boolean;
  /** Returns true if Mars is fully terraformed, meaning the game should end with this generation. */
  marsIsTerraformed(): boolean;
  /** Correlation roots of causal chains that may still grow (pending deferred
   *  actions + pending prompts) — the client's atomic-notification gate. */
  openEventCorrelations(): Array<number>;
  /** Who holds each open chain (a pending action's class / a player's prompt) — diagnostics for a chain that
   *  outlives the client's ceiling (PL-297). */
  openEventCorrelationHolders(): Array<{id: number, holder: string}>;
  /** Logs a message if Mars is fully terraformed. */
  maybeLogMarsIsTerraformed(): void;
  lastSoloGeneration(): number;
  isSoloModeWin(): boolean;
  getAwardFundingCost(): number;
  /** `price` — what the funding charged and why (PC01 · GO); absent for a caller that states no price. */
  fundAward(player: IPlayer, award: IAward, price?: MaPrice): void;
  hasBeenFunded(award: IAward): boolean;
  allAwardsFunded(): boolean;
  allMilestonesClaimed(): boolean;
  hasPassedThisActionPhase(player: IPlayer): boolean;
  // Public for testing.
  incrementFirstPlayer(): void;
  // Only used in the prelude The New Space Race
  overrideFirstPlayer(newFirstPlayer: IPlayer): void;
  // The first player this generation
  readonly first: IPlayer;
  gameIsOver(): boolean;
  isDoneWithFinalProduction(): boolean;
  playerHasPassed(player: IPlayer): void;
  hasResearched(player: IPlayer): boolean;
  playerIsFinishedWithResearchPhase(player: IPlayer): void;
  /**
   * Called when a player has finished taking actions. It sets up
   * the next player, or moves to the production phase.
   */
  playerIsFinishedTakingActions(): void;
  /** The loader's road for the ACTION phase, without the reload — for a table found with nobody asked (`liveness/TableLiveness.ts`). */
  resumeActionPhase(): void;
  /**
   * Returns true if the player may place a greenery tile.
   * Applicable only during final greenery placement.
   */
  canPlaceGreenery(player: IPlayer): boolean;
  /**
   * Called during final greenery placement when a player cannot or chooses not to place any more greeneries.
   */
  playerIsDoneWithGame(player: IPlayer): void;
  /**
   * Find the next player who might be able to place a final greenery and ask them.
   *
   * If nobody can add a greenery, end the game.
   */
  /* for testing */ takeNextFinalGreeneryAction(): void;
  /** The final greenery phase stands (entered, game not ended). */
  finalGreeneryInProgress(): boolean;
  /** The seats done with the finale, as colours. */
  getDonePlayers(): Array<Color>;
  /* for testing */ worldGovernmentTerraforming(): void;
  /* for World Government Advisor and Terra colony */
  worldGovernmentTerraformingInput(player: IPlayer, asker?: WorldGovernmentPromptMeta): OrOptions;
  /* for World Government Advisor and Terra colony — `asker` names who makes the player the World Government (P67 · GL) */
  temporarySolarPhase(player: IPlayer, cb: () => void, asker?: WorldGovernmentActAsker): void;
  /**
   * THE WORLD GOVERNMENT IS ACTING IN THE MIDDLE OF THE ACTION PHASE (P67 · ledger GL): set by `temporarySolarPhase`
   * for exactly as long as the phase it borrows stands (its question and every placement it sets off — the 0 °C
   * ocean included), cleared by the restore. `phase` stays the engine's truth (SOLAR — the suppression flag); this is
   * the FACT the generation's presenters read instead (`GameModel.worldGovernmentAct`). Never serialized: no save is
   * taken while it stands (`Player.takeAction` saves once the deferred queue — the restore included — has drained).
   */
  worldGovernmentAct: {player: IPlayer, asker: WorldGovernmentActAsker} | undefined;
  increaseOxygenLevel(player: IPlayer, increments: -2 | -1 | 1 | 2, options?: ParameterMoveOptions): void;
  getOxygenLevel(): number;
  increaseVenusScaleLevel(player: IPlayer, increments: -1 | 1 | 2 | 3, options?: ParameterMoveOptions): number;
  getVenusScaleLevel(): number;
  increaseTemperature(player: IPlayer, increments: -2 | -1 | 1 | 2 | 3, options?: ParameterMoveOptions): undefined;
  getTemperature(): number;
  /** The global parameters' maximums on this map (`board.max`) — Amazonis Planitia's are larger. */
  readonly max: Readonly<GlobalParameterMaximums>;
  /** The bonuses printed along this map's temperature, oxygen and Venus tracks (`GlobalParameterTracks.ts`). */
  readonly globalParameterTracks: GlobalParameterTracks;
  getGeneration(): number;
  getPassedPlayers():ReadonlyArray<Color>;
  /**
   * Add `tile` to `space` for `player`. Triggers all effects that come with placing a tile.
   *
   * This only applies to the Mars board. See MoonExpansion.addTile for placing
   * a tile on The Moon.
   */
  addTile(player: IPlayer, space: Space, tile: Tile, options?: AddTileOptions): void;
  /**
   * A CITY TIER onto the player's own city on Mars (Turmoil Redux —
   * Skyscrapers): the cell's stack grows by one. Validated and fanned out by
   * `addTile` with `stacking` — the cell pays nothing again, every hook that
   * answers «a city tile was placed» fires.
   */
  addCityTier(player: IPlayer, space: Space): void;
  /**
   * Add `tile` to `space` for `player` without triggering any effects.
   *
   * This only applies to the Mars board.
   */
  simpleAddTile(player: IPlayer, space: Space, tile: Tile, moved?: TileMoveOrigin): void;
  /**
   * A city of the player's own MOVES from `from` to the adjacent `to`
   * (Turmoil Redux TR14 Re-settlement) — the one place a tile changes cells:
   * the top city is lifted off `from` (a stack keeps its base), landed on `to`
   * through `addTile` (bonuses, costs and every «tile placed» trigger as for
   * any placement), and recorded as ONE `tile-moved` event. Throws — before
   * touching anything — on a pair the rule does not allow.
   */
  moveCityTile(player: IPlayer, from: Space, to: Space): void;
  /**
   * ANY PLAIN OCEAN MOVES to an adjacent cell (Turmoil Redux TR39 Canyon
   * Carving) — the second writer of a move: the tile is lifted, landed through
   * `addTile` with `moved`, and the move pays its own TR; the ocean parameter,
   * its gate and its triggers are never touched.
   */
  moveOceanTile(player: IPlayer, from: Space, to: Space): void;
  /**
   * Gives all the bonuses a player may gain when placing a tile on a space.
   *
   * This includes bonuses on the map, from oceans, Ares tiles, Turmoil, Colonies, etc.
   *
   * @param coveringExistingTile when true, don't grant placement bonuses like when covering
   * a hazard tile, or overplacing one tile on top of another.
   */
  grantPlacementBonuses(player: IPlayer, space: Space, coveringExistingTile?: boolean, arcadianCommunityBonus?: boolean, printedBonusMultiplier?: number, options?: {markerMove?: boolean}): CellBonusPaid
  /**
   * Calls f(cardOwner, card) for every card in every player's tableau,
   * in generation order.
   */
  triggerForAllCards(f: (cardOwner: IPlayer, card: ICard) => void): void;

  /**
   * Gives all the bonuses from a space on the map — each printed icon `multiplier` times (`AddTileOptions
   * .printedBonusMultiplier`; 1 for every repeated grant: Frontier Town, Jansson, Development Craze, …).
   */
  grantSpaceBonuses(player: IPlayer, space: Space, multiplier?: number, options?: {asPlacement?: boolean}): CellBonusPaid;
  /**
   * The ocean adjacency M€ of a placement on `space`, paid and logged; the
   * paying neighbours returned as the presentation breakdown, `undefined` when
   * no ocean touches the cell. The ONE path the ordinary placement and an effect
   * that pays the bonus a second time (Development Craze) both run.
   */
  grantOceanAdjacencyBonus(player: IPlayer, space: Space): OceanAdjacencyBonusModel | undefined;
  /**
   * Grants one space bonus. `source.spaceId` (when known) names the PAYING
   * cell so a card draw's reveal can lift off that exact hex. Returns HOW the
   * bonus was delivered — presentation metadata for the Ares adjacency
   * manifest (co-located with the branches so it can never drift).
   */
  grantSpaceBonus(player: IPlayer, spaceBonus: SpaceBonus, count?: number, source?: SpaceBonusSource): SpaceBonusGrant;
  addGreenery(player: IPlayer, space: Space, shouldRaiseOxygen?: boolean): void;
  addCity(player: IPlayer, space: Space, cardName?: CardName | undefined): void;
  canAddOcean(): boolean;
  canRemoveOcean(): boolean;
  addOcean(player: IPlayer, space: Space): void;
  /** Lift a tile off the board; with an `actor` it is a `tile-removed` event carrying the Capitals' recount (PL-141). */
  removeTile(spaceId: string, actor?: IPlayer): void;

  /**
   * Returns the Player holding this card, or throws.
   */
  getCardPlayerOrThrow(name: CardName): IPlayer;
  /**
   * Returns the Player holding this card, or returns undefined.
   */
  getCardPlayerOrUndefined(name: CardName): IPlayer | undefined;
  /**
   * Returns the list of standard project cards used in this game, sorted by cost.
   */
  getStandardProjects(): ReadonlyArray<IStandardProjectCard>;

  log(message: string, f?: (builder: LogMessageBuilder) => void, options?: {reservedFor?: IPlayer, reveal?: RevealLogMeta}): void;
  discardForCost(cardCount: 1 | 2, toPlace: TileType): number;
  expectedPurgeTimeMs(): number;
  logIllegalState(description: string, metadata: {}): void;

  /**
   * Drafting before the first generation goes through up to 4 iterations:
   * 1. first 5 project cards,
   * 2. second 5 project cards
   * 3. [optional] preludes
   * 4. [optional] CEOs
   */
  initialDraftIteration: number;
  /**
   * When drafting n cards, this counts the each step in the draft.
   * When players get all the cards, this is 1. After everybody drafts a card,
   * this is round 2.
   */
  draftRound: number;
  getPlayerAfter(player: IPlayer): IPlayer;
  getPlayerBefore(player: IPlayer): IPlayer;

  underworldDraftEnabled: boolean;
  getActionCount(): number;
  /** WHICH ACTION is running now — the key of «once per action» (`utils/OncePerAction`; `Game.actionBegins`). */
  currentAction(): number;
  /**
   * An action begins: the queue has drained, the next action is about to be asked — `actor` is its seat
   * (`Player.takeAction`); `undefined` for a unit no seat takes (a turn's hand-over, the action phase's opening, a load).
   */
  actionBegins(actor: IPlayer | undefined): void;
  /** WHO takes the action now running — `undefined` while no seat's action runs (`Game.actionTaker`). */
  actionTaker(): IPlayer | undefined;
}

export function isIGame(object: any): object is IGame {
  return object !== undefined && object.hasOwnProperty('id') && isGameId(object.id);
}
