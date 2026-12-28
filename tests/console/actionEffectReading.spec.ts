import {expect} from 'chai';
import {ActionEffect} from '@/common/models/ActionPreviewModel';
import {optionPromise, poolPromise, poolStep, promiseAttrs} from '@/client/components/actions/poolPromise';
import {chipPromiseOf, divertedTileOf, gainAtParameterLimit, gainHasNoEffect, victoryPointsSteady} from '@/client/components/actions/actionEffectReading';

/*
 * «N → N» READS TWO WAYS (the owner's decision of 2026-10-15): a parameter at its limit is a wasted step («no
 * effect», and the composer's «already at maximum»), a VP reading short of its next point is a neutral fact — the
 * resource still lands. Never one paint for both.
 */
const gain = (icon: string, current?: number, resulting?: number, amount = 1): ActionEffect =>
  ({direction: 'gain', icon, amount, ...(current !== undefined ? {current, resulting} : {})});

describe('poolPromise — a «now → then» reading, checkable against the applied view', () => {
  it('names the viewer\'s own pool; a card\'s resource, a missing figure and an unknown production name nothing', () => {
    expect(poolPromise('heat', 3, 8)).to.deep.eq({pool: 'stock/heat', now: 3, then: 8});
    expect(poolPromise('heat', 3, 2, true)?.pool).to.eq('production/heat');
    expect(poolPromise('microbe', 1, 2)).to.eq(undefined);
    expect(poolPromise('tr', 20, 21, true), 'the rating has no production').to.eq(undefined);
    expect(poolPromise('plants', 1, undefined)).to.eq(undefined);
    expect(poolPromise(undefined, 1, 2)).to.eq(undefined);
  });
  it('prints as the three attributes of the element that draws it — none for a reading that promises nothing', () => {
    expect(promiseAttrs(poolPromise('oxygen', 4, 5))).to.deep.eq({'data-chip-pool': 'global/oxygen', 'data-chip-now': 4, 'data-chip-then': 5});
    expect(promiseAttrs(poolStep('megacredits', 4))).to.deep.eq({'data-chip-pool': 'stock/megacredits', 'data-chip-step': 4});
    expect(poolStep('microbe', 1)).to.eq(undefined);
    expect(promiseAttrs(undefined)).to.deep.eq({});
  });
  /* The autopilot's game 315040, 2026-12-28: «−1» of Hired Raiders' price over a play that stole three. */
  it('an answered option promises what its own words bring the viewer — never what a rival loses, nor what its chips already say', () => {
    expect(optionPromise({kind: 'steal', icon: 'megacredits', amount: 3, player: {color: 'red', current: 9, resulting: 6}})).to.deep.eq({pool: 'stock/megacredits', step: 3});
    expect(optionPromise({kind: 'resourceGain', icon: 'plants', amount: 2})).to.deep.eq({pool: 'stock/plants', step: 2});
    expect(optionPromise({kind: 'resourceGain', icon: 'plants', amount: 2, effects: []}), 'its chips promise').to.eq(undefined);
    expect(optionPromise({kind: 'resourceRemoval', icon: 'plants', amount: 2, player: {color: 'red', current: 5, resulting: 3}}), 'a rival\'s').to.eq(undefined);
    expect(optionPromise({kind: 'steal', icon: 'animal', amount: 1}), 'no pool of the viewer\'s').to.eq(undefined);
    expect(optionPromise({kind: 'skip'})).to.eq(undefined);
    expect(optionPromise(undefined)).to.eq(undefined);
  });
});

