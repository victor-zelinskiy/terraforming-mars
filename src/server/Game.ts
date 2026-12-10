import {MaPrice} from '../common/ma/MaPrice';
import * as constants from '../common/constants';
import {altVenusBonusFor, altVenusResourceCells} from '../common/venus/altVenusBonus';
import {automaModeFor, getAutomaMaxGeneration} from '../common/automa/AutomaTypes';
import {botPaceOffset} from '../common/automa/botPace';
import {AutomaController} from './automa/AutomaController';
import {AutomaCorporations} from './automa/corps/AutomaCorporations';
import {BotTurnScheduler} from './automa/BotTurnScheduler';
import {failedAction as automaFailedAction} from './automa/AutomaFailedAction';
import {AutomaGameEnd} from './automa/AutomaGameEnd';
import {AutomaResearch} from './automa/AutomaResearch';
import {AutomaSetup} from './automa/AutomaSetup';
import {marsBotOf} from './automa/AutomaUtil';
import {DeltaProjectExpansion} from './delta/DeltaProjectExpansion';
import {AutomaState} from './automa/AutomaState';
import {AutomaTilePlacer} from './automa/AutomaTilePlacer';
import {botCoveredIconMegacredits} from './automa/AutomaPlacementBonus';
import {BeginnerCorporation} from './cards/corporation/BeginnerCorporation';
import {Board} from './boards/Board';
import {capitalAdjacencyVpAround, capitalAdjacencyVpChanges} from './boards/capitalAdjacencyVp';
import {CardName} from '../common/cards/CardName';
import {ClaimedMilestone, serializeClaimedMilestones, deserializeClaimedMilestones} from './milestones/ClaimedMilestone';
import {ColonyDealer} from './colonies/ColonyDealer';
import {ColoniesHandler} from './colonies/ColoniesHandler';
import {IColony} from './colonies/IColony';
import {Color} from '../common/Color';
import {ICorporationCard, isICorporationCard} from './cards/corporation/ICorporationCard';
import {campaignCorporationQueue, campaignPreludePickCount, campaignSelectionSkipsCorpStep, campaignSetupExtrasOwed, campaignSetupResumeInput, expectedCorporationCount, initialSelectionDoneOf, reserveCarriedPreludes, reserveCarriedProjectCards} from './campaign/CampaignMissionSetup';
import {Database} from './database/Database';
import {FundedAward, serializeFundedAwards, deserializeFundedAwards} from './awards/FundedAward';
import {IAward} from './awards/IAward';
import {IMilestone} from './milestones/IMilestone';
import {Space} from './boards/Space';
import {Tile} from './Tile';
import {LogMessageBuilder} from './logs/LogMessageBuilder';
import {LogHelper} from './LogHelper';
import {LogMessage} from '../common/logs/LogMessage';
import {RevealLogMeta} from '../common/logs/RevealLogMeta';
import {EventRecorder} from './events/EventRecorder';
import {milestoneManifest} from './milestones/Milestones';
import {awardManifest} from './awards/Awards';
import {PartyHooks} from './turmoil/parties/PartyHooks';
import {Phase} from '../common/Phase';
import {IPlayer} from './IPlayer';
import {OceanAdjacencyBonusModel} from '../common/models/OceanAdjacencyBonusModel';
import {Player} from './Player';
import {PlayerId, GameId, SpectatorId, SpaceId} from '../common/Types';
import {PlayerInput} from './PlayerInput';
import {CardResource} from '../common/CardResource';
import {ALL_RESOURCES, Resource} from '../common/Resource';
import {AndThen, DeferredAction, SimpleDeferredAction} from './deferredActions/DeferredAction';
import {ExternalDrawIntake} from './deferredActions/ExternalDrawIntake';
import {Priority} from './deferredActions/Priority';
import {DeferredActionsQueue} from './deferredActions/DeferredActionsQueue';
import {SelectPaymentDeferred} from './deferredActions/SelectPaymentDeferred';
import {SelectInitialCards} from './inputs/SelectInitialCards';
import {SelectCard} from './inputs/SelectCard';
import {turnBegins} from './inputs/deferredInputBatch';
import {PlaceOceanTile} from './deferredActions/PlaceOceanTile';
import {RemoveColonyFromGame} from './deferredActions/RemoveColonyFromGame';
import {GainResourcesDeferred} from './deferredActions/GainResourcesDeferred';
import {SerializedGame} from './SerializedGame';
import {SpaceBonus} from '../common/boards/SpaceBonus';
import {OCEAN_TILES, TileType} from '../common/TileType';
import {Turmoil} from './turmoil/Turmoil';
import {Parliament} from './parliament/Parliament';
import {ParliamentHandler} from './parliament/ParliamentHandler';
import {SittingAcks, sittingIsBarrier} from './parliament/SittingAcks';
import {caughtAtNet} from './parliament/resolutions/DivertedTerraforming';
import {ParliamentPhase} from './parliament/ParliamentPhase';
import {PlaceDelegatesOnResolution} from './parliament/PlaceDelegatesOnResolution';
import {ChairmanSeat} from './parliament/quests/ChairmanSeat';
import {PoliticalOps, politicalOpsOf} from './politics/PoliticalOps';
import {RandomMAOptionType} from '../common/ma/RandomMAOptionType';
import {AresHandler} from './ares/AresHandler';
import {AresData} from '../common/ares/AresData';
import {AresAdjacencyGrantModel} from '../common/models/AresAdjacencyGrantModel';
import {AdjacencyVpChange, TileMoveFact, TileMoveRecordModel} from '../common/boards/TileMove';
import {CardAdjacencyPayoutModel} from '../common/models/CardAdjacencyPayoutModel';
import {CellResourcePayoutModel, TilePlacementPaidResource, TilePlacementRecordModel} from '../common/models/TilePlacementRecordModel';
import {ScaleStepRewardModel} from '../common/models/ScaleStepRewardModel';
import {CARD_REACTION_RING_DEPTH, CardReactionRecord} from '../common/models/CardReactionModel';
import {ParameterSwingDown, ParameterSwingModel} from '../common/models/ParameterSwingModel';
import {parameterRoom, ParameterTable} from '../common/parliament/parameterMove';
import {recordSkippedEffect} from './deferredActions/skippedEffect';
import {GlobalParameterRaise} from './cards/GlobalParameterRaise';
import {GameSetup, normalizeBoardName} from './GameSetup';
import {GameCards} from './GameCards';
import {GlobalParameter} from '../common/GlobalParameter';
import {AresSetup} from './ares/AresSetup';
import {MoonData} from './moon/MoonData';
import {MoonExpansion} from './moon/MoonExpansion';
import {TurmoilHandler} from './turmoil/TurmoilHandler';
import {SeededRandom, UnseededRandom} from '../common/utils/Random';
import {chooseMilestonesAndAwards} from './ma/MilestoneAwardSelector';
import {BoardType} from './boards/BoardType';
import {MultiSet} from 'mnemonist';
import {GrantVenusAltTrackBonusDeferred} from './venusNext/GrantVenusAltTrackBonusDeferred';
import {PathfindersExpansion} from './pathfinders/PathfindersExpansion';
import {PathfindersData} from './pathfinders/PathfindersData';
import {AddResourcesToCard} from './deferredActions/AddResourcesToCard';
import {PLACEMENT_BONUS_SOURCE_NAME, spaceSource} from './inputs/choiceContext';
import type {ChoiceContextSource, WorldGovernmentActAsker, WorldGovernmentPromptMeta} from '../common/models/PlayerInputModel';
import {committedPlacement} from './inputs/placementContext';
import {namedCardEffect} from './inputs/choiceContext';
import {ColonyDeserializer} from './colonies/ColonyDeserializer';
import {GameLoader} from './database/GameLoader';
import {tableRebuildInProgress} from './inputs/answerJournal';
import {DEFAULT_GAME_OPTIONS, GameOptions} from './game/GameOptions';
import {CorporationDeck, PreludeDeck, ProjectDeck, CeoDeck} from './cards/Deck';
import {Logger} from './logs/Logger';
import {addDays, stringToNumber} from './database/utils';
import {Tag} from '../common/cards/Tag';
import {AddTileOptions, CellBonusPaid, IGame, SpaceBonusSource, ParameterMoveOptions, Score, SpaceBonusGrant, TileMoveOrigin} from './IGame';
import {MarsBoard} from './boards/MarsBoard';
import {GlobalParameterMaximums} from '../common/boards/GlobalParameterMaximums';
import {GlobalParameterThreshold, GlobalParameterTracks, getGlobalParameterTracks} from './boards/GlobalParameterTracks';
import {venusLevelAfterSteps, venusStepsBetween} from './venusNext/venusScale';
import {liftTopCity} from './boards/cityStack';
import {buriedOceanOf, liftOcean} from './boards/cellPieces';
import {buriedOceanUnder} from '../common/boards/cellPieces';
import {cityStandsOnOcean, isOwnCityOnMars} from './boards/cityMove';
import {isPlainOcean, oceanMoveOffer} from './boards/oceanMove';
import {findTileMove} from './boards/tileMove';
import {cityIgnoringRestrictions} from './boards/ignoreRestrictionsCity';
import {UnderworldData} from './underworld/UnderworldData';
import {UnderworldExpansion} from './underworld/UnderworldExpansion';
import {SendDelegateToArea} from './deferredActions/SendDelegateToArea';
import {BuildColony} from './deferredActions/BuildColony';
import {newInitialDraft, newPreludeDraft, newCEOsDraft, newStandardDraft} from './Draft';
import {newAutomaDraft} from './automa/AutomaDraft';
import {partition, sum, toID, toName} from '../common/utils/utils';
import {OrOptions} from './inputs/OrOptions';
import {SelectResource} from './inputs/SelectResource';
import {SelectOption} from './inputs/SelectOption';
import {createMarsSelectSpace} from './boards/marsSelectSpaceHelper';
import {maybeRenamedMilestone} from '../common/ma/MilestoneName';
import {maybeRenamedAward} from '../common/ma/AwardName';
import {AresHazards} from './ares/AresHazards';
import {hazardSeverity} from '../common/AresTileType';
import {IStandardProjectCard} from './cards/IStandardProjectCard';
import {BoardName} from '../common/boards/BoardName';
import {SpaceType} from '../common/boards/SpaceType';
import {ICard} from './cards/ICard';
import {illegalStateLine, reportServerError, reportServerIntegrity} from './diagnostics/serverDiagnostics';
import {generateGameName} from './GameName';
import {sanitizeEscapeVelocityOptions} from '@/common/game/escapeVelocity';

// Can be overridden by tests
let createGameLog: () => Array<LogMessage> = () => [];

export function setGameLog(f: () => Array<LogMessage>) {
  createGameLog = f;
}

/** The mover's standard stock, read for the measured answer of a tile move's rating (`lastTileMoveReward`). */
function stockSnapshot(player: IPlayer): Record<Resource, number> {
  return {
    [Resource.MEGACREDITS]: player.megaCredits,
    [Resource.STEEL]: player.steel,
    [Resource.TITANIUM]: player.titanium,
    [Resource.PLANTS]: player.plants,
    [Resource.ENERGY]: player.energy,
    [Resource.HEAT]: player.heat,
  };
}

/**
 * The printed bonuses `grantSpaceBonus` OFFERS once whatever its count (a purchase, a delegate): a multiplied
 * printed bonus (`grantSpaceBonuses`) offers them once per multiple instead of folding the multiple into a count.
 */
/** The committed reason of the World Government's ocean (P67 · GK): the government already acts — the cell is owed. */
export const WORLD_GOVERNMENT_ACTING_REASON = 'The World Government is already acting';
/** The name of the World Government as a source (the generation's own step has no card). */
export const WORLD_GOVERNMENT_SOURCE_NAME = 'World Government';

const OFFERED_ONCE_SPACE_BONUSES: ReadonlySet<SpaceBonus> = new Set([
  SpaceBonus.OCEAN, SpaceBonus.TEMPERATURE_4MC, SpaceBonus.COLONY, SpaceBonus.DELEGATE,
]);

export class Game implements IGame, Logger {
  public readonly id: GameId;
  public readonly name: string;
  public readonly gameOptions: Readonly<GameOptions>;
  public readonly players: ReadonlyArray<IPlayer>;
  // The API makes this readonly.
  public playersInGenerationOrder: ReadonlyArray<IPlayer> = [];

  // Game-level data
  public lastSaveId: number = 0;
  private clonedGamedId: string | undefined;
  public rng: SeededRandom;
  public spectatorId: SpectatorId;
  public deferredActions: DeferredActionsQueue = new DeferredActionsQueue();
  public createdTime: Date = new Date(0);
  public gameAge: number = 0; // Each log event increases it
  public gameLog: Array<LogMessage> = createGameLog();
  // Structured analytics event stream (alongside the text gameLog). See
  // docs/LOGGING_EVENT_MODEL_PROPOSAL.md. Reads generation/phase lazily, so this
  // field initializer running before those is safe.
  public events: EventRecorder = new EventRecorder(this);
  public undoCount: number = 0; // Each undo increases it
  public inputsThisRound = 0;
  /** The action now running (`currentAction` / `actionBegins`) — never serialized. */
  private actionSerial = 0;
  /** WHO takes it (`actionTaker`) — `undefined` for a unit no seat takes. Never serialized, like the identity. */
  private actionActor: IPlayer | undefined = undefined;
  public resettable: boolean = false;
  public globalsPerGeneration: Array<Partial<Record<GlobalParameter, number>>> = [];

  public generation: number = 1;
  public phase: Phase = Phase.RESEARCH;
  public worldGovernmentAct: {player: IPlayer, asker: WorldGovernmentActAsker} | undefined = undefined;
  public projectDeck: ProjectDeck;
  public preludeDeck: PreludeDeck;
  public ceoDeck: CeoDeck;
  public corporationDeck: CorporationDeck;
  public board: MarsBoard;

  // Global parameters
  private oxygenLevel: number = constants.MIN_OXYGEN_LEVEL;
  private temperature: number = constants.MIN_TEMPERATURE;
  private venusScaleLevel: number = constants.MIN_VENUS_SCALE;
  // Who claimed each global-parameter SCALE bonus (the premium reward zones on
  // the Venus/Oxygen/Temperature tracks). Keyed `<scale>-<step>` (e.g. `venus-8`,
  // `temperature--24`); value is the player's colour, or 'neutral' when the
  // bonus was passed during World Government terraforming (claimed by no one).
  // Public, additive — surfaced to every client so the claim shows for all.
  public scaleBonusClaims: Map<string, Color> = new Map();
  public readonly max: Readonly<GlobalParameterMaximums>;
  public readonly globalParameterTracks: GlobalParameterTracks;

  // Player data
  public activePlayer: IPlayer;
  /** Players that are done with the game after final greenery placement. */
  private donePlayers = new Set<PlayerId>();
  /**
   * THE FINALE IS IN PROGRESS — set the moment the final greenery loop is entered (every entry of
   * `takeNextFinalGreeneryAction`, a restored game's included), cleared by the END. Not serialized on purpose:
   * a loaded game re-enters the loop on load, and the flag is re-derived there.
   */
  private finalGreeneryStarted = false;
  private passedPlayers = new Set<PlayerId>();
  private researchedPlayers = new Set<PlayerId>();
  /** The seats whose way out of the research phase is still RUNNING (`playerIsFinishedWithResearchPhase`) — the
   *  phase turns only when nobody's is. Never serialized: the deferred queue it waits on is not either. */
  private researchDraining = new Set<PlayerId>();
  /** The first player of this generation. */
  public first: IPlayer;

  // Drafting
  public draftRound: number = 1;
  public initialDraftIteration: number = 1;

  // Milestones and awards
  public claimedMilestones: Array<ClaimedMilestone> = [];
  public milestones: Array<IMilestone> = [];
  public fundedAwards: Array<FundedAward> = [];
  public awards: Array<IAward> = [];

  // Expansion-specific data
  public colonies: Array<IColony> = [];
  public discardedColonies: Array<IColony> = []; // Not serialized
  public turmoil: Turmoil | undefined;
  public aresData: AresData | undefined;
  public aresAdjacencyGrants: Array<AresAdjacencyGrantModel> = []; // Not serialized (presentation manifest ring)
  public tileMoves: Array<TileMoveRecordModel> = []; // Not serialized (presentation ring — see IGame.tileMoves)
  public cardAdjacencyPayouts: Array<CardAdjacencyPayoutModel> = []; // Not serialized (presentation ring — see IGame.cardAdjacencyPayouts)
  public tilePlacements: Array<TilePlacementRecordModel> = []; // Not serialized (presentation ring — see IGame.tilePlacements)
  public cellResourcePayouts: Array<CellResourcePayoutModel> = []; // Not serialized (presentation ring — see IGame.cellResourcePayouts)
  public scaleStepRewards: Array<ScaleStepRewardModel> = []; // Not serialized (presentation ring — see IGame.scaleStepRewards)
  public parameterSwings: Array<ParameterSwingModel> = []; // Not serialized (presentation ring — see IGame.parameterSwings)
  public cardReactions: Array<CardReactionRecord> = []; // Not serialized (presentation ring — see IGame.cardReactions)
  public moonData: MoonData | undefined;
  public pathfindersData: PathfindersData | undefined;
  public underworldData: UnderworldData = UnderworldExpansion.initializeGameWithoutUnderworld();
  public inTurmoil: boolean = false;
  /** Turmoil Redux — the Mars Parliament (see IGame.parliament). */
  public parliament: Parliament | undefined;
  /** The political facade for content: Redux over the parliament, classic over Turmoil, none otherwise. */
  public get politics(): PoliticalOps | undefined {
    return politicalOpsOf(this);
  }
  /** MarsBot (official Automa) runtime state. Undefined ⇒ ordinary game. */
  public automa: AutomaState | undefined;

  // Card-specific data
  // Mons Insurance promo corp
  public monsInsuranceOwner: IPlayer | undefined; // Not serialized
  // Crash Site promo project
  public someoneHasRemovedOtherPlayersPlants: boolean = false;
  // Syndicate Pirate Raids
  public syndicatePirateRaider?: PlayerId;
  // Gagarin Mobile Base
  public gagarinBase: Array<SpaceId> = [];
  // St. Joseph of Cupertino Mission
  stJosephCathedrals: Array<SpaceId> = [];
  // Mars Nomads
  nomadSpace: SpaceId | undefined = undefined;
  // Trade Embargo
  public tradeEmbargo: boolean = false;
  // Behold The Emperor
  public beholdTheEmperor: boolean = false;
  // Double Down
  public inDoubleDown: boolean = false;
  public doubleDownPrelude: CardName | undefined = undefined;

  // Vermin
  public verminInEffect: boolean = false;
  public exploitationOfVenusInEffect: boolean = false;

  // Whether the one-time "Mars is terraformed" announcement has been logged. Not serialized:
  // once Mars is terraformed the global parameters stay maxed, so this is never re-triggered.
  private marsIsTerraformedAnnounced: boolean = false;

  /* The set of tags available in this game. */
  public readonly tags: ReadonlyArray<Tag>;

  public underworldDraftEnabled = true;

  private constructor(
    id: GameId,
    name: string,
    players: Array<IPlayer>,
    first: IPlayer,
    activePlayer: PlayerId,
    spectatorId: SpectatorId,
    gameOptions: GameOptions,
    rng: SeededRandom,
    board: MarsBoard,
    projectDeck: ProjectDeck,
    corporationDeck: CorporationDeck,
    preludeDeck: PreludeDeck,
    ceoDeck: CeoDeck,
    tags: ReadonlyArray<Tag>) {
    this.id = id;
    this.name = name;
    this.gameOptions = {...gameOptions};
    this.players = players;
    const playerIds = players.map(toID);
    if (playerIds.includes(first.id) === false) {
      throw new Error('Cannot find first player ' + first.id + ' in [' + playerIds + ']');
    }
    if (playerIds.includes(activePlayer) === false) {
      throw new Error('Cannot find active player ' + activePlayer + ' in [' + playerIds + ']');
    }
    if (new Set(playerIds).size !== players.length) {
      throw new Error('Duplicate player found: [' + playerIds + ']');
    }
    const colors = players.map((p) => p.color);
    if (new Set(colors).size !== players.length) {
      throw new Error('Duplicate color found: [' + colors + ']');
    }

    this.activePlayer = this.getPlayerById(activePlayer);
    this.first = first; // To satisfy the constructor.
    this.setFirstPlayer(first);
    this.spectatorId = spectatorId;
    this.rng = rng;
    this.projectDeck = projectDeck;
    this.corporationDeck = corporationDeck;
    this.preludeDeck = preludeDeck;
    this.ceoDeck = ceoDeck;
    this.board = board;
    this.max = board.max;
    this.globalParameterTracks = getGlobalParameterTracks(gameOptions.boardName);

    this.players.forEach((player) => {
      player.setup(this);
      if (player.tableau.has(CardName.MONS_INSURANCE)) {
        this.monsInsuranceOwner = player;
      }
    });

    // Turmoil Redux: the Scientists' party effect grants a wild tag, so the
    // tag is in play even when no deck prints one. Added here, not at
    // creation, so a save from before this rule gains the cell too.
    this.tags = gameOptions.turmoilReduxExpansion && !tags.includes(Tag.WILD) ? [...tags, Tag.WILD] : tags;
  }

  private setFirstPlayer(first: IPlayer) {
    if (!this.isSoloMode()) {
      this.log('First player this generation is ${0}', (b) => b.player(first));
    }
    this.first = first;
    const e = [...this.players, ...this.players];
    const idx = e.findIndex((p) => p.id === this.first.id);
    this.playersInGenerationOrder = e.slice(idx, idx + this.players.length);
  }

