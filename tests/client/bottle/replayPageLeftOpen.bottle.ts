/*
 * THE PAGE LEFT OPEN ON ONE DEVICE WHILE THE PLAYER WENT ON FROM ANOTHER (FREEZE ZERO, 2026-12-27 — the census's way `away`, its first
 * question). The page woke thirty answers later and replayed them: two generations of ceremonies, rallies and foreign tiles, one after
 * another for forty seconds as if they were happening now, with the frame of the finished opening still on its stack and an entry into a
 * sitting that was over (`mandatory-gate/loan-returned/parliament`).
 *
 * It opens anew on the table as it is. A page behind by a handful is told what it missed, as ever.
 */
import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng} from './monkeyWalk';

describe('replay · the page left open while its seat went on from another device', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(monkeyRng('faults:5000000:1')());
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
    bottleServer().reset();
  });

  for (const {answers, anew} of [{answers: 30, anew: 1}, {answers: 3, anew: 0}]) {
    it(`${answers} answers behind: ${anew === 1 ? 'it opens anew on the table as it is' : 'it follows, and is not replaced'}`, async () => {
      const server = bottleServer();
      const table = server.bootQuestion(5_000_000, 1);
      const seat = table.seats[table.seats.findIndex((one) => server.seatTruth(one.id).waitingFor !== undefined)].id;
      let live = await bootBottle(table, {seat: table.seats.findIndex((one) => one.id === seat)});
      await live.advance(4_000);
      const rng = monkeyRng('away:5000000:1');
      for (let given = 0; given < answers && server.seatTruth(seat).waitingFor !== undefined; given++) {
        await server.seatAnswersRandomly(seat, Math.floor(rng() * 2 ** 31));
      }
      await live.advance(6_000);
      expect(live.navigationsAsked(), 'the page asked to open anew').to.equal(anew);
      if (anew === 1) {
        expect(live.lines().filter((line) => line.includes('[transport] reload — the seat went on')).length, 'and said why').to.equal(1);
        live = await live.reload();
        await live.advance(8_000);
      }
      const truth = server.seatTruth(seat);
      expect(await live.until(() => live.view()?.waitingFor?.promptId === truth.promptId, 60_000, 500), 'the page stands where the server does').to.equal(true);
      await live.advance(6_000);
      if (anew === 1) {
        expect(live.frames(), 'nothing of the finished opening, nothing of a sitting that is over').to.deep.equal([]);
      }
      expect(live.liveness().defects.map((defect) => defect.cls)).to.deep.equal([]);
      expect(live.navigationsAsked(), 'and it does not ask again').to.equal(0);
    });
  }
});
