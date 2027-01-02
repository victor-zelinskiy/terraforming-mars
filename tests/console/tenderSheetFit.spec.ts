import {expect} from 'chai';
import {tenderSheetType} from '../../src/client/console/campaign/tenderSheetFit';

describe('tenderSheetFit — the result of a tender\'s sheet reads in full', () => {
  it('a panel that stands whole keeps the size its profile gave it', () => {
    expect(tenderSheetType(900, 1000, 51.2, 40)).to.eq(undefined);
    expect(tenderSheetType(900, 0, 51.2, 40), 'a layer with no box decides nothing').to.eq(undefined);
  });
  it('a taller one is scaled from its OWN size, never from the page\'s rem', () => {
    // 1250 px tall at the couch's 51.2 px: 1000 px of room hold it at 4/5 of that — not at 4/5 of a rem.
    expect(tenderSheetType(1250, 1000, 51.2, 40)).to.be.closeTo(40.96, 0.01);
  });
  it('never below the legible floor', () => {
    expect(tenderSheetType(4000, 1000, 40, 40)).to.eq(28);
  });
});