  public static newInstance(id: GameId,
    players: Array<IPlayer>,
    firstPlayer: IPlayer,
    spectatorId: SpectatorId,
    partialOptions: Partial<GameOptions> = {},
    seed = 0): Game {
    if (partialOptions.expansions === undefined) {
      partialOptions.expansions = {
        corpera: partialOptions.corporateEra ?? false,
        venus: partialOptions.venusNextExtension ?? false,
        colonies: partialOptions.coloniesExtension ?? false,
        prelude: partialOptions.preludeExtension ?? false,
        prelude2: partialOptions.prelude2Expansion ?? false,
        turmoil: partialOptions.turmoilExtension ?? false,
        promo: partialOptions.promoCardsOption ?? false,
        community: partialOptions.communityCardsOption ?? false,
        ares: partialOptions.aresExtension ?? false,
        moon: partialOptions.moonExpansion ?? false,
        pathfinders: partialOptions.pathfindersExpansion ?? false,
        ceo: partialOptions.ceoExtension ?? false,
        starwars: partialOptions.starWarsExpansion ?? false,
        underworld: partialOptions.underworldExpansion ?? false,
        deltaProject: partialOptions.deltaProjectExpansion ?? false,
        turmoilRedux: partialOptions.turmoilReduxExpansion ?? false,
      };
    }
    const gameOptions = {...DEFAULT_GAME_OPTIONS, ...partialOptions};
    if (gameOptions.testMode) {
      gameOptions.startingCorporations = constants.TEST_MODE_CORPORATION_CARDS_DEALT_PER_PLAYER;
      gameOptions.startingPreludes = constants.TEST_MODE_PRELUDE_CARDS_DEALT_PER_PLAYER;
    }

    if (gameOptions.clonedGamedId !== undefined) {
      throw new Error('Cloning should not come through this execution path.');
    }
    if (gameOptions.customPreludes !== undefined && gameOptions.customPreludes.includes(CardName.DELTA_PROJECT)) {
      throw new Error('Delta Project cannot be included in custom preludes. It is a global subsystem available to all players, not a prelude card.');
    }
    if (gameOptions.bannedCards !== undefined && gameOptions.bannedCards.includes(CardName.DELTA_PROJECT)) {
      throw new Error('Delta Project cannot be banned. It is a global subsystem available to all players, not a prelude card.');
    }
    // Turmoil Redux replaces classic Turmoil's political engine and needs the
    // colony tiles its rules and content lean on (rulebook p.12).
    if (gameOptions.turmoilReduxExpansion) {
      if (gameOptions.turmoilExtension) {
        throw new Error('Turmoil Redux and classic Turmoil are mutually exclusive.');
      }
      if (!gameOptions.coloniesExtension) {
        throw new Error('Turmoil Redux requires the Colonies expansion.');
      }
    }

    // Solo vs MarsBot (official Automa): reject unsupported modules loudly and
    // seat the bot as a REAL second player — every two-player rule (turn order,
    // first-player rotation, game end without a Venus requirement, no neutral
    // solo tiles) then applies for free.
    if (gameOptions.automa !== undefined) {
      AutomaSetup.validateOptions(gameOptions);
      if (!players.some((p) => p.isMarsBot)) {
        players = [...players, AutomaSetup.createBotPlayer(id, players.map((p) => p.color))];
      }
      const automaHumans = players.filter((p) => !p.isMarsBot);
      if (players.filter((p) => p.isMarsBot).length !== 1 ||
          automaHumans.length < 1 || automaHumans.length > 4) {
        throw new Error('An automa game seats 1-4 human players against exactly one MarsBot');
      }
      // The MODE is derived AUTHORITATIVELY from the seat count and persisted
      // via gameOptions (Mode B canon: docs/AUTOMA_PROMO_MULTIPLAYER_FRAME.md
      // §12 Q1) — the ban / instant-loss predicates read it downstream.
      gameOptions.automa = {
        ...gameOptions.automa,
        mode: automaModeFor(automaHumans.length),
      };
      if (firstPlayer.isMarsBot) {
        throw new Error('A human player is the starting player of an automa game');
      }
      if (gameOptions.automa.mode === 'official-solo') {
        // The start-of-game DRAFT variants DEGENERATE with a single human:
        // there is nobody to pass cards to, and MarsBot never joins the
        // human's starting picks (the official Automa setup deals the standard
        // 2 corps / 4 preludes / 10 project cards; the bot gets its prelude
        // compensation as extra action-deck cards instead). Normalize them off
        // rather than rejecting — the human's setup is identical either way,
        // and the fork's default template ships with the prelude draft on.
        // Mode B (§12 Q8): humans DO draft among themselves — the bot is
        // excluded from the start-of-game circles via Draft.participants().
        gameOptions.initialDraftVariant = false;
        gameOptions.preludeDraftVariant = false;
        gameOptions.ceosDraftVariant = false;
      }
    }

    const rng = new SeededRandom(seed);
    const board = GameSetup.newBoard(gameOptions, rng);
    const gameCards = new GameCards(gameOptions);

    const projectDeck = new ProjectDeck(gameCards.getProjectCards(), [], rng);
    projectDeck.shuffle();

    const corporationDeck = new CorporationDeck(gameCards.getCorporationCards(), [], rng);
    corporationDeck.shuffle(gameOptions.customCorporationsList);

    const preludeDeck = new PreludeDeck(gameCards.getPreludeCards(), [], rng);
    preludeDeck.shuffle(gameOptions.customPreludes);

    const ceoDeck = new CeoDeck(gameCards.getCeoCards(), [], rng);
    ceoDeck.shuffle(gameOptions.customCeos);

    // Campaign carryover reservation («Наследие проектов»): each carried
    // project card leaves the deck BEFORE any deal — the single instance
    // enters the game only through the owner's hand at base-corp play, so a
    // second copy can never be dealt, drawn or reshuffled in.
    if (gameOptions.campaign !== undefined) {
      reserveCarriedProjectCards(projectDeck, players);
      // The «Тендеры» mode's «Продление программы»: a carried prelude leaves
      // the prelude deck the same way, before any deal.
      reserveCarriedPreludes(preludeDeck, players);
    }

    const activePlayer = firstPlayer.id;

    const tags = new Set<Tag>();
    for (const deck of [projectDeck, corporationDeck, preludeDeck, ceoDeck]) {
      for (const card of deck.drawPile) {
        for (const tag of card.tags) {
          tags.add(tag);
        }
      }
    }

    if (players.length === 1) {
      gameOptions.draftVariant = false;
      gameOptions.initialDraftVariant = false;
      gameOptions.preludeDraftVariant = false;
      gameOptions.randomMA = RandomMAOptionType.NONE;

      // Single player game player starts with 14TR
      players[0].setTerraformRating(14);
    }

    const name = generateGameName(UnseededRandom.INSTANCE);
    const game = new Game(id, name, players, firstPlayer, activePlayer, spectatorId, gameOptions, rng, board, projectDeck, corporationDeck, preludeDeck, ceoDeck, Array.from(tags));
    // This evaluation of created time doesn't match what's stored in the database, but that's fine.
    game.createdTime = new Date();
    // Initialize Ares data
    if (gameOptions.aresExtension) {
      game.aresData = AresSetup.initialData(gameOptions.aresHazards, players);
    }

    const hasVolcanicSpaces = board.spaces.some((space) => space.volcanic === true);
    // The set's draw reads a seeded stream OF ITS OWN (derived from the game's seed, never the deal's `rng` — the
    // deal of every existing seed stays what it was): a game that draws its milestones and awards is reproducible by
    // its seed, and on Hollandia — no row of its own — that is every game.
    const maRng = new SeededRandom(seed, (Math.floor(seed * 4294967296) ^ 0x4D415257) >>> 0);
    const {milestones, awards} = chooseMilestonesAndAwards(gameOptions, {hasVolcanicSpaces}, maRng);
    game.milestones = milestones.map(milestoneManifest.createOrThrow);
    game.awards = awards.map(awardManifest.createOrThrow);

    // Add colonies stuff
    if (gameOptions.coloniesExtension) {
      const colonyDealer = new ColonyDealer(rng, gameOptions);
      colonyDealer.drawColonies(players.length);
      game.colonies = colonyDealer.colonies;
      game.discardedColonies = colonyDealer.discardedColonies;
    }

    // Add Turmoil stuff
    if (gameOptions.turmoilExtension) {
      game.turmoil = Turmoil.newInstance(game, gameOptions.politicalAgendasExtension);
    }

    // Turmoil Redux — the Mars Parliament (after the colonies: its setup reads the RNG in sequence).
    if (gameOptions.turmoilReduxExpansion) {
      game.parliament = Parliament.newInstance(game);
    }

    // Must configure this before solo placement.
    if (gameOptions.underworldExpansion) {
      game.underworldData = UnderworldExpansion.initialize(rng, gameOptions.boardName === BoardName.AMAZONIS_PLANITIA);
    }

    // and 2 neutral cities and forests on board
    if (players.length === 1) {
      //  Setup solo player's starting tiles
      GameSetup.setupNeutralPlayer(game);
    }

    // Setup Ares hazards
    if (gameOptions.aresExtension && gameOptions.aresHazards) {
      AresSetup.setupHazards(game);
    }

    if (gameOptions.moonExpansion) {
      game.moonData = MoonExpansion.initialize(gameOptions, rng);
    }

    if (gameOptions.pathfindersExpansion) {
      game.pathfindersData = PathfindersExpansion.initialize(game);
    }

    if (game.gameOptions.deltaProjectExpansion) {
      // The Delta Project ("Гидросеть") is a global engineering subsystem, not a
      // prelude card: every player participates in the shared track from the
      // start and advances via the standard "Advance on the Delta Project track"
      // action (see Player.getActions). No card is dealt or played.
      for (const player of game.players) {
        player.deltaProjectData = {position: 0, jovianBonus: false, usedThisGeneration: false, stops: []};
      }
    }

    // EVERY SEAT IS DEALT AN OPENING, AS MANY CARDS AS EACH OTHER — the deck decides how many, never only the option. A
    // seat with no corporation to choose from is never asked, and the opening waits for every seat: a table whose
    // corporations ran out stood dead from its first minute (six seats with no expansion: 2, 2, 2, 2, 2, 0; five seats
    // of the test mode: 8, 8, 6, 0, 0). Preludes likewise: two of them are chosen. MarsBot is dealt none, and a
    // campaign's final mission deals no corporations: neither is a seat here.
    const humans = players.filter((p) => !p.isMarsBot);
    const eachOf = (asked: number, deck: {drawPile: ReadonlyArray<ICard>}, seats: number) =>
      seats === 0 ? asked : Math.min(asked, Math.floor(deck.drawPile.length / seats));
    const choosing = humans.filter((p) => !campaignSelectionSkipsCorpStep(p)).length;
    const corporationsEach = eachOf(gameOptions.startingCorporations, corporationDeck, choosing);
    if (corporationsEach < gameOptions.startingCorporations) {
      if (corporationsEach < 1) {
        throw new Error(`There are not enough corporation cards for ${choosing} players (${corporationDeck.drawPile.length} in the deck)`);
      }
      // (A shortage falls back to the two of the printed rules, as it always did — or to one, if the deck has fewer.)
      gameOptions.startingCorporations = gameOptions.testMode ? corporationsEach : Math.min(2, corporationsEach);
    }
    if (gameOptions.preludeExtension) {
      const asked = Math.max(gameOptions.startingPreludes ?? 0, constants.PRELUDE_CARDS_DEALT_PER_PLAYER);
      gameOptions.startingPreludes = eachOf(asked, preludeDeck, humans.length);
      if (gameOptions.startingPreludes < Math.max(...humans.map(campaignPreludePickCount))) {
        throw new Error(`There are not enough prelude cards for ${humans.length} players (${preludeDeck.drawPile.length} in the deck)`);
      }
    }

    // DEV "guaranteed cards": lift them to the top of the project deck as LATE
    // as possible — a solo game's neutral player already drew and discarded off
    // that deck above, so ordering it at construction time would let the setup
    // eat the very cards the developer asked for.
    projectDeck.putOnTop(gameOptions.customProjectCards);

    // Initialize each player:
    // Give them their corporation cards, other cards, starting production,
    // handicaps.
    for (const player of game.playersInGenerationOrder) {
      // MarsBot has no corporation, hand, preludes or production — its whole
      // setup (bonus deck + action deck) happens in AutomaSetup.setup below,
      // AFTER the human got their cards (the official setup order).
      if (player.isMarsBot) {
        continue;
      }
      player.setTerraformRating(player.terraformRating + player.handicap);
      if (!gameOptions.corporateEra) {
        player.production.override({
          megacredits: 1,
          steel: 1,
          titanium: 1,
          plants: 1,
          energy: 1,
          heat: 1,
        });
      }

      if (!player.beginner ||
        // Bypass beginner choice if any extension is choosen
        gameOptions.ceoExtension ||
        gameOptions.preludeExtension ||
        gameOptions.prelude2Expansion ||
        gameOptions.venusNextExtension ||
        gameOptions.coloniesExtension ||
        gameOptions.turmoilExtension ||
        gameOptions.initialDraftVariant ||
        gameOptions.preludeDraftVariant ||
        gameOptions.underworldExpansion ||
        gameOptions.moonExpansion) {
        // A FINAL campaign mission deals NO corporations — the player deploys
        // the accumulated lineage instead («Штаб»). Preludes/CEOs/projects
        // below are deliberately untouched.
        if (!campaignSelectionSkipsCorpStep(player)) {
          player.dealtCorporationCards.push(...corporationDeck.drawN(game, gameOptions.startingCorporations));
        }
        if (gameOptions.initialDraftVariant === false) {
          const projectCardsToDeal = gameOptions.testMode ? constants.TEST_MODE_PROJECT_CARDS_DEALT_PER_PLAYER : 10;
          player.dealtProjectCards.push(...projectDeck.drawN(game, projectCardsToDeal));
        }
        if (gameOptions.preludeExtension) {
          player.dealtPreludeCards.push(...preludeDeck.drawN(game, gameOptions.startingPreludes));
        }
        if (gameOptions.ceoExtension) {
          gameOptions.startingCeos = Math.max(gameOptions.startingCeos ?? 0, constants.CEO_CARDS_DEALT_PER_PLAYER);
          player.dealtCeoCards.push(...ceoDeck.drawN(game, gameOptions.startingCeos));
        }
      } else {
        game.playerHasPickedCorporationCard(player, new BeginnerCorporation());
      }
    }

    // MarsBot's decks are built AFTER the human's cards are dealt (official order:
    // you get your starting hand, then MarsBot gets its action deck).
    if (gameOptions.automa !== undefined) {
      game.automa = AutomaSetup.setup(game);
    }

    // Print game_id if solo game
    if (players.length === 1) {
      game.log('The id of this game is ${0}', (b) => b.rawString(id));
    }

    players.forEach((player) => {
      if (player.isMarsBot) {
        return;
      }
      game.log('Good luck ${0}!', (b) => b.player(player), {reservedFor: player});
    });

    game.log('Generation ${0}', (b) => b.forNewGeneration().number(game.generation));

    game.gotoInitialPhase();

    return game;
  }

  /** Properly starts the game with the project draft, or initial research phase. */
  private gotoInitialPhase(): void {
    // Initial Draft
    if (this.gameOptions.initialDraftVariant) {
      this.phase = Phase.INITIALDRAFTING;
      newInitialDraft(this).startDraft();
    } else {
      this.gotoInitialResearchPhase();
    }
  }

  /**
   * A SAVE NEVER HOLDS A QUESTION ONLY THE DEFERRED QUEUE CAN ASK (FREEZE ZERO, stage 5 — reload equivalence).
   *
   * The queue is not serialized, and a prompt is not either: a loaded game asks what its PHASE can re-derive (the
   * action menu, a draft's pick, the research buy, a law's own step — `deserialize`). A question the queue raised is
   * none of those — it is the middle of a chain (a colony's build bonus asking for its ocean, a production to lose, a
   * resource to choose), and a save taken while it stands comes back WITHOUT it: the game goes on as if it had been
   * answered, and what the answer would have given is lost. The action phase never saves there (`Player.takeAction`
   * saves once its queue has drained); the Parliament did — a law's free colony on Europa, the build's ocean still
   * asked, another seat offered its early close and the sitting saved: the reload adjourned the Parliament with the
   * ocean never placed (the engine fuzz's reload check — seeds 113 · 118 · 177).
   *
   * …AND THE SAME WHILE THE CHAIN STILL HAS WORK QUEUED, asked or not: the chairmanship saved the moment its quest was
   * answered — with the trade's colony bonus still waiting in the queue behind it; loaded, a settler's «Collect N
   * cards» was never asked and the next seat's turn stood in its place (the fuzz's first night on CI — seed
   * 2077900043). The one kind of queued work a save may hold is what a load queues again by itself
   * (`IDeferredAction.requeuedOnLoad` — the opening's colony removal).
   *
   * So the save is NOT TAKEN while such a question stands: the last save before it holds (a consistent point by
   * construction — a reload goes back to the answer that led here, and nothing is paid twice or lost), and the next
   * save point after the answer persists what happened. The table is told all the same (the realtime invalidation a
   * save would have sent).
   */
  public save(): void {
    // A TABLE BEING REBUILT from its last save (`inputs/answerRollback.ts` — an answer threw half-way) is not the live
    // table yet: it writes no save over the live one's, and tells no page (the swap tells them once).
    if (tableRebuildInProgress()) {
      return;
    }
    if (this.deferredActions.asksAnyOf(this.players) || this.deferredActions.holdsWorkNoSaveKeeps()) {
      this.notifyStateChange();
      return;
    }
    GameLoader.getInstance().saveGame(this);
  }

  public notifyStateChange(): void {
    if (tableRebuildInProgress()) {
      return;
    }
    GameLoader.getInstance().notifyGameStateChanged(this);
  }

  public serialize(): SerializedGame {
    const result: SerializedGame = {
      activePlayer: this.activePlayer.id,
      awards: this.awards.map(toName),
      beholdTheEmperor: this.beholdTheEmperor,
      board: this.board.serialize(),
      claimedMilestones: serializeClaimedMilestones(this.claimedMilestones),
      ceoDeck: this.ceoDeck.serialize(),
      colonies: this.colonies.map((colony) => colony.serialize()),
      corporationDeck: this.corporationDeck.serialize(),
      createdTimeMs: this.createdTime.getTime(),
      currentSeed: this.rng.current,
      deferredActions: [],
      donePlayers: Array.from(this.donePlayers),
      draftRound: this.draftRound,
      exploitationOfVenusInEffect: this.exploitationOfVenusInEffect,
      first: this.first.id,
      fundedAwards: serializeFundedAwards(this.fundedAwards),
      gagarinBase: this.gagarinBase,
      stJosephCathedrals: this.stJosephCathedrals,
      nomadSpace: this.nomadSpace,
      gameAge: this.gameAge,
      gameLog: this.gameLog,
      gameEvents: this.events.events,
      eventSeq: this.events.sequence,
      gameOptions: this.gameOptions,
      generation: this.generation,
      globalsPerGeneration: this.globalsPerGeneration,
      id: this.id,
      initialDraftIteration: this.initialDraftIteration,
      lastSaveId: this.lastSaveId,
      milestones: this.milestones.map(toName),
      moonData: MoonData.serialize(this.moonData),
      name: this.name,
      oxygenLevel: this.oxygenLevel,
      passedPlayers: Array.from(this.passedPlayers),
      pathfindersData: PathfindersData.serialize(this.pathfindersData),
      phase: this.phase,
      players: this.players.map((p) => p.serialize()),
      preludeDeck: this.preludeDeck.serialize(),
      projectDeck: this.projectDeck.serialize(),
      researchedPlayers: Array.from(this.researchedPlayers),
      seed: this.rng.seed,
      someoneHasRemovedOtherPlayersPlants: this.someoneHasRemovedOtherPlayersPlants,
      spectatorId: this.spectatorId,
      syndicatePirateRaider: this.syndicatePirateRaider,
      tags: this.tags,
      scaleBonusClaims: Array.from(this.scaleBonusClaims.entries()),
      temperature: this.temperature,
      tradeEmbargo: this.tradeEmbargo,
      underworldData: this.underworldData,
      undoCount: this.undoCount,
      venusScaleLevel: this.venusScaleLevel,
      verminInEffect: this.verminInEffect,
    };
    if (this.aresData !== undefined) {
      result.aresData = this.aresData;
    }
    if (this.automa !== undefined) {
      result.automa = this.automa.serialize();
    }
    if (this.clonedGamedId !== undefined) {
      result.clonedGamedId = this.clonedGamedId;
    }
    if (this.turmoil !== undefined) {
      result.turmoil = this.turmoil.serialize();
    }
    if (this.parliament !== undefined) {
      result.parliament = this.parliament.serialize();
    }
    return result;
  }

  public isSoloMode() :boolean {
    return this.players.length === 1;
  }

  // Function to retrieve a player by it's id
  public getPlayerById(id: PlayerId): IPlayer {
    const player = this.players.find((p) => p.id === id);
    if (player === undefined) {
      throw new Error(`player ${id} does not exist on game ${this.id}`);
    }
    return player;
  }

  public defer<T>(action: DeferredAction<T>, priority?: Priority): AndThen<T> {
    if (priority !== undefined) {
      action.priority = priority;
    }
    this.deferredActions.push(action);
    return action;
  }

  public milestoneClaimed(milestone: IMilestone): boolean {
    return this.claimedMilestones.some(
      (claimedMilestone) => claimedMilestone.milestone.name === milestone.name,
    );
  }

  /**
   * The correlation roots of every causal chain that may STILL GROW: chains
   * captured by pending deferred actions, plus each player's pending prompt's
   * own scope (a sub-prompt mid-action extends its chain when answered).
   * Served on the game model so the client's notification layer can hold an
   * event in its PREPARED state until the chain is complete — the atomic
   * "no half-story is ever presented" contract.
   */
  public openEventCorrelations(): Array<number> {
    const out = this.deferredActions.openEventCorrelations();
    for (const player of this.players) {
      const rootId = player.openWaitingForCorrelation();
      if (rootId !== undefined && !out.includes(rootId)) {
        out.push(rootId);
      }
    }
    return out;
  }

  /** The holders of {@link openEventCorrelations}, named (diagnostics — PL-297). */
  public openEventCorrelationHolders(): Array<{id: number, holder: string}> {
    const out = this.deferredActions.openEventCorrelationHolders();
    for (const player of this.players) {
      const rootId = player.openWaitingForCorrelation();
      if (rootId !== undefined) {
        out.push({id: rootId, holder: `prompt:${player.getWaitingFor()?.type ?? '?'}@${player.color}`});
      }
    }
    return out;
  }

  public marsIsTerraformed(): boolean {
    const oxygenMaxed = this.oxygenLevel >= this.max.oxygen;
    const temperatureMaxed = this.temperature >= this.max.temperature;
    // (…or the sea is FULL: no seat has a cell an ocean could go to. The ceiling can then never be reached, and a
    // table that ends when Mars is terraformed would never end — the floor under `MarsBoard.seaKeepsItsCells`, for a
    // board that got there before the law stood or by a road the law does not judge.)
    const oceansMaxed = !this.canAddOcean() || this.players.every((player) => this.board.getAvailableSpacesForOcean(player).length === 0);
    let globalParametersMaxed = oxygenMaxed && temperatureMaxed && oceansMaxed;
    const venusMaxed = this.getVenusScaleLevel() >= this.max.venus;

    MoonExpansion.ifMoon(this, (moonData) => {
      if (this.gameOptions.requiresMoonTrackCompletion) {
        const moonMaxed =
          moonData.habitatRate === constants.MAXIMUM_HABITAT_RATE &&
          moonData.miningRate === constants.MAXIMUM_MINING_RATE &&
          moonData.logisticRate === constants.MAXIMUM_LOGISTIC_RATE;
        globalParametersMaxed = globalParametersMaxed && moonMaxed;
      }
    });

    // Solo games with Venus needs Venus maxed to end the game.
    if (this.players.length === 1 && this.gameOptions.venusNextExtension) {
      return globalParametersMaxed && venusMaxed;
    }
    // Option "requiresVenusTrackCompletion" also makes maximizing Venus a game-end requirement
    if (this.gameOptions.venusNextExtension && this.gameOptions.requiresVenusTrackCompletion) {
      return globalParametersMaxed && venusMaxed;
    }
    return globalParametersMaxed;
  }

  // Announce, exactly once, when Mars (and any required additional tracks) becomes fully
  // terraformed. Called after every global parameter increase. The announcement fires the moment
  // the final parameter is maxed, even mid-action, rather than only at game end.
  public maybeLogMarsIsTerraformed(): void {
    if (this.marsIsTerraformedAnnounced === false && this.marsIsTerraformed()) {
      this.marsIsTerraformedAnnounced = true;
      this.log('Mars is terraformed!', (b) => b.announcement());
    }
  }

  public lastSoloGeneration(): number {
    let lastGeneration = 14;
    const options = this.gameOptions;
    if (options.preludeExtension) {
      lastGeneration -= 2;
    }

    // Only add 2 more generations when using the track completion option
    // and not the solo TR option.
    //
    // isSoloModeWin backs this up.
    if (options.moonExpansion) {
      if (!options.soloTR && options.requiresMoonTrackCompletion) {
        lastGeneration += 2;
      }
    }
    // Amazonis Planitia's longer tracks: the standard solo game gets one more generation (upstream 16da0a0117).
    if (!options.soloTR && options.boardName === BoardName.AMAZONIS_PLANITIA) {
      lastGeneration += 1;
    }
    return lastGeneration;
  }

