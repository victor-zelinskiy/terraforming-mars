import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A VOTE'S FACT TILE WHOSE VALUE IS WORDS BREAKS THEM INSIDE THE TILE — the static guard of the alliance's tile
 * (TR62 Tharsis Alliance: «Красные → эффект и карты ваши»; the screen census with pictures, 2026-12-08:
 * `text/outside/b` 131 px over the neighbouring tile at 4K, `text/cut/b.con-parl__fact-after` 131 px).
 *
 * The facts of a vote are a row of tiles of one width; a fact is drawn as the Parliament's objects (a cube, a crown,
 * places) — or, where it has no object of its own, said in words. A ROW's value is one unbroken line (`white-space:
 * nowrap` — it has the row's width); the same rule in a TILE is a line wider than its tile.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const sheet = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console_parliament_vote.less'), 'utf8')
  .replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
const template = fs.readFileSync(path.join(ROOT, 'src', 'client', 'components', 'console', 'parliament', 'ConsoleVoteFactRow.vue'), 'utf8').replace(/\r\n/g, '\n');

/** What lets a tile's words run out of the tile — an empty list is a tile that breaks them inside itself. */
function runsOut(text: string): Array<string> {
  const at = text.indexOf('&__fact--tile > .con-parl__fact-val:not(.con-parl__fact-val--objects) {');
  if (at < 0) {
    return ['a tile\'s words wear the row\'s rule alone (one unbroken line)'];
  }
  const rule = text.slice(at, text.indexOf('\n    }', at));
  const found: Array<string> = [];
  if (!/white-space:\s*normal;/.test(rule) || !/flex-wrap:\s*wrap;/.test(rule)) {
    found.push('the words cannot break');
  }
  if (!/max-width:\s*100%;/.test(rule) || !/min-width:\s*0;/.test(rule)) {
    found.push('the line may be wider than its tile');
  }
  if (!/\bb \{[^}]*white-space:\s*normal;/.test(rule)) {
    found.push('the value itself stays one unbroken word group');
  }
  return found;
}

describe('a vote\'s fact tile whose value is words breaks them inside the tile', () => {
  it('the row\'s value is one line — the premise this guard stands on', () => {
    expect(sheet).to.match(/&__fact-val \{[^}]*white-space:\s*nowrap;/);
  });

  it('a tile with no object of its own speaks in words (the alliance) — the premise in the template', () => {
    expect(template).to.match(/<span :class="variant === 'tile' && drawn \? 'con-parl__fact-words' : 'con-parl__fact-val'">/);
  });

  it('in a tile those words break inside the tile, at the caption\'s size', () => {
    expect(runsOut(sheet)).to.deep.equal([]);
  });

  it('CONTROL — the sheet as it stood is told apart', () => {
    const stood = '    &__fact-val { display: inline-flex; white-space: nowrap; }\n    &__fact-val--objects { display: inline-flex; }\n';
    expect(runsOut(stood)).to.deep.equal(['a tile\'s words wear the row\'s rule alone (one unbroken line)']);
  });
});
