/*
 * A SCENE ON A PAGE THAT PAINTS A FRAME A SECOND IS WORKING, NOT LEAKED (FREEZE ZERO — issues #89 · #433 · #434).
 *
 * CI's two-window monkey (`fz0` · `duo`, `nationalist-movement`): the card is played from the hand, and the Parliament it
 * hosts tells the rally of the neutral delegates. The window behind painted ONE FRAME A SECOND, and GSAP books such a gap
 * as 33 ms — so the rally's few seconds of motion need minutes of the wall. The foreground watchdog knows it: a hold's
 * age is the time the page PAINTED. The liveness arbiter read the same age off the wall: twenty seconds in it stopped
 * counting the rally as a motion in flight, named a stall ten seconds later, and its ladder took the scene down — the
 * rally's hold and the rail's price with it — for a player who had done nothing.
 *
 * The law: one age of a hold, for every judge of it — the painted one.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const CARD = 'Nationalist Movement';
/** The PAGE's document (the bottle's jsdom), never the process's. */
const pageDocument = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;

describe('A SCENE ON A PAGE THAT PAINTS A FRAME A SECOND IS WORKING, NOT LEAKED (#89 · #433 · #434)', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });

  const nets = (live: ConsoleBottle): Array<string> =>
    live.lines().filter((line) => /\[liveness\] stall|\[console-foreground-watchdog\]|outlived its ceiling|\[animation-hold\]/.test(line));

  it('the rally of the neutral delegates, told at one frame a second: it plays to its own end — no stall is named, no net takes it down', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('nationalist-movement'));
    await live.advance(4_000);
    // The road in: RT, A — the hand; the cursor onto the card; A — its composer; A — the play.
    await live.press('Period');
    await live.advance(250);
    await live.press('Enter');
    await live.advance(1_500);
    const cursor = (): string | undefined => pageDocument().querySelector('.con-hand__slot--selected')?.getAttribute('data-zoom-slot') ?? undefined;
    for (let i = 0; i < 6 && cursor() !== CARD; i++) {
      await live.press('ArrowRight');
      await live.advance(300);
    }
    expect(cursor(), 'the cursor stands on the card').to.equal(CARD);
    await live.advance(2_000);
    await live.press('Enter');
    expect(await live.until(() => live.frames().join('>') === 'hand:configure' && /Play card/.test(live.bar()), 6_000, 100), `the composer stands · ${live.frames().join('>')} «${live.bar()}»`).to.equal(true);
    await live.advance(900);
    await live.press('Enter');
    expect(await live.until(() => live.frames().join('>') === 'hand:committed>parliament:executing', 8_000, 50), `the Parliament tells the rally · ${live.frames().join('>')}`).to.equal(true);
    // FROM HERE THE WINDOW IS BEHIND ANOTHER ONE: a frame a second, no event says so.
    let seconds = 0;
    for (; seconds < 400 && live.frames().includes('parliament:executing'); seconds++) {
      await live.away(984, false);
      await live.advance(16);
    }
    process.stderr.write(`R ${seconds} s · frames ${live.frames().join('>') || '-'} · holds ${live.ready().holds.join(',')} · ${nets(live).join(' ‖ ').slice(0, 1500)}\n`);
    expect(seconds, 'the rally does outlive twenty seconds of the wall — the class\'s own condition').to.be.greaterThan(20);
    expect(nets(live), 'nobody took a working scene for a leak').to.deep.equal([]);
    expect(live.frames().includes('parliament:executing'), `the rally played to its own end · ${live.frames().join('>')}`).to.equal(false);
    // Back in front: the flow goes on, and the player can act.
    await live.advance(15_000);
    expect(live.liveness().why, `the player can act, and nothing was filed · frames ${live.frames().join('>') || '-'} «${live.bar()}»`).to.deep.equal([]);
  });
});
