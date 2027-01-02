import {CardModel} from './CardModel';
import {Color} from '../Color';
import {VictoryPointsBreakdown} from '../game/VictoryPointsBreakdown';
import {PlayerInputModel, SelectPaymentModel} from './PlayerInputModel';
import {TimerModel} from './TimerModel';
import {GameModel} from './GameModel';
import {PlayerId, ParticipantId, SpaceId} from '../Types';
import {CardName} from '../cards/CardName';
import {Resource} from '../Resource';
import {CardResource} from '../CardResource';
import {PartyName} from '../turmoil/PartyName';
import {Agenda} from '../turmoil/Types';
import {Tag} from '../cards/Tag';
import type {ArmedPlayEffectModel} from './ArmedPlayEffectModel';
import {UnderworldPlayerData} from '../underworld/UnderworldPlayerData';
import {GlobalParameter} from '../GlobalParameter';
import {DeltaProjectPlayerModel, DeltaStageGainsModel} from './DeltaProjectPlayerModel';
import {CardDrawRevealModel} from './CardDrawRevealModel';
import {RevealResultModel} from './RevealResultModel';
import {EnergyHeatConversionModel} from './EnergyHeatConversionModel';
import {ProductionIncomeModel} from './ProductionIncomeModel';
import {OceanAdjacencyBonusModel} from './OceanAdjacencyBonusModel';
import {PlacementLawPayoutModel} from './PlacementLawPayoutModel';
import {TileMoveRewardModel} from './TileMoveRewardModel';
import {StartingSetupModel} from './StartingSetupModel';
import {ColonyTradeManifestModel} from './ColonyTradeManifestModel';
import type {EffectForecastFact} from './EffectForecastModel';
import {ColonyTradeBlockModel} from './ColonyModel';
import {PotentialActionsModel} from './PotentialActionsModel';
import {ResolutionId} from '../parliament/ParliamentTypes';
import {PreselectAddress, PreselectRole} from '../inputs/preselectAddress';

/**
 * A TAG COUNT ADDITION THAT IS NOT PRINTED ANYWHERE — how many more of `tag`
 * the seat has than its cards show, while a standing rule says so (Turmoil
 * Redux, R&D Funding: Science tags equal to your influence; the Scientists'
 * party effect: one wild tag).
 *
 * It rides its OWN field and never touches `tags`, which stays the PRINTED
 * count (`Tags.countAllTags` — `'raw'`): an award counts the printed one, a
 * card requirement the raised one. The console's МЕТКИ zone shows the RAISED
 * count on the digit and the source party's emblem on the medallion (the
 * owner's grammar, 2026-10-25) — the source is NAMED, so the addition can
 * never appear as a bonus from nowhere.
 */
export type TagBonusModel = {
  tag: Tag;
  /** Always > 0 — an entry that adds nothing is simply absent. */
  amount: number;
} & (
  /** The standing law that grants it, named where the addition is inspected. */
  {resolution: ResolutionId, party?: undefined} |
  /** …or the party effect the seat holds (the Scientists' wild tag). */
  {party: PartyName, resolution?: undefined}
);

export interface ViewModel {
  game: GameModel;
  players: Array<PublicPlayerModel>;
  id?: ParticipantId;
  thisPlayer: PublicPlayerModel | undefined;
  runId: string;
}

type AlliedPartyModel = {
  partyName: PartyName;
  agenda: Agenda;
};

// 'off': Resources (or production) are unprotected.
// 'on': Resources (or production) are protected.
// 'half': Half resources are protected when targeted. Applies to Botanical Experience.
export type Protection = 'off' | 'on' | 'half';

