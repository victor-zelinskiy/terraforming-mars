import {CardModel} from './CardModel';
import type {PatentSaleModel} from './PatentSaleModel';
import {ColonyModel} from './ColonyModel';
import type {ActionEffect, ActionPreviewStep, VictoryPointsDelta} from './ActionPreviewModel';
import type {EffectForecast} from './EffectForecastModel';
import type {ActionFutilityVerdict} from './ActionFutilityModel';
import type {BotAttackPromptMeta} from './BotAttackPromptModel';
import type {ExternalDrawTakeMeta} from './ExternalDrawPromptModel';
import type {DeltaBonusPromptMeta} from './DeltaBonusPromptModel';
import type {DeltaBlockadeProjectionModel} from './DeltaBlockadeModel';
import type {DeltaEspionageProjectionModel} from './DeltaEspionageModel';
import type {TargetImpact, TargetImpactChange} from './TargetImpactModel';
import type {AdjacencyAmountBasis} from './CardAdjacencyPayoutModel';
import {CardName} from '../cards/CardName';
import type {CardResource} from '../CardResource';
import type {SpaceBonus} from '../boards/SpaceBonus';
import {Tag} from '../cards/Tag';
import {ColonyName} from '../colonies/ColonyName';
import {Color, ColorWithNeutral} from '../Color';
import type {DelegateAddress, DelegateOwner, ParliamentPhaseStage, PartyActionId, SupportRoom} from '../parliament/ParliamentTypes';
import {PayProductionModel} from './PayProductionUnitsModel';
import {ProductionLossSource} from './ProductionLossSource';
import {AresData} from '../ares/AresData';
import {Message} from '../logs/Message';
import {PartyName} from '../turmoil/PartyName';
import {SpaceId} from '../Types';
import {PaymentOptions} from '../inputs/Payment';
import {GlobalEventName} from '../turmoil/globalEvents/GlobalEventName';
import {Warning} from '../cards/Warning';
import {Units} from '../Units';
import {ClaimedToken} from '../underworld/UnderworldPlayerData';

/**
 * EXPLICIT, translation-proof marker that a top-level prompt belongs to the
 * start-of-game flow (StartGameFlowOverlay). Set server-side at the prompt's
 * construction and serialized centrally in ServerModel.getWaitingFor. The
 * client routes/labels purely off this — never off the (translatable) title.
 *
 *  - corporationPlay: 'play your chosen corporation' — the deferred REAL play
 *    of the picked corporation (tableau + starting M€ + corp effects happen
 *    only when the player answers THIS prompt, so the corporation is never
 *    "already played" before the player presses it).
 *  - corporationPay: 'pay for the project cards you bought' — the deferred
 *    card payment of the start (offered only when cards WERE bought). The
 *    M€ leave the stock only when the player answers it, so the deduction
 *    is a beat the player performs, never a number that already moved.
 *    `payment` carries what the press costs (structural — the client never
 *    parses the title).
 *  - corporationInitialAction: the corp first-action OrOptions
 *    ('Take first action of X corporation' + Pass).
 *  - corporationSelection: a 'choose an additional corporation to merge' SelectCard
 *    (Merger prelude) — pick ONE of the dealt corps; it joins the player's tableau.
 *  - preludeSelection: a 'play a prelude' SelectCard. `preludeMode`:
 *      'hand' = the player's own starting preludes (play each, one at a time);
 *      'draw' = drew N, play exactly ONE, discard the rest (New Partner /
 *               Valley Trust) — rendered as a distinct "choose one" block;
 *      'copy' = pick one ALREADY-PLAYED prelude to copy (Double Down) — the
 *               source must stay in the grid (nothing is drawn or discarded).
 *  - corporationMerge: CAMPAIGN missions 2–3 — the deliberate «Слияние»
 *    press: the freshly picked corporation is played ON TOP of the already
 *    deployed company (its own starting M€ / effects apply at THIS press,
 *    never silently inside the base deployment).
 *  - campaignBonus: CAMPAIGN — receive the comeback bonus M€ earned by the
 *    previous mission's placement. Its own press, right after the BASE
 *    corporation's resources and before any merge. `bonus` carries the
 *    amount (structural — the client never parses the title).
 *  - campaignLegacy: CAMPAIGN missions 2–4 — receive the project cards
 *    carried from the previous mission («Наследие проектов»), a deployment
 *    stage of its own AFTER the starting-hand purchase. `legacy` carries the
 *    count for the CTA (structural — the client never parses the title).
 */
export type StartGamePromptMeta = {
  kind: 'corporationPlay' | 'corporationPay' | 'corporationInitialAction' | 'corporationSelection' | 'preludeSelection'
    | 'corporationMerge' | 'campaignBonus' | 'campaignLegacy' | 'tenderCompensation';
  preludeMode?: 'hand' | 'draw' | 'copy';
  /** corporationPay: exactly what answering this prompt deducts. */
  payment?: {megacredits: number, cards: number};
  /** campaignBonus: how many M€ this press receives. */
  bonus?: {megaCredits: number};
  /** campaignLegacy: how many carried cards this press receives (`preludes` — the carried preludes beside them). */
  legacy?: {cards: number, preludes?: number};
  /** tenderCompensation: the tenders the Committee buys back at this press and what it pays for them. */
  compensation?: {tenders: number, megaCredits: number};
}

/**
 * EXPLICIT, translation-proof marker that this ACTION MENU is a BONUS ACTION —
 * an action a card granted OUTSIDE the normal turn structure («Фора» /
 * Head Start: «immediately take 2 actions», taken during the PRELUDES phase).
 *
 * The prompt is a byte-identical `OrOptions` action menu (same titles, same
 * option shapes) so every existing action surface keeps working unchanged; the
 * ONE thing that differs is that `Pass` and `End Turn` are not offered — a
 * bonus action cannot concede a generation that has not started. This marker is
 * what lets the client say WHY instead of «сейчас недоступно», and what lets
 * the console's start workspace hand the screen to the board and take it back
 * again. Detecting any of that from the menu's TITLE is impossible by design:
 * the title is the normal action-menu title precisely so the wheel, the task
 * router and the status label keep classifying it as an action menu.
 *
 * `remaining` counts the bonus actions still owed INCLUDING this one, so the
 * readout is `granted - remaining + 1` of `granted`.
 */
export type BonusActionPromptMeta = {
  /** The card that granted the bonus actions (its name IS its i18n key). */
  source: CardName;
  /** Bonus actions still owed, including the one this prompt is asking for. */
  remaining: number;
  /** How many the card granted in this batch. */
  granted: number;
  /**
   * PENDING GAINS the player may claim on THIS prompt without spending an
   * action («Фора»: the steel / M€ whose timing the card leaves to the
   * player). Each entry is a real option of the OrOptions — `index` is its
   * position, so the client submits `{type:'or', index, response:{type:
   * 'option'}}` and never has to find it by title. `amount` is the value AT
   * THIS MOMENT (the M€ gain depends on the hand size at claim time).
   */
  gains?: ReadonlyArray<{
    resource: 'steel' | 'megacredits',
    amount: number,
    index: number,
    /** The per-card rate behind `amount` (Head Start's M€): the client renders
     *  the FORMULA («по 2 M€ за карту в руке»), because the player's ordering
     *  decision depends on understanding that playing cards from hand shrinks
     *  the claim and drawing grows it. */
    perCardInHand?: number,
  }>;
}

/**
 * EXPLICIT, translation-proof marker that a top-level prompt is an AWARD-FUNDING
 * selection — an OrOptions with one SelectOption per fundable award, each titled
 * with the bare AwardName. The premium client routes it to the modern
 * AwardsOverlay (in a dedicated funding mode) instead of the generic option
 * modal, reusing the shared findAwardOptionPath / submitInnerActionResponse
 * machinery. `free` = the funding costs 0 M€ (e.g. Vitor's start-of-game action),
 * so the overlay shows "free sponsorship" pricing. Set server-side at the
 * prompt's construction; serialized centrally in ServerModel.getWaitingFor.
 */
export type AwardFundingPromptMeta = {
  free: boolean;
}

/** Where a contextual choice originated — the card / corporation / system that
 *  asks the player to decide. Drives the premium modal's source-card preview +
 *  kicker chip. `card` is the source card's name (undefined for system choices). */
export type ChoiceContextSource = {
  kind: 'card' | 'corporation' | 'standardProject' | 'colony' | 'system' | 'party' | 'resolution' | 'space';
  card?: CardName;
  /**
   * `kind: 'space'` — the BOARD CELL whose printed placement bonus asks
   * («place the microbe of this cell's bonus on which card?» — Amazonis
   * Planitia, Arabia Terra). The dock names the cell's bonus; the console
   * lights the cell itself while the player chooses.
   */
  space?: SpaceId;
  /**
   * `kind: 'space'` — what that cell PRINTS (its placement bonuses), so a surface names the giver by its own face —
   * the received-cards scene's grammar («Клетка поля» + the printed icons) — without reading the board.
   */
  bonus?: ReadonlyArray<SpaceBonus>;
  /** `kind: 'party'` — WHICH political party's effect asks (Turmoil Redux). */
  party?: PartyName;
  /** `kind: 'resolution'` — WHICH enacted resolution asks (catalog id). */
  resolution?: string;
  /**
   * The concrete NAME of a non-card source (which colony, which standard
   * project, which rule). Without it the console can only say «Колония», which
   * is barely better than saying nothing when three colonies could have paid
   * the bonus. Never set alongside `card` — a card face already is its name.
   */
  name?: string | Message;
  /**
   * `kind: 'colony'` — the CARD that pays this colony's bonus outside a trade
   * («gain all your colony bonuses»: Habitat Science, Productive Outpost,
   * Yvonne). The question stays the colony's (`name` is the tile), and `via`
   * is the key the workspace the card was pressed in claims the step by — the
   * same card the draw's reveal source names (`CardDrawRevealSource.via`).
   * Absent for a trade's or a build's bonus. Deliberately NOT `card`: that
   * member is the source's own face.
   */
  via?: CardName;
}

/**
 * EXPLICIT context for a top-level choice prompt (an `OrOptions` produced by a
 * triggered effect, an on-play decision, or a deferred action). Lets the premium
 * client (ContextualChoiceContent) render a CONTEXTUAL modal — source card on the
 * left, a "why this appeared" trigger line, rich per-option result chips — instead
 * of a context-less "Select one option" list. Set server-side, CO-LOCATED in the
 * card that builds the prompt (e.g. `OrOptions(...).markChoiceContext(...)`), and
 * serialized centrally in `ServerModel.getWaitingFor`. Backward-compatible: a
 * prompt WITHOUT it renders via the existing ModernOptionPicker.
 */
export type ChoiceContext = {
  source: ChoiceContextSource;
  /** A short "why this choice appeared" explanation (i18n text/Message), e.g.
   *  "A science tag was played." Rendered as the trigger/reason block. */
  trigger?: string | Message;
  /** Semantic mode — drives the kicker copy + accent. `optional-effect` =
   *  apply-or-skip (Pharmacy Union); `effect-choice` = pick between effects
   *  (Olympus); `attack` = target an opponent; `reward` = collect a bonus;
   *  `spend-source` = pick WHICH STORE pays one fixed cost (the same resource
   *  from the supply vs stored on a card — Modular Floodgates' steel), so the
   *  premium screen asks about the source, never «choose an effect». */
  mode?: 'optional-effect' | 'effect-choice' | 'attack' | 'reward' | 'spend-source';
  /**
   * A QUESTION THAT IS ONE OF A SERIES (PC04 Ecotec · Viral Enhancers: «per bio tag — 1 plant or 1 microbe on ANY
   * card»): one play asks the SAME question once per tag, and this says which one — `index` of `of` (1-based), the
   * grammar of P70's grant series (`VotePromptMeta.series`). The console reads it (never the title, never a count of
   * equal prompts in a row) to stand ONE visit through the series and to count «k / N». Absent on a lone question; an
   * old save without the field reads as one.
   */
  series?: GrantSeries;
}

/**
 * EXPLICIT marker describing whether a tile-placement prompt (`SelectSpace`) can
 * be CANCELLED before it commits. Set server-side (CO-LOCATED in the deferred
 * placement action via `BasePlayerInput.markPlacementContext`), serialized
 * centrally in `ServerModel.getWaitingFor`. The client `PlacementBanner` reads
 * `cancellable` to decide whether to show "Отменить размещение"; when it's false
 * it shows the honest `reason` (e.g. "resources already spent"). Backward-
 * compatible: a prompt without it keeps the previous client-hardcoded behaviour.
 */
