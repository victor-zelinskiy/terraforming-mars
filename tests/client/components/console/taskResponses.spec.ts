import {expect} from 'chai';
import {
  amountResponse, cancelResponse, cardResourceDistributionResponse, cardsResponse, colonyResponse, deltaProjectResponse,
  emptyUnits, optionConfirmResponse, orOptionResponse, orWrappedResponse, paymentResponse,
  playerResponse, productionToLoseResponse, resourceResponse, resourcesResponse, unitsFrom,
} from '@/client/console/taskResponses';
import {Color} from '@/common/Color';
import {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';
import {Payment} from '@/common/inputs/Payment';

/**
 * CTS-3.3 BYTE-PARITY: every builder must equal what the desktop premium
 * input POSTs for the same choice (shapes from common/inputs/InputResponse).
 */
describe('taskResponses (submission byte-parity)', () => {
  it('option / or-option / or-wrapped', () => {
    expect(optionConfirmResponse()).to.deep.eq({type: 'option'});
    expect(orOptionResponse(2)).to.deep.eq({type: 'or', index: 2, response: {type: 'option'}});
    expect(orWrappedResponse(1, {type: 'space', spaceId: '09'})).to.deep.eq(
      {type: 'or', index: 1, response: {type: 'space', spaceId: '09'}});
  });

  it('player / amount / deltaProject / resource', () => {
    expect(playerResponse('red' as Color)).to.deep.eq({type: 'player', player: 'red'});
    expect(amountResponse(7)).to.deep.eq({type: 'amount', amount: 7});
    expect(deltaProjectResponse(3)).to.deep.eq({type: 'deltaProject', amount: 3});
    // …the steel of the mix the question states for that count, where there is any (the pilot's game 315203).
    expect(deltaProjectResponse(3, {energy: 3, steel: 0, cardSteel: 0})).to.deep.eq({type: 'deltaProject', amount: 3});
    expect(deltaProjectResponse(3, {energy: 1, steel: 1, cardSteel: 1})).to.deep.eq({type: 'deltaProject', amount: 3, steel: 1, cardSteel: 1});
    expect(resourceResponse('heat')).to.deep.eq({type: 'resource', resource: 'heat'});
  });

  it('units payloads are ALWAYS full Units objects (server contract)', () => {
    expect(emptyUnits()).to.deep.eq({megacredits: 0, steel: 0, titanium: 0, plants: 0, energy: 0, heat: 0});
    expect(unitsFrom({steel: 2})).to.deep.eq({megacredits: 0, steel: 2, titanium: 0, plants: 0, energy: 0, heat: 0});
    expect(resourcesResponse({plants: 1, heat: 3})).to.deep.eq(
      {type: 'resources', units: {megacredits: 0, steel: 0, titanium: 0, plants: 1, energy: 0, heat: 3}});
    expect(productionToLoseResponse({energy: 2})).to.deep.eq(
      {type: 'productionToLose', units: {megacredits: 0, steel: 0, titanium: 0, plants: 0, energy: 2, heat: 0}});
  });

  it('cards (T2): the bare top-level SelectCard answer, pick order preserved', () => {
    expect(cardsResponse([CardName.BIRDS, CardName.ANTS])).to.deep.eq(
      {type: 'card', cards: [CardName.BIRDS, CardName.ANTS]});
    expect(cardsResponse([])).to.deep.eq({type: 'card', cards: []}); // buy-none is legal
  });

  it('card-resource distribution: the `and` of one amount per candidate in the SERVER\'s card order — and NOTHING for an incomplete layout', () => {
    const order = [CardName.FLOATING_HABS, CardName.DIRIGIBLES, CardName.JOVIAN_LANTERNS];
    expect(cardResourceDistributionResponse(order, {[CardName.JOVIAN_LANTERNS]: 2, [CardName.FLOATING_HABS]: 1}, 3)).to.deep.eq(
      {type: 'and', responses: [{type: 'amount', amount: 1}, {type: 'amount', amount: 0}, {type: 'amount', amount: 2}]});
    expect(cardResourceDistributionResponse(order, {[CardName.FLOATING_HABS]: 2}, 3), 'below N: nothing to send').to.eq(undefined);
    expect(cardResourceDistributionResponse(order, {[CardName.FLOATING_HABS]: 2, [CardName.DIRIGIBLES]: 2}, 3), 'above N').to.eq(undefined);
    expect(cardResourceDistributionResponse(order, {}, 0), 'no amount at all').to.eq(undefined);
  });

  it('payment (T3): the SelectPayment answer wraps the full Payment', () => {
    const payment: Payment = {...Payment.EMPTY, megacredits: 5, steel: 2};
    expect(paymentResponse(payment)).to.deep.eq({type: 'payment', payment});
  });

  it('colony / cancel (T4): SelectColony pick + the pay-on-commit cancel', () => {
    expect(colonyResponse(ColonyName.LUNA)).to.deep.eq({type: 'colony', colonyName: ColonyName.LUNA});
    expect(cancelResponse()).to.deep.eq({type: 'cancel'});
  });
});
