import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {expect} from 'chai';

/**
 * A WORD IS BROKEN BY US, NEVER BY THE BROWSER. `hyphens: auto` needs a dictionary: the browser the e2e pictures are taken in carries one, the app the
 * player has carries none — so a text stood whole on every picture («повысьте производ-ство…», six lines) and was cut on the couch (seven). The text
 * brings its own soft hyphens (`softHyphenate`), and `hyphens: manual` takes them in both.
 */
const DIR = join(__dirname, '..', '..', 'src', 'styles');
const bare = (less: string): string => less.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/(^|\s)\/\/[^\n]*/g, '$1');

function auto(less: string): Array<number> {
  return bare(less).split('\n').flatMap((line, i) => /hyphens\s*:\s*auto/.test(line) ? [i + 1] : []);
}

describe('hyphens are ours', () => {
  it('no sheet asks the browser to hyphenate — the app has no dictionary, and the picture of a test would show a text no player sees', () => {
    const found = readdirSync(DIR).filter((f) => f.endsWith('.less'))
      .flatMap((f) => auto(readFileSync(join(DIR, f), 'utf8')).map((line) => `${f}:${line}`));
    expect(found).to.deep.eq([]);
  });

  it('CONTROL — the rule is seen where it is written, and a comment that speaks of it is not one', () => {
    expect(auto('.a {\n  hyphens: auto;\n}\n/* hyphens: auto */\n// hyphens: auto\n.b { hyphens: manual; }')).to.deep.eq([2]);
  });
});
