import {expect} from 'chai';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {fetchPreview, PREVIEW_AGAIN_MS, PREVIEW_SILENCE_MS} from '@/client/utils/previewFetch';

/*
 * A PREVIEW THAT FAILED IS ASKED AGAIN (`previewFetch.ts`): a hiccup of the wire is no word about the subject. A refusal is one, and is final.
 */
describe('the one preview fetch', () => {
  type Answer = {status: number, body?: string} | 'cut' | 'silent';
  let clock: ManualFlowClock;
  let asked: Array<AbortSignal | undefined>;
  let answers: Array<Answer>;
  let realFetch: typeof fetch;
  const settle = async (): Promise<void> => {
    for (let i = 0; i < 12; i++) {
      await Promise.resolve();
    }
  };
  /** Run the clock until the preview is settled; how long it took. */
  async function run<T>(promise: Promise<T>, maxMs = 60_000): Promise<{got: T | undefined, ms: number, done: boolean}> {
    let done = false;
    let got: T | undefined;
    void promise.then((value) => {
      done = true;
      got = value;
    });
    await settle();
    let ms = 0;
    for (; ms < maxMs && !done; ms += 100) {
      clock.advance(100);
      await settle();
    }
    return {got, ms, done};
  }

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    asked = [];
    answers = [];
    realFetch = globalThis.fetch;
    globalThis.fetch = ((_url: string, init?: {signal?: AbortSignal}) => {
      asked.push(init?.signal);
      const answer = answers.shift() ?? 'cut';
      if (answer === 'silent') {
        return new Promise(() => {});
      }
      if (answer === 'cut') {
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      return Promise.resolve({ok: answer.status >= 200 && answer.status < 300, status: answer.status, json: () => Promise.resolve().then(() => JSON.parse(answer.body ?? ''))});
    }) as unknown as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    setFlowClock(undefined);
  });

  it('an answer is an answer, at once', async () => {
    answers = [{status: 200, body: '{"n": 1}'}];
    expect(await run(fetchPreview<{n: number}>('/p'))).to.deep.equal({got: {n: 1}, ms: 0, done: true});
    expect(asked).to.have.length(1);
  });

  for (const [what, first] of [['the network cut it', 'cut'], ['a 500', {status: 500, body: 'oops'}], ['a body that does not parse', {status: 200, body: '{"this is not'}]] as const) {
    it(`${what}: asked again, and nobody hears of it`, async () => {
      answers = [first, {status: 200, body: '{"n": 2}'}];
      const {got, ms} = await run(fetchPreview<{n: number}>('/p'));
      expect(got).to.deep.equal({n: 2});
      expect(ms).to.equal(PREVIEW_AGAIN_MS[0]);
      expect(asked).to.have.length(2);
    });
  }

  it('a SILENCE is a failure past its bound: the request is cut, and asked again', async () => {
    answers = ['silent', {status: 200, body: '{"n": 3}'}];
    const {got, ms} = await run(fetchPreview<{n: number}>('/p'));
    expect(got).to.deep.equal({n: 3});
    expect(ms).to.equal(PREVIEW_SILENCE_MS + PREVIEW_AGAIN_MS[0]);
    expect(asked[0]?.aborted).to.equal(true);
  });

  it('«nothing to preview» and a refusal are the server\'s word: never asked twice', async () => {
    for (const status of [204, 400, 404]) {
      asked = [];
      answers = [{status, body: '{}'}];
      expect(await run(fetchPreview('/p'))).to.deep.equal({got: undefined, ms: 0, done: true});
      expect(asked, String(status)).to.have.length(1);
    }
  });

  it('failed to the end: undefined, never a throw — and no fourth time', async () => {
    const {got, done} = await run(fetchPreview('/p'));
    expect({got, done, times: asked.length}).to.deep.equal({got: undefined, done: true, times: 1 + PREVIEW_AGAIN_MS.length});
  });

  it('the caller\'s abort ends it: the request in the air is cut, and nothing is asked after it', async () => {
    const mine = new AbortController();
    answers = ['silent'];
    const promise = fetchPreview('/p', {signal: mine.signal});
    await settle();
    mine.abort();
    expect(asked[0]?.aborted, 'the abort reaches the request').to.equal(true);
    // AT ONCE (CI 52026565318): it sat out the pause of an «ask again», and kept its place among the four the action store allows itself.
    const {got, done, ms} = await run(promise);
    expect({got, done, ms, times: asked.length}).to.deep.equal({got: undefined, done: true, ms: 0, times: 1});
  });

  it('…and between two askings: the pause is over with it', async () => {
    const mine = new AbortController();
    answers = [{status: 500, body: '{}'}];
    const promise = fetchPreview('/p', {signal: mine.signal});
    await settle();
    mine.abort();
    const {got, done, ms} = await run(promise);
    expect({got, done, ms, times: asked.length}).to.deep.equal({got: undefined, done: true, ms: 0, times: 1});
  });
});
