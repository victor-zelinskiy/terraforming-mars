import {expect} from 'chai';
import {loadBootTranslations} from '@/client/bootTranslations';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';

/*
 * THE PRODUCT BOOTS IN ITS LANGUAGE — OR SAYS, AS A DEFECT, THAT IT DID NOT (FREEZE ZERO, stage M ⑩ — audit A30).
 *
 * The locale file is one fetch at boot; a failure used to be a plain `console.warn` and a page that went on in
 * English — a line no gate counted. 18 whole games of a count on the box were played that way (a worktree with no
 * generated `assets/locales`): the pilot, whose rules read Russian words, played past every screen, and the count was
 * void without one red. In a player's hands the same line is a whole evening in the wrong language.
 */
describe('bootTranslations — the locale at boot', () => {
  let said: Array<string>;
  let realWarn: typeof console.warn;

  beforeEach(() => {
    said = [];
    realWarn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
  });
  afterEach(() => {
    console.warn = realWarn;
  });

  const ok = (body: unknown) => ({ok: true, status: 200, json: async () => body});
  const noWait = async () => {};

  it('the file is there: its table, and not a word', async () => {
    const asked: Array<string> = [];
    const table = await loadBootTranslations('ru', async (url) => {
      asked.push(url);
      return ok({'Pass': 'Пас'});
    }, noWait);
    expect(table).to.deep.eq({'Pass': 'Пас'});
    expect(asked).to.deep.eq(['assets/locales/ru.json']);
    expect(said).to.deep.eq([]);
  });

  it('a fetch that fails once is asked again — one lost request is not an evening in English', async () => {
    let calls = 0;
    const waits: Array<number> = [];
    const table = await loadBootTranslations('ru', async () => {
      calls++;
      if (calls === 1) {
        throw new TypeError('Failed to fetch');
      }
      return ok({'Pass': 'Пас'});
    }, async (ms) => {
      waits.push(ms);
    });
    expect(table).to.deep.eq({'Pass': 'Пас'});
    expect(calls).to.eq(2);
    expect(waits.length, 'it waited between the two').to.eq(1);
    expect(said, 'a retry that worked is nobody\'s defect').to.deep.eq([]);
  });

  it('the file is NOT there (404, every time): the page goes on in English and NAMES it — an invariant, in every build', async () => {
    let calls = 0;
    const table = await loadBootTranslations('ru', async () => {
      calls++;
      return {ok: false, status: 404, json: async () => ({})};
    }, noWait);
    expect(table, 'no table — the keys are the English text').to.eq(undefined);
    expect(calls, 'bounded: three tries').to.eq(3);
    expect(said.length, 'ONE line').to.eq(1);
    expect(said[0]).to.match(/^\[invariant\] boot:locale-missing — /);
    expect(said[0]).to.contain('ru');
    expect(said[0]).to.contain('404');
  });

  it('a body that is not JSON (an HTML error page served as 200) is the same defect', async () => {
    const table = await loadBootTranslations('ru', async () => ({
      ok: true, status: 200, json: async () => {
        throw new SyntaxError('Unexpected token < in JSON');
      },
    }), noWait);
    expect(table).to.eq(undefined);
    expect(said.length).to.eq(1);
    expect(said[0]).to.match(/^\[invariant\] boot:locale-missing — /);
  });

  it('…and a body that is JSON but no table of words (null, a list) is refused too', async () => {
    for (const body of [null, ['a'], 'ru']) {
      said = [];
      const table = await loadBootTranslations('ru', async () => ok(body), noWait);
      expect(table, JSON.stringify(body)).to.eq(undefined);
      expect(said.length).to.eq(1);
    }
  });

  it('a server that took the ask and never answered holds each try no longer than its bound: the page opens, and says it', async () => {
    const clock = createManualClock(0);
    setFlowClock(clock);
    try {
      let asked = 0;
      let table: unknown = 'the page waits';
      void loadBootTranslations('ru', (_url, signal) => {
        asked++;
        return new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(Object.assign(new Error('signal is aborted without reason'), {name: 'AbortError'})));
        });
      }, noWait).then((words) => {
        table = words;
      });
      for (let i = 0; i < 3; i++) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(table, `try ${i + 1}`).to.equal('the page waits');
        clock.advance(10_000);
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect({asked, table}).to.deep.equal({asked: 3, table: undefined});
    } finally {
      setFlowClock(undefined);
    }
  });
});
