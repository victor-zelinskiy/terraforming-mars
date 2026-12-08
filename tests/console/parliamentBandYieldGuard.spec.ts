import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE PARLIAMENT BAND'S NUMBERS ARE NEVER CUT BY ITS ROW — A SENTENCE YIELDS FIRST, IN ITS OWN BOX. The static guard of
 * the band's label chip (the screen census on the Deck, 2026-12-08: «Обновление» read «Красные · Народная поддержка
 * становится делегатами · Делегаты 1» with the count — the number the line is for — 92 px past the chips' row and
 * under its edge; `text/cut/b.con-band__num` to `span.con-band__chips`).
 *
 * The band's one-line law (invariant 13) was already the sheet's: a member yields in a STRICT order by `flex-basis: 0` +
 * `min-width` + `max-width: max-content`, in its own box, never by an ancestor's cut. The kicker, the quiet members
 * and a resolution's name spoke it; a LABEL — a whole sentence — was rigid, so on a narrow strip the rigid sentence
 * stood and the number after it went under the edge.
 *
 * What a browser shows is the contract's: `console-parliament-aquifer.spec.ts` holds a witness over every line the band
 * shows through a sitting — no number ever stands past its row.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const sheet = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console_parliament.less'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');

/** The band's chip block (`''` — no such block). */
function chipBlock(text: string): string {
  const band = text.indexOf('\n.con-band {');
  const at = text.indexOf('\n    &__chip {', band);
  if (band < 0 || at < 0) {
    return '';
  }
  let depth = 0;
  for (let i = text.indexOf('{', at); i < text.length; i++) {
    depth += text[i] === '{' ? 1 : text[i] === '}' ? -1 : 0;
    if (depth === 0) {
      return text.slice(at, i + 1);
    }
  }
  return '';
}
/** Does the member `--name` of a chip block yield in its own box by the line's one rule? */
const yields = (block: string, name: string): boolean =>
  new RegExp(`&--${name}(?:, &--[a-z-]+)* \\{ flex: 1 1 0; min-width: [\\d.]+(?:rem)?; max-width: max-content;`).test(block);

describe('the Parliament band: a sentence yields first, in its own box — a number is never cut by the row', () => {
  const block = chipBlock(sheet);

  it('the premise: a chip is rigid by default — a count keeps its number', () => {
    expect(block, 'the band\'s chip block').to.not.equal('');
    expect(block).to.match(/\n\s{8}flex-shrink: 0;/);
  });

  it('a LABEL yields by the line\'s one rule, as a resolution\'s name does', () => {
    expect(yields(block, 'res'), 'a resolution\'s name yields').to.equal(true);
    expect(yields(block, 'label'), 'a label yields').to.equal(true);
  });

  it('…and it yields IN ITS OWN BOX: a chip\'s words are a block that ends in an ellipsis', () => {
    const at = sheet.indexOf('\n    &__text {', sheet.indexOf('\n.con-band {'));
    const text = sheet.slice(at, sheet.indexOf('\n    }', at));
    expect(text).to.match(/display: block;/);
    expect(text).to.match(/min-width: 0;/);
    expect(text).to.match(/text-overflow: ellipsis;/);
    expect(text).to.match(/white-space: nowrap;/);
  });

  it('the row that holds the chips clips — which is why a rigid sentence cost the number after it', () => {
    const at = sheet.indexOf('\n    &__chips {', sheet.indexOf('\n.con-band {'));
    expect(sheet.slice(at, sheet.indexOf('\n    }', at))).to.match(/overflow: hidden;/);
  });

  it('CONTROL — the block as it stood (a rigid label) is told apart', () => {
    const stood = '\n    &__chip {\n        display: inline-flex;\n        flex-shrink: 0;\n        &--res { flex: 1 1 0; min-width: 2.6rem; max-width: max-content; }\n    }';
    expect(yields(stood, 'res')).to.equal(true);
    expect(yields(stood, 'label')).to.equal(false);
  });
});
