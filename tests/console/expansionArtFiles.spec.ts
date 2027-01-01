import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {EXPANSIONS} from '../../src/common/cards/GameModule';
import {expansionArtUrl} from '../../src/client/components/expansionArt';

/** An emblem is named by a string nobody checks: a missing file is an empty square in the creator, in the launch and on every card of the expansion. */
describe('the emblems of the expansions (the files)', () => {
  it('each one named is in the repository', () => {
    const missing = EXPANSIONS.map((expansion) => expansionArtUrl(expansion) ?? `${expansion}: no emblem`)
      .filter((url) => !fs.existsSync(path.resolve(__dirname, '..', '..', url)));
    expect(missing).to.deep.equal([]);
  });
});
