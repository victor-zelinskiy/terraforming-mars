/*
 * @console-shared LIVE — console native stands on this file.
 *
 * WHOSE TIME A FIRST PRESENTATION's WINDOW IS (`consoleMandatoryGate` § THE BOUND asks it at every look of the plate's
 * clock). The bound is the game's, never the player's: while everything that stands in front of the plate is what the
 * PLAYER keeps open — the turn review they opened, a reveal that waits for them to take it — nothing is said and nothing
 * is done, and that share of the window is given back: the bound counts the game's own time only (#116 — asked at one
 * instant, it filed the bound as a defect when the review had closed a beat before it).
 *
 * Pure: the shell's controller passes what it knows, this decides. One rule per fact, each named:
 *  · a DRAWN reveal is the player's only while it TAKES A PRESS — its own word (`drawnRevealOffersTake`: on screen,
 *    a card still to take, no turn or arrival or collection in flight, not parked, not peeking). A presented draw that
 *    takes no press — covered, busy, parked — is the game's, and its bound is said.
 *  · the drawn batch's own PENDING flag is the game's only while that batch has NOT presented: the reveal's mode is
 *    `drawn` only while the flag is up (`revealController`), so reading the flag alone disqualified EVERY drawn reveal
 *    (FREEZE ZERO — the freeze gate 46758739040, seed d20261201, `reprocessing-plant-locked`: 13 of the Reds discard's
 *    15 s were a drawn reveal waiting for its take, charged to the game).
 *  · anything of the game's own beside it — a blocking hold, the feed's card being read, a hero, a landing, a nomad
 *    move, a gate that swallows every press — makes the time the game's.
 *
 * ⚠️ READ IMPERATIVELY ONLY — at the looks of the plate's clock (`ANNOUNCE_LOOK_MS`, the door's `whoseTime`). The
 * gate term (`activeInputAbsorbers`) is a plain registry with no reactive edge: read from a `computed` or a `watch`, it
 * would be a latch (invariant 17). The take term is any MOUNTED reveal's word, not one batch's: the queue presents a
 * newer batch only after the older one is taken, and the older one's time is the player's anyway.
 */
import type {ConsoleRevealMode} from '@/client/components/console/consoleRevealOverlayTypes';

export type PresentationTimeFacts = {
  /** The screen holds the prompts for a presentation of its own (the turn review — `isMandatoryPromptsHeldByScreen`). */
  reviewHeld: boolean,
  revealMode: ConsoleRevealMode | undefined,
  /** The drawn reveal takes a press right now — its own word (`consoleRevealOverlayState.drawnRevealOffersTake`). */
  drawnRevealOffersTake: boolean,
  blockingHolds: number,
  /** The feed's card is read for the decision (`notificationFeedReadForDecision`). */
  feedRead: boolean,
  rawDrawnRevealPending: boolean,
  playedHeroHolds: boolean,
  tilePlacementHolds: boolean,
  nomadMoveHolds: boolean,
  /** Gates that stand in front of EVERY surface and swallow presses right now (`activeInputAbsorbers(_, true)`). */
  globalGates: number,
};

/** The reason the bound waited for nothing but the player's own ('' — the time was the game's). */
export function presentationHeldByThePlayerFrom(f: PresentationTimeFacts): string {
  const holds = f.blockingHolds > 0;
  const drawn = f.revealMode === 'drawn';
  if (drawn && !f.drawnRevealOffersTake) {
    return '';
  }
  const review = f.reviewHeld && !holds;
  const reveal = f.revealMode !== undefined;
  if (!review && !reveal) {
    return '';
  }
  if (holds || !f.feedRead || (f.rawDrawnRevealPending && !drawn) || f.playedHeroHolds || f.tilePlacementHolds || f.nomadMoveHolds ||
    f.globalGates > 0) {
    return '';
  }
  return [review ? 'the player keeps the turn review open' : '', reveal ? 'a reveal waits for the player to take it' : '']
    .filter((word) => word !== '').join(' + ');
}