export type PlacementContext = {
  cancellable: boolean;
  /** When `cancellable === false`, the honest reason (i18n text/Message). */
  reason?: string | Message;
  /** Where the placement came from, for the banner's source line. */
  source?: ChoiceContextSource;
  /**
   * WHAT THE PICK ITSELF CHARGES — a pay-on-commit placement (a standard project) has taken nothing yet: the stock still
   * reads whole, and the press on the cell takes the project's price with the cell's own. By the stock row's icon key
   * (`megacredits`, `heat` — Helion); absent when the placement is paid for already, on an older server too.
   */
  price?: Partial<Record<keyof Units, number>>;
}

/**
 * EXPLICIT, translation-proof marker that a top-level prompt is a VENUS ALT-TRACK
 * bonus selection — the reward for crossing a bonus step on the Alternative Venus
 * Board. Routes the prompt to the premium VenusBonusContent modal (selectable
 * resource tiles + the final-step wild bonus with an on-card target preview)
 * instead of the legacy numeric-distribution / OrOptions forms. Set server-side in
 * `GrantVenusAltTrackBonusDeferred`; serialized centrally in
 * `ServerModel.getWaitingFor`. Backward-compatible: a prompt without it renders via
 * the existing fallbacks.
 *
 *  - kind 'standard': pick `baseCount` standard resources (repeats allowed). The
 *    prompt is a `GainResources` (AndOptions of 6 SelectAmount).
 *  - kind 'final': the 30% milestone reward. The prompt is a single `OrOptions`:
 *      branch 0 = AndOptions(SelectCard wild-on-card, GainResources(baseCount));
 *      branch 1 = GainResources(baseCount + 1)  // the wild folded in as standard.
 *    `wildCardTargets` is the server's exact eligible-card set for the on-card
 *    option (so the client offers precisely those, never a card the server rejects).
 */
export type VenusBonusPromptMeta = {
  kind: 'standard' | 'final';
  /** Distinct standard resources granted by the base bonus. */
  baseCount: number;
  /**
   * THE SCALE STEP THAT EARNED IT (P89 · ledger EE): Venus before → after the raise — the hosted step's head reads
   * «Шкала Венеры 16 % → 18 %», and the bonus cell the reward is born on is the last cell reached. Absent on a save
   * older than the marker.
   */
  step?: {from: number, to: number};
  /** (final only) Card names eligible to receive the wild card-resource. */
  wildCardTargets?: ReadonlyArray<CardName>;
  /**
   * (final only) What the wild resource would do to each candidate's VICTORY
   * POINTS — the SAME authoritative reading `ActionPreviewStep.vpBox` carries
   * for every other target picker (`actionPreviews.targetVictoryPoints`), so
   * the shared played-target selector explains this prompt exactly as it
   * explains «Обстрел кометами» or Predators.
   *
   * READ-ONLY PREVIEW DATA. It changes nothing about what the server asks or
   * accepts: the prompt shape, the eligible set and the bonus size are
   * untouched, and a card whose points the resource never moves is simply
   * ABSENT here (never a fabricated zero).
   */
  wildCardVp?: Partial<Record<CardName, VictoryPointsDelta>>;
  /**
   * WHO RAISED THE SCALE (P89 · ledger EL — the bonus PRE-SELECT): the card whose step earned it (the copied card for
   * a copied action — Viron, R&D Funding), read off the event scope at the raise. It is the prompt's pre-select
   * ADDRESS source (`promptAddressOf`, role `venusBonus`): an answer a composer collected for THIS card's bonus lands
   * on this prompt and on no other. Absent when the raise has no card (a colony trade, a law, a standard project).
   */
  source?: ChoiceContextSource;
}

/**
 * Marks a "how to spend N heat" AndOptions (Stormcraft Incorporated: stock heat
 * and/or floaters-as-heat). Routes the prompt to the premium SpendHeatContent
 * modal instead of the legacy AndOptions widget. `amount` is the heat to cover.
 */
export type SpendHeatPromptMeta = {
  amount: number;
  /**
   * The card whose floaters pay 2 heat each (Stormcraft Incorporated) — what an answer's floaters leave. The landing
   * scene's check counts them as the play's own move off THIS card (a heat price split over the card is no «heat −N»).
   */
  floaterCard?: CardName;
}

/**
 * Marks the DISCARD half of a colony bonus that pays "draw 1, then discard 1"
 * (Pluto). Structural, never detected from the title: the console reveal modal
 * reads it to host the discard as the closing step of the SAME payout the card
 * arrived in — the player must not be told to discard by a detached prompt that
 * looks unrelated to the trade they just made.
 *
 * By the rules EACH colony resolves separately and in full before the next one
 * is revealed, so a recipient with several cubes answers several of these — one
 * per cube. `index` (1-based) and `total` are the recipient's position in that
 * sequence: they let the modal lay out one zone per colony and show which is
 * resolving («Бонус колонии 2 из 3») without re-deriving anything client-side.
 */
export type ColonyBonusDiscardMeta = {
  colonyName: ColonyName;
  index: number;
  total: number;
}

/**
 * Marks the COLLECT prompt of a colony bonus paid to someone who did NOT make
 * the trade — «другой игрок торговал здесь, заберите свою карту».
 *
 * WHY A PROMPT AT ALL. A plain card draw (Miranda's owner bonus) used to land
 * silently in the recipient's hand while a full-bleed reveal appeared over
 * whatever screen they were on: a card they never asked for, arriving from
 * nowhere, over someone else's turn. The bonus is now DELIVERED — the card is
 * drawn only when its owner answers this prompt, so nothing enters a hand the
 * player has not looked at, and the answer takes them to the colony that paid.
 *
 * Structural and translation-proof (cross-cutting invariant 1). Like the
 * discard half, EACH cube resolves separately, so `index`/`total` are the
 * recipient's position in their own sequence on this tile.
 */
export type ColonyBonusCollectMeta = {
  colonyName: ColonyName;
  /** How many cards the collection draws (Miranda: 1). */
  cards: number;
  index: number;
  total: number;
  /** Whose trade paid it — the stage names the trigger. */
  trader?: Color;
}

/**
 * EXPLICIT, translation-proof marker that a `SelectCard` prompt is a DISCARD
 * FROM HAND — the ONE signal the console's unified discard flow keys off.
 *
 * Every place the rules make a player throw cards away (the generic
 * `DiscardCards` deferred action, Mars University's science-tag exchange, a
 * colony bonus / effect, a global event, a CEO action, …) attaches this at the
 * prompt's construction — CO-LOCATED with the rule that demands it — and the
 * client routes ALL of them to the same surface, the same copy and the same
 * "card physically leaves the hand" animation. Without the marker a discard is
 * indistinguishable from "reveal a card" / "keep a card" / "place a card",
 * which is why the console used to grow a separate flow per case.
 *
 * NEVER detected from the title or the button label: `Message.message` is
 * rewritten in place by i18n, so an English-text match stops matching after the
 * first render.
 */
export type DiscardPromptMeta = {
  /** Prompt bounds, mirrored so the flow can phrase "1 card" / "up to N". */
  min: number;
  max: number;
  /** Who demands the discard — drives the source-card preview + kicker. */
  source?: ChoiceContextSource;
  /**
   * What the discard BUYS, when it is an exchange rather than a pure loss
   * (Mars University: 1 card back; Ceres Tech Market: 2 M€ per card). `perCard`
   * marks a payout that scales with the number of cards thrown. Rendered as the
   * "→" side of the flow header and as the closing beat of the animation.
   */
  exchange?: {
    icon: string,
    amount: number,
    perCard?: boolean,
    /**
     * A payout that scales with the TAGS on the thrown cards (the Reds'
     * recycle: 2 M€ per plant / microbe / animal tag) — `amount` per matching
     * tag; the live header counts the picked cards' tags.
     */
    perTag?: ReadonlyArray<Tag>,
    /**
     * A SECOND payout IN CARDS, per card thrown (Open IP Trade's action —
     * Turmoil Redux: «for each card discarded, gain 3 M€ AND draw a card»):
     * how many cards come back for each one that goes. The live header prints
     * it beside the `icon` payout («−3 → +9 M€ · +3 cards»).
     */
    draw?: number,
  };
  /**
   * Pluto's "draw 1, then discard 1" sequencing. Present ONLY on a colony-bonus
   * discard; `index`/`total` are the recipient's position in the per-cube
   * sequence, so the payout surface can lay out one zone per colony.
   */
  colonyBonus?: ColonyBonusDiscardMeta;
  /**
   * A COLONY'S PRINTED BONUS PAID BY ANOTHER SOURCE — an enacted resolution's
   * «gain all your colony bonuses k times» (Turmoil Redux, Colonial Affairs)
   * paying Pluto's «draw 1, then discard 1» k times: WHICH tile's bonus this
   * discard closes and its position among that tile's repeats («2 из 3»).
   * The demanding `source` stays the resolution; `colonyBonus` is deliberately
   * NOT set — that marker routes the COLONY resolution's own flow (the trade
   * workspace), and this discard is a step of the sitting.
   */
  colonyRepeat?: ColonyBonusDiscardMeta;
}

/**
 * EXPLICIT, translation-proof marker that a `SelectCard`'s candidates are a
 * TEMPORARY REVEAL — cards that were just turned over off the deck (or the
 * discard pile) FOR this decision, and that do not belong to anyone yet.
 *
 * WHY THE CLIENT CANNOT DERIVE IT. On the wire "look at the top 7 cards of the
 * deck and take 2" is byte-identical to "pick a card in someone's tableau": a
 * `SelectCard` with N candidates, a min and a max. The console's only
 * discriminators were `buyMode`, `discardPrompt`, `buttonLabel === 'Keep'` and
 * "are all candidates already in my hand?" — so a keep-some landed in the
 * generic card-target browser, with no deck to come out of, no source card
 * named, and nothing to say the unpicked cards are about to be discarded.
 *
 * NEVER detected from the title or the button label: `Message.message` is
 * rewritten in place by i18n, so an English-text match stops matching after the
 * first render (cross-cutting invariant 1).
 *
 * Set by `ChooseCards` — the ONE deferred action that builds this prompt for
 * every producer in the game (behavior `drawCard: {count, keep|pay}`, the
 * bespoke `drawCardKeepSome` calls, the Leavitt colony, the Delta science
 * stage, the discard-pile diggers) — and serialized on `SelectCard.toModel`
 * rather than centrally, so it survives nesting exactly like `discardPrompt`.
 */
export type DeckPickPromptMeta = {
  /** How many cards were turned over for this decision (the candidate count,
   *  mirrored so the flow can phrase «2 из 7» before it has laid the row out). */
  revealed: number;
  /** Prompt bounds, mirrored so the flow can phrase «ровно 2» vs «до 2». */
  min: number;
  max: number;
  /** WHERE the cards physically came from — the flight's real origin, and the
   *  only thing that decides whether they fly off the deck stack or the
   *  discard pile. `discard` = a pile-digging effect (Junk Ventures, Return to
   *  Abandoned Technology). `prelude` = the PRELUDE deck (P91 WG Project — a
   *  prelude pick in the action phase, `PreludesExpansion.selectPreludeToPlay`):
   *  a deck with no HUD stack, so the flow stands its own deck object up. */
  origin: 'deck' | 'discard' | 'prelude';
  /**
   * 'keep' — the picks are free and the rest is discarded (the look-at-N
   * family); 'buy' — each pick costs `player.cardCost` and a payment prompt
   * follows; 'play' — the pick is PLAYED at once (a prelude: it never enters
   * the hand) and the rest goes to the prelude discard pile. `buyMode` already
   * says the same thing for the client's cost UI; this repeats it so a
   * consumer of THIS marker never has to read two fields to know which
   * grammar it is in.
   */
  mode: 'keep' | 'buy' | 'play';
  /** Who turned the cards over — drives the source-card anchor + the crumb.
   *  Absent when the engine itself dealt them (the research phase). */
  source?: ChoiceContextSource;
  /**
   * THE REST OF THE SAME REVEAL, already decided by the RULE (P88 Venus Orbital
   * Survey: «take any Venus cards into your hand for free, buy or discard any
   * other card»). They are NOT candidates — the prompt's `cards` stay exactly
   * the cards offered (an upstream spec indexes `cards[0]`) — and they are NOT
   * in the hand yet: they join it with the answer, in the same intake as the
   * bought ones («one action — one intake»). The verdict is the server's (the
   * check that matched), never a client tag count.
   */
  companions?: DeckPickCompanions;
  /**
   * The WHOLE reveal in the order the deck turned it over (companions and
   * candidates interleaved) — present only beside `companions`, so the scene
   * lays the cards out as the deck dealt them, never «the free ones first».
   */
  order?: ReadonlyArray<CardName>;
  /**
   * PICK-THEN-PAY IS ONE DECISION (P88 · PL-1411): the payment a PURCHASE will ask, when the server WILL ask one
   * (Helion's heat, a titanium-as-M€ corporation — `SelectPaymentDeferred.previewPaymentModel`, the same options the
   * live deferred is built with), priced for ONE card (`amount` = `cardCost`; a purchase of N costs N × it). Absent
   * when buying is paid in M€ automatically. The console stands the payment as the purchase's own second stage and
   * answers both prompts in ONE batch — the bought cards never leave a stage that still owes their price.
   */
  payment?: SelectPaymentModel;
  /**
   * THE PRICE OF PLAYING THE PICK — a prelude pick DECIDED AFTER THE REVEAL (P45 Board of Directors: «draw 1 prelude:
   * either discard it, or pay 12 M€ and remove 1 director here to play it»). Present only in `play` mode with `min 0`:
   * the pick is a VERDICT between two outcomes — play it for this price, or let it go to the prelude discard pile —
   * never «choose 1 of N». `max` is already narrowed by `affordable` on the server (`max 0` = only the discard is
   * open); the console reads the price for the outcome rows, the reason and the price's flight, never re-derives it.
   * `payment` beside it is that same price's payment prompt when the server WILL ask one (Helion's heat).
   */
  price?: DeckPickPlayPrice;
}

