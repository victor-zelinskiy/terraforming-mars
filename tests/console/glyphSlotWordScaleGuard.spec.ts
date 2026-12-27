import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A WORD IN A GLYPH'S SLOT IS NOT SCALED TWICE — the static guard of the TV double-scale class as the screen census
 * named it on a colony's trade result (2026-12-08, the couch's 4K): «+2 ДЕЛЕГАТЫ НА РЕЗОЛЮЦИЮ» stood across the whole
 * result panel, and the rows under it ran out of their section (`text/cut/…>em`, `text/cut/div.con-colfocus__rsec-label`).
 *
 * The result's glyph slot is ZOOMED by the UI scale for its sprites (they are sized in px). A unit with only WORDS for
 * a picture is sized in rem — which already carries that scale: on a profile whose scale is 2 the word was drawn at
 * twice the slot's size. The scale is divided back out of the word once; and the delegates — the one such unit that
 * was a sentence — are the Parliament's own delegate (`colonyTradePlan`). What a browser shows is the contract's
 * (`console-colony-venus-trade-delegates.spec.ts` asks the audit of the result).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const sheet = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console.less'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
const plan = fs.readFileSync(path.join(ROOT, 'src', 'client', 'components', 'colonies', 'colonyTradePlan.ts'), 'utf8').replace(/\r\n/g, '\n');

/** The glyph slot's rule with its nested block (`''` — no such rule). */
const slotRule = (text: string): string => {
  const at = text.indexOf('\n    &__rglyph {');
  return at < 0 ? '' : text.slice(at, text.indexOf('\n    }', at));
};
/** What draws a word of the slot at twice its size — an empty list is a word scaled once. */
function scalesItsWordTwice(rule: string): Array<string> {
  if (!/\n\s*zoom:\s*var\(--con-ui-scale, 1\);/.test(rule)) {
    return []; // the slot is not zoomed by the scale: its word is sized by its rem alone
  }
  return /> \.con-colfocus__rlabel \{ zoom: calc\(1 \/ var\(--con-ui-scale, 1\)\); \}/.test(rule) ? [] :
    ['the slot is zoomed by the UI scale and the word in it does not divide the scale back out'];
}

describe('a word in a glyph\'s slot is not scaled twice', () => {
  it('the premise: the result\'s glyph slot is zoomed by the UI scale (its sprites are px), its word is sized in rem', () => {
    expect(slotRule(sheet), 'the slot\'s rule').to.match(/\n\s*zoom:\s*var\(--con-ui-scale, 1\);/);
    const at = sheet.indexOf('\n    &__rlabel {');
    expect(sheet.slice(at, sheet.indexOf('\n    }', at))).to.match(/\.con-small\(\.7rem\);/);
  });

  it('the word divides the scale back out, once', () => {
    expect(scalesItsWordTwice(slotRule(sheet))).to.deep.equal([]);
  });

  it('…and the delegates are a picture: the reward and its display shape carry the delegate\'s icon', () => {
    expect(plan).to.match(/gains\.push\(\{\.\.\.tag, direction: 'gain', icon: 'delegate', label: 'Delegates to a resolution'/);
    expect(plan).to.match(/return \{amount, icon: 'delegate', label: 'Delegates to a resolution'\};/);
  });

  it('CONTROL — the slot as it stood is told apart; a slot that is not zoomed owes nothing', () => {
    const stood = '\n    &__rglyph {\n        display: inline-flex;\n        zoom: var(--con-ui-scale, 1);\n        &--lg { zoom: calc(1.25 * var(--con-ui-scale, 1)); }\n';
    expect(scalesItsWordTwice(stood)).to.deep.equal(['the slot is zoomed by the UI scale and the word in it does not divide the scale back out']);
    expect(scalesItsWordTwice('\n    &__rglyph {\n        display: inline-flex;\n')).to.deep.equal([]);
  });
});
