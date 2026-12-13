/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE WAVES A BEAT LAUNCHES, counted as what the beat still OWES (`sittingDirector.runBeat`: the run is at rest only once
 * its storyboard has played AND nothing it launched is in the air).
 *
 * WAVES THAT GO ONE AFTER ANOTHER ARE ONE DEBT. The next of them starts a tick after the previous has landed, and in that
 * tick nothing is in the air: with the storyboard over by then — three payouts of one seat on a slower machine — the beat
 * read itself finished, and what had not left yet was let go without a flight. Industrialist Budget paid «−10», «+7», and
 * its «+4» of income stood on the rail 19 ms after the M€ landed, told by nobody.
 */
export type WavesOwed = {pending: number};

/** One wave: owed from its launch to its last touchdown. */
export function trackWave(owed: WavesOwed, wave: Promise<void>): void {
  const paid = oweWaveSeries(owed);
  void wave.finally(paid);
}

/** A whole series: owed from here until the returned call — once, however many ways out reach it. */
export function oweWaveSeries(owed: WavesOwed): () => void {
  let standing = true;
  owed.pending++;
  return () => {
    if (standing) {
      standing = false;
      owed.pending = Math.max(0, owed.pending - 1);
    }
  };
}
