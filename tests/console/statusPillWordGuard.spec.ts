import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A SEAT's STATUS PILL IS AS WIDE AS WHAT IT SAYS — the static guard of a class the screen census named on the top
 * strip (2026-12-08): `text/outside/span.con-status__pstatus-text` — «✓ ЗАВЕРШЕНО» 55 px past its own pill at the
 * final scoring of five seats on the couch's 4K — and `text/outside/b.con-status__pstatus-counter` — «1/2» 14 px past
 * it in a vote of a crowded table.
 *
 * The strip's own law: on a crowded table the NAME gives way first (an ellipsis); the status pill and the counter never
 * truncate. The crowded ribbon took the pill's floor in rem away with `min-width: 0` — which, on a flex item, also
 * lets it SHRINK under its content: the pill shrank with the name, and its word stood out of it. The floor goes; the
 * content's own minimum stays. What a browser shows is the census's (the class is gone from its reading).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const sheet = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console.less'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations the crowded ribbon gives the pill (`''` — no such rule). */
const denseRule = (text: string): string => /\.con-status__ribbon--dense \.con-status__pstatus \{([^}]*)\}/.exec(text)?.[1] ?? '';
/** What lets a crowded pill go under its own word — an empty list is a pill that is as wide as what it says. */
function shrinksUnderItsWord(rule: string): Array<string> {
  const found: Array<string> = [];
  const min = /min-width:\s*([^;]+);/.exec(rule)?.[1].trim();
  if (min === undefined) {
    found.push('the crowded ribbon states no minimum for the pill (the floor in rem of the roomy ribbon stays)');
  } else if (min !== 'min-content' && min !== 'auto' && min !== 'max-content') {
    found.push(`the pill may shrink under its content (min-width: ${min})`);
  }
  if (/overflow:\s*hidden|text-overflow/.test(rule)) {
    found.push('the pill clips its own word');
  }
  return found;
}

describe('a seat\'s status pill is as wide as what it says', () => {
  it('the premise: the NAME is what gives way on a crowded table — it clips to an ellipsis', () => {
    const at = sheet.indexOf('\n    &__pname {');
    const name = sheet.slice(at, sheet.indexOf('\n    }', at));
    expect(name).to.match(/overflow:\s*hidden;/);
    expect(name).to.match(/text-overflow:\s*ellipsis;/);
  });

  it('the premise: the pill holds its face and its sizers in ONE grid cell and never wraps a word', () => {
    const at = sheet.indexOf('\n    &__pstatus {');
    const pill = sheet.slice(at, sheet.indexOf('\n        &--active', at));
    expect(pill).to.match(/display:\s*inline-grid;/);
    expect(pill).to.match(/white-space:\s*nowrap;/);
    expect(pill, 'the pill itself clips nothing').to.not.match(/overflow:\s*hidden/);
    // (A floor in rem is also what a flex row may shrink a box TO: at a table of three long names «ФАЗА ПРОЛОГОВ» stood 7 px past
    //  its pill on the roomy ribbon — the pass of 2026-12-12.)
    expect(pill, 'the roomy pill never shrinks to its floor under a longer word').to.match(/flex-shrink:\s*0;/);
  });

  it('the crowded ribbon takes the floor in rem away — and the pill never goes under its own word', () => {
    expect(denseRule(sheet), 'the crowded ribbon\'s rule of the pill').to.not.equal('');
    expect(shrinksUnderItsWord(denseRule(sheet))).to.deep.equal([]);
  });

  it('a crowded SEAT knows how small it may be: its dot, the first letters of its name, its whole pill', () => {
    // (Five seats, one of them acting: with no floor of its own the widest pill of the row stood out of its chip and under the next
    //  one — «ОЗЕЛЕНЕНИЕ», 2026-12-13 — while a long name beside it kept letters to spare. A flex row cannot state that floor:
    //  the smallest width of a line that does not wrap is the whole line. A grid's track states both ends.)
    const seat = /\.con-status__ribbon--dense \.con-status__player \{([^}]*)\}/.exec(sheet)?.[1] ?? '';
    expect(seat).to.match(/display:\s*inline-grid;/);
    expect(seat).to.match(/grid-template-columns:\s*auto minmax\([\d.]+rem, auto\);/);
    expect(seat).to.match(/min-width:\s*min-content;/);
    expect(sheet, 'nothing takes the floor away again').to.not.match(/\.con-status__player[^{}]*\{[^}]*min-width:\s*0;[^}]*\}\s*\.con-status__ribbon/);
  });

  it('CONTROL — the rule as it stood is told apart, and so is a pill that clips', () => {
    expect(shrinksUnderItsWord(' min-width: 0; ')).to.deep.equal(['the pill may shrink under its content (min-width: 0)']);
    expect(shrinksUnderItsWord(' min-width: 2rem; ')).to.deep.equal(['the pill may shrink under its content (min-width: 2rem)']);
    expect(shrinksUnderItsWord(' min-width: min-content; overflow: hidden; ')).to.deep.equal(['the pill clips its own word']);
    expect(shrinksUnderItsWord(' color: red; ')).to.deep.equal(['the crowded ribbon states no minimum for the pill (the floor in rem of the roomy ribbon stays)']);
  });
});
