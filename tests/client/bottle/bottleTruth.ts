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
  '__tmTruthRead', '__tmTruthSheet', '__tmTruthSpent', '__tmTruthStaged', '__tmTruthCell', '__tmTruthOwed'];

export type BottleTruth = {
  views: number,
  /** The instruments read with both words in hand, and how often — «saw no lie» is told from «never looked». */
  read: Record<string, number>,
  /** …and each lie with the page's time it was said at. */
  lies: Array<TruthLie & {atMs: number}>,
};

/**
 * What the reader asks of an element is `checkVisibility`, which jsdom has not. Without it the reader goes by what is written on the elements
 * themselves; and the bottle has no style sheet, so two of its rules are said here: a reactor's WARM face stands in the page unpainted, with
 * the count of the moment it was made (game 305005: «Vermin 6» beside an applied 7), and the desk's popover over the cell under the cursor
 * is never painted on the console — its «+2» of the cell was held against every answer (305002: «+2 plants» promised by a purchase). For the
 * reader's own turns alone: the product asks it too, and here goes on without an answer.
 */
const UNPAINTED = '.con-reaction__face--warm, .board-cell-popover';
function shownWithoutASheet(this: Element): boolean {
  for (let el: Element | null = this; el !== null; el = el.parentElement) {
    if ((el as HTMLElement).style?.display === 'none' || el.hasAttribute('hidden')) {
      return false;
    }
  }
  return this.closest(UNPAINTED) === null;
}
function withVisibility<T>(turn: () => T): T {
  const proto = Element.prototype as unknown as {checkVisibility?: (this: Element) => boolean};
  const own = Object.getOwnPropertyDescriptor(proto, 'checkVisibility');
  proto.checkVisibility = shownWithoutASheet;
  try {
    return turn();
  } finally {
    if (own === undefined) {
      delete proto.checkVisibility;
    } else {
      Object.defineProperty(proto, 'checkVisibility', own);
    }
  }
}

/** Arm the reader over the page's own fetch — BEFORE the page's modules ask for their first view. */
export function takeTruth(): {book: () => BottleTruth, giveBack: () => void} {
  const page = window as unknown as Record<string, unknown> & {fetch: typeof fetch};
  const forget = (): void => OWN.forEach((name) => delete page[name]);
  forget();
  const own = globalThis.fetch;
  page.fetch = own;
  plantViewWitness();
  // (The chips of the screen a press leaves from are read as it is sent, before the first await.)
  const planted = page.fetch;
  page.fetch = ((...args: Parameters<typeof fetch>) => withVisibility(() => planted(...args))) as typeof fetch;
  globalThis.fetch = page.fetch;
  const lies: BottleTruth['lies'] = [];
  const from = performance.now();
  const look = setInterval(() => {
    const lie = withVisibility(() => displayTruthReader(LOOK));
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
