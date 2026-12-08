import {expect} from 'chai';
import * as fs from 'fs';
import {ClientCard} from '../../src/common/cards/ClientCard';
import {PREMIUM_FACE_SCOPE_MODULES, inPremiumScope} from '../../src/common/cards/premiumScope';

/*
 * EVERY WORD A FACE PRINTS IS IN THE PLAYER'S LANGUAGE.
 *
 * The render DSL prints words among its icons — `b.text('max 5')`, a plate's label — and the face translates each by
 * its English text (`translateText`): a word with no key in the locale is printed in English on a Russian table, and
 * nothing says so (the bill «Перенаправленные исследования» read «REPLACE [temperature] / [oxygen] / … : [data]» and
 * «Небоскрёбы» read «STACK:» — found on a picture of the screen census, 2026-12-08, months after both shipped).
 *
 * THE LAW: every text the DSL prints on a face in scope — the premium face's cards and the Parliament's parties and
 * resolutions — has a Russian translation, unless it is no word at all: what `translateText` itself leaves alone (no
 * letters; a multiplier glyph), or a FORMULA of digits, operators and the variable X («10-X»).
 *
 * It reads the GENERATED faces (`src/genfiles/cards.json`, `src/genfiles/parliament.json` — what the client draws),
 * not the sources: a word a helper of the DSL prints is read with the ones typed in a card's file.
 */

type Printed = {text: string, on: string};

/** `translateText`'s own normalisation and its «not a word» test (`src/client/directives/i18n.ts`). */
const normalize = (text: string): string => text.replace(/[\n\r]/g, '').replace(/[ ]+/g, ' ').trim();
const NOT_A_WORD = /^(\W|\d)*$/;
const MULTIPLIER = /^(?:[-+]?x\d*|\d+x)$/i;
/** A formula: digits, operators and the variable X — the same in every language. */
const FORMULA = /^[\dXx\s+\-−–×*/:=().,%<>≤≥]+$/;

function ruTable(): Record<string, string> {
  const table: Record<string, string> = {};
  for (const file of fs.readdirSync('src/locales/ru')) {
    if (file.endsWith('.json')) {
      Object.assign(table, JSON.parse(fs.readFileSync(`src/locales/ru/${file}`, 'utf8')));
    }
  }
  return table;
}

/** Is `raw` printed in Russian — by the very steps `translateText` takes (the key, the key in brackets, a variant's base)? */
function translated(raw: string, table: Record<string, string>): boolean {
  const text = normalize(raw);
  if (NOT_A_WORD.test(text) || MULTIPLIER.test(text) || FORMULA.test(text)) {
    return true;
  }
  const has = (key: string): boolean => typeof table[key] === 'string' && table[key] !== '';
  if (has(text)) {
    return true;
  }
  if (text.startsWith('(') && text.endsWith(')') && has(text.slice(1, -1))) {
    return true;
  }
  const variant = /^(.+):[a-z0-9]+$/.exec(text);
  return variant !== null && has(variant[1]);
}

/** Every text and plate label of a render tree — wherever the tree holds them. */
function printedOn(node: unknown, on: string, out: Array<Printed>): void {
  if (Array.isArray(node)) {
    for (const one of node) {
      printedOn(one, on, out);
    }
    return;
  }
  if (node === null || typeof node !== 'object') {
    return;
  }
  const item = node as {is?: unknown, type?: unknown, text?: unknown};
  if (item.is === 'item' && (item.type === 'text' || item.type === 'plate') && typeof item.text === 'string') {
    out.push({text: item.text, on});
  }
  for (const value of Object.values(node)) {
    printedOn(value, on, out);
  }
}

function untranslated(printed: ReadonlyArray<Printed>, table: Record<string, string>): Array<string> {
  const missing = new Map<string, Array<string>>();
  for (const {text, on} of printed) {
    if (!translated(text, table)) {
      const key = normalize(text);
      missing.set(key, [...(missing.get(key) ?? []), on]);
    }
  }
  return Array.from(missing.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([key, owners]) => `«${key}» — ${owners.join(', ')}`);
}

