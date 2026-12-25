/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A SCREEN THAT OFFERS ONLY A STATUS IS A BEAT — whoever's flag says so (FREEZE ZERO, issue #212: «a screen that takes
 * the pad and cannot be answered»; CI's browser game 632).
 *
 * THE BLIND SPOT. The liveness arbiter's `accepting` is derived from the FRAME — «no transient beat on the top frame,
 * nothing stranded, no hand-over awaited» — while the command bar and the pad are driven by the SURFACE (the section's
 * own stage). The two are written in different places and nothing tied them: a surface standing on a status
 * («Ⓐ Выполняется», every press taken and answered with nothing) under a frame that reads `browse` was, to every
 * judge, an accepting screen. Game 632 stood so for four generations — 2 854 presses, B ×120 — and not one line was
 * printed: no press was DROPPED (the section «took» them all), no B was judged (the frame was not past its commit),
 * no gate stood, no hold, no wait.
 *
 * THE STATEMENT. The bar is the pad's own word — the arbiter already reads it for one verb (`backOwedOnStandingFrame`:
 * B is owed only where the bar offers it). This is the same reading for the WHOLE bar:
 *
 *     the server asks THIS seat  ∧  nothing is in flight  ∧  the bar offers NO ENABLED VERB
 *
 * is a beat that nobody declared — a status with nothing behind it that could end. Standing for the arbiter's own
 * grace (`LIVENESS_GRACE_MS` of the STATUS itself, unbroken and still — `observeStatusStanding`; never the picture's
 * stillness before it) the screen is NOT ACCEPTING: the arbiter names the stall with what stood and its ladder acts,
 * and the broken statement is said once per spell through the one door for it (`[invariant] status-without-beat`).
 *
 * WHAT IS NOT JUDGED — a status the screen is entitled to:
 *  · a DECLARED beat (the top frame's transient phase, a surface's own report) — the arbiter judges that beat itself;
 *  · anything IN FLIGHT: an animation hold of any scope, an answer of the player's on the wire, whatever the arbiter
 *    counts this look (a hand-over awaited, a fold owed, tokens in the air, a story of the ledger, the view's debt),
 *    whatever the wait graph and the kernel's table say will end by itself (`flightsInTheAir`), a surface's leave;
 *  · a screen that is not the stack's to answer for: the stack collapsed or aside for the board, a placement owning
 *    the pad, a surface of its own over the frame (a reveal, the plate, the viewer, the journal — they carry their
 *    own verbs and their own contracts);
 *  · another seat's turn: the server asks nobody here, and a status is then the truth;
 *  · a bar that is not there at all: nothing was promised and nothing withheld. (A bar that STANDS with no command on it over a
 *    workspace of the stack is judged like a disabled one — `barStands`: the sitting whose hosted hand had nowhere to stand read
 *    «Парламент» and not one verb, B dead, for as long as nobody reloaded — #498.)
 *
 * PURE: a function over the bar's commands and the facts; the supervisor samples them (`supervisorController`).
 */

/** One command of the bar as it is painted: its semantic control and whether the pad may press it. */
export type BarVerb = {control: string, enabled: boolean};

/** The facts of one look — every one already sampled by the supervisor's tick. */
export type StatusBarFacts = {
  /** The server asks THIS seat: a non-optional question stands in the applied view. */
  asked: boolean,
  /** The command bar, every command painted on the page (the pad's own word). */
  bar: ReadonlyArray<BarVerb>,
  /** A DECLARED beat stands — the top frame's transient phase, or a surface's own report. */
  beat: boolean,
  /** What the arbiter counts in flight this look (named; empty = nothing). */
  inFlight: ReadonlyArray<string>,
  /** An animation hold stands (any scope). */
  holds: boolean,
  /** An answer of the player's is on the wire (`pressState.submitInFlight`), or the transport's funnel is busy. */
  submitInFlight: boolean,
  /** What the wait graph and the kernel's table say ends by itself ('' = nothing) — `flightsInTheAir()`. */
  flights: string,
  /** A surface is playing its leave (a bounded dissolve — the picture is still changing hands). */
  leaving: boolean,
  /** The stack is not on stage: collapsed by the player, aside for the board, or a placement owns the pad. */
  stackOffStage: boolean,
  /** A surface of its own owns the pad over the frame (`consoleLiveness.PAD_OWNING_OVERLAYS`). */
  padOwnedElsewhere: boolean,
  /** The command bar itself is on screen under a workspace of the stack — so «no command on it» is a word, not an absence. */
  barStands?: boolean,
};

/** The bar STANDS and offers no enabled verb — a status, nothing the pad may press. An absent bar is not a status; an EMPTY one is. */
export function barIsStatusOnly(bar: ReadonlyArray<BarVerb>, stands = false): boolean {
  return bar.length === 0 ? stands : bar.every((verb) => !verb.enabled);
}

/**
 * Is anything in flight, by ANY of the books the console keeps — named ('' = nothing)? The union is deliberate: a
 * status is only ever a defect when NOT ONE of them can end it.
 */
export function statusFlight(facts: Pick<StatusBarFacts, 'beat' | 'inFlight' | 'holds' | 'submitInFlight' | 'flights' | 'leaving'>): string {
  if (facts.beat) {
    return 'a declared beat';
  }
  if (facts.submitInFlight) {
    return 'an answer on the wire';
  }
  if (facts.holds) {
    return 'an animation hold';
  }
  if (facts.inFlight.length > 0) {
    return facts.inFlight.join(', ');
  }
  if (facts.flights !== '') {
    return facts.flights;
  }
  return facts.leaving ? 'a surface leaving' : '';
}

/**
 * THE STATEMENT, for one look: the server asks this seat, nothing is in flight, and the bar offers no enabled verb —
 * on a screen that is the stack's own to answer for. (Its standing is the arbiter's to count.)
 */
export function statusWithoutBeat(facts: StatusBarFacts): boolean {
  return facts.asked && !facts.stackOffStage && !facts.padOwnedElsewhere && barIsStatusOnly(facts.bar, facts.barStands) && statusFlight(facts) === '';
}

/**
 * THE STATEMENT's OWN STANDING — since when it has held without a break (`undefined`: it does not hold).
 *
 * The grace is counted on the STATUS, never on the picture before it. The first form of this judge read the arbiter's
 * «time since the picture last moved»: the arbiter credits nothing while a player THINKS on an asked, accepting
 * screen, so after ten seconds of thought the very FIRST look at a status — one second of it, between two beats —
 * was judged, the invariant printed and the heartbeat turned «not accepting» with nothing standing at all (and the
 * first look of every game screen, whose progress clock starts at zero, had no grace either). Found by the cure's own
 * review, on the pure functions, before any gate ran it: every replay presses within seconds and could not show it.
 */
export type StatusStanding = {since: number | undefined, picture: string};

export function initialStatusStanding(): StatusStanding {
  return {since: undefined, picture: ''};
}

/**
 * One look: does the statement hold — and for how long has it held, unbroken AND STILL, by this look's clock?
 * `picture` is the arbiter's own signature of the screen: a status whose picture MOVES (a count running, a beat's own
 * progress nobody declared as a flight) is not standing — the count starts again at every move, as the arbiter's does.
 */
export function observeStatusStanding(state: StatusStanding, now: number, holds: boolean, picture: string): {state: StatusStanding, stoodMs: number} {
  if (!holds) {
    return {state: {since: undefined, picture}, stoodMs: 0};
  }
  const since = state.since === undefined || state.picture !== picture ? now : state.since;
  return {state: {since, picture}, stoodMs: Math.max(0, now - since)};
}

/** The bar in words, for the line: `confirm(off) · back` — disabled verbs marked. */
export function barWords(bar: ReadonlyArray<BarVerb>): string {
  return bar.length === 0 ? 'no bar' : bar.map((verb) => (verb.enabled ? verb.control : `${verb.control}(off)`)).join(' · ');
}
