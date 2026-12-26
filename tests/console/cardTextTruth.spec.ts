import {expect} from 'chai';
import * as fs from 'fs';
import {ALL_MODULE_MANIFESTS} from '@/server/cards/AllManifests';
import {CardFactorySpec} from '@/server/cards/CardFactorySpec';
import {ICard} from '@/server/cards/ICard';
import {inPremiumScope} from '@/common/cards/premiumScope';

/**
 * A CARD'S RUSSIAN SAYS WHAT ITS ENGLISH SAYS — the words under a card's name are the player's only reading of its rule, and
 * nothing checked them against it. Read on a picture of «Действия карт» (the census, 4K): the first of Aerial Mappers' two variants
 * described both. The whole corpus, read by this rule for the first time, held nine more: a production loss of 2 written as 1,
 * two corporations starting on 36 and 37 M€ instead of 38 and 40, «2 титана» for two floaters, a payment of 4 M€ left out.
 *
 * Asked of every text the cards of the adapted sets really print (their metadata, never the locale files: a dead key is
 * nobody's reading):
 *  ① THE NUMBERS — every number of the English stands in the Russian, and no other digit does. (A one is a word in one language
 *    and an article in the other: it is not asked.)
 *  ② THE THINGS — a resource named in one language is named in the other.
 *  ③ THE CHOICE — a line that offers no «or» does not offer an «или».
 *  ④ THE JOURNAL KEEPS EVERY SLOT — a line that drops one drops a fact: «поторговал с Ганимедом» never said what was paid.
 *  ⑤ A FLOATER IS «АЭРОСТАТ» (`docs/claude/ru-translation-standard.md` § 3) — on every surface, the bot's and the playground's too.
 *  ⑥ A MICROBE IS «МИКРОБ», AND ONLY ITS TAG IS «МЕТКА БАКТЕРИЙ» (the same § 3): ninety lines called the resource by the tag's word, a
 *    hundred by its own, thirty the tag by the resource's — one card said «добавьте 2 бактерии» and the panel beside it «микробы».
 */

/** The things a line may name: the English, the Russian. */
const THINGS: ReadonlyArray<[string, RegExp, RegExp]> = [
  ['floaters', /floater/i, /аэростат/i],
  ['titanium', /titanium/i, /титан/i],
  ['steel', /\bsteel/i, /(?<![а-яё])стал(ь|и|ью)(?![а-яё])/i],
  ['energy', /\benergy\b|\bpower (tag|card|plant)/i, /(?<!гидро)энерг/i],
  ['heat', /\bheat\b/i, /тепл/i],
  ['microbes', /microbe/i, /бактери|микроб/i],
  ['animals', /\banimal/i, /животн/i],
  ['asteroids', /asteroid/i, /астероид/i],
  ['fighters', /fighter/i, /истребител/i],
  ['science', /\bscience\b|\bscientists\b/i, /наук|научн|учёны/i],
];

/** A text whose two languages differ on purpose, each with its reason. */
const ON_PURPOSE: Readonly<Record<string, string>> = {
  'Effect: When you play a bio tag, including these 2, gain 1 plant or add 1 microbe to ANY card.': 'the Russian says which tags «bio» are — the animals\' one among them',
};

const WORDS: Readonly<Record<string, number>> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twice: 2, double: 2, second: 2,
  два: 2, две: 2, двух: 2, двумя: 2, двум: 2, три: 3, трёх: 3, трех: 3, тремя: 3, четыре: 4, четырёх: 4, пять: 5, пяти: 5, шесть: 6, вдвое: 2, дважды: 2, второй: 2, удвойте: 2, удвоен: 2, удваивается: 2,
};
const digitsOf = (text: string): Set<number> => new Set((text.match(/\d+/g) ?? []).map(Number).filter((n) => n !== 1));
const numbersOf = (text: string): Set<number> => {
  const out = digitsOf(text);
  for (const word of text.toLowerCase().match(/[a-zа-яё]+/g) ?? []) {
    if (Object.hasOwn(WORDS, word)) {
      out.add(WORDS[word]);
    }
  }
  return out;
};

function russian(): Map<string, string> {
  const out = new Map<string, string>();
  for (const file of fs.readdirSync('src/locales/ru')) {
    for (const [key, value] of Object.entries(JSON.parse(fs.readFileSync(`src/locales/ru/${file}`, 'utf8')) as Record<string, unknown>)) {
      if (typeof value === 'string' && value !== '') {
        out.set(key, value);
      }
    }
  }
  return out;
}

/** Every sentence a card's metadata prints. */
function sentencesOf(node: unknown, out: Set<string>, seen: Set<unknown>): void {
  if (typeof node === 'string') {
    if (node.length > 12 && node.includes(' ')) {
      out.add(node);
    }
    return;
  }
  if (node === null || typeof node !== 'object' || seen.has(node)) {
    return;
  }
  seen.add(node);
  for (const value of Object.values(node)) {
    sentencesOf(value, out, seen);
  }
}

function texts(): Array<{card: string, en: string, ru: string}> {
  const ru = russian();
  const out: Array<{card: string, en: string, ru: string}> = [];
  for (const manifest of ALL_MODULE_MANIFESTS) {
    for (const deck of ['projectCards', 'corporationCards', 'preludeCards', 'standardProjects', 'standardActions'] as const) {
      for (const factory of Object.values(manifest[deck]) as Array<CardFactorySpec<ICard>>) {
        const card = new factory.Factory();
        if (!inPremiumScope({module: manifest.module, name: card.name})) {
          continue;
        }
        const said = new Set<string>();
        sentencesOf(card.metadata, said, new Set());
        for (const en of said) {
          const translated = ru.get(en);
          if (translated !== undefined) {
            out.push({card: card.name, en, ru: translated});
          }
        }
      }
    }
  }
  return out;
}

