import {expect} from 'chai';
import {Tag} from '../../src/common/cards/Tag';
import {Payment} from '../../src/common/inputs/Payment';
import {cast} from '../../src/common/utils/utils';
import {StormCraftIncorporated} from '../../src/server/cards/colonies/StormCraftIncorporated';
import {DP08_ENERGY_COST, DutchMountains} from '../../src/server/cards/delta/DutchMountains';
import {DELTA_TRACK_TAGS, DeltaProjectExpansion} from '../../src/server/delta/DeltaProjectExpansion';
import {DeltaStageRewardInput} from '../../src/server/delta/DeltaStageRewardInput';
import {InputError} from '../../src/server/inputs/InputError';
import {SelectAmount} from '../../src/server/inputs/SelectAmount';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {fakeCard} from '../TestingUtils';

/*
 * AN ANSWER THE RULES REFUSE IS REFUSED — `InputError`, never a plain `Error`. The route answers 400 with the words to
 * both, but a plain `Error` is a failure of the ENGINE (`routes/PlayerInput.ts` reports it as one): a seat that paid a
 * card short filed a server defect. Every prompt of `src/server/inputs` refuses with `InputError` already; these doors
 * refuse an answer outside of them. Each refuses BEFORE anything is taken.
 */
describe('an answer the rules refuse is an InputError', () => {
  function refusal(answer: () => unknown): Error {
    try {
      answer();
    } catch (err) {
      return err as Error;
    }
    throw new Error('the answer was taken');
  }
  const purse = (player: TestPlayer): string =>
    JSON.stringify([player.megaCredits, player.steel, player.titanium, player.plants, player.energy, player.heat]);

  function expectRefused(player: TestPlayer, answer: () => unknown, words: RegExp): void {
    const before = purse(player);
    const err = refusal(answer);
    expect(err, err.message).to.be.instanceOf(InputError);
    expect(err.message).to.match(words);
    expect(purse(player), 'nothing is taken').to.equal(before);
  }

  it('a card\'s play: more than the seat holds, less than the card costs', () => {
    const [/* game */, player] = testGame(2);
    const card = fakeCard({cost: 10});
    player.megaCredits = 5;
    expectRefused(player, () => player.checkPaymentAndPlayCard(card, Payment.of({megacredits: 10})), /do not have that many resources to spend/);
    player.megaCredits = 20;
    expectRefused(player, () => player.checkPaymentAndPlayCard(card, Payment.of({megacredits: 9})), /Did not spend enough to pay for card/);
    expect(player.playedCards.length, 'nothing is played').to.equal(0);
  });

  it('Stormcraft\'s split of a heat bill: short, and either part over-spent', () => {
    for (const [heat, floaters, words] of [
      [4, 0, /Need to pay 8 heat/],
      [8, 1, /cannot overspend heat/],
      [0, 5, /cannot overspend floaters/],
    ] as const) {
      const [/* game */, player] = testGame(2);
      const card = new StormCraftIncorporated();
      player.playedCards.push(card);
      player.heat = 10;
      card.resourceCount = 10;
      const bill = card.spendHeat(player, 8, () => undefined);
      cast(bill.options[0], SelectAmount).cb(heat);
      cast(bill.options[1], SelectAmount).cb(floaters);
      expectRefused(player, () => bill.cb(undefined), words);
      expect(card.resourceCount, `${heat} heat + ${floaters} floaters: no floater is taken`).to.equal(10);
    }
  });

  it('a Hydronetwork advance: a step it does not offer, a mix that does not add up, steel nobody may spend', () => {
    const [/* game */, player] = testGame(2, {deltaProjectExpansion: true});
    player.playedCards.push(fakeCard({tags: DELTA_TRACK_TAGS.filter((t): t is Tag => t !== undefined)}));
    player.energy = 3;
    player.steel = 3;
    const pay = (steps: number, payment?: {energy: number, steel: number, cardSteel?: number}) =>
      () => DeltaProjectExpansion.advance(player, steps, undefined, payment === undefined ? undefined : {payment});
    expectRefused(player, pay(100), /Invalid Delta Project advance/);
    expectRefused(player, pay(2, {energy: 1.5, steel: 0.5}), /must be non-negative integers/);
    expectRefused(player, pay(2, {energy: 1, steel: 0}), /does not equal/);
    expectRefused(player, pay(2, {energy: 1, steel: 1}), /without Delta Works/);
    expect(player.deltaProjectData?.position, 'the marker stands').to.equal(0);
  });

  it('Dutch Mountains: the energy gone before the stage was named', () => {
    const [/* game */, player] = testGame(2, {deltaProjectExpansion: true});
    const card = new DutchMountains();
    player.playedCards.push(card);
    if (player.deltaProjectData !== undefined) {
      player.deltaProjectData.position = 4;
    }
    player.energy = DP08_ENERGY_COST;
    const asked = cast(card.action(player), DeltaStageRewardInput);
    player.energy = DP08_ENERGY_COST - 1;
    expectRefused(player, () => asked.cb(DeltaProjectExpansion.rewardClaimableStages(player)[0]), /Not enough energy/);
  });
});
