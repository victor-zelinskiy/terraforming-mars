import {expect} from 'chai';
import {readFileSync} from 'fs';

/*
 * A PARAMETER SPEAKS NO LANGUAGE. A rule's text is a key and is translated; what is put INTO it is printed as it is: the bot's Aridor read
 * «клетки #3 and #6 трека растений» in the middle of a Russian rule (the wide walk, 2026-12-25). Numbers, names of cards and marks only.
 */
describe('the bot corporations\' printed rules', () => {
  it('no literal parameter carries an English word', () => {
    const source = readFileSync('src/common/automa/MarsBotCorpData.ts', 'utf8');
    const literals = Array.from(source.matchAll(/params: \[([^\]]*)\]/g)).flatMap(([, list]) => Array.from(list.matchAll(/'([^']*)'/g)).map(([, text]) => text));
    expect(literals.length, 'the rules have parameters').to.be.greaterThan(10);
    expect(literals.filter((text) => /\b(?:and|or|to|of|the|per|each)\b/i.test(text))).to.deep.equal([]);
  });
});
