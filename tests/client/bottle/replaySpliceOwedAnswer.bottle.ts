/*
 * A PROMISE THE SERVER PAYS LATER IS A DEBT, NOT A STORY LOST (the autopilot's bottle game 251048).
 *
 * Splice answers its own microbe tag with 4 M€. Played in the opening with projects bought, it gives its 44 M€ with the
 * press, the server asks to pay for the projects, and the 4 M€ come after that. The check of the first answer found
 * nothing of them and filed `story/untold/token:played-rail-answer/mismatch`: «expected +48, applied +44».
 */
import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('Splice in the opening: the answer to its own tag is paid behind a question', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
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

  it('44 M€ with the press, 4 after the payment: told when they come, and no story is lost', async () => {
    const server = bottleServer();
    const live = await bootBottle(server.bootNewGame(1, {
      promoCardsOption: true, corporateEra: true, customCorporationsList: [CardName.SPLICE, CardName.CREDICOR],
    }, '-splice-owed'));
    await live.advance(3_000);
    const dealt = live.view()?.dealtProjectCards ?? [];
    expect(dealt.length, 'the premise: projects are dealt').to.be.greaterThan(2);
    const bought = dealt.slice(0, 2).map((card) => card.name);
    const opened = await server.answerAs(live.seatId, {type: 'initialCards', responses: [
      {type: 'card', cards: [CardName.SPLICE]}, {type: 'card', cards: bought},
    ]} as never);
    expect(opened.status, opened.body.slice(0, 200)).to.equal(200);
    const mc = (): number => live.view()?.thisPlayer.megacredits ?? 0;
    const stocks: Array<number> = [mc()];
    const asked: Array<string> = [];
    for (let i = 0; i < 40 && live.view()?.waitingFor?.type !== 'or'; i++) {
      await live.advance(1_000);
      const type = live.view()?.waitingFor?.type;
      if (type !== undefined && asked[asked.length - 1] !== type) {
        asked.push(type);
      }
      if (live.offered().some((offer) => offer.key === 'Enter')) {
        await live.press('Enter');
      }
      if (stocks[stocks.length - 1] !== mc()) {
        stocks.push(mc());
      }
    }
    await live.advance(6_000);
    expect(stocks, `the server's own order (asked ${asked.join(' · ')}; bar «${live.bar()}»)`).to.include(44);
    expect(mc(), '48 M€ less the two projects').to.equal(48 - 6);
    const trail = live.pageModules.consoleResourceTransfer.transferTrailTail(120).map((entry) => entry.ev).filter((ev) => ev.startsWith('teller:'));
    expect(trail, 'a debt, and its teller').to.deep.equal(['teller:owed', 'teller:owed-told']);
    expect(live.lines().filter((line) => /\[story\] untold|rail-truth/.test(line)), 'nothing is lost, nothing is told early').to.deep.equal([]);
    expect(live.liveness().defects.map((defect) => defect.cls), 'nothing is filed').to.deep.equal([]);
  });
});
