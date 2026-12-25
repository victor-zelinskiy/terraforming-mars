import {expect} from 'chai';
import {readdirSync, readFileSync} from 'node:fs';

/**
 * A PANEL THAT NARROWS THE PAYMENT'S COLUMNS NARROWS THEIR FLOORS WITH THEM. The bill's row is one fixed grid; its tracks yield down to a floor
 * (`--con-pay-min-*`), and the floors are authored for the couch's wide sheet. The Parliament's bill stands in a column of 33rem and restated
 * the columns alone: the floors held the grid 17 px wider than its plate, and the dial's «+1» stood cut by the edge (the gallery of the
 * questions, 2026-12-25). A panel that WIDENS them says nothing: a floor under a wider column still stands.
 */
const COLUMNS = ['used', 'stock', 'worth'] as const;

/** The declaration blocks of a sheet, innermost first: the run of declarations between a brace and the next one. */
function blocksOf(text: string): Array<string> {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').split(/[{}]/).filter((block) => block.includes('--con-pay-'));
}
const rem = (block: string, name: string): number | undefined => {
  const value = new RegExp(`--con-pay-${name}: ([\\d.]+)rem`).exec(block)?.[1];
  return value === undefined ? undefined : Number(value);
};

describe('the payment\'s columns and their floors', () => {
  const sheets = readdirSync('src/styles').filter((file) => file.endsWith('.less')).map((file) => ({file, text: readFileSync(`src/styles/${file}`, 'utf8').replace(/\r\n/g, '\n')}));
  const couch = blocksOf(sheets.find(({file}) => file === 'console_payment.less')!.text).find((block) => rem(block, 'w-used') === 5.7)!;

  /** The panels that restate a column under the couch's own, and do not restate its floor. */
  const loose = (file: string, text: string): Array<string> => blocksOf(text).flatMap((block) => {
    const narrower = COLUMNS.filter((column) => (rem(block, `w-${column}`) ?? Infinity) < rem(couch, `w-${column}`)!);
    const missing = narrower.filter((column) => (rem(block, `min-${column}`) ?? Infinity) > rem(block, `w-${column}`)!);
    return missing.length === 0 ? [] : [`${file}: ${missing.join(', ')}`];
  });

  it('every panel of the couch that narrows them restates the floors', () => {
    expect(rem(couch, 'min-used'), 'the couch\'s own floors are read').to.be.greaterThan(0);
    expect(sheets.filter(({file}) => file === 'console_tv.less').flatMap(({file, text}) => loose(file, text))).to.deep.eq([]);
  });

  it('CONTROL — the bill as it stood is named', () => {
    expect(loose('was', '.con-pay { --con-pay-w-used: 4.2rem; --con-pay-w-stock: 5.5rem; --con-pay-w-worth: 3.4rem; }')).to.deep.eq(['was: used, stock, worth']);
  });
});
