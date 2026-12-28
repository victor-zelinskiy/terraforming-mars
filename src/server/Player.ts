import {MaPrice} from '../common/ma/MaPrice';
import * as constants from '../common/constants';
import {PlayerId} from '../common/Types';
import {MILESTONE_COST, REDS_RULING_POLICY_COST} from '../common/constants';
import {ACTION_MENU_FIRST_TITLE, ACTION_MENU_NEXT_TITLE} from '../common/inputs/actionMenuTitles';
import {BonusActionPromptMeta} from '../common/models/PlayerInputModel';
import {PendingBonusGain} from '../common/BonusGain';
import {cardsFromJSON, ceosFromJSON, corporationCardsFromJSON, newCorporationCard, preludesFromJSON} from './createCard';
import {CardName} from '../common/cards/CardName';
import {PlayerTender} from '../common/campaign/tenders';
import {CardType} from '../common/cards/CardType';
import {Color} from '../common/Color';
import {ICorporationCard, isICorporationCard} from './cards/corporation/ICorporationCard';
import {IGame} from './IGame';
import {Game} from './Game';
import {Payment, PaymentOptions, DEFAULT_PAYMENT_VALUES} from '../common/inputs/Payment';
import {SpendableResource, SPENDABLE_RESOURCES, SPENDABLE_CARD_RESOURCES, SpendableCardResource, CARD_FOR_SPENDABLE_RESOURCE, KeptOnCards} from '../common/inputs/Spendable';
import {IAward} from './awards/IAward';
import {ICard, isIActionCard, IActionCard} from './cards/ICard';
import {IMilestone} from './milestones/IMilestone';
import {IProjectCard} from './cards/IProjectCard';
import {InputError} from './inputs/InputError';
import {OrOptions} from './inputs/OrOptions';
import {seatActionEnds} from './inputs/deferredInputBatch';
import {PartyHooks} from './turmoil/parties/PartyHooks';
import {PartyName} from '../common/turmoil/PartyName';
import {Phase} from '../common/Phase';
import {PlayerInput} from './PlayerInput';
import {Resource} from '../common/Resource';
import {CardResource} from '../common/CardResource';
import {SelectCard} from './inputs/SelectCard';
import {SellPatentsStandardProject} from './cards/base/standardProjects/SellPatentsStandardProject';
import {SimpleDeferredAction} from './deferredActions/DeferredAction';
import {Priority} from './deferredActions/Priority';
import {SelectPaymentDeferred} from './deferredActions/SelectPaymentDeferred';
import {SelectProjectCardToPlay} from './inputs/SelectProjectCardToPlay';
import {SelectOption} from './inputs/SelectOption';
import {createMarsSelectSpace} from './boards/marsSelectSpaceHelper';
import {SelfReplicatingRobots} from './cards/promo/SelfReplicatingRobots';
import {SerializedPlayer} from './SerializedPlayer';
import {StormCraftIncorporated} from './cards/colonies/StormCraftIncorporated';
import {Tag} from '../common/cards/Tag';
import {Timer} from '../common/Timer';
import {TurmoilHandler} from './turmoil/TurmoilHandler';
import {AllOptions, DrawCards, DrawOptions} from './deferredActions/DrawCards';
import {Units} from '../common/Units';
import {EventSource, sourceKey} from '../common/events/EventSource';
import {RequirementEasedFact} from '../common/events/EventImpact';
import {RequirementEasingModel} from '../common/models/ArmedPlayEffectModel';
import {requirementEasingOf} from './models/requirementEasing';
import {LogMessageBuilder} from './logs/LogMessageBuilder';
import {CapturedEventContext} from './events/EventRecorder';
import {MoonExpansion} from './moon/MoonExpansion';
import {AresHazards} from './ares/AresHazards';
import {ConvertPlants} from './cards/base/standardActions/ConvertPlants';
import {ConvertHeat, heatConversionMetadata} from './cards/base/standardActions/ConvertHeat';
import {KELVINISTS_POLICY_3} from './turmoil/parties/Kelvinists';
import {GlobalParameter} from '../common/GlobalParameter';
import {LogHelper} from './LogHelper';
import {UndoActionOption} from './inputs/UndoActionOption';
import {Turmoil} from './turmoil/Turmoil';
import {PathfindersExpansion} from './pathfinders/PathfindersExpansion';
import {AutomaCorporations} from './automa/corps/AutomaCorporations';
import {ColoniesHandler} from './colonies/ColoniesHandler';
import {MonsInsurance} from './cards/promo/MonsInsurance';
import {InputResponse} from '../common/inputs/InputResponse';
import {Tags} from './player/Tags';
import {Colonies} from './player/Colonies';
import {Production} from './player/Production';
import {Stock} from './player/Stock';
import {reserveWithPayment} from './player/paymentReserve';
import {getBehaviorExecutor} from './behavior/BehaviorExecutor';
import {CeoExtension} from './CeoExtension';
import {ICeoCard, isCeoCard} from './cards/ceos/ICeoCard';
import {message} from './logs/MessageBuilder';
import {AutomaTargeting} from './automa/AutomaTargeting';
import {calculateVictoryPoints} from './game/calculateVictoryPoints';
import {TRSourceEntry, TRSourceType, VictoryPointsBreakdown} from '../common/game/VictoryPointsBreakdown';
import {ParliamentHandler} from './parliament/ParliamentHandler';
import {withRatingVetoWatch} from './parliament/ratingVetoGate';
import {isEarlySittingAck, isSittingAckPrompt, SittingAcks} from './parliament/SittingAcks';
import {fromToEventSource} from './events/fromToEventSource';
import {oneShotEffectsOf} from './cards/armedPlayEffects';
import {recordRatingSkipped} from './cards/prelude2/preservationProgramSkip';
import {Supercapacitors} from './cards/promo/Supercapacitors';
import {CanAffordOptions, CardAction, CardDrawReveal, CardIntakeSegmentLive, IPlayer, PendingCardIntake, PlayabilityOptions, RevealedCard, RevealQueue, CardDrawSearchOutcome, RequirementBonusEntry, GlobalWaiverProbe, CardCostDiscount, moneyOnlyShare} from './IPlayer';
import {IPreludeCard} from './cards/prelude/IPreludeCard';
import {copyAndClear, inplaceRemove, sum, toName} from '../common/utils/utils';
import {PreludesExpansion} from './preludes/PreludesExpansion';
import {ChooseCards} from './deferredActions/ChooseCards';
import {RemoveResourcesFromCard} from './deferredActions/RemoveResourcesFromCard';
import {UnderworldPlayerData} from '../common/underworld/UnderworldPlayerData';
import {DeltaProjectPlayerModel} from '../common/models/DeltaProjectPlayerModel';
import {DeltaProjectExpansion} from './delta/DeltaProjectExpansion';
import {DeltaProjectInput} from './delta/DeltaProjectInput';
import {CardDrawRevealSource, CardIntakePendingAnswer} from '../common/models/CardDrawRevealModel';
import {ColonyTradeManifestModel} from '../common/models/ColonyTradeManifestModel';
import {RevealResultModel} from '../common/models/RevealResultModel';
import {EnergyHeatConversionModel} from '../common/models/EnergyHeatConversionModel';
import {ProductionHookIncomeModel, ProductionIncomeModel} from '../common/models/ProductionIncomeModel';
import {OceanAdjacencyBonusModel} from '../common/models/OceanAdjacencyBonusModel';
import {PlacementLawPayoutModel} from '../common/models/PlacementLawPayoutModel';
import {TileMoveRewardModel} from '../common/models/TileMoveRewardModel';
import {StartingSetupModel, StartingSetupSnapshot} from '../common/models/StartingSetupModel';
import {UnderworldExpansion} from './underworld/UnderworldExpansion';
import {Counter} from './behavior/Counter';
import {TRSource} from '../common/cards/TRSource';
import {IParty} from './turmoil/parties/IParty';
import {newStandardDraft} from './Draft';
import {Message} from '../common/logs/Message';
import {DiscordId} from './server/auth/discord';
import {AlliedParty} from '../common/turmoil/Types';
import {PlayedCards} from './cards/PlayedCards';
import {From} from './logs/From';
import type {CardResourceBasis} from '../common/events/EventImpact';
import {SelectStandardProjectToPlay} from './inputs/SelectStandardProjectToPlay';
import {ResolutionId} from '../common/parliament/ParliamentTypes';
import {refuseUnanswerableInput, unanswerableInput} from './liveness/UnanswerablePrompt';

const THROW_STATE_ERRORS = Boolean(process.env.THROW_STATE_ERRORS);

// Project an event source onto the TR-source attribution shown in the end-game
// "Cards & effects" breakdown. The card NAME lets the client refine the type
// (prelude / CEO / active) via the manifest, so we stay coarse here.
/** Does the card `armed` names (played last — the table or the replayed events) arm a ONE-PLAY discount right now? */
function armedOneShotDiscount(player: IPlayer, armed: CardName): boolean {
  const card = player.tableau.get(armed) ?? player.removedFromPlayCards.find((c) => c.name === armed);
  return card !== undefined && oneShotEffectsOf(card).some((e) => e.kind === 'discount');
}

function eventSourceToTrAttribution(source: EventSource | undefined): {sourceType: TRSourceType, sourceName: string, sourceCardId?: string} {
  if (source === undefined) {
    return {sourceType: 'other', sourceName: 'Other effect'};
  }
  switch (source.kind) {
  case 'card':
  case 'standardProject':
    return {sourceType: 'card', sourceName: source.card, sourceCardId: source.card};
  case 'corporation':
    return {sourceType: 'corporation', sourceName: source.card, sourceCardId: source.card};
  case 'globalEvent':
    return {sourceType: 'globalEvent', sourceName: source.name};
  case 'party':
    return {sourceType: 'party', sourceName: source.name};
  case 'milestone':
  case 'award':
    return {sourceType: 'other', sourceName: source.name};
  case 'colony':
    return {sourceType: 'other', sourceName: source.name};
  default:
    return {sourceType: 'other', sourceName: 'Other effect'};
  }
}

const DEFAULT_GLOBAL_PARAMETER_STEPS = {
  [GlobalParameter.OCEANS]: 0,
  [GlobalParameter.OXYGEN]: 0,
  [GlobalParameter.TEMPERATURE]: 0,
  [GlobalParameter.VENUS]: 0,
  [GlobalParameter.MOON_HABITAT_RATE]: 0,
  [GlobalParameter.MOON_MINING_RATE]: 0,
  [GlobalParameter.MOON_LOGISTIC_RATE]: 0,
} as const;

/**
 * Process-lifetime prompt serial feed (see Player.waitingForSerial): every
 * prompt ever set in this server process gets a unique, monotonically
 * increasing id, so a REBUILT prompt (game reload, undo restore) can never
 * be mistaken for the one a client captured earlier.
 */
let nextWaitingForSerial = 0;

/**
 * THE SAME CAUSE, structurally (the card-intake law's run merge): two
 * segments of one source fold into one run («Miranda ×2»). Sources are small
 * literals built in one place each, so their serialized form is their identity.
 */
function sameSource(a: CardDrawRevealSource | undefined, b: CardDrawRevealSource | undefined): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

export class Player implements IPlayer {
  public readonly id: PlayerId;
  protected waitingFor?: PlayerInput;
  protected waitingForCb?: () => void;
  /**
   * Identity serial of the current prompt (see IPlayer.waitingForSerial).
   * Fed from a PROCESS-LIFETIME counter, never a per-player one: a game
   * reloaded after cache eviction constructs fresh Player instances, and a
   * per-instance counter restarting at 0 could collide with the serial a
   * client captured before the reload — exactly the divergence this guards.
   * Transient (not serialized); a server restart is covered by the runId gate,
   * which is validated before this is.
   */
  public waitingForSerial: number = 0;
  /** See IPlayer.answersTaken. */
  public answersTaken: number = 0;
  // Analytics correlation scope captured when the prompt was set, restored when
  // the response is processed — so an effect resolved across a player-input
  // boundary (e.g. picking a space → tile placed → a passive fires) stays in the
  // same chain. Transient (not serialized); a save mid-prompt loses it gracefully.
  private waitingForContext?: CapturedEventContext;
  /**
   * ONE-SHOT override for the capture above. `null` means «the next prompt
   * STARTS a chain, it does not continue one» — set by `takeAction` for the
   * action menu, consumed by the very next `setWaitingFor`.
   */
  private waitingForContextOverride?: null;
  public game: IGame;
  public tags: Tags;
  public colonies: Colonies;
  public readonly production: Production;
  public readonly stock: Stock;
  public readonly opponents: ReadonlyArray<IPlayer> = [];
  private _alliedParty: AlliedParty | undefined;

  // Used only during set-up
  public pickedCorporationCard?: ICorporationCard;
  /**
   * Campaign mode (docs/CAMPAIGN_MODE_ARCHITECTURE.md): the immutable campaign
   * seat index of this player — THE identity key for grants/lineage/titles.
   * Set at mission creation by CampaignManager; undefined in ordinary games.
   */
  public campaignSeat?: number;
  /**
   * Campaign mode: project cards carried from the previous mission («Наследие
   * проектов»). PRIVATE — never exposed through shared wire models. Granted to
   * the hand exactly once, with the base corporation play (free of charge).
   */
  public campaignCarriedCards?: Array<CardName>;
  public campaignCarriedGranted: boolean = false;
  /**
   * Campaign mode: HOW MANY merge fees (the Merger prelude's «Then pay
   * 42 M€» — one per ADDITIONAL corporation, every mission) have been
   * charged. Serialized because a fee is a deferred beat of its merge press
   * and the deferred queue never survives a reload — the counter lets
   * recovery re-raise exactly the unpaid ones.
   */
  public campaignMergeFeesPaid: number = 0;
  /** Campaign mode: the merger fee a merge stage could not pay, CARRIED to the next stage's fee — only the last stage's
   *  leftover is waived (`deferMergePayment`, #272). Serialized: the deferred queue never is. */
  public campaignMergeFeeOwed: number = 0;
  /** Campaign mode: the comeback bonus press has been answered (exactly-once). */
  public campaignBonusGranted: boolean = false;
  /**
   * The initial-cards selection completed. Ordinary games infer this from
   * `pickedCorporationCard`, but a FINAL campaign mission has no corporation
   * step, so completion needs its own persisted fact. Set for every game.
   */
  public initialCardSelectionDone: boolean = false;
  // Campaign «Тендеры» (docs/CAMPAIGN_CONCESSIONS_DESIGN.md) — the finale only;
  // every field absent / zero in an ordinary game and on a titles campaign.
  public campaignTenders?: Array<PlayerTender>;
  public campaignTendersCompensated: boolean = false;
  public campaignCarriedPreludes?: Array<CardName>;
  public campaignCarriedPreludesGranted: boolean = false;
  public campaignLineageOverride?: Array<CardName>;
  public campaignStartingHandDiscount: number = 0;

  // Terraforming Rating
  public terraformRating: number = 20;
  /** Every rating step gained since the server loaded the game (not saved) — `BaseStock.gained`'s twin for the rating. */
  public ratingGained: number = 0;
  /** …and every resource its cards have gained, by kind (a card's own counter written outright is not counted here). */
  public readonly cardResourcesGained: Map<CardResource, number> = new Map();
  public hasIncreasedTerraformRatingThisGeneration: boolean = false;
  // TR gained directly from cards / effects (i.e. not from raising a global
  // parameter, whose contribution is tracked in `globalParameterSteps`). Used
  // only for the end-of-game victory-point breakdown by reason.
  public terraformRatingFromCards: number = 0;
  // Per-SOURCE attribution of `terraformRatingFromCards` for the end-game
  // breakdown ("Cards & effects"). Each non-global TR increase records who
  // raised it (the active card/corp/effect scope, or an explicit attribution).
  // Σ amount === terraformRatingFromCards. Serialized so old in-progress games
  // keep their detail; pre-feature saves simply have an empty list.
  public terraformRatingSources: Array<TRSourceEntry> = [];


  // Resource values — the player's OWN value of one unit (the base plus the
  // cards that raise it: Advanced Alloys and its kin), serialized as such.
  // ONLY the accessors below read them (`getSteelValue` / `getTitaniumValue`):
  // the enacted resolution's value bonus (Metal Research) is added THERE, on
  // the read, and is never written into these fields — a law that wrote them
  // would have to be remembered, undone and re-done on a reload. A raw read of
  // a field anywhere else silently loses the law (`spendableMegacredits` once did).
  private titaniumValue: number = 3;
  private steelValue: number = 2;
  // Helion
  public canUseHeatAsMegaCredits: boolean = false;
  // Martian Lumber Corp
  public canUsePlantsAsMegacredits: boolean = false;
  // Luna Trade Federation
  public canUseTitaniumAsMegacredits: boolean = false;

  // This generation / this round
  public actionsTakenThisRound: number = 0;
  /**
   * BONUS ACTIONS still owed — actions a card granted OUTSIDE the normal turn
   * structure («Фора» / Head Start: «immediately take 2 actions», taken during
   * the PRELUDES phase, before the rest of the player's preludes).
   *
   * A DEDICATED counter, deliberately not `actionsTakenThisRound`. That counter
   * is already overloaded in this engine — playing a prelude increments it
   * (`incrementActionsTaken` inside the prelude callback in `takeAction`) — so
   * the original implementation, which asked `actionsTakenThisRound < 2`, gave
   * the player ONE bonus action when Head Start was their first prelude and
   * ZERO when it was their second. This counter is decremented by exactly one
   * thing (a bonus action finishing) and read by exactly one thing (whether the
   * next prompt is a bonus action menu), so neither meaning can pollute the
   * other.
   */
  public bonusActions: number = 0;
  /** How many bonus actions the current batch granted — the `N of M` readout
   *  the client shows. Cleared with the batch. */
  public bonusActionsGranted: number = 0;
  /** The card that granted the current bonus-action batch (prompt marker +
   *  status readout). Cleared with the batch. */
  public bonusActionSource: CardName | undefined;
  /**
   * GAINS granted alongside the bonus actions whose TIMING the player chooses
   * (Head Start's official text: the steel and the M€ may be received before
   * or after the two actions — and the M€ amount depends on the hand size AT
   * CLAIM TIME, which is the strategic point of choosing). Claimable on any
   * bonus-window prompt without spending an action; whatever is left when the
   * last bonus action resolves is granted automatically — the gains are
   * mandatory, only their order is a choice. Serialized.
   */
  public pendingBonusGains: Array<PendingBonusGain> = [];
  /**
   * Transient: the answered bonus-window option was a GAIN CLAIM, not an
   * action — the loop re-presents the menu without spending anything. Set and
   * consumed within one input cycle, never serialized (the
   * `pendingPlacementCancelled` pattern).
   */
  public bonusGainTaken: boolean = false;
  // Transient: set when the player CANCELS a pending, not-yet-committed placement
  // (a pay-on-commit standard project). The action loop reads it once to re-present
  // the action menu WITHOUT counting the action, then clears it. Never persists
  // across saves — it is set + consumed within a single input cycle.
  public pendingPlacementCancelled: boolean = false;
  public actionsThisGeneration: Set<CardName> = new Set();
  public lastCardPlayed: CardName | undefined;
  /** The LAW's armed waiver (RX36 Live Experiments) — see `IPlayer.armedLawWaiver`. */
  public armedLawWaiver: ResolutionId | undefined = undefined;
  public pendingInitialActions: Array<ICorporationCard> = [];
  /**
   * THE START's DEFERRED CARD PAYMENT IS STILL OWED (`playCorporationCard`'s `deferCardPayment`): set when the «pay for
   * the cards you bought» beat is queued behind the corporation's own effects, cleared by the payment itself. The
   * client's pre-payment window reads it — between the corporation's play and the bill, the server may ask other
   * things first (a solo table's colony pick), and the bought cards stay withheld until they are PAID. Transient by
   * design (never serialized): a reloaded game reads the live prompt alone, as before.
   */
  public cardPaymentOwed: {megacredits: number, cards: number} | undefined = undefined;

  // Cards
  public dealtCorporationCards: Array<ICorporationCard> = [];
  public dealtPreludeCards: Array<IPreludeCard> = [];
  public dealtCeoCards: Array<ICeoCard> = [];
  public dealtProjectCards: Array<IProjectCard> = [];
  public cardsInHand: Array<IProjectCard> = [];
  public preludeCardsInHand: Array<IPreludeCard> = [];
  public ceoCardsInHand: Set<ICeoCard> = new Set();
  // Transient "you drew cards" reveal queue — NOT serialized (see serialize()).
  public cardDrawReveals: Array<CardDrawReveal> = [];
  private nextCardDrawRevealId = 1;
  // Transient: an empty NAMED search waiting for the batch its action's next draw opens (`holdEmptySearch`).
  private heldEmptySearches: Array<{actionId: number, segment: CardIntakeSegmentLive}> = [];
  // External-draw intakes awaiting the mandatory take — SERIALIZED game state
  // (the cards already left the deck). See deferredActions/ExternalDrawIntake.
  public pendingCardIntakes: Array<PendingCardIntake> = [];
  // Transient result of the most recent reveal/deck-check action (self-only,
  // cleared at the start of the next input). See IPlayer.lastReveal.
  public lastReveal: RevealResultModel | undefined = undefined;
  // Transient snapshot of the energy→heat conversion that happened in this
  // player's production phase (self-only, cleared at the start of the next
  // input). See IPlayer.energyHeatConversion.
  public energyHeatConversion: EnergyHeatConversionModel | undefined = undefined;
  // Transient RECORD of the production phase that just paid this player (TR61 —
  // «ДОХОД — СОБЫТИЕ»): self-only, cleared at the start of the next input. See
  // IPlayer.productionIncome.
  public productionIncome: ProductionIncomeModel | undefined = undefined;
  // Transient snapshot of the ocean-adjacency M€ this player just earned by
  // placing next to oceans — names the paying neighbours (self-only, cleared at
  // the start of the next input). See IPlayer.lastOceanBonus.
  public lastOceanBonus: OceanAdjacencyBonusModel | undefined = undefined;
  // Transient snapshot of what the ENACTED LAW paid on a placement (self-only,
  // cleared at the start of the next input). See IPlayer.lastPlacementLawPayout.
  public lastPlacementLawPayout: PlacementLawPayoutModel | undefined = undefined;
  // Transient (NOT serialized): what a TILE MOVE paid beyond the cell (the move's
  // rating + the table's measured answer), cleared at the start of the next
  // input. See IPlayer.lastTileMoveReward.
  public lastTileMoveReward: TileMoveRewardModel | undefined = undefined;
  // Transient snapshot of the start-of-game corporation setup (starting bonuses
  // + card payment) over the pre-corp baseline (self-only, cleared at the start
  // of the next input). Drives the premium start flow's explicit reveal stages.
  // See IPlayer.startingSetup / StartingSetupModel.
  public startingSetup: StartingSetupModel | undefined = undefined;
  // Transient atomic reward manifest of this player's most recent colony trade
  // (self-only). NOT cleared in process() — a batched trade replays several
  // inputs through it before the response is built; the next trade overwrites
  // it and the client de-duplicates by tradeId. See IPlayer.colonyTradeManifest.
  public colonyTradeManifest: ColonyTradeManifestModel | undefined = undefined;
  public playedCards: PlayedCards = new PlayedCards();
  public draftedCards: Array<IProjectCard> = [];
  public draftHand: Array<IProjectCard> = [];
  /**
   * THE RESEARCH DEAL waiting for its buy (`drawResearch` → `askResearch`):
   * the cards stay HERE, serialized, until the purchase answers — a seat
   * dealt while it still reads the last sitting (the soft gates) is asked
   * later, and a save in between must neither lose nor re-deal them.
   */
  public researchHand: Array<IProjectCard> = [];
  /**
   * The BASE price of buying one card to hand: 3 M€, replaced by the
   * corporation that redefines it (Polyphemos 5, Terralabs 1). This is the
   * SERIALIZED half of the price — see the derived {@link cardCost}.
   */
  public baseCardCost: number = constants.CARD_COST;
  public needsToDraft?: boolean;

  public timer: Timer = Timer.newInstance();
  public autopass = false;

  // Turmoil
  public turmoilPolicyActionUsed: boolean = false;
  public politicalAgendasActionUsedCount: number = 0;

  public oceanBonus: number = constants.OCEAN_BONUS;

