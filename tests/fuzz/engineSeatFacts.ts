/*
 * A SEAT's FACTS, READ OFF THE ENGINE's OWN OBJECTS — the `SeatFacts` of the engine fuzz and of the bottle's seats
 * (`randomAnswer.ts` says what the port is for). The seat's own arithmetic answers: what it holds (`getSpendable`, the
 * live heat), what a unit is worth on a bill (`payingAmount` — the live steel / titanium value, Luna Trade Federation's
 * titanium, a unit not usable there is worth 0), the ways a card may be paid for (`paymentOptionsForCard` /
 * `canPayWith`), the picked corporation's money.
 *
 * `input` is the engine's input behind the question's node; `at(i)` walks to its option (they serialize 1:1).
 */
import {CardName} from '../../src/common/cards/CardName';
import {Payment, PaymentOptions} from '../../src/common/inputs/Payment';
import {SPENDABLE_CARD_RESOURCES} from '../../src/common/inputs/Spendable';
import {IPlayer} from '../../src/server/IPlayer';
import {PlayerInput} from '../../src/server/PlayerInput';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {isIStandardProjectCard, IStandardProjectCard} from '../../src/server/cards/IStandardProjectCard';
import {ICorporationCard} from '../../src/server/cards/corporation/ICorporationCard';
import {openingBudget} from '../../src/server/inputs/SelectInitialCards';
import {SeatFacts} from './randomAnswer';

/** The engine's child input behind option `idx` of an OR / an AND / the opening. */
function childInput(input: PlayerInput | undefined, idx: number): PlayerInput | undefined {
  const options = (input as unknown as {options?: ReadonlyArray<PlayerInput>} | undefined)?.options;
  return options?.[idx];
}

/** @param input the engine's input behind this node (`undefined` when the walk lost it — the model's own word is taken). */
export function engineSeatFacts(player: IPlayer, input: PlayerInput | undefined): SeatFacts {
  return {
    holdings: () => {
      const held: Payment = {
        ...Payment.EMPTY,
        megacredits: player.megaCredits,
        steel: player.steel,
        titanium: player.titanium,
        plants: player.plants,
        heat: player.availableHeat(),
      };
      for (const resource of SPENDABLE_CARD_RESOURCES) {
        held[resource] = player.getSpendable(resource);
      }
      return held;
    },
    worth: (resource, options) => player.payingAmount({...Payment.EMPTY, [resource]: 1}, options),
    waysToPay: (model, card): Partial<PaymentOptions> => {
      const engine = input as unknown as {cards?: ReadonlyArray<IProjectCard | IStandardProjectCard>} | undefined;
      const real = engine?.cards?.find((candidate) => candidate.name === card.name);
      if (real === undefined) {
        return model.paymentOptions;
      }
      if (!isIStandardProjectCard(real)) {
        return player.paymentOptionsForCard(real);
      }
      const canPayWith = real.canPayWith(player);
      return {
        heat: player.canUseHeatAsMegaCredits,
        steel: canPayWith.steel,
        titanium: canPayWith.titanium,
        seeds: canPayWith.seeds,
        lunaTradeFederationTitanium: player.canUseTitaniumAsMegacredits,
      };
    },
    hydroPools: () => {
      const works = player.tableau.has(CardName.DELTA_WORKS);
      return {energy: player.energy, steel: works ? player.steel : 0, cardSteel: works ? player.getSpendable('floodgateSteel') : 0};
    },
    // THE OPENING'S PURSE IS THE SERVER'S OWN (`openingBudget` — the one function the opening's check reads): a campaign
    // seat's budget is its lineage less the merger fees, never one corporation's stack (#272), and a final mission
    // has no corporation step at all.
    openingLimit: (_model, responses) => {
      const opening = input as unknown as {options: ReadonlyArray<PlayerInput>, inputs?: {corp?: PlayerInput, project?: PlayerInput}} | undefined;
      if (opening?.inputs?.project === undefined) {
        return undefined;
      }
      let corp: ICorporationCard | undefined;
      if (opening.inputs.corp !== undefined) {
        const picked = responses[opening.options.indexOf(opening.inputs.corp)];
        const corps = (opening.inputs.corp as unknown as {cards: ReadonlyArray<ICorporationCard>}).cards;
        corp = picked?.type === 'card' ? corps.find((card) => card.name === picked.cards[0]) : undefined;
        if (corp === undefined) {
          return undefined;
        }
      }
      const purse = openingBudget(player, corp);
      if (purse === undefined) {
        return undefined;
      }
      return {
        part: opening.options.indexOf(opening.inputs.project),
        cards: purse.cardCost <= 0 ? Number.POSITIVE_INFINITY : Math.floor(purse.megaCredits / purse.cardCost),
      };
    },
    at: (index) => engineSeatFacts(player, childInput(input, index)),
  };
}
