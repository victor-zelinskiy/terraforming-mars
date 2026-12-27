/*
 * @console-shared LIVE — console native stands on this file.
 *
 * «КОМПЕНСАЦИЯ» — THE COMMITTEE BUYS THE UNEXECUTED TENDERS BACK, the last stage of a campaign's deployment. The certificates pay IN TURN:
 * each takes its stamp, its coin leaves from its own chip, and the next one waits for the touchdown.
 *
 * ONE PRESS, ONE ANSWER, SEVERAL COINS. The answer comes while the first coin is in the air and turns every tender «cashed» at once. The plate
 * read the tenders alone and left with it: the second certificate and the rest had nowhere to be born, and the rail had shown the whole sum
 * already. So the buyout is a run of its own, from the press to its last touchdown:
 *  · the plate STANDS on the run (`startBuyoutStands`), with the certificates it began with, and the start does not let go before it;
 *  · the rail HOLDS what has not landed yet (`holdBuyoutRows`, in the apply block of the answer) and lets it go coin by coin.
 * A press the server refused holds nothing: the tenders are still there, and so is the plate. A start the player sets aside is their cut.
 */
import {reactive} from 'vue';
import {TENDER_COMPENSATION_MC, TenderId} from '@/common/campaign/tenders';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {workspaceFrameParked} from '@/client/console/consoleWorkspaceStack';
import {
  beginPanelRewardHold, playersOwnScreen, registerRewardHoldKeeper, releasePanelRewardHold,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import type {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import type {FlightStage} from '@/client/console/resourceTransfer/toldTransfers';
import {sessionState} from '@/client/console/session/consoleSession';
import {flyStartCompensation} from '@/client/console/startPayoutFlights';

export type BuyoutCertificate = {readonly instance: string, readonly id: TenderId};

type BuyoutRun = {
  readonly certificates: ReadonlyArray<BuyoutCertificate>,
  /** Stamped: their coin has left, or is leaving. */
  cashing: Array<string>,
  /** Coins that have not touched the rail. */
  owed: number,
  /** …and how many of them the rail holds back (none before the answer). */
  held: number,
};

const state = reactive({run: undefined as BuyoutRun | undefined});

const coin = (): ResourceTransferSpec => ({channel: 'stock', resource: 'megacredits', amount: TENDER_COMPENSATION_MC});

/** The start's own plate: folded with the start, by the player. */
const PLATE: FlightStage = {
  coveredByPlayer: playersOwnScreen,
  takenDown: () => workspaceFrameParked('start') ? 'collapse' : undefined,
};

export function startBuyoutStands(): boolean {
  return state.run !== undefined;
}

/** The certificates the plate shows while they pay (`undefined` — no buyout stands). */
export function buyoutCertificates(): ReadonlyArray<BuyoutCertificate> | undefined {
  return state.run?.certificates;
}

export function buyoutCashing(instance: string): boolean {
  return state.run?.cashing.includes(instance) === true;
}

/** Coins land one by one, down to `owed`: the rail lets each go as it does. */
function landDownTo(run: BuyoutRun, owed: number): void {
  while (run.owed > owed) {
    run.owed--;
    if (run.held > run.owed) {
      run.held--;
      releasePanelRewardHold(coin());
    }
  }
}

/** The press of «Получить»: every certificate in turn. Resolves when the last coin has landed. */
export async function buyTendersOut(certificates: ReadonlyArray<BuyoutCertificate>): Promise<void> {
  if (certificates.length === 0) {
    return;
  }
  state.run = {certificates, cashing: [], owed: certificates.length, held: 0};
  const run = state.run;
  try {
    for (const [i, {instance}] of certificates.entries()) {
      if (state.run !== run) {
        return;
      }
      run.cashing.push(instance);
      const left = certificates.length - i - 1;
      await flyStartCompensation(instance, {
        specs: [coin()],
        source: {selectors: [`[data-buyout-card="${instance}"]`, '[data-tender-compensation]']},
        arrival: 'auto',
        onArrive: () => landDownTo(run, left),
      }, PLATE);
      landDownTo(run, left);
    }
  } finally {
    if (state.run === run) {
      resetStartBuyout();
    }
  }
}

/** The apply block: the answer that cashed the tenders — what is still in the air, or waits for its turn, is not on the rail yet. */
export function holdBuyoutRows(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): void {
  const run = state.run;
  if (run === undefined || run.held > 0) {
    return;
  }
  const statusIn = (view: PlayerViewModel | undefined, instance: string): string | undefined => view?.campaignTenders?.find((t) => t.instance === instance)?.status;
  const cashed = run.certificates.filter(({instance}) => statusIn(before, instance) === 'held' && statusIn(after, instance) === 'cashed');
  if (cashed.length !== run.certificates.length) {
    return;
  }
  run.held = run.owed;
  beginPanelRewardHold(Array.from({length: run.held}, coin));
}

export function resetStartBuyout(): void {
  const run = state.run;
  state.run = undefined;
  if (run !== undefined) {
    landDownTo(run, 0);
  }
}

// (A scene that drops every hold of the rail keeps this one: its coins are still to land.)
registerRewardHoldKeeper(() => Array.from({length: state.run?.held ?? 0}, coin));
sessionState('start-buyout', resetStartBuyout, 391);