  public isSoloModeWin(): boolean {
    // Solo TR victory condition
    if (this.gameOptions.soloTR) {
      return this.players[0].terraformRating >= 63;
    }

    // Complete terraforing victory condition.
    if (!this.marsIsTerraformed()) {
      return false;
    }

    // Ares Extreme: Solo player must remove all unprotected hazards to win
    if (this.gameOptions.aresExtension && this.gameOptions.aresExtremeVariant) {
      if (this.board.getUnprotectedHazards().length > 0) {
        return false;
      }
    }

    // This last conditional doesn't make much sense to me. It's only ever really used
    // on the client at components/GameEnd.ts. Which is probably why it doesn't make
    // obvious sense why when this generation is earlier than the last generation
    // of the game means "true, is solo mode win."
    return this.generation <= this.lastSoloGeneration();
  }

  public getAwardFundingCost(): number {
    return 8 + (6 * this.fundedAwards.length);
  }

  public fundAward(player: IPlayer, award: IAward, price?: MaPrice): void {
    if (this.allAwardsFunded()) {
      throw new Error('All awards already funded');
    }
    // Root the funding in an action scope so its log becomes a journal ROOT
    // event (correlationId + role 'root-action' + category 'award') — picked up
    // by the premium journal grouping AND surfaced by the notification system as
    // a distinct award card. Without this it was a bare, ungrouped log.
    this.events.beginAction(player, {kind: 'award', name: award.name}, {category: 'award'});
    try {
      this.log('${0} funded ${1} award',
        (b) => b.player(player).award(award));

      if (this.hasBeenFunded(award)) {
        throw new Error(award.name + ' cannot is already funded.');
      }
      // What the slot WENT for is a server fact (PC01 · GO) — every seat's ladder reads it, never the rules' table.
      this.fundedAwards.push({
        award: award,
        player: player,
        ...(price !== undefined ? {paid: price.price} : {}),
        ...(price?.waivedBy !== undefined ? {waivedBy: price.waivedBy} : {}),
      });
      if (price !== undefined) {
        // The saving, inside the funding's own scope (the journal draws it under the root).
        player.recordMaPriceWaiver(price);
      }
    } finally {
      this.events.endScope();
    }
  }

  public hasBeenFunded(award: IAward): boolean {
    return this.fundedAwards.some(
      (fundedAward) => fundedAward.award.name === award.name,
    );
  }

  public allAwardsFunded(): boolean {
    // Awards are disabled for 1 player games
    if (this.players.length === 1) {
      return true;
    }

    return this.fundedAwards.length >= constants.MAX_AWARDS;
  }

  public allMilestonesClaimed(): boolean {
    // Milestones are disabled for 1 player games
    if (this.players.length === 1) {
      return true;
    }

    return this.claimedMilestones.length >= constants.MAX_MILESTONES;
  }

  private playerHasPickedCorporationCard(player: IPlayer, corporationCard: ICorporationCard | undefined): void {
    // TODO(kberg): I think we can get rid of this weird validation at a later time.
    player.pickedCorporationCard = corporationCard;
    // The clock starts with the corporation pick — the initial draft and card selection are untimed (upstream
    // 31f1669f9a). Every road through here enables it: the beginner corporation, the campaign's corp-less final.
    player.timer.enable();
    // A FINAL campaign mission has no corporation step («Штаб» plays the
    // accumulated lineage), so completion is tracked by its own persisted
    // flag — `initialSelectionDoneOf` reads either signal.
    player.initialCardSelectionDone = true;
    // MarsBot never picks a corporation (out of the POC scope) — waiting on it
    // here would deadlock the start of the game after the human's pick.
    if (this.players.every((p) => p.isMarsBot || initialSelectionDoneOf(p))) {
      for (const somePlayer of this.playersInGenerationOrder) {
        if (somePlayer.isMarsBot) {
          continue;
        }
        const campaignHuman = this.gameOptions.campaign !== undefined && somePlayer.campaignSeat !== undefined;
        if (somePlayer.pickedCorporationCard === undefined && !campaignHuman) {
          throw new Error(`pickedCorporationCard is not defined for ${somePlayer.id}`);
        }
        // A player with NO dealt corporations never CHOSE one — the beginner
        // corporation is assigned at game creation, before any start screen
        // exists (same discriminator gotoInitialResearchPhase prompts on).
        // There is nothing for them to press, so it plays immediately.
        // A campaign human is NEVER on this path: even the corp-less final
        // mission keeps the explicit deployment press («Штаб»).
        if (somePlayer.dealtCorporationCards.length === 0 && !campaignHuman && somePlayer.pickedCorporationCard !== undefined) {
          somePlayer.playCorporationCard(somePlayer.pickedCorporationCard);
        } else if (campaignHuman && campaignCorporationQueue(somePlayer).length === 0) {
          // Degenerate campaign seat with nothing to play (no lineage, no
          // pick) — cannot occur in a well-formed campaign, but must never
          // deadlock the research barrier if it does.
          this.playerIsFinishedWithResearchPhase(somePlayer);
        } else {
          // DEFERRED corporation play: the corporation is NOT played (no
          // tableau entry, no starting M€, no card payment, no effects)
          // until the player explicitly presses it on the start screen —
          // the answer to this prompt runs `playCorporationCard`, which
          // also releases the RESEARCH barrier per player, so the phase
          // sequencing is unchanged (corp play still precedes preludes).
          // Test mode uses this SAME deferred flow (so the play/pay beats
          // appear there too); the full test stock is applied around the
          // corp play + card payment inside `playCorporationCard`.
          somePlayer.setWaitingFor(this.playCorporationInput(somePlayer));
        }
      }
    }
  }

  /**
   * The explicit "play your chosen corporation" prompt (startGamePrompt kind
   * `corporationPlay`). `pickedCorporationCard` is already serialized, so the
   * chosen-but-unplayed window survives a reload (see gotoInitialResearchPhase).
   */
  private playCorporationInput(player: IPlayer): PlayerInput {
    // Campaign missions deploy in STAGES, each its own deliberate press:
    // «КОРПОРАЦИЯ» (the established lineage; mission 1: the pick is the base)
    // → «СЛИЯНИЕ» (the new pick on top, missions 2–3) → «НАСЛЕДИЕ» (the
    // carried cards). The resume resolver reconstructs the NEXT owed stage
    // from serialized state, so a reload lands exactly where the chain
    // stopped (the deferred queue itself is never serialized).
    if (this.gameOptions.campaign !== undefined && player.campaignSeat !== undefined) {
      const input = campaignSetupResumeInput(player);
      if (input === undefined) {
        throw new Error(`no campaign deployment stage left for ${player.id}`);
      }
      return input;
    }
    const picked = player.pickedCorporationCard;
    if (picked === undefined) {
      throw new Error(`pickedCorporationCard is not defined for ${player.id}`);
    }
    return new SelectCard<ICorporationCard>(
      'Play your corporation', 'Play', [picked], {min: 1, max: 1})
      .markStartGamePrompt({kind: 'corporationPlay'})
      .andThen(([corporation]) => {
        // The bought cards are paid by their OWN press right after (skipped
        // when nothing was bought) — see Player.payForBoughtCardsInput.
        player.playCorporationCard(corporation, {deferCardPayment: true});
        return undefined;
      });
  }

  private selectInitialCards(player: IPlayer): PlayerInput {
    return new SelectInitialCards(player, (corporation: ICorporationCard | undefined) => {
      this.playerHasPickedCorporationCard(player, corporation);
      return undefined;
    });
  }

  public hasPassedThisActionPhase(player: IPlayer): boolean {
    return this.passedPlayers.has(player.id);
  }

  private setNextFirstPlayer() {
    const spaceWargamesOwner = this.getCardPlayerOrUndefined(CardName.SPACE_WARGAMES);
    if (spaceWargamesOwner) {
      const spaceWargames = spaceWargamesOwner.tableau.get(CardName.SPACE_WARGAMES);
      // This was set last generation hence the -1.
      if (spaceWargames?.generationUsed === this.generation - 1) {
        this.overrideFirstPlayer(spaceWargamesOwner);
        return;
      }
    }
    this.incrementFirstPlayer();
  }

  // Public for testing.
  public incrementFirstPlayer(): void {
    let firstIndex = this.players.map(toID).indexOf(this.first.id);
    if (firstIndex === -1) {
      throw new Error('Didn\'t find player');
    }
    firstIndex = (firstIndex + 1) % this.players.length;
    const first = this.players[firstIndex];
    this.setFirstPlayer(first);
  }

  // Only used in the prelude The New Space Race and card Space Wargames.
  public overrideFirstPlayer(newFirstPlayer: IPlayer): void {
    if (newFirstPlayer.game.id !== this.id) {
      throw new Error(`player ${newFirstPlayer.id} is not part of this game`);
    }
    this.setFirstPlayer(newFirstPlayer);
  }

  public gotoInitialResearchPhase(): void {
    this.phase = Phase.RESEARCH;

    this.save();

    for (const player of this.players) {
      const campaignHuman = this.gameOptions.campaign !== undefined && !player.isMarsBot && player.campaignSeat !== undefined;
      // No dealt corporations = no start-screen pick (beginner assignment /
      // MarsBot): nothing to prompt, nothing to recover. EXCEPT a campaign
      // human — the corp-less FINAL mission still owes the selection screen
      // (preludes/projects) and the «Штаб» deployment press.
      if (player.dealtCorporationCards.length === 0 && !campaignHuman) {
        continue;
      }
      if (!initialSelectionDoneOf(player)) {
        player.setWaitingFor(this.selectInitialCards(player));
      } else if (player.playedCards.filter(isICorporationCard).length < expectedCorporationCount(player) ||
          campaignSetupExtrasOwed(player)) {
        // Reload recovery: chosen but not (fully) DEPLOYED — re-issue the owed
        // stage. For a campaign this resumes the exact stage the chain stopped
        // at (base lineage / the merge press / the carried-cards press).
        player.setWaitingFor(this.playCorporationInput(player));
      } else {
        // Reload recovery for a PARTIAL multiplayer state: this player already
        // played their corporation — they re-enter the research barrier as
        // done (the barrier completes when the pending players answer).
        this.researchedPlayers.add(player.id);
      }
    }
    // MarsBot has no setup decisions (no corporation, no starting hand) — it is
    // immediately done researching, so the human's pick alone starts the game.
    if (this.automa !== undefined) {
      this.researchedPlayers.add(marsBotOf(this).id);
    }
    if (this.players.length === 1 && this.gameOptions.coloniesExtension) {
      this.players[0].production.add(Resource.MEGACREDITS, -2);
      this.defer(new RemoveColonyFromGame(this.players[0]));
    }
  }

  public gotoResearchPhase(): void {
    // A MarsBot corporation's ROUND START box runs BEFORE the phase (C26),
    // once per generation — the guard lives in the dispatcher.
    if (this.automa !== undefined) {
      AutomaCorporations.onRoundStart(this);
    }
    this.phase = Phase.RESEARCH;
    this.researchedPlayers.clear();
    // A FRESH phase deals afresh: a deal no answer ever took (a spec that skipped the buy) is not this generation's.
    for (const player of this.players) {
      player.researchHand = [];
    }
    this.save();
    this.runResearchPhase();
  }

  /**
   * The research phase's body — fresh (`gotoResearchPhase`) or picked up from a
   * save (`deserialize`). Every human seat not yet done is DEALT first, in seat
   * order (a seat whose deal a save kept is not dealt twice), then ASKED — except
   * a seat that still owes the last sitting's confirmation: it is asked on its
   * answer (`admitToGeneration`), and the phase's barrier waits for it.
   */
  private runResearchPhase(): void {
    const humans = this.players.filter((player) => !player.isMarsBot && !this.researchedPlayers.has(player.id));
    // MarsBot does not draw-4-and-buy — it builds an action deck instead (below,
    // after the human drew: the official order).
    for (const player of humans) {
      if (player.researchHand.length === 0) {
        player.drawResearch();
      }
    }
    const ask = () => {
      for (const player of humans) {
        if (this.parliament?.holdsSittingAck(player.id) !== true) {
          player.askResearch();
        }
      }
    };
    if (this.automa !== undefined && !this.researchedPlayers.has(marsBotOf(this).id)) {
      // In the draft variant AutomaDraft already built the action deck from the
      // bot's drafted cards before entering this phase.
      if (!this.gameOptions.draftVariant) {
        AutomaResearch.buildActionDeck(this);
      }
      this.researchedPlayers.add(marsBotOf(this).id);
      // …and what the bot's step set off for a seat (its floaters → the temperature → an ocean → a seat's card) is
      // run BEFORE the seats are asked: queued under their research questions it waited for each seat's way out — and
      // held every save of the phase (`save` — work no save can keep).
      this.deferredActions.runAll(ask);
      return;
    }
    ask();
  }

  public admitToGeneration(player: IPlayer): void {
    if (player.getWaitingFor() !== undefined || this.parliament?.holdsSittingAck(player.id) === true) {
      return;
    }
    if (this.phase === Phase.SOLAR && this.parliament?.sittingAcks?.owedWorldStep === true && player.id === this.first.id) {
      this.worldGovernmentTerraforming();
    } else if (this.phase === Phase.DRAFTING) {
      (this.automa !== undefined ? newAutomaDraft(this) : newStandardDraft(this)).admit(player);
    } else if (this.phase === Phase.RESEARCH && !player.isMarsBot && !this.researchedPlayers.has(player.id)) {
      if (player.researchHand.length === 0) {
        player.drawResearch();
      }
      player.askResearch();
    }
    // Any other phase (the World Government's step a seat does not owe, the generation's turn-over) has no prompt
    // for the seat yet: the publisher that comes next asks `holdsSittingAck` itself and finds it admitted.
  }

  private gotoDraftPhase(): void {
    this.phase = Phase.DRAFTING;
    this.draftRound = 1;
    if (this.automa !== undefined) {
      // The official Automa research draft: MarsBot picks at random, instantly.
      newAutomaDraft(this).startDraft();
    } else {
      newStandardDraft(this).startDraft();
    }
  }

  public gameIsOver(): boolean {
    if (this.isSoloMode()) {
      // Solo games continue until the designated generation end even if Mars is already terraformed
      return this.generation === this.lastSoloGeneration();
    }
    return this.marsIsTerraformed();
  }

  public isDoneWithFinalProduction(): boolean {
    return this.phase === Phase.END || (this.gameIsOver() && this.phase === Phase.PRODUCTION);
  }

  private gotoProductionPhase(): void {
    this.phase = Phase.PRODUCTION;
    this.passedPlayers.clear();
    this.someoneHasRemovedOtherPlayersPlants = false;
    this.players.forEach((player) => {
      // "Your production is unaffected. MarsBot skips this phase." (rulebook p.5)
      if (player.isMarsBot) {
        return;
      }
      player.colonies.cardDiscount = 0; // Iapetus reset hook
      player.runProductionPhase();
    });
    this.postProductionPhase();
  }

  private postProductionPhase(): void {
    if (this.deferredActions.length > 0) {
      this.deferredActions.runAll(() => this.postProductionPhase());
      return;
    }
    // THE CHAIRMAN-QUEST GATE STANDS BEFORE THE SITTING (Turmoil Redux). Its
    // pending record means the quest's reward is NOT applied yet, and the
    // political phase moves the very same Agenda marker: letting the
    // generation end over an unanswered gate would pay the sitting's step on
    // top of one the player has never seen. Normally unreachable (the gate is
    // raised inside the player's own action and blocks their turn) — this is
    // the net for a defer lost to a reload.
    if (this.parliament !== undefined && ChairmanSeat.deferPendingQuestGates(this, this.parliament)) {
      this.deferredActions.runAll(() => this.postProductionPhase());
      return;
    }
    if (this.gameIsOver()) {
      // Turmoil Redux (project decision Q1): the last generation still
      // resolves its vote — the winner is enacted and its effect applied,
      // the Agenda advances — before the final greeneries. The voting area
      // is not refreshed and the lobby not refilled.
      if (this.parliament !== undefined) {
        ParliamentPhase.start(this, this.parliament, true, (final) => this.continueAfterParliamentPhase(final));
        return;
      }
      this.gotoFinalGreeneryPlacement();
      return;
    } else {
      this.players.forEach((player) => {
        player.colonies.returnTradeFleets();
      });
    }

    // solar Phase Option
    this.phase = Phase.SOLAR;

    // Maybe spawn a new hazard on Mars every 3 generations
    if (this.gameOptions.aresExtension && this.gameOptions.aresExtremeVariant && this.generation % 3 === 0) {
      const direction = Math.floor(this.rng.nextInt(2)) === 0 ? 'top' : 'bottom';
      const tileType = this.board.getOceanSpaces().length >= 3 ? TileType.EROSION_MILD : TileType.DUST_STORM_MILD;

      const space = AresHazards.randomlyPlaceHazard(this, tileType, direction);
      if (space !== undefined) {
        // The SPACE token is a «show on map» affordance — keep it detached
        // from the sentence (see LogHelper.logBoardTileAction).
        this.log('${0} appeared on the map · ${1}', (b) => b.tileType(tileType).space(space));
      } else {
        // #7734, the map is full (asked by its own name: a `catch` here hid every other error too).
        this.log('The map is full. No random hazard can be placed this generation.');
      }
    }

    // Turmoil Redux (project decision Q9): the colonies grow, then the
    // parliament resolves, then the World Government terraforms (rulebook
    // p.10 — WGT comes LAST). `gotoEndGeneration` skips the colonies then.
    if (this.parliament !== undefined) {
      this.endGenerationForColonies();
      ParliamentPhase.start(this, this.parliament, false, (final) => this.continueAfterParliamentPhase(final));
      return;
    }

    if (this.gameOptions.solarPhaseOption && ! this.marsIsTerraformed()) {
      this.gotoWorldGovernmentTerraforming();
      return;
    }
    this.gotoEndGeneration();
  }

  /** The final greenery placement (the last generation's tail, `Phase.PRODUCTION`). */
  private gotoFinalGreeneryPlacement(): void {
    this.phase = Phase.PRODUCTION;
    this.log('Final greenery placement', (b) => b.announcement());
    this.takeNextFinalGreeneryAction();
  }

  /**
   * Where the game goes once the Mars Parliament has resolved (also the
   * continuation of a phase resumed from a save): the final greeneries after
   * the last generation, otherwise the World Government and the next
   * generation.
   */
  public continueAfterParliamentPhase(final: boolean): void {
    if (this.deferredActions.length > 0) {
      this.deferredActions.runAll(() => this.continueAfterParliamentPhase(final));
      return;
    }
    if (final) {
      this.gotoFinalGreeneryPlacement();
      return;
    }
    this.phase = Phase.SOLAR;
    if (this.gameOptions.solarPhaseOption && !this.marsIsTerraformed()) {
      this.gotoWorldGovernmentTerraforming();
      return;
    }
    this.gotoEndGeneration();
  }

  private endGenerationForColonies() {
    if (this.gameOptions.coloniesExtension) {
      this.colonies.forEach((colony) => {
        colony.endGeneration(this);
      });
      // Syndicate Pirate Raids hook. Also see Colony.ts and Player.ts
      this.syndicatePirateRaider = undefined;
      // Trade embargo hook.
      this.tradeEmbargo = false;
    }
  }

  private gotoEndGeneration() {
    if (this.deferredActions.length > 0) {
      this.deferredActions.runAll(() => this.gotoEndGeneration());
      return;
    }

    // Under Turmoil Redux the colonies already grew BEFORE the parliament
    // resolved (postProductionPhase, decision Q9).
    if (this.parliament === undefined) {
      this.endGenerationForColonies();
    }
    UnderworldExpansion.endGeneration(this);

    const turmoil = this.turmoil;
    if (turmoil === undefined) {
      this.startGeneration();
      return;
    }

    // this.phase = Phase.TURMOIL;
    this.inTurmoil = true;
    // The global event resolves first (its deferred actions included); the new
    // government follows in the callback (upstream #4157).
    turmoil.endGeneration(this, () => {
      // Behold The Emperor hook
      this.beholdTheEmperor = false;
      // The new government might have added actions (a chairman's TR gain);
      // `inTurmoil` clears once they ran, never before.
      this.deferredActions.runAll(() => {
        this.inTurmoil = false;
        this.startGeneration();
      });
    });
  }

  private updatePlayerVPForTheGeneration(): void {
    this.players.forEach((player) => {
      player.victoryPointsByGeneration.push(player.getVictoryPoints().total);
    });
  }

  private updateGlobalsForTheGeneration(): void {
    if (!Array.isArray(this.globalsPerGeneration)) {
      this.globalsPerGeneration = [];
    }
    this.globalsPerGeneration.push({});
    const entry = this.globalsPerGeneration[this.globalsPerGeneration.length - 1];
    entry[GlobalParameter.TEMPERATURE] = this.temperature;
    entry[GlobalParameter.OXYGEN] = this.oxygenLevel;
    entry[GlobalParameter.OCEANS] = this.board.getOceanSpaces().length;
    if (this.gameOptions.venusNextExtension) {
      entry[GlobalParameter.VENUS] = this.venusScaleLevel;
    }
    MoonExpansion.ifMoon(this, (moonData) => {
      entry[GlobalParameter.MOON_HABITAT_RATE] = moonData.habitatRate;
      entry[GlobalParameter.MOON_MINING_RATE] = moonData.miningRate;
      entry[GlobalParameter.MOON_LOGISTIC_RATE] = moonData.logisticRate;
    });
  }

  /** MarsBot's clock (the official solo deadline): is `generation` one the game may not enter? */
  private automaClockRunsOutAt(generation: number): boolean {
    return this.automa !== undefined && this.gameOptions.automa?.mode !== 'multiplayer' &&
      generation >= getAutomaMaxGeneration(this.gameOptions.preludeExtension, botPaceOffset(this.gameOptions.boardName));
  }

  /**
   * NOTHING IS ASKED AFTER THE END. Does the game end the moment this generation turns over — with no final
   * greeneries, by MarsBot's clock? Whatever a seat still owes this generation is then a BARRIER of it (the sitting's
   * confirmation — `SittingAcks`), never a prompt left standing in a finished game.
   */
  public endsBehindThisGeneration(): boolean {
    return this.automaClockRunsOutAt(this.generation + 1);
  }

  private startGeneration() {
    this.phase = Phase.INTERGENERATION;
    this.updatePlayerVPForTheGeneration();
    this.updateGlobalsForTheGeneration();

    this.generation++;

    // "If the game enters round 20 (18 with Prelude), you instantly lose!"
    // (Automa rulebook p.10 / Adding Expansions p.1). Checked AFTER the
    // terraforming end (postProductionPhase) had its chance — reaching here
    // means Mars is not terraformed and the next generation would begin.
    // The solo instant-loss deadline is an OFFICIAL-SOLO rule only — in the
    // multiplayer house-rule mode the game ends by ordinary terraforming
    // (docs/AUTOMA_PROMO_MULTIPLAYER_FRAME.md §12 Q3).
    // …and a map with longer parameters runs that clock later (Amazonis Planitia — `botPaceOffset`).
    if (this.automa !== undefined && this.automaClockRunsOutAt(this.generation)) {
      this.automa.instantWin = true;
      this.log('${0} instantly wins — the game entered generation ${1}',
        (b) => b.player(marsBotOf(this)).number(this.generation));
      this.gotoEndGame();
      return;
    }

    this.log('Generation ${0}', (b) => b.forNewGeneration().number(this.generation));
    this.setNextFirstPlayer();

    // Modular Floodgates blockades expire at the START of the new generation
    // (the printed rule). HERE and not in `runProductionPhase`, which MarsBot
    // deliberately skips — a blockade against the bot must fall on the same
    // boundary a human's does. Exactly once: the record is removed.
    if (this.gameOptions.deltaProjectExpansion) {
      DeltaProjectExpansion.expireBlockades(this);
    }

    this.players.forEach((player) => {
      player.hasIncreasedTerraformRatingThisGeneration = false;
      if (player.tableau.has(CardName.PRESERVATION_PROGRAM)) {
        player.preservationProgram = true;
      }
      player.trThisGeneration = 0;
    });

    if (this.gameOptions.draftVariant) {
      this.gotoDraftPhase();
    } else {
      this.gotoResearchPhase();
    }
  }

