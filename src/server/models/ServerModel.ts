import {campaignLineageOf} from '../campaign/CampaignMissionSetup';
import {CardModel} from '../../common/models/CardModel';
import {owedGainFacts} from './owedGains';
import {railGainsOf} from './railGains';
import {ratingSkipMarkOf} from './skippedRating';
import {Color} from '../../common/Color';
import {IGame} from '../IGame';
import {GameOptions} from '../game/GameOptions';
import {SimpleGameModel} from '../../common/models/SimpleGameModel';
import {GameOptionsModel} from '../../common/models/GameOptionsModel';
import {Board} from '../boards/Board';
import {Space} from '../boards/Space';
import {IPlayer} from '../IPlayer';
import {SelectPaymentModel} from '../../common/models/PlayerInputModel';
import type {SelectPaymentDeferred} from '../deferredActions/SelectPaymentDeferred';
import {PlayerInput} from '../PlayerInput';
import {PlayerInputModel, WorldGovernmentPromptMeta} from '../../common/models/PlayerInputModel';
import {MaCostsModel, PlayerViewModel, Protection, PublicPlayerModel, WaitingForKind} from '../../common/models/PlayerModel';
import {SpaceHighlight, SpaceModel} from '../../common/models/SpaceModel';
import {TileType} from '../../common/TileType';
import {buriedOceanOf} from '../../common/boards/cellPieces';
import {Phase} from '../../common/Phase';
import {Resource} from '../../common/Resource';
import {CardResource} from '../../common/CardResource';
import {ClaimedMilestoneModel, MilestoneScore} from '../../common/models/ClaimedMilestoneModel';
import {AutomaDeltaProject} from '../automa/AutomaDeltaProject';
import {DeltaProjectExpansion} from '../delta/DeltaProjectExpansion';
import {AutomaState} from '../automa/AutomaState';
import {AutomaColonies} from '../automa/AutomaColonies';
import {AutomaCorporations} from '../automa/corps/AutomaCorporations';
import {MarsBotCorpModel, marsBotCorpInfo} from '../../common/automa/MarsBotCorpData';
import {AutomaMAEvaluation} from '../automa/AutomaMAEvaluation';
import {milestoneThreshold} from '../milestones/IMilestone';
import {FundedAwardModel, AwardScore} from '../../common/models/FundedAwardModel';
import {getTurmoilModel} from '../models/TurmoilModel';
import {getParliamentModel} from '../parliament/ParliamentModel';
import {ParliamentHandler} from '../parliament/ParliamentHandler';
import {GameModel} from '../../common/models/GameModel';
import {MarsBotModel} from '../../common/models/MarsBotModel';
import {corporateCompetitionLines} from '../automa/ma/botMACompetition';
import {botMilestoneThresholds, botRuleLines, botSetBriefing} from '../automa/ma/botMABriefing';
import {createPathfindersModel} from './PathfindersModel';
import {MoonModel} from '../../common/models/MoonModel';
import {CardName} from '../../common/cards/CardName';
import {AwardScorer} from '../awards/AwardScorer';
import {SpaceId} from '../../common/Types';
import {cardsToModel, coloniesToModel} from './ModelUtils';
import {ColoniesHandler} from '../colonies/ColoniesHandler';
import {ColonyTradeBlockModel} from '../../common/models/ColonyModel';
import {newPrelude, newProjectCard} from '../createCard';
import {runId} from '../utils/server-ids';
import {toName} from '../../common/utils/utils';
import {MAX_AWARDS} from '../../common/constants';
import {isActionMenuTitle} from '../../common/inputs/actionMenuTitles';
import {Message} from '../../common/logs/Message';
import {PartyHooks} from '../turmoil/parties/PartyHooks';
import {PartyName} from '../../common/turmoil/PartyName';
import {ConvertPlants} from '../cards/base/standardActions/ConvertPlants';
import {ConvertHeat} from '../cards/base/standardActions/ConvertHeat';
import {potentialActions, potentialHydroAdvance} from './potentialActions';
import {landedAnswerAddresses, parkedAnswerRoles, parkedBatchTailLength, parkedStagedPlacement} from '../inputs/deferredInputBatch';
import {KELVINISTS_POLICY_3} from '../turmoil/parties/Kelvinists';
import {armedPlayEffectsOf} from '../cards/armedPlayEffects';
import {ArmedPlayEffectModel} from '../../common/models/ArmedPlayEffectModel';
import {noteUnanswerablePrompt} from '../liveness/UnanswerablePrompt';

const DEFAULT_HEAT_FOR_TEMPERATURE = 8;
const KELVINISTS_HEAT_FOR_TEMPERATURE = 6;

// Title patterns for Turmoil delegate / ruling-party prompts. These are set
// in `SendDelegateToArea` (configurable per call) and `ChooseRulingPartyDeferred`.
const DELEGATE_TITLE_PATTERNS = [
  'Select new ruling party',
  'Select where to send a delegate',
  'Send a delegate', // matches the "Send a delegate in an area …" variants
];

/** The seat's armed one-play effects (TR49 class), present only when something is armed. */
function armedPlayEffectsField(player: IPlayer): {armedPlayEffects?: ReadonlyArray<ArmedPlayEffectModel>} {
  const armed = armedPlayEffectsOf(player);
  return armed.length > 0 ? {armedPlayEffects: armed} : {};
}

function titleText(title: string | Message | undefined): string {
  if (title === undefined) {
    return '';
  }
  return typeof title === 'string' ? title : title.message;
}

/**
 * True iff the player's current pending PlayerInput is the standard
 * action-selection prompt — i.e. they're being asked "what action do
 * you want to take?" rather than being mid-card or mid-sub-prompt.
 * The action menu's title is set in `Player.getActions()`.
 */
function isInActionSelectionPhase(input: PlayerInput | undefined): boolean {
  if (!input) {
    return false;
  }
  return isActionMenuTitle(titleText(input.title));
}

/**
 * Classifies a player's pending PlayerInput into one of the
 * cross-phase prompt kinds (`globalsupport` / `delegate`) the status
 * label distinguishes. Returns undefined for anything else — the label
 * then falls back to a phase-derived value (turn / drafting / …).
 *
 * The walk is depth-limited and only descends OrOptions / AndOptions
 * containers (sub-prompts like SelectSpace, SelectCard never carry a
 * cross-phase title we'd match on).
 */
