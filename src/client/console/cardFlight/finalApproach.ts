/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE FINAL APPROACH OF A FLIGHT — one law for every flight that lands on a place which may still be moving
 * (`.claude/rules/animations.md` § A MOTION IS RIGHT ON A SLOW FRAME, law 1 «a correction keyed on a point of the path»).
 *
 * A flight is planned from a rect measured at its start; the place it lands on may re-fit, finish its own entry or come
 * back from a park while the card is in the air. So past a MARK of its path the flight reads the live place and bends
 * the rest of the path onto it. The bend is a FOLLOWER (`followPlace`), and three things make it invisible:
 *
 *  · A LOOK ADDS NOTHING TO THE POSE IN ITS OWN FRAME. What the flight has still to cover — the REMAINDER — is all of
 *    the difference at the first look and shrinks to nothing at the touchdown; the pose is «the place minus the
 *    remainder». A ramp keyed on a constant mark of the EASED progress while the read was taken at that share of the
 *    TIME was not a ramp: on a `power2.inOut` carry the progress at 80 % of the time is already 0.92, so a ramp «from
 *    0.8» stood at 0.6 the moment the correction got its value — sixty per cent of it arrived in ONE frame, the hop at
 *    the end of a flight (the start's dock flights and the layout slide, 2026-12-03: 60 % and 75 %).
 *  · A PLACE THAT MOVES AGAIN ADDS TO THE REMAINDER, NEVER TO THE POSE. A sibling's landing re-flows the row under a
 *    card already bending onto it: the place's own step joins what is left to cover and is worked off over the rest of
 *    the path. (Weighing the LATEST difference by a ramp hopped there by `weight × step`.)
 *  · THE REMAINDER LEAVES ALONG ONE SOFT CURVE (`approachLeft` — a smoothstep of the path between the first look and
 *    the touchdown): the bend begins and ends with no speed of its own — a card neither swerves at its first look nor
 *    still drifts sideways as it lands.
 *
 * …and THE TOUCHDOWN STANDS ON THE PLACE AS IT IS: at the end of the path nothing is left, whatever was read on that
 * very frame — a starved frame (or a safety's catch-up, `progress(1)`) takes the timeline from before the mark
 * straight to its end, and the card must not land on a stale aim. (A place that steps ON the touchdown frame is the
 * one step no flight can soften: it has no path left. The handoff then finds the card on the place.)
 *
 * Pure — no DOM, no clock.
 */

/**
 * A RESIDUAL TILT SQUARES OUT BY `by` OF THE PATH — the share of it still standing at progress `p`: 1 at the start, 0
 * from `by` on, a quarter cosine between. CONTINUOUS at `by`: the formula it replaces (`p < 0.85 ? cos(p · π / 2) : 0`)
 * still held 23 % of the tilt at the switch and dropped it in one frame — a card that snapped square a step before
 * its landing.
 */
export function tiltLeft(p: number, by = 0.85): number {
  return p >= by ? 0 : Math.cos((Math.max(0, p) / by) * Math.PI * 0.5);
}

/**
 * The correction a flight carries onto its live place: where the place IS against the plan (the centre's offset, the
 * scale's — the latest look), what of that the flight has still to COVER, the path progress of the first look
 * (`from < 0` — none yet) and of the last frame the follower advanced on.
 */
export type FlightBend = {
  x: number, y: number, scale: number,
  leftX: number, leftY: number, leftScale: number,
  from: number, at: number,
};

export function newFlightBend(): FlightBend {
  return {x: 0, y: 0, scale: 0, leftX: 0, leftY: 0, leftScale: 0, from: -1, at: -1};
}

/**
 * The share of a difference still to cover at path progress `p`, the place having first been looked at at `from`
 * (`< 0` — not yet: all of it): 1 at the look, 0 at the touchdown — and for a look taken AT the touchdown — a
 * smoothstep of the path between (no speed at either end).
 */
export function approachLeft(from: number, p: number): number {
  if (from < 0) {
    return 1;
  }
  if (from >= 1 || p >= 1) {
    return 0;
  }
  const u = Math.min(1, Math.max(0, (p - from) / (1 - from)));
  return 1 - u * u * (3 - 2 * u);
}

/** The share of a difference already covered — `approachLeft`'s other side (0 before any look). */
export function approachWeight(from: number, p: number): number {
  return from < 0 ? 0 : 1 - approachLeft(from, p);
}

/**
 * ONE FRAME OF THE FOLLOWER at path progress `p` (the caller looks only past its mark): `diff` is the difference
 * between the live place and the planned one on this frame, `undefined` — no look was taken, or the place could not be
 * read (it is asked again on the next frame). Returns the offset the pose carries on this frame.
 *
 * The order is the law: what was left is first covered up to this frame; THEN a look is taken in — the first opens the
 * bend with all of the difference left, a later one adds only the place's own step to what is left. So the frame of a
 * look moves the pose by the follower's own advance and by nothing else.
 */
export function followPlace(bend: FlightBend, p: number, diff: {x: number, y: number, scale: number} | undefined): {x: number, y: number, scale: number} {
  if (bend.from >= 0) {
    const before = approachLeft(bend.from, bend.at);
    const kept = before > 1e-9 ? approachLeft(bend.from, p) / before : 0;
    bend.leftX *= kept;
    bend.leftY *= kept;
    bend.leftScale *= kept;
    bend.at = p;
  }
  if (diff !== undefined) {
    if (bend.from < 0) {
      bend.from = p;
      bend.at = p;
      bend.leftX = diff.x;
      bend.leftY = diff.y;
      bend.leftScale = diff.scale;
    } else {
      bend.leftX += diff.x - bend.x;
      bend.leftY += diff.y - bend.y;
      bend.leftScale += diff.scale - bend.scale;
    }
    bend.x = diff.x;
    bend.y = diff.y;
    bend.scale = diff.scale;
  }
  if (p >= 1) {
    // THE TOUCHDOWN stands on the place as it is.
    bend.leftX = 0;
    bend.leftY = 0;
    bend.leftScale = 0;
  }
  return {x: bend.x - bend.leftX, y: bend.y - bend.leftY, scale: bend.scale - bend.leftScale};
}
