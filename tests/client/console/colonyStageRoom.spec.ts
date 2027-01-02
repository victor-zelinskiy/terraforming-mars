import {expect} from 'chai';
import {ColonyStageAsk, colonyStageStandsLarge, largeStageRem} from '@/client/console/colonyTrade/colonyStageRoom';

/*
 * THE COLONY'S STAGE STANDS LARGE WHERE ITS ROWS LEAVE THE ROOM (`colonyStageRoom.ts`): a trade was drawn a third smaller than a build for the rows it may
 * have to hold, and with one of them it stood in the upper half of an empty plate (a whole game on the couch's 4K, 2027-01-02).
 */
describe('colonyStageRoom — the size of a trade on the couch', () => {
  const ask = (over: Partial<ColonyStageAsk> = {}): ColonyStageAsk =>
    ({mode: 'trade', payRows: 1, stepRows: 0, trackRows: 0, mixes: false, venus: false, hostRem: 44, ...over});

  it('one to five ways to pay, or a way and two decisions, stand under the large scene; a longer list keeps its small one', () => {
    expect([1, 3, 5].map((payRows) => colonyStageStandsLarge(ask({payRows})))).to.deep.equal([true, true, true]);
    expect(colonyStageStandsLarge(ask({payRows: 2, stepRows: 2}))).to.equal(true);
    expect(colonyStageStandsLarge(ask({payRows: 6}))).to.equal(false);
    expect(colonyStageStandsLarge(ask({payRows: 3, stepRows: 3}))).to.equal(false);
  });

  it('what opens in the rows\' place is counted with them: the track\'s choices, a payment mix; the finish of Venus needs every rem', () => {
    expect(largeStageRem(ask({trackRows: 4}))).to.be.greaterThan(largeStageRem(ask()));
    expect(largeStageRem(ask({mixes: true}))).to.be.greaterThan(largeStageRem(ask()));
    expect(colonyStageStandsLarge(ask({venus: true}))).to.equal(false);
  });

  it('a hosted stage answers for its own host: the same trade inside a lower band stays small', () => {
    expect(colonyStageStandsLarge(ask({payRows: 3, hostRem: 33}))).to.equal(false);
    expect(colonyStageStandsLarge(ask({payRows: 1, hostRem: 33}))).to.equal(true);
    expect(colonyStageStandsLarge(ask({mode: 'inspect', hostRem: 26}))).to.equal(false);
    expect(colonyStageStandsLarge(ask({hostRem: 0})), 'not measured yet').to.equal(true);
  });

  it('a build, a pick, a track step and the bonus have their own compositions', () => {
    expect(['build', 'pick', 'track', 'bonus'].map((mode) => colonyStageStandsLarge(ask({mode})))).to.deep.equal([false, false, false, false]);
  });
});
