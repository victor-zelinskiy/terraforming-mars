/*
 * A PRELUDE THAT IS ITSELF A CHOICE, DRAWN BY BOARD OF DIRECTORS — the «ВАРИАНТ» step opens over the verdict that led to it: the prelude
 * gives way to its rows, what stood behind recedes, B brings both back with nothing sent, A plays the row in ONE answer. (The gallery of
 * the fixtures, 4K, 2026-12-25: the rows ran out of their plates over the verdict's two rows and the prelude deck.) What the couch draws
 * of it is `console-board-of-directors.spec` F; the lane's arithmetic is `preludeVariantLane.spec`.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('the prelude\'s variants over the verdict that led to them', function() {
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
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  const attr = (selector: string, name: string): string => doc().querySelector(selector)?.getAttribute(name) ?? '';

  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, what: string, ms = 900, tries = 14): Promise<void> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(ms);
    }
    expect(done(), `${what} — bar «${live.bar().slice(0, 120)}», frames [${live.frames().join(' > ')}]`).to.equal(true);
  }

  it('opens over the verdict, folds back with B, and plays the chosen row in one answer', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('board-of-directors-variant'));
    await live.advance(5_000);
    await pressUntil(live, 'Period', () => /Close/.test(live.bar()), 'the quick menu stands');
    await pressUntil(live, 'ArrowUp', () => has('.con-cardactions'), 'the card actions open', 900, 4);
    await pressUntil(live, 'ArrowDown', () => attr('.con-cardactions__tile--focused', 'data-action-card') === 'Board of Directors', 'the cursor on the board', 900, 8);
    await pressUntil(live, 'Enter', () => has('[data-deckpick-verdict]'), 'the drawn prelude and its verdict', 1_500, 8);
    await live.advance(4_000);
    await pressUntil(live, 'Enter', () => has('[data-deckpick-variant]'), '«Play» on a prelude that is a choice opens the choice', 900, 3);
    expect(has('.con-deckpick__verdict--behind') && has('.con-deckpick__predeck--behind'), 'the verdict and the prelude deck are behind it').to.equal(true);
    const asked = bottleServer().seatTruth(live.seatId).promptId;
    await live.press('Escape');
    await live.advance(900);
    expect([has('[data-deckpick-variant]'), has('.con-deckpick__verdict--behind'), has('[data-deckpick-verdict]')], 'B: the verdict again').to.deep.equal([false, false, true]);
    expect(bottleServer().seatTruth(live.seatId).promptId, 'nothing was sent').to.equal(asked);
    await pressUntil(live, 'Enter', () => has('[data-deckpick-variant]'), 'and once more', 900, 2);
    await live.press('Enter');
    expect(await live.until(() => live.view()?.thisPlayer.tableau.some((card) => card.name === 'Atmospheric Enhancers') === true, 20_000, 200), 'the prelude is on the table').to.equal(true);
  });
});
