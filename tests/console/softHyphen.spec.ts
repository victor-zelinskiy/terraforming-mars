import {expect} from 'chai';
import {SOFT_HYPHEN, softHyphenate} from '@/client/console/softHyphen';

/*
 * SOFT HYPHENS FOR A LONG WORD — a name of ONE word takes the second line its box reserves (the Parliament's effects
 * tile: «ИНДУСТРИАЛИСТЫ», fourteen letters in a column of eight, ran out of its box and was cut by the tile's edge —
 * the screen census, 2026-12-08). The places are the school rule of syllables; a break never leaves fewer than three
 * letters on a side; a short word, and a name that already fits by its spaces, is left as it is.
 */
const shown = (text: string): string => softHyphenate(text).split(SOFT_HYPHEN).join('|');

describe('softHyphenate — a long word may break at its syllables, with a hyphen, and only there', () => {
  it('the party the census read: between vowels, before a single consonant, after the first of a cluster', () => {
    expect(shown('Индустриалисты')).to.eq('Индус|три|а|листы');
    expect(shown('ИНДУСТРИАЛИСТЫ'), 'the case is the text\'s own').to.eq('ИНДУС|ТРИ|А|ЛИСТЫ');
  });

  it('never fewer than three letters on either side of a break', () => {
    for (const word of ['Индустриалисты', 'Перенаправленные', 'Электростанция', 'Infrastructure', 'Терраформирование']) {
      const parts = softHyphenate(word).split(SOFT_HYPHEN);
      expect(parts.length, `${word}: it may break`).to.be.above(1);
      expect(Array.from(parts[0]).length, `${word}: the head`).to.be.at.least(3);
      expect(Array.from(parts[parts.length - 1]).length, `${word}: the tail`).to.be.at.least(3);
      expect(parts.join(''), `${word}: nothing but soft hyphens is added`).to.eq(word);
    }
  });

  it('«ь», «ъ», «й» stay with the letter before them — a break never stands before one', () => {
    // «боль|ше…», never «бо|льше…»: the soft sign closes its syllable; the cluster after it breaks after its first letter.
    expect(shown('Большевистский')).to.eq('Боль|ше|вис|тский');
    for (const word of ['Большевистский', 'Строительство', 'Подъёмностью', 'Вольнонаёмный', 'Райисполкомовский']) {
      expect(shown(word), word).to.not.match(/\|[ъьй]/i);
    }
  });

  it('a short word is left alone — and so is every short word of a longer name', () => {
    expect(softHyphenate('Зелёные')).to.eq('Зелёные');
    expect(softHyphenate('Марс вперёд')).to.eq('Марс вперёд');
    expect(softHyphenate('Учёные')).to.eq('Учёные');
    expect(shown('Перенаправленные исследования'), 'each long word by itself; the space is the name\'s own break').to.eq('Пере|нап|рав|лен|ные иссле|до|ва|ния');
  });

  it('a narrow column names its own long word: nine letters break in the dossier\'s tile, and nowhere else', () => {
    expect(shown('Поедатели реголита')).to.eq('Поедатели реголита');
    expect(softHyphenate('Поедатели реголита', 9).split(SOFT_HYPHEN).join('|'), 'the word of eight is whole').to.eq('Пое|да|тели реголита');
  });

  it('digits, signs and what stands between words pass through; a text already hyphenated is not touched twice', () => {
    expect(softHyphenate('+2 M€ / −1')).to.eq('+2 M€ / −1');
    const once = softHyphenate('Индустриалисты');
    expect(softHyphenate(once)).to.eq(once);
    expect(softHyphenate('')).to.eq('');
  });
});
