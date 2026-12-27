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
 *     2026-12-26). Failed to the end → `undefined`, and the asking is remembered: when a server
 *     answers again, `previewsAskedAgain` moves, and with it the version every preview is kept
 *     under (`gameStateVersion.previewStateVersion`), so a sheet that stood open through a lost
 *     network is asked for once more. It had no preview for as long as nothing else moved: a card
 *     was played with «−22» over the eighteen it cost, and its choice came after the commit (the
 *     pilot whose network is lost for a minute, 2026-12-27).
 *   - the caller's own abort → `undefined`, at once. Never throws, never
 *     rejects: a preview is an enrichment, and no consumer may be blocked by one.
 *
 * Every consumer degrades to manifest-only rendering on `undefined`, so the
 * three cases deliberately collapse to one value — what must NOT collapse is
 * the reason, and that is exactly what the server's status now carries.
 */
/* global RequestInit */
import {ref} from 'vue';
import {consoleAppScope, consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';

/** The pauses before a failed preview is asked again; after the last one it has failed. */
export const PREVIEW_AGAIN_MS: ReadonlyArray<number> = [400, 1_500];
/** A request that neither answers nor fails is a failed one past this. (The server prices a card in a few milliseconds.) */
export const PREVIEW_SILENCE_MS = 6_000;

/** How long after a preview was lost its server is looked for, again and again; the last pause stands for all after it. */
export const PREVIEW_BACK_MS: ReadonlyArray<number> = [3_000, 3_000, 5_000, 10_000, 30_000];

/** Moves when a server that lost a preview answers again. */
export const previewsAskedAgain = ref(0);
/** The one looker that stands, by its number (0 — none). */
let looking = 0;
let lookers = 0;
/** What was asked and found no server, since one last answered. */
const lost = new Set<string>();

/** Is «nothing» for this url a LOSS, not the server's word? A cache that kept it would dress a sheet that never asked (`consoleHandPlayPrewarm`). */
export function previewLost(url: string): boolean {
  return lost.has(url);
}

/** Every preview that was lost is worth asking for again. */
function askAgain(): void {
  looking = 0;
  lost.clear();
  previewsAskedAgain.value++;
}

/** The page's own looks found the server again (`gameTransport.newsHeard`): the lost previews need not wait for their looker's next turn. */
export function previewServerAnswers(): void {
  if (lost.size > 0) {
    askAgain();
  }
}

/** One looker for all the previews that were lost: the first of them is asked, until anybody answers. */
async function lookForTheServer(url: string): Promise<void> {
  if (looking !== 0) {
    return;
  }
  const mine = looking = ++lookers;
  try {
    // (Of the game on screen: with it the looker goes, and the previews it was for.)
    for (let i = 0; await consoleSessionScope().sleep(PREVIEW_BACK_MS[Math.min(i, PREVIEW_BACK_MS.length - 1)]) && looking === mine; i++) {
      if ((await ask(url, undefined)).is === 'answer') {
        if (looking === mine) {
          askAgain();
        }
        return;
      }
    }
  } finally {
    looking = looking === mine ? 0 : looking;
  }
}
/** THE GAME SCREEN LEAVES: nobody looks for its previews any more. */
export function forgetLostPreviews(): void {
  looking = 0;
  lost.clear();
}
sessionState('lost-previews', forgetLostPreviews, 452);

type Asked<T> = {is: 'answer', preview: T | undefined} | {is: 'failed'};

/** One asking: the server's word, or a failure. */
async function ask<T>(url: string, init: RequestInit | undefined): Promise<Asked<T>> {
  const cut = typeof AbortController === 'function' ? new AbortController() : undefined;
  const given = init?.signal ?? undefined;
  let disarm: (() => void) | undefined;
  let giveUp: () => void = () => {};
  // (Raced, not only aborted: a silence and the caller's own abort end the asking whether or not the request hears of it.)
  const over = new Promise<Asked<T>>((resolve) => {
    giveUp = () => {
      resolve({is: 'failed'});
      cut?.abort();
    };
    disarm = consoleAppScope().after(PREVIEW_SILENCE_MS, 'a preview\'s answer', giveUp);
    given?.addEventListener('abort', giveUp, {once: true});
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
  const asked = await Promise.race([answer, over]);
  disarm?.();
  given?.removeEventListener('abort', giveUp);
  return asked;
}

/** The pause before a failed preview is asked again: `false` — nobody waits for it any more (the page leaves, the caller's abort). */
async function pausedFor(ms: number, given: AbortSignal | undefined): Promise<boolean> {
  const slept = consoleAppScope().sleep(ms);
  if (given === undefined) {
    return slept;
  }
  let heard: () => void = () => {};
  const abandoned = new Promise<boolean>((resolve) => {
    heard = () => resolve(false);
    given.addEventListener('abort', heard, {once: true});
  });
  const goOn = await Promise.race([slept, abandoned]);
  given.removeEventListener('abort', heard);
  return goOn;
}

export async function fetchPreview<T>(url: string, init?: RequestInit): Promise<T | undefined> {
  if (typeof fetch !== 'function') {
    return undefined;
  }
  const given = init?.signal ?? undefined;
  for (const pause of [0, ...PREVIEW_AGAIN_MS]) {
    // (An abandoned preview ends AT ONCE, on the wire or between two askings: the action store asks four at a time, and one that sat out
    // its pause kept a place the fresh ones were waiting for.)
    if (given?.aborted === true || (pause > 0 && !await pausedFor(pause, given))) {
      return undefined;
    }
    const asked = await ask<T>(url, init);
    if (asked.is === 'answer') {
      lost.delete(url);
      return asked.preview;
    }
  }
  if (given?.aborted !== true) {
    lost.add(url);
    void lookForTheServer(url);
  }
  return undefined;
}
