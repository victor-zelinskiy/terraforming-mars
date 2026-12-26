import type {Page} from '@playwright/test';
import {armWitness} from './witness';
import {displayTruthReader, plantViewWitness, TruthConfig, TruthLie} from './displayTruthReader';

/**
 * ⭐ DISPLAY TRUTH — what an INSTRUMENT shows against what the server said (the owner, 2026-12-11: «you drive hundreds of
 * passes — a number shown that is not the number applied must be seen by THEM, never in our games»).
 *
 * The passes caught what they CHECKED: a freeze, a story told to nobody. No pass compared a figure that merely STANDS on
 * the screen with the game it speaks of. So the visual census carries a second witness: the last whole view any of the
 * page's own requests brought back is the truth, and each instrument — the rail's stocks and productions, the rating
 * and the score, the tag cells, the planet's scales, the deck, the generation, the hand's count — is read against it. A
 * flight holds a figure back for a beat; a difference that STANDS (`standMs`, with no newer view) is a lie, and is
 * named with its screen: `truth/<instrument>`.
 *
 * A CENSUS, like its host (`visualCensus`, `TM_E2E_VISUAL_CENSUS=1`): its classes are filed against the same baseline,
 * and a pass is judged by nothing. THE PAGE HALF is `displayTruthReader.ts`.
 */
export const DISPLAY_TRUTH_DEFAULTS: TruthConfig = {everyMs: 250, standMs: 4000, max: 60};
export {truthScreens} from './displayTruthReader';
const KEY = 'display-truth';

export type DisplayTruth = {
  /** Every lie told, and the witness is STOPPED. */
  lies(): Promise<Array<TruthLie & {at: number}>>,
  /** The lies told so far — the witness stands on. */
  told(): Promise<Array<TruthLie & {at: number}>>,
  /** Views the page's own requests brought back — «armed, saw nothing» is told from «never heard the server». */
  views(): Promise<number>,
  /** The instruments read with both words in hand, and how often — «saw no lie» is told from «never looked». */
  read(): Promise<Record<string, number>>,
};

export async function armDisplayTruth(page: Page, config: Partial<TruthConfig> = {}): Promise<DisplayTruth> {
  const plant = `(${plantViewWitness.toString()})();`;
  await page.addInitScript({content: plant});
  await page.evaluate(plant).catch(() => undefined);
  const witness = await armWitness<TruthLie | null, TruthConfig>(page, KEY, displayTruthReader, {args: {...DISPLAY_TRUTH_DEFAULTS, ...config}, settled: true});
  const held = <K extends '__tmTruthView' | '__tmTruthRead'>(name: K) => page.evaluate((key) => (window as unknown as Record<string, unknown>)[key], name);
  // (WHEN it was said, by the page's clock: a lie of a whole game is looked up in the walk by its moment.)
  const lie = (x: {t: number, v: TruthLie | null}): Array<TruthLie & {at: number}> => (x.v === null ? [] : [{...x.v, at: x.t}]);
  return {
    lies: async () => (await witness.stop()).flatMap(lie),
    told: async () => (await witness.samples()).flatMap(lie),
    views: async () => ((await held('__tmTruthView')) as {n: number} | undefined)?.n ?? 0,
    read: async () => ((await held('__tmTruthRead')) as Record<string, number> | undefined) ?? {},
  };
}
