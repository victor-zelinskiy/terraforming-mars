/**
 * @console-shared LIVE — THE DOT BETWEEN TWO FACTS OF ONE LINE goes with the fact it brings: the line may break BEFORE it, never
 * after — a dot left alone at a line's end is a mark of nothing (`text/hang`, the 4K pictures of 2026-12). A plain ` · ` breaks
 * on either side of itself; join with this one wherever the text may wrap.
 */
export const DOT = ' ·\u00a0';

/** The facts that are there, in one line. */
export function joinDots(parts: ReadonlyArray<string | undefined>): string {
  return parts.filter((part): part is string => part !== undefined && part !== '').join(DOT);
}
