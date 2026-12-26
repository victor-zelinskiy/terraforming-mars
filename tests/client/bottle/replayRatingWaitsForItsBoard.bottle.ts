/*
 * A WORKSPACE THE PLAYER'S OWN PRESS IS STILL PLAYED IN IS NOT ONE THEY LEFT FOR (TR41 Plasma Fans; E2E 51975654839, red three times of three at 4K).
 *
 * The owner's word of 2026-12-26: what plays under a screen the player opened themselves is skipped by their choice, and the rail lets its rows go in
 * two and a half seconds. The frame of «Действия карт» reads `browse` through the whole commit of an action, so the workspace whose own action
 * raised Venus was taken for such a screen: on a page slow enough the rating ticked under it, before the marker had moved.
 *
 * Here the page's motion is twice as slow (the most a page takes from its address), which is what a 4K software page is. THE PROPERTY: the rating ticks on the board, once the
 * workspace has left, and its token is told.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const CARD = 'Plasma Fans';

describe('replay · the rating of a card\'s own scale step waits for the board, not for its workspace', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
    bottleServer().reset();
  });

  const has = (selector: string): boolean => document.querySelector(selector) !== null;
  const rating = (): string => document.querySelector('.con-res__row--rating .con-res__digits, .con-res__tr .con-res__digits, .con-res [data-rail-row="rating"]')?.textContent?.trim() ??
    (document.querySelector('.con-res')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 2);
  async function until(live: ConsoleBottle, key: BottleKey, done: () => boolean, what: string, tries = 8, ms = 1_500): Promise<void> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(ms);
    }
    expect(done(), `${what} — frames ${live.frames().join('>')} · bar «${live.bar().slice(0, 90)}»`).to.equal(true);
  }

  it('on a page twice as slow the rating ticks after the workspace has gone', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('plasma-fans'), {query: 'coverage=1&motion=2', layout: 'synthetic'});
    await live.advance(12_000);
    await until(live, 'Period', () => has('.con-quick'), 'the wheel');
    await until(live, 'ArrowUp', () => has('.con-cardactions'), 'the cards\' actions');
    const focused = (): string => document.querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') ?? '';
    for (let i = 0; i < 40 && focused() !== CARD; i++) {
      await live.press(i % 8 === 7 ? 'ArrowDown' : i % 16 > 7 ? 'ArrowLeft' : 'ArrowRight');
      await live.advance(500);
    }
    expect(focused()).to.equal(CARD);
    await until(live, 'Enter', () => has('.con-cardactions__stagewrap .con-composer--stage'), 'the action\'s stage');
    await until(live, 'ArrowDown', () => has('.con-cardactions .con-composer__cta--focused'), 'its button', 8, 500);
    const before = {rating: rating(), applied: live.view()!.thisPlayer.terraformRating};
    expect(before.rating, 'the premise: the rail reads the rating').to.equal(String(before.applied));
    await live.press('Enter');
    let gone = -1;
    let ticked = -1;
    for (let ms = 0; ms < 40_000 && ticked < 0; ms += 50) {
      await live.advance(50);
      if (gone < 0 && live.view()!.thisPlayer.terraformRating > before.applied && !has('.con-cardactions')) {
        gone = ms;
      }
      if (rating() !== before.rating) {
        ticked = ms;
      }
    }
    expect(gone, `the workspace still stood when the rating ticked (${ticked} ms)`).to.be.at.least(0);
    expect(gone, 'the premise: the workspace stands longer than the rail lets a leaver wait').to.be.greaterThan(2_500);
    expect(ticked, `the rating ticked at ${ticked} ms, the workspace left at ${gone} ms`).to.be.greaterThan(gone);
    await live.advance(20_000);
    expect(live.lines().filter((line) => line.includes('[story] untold')).map((line) => line.slice(0, 200)), 'and its token is told').to.deep.equal([]);
  });
});
