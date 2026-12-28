/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A FINISHED FLOW LANDS WHERE IT SAYS (FREEZE ZERO, stage 9 — CLAUDE.md § THE COMMIT BOUNDARY: «a finished flow does not fold back to
 * browse — it LEAVES»). `workspaceConclusionFor` decides it for the endings that ask; what nobody looked at is where the player STANDS: a
 * workspace seen past its commit, and then — the turn free, nothing owed, nothing moving — standing on its own list again («Поиск
 * жизни» ended so: the action just performed, greyed, one more B from the board).
 *
 * Judged on one stand of the frame (reopened, it is another flow), never on a PHASE's own workspace: the sitting and the opening go
 * from step to step by design, and leave with their phase. Said ONCE per stand, after `LANDING_LOOKS` looks in a row.
 *
 * A DEFECT where it is met (`flow-landing:…`): measured first as a shadow, and silent over 414 looks past a commit in four freeze gates, a whole
 * E2E and eleven whole games (2026-12-26). The rule is pure.
 */

/** Looks in a row (one a second): the conclusion's own waits — a token in flight, a leave — are shorter, and are not rest. */
export const LANDING_LOOKS = 3;

export type LandingLook = {
  /** The frame on top, and which stand of it: `<kind>#<stand>`. */
  frame: string,
  kind: string,
  phase: string,
  /** The frame is a PHASE's own (the start, the sitting, the draft): it does not leave with a flow. */
  ofPhase: boolean,
  /** The player's own look, lent to a question (a rival's trade paid a colony bonus into it): its commit is the question's, and the look comes back. */
  lent: boolean,
  /** The server asks the free turn's menu, or nothing: no question holds the workspace open. */
  free: boolean,
  rest: boolean,
};

export type LandingSpell = {readonly frame: string, readonly past: string, readonly looks: number, readonly said: boolean};

export function initialLandingSpell(): LandingSpell {
  return {frame: '', past: '', looks: 0, said: false};
}

const PAST_COMMIT: ReadonlyArray<string> = ['committed', 'verdict', 'completing'];

export function observeLanding(spell: LandingSpell, look: LandingLook): {state: LandingSpell, say?: {cls: string, what: string}} {
  const on: LandingSpell = look.frame === spell.frame ? spell : {...initialLandingSpell(), frame: look.frame};
  if (look.lent) {
    return {state: {...on, past: '', looks: 0}};
  }
  if (PAST_COMMIT.includes(look.phase)) {
    return {state: {...on, past: look.phase, looks: 0}};
  }
  if (look.phase === 'configure' || look.phase === 'executing') {
    // (The next object of the same workspace: its flow is not over.)
    return {state: {...on, past: '', looks: 0}};
  }
  if (on.past === '' || on.said || look.ofPhase || !look.free || !look.rest) {
    return {state: {...on, looks: 0}};
  }
  const looks = on.looks + 1;
  if (looks < LANDING_LOOKS) {
    return {state: {...on, looks}};
  }
  return {state: {...on, looks, said: true}, say: {cls: `${look.kind}/${on.past}`, what: `«${look.kind}» stood ${on.past}, and stands on its own list over a free turn`}};
}
