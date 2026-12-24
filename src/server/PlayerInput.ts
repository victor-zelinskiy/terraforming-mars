import {ICard} from './cards/ICard';
import {Message} from '../common/logs/Message';
import {PlayerInputType} from '../common/input/PlayerInputType';
import {InputResponse} from '../common/inputs/InputResponse';
import {IPlayer} from './IPlayer';
import {PlayerInputModel, StartGamePromptMeta, BonusActionPromptMeta, AwardFundingPromptMeta, ChoiceContext, ColonyBonusCollectMeta, DeckPickPromptMeta, DiscardPromptMeta, DraftPromptMeta, FinalGreeneryPromptMeta, PlacementContext, ResourceGainPromptMeta, CardResourceDistributionMeta, VenusBonusPromptMeta, SpendHeatPromptMeta, VotePromptMeta, SupportPromptMeta, DelegatePromptMeta, BannerPromptMeta, VotePaymentMeta, PartyActionPromptMeta, ResolutionActionPromptMeta, ParliamentPhaseMarker, ChairmanQuestPromptMeta, AgendaWalkPromptMeta} from '../common/models/PlayerInputModel';
import {BotAttackPromptMeta} from '../common/models/BotAttackPromptModel';
import {ExternalDrawTakeMeta} from '../common/models/ExternalDrawPromptModel';
import {DeltaBonusPromptMeta} from '../common/models/DeltaBonusPromptModel';
import {CardName} from '../common/cards/CardName';
import type {CapturedEventContext} from './events/EventRecorder';

