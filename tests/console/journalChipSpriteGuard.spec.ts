import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A SPRITE IS A SHARE OF ITS PLATE — the journal's impact chips (`src/styles/journal.less`).
 *
 * A production chip draws its resource on a brown production plate. The sprite was sized in PIXELS (11 px) inside a
 * plate the console re-sizes in rem — 58 px on the TV at 4K: a dot, and which production moved was left to its colour
 * (the gallery's own 4K frame, 2026-12-05). What a browser shows is pinned by `console-journal-chronicle.spec.ts`
 * (every production sprite is 55–80 % of its plate, on three profiles). This guard is the cheap net for every sheet
 * that styles a chip's icon: its sprite is `contain`, `cover` or a percentage — never a length.
 */
const STYLES = path.resolve(__dirname, '..', '..', 'src', 'styles');
const strip = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '');

/** Every `background-size` declared in a rule whose selector names a journal chip's icon: `[sheet, value]`. */
function spriteSizes(sheet: string, text: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const m of strip(text).matchAll(/([^{}]*journal-child-row__chip-icon[^{}]*)\{([^{}]*)\}/g)) {
    for (const size of m[2].matchAll(/background-size:\s*([^;]+);/g)) {
      out.push([sheet, size[1].trim()]);
    }
  }
  return out;
}
const sizedByLength = (value: string): boolean => /\d(?:px|rem|em|pt)\b/.test(value);

describe('a sprite is a share of its plate — the journal\'s impact chips', () => {
  const sheets = fs.readdirSync(STYLES).filter((name) => name.endsWith('.less'));
  const found = sheets.flatMap((name) => spriteSizes(name, fs.readFileSync(path.join(STYLES, name), 'utf8').replace(/\r\n/g, '\n')));

  it('the scan reads the chips\' icon rules (the stock chip\'s and the production chip\'s)', () => {
    expect(found.filter(([sheet]) => sheet === 'journal.less').map(([, value]) => value)).to.include('contain').and.to.include('65% 65%');
  });

  it('no sheet sizes a chip\'s sprite by a length', () => {
    expect(found.filter(([, value]) => sizedByLength(value)).map(([sheet, value]) => `${sheet}: ${value}`)).to.deep.equal([]);
  });

  it('CONTROL — the rule as it stood is told apart', () => {
    const stood = '.journal-child-row__chip--prod {\n    .journal-child-row__chip-icon {\n        width: 17px;\n        background-size: 11px 11px;\n    }\n}';
    expect(spriteSizes('stood', stood).map(([, value]) => value)).to.deep.equal(['11px 11px']);
    expect(sizedByLength('11px 11px')).to.equal(true);
    expect(sizedByLength('65% 65%')).to.equal(false);
    expect(sizedByLength('contain')).to.equal(false);
  });
});
