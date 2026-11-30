import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

/*
 * EVERY TEST SOURCE IS TYPE-CHECKED (FREEZE ZERO, stage M). Nothing that RUNS the tests checks a type — tsx, Vite and
 * Playwright all transpile — so a source outside every checked program is read by nobody. `tests/tsconfig.json` took
 * the specs alone: the bottle's replays (`*.bottle.ts`, the proofs of the program) and the server side behind them are
 * imported by no spec, and 25 type errors stood there and in one helper beside them. A replay written against a field
 * that does not exist ran red for that reason, and read as a red of the product (2026-11-30).
 *
 * The compiler itself is asked what each program of `npm run build:test` reads, never a pattern of ours.
 */
const ROOT = path.join(__dirname, '..', '..');
const TESTS = path.join(ROOT, 'tests');

/** The programs of `npm run build:test`, as the script names them. */
function programs(): Array<string> {
  const script = (JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {scripts: Record<string, string>}).scripts['build:test'];
  return [...script.matchAll(/-p (\S+)/g)].map((match) => match[1]);
}

/** What the compiler reads for a config: its files, by its own include / exclude rules. */
function filesOf(config: string, overrides: Record<string, unknown> = {}): Set<string> {
  const file = path.join(ROOT, config);
  const read = ts.readConfigFile(file, ts.sys.readFile);
  expect(read.error, `${config} is read`).to.equal(undefined);
  const parsed = ts.parseJsonConfigFileContent({...(read.config as Record<string, unknown>), ...overrides}, ts.sys, path.dirname(file));
  return new Set(parsed.fileNames.map((name) => path.resolve(name).toLowerCase()));
}

function sourcesOnDisk(dir = TESTS, out: Array<string> = []): Array<string> {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules') {
        sourcesOnDisk(full, out);
      }
    } else if (/\.(ts|mts|cts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const unchecked = (checked: ReadonlySet<string>): Array<string> => sourcesOnDisk()
  .filter((file) => !checked.has(path.resolve(file).toLowerCase())).map((file) => path.relative(ROOT, file).replace(/\\/g, '/'));

describe('every test source is type-checked', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000); // (the compiler walks the tree for each program)

  it('each file under tests/ is in a program `npm run build:test` runs', () => {
    const configs = programs();
    expect(configs, 'the programs of build:test').to.deep.equal(['tests/tsconfig.json', 'tests/e2e/tsconfig.json']);
    const checked = new Set(configs.flatMap((config) => [...filesOf(config)]));
    expect(sourcesOnDisk().length, 'the tree is read').to.be.greaterThan(3_000);
    expect(unchecked(checked), 'a test source no checker reads').to.deep.equal([]);
  });

  it('the guard sees a hole: under the old include the bottle\'s replays are named', () => {
    const old = filesOf('tests/tsconfig.json', {include: ['testing/setup.ts', '**/*.spec.ts', 'vue-shims.d.ts']});
    const missed = unchecked(new Set([...old, ...filesOf('tests/e2e/tsconfig.json')]));
    expect(missed).to.include('tests/client/bottle/classReplays.bottle.ts').and.to.include('tests/client/bottle/server/bottleServerHost.ts');
  });
});