/** The public information about a player */
export type PublicPlayerModel = {
  actionsTakenThisRound: number;
  actionsThisGeneration: ReadonlyArray<CardName>;
  actionsTakenThisGame: number;
  /** Patent sales this generation — fast mode caps the sale at one (`src/common/game/fastMode.ts`). */
  patentSalesThisGeneration: number;
  alliedParty?: AlliedPartyModel;
  availableBlueCardActionCount: number;
  cardCost: number;
  /** The cards behind a non-default `cardCost` (`IPlayer.cardCostSources`) — empty on a plain table. */
  cardCostSources: ReadonlyArray<CardName>;
  cardDiscount: number;
  cardsInHandNbr: number;
  citiesCount: number;
  coloniesCount: number;
  color: Color;
  deltaProject?: DeltaProjectPlayerModel;
  /** What the Hydronetwork's tag-counted stages pay this seat — the server's count (present with `deltaProject`). */
  deltaStageGains?: DeltaStageGainsModel;
  /** True for the MarsBot (Automa) seat — its automa state rides GameModel.automa. */
  isMarsBot?: boolean;
  energy: number;
  energyProduction: number;
  fleetSize: number;
  handicap: number | undefined;
  heat: number;
  heatProduction: number;
  id: PlayerId | undefined;
  influence: number;
  isActive: boolean;
  // True iff the server currently has a pending PlayerInput for this player
  // (i.e. `player.getWaitingFor() !== undefined`). The authoritative source
  // of truth for "the table is waiting on this player to do something" — the
  // cube animation and status label both use it instead of phase-derived
  // heuristics, which can stay stale across phase transitions.
  isWaitingForInput: boolean;
  // Kind of prompt the player is currently being asked to resolve, when it
  // matches one of the distinguishable cross-phase prompts. Lets the status
  // label show e.g. "ПОДДЕРЖКА" (World Government Terraforming) vs.
  // "ДЕЛЕГАТ" (Turmoil delegate placement) instead of a generic catch-all.
  // Undefined for plain phase-derived prompts (action / drafting / research).
  // …and 'finalgreenery': the seat holds the final greenery prompt (its
  // structural marker) — the chip reads «ОЗЕЛЕНЕНИЕ», never a phase guess.
  waitingForKind?: WaitingForKind;
  /** Card-granted bonus actions still owed, INCLUDING the one being taken now
   *  (undefined when none). Public so an opponent's chip can read «БОНУСНОЕ
   *  ДЕЙСТВИЕ 1/2» instead of a generic phase label. */
  bonusActions?: number;
  /** How many the granting card handed out — the `M` of the `N/M` readout. */
  bonusActionsGranted?: number;
  /** The card that granted them — the stage's subject while the player is
   *  mid-action and no prompt carries the marker. */
  bonusActionSource?: CardName;
  lastCardPlayed?: CardName;
  /**
   * THE ONE-PLAY EFFECTS THIS SEAT HAS ARMED (TR49 class) — what the next card
   * it plays this generation will spend (Special Design ±2, Cutting-Edge
   * Design: requirements ignored, Indentured Workers −8 M€, …), read by the
   * server off the card `lastCardPlayed` names (`cards/armedPlayEffects.ts`).
   * PUBLIC: the arming card lies face-up and `lastCardPlayed` is public, so a
   * rival's «ЭФФЕКТЫ» shows it too. Absent when nothing is armed.
   */
  armedPlayEffects?: ReadonlyArray<ArmedPlayEffectModel>;
  megacredits: number;
  megacreditProduction: number;
  name: string;
  needsToDraft: boolean | undefined;
  needsToResearch: boolean | undefined;
  noTagsCount: number;
  plants: number;
  // Effective plant cost to convert plants into a greenery for this player
  // — usually 8, dropped to 7 by Ecoline / Soil Detoxification, can change
  // mid-game when those effects come into play. Exposed so the client's
  // "Convert plants" action button can show the right cost in its label.
  plantsNeededForGreenery: number;
  // Effective heat cost to raise temperature by 1 step. Usually 8 in the
  // base game; lowered to 6 while the Turmoil Kelvinists `kp03` policy is
  // in effect (server swaps the action entirely). Exposed so the convert-
  // heat button shows the right number even when the policy is active.
  heatNeededForTemperature: number;
  // True iff the standard Convert Plants action is offerable to this player
  // RIGHT NOW: they're in the action-selection phase AND `ConvertPlants.canAct`
  // returns true (enough plants, a valid greenery space exists, reds tax is
  // affordable). Computed server-side so the client never has to walk the
  // waitingFor tree or re-derive prerequisites — same source of truth that
  // controls whether the legacy radio-button option appears in the menu.
  canConvertPlants: boolean;
  // Same idea for Convert Heat — accounts for the Kelvinists kp03 variant so
  // the button is enabled iff the matching server-side action would be in
  // the menu.
  canConvertHeat: boolean;
  // The global "Гидросеть" (Delta Project) advance action is available this turn.
  // = `potentialActions.hydroAdvance` AND the player's action window is live.
  canAdvanceDelta?: boolean;
  /**
   * The TURN-INDEPENDENT availability projection — what this player COULD do if
   * it were their window right now (see {@link PotentialActionsModel}). Present
   * on the viewer's OWN model only. Drives the action wheel's green counts,
   * which must not move when the turn does.
   */
  potentialActions?: PotentialActionsModel;
  plantProduction: number;
  protectedResources: Record<Resource, Protection>;
  protectedProduction: Record<Resource, Protection>;
  /**
   * Protection of the resources stored ON THIS PLAYER'S CARDS, by resource
   * type — today Protected Habitats' blanket shield over every animal and
   * microbe they hold (`RemoveResourcesFromCard` filters exactly those out of
   * an opponent's target list). Only PROTECTED types appear; an absent key
   * means «not protected», so a new source is one entry, never a migration.
   *
   * Per-CARD protection (Pets, Bioengineering Enclosure) is not here — it is
   * a printed property of the card and rides `CardModel.protectedResources`,
   * so a surface that aggregates several holders can tell «all of this stock
   * is shielded» from «part of it is».
   */
  protectedCardResources: Partial<Record<CardResource, Protection>>;
  tableau: ReadonlyArray<CardModel>;
  selfReplicatingRobotsCards: Array<CardModel>;
  steel: number;
  steelProduction: number;
  steelValue: number;
  // Standing "may pay with X" grants that no tableau NUMBER carries — the
  // server-authoritative mirrors of the engine's own payment flags (Helion's
  // heat, Luna Trade Federation's titanium-anywhere, Martian Lumber Corp's
  // plants). Exposed so passive surfaces (the console left rail's payment
  // value badges) can state a rate WITHOUT an active payment prompt, from the
  // same source `Player.payingAmount` charges by. Public on purpose: each
  // flag is derivable from the public tableau, so this leaks nothing.
  canUseHeatAsMegaCredits: boolean;
  canUseTitaniumAsMegacredits: boolean;
  canUsePlantsAsMegacredits: boolean;
  tags: Record<Tag, number>
  /**
   * The per-tag ADDITIONS a standing rule grants this seat on top of `tags`
   * (see {@link TagBonusModel}). Empty in every game without such a law —
   * which is every game outside Turmoil Redux, and most of those.
   */
  tagBonuses: ReadonlyArray<TagBonusModel>;
  terraformRating: number;
  /**
   * The seat's rating has RISEN this generation (`IPlayer.hasIncreasedTerraformRatingThisGeneration` — set by every
   * raise that goes through the one funnel, never by a lowering, never by a raise the RX42 veto refused; reset with the
   * generation). Public — a rise is a public fact (UNMI's action and Pristar's payout read the same flag): the rail's
   * Pristar mark reads it (`console/railMarks.ts`), never a guess off the log or a rating delta.
   */
  ratingRaisedThisGeneration: boolean;
  /**
   * P57 PRESERVATION PROGRAM's standing skip («skip the first TR you gain in each generation's action phase»), read by
   * the SERVER (`models/skippedRating.ratingSkipMarkOf`): `armed` — the card's flag stands, the next rating gained in
   * the action phase loses one step; `spent` — this generation's step was already eaten. Absent without the card.
   * Public (the card is on the table). The rail's rating cell draws it (`console/railMarks.ratingSkipMarkOf`).
   */
  ratingSkip?: 'armed' | 'spent';
  timer: TimerModel;
  titanium: number;
  titaniumProduction: number;
  titaniumValue: number;
  tradesThisGeneration: number;
  // Total colony-track trade OFFSET this player has (Σ behavior.colonies.tradeOffset —
  // Trade Agent / Trading Colony / Trade Envoys). When > 0 a trade FIRST advances the
  // colony's track by this much, so the player gets the reward at the HIGHER position.
  // Exposed so the trade-confirm modal can show "track +N → better reward".
  colonyTradeOffset: number;
  /**
   * The open colonies that REFUSE this player a trade right now, each with
   * its reason (`IColony.tradeBlockedReason` — a colony's own rule about the
   * player: the Turmoil Redux Pluto with no card to hold its data). Read
   * with the offset the player's best payment path reaches. Absent when
   * nothing refuses, or without the Colonies expansion. Server-authoritative:
   * the client's «why can't I trade here» ladder reads it, never re-derives it.
   */
  colonyTradeBlocks?: ReadonlyArray<ColonyTradeBlockModel>;
  underworldData: UnderworldPlayerData,
  victoryPointsBreakdown: VictoryPointsBreakdown;
  victoryPointsByGeneration: ReadonlyArray<number>;
  globalParameterSteps: Partial<Record<GlobalParameter, number>>;
}