function detectWaitingForKind(input: PlayerInput | undefined): WaitingForKind | undefined {
  if (input === undefined) {
    return undefined;
  }
  // THE FINALE: the final greenery prompt carries its own structural marker at the top — the seat's chip reads
  // «ОЗЕЛЕНЕНИЕ» (and the console's finale context knows WHO is placing), never the phase-derived «ДЕЙСТВИЕ».
  if (input.finalGreeneryPrompt !== undefined) {
    return 'finalgreenery';
  }
  // THE SOFT GATES: the seat still reads its sitting (its confirmation «Закрыть заседание» stands) while the next
  // generation already runs around it — its chip reads «ЗАСЕДАНИЕ», never the phase-derived «ПОКУПКА КАРТ».
  if (input.parliamentPhasePrompt !== undefined) {
    return 'sitting';
  }
  // NB: a card-granted BONUS action is deliberately NOT a kind here. It is a
  // whole TURN, not one prompt — the player plays a card and the next three
  // prompts are a payment, a placement and a triggered effect, none of which
  // carry the menu's marker. The status label reads the LEDGER
  // (`PublicPlayerModel.bonusActions`) instead, so it holds for the whole
  // window and for every seat.
  let result: WaitingForKind | undefined;
  const visit = (node: PlayerInput, depth: number): boolean => {
    if (depth > 3) {
      return false;
    }
    // Turmoil Redux: a STANDALONE delegate prompt (the chairman seat, a
    // reserve vote's own party pick) carries a structural marker — read it
    // first. Only at the TOP: the action menu nests the vote option, and the
    // menu is a whole turn, not a delegate pick.
    if (depth === 0 && (node as unknown as {votePrompt?: unknown}).votePrompt !== undefined) {
      result = 'delegate';
      return true;
    }
    // The World Government's question is read by its MARKER (P67 · GK — never its title). Only the GENERATION's own
    // step is the seat's «government support»: a card's action acting as the government stays an action-phase turn.
    const wgt = (node as unknown as {worldGovernmentPrompt?: WorldGovernmentPromptMeta}).worldGovernmentPrompt;
    if (wgt !== undefined) {
      if (wgt.source === 'solar-phase') {
        result = 'globalsupport';
        return true;
      }
      return false;
    }
    const title = titleText(node.title);
    if (DELEGATE_TITLE_PATTERNS.some((p) => title.includes(p))) {
      result = 'delegate';
      return true;
    }
    // Only OrOptions / AndOptions expose nested options at this layer.
    const options = (node as unknown as {options?: ReadonlyArray<PlayerInput>}).options;
    if (Array.isArray(options)) {
      for (const child of options) {
        if (visit(child, depth + 1)) {
          return true;
        }
      }
    }
    return false;
  };
  visit(input, 0);
  return result;
}

export class Server {
  public static getSimpleGameModel(game: IGame): SimpleGameModel {
    return {
      activePlayer: game.activePlayer.color,
      id: game.id,
      name: game.name,
      phase: game.phase,
      players: game.playersInGenerationOrder.map((player) => ({
        color: player.color,
        id: player.id,
        name: player.name,
      })),
      spectatorId: game.spectatorId,
      gameOptions: this.getGameOptionsAsModel(game.gameOptions),
      lastSoloGeneration: game.lastSoloGeneration(),
      expectedPurgeTimeMs: game.expectedPurgeTimeMs(),
    };
  }

  public static getGameModel(game: IGame, viewer?: IPlayer): GameModel {
    const turmoil = getTurmoilModel(game);

    return {
      aresData: game.aresData,
      aresAdjacencyGrants: game.aresAdjacencyGrants.length > 0 ? game.aresAdjacencyGrants : undefined,
      tileMoves: game.tileMoves.length > 0 ? game.tileMoves : undefined,
      cardAdjacencyPayouts: game.cardAdjacencyPayouts.length > 0 ? game.cardAdjacencyPayouts : undefined,
      tilePlacements: game.tilePlacements.length > 0 ? game.tilePlacements : undefined,
      cellResourcePayouts: game.cellResourcePayouts.length > 0 ? game.cellResourcePayouts : undefined,
      scaleStepRewards: game.scaleStepRewards.length > 0 ? game.scaleStepRewards : undefined,
      parameterSwings: game.parameterSwings.length > 0 ? game.parameterSwings : undefined,
      cardReactions: game.cardReactions.length > 0 ? game.cardReactions : undefined,
      awards: this.getAwards(game),
      colonies: coloniesToModel(game, game.colonies, false, true),
      deckSize: game.projectDeck.drawPile.length,
      discardPileSize: game.projectDeck.discardPile.length,
      // The PRELUDE deck, counted only where it exists — a mid-game prelude pick (P91 WG Project) deals off it, and the
      // console stands it up as an object inside the pick (no HUD stack).
      ...(game.gameOptions.preludeExtension || game.preludeDeck.drawPile.length + game.preludeDeck.discardPile.length > 0 ? {preludeDeckSize: game.preludeDeck.drawPile.length, preludeDiscardSize: game.preludeDeck.discardPile.length} : {}),
      discardedColonies: game.discardedColonies.map(toName),
      expectedPurgeTimeMs: game.expectedPurgeTimeMs(),
      gameAge: game.gameAge,
      gameOptions: this.getGameOptionsAsModel(game.gameOptions),
      generation: game.getGeneration(),
      globalsPerGeneration: game.gameIsOver() ? game.globalsPerGeneration : [],
      isSoloModeWin: game.isSoloModeWin(),
      openEventCorrelations: game.openEventCorrelations(),
      isTerraformed: game.marsIsTerraformed(),
      lastSoloGeneration: game.lastSoloGeneration(),
      milestones: this.getMilestones(game),
      moon: this.getMoonModel(game),
      name: game.name,
      oceans: game.board.getOceanSpaces().length,
      oxygenLevel: game.getOxygenLevel(),
      passedPlayers: game.getPassedPlayers(),
      // The FINAL GREENERY phase's facts — present only while it stands (its seats' statuses, the console's finale context).
      finalGreenery: game.finalGreeneryInProgress() ? {done: game.getDonePlayers()} : undefined,
      pathfinders: createPathfindersModel(game),
      parliament: getParliamentModel(game, viewer),
      automa: this.getAutomaModel(game),
      phase: game.phase,
      // P67 · GL — a player acting as the World Government mid-action: the generation is NOT in its solar phase.
      worldGovernmentAct: game.worldGovernmentAct === undefined ? undefined :
        {player: game.worldGovernmentAct.player.color, asker: game.worldGovernmentAct.asker},
      spaces: this.getSpaces(game.board, game.gagarinBase, game.stJosephCathedrals, game.nomadSpace),
      spectatorId: game.spectatorId,
      standardProjects: game.getStandardProjects().map((sp) => ({name: sp.name, cost: sp.cost})),
      step: game.lastSaveId,
      temperature: game.getTemperature(),
      tags: game.tags,
      turmoil: turmoil,
      undoCount: game.undoCount,
      venusScaleLevel: game.getVenusScaleLevel(),
      scaleBonusClaims: Object.fromEntries(game.scaleBonusClaims),
    };
  }

