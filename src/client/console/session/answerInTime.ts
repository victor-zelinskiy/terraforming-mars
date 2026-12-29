/*
 * @console-shared LIVE — console native stands on this file.
 *
 * WHAT THE PAGE ASKS THE SERVER HAS AN END (FREEZE ZERO, 2026-12-29 — found reading what moves under the tender's gate). `fetch` has no bound of its own: a
 * host that took the request and went (a laptop put to sleep, a machine off the network) leaves it standing for minutes, or for good. Whoever holds the
 * screen until the answer — «Executing…», «Deleting…», a mission being launched — held it that long, B included. The view, the submit, the creator, the
 * lists had each been given a bound as it was found; fourteen requests of the campaign, the menu, the rematch and the rollback tool had none.
 *
 * So the bound is written once. `ask` gets the signal it must hand to `fetch`, and reads the answer's BODY inside: headers that came with nothing behind
 * them are the same silence. Past the bound the request is cut, `ask` rejects as any lost request does (`isNetworkFailure`), and its caller says what it
 * says of one: the server may have done the thing, and the next refresh tells.
 *
 * `tests/console/requestBound.spec.ts` reads every `fetch(` of the client: one with no signal is named there, with why nobody waits for it.
 */
import {consoleAppScope} from '@/client/console/session/consoleSession';

/** Far past any answer of a game's server on a home network; what is left is a request nobody is answering. */
export const ANSWER_BOUND_MS = 15_000;

/** …and past the making of a game (a campaign's mission is generated inside its launch). */
export const MAKING_BOUND_MS = 30_000;

export async function answerInTime<T>(what: string, ask: (signal: AbortSignal | undefined) => Promise<T>, within: number = ANSWER_BOUND_MS): Promise<T> {
  const cut = typeof AbortController === 'function' ? new AbortController() : undefined;
  // (A RELEASE: the abort is what lets the caller go — it comes even if the page's own scope ends first.)
  const disarm = consoleAppScope().guarantee(within, what, () => cut?.abort());
  try {
    return await ask(cut?.signal);
  } finally {
    disarm();
  }
}
