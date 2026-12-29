/*
 * THE PRODUCT BOOTS IN ITS LANGUAGE — OR SAYS, AS A DEFECT, THAT IT DID NOT (FREEZE ZERO, stage M ⑩ — audit A30).
 *
 * The locale table is one fetch at boot. A failure used to be a plain `console.warn` — a line of no family, counted by
 * no gate — and a page that went on in English; a 404 whose body happened to parse was not even a line. Eighteen whole
 * games of a count on the box were played that way (a worktree with no generated `assets/locales`): the pilot, whose
 * rules read Russian words, played past every screen, and the count was void without one red. In a player's hands the
 * same silence is a whole evening in the wrong language over one lost request.
 *
 * So: the fetch is asked up to three times (the page is not interactive yet — a short wait costs nothing a player
 * sees), an answer counts only if it IS a table of words, and a boot that still has no table names itself through the
 * one door for «this cannot happen, and it did» — `[invariant] boot:locale-missing`, a defect in every build, one
 * class. The page goes on in English exactly as before: the keys are the English text.
 */
import {invariantBroken} from '@/client/diagnostics/invariant';
import {consoleAppScope} from '@/client/console/session/consoleSession';
import {answerInTime} from '@/client/console/session/answerInTime';

/** What a boot fetch answers — the slice of `Response` the loader reads (a spec hands in a double). */
export type BootFetchAnswer = {ok: boolean, status: number, json: () => Promise<unknown>};

const TRIES = 3;
/** …each within its bound: the page opens on this answer, and a server that took the ask and went held it on a dark screen for good. */
const TRY_BOUND_MS = 10_000;
const PAUSE_MS = 300;

function isWordTable(body: unknown): body is Record<string, string> {
  return typeof body === 'object' && body !== null && !Array.isArray(body);
}

export async function loadBootTranslations(
  lang: string,
  ask: (url: string, signal: AbortSignal | undefined) => Promise<BootFetchAnswer> = (url, signal) => fetch(url, {signal}),
  // (The pause between two tries is the PAGE's own wait — the kernel's app scope, never a raw timer: the kernel's
  // ledger holds every file at zero, `tests/console/kernelCoverage.spec.ts`.)
  wait: (ms: number) => Promise<void> = async (ms) => {
    await consoleAppScope().sleep(ms);
  },
): Promise<Record<string, string> | undefined> {
  let why = '';
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    try {
      const body = await answerInTime('the words of the page', async (signal) => {
        const res = await ask(`assets/locales/${lang}.json`, signal);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return await res.json();
      }, TRY_BOUND_MS);
      if (!isWordTable(body)) {
        throw new Error('the body is not a table of words');
      }
      return body;
    } catch (err) {
      why = err instanceof Error ? err.message : String(err);
      if (attempt < TRIES) {
        await wait(PAUSE_MS * attempt);
      }
    }
  }
  invariantBroken('boot:locale-missing', `the «${lang}» translations did not load in ${TRIES} tries (${why}) — the page speaks English`);
  return undefined;
}