  public static getPlayerModel(player: IPlayer): PlayerViewModel {
    const game = player.game;

    const players: Array<PublicPlayerModel> = game.playersInGenerationOrder.map((p) => this.getPlayer(p, p.color === player.color));

    const thisPlayerIndex = players.findIndex((p) => p.color === player.color);
    const thisPlayer: PublicPlayerModel = players[thisPlayerIndex];
    const owed = owedGainFacts(player);

    const rv: PlayerViewModel = {
      cardsInHand: cardsToModel(player, player.cardsInHand, {showCalculatedCost: true, unplayableReasons: true}),
      ceoCardsInHand: cardsToModel(player, Array.from(player.ceoCardsInHand)),
      dealtCorporationCards: cardsToModel(player, player.dealtCorporationCards),
      dealtPreludeCards: cardsToModel(player, player.dealtPreludeCards),
      dealtCeoCards: cardsToModel(player, player.dealtCeoCards),
      dealtProjectCards: cardsToModel(player, player.dealtProjectCards),
      // `unplayableReasons` too: the drafted shelf is the viewer's OWN
      // mid-draft evaluation surface (the workspace's inspect zone and the
      // wait popover browse it in the draft voice) — same options as the
      // packet the pick prompt serializes, so the two can never disagree.
      draftedCards: cardsToModel(player, player.draftedCards, {showCalculatedCost: true, unplayableReasons: true}),
      game: this.getGameModel(player.game, player),
      id: player.id,
      runId: runId,
      answersTaken: player.answersTaken,
      ...(owed.length > 0 ? {owed} : {}),
      pickedCorporationCard: player.pickedCorporationCard ? cardsToModel(player, [player.pickedCorporationCard]) : [],
      // CAMPAIGN, self-only (this whole model IS the owner's view): the
      // project cards carried from the previous mission — the «Наследие»
      // stage renders them FACE UP exactly like the bought projects, from the
      // first deployment frame. Identities stay private to everyone else (the
      // shared models never carry this). Undefined outside campaigns.
      campaignCarriedCards: player.campaignCarriedCards !== undefined && player.campaignCarriedCards.length > 0 ?
        cardsToModel(player, player.campaignCarriedCards.flatMap((name) => {
          const card = newProjectCard(name);
          return card === undefined ? [] : [card];
        })) :
        undefined,
      campaignBonusGranted: player.game.gameOptions.campaign !== undefined ?
        player.campaignBonusGranted === true : undefined,
      // CAMPAIGN «ТЕНДЕРЫ», self-only: the carried preludes beside the carried
      // projects, and the player's tenders with their status.
      campaignCarriedPreludes: player.campaignCarriedPreludes !== undefined && player.campaignCarriedPreludes.length > 0 ?
        cardsToModel(player, player.campaignCarriedPreludes.flatMap((name) => {
          const card = newPrelude(name);
          return card === undefined ? [] : [card];
        })) :
        undefined,
      campaignLineage: player.game.gameOptions.campaign !== undefined && !player.isMarsBot ?
        [...campaignLineageOf(player)] : undefined,
      campaignTenders: player.campaignTenders !== undefined && player.campaignTenders.length > 0 ?
        player.campaignTenders.map((t) => ({instance: t.instance, id: t.id, status: t.status})) :
        undefined,
      preludeCardsInHand: cardsToModel(player, player.preludeCardsInHand),
      pendingInitialActions: player.pendingInitialActions.map((c) => c.name),
      ...(player.cardPaymentOwed !== undefined ? {cardPaymentOwed: {...player.cardPaymentOwed}} : {}),
      thisPlayer: thisPlayer,
      railGains: railGainsOf(player),
      waitingFor: this.getWaitingFor(player, player.getWaitingFor()),
      // A staged cell parked behind an interloper prompt (deferredInputBatch)
      // — the client's honest «committed, one more prompt first» witness.
      stagedPlacementPending: parkedStagedPlacement(player),
      // …and how many answers of the last batch are still parked (the client's «re-asked» witness forgets a batch
      // whose answers have all landed).
      ...(parkedBatchTailLength(player) > 0 ? {preselectParked: parkedBatchTailLength(player), preselectParkedRoles: parkedAnswerRoles(player)} : {}),
      ...(landedAnswerAddresses(player).length > 0 ? {preselectLanded: landedAnswerAddresses(player)} : {}),
      players: players,
      autopass: player.autopass,
      cardDrawReveals: player.cardDrawReveals.map((r) => ({
        id: r.id,
        actionId: r.actionId,
        source: r.source,
        // The runs of `cards` by cause («ОДНО ДЕЙСТВИЕ — ОДИН ЗАБОР»): a
        // merged segment's search tape serializes like the batch-level one.
        segments: r.segments.map((s) => ({
          source: s.source,
          count: s.count,
          role: s.role,
          sequence: s.sequence?.map((step) => ({
            card: cardsToModel(player, [step.card], {showCalculatedCost: true, unplayableReasons: true})[0],
            matched: step.matched,
            failedTags: step.failedTags,
          })),
          search: s.search,
          exhausted: s.exhausted,
        })),
        sealed: r.sealed === true ? true : undefined,
        pendingAnswer: r.pendingAnswer,
        // Same options as cardsInHand so reveal cards render identically.
        cards: cardsToModel(player, r.cards, {showCalculatedCost: true, unplayableReasons: true}),
        // The conditional search's reveal order (present only when it really
        // discarded something). Serialized with the SAME options so a
        // discarded card renders exactly like a kept one. These names are
        // already public — Deck logs the discards to the shared game log —
        // and this whole model is the requesting player's own view anyway.
        sequence: r.sequence?.map((step) => ({
          card: cardsToModel(player, [step.card], {showCalculatedCost: true, unplayableReasons: true})[0],
          matched: step.matched,
          // The tag that threw this card away (a negative filter) — the tray names it.
          failedTags: step.failedTags,
        })),
        // A filtered search's RULE and whether it ran out of cards — the
        // summary and the tray read both (CardDrawRevealModel.search / exhausted).
        search: r.search,
        exhausted: r.exhausted,
        // The cards the RULES already discarded (a mandatory discard with no other card in hand) — shown leaving,
        // never offered to be taken (CardDrawRevealModel.autoDiscarded).
        autoDiscarded: r.autoDiscarded?.map((card) => card.name),
      })),
      // Self-only (this whole model IS the requesting player's view) + transient:
      // the result of the player's most recent reveal/deck-check action, for the
      // premium reveal-result overlay. Already a serialized RevealResultModel.
      lastReveal: player.lastReveal,
      // Self-only + transient: the energy→heat conversion that just happened in
      // this player's production phase, for the premium paired transition
      // animation. Already a serialized EnergyHeatConversionModel (or undefined).
      energyHeatConversion: player.energyHeatConversion,
      // Self-only + transient: the RECORD of the production phase that just paid
      // this player (TR61 — the console's generation scene plays it). Already a
      // serialized ProductionIncomeModel (or undefined).
      productionIncome: player.productionIncome,
      // Self-only + transient: which adjacent oceans just paid this player's
      // placement bonus (and how much each), for the premium per-ocean coin
      // payout. Already a serialized OceanAdjacencyBonusModel (or undefined).
      lastOceanBonus: player.lastOceanBonus,
      // Self-only + transient: what the enacted LAW paid on this placement —
      // the premium scene's own extra wave. Already a serialized
      // PlacementLawPayoutModel (or undefined).
      lastPlacementLawPayout: player.lastPlacementLawPayout,
      // Self-only + transient: what a tile MOVE paid beyond its cell (its rating
      // and the table's measured answer) — the landing scene's own last beats.
      // Already a serialized TileMoveRewardModel (or undefined).
      lastTileMoveReward: player.lastTileMoveReward,
      // Self-only + transient: the start-of-game corporation setup (starting
      // bonuses + card payment) for the premium start-flow reveal stages.
      // Already a serialized StartingSetupModel (or undefined).
      startingSetup: player.startingSetup,
      // Self-only + transient: the atomic reward manifest of this player's
      // most recent colony trade (income at the pre-reset track position,
      // per-cube colony bonuses + recipients, pre/post track positions).
      // Persists until the next trade overwrites it — the client
      // de-duplicates by tradeId and only plays a trade it armed itself.
      colonyTradeManifest: player.colonyTradeManifest,
      // The LIVE claim/fund prices, straight off the engine methods the action
      // itself charges with — never the raw constants (Van Allen / Nirgal make
      // them free, Staged Protests adds 8, the award price climbs with each
      // funding). The console's Milestones/Awards workspace shows this number
      // and submits against it.
      maCosts: {
        milestone: player.milestoneCost(),
        award: player.awardFundingCost(),
        ...maPriceCauses(player),
        ...maPaymentPreviews(player),
      },
    };
    return rv;
  }

