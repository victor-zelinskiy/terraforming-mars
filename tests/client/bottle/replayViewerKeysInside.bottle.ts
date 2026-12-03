/*
 * PILOT-RULE viewer-keys, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * Inside the fullscreen card viewer the autopilots' general picker presses only B and the arrows (`console-autopilot`
 * and `autopilot.ts`, «A LOOK STANDS OPEN»): the bumpers, Y and X there are what the rule avoids, and no test pressed
 * them inside the viewer during a game (the per-game history's pages, the campaign's interlude — elsewhere). This
 * replay walks it by the player's keys: the hand's album, X opens the viewer on the card under the cursor; → turns a
 * page (the counter moves); RB and LB turn its cards inside it, Y changes nothing of it, X — the look's own key — closes
 * it, X opens it again, and B closes it onto the album as it was. The fixture of the payout's own replays (`habitat-science-pluto2`),
 * synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;

describe('replay · the bumpers, Y and X inside the card viewer (pilot rule viewer-keys)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  const open = (): boolean => has('dialog.con-zoom[open], dialog.card-zoom-dialog[open]');
  const counter = (): string => doc().querySelector('.card-zoom-counter__current')?.textContent?.trim() ?? '';
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 6): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(900);
    }
    return done();
  }

  it('the hand\'s album: X opens the viewer, → turns a page, RB · LB · Y inside it, X closes it, X opens it, B closes it', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('habitat-science-pluto2'), {layout: 'synthetic'});
    await live.advance(8_000);
    const reach = [await pressUntil(live, 'Period', () => has('.con-quick'), 6), await pressUntil(live, 'Enter', () => /^hand:browse/.test(live.frames()[0] ?? ''), 4)];
    expect(reach, `the hand's album stands (frames ${live.frames().join(' > ')})`).to.deep.equal([true, true]);
    await live.advance(1_500);
    const cursor = doc().querySelector('.con-hand__slot--focused, .con-hand__slot--selected')?.getAttribute('data-zoom-slot') ?? '';
    expect(await pressUntil(live, 'KeyX', open, 3), `X opens the viewer on «${cursor}»`).to.equal(true);
    await live.advance(800);
    const first = counter();
    await live.press('ArrowRight');
    await live.advance(900);
    expect(counter(), `→ turns a page (counter «${first}» → «${counter()}»)`).to.not.equal(first);
    const inside: Array<string> = [];
    const at = Number(counter());
    // WALKS PILOT-RULE viewer-keys
    const rb = await live.press('KeyE');
    await live.advance(900);
    inside.push(`RB: ${rb} · page «${counter()}»`);
    expect({open: open(), page: Number(counter())}, `RB turns to the next card inside the viewer (${inside.join(' / ')})`).to.deep.equal({open: true, page: at + 1});
    const lb = await live.press('KeyQ');
    await live.advance(900);
    inside.push(`LB: ${lb} · page «${counter()}»`);
    expect({open: open(), page: Number(counter())}, `LB turns back (${inside.join(' / ')})`).to.deep.equal({open: true, page: at});
    const y = await live.press('KeyY');
    await live.advance(900);
    inside.push(`Y: ${y} · open ${open()} · page «${counter()}»`);
    expect({open: open(), page: Number(counter())}, `Y changes nothing of the viewer (${inside.join(' / ')})`).to.deep.equal({open: true, page: at});
    // X is the look's own key: inside the viewer it closes it, onto the album as it stood.
    expect(await pressUntil(live, 'KeyX', () => !open(), 2), `X closes the viewer (${inside.join(' / ')})`).to.equal(true);
    expect(await pressUntil(live, 'KeyX', open, 2), 'X opens it again').to.equal(true);
    expect(await pressUntil(live, 'Escape', () => !open(), 3), `B closes it (${inside.join(' / ')})`).to.equal(true);
    expect(live.frames()[0], 'the album stands where it stood').to.match(/^hand:browse/);
    expect(live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d)), 'nothing broke on the way').to.deep.equal([]);
  });
});
