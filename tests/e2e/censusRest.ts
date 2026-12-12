import {Page} from '@playwright/test';
import {cinematicBeat, settle} from './consoleStart';

/**
 * A SCREEN THE PASS MUST READ, STOOD ON — only while the screen census is armed (`TM_E2E_VISUAL_CENSUS=1`); in an ordinary run
 * it waits for nothing. The census calls a screen one that rests for a moment, and a spec that walks on the instant its check
 * passed never lets it: the bidding table and the target's dossier were seen moving by every pass and read by none.
 */
export async function restForCensus(page: Page, what: string): Promise<void> {
  if (process.env.TM_E2E_VISUAL_CENSUS !== '1') {
    return;
  }
  await settle(page).catch(() => undefined);
  await cinematicBeat(page, 1800, `the pass stands on ${what} — the census reads a screen at rest`);
}
