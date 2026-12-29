/*
 * THE PATENT SALE STANDS IN THE LIST THAT ASKED FOR IT (E2E 52441830808, `console-hosted-hand-open`, three tries of three — 2026-12-29).
 *
 * The sale is the player's own step: nothing is sent for it, and the server asks nothing. A rule written that night for the server's questions («a page still
 * being laid out hosts no question») took it for one, found no host, and laid the hand over the whole console: under the panel of the standard projects. The
 * crumb said «Patent sale», the bar said «Sell», and there was not a card on the screen.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('replay · the patent sale opens inside the standard projects', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;

  it('its cards stand in the list\'s own zone, one is marked, and B folds back to the row', async () => {
    const table = await bottleServer().bootFixture('unexpected-application');
    const live = await bootBottle(table);
    await live.advance(6_000);
    const until = async (key: BottleKey, done: () => boolean, times: number): Promise<boolean> => {
      for (let i = 0; i < times && !done(); i++) {
        await live.press(key);
        await live.advance(900);
      }
      return done();
    };
    const row = (): string => doc().querySelector('.con-stdp__card--focused .con-stdp__name')?.textContent ?? '';
    expect([await until('Comma', () => doc().querySelector('.con-quick') !== null, 6), await until('Enter', () => live.frames()[0] === 'standard-projects:browse', 3)],
      'the list stands').to.deep.equal([true, true]);
    const snake: ReadonlyArray<BottleKey> = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
    for (let i = 0; i < 16 && !/Patent sale/.test(row()); i++) {
      await live.press(snake[i % 4]);
      await live.advance(300);
    }
    expect(row(), 'the premise: the cursor stands on the sale').to.contain('Patent sale');
    await live.press('Enter');
    await live.advance(3_000);
    expect(live.frames()).to.deep.equal(['standard-projects:configure', 'hand:browse']);
    expect(doc().querySelectorAll('.con-stdp [data-embed-slot] .con-hand [data-zoom-slot]').length, `the cards stand in the list — «${live.bar()}»`).to.be.greaterThan(0);
    await live.press('Enter');
    await live.advance(600);
    expect(live.bar(), 'one is marked').to.contain('Sell1');
    await live.press('Escape');
    await live.advance(2_500);
    expect(live.frames(), 'B folds back to the row').to.deep.equal(['standard-projects:browse']);
  });
});
