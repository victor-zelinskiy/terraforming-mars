/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE SHADOW BOOK (FREEZE ZERO, stage 9) — what a law of the screen WOULD say, before it may say anything.
 *
 * A new judge of the screen is measured first: how often does it speak of a healthy one? Such a word is no line of the console.
 * A line is read by everybody — the journal files it, a report carries it, and the zero bar of the whole games («nothing at all, of
 * any tier») is red by it — so a measurement that printed itself made every pass a finding. It is COUNTED here instead: by its
 * class, with the first occurrence in words.
 *
 * Kept only on a page a pilot measures (`flowCoverageProbe` — `window.__conCoverage().shadows`, summed over the reloads of one walk;
 * `scripts/monkey-report.mjs` prints the sum, and judges nothing by it). On a player's page the book is closed.
 *
 * A shadow whose word has proved true becomes a line with a shape of its own (`src/common/diagnostics/shapes.ts`) and leaves this book —
 * all five of stage 9 have (2026-12-26: the line, the landing, the twin, the cursor, the hidden card; a sixth, the carried object's name,
 * spoke of healthy flows alone and is gone). What stays is how often each LOOKED, and the place where the next judge begins.
 */
export type ShadowRow = {n: number, first: string};

/** Classes kept at most: a word that is another class every time is no class. */
const SHADOW_CLASSES_MAX = 200;
const rows = new Map<string, ShadowRow>();
let watched = false;

/** The pilot's page opens the book — with what the documents before it had counted. */
export function watchShadows(earlier: Readonly<Record<string, ShadowRow>> = {}): void {
  watched = true;
  for (const [cls, row] of Object.entries(earlier)) {
    rows.set(cls, {n: row.n + (rows.get(cls)?.n ?? 0), first: row.first});
  }
}

export function noteShadow(cls: string, first: string): void {
  if (!watched) {
    return;
  }
  const row = rows.get(cls);
  if (row !== undefined) {
    row.n++;
  } else if (rows.size < SHADOW_CLASSES_MAX) {
    rows.set(cls, {n: 1, first: first.slice(0, 400)});
  }
}

/** …and a judge LOOKED, with something in front of it to judge: «it said nothing» is told from «it never saw». */
export function noteLooked(judge: string): void {
  noteShadow(`looked/${judge}`, 'a look at rest');
}

export function shadowBook(): Record<string, ShadowRow> {
  return Object.fromEntries([...rows].map(([cls, row]) => [cls, {...row}]));
}

/** A spec's own page: the book closed and empty. */
export function resetShadowBook(): void {
  rows.clear();
  watched = false;
}