/** See {@link DeckPickPromptMeta.price} — and the action preview's `revealVerdict.play` (the same shape, one builder). */
export type DeckPickPlayPrice = {
  /** The M€ the play costs (a payment the player makes after the reveal — never at the action's press). */
  megacredits: number;
  /** A card resource spent from the SOURCE card with the play (P45: 1 director), with what the card holds now. */
  resourcesHere?: {card: CardName, resource: CardResource, count: number, have: number};
  /** Can the player pay the M€ now? (`max 0` when not.) */
  affordable: boolean;
  /** The M€ still missing when not affordable — the reason's magnitude. */
  deficit?: number;
};

/** See {@link DeckPickPromptMeta.companions}. */
export type DeckPickCompanions = {
  cards: ReadonlyArray<CardModel>;
  /** The printed condition they met (a tag check), named for the verdict line. */
  check: {tag: Tag, label: string};
  /** Where they go — today always the hand, free of charge. */
  destination: 'hand';
}

/**
 * EXPLICIT, translation-proof marker that a `SelectCard` is a DRAFT PICK —
 * «keep some of this packet and pass the rest on». Attached in ONE place
 * (`Draft.askPlayerToDraft`, the funnel every draft variant goes through) and
 * serialized on `SelectCard.toModel` (nesting-safe, like `deckPickPrompt`).
 *
 * The client's draft flow is built ENTIRELY on this marker plus the phase:
 * routing (a live pick vs the optional re-pick wait rides `optional`),
 * the pass direction the packet physically leaves toward, WHO the neighbors
 * are (the server's own participant circle — the client cannot re-derive it:
 * MarsBot is a seat in the generation draft and excluded from the initial
 * one), and how many picks this player's draft will total (the flow rail's
 * substep count — stable across keep-2 rounds and the auto-pushed last card).
 */
export type DraftPromptMeta = {
  /** Which draft this pick belongs to (initial iterations / preludes / CEOs
   *  ride the same funnel; the between-generation flow keys on 'standard'). */
  draftType: 'standard' | 'initial' | 'prelude' | 'ceos';
  /** The rule-derived pass direction: 'after' = the next seat, 'before' = the
   *  previous one (`Draft.passDirection` — generation parity / iteration). */
  direction: 'before' | 'after';
  /** The neighbor the rest of this packet goes TO. */
  givingTo: Color;
  /** The neighbor the next packet comes FROM. */
  takingFrom: Color;
  /** Cards this player will have drafted when this draft ends — picks so far
   *  + the packet in front of them (invariant across every round, including
   *  the final auto-pushed card). The flow rail's substep total. */
  total: number;
}

/**
 * EXPLICIT marker for the FINAL GREENERY prompt — the endgame beat where a
 * player turns leftover plants into greeneries, one at a time, until they stop.
 *
 * It looks like an ordinary two-branch choice and is anything but: the second
 * branch does NOT decline an effect, it ENDS THAT PLAYER'S GAME
 * (`playerIsDoneWithGame`). Rendering it as a calm "do nothing" row — which is
 * what a generic option list does — invites an irreversible misclick at the
 * most expensive moment of the match. The console routes it to its own finale
 * screen instead, where that branch is destructive, explained and two-step.
 *
 * Carries ONLY what the client cannot derive: the board's remaining legal
 * spaces. Plants and `plantsNeededForGreenery` already ride the public player
 * model, so they are read there (never duplicated into metadata).
 */
export type FinalGreeneryPromptMeta = {
  /** Legal spaces left for a greenery — a board rule the client cannot know. */
  spaces: number;
  /**
   * THE GREENERY IS REPLACED BY A LAW (Turmoil Redux RX35 Diverted Research,
   * standing through the final placement — decision Р2): the plants buy
   * `data` data on one of the seat's cards instead of a tile, so the
   * placing branch is a plain OPTION (no cell), followed by the shared
   * «where» pick. The session reads «8 [plants] → 1 [data]» off this, never a
   * cell count.
   */
  diverted?: {resolution: string, data: number};
  /**
   * THE GREENERY'S RATINGS ARE VETOED (Turmoil Redux RX42 UNMI Veto): the seat is first by rating, so the tile is
   * seated and the oxygen rises, but neither the oxygen's rating nor the Redux tile's rating is gained. The session
   * strikes both yields and names the law; the plants and the cell are as they were.
   */
  ratingVetoed?: {resolution: string};
}

/**
 * EXPLICIT marker that a `SelectParty` is the Turmoil Redux VOTE — the player
 * places one delegate on the resolution of the chosen party. `source` names
 * where the delegate comes from (the free lobby delegate or a paid one from
 * the reserve) and `cost` the M€ the reserve delegate costs (0 for the lobby).
 * The per-slot projections ride `ParliamentModel.viewer.vote`, keyed by party.
 * Serialized on `SelectParty.toModel` (nesting-safe — the vote is one branch
 * of the action menu), never detected from the title.
 */
export type VotePromptMeta = {
  /**
   * `chairman-seat`: not a vote — the new chairman picks which OWN resolution gives up a delegate for the seat (cost 0).
   * `grant`: not the action either — a GAME EFFECT hands the player delegates
   * to add to ONE resolution (the Turmoil Redux Venus tile: «Add 2 delegates
   * to a resolution»). They come from the reserve, cost nothing, and the
   * prompt is mandatory: the effect already happened, only the address is
   * asked. `count` is how many this prompt places; `printed` what the source
   * printed when the reserve could not cover it (the shortfall is named, never
   * silent). The GIVER rides `choiceContext.source` (a colony, a card).
   */
  source: 'lobby' | 'reserve' | 'chairman-seat' | 'grant';
  cost: number;
  count?: number;
  printed?: number;
  /**
   * A grant that ALSO pays the chosen resolution's PARTY: «then add up to N
   * neutral delegates to the Popular Support Area of that resolution's party»
   * (Turmoil Redux TR03 Political Donation). One entry per party of the voting
   * area — the SERVER's projection (`Parliament.popularSupportRoom`, the same
   * arithmetic the payout runs): what the area holds, how many would land, and
   * WHAT cut the number short of the printed one. The answer depends on the
   * target, so it rides the prompt per target; the client prints it and never
   * derives «3 − current» itself. Absent = the grant pays no support.
   */
  support?: ReadonlyArray<VoteSupportProjection>;
  /**
   * A grant that is ONE DECISION OF A SERIES (P70 Colonial Envoys: «1 delegate per colony — you may add them to
   * different resolutions»): the political facade asks each delegate as its own grant of 1, and this marker says
   * which one — `index` of `of` (1-based). The console's Parliament reads it (never the title) to STAND through the
   * series: the next grant of the same giver continues the visit instead of entering it anew, and the crumb counts
   * «k / N». Absent on a lone grant (a single delegate, or N on one resolution) — an old save without the field
   * reads as one.
   */
  series?: GrantSeries;
  /**
   * `chairman-seat` only: WHAT EACH CANDIDATE COSTS — one row per resolution the player's delegates stand on, the server's
   * own projection of taking their latest one off it (the delegate pick's row: the votes left, the leader, the winner of
   * the sitting, the party effects lost — a field only when the answer changes it). The cube goes to the CHAIR, whatever
   * `returnsTo` says of a removal. Absent on a prompt an older server wrote.
   */
  targets?: ReadonlyArray<DelegateTargetProjection>;
}

/**
 * A decision's place in a SERIES — `index` (1-based) of `of`. One form for every series: `VotePromptMeta.series` (P70's
 * grants) and `ChoiceContext.series` (a card's question per tag — PC04).
 */
export type GrantSeries = {index: number, of: number};

/** One party's row of `VotePromptMeta.support`. */
export type VoteSupportProjection = {party: PartyName} & SupportRoom;

/**
 * EXPLICIT marker that a `SelectParty` picks a POPULAR SUPPORT AREA, not a
 * resolution (Turmoil Redux TR12 Party Sanctions: «discard all neutral
 * delegates from ONE Popular Support Area of your choice»). The console's
 * Parliament reads it (never the title) to open its SUPPORT-AREA mode — the
 * cursor walks the party plaques, not the three voting slots.
 *
 * `areas` holds ONE row per party of the parliament, in the table's order —
 * the candidates AND the refused ones — so the client prints «N → 0» and each
 * refusal's reason without computing anything: `current` is what stands in the
 * area now, `resulting` what the answer leaves, `available` whether the party
 * is on offer (the prompt's `parties` are exactly the available rows), and
 * `reason` the ONE named cause of a refusal. The giver rides
 * `choiceContext.source` (the card — and the staged tail's address).
 * Serialized on `SelectParty.toModel` (nesting-safe), never centrally.
 */
export type SupportPromptMeta = {
  /** What the pick does to the chosen area — `discard`: every neutral delegate in it returns to the common supply. */
  source: 'discard';
  areas: ReadonlyArray<SupportAreaProjection>;
};

/** One party's row of `SupportPromptMeta.areas` — the SERVER's projection of the answer. */
export type SupportAreaProjection = {
  party: PartyName;
  current: number;
  resulting: number;
  available: boolean;
  /** The ONE reason a refused area is refused (an English i18n key). Absent on a candidate. */
  reason?: string;
};

/**
 * EXPLICIT marker that a `SelectParty` picks ONE DELEGATE off the table (Turmoil Redux TR72 Banned
 * Delegate:redux — «remove any delegate from a resolution or Popular Support area»). The console's
 * Parliament reads it (never the title) to open its DELEGATE mode — the cursor walks the FIGURES on
 * the three resolutions' ledgers and the support areas' stocks, not the slots or the plaques.
 *
 * `targets` holds ONE row per pickable figure — «one delegate of `owner` in `place` of `party`»: per
 * resolution of the voting area one row per owner standing on it (the seats, MarsBot, the neutral
 * player), per party one row for a non-empty support area (neutral). Each row carries the SERVER's
 * projection of the answer (`Parliament.withoutDelegate` — the rules run on a throwaway table), so the
 * client prints «3 → 2», the new leader, the new winner of the sitting and a lost party effect without
 * computing anything. A field of the forecast is present only when the answer CHANGES it. The prompt's
 * `parties` are the parties of the rows. The giver rides `choiceContext.source` (the card — and the
 * staged tail's address). Serialized on `SelectPartyDelegate.toModel` (nesting-safe), never centrally.
 */
export type DelegatePromptMeta = {
  /**
   * What the pick does — `remove`: the cube leaves the table (TR72); `exchange`: a NEUTRAL cube on a resolution leaves
   * for the common supply and one of the player's own from the reserve takes its place (TR74 Recruitment — the targets
   * are the neutral figures on the voting area's resolutions only, each row carrying `arrives`).
   */
  source: 'remove' | 'exchange';
  targets: ReadonlyArray<DelegateTargetProjection>;
};