  // Custom cards
  // PoliticalAgendas Scientists P41
  public hasTurmoilScienceTagBonus: boolean = false;
  // Ecoline
  public plantsNeededForGreenery: number = 8;
  // Lawsuit
  public removingPlayers: Array<PlayerId> = [];
  // Warmonger
  public warmongerCards: number = 0;
  // For Playwrights and Odyssey.
  // removedFromPlayCards is a bit of a misname: it holds replayed events, so their
  // 'next card' discounts still apply. It is never cleared; stale entries are
  // harmless because those discounts only apply while lastCardPlayed matches.
  public removedFromPlayCards: Array<IProjectCard> = [];
  public preservationProgram = false;
  public trThisGeneration = 0;
  public underworldData: UnderworldPlayerData = UnderworldExpansion.initializePlayer();
  public deltaProjectData?: DeltaProjectPlayerModel;
  public standardProjectsThisGeneration: Set<CardName> = new Set();
  /**
   * FAST MODE (`gameOptions.fastModeOption`): patent sales this player made
   * this generation — the option caps the sale at ONE per generation per
   * player. Kept apart from `standardProjectsThisGeneration`, which excludes
   * Sell Patents by contract (Underworld's Standard Technology / Labor
   * Trafficking read it). Counted in every game; the cap reads it only in
   * fast mode. Cleared with the production phase.
   */
  public patentSalesThisGeneration = 0;
  public temporaryGlobalParameterRequirementBonus = 0;
  public temporaryGlobalRequirementWaiver: GlobalWaiverProbe | undefined = undefined;

  // The number of actions a player can take this round.
  // It's almost always 2, but certain cards can change this value (Mars Maths, Tool with the First Order)
  public availableActionsThisRound = 2;

  public withinDeflectionZone = false;

  /** True for the MarsBot (Automa) seat. Set by AutomaSetup.createBotPlayer / deserialize. */
  public isMarsBot: boolean = false;

  // Stats
  public actionsTakenThisGame: number = 0;
  public victoryPointsByGeneration: Array<number> = [];
  public totalDelegatesPlaced: number = 0;
  public globalParameterSteps: Record<GlobalParameter, number> = {...DEFAULT_GLOBAL_PARAMETER_STEPS};

  public user?: DiscordId;

  public get megaCredits(): number {
    return this.stock.megacredits;
  }

  public get steel(): number {
    return this.stock.steel;
  }

  public get titanium(): number {
    return this.stock.titanium;
  }

  public get plants(): number {
    return this.stock.plants;
  }

  public get energy(): number {
    return this.stock.energy;
  }
  public get heat(): number {
    return this.stock.heat;
  }

  public get alliedParty(): AlliedParty | undefined {
    return this._alliedParty;
  }

  public set megaCredits(megacredits: number) {
    this.stock.megacredits = megacredits;
  }

  public set steel(steel: number) {
    this.stock.steel = steel;
  }

  public set titanium(titanium: number) {
    this.stock.titanium = titanium;
  }

  public set plants(plants: number) {
    this.stock.plants = plants;
  }

  public set energy(energy: number) {
    this.stock.energy = energy;
  }

  public set heat(heat: number) {
    this.stock.heat = heat;
  }

  public setAlliedParty(p: IParty) {
    this._alliedParty = {
      partyName: p.name,
      agenda: {
        bonusId: p.bonuses[0].id,
        policyId: p.policies[0].id,
      },
    };
    const alliedPolicy = this.game.turmoil?.getPartyByName(p.name).policies.find((t) => t.id === p.policies[0].id);

    alliedPolicy?.onPolicyStartForPlayer?.(this);
  }

  constructor(
    public name: string,
    public color: Color,
    public beginner: boolean,
    public handicap: number = 0,
    id: PlayerId) {
    this.id = id;
    // This seems pretty bad. The game will be set before the Player is actually
    // used, and if that doesn't happen, well, it's a worthy error.
    // The alterantive, to make game type Game | undefined, will cause compilation
    // issues throughout the app.
    // Ideally the right thing is to invert how players and games get created.
    // But one thing at a time.
    this.game = undefined as unknown as Game;
    this.tags = new Tags(this);
    this.colonies = new Colonies(this);
    this.production = new Production(this);
    this.stock = new Stock(this);
  }

  public setup(game: IGame) {
    this.game = game;
    (this.opponents as Array<IPlayer>).push(...game.players.filter((p) => p !== this));
  }

  public tearDown() {
    this.game = undefined as unknown as Game;
  }

  /**
   * @deprecated use |playedCards|.
   */
  public get tableau(): PlayedCards {
    return this.playedCards;
  }

  /**
   * What ONE titanium buys, in M€: the player's own value (the field — the
   * base plus the cards that raise it) PLUS the enacted resolution's bonus,
   * read at the query (Metal Research: +1 while the law stands; 0 otherwise,
   * for MarsBot, for a seat outside the parliament). THE ONE READER of the
   * field for a price: `payingAmount`, the affordability check, the model
   * and every card that reads a value stand on this.
   */
  public getTitaniumValue(): number {
    return this.titaniumValue + ParliamentHandler.resourceValueBonus(this, Resource.TITANIUM);
  }

  public increaseTitaniumValue(): void {
    this.titaniumValue++;
  }

  public decreaseTitaniumValue(): void {
    if (this.titaniumValue > 0) {
      this.titaniumValue--;
    }
  }

  public getSelfReplicatingRobotsTargetCards(): Array<IProjectCard> {
    const selfReplicatingRobots = this.tableau.get(CardName.SELF_REPLICATING_ROBOTS);
    if (selfReplicatingRobots instanceof SelfReplicatingRobots) {
      return selfReplicatingRobots.targetCards;
    }
    return [];
  }

  /** What ONE steel buys, in M€ — the field plus the enacted resolution's bonus, as `getTitaniumValue`. */
  public getSteelValue(): number {
    return this.steelValue + ParliamentHandler.resourceValueBonus(this, Resource.STEEL);
  }

  public increaseSteelValue(): void {
    this.steelValue++;
  }

  public decreaseSteelValue(): void {
    if (this.steelValue > 0) {
      this.steelValue--;
    }
  }

  public increaseTerraformRating(steps: number = 1, opts: {log?: boolean, from?: From, global?: boolean, trAttribution?: {sourceType: TRSourceType, sourceName: string, sourceCardId?: string}} = {}) {
    // TURMOIL REDUX RX42 UNMI VETO — THE ONE GATE OF THE ONE FUNNEL: a seat first by rating under the standing law
    // gains NO rating — this whole event, refused before anything of the funnel runs (no `trThisGeneration`, no
    // «raised this generation», no `tr-changed`, no Greens' M€, no reactor). The law journals the loss with its
    // magnitude under its own scope; the scale step / tile / bonus that carried the rating already happened upstream.
    // Every caller of the game goes through here and not one is touched (`ratingVetoGate.ts`).
    if (steps > 0 && ParliamentHandler.vetoRating(this, {steps, global: opts.global === true})) {
      return;
    }
    const inActionPhase = this.game.phase === Phase.ACTION;
    const isFirstTrThisGeneration = this.trThisGeneration === 0;
    if (inActionPhase) {
      this.trThisGeneration += steps;
    }
    if (this.preservationProgram === true && inActionPhase && isFirstTrThisGeneration) {
      steps--;
      this.preservationProgram = false;
      // P57: the skipped step NAMES itself (invariant 4) — the log line, the `effect-skipped` fact and the reaction's
      // `skip` impact, under the card's own effect scope (`preservationProgramSkip.ts`); the preview family promised
      // exactly this step struck (`models/skippedRating.ts`).
      recordRatingSkipped(this);
      if (steps === 0) {
        return;
      }
    }
    const raiseRating = () => {
      // The seats first by rating may change with this raise — the veto's watch names who entered / left (RX42).
      withRatingVetoWatch(this, () => {
        this.terraformRating += steps;
        this.ratingGained += steps;
      });
      this.hasIncreasedTerraformRatingThisGeneration = true;
      // `global` increases are already attributed via `globalParameterSteps`;
      // everything else is direct card / effect TR (for the score breakdown).
      if (opts.global !== true) {
        this.terraformRatingFromCards += steps;
        if (steps !== 0) {
          // Attribute to an explicit source, else the active scope (the card/corp/
          // effect currently executing), else "other". Σ amount stays === the
          // `terraformRatingFromCards` accumulator.
          const attr = opts.trAttribution ??
            eventSourceToTrAttribution(opts.from !== undefined ? fromToEventSource(opts.from, this.color) : this.game?.events?.currentSource());
          this.terraformRatingSources.push({...attr, amount: steps, generation: this.game.generation});
        }
      }

      if (opts.log === true) {
        // `${2}` is a premium TR (РТ) icon token. Reuses the shared resource-gain
        // templates ('${0} gained ${1} ${2}' / '… because of ${3}') so no new
        // i18n key is needed — only the icon differs from a stock-resource gain.
        if (opts.from !== undefined) {
          const from = opts.from;
          this.game.log('${0} gained ${1} ${2} because of ${3}', (b) => b.player(this).number(steps).tr().from(from));
        } else {
          this.game.log('${0} gained ${1} ${2}', (b) => b.player(this).number(steps).tr());
        }
      }
      this.game?.events?.recordTrDelta(this, steps, opts.from);
      // Turmoil Redux: the Greens' passive (+2 M€ per step) and the chairman quest.
      ParliamentHandler.onTerraformRatingGained(this, steps);
      for (const cardOwner of this.game.playersInGenerationOrder) {
        for (const card of cardOwner.tableau) {
          if (card.onIncreaseTerraformRatingByAnyPlayer === undefined) {
            continue;
          }
          // Wrapped like every sibling any-player fan-out (Game's tile hooks):
          // a foreign OWNER's payout must record as THEIR effect inside this
          // action's chain, never as the actor's own gain — that is what lets
          // the owner's client lead with «вы получили» and name the source.
          const events = this.game?.events;
          if (events !== undefined) {
            events.withEffect(cardOwner, card, 'tr-increase', () => card.onIncreaseTerraformRatingByAnyPlayer?.(cardOwner, this, steps));
          } else {
            card.onIncreaseTerraformRatingByAnyPlayer(cardOwner, this, steps);
          }
        }
      }
      // MarsBot holds no tableau — its CORPORATION may answer its own rating (CF7 Lotus Innovations), once per raise.
      if (this.isMarsBot === true && steps > 0) {
        AutomaCorporations.onBotTerraformRatingRaised(this.game, steps);
      }
    };

    if (PartyHooks.reds01PolicyInEffect(this)) {
      if (!this.canAfford(REDS_RULING_POLICY_COST * steps)) {
        // Cannot pay Reds, will not increase TR
        return;
      }
      this.game.defer(
        new SelectPaymentDeferred(this, REDS_RULING_POLICY_COST * steps, {title: 'Select how to pay for TR increase'}),
        Priority.COST)
        .andThen(raiseRating);
    } else {
      raiseRating();
    }
  }

  public decreaseTerraformRating(steps: number = 1, opts: {log?: boolean} = {}) {
    // A LOWERING is never vetoed (the law says «gain») — but it moves the seats first by rating: a seat that falls
    // out of the top leaves the veto, and the watch names it (RX42).
    withRatingVetoWatch(this, () => {
      this.terraformRating -= steps;
    });
    // The loss is always written to the journal (TR70 — a price the player must see named); a bare corporation spec
    // instantiates a player with no game, so the game is asked like the recorder below.
    if (opts.log === true) {
      this.game?.log('${0} lost ${1} TR', (b) => b.player(this).number(steps));
    }
    this.game?.events?.recordTrDelta(this, -steps);
  }

  public setTerraformRating(value: number) {
    return this.terraformRating = value;
  }

  public getVictoryPoints(): VictoryPointsBreakdown {
    return calculateVictoryPoints(this);
  }

  public plantsAreProtected(): boolean {
    return this.withinDeflectionZone ||
      this.playedCards.has(CardName.PROTECTED_HABITATS) ||
      this.playedCards.has(CardName.ASTEROID_DEFLECTION_SYSTEM);
  }

  public alloysAreProtected(): boolean {
    return this.playedCards.has(CardName.LUNAR_SECURITY_STATIONS);
  }

  public isProtected(resource: Resource) {
    switch (resource) {
    case Resource.PLANTS:
      return this.plantsAreProtected();
    case Resource.STEEL:
    case Resource.TITANIUM:
      return this.alloysAreProtected();
    }
    return false;
  }

  /**
   * EVERY printed protection in the game is worded against SOMEBODY ELSE —
   * «Your plants, animals and microbes are protected from removal BY OTHER
   * PLAYERS» (Protected Habitats / Asteroid Deflection System), «OPPONENTS may
   * not remove your steel or titanium» (Lunar Security Stations), «OPPONENTS
   * may not remove your basic resource production» (Private Security). So a
   * loss a player causes THEMSELVES is never protected: a global «every player
   * loses 2 plants» card hits its own caster, and «remove up to N plants from
   * any player» may still be aimed at yourself.
   *
   * This is the ONE place that pairing lives for stock removals; the card
   * targeting path (`RemoveResourcesFromCard`) already encodes the same rule
   * by only consulting Protected Habitats on the opponents branch.
   */
  public isProtectedFrom(resource: Resource, attacker: IPlayer): boolean {
    return attacker !== this && this.isProtected(resource);
  }

  /**
   * Botanical Experience — «PLAYERS may remove your plants, but you only lose
   * half, rounded up». Same scope as the protections above: the halving is a
   * defence against another player, so a self-inflicted loss is taken whole.
   */
  public losesHalfFrom(attacker: IPlayer): boolean {
    return attacker !== this && this.tableau.has(CardName.BOTANICAL_EXPERIENCE);
  }

  public canHaveProductionReduced(resource: Resource, minQuantity: number, attacker: IPlayer) {
    // MarsBot's "production" is the mapped track position — reducible while the
    // tracker can regress that far (a track at 0 is not a valid target).
    if (this.isMarsBot) {
      return AutomaTargeting.botCanHaveProductionReduced(this.game, resource, minQuantity);
    }
    const reducable = this.production[resource] + (resource === Resource.MEGACREDITS ? 5 : 0);
    if (reducable < minQuantity) {
      return false;
    }

    // BOTH protections are worded «OPPONENTS may not reduce your production»
    // (Lunar Security Stations / Private Security), so neither can stop the
    // owner from targeting THEMSELVES — which several «decrease any player's
    // production» cards legitimately offer.
    if (attacker !== this) {
      if (resource === Resource.STEEL || resource === Resource.TITANIUM) {
        if (this.alloysAreProtected()) {
          return false;
        }
      }
      // The pathfindersExpansion test is just an optimization for non-Pathfinders games.
      if (this.playedCards.has(CardName.PRIVATE_SECURITY)) {
        return false;
      }
    }
    return true;
  }

  public maybeBlockAttack(perpetrator: IPlayer, msg: Message | string, cb: (proceed: boolean) => PlayerInput | undefined): void {
    this.defer(
      UnderworldExpansion.maybeBlockAttack(this, perpetrator, msg, cb),
      Priority.MAYBE_BLOCK_ATTACK);
  }

  public attack(perpetrator: IPlayer, resource: Resource, count: number, options?: {log?: boolean, stealing?: boolean}): void {
    if (count === 0) {
      return;
    }
    if (count < 0) {
      throw new Error('Unexpected attack count is less than 0 ' + count);
    }
    // Remove/steal against MarsBot hits its M€ supply as the matching resource
    // type (rulebook p.4) — Colonies storage resources of the real type first
    // (Adding Expansions p.5). One guard covers every stock attack.
    if (this.isMarsBot) {
      AutomaTargeting.removeFromBot(this, perpetrator, resource, count, options);
      return;
    }
    const msg = message('Lose ${0} ${1}', (b) => b.number(count).string(resource));
    this.maybeBlockAttack(perpetrator, msg, (proceed) => {
      if (proceed) {
        if (options?.stealing) {
          this.stock.steal(resource, count, perpetrator, {log: options?.log});
        } else {
          this.stock.deduct(resource, count, {log: options?.log, from: {player: perpetrator}});
        }
      }
      return undefined;
    });
  }

  public resolveInsurance() {
    const monsInsuranceOwner = this.game.monsInsuranceOwner;
    if (monsInsuranceOwner !== undefined && monsInsuranceOwner !== this) {
      const monsInsurance = <MonsInsurance>monsInsuranceOwner.tableau.get(CardName.MONS_INSURANCE);
      monsInsurance.payDebt(monsInsuranceOwner, this);
    }
  }

  public resolveInsuranceInSoloGame() {
    const monsInsurance = <MonsInsurance> this.tableau.get(CardName.MONS_INSURANCE);
    monsInsurance?.payDebt(this, undefined);
  }

  public getColoniesCount() {
    // THE ONE reading of «each colony you have» — the behavior counter and the parliament's counted term read it too.
    return ColoniesHandler.coloniesOf(this.game, this).length;
  }

  /**
   * Return the number of events played by this player.
   *
   * When playing Pharmacy Union, if the card is discarded, then it sits in the event pile.
   * That's why it's included below. The FAQ describes how this applies to things like the
   * Legend Milestone, Media Archives, and NOT Media Group.
   */
  public getPlayedEventsCount(): number {
    let count = this.playedCards.eventCount;
    if (this.tableau.get(CardName.PHARMACY_UNION)?.isDisabled) {
      count++;
    }
    return count;
  }

  public getGlobalParameterRequirementBonus(parameter: GlobalParameter): number {
    // The SUM of the one breakdown — the two readings can never disagree.
    return this.requirementBonusBreakdown(parameter).reduce((sum, entry) => sum + entry.steps, 0);
  }

  public requirementBonusBreakdown(parameter: GlobalParameter): Array<RequirementBonusEntry> {
    const out: Array<RequirementBonusEntry> = [];
    if (this.temporaryGlobalParameterRequirementBonus !== 0) {
      out.push({source: {kind: 'system'}, steps: this.temporaryGlobalParameterRequirementBonus, oneShot: true});
    }
    for (const card of this.tableau) {
      const steps = card.getGlobalParameterRequirementBonus(this, parameter);
      if (steps !== 0) {
        out.push({
          source: {kind: card.type === CardType.CORPORATION ? 'corporation' : 'card', card: card.name, owner: this.color},
          steps,
          oneShot: card.globalParameterRequirementBonus?.nextCardOnly === true,
        });
      }
    }

    // PoliticalAgendas Scientists P2 hook
    if (PartyHooks.shouldApplyPolicy(this, PartyName.SCIENTISTS, 'sp02')) {
      out.push({source: {kind: 'party', name: PartyName.SCIENTISTS, owner: this.color}, steps: 2, oneShot: false});
    }

    const underworld = UnderworldExpansion.getGlobalParameterRequirementBonus(this, parameter);
    if (underworld !== 0) {
      out.push({source: {kind: 'system'}, steps: underworld, oneShot: false});
    }
    return out;
  }

  public globalRequirementWaiver(parameter: GlobalParameter): EventSource | undefined {
    const probe = this.temporaryGlobalRequirementWaiver;
    if (probe !== undefined) {
      return typeof probe === 'string' ?
        {kind: 'card', card: probe, owner: this.color} :
        {kind: 'resolution', id: probe.resolution, owner: this.color};
    }
    // THE LAW'S PAID WAIVER (RX36 Live Experiments) — read before the table: it
    // is the one the player bought for THIS play. Beside an armed card waiver
    // (TR49) both are spent by the same play; the law is named.
    if (this.armedLawWaiver !== undefined) {
      return {kind: 'resolution', id: this.armedLawWaiver, owner: this.color};
    }
    // The table, and the replayed events beside it (Playwrights) — the same
    // two places the price breakdown asks for a one-play discount.
    for (const card of [...this.tableau, ...this.removedFromPlayCards]) {
      if (card.waivesGlobalRequirements?.(this, parameter) === true) {
        return {kind: card.type === CardType.CORPORATION ? 'corporation' : 'card', card: card.name, owner: this.color};
      }
    }
    return undefined;
  }

  public partyRequirementWaiver(): EventSource | undefined {
    // The same two places as the global waiver (Backroom Deal TR70 — the party family's waiver). A STANDING waiver
    // (TR83 The Deimos Group) is named FIRST, whatever the table's order: it lifts the requirement every play, so it IS
    // the reason; an armed one-play waiver beside it is spent by the next card anyway (TR49 — needed or not).
    const cards = [...this.tableau, ...this.removedFromPlayCards];
    const standing = cards.filter((card) => card.partyRequirementWaiver !== undefined && card.partyRequirementWaiver.nextCardOnly !== true);
    for (const card of [...standing, ...cards]) {
      if (card.waivesPartyRequirements?.(this) === true) {
        return {kind: card.type === CardType.CORPORATION ? 'corporation' : 'card', card: card.name, owner: this.color};
      }
    }
    return undefined;
  }

  /**
   * The play's own record of WHO let it through (TR49 class): one
   * `requirement-eased` event per modifier of a requirement met ONLY thanks to
   * it, and a detail line under «played» (like «saved N M€ playing with X»).
   */
  private recordRequirementEasing(card: IProjectCard, eased: ReadonlyArray<RequirementEasingModel>): void {
    const bySource = new Map<string, {source: EventSource, fact: RequirementEasedFact & {requirements: Array<RequirementEasedFact['requirements'][number]>}}>();
    for (const easing of eased) {
      for (const share of easing.sources) {
        const key = sourceKey(share.source);
        let entry = bySource.get(key);
        if (entry === undefined) {
          entry = {source: share.source, fact: {kind: share.kind, oneShot: share.oneShot, requirements: []}};
          if (share.steps !== undefined) {
            entry.fact.steps = share.steps;
          }
          if (share.via !== undefined) {
            entry.fact.via = share.via;
          }
          bySource.set(key, entry);
        }
        entry.fact.requirements.push({
          type: easing.type,
          ...(easing.parameter !== undefined ? {parameter: easing.parameter} : {}),
          ...(easing.party !== undefined ? {party: easing.party} : {}),
          max: easing.max, printed: easing.printed, effective: easing.effective,
        });
      }
    }
    for (const {source, fact} of bySource.values()) {
      this.game.events?.recordRequirementEased(this, source, card.name, fact);
      const name = (b: LogMessageBuilder) => {
        if (source.kind === 'card' || source.kind === 'corporation') {
          b.cardName(source.card);
        } else if (source.kind === 'party') {
          b.partyName(source.name);
        } else if (source.kind === 'resolution') {
          // A LAW's waiver (RX36 Live Experiments) — the resolution's own chip.
          b.resolution(source.id);
        }
      };
      if (source.kind !== 'card' && source.kind !== 'corporation' && source.kind !== 'party' && source.kind !== 'resolution') {
        continue;
      }
      if (fact.kind === 'waive') {
        // A PARTY requirement lifted (TR70) is its own line — the global waiver's words would name the wrong family.
        const party = fact.requirements.every((r) => r.party !== undefined);
        this.game.log(party ?
          '${0} ignored the party requirement of ${1} thanks to ${2}' :
          '${0} ignored the global requirements of ${1} thanks to ${2}', (b) => {
          b.player(this).card(card);
          name(b);
        });
        continue;
      }
      if (fact.kind === 'ally') {
        // A PARTY requirement met THROUGH an alliance's partner (TR62) — the partner and the card that made the pair.
        const via = fact.via;
        for (const requirement of fact.requirements) {
          const party = requirement.party;
          if (party === undefined || via === undefined) {
            continue;
          }
          this.game.log('${0} met the ${1} party requirement of ${2} through the alliance with ${3} (${4})', (b) => {
            b.player(this).partyName(party).card(card).partyName(via);
            name(b);
          });
        }
        continue;
      }
      for (const requirement of fact.requirements) {
        const effective = requirement.effective;
        const parameter = requirement.parameter;
        if (effective === 'waived' || effective === 'allied' || parameter === undefined) {
          continue;
        }
        this.game.log('${0} met the ${1} requirement of ${2} thanks to ${3}: ${4} → ${5}', (b) => {
          b.player(this).globalParameter(parameter).card(card);
          name(b);
          b.number(requirement.printed).number(effective);
        });
      }
    }
  }

  public onGlobalParameterIncrease(parameter: GlobalParameter, steps: number): void {
    // Tracks this player's contributition to global parmeters for end-of-game reporting.
    this.globalParameterSteps[parameter] += steps;
  }

