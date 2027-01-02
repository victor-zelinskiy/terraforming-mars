import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {auxCellSelectors} from '@/client/console/resourceTransfer/consoleResourceTransfer';

/*
 * WHERE A UNIT LANDS WHEN ITS CARD IS NOT ON SCREEN: the satellite's cell of its resource. A resource whose holders split by role has a cell per role and none of
 * the bare name: Arwind's fighters are a payment, the Army Ships' are delegates, and a fighter paid by a reaction found no cell called «fighter» at all.
 */
describe('the extra-resource cell a token lands on', () => {
  const first = (resource: string, card?: string): string | undefined => {
    for (const selector of auxCellSelectors(resource, card)) {
      const el = document.querySelector<HTMLElement>(selector);
      if (el !== null) {
        return el.dataset.auxResource;
      }
    }
    return undefined;
  };
  const satellite = (cells: ReadonlyArray<[key: string, cards: ReadonlyArray<string>]>): void => {
    document.body.innerHTML = `<div class="con-res-aux">${cells.map(([key, cards]) =>
      `<div class="con-res-aux__cell" data-aux-resource="${key}" data-aux-cards="${cards.join('|')}"></div>`).join('')}</div>`;
  };
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('a resource split by role: the card\'s own cell, never its neighbour\'s', () => {
    satellite([['fighter:payment', [CardName.ARWIND_INC]], ['fighter:delegate', [CardName.MARS_ARMY_SHIPS]]]);
    expect(first('fighter', CardName.MARS_ARMY_SHIPS)).to.equal('fighter:delegate');
    expect(first('fighter', CardName.ARWIND_INC)).to.equal('fighter:payment');
    expect(first('fighter'), 'no card is named: the resource has a home all the same').to.equal('fighter:payment');
  });

  it('a resource of one role: its one cell, by the bare name', () => {
    satellite([['animal', [CardName.BIRDS, CardName.PETS]], ['data', []]]);
    expect(first('animal', CardName.PETS)).to.equal('animal');
    expect(first('data', CardName.BIRDS), 'a card no cell counts yet').to.equal('data');
  });

  it('a resource nobody holds has no cell', () => {
    satellite([['animal', [CardName.PETS]]]);
    expect(first('fighter', CardName.MARS_ARMY_SHIPS)).to.equal(undefined);
  });
});
