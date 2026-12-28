/*
 * THE CAMPAIGN A SEED DRAWS — the table the creator would send and the campaign's own choices: pure, read by whoever plays it (the engine's fuzz —
 * `campaignFuzz.ts`; the pilot with a gamepad in its hands — `tests/client/bottle/campaignPilot.bottle.ts`).
 */
import {NewGameConfig} from '../../src/common/game/NewGameConfig';
import {AutomaOptions} from '../../src/common/automa/AutomaTypes';
import {CAMPAIGN_MISSION_COUNTS} from '../../src/common/campaign/CampaignTypes';
import {CAMPAIGN_MODIFIER_CHANCES} from '../../src/common/campaign/missionModifiers';
import {CampaignTenderOffer} from '../../src/common/campaign/tenders';
import {Color, PLAYER_COLORS} from '../../src/common/Color';
import {RandomMAOptionType} from '../../src/common/ma/RandomMAOptionType';
import {SeededRandom} from '../../src/common/utils/Random';
import {CampaignCreateOptions} from '../../src/server/campaign/CampaignManager';
import {FuzzConfig, fuzzConfig} from './engineFuzz';

/** The campaign's game, from the fuzz's own draw of a table: what the creator sends of it. */
export function campaignGameConfig(table: FuzzConfig): NewGameConfig {
  const options = table.options;
  const automa: AutomaOptions | undefined = options.automa;
  return {
    players: Array.from({length: table.humans}, (_, i) => ({
      name: `Seat ${i + 1}`, color: PLAYER_COLORS[i] as Color, beginner: false, handicap: table.handicaps?.[i] ?? 0, first: i === 0,
    })),
    expansions: {
      corpera: options.corporateEra === true, promo: options.promoCardsOption === true, venus: options.venusNextExtension === true,
      colonies: options.coloniesExtension === true, prelude: options.preludeExtension === true, prelude2: options.prelude2Expansion === true,
      turmoil: false, community: false, ares: options.aresExtension === true, moon: false, pathfinders: false, ceo: false,
      starwars: false, underworld: false, deltaProject: options.deltaProjectExpansion === true, turmoilRedux: options.turmoilReduxExpansion === true,
    },
    board: options.boardName, seed: table.gameSeed, randomFirstPlayer: false, clonedGamedId: undefined,
    undoOption: false, showTimers: false, fastModeOption: options.fastModeOption === true, showOtherPlayersVP: options.showOtherPlayersVP === true,
    testMode: options.testMode === true, aresExtremeVariant: false, politicalAgendasExtension: 'Standard',
    solarPhaseOption: options.solarPhaseOption === true, removeNegativeGlobalEventsOption: false, modularMA: false,
    draftVariant: options.draftVariant === true, initialDraft: false, preludeDraftVariant: false, ceosDraftVariant: false,
    startingCorporations: 2, shuffleMapOption: options.shuffleMapOption === true, randomMA: options.randomMA ?? RandomMAOptionType.NONE,
    includeFanMA: false, soloTR: false, customCorporationsList: [], bannedCards: [], includedCards: [], customColoniesList: [],
    customPreludes: [], requiresMoonTrackCompletion: false, requiresVenusTrackCompletion: false, moonStandardProjectVariant: false,
    moonStandardProjectVariant1: false, altVenusBoard: options.altVenusBoard === true, escapeVelocity: undefined, twoCorpsVariant: false,
    customCeos: [], startingCeos: 3, startingPreludes: 4, ...(automa === undefined ? {} : {automa: {...automa}}),
  };
}

/**
 * THE CAMPAIGN OF SEED `seed`: the table the creator would make (version 2) and the campaign's own choices. `rng` is
 * left where those ended, so the campaign is played on from it — what it draws later can't change what was drawn here.
 */
export function campaignDraw(seed: number, maxSteps: number = 4000, viewEvery: number = 1): {table: FuzzConfig, options: CampaignCreateOptions, rng: SeededRandom} {
  const table = fuzzConfig(seed, {space: 2, maxSteps, viewEvery});
  const rng = new SeededRandom((Math.imul(seed + 1, 2654435761) >>> 0) / 4294967296);
  const choose = <T>(list: ReadonlyArray<T>): T => list[rng.nextInt(list.length)];
  return {table, rng, options: {
    missionCount: choose(CAMPAIGN_MISSION_COUNTS),
    randomMAChance: choose(CAMPAIGN_MODIFIER_CHANCES), shuffleMapChance: choose(CAMPAIGN_MODIFIER_CHANCES),
    rewardMode: rng.next() < 0.5 ? 'tenders' : 'titles',
    tenderOffer: choose<CampaignTenderOffer>(['all', 'minusOne', 'minusTwo']),
  }};
}
