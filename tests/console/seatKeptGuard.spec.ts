import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A PLACE KEEPS ITS OUTLINE WHILE ITS CARD STANDS AWAY — the draft's shelf (`ConsoleDraftWorkspace.vue`,
 * `console.less` § `.con-draftws`).
 *
 * Under «LT Отобранные» the collected cards stand on the big row, and the shelf seats they left showed NOTHING: the
 * slot wore the flight's bare hold (opacity 0), and a row of four read as a gap and three (the 4K frame, 2026-12-05).
 * What a place wears is the place's, never the card's: a seat whose card stands away paints as a prepared seat. What
 * a browser shows is pinned by the draft's own spec (every such seat has a hairline and a ground, and its card is not
 * seen). This guard is the cheap net: the standing state is not the flight's hold, and the three ways a seat is
 * without its card draw ONE material.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const draft = fs.readFileSync(path.join(ROOT, 'src', 'client', 'components', 'console', 'draft', 'ConsoleDraftWorkspace.vue'), 'utf8').replace(/\r\n/g, '\n');
const less = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console.less'), 'utf8').replace(/\r\n/g, '\n');

describe('a place keeps its outline while its card stands away — the draft\'s shelf', () => {
  it('the away seat is a state of its own, and it is NOT the flight\'s bare hold', () => {
    expect(draft).to.contain('\'con-draftws__shelf-slot--away\': shelfAway(entry.name),');
    expect(draft).to.contain('\'con-deal-hold\': shelfHeld(entry.name) && !shelfAwaitingArrival(entry.name) && !shelfAway(entry.name),');
    const at = draft.indexOf('\nfunction shelfAway(');
    expect(at, 'shelfAway').to.be.greaterThan(-1);
    expect(draft.slice(at, draft.indexOf('\n}\n', at))).to.contain('return shelfDeparted.value.includes(name) && !shelfReturned.value.includes(name);');
  });

  it('ONE material for a seat without its card — awaiting, away and empty call the same mixin, and nothing redraws it by hand', () => {
    const mixin = /\n\.con-draftws-seat-material\(\) \{\n([^}]*)\}/.exec(less);
    expect(mixin, 'the mixin').to.not.equal(null);
    expect(mixin![1]).to.match(/box-shadow:\s*inset 0 0 0 \.05rem /).and.to.match(/background:\s*rgba\(/);
    // a hairline and a ground — never a glow (no blur, no spread)
    const shadows = [...mixin![1].matchAll(/box-shadow:\s*([^;]+);/g)].map((m) => m[1]);
    expect(shadows.every((value) => value.startsWith('inset 0 0 0 ')), `every shadow is a hairline · ${shadows.join(' | ')}`).to.equal(true);
    const block = (head: string): string => {
      const at = less.indexOf(head);
      expect(at, head).to.be.greaterThan(-1);
      return less.slice(at, less.indexOf('\n    }', at));
    };
    expect(block('    &__shelf-slot--awaiting,\n    &__shelf-slot--away {')).to.contain('.con-draftws-seat-material();').and.to.contain('opacity: 0 !important;');
    expect(block('    &__shelf-seat {')).to.contain('.con-draftws-seat-material();');
    expect([...less.matchAll(/\.con-draftws-seat-material\(\);/g)].length, 'the three states, two rules').to.equal(2);
  });

  it('CONTROL — the slot as it stood (the hold for every departed card) is told apart', () => {
    const stood = '\'con-deal-hold\': shelfHeld(entry.name) && !shelfAwaitingArrival(entry.name),';
    expect(stood).to.not.contain('!shelfAway(entry.name)');
    expect(draft).to.not.contain(stood);
  });
});
