import {expect} from 'chai';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

/*
 * A WAIT FOR SOMEBODY ELSE'S PROMISE SAYS WHAT KIND OF WAIT IT IS (CI #435 — the monkey's hidden page on `aerospace-family`).
 *
 * `settled(what, promise)` is a bare promise to the kernel. Most of them are a FLIGHT: a chain's link, a hop, a pass of
 * printed icons. On a page that does not paint no flight ends, and the kernel says so of a bound that came there
 * («planned: the page gave the motion …») — but only for a wait it knows to be a motion. The commit's rail chain awaited
 * its links as bare promises, so on a hidden page its bound read as a lost signal. A bound that SPEAKS therefore names
 * its wait's family; a bound that is quiet (its owner says the ending) has nothing to misname.
 */
const ROOT = 'src/client';

function filesOf(dir: string): Array<string> {
  return readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesOf(path) : /\.(ts|vue)$/.test(entry.name) ? [path] : [];
  });
}

/** The text between the bracket at `open` and its pair (strings and templates skipped). */
function inside(source: string, open: number): string {
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    const c = source[i];
    if (c === '\'' || c === '"' || c === '`') {
      for (i++; i < source.length && source[i] !== c; i++) {
        i += source[i] === '\\' ? 1 : 0;
      }
    } else if (c === '(' || c === '[' || c === '{') {
      depth++;
    } else if ((c === ')' || c === ']' || c === '}') && --depth === 0) {
      return source.slice(open + 1, i);
    }
  }
  return source.slice(open + 1);
}

/** Every `….wait(settled(…), {…})` of a source: the settled call's text and the wait's options. */
export function settledWaits(source: string): Array<{call: string, options: string}> {
  const out: Array<{call: string, options: string}> = [];
  for (const m of source.matchAll(/\.wait\(\s*settled\(/g)) {
    const whole = inside(source, m.index + m[0].indexOf('('));
    const call = inside(source, m.index + m[0].length - 1);
    out.push({call, options: whole.slice(whole.indexOf(call) + call.length + 1)});
  }
  return out;
}

const FAMILY = /,\s*'(motion|server|promise|player|signal)'\s*$/;
const unnamed = (source: string): Array<string> => settledWaits(source)
  .filter(({call, options}) => /\bbound:/.test(options) && !/\bquiet:/.test(options) && !FAMILY.test(call))
  .map(({call}) => call.slice(0, 70).replace(/\s+/g, ' '));

describe('a bounded wait for a promise names its family (#435)', () => {
  it('no bound that speaks stands over a promise of an unnamed kind', () => {
    const found = filesOf(ROOT).flatMap((file) => unnamed(readFileSync(file, 'utf8')).map((call) => `${file.replace(/\\/g, '/')}: settled(${call}`));
    expect(found, 'say what it waits for: `settled(what, promise, \'motion\')` for a flight').to.deep.equal([]);
  });

  it('CONTROL — the check sees an unnamed one, and lets a named or a quiet one be', () => {
    expect(unnamed('a.wait(settled(\'x (y)\', f(1, 2)), {bound: {ms: 5}})')).to.have.length(1);
    expect(unnamed('a.wait(settled(\'x\', f(), \'motion\'), {bound: {ms: 5}})')).to.deep.equal([]);
    expect(unnamed('a.wait(settled(\'x\', f()), {bound: {ms: 5, quiet: \'said elsewhere\'}})')).to.deep.equal([]);
  });
});