  private gotoWorldGovernmentTerraforming() {
    this.worldGovernmentTerraforming();
  }

  /**
   * Run one World Government Terraforming resolution inside its own action
   * scope. WITHOUT it every WGT consequence was recorded scope-less: a viewer
   * GAIN (the Ares owner benefit of a WGT ocean, a passive payout like Arctic
   * Algae) was DROPPED by the recorder outright (no source, no context, not a
   * cross-player attack), its log line stayed an ungrouped orphan, and the
   * notification pipeline could never deliver it — the player silently earned
   * money nobody told them about. The WGT header line is logged FIRST so the
   * root actor is always the ACTING player (an adjacency payout line leading
   * the group would attribute the whole card to its recipient and
   * self-suppress it on their own screen).
   */
  private wgtAct(player: IPlayer, logHeader: () => void, act: () => void): undefined {
    this.events.beginAction(player, {kind: 'system'}, {category: 'solar-phase'});
    try {
      logHeader();
      act();
    } finally {
      this.events.endScope();
    }
    return undefined;
  }

  /**
   * THE WORLD GOVERNMENT'S QUESTION — one builder for every host (P67 · ledger GK): the generation's own step
   * (`asker` `solar-phase`, the default), a card's action (`card` — World Government Advisor; its read-only preview
   * builds its branches from THIS function), a colony's bonus (`colony`). The marker says who asks — the console routes
   * by it, never by the title; a card's question is addressed to its card (`choiceContext`), so the action's
   * pre-collected answer lands on it. Every option names its parameter (`annotate` — Venus too). The ocean names its
   * source and is committed: the government is already acting. Building it mutates nothing (the options' effects
   * live in `andThen`).
   */
  public worldGovernmentTerraformingInput(player: IPlayer, asker: WorldGovernmentPromptMeta = {source: 'solar-phase'}): OrOptions {
    const orOptions = new OrOptions()
      .setTitle('Select action for World Government Terraforming')
      .setButtonLabel('Confirm')
      .markWorldGovernmentPrompt(asker);
    if (asker.source === 'card') {
      orOptions.markChoiceContext(namedCardEffect(asker.card, false, undefined, 'effect-choice'));
    }
    const oceanSource: ChoiceContextSource = asker.source === 'card' ? {kind: 'card', card: asker.card} :
      asker.source === 'colony' ? {kind: 'colony', name: asker.colony} : {kind: 'system', name: WORLD_GOVERNMENT_SOURCE_NAME};
    if (this.getTemperature() < this.max.temperature) {
      orOptions.options.push(
        new SelectOption('Increase temperature', 'Increase')
          .annotate(GlobalParameter.TEMPERATURE)
          .andThen(() => this.wgtAct(player,
            () => this.log('${0} acted as World Government and raised ${1}', (b) => b.player(player).globalParameter(GlobalParameter.TEMPERATURE)),
            () => this.increaseTemperature(player, 1))),
      );
    }
    if (this.getOxygenLevel() < this.max.oxygen) {
      orOptions.options.push(
        new SelectOption('Increase oxygen', 'Increase')
          .annotate(GlobalParameter.OXYGEN)
          .andThen(() => this.wgtAct(player,
            () => this.log('${0} acted as World Government and raised ${1}', (b) => b.player(player).globalParameter(GlobalParameter.OXYGEN)),
            () => this.increaseOxygenLevel(player, 1))),
      );
    }
    if (this.canAddOcean()) {
      orOptions.options.push(
        createMarsSelectSpace(player, 'Add an ocean', this.board.getAvailableSpacesForOcean(player), {
          placementType: 'ocean',
          placementContext: committedPlacement(WORLD_GOVERNMENT_ACTING_REASON, oceanSource),
        })
          .annotate(GlobalParameter.OCEANS)
          .andThen((space) => this.wgtAct(player,
            () => this.log('${0} acted as World Government and placed ${1}', (b) => b.player(player).globalParameter(GlobalParameter.OCEANS)),
            () => this.addOcean(player, space))),
      );
    }
    if (this.getVenusScaleLevel() < this.max.venus && this.gameOptions.venusNextExtension) {
      orOptions.options.push(
        new SelectOption('Increase Venus scale', 'Increase').annotate(GlobalParameter.VENUS).andThen(() => this.wgtAct(player,
          () => this.log('${0} acted as World Government and raised ${1}', (b) => b.player(player).globalParameter(GlobalParameter.VENUS)),
          () => this.increaseVenusScaleLevel(player, 1))),
      );
    }

    if (this.gameOptions.aresExtension && this.gameOptions.aresExtremeVariant && this.isSoloMode()) {
      const unprotectedHazardSpaces = this.board.getUnprotectedHazards();

      if (unprotectedHazardSpaces.length > 0) {
        orOptions.options.push(
          createMarsSelectSpace(
            player,
            'Remove an unprotected hazard',
            unprotectedHazardSpaces,
            {
              customReasoner: (space) => {
                // Operates on EXISTING hazard tiles. Generic 'occupied'
                // would be misleading. Three illegal-cell categories:
                //   - no hazard tile at all → 'has-hazard' reads inverse,
                //     so fall through to generic 'unavailable' (best fit).
                //   - has protected hazard → 'protected-hazard'.
                //   - has non-hazard tile → 'occupied' from generic.
                if (AresHandler.hasHazardTile(space) && space.tile?.protectedHazard === true) {
                  return 'protected-hazard';
                }
                return undefined;
              },
            }).andThen((space) => {
            space.tile = undefined;
            this.log('${0} acted as World Government and removed a hazard tile', (b) => b.player(player));
            return undefined;
          }),
        );
      }
    }

    MoonExpansion.ifMoon(this, (moonData) => {
      if (moonData.habitatRate < constants.MAXIMUM_HABITAT_RATE) {
        orOptions.options.push(
          new SelectOption('Increase the Moon habitat rate', 'Increase').andThen(() => {
            MoonExpansion.raiseHabitatRate(player, 1);
            return undefined;
          }),
        );
      }

      if (moonData.miningRate < constants.MAXIMUM_MINING_RATE) {
        orOptions.options.push(
          new SelectOption('Increase the Moon mining rate', 'Increase').andThen(() => {
            MoonExpansion.raiseMiningRate(player, 1);
            return undefined;
          }),
        );
      }

      if (moonData.logisticRate < constants.MAXIMUM_LOGISTIC_RATE) {
        orOptions.options.push(
          new SelectOption('Increase the Moon logistic rate', 'Increase').andThen(() => {
            MoonExpansion.raiseLogisticRate(player, 1);
            return undefined;
          }),
        );
      }
    });

    return orOptions;
  }

  public worldGovernmentTerraforming(): void {
    const player = this.first;
    const acks = this.parliament?.sittingAcks;
    if (acks !== undefined && acks.pending.includes(player.id)) {
      // THE SOFT GATES: the first player still reads the sitting — the step is OWED (a record, so a reload keeps
      // it) and asked on that seat's confirmation; the generation waits for it, as it always waited for this step.
      acks.owedWorldStep = true;
      this.save();
      return;
    }
    const input = this.worldGovernmentTerraformingInput(player);
    player.setWaitingFor(input, () => {
      const parliament = this.parliament;
      if (parliament?.sittingAcks?.owedWorldStep === true) {
        delete parliament.sittingAcks.owedWorldStep;
        SittingAcks.settle(parliament);
      }
      this.gotoEndGeneration();
    });
  }

  public temporarySolarPhase(player: IPlayer, cb: () => void, asker?: WorldGovernmentActAsker): void {
    // This temporarily changes the game phase to Solar so the current player does not
    // benefit from the global parameter change.
    const savedPhase = this.phase;
    this.phase = Phase.SOLAR;
    // THE FACT beside the engine's flag (P67 · GL): the generation is still in `savedPhase` — the client's presenters
    // of the generation read this, never the borrowed SOLAR. Stands until the restore below.
    const act = asker === undefined ? undefined : {player, asker};
    if (act !== undefined) {
      this.worldGovernmentAct = act;
    }
    cb();

    this.defer(new SimpleDeferredAction(player, () => {
      this.phase = savedPhase;
      if (act !== undefined && this.worldGovernmentAct === act) {
        this.worldGovernmentAct = undefined;
      }
      return undefined;
    }), Priority.BACK_OF_THE_LINE);
  }

  private allPlayersHavePassed(): boolean {
    for (const player of this.players) {
      if (!this.hasPassedThisActionPhase(player)) {
        return false;
      }
    }
    return true;
  }

  public playerHasPassed(player: IPlayer): void {
    this.passedPlayers.add(player.id);
  }

  public hasResearched(player: IPlayer): boolean {
    return this.researchedPlayers.has(player.id);
  }

  public playerIsFinishedWithResearchPhase(player: IPlayer): void {
    this.researchDraining.add(player.id);
    this.deferredActions.runAllFor(player, () => {
      this.researchedPlayers.add(player.id);
      this.drainResearchedSeats(() => {
        this.researchDraining.delete(player.id);
        if (this.researchDraining.size > 0 || this.researchedPlayers.size !== this.players.length) {
          return;
        }
        this.researchedPlayers.clear();
        this.phase = Phase.ACTION;
        // THE ACTION PHASE OPENS, and no seat's action runs until the first seat's `takeAction` begins one: the box
        // below is MarsBot's act, and what it sets off drains at that seat's turn START, before it is asked anything
        // (`actionTaker` — a seat's Immigrant City woken by Spire's city is no action the seat takes).
        this.actionBegins(undefined);
        this.passedPlayers.clear();
        this.potentiallyChangeFirstPlayer();
        // The ONE research → action gate: MarsBot's corporation is selected
        // here in generation 1 (after every human corporation is played —
        // RB-B Setup 1), and its Before-Action-Phase box runs here every
        // generation including the first (RB-B "Each Generation Effects").
        if (this.automa !== undefined) {
          AutomaCorporations.onActionPhaseStart(this);
        }
        this.startActionsForPlayer(this.first);
      });
    });
  }

  /**
   * A SEAT THAT IS DONE STILL GETS WHAT IT IS OWED. The research phase drains the queue PER SEAT (`runAllFor` above —
   * the seats answer side by side), so a reaction raised for a seat by ANOTHER seat's answer waits for that seat's
   * own way out. A seat that already left has none: its reaction stood queued until the action phase began — late
   * for everything that read the seat meanwhile, and LOST by a reload (the queue is never serialized). The engine
   * fuzz, FREEZE ZERO stage 5 — seed 50072: Pharmacy Union had played and paid; another seat's Recyclon (a microbe
   * tag) owed it a disease and 4 M€.
   *
   * So each way out also runs what stands queued for the human seats that are already done — and the phase turns
   * only when no way out is still running (`researchDraining`): a reaction that ASKS its seat is answered before the
   * first action, never under it. MarsBot's own queue keeps its place (after its Before-Action-Phase box).
   */
  private drainResearchedSeats(cb: () => void): void {
    const owed = this.players.find((seat) =>
      !seat.isMarsBot && this.researchedPlayers.has(seat.id) && this.deferredActions.queuedFor(seat).length > 0);
    if (owed === undefined) {
      cb();
      return;
    }
    this.deferredActions.runAllFor(owed, () => this.drainResearchedSeats(cb));
  }

  public getPlayerBefore(player: IPlayer): IPlayer {
    const playerIndex = this.players.indexOf(player);
    if (playerIndex === -1) {
      throw new Error(`Player ${player.id} not in game ${this.id}`);
    }

    // Go to the end of the array if stand at the start
    return this.players[(playerIndex === 0) ? this.players.length - 1 : playerIndex - 1];
  }

  public getPlayerAfter(player: IPlayer): IPlayer {
    const playerIndex = this.players.indexOf(player);

    if (playerIndex === -1) {
      throw new Error(`Player ${player.id} not in game ${this.id}`);
    }

    // Go to the beginning of the array if we reached the end
    return this.players[(playerIndex + 1 >= this.players.length) ? 0 : playerIndex + 1];
  }

  public playerIsFinishedTakingActions(): void {
    if (this.deferredActions.length > 0) {
      this.deferredActions.runAll(() => this.playerIsFinishedTakingActions());
      return;
    }

    // A TURN HANDS OVER, its whole tail drained above: no seat's action runs until the next seat's `takeAction` begins
    // one — MarsBot's turn, the phases between two action phases (`actionTaker`).
    this.actionBegins(undefined);
    this.inputsThisRound = 0;

    // This next section can be done more simply.
    if (this.allPlayersHavePassed()) {
      this.gotoProductionPhase();
      return;
    }

    const nextPlayer = this.getPlayerAfter(this.activePlayer);
    if (!this.hasPassedThisActionPhase(nextPlayer)) {
      this.startActionsForPlayer(nextPlayer);
    } else {
      // Recursively find the next player
      this.activePlayer = nextPlayer;
      this.playerIsFinishedTakingActions();
    }
  }

  private async gotoEndGame(): Promise<void> {
    // NOTE: the upstream end-of-game "This game id was <id>" / "This game was a
    // clone from game <id>" log lines were intentionally removed — that's debug
    // identity info (the id is already in the URL) with no place in the premium
    // journal.

    const scores: Array<Score> = [];
    this.players.forEach((player) => {
      const corporation = player.playedCards.filter(isICorporationCard).map(toName).join('|');
      const vpb = player.getVictoryPoints();
      scores.push({corporation: corporation, playerScore: vpb.total});
    });

    // A GAME IS OVER WHATEVER BECOMES OF ITS STATISTICS. Written first (a file of the desktop's, a row of a database),
    // they decided it: a write that failed — a full disk, a file an antivirus holds — threw out of here, and the game
    // was never over: nobody asked, no final scoring, the table dead for ever. What can't be written is said.
    // (PostgreSQL reports its failure in a callback of its own: there it never threw here, and is not said here.)
    this.phase = Phase.END;
    try {
      Database.getInstance().saveGameResults(this.id, this.players.length, this.generation, this.gameOptions, scores);
    } catch (err) {
      console.error('Saving the results of a finished game failed for', this.id, err);
      reportServerError('saving the results of a finished game', err);
    }
    const gameLoader = GameLoader.getInstance();
    await gameLoader.saveGame(this);
    gameLoader.completeGame(this);

    // Campaign mission commit: standings/titles/bonuses snapshot into the
    // campaign document (idempotent — a re-entry returns the stored result).
    // Lazily required: CampaignManager → Game.newInstance would cycle at
    // module load. A failure here self-heals via the lazy reconciliation in
    // CampaignManager (an END-phase mission with an uncommitted slot commits
    // on the next campaign read).
    if (this.gameOptions.campaign !== undefined) {
      try {
        const {CampaignManager} = require('./campaign/CampaignManager');
        await CampaignManager.getInstance().commitMissionResult(this);
      } catch (err) {
        console.error('Campaign mission commit failed for', this.id, err);
      }
    }
  }

  // Part of final greenery placement.
  public canPlaceGreenery(player: IPlayer): boolean {
    // Under a law that REPLACES the greenery (RX35, standing through the final placement — decision Р2) the plants
    // buy data, so no cell is needed: the price alone gates.
    return !this.donePlayers.has(player.id) &&
            player.plants >= player.plantsNeededForGreenery &&
            (ParliamentHandler.divertsTerraforming(player) || this.board.getAvailableSpacesForGreenery(player).length > 0);
  }

  // Called when a player cannot or chose not to place any more greeneries.
  public playerIsDoneWithGame(player: IPlayer): void {
    this.donePlayers.add(player.id);
    // Go back in to find someone else to play final greeneries.
    this.takeNextFinalGreeneryAction();
  }

  /**
   * Find the next player who might be able to place a final greenery and ask them.
   *
   * If nobody can add a greenery, end the game.
   */
  public /* for testing */ takeNextFinalGreeneryAction(): void {
    this.finalGreeneryStarted = true;
    for (const player of this.playersInGenerationOrder) {
      if (this.donePlayers.has(player.id)) {
        continue;
      }

      // MarsBot's final greeneries come from its tracks, not plants — placed in
      // its turn-order slot, all at once, with no prompt (rulebook p.10).
      if (player.isMarsBot) {
        AutomaGameEnd.placeFinalGreeneries(this);
        this.donePlayers.add(player.id);
        // WHAT ITS TILES SET OFF IS PLAYED OUT BEFORE THE LOOP GOES ON. A human's final greenery drains the queue
        // (`Player.takeActionForFinalGreenery`); the bot's used to go straight on — to the end of the game — with
        // whatever its placements deferred still queued: the neighbour's Philares never asked which resources to
        // take, a placement bonus counted and never paid (the engine fuzz, FREEZE ZERO stage 5 — seeds 10659 · 1007).
        // The loop is re-entered when the queue has run out (a question it asks is answered first); the bot is done.
        if (this.deferredActions.length > 0) {
          this.deferredActions.runAll(() => this.takeNextFinalGreeneryAction());
          return;
        }
        continue;
      }

      // You many not place greeneries in solo mode unless you have already won the game
      // (e.g. completed global parameters, reached TR63.)
      if (this.isSoloMode() && !this.isSoloModeWin()) {
        this.log('Final greenery phase is skipped since you did not complete the win condition.', (b) => b.announcement());
        continue;
      }

      if (this.canPlaceGreenery(player)) {
        this.activePlayer = player;
        this.save();
        player.takeActionForFinalGreenery();
        return;
      } else if (player.getWaitingFor() !== undefined) {
        return;
      } else {
        this.donePlayers.add(player.id);
      }
    }
    this.updatePlayerVPForTheGeneration();
    this.updateGlobalsForTheGeneration();
    this.gotoEndGame();
  }

  private startActionsForPlayer(player: IPlayer) {
    // A TURN BEGINS: every seat's pre-collected answers are over, parked or still in flight (`turnBegins`, #269) —
    // before anything of the turn runs.
    turnBegins(this.players);
    this.activePlayer = player;
    if (player.isMarsBot) {
      // Preludes are setup, not turns: MarsBot has none (its compensation is
      // the extra action-deck cards), so when the human's prelude plays hand
      // the turn over in the PRELUDES phase, the bot passes it straight back
      // WITHOUT flipping — its first real flip answers the human's first
      // ACTION-phase turn, never the setup.
      if (this.phase === Phase.PRELUDES) {
        this.playerIsFinishedTakingActions();
        return;
      }
      // MarsBot never waits for input — its whole turn resolves server-side.
      // Server-authoritative pacing: when enabled (production), this marks the
      // turn pending, broadcasts the "bot is active" state, and schedules a
      // bounded, non-blocking deferred resolve; when disabled (tests) it
      // resolves synchronously exactly as before. Either way the game loop is
      // driven only by the server. See BotTurnScheduler.
      //
      // IT BEGINS ON A DRAINED QUEUE, as a player's turn does (`Player.takeAction` runs what is queued before it asks).
      // What its Before-Action-Phase box set off stood under the PENDING turn when the bot opened the generation —
      // Spire's city, and the seat's Tharsis Republic was paid only after the bot had played — and no save holds such
      // a queue: the pending turn was never saved, and a restart went back to before the research was bought (the
      // engine fuzz, FREEZE ZERO stage 5 — seed 970176). What asks a seat is answered first.
      this.deferredActions.runAll(() => BotTurnScheduler.getInstance().onBotTurnDue(this));
      return;
    }
    player.actionsTakenThisGame++;
    player.actionsTakenThisRound = 0;

    player.takeAction();
  }

  /**
   * Reload recovery for a game deserialized while MarsBot is the ACTION-phase
   * active player. `IPlayer.takeAction()` is the human input flow and must never
   * run for the bot, so the deserializer routes here:
   *
   *  - a still-PENDING turn (BotTurnScheduler had made the bot active, but the
   *    bounded resolve timer died with the restart that dropped this game from
   *    memory) is resolved NOW — from scratch, so any forced human sub-prompt
   *    the turn raises is re-created correctly (nothing is lost) — instead of
   *    the game staying stuck on an unresolved bot turn;
   *  - a turn that had already resolved but was blocked on a deferred HUMAN
   *    sub-prompt its card raised (e.g. «сбросьте карту» from a colony trade) is
   *    ADVANCED past. Deferred actions are NOT serialized (`deferredActions: []`)
   *    so that prompt is lost on reload; re-resolving would double-play the
   *    already-played card, so the safe recovery is to move the game on rather
   *    than freeze. The lone cost is that one deferred prompt is skipped.
   */
  /**
   * THE LOADER'S ROAD FOR THE ACTION PHASE, without the reload (`liveness/TableLiveness.ts`): exactly what
   * `deserialize` does for this state — a bot whose turn is no longer pending is moved past, a human is asked their
   * action again. For a table found with nobody asked; never part of the ordinary turn order.
   */
  public resumeActionPhase(): void {
    if (this.activePlayer.isMarsBot) {
      this.resolveBotTurnOnLoad();
    } else {
      this.activePlayer.takeAction(/* saveBeforeTakingAction */ false);
    }
  }

  private resolveBotTurnOnLoad(): void {
    const automa = this.automa;
    if (automa === undefined) {
      return;
    }
    if (automa.pendingTurn) {
      automa.pendingTurn = false;
      AutomaController.takeTurn(this);
    } else {
      this.playerIsFinishedTakingActions();
    }
  }

  // Record who took a global-parameter scale bonus the first time its threshold
  // is crossed. The colour is the player's, or 'neutral' when it's passed during
  // World Government terraforming (SOLAR phase) and reaches no one. Logs the
  // claim INSIDE the actor's live action scope, so it rides the same
  // correlation as the action that crossed the threshold (the journal group /
  // the bot-turn script) — the claim is a beat of that action's story, never a
  // detached announcement. The parameter is a RESOURCE token (icon chip), not
  // an untranslatable raw string.
  private claimScaleBonus(player: IPlayer, scale: 'venus' | 'oxygen' | 'temperature', step: number, neutral = false): void {
    const key = `${scale}-${step}`;
    if (this.scaleBonusClaims.has(key)) {
      return;
    }
    const parameter = scale === 'venus' ? GlobalParameter.VENUS :
      scale === 'oxygen' ? GlobalParameter.OXYGEN : GlobalParameter.TEMPERATURE;
    // NEUTRAL: nobody terraformed this threshold — the World Government's own
    // phase, or a move asked for in its mode (`ParameterMoveOptions.unrewarded`:
    // an enacted resolution that terraforms for no one).
    const government = neutral || this.phase === Phase.SOLAR;
    this.scaleBonusClaims.set(key, government ? 'neutral' : player.color);
    if (government) {
      this.log('The ${0} scale bonus was passed by World Government terraforming', (b) => b.globalParameter(parameter));
    } else {
      this.log('${0} claimed the ${1} scale bonus', (b) => b.player(player).globalParameter(parameter));
    }
  }

  /**
   * The thresholds of this MAP's `type` track a raise from `from` to `to` crosses (upstream b745cb9a00 —
   * `GlobalParameterTracks.ts`): the standard maps share the classic layout, Amazonis Planitia's longer tracks print
   * a richer set. The fork keeps its own grant code per bonus (MarsBot's substitutions, the rating attribution, the
   * scale-bonus claims) and reads only WHICH bonuses the map prints and where.
   */
  private crossedTrackBonuses(type: keyof GlobalParameterTracks, from: number, to: number): ReadonlyArray<GlobalParameterThreshold> {
    return this.globalParameterTracks[type].filter(({value}) => from < value && to >= value);
  }

