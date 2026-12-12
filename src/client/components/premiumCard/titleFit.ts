/*
 * TITLE FIT — size tier for the card name on the premium title band.
 *
 * Measured on the TRANSLATED string (the legacy renderer already learned
 * this lesson — Russian names run long), returning one of FOUR presets so
 * cards never get chaotic per-card font sizes. The tiers map to fixed
 * font sizes + line counts in premium_card.less (`pcard__title--t<n>`):
 *
 *   t1 — short name, large type, single line;
 *   t2 — medium, single line;
 *   t3 — long, 2 lines;
 *   t4 — extreme, 2 lines, smallest readable size.
 *
 * Uppercase styling is applied only for t1/t2 here (long Cyrillic names in
 * uppercase become unreadable at small sizes — the CSS keys off the tier):
 * this length-keyed tier is what the all-caps faces with tiers of their own
 * read (the bill, the charter). THE PROJECT'S NAMEPLATE reads `nameplateFit`
 * below — one voice, decided by the name's LINES.
 *
 * The tier alone can't know how much width is LEFT for the text: the cost
 * badge and the tag cluster eat into it (the safe-areas), so a name that fits
 * on a bare plate can overrun a 2-tag one. A WORD must never be split
 * mid-glyph, so the CSS does the last-mile fit itself: it never wraps inside a
 * word and shrinks the type until the LONGEST WORD fits the container's real
 * inline size (`100cqi` against `--pcard-title-longest`). Hence this second,
 * still purely deterministic measure — a character count, never a DOM measure.
 */

import {runWidthEm} from '@/client/components/premiumCard/titleGlyphWidths';

export type TitleTier = 1 | 2 | 3 | 4;

export function titleTierFor(translatedTitle: string): TitleTier {
  const len = translatedTitle.length;
  if (len <= 14) {
    return 1;
  }
  if (len <= 22) {
    return 2;
  }
  if (len <= 34) {
    return 3;
  }
  return 4;
}

/*
 * THE NAMEPLATE'S FIT — A CARD'S NAME SPEAKS IN ONE VOICE, AND ITS LINES DECIDE IT.
 *
 * The tier by total length put the border of the plate's engraved caps between
 * «Металлургический завод» (22 — caps, two lines of 16 and 5) and «Гражданские
 * истребители» (23 — mixed case, smaller), whose two lines are 11 and 11: in
 * one stack the two read as cards of two different decks (178 of the 1117
 * Russian names spoke in the second voice — 173 of them over lines the caps
 * tier already carried). What caps need is the width of the widest LINE:
 *
 *   t1 — a short name: large caps (as before);
 *   t2 — up to 22 characters: caps (as before);
 *   t3 — longer, and its best break into two lines has no line over
 *        `CAPS_LINE_MAX` (18): CAPS, two lines;
 *   t4 — a name that cannot be broken that way: mixed case, two lines.
 *
 * THE VOICE IS THE NAME'S ALONE — never the plate's (a cost, a discount, the
 * tags): a card must not change its voice when a discount arrives. The SIZE
 * answers those: the CSS shrinks the type until `measure` characters fit the
 * width the plate leaves — the longest word for a one-line name, the widest
 * LINE of the best two-line break for the others (shrinking for the word alone
 * let a three-word name take a third line on a narrow plate, and the clamp cut
 * it).
 *
 * WHERE THE BORDER STANDS IS THE PLATE'S ARITHMETIC, never a taste: the widest
 * caps line must fit ABOVE THE CLAMP'S FLOOR on the narrowest plate a card
 * meets in play — a discount shown beside its cost and two or three tags:
 * 286 px − 84 − 82 = 120 px. Caps at the floor (9 px, 0.71 em a character) are
 * 6.39 px a character: 18 of them. (20 fitted the PRINTED plate — 154 px — and
 * broke the frame a discount arrived: a third line, cut by the clamp.) And why
 * caps may shrink that far at all: at the floor a cap is 6.3 px tall — the
 * lowercase of the mixed tier it replaces (12.8 px, an x-height of half an em)
 * is 6.4.
 */
export const CAPS_LINE_MAX = 18;

/** Where the browser may break a name: breakable whitespace, and AFTER a hyphen, a dash or a slash
 *  («Antischwerkraft-/Technologie») — but never between a hyphen and a DIGIT («гелия-3» is one run: a line measured
 *  across that place would be a character short, and the name a line long). */
const LINE_BREAKS = /[ \t\n\r\f\v]+|(?<=[-–—/])(?!\d)/g;

