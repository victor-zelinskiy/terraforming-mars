/**
 * @console-shared LIVE — console native stands on this file.
 *
 * THE ONE READ-ONLY PREVIEW FETCH.
 *
 * Every preview surface in the client asks the server the same shaped
 * question — «price THIS subject against live state» — and every one of them
 * had hand-rolled the same three lines (`r.ok ? r.json() : undefined` +
 * `.catch(() => undefined)`). Six copies of an idiom is six places for the
 * server's answer contract to drift, and it drifted the moment the server
 * gained one: a preview whose SUBJECT has expired is now `204 No Content`
 * (`responses.noPreview`), not a 404. `response.ok` is TRUE for 204, so every
 * one of those copies would have called `.json()` on an empty body and reached
 * the same `undefined` by way of a thrown exception — right answer, wrong
 * road, and invisible to anyone reading the code.
 *
 * So there is one road now:
 *   - `204` → `undefined`. The subject is not previewable right now (the
 *     corporation already spent its first action, the colony is an
 *     add-a-tile catalog candidate that is not in the game). ORDINARY.
 *   - a refusal (4xx) → `undefined`. The server's own word about the subject:
 *     asking again would be answered the same way.
 *   - A FAILURE — the network, a 5xx, a body that does not parse, a silence of
 *     `PREVIEW_SILENCE_MS` — is a hiccup, and is ASKED AGAIN (`PREVIEW_AGAIN_MS`).
 *     It was asked once, for good: one lost request, and a card's composer had
 *     no variants to choose, the Hydronetwork no plan to confirm, and a prelude
 *     no price anybody could check (the storm over everything the page asks,
 *     2026-12-26). Failed to the end → `undefined`.
 *   - the caller's own abort → `undefined`, at once. Never throws, never
 *     rejects: a preview is an enrichment, and no consumer may be blocked by one.
 *
 * Every consumer degrades to manifest-only rendering on `undefined`, so the
 * three cases deliberately collapse to one value — what must NOT collapse is
 * the reason, and that is exactly what the server's status now carries.
 */
/* global RequestInit */
import {consoleAppScope} from '@/client/console/session/consoleSession';

/** The pauses before a failed preview is asked again; after the last one it has failed. */
export const PREVIEW_AGAIN_MS: ReadonlyArray<number> = [400, 1_500];
/** A request that neither answers nor fails is a failed one past this. (The server prices a card in a few milliseconds.) */
export const PREVIEW_SILENCE_MS = 6_000;

type Asked<T> = {is: 'answer', preview: T | undefined} | {is: 'failed'};

/** One asking: the server's word, or a failure. */
async function ask<T>(url: string, init: RequestInit | undefined): Promise<Asked<T>> {
  const cut = typeof AbortController === 'function' ? new AbortController() : undefined;
  const given = init?.signal ?? undefined;
  const follow = (): void => cut?.abort();
  given?.addEventListener('abort', follow, {once: true});
  let disarm: (() => void) | undefined;
  // (Raced, not only aborted: a silence is ended by our own clock whether or not the request hears it.)
  const silence = new Promise<Asked<T>>((resolve) => {
    disarm = consoleAppScope().after(PREVIEW_SILENCE_MS, 'a preview\'s answer', () => {
      resolve({is: 'failed'});
      cut?.abort();
    });
  });
  const answer = (async (): Promise<Asked<T>> => {
    try {
      const response = await fetch(url, cut === undefined ? init : {...init, signal: cut.signal});
      // 204 = «no preview for that subject» — an empty body by contract, so
      // `.json()` is never called on it.
      if (response.status === 204 || (!response.ok && response.status < 500)) {
        return {is: 'answer', preview: undefined};
      }
      return response.ok ? {is: 'answer', preview: await response.json() as T} : {is: 'failed'};
    } catch {
      return {is: 'failed'};
    }
  })();
  const asked = await Promise.race([answer, silence]);
  disarm?.();
  given?.removeEventListener('abort', follow);
  return asked;
}

export async function fetchPreview<T>(url: string, init?: RequestInit): Promise<T | undefined> {
  if (typeof fetch !== 'function') {
    return undefined;
  }
  for (const pause of [0, ...PREVIEW_AGAIN_MS]) {
    if (pause > 0 && !await consoleAppScope().sleep(pause)) {
      return undefined; // (the page is leaving)
    }
    if (init?.signal?.aborted === true) {
      return undefined;
    }
    const asked = await ask<T>(url, init);
    if (asked.is === 'answer') {
      return asked.preview;
    }
  }
  return undefined;
}
