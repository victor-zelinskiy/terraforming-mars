/*
 * PILOT-RULE no-dpad-repeat, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * Neither pilot ever HOLDS the d-pad: the browser's taps (`hands.tap`), the bottle's key goes down and up in one task —
 * so the auto-repeat a held stick or arrow sends never reached the product under a pilot, and no test walked it (a held
 * ArrowRight only ARMS the wheel). This replay holds it as the system does: one keydown, then keydowns marked `repeat`
 * every 50 ms of the bottle's clock, then the keyup. In the hand's album a held → walks the cursor along the cards (the
 * repeats move it, not only the first press) and a held ← brings it back; the album stays whole. The fixture of the
 * payout's own replays (`habitat-science-pluto2`), synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;

describe('replay · the d-pad held: its auto-repeat walks the album (pilot rule no-dpad-repeat)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const win = (): Window => (globalThis as unknown as {window: Window}).window;
  const doc = (): Document => win().document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  const focused = (): string => doc().querySelector('.con-hand__slot--focused, .con-hand__slot--selected')?.getAttribute('data-zoom-slot') ?? '';
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 8): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(1_000);
    }
    return done();
  }
  /** The key HELD: down, `repeats` auto-repeats 50 ms apart, up — and every focus the cursor stood on meanwhile. */
  async function hold(live: ConsoleBottle, key: 'ArrowRight' | 'ArrowLeft', repeats: number): Promise<Array<string>> {
    const KeyEvent = (globalThis as unknown as {KeyboardEvent: new (type: string, init: object) => Event}).KeyboardEvent;
    const seen = [focused()];
    win().dispatchEvent(new KeyEvent('keydown', {code: key, key, bubbles: true, cancelable: true}));
    await live.advance(400);
    seen.push(focused());
    for (let i = 0; i < repeats; i++) {
      win().dispatchEvent(new KeyEvent('keydown', {code: key, key, repeat: true, bubbles: true, cancelable: true}));
      await live.advance(50);
      seen.push(focused());
    }
    win().dispatchEvent(new KeyEvent('keyup', {code: key, key, bubbles: true, cancelable: true}));
    await live.advance(600);
    seen.push(focused());
    return seen.filter((name, i) => i === 0 || name !== seen[i - 1]);
  }

  it('the hand\'s album: a held → walks the cursor along the cards, a held ← brings it back — the album whole, nothing broken', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('habitat-science-pluto2'), {layout: 'synthetic'});
    await live.advance(8_000);
    const reach = [await pressUntil(live, 'Period', () => has('.con-quick'), 6), await pressUntil(live, 'Enter', () => /^hand:browse/.test(live.frames()[0] ?? ''), 4)];
    expect(reach, `the hand's album stands (frames ${live.frames().join(' > ')})`).to.deep.equal([true, true]);
    await live.advance(1_500);
    const start = focused();
    const cards = doc().querySelectorAll('.con-hand__slot').length;
    // WALKS PILOT-RULE no-dpad-repeat
    const right = await hold(live, 'ArrowRight', 12);
    const left = await hold(live, 'ArrowLeft', 12);
    const walk = `start «${start}» of ${cards} cards · → held ${right.join(' → ')} · ← held ${left.join(' → ')}`;
    expect(cards, `the premise: enough cards for a held walk (${walk})`).to.be.greaterThan(3);
    expect(right.length, `a held → walks the cursor through more than one card — the repeats move it (${walk})`).to.be.greaterThan(2);
    expect(left[left.length - 1], `a held ← brings it back to where it started (${walk})`).to.equal(start);
    expect(live.frames()[0], 'the album stands').to.match(/^hand:browse/);
    expect(live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d)), 'nothing broke on the way').to.deep.equal([]);
  });
});
