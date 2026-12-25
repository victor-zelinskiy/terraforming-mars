import {expect} from 'chai';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {CREATE_REQUEST_BOUND_MS, postCreation} from '@/client/components/create/premium/createRequest';
import {submitPremiumCreateGame} from '@/client/components/create/premium/submitCreateGame';
import {submitPremiumCreateCampaign} from '@/client/components/create/premium/submitCampaign';
import {createGameState} from '@/client/components/create/premium/createGameState';

/*
 * THE CREATOR IS NEVER LEFT WITHOUT A WAY OUT (FREEZE ZERO, stage 3). While `creating` stands the creator swallows every
 * press, B included; a server that took the request and never answered left it standing until a reload.
 */
describe('the creator\'s request is bounded', () => {
  let clock: ManualFlowClock;
  let restore: () => void;
  const realFetch = globalThis.fetch;
  beforeEach(() => {
    clock = createManualClock();
    const previous = setFlowClock(clock);
    restore = () => setFlowClock(previous);
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    restore();
    createGameState.creating = false;
    createGameState.error = '';
  });
  /** A server that takes the request and says nothing: the fetch ends only when it is cut. */
  const silence = () => {
    globalThis.fetch = ((_url: string, init?: Parameters<typeof fetch>[1]) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')));
    })) as typeof fetch;
  };

  for (const [what, submit] of [['a game', submitPremiumCreateGame], ['a campaign', submitPremiumCreateCampaign]] as const) {
    it(`${what}: a server that never answers gives the creator back at the bound, with the retry line`, async () => {
      silence();
      const submitted = submit();
      expect(createGameState.creating).is.true;
      await clock.advance(CREATE_REQUEST_BOUND_MS - 1);
      expect(createGameState.creating, 'its time is not over').is.true;
      await clock.advance(1);
      expect(await submitted).is.false;
      expect(createGameState.creating, 'the presses are taken again').is.false;
      expect(createGameState.error, 'said in the player\'s words, never the browser\'s').to.contain('Please try again');
    });
  }

  it('an answer in time is read whole, and its bound goes with it', async () => {
    globalThis.fetch = (async () => ({ok: false, text: async () => 'no such map'})) as unknown as typeof fetch;
    expect(await postCreation('/x', '{}')).deep.eq({ok: false, text: 'no such map'});
    await clock.advance(CREATE_REQUEST_BOUND_MS * 2);
  });
});
