import {expect} from 'chai';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

/**
 * A FINDING NAMES ITS OWN PROOF (docs/claude/ci-findings.md § 2, § 3b).
 *
 * The ci-fix lane lands a fix when the re-run its ISSUE names is green — so the run that FOUND a defect must say
 * which re-run would prove a fix (scripts/ci/findings.mjs `proof`), and must say it safely: the e2e workflow puts
 * the test's title inside a shell word. A finding that lost its proof would be un-landable; a title that reached the
 * shell raw would be a command.
 */
type Finding = {key: string, kind: string, title: string, body: string, proof?: {workflow: string, inputs: Record<string, string>}};

const dir = mkdtempSync(join(tmpdir(), 'ci-findings-'));

function findingsOf(command: string, report: unknown, ...flags: Array<string>): Array<Finding> {
  const file = join(dir, `${command}.json`);
  writeFileSync(file, JSON.stringify(report));
  return JSON.parse(execFileSync(process.execPath, ['scripts/ci/findings.mjs', command, file, ...flags], {encoding: 'utf8'})).findings;
}

/** Several input files of one command (`from-sentry`: a file per environment). */
function findingsOfFiles(command: string, reports: ReadonlyArray<unknown>, ...flags: Array<string>): Array<Finding> {
  const files = reports.map((report, i) => {
    const file = join(dir, `${command}-${i}.json`);
    writeFileSync(file, JSON.stringify(report));
    return file;
  });
  return JSON.parse(execFileSync(process.execPath, ['scripts/ci/findings.mjs', command, ...files, ...flags], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']})).findings;
}

describe('ci findings: a finding names its proof', function() {
  // Each case starts one node process — a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);

  const monkeyReport = {
    totals: {notCured: 0},
    classes: {'wait-graph/ceiling/x': {tier: 'defect', tests: 1, records: 1, first: {title: 'monkey · hydro-terminal-surge', seed: 'fz0:hydro-terminal-surge', line: 'a line'}}},
    diff: {newClasses: ['wait-graph/ceiling/x']},
  };

  it('a class of the freeze gate is proven by the gate on its table and seed', () => {
    const [finding] = findingsOf('from-monkey', monkeyReport, '--source', 'freeze-gate', '--context', 'seed fz0');
    expect(finding.key).to.eq('freeze-gate|class|wait-graph/ceiling/x');
    expect(finding.proof).to.deep.eq({workflow: 'Freeze gate', inputs: {seeds: 'fz0', only: '^hydro-terminal-surge$'}});
  });

  /*
   * A KNOWN CLASS ON A TABLE ITS ROW DOESN'T NAME IS NAMED (#257): the gate is red by it (`monkey-report.newOnTables`),
   * and the class is no new one, so `newClasses` never holds it. One finding per class and table, proven on that table.
   */
  it('the gate red by a known class on another table files that class and table — never «nothing named»', () => {
    const REDS = 'mandatory-gate/overdue/task:card-select-$n-cards-to-discard-reds';
    const report = {
      totals: {notCured: 0},
      classes: {[REDS]: {tier: 'defect', tests: 2, records: 2, onTables: ['red-lawyers', 'reprocessing-plant-locked'],
        first: {title: 'monkey · red-lawyers', seed: 'd20261201:red-lawyers', line: 'the first presentation … did not come in its bound'}}},
      diff: {newClasses: [], newOnTables: [{cls: REDS, tables: ['reprocessing-plant-locked'], known: ['red-lawyers']}]},
    };
    const findings = findingsOf('from-monkey', report, '--source', 'freeze-gate', '--context', 'seed d20261201', '--gate-red');
    expect(findings.map((finding) => [finding.key, finding.kind])).to.deep.eq([[`freeze-gate|class-table|${REDS}|reprocessing-plant-locked`, 'new-table']]);
    expect(findings[0].title).to.eq(`[freeze-gate] a known class on a new table: ${REDS} (reprocessing-plant-locked)`);
    expect(findings[0].proof).to.deep.eq({workflow: 'Freeze gate', inputs: {seeds: 'd20261201', only: '^reprocessing-plant-locked$'}});
    expect(findings[0].body).to.include('known on: `red-lawyers`');
  });

  /*
   * THE ONE-OWNER LAW, BROKEN, IS NAMED (issue #84): the gate's red by the law carried no cause class, so the night
   * it first failed was filed as «red with nothing named». The finding is the verdict, its tables and its proof.
   */
  it('the gate red by the one-owner law files the verdict with its tables — never «nothing named»', () => {
    const lawReport = {
      totals: {notCured: 0},
      classes: {},
      diff: {newClasses: []},
      owner: {
        verdicts: {'pad-MISS': 1, 'band-APART': 1, 'pad-agree': 40},
        disagreements: [
          {what: 'pad:startSequence — pad-MISS:section:board: says «start», painted «section:board»', walks: 1, tables: ['venus-l1-shade-start'], facts: 'frames [start] · host start'},
          {what: 'band:startSequence — band-APART:own:start>section:board: says «start», painted «section:board»', walks: 1, tables: ['venus-l1-shade-start'], facts: ''},
        ],
      },
    };
    const findings = findingsOf('from-monkey', lawReport, '--source', 'freeze-gate', '--context', 'seed fz1', '--gate-red',
      '--repro', 'npm run gate:freeze -- --seed <seed> --only \'^<table>$\' --skip-replays');
    expect(findings.map((finding) => finding.key)).to.deep.eq(['freeze-gate|owner-law|pad-MISS', 'freeze-gate|owner-law|band-APART']);
    expect(findings.every((finding) => finding.kind === 'owner-law'), 'never a broken run').to.eq(true);
    expect(findings[0].title).to.eq('[freeze-gate] the one-owner law: pad-MISS (venus-l1-shade-start)');
    expect(findings[0].proof).to.deep.eq({workflow: 'Freeze gate', inputs: {seeds: 'fz1', only: '^venus-l1-shade-start$'}});
    expect(findings[0].body).to.include('frames [start] · host start');
    expect(findings[0].body).to.include('npm run gate:freeze -- --seed fz1 --only \'^venus-l1-shade-start$\' --skip-replays');
  });

  it('…and a law at zero adds nothing: a red with no class and no law is still «nothing named»', () => {
    const quiet = {totals: {notCured: 0}, classes: {}, diff: {newClasses: []}, owner: {verdicts: {'pad-agree': 12, 'pad-MISS': 0}, disagreements: []}};
    const findings = findingsOf('from-monkey', quiet, '--source', 'freeze-gate', '--context', 'seed fz1', '--gate-red');
    expect(findings.map((finding) => finding.kind)).to.deep.eq(['broken-run']);
  });

  /*
   * THE ENGINE FUZZ FILES BY SEED (FREEZE ZERO, stage 5): a class the baseline does not hold is one finding, proven by
   * that very seed played again — with the reload check on when it was the reload's.
   */
  it('a class of the engine fuzz is a finding by its seed — replayable, and proven by the same game', () => {
    const fuzzReport = {
      games: 381, firstSeed: 90000, space: 2,
      classes: [
        {key: 'R|solar|seat|(nothing)|or «Take your first action»', invariant: 'R', count: 1, games: 1, firstSeed: 90013, first: {step: 309, what: 'the save, loaded, asks the seat something else'}},
        {key: 'I3|known|row', invariant: 'I3', count: 2, games: 2, firstSeed: 90001, first: {step: 4, what: 'by design'}},
        {key: 'I4|or|x|TypeError: boom', invariant: 'I4', count: 1, games: 1, firstSeed: 90077, first: {step: 12, what: 'an answer made the engine throw', error: 'TypeError: boom'}},
      ],
    };
    const baseline = join(dir, 'fuzz-baseline.json');
    writeFileSync(baseline, JSON.stringify({classes: {'I3|known|row': {why: 'by design', firstSeed: 6}}}));
    const findings = findingsOf('from-fuzz', fuzzReport, '--baseline', baseline, '--context', 'seed 90000');
    expect(findings.map((finding) => finding.key), 'the baseline\'s row is no finding').to.deep.eq([
      'engine-fuzz|class|R|solar|seat|(nothing)|or «Take your first action»', 'engine-fuzz|class|I4|or|x|TypeError: boom']);
    expect(findings[0].proof).to.deep.eq({workflow: 'Engine fuzz', inputs: {seed: '90013', space: '2', games: '1', minutes: '0', reload: '1'}});
    expect(findings[0].body).to.include('TM_FUZZ_RELOAD=1 TM_FUZZ_SPACE=2 TM_FUZZ_REPLAY=90013 npm run fuzz:engine');
    expect(findings[1].proof?.inputs.reload).to.eq('0');
    expect(findings[1].body).to.include('TM_FUZZ_SPACE=2 TM_FUZZ_REPLAY=90077 npm run fuzz:engine');
    expect(findings[1].body).to.include('TypeError: boom');
  });

  it('a class a campaign named is replayed by its campaign — and proven by the same seed\'s game and campaign', () => {
    const [finding] = findingsOf('from-fuzz', {
      games: 1, firstSeed: 7, space: 2,
      classes: [{key: 'K-launch|blocked', invariant: 'K-launch', count: 1, games: 1, firstSeed: 1200002, campaign: true, first: {step: 0, what: 'a mission is blocked (mission 2)'}}],
    });
    expect(finding.body).to.include('TM_FUZZ_CAMPAIGN=1200002 npm run fuzz:engine').and.not.include('TM_FUZZ_REPLAY');
    expect(finding.proof?.inputs).to.deep.include({seed: '1200002', games: '1', reload: '1', space: '2'});
  });

  it('a class of the batch twin is replayed and proven with the reload check on — the twin plays beside it only (#374)', () => {
    const [finding] = findingsOf('from-fuzz', {
      games: 1, firstSeed: 7, space: 2,
      classes: [{key: 'B-parted|or|or|.activePlayer', invariant: 'B-parted', count: 1, games: 1, firstSeed: 2079520090, first: {step: 82, what: 'an answer by itself leads to another table'}}],
    });
    expect(finding.body).to.include('TM_FUZZ_RELOAD=1 TM_FUZZ_SPACE=2 TM_FUZZ_REPLAY=2079520090 npm run fuzz:engine');
    expect(finding.proof?.inputs, 'a proof without the twin plays the seed and names nothing — a false «cured»').to.deep.include({seed: '2079520090', games: '1', reload: '1'});
  });

  // …AND BY ITS SMALLEST GAME (`tests/fuzz/shrink.ts`): the table's rules it needs, and every answer that leads to it.
  it('a class that was shrunk shows its smallest game — the table, the answers, and how to play it again', () => {
    const [finding] = findingsOf('from-fuzz', {
      games: 1, firstSeed: 7, space: 2,
      classes: [{
        key: 'I1|or|action-menu', invariant: 'I1', count: 3, games: 2, firstSeed: 7, first: {step: 212, what: 'the table stands dead'},
        shrunk: {
          answers: 4, from: 212, runs: 180, humans: 1, rules: {boardName: 'tharsis', venusNextExtension: true},
          trace: ['0 blue research/1 initialCards « » [start:initialCards] accepted: {"type":"initialCards"}', '3 blue action/1 or «Take your first action» [action-menu] accepted: {"type":"or"}'],
        },
      }],
    });
    expect(finding.body).to.include('4 answer(s), from 212').and.to.include('`boardName`: tharsis').and.to.include('`venusNextExtension`: true');
    expect(finding.body).to.include('3 blue action/1 or');
    expect(finding.body, 'a shrunk game is played again from the run\'s report').to.include('TM_FUZZ_CASE=');
  });

  // A SEED NAMES A TABLE IN ONE VERSION OF THE CONFIG SPACE: played in another one it is another game, and the proof of
  // a fix would be green on a table that never had the defect. A report from before the versions is of the first.
  it('…by its seed AND the version of the tables — a report that names none is of version 1', () => {
    const [finding] = findingsOf('from-fuzz', {
      games: 1, firstSeed: 7,
      classes: [{key: 'I1|old', invariant: 'I1', count: 1, games: 1, firstSeed: 7, first: {step: 1, what: 'a table that asks nobody'}}],
    });
    expect(finding.proof?.inputs.space).to.eq('1');
    expect(finding.body).to.include('TM_FUZZ_SPACE=1 TM_FUZZ_REPLAY=7 npm run fuzz:engine');
  });

  // THE NIGHT'S GATE (scripts/ci/fuzz-gate.mjs) names what the night was short of; each is a finding of its own, filed
  // once — never as «red with nothing named». Its classes are filed by their seeds, above: the gate only counts them.
  it('what the gate of a night says it was short of is filed, a reason each — its classes by their own seeds', () => {
    const findings = findingsOf('from-fuzz', {
      games: 900, steps: 1_000, space: 2, firstSeed: 1000,
      classes: [{key: 'I1|new', invariant: 'I1', count: 1, games: 1, firstSeed: 1003, first: {step: 2, what: 'a table that asks nobody'}}],
      gate: {floor: 1_500_000, reasons: [
        {kind: 'volume', what: '1000 answers — a night is held to 1500000'},
        {kind: 'unplayed', what: '1 name(s) nobody played in any shard, and no reason says why: milestones:Martian'},
        {kind: 'classes', what: '1 violation class(es) the baseline does not hold: I1|new (seed 1003)'},
      ]},
    }, '--context', 'a night');
    expect(findings.map((finding) => finding.key)).to.deep.eq(['engine-fuzz|class|I1|new', 'engine-fuzz|gate|volume', 'engine-fuzz|gate|unplayed']);
    const [, volume, unplayed] = findings;
    expect([volume.kind, volume.proof], 'a narrowed run could not prove it').to.deep.eq(['fuzz-gate', undefined]);
    expect(volume.body).to.include('1000 answers — a night is held to 1500000');
    expect(unplayed.body).to.include('milestones:Martian');
    expect(findingsOf('from-fuzz', {games: 1, classes: [], gate: {floor: 0, reasons: []}})).to.deep.eq([]);
  });

  // A NIGHT NOBODY JUDGED is one finding, whatever its seed: the day's own number in its key would open a new issue
  // every night for one broken run.
  it('a fuzz run that left no report is one finding for every night — its seed is in its words, not in its key', () => {
    const broken = (context: string) => JSON.parse(execFileSync(process.execPath,
      ['scripts/ci/findings.mjs', 'from-fuzz', join(dir, 'no-such-report.json'), '--context', context], {encoding: 'utf8'})).findings as Array<Finding>;
    const [tonight] = broken('seed 2078700000 · version 2');
    const [tomorrow] = broken('seed 2078800000 · version 2');
    expect([tonight.key, tonight.kind]).to.deep.eq(['engine-fuzz|broken-run|', 'broken-run']);
    expect(tomorrow.key).to.eq(tonight.key);
    expect(tonight.body).to.include('seed 2078700000 · version 2');
  });

  // …and a night whose plan failed, or whose gate never spoke, leaves NO findings file at all: nothing to file was
  // filed as nothing, and a red night read as a quiet one. A night that was judged leaves a file, empty or not.
  it('`file --none-is-broken`: no findings file at all is a broken run — an empty one is a quiet night', () => {
    // (As by hand: in a run of GitHub the ref decides whether anything is filed, which has its own test.)
    const filed = (...args: Array<string>) => execFileSync(process.execPath, ['scripts/ci/findings.mjs', 'file', '--dry', ...args],
      {encoding: 'utf8', env: {...process.env, GITHUB_REF: ''}});
    const empty = join(dir, 'empty-findings.json');
    writeFileSync(empty, JSON.stringify({source: 'engine-fuzz', context: '', run: {id: '', url: '', sha: ''}, findings: []}));

    expect(filed('--none-is-broken', 'engine-fuzz')).to.include('OPEN  [engine-fuzz] the run produced no verdict');
    expect(filed('--none-is-broken', 'engine-fuzz', empty), 'a judged night').to.include('1 file(s), 0 finding(s)').and.not.include('OPEN');
    expect(filed(), 'a run by hand: whoever started it reads it').to.include('0 file(s), 0 finding(s)').and.not.include('OPEN');
  });

  /*
   * THE WHOLE GAMES (FREEZE ZERO, stage 6 — the autopilot's pass speaks the monkey's report): a class is repeated by
   * its GAME, and what fails a whole game without being a cause class — a table nobody could move, the last line
   * taken — is filed by name.
   */
  it('a class of the autopilot is repeated by its game; a STUCK game and a rebuild are findings by name', () => {
    const report = {
      totals: {notCured: 0},
      classes: {'wait-graph/ceiling/x': {tier: 'defect', tests: 1, records: 1, first: {title: 'autopilot · game 12', seed: 'ap0:12', line: 'a line'}}},
      diff: {newClasses: ['wait-graph/ceiling/x']},
      autopilot: {games: 3, finished: 2, capped: [], rebuilds: 2, stuck: ['autopilot · game 7 (ap0:7) — generation 6, research, 480 presses']},
    };
    const findings = findingsOf('from-monkey', report, '--source', 'autopilot', '--context', 'bottle · ap0 · games 1+24',
      '--repro', 'gh workflow run Autopilot -f from=<game> -f games=1');
    expect(findings.map((finding) => [finding.key, finding.kind])).to.deep.eq([
      ['autopilot|class|wait-graph/ceiling/x', 'new-class'],
      ['autopilot|stuck|autopilot · game 7 (ap0:7)', 'failed'],
      ['autopilot|rebuilds', 'failed'],
    ]);
    expect(findings[0].proof, 'a game is no table of the monkey — no proof of another workflow is named').to.eq(undefined);
    expect(findings[0].body).to.contain('gh workflow run Autopilot -f from=12 -f games=1');
    expect(findings[1].body).to.contain('gh workflow run Autopilot -f from=7 -f games=1');
    expect(findings[2].title).to.eq('[autopilot] the last line was taken in a whole game (2 rebuild(s))');
    // …and a clean pass of whole games files nothing.
    expect(findingsOf('from-monkey', {totals: {notCured: 0}, classes: {}, diff: {newClasses: []}, autopilot: {games: 3, finished: 3, capped: [], stuck: [], rebuilds: 0}},
      '--source', 'autopilot')).to.deep.eq([]);
  });

  /*
   * STAGE M (the fresh look's audit, 2026-11-28 — A1, A7): what the gate now refuses is FILED, by name. A screen the
   * door had to answer three times is ONE finding per screen (its class is the screen — game 632 stood on it for four
   * generations and no issue existed); a game that ended on the pilot's cap is not a game that was played; a pass
   * that is not whole — a shard that died, a harness that threw, a file cut short — is said, never a quiet night.
   */
  it('a screen that could not be answered, a capped game and a pass that is not whole are findings by name', () => {
    const bar = 'frames parliament:browse · bar «ПарламентAВыполняется…» · grey Enter';
    const report = {
      totals: {notCured: 0, tests: 46, thrown: ['autopilot · game 9']},
      classes: {}, diff: {newClasses: []}, expect: 48, unreadable: ['cause-classes/game-11-r0.json'],
      autopilot: {games: 45, finished: 44, rebuilds: 0, stuck: [],
        capped: ['autopilot · game 632 (ap0:632) — generation 8, drafting, 3200 presses'],
        doorStuck: [`autopilot · game 632 (ap0:632) — the door answered 24× under «${bar}»`, `autopilot · game 640 (ap0:640) — the door answered 3× under «${bar}»`]},
    };
    const findings = findingsOf('from-monkey', report, '--source', 'autopilot', '--context', 'browser · ap0 · games 585+48',
      '--repro', 'gh workflow run Autopilot -f from=<game> -f games=1');
    expect(findings.map((finding) => [finding.key, finding.kind])).to.deep.eq([
      [`autopilot|unanswerable-screen|${bar}`, 'failed'],
      ['autopilot|capped', 'failed'],
      ['autopilot|not-whole|browser · ap0', 'broken-run'],
    ]);
    expect(findings[0].title).to.eq(`[autopilot] a screen that could not be answered: ${bar}`);
    expect(findings[0].body, 'both games stood on it — one finding, the first game to repeat').to.contain('game 640').and.to.contain('gh workflow run Autopilot -f from=632 -f games=1');
    expect(findings[1].body).to.contain('game 632 (ap0:632) — generation 8, drafting, 3200 presses');
    expect(findings[2].body).to.contain('46 of the 48').and.to.contain('game 9').and.to.contain('game-11-r0.json');
  });

  it('a pass of the monkey that did not walk its tables is one finding that names them — and so is a pass that asked for none', () => {
    const report = {totals: {notCured: 0, tests: 634}, classes: {}, diff: {newClasses: []}, tables: {asked: 636, repeat: 1, notWalked: ['ares-desert', 'zeppelin']}};
    const [finding, ...more] = findingsOf('from-monkey', report, '--source', 'monkey', '--context', 'seed fz0');
    expect(more).to.deep.eq([]);
    expect([finding.key, finding.kind]).to.deep.eq(['monkey|not-whole|', 'broken-run']);
    expect(finding.body).to.contain('2 of the 636 table(s)').and.to.contain('ares-desert, zeppelin');
    expect(findingsOf('from-monkey', {...report, tables: {asked: 0, repeat: 1, notWalked: []}}, '--source', 'monkey')[0].body).to.contain('asked for no table');
    expect(findingsOf('from-monkey', {...report, tables: {asked: 636, repeat: 1, notWalked: []}}, '--source', 'monkey')).to.deep.eq([]);
  });

  // (#257: the gate refuses such a leave whatever its baseline has, so its red must never be «nothing named».)
  it('a page that left before its game was over is ONE finding, without the leaves a NEW class already names', () => {
    const walks = ['monkey · aerial-mappers (after 6 presses: server action, page action)', 'monkey · zeppelin (after 9 presses: no phase recorded)'];
    const game = 'autopilot · game 4 (ap0:4) — generation 3, action, 120 presses: server end, page action';
    const report = {
      totals: {notCured: 0, leftMidGame: walks}, classes: {}, diff: {newClasses: [] as Array<string>},
      autopilot: {games: 1, finished: 0, capped: [], stuck: [], rebuilds: 0, left: [game]},
    };
    const flags = ['--source', 'freeze-gate', '--context', 'seed d1', '--repro', 'npm run gate:freeze -- --seed <seed> --only ^<table>$'];
    const filed = findingsOf('from-monkey', report, ...flags);
    expect(filed.map((row) => [row.key, row.kind]), 'a red gate files what it refused').to.deep.eq([['freeze-gate|page-left', 'failed']]);
    const [finding] = filed;
    for (const where of [...walks, game]) {
      expect(finding.body).to.contain(`- ${where}`);
    }
    expect(finding.body, 'the first of them, to repeat').to.contain('npm run gate:freeze -- --seed d1 --only ^aerial-mappers$');

    const cls = (server: string, page: string) => `bottle/page-left/server:${server}/page:${page}`;
    const known = {tier: 'defect', tests: 1, records: 1, first: {title: 'monkey · aerial-mappers', seed: 'd1:aerial-mappers', line: 'a line'}};
    const keys = (newClasses: Array<string>) => findingsOf('from-monkey', {...report, classes: Object.fromEntries(newClasses.map((name) => [name, known])), diff: {newClasses}}, ...flags);
    const some = keys([cls('action', 'action')]);
    expect(some.map((row) => row.key)).to.deep.eq([`freeze-gate|class|${cls('action', 'action')}`, 'freeze-gate|page-left']);
    expect(some[1].body, 'that walk is the new class, filed above').not.to.contain('aerial-mappers (');
    expect(some[1].body).to.contain(`- ${walks[1]}`).and.to.contain(`- ${game}`);
    expect(findingsOf('from-monkey', {...report, totals: {notCured: 0, leftMidGame: [walks[0]]}, autopilot: undefined,
      classes: {[cls('action', 'action')]: known}, diff: {newClasses: [cls('action', 'action')]}}, ...flags).map((row) => row.key), 'never the same leave twice')
      .to.deep.eq([`freeze-gate|class|${cls('action', 'action')}`]);
  });

  /*
   * STAGE 8 — A STORY UNTOLD IS A FINDING BY ITS STORY (docs/claude/console/freeze-zero/PLAN.md § 8; the report's
   * `stories` — `monkey-report.aggregateStories`). One finding per story and reason, whatever line said it — the
   * story's own or a net's that carries its tail (a net keeps its own class and its own issue: the story is the second
   * key). And what else the gate refuses of the book is filed by name: a class out of balance, a story open when a
   * whole game reached its final scoring, a measured story booked blind where the page had a layout — and a tally that
   * nobody read makes the pass not whole.
   */
  it('a story untold on a painted page is ONE finding by its story and reason — repeated by its game, with where to start', () => {
    const report = {
      totals: {notCured: 0, tests: 48},
      classes: {'presentation-ledger/story-due/bonus-gain': {tier: 'defect', tests: 1, records: 2}},
      diff: {newClasses: [], newStories: ['story/untold/token:start-bonus/ceiling']},
      stories: {
        untold: {'story/untold/token:start-bonus/ceiling': {tier: 'defect', records: 2, ends: 2, tests: 1, shown: {ticked: 2}, by: {'presentation-ledger/story-due': 2},
          first: {file: 'console-autopilot.spec.ts', title: 'autopilot · game 602', seed: 'ap0:602', world: 'browser',
            line: '[presentation-ledger] story «bonus-gain» degraded after 6s — the release edge never came — story token:start-bonus untold ceiling, shown ticked'}}},
        unbalanced: [], openAtFinal: [], openAtEnd: [], unread: [], blindWithLayout: [],
      },
    };
    const findings = findingsOf('from-monkey', report, '--source', 'autopilot', '--context', 'browser · ap0 · games 585+48',
      '--repro', 'gh workflow run Autopilot -f from=<game> -f games=1');
    expect(findings.map((finding) => [finding.key, finding.kind])).to.deep.eq([['autopilot|story-untold|token:start-bonus|ceiling', 'story-untold']]);
    const [told] = findings;
    expect(told.title).to.eq('[autopilot] a story untold on a painted page: token:start-bonus — ceiling, shown ticked');
    expect(told.body).to.contain('`story/untold/token:start-bonus/ceiling`');
    expect(told.body, 'the net that cut it is named — its own class, its own issue').to.contain('`presentation-ledger/story-due`');
    expect(told.body).to.contain('shown `ticked`');
    expect(told.body).to.contain('gh workflow run Autopilot -f from=602 -f games=1');
    expect(told.body).to.match(/- the shape's row \(what the line is, its tier\): `src\/common\/diagnostics\/shapes\.ts:\d+`/);
    // The story's id is the literal of ONE `declareStory(…)` (law 24) — pointed at as THAT literal, by its file and line
    // (a comment that only shows the form declares nothing), never by a search over its words (`token` alone names a
    // hundred files).
    const declared = readFileSync(join('src', 'client', 'console', 'startBonusGain.ts'), 'utf8').split('\n')
      .findIndex((line) => line.includes('declareStory(\'token:start-bonus\'')) + 1;
    expect(declared, 'the gain declares its story').to.be.greaterThan(0);
    expect(told.body).to.contain(`- the story is declared at: \`src/client/console/startBonusGain.ts:${declared}\` — its teller stands beside it`);
    expect(told.body).not.to.contain('`token:start-bonus` is declared at');
    expect(told.proof, 'a game is no table of the monkey').to.eq(undefined);
    // …and the monkey's story class is proven by the monkey on its table and seed.
    const [walked] = findingsOf('from-monkey', {...report, stories: {...report.stories, untold: {'story/untold/token:start-bonus/ceiling': {
      ...report.stories.untold['story/untold/token:start-bonus/ceiling'], first: {title: 'monkey · hydro-terminal-surge', seed: 'fz0:hydro-terminal-surge', world: 'browser'}}}}},
    '--source', 'monkey', '--context', 'seed fz0', '--perturb', 'cpu4');
    expect(walked.proof).to.deep.eq({workflow: 'Monkey', inputs: {seed: 'fz0', only: '^hydro-terminal-surge$', shards: '1', perturb: 'cpu4'}});
  });

  it('ONE record, TWO new keys — a net\'s class no baseline holds that carries a story no baseline holds — is TWO findings: the net\'s, the story\'s', () => {
    // (J1 § 6 q1: the net keeps its class, family and issue — a hold's ceiling is a freeze signal first; the story is the
    // record's second key. Neither finding hides the other — `monkeyReport.spec` pins the two gate sentences.)
    const line = '[presentation-ledger] story «bonus-gain» degraded after 6s — the release edge never came — story token:start-bonus untold ceiling, shown ticked';
    const report = {
      totals: {notCured: 0, tests: 48},
      classes: {'presentation-ledger/story-due/bonus-gain': {tier: 'defect', tests: 1, records: 1, first: {title: 'autopilot · game 602', seed: 'ap0:602', line}}},
      diff: {newClasses: ['presentation-ledger/story-due/bonus-gain'], newStories: ['story/untold/token:start-bonus/ceiling']},
      stories: {
        untold: {'story/untold/token:start-bonus/ceiling': {tier: 'defect', records: 1, ends: 1, tests: 1, shown: {ticked: 1}, by: {'presentation-ledger/story-due': 1},
          first: {file: 'console-autopilot.spec.ts', title: 'autopilot · game 602', seed: 'ap0:602', world: 'browser', line}}},
        unbalanced: [], openAtFinal: [], openAtEnd: [], unread: [], blindWithLayout: [],
      },
    };
    const findings = findingsOf('from-monkey', report, '--source', 'autopilot', '--context', 'browser · ap0 · games 585+48');
    expect(findings.map((finding) => [finding.key, finding.kind])).to.deep.eq([
      ['autopilot|class|presentation-ledger/story-due/bonus-gain', 'new-class'],
      ['autopilot|story-untold|token:start-bonus|ceiling', 'story-untold'],
    ]);
  });

  it('…and a story NO `declareStory` declares in this checkout says so — never a guess at where it lives', () => {
    const cls = 'story/untold/token:no-such-gain/ceiling';
    const report = {
      totals: {notCured: 0, tests: 48},
      classes: {},
      diff: {newClasses: [], newStories: [cls]},
      stories: {
        untold: {[cls]: {tier: 'defect', records: 1, ends: 1, tests: 1, shown: {ticked: 1}, by: {'its own line': 1},
          first: {file: 'console-autopilot.spec.ts', title: 'autopilot · game 9', seed: 'ap0:9', world: 'browser',
            line: '[story] untold token:no-such-gain — ceiling, shown ticked — a story of a build this checkout is not'}}},
        unbalanced: [], openAtFinal: [], openAtEnd: [], unread: [], blindWithLayout: [],
      },
    };
    const [finding] = findingsOf('from-monkey', report, '--source', 'autopilot', '--context', 'browser · ap0 · games 1+48');
    expect(finding.key).to.eq('autopilot|story-untold|token:no-such-gain|ceiling');
    expect(finding.body).to.contain('- no `declareStory(\'token:no-such-gain\', …)` declares it in this checkout');
    expect(finding.body).not.to.contain('the story is declared at');
  });

  it('the book out of balance, a story open at the final scoring and a story blind where the page had layout are findings by name; a tally unread is a pass not whole', () => {
    const report = {
      totals: {notCured: 0, tests: 48},
      classes: {}, diff: {newClasses: [], newStories: []},
      stories: {
        untold: {},
        unbalanced: [{world: 'browser', test: 'autopilot · game 3', id: 'token:start-bonus', opened: 2, ended: 1, open: 0}],
        openAtFinal: [{title: 'autopilot · game 7', seed: 'ap0:7', open: {'card:deal': 1}}],
        openAtEnd: [{title: 'autopilot · game 7', open: {'card:deal': 1}}],
        unread: ['autopilot · game 9 (no tally)'],
        blindWithLayout: [{id: 'token:start-bonus', n: 2}],
      },
    };
    const findings = findingsOf('from-monkey', report, '--source', 'autopilot', '--context', 'browser · ap0 · games 585+48',
      '--repro', 'gh workflow run Autopilot -f from=<game> -f games=1');
    expect(findings.map((finding) => [finding.key, finding.kind])).to.deep.eq([
      ['autopilot|story-unbalanced|token:start-bonus', 'story-book'],
      ['autopilot|story-open|card:deal', 'story-book'],
      ['autopilot|story-blind|token:start-bonus', 'story-book'],
      ['autopilot|not-whole|browser · ap0', 'broken-run'],
    ]);
    expect(findings[0].body).to.contain('opened 2 ≠ ended 1 + open 0').and.to.contain('autopilot · game 3');
    expect(findings[1].body).to.contain('autopilot · game 7').and.to.contain('gh workflow run Autopilot -f from=7 -f games=1');
    expect(findings[3].body).to.contain('1 test(s) left a file and no story tally read').and.to.contain('autopilot · game 9 (no tally)');
    // …and the gate red by the book alone is never «red with nothing named».
    expect(findingsOf('from-monkey', report, '--source', 'autopilot', '--gate-red').some((finding) => finding.kind === 'broken-run' && finding.key.includes('|broken-run|'))).to.eq(false);
  });

  /*
   * ONE ISSUE PER KEY, FOR GOOD — so a key holds what the pass IS (its world, its perturbation, the pilot's name), never
   * the numbers of one run: the seed of the day and the games' range are new every night, and the same broken night
   * after night opened an issue each time instead of touching one (2026-11-30; found by the program's review of its own
   * fuzz, which had it too).
   */
  it('the numbers of one run are no part of a key: the same trouble on another night touches the same issue', () => {
    const short = {totals: {notCured: 0, tests: 634}, classes: {}, diff: {newClasses: []}, tables: {asked: 636, repeat: 1, notWalked: ['a', 'b']}};
    const red = {totals: {notCured: 0}, classes: {}, diff: {newClasses: []}};
    const keyOf = (report: unknown, source: string, context: string, ...flags: Array<string>) =>
      findingsOf('from-monkey', report, '--source', source, '--context', context, ...flags).map((finding) => finding.key);
    expect(keyOf(short, 'monkey', 'seed d20261130 · perturb none')).to.deep.eq(['monkey|not-whole|perturb none']);
    expect(keyOf(short, 'monkey', 'seed d20261201 · perturb none'), 'the next night').to.deep.eq(['monkey|not-whole|perturb none']);
    expect(keyOf(short, 'monkey', 'seed fz0 · perturb cpu4'), 'another kind of pass is its own issue').to.deep.eq(['monkey|not-whole|perturb cpu4']);
    expect(keyOf(short, 'freeze-gate', 'seed d20261201')).to.deep.eq(['freeze-gate|not-whole|']);
    expect(keyOf(short, 'autopilot', 'bottle · ap0 · games 137000+24')).to.deep.eq(['autopilot|not-whole|bottle · ap0']);
    expect(keyOf(red, 'freeze-gate', 'seed d20261201', '--gate-red')).to.deep.eq(['freeze-gate|broken-run|']);
    const broken = (context: string) => JSON.parse(execFileSync(process.execPath,
      ['scripts/ci/findings.mjs', 'broken', '--source', 'monkey', '--context', context, '--what', 'no report'], {encoding: 'utf8'})).findings[0] as Finding;
    expect(broken('seed d20261130 · perturb none').key).to.eq('monkey|broken-run|perturb none');
    expect(broken('seed d20261201 · perturb none').title, 'the run it was seen in is still said').to.contain('seed d20261201');
    expect(broken('the nightly asking').key, 'words that are not a run\'s numbers stay').to.eq('monkey|broken-run|the nightly asking');
    expect(broken('bottle ·  · games +').key, 'a pass whose plan failed has an empty name and no games').to.eq('monkey|broken-run|bottle');
    // A FLOOD is one story of a run: its key holds no number of the run either (`file --dry` prints the keys).
    const flood = (context: string) => {
      const doc = join(dir, 'flood.json');
      writeFileSync(doc, JSON.stringify({source: 'monkey', context, run: {id: '', url: '', sha: ''},
        findings: Array.from({length: 40}, (_, i) => ({key: `monkey|class|c${i}`, kind: 'new-class', title: `c${i}`, body: ''}))}));
      // (As by hand: in a run of GitHub the ref decides whether anything is filed — its own test.)
      return execFileSync(process.execPath, ['scripts/ci/findings.mjs', 'file', doc, '--dry'], {encoding: 'utf8', env: {...process.env, GITHUB_REF: ''}});
    };
    expect(flood('seed d20261130 · perturb cpu4')).to.contain('monkey|flood|perturb cpu4');
    expect(flood('seed d20261201 · perturb cpu4')).to.contain('monkey|flood|perturb cpu4');
  });

  /*
   * ONLY `main` AND A PIN FILE (2026-12-01). A proof is run on a branch on purpose, its control is RED on purpose, and
   * the repository is public: any branch's run could open an issue. The rule stands in the one command every workflow
   * files with, so a new workflow cannot forget it. The search pass runs on `fz/pin-…`, and what it finds is filed.
   */
  it('ONLY main AND A PIN FILE: any other ref says what it would have filed, and opens nothing', () => {
    const doc = join(dir, 'ref.json');
    writeFileSync(doc, JSON.stringify({source: 'monkey', context: 'seed fz0', run: {id: '', url: '', sha: ''},
      findings: [{key: 'monkey|class|a/b', kind: 'new-class', title: 'a planted find', body: ''}]}));
    // (Not a dry run where nothing may be filed: if the rule let it through, it would ask GitHub — of no repository, with
    // a token that is none — and end red.)
    const run = (ref: string | undefined, ...flags: Array<string>) => execFileSync(process.execPath, ['scripts/ci/findings.mjs', 'file', doc, ...flags], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
      env: {...process.env, GITHUB_REPOSITORY: 'nobody/none', GH_TOKEN: 'none', GITHUB_TOKEN: 'none', ...(ref === undefined ? {GITHUB_REF: ''} : {GITHUB_REF: ref})},
    });
    for (const ref of ['refs/heads/fz/proof', 'refs/heads/claude/ci-fix-12', 'refs/heads/main2', 'refs/heads/x/main', 'refs/heads/fz/pin', 'refs/heads/fz/pin-',
      'refs/heads/x/fz/pin-1201', 'refs/heads/fz/pin-1201/x', 'refs/tags/fz/pin-1201', 'refs/tags/main', 'refs/pull/7/merge']) {
      const said = run(ref);
      expect(said, ref).to.contain('NOT FILED').and.to.contain(ref).and.to.contain('a planted find').and.to.contain('monkey|class|a/b');
      expect(said, ref).not.to.match(/\bopened\b|\bOPEN\b/);
      expect(run(ref, '--dry'), `${ref}, dry`).to.contain('NOT FILED').and.not.to.match(/\bOPEN\b/);
    }
    for (const ref of ['refs/heads/main', 'refs/heads/fz/pin-1201', undefined]) {
      expect(run(ref, '--dry'), String(ref)).to.contain('OPEN  a planted find').and.not.to.contain('NOT FILED');
    }
    // …and a run that left NO findings file (`--none-is-broken`) is said there too, and filed nowhere but here.
    const silent = (ref: string) => execFileSync(process.execPath, ['scripts/ci/findings.mjs', 'file', '--none-is-broken', 'engine-fuzz', '--dry'], {
      encoding: 'utf8', env: {...process.env, GITHUB_REPOSITORY: 'nobody/none', GITHUB_REF: ref},
    });
    expect(silent('refs/heads/fz/proof')).to.contain('NOT FILED').and.to.contain('[engine-fuzz] the run produced no verdict')
      .and.to.contain('engine-fuzz|broken-run|').and.not.to.match(/\bOPEN\b/);
    expect(silent('refs/heads/fz/pin-1201')).to.contain('OPEN  [engine-fuzz] the run produced no verdict');
  });

  it('a class of the monkey is proven by the monkey on its table, seed and perturbation', () => {
    const [finding] = findingsOf('from-monkey', monkeyReport, '--source', 'monkey', '--context', 'seed fz0', '--perturb', 'cpu4');
    expect(finding.proof).to.deep.eq({workflow: 'Monkey', inputs: {seed: 'fz0', only: '^hydro-terminal-surge$', shards: '1', perturb: 'cpu4'}});
  });

  /*
   * A FINDING SAYS WHERE ITS CLASS LIVES IN THE CODE (the owner, 2026-11-19: findings must be quick to work with for
   * an agent that has no collector access and no memory of yesterday) — read off the checkout, the same search as
   * `npm run diag -- where <class>`.
   */
  it('a finding of a cause class says where to start: the shape\'s row, the print site, where its words are declared', () => {
    const report = {
      totals: {notCured: 0},
      classes: {
        'wait-graph/ceiling/remote-placement:watchable-board': {tier: 'defect', tests: 1, records: 1, first: {title: 'monkey · a', seed: 'fz0:a', line: 'x'}},
        'invariant/broken/start-flight:no-rise-end': {tier: 'defect', tests: 1, records: 1, first: {title: 'monkey · b', seed: 'fz0:b', line: 'x'}},
      },
      diff: {newClasses: ['wait-graph/ceiling/remote-placement:watchable-board', 'invariant/broken/start-flight:no-rise-end']},
    };
    const [wait, invariant] = findingsOf('from-monkey', report, '--source', 'monkey');
    expect(wait.body).to.contain('**Where to start**');
    expect(wait.body).to.match(/- the shape's row \(what the line is, its tier\): `src\/common\/diagnostics\/shapes\.ts:\d+`/);
    expect(wait.body).to.match(/- printed at: `src\/client\/console\/waitGraph\/ceilingWait\.ts:\d+`/);
    expect(wait.body, 'the wait\'s own id is a name of the code').to.match(/- `remote-placement:watchable-board` is declared at: `src\/client\/console\/tilePlacement\/consoleRemotePlacement\.ts:\d+`/);
    expect(wait.body).to.match(/- named in the tests: `tests\//);
    // An invariant is found by the call that checks it — its id is often built from parts.
    expect(invariant.body).to.match(/- the invariant is checked at: `src\/client\/console\/startDockMotion\.ts:\d+`/);
    // A class this checkout knows nothing of files without the block — never with a guess.
    const [unknown] = findingsOf('from-monkey', {...report, classes: {'nonsense/shape/x': {first: {title: 'monkey · c', seed: 'fz0:c'}}}, diff: {newClasses: ['nonsense/shape/x']}}, '--source', 'monkey');
    expect(unknown.body).not.to.contain('printed at');
  });

  it('a table or a seed that is not a plain name carries no proof', () => {
    const report = {...monkeyReport, classes: {'wait-graph/ceiling/x': {first: {title: 'monkey · a b; rm', seed: 'fz0:x'}}}};
    const [finding] = findingsOf('from-monkey', report, '--source', 'monkey');
    expect(finding.proof).to.eq(undefined);
  });

  it('an e2e test is proven by itself on one shard, its title never reaching a shell raw', () => {
    const title = 'pays "the price" of $5 (twice) [x] `now` \\ · карта › ok?';
    const report = {suites: [{title: 'console-x.spec.ts', file: 'console-x.spec.ts', specs: [{
      title, file: 'console-x.spec.ts', line: 5,
      tests: [{status: 'flaky', projectName: 'chromium', results: [{status: 'failed', error: {message: 'boom'}}, {status: 'passed'}]}],
    }]}]};
    const [finding] = findingsOf('from-playwright', report, '--source', 'e2e', '--context', 'nightly');
    expect(finding.kind).to.eq('flaky');
    expect(finding.proof?.workflow).to.eq('Playwright E2E');
    expect(finding.proof?.inputs.shards).to.eq('1');
    // A flake is proven by RATE — the hunt: twenty runs, no retry (tests.md law 10).
    expect(finding.proof?.inputs.repeat_each).to.eq('20');
    expect(finding.proof?.inputs.retries).to.eq('0');
    const grep = finding.proof?.inputs.grep ?? '';
    // Nothing a double-quoted shell word would read…
    expect(grep).not.to.match(/["`$]/);
    expect(grep.replace(/\\[.*+?^{}()|[\]]/g, '')).not.to.contain('\\');
    // …and still a pattern that matches the title it was made from.
    expect(new RegExp(grep).test(title)).to.eq(true);
  });

  it('a HUNT (each test N times, no retry) files a test ONCE — a FLAKE when any repeat passed, said with its rate', () => {
    // The JSON reporter writes every repeat as a spec of its own, under the same title and file.
    const repeat = (status: string) => ({
      title: 'the deal turns', file: 'console-x.spec.ts', line: 7,
      tests: [{status, projectName: 'chromium', results: [{status: status === 'expected' ? 'passed' : 'failed', error: {message: 'boom'}}]}],
    });
    const flaky = findingsOf('from-playwright', {suites: [{title: 'console-x.spec.ts', file: 'console-x.spec.ts',
      specs: [repeat('expected'), repeat('unexpected'), repeat('expected'), repeat('unexpected')]}]}, '--source', 'e2e');
    expect(flaky.length, 'one finding for the test, however many repeats were red').to.eq(1);
    expect(flaky[0].kind).to.eq('flaky');
    expect(flaky[0].title).to.match(/\] flaky: /);
    expect(flaky[0].body).to.contain('2 of 4 repeats red');
    expect(flaky[0].proof?.inputs.repeat_each, 'a flake is proven by rate').to.eq('20');
    // …and a test red in EVERY repeat is a failure, as before.
    const failed = findingsOf('from-playwright', {suites: [{title: 'console-x.spec.ts', file: 'console-x.spec.ts',
      specs: [repeat('unexpected'), repeat('unexpected')]}]}, '--source', 'e2e');
    expect(failed.length).to.eq(1);
    expect(failed[0].kind).to.eq('failed');
    expect(failed[0].proof?.inputs.repeat_each, 'a failure is proven by one green run').to.eq(undefined);
  });

  /*
   * WHAT A REAL SESSION REPORTED (docs/claude/ci-findings.md § 1a): Sentry's unresolved issues enter the same queue.
   * The repository is public and the sessions are not — a finding carries structure, never a session's data.
   */
  // THE E2E GATE ON RECORDS (scripts/ci/e2e-gate.mjs, its verdict is the input): a green test is not a clean one, and what
  // the gate turned red for is filed like any other find.
  describe('what the e2e gate on records turned red for', () => {
    const stall = 'liveness/stall/unserved/handpick/hand:committed/block:reveal';
    const row = (title: string, over: object = {}) => ({
      cls: stall, spec: 'console-hand-workspace.spec.ts', title, path: `tv4k › ${title}`, project: 'chromium', retry: 0, status: 'passed', line: 'stall (…)', ...over,
    });
    const verdict = {
      pass: false, defects: [row('a walk'), row('"another" $walk')], openGates: [{...row('a walk'), cls: 'input-absorb/open-gate-viewer-landing', tier: 'info'}],
      guards: [{guard: 'page-errors', ...row('a walk'), line: 'uncaught: TypeError: x is undefined'}], noFile: [], noId: [], twice: [], unreadable: [],
      notWhole: [],
      // (The gate's own words: a find above is never told a second time as «the records are not whole».)
      reasons: [`2 defect class(es) nobody planted: ${stall}`, '1 gate(s) that swallowed a press while open: …', '1 guard finding(s) nobody explains: …'],
    };

    it('what is a find of its own is not said again as «the records are not whole»', () => {
      expect(findingsOf('from-e2e-gate', verdict).filter((f) => f.kind === 'broken-run')).to.deep.eq([]);
    });

    it('a defect class is ONE finding however many tests name it — with the tests, where to start, and the proof', () => {
      const found = findingsOf('from-e2e-gate', verdict, '--source', 'e2e', '--context', 'nightly');
      const cls = found.find((f) => f.key === `e2e|class|${stall}`);
      expect(cls?.kind).to.eq('new-class');
      expect(cls?.body).to.contain('a walk').and.to.contain('2 test(s)').and.to.contain('Where to start');
      // The proof is the first test alone, twenty times, with no retry — and the run's own gate reads every one of them.
      expect(cls?.proof).to.deep.eq({workflow: 'Playwright E2E', inputs: {grep: 'a walk', shards: '1', burnin_depth: '0', repeat_each: '20', retries: '0'}});
      expect(found.filter((f) => f.key.startsWith('e2e|class|')).length, 'the open gate is a class of its own').to.eq(2);
    });

    it('a title never reaches a shell raw in that proof either', () => {
      const found = findingsOf('from-e2e-gate', {...verdict, defects: [row('"another" $walk')]});
      expect(found.find((f) => f.key === `e2e|class|${stall}`)?.proof?.inputs.grep).to.eq('.another. .walk');
    });

    it('a guard\'s finding is a finding by its guard, its spec and its test — an uncaught error of the page too', () => {
      const guard = findingsOf('from-e2e-gate', verdict).find((f) => f.kind === 'guard-finding');
      expect(guard?.key).to.eq('e2e|guard|page-errors|console-hand-workspace.spec.ts|tv4k › a walk');
      expect(guard?.body).to.contain('uncaught: TypeError');
      expect(guard?.proof?.inputs).to.include({repeat_each: '20', retries: '0'});
    });

    it('records that are not whole are ONE finding of the run; a gate that judged nothing is never silence', () => {
      const notWhole = {...verdict, notWhole: ['3 attempt(s) that ran have no record file of their own — «…»', 'a stray reason'],
        defects: [], openGates: [], guards: [], noFile: ['console-hand-workspace.spec.ts › a walk'], noId: [], twice: [], unreadable: ['cut.json']};
      const found = findingsOf('from-e2e-gate', notWhole);
      expect(found.map((f) => [f.kind, f.key])).to.deep.eq([['broken-run', 'e2e|records-not-whole|']]);
      expect(found[0].body).to.contain('3 attempt(s)').and.to.contain('cut.json').and.to.contain('a stray reason');
      const silent = JSON.parse(execFileSync(process.execPath, ['scripts/ci/findings.mjs', 'from-e2e-gate', join(dir, 'no-such-file.json')], {encoding: 'utf8'}));
      expect(silent.findings.map((f: Finding) => f.kind)).to.deep.eq(['broken-run']);
    });
  });

  it('a Sentry issue is one finding by its short id — only an unresolved one, its title scrubbed, a return said', () => {
    const issue = (over: Record<string, unknown>) => ({
      shortId: 'TERRAFORMING-MARS-T', status: 'unresolved', substatus: 'new', level: 'warning', count: '2', userCount: 1,
      title: '[wait-graph] cycle (announce:parliament:genn · question:parliamentphase · surface:parliament)',
      firstSeen: '2026-11-18T13:34:56Z', lastSeen: '2026-11-18T13:46:47Z', permalink: 'https://example.sentry.io/issues/1/', ...over,
    });
    const findings = findingsOf('from-sentry', [
      issue({}),
      issue({shortId: 'TERRAFORMING-MARS-U', status: 'resolved'}),
      issue({shortId: 'TERRAFORMING-MARS-V', substatus: 'regressed',
        title: 'HTTP 404 — GET http://192.168.1.20:17325/api/campaign?id=c37200da3a391&name=Somebody from /home/deck/x and C:\\Users\\somebody\\y by a@b.co'}),
      // The diagnostics' own probes and a session's summary are not defects of the game…
      issue({shortId: 'TERRAFORMING-MARS-P1', title: 'Error: the connection check — a test error of the game server (probe)'}),
      issue({shortId: 'TERRAFORMING-MARS-P2', title: 'Отчёт игрока TM-R7C4ND · other — TM_DIAG_PROBE — a probe report, not a player'}),
      issue({shortId: 'TERRAFORMING-MARS-P3', title: 'session — 4 min of play, 1 defect(s), 0 episode(s)'}),
      // …and a real player's report keeps its code and category: the words are the player's.
      issue({shortId: 'TERRAFORMING-MARS-R', title: 'Отчёт игрока TM-K7QW3D · freeze — завис экран после хода Васи'}),
    ], '--since', '26h');
    expect(findings.map((f) => f.key), 'a resolved issue, a probe and a session summary are not findings')
      .to.deep.eq(['sentry|issue|TERRAFORMING-MARS-T', 'sentry|issue|TERRAFORMING-MARS-V', 'sentry|issue|TERRAFORMING-MARS-R']);
    expect(findings[2].title).to.eq('[sentry] Отчёт игрока TM-K7QW3D · freeze — the player\'s words stay in Sentry');
    expect(findings[2].title + findings[2].body, 'a player\'s words never reach a public issue').not.to.contain('Васи');
    // A FILE PER ENVIRONMENT (the box, the players'): an issue seen in both is one finding.
    const two = findingsOfFiles('from-sentry', [[issue({}), issue({shortId: 'TERRAFORMING-MARS-B'})], [issue({}), issue({shortId: 'TERRAFORMING-MARS-C'})]], '--since', '26h');
    expect(two.map((f) => f.key)).to.deep.eq(['sentry|issue|TERRAFORMING-MARS-T', 'sentry|issue|TERRAFORMING-MARS-B', 'sentry|issue|TERRAFORMING-MARS-C']);
    expect(findings.every((f) => f.kind === 'field' && f.proof === undefined), 'a field defect names no re-run').to.eq(true);
    expect(findings[0].title).to.eq('[sentry] [wait-graph] cycle (announce:parliament:genn · question:parliamentphase · surface:parliament)');
    expect(findings[0].body).to.contain('npm run diag -- issue TERRAFORMING-MARS-T');
    expect(findings[0].body).not.to.contain('came back');
    expect(findings[0].body, 'no structure was attached: no block').not.to.contain('said of itself');
    // THE EVENT'S STRUCTURAL TAGS ride the issue for a reader with no Sentry access.
    const [told] = findingsOf('from-sentry', [issue({structure: {cause: 'wait-graph/cycle/x', release: 'terraforming-mars@1.2.3327', head: '6e0cab3', screen: 'player-home'}})], '--since', '26h');
    expect(told.body).to.contain('- `cause`: `wait-graph/cycle/x`');
    expect(told.body).to.contain('- `head`: `6e0cab3`');
    expect(told.body, 'a white-listed tag is printed as it is — a release is not an address').to.contain('- `release`: `terraforming-mars@1.2.3327`');
    const leaked = findings[1].title + findings[1].body;
    expect(leaked, 'it came back after a resolve').to.contain('came back after being resolved');
    for (const secret of ['192.168.1.20', 'Somebody', 'c37200da3a391', '/home/deck', 'somebody', 'a@b.co']) {
      expect(leaked, `«${secret}» must not reach a public issue`).not.to.contain(secret);
    }
  });

  /*
   * CLOSING GOES BOTH WAYS (docs/claude/ci-findings.md § 1b). Nobody closed an issue in Sentry, and nobody closed here
   * what Sentry had let go of: both are the repository's own now — and the repository is public, so whose Sentry issue
   * a GitHub issue is, is read only from what the filer itself wrote.
   */
  const marked = (key: string) => `the body\n\n<!-- ci-finding:${Buffer.from(key).toString('base64')} -->`;
  const ghIssue = (number: number, key: string, over: Record<string, unknown> = {}) => ({
    number, state: 'OPEN', body: marked(key), author: {login: 'app/github-actions', is_bot: true},
    labels: [{name: 'ci-finding'}, {name: 'src:sentry'}, {name: 'kind:field'}], ...over,
  });
  const queue = [
    ghIssue(1, 'sentry|issue|TERRAFORMING-MARS-A'),
    ghIssue(2, 'sentry|issue|TERRAFORMING-MARS-B'),
    ghIssue(3, 'sentry|issue|TERRAFORMING-MARS-C'),
    ghIssue(4, 'sentry|issue|TERRAFORMING-MARS-D'),
    ghIssue(5, 'sentry|issue|TERRAFORMING-MARS-E'),
    // A broken night of the source itself is not an issue of a Sentry issue…
    ghIssue(6, 'sentry|broken-run|the nightly asking'),
    // …a stranger's issue with the filer's marker in it is nobody's (anybody may write an issue here)…
    ghIssue(7, 'sentry|issue|TERRAFORMING-MARS-F', {author: {login: 'somebody', is_bot: false}}),
    // …nor is one without the source's label, or with a «short id» that is not one (it becomes an argument).
    ghIssue(8, 'sentry|issue|TERRAFORMING-MARS-G', {labels: [{name: 'ci-finding'}]}),
    ghIssue(9, 'sentry|issue|X; rm -rf .'),
    ghIssue(10, 'sentry|issue|TERRAFORMING-MARS-H', {state: 'CLOSED'}),
  ];
  const run = (...args: Array<string>): string => {
    const issues = join(dir, 'gh-issues.json');
    writeFileSync(issues, JSON.stringify(queue));
    return execFileSync(process.execPath, ['scripts/ci/findings.mjs', ...args, '--issues', issues], {encoding: 'utf8'});
  };

  it('whose Sentry issue an issue is, is read only from what the filer wrote', () => {
    expect(run('sentry-open').trim().split('\n'), 'the open ones the Actions bot filed under src:sentry — a line each')
      .to.deep.eq(['TERRAFORMING-MARS-A', 'TERRAFORMING-MARS-B', 'TERRAFORMING-MARS-C', 'TERRAFORMING-MARS-D', 'TERRAFORMING-MARS-E']);
    expect(run('sentry-id-of', '2').trim()).to.eq('TERRAFORMING-MARS-B');
    expect(run('sentry-id-of', '10').trim(), 'a closed one is still whose it is — the workflow asks AFTER the close').to.eq('TERRAFORMING-MARS-H');
    for (const number of ['6', '7', '8', '9', '404']) {
      expect(run('sentry-id-of', number), `#${number} names no Sentry issue`).to.eq('');
    }
  });

  it('what Sentry no longer holds open is closed here — by how it was let go; what it still holds stays', () => {
    const statuses = join(dir, 'sentry-status.json');
    writeFileSync(statuses, JSON.stringify([
      {shortId: 'TERRAFORMING-MARS-A', status: 'unresolved', substatus: 'ongoing'},
      {shortId: 'TERRAFORMING-MARS-B', status: 'resolved', inRelease: 'terraforming-mars@1.2.3341'},
      {shortId: 'TERRAFORMING-MARS-C', status: 'resolved', auto: true},
      {shortId: 'TERRAFORMING-MARS-D', status: 'ignored', substatus: 'archived_until_escalating'},
      {shortId: 'TERRAFORMING-MARS-E', status: 'missing'},
      // (Statuses nobody here has an open issue for change nothing.)
      {shortId: 'TERRAFORMING-MARS-F', status: 'resolved'},
      {shortId: 'TERRAFORMING-MARS-H', status: 'resolved'},
    ]));
    const said = run('sentry-settled', statuses, '--dry').trim().split('\n').map((line) => line.trim());
    expect(said).to.deep.eq([
      'CLOSE  #2 as completed — TERRAFORMING-MARS-B: resolved in `terraforming-mars@1.2.3341`',
      'CLOSE  #3 as not planned — TERRAFORMING-MARS-C: unseen — resolved by the collector',
      'CLOSE  #4 as not planned — TERRAFORMING-MARS-D: archived',
      'CLOSE  #5 as not planned — TERRAFORMING-MARS-E: gone',
      '[findings] sentry: 4 open issue(s) the collector no longer holds open (--dry: nothing was closed)',
    ]);
  });

  it('the one workflow that may write to Sentry prints none of the tool\'s own words — the log is public', () => {
    const workflow = readFileSync('.github/workflows/sentry-housekeeping.yml', 'utf8');
    const writes = workflow.split('\n').filter((line) => /node scripts\/diag\.mjs (resolve|archive|tidy)\b/.test(line));
    expect(writes.length, 'the resolve, the archive and the tidy').to.eq(3);
    for (const line of writes) {
      expect(line, 'its output goes to a file (a title is in it — a player\'s report carries the player\'s words)').to.match(/ > \w+\.txt 2> err\.txt /);
    }
    expect(workflow, 'and the file is never printed whole').not.to.match(/\bcat\s+(done|err|tidy)\.txt/);
    // Nothing of the event reaches a command but a number: the short id is the filer's own, asked by that number.
    expect(workflow).not.to.match(/\$\{\{\s*github\.event\.issue\.(title|body)/);
    expect(workflow, 'the write token has ONE holder').to.contain('secrets.SENTRY_WRITE_TOKEN');
    expect(readFileSync('.github/workflows/sentry-findings.yml', 'utf8'), 'the filing reads, and only reads').not.to.contain('SENTRY_WRITE_TOKEN');
  });
});

/*
 * THE SCREEN CENSUS IS FILED TO ITS OWNER (tests/e2e/screenCensus.ts; scripts/ci/findings.mjs `from-census`). A census
 * pass is no verdict: what it saw is filed — a class the baseline does not hold, to the UI at once (`taken:ui`, the
 * one-owner law); a word ended by an ellipsis is one like any other where the screen stood still (#400); a pass that read no screen is a broken run.
 */
describe('ci findings: the screen census', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);

  const censusDir = (records: ReadonlyArray<unknown>): string => {
    const at = mkdtempSync(join(tmpdir(), 'ci-census-'));
    records.forEach((record, i) => writeFileSync(join(at, `test-${i}.json`), JSON.stringify(record)));
    return at;
  };
  const fromCensus = (dir: string, ...flags: Array<string>): Array<Finding & {owner?: string}> =>
    JSON.parse(execFileSync(process.execPath, ['scripts/ci/findings.mjs', 'from-census', dir, ...flags], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']})).findings;
  const finding = (cls: string, px = 4) => ({cls, kind: cls.split('/')[1], sig: 'sig', label: 'label', px, detail: `«a run» loses ${px} px — ${cls}`});
  // (The census's own pass plays the tv profile — the 4K mode — unless a screen says another.)
  const record = (title: string, screens: Array<{key: string, profile?: string, moving?: boolean, findings: Array<ReturnType<typeof finding>>}>) =>
    ({file: 'console-autopilot.spec.ts', title, armed: true, screens: screens.map((s) => ({profile: 'tv', moving: false, ...s, texts: 10, units: 2}))});

  it('a word ended by an ELLIPSIS on a 4K screen at rest is filed — in motion, on another frame, or with its reason in the baseline it is not', () => {
    const dir = censusDir([record('console-wait-graph-dead-end', [
      {key: '3840×2160 | hand | | КАРТЫ В РУКЕ', findings: [finding('text/ellipsis/formula', 743), finding('text/ellipsis/name')]},
      {key: '3840×2160 | hand | | КАРТЫ В РУКЕ', moving: true, findings: [finding('text/ellipsis/title'), finding('text/cut/moving')]},
      {key: '1280×800 | hand | | КАРТЫ В РУКЕ', profile: 'handheld', findings: [finding('text/ellipsis/deck')]},
    ])]);
    const baseline = join(dir, 'baseline.json.txt');
    writeFileSync(baseline, JSON.stringify({classes: {'text/ellipsis/name': {accepted: 'a name a player wrote'}}}));
    expect(fromCensus(dir, '--baseline', baseline).map((f) => f.key).sort(), 'any other class is asked in motion too, as it was')
      .to.deep.eq(['census|class|text/cut/moving', 'census|class|text/ellipsis/formula']);
  });

  it('a class the baseline does not hold is filed to the UI — a known one and an accepted one are not', () => {
    const dir = censusDir([
      record('autopilot · game 205004', [
        {key: '1920×1080 | hand | | СТАРТ ПАРТИИ', findings: [finding('text/cut/a'), finding('unit/cut/b')]},
        {key: '1920×1080 | board | | ', findings: [finding('text/cut/a', 9), finding('frame/empty/d')]},
      ]),
      record('autopilot · game 205005', [{key: '3840×2160 | parliament | | ПАРЛАМЕНТ', findings: [finding('frame/empty/d')]}]),
    ]);
    const baseline = join(dir, 'baseline.json.txt');
    writeFileSync(baseline, JSON.stringify({classes: {'unit/cut/b': {issue: 293}, 'frame/empty/d': {accepted: 'the design'}}}));
    const found = fromCensus(dir, '--baseline', baseline);
    expect(found.map((f) => f.key), 'only the new class').to.deep.eq(['census|class|text/cut/a']);
    expect(found[0].owner, 'its owner, at once').to.eq('ui');
    expect(found[0].kind).to.eq('new-class');
    expect(found[0].body, 'counted, its worst named, its screen named').to.contain('2× on 2 screen(s)').and.to.contain('loses 9 px')
      .and.to.contain('СТАРТ ПАРТИИ');
    expect(found[0].body, 'walked again by its game, under the census').to.contain('gh workflow run "Screen census"').and.to.contain('-f from=205004 -f games=1 -f tour=no');
    // With no baseline at all, every class is new.
    expect(fromCensus(dir).map((f) => f.key).sort()).to.deep.eq(['census|class|frame/empty/d', 'census|class|text/cut/a', 'census|class|unit/cut/b']);
  });

  it('a class whose ticket is CLOSED and stands on a screen again is a REGRESSION, to the same owner — an open ticket\'s is known', () => {
    const dir = censusDir([record('autopilot · game 205006', [
      {key: '1920×1080 | hand | | СТАРТ ПАРТИИ', findings: [finding('text/cut/cured'), finding('text/cut/open')]},
    ])]);
    const baseline = join(dir, 'baseline.json.txt');
    writeFileSync(baseline, JSON.stringify({classes: {'text/cut/cured': {issue: 287}, 'text/cut/open': {issue: 293}}}));
    const states = join(dir, 'states.json.txt');
    writeFileSync(states, JSON.stringify([{number: 287, state: 'CLOSED'}, {number: 293, state: 'OPEN'}]));
    const found = fromCensus(dir, '--baseline', baseline, '--issue-states', states);
    expect(found.map((f) => [f.key, f.kind, f.owner])).to.deep.eq([['census|class|text/cut/cured', 'regression', 'ui']]);
    expect(found[0].title).to.eq('[census] seen again after #287 closed: text/cut/cured');
    expect(fromCensus(dir, '--baseline', baseline), 'without the states every held class is known').to.deep.eq([]);
  });

  it('ONLY THE 4K MODE IS FILED: a class seen on no tv-profile screen is quiet support — said, never filed; `--all-frames` files it', () => {
    const dir = censusDir([record('console-info-lower-tier · deck', [
      {key: '1280×800 | info | | ИНФОРМАЦИЯ', profile: 'handheld', findings: [finding('text/cut/deck-only')]},
      {key: '1920×1080 | info | | ИНФОРМАЦИЯ', profile: 'tv', findings: [finding('text/cut/on-tv')]},
      {key: '3840×2160 | info | | ИНФОРМАЦИЯ', profile: undefined, findings: [finding('text/cut/old-4k')]},
    ])]);
    // (The third screen says no profile — `undefined` is dropped by the JSON: a census older than the profile, whose
    // 3840×2160 page only the tv profile lays out.)
    expect(fromCensus(dir).map((f) => f.key).sort(), 'the tv screens\' classes only').to.deep.eq(['census|class|text/cut/old-4k', 'census|class|text/cut/on-tv']);
    expect(fromCensus(dir, '--all-frames').map((f) => f.key).sort(), 'every frame after production')
      .to.deep.eq(['census|class|text/cut/deck-only', 'census|class|text/cut/old-4k', 'census|class|text/cut/on-tv']);
  });

  it('a pass whose census read no screen is a BROKEN RUN — never a quiet night', () => {
    const blind = fromCensus(censusDir([{file: 'x', title: 'autopilot · game 1', armed: false, errors: ['arm: no page']}]));
    expect(blind.map((f) => [f.kind, f.owner])).to.deep.eq([['broken-run', 'ui']]);
    expect(fromCensus(join(tmpdir(), 'no-such-census-dir')).map((f) => f.kind)).to.deep.eq(['broken-run']);
  });

  it('filed: an owned finding carries its owner\'s label INSTEAD of the triage queue\'s (one owner per issue)', () => {
    const doc = join(mkdtempSync(join(tmpdir(), 'ci-census-file-')), 'census.json');
    writeFileSync(doc, JSON.stringify({source: 'census', context: '', run: {id: '', url: '', sha: ''}, findings: [
      {key: 'census|class|text/cut/a', kind: 'new-class', owner: 'ui', title: '[census] new class: text/cut/a', body: 'b'},
      {key: 'e2e|failed|x', kind: 'failed', title: '[e2e] x', body: 'b'},
    ]}));
    const said = execFileSync(process.execPath, ['scripts/ci/findings.mjs', 'file', doc, '--dry'], {encoding: 'utf8', env: {...process.env, GITHUB_REF: ''}});
    expect(said).to.contain('OPEN  [census] new class: text/cut/a   [census|class|text/cut/a]   → taken:ui');
    expect(said, 'an unowned finding goes to the triage queue as before').to.match(/OPEN {2}\[e2e\] x {3}\[e2e\|failed\|x\]\n/);
  });
});
