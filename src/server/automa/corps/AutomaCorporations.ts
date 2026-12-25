import {CardName} from '../../../common/cards/CardName';
import {ColonyName} from '../../../common/colonies/ColonyName';
import {Expansion} from '../../../common/cards/GameModule';
import {Tag} from '../../../common/cards/Tag';
import {BonusCardId, TrackAction} from '../../../common/automa/AutomaTypes';
import {FailedActionReason} from '../../../common/automa/MarsBotTurn';
import {MARS_BOT_CORP_IDS, MarsBotCorpCubeModel, MarsBotCorpId, MarsBotCorpInfo, MarsBotDraftPriority, MarsBotTrackCube, isExtraMarsBotCorp, marsBotCorpInfo} from '../../../common/automa/MarsBotCorpData';
import {inplaceShuffle} from '../../utils/shuffle';
import {IGame} from '../../IGame';
import {IPlayer} from '../../IPlayer';
import {ICard} from '../../cards/ICard';
import {Space} from '../../boards/Space';
import {PlacementPreviewContext} from '../../boards/PlacementPreviewContext';
import {BoardFact} from '../../../common/boards/BoardInformationFacts';
import {GlobalParameter} from '../../../common/GlobalParameter';
import {IProjectCard} from '../../cards/IProjectCard';
import {isICorporationCard} from '../../cards/corporation/ICorporationCard';
import {AutomaHumanTagReactions} from '../AutomaHumanTagReactions';
import {AutomaResolver} from '../AutomaResolver';
import {bumpCorpStat, humansOf, marsBotOf} from '../AutomaUtil';
import type {BonusCardOutcome} from '../AutomaBonusCards';
import {MarsBotCorp} from './MarsBotCorp';
import {EffectForecastFact} from '../../../common/models/EffectForecastModel';
import {EffectForecastContext} from '../../cards/EffectForecastContext';
import {MarsBotDividendDetail, MarsBotDividendResult, NO_DIVIDEND, withDividendGoal} from '../../../common/automa/MarsBotDividend';
import {marsBotDividendInfo} from '../../../common/automa/MarsBotDividendData';
import {MarsBotCredicor} from './MarsBotCredicor';
import {MarsBotHelion} from './MarsBotHelion';
import {MarsBotInterplanetaryCinematics} from './MarsBotInterplanetaryCinematics';
import {MarsBotInventrix} from './MarsBotInventrix';
import {MarsBotMiningGuild} from './MarsBotMiningGuild';
import {MarsBotPhobolog} from './MarsBotPhobolog';
import {MarsBotPointLuna} from './MarsBotPointLuna';
import {MarsBotRobinsonIndustries} from './MarsBotRobinsonIndustries';
import {MarsBotValleyTrust} from './MarsBotValleyTrust';
import {MarsBotArcadianCommunities} from './MarsBotArcadianCommunities';
import {MarsBotAstroDrill} from './MarsBotAstroDrill';
import {MarsBotFactorum} from './MarsBotFactorum';
import {MarsBotPharmacyUnion} from './MarsBotPharmacyUnion';
import {MarsBotPhilares} from './MarsBotPhilares';
import {MarsBotRecyclon} from './MarsBotRecyclon';
import {MarsBotSplice} from './MarsBotSplice';
import {MarsBotCelestic} from './MarsBotCelestic';
import {MarsBotAphrodite} from './MarsBotAphrodite';
import {MarsBotManutech} from './MarsBotManutech';
import {MarsBotAridor} from './MarsBotAridor';
import {MarsBotArklight} from './MarsBotArklight';
import {MarsBotPolyphemos} from './MarsBotPolyphemos';
import {MarsBotPoseidon} from './MarsBotPoseidon';
import {MarsBotStormcraft} from './MarsBotStormcraft';
import {MarsBotLakefrontResorts} from './MarsBotLakefrontResorts';
import {MarsBotPristar} from './MarsBotPristar';
import {MarsBotSeptemTribus} from './MarsBotSeptemTribus';
import {MarsBotTerraLabs} from './MarsBotTerraLabs';
import {MarsBotUtopiaInvest} from './MarsBotUtopiaInvest';
import {MarsBotEcotec} from './MarsBotEcotec';
import {MarsBotKuiperCooperative} from './MarsBotKuiperCooperative';
import {MarsBotNirgalEnterprises} from './MarsBotNirgalEnterprises';
import {MarsBotPalladinShipping} from './MarsBotPalladinShipping';
import {MarsBotSagittaFrontierServices} from './MarsBotSagittaFrontierServices';
import {MarsBotMorningStar} from './MarsBotMorningStar';
import {MarsBotViron} from './MarsBotViron';
import {MarsBotVitor} from './MarsBotVitor';
import {MarsBotSaturnSystems} from './MarsBotSaturnSystems';
import {MarsBotTeractor} from './MarsBotTeractor';
import {MarsBotTharsisRepublic} from './MarsBotTharsisRepublic';
import {MarsBotThorgate} from './MarsBotThorgate';
import {MarsBotCheungShingMars} from './MarsBotCheungShingMars';
import {MarsBotUnmi} from './MarsBotUnmi';
import {MarsBotDraftResolver} from './MarsBotDraftResolver';
import {MarsBotEcoline} from './MarsBotEcoline';
import {MarsBotSpire} from './MarsBotSpire';
import {MarsBotTychoMagnetics} from './MarsBotTychoMagnetics';
import {MarsBotFerrusAcademy} from './MarsBotFerrusAcademy';
import {MarsBotVeynonDynamics} from './MarsBotVeynonDynamics';
import {MarsBotPolderTechDutch} from './MarsBotPolderTechDutch';
import {MarsBotMonsInsurance} from './MarsBotMonsInsurance';
import {MarsBotArwindInc} from './MarsBotArwindInc';
import {MarsBotHartlanHeating} from './MarsBotHartlanHeating';
import {MarsBotLotusInnovations} from './MarsBotLotusInnovations';
import {MarsBotProteus} from './MarsBotProteus';
import {MarsBotDeimosGroup} from './MarsBotDeimosGroup';
import {MarsBotTitanHoldings} from './MarsBotTitanHoldings';

