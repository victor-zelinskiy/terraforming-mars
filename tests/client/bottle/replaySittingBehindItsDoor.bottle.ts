/*
 * A SITTING THAT HAS PAID, AND ITS DOOR STILL SHUT: THE RAIL TELLS THE TRUTH (the display-truth reader over the bottle's whole games, 2026-12-26 — game
 * 300004: 34 plants on the rail over an applied 40, twelve seconds and on, the card actions open).
 *
 * THE ROAD. The viewer has passed and gone to a screen of their own; ANOTHER seat ends the round, and its answer carries the whole
 * sitting — what the law paid and took is in the view. The walk is still ahead, so the rows were held for its tokens: a rail that
 * read 60 M€ over the 57 the player had, for as long as they stayed. A sitting that was LEFT lets its rows go at once
 * (`releaseParliamentRewards`); one that was never entered did not.
 *
 * THE PROPERTY: while the player stands in a screen of their own, every row of the rail is the applied view's; and the sitting is
 * still there to be opened.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {SITTING_BREATH_MS} from '@/client/console/shell/parliamentController';

type PageWindow = {document: {querySelector(q: string): unknown}};
const sees = (selector: string): boolean => (globalThis as unknown as {window: PageWindow}).window.document.querySelector(selector) !== null;
const ROWS = ['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat'] as const;

describe('A SITTING BEHIND ITS SHUT DOOR HOLDS NO ROW OF THE RAIL', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;

  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
    await disposeLiveBottle();
  });

  /** The digits each row of the rail prints (its own text — a chip inside them is another element), and the applied view's. */
  const rail = (): Array<string> => ROWS.map((row) => [...(document.querySelector(`.con-res__row--${row} .con-res__digits`)?.childNodes ?? [])]
    .filter((node) => node.nodeType === 3).map((node) => node.nodeValue ?? '').join('').trim());
  const applied = (live: ConsoleBottle): Array<string> => ROWS.map((row) => String((live.view()?.thisPlayer as unknown as Record<string, number>)[row]));

  // (A levy and a payout · a levy, a payout and a production · a paying step of the Career with the table's answer.)
  for (const fixture of ['parliament-greens-vote', 'parliament-budget-vote', 'parliament-climate-vote']) {
    it(`${fixture}: the round ends under the viewer's own screen — the rail is the view's, and the sitting still opens`, async () => {
      const table = await bottleServer().bootFixture(fixture);
      bottle = await bootBottle(table);
      const live = bottle;
      const press = async (key: BottleKey, ms: number): Promise<void> => {
        await live.press(key);
        await live.advance(ms);
      };
      await live.advance(4_000);
      for (let i = 0; i < 4 && live.frames().length > 0; i++) {
        await press('Escape', 900);
      }
      await live.advance(1_500);
      for (let i = 0; i < 6 && !sees('.con-quick'); i++) {
        await press('Comma', 700);
      }
      await press('ArrowDown', 600);
      expect(await live.until(() => sees('.con-confirm'), 3_000, 100), `the pass confirms — the screen: ${live.screen()}`).to.equal(true);
      await press('Enter', 3_400);
      expect(live.view()?.waitingFor, 'the viewer has passed').to.equal(undefined);
      for (let i = 0; i < 6 && live.frames().length === 0; i++) {
        await press('Period', 700);
        await press('Enter', 900);
      }
      expect(live.frames()[0], 'the viewer stands in a screen of their own').to.match(/^(?!parliament).+:browse/);
      const paid = applied(live);

      await bottleServer().seatAnswersRandomly(table.seats[1].id, 7, 1);
      expect(await live.until(() => live.view()?.game.parliament?.phase !== undefined, 20_000, 250), 'the other seat ended the round: the sitting stands').to.equal(true);
      await live.advance(1_000);
      expect(live.frames()[0], 'the sitting took nobody\'s screen').to.match(/^(?!parliament).+:browse/);
      const word = `the view moved from ${paid.join('/')}`;
      for (let i = 0; i < 6; i++) {
        expect(rail(), `${word}; look ${i}`).to.deep.equal(applied(live));
        await live.advance(2_500);
      }

      // …AND THE DOOR IS STILL A DOOR: back to the board, its plate, the sitting.
      for (let i = 0; i < 4 && live.frames().length > 0 && !/^parliament/.test(live.frames()[0]); i++) {
        await press('Escape', 1_200);
      }
      for (let i = 0; i < 6 && !/^parliament/.test(live.frames()[0] ?? ''); i++) {
        await press('Enter', 2_000);
      }
      expect(live.frames()[0], `the sitting is open — the screen: ${live.screen()}`).to.match(/^parliament:/);
      // …AND ITS REWARD PAGE SAYS WHAT WAS PAID, for as long as it takes to read (it stood 0.4 s, and nobody saw the line).
      const stage = (): string => document.querySelector('[data-sitting-stage]')?.getAttribute('data-sitting-stage') ?? '';
      const read: Array<number> = [];
      for (let t = 0; t < 20_000; t += 100) {
        await live.advance(100);
        if (stage() === 'reward' && /Your reward/.test(document.querySelector('.con-band')?.textContent ?? '')) {
          read.push(t);
        }
      }
      if (paid.join() !== applied(live).join()) {
        expect(read.length * 100, 'the reward\'s line stands long enough to be read').to.be.at.least(1_500);
      }
      expect(rail(), 'and nothing of it is counted twice').to.deep.equal(applied(live));
    });
  }

  // (Autopilot 51904951597, three of its twelve games: the plate stands, the player looks at the board, the wheel, the played cards.)
  it('the plate stands and nobody presses it: the rail waits a breath for the walk, then tells the truth — and the sitting still opens', async () => {
    const table = await bottleServer().bootFixture('parliament-greens-vote');
    bottle = await bootBottle(table);
    const live = bottle;
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
    };
    await live.advance(4_000);
    for (let i = 0; i < 4 && live.frames().length > 0; i++) {
      await press('Escape', 900);
    }
    await live.advance(1_500);
    for (let i = 0; i < 6 && !sees('.con-quick'); i++) {
      await press('Comma', 700);
    }
    await press('ArrowDown', 600);
    expect(await live.until(() => sees('.con-confirm'), 3_000, 100), `the pass confirms — the screen: ${live.screen()}`).to.equal(true);
    await press('Enter', 3_400);
    expect(live.view()?.waitingFor, 'the viewer has passed').to.equal(undefined);
    for (let i = 0; i < 4 && live.frames().length > 0; i++) {
      await press('Escape', 900);
    }
    await bottleServer().seatAnswersRandomly(table.seats[1].id, 7, 1);
    expect(await live.until(() => sees('.con-mandatory'), 30_000, 250), `the sitting's plate stands — the screen: ${live.screen()}`).to.equal(true);
    await live.advance(2_000);
    expect(rail(), 'the walk is a press away: the rows wait for its tokens').to.not.deep.equal(applied(live));
    await live.advance(SITTING_BREATH_MS + 4_000);
    expect(sees('.con-mandatory'), 'nobody pressed it').to.equal(true);
    expect(rail(), 'a breath later the rail is the view\'s').to.deep.equal(applied(live));
    for (let i = 0; i < 6 && !/^parliament/.test(live.frames()[0] ?? ''); i++) {
      await press('Enter', 2_000);
    }
    expect(live.frames()[0], `the sitting is open — the screen: ${live.screen()}`).to.match(/^parliament:/);
    await live.advance(20_000);
    expect(rail(), 'and nothing of it is counted twice').to.deep.equal(applied(live));
  });

  /*
   * …AND WHAT A CARD ANSWERS TO THE CHANGE OF POWER (the pilot's game 600311, 2026-12-27: the rating 27 over an applied 28 and the M€ with
   * it, twelve seconds and on, the board on screen): the third ledger the sitting keeps rows in, beside its rewards and the chain
   * of the table's answers. It let its rows go when the sitting was over, and never while it waited for the player.
   */
  for (const where of ['before the plate', 'in a screen of their own'] as const) {
    it(`a card's answer to the change of power, the player ${where}: its rows go, and the sitting still opens`, async () => {
      const table = await bottleServer().bootFixture('eden-alliance-enact-remote');
      bottle = await bootBottle(table);
      const live = bottle;
      const {rulingChangeDrawState} = live.pageModules.rulingChangeDraw;
      const owed = (): string => rulingChangeDrawState.ratings.map((rating) => rating.key).join(' ');
      const held = (): string => live.pageModules.consoleResourceTransfer.heldRowsSaid();
      const press = async (key: BottleKey, ms: number): Promise<void> => {
        await live.press(key);
        await live.advance(ms);
      };
      await live.advance(4_000);
      if (where !== 'before the plate') {
        for (let i = 0; i < 6 && live.frames().length === 0; i++) {
          await press('Period', 700);
          await press('Enter', 900);
        }
        expect(live.frames()[0], 'the viewer stands in a screen of their own').to.match(/^(?!parliament).+:browse/);
      }
      const rating = live.view()?.thisPlayer.terraformRating ?? 0;
      await bottleServer().seatAnswersRandomly(table.seats[1].id, 7, 1);
      expect(await live.until(() => live.view()?.game.parliament?.phase !== undefined, 20_000, 250), 'the other seat ended the round: the sitting stands').to.equal(true);
      expect(live.view()?.thisPlayer.terraformRating, 'Eden Alliance has answered').to.equal(rating + 1);
      if (where === 'before the plate') {
        expect(await live.until(() => sees('.con-mandatory'), 30_000, 250), `the sitting's plate stands — the screen: ${live.screen()}`).to.equal(true);
        await live.advance(2_000);
        expect({owed: owed() !== '', held: held() !== ''}, 'the walk is a press away: the rows wait for its tokens').to.deep.equal({owed: true, held: true});
        await live.advance(SITTING_BREATH_MS + 4_000);
        expect(sees('.con-mandatory'), 'nobody pressed it').to.equal(true);
      } else {
        await live.advance(1_000);
      }
      expect({owed: owed(), held: held()}, 'the rail is the view\'s').to.deep.equal({owed: '', held: ''});
      for (let i = 0; i < 8 && !/^parliament/.test(live.frames()[0] ?? ''); i++) {
        await press(live.frames().length > 0 ? 'Escape' : 'Enter', 2_000);
      }
      expect(live.frames()[0], `the sitting is open — the screen: ${live.screen()}`).to.match(/^parliament:/);
      await live.advance(20_000);
      expect({owed: owed(), held: held()}, 'and nothing of it is counted twice').to.deep.equal({owed: '', held: ''});
    });
  }
});
