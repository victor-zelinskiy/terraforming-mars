import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/**
 * THE NIGHT BUILDS WHAT ITS JUDGES IMPORT. The fuzz's judges read the console's own pages, and those import the generated
 * metadata (`@/genfiles/*.json`): a runner that never made it ends before the first game (run 48920438804, 2026-12-12 —
 * «Cannot find module '@/genfiles/parliament.json'»), while a laptop, where the files stand from any build, plays on.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(ROOT, 'src');
const WALKED = [path.join(ROOT, 'tests', 'fuzz'), path.join(SRC, 'client')];

function resolved(from: string, spec: string): string | undefined {
  const base = spec.startsWith('@/') ? path.join(SRC, spec.slice(2)) : spec.startsWith('.') ? path.resolve(path.dirname(from), spec) : undefined;
  return base === undefined ? undefined : [base, `${base}.ts`, path.join(base, 'index.ts')].find((file) => fs.existsSync(file) && fs.statSync(file).isFile()) ?? base;
}

/** The generated files the fuzz reaches by its own imports and the console's — the engine's thousand cards are not walked. */
function generatedImports(entry: string): Array<string> {
  const seen = new Set<string>();
  const generated = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (seen.has(file) || !file.endsWith('.ts') || !fs.existsSync(file)) {
      continue;
    }
    seen.add(file);
    for (const [, spec] of fs.readFileSync(file, 'utf8').matchAll(/(?:from|import)\s+'([^']+)'/g)) {
      if (spec.includes('genfiles/')) {
        generated.add(spec);
      }
      const next = resolved(file, spec);
      if (next !== undefined && WALKED.some((dir) => next.startsWith(dir))) {
        queue.push(next);
      }
    }
  }
  return [...generated].sort();
}

describe('the engine fuzz on a runner', () => {
  it('its job makes the generated files its judges import', () => {
    const needs = generatedImports(path.join(ROOT, 'tests', 'fuzz', 'engineFuzz.spec.ts'));
    expect(needs, 'the judges still read the console\'s pages').to.not.be.empty;
    const job = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'engine-fuzz.yml'), 'utf8');
    const [made, played] = [job.indexOf('npm run make:cards'), job.indexOf('npm run fuzz:engine')];
    expect(made, `npm run make:cards — for ${needs.join(', ')}`).to.be.greaterThan(-1);
    expect(made, 'before the first game').to.be.lessThan(played);
  });
});
