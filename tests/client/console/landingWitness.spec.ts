import {expect} from 'chai';
import {initialLandingSpell, LANDING_LOOKS, LandingLook, observeLanding} from '@/client/console/supervisor/landingWitness';

/*
 * A FINISHED FLOW LANDS WHERE IT SAYS (FREEZE ZERO, stage 9): past its commit a workspace leaves — it does not stand on its own list again.
 */
describe('where a finished flow lands', () => {
  const LIST: LandingLook = {frame: 'card-actions#1', kind: 'card-actions', phase: 'browse', ofPhase: false, lent: false, free: true, rest: true};
  const said = (looks: ReadonlyArray<Partial<LandingLook>>): Array<string> => {
    let spell = initialLandingSpell();
    return looks.flatMap((look) => {
      const next = observeLanding(spell, {...LIST, ...look});
      spell = next.state;
      return next.say === undefined ? [] : [next.say.cls];
    });
  };
  const times = (n: number, look: Partial<LandingLook> = {}): Array<Partial<LandingLook>> => Array.from({length: n}, () => look);
  const DONE = {phase: 'committed'};

  it('«Поиск жизни»: the verdict, and then the list again over a free turn — said once, after its looks in a row', () => {
    expect(said([{}, {phase: 'configure'}, {phase: 'executing'}, DONE, ...times(LANDING_LOOKS - 1)])).to.deep.equal([]);
    expect(said([{}, {phase: 'configure'}, {phase: 'executing'}, DONE, {phase: 'verdict'}, ...times(20)])).to.deep.equal(['card-actions/verdict']);
  });

  it('a list that was only browsed, or left before the commit, is a list', () => {
    expect(said([...times(10), {phase: 'configure'}, ...times(10)])).to.deep.equal([]);
    expect(said([DONE, {phase: 'executing'}, {phase: 'configure'}, ...times(10)]), 'the next object of the same workspace, let go').to.deep.equal([]);
  });

  it('a workspace that is owed something, moves, belongs to a phase, or was opened again is not judged', () => {
    expect(said([DONE, ...times(10, {free: false})]), 'a question it serves').to.deep.equal([]);
    expect(said([DONE, ...times(10, {rest: false})]), 'its conclusion still plays').to.deep.equal([]);
    expect(said([DONE, ...times(10, {ofPhase: true})]), 'the sitting, the opening').to.deep.equal([]);
    expect(said([DONE, ...times(10, {frame: 'card-actions#2'})]), 'the player opened it again').to.deep.equal([]);
  });

  it('a look of the player\'s lent to a question comes back to them as their look', () => {
    expect(said([{}, ...times(5, {phase: 'committed', lent: true}), ...times(10)])).to.deep.equal([]);
  });
});