/**
 * THE MarsBot corporation registry + dispatch layer (Rule Book B "Adding
 * Corporations"). Adding corporation N+1 is: one data entry in
 * `common/automa/MarsBotCorpData.ts`, one behavior file in this directory,
 * one line in `REGISTRY` — no switch anywhere else grows.
 *
 * TIMING. The official setup order (RB-B Setup 1–6): the human selects and
 * PLAYS their corporation → MarsBot's corporation is randomly selected
 * (rejecting the human's) → its Setup box resolves → its starting tags
 * resolve like a revealed card's tags → preludes → first round; "Before
 * Action Phase" boxes also resolve after setup, before the first
 * generation's action phase. This engine has ONE research → action gate
 * (`Game.playerIsFinishedWithResearchPhase`), entered after every human
 * corporation is played (generation 1) and after every research phase
 * (generation 2+): `onActionPhaseStart` runs there — selection once in
 * generation 1, the Before-Action-Phase boxes once every generation. The
 * engine's prelude phase nests INSIDE the first player's first action turn
 * (after this gate), while RB-B resolves setup before preludes — equivalent
 * for every implemented corporation (the bot takes no prelude turn, and no
 * implemented Before-Action-Phase box reads state preludes can change); a
 * future corporation for which that matters must revisit this dispatch.
 */
export class AutomaCorporations {
  private static readonly REGISTRY: Readonly<Record<MarsBotCorpId, MarsBotCorp>> = {
    [MarsBotCorpId.C01_CREDICOR]: MarsBotCredicor,
    [MarsBotCorpId.C02_ECOLINE]: MarsBotEcoline,
    [MarsBotCorpId.C03_HELION]: MarsBotHelion,
    [MarsBotCorpId.C04_INTERPLANETARY_CINEMATICS]: MarsBotInterplanetaryCinematics,
    [MarsBotCorpId.C05_INVENTRIX]: MarsBotInventrix,
    [MarsBotCorpId.C06_MINING_GUILD]: MarsBotMiningGuild,
    [MarsBotCorpId.C07_PHOBOLOG]: MarsBotPhobolog,
    [MarsBotCorpId.C08_SATURN_SYSTEMS]: MarsBotSaturnSystems,
    [MarsBotCorpId.C09_TERACTOR]: MarsBotTeractor,
    [MarsBotCorpId.C10_THARSIS_REPUBLIC]: MarsBotTharsisRepublic,
    [MarsBotCorpId.C11_THORGATE]: MarsBotThorgate,
    [MarsBotCorpId.C12_UNMI]: MarsBotUnmi,
    [MarsBotCorpId.C13_CHEUNG_SHING_MARS]: MarsBotCheungShingMars,
    [MarsBotCorpId.C14_POINT_LUNA]: MarsBotPointLuna,
    [MarsBotCorpId.C15_ROBINSON_INDUSTRIES]: MarsBotRobinsonIndustries,
    [MarsBotCorpId.C16_VALLEY_TRUST]: MarsBotValleyTrust,
    [MarsBotCorpId.C17_VITOR]: MarsBotVitor,
    [MarsBotCorpId.C18_ARCADIAN_COMMUNITIES]: MarsBotArcadianCommunities,
    [MarsBotCorpId.C19_ASTRO_DRILL]: MarsBotAstroDrill,
    [MarsBotCorpId.C20_FACTORUM]: MarsBotFactorum,
    [MarsBotCorpId.C21_PHARMACY_UNION]: MarsBotPharmacyUnion,
    [MarsBotCorpId.C22_PHILARES]: MarsBotPhilares,
    [MarsBotCorpId.C23_RECYCLON]: MarsBotRecyclon,
    [MarsBotCorpId.C24_SPLICE]: MarsBotSplice,
    [MarsBotCorpId.C25_VIRON]: MarsBotViron,
    [MarsBotCorpId.C26_CELESTIC]: MarsBotCelestic,
    [MarsBotCorpId.C27_MORNING_STAR]: MarsBotMorningStar,
    [MarsBotCorpId.C28_APHRODITE]: MarsBotAphrodite,
    [MarsBotCorpId.C29_MANUTECH]: MarsBotManutech,
    [MarsBotCorpId.C30_ARIDOR]: MarsBotAridor,
    [MarsBotCorpId.C31_ARKLIGHT]: MarsBotArklight,
    [MarsBotCorpId.C32_POLYPHEMOS]: MarsBotPolyphemos,
    [MarsBotCorpId.C33_POSEIDON]: MarsBotPoseidon,
    [MarsBotCorpId.C34_STORMCRAFT]: MarsBotStormcraft,
    [MarsBotCorpId.C35_LAKEFRONT_RESORTS]: MarsBotLakefrontResorts,
    [MarsBotCorpId.C36_PRISTAR]: MarsBotPristar,
    [MarsBotCorpId.C37_SEPTEM_TRIBUS]: MarsBotSeptemTribus,
    [MarsBotCorpId.C38_TERRALABS]: MarsBotTerraLabs,
    [MarsBotCorpId.C39_UTOPIA_INVEST]: MarsBotUtopiaInvest,
    [MarsBotCorpId.C40_ECOTEC]: MarsBotEcotec,
    [MarsBotCorpId.C41_KUIPER_COOPERATIVE]: MarsBotKuiperCooperative,
    [MarsBotCorpId.C42_NIRGAL_ENTERPRISES]: MarsBotNirgalEnterprises,
    [MarsBotCorpId.C43_PALLADIN_SHIPPING]: MarsBotPalladinShipping,
    [MarsBotCorpId.C44_SAGITTA_FRONTIER_SERVICES]: MarsBotSagittaFrontierServices,
    [MarsBotCorpId.C45_SPIRE]: MarsBotSpire,
    [MarsBotCorpId.C46_TYCHO_MAGNETICS]: MarsBotTychoMagnetics,
    [MarsBotCorpId.CF1_FERRUS_ACADEMY]: MarsBotFerrusAcademy,
    [MarsBotCorpId.CF2_VEYNON_DYNAMICS]: MarsBotVeynonDynamics,
    [MarsBotCorpId.CF3_POLDERTECH_DUTCH]: MarsBotPolderTechDutch,
    [MarsBotCorpId.CF4_MONS_INSURANCE]: MarsBotMonsInsurance,
    [MarsBotCorpId.CF5_ARWIND_INC]: MarsBotArwindInc,
    [MarsBotCorpId.CF6_HARTLAN_HEATING]: MarsBotHartlanHeating,
    [MarsBotCorpId.CF7_LOTUS_INNOVATIONS]: MarsBotLotusInnovations,
    [MarsBotCorpId.CF8_PROTEUS]: MarsBotProteus,
    [MarsBotCorpId.CF9_DEIMOS_GROUP]: MarsBotDeimosGroup,
    [MarsBotCorpId.CF10_TITAN_HOLDINGS]: MarsBotTitanHoldings,
  };