  // The cards currently hosted on Self-replicating Robots. Built through the
  // shared `cardsToModel` so they carry the SAME data a normal hand card does:
  // `isSelfReplicatingRobotsCard` + the resource count (set by cardsToModel for
  // hosted cards), the DISCOUNTED `calculatedCost` (getCardCost applies the SRR
  // discount), and — only for the viewer's OWN model — structured
  // `unplayableReasons`. The reasons let the КАРТЫ В РУКЕ overlay show a hosted
  // card that can't be afforded/played right now as a proper rules block (with
  // the deficit/requirement popover) instead of a misleading "not your turn".
  public static getSelfReplicatingRobotsTargetCards(player: IPlayer, modelIsForThisPlayer: boolean): Array<CardModel> {
    return [...cardsToModel(player, player.getSelfReplicatingRobotsTargetCards(), {
      showResources: true,
      showCalculatedCost: true,
      unplayableReasons: modelIsForThisPlayer,
    })];
  }

  /** How many recent turn scripts ride the model (the client archives them). */
  private static readonly MODEL_TURN_HISTORY = 8;

  /** The bot's corporation as open information: identity reference, card
   *  resources and the public statistic counters. */
  private static getAutomaCorpModel(game: IGame, automa: AutomaState): MarsBotCorpModel {
    if (automa.corporation === undefined) {
      throw new Error('MarsBot has no corporation');
    }
    const info = marsBotCorpInfo(automa.corporation);
    const resource = automa.corpResourceKind ?? info.resource;
    return {
      id: info.id,
      original: info.original,
      startingTags: info.startingTags,
      // The kind currently on the card: C43's slot takes either cube colour,
      // and the face has to draw the one that is actually waiting there.
      ...(resource !== undefined ? {resource} : {}),
      resources: automa.corpResources,
      cubes: AutomaCorporations.cubeModels(game),
      whiteMarkerTracks: AutomaCorporations.whiteMarkerTrackIndexes(game),
      stats: {...automa.corpStats},
    };
  }

  /**
   * The public MarsBot state: tracks with regression markers, deck COUNTS
   * (contents/order stay hidden — face-down decks), the open discards, the
   * played pile, floaters and the shipping storage. Everything mirrors the
   * physically-open information of the tabletop game.
   */
  private static getAutomaModel(game: IGame): MarsBotModel | undefined {
    const automa = game.automa;
    if (automa === undefined) {
      return undefined;
    }
    const model: MarsBotModel = {
      difficulty: automa.difficulty,
      ...(automa.corporation !== undefined ? {corporation: Server.getAutomaCorpModel(game, automa)} : {}),
      ...(automa.holdings.length > 0 ? {
        holdings: AutomaCorporations.dividends(game).map((d) => ({id: d.corporation, dividend: {vp: d.vp, terms: d.terms}})),
      } : {}),
      tracks: automa.board.tracks.map((t) => ({
        tags: t.definition.tags,
        position: t.position,
        maxPosition: t.maxPosition,
        layout: t.definition.layout,
        regressed: Array.from(t.regressedPositions),
      })),
      actionDeckSize: automa.actionDeck.length,
      bonusDeckSize: automa.bonusDeck.length,
      bonusDiscard: [...automa.bonusDiscard],
      recurringBonusCards: [...automa.recurringBonusCards],
      destroyedBonusCards: [...automa.destroyedBonusCards],
      playedPile: [...automa.playedPile],
      floaters: automa.floaters,
    };
    if (automa.revealedCard !== undefined) {
      model.revealedCard = automa.revealedCard;
    }
    if (automa.lastTurn !== undefined) {
      model.lastTurn = automa.lastTurn;
    }
    if (automa.turnHistory.length > 0) {
      // A bounded tail keeps the payload small; the client archives what it sees.
      model.turnHistory = automa.turnHistory.slice(-Server.MODEL_TURN_HISTORY);
    }
    if (game.gameOptions.coloniesExtension) {
      model.shippingStorage = {...automa.shippingStorage};
      model.secondFleetUnlocked = automa.secondFleetUnlocked;
      model.tradeFleets = AutomaColonies.botFleetCount(game);
    }
    if (automa.instantWin) {
      model.instantWin = true;
    }
    if (game.gameOptions.deltaProjectExpansion) {
      model.deltaPower = {
        available: AutomaDeltaProject.availablePower(game),
        consumed: automa.deltaPowerConsumed,
      };
    }
    if (automa.mat !== undefined) {
      model.competition = corporateCompetitionLines(game);
      model.briefing = botSetBriefing(game);
    }
    model.maRules = botRuleLines(game);
    const thresholds = botMilestoneThresholds(game);
    if (thresholds.length > 0) {
      model.thresholds = thresholds;
    }
    if (automa.board.tracks.some((t) => t.definition.layout.some((a) => a?.startsWith('token') === true))) {
      model.tokens = {...automa.tokens};
    }
    return model;
  }

