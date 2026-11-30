import {expect} from 'chai';
import type {PremiumCreateGameState, PremiumRules} from '../../src/client/components/create/premium/createGameState';
import {PREMIUM_EXPANSIONS} from '../../src/client/components/create/premium/createGameMeta';
import {defaultCreateGameModel} from '../../src/client/components/create/defaultCreateGameModel';
import {AUTOMA_SUPPORTED_BOARDS} from '../../src/common/automa/automaCompatibility';
import {BoardName} from '../../src/common/boards/BoardName';
import {RandomMAOptionType} from '../../src/common/ma/RandomMAOptionType';
import {CAMPAIGN_MISSION_COUNTS} from '../../src/common/campaign/CampaignTypes';
import {CAMPAIGN_MODIFIER_CHANCES} from '../../src/common/campaign/missionModifiers';
import {CampaignCreateOptions} from '../../src/server/campaign/CampaignManager';
import {campaignDraw} from './campaignFuzz';
import {FuzzConfig, fuzzConfig, FuzzGameOptions} from './engineFuzz';

/*
 * EVERY CHOICE OF THE PRODUCT'S OWN CREATOR IS DRAWN (FREEZE ZERO, stage 5). The config space of the fuzz was a list
 * beside the creator, and the two parted in silence: until 2026-11-30 no fuzz game had ever played random milestones
 * and awards or shuffled tiles — the two rules the creator turns ON by default, so the table most games are played on.
 *
 * THE LEDGER BELOW IS TYPED BY THE CREATOR'S OWN STATE: a new field there does not compile here until it is drawn, or
 * says why it is not. A row that says it is drawn is counted over the tables of version 2: every one of its values has
 * to come up.
 */
type Drawn = {
  /** The choice, read off the table. */
  of: (config: FuzzConfig) => unknown;
  /** Every value that has to come up. */
  values: ReadonlyArray<unknown>;
  /** Only the tables this choice exists on. */
  on?: (config: FuzzConfig) => boolean;
};
type Choice = Drawn | {why: string};

const marsBot = (config: FuzzConfig) => config.options.automa !== undefined;
const flag = (name: keyof FuzzGameOptions, on?: Drawn['on']): Drawn => ({
  of: (config) => config.options[name] === true, values: [true, false], ...(on === undefined ? {} : {on}),
});

/** A choice of a campaign, read off the campaigns these seeds play (`campaignDraw`). */
const campaign = (of: (options: CampaignCreateOptions) => unknown, values: ReadonlyArray<unknown>): Drawn => ({
  of: (config) => of(campaignDraw(config.seed).options), values,
});

const RULES: Record<keyof PremiumRules, Choice> = {
  draftVariant: flag('draftVariant'),
  randomMilestonesAwards: {of: (config) => config.options.randomMA, values: [RandomMAOptionType.ALL, RandomMAOptionType.NONE]},
  randomBoardTiles: flag('shuffleMapOption'),
  alternativeVenusBoard: flag('altVenusBoard', (config) => config.options.venusNextExtension === true),
  fastMode: flag('fastModeOption'),
  trBoostEnabled: {of: (config) => config.handicaps !== undefined, values: [true, false]},
  showOtherPlayersVP: flag('showOtherPlayersVP'),
  testMode: flag('testMode'),
};

const STATE: Record<Exclude<keyof PremiumCreateGameState, 'rules'>, Choice> = {
  sessionMode: {why: 'a game is what is drawn here, and a campaign is played whole by campaignFuzz.ts: its own choices are below'},
  gameMode: {of: marsBot, values: [true, false]},
  botDifficulty: {of: (config) => config.options.automa?.difficulty, values: ['easy', 'normal', 'hard', 'brutal'], on: marsBot},
  botSecondShift: {of: (config) => config.options.automa?.secondShift, values: [true, false], on: marsBot},
  botExtraCorporations: {of: (config) => config.options.automa?.extraCorporations, values: [true, false], on: marsBot},
  seatMarsBot: {of: marsBot, values: [true, false], on: (config) => config.humans > 1},
  players: {
    // (Two to six humans, or one to four beside MarsBot; the boost is the creator's own 0…10.)
    of: (config) => `${config.humans}${marsBot(config) ? ' + MarsBot' : ''}`,
    values: ['2', '3', '4', '5', '6', '1 + MarsBot', '2 + MarsBot', '3 + MarsBot', '4 + MarsBot'],
  },
  selectedExpansions: {why: 'each expansion is counted by itself, below'},
  mapMode: {why: 'a random map is a map drawn by the server before the game: every map is drawn here'},
  mapId: {why: 'every map is counted by itself, below'},
  campaignRandomMAChance: campaign((options) => options.randomMAChance, CAMPAIGN_MODIFIER_CHANCES),
  campaignShuffleMapChance: campaign((options) => options.shuffleMapChance, CAMPAIGN_MODIFIER_CHANCES),
  campaignMissionCount: campaign((options) => options.missionCount, CAMPAIGN_MISSION_COUNTS),
  campaignRewardMode: campaign((options) => options.rewardMode, ['titles', 'tenders']),
  campaignTenderOffer: campaign((options) => options.tenderOffer, ['all', 'minusOne', 'minusTwo']),
  // (The creator sends these lists in test mode only. Here one table in two has them: the scope's cards, in turn.)
  guaranteedCards: {of: (config) => config.options.customProjectCards !== undefined, values: [true, false]},
};