export interface PlayerInput {
    type: PlayerInputType;
    buttonLabel: string;
    title: string | Message;
    warning?: string | Message;
    // Explicit start-of-game-flow marker (see StartGamePromptMeta). Serialized
    // centrally in ServerModel.getWaitingFor.
    startGamePrompt?: StartGamePromptMeta;
    // Explicit "this action menu is a card-granted BONUS action" marker (see
    // BonusActionPromptMeta). Serialized centrally in ServerModel.getWaitingFor.
    bonusActionPrompt?: BonusActionPromptMeta;
    // Explicit award-funding marker (see AwardFundingPromptMeta). Routes the
    // prompt to the modern AwardsOverlay. Serialized in ServerModel.getWaitingFor.
    awardFundingPrompt?: AwardFundingPromptMeta;
    // Explicit contextual-choice marker (see ChoiceContext). Routes the prompt to
    // the premium ContextualChoiceContent modal. Serialized in getWaitingFor.
    choiceContext?: ChoiceContext;
    // THE CARD WHOSE ACTION IS BEING COPIED, when this prompt was raised inside
    // a copied action. Stamped by `Player.setWaitingFor` from the live event
    // scope — never by a card. Serialized in getWaitingFor.
    copiedActionSource?: CardName;
    // THE SCOPE THE ANSWER RUNS IN, when it is not the one the prompt is set under: a copied action that RETURNS its prompt
    // (`EventRecorder.withCopiedActionFrom`) — the scope of the copy is closed by the time anybody asks. Never serialized.
    eventScope?: CapturedEventContext;
    // ANOTHER SEAT'S MOVE raised this question. Stamped by `DeferredActionsQueue.run`
    // off the action's priority — never by a card. Serialized in getWaitingFor.
    raisedByAnotherSeat?: true;
    // Explicit placement cancellability marker (see PlacementContext). Drives the
    // PlacementBanner's "cancel"/honest-reason UI. Serialized in getWaitingFor.
    placementContext?: PlacementContext;
    // Explicit Venus alt-track bonus marker (see VenusBonusPromptMeta). Routes the
    // prompt to the premium VenusBonusContent modal. Serialized in getWaitingFor.
    venusBonusPrompt?: VenusBonusPromptMeta;
    // Explicit "spend N heat" marker (see SpendHeatPromptMeta). Routes the Stormcraft
    // heat-source AndOptions to the premium SpendHeatContent modal. Serialized in
    // getWaitingFor.
    spendHeatPrompt?: SpendHeatPromptMeta;
    // Explicit "this SelectCard is a DISCARD FROM HAND" marker (see
    // DiscardPromptMeta) — the ONE signal the console's unified discard flow
    // keys off, whoever demands the discard. Serialized in getWaitingFor.
    discardPrompt?: DiscardPromptMeta;
    // Explicit "these candidates were just turned over off the deck FOR this
    // decision" marker (see DeckPickPromptMeta) — what tells the console the
    // cards are a temporary reveal rather than anybody's property. Serialized
    // on SelectCard.toModel (nesting-safe), not centrally.
    deckPickPrompt?: DeckPickPromptMeta;
    // Explicit "this SelectCard is a DRAFT PICK" marker (see DraftPromptMeta) —
    // pass direction, neighbors and pick total for the console draft flow.
    // Serialized on SelectCard.toModel (nesting-safe).
    draftPrompt?: DraftPromptMeta;
    // Explicit "this is the FINAL GREENERY beat" marker (see
    // FinalGreeneryPromptMeta) — one branch places, the other ENDS the game.
    finalGreeneryPrompt?: FinalGreeneryPromptMeta;
    // Explicit "collect the colony bonus another player's trade paid you"
    // marker (see ColonyBonusCollectMeta). Serialized on SelectOption.toModel
    // (nesting-safe), not centrally.
    colonyBonusPrompt?: ColonyBonusCollectMeta;
    // Explicit "a MarsBot effect forces this choice on you" context (see
    // BotAttackPromptMeta) — attacker, source card, what leaves and the exact
    // per-candidate consequence. Serialized on the input's own toModel
    // (nesting-safe), not centrally.
    botAttackPrompt?: BotAttackPromptMeta;
    // Explicit "take the cards an EXTERNAL effect drew for you" marker (see
    // ExternalDrawTakeMeta) — cause, initiator, trigger card and the intake
    // identity. Serialized on SelectCard.toModel (nesting-safe), not centrally.
    externalDrawPrompt?: ExternalDrawTakeMeta;
    deltaBonusPrompt?: DeltaBonusPromptMeta;
    // Explicit "this SelectOption is a GATE of the Mars Parliament's political
    // phase" marker (see ParliamentPhasePromptMeta) — the static half; the
    // seats still awaited are filled centrally in ServerModel.getWaitingFor
    // (a gate is always the TOP-LEVEL prompt).
    parliamentPhasePrompt?: ParliamentPhaseMarker;
    // Explicit "this SelectOption is the CHAIRMAN-QUEST gate" marker (see
    // ChairmanQuestPromptMeta) — nothing of the quest's reward is applied
    // until it is answered. Serialized centrally in ServerModel.getWaitingFor
    // (the gate is always the TOP-LEVEL prompt).
    chairmanQuestPrompt?: ChairmanQuestPromptMeta;
    // Explicit "this AndOptions DISTRIBUTES a card resource over the chosen
    // cards" marker (see CardResourceDistributionMeta) — the candidates as
    // faces, the sum, the VP reading of every amount. Serialized on
    // AndOptions.toModel (nesting-safe), not centrally.
    cardResourceDistributionPrompt?: CardResourceDistributionMeta;
    // Explicit "a WALK OF THE CAREER asks this" marker (see
    // AgendaWalkPromptMeta) — which reactor, which walk. Serialized on the
    // input's own toModel (nesting-safe), not centrally.
    agendaWalkPrompt?: AgendaWalkPromptMeta;

    // Contextual annotation identifying this PlayerInput.
    annotation: string | undefined;
    /**
     * When false, this input should not be the default selected PlayerInput.
     * When unset or true, this input may be the default selected PlayerInput.
     *
     * Used only when this option is a child option of an OrOptions.
     */
    eligibleForDefault?: boolean;
    /**
     * When true, this indicates that the input is optional and the user should
     * continue to poll for updates. Used by the draft re-pick flow: after a
     * player has made their required pick they get an optional re-pick prompt
     * while others are still choosing. The premium client treats optional
     * inputs as "waiting for others" (see DraftFlowOverlay / WaitingFor.vue),
     * so re-pick UI is intentionally not surfaced.
     */
    optional?: boolean;

    cb(...item: any): PlayerInput | undefined;

