import {displayTruthReader, plantViewWitness, TruthConfig, TruthLie} from '../../e2e/displayTruthReader';

/*
 * DISPLAY TRUTH IN THE BOTTLE (the owner, 2026-12-11: «a number shown that is not the number applied must be seen by OUR passes») — the
 * very reader of the browser's passes (`tests/e2e/displayTruthReader.ts`: every instrument against the last view the server gave
 * this page) over the whole games and the walks of the bottle: hundreds of tables in minutes, and the same game again for one seed.
 *
 * It needs no layout: what an instrument PRINTS is text. A flight has no place to land here and ticks at once, so a figure that stands
 * apart is a hold nobody lets go — the defect itself, never the length of a flight. Filed, and judged by nothing yet (the shadows' law).
 */
const LOOK: TruthConfig = {everyMs: 250, standMs: 4_000, max: 60};
const OWN = ['__tmTruthView', '__tmTruthState', '__tmTruthPlanted', '__tmTruthPool', '__tmTruthChips', '__tmTruthPartial', '__tmTruthWhere', '__tmTruthBroken',
  '__tmTruthRead', '__tmTruthSheet', '__tmTruthSpent', '__tmTruthStaged', '__tmTruthCell'];

export type BottleTruth = {
  views: number,
  /** The instruments read with both words in hand, and how often — «saw no lie» is told from «never looked». */
  read: Record<string, number>,
  /** …and each lie with the page's time it was said at. */
  lies: Array<TruthLie & {atMs: number}>,
};

/** Arm the reader over the page's own fetch — BEFORE the page's modules ask for their first view. */
export function takeTruth(): {book: () => BottleTruth, giveBack: () => void} {
  const page = window as unknown as Record<string, unknown> & {fetch: typeof fetch};
  const forget = (): void => OWN.forEach((name) => delete page[name]);
  forget();
  const own = globalThis.fetch;
  page.fetch = own;
  plantViewWitness();
  globalThis.fetch = page.fetch;
  const lies: BottleTruth['lies'] = [];
  const from = performance.now();
  const look = setInterval(() => {
    const lie = displayTruthReader(LOOK);
    if (lie !== null) {
      lies.push({...lie, atMs: Math.round(performance.now() - from)});
    }
  }, LOOK.everyMs);
  return {
    book: () => ({views: (page.__tmTruthView as {n: number} | undefined)?.n ?? 0, read: {...(page.__tmTruthRead as Record<string, number> | undefined)}, lies: [...lies]}),
    giveBack: () => {
      clearInterval(look);
      globalThis.fetch = own;
      page.fetch = own;
      forget();
    },
  };
}
