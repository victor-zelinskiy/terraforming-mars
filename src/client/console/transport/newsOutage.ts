/*
 * @console-shared LIVE — console native stands on this file.
 *
 * ONE LOOK THAT FAILED IS A HICCUP; NO ANSWER FOR A WHILE IS AN OUTAGE (FREEZE ZERO, stage 4 — the news of the server).
 *
 * A look of the poll that ended on an error put «Unable to reach the server» over the game at once and handed the chain to the player: until
 * they pressed A nothing asked again. A second of lost Wi-Fi was a system error on the couch, and a table that stood on its old state for as
 * long as nobody touched the pad, with the network long back. (A look that TIMED OUT, one handler above, was already «a hiccup, retried, never
 * an alert».)
 *
 *   · the chain NEVER stops: a failed look is asked again, a little later each time (`LOOK_AGAIN_MS`);
 *   · the player is told when nothing has answered for `OUTAGE_SAID_AFTER_MS`, and once: dismissed, it is said again only after
 *     `OUTAGE_SAID_AGAIN_MS` more of the same silence;
 *   · the first answer ends it, and takes its alert down by itself.
 *
 * Pure: the transport keeps the outage and its clock.
 */

/** The pause before the next look, by how many have failed in a row; the last stands for all after it. */
export const LOOK_AGAIN_MS: ReadonlyArray<number> = [500, 1_500, 3_000, 5_000];
export const OUTAGE_SAID_AFTER_MS = 8_000;
export const OUTAGE_SAID_AGAIN_MS = 30_000;

export type NewsOutage = {
  /** The first look that failed. */
  readonly since: number,
  readonly failed: number,
  /** Its alert stands. */
  readonly said: boolean,
  /** The player took the alert down, and the server is still silent. */
  readonly dismissedAt?: number,
};

/** A look failed: the outage as it is now, when to look again, and whether the player is to be told. */
export function lookFailedAt(outage: NewsOutage | undefined, now: number): {outage: NewsOutage, askInMs: number, say: boolean} {
  const on = outage ?? {since: now, failed: 0, said: false};
  const askInMs = LOOK_AGAIN_MS[Math.min(on.failed, LOOK_AGAIN_MS.length - 1)];
  const say = !on.said && (on.dismissedAt === undefined ? now - on.since >= OUTAGE_SAID_AFTER_MS : now - on.dismissedAt >= OUTAGE_SAID_AGAIN_MS);
  return {outage: {...on, failed: on.failed + 1, said: on.said || say}, askInMs, say};
}

/** The player took its alert down. */
export function outageDismissed(outage: NewsOutage, now: number): NewsOutage {
  return {...outage, said: false, dismissedAt: now};
}
