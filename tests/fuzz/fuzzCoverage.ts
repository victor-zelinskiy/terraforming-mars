/*
 * WHAT THE ENGINE FUZZ HAS PLAYED, HELD AGAINST WHAT THERE IS (FREEZE ZERO, stage 5 — PLAN.md §8).
 *
 * «Zero violations in two million answers» says nothing of a card no game ever played. Each AXIS here has a
 * DENOMINATOR read off the game's own code — its manifests, its catalogue, its registries, never a list kept beside
 * them — and each game says what of it was really played: a project ON A TABLE, a law ENACTED, a colony BUILT ON, a
 * milestone CLAIMED. Dealt, offered or drawn is not played.
 */
import {BoardName} from '../../src/common/boards/BoardName';
import {MARS_BOT_CORP_IDS} from '../../src/common/automa/AutomaTypes';
import {CardType} from '../../src/common/cards/CardType';
import {PREMIUM_SCOPE_MODULES} from '../../src/common/cards/premiumScope';
import {RandomMAOptionType} from '../../src/common/ma/RandomMAOptionType';
import {resolutionIdOf} from '../../src/common/parliament/ParliamentTypes';
import {IGame} from '../../src/server/IGame';
import {awardManifest} from '../../src/server/awards/Awards';
import {BASE_COLONIES_TILES, TURMOIL_REDUX_COLONIES_TILES} from '../../src/server/colonies/ColonyManifest';
import {DEFAULT_GAME_OPTIONS, GameOptions} from '../../src/server/game/GameOptions';
import {getCandidates} from '../../src/server/ma/MilestoneAwardSelector';
import {milestoneManifest} from '../../src/server/milestones/Milestones';
import {REDUX_RESOLUTION_CATALOG} from '../../src/server/parliament/resolutions/ResolutionCatalog';
import {SCOPE_CARDS} from '../testing/autopilotDeal';

export const FUZZ_AXES = [
  'projects', 'corporations', 'preludes', 'botCorporations', 'resolutions', 'colonies', 'milestones', 'awards', 'boards',
] as const;
export type FuzzAxis = typeof FUZZ_AXES[number];

/** Per axis: how often each name was played. */
export type FuzzPlayed = Record<FuzzAxis, Record<string, number>>;

export function nothingPlayed(): FuzzPlayed {
  return Object.fromEntries(FUZZ_AXES.map((axis) => [axis, {}])) as FuzzPlayed;
}

/**
 * The whole premium scope switched on — what the milestones and awards that need an expansion are read under. Both
 * spellings of it: the flags, and the `expansions` the compatibility of a milestone reads (`Game.newInstance` derives
 * one from the other). Read off the flags alone, seven of them were in no list — and games had played them.
 */
function wholeScope(turmoilReduxExpansion: boolean): GameOptions {
  const on: ReadonlySet<string> = new Set([...PREMIUM_SCOPE_MODULES.filter((module) => module !== 'turmoil' && module !== 'turmoilRedux'),
    ...(turmoilReduxExpansion ? ['turmoilRedux'] : [])]);
  return {
    ...DEFAULT_GAME_OPTIONS,
    corporateEra: true, promoCardsOption: true, venusNextExtension: true, coloniesExtension: true, preludeExtension: true,
    prelude2Expansion: true, aresExtension: true, deltaProjectExpansion: true, turmoilReduxExpansion,
    expansions: Object.fromEntries(Object.keys(DEFAULT_GAME_OPTIONS.expansions).map((name) => [name, on.has(name)])) as GameOptions['expansions'],
    randomMA: RandomMAOptionType.ALL,
  };
}

