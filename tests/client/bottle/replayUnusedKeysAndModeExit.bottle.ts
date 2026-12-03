/*
 * TWO HOLES OF THE PILOTS' HANDS, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * `unused-keys` — four keys of the console's key bridge are pressed by neither pilot: NumpadEnter (A), `[` and `]` (LB
 * and RB) and M (the Menu button, the system overlay). This replay presses each: NumpadEnter opens what A opens, `]` and
 * `[` turn the card viewer's cards as RB and LB do, M opens the system overlay and B closes it.
 * `mode-exit` — the pilots leave a mode of the board (L3's inspection, R3's all cells) by its OWN stick, never by B. B
 * out of each is what the rule avoids, and the dossier's spec leaves by the stick. This replay enters L3's inspection
 * and leaves it by B, then R3's all cells and leaves them by B — home stands each time, nothing asked was answered.
 * The fixture of the payout's own replays (`habitat-science-pluto2`), synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;

describe('replay · the keys no pilot presses, and B out of the board\'s modes', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const win = (): Window => (globalThis as unknown as {window: Window}).window;
  const doc = (): Document => win().document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 6): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(900);
    }
    return done();
  }
  /** A key of the bridge no BottleKey names — down and up in one task, as the bottle presses every key. */
  async function raw(live: ConsoleBottle, code: string): Promise<void> {
    const KeyEvent = (globalThis as unknown as {KeyboardEvent: new (type: string, init: object) => Event}).KeyboardEvent;
    win().dispatchEvent(new KeyEvent('keydown', {code, key: code, bubbles: true, cancelable: true}));
    win().dispatchEvent(new KeyEvent('keyup', {code, key: code, bubbles: true, cancelable: true}));
    await live.advance(900);
  }
  const broken = (live: ConsoleBottle): Array<string> => live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d));
  const atHome = (live: ConsoleBottle): boolean => live.frames().length === 0 && !has('.con-quick');

  it('NumpadEnter, [ , ] and M — each does what its button does', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('habitat-science-pluto2'), {layout: 'synthetic'});
    await live.advance(8_000);
    // WALKS PILOT-RULE unused-keys
    expect(await pressUntil(live, 'Period', () => has('.con-quick'), 4), 'RT opens the quick wheel').to.equal(true);
    await raw(live, 'NumpadEnter');
    expect(live.frames()[0] ?? '', `NumpadEnter on the wheel's centre opens the hand, as A does (bar «${live.bar()}»)`).to.match(/^hand:browse/);
    // `]` and `[` where RB and LB act: inside the card viewer, they turn its cards.
    const viewer = (): boolean => has('dialog.con-zoom[open], dialog.card-zoom-dialog[open]');
    const counter = (): number => Number(doc().querySelector('.card-zoom-counter__current')?.textContent?.trim() ?? 'NaN');
    expect(await pressUntil(live, 'KeyX', viewer, 3), 'X opens the viewer').to.equal(true);
    await live.advance(800);
    const at = counter();
    await raw(live, 'BracketRight');
    const right = counter();
    await raw(live, 'BracketLeft');
    const left = counter();
    expect({right, left}, `] turns to the next card as RB does, [ back as LB (${at} → ${right} → ${left})`).to.deep.equal({right: at + 1, left: at});
    await pressUntil(live, 'Escape', () => !viewer(), 3);
    await pressUntil(live, 'Escape', () => atHome(live), 4);
    await raw(live, 'KeyM');
    expect(has('.con-sys--menu'), 'M opens the system overlay').to.equal(true);
    expect(await pressUntil(live, 'Escape', () => !has('.con-sys--menu'), 3), 'B closes it').to.equal(true);
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });

  it('L3\'s inspection and R3\'s all cells, each left by B — home stands, nothing answered', async () => {
    const table = await bottleServer().bootFixture('habitat-science-pluto2');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    const asked = bottleServer().seatTruth(viewer);
    const modes: Array<string> = [];
    // WALKS PILOT-RULE mode-exit
    // A mode of the board stands at home (no frame) with a bar of its own — the home's bar is read before it.
    const homeBar = live.bar();
    const inMode = (): boolean => live.frames().length === 0 && live.bar() !== homeBar;
    for (const [stick, what] of [['KeyC', 'L3 — the board inspection'], ['KeyV', 'R3 — every cell']] as const) {
      await live.press(stick);
      await live.advance(1_000);
      const entered = inMode();
      const bar = live.bar();
      await live.press('Escape');
      await live.advance(1_000);
      const left = await live.until(() => atHome(live) && live.bar() === homeBar, 3_000, 50);
      modes.push(`${what}: entered ${entered} (bar «${bar}») → left ${left}`);
      expect({entered, left}, `${what} entered, then left by B (${modes.join(' / ')})`).to.deep.equal({entered: true, left: true});
    }
    const stood = bottleServer().seatTruth(viewer);
    expect({waitingFor: stood.waitingFor, promptId: stood.promptId}, 'nothing asked was answered').to.deep.equal({waitingFor: asked.waitingFor, promptId: asked.promptId});
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });
});
