import {expect} from 'chai';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

/*
 * THE GATE OF THE ENGINE FUZZ (scripts/ci/fuzz-gate.mjs — FREEZE ZERO, stage 5): a night is several shards, and «zero
 * violations» is worth what they played. Each thing a night could be short of — a shard that never came, one cut off,
 * too few answers, a check that judged nothing, a card nobody played — is a reason of its own; each test below takes
 * one of them away from a whole night.
 */
type Report = Record<string, unknown> & {
  coverage: {missing: Record<string, Array<string>>, outside: Record<string, Array<string>>, [key: string]: unknown},
};

const PLAYED = {projects: {Ants: 2, Algae: 1}, colonies: {Luna: 3}};

/** One shard of a whole night, every check on. */
function shard(over: Partial<Report> = {}): Report {
  return {
    firstSeed: 1000, space: 2, viewEvery: 1, reloadEvery: 1, complete: true,
    games: 10, steps: 3000, views: 3000, botTurns: 40, refused: 1, ended: 10, capped: 0, stuck: 0, ms: 30_000,
    reload: {saved: 1400, moved: 200, judged: 1200, pending: 300, rolledBack: 50},
    campaigns: {played: 1, finished: 1, missions: 4, bids: 3, tenders: 0, cards: 5, preludes: 0, restarts: 4},
    batches: {games: 1, pairs: 60, landed: 55, waited: 5},
    reads: {'api/player': 20, 'api/card-play-preview': 8, 'api/card-play-preview (no preview)': 30},
    shown: {looks: 30, compared: 9},
    chips: {looks: 300, compared: 290, reactions: 30},
    cells: 120,
    picks: 40,
    answered: {or: 2000, card: 900}, neverAnswered: ['payment'], refusals: {'or | menu | no': 1},
    coverage: {
      played: PLAYED, missing: {projects: ['Birds'], colonies: []}, outside: {projects: [], colonies: []},
      boards: {tharsis: 5}, modes: {'1 human(s) + MarsBot': 10}, phases: {action: 10}, expansions: {venusNextExtension: 4},
      endedAtGeneration: {'9': 10}, distinctCards: 2, cards: {Ants: 2, Algae: 1},
    },
    classes: [],
    ...over,
  };
}

type Verdict = {status: number | null, merged: {gate: {reasons: Array<{kind: string, what: string}>}, games: number, steps: number, coverage: Report['coverage'], classes: Array<{key: string, count: number, firstSeed: number}>}, output: string};

function gate(reports: ReadonlyArray<Report>, ...flags: Array<string>): Verdict {
  const dir = mkdtempSync(join(tmpdir(), 'fuzz-gate-'));
  mkdirSync(join(dir, 'shards'));
  reports.forEach((report, i) => writeFileSync(join(dir, 'shards', `engine-fuzz-${i}.json`), JSON.stringify(report)));
  writeFileSync(join(dir, 'unplayed.json'), JSON.stringify({names: {'projects:Ants': 'never: the test says so'}}));
  const out = join(dir, 'merged.json');
  const run = spawnSync(process.execPath, ['scripts/ci/fuzz-gate.mjs', join(dir, 'shards'), '--shards', String(reports.length),
    '--unplayed', join(dir, 'unplayed.json'), '--out', out, ...flags], {encoding: 'utf8'});
  return {status: run.status, merged: JSON.parse(readFileSync(out, 'utf8')), output: `${run.stdout}${run.stderr}`};
}

