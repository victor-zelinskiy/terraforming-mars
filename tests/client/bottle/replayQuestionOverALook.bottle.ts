/*
 * A QUESTION THE LOOK DID NOT CAUSE — the pilot's game 315113 (2026-12-28). The player stood in the list of card actions; the seat played Market Manipulation on
 * another device, and its second question — which colony's track goes down — reached this page. The list «hosts always», so the colonies were pushed INTO it as a
 * step of an action nobody had taken: the list publishes no place for a step, the colonies rendered nowhere, no button was lit, and fifteen seconds later the wait
 * for the place ended on its ceiling. The game stood until the arbiter took it apart.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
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

  /*
   * …NOR ONE THE PLAYER HAS SENT NOTHING FROM (the monkey with a life elsewhere, 2026-12-28 — `parliament-results-colonial-three`: the vote open in the
   * Parliament, the question of a card played on another device pushed into it, four seconds of a screen with no button lit until the arbiter took it
   * apart). An action being laid out is a page of the player's own until its press is made.
   */
  for (const [what, setup] of [['the list of actions is read', false], ['an action is being laid out, and nothing of it is sent', true]] as const) {
    it(`Market Manipulation played on another device while ${what}: the colonies stand on their own, and the question is answered`, async () => {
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
      // (The list's own record reads «browse» all along: the page being laid out is its surface's word, and the bar's.)
      for (let i = 0; i < 4 && setup && !/^Setup/.test(live.bar()); i++) {
        await live.press('Enter');
        await live.advance(2_000);
        log.push(where(live));
      }
      expect({frames: live.frames(), setup: /^Setup/.test(live.bar())}, `${what} — ${log.join(' ¦ ')}`).to.deep.equal({frames: ['card-actions:browse'], setup});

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
  }

  it('…and while the vote is open in the Parliament, with no delegate sent', async () => {
    const table = await server.bootFixture('parliament-results-colonial-three', (game) => {
      const seat = game.players[0] as unknown as EditedSeat;
      seat.cardsInHand = [CardName.MARKET_MANIPULATION, ...seat.cardsInHand];
      seat.megaCredits = 60;
    });
    const viewer = table.seats[0].id;
    // (The table stands at its sitting's verdict: whoever is asked answers by the door, until the viewer's own turn.)
    for (let i = 0; i < 30 && !(server.seatTruth(viewer).phase === 'action' && server.seatTruth(viewer).waitingFor === 'or'); i++) {
      const asked = table.seats.find((seat) => server.seatTruth(seat.id).waitingFor !== undefined);
      await server.seatAnswersRandomly(asked?.id ?? viewer, 40 + i, 1);
    }
    const live = await bootBottle(table);
    await live.advance(6_000);
    const log = [where(live)];
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
      log.push(where(live));
    };
    for (let i = 0; i < 6 && live.frames().length > 0; i++) {
      await press('Escape', 1_500);
    }
    await press('Period', 900);
    await press('ArrowDown', 2_500);
    await press('Enter', 2_500);
    expect(live.frames(), `the premise: the vote is open — ${log.join(' ¦ ')}`).to.deep.equal(['parliament:configure']);
    const at = await optionOf(viewer, /^Play project card$/);
    const cost = (await modelOf(viewer)).waitingFor?.options?.[at].cards?.find((c) => c.name === CardName.MARKET_MANIPULATION)?.calculatedCost ?? 0;
    expect((await server.answerAs(viewer, {type: 'or', index: at, response: {type: 'projectCard', card: CardName.MARKET_MANIPULATION, payment: Payment.of({megacredits: cost})}})).status,
      'the other device plays the card').to.equal(200);
    const asked = server.seatTruth(viewer).promptId;
    expect(server.seatTruth(viewer).waitingFor, 'the premise: the card asks a colony').to.equal('colony');
    await live.advance(3_000);
    for (let i = 0; i < 8 && server.seatTruth(viewer).promptId === asked; i++) {
      await press('Enter', 1_500);
    }
    expect(server.seatTruth(viewer).promptId, `the question is answered on this page — ${log.join(' ¦ ')}`).to.not.equal(asked);
    await live.advance(8_000);
    expect(live.lines().filter((line) => /\[wait-graph\]|\[invariant\]|\[liveness\]|misserved|foreground-watchdog|STRANDED/.test(line)).map((line) => line.slice(0, 200)), log.join(' ¦ ')).to.deep.equal([]);
  });
});
