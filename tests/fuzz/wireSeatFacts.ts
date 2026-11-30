/*
 * A SEAT's FACTS, READ OFF ITS PAGE's OWN VIEW — the `SeatFacts` of a seat that is answered over HTTP (the browser
 * autopilot's other human seats — FREEZE ZERO, CI #238; `randomAnswer.ts` says what the port is for). Its whole input
 * is the JSON of `/api/player` and the card manifest every page ships.
 *
 * NOTHING IS WORKED OUT HERE: a page that pays has its own functions for it, and these are the same ones —
 * `paymentModelUtils` (what the seat holds, a standard project's ways to pay) and `paymentPlan` (a unit's rate, a
 * card's tag gates; `paymentTagGateParity.spec` holds those gates to the server's). `rivalSeat.spec.ts` holds these
 * facts to the engine's at every question of whole games.
 *
 * WHAT A PAGE CANNOT TELL IS LEFT TO THE SERVER: a campaign mission's opening budget (the lineage's money, the merge
 * fees, the subsidies) is the start scene's own arithmetic — no limit is claimed, each draw buys another hand, and the
 * server takes the one it can.
 */
import CARDS_JSON from '../../src/genfiles/cards.json';
import {buildStandardProjectPaymentOptions, getSpendablePaymentAmounts, paymentOptionsAllowResource} from '../../src/client/components/payment/paymentModelUtils';
import {projectCardPaymentOptions, rateFor} from '../../src/client/console/paymentPlan';
import {CardName} from '../../src/common/cards/CardName';
import {ClientCard} from '../../src/common/cards/ClientCard';
import {SELECT_CORPORATION_TITLE, SELECT_PROJECTS_TITLE} from '../../src/common/inputs/SelectInitialCards';
import {PlayerViewModel} from '../../src/common/models/PlayerModel';
import {SeatFacts} from './randomAnswer';

/** What is read of a seat's view (the JSON of `/api/player` — `PlayerViewModel`). */
export type SeatView = Pick<PlayerViewModel, 'thisPlayer' | 'waitingFor'> & {
  game: Pick<PlayerViewModel['game'], 'gameOptions' | 'generation'>,
};

type ManifestCard = Pick<ClientCard, 'name' | 'tags' | 'startingMegaCredits' | 'cardCost'>;
const MANIFEST: ReadonlyMap<CardName, ManifestCard> = new Map((CARDS_JSON as unknown as ReadonlyArray<ManifestCard>).map((card) => [card.name, card]));

export function wireSeatFacts(view: SeatView): SeatFacts {
  const seat = view.thisPlayer;
  const facts: SeatFacts = {
    holdings: () => getSpendablePaymentAmounts(seat),
    worth: (resource, options) => paymentOptionsAllowResource(options, resource) ? rateFor(resource, seat, options) : 0,
    waysToPay: (model, card) => card.standardProjectCanPayWith !== undefined ?
      buildStandardProjectPaymentOptions(model.paymentOptions, card) :
      projectCardPaymentOptions(MANIFEST.get(card.name)?.tags ?? [], model.paymentOptions, seat.lastCardPlayed),
    hydroPools: () => {
      const works = seat.tableau.some((card) => card.name === CardName.DELTA_WORKS);
      return {energy: seat.energy, steel: works ? seat.steel : 0, cardSteel: works ? getSpendablePaymentAmounts(seat).floodgateSteel : 0};
    },
    openingLimit: (model, responses) => {
      if (view.game.gameOptions.campaign !== undefined) {
        return undefined;
      }
      // (The two titles are SHARED CONTRACT constants the server sets and every client reads, and this is the server's
      // own JSON: no page has translated it.)
      const picked = responses[model.options.findIndex((part) => part.title === SELECT_CORPORATION_TITLE)];
      const part = model.options.findIndex((option) => option.title === SELECT_PROJECTS_TITLE);
      const corporation = picked?.type === 'card' ? MANIFEST.get(picked.cards[0]) : undefined;
      if (part < 0 || corporation === undefined) {
        return undefined;
      }
      const price = corporation.cardCost ?? seat.cardCost;
      return {part, cards: price <= 0 ? Number.POSITIVE_INFINITY : Math.floor((corporation.startingMegaCredits ?? 0) / price)};
    },
    // (Every fact above is the seat's or the model's own: the same at any node of the question.)
    at: () => facts,
  };
  return facts;
}