  public static getMilestones(game: IGame): Array<ClaimedMilestoneModel> {
    const allMilestones = game.milestones;
    const claimedMilestones = game.claimedMilestones;
    const milestoneModels: Array<ClaimedMilestoneModel> = [];

    for (const milestone of allMilestones) {
      const claimed = claimedMilestones.find(
        (m) => m.milestone.name === milestone.name,
      );
      // The table's counts, at every read: a claimed milestone keeps the field under its history, and an empty list
      // was drawn as «You 0/3» beside the three greeneries that had just claimed it.
      const scores: Array<MilestoneScore> = game.players.map((player) => {
        // MarsBot meets milestones via the board reference card (tracks,
        // tiles, TR) — its displayed progress uses the automa evaluation.
        if (player.isMarsBot) {
          return {
            color: player.color,
            score: AutomaMAEvaluation.botMilestoneScore(milestone, game),
            claimable: AutomaMAEvaluation.botMilestoneMet(milestone, game),
          };
        }
        return {
          color: player.color,
          score: milestone.getScore(player),
          claimable: milestone.canClaim(player),
        };
      });

      // Per-game threshold + description. Most milestones return their static
      // values; a few (Terraformer) implement getThreshold/getDescription to
      // pick a different number based on expansion state (e.g. Turmoil).
      // The threshold comes from the SHARED helper because MarsBot's score is
      // normalized onto this very number — the two must never disagree.
      const threshold = milestoneThreshold(milestone, game);
      const description = milestone.getDescription !== undefined ?
        milestone.getDescription(game) :
        milestone.description;

      milestoneModels.push({
        playerName: claimed?.player.name,
        color: claimed?.player.color,
        name: milestone.name,
        scores,
        threshold,
        description,
      });
    }

    return milestoneModels;
  }

  public static getAwards(game: IGame): Array<FundedAwardModel> {
    const fundedAwards = game.fundedAwards;
    const awardModels: Array<FundedAwardModel> = [];

    for (const award of game.awards) {
      const funded = fundedAwards.find((a) => a.award.name === award.name);
      const scorer = new AwardScorer(game, award);
      let scores: Array<AwardScore> = [];
      if (fundedAwards.length < MAX_AWARDS || funded !== undefined) {
        scores = game.players.map((player) => ({
          color: player.color,
          score: scorer.get(player),
        }));
      }

      awardModels.push({
        playerName: funded?.player.name,
        color: funded?.player.color,
        name: award.name,
        scores: scores,
        // PC01 · GO: what the slot WENT for — a server fact for every seat (funding order, paid, the waiving card).
        ...(funded !== undefined ? {slot: fundedAwards.indexOf(funded)} : {}),
        ...(funded?.paid !== undefined ? {paid: funded.paid} : {}),
        ...(funded?.waivedBy !== undefined ? {waivedBy: funded.waivedBy} : {}),
      });
    }

    return awardModels;
  }

  public static getWaitingFor(
    player: IPlayer,
    waitingFor: PlayerInput | undefined,
  ): PlayerInputModel | undefined {
    if (waitingFor === undefined) {
      return undefined;
    }
    // TODO(kberg): in theory this should be in all the other toModel calls.
    const model = waitingFor.toModel(player);
    model.warning = waitingFor.warning;
    // The prompt's IDENTITY STAMP (top-level only): echoed back by the client
    // on every submit and validated in the input routes, so an answer prepared
    // against a prompt the server has since replaced (game reload, undo, bot
    // turn) is refused as STALE_PROMPT instead of applied to the wrong prompt.
    model.promptId = player.waitingForSerial;
    // OPTIONAL — «not the seat's turn» (the draft re-pick, a sitting's early close): serialized CENTRALLY, so every
    // input type carries the engine's word (only `SelectCard.toModel` used to) and the client's one reader
    // (`wf.optional !== true` in the transport, the task router, the leak detector) sees it for any shape.
    if (waitingFor.optional === true) {
      model.optional = true;
    }
    // Start-of-game-flow marker (corp initial action / prelude selection) — set
    // centrally so any input type carries it without touching per-type toModel.
    if (waitingFor.startGamePrompt !== undefined) {
      const {payment} = waitingFor.startGamePrompt;
      // (The starting hand's bill as it will be charged — never more than the seat holds NOW: a rival's deployment may shrink the
      //  purse while the prompt stands, `Player.payForBoughtCards`.)
      model.startGamePrompt = payment === undefined ? waitingFor.startGamePrompt :
        {...waitingFor.startGamePrompt, payment: {...payment, megacredits: Math.min(payment.megacredits, player.megaCredits)}};
    }
    // Bonus-action marker — a card-granted action outside the normal turn
    // structure (Head Start). Always the TOP-LEVEL prompt (it IS the action
    // menu), so central decoration is the right home.
    if (waitingFor.bonusActionPrompt !== undefined) {
      model.bonusActionPrompt = waitingFor.bonusActionPrompt;
    }
    // Award-funding marker — routes the prompt to the modern AwardsOverlay.
    if (waitingFor.awardFundingPrompt !== undefined) {
      model.awardFundingPrompt = waitingFor.awardFundingPrompt;
    }
    // Contextual-choice marker — routes the prompt to the premium
    // ContextualChoiceContent modal (source card + trigger + rich options).
    if (waitingFor.deltaBonusPrompt !== undefined) {
      model.deltaBonusPrompt = waitingFor.deltaBonusPrompt;
    }
    if (waitingFor.choiceContext !== undefined) {
      model.choiceContext = waitingFor.choiceContext;
    }
    // The COPIED-ACTION source. Central decoration is right here — unlike the
    // placement/discard markers, this one is stamped by `setWaitingFor` on the
    // TOP-LEVEL input itself (that is the funnel it rides), so nesting cannot
    // lose it.
    if (waitingFor.copiedActionSource !== undefined) {
      model.copiedActionSource = waitingFor.copiedActionSource;
    }
    // WHOSE MOVE RAISED IT — the queue's stamp on the top-level input, the same funnel.
    if (waitingFor.raisedByAnotherSeat !== undefined) {
      model.raisedByAnotherSeat = waitingFor.raisedByAnotherSeat;
    }
    // NOTE: the PLACEMENT marker (`placementContext`) is deliberately NOT
    // decorated here either — same reason as the discard marker below: a
    // placement is routinely NESTED (convert plants, a task's own space
    // option). It rides `SelectSpace.toModel()` instead, so it survives any
    // nesting depth.
    // Venus alt-track bonus marker — routes the prompt to the premium
    // VenusBonusContent modal (resource tiles + final-step wild bonus).
    if (waitingFor.venusBonusPrompt !== undefined) {
      model.venusBonusPrompt = waitingFor.venusBonusPrompt;
    }
    // "Spend N heat" marker (Stormcraft) — routes the heat-source AndOptions to the
    // premium SpendHeatContent modal instead of the legacy AndOptions widget.
    if (waitingFor.spendHeatPrompt !== undefined) {
      model.spendHeatPrompt = waitingFor.spendHeatPrompt;
    }
    // The FINAL GREENERY beat — routes to the console's finale screen, where
    // the "stop" branch is destructive and two-step instead of a calm row.
    if (waitingFor.finalGreeneryPrompt !== undefined) {
      model.finalGreeneryPrompt = waitingFor.finalGreeneryPrompt;
    }
    // THE CONFIRMATION of a sitting of the Mars Parliament (the soft gates) —
    // always the top-level prompt; the seat's own close, never a barrier list.
    if (waitingFor.parliamentPhasePrompt !== undefined) {
      model.parliamentPhasePrompt = {...waitingFor.parliamentPhasePrompt};
    }
    // THE CHAIRMAN-QUEST GATE — also always the top-level prompt. Nothing is
    // derived here: the flow reads the quest, the seat and the marker off the
    // live parliament model, which at the gate still shows the state BEFORE
    // the answer.
    if (waitingFor.chairmanQuestPrompt !== undefined) {
      model.chairmanQuestPrompt = waitingFor.chairmanQuestPrompt;
    }
    // NOTE: the DISCARD marker (`discardPrompt`) is deliberately NOT decorated
    // here. This function only touches the TOP-LEVEL prompt, and a discard is
    // routinely NESTED (Mars University's "discard a card to draw a card" is one
    // branch of an OrOptions) — a central copy silently dropped it for exactly
    // those cases. It rides `SelectCard.toModel()` instead, so it survives any
    // nesting depth. See `src/server/inputs/SelectCard.ts`.
    // A QUESTION NOBODY CAN ANSWER is said here, by the process that asked it (`liveness/UnanswerablePrompt.ts`).
    noteUnanswerablePrompt(player, model);
    return model;
    // showReset: player.game.inputsThisRound > 0 && player.game.resettable === true && player.game.phase === Phase.ACTION,
  }

