import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * NOTHING THE PLAYER IS SHOWN IS SAID BEHIND A BUILD FLAG (FREEZE ZERO, stage 8 «THE STORY IS TOLD», slice 1b —
 * docs/claude/console/freeze-zero/PLAN.md § 8).
 *
 * THE CLASS. A line that says a presentation was not shown as promised — a token that did not fly, a price that ticked —
 * printed only `if (process.env.NODE_ENV !== 'production')` is compiled out of every build that is MEASURED: the e2e
 * suite, CI's browser games, the box, the field. The defect stands, and nobody hears it. The audit of 2026-11-28 counted
 * 23 such print sites; the story book's door (`story/storyBook.ts` — `CLASS.untold(reason, shown, what)`) says them in
 * every build, a shaped line says itself, an impossible state is `invariantBroken`.
 *
 * THE RATCHET. Every file of `src/client` that reads `process.env.NODE_ENV` is a row of `buildFlagPrintBaseline.json`
 * with its count and the REASON it stands: a config switch, a writer's content gap, a verbose trace — or «worklist», a
 * line of slice 1b still to move. A file that gains one is red. A file whose count fell is red until the baseline is
 * lowered in the same diff (`BUILD_FLAG_BASELINE=lower` lowers the counts and drops the rows at zero; it NEVER raises one
 * and never adds a row). A row without a reason is red.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const TREE = path.join(ROOT, 'src', 'client');
const BASELINE = path.join(__dirname, 'buildFlagPrintBaseline.json');
const FLAG = /process\.env\??\.NODE_ENV/g;

type Row = {count: number, reason?: string};

function countsNow(): Map<string, number> {
  const counts = new Map<string, number>();
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|vue)$/.test(entry.name)) {
        const n = (fs.readFileSync(full, 'utf8').match(FLAG) ?? []).length;
        if (n > 0) {
          counts.set(path.relative(ROOT, full).replace(/\\/g, '/'), n);
        }
      }
    }
  };
  walk(TREE);
  return counts;
}

describe('build-flag print guard — nothing the player is shown is said behind NODE_ENV (stage 8, slice 1b)', function() {
  // (A static guard reads the tree once and owns its budget: mocha's 2 s is a budget for logic.)
  // eslint-disable-next-line no-invalid-this
  this.timeout(30_000);
  let now: Map<string, number>;
  let baseline: Record<string, Row>;
  before(() => {
    now = countsNow();
    baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8')) as Record<string, Row>;
    if (process.env.BUILD_FLAG_BASELINE === 'lower') {
      const lowered: Record<string, Row> = {};
      for (const [file, row] of Object.entries(baseline)) {
        const count = Math.min(row.count, now.get(file) ?? 0);
        if (count > 0) {
          lowered[file] = {...row, count};
        }
      }
      fs.writeFileSync(BASELINE, JSON.stringify(lowered, null, 2) + '\n');
      baseline = lowered;
    }
  });

  it('reads the tree: the translator\'s hint — a row kept on purpose — is found (the guard is not vacuous)', () => {
    expect(now.get('src/client/directives/i18n.ts'), 'the i18n hint is read').to.eq(1);
  });

  it('no file gains a print behind the build flag', () => {
    const grown = [...now].filter(([file, n]) => n > (baseline[file]?.count ?? 0))
      .map(([file, n]) => `${file}: ${n} (baseline ${baseline[file]?.count ?? 0}) — say it in every build: the story book's door, a shaped line, or invariantBroken`);
    expect(grown).to.deep.eq([]);
  });

  it('a fall is locked in, in the same diff (BUILD_FLAG_BASELINE=lower)', () => {
    const fallen = Object.entries(baseline).filter(([file, row]) => (now.get(file) ?? 0) < row.count)
      .map(([file, row]) => `${file}: ${now.get(file) ?? 0} < baseline ${row.count}`);
    expect(fallen).to.deep.eq([]);
  });

  it('every row says why it stands', () => {
    expect(Object.entries(baseline).filter(([, row]) => (row.reason ?? '').trim() === '').map(([file]) => file)).to.deep.eq([]);
  });
});
