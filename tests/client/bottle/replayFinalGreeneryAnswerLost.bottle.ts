/*
 * THE CELL OF AN ANSWER THAT LANDED IS NOT OFFERED AGAIN (#569 — the storm's game 7000037: «Space not available», by the server's own words).
 *
 * A final greenery is sent, the server places it, and its answer is lost. A minute later the page gives the press up, puts the pick back out as it was
 * (`task-space-commit`) and fetches the state: the server asks for the NEXT final greenery, a question that reads the same to the letter. The pick kept
 * the cells of the one that was answered, its own tile among them, and A sent it there once more. The pick follows the question that stands
 * (`taskSpacePick.ts`), as the plants' does.
 */
import {expect} from 'chai';
import type {SerializedGame} from '@/server/SerializedGame';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const FINAL = 'Place any final greenery from plants';
const isInput = (method: string, url: string): boolean => method === 'POST' && url.includes('player/input');

describe('replay · a final greenery whose answer was lost', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  const asked = (live: ConsoleBottle): string => String((live.view()?.waitingFor as {title?: unknown} | undefined)?.title ?? '');
  const cells = (live: ConsoleBottle): number => (live.view()?.game.spaces ?? []).filter((space) => space.tileType === 0 && space.color === live.view()?.thisPlayer.color).length;
  const told = (live: ConsoleBottle): string => `«${live.bar()}» · asked «${asked(live)}» · greeneries ${cells(live)} · plants ${live.view()?.thisPlayer.plants}`;

  /** A by its own word, until the pick is locked on a cell and the next A sends it; where A offers nothing (no cell of the question's) — on over the board, row by row. */
  async function toTheConfirm(live: ConsoleBottle): Promise<boolean> {
    const verb = (): string => live.offered().find((offer) => offer.key === 'Enter')?.label ?? '';
    for (let i = 0; i < 160; i++) {
      const a = verb();
      if (/confirm placement/i.test(a)) {
        return true;
      }
      if (a !== '') {
        await live.press('Enter');
        await live.advance(900);
      }
      if (verb() === a) {
        await live.press(i % 10 === 9 ? 'ArrowDown' : i % 20 < 10 ? 'ArrowRight' : 'ArrowLeft');
        await live.advance(200);
      }
    }
    return false;
  }

  it('the next one is asked with its own cells: the tile just placed is not among them, and nothing is refused', async () => {
    const table = await bottleServer().bootFixture('finale-rich-2p', (game: SerializedGame) => {
      game.oxygenLevel = 14; // (the temperature at +8 °C and the nine oceans stand there already)
      game.players[0].plants = 60;
    });
    const [viewer, other] = table.seats.map((seat) => seat.id);
    const live = await bootBottle(table);
    await live.advance(8_000);
    let seed = 3;
    for (let i = 0; i < 400 && asked(live) !== FINAL; i++) {
      for (const seat of [viewer, other]) {
        if (bottleServer().seatTruth(seat).waitingFor !== undefined && asked(live) !== FINAL) {
          await bottleServer().seatAnswersRandomly(seat, seed++, 1);
          await live.advance(1_500);
        }
      }
    }
    expect(asked(live), 'the final greenery is asked').to.equal(FINAL);
    await live.advance(6_000);

    expect(await toTheConfirm(live), `a cell is locked — ${told(live)}`).to.equal(true);
    const before = cells(live);
    live.wire.faultNext(isInput, 'lost');
    await live.press('Enter');
    await live.advance(66_000);
    expect(cells(live), `the server took it, and the page has heard — ${told(live)}`).to.equal(before + 1);
    expect(asked(live), 'the next final greenery is asked, word for word').to.equal(FINAL);

    expect(await toTheConfirm(live), `a cell is locked again — ${told(live)}`).to.equal(true);
    await live.press('Enter');
    await live.advance(9_000);
    expect(live.lines().filter((line) => line.includes('answer refused')), 'nothing the page offers is refused').to.deep.equal([]);
    expect(cells(live), `the second tile stands — ${told(live)}`).to.equal(before + 2);
    // (A server that went silent is said: that is the fault's own word.)
    expect(live.liveness().defects.map((defect) => defect.cls).filter((cls) => cls !== 'transport/server-silent'), 'nothing is filed').to.deep.equal([]);
  });
});
