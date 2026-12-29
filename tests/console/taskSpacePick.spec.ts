import {expect} from 'chai';
import type {PlayerInputModel} from '../../src/common/models/PlayerInputModel';
import {pickOfTheQuestion} from '../../src/client/console/taskSpacePick';

/*
 * A CELL PICKED FOR A QUESTION'S BRANCH FOLLOWS THE QUESTION THAT STANDS (#569). The player's road, red on the code before:
 * `tests/client/bottle/replayFinalGreeneryAnswerLost.bottle.ts`.
 */
describe('the pick of a question\'s branch follows the question that stands', () => {
  const place = (...spaces: ReadonlyArray<string>): PlayerInputModel => ({type: 'space', title: 'Select space', spaces}) as unknown as PlayerInputModel;
  const stop = {type: 'option', title: 'Don\'t place a greenery'} as unknown as PlayerInputModel;
  const asked = (...options: ReadonlyArray<PlayerInputModel>): PlayerInputModel =>
    ({type: 'or', title: 'Place any final greenery from plants', options}) as unknown as PlayerInputModel;

  it('the same words, other cells: the live branch, whole', () => {
    const next = place('10', '11');
    expect(pickOfTheQuestion(0, asked(next, stop))).to.deep.equal({index: 0, spacePrompt: next});
  });

  it('nothing to place there any more: the pick is dropped', () => {
    expect(pickOfTheQuestion(1, asked(place('10'), stop)), 'an option with no cells').to.equal(undefined);
    expect(pickOfTheQuestion(2, asked(place('10'), stop)), 'no such branch').to.equal(undefined);
    expect(pickOfTheQuestion(-1, asked(place('10'), stop)), 'the finale has no placing branch left').to.equal(undefined);
    expect(pickOfTheQuestion(0, place('10')), 'the question is no choice').to.equal(undefined);
    expect(pickOfTheQuestion(0, undefined), 'nothing is asked').to.equal(undefined);
  });
});
