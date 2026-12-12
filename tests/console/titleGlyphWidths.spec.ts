import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {CardName} from '@/common/cards/CardName';
import {runWidthEm, TITLE_GLYPH_WIDTHS} from '@/client/components/premiumCard/titleGlyphWidths';
import {nameplateFit, TIER_TYPE} from '@/client/components/premiumCard/titleFit';

/*
 * A CARD'S NAME IS SHRUNK FOR THE WIDTH ITS LETTERS HAVE (`titleGlyphWidths.ts`, `titleFit.nameplateFit` § `run`).
 *
 * The nameplate's type steps down until the widest line fits the plate, and the line was measured by counting characters.
 * «Щ» is 1.6 of the average one: «ГОРНОПРОМЫШЛЕННЫЙ» lost the edge of its last letter on a discounted plate (the screen
 * census, 4K, 2026-12-10), and 88 of the 1117 Russian names are wider than their count. The table is the font files' own.
 */
const ROOT = path.resolve(__dirname, '..', '..');

/** The advance widths of a TrueType file, by character, in thousandths of an em (`head`, `hhea`, `hmtx`, `cmap` format 4). */
function advances(file: string): (c: string) => number | undefined {
  const b = fs.readFileSync(path.join(ROOT, 'assets', file));
  const tables = new Map<string, number>();
  for (let i = 0; i < b.readUInt16BE(4); i++) {
    tables.set(b.toString('latin1', 12 + 16 * i, 16 + 16 * i), b.readUInt32BE(20 + 16 * i));
  }
  const at = (name: string): number => tables.get(name) ?? -1;
  const em = b.readUInt16BE(at('head') + 18);
  const metrics = b.readUInt16BE(at('hhea') + 34);
  const cmap = at('cmap');
  let sub = -1;
  for (let i = 0; i < b.readUInt16BE(cmap + 2); i++) {
    const o = cmap + b.readUInt32BE(cmap + 8 + 8 * i);
    if (b.readUInt16BE(o) === 4 && b.readUInt16BE(cmap + 4 + 8 * i) === 3) {
      sub = o;
    }
  }
  const segs = b.readUInt16BE(sub + 6);
  return (c) => {
    const code = c.charCodeAt(0);
    for (let s = 0; s < segs; s += 2) {
      const end = b.readUInt16BE(sub + 14 + s);
      if (code > end) {
        continue;
      }
      const start = b.readUInt16BE(sub + 16 + segs + s);
      if (code < start) {
        return undefined;
      }
      const delta = b.readUInt16BE(sub + 16 + 2 * segs + s);
      const rangeAt = sub + 16 + 3 * segs + s;
      const range = b.readUInt16BE(rangeAt);
      const glyph = range === 0 ? (code + delta) & 0xffff : b.readUInt16BE(rangeAt + range + 2 * (code - start));
      return glyph === 0 ? undefined : Math.round(1000 * b.readUInt16BE(at('hmtx') + 4 * Math.min(glyph, metrics - 1)) / em);
    }
    return undefined;
  };
}

function russian(): Record<string, string> {
  const dir = path.join(ROOT, 'src', 'locales', 'ru');
  return Object.assign({}, ...fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))));
}

describe('the card name\'s type is measured by its letters, not by their number', () => {
  it('the table is the font files\' own (a replaced font fails here)', () => {
    const latin = advances('Prototype.ttf');
    const cyrillic = advances('Prototype-ru.ttf');
    const apart: Array<string> = [];
    let read = 0;
    for (const [width, chars] of TITLE_GLYPH_WIDTHS) {
      for (const c of chars) {
        const own = (/[А-Яа-яЁё]/.test(c) ? cyrillic : latin)(c);
        read++;
        if (own === undefined || Math.abs(own - width) > 1) {
          apart.push(`${c}: ${width} in the table, ${own} in the font`);
        }
      }
    }
    expect(read).to.be.greaterThan(130);
    expect(apart).to.deep.equal([]);
  });

  it('a wide name shrinks for its width; a name within its count is what it was', () => {
    const mine = nameplateFit('Горнопромышленный район');
    expect(mine.measure).to.equal(17);
    expect(mine.run).to.be.greaterThan(17).and.lessThan(18);
    expect(nameplateFit('Энергосбережение').run).to.equal(nameplateFit('Энергосбережение').measure);
  });

  it('every card of the two shipped copies: the run carries its longest word whole', () => {
    const ru = russian();
    let wider = 0;
    for (const name of Object.values(CardName) as Array<string>) {
      for (const title of [name, ru[name] ?? name]) {
        const {tier, measure, run} = nameplateFit(title);
        const {cw, tracking, caps} = TIER_TYPE[tier];
        for (const word of title.split(/[ \t\n]+|(?<=[-–—/])/)) {
          expect(run * cw, title).to.be.at.least(runWidthEm(word, tracking, caps) - 0.001);
        }
        expect(run, title).to.be.at.least(measure);
        wider += run > measure ? 1 : 0;
      }
    }
    expect(wider, 'anti-vacuous: the count was short of some').to.be.greaterThan(60);
  });

  it('the tiers\' averages are the sheet\'s', () => {
    const sheet = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'premium_card.less'), 'utf8');
    for (const {cw, tracking} of Object.values(TIER_TYPE)) {
      expect(sheet).to.include(`--pcard-title-cw: ${cw}`);
      expect(sheet).to.match(new RegExp(`letter-spacing: ${String(tracking).replace('.', '\\.')}em`));
    }
  });
});