  /** Every printed threshold of this map's `type` track — the claim registry's steps. */
  private trackBonusSteps(type: keyof GlobalParameterTracks): Array<number> {
    return this.globalParameterTracks[type].map(({value}) => value);
  }

  // Record claims for every scale-bonus threshold an increase just crossed.
  private claimCrossedScaleBonuses(player: IPlayer, scale: 'venus' | 'oxygen' | 'temperature', from: number, to: number, steps: ReadonlyArray<number>, neutral = false): void {
    for (const step of steps) {
      if (from < step && to >= step) {
        this.claimScaleBonus(player, scale, step, neutral);
      }
    }
  }

  public increaseOxygenLevel(player: IPlayer, increments: -2 | -1 | 1 | 2, options?: ParameterMoveOptions): void {
    // Turmoil Redux (RX35): a law may REPLACE the step the seat would gain — asked BEFORE the ceiling («even if the
    // parameter is maxed»), for a raise somebody is credited for (a lowering and an unrewarded move are nobody's gain).
    if (increments > 0 && options?.unrewarded !== true &&
        ParliamentHandler.divertTerraforming(player, {kind: 'parameter', parameter: GlobalParameter.OXYGEN, steps: increments})) {
      return undefined;
    }
    if (this.oxygenLevel >= this.max.oxygen) {
      return undefined;
    }
    const government = this.phase === Phase.SOLAR;
    // The mover is credited unless the World Government's phase is running or
    // the caller asked for that mode explicitly (`ParameterMoveOptions`).
    const rewarded = !government && options?.unrewarded !== true;

    // PoliticalAgendas Reds P3 && Magnetic Field Stimulation Delays hook
    if (increments < 0) {
      const before = this.oxygenLevel;
      this.oxygenLevel = Math.max(constants.MIN_OXYGEN_LEVEL, this.oxygenLevel + increments);
      // A LOWERING IS A PARAMETER CHANGE LIKE ANY OTHER — recorded with its
      // sign (`steps < 0`) so the stream, the aggregates and the endgame facts
      // see the planet going backwards instead of nothing at all. Attributed
      // to the player only when a player is behind it: a world move of an
      // enacted resolution is the LAW's, and the scope carries the law.
      const lowered = this.oxygenLevel - before;
      if (lowered < 0) {
        this.events.recordGlobalParameterChange(rewarded ? player : undefined, GlobalParameter.OXYGEN, lowered);
      }
      return undefined;
    }

    // Literal typing makes |increments| a const
    const steps = Math.min(increments, this.max.oxygen - this.oxygenLevel);

    const oxygenBonuses = this.crossedTrackBonuses('oxygen', this.oxygenLevel, this.oxygenLevel + steps);
    if (rewarded) {
      // Amazonis Planitia's 7 % card (upstream b745cb9a00). MarsBot has no hand — skipped, as the Venus 8 % card is.
      if (oxygenBonuses.some(({bonus}) => bonus === 'drawcard') && !player.isMarsBot) {
        player.drawCard(1, {source: {type: 'globalParameter', parameter: GlobalParameter.OXYGEN}});
      }
      TurmoilHandler.onGlobalParameterIncrease(player, GlobalParameter.OXYGEN, steps);
      player.onGlobalParameterIncrease(GlobalParameter.OXYGEN, steps);
      player.increaseTerraformRating(steps, {global: true});
    }
    // The World Government's phase keeps its historical silence; an
    // explicitly UNREWARDED move still happened, and says so with no author.
    if (!government) {
      this.events.recordGlobalParameterChange(rewarded ? player : undefined, GlobalParameter.OXYGEN, steps);
    }
    // «Each time the scale is terraformed» — outside the reward gate (see the Venus scale).
    this.globalParameterRaised(GlobalParameter.OXYGEN, steps, rewarded ? player : undefined,
      {before: this.oxygenLevel, after: this.oxygenLevel + steps});
    // The temperature step printed on the oxygen track (8 %; 11 % on Amazonis Planitia).
    if (oxygenBonuses.some(({bonus}) => bonus === 'temperature')) {
      if (player.isMarsBot && this.temperature >= this.max.temperature) {
        // "If MarsBot increases the temperature or oxygen to a bonus step that
        // gives another terraforming action, it resolves that other terraforming
        // action immediately (taking a Failed Action if it cannot resolve it)."
        automaFailedAction(this, 'temperature-maxed');
      } else {
        // The 8 % step inherits the move's own mode: a raise nobody is
        // credited for does not hand out a temperature rating either.
        this.increaseTemperature(player, 1, options);
      }
    }

    this.claimCrossedScaleBonuses(player, 'oxygen', this.oxygenLevel, this.oxygenLevel + steps, this.trackBonusSteps('oxygen'), !rewarded);

    this.oxygenLevel += steps;
    this.maybeLogMarsIsTerraformed();

    AresHandler.ifAres(this, (aresData) => {
      AresHandler.onOxygenChange(this, aresData, player);
    });
  }

  public getOxygenLevel(): number {
    return this.oxygenLevel;
  }

  /**
   * WHO RAISED VENUS — the card whose step earns the alternative board's bonus (P89 · ledger EL): the copied card
   * while a copied action runs (Viron, R&D Funding — the composer collected the answer from THAT card's preview), else
   * the card / corporation / standard project of the event scope. The bonus prompt's pre-select address source.
   */
  private venusBonusSource(): ChoiceContextSource | undefined {
    const copied = this.events.currentCopiedCard();
    if (copied !== undefined) {
      return {kind: 'card', card: copied};
    }
    const source = this.events.currentSource();
    switch (source?.kind) {
    case 'card':
    case 'corporation':
    case 'standardProject':
      return {kind: source.kind, card: source.card};
    default:
      return undefined;
    }
  }

  public increaseVenusScaleLevel(player: IPlayer, increments: -1 | 1 | 2 | 3, options?: ParameterMoveOptions): number {
    if (this.venusScaleLevel >= this.max.venus) {
      return 0;
    }
    const government = this.phase === Phase.SOLAR;
    const rewarded = !government && options?.unrewarded !== true;

    // PoliticalAgendas Reds P3 hook
    if (increments === -1) {
      const before = this.venusScaleLevel;
      // Above 30 % (Amazonis Planitia) a step is 1 %, below it 2 % — `venusScale.ts` (upstream 91a4605bd2).
      this.venusScaleLevel = venusLevelAfterSteps(this.venusScaleLevel, increments);
      // The lowering, with its sign — see `increaseOxygenLevel`.
      const lowered = venusStepsBetween(before, this.venusScaleLevel);
      if (lowered < 0) {
        this.events.recordGlobalParameterChange(rewarded ? player : undefined, GlobalParameter.VENUS, lowered);
      }
      return -1;
    }

    // Literal typing makes |increments| a const
    const steps = Math.min(increments, venusStepsBetween(this.venusScaleLevel, this.max.venus));
    const venusAfter = venusLevelAfterSteps(this.venusScaleLevel, steps);
    const venusBonuses = this.crossedTrackBonuses('venus', this.venusScaleLevel, venusAfter);

    if (rewarded) {
      if (venusBonuses.some(({bonus}) => bonus === 'drawcard')) {
        // MarsBot has no hand — the official Automa material never grants the bot
        // the Venus 8% card-draw bonus (OQ-7 in docs/AUTOMA_DATA_AUDIT.md), so it is
        // skipped for it. The 16% TR bonus below applies normally ("per the
        // normal rules", Adding Expansions p.2).
        if (!player.isMarsBot) {
          // Tag the reveal with the Venus scale so the console lifts the
          // card-bonus cover off the 8% marker (mirrors the tile-bonus lift).
          // Explicit source beats the active card scope: the 8% reward is a
          // SCALE bonus, not the triggering card's own draw.
          player.drawCard(1, {source: {type: 'globalParameter', parameter: GlobalParameter.VENUS}});
        }
      }
      // Amazonis Planitia's 16 % colony (upstream b745cb9a00). MarsBot builds its colonies by its own rules — skipped.
      if (venusBonuses.some(({bonus}) => bonus === 'colony') && !player.isMarsBot) {
        this.defer(new BuildColony(player));
      }
      // The rating step printed on the track (16 %; 22 % on Amazonis Planitia).
      if (venusBonuses.some(({bonus}) => bonus === 'tr')) {
        // The Venus 8% threshold TR bonus is a one-time effect, NOT a parameter
        // step — attribute it to "Cards & effects" (so it never leaks into the
        // clean base rating), not `{global: true}`.
        player.increaseTerraformRating(1, {trAttribution: {sourceType: 'venusTrackBonus', sourceName: 'Venus track bonus'}});
      }
      if (this.gameOptions.altVenusBoard) {
        // The ONE arithmetic of the bonus (`common/venus/altVenusBonus.ts`) — the previews name it from the same function.
        const bonus = altVenusBonusFor(this.venusScaleLevel, steps, this.max.venus);
        const standardResourcesGranted = bonus?.standard ?? 0;
        const grantWildResource = bonus?.wild === true;
        if (bonus !== undefined) {
          if (player.isMarsBot) {
            // MarsBot never answers prompts, so the alt-track bonus resolves
            // immediately as fixed gains (house rule, mirroring the -24/-20
            // heat-production conversion in increaseTemperature): 1 M€ per
            // crossed bonus space, and the 30% wild resource becomes 1 floater
            // in the bot's storage area.
            if (standardResourcesGranted > 0) {
              player.stock.add(Resource.MEGACREDITS, standardResourcesGranted, {log: true});
            }
            if (grantWildResource && this.automa !== undefined) {
              this.automa.floaters += 1;
              this.log('${0} gained ${1} ${2}', (b) => b.player(player).number(1).cardResource(CardResource.FLOATER));
            }
          } else {
            this.defer(new GrantVenusAltTrackBonusDeferred(player, standardResourcesGranted, grantWildResource, {from: bonus.from, to: bonus.to},
              this.venusBonusSource()));
          }
        }
      }
      for (const card of player.playedCards) {
        if (card.onGlobalParameterIncrease === undefined) {
          continue;
        }
        this.events.withEffect(player, card, 'global-parameter', () => card.onGlobalParameterIncrease?.(player, GlobalParameter.VENUS, steps), {parameter: GlobalParameter.VENUS});
      }
      if (this.exploitationOfVenusInEffect) {
        player.stock.add(Resource.MEGACREDITS, steps * 2, {log: true, from: {card: CardName.EXPLOITATION_OF_VENUS}});
      }
      TurmoilHandler.onGlobalParameterIncrease(player, GlobalParameter.VENUS, steps);
      player.onGlobalParameterIncrease(GlobalParameter.VENUS, steps);
      player.increaseTerraformRating(steps, {global: true});
    }
    if (!government) {
      this.events.recordGlobalParameterChange(rewarded ? player : undefined, GlobalParameter.VENUS, steps);
    }

    // «Whenever Venus is terraformed 1 step» — Aphrodite, Venusian Census and
    // their kin answer HERE, OUTSIDE the reward gate: the World Government
    // and a resolution's world move terraform too (`globalParameterRaised`).
    this.globalParameterRaised(GlobalParameter.VENUS, steps, rewarded ? player : undefined,
      {before: this.venusScaleLevel, after: venusAfter});
    // … and the BOT's own Aphrodite (C28), which is not a card in a tableau.
    // Deliberately HERE, beside its human twin's dispatch and OUTSIDE the SOLAR
    // guard above: both entities print one rule, and the printed «or the card
    // Government Intervention» is exactly what this position buys.
    if (this.automa !== undefined) {
      AutomaCorporations.onVenusIncreased(this, steps);
    }

    const venusBonusSteps = this.gameOptions.altVenusBoard ?
      [...new Set([...this.trackBonusSteps('venus'), ...altVenusResourceCells(this.max.venus)])] :
      this.trackBonusSteps('venus');
    this.claimCrossedScaleBonuses(player, 'venus', this.venusScaleLevel, venusAfter, venusBonusSteps, !rewarded);

    this.venusScaleLevel = venusAfter;
    this.maybeLogMarsIsTerraformed();

    return steps;
  }

  public getVenusScaleLevel(): number {
    return this.venusScaleLevel;
  }

  public increaseTemperature(player: IPlayer, increments: -2 | -1 | 1 | 2 | 3, options?: ParameterMoveOptions): undefined {
    // Turmoil Redux (RX35): the replacing law stands BEFORE the ceiling — see `increaseOxygenLevel`.
    if (increments > 0 && options?.unrewarded !== true &&
        ParliamentHandler.divertTerraforming(player, {kind: 'parameter', parameter: GlobalParameter.TEMPERATURE, steps: increments})) {
      return undefined;
    }
    if (this.temperature >= this.max.temperature) {
      return undefined;
    }
    const government = this.phase === Phase.SOLAR;
    const rewarded = !government && options?.unrewarded !== true;

    if (increments === -2 || increments === -1) {
      const before = this.temperature;
      this.temperature = Math.max(constants.MIN_TEMPERATURE, this.temperature + increments * 2);
      // The lowering, with its sign — see `increaseOxygenLevel`.
      const lowered = (this.temperature - before) / 2;
      if (lowered < 0) {
        this.events.recordGlobalParameterChange(rewarded ? player : undefined, GlobalParameter.TEMPERATURE, lowered);
      }
      return undefined;
    }

    // Literal typing makes |increments| a const
    const steps = Math.min(increments, (this.max.temperature - this.temperature) / 2);
    const temperatureBonuses = this.crossedTrackBonuses('temperature', this.temperature, this.temperature + steps * 2);

    if (rewarded) {
      // BONUS FOR HEAT PRODUCTION AT -20 and -24 (and Amazonis Planitia's plant production at -12)
      // MarsBot has no production: "If MarsBot raises the temperature to a bonus
      // step that gives a heat production (-24 C and -20 C), MarsBot gains 2 MC
      // instead of the heat bonus." (Automa rulebook p.9) — the plant step takes the same substitution.
      for (const {bonus} of temperatureBonuses) {
        if (bonus !== 'heatproduction' && bonus !== 'plant') {
          continue;
        }
        if (player.isMarsBot) {
          player.stock.add(Resource.MEGACREDITS, 2, {log: true});
        } else {
          player.production.add(bonus === 'plant' ? Resource.PLANTS : Resource.HEAT, 1, {log: true});
        }
      }

      for (const card of player.playedCards) {
        if (card.onGlobalParameterIncrease === undefined) {
          continue;
        }
        this.events.withEffect(player, card, 'global-parameter', () => card.onGlobalParameterIncrease?.(player, GlobalParameter.TEMPERATURE, steps), {parameter: GlobalParameter.TEMPERATURE});
      }
      player.onGlobalParameterIncrease(GlobalParameter.TEMPERATURE, steps);
      TurmoilHandler.onGlobalParameterIncrease(player, GlobalParameter.TEMPERATURE, steps);
      player.increaseTerraformRating(steps, {global: true});
    }
    if (!government) {
      this.events.recordGlobalParameterChange(rewarded ? player : undefined, GlobalParameter.TEMPERATURE, steps);
    }
    // «Each time the scale is terraformed» — outside the reward gate (see the Venus scale).
    this.globalParameterRaised(GlobalParameter.TEMPERATURE, steps, rewarded ? player : undefined,
      {before: this.temperature, after: this.temperature + steps * 2});

    // BONUS FOR OCEAN TILE AT 0 — deliberately OUTSIDE the reward gate, exactly
    // where the World Government's phase leaves it: the ocean of 0 °C is placed
    // even by a move nobody is credited for (`unrewarded` is WGT parity, not a
    // stricter mode of its own).
    if (temperatureBonuses.some(({bonus}) => bonus === 'ocean')) {
      if (player.isMarsBot) {
        // The bonus terraforming action resolves immediately for MarsBot — its
        // own deterministic placement, or a Failed Action when no ocean is left
        // (rulebook p.9). No prompt is ever created for the bot.
        AutomaTilePlacer.placeOcean(this);
      } else {
        // The ocean's IMMEDIATE source is the scale's own bonus step — named on
        // the prompt, so its placement says why it is here (a card, a standard
        // project or a resolution that raised the temperature stays reachable
        // through the event chain the deferred action carries).
        this.defer(new PlaceOceanTile(player, {
          title: 'Select space for ocean from temperature increase',
          placementContext: {cancellable: false, source: {kind: 'system', name: 'Temperature bonus step'}},
        }));
      }
    }

    this.claimCrossedScaleBonuses(player, 'temperature', this.temperature, this.temperature + steps * 2,
      this.trackBonusSteps('temperature'), !rewarded);

    this.temperature += steps * 2;
    this.maybeLogMarsIsTerraformed();

    AresHandler.ifAres(this, (aresData) => {
      AresHandler.onTemperatureChange(this, aresData, player);
    });
    UnderworldExpansion.onTemperatureChange(this, steps);
    return undefined;
  }

  public getTemperature(): number {
    return this.temperature;
  }

  /** The table as the engine has it right now — the ONE reader of the shared `parameterRoom` arithmetic in this file. */
  private parameterTable(): ParameterTable {
    return {
      oxygenLevel: this.oxygenLevel,
      temperature: this.temperature,
      oceans: this.board.getOceanSpaces().length,
      venusScaleLevel: this.gameOptions.venusNextExtension ? this.venusScaleLevel : undefined,
      boardName: this.gameOptions.boardName,
    };
  }

  /**
   * A PARAMETER COMES BACK DOWN (Turmoil Redux TR47 Ecological Experiment —
   * «THEN decrease each Mars global parameter that isn't at maximum by 1
   * step; keep the TR you gained») — the ONE function a CARD lowers a scale
   * with, as `parameterRoom` is the one arithmetic of whether it can:
   *  · a parameter AT ITS MAXIMUM stays — the card's own clause, checked
   *    FIRST and NAMED (`recordSkippedEffect` — the engine's early return
   *    would be silent); at the floor the skip is named too;
   *  · otherwise ONE step down through the engine's own negative branch
   *    (`increaseTemperature(player, -1)` / `increaseOxygenLevel(player, -1)`)
   *    WITH THE PLAYER as its author — this is a card's effect, so the event
   *    names who lowered the planet (never `unrewarded`: that is the World
   *    Government's and a resolution's «for nobody» mode, a lie about the
   *    author here). The negative branch pays no rating, wakes no threshold,
   *    runs no `globalParameterRaised` — nothing is taken back and nothing is
   *    re-armed: the rating the raise paid stays, the claims the raise made
   *    stand (`claimCrossedScaleBonuses` claims each threshold once).
   *  · the journal line carries `before → after` and says the TR stays.
   * The OCEANS' fall is a REMOVAL that asks (`RemoveOceanTile`) — not here.
   * Returns what each parameter did, for the swing's record.
   */
  public lowerParameters(player: IPlayer, parameters: ReadonlyArray<'temperature' | 'oxygen'>): Array<ParameterSwingDown> {
    const out: Array<ParameterSwingDown> = [];
    for (const parameter of parameters) {
      const gp = parameter === 'temperature' ? GlobalParameter.TEMPERATURE : GlobalParameter.OXYGEN;
      const room = parameterRoom({parameter, steps: -1}, this.parameterTable());
      const label = parameter === 'temperature' ? 'Lower the temperature 1 step' : 'Lower the oxygen level 1 step';
      if (room.current >= room.max) {
        const reason = parameter === 'temperature' ? 'Temperature is at its maximum — not lowered' : 'Oxygen is at its maximum — not lowered';
        recordSkippedEffect(player, reason, {label, effect: {direction: 'cost', icon: parameter, amount: 1}});
        out.push({parameter, atMax: true, at: room.current});
        continue;
      }
      if (!room.moves) {
        const reason = parameter === 'temperature' ? 'Temperature is already at its minimum' : 'Oxygen is already at its minimum';
        recordSkippedEffect(player, reason, {label, effect: {direction: 'cost', icon: parameter, amount: 1}});
        out.push({parameter, atMin: true, at: room.current});
        continue;
      }
      const before = room.current;
      if (parameter === 'temperature') {
        this.increaseTemperature(player, -1);
      } else {
        this.increaseOxygenLevel(player, -1);
      }
      const after = parameter === 'temperature' ? this.temperature : this.oxygenLevel;
      this.log('${0} lowered ${1} 1 step (${2} → ${3}) — the TR stays', (b) =>
        b.player(player).globalParameter(gp).number(before).number(after));
      out.push({parameter, before, after});
    }
    return out;
  }

  public getGeneration(): number {
    return this.generation;
  }

  /**
   * The FINAL GREENERY phase stands (the loop was entered and the game has not ended) — the client's finale
   * context and the seats' statuses («Озеленение» / «Завершено» / «Ожидает») read it; never derived from
   * `phase` alone (PRODUCTION covers the production itself and the Redux quest gates before the loop).
   */
  public finalGreeneryInProgress(): boolean {
    return this.finalGreeneryStarted && this.phase !== Phase.END;
  }

  /** The seats DONE with the finale (placed all they could, or stopped), as colours. */
  public getDonePlayers(): Array<Color> {
    const colors: Array<Color> = [];
    this.donePlayers.forEach((id) => {
      colors.push(this.getPlayerById(id).color);
    });
    return colors;
  }

  public getPassedPlayers():Array<Color> {
    const passedPlayersColors: Array<Color> = [];
    this.passedPlayers.forEach((player) => {
      passedPlayersColors.push(this.getPlayerById(player).color);
    });
    return passedPlayersColors;
  }

