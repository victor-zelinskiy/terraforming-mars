import {expect} from 'chai';
import {
  campaignState, launchCampaignMission, refreshCampaign, resetCampaignState, submitCampaignBid, submitCampaignCarryover, submitCampaignTender,
} from '@/client/console/campaign/campaignState';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import type {CampaignId, PlayerId} from '@/common/Types';
import type {CampaignModel} from '@/common/campaign/CampaignModel';

/*
 * THE CAMPAIGN's OWN ANSWER IS BOUNDED (FREEZE ZERO, stage 3 — the census of waits: `campaignState.rearmPoll`, read as
 * unbounded by the worklist's second reading). The poll floor re-arms only when the refresh ends
 * (`refreshCampaign().finally`), and the campaign's fetch had no abort: a server that hears the ask and never answers
 * held the floor for the life of the page — the twin of the campaigns list cured in wave 1. The kernel's clock is manual.
 */
async function flushPromises(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await Promise.resolve();
  }
}

describe('the campaign\'s own answer is bounded — a server that never answers lets the refresh go (stage 3)', () => {
  const fetchWas = (globalThis as {fetch?: unknown}).fetch;

  afterEach(() => {
    (globalThis as {fetch?: unknown}).fetch = fetchWas;
    resetCampaignState();
    setFlowClock(undefined);
  });

  it('the refresh lets go at its budget, said as a failure (the lobby rule: rows kept) — and the next refresh asks again', async () => {
    const clock = createManualClock(0);
    setFlowClock(clock);
    let asked = 0;
    (globalThis as {fetch?: unknown}).fetch = (_url: string, init?: {signal?: AbortSignal}) => {
      asked++;
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('the ask was abandoned'), {name: 'AbortError'})));
      });
    };
    campaignState.id = 'cmp-spec' as CampaignId;
    let done = false;
    void refreshCampaign().then(() => {
      done = true;
    });
    await flushPromises();
    expect([done, campaignState.status], 'the answer is on its way').deep.eq([false, 'loading']);
    clock.advance(60_000);
    await flushPromises();
    expect(done, 'the refresh let go — the poll floor behind it can re-arm').eq(true);
    expect(campaignState.status, 'nothing to show yet — said as an error, never a silent «loading»').eq('error');
    void refreshCampaign();
    await flushPromises();
    expect(asked, 'the next refresh asks the server again').eq(2);
    // (…and that ask lets go too — no flight is left standing for whatever runs next.)
    clock.advance(60_000);
    await flushPromises();
  });

  /*
   * …AND SO ARE THE SEAT'S OWN ANSWERS (2026-12-29): a bid, a tender, a carryover, a launch. Each holds the screen while it is on the wire — «Executing…»,
   * B included — and a host that took the request and went held it for good.
   */
  it('a bid, a tender, a carryover and a launch let go at their bound, and say what they say of a lost request', async () => {
    const clock = createManualClock(0);
    setFlowClock(clock);
    (globalThis as {fetch?: unknown}).fetch = (_url: string, init?: {signal?: AbortSignal}) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('signal is aborted without reason'), {name: 'AbortError'})));
    });
    const seat = 'p-spec' as PlayerId;
    campaignState.id = 'cmp-spec' as CampaignId;
    campaignState.model = {rev: 1, bidding: {sourceSlot: 0}, carryover: {sourceSlot: 0}, missions: [{yourPlayerId: seat}]} as unknown as CampaignModel;
    const asks: ReadonlyArray<[string, () => Promise<unknown>, () => boolean, string]> = [
      ['bid', () => submitCampaignBid('a'), () => campaignState.submittingBid, 'Could not submit the pick. Please try again.'],
      ['tender', () => submitCampaignTender('a'), () => campaignState.submittingTender, 'Could not execute the tender. Please try again.'],
      ['carryover', () => submitCampaignCarryover(seat, []), () => campaignState.submittingCarryover, 'Could not save the project selection. Please try again.'],
      ['launch', () => launchCampaignMission(), () => campaignState.launching, 'Could not launch the mission. Please try again.'],
    ];
    for (const [what, ask, held, says] of asks) {
      let answer: unknown = 'on the wire';
      void ask().then((value) => {
        answer = value;
      });
      await flushPromises();
      expect([answer, held()], `${what}: the screen waits`).to.deep.equal(['on the wire', true]);
      clock.advance(31_000);
      await flushPromises();
      expect([answer === 'on the wire', held(), campaignState.error], `${what}: and is let go`).to.deep.equal([false, false, says]);
    }
  });
});
