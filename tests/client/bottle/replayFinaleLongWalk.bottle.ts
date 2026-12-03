/*
 * PILOT-RULE finale-cut, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * The autopilots stop at the finale after a few dozen presses (40; 90 with rivals; the bottle at the loading curtain):
 * a long walk through the finale's screens is what the rule avoids, and the endgame's specs press their way to one
 * subject each. This replay walks it by the player's keys on the endgame's own rich table of two (`finale-rich-2p`),
 * its oxygen raised to the top (the temperature and the oceans stand there already), so the generation's passes end the
 * game. Both seats are answered through the server's door until the game is over; the viewer then presses a hundred
 * keys through the finale (A, X, the d-pad, the bumpers, Y, the looks, the wheels, B). Nothing reopens the game, the
 * finale stands at the end, and nothing breaks on the way. Synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;

describe('replay · a hundred presses through the finale (pilot rule finale-cut)', function() {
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
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const finaleShown = (): boolean => {
    const el = doc().querySelector('.con-endgame');
    return el !== null && el.closest('[style*="display: none"]') === null;
  };

  it('the rich table of two brought to its end: a hundred presses through the finale, and the finale still stands', async () => {
    const table = await bottleServer().bootFixture('finale-rich-2p', (game) => {
      game.oxygenLevel = 14; // (the temperature at +8 °C and the nine oceans stand there already)
    });
    const [viewer, other] = table.seats.map((seat) => seat.id);
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    // The end by the server's door: whoever is asked answers (a pass whenever one is offered), until the game is over.
    let seed = 3;
    for (let i = 0; i < 400 && bottleServer().seatTruth(viewer).phase !== 'end'; i++) {
      for (const seat of [viewer, other]) {
        if (bottleServer().seatTruth(seat).waitingFor !== undefined) {
          await bottleServer().seatAnswersRandomly(seat, seed++, 1);
        }
      }
      await live.advance(300);
    }
    expect(bottleServer().seatTruth(viewer).phase, 'the game is over').to.equal('end');
    for (let i = 0; i < 30 && !finaleShown(); i++) {
      await live.advance(1_000);
    }
    expect(finaleShown(), `the finale stands (frames ${live.frames().join(' > ')}, bar «${live.bar()}»)`).to.equal(true);
    const keys: ReadonlyArray<BottleKey> = ['KeyX', 'Enter', 'ArrowRight', 'ArrowRight', 'KeyE', 'ArrowDown', 'KeyQ', 'Escape', 'ArrowLeft', 'KeyY', 'KeyY',
      'ArrowUp', 'Enter', 'Escape', 'KeyC', 'Escape', 'KeyR', 'Escape', 'ArrowRight', 'Period', 'Escape', 'Comma', 'Escape'];
    const seen = new Set<string>();
    const bars = new Set<string>();
    // WALKS PILOT-RULE finale-cut
    for (let i = 0; i < 100; i++) {
      await live.press(keys[i % keys.length]);
      await live.advance(600);
      seen.add(live.frames()[0] ?? (finaleShown() ? 'finale' : 'home'));
      bars.add(live.bar().replace(/\s+/g, ' ').slice(0, 40));
    }
    await live.advance(5_000);
    expect(bottleServer().seatTruth(viewer).phase, 'still the end — nothing reopened the game').to.equal('end');
    expect(bars.size, `the walk moved through the finale's screens (bars: ${[...bars].join(' | ')})`).to.be.greaterThan(1);
    // B folds the finale aside to read the board (its frame stays): the finale is never LOST — the way back is its own A.
    const back: Array<string> = [];
    const why = (): string => {
      const el = doc().querySelector('.con-endgame');
      const hider = el?.closest('[style*="display: none"]') ?? null;
      return `endgame ${el === null ? 'absent' : hider === null ? 'shown' : `hidden by ${hider.className.toString().slice(0, 60)}`}, bar «${live.bar().replace(/\s+/g, ' ').slice(0, 80)}», offered ${live.offered().map((o) => `${o.key}:${o.label}`).join(',')}`;
    };
    // (The way back is what the bar offers: B «Close» / «Back» off a sheet or a look over the finale, A only where it
    // names a return to the finale folded aside.)
    for (let i = 0; i < 6 && !finaleShown(); i++) {
      const offered = live.offered();
      const ret = offered.find((o) => o.key === 'Enter' && /Return|Back to|Вернуться/i.test(o.label));
      // (At the final state's board home, B «Game results» is the way back to the finale folded aside.)
      const close = offered.find((o) => o.key === 'Escape' && /Close|Back|Game results|Закрыть|Назад|Итоги/i.test(o.label));
      const key: BottleKey = ret !== undefined ? 'Enter' : close !== undefined ? 'Escape' : 'Enter';
      back.push(`${key === 'Enter' ? 'A' : 'B'} «${(key === 'Enter' ? ret?.label : close?.label) ?? '-'}» [${why()}]`);
      await live.press(key);
      await live.advance(1_500);
    }
    expect({frame: live.frames()[0], shown: finaleShown()}, `the finale stands at the end, or comes back by its own way back (${back.join(' / ') || 'standing'}; screens ${[...seen].join(', ')})`)
      .to.deep.equal({frame: 'endgame:browse', shown: true});
    expect(live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d)), `nothing broke on the way (screens ${[...seen].join(', ')})`).to.deep.equal([]);
  });
});