  /** When the model is for this player, show the VP. Players like seeing their own VP even if the feature is off. */
  public static getPlayer(player: IPlayer, modelIsForThisPlayer: boolean): PublicPlayerModel {
    const game = player.game;
    const useHandicap = game.players.some((p) => p.handicap !== 0);
    // canConvertPlants / canConvertHeat: same eligibility logic that
    // Player.getActions() uses to decide whether to push the option into
    // the action OR. Gated by `isInActionSelectionPhase` so the buttons
    // are only enabled when a click can actually be submitted (not during
    // mid-card sub-prompts).
    const inActionSelection = isInActionSelectionPhase(player.getWaitingFor());
    const canConvertPlants = inActionSelection && new ConvertPlants().canAct(player);
    // Heat→temperature is pointless once temperature is maxed (no parameter rise,
    // no TR): suppress the dedicated button AND the pass warning there, even though
    // the legacy action menu still technically offers it with a 'maxtemp' warning.
    const canConvertHeat = inActionSelection && game.getTemperature() < game.max.temperature && (
      PartyHooks.shouldApplyPolicy(player, PartyName.KELVINISTS, 'kp03') ?
        KELVINISTS_POLICY_3.canAct(player) :
        new ConvertHeat().canAct(player));
    // ── AVAILABILITY, in two separate senses ───────────────────────────────
    // POTENTIAL (turn-independent, self model only): what this player could do
    // if it were their window — the action wheel's green counts read this, so
    // they cannot vanish just because an opponent is acting.
    const potential = modelIsForThisPlayer ? potentialActions(player) : undefined;
    // EXECUTABLE NOW = potential AND the action window is live. The global
    // "Гидросеть" advance drives the bottom-bar ready cue + the pass warning;
    // same gate as Player.getActions(). Derived from the projection rather than
    // restating its rules, so the two can never disagree.
    const canAdvanceDelta = inActionSelection &&
      (potential !== undefined ? potential.hydroAdvance > 0 : potentialHydroAdvance(player));
    const colonyTradeBlocks: Array<ColonyTradeBlockModel> = game.gameOptions.coloniesExtension ?
      ColoniesHandler.blockedColonies(game, player, player.colonies.bestTradeTerms())
        .map(({colony, reason}) => ({colony: colony.name, reason})) :
      [];
    const model: PublicPlayerModel = {
      actionsTakenThisRound: player.actionsTakenThisRound,
      actionsTakenThisGame: player.actionsTakenThisGame,
      actionsThisGeneration: Array.from(player.actionsThisGeneration),
      patentSalesThisGeneration: player.patentSalesThisGeneration,
      alliedParty: player.alliedParty,
      // Public for every seat; for the viewer's own model it is the same number
      // `potentialActions.cardActions` carries (one validator, two readers).
      availableBlueCardActionCount: potential?.cardActions ?? player.getPlayableActionCards().length,
      cardCost: player.cardCost,
      cardCostSources: player.cardCostSources,
      cardDiscount: player.colonies.cardDiscount,
      cardsInHandNbr: player.cardsInHand.length,
      citiesCount: game.board.countCities(player),
      coloniesCount: player.getColoniesCount(),
      color: player.color,
      energy: player.energy,
      energyProduction: player.production.energy,
      // MarsBot's fleets are counted the bot's way (an older save holds its second fleet only as a flag).
      fleetSize: player.isMarsBot && game.automa !== undefined ? AutomaColonies.botFleetCount(game) : player.colonies.getFleetSize(),
      handicap: useHandicap ? player.handicap : undefined,
      heat: player.heat,
      heatProduction: player.production.heat,
      id: game.phase === Phase.END ? player.id : undefined,
      influence: game.politics?.influence(player) ?? 0,
      isActive: player.id === game.activePlayer.id,
      isMarsBot: player.isMarsBot === true ? true : undefined,
      // An OPTIONAL input (the draft re-pick, a sitting's early close) is a courtesy, never the seat's turn — the
      // chips, the finale and the trade readers must not count it as «asked».
      isWaitingForInput: player.getWaitingFor() !== undefined && player.getWaitingFor()?.optional !== true,
      waitingForKind: detectWaitingForKind(player.getWaitingFor()),
      // PUBLIC on purpose: an opponent taking Head Start's two immediate
      // actions must read as exactly that on every seat's chip, not as a
      // generic «prelude phase» while they act on the board.
      bonusActions: player.bonusActions > 0 ? player.bonusActions : undefined,
      bonusActionsGranted: player.bonusActions > 0 ? player.bonusActionsGranted : undefined,
      bonusActionSource: player.bonusActions > 0 ? player.bonusActionSource : undefined,
      lastCardPlayed: player.lastCardPlayed,
      ...armedPlayEffectsField(player),
      megacredits: player.megaCredits,
      megacreditProduction: player.production.megacredits,
      name: player.name,
      needsToDraft: player.needsToDraft,
      needsToResearch: !game.hasResearched(player),
      noTagsCount: player.tags.numberOfCardsWithNoTags(),
      plants: player.plants,
      plantProduction: player.production.plants,
      plantsNeededForGreenery: player.plantsNeededForGreenery,
      // Turmoil Kelvinists kp03 lowers heat cost to 6; otherwise it's the
      // base-game 8. Compute server-side so the client never has to guess
      // from prompt titles.
      heatNeededForTemperature:
        PartyHooks.shouldApplyPolicy(player, PartyName.KELVINISTS, 'kp03') ?
          KELVINISTS_HEAT_FOR_TEMPERATURE :
          DEFAULT_HEAT_FOR_TEMPERATURE,
      canConvertPlants,
      canConvertHeat,
      canAdvanceDelta,
      potentialActions: potential,
      protectedResources: Server.getResourceProtections(player),
      protectedProduction: Server.getProductionProtections(player),
      protectedCardResources: Server.getCardResourceProtections(player),
      // actionReasons only for the viewer's OWN tableau (the self-model): the
      // Actions overlay needs the "why can't I activate" reasons only for the
      // player who can actually act; opponents' actions are view-only.
      tableau: cardsToModel(player, player.tableau.asArray(), {showResources: true, actionReasons: modelIsForThisPlayer}),
      selfReplicatingRobotsCards: Server.getSelfReplicatingRobotsTargetCards(player, modelIsForThisPlayer),
      steel: player.steel,
      steelProduction: player.production.steel,
      steelValue: player.getSteelValue(),
      canUseHeatAsMegaCredits: player.canUseHeatAsMegaCredits,
      canUseTitaniumAsMegacredits: player.canUseTitaniumAsMegacredits,
      canUsePlantsAsMegacredits: player.canUsePlantsAsMegacredits,
      tags: player.tags.countAllTags(),
      // The PRINTED count above, and what a standing law ADDS to it, side by
      // side — never one number folded into the other.
      tagBonuses: ParliamentHandler.tagBonuses(player),
      terraformRating: player.terraformRating,
      ratingRaisedThisGeneration: player.hasIncreasedTerraformRatingThisGeneration,
      ...ratingSkipField(player),
      timer: player.timer.toModel(),
      titanium: player.titanium,
      titaniumProduction: player.production.titanium,
      titaniumValue: player.getTitaniumValue(),
      tradesThisGeneration: player.colonies.usedTradeFleets,
      colonyTradeOffset: player.colonies.tradeOffset,
      // The open colonies that REFUSE this player a trade, by the colony's own
      // rule (`IColony.tradeBlockedReason`), read at the reach of their best
      // payment path — so the tile, the dossier and the action wheel all name
      // the server's reason instead of guessing «not enough resources».
      ...(colonyTradeBlocks.length > 0 ? {colonyTradeBlocks} : {}),
      underworldData: player.underworldData,
      victoryPointsBreakdown: {
        terraformRating: 0,
        terraformRatingBreakdown: {base: 0, baseRating: 0, handicap: 0, temperature: 0, oxygen: 0, oceans: 0, venus: 0, cards: 0, cardEntries: []},
        milestones: 0,
        awards: 0,
        greenery: 0,
        city: 0,
        escapeVelocity: 0,
        moonHabitats: 0,
        moonMines: 0,
        moonRoads: 0,
        planetaryTracks: 0,
        deltaProject: 0,
        victoryPoints: 0,
        total: 0,
        detailsCards: [],
        detailsMilestones: [],
        detailsAwards: [],
        detailsPlanetaryTracks: [],
        negativeVP: 0,
      },
      victoryPointsByGeneration: [],
      globalParameterSteps: {},
    };

    // The MarsBot's score is OPEN INFORMATION by the Automa rules: every
    // input to it (tracks, tiles, M€ supply, played pile, difficulty) is on
    // the physical table, so hiding the derived number protects nothing —
    // it only made the live Information workspace show a fake 0 next to the
    // bot's real TR. Humans keep the ordinary hidden-VP contract.
    if (game.phase === Phase.END || game.isSoloMode() ||
        game.gameOptions.showOtherPlayersVP === true || modelIsForThisPlayer ||
        player.isMarsBot === true) {
      model.victoryPointsBreakdown = player.getVictoryPoints();
      model.victoryPointsByGeneration = player.victoryPointsByGeneration;
      model.globalParameterSteps = player.globalParameterSteps;
    }

    model.deltaProject = player.deltaProjectData;
    if (player.deltaProjectData !== undefined) {
      // The tag-counted stages' payout, by the rule's own count — the client never counts printed tags for a reward.
      model.deltaStageGains = DeltaProjectExpansion.stageGainsOf(player);
    }

    return model;
  }