    /**
     * Converts this PlayerInput to the model received by the UI.
     */
    toModel(player: IPlayer): PlayerInputModel;

    /**
     * Processes and validates `response` for this PlayerInput which is meant for the given `player`.
     *
     * This is another mechainsm for calling cb() with a client-side response.
     */
    process(response: InputResponse, player: IPlayer): PlayerInput | undefined;
}

const NULL_FUNCTION = () => undefined;

export abstract class BasePlayerInput<T> implements PlayerInput {
  public readonly type: PlayerInputType;
  public buttonLabel: string = 'Save';
  public title: string | Message;
  public warning?: string | Message;
  public cb: (param: T) => PlayerInput | undefined = NULL_FUNCTION;
  public eligibleForDefault: boolean | undefined = undefined;
  public optional?: boolean;
  public annotation: string | undefined;
  public startGamePrompt: StartGamePromptMeta | undefined;
  public bonusActionPrompt: BonusActionPromptMeta | undefined;
  public awardFundingPrompt: AwardFundingPromptMeta | undefined;
  public choiceContext: ChoiceContext | undefined;
  /**
   * THE CARD WHOSE ACTION IS BEING COPIED, when this prompt was raised inside a
   * copied action (Project Inspection, Viron, Robotic Workforce, the
   * Hydronetwork's stage-7 reuse).
   *
   * Stamped by `Player.setWaitingFor` from the live event scope — NEVER by the
   * card, which is the whole point: attribution that depends on every card
   * remembering to mark itself is attribution that a new card silently lacks.
   * Deliberately its own field rather than a synthesised `choiceContext`: this
   * is a FACT about where the prompt came from, and `choiceContext` also drives
   * how a prompt is PRESENTED, so writing one would re-route prompts that are
   * rendering correctly today.
   */
  public copiedActionSource: CardName | undefined;
  /** ANOTHER SEAT'S MOVE raised this question — stamped by the queue that asked it, never by a card. */
  public raisedByAnotherSeat: true | undefined;
  public placementContext: PlacementContext | undefined;
  public venusBonusPrompt: VenusBonusPromptMeta | undefined;
  public spendHeatPrompt: SpendHeatPromptMeta | undefined;
  public discardPrompt: DiscardPromptMeta | undefined;
  public repeatActionPrompt: boolean | undefined;
  public deckPickPrompt: DeckPickPromptMeta | undefined;
  public draftPrompt: DraftPromptMeta | undefined;
  public finalGreeneryPrompt: FinalGreeneryPromptMeta | undefined;
  public colonyBonusPrompt: ColonyBonusCollectMeta | undefined;
  public botAttackPrompt: BotAttackPromptMeta | undefined;
  public externalDrawPrompt: ExternalDrawTakeMeta | undefined;
  public deltaBonusPrompt: DeltaBonusPromptMeta | undefined;
  public resourceGainPrompt: ResourceGainPromptMeta | undefined;
  public votePrompt: VotePromptMeta | undefined;
  public supportPrompt: SupportPromptMeta | undefined;
  public delegatePrompt: DelegatePromptMeta | undefined;
  public bannerPrompt: BannerPromptMeta | undefined;
  public votePayment: VotePaymentMeta | undefined;
  public partyActionPrompt: PartyActionPromptMeta | undefined;
  public resolutionActionPrompt: ResolutionActionPromptMeta | undefined;
  public parliamentPhasePrompt: ParliamentPhaseMarker | undefined;
  public chairmanQuestPrompt: ChairmanQuestPromptMeta | undefined;
  public cardResourceDistributionPrompt: CardResourceDistributionMeta | undefined;
  public agendaWalkPrompt: AgendaWalkPromptMeta | undefined;

  public abstract toModel(player: IPlayer): PlayerInputModel;
  public abstract process(response: InputResponse, player: IPlayer): PlayerInput | undefined;

  constructor(type: PlayerInputType, title: string | Message = '') {
    this.type = type;
    this.title = title;
  }

  public andThen(cb: (param: T) => PlayerInput | undefined): this {
    if (this.cb !== NULL_FUNCTION) {
      const THROW_STATE_ERRORS = Boolean(process.env.THROW_STATE_ERRORS);
      if (THROW_STATE_ERRORS) {
        throw new Error('andThen called twice');
      } else {
        console.error('andThen called twice');
        return this;
      }
    }
    this.cb = cb;
    return this;
  }

