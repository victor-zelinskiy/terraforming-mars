import {expect} from 'chai';
import {initialUnpaintedSpell, observeUnpainted, UNPAINTED_LOOKS, UnpaintedLook} from '../../src/client/console/supervisor/unpaintedWitness';

describe('unpaintedWitness — the screen that takes the pad is painted', () => {
  const look = (over: Partial<UnpaintedLook> = {}): UnpaintedLook => ({frame: 'parliament#3', painted: false, rest: true, ...over});
  const after = (looks: ReadonlyArray<UnpaintedLook>): Array<boolean> => {
    let spell = initialUnpaintedSpell();
    return looks.map((one) => {
      const seen = observeUnpainted(spell, one);
      spell = seen.state;
      return seen.say;
    });
  };

  it('a frame nobody can see, its verbs lit: said once, after looks in a row', () => {
    const said = after(Array.from({length: UNPAINTED_LOOKS + 4}, () => look()));
    expect(said.filter(Boolean)).to.have.length(1);
    expect(said.indexOf(true)).to.equal(UNPAINTED_LOOKS - 1);
  });

  it('seen again in between, or not at rest: nothing is said, and the count begins anew', () => {
    const almost = Array.from({length: UNPAINTED_LOOKS - 1}, () => look());
    expect(after([...almost, look({painted: true}), ...almost]).some(Boolean)).to.equal(false);
    expect(after([...almost, look({rest: false}), ...almost]).some(Boolean)).to.equal(false);
  });

  it('another stand of the same kind is another book', () => {
    const one = Array.from({length: UNPAINTED_LOOKS}, () => look());
    const other = Array.from({length: UNPAINTED_LOOKS}, () => look({frame: 'parliament#4'}));
    expect(after([...one, ...other]).filter(Boolean)).to.have.length(2);
  });
});
