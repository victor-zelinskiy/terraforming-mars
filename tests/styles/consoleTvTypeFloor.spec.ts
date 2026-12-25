import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/**
 * TV TYPE-FLOOR GUARD (docs/CONSOLE_TV_PREMIUM_PLAN.md §3.4 / §8.1): the TV
 * profile's own stylesheet must never set text below the couch floor —
 * 0.8rem = 16 logical px. Base sheets may keep smaller handheld sizes;
 * the TV recomposition exists precisely to raise them, so a sub-floor
 * font-size HERE is always a bug.
 */
describe('console_tv.less type floor', () => {
  it('declares no font-size below 0.8rem', () => {
    const file = path.join(__dirname, '..', '..', 'src', 'styles', 'console_tv.less');
    const text = fs.readFileSync(file, 'utf8');
    const offenders: Array<string> = [];
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      const noComments = line.replace(/\/\*.*?\*\//g, '');
      if (noComments.trim().startsWith('*') || noComments.trim().startsWith('/*')) {
        return;
      }
      const m = noComments.match(/font-size:\s*(0?\.\d+)rem/);
      if (m !== null && Number(m[1]) < 0.8) {
        offenders.push(`${i + 1}: ${line.trim()}`);
      }
    });
    expect(offenders, 'sub-floor font sizes in the TV profile:\n' + offenders.join('\n')).to.be.empty;
  });
});

/**
 * A SIZE'S TOKEN EXISTS. `font-size: var(--con-t-small, .72rem)` stood under the floor on the couch for a month: nobody ever declared
 * `--con-t-small`, so the fallback was the size, on every profile, and no profile could raise it (the rating veto of a sealed dossier, 2026-12-25).
 */
describe('the type tokens (`--con-t-*`)', () => {
  it('every one a sheet reads is declared by some sheet', () => {
    const root = path.join(__dirname, '..', '..', 'src', 'styles');
    const read = new Map<string, string>();
    const declared = new Set<string>();
    for (const name of fs.readdirSync(root).filter((file) => file.endsWith('.less'))) {
      const text = fs.readFileSync(path.join(root, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const [, token] of text.matchAll(/var\(\s*(--con-t-[a-z0-9-]+)/g)) {
        read.set(token, read.get(token) ?? name);
      }
      for (const [, token] of text.matchAll(/(--con-t-[a-z0-9-]+)\s*:/g)) {
        declared.add(token);
      }
    }
    expect(read.size, 'the sheets read their sizes off tokens').to.be.greaterThan(5);
    expect([...read].filter(([token]) => !declared.has(token)).map(([token, file]) => `${token} (${file})`)).to.deep.equal([]);
  });
});
