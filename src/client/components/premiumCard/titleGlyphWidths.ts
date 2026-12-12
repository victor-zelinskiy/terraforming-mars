/**
 * @console-shared LIVE — THE ADVANCE WIDTHS OF THE CARD NAME'S TYPE (Prototype and its Cyrillic file), in thousandths of an em.
 *
 * The nameplate shrinks a name until its widest line fits the plate, and that line was measured by COUNTING its characters:
 * «Щ» is twice «Г». 88 of the 1117 Russian names are wider than their count says — «ГОРНОПРОМЫШЛЕННЫЙ» lost the edge of its
 * last letter on a plate with a discount. Read off the font files' own tables; `tests/console/titleGlyphWidths.spec.ts`
 * reads them again and fails when a font is replaced.
 */
const WIDTHS: ReadonlyArray<readonly [number, string]> = [
  // Prototype.ttf
  [191, '\''],
  [206, 'il'],
  [209, '.'],
  [211, ','],
  [215, ':'],
  [229, 'I!'],
  [237, 'j'],
  [250, '1'],
  [282, ' '],
  [329, 'r'],
  [339, 't'],
  [349, '-'],
  [375, 'f'],
  [469, 'J'],
  [502, 'c'],
  [512, 'L'],
  [517, 'p'],
  [518, 'q'],
  [520, 'su'],
  [529, 'z'],
  [530, 'a/'],
  [531, 'h'],
  [533, 'k7'],
  [543, '?'],
  [549, 'T—'],
  [550, 'n'],
  [553, 'x'],
  [554, 'F'],
  [558, 'bd'],
  [561, 'v'],
  [562, 'e'],
  [564, 'g'],
  [567, 'C2'],
  [569, 'y'],
  [571, 'o'],
  [577, 'E'],
  [580, 'X'],
  [584, 'K'],
  [586, 'P'],
  [600, '6'],
  [604, '3'],
  [607, 'Z'],
  [609, 'S'],
  [614, '9'],
  [617, '8'],
  [620, 'U4–&'],
  [621, '0'],
  [627, '5'],
  [630, 'H'],
  [633, 'B'],
  [636, 'R'],
  [647, 'D'],
  [650, 'G'],
  [655, 'N'],
  [671, 'Y'],
  [708, 'O'],
  [711, 'AV'],
  [760, 'Q'],
  [773, 'w'],
  [816, 'm'],
  [832, 'M'],
  [877, 'W'],
  // Prototype-ru.ttf
  [400, 'г'],
  [467, 'з'],
  [502, 'сэ'],
  [507, 'в'],
  [517, 'рья'],
  [530, 'а'],
  [531, 'ч'],
  [533, 'к'],
  [549, 'Тт'],
  [550, 'нп'],
  [553, 'х'],
  [554, 'Г'],
  [559, 'Ё'],
  [560, 'ий'],
  [562, 'е'],
  [564, 'б'],
  [566, 'л'],
  [567, 'СЭ'],
  [569, 'у'],
  [571, 'о'],
  [577, 'Е'],
  [578, 'ё'],
  [580, 'Х'],
  [584, 'К'],
  [586, 'РЬ'],
  [601, 'цъ'],
  [604, 'З'],
  [630, 'НП'],
  [633, 'БВ'],
  [636, 'Я'],
  [643, 'д'],
  [646, 'Ч'],
  [655, 'ИЙ'],
  [671, 'У'],
  [675, 'Ц'],
  [708, 'ЛО'],
  [711, 'А'],
  [716, 'ы'],
  [729, 'м'],
  [738, 'ш'],
  [741, 'Ъ'],
  [800, 'щ'],
  [801, 'Дю'],
  [816, 'ж'],
  [832, 'М'],
  [839, 'Ф'],
  [847, 'Ы'],
  [872, 'Ш'],
  [899, 'ф'],
  [914, 'Щ'],
  [954, 'Ж'],
  [1000, 'Ю'],
];

const BY_CHAR: ReadonlyMap<string, number> = new Map(WIDTHS.flatMap(([width, chars]) => [...chars].map((c) => [c, width] as const)));
/** A letter the table does not hold (another script) — the average the tiers' own estimate stands on. */
const UNKNOWN = 680;

/** The width of a run, in em, with `tracking` em after every letter. */
export function runWidthEm(run: string, tracking: number, caps: boolean): number {
  let width = 0;
  for (const c of caps ? run.toUpperCase() : run) {
    width += (BY_CHAR.get(c) ?? UNKNOWN) / 1000 + tracking;
  }
  return width;
}

/** The table, for the spec that holds it to the font files. */
export const TITLE_GLYPH_WIDTHS = WIDTHS;
