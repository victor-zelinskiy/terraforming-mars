import {expect} from 'chai';
import {oweWaveSeries, trackWave, WavesOwed} from '@/client/console/parliament/waveSeries';

/*
 * WAVES THAT GO ONE AFTER ANOTHER ARE ONE DEBT OF THEIR BEAT (the box's stand, 2026-12-13 — Industrialist Budget: «−10» and «+7» flew,
 * the «+4» of income stood on the rail 19 ms after the M€ landed and nothing told it). The next wave starts a tick after the
 * previous has landed: a beat whose storyboard was over by then found nothing in the air and let go what had not left.
 */
describe('a series of waves is one debt of its beat', () => {
  /** A tick between two waves, as the director leaves one (`nextTick` and the next painted frame). */
  const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

  /** Three waves in turn; what the beat would read at every tick: is something of it still owed? */
  async function paid(asSeries: boolean): Promise<Array<boolean>> {
    const beat: WavesOwed = {pending: 0};
    const looks: Array<boolean> = [];
    let over = false;
    const watcher = (async () => {
      while (!over) {
        looks.push(beat.pending > 0);
        await tick();
      }
    })();
    const told = asSeries ? oweWaveSeries(beat) : () => undefined;
    for (let wave = 0; wave < 3; wave++) {
      const flight = (async () => {
        await tick();
        await tick();
      })();
      trackWave(beat, flight);
      await flight;
      await tick();
      await tick();
    }
    told();
    expect(beat.pending, 'the last wave landed and the series told: nothing is owed').to.eq(0);
    over = true;
    await watcher;
    return looks.slice(1, -1);
  }

  it('owed from the first launch to the last landing — the ticks between two waves are the series\' own', async () => {
    expect(await paid(true)).to.not.include(false);
  });

  it('CONTROL — the waves alone leave gaps the beat reads as its end', async () => {
    expect(await paid(false)).to.include(false);
  });

  it('told once: however many ways out reach it, one debt is paid one time', () => {
    const beat: WavesOwed = {pending: 1};
    const told = oweWaveSeries(beat);
    told();
    told();
    expect(beat.pending).to.eq(1);
  });
});
