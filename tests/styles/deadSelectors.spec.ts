import {expect} from 'chai';
import {createRequire} from 'module';
import * as fs from 'fs';
import * as path from 'path';

/**
 * A RULE THAT CAN MATCH NOTHING. Inside `html.con-profile-tv { .con-x { … } }` a second `&` — `&__a--on &__b`, `.host &` — repeats the WHOLE parent, and the
 * compiled selector asks for an `<html>` inside a `<div>`: `html.con-profile-tv .con-x__a--on html.con-profile-tv .con-x__b`. The sheet compiles, no linter
 * speaks, and the state it was written for never comes (twice on one day, 2026-12-28: the menu's second line, the track's closed cells).
 */
export function pageInsideThePage(css: string): Array<string> {
  const found = new Set<string>();
  for (const [, selectors] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)) {
    for (const selector of selectors.split(/,(?![^(]*\))/).map((s) => s.trim().replace(/\s+/g, ' '))) {
      if (/\S (?:> )?html\b/.test(selector)) {
        found.add(selector);
      }
    }
  }
  return [...found].sort();
}

describe('a selector of the compiled sheet can match', () => {
  it('the reading: the page inside the page is named, a page at the start and a class called after it are not', () => {
    expect(pageInsideThePage('html.a .b { x: y } .b--on html.a .c, .d { x: y } html.a body { x: y } .con-html .e { x: y } /* .b html.a */')).to.deep.equal(['.b--on html.a .c']);
  });

  it('no rule asks for a page inside an element', async () => {
    const less = createRequire(__filename)('less') as {render(source: string, options: {filename: string}): Promise<{css: string}>};
    const entry = path.join(__dirname, '..', '..', 'src', 'styles', 'common.less');
    expect(pageInsideThePage((await less.render(fs.readFileSync(entry, 'utf8'), {filename: entry})).css), 'write the inner class out: `&__a--on .con-x__b`').to.deep.equal([]);
  }).timeout(60_000);
});
