import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * NO FLIGHT OF TOKENS WITHOUT ITS TELLER (FREEZE ZERO, stage 8 «THE STORY IS TOLD»; 2026-12-25).
 *
 * THE CLASS. The transfer engine never fails: a token with nothing to be born on, nowhere to land, or a wave that stalled is
 * «degraded honestly» — its counter ticks, and only a caller that hands an `onDegrade` in hears of it. Of the 53 calls of the
 * tree 41 handed none: the player was shown a number that changed, and nobody was told, in no build. The build-flag worklist
 * could not see them — it lists the lines that SPEAK.
 *
 * THE LAW. A flight is a story: `runToldTransfers(CLASS, subject, run)` (`resourceTransfer/toldTransfers.ts`). The engine's
 * raw `runResourceTransfers` is called by the bridge itself and by the tellers below, whose story is OPEN before the tokens
 * leave (it holds a counter from the seed on) and who end its units themselves. A new raw call is red, by its line.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const TREE = path.join(ROOT, 'src', 'client');
const RAW = /(?<![\w.`«])runResourceTransfers\(/g;

/** The files that may call the engine raw: how many times, and whose units those flights end. */
const RAW_CALLS: Readonly<Record<string, {count: number, why: string}>> = {
  'src/client/console/resourceTransfer/toldTransfers.ts': {count: 2, why: 'the bridge itself (and a run with no token in it)'},
  'src/client/console/startBonusGain.ts': {count: 1, why: '«Фора»: its story stands from the seed — `waveUnits` ends it'},
  'src/client/console/scoreCell/vpShareLedger.ts': {count: 1, why: 'each share\'s story stands from the seed — `waveUnits` ends each'},
  'src/client/console/parliament/rulingChangeDraw.ts': {count: 1, why: 'the rating\'s story stands from the seed — `waveUnits` ends it'},
  'src/client/console/resourceTransfer/railReward.ts': {count: 3, why: 'the rail\'s reward: every degrade is its door (`noteDegrade`), every release its word (`RAIL_RELEASES`)'},
};

type Calls = Map<string, Array<number>>;

/** The raw calls of one source, by line — comments are not calls. */
export function rawCalls(source: string): Array<number> {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  return [...code.matchAll(RAW)].filter((m) => !/function\s+$/.test(code.slice(0, m.index))).map((m) => code.slice(0, m.index).split('\n').length);
}

function readTree(): Calls {
  const calls: Calls = new Map();
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|vue)$/.test(entry.name)) {
        const text = fs.readFileSync(full, 'utf8');
        const lines = text.includes('runResourceTransfers') ? rawCalls(text) : [];
        if (lines.length > 0) {
          calls.set(path.relative(ROOT, full).replace(/\\/g, '/'), lines);
        }
      }
    }
  };
  walk(TREE);
  return calls;
}

describe('told flight guard — no flight of tokens without its teller (stage 8)', function() {
  // (A static guard reads the tree once and owns its budget: mocha's 2 s is a budget for logic.)
  // eslint-disable-next-line no-invalid-this
  this.timeout(30_000);
  let calls: Calls;
  before(() => {
    calls = readTree();
  });

  it('every call of the engine is a story\'s', () => {
    const silent = [...calls].filter(([file, lines]) => lines.length > (RAW_CALLS[file]?.count ?? 0))
      .map(([file, lines]) => `${file}:${lines.join(', :')} — ${lines.length} raw call(s), ${RAW_CALLS[file]?.count ?? 0} allowed: fly it by ` +
        '`runToldTransfers(CLASS, subject, run)`, the class declared beside its teller');
    expect(silent).to.deep.eq([]);
  });

  it('a row whose calls are gone falls with them, and each says whose units they end', () => {
    const gone = Object.entries(RAW_CALLS).filter(([file, row]) => (calls.get(file)?.length ?? 0) < row.count).map(([file, row]) => `${file}: ${row.count} → ${calls.get(file)?.length ?? 0}`);
    expect(gone).to.deep.eq([]);
    expect(Object.values(RAW_CALLS).every((row) => row.why.length > 20)).to.eq(true);
  });

  it('the scan reads calls, not words', () => {
    expect(rawCalls('/* runResourceTransfers({ */\n// runResourceTransfers(\nvoid runResourceTransfers({specs});\nawait runToldTransfers(X, y, {});')).to.deep.eq([3]);
    expect(rawCalls('export async function runResourceTransfers(run) {}')).to.deep.eq([]);
  });
});
