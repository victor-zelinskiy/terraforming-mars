import {expect} from 'chai';
import {awardLeaders} from '@/common/models/awardDisplay';
import {AwardScore} from '@/common/models/FundedAwardModel';
import type {Color} from '@/common/Color';

/**
 * The single shared award-leader derivation used by the console-native list,
 * the desktop plaque marker and the tooltips — so they can never disagree.
 */
describe('awardDisplay.awardLeaders', () => {
  const s = (color: Color, score: number): AwardScore => ({color, score});

  it('returns the single top scorer', () => {
    expect(awardLeaders([s('red', 5), s('blue', 2), s('green', 3)]))
      .to.deep.eq([{color: 'red', score: 5}]);
  });

  it('returns EVERY player tied at the top (multi-way tie)', () => {
    const leaders = awardLeaders([s('red', 4), s('blue', 4), s('green', 1)]);
    expect(leaders).to.deep.eq([{color: 'red', score: 4}, {color: 'blue', score: 4}]);
  });

  it('preserves the input player order among tied leaders', () => {
    const leaders = awardLeaders([s('green', 4), s('red', 4)]);
    expect(leaders.map((l) => l.color)).to.deep.eq(['green', 'red']);
  });

  it('is empty when everybody is level at 0 (nobody leads yet)', () => {
    expect(awardLeaders([s('red', 0), s('blue', 0)])).to.deep.eq([]);
  });

  it('is empty for no scores', () => {
    expect(awardLeaders([])).to.deep.eq([]);
  });

  it('zero above a negative count (M€ production) leads: the server pays it the first place', () => {
    expect(awardLeaders([s('red', -1), s('blue', 0)])).to.deep.eq([{color: 'blue', score: 0}]);
    expect(awardLeaders([s('red', -2), s('blue', -2)]), 'level below zero').to.deep.eq([]);
  });
});