/** The widest line of the name's BEST break into two lines, by `widthOf` a line; a name with no place to break — itself. */
function bestTwoLines(translatedTitle: string, widthOf: (line: string) => number): number {
  const title = translatedTitle.trim();
  let best = widthOf(title);
  for (const at of title.matchAll(LINE_BREAKS)) {
    const first = title.slice(0, at.index).trimEnd();
    const second = title.slice(at.index + at[0].length).trimStart();
    if (first !== '' && second !== '') {
      best = Math.min(best, Math.max(widthOf(first), widthOf(second)));
    }
  }
  return best;
}

/** …in characters. */
export function twoLineMeasure(translatedTitle: string): number {
  return bestTwoLines(translatedTitle, (line) => line.length);
}

export type NameplateFit = {
  tier: TitleTier,
  /** The run of characters the voice is decided by. */
  measure: number,
  /** The run the type shrinks for (`--pcard-title-longest`), in the tier's average characters: `measure`, or the line's
   *  REAL width when its letters are wider than that average («ГОРНОПРОМЫШЛЕННЫЙ» is 17 letters and 17.2 of them). */
  run: number,
};

/** Each tier's average character and its tracking, in em (`premium_card.less` — `--pcard-title-cw`, `letter-spacing`). */
export const TIER_TYPE: Readonly<Record<TitleTier, {cw: number, tracking: number, caps: boolean}>> = {
  1: {cw: 0.74, tracking: 0.065, caps: true},
  2: {cw: 0.72, tracking: 0.04, caps: true},
  3: {cw: 0.71, tracking: 0.03, caps: true},
  4: {cw: 0.63, tracking: 0.012, caps: false},
};

function tierOf(translatedTitle: string): {tier: TitleTier, measure: number} {
  const word = longestWordLength(translatedTitle);
  if (translatedTitle.length <= 14) {
    return {tier: 1, measure: word};
  }
  const line = Math.max(word, twoLineMeasure(translatedTitle));
  if (translatedTitle.length <= 22) {
    return {tier: 2, measure: line};
  }
  return {tier: line <= CAPS_LINE_MAX ? 3 : 4, measure: line};
}

export function nameplateFit(translatedTitle: string): NameplateFit {
  const {tier, measure} = tierOf(translatedTitle);
  const {cw, tracking, caps} = TIER_TYPE[tier];
  const widthOf = (line: string): number => runWidthEm(line, tracking, caps);
  const word = Math.max(...translatedTitle.split(UNBREAKABLE_SPLIT).map((run) => widthOf(run.trim())));
  const real = tier === 1 ? word : Math.max(word, bestTwoLines(translatedTitle, widthOf));
  return {tier, measure, run: Math.max(measure, Math.ceil(100 * real / cw) / 100)};
}

/*
 * PROSE FIT — size tier for the CEO rule text (`.pcard__prose`). Same
 * philosophy as the title: FOUR presets keyed to fixed sizes in
 * premium_card.less (`pcard__prose--t<n>`), measured on the TRANSLATED
 * string (RU rules run ~15% longer than EN). Calibrated against the
 * longest shipped CEO rule (Caesar — ~185 EN / ~210 RU chars): at t4 the
 * zone holds ~10 lines while the worst rule needs ~5, so the whole corpus
 * fits the fixed 460px face with its mechanics rows above. NO scroll, NO
 * clamp/ellipsis — a cut rule is the forbidden outcome; a longer future
 * rule lands in t4 and wraps, never truncates.
 */
export function proseTierFor(translatedProse: string): TitleTier {
  const len = translatedProse.length;
  if (len <= 90) {
    return 1;
  }
  if (len <= 140) {
    return 2;
  }
  if (len <= 200) {
    return 3;
  }
  return 4;
}

/* A run the renderer can NEVER break apart — the widest one drives the CSS
 * shrink-to-fit. Only BREAKABLE whitespace ends a run, plus hyphens / dashes /
 * slashes (the browser wraps AFTER those). Deliberately NOT `\s`: that also
 * matches U+00A0, which the browser never wraps at — treating an NBSP as a
 * break would under-measure the run and let the name clip. */
const UNBREAKABLE_SPLIT = /[ \t\n\r\f\v]+|(?<=[-–—/])/;

export function longestWordLength(translatedTitle: string): number {
  let longest = 1;
  for (const run of translatedTitle.split(UNBREAKABLE_SPLIT)) {
    longest = Math.max(longest, run.trim().length);
  }
  return longest;
}
