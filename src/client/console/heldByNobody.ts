/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A QUESTION HELD BY NOBODY (FREEZE ZERO, #419).
 *
 * The shell renders a question NOWHERE while its place is being prepared: a claim's zone, the Parliament's answer stage, the
 * field of a sitting's reward, the bill of a vote (`routerController.taskHeldForWorkspace` and its sisters). An outcome
 * claim bounds its own hold. The others wait for a word of the surface that prepares the place — and when the beat that was
 * to say it has been cut, nobody is left to: the player stands before a question with no way to answer it, the host
 * workspace paints, and every witness read «served by the Parliament». Whole games stood thirty seconds in it and filed
 * nothing; the pilot's own patience was the only judge.
 *
 * THE LAW: a held question has a mover. Looks in a row (the detector's, one a second) at which the same question is held, no
 * claim answers for the hold, nothing plays and nothing is on the wire — are a question held by nobody. Said ONCE a stand.
 * A question the player put aside is theirs, a page that does not paint proves nothing.
 */

/**
 * DOES A NAMED HOLD HAVE A MOVER OF ITS OWN (`consoleLeakDetector.promptHeldReason`)? Every name there is one — a plate that
 * waits for the player's press, a look they took beside the question, a parked stack, a bounded beat — but `sitting`:
 * «the sitting's walk opens its question» is the very word the walk broke. (The gate on the hot branch, 2026-12-13: a
 * sitting's draw announced, its plate up, the player in their hand — ten looks of the player's own time.)
 */
export function holdHasAMover(hold: string): boolean {
  return hold !== '' && hold !== 'sitting';
}

/** Looks in a row before it is said — past every beat's own lead, well inside a player's patience. */
export const HELD_BY_NOBODY_LOOKS = 10;

export type HeldLook = {
  /** The question's identity (`screenPromptToken`) — another question starts the count again. */
  prompt: string,
  /** The question is held for a place of its workspace (`QuestionFacts.claimHeld`). */
  held: boolean,
  /** …and an outcome claim stands: the hold is the claim's, with the claim's own bound. */
  claimed: boolean,
  /** Something plays or flies — an animation hold, a beat on screen, a submit — or the hold names its mover ({@link holdHasAMover}). */
  moving: boolean,
  /** The player put the question aside. */
  aside: boolean,
  /** The page gave the motion no frames. */
  starved: boolean,
};

export type HeldStreak = {prompt: string, looks: number};
export const NO_HELD_STREAK: HeldStreak = {prompt: '', looks: 0};

/** PURE: one look more. `broken` — on the very look the stand is long enough to be said. */
export function advanceHeldByNobody(prev: HeldStreak, look: HeldLook): HeldStreak & {broken: boolean} {
  if (look.starved && look.held && look.prompt === prev.prompt) {
    return {...prev, broken: false};
  }
  if (!look.held || look.claimed || look.moving || look.aside || look.starved) {
    return {...NO_HELD_STREAK, broken: false};
  }
  const looks = look.prompt === prev.prompt ? prev.looks + 1 : 1;
  return {prompt: look.prompt, looks, broken: looks === HELD_BY_NOBODY_LOOKS};
}