const isWord = (text: string): boolean => !NOT_A_WORD.test(normalize(text)) && !MULTIPLIER.test(normalize(text)) && !FORMULA.test(normalize(text));

describe('every word a face prints is in the player\'s language (RU)', () => {
  const table = ruTable();

  it('the cards of the premium face: every word of the render DSL has its Russian', () => {
    const cards = (JSON.parse(fs.readFileSync('src/genfiles/cards.json', 'utf8')) as Array<ClientCard>)
      .filter((card) => inPremiumScope(card, PREMIUM_FACE_SCOPE_MODULES));
    const printed: Array<Printed> = [];
    for (const card of cards) {
      printedOn(card.metadata.renderData, card.name, printed);
    }
    expect(printed.filter((p) => isWord(p.text)).length, 'reads real faces (anti-vacuous)').to.be.greaterThan(100);
    expect(untranslated(printed, table), 'a word printed in English on a Russian table — add its key to `src/locales/ru`').to.deep.equal([]);
  });

  it('the Parliament\'s parties and resolutions: every word of the render DSL has its Russian', () => {
    const parliament = JSON.parse(fs.readFileSync('src/genfiles/parliament.json', 'utf8')) as {
      parties: Array<{party: string}>, resolutions: Array<{id: string}>,
    };
    const printed: Array<Printed> = [];
    for (const party of parliament.parties) {
      printedOn(party, party.party, printed);
    }
    for (const resolution of parliament.resolutions) {
      printedOn(resolution, resolution.id, printed);
    }
    expect(parliament.resolutions.length, 'reads the real catalogue (anti-vacuous)').to.be.greaterThan(40);
    expect(printed.filter((p) => isWord(p.text)).length, 'reads real bills (anti-vacuous)').to.be.greaterThan(10);
    expect(untranslated(printed, table), 'a word printed in English on a Russian table — add its key to `src/locales/ru`').to.deep.equal([]);
  });

  it('CONTROL — the judge names a word with no key, and passes a formula, a number, a glyph and a word in brackets', () => {
    const planted: Array<Printed> = [];
    printedOn({is: 'root', rows: [[
      {is: 'item', type: 'text', text: 'REPLACE'},
      {is: 'effect', rows: [[{is: 'item', type: 'plate', text: 'A PLATE NOBODY TRANSLATED'}], [{is: 'item', type: 'text', text: 'KNOWN'}]]},
      {is: 'item', type: 'text', text: '10-X'}, {is: 'item', type: 'text', text: 'X+4'}, {is: 'item', type: 'text', text: '2+'},
      {is: 'item', type: 'text', text: 'x2'}, {is: 'item', type: 'text', text: '(KNOWN)'}, {is: 'item', type: 'text', text: 'KNOWN:promo'},
      {is: 'item', type: 'text', text: 'EMPTY'}, {is: 'item', type: 'megacredits', text: 'NOT A TEXT ITEM'},
    ]]}, 'a planted face', planted);
    expect(untranslated(planted, {'KNOWN': 'ИЗВЕСТНО', 'EMPTY': ''})).to.deep.equal([
      '«A PLATE NOBODY TRANSLATED» — a planted face',
      '«EMPTY» — a planted face',
      '«REPLACE» — a planted face',
    ]);
  });

  it('CONTROL — the «not a word» test is `translateText`\'s own (the client\'s source still writes these two expressions)', () => {
    const source = fs.readFileSync('src/client/directives/i18n.ts', 'utf8');
    expect(source, 'isNonTranslatableText: no letters').to.contain(String(NOT_A_WORD));
    expect(source, 'isNonTranslatableText: a multiplier glyph').to.contain(String(MULTIPLIER));
    expect(source, 'normalizeText').to.contain('text.replace(/[\\n\\r]/g, \'\').replace(/[ ]+/g, \' \').trim()');
  });
});
