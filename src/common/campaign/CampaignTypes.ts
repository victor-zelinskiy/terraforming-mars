// Campaign mode — shared domain types (docs/CAMPAIGN_MODE_ARCHITECTURE.md).
//
// A campaign is a server-authoritative document linking 4 mission games with a
// frozen roster/settings, a generated board route, corporation lineages, titles
// (Титулы), next-mission bonus M€ and the per-seat project-card carryover
// («Наследие проектов»). Ordinary games never reference any of this.
//
// Everything here is data-shaped: no runtime logic bound to either side.

import {CardName} from '../cards/CardName';
import {Tag} from '../cards/Tag';
import {Color} from '../Color';
import {DifficultyLevel, MarsBotCorpId} from '../automa/AutomaTypes';
import {GameId} from '../Types';

/**
 * The DEFAULT length of a campaign route. The creator may choose any length of
 * `CAMPAIGN_MISSION_COUNTS`; the LAST mission is always the finale (titles and
 * corporations count into its VP). Everything downstream reads the route's
 * own `missions.length`, never this constant.
 */
export const CAMPAIGN_MISSION_COUNT = 4;
/** The lengths a campaign may be created with — 3 is the floor (two missions to earn titles, then the finale). */
export const CAMPAIGN_MISSION_COUNTS = [3, 4, 5, 6] as const;
export type CampaignMissionCount = typeof CAMPAIGN_MISSION_COUNTS[number];

export function isCampaignMissionCount(value: unknown): value is CampaignMissionCount {
  return typeof value === 'number' && (CAMPAIGN_MISSION_COUNTS as ReadonlyArray<number>).includes(value);
}
/** 2 (2026-11-07): the route is a WEIGHTED draw with a finale favourite (`campaignRoute.ts`); 1 was a plain shuffle. */
export const CAMPAIGN_GENERATOR_VERSION = 2;
/**
 * The DEFAULT carry limit of a human seat. The limit itself is a variable of the
 * seat (`CarryoverSeatState.limit`, written by the server's `carryoverLimitFor`);
 * this constant is that function's default and is never read by the client.
 */
export const CARRYOVER_MAX_CARDS = 2;
/**
 * The campaign merge follows the Merger prelude's own rule («Then pay
 * 42 M€») — just without the card. MIRRORS `Merger.mergerCost` (a server
 * card file the client cannot import); a guard spec pins the two together.
 */
export const CAMPAIGN_MERGE_COST = 42;

/**
 * «Pharmacy Union»: what ONE microbe tag played under it takes from its owner — «add a disease here and lose 4 M€».
 * MIRRORS the card (a server card file the client cannot import); the deployment's guard spec pins the two together
 * (`tests/campaign/CampaignMissionSetup.spec.ts` — the capital at the hand's bill IS the opening's purse).
 */
export const CAMPAIGN_PHARMACY_UNION_DISEASE_MC = 4;

/**
 * WHAT A COMPANY'S OWN DEPLOYMENT TAKES FROM ITS M€ before the starting hand's bill (#281) — the one term of the
 * opening's purse a corporation's printed starting M€ does not say. `company` in DEPLOYMENT order (the lineage, then
 * the pick). «Pharmacy Union» reacts to every microbe tag played once it stands on the table, its OWN two included
 * («incl. this»): 4 M€ for each — so a Union-led company holds 8 M€ less at the bill than its printed money, and every
 * microbe corporation merged after it 4 more. The SERVER's purse (`campaignStartingBudget`) and the start wizard's
 * (`campaignWizardExtra`) both subtract it, so neither promises a hand the bill cannot take.
 * (Effects that ADD money on a corporation's play — Splice, Sagitta Frontier Services — are deliberately not counted:
 * the purse may be smaller than the capital, never larger.)
 */
export function campaignDeploymentLosses(company: ReadonlyArray<{name: CardName, tags: ReadonlyArray<Tag>}>): number {
  const union = company.findIndex((corp) => corp.name === CardName.PHARMACY_UNION);
  if (union < 0) {
    return 0;
  }
  let microbeTags = 0;
  for (const corp of company.slice(union)) {
    microbeTags += corp.tags.filter((tag) => tag === Tag.MICROBE).length;
  }
  return microbeTags * CAMPAIGN_PHARMACY_UNION_DISEASE_MC;
}