/** A player's view of the game, including their secret information. */
export interface PlayerViewModel extends ViewModel {
  /** How many answers of this seat this run of the server has taken, from any device (`transport/seatElsewhere.ts`). */
  answersTaken?: number;
  /** What an earlier step of this chain has earned and the answer to the question on stage pays (`models/owedGains.ts`) — absent when nothing stands behind it. */
  owed?: ReadonlyArray<EffectForecastFact>;
  autopass: boolean;
  cardsInHand: ReadonlyArray<CardModel>;
  dealtCorporationCards: ReadonlyArray<CardModel>;
  dealtPreludeCards: ReadonlyArray<CardModel>;
  dealtProjectCards: ReadonlyArray<CardModel>;
  dealtCeoCards: ReadonlyArray<CardModel>;
  draftedCards: ReadonlyArray<CardModel>;
  id: PlayerId;
  ceoCardsInHand: ReadonlyArray<CardModel>;
  pickedCorporationCard: ReadonlyArray<CardModel>; // Why Array?
  // CAMPAIGN, self-only: the project cards carried from the previous mission
  // («Наследие проектов») — face-up in the OWNER's own deployment queue from
  // the first frame. Never present on shared/other-player models; undefined
  // outside campaigns (the ordinary wire shape is untouched).
  campaignCarriedCards?: ReadonlyArray<CardModel>;
  // CAMPAIGN, self-only: whether the one-shot comeback bonus M€ of this
  // mission has already been received (the «БОНУС КАМПАНИИ» deployment
  // press). Lets the in-game campaign overview state «Получен» honestly
  // instead of guessing from the setup chain. Undefined outside campaigns.
  campaignBonusGranted?: boolean;
  // CAMPAIGN «ТЕНДЕРЫ», self-only: the preludes carried from the previous
  // mission («Продление программы») — face-up beside the carried projects.
  campaignCarriedPreludes?: ReadonlyArray<CardModel>;
  // CAMPAIGN «ТЕНДЕРЫ», self-only: the tenders this player brought into the
  // finale with their status (held / executed / cashed) — the start's
  // «НАСЛЕДИЕ › ТЕНДЕРЫ» page and the compensation row read it.
  campaignTenders?: ReadonlyArray<{instance: string, id: string, status: 'held' | 'executed' | 'cashed'}>;
  /**
   * CAMPAIGN: the lineage this mission DEPLOYS for the viewer — the contract's grant, or the one a «Реструктуризация»
   * rewrote during the finale's start (`campaignLineageOverride`). The start scene's shelf, overview and money mirror
   * read THIS, never the frozen grant alone. Undefined outside campaigns.
   */
  campaignLineage?: ReadonlyArray<CardName>;
  preludeCardsInHand: ReadonlyArray<CardModel>;
  // Corporations whose MANDATORY first action this player still owes (server's
  // `pendingInitialActions`, projected to names). Self-only — corp identity is
  // already public via the tableau, so this leaks nothing; it only signals WHEN
  // the start-of-game corp action is still outstanding. Drives the Start Game
  // Flow modal's corp area + its final "begin the game" gate.
  pendingInitialActions: ReadonlyArray<CardName>;
  /**
   * Self-only: the start's bought cards are NOT PAID yet — the deferred «Оплатить» beat stands queued behind the
   * corporation's own effects (a solo table's colony pick comes first). The start's pre-payment window reads it, so
   * the bought cards stay withheld from the hand until the bill is paid. Absent = nothing owed (or a reloaded game —
   * the live prompt alone then).
   */
  cardPaymentOwed?: {megacredits: number, cards: number};
  thisPlayer: PublicPlayerModel;
  /**
   * Self-only: EVERYTHING the seat has gained on each row of its rail (`stock:plants`, `production:heat`, `stock:rating`,
   * `card-resource:floater` — the console's own row keys) since the server loaded the game; a loss takes nothing off it, a row that gained nothing
   * is absent. Two views' difference is what was paid between them: the console holds what its scenes show to it
   * (`resourceTransfer/railTruth.ts`).
   */
  railGains?: Readonly<Record<string, number>>;
  waitingFor: PlayerInputModel | undefined;
  // Self-only, transient: a STAGED placement whose pre-picked cell is PARKED
  // server-side behind an interloper prompt (a threshold bonus ocean jumped
  // the queue ahead of the card's own placement — see
  // `server/inputs/deferredInputBatch.ts`). The client reads it to tell
  // «committed, cell reserved, one more prompt first» from «the tail was
  // dropped — the placement will be re-asked live», and an F5 mid-chain
  // re-derives the same fact. Absent in the common case.
  // `movedFrom` — the pin is a MOVE (TR14): the cell the city leaves, so the
  // client holds BOTH cells and plays one relocation when the pin lands.
  stagedPlacementPending?: {card: CardName, spaceId: SpaceId, movedFrom?: SpaceId};
  // Self-only, transient: how many pre-collected answers of the player's last batch the server still holds PARKED
  // behind another question (`server/inputs/deferredInputBatch.ts`). The client's «re-asked» witness forgets a batch
  // whose answers have all landed (`preselectWitness.checkPreselectReask`). Absent = none parked.
  preselectParked?: number;
  // …and WHAT they answer (`PreselectRole`, in the order they wait): a promise the client made of one — the Venus bonus
  // flown off its cell — is kept by the response that applies it, never by the commit's while it waits here (#401).
  preselectParkedRoles?: ReadonlyArray<PreselectRole>;
  // …and which of the batch's answers have LANDED on their own question (their addresses): a card that asks the same thing twice — Olympus
  // Conference, once a science tag — asks a new question the second time, never the answered one again. Absent = none.
  preselectLanded?: ReadonlyArray<PreselectAddress>;
  // Batches of cards the player just drew via an in-game effect / tile bonus,
  // awaiting the player's "take" acknowledgement in the reveal modal. Empty in
  // the common case. See CardDrawRevealModel.
  cardDrawReveals: ReadonlyArray<CardDrawRevealModel>;
  // The result of the player's most recent REVEAL / DECK-CHECK action (SearchFor-
  // Life / AsteroidDeflectionSystem) — the revealed card + whether the condition
  // fired + the reward. Self-only, transient (cleared on the next action). Drives
  // the premium reveal-result overlay. Absent in the common case. See RevealResultModel.
  lastReveal?: RevealResultModel;
  // Self-only, transient (cleared on the next input): the energy→heat conversion
  // that just happened during this player's production phase ("all energy turns
  // into heat at the end of the generation", or the Supercapacitors chosen
  // amount). Drives the premium paired "Energy −X → Heat +X" transition
  // animation. Absent whenever no energy was converted. See EnergyHeatConversionModel.
  energyHeatConversion?: EnergyHeatConversionModel;
  // Self-only, transient (cleared on the next input): the RECORD of the production
  // phase that just paid this player — the income per resource, the rating's M€,
  // the energy converted (TR61 — «ДОХОД — СОБЫТИЕ»). The console's generation
  // scene plays it; nothing on the client derives income from a diff. Absent
  // outside the window between the phase and the player's next input. See
  // ProductionIncomeModel.
  productionIncome?: ProductionIncomeModel;
  // Self-only, transient (cleared on the next input): the ocean-adjacency M€ the
  // player just earned by placing a tile next to oceans, broken down to the
  // PAYING neighbour spaces. The rule is applied server-side; this only names
  // the sources so the premium placement scene can materialize one M€ coin per
  // triggered ocean instead of re-deriving board adjacency client-side. Absent
  // whenever a placement earned no ocean bonus. See OceanAdjacencyBonusModel.
  lastOceanBonus?: OceanAdjacencyBonusModel;
  // Self-only, transient (cleared on the next input): what the ENACTED LAW paid
  // on this placement over and above the engine's own bonuses (Development Craze
  // repeats them, Forestry Support introduces a greenery adjacency). The premium
  // placement scene plays it as its OWN wave from the same cell; nothing is
  // re-derived. Absent unless a passive paid. See PlacementLawPayoutModel.
  lastPlacementLawPayout?: PlacementLawPayoutModel;
  // Self-only, transient (cleared on the next input): what a TILE MOVE paid
  // beyond the cell — the move's own rating and what the table answered it with
  // (TR39 Canyon Carving: +1 TR, the Greens' M€). The premium scene holds both
  // to the landing and pays them in the engine's order; nothing is re-derived.
  // Absent unless a move paid a rating. See TileMoveRewardModel.
  lastTileMoveReward?: TileMoveRewardModel;
  // Self-only, transient (cleared on the next input): the start-of-game setup the
  // corporation just applied — its starting bonuses + the M€ paid for the bought
  // project cards, over the pre-corp baseline. Drives the premium start flow's
  // explicit "apply corporation" / "pay for cards" reveal stages (delta chips on
  // the left panel). Present only on the ceremony view of generation 1. See
  // StartingSetupModel.
  startingSetup?: StartingSetupModel;
  // Self-only, transient: the atomic reward manifest of this player's most
  // recent colony trade — trade income at the PRE-reset track position, the
  // per-cube colony bonuses + recipients, and the track positions before /
  // after the reset. Persists until the next trade overwrites it; the client
  // de-duplicates by tradeId and only ever plays a trade it armed itself at
  // its own confirm press. Drives the console premium trade orchestration.
  // See ColonyTradeManifestModel.
  colonyTradeManifest?: ColonyTradeManifestModel;
  // Self-only: what claiming a milestone / funding the NEXT award costs THIS
  // player right now — the engine's own `milestoneCost()` / `awardFundingCost()`,
  // so every rule that moves them is already applied (Van Allen and Nirgal
  // Enterprises make them free, Staged Protests adds 8, and the award price
  // climbs 8 → 14 → 20 with each funding). The UI must never re-derive a price
  // from constants: it would go on offering a stale number the server refuses.
  maCosts?: MaCostsModel;
}