  public static corpFor(id: MarsBotCorpId): MarsBotCorp {
    return AutomaCorporations.REGISTRY[id];
  }

  /** The one active corporation of this game, if selected. */
  public static activeCorp(game: IGame): MarsBotCorp | undefined {
    const id = game.automa?.corporation;
    return id === undefined ? undefined : AutomaCorporations.REGISTRY[id];
  }

  /**
   * The collision rule, as a PURE predicate (RB-B Setup 1: "If the same
   * corporation was selected as the one you're playing, select another" —
   * generalized to ALL humans in the multiplayer house-rule mode). Canonical
   * identity is the original corporation's CardName — never a display name.
   */
  public static isMarsBotCorporationEligible(info: MarsBotCorpInfo, humanCorporations: ReadonlySet<CardName>): boolean {
    return !humanCorporations.has(info.original);
  }

  /**
   * The printed MODULE condition, as a PURE predicate (C16 Valley Trust: «Use
   * this corporation only when playing with Prelude»). A corporation printing
   * no condition is always eligible. Deliberately SEPARATE from the collision
   * predicate: each answers one question, and neither has a permissive
   * default a caller could forget to pass.
   */
  public static hasRequiredModules(info: MarsBotCorpInfo, expansions: Partial<Record<Expansion, boolean>>): boolean {
    const all = (info.requiresModules ?? []).every((module) => expansions[module] === true);
    // «… only when playing with X OR Y» (C25). An absent list is no condition,
    // so an empty `requiresAnyModule` must not refuse every game.
    const any = info.requiresAnyModule === undefined ||
      info.requiresAnyModule.some((module) => expansions[module] === true);
    return all && any;
  }

  /**
   * Every corporation any human PICKED or already PLAYED (union — robust across the start flow), each with the
   * card it REIMPLEMENTS: a Turmoil Redux replacement is the same corporation as the classic card it stands in for
   * (`Septem Tribus:redux` ↔ the classic Septem Tribus that C37's `original` names), so it collides with it.
   */
  public static humanCorporationNames(game: IGame): Set<CardName> {
    const names = new Set<CardName>();
    const add = (card: ICard) => {
      names.add(card.name);
      if (card.metadata.reimplements !== undefined) {
        names.add(card.metadata.reimplements);
      }
    };
    for (const human of humansOf(game)) {
      for (const card of human.playedCards.filter(isICorporationCard)) {
        add(card);
      }
      if (human.pickedCorporationCard !== undefined) {
        add(human.pickedCorporationCard);
      }
    }
    return names;
  }

  /**
   * MarsBot's corporation POOL for this game, in card-number order: the
   * corporations it may legally use (`legalCorpIds`) — the fork's own CF
   * series only while the creator's «Дополнительные корпорации бота» switch is
   * on (`AutomaGameOptions.extraCorporations`; absent ⇒ off). `extraCorporations`
   * overrides the switch for a reader that measures every corporation (the
   * dividend benches over the owner's real games).
   */
  public static eligibleCorpIds(game: IGame, options: {extraCorporations?: boolean} = {}): Array<MarsBotCorpId> {
    const extra = options.extraCorporations ?? game.gameOptions.automa?.extraCorporations === true;
    return AutomaCorporations.legalCorpIds(game).filter((id) => extra || !isExtraMarsBotCorp(id));
  }

  /**
   * The implemented corporations the bot may LEGALLY use in this game, the
   * switch aside: neither colliding with a human corporation nor missing a
   * module its printed card requires. An explicit request — a dev/test
   * `corporation`, a `portfolio` the campaign already drew under its own
   * switch — is judged against this list, so it names its card on purpose.
   */
  public static legalCorpIds(game: IGame): Array<MarsBotCorpId> {
    const humanCorporations = AutomaCorporations.humanCorporationNames(game);
    const expansions = game.gameOptions.expansions ?? {};
    return MARS_BOT_CORP_IDS.filter((id) => {
      const info = marsBotCorpInfo(id);
      return AutomaCorporations.isMarsBotCorporationEligible(info, humanCorporations) &&
        AutomaCorporations.hasRequiredModules(info, expansions);
    });
  }

