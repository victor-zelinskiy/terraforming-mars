import {expect} from 'chai';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {spawnSync} from 'child_process';
import {pathToFileURL} from 'url';

/*
 * THE LATEST ATTEMPT OF EVERY SHARD (#274). The E2E report and its gate read the shards' artifacts; a run re-run in
 * part (one failed shard) must give them one report per shard — the newest — or the gate can never call it whole.
 */
type Kept = {name: string, attempt: number, shard: number, kind: string};
type Module = {latestPerShard: (names: ReadonlyArray<string>) => {kept: Array<Kept>, skipped: Array<{name: string, why: string}>}};

const SCRIPT = path.join(__dirname, '..', '..', 'scripts', 'ci', 'latest-attempt.mjs');
const load = (): Promise<Module> => import(pathToFileURL(SCRIPT).href) as Promise<Module>;

/** The run of #274: every shard in attempt 1, shard 1 again in attempt 2 (its upload had timed out). */
const RUN = '47515342698';
const shards = (kind: string, attempt: number, which: ReadonlyArray<number>) => which.map((n) => `${kind}-${RUN}-${attempt}-shard${n}`);
const ALL = Array.from({length: 12}, (_, i) => i + 1);

describe('latest-attempt — each shard\'s newest attempt, so a re-run in part is whole', () => {
  it('#274\'s own run: twelve shards of attempt 1 and shard 1 of attempt 2 keep twelve per kind, shard 1 from attempt 2', async () => {
    const {latestPerShard} = await load();
    const names = [
      ...shards('blob-report', 1, ALL), ...shards('blob-report', 2, [1]),
      ...shards('e2e-cause-classes', 1, ALL), ...shards('e2e-cause-classes', 2, [1]),
    ];
    const {kept, skipped} = latestPerShard(names);

    for (const kind of ['blob-report', 'e2e-cause-classes']) {
      const mine = kept.filter((k) => k.kind === kind);
      expect(mine.map((k) => k.shard), kind).deep.eq(ALL);
      expect(mine.find((k) => k.shard === 1)?.attempt, `${kind}: shard 1 is the re-run's`).eq(2);
      expect(mine.filter((k) => k.shard !== 1).every((k) => k.attempt === 1), `${kind}: the rest stay attempt 1's`).is.true;
    }
    expect(skipped.map((s) => s.name).sort()).deep.eq([`blob-report-${RUN}-1-shard1`, `e2e-cause-classes-${RUN}-1-shard1`]);
  });

  it('a run of one attempt keeps exactly what the merge kept before', async () => {
    const {latestPerShard} = await load();
    const {kept, skipped} = latestPerShard(shards('blob-report', 1, ALL));
    expect(kept.map((k) => k.name)).deep.eq(shards('blob-report', 1, ALL));
    expect(skipped).deep.eq([]);
  });

  it('a shard no attempt reported stays missing — the gate still says the run is not whole', async () => {
    const {latestPerShard} = await load();
    const {kept} = latestPerShard([...shards('blob-report', 1, ALL.filter((n) => n !== 7)), ...shards('blob-report', 2, [3])]);
    expect(kept.map((k) => k.shard)).deep.eq(ALL.filter((n) => n !== 7));
  });

  it('the order the names come in does not matter, and a name of no shard is said and left', async () => {
    const {latestPerShard} = await load();
    const names = [...shards('blob-report', 2, [1]), 'playwright-report-1-1', ...shards('blob-report', 1, [1, 2])];
    const {kept, skipped} = latestPerShard(names);
    expect(kept.map((k) => `${k.shard}@${k.attempt}`)).deep.eq(['1@2', '2@1']);
    expect(skipped.find((s) => s.name === 'playwright-report-1-1')?.why).eq('not a shard\'s artifact');
  });

  it('the command lays the kept artifacts\' files into one folder, as merge-multiple would', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'latest-attempt-'));
    try {
      const from = path.join(root, 'from');
      const put = (artifact: string, file: string, text: string) => {
        fs.mkdirSync(path.join(from, artifact, path.dirname(file)), {recursive: true});
        fs.writeFileSync(path.join(from, artifact, file), text);
      };
      put(`blob-report-${RUN}-1-shard1`, 'report-a.zip', 'attempt 1, shard 1');
      put(`blob-report-${RUN}-1-shard2`, 'report-b.zip', 'attempt 1, shard 2');
      put(`blob-report-${RUN}-2-shard1`, 'report-c.zip', 'attempt 2, shard 1');
      put(`e2e-cause-classes-${RUN}-2-shard1`, 'cause-classes/t-r0.json', '{}');
      const to = path.join(root, 'to');
      const run = spawnSync(process.execPath, [SCRIPT, from, to], {encoding: 'utf8'});

      expect(run.status, run.stderr).eq(0);
      expect(fs.readdirSync(to).sort()).deep.eq(['cause-classes', 'report-b.zip', 'report-c.zip']);
      expect(fs.readFileSync(path.join(to, 'report-c.zip'), 'utf8')).eq('attempt 2, shard 1');
      expect(fs.existsSync(path.join(to, 'cause-classes', 't-r0.json'))).is.true;
      expect(run.stdout).contains('blob-report shard 1 ← attempt 2');
    } finally {
      fs.rmSync(root, {recursive: true, force: true});
    }
  });

  it('ONE artifact, laid flat by the download (no folder of its name), is kept whole — a narrowed run is not left with nothing', () => {
    // (The branch run of 2026-12-05: a `grep` that only shard 4 matched left one record artifact, and `download-artifact`
    // put its files straight into the path; the first form of this script found no artifact folder and kept nothing.)
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'latest-attempt-'));
    try {
      const from = path.join(root, 'from');
      fs.mkdirSync(path.join(from, 'cause-classes'), {recursive: true});
      fs.writeFileSync(path.join(from, 'cause-classes', 'liveness-r0.json'), '{}');
      const to = path.join(root, 'to');
      const run = spawnSync(process.execPath, [SCRIPT, from, to], {encoding: 'utf8'});

      expect(run.status, run.stderr).eq(0);
      expect(fs.existsSync(path.join(to, 'cause-classes', 'liveness-r0.json'))).is.true;
      expect(run.stdout).contains('one artifact, laid flat by the download — kept whole');
    } finally {
      fs.rmSync(root, {recursive: true, force: true});
    }
  });

  it('nothing downloaded is nothing kept — the gate then says the run is not whole', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'latest-attempt-'));
    try {
      const to = path.join(root, 'to');
      const run = spawnSync(process.execPath, [SCRIPT, path.join(root, 'none'), to], {encoding: 'utf8'});
      expect(run.status, run.stderr).eq(0);
      expect(fs.readdirSync(to)).deep.eq([]);
    } finally {
      fs.rmSync(root, {recursive: true, force: true});
    }
  });
});