/** The creator's expansions, as the engine's options name them. */
const EXPANSION_FLAGS: Readonly<Record<string, keyof FuzzGameOptions>> = {
  corpera: 'corporateEra', prelude: 'preludeExtension', prelude2: 'prelude2Expansion', venus: 'venusNextExtension',
  colonies: 'coloniesExtension', promo: 'promoCardsOption', ares: 'aresExtension', deltaProject: 'deltaProjectExpansion',
  turmoilRedux: 'turmoilReduxExpansion',
};

describe('the fuzz draws every choice of the console\'s creator', () => {
  const tables = Array.from({length: 1500}, (_, i) => fuzzConfig(i + 1, {space: 2}));

  for (const [name, choice] of Object.entries<Choice>({...RULES, ...STATE})) {
    if ('why' in choice) {
      it(`«${name}» — not drawn: ${choice.why}`, () => {
        expect(choice.why.length, 'a reason, not a word').to.be.greaterThan(20);
      });
    } else {
      it(`«${name}» — every value comes up`, () => {
        const on = tables.filter((table) => choice.on?.(table) ?? true);
        expect(on.length, 'tables this choice exists on').to.be.greaterThan(100);
        for (const value of choice.values) {
          expect(on.filter((table) => choice.of(table) === value).length, `tables with «${String(value)}»`).to.be.greaterThan(4);
        }
      });
    }
  }

  it('every expansion of the creator is played with and without — and none it does not offer', () => {
    expect(PREMIUM_EXPANSIONS.map((expansion) => expansion.id).sort()).to.deep.eq(Object.keys(EXPANSION_FLAGS).sort());
    for (const {id} of PREMIUM_EXPANSIONS) {
      for (const on of [true, false]) {
        expect(tables.filter((table) => (table.options[EXPANSION_FLAGS[id]] === true) === on).length, `${id}: ${on}`).to.be.greaterThan(50);
      }
    }
  });

  it('every map is played — beside MarsBot, only its own', () => {
    for (const board of Object.values(BoardName)) {
      expect(tables.filter((table) => table.options.boardName === board).length, board).to.be.greaterThan(4);
    }
    expect(tables.filter((table) => marsBot(table) && !AUTOMA_SUPPORTED_BOARDS.includes(table.options.boardName)), 'MarsBot on a map it has no board for').to.deep.eq([]);
  });

  it('what the creator never sends is never drawn: it sends the default, and the default is what the engine is given', () => {
    const sent = defaultCreateGameModel();
    // (The creator's own: no draft before the game, the Solar Phase WITH Venus and WITHOUT MarsBot — never apart.)
    expect([sent.initialDraft, sent.preludeDraftVariant, sent.undoOption, sent.twoCorpsVariant, sent.soloTR, sent.escapeVelocityMode, sent.includeFanMA, sent.modularMA])
      .to.deep.eq([false, false, false, false, false, false, false, false]);
    for (const table of tables) {
      const {options} = table;
      expect([options.initialDraftVariant, options.preludeDraftVariant], `seed ${table.seed}`).to.deep.eq([false, false]);
      expect(options.solarPhaseOption, `seed ${table.seed}: the Solar Phase`).to.eq(options.venusNextExtension === true && !marsBot(table));
      expect(table.humans, `seed ${table.seed}: seats`).to.be.within(marsBot(table) ? 1 : 2, marsBot(table) ? 4 : 6);
      expect(options.turmoilReduxExpansion === true && options.coloniesExtension !== true, `seed ${table.seed}: the Parliament without Colonies`).to.eq(false);
      expect(options.prelude2Expansion === true && options.preludeExtension !== true, `seed ${table.seed}: Prelude 2 without Prelude`).to.eq(false);
      expect(table.handicaps === undefined || (table.handicaps.length === table.humans && table.handicaps.every((boost) => boost >= 0 && boost <= 10)), `seed ${table.seed}: the boosts`).to.eq(true);
    }
  });
});