  /**
   * THE research → action gate hook (both generations 1 and 2+):
   *  - generation 1 of a NEW game: select the corporation (RB-B Setup 1–4).
   *    A legacy save already past its first action phase never gets one
   *    mid-game (`generation === 1` guard) — it keeps playing corpless.
   *  - every generation: run the Before-Action-Phase box exactly once
   *    (`corpBapGeneration` guard survives save/load/undo).
   */
  public static onActionPhaseStart(game: IGame): void {
    const automa = game.automa;
    if (automa === undefined) {
      return;
    }
    if (automa.corporation === undefined && game.generation === 1) {
      AutomaCorporations.selectCorporation(game);
    }
    const corp = AutomaCorporations.activeCorp(game);
    if (corp === undefined || automa.corpBapGeneration >= game.generation) {
      return;
    }
    automa.corpBapGeneration = game.generation;
    corp.beforeActionPhase?.(game);
  }

  /**
   * RB-B Setup 1–4: randomly select an eligible corporation (seeded rng),
   * resolve its Setup box, then its starting tags "as if they are shown on a
   * card revealed during play" — each advances its MarsBot track once, with
   * landed-on track actions firing as usual; that track position IS how the
   * bot owns the tag from then on (tag counts read the tracks). Setup 5
   * (other corps' bonus cards stay in the box) is structural: only the
   * active corporation's own cards are ever added anywhere.
   *
   * An empty eligible pool is an invariant violation (Spire's human
   * counterpart needs Prelude 2, which conflicts with the bot — so with the
   * implemented set the pool can never empty), never a corpless fallback.
   */
  private static selectCorporation(game: IGame): void {
    const automa = game.automa;
    if (automa === undefined) {
      throw new Error('Not an automa game');
    }
    const allEligible = AutomaCorporations.eligibleCorpIds(game);
    if (allEligible.length === 0) {
      throw new Error('MarsBot corporation pool is empty — every implemented corporation collides with a human corporation. ' +
        `Implemented: ${MARS_BOT_CORP_IDS.join(', ')}; humans hold: ${[...AutomaCorporations.humanCorporationNames(game)].join(', ')}`);
    }
    // The campaign's HOLDINGS are already the bot's — the random primary is
    // drawn from what is left (never emptied by them: a pool that would be is
    // an impossible campaign, and then the holdings simply yield).
    const portfolio = game.gameOptions.automa?.portfolio ?? [];
    const withoutHoldings = allEligible.filter((id) => !portfolio.includes(id));
    const eligible = withoutHoldings.length > 0 ? withoutHoldings : allEligible;
    // DEV/TEST override (the customBonusCards twin): honored only while
    // eligible — a request colliding with a human corporation falls back to
    // the normal random selection rather than seating an illegal corp.
    const legal = AutomaCorporations.legalCorpIds(game);
    const requested = game.gameOptions.automa?.corporation;
    const id = requested !== undefined && legal.includes(requested) ?
      requested :
      eligible[game.rng.nextInt(eligible.length)];
    automa.corporation = id;
    automa.holdings = AutomaCorporations.seatableHoldings(portfolio, id, legal);
    const corp = AutomaCorporations.REGISTRY[id];
    const bot = marsBotOf(game);
    game.events.beginAction(bot, {kind: 'corporation', card: corp.info.original, owner: bot.color}, {category: 'corporation-action'});
    try {
      game.log('${0} received the corporation ${1}', (b) => b.player(bot).string(corp.info.original));
      // The portfolio's holdings are named once, at the table's setup — their
      // boxes stay switched off, only the dividend counts (and the scoring
      // pass computes it, so nothing here touches state).
      for (const holding of automa.holdings) {
        game.log('${0} holds the corporation ${1}: it pays only its dividend at the end of the game',
          (b) => b.player(bot).string(marsBotCorpInfo(holding).original));
      }
      corp.setup?.(game);
      for (const tag of corp.info.startingTags) {
        game.log('${0} resolved the starting ${1} tag of its corporation', (b) => b.player(bot).string(tag));
        AutomaResolver.resolveTag(game, tag);
        // RB-B FAQ: a starting tag triggers the sanctioned HUMAN reactors as
        // if a card carried it (Saturn Systems' Jovian clause; a microbe
        // starting tag routes to Pharmacy Union / Splice).
        AutomaHumanTagReactions.onBotNonCardTag(game, tag);
      }
    } finally {
      game.events.endScope();
    }
  }

  /**
   * «Is this build happening on an area MY OWN marker reserved?» — asked by
   * `Game.addTile` for the BOT seat only, before the tile seats. A corporation
   * that answers `'pays'` collects the engine's existing reserved-area bonus,
   * exactly as the human Arcadian Communities does.
   */
  public static buildOnOwnMarkerPays(game: IGame, player: IPlayer, space: Space): boolean {
    if (player.isMarsBot !== true) {
      return false;
    }
    return AutomaCorporations.activeCorp(game)?.onBuildOnOwnMarker?.(game, space) === 'pays';
  }

  /** The trade-fleet cap under the seated corporation — 2 (B19 + B20) unless its own card raises it. */
  public static maxTradeFleets(game: IGame): number {
    return AutomaCorporations.activeCorp(game)?.maxTradeFleets ?? 2;
  }

  /** MarsBot now owns `fleets` trade fleets (`MarsBotCorp.onTradeFleetGained`). */
  public static onTradeFleetGained(game: IGame, fleets: number): void {
    AutomaCorporations.activeCorp(game)?.onTradeFleetGained?.(game, fleets);
  }

