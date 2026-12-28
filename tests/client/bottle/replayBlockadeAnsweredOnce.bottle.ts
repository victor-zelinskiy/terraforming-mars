/*
 * A LIVE BLOCKADE QUESTION IS ANSWERED ONCE — the pilot's game 315023 (2026-12-28). Modular Floodgates' target asked on its own (after a reload, a refused
 * batch, a restart of the server): the pick let go in the press that answered it, the question stood in the view until the answer was back, and the door opened
 * the pick again on a question already answered. B refused («the target selection is required»); A sent the answer a second time, and the server refused it
 * against the turn's own menu. It took no lost network: every such answer went twice. And a pick whose question was answered on another device stayed for good.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {armFault} from './monkeyWalk';
import {CardName} from '@/common/cards/CardName';

type Option = {type: string, patentSale?: unknown, cards?: Array<{name: string}>};
type SeatModel = {waitingFor?: {type: string, options?: Array<Option>}};

describe('A LIVE BLOCKADE QUESTION IS ANSWERED ONCE (the pilot\'s game 315023)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  const server = bottleServer();
  afterEach(async () => disposeLiveBottle());
  const modelOf = async (seat: string): Promise<SeatModel> => JSON.parse((await server.request('GET', `/api/player?id=${seat}`)).body) as SeatModel;
  const where = (live: ConsoleBottle): string => `${live.frames().join(' > ') || 'the board'} · «${live.bar()}» · asked ${live.view()?.waitingFor?.type ?? 'nothing'} · sent ${JSON.stringify(live.wire.sent)}`;

  const broken = (live: ConsoleBottle): Array<string> => live.lines().filter((line) => /answer refused|\[invariant\]|Duplicate keys|\[liveness\]|foreground-watchdog/.test(line));

  async function standOnTheQuestion(): Promise<{live: ConsoleBottle, viewer: string}> {
    const table = await server.bootFixture('floodgates-blockade-then-action', (game) => {
      const seat = game.players.find((player) => player.color === 'blue') as unknown as {pendingInitialActions: Array<string>};
      seat.pendingInitialActions = [];
    });
    const at = table.seats.findIndex((seat) => seat.color === 'blue');
    const viewer = table.seats[at].id;
    const live = await bootBottle(table, {seat: at});
    await live.advance(5_000);
    const options = (await modelOf(viewer)).waitingFor?.options ?? [];
    const index = options.findIndex((o) => o.type === 'card' && o.patentSale === undefined && (o.cards ?? []).some((c) => c.name === CardName.MODULAR_FLOODGATES));
    expect((await server.answerAs(viewer, {type: 'or', index, response: {type: 'card', cards: [CardName.MODULAR_FLOODGATES]}})).status).to.equal(200);
    expect((await server.answerAs(viewer, {type: 'or', index: 1, response: {type: 'option'}})).status).to.equal(200);
    expect(server.seatTruth(viewer).waitingFor, 'the premise: the question stands').to.equal('deltaBlockade');
    expect(await live.until(() => live.view()?.waitingFor?.type === 'deltaBlockade', 15_000, 100), where(live)).to.equal(true);
    await live.advance(3_000);
    return {live, viewer};
  }

  for (const weather of ['fair', 'the answer lost on its way', 'the first try refused by the network'] as const) {
    it(`${weather}: the target is chosen, the pick leaves with its question, and nothing is sent twice`, async () => {
      const {live, viewer} = await standOnTheQuestion();
      const log = [where(live)];
      expect(live.bar(), log[0]).to.match(/Select the target/);
      if (weather !== 'fair') {
        armFault(live, weather === 'the answer lost on its way' ? 'lost' : 'network', 'submit');
      }
      const silent = weather === 'the answer lost on its way';
      for (let i = 0; i < 6 && server.seatTruth(viewer).waitingFor === 'deltaBlockade'; i++) {
        await live.press('Enter');
        await live.advance(silent && i === 0 ? 62_000 : 900);
        log.push(where(live));
      }
      const sent = live.wire.sent['deltaBlockade'];
      expect(sent, `answered in as many tries as the network took — ${log.join(' ¦ ')}`).to.equal(weather === 'the first try refused by the network' ? 2 : 1);
      // The alert of a lost answer is the player's to dismiss; past it nothing asks for a target any more.
      for (let i = 0; i < 3 && /AOK/.test(live.bar().replace(/\s/g, '')); i++) {
        await live.press('Enter');
        await live.advance(1_500);
      }
      await live.advance(2_000);
      log.push(where(live));
      expect(live.bar(), log.join(' ¦ ')).to.not.match(/Select the target/);
      expect(live.frames(), log.join(' ¦ ')).to.deep.equal([]);
      await live.press('Enter');
      await live.advance(1_500);
      expect(live.wire.sent['deltaBlockade'], `the next A is the turn's — ${log.join(' ¦ ')} ¦ ${where(live)}`).to.equal(sent);
      expect(broken(live), log.join(' ¦ ')).to.deep.equal([]);
    });
  }

  it('answered on another device: the pick goes with its question', async () => {
    const {live, viewer} = await standOnTheQuestion();
    const log = [where(live)];
    const target = (JSON.parse((await server.request('GET', `/api/player?id=${viewer}`)).body) as {players: Array<{color: string}>}).players.find((p) => p.color !== 'blue')?.color;
    expect((await server.answerAs(viewer, {type: 'deltaBlockade', target} as never)).status, 'the other device answered').to.equal(200);
    await live.advance(4_000);
    log.push(where(live));
    expect({frames: live.frames(), target: /Select the target/.test(live.bar())}, log.join(' ¦ ')).to.deep.equal({frames: [], target: false});
    expect(broken(live), log.join(' ¦ ')).to.deep.equal([]);
  });
});