/**
 * EXPLICIT marker that a `SelectParty` puts the player's own CUBE on a party's BANNER (Turmoil Redux
 * Septem Tribus:redux — «place 1 of your cubes on the banner of any party»). A cube on a banner IS a grant of
 * that party's EFFECT (`Parliament.grantPartyEffect`, source = the card) — never its requirement (FAQ p.19).
 * The console's Parliament reads the marker (never the title) to open its BANNER mode: the cursor walks the six
 * party plaques, nothing moves.
 *
 * `parties` holds ONE row per party of the parliament, in the table's order — the SERVER's projection:
 * `hasCube` (the player's cube already stands there — refused with its `reason`: one cube per banner),
 * `hasEffect` (the player holds the party's effect by another road right now — the cube is still placed: it
 * outlives that road), `available`. The prompt's `parties` are exactly the available rows. The giver rides
 * `choiceContext.source`. Serialized on `SelectParty.toModel` (nesting-safe), never centrally.
 */
export type BannerPromptMeta = {
  /** Why the cube is placed — `first-action`: the corporation's mandatory first action. */
  source: 'first-action';
  parties: ReadonlyArray<BannerPartyProjection>;
};

/** One party's row of `BannerPromptMeta.parties`. */
export type BannerPartyProjection = {
  party: PartyName;
  available: boolean;
  hasCube: boolean;
  /** The player holds the party's effect by another road right now (it rules, delegates, an alliance). */
  hasEffect: boolean;
  /** The ONE reason a refused banner is refused (an English i18n key). Absent on a candidate. */
  reason?: string;
};

/** Who wins the sitting on a table — the resolution's party and its winner (the neutral player when no seat stands on it). */
export type DelegateWinnerProjection = {party: PartyName, owner: DelegateOwner};

/** One row of `DelegatePromptMeta.targets` — one pickable figure and what taking it does. */
export type DelegateTargetProjection = DelegateAddress & {
  party: PartyName;
  /** The owner's cubes in this place NOW (a resolution: their votes on it; a support area: its stock). */
  count: number;
  /** Where the cube goes: a seat's back to its RESERVE, a neutral one to the common SUPPLY. */
  returnsTo: 'reserve' | 'supply';
  /** The place's whole count — every vote on the resolution / the area's stock — now → after the answer. */
  total: {current: number, resulting: number};
  /** The resolution's LEADER, when the answer changes it (`resulting` absent: nobody leads it any more). */
  leader?: {current?: DelegateOwner, resulting?: DelegateOwner};
  /** The WINNER of the coming sitting, when the answer changes it (the resolution, or its winner). */
  winner?: {current?: DelegateWinnerProjection, resulting?: DelegateWinnerProjection};
  /** The party effects the cube's OWNER loses by the answer (their own delegates' road, an alliance standing on it). */
  effectsLost?: ReadonlyArray<PartyName>;
  /**
   * AN EXCHANGE'S SECOND HALF (`source: 'exchange'`, TR74): the player's own figure that takes the place — whose it is
   * and the player's delegates on the resolution now → after. `total` then stays (one leaves, one arrives); `leader` /
   * `winner` read the table after BOTH moves.
   */
  arrives?: {owner: Color, count: {current: number, resulting: number}};
  /** The party effects the ARRIVING figure's owner gains by the answer (an exchange only — a second delegate). */
  effectsGained?: ReadonlyArray<PartyName>;
};

/**
 * EXPLICIT marker that a `SelectPayment` is the BILL of a Turmoil Redux vote
 * from the reserve (the delegate moves only once it is settled). The console
 * hosts the payment INSIDE the vote step it belongs to — and rebuilds that
 * step around it after a reload / a restore — by this marker, never by the
 * prompt's title. Serialized on `SelectPayment.toModel` (nesting-safe).
 */
export type VotePaymentMeta = {
  /** The party whose resolution the delegate is bound for. */
  party: PartyName;
  cost: number;
}

/**
 * EXPLICIT marker that a prompt IS (or belongs to) a Turmoil Redux PARTY
 * ACTION — the Industrialists' production shift, the Scientists' resource
 * gift, the Reds' recycle. `stage` tells the console which beat of the
 * action this prompt is: `choose` — the single pre-commit choice hosted in the
 * Parliament workspace (nothing has changed yet); `confirm` — the option whose
 * submit COMMITS an action with a random result (the Reds draw); `discard` —
 * the mandatory follow-up after that commit. Serialized on the input's own
 * `toModel` (nesting-safe), never centrally.
 */
export type PartyActionPromptMeta = {
  party: PartyName;
  actionId: PartyActionId;
  stage: 'choose' | 'confirm' | 'discard';
  usesLeft: number;
  usesPerGeneration: number;
}

/**
 * EXPLICIT marker that a prompt IS the ACTION OF THE ENACTED RESOLUTION
 * (Turmoil Redux — Open IP Trade's «discard any number of cards; 3 M€ and a
 * card for each»): the party action's twin (`PartyActionPromptMeta`), a member
 * of the SAME family — the action menu nests it beside the party actions, the
 * console lists it as a source of «Действия карт» beside them, and the
 * Parliament's government is its second door. `stage` is the beat: `choose` —
 * the ONE pre-commit pick hosted in the action workspace (nothing has changed
 * yet; the answer is the commit); `pay` — the BILL of a paid action (Trade
 * Industries), the `SelectPayment` the commit deferred: the player said yes,
 * nothing is granted until it is settled, and the action workspace hosts it
 * as the flow's next stage. Serialized on the input's own `toModel`
 * (nesting-safe), never centrally. The console finds the prompt BY THIS
 * MARKER, never by its title.
 */
export type ResolutionActionPromptMeta = {
  /** The enacted resolution whose action this is (its catalog id). */
  resolution: string;
  party: PartyName;
  /**
   * `choose` — the menu's own prompt; `pay` — the bill a PAID action defers
   * (Trade Industries); `play` — the card the action plays (Live Experiments
   * RX36: the `projectCard` pick after the bill).
   */
  stage: 'choose' | 'pay' | 'play';
  usesLeft: number;
  usesPerGeneration: number;
}

/**
 * EXPLICIT marker that a `SelectOption` is THE CONFIRMATION of a sitting of
 * the Mars Parliament (Turmoil Redux, the soft gates): «Закрыть заседание» —
 * ONE prompt of the seat after the sitting's last step, the seat's own close
 * of the walk it watched. It is NOT a barrier: the next generation already
 * runs, and the server admits this seat to it on its answer (the final
 * sitting alone waits for every seat). The console routes the prompt to the
 * sitting flow by THIS marker, never by its title.
 */
export type ParliamentPhasePromptMeta = {
  stage: ParliamentPhaseStage;
  generation: number;
  final: boolean;
  /** The sitting's monotonic number (`SerializedPhaseSummary.seq`) — the walk the confirmation closes is `lastPhase` of this seq. */
  seq: number;
  /**
   * THE EARLY CLOSE: offered WHILE the sitting still runs, to a seat nothing is asked of right now (the chain waits
   * on another seat's question). Answering it lets the seat leave — it is admitted the moment the sitting ends; a
   * question the law asks it later supersedes it as an ordinary prompt. Absent on the sitting-end confirmation.
   */
  early?: boolean;
}

/** The marker as the SERVER input carries it — the same shape on the wire. */
export type ParliamentPhaseMarker = ParliamentPhasePromptMeta;

/**
 * THE CHAIRMAN-QUEST GATE (Turmoil Redux) — «задание председателя выполнено».
 *
 * The quest's count was reached inside the player's own action, and the server
 * has applied NOTHING yet: the Agenda marker still stands on its old step, the
 * TR / card the step pays is unpaid, the chairman's seat is untouched. This
 * `SelectOption` is the barrier — the answer is what seats the player and
 * moves the marker, in that order. The console routes it to the
 * «ПРЕДСЕДАТЕЛЬСТВО» flow by THIS marker, never by the title (the title is for
 * the journal and a plain renderer).
 *
 * Everything the flow reads about the quest itself — which condition closed,
 * who closed it, who held the seat — is on the live parliament model, which at
 * the gate still reads the state BEFORE the answer. The marker carries only
 * the identity of the moment.
 */
export type ChairmanQuestPromptMeta = {
  /** The generation whose quest was completed. */
  generation: number;
}

/**
 * THE QUESTION A WALK OF THE CAREER ASKS (Turmoil Redux — TR78 Arwind Inc.:
 * «whenever you advance your Agenda marker 1 step, add 1 fighter to ANY
 * card»). A card of the player's table answered ONE walk of the Agenda track
 * (`ICard.onAgendaWalked` — the steps of one walk are ONE answer: N steps →
 * N units, laid out in ONE question) with a question, and this marker says
 * which walk asked it — so the console decides the HOST by structure, never by
 * the title (invariant 1): a walk of a card played from the hand asks in the
 * hand (`reason: 'card'` — normally pre-selected in the composer), every other
 * walk asks INSIDE the Parliament (`phase` the sitting, `quest` the chairman's
 * quest, `resolution` a law's seat step). Carried by the family's pick
 * (`SelectCard`) and by its distribution (`AndOptions`) alike; serialized on
 * the input's own `toModel` (nesting-safe).
 */
export type AgendaWalkPromptMeta = {
  /** The card whose effect asks (the reactor — Arwind Inc.). */
  source: CardName;
  /** Why the marker walked — `AgendaWalkCause`'s reason. */
  reason: 'quest' | 'phase' | 'card' | 'resolution';
  /** The walk: the step the marker left and the step it reached (`to − from` steps were taken). */
  from: number;
  to: number;
  /** The card that walked (`reason: 'card'`) / the law that walked it (`reason: 'resolution'`). */
  card?: CardName;
  resolution?: string;
}

