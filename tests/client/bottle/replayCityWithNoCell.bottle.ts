/*
 * A CITY THAT ASKS NO CELL IS PAID WITH THE CARD (the pilot's game 315514, 2026-12-29 — Luna Metropolis beside Tharsis Republic).
 *
 * Phobos Space Haven stands on its own reserved place: nobody is asked where. What Rover Construction pays for it stood on the sheet as «After the tile is
 * placed», a moment this play never has, and the price beside it promised two M€ less than the purse came to.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('replay · a city on its own reserved place, and the card that answers cities', function() {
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
  async function pressUntil(live: ConsoleBottle, key: Parameters<ConsoleBottle['press']>[0], done: () => boolean, times: number, pause = 700): Promise<boolean> {
    for (let i = 0; i < times && !done(); i++) {
      await live.press(key);
      await live.advance(pause);
    }
    return done();
  }

  it('Phobos Space Haven with Rover Construction: what the sheet promises is what the purse comes to, and every token is told', async () => {
    const table = await bottleServer().bootFixture('effect-forecast');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(4_000);
    expect([await pressUntil(live, 'Period', () => has('.con-quick'), 6), await pressUntil(live, 'Enter', () => /^hand:browse/.test(live.frames()[0] ?? ''), 4)],
      'the hand\'s album stands').to.deep.equal([true, true]);
    await live.advance(1_200);
    const onCard = (): boolean => (doc().querySelector('.con-hand__slot--selected')?.getAttribute('data-zoom-slot') ?? '').includes('Phobos Space Haven');
    expect(await pressUntil(live, 'ArrowRight', onCard, 12), 'the cursor reaches the card').to.equal(true);
    expect(await pressUntil(live, 'Enter', () => has('.con-composer--play'), 2, 2_500), `A opens its sheet — «${live.bar()}»`).to.equal(true);
    const before = live.view()!.thisPlayer.megacredits;
    // (The price's own line says what is left; the answers beside it say what comes back.)
    const chips = [...doc().querySelectorAll('[data-chip-pool="stock/megacredits"]')].map((el) => ({
      step: el.getAttribute('data-chip-step') ?? undefined, now: el.getAttribute('data-chip-now') ?? undefined, then: el.getAttribute('data-chip-then') ?? undefined,
    }));
    expect(chips.filter((chip) => chip.step === '2').length, `the sheet says the +2 of Rover Construction as the press's own — ${JSON.stringify(chips)}`).to.be.greaterThan(0);
    expect(await pressUntil(live, 'Enter', () => bottleServer().seatPlayed(viewer).includes('Phobos Space Haven'), 4, 1_500), `the card is played — «${live.bar()}»`).to.equal(true);
    await live.advance(16_000);
    const price = chips.find((chip) => chip.now !== undefined && chip.then !== undefined);
    expect(live.view()!.thisPlayer.megacredits - before, 'the purse').to.equal(Number(price?.then) - Number(price?.now) + 2);
    expect(live.truth().lies, 'the judge of what is shown').to.deep.equal([]);
    expect(live.liveness().defects.map((defect) => defect.cls).filter((cls) => !/board-glide|board-fit|board-geometry/.test(cls))).to.deep.equal([]);
  });
});
