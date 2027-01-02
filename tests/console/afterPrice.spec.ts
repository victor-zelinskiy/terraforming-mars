import {expect} from 'chai';
import {ActionEffect} from '../../src/common/models/ActionPreviewModel';
import {effectsAfterAnswers, effectsAfterOwnTarget, effectsAfterPrice, priceWithCosts, stockAfterPrice, stockPriceOf, stockPriceOfBatch, withPlayedCard} from '../../src/client/console/afterPrice';
import {chipPromiseOf} from '../../src/client/components/actions/actionEffectReading';

/*
 * A GAIN STANDS ON WHAT THE PRICE LEFT (`client/console/afterPrice.ts`): the sheet that says «80 → 65» for the price may
 * not say «80 → 85» for the gain beside it — the rail will read 70.
 */
describe('afterPrice — the price leaves first', () => {
  const chip = (over: Partial<ActionEffect>): ActionEffect => ({direction: 'gain', icon: 'megacredits', amount: 5, current: 80, resulting: 85, ...over});
  const rows = (used: Record<string, number>) => Object.entries(used).map(([unit, n]) => ({unit: unit as 'megacredits', used: n}));
  const reads = (effects: ReadonlyArray<ActionEffect>) => effects.map((e) => `${e.current} → ${e.resulting}${e.chained === true ? ' chained' : ''}`);

  it('the price of a payment is what it takes from the STOCK — a card\'s own units are no row of the rail', () => {
    expect(stockPriceOf(rows({megacredits: 9, titanium: 2, floaters: 3, heat: 0}))).to.deep.equal({megacredits: 9, titanium: 2});
    expect(stockPriceOf(rows({megacredits: 9}), rows({megacredits: 1})), 'two payments of one press').to.deep.equal({megacredits: 10});
  });

  it('a gain of M€ is counted from what the price left, and promises its STEP', () => {
    const [read] = effectsAfterPrice([chip({})], {megacredits: 15});
    expect(reads([read])).to.deep.equal(['65 → 70 chained']);
    expect(chipPromiseOf(read)).to.deep.equal({pool: 'stock/megacredits', step: 5, end: 70});
  });

  it('a card that takes from ITSELF puts back what it took: the gain and its points go on from what the loss has left (Predators, Ants)', () => {
    const animal = chip({icon: 'animal', amount: 1, current: 2, resulting: 3, note: 'on this card'});
    const vp = chip({icon: 'vp', amount: 1, current: 2, resulting: 3});
    expect(reads(effectsAfterOwnTarget([animal, vp], {icon: 'animal', amount: 1, points: {from: 2, to: 1}}))).to.deep.equal(['1 → 2 chained', '1 → 2 chained']);
    // Ants, a point for two: 3 → 2 → 3 keeps its one point, and «one more to the next» was counted from 4.
    const short = effectsAfterOwnTarget([chip({icon: 'microbe', amount: 1, current: 3, resulting: 4, note: 'on this card'}), chip({icon: 'vp', amount: 1, current: 1, resulting: 2, note: 'x'})],
      {icon: 'microbe', amount: 1, points: {from: 1, to: 1}});
    expect(reads(short)).to.deep.equal(['2 → 3 chained', '1 → 1 chained']);
    expect([short[1].amount, short[1].note]).to.deep.equal([0, undefined]);
    // Another card's unit, another resource, no removal: the list as it stands.
    const both = [animal, vp];
    expect(effectsAfterOwnTarget(both, undefined)).to.equal(both);
    expect(effectsAfterOwnTarget(both, {icon: 'microbe', amount: 1})).to.equal(both);
  });

  it('titanium paid for a space card that brings titanium', () => {
    expect(reads(effectsAfterPrice([chip({icon: 'titanium', amount: 2, current: 3, resulting: 5})], {titanium: 3}))).to.deep.equal(['0 → 2 chained']);
  });

  it('two chips over one pool: the second goes on from the first — unless the server has counted it on already', () => {
    const two = [chip({direction: 'cost', amount: 3, current: 10, resulting: 7, icon: 'energy'}), chip({amount: 4, current: 10, resulting: 14, icon: 'energy'})];
    expect(reads(effectsAfterPrice(two, {}))).to.deep.equal(['10 → 7', '7 → 11 chained']);
    const counted = [two[0], chip({amount: 4, current: 7, resulting: 11, icon: 'energy'})];
    expect(reads(effectsAfterPrice(counted, {}))).to.deep.equal(['10 → 7', '7 → 11']);
    expect(reads(effectsAfterPrice(counted, {energy: 2})), 'the price alone is owed to it').to.deep.equal(['8 → 5 chained', '5 → 9 chained']);
  });

  it('two moves of one PRODUCTION in one press go on one from the other — and no price is taken from it (the Industrialists)', () => {
    const lower = chip({direction: 'cost', amount: 1, current: 3, resulting: 2, note: 'production'});
    const raise = chip({amount: 2, current: 3, resulting: 5, note: 'production'});
    const energy = chip({icon: 'energy', amount: 2, current: 0, resulting: 2, note: 'production'});
    const stock = chip({amount: 2, current: 3, resulting: 5});
    expect(reads(effectsAfterPrice([lower, raise, energy], {megacredits: 9}))).to.deep.equal(['3 → 2', '2 → 4 chained', '0 → 2']);
    expect(reads(effectsAfterPrice([lower, stock], {})), 'the stock is another row').to.deep.equal(['3 → 2', '3 → 5']);
    // The options of the second answer, counted on from the first one's.
    expect(reads(effectsAfterAnswers([raise], [lower]))).to.deep.equal(['2 → 4 chained']);
    expect(effectsAfterAnswers([raise, energy], []), 'nothing answered yet').to.deep.equal([raise, energy]);
    expect(chipPromiseOf(effectsAfterAnswers([raise], [lower])[0]), 'a promise of its step').to.deep.include({step: 2, end: 4});
    // M€ production goes below nought: lowered from −3 to −4, then raised to −2.
    const deep = [chip({direction: 'cost', amount: 1, current: -3, resulting: -4, note: 'production'}), chip({amount: 2, current: -3, resulting: -1, note: 'production'})];
    expect(reads(effectsAfterPrice(deep, {}))).to.deep.equal(['-3 → -4', '-4 → -2 chained']);
  });

  it('nobody pays from a production, a scale, a card\'s pool or a chip with no reading — and nothing changed is the same list', () => {
    const others = [
      chip({note: 'production'}), chip({icon: 'oxygen', unit: '%'}), chip({icon: 'megacredits', host: 'Some Card'}), chip({current: undefined, resulting: undefined}),
    ];
    expect(effectsAfterPrice(others, {megacredits: 15, oxygen: 3})).to.equal(others);
    const free = [chip({})];
    expect(effectsAfterPrice(free, {}), 'a free play').to.equal(free);
  });

  it('a composed batch takes what its payments take, unit by unit — a sum in M€ is a price, never what leaves the stock', () => {
    const pay = (units: object) => ({megacredits: 0, steel: 0, titanium: 0, heat: 0, plants: 0, microbes: 0, ...units});
    // Domed Crater of the gallery of the presses: 21 M€, one steel of it — 32 leaves 13, never 11.
    const play = [{type: 'or', index: 1, response: {type: 'projectCard', card: 'Domed Crater', payment: pay({megacredits: 19, steel: 1})}}, {type: 'option'}];
    expect(stockPriceOfBatch(play)).to.deep.equal({megacredits: 19, steel: 1});
    expect(stockAfterPrice({megacredits: 32, steel: 1}, stockPriceOfBatch(play))).to.deep.equal({megacredits: 13, steel: 0});
    // …a law's bill asked for and the card's together; a card's own pool is no row of the rail; a free play takes nothing.
    expect(stockPriceOfBatch([{type: 'payment', payment: pay({heat: 6})}, {type: 'projectCard', payment: pay({megacredits: 12, microbes: 2})}])).to.deep.equal({heat: 6, megacredits: 12});
    expect(stockPriceOfBatch([{type: 'projectCard', payment: pay({})}, undefined, 'x'])).to.deep.equal({});
  });

  it('the stock a later question of the same press stands on', () => {
    const price = priceWithCosts({megacredits: 1}, [{direction: 'cost', icon: 'megacredits', amount: 9}, {direction: 'cost', icon: 'steel', amount: 1, production: true}, {direction: 'gain', icon: 'heat', amount: 2}]);
    expect(price).to.deep.equal({megacredits: 10});
    expect(stockAfterPrice({megacredits: 80, steel: 0}, price)).to.deep.equal({megacredits: 70, steel: 0});
  });

  it('an action that PLAYS A CARD is one bill: the law\'s six and the card\'s twelve leave together (RX36)', () => {
    const law = chip({direction: 'cost', amount: 6, current: 40, resulting: 34, note: 'then play a card ignoring global requirements'});
    expect(withPlayedCard([law], undefined), 'no card composed yet — the law alone, and what comes next').to.deep.equal([law]);
    const [whole] = withPlayedCard([law], {megacredits: 12, steel: 0});
    expect(whole).to.deep.equal({direction: 'cost', icon: 'megacredits', amount: 18, current: 40, resulting: 22});
    // A card paid with titanium takes titanium too — a unit of its own, never folded into the M€.
    expect(withPlayedCard([law], {megacredits: 3, titanium: 3}).map((e) => `${e.icon} −${e.amount}`)).to.deep.equal(['megacredits −9', 'titanium −3']);
    // …and a price in PRODUCTION is another pool: the card's M€ never fold into «−1 income».
    const income = chip({direction: 'cost', amount: 1, current: 4, resulting: 3, note: 'production'});
    expect(withPlayedCard([income], {megacredits: 12})).to.deep.equal([income, {direction: 'cost', icon: 'megacredits', amount: 12}]);
    expect(withPlayedCard([], {megacredits: 12}), 'the law paid in its own ledger: the card\'s price still stands').to.deep.equal([{direction: 'cost', icon: 'megacredits', amount: 12}]);
  });
});
