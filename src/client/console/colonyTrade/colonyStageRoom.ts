/*
 * THE COLONY'S STAGE STANDS LARGE WHERE ITS ROWS LEAVE THE ROOM.
 *
 * On the couch a build, a pick and a track step show the planet and its track at a scene's size; a trade, which every game with colonies confirms many times,
 * kept them a third smaller for the payment rows it MAY have to hold. With one to four rows (and that is the trade nearly every time) the scene stood in the
 * upper half of its plate over an empty one, at the couch's floor.
 *
 * The answer is counted from the ROWS and the host's height, never measured off the scene: a measure of a scene that the answer itself resizes would hunt
 * between the two. The numbers are the couch's own (`console_tv.less` § the colony focus stage), in its rem. PURE.
 */

/** The large scene above its configuration: the plate's air, the track's title, the track, its berths, and the gaps between them. */
const SCENE_REM = 24;
/** The configuration's first line (its heading and the gap over it). */
const HEADING_REM = 2.2;
/** A row (`--con-hit-min`) with the gap under it. */
const ROW_REM = 3.5;
/** An inner step that lays its own table in the rows' place: the payment mix, the lanes of M€. */
const INNER_TABLE_REM = 15;
/** An act with no row at all: the identity column is the tallest thing (the planet, what it is, who is parked there, the verdict in three lines). */
const IDENTITY_REM = 29;

export type ColonyStageAsk = {
  /** The stage's mode (`trade` · `inspect`); every other mode has its own composition. */
  mode: string,
  /** The payment rows: the paths offered and the paths refused. */
  payRows: number,
  /** The decisions under them: a card, a track advance. */
  stepRows: number,
  /** The rows of the track advance, which take the rows' place while it is chosen. */
  trackRows: number,
  /** A payment mix can be opened in the rows' place. */
  mixes: boolean,
  /** The finish of the Venus scale is answered here: three zones one under another, which need every rem there is. */
  venus: boolean,
  /** The host's height in rem; 0 while nobody has measured it. */
  hostRem: number,
};

/** What the large scene asks for with these rows under it. */
export function largeStageRem(ask: ColonyStageAsk): number {
  if (ask.mode === 'inspect') {
    return IDENTITY_REM;
  }
  const review = (ask.payRows > 0 ? HEADING_REM + ask.payRows * ROW_REM : 0) + (ask.stepRows > 0 ? HEADING_REM + ask.stepRows * ROW_REM : 0);
  const track = ask.trackRows > 0 ? HEADING_REM + ask.trackRows * ROW_REM : 0;
  return SCENE_REM + Math.max(review, track, ask.mixes ? INNER_TABLE_REM : 0);
}

export function colonyStageStandsLarge(ask: ColonyStageAsk): boolean {
  return (ask.mode === 'trade' || ask.mode === 'inspect') && !ask.venus && (ask.hostRem === 0 || largeStageRem(ask) <= ask.hostRem);
}