  public setTitle(title: string | Message) : this {
    this.title = title;
    return this;
  }

  public setButtonLabel(buttonLabel: string) : this {
    this.buttonLabel = buttonLabel;
    return this;
  }

  public setWarning(warning: string | Message) : this {
    this.warning = warning;
    return this;
  }

  annotate(annotation: string): this {
    this.annotation = annotation;
    return this;
  }

  /** Mark this prompt as belonging to the start-of-game flow (chainable). */
  public markStartGamePrompt(meta: StartGamePromptMeta): this {
    this.startGamePrompt = meta;
    return this;
  }

  /** Mark this action menu as a card-granted BONUS action (chainable). */
  public markBonusActionPrompt(meta: BonusActionPromptMeta): this {
    this.bonusActionPrompt = meta;
    return this;
  }

  /** Mark this prompt as an award-funding selection (chainable). */
  public markAwardFundingPrompt(meta: AwardFundingPromptMeta): this {
    this.awardFundingPrompt = meta;
    return this;
  }

  /** Attach contextual-choice metadata (source card + trigger) so the premium
   *  client renders a CONTEXTUAL modal instead of a bare option list (chainable). */
  public markChoiceContext(meta: ChoiceContext): this {
    this.choiceContext = meta;
    return this;
  }

  /** Mark whether this tile-placement prompt can be cancelled before it commits
   *  (chainable). The PlacementBanner reads it to show "cancel" or an honest
   *  "can't cancel" reason. */
  public markPlacementContext(meta: PlacementContext): this {
    this.placementContext = meta;
    return this;
  }

  /** Mark this prompt as a Venus alt-track bonus selection (chainable). */
  public markVenusBonusPrompt(meta: VenusBonusPromptMeta): this {
    this.venusBonusPrompt = meta;
    return this;
  }

  /** Mark this prompt as a "spend N heat" Stormcraft source selection (chainable). */
  public markSpendHeatPrompt(meta: SpendHeatPromptMeta): this {
    this.spendHeatPrompt = meta;
    return this;
  }

  /** Mark this `SelectCard` as a DISCARD FROM HAND (chainable). Every rule that
   *  makes a player throw cards away attaches this at the prompt's construction
   *  so the client can route ALL discards — a card effect, a colony bonus, a
   *  global event, a CEO action — to the same surface and the same animation.
   *  See {@link DiscardPromptMeta} and `inputs/discardPrompt.ts` for factories. */
  public markDiscardPrompt(meta: DiscardPromptMeta): this {
    this.discardPrompt = meta;
    return this;
  }

  /** Mark this `SelectCard` as the pick of AN ALREADY-USED CARD ACTION TO RUN
   *  AGAIN (chainable) — the candidates are the player's own played cards and
   *  none of them leaves the tableau. The console draws a repeat on the TABLE,
   *  never in the hand's own surfaces, and it can only tell the two apart from
   *  this marker: both are `SelectCard`s of cards the player owns. */
  public markRepeatActionPrompt(): this {
    this.repeatActionPrompt = true;
    return this;
  }

  /** Mark this `SelectCard`'s candidates as a TEMPORARY REVEAL off the deck (or
   *  the discard pile) — cards turned over FOR this decision that belong to
   *  nobody yet, and of which the unpicked ones are about to be discarded.
   *  Attached by `ChooseCards`, the one deferred action every producer of this
   *  prompt goes through. See {@link DeckPickPromptMeta} and
   *  `inputs/deckPickPrompt.ts` for the factories. */
  public markDeckPickPrompt(meta: DeckPickPromptMeta): this {
    this.deckPickPrompt = meta;
    return this;
  }

  /** Mark this `SelectOption` as the COLLECT step of a colony bonus paid by
   *  ANOTHER player's trade (chainable). The card is drawn on the answer, so
   *  nothing reaches a hand its owner has not looked at, and the console can
   *  announce the delivery and take the player to the colony that paid it.
   *  See {@link ColonyBonusCollectMeta}. */
  public markColonyBonusPrompt(meta: ColonyBonusCollectMeta): this {
    this.colonyBonusPrompt = meta;
    return this;
  }