  private static getResourceProtections(player: IPlayer) {
    const protection: Record<Resource, Protection> = {
      megacredits: 'off',
      steel: 'off',
      titanium: 'off',
      plants: 'off',
      energy: 'off',
      heat: 'off',
    };

    if (player.alloysAreProtected()) {
      protection.steel = 'on';
      protection.titanium = 'on';
    }

    if (player.plantsAreProtected()) {
      protection.plants = 'on';
    } else if (player.tableau.has(CardName.BOTANICAL_EXPERIENCE)) {
      protection.plants = 'half';
    }

    return protection;
  }

  /**
   * Protection of the resources stored ON the player's cards, by type. The
   * one blanket source is Protected Habitats, and the rule it encodes is the
   * target FILTER in `RemoveResourcesFromCard.getAvailableTargetCards`: an
   * opponent may not take animals or microbes from a player who holds it.
   *
   * Per-CARD printed protection (Pets, Bioengineering Enclosure) deliberately
   * stays on the card (`CardModel.protectedResources`) — it shields ONE
   * card's stock, so folding it in here would claim a whole resource type is
   * safe when only part of it is.
   */
  private static getCardResourceProtections(player: IPlayer): Partial<Record<CardResource, Protection>> {
    const protection: Partial<Record<CardResource, Protection>> = {};
    if (player.tableau.has(CardName.PROTECTED_HABITATS)) {
      protection[CardResource.ANIMAL] = 'on';
      protection[CardResource.MICROBE] = 'on';
    }
    return protection;
  }

  /**
   * Production protection AGAINST OPPONENTS — the scope every printed card
   * states («Opponents may not remove your…»). The engine applies exactly
   * this scope (`Player.canHaveProductionReduced` skips both protections when
   * the attacker is the owner), so the rail's shield and the rule agree.
   */
  private static getProductionProtections(player: IPlayer) {
    const opponentProtection = player.tableau.has(CardName.PRIVATE_SECURITY) ? 'on' : 'off';
    const protection: Record<Resource, Protection> = {
      megacredits: opponentProtection,
      steel: opponentProtection,
      titanium: opponentProtection,
      plants: opponentProtection,
      energy: opponentProtection,
      heat: opponentProtection,
    };

    if (player.alloysAreProtected()) {
      protection.steel = 'on';
      protection.titanium = 'on';
    }

    return protection;
  }

  // Oceans can't be owned so they shouldn't have a color associated with them
  // Land claim can have a color on a space without a tile
  private static getColor(space: Space): Color | undefined {
    if (
      (space.tile === undefined || space.tile.tileType !== TileType.OCEAN) &&
    space.player !== undefined
    ) {
      return space.player.color;
    }
    if (space.tile?.protectedHazard === true) {
      return 'bronze';
    }
    return undefined;
  }

