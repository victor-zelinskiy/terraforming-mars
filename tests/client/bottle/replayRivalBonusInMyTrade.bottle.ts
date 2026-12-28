/*
 * A RIVAL'S BONUS IS NOT MY TRADE'S — the pilot's game 314035 (2026-12-28). The player trades with Callisto as the last action of the turn; the rival trades
 * with Titan at once, where the player has a settlement: a floater to place. The finished trade's page was still closing, and it took the new question for a
 * step of itself: «Colonies › Callisto» lost its Callisto and became a bare «Colonies» with somebody else's bonus in it.
 *
 * Every arrival of the rival's trade over the closing page is walked: before the track has gone back, while it goes, and in the pause after it.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import type {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';

type Option = {title?: string | {message?: string}};
type SeatModel = {waitingFor?: {options?: Array<Option>}, cardsInHand: Array<{name: string}>};
const titleOf = (option: Option): string => (typeof option.title === 'string' ? option.title : option.title?.message) ?? '';

describe('A RIVAL\'S BONUS IS NOT MY TRADE\'S (the pilot\'s game 314035)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  const server = bottleServer();

  beforeEach(() => {
    restoreRandom = server.seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  const modelOf = async (seat: string): Promise<SeatModel> => JSON.parse((await server.request('GET', `/api/player?id=${seat}`)).body) as SeatModel;
  const optionOf = async (seat: string, title: RegExp): Promise<number> => {
    const index = ((await modelOf(seat)).waitingFor?.options ?? []).findIndex((option) => title.test(titleOf(option)));
    expect(index, `the seat's menu offers «${title.source}»`).to.be.at.least(0);
    return index;
  };
  const crumb = (): string => (document.querySelector('.con-wshead')?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const focused = (): string => document.querySelector('.con-coltile--focused [data-colony-trade-source]')?.getAttribute('data-colony-trade-source') ?? '';
  const where = (live: ConsoleBottle): string => `${live.frames().join(' > ') || 'the board'}${document.querySelector('.con-mandatory') === null ? '' : ' [plate]'} · «${crumb()}» · «${live.bar()}» · asked ${live.view()?.waitingFor?.type ?? 'nothing'}`;

  /** The turn is the viewer's last action; «Колонии» stand open on Callisto's trade, the next A commits it. */
  async function beforeMyTrade(): Promise<{live: ConsoleBottle, viewer: string, rival: string}> {
    const table = await server.bootFixture('titan-floaters-foreign');
    const [viewer, rival] = table.seats.map((seat) => seat.id);
    const sell = async (seat: string): Promise<void> => {
      const hand = (await modelOf(seat)).cardsInHand;
      expect((await server.answerAs(seat, {type: 'or', index: await optionOf(seat, /^Sell patents$/), response: {type: 'card', cards: [hand[0].name as CardName]}})).status).to.equal(200);
    };
    await sell(rival);
    expect((await server.answerAs(rival, {type: 'or', index: await optionOf(rival, /^End Turn$/), response: {type: 'option'}})).status).to.equal(200);
    await sell(viewer);
    const live = await bootBottle(table);
    await live.advance(6_000);
    expect(live.view()?.waitingFor?.type, `the viewer's last action — ${where(live)}`).to.equal('or');
    await live.press('Period');
    await live.advance(600);
    await live.press('ArrowRight');
    await live.advance(1_800);
    for (let i = 0; i < 8 && focused() !== ColonyName.CALLISTO; i++) {
      await live.press(i % 4 === 3 ? 'ArrowDown' : 'ArrowRight');
      await live.advance(300);
    }
    expect(focused(), `the cursor stands on Callisto — ${where(live)}`).to.equal(ColonyName.CALLISTO);
    await live.press('Enter');
    await live.advance(2_000);
    return {live, viewer, rival};
  }

  const rivalTradesTitan = async (rival: string): Promise<void> => {
    expect((await server.answerAs(rival, {type: 'or', index: await optionOf(rival, /^Trade with a colony tile$/),
      response: {type: 'and', responses: [{type: 'or', index: 0, response: {type: 'option'}}, {type: 'colony', colonyName: ColonyName.TITAN}]}})).status).to.equal(200);
  };
  /** Ten looks a second for `seconds`; every change of the screen, in words. */
  const watch = async (live: ConsoleBottle, seconds: number, log: Array<string>): Promise<void> => {
    for (let i = 0; i < seconds * 10; i++) {
      await live.advance(100);
      const now = where(live);
      if (now !== log.at(-1)?.replace(/^\d+: /, '')) {
        log.push(`${i * 100}: ${now}`);
      }
    }
  };
  const answer = async (live: ConsoleBottle, viewer: string, log: Array<string>): Promise<void> => {
    const asked = server.seatTruth(viewer).promptId;
    for (let i = 0; i < 20 && server.seatTruth(viewer).promptId === asked; i++) {
      await live.press('Enter');
      await live.advance(500);
    }
    expect(server.seatTruth(viewer).promptId, `the floater is placed — ${log.join(' ¦ ')} · ${where(live)}`).to.not.equal(asked);
    await live.advance(8_000);
  };
  const broken = (live: ConsoleBottle): Array<string> => live.lines().filter((line) => /\[invariant\]|\[workspace-stall\]|\[liveness\]|foreground-watchdog/.test(line));

  // Before the track has gone back; in the read pause after it; once the page has left.
  for (const after of [0, 2_800, 3_600] as const) {
    it(`the rival trades ${after} ms after my trade is answered: my page ends as it would have, and the pick is asked on its own`, async () => {
      const {live, viewer, rival} = await beforeMyTrade();
      const log: Array<string> = [];
      // (X is the stage's own confirm, by its bar.)
      for (let i = 0; i < 4 && server.seatTruth(viewer).waitingFor === 'or'; i++) {
        await live.press(/Confirm trade/.test(live.bar()) ? 'KeyX' : 'Enter');
        await live.advance(300);
      }
      log.push(where(live));
      expect(server.seatTruth(viewer).waitingFor, `my trade is made and the turn is the rival's — ${log.join(' ¦ ')}`).to.equal(undefined);
      await live.advance(after);
      await rivalTradesTitan(rival);
      await watch(live, 9, log);
      expect({frames: live.frames(), asked: live.view()?.waitingFor?.type}, `my trade's page has left, the pick stands — ${log.join(' ¦ ')}`).to.deep.equal({frames: [], asked: 'card'});
      expect(live.bar(), log.join(' ¦ ')).to.match(/Card target/);
      expect(log.filter((line) => /colonies:/.test(line) && !/Callisto/.test(line)), `no page of mine lost its colony — ${log.join(' ¦ ')}`).to.deep.equal([]);
      await answer(live, viewer, log);
      expect(live.frames(), `nothing is left standing — ${where(live)}`).to.deep.equal([]);
      expect(broken(live), log.join(' ¦ ')).to.deep.equal([]);
    });
  }

  it('the player READS another colony when the rival trades: the bonus is answered on the page of the colony that pays it, and the overview is theirs again', async () => {
    const table = await server.bootFixture('titan-floaters-foreign');
    const [viewer, rival] = table.seats.map((seat) => seat.id);
    const live = await bootBottle(table);
    await live.advance(5_000);
    await live.press('Period');
    await live.advance(600);
    await live.press('ArrowRight');
    await live.advance(1_800);
    for (let i = 0; i < 8 && focused() !== ColonyName.CALLISTO; i++) {
      await live.press(i % 4 === 3 ? 'ArrowDown' : 'ArrowRight');
      await live.advance(300);
    }
    await live.press('Enter');
    await live.advance(2_000);
    const log = [where(live)];
    expect(crumb(), `Callisto's dossier is read — ${log[0]}`).to.match(/Callisto/);
    await rivalTradesTitan(rival);
    await watch(live, 9, log);
    expect(crumb(), log.join(' ¦ ')).to.match(/^Colonies›Titan/);
    expect(live.bar(), log.join(' ¦ ')).to.match(/Card target/);
    await answer(live, viewer, log);
    expect(live.frames(), `the look is the player's again — ${where(live)}`).to.deep.equal(['colonies:browse']);
    expect(broken(live), log.join(' ¦ ')).to.deep.equal([]);
  });
});