  /** Mark this `SelectCard` as a DRAFT PICK (chainable). Attached in ONE place —
   *  `Draft.askPlayerToDraft`, the funnel every draft variant goes through — so
   *  the client's draft flow keys off structure (direction / neighbors / pick
   *  total), never off the translatable title. See {@link DraftPromptMeta}. */
  public markDraftPrompt(meta: DraftPromptMeta): this {
    this.draftPrompt = meta;
    return this;
  }

  /** Mark this prompt as the FINAL GREENERY beat (chainable): one branch places
   *  a greenery, the other ENDS the player's game. The client must never have
   *  to tell those apart by reading their titles. */
  public markFinalGreeneryPrompt(meta: FinalGreeneryPromptMeta): this {
    this.finalGreeneryPrompt = meta;
    return this;
  }

  /** Mark this prompt as a MANDATORY choice a MarsBot effect forces on its
   *  victim (chainable): who attacks, which of the bot's cards did it, what
   *  leaves, and the exact per-candidate consequence. Built by
   *  `automa/AutomaAttackPrompt.ts` — every hostile bot effect that makes a
   *  human point at one of their own objects goes through it, so the console
   *  never has to recover any of that from an English sentence.
   *  See {@link BotAttackPromptMeta}. */
  public markBotAttackPrompt(meta: BotAttackPromptMeta): this {
    this.botAttackPrompt = meta;
    return this;
  }

  /** Mark this `SelectCard` as an ADD-RESOURCE-TO-CARD pick (chainable): how
   *  many land, which resource, and the per-candidate VP reading — the premium
   *  target preview a live/deferred pick otherwise has no channel for.
   *  Stamped by `AddResourcesToCard.buildSelectCard`, the one funnel of the
   *  family. See {@link ResourceGainPromptMeta}. */
  public markResourceGainPrompt(meta: ResourceGainPromptMeta): this {
    this.resourceGainPrompt = meta;
    return this;
  }

  /** Mark this `SelectCard` as the mandatory TAKE step of an EXTERNAL draw —
   *  cards another player's action (MarsBot included) granted the recipient,
   *  drawn at trigger time and withheld from the hand until taken here.
   *  See {@link ExternalDrawTakeMeta}. */
  public markExternalDrawPrompt(meta: ExternalDrawTakeMeta): this {
    this.externalDrawPrompt = meta;
    return this;
  }

  /** Mark this prompt as a CARD-GRANTED BONUS MOVE on the Delta Project track
   *  (chainable): which card granted it, where the marker would land, and the
   *  server's own verdict on what it costs. Built by
   *  `deferredActions/BonusDeltaAdvance.ts` — the one entry point for such a
   *  move — so the console never recovers any of it from an option title.
   *  See {@link DeltaBonusPromptMeta}. */
  public markDeltaBonusPrompt(meta: DeltaBonusPromptMeta): this {
    this.deltaBonusPrompt = meta;
    return this;
  }

  /** Mark this `SelectParty` as the Turmoil Redux VOTE (chainable): where the
   *  delegate comes from and what it costs. Built by
   *  `parliament/ParliamentHandler.voteOption` — the one producer. See
   *  {@link VotePromptMeta}. */
  public markVotePrompt(meta: VotePromptMeta): this {
    this.votePrompt = meta;
    return this;
  }

  /** Mark this `SelectParty` as the pick of a Turmoil Redux POPULAR SUPPORT
   *  AREA (chainable): what the answer does to each party's area. Built by
   *  `parliament/DiscardPopularSupport` — the one producer. See
   *  {@link SupportPromptMeta}. */
  public markSupportPrompt(meta: SupportPromptMeta): this {
    this.supportPrompt = meta;
    return this;
  }

  /** Mark this `SelectParty` as the pick of ONE Turmoil Redux DELEGATE off the
   *  table (chainable): every pickable figure and what taking it does. Built by
   *  `parliament/RemoveDelegate` — the one producer. See {@link DelegatePromptMeta}. */
  public markDelegatePrompt(meta: DelegatePromptMeta): this {
    this.delegatePrompt = meta;
    return this;
  }

