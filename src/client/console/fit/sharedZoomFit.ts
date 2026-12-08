/**
 * THE ZOOM AT WHICH A ROW OF ZOOMED OBJECTS FITS ITS ROOM — solved from the row AS IT IS LAID OUT, never from a table
 * of its sizes.
 *
 * A stage that shows a few cards «as large as the room allows» zooms them by one shared factor. The factor was solved
 * from constants — a card is 320 px wide, the gap between two is 22 logical px, between two zones 56 — and the layout
 * it described was not the layout the sheet draws (the gaps are in rem, a zone has its padding and its divider, a face
 * has its frame): on the couch layout four legacy cards at the height-bound zoom were thirty pixels wider than their
 * stage, and the stage's clip took the first and the last of them at the sides (a field game, 2026-12-05).
 *
 * The row's box is LINEAR in the zoom — what is zoomed grows with it, what stands between and around does not — so two
 * looks at the laid-out row (at two zooms) give both parts, on each axis, and the zoom that fits is solved exactly.
 * Whatever the sheet says of gaps, paddings, dividers, captions and frames is in the measure; nothing of it is repeated
 * here. Pure: the caller measures (`at`), this solves.
 */
export type FitBox = {w: number, h: number};

export type SharedZoomBounds = {
  /** The zoom never goes under this (a stage too small for its row shows it small, never mirrored or gone). */
  min: number,
  /** …nor over this — the size at which the objects are «large enough». */
  max: number,
  /** The two zooms the row is looked at (far enough apart for a slope; inside what the layout takes without wrapping). */
  probe?: readonly [number, number],
};

/**
 * `at(zoom)` — the row's laid-out box at that zoom; `room` — the box it must stand in. The largest zoom, within the
 * bounds, at which both of the row's sides are inside the room.
 */
export function solveSharedZoom(at: (zoom: number) => FitBox, room: FitBox, bounds: SharedZoomBounds): number {
  const [z0, z1] = bounds.probe ?? [0.5, 1];
  const a = at(z0);
  const b = at(z1);
  const fits = (v0: number, v1: number, limit: number): number => {
    const perZoom = (v1 - v0) / (z1 - z0);
    // (A measure that is no number — a stage that is not laid out: no answer, and the floor below.)
    if (Number.isNaN(perZoom)) {
      return Number.NaN;
    }
    // (Nothing on this axis grows with the zoom — a row with no object in it: the axis never binds.)
    if (!(perZoom > 0)) {
      return bounds.max;
    }
    const fixed = v0 - perZoom * z0;
    return (limit - fixed) / perZoom;
  };
  const zoom = Math.min(bounds.max, fits(a.w, b.w, room.w), fits(a.h, b.h, room.h));
  return Number.isFinite(zoom) ? Math.max(bounds.min, zoom) : bounds.min;
}
