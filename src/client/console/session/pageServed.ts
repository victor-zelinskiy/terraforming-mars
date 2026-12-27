/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A PAGE LEAVES ONLY FOR SOMEWHERE (FREEZE ZERO, 2026-12-27 — the pilot whose network is lost for a minute). A page may replace itself: a net
 * at its end rebuilds it, a page that slept opens anew, a table was taken back, the player goes home. With no network the browser puts its own
 * «this site can't be reached» in its place, and on a couch with a gamepad nobody comes back from there: the game that would have gone on
 * by itself when the Wi-Fi returned is gone. The lid is the commonest way: the page wakes before the network does.
 *
 * So whoever leaves asks first whether the next page is served, under the curtain, as long as it takes; past a moment the curtain says why
 * it stands. A page that comes from the disk (the packaged app) has nothing to ask.
 */
import {consoleAppScope} from '@/client/console/session/consoleSession';
import {span} from '@/client/console/session/sessionWaits';

/** A server that says nothing for so long is not there. */
export const SERVED_ASK_MS = 4_000;
/** …and is asked again after so long. */
export const SERVED_AGAIN_MS = 1_500;

function fromTheNetwork(url: string): boolean {
  try {
    return /^https?:$/.test(new URL(url, window.location.href).protocol);
  } catch {
    return false;
  }
}

/** One ask. ANY answer is one: a page of an error is still the server's, and the player's to leave. */
export async function pageIsServed(url: string): Promise<boolean> {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function' || !fromTheNetwork(url)) {
    return true;
  }
  const cut = typeof AbortController === 'function' ? new AbortController() : undefined;
  const stop = consoleAppScope().after(SERVED_ASK_MS, 'is the next page served', () => cut?.abort());
  try {
    await window.fetch(url, {method: 'HEAD', cache: 'no-store', ...(cut === undefined ? {} : {signal: cut.signal})});
    return true;
  } catch {
    return false;
  } finally {
    stop();
  }
}

/** Resolves `true` when the page is served, `false` when `wanted` is no longer (another curtain took this one's place). `waiting`: it is not, yet. */
export async function untilPageServed(url: string, wanted: () => boolean, waiting: (on: boolean) => void): Promise<boolean> {
  let said = false;
  try {
    while (wanted()) {
      if (await pageIsServed(url)) {
        return wanted();
      }
      if (!said && wanted()) {
        said = true;
        waiting(true);
      }
      await span(SERVED_AGAIN_MS, consoleAppScope());
    }
    return false;
  } finally {
    if (said) {
      waiting(false);
    }
  }
}