  public removeResourceFrom(card: ICard, count: number = 1, options?: {removingPlayer? : IPlayer, log?: boolean}): void {
    const removingPlayer = options?.removingPlayer;
    if (card.resourceCount) {
      const amountRemoved = Math.min(card.resourceCount, count);
      if (amountRemoved === 0) {
        return;
      }
      card.resourceCount -= amountRemoved;

      if (removingPlayer !== undefined && removingPlayer !== this) {
        this.resolveInsurance();
      }

      if (options?.log ?? true) {
        this.game.log('${0} removed ${1} resource(s) from ${2}\'s ${3}', (b) =>
          b.player(options?.removingPlayer ?? this)
            .number(amountRemoved)
            .player(this)
            .card(card));
      }

      // `from` carries the ATTACKER on a foreign removal — the rescue that
      // keeps a cross-player card-resource theft (Predators, Virus, Air Raid)
      // recorded even if the action scope was lost across an input boundary,
      // mirroring recordResourceDelta's crossPlayerAttack exception.
      this.game?.events?.recordCardResourceDelta(this, card, -amountRemoved,
        removingPlayer !== undefined && removingPlayer !== this ? {player: removingPlayer} : undefined);

      // Lawsuit hook
      if (removingPlayer !== undefined && removingPlayer !== this && this.removingPlayers.includes(removingPlayer.id) === false) {
        this.removingPlayers.push(removingPlayer.id);
      }
      // Vermin hook (1 of 2)
      if (card.name === CardName.VERMIN) {
        this.game.verminInEffect = card.resourceCount >= 10;
      }
    }
  }

  public addResourceTo(card: ICard, options: number | {qty?: number, log: boolean, logZero?: boolean, from?: From, basis?: CardResourceBasis} = 1): void {
    const count = typeof(options) === 'number' ? options : (options.qty ?? 1);

    if (card.resourceCount !== undefined) {
      card.resourceCount += count;
      if (count > 0 && card.resourceType !== undefined) {
        const holder = this.tableau.has(card.name) ? this : this.game?.getCardPlayerOrUndefined(card.name) ?? this;
        holder.cardResourcesGained.set(card.resourceType, (holder.cardResourcesGained.get(card.resourceType) ?? 0) + count);
      }
    }

    if (typeof(options) !== 'number' && options.log === true) {
      if (options.logZero === true || count !== 0) {
        LogHelper.logAddResource(this, card, count, options.from);
      }
    }

    this.game?.events?.recordCardResourceDelta(this, card, count,
      typeof(options) !== 'number' ? options.from : undefined,
      typeof(options) !== 'number' ? options.basis : undefined);
    // Turmoil Redux: the chairman quest (resources added to cards).
    ParliamentHandler.onCardResourceAdded(this, card, count);

    if (count > 0) {
      const events = this.game?.events;
      for (const playedCard of this.tableau) {
        if (playedCard.onResourceAdded === undefined) {
          continue;
        }
        // Wrap in a passive-effect scope (mirrors onCardPlayed/onTilePlaced/…) so the
        // hook's gains (TopsoilContract +1 M€ per microbe, MeatIndustry +2 M€ per
        // animal) are attributed to the effect card and surface in the effects overlay
        // instead of reading as "never triggered". The hook is synchronous.
        if (events !== undefined) {
          events.withEffect(this, playedCard, 'resource-added', () => playedCard.onResourceAdded?.(this, card, count));
        } else {
          playedCard.onResourceAdded(this, card, count);
        }
      }
    }

    // Vermin hook (2 of 2)
    if (card.name === CardName.VERMIN) {
      const wasInEffect = this.game.verminInEffect;
      this.game.verminInEffect = card.resourceCount >= 10;
      // The threshold was JUST crossed — from now on every player loses 1 VP per
      // city at scoring. Root a 'vp-pressure' journal event so the premium
      // notification system can warn each player honestly (VP is scored at game
      // end, so this is a "VP pressure" signal, not a literal mid-game VP loss).
      if (wasInEffect === false && this.game.verminInEffect === true) {
        const events = this.game.events;
        events.beginAction(this, {kind: 'card', card: CardName.VERMIN, owner: this.color}, {category: 'vp-pressure'});
        try {
          this.game.log('${0} reached 10 animals on ${1}: each player now loses 1 VP per city', (b) =>
            b.player(this).card(card));
        } finally {
          events.endScope();
        }
      }
    }
  }

  public getCardsWithResources(resource?: CardResource): Array<ICard> {
    let result = this.tableau.filter((card) => card.resourceType !== undefined && card.resourceCount && card.resourceCount > 0);

    if (resource !== undefined) {
      result = result.filter((card) => card.resourceType === resource);
    }

    return result;
  }

  public getResourceCards(resource?: CardResource): Array<ICard> {
    let result = this.tableau.filter((card) => card.resourceType !== undefined);

    if (resource !== undefined) {
      result = result.filter((card) => card.resourceType === resource || card.resourceType === CardResource.WARE);
    }

    return result;
  }

  public getResourceCount(resource: CardResource): number {
    return sum(this.getCardsWithResources(resource).map((card) => card.resourceCount));
  }

  public getPlayableActionCards(): Array<ICard & IActionCard> {
    const result: Array<ICard & IActionCard> = [];
    for (const card of this.tableau) {
      if (isIActionCard(card) && !this.actionsThisGeneration.has(card.name) && !isCeoCard(card)) {
        if (card.canAct(this)) {
          result.push(card);
        }
      }
    }
    return result;
  }

  public runProductionPhase(): void {
    this.actionsThisGeneration.clear();
    this.removingPlayers = [];
    this.standardProjectsThisGeneration.clear();
    this.patentSalesThisGeneration = 0;
    if (this.deltaProjectData !== undefined) {
      // The global "Гидросеть" track action is once per generation.
      this.deltaProjectData.usedThisGeneration = false;
    }

    this.turmoilPolicyActionUsed = false;
    this.politicalAgendasActionUsedCount = 0;
    // THE INCOME IS AN EVENT (TR61 — «ДОХОД — СОБЫТИЕ»). The whole phase runs
    // under ONE journal root (`production-phase-income`, category `production`)
    // so the journal groups it, the aggregates read the income per generation
    // and the console's generation scene plays the seat's own record — the
    // conversion, the rating's M€ and every production value go through the
    // stock chokepoints under that scope (the Logging law: a direct field
    // mutation bypasses the event recorder). Supercapacitors DEFERS its half:
    // the deferred action carries the captured scope, so its conversion and
    // the income it then pays join the same chain.
    const events = this.game?.events;
    const rootId = events?.beginProductionPhase(this);
    this.productionIncome = {
      generation: this.game.generation, correlationId: rootId ?? 0, income: {...Units.EMPTY}, rating: 0, conversion: 0,
    };
    try {
      this.game.log('${0} received the production income of generation ${1}', (b) => b.player(this).number(this.game.generation));
      if (this.playedCards.has(CardName.SUPERCAPACITORS)) {
        Supercapacitors.onProduction(this);
      } else {
        this.convertEnergyToHeat(this.energy);
        this.finishProductionPhase();
      }
    } finally {
      events?.endScope();
    }
  }

  public convertEnergyToHeat(amount: number): void {
    if (amount <= 0) {
      return;
    }
    // Snapshot the conversion for the premium paired transition animation
    // BEFORE mutating the stocks. The client can't derive the amount itself —
    // the production income (added in finishProductionPhase right after)
    // muddies both counters. Unset when there's nothing to convert.
    this.energyHeatConversion = {
      amount,
      energyBefore: this.energy,
      heatBefore: this.heat,
      generation: this.game.generation,
    };
    if (this.productionIncome !== undefined) {
      this.productionIncome = {...this.productionIncome, conversion: amount};
    }
    this.game.log('${0} converted ${1} units of energy to heat', (b) => b.player(this).number(amount));
    // Its own line of the phase's chain: the energy leaves, the heat arrives — recorded, never logged twice.
    const move = () => {
      this.stock.deduct(Resource.ENERGY, amount);
      this.stock.add(Resource.HEAT, amount);
    };
    const events = this.game?.events;
    if (events !== undefined) {
      events.withSource({kind: 'production', part: 'conversion'}, move);
    } else {
      move();
    }
  }

  public finishProductionPhase() {
    const events = this.game?.events;
    const production = this.production;
    const rating = this.terraformRating;
    // THE RATING'S OWN LINE, paid FIRST: a negative M€ production can then never
    // deduct past what the rating has just paid (the one order under which the
    // two lines are both honest and the stock never goes negative).
    const payRating = () => this.stock.add(Resource.MEGACREDITS, rating);
    if (events !== undefined) {
      events.withSource({kind: 'production', part: 'rating'}, payRating);
    } else {
      payRating();
    }
    // The production VALUES, each its own delta under the phase's source (a zero adds nothing and records nothing).
    this.stock.add(Resource.MEGACREDITS, production.megacredits);
    this.stock.add(Resource.STEEL, production.steel);
    this.stock.add(Resource.TITANIUM, production.titanium);
    this.stock.add(Resource.PLANTS, production.plants);
    this.stock.add(Resource.ENERGY, production.energy);
    this.stock.add(Resource.HEAT, production.heat);
    // THE RECORD — rebuilt here whatever stood before: Supercapacitors' half runs inside the player's OWN input,
    // whose `process` has just consumed the record the phase opened with (the one-shot law), so the root and the
    // conversion are re-read from the live scope and the conversion snapshot rather than carried.
    const prior = this.productionIncome;
    this.productionIncome = {
      generation: this.game.generation,
      correlationId: prior?.correlationId ?? events?.captureContext()?.rootId ?? 0,
      conversion: prior?.conversion ??
        (this.energyHeatConversion?.generation === this.game.generation ? this.energyHeatConversion.amount : 0),
      rating,
      income: {
        megacredits: production.megacredits, steel: production.steel, titanium: production.titanium,
        plants: production.plants, energy: production.energy, heat: production.heat,
      },
    };

    // A card's own hook pays INSIDE the phase under its own source (Pristar's 6 M€): the record names what each one
    // moved on this seat's stock, measured around the call — the scene's promise then holds the whole M€ row instead
    // of refusing the wave for a payment it was never told about (TR61 · PL-607).
    const hooks: Array<ProductionHookIncomeModel> = [];
    for (const card of this.tableau) {
      if (card.onProductionPhase === undefined) {
        continue;
      }
      const before = this.stock.asUnits();
      const storeBefore = card.resourceCount;
      const vpBefore = card.resourceType === undefined ? 0 : card.getVictoryPoints(this);
      // Under its OWN effect scope (CN — «СРАБАТЫВАНИЕ КАРТЫ»): the card-reaction record names the card that paid, and
      // the console rises it beside the rail with its tokens born on its printed effect — the journal's income group
      // keeps the hook as a child of the phase root.
      if (events === undefined) {
        card.onProductionPhase(this);
      } else {
        events.withEffect(this, card, 'production-phase', () => card.onProductionPhase?.(this));
      }
      const after = this.stock.asUnits();
      const income = Units.of({});
      let moved = false;
      for (const key of Units.keys) {
        income[key] = after[key] - before[key];
        moved = moved || income[key] !== 0;
      }
      const stored = card.resourceCount - storeBefore;
      const cardResources = card.resourceType !== undefined && stored > 0 ?
        {resource: card.resourceType, amount: stored, vp: card.getVictoryPoints(this) - vpBefore} : undefined;
      if (moved || cardResources !== undefined) {
        hooks.push({card: card.name, income, ...(cardResources === undefined ? {} : {cardResources})});
      }
    }
    if (hooks.length > 0 && this.productionIncome !== undefined) {
      this.productionIncome = {...this.productionIncome, hooks};
    }

    // Turn off CEO OPG actions that were activated this generation
    for (const card of this.playedCards) {
      if (isCeoCard(card)) {
        card.opgActionIsActive = false;
      }
    }
  }

  /**
   * ../..return {number} the number of avaialble megacredits. Which is just a shorthand for megacredits,
   * plus any units of heat available thanks to Helion (and Stormcraft, by proxy).
   */
  public spendableMegacredits(): number {
    let total = this.megaCredits;
    if (this.canUseHeatAsMegaCredits) {
      total += this.availableHeat();
    }
    if (this.canUseTitaniumAsMegacredits) {
      // THE ACCESSOR, never the field: the affordability check must agree
      // with the price `payingAmount` charges — under a law that raises the
      // value (Metal Research) a raw read here said «cannot afford» for a
      // payment the price function accepted.
      total += this.titanium * (this.getTitaniumValue() - 1);
    }
    return total;
  }

  public runResearchPhase(): void {
    this.drawResearch();
    this.askResearch();
  }

  /**
   * THE RESEARCH DEAL, apart from its question (the soft gates): every seat
   * is dealt at the phase's start in seat order (the RNG's order); the buy is
   * asked by `askResearch` — at once, or on the seat's confirmation of the
   * last sitting.
   */
  public drawResearch(): void {
    if (!this.game.gameOptions.draftVariant || this.game.isSoloMode()) {
      this.researchHand = newStandardDraft(this.game).draw(this);
      this.draftedCards = [];
    } else {
      this.researchHand = copyAndClear(this.draftedCards);
    }
  }

  /** Ask the research buy over the dealt cards (`researchHand`, emptied by the answer). */
  public askResearch(): void {
    // If there are 4 cards to choose from, choose 4. If there are 5 because of Mars maths or Luna Project Office,
    // choose 4. If there are fewer cards because of an exhausted draw pile, draw whatever is available.
    let selectable = this.researchHand.length;
    if (this.playedCards.has(CardName.MARS_MATHS) && !this.playedCards.has(CardName.LUNA_PROJECT_OFFICE)) {
      selectable = Math.min(selectable, 4);
    }

    // The deal itself — the corruption swap below edits it in place, so a save keeps what is on offer now.
    const cards = this.researchHand;

    const chooseCardsToBuy = () => {
      // TODO(kberg): Using .execute to rely on directly calling setWaitingFor is not great.
      // It's because all players is drafting at the same time. Once again, the server isn't ideal
      // when it comes to handling multiple players at once.
      const action = new ChooseCards(this, cards, {paying: true, keepMax: selectable}).execute();

      // ChooseCards.execute returns an action with an andThen set. That means
      // this has to wrap it around and do clever things.
      // Fortunately it's callback returns void, so this doesn't have to pass
      // something back another PlayerInput.
      const saved = action.cb;
      action.cb = ((response) => {
        saved(response);
        this.researchHand = [];
        this.game.playerIsFinishedWithResearchPhase(this);
        return undefined;
      });
      return action;
    };

    if (this.game.underworldDraftEnabled &&
      this.underworldData.corruption > 0 &&
      cards.length >= 2 &&
      this.game.projectDeck.size() >= 2) {
      // Player may spend 1 corruption to discard 2 cards and draw 2 cards.
      const options = new OrOptions();
      options.options.push(chooseCardsToBuy());
      options.options.push(new SelectCard('Spend 1 corruption to replace 2 cards', 'Spend Corruption', cards, {min: 2, max: 2}).andThen((discards) => {
        this.game.projectDeck.discard(...discards);
        UnderworldExpansion.loseCorruption(this, 1, {log: true});
        for (const discard of discards) {
          inplaceRemove(cards, discard);
        }
        // Drawing from the top to maintain seeds.
        cards.push(...this.game.projectDeck.drawN(this.game, 2, 'top'));
        this.setPhaseQuestion(chooseCardsToBuy());

        return undefined;
      }));
      this.setPhaseQuestion(options);
    } else {
      this.setPhaseQuestion(chooseCardsToBuy());
    }
  }

  /**
   * THE price of buying ONE card to hand — the single authoritative answer for
   * every buy-to-hand flow (`ChooseCards`' affordability + charge, the initial
   * corporation purchase, and `PublicPlayerModel.cardCost`, which is what both
   * the desktop and the console UI show). Note this is the RESEARCH/draft
   * purchase price and has nothing to do with {@link getCardCost}, the cost of
   * PLAYING a project card.
   *
   * `baseCardCost` (3 M€, or the corporation's replacement) minus every
   * permanent modifier a card in the tableau declares, floored at 0 — the same
   * shape as `getCardCostBreakdown`, so a modifier can never turn a purchase
   * into income. Deriving it (rather than mutating a stored number) is what
   * makes a reload, an undo or a clone impossible to double-apply: the
   * serialized state carries only the base.
   */
  public get cardCost(): number {
    let cost = this.baseCardCost;
    for (const playedCard of this.tableau) {
      cost -= playedCard.getCardPurchaseDiscount?.(this) ?? 0;
    }
    return Math.max(cost, 0);
  }

  /** The cards behind a non-default {@link cardCost} — see `IPlayer.cardCostSources`. */
  public get cardCostSources(): ReadonlyArray<CardName> {
    const sources: Array<CardName> = [];
    for (const corporation of this.playedCards.corporations()) {
      if (corporation.cardCost !== undefined && corporation.cardCost !== constants.CARD_COST) {
        sources.push(corporation.name);
      }
    }
    for (const playedCard of this.tableau) {
      if ((playedCard.getCardPurchaseDiscount?.(this) ?? 0) !== 0) {
        sources.push(playedCard.name);
      }
    }
    return sources;
  }

  public getCardCost(card: IProjectCard): number {
    return this.getCardCostBreakdown(card).final;
  }

  /**
   * The same computation as {@link getCardCost} (identical result) but it also
   * itemizes WHICH source gave WHICH discount, so the analytics layer can
   * record per-source `discount-applied` events ("Earth Catapult saved 2 M€").
   * Discount amounts are the nominal per-source offers (not capped against the
   * 0-floor); `final` is the actual cost. A line whose offer the 0-floor cut
   * also carries `saved` — the floor is spent in the breakdown's own order
   * (the colonies' cardless remainder first, then the lines as listed).
   */
  public getCardCostBreakdown(card: IProjectCard): {base: number; final: number; discounts: Array<CardCostDiscount>} {
    const discounts: Array<CardCostDiscount> = [];
    let cost = card.cost;
    cost -= this.colonies.cardDiscount;

    for (const playedCard of this.tableau) {
      const d = playedCard.getCardDiscount?.(this, card) ?? 0;
      if (d > 0) {
        discounts.push({source: {kind: playedCard.type === CardType.CORPORATION ? 'corporation' : 'card', card: playedCard.name, owner: this.color}, amount: d});
      }
      cost -= d;
    }

    // Playwrights hook
    this.removedFromPlayCards.forEach((removedFromPlayCard) => {
      if (removedFromPlayCard.getCardDiscount !== undefined) {
        const d = removedFromPlayCard.getCardDiscount(this, card);
        if (d > 0) {
          discounts.push({source: {kind: 'card', card: removedFromPlayCard.name, owner: this.color}, amount: d});
        }
        cost -= d;
      }
    });

    // Party policies (Unity P4: space tags cost 2 M€ less) — the policy says how
    // much; the breakdown still NAMES the party so the payment head and the
    // journal can itemize it.
    const partyDiscount = TurmoilHandler.getCardDiscount(this, card);
    if (partyDiscount > 0) {
      cost -= partyDiscount;
      discounts.push({source: {kind: 'party', name: PartyName.UNITY}, amount: partyDiscount});
    }

    // Turmoil Redux: the ENACTED RESOLUTION's discount (Heat Capture's 3 M€
    // off a Building tag) — the same seam the party policy above uses, and
    // itemized under the LAW's own source, never the cardless remainder: a
    // price that fell for no named reason is a silent loss of the explanation.
    const law = ParliamentHandler.cardDiscount(this, card);
    if (law !== undefined) {
      cost -= law.amount;
      discounts.push({source: {kind: 'resolution', id: law.resolution, owner: this.color}, amount: law.amount});
    }

    // The 0-floor: what each line REALLY took off the price. The cardless remainder (colonies) is spent first, the
    // STANDING lines next, a ONE-PLAY line (TR49 class — Indentured Workers' «next card −8», armed while its card was
    // played last) LAST: the rule spends it with the next play whatever it saves (the rest is lost), so its honest
    // share is what it adds BEYOND the standing ones — a price they already took to 0 spends it for nothing.
    const armed = this.lastCardPlayed;
    const oneShot = (d: CardCostDiscount) => armed !== undefined && (d.source.kind === 'card' || d.source.kind === 'corporation') &&
      d.source.card === armed && armedOneShotDiscount(this, armed);
    let room = Math.max(0, card.cost - this.colonies.cardDiscount);
    for (const d of [...discounts.filter((d) => !oneShot(d)), ...discounts.filter(oneShot)]) {
      const taken = Math.min(d.amount, room);
      room -= taken;
      if (taken < d.amount) {
        d.saved = taken;
      }
    }
    return {base: card.cost, final: Math.max(cost, 0), discounts};
  }

  /**
   * WHICH alternative payment sources THIS card accepts — the one rule the
   * play prompt, the payment check and the effect forecast's «Скидки и
   * оплата» group all read (public so the forecast never re-derives it).
   */
  public paymentOptionsForCard(card: IProjectCard): PaymentOptions {
    return {
      heat: this.canUseHeatAsMegaCredits,
      steel: this.lastCardPlayed === CardName.LAST_RESORT_INGENUITY || card.tags.includes(Tag.BUILDING),
      plants: card.tags.includes(Tag.BUILDING) && this.playedCards.has(CardName.MARTIAN_LUMBER_CORP),
      titanium: this.lastCardPlayed === CardName.LAST_RESORT_INGENUITY || card.tags.includes(Tag.SPACE),
      lunaTradeFederationTitanium: this.canUseTitaniumAsMegacredits,
      seeds: card.tags.includes(Tag.PLANT) || card.name === CardName.GREENERY_STANDARD_PROJECT,
      floaters: card.tags.includes(Tag.VENUS),
      microbes: card.tags.includes(Tag.PLANT),
      lunaArchivesScience: card.tags.includes(Tag.MOON),
      spireScience: card.type === CardType.STANDARD_PROJECT,
      auroraiData: card.type === CardType.STANDARD_PROJECT,
      graphene: card.tags.includes(Tag.CITY) || card.tags.includes(Tag.SPACE),
      kuiperAsteroids: card.name === CardName.AQUIFER_STANDARD_PROJECT || card.name === CardName.ASTEROID_STANDARD_PROJECT,
      // Modular Floodgates steel IS steel («counts as on your player board»),
      // so it is usable EXACTLY where ordinary steel is — same condition, by
      // reference to the line above, never a second reading of the rule.
      floodgateSteel: this.lastCardPlayed === CardName.LAST_RESORT_INGENUITY || card.tags.includes(Tag.BUILDING),
      // EVA Mechs (TR09): «when playing a Space tag» — the printed condition and
      // nothing else. Not Last Resort Ingenuity (its text names steel and
      // titanium), not standard projects, not a deferred bill.
      mechs: card.tags.includes(Tag.SPACE),
      // Construction Mechs (TR17): «when playing a Building or City tag» — the
      // printed condition and nothing else (the same exclusions as EVA Mechs).
      // A Space+Building card opens BOTH mech units, each paid off its own card.
      constructionMechs: card.tags.includes(Tag.BUILDING) || card.tags.includes(Tag.CITY),
      // Supercomputer (TR48): «when playing Science cards» — a PRINTED Science
      // tag and nothing else: a wild tag does not make a card a Science card,
      // and a standard project, a deferred bill, a colony fee or a card's
      // action is no «playing a Science card».
      supercomputerData: card.tags.includes(Tag.SCIENCE),
      // Arwind Inc. (TR78): «when playing a Space tag» — a PRINTED Space tag and nothing else (EVA Mechs' reading): a
      // wild tag, a standard project, a bill, a colony fee or a card's action is no «playing a Space tag».
      arwindFighters: card.tags.includes(Tag.SPACE),
    };
  }