describe('A card\'s Russian says what its English says', () => {
  let corpus: ReturnType<typeof texts> = [];
  before(() => {
    corpus = texts();
  });
  const wrong = (rule: (en: string, ru: string) => string | undefined): Array<string> => {
    const out = new Set<string>();
    for (const {card, en, ru} of corpus) {
      const said = ON_PURPOSE[en] === undefined ? rule(en, ru) : undefined;
      if (said !== undefined) {
        out.add(`${card} · ${said} · «${en}» → «${ru}»`);
      }
    }
    return Array.from(out);
  };

  it('reads a real corpus', () => {
    expect(corpus.length).to.be.greaterThan(900);
  });

  it('① the numbers', () => {
    expect(wrong((en, ru) => {
      const [a, b] = [numbersOf(en), numbersOf(ru)];
      const missing = Array.from(a).filter((n) => !b.has(n));
      const added = Array.from(digitsOf(ru)).filter((n) => !a.has(n));
      return missing.length + added.length === 0 ? undefined : `missing [${missing}], added [${added}]`;
    })).to.deep.equal([]);
  });

  it('② the things', () => {
    expect(wrong((en, ru) => {
      const off = THINGS.filter(([, e, r]) => e.test(en) !== r.test(ru)).map(([name, e]) => (e.test(en) ? `no ${name}` : `${name} added`));
      return off.length === 0 ? undefined : off.join(', ');
    })).to.deep.equal([]);
  });

  it('③ the choice', () => {
    expect(wrong((en, ru) => (!/\bor\b|\/|any amount/i.test(en) && /(?<![а-яё-])(или|либо)(?![а-яё])(?! (выше|ниже|больше|меньше|более|менее|несколько))/i.test(ru) ? 'an «или» of its own' : undefined))).to.deep.equal([]);
  });

  it('⑤ a floater is «аэростат»', () => {
    // (The frontier's own files are not read.)
    const frontier = /^(moon|pathfinders|underworld|community|starwars|ceo|lore|help)/;
    const said = fs.readdirSync('src/locales/ru').filter((file) => !frontier.test(file)).flatMap((file) =>
      Object.entries(JSON.parse(fs.readFileSync(`src/locales/ru/${file}`, 'utf8')) as Record<string, string>)
        .filter(([, ru]) => /фло[ау]?тер/i.test(ru)).map(([en, ru]) => `${file} · «${en}» → «${ru}»`));
    expect(said).to.deep.equal([]);
  });

  it('⑥ a microbe is «микроб», its tag alone is «бактерий»', () => {
    const TAGGED = /\bmicrobes?(?:-|\s*\+\s*|\/|,?\s+)(?:(?:or|and|an?|plant|animal|science)\b[\s,/]*)*(?:tags?|card was played)\b/gi;
    // (One word for the tag and for the resource, wherever a name alone is asked: it stays the tag's.)
    // (…and two lines leave the word «tag» out where they mean it.)
    const BOTH = new Set(['Microbe', 'A plant or animal tag on this track pays MarsBot 2 M€ — a microbe pays nothing', 'Draw 2 microbe cards and gain 3 plants.']);
    // The engine's small word for the TAG and the bot's tracks made of it («starting ${1} tag», «its ${1} track»): never the cube.
    const TAG_WORDS = ['microbe', 'microbe/animal/plant', 'plant/animal/microbe', 'microbe/science'];
    const spoken = new Map(russian());
    expect(TAG_WORDS.filter((word) => !/бактерия/.test(spoken.get(word) ?? ''))).to.deep.eq([]);
    const wrong: Array<string> = [];
    for (const [en, ru] of russian()) {
      if (TAG_WORDS.includes(en) || BOTH.has(en) || /bacteri|bactoviral/i.test(en)) {
        continue;
      }
      // («Bio tag» is three tags in one word, and the Russian names them.)
      const tag = en.search(TAGGED) !== -1 || /\bbio tag/i.test(en);
      const resource = /\bmicrobes?\b/i.test(en.replace(TAGGED, ''));
      // (…and the number agrees: «1 микроб», «2 микроба» — «1 микроба» and «2 микробов» stood on five cards of Venus.)
      if ((resource && !/микроб/i.test(ru)) || (resource && !tag && /бактери/i.test(ru)) ||
        (tag && !/бактери|био-метк|биологическ/i.test(ru)) || (tag && !resource && /микроб/i.test(ru)) || /(?<!\d)1 микроба|(?<!(?:до|из) )(?<!\d)[2-4] микробов/i.test(ru)) {
        wrong.push(`${en} => ${ru}`);
      }
    }
    expect(wrong).to.deep.eq([]);
  });

  it('④ the journal keeps every slot of its line', () => {
    const lines = JSON.parse(fs.readFileSync('src/locales/ru/log_messages.json', 'utf8')) as Record<string, string>;
    const slots = (text: string) => Array.from(new Set(text.match(/\$\{\d+\}/g) ?? [])).sort().join(' ');
    expect(Object.entries(lines).filter(([en, ru]) => ru !== '' && slots(en) !== slots(ru)).map(([en, ru]) => `«${en}» → «${ru}»`)).to.deep.equal([]);
  });
}).timeout(60_000);
