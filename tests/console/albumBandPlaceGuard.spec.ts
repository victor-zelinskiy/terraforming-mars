import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * AN ALBUM's STATE BAND STANDS ON THE PICTURE, NEVER ON THE PRINT — the static guard of #370 (the screen census with
 * its camera, 2026-12-08: `text/covered/span.pcard__cost-value` under `span.con-cards__pickband…` — the band of a
 * marked card, «⌫ СБРОШЕНА» in a discard, «✓ В МИССИЮ 2 · 2» in the campaign's carry-over, lay over the card's header:
 * the one card the player had just marked was the one whose cost and name could not be read).
 *
 * The band's base place is the card's top edge (`top: -.6rem` — a strip's cards are large and their header clears
 * it); in an album the cards are small and the band is drawn at 1.35 of its size, so two thirds of it stood on the
 * header. The album's slot — one mixin for the hand's album and the shared one — hangs the band from the top edge of
 * its own card's PICTURE, by an anchor scoped to the slot. What a browser shows is the contract's
 * (`console-carryover-album.spec.ts` asks the audit of a kept card and the band's place against its picture).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (name: string): string => fs.readFileSync(path.join(ROOT, 'src', 'styles', name), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
const album = read('console_card_album.less');
const base = read('console.less');

/** The album slot's mixin body (`''` — no such mixin). */
const slotMixin = (text: string): string => {
  const at = text.indexOf('\n.con-album-slot() {');
  return at < 0 ? '' : text.slice(at, text.indexOf('\n}\n', at));
};
/** What leaves an album's band on its card's print — an empty list is a band that rides the picture. */
function standsOnThePrint(mixin: string): Array<string> {
  const found: Array<string> = [];
  if (!/\n\s*anchor-scope:\s*~"--con-hand-art";/.test(mixin)) {
    found.push('the slot does not scope the picture\'s anchor to itself (a band could ride a neighbour\'s picture)');
  }
  if (!/\.pcard__art \{ anchor-name: ~"--con-hand-art"; \}/.test(mixin)) {
    found.push('the card\'s picture is no anchor in the slot');
  }
  if (!/\.con-cards__pickband\.con-cards__pickband \{ top: ~"calc\(anchor\(--con-hand-art top\) \+ [\d.]+rem\)"; \}/.test(mixin)) {
    found.push('the band is not hung from the top edge of the picture');
  }
  return found;
}

describe('an album\'s state band stands on the picture, never on the print', () => {
  it('the premise: the band\'s base place is the card\'s top edge, and an album draws it larger than a strip does', () => {
    const at = base.indexOf('\n    &__pickband {');
    expect(base.slice(at, base.indexOf('\n    }', at))).to.match(/top:\s*-\.6rem;/);
    expect(slotMixin(album)).to.match(/\.con-cards__pickband \{ zoom: ~"calc\(1\.35 \/ var\(--con-hand-zoom, 0\.66\)\)"; \}/);
  });

  it('the premise: both albums stand on the ONE slot mixin', () => {
    expect(album).to.match(/&__slot \{\n\s*\.con-album-slot\(\);/);
    expect(read('console.less') + read('console_card_discard.less') + album).to.match(/\.con-album-slot\(\);/);
  });

  it('the slot hangs the band from the top edge of its own card\'s picture', () => {
    expect(slotMixin(album), 'the slot\'s mixin').to.not.equal('');
    expect(standsOnThePrint(slotMixin(album))).to.deep.equal([]);
  });

  it('…and so does the slot of every row: a name printed in two lines is read under «✓ ВЫБРАНА»', () => {
    const at = base.indexOf('\n.con-cards__slot {\n    anchor-scope:');
    const rule = at < 0 ? '' : base.slice(at, base.indexOf('\n}\n', at));
    expect(rule, 'the row slot\'s own scope').to.match(/anchor-scope: ~"--con-hand-art";/);
    expect(rule).to.match(/\.pcard__art \{ anchor-name: ~"--con-hand-art"; \}/);
    expect(rule, 'the refusal\'s reason stands on the picture, never over the count and the points at the card\'s foot').to.match(/> \.con-cards__reason \{ bottom: ~"anchor\(--con-hand-art bottom, [\d.]+rem\)"; \}/);
    expect(rule, 'a face with no picture keeps the band on its top edge').to.match(/\.con-cards__pickband\.con-cards__pickband \{ top: ~"calc\(anchor\(--con-hand-art top, -[\d.]+rem\) \+ [\d.]+rem\)"; \}/);
  });

  it('on the couch a band over a small card of a grid is read: never under the floor, whatever the card\'s own size', () => {
    const at = read('console_tv.less').match(/&__strip--grid > \.con-cards__slot > \.con-cards__pickband \{ zoom: (.+); \}/);
    expect(at?.[1], 'the card\'s own zoom is divided back out, and a larger card keeps its larger band')
      .to.eq('max(calc(1 / var(--con-ui-scale, 1)), calc(1 / var(--con-slot-z, var(--con-ui-scale, 1))))');
    expect(base, 'the grid\'s slot says its zoom').to.match(/> \.con-cards__slot \{ --con-slot-z: var\(--con-cards-grid-zoom, [\d.]+\); zoom: var\(--con-slot-z\); \}/);
  });

  it('CONTROL — the slot as it stood is told apart', () => {
    const stood = '\n.con-album-slot() {\n    position: relative;\n    .con-cards__pickband { zoom: ~"calc(1.35 / var(--con-hand-zoom, 0.66))"; }\n}\n';
    expect(standsOnThePrint(slotMixin(stood))).to.deep.equal([
      'the slot does not scope the picture\'s anchor to itself (a band could ride a neighbour\'s picture)',
      'the card\'s picture is no anchor in the slot',
      'the band is not hung from the top edge of the picture',
    ]);
  });
});