export type BaseInputModel = {
  title: string | Message;
  warning?: string | Message;
  buttonLabel: string;
  /**
   * THE PROMPT'S IDENTITY STAMP — a server-side serial assigned every time a
   * prompt is set (`Player.setWaitingFor`), serialized on the TOP-LEVEL
   * waitingFor model only. The client echoes it with every submit
   * (`/player/input`, `/player/input-batch`) and the server refuses a
   * mismatch with `STALE_PROMPT` — so an answer prepared against a prompt the
   * server has since REPLACED (a game reloaded after cache eviction rebuilds
   * its action menu, an undo, a bot's paced turn) can never be applied to a
   * different prompt than the one the player saw. Without it the failure mode
   * was a confusing `InputError` at best («Unknown card name Atmoscoop») and a
   * silently wrong OR-branch execution at worst.
   */
  promptId?: number;
  // When true the input is optional: the client should keep polling rather than
  // block on it (draft re-pick). See PlayerInput.optional.
  optional?: boolean;
  startGamePrompt?: StartGamePromptMeta;
  /** Explicit "this action menu is a card-granted BONUS action" marker (see
   *  BonusActionPromptMeta). Serialized centrally in ServerModel.getWaitingFor
   *  — a bonus action menu is always the TOP-LEVEL prompt. */
  bonusActionPrompt?: BonusActionPromptMeta;
  awardFundingPrompt?: AwardFundingPromptMeta;
  choiceContext?: ChoiceContext;
  /**
   * THE CARD WHOSE ACTION IS BEING COPIED — present iff this prompt was raised
   * inside a copied action (see `BasePlayerInput.copiedActionSource`). Server-
   * stamped from the event scope, so it covers every card that can be copied,
   * including ones not written yet.
   *
   * The console's stage-bound gate reads it: a Hydronetwork traversal resolves
   * the whole path in ONE request, so a stage-7 reuse puts its prompts on the
   * wire while the marker is still cells back, and «whose step is this?» cannot
   * be answered from the prompt's own text or type.
   */
  copiedActionSource?: CardName;
  /**
   * ANOTHER SEAT'S MOVE RAISED THIS QUESTION — the effect of a card of this seat woken by an opponent's (or MarsBot's)
   * play: their ocean asks Neptunian Power Consultants. Server-stamped by the queue that asked it, off the priority the
   * effect was deferred at (`Priority.OPPONENT_TRIGGER`), so it covers every such card, the ones not written yet too.
   *
   * The same card asks the very same question on the seat's own move; a reader that judges «was this known before the
   * press?» (the post-commit witness) cannot tell the two by the question.
   */
  raisedByAnotherSeat?: true;
  placementContext?: PlacementContext;
  venusBonusPrompt?: VenusBonusPromptMeta;
  spendHeatPrompt?: SpendHeatPromptMeta;
  discardPrompt?: DiscardPromptMeta;
  deckPickPrompt?: DeckPickPromptMeta;
  /** Explicit "this SelectCard is a DRAFT PICK" marker (see DraftPromptMeta) —
   *  direction, neighbors and pick total for the console draft workspace.
   *  Serialized on `SelectCard.toModel` (nesting-safe), not centrally. */
  draftPrompt?: DraftPromptMeta;
  finalGreeneryPrompt?: FinalGreeneryPromptMeta;
  /** Explicit "collect the colony bonus another player's trade paid you"
   *  marker (see ColonyBonusCollectMeta). Serialized on `SelectOption.toModel`
   *  (nesting-safe), not centrally. */
  colonyBonusPrompt?: ColonyBonusCollectMeta;
  /** Explicit "a MarsBot effect is forcing this choice on you" context — who
   *  attacks, which of the bot's cards, what leaves and what each candidate
   *  costs (see {@link BotAttackPromptMeta}). Serialized on the input's own
   *  `toModel` (nesting-safe), not centrally. */
  botAttackPrompt?: BotAttackPromptMeta;
  /** Explicit "a card is offering you a BONUS move on the Delta Project track"
   *  marker (see {@link DeltaBonusPromptMeta}) — source card, destination and
   *  the server's own verdict on cost. Serialized centrally in
   *  ServerModel.getWaitingFor: a bonus offer is always the TOP-LEVEL prompt. */
  deltaBonusPrompt?: DeltaBonusPromptMeta;
  /** Explicit "take the cards an EXTERNAL effect drew for you" marker (see
   *  {@link ExternalDrawTakeMeta}) — cause, initiator, trigger and the intake
   *  identity. Serialized on `SelectCard.toModel` (nesting-safe), not
   *  centrally. */
  externalDrawPrompt?: ExternalDrawTakeMeta;
  /** Explicit "this SelectParty is the Turmoil Redux VOTE" marker (see
   *  {@link VotePromptMeta}). Serialized on `SelectParty.toModel`. */
  votePrompt?: VotePromptMeta;
  /** Explicit "this SelectParty picks a Turmoil Redux POPULAR SUPPORT AREA"
   *  marker (see {@link SupportPromptMeta}). Serialized on `SelectParty.toModel`. */
  supportPrompt?: SupportPromptMeta;
  /** Explicit "this SelectParty picks ONE Turmoil Redux DELEGATE off the
   *  table" marker (see {@link DelegatePromptMeta}). Serialized on `SelectPartyDelegate.toModel`. */
  delegatePrompt?: DelegatePromptMeta;
  /** Explicit "this SelectParty puts the player's CUBE on a party's BANNER"
   *  marker (see {@link BannerPromptMeta}). Serialized on `SelectParty.toModel`. */
  bannerPrompt?: BannerPromptMeta;
  /** Explicit "this SelectPayment settles a Turmoil Redux VOTE from the
   *  reserve" marker (see {@link VotePaymentMeta}). Serialized on `SelectPayment.toModel`. */
  votePayment?: VotePaymentMeta;
  /** Explicit "this prompt is a Turmoil Redux PARTY ACTION" marker (see
   *  {@link PartyActionPromptMeta}). Serialized on the input's own `toModel`. */
  partyActionPrompt?: PartyActionPromptMeta;
  /** Explicit "this prompt is the ENACTED RESOLUTION'S ACTION" marker (see
   *  {@link ResolutionActionPromptMeta}). Serialized on the input's own `toModel`. */
  resolutionActionPrompt?: ResolutionActionPromptMeta;
  /** Explicit "this SelectOption is a GATE of the political phase" marker (see
   *  {@link ParliamentPhasePromptMeta}). Serialized centrally in
   *  ServerModel.getWaitingFor: a gate is always the TOP-LEVEL prompt. */
  parliamentPhasePrompt?: ParliamentPhasePromptMeta;
  /** Explicit "this SelectOption is the CHAIRMAN-QUEST gate" marker (see
   *  {@link ChairmanQuestPromptMeta}). Serialized centrally in
   *  ServerModel.getWaitingFor: the gate is always the TOP-LEVEL prompt. */
  chairmanQuestPrompt?: ChairmanQuestPromptMeta;
  /** Explicit "this `and` DISTRIBUTES a card resource over the chosen cards"
   *  marker (see {@link CardResourceDistributionMeta}). Serialized on
   *  `AndOptions.toModel` (nesting-safe), not centrally. */
  cardResourceDistributionPrompt?: CardResourceDistributionMeta;
  /** Explicit "a WALK OF THE CAREER asks this" marker (see
   *  {@link AgendaWalkPromptMeta}). Serialized on the input's own `toModel`
   *  (nesting-safe) — on the pick and on the distribution. */
  agendaWalkPrompt?: AgendaWalkPromptMeta;
}

export type AndOptionsModel = BaseInputModel & {
  type: 'and';
  options: Array<PlayerInputModel>;
}

export type OrOptionsModel = BaseInputModel & {
  type: 'or';
  options: Array<PlayerInputModel>;
  // When set, initialIdx represents the option within `options` that should be
  // shows as the default selection.
  initialIdx?: number;
  // OPTIONAL informational-only entries the premium client renders as DISABLED
  // (greyed, non-selectable) cards alongside the real options, each with a
  // user-facing reason. Lets a card surface "this target exists but you can't
  // pick it right now (no plants / protected / …)" instead of silently
  // dropping it. Never submitted — purely for clarity. See `DisabledOptionModel`.
  disabledOptions?: ReadonlyArray<DisabledOptionModel>;
  /** «TAKE FROM A CARD ON THE TABLE — the bot standing BESIDE the players» ({@link TableTargetPromptMeta}). Serialized
   *  on the input's own `toModel` (nesting-safe). */
  tableTargetPrompt?: TableTargetPromptMeta;
  /** «WHICH TILE NEXT» — a card that places several tiles in an order of the player's choice ({@link PlacementOrderPromptMeta}).
   *  Serialized on the input's own `toModel` (nesting-safe). */
  placementOrderPrompt?: PlacementOrderPromptMeta;
  /** «THE WORLD GOVERNMENT RAISES ONE PARAMETER — WHO IS ASKING» ({@link WorldGovernmentPromptMeta}). Serialized on the
   *  input's own `toModel` (nesting-safe). The console routes the question by THIS, never by its title. */
  worldGovernmentPrompt?: WorldGovernmentPromptMeta;
}

/**
 * THE WORLD GOVERNMENT'S QUESTION — WHO ASKS IT (P67 World Government Advisor · ledger GK). One `OrOptions` (one option
 * per parameter the government may still raise, each `annotate`d with its `GlobalParameter`; Ares extreme solo adds the
 * hazard removal) is asked by three hosts, and the console serves them differently:
 *  · `solar-phase` — the generation's own World Government step (the end of the generation, the Redux first player's
 *    debt): the «Поддержка правительства» dialog;
 *  · `card` — a card's ACTION acting as the World Government for one action (World Government Advisor): a step of
 *    «ДЕЙСТВИЯ КАРТ», normally pre-collected by the action's composer (the answer rides the press's batch);
 *  · `colony` — a colony's bonus (Terra, `ColonyBenefit.WGT_RAISE_GLOBAL_PARAMETER` — module `community`, outside the
 *    premium scope).
 * The wire answer is unchanged: `{type: 'or', index, response}`.
 */
export type WorldGovernmentPromptMeta =
  | {source: 'solar-phase'}
  | {source: 'card', card: CardName}
  | {source: 'colony', colony: string};

/** Who makes a player the World Government for ONE action in the middle of the action phase (`IGame.temporarySolarPhase`). */
export type WorldGovernmentActAsker = Exclude<WorldGovernmentPromptMeta, {source: 'solar-phase'}>;

/**
 * THE ORDER OF A CARD'S PLACEMENTS IS THE PLAYER'S (P58 Project Eden — «Place 1 ocean tile, 1 city tile, and 1 greenery
 * tile»): before every placement but the last the server asks ONE `OrOptions` of the tiles still owed, each option
 * marked `{kind: 'placement', tileType}`. This marker says what the question IS — whose, which placement of how many,
 * what is placed already, what is still owed, what was skipped (an ocean at the maximum) — so the console hosts it as a
 * STEP of the play («… › ОЧЕРЁДНОСТЬ k / n») and never reads a title. The wire answer is the plain
 * `{type: 'or', index, response: {type: 'option'}}`.
 */
export type PlacementOrderPromptMeta = {
  /** The card whose tiles these are. */
  source: CardName;
  /** The tiles already placed, in the order they were placed. */
  done: ReadonlyArray<import('../TileType').TileType>;
  /** The tiles still owed — exactly the options, in the printed order. */
  remaining: ReadonlyArray<import('../TileType').TileType>;
  /** Printed tiles that will NOT be placed (an ocean with nine on the board — named, never silent). */
  skipped?: ReadonlyArray<import('../TileType').TileType>;
  /** 1-based: the placement being chosen now. */
  index: number;
  /** How many placements the play makes in all (the printed count minus the skipped ones). */
  of: number;
};

/**
 * THE TABLE'S TARGETS ARE ONE ZONE (the owner, 2026-10-28): a «remove N <card resource> from ANY card» against a table
 * with MarsBot is an `OrOptions` of up to three branches — the card pick over the players' cards, the bot (a player
 * target: it holds no card), the decline — and the console answers it on ONE screen, the bot a group beside the
 * players. This marker names which branch is which, so the client never reads the shape (nor a title). The wire answer
 * is unchanged: `{type: 'or', index: cardBranch, response: {type: 'card', …}}` / `{… index: botBranch, response:
 * {type: 'option'}}`. Set by `RemoveResourcesFromCard` (live and preview alike).
 */
export type TableTargetPromptMeta = {
  /** The `SelectCard` branch over the players' cards — absent when no card holds the resource. */
  cardBranch?: number;
  /** The bot's `SelectOption` (its metadata carries the `current → resulting` reading). */
  botBranch: number;
  /** The `skip`-marked decline of an optional removal. */
  skipBranch?: number;
  /** WHO the bot is — never HOW its engine pays (storage areas, the M€ supply standing in): at the table the bot is one more
   *  player losing the resource it is attacked for (the owner, 2026-10-30). */
  bot: {
    color: Color;
  };
};

/** An informational, non-selectable option shown in a premium OrOptions modal. */
export type DisabledOptionModel = {
  title: string | Message;
  // Same rich-render metadata as a real option (player chip + icon), so a
  // disabled target looks like a greyed twin of a selectable one.
  metadata?: OptionMetadata;
  // User-facing reason it can't be picked (an English i18n key/template).
  // REQUIRED on purpose: a disabled option with no reason forces the client to
  // paint a bare «Сейчас недоступно», which is the one thing this model exists
  // to prevent. Making it non-optional turns every silent producer into a
  // compile error instead of a runtime blank.
  reason: string | Message;
}

/**
 * CAMPAIGN «ТЕНДЕРЫ» — one held tender as the finale's selection shows it
 * (`SelectInitialCardsModel.tenders`): what it is, whether it was executed,
 * and — for a restructuring in progress — the corporations it dealt.
 */
export type TenderInSelectionModel = {
  instance: string;
  id: string;
  status: 'held' | 'executed' | 'cashed';
  /** The tender's window (the catalog's, repeated so no surface looks it up by id): `legacy` spoke before the finale. */
  window: 'legacy' | 'start';
  /**
   * HELD and NOT executable right now — the SERVER's reason (an English i18n key the certificate prints as it is:
   * the legacy window is over, the deck is short, the hand is already free…). Absent on a held tender = executable.
   * Availability is server-authoritative (invariant 2): the client never re-derives it.
   */
  blocked?: string;
  /** A restructuring's dealt candidates, while its resolution is still owed. */
  offer?: Array<CardName>;
  /**
   * «Целевой запрос», while HELD: how many project cards of each requestable tag the finale's deck still holds (the draw
   * pile and the discards) — the decision's facts, server-counted (invariant 2): a tag with none is shown DISABLED with
   * its reason, a tag short of three shows its number; the client never counts a deck.
   */
  tagCounts?: Partial<Record<Tag, number>>;
  /** A held «Замена»: how many cards its pool's deck can still give — the most the player may return (the server's). */
  deckLeft?: number;
};

export type SelectInitialCardsModel = BaseInputModel & {
  type: 'initialCards';
  options: Array<PlayerInputModel>;
  /**
   * CAMPAIGN «ТЕНДЕРЫ», the finale only: the player's tenders of the START
   * window, in acquisition order. Absent everywhere else (the ordinary wire
   * shape is untouched). Structural — the client never derives a tender from a
   * title.
   */
  tenders?: Array<TenderInSelectionModel>;
}

