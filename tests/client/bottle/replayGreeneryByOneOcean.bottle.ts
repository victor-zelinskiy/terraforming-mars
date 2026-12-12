/*
 * A GREENERY BESIDE ONE OCEAN PAYS ITS TWO M€ ONCE — `invariant/rail-truth/stock`, «the scenes of one answer hold +4, the
 * server paid +2» (the autopilot in a real browser: games 251036, 251048, 251053, six times in forty-eight games).
 *
 * The conversion raises the oxygen, so the player's rating rises by one, and the ocean beside the tile pays two M€. The
 * scale's beat used to tell the ruling Greens' answer by its NUMBER — two M€ per rating step — and took the ocean's two
 * for it, on a table with no Parliament at all: the row stood two M€ below its own number and two chips said «+2».
 * Two oceans pay four, and four is no answer to one step: only the greenery beside ONE ocean met it.
 */
import {expect} from 'chai';
import type {SerializedGame} from '@/server/SerializedGame';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('a greenery beside one ocean: the ocean\'s M€ are held once', function() {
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
  });

  /** The table's water: the named cells under an ocean tile, every other one dry. */
  const water = (ids: ReadonlyArray<string>) => (game: SerializedGame): void => {
    for (const space of game.board.spaces as unknown as Array<{id: string, spaceType: string, tile?: {tileType: number}}>) {
      if (space.spaceType === 'ocean') {
        space.tile = ids.includes(space.id) ? {tileType: 1} : undefined;
      }
    }
  };

  async function convertThePlants(ids: ReadonlyArray<string>): Promise<{live: ConsoleBottle, paid: number, heldMost: number}> {
    const live = await bootBottle(await bottleServer().bootFixture('price-fold-bot', water(ids)));
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
    };
    const stock = (): Record<string, number> => live.pageModules.consoleResourceTransfer.panelRewardHold.stock;
    await live.advance(5_000);
    const before = live.view()?.thisPlayer.megacredits ?? 0;
    await press('Comma', 900);
    await press('ArrowLeft', 2_000);
    await press('Enter', 1_200);
    await live.press('Enter');
    let heldMost = 0;
    for (let i = 0; i < 300; i++) {
      heldMost = Math.max(heldMost, stock()['megacredits'] ?? 0);
      await live.advance(50);
    }
    expect(live.view()?.thisPlayer.plants, `the plants are converted (bar «${live.bar()}»)`).to.be.lessThan(8);
    return {live, paid: (live.view()?.thisPlayer.megacredits ?? 0) - before, heldMost};
  }

  for (const [ids, pays] of [[['33'], 2], [['32', '33'], 4]] as const) {
    it(`${ids.length} ocean${ids.length === 1 ? '' : 's'} beside it: ${pays} M€ paid, ${pays} held`, async () => {
      const {live, paid, heldMost} = await convertThePlants(ids);
      const lies = live.lines().filter((line) => /rail-truth|told twice/.test(line));
      expect({paid, heldMost, lies}).to.deep.equal({paid: pays, heldMost: pays, lies: []});
      expect(live.liveness().defects.map((defect) => defect.cls), 'nothing is filed').to.deep.equal([]);
    });
  }
});