  /** Mark this `SelectParty` as the placement of the player's CUBE on a party's BANNER (chainable) — Septem
   *  Tribus:redux. Built by `parliament/PlaceBannerCube` — the one producer. See {@link BannerPromptMeta}. */
  public markBannerPrompt(meta: BannerPromptMeta): this {
    this.bannerPrompt = meta;
    return this;
  }

  /** Mark this `SelectPayment` as the bill of a Turmoil Redux VOTE from the
   *  reserve (chainable). Built by `SelectPaymentDeferred` for
   *  `ParliamentHandler.voteOption` — the one producer. See {@link VotePaymentMeta}. */
  public markVotePayment(meta: VotePaymentMeta): this {
    this.votePayment = meta;
    return this;
  }

  /** Mark this prompt as a Turmoil Redux PARTY ACTION beat (chainable): which
   *  party, which action, which stage of it. Built by
   *  `parliament/parties/PartyEffects.ts` — every party action goes through
   *  it. See {@link PartyActionPromptMeta}. */
  public markPartyActionPrompt(meta: PartyActionPromptMeta): this {
    this.partyActionPrompt = meta;
    return this;
  }

  /** Mark this prompt as the ENACTED RESOLUTION'S ACTION (chainable): which
   *  resolution, which stage of it. Built by the resolution's own `action.execute`
   *  through `ParliamentHandler.resolutionActionOptions` — the party action's
   *  twin. See {@link ResolutionActionPromptMeta}. */
  public markResolutionActionPrompt(meta: ResolutionActionPromptMeta): this {
    this.resolutionActionPrompt = meta;
    return this;
  }

  /** Mark this `SelectOption` as a GATE of the Mars Parliament's political
   *  phase (chainable): which gate, which generation, which sitting. Built by
   *  `parliament/ParliamentPhase.stepGate` — the one producer. The seats still
   *  awaited are derived at model time. See {@link ParliamentPhasePromptMeta}. */
  public markParliamentPhase(meta: ParliamentPhaseMarker): this {
    this.parliamentPhasePrompt = meta;
    return this;
  }

  /** Mark this `SelectOption` as the CHAIRMAN-QUEST gate (chainable): the quest
   *  is complete and NOTHING has been applied yet. Built by
   *  `parliament/quests/ChairmanSeat.questPrompt` — the one producer.
   *  See {@link ChairmanQuestPromptMeta}. */
  public markChairmanQuest(meta: ChairmanQuestPromptMeta): this {
    this.chairmanQuestPrompt = meta;
    return this;
  }

  /** Mark this `AndOptions` as a DISTRIBUTION of a card resource over the
   *  chosen cards (chainable): the candidates as faces, the sum every answer
   *  must reach, the VP reading of every amount. Stamped by
   *  `AddResourcesToCards`, the one funnel of the family.
   *  See {@link CardResourceDistributionMeta}. */
  public markCardResourceDistribution(meta: CardResourceDistributionMeta): this {
    this.cardResourceDistributionPrompt = meta;
    return this;
  }

  /** Mark this input as the QUESTION a walk of the Career asks a card of the
   *  player's table (chainable) — TR78 Arwind Inc.'s fighters. Stamped by the
   *  shared steps the reactor defers (`AddResourcesToCard(s)`' `agendaWalk`):
   *  the pick and the distribution alike. See {@link AgendaWalkPromptMeta}. */
  public markAgendaWalkPrompt(meta: AgendaWalkPromptMeta): this {
    this.agendaWalkPrompt = meta;
    return this;
  }
}

export function getCardFromPlayerInput<T extends ICard>(cards: ReadonlyArray<T>, cardName: string): {card: T, idx: number} {
  const idx = cards.findIndex((card) => card.name === cardName);
  if (idx === -1) {
    throw new Error(`Card ${cardName} not found`);
  }
  const card = cards[idx];
  return {card, idx};
}

export function isNonNegativeInteger(val: number) {
  return val !== undefined && val >= 0 && Math.floor(val) === val;
}