  // addTile applies to the Mars board, but not the Moon board, see MoonExpansion.addTile for placing
  // a tile on The Moon.
  //
  // `options.stacking` (Turmoil Redux — Skyscrapers, RX20): the tile is a CITY
  // TIER built ONTO the player's own city on Mars. The cell keeps its tile and
  // raises its stack (`Space.stackHeight`); no fee of the cell is charged, the
  // printed bonus is not paid again (the tier COVERS the first city, and a cover
  // pays no printed bonus) and no Ares neighbour pays. The OCEAN ADJACENCY IS
  // paid (the owner, 2026-10-27): it is a rule of PLACING a tile next to an
  // ocean, not a reward of the cell, and the Redux FAQ reads a tier as a tile
  // placed in the space — the ordinary cover path pays it the same way, at the
  // placer's own rate (Lakefront Resorts' 3). What ALSO fires
  // is everything that answers «a city tile was placed»: the quest tracker, the
  // party passives and the enacted law (told `stacked`), the placer's table
  // answering a tile in a space with their cube (Ferrus Academy — the FAQ;
  // never Arcadian's 3 M€, a MARKED AREA's), every card's
  // `onTilePlaced` (Tharsis Republic, Pets, Immigrant City, Rover Construction),
  // the MarsBot corporation, and the recorder's own `tile-placed` event.
  //
  // `options.moved` (Turmoil Redux TR14 Re-settlement — set ONLY by
  // `moveCityTile`): the tile is not a new one, it TRAVELLED here from
  // `moved.from`. Everything above still happens — a move IS a placement of
  // the tile on its new cell — and exactly two things differ, both in
  // `simpleAddTile`: the log line says «moved», and the recorder writes
  // `tile-moved` in place of `tile-placed` (so «tiles placed» does not grow).
  //
  // `options.overOcean` (Turmoil Redux TR44 Aquatic Research Station): an
  // ORDINARY city is admitted ON TOP of a plain ocean with nothing on it, and
  // the cell keeps BOTH pieces (`simpleAddTile` records the ocean in
  // `tile.covers`; `common/boards/cellPieces.ts` reads it as a piece). What
  // the cell pays is the ordinary COVER's: no printed bonus (the ocean took
  // it), the M€ of the OTHER oceans beside it, the Ares neighbours, the
  // parliament, every «a city tile was placed» hook. The ocean under the city
  // is not its neighbour and pays nothing.
  public addTile(
    player: IPlayer,
    space: Space,
    tile: Tile,
    options?: AddTileOptions): void {
    const stacking = options?.stacking === true;
    // Part 1, basic validation checks.

    if (stacking) {
      if (tile.tileType !== TileType.CITY || !MarsBoard.canStackCity(space, player)) {
        throw new Error('A city tier can only be built onto your own city on Mars: ' + space.id);
      }
    } else {
      // Land claim a player can claim land for themselves
      if (space.player !== undefined && space.player !== player) {
        throw new Error('This space is land claimed by ' + space.player.name);
      }

      if (!MarsBoard.canCover(space, tile, {overOcean: options?.overOcean === true})) {
        throw new Error('Selected space is occupied: ' + space.id);
      }
    }

    // Oceans are not subject to Ares adjacency production penalties (nor is
    // Athena's owner). The predicate is shared with the read-only placement
    // preview, so what the panel promises is what this charges.
    const subjectToHazardAdjacency = AresHandler.subjectToHazardAdjacency(player, tile.tileType);

    if (!stacking) {
      AresHandler.ifAres(this, () => {
        AresHandler.assertCanPay(player, space, subjectToHazardAdjacency);
      });

      // Part 2. Collect additional fees.
      // Adjacency costs are before the hellas ocean tile because this is a mandatory cost.
      AresHandler.ifAres(this, () => {
        AresHandler.payAdjacencyAndHazardCosts(player, space, subjectToHazardAdjacency);
      });
    }

    TurmoilHandler.resolveTilePlacementCosts(player);

    // Part 3. Setup for bonuses
    const initialTileType = space.tile?.tileType;
    const coveringExistingTile = space.tile !== undefined;
    // «BUILT ON YOUR OWN MARKER» — read ONCE, here, because seating the tile
    // overwrites the very `space.player` that answers it. A marker is a cube
    // of the player's colour on a cell with no real tile: ONE board state
    // whoever laid it (Land Claim, Arcadian Communities, Ferrus Academy — no
    // provenance, the cube is the cube); a hazard under the cube is no tile of
    // the player's. A city TIER is a tile placed in a space that has the
    // player's cube too — the owner's cube on their own city (the Redux FAQ,
    // asked of Ferrus Academy: «Yes. … So it counts.»).
    const builtOnOwnMarker = space.player === player && (stacking || !Board.hasRealTile(space));
    // Its RECEIVERS: every card of the placer's table that answers «a tile in
    // a space with your cube» (`ICard.onOwnMarkerBuilt`, fanned out in Part 5)
    // — and the engine's own 3 M€, printed by the human Arcadian Communities
    // and by MarsBot's C18, both paid by the SAME payout in
    // `grantPlacementBonuses`. Those two print «a tile on a MARKED AREA» (a
    // community marker on a cell with no tile), which a tier on the owner's
    // city is not: the 3 M€ never answers a tier.
    const arcadianCommunityBonus = builtOnOwnMarker && !stacking &&
      (player.tableau.has(CardName.ARCADIAN_COMMUNITIES) ||
       AutomaCorporations.buildOnOwnMarkerPays(this, player, space));

    // Part 4. Place the tile
    if (stacking) {
      this.simpleAddCityTier(player, space);
    } else {
      this.simpleAddTile(player, space, tile, options?.moved);
    }
    // Turmoil Redux: the chairman quest sees the placement (eligibility is the tracker's).
    ParliamentHandler.onTileAdded(player, space, tile, BoardType.MARS);

    // Part 5. Collect the bonuses
    if (stacking) {
      // No printed bonus again — but the water beside the cell pays the tier
      // (the ordinary placement's own grant, source and presentation record),
      // and the parliament hears of a city placed on Mars (the party passives;
      // the enacted law, told the placement is a TIER so it repeats only what
      // the tier was paid — the ocean adjacency).
      const ocean = this.events.withSource({kind: 'oceanBonus'}, () => this.grantOceanAdjacencyBonus(player, space));
      if (ocean !== undefined) {
        player.lastOceanBonus = ocean;
      }
      ParliamentHandler.onTilePlaced(player, space, {coveringExistingTile: true, stacked: true});
      this.publishTilePlacement(player, space, tile.tileType, {paid: [], cards: 0});
      this.answerOwnMarkerBuilt(player, space);
    } else if (this.phase !== Phase.SOLAR) {
      const cell = this.grantPlacementBonuses(player, space, coveringExistingTile, arcadianCommunityBonus, options?.printedBonusMultiplier);
      // THE TILE LANGUAGE'S RECORD: who placed it (an ocean's placer too) and what the cell's printed bonus paid them.
      this.publishTilePlacement(player, space, tile.tileType, cell);
      if (builtOnOwnMarker) {
        this.answerOwnMarkerBuilt(player, space);
      }

      AresHandler.ifAres(this, (aresData) => {
        AresHandler.maybeIncrementMilestones(aresData, player, space, hazardSeverity(initialTileType));
      });

      if (this.gameOptions.boardName === BoardName.HOLLANDIA) {
        const spaces = this.board.spaces.filter(Board.ownedBy(player));
        const [inside, outside] = partition(spaces, ((space) => space.spaceType === SpaceType.DEFLECTION_ZONE));
        const within = inside.length > 0 && outside.length === 0;
        if (within !== player.withinDeflectionZone) {
          // The zone's shelter is a standing state a PLACEMENT moves — and the seat it moves for is not always the one
          // reading the board (a rival's tile, MarsBot's): the journal names the moment for every seat, the rail's
          // shield and the dossier carry the state.
          this.log(within ?
            '${0}\'s plants are now protected by the Deflection Zone' :
            '${0}\'s plants are no longer protected by the Deflection Zone', (b) => b.player(player));
        }
        player.withinDeflectionZone = within;
      }
    } else {
      space.player = undefined;
    }

    // Clear out underworld components.
    UnderworldExpansion.onTilePlaced(this, space);

    // ── UNSCOPED-DOOR TRIPWIRE ──────────────────────────────────────────────
    // Every player-initiated door must have opened an action scope by the time
    // a tile lands: the passive fan-out below runs under it, and a payout to a
    // NON-ACTOR that fires with no scope becomes an ORPHAN chain the client
    // attributes to its own beneficiary — i.e. a self-suppressed, silently
    // lost notification (the class behind both the Research Outpost and the
    // corp-first-action reports; see docs/claude/notifications.md § CONSUMER
    // UPDATE BOUNDARIES). Warn the moment a FOREIGN reactive hook is about to
    // run outside any scope (throw under THROW_STATE_ERRORS), naming the door
    // that must be fixed — so a future unscoped door announces itself in the
    // server log of the very first game that hits it, instead of surfacing as
    // «игрок не получил нотификацию» weeks later.
    if (this.events.captureContext() === undefined) {
      let foreignReactor: string | undefined;
      for (const p of this.playersInGenerationOrder) {
        if (p.id === player.id) {
          continue;
        }
        for (const c of p.tableau) {
          if (c.onTilePlaced !== undefined) {
            foreignReactor = `${c.name} (${p.name})`;
            break;
          }
        }
        if (foreignReactor !== undefined) {
          break;
        }
      }
      if (foreignReactor !== undefined) {
        const message =
          `[events] tile placed by ${player.name} with NO live event scope — an unscoped door: ` +
          `the payout of ${foreignReactor} will orphan. Open events.beginAction(...) around the door.`;
        if (process.env.THROW_STATE_ERRORS) {
          throw new Error(message);
        }
        console.warn(message);
      }
    }
    this.triggerForAllCards((p, c) => {
      if (c.onTilePlaced === undefined) {
        return;
      }
      this.events.withEffect(p, c, 'tile-placed', () => c.onTilePlaced?.(p, player, space, BoardType.MARS), {...(space.tile === undefined ? {} : {tile: space.tile.tileType}), space: space.id});
    });

    // The MarsBot CORPORATION reacting to a placement (C10 Tharsis Republic
    // reads both seats: a human city pays it, its own city pushes a track).
    // After the cards, so the corporation sees a finished placement.
    AutomaCorporations.onTilePlaced(this, player, space);

    if (initialTileType !== undefined && !stacking) {
      AresHandler.ifAres(this, () => {
        AresHandler.grantBonusForRemovingHazard(player, initialTileType);
      });
    }
  }

  /**
   * A CITY TIER onto the player's own city on Mars (Turmoil Redux —
   * Skyscrapers): the stack on `space` grows by one. Validated, placed and
   * fanned out by `addTile` with `stacking` — see its header for what the
   * tier pays (the ocean adjacency, never the printed bonus again) and what
   * it fires (everything that answers a city tile placed).
   */
  public addCityTier(player: IPlayer, space: Space): void {
    this.addTile(player, space, {tileType: TileType.CITY}, {stacking: true});
  }

  /**
   * The placer's table answers «a tile in a space that has your cube» (TR79 Ferrus Academy) — told explicitly, the cell
   * no longer says it. Under the card's effect scope, like every reactive hook (the journal chip, the rivals' `none`).
   */
  private answerOwnMarkerBuilt(player: IPlayer, space: Space): void {
    for (const card of player.tableau) {
      if (card.onOwnMarkerBuilt !== undefined) {
        this.events.withEffect(player, card, 'own-marker-built', () => card.onOwnMarkerBuilt?.(player, space));
      }
    }
    // MarsBot has no tableau — its corporation hears the same fact here (CF1 Ferrus Academy's Graduation).
    AutomaCorporations.onOwnMarkerBuilt(this, player, space);
  }

  /** The stack grows: the cell keeps its tile and its owner, its height goes up by one; logged and recorded as a city placed. */
  private simpleAddCityTier(player: IPlayer, space: Space): void {
    const tiers = Board.tiersOf(space) + 1;
    space.stackHeight = tiers;
    this.log('${0} built a city tile on top of their city — a stack of ${1} · ${2}', (b) =>
      b.player(player).number(tiers).space(space));
    this.events.recordTilePlaced(player, space, TileType.CITY);
  }

  public triggerForAllCards(f: (cardOwner: IPlayer, card: ICard) => void) {
    for (const p of this.playersInGenerationOrder) {
      for (const playedCard of p.tableau) {
        f(p, playedCard);
      }
    }
  }

  public grantPlacementBonuses(player: IPlayer, space: Space, coveringExistingTile: boolean = false, arcadianCommunityBonus: boolean = false, printedBonusMultiplier: number = 1, options?: {markerMove?: boolean}): CellBonusPaid {
    let cell: CellBonusPaid = {paid: [], cards: 0};
    if (!coveringExistingTile) {
      if (player.isMarsBot) {
        // "If MarsBot places a tile that covers placement bonus icons (plants,
        // steel, titanium, cards, etc.), it gains 1 MC for each icon covered
        // (instead of the printed rewards)." (Automa rulebook p.9). The ocean
        // adjacency M€ below is shared — the bot's oceanBonus is the default 2.
        //
        // A map's conditional PAY-TO-USE hex pays its own printed transaction
        // instead of icon M€ (Hellas' South Pole) — see AutomaPlacementBonus,
        // the one source the placement TIEBREAK reads too.
        // A doubled printed bonus (CF1 Ferrus Academy founding its city) doubles what the icons pay the bot.
        const icons = botCoveredIconMegacredits(this, space) * printedBonusMultiplier;
        if (icons > 0) {
          cell = {paid: [{resource: 'megacredits', amount: icons}], cards: 0};
          this.events.withSource({kind: 'spaceBonus'}, () => {
            player.stock.add(Resource.MEGACREDITS, icons);
            this.log('${0} gained ${1} ${2} for ${3} covered bonus icon(s)', (b) =>
              b.player(player).number(icons).resource(Resource.MEGACREDITS).number(icons));
          });
        }
      } else {
        // Attribute the hex's printed bonuses to "cell bonus" in the journal.
        cell = this.events.withSource({kind: 'spaceBonus'}, () => this.grantSpaceBonuses(player, space, printedBonusMultiplier, {asPlacement: true}));
      }
    }

    const ocean = this.events.withSource({kind: 'oceanBonus'}, () => this.grantOceanAdjacencyBonus(player, space));
    if (ocean !== undefined) {
      // Presentation-only breakdown for the premium placement scene: WHICH
      // neighbours paid, so it can materialize one M€ coin at each of them.
      // Self-only + transient (cleared on the player's next input); the money
      // above is the single source of truth, this never moves any.
      player.lastOceanBonus = ocean;
    }

    // TODO(kberg): these might not apply for some bonuses, e.g. Frontier Town.
    // https://boardgamegeek.com/thread/3344366/article/44658730#44658730
    // A MARKER MOVE places no tile (Mars Nomads — upstream 662e79052a): a destination that holds a hazard tile used to
    // pass this guard and pay the Ares adjacency bonuses and the «when you place a tile» passives for nothing placed.
    if (space.tile !== undefined && options?.markerMove !== true) {
      AresHandler.ifAres(this, () => {
        AresHandler.earnAdjacencyBonuses(player, space);
      });

      TurmoilHandler.resolveTilePlacementBonuses(player, space.spaceType);
      // Turmoil Redux party passives on a placed tile (Mars First's steel +
      // card) and the enacted resolution's passive — told what this placement
      // paid, so a passive that pays it AGAIN never invents a printed bonus
      // an ocean cover skipped.
      ParliamentHandler.onTilePlaced(player, space, {coveringExistingTile, ...(printedBonusMultiplier !== 1 ? {printedBonusMultiplier} : {})});

      if (arcadianCommunityBonus) {
        this.defer(new GainResourcesDeferred(player, Resource.MEGACREDITS, {count: 3}));
      }

      if (space.undergroundResources === 'place6mc') {
        this.defer(new GainResourcesDeferred(player, Resource.MEGACREDITS, {count: 6}));
      }
    }
    return cell;
  }

  public simpleAddTile(player: IPlayer, space: Space, tile: Tile, moved?: TileMoveOrigin) {
    // THE CAPITALS' RECOUNT of a PLACEMENT (PL-141 — PL-041's second case): an ocean landing beside somebody's
    // Capital is read BEFORE the cell changes, against the same cells after (a move brings the mover's own snapshot).
    const placedCapitalsBefore = moved === undefined && OCEAN_TILES.has(tile.tileType) ? capitalAdjacencyVpAround(this.board, [space]) : undefined;
    // THE ONE WRITER OF A COVER: the real tile the new one lands ON is recorded on it (`tile.covers`) — the plain
    // ocean under an Ares composite (one tile that counts as both) or under TR44's ordinary city (two pieces —
    // `common/boards/cellPieces.ts` tells the two apart). A hazard is REMOVED, never covered (the survey family reads
    // `covers` as «the cell's printed bonus was not paid», which a hazard cell's never is either way — upstream's
    // own reading); a tile that already names its cover (Wetlands) keeps it.
    if (tile.covers === undefined && Board.hasRealTile(space)) {
      tile.covers = space.tile;
    }
    const overOcean = buriedOceanUnder(tile.tileType, tile.covers?.tileType) !== undefined;
    space.tile = tile;
    // A fresh tile object on the cell is one tile: whatever stack stood here is gone with the tile it stood on.
    // Removed rather than set to undefined: an absent key IS height 1 (the serializer omits it), and a key that
    // merely holds undefined makes a live cell differ in shape from the same cell reloaded.
    delete space.stackHeight;
    if (tile.tileType === TileType.OCEAN ||
      tile.tileType === TileType.MARTIAN_NATURE_WONDERS ||
      tile.tileType === TileType.REY_SKYWALKER) {
      space.player = undefined;
    } else {
      space.player = player;
    }
    if (moved !== undefined) {
      // A MOVE (`moveCityTile` / `moveOceanTile`): the tile is the one that left `moved.from` — a relocation, never a
      // second tile. The line names the tile by its kind.
      LogHelper.logTileMove(player, moved.from, space, tile.tileType);
      const fact: TileMoveFact = {from: moved.from.id, to: space.id, tileType: tile.tileType};
      if (tile.card !== undefined) {
        fact.card = tile.card;
      }
      if (moved.stack !== undefined) {
        fact.stack = moved.stack;
      }
      // THE CAPITALS' RECOUNT (PL-041): the same cells read now that the tile has landed, against the writer's
      // snapshot — a Capital one ocean poorer or richer is a FACT of this move, stated on its event for the journal
      // and the owner's notification (never a VP mutation: the score stays endgame-computed).
      if (moved.capitalsBefore !== undefined) {
        const changes = capitalAdjacencyVpChanges(
          moved.capitalsBefore, capitalAdjacencyVpAround(this.board, [moved.from, space]), {from: moved.from.id, to: space.id});
        if (changes.length > 0) {
          fact.adjacencyVp = changes;
          this.logCapitalRecount(changes);
        }
      }
      this.events.recordTileMoved(player, fact);
      return;
    }
    if (overOcean) {
      LogHelper.logTilePlacementOverOcean(player, space);
    } else {
      LogHelper.logTilePlacement(player, space, tile.tileType);
    }
    const recount = placedCapitalsBefore === undefined ? [] :
      capitalAdjacencyVpChanges(placedCapitalsBefore, capitalAdjacencyVpAround(this.board, [space]));
    this.logCapitalRecount(recount);
    // A tile placed ON A COLONY TILE (TR22 — the link is written BEFORE the tile lands,
    // `ColoniesHandler.placeCityOnColonyTile`): the event names the colony tile.
    this.events.recordTilePlaced(player, space, tile.tileType, ColoniesHandler.colonyTileHosting(this, space.id)?.name, recount);
  }

  /**
   * THE CAPITALS' RECOUNT, told (PL-041 / PL-141): one line per Capital whose
   * adjacent-ocean count a move, a placement or a removal changed — the
   * owner's name, the count before and after. A projection the endgame
   * scorer owns; nothing here mutates a score.
   */
  private logCapitalRecount(changes: ReadonlyArray<AdjacencyVpChange>): void {
    for (const change of changes) {
      this.log(
        change.after < change.before ?
          '${0}\'s Capital loses an adjacent ocean: ${1} → ${2} VP' :
          '${0}\'s Capital gains an adjacent ocean: ${1} → ${2} VP',
        (b) => b.playerColor(change.player).number(change.before).number(change.after));
    }
  }

  /**
   * A CITY OF THE PLAYER'S OWN MOVES to an adjacent cell (Turmoil Redux TR14
   * Re-settlement) — THE ONE PLACE a tile changes cells. Everything about the
   * move is decided here, so the next «move a tile» card inherits it whole.
   *
   * THE ORDER IS LOAD-BEARING — the old cell is freed BEFORE the tile lands:
   *  1. VALIDATE against the ONE reading of the rule (`boards/cityMove.ts`:
   *     a city of the player's own on Mars, not the «city and ocean» tile, the
   *     destination among ITS destinations) — before anything is touched, so a
   *     refusal leaves the board exactly as it was.
   *  2. LIFT the top city off `from` (`liftTopCity`): a stack gives up its top
   *     tier and keeps its base; a single city leaves whole — tile, card, Ares
   *     adjacency, co-owner — and the cell is bare land with no owner. Done
   *     first because the landing's neighbours must not see a city still
   *     standing on `from`: Philares, a Commercial District, and the Capital's
   *     own adjacency, which would otherwise be paid to the Capital itself.
   *  3. LAND it on `to` through the engine's own `addTile` — the Ares costs,
   *     the cell's printed bonus, the ocean adjacency, the Ares neighbours, the
   *     party passive and the enacted law, the chairman quest, every card's
   *     `onTilePlaced`, the MarsBot corporation. A move IS a placement of a
   *     city tile on the new cell (the fork's own precedent: a Skyscrapers
   *     tier); nothing is paid by arithmetic of this function's own.
   *  4. RE-SEAT what a single tile carries besides itself: its Ares adjacency
   *     (after the landing, as `PlaceTile` does), its co-owner, and a
   *     St. Joseph cathedral standing on it (the list holds cell ids, so the id
   *     is rewritten; a stack's cathedral stays with the base).
   *  5. PUBLISH the move for the board's remote stage (`tileMoves`).
   *
   * What follows without a line of code here, and is pinned by specs instead:
   * the number of cities does not change (Mayor, Metropolist, Landlord read
   * the board), the awards of PLACE and every adjacency VP recount by the new
   * cell, the freed cell pays its printed bonus again to whoever takes it next.
   */
  public moveCityTile(player: IPlayer, from: Space, to: Space): void {
    if (!isOwnCityOnMars(player, from) || cityStandsOnOcean(from)) {
      throw new Error('Not a city of yours that can be moved: ' + from.id);
    }
    if (!cityIgnoringRestrictions(player, {adjacentTo: from}).some((space) => space.id === to.id)) {
      throw new Error(`The city on ${from.id} cannot be moved to ${to.id}`);
    }
    // The Capitals beside either cell — and the one that may itself be moving — as they score NOW (PL-041).
    const capitalsBefore = capitalAdjacencyVpAround(this.board, [from, to]);
    const lifted = liftTopCity(from);
    const single = lifted.tiers.after === 0;
    const cathedral = single ? this.stJosephCathedrals.indexOf(from.id) : -1;

    this.addTile(player, to, lifted.tile, {
      moved: lifted.tiers.before > 1 ? {from, stack: lifted.tiers, capitalsBefore} : {from, capitalsBefore},
    });

    if (lifted.adjacency !== undefined) {
      to.adjacency = lifted.adjacency;
    }
    if (lifted.coOwner !== undefined) {
      to.coOwner = lifted.coOwner;
    }
    if (cathedral >= 0) {
      this.stJosephCathedrals[cathedral] = to.id;
    }
    this.recordTileMove({from: from.id, to: to.id, tileType: lifted.tile.tileType, color: player.color});
  }