  /** MarsBot has just traded (`MarsBotCorp.onBotTrade`). */
  public static onBotTrade(game: IGame, colony: ColonyName): void {
    AutomaCorporations.activeCorp(game)?.onBotTrade?.(game, colony);
  }

  /** Another player made MarsBot lose resources or production (`MarsBotCorp.onHarmedByOpponent`) — once per attack. */
  public static onBotHarmed(game: IGame, lostMc: number): void {
    AutomaCorporations.activeCorp(game)?.onHarmedByOpponent?.(game, lostMc);
  }

  /**
   * A sitting decided its vote (`MarsBotCorp.onVoteDecided`) — once per sitting, from `ParliamentPhase.stepWinner`;
   * `winner` is the winning seat (`'NEUTRAL'` / undefined when no player won), `seq` the sitting's own number.
   */
  public static onVoteDecided(game: IGame, winner: string | undefined, seq: number | undefined): void {
    AutomaCorporations.activeCorp(game)?.onVoteDecided?.(game, winner, seq);
  }

  /** MarsBot's Agenda marker walked `steps` steps (`MarsBotCorp.onAgendaWalked`) — once per walk. */
  public static onBotAgendaWalked(game: IGame, steps: number): void {
    AutomaCorporations.activeCorp(game)?.onAgendaWalked?.(game, steps);
  }

  /** MarsBot's terraform rating rose `steps` steps (`MarsBotCorp.onTerraformRatingRaised`) — once per raise. */
  public static onBotTerraformRatingRaised(game: IGame, steps: number): void {
    AutomaCorporations.activeCorp(game)?.onTerraformRatingRaised?.(game, steps);
  }

  /** MarsBot's tile SEATED on its own marker (`MarsBotCorp.onOwnMarkerBuilt`) — the bot seat only. */
  public static onOwnMarkerBuilt(game: IGame, player: IPlayer, space: Space): void {
    if (player.isMarsBot !== true) {
      return;
    }
    AutomaCorporations.activeCorp(game)?.onOwnMarkerBuilt?.(game, space);
  }

  /**
   * The bot's pick from a passed research-draft hand. With a corporation
   * whose card prints a Draft Priority, the priority decides (ties randomly,
   * seeded — RB-B p.2); without one (no corporation on a legacy save, or a
   * priority-less corporation) the pick is the official random one,
   * byte-identical in rng consumption to the pre-corporation code.
   */
  /**
   * «Вторая смена» (`automa/SecondShift.ts`): the corporation's Draft Priority keeps
   * ONE of the cards the bot looked at — the very pick the draft makes
   * (`MarsBotDraftResolver.pickCard`), but SILENT: no corp stat, no journal line
   * (the rule is hidden balance — a counter or a line would tell the table that
   * the bot looked at two). Corpless (no priority): a seeded random pick.
   */
  public static secondShiftPick(game: IGame, cards: ReadonlyArray<IProjectCard>): IProjectCard {
    const automa = game.automa;
    const priority = AutomaCorporations.draftPriorityOf(game);
    if (automa === undefined || priority === undefined) {
      return cards[game.rng.nextInt(cards.length)];
    }
    const resolver = new MarsBotDraftResolver(automa.board, (items) => inplaceShuffle(items, game.rng));
    return resolver.pickCard(cards, priority).card;
  }

  /**
   * The draft priority the corporation drafts by NOW — the plate decided in play (CF8 Proteus: the imprint's tags,
   * `draftPriorityInPlay`) or the printed one. The ONE read of the pick, the discard and the second shift.
   */
  public static draftPriorityOf(game: IGame): MarsBotDraftPriority | undefined {
    const corp = AutomaCorporations.activeCorp(game);
    return corp?.draftPriorityInPlay?.(game) ?? corp?.info.draftPriority;
  }

  public static draftPick(game: IGame, hand: ReadonlyArray<IProjectCard>): IProjectCard {
    const automa = game.automa;
    const priority = AutomaCorporations.draftPriorityOf(game);
    if (automa === undefined || priority === undefined) {
      return hand[game.rng.nextInt(hand.length)];
    }
    const resolver = new MarsBotDraftResolver(automa.board, (items) => inplaceShuffle(items, game.rng));
    const {card, tiedCount} = resolver.pickCard(hand, priority);
    bumpCorpStat(game, 'draftPriorityPicks');
    if (tiedCount > 1) {
      bumpCorpStat(game, 'draftPickTiesBroken');
    }
    return card;
  }

  /**
   * The post-draft discard (RB-B: shuffle, then discard the first drafted
   * card the priority does not protect; at most one card leaves — protecting
   * all four leaves a 5-card action deck). Without a priority: the official
   * corpless rule — shuffle, discard the first (rng-identical to the
   * pre-corporation code). Returns the kept cards; the caller discards.
   */
  public static draftDiscard(game: IGame, drafted: Array<IProjectCard>): {kept: Array<IProjectCard>, discarded: Array<IProjectCard>} {
    const automa = game.automa;
    const priority = AutomaCorporations.draftPriorityOf(game);
    if (automa === undefined || priority === undefined) {
      inplaceShuffle(drafted, game.rng);
      const discarded = drafted.shift();
      return {kept: drafted, discarded: discarded === undefined ? [] : [discarded]};
    }
    const resolver = new MarsBotDraftResolver(automa.board, (items) => inplaceShuffle(items, game.rng));
    const result = resolver.discardAfterDraft(drafted, priority);
    if (result.discarded.length === 0) {
      bumpCorpStat(game, 'draftNoDiscardRounds');
      bumpCorpStat(game, 'fiveCardDecks');
      game.log('${0} corporation protected all drafted cards — nothing is discarded', (b) => b.player(marsBotOf(game)));
    } else if (result.protectionChangedOutcome) {
      bumpCorpStat(game, 'draftProtectionSaves');
    }
    return result;
  }