/**
 * OPTIONAL structured UI metadata attached to a SelectOption so the premium
 * client can render a rich choice card (icon + player chip + impact preview)
 * instead of a text-only row. Everything is optional and backward-compatible:
 * an option WITHOUT metadata still renders via the text fallback. The server
 * fills it for in-scope cards via the `option-metadata.ts` helpers; the client
 * (ModernOptionPicker) reads it and a dev playground flags options that are
 * still on the fallback path.
 */
export type OptionMetadata = {
  /** Semantic kind — drives accent/icon defaults + playground status. */
  kind?: 'resourceRemoval' | 'resourceGain' | 'steal' | 'globalParameter' | 'playerTarget' | 'skip' | 'confirm' | 'placement' | 'generic';
  /**
   * The TILE an option of kind `placement` places (P58 Project Eden's order step — «which tile next»): the option's
   * structural identity, so the client names and draws the tile off the marker, never off the translated title.
   */
  tileType?: import('../TileType').TileType;
  /** Icon key (a resource or global-parameter token), e.g. 'plants',
   *  'megacredits', 'steel', 'titanium', 'energy', 'heat', 'microbe',
   *  'animal', 'floater', 'temperature', 'venus', 'oxygen', 'oceans'. */
  icon?: string;
  /** Magnitude involved (plants removed, M€ stolen, parameter steps…). */
  amount?: number;
  /** Player-target context (remove / steal from a player) for the preview.
   *  `changes` is the SERVER-computed before→after (correct for a MarsBot too —
   *  its stock loss drains M€, not the named resource); the client renders it
   *  VERBATIM and only falls back to `current`/`resulting` when absent. */
  player?: {color: Color, current?: number, resulting?: number, changes?: ReadonlyArray<TargetImpactChange>};
  /** Global-parameter context for the preview. */
  global?: {current?: number, resulting?: number, unit?: string};
  /** SELF-resource spend context (e.g. paying a trade fee) — the viewer's own
   *  stock of `icon` before/after, for a "5 → 2" preview + "available" badge. */
  resource?: {current: number, resulting: number};
  /**
   * The CARD this option is powered by — a colony trade fee paid with a card's
   * own resource / action. It is the option's structural IDENTITY: a card whose
   * ACTION offers the same move (Titan Floating Launch-Pad's «spend 1 floater
   * to trade for free») enters this very option, and the console has to find it
   * without matching the translated label. Absent for every plain-resource
   * option, where the icon already identifies the path.
   */
  card?: CardName;
  /**
   * The POLITICAL PARTY this option is powered by (Turmoil Redux) — the
   * Unity party action's free trade path. The same structural identity a
   * card-powered path carries in `card`: the console walks a party action
   * into the trade and must find its path without reading the label.
   */
  party?: PartyName;
  /**
   * The colony-track advance THIS PATH grants before the income is read (the
   * Unity party action's «you may advance the track 1 step first») — the
   * path's `IColonyTrader.bonusTradeOffset`, published so the trade stage can
   * SHOW the moved marker and pre-collect the advance while the path is the
   * chosen one, instead of learning about it from the answer. Absent = 0.
   */
  tradeOffset?: number;
  /** Premium RESULT/COST chips for this option (icon + amount + optional
   *  current → resulting), reusing the `ActionEffect` shape so the contextual
   *  modal renders them with the same `ActionEffectChip` the action-confirm modal
   *  uses (e.g. Pharmacy Union's "+3 TR"). */
  effects?: ReadonlyArray<ActionEffect>;
  /**
   * WHAT THE TABLE ANSWERS to this option (PL-067) — the forecast engine's own
   * pass over `effects` (`effectForecast.rewardReactionForecast`), the SAME
   * twins the composers' «Сработает» row reads. A one-press verb (the heat
   * conversion off the wheel / the rail) stands up its mini-stage exactly when
   * this carries a fact: the ruling Greens' 2 M€ on the temperature step, a
   * bonus step the raise crosses. Absent = nothing reacts, one press.
   */
  forecast?: EffectForecast;
  /**
   * Pre-collected steps a ONE-PRESS option asks AFTER the press, in live order (Turmoil Redux RX35: the «where» pick
   * of the data a replacing law turns the conversion's step or tile into). The verb's mini-stage hosts them and posts
   * the option's answer and theirs as one batch; absent for an option the press answers whole.
   */
  steps?: ReadonlyArray<ActionPreviewStep>;
  /**
   * NO EFFECT (`ActionFutilityModel.ts`): the option is legal and changes nothing right now — the heat conversion at the
   * temperature's maximum. The console never counts, warns about or paints it as an opportunity, and never blocks it.
   */
  futile?: ActionFutilityVerdict;
  /** A NON-numeric downside of taking this option, shown as a warning chip (e.g.
   *  "Card turned face down — its effect stops"). i18n text/Message. */
  tradeoff?: string | Message;
  /** A short descriptive sub-line clarifying what this option does, under the
   *  label (i18n text/Message). */
  description?: string | Message;
};

export type SelectOptionModel = BaseInputModel & {
  type: 'option';
  warnings?: ReadonlyArray<Warning>;
  metadata?: OptionMetadata;
}

export type SelectProjectCardToPlayModel = BaseInputModel & {
  type: 'projectCard';
  cards: ReadonlyArray<CardModel>;
  paymentOptions: Partial<PaymentOptions>,
  microbes: number;
  floaters: number;
  lunaArchivesScience: number;
  seeds: number;
  graphene: number;
  kuiperAsteroids: number;
  auroraiData: number;
  spireScience: number;
  floodgateSteel: number;
  mechs: number;
  constructionMechs: number;
  supercomputerData: number;
  arwindFighters: number;
}

/**
 * "This pick ADDS resources to the chosen card" — the premium reading of a
 * LIVE/deferred card-target pick: how many land, which resource, and what each
 * candidate's VICTORY POINTS would do (the SAME authoritative producer as
 * `ActionPreviewStep.vpBox` — `actionPreviews.targetVictoryPoints`), so the
 * console explains a deferred `AddResourcesToCard` prompt (an Ares adjacency
 * bonus, a triggered gift) exactly as the composers explain a pre-collected
 * one. READ-ONLY preview data: it changes nothing about what the server asks
 * or accepts. Serialized on `SelectCard.toModel` (nesting-safe), not centrally.
 */
export type ResourceGainPromptMeta = {
  /**
   * THE UNITS ARE A LAW'S REPLACEMENT of the seat's OWN terraforming (Turmoil
   * Redux RX35 Diverted Research: the data the operation's steps and tiles
   * became) — asked inside the seat's own action, never at a sitting. A host
   * reads it to tell the pick from the same law's ENACTMENT payout (identical
   * `choiceContext.source`): no sitting announce, no influence reading under
   * the source dock, the receive scene of a card's own payout, the token born
   * on the struck icon of the operation. `resolution` is the law's catalog id.
   */
  diverted?: {resolution: string};
  /**
   * How many land. ABSENT for a pick made BEFORE its amount exists — a card
   * whose reward depends on the cell chosen after the pick (Arboretum: «1 data
   * for each adjacent city»): `amountBasis` then says what the number will
   * count, and no reader may guess one.
   */
  amount?: number;
  /**
   * WHAT the amount counts when it is not known yet (`amount` absent): the
   * candidate reads «+1 for each adjacent city», never a number. See
   * `AdjacencyAmountBasis`.
   */
  amountBasis?: AdjacencyAmountBasis;
  /**
   * Icon key of the card resource being added ('animal', 'microbe', …) — the
   * ONE kind the pick adds. Absent when the pick spans SEVERAL kinds (Medical
   * Database's «data or microbe» — see `cardResources`) or any resource: each
   * unit's kind is then its card's (`cardResourceByCard`).
   */
  cardResource?: string;
  /**
   * The kinds a pick over SEVERAL spans, in the declared order (icon keys) —
   * the unit the reading names as «data or microbe». Absent for the ordinary
   * one-kind pick (`cardResource` says it).
   */
  cardResources?: ReadonlyArray<string>;
  /**
   * Per candidate, the icon key of the kind THAT card takes — its own storage
   * rule (a WARE holder reads as its own wildcard). Present when the pick
   * spans several kinds or any resource; absent when `cardResource` holds
   * for every candidate.
   */
  cardResourceByCard?: Partial<Record<CardName, string>>;
  /** Per-candidate VP reading; a card whose points the resource never moves is
   *  simply ABSENT (never a fabricated zero) — see {@link VictoryPointsDelta}. */
  vpBox?: Partial<Record<CardName, VictoryPointsDelta>>;
  /**
   * The prompt's title is the step's own GENERIC ask («Select a card — data: +2», «Add resources to this card») —
   * no caller named a constraint. A host that already states the rule and the gain (the composers) drops it: a third
   * statement of one effect is the noise the played-target step's ask line exists to avoid (TR48 walk).
   */
  genericTitle?: boolean;
  /**
   * THE CELL THE UNITS PHYSICALLY COME FROM, when the field pays (TR53 iteration
   * «ресурс на карту — один стандарт»): a cell's printed bonus (the placed
   * cell), an Ares tile's adjacency bonus (the paying tile), a survey's extra
   * unit (the cell whose bonus it copies). The asker (`choiceContext.source`)
   * stays the AUTHOR — this is the token's SOURCE: the console lights that cell
   * while the player chooses and plays the answer's scene from it. Absent for
   * a card's, a colony's or a law's own gift.
   */
  fromSpace?: SpaceId;
  /**
   * THE FLOOR a candidate must already hold (`AddResourcesToCard.min` — TR53: «a card that ALREADY has a resource»):
   * the holders below it ride `disabledCards` with their reason, and the target step shows them as NEAR MISSES
   * («✕ 0 / 1»). Absent for a pick with no floor.
   */
  holdsAtLeast?: number;
  /**
   * WHAT ELSE CHOOSING THIS CANDIDATE GIVES — a per-candidate tail of the
   * pick's own result, read off the candidate (TR53 Frontier Labs: «+1 of this
   * card's resource; if it is not science, also draw a card» — the draw is
   * owed by SOME candidates only). The SERVER's own chips, built in the card's
   * file (`AddResourcesToCard.Options.extraByCard`); every reader (the played-
   * target step's tag, the composer's answer chip, a live prompt's reading)
   * prints them and decides nothing. A candidate absent from the map gives
   * nothing more.
   */
  extraByCard?: Partial<Record<CardName, ReadonlyArray<ActionEffect>>>;
}

/**
 * "This prompt DISTRIBUTES resources over the chosen cards" — the structural
 * marker of the shared distribution step (`AddResourcesToCards`): N units of
 * one card resource, spread freely over the player's holders, the sum EXACTLY
 * N. On the wire it is an `AndOptions` of one `SelectAmount` per candidate (in
 * `cards` order — the answer's amounts are positional), and the marker is what
 * tells the console to serve it on the card-target chassis in LAYOUT mode
 * rather than as a faceless column of numbers. Every fact a surface needs is
 * here, so nothing is recovered from a title:
 *  · the candidates as REAL card models (their live stored count included);
 *  · the VP reading of EVERY amount a card could receive (k = 1…N, index
 *    k − 1) — the same machine `vpBox` runs (`resourceVictoryPoints`), read
 *    per k because floater points are often stepped («1 VP per 2») and the
 *    delta of one amount says nothing about another. Absent for a card whose
 *    points never move.
 * READ-ONLY preview data. Serialized on `AndOptions.toModel` (nesting-safe).
 */
export type CardResourceDistributionMeta = {
  /** How many units are placed — the sum every answer must reach. */
  amount: number;
  /**
   * Icon key of the card resource ('floater', 'microbe', …) — the ONE kind the
   * step spreads. Absent when the step spreads over holders of SEVERAL kinds
   * (Medical Database's «data or microbe» — see `cardResources`): each unit's
   * kind is then its card's (`cardResourceByCard`).
   */
  cardResource?: string;
  /** The kinds a step over SEVERAL spreads, in the declared order (icon keys); absent for the one-kind step. */
  cardResources?: ReadonlyArray<string>;
  /**
   * Per candidate, the icon key of the kind THAT card takes — its own storage
   * rule (a WARE holder reads as its own wildcard). Present for a step over
   * several kinds; absent when `cardResource` holds for every candidate.
   */
  cardResourceByCard?: Partial<Record<CardName, string>>;
  /** The candidates, in the `and`'s option order. */
  cards: ReadonlyArray<CardModel>;
  /** Per candidate, the VP reading for k = 1…amount (index k − 1). */
  vpByAmount?: Partial<Record<CardName, ReadonlyArray<VictoryPointsDelta>>>;
}