/** Every milestone and award a table of the scope can have: the random pool's, and every board's printed row. */
function goalsInScope(): {milestones: Array<string>, awards: Array<string>} {
  const milestones = new Set<string>();
  const awards = new Set<string>();
  for (const turmoilReduxExpansion of [true, false]) {
    const [poolMilestones, poolAwards] = getCandidates(wholeScope(turmoilReduxExpansion));
    poolMilestones.forEach((name) => milestones.add(name));
    poolAwards.forEach((name) => awards.add(name));
  }
  for (const board of Object.values(BoardName)) {
    milestoneManifest.boards[board].forEach((name) => milestones.add(name));
    awardManifest.boards[board].forEach((name) => awards.add(name));
  }
  milestoneManifest.expansions['venus']?.forEach((name) => milestones.add(name));
  awardManifest.expansions['venus']?.forEach((name) => awards.add(name));
  return {
    milestones: [...milestones].filter((name) => milestoneManifest.all[name as keyof typeof milestoneManifest.all].retired === undefined),
    awards: [...awards].filter((name) => awardManifest.all[name as keyof typeof awardManifest.all].retired === undefined),
  };
}

const GOALS = goalsInScope();

/** WHAT THERE IS to play, by axis — read off the game's code. */
export const DENOMINATORS: Readonly<Record<FuzzAxis, ReadonlyArray<string>>> = {
  projects: SCOPE_CARDS.projects.map((card) => card.name),
  corporations: SCOPE_CARDS.corporations.map((card) => card.name),
  preludes: SCOPE_CARDS.preludes.map((card) => card.name),
  botCorporations: [...MARS_BOT_CORP_IDS],
  resolutions: REDUX_RESOLUTION_CATALOG.all().filter((resolution) => resolution.copies > 0).map((resolution) => resolution.id),
  colonies: [...BASE_COLONIES_TILES, ...TURMOIL_REDUX_COLONIES_TILES].map((tile) => tile.colonyName),
  milestones: GOALS.milestones,
  awards: GOALS.awards,
  boards: Object.values(BoardName),
};

/** WHAT ONE GAME PLAYED, counted as it goes: the laws come and go, so they are looked at after every answer. */
export class GameContent {
  private readonly enacted = new Set<string>();

  public look(game: IGame): void {
    const enacted = game.parliament?.enacted;
    if (enacted !== undefined) {
      this.enacted.add(resolutionIdOf(enacted));
    }
  }

  /** The whole of it, once the game is over (or left where it stands). */
  public of(game: IGame): FuzzPlayed {
    const played = nothingPlayed();
    const add = (axis: FuzzAxis, name: string | undefined) => {
      if (name !== undefined) {
        played[axis][name] = (played[axis][name] ?? 0) + 1;
      }
    };
    for (const player of game.players.filter((seat) => !seat.isMarsBot)) {
      for (const card of player.tableau) {
        switch (card.type) {
        case CardType.CORPORATION:
          add('corporations', card.name);
          break;
        case CardType.PRELUDE:
          add('preludes', card.name);
          break;
        case CardType.EVENT:
        case CardType.ACTIVE:
        case CardType.AUTOMATED:
          add('projects', card.name);
          break;
        default:
          break;
        }
      }
    }
    add('botCorporations', game.automa?.corporation);
    this.enacted.forEach((id) => add('resolutions', id));
    game.colonies.filter((colony) => colony.colonies.length > 0).forEach((colony) => add('colonies', colony.name));
    game.claimedMilestones.forEach((claimed) => add('milestones', claimed.milestone.name));
    game.fundedAwards.forEach((funded) => add('awards', funded.award.name));
    add('boards', game.gameOptions.boardName);
    return played;
  }
}

/** Per axis: the names of the denominator nobody played, and what was played that is in no denominator. */
export function coverageOf(played: FuzzPlayed): Record<FuzzAxis, {of: number, covered: number, missing: Array<string>, outside: Array<string>}> {
  return Object.fromEntries(FUZZ_AXES.map((axis) => {
    const all = new Set(DENOMINATORS[axis]);
    const missing = DENOMINATORS[axis].filter((name) => played[axis][name] === undefined);
    const outside = Object.keys(played[axis]).filter((name) => !all.has(name));
    return [axis, {of: all.size, covered: all.size - missing.length, missing, outside}];
  })) as ReturnType<typeof coverageOf>;
}