  public checkPaymentAndPlayCard(selectedCard: IProjectCard, payment: Payment, cardAction: CardAction = 'add') {
    const cardCost = this.getCardCost(selectedCard);

    const reserved = MoonExpansion.adjustedReserveCosts(this, selectedCard);

    if (!this.canSpend(payment, reserved)) {
      throw new InputError('You do not have that many resources to spend');
    }

    // THE CARD's OWN PRICE IN A RESOURCE IT IS BEING PAID WITH (Stratospheric Birds' floater, Soil Enrichment's
    // microbe): spending the last of it on the cost leaves nothing for the card's effect. This is the RULES saying no
    // to a payment the wire model cannot refuse by itself — a refusal (`InputError`: the route answers 400 with these
    // words, the seat keeps its question), never a failure of the server (a plain `Error` was a 500 and a report —
    // the engine fuzz, seed 2078100179: «an answer made the engine throw»).
    // ONE rule for every such card, the one the page was told (`keptOnCards`): nobody offers a payment this refuses.
    const keptOnCards = this.keptOnCards(selectedCard);
    if (SPENDABLE_CARD_RESOURCES.some((unit) => payment[unit] > this.getSpendable(unit) - (keptOnCards[unit] ?? 0))) {
      const resource = (selectedCard.takesOffACard?.resource ?? '').toLowerCase();
      throw new InputError(`Cannot spend all ${resource === 'data' ? resource : resource + 's'} to play ${selectedCard.name}`);
    }

    // TODO(kberg): Move this.paymentOptionsForCard to a parameter.
    const totalToPay = this.payingAmount(payment, this.paymentOptionsForCard(selectedCard));

    if (totalToPay < cardCost) {
      throw new InputError('Did not spend enough to pay for card');
    }

    // (Before anything is taken: the tile's cell and the Reds' tax are paid after the card, out of what this leaves.)
    if (!this.playStandsAfter(selectedCard, payment)) {
      throw new InputError('Not enough money left for what this play still has to pay');
    }

    const deductCardResources = (amt: number | undefined, cardName: CardName) => {
      if (amt !== undefined && amt > 0) {
        const card = this.playedCards.get(cardName);
        if (card) {
          this.removeResourceFrom(card, amt, {log: true});
        }
      }
    };
    deductCardResources(selectedCard.additionalProjectCosts?.aeronGenomicsResources, CardName.AERON_GENOMICS);
    deductCardResources(selectedCard.additionalProjectCosts?.thinkTankResources, CardName.THINK_TANK);

    return this.playCard(selectedCard, payment, cardAction);
  }

  public resourcesOnCard(name: CardName): number {
    return this.playedCards.get(name)?.resourceCount ?? 0;
  }

  public keptOnCards(card: IProjectCard): KeptOnCards {
    const price = card.takesOffACard;
    if (price === undefined || (price.from === 'all' && this.game.isSoloMode())) {
      return {}; // (Alone at the table, «any player's card» is the neutral opponent's, which always gives.)
    }
    const kept: Partial<Record<SpendableCardResource, number>> = {};
    for (const unit of SPENDABLE_CARD_RESOURCES) {
      const bank = this.tableau.get(CARD_FOR_SPENDABLE_RESOURCE[unit]);
      if (bank === undefined || bank.resourceType !== price.resource || bank.resourceCount < price.count) {
        continue;
      }
      if (!RemoveResourcesFromCard.hasTarget(this, price.resource, price.from, price.count, bank)) {
        kept[unit] = price.count;
      }
    }
    return kept;
  }

  public getSpendable(SpendableResource: SpendableCardResource): number {
    return this.resourcesOnCard(CARD_FOR_SPENDABLE_RESOURCE[SpendableResource]);
  }

  public pay(payment: Payment) {
    const standardUnits = Units.of({
      megacredits: payment.megacredits,
      steel: payment.steel,
      titanium: payment.titanium,
      plants: payment.plants,
    });

    this.stock.deductUnits(standardUnits);

    if (payment.heat > 0) {
      this.defer(this.spendHeat(payment.heat));
      // Helion-style "use heat as M€" (`canUseHeatAsMegaCredits`): attribute the M€
      // value the heat substituted to the granting card as a passive-effect saving.
      // Heat is spent via the stock path above, NOT the card-resource payment path
      // (`removeResourcesOnCard`) that records the other substitution effects, so
      // without this the effects overlay shows the ability as never-triggered.
      const heatAsMcSource = this.playedCards.get(CardName.HELION) ?? this.playedCards.get(CardName.INDUSTRIAL_COMPLEX);
      if (heatAsMcSource !== undefined) {
        this.game?.events?.recordHeatAsPayment(this, heatAsMcSource, payment.heat);
      }
    }

    const removeResourcesOnCard = (name: CardName, count: number, valuePerUnit: number) => {
      if (count === 0) {
        return;
      }
      const card = this.playedCards.get(name);
      if (card === undefined) {
        throw new Error('Card ' + name + ' not found');
      }
      // TODO(kberg): I suggest not logging this. Or do something fuller.
      this.removeResourceFrom(card, count, {log: true});
      // Record the spent card resource as a passive-effect M€ saving attributed to
      // the source card, so the effects overlay can show "used as payment" + value.
      this.game?.events?.recordResourceAsPayment(this, card, count, count * valuePerUnit);
    };

    removeResourcesOnCard(CardName.PSYCHROPHILES, payment.microbes, DEFAULT_PAYMENT_VALUES.microbes);
    removeResourcesOnCard(CardName.DIRIGIBLES, payment.floaters, DEFAULT_PAYMENT_VALUES.floaters);
    removeResourcesOnCard(CardName.LUNA_ARCHIVES, payment.lunaArchivesScience, DEFAULT_PAYMENT_VALUES.lunaArchivesScience);
    removeResourcesOnCard(CardName.SPIRE, payment.spireScience, DEFAULT_PAYMENT_VALUES.spireScience);
    removeResourcesOnCard(CardName.CARBON_NANOSYSTEMS, payment.graphene, DEFAULT_PAYMENT_VALUES.graphene);
    removeResourcesOnCard(CardName.SOYLENT_SEEDLING_SYSTEMS, payment.seeds, DEFAULT_PAYMENT_VALUES.seeds);
    removeResourcesOnCard(CardName.AURORAI, payment.auroraiData, DEFAULT_PAYMENT_VALUES.auroraiData);
    removeResourcesOnCard(CardName.KUIPER_COOPERATIVE, payment.kuiperAsteroids, DEFAULT_PAYMENT_VALUES.kuiperAsteroids);
    // Floodgate steel pays at the player's LIVE steel value (Advanced Alloys
    // and friends), exactly as ordinary steel does — never the flat default.
    removeResourcesOnCard(CardName.MODULAR_FLOODGATES, payment.floodgateSteel, this.getSteelValue());
    // EVA Mechs (TR09): the flat 5 — and this line IS the tracking: the mech
    // leaves the CARD (`removeResourceFrom`) and the saving is recorded as
    // payment (`cardResourcesSpentAsPayment` → the effects overlay + journal).
    removeResourcesOnCard(CardName.EVA_MECHS, payment.mechs, DEFAULT_PAYMENT_VALUES.mechs);
    // Construction Mechs (TR17): the second mech pool leaves ITS OWN card.
    removeResourcesOnCard(CardName.CONSTRUCTION_MECHS, payment.constructionMechs, DEFAULT_PAYMENT_VALUES.constructionMechs);
    // Supercomputer (TR48): the data leave THIS card (never Aurorai's, never any other holder's).
    removeResourcesOnCard(CardName.SUPERCOMPUTER, payment.supercomputerData, DEFAULT_PAYMENT_VALUES.supercomputerData);
    // Arwind Inc. (TR78): the fighters leave THE CORPORATION («fighters here») — never another fighter holder.
    removeResourcesOnCard(CardName.ARWIND_INC, payment.arwindFighters, DEFAULT_PAYMENT_VALUES.arwindFighters);

    this.recordPaymentValueBonus(payment);

    if (payment.megacredits > 0 || payment.steel > 0 || payment.titanium > 0) {
      PathfindersExpansion.addToSolBank(this);
    }
  }

  /**
   * Record the EXTRA M€ value any steel/titanium VALUE-modifier effect (Advanced
   * Alloys / Rego Plastics / Mercurian Alloys / PhoboLog / …) contributed to this
   * payment, attributed to the OWNING card — EXACT: each +1 modifier makes each unit
   * of that resource worth 1 more M€. The declarative `behavior.steelValue` /
   * `behavior.titanumValue` flag covers every such card across expansions; imperative
   * modifiers (Price Wars / Turmoil policies) are out of scope and their share stays
   * honestly unattributed (we never over-claim). Read-only side effect on the event
   * stream — the actual resources were already deducted above.
   */
  private recordPaymentValueBonus(payment: Payment): void {
    const events = this.game?.events;
    if (events === undefined || (payment.steel === 0 && payment.titanium === 0)) {
      return;
    }
    const steelBonusPerUnit = this.getSteelValue() - DEFAULT_PAYMENT_VALUES.steel;
    const titaniumBonusPerUnit = this.getTitaniumValue() - DEFAULT_PAYMENT_VALUES.titanium;
    if (steelBonusPerUnit <= 0 && titaniumBonusPerUnit <= 0) {
      return;
    }
    for (const card of this.tableau) {
      const behavior = card.behavior;
      const entries: Array<{resource: 'steel' | 'titanium'; amountSpent: number; bonusValue: number}> = [];
      if (payment.steel > 0 && steelBonusPerUnit > 0 && behavior?.steelValue === 1) {
        entries.push({resource: 'steel', amountSpent: payment.steel, bonusValue: payment.steel * behavior.steelValue});
      }
      if (payment.titanium > 0 && titaniumBonusPerUnit > 0 && behavior?.titanumValue === 1) {
        entries.push({resource: 'titanium', amountSpent: payment.titanium, bonusValue: payment.titanium * behavior.titanumValue});
      }
      if (entries.length > 0) {
        events.recordPaymentValueBonus(this, card, entries);
      }
    }
  }

  /**
   * Record the plants a GREENERY-DISCOUNT effect (EcoLine — `behavior.greeneryDiscount`)
   * saved on ONE plants→greenery conversion, attributed per OWNING card. Generic over
   * the declarative flag, so any such card across expansions is covered; called from
   * the conversion sites AFTER the plants are spent. Read-only side effect on the event
   * stream. No-op when no discount card is in play (nothing saved).
   */
  public recordGreeneryDiscount(): void {
    const events = this.game?.events;
    if (events === undefined) {
      return;
    }
    for (const card of this.tableau) {
      const discount = card.behavior?.greeneryDiscount;
      if (discount !== undefined && discount > 0) {
        events.recordGreeneryDiscount(this, card, discount);
      }
    }
  }

  public playCard(selectedCard: IProjectCard, payment?: Payment, cardAction: CardAction = 'add'): void {
    const events = this.game?.events;
    if (selectedCard.type === CardType.PROXY || events === undefined) {
      this.playCardImpl(selectedCard, payment, cardAction);
      return;
    }
    // Open the analytics action scope so every on-play effect, discount and
    // deferred trigger correlates to this card play. finally → never leaks.
    events.beginAction(this, {kind: selectedCard.type === CardType.CORPORATION ? 'corporation' : 'card', card: selectedCard.name, owner: this.color}, {category: 'card-play'});
    try {
      this.playCardImpl(selectedCard, payment, cardAction);
    } finally {
      events.endScope();
    }
  }

  private playCardImpl(selectedCard: IProjectCard, payment?: Payment, cardAction: CardAction = 'add'): void {
    // Computed BEFORE pay() so discount sources reflect the pre-play tableau;
    // the discount LOG lines are emitted AFTER the "played" header below so they
    // group as children (not as the group header).
    const costBreakdown = payment !== undefined ? this.getCardCostBreakdown(selectedCard) : undefined;
    if (payment !== undefined && costBreakdown !== undefined) {
      for (const discount of costBreakdown.discounts) {
        this.game?.events?.recordDiscount(this, discount.source, discount.saved ?? discount.amount, selectedCard.name);
      }
      this.game?.events?.recordPayment(this, costBreakdown.final, selectedCard.name);
      // Spent resources are attributed to "Payment" in the journal.
      const events = this.game?.events;
      if (events !== undefined) {
        events.withSource({kind: 'payment'}, () => this.pay(payment));
      } else {
        this.pay(payment);
      }
    }

    const selfReplicatingRobots = this.tableau.get(CardName.SELF_REPLICATING_ROBOTS);
    if (selfReplicatingRobots instanceof SelfReplicatingRobots) {
      if (inplaceRemove(selfReplicatingRobots.targetCards, selectedCard)) {
        selectedCard.resourceCount = 0;
      }
    }

    ColoniesHandler.maybeActivateColonies(this.game, selectedCard);

    if (selectedCard.type !== CardType.PROXY) {
      // Read BEFORE `lastCardPlayed` moves: a one-play modifier that lets this
      // card through is still armed here, and THIS assignment spends it.
      const eased = requirementEasingOf(this, selectedCard).filter((easing) => easing.decisive);
      this.lastCardPlayed = selectedCard.name;
      // …and the LAW's armed waiver (RX36) is spent by the same play — needed or
      // not, by any road: the TR49 class's one-play semantics, one place.
      this.armedLawWaiver = undefined;
      this.game.log('${0} played ${1}', (b) => b.player(this).card(selectedCard));
      // Discount detail lines — grouped UNDER the play (role 'detail'), so the
      // previously-invisible M€ saving reads as a connected payment detail.
      if (costBreakdown !== undefined) {
        for (const discount of costBreakdown.discounts) {
          // The FACT, never the offer: a line the 0-floor emptied saved nothing and writes no line.
          const saved = discount.saved ?? discount.amount;
          if ((discount.source.kind === 'card' || discount.source.kind === 'corporation') && saved > 0) {
            const discountCard = discount.source.card;
            this.game.log('${0} saved ${1} M€ playing with ${2}', (b) => b.player(this).number(saved).cardName(discountCard));
          }
        }
      }
      this.recordRequirementEasing(selectedCard, eased);
    }

    // Play the card
    //
    // IMPORTANT: This is the wrong place to take the play card action.
    // It should be played after putting the card into the playedCards array.
    // That makes sense because every card that has an "including this" behavior is
    // actually hacked to +1 things. That's too bad. It means all our code and tests are
    // a little busted.
    //
    // By the way, this "including this" issue does not happen with corporation cards.
    //
    // This issue is evident when playing New Partner, and drawing Double Down.
    // The issue is fixed in Double Down for the time being. But the right fix is to move this block
    // down. As I say, that's going to break a lot of things, many of which are not evident
    // in tests (because they use card.play instad of player.playCard).
    const action = selectedCard.play(this);
    this.defer(action, Priority.DEFAULT);

    // This could probably include 'nothing' but for now this will work.
    if (cardAction !== 'discard') {
      // Remove card from hand
      const projectCardIndex = this.cardsInHand.findIndex((card) => card.name === selectedCard.name);
      const preludeCardIndex = this.preludeCardsInHand.findIndex((card) => card.name === selectedCard.name);
      if (projectCardIndex !== -1) {
        this.cardsInHand.splice(projectCardIndex, 1);
      } else if (preludeCardIndex !== -1) {
        this.preludeCardsInHand.splice(preludeCardIndex, 1);
      }
    }

    switch (cardAction) {
    case 'add':
      if (selectedCard.name !== CardName.LAW_SUIT && selectedCard.name !== CardName.PRIVATE_INVESTIGATOR) {
        this.playedCards.push(selectedCard);
      }
      break;
    // Card is already played. Discard it.
    case 'discard':
      this.discardPlayedCard(selectedCard);
      break;
    // Do nothing. Good for fake cards and replaying events.
    case 'nothing':
      break;
    // Do nothing, used for Double Down.
    case 'double-down':
      break;
    }

    // See comment above regarding

    // See DeclareCloneTag for why this skips cards with clone tags.
    if (!selectedCard.tags.includes(Tag.CLONE) && cardAction !== 'double-down') {
      this.onCardPlayed(selectedCard);
    }

    return undefined;
  }

  public triggerOnNonCardTagAdded(tag: Tag): void {
    const events = this.game?.events;
    for (const card of this.tableau) {
      if (card.onNonCardTagAdded === undefined) {
        continue;
      }
      if (events !== undefined) {
        events.withEffect(this, card, 'tag-added', () => card.onNonCardTagAdded?.(this, tag), {tag});
      } else {
        card.onNonCardTagAdded(this, tag);
      }
    }
  }

  public onCardPlayed(card: ICard) {
    if (card.type === CardType.PROXY) {
      return;
    }

    const events = this.game?.events;

    /* A player responding to their own cards played. */
    for (const effectCard of this.playedCards) {
      if (effectCard.onCardPlayed === undefined) {
        continue;
      }
      // (A question the hook RETURNS is queued inside the effect's scope, as one it queues itself: outside it the answer
      // was recorded as the PLAYED card's own — Recyclon's plant production under Industrial Microbes' name.)
      const react = () => this.defer(effectCard.onCardPlayed?.(this, card));
      if (events !== undefined) {
        events.withEffect(this, effectCard, 'card-played', react, {card: card.name});
      } else {
        react();
      }
    }

    TurmoilHandler.applyOnCardPlayedEffect(this, card);
    // Turmoil Redux: the chairman quest (tags played, card types played).
    ParliamentHandler.onCardPlayed(this, card);

    /* A player responding to any other player's card played. */
    for (const somePlayer of this.game.playersInGenerationOrder) {
      for (const effectCard of somePlayer.playedCards) {
        if (effectCard.onCardPlayedByAnyPlayer === undefined) {
          continue;
        }
        const react = () => this.defer(effectCard.onCardPlayedByAnyPlayer?.(somePlayer, card, this));
        if (events !== undefined) {
          events.withEffect(somePlayer, effectCard, 'card-played-by-any', react, {card: card.name});
        } else {
          react();
        }
      }
    }

    PathfindersExpansion.onCardPlayed(this, card);

    // The MarsBot CORPORATION watching the human side of the table (C08 Saturn
    // Systems reacts to a Jovian card either seat plays). The bot's own flips
    // never reach this method — they never go through `playCard`.
    AutomaCorporations.onHumanCardPlayed(this.game, this, card);
  }

  public playActionCard(): PlayerInput {
    return new SelectCard<ICard & IActionCard>(
      'Perform an action from a played card',
      'Take action',
      this.getPlayableActionCards(),
      {selectBlueCardAction: true})
      .andThen(([card]) => {
        const events = this.game?.events;
        events?.beginAction(this, {kind: card.type === CardType.CORPORATION ? 'corporation' : 'card', card: card.name, owner: this.color}, {category: card.type === CardType.CORPORATION ? 'corporation-action' : 'card-action'});
        try {
          // Logged INSIDE the scope so it heads the journal group; everything the
          // action triggers (incl. across input boundaries) correlates to it.
          this.game.log('${0} used ${1} action', (b) => b.player(this).card(card));
          const action = card.action(this);
          this.defer(action);
          this.actionsThisGeneration.add(card.name);
        } finally {
          events?.endScope();
        }
        return undefined;
      });
  }

  private getPlayCeoOPGAction(): PlayerInput | undefined {
    const cards = CeoExtension.getUsableOPGCeoCards(this);
    if (cards.length === 0) {
      return undefined;
    }
    return new SelectCard<ICeoCard & IActionCard>(
      'Use CEO once per game action',
      'Take action',
      cards,
      {selectBlueCardAction: true})
      .andThen(([card]) => {
        const events = this.game?.events;
        events?.beginAction(this, {kind: 'card', card: card.name, owner: this.color}, {category: 'ceo-action'});
        try {
          this.game.log('${0} used ${1} action', (b) => b.player(this).card(card));
          const action = card.action(this);
          this.defer(action);
          this.actionsThisGeneration.add(card.name);
        } finally {
          events?.endScope();
        }
        return undefined;
      });
  }

  public playCorporationCard(corporationCard: ICorporationCard, options?: {deferCardPayment?: boolean, holdResearchRelease?: boolean, cardPaymentPriority?: Priority, startingHandCardPrice?: number}): void {
    const additionalCorp = this.playedCards.corporations().length > 0;

    // Snapshot the pre-corp baseline for the premium start-of-game reveal — the
    // resource / production / TR state BEFORE this corp's bonus (+ card payment
    // for the base corp) is applied. Captured for the base corp AND a Merger 2nd
    // corp (each reveals its OWN bonus — the dedup key carries the corp name);
    // never in testMode (its stock is force-overridden afterwards). The corp
    // effect + payment below happen in one synchronous pass — the client REVEALS
    // them as explicit paced stages from this baseline.
    const setupBaseline = !this.game.gameOptions.testMode ?
      this.captureStartingSetupBaseline() : undefined;

    // The corp play is an ACTION like any card play — without this scope the
    // corp's own deferred `play()` (line below) captured NO context, so every
    // on-play consequence recorded scope-less: a cross-player effect with no
    // `from` (Mons Insurance's −2 M€ production on every opponent) produced NO
    // event at all — the victims' clients had nothing to deliver. The scope
    // ends BEFORE `playerIsFinishedWithResearchPhase` (the game's own phase
    // progression must never fold into one corp's correlation).
    const events = this.game?.events;
    events?.beginAction(this, {kind: 'corporation', card: corporationCard.name, owner: this.color}, {category: 'card-play'});
    try {
      this.playCorporationCardScoped(corporationCard, additionalCorp, setupBaseline, options);
    } finally {
      events?.endScope();
    }

    if (!additionalCorp) {
      // (Campaign carried cards are NOT granted here: «Наследие» is its own
      // deployment stage — a deliberate `campaignLegacy` press after the
      // starting-hand purchase; see runCampaignDeploymentChain.)
      // A campaign lineage plays SEVERAL corporations in one sequence — the
      // caller holds the research release until the last one so the deferred
      // queue (all corp effects + the base card payment) drains once, in order.
      if (options?.holdResearchRelease !== true) {
        this.game.playerIsFinishedWithResearchPhase(this);
      }
    }
  }

