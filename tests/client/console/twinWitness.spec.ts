import {expect} from 'chai';
import {initialTwinSpell, observeTwin, TWIN_LOOKS, TwinLook} from '@/client/console/supervisor/twinWitness';

/*
 * A STAGE HAS ONE INSTANCE (FREEZE ZERO, stage 9): a surface embedded in a workspace is the same instance, never a second copy.
 */
describe('one stage, one instance', () => {
  const ONE: TwinLook = {screen: 'start>hand', painted: [{kind: 'start', surfaces: 1, frames: 1}, {kind: 'hand', surfaces: 1, frames: 1}], rest: true};
  const TWO: Partial<TwinLook> = {painted: [{kind: 'start', surfaces: 1, frames: 1}, {kind: 'hand', surfaces: 2, frames: 1}]};
  const said = (looks: ReadonlyArray<Partial<TwinLook>>): Array<string> => {
    let spell = initialTwinSpell();
    return looks.flatMap((look) => {
      const next = observeTwin(spell, {...ONE, ...look});
      spell = next.state;
      return next.say === undefined ? [] : [next.say.what];
    });
  };
  const times = (n: number, look: Partial<TwinLook> = {}): Array<Partial<TwinLook>> => Array.from({length: n}, () => look);

  it('two painted hands for one frame of it: said once, after its looks in a row', () => {
    expect(said(times(TWIN_LOOKS - 1, TWO))).to.deep.equal([]);
    expect(said(times(20, TWO))).to.deep.equal(['2 painted surfaces of «hand» for 1 frame(s) of it — start>hand']);
  });

  it('one surface a frame, a nested instrument with a frame of its own, a copy that is leaving — silent', () => {
    expect(said(times(10))).to.deep.equal([]);
    expect(said(times(10, {painted: [{kind: 'hydro', surfaces: 2, frames: 2}]}))).to.deep.equal([]);
    expect(said(times(10, {...TWO, rest: false}))).to.deep.equal([]);
    expect(said([...times(2, TWO), {}, ...times(2, TWO)]), 'gone in time').to.deep.equal([]);
  });
});