  // ── Track cubes (RB-B «Special Cubes on the MarsBot Player Mat») ──────
  //
  // Cube POSITIONS are static card data addressed by the track's identity TAG
  // («the building track», «the Earth track»); this layer resolves them to the
  // live board's indexes, owns the spent-once bookkeeping and the regression
  // rule, and lets the corporation state only the CONSEQUENCE.

  /** `trackIndex:position` — the key a spent cube is remembered by. */
  private static cubeKey(trackIndex: number, position: number): string {
    return `${trackIndex}:${position}`;
  }

  /** The active corporation's cubes, resolved onto THIS board's track indexes.
   *  A cube whose tag has no track here (a board without that track) is
   *  dropped — the same «unused-expansion icon» reading the resolver uses. */
  public static cubesOf(game: IGame): ReadonlyArray<MarsBotTrackCube & {trackIndex: number}> {
    const automa = game.automa;
    const cubes = AutomaCorporations.activeCorp(game)?.info.trackCubes;
    if (automa === undefined || cubes === undefined) {
      return [];
    }
    const resolved: Array<MarsBotTrackCube & {trackIndex: number}> = [];
    for (const cube of cubes) {
      const trackIndex = automa.board.getTrackIndexForTag(cube.tag);
      if (trackIndex !== undefined && cube.position <= automa.board.tracks[trackIndex].maxPosition) {
        resolved.push({...cube, trackIndex});
      }
    }
    return resolved;
  }

  /** Track indexes whose MARKER the corporation's setup paints white (C04) — or decides in play (CF8, `markerTags`). */
  public static whiteMarkerTrackIndexes(game: IGame): ReadonlyArray<number> {
    const automa = game.automa;
    const corp = AutomaCorporations.activeCorp(game);
    const tags = corp?.markerTags?.(game) ?? corp?.info.whiteMarkerTracks;
    if (automa === undefined || tags === undefined) {
      return [];
    }
    const out: Array<number> = [];
    for (const tag of tags) {
      const index = automa.board.getTrackIndexForTag(tag);
      if (index !== undefined && !out.includes(index)) {
        out.push(index);
      }
    }
    return out;
  }

  /** The public cube model (open table information — the client draws them). */
  public static cubeModels(game: IGame): ReadonlyArray<MarsBotCorpCubeModel> {
    const triggered = game.automa?.corpCubesTriggered ?? new Set<string>();
    return AutomaCorporations.cubesOf(game).map((cube) => ({
      trackIndex: cube.trackIndex,
      position: cube.position,
      cubeType: cube.cubeType,
      spent: triggered.has(AutomaCorporations.cubeKey(cube.trackIndex, cube.position)),
    }));
  }

  /**
   * The bot's marker just ADVANCED onto `position` of `trackIndex`. Runs the
   * corporation's per-advance effect, then its cube effect when an unspent
   * cube sits there (RB-B: before and in addition to the printed icon).
   * Returns true when the corporation REPLACED the printed action — the
   * caller then skips it.
   */
  public static onTrackAdvanced(game: IGame, trackIndex: number, position: number, printedAction: TrackAction | undefined): boolean {
    const automa = game.automa;
    const corp = AutomaCorporations.activeCorp(game);
    if (automa === undefined || corp === undefined) {
      return false;
    }
    // A per-advance effect (C04: «each time MarsBot advances the building or
    // event track…») fires for every successful step, cube or not.
    corp.onTrackAdvance?.(game, trackIndex, position);
    if (corp.onTrackCubeTrigger === undefined) {
      return false;
    }
    const key = AutomaCorporations.cubeKey(trackIndex, position);
    if (automa.corpCubesTriggered.has(key)) {
      return false; // Spent: a regressed track never re-arms it (RB-B).
    }
    const cube = AutomaCorporations.cubesOf(game)
      .find((c) => c.trackIndex === trackIndex && c.position === position);
    if (cube === undefined) {
      return false;
    }
    // Marked BEFORE the effect runs: the effect can cascade back onto this very
    // track (Helion's draw resolves a card), and a cube must never fire twice.
    automa.corpCubesTriggered.add(key);
    return corp.onTrackCubeTrigger(game, cube, printedAction) === 'replaces-action';
  }

  /**
   * The space the bot landed on has been fully resolved (C29 Manutech). The
   * AFTER twin of `onTrackAdvanced`: that one runs BEFORE the printed icon,
   * this one after it and after whatever cascade it opened. `depth` is the
   * resolver's own, so a corporation that advances the track again keeps the
   * shared runaway guard intact.
   */
  public static onTrackSpaceResolved(game: IGame, trackIndex: number, position: number, depth: number): void {
    AutomaCorporations.activeCorp(game)?.onTrackSpaceResolved?.(game, trackIndex, position, depth);
  }

  /**
   * A tile landed on Mars — dispatched from `Game.addTile`, the one place
   * every placement (either seat, any source) goes through.
   */
  public static onTilePlaced(game: IGame, player: IPlayer, space: Space): void {
    AutomaCorporations.activeCorp(game)?.onTilePlaced?.(game, player, space);
  }

  /**
   * A COLONY was founded by `builder` — dispatched from BOTH build sites,
   * each beside the engine's own «any player built a colony» loop (C33).
   */
  public static onColonyBuilt(game: IGame, builder: IPlayer): void {
    AutomaCorporations.activeCorp(game)?.onColonyBuilt?.(game, builder);
  }

