/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE START's OWN PAYOUTS — the compensation of the held tenders and the campaign's bonus, each a flight of M€ off its plate into
 * the rail. The start scene asks for them; the stories are declared here, once for the page and not once for every mount.
 */
import type {ResourceTransferRun} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {FlightStage, runToldTransfers} from '@/client/console/resourceTransfer/toldTransfers';
import {declareStory} from '@/client/console/story/storyBook';

const START_COMPENSATION_STORY = declareStory('token:start-compensation', {
  says: 'the held tenders are cashed: M€ leave the certificate (or the compensation\'s plate) for the rail',
  witness: 'touchdown',
  measured: true,
});
const CAMPAIGN_BONUS_STORY = declareStory('token:campaign-bonus', {
  says: 'the campaign\'s bonus is paid: M€ leave its plate for the rail',
  witness: 'touchdown',
  measured: true,
});

export function flyStartCompensation(subject: string, run: ResourceTransferRun, stage?: FlightStage): Promise<void> {
  return runToldTransfers(START_COMPENSATION_STORY, subject, run, stage);
}

export function flyCampaignBonus(subject: string, run: ResourceTransferRun): Promise<void> {
  return runToldTransfers(CAMPAIGN_BONUS_STORY, subject, run);
}
