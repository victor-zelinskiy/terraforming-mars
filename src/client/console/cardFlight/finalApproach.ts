/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE FINAL APPROACH OF A FLIGHT — one law for every flight that lands on a place which may still be moving
 * (`.claude/rules/animations.md` § A MOTION IS RIGHT ON A SLOW FRAME, law 1 «a correction keyed on a point of the path»).
 *
 * A flight is planned from a rect measured at its start; the place it lands on may re-fit, finish its own entry or come
 * back from a park while the card is in the air. So past a MARK of its path the flight reads the live place and bends
 * the rest of the path onto it. Two things make that bend invisible, and both are this file:
 *
 *  · THE WEIGHT IS ZERO AT THE FRAME OF THE READ. The correction is ramped from the path progress at which the place
 *    was FIRST read to the touchdown — never from a constant. A ramp keyed on a constant mark of the EASED progress
 *    while the read is taken at that share of the TIME is not a ramp: on a `power2.inOut` carry the progress at 80 % of
 *    the time is already 0.92, so a ramp «from 0.8» stood at 0.6 the moment the correction got its value — sixty per
 *    cent of it arrived in ONE frame, the hop at the end of a flight (the start's dock flights and the layout slide,
 *    2026-12-03: 60 % and 75 %).
 *  · A READ AT THE TOUCHDOWN IS APPLIED WHOLE. A starved frame (or a safety's catch-up, `progress(1)`) takes the
 *    timeline from before the mark straight to its end; a ramp of zero length must weigh 1 there, or the card lands on
 *    the stale aim.
 *
 * The place is read on EVERY frame past the mark (the touchdown is the place where it stands NOW, never where it stood
 * at one read): `bendOnto` keeps the first read's progress and the latest difference. Pure — no DOM, no clock.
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

/** The correction a flight carries onto its live place: the centre's offset and the scale's, and the path progress of
 *  the first read (`from < 0` — no read yet). */
export type FlightBend = {x: number, y: number, scale: number, from: number};

export function newFlightBend(): FlightBend {
  return {x: 0, y: 0, scale: 0, from: -1};
}

/**
 * The weight of the correction at path progress `p`, the place having first been read at `from` (`< 0` — not yet):
 * 0 at the read, 1 at the touchdown, linear in the progress between — and 1 for a read taken at the touchdown.
 */
export function approachWeight(from: number, p: number): number {
  if (from < 0) {
    return 0;
  }
  if (from >= 1) {
    return 1;
  }
  return Math.min(1, Math.max(0, (p - from) / (1 - from)));
}

/**
 * Take a look at the live place at path progress `p` (the caller asks only past its mark): `diff` is the difference
 * between the live place and the planned one, `undefined` — the place could not be read on this frame (it is asked
 * again on the next). The first readable look fixes where the ramp starts; every later one only moves its end.
 */
export function bendOnto(bend: FlightBend, p: number, diff: {x: number, y: number, scale: number} | undefined): void {
  if (diff === undefined) {
    return;
  }
  if (bend.from < 0) {
    bend.from = p;
  }
  bend.x = diff.x;
  bend.y = diff.y;
  bend.scale = diff.scale;
}