  /**
   * MarsBot is ABOUT to take one of its four printed global-parameter actions
   * (raise the temperature / raise oxygen / place an ocean / raise Venus).
   * `true` means the seated corporation REPLACED it and the caller must do
   * NOTHING — the first hook in this framework whose answer cancels an action
   * instead of adding to one (C36 Pristar).
   *
   * Consulted at MarsBot's own action sites rather than inside the engine's
   * parameter methods, because the trigger is the printed ACTION: a greenery
   * raises oxygen as a consequence of placing a TILE, and «place a greenery»
   * is not one of the four sentences.
   */
  public static replacesParameterRaise(game: IGame, parameter: GlobalParameter): boolean {
    return AutomaCorporations.activeCorp(game)?.onWouldRaiseParameter?.(game, parameter) === 'replaces-action';
  }

  /**
   * What the seated corporation adds to MarsBot's strength on EVERY award
   * (C42). Asked from the ONE place that derives it
   * (`AutomaMAEvaluation.botAwardScore`), so the funding decision, the award
   * overlay and the endgame scoring can never disagree.
   */
  public static awardScoreBonus(game: IGame): number {
    return AutomaCorporations.activeCorp(game)?.awardScoreBonus?.(game) ?? 0;
  }

  /**
   * MarsBot resolved one printed TAG — dispatched from `AutomaResolver`, the
   * one place a bot tag is ever resolved (card tags and starting tags alike).
   */
  public static onTagResolved(game: IGame, tag: Tag): void {
    AutomaCorporations.activeCorp(game)?.onTagResolved?.(game, tag);
  }

  /**
   * MarsBot got a MICROBE ADVANCEMENT with no tag behind it (the Venus board's
   * printed microbe cell). Dispatched from that ONE site, beside the
   * sanctioned human reactors the same FAQ already fires there.
   */
  public static onMicrobeAdvancement(game: IGame): void {
    AutomaCorporations.activeCorp(game)?.onMicrobeAdvancement?.(game);
  }

  /**
   * The corporation's OWN endgame VP, if it prints an endgame clause (C25).
   * Called from the scoring pass, so it must stay read-only.
   */
  public static endgameVictoryPoints(game: IGame): number {
    return AutomaCorporations.activeCorp(game)?.endgameVictoryPoints?.(game) ?? 0;
  }

  // ── The campaign portfolio (docs/claude/prompts/marsbot-portfolio-dividends.md) ──
  //
  // The PRIMARY is `activeCorp` and the ONLY corporation any hook above is
  // dispatched to. A HOLDING is never dispatched to: no setup, no starting
  // tags, no effect, no Before-Action-Phase / Round-Start box, no cubes, no
  // draft priority, no bonus cards. It pays one thing — its dividend — and
  // that is asked only by the scoring pass, below.

  /**
   * Which of the requested holdings can be seated next to `primary`: each one
   * once, never the primary itself, and only one this game could have drawn
   * (`eligible` — its printed module condition met, no human holding its
   * original). Pure, so the campaign and the gate agree.
   */
  public static seatableHoldings(requested: ReadonlyArray<MarsBotCorpId>, primary: MarsBotCorpId, eligible: ReadonlyArray<MarsBotCorpId>): Array<MarsBotCorpId> {
    const seated: Array<MarsBotCorpId> = [];
    for (const id of requested) {
      if (id !== primary && eligible.includes(id) && !seated.includes(id)) {
        seated.push(id);
      }
    }
    return seated;
  }

  /** The holdings of this game's portfolio, in acquisition order. */
  public static holdings(game: IGame): ReadonlyArray<MarsBotCorpId> {
    return game.automa?.holdings ?? [];
  }

  /**
   * One corporation's dividend as if it were a holding (the face's live reading, the bench):
   * the clause's own formula, then the box's GOAL — three tiers on the corporation's OWN goal count
   * (`goal(game)`, an operand the formula does not measure) — applied HERE, once, from the box's data.
   */
  public static dividendOf(game: IGame, id: MarsBotCorpId): MarsBotDividendResult {
    if (game.automa === undefined) {
      return NO_DIVIDEND;
    }
    const corp = AutomaCorporations.REGISTRY[id];
    return withDividendGoal(corp.dividend(game), marsBotDividendInfo(id).goal, corp.goal(game));
  }

  /**
   * Every holding's dividend — the `dividendVp` term of the bot's breakdown.
   * Called from the scoring pass (live, every model), so read-only: a clause
   * re-derives from state and never writes (purity guard in
   * `tests/automa/MarsBotDividends.spec.ts`).
   */
  public static dividends(game: IGame): ReadonlyArray<MarsBotDividendDetail> {
    return AutomaCorporations.holdings(game).map((corporation) => ({
      corporation,
      ...AutomaCorporations.dividendOf(game, corporation),
    }));
  }

  /** MarsBot took a Failed Action — dispatched from the ONE `failedAction`. */
  public static onFailedAction(game: IGame, reason: FailedActionReason): void {
    AutomaCorporations.activeCorp(game)?.onFailedAction?.(game, reason);
  }

  /**
   * What the seated corporation pays for THIS failed action, given the
   * difficulty's standard amount (C44). Asked BEFORE the money moves, so one
   * journal line states one number.
   */
  public static failedActionCompensation(game: IGame, reason: FailedActionReason, standard: number): number {
    return AutomaCorporations.activeCorp(game)?.failedActionCompensation?.(game, reason) ?? standard;
  }

  /**
   * MarsBot SPENT floaters for an extra action card — dispatched from the ONE
   * place that ever spends them, after the pool is charged and logged (C34).
   */
  public static onFloatersSpent(game: IGame, count: number): void {
    AutomaCorporations.activeCorp(game)?.onFloatersSpent?.(game, count);
  }

