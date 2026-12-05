import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {CARD_SCOPE_FILE, premiumCardScope} from '../../src/server/cards/premiumCardScope';
import {SCOPE_CARDS} from '../testing/autopilotDeal';

/**
 * THE COMMITTED DENOMINATOR OF THE CARDS AXIS is the manifests' own (FREEZE ZERO, stage M ⑥): the CI ledger reads the
 * JSON with no `npm ci`, so a card added to the scope, or a module taken in, must be written there in the same diff.
 */
describe('autopilotCardScope', () => {
  it('the committed scope (`autopilotCardScope.json`) is exactly the manifests\' premium scope — rewrite it with `npx tsx scripts/autopilot-cards.mts --write`', () => {
    const committed = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../..', CARD_SCOPE_FILE), 'utf8')) as {cards: Array<{name: string, module: string, family: string}>};
    const now = premiumCardScope();
    const key = (row: {name: string, module: string, family: string}) => `${row.family} · ${row.module} · ${row.name}`;
    const was = new Set(committed.cards.map(key));
    const is = new Set(now.map(key));
    expect([...is].filter((k) => !was.has(k)), 'in the scope, missing from the file').to.deep.eq([]);
    expect([...was].filter((k) => !is.has(k)), 'in the file, gone from the scope').to.deep.eq([]);
    expect(committed.cards.map((row) => row.name), 'in the function\'s order').to.deep.eq(now.map((row) => row.name));
    expect(now.length, 'the scope is a real set').to.be.greaterThan(300);
  });

  it('the deal\'s rotation (`autopilotDeal.SCOPE_CARDS`) deals exactly the cards the ledger counts — two readings of one scope', () => {
    const dealt = [...SCOPE_CARDS.projects, ...SCOPE_CARDS.corporations, ...SCOPE_CARDS.preludes].map((card) => String(card.name)).sort();
    expect(dealt).to.deep.eq(premiumCardScope().map((row) => row.name).sort());
  });
});
