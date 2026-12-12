/*
 * A TRADE PAYS A CARD THE SERVER HAS NOT PAID YET (FREEZE ZERO — issue #409, a neighbour of the owner's trade on Venus).
 *
 * The 5th cell of Venus gives floaters to a card named before the press; the trader owns a settlement there, so «draw 1,
 * then discard 1» is asked first, and the named card waits parked on the server behind it. The commit held the whole
 * income on the satellite's counter all the same: it read two LESS than the card had until the token landed, came back,
 * and stepped up when the discard was answered.
 *
 * The replay holds every painted moment to one fact — the counter never reads less than the card had at the press — and
 * the page to its own judge: no scene of one answer holds more than the server paid (`rail-truth`).
 * The fixture is Water Hauling's table with Venus Redux for Luna, the synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import type {BottleTable} from './server/bottleServerHost';
import {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';

type EditedColony = {name: string, colonies: Array<string>, trackPosition: number};
type EditedCard = {name: CardName, resourceCount?: number};
const HOLDERS: ReadonlyArray<EditedCard> = [{name: CardName.DIRIGIBLES, resourceCount: 3}, {name: CardName.ATMO_COLLECTORS, resourceCount: 2}];

describe('replay · a trade whose target card waits behind the settlement\'s discard', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 6): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(1_000);
    }
    return done();
  }

  /** The bottle booted on `table`, the trading grid open, the cursor on the tile whose name `tile` reads. */
  async function atTheGrid(table: BottleTable, tile: RegExp): Promise<{live: ConsoleBottle, viewer: string, state: () => string}> {
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    const state = (): string => `${live.frames().join('>')} · bar «${live.bar()}»`;
    const grid = (): boolean => /^colonies:browse/.test(live.frames()[live.frames().length - 1] ?? '');
    expect(await pressUntil(live, 'Period', () => has('.con-quick'), 4), 'RT opens the quick wheel').to.equal(true);
    expect(await pressUntil(live, 'ArrowRight', grid, 3), `→ opens the trading grid (${state()})`).to.equal(true);
    await live.advance(1_500);
    const focused = (): string => doc().querySelector('.con-colonies__slot--focused')?.textContent ?? '';
    for (let i = 0; i < 8 && !tile.test(focused()); i++) {
      await live.press('ArrowRight');
      await live.advance(300);
    }
    return {live, viewer, state};
  }
  /** The trade confirmed the way the bar offers it — every decision of it taken with A. */
  async function trade(live: ConsoleBottle, viewer: string): Promise<number> {
    const age = bottleServer().seatTruth(viewer).gameAge;
    for (let i = 0; i < 30 && bottleServer().seatTruth(viewer).gameAge === age; i++) {
      const offered = live.offered();
      if (offered.some((o) => o.key === 'KeyX' && /Confirm trade/i.test(o.label))) {
        await live.press('KeyX');
        break;
      }
      await live.press(offered.some((o) => o.key === 'Enter') ? 'Enter' : 'ArrowDown');
      await live.advance(1_200);
    }
    return age;
  }

  it('the counter reads what the cards have from the press to the pay — and the page names no scene that held more', async () => {
    const table = await bottleServer().bootFixture('water-hauling', (game) => {
      const luna = (game.colonies as unknown as Array<EditedColony>).find((c) => c.name === ColonyName.LUNA)!;
      luna.name = ColonyName.VENUS_REDUX;
      luna.trackPosition = 4; // the 5th cell: 2 floaters to a card
      luna.colonies = [game.players[0].id];
      game.gameOptions.venusNextExtension = true;
      (game.players[0].playedCards as unknown as Array<EditedCard>).push(...HOLDERS);
    });
    const {live, viewer, state} = await atTheGrid(table, /Venus/);
    // What the satellite's cell paints: the cards' floaters less what the scenes hold of them.
    const floaters = (): number => {
      const cards = live.view()?.thisPlayer.tableau ?? [];
      const on = cards.filter((c) => HOLDERS.some((h) => h.name === c.name)).reduce((sum, c) => sum + (c.resources ?? 0), 0);
      return on - (live.pageModules.consoleResourceTransfer.panelRewardHold.cardRes['floater'] ?? 0);
    };
    const had = floaters();
    expect(had, 'premise: five floaters on the two cards').to.equal(5);
    const read: Array<number> = [had];
    const look = async (ms: number): Promise<void> => {
      for (let t = 0; t < ms; t += 100) {
        await live.advance(100);
        if (read[read.length - 1] !== floaters()) {
          read.push(floaters());
        }
      }
    };
    const age = await trade(live, viewer);
    await look(12_000);
    expect(bottleServer().seatTruth(viewer).gameAge, `the trade was sent (${state()})`).to.not.equal(age);
    expect(live.view()?.preselectParkedRoles, `premise: the named card waits parked behind the discard (${state()})`).to.deep.equal(['card']);
    for (let i = 0; i < 20 && live.view()?.preselectParkedRoles !== undefined; i++) {
      const offered = live.offered();
      await live.press(offered.some((o) => o.key === 'KeyX' && /confirm|discard/i.test(o.label)) ? 'KeyX' :
        offered.some((o) => /Take all/i.test(o.label)) ? 'Escape' : 'Enter');
      await look(1_200);
    }
    await look(15_000);
    const lies = live.lines().filter((line) => /rail-truth/.test(line));
    expect({read, lies}, 'five until they are paid, seven from then on — never less, never back; and the page\'s own judge names nobody')
      .to.deep.equal({read: [5, 7], lies: []});
  });

  it('…and an income no card of the trader\'s can hold flies nothing: the server pays nobody, and the page names no scene that held it', async () => {
    const table = await bottleServer().bootFixture('water-hauling', (game) => {
      const luna = (game.colonies as unknown as Array<EditedColony>).find((c) => c.name === ColonyName.LUNA)!;
      luna.name = ColonyName.ENCELADUS;
      luna.trackPosition = 4; // microbes, and this table's trader has no card for them
    });
    const {live, viewer, state} = await atTheGrid(table, /Enceladus/);
    const age = await trade(live, viewer);
    expect(await live.until(() => bottleServer().seatTruth(viewer).gameAge !== age, 10_000, 100), `the trade was sent (${state()})`).to.equal(true);
    await live.advance(12_000);
    const held = live.pageModules.consoleResourceTransfer.panelRewardHold.cardRes;
    expect({held: held['microbe'] ?? 0, lies: live.lines().filter((line) => /rail-truth/.test(line))}).to.deep.equal({held: 0, lies: []});
  });
});