describe('the gate of the engine fuzz — what a night is short of is named', function() {
  // Each case starts one node process — a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);

  const night = () => [shard(), shard({firstSeed: 11000, neverAnswered: [], coverage: {...shard().coverage, missing: {projects: [], colonies: []}}})];
  const kinds = (verdict: Verdict) => verdict.merged.gate.reasons.map((reason) => reason.kind);

  it('a whole night is green, and its shards are one report', () => {
    const verdict = gate(night(), '--answers', '5000');
    expect(kinds(verdict), verdict.output).to.deep.eq([]);
    expect(verdict.status).to.eq(0);
    expect([verdict.merged.games, verdict.merged.steps]).to.deep.eq([20, 6000]);
    // What one shard never played, the other did.
    expect(verdict.merged.coverage.missing.projects).to.deep.eq([]);
  });

  it('a narrowed run is held to none of a night\'s volume — its classes alone', () => {
    const [only] = night();
    expect(kinds(gate([{...only, steps: 12, views: 12, coverage: {...only.coverage, missing: {projects: ['Birds', 'Fish'], colonies: ['Luna']}}}]))).to.deep.eq([]);
  });

  const SHORT: ReadonlyArray<[string, string, (reports: Array<Report>) => void, ReadonlyArray<string>]> = [
    ['shards', 'a shard that never came', (reports) => reports.pop(), []],
    ['cut', 'a shard cut off before its end', (reports) => {
      reports[1].complete = false;
    }, []],
    ['seeds', 'two shards that began at one seed', (reports) => {
      reports[1].firstSeed = reports[0].firstSeed;
    }, []],
    ['spaces', 'shards of two versions of the tables', (reports) => {
      reports[1].space = 1;
    }, []],
    ['volume', 'fewer answers than a night is held to', () => {}, ['--answers', '7000']],
    ['views', 'answers whose seat\'s view was never built', (reports) => {
      reports[1].views = 100;
    }, ['--answers', '5000']],
    ['reload', 'saves never loaded and judged', (reports) => {
      reports[1].reload = {saved: 1400, moved: 200, judged: 200, pending: 300, rolledBack: 50};
    }, ['--answers', '5000']],
    ['rolled-back', 'no save a restart comes back to loaded', (reports) => {
      for (const report of reports) {
        (report.reload as {rolledBack: number}).rolledBack = 0;
      }
    }, ['--answers', '5000']],
    ['pending', 'no save of a pending turn judged', (reports) => {
      for (const report of reports) {
        (report.reload as {pending: number}).pending = 0;
      }
    }, ['--answers', '5000']],
    ['reads', 'a read that never had a body, whatever its «no preview»s', (reports) => {
      for (const report of reports) {
        report.reads = {'api/player': 20, 'api/card-play-preview': 0, 'api/card-play-preview (no preview)': 30};
      }
    }, ['--answers', '5000']],
    ['campaigns', 'no campaign played to its finale', (reports) => {
      for (const report of reports) {
        report.campaigns = {played: 2, finished: 0, missions: 3, bids: 4, tenders: 0, cards: 6, preludes: 0, restarts: 3};
      }
    }, ['--answers', '5000']],
    ['campaigns', 'campaigns that never carried a card over', (reports) => {
      for (const report of reports) {
        report.campaigns = {played: 2, finished: 2, missions: 8, bids: 4, tenders: 0, cards: 0, preludes: 0, restarts: 8};
      }
    }, ['--answers', '5000']],
    ['batches', 'no game played again in batches', (reports) => {
      for (const report of reports) {
        report.batches = {games: 0, pairs: 0, landed: 0, waited: 0};
      }
    }, ['--answers', '5000']],
    ['batches', 'batches that never waited for a question of their own', (reports) => {
      for (const report of reports) {
        report.batches = {games: 1, pairs: 60, landed: 60, waited: 0};
      }
    }, ['--answers', '5000']],
    ['shown', 'not one number of a reward page was held to what was paid', (reports) => {
      for (const report of reports) {
        report.shown = {looks: 40, compared: 0};
      }
    }, ['--answers', '5000']],
    ['chips', 'hardly a play held to its chips', (reports) => {
      for (const report of reports) {
        report.chips = {looks: 300, compared: 3, reactions: 30};
      }
    }, ['--answers', '5000']],
    ['chips', 'hardly an answer of the table held to its line', (reports) => {
      for (const report of reports) {
        report.chips = {looks: 300, compared: 290, reactions: 0};
      }
    }, ['--answers', '5000']],
    ['cells', 'hardly a tile held to its cell\'s dossier', (reports) => {
      for (const report of reports) {
        report.cells = 1;
      }
    }, ['--answers', '5000']],
    ['picks', 'not one picked card held to its picker\'s word', (reports) => {
      for (const report of reports) {
        report.picks = 0;
      }
    }, ['--answers', '5000']],
    ['reads', 'no read of a page at all', (reports) => {
      for (const report of reports) {
        report.reads = {};
      }
    }, ['--answers', '5000']],
    ['unplayed', 'a card nobody played, on no list', (reports) => {
      for (const report of reports) {
        report.coverage.missing.projects = ['Birds'];
      }
    }, ['--answers', '5000']],
    ['outside', 'a name played that is in no list', (reports) => {
      reports[0].coverage.outside = {...reports[0].coverage.outside, milestones: ['Networker']};
    }, ['--answers', '5000']],
    ['stuck', 'a game stopped with no class to say why', (reports) => {
      reports[0].stuck = 1;
    }, ['--answers', '5000']],
  ];
  for (const [kind, what, take, flags] of SHORT) {
    it(`red: ${what}`, () => {
      const reports = night();
      const shards = reports.length;
      take(reports);
      const verdict = gate(reports, ...(flags.length === 0 ? ['--answers', '5000'] : flags), ...(kind === 'shards' ? ['--shards', String(shards)] : []));
      expect(kinds(verdict), verdict.output).to.include(kind);
      expect(verdict.status).to.not.eq(0);
      expect(verdict.output, 'the reason is said').to.include(kind);
    });
  }

  it('…and a name that nobody played, with its reason on the list, is no reason', () => {
    const reports = night();
    for (const report of reports) {
      report.coverage.missing.projects = ['Ants'];
    }
    expect(kinds(gate(reports, '--answers', '5000'))).to.deep.eq([]);
  });

  it('a class of any shard turns the gate red, and the shards\' counts are added up — the first seed stays the first', () => {
    const one = {key: 'I1|x', invariant: 'I1', count: 1, games: 1, firstSeed: 11003, first: {step: 1, what: 'dead'}};
    const reports = [shard(), shard({firstSeed: 11000, stuck: 1, ended: 9, classes: [one]})];
    reports[0].classes = [{...one, count: 2, firstSeed: 1004}];
    reports[0].stuck = 1;
    reports[0].ended = 9;
    const verdict = gate(reports);
    expect(verdict.status).to.not.eq(0);
    expect(kinds(verdict)).to.deep.eq(['classes']);
    expect(verdict.merged.classes.map(({key, count, firstSeed}) => ({key, count, firstSeed}))).to.deep.eq([{key: 'I1|x', count: 3, firstSeed: 1004}]);
  });

  it('a class the baseline holds is not red', () => {
    const one = {key: 'I1|known', invariant: 'I1', count: 1, games: 1, firstSeed: 5, first: {step: 1, what: 'by design'}};
    const dir = mkdtempSync(join(tmpdir(), 'fuzz-base-'));
    writeFileSync(join(dir, 'base.json'), JSON.stringify({classes: {'I1|known': {why: 'by design', firstSeed: 5}}}));
    expect(kinds(gate([shard({classes: [one]}), shard({firstSeed: 11000})], '--baseline', join(dir, 'base.json')))).to.deep.eq([]);
  });

  // (What the filer does with it is `findingsProof.spec`: here, that the workflow asks for it.)
  it('the workflow files for main and for a pin — a proof on another branch opens no issue — after every job, and a night nobody judged is said', () => {
    const workflow = readFileSync('.github/workflows/engine-fuzz.yml', 'utf8').replace(/\r\n/g, '\n');
    const file = workflow.slice(workflow.indexOf('\n  file:\n'));
    expect(file).to.match(/\n {4}needs: \[plan, fuzz, gate\]\n/);
    expect(file).to.match(/\n {4}if: \$\{\{ !cancelled\(\) && \(github\.ref == 'refs\/heads\/main' \|\| startsWith\(github\.ref, 'refs\/heads\/fz\/pin-'\)\) \}\}\n/);
    expect(file).to.include('NIGHT: ${{ github.event_name == \'schedule\' && \'--none-is-broken engine-fuzz\' || \'\' }}');
    expect(file).to.include('node scripts/ci/findings.mjs file $NIGHT ci-findings/*.json');
  });
});
