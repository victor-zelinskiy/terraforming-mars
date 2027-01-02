import {expect} from 'chai';
import {dossierActionsFit, DossierActionsBox} from '../../src/client/console/dossierActionsFit';

/*
 * «ИНФОРМАЦИЯ › ДЕЙСТВИЯ» — the plate decides its grid (#378). The Deck's tier of four plates gave a tile 50 px and its
 * name two letters; a plate gives each tile at least the width a few words of its name need, as many columns as that
 * allows (never more than its own count), as many rows as its height holds, and counts the rest.
 */
const DECK: DossierActionsBox = {width: 210, height: 200, gap: 8, rowGap: 8, minTile: 80, artRatio: 1 / 2.3, nameH: 22};
const FHD: DossierActionsBox = {width: 360, height: 240, gap: 8, rowGap: 8, minTile: 80, artRatio: 9 / 16, nameH: 22};

describe('dossierActionsFit — how many tiles an actions plate holds', () => {
  it('the Deck\'s narrow plate: two columns of a readable tile, the rows its height holds', () => {
    // 210 px: two tiles of 101 px (four would be 46 px); a tile 44 + 22 = 66 px tall → two rows of it in 200 px.
    expect(dossierActionsFit(DECK, 8, 4, 8)).to.deep.equal({columns: 2, max: 4});
  });

  it('a 1080 plate keeps its four columns and its eight tiles — a comfortable plate does not change', () => {
    expect(dossierActionsFit(FHD, 8, 4, 8)).to.deep.equal({columns: 4, max: 8});
  });

  it('a profile that states the width a name reads whole at: a SHORT list stands in wider tiles, a long one keeps the dense grid', () => {
    // The couch's plate at 4K: 900 × 471 px, rem 40; a dense tile 4 rem, a whole name 6.2 rem.
    const TV: DossierActionsBox = {width: 900, height: 471, gap: 20, rowGap: 20, minTile: 160, wideTile: 248, artRatio: 1 / 2.4, nameH: 96};
    expect(dossierActionsFit(TV, 3, 4, 8).columns, 'three tiles').to.equal(3);
    expect(dossierActionsFit(TV, 2, 4, 8).columns, 'two share the plate between them').to.equal(2);
    expect(dossierActionsFit(TV, 1, 4, 8).columns, 'one is a tile of the same size, never a banner across it').to.equal(2);
    expect(dossierActionsFit({...TV, width: 1628}, 2, 4, 8).columns, 'a plate twice as wide: the tile stops growing').to.equal(4);
    expect(dossierActionsFit({...TV, height: 220}, 2, 4, 8).columns, 'two large ones do not stand in a low plate').to.equal(3);
    expect(dossierActionsFit(TV, 6, 4, 8), 'two rows of three — every one of them stands').to.deep.equal({columns: 3, max: 8});
    expect(dossierActionsFit(TV, 9, 4, 8), 'nine: the dense grid and its «+N»').to.deep.equal({columns: 4, max: 8});
    expect(dossierActionsFit({...TV, height: 220}, 6, 4, 8).columns, 'a plate of one row: six do not stand in three').to.equal(4);
  });

  it('never more columns than the plate\'s own count, never more tiles than its own max', () => {
    expect(dossierActionsFit({...FHD, width: 2000, height: 2000}, 20, 4, 8)).to.deep.equal({columns: 4, max: 8});
  });

  it('a plate too low for a row still shows a tile and its «+N» — never a lone «+N»', () => {
    expect(dossierActionsFit({...DECK, height: 30}, 5, 4, 8)).to.deep.equal({columns: 2, max: 2});
    expect(dossierActionsFit({...DECK, height: 30}, 1, 4, 8).max, 'one tile: one slot').to.equal(2);
  });

  it('a plate not measured yet stands as it always did', () => {
    expect(dossierActionsFit({...DECK, width: 0}, 8, 4, 8)).to.deep.equal({columns: 4, max: 8});
  });
});
