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
  lies(): Promise<Array<TruthLie>>,
  /** Views the page's own requests brought back — «armed, saw nothing» is told from «never heard the server». */
  views(): Promise<number>,
};

export async function armDisplayTruth(page: Page, config: Partial<TruthConfig> = {}): Promise<DisplayTruth> {
  const plant = `(${plantViewWitness.toString()})();`;
  await page.addInitScript({content: plant});
  await page.evaluate(plant).catch(() => undefined);
  const witness = await armWitness<TruthLie | null, TruthConfig>(page, KEY, displayTruthReader, {args: {...DISPLAY_TRUTH_DEFAULTS, ...config}, settled: true});
  return {
    lies: async () => (await witness.stop()).map((x) => x.v).filter((v): v is TruthLie => v !== null),
    views: async () => page.evaluate(() => (window as unknown as {__tmTruthView?: {n: number}}).__tmTruthView?.n ?? 0),
  };
}