  /**
   * ANY PLAIN OCEAN MOVES to an adjacent cell (Turmoil Redux TR39 Canyon
   * Carving — «remove any 1 ocean tile from the board and place it in an
   * adjacent space that's reserved for ocean or not reserved at all; you gain
   * TR for this, and the placement bonus of that space») — the second writer
   * of a move, the first of a tile NOBODY owns. The same order as
   * `moveCityTile`, and what differs is said here:
   *  1. VALIDATE against the ONE reading of the rule (`boards/oceanMove.ts`:
   *     a plain ocean, the destination among ITS destinations — an empty ocean
   *     reserve or Artificial Lake's land beside it) — before anything is
   *     touched, so a refusal leaves the board exactly as it was.
   *  2. LIFT the ocean off `from` (`liftOcean`): an ocean has no owner, no
   *     stack, no Ares adjacency, no co-owner, no cathedral — the cell is
   *     simply bare, with its printed bonus (it pays again to whoever takes it
   *     next; an ocean reserve accepts an ocean again, paying its TR again —
   *     the removal's own ruling, RX33). An ocean UNDER AN ORDINARY CITY (TR44
   *     Aquatic Research Station) leaves the same way and the CITY STAYS —
   *     its card, its owner, its stack; the cell no longer counts as an ocean
   *     (the set's FAQ, p. 18). Done first because the landing must not see
   *     the ocean still standing on `from` — the Capital beside both cells,
   *     the ocean adjacency of a destination beside the source.
   *  3. LAND it on `to` through the engine's own `addTile` with `moved` — the
   *     Ares cleanup price, the cell's printed bonus, the M€ of the OTHER
   *     oceans beside it, the Ares neighbours, the party passives (Mars
   *     First's steel) and the enacted law, every card's `onTilePlaced`
   *     (Arctic Algae's plants), the MarsBot corporation; the log line and the
   *     recorder's `tile-moved` (never `tile-placed` — nothing new is placed).
   *  4. PAY THE MOVE'S OWN TR — explicitly, by the card's bracket. NEVER
   *     `addOcean`: the ocean parameter is read off the board and does not
   *     change (the count is the same before and after), so none of its train
   *     runs — the nine-ocean gate (a move at 9 oceans is legal and pays its
   *     TR), «Mars is terraformed», `onGlobalParameterIncrease`, the global
   *     parameter record, the Ares `onOceanPlaced` hazard. The step is a
   *     CARD's TR in the score breakdown (no `global`), attributed to the live
   *     scope — the card being played; the Greens' answer rides it as it rides
   *     any TR step; the chairman quest counts it.
   *  5. PUBLISH the move for the board's remote stage (`tileMoves`) — the
   *     record's colour is who MOVED it (whose scene it is), never an owner.
   */
  public moveOceanTile(player: IPlayer, from: Space, to: Space): void {
    if (!isPlainOcean(from)) {
      throw new Error('Not a plain ocean tile that can be moved: ' + from.id);
    }
    if (findTileMove(oceanMoveOffer(player), from.id, to.id) === undefined) {
      throw new Error(`The ocean tile on ${from.id} cannot be moved to ${to.id}`);
    }
    // The Capitals beside either cell, as they score NOW (PL-041) — read before the board changes.
    const capitalsBefore = capitalAdjacencyVpAround(this.board, [from, to]);
    liftOcean(from);
    this.addTile(player, to, {tileType: TileType.OCEAN}, {moved: {from, capitalsBefore}});
    // THE MOVE'S OWN RATING, and what the table answers it with — published
    // for the landing's scene (`lastTileMoveReward`, the `lastOceanBonus`
    // law): the mover's stock is read before and after the grant, so the
    // answer (the Greens' 2 M€ per step, any passive on a rating gain) is
    // MEASURED, never re-derived, and the scene can hold both to the landing.
    const before = stockSnapshot(player);
    player.increaseTerraformRating(1, {log: true});
    const after = stockSnapshot(player);
    player.lastTileMoveReward = {
      spaceId: to.id,
      from: from.id,
      rating: 1,
      reactions: ALL_RESOURCES.filter((r) => after[r] > before[r]).map((r) => ({resource: r, amount: after[r] - before[r]})),
    };
    this.recordTileMove({from: from.id, to: to.id, tileType: TileType.OCEAN, color: player.color});
  }

  /**
   * Bounded ring, the `aresAdjacencyGrants` law: enough for one busy response,
   * never a leak; `seq` derives from the serialized `gameAge`, so it stays
   * monotonic across a restart and a client consumes each move exactly once.
   */
  /**
   * PUBLISH what a placed tile paid a card (Turmoil Redux TR21 Arboretum — the
   * data its neighbouring cities paid onto the chosen card; TR30 Red Museum —
   * the data the tile itself paid) for the board's scene: the same bounded
   * ring as `recordTileMove`, the same `seq` law. Written by ONE function,
   * `cards/tilePayout.recordTilePayout`, after the units landed.
   */
  /**
   * PUBLISH one tile placed on Mars (the tile language, 2026-10-20 — `TilePlacementRecordModel`): who placed it and what
   * its cell's printed bonus paid them, for every other seat's remote landing. The same bounded ring and `seq` law as
   * `publishCardAdjacencyPayout`; written by `addTile` alone.
   */
  public publishTilePlacement(player: IPlayer, space: Space, tileType: TileType, cell: CellBonusPaid): void {
    const base = this.gameAge * 100;
    const n = this.tilePlacements.filter((p) => p.seq >= base).length;
    this.tilePlacements.push({
      seq: base + Math.min(n, 99), spaceId: space.id, color: player.color, tileType,
      paid: cell.paid.map((p) => ({...p})), cards: cell.cards,
      ...(cell.produced !== undefined && cell.produced.length > 0 ? {produced: cell.produced.map((p) => ({...p}))} : {}),
    });
    while (this.tilePlacements.length > 8) {
      this.tilePlacements.shift();
    }
  }

  /**
   * PUBLISH a cell's chosen standard resource (Amazonis Planitia — `CellResourcePayoutModel`): the answer of the cell's
   * own question, for the token that leaves the cell. The same bounded ring and `seq` law; written by `grantSpaceBonus`.
   */
  public publishCellResourcePayout(payout: Omit<CellResourcePayoutModel, 'seq'>): void {
    const base = this.gameAge * 100;
    const n = this.cellResourcePayouts.filter((p) => p.seq >= base).length;
    this.cellResourcePayouts.push({...payout, seq: base + Math.min(n, 99)});
    while (this.cellResourcePayouts.length > 8) {
      this.cellResourcePayouts.shift();
    }
  }

  public publishCardAdjacencyPayout(payout: Omit<CardAdjacencyPayoutModel, 'seq'>): void {
    const base = this.gameAge * 100;
    const n = this.cardAdjacencyPayouts.filter((p) => p.seq >= base).length;
    this.cardAdjacencyPayouts.push({...payout, seq: base + Math.min(n, 99)});
    while (this.cardAdjacencyPayouts.length > 8) {
      this.cardAdjacencyPayouts.shift();
    }
  }

  /**
   * PUBLISH what one scale step paid a card's owner (Turmoil Redux TR24
   * Venusian Census, Aphrodite) for the board's scene: the same bounded ring
   * and `seq` law as `publishCardAdjacencyPayout`. Written by ONE function,
   * `cards/scaleStepReward.recordScaleStepReward`, on the card's payout.
   */
  public publishScaleStepReward(reward: Omit<ScaleStepRewardModel, 'seq'>): void {
    const base = this.gameAge * 100;
    const n = this.scaleStepRewards.filter((r) => r.seq >= base).length;
    this.scaleStepRewards.push({...reward, seq: base + Math.min(n, 99)});
    while (this.scaleStepRewards.length > 8) {
      this.scaleStepRewards.shift();
    }
  }

  /**
   * PUBLISH one CARD REACTION («a card's printed effect fired and paid» —
   * `CardReactionRecord`) for the console's reaction scene: the same bounded
   * ring and `seq` law as `publishScaleStepReward`. Written by ONE writer, the
   * event recorder (`EventRecorder.record` — on the first impact of a
   * passive-effect scope); it returns the STORED record so the recorder can
   * append the scope's later impacts to it (a deferred gain restored under
   * the same scope lands after the record was born).
   */
  public publishCardReaction(record: Omit<CardReactionRecord, 'seq'>): CardReactionRecord {
    const base = this.gameAge * 100;
    const n = this.cardReactions.filter((r) => r.seq >= base).length;
    const stored: CardReactionRecord = {...record, seq: base + Math.min(n, 99)};
    this.cardReactions.push(stored);
    while (this.cardReactions.length > CARD_REACTION_RING_DEPTH) {
      this.cardReactions.shift();
    }
    return stored;
  }

  /**
   * PUBLISH a PARAMETER SWING — «up and back» (Turmoil Redux TR47 Ecological
   * Experiment) for the board's scene: the same bounded ring and `seq` law as
   * `publishScaleStepReward`. Written by ONE function,
   * `cards/parameterSwing.recordParameterSwing`, after the fall.
   */
  public publishParameterSwing(swing: Omit<ParameterSwingModel, 'seq'>): void {
    const base = this.gameAge * 100;
    const n = this.parameterSwings.filter((s) => s.seq >= base).length;
    this.parameterSwings.push({...swing, seq: base + Math.min(n, 99)});
    while (this.parameterSwings.length > 8) {
      this.parameterSwings.shift();
    }
  }

  /**
   * THE ONE DISPATCHER of «a global parameter scale went up» — Aphrodite's
   * «whenever Venus is terraformed 1 step» and every card of its kind
   * (Turmoil Redux TR24 Venusian Census). Called by the three scale functions
   * at Aphrodite's historical position: after the rewarded branch, OUTSIDE its
   * guard — so the World Government's phase and a resolution's unrewarded
   * world move (RX12 Gas Export) reach every reactor too. Every seat in
   * generation order, every card of its tableau (corporations included), each
   * call wrapped like the sibling any-player fan-outs (`Player.ts`
   * `onIncreaseTerraformRatingByAnyPlayer`): a foreign owner's payout records
   * as THEIR effect inside this action's chain.
   */
  public globalParameterRaised(parameter: GlobalParameter, steps: number, by: IPlayer | undefined, level: {before: number, after: number}): void {
    if (steps <= 0) {
      return;
    }
    const raise: GlobalParameterRaise = {parameter, steps, by, before: level.before, after: level.after};
    for (const cardOwner of this.playersInGenerationOrder) {
      for (const card of cardOwner.tableau) {
        if (card.onGlobalParameterRaised === undefined) {
          continue;
        }
        this.events.withEffect(cardOwner, card, 'global-parameter', () => card.onGlobalParameterRaised?.(cardOwner, raise), {parameter});
      }
    }
  }

  private recordTileMove(move: Omit<TileMoveRecordModel, 'seq'>): void {
    const base = this.gameAge * 100;
    const n = this.tileMoves.filter((m) => m.seq >= base).length;
    this.tileMoves.push({...move, seq: base + Math.min(n, 99)});
    while (this.tileMoves.length > 8) {
      this.tileMoves.shift();
    }
  }

  /**
   * THE OCEAN ADJACENCY BONUS of a placement on `space` — «gain N M€ per
   * adjacent ocean» — paid and logged, the paying neighbours returned as the
   * presentation breakdown (`OceanAdjacencyBonusModel`) or `undefined` when no
   * ocean touches the cell. ONE grant path: the ordinary placement runs it
   * under the `oceanBonus` source and keeps the breakdown as `lastOceanBonus`;
   * an effect that pays the bonus a SECOND time (the enacted Development
   * Craze) runs the same method under its own source, so the rule is never
   * restated.
   */
  public grantOceanAdjacencyBonus(player: IPlayer, space: Space): OceanAdjacencyBonusModel | undefined {
    const {oceans, megacredits, spaceIds} = this.board.oceanAdjacencyBonus(player, space);
    if (megacredits <= 0) {
      return undefined;
    }
    player.stock.add(Resource.MEGACREDITS, megacredits);
    this.log('${0} gained ${1} ${2} from ${3} ocean(s)', (b) => b.player(player).number(megacredits).resource(Resource.MEGACREDITS).number(oceans));
    return {spaceId: space.id, oceanSpaceIds: spaceIds, perOcean: player.oceanBonus, megacredits};
  }

  /**
   * `options.asPlacement`: the bonuses are a PLACEMENT's (`addTile`, Survey Mission's claim) — a chosen standard
   * resource is then announced to every card (`ICard.onStandardResourcePlacementBonus`, upstream 279d4eebb6), as a
   * printed steel / titanium cell is announced through `onTilePlaced`. A re-grant (Jansson, Frontier Town's repeats,
   * an erosion) is not a placement and announces nothing.
   */
  public grantSpaceBonuses(player: IPlayer, space: Space, multiplier: number = 1, options?: {asPlacement?: boolean}): CellBonusPaid {
    const out: CellBonusPaid = {paid: [], cards: 0};
    const onStandardResource = options?.asPlacement === true ?
      // Each card's answer is a recorded REACTION of the placement (`withEffect` — the card-reaction framework tells it,
      // the effects overlay counts it «за партию»), the same trigger as its printed steel / titanium twin in `onTilePlaced`.
      (resource: Resource) => this.triggerForAllCards((p, c) => {
        if (c.onStandardResourcePlacementBonus === undefined) {
          return;
        }
        this.events.withEffect(p, c, 'tile-placed', () => c.onStandardResourcePlacementBonus?.(p, player, space, resource),
          {...(space.tile === undefined ? {} : {tile: space.tile.tileType}), space: space.id});
      }) :
      undefined;
    const bonuses = MultiSet.from(space.bonus);
    bonuses.forEachMultiplicity((printed: number, bonus: SpaceBonus) => {
      // THE ONE PLACE the multiplier applies (`AddTileOptions.printedBonusMultiplier`): a counted bonus is granted
      // once with the whole count (a doubled «card» is ONE draw of 2 — one action, one intake); an OFFER the grant
      // makes once whatever the count (a pay-to-use ocean / temperature / colony, a delegate) is offered once per
      // multiple, so «double» is never silently halved.
      const count = printed * multiplier;
      const repeats = OFFERED_ONCE_SPACE_BONUSES.has(bonus) ? multiplier : 1;
      for (let i = 0; i < repeats; i++) {
        const grant = this.grantSpaceBonus(player, bonus, repeats > 1 ? printed : count, {spaceId: space.id, onStandardResource});
        if (grant.kind === 'stock') {
          out.paid.push({resource: grant.resource as TilePlacementPaidResource, amount: count});
        } else if (grant.kind === 'production') {
          (out.produced ??= []).push({resource: grant.resource as TilePlacementPaidResource, amount: count});
        } else if (grant.kind === 'draw') {
          out.cards += count;
        }
      }
    });
    return out;
  }

  /**
   * A PAY-TO-USE bonus is an OFFER: a bill the player cannot pay when it comes
   * up is skipped and named, never thrown (`skipIfUnaffordable`). The ordinary
   * placement never hits it — the validator charged the cell's transaction —
   * it protects the REPEATED grants (Frontier Town, Jansson, the enacted
   * Development Craze), whose second bill nobody vetted.
   */
  public grantSpaceBonus(player: IPlayer, spaceBonus: SpaceBonus, count: number = 1, source?: SpaceBonusSource): SpaceBonusGrant {
    // A CARD-RESOURCE bonus the field pays (a printed cell, an Ares neighbour's default branch): the cell that sends
    // the units NAMES the prompt (`spaceSource` — the dock reads «КЛЕТКА · бонус размещения», the console lights the
    // cell) and the addition writes the board scene's ONE record (`AddResourcesToCard.boardPayout`), so a silent single
    // holder and an answered pick are both played from the cell, never a bare counter change (TR53 iteration).
    const cardBonus = (resource: CardResource): AddResourcesToCard => {
      const cellOf = (id: SpaceId | undefined) => id === undefined ? undefined : this.board.spaces.find((s) => s.id === id);
      const sender = cellOf(source?.spaceId);
      const placed = source?.placedSpaceId !== undefined ? cellOf(source.placedSpaceId) : sender;
      return new AddResourcesToCard(player, resource, {
        count,
        ...(sender !== undefined ? {
          cause: spaceSource(sender.id, PLACEMENT_BONUS_SOURCE_NAME, sender.bonus),
          fromSpace: sender.id,
          ...(placed !== undefined ? {boardPayout: {space: placed, sender, cause: 'space-bonus' as const}} : {}),
        } : {}),
      });
    };
    // THE CELL THAT PAYS, as a prompt's giver — named by what it prints (the Viking delegate, MSL Curiosity's colony):
    // every surface that asks for this bonus says WHICH cell asked, in one language (`spaceSource`).
    const cellGiver = (): ChoiceContextSource => {
      const id = source?.spaceId ?? source?.placedSpaceId;
      const cell = id === undefined ? undefined : this.board.spaces.find((s) => s.id === id);
      return cell === undefined ? {kind: 'system'} : spaceSource(cell.id, PLACEMENT_BONUS_SOURCE_NAME, cell.bonus);
    };
    switch (spaceBonus) {
    case SpaceBonus.DRAW_CARD:
      player.drawCard(count, {source: {type: 'tile', spaceId: source?.spaceId}});
      return {kind: 'draw'};
    case SpaceBonus.PLANT:
      player.stock.add(Resource.PLANTS, count, {log: true});
      return {kind: 'stock', resource: Resource.PLANTS};
    case SpaceBonus.STEEL:
      player.stock.add(Resource.STEEL, count, {log: true});
      return {kind: 'stock', resource: Resource.STEEL};
    case SpaceBonus.TITANIUM:
      player.stock.add(Resource.TITANIUM, count, {log: true});
      return {kind: 'stock', resource: Resource.TITANIUM};
    case SpaceBonus.HEAT:
      player.stock.add(Resource.HEAT, count, {log: true});
      return {kind: 'stock', resource: Resource.HEAT};
    case SpaceBonus.OCEAN:
      // Hellas special requirements ocean tile. Under a law that REPLACES the ocean (RX35) the purchase is offered
      // at nine oceans too — it buys 1 data, and the cell's dossier said so before the placement.
      if (this.canAddOcean() || ParliamentHandler.divertsTerraforming(player)) {
        // The bill names the cell that asks (the one source plate — MSL Curiosity's shape).
        this.defer(new SelectPaymentDeferred(player, constants.HELLAS_BONUS_OCEAN_COST, {
          title: 'Select how to pay for placement bonus ocean',
          skipIfUnaffordable: 'The ocean placement bonus is skipped — ${0} cannot pay ${1} M€',
          cause: cellGiver(),
        }))
          .andThen(() => {
            this.defer(new PlaceOceanTile(player, {title: 'Select space for ocean from placement bonus'}));
            return undefined;
          });
      }
      return {kind: 'other'};
    case SpaceBonus.MICROBE:
      this.defer(cardBonus(CardResource.MICROBE));
      return {kind: 'other'};
    case SpaceBonus.ANIMAL:
      this.defer(cardBonus(CardResource.ANIMAL));
      return {kind: 'other'};
    case SpaceBonus.DATA:
      this.defer(cardBonus(CardResource.DATA));
      return {kind: 'other'};
    case SpaceBonus.ENERGY_PRODUCTION:
      player.production.add(Resource.ENERGY, count, {log: true});
      return {kind: 'production', resource: Resource.ENERGY};
    case SpaceBonus.SCIENCE:
      this.defer(cardBonus(CardResource.SCIENCE));
      return {kind: 'other'};
    case SpaceBonus.TEMPERATURE_4MC:
      // …and the Vastitas step likewise: the replacing law takes the step the ceiling would refuse.
      if (this.getTemperature() < this.max.temperature || ParliamentHandler.divertsTerraforming(player)) {
        this.defer(new SelectPaymentDeferred(
          player,
          constants.VASTITAS_BOREALIS_NOVA_BONUS_TEMPERATURE_COST,
          {
            title: 'Select how to pay for placement bonus temperature',
            skipIfUnaffordable: 'The temperature placement bonus is skipped — ${0} cannot pay ${1} M€',
            // The bill names the North Pole (both Vastitas Borealis maps print it) — the one source plate.
            cause: cellGiver(),
          }))
          .andThen(() => this.increaseTemperature(player, 1));
      }
      return {kind: 'other'};
    case SpaceBonus.ENERGY:
      player.stock.add(Resource.ENERGY, count, {log: true});
      return {kind: 'stock', resource: Resource.ENERGY};
    case SpaceBonus.ASTEROID:
      this.defer(cardBonus(CardResource.ASTEROID));
      return {kind: 'other'};
    case SpaceBonus.DELEGATE:
      // Vastitas Borealis' Viking 1 / 2: «place a delegate for free from the Reserve (ignore if not playing with
      // Turmoil)». Under Turmoil Redux that reserve feeds the Mars Parliament, so the delegate goes onto a resolution
      // of the voting area — the Parliament's own grant step, the cell naming the giver (it refuses with a named skip
      // when no vote is open or the reserve is empty). MarsBot never reaches here: its covered icons settle in
      // `AutomaTilePlacer` (the owner's Viking house rule).
      if (this.parliament !== undefined) {
        this.defer(new PlaceDelegatesOnResolution(player, count, cellGiver()));
      } else {
        Turmoil.ifTurmoil(this, () => this.defer(new SendDelegateToArea(player, undefined, {count})));
      }
      return {kind: 'other'};
    case SpaceBonus.COLONY:
      this.defer(new SelectPaymentDeferred(
        player,
        constants.TERRA_CIMMERIA_COLONY_COST,
        {
          title: 'Select how to pay for building a colony',
          skipIfUnaffordable: 'The colony placement bonus is skipped — ${0} cannot pay ${1} M€',
          // MSL Curiosity names itself on the bill and on the colony pick it buys — the same giver for both steps.
          cause: cellGiver(),
        }))
        .andThen(() => this.defer(new BuildColony(player, {giver: cellGiver()})));
      return {kind: 'other'};
    case SpaceBonus.STANDARD_RESOURCE:
      // A space has this bonus at most once. If one ever has more, use SelectResources (see Philares).
      // The CELL asks (its giver — the console's source plate «ИСТОЧНИК · клетка [?]»), and the answer is published
      // (`publishCellResourcePayout`) so the chosen unit leaves the cell on every seat's screen.
      player.defer(new SelectResource('Select a standard resource to gain')
        .withGainAmount(1)
        .markChoiceContext({source: cellGiver(), mode: 'reward'})
        .andThen((resource) => {
          player.stock.add(resource, 1, {log: true});
          const cellId = source?.spaceId ?? source?.placedSpaceId;
          if (cellId !== undefined) {
            this.publishCellResourcePayout({spaceId: cellId, color: player.color, resource: resource as TilePlacementPaidResource, amount: 1});
          }
          // `keyof Units` and `Resource` share their string values.
          source?.onStandardResource?.(resource as Resource);
          return undefined;
        }));
      return {kind: 'other'};
    default:
      throw new Error('Unhandled space bonus ' + spaceBonus + '. Report this exact error, please.');
    }
  }

  public addGreenery(
    player: IPlayer, space: Space,
    shouldRaiseOxygen: boolean = true): undefined {
    // THE NET (RX35): a seat under a law that REPLACES the greenery must never reach the seating door outside the
    // World Government's phase — every entry diverts the tile before a cell is asked. If one still does, the rule
    // holds here (the tile is diverted, nothing is seated) and the miss is counted and named (`caughtAtNet`).
    if (this.phase !== Phase.SOLAR && ParliamentHandler.divertsTerraforming(player)) {
      caughtAtNet(this, player, 'greenery');
      ParliamentHandler.divertTerraforming(player, {kind: 'tile', tile: 'greenery', count: 1});
      return undefined;
    }
    this.addTile(player, space, {
      tileType: TileType.GREENERY,
    });
    // Turmoil Greens ruling policy
    PartyHooks.applyGreensRulingPolicy(player, space);
    // Turmoil Redux: a greenery is worth 1 TR of its own (rulebook p.3), in
    // the action phase and in the final placement alike, for every seat.
    ParliamentHandler.onGreeneryPlaced(player);

    if (shouldRaiseOxygen) {
      this.increaseOxygenLevel(player, 1);
    }
    return undefined;
  }

  public addCity(
    player: IPlayer, space: Space,
    cardName: CardName | undefined = undefined): void {
    this.addTile(player, space, {
      tileType: TileType.CITY,
      card: cardName,
    });
  }

  public canAddOcean(): boolean {
    return this.board.getOceanSpaces().length < this.max.oceans;
  }

  public canRemoveOcean(): boolean {
    const count = this.board.getOceanSpaces().length;
    return count > 0 && count < this.max.oceans;
  }

  public addOcean(player: IPlayer, space: Space): void {
    // THE NET (RX35) — see `addGreenery`.
    if (this.phase !== Phase.SOLAR && ParliamentHandler.divertsTerraforming(player)) {
      caughtAtNet(this, player, 'ocean');
      ParliamentHandler.divertTerraforming(player, {kind: 'tile', tile: 'ocean', count: 1});
      return;
    }
    if (this.canAddOcean() === false) {
      return;
    }

    this.addTile(player, space, {tileType: TileType.OCEAN});
    this.maybeLogMarsIsTerraformed();

    if (this.phase !== Phase.SOLAR) {
      TurmoilHandler.onGlobalParameterIncrease(player, GlobalParameter.OCEANS);
      player.onGlobalParameterIncrease(GlobalParameter.OCEANS, 1);
      player.increaseTerraformRating(1, {global: true});
      this.events.recordGlobalParameterChange(player, GlobalParameter.OCEANS, 1);
    }
    AresHandler.ifAres(this, (aresData) => {
      AresHandler.onOceanPlaced(aresData, player);
    });
  }

