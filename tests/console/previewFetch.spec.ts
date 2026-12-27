import {expect} from 'chai';
import {fetchPreview, forgetLostPreviews, PREVIEW_AGAIN_MS, PREVIEW_BACK_MS, previewLost, previewsAskedAgain, previewServerAnswers} from '@/client/utils/previewFetch';
import {previewStateVersion} from '@/client/console/gameStateVersion';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';

/**
 * THE ONE READ-ONLY PREVIEW FETCH — the client half of the preview family's
 * answer contract (`src/server/server/responses.ts` § noPreview).
 *
 * The case that matters is 204: `Response.ok` is TRUE for it, so the idiom this
 * helper replaced (`r.ok ? r.json() : undefined`, copied at six call sites)
 * would call `.json()` on an empty body and reach `undefined` by way of a
 * thrown exception. Right answer, wrong road — and invisible to a reader. Here
 * it must be a decision, so the spec asserts that `json()` is never even
 * called.
 */
type StubResponse = {
  ok: boolean,
  status: number,
  json: () => Promise<unknown>,
};

describe('fetchPreview', () => {
  const realFetch = globalThis.fetch;
  let jsonCalls = 0;

  function stub(response: StubResponse | Error): void {
    jsonCalls = 0;
    (globalThis as {fetch: unknown}).fetch = () => {
      return response instanceof Error ? Promise.reject(response) : Promise.resolve(response);
    };
  }

  function answer(status: number, body: unknown): StubResponse {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: () => {
        jsonCalls++;
        return Promise.resolve(body);
      },
    };
  }

  afterEach(() => {
    (globalThis as {fetch: unknown}).fetch = realFetch;
  });

  it('200 → the parsed body', async () => {
    stub(answer(200, {card: 'Aridor'}));
    expect(await fetchPreview<{card: string}>('/api/corp-first-action-preview')).deep.eq({card: 'Aridor'});
    expect(jsonCalls).eq(1);
  });

  it('204 → undefined, and the empty body is never parsed', async () => {
    stub(answer(204, undefined));
    expect(await fetchPreview('/api/corp-first-action-preview')).is.undefined;
    expect(jsonCalls, '`.json()` on a 204 body is a throw waiting to happen').eq(0);
  });

  it('404 → undefined (a genuine failure degrades the same way)', async () => {
    stub(answer(404, undefined));
    expect(await fetchPreview('/api/corp-first-action-preview')).is.undefined;
    expect(jsonCalls).eq(0);
  });

  it('a network error / abort resolves rather than rejecting', async () => {
    stub(new Error('aborted'));
    // A preview is an enrichment: no consumer may be blocked by one, so this
    // must never reject — several call sites deliberately have no `.catch`.
    expect(await fetchPreview('/api/action-preview')).is.undefined;
  });

  it('an abort of the caller\'s ends the request, and it is not asked again (the action store aborts stale requests)', async () => {
    // (The request carries a signal of its own — a silence is cut too — and the caller's abort reaches it.)
    let asked = 0;
    let onTheWire: AbortSignal | undefined;
    (globalThis as {fetch: unknown}).fetch = (_url: string, init: {signal: AbortSignal}) => new Promise((_, reject) => {
      asked++;
      onTheWire = init.signal;
      init.signal.addEventListener('abort', () => reject(new Error('aborted')));
    });
    const controller = new AbortController();
    const preview = fetchPreview('/api/action-preview', {signal: controller.signal});
    expect(onTheWire?.aborted).eq(false);
    controller.abort();
    expect(await preview).is.undefined;
    expect({aborted: onTheWire?.aborted, asked}).deep.eq({aborted: true, asked: 1});
  });

  it('degrades where there is no fetch at all (JSDOM / a headless host)', async () => {
    (globalThis as {fetch: unknown}).fetch = undefined;
    expect(await fetchPreview('/api/action-preview')).is.undefined;
  });

  it('lost with the network: when a server answers again, the version every preview is kept under moves — once, whoever answers, whatever it says', async () => {
    forgetLostPreviews(); // (…the lookers of the tests before it, on the real clock)
    const clock = createManualClock();
    const previous = setFlowClock(clock);
    const pass = async (ms: number): Promise<void> => {
      for (let left = ms; left > 0; left -= 100) {
        clock.advance(100);
        for (let i = 0; i < 12; i++) {
          await Promise.resolve();
        }
      }
    };
    try {
      const view = {id: 'p-1', game: {gameAge: 7, undoCount: 0}};
      const before = {again: previewsAskedAgain.value, version: previewStateVersion(view)};
      let asked = 0;
      let network = false;
      (globalThis as {fetch: unknown}).fetch = () => {
        asked++;
        return network ? Promise.resolve(answer(204, undefined)) : Promise.reject(new TypeError('Failed to fetch'));
      };
      let told = 0;
      void fetchPreview('/api/play-preview?card=1').then(() => told++);
      void fetchPreview('/api/play-preview?card=2').then(() => told++);
      await pass(PREVIEW_AGAIN_MS.reduce((sum, ms) => sum + ms, 0) + 300);
      expect(told, 'nobody is kept waiting for it').eq(2);
      expect(previewStateVersion(view)).eq(before.version);
      const lost = asked;
      await pass(PREVIEW_BACK_MS[0] + 200);
      expect(asked - lost, 'one looker for them all').eq(1);
      expect(previewsAskedAgain.value, 'still nobody').eq(before.again);
      network = true;
      await pass(PREVIEW_BACK_MS[1] + 200);
      expect(previewsAskedAgain.value).eq(before.again + 1);
      expect(previewStateVersion(view), 'the same state, another asking').not.eq(before.version);
      const answered = asked;
      await pass(60_000);
      expect({asked, again: previewsAskedAgain.value}, 'and it looks no more').deep.eq({asked: answered, again: before.again + 1});
    } finally {
      setFlowClock(previous);
    }
  });

  it('…and AT ONCE when the page\'s own looks found the server first; with nothing lost it moves nothing', async () => {
    forgetLostPreviews();
    const clock = createManualClock();
    const previous = setFlowClock(clock);
    const pass = async (ms: number): Promise<void> => {
      for (let left = ms; left > 0; left -= 100) {
        clock.advance(100);
        for (let i = 0; i < 12; i++) {
          await Promise.resolve();
        }
      }
    };
    try {
      const url = '/api/play-preview?card=3';
      let asked = 0;
      let network = false;
      (globalThis as {fetch: unknown}).fetch = () => {
        asked++;
        return network ? Promise.resolve(answer(204, undefined)) : Promise.reject(new TypeError('Failed to fetch'));
      };
      const before = previewsAskedAgain.value;
      previewServerAnswers();
      expect(previewsAskedAgain.value, 'nothing was lost').eq(before);
      void fetchPreview(url);
      await pass(PREVIEW_AGAIN_MS.reduce((sum, ms) => sum + ms, 0) + 300);
      expect(previewLost(url), '«undefined» of a lost one is no word of the server\'s').eq(true);
      network = true;
      previewServerAnswers();
      expect({again: previewsAskedAgain.value, lost: previewLost(url)}).deep.eq({again: before + 1, lost: false});
      const answered = asked;
      await pass(60_000);
      expect({asked, again: previewsAskedAgain.value}, 'the looker went with it').deep.eq({asked: answered, again: before + 1});
      await fetchPreview(url);
      expect(previewLost(url), 'and «no preview» IS one').eq(false);
    } finally {
      setFlowClock(previous);
    }
  });
});