export type SelectCardModel = BaseInputModel & {
  type: 'card';
  cards: ReadonlyArray<CardModel>;
  max: number;
  min: number;
  showOnlyInLearnerMode: boolean;
  selectBlueCardAction: boolean;
  showOwner: boolean;
  showSelectAll: boolean;
  /** See {@link ResourceGainPromptMeta}. */
  resourceGainPrompt?: ResourceGainPromptMeta;
  /**
   * STRUCTURAL «this pick chooses WHICH ALREADY-USED CARD ACTION runs a second
   * time» (Turmoil Redux — R&D Funding's action; Viron's and Project
   * Inspection's own form). The candidates are the player's OWN PLAYED cards
   * and nothing leaves their tableau, which is what makes it a different
   * surface from every card pick that SPENDS something: a repeat is chosen on
   * the table, not out of the hand.
   */
  repeatActionPrompt?: boolean;
  // OPTIONAL relevant-but-unpickable candidates shown DISABLED (greyed, with a
  // reason on each card's `disabledReason`) — separate from the selectable
  // `cards` so the server never validates/accepts them. The premium picker
  // merges them for display behind an All/Available/Unavailable filter.
  disabledCards?: ReadonlyArray<CardModel>;
  // STRUCTURAL "buy mode" marker (set by ChooseCards when the player is PAYING
  // per card — the research buy flow). The client keys the cost badge / total /
  // M€ check / «КУПИТЬ» label off this, NOT off the prompt title. The title is
  // a translatable `Message` that i18n rewrites in place on render, so a
  // `title.includes('buy')` check silently broke in every non-English locale.
  buyMode?: boolean;
  /**
   * STRUCTURAL «this pick is THE PATENT SALE» (the standard project «Sell
   * patents»): the rate one card sold pays and what the seller's table answers
   * to it (`PatentSaleModel`). The console finds the sale by this marker — never
   * by the prompt's title — and multiplies the rate by the cards picked.
   */
  patentSale?: PatentSaleModel;
}

export type SelectColonyModel = BaseInputModel & {
  type: 'colony';
  coloniesModel: ReadonlyArray<ColonyModel>;
  // Distinguishes "pick an existing in-game colony" (show ALL game colonies,
  // disabling the unpickable ones) from "add a NEW colony tile to the game"
  // (show only the offered tiles). Defaults to 'selectExistingColony'.
  purpose?: 'selectExistingColony' | 'addNewColonyToGame';
  // OPTIONAL relevant-but-unpickable colonies shown DISABLED with a reason —
  // populated by the server for rule failures the client can't derive (e.g.
  // Venus/Europa/Leavitt TR affordability). The selectable `coloniesModel` is
  // what the server validates against; these never submit.
  disabledColonies?: ReadonlyArray<{name: import('../colonies/ColonyName').ColonyName, reason: string | Message}>;
  /**
   * STRUCTURAL «this pick chooses the DESTINATION OF A TRADE, and a card may be
   * one» (Turmoil Redux TR06 Water Hauling and its sisters): the viewer's OWN
   * fleet-dock cards, each with the server's verdict. A dock is answered with
   * the second form of the colony response (`{type: 'colony', fleetDock}`),
   * and the server accepts only a dock listed here as `available`. Absent when
   * the pick is not a trade's destination pick or the player owns no dock —
   * and it can stand beside an EMPTY `coloniesModel` (every tile visited, the
   * dock free: the trade is still on offer).
   */
  fleetDocks?: ReadonlyArray<FleetDockOfferModel>;
  /**
   * STRUCTURAL «this pick MOVES THE CHOSEN TILE'S TRACK, and here is where
   * each marker would land» (Turmoil Redux TR07 Colony Sponsors — «move its
   * marker to the highest position»): ONE entry per CANDIDATE, the marker's
   * position now (`before`) and after the pick (`after`), both 0-based track
   * cells. The SERVER's projection — the client draws the ghost marker, the
   * «+N» and the trade income at `after` from it, and never computes «the top
   * minus where it stands» or decides who is a candidate. Shared by every
   * future «move the chosen colony's track» pick (a sister card reads the
   * same marker). Absent on every other colony pick.
   */
  trackMoves?: ReadonlyArray<import('../parliament/colonyTrackAdvance').ColonyTrackMove>;
  /**
   * STRUCTURAL «THE SAME PLAY ALREADY RAISED THESE TRACKS before asking» (Prelude 2 P48 Early Colonization — «raise
   * all colony tracks 2 steps. Place a colony»): ONE entry per ACTIVE tile in play, the marker before and after the
   * raise (equal where the track stood at its top already; an inactive tile is absent — the rule skips it). A FACT
   * the server applied, unlike `trackMoves` (a projection of the pick): the console holds every tile at `before`,
   * plays the colony-track wave off this marker and only then opens the pick — never a diff of two views.
   */
  trackRaise?: ReadonlyArray<import('../parliament/colonyTrackAdvance').ColonyTrackMove>;
  /**
   * STRUCTURAL «this pick PLACES A TILE ON THE CHOSEN COLONY TILE» (Turmoil
   * Redux TR22 Nova City — «place a city ON A COLONY TILE in play»): the tile,
   * the hosted cell it lands on, whose it is, and the SERVER's projection of
   * the pick — the player's space cities now and after, and what the placing
   * card will score. ONE marker for every candidate (the tile and its cell do
   * not depend on which colony tile is chosen). Its presence makes the act of
   * the pick «city» (the client's `colonyPickIntent`); the answer is the
   * ordinary colony response. Absent on every other colony pick.
   */
  tileSite?: import('../colonies/ColonyTileSite').ColonyTileSite;
  /**
   * STRUCTURAL «this pick CHANGES THE COLONY ROSTER» — a tile enters the game
   * (`add`: Aridor's catalog), leaves it (`remove`: the solo setup trim) or is
   * replaced in its slot (`replace`: Turmoil Redux TR10 Fringe Colony). The
   * SERVER's projection of every candidate: who may leave and the ONE reason
   * for each who may not, whether each entering tile would be active, whether
   * the colony the effect builds on it lands. The client draws all of it and
   * decides none of it — in particular it never reads a catalog tile's own
   * `isActive` (a tile shown bare is serialized inactive whatever it is). Its
   * presence makes the pick's act `roster`. For `replace` the selectable
   * `coloniesModel` is the RESERVE and the answer names both tiles
   * (`{colonyName, replaces}`). See `common/colonies/ColonyRoster.ts`.
   */
  rosterChange?: import('../colonies/ColonyRoster').ColonyRosterPrompt;
  /**
   * STRUCTURAL «this pick BUILDS A COLONY on the chosen tile»: ONE entry per
   * CANDIDATE — the berth its cube will take, whether that berth lies beyond
   * the printed limit (only a door that lifts the limit offers one — Turmoil
   * Redux TR25 Exclusive Colony) and how many cubes of the player already
   * stand there. Its presence makes the act of the pick `build` (the client's
   * `colonyPickIntent` — never the button label); the answer is the ordinary
   * colony response. Published by `BuildColony` on EVERY build prompt. Absent
   * on every other colony pick. See `common/colonies/ColonyBuildSite.ts`.
   */
  buildSites?: ReadonlyArray<import('../colonies/ColonyBuildSite').ColonyBuildSite>;
}

/**
 * One FLEET DOCK as a trade destination, by the server's own judgement: the
 * card, whether the fleet may be sent to it now, the ONE reason when it may
 * not (the fleet already stands on it this generation → the reward's own
 * blocker), and what the trade would pay (`current → resulting` chips).
 */
export type FleetDockOfferModel = {
  card: CardName;
  available: boolean;
  /** Why the dock is unavailable — an English i18n key; absent when `available`. */
  reason?: string | Message;
  effects: ReadonlyArray<ActionEffect>;
};

export type SelectPaymentModel = BaseInputModel & {
  type: 'payment';
  amount: number;
  paymentOptions: Partial<PaymentOptions>;
  seeds: number;
  auroraiData: number;
  kuiperAsteroids: number;
  spireScience: number;
  reserveUnits: Readonly<Units> | undefined; // Built to support the Merchant milestone.

  floaters: number,
  microbes: number,
  graphene: number,
  floodgateSteel: number,
  mechs: number,
  constructionMechs: number,
  supercomputerData: number,
  arwindFighters: number,
}

export type SelectPlayerModel = BaseInputModel & {
  type: 'player';
  players: ReadonlyArray<Color>;
  // OPTIONAL premium-UI hint describing the action applied to the chosen player
  // (constant across candidates, e.g. "remove 4 M€"): `icon` is an icon-key and
  // `amount` the magnitude. Backward-compatible — omit for a bare player list.
  icon?: string;
  amount?: number;
  // Whether `icon`/`amount` affect the player's resource STOCK (e.g. spend M€)
  // or their PRODUCTION rate (e.g. decrease energy production). Lets the premium
  // picker read the right per-target value and frame the icon accordingly.
  // Defaults to 'stock' when omitted.
  scope?: 'stock' | 'production';
  // OPTIONAL informational-only targets the premium picker renders as DISABLED
  // (greyed, non-selectable) cards with a reason — players who are potentially
  // relevant but can't be chosen right now (production at minimum, protected,
  // no Venus tag, …). The selectable `players` list is unchanged (and is what
  // the server validates against); these never get submitted.
  disabledPlayers?: ReadonlyArray<{color: Color, reason?: string | Message}>;
  // SERVER-computed `current → resulting` per selectable player — the picker
  // renders this VERBATIM instead of deriving numbers from the public model, so
  // a MarsBot target reads correctly (its production hit regresses a TRACK, its
  // stock loss drains M€). One entry per `players` colour; present only for a
  // resource attack (`icon` is a Resource + `amount`). See TargetImpactModel.
  targetImpacts?: ReadonlyArray<TargetImpact>;
}

export type SelectSpaceModel = BaseInputModel & {
  type: 'space';
  spaces: ReadonlyArray<SpaceId>;
  /**
   * THE WORLD GOVERNMENT PLACES THIS TILE (P67 · GK): set by the client on a STAGED pick synthesized from
   * `StagedPlacementModel.government` — the dossier asks the cell preview in that mode (`?government=1`). A live prompt
   * in the borrowed SOLAR never needs it (the server reads its own phase).
   */
  governmentPlacement?: true;
  /**
   * Per-cell illegality reasons for the cells NOT in `spaces`. Optional
   * because not every SelectSpace caller derives them (small custom paths
   * may pass nothing). The client falls back to no tooltip when absent.
   * See `PlacementIllegalReason.ts` for the value space.
   */
  illegalSpaces?: ReadonlyArray<import('../inputs/PlacementIllegalReason').PlacementIllegalSpace>;
  /**
   * Target spaces whose CURRENT tile will be physically REMOVED before the
   * new tile is placed (KaguyaTech removes a greenery → places a city;
   * LunarMineUrbanization removes a mine → places its tile). During selection
   * the client renders these cells WITHOUT the doomed tile graphic and WITH
   * the placement bonus, so the player sees what they'll GAIN — not a tile
   * that's about to disappear.
   *
   * Absent / empty → the existing tile on every occupied target stays
   * VISIBLE (the default: an overlay marker like St. Joseph's cathedral, a
   * place-over-hazard, picking an ocean to remove, etc. — the base tile is
   * information the player needs).
   */
  hiddenTiles?: ReadonlyArray<SpaceId>;
  /**
   * The placement kind (city / greenery / ocean / …) when known — lets the
   * client fetch a kind-accurate BoardPlacementPreview for the hovered cell.
   * Mirrors `src/server/boards/PlacementType.ts`. Absent on custom paths.
   */
  placementType?: import('../boards/BoardInformationFacts').BoardPlacementKind;
  /**
   * The TileType being placed, when known. The placement KIND alone can't always
   * identify the tile's scoring identity — an `upgradeable-ocean` placement is
   * shared by Ocean City (counts as a CITY) and Ocean Farm / Ocean Sanctuary
   * (do NOT). Passing the concrete tile lets the preview show a composite
   * over-ocean tile's city VP ("+VP per adjacent greenery"). Absent → the
   * preview falls back to the kind-derived scoring.
   */
  tileType?: import('../TileType').TileType;
  /**
   * The card driving this placement, when there is one. The client forwards it to
   * the board-cell-preview endpoint so the preview can include the CARD's own
   * space-dependent consequences (Solar Farm's energy production per plant bonus
   * on the chosen cell, Mining Area's steel-or-titanium production) — effects the
   * generic cell explainer cannot see. Absent → generic cell facts only.
   */
  sourceCard?: CardName;
  /** See {@link PlacementEffect} — absent means the default `'tile'`. */
  placementEffect?: PlacementEffect;
  /**
   * THIS SEAT ONLY CHOOSES THE CELL — the tile, its bonuses and its rating are this other seat's (Icy Impactors: «the
   * first player chooses where you place it»). The dossier is then asked for THAT seat and addressed to it: without the
   * field the chooser read «you get 1 plant, +1 TR» for an ocean that paid somebody else. Absent — the tile is one's own.
   */
  creditedTo?: Color;
  /**
   * The cell's PRINTED bonus pays this many times on the commit (TR79 Ferrus Academy's first city: 2 —
   * `AddTileOptions.printedBonusMultiplier`). The client sends it as a preview parameter, so the dossier's numbers
   * are the commit's. Absent → 1.
   */
  printedBonusMultiplier?: number;
  /**
   * How many times in ALL the cell's printed bonus will pay for THIS player on the commit — the placement's own
   * multiple × the enacted law's repeat (P74 Frontier Town 3; under Development Craze 6 — the Redux FAQ). The SERVER's
   * number (`printedPlacementBonusTimes`); the board marks every legal candidate that prints a bonus «×N» from it and
   * never multiplies on its own. Present only when the placement itself multiplies (`printedBonusMultiplier` > 1).
   */
  printedBonusTimes?: number;
  /**
   * LATER placements the SAME action will ask for after this one commits (a
   * multi-tile card — «place 2 oceans»: the FIRST prompt announces the second).
   * The placement dossier renders it as a constant plan line, so the player can
   * choose the first cell with the second in mind. Absent → this is the
   * action's only (or last) placement. Set by the producer that KNOWS the
   * sequence (the executor's multi-ocean defer, the staged preview) — never
   * derived client-side.
   */
  followUpPlacements?: ReadonlyArray<{tileType?: import('../TileType').TileType}>;
  /**
   * A MOVE prompt (`placementEffect: 'move'`): which of the player's cities
   * may travel and where each may go — see `TileMovePromptModel`. `spaces` is
   * the union of every city's destinations; the answer names the city too
   * (`SelectSpaceResponse.movedFrom`).
   */
  tileMove?: import('../boards/TileMove').TileMovePromptModel;
}

