/*
 * WHOLE CAMPAIGNS (FREEZE ZERO, stage 5): the creator's one choice the config space can't draw, since a campaign is a
 * chain of games the CAMPAIGN makes — its route, the corporations each mission adds, the bonuses, the bot's holdings,
 * the tenders won at each table, the cards carried to the next. `playCampaign(seed)` plays one whole: created by the
 * real `CampaignManager` (over an in-memory database), each mission launched, played to its end by the fuzz — every
 * judge of `runFuzzGame`, reload and the seat's whole view with it — and what stands between two missions chosen at
 * random by the rules (a bid, a tender activated, the cards carried over), refused or taken by the manager itself.
 *
 * Judged of the campaign itself, each a class of its own:
 *   · `K-launch` — a mission that is not blocked does not launch;
 *   · `K-uncommitted` — a mission that is over never reaches the campaign's chronicle;
 *   · `K-choice` — a choice open to a seat stays open (no lawful one was found for it);
 *   · `K-throw` — the manager threw a program's error, not a refusal;
 *   · `K-restart` — the campaign loaded by a fresh server is not the one the old one had;
 *   · `K-unfinished` — a campaign whose last mission is committed is not finished.
 * A refusal in the manager's own words is the rules speaking: it is counted (`refusals`), never a class.
 */
import {NewGameConfig} from '../../src/common/game/NewGameConfig';
import {AutomaOptions} from '../../src/common/automa/AutomaTypes';
import {CAMPAIGN_MISSION_COUNTS} from '../../src/common/campaign/CampaignTypes';
import {CAMPAIGN_MODIFIER_CHANCES} from '../../src/common/campaign/missionModifiers';
import {biddingOpenCards, biddingTurnSeat, CampaignTenderOffer, tenderDef} from '../../src/common/campaign/tenders';
import {Color, PLAYER_COLORS} from '../../src/common/Color';
import {RandomMAOptionType} from '../../src/common/ma/RandomMAOptionType';
import {Phase} from '../../src/common/Phase';
import {Clock} from '../../src/common/Timer';
import {CampaignId, GameId} from '../../src/common/Types';
import {SeededRandom} from '../../src/common/utils/Random';
import {CampaignCreateOptions, CampaignManager, carryoverLimitWithTenders} from '../../src/server/campaign/CampaignManager';
import {SerializedCampaign} from '../../src/server/campaign/Campaign';
import {GameLoader} from '../../src/server/database/GameLoader';
import {IGame} from '../../src/server/IGame';
import {InMemoryDatabase} from '../testing/InMemoryDatabase';
import {restoreTestDatabase, restoreTestGameLoader, setTestDatabase, setTestGameLoader} from '../testing/setup';
import {firstDifference, FuzzConfig, fuzzConfig, FuzzGameOptions, FuzzHooks, FuzzResult, runFuzzGame} from './engineFuzz';

export type CampaignViolation = {key: string, invariant: string, what: string, mission: number};
export type CampaignResult = {
  seed: number;
  /** The campaign's table and options, as it was created. */
  humans: number;
  options: CampaignCreateOptions & {automa: boolean, turmoilRedux: boolean};
  missions: Array<FuzzResult>;
  finished: boolean;
  /** The campaign was refused when it was made (the manager's own words are in `refusals`): nothing was played. */
  refused?: boolean;
  /** What stood between missions: bids taken, tenders activated, cards and preludes carried, restarts of the server. */
  choices: {bids: number, tenders: number, cards: number, preludes: number, restarts: number};
  refusals: Record<string, number>;
  violations: Array<CampaignViolation>;
};

/** An error of the program, not of the rules: the manager refuses in an Error's own words. */
function threw(err: unknown): boolean {
  return err instanceof TypeError || err instanceof RangeError || err instanceof ReferenceError;
}

