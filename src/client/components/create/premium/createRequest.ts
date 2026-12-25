/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE CREATOR'S REQUEST IS BOUNDED (FREEZE ZERO, stage 3 — `createGameState.creating`, read off the flag latches). While
 * a creation is on the wire the creator takes no press, B included — honest for the second it takes, and a screen with no
 * way out for a server that took the request and never answered (a `fetch` has no bound of its own; the browser's is
 * minutes, or none). Past the bound the request is cut and the creator says what it says of any lost request: try again.
 * A campaign's retry carries the SAME idempotency key, so a creation the server did finish is entered, never doubled.
 */
import {consoleAppScope} from '@/client/console/session/consoleSession';

/** Far past any creation (a campaign's generation included): what is left is a request nobody is answering. */
export const CREATE_REQUEST_BOUND_MS = 30_000;

export type CreateAnswer = {ok: boolean, text: string};

/** POST a creation and read its answer whole. Rejects as the network does — or at the bound, with no words of its own. */
export async function postCreation(url: string, body: string): Promise<CreateAnswer> {
  const cut = new AbortController();
  let expired = false;
  const disarm = consoleAppScope().after(CREATE_REQUEST_BOUND_MS, 'the creation\'s request', () => {
    expired = true;
    cut.abort();
  });
  try {
    const res = await fetch(url, {method: 'POST', body, headers: {'Content-Type': 'application/json'}, signal: cut.signal});
    // (The bound covers the BODY too: headers that came with nothing behind them are the same silence.)
    return {ok: res.ok, text: await res.text()};
  } catch (err) {
    throw expired ? new Error('') : err;
  } finally {
    disarm();
  }
}
