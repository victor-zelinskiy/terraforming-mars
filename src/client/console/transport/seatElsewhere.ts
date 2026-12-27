/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE SEAT WENT ON WITH THE GAME ELSEWHERE. A page left open on one device (a closed laptop, a sleeping handheld) while the player goes
 * on from another wakes to a table many moves later. What it did with them was replay them: two generations of milestones, rallies and
 * foreign tiles, one after another, for forty seconds, as if they were happening now — with the frame of the finished opening still on
 * its stack, and an entry into a sitting that was over (the census's way `away`, its first question, 2026-12-27).
 *
 * The player SAW all of it, on the other device. Whoever comes back to this one wants the table as it is: the page opens anew, by the
 * road of every entry into a game. Judged by the server's own count of the seat's answers, never by a clock: a live page meets each of
 * them within a look or two, a slow one is behind by its own.
 */
import type {PlayerViewModel} from '@/common/models/PlayerModel';

/** So many answers of its own seat, between two views of one page, are another device's. (A handful — a slow page, a long scene — is told.) */
export const WENT_ON_ANSWERS = 8;

type Counted = Pick<PlayerViewModel, 'id' | 'runId' | 'answersTaken'>;

/** How many answers the seat gave since `shown` — when they are too many to be this page's; `undefined` otherwise. PURE. */
export function answersGivenElsewhere(shown: Partial<Counted> | undefined, fetched: Partial<Counted>): number | undefined {
  if (shown?.answersTaken === undefined || fetched.answersTaken === undefined || shown.id !== fetched.id || shown.runId !== fetched.runId) {
    return undefined;
  }
  const since = fetched.answersTaken - shown.answersTaken;
  return since >= WENT_ON_ANSWERS ? since : undefined;
}
