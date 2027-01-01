/**
 * SOFT HYPHENS FOR A LONG WORD — so a name that is ONE word can take the second line its box already reserves.
 *
 * A name wraps at its spaces; a name of one long word («ИНДУСТРИАЛИСТЫ» — fourteen letters in a column of eight) has
 * none, so it ran out of its box and was cut by the tile's edge (the screen census, 2026-12-08). The browser's own
 * hyphenation (`hyphens: auto`) needs a dictionary the shell does not carry, and a break without a hyphen
 * (`overflow-wrap`) reads as two words. A SOFT HYPHEN (U+00AD) is the typographer's own answer: it prints nothing
 * while the word fits, and a hyphen at the break when it does not.
 *
 * The places are found by the school rule of syllables, for Cyrillic and Latin alike — a break never leaves fewer
 * than `SIDE` letters on either side:
 *   · between two vowels («индустри|алисты»);
 *   · before a single consonant between vowels («индустриа|листы»);
 *   · after the first consonant of a cluster between vowels («индус|триалисты») — and never before «ь», «ъ», «й»,
 *     which belong to the letter before them.
 * It is display text only: never a key, never compared (a soft hyphen is a character — `text === 'Индустриалисты'`
 * no longer holds for the result). Pure.
 */
export const SOFT_HYPHEN = '­';

/** A word shorter than this is left alone: it fits wherever a name is drawn. */
const LONG_WORD = 10;
/** The least letters a break leaves on either side. */
const SIDE = 3;

const VOWELS = new Set('аеёиоуыэюяaeiouy');
const CLINGS = new Set('ьъй');
const LETTER = /\p{L}/u;

function hyphenateWord(word: string, from: number): string {
  const letters = Array.from(word);
  if (letters.length < from) {
    return word;
  }
  const lower = letters.map((ch) => ch.toLowerCase());
  const isVowel = (i: number): boolean => VOWELS.has(lower[i]);
  /** Indexes a soft hyphen stands BEFORE. */
  const breaks: Array<number> = [];
  for (let i = 0; i < letters.length - 1; i++) {
    if (!isVowel(i)) {
      continue;
    }
    // From the vowel at `i` to the next vowel: the consonants between them.
    let next = i + 1;
    while (next < letters.length && !isVowel(next)) {
      next++;
    }
    if (next >= letters.length) {
      break;
    }
    const cluster = next - i - 1;
    let at = cluster <= 1 ? i + 1 : i + 2;
    // A letter that clings to the one before it never opens a syllable.
    while (at < next && CLINGS.has(lower[at])) {
      at++;
    }
    if (at >= SIDE && letters.length - at >= SIDE) {
      breaks.push(at);
    }
  }
  if (breaks.length === 0) {
    return word;
  }
  const stops = new Set(breaks);
  return letters.map((ch, i) => (stops.has(i) ? SOFT_HYPHEN + ch : ch)).join('');
}

/** `text` with a soft hyphen at every syllable break of each of its long words. `from` — the letters a word is long from: a column of eight
 *  letters breaks a word of nine, and a break with no hyphen in it reads as two words («Поедател | и реголита», the dossier's action tile). */
export function softHyphenate(text: string, from = LONG_WORD): string {
  if (text.includes(SOFT_HYPHEN)) {
    return text;
  }
  let out = '';
  let word = '';
  for (const ch of Array.from(text)) {
    if (LETTER.test(ch)) {
      word += ch;
    } else {
      out += hyphenateWord(word, from) + ch;
      word = '';
    }
  }
  return out + hyphenateWord(word, from);
}
