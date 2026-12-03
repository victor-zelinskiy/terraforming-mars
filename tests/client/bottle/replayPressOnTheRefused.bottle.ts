/*
 * THE PILOTS' TARGETS, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * The autopilots aim their A: in the hand's album at a card it can play (`hand-target`), in «Действия карт» at an
 * action that may run (`action-target`), among the standard projects at one that is offered and not futile
 * (`project-target`). A on a card, an action or a project the screen REFUSES is what those rules avoid, and no test
 * pressed it (the availability's own spec leads the eye; the futile spec buys nothing grey). These replays press it, by
 * the player's keys, on the fixture of the payout's own replays (`habitat-science-pluto2`) and the Media Center's poor table
 * (`martian-media-center-poor` — its action shown disabled), synthetic layout: each time
 * the press reaches the screen, nothing at all is sent, the screen stays where it stood, and the next legal press is
 * taken.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;
const isInput = (method: string, url: string): boolean => method === 'POST' && url.includes('player/input');

describe('replay · A on what the screen refuses (the pilots\' targets)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 8): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(800);
    }
    return done();
  }
  const posts = (live: ConsoleBottle): number => live.wire.log.filter((r) => isInput(r.method, r.url)).length;
  const broken = (live: ConsoleBottle): Array<string> => live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d));
  async function boot(fixture = 'habitat-science-pluto2'): Promise<ConsoleBottle> {
    const live = await bootBottle(await bottleServer().bootFixture(fixture), {layout: 'synthetic'});
    await live.advance(8_000);
    return live;
  }

  it('the hand\'s album: A on a card it cannot play sends nothing, and the album stands', async () => {
    const live = await boot();
    expect([await pressUntil(live, 'Period', () => has('.con-quick'), 6), await pressUntil(live, 'Enter', () => /^hand:browse/.test(live.frames()[0] ?? ''), 4)],
      'the hand\'s album stands').to.deep.equal([true, true]);
    await live.advance(1_200);
    const focusedSlot = (): Element | null => doc().querySelector('.con-hand__slot--selected');
    const onRefused = (): boolean => focusedSlot()?.classList.contains('con-hand__slot--unplayable') === true;
    expect(await pressUntil(live, 'ArrowRight', onRefused, 12), `the cursor reaches a card it cannot play (${doc().querySelectorAll('.con-hand__slot--unplayable').length} such)`).to.equal(true);
    const card = focusedSlot()?.getAttribute('data-zoom-slot') ?? '';
    const sent = posts(live);
    // WALKS PILOT-RULE hand-target
    const echo = await live.press('Enter');
    await live.advance(1_500);
    expect({sent: posts(live) - sent, frames: live.frames()[0]?.split(':')[0]}, `A on «${card}» (${echo}, bar «${live.bar()}») sends nothing, the album stands`)
      .to.deep.equal({sent: 0, frames: 'hand'});
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });

  it('«Действия карт»: A on an action that may not run sends nothing, and the grid stands', async () => {
    // (The T07 table whose Martian Media Center's action is SHOWN disabled: too poor for its 3 M€.)
    const live = await boot('martian-media-center-poor');
    expect([await pressUntil(live, 'Period', () => has('.con-quick'), 6), await pressUntil(live, 'ArrowUp', () => has('.con-cardactions'), 6)],
      'the grid stands').to.deep.equal([true, true]);
    await live.advance(1_200);
    const status = (el: Element | null): string => [...(el?.classList ?? [])].find((c) => /^con-cardactions__tile--(?!focused|party|shake|descend|futile)/.test(c))?.slice('con-cardactions__tile--'.length) ?? '';
    const focusedTile = (): Element | null => doc().querySelector('.con-cardactions__tile--focused');
    const all = [...doc().querySelectorAll('.con-cardactions__tile')].map((el) => `${el.getAttribute('data-action-card') ?? el.getAttribute('data-action-party')}:${status(el)}`);
    const onRefused = (): boolean => !['available', 'go', 'ready'].includes(status(focusedTile())) || focusedTile()?.classList.contains('con-cardactions__tile--futile') === true;
    expect(await pressUntil(live, 'ArrowDown', onRefused, 8), `the cursor reaches an action that may not run (tiles ${all.join(', ')})`).to.equal(true);
    const tile = `${focusedTile()?.getAttribute('data-action-card') ?? ''}:${status(focusedTile())}`;
    const sent = posts(live);
    // WALKS PILOT-RULE action-target
    const echo = await live.press('Enter');
    await live.advance(1_500);
    expect({sent: posts(live) - sent, composer: has('.con-cardactions__stagewrap .con-composer--stage')}, `A on «${tile}» (${echo}, bar «${live.bar()}») sends nothing`)
      .to.deep.equal({sent: 0, composer: false});
    expect(live.frames()[0], 'the grid stands').to.match(/^card-actions:browse/);
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });

  it('the standard projects: A on a project it does not offer sends nothing, and the screen stands', async () => {
    const live = await boot();
    expect(await pressUntil(live, 'Comma', () => has('.con-quick'), 4), 'LT opens the basic actions').to.equal(true);
    expect(await pressUntil(live, 'Enter', () => has('.con-stdp'), 3), `A on the centre opens the standard projects (bar «${live.bar()}»)`).to.equal(true);
    await live.advance(1_200);
    const focusedCard = (): Element | null => doc().querySelector('.con-stdp__card--focused, .con-stdp__card[data-focused="1"]');
    const onOff = (): boolean => focusedCard()?.classList.contains('con-stdp__card--off') === true;
    const offCount = doc().querySelectorAll('.con-stdp__card--off').length;
    expect(await pressUntil(live, 'ArrowRight', onOff, 12) || await pressUntil(live, 'ArrowDown', onOff, 6), `the cursor reaches a project it does not offer (${offCount} such)`).to.equal(true);
    const project = focusedCard()?.getAttribute('data-stdp-card') ?? '';
    const sent = posts(live);
    // WALKS PILOT-RULE project-target
    const echo = await live.press('Enter');
    await live.advance(1_500);
    expect({sent: posts(live) - sent, open: has('.con-stdp'), step: has('.con-stdp__browse--parked')}, `A on «${project}» (${echo}, bar «${live.bar()}») sends nothing, opens no step, the screen stands`)
      .to.deep.equal({sent: 0, open: true, step: false});
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });
});