  /**
   * Venus rose by `steps`, from ANY source — dispatched from
   * `Game.increaseVenusScaleLevel` beside the human Aphrodite's own payout.
   */
  public static onVenusIncreased(game: IGame, steps: number): void {
    AutomaCorporations.activeCorp(game)?.onVenusIncreased?.(game, steps);
  }

  /** The READ-ONLY twin of {@link onVenusIncreased}: the facts, `undefined` = it reacts and does not say how, `null` = no reaction. */
  public static venusIncreasedForecast(game: IGame, steps: number): ReadonlyArray<EffectForecastFact> | undefined | null {
    const corp = AutomaCorporations.activeCorp(game);
    return corp?.onVenusIncreased === undefined || steps <= 0 ? null : corp.venusIncreasedForecast?.(game, steps);
  }

  /**
   * The ROUND START box, immediately before the Research Phase. Guarded once
   * per generation by its own marker — the same shape as the Before-Action-
   * Phase box, so a reload or an undo can never run it twice.
   */
  public static onRoundStart(game: IGame): void {
    const automa = game.automa;
    const corp = AutomaCorporations.activeCorp(game);
    if (automa === undefined || corp?.roundStart === undefined) {
      return;
    }
    if (automa.corpRoundStartGeneration >= game.generation) {
      return;
    }
    automa.corpRoundStartGeneration = game.generation;
    corp.roundStart(game);
  }

  /**
   * A HUMAN played a card — the bot corporation's window onto the other side
   * of the table (C08). Dispatched from `Player.onCardPlayed`; the bot's own
   * flips never go through it, and the guard keeps it that way.
   */
  public static onHumanCardPlayed(game: IGame, player: IPlayer, card: ICard): void {
    if (player.isMarsBot) {
      return;
    }
    AutomaCorporations.activeCorp(game)?.onHumanCardPlayed?.(game, player, card);
  }

  /**
   * The READ-ONLY twin of {@link onHumanCardPlayed} for the effect forecast:
   * the active corporation's own forecast facts, or — when it reacts to human
   * plays without describing itself — `undefined`, which the engine reports
   * as an honest `unknown`. `null` = no corporation / no reaction at all.
   */
  public static humanCardPlayedForecast(game: IGame, player: IPlayer, card: ICard, ctx: EffectForecastContext): ReadonlyArray<EffectForecastFact> | undefined | null {
    if (player.isMarsBot) {
      return null;
    }
    const corp = AutomaCorporations.activeCorp(game);
    if (corp === undefined || corp.onHumanCardPlayed === undefined) {
      return null;
    }
    return corp.humanCardPlayedForecast?.(game, player, card, ctx);
  }

  /** The READ-ONLY twin of {@link onTilePlaced} for the cell dossier: what the bot's corporation gets for YOUR tile here. */
  public static tilePlacedPreview(game: IGame, player: IPlayer, space: Space, ctx: PlacementPreviewContext): ReadonlyArray<BoardFact> {
    return player.isMarsBot ? [] : AutomaCorporations.activeCorp(game)?.tilePlacedPreview?.(game, player, space, ctx) ?? [];
  }

  /** See `MarsBotCorp.answersOceanWithOcean`. */
  public static answersOceanWithOcean(game: IGame): boolean {
    return AutomaCorporations.activeCorp(game)?.answersOceanWithOcean?.(game) === true;
  }

  /** Does the active corporation react to TILE placements at all (the
   *  forecast reports it honestly as a deferred `unknown` for a tile-placing
   *  operation)? */
  public static reactsToTilePlacement(game: IGame): MarsBotCorp | undefined {
    const corp = AutomaCorporations.activeCorp(game);
    return corp?.onTilePlaced !== undefined ? corp : undefined;
  }

  /** Does the seated corporation react to a colony being built (C33 Poseidon —
   *  the effect forecast reports it honestly as an `unknown` for an operation
   *  that builds one)? */
  public static reactsToColonyBuilt(game: IGame): MarsBotCorp | undefined {
    const corp = AutomaCorporations.activeCorp(game);
    return corp?.onColonyBuilt !== undefined ? corp : undefined;
  }

  /**
   * The bot GAINED M€ — dispatched from the one choke point every gain goes
   * through (`Stock.add`), so a corporation that redirects its income (C06's
   * bank) sees all of it and no caller has to know. Silent for every other
   * corporation and for non-automa games.
   */
  public static onBotGainedMegacredits(game: IGame, amount: number): void {
    AutomaCorporations.activeCorp(game)?.onMegacreditsGained?.(game, amount);
  }

  /** The READ-ONLY twin of {@link onBotGainedMegacredits}, in the conventions of {@link humanCardPlayedForecast}. */
  public static botGainedMegacreditsForecast(game: IGame, amount: number): ReadonlyArray<EffectForecastFact> | undefined | null {
    const corp = AutomaCorporations.activeCorp(game);
    if (corp === undefined || corp.onMegacreditsGained === undefined || amount <= 0) {
      return null;
    }
    return corp.megacreditsGainedForecast?.(game, amount);
  }

  /** Corporation Effect dispatch — EVERY path that resolves a bot project card calls this first. */
  public static onProjectCardResolving(game: IGame, card: IProjectCard): void {
    AutomaCorporations.activeCorp(game)?.onProjectCardResolving?.(game, card);
  }

  /** Corporation-specific bonus card (B22–B32) dispatch. Undefined for a foreign id. */
  public static resolveCorpBonusCard(game: IGame, id: BonusCardId): BonusCardOutcome | undefined {
    const corp = AutomaCorporations.activeCorp(game);
    if (corp === undefined || !corp.info.corpBonusCards.includes(id)) {
      return undefined;
    }
    return corp.resolveBonusCard?.(game, id);
  }
}
