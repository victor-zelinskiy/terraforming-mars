/*
 * PILOT-RULE no-look-reopen, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * The bottle's autopilot never opens a look straight after closing one with B (`autopilot.ts`, «A LOOK JUST CLOSED IS
 * NOT OPENED AGAIN AT ONCE» — its thumb once walked X · B · X · B to the end of a question's budget). That cycle is what
 * the rule avoids, and no test walked it. This replay does, by the player's keys: in «Действия карт» X opens the
 * focused card's look, B closes it, X opens it again at once — three times — and the surface under it stays the one it
 * was: the cursor on its card, A opening the card's composer. The fixture of the payout's own replays
 * (`habitat-science-pluto2`), synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;

describe('replay · a look closed and opened again at once, three times (pilot rule no-look-reopen)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  const focused = (): string => doc().querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') ?? '';
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 8): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(1_000);
    }
    return done();
  }

  it('«Действия карт»: X · B · X · B · X · B on the focused card — the look opens and closes each time, the grid stands as it was', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('habitat-science-pluto2'), {layout: 'synthetic'});
    await live.advance(8_000);
    const reach = [
      await pressUntil(live, 'Period', () => has('.con-quick'), 6),
      await pressUntil(live, 'ArrowUp', () => has('.con-cardactions'), 6),
      await pressUntil(live, 'ArrowDown', () => focused() === 'Habitat Science', 8),
    ];
    expect(reach, `the cursor on Habitat Science in «Действия карт» (at «${focused()}»)`).to.deep.equal([true, true, true]);
    const cycles: Array<string> = [];
    for (const cycle of [1, 2, 3]) {
      // WALKS PILOT-RULE no-look-reopen
      await live.press('KeyX');
      const opened = await live.until(() => has('dialog.con-zoom[open]'), 3_000, 50);
      await live.advance(600);
      await live.press('Escape');
      const closed = await live.until(() => !has('dialog.con-zoom[open]'), 3_000, 50);
      cycles.push(`${cycle}: opened ${opened} closed ${closed} at «${focused()}»`);
      expect({opened, closed, at: focused()}, `cycle ${cycle} (${cycles.join(' / ')})`).to.deep.equal({opened: true, closed: true, at: 'Habitat Science'});
    }
    expect(live.frames()[0], 'the grid stands where it stood').to.match(/^card-actions:browse/);
    expect(await pressUntil(live, 'Enter', () => has('.con-cardactions__stagewrap .con-composer--stage'), 4), 'and A still opens the card\'s composer').to.equal(true);
    expect(live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d)), 'nothing broke on the way').to.deep.equal([]);
  });
});