  private playCorporationCardScoped(
    corporationCard: ICorporationCard,
    additionalCorp: boolean,
    setupBaseline: ReturnType<Player['captureStartingSetupBaseline']> | undefined,
    options?: {deferCardPayment?: boolean, cardPaymentPriority?: Priority, startingHandCardPrice?: number},
  ): void {
    this.playedCards.push(corporationCard);

    // TEST MODE plays with a full stock of everything so any card is
    // affordable. It is applied BEFORE the corp bonus + card payment (and
    // AGAIN after the payment resolves, in `payForBoughtCards` below) so the
    // deferred start beats (play corp → pay for the bought cards) run in test
    // mode too, yet the player still begins the game with the full test stock.
    // The corp play is the single choke point for every path (immediate
    // beginner assignment, the deferred corporationPlay press, Merger's 2nd
    // corp), so centralising it here covers them all. No-op in a normal game.
    if (this.game.gameOptions.testMode) {
      this.applyTestModeStartingStock();
    }

    // Update starting MC
    this.megaCredits += corporationCard.startingMegaCredits;
    // …and SAY it: the capital is a gain like the steel beside it. Added past the stock it left no event, and the journal's line of a
    // corporation read as a pure loss — «сыграл Teractor −6 M€», sixty M€ unsaid. (Recorded, never `stock.add`ed: no effect answers it.)
    this.game.events.recordResourceDelta(this, Resource.MEGACREDITS, corporationCard.startingMegaCredits, /* production */ false, undefined, undefined, this.megaCredits);
    // …and the count of what the seat was PAID holds it: beside the fee of a merge taken in the same answer, «+44» read as a «+2» that was
    // forty-six short, and what the merged card woke was called untold before the server had paid it (#414, the browser's game 351013).
    this.stock.noteGain(Resource.MEGACREDITS, corporationCard.startingMegaCredits);
    // (The campaign comeback bonus is NOT granted here anymore: «Бонус
    // кампании» is its own deployment press right after the base — see
    // runCampaignDeploymentChain / grantCampaignBonus.)
    // Update card cost. A corporation REPLACES the base price (Merger can stack
    // a second one), so it writes the base; per-card modifiers are derived on
    // top of it by the `cardCost` getter.
    if (corporationCard.cardCost !== undefined) {
      this.baseCardCost += corporationCard.cardCost - constants.CARD_COST;
    }

    let cardsBought = 0;
    let megacreditsPaid = 0;
    if (additionalCorp === false && corporationCard.name !== CardName.BEGINNER_CORPORATION) {
      cardsBought = this.cardsInHand.length;
      // THE PRICE THE OPENING WAS CHECKED AT (#281). A campaign deployment hands it down
      // (`startingHandCardPrice` — `campaignStartingBudget`'s price: the WHOLE company's stacked price, «Субсидия на
      // исследования» and its floor included), because the corporation played here is only the BASE: the merges that
      // stack the price (Terralabs' 1 M€, Polyphemos' 5 M€) come after, and the base's own price billed a hand the
      // opening had let through at another — 4 cards checked at 1 M€ against 8 M€, billed at 3: «Adjusting -12
      // megacredits when player has 8», the seat's whole capital gone and the rest forgiven. Every other play — an
      // ordinary game's corporation is the whole company — reads its own price, as the opening's check did
      // (`openingBudget`); `campaignStartingHandDiscount` is 0 outside a campaign.
      const price = options?.startingHandCardPrice ?? Math.max(0, this.cardCost - this.campaignStartingHandDiscount);
      megacreditsPaid = cardsBought * price;
    }
    const payForBoughtCards = () => {
      // (THE BILL NEVER ASKS FOR MORE THAN THE SEAT HOLDS. The hand was checked against the opening's purse, and a rival's
      //  corporation deployed before the payment may have taken from it since — Recyclon's microbe tag wakes this seat's Pharmacy
      //  Union. What is missing is waived and NAMED, as the merger's fee is.)
      const held = Math.min(megacreditsPaid, this.megaCredits);
      this.stock.deduct(Resource.MEGACREDITS, held);
      if (held < megacreditsPaid) {
        this.game.log('${0} pays ${1} M€ for the starting hand: ${2} more had left the purse before the bill', (b) => b.player(this).number(held).number(megacreditsPaid - held));
      }
      if (megacreditsPaid > 0) {
        PathfindersExpansion.addToSolBank(this);
      }
      // TEST MODE: restore the full test stock AFTER the payment resolves — in
      // the deferred flow this runs when the player presses «Оплатить», so the
      // player begins the game with the full stock regardless of what was spent.
      if (this.game.gameOptions.testMode) {
        this.applyTestModeStartingStock();
      }
    };
    if (megacreditsPaid > 0 && options?.deferCardPayment === true) {
      // DEFERRED card payment (the start screen's own beat): the M€ leave the
      // stock only when the player presses «Оплатить» — an act they perform,
      // never a number that moved behind them (the console names the exact
      // cost on the CTA via the prompt's marker). Deferred, not prompted
      // inline, so it queues BEHIND the corporation's own effects; the
      // `playerIsFinishedWithResearchPhase` below drains that queue, so the
      // research barrier releases only once the payment is answered and the
      // preludes still start from a fully-paid setup.
      // ONLY the deferred-play path opts in (Game.playCorporationInput) —
      // every direct caller (Merger's 2nd corp, the assigned beginner corp,
      // test mode) keeps the immediate, synchronous deduction.
      // `cardPaymentPriority` (campaign deployment only): the merge stage —
      // the new corporation, its effects and its 42 M€ fee — resolves BEFORE
      // the hand payment, so the bill arrives once the WHOLE starting capital
      // it was budgeted against has assembled (a poor base corporation could
      // otherwise be asked to pay a hand the merged funds were meant to cover),
      // and it charges the price that budget was checked at (`startingHandCardPrice`).
      this.cardPaymentOwed = {megacredits: megacreditsPaid, cards: cardsBought};
      this.defer(() => this.payForBoughtCardsInput(cardsBought, megacreditsPaid, payForBoughtCards), options?.cardPaymentPriority);
    } else {
      payForBoughtCards();
    }

    // Record the reveal snapshot (self-only, transient; cleared on the next
    // input). The corp's passive behavior (below, deferred) is included by the
    // client deriving the corp-bonus stage from the FINAL committed view.
    if (setupBaseline !== undefined) {
      this.startingSetup = {
        corporation: corporationCard.name,
        before: setupBaseline,
        cardsBought,
        megacreditsPaid,
        generation: this.game.generation,
      };
    }
    this.game.log('${0} played ${1}', (b) => b.player(this).card(corporationCard));
    // Calculating this before playing the corporation card, which might change the player's hand size.
    const numberOfCardInHand = this.cardsInHand.length;
    ColoniesHandler.maybeActivateColonies(this.game, corporationCard);
    this.defer(corporationCard.play(this));
    if (corporationCard.initialAction !== undefined && corporationCard.initialActionText !== undefined) {
      this.pendingInitialActions.push(corporationCard);
    }
    if (additionalCorp === false) {
      this.game.log('${0} kept ${1} project cards', (b) => b.player(this).number(numberOfCardInHand));
    }

    this.onCardPlayed(corporationCard);
  }

  /**
   * The explicit "pay for the cards you bought" prompt of the start
   * (startGamePrompt kind `corporationPay`). Mandatory — the marker carries
   * the exact cost so the client can name it on the CTA without parsing the
   * title; answering it performs the single deduction.
   */
  private payForBoughtCardsInput(cards: number, megacredits: number, pay: () => void): PlayerInput {
    return new SelectOption(
      message('Pay ${0} M€ for ${1} project cards', (b) => b.number(megacredits).number(cards)),
      'Pay')
      .markStartGamePrompt({kind: 'corporationPay', payment: {megacredits, cards}})
      .andThen(() => {
        this.cardPaymentOwed = undefined;
        pay();
        return undefined;
      });
  }

  /** Test mode: override the stock to the full test count of every resource so
   *  any card is affordable. Called around the corp play + card payment in
   *  `playCorporationCard` (see the comments there). */
  private applyTestModeStartingStock(): void {
    this.stock.override({
      megacredits: constants.TEST_MODE_STARTING_RESOURCE_COUNT,
      steel: constants.TEST_MODE_STARTING_RESOURCE_COUNT,
      titanium: constants.TEST_MODE_STARTING_RESOURCE_COUNT,
      plants: constants.TEST_MODE_STARTING_RESOURCE_COUNT,
      energy: constants.TEST_MODE_STARTING_RESOURCE_COUNT,
      heat: constants.TEST_MODE_STARTING_RESOURCE_COUNT,
    });
  }

  /** Full resource / production / TR snapshot — the pre-corp baseline the
   *  premium start-of-game reveal counts up from. See StartingSetupModel. */
  private captureStartingSetupBaseline(): StartingSetupSnapshot {
    return {
      megacredits: this.megaCredits,
      steel: this.steel,
      titanium: this.titanium,
      plants: this.plants,
      energy: this.energy,
      heat: this.heat,
      production: {
        megacredits: this.production.megacredits,
        steel: this.production.steel,
        titanium: this.production.titanium,
        plants: this.production.plants,
        energy: this.production.energy,
        heat: this.production.heat,
      },
      terraformRating: this.terraformRating,
    };
  }

  public drawCard(count?: number, options?: DrawOptions): undefined {
    return DrawCards.keepAll(this, count, options).execute();
  }

  public drawCardKeepSome(count: number, options: AllOptions): void {
    this.game.defer(DrawCards.keepSome(this, count, options));
  }

  public enqueueCardDrawReveal(cards: ReadonlyArray<IProjectCard>, source?: CardDrawRevealSource, sequence?: ReadonlyArray<RevealedCard>, outcome?: CardDrawSearchOutcome): void {
    // Never queue an empty reveal (deck exhausted / count 0) — it would show an empty modal. A NAMED search that found
    // nothing is the exception when another draw of the same action carries cards (P56 Planetary Alliance: no Jovian
    // card left, a Venus card found): its tape — the cards it turned over and threw away, the deck searched to the
    // end — rides that batch as a segment of NO cards, so the reveal never loses it silently (PL-1642's remainder: a
    // search with no batch to join still shows nothing — the journal's `deck-searched` row names it).
    if (cards.length === 0) {
      this.holdEmptySearch(source, sequence, outcome);
      return;
    }
    // Keep the sequence ONLY when the search really discarded something. A
    // plain "draw N" (and a search every reveal of which matched) is visually
    // the same event — cards simply come off the deck — so it carries no
    // sequence, which is exactly the client's "no discard tray" signal.
    const discarded = sequence?.some((step) => !step.matched) === true;
    // A FILTERED search's rule rides EVERY batch it produced — with or without
    // discards: the summary of three clean cards on top still names what was
    // searched for. A plain draw has no rule and stays as lean as it was.
    const search = outcome?.search;
    const exhausted = outcome?.exhausted === true && (search !== undefined || discarded);
    const trade = source?.type === 'colony' ? source.trade : undefined;
    const segment: CardIntakeSegmentLive = {source, count: cards.length};
    if (trade !== undefined) {
      segment.role = trade.role;
    }
    if (discarded) {
      segment.sequence = [...(sequence ?? [])];
    }
    if (search !== undefined) {
      segment.search = search;
    }
    if (exhausted) {
      segment.exhausted = true;
    }
    /*
     * ⭐ «ОДНО ДЕЙСТВИЕ — ОДИН ЗАБОР» (2026-10-26). ONE action = ONE batch. A
     * press routinely draws more than once — the played card's own draw, the
     * Olympus Conference answering its science tag, the Mars University's
     * exchange, the cell the tile landed on, a colony's bonus per cube — and
     * every one of those used to open a batch of its own: three scenes, three
     * takes, three acknowledgements for one press. The MERGE KEY is the
     * recipient + the ROOT of the causal chain (R1 — `EventRecorder.rootId`:
     * a deferred step restores the scope of the action that queued it, a
     * prompt's answer runs in the scope that asked, so every draw of one
     * press carries the same root), never a card's name and never a source
     * type. The segments keep the causes (R2). A trade's `tradeId` is the
     * same key in the trade's own spelling (the income and the per-cube
     * bonuses of one trade share one root), kept as the fallback for a trade
     * made outside any scope.
     *
     * R3 — THE SEAL: a batch that already met the player's MANDATORY input is
     * closed (`sealed`) and the next draw of the same action opens a fresh
     * one — Pluto's «draw 1, then discard 1» per cube seals itself; the input
     * routes seal every open batch before applying any live answer. An
     * already-acknowledged batch is gone from the queue, so a draw after the
     * take honestly starts a new one too.
     *
     * R4 — a SEARCH is a segment, not a batch of its own: its tape (`sequence`
     * / `search` / `exhausted`) rides the segment; the batch-level twins the
     * one-segment readers consume are kept consistent below.
     */
    const actionId = this.game?.events?.currentRootId();
    const last = this.openCardDrawRevealOf(actionId, trade?.tradeId);
    if (last !== undefined) {
      const before = last.cards.length;
      last.cards = [...last.cards, ...cards];
      const tail = last.segments[last.segments.length - 1];
      if (tail !== undefined && tail.sequence === undefined && segment.sequence === undefined &&
          tail.search === undefined && segment.search === undefined &&
          tail.role === segment.role && sameSource(tail.source, segment.source)) {
        // The same cause kept dealing (a second cube of the same tile): one run.
        tail.count += segment.count;
      } else {
        last.segments.push(segment);
      }
      // The batch-level search view (what the one-tape scene replays): the
      // deck really turned every card of the batch over in this order, so a
      // plain run beside a search is its matched steps.
      if (segment.sequence !== undefined || last.sequence !== undefined) {
        const plainBefore = last.sequence === undefined ? last.cards.slice(0, before).map((card) => ({card, matched: true})) : [...last.sequence];
        last.sequence = [...plainBefore, ...(segment.sequence ?? cards.map((card) => ({card, matched: true})))];
      }
      if (last.search === undefined && search !== undefined) {
        last.search = search;
      }
      if (last.exhausted === undefined && exhausted) {
        last.exhausted = true;
      }
      // A draw that merged in means the announced answer did NOT stand between
      // the draws (a pre-collected one landed without a pause).
      last.pendingAnswer = undefined;
      return;
    }
    // The empty searches this action made BEFORE its first card open the batch, in the order they ran.
    const held = actionId === undefined ? [] : this.heldEmptySearches.filter((h) => h.actionId === actionId).map((h) => h.segment);
    this.heldEmptySearches = [];
    const heldTape = held.flatMap((h) => h.sequence ?? []);
    const tape = discarded || heldTape.length > 0 ? [...heldTape, ...(discarded ? (sequence ?? []) : cards.map((card) => ({card, matched: true})))] : undefined;
    this.cardDrawReveals.push({
      id: this.nextCardDrawRevealId++,
      actionId,
      source: held[0]?.source ?? source,
      segments: [...held, segment],
      cards: [...cards],
      sequence: tape,
      search: held.find((h) => h.search !== undefined)?.search ?? search,
      exhausted: exhausted || held.some((h) => h.exhausted === true) ? true : undefined,
    });
  }

  /** The batch of this action still open to merging (R1 / R3 of the card-intake law), if any. */
  private openCardDrawRevealOf(actionId: number | undefined, tradeId: string | undefined): CardDrawReveal | undefined {
    const last = this.cardDrawReveals[this.cardDrawReveals.length - 1];
    const sameAction = last !== undefined && last.sealed !== true && (
      (actionId !== undefined && last.actionId === actionId) ||
      (tradeId !== undefined && last.source?.type === 'colony' && last.source.trade?.tradeId === tradeId));
    return sameAction ? last : undefined;
  }

  /**
   * A NAMED search that found NO card (see `enqueueCardDrawReveal`): its segment — `count: 0`, the tape, the rule,
   * `exhausted` — joins the open batch of the same action, or waits (transient, never serialized) for the batch the
   * action's next draw opens. A plain draw of nothing, or a search outside any action root, leaves nothing.
   */
  private holdEmptySearch(source: CardDrawRevealSource | undefined, sequence: ReadonlyArray<RevealedCard> | undefined, outcome: CardDrawSearchOutcome | undefined): void {
    const search = outcome?.search;
    const actionId = this.game?.events?.currentRootId();
    if (search === undefined || actionId === undefined) {
      return;
    }
    const segment: CardIntakeSegmentLive = {source, count: 0, search};
    if (sequence !== undefined && sequence.length > 0) {
      segment.sequence = [...sequence];
    }
    if (outcome?.exhausted === true) {
      segment.exhausted = true;
    }
    const open = this.openCardDrawRevealOf(actionId, undefined);
    if (open === undefined) {
      this.heldEmptySearches = [...this.heldEmptySearches.filter((h) => h.actionId === actionId), {actionId, segment}];
      return;
    }
    open.segments.push(segment);
    if (segment.sequence !== undefined) {
      const before = open.sequence ?? open.cards.map((card) => ({card, matched: true}));
      open.sequence = [...before, ...segment.sequence];
    }
    if (open.search === undefined) {
      open.search = search;
    }
    if (segment.exhausted === true) {
      open.exhausted = true;
    }
    open.pendingAnswer = undefined;
  }

  public sealCardDrawReveal(pendingAnswer?: CardIntakePendingAnswer): void {
    const last = this.cardDrawReveals[this.cardDrawReveals.length - 1];
    if (last !== undefined) {
      last.sealed = true;
      if (pendingAnswer !== undefined) {
        last.pendingAnswer = pendingAnswer;
      }
    }
  }

  public sealCardDrawReveals(): void {
    for (const reveal of this.cardDrawReveals) {
      reveal.sealed = true;
    }
  }

  /**
   * THE PROMPT JUST RAISED names what the open batch is waiting on (R6): a
   * discard the rule demands before its next card (a card's exchange, a
   * colony's pair) or a table question the chain asks. Read structurally off
   * the prompt's own markers — never its title.
   */
  private notePendingAnswer(input: PlayerInput): void {
    const last = this.cardDrawReveals[this.cardDrawReveals.length - 1];
    if (last === undefined || last.actionId === undefined || last.pendingAnswer !== undefined ||
        last.actionId !== this.waitingForContext?.rootId) {
      return;
    }
    const discard = input.discardPrompt;
    if (discard !== undefined) {
      const pair = discard.colonyBonus ?? discard.colonyRepeat;
      const answer: CardIntakePendingAnswer = {kind: 'discard'};
      if (pair !== undefined) {
        answer.colony = pair.colonyName;
        answer.ordinal = {index: pair.index, total: pair.total};
      }
      if (discard.source?.card !== undefined) {
        answer.card = discard.source.card;
      }
      last.pendingAnswer = answer;
      return;
    }
    const asker = input.choiceContext?.source;
    if (asker?.card !== undefined) {
      last.pendingAnswer = {kind: 'question', card: asker.card};
      // …and whether an ANSWER draws: an option that exchanges a discard for cards (Mars University). The console
      // lays a sealed place for the answer's card only then.
      const options = input instanceof OrOptions ? input.options : [input];
      if (options.some((option) => option.discardPrompt?.exchange?.icon === 'cards')) {
        last.pendingAnswer.draws = true;
      }
    }
  }

  public noteRevealAutoDiscard(cards: ReadonlyArray<IProjectCard>): boolean {
    let shown = false;
    for (const reveal of this.cardDrawReveals) {
      const gone = reveal.cards.filter((card) => cards.includes(card) && reveal.autoDiscarded?.includes(card) !== true);
      if (gone.length > 0) {
        reveal.autoDiscarded = [...(reveal.autoDiscarded ?? []), ...gone];
        shown = true;
      }
    }
    return shown;
  }

  public revealQueue(): RevealQueue {
    return {reveals: this.cardDrawReveals, nextId: this.nextCardDrawRevealId, held: this.heldEmptySearches};
  }

  public adoptRevealQueue(queue: RevealQueue): void {
    this.cardDrawReveals = queue.reveals;
    this.nextCardDrawRevealId = queue.nextId;
    this.heldEmptySearches = queue.held;
  }

  public acknowledgeCardDrawReveals(id: number | 'all'): void {
    if (id === 'all') {
      this.cardDrawReveals = [];
      return;
    }
    // Idempotent: acking an already-removed id is a no-op.
    this.cardDrawReveals = this.cardDrawReveals.filter((r) => r.id !== id);
  }

  public discardPlayedCard(card: IProjectCard) {
    const found = this.playedCards.remove(card);
    if (found === false) {
      console.error(`Error: card ${card.name} not in ${this.id}'s hand`);
      return;
    }
    this.game.projectDeck.discard(card);
    card.onDiscard?.(this);
    card.resourceCount = 0;
    this.game.log('${0} discarded ${1}', (b) => b.player(this).card(card));
  }

  public discardCardFromHand(card: IProjectCard, options?: {log?: boolean}) {
    const found = inplaceRemove(this.cardsInHand, card);
    if (found === false) {
      console.error(`Error: card ${card.name} not in ${this.id}'s hand`);
      return;
    }
    this.game.projectDeck.discard(card);
    if (options?.log === true) {
      this.game.log('${0} discarded ${1}', (b) => b.player(this).card(card), {reservedFor: this});
    }
  }

  public availableHeat(): number {
    const floaters = this.resourcesOnCard(CardName.STORMCRAFT_INCORPORATED);
    return this.heat + (floaters * 2);
  }

  public spendHeat(amount: number, cb: () => (undefined | PlayerInput) = () => undefined) : PlayerInput | undefined {
    const stormcraft = <StormCraftIncorporated> this.tableau.get(CardName.STORMCRAFT_INCORPORATED);
    if (stormcraft?.resourceCount > 0) {
      return stormcraft.spendHeat(this, amount, cb);
    }
    this.stock.deduct(Resource.HEAT, amount);
    return cb();
  }

  /**
   * READ-ONLY preview of the heat-source prompt `spendHeat` would show — the
   * Stormcraft AndOptions (stock heat + floaters) when the player has spendable
   * floaters, else `undefined` (heat is deducted directly with no prompt). Building
   * the AndOptions mutates nothing (its deduction lives in the `andThen`), so the
   * premium play / action modal can PRE-COLLECT the heat payment as a step instead
   * of it riding a follow-up. NEVER deducts heat (unlike `spendHeat`).
   */
  public spendHeatPreview(amount: number): PlayerInput | undefined {
    const stormcraft = <StormCraftIncorporated> this.tableau.get(CardName.STORMCRAFT_INCORPORATED);
    if (stormcraft?.resourceCount > 0) {
      return stormcraft.spendHeat(this, amount);
    }
    return undefined;
  }

  public claimableMilestones(): Array<IMilestone> {
    if (this.game.allMilestonesClaimed()) {
      return [];
    }
    const cost = this.milestoneCost();
    if (cost === 0 || this.canAfford(cost)) {
      return this.game.milestones
        .filter((milestone) => !this.game.milestoneClaimed(milestone) && milestone.canClaim(this));
    }
    return [];
  }

  private claimMilestone(milestone: IMilestone) {
    if (this.game.milestoneClaimed(milestone)) {
      throw new Error(milestone.name + ' is already claimed');
    }
    // The price AS CHARGED, with its cause (PC01 · GO) — read at the press, like the bill below.
    const price = this.maPriceOf('milestone');

    const recordClaim = () => {
      // Root the claim in an action scope so its log becomes a journal ROOT
      // event (correlationId + role 'root-action' + category 'milestone') — the
      // premium journal groups it and the notification system surfaces it as a
      // distinct achievement card. Without this the line was a bare, ungrouped
      // log that no notification could pick up.
      const events = this.game.events;
      events.beginAction(this, {kind: 'milestone', name: milestone.name}, {category: 'milestone'});
      try {
        this.game.log('${0} claimed ${1} milestone', (b) => b.player(this).milestone(milestone));
        this.game.claimedMilestones.push({
          player: this,
          milestone: milestone,
        });
        // A WAIVED price is a saving the card made (PC01 · GO): ONE `discount-applied` inside the claim's own scope —
        // the journal draws it under the root, «Ваши эффекты» counts the corporation's firing, the endgame sums it.
        this.recordMaPriceWaiver(price);
        // VanAllen CEO Hook for Milestones
        const vanAllen = this.game.getCardPlayerOrUndefined(CardName.VANALLEN);
        if (vanAllen !== undefined) {
          vanAllen.stock.add(Resource.MEGACREDITS, 3, {log: true, from: {card: CardName.VANALLEN}});
        }
      } finally {
        events.endScope();
      }
    };

    if (this.playedCards.has(CardName.VANALLEN)) {
      recordClaim();
    } else {
      this.game.defer(this.milestonePayment(milestone)).andThen(() => {
        recordClaim();
      });
    }
  }

  /**
   * THE BILL OF A MILESTONE CLAIM — ONE builder for the live claim and the console's preview (`maCosts.payments`,
   * PL-1622): the engine's own price (Briber +12, Merchant's reserve), the title naming the milestone, and a
   * `choiceContext` naming the CLAIM (`{kind: 'system', name}`) so a pre-collected payment lands on exactly this bill.
   */
  public milestonePayment(milestone: IMilestone): SelectPaymentDeferred {
    const cost = this.milestoneCost() + ((milestone.name === 'Briber') ? 12 : 0);
    // Merchant keeps 2 of each standard resource after paying, Amazonis Planitia's Merchant3 keeps 3 (upstream d0267f8d72).
    const reserveUnits = milestone.name === 'Merchant' ? Units.every(2) : milestone.name === 'Merchant3' ? Units.every(3) : Units.EMPTY;
    return new SelectPaymentDeferred(this, cost, {
      // Bake the milestone name into the prompt title so the modal
      // shown to the player ("ВЫБЕРИТЕ СПОСОБ ОПЛАТЫ TERRAFORMER")
      // makes the connection between the badge that just appeared and
      // the payment they're being asked to make.
      title: message('Select how to pay for ${0} milestone', (b) => b.milestone(milestone)),
      reserveUnits: reserveUnits,
      cause: {kind: 'system', name: milestone.name},
    });
  }

  /** THE BILL OF AN AWARD FUNDING — the same ONE builder for the live funding and the console's preview (PL-1622). */
  public awardPayment(award: IAward): SelectPaymentDeferred {
    return new SelectPaymentDeferred(
      this,
      this.awardFundingCost(),
      {
        // Bake the award name into the payment prompt title so the modal
        // shown to the player ("ВЫБЕРИТЕ СПОСОБ ОПЛАТЫ THERMALIST") makes
        // the connection between the funded-badge that just appeared and
        // the payment they're being asked to make.
        title: message('Select how to pay for ${0} award', (b) => b.award(award)),
        cause: {kind: 'system', name: award.name},
      },
    );
  }

  private isStagedProtestsActive() {
    const owner = this.game.getCardPlayerOrUndefined(CardName.STAGED_PROTESTS);
    if (owner === undefined) {
      return false;
    }
    const stagedProtests = owner.tableau.get(CardName.STAGED_PROTESTS);
    return stagedProtests?.generationUsed === this.game.generation;
  }

