/*
 * THE DISCARD THAT CLOSES A PAYOUT WAS MADE ON ANOTHER DEVICE (the monkey with a life elsewhere, 2026-12-28 — `pluto-settlements-empty-hand`).
 *
 * Pluto pays «draw a card, then discard a card»: the batch whose cards are all taken stays on the screen for its closing step, and the step's own press
 * let it go — nobody else. The discards were answered elsewhere: the batch stood empty with «A Take card · B Take all cards», every press was taken and
 * did nothing, the next card waited behind it, and there was no way out but a reload.
 */
import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('replay · a payout whose discard was made on another device', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  for (const taken of ['all of them', 'none of them'] as const) {
    it(`Pluto's cards on the table, ${taken} taken when the discards are answered there: the payout goes on, and the screen is free after it`, async () => {
      const server = bottleServer();
      const table = await server.bootFixture('pluto-settlements-empty-hand');
      const viewer = table.seats[0].id;
      const live = await bootBottle(table);
      await live.advance(4_000);
      const truth = () => server.seatTruth(viewer);
      const log: Array<string> = [];
      const press = async (key: Parameters<typeof live.press>[0], ms: number): Promise<void> => {
        await live.press(key);
        await live.advance(ms);
        log.push(`${key} «${live.bar().replace(/\s+/g, ' ').slice(0, 50)}» ${truth().waitingFor ?? 'nothing'}`);
      };
      for (let i = 0; i < 8 && !(truth().phase === 'action' && truth().waitingFor === 'or'); i++) {
        const asked = table.seats.find((seat) => server.seatTruth(seat.id).waitingFor !== undefined);
        await server.seatAnswersRandomly(asked?.id ?? viewer, 20 + i, 1);
        await live.advance(1_500);
      }
      await press('Period', 900);
      await press('ArrowRight', 2_500);
      await press('Enter', 2_000);
      await press('KeyX', 1_000);
      expect(await live.until(() => /Take card/.test(live.bar()), 20_000, 100), `the premise: Pluto's cards are on the table — ${log.join(' ¦ ')}`).to.equal(true);
      expect(truth().waitingFor, 'the premise: a discard closes the payout').to.equal('card');
      if (taken === 'all of them') {
        for (let i = 0; i < 6 && !/Pick a card to discard/.test(live.bar()); i++) {
          await press('Enter', 2_000);
        }
        expect(live.bar(), `the premise: every card is taken, the discard is owed — ${log.join(' ¦ ')}`).to.match(/Pick a card to discard/);
      }
      for (let i = 0; i < 6 && truth().waitingFor === 'card'; i++) {
        await server.seatAnswersRandomly(viewer, 70 + i, 0);
      }
      expect(truth().waitingFor, 'the premise: the discards are answered there, and the turn goes on').to.equal('or');
      await live.advance(6_000);
      log.push(`answered there: «${live.bar().slice(0, 50)}»`);
      for (let i = 0; i < 12 && live.frames().length > 0; i++) {
        await press(/Take card/.test(live.bar()) ? 'Enter' : 'Escape', 2_500);
      }
      expect({frames: live.frames(), bar: /^Board/.test(live.bar())}, log.join(' ¦ ')).to.deep.equal({frames: [], bar: true});
      await live.advance(6_000);
      expect(live.liveness().defects.map((defect) => defect.cls).filter((cls) => !/board-glide|board-fit|board-geometry/.test(cls)), log.join(' ¦ ')).to.deep.equal([]);
    });
  }
});
