import {noteHydroOfferSent} from '@/client/console/hydroFlow/consoleHydroFlow';
import {announceSubmitTicket, SubmitSettle} from '@/client/console/transport/submitTicket';

/**
 * THE SHELL'S HALF OF AN OFFER'S ANSWER (`hydroController.submitHydroBonus` / `submitHydroCardAdvance`): the offer is
 * said SENT by its question, and the submit is made in the same task. `end` — how that submit ended.
 */
export function sendHydroOffer(question: number | undefined, id = 'submit#1'): {end(status: SubmitSettle['status']): Promise<void>} {
  let settle: (value: SubmitSettle) => void = () => {};
  const settled = new Promise<SubmitSettle>((resolve) => {
    settle = resolve;
  });
  noteHydroOfferSent(question);
  announceSubmitTicket({accepted: true, id, settled});
  return {
    end: async (status) => {
      settle({id, status});
      for (let i = 0; i < 4; i++) {
        await Promise.resolve();
      }
    },
  };
}
