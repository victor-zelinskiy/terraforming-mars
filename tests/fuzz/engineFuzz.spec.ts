import {expect} from 'chai';
import {createHash} from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {Phase} from '../../src/common/Phase';
import {RandomMAOptionType} from '../../src/common/ma/RandomMAOptionType';
import {TileType} from '../../src/common/TileType';
import {SerializedGame} from '../../src/server/SerializedGame';
import {Game} from '../../src/server/Game';
import {IGame} from '../../src/server/IGame';
import {PlayerInput} from '../../src/server/PlayerInput';
import {SimpleDeferredAction} from '../../src/server/deferredActions/DeferredAction';
import {reportServerError} from '../../src/server/diagnostics/serverDiagnostics';
import {InputError} from '../../src/server/inputs/InputError';
import {SelectDelegate} from '../../src/server/inputs/SelectDelegate';
import {SelectPlayer} from '../../src/server/inputs/SelectPlayer';
import {TestPlayer} from '../TestPlayer';
import {addCampaign, addToReport, addTwin, FuzzConfig, FuzzReport, fuzzConfig, judgeReads, FUZZ_SPACES, FuzzSpace, movedFacts, newGame, newReport, judgeRefusals, replayFuzzGame, runFuzzGame, silenceEvictionNotes} from './engineFuzz';
import {batchTwin} from './batchTwin';
import {playCampaign} from './campaignFuzz';
import {coverageOf, FUZZ_AXES} from './fuzzCoverage';
import {describeShrunk, shrink, ShrinkLimits} from './shrink';
import {ActionPreview} from '../../src/common/models/ActionPreviewModel';
import {testGame} from '../TestGame';
import {runAllActions} from '../TestingUtils';
import {createMarsSelectSpace} from '../../src/server/boards/marsSelectSpaceHelper';
import {LakefrontResorts} from '../../src/server/cards/turmoil/LakefrontResorts';
import {CardResource} from '../../src/common/CardResource';
import {AddResourcesToCard} from '../../src/server/deferredActions/AddResourcesToCard';
import {AsteroidRights} from '../../src/server/cards/promo/AsteroidRights';
import {MainBeltAsteroids} from '../../src/server/cards/prelude2/MainBeltAsteroids';
import {SelectCard} from '../../src/server/inputs/SelectCard';
import {ICard} from '../../src/server/cards/ICard';
import {CellIsPaid, cellPreviewOf} from './cellIsPaid';
import {PickIsPaid} from './pickIsPaid';
import {previewsOf} from './chipsArePaid';
import {rewardPageReading} from './shownIsPaid';

/**
 * THE ENGINE FUZZ (FREEZE ZERO, stage 5 — `tests/fuzz/engineFuzz.ts`).
 *
 * IN THE SUITE — a SMOKE: three dozen short games across both config spaces, and CONTROLS: a defect planted into a real
 * game for each invariant, which its judge must name. The smoke proves the instrument (the same config plays the
 * same game; answers are taken; games move through their phases) and holds the classes it names against THE BASELINE (`engineFuzzBaseline.json` — class key → why it may stand, the first seed that named it):
 * a class that is not on it fails the spec with what replays it. The idiom is the freeze gate's
 * (`scripts/freeze-gate.mjs`, `tests/client/bottle/monkeyBaseline.json`): a finding is CLOSED (and never reaches the
 * baseline) or written down with its reason — never silently tolerated.
 *
 * THE LONG RUN — `npm run fuzz:engine` (a laptop, a nightly job), driven by the environment:
 *
 *   TM_FUZZ_GAMES    how many games (default 200; setting it — or TM_FUZZ=1 — is what switches the long run on)
 *   TM_FUZZ_SEED     the first seed (default 1000); game i plays seed + i
 *   TM_FUZZ_STEPS    the step cap of one game (default 4000 answered questions)
 *   TM_FUZZ_MINUTES  stop starting new games after this many minutes (default: none)
 *   TM_FUZZ_VIEW_EVERY  build the seat's WHOLE view before every n-th answer only (default 5; the suite's smoke: 2)
 *   TM_FUZZ_RELOAD   reload equivalence: load the save of one saving answer in n and hold the copy against the live
 *                    table (default: off in the long run — it costs a second game; the smoke judges every one)
 *   TM_FUZZ_SPACE    the config space's version (default 1; the nightly run plays 2 — `FuzzSpace`)
 *   TM_FUZZ_CAMPAIGN a seed: play its whole campaign and print it (a class a campaign named is replayed so)
 *   TM_FUZZ_CASE     a run's report: play the shrunk cases in it again (TM_FUZZ_KEY — one class's)
 *   TM_FUZZ_OUT      a JSON report: the totals, the coverage, every refusal class, every violation with its replay
 *
 * TO STAND ONE FINDING UP AGAIN: `TM_FUZZ_REPLAY=<seed> TM_FUZZ_SPACE=<the report's space> [TM_FUZZ_STEPS=…]
 * [TM_FUZZ_TRACE=<steps shown>] npm run fuzz:engine` prints that game's violations with the answers before them; in code —
 * `replayFuzzGame(fuzzConfig(<seed>, {maxSteps: <TM_FUZZ_STEPS>}), <step>)` (a seed's config is a function of the seed).
 */

type Baseline = {
  what: string;
  classes: Record<string, {why: string, firstSeed: number}>;
};

const BASELINE_FILE = path.join(__dirname, 'engineFuzzBaseline.json');
const BASELINE = JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8')) as Baseline;

// (Kept short — the suite pays for it on every run: ~2 000 answered questions, every second one with the whole view.)
const SMOKE = {games: 24, firstSeed: 1, steps: 80, viewEvery: 2};
/** A long run shrinks so many of the classes its baseline does not hold, each in so many candidates and so long. */
const SHRUNK_CLASSES = 4;
const SHRINK_LIMITS: ShrinkLimits = {runs: 500, ms: 120_000};
/** A long run plays one whole campaign (`campaignFuzz.ts`) for so many games — with the reload check on. */
const CAMPAIGN_EVERY = 40;
/** A long run plays one game in so many again in batches (`batchTwin.ts`) — with the reload check on. */
const TWIN_EVERY = 10;
/** How many of its loaded copies a game of a long run keeps for the pages' reads (`judgeReads`). */
const SNAPSHOTS = 2;
/** …and a dozen of the second space: the product's own table (`FuzzSpace`). */
const SMOKE_PRODUCT = {games: 12, firstSeed: 1};

/** The space a run or a replay was asked for: a value that is no version is an error, never version 1 in silence. */
function askedSpace(): FuzzSpace {
  const asked = Number(process.env.TM_FUZZ_SPACE ?? 1);
  const space = FUZZ_SPACES.find((version) => version === asked);
  if (space === undefined) {
    throw new Error(`TM_FUZZ_SPACE=${process.env.TM_FUZZ_SPACE} is no version of the config space (${FUZZ_SPACES.join(', ')})`);
  }
  return space;
}

function unknownClasses(report: FuzzReport): Array<string> {
  return report.classes
    .filter((entry) => BASELINE.classes[entry.key] === undefined)
    .map((entry) => `${entry.key}\n      seed ${entry.firstSeed}, step ${entry.first.step} (${entry.count}× in ${entry.games} game(s)) — ${entry.first.what}`);
}

function summary(report: FuzzReport): string {
  const lines = [
    `games ${report.games} · answered ${report.steps} · refused ${report.refused} · ended ${report.ended} · capped ${report.capped} · stuck ${report.stuck} · ${report.stepsPerSecond} steps/s`,
    `answered by type: ${Object.entries(report.answered).sort((a, b) => b[1] - a[1]).map(([type, n]) => `${type} ${n}`).join(' · ')}`,
    `never answered: ${report.neverAnswered.join(', ') || '—'}`,
    `modes: ${Object.entries(report.coverage.modes).map(([mode, n]) => `${mode} ${n}`).join(' · ')}`,
    `distinct cards named by a menu answer: ${report.coverage.distinctCards}`,
    `campaigns: ${report.campaigns.played} played (${report.campaigns.refused} refused when made), ${report.campaigns.finished} to their finale, ${report.campaigns.missions} missions — between them ${report.campaigns.bids} bids, ${report.campaigns.tenders} tenders activated, ${report.campaigns.cards} cards and ${report.campaigns.preludes} preludes carried, ${report.campaigns.restarts} restarts`,
    `batches: ${report.batches.games} games played again, ${report.batches.pairs} pairs posted — ${report.batches.landed} landed whole, ${report.batches.waited} waited for their question`,
    `reads of the pages: ${Object.values(report.reads).reduce((total, count) => total + count, 0)} — ${Object.entries(report.reads).map(([route, count]) => `${route} ${count}`).join(' · ') || '—'}`,
    `reward pages read while a sitting paid: ${report.shown.looks}, numbers of them held to what was paid: ${report.shown.compared}`,
    `plays and actions whose chips were read: ${report.chips.looks}, held to what the card paid: ${report.chips.compared}, answers of the table held to theirs: ${report.chips.reactions}`,
    `tiles whose cell's dossier was held to what the tile paid: ${report.cells}, picked cards held to their picker's word: ${report.picks}`,
    `whole views built: ${report.views} of ${report.steps} · saves: ${report.reload.saved}, the game moved on from ${report.reload.moved}, loaded and judged ${report.reload.judged} · saves a restart comes back to, loaded: ${report.reload.rolledBack}`,
    ...FUZZ_AXES.map((axis) => {
      const {of, covered, missing, outside} = coverageOf(report.coverage.played)[axis];
      return `played — ${axis}: ${covered} of ${of}${missing.length === 0 ? '' : ` (not yet: ${missing.slice(0, 12).join(', ')}${missing.length > 12 ? ` … +${missing.length - 12}` : ''})`}${outside.length === 0 ? '' : ` · IN NO LIST: ${outside.join(', ')}`}`;
    }),
    `classes: ${report.classes.length}`,
    ...report.classes.map((entry) => `  ${BASELINE.classes[entry.key] === undefined ? 'NEW  ' : 'known'} ${entry.key} — ${entry.count}× in ${entry.games} game(s), first seed ${entry.firstSeed}`),
  ];
  return lines.join('\n');
}

