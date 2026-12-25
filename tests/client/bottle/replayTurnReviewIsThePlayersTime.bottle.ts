/*
 * THE TURN REVIEW IS THE PLAYER'S TIME (FREEZE ZERO — issue #443, the freeze gate's `d20261215:spire-table`).
 *
 * The player opened the journal and, in it, the review of a turn, and read it. The review holds the «presentation» of the
 * questions behind it, exactly as a cinematic does — and the wait graph read it as one: a motion, with a cinematic's
 * thirty-five seconds. Past them it called the wait overdue, over a table where nothing was wrong and nobody waited for
 * anything but the reader. A wait for the player is the player's: it names them, and no clock runs over it.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng} from './monkeyWalk';

/** The walk of the gate, shrunk to the review: fund an award, watch it, → to the board, the journal, X — the turn review. */
const TO_THE_REVIEW: ReadonlyArray<[BottleKey, number]> = [
  ['KeyE', 146], ['Enter', 431], ['Enter', 826], ['Enter', 275], ['ArrowUp', 1876], ['ArrowUp', 1279], ['ArrowRight', 236], ['KeyR', 876], ['KeyX', 331],
];

describe('THE TURN REVIEW IS THE PLAYER\'S TIME (#443)', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  let restoreRandom: (() => void) | undefined;
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  it('a minute and a half over a turn\'s review: no wait is overdue, and B gives the table back', async () => {
    restoreRandom = bottleServer().seedProcessRandom(monkeyRng('d20261215:spire-table:world')());
    const live = await bootBottle(await bottleServer().bootFixture('spire-table'));
    await live.advance(3_000);
    for (const [key, ms] of TO_THE_REVIEW) {
      await live.press(key);
      await live.advance(ms);
    }
    expect(live.bar(), 'the review of a turn stands').to.match(/^Turn review/);
    await live.advance(90_000);
    const graph = (): Array<string> => live.lines().filter((line) => /\[wait-graph\] (overdue|dead-end|dangling|cycle)|\[liveness\] stall/.test(line));
    expect(live.bar(), 'the player still reads it').to.match(/^Turn review/);
    expect(graph(), 'nobody counted the player\'s reading').to.deep.equal([]);
    // B closes the review, B the journal: the table is the player's again.
    for (let i = 0; i < 4 && !/^Board/.test(live.bar()); i++) {
      await live.press('Escape');
      await live.advance(1_500);
    }
    expect(live.bar(), 'the board is back').to.match(/^Board/);
    await live.advance(45_000);
    expect(graph(), 'and nothing is overdue behind it').to.deep.equal([]);
  });
});