/** The live claim/fund prices for the viewer (see `PlayerViewModel.maCosts`). */
export type MaCostsModel = {
  milestone: number;
  award: number;
  /**
   * PC01 · GO — THE PRICE NAMES ITS CAUSE: the table's price as if nothing waived it (`printed`) and the card that made
   * the price 0 (`waiver` — Nirgal Enterprises for both kinds, Van Allen for a claim), both off the engine's ONE price
   * function (`Player.maPriceOf`). Published only beside a waiver; the console never derives `printed` from constants.
   */
  printed?: {milestone: number; award: number};
  waiver?: {milestone?: CardName; award?: CardName};
  /**
   * THE BILL THE CLAIM / THE FUNDING WILL ASK (PL-1622 — Helion's heat, Stormcraft's floaters): per milestone / award
   * name not yet taken, the very `SelectPayment` the engine's deferred bill would raise
   * (`Player.milestonePayment` / `awardPayment` — ONE builder, `previewPaymentModel`), its `choiceContext` naming the
   * claim so the console's batch answer is ADDRESSED to it. Absent for a name the player can only pay in M€ (the bill
   * then never asks — it is paid silently). The console stands it as «› ОПЛАТА» inside the detail stage.
   */
  payments?: Record<string, SelectPaymentModel>;
};

/** The distinguishable cross-phase prompt kinds a seat's chip names (see `PublicPlayerModel.waitingForKind`). */
export type WaitingForKind = 'globalsupport' | 'delegate' | 'finalgreenery' | 'sitting';
