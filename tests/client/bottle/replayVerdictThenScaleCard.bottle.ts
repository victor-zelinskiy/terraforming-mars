/*
 * THE CARD A SCALE PAYS IS TOLD ON THE BOARD, AND THE WORKSPACE LEAVES FOR IT (behind the pilot's game 315247, 2026-12-28 — `console-leak-detector/batch-overlap`).
 * The directors draw Venus L1 Shade, the player plays it off the verdict, and the scale passes the step that pays a card. The workspace waited for that card,
 * because «a card is on its way»; the board, whose card it was, waited for the workspace to leave. Thirty seconds on «Performing…» with no button lit, then the
 * card beside the verdict — and no judge had a word for it: each of the two said that it waited for the player, and the board's story passed for a flight.
 */
import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const PICK = '.con-cardactions .con-deckpick';
const count = (selector: string): number => document.querySelectorAll(selector).length;

describe('replay · the card a scale pays comes after the verdict that raised it', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });

  for (const layout of ['none', 'synthetic'] as const) {
    it(`Venus L1 Shade off the directors' verdict (${layout === 'none' ? 'a page with no layout: the card is shown without its scene' : 'a page with a layout'})`, async () => {
      const table = await bottleServer().bootFixture('board-of-directors-draw', (game) => {
        const edited = game as unknown as {preludeDeck: {drawPile: Array<string>}, venusScaleLevel: number};
        const at = edited.preludeDeck.drawPile.indexOf(CardName.SOIL_BACTERIA);
        expect(at, 'the table deals Soil Bacteria').to.be.greaterThan(-1);
        edited.preludeDeck.drawPile.splice(at, 1, CardName.VENUS_L1_SHADE);
        edited.venusScaleLevel = 4;
      });
      const live = await bootBottle(table, {layout});
      const press = async (key: BottleKey, ms: number): Promise<void> => {
        await live.press(key);
        await live.advance(ms);
      };
      const where = (): string => `${live.frames().join(' > ')} · «${live.bar()}»`;
      await live.advance(6_000);
      for (let i = 0; i < 4 && live.frames().length === 0; i++) {
        await press('Period', 1_200);
        await press('ArrowUp', 3_000);
      }
      expect(live.frames(), where()).to.deep.equal(['card-actions:browse']);
      const focused = (): string => document.querySelector('.con-cardactions__tile--focused')?.outerHTML ?? '';
      for (let i = 0; i < 30 && !focused().includes(CardName.BOARD_OF_DIRECTORS); i++) {
        await press(i % 6 === 5 ? 'ArrowDown' : 'ArrowRight', 300);
      }
      await press('Enter', 2_000);
      await press('Enter', 2_000);
      expect(await live.until(() => count(`${PICK}[data-flow="choosing"]`) === 1, 40_000, 250), `the verdict stands — ${where()}`).to.equal(true);
      for (let i = 0; i < 4 && count(`${PICK} [data-verdict-row="play"].con-deckpick__vrow--focused`) === 0; i++) {
        await press('ArrowLeft', 300);
      }
      await live.press('Enter');
      const both: Array<string> = [];
      let left = -1;
      let shown = -1;
      for (let ms = 0; ms < 34_000 && shown === -1; ms += 100) {
        await live.advance(100);
        left = left === -1 && live.frames().length === 0 ? ms : left;
        const reveal = count('.con-reveal [data-zoom-slot]') > 0;
        shown = reveal ? ms : -1;
        if (reveal && count('.con-deckpick [data-deckpick-slot]') > 0) {
          both.push(`${ms}`);
        }
      }
      expect(live.view()?.game.venusScaleLevel, 'the premise: the scale went past the step that pays').to.equal(10);
      expect({left: left !== -1 && left < 4_000, shown: shown !== -1 && shown < 9_000}, `the workspace leaves for the board, and the board shows the card — left ${left} ms, shown ${shown} ms (${where()})`)
        .to.deep.equal({left: true, shown: true});
      expect(both, 'milliseconds with two batches on the stage').to.deep.equal([]);
      await live.advance(3_000);
      expect(live.lines().filter((line) => /BATCH OVERLAP|board-beat-park|\[workspace-|\[invariant\]|\[liveness\]/.test(line)).map((line) => line.slice(0, 200))).to.deep.equal([]);
    });
  }
});
