import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * WHAT A CARD PAYS IF THROWN STANDS ON THE CARD'S PICTURE — the static guard of the hand album's pay plate (#297: in
 * «Действия карт › Красные › Сброс карт» the «+0» plate stood on the rule text of the card it prices — a word, a «/»
 * and a figure of the card's own rules were under it; the screen census, `text/covered/span.pcard-sym`, and its
 * picture, 2026-12-08).
 *
 * A face has one part that says nothing a decision needs: its picture. The plate rides the picture's bottom edge from
 * inside — anchored to THIS card's picture (a picture ends where its card's rules begin), with the thumb's own
 * proportion as the fallback. What a browser shows is the census's.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const sheet = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console_card_discard.less'), 'utf8')
  .replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');

/** Where a pay plate may stand on its card's rules — an empty list is a plate on the picture. */
function standsOnRules(text: string): Array<string> {
  const at = text.indexOf('.con-hand__payplate {');
  const rule = at < 0 ? '' : text.slice(at, text.indexOf('\n}', at));
  const found: Array<string> = [];
  const bottoms = Array.from(rule.matchAll(/\n\s*bottom:\s*([^;]+);/g)).map((m) => m[1].trim());
  if (bottoms.some((value) => /^[\d.]+rem$/.test(value))) {
    found.push('the plate hangs a fixed step over the card\'s foot — where its rules are printed');
  }
  if (!bottoms.some((value) => /anchor\(--con-hand-art bottom\)/.test(value))) {
    found.push('the plate is not anchored to its card\'s picture');
  }
  return found;
}

describe('what a card pays if thrown stands on the card\'s picture', () => {
  it('the plate rides the bottom edge of its own card\'s picture', () => {
    expect(standsOnRules(sheet)).to.deep.equal([]);
  });

  it('each slot scopes the anchor to its own face — a plate never rides a neighbour\'s picture', () => {
    expect(sheet).to.match(/\.con-hand__slot \{ anchor-scope: ~"--con-hand-art"; \}/);
    expect(sheet).to.match(/\.con-hand__slot \.pcard__art \{ anchor-name: ~"--con-hand-art"; \}/);
  });

  it('an engine with no anchors keeps the plate on the thumb\'s picture (a share of the face, stated FIRST)', () => {
    const rule = sheet.slice(sheet.indexOf('.con-hand__payplate {'));
    const first = /\n\s*bottom:\s*([^;]+);/.exec(rule)?.[1] ?? '';
    expect(first).to.match(/^[\d.]+%$/);
    expect(parseFloat(first), 'above the rule zone of the album\'s thumb (the picture ends at four fifths of the face)').to.be.greaterThan(20);
  });

  it('CONTROL — the plate as it stood is told apart', () => {
    const stood = '.con-hand__payplate {\n    position: absolute;\n    left: 50%;\n    bottom: .35rem;\n    transform: translateX(-50%);\n}\n';
    expect(standsOnRules(stood)).to.deep.equal([
      'the plate hangs a fixed step over the card\'s foot — where its rules are printed',
      'the plate is not anchored to its card\'s picture',
    ]);
  });
});