/**
 * The finale deploys a company of THREE corporations. A route whose lineage is shorter when the finale comes — the
 * three-mission campaign grows only two — DRAFTS the third at the finale's start (the ordinary corporation step,
 * merged by the Merger rule like every pick); a longer route deploys what it grew (the owner, 2026-11-07: «3
 * корпорации — тот набор, который нужен»).
 */
export const CAMPAIGN_FINALE_CORPORATIONS = 3;
export function campaignFinalePicksCorporation(lineageLength: number): boolean {
  return lineageLength < CAMPAIGN_FINALE_CORPORATIONS;
}

export type CampaignPhase =
  | 'generated'     // route exists, mission 1 not launched
  | 'missionActive' // missions[pointer] has a live game without a committed result
  | 'interlude'     // missions[pointer-1] committed, next slot not launched
  | 'finished'      // final mission committed; champion(s) recorded
  | 'abandoned';    // explicit cancel (soft delete; mission games untouched)

export type TitleName = 'governor' | 'administrator' | 'prefect';

export type TitleEntry = {
  missionSlot: number;
  title: TitleName;
  /** Copied from the config table at commit time — later tuning never rewrites history. */
  titlePoints: number;
};

/**
 * A rolled condition of ONE mission slot — the roguelike layer of the route
 * (`missionModifiers.ts`). Generated with the route, frozen with it, shown on
 * the map before the mission is played. Never rendered when empty.
 */
export type MissionModifierId = 'randomMA' | 'shuffleMap';
export type MissionModifier = {id: MissionModifierId};

export type CampaignSeatKind = 'human' | 'bot';

/**
 * The immutable seat of one participant, fixed for the whole campaign.
 * `seat` (the array index) is THE stable identity key for every progression
 * artefact (lineage, titles, bonuses, carryover). Color is presentational;
 * the display name is used only for join/viewer resolution.
 */
export type CampaignSeat = {
  seat: number;
  kind: CampaignSeatKind;
  name: string;
  color: Color;
  trBoost: number;
  botDifficulty?: DifficultyLevel;
};

export type MissionStanding = {
  seat: number;
  /** 1-based; full ties share the better place (competition ranking). */
  place: number;
  score: number;
  /** The tie-break metric, snapshotted at commit. */
  megaCredits: number;
  /** Corporations in play order at mission end (bot: its corp id rendered separately). */
  corporations: ReadonlyArray<CardName>;
  /** Other seats sharing this place ([] normally). */
  tiedWith: ReadonlyArray<number>;
  /**
   * The BOT's portfolio at that mission's end — its holdings and the VP their
   * dividends paid (already inside `score`). Absent for humans and for a bot
   * that held nothing (mission 1, a pre-portfolio campaign).
   */
  dividends?: {holdings: ReadonlyArray<MarsBotCorpId>, vp: number};
};

export type MissionResult = {
  gameId: GameId;
  committedAtMs: number;
  /** Rollback-invalidation fingerprint (see the rollback guard). */
  gameLastSaveId: number;
  gameUndoCount: number;
  generations: number;
  standings: ReadonlyArray<MissionStanding>;
  titles: ReadonlyArray<{seat: number} & TitleEntry>;
  /** Bonus M€ to apply in the NEXT mission (empty after the final mission). */
  bonuses: ReadonlyArray<{seat: number; megaCredits: number}>;
  /** Final mission only. Full ties share the championship — never a single forced seat. */
  championSeats?: ReadonlyArray<number>;
};

export type CarryoverStatus = 'pending' | 'confirmed';

/** Derived per-slot presentation state. */
export type MissionSlotState = 'locked' | 'ready' | 'active' | 'committed';

export type CampaignProgression = {
  /** seat → corporations in acquisition order (humans only). */
  lineages: Record<number, ReadonlyArray<CardName>>;
  /** Fixed after mission 1 — the bot's PRIMARY, the one corporation whose boxes it plays. */
  botCorporation?: MarsBotCorpId;
  /** The bot's HOLDINGS (missions 2 and 3), dividend only. Absent on a pre-portfolio campaign. */
  botHoldings?: ReadonlyArray<MarsBotCorpId>;
  /** Flattened title ledger across committed missions. */
  titles: ReadonlyArray<{seat: number} & TitleEntry>;
};
