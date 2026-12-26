import {expect} from 'chai';
import * as fs from 'fs';

/*
 * THE READER'S PATIENCE WITH A BEAT OF THE SITTING IS THE PRODUCT'S OWN WORD. `tests/e2e/displayTruthReader.ts` names a figure that stands apart from
 * the view longer than any beat plays; it is read into the page whole and imports nothing, so its bound is a number — this keeps the number
 * where the longest hold of a beat is declared.
 */
describe('display truth: how long a beat of the sitting may hold the rail', () => {
  it('is what the longest beat declares — the rally of the neutral delegates, an item for every party', () => {
    const declared = (name: string): number => {
      const found = new RegExp(`export const ${name} = ([\\d_]+);`).exec(fs.readFileSync('src/client/console/parliament/neutralRallyDirector.ts', 'utf8'));
      expect(found, `${name} is declared`).to.not.eq(null);
      return Number(found![1].replace(/_/g, ''));
    };
    const reader = /const SITTING_BEAT_MS = ([\d_]+);/.exec(fs.readFileSync('tests/e2e/displayTruthReader.ts', 'utf8'));
    const PARTIES = 5;
    expect(Number(reader?.[1].replace(/_/g, ''))).to.eq(declared('RALLY_HOLD_BASE_MS') + PARTIES * declared('RALLY_HOLD_ITEM_MS'));
  });
});
