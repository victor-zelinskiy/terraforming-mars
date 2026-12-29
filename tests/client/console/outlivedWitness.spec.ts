import {expect} from 'chai';
import {initialOutlivedSpell, observeOutlived, OUTLIVED_LOOKS, OutlivedLook} from '@/client/console/supervisor/outlivedWitness';

/* NO OPENING OUTLIVES ITS GENERATION (`outlivedWitness.ts`): the whole of the rule — the replay of the case is `replayOpeningAnsweredElsewhere.bottle.ts`. */
describe('outlivedWitness — the opening standing past its own end', () => {
  const look = (over: Partial<OutlivedLook> = {}): OutlivedLook => ({frame: 'start#1', over: 'opening', rest: true, ...over});
  const said = (looks: ReadonlyArray<OutlivedLook>): number => {
    let spell = initialOutlivedSpell();
    return looks.filter((one) => {
      const next = observeOutlived(spell, one);
      spell = next.state;
      return next.say !== undefined;
    }).length;
  };
  const times = (n: number, one: OutlivedLook): Array<OutlivedLook> => Array.from({length: n}, () => one);

  it('is said once a stand, after its looks in a row', () => {
    expect(said(times(OUTLIVED_LOOKS - 1, look()))).to.eq(0);
    expect(said(times(OUTLIVED_LOOKS * 3, look()))).to.eq(1);
    expect(said([...times(OUTLIVED_LOOKS, look()), ...times(OUTLIVED_LOOKS, look({frame: 'start#2'}))]), 'another stand is another case').to.eq(2);
  });

  it('each case by its own name: the opening, and a choice whose question is gone (autopilot 315518)', () => {
    const law = (over: OutlivedLook['over']): string | undefined => {
      let spell = initialOutlivedSpell();
      const names = times(OUTLIVED_LOOKS, look({over})).map((one) => {
        const next = observeOutlived(spell, one);
        spell = next.state;
        return next.say?.law;
      });
      return names[names.length - 1];
    };
    expect([law('opening'), law('choice'), law(undefined)]).to.deep.eq(['opening-outlived', 'choice-outlived', undefined]);
  });

  it('a leave in motion, an opening still on, another frame: nothing', () => {
    expect(said([...times(OUTLIVED_LOOKS - 1, look()), look({rest: false}), ...times(OUTLIVED_LOOKS - 1, look())]), 'the looks are in a row').to.eq(0);
    expect(said(times(OUTLIVED_LOOKS * 2, look({over: undefined})))).to.eq(0);
  });
});
