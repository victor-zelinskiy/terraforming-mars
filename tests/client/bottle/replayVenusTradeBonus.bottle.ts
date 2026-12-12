/*
 * THE OWNER'S TRADE ON VENUS, REPLAYED (FREEZE ZERO — issues #401 · #402 · #403, the game of 2026-12-11 on the couch).
 *
 * The trader owns a settlement on Venus Redux and plays the alternative Venus board: one press raises the scale a step,
 * pays its rating, earns the bonus of the cell the step reached (chosen before the press) — and draws a card to discard
 * one. The settlement's discard is asked BEFORE the bonus, and the player reads. Three defects stood in that one trade:
 *  · #401 — the client read the commit's response as the one that paid the bonus («expected +1, applied +0»: untold);
 *    the server held the answer parked behind the discard;
 *  · #402 · #403 — the rating's thirty-two seconds ran while the player read, and fell into the marker's own glide.
 *
 * The replay reads for forty-five seconds on the discard, answers it, and holds the page to three facts: no story said
 * untold, no story cut by a clock, and what the rail shows at rest is what the server has.
 * The fixture is Water Hauling's table with Venus Redux for Luna, the synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {ColonyName} from '@/common/colonies/ColonyName';
import {RATING_RAIL_KEY} from '@/client/console/resourceTransfer/resourceTransferModel';

type EditedColony = {name: string, colonies: Array<string>, trackPosition: number};

describe('replay · a trade on Venus: the bonus waits behind the settlement\'s discard, the player reads', function() {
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

  it('told whole: the bonus\'s token comes with the discard\'s answer, the rating\'s with the board — nothing untold, nothing cut', async () => {
    const table = await bottleServer().bootFixture('water-hauling', (game) => {
      const luna = (game.colonies as unknown as Array<EditedColony>).find((c) => c.name === ColonyName.LUNA)!;
      luna.name = ColonyName.VENUS_REDUX;
      luna.trackPosition = 1; // the 2nd cell pays nothing: the income is the fixed step alone
      luna.colonies = [game.players[0].id];
      game.venusScaleLevel = 16;
      game.gameOptions.venusNextExtension = true;
      game.gameOptions.altVenusBoard = true;
    });
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    const log: Array<string> = [];
    const state = (): string => `${live.frames().join('>')} · bar «${live.bar()}»`;
    const grid = (): boolean => /^colonies:browse/.test(live.frames()[live.frames().length - 1] ?? '');
    expect(await pressUntil(live, 'Period', () => has('.con-quick'), 4), 'RT opens the quick wheel').to.equal(true);
    expect(await pressUntil(live, 'ArrowRight', grid, 3), `→ opens the trading grid (${state()})`).to.equal(true);
    await live.advance(1_500);
    const focused = (): string => doc().querySelector('.con-colonies__slot--focused')?.textContent ?? '';
    for (let i = 0; i < 8 && !/Venus/.test(focused()); i++) {
      await live.press('ArrowRight');
      await live.advance(300);
    }
    const age = bottleServer().seatTruth(viewer).gameAge;
    for (let i = 0; i < 30 && bottleServer().seatTruth(viewer).gameAge === age; i++) {
      const offered = live.offered();
      log.push(offered.map((o) => `${o.key}:${o.label}`).join(','));
      if (offered.some((o) => o.key === 'KeyX' && /Confirm trade/i.test(o.label))) {
        await live.press('KeyX');
        break;
      }
      await live.press(offered.some((o) => o.key === 'Enter') ? 'Enter' : 'ArrowDown');
      await live.advance(1_200);
    }
    expect(await live.until(() => bottleServer().seatTruth(viewer).gameAge !== age, 10_000, 20), `the trade was sent (${log.join(' / ')} · ${state()})`).to.equal(true);

    // THE PLAYER READS the card the settlement drew, for forty-five seconds.
    const bLabel = (): string => live.offered().find((o) => o.key === 'Escape')?.label ?? '-';
    expect(await live.until(() => /Take all/i.test(bLabel()), 12_000, 100), `the draw is presented (${state()})`).to.equal(true);
    const held = (): Record<string, number> => ({...live.pageModules.consoleResourceTransfer.panelRewardHold.stock});
    expect(held()[RATING_RAIL_KEY], 'premise: the step\'s rating is owed on the board').to.equal(1);
    await live.advance(45_000);
    expect(held()[RATING_RAIL_KEY], 'the player\'s time is not the rating\'s: it still waits for the board').to.equal(1);

    // …takes it, and answers the settlement's discard.
    await live.press('Escape');
    const discardAsked = (): boolean => /discard/i.test(live.bar());
    expect(await live.until(discardAsked, 12_000, 100), `the settlement's discard is asked (${state()})`).to.equal(true);
    // (…choosing for twenty seconds: a question ages the rating's debt, a reading did not — its thirty-two are not out.)
    await live.advance(20_000);
    expect(held()[RATING_RAIL_KEY], 'the rating still waits for the board').to.equal(1);
    for (let i = 0; i < 12 && discardAsked(); i++) {
      const offered = live.offered();
      await live.press(offered.some((o) => o.key === 'KeyX' && /confirm|discard/i.test(o.label)) ? 'KeyX' : 'Enter');
      await live.advance(1_200);
    }
    expect(discardAsked(), `the discard is answered (${state()})`).to.equal(false);

    // The board comes back, the marker glides, the tokens fly — and the rail at rest reads what the server has.
    expect(await live.until(() => live.frames().length === 0, 20_000, 100), `the trade has left (${state()})`).to.equal(true);
    await live.advance(15_000);
    const cut = live.lines().filter((line) => /\[story\] untold|degraded after|\[wait-graph\] ceiling (?:scale|venus)/.test(line));
    expect(cut, 'no story untold, none cut by a clock').to.deep.equal([]);
    expect(Object.entries(held()).filter(([, n]) => n !== 0), 'nothing is held at rest').to.deep.equal([]);
  });
});
