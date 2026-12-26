/*
 * A PRELUDE WITH A PRICE OF ITS OWN, PLAYED THROUGH THE DIRECTORS' VERDICT (the questions' gallery of 2026-12-26, run 51883031974, question
 * 127 — `story/untold/token:law-bill/mismatch`: Huge Asteroid, stock:megacredits expected −12, applied −17).
 *
 * One answer charges two prices: the verdict's 12 M€ and the prelude's printed 5. The bill's check knew the first alone, read the row as a move
 * nobody had declared, and neither price flew: the rail fell by seventeen with nothing in the air. The start's queue flies the very
 * same «Pay 5 M€» off the same preview; the pick reads it now, and each price is a known move of the other's check.
 *
 * …and the same after the pick was SET ASIDE and taken back (the census of the asides, question 52 — Donation: expected −12, applied +9): what the
 * candidates pay was asked with their deal, and a pick that comes back is not dealt again.
 */
import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const PICK = '.con-cardactions .con-deckpick';
const count = (selector: string): number => document.querySelectorAll(selector).length;

describe('THE VERDICT\'S PRICE AND THE PRELUDE\'S OWN ARE TWO PRICES', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;

  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
    await disposeLiveBottle();
  });

  for (const {prelude, own, aside} of [{prelude: CardName.HUGE_ASTEROID, own: 5}, {prelude: CardName.LOAN, own: -30}, {prelude: CardName.LOAN, own: -30, aside: true}]) {
    it(`${prelude}${aside === true ? ', set aside and taken back' : ''}: 12 M€ for the directors' word, ${own < 0 ? `and ${-own} M€ it brings` : `${own} M€ of its own`} — every price is told`, async () => {
      const table = await bottleServer().bootFixture('board-of-directors-loan', (game) => {
        const deck = (game as unknown as {preludeDeck: {drawPile: Array<string>}}).preludeDeck.drawPile;
        const at = deck.indexOf(CardName.LOAN);
        expect(at, 'the table deals Loan').to.be.greaterThan(-1);
        deck.splice(at, 1, prelude);
      });
      bottle = await bootBottle(table);
      const live = bottle;
      const press = async (key: BottleKey, ms: number): Promise<void> => {
        await live.press(key);
        await live.advance(ms);
      };
      const where = (): string => `${live.frames().join(' > ')} · «${live.bar()}»`;
      await live.advance(6_000);
      await press('Period', 1_200);
      await press('ArrowUp', 2_000);
      expect(live.frames(), where()).to.deep.equal(['card-actions:browse']);
      const focused = (): string => document.querySelector('.con-cardactions__tile--focused')?.outerHTML ?? '';
      for (let i = 0; i < 30 && !focused().includes(CardName.BOARD_OF_DIRECTORS); i++) {
        await press(i % 6 === 5 ? 'ArrowDown' : 'ArrowRight', 300);
      }
      expect(focused(), 'the directors\' tile has the focus').to.contain(CardName.BOARD_OF_DIRECTORS);
      const before = live.view()!.thisPlayer.megacredits;
      await press('Enter', 2_000);
      await press('Enter', 2_000);
      expect(await live.until(() => count(`${PICK}[data-flow="choosing"]`) === 1, 40_000, 250), `the verdict stands — ${where()}`).to.equal(true);
      expect(count(`${PICK} [data-deckpick-slot="${prelude}"]`), 'the prelude drawn').to.equal(1);
      if (aside === true) {
        await press('Escape', 1_600);
        expect(count('.con-deckpick'), `put aside — ${where()}`).to.equal(0);
        await press('Enter', 1_600);
        expect(await live.until(() => count(`.con-deckpick[data-flow="choosing"] [data-deckpick-slot="${prelude}"]`) === 1, 10_000, 250), `it stands again — ${where()}`).to.equal(true);
      }
      for (let i = 0; i < 4 && count(`${PICK} [data-verdict-row="play"].con-deckpick__vrow--focused`) === 0; i++) {
        await press('ArrowLeft', 300);
      }
      await press('Enter', 1_000);
      expect(await live.until(() => live.view()!.thisPlayer.megacredits === before - 12 - own, 20_000, 250),
        `both prices are paid: ${before} → ${live.view()!.thisPlayer.megacredits}`).to.equal(true);
      await live.advance(20_000);
      expect(live.journal().filter((entry) => (entry.cause?.cls ?? '').startsWith('story/untold')).map((entry) => entry.text), 'no price ticked in silence').to.deep.equal([]);
      const tally = live.stories()?.tally ?? {};
      const promised = (cls: string): number => tally[cls]?.opened ?? 0;
      expect(promised('token:law-bill'), 'the verdict\'s price is a story').to.equal(1);
      if (own > 0) {
        expect(Object.keys(tally).filter((cls) => /spend|shipment|price/.test(cls)).map((cls) => `${cls} ×${promised(cls)}`), 'and so is the prelude\'s own').to.have.length(1);
      }
    });
  }
});
