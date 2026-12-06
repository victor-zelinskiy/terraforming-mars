import {expect} from 'chai';
import {campaignState, refreshCampaign, resetCampaignState} from '@/client/console/campaign/campaignState';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import type {CampaignId} from '@/common/Types';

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
});