  /**
   * Lift a tile off the board. With an `actor` the removal is an EVENT
   * (`tile-removed`, journal-visible — the Reds' action, RX33, Kaguya Tech)
   * carrying the Capitals' recount of a removed ocean (PL-141); without one
   * (a test's arrangement) it is the bare mutation it always was.
   *
   * A cell carrying TWO pieces — an ordinary city over a plain ocean (TR44
   * Aquatic Research Station) — gives up the OCEAN alone (the owner's
   * decision 2026-10-13 and the set's FAQ, p. 18: «remove only the ocean at
   * the bottom of the stack, and keep the city in place»): the city, its
   * owner and its stack stay; the ocean count drops by one; the Capitals
   * beside recount. Every removal of the game today names an OCEAN (RX33,
   * the Reds, Dry Deserts) or a cell with one piece, so no other piece of a
   * two-piece cell is ever asked for.
   */
  public removeTile(spaceId: SpaceId, actor?: IPlayer): void {
    const space = this.board.getSpaceOrThrow(spaceId);
    const buried = buriedOceanOf(space);
    const tileType = buried !== undefined ? buried.tileType : space.tile?.tileType;
    const capitalsBefore = tileType !== undefined && OCEAN_TILES.has(tileType) ? capitalAdjacencyVpAround(this.board, [space]) : undefined;
    if (buried !== undefined) {
      liftOcean(space);
    } else {
      space.tile = undefined;
      space.player = undefined;
      delete space.stackHeight;
    }
    if (actor === undefined || tileType === undefined) {
      return;
    }
    const recount = capitalsBefore === undefined ? [] : capitalAdjacencyVpChanges(capitalsBefore, capitalAdjacencyVpAround(this.board, [space]));
    this.logCapitalRecount(recount);
    this.events.recordTileRemoved(actor, space, tileType, recount);
  }

  /**
   * Returns the Player holding this card, or throws.
   */
  public getCardPlayerOrThrow(name: CardName): IPlayer {
    const player = this.getCardPlayerOrUndefined(name);
    if (player === undefined) {
      throw new Error(`No player has played ${name}`);
    }
    return player;
  }

  /**
   * Returns the Player holding this card, or returns undefined.
   */
  public getCardPlayerOrUndefined(name: CardName): IPlayer | undefined {
    return this.players.find((player) => player.tableau.has(name));
  }

  private potentiallyChangeFirstPlayer() {
    for (const player of this.players) {
      // Check cards player has in hand
      for (const card of [...player.preludeCardsInHand, ...player.cardsInHand]) {
        if (card.name === CardName.THE_NEW_SPACE_RACE) {
          this.log(
            '${0} has ${1}, which is played before any other Prelude and makes them first player.',
            (b) => b.player(player).card(card));
          player.playCard(card);
        }
      }
    }
  }

  public getStandardProjects(): ReadonlyArray<IStandardProjectCard> {
    const gameOptions = this.gameOptions;
    return new GameCards(gameOptions)
      .getStandardProjects()
      .filter((card) => {
        switch (card.name) {
        // sell patents is not displayed as a card
        case CardName.SELL_PATENTS_STANDARD_PROJECT:
          return false;
          // For buffer gas, show ONLY IF in solo AND 63TR mode
        case CardName.BUFFER_GAS_STANDARD_PROJECT:
          return this.isSoloMode() && gameOptions.soloTR;
        case CardName.AIR_SCRAPPING_STANDARD_PROJECT:
          return gameOptions.altVenusBoard === false;
        case CardName.AIR_SCRAPPING_STANDARD_PROJECT_VARIANT:
          return gameOptions.altVenusBoard === true;
        case CardName.MOON_HABITAT_STANDARD_PROJECT_VARIANT_2:
        case CardName.MOON_MINE_STANDARD_PROJECT_VARIANT_2:
        case CardName.MOON_ROAD_STANDARD_PROJECT_VARIANT_2:
          return gameOptions.moonStandardProjectVariant === true;
        case CardName.MOON_HABITAT_STANDARD_PROJECT_VARIANT_1:
        case CardName.MOON_MINE_STANDARD_PROJECT_VARIANT_1:
        case CardName.MOON_ROAD_STANDARD_PROJECT_VARIANT_1:
          return gameOptions.moonStandardProjectVariant1 === true;
        case CardName.EXCAVATE_STANDARD_PROJECT:
          return gameOptions.underworldExpansion === true;
        case CardName.COLLUSION_STANDARD_PROJECT:
          return gameOptions.underworldExpansion === true && gameOptions.turmoilExtension === true;
        default:
          return true;
        }
      })
      .sort((a, b) => a.cost - b.cost);
  }

  public log(message: string, f?: (builder: LogMessageBuilder) => void, options?: {reservedFor?: IPlayer, reveal?: RevealLogMeta}) {
    const builder = new LogMessageBuilder(message);
    f?.(builder);
    const logMessage = builder.build();
    logMessage.playerId = options?.reservedFor?.id;
    if (options?.reveal !== undefined) {
      logMessage.reveal = options.reveal;
    }
    // Bridge to the structured stream: attach the active correlation chain so the
    // journal can group action → effect → result without parsing text.
    this.events.stampJournal(logMessage);
    this.gameLog.push(logMessage);
    this.gameAge++;
  }

  public discardForCost(cardCount: 1 | 2, toPlace: TileType) {
    // This method uses drawOrThrow, which means if there are really no more cards, it breaks the game.
    // I predict it will be an exceedingly rare problem.
    if (cardCount === 1) {
      const card = this.projectDeck.drawOrThrow(this);
      this.projectDeck.discard(card);
      this.log('Drew and discarded ${0} to place a ${1}', (b) => b.card(card, {cost: true}).tileType(toPlace));
      return card.cost;
    } else {
      const card1 = this.projectDeck.drawOrThrow(this);
      this.projectDeck.discard(card1);
      const card2 = this.projectDeck.drawOrThrow(this);
      this.projectDeck.discard(card2);
      this.log('Drew and discarded ${0} and ${1} to place a ${2}', (b) => b.card(card1, {cost: true}).card(card2, {cost: true}).tileType(toPlace));
      return card1.cost + card2.cost;
    }
  }

  public expectedPurgeTimeMs(): number {
    if (this.createdTime.getTime() === 0) {
      return 0;
    }
    const days = stringToNumber(process.env.MAX_GAME_DAYS, 10);
    return addDays(this.createdTime, days).getTime();
  }

  public static deserialize(d: SerializedGame): Game {
    const gameOptions = d.gameOptions;
    gameOptions.boardName = normalizeBoardName(gameOptions.boardName);
    if (gameOptions.escapeVelocity !== undefined) {
      gameOptions.escapeVelocity = sanitizeEscapeVelocityOptions(gameOptions.escapeVelocity);
    }
    const players = d.players.map((element) => Player.deserialize(element));
    const first = players.find((player) => player.id === d.first);
    if (first === undefined) {
      throw new Error(`Player ${d.first} not found when rebuilding First Player`);
    }

    const board = GameSetup.deserializeBoard(players, gameOptions, d);

    const rng = new SeededRandom(d.seed, d.currentSeed);

    const projectDeck = ProjectDeck.deserialize(d.projectDeck, rng);
    const corporationDeck = CorporationDeck.deserialize(d.corporationDeck, rng);
    const preludeDeck = PreludeDeck.deserialize(d.preludeDeck, rng);

    const ceoDeck = CeoDeck.deserialize(d.ceoDeck, rng);

    // TODO(kberg): remove ?? generateGameName(...) by 2026-07-01
    const name = d.name ?? generateGameName(UnseededRandom.INSTANCE);
    const game = new Game(d.id, name, players, first, d.activePlayer, d.spectatorId, gameOptions, rng, board, projectDeck, corporationDeck, preludeDeck, ceoDeck, d.tags);
    game.resettable = true;
    game.spectatorId = d.spectatorId;
    game.createdTime = new Date(d.createdTimeMs);

    const milestones: Array<IMilestone> = [];
    d.milestones.forEach((milestoneName) => {
      milestoneName = maybeRenamedMilestone(milestoneName);
      const milestone = milestoneManifest.create(milestoneName);
      if (milestone !== undefined) {
        milestones.push(milestone);
      }
    });

    game.milestones = milestones;
    game.claimedMilestones = deserializeClaimedMilestones(d.claimedMilestones, players, milestones);

    const awards: Array<IAward> = [];
    d.awards.forEach((awardName) => {
      awardName = maybeRenamedAward(awardName);
      const award = awardManifest.create(awardName);
      if (award !== undefined) {
        awards.push(award);
      }
    });

    game.awards = awards;
    game.fundedAwards = deserializeFundedAwards(d.fundedAwards, players, awards);

    if (gameOptions.aresExtension) {
      game.aresData = d.aresData;
    }
    // Reload colonies elements if needed
    if (gameOptions.coloniesExtension) {
      game.colonies = ColonyDeserializer.deserializeAndFilter(d.colonies);
      const colonyDealer = new ColonyDealer(rng, gameOptions);
      colonyDealer.restore(game.colonies);
      game.discardedColonies = colonyDealer.discardedColonies;
    }

    // Reload turmoil elements if needed
    if (d.turmoil && gameOptions.turmoilExtension) {
      game.turmoil = Turmoil.deserialize(d.turmoil, players);
    }

    // Turmoil Redux — an unknown resolution or a newer save version throws
    // (IncompatibleParliamentSaveError): a game whose politics cannot be
    // reconstructed is never played on with an empty slot.
    if (d.parliament !== undefined && gameOptions.turmoilReduxExpansion) {
      game.parliament = Parliament.deserialize(d.parliament, {expansions: gameOptions.expansions, rng: game.rng});
    }

    // Reload moon elements if needed
    if (d.moonData !== undefined && gameOptions.moonExpansion === true) {
      game.moonData = MoonData.deserialize(d.moonData, players);
    }

    if (d.pathfindersData !== undefined && gameOptions.pathfindersExpansion === true) {
      game.pathfindersData = PathfindersData.deserialize(d.pathfindersData);
    }

    if (d.underworldData !== undefined) {
      game.underworldData = d.underworldData;
    }
    if (d.automa !== undefined) {
      game.automa = AutomaState.deserialize(d.automa, gameOptions);
    }
    game.passedPlayers = new Set<PlayerId>(d.passedPlayers);
    game.donePlayers = new Set<PlayerId>(d.donePlayers);
    game.researchedPlayers = new Set<PlayerId>(d.researchedPlayers);

    game.lastSaveId = d.lastSaveId;
    game.clonedGamedId = d.clonedGamedId;
    game.gameAge = d.gameAge;
    game.gameLog = d.gameLog;
    game.events.restore(d.gameEvents, d.eventSeq);
    game.generation = d.generation;
    game.phase = d.phase;
    game.oxygenLevel = d.oxygenLevel;
    game.undoCount = d.undoCount ?? 0;
    game.temperature = d.temperature;
    game.venusScaleLevel = d.venusScaleLevel;
    game.scaleBonusClaims = new Map(d.scaleBonusClaims ?? []);
    game.activePlayer = game.getPlayerById(d.activePlayer);
    game.draftRound = d.draftRound;
    game.initialDraftIteration = d.initialDraftIteration;
    game.someoneHasRemovedOtherPlayersPlants = d.someoneHasRemovedOtherPlayersPlants;
    game.syndicatePirateRaider = d.syndicatePirateRaider;
    game.gagarinBase = d.gagarinBase;
    // TODO(kberg): Remove after 2028-01-01
    // Cathedrals can sit on space colony cities, whose ids used to lack the leading 'c'.
    game.stJosephCathedrals = d.stJosephCathedrals.map((id) => board.spaces.some((space) => space.id === id) ? id : `c${id}` as SpaceId);
    game.nomadSpace = d.nomadSpace;
    game.tradeEmbargo = d.tradeEmbargo ?? false;
    game.beholdTheEmperor = d.beholdTheEmperor ?? false;
    game.globalsPerGeneration = d.globalsPerGeneration;

    // TODO(kberg): Remove this migration code by 2026-08-01
    for (const generation of game.globalsPerGeneration) {
      const asany = generation as any;
      if (asany['moon-logistics']) {
        generation['moon-logistic'] = asany['moon-logistics'];
        delete asany['moon-logistics'];
      }
    }
    game.verminInEffect = d.verminInEffect;
    game.exploitationOfVenusInEffect = d.exploitationOfVenusInEffect;
    // A LOADED TABLE begins a unit no seat takes: whatever the routing below runs before a seat is asked (the work a load
    // queues again by itself) is nobody's action; the action phase's `takeAction` begins its seat's (`actionTaker`).
    game.actionBegins(undefined);

    // Deferred actions are not serialized, but a pending EXTERNAL-DRAW intake
    // is game state — re-derive its mandatory take prompt for every recipient
    // (off-turn included) before the phase dispatch below drives the queue.
    // The cards already left the deck, so nothing is lost or double-drawn.
    ExternalDrawIntake.rebuildPrompts(game);
    // Likewise a COMMITTED political step still owing its input (the Reds'
    // discard after the draw, a chairman seat still to be chosen).
    ParliamentHandler.rebuildPendingPrompts(game);

    // Still in Draft or Research of generation 1 — i.e. some player has not yet
    // played their corporation. MarsBot is EXCLUDED: it never picks/plays a
    // corporation (it builds an action deck instead), so a corporation-less bot
    // would make this proxy read TRUE forever in generation 1 and bounce an
    // already-started game back to gotoInitialResearchPhase() on reload, which
    // prompts nobody (the human already picked) — a RESEARCH-phase deadlock with
    // no waitingFor (both chips read «ГОТОВ»). Guard on human corp-pickers only.
    // THE SOFT GATES: a seat that has not closed the last sitting is asked its confirmation FIRST — before the draft,
    // the research or the World Government's step is restored, each of which leaves that seat to its answer.
    if (game.phase === Phase.END && game.parliament !== undefined) {
      // NOTHING IS ASKED AFTER THE END: a save from before the barrier (`SittingAcks` — the sitting MarsBot's clock
      // ends the game behind) kept a confirmation the finished game can no longer take.
      game.parliament.sittingAcks = undefined;
    }
    if (game.parliament?.phase === undefined) {
      SittingAcks.issuePending(game);
    }
    if (game.phase === Phase.PARLIAMENT && game.parliament?.phase !== undefined) {
      // The Mars Parliament was mid-resolution when the game was saved (a
      // resolution asked a player something): pick the phase up at its
      // persisted step — nothing is paid twice, nothing is re-randomized.
      ParliamentHandler.resumePhase(game, (final) => game.continueAfterParliamentPhase(final));
    } else if (game.phase === Phase.PARLIAMENT && sittingIsBarrier(game.parliament?.sittingAcks)) {
      // The barrier of the game's LAST sitting: its confirmations stand (re-issued above); the last one moves on.
    } else if (game.phase === Phase.PARLIAMENT && game.parliament !== undefined) {
      // THE SITTING IS OVER, AND WHAT FOLLOWS IT HAS NOT SAVED SINCE (`ParliamentPhase.finish` saves at the sitting's
      // end, in its phase): the World Government's step, asked of a first player who closed the sitting early, saves
      // nothing. The live table goes on from that save, and so does a load — the same step, once; the confirmations
      // still owed stand (re-issued above). It fell through to «the action phase»: an ordinary turn in the middle of
      // the generation's end, over a confirmation that stood there (the engine fuzz, FREEZE ZERO stage 5 — seed 90013).
      // (Whether it was the LAST sitting is its own record's; one that named a card since retired is gone, and then
      // the game says it.)
      game.continueAfterParliamentPhase(game.parliament.lastPhase?.final ?? game.gameIsOver());
    } else if (game.phase === Phase.SOLAR && game.parliament?.sittingAcks?.owedWorldStep === true) {
      // The World Government's step is owed to the first player's confirmation — or asked, if it already came.
      game.admitToGeneration(game.first);
    } else if (game.phase === Phase.SOLAR) {
      // THE WORLD GOVERNMENT'S STEP IS A QUESTION OF ITS PHASE — asked again by a load, like a draft's pick and the
      // research buy. A save holds the Solar phase only while that step is asked (the phase is entered and left in
      // one chain otherwise): the sittings save inside it — a seat closing its sitting while the first player still
      // chooses — and a load fell through to «the action phase»: the first player was asked their ordinary turn in
      // the Solar phase and the World Government never acted (the engine fuzz's reload check, FREEZE ZERO stage 5 —
      // seed 90013).
      if (game.gameOptions.solarPhaseOption && !game.marsIsTerraformed()) {
        game.worldGovernmentTerraforming();
      } else {
        game.gotoEndGeneration();
      }
    } else if (game.generation === 1 && players.some((p) => p.isMarsBot !== true &&
        (p.playedCards.filter(isICorporationCard).length < expectedCorporationCount(p) ||
         campaignSetupExtrasOwed(p)))) {
      if (game.phase === Phase.INITIALDRAFTING) {
        switch (game.initialDraftIteration) {
        case 1:
          newInitialDraft(game).restoreDraft();
          break;
        case 2:
          newInitialDraft(game).restoreDraft();
          break;
        case 3:
          newPreludeDraft(game).restoreDraft();
          break;
        case 4:
          newCEOsDraft(game).restoreDraft();
        }
      } else {
        game.gotoInitialResearchPhase();
      }
    } else if (game.phase === Phase.DRAFTING) {
      if (game.automa !== undefined) {
        newAutomaDraft(game).restoreDraft();
      } else {
        newStandardDraft(game).restoreDraft();
      }
    } else if (game.phase === Phase.RESEARCH) {
      // PICKED UP, NEVER RESTARTED — a seat already done stays done, a deal a save kept is not dealt twice, and the
      // bot's action deck is built once. A save of this phase can be taken before its deal (its own, the deal then
      // comes out of the same deck) or after it: the soft gates save mid-research, and a PACED turn of MarsBot saves
      // the game after itself — the next generation's research already dealt, when that turn ended this one. Only the
      // Parliament's tables picked it up until 2026-11-30: on any other, a restart threw the dealt cards away (into no
      // pile), dealt others, and built the bot's deck again.
      // It is SAVED first, what was loaded over itself: a loaded game's `lastSaveId` is the number of the save it came
      // from, a saved one's the next — `GameLoader.restoreGameAt` counts by it. Restarting the phase saved it; the
      // Parliament's tables, which were picked up, did not, and a restore there came back one save late.
      game.save();
      game.runResearchPhase();
    } else if (game.phase === Phase.PRODUCTION) {
      if (game.gameIsOver() && game.isDoneWithFinalProduction()) {
        game.takeNextFinalGreeneryAction();
      }
    } else if (game.phase === Phase.END) {
      // There's nowhere that we need to go for end game.
    } else if (game.activePlayer.isMarsBot) {
      // ACTION phase, but the active player is MarsBot. `takeAction()` is the
      // HUMAN input flow — never valid for the bot: it would hang a dead action
      // menu on the bot (which nothing can submit) AND that stray waitingFor
      // would defeat BotTurnScheduler recovery. Re-drive the bot instead.
      game.resolveBotTurnOnLoad();
    } else {
      // We should be in ACTION phase, let's prompt the active player for actions
      game.activePlayer.takeAction(/* saveBeforeTakingAction */ false);
    }

    if (game.phase === Phase.END) {
      GameLoader.getInstance().mark(game.id);
    }
    return game;
  }

  public logIllegalState(description: string, metadata: {}) {
    const gameMetadata = {
      gameId: this.id,
      lastSaveId: this.lastSaveId,
      logAge: this.gameLog.length,
      currentPlayer: this.activePlayer.id,

      metadata: metadata,
    };
    console.warn('Illegal state: ' + description, JSON.stringify(gameMetadata, null, ' '));
    // …and an `integrity` record of its own (#281): the server's log is read by nobody in the field. The metadata
    // stays in the log above — it may hold a seat's name; the line names the game and its newest save.
    reportServerIntegrity(illegalStateLine(description, {gameId: this.id, lastSaveId: this.lastSaveId, generation: this.generation, phase: this.phase}));
  }

  public getActionCount() {
    return sum(this.players.map((p) => p.actionsTakenThisGame));
  }

  /** WHICH ACTION is running now — the key of «once per action» (`utils/OncePerAction`). See `actionBegins`. */
  public currentAction(): number {
    return this.actionSerial;
  }

  /**
   * WHO TAKES THE ACTION NOW RUNNING — the seat whose `Player.takeAction` began it (its answer, its sub-questions, its
   * deferred tail), or `undefined` while NO SEAT's action runs: from a turn's hand-over (`playerIsFinishedTakingActions`
   * — MarsBot's turn, the phases between two action phases) and from the action phase's opening (MarsBot's
   * Before-Action-Phase box, and what it sets off, which drains at the first seat's turn START, before that seat is
   * asked anything) until a seat's `takeAction` begins its action. The active player is merely whose TURN it is; a
   * card whose text says «an action YOU take» (P63 Suitable Infrastructure) asks this.
   *
   * Identity 0 — a table just MADE, before the engine began any unit (a loaded one begins its own: `deserialize`) —
   * keeps upstream's reading, the active player: the live game never runs an action phase there (it opens through
   * `playerIsFinishedWithResearchPhase`, which begins a unit), and a spec that sets a phase by hand stands there.
   */
  public actionTaker(): IPlayer | undefined {
    return this.actionSerial === 0 ? this.activePlayer : this.actionActor;
  }

  /**
   * AN ACTION BEGINS — `Player.takeAction` calls this (with its seat) once the deferred queue has DRAINED, the moment
   * where the action before is over WITH ITS WHOLE TAIL and the next one is about to be asked (the menu, a prelude, a
   * corporation's first action, a bonus action). Everything that runs until the next such moment is that action's:
   * its answer, the sub-questions it raises, what it defers.
   *
   * A UNIT NO SEAT TAKES begins the same way, with no seat (`actor` undefined): a turn's hand-over, once its tail has
   * drained (`playerIsFinishedTakingActions`), the action phase's opening (`playerIsFinishedWithResearchPhase`) and a
   * loaded table (`deserialize`). What runs there — MarsBot's turn and its box, the work queued ahead of a seat's turn,
   * the phases between — is one unit for «once per action», and nobody's action (`actionTaker`).
   *
   * Never `getActionCount()`, the count of FINISHED actions: it advances when an action is COUNTED, and a turn counts
   * itself at its START (`startActionsForPlayer`), before the work queued ahead of the turn drains in `takeAction` (a
   * MarsBot Before-Action-Phase box's city waking a seat's production). A production raised there was booked as the
   * turn's FIRST action: that action's own production paid nothing, its menu promised nothing — and a game loaded from
   * the save, which forgets the booking, promised and paid it (#380, the engine fuzz's reload check).
   *
   * In memory only, by design: the action phase is saved at an action boundary (`Player.takeAction` saves right after
   * this call; `Game.save` takes no save while the queue holds work a save cannot keep), so what a `OncePerAction`
   * remembers is spent at every such save, and a loaded game — a fresh identity, every card's memory empty — stands
   * where the live one stands. (A restart mid-action replays that action whole: its payout is lost with the rest of it.)
   */
  public actionBegins(actor: IPlayer | undefined): void {
    this.actionSerial++;
    this.actionActor = actor;
  }
}
