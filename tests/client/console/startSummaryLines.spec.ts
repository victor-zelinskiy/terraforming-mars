import {expect} from 'chai';
import {summaryLines} from '@/client/console/startSummaryLines';

/* The owner's page: a card is 640 px at its full size (320 × the 4K scale), 28 px apart, in a column of 2560. */
const at = (count: number, zoom: number) => summaryLines(count, 640, 28, 2560, zoom);

describe('the lines of the start\'s summary', () => {
  it('THE FIELD CASE: nine projects at the size of eight in a line stand in ONE — a second line for one card is not worth a ninth of the size', () => {
    const nine = at(9, 0.455);
    expect(nine.lines).to.equal(1);
    expect(nine.columns).to.equal(9);
    expect(nine.zoom, 'a little smaller').to.be.within(0.38, 0.455);
    expect(nine.width, 'and inside the column').to.be.at.most(2560);
  });

  it('a line that brings a fifth of the size is opened, and the lines are even', () => {
    const ten = at(10, 0.455);
    expect([ten.lines, ten.columns]).to.deep.equal([2, 5]);
    expect(ten.zoom, 'at the size the page solved').to.equal(0.455);
    expect(ten.width, 'the row is broken after the fifth').to.be.within(5 * 640 * 0.455 + 4 * 28, 5 * 640 * 0.455 + 4 * 28 + 4);
    expect([at(15, 0.455).lines, at(15, 0.455).columns]).to.deep.equal([2, 8]);
  });

  it('what fits one line stays in it at the size it was given; one card is a line of one', () => {
    expect(at(4, 0.8)).to.include({zoom: 0.8, lines: 1, columns: 4});
    expect(at(3, 0.8)).to.include({zoom: 0.8, lines: 1, columns: 3});
    expect(at(1, 0.86)).to.include({zoom: 0.86, lines: 1, columns: 1});
  });

  it('a line is never wider than the column, whatever the count', () => {
    for (let count = 1; count <= 24; count++) {
      for (let zoom = 0.26; zoom <= 0.86; zoom += 0.02) {
        const plan = at(count, zoom);
        expect(plan.width, `${count} cards at ${zoom.toFixed(2)}`).to.be.at.most(2561);
        expect(plan.lines * plan.columns).to.be.at.least(count);
      }
    }
  });
});
