import {PlayerId} from '../common/Types';
import {PendingBonusGain} from '../common/BonusGain';
import {CardName} from '../common/cards/CardName';
import {PlayerTender} from '../common/campaign/tenders';
import {Color} from '../common/Color';
import {SerializedCard} from './SerializedCard';
import {SerializedTimer} from '../common/SerializedTimer';
import {AlliedParty} from '../common/turmoil/Types';
import {GlobalParameter} from '../common/GlobalParameter';
import {TRSourceEntry} from '../common/game/VictoryPointsBreakdown';
import {DiscordId} from './server/auth/discord';
import {UnderworldPlayerData} from '../common/underworld/UnderworldPlayerData';
import {DeltaProjectPlayerModel} from '../common/models/DeltaProjectPlayerModel';
import {ExternalDrawCause} from '../common/models/ExternalDrawPromptModel';
import {ResolutionId} from '../common/parliament/ParliamentTypes';

interface DeprecatedFields {
}

/** One external-draw intake awaiting the mandatory take — the serialized form
 *  of {@link import('./IPlayer').PendingCardIntake}. Absent field on old saves
 *  → no pending intakes. */
export interface SerializedCardIntake {
  id: number;
  count: number;
  cards: Array<CardName>;
  /**
   * WHO granted the draw (`ExternalDrawCause`). Absent on a save written
   * before the cause became data — the flat card fields below are then the
   * whole record and are read as the `card` cause.
   */
  cause?: ExternalDrawCause;
  effectCard?: CardName;
  effectCardOwner?: 'you' | 'initiator';
  initiator?: Color;
  triggerCard?: CardName;
}

export interface SerializedPlayer extends DeprecatedFields{
  actionsTakenThisGame: number;
  actionsTakenThisRound: number;
  availableActionsThisRound?: number;
  /** Card-granted bonus actions still owed (Head Start). Absent on saves made
   *  before bonus actions existed → 0. */
  bonusActions?: number;
  bonusActionsGranted?: number;
  bonusActionSource?: CardName;
  /** Gains whose timing the player chooses (Head Start). Absent → none. */
  pendingBonusGains?: Array<PendingBonusGain>;
  actionsThisGeneration: Array<CardName>;
  alliedParty: AlliedParty | undefined;
  autoPass: boolean;
  beginner: boolean;
  /** MarsBot (Automa) seat marker. Absent in ordinary saves → false. */
  isMarsBot?: boolean;
  canUseHeatAsMegaCredits: boolean;
  canUseTitaniumAsMegacredits: boolean;
  canUsePlantsAsMegaCredits: boolean;
  /**
   * The BASE buy-to-hand price (`Player.baseCardCost`) — 3 M€ or the
   * corporation's replacement. Permanent per-card modifiers are NOT stored
   * here: they are re-derived from the tableau by `Player.cardCost`, so a
   * reload can never apply one twice. Older saves wrote the same number (no
   * card modified it before), so they restore unchanged.
   */
  cardCost: number;
  cardDiscount: number;
  cardsInHand: Array<CardName>;
  /** External-draw intakes awaiting the mandatory take. Absent → none. */
  pendingCardIntakes?: Array<SerializedCardIntake>;
  ceoCardsInHand: Array<CardName>;
  colonyTradeDiscount: number;
  colonyTradeOffset: number;
  colonyVictoryPoints: number;
  color: Color;
  dealtCorporationCards: Array<CardName>;
  dealtCeoCards: Array<CardName>;
  dealtPreludeCards: Array<CardName>;
  dealtProjectCards: Array<CardName>;
  deltaProject?: DeltaProjectPlayerModel;
  draftedCards: Array<CardName>;
  /** The research deal waiting for its buy (`IPlayer.researchHand`); absent when empty and on older saves. */
  researchHand?: Array<CardName>;
  draftHand: Array<CardName>,
  energy: number;
  energyProduction: number;
  fleetSize: number;
  globalParameterSteps: Record<GlobalParameter, number>;
  handicap: number;
  hasIncreasedTerraformRatingThisGeneration: boolean;
  hasTurmoilScienceTagBonus: boolean;
  heat: number;
  heatProduction: number;
  id: PlayerId;
  jovianTagCount: number;
  lastCardPlayed?: CardName;
  /** The LAW's armed waiver (Turmoil Redux RX36 — `IPlayer.armedLawWaiver`); absent = nothing armed (and every older save). */
  armedLawWaiver?: ResolutionId;
  megaCreditProduction: number;
  megaCredits: number;
  name: string;
  needsToDraft: boolean | undefined;
  oceanBonus: number;
  pendingInitialActions: Array<CardName> | undefined;
  pickedCorporationCard: CardName | undefined;
  /** Campaign mode: immutable campaign seat index. Absent in ordinary saves. */
  campaignSeat?: number;
  /** Campaign mode: PRIVATE carried project cards. Absent in ordinary saves. */
  campaignCarriedCards?: Array<CardName>;
  /** Campaign mode: carried cards already granted to the hand. Absent → false. */
  campaignCarriedGranted?: boolean;
  campaignMergeFeesPaid?: number;
  /** Campaign mode: the merger fee carried to the next merge stage (#272). Absent → 0. */
  campaignMergeFeeOwed?: number;
  campaignBonusGranted?: boolean;
  /** Initial-cards selection completed (needed by the corp-less final mission). Absent → false. */
  initialCardSelectionDone?: boolean;
  // Campaign «Тендеры» — the finale only; every field absent in ordinary saves and on a titles campaign.
  campaignTenders?: Array<PlayerTender>;
  campaignTendersCompensated?: boolean;
  campaignCarriedPreludes?: Array<CardName>;
  campaignCarriedPreludesGranted?: boolean;
  campaignLineageOverride?: Array<CardName>;
  campaignStartingHandDiscount?: number;
  plantProduction: number;
  plants: number;
  plantsNeededForGreenery: number;
  plantTagCount: number;
  playedCards: Array<SerializedCard>;
  politicalAgendasActionUsedCount: number;
  preludeCardsInHand: Array<CardName>;
  preservationProgram: boolean;
  removedFromPlayCards: Array<CardName>;
  removingPlayers: Array<PlayerId>;
  scienceTagCount: number;
  standardProjectsThisGeneration: Array<CardName>;
  /** Fast mode's once-per-generation patent-sale cap. Absent on older saves. */
  patentSalesThisGeneration?: number;
  steel: number;
  steelProduction: number;
  steelValue: number;
  terraformRating: number;
  terraformRatingFromCards?: number;
  terraformRatingSources?: ReadonlyArray<TRSourceEntry>;
  timer: SerializedTimer;
  titanium: number;
  titaniumProduction: number;
  titaniumValue: number;
  totalDelegatesPlaced: number;
  tradesThisGeneration: number;
  trThisGeneration: number;
  turmoilPolicyActionUsed: boolean;
  underworldData: UnderworldPlayerData;
  victoryPointsByGeneration: Array<number>;
  user?: DiscordId;
  warmongerCards: number;
  withinDeflectionZone: boolean;
}