  /**
   * THE PRICE OF A CLAIM / A FUNDING WITH ITS CAUSE (PC01 Nirgal Enterprises · GO) — the ONE price function: the
   * table's price (`printed` — the claim's 8, the award's climbing 8 / 14 / 20, Staged Protests' +8), what is charged
   * (`price`) and the card that made it 0 (`waivedBy`), named by the very branch that returns the 0 — no second table
   * of «who waives a price». `milestoneCost()` / `awardFundingCost()` are its `price`, byte for byte upstream's numbers.
   * Read-only: no scope, no mutation. Briber's +12 and Merchant's reserve stay CONDITIONS on top (`milestonePayment`).
   */
  public maPriceOf(kind: 'milestone' | 'award'): MaPrice {
    const surcharge = this.isStagedProtestsActive() ? 8 : 0;
    if (kind === 'milestone') {
      const printed = MILESTONE_COST + surcharge;
      if (this.playedCards.has(CardName.VANALLEN)) {
        return {printed, price: 0, waivedBy: CardName.VANALLEN};
      }
      if (this.playedCards.has(CardName.NIRGAL_ENTERPRISES)) {
        return {printed, price: 0, waivedBy: CardName.NIRGAL_ENTERPRISES};
      }
      return {printed, price: printed};
    }
    const printed = this.game.getAwardFundingCost() + surcharge;
    if (this.playedCards.has(CardName.NIRGAL_ENTERPRISES)) {
      return {printed, price: 0, waivedBy: CardName.NIRGAL_ENTERPRISES};
    }
    return {printed, price: printed};
  }

  public milestoneCost() {
    return this.maPriceOf('milestone').price;
  }

  // Public for tests.
  public awardFundingCost() {
    return this.maPriceOf('award').price;
  }

  /**
   * The saving of a WAIVED price, recorded where the price would have been charged (PC01 · GO): one `discount-applied`
   * naming the waiving card — called INSIDE the claim's / the funding's own scope, never in a preview.
   */
  public recordMaPriceWaiver(price: MaPrice): void {
    if (price.waivedBy === undefined) {
      return;
    }
    const card = this.playedCards.get(price.waivedBy);
    const kind = card?.type === CardType.CORPORATION ? 'corporation' : 'card';
    this.game.events.recordDiscount(this, {kind, card: price.waivedBy, owner: this.color}, price.printed - price.price);
  }

  private fundAward(award: IAward): PlayerInput {
    return new SelectOption(award.name, 'Fund - ' + '(' + award.name + ')').andThen(() => {
      // The price AS CHARGED, read before the funding moves the ladder (the bill below reads the same moment).
      const price = this.maPriceOf('award');
      this.game.defer(this.awardPayment(award));
      this.game.fundAward(this, award, price);
      return undefined;
    });
  }

  private endTurnOption(): PlayerInput {
    return new SelectOption('End Turn', 'End').andThen(() => {
      this.actionsTakenThisRound = this.availableActionsThisRound; // This allows for variable actions per turn, like Mars Maths
      this.game.log('${0} ended turn', (b) => b.player(this));
      return undefined;
    });
  }

  public pass(): void {
    this.game.playerHasPassed(this);
    this.lastCardPlayed = undefined;
    // An armed law waiver never crosses into the next generation (RX36 — as TR49's).
    this.armedLawWaiver = undefined;
    this.autopass = false;
    this.game.log('${0} passed', (b) => b.player(this));
  }

  private passOption(): PlayerInput {
    const option = new SelectOption('Pass for this generation', 'Pass').andThen(() => {
      this.pass();
      return undefined;
    });
    option.warnings = ['pass'];
    return option;
  }

  public takeActionForFinalGreenery(): void {
    const resolveFinalGreeneryDeferredActions = () => {
      this.game.deferredActions.runAll(() => this.takeActionForFinalGreenery());
    };

    // Resolve any deferredAction before placing the next greenery
    // Otherwise if two tiles are placed next to Philares, only the last benefit is triggered
    // if Philares does not accept the first bonus before the second tile is down
    if (this.game.deferredActions.length > 0) {
      resolveFinalGreeneryDeferredActions();
      return;
    }

    if (this.game.canPlaceGreenery(this)) {
      const action = new OrOptions()
        .setTitle('Place any final greenery from plants')
        .setButtonLabel('Confirm');
      // Turmoil Redux (RX35, decision Р2): a law that REPLACES the greenery stands through the final placement —
      // the plants buy 1 data instead of a tile, so the placing branch is a plain OPTION (no cell) and the law's
      // own «where» pick follows; the marker names the replacement for the session.
      const diverting = ParliamentHandler.divertsTerraforming(this);
      const divertingLaw = diverting ? this.game.parliament?.enactedDefinition() : undefined;
      action.options.push(diverting ?
        new SelectOption(message('Convert ${0} plants into greenery', (b) => b.number(this.plantsNeededForGreenery)), 'Convert plants')
          .andThen(() => {
            const events = this.game?.events;
            events?.beginAction(this, {kind: 'standardProject', card: CardName.CONVERT_PLANTS}, {category: 'standard-project'});
            try {
              this.stock.deduct(Resource.PLANTS, this.plantsNeededForGreenery);
              this.recordGreeneryDiscount();
              ParliamentHandler.divertTerraforming(this, {kind: 'tile', tile: 'greenery', count: 1}, {kind: 'system', name: 'Final greenery placement'});
            } finally {
              events?.endScope();
            }
            resolveFinalGreeneryDeferredActions();
            return undefined;
          }) :
        createMarsSelectSpace(
          this,
          'Select space for greenery tile',
          this.game.board.getAvailableSpacesForGreenery(this),
          {placementType: 'greenery'})
          .andThen((space) => {
            // Root the analytics chain at the conversion, like the in-game
            // plants conversion does. Scope-less, an adjacency payout to a
            // NEIGHBOUR (the Ares owner benefit) was DROPPED by the recorder
            // outright (a foreign gain with no source and no context), so the
            // end-of-game income never existed for the journal or the event
            // stream. The scope closes BEFORE the deferred drain below — the
            // next placement is its own action.
            const events = this.game?.events;
            events?.beginAction(this, {kind: 'standardProject', card: CardName.CONVERT_PLANTS}, {category: 'standard-project'});
            try {
              // Do not raise oxygen or award TR for final greenery placements
              this.game.addGreenery(this, space, false);
              this.stock.deduct(Resource.PLANTS, this.plantsNeededForGreenery);
              this.recordGreeneryDiscount();
            } finally {
              events?.endScope();
            }

            // Resolve Philares deferred actions and maybe place another greenery
            resolveFinalGreeneryDeferredActions();
            return undefined;
          }));
      action.options.push(
        new SelectOption('Don\'t place a greenery').andThen(() => {
          this.game.playerIsDoneWithGame(this);
          return undefined;
        }),
      );
      // THIS IS NOT AN ORDINARY CHOICE. The second branch does not decline an
      // effect — it ENDS THIS PLAYER'S GAME, irreversibly, at the very moment
      // their leftover plants are still worth victory points. The marker routes
      // it to the console's finale screen, where that branch is destructive and
      // two-step instead of a calm row in a list. `spaces` is the one fact the
      // client cannot derive (plants and their cost ride the player model).
      // …and under a RATING VETO (RX42) the tile is seated and its two ratings are refused — the session says so.
      const vetoingLaw = ParliamentHandler.ratingVetoed(this) ? this.game.parliament?.enactedDefinition() : undefined;
      action.markFinalGreeneryPrompt({
        spaces: this.game.board.getAvailableSpacesForGreenery(this).length,
        ...(divertingLaw !== undefined ? {diverted: {resolution: divertingLaw.id, data: 1}} : {}),
        ...(vetoingLaw !== undefined ? {ratingVetoed: {resolution: vetoingLaw.id}} : {}),
      });
      this.setWaitingForSafely(action);
      return;
    }

    if (this.game.deferredActions.length > 0) {
      resolveFinalGreeneryDeferredActions();
    } else {
      this.game.playerIsDoneWithGame(this);
    }
  }

  public getPlayableCards(options?: PlayabilityOptions): Array<IProjectCard> {
    const candidateCards: Array<IProjectCard> = [...this.cardsInHand];
    // Self Replicating robots check
    const card = this.tableau.get(CardName.SELF_REPLICATING_ROBOTS);
    if (card instanceof SelfReplicatingRobots) {
      candidateCards.push(...card.targetCards);
    }

    const playableCards: Array<IProjectCard> = [];
    for (const card of candidateCards) {
      card.clearWarnings();
      card.additionalProjectCosts = undefined;
      if (this.canPlay(card, options)) {
        playableCards.push(card);
      }
    }
    return playableCards;
  }

  public affordOptionsForCard(card: IProjectCard, options?: PlayabilityOptions): CanAffordOptions {
    let trSource: TRSource = {};
    if (card.tr) {
      trSource = card.tr;
    } else {
      const computedTr = card.computeTr?.(this);
      if (computedTr !== undefined) {
        trSource = computedTr;
      } else if (card.behavior !== undefined) {
        trSource = getBehaviorExecutor().toTRSource(card.behavior, new Counter(this, card));
      }
    }

    const pharmacyUnion = this.tableau.get(CardName.PHARMACY_UNION);
    if ((pharmacyUnion?.resourceCount ?? 0) > 0 && this.tags.cardHasTag(card, Tag.SCIENCE)) {
      trSource.tr = (trSource.tr ?? 0) + 1;
    }

    // `getCardCost` already floors at 0, and so does this — a hypothetical
    // discount can only ever reach free, never negative.
    const cost = Math.max(0, this.getCardCost(card) - (options?.extraDiscount ?? 0));
    const paymentOptionsForCard = this.paymentOptionsForCard(card);
    // The card's declared raise runs before its tile is placed (`Card.play` → `Executor.execute`): the cell is priced
    // at the severity that raise leaves its hazards (#267) — by the play's gate, its reason and its preview alike.
    const hazardsMadeSevere = AresHazards.madeSevereBy(this, card.behavior?.global);
    // …and so does its declared production: the hazards beside the cell are paid with what that leaves (#425).
    const keptOnCards = this.keptOnCards(card);
    const production = this.game.gameOptions.aresExtension ? card.behavior?.production : undefined;
    const productionOwed = production === undefined ? 0 : -sum(Units.values(new Counter(this, card).countUnits(production)));
    return {
      cost,
      ...paymentOptionsForCard,
      reserveUnits: withExtraReserve(MoonExpansion.adjustedReserveCosts(this, card), options?.reserve),
      ...(Object.keys(keptOnCards).length > 0 ? {keptOnCards} : {}),
      tr: trSource,
      ...(hazardsMadeSevere.length > 0 ? {hazardsMadeSevere} : {}),
      ...(productionOwed !== 0 ? {productionOwed} : {}),
    };
  }

  public canPlay(card: IProjectCard, playability?: PlayabilityOptions): boolean {
    card.additionalProjectCosts = undefined;
    const options = this.affordOptionsForCard(card, playability);
    const canAfford = this.canAffordInternal(options);
    if (!canAfford.canAfford) {
      return false;
    }
    const canPlay = card.canPlay(this, options);
    if (canPlay === false) {
      return false;
    }
    if (canAfford.redsCost > 0) {
      card.additionalProjectCosts = card.additionalProjectCosts ?? {};
      card.additionalProjectCosts.redsCost = canAfford.redsCost;
    }
    if (this.playedCards.has(CardName.PHARMACY_UNION) && card.tags.includes(Tag.MICROBE)) {
      const pharmacyUnion = this.tableau.get(CardName.PHARMACY_UNION);
      if (pharmacyUnion?.isDisabled === false) {
        card.addWarning('pharmacyUnion');
      }
    }
    return true;
  }

  /**
   * The offer's question, asked of what stands AFTER the card's price: `reserveUnits` are out of the purse, and `bill`
   * more of money is owed. The card's own substitutes are deliberately not here — nothing that is paid after the card
   * takes its steel (`StandardProjectCard.placementCanAffordOptions` asks a standard project the same). Its
   * requirements are not asked again: they are met before the card is paid for. Read-only.
   */
  private playStandsWith(card: IProjectCard, reserveUnits: Units, bill = 0): boolean {
    const options: CanAffordOptions = {cost: bill, tr: this.affordOptionsForCard(card).tr, reserveUnits};
    const warnings = [...card.warnings];
    try {
      return this.canAffordInternal(options).canAfford && card.canPlayPostRequirements(this, options);
    } finally {
      card.clearWarnings();
      warnings.forEach((warning) => card.addWarning(warning));
    }
  }

  /**
   * WHAT A PAYMENT LEAVES MUST STILL PLAY THE CARD. The offer vets the whole sum at once — the card's price, the cell
   * its tile goes to, the Reds' tax — and a payment then chooses what of the purse is left for the last two. One that
   * leaves too little money is refused before anything is taken: played anyway, the card stood on the table with no
   * cell for its tile and the turn was dead (#248), or its TR was silently not raised. Read-only.
   */
  public playStandsAfter(card: IProjectCard, payment: Payment): boolean {
    return this.playStandsWith(card, reserveWithPayment(MoonExpansion.adjustedReserveCosts(this, card), payment));
  }

  /**
   * The same, said BEFORE the payment is chosen: the card's own reserve and the money the play owes after its price —
   * the least that keeps `playStandsAfter` true, whatever the rest of the purse pays. The money is kept in the order
   * it costs the card's price least: M€, then heat that is money, then titanium that is money. Read-only.
   */
  public playReserve(card: IProjectCard): Units {
    const reserved = MoonExpansion.adjustedReserveCosts(this, card);
    return this.reserveToStand(reserved, (bill) => this.playStandsWith(card, reserved, bill));
  }

  /**
   * `reserved`, and the least money to keep for what comes after a price: `stands(bill)` — does it still stand with
   * `bill` more of money owed (asked with `reserved` out of the purse; more owed never helps it). Read-only.
   */
  public reserveToStand(reserved: Units, stands: (bill: number) => boolean): Units {
    const purse = this.maxSpendable(reserved);
    const money = this.payingAmount(purse, {});
    if (money <= 0 || stands(money) || !stands(0)) {
      return reserved; // nothing is owed after the price (or it does not stand at all: nothing to keep it standing)
    }
    // The largest bill it stands beside (`low` stands, `high` does not) — what is left of the money is what it owes.
    let low = 0;
    let high = money;
    while (high - low > 1) {
      const bill = Math.floor((low + high) / 2);
      if (stands(bill)) {
        low = bill;
      } else {
        high = bill;
      }
    }
    let owed = money - low;
    const kept = {...reserved};
    const keep = (unit: 'megacredits' | 'heat' | 'titanium', rate: number) => {
      const units = Math.min(Math.max(purse[unit], 0), Math.ceil(Math.max(owed, 0) / rate));
      kept[unit] += units;
      owed -= units * rate;
    };
    keep('megacredits', 1);
    if (this.canUseHeatAsMegaCredits) {
      keep('heat', 1);
    }
    if (this.canUseTitaniumAsMegacredits) {
      keep('titanium', this.getTitaniumValue() - 1);
    }
    return kept;
  }

  /**
   * Returns the most you can spend if the given reserved units are excluded.
   */
  private maxSpendable(reserveUnits: Units = Units.EMPTY, keptOnCards: KeptOnCards = {}): Payment {
    const most: Payment = {
      megacredits: this.megaCredits - reserveUnits.megacredits,
      steel: this.steel - reserveUnits.steel,
      titanium: this.titanium - reserveUnits.titanium,
      plants: this.plants - reserveUnits.plants,
      heat: this.availableHeat() - reserveUnits.heat,
      floaters: this.getSpendable('floaters'),
      microbes: this.getSpendable('microbes'),
      lunaArchivesScience: this.getSpendable('lunaArchivesScience'),
      spireScience: this.getSpendable('spireScience'),
      seeds: this.getSpendable('seeds'),
      auroraiData: this.getSpendable('auroraiData'),
      graphene: this.getSpendable('graphene'),
      kuiperAsteroids: this.getSpendable('kuiperAsteroids'),
      floodgateSteel: this.getSpendable('floodgateSteel'),
      mechs: this.getSpendable('mechs'),
      constructionMechs: this.getSpendable('constructionMechs'),
      supercomputerData: this.getSpendable('supercomputerData'),
      arwindFighters: this.getSpendable('arwindFighters'),
    };
    for (const unit of SPENDABLE_CARD_RESOURCES) {
      most[unit] = Math.max(0, most[unit] - (keptOnCards[unit] ?? 0));
    }
    return most;
  }

  public canSpend(payment: Payment, reserveUnits?: Units): boolean {
    const maxPayable = this.maxSpendable(reserveUnits);

    return SPENDABLE_RESOURCES.every((key) =>
      0 <= payment[key] && payment[key] <= maxPayable[key]);
  }

  /**
   * Returns the value of the suppled payment given the payment options.
   *
   * For example, if the payment is 3M€ and 2 steel, given that steel by default is
   * worth 2M€, this will return 7.
   *
   * ../..param {Payment} payment the resources being paid.
   * ../..param {PaymentOptions} options any configuration defining the accepted form of payment.
   * ../..return {number} a number representing the value of payment in M€.
   */
  public payingAmount(payment: Payment, options?: Partial<PaymentOptions>): number {
    const multiplier = {
      ...DEFAULT_PAYMENT_VALUES,
      steel: this.getSteelValue(),
      titanium: this.getTitaniumValue(),
      // Floodgate steel IS steel: the same live value, modifiers included.
      floodgateSteel: this.getSteelValue(),
    };

    const usable: {[key in SpendableResource]: boolean} = {
      megacredits: true,
      steel: options?.steel ?? false,
      titanium: options?.titanium ?? false,
      heat: this.canUseHeatAsMegaCredits,
      plants: options?.plants ?? false,
      microbes: options?.microbes ?? false,
      floaters: options?.floaters ?? false,
      lunaArchivesScience: options?.lunaArchivesScience ?? false,
      spireScience: options?.spireScience ?? false,
      seeds: options?.seeds ?? false,
      auroraiData: options?.auroraiData ?? false,
      graphene: options?.graphene ?? false,
      kuiperAsteroids: options?.kuiperAsteroids ?? false,
      floodgateSteel: options?.floodgateSteel ?? false,
      mechs: options?.mechs ?? false,
      constructionMechs: options?.constructionMechs ?? false,
      supercomputerData: options?.supercomputerData ?? false,
      arwindFighters: options?.arwindFighters ?? false,
    };

    // HOOK: Luna Trade Federation
    if (usable.titanium === false && payment.titanium > 0 && this.canUseTitaniumAsMegacredits) {
      usable.titanium = true;
      multiplier.titanium -= 1;
    }

    let totalToPay = 0;
    for (const key of SPENDABLE_RESOURCES) {
      if (usable[key]) {
        totalToPay += payment[key] * multiplier[key];
      }
    }

    return totalToPay;
  }

  private static CANNOT_AFFORD = {canAfford: false, redsCost: 0} as const;

  /**
   * Returns information about whether a player can afford to spend money with other costs and ways to pay taken into account.
   */
  private canAffordInternal(options: CanAffordOptions): {redsCost: number, canAfford: boolean} {
    const reserveUnits = options.reserveUnits ?? Units.EMPTY;
    if (reserveUnits.heat > 0) {
      // Special-case heat
      const unitsWithoutHeat = {...reserveUnits, heat: 0};
      if (!this.stock.has(unitsWithoutHeat)) {
        return Player.CANNOT_AFFORD;
      }
      if (this.availableHeat() < reserveUnits.heat) {
        return Player.CANNOT_AFFORD;
      }
    } else {
      if (!this.stock.has(reserveUnits)) {
        return Player.CANNOT_AFFORD;
      }
    }

    const maxPayable = this.maxSpendable(reserveUnits, options.keptOnCards);
    const redsCost = TurmoilHandler.computeTerraformRatingBump(this, options.tr) * REDS_RULING_POLICY_COST;
    const moneyOnly = redsCost + moneyOnlyShare(options);
    if (moneyOnly > 0 && this.payingAmount(maxPayable, {}) < moneyOnly) {
      return Player.CANNOT_AFFORD;
    }

    const usable = this.payingAmount(maxPayable, options);

    const canAfford = options.cost + redsCost <= usable;
    return {canAfford, redsCost};
  }

  /**
   * The M€-equivalent shortfall to play `card` right now — 0 when the player
   * can afford it. Mirrors `canAffordInternal` but returns the gap instead of
   * a boolean, so the premium hand overlay can explain WHY a card is
   * unplayable (see src/server/models/unplayableReasons.ts). Read-only.
   */
  public affordabilityDeficit(card: IProjectCard): number {
    return this.affordabilityDeficitFor(this.affordOptionsForCard(card));
  }

  /**
   * The M€-equivalent shortfall for an arbitrary affordability request — the
   * generalization of {@link affordabilityDeficit}, used by the standard-project
   * explainer (`src/server/models/standardProjectReasons.ts`), whose cost /
   * reserve units / TR bump come from the project's own `canPlayOptions` rather
   * than from a project card. Read-only: `options` is copied before the same
   * normalisation `canAffordInternal` applies.
   */
  public affordabilityDeficitFor(o: CanAffordOptions): number {
    const options: CanAffordOptions = {...o};
    options.heat = this.canUseHeatAsMegaCredits;
    options.lunaTradeFederationTitanium = this.canUseTitaniumAsMegacredits;
    const reserveUnits = options.reserveUnits ?? Units.EMPTY;
    // maxSpendable already subtracts the reserved units; if they exceed what
    // the player holds the components go negative, which correctly inflates
    // the reported gap.
    const maxPayable = this.maxSpendable(reserveUnits, options.keptOnCards);
    const redsCost = TurmoilHandler.computeTerraformRatingBump(this, options.tr) * REDS_RULING_POLICY_COST;
    const usable = this.payingAmount(maxPayable, options);
    // (What only money pays may be short by more than the whole sum is — steel fills the sum, never that part.)
    const moneyOnly = redsCost + moneyOnlyShare(options);
    const moneyShort = moneyOnly > 0 ? moneyOnly - this.payingAmount(maxPayable, {}) : 0;
    return Math.max(0, (options.cost + redsCost) - usable, moneyShort);
  }

  /**
   * Returns `true` if the player can afford to pay `options.cost` mc (possibly replaceable with steel, titanium etc.)
   * and additionally pay the reserveUnits (no replaces here)
   */
  public canAfford(o: number | CanAffordOptions): boolean {
    // Short circuit when players have enough MC.
    if (typeof(o) === 'number' && o <= this.stock.megacredits) {
      return true;
    }
    const options: CanAffordOptions = typeof(o) === 'number' ? {cost: o} : {...o};
    return this.canAffordInternal(options).canAfford;
  }

  public getStandardProjectOption(): SelectStandardProjectToPlay {
    const standardProjects = this.game.getStandardProjects();

    return new SelectStandardProjectToPlay(
      this,
      standardProjects,
      {
        enabled: standardProjects.map((card) => card.canAct(this)),
        title: 'Standard projects',
        buttonLabel: 'Confirm',
      });
  }

  /**
   * Grant bonus actions — actions taken IMMEDIATELY, outside the normal turn
   * structure (Head Start). Additive, so a second grant inside one window
   * extends the batch instead of replacing it.
   */
  public grantBonusActions(count: number, source: CardName, gains: ReadonlyArray<PendingBonusGain> = []): void {
    if (count <= 0) {
      return;
    }
    this.bonusActions += count;
    this.bonusActionsGranted += count;
    this.bonusActionSource = source;
    this.pendingBonusGains.push(...gains);
  }

  /** A pending gain's value RIGHT NOW (the M€ gain reads the live hand). */
  private bonusGainAmount(gain: PendingBonusGain): number {
    if (gain.steel !== undefined) {
      return gain.steel;
    }
    return (gain.megacreditsPerCardInHand ?? 0) * this.cardsInHand.length;
  }

  /** Resolve ONE pending gain — computed at THIS moment, logged. */
  private claimPendingBonusGain(gain: PendingBonusGain): void {
    const index = this.pendingBonusGains.indexOf(gain);
    if (index === -1) {
      return;
    }
    this.pendingBonusGains.splice(index, 1);
    const amount = this.bonusGainAmount(gain);
    const resource = gain.steel !== undefined ? Resource.STEEL : Resource.MEGACREDITS;
    if (amount > 0) {
      this.stock.add(resource, amount, {log: true});
    }
  }

  /** The window is closing — whatever the player did not claim arrives now
   *  (the gains are mandatory; only their ORDER was the choice). */
  private resolvePendingBonusGains(): void {
    while (this.pendingBonusGains.length > 0) {
      this.claimPendingBonusGain(this.pendingBonusGains[0]);
    }
  }

