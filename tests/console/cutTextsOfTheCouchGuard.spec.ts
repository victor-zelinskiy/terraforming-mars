import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THREE TEXTS THE COUCH LAYOUT CUT — the static guard of their cures (the screen census named each in whole games,
 * 2026-12-06; what a browser shows is the census's: `text/cut/div.con-context__reason`, `…con-strat__ownseal-*`,
 * `…con-vpx__lg-*`).
 *
 * ① A CLOSED FOLD HIDES BY VISIBILITY. The context panel keeps its refusal's words in the tree on a legal cell — the
 *   well is the sections' stable anchor — folded to nothing by a zero row. A zero box alone leaves them «there» for a
 *   reader of the page (and for the audit: a reason cut to nothing by its own box).
 * ② THE RAIL'S SEAL NEVER LEAVES ITS ROW. Its grid track is the seal's own width and the rail's list clips: on the
 *   couch «ПОЛУЧЕНО» at a readable size ran under the list's edge and lost its tick.
 * ③ A WELL OF TWO LINES SAYS WHAT DOES NOT FIT. The points tile's ledger was a wrapping flex row under
 *   `overflow: hidden`: a third line showed its top six pixels.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const sheet = (name: string): string => fs.readFileSync(path.join(ROOT, 'src', 'styles', name), 'utf8')
  .replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
const less = sheet('console.less');
const tv = sheet('console_tv.less');
/** The body of the FIRST rule `    &__<name> {` after `from` in a sheet. */
const block = (text: string, name: string, from = 0): string => {
  const at = text.indexOf(`\n    &__${name} {`, from);
  return at < 0 ? '' : text.slice(at, text.indexOf('\n    }', at));
};

describe('three texts the couch layout cut', () => {
  it('① a closed reason well is not displayed — by visibility, never by a zero box alone', () => {
    expect(less).to.match(/&__reason-well:not\(&__reason-well--open\) > \.con-context__reason \{ visibility: hidden; \}/);
  });

  describe('② the strategy rail\'s seal never leaves its row', () => {
    const railAt = less.indexOf('\n.con-strat {');
    /** What lets a seal run past its row — an empty list is a seal that fits. */
    const runs = (seal: string, word: string): Array<string> => {
      const found: Array<string> = [];
      if (!/min-width:\s*0;/.test(seal) || !/max-width:\s*100%;/.test(seal)) {
        found.push('the seal may be wider than its row');
      }
      if (!/overflow:\s*hidden;/.test(word) || !/text-overflow:\s*ellipsis;/.test(word) || !/min-width:\s*0;/.test(word)) {
        found.push('the seal\'s word cannot yield');
      }
      return found;
    };

    it('the seal is no wider than its row gives it, and its word yields by an ellipsis', () => {
      expect(railAt, 'the rail\'s sheet').to.be.greaterThan(-1);
      expect(runs(block(less, 'ownseal', railAt), block(less, 'ownseal-word', railAt))).to.deep.equal([]);
    });

    it('on the couch the word is the seal: no tick beside a word of that size', () => {
      expect(tv).to.match(/\.con-strat__ownseal-tick \{ display: none; \}/);
    });

    it('CONTROL — the seal as it stood is told apart', () => {
      const stoodSeal = '\n    &__ownseal {\n        grid-column: 3;\n        justify-self: end;\n        display: inline-flex;\n    }';
      const stoodWord = '\n    &__ownseal-word {\n        font-size: .5rem;\n        letter-spacing: .07rem;\n    }';
      expect(runs(stoodSeal, stoodWord)).to.deep.equal(['the seal may be wider than its row', 'the seal\'s word cannot yield']);
    });
  });

  describe('③ the points tile\'s ledger has its lines — two, three on the couch — and says what does not fit', () => {
    const vpxAt = less.indexOf('\n.con-vpx {');
    /** What cuts a ledger's line silently — an empty list is a well whose overflow is said. */
    const cuts = (well: string, lines: string): Array<string> => {
      const found: Array<string> = [];
      if (/flex-wrap:\s*wrap;/.test(well) && /overflow:\s*hidden;/.test(well)) {
        found.push('the well wraps its pieces under `overflow: hidden` (a line past its height is cut)');
      }
      if (!/-webkit-line-clamp:\s*2;/.test(lines) || !/overflow:\s*hidden;/.test(lines)) {
        found.push('the lines are not clamped (nothing says what does not fit)');
      }
      if (!/line-height:\s*var\(--con-vpx-lg-line, [\d.]+rem\);/.test(lines)) {
        found.push('a line\'s height is not a length (a larger figure makes the well taller)');
      }
      return found;
    };

    it('the well clamps its lines; a line is a length of its profile', () => {
      expect(vpxAt, 'the explorer\'s sheet').to.be.greaterThan(-1);
      expect(cuts(block(less, 'tile-ledger', vpxAt), block(less, 'lg-lines', vpxAt))).to.deep.equal([]);
      // The clamp's lines are the well's own height in every profile, so no tile changes its box with its ledger: base 2 × 1.07 ≤ 2.15;
      // the couch 3 × 1.5 = 4.5 (two of them ended «+6 Условные карты …» over a tile half empty, 2026-12-25).
      const couch = /&__tile-ledger \{ font-size: var\(--con-t-body\); min-height: ([\d.]+)rem; --con-vpx-lg-line: ([\d.]+)rem; \}/.exec(tv);
      const clamp = /&__lg-lines \{ -webkit-line-clamp: (\d+); line-clamp: \1; \}/.exec(tv);
      expect([couch === null, clamp === null], 'the couch states the well, its line and its clamp').to.deep.equal([false, false]);
      expect(Number(couch![1])).to.equal(Number(clamp![1]) * Number(couch![2]));
    });

    it('the template gives the well its lines', () => {
      const vue = fs.readFileSync(path.join(ROOT, 'src', 'client', 'components', 'console', 'ConsoleScoreExplorer.vue'), 'utf8').replace(/\r\n/g, '\n');
      expect(vue).to.match(/<span class="con-vpx__tile-ledger">\s*(?:<!--[\s\S]*?-->\s*)?<span class="con-vpx__lg-lines">/);
    });

    it('CONTROL — the well as it stood is told apart', () => {
      const stood = '\n    &__tile-ledger {\n        display: flex;\n        flex-wrap: wrap;\n        min-height: 2.15rem;\n        overflow: hidden;\n    }';
      expect(cuts(stood, '')).to.deep.equal([
        'the well wraps its pieces under `overflow: hidden` (a line past its height is cut)',
        'the lines are not clamped (nothing says what does not fit)',
        'a line\'s height is not a length (a larger figure makes the well taller)',
      ]);
    });
  });
});
