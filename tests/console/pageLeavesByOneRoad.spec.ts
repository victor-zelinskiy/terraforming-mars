/*
 * A PAGE LEAVES BY ONE ROAD (FREEZE ZERO, 2026-12-27): `navigateWithCurtain` / `reloadWithCurtain` (`console/loadingScreenState.ts`), which waits under
 * the curtain until the next page is served (`console/session/pageServed.ts`). Replaced with no network, the page is the browser's own
 * «this site can't be reached», and a gamepad has no way back from it: seven places replaced it by themselves, and one of them, the last line of
 * the arbiter, did so exactly when the network had gone.
 */
import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

const ROOT = 'src/client';
const THE_ROAD = 'src/client/console/loadingScreenState.ts';
const ELSEWHERE: Readonly<Record<string, string>> = {
  'src/client/components/LoadGameForm.vue': 'the developer\'s own form, answered by the server a moment before',
};
const LEAVES = /\blocation\.(?:reload\(|assign\(|replace\(|href\s*=[^=])/;

function sources(dir: string): Array<string> {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const full = path.posix.join(dir, entry.name);
    return entry.isDirectory() ? sources(full) : /\.(?:ts|vue)$/.test(entry.name) ? [full] : [];
  });
}

describe('a page leaves by one road, and only for somewhere', () => {
  it('nobody else replaces the document', () => {
    const leaving = sources(ROOT).filter((file) => fs.readFileSync(file, 'utf8').split('\n')
      .some((line) => LEAVES.test(line) && !/^\s*(?:\*|\/\/|\/\*)/.test(line)));
    expect(leaving.sort()).to.deep.equal([THE_ROAD, ...Object.keys(ELSEWHERE)].sort());
  });

  it('…and the road asks first', () => {
    const road = fs.readFileSync(THE_ROAD, 'utf8');
    expect(road.indexOf('untilPageServed(url')).to.be.greaterThan(-1);
    expect(road.indexOf('untilPageServed(url')).to.be.lessThan(road.indexOf('window.location.reload()'));
  });
});