describe('actionEffectReading', () => {
  it('a VP reading short of the next point: steady, never «no effect», never «at maximum»', () => {
    const vp = gain('vp', 2, 2, 0);
    expect(victoryPointsSteady(vp)).to.eq(true);
    expect(gainHasNoEffect(vp)).to.eq(false);
    expect(gainAtParameterLimit(vp)).to.eq(false);
    expect(victoryPointsSteady(gain('vp', 2, 3)), 'a point that moves is not steady').to.eq(false);
  });

  it('a parameter at its limit: «no effect» and «at maximum»', () => {
    for (const icon of ['temperature', 'oxygen', 'venus', 'oceans']) {
      const maxed = gain(icon, 14, 14);
      expect(gainHasNoEffect(maxed), icon).to.eq(true);
      expect(gainAtParameterLimit(maxed), icon).to.eq(true);
    }
    expect(gainAtParameterLimit(gain('oxygen', 12, 13)), 'a step that moves').to.eq(false);
  });

  it('a zero count is «no effect» but not «at maximum» (there is no maximum to be at)', () => {
    const zero = gain('megacredits', 5, 5, 0);
    expect(gainHasNoEffect(zero)).to.eq(true);
    expect(gainAtParameterLimit(zero)).to.eq(false);
    expect(gainHasNoEffect(gain('microbe', undefined, undefined, 0)), 'a pool-less zero').to.eq(true);
    expect(gainHasNoEffect(gain('microbe', undefined, undefined, 1))).to.eq(false);
  });

  it('what a chip PROMISES, as a checkable figure: the viewer\'s own pool and its now → then — nothing for a card\'s pool, a replaced unit, a VP reading', () => {
    const chip = (icon: string, over: Partial<ActionEffect> = {}): ActionEffect => ({direction: 'gain', icon, amount: 1, current: 5, resulting: 6, ...over});
    expect(chipPromiseOf(chip('plants'))).to.deep.eq({pool: 'stock/plants', now: 5, then: 6});
    expect(chipPromiseOf(chip('plants', {note: 'production'}))?.pool).to.eq('production/plants');
    expect(chipPromiseOf(chip('tr'))?.pool).to.eq('tr');
    expect(chipPromiseOf(chip('ocean'))?.pool).to.eq('global/oceans');
    expect(chipPromiseOf(chip('plants', {note: 'on this card'})), 'a pool of a card').to.eq(undefined);
    expect(chipPromiseOf(chip('microbe', {host: 'Decomposers'}))).to.eq(undefined);
    expect(chipPromiseOf(chip('vp'))).to.eq(undefined);
    expect(chipPromiseOf(chip('megacredits', {ofTarget: true})), 'the target of an attack is another seat').to.eq(undefined);
    expect(chipPromiseOf(chip('oxygen', {diverted: {data: 1}} as Partial<ActionEffect>)), 'the law replaces it').to.eq(undefined);
    expect(chipPromiseOf({direction: 'gain', icon: 'plants', amount: 2}), 'a bare delta promises its step').to.deep.eq({pool: 'stock/plants', step: 2});
    expect(chipPromiseOf({direction: 'cost', icon: 'energy', amount: 1, note: 'production'})).to.deep.eq({pool: 'production/energy', step: -1});
    expect(chipPromiseOf({direction: 'gain', icon: 'plants', amount: 2, note: 'to a card'})).to.eq(undefined);
  });

  it('a cost is never read as a gain that does nothing', () => {
    const cost: ActionEffect = {direction: 'cost', icon: 'oxygen', amount: 1, current: 14, resulting: 14};
    expect(gainHasNoEffect(cost)).to.eq(false);
    expect(gainAtParameterLimit(cost)).to.eq(false);
  });

  it('a TILE the law replaces is named by kind (RX35 — the composers say «NOT placed»); a struck step or a plain tile is not', () => {
    const mark = {resolution: 'RDX_REDS_DIVERTED_RESEARCH', data: 1};
    expect(divertedTileOf({direction: 'gain', icon: 'greenery', amount: 1, diverted: mark})).to.eq('greenery');
    expect(divertedTileOf({direction: 'gain', icon: 'oceans', amount: 2, diverted: {...mark, data: 2}})).to.eq('ocean');
    expect(divertedTileOf({direction: 'gain', icon: 'oxygen', amount: 1, diverted: mark}), 'a scale step is struck, not «not placed»').to.eq(undefined);
    expect(divertedTileOf({direction: 'gain', icon: 'greenery', amount: 1}), 'no law, no warning').to.eq(undefined);
  });
});