  /**
   * Append the pending gains to a bonus-window prompt as REAL options —
   * claiming one resolves it and re-presents the same prompt WITHOUT spending
   * an action (`bonusGainTaken`). Returns the marker rows (option index +
   * live amount) so the client renders them structurally, never by title.
   */
  private appendBonusGainOptions(orOptions: OrOptions): BonusActionPromptMeta['gains'] {
    if (!this.hasBonusAction() || this.pendingBonusGains.length === 0) {
      return undefined;
    }
    const refs: Array<{resource: 'steel' | 'megacredits', amount: number, index: number, perCardInHand?: number}> = [];
    for (const gain of this.pendingBonusGains) {
      const amount = this.bonusGainAmount(gain);
      const resource = gain.steel !== undefined ? 'steel' as const : 'megacredits' as const;
      const title = resource === 'steel' ?
        message('Gain ${0} steel now', (b) => b.number(amount)) :
        message('Gain ${0} M€ now', (b) => b.number(amount));
      const option = new SelectOption(title, 'Gain')
        .andThen(() => {
          this.claimPendingBonusGain(gain);
          this.bonusGainTaken = true;
          return undefined;
        });
      orOptions.options.push(option);
      refs.push({
        resource, amount, index: orOptions.options.length - 1,
        perCardInHand: gain.megacreditsPerCardInHand,
      });
    }
    return refs;
  }

  /** A card-granted bonus action is owed right now. */
  public hasBonusAction(): boolean {
    return this.bonusActions > 0;
  }

  /**
   * One bonus action FINISHED. Deliberately NOT `incrementActionsTaken()`: a
   * bonus action is not one of the turn's two, and letting it touch
   * `actionsTakenThisRound` is what made the original implementation
   * mis-count preludes as bonus actions and vice versa.
   */
  private spendBonusAction(): void {
    this.actionsTakenThisGame++;
    this.bonusActions = Math.max(0, this.bonusActions - 1);
    if (this.bonusActions === 0) {
      // The window is over: whatever the player chose not to claim early
      // arrives now — computed against the hand AS IT STANDS after the
      // actions, which is exactly what «claiming after» means.
      this.resolvePendingBonusGains();
      this.bonusActionsGranted = 0;
      this.bonusActionSource = undefined;
    }
  }

  /** The marker the client reads to know this action menu is a bonus action. */
  private bonusActionMeta(): BonusActionPromptMeta | undefined {
    if (this.bonusActions <= 0 || this.bonusActionSource === undefined) {
      return undefined;
    }
    return {
      source: this.bonusActionSource,
      remaining: this.bonusActions,
      granted: Math.max(this.bonusActionsGranted, this.bonusActions),
    };
  }

  /**
   * Set up a player taking their next action.
   *
   * This method indicates the avalilable actions by setting the `waitingFor` attribute of this player.
   *
   * saveBeforeTakingAction when true, the game state is saved. Default is `true`. This
   * should only be false in testing and when this method is called during game deserialization. In other
   * words, don't set this value unless you know what you're doing.
   */
  // @ts-ignore saveBeforeTakingAction is unused at the moment.
  public takeAction(saveBeforeTakingAction: boolean = true): void {
    const game = this.game;

    if (game.deferredActions.length > 0) {
      game.deferredActions.runAll(() => this.takeAction());
      return;
    }

    // The action is FULLY RESOLVED here (the deferred queue drained above), so a
    // pre-collected batch response that never found its prompt has expired: it
    // was an answer to a question THIS action was going to ask, and it must not
    // be able to land on one the next action asks. See
    // `inputs/deferredInputBatch.ts`. A batch still in flight stops here too.
    seatActionEnds(this);
    // …and «once per action» turns over HERE, never where the action is counted: the action before is over with its
    // whole tail, and so is the work queued ahead of a turn, which a turn's own count used to book as its first action
    // (`Game.actionBegins`, #380). What runs from here is an action THIS seat takes (`Game.actionTaker`); the work that
    // drained above, at a turn's start, was no action of its own.
    game.actionBegins(this);

    // Signal that game state advanced so OTHER players' (and spectators')
    // clients refresh promptly. `gameAge` is the change-detector the
    // `/api/waitingFor` poll compares against (ApiWaitingFor → 'REFRESH'), but
    // historically it ONLY ticked inside `game.log()`. An action that mutates
    // state WITHOUT logging therefore left gameAge unchanged, so opponents kept
    // getting 'WAIT' and didn't see the change until the NEXT logged action — an
    // off-by-one board/resource lag (e.g. moving the Mars Nomads tile onto a
    // bonus-less space logs nothing, so the move was invisible to opponents
    // until the player's following action). This guard runs exactly once per
    // FULLY-RESOLVED action (the deferred queue is drained by the early return
    // above), so bumping here makes every committed action observable to other
    // clients regardless of whether it happened to log.
    game.gameAge++;

    if (this.actionsTakenThisRound === 0 || game.gameOptions.undoOption) {
      game.save();
    } else {
      // The action fully resolved and advanced `gameAge`, but we are NOT
      // persisting it (an intermediate action with undo disabled). `saveGame`
      // is what normally emits the realtime invalidation, so without this the
      // change is invisible to OTHER players' WebSocket clients until the next
      // save (turn end) — the first of a two-action turn (e.g. a tile
      // placement) lagged behind while the second was masked by the immediate
      // turn hand-off. Emit the invalidation for the in-memory state directly;
      // it mirrors exactly what the `/api/waitingFor` poll reports via gameAge.
      game.notifyStateChange();
    }
    // if (saveBeforeTakingAction) game.save();


    // Autopass is disabled.
    // if (this.autopass) {
    //   this.passOption().cb();
    // }
    // A card-granted BONUS action (Head Start) is owed: it happens IMMEDIATELY
    // — before the player's remaining preludes, before the CEO phase, and
    // WITHOUT touching the turn's own accounting. The whole phase/turn block
    // below is therefore skipped while one stands: `game.phase` must stay
    // PRELUDES (flipping it mid-prelude-phase is what let other players' turns
    // interleave), and the end-of-turn check must not fire on a turn that has
    // not finished handing out its bonuses.
    const bonusActionOwed = this.hasBonusAction();
    this.game.inDoubleDown = false;

    if (!bonusActionOwed) {
      // Prelude cards have to be played first
      if (this.preludeCardsInHand.length > 0) {
        game.phase = Phase.PRELUDES;

        const selectPrelude = PreludesExpansion.selectPreludeToPlay(this, this.preludeCardsInHand);

        this.setWaitingFor(selectPrelude, this.runWhenEmpty(() => {
          this.incrementActionsTaken();
          // The prelude just played may have granted bonus actions (Head
          // Start): the turn is NOT over — it owes them before it ends.
          if (this.preludeCardsInHand.length === 0 && !this.hasBonusAction()) {
            game.playerIsFinishedTakingActions();
            return;
          }
          this.takeAction();
        }));

        return;
      }

      if (this.ceoCardsInHand.size > 0) {
        // The CEO phase occurs between the Prelude phase and before the Action phase.
        // All CEO cards are played before players take their first normal actions.
        game.phase = Phase.CEOS;

        // start from the end of the list and work backwards, not sure why.
        const playableCeoCards = Array.from(this.ceoCardsInHand).filter((card) => card.canPlay?.(this) === true).reverse();
        for (const ceo of playableCeoCards) {
          this.playCard(ceo);
        }
        // Null out ceoCardsInHand, anything left was unplayable.
        this.ceoCardsInHand.clear();
        this.takeAction(); // back to top
        return;
      } else {
        game.phase = Phase.ACTION;
      }

      if (game.hasPassedThisActionPhase(this) || (this.allOtherPlayersHavePassed() === false && this.actionsTakenThisRound >= this.availableActionsThisRound)) {
        this.actionsTakenThisRound = 0;
        this.availableActionsThisRound = 2;
        game.resettable = true;
        game.playerIsFinishedTakingActions();
        return;
      }
    }

    // Terraforming Mars FAQ says:
    //   If for any reason you are not able to perform your mandatory first action (e.g. if
    //   all 3 Awards are claimed before starting your turn as Vitor), you can skip this and
    //   proceed with other actions instead.
    // This code just uses "must skip" instead of "can skip".
    const vitor = this.tableau.get(CardName.VITOR);
    if (vitor !== undefined && this.game.allAwardsFunded()) {
      this.pendingInitialActions = this.pendingInitialActions.filter((card) => card !== vitor);
    }

    if (this.pendingInitialActions.length > 0) {
      const orOptions = new OrOptions();
      // Explicit marker for the premium Start Game Flow modal (translation-proof).
      orOptions.markStartGamePrompt({kind: 'corporationInitialAction'});

      this.pendingInitialActions.forEach((corp) => {
        const option = new SelectOption(
          message('Take first action of ${0} corporation', (b) => b.card(corp)),
          corp.initialActionText)
          .andThen(() => {
            // SCOPED TO THE CORPORATION, like every other card action. The
            // first action used to run outside any scope, so everything it
            // produced was UNATTRIBUTED: the journal group had no head, and a
            // draw it made reached the client with no source at all — which
            // is how Celestic's «reveal until 2 floater cards» arrived as an
            // anonymous batch (the console then had nothing to match it to).
            // Same shape as `getPlayActionCard`'s scope, `finally`-closed.
            const events = this.game?.events;
            events?.beginAction(this, {kind: 'corporation', card: corp.name, owner: this.color}, {category: 'corporation-action'});
            try {
              // Logged INSIDE the scope so it heads the journal group.
              game.log('${0} took the first action of ${1} corporation', (b) => b.player(this).card(corp));
              this.defer(corp.initialAction?.(this));
              inplaceRemove(this.pendingInitialActions, corp);
            } finally {
              events?.endScope();
            }
            return undefined;
          });
        orOptions.options.push(option);
      });

      // A BONUS action cannot pass: there is no generation to concede yet (the
      // prelude phase is still running), and passing here used to put the
      // player into `passedPlayers` BEFORE the action phase cleared it — they
      // then sat out the whole of generation 1 with an unplayed prelude in
      // hand. The corporation's mandatory first action IS one of the bonuses
      // (it is, by the card's own wording, the player's first action), so it
      // spends one.
      if (!bonusActionOwed) {
        orOptions.options.push(this.passOption());
      } else {
        // The window's claimable gains ride the SAME prompt (the official
        // Head Start text lets the player receive them before the mandatory
        // first action too), and the marker carries their option indices.
        const gains = this.appendBonusGainOptions(orOptions);
        const meta = this.bonusActionMeta();
        if (meta !== undefined) {
          orOptions.markBonusActionPrompt(gains !== undefined ? {...meta, gains} : meta);
        }
      }

      this.setWaitingFor(orOptions, this.runWhenEmpty(() => {
        // A GAIN CLAIM is not an action: re-present the same prompt.
        if (this.bonusGainTaken) {
          this.bonusGainTaken = false;
          this.takeAction();
          return;
        }
        if (this.pendingInitialActions.length === 0) {
          if (bonusActionOwed) {
            this.spendBonusAction();
          } else {
            this.incrementActionsTaken();
          }
        }
        this.timer.rebate(constants.BONUS_SECONDS_PER_ACTION * 1000);
        this.takeAction();
      }));
      return;
    }

    if (bonusActionOwed) {
      // The bonus action menu is BYTE-IDENTICAL to the normal one minus the two
      // turn-control verbs, and it keeps the normal action-menu TITLE on
      // purpose: every client surface that classifies an action menu (the task
      // router, the quick wheel, the status label) must keep classifying it as
      // one. What is a bonus action rides the structured marker instead.
      const menu = this.getActions({bonusAction: true});
      // A BONUS ACTION NOBODY CAN TAKE IS LOST, AND SAID. «Both actions must be taken» — and the menu has neither
      // «Pass» nor «End turn» to answer with, so a seat with no action left (the first bonus spent the purse, the
      // gains already claimed, no card to play, no project it can pay for) was asked a menu in which every row is
      // refused: a question with no answer, in the prelude phase, for ever (the engine fuzz, FREEZE ZERO stage 5 —
      // seed 51456). The rule cannot be kept, so the action is forfeited — by the ENGINE, named in the journal,
      // never picked for the seat. While a gain is still to claim the menu stands: the claim is a live answer, and
      // the M€ it brings may be exactly what opens an action.
      if (this.pendingBonusGains.length === 0 && unanswerableInput(menu) !== undefined) {
        const source = this.bonusActionSource;
        if (source !== undefined) {
          game.log('${0} has no action to take — an extra action of ${1} is lost', (b) => b.player(this).cardName(source));
        }
        this.spendBonusAction();
        this.takeAction();
        return;
      }
      const gains = this.appendBonusGainOptions(menu);
      const meta = this.bonusActionMeta();
      if (meta !== undefined) {
        menu.markBonusActionPrompt(gains !== undefined ? {...meta, gains} : meta);
      }
      this.setWaitingFor(menu, this.runWhenEmpty(() => {
        if (this.pendingPlacementCancelled) {
          this.pendingPlacementCancelled = false;
          this.takeAction();
          return;
        }
        // A GAIN CLAIM is not an action: re-present the menu, nothing spent.
        if (this.bonusGainTaken) {
          this.bonusGainTaken = false;
          this.takeAction();
          return;
        }
        this.spendBonusAction();
        this.takeAction();
      }));
      return;
    }

    // ⚠️⚠️ THE ACTION MENU IS A NEW ROOT, NEVER A CONTINUATION.
    //
    // `setWaitingFor` snapshots the live event scope so that a genuine
    // SUB-prompt (a target pick mid-action, a deferred victim choice) keeps its
    // chain open for the client's atomic notification gate. The menu is the
    // opposite: the previous action is fully resolved by the time we get here
    // (the deferred queue drained in the early return above), and the player
    // has not decided anything yet.
    //
    // Inheriting it kept the FINISHED action's correlation in
    // `Game.openEventCorrelations()` for as long as the player sat on their
    // menu — which is «until they take their next action», i.e. arbitrarily
    // long in a real game. Every OTHER player's notification for what that
    // action paid them then sat in PREPARING and never presented: «Социальное
    // отопление → +1 тепла» simply never reached its owner while the mover was
    // thinking (`console-social-heating`). The gain landed, the journal had it,
    // and the card came — minutes late, attached to the mover's NEXT move.
    this.waitingForContextOverride = null;
    this.setWaitingFor(this.getActions(), this.runWhenEmpty(() => {
      // A cancelled pending placement (pay-on-commit standard project) returns the
      // player to the menu without consuming the action — nothing was committed.
      if (this.pendingPlacementCancelled) {
        this.pendingPlacementCancelled = false;
        this.takeAction();
        return;
      }
      this.incrementActionsTaken();
      this.takeAction();
    }));
  }

  private incrementActionsTaken(): void {
    this.actionsTakenThisRound++;
    this.actionsTakenThisGame++;
  }

  /**
   * The free ACTION MENU.
   *
   * `bonusAction` builds the same menu for a card-granted BONUS action (Head
   * Start): identical verbs, identical payloads — minus the two TURN-CONTROL
   * verbs, `End Turn` and `Pass`. Neither is a legal answer to «take an action
   * right now»: there is no turn to end (the bonus is not one of the turn's
   * two actions) and no generation to concede (the action phase has not
   * started). Availability stays server-authoritative: the client shows them
   * disabled and NAMES this reason rather than re-deriving it.
   */
  public /* for testing */ getActions(options: {bonusAction?: boolean} = {}) {
    const bonusAction = options.bonusAction === true;
    const action = new OrOptions()
      .setTitle(bonusAction || this.actionsTakenThisRound === 0 ? ACTION_MENU_FIRST_TITLE : ACTION_MENU_NEXT_TITLE)
      .setButtonLabel('Take action');

    const claimableMilestones = this.claimableMilestones();
    if (claimableMilestones.length > 0) {
      const milestoneOption = new OrOptions().setTitle('Claim a milestone');
      milestoneOption.options = claimableMilestones.map(
        (milestone) => new SelectOption(milestone.name, 'Claim - ' + '('+ milestone.name + ')').andThen(() => {
          this.claimMilestone(milestone);
          return undefined;
        }));
      action.options.push(milestoneOption);
    }

    // Delta Project — global "Гидросеть" track advancement, once per generation.
    // Exposed as a standard action available to every player (not a card), so
    // the dedicated overlay can drive it. The stable English title is used for
    // client-side detection (findOptionPathByTitle) and is never mutated by i18n.
    if (this.game.gameOptions.deltaProjectExpansion &&
        this.deltaProjectData !== undefined &&
        this.deltaProjectData.usedThisGeneration !== true &&
        DeltaProjectExpansion.maxSteps(this) > 0) {
      action.options.push(
        new SelectOption('Advance on the Hydronetwork track', 'Advance').andThen(() => {
          // The input is kept by reference: `waiveReward` (the conscious
          // decline of a pos 7/9 target reward) is set on it by process()
          // BEFORE this callback runs.
          const input = new DeltaProjectInput(DeltaProjectExpansion.getValidAdvanceSteps(this),
            (steps) => DeltaProjectExpansion.plainPayment(this, steps));
          return input.andThen((amount) => {
            DeltaProjectExpansion.advance(this, amount, undefined, {
              waiveTargetReward: input.waiveReward,
              waivedTargetPositions: input.waivedSteps,
              plannedActions: input.plannedActions,
              plannedChoices: input.plannedChoices,
              answers: input.answers,
              payment: {
                energy: amount - input.steelSpent - input.cardSteelSpent,
                steel: input.steelSpent,
                cardSteel: input.cardSteelSpent,
              },
            });
            if (this.deltaProjectData !== undefined) {
              this.deltaProjectData.usedThisGeneration = true;
            }
            return undefined;
          });
        }));
    }

    // Convert Plants
    const convertPlants = new ConvertPlants();
    if (convertPlants.canAct(this)) {
      action.options.push(convertPlants.action(this));
    }

    // Convert Heat. Kelvinists kp03 swaps in a 6-heat variant in this slot.
    if (PartyHooks.shouldApplyPolicy(this, PartyName.KELVINISTS, 'kp03')) {
      if (KELVINISTS_POLICY_3.canAct(this)) {
        const option = KELVINISTS_POLICY_3.action(this);
        // The option's reading (PL-067): the formula and what the table answers — the same shape as the 8-heat one.
        option.metadata = heatConversionMetadata(this, 6);
        action.options.push(option);
      }
    } else {
      const convertHeat = new ConvertHeat();
      if (convertHeat.canAct(this)) {
        const option = new SelectOption('Convert 8 heat into temperature', 'Convert heat').andThen(() => {
          return convertHeat.action(this);
        });
        // The option's reading (PL-067): «8 → 0 heat · temperature −30 → −28 °C · +1 TR» and the table's answer, so the
        // console's one-press conversion opens its mini-stage exactly when something reacts.
        option.metadata = heatConversionMetadata(this, constants.HEAT_FOR_TEMPERATURE);
        if (convertHeat.warnings.size > 0) {
          option.warnings = Array.from(convertHeat.warnings);
          if (convertHeat.warnings.has('maxtemp')) {
            option.eligibleForDefault = false;
          }
        }
        action.options.push(option);
      }
    }

    // Turmoil
    const turmoilInput = TurmoilHandler.partyAction(this);
    if (turmoilInput !== undefined) {
      action.options.push(turmoilInput);
    }

    // Action cards
    if (this.getPlayableActionCards().length > 0) {
      action.options.push(this.playActionCard());
    }

    // CEO cards
    const ceoOpgAction = this.getPlayCeoOPGAction();
    if (ceoOpgAction !== undefined) {
      action.options.push(ceoOpgAction);
    }

    // Playable cards
    const playableCards = this.getPlayableCards();
    if (playableCards.length !== 0) {
      action.options.push(new SelectProjectCardToPlay(this, playableCards));
    }

    // Trade with colonies
    const coloniesTradeAction = this.colonies.coloniesTradeAction();
    if (coloniesTradeAction !== undefined) {
      action.options.push(coloniesTradeAction);
    }

    // Add delegates
    Turmoil.ifTurmoil(this.game, (turmoil) => {
      const input = turmoil.getSendDelegateInput(this);
      if (input !== undefined) {
        action.options.push(input);
      }
    });

    // Turmoil Redux: the vote, the party actions (Unity's free trade
    // rides the colony trade action above) and the ENACTED RESOLUTION'S
    // action — one family. PRESENCE is availability.
    const vote = ParliamentHandler.voteOption(this);
    if (vote !== undefined) {
      action.options.push(vote);
    }
    action.options.push(...ParliamentHandler.partyActionOptions(this));
    action.options.push(...ParliamentHandler.resolutionActionOptions(this));

    // End turn — never on a bonus action (there is no turn slot to give up).
    if (!bonusAction &&
      this.game.players.length > 1 &&
      this.actionsTakenThisRound > 0 &&
      !this.game.gameOptions.fastModeOption &&
      this.allOtherPlayersHavePassed() === false) {
      action.options.push(this.endTurnOption());
    }

    // Fund award
    const fundingCost = this.awardFundingCost();
    if (this.canAfford(fundingCost) && !this.game.allAwardsFunded()) {
      const remainingAwards = new OrOptions()
        .setTitle(message('Fund an award (${0} M€)', (b) => b.number(fundingCost)))
        .setButtonLabel('Confirm');
      remainingAwards.options = this.game.awards
        .filter((award: IAward) => this.game.hasBeenFunded(award) === false)
        .map((award: IAward) => this.fundAward(award));
      action.options.push(remainingAwards);
    }

    // Standard Projects
    action.options.push(this.getStandardProjectOption());

    // Pass — never on a bonus action. Passing during the PRELUDES phase put the
    // player into `passedPlayers` after the action phase had already cleared
    // it, so they sat out the whole of generation 1 (issue #5852).
    if (!bonusAction) {
      action.options.push(this.passOption());
    }

    // Sell patents
    const sellPatents = new SellPatentsStandardProject();
    if (sellPatents.canAct(this)) {
      action.options.push(sellPatents.action(this));
    }

    // Propose undo action only if you have done one action this turn. A bonus
    // action has no committed turn state behind it to roll back to — the undo
    // point is the prelude that granted it.
    if (!bonusAction && this.actionsTakenThisRound > 0 && this.game.gameOptions.undoOption) {
      action.options.push(new UndoActionOption());
    }

    return action;
  }

  private allOtherPlayersHavePassed(): boolean {
    const game = this.game;
    if (game.isSoloMode()) {
      return true;
    }
    const players = game.players;
    const passedPlayers = game.getPassedPlayers();
    return passedPlayers.length === players.length - 1 && passedPlayers.includes(this.color) === false;
  }

