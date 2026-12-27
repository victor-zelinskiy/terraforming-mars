import {expect} from 'chai';
import * as fs from 'fs';
import {createRequire} from 'module';
import * as path from 'path';

/**
 * A SETTLEMENT'S PLACE IS AS WIDE AS ITS CARD. The payout's row is solved for cards (`wsStageLayout`: so many slots, one zoom), and everything a place
 * carries besides — its caption above, its condition under — is text in rem beside a card in px × zoom. Whichever of them is wider widens the place, the
 * line comes out longer than the one that was solved, and `flex-wrap` finds the break nobody planned: the condition did it on the owner's 4K
 * (2026-10-21), the caption did it again two months later, by a longer word («БОНУС ВЛАДЕЛЬЦА 3/3» over a card of 202 px). So each is capped at the card.
 */
describe('the payout\'s place (`.con-reveal__bonus-zone`)', () => {
  // (The compiler of the build itself — `npm run make:css`; the package states no types of its own.)
  const less = createRequire(__filename)('less') as {render(source: string, options: {filename: string}): Promise<{css: string}>};
  const CAP = /max-width:\s*calc\(320px \* var\(--con-cards-zoom, 1\)\)/;

  for (const part of ['con-reveal__bonus-zone-label', 'con-reveal__sealcond']) {
    it(`.${part} is never wider than the card it stands with`, async () => {
      const entry = path.join(__dirname, '..', '..', 'src', 'styles', 'common.less');
      const {css} = await less.render(fs.readFileSync(entry, 'utf8'), {filename: entry});
      const own = Array.from(css.matchAll(new RegExp(`(?:^|\\n)\\.${part} \\{([^}]*)\\}`, 'g'))).map((m) => m[1]);
      expect(own.length, 'the rule is found').to.be.greaterThan(0);
      expect(own.some((body) => CAP.test(body)), own.join('\n')).to.equal(true);
    }).timeout(60_000);
  }
});