  private static getSpaces(
    board: Board,
    gagarin: ReadonlyArray<SpaceId> = [],
    cathedrals: ReadonlyArray<SpaceId> = [],
    nomads: SpaceId | undefined = undefined): Array<SpaceModel> {
    const noctisCitySpaceId = board.noctisCitySpaceId;

    return board.spaces.map((space) => {
      let highlight: SpaceHighlight = undefined;
      if (space.volcanic) {
        highlight = 'volcanic';
      } else if (noctisCitySpaceId === space.id) {
        highlight = 'noctis';
      }

      const model: SpaceModel = {
        x: space.x,
        y: space.y,
        id: space.id,
        spaceType: space.spaceType,
        bonus: space.bonus,
      };
      const a9 = board.A9[space.id];
      if (a9 !== undefined) {
        model.a9 = a9;
      }
      const tileType = space.tile?.tileType;
      if (tileType !== undefined) {
        model.tileType = tileType;
      }
      const color = this.getColor(space);
      if (color !== undefined) {
        model.color = color;
      }
      if (highlight !== undefined) {
        model.highlight = highlight;
      }
      if (space.tile?.rotated === true) {
        model.rotated = true;
      }
      const gagarinIndex = gagarin.indexOf(space.id);
      if (gagarinIndex > -1) {
        model.gagarin = gagarinIndex;
      }
      if (cathedrals.includes(space.id)) {
        model.cathedral = true;
      }
      if (space.id === nomads) {
        model.nomads = true;
      }
      if (space.undergroundResources !== undefined) {
        model.undergroundResource = space.undergroundResources;
      }
      if (space.excavator !== undefined) {
        model.excavator = space.excavator.color;
      }
      if (space.coOwner !== undefined) {
        model.coOwner = space.coOwner.color;
      }
      if (space.stackHeight !== undefined && space.stackHeight > 1) {
        model.stackHeight = space.stackHeight;
      }
      // TWO TILES ON ONE CELL (TR44): the plain ocean under an ordinary city is a piece — the client draws it from this,
      // never from `covers` (a composite's cover is not a piece — `cellPieces.ts`).
      const under = buriedOceanOf(space);
      if (under !== undefined) {
        model.under = under;
      }

      return model;
    });
  }

  public static getGameOptionsAsModel(options: GameOptions): GameOptionsModel {
    return {
      campaign: options.campaign,
      altVenusBoard: options.altVenusBoard,
      aresExtremeVariant: options.aresExtremeVariant,
      boardName: options.boardName,
      bannedCards: options.bannedCards,
      draftVariant: options.draftVariant,
      escapeVelocity: options.escapeVelocity,
      expansions: {
        corpera: options.corporateEra,
        promo: options.promoCardsOption,
        venus: options.venusNextExtension,
        colonies: options.coloniesExtension,
        prelude: options.preludeExtension,
        prelude2: options.prelude2Expansion,
        turmoil: options.turmoilExtension,
        community: options.communityCardsOption,
        ares: options.aresExtension,
        moon: options.moonExpansion,
        pathfinders: options.pathfindersExpansion,
        ceo: options.ceoExtension,
        starwars: options.starWarsExpansion,
        underworld: options.underworldExpansion,
        deltaProject: options.deltaProjectExpansion,
        turmoilRedux: options.turmoilReduxExpansion,
      },
      fastModeOption: options.fastModeOption,
      includedCards: options.includedCards,
      includeFanMA: options.includeFanMA,
      initialDraftVariant: options.initialDraftVariant,
      preludeDraftVariant: options.preludeDraftVariant,
      ceosDraftVariant: options.ceosDraftVariant,
      politicalAgendasExtension: options.politicalAgendasExtension,
      removeNegativeGlobalEvents: options.removeNegativeGlobalEventsOption,
      showOtherPlayersVP: options.showOtherPlayersVP,
      showTimers: options.showTimers,
      testMode: options.testMode,
      shuffleMapOption: options.shuffleMapOption,
      solarPhaseOption: options.solarPhaseOption,
      soloTR: options.soloTR,
      randomMA: options.randomMA,
      requiresMoonTrackCompletion: options.requiresMoonTrackCompletion,
      requiresVenusTrackCompletion: options.requiresVenusTrackCompletion,
      twoCorpsVariant: options.twoCorpsVariant,
      undoOption: options.undoOption,
    };
  }

  private static getMoonModel(game: IGame): MoonModel | undefined {
    const moonData = game.moonData;
    if (moonData) {
      return {
        logisticRate: moonData.logisticRate,
        miningRate: moonData.miningRate,
        habitatRate: moonData.habitatRate,
        spaces: this.getSpaces(moonData.moon),
      };
    }
    return undefined;
  }
}

/**
 * THE PRICE NAMES ITS CAUSE (PC01 Nirgal Enterprises · GO): beside a waiver, the table's prices (`printed`) and the
 * card that waived each (`waiver`) — off the engine's ONE price function, so the console never derives a printed price
 * from the constants. Nothing at all when nobody waives a price (the model stays as it was).
 */
function maPriceCauses(player: IPlayer): Pick<MaCostsModel, 'printed' | 'waiver'> {
  const milestone = player.maPriceOf('milestone');
  const award = player.maPriceOf('award');
  if (milestone.waivedBy === undefined && award.waivedBy === undefined) {
    return {};
  }
  return {
    printed: {milestone: milestone.printed, award: award.printed},
    waiver: {
      ...(milestone.waivedBy !== undefined ? {milestone: milestone.waivedBy} : {}),
      ...(award.waivedBy !== undefined ? {award: award.waivedBy} : {}),
    },
  };
}

/**
 * THE BILLS THE CLAIMS AND FUNDINGS WILL ASK (PL-1622): per milestone / award not yet taken, the `SelectPayment` its
 * deferred bill would raise for this player — absent when the bill is paid silently in M€ (and nothing at all when no
 * name asks). Read-only: the builder and `previewPaymentModel` mutate nothing. Van Allen's claims are free (no bill).
 */
function maPaymentPreviews(player: IPlayer): {payments?: Record<string, SelectPaymentModel>} {
  const game = player.game;
  const payments: Record<string, SelectPaymentModel> = {};
  // The bill's MARKER rides the preview as it rides the live prompt (`getWaitingFor` serializes it centrally): the
  // console addresses its pre-collected answer with it.
  const preview = (bill: SelectPaymentDeferred, name: string): void => {
    const model = bill.previewPaymentModel();
    if (model !== undefined) {
      payments[name] = {...model, choiceContext: {source: {kind: 'system', name}, mode: 'effect-choice'}};
    }
  };
  if (!player.playedCards.has(CardName.VANALLEN)) {
    for (const milestone of game.milestones) {
      if (!game.milestoneClaimed(milestone)) {
        preview(player.milestonePayment(milestone), milestone.name);
      }
    }
  }
  for (const award of game.awards) {
    if (!game.fundedAwards.some((f) => f.award.name === award.name)) {
      preview(player.awardPayment(award), award.name);
    }
  }
  return Object.keys(payments).length > 0 ? {payments} : {};
}

/** P57's standing mark for the rail — present only with the card on the table (`skippedRating.ratingSkipMarkOf`). */
function ratingSkipField(player: IPlayer): {ratingSkip?: 'armed' | 'spent'} {
  const mark = ratingSkipMarkOf(player);
  return mark === undefined ? {} : {ratingSkip: mark};
}
