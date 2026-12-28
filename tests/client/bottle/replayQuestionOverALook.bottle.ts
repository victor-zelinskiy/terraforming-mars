/*
 * A QUESTION THE LOOK DID NOT CAUSE — the pilot's game 315113 (2026-12-28). The player stood in the list of card actions; the seat played Market Manipulation on
 * another device, and its second question — which colony's track goes down — reached this page. The list «hosts always», so the colonies were pushed INTO it as a
 * step of an action nobody had taken: the list publishes no place for a step, the colonies rendered nowhere, no button was lit, and fifteen seconds later the wait
 * for the place ended on its ceiling. The game stood until the arbiter took it apart.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';
import {Payment} from '@/common/inputs/Payment';

type Option = {type: string, title?: string | {message?: string}, cards?: Array<{name: string, calculatedCost?: number}>};
type SeatModel = {waitingFor?: {type: string, options?: Array<Option>, coloniesModel?: Array<{name: string}>}, cardsInHand: Array<{name: string}>};
type EditedSeat = {color: string, cardsInHand: Array<string>, megaCredits: number};
const titleOf = (option: Option): string => (typeof option.title === 'string' ? option.title : option.title?.message) ?? '';

describe('A QUESTION THE LOOK DID NOT CAUSE (the pilot\'s game 315113)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  const server = bottleServer();
  afterEach(async () => disposeLiveBottle());
  const modelOf = async (seat: string): Promise<SeatModel> => JSON.parse((await server.request('GET', `/api/player?id=${seat}`)).body) as SeatModel;
  const optionOf = async (seat: string, title: RegExp): Promise<number> => {
    const options = (await modelOf(seat)).waitingFor?.options ?? [];
    const index = options.findIndex((option) => title.test(titleOf(option)));
    expect(index, `the seat's menu offers «${title.source}» — ${options.map(titleOf).join(' | ')}`).to.be.at.least(0);
    return index;
  };
  const where = (live: ConsoleBottle): string => `${live.frames().join(' > ') || 'the board'} · «${live.bar()}» · asked ${live.view()?.waitingFor?.type ?? 'nothing'}`;

  it('Market Manipulation played on another device while the list of actions is read: the colonies stand on their own, and the question is answered', async () => {
    const table = await server.bootFixture('titan-floaters-foreign', (game) => {
      const seat = game.players[0] as unknown as EditedSeat;
      seat.cardsInHand = [CardName.MARKET_MANIPULATION, ...seat.cardsInHand];
      seat.megaCredits = 60;
    });
    const [viewer, rival] = table.seats.map((seat) => seat.id);
    const hand = (await modelOf(rival)).cardsInHand;
    expect((await server.answerAs(rival, {type: 'or', index: await optionOf(rival, /^Sell patents$/), response: {type: 'card', cards: [hand[0].name as CardName]}})).status).to.equal(200);
    expect((await server.answerAs(rival, {type: 'or', index: await optionOf(rival, /^End Turn$/), response: {type: 'option'}})).status).to.equal(200);
    const live = await bootBottle(table);
    await live.advance(6_000);
    const log = [where(live)];
    await live.press('Period');
    await live.advance(600);
    await live.press('ArrowUp');
    await live.advance(2_000);
    log.push(where(live));
    expect(live.frames(), 'the list of actions is read').to.deep.equal(['card-actions:browse']);

    const at = await optionOf(viewer, /^Play project card$/);
    const cost = (await modelOf(viewer)).waitingFor?.options?.[at].cards?.find((c) => c.name === CardName.MARKET_MANIPULATION)?.calculatedCost ?? 0;
    expect((await server.answerAs(viewer, {type: 'or', index: at, response: {type: 'projectCard', card: CardName.MARKET_MANIPULATION, payment: Payment.of({megacredits: cost})}})).status,
      'the other device plays the card').to.equal(200);
    await live.advance(300);
    log.push(where(live));
    expect((await server.answerAs(viewer, {type: 'colony', colonyName: ColonyName.LUNA})).status, '…and answers its first question').to.equal(200);
    for (let i = 0; i < 20; i++) {
      await live.advance(1_000);
      if (where(live) !== log.at(-1)) {
        log.push(where(live));
      }
    }
    const asked = server.seatTruth(viewer).promptId;
    expect(server.seatTruth(viewer).waitingFor, `the premise: the second question stands — ${log.join(' ¦ ')}`).to.equal('colony');
    for (let i = 0; i < 8 && server.seatTruth(viewer).promptId === asked; i++) {
      await live.press('Enter');
      await live.advance(1_500);
      log.push(where(live));
    }
    expect(server.seatTruth(viewer).promptId, `the question is answered on this page — ${log.join(' ¦ ')}`).to.not.equal(asked);
    await live.advance(8_000);
    expect(live.lines().filter((line) => /\[wait-graph\]|\[invariant\]|\[liveness\]|misserved|foreground-watchdog/.test(line)).map((line) => line.slice(0, 200)), log.join(' ¦ ')).to.deep.equal([]);
  });
});
