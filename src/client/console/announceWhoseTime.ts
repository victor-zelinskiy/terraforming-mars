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
 *  · A LOOK THE PLAYER OPENED — the information screen, the played table, a sheet, a workspace they browse — is theirs,
 *    and so is the wait of whatever it keeps from the screen: a drawn batch that has not presented under it, the
 *    generation's rise behind that batch. They close it, and the game's time runs again.
 *  · A HOLD THAT HANDS THE SCREEN OVER PLAYS NOTHING (`AnimationHoldOptions.handsOver` — the generation scene's rise):
 *    it waits for what the player is still owed, so it is nobody's time by itself. Counted as a scene of the game's, it
 *    charged the game with every reveal a player read under a rise. (Both — the autopilot's browser game 251045: the
 *    Parliament's first presentation filed as overdue over a rise, a drawn batch, and a pilot in «Информация».)
 *  · anything of the game's own beside it — a hold that PLAYS, the feed's card being read, a hero, a landing, a nomad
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
  /** The blocking holds that PLAY something (`blockingHoldsPlaying` — one that hands the screen over is not among them). */
  playingHolds: number,
  /** Any blocking hold at all, a handing-over one included: the screen's own word (`reviewHeld`) counts them too. */
  blockingHolds: number,
  /** The look the player opened over the game, by its name; '' — none (`mandatoryController.playersLookOver`). */
  playersLook: string,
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
  if (f.playingHolds > 0 || !f.feedRead || f.playedHeroHolds || f.tilePlacementHolds || f.nomadMoveHolds || f.globalGates > 0) {
    return '';
  }
  if (f.playersLook !== '') {
    return `the player looks at ${f.playersLook}`;
  }
  const drawn = f.revealMode === 'drawn';
  if ((drawn && !f.drawnRevealOffersTake) || (f.rawDrawnRevealPending && !drawn)) {
    return '';
  }
  const review = f.reviewHeld && f.blockingHolds === 0;
  const reveal = f.revealMode !== undefined;
  return [review ? 'the player keeps the turn review open' : '', reveal ? 'a reveal waits for the player to take it' : '']
    .filter((word) => word !== '').join(' + ');
}
