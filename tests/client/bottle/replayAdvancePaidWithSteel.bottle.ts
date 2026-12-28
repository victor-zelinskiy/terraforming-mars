/*
 * THE BARE QUESTION OF AN ADVANCE STATES WHAT ITS STEPS ARE PAID WITH (the pilot's game 315203, 2026-12-28). With Delta Works a step may be paid with steel, and
 * the server offers every count that energy and steel together reach. Asked on its own — the advance was begun on another device, or the batch that begins it
 * was half accepted — the question stood on the plain dial, which answered with the count alone: «Not enough energy for the Hydronetwork advance», twenty times,
 * and no other way out. The question carries the mix of every count now, the dial shows it, and the answer states it.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {CardName} from '@/common/cards/CardName';

type Seat = {pendingInitialActions?: Array<string>, energy: number, steel: number, playedCards: Array<{name: string, resourceCount?: number}>};
type Asked = {type: string, options?: Array<{title?: string | {message?: string}}>, validSteps?: ReadonlyArray<number>, payments?: ReadonlyArray<{energy: number, steel: number, cardSteel: number}>};

describe('replay · an advance on the Hydronetwork asked by its bare question is paid as the screen says', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  const server = bottleServer();
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const text = (selector: string): string => (doc().querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const asked = async (seat: string): Promise<Asked | undefined> => (JSON.parse((await server.request('GET', `/api/player?id=${seat}`)).body) as {waitingFor?: Asked}).waitingFor;
  const stock = (live: ConsoleBottle) => {
    const seat = live.view()!.thisPlayer;
    return {energy: seat.energy, steel: seat.steel, onCard: seat.tableau.find((card) => card.name === CardName.MODULAR_FLOODGATES)?.resources ?? 0};
  };

  for (const [name, energy, steel, onCard] of [['one energy and the steel of the stock', 1, 2, 0], ['no energy at all, the steel of the stock and of Modular Floodgates', 0, 1, 1]] as const) {
    it(`${name}: the farthest step the dial offers is taken, and the rail loses what the chips say`, async () => {
      const table = await server.bootFixture('scenario-delta', (game) => {
        const seat = game.players[0] as unknown as Seat;
        seat.pendingInitialActions = [];
        seat.energy = energy;
        seat.steel = steel;
        for (const card of seat.playedCards) {
          if (card.name === CardName.MODULAR_FLOODGATES) {
            card.resourceCount = onCard;
          }
        }
      });
      const viewer = table.seats[0].id;
      const menu = await asked(viewer);
      const index = (menu?.options ?? []).findIndex((option) => /^Advance on the Hydronetwork track$/.test((typeof option.title === 'string' ? option.title : option.title?.message) ?? ''));
      expect(index, `the premise: the menu offers the advance — ${menu?.type} ${JSON.stringify((menu?.options ?? []).map((option) => option.title)).slice(0, 900)}`).to.be.at.least(0);
      const live = await bootBottle(table);
      await live.advance(6_000);
      expect((await server.answerAs(viewer, {type: 'or', index, response: {type: 'option'}})).status, 'the advance is begun on another device').to.equal(200);
      const question = await asked(viewer);
      expect(question?.type).to.equal('deltaProject');
      expect(await live.until(() => live.view()?.waitingFor?.type === 'deltaProject' && doc().querySelector('.con-task__stepper') !== null, 40_000, 200),
        `the question stands on this page (${live.frames().join('>')} · «${live.bar()}»)`).to.equal(true);
      const before = stock(live);
      const at = (question?.validSteps ?? []).length - 1;
      for (let i = 0; i < at; i++) {
        await live.press('ArrowRight');
        await live.advance(200);
      }
      const mix = question!.payments![at];
      expect(mix.energy + mix.steel + mix.cardSteel, 'the mix covers the steps').to.equal(question!.validSteps![at]);
      expect(mix.energy, 'the premise: energy alone does not').to.be.lessThan(question!.validSteps![at]);
      const chips = text('.con-task__stepper-formula');
      for (const paid of [mix.energy, mix.steel, mix.cardSteel].filter((amount) => amount > 0)) {
        expect(chips, `the dial names what is paid (${JSON.stringify(mix)})`).to.contain(String(paid));
      }
      await live.press('Enter');
      expect(await live.until(() => server.seatTruth(viewer).waitingFor !== 'deltaProject', 20_000, 100),
        `the answer is taken (${live.lines().filter((line) => /refused/.test(line)).join(' ¦ ')})`).to.equal(true);
      await live.advance(12_000);
      const after = stock(live);
      expect({energy: before.energy - after.energy, steel: before.steel - after.steel, onCard: before.onCard - after.onCard}, 'and the seat paid exactly that')
        .to.deep.equal({energy: mix.energy, steel: mix.steel, onCard: mix.cardSteel});
      expect(live.lines().filter((line) => /answer refused|\[invariant\]|\[liveness\]/.test(line)), 'nothing was refused').to.deep.equal([]);
    });
  }
});