/**
 * What picking a cell on a `SelectSpace` prompt actually DOES:
 *   - `'tile'` (default) — a tile is placed and everything that keys off a
 *     placed tile happens.
 *   - `'bonus-only'` — the cell's placement bonuses are granted but NO tile
 *     lands (Mars Nomads moving its camp). No Ares adjacency, no endgame VP, no
 *     milestone/award tile count, and no "when a tile is placed" card effect —
 *     the card's own tabletop ruling spells this out ("Mining Guild and Philares
 *     cannot take advantage of it").
 *   - `'marker'` — nothing is granted at all; the cell is claimed or marked
 *     (Land Claim, an Arcadian Communities marker, a St. Joseph cathedral).
 *   - `'remove'` — the tile STANDING on the cell is taken OFF the board and
 *     nothing lands (Water Export's «the First Player removes 1 ocean tile»,
 *     the Reds' party action, the Dry Deserts event). Nothing is granted: the
 *     cell's bonuses were paid at the placement and are not returned, nobody
 *     loses TR, and the parameter the tile counted for drops by one. The
 *     console reads it to arm the DEPARTURE scene instead of a landing.
 *   - `'move'` — a tile the player OWNS travels from its cell to this one
 *     (Turmoil Redux TR14 Re-settlement). Everything a placement gives is
 *     given on the destination (`Game.moveCityTile` lands the tile through
 *     `addTile`: the cell's bonus, ocean adjacency, Ares, every «tile placed»
 *     trigger), and the cell it left is freed — so the preview is asked about
 *     a PAIR of cells, and the prompt carries which pairs exist (`tileMove`).
 *     The number of tiles on the board does not change.
 * The placement preview reads it so it can never promise what the commit
 * suppresses.
 */
export type PlacementEffect = 'tile' | 'bonus-only' | 'marker' | 'remove' | 'move';

/**
 * OPTIONAL conversion context for a SelectAmount whose semantics are "spend X
 * of FROM, receive X×ratio of TO" (Supercapacitors energy→heat, Insulation heat
 * production→M€ production). The modern stepper renders a premium
 * `[from] → [to]` composition and — when the icon is a standard resource — a
 * live `current → resulting` preview for BOTH sides, derived client-side from
 * the viewer's public stock/production. The server only sends the HINT (what
 * converts into what, at which scope), never per-step values.
 */
export type AmountConversionModel = {
  /** Icon-key of the resource SPENT per unit (e.g. 'energy'). */
  from: string;
  /** Icon-key of the resource RECEIVED per unit (e.g. 'heat'). */
  to: string;
  /** Which player figure the FROM side reads ('stock' default). */
  fromScope?: 'stock' | 'production';
  /** Which player figure the TO side reads ('stock' default). */
  toScope?: 'stock' | 'production';
  /** Units of TO received per 1 FROM spent (default 1). */
  ratio?: number;
}

/**
 * OPTIONAL "what this amount produces" hint for the modern amount stepper. When
 * set, the selector renders a compact SPEND → RESULT composition: the chosen
 * `amount` of the spent resource (the model's `icon`) on the left, and
 * `amount × perUnit` of `icon` (this descriptor) on the right — so the player
 * sees the practical change live (e.g. "spend X energy → draw X cards"). Falls
 * back cleanly: a model without it renders a bare stepper.
 */
export type AmountResultModel = {
  /** Icon-key of the thing produced per unit selected (e.g. 'cards'). */
  icon: string;
  /** How many of `icon` per 1 unit selected (default 1). */
  perUnit?: number;
  /** OPTIONAL i18n label shown above the result figure (e.g. 'Cards drawn'). */
  label?: string;
}

/**
 * OPTIONAL "what each unit COSTS" hint — the mirror image of `AmountResultModel`,
 * for a dial that counts what the player RECEIVES while the price is a DIFFERENT
 * pool (Energy Market: "spend 2X M€ to gain X energy" — the dial is the energy,
 * the price is 2 M€ per step). Without it such a dial is mute: the player picks a
 * number with no idea what it costs. The client renders it as a live cost chip
 * with `current → resulting` on the paying pool, exactly like a fixed cost chip.
 * The server only sends the HINT (which pool, at which rate), never per-step values.
 *
 * Use `AmountConversionModel`/`AmountResultModel` instead when the dial counts the
 * thing being SPENT — those are the common shape; this one is for the inverse.
 */
export type AmountCostModel = {
  /** Icon-key of the resource spent per unit selected (e.g. 'megacredits'). */
  icon: string;
  /** How many of `icon` per 1 unit selected (default 1). */
  perUnit?: number;
  /** Which player figure the cost is taken from ('stock' default). */
  scope?: 'stock' | 'production';
}

export type SelectAmountModel = BaseInputModel & {
  type: 'amount';
  min: number;
  max: number;
  maxByDefault: boolean;
  // OPTIONAL premium-UI hints. `icon` is an icon-key (a standard resource like
  // 'heat'/'energy', a global parameter, or a card resource) shown beside the
  // amount; `unit` is a short suffix ('°C', '%') for parameter-style amounts.
  // Both fall back cleanly — a model without them renders a bare stepper.
  icon?: string;
  unit?: string;
  // OPTIONAL conversion context (see AmountConversionModel) — renders the
  // stepper as a rich "spend → receive" composition. Falls back cleanly.
  conversion?: AmountConversionModel;
  // OPTIONAL "practical change" hint (see AmountResultModel) — renders a compact
  // SPEND → RESULT composition (e.g. "spend X energy → draw X cards"). Falls
  // back cleanly when absent.
  amountResult?: AmountResultModel;
  // OPTIONAL per-unit PRICE (see AmountCostModel) — for a dial that counts what
  // is GAINED and is paid for out of another pool ("2X M€ → X energy"). Falls
  // back cleanly when absent.
  amountCost?: AmountCostModel;
}

export type DeltaProjectInputModel = BaseInputModel & {
  type: 'deltaProject';
  validSteps: ReadonlyArray<number>;
  /**
   * WHAT EACH OF THOSE STEP COUNTS IS PAID WITH, in the order of `validSteps` — the standard advance only (a card's step has a toll of its own). The server
   * offers a count its energy AND Delta Works' steel together reach, and refuses an answer that names no steel where the energy falls short: a screen that
   * asks the question by its counts alone sent «not enough energy» again and again (the pilot's game 315203). Whoever answers it states this mix, and shows it.
   */
  payments?: ReadonlyArray<DeltaAdvancePayment>;
}

/** What an advance is paid with: energy, the stock's steel in its place, and the steel stored on Modular Floodgates. */
export type DeltaAdvancePayment = {energy: number, steel: number, cardSteel: number};

/** A REWARD-ONLY Hydronetwork stage claim (Dutch Mountains): the server's own
 *  list of claimable stage positions — the client renders and validates
 *  against THIS, never a re-derivation. */
export type DeltaStageRewardInputModel = BaseInputModel & {
  type: 'deltaStageReward';
  claimable: ReadonlyArray<number>;
}

/** Corporate Espionage (DP10): the whole play's server-authored projection —
 *  the target candidates with their exact `from → to` and resulting rewards,
 *  and the owner's own mandatory advance. The client renders and validates
 *  against THIS, never a re-derivation. See {@link DeltaEspionageProjectionModel}. */
export type DeltaEspionageInputModel = BaseInputModel & {
  type: 'deltaEspionage';
  projection: DeltaEspionageProjectionModel;
}

/** Modular Floodgates (DP11), variant B: the deployment's server-authored
 *  projection — every candidate with their live position, the cell the
 *  blockade would occupy, and each refusal named. The client renders and
 *  validates against THIS, never a re-derivation.
 *  See {@link DeltaBlockadeProjectionModel}. */
export type DeltaBlockadeInputModel = BaseInputModel & {
  type: 'deltaBlockade';
  projection: DeltaBlockadeProjectionModel;
}

export type SelectDelegateModel = BaseInputModel & {
  type: 'delegate';
  players: Array<ColorWithNeutral>;
}

export type SelectPartyModel = BaseInputModel & {
  type: 'party';
  parties: Array<PartyName>;
}

export type SelectProductionToLoseModel = BaseInputModel & {
  type: 'productionToLose';
  payProduction: PayProductionModel;
  /** What forces the reduction (hazard / a card) — shown as a source chip. */
  source?: ProductionLossSource;
}

export type ShiftAresGlobalParametersModel = BaseInputModel & {
  type: 'aresGlobalParameters';
  aresData: AresData;
}

export type SelectGlobalEventModel = BaseInputModel & {
  type: 'globalEvent';
  globalEventNames: Array<GlobalEventName>;
}

export type SelectResourceModel = BaseInputModel & {
  type: 'resource';
  include: ReadonlyArray<keyof Units>;
  /** How many of the chosen resource the player GAINS (`SelectResource.withGainAmount`) — absent for a non-gain. */
  amount?: number;
  /**
   * How many of the chosen resource the player SPENDS (`SelectResource.withSpendAmount` — P50 Focused Organization):
   * the wild step's SPEND mode (`stock → stock − N`, an empty lane shown disabled with its reason) and the pre-select
   * role `spend`. Absent for a gain.
   */
  spendAmount?: number;
}

export type SelectResourcesModel = BaseInputModel & {
  type: 'resources';
  count: number;
}

export type SelectClaimedUndergroundTokenModel = BaseInputModel & {
  type: 'claimedUndergroundToken';
  max: number;
  min: number;
  tokens: ReadonlyArray<ClaimedToken>;
}

export type PlayerInputModel =
  AndOptionsModel |
  OrOptionsModel |
  SelectInitialCardsModel |
  SelectOptionModel |
  SelectProjectCardToPlayModel |
  SelectCardModel |
  SelectAmountModel |
  SelectCardModel |
  SelectColonyModel |
  SelectDelegateModel |
  SelectPartyModel |
  SelectPaymentModel |
  SelectPlayerModel |
  SelectProductionToLoseModel |
  SelectProjectCardToPlayModel |
  SelectSpaceModel |
  ShiftAresGlobalParametersModel |
  SelectGlobalEventModel |
  SelectResourceModel |
  SelectResourcesModel |
  SelectClaimedUndergroundTokenModel |
  DeltaProjectInputModel |
  DeltaStageRewardInputModel |
  DeltaEspionageInputModel |
  DeltaBlockadeInputModel;