describe('engineFuzz — random legal games on the real engine', () => {
  // The smoke is played once, by the first test that reads it (a test carries its own timeout).
  let played: FuzzReport | undefined;
  const smokeReport = (): FuzzReport => {
    if (played === undefined) {
      const report = played = newReport();
      const addJudged = (config: FuzzConfig): void => {
        const result = runFuzzGame(config, {reload: {every: 1}});
        judgeRefusals(result);
        addToReport(report, result);
      };
      for (let i = 0; i < SMOKE.games; i++) {
        // (With the reload check on every saving answer — `FuzzHooks.reload`: the classes it names are the smoke's.)
        addJudged(fuzzConfig(SMOKE.firstSeed + i, {maxSteps: SMOKE.steps, viewEvery: SMOKE.viewEvery}));
      }
      for (let i = 0; i < SMOKE_PRODUCT.games; i++) {
        addJudged(fuzzConfig(SMOKE_PRODUCT.firstSeed + i, {space: 2, maxSteps: SMOKE.steps, viewEvery: SMOKE.viewEvery}));
      }
    }
    return played;
  };
  let unsilence = () => {};
  before(() => {
    unsilence = silenceEvictionNotes();
  });
  after(async () => {
    await new Promise((resolve) => setImmediate(resolve));
    unsilence();
  });

  it('the same config plays the same game — a violation is replayable by its seed', () => {
    const config = fuzzConfig(7, {maxSteps: 60});
    const first = runFuzzGame(config);
    const second = runFuzzGame(config);
    expect(first.steps).to.be.greaterThan(0);
    expect(second.digest).to.eq(first.digest);
    expect(second.steps).to.eq(first.steps);
    // …and the config of a seed is a function of the seed alone.
    expect(fuzzConfig(7, {maxSteps: 60})).to.deep.eq(config);
    // The seat's view is READ-ONLY: a game whose whole view is never built is the same game.
    expect(runFuzzGame({...config, viewEvery: 1_000_000}).digest).to.eq(first.digest);
    // …and so is THE SAVE, LOADED: the copy the reload check builds never reaches the live game.
    const checked = runFuzzGame(config, {reload: {every: 1}});
    expect(checked.digest).to.eq(first.digest);
    expect(checked.reload?.judged, 'saves were loaded and judged').to.be.greaterThan(0);
    // The replay stops where it is told to, with its whole trace.
    const replay = replayFuzzGame(config, 9);
    expect(replay.steps).to.eq(10);
    expect(replay.trace?.filter((step) => step.outcome === 'accepted')).to.have.length(10);
  }).timeout(30_000);

  // A seed is how a finding is held, so its table may never move: every closed find, and every game of the Autopilot
  // (`bootPilotTable`), is a seed of version 1. A NEW OPTION GOES INTO A NEW VERSION, never into the draws of this one.
  it('a seed keeps its table — version 1 is frozen, and a later version only adds to it', () => {
    const seeds = [...Array.from({length: 500}, (_, i) => i + 1), ...Array.from({length: 100}, (_, i) => 1_500_000_000 + i)];
    const digests = {1: createHash('sha256'), 2: createHash('sha256')};
    /** The table without what version 2 draws (or sets) itself. */
    const shared = (config: FuzzConfig) => {
      const {space: _space, humans: _humans, handicaps: _handicaps, options, ...rest} = config;
      const {
        randomMA: _randomMA, shuffleMapOption: _shuffle, showOtherPlayersVP: _vp, testMode: _test,
        initialDraftVariant: _initial, preludeDraftVariant: _preludes, solarPhaseOption: _solar,
        customProjectCards: _projects, customCorporationsList: _corporations, customPreludes: _dealt, ...kept
      } = options;
      return {...rest, options: kept};
    };
    for (const seed of seeds) {
      const first = fuzzConfig(seed);
      const second = fuzzConfig(seed, {space: 2});
      expect([first.space, second.space]).to.deep.eq([1, 2]);
      const {space: _one, ...table1} = first;
      const {space: _two, ...table2} = second;
      digests[1].update(JSON.stringify(table1));
      // (Of the cards a table is dealt, only THAT it is: which ones is the scope's own list, and grows with it — as
      // the deck does, whatever the seed.)
      const {customProjectCards, customCorporationsList: _c, customPreludes: _p, ...options2} = table2.options;
      digests[2].update(JSON.stringify({...table2, options: {...options2, dealt: customProjectCards !== undefined}}));
      expect(shared(second), `seed ${seed}: what version 2 does not draw itself is version 1's`).to.deep.eq(shared(first));
    }
    // (Version 1 was counted on f752c8ecd1, before the space had versions.)
    expect({1: digests[1].digest('hex').slice(0, 16), 2: digests[2].digest('hex').slice(0, 16)})
      .to.deep.eq({1: '35e39a01ddca3188', 2: '5a0b8d4e3b76d552'});
  });

  it('the rules version 2 adds reach the game itself', () => {
    const layout = (game: IGame) => game.board.spaces.map((space) => `${space.spaceType}:${space.bonus.join(',')}`).join('|');
    const goals = (game: IGame) => [...game.milestones, ...game.awards].map((goal) => goal.name).sort().join('|');
    let tables = 0;
    let dealt = 0;
    for (let seed = 1; tables < 6; seed++) {
      const config = fuzzConfig(seed, {space: 2});
      // (A table of one seat has no milestones to draw — `Game.newInstance`.)
      if (config.options.randomMA !== RandomMAOptionType.ALL || config.options.shuffleMapOption !== true ||
          (config.humans === 1 && config.options.automa === undefined)) {
        continue;
      }
      tables++;
      const [printed, game] = [newGame(fuzzConfig(seed)), newGame(config)];
      expect(layout(game), `seed ${seed}: the board's tiles`).to.not.eq(layout(printed));
      dealt += goals(game) !== goals(printed) ? 1 : 0;
    }
    expect(dealt, 'tables whose milestones and awards are not the printed ones').to.be.at.least(5);
  });

  it('the instrument works — answers are taken and games move through their phases', () => {
    const smoke = smokeReport();
    const games = SMOKE.games + SMOKE_PRODUCT.games;
    expect(smoke.games).to.eq(games);
    expect(smoke.coverage.expansions.randomMA, 'tables of the product: random milestones and awards').to.be.greaterThan(2);
    expect(smoke.coverage.expansions.shuffleMapOption, '…and shuffled tiles').to.be.greaterThan(2);
    // (A game stopped by a finding answers fewer; the smoke as a whole plays most of what it was given.)
    expect(smoke.steps).to.be.greaterThan(games * SMOKE.steps * 0.7);
    expect(smoke.refused).to.be.lessThan(smoke.steps * 0.2);
    expect(smoke.coverage.phases[Phase.ACTION]).to.be.greaterThan(games * 0.7);
    // (A check that judged nothing is no check: what it did judge is counted.)
    expect(smoke.reload.judged, 'saves loaded and judged').to.be.greaterThan(smoke.steps * 0.2);
    expect(smoke.views, 'whole views built').to.be.greaterThan(smoke.steps * 0.4);
    expect(Object.keys(smoke.coverage.phases).length).to.be.greaterThan(3);
    for (const type of ['or', 'option', 'card', 'initialCards', 'projectCard', 'space', 'payment'] as const) {
      expect(smoke.answered[type], `no «${type}» question was answered`).to.be.greaterThan(0);
    }
    expect(Object.keys(smoke.coverage.modes).length).to.be.greaterThan(3);
  }).timeout(120_000);

  // THE JUDGES ARE NOT BLIND: each invariant is shown a defect planted into a real game (`afterAnswer`) and names it.
  describe('controls — a planted defect is named', () => {
    const config = fuzzConfig(3, {maxSteps: 40});
    type Seat = {waitingFor: PlayerInput | undefined, waitingForCb: (() => void) | undefined};
    const invariantsOf = (plant: (game: IGame, step: number) => void, hooks: {atomic?: boolean} = {}) => {
      const result = runFuzzGame(config, {afterAnswer: plant, ...hooks});
      return {result, invariants: result.violations.map((violation) => violation.invariant)};
    };

    it('I1 — a table that asks nobody', () => {
      const {result, invariants} = invariantsOf((game, step) => {
        if (step === 4) {
          game.players.forEach((player) => (player as TestPlayer).popWaitingFor());
        }
      });
      expect(invariants).to.include('I1');
      expect(result.end).to.eq('stuck');
      expect(result.steps).to.eq(5);
      // …and it carries the steps that led there.
      expect(result.violations.find((violation) => violation.invariant === 'I1')?.trace.length).to.be.at.least(5);
    });

    /*
     * The owner's game of 2026-12-10: Colonial Affairs paid the seats in turn, and the page of the seat still waiting read
     * «× 0» — its record-less fallback — under a header that said «× 5». Shown to the judge, that page is named.
     */
    it('P-shown — a reward page that reads nothing until its seat is paid', () => {
      const sitting = fuzzConfig(37, {space: 2, maxSteps: 900, viewEvery: 1_000_000});
      const honest = runFuzzGame(sitting);
      expect(honest.shown?.compared, 'this game holds a page to its payout').to.be.greaterThan(0);
      expect(honest.violations.map((violation) => violation.key).filter((key) => key.startsWith('P-shown'))).to.deep.eq([]);
      const lied = runFuzzGame(sitting, {rewardPage: (resolution, model, seat) =>
        Object.fromEntries(Object.keys(rewardPageReading(resolution, model, seat, false)).map((row) => [row, 0]))});
      expect(lied.violations.map((violation) => violation.key)).to.include('P-shown|RDX_UNITY_COLONIAL_AFFAIRS|ledger:multiplier');
    }).timeout(60_000);

    /* Every number the composer prints before the press, by the event stream's own record of what the card then paid. */
    it('P-chip — a chip that promises one more than the card pays', () => {
      const table = fuzzConfig(5000, {space: 2, maxSteps: 400, viewEvery: 1_000_000});
      const honest = runFuzzGame(table);
      expect(honest.chips?.compared, 'plays and actions of this game held to their chips').to.be.greaterThan(5);
      expect(honest.violations.map((violation) => violation.key).filter((key) => key.startsWith('P-chip'))).to.deep.eq([]);
      const oneMore = (preview: ActionPreview | undefined) => preview === undefined ? undefined : {...preview, branches: preview.branches.map((branch) => ({
        ...branch, effects: branch.effects.map((effect) => effect.note === 'production' ? {...effect, amount: effect.amount + 1} : effect),
      }))};
      const lied = runFuzzGame(table, {preview: (player, card) => {
        const told = previewsOf(player, card);
        return {play: oneMore(told.play), action: oneMore(told.action)};
      }});
      expect(lied.violations.filter((violation) => violation.key.startsWith('P-chip|play|') && violation.key.includes('production:')), 'the lie is named').to.not.be.empty;
    }).timeout(60_000);

    it('P-reaction — an answer of the table the composer does not name', () => {
      const table = fuzzConfig(60_133, {space: 2, maxSteps: 900, viewEvery: 1_000_000});
      const honest = runFuzzGame(table);
      expect(honest.chips?.reactions, 'answers of this table held to their lines').to.be.greaterThan(5);
      expect(honest.violations.map((violation) => violation.key).filter((key) => key.startsWith('P-reaction'))).to.deep.eq([]);
      const silent = (preview: ActionPreview | undefined) => preview?.forecast === undefined ? preview : {...preview, forecast: {...preview.forecast, facts: [], byBranch: undefined}};
      const lied = runFuzzGame(table, {preview: (player, card) => {
        const told = previewsOf(player, card);
        return {play: silent(told.play), action: silent(told.action)};
      }});
      expect(lied.violations.filter((violation) => violation.key.startsWith('P-reaction|') && violation.key.includes('untold')), 'the silence is named').to.not.be.empty;
    }).timeout(60_000);

    /* The dossier of the cell under the cursor — the very preview the console fetches — by what the tile then paid. */
    it('P-cell — a cell whose printed bonus is one more than the tile pays', () => {
      const table = fuzzConfig(5001, {space: 2, maxSteps: 400, viewEvery: 1_000_000});
      const honest = runFuzzGame(table);
      expect(honest.cells, 'tiles of this game held to their dossier').to.be.greaterThan(5);
      expect(honest.violations.map((violation) => violation.key).filter((key) => key.startsWith('P-cell'))).to.deep.eq([]);
      const lied = runFuzzGame(table, {cell: (player, space, prompt) => {
        const told = cellPreviewOf(player, space, prompt);
        return told === undefined ? undefined : {...told, immediateFacts: told.immediateFacts.map((fact) =>
          fact.category === 'printed-placement-bonus' && fact.delta !== undefined ? {...fact, delta: {...fact.delta, amount: fact.delta.amount + 1}} : fact)};
      }});
      expect(lied.violations.filter((violation) => violation.key.startsWith('P-cell|')), 'the lie is named').to.not.be.empty;
    }).timeout(60_000);

    it('P-cell — a tile laid by a prompt that names no kind: the board asked no dossier for it', () => {
      const lay = (placementType: 'city' | undefined) => {
        const [game, player] = testGame(2);
        const judge = new CellIsPaid();
        const cells = game.board.getAvailableSpacesForCity(player).filter((space) => space.bonus.length === 0);
        player.setWaitingFor(createMarsSelectSpace(player, 'Lay a city', cells, {placementType}).andThen((space) => {
          game.addCity(player, space);
          return undefined;
        }));
        judge.look(player, {type: 'space', spaceId: cells[0].id});
        player.process({type: 'space', spaceId: cells[0].id});
        return judge.judge(game).map((finding) => finding.parts);
      };
      expect(lay(undefined)).to.deep.eq([['no card', 'no kind']]);
      expect(lay('city')).to.deep.eq([]);
    });

    it('P-cell — an answer is the tile’s that woke it: an ocean’s Lakefront Resorts, paid behind the greenery laid after it', () => {
      // (One greenery with a dossier, an ocean nobody looked at before it: the ocean's answer waits in the queue and lands behind the greenery.)
      const [game, player] = testGame(2);
      player.playedCards.push(new LakefrontResorts());
      const judge = new CellIsPaid();
      game.events.beginAction(player, {kind: 'system'}, {category: 'card-play'});
      const ocean = game.board.getAvailableSpacesForOcean(player)[0];
      game.addOcean(player, ocean);
      const cells = game.board.getAvailableSpacesForGreenery(player).filter((space) => space.bonus.length === 0);
      player.setWaitingFor(createMarsSelectSpace(player, 'Lay a greenery', cells, {placementType: 'greenery'}).andThen((space) => {
        game.addGreenery(player, space);
        return undefined;
      }));
      game.events.endScope();
      judge.look(player, {type: 'space', spaceId: cells[0].id});
      player.process({type: 'space', spaceId: cells[0].id});
      runAllActions(game);
      expect(player.production.megacredits, 'Lakefront Resorts answered the ocean').to.eq(1);
      expect(judge.judge(game).map((finding) => finding.what)).to.deep.eq([]);
      expect(judge.compared, 'the greenery was held to its dossier').to.eq(1);
    });

    it('P-pick — a picker that says of a candidate what the pick does not pay', () => {
      // (Two asteroid holders, an asteroid to place: Main Belt Asteroids answers one landing HERE with a titanium, and the picker says it on that card alone.)
      const pick = (card: 'Main Belt Asteroids' | 'Asteroid Rights', lie?: (select: SelectCard<ICard>) => void) => {
        const [game, player] = testGame(2);
        player.playedCards.push(new MainBeltAsteroids(), new AsteroidRights());
        const judge = new PickIsPaid();
        game.events.beginAction(player, {kind: 'system'}, {category: 'card-play'});
        game.defer(new AddResourcesToCard(player, CardResource.ASTEROID, {count: 1, autoSelect: false}));
        runAllActions(game);
        const select = player.getWaitingFor() as SelectCard<ICard>;
        lie?.(select);
        judge.look(player, {type: 'card', cards: [card as never]});
        player.process({type: 'card', cards: [card as never]});
        runAllActions(game);
        game.events.endScope();
        return {findings: judge.judge(game).map((finding) => finding.parts), compared: judge.compared, told: judge.told.size, titanium: player.titanium};
      };
      expect(pick('Main Belt Asteroids')).to.deep.eq({findings: [], compared: 1, told: 1, titanium: 1});
      expect(pick('Asteroid Rights')).to.deep.eq({findings: [], compared: 1, told: 0, titanium: 0});
      expect(pick('Asteroid Rights', (select) => {
        select.resourceGainPrompt!.extraByCard = {'Asteroid Rights': select.resourceGainPrompt!.extraByCard!['Main Belt Asteroids']} as never;
      }).findings, 'a titanium nobody pays').to.deep.eq([['Asteroid Rights', 'stock:titanium']]);
      expect(pick('Main Belt Asteroids', (select) => {
        select.resourceGainPrompt!.amount = 2;
      }).findings, 'two units said, one landed').to.deep.eq([['Main Belt Asteroids', 'units']]);
    });

    it('I2 — a question nobody can answer (the judge of the engine, then the generator over the wire model)', () => {
      const {invariants} = invariantsOf((game, step) => {
        if (step === 4) {
          game.players.forEach((player) => (player as TestPlayer).popWaitingFor());
          const seat = game.players[0] as unknown as Seat;
          seat.waitingFor = new SelectPlayer([], 'A planted question');
          seat.waitingForCb = () => {};
        }
      });
      expect(invariants).to.include('I2');
      expect(invariants).to.include('I2-none');
    });

    it('P-home — a question the console knows no screen for: a delegate of the classic Turmoil', () => {
      const {result, invariants} = invariantsOf((game, step) => {
        if (step === 4) {
          game.players.forEach((player) => (player as TestPlayer).popWaitingFor());
          const seat = game.players[0] as unknown as Seat;
          seat.waitingFor = new SelectDelegate(['NEUTRAL'], 'A planted question');
          seat.waitingForCb = () => {};
        }
      });
      expect(invariants).to.include('P-home');
      expect(result.violations.find((violation) => violation.invariant === 'P-home')?.key).to.eq('P-home|delegate');
    });

    it('I2-end — a question left standing in a finished game', () => {
      const {result, invariants} = invariantsOf((game, step) => {
        if (step === 4) {
          game.phase = Phase.END;
        }
      });
      expect(invariants).to.include('I2-end');
      expect(result.end).to.eq('ended');
    });

    it('C-phase — a question of a phase standing under another seat’s chain', () => {
      // Planted: the first research buy / draft pick a seat holds is given the chain of an action of ANOTHER seat.
      let planted = 0;
      const result = runFuzzGame(fuzzConfig(3, {maxSteps: 200}), {afterAnswer: (game) => {
        for (const seat of game.players) {
          const input = seat.getWaitingFor() as unknown as {deckPickPrompt?: {mode?: string}, draftPrompt?: unknown} | undefined;
          const asked = input !== undefined && (input.draftPrompt !== undefined || (game.phase === Phase.RESEARCH && input.deckPickPrompt?.mode === 'buy'));
          const foreign = game.events.events.find((event) => event.type === 'action' && event.player !== undefined && event.player !== seat.color);
          if (asked && foreign !== undefined && planted === 0 && !seat.isMarsBot) {
            planted++;
            (seat as unknown as {waitingForContext: {rootId: number}}).waitingForContext = {rootId: foreign.id};
          }
        }
      }});
      expect(planted, 'the control reached a question of a phase').to.eq(1);
      expect(result.violations.map((violation) => violation.invariant)).to.include('C-phase');
    }).timeout(30_000);

    it('I3 — work left queued under a question that does not continue it', () => {
      // (Planted in the ACTION phase: in the research phase a seat's own queue is OWED on its way out, not left.)
      let planted = 0;
      const {invariants} = invariantsOf((game) => {
        if (game.phase === Phase.ACTION && planted < 3) {
          planted++;
          game.defer(new SimpleDeferredAction(game.players[0], () => undefined));
        }
      });
      expect(planted, 'the control reached the action phase').to.be.greaterThan(0);
      expect(invariants).to.include('I3');
    });

    it('R — a save that comes back asking something else (reload equivalence)', () => {
      // A question nothing serializes and no phase re-derives, standing when the table saves: the loaded copy asks
      // the seat what its phase knows — and the two part.
      let planted = 0;
      const result = runFuzzGame(config, {
        reload: {every: 1},
        afterAnswer: (game) => {
          const seat = game.players.find((player) => !player.isMarsBot && player.getWaitingFor() !== undefined) as (TestPlayer & Seat) | undefined;
          if (seat !== undefined && game.phase === Phase.ACTION && planted === 0) {
            planted++;
            seat.waitingFor = new SelectPlayer([seat], 'a question no save holds', 'Select').andThen(() => undefined);
            game.save();
          }
        },
      });
      expect(planted, 'the control reached the action phase').to.eq(1);
      expect(result.violations.map((violation) => violation.invariant)).to.include('R');
    });

    it('R-alive — a save a restart comes back to, where the engine has gone on, that nobody can play', () => {
      // The planted defect: a load asks nobody (the live table is never touched) — and every answer saves, then moves on.
      const statics = Game as unknown as {deserialize: (saved: SerializedGame) => Game};
      const real = statics.deserialize;
      statics.deserialize = (saved) => {
        const loaded = real(saved);
        loaded.players.forEach((player) => {
          (player as unknown as Seat).waitingFor = undefined;
        });
        return loaded;
      };
      try {
        const result = runFuzzGame({...config, maxSteps: 60}, {reload: {every: 1_000_000}, afterAnswer: (game) => {
          game.save();
          game.players[0].megaCredits += 1;
        }});
        expect(result.reload?.moved, 'the engine went on after saves').to.be.greaterThan(0);
        expect(result.reload?.rolledBack, 'saves a restart would come back to were loaded').to.be.greaterThan(0);
        expect(result.violations.map((violation) => violation.invariant)).to.include('R-alive');
      } finally {
        statics.deserialize = real;
      }
    });

    it('I4 — an answer that makes the engine throw, kept with its stack', () => {
      const {result, invariants} = invariantsOf((game, step) => {
        if (step === 4) {
          for (const player of game.players) {
            player.process = () => {
              throw new TypeError('a planted failure');
            };
          }
        }
      });
      expect(invariants).to.include('I4');
      const crash = result.violations.find((violation) => violation.invariant === 'I4');
      expect(crash?.key).to.include('TypeError: a planted failure');
      expect(crash?.stack).to.be.a('string');
      expect(crash?.answer).not.to.eq(undefined);
      expect(crash?.step).to.eq(5);
      expect(result.end).to.eq('stuck');
    });

    // Every seat's next answer is refused once: by an answer that has touched the table first, or by one that has not.
    // (A draw batch stands OPEN on every screen meanwhile: an answer closes them before it is applied, and a refused
    // one must leave them open — the batch route did not.)
    function refuseOnce(touch: (game: IGame) => void, error: Error = new InputError('a planted refusal'), hooks: {atomic?: boolean} = {}) {
      return invariantsOf((game, step) => {
        if (step === 4) {
          for (const player of game.players) {
            if (!player.isMarsBot) {
              player.drawCard(1);
              expect(player.cardDrawReveals.some((reveal) => reveal.sealed !== true), 'a batch stands open').to.eq(true);
            }
            player.process = () => {
              for (const seat of game.players) {
                delete (seat as unknown as {process?: unknown}).process; // (the class's own method answers from here on)
              }
              touch(game);
              throw error;
            };
          }
        }
      }, hooks);
    }

    it('I5-atomic — a refused answer that had changed the table', () => {
      const touches: ReadonlyArray<[string, (game: IGame) => void]> = [
        ['a seat\'s money', (game) => {
          game.players[0].megaCredits += 1;
        }],
        ['a card out of a hand', (game) => {
          game.players.find((player) => player.cardsInHand.length > 0)?.cardsInHand.pop();
        }],
        ['a draw batch on a seat\'s screen', (game) => {
          const seat = game.players.find((player) => player.cardDrawReveals.length > 0);
          seat?.cardDrawReveals.push({...seat.cardDrawReveals[0]});
        }],
        ['a tile on the board', (game) => {
          const free = game.board.spaces.filter((space) => space.tile === undefined)[0];
          game.simpleAddTile(game.players[0], free, {tileType: TileType.GREENERY});
        }],
      ];
      for (const [what, touch] of touches) {
        const {result, invariants} = refuseOnce(touch);
        expect(Object.keys(result.refusals).join(' · '), `${what}: it was taken as a refusal`).to.include('a planted refusal');
        expect(invariants, what).to.include('I5-atomic');
        expect(result.violations.find((violation) => violation.invariant === 'I5-atomic')?.key, what).to.include('a planted refusal');
      }
    });

    it('…and one that had touched nothing is no finding', () => {
      const {result, invariants} = refuseOnce(() => undefined);
      expect(Object.keys(result.refusals).join(' · '), 'it was taken as a refusal').to.include('a planted refusal');
      expect(invariants).not.to.include('I5-atomic');
    });

    // THE WHOLE STATE (the `atomic` hook): what the facts do not count is still what a save holds. A colour the facts
    // never read, so `I5-atomic` stays silent and `I5-state` alone names the field.
    it('I5-state — a refused answer that had changed something only the save holds', () => {
      const touch = (game: IGame) => {
        game.players[0].oceanBonus += 1;
      };
      const on = refuseOnce(touch, undefined, {atomic: true});
      expect(on.invariants, 'the facts count nothing of it').not.to.include('I5-atomic');
      expect(on.invariants).to.include('I5-state');
      expect(on.result.violations.find((violation) => violation.invariant === 'I5-state')?.key, 'it names the field').to.include('oceanBonus');
      expect(refuseOnce(touch).invariants, 'without the hook nothing is compared').not.to.include('I5-state');
    });

    it('…and one that had touched nothing of the state is no finding either', () => {
      const {result, invariants} = refuseOnce(() => undefined, undefined, {atomic: true});
      expect(Object.keys(result.refusals).join(' · '), 'it was taken as a refusal').to.include('a planted refusal');
      expect(invariants).not.to.include('I5-state');
      expect(invariants).not.to.include('I5-atomic');
    });

    // THE LONG RUN'S WAY TO IT: no copy before every answer. A game that had a refusal is played again with one, and
    // has to be the same game. What only the second finds is the first game's find.
    it('judgeRefusals — a game with a refusal, played again: what its state lost is found, and an honest refusal is not', () => {
      const plantOf = (touch: (game: IGame) => void) => (game: IGame, step: number) => {
        if (step === 4) {
          for (const player of game.players) {
            player.process = () => {
              for (const seat of game.players) {
                delete (seat as unknown as {process?: unknown}).process;
              }
              touch(game);
              throw new InputError('a planted refusal');
            };
          }
        }
      };
      const judged = (touch: (game: IGame) => void) => {
        const afterAnswer = plantOf(touch);
        const result = runFuzzGame(config, {afterAnswer});
        expect(result.refused, 'the game had a refusal').to.be.greaterThan(0);
        expect(result.violations.map((violation) => violation.invariant), 'the first game alone sees nothing').not.to.include('I5-state');
        judgeRefusals(result, {afterAnswer});
        return result.violations.map((violation) => violation.invariant);
      };
      const moved = judged((game) => {
        game.players[0].oceanBonus += 1;
      });
      expect(moved).to.include('I5-state');
      expect(moved, 'the second game was the first one').not.to.include('I5-replay');
      expect(judged(() => undefined).filter((invariant) => invariant.startsWith('I5-')), 'an honest refusal').to.deep.eq([]);
    });

    it('…and a second game that is another game is said, and trusted with nothing', () => {
      let played = 0;
      // (Not a function of its seed: the second time round, an answer is refused that the first time was taken.)
      const afterAnswer = (game: IGame, step: number) => {
        if (step === 0) {
          played++;
        }
        if (step === (played === 1 ? 4 : 6)) {
          for (const player of game.players) {
            player.process = () => {
              for (const seat of game.players) {
                delete (seat as unknown as {process?: unknown}).process;
              }
              throw new InputError('a planted refusal');
            };
          }
        }
      };
      const result = runFuzzGame(config, {afterAnswer});
      judgeRefusals(result, {afterAnswer});
      expect(result.violations.map((violation) => violation.invariant)).to.include('I5-replay');
    });

    // A THROW (anything but a refusal): the engine puts the question back and undoes nothing. The full-map ocean of
    // seed 1400020255 was one of these, and the report said only that it threw.
    it('I5-half — an answer that threw after it had changed the table', () => {
      const {result, invariants} = refuseOnce((game) => {
        game.players[0].megaCredits += 1;
      }, new Error('a planted throw'));
      expect(invariants, 'the throw itself').to.include('I4');
      expect(invariants, 'and what it left').to.include('I5-half');
      const half = result.violations.find((violation) => violation.invariant === 'I5-half');
      expect(half?.key).to.include('a planted throw');
      expect(half?.what, 'it says what had changed').to.match(/changed the table.*stock/);
    });

    it('what moved is said as a difference: the tile of a long board, not the list cut before it', () => {
      const tiles = Array.from({length: 60}, (_, i) => `${i}:0`).join(',');
      expect(movedFacts({tiles, decks: '10/4'}, {tiles: `${tiles},61:1`, decks: '9/5'})).to.deep.eq(['tiles: +61:1', 'decks: 10/4 → 9/5']);
      expect(movedFacts({tiles: '1:0,2:0'}, {tiles: '1:0'}), 'a tile lifted').to.deep.eq(['tiles: −2:0']);
      expect(movedFacts({log: '4'}, {log: '4'}), 'nothing moved').to.deep.eq([]);
    });

    it('…and a throw that had changed nothing is the throw alone', () => {
      const {invariants} = refuseOnce(() => undefined, new Error('a planted throw'));
      expect(invariants).to.include('I4');
      expect(invariants).not.to.include('I5-half');
    });

    it('S — what the server says while it answers', () => {
      const {invariants} = invariantsOf((_game, step) => {
        if (step === 4) {
          reportServerError('a planted report', new Error('said, not thrown'));
        }
      });
      expect(invariants).to.include('S');
    });

    it('…and an ILLEGAL STATE of the engine is S of its CAUSE CLASS — never of its amounts, its game or its save', () => {
      const {result} = invariantsOf((game, step) => {
        if (step === 4) {
          // (Said straight through the engine's door: two deductions the seat cannot pay, of different sizes.)
          game.logIllegalState('Adjusting -18 megacredits when player has 6', {});
          game.logIllegalState('Adjusting -40 megacredits when player has 3', {});
        }
      });
      const said = result.violations.filter((violation) => violation.invariant === 'S');
      expect(said.map((violation) => violation.key.split('|').pop())).to.deep.eq(['illegal-state/stock/megacredits']);
      expect(said[0].count, 'two occurrences, one class').to.eq(2);
    });
  });

  it('names no violation class the baseline does not hold', () => {
    const unknown = unknownClasses(smokeReport());
    expect(unknown, `the fuzz named ${unknown.length} class(es) that are not in engineFuzzBaseline.json — fix the engine / the card, ` +
      `or write the class down with its why:\n    ${unknown.join('\n    ')}\n`).to.deep.eq([]);
  }).timeout(120_000);

  /*
   * THE FUZZ'S FIRST FIND, HELD (2026-11-21, 2 652 whole games): THE EFFECTS OF MARSBOT'S FINAL GREENERIES WERE NEVER
   * PLAYED OUT. `Game.takeNextFinalGreeneryAction` placed them in the bot's slot and went on — to the end of the game —
   * with whatever the placements deferred still queued: seed 10659, a tile beside the Philares player's (the «gain N
   * standard resources» question never asked — M€ decide a tie at the end); seed 1007, a placement bonus counted in
   * the bot's corporation and never paid. A human's final greenery drained the queue; the bot's did not. Both seeds
   * are replayed whole: the game ends with nothing left queued. (A seed is a function of the config space — if the
   * space is widened these two stop telling this story and say only «a whole game ends clean»; the long run is what
   * keeps looking.)
   */
  it('the bot\'s final greeneries are PLAYED OUT — what its tiles set off is asked and paid before the game ends (seeds 10659 · 1007)', () => {
    for (const seed of [10659, 1007]) {
      const result = runFuzzGame(fuzzConfig(seed, {maxSteps: 4000}));
      expect(result.end, `seed ${seed}`).to.eq('ended');
      expect(result.violations.map((violation) => violation.key), `seed ${seed}`).to.deep.eq([]);
    }
  }).timeout(60_000);

  /*
   * THE SECOND RUN's FINDS, HELD (2026-11-22, 5 648 whole games) — each by the seed that named it, replayed whole:
   *  · 55496 — Neptunian Power Consultants: two oceans of one chain, one purse of five; the second bill came due on an
   *    emptied purse — a payment nobody could make (`NeptunianPowerConsultants.spec` holds the card itself);
   *  · 50337 — the World Government's ocean woke a card's question for a seat that still held the sitting's
   *    confirmation: the engine threw «Overwriting waitingFor option with or», and the same answer threw for ever. A
   *    question the deferred queue raises takes the slot; the confirmation is asked again when the slot is free;
   *  · 51456 — Head Start: «both actions must be taken», on a menu with no «Pass» — and a seat with no action left
   *    was asked a menu in which every row was refused. A bonus action nobody can take is lost, and said
   *    (`HeadStart.spec` holds the card itself);
   *  · 50926 — MarsBot's three polders and a seat's Mohole Area took the ninth ocean's cell: a paid Lake Marineris was
   *    refused half-played, and the table could not end. The sea keeps room for its oceans, and the two floors under
   *    that law hold a board that got there another way (`SeaKeepsItsCells.spec`);
   *  · 50072 — Pharmacy Union had played and paid; another seat's Recyclon owed it a disease, queued for a seat that
   *    had already left the research phase — nobody ran it until the action phase, a reload lost it. Each way out of
   *    the phase runs what the seats that are done are owed (`ResearchBarrier.spec`);
   *  · 51755 — MarsBot's research step woke a seat's Arctic Algae while the seat still held its research question:
   *    OWED on that seat's way out, not left — the judge's own law (the research phase drains per seat), no defect.
   * …and THE FIRST NIGHTS ON CI:
   *  · 2078000753 (finding #99) — Project Inspection, the last card of a hand, offered Ceres Tech Market's action
   *    again: «discard 1 card of 0» — a question nobody could answer, refused by the engine. The inspection was
   *    still in the hand while the action was judged; a copier on its way out of the hand is not a card the action
   *    will find (`ProjectInspection.spec` holds the card itself).
   * …and THE AUTOPILOT's (stage 6, 2026-11-24 — its whole game 30 found it on the console, `I2-end` names it here):
   *  · 70034 — MarsBot won by the clock behind a sitting whose confirmation nobody had answered yet: «Закрыть
   *    заседание» stood in a finished game — 6 of 400 games with the law off. The game's last sitting is a barrier
   *    (`SittingAcks` — `endsGame`; `ParliamentPhase.spec` holds the sitting itself).
   * …and THE NIGHT OF 2026-11-24 (findings #106 / #107):
   *  · 2078100784 — Solar Farm in the tableau with its cell still being chosen, Robotic Workforce in the same hand:
   *    its playability read the farm's production box, the box threw «space not found» — the seat's whole view could
   *    not be built. A tile not on Mars yet produces nothing to copy (`SolarFarm.spec` holds the card itself);
   *  · 2078100179 — Psychrophiles' last microbe offered as payment for Soil Enrichment, whose own effect spends a
   *    microbe: the engine threw a plain Error (a 500 and a report) for what is the rules saying no. A refusal
   *    (`InputError`), with Stratospheric Birds' floater beside it (`SoilEnrichment.spec`).
   * …and THE LONG PASS OVER THE NEXT NIGHT's RANGE (2026-11-24, finding #133):
   *  · 2078201324 — Ocean Farm (Ares) bought with the last M€, and the one ocean beside a tile that charges 2 M€ for
   *    building next to it offered all the same: the pick made the engine throw «Placing here costs 2 M€». A cover
   *    of an ocean is offered only where the player can pay to place it, like every land placement
   *    (`MarsBoard.affordableTops`; `OceanFarm.spec` holds the card itself).
   * …and THE NIGHT OF 2026-11-30 (finding #248):
   *  · 2078700509 — Industrial Center (Ares) paid for with M€ where its steel would have done, and no money left for
   *    any cell beside the city (a hazard's price): the card was played, then its placement threw «No available
   *    spaces», and the next answer met «already exists». A payment that leaves too little money for the rest of the
   *    play is refused before anything is taken (`Player.playStandsAfter`; `paymentLeavesThePlay.spec`).
   * …and THE SEARCH PASS OF 2026-12-01 (findings #250 / #251, one game of 11 428 — version 2 of the space):
   *  · 1400020255 — Ares on Vastitas Borealis, late in the game, no free land cell: an ocean past the erosion
   *    threshold threw «no spaces available» in the middle of its placement, and every later ocean threw again.
   *    MarsBot's turn broke off twice, and then a seat's Aquifer. A hazard with nowhere to stand is not placed, no
   *    card is drawn for it, and the event is spent and says so (`AresHazards.spec`).
   * …and THE NIGHT OF 2026-12-03 (findings #267 / #268, one game of 8 577 — version 2 of the space):
   *  · 2079010672 — Lava Flows (Ares) on Vastitas Borealis: its own raise took the temperature from −6 °C to −2 °C,
   *    past the severe-erosion threshold, and the erosions its cells were priced by turned severe. The play had passed
   *    its gate at the mild price; its tile then found no cell the seat could pay for («No available spaces»), and the
   *    refused answer had moved the scale and the hazards. A play's own raise prices its cell
   *    (`AresHazards.madeSevereBy`; `LavaFlowsAres.spec`, `stagedPlacementParity.spec`).
   * …and THE NIGHT OF 2026-12-13, the first of the cell's judge (one game each of 7 971 — version 2 of the space; the
   * dossiers are held by `cellPaysWhatItSays.spec`):
   *  · 2080000926 (#423) — a greenery beside Deimos Down: its asteroid lands on Main Belt Asteroids, the only card that
   *    holds one, and pays a titanium the cell never named. An asteroid with one place to land is that card's to answer;
   *  · 2080001060 (#424) — one greenery raised two productions (the heat step, the ruling Greens'), and the cell promised
   *    Suitable Infrastructure's «once per action» twice;
   *  · 2080050423 (#428) — the North Pole under Development Craze, seven M€ in hand: the cell said the second bill could
   *    not be paid, and the tile's own water paid it. An offer is judged by the purse that will stand when it is asked;
   *  · 2080000578 (#422) — the plants Deimos Down takes wake MarsBot's Mons Insurance: the insurer pays for the attack,
   *    never for the tile — a law the judge knew for a seat's insurer alone.
   * …and OF THE SAME NIGHT (findings #425 / #429 / #427) — a price that met nothing, twice, and a judge a chain short:
   *  · 2080001308 — Immigrant City beside a severe hazard: the seat gave the hazard its last two energy production, and
   *    the card's own step, queued behind that question, took none. The card is paid first, the hazard is asked of what
   *    is left, and a cell the rest cannot pay for is not offered (`PlaceCityTile.productionPrice`);
   *  · 2080050798 — the same card on Arabia Terra with no energy production, built on a cove a hazard covered: the
   *    covered print pays nothing, and neither did the seat (`MarsBoard.paysEnergy`; both held by `placementDebts.spec`);
   *  · 2080020074 — World Government Advisor raised Venus and Aphrodite paid its 2 M€ as foretold: the government's act
   *    has a root of its own, which the judge did not read (`chipsArePaid.withTheWorldsActs`). No defect of the game.
   * …and THE NIGHTS OF 2026-12-14 … 24 (findings #436 … #483, thirty classes of some ninety thousand games, nine roots). What
   * was the game's is held by specs of its own (`cellPaysWhatItSays`, `effectForecast` § in the engine's own order, `CargoMechs`,
   * `SpecialPermit`, `CampaignMissionSetup`); a game of each root is replayed here:
   *  · 2080700786 (#466; #437 #447 #482) — PolderTECH Dutch's ocean named no kind of placement: the board asked no dossier for
   *    it, and what answered the ocean — Arctic Algae, behind the greenery laid after it — was held against the greenery. The
   *    ocean says its kind, a tile laid by a prompt that names none is a finding, and a reaction names the tile that woke it;
   *  · 2080810565 (#477; #455 #457) — a bonus Development Craze pays again woke Meat Industry again, and no line said so;
   *  · 2080330425 (#444) — the mech a copied Veynon Dynamics put on Cargo Mechs was recorded as Cargo Mechs' own;
   *  · 2080110978 (#438) — the rating printed at 16 % Venus is paid before the raise's own steps, and UNMI's veto was judged
   *    in the other order;
   *  · 2080920085 (#479; #436 #440 #445) — the judge set aside the ocean Development Craze pays again, dossier and all;
   *  · 2080220477 (#441; #448 #452 #462) — the city's price in production, and Tharsis Republic's answer to it, are paid behind
   *    the ocean of the colony the cell prints: past the point where the judge stopped reading;
   *  · 2080450662 (#453) — the ruling Greens' answers to the chain's later tiles were taken for the printed colony's;
   *  · 2080500654 (#456; #458) — the 0 °C ocean landed before the card's own tile, and the composer's sum was cut at the first;
   *  · 2081000950 (#480) — a data Diverted Research laid down before the tile, paid behind it.
   *  · 2082001007 — MarsBot's Lakefront Resorts answered the ocean with one of its own, and the storms' rating was the bot's;
   *  · 2082030288 — the World Government's ocean on a cell Arcadian Communities had marked: the cell said the area's three M€.
   * …and THE NIGHT OF 2026-12-25 (two keys seen again behind their cures — a second root under each):
   *  · 2081210050 (#428) — the North Pole under Development Craze again, by the greenery's standard project: its 23 M€ are taken by
   *    the press on the cell, and the dossier counted them as free for the second bill. The standing prompt's own plan is read now;
   *  · 2081220855 (#454) — no defect of the game: Lava Flows on Hellas, and the ocean its cell prints opened the judge's count again
   *    behind the card's own tile. The cut stays where the rule puts it;
   *  · 2081221057 (#460) — Special Permit's four plants over a MarsBot corporation card that held fewer, held by a game too.
   *  · 2081311179 (#505) — no defect of the game: an asteroid of the cell, put on Main Belt Asteroids by the player's own pick of two
   *    holders, and the titanium that card answers with. The picker had said it; the cell cannot. The picker's word has a judge now (`P-pick`).
   *  · 2081420616 (#519, #520) — Icy Impactors with MarsBot first: the ocean is the seat's, its cell the first player's to choose, and the cells were
   *    asked of the chooser — one under the bot's own Land Claim (a cove of Arabia Terra) was picked, and the engine refused the seat its own answer.
   */
  // (A test each, like the reload's: twelve whole games under one bound of a minute ran into it on a busy machine.)
  for (const seed of [55496, 50337, 51456, 50926, 50072, 51755, 2078000753, 70034, 2078100784, 2078100179, 2078201324, 2078700509]) {
    it(`a find of the long runs stays closed — seed ${seed} (what it was: the list above)`, () => {
      const result = runFuzzGame(fuzzConfig(seed, {maxSteps: 4000}));
      expect(result.end, `seed ${seed}`).to.eq('ended');
      expect(result.violations.map((violation) => violation.key), `seed ${seed}`).to.deep.eq([]);
    }).timeout(60_000);
  }
  for (const seed of [1400020255, 2079010672, 2080000926, 2080001060, 2080050423, 2080000578, 2080001308, 2080050798, 2080020074,
    2080700786, 2080810565, 2080330425, 2080110978, 2080920085, 2080220477, 2080450662, 2080500654, 2081000950,
    2082001007, 2082030288, 2081210050, 2081220855, 2081221057, 2081200897, 2081250846, 2081311179, 2081420616]) {
    it(`a find of the long runs stays closed — seed ${seed}, of version 2 (what it was: the list above)`, () => {
      const result = runFuzzGame(fuzzConfig(seed, {space: 2, maxSteps: 4000}));
      expect(result.end, `seed ${seed}`).to.eq('ended');
      expect(result.violations.map((violation) => violation.key), `seed ${seed}`).to.deep.eq([]);
    }).timeout(60_000);
  }

  /*
   * RELOAD EQUIVALENCE's FINDS, HELD (2026-11-22 — 120 whole games, 15 568 saves loaded and held against the live
   * table): in the Parliament a law's free colony was built on Europa, the build's ocean was still ASKED — by the
   * deferred queue, which no save holds — and the sitting saved (another seat was offered its early close). Loaded,
   * the sitting adjourned with the ocean never placed (118); the same with a production to lose (113) and a resource
   * to choose (177). `Game.save` takes no save while a question only the queue can ask stands.
   * …and the long run with the check on (381 games): a sitting saved in the SOLAR phase — a seat closing its sitting
   * while the first player still chose the World Government's step — and the load fell through to «the action phase»:
   * the step was never asked again (90013). A load re-asks it, as it does a draft's pick (`ReloadSolarPhase.spec`).
   */
  // (A test each: one bound for all five was under twice what they take, and a slow machine ran into it.)
  const LIVE_QUESTION_SEEDS: ReadonlyArray<readonly [number, string]> = [
    [113, 'a queue\'s question under the sitting\'s save'],
    [118, 'a queue\'s question under the sitting\'s save'],
    [177, 'a queue\'s question under the sitting\'s save'],
    // (…and the save its sitting left behind it, which a restart comes back to: 'R-alive', 2026-11-30.)
    [90013, 'the Solar phase'],
    // (The first night on CI: the law holds a save while the chain has work left, asked or not.)
    [2077900043, 'the chairmanship\'s save over a trade\'s colony bonus still queued'],
  ];
  for (const [seed, what] of LIVE_QUESTION_SEEDS) {
    it(`a save, loaded, asks every seat the live question — seed ${seed} (${what})`, () => {
      const result = runFuzzGame(fuzzConfig(seed, {maxSteps: 4000}), {reload: {every: 1}});
      expect(result.end, `seed ${seed}`).to.eq('ended');
      expect(result.reload?.judged, `seed ${seed}: saves were judged`).to.be.greaterThan(50);
      expect(result.violations.map((violation) => violation.key), `seed ${seed}`).to.deep.eq([]);
    }).timeout(120_000);
  }

  /*
   * MARSBOT'S TURNS ARE PACED ON THE PRODUCT'S TABLES, as the server paces them: each answer before one returns with
   * the turn PENDING and saved so. The pace is never the game's — the same seed plays the same game to its end — and
   * what it adds is states no inline game stands in: a save with a turn pending, and the save the server takes AFTER
   * a turn. That one held a real defect: a turn that ended the generation was saved with the next research already
   * dealt, and a load threw the cards away and dealt others (960001 — `PacedResearchReload.spec`).
   */
  it('a paced game is the same game as an inline one — and its pending saves are judged', () => {
    const tables = Array.from({length: 12}, (_, i) => fuzzConfig(970000 + i, {space: 2, viewEvery: 50}))
      .filter((config) => config.options.automa !== undefined).slice(0, 3);
    expect(tables).to.have.length(3);
    for (const config of tables) {
      const paced = runFuzzGame(config, {reload: {every: 1}});
      const inline = runFuzzGame(config, {paced: false});
      expect(paced.digest, `seed ${config.seed}`).to.eq(inline.digest);
      expect(paced.botTurns, `seed ${config.seed}: turns taken by themselves`).to.be.greaterThan(20);
      expect(inline.botTurns, `seed ${config.seed}: inline, none`).to.eq(0);
      expect(paced.reload?.pending, `seed ${config.seed}: pending saves loaded and judged`).to.be.greaterThan(20);
      expect(paced.violations.map((violation) => violation.key), `seed ${config.seed}`).to.deep.eq([]);
    }
    expect(runFuzzGame({...fuzzConfig(7, {maxSteps: 60})}).botTurns, 'version 1 is inline, as it always was').to.eq(0);
  }).timeout(60_000);

  it('R-pending — a pending save whose load does not take the turn', () => {
    const proto = Game.prototype as unknown as {resolveBotTurnOnLoad: () => void};
    const real = proto.resolveBotTurnOnLoad;
    const config = fuzzConfig(970000, {space: 2, maxSteps: 80, viewEvery: 50});
    expect(config.options.automa, 'MarsBot sits at this table').not.to.eq(undefined);
    proto.resolveBotTurnOnLoad = () => {};
    try {
      const result = runFuzzGame(config, {reload: {every: 1}});
      expect(result.reload?.pending, 'pending saves were judged').to.be.greaterThan(0);
      expect(result.violations.map((violation) => violation.invariant)).to.include('R-pending');
    } finally {
      proto.resolveBotTurnOnLoad = real;
    }
  }).timeout(30_000);

  it('the paced run\'s find stays closed — seed 960001 of version 2 (a generation MarsBot ends deals its research once)', () => {
    const result = runFuzzGame(fuzzConfig(960001, {space: 2, maxSteps: 4000}), {reload: {every: 1}});
    expect(result.end).to.eq('ended');
    expect(result.reload?.judged, 'saves were judged').to.be.greaterThan(50);
    expect(result.violations.map((violation) => violation.key)).to.deep.eq([]);
  }).timeout(60_000);

  // (Version 2's first find: five seats of the test mode, 8 corporations each — the last two were dealt none and never
  // asked, and the table stood dead from its first minute. The defect is held by `tests/server/OpeningDeal.spec.ts`.)
  /*
   * MARSBOT'S TURN BEGINS ON A DRAINED QUEUE (2026-11-30, the first search with every save of it looked at): MarsBot
   * opened a generation, its Spire placed a city before the first turn, and a seat's Tharsis Republic stood queued
   * under the bot's pending turn — paid late, and the pending turn never saved (`MarsBotTurnQueue.spec` holds it).
   */
  it('a find of version 2 stays closed — seed 970176 (what Spire sets off is paid before the bot\'s turn is due)', () => {
    const result = runFuzzGame(fuzzConfig(970176, {space: 2, maxSteps: 4000}), {reload: {every: 1}});
    expect(result.end).to.eq('ended');
    expect(result.violations.map((violation) => violation.key)).to.deep.eq([]);
  }).timeout(120_000);

  it('the first find of version 2 stays closed — seed 950170 (a seat dealt no corporation is never asked)', () => {
    const result = runFuzzGame(fuzzConfig(950170, {space: 2, maxSteps: 4000}), {reload: {every: 1}});
    expect(result.end).to.eq('ended');
    expect(result.violations.map((violation) => violation.key)).to.deep.eq([]);
  }).timeout(60_000);

  /*
   * ONCE PER ACTION IS THE ACTION WITH ITS TAIL (#380, the night of 2026-12-09 — 8 774 games, one class): at «Take your
   * first action» the live table promised nothing for Suitable Infrastructure, and its save, loaded, promised «+2 M€».
   * The work MarsBot's Before-Action-Phase box queued ahead of the seat's turn drained after the turn had counted
   * itself, and its production was booked as the seat's first action (`SuitableInfrastructure.spec` holds the defect).
   */
  for (const [seed, what] of [
    [2079950621, 'Noctis City beside a tile that charges for a placement next to it, and no money left for that (#406, #407)'],
    [2079951032, 'a corporation\'s trade door offered for a colony only the Unity action\'s step reaches (#408)'],
    [2079920639, 'Strategic Base Planning\'s own price, asked after its colony had taken the money (#404, #405)'],
  ] as const) {
    it(`a find of version 2 stays closed — seed ${seed} (${what})`, () => {
      expect(runFuzzGame(fuzzConfig(seed, {space: 2, maxSteps: 4000}), {}).violations.map((violation) => violation.what)).to.deep.eq([]);
    }).timeout(60_000);
  }

  it('a find of version 2 stays closed — seed 2079600906 (what stands queued ahead of a turn is not its first action)', () => {
    const result = runFuzzGame(fuzzConfig(2079600906, {space: 2, maxSteps: 4000}), {reload: {every: 1}});
    expect(result.end).to.eq('ended');
    expect(result.reload?.judged, 'saves were judged').to.be.greaterThan(50);
    expect(result.violations.map((violation) => violation.key)).to.deep.eq([]);
  }).timeout(120_000);

  it('every baseline row says why it may stand', () => {
    for (const [key, row] of Object.entries(BASELINE.classes)) {
      expect(row.why, key).to.be.a('string').and.not.eq('');
      expect(row.firstSeed, key).to.be.a('number');
    }
  });

  // ONE SEED AGAIN, for a triage: `TM_FUZZ_REPLAY=<seed> [TM_FUZZ_STEPS=…] npm run fuzz:engine` prints what that game
  // named — each violation with the answer that produced it and the steps before it.
  const replaySeed = process.env.TM_FUZZ_REPLAY;
  // (Both are DEFINED only when asked for: the suite's own run must not carry two tests that are pending for ever.)
  const replayOneSeed = async () => {
    // (With `TM_FUZZ_RELOAD` the replay judges the saves too — a class of the reload check is named only with it on.)
    const reloadEvery = Number(process.env.TM_FUZZ_RELOAD ?? 0);
    const result = runFuzzGame(fuzzConfig(Number(replaySeed), {space: askedSpace(), maxSteps: Number(process.env.TM_FUZZ_STEPS ?? 4000)}),
      reloadEvery > 0 ? {reload: {every: reloadEvery}, snapshots: SNAPSHOTS} : {});
    // (…and the pages' reads, off the copies it loads: a class of theirs is named with it on.)
    await judgeReads(result);
    // (…and the game again in batches, as the long run plays it beside the reload check: a `B-parted` class is named
    // by the twin alone — a replay without it played the seed and named nothing, #374.)
    if (reloadEvery > 0) {
      addTwin(newReport(), result, batchTwin(fuzzConfig(Number(replaySeed), {space: askedSpace(), maxSteps: Number(process.env.TM_FUZZ_STEPS ?? 4000), viewEvery: 1_000_000})));
    }
    delete result.snapshots;
    const {violations, config, ...rest} = result;
    console.log(JSON.stringify({config, ...rest, refusals: undefined}, null, 1));
    for (const violation of violations) {
      const {config: _config, trace, ...what} = violation;
      console.log(`\n── ${violation.key} (${violation.count}×)`);
      console.log(JSON.stringify(what, null, 1));
      console.log(trace.slice(-Number(process.env.TM_FUZZ_TRACE ?? 8)).map((step) => `   ${step.step} ${step.seat} ${step.phase}/${step.generation} ${step.type} «${step.title}» [${step.source}] ${step.outcome}${step.error !== undefined ? ` (${step.error})` : ''}\n       ${step.answer}`).join('\n'));
    }
  };
  if (replaySeed !== undefined) {
    it('REPLAY ONE SEED (TM_FUZZ_REPLAY)', replayOneSeed).timeout(0);
  }

  // ONE CAMPAIGN AGAIN: `TM_FUZZ_CAMPAIGN=<seed> npm run fuzz:engine` — a class marked `campaign` is replayed by this.
  const campaignSeed = process.env.TM_FUZZ_CAMPAIGN;
  if (campaignSeed !== undefined) {
    it('REPLAY ONE CAMPAIGN (TM_FUZZ_CAMPAIGN)', async () => {
      const campaign = await playCampaign(Number(campaignSeed), {reload: Number(process.env.TM_FUZZ_RELOAD ?? 1)});
      const {missions, ...rest} = campaign;
      console.log(JSON.stringify({...rest, missions: missions.map(({config, violations, steps, end, generation}) =>
        ({board: config.options.boardName, humans: config.humans, steps, end, generation, violations: violations.map((violation) => violation.what)}))}, null, 1));
    }).timeout(0);
  }

  // A SHRUNK CASE AGAIN, off a run's report: `TM_FUZZ_CASE=<report>.json [TM_FUZZ_KEY=<class>] npm run fuzz:engine`
  // plays the smallest game of the class (or of every class that has one) and prints it, with what it named.
  const caseFile = process.env.TM_FUZZ_CASE;
  if (caseFile !== undefined) {
    it('REPLAY THE SHRUNK CASES OF A REPORT (TM_FUZZ_CASE / TM_FUZZ_KEY)', () => {
      const report = JSON.parse(fs.readFileSync(caseFile, 'utf8')) as FuzzReport;
      const cases = report.classes.flatMap((entry) => (entry.shrunk === undefined || (process.env.TM_FUZZ_KEY ?? entry.key) !== entry.key ? [] : [entry.shrunk]));
      expect(cases.length, 'shrunk cases in the report').to.be.greaterThan(0);
      for (const {case: {key, config, tape}, trace} of cases) {
        const result = runFuzzGame(config, {tape, reload: {every: 1}});
        const named = result.violations.map((violation) => violation.key);
        console.log(`\n── ${key} — ${named.includes(key) ? 'NAMED AGAIN' : `not named (${named.join(', ') || 'nothing'})`}`);
        console.log(trace.map((line) => `   ${line}`).join('\n'));
      }
    }).timeout(0);
  }

  const theLongRun = async () => {
    const games = Number(process.env.TM_FUZZ_GAMES ?? 200);
    const firstSeed = Number(process.env.TM_FUZZ_SEED ?? 1000);
    const maxSteps = Number(process.env.TM_FUZZ_STEPS ?? 4000);
    const minutes = Number(process.env.TM_FUZZ_MINUTES ?? 0);
    const viewEvery = Number(process.env.TM_FUZZ_VIEW_EVERY ?? 5);
    const reloadEvery = Number(process.env.TM_FUZZ_RELOAD ?? 0);
    const out = process.env.TM_FUZZ_OUT;
    const space = askedSpace();
    const started = Date.now();
    const report = newReport();
    // (`complete` — written once the last game is over: a report without it is a run that was stopped, and the gate
    // of the night says so — scripts/ci/fuzz-gate.mjs.)
    const write = (complete: boolean = false) => {
      if (out !== undefined && out !== '') {
        fs.mkdirSync(path.dirname(path.resolve(out)), {recursive: true});
        fs.writeFileSync(out, JSON.stringify({at: new Date().toISOString(), firstSeed, space, maxSteps, viewEvery, reloadEvery, complete, wallSeconds: Math.round((Date.now() - started) / 1000), ...report}, null, 2));
      }
    };
    for (let i = 0; i < games; i++) {
      if (minutes > 0 && Date.now() - started > minutes * 60_000) {
        break;
      }
      const result = runFuzzGame(fuzzConfig(firstSeed + i, {space, maxSteps, viewEvery}),
        reloadEvery > 0 ? {reload: {every: reloadEvery}, snapshots: SNAPSHOTS} : {});
      judgeRefusals(result);
      await judgeReads(result);
      // (One game in ten again, in batches: a twin plays its game twice.)
      if (reloadEvery > 0 && i % TWIN_EVERY === 0) {
        addTwin(report, result, batchTwin(fuzzConfig(firstSeed + i, {space, maxSteps, viewEvery: 1_000_000})));
      }
      addToReport(report, result);
      // (…and one game in forty is the first of a whole campaign: `campaignFuzz.ts` — the same seed.)
      if (reloadEvery > 0 && i % CAMPAIGN_EVERY === 0) {
        addCampaign(report, await playCampaign(firstSeed + i, {maxSteps, reload: reloadEvery, viewEvery}));
      }
      // (The engine's saves and broadcasts settle as promises: let them go between games, or they pile up.)
      await new Promise((resolve) => setImmediate(resolve));
      if ((i + 1) % 25 === 0) {
        write();
        console.log(`    … ${report.games} games, ${report.steps} steps, ${report.classes.length} class(es), ${Math.round((Date.now() - started) / 1000)} s`);
      }
    }
    // THE SMALLEST GAME OF EACH NEW CLASS (`shrink.ts`) — a read's has no tape to shrink.
    for (const entry of report.classes.filter((one) => BASELINE.classes[one.key] === undefined && !one.invariant.startsWith('P-')).slice(0, SHRUNK_CLASSES)) {
      const shrunk = shrink(fuzzConfig(entry.firstSeed, {space, maxSteps, viewEvery}), entry.key, reloadEvery > 0 ? {reload: {every: 1}} : {}, SHRINK_LIMITS);
      if (shrunk !== undefined) {
        entry.shrunk = describeShrunk(shrunk);
        console.log(`    shrunk — ${entry.key}: ${shrunk.answers} answer(s), from ${shrunk.from}, in ${shrunk.runs} games`);
      }
    }
    write(true);
    console.log(summary(report).split('\n').map((line) => `    ${line}`).join('\n'));
    const unknown = unknownClasses(report);
    expect(unknown, `the long run named ${unknown.length} class(es) that are not in engineFuzzBaseline.json:\n    ${unknown.join('\n    ')}\n`).to.deep.eq([]);
  };
  if (replaySeed === undefined && (process.env.TM_FUZZ_GAMES !== undefined || process.env.TM_FUZZ === '1')) {
    it('THE LONG RUN (TM_FUZZ_GAMES / TM_FUZZ_SEED / TM_FUZZ_STEPS / TM_FUZZ_MINUTES / TM_FUZZ_VIEW_EVERY / TM_FUZZ_RELOAD / TM_FUZZ_OUT)', theLongRun).timeout(0);
  }
});
