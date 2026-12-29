/*
 * THE RECEIPT OF A PURCHASE READS OVER NOBODY'S QUESTION (the monkey with a life elsewhere, 2026-12-28 — `payment-keeps-cell`).
 *
 * The research bought, the draft's workspace shows what was bought for as long as it takes to read, and hands the board back. The seat's next question
 * came inside that reading — a card played on another device here, a rival's first move against this seat on a table with a bot — and stood under the
 * plate until it had been read: the question's lease ran out with nothing rendered, and the judge of the screen named the draft in its place.
 */
import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {CardName} from '@/common/cards/CardName';
import {Payment} from '@/common/inputs/Payment';

type Option = {type: string, title?: string | {message?: string}, cards?: Array<{name: string, calculatedCost?: number}>};
type SeatModel = {waitingFor?: {type: string, options?: Array<Option>}};

describe('replay · the receipt of a purchase, and a question behind it', function() {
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

  for (const asked of [true, false]) {
    it(asked ? 'a question asked while it is read stands on the screen at once' : 'CONTROL — with nothing asked it is read to its end', async () => {
      const server = bottleServer();
      const table = await server.bootFixture('payment-keeps-cell', (game) => {
        const seat = game.players[0] as unknown as {cardsInHand: Array<string>, megaCredits: number};
        seat.cardsInHand = [CardName.ARTIFICIAL_PHOTOSYNTHESIS, ...seat.cardsInHand];
        seat.megaCredits = 90;
      });
      const viewer = table.seats[0].id;
      const purchase = (): boolean => server.seatTruth(viewer).phase === 'research' && server.seatTruth(viewer).waitingFor === 'card';
      for (let i = 0; i < 60 && !purchase(); i++) {
        const seat = table.seats.find((one) => server.seatTruth(one.id).waitingFor !== undefined);
        await server.seatAnswersRandomly(seat?.id ?? viewer, 60 + i, 1);
      }
      expect(purchase(), 'the premise: the research asks its purchase').to.equal(true);
      const live = await bootBottle(table);
      await live.advance(6_000);
      for (let i = 0; i < 4 && !live.frames().includes('draft:browse'); i++) {
        await live.press('Enter');
        await live.advance(3_000);
      }
      expect(live.bar(), 'the purchase stands').to.match(/Buy 0/);
      await live.press('Period');
      await live.advance(1_000);
      for (const other of table.seats.slice(1)) {
        if (server.seatTruth(other.id).waitingFor === 'card') {
          await server.seatAnswersRandomly(other.id, 7, 1);
        }
      }
      expect({asked: server.seatTruth(viewer).waitingFor, draft: live.frames()}, 'the premise: the turn is asked, and the receipt still stands').to.deep.equal({asked: 'or', draft: ['draft:browse']});
      if (asked) {
        const model = JSON.parse((await server.request('GET', `/api/player?id=${viewer}`)).body) as SeatModel;
        const index = (model.waitingFor?.options ?? []).findIndex((option) => /^Play project card$/.test((typeof option.title === 'string' ? option.title : option.title?.message) ?? ''));
        const cost = model.waitingFor?.options?.[index].cards?.find((card) => card.name === CardName.ARTIFICIAL_PHOTOSYNTHESIS)?.calculatedCost ?? 0;
        const played = await server.answerAs(viewer, {type: 'or', index, response: {type: 'projectCard', card: CardName.ARTIFICIAL_PHOTOSYNTHESIS, payment: Payment.of({megacredits: cost})}});
        expect(played.status, played.body.slice(0, 200)).to.equal(200);
      }
      let stood = 0;
      while (live.frames().includes('draft:browse') && stood < 8_000) {
        await live.advance(100);
        stood += 100;
      }
      if (asked) {
        expect(stood, 'ms the receipt stood over the question').to.be.at.most(1_500);
        expect(await live.until(() => /^Card effect.*(Select|Confirm)/.test(live.bar()), 2_000, 50), `the question is offered — «${live.bar()}»`).to.equal(true);
      } else {
        expect(stood, 'ms the receipt was read').to.be.greaterThan(1_500);
      }
      await live.advance(6_000);
      expect(live.liveness().defects.map((defect) => defect.cls).filter((cls) => !/board-glide|board-fit|board-geometry/.test(cls))).to.deep.equal([]);
    });
  }
});
