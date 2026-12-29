/*
 * A PARTY CHOICE OF A PLAYED CARD, ANSWERED ON ANOTHER DEVICE (the pilot's game 315518, 2026-12-29 — Cultural Metropolis's delegates).
 *
 * The card's vote stands in the Parliament inside the hand's play. One move made elsewhere was taken down by the level door from over the free turn; with two
 * or more nobody took it: «A Send the delegates» stood lit over another seat's turn, and B folded it into the Parliament's own list inside a play that was over.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('replay · the delegates of a played card sent from another device', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;

  for (const [moves, seed, what] of [[1, 1, 'the free turn'], [2, 1, 'another seat\'s turn'], [3, 2, 'a question of another surface'], [7, 5, 'the sitting']] as const) {
    it(`${moves} move(s) made there, up to ${what}: the vote and its play leave, and no choice stands over nothing`, async () => {
      const server = bottleServer();
      const table = await server.bootFixture('cultural-metropolis');
      const viewer = table.seats[0].id;
      const live = await bootBottle(table, {layout: 'synthetic'});
      await live.advance(4_000);
      const until = async (key: BottleKey, done: () => boolean, times: number): Promise<boolean> => {
        for (let i = 0; i < times && !done(); i++) {
          await live.press(key);
          await live.advance(900);
        }
        return done();
      };
      const walked = [await until('Period', () => doc().querySelector('.con-quick') !== null, 6), await until('Enter', () => /^hand:browse/.test(live.frames()[0] ?? ''), 4),
        await until('ArrowRight', () => (doc().querySelector('.con-hand__slot--selected')?.getAttribute('data-zoom-slot') ?? '').includes('Cultural Metropolis'), 8)];
      expect(walked, 'the cursor stands on the card').to.deep.equal([true, true, true]);
      const dirs: ReadonlyArray<BottleKey> = ['ArrowRight', 'ArrowDown', 'ArrowLeft'];
      const voting = (): boolean => live.frames().join('>') === 'hand:committed>parliament:committed' && server.seatTruth(viewer).waitingFor === 'party';
      for (let i = 0; i < 40 && !voting(); i++) {
        await live.press(live.offered().some((verb) => verb.key === 'Enter') ? 'Enter' : dirs[i % 3]);
        await live.advance(1_500);
      }
      expect(voting(), `the premise: the card's vote stands inside its play — ${live.frames().join('>')} «${live.bar()}»`).to.equal(true);
      for (let i = 0; i < moves; i++) {
        for (const other of table.seats.filter((one) => one.id !== viewer)) {
          if (server.seatTruth(viewer).waitingFor === undefined && server.seatTruth(other.id).waitingFor !== undefined) {
            await server.seatAnswersRandomly(other.id, seed * 50 + i, 3);
          }
        }
        await server.seatAnswersRandomly(viewer, seed * 100 + i, 1);
      }
      expect(server.seatTruth(viewer).waitingFor, 'the premise: nobody asks for a party any more').to.not.equal('party');
      await live.advance(12_000);
      expect(live.frames().filter((frame) => frame.startsWith('hand')), `the play has left — «${live.bar()}» · named: ${live.liveness().defects.map((defect) => defect.cls).join(', ')}`).to.deep.equal([]);
      expect(live.offered().map((verb) => verb.label).filter((label) => /delegate/.test(label)), 'and its verb with it').to.deep.equal([]);
      expect(live.liveness().defects.map((defect) => defect.cls).filter((cls) => !/board-glide|board-fit|board-geometry/.test(cls))).to.deep.equal([]);
    });
  }

  it('the seat\'s own delegate, given up there: the Parliament the question raised leaves with it', async () => {
    const server = bottleServer();
    const table = await server.bootFixture('parliament-seat');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(6_000);
    expect([live.frames().join('>'), server.seatTruth(viewer).waitingFor], `the premise: the pick stands — «${live.bar()}»`).to.deep.equal(['parliament:configure', 'party']);
    await server.seatAnswersRandomly(viewer, 7, 1);
    expect(server.seatTruth(viewer).waitingFor, 'the premise: it is answered').to.not.equal('party');
    await live.advance(12_000);
    expect(live.offered().map((verb) => verb.label).filter((label) => /delegate/.test(label)), `no verb of the pick — «${live.bar()}»`).to.deep.equal([]);
    expect(live.frames(), 'and no Parliament nobody opened').to.deep.equal([]);
    expect(live.liveness().defects.map((defect) => defect.cls).filter((cls) => !/board-glide|board-fit|board-geometry/.test(cls))).to.deep.equal([]);
  });
});
