/*
 * TWO CORPORATIONS OWE THEIR OPENING MOVES, AND THE START IS SET ASIDE BETWEEN THEM (the pilot's game 400120, clear weather, 2026-12-26).
 *
 * Merger: Philares lays its greenery, the server asks Splice's first action, and the player presses B while the answer to the first is still on
 * the table, then A on the plate. The start came back `performing` for Philares, which owed nothing more; the turn of the next corporation was
 * handed over at an edge, the edge had been before the scene was back, and neither the mount nor the heal knew it was due. A blank start that
 * takes no press, its park by the arbiter, the plate, A, a blank start: until the page was replaced.
 *
 * THE PROPERTY: whenever B falls, the start that comes back offers the second corporation's first action, and it is taken.
 */
import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

type SerializedSeat = {pendingInitialActions?: Array<string>, playedCards: Array<{name: string}>};

describe('replay · the second corporation\'s first action, after the start was set aside', function() {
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

  const owed = (live: ConsoleBottle): ReadonlyArray<string> => live.view()?.pendingInitialActions ?? [];
  const where = (live: ConsoleBottle): string => `owed ${owed(live).join(', ')} · frames ${live.frames().join('>')} · bar «${live.bar().slice(0, 90)}» · ` +
    `${JSON.stringify((window as unknown as {__conStartDiag?: () => {firstAct?: unknown}}).__conStartDiag?.().firstAct)}`;
  async function until(live: ConsoleBottle, key: BottleKey, done: () => boolean, what: string, tries = 10, ms = 1_500): Promise<void> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(ms);
    }
    expect(done(), `${what} — ${where(live)}`).to.equal(true);
  }

  for (const after of [100, 500, 1_200, 2_500]) {
    it(`B ${after} ms after the first one's answer`, async () => {
      const table = await bottleServer().bootFixture('first-action-philares-opening', (game) => {
        const seat = (game as unknown as {players: Array<SerializedSeat>}).players[0];
        seat.playedCards.push({name: CardName.SPLICE});
        seat.pendingInitialActions = [...(seat.pendingInitialActions ?? []), CardName.SPLICE];
      });
      const live = await bootBottle(table, {query: 'coverage=1', layout: 'synthetic'});
      await live.advance(8_000);
      expect([...owed(live)], 'the premise: both owe their opening move').to.have.members([CardName.PHILARES, CardName.SPLICE]);
      const takes = (): boolean => live.offered().some((verb) => verb.key === 'Enter' && /Take first action/i.test(verb.label));
      await until(live, 'Enter', takes, 'the first corporation\'s stage stands', 6);
      // Philares lays its greenery: A takes the action, A on a cell and A again.
      const asked = (): string | undefined => bottleServer().seatTruth(live.seatId).waitingFor;
      await until(live, 'Enter', () => asked() === 'space', 'the first action asks for a cell', 4);
      // (…and beside another seat's tile it pays Philares a resource of its choice: A places the unit, X confirms — each once the bar offers it.)
      const lit = (key: BottleKey, label: RegExp): boolean => live.offered().some((verb) => verb.key === key && label.test(verb.label));
      for (let ms = 0; ms < 40_000 && asked() !== 'or'; ms += 20) {
        if (ms % 700 === 0) {
          if (asked() === 'space' || lit('Enter', /Add here/i)) {
            await live.press('Enter');
          } else if (lit('KeyX', /Confirm|Collect|Take/i)) {
            await live.press('KeyX');
          }
        }
        await live.advance(20);
      }
      expect(asked(), `the greenery is laid, and the server asks the next corporation — ${where(live)}`).to.equal('or');
      await live.advance(after);
      await until(live, 'Escape', () => live.frames().length === 0, 'the start is set aside', 6, 500);
      await until(live, 'Enter', () => live.frames().includes('start:browse'), 'and taken back', 4, 1_000);
      expect(await live.until(takes, 12_000, 100), `the second corporation's first action is offered — ${where(live)}`).to.equal(true);
      await until(live, 'Enter', () => !owed(live).includes(CardName.SPLICE), 'and it is taken', 6);
      expect(live.liveness().defects.map((defect) => defect.cls).filter((cls) => !/board-glide|board-fit|board-geometry/.test(cls))).to.deep.equal([]);
    });
  }
});