/** The campaign's game, from the fuzz's own draw of a table: what the creator sends of it. */
function gameConfig(table: FuzzConfig): NewGameConfig {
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
 * An in-memory database that keeps no results of a finished game (the statistics are the product's, not the rules') and
 * PURGES NONE OF ITS GAMES: the product's purge takes old ones, and never a mission of a campaign that goes on — the
 * in-memory one took every game there was, at the end of every mission.
 */
class CampaignDatabase extends InMemoryDatabase {
  public override saveGameResults(): void {
  }
  public override purgeUnfinishedGames(): Promise<Array<GameId>> {
    return Promise.resolve([]);
  }
}

/** A server that has just started: its games and its campaigns are what the database keeps, and nothing else. */
function startServer(): CampaignManager {
  setTestGameLoader(GameLoader.newTestInstance({sleepMillis: 0, evictMillis: 0, idleMillis: 0, sweep: 'manual'}, new Clock()));
  CampaignManager.resetForTesting();
  return CampaignManager.getInstance();
}

const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
};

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

/**
 * A MOMENT of a campaign, by its name: `b<n>` — the n-th look between two missions (before a launch, after every choice of a seat);
 * `m<mission>:<answer>` — inside a mission, after that answer (`campaignAtlas.ts` keeps the places of what it wants to see again).
 */
export type CampaignMoment = {at: string, manager: CampaignManager, document: SerializedCampaign, mission: number, game?: IGame};
export type CampaignLimits = {
  maxSteps?: number, reload?: number, viewEvery?: number,
  look?: (moment: CampaignMoment) => void,
  /** Stop at this moment and LEAVE THE WORLD STANDING: its database, its games, its manager are what a server then serves. */
  stand?: string,
};

/** Leave the world a stopped campaign stands in (`CampaignLimits.stand`). */
export function leaveCampaign(): void {
  CampaignManager.resetForTesting();
  restoreTestGameLoader();
  restoreTestDatabase();
}

