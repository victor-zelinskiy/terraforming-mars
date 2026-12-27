import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/**
 * ONE PLACE MEASURES A TEXT'S INK (`console/textInk.ts`): it asks first whether the page can. A `Range` measured anywhere else throws on a page
 * with no layout — the crumb's swap did, on every header of every replay; the finale's tie tabs did again, three weeks later (#521).
 */
const ROOT = path.resolve(__dirname, '../../src/client');
const OWNER = 'console/textInk.ts';

function measuredIn(files: ReadonlyArray<[string, string]>): Array<string> {
  return files.filter(([file, text]) => file !== OWNER && /\bcreateRange\s*\(|\bnew Range\s*\(/.test(text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))).map(([file]) => file);
}

function sources(dir: string): Array<[string, string]> {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry): Array<[string, string]> => {
    const at = path.join(dir, entry.name);
    return entry.isDirectory() ? sources(at) :
      /\.(ts|vue)$/.test(entry.name) ? [[path.relative(ROOT, at).split(path.sep).join('/'), fs.readFileSync(at, 'utf8')]] : [];
  });
}

describe('textInk — one place measures a text by a Range', () => {
  it('no other file of the client makes a Range', () => {
    const files = sources(ROOT);
    expect(files.some(([file]) => file === OWNER), 'the owner is where the guard says').to.eq(true);
    expect(measuredIn(files)).to.deep.eq([]);
  });

  it('PLANTED: a Range made elsewhere is named, one in a comment is not', () => {
    expect(measuredIn([['a.vue', 'const r = document.createRange();'], ['b.ts', '// document.createRange() is asked by textInk\n'], [OWNER, 'document.createRange()']])).to.deep.eq(['a.vue']);
  });
});