  public process(input: InputResponse): void {
    if (this.waitingFor === undefined || this.waitingForCb === undefined) {
      throw new Error('Not waiting for anything');
    }
    // A new input ends the visibility of the previous reveal result. The action
    // being processed now (if it's a reveal) sets a fresh one via recordReveal,
    // which survives because it runs AFTER this point.
    this.lastReveal = undefined;
    // Likewise the energy→heat conversion snapshot is consumed by the client's
    // one-shot transition animation; a new input means that moment has passed.
    // (For Supercapacitors the conversion is APPLIED inside this very input's
    // deferred callback, which runs after this line, so its snapshot survives.)
    this.energyHeatConversion = undefined;
    // …and the production phase's record, consumed by the same one-shot scene.
    this.productionIncome = undefined;
    // Likewise the ocean-adjacency breakdown: it exists only to let the premium
    // placement scene pay out one coin per ocean for the tile THIS input placed.
    // (The grant runs inside this very input, after this line, so its snapshot
    // survives — exactly like the reveal / conversion above.)
    this.lastOceanBonus = undefined;
    // …and what the enacted law paid on that placement (the same one-shot scene).
    this.lastPlacementLawPayout = undefined;
    // …and what a tile MOVE paid beyond its cell (the same one-shot landing scene).
    this.lastTileMoveReward = undefined;
    // The start-of-game setup reveal is a one-shot at the ceremony; the player's
    // next input (their first prelude / corp action) means that moment passed.
    this.startingSetup = undefined;
    const waitingFor = this.waitingFor;
    const waitingForCb = this.waitingForCb;
    const waitingForContext = this.waitingForContext;
    const waitingForSerial = this.waitingForSerial;
    // The card-intake law's R6: a batch's `pendingAnswer` means «this question
    // STILL STANDS». It is being answered now — whatever the answer draws opens
    // (or grows) a batch of its own, and an answer that draws nothing leaves
    // no place owed.
    for (const reveal of this.cardDrawReveals) {
      reveal.pendingAnswer = undefined;
    }
    this.waitingFor = undefined;
    this.waitingForCb = undefined;
    this.waitingForContext = undefined;
    const events = this.game?.events;
    try {
      // Optional inputs (draft re-pick) don't consume the player's clock.
      if (!waitingFor.optional) {
        this.timer.stop();
      }
      // Restore the prompt's correlation scope while resolving the response, so
      // the work it triggers (tile placement, picked card, …) stays in the chain.
      // …and so does the question the answer RETURNS: it is queued inside the same scope. Queued outside it, the second
      // prompt of a chain stood with no chain — and what its answer did was recorded nowhere: Focused Organization's
      // draw and its gained resource, gone from the journal, from the card's statistics and from the gate that holds a
      // half-told story (the engine fuzz's chip judge, 2026-12-12).
      const answer = () => this.defer(waitingFor.process(input, this));
      if (events !== undefined) {
        events.runWithContext(waitingForContext, answer);
      } else {
        answer();
      }
      waitingForCb();
      // A slot freed by its own answer: a seat that still owes the last sitting's confirmation (a foreign prompt
      // stood when the sitting ended) is asked it now — the soft gates never write over a standing prompt.
      if (this.waitingFor === undefined) {
        SittingAcks.offer(this);
      }
    } catch (err) {
      this.setWaitingFor(waitingFor, waitingForCb);
      // A REFUSED submit restores the SAME logical prompt — keep its identity,
      // or the client's stamp (still the one on screen) would fail the next,
      // corrected retry as «stale».
      this.waitingForSerial = waitingForSerial;
      this.waitingForContext = waitingForContext;
      throw err;
    }
    // THE LAW OF ACCESS, DIFFED (Turmoil Redux — PL-112): whatever this answer moved on the table (a cube placed or
    // taken back, a grant, a card that lowered the threshold) is announced now, as its own journal root — after the
    // answer's own chain closed, never inside it.
    this.game.parliament?.announceAccessChanges(this.game);
  }

  public getWaitingFor(): PlayerInput | undefined {
    return this.waitingFor;
  }

  /**
   * The correlation root of the chain this player's PENDING prompt belongs to,
   * if any — the prompt's captured scope means the chain may still grow when
   * they answer (a sub-prompt mid-action, a deferred victim pick). Read by
   * `Game.openEventCorrelations()` for the client's atomic-notification gate.
   */
  public openWaitingForCorrelation(): number | undefined {
    return this.waitingFor === undefined ? undefined : this.waitingForContext?.rootId;
  }

  /**
   * A QUESTION OF A PHASE — the research buy, a draft pick. It STARTS A NEW CHAIN: it is asked by the phase, never by
   * the action that happened to end the phase before it.
   *
   * A generation that ends inside somebody's action (MarsBot passing last — its whole turn is one journal chain) runs
   * the production and asks the next phase's questions INSIDE that action's event scope, and a prompt captures the
   * scope it is asked in (`waitingForContext`): the seat's answer then ran under it. So the research purchase's
   * payment was recorded IN MARSBOT's TURN (the journal's group, the stats, a notification's «вам −3 M€» with the
   * bot's turn for its cause), and that turn's correlation stayed OPEN for as long as the seats drafted and bought —
   * every notification of the chain held in «preparing» until the 90 s ceiling let it go («correlation N stayed open
   * … held by unknown» — the box's whole games, 2026-11-24; an engine probe over forty games: 77 research buys and 72
   * draft picks standing under `automa-turn` of another seat). The action menu is the same law for the action phase
   * (`takeAction` — «this prompt starts a new chain»).
   */
  public setPhaseQuestion(input: PlayerInput, cb: () => void = () => {}): void {
    this.waitingForContextOverride = null;
    try {
      this.setWaitingFor(input, cb);
    } finally {
      // (One-shot whatever happened: a question refused before it was written must not leave the next one chainless.)
      this.waitingForContextOverride = undefined;
    }
  }

  public setWaitingFor(input: PlayerInput, cb: () => void = () => {}): void {
    // A QUESTION NOBODY CAN ANSWER IS NEVER ASKED (`liveness/UnanswerablePrompt.ts` — the engine's own precedent is
    // `SelectSpace`): refused HERE, before anything of the seat is touched, so the action that would have asked it
    // fails where it runs and the seat keeps the question it had.
    refuseUnanswerableInput(this, input);
    // THE EARLY CLOSE of a sitting still running is a courtesy, never a question: anything the seat is asked supersedes
    // it (the sitting offers it again after the answer — `SittingAcks.offerEarly`).
    if (isEarlySittingAck(this.waitingFor)) {
      this.clearWaitingFor();
    }
    if (this.waitingFor !== undefined) {
      const message = `Overwriting waitingFor ${this.waitingFor.type} with ${input?.type}`;
      // THE SOFT GATES' TRAP: a prompt written over a sitting's confirmation (or the confirmation over a standing
      // prompt) is a publisher that forgot `holdsSittingAck` — a desync, never a warning. The specs make it throw.
      const strict = process.env.TM_STRICT_PROMPTS !== undefined && (isSittingAckPrompt(this.waitingFor) || isSittingAckPrompt(input));
      if (THROW_STATE_ERRORS || strict) {
        throw new Error(message);
      } else {
        console.warn(message);
      }
    }
    // Optional inputs (draft re-pick) don't consume the player's clock.
    if (!input.optional) {
      this.timer.start();
    }
    this.waitingFor = input;
    // A NEW prompt gets a NEW identity — the stamp the client echoes back on
    // submit, validated in the input routes (STALE_PROMPT on mismatch).
    this.waitingForSerial = ++nextWaitingForSerial;
    this.waitingForCb = cb;
    // `null` = «this prompt starts a new chain» (the action menu — see
    // `takeAction`); one-shot, so the very next prompt captures normally.
    this.waitingForContext = this.waitingForContextOverride === null ?
      undefined : input.eventScope ?? this.game?.events?.captureContext();
    this.waitingForContextOverride = undefined;
    // The card-intake law's R6: the open batch learns what it is waiting on.
    this.notePendingAnswer(input);
    // ── WHOSE ACTION RAISED THIS? ─────────────────────────────────────────
    // Every prompt the player is ever asked passes through here, and the event
    // recorder already knows whether a COPIED action is running (the scope the
    // deferred queue captures and restores). Stamping it here is what makes the
    // attribution complete BY CONSTRUCTION: no card marks anything, so no card
    // — including one written next year — can forget to.
    // Never overwritten: an input that named its own copy source keeps it.
    if (input.copiedActionSource === undefined) {
      input.copiedActionSource = this.game?.events?.currentCopiedCard();
    }
    this.game.inputsThisRound++;
  }

  /**
   * A version of setWaitingFor that does not discard a setWaitingFor call whe
   * this player is already waiting for something. Instead, it modifies the
   * current waitingFor by wrapping it with behavior that calls the next setWaitingFor
   * when it finishes.
   *
   * This was only built for the Philares/Final Greenery case. Might not work elsewhere.
   */
  public setWaitingForSafely(input: PlayerInput, cb: () => void = () => {}): void {
    if (this.waitingFor === undefined || isEarlySittingAck(this.waitingFor)) {
      this.setWaitingFor(input, cb);
    } else {
      const savedcb = this.waitingForCb;
      if (savedcb === undefined) {
        this.waitingForCb = cb;
      } else {
        this.waitingForCb = () => {
          savedcb();
          this.setWaitingForSafely(input, cb);
        };
      }
    }
  }

  public clearWaitingFor(): void {
    const waitingFor = this.waitingFor;
    this.waitingFor = undefined;
    this.waitingForCb = undefined;
    this.waitingForContext = undefined;
    // An optional input (draft re-pick) never started the clock, so don't stop it.
    if (waitingFor !== undefined && !waitingFor.optional) {
      this.timer.stop();
    }
  }

  public serialize(): SerializedPlayer {
    const result: SerializedPlayer = {
      id: this.id,
      user: this.user,
      // Used only during set-up
      pickedCorporationCard: this.pickedCorporationCard?.name,
      // Campaign mode (absent in ordinary games)
      campaignSeat: this.campaignSeat,
      campaignCarriedCards: this.campaignCarriedCards,
      campaignCarriedGranted: this.campaignCarriedGranted === true ? true : undefined,
      campaignMergeFeesPaid: this.campaignMergeFeesPaid > 0 ? this.campaignMergeFeesPaid : undefined,
      campaignMergeFeeOwed: this.campaignMergeFeeOwed > 0 ? this.campaignMergeFeeOwed : undefined,
      campaignBonusGranted: this.campaignBonusGranted === true ? true : undefined,
      initialCardSelectionDone: this.initialCardSelectionDone === true ? true : undefined,
      campaignTenders: this.campaignTenders !== undefined && this.campaignTenders.length > 0 ? this.campaignTenders : undefined,
      campaignTendersCompensated: this.campaignTendersCompensated === true ? true : undefined,
      campaignCarriedPreludes: this.campaignCarriedPreludes !== undefined && this.campaignCarriedPreludes.length > 0 ? this.campaignCarriedPreludes : undefined,
      campaignCarriedPreludesGranted: this.campaignCarriedPreludesGranted === true ? true : undefined,
      campaignLineageOverride: this.campaignLineageOverride,
      campaignStartingHandDiscount: this.campaignStartingHandDiscount > 0 ? this.campaignStartingHandDiscount : undefined,
      // Terraforming Rating
      terraformRating: this.terraformRating,
      hasIncreasedTerraformRatingThisGeneration: this.hasIncreasedTerraformRatingThisGeneration,
      terraformRatingFromCards: this.terraformRatingFromCards,
      terraformRatingSources: this.terraformRatingSources,
      // Resources
      megaCredits: this.megaCredits,
      megaCreditProduction: this.production.megacredits,
      steel: this.steel,
      steelProduction: this.production.steel,
      titanium: this.titanium,
      titaniumProduction: this.production.titanium,
      plants: this.plants,
      plantProduction: this.production.plants,
      energy: this.energy,
      energyProduction: this.production.energy,
      heat: this.heat,
      heatProduction: this.production.heat,
      // Resource values
      // The FIELDS, deliberately: the player's own value. A law's bonus is
      // read at the query, never saved (see the field declaration).
      titaniumValue: this.titaniumValue,
      steelValue: this.steelValue,
      // Helion
      canUseHeatAsMegaCredits: this.canUseHeatAsMegaCredits,
      // Martian Lumber Corp
      canUsePlantsAsMegaCredits: this.canUsePlantsAsMegacredits,
      // Luna Trade Federation
      canUseTitaniumAsMegacredits: this.canUseTitaniumAsMegacredits,
      preservationProgram: this.preservationProgram,
      trThisGeneration: this.trThisGeneration,
      // This generation / this round
      actionsTakenThisRound: this.actionsTakenThisRound,
      availableActionsThisRound: this.availableActionsThisRound,
      bonusActions: this.bonusActions,
      bonusActionsGranted: this.bonusActionsGranted,
      bonusActionSource: this.bonusActionSource,
      pendingBonusGains: this.pendingBonusGains,
      actionsThisGeneration: Array.from(this.actionsThisGeneration),
      pendingInitialActions: this.pendingInitialActions.map(toName),
      // Cards
      dealtCorporationCards: this.dealtCorporationCards.map(toName),
      dealtPreludeCards: this.dealtPreludeCards.map(toName),
      dealtCeoCards: this.dealtCeoCards.map(toName),
      dealtProjectCards: this.dealtProjectCards.map(toName),
      cardsInHand: this.cardsInHand.map(toName),
      pendingCardIntakes: this.pendingCardIntakes.map((intake) => ({
        id: intake.id,
        count: intake.count,
        cards: intake.cards.map(toName),
        cause: intake.cause,
      })),
      preludeCardsInHand: this.preludeCardsInHand.map(toName),
      ceoCardsInHand: Array.from(this.ceoCardsInHand).map(toName),
      playedCards: this.playedCards.serialize(),
      draftedCards: this.draftedCards.map(toName),
      ...(this.researchHand.length === 0 ? {} : {researchHand: this.researchHand.map(toName)}),
      // The BASE price only (see SerializedPlayer.cardCost) — tableau modifiers
      // are re-derived on load, so they can never be baked in twice.
      cardCost: this.baseCardCost,
      needsToDraft: this.needsToDraft,
      cardDiscount: this.colonies.cardDiscount,
      // Colonies
      fleetSize: this.colonies.getFleetSize(),
      tradesThisGeneration: this.colonies.usedTradeFleets,
      colonyTradeOffset: this.colonies.tradeOffset,
      colonyTradeDiscount: this.colonies.tradeDiscount,
      colonyVictoryPoints: this.colonies.victoryPoints,
      // Turmoil
      turmoilPolicyActionUsed: this.turmoilPolicyActionUsed,
      politicalAgendasActionUsedCount: this.politicalAgendasActionUsedCount,
      hasTurmoilScienceTagBonus: this.hasTurmoilScienceTagBonus,
      oceanBonus: this.oceanBonus,
      // Custom cards
      // Leavitt Station.
      scienceTagCount: this.tags.extraScienceTags,
      plantTagCount: this.tags.extraPlantTags,
      jovianTagCount: this.tags.extraJovianTags,
      // Ecoline
      plantsNeededForGreenery: this.plantsNeededForGreenery,
      // Lawsuit
      removingPlayers: this.removingPlayers,
      warmongerCards: this.warmongerCards,
      // Playwrights
      removedFromPlayCards: this.removedFromPlayCards.map(toName),
      // Standard Technology: Underworld
      standardProjectsThisGeneration: Array.from(this.standardProjectsThisGeneration),
      patentSalesThisGeneration: this.patentSalesThisGeneration,
      withinDeflectionZone: this.withinDeflectionZone,

      name: this.name,
      color: this.color,
      beginner: this.beginner,
      handicap: this.handicap,
      timer: this.timer.serialize(),
      // Stats
      actionsTakenThisGame: this.actionsTakenThisGame,
      victoryPointsByGeneration: this.victoryPointsByGeneration,
      totalDelegatesPlaced: this.totalDelegatesPlaced,
      underworldData: this.underworldData,
      alliedParty: this._alliedParty,
      draftHand: this.draftHand.map(toName),
      autoPass: this.autopass,
      globalParameterSteps: this.globalParameterSteps,
    };

    if (this.lastCardPlayed !== undefined) {
      result.lastCardPlayed = this.lastCardPlayed;
    }
    if (this.armedLawWaiver !== undefined) {
      result.armedLawWaiver = this.armedLawWaiver;
    }
    result.deltaProject = this.deltaProjectData;
    if (this.isMarsBot) {
      result.isMarsBot = true;
    }
    return result;
  }

  public static deserialize(d: SerializedPlayer): Player {
    const player = new Player(d.name, d.color, d.beginner, Number(d.handicap), d.id);

    player.actionsTakenThisGame = d.actionsTakenThisGame;
    player.actionsThisGeneration = new Set(d.actionsThisGeneration);
    player.actionsTakenThisRound = d.actionsTakenThisRound;
    player.availableActionsThisRound = d.availableActionsThisRound ?? 2;
    // Old saves predate bonus actions — 0 is the honest default (nothing owed).
    player.bonusActions = d.bonusActions ?? 0;
    player.bonusActionsGranted = d.bonusActionsGranted ?? 0;
    player.bonusActionSource = d.bonusActionSource;
    player.pendingBonusGains = [...(d.pendingBonusGains ?? [])];
    player.canUseHeatAsMegaCredits = d.canUseHeatAsMegaCredits;
    player.canUsePlantsAsMegacredits = d.canUsePlantsAsMegaCredits;
    player.canUseTitaniumAsMegacredits = d.canUseTitaniumAsMegacredits;
    player.baseCardCost = d.cardCost;
    player.colonies.cardDiscount = d.cardDiscount;
    player.colonies.tradeDiscount = d.colonyTradeDiscount;
    player.colonies.tradeOffset = d.colonyTradeOffset;
    player.colonies.setFleetSize(d.fleetSize);
    player.colonies.victoryPoints = d.colonyVictoryPoints;
    player.victoryPointsByGeneration = d.victoryPointsByGeneration;
    player.energy = d.energy;
    player.hasIncreasedTerraformRatingThisGeneration = d.hasIncreasedTerraformRatingThisGeneration;
    player.hasTurmoilScienceTagBonus = d.hasTurmoilScienceTagBonus;
    player.heat = d.heat;
    player.lastCardPlayed = d.lastCardPlayed;
    // An older save carries no law waiver — nothing armed (RX36).
    player.armedLawWaiver = d.armedLawWaiver;
    player.standardProjectsThisGeneration = new Set(d.standardProjectsThisGeneration);
    // An older save carries no sale count — none sold this generation (fast mode).
    player.patentSalesThisGeneration = d.patentSalesThisGeneration ?? 0;
    player.megaCredits = d.megaCredits;
    player.needsToDraft = d.needsToDraft;
    player.oceanBonus = d.oceanBonus;
    player.plants = d.plants;
    player.plantsNeededForGreenery = d.plantsNeededForGreenery;
    player.production.override(Units.of({
      energy: d.energyProduction,
      heat: d.heatProduction,
      megacredits: d.megaCreditProduction,
      plants: d.plantProduction,
      steel: d.steelProduction,
      titanium: d.titaniumProduction,
    }));
    player.removingPlayers = d.removingPlayers;
    player.warmongerCards = d.warmongerCards ?? 0;
    player.tags.extraScienceTags = d.scienceTagCount;
    player.tags.extraPlantTags = d.plantTagCount;
    player.tags.extraJovianTags = d.jovianTagCount ?? 0;
    player.steel = d.steel;
    player.steelValue = d.steelValue;
    player.terraformRating = d.terraformRating;
    player.terraformRatingFromCards = d.terraformRatingFromCards ?? 0;
    player.terraformRatingSources = d.terraformRatingSources !== undefined ? [...d.terraformRatingSources] : [];
    player.titanium = d.titanium;
    player.titaniumValue = d.titaniumValue;
    player.totalDelegatesPlaced = d.totalDelegatesPlaced;
    player.colonies.usedTradeFleets = d.tradesThisGeneration;
    player.turmoilPolicyActionUsed = d.turmoilPolicyActionUsed;
    player.politicalAgendasActionUsedCount = d.politicalAgendasActionUsedCount;
    player.user = d.user;

    // Rebuild removed from play cards (Playwrights, Odyssey)
    player.removedFromPlayCards = cardsFromJSON(d.removedFromPlayCards);

    if (d.pickedCorporationCard !== undefined) {
      player.pickedCorporationCard = newCorporationCard(d.pickedCorporationCard);
    }
    // Campaign mode — absent in ordinary saves.
    player.campaignSeat = d.campaignSeat;
    player.campaignCarriedCards = d.campaignCarriedCards;
    player.campaignCarriedGranted = d.campaignCarriedGranted ?? false;
    player.campaignMergeFeesPaid = d.campaignMergeFeesPaid ?? 0;
    player.campaignMergeFeeOwed = d.campaignMergeFeeOwed ?? 0;
    player.campaignBonusGranted = d.campaignBonusGranted ?? false;
    player.initialCardSelectionDone = d.initialCardSelectionDone ?? false;
    player.campaignTenders = d.campaignTenders;
    player.campaignTendersCompensated = d.campaignTendersCompensated ?? false;
    player.campaignCarriedPreludes = d.campaignCarriedPreludes;
    player.campaignCarriedPreludesGranted = d.campaignCarriedPreludesGranted ?? false;
    player.campaignLineageOverride = d.campaignLineageOverride;
    player.campaignStartingHandDiscount = d.campaignStartingHandDiscount ?? 0;

    player.dealtCorporationCards = corporationCardsFromJSON(d.dealtCorporationCards);
    player.dealtPreludeCards = preludesFromJSON(d.dealtPreludeCards);
    player.dealtCeoCards = ceosFromJSON(d.dealtCeoCards);
    player.dealtProjectCards = cardsFromJSON(d.dealtProjectCards);
    player.deltaProjectData = d.deltaProject;
    player.cardsInHand = cardsFromJSON(d.cardsInHand);
    // Old saves have no intakes — degrade to an empty queue; a save written
    // before the cause became data carries the flat card fields, which ARE
    // the card cause (an older intake can only have come from a card).
    player.pendingCardIntakes = (d.pendingCardIntakes ?? []).map((intake) => ({
      id: intake.id,
      count: intake.count,
      cards: cardsFromJSON(intake.cards),
      cause: intake.cause ?? {
        kind: 'card' as const,
        effectCard: intake.effectCard as CardName,
        effectCardOwner: intake.effectCardOwner ?? 'initiator',
        initiator: intake.initiator as Color,
        ...(intake.triggerCard === undefined ? {} : {triggerCard: intake.triggerCard}),
      },
    }));
    // I don't like "as IPreludeCard" but this is pretty safe.
    player.preludeCardsInHand = cardsFromJSON(d.preludeCardsInHand) as Array<IPreludeCard>;
    player.ceoCardsInHand = new Set(ceosFromJSON(d.ceoCardsInHand));
    player.playedCards.deserialize(d.playedCards);
    // A FIRST ACTION OWED IS THE CORPORATION ON THE TABLEAU — the one object `playCorporationCard` put in both lists,
    // and `takeAction` finds it by: with every award funded Vitor's is skipped (`filter((card) => card !== vitor)`).
    // Rebuilt as a card of its own, the loaded seat's was never that object: the live table asked its action menu, the
    // same save loaded asked «Take first action of Vitor» — a free award with none left (#270, the engine fuzz's reload
    // judge). A name the tableau does not hold (a save older than its corporation's play) is a card of its own, as before.
    player.pendingInitialActions = (d.pendingInitialActions ?? []).flatMap((name) => {
      const played = player.tableau.get(name);
      return played !== undefined && isICorporationCard(played) ? [played] : corporationCardsFromJSON([name]);
    });
    player.draftedCards = cardsFromJSON(d.draftedCards);
    player.researchHand = cardsFromJSON(d.researchHand ?? []);
    player.autopass = d.autoPass ?? false;
    player.preservationProgram = d.preservationProgram ?? false;
    // TODO(kberg): remove ?? 0 by 2026-11-01
    player.trThisGeneration = d.trThisGeneration ?? 0;

    player.timer = Timer.deserialize(d.timer);
    // Older saved games only have afterFirstAction, which is false for a player who has a corporation but hasn't acted yet.
    if (d.timer.afterFirstAction !== undefined && (player.pickedCorporationCard !== undefined || player.playedCards.corporations().length > 0)) {
      player.timer.enable();
    }
    player.underworldData = d.underworldData;

    if (d.alliedParty !== undefined) {
      player._alliedParty = d.alliedParty;
    }

    player.draftHand = cardsFromJSON(d.draftHand);
    if (d.globalParameterSteps) {
      player.globalParameterSteps = {...DEFAULT_GLOBAL_PARAMETER_STEPS, ...d.globalParameterSteps};
    }
    player.withinDeflectionZone = d.withinDeflectionZone ?? false;
    player.isMarsBot = d.isMarsBot ?? false;
    return player;
  }

  /* Shorthand for deferring things */
  public defer(input: PlayerInput | undefined | void | (() => PlayerInput | undefined), priority: Priority = Priority.DEFAULT): void {
    if (input === undefined) {
      return;
    }
    const cb = typeof(input) === 'function' ? input : () => input;
    const action = new SimpleDeferredAction(this, cb, priority);
    this.game.defer(action);
  }

  public runWhenEmpty(cb: () => void): () => void {
    const f = () => {
      if (this.game.deferredActions.length === 0) {
        cb();
        return;
      }
      this.game.deferredActions.runAll(() => f());
    };
    return f;
  }
}

/**
 * The card's own reserve PLUS a bill paid first out of the same pockets
 * (`PlayabilityOptions.reserve` — Live Experiments RX36). Read-only.
 */
function withExtraReserve(units: Units, extra: Partial<Units> | undefined): Units {
  if (extra === undefined || Units.isEmpty(extra)) {
    return units;
  }
  const sum: Partial<Units> = {};
  for (const key of Units.keys) {
    sum[key] = units[key] + (extra[key] ?? 0);
  }
  return Units.of(sum);
}
