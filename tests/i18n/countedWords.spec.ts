import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A WORD THAT COUNTS AGREES WITH ITS NUMBER.
 *
 * Russian counts in three forms — «1 шаг · 2 шага · 5 шагов» — and the pipeline has written them since the plural groups exist
 * (`i18n/pluralForms.ts`: «${0} {шаг|шага|шагов}»). What was written before them stayed: a form frozen at one number («Получите 1
 * растений», «4 поколений» on the overview of the game) or a bracketed ending that leaves the choice to the reader («на 2
 * шаг(а)»). The pass of 2026-12-13 found one by eye; the dictionaries held a hundred and forty.
 *
 * The guard reads every Russian value: a slot `${n}` followed by a counted noun in one fixed form, and a bracketed ending after a
 * slot. What is right as it stands is right by its GRAMMAR and is said here: an ordinal («3 место», «клетка 5 трека»), a
 * distributive «каждые 2 карты», the name of a thing with a number in it.
 */
const LOCALE = path.resolve(__dirname, '..', '..', 'src', 'locales', 'ru');

/** The nouns the game counts, by stem — each in the forms that could be frozen beside a number. */
const COUNTED = [
  'шаг(?:а|ов)?', 'раза?', 'карт[уы]?', 'растени[еяй]', 'животн(?:ое|ых)', 'тайл(?:а|ов)?', 'ресурс(?:а|ов)?', 'делегат(?:а|ов)?', 'океан(?:а|ов)?',
  'аэростат(?:а|ов)?', 'город(?:а|ов)?', 'поколени[еяй]', 'проект(?:а|ов)?', 'пролог(?:а|ов)?', 'флот(?:а|ов)?', 'метк[аи]', 'меток', 'колони[яий]',
  'достижени[еяй]', 'игрок(?:а|ов)?', 'мест[оа]?', 'очк[оа]', 'очков', 'стандартных', 'свободных', 'сыгранных',
].join('|');
const FROZEN = new RegExp(`\\$\\{\\d+\\} (?:${COUNTED})(?![а-яё{])`, 'i');
const BRACKETED = /\$\{\d+\} (?:[а-яё]+\. )?[а-яё]+\((?:а|и|ы|ов|ев|ей|й|я|е)\)/i;
/** Right by its grammar: no counting in it. */
const NOT_COUNTED: ReadonlyArray<RegExp> = [
  /\$\{\d+\} место · /, // an ordinal: «3 место · спонсор: …»
  /каждые \$\{\d+\} /, // a distributive: «за каждые 2 карты»
  /требование \$\{\d+\} карты/, // «требование <requirement> карты <card>» — the slot is no number
];

/** What a value says wrongly — `undefined` for a value that counts right. */
function frozen(value: string): string | undefined {
  const bare = NOT_COUNTED.reduce((text, rule) => text.replace(new RegExp(rule.source, 'g'), ''), value);
  return BRACKETED.exec(bare)?.[0] ?? FROZEN.exec(bare)?.[0];
}

describe('a word that counts agrees with its number (Russian)', () => {
  it('no translation freezes a counted word at one form, none leaves the ending in brackets', () => {
    const wrong: Array<string> = [];
    for (const file of fs.readdirSync(LOCALE).filter((f) => f.endsWith('.json'))) {
      const dictionary = JSON.parse(fs.readFileSync(path.join(LOCALE, file), 'utf8')) as Record<string, unknown>;
      for (const [key, value] of Object.entries(dictionary)) {
        const found = typeof value === 'string' ? frozen(value) : undefined;
        if (found !== undefined) {
          wrong.push(`${file}: «${key}» — «${found}»: write the forms, «\${0} {шаг|шага|шагов}»`);
        }
      }
    }
    expect(wrong).to.deep.equal([]);
  });

  it('a line of the log is parsed through the resolver everywhere: the bare parser would print the forms', () => {
    // (`Log.parse` splits a translated line into text and tokens; the number and its word land in different pieces, and only
    //  `parseLocalizedLog` carries the one to the other.)
    const CLIENT = path.resolve(__dirname, '..', '..', 'src', 'client');
    const files = (dir: string): Array<string> => fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) =>
      e.isDirectory() ? files(path.join(dir, e.name)) : /\.(?:ts|vue)$/.test(e.name) ? [path.join(dir, e.name)] : []);
    const bare = files(CLIENT).filter((f) => !f.endsWith('logLocalization.ts') &&
      /\bLog\.parse\(/.test(fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')));
    expect(bare.map((f) => path.relative(CLIENT, f))).to.deep.equal([]);
  });

  it('CONTROL — a frozen form and a bracketed ending are named; the forms, an ordinal and a distributive are not', () => {
    expect(frozen('простаивала ${1} поколений')).to.eq('${1} поколений');
    expect(frozen('повысил трек на ${2} шаг(а)')).to.eq('${2} шаг(а)');
    expect(frozen('заменил ${1} нейтральн. делегата(ов)')).to.eq('${1} нейтральн. делегата(ов)');
    expect(frozen('повысил трек на ${2} {шаг|шага|шагов}')).to.eq(undefined);
    expect(frozen('${0} место · спонсор: ${1}')).to.eq(undefined);
    expect(frozen('${0} ПО за каждые ${1} карты')).to.eq(undefined);
  });
});
