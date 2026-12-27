/*
 * A PAGE THAT OPENS ON SEVERAL BATCHES OF CARDS NOBODY TOOK (2026-12-27). The seat went on with the game from another device, or the page
 * was closed over a draw: the server keeps every batch until somebody takes it, and the page opened next hands them over one by one,
 * before anything else. Taken by one, and whole («Take all»), with presses that do not wait for the cards to land.
 *
 *  · every batch is taken, each once, and the server hears of it;
 *  · no hold and no net is left behind them, and the game goes on.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng} from './monkeyWalk';

describe('replay · a page that opens on batches nobody took', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  let restoreRandom: (() => void) | undefined;
  afterEach(async () => {
    restoreRandom?.();
    restoreRandom = undefined;
    await disposeLiveBottle();
    bottleServer().reset();
  });
  type Batches = {thisPlayer: unknown, cardDrawReveals?: ReadonlyArray<{id: number}>};
  const standing = (live: ConsoleBottle): number => ((live.view() as unknown as Batches | undefined)?.cardDrawReveals ?? []).length;
  const reveal = (): boolean => document.querySelector('.con-reveal[data-take="ready"]') !== null;

  // (The game's number and the answer it is looked at after; two or three batches stand there.)
  for (const [seed, step, key, how] of [[5_000_007, 300, 'Enter', 'one by one'], [5_000_007, 300, 'Period', 'whole'], [5_000_007, 890, 'Period', 'whole']] as ReadonlyArray<[number, number, BottleKey, string]>) {
    it(`${seed}:${step}, taken ${how}`, async () => {
      restoreRandom = bottleServer().seedProcessRandom(monkeyRng(`draws:${seed}:${step}`)());
      const table = bottleServer().bootQuestion(seed, step, {untaken: 3});
      const seat = Math.max(0, table.seats.findIndex((one) => bottleServer().seatTruth(one.id).waitingFor !== undefined));
      const live = await bootBottle(table, {seat});
      await live.advance(4_000);
      expect(standing(live), 'the premise: several batches stand').to.be.greaterThan(1);
      expect(reveal(), 'the first of them is handed over').to.equal(true);
      let quiet = 0;
      for (let i = 0; i < 80 && quiet < 6; i++) {
        if (reveal()) {
          quiet = 0;
          await live.press(key);
        } else {
          quiet++;
        }
        await live.advance(700);
      }
      await live.advance(12_000);
      expect({reveal: reveal(), holds: live.ready().holds}, 'nothing of them is left').to.deep.equal({reveal: false, holds: []});
      expect(live.lines().filter((line) => /watchdog|outlived its ceiling|STRANDED/.test(line)), 'and no net had to end them').to.deep.equal([]);
      await disposeLiveBottle();
      const again = await bootBottle(table, {seat});
      await again.advance(4_000);
      expect(standing(again), 'the server has heard of every one').to.equal(0);
    });
  }
});