/** (`viewEvery` — as a game's own (`FuzzConfig`): the seat's whole view is built before every answer, unless the run asks for less.) */
export async function playCampaign(seed: number, limits: CampaignLimits = {}): Promise<CampaignResult> {
  const {table, options, rng} = campaignDraw(seed, limits.maxSteps ?? 4000, limits.viewEvery ?? 1);
  const choose = <T>(list: ReadonlyArray<T>): T => list[rng.nextInt(list.length)];
  const out: CampaignResult = {
    seed, humans: table.humans,
    options: {...options, automa: table.options.automa !== undefined, turmoilRedux: table.options.turmoilReduxExpansion === true},
    missions: [], finished: false, choices: {bids: 0, tenders: 0, cards: 0, preludes: 0, restarts: 0}, refusals: {}, violations: [],
  };
  const violate = (invariant: string, mission: number, what: string, parts: ReadonlyArray<string> = []) => {
    out.violations.push({key: [invariant, ...parts].join('|'), invariant, what, mission});
  };
  /** A choice of a seat, taken by the manager or refused in its own words; what it threw otherwise is a class. */
  const take = async (what: string, mission: number, choice: () => Promise<unknown>): Promise<boolean> => {
    try {
      await choice();
      return true;
    } catch (err) {
      const error = err as Error;
      if (threw(err)) {
        violate('K-throw', mission, `${what}: ${error.name}: ${error.message}`, [what, error.name]);
      } else {
        const refusal = `${what}: ${error.message.replace(/\d+/g, '#')}`;
        out.refusals[refusal] = (out.refusals[refusal] ?? 0) + 1;
      }
      return false;
    }
  };

  let standing = false;
  setTestDatabase(new CampaignDatabase());
  const realRandom = Math.random;
  Math.random = () => rng.next();
  try {
    let manager = startServer();
    const id: CampaignId = CampaignManager.campaignIdForKey(`fuzz-campaign-${seed}`);
    // (A campaign can be refused before it begins: a long route needs more corporations than a table with few
    // expansions has. The creator is told why; there is nothing to play.)
    if (!await take('the creation', 0, () => manager.createCampaign(`fuzz-campaign-${seed}`, gameConfig(table), options))) {
      out.refused = true;
      return out;
    }

    /** The campaign's document as it stands. */
    const campaign = async (): Promise<SerializedCampaign> => {
      const loaded = await manager.load(id);
      if (loaded === undefined) {
        throw new Error(`campaign ${id} is gone`);
      }
      return loaded;
    };
    /** A seat's bearer between missions is its player in the mission before. */
    const bearerOf = (document: SerializedCampaign, seat: number) => {
      const source = document.missions[document.pointer - 1];
      return source?.playerIds?.[seat];
    };

    let looks = 0;
    /** A look between two missions; true — this is where the campaign is to stand. */
    const between = async (mission: number): Promise<boolean> => {
      if (limits.look === undefined && limits.stand === undefined) {
        return false;
      }
      const at = `b${looks++}`;
      limits.look?.({at, manager, document: await campaign(), mission});
      standing = limits.stand === at;
      return standing;
    };

    const missions = (await campaign()).missions.length;
    for (let mission = 0; mission < missions; mission++) {
      let document = await campaign();
      if (await between(mission)) {
        return out;
      }
      // ── THE CHOICES BETWEEN MISSIONS ─────────────────────────────────────────────────────────────────────────────
      for (let step = 0; mission > 0 && step < 40; step++) {
        document = await campaign();
        const bidding = document.bidding;
        if (bidding === undefined || bidding.done) {
          break;
        }
        const turn = biddingTurnSeat(bidding);
        const open = biddingOpenCards(bidding);
        const bearer = turn === undefined ? undefined : bearerOf(document, turn);
        if (turn === undefined || bearer === undefined || open.length === 0) {
          violate('K-choice', mission, `the bidding of mission ${bidding.sourceSlot + 1} waits for seat ${turn} with ${open.length} card(s) on the table`, ['bidding']);
          break;
        }
        // (A legacy tender is seldom on the table, and the only kind that is ACTIVATED between missions: where one lies,
        // every other bid is for it.)
        const legacy = open.filter((card) => tenderDef(card.id).window === 'legacy');
        const bid = choose(legacy.length > 0 && rng.next() < 0.5 ? legacy : open);
        if (!await take('a bid', mission, () => manager.submitBid(id, bearer, bid.instance))) {
          break;
        }
        out.choices.bids++;
        if (await between(mission)) {
          return out;
        }
      }
      document = await campaign();
      if (document.carryover !== undefined) {
        const {sourceSlot, bySeat} = document.carryover;
        for (const seat of Object.keys(bySeat).map(Number)) {
          const bearer = bearerOf(document, seat);
          const state = bySeat[seat];
          if (bearer === undefined || state.status === 'confirmed') {
            continue;
          }
          for (const tender of (document.progression.tenders?.[seat] ?? []).filter((held) => held.status === 'held')) {
            if (rng.next() < 0.5 && await take('a tender', mission, () => manager.executeLegacyTender(id, bearer, tender.instance))) {
              out.choices.tenders++;
            }
          }
          const hand = document.missions[sourceSlot].finalHands?.[seat] ?? [];
          const preludes = document.missions[sourceSlot].finalPreludes?.[seat] ?? [];
          let carried = false;
          for (let attempt = 0; attempt < 4 && !carried; attempt++) {
            const now = await campaign();
            const limit = carryoverLimitWithTenders(now, seat, now.carryover!.bySeat[seat], sourceSlot);
            // (None is a lawful choice too; most players carry something.)
            const most = Math.min(limit, hand.length);
            const cards = some(rng, hand, most > 0 && rng.next() < 0.75 ? 1 + rng.nextInt(most) : 0);
            // (A prelude is carried only by its own tender: the manager says how many, so a refused one is left.)
            const prelude = attempt === 0 && preludes.length > 0 && rng.next() < 0.5 ? [choose(preludes)] : [];
            carried = await take('the cards carried over', mission, () => manager.submitCarryover(id, bearer, cards, prelude));
            if (carried) {
              out.choices.cards += cards.length;
              out.choices.preludes += prelude.length;
            }
          }
          if (!carried) {
            violate('K-choice', mission, `seat ${seat} can't carry its cards over: none of four choices was taken`, ['carryover']);
          }
          if (await between(mission)) {
            return out;
          }
        }
      }

      // ── A SERVER RESTARTED BETWEEN MISSIONS has the campaign the old one had ─────────────────────────────────────
      document = await campaign();
      const before = JSON.stringify(document);
      manager = startServer();
      const restarted = await campaign();
      out.choices.restarts++;
      if (JSON.stringify(restarted) !== before) {
        const where = firstDifference(JSON.parse(before), JSON.parse(JSON.stringify(restarted)));
        violate('K-restart', mission, `the campaign parts at «${where?.path}»: ${where?.live} → ${where?.loaded}`, [where?.path ?? '?']);
      }

      // ── THE MISSION ──────────────────────────────────────────────────────────────────────────────────────────────
      const blockers = manager.launchBlockersOf(restarted);
      if (blockers.length > 0) {
        violate('K-launch', mission, `mission ${mission + 1} is blocked with every choice made: ${blockers.join(' · ')}`, [blockers[0]]);
        break;
      }
      let game: IGame | undefined;
      const launched = await take('the launch', mission, async () => {
        const {gameId} = await manager.launchMission(id, 'Seat 1');
        game = await GameLoader.getInstance().getGame(gameId);
      });
      if (!launched || game === undefined) {
        if (!out.violations.some((violation) => violation.invariant === 'K-throw')) {
          violate('K-launch', mission, `mission ${mission + 1} is launchable and was refused: ${Object.keys(out.refusals).filter((refusal) => refusal.startsWith('the launch')).join(' · ')}`, ['refused']);
        }
        break;
      }
      const missionGame: IGame = game;
      const hooks: FuzzHooks = {
        game: () => missionGame,
        ...((limits.reload ?? 0) > 0 ? {reload: {every: limits.reload!}} : {}),
        ...(limits.look === undefined ? {} : {afterAnswer: (played: IGame, step: number) => limits.look?.({at: `m${mission}:${step}`, manager, document, mission, game: played})}),
      };
      const stop = limits.stand?.startsWith(`m${mission}:`) === true ? Number(limits.stand.slice(limits.stand.indexOf(':') + 1)) : undefined;
      // (The answers of each mission come out of a stream of its own — and the table's options are the ones it was made with.)
      const result = runFuzzGame({
        ...table, options: missionGame.gameOptions as FuzzGameOptions, answerSeed: rng.next(), processSeed: rng.next(), ...(stop === undefined ? {} : {maxSteps: stop + 1}),
      }, hooks);
      out.missions.push(result);
      if (stop !== undefined) {
        standing = true;
        return out;
      }
      if (missionGame.phase !== Phase.END) {
        break;
      }
      // (The result is committed behind the game's end; a load of the campaign commits it too, when nothing did.)
      for (let tick = 0; tick < 25; tick++) {
        await settle();
        const now = await campaign();
        if (now.missions[mission]?.result !== undefined) {
          break;
        }
      }
      document = await campaign();
      if (document.missions[mission]?.result === undefined) {
        violate('K-uncommitted', mission, `mission ${mission + 1} is over and its result never reached the campaign — phase ${document.phase}`, [document.phase]);
        break;
      }
      if (mission === document.missions.length - 1 && document.phase !== 'finished') {
        violate('K-unfinished', mission, `the last mission is committed and the campaign is ${document.phase}`, [document.phase]);
      }
      out.finished = document.phase === 'finished';
    }
    await between(missions);
    return out;
  } finally {
    Math.random = realRandom;
    if (!standing) {
      leaveCampaign();
    }
  }
}

function some<T>(rng: SeededRandom, list: ReadonlyArray<T>, count: number): Array<T> {
  const rest = [...list];
  const out: Array<T> = [];
  while (rest.length > 0 && out.length < count) {
    out.push(...rest.splice(rng.nextInt(rest.length), 1));
  }
  return out;
}
