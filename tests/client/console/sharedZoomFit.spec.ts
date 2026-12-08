/*
 * THE ZOOM AT WHICH A ROW OF ZOOMED OBJECTS FITS ITS ROOM (`src/client/console/fit/sharedZoomFit.ts`).
 *
 * The defect (a field game, 2026-12-05 — the legacy overview of a campaign's start, the couch layout at 1920×1080):
 * four legacy cards were thirty pixels wider than their stage, and the stage's clip took the first and the last of
 * them at the sides. The zoom had been solved from a table of sizes that was not the layout the sheet draws. Here the
 * row is a model of that layout (cards that grow with the zoom, gaps and a divider that do not) and the control is the
 * old solve against it.
 */
import {expect} from 'chai';
import {FitBox, solveSharedZoom} from '@/client/console/fit/sharedZoomFit';

describe('the shared zoom of a row — solved from the row as it is laid out', () => {
  /** A premium face: 320 × 445 natural, in a frame that adds 6 px a side (not zoomed with it in this model). */
  const CARD = {w: 320, h: 445};
  /**
   * The legacy overview's row as the sheet lays it out on the couch layout: `cards` faces in two zones — a gap of
   * 28 px between two cards of a zone, 118 px between the zones (their gap, the second zone's padding and divider) —
   * a caption of 30 px over each zone and 14 px between it and its row.
   */
  const row = (corps: number, projects: number) => (zoom: number): FitBox => {
    const cards = corps + projects;
    const zones = (corps > 0 ? 1 : 0) + (projects > 0 ? 1 : 0);
    return {
      w: cards * CARD.w * zoom + (cards - zones) * 28 + (zones - 1) * 118,
      h: CARD.h * zoom + 30 + 14,
    };
  };
  const ROOM: FitBox = {w: 1844, h: 656};
  const BOUNDS = {min: 0.3, max: 1.7};

  it('THE CURE: two corporations and two projects in the field\'s room — the row is inside it on both axes', () => {
    const at = row(2, 2);
    const zoom = solveSharedZoom(at, ROOM, BOUNDS);
    const box = at(zoom);
    expect(box.w, 'the row is no wider than its stage').to.be.at.most(ROOM.w + 0.01);
    expect(box.h, 'nor taller').to.be.at.most(ROOM.h + 0.01);
    // …and it is as large as the room allows: one of the two sides is exactly at its limit.
    expect(Math.min(ROOM.w - box.w, ROOM.h - box.h)).to.be.closeTo(0, 0.01);
  });

  it('the side that binds is found, whichever it is', () => {
    // Four cards: the WIDTH binds (the field's case). One card: the height does.
    const four = solveSharedZoom(row(2, 2), ROOM, BOUNDS);
    expect(row(2, 2)(four).w).to.be.closeTo(ROOM.w, 0.01);
    const one = solveSharedZoom(row(1, 0), ROOM, BOUNDS);
    expect(row(1, 0)(one).h).to.be.closeTo(ROOM.h, 0.01);
    expect(row(1, 0)(one).w).to.be.lessThan(ROOM.w);
  });

  it('a row is never larger than «large enough», and a stage too small for it shows it at the floor', () => {
    expect(solveSharedZoom(row(1, 0), {w: 3688, h: 1800}, BOUNDS), 'a 4K stage and one card').to.equal(1.7);
    expect(solveSharedZoom(row(2, 2), {w: 300, h: 120}, BOUNDS), 'no room at all').to.equal(0.3);
  });

  it('what the sheet says of gaps is IN the measure: the same cards with wider gaps solve to a smaller zoom, and still fit', () => {
    const wide = (zoom: number): FitBox => ({w: row(2, 2)(zoom).w + 200, h: row(2, 2)(zoom).h});
    const zoom = solveSharedZoom(wide, ROOM, BOUNDS);
    expect(zoom).to.be.lessThan(solveSharedZoom(row(2, 2), ROOM, BOUNDS));
    expect(wide(zoom).w).to.be.closeTo(ROOM.w, 0.01);
  });

  it('a row with nothing that grows (no card yet) binds nothing: the zoom is «large enough»', () => {
    expect(solveSharedZoom(() => ({w: 118, h: 44}), ROOM, BOUNDS)).to.equal(1.7);
  });

  it('a measure that is no number (a stage not laid out) is answered by the floor, never by NaN', () => {
    expect(solveSharedZoom(() => ({w: Number.NaN, h: Number.NaN}), ROOM, BOUNDS)).to.equal(0.3);
  });

  it('CONTROL — the solve as it stood (a table of sizes: 320 px a card, 22 px a gap, 56 px between the zones) leaves the same row wider than its stage', () => {
    const n = 4;
    const zones = 2;
    // (The stage's height was the bound it found: its width budget believed the gaps were 100 px, not 174.)
    const availW = ROOM.w - (zones - 1) * 56 - (n - zones) * 22 - 32;
    const stood = Math.min(1.7, (ROOM.h - 30 - 34 - 24 + 44) / 460, availW / (n * 320));
    const box = row(2, 2)(stood);
    expect(box.w - ROOM.w, 'the row overhangs its stage').to.be.greaterThan(20);
  });
});
