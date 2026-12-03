/*
 * PILOT-RULE variant-turn, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * On a variant choice the autopilots rotate to a tile and press A once: never A on a REFUSED tile, never a second choice
 * after the first. `console-variant-tiles` walks the switching before A; the other two roads were walked nowhere. This
 * replay walks them by the player's keys on Ichtiology Grant's play composer (TR43 — an «ИЛИ» whose two options each
 * feed a holder), synthetic layout:
 *  · `ichtiology-grant` (Pets and Tardigrades, both options open): A on the animal option, then back up into the
 *    group, → and A on the microbe option. The second choice is the answer: the server feeds Tardigrades, Pets stays empty;
 *  · `ichtiology-grant-one` (Pets only, the microbe option refused): the cursor onto the refused option and A. Nothing
 *    is sent and the open option stays chosen; the play then feeds Pets.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;
const isInput = (method: string, url: string): boolean => method === 'POST' && url.includes('player/input');
const CARD = 'Ichtiology Grant';
const COMPOSER = '.con-composer--play';

describe('replay · a variant chosen twice, and A on a refused one (pilot rule variant-turn)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 8, gap = 800): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(gap);
    }
    return done();
  }
  const posts = (live: ConsoleBottle): number => live.wire.log.filter((r) => isInput(r.method, r.url)).length;
  const broken = (live: ConsoleBottle): Array<string> => live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d));
  type Option = {off: boolean, selected: boolean, focused: boolean};
  const options = (): Array<Option> => [...doc().querySelectorAll(`${COMPOSER} .con-composer__variants .con-vchoice__opt`)].map((el) => ({
    off: el.classList.contains('con-vchoice__opt--off'),
    selected: el.classList.contains('con-vchoice__opt--selected'),
    focused: el.classList.contains('con-vchoice__opt--focused'),
  }));
  const shape = (): string => options().map((o) => `${o.off ? 'off' : 'on'}${o.selected ? '+chosen' : ''}${o.focused ? '+cursor' : ''}`).join(' | ');
  const resourcesOn = (live: ConsoleBottle, card: string): number => live.view()?.thisPlayer.tableau.find((c) => c.name === card)?.resources ?? 0;

  async function openComposer(live: ConsoleBottle): Promise<void> {
    expect([await pressUntil(live, 'Period', () => has('.con-quick'), 6), await pressUntil(live, 'Enter', () => /^hand:browse/.test(live.frames()[0] ?? ''), 4)],
      'the hand\'s album stands').to.deep.equal([true, true]);
    await live.advance(1_200);
    const onCard = (): boolean => doc().querySelector('.con-hand__slot--selected')?.getAttribute('data-zoom-slot') === CARD;
    expect(await pressUntil(live, 'ArrowRight', onCard, 8), `the cursor reaches ${CARD}`).to.equal(true);
    expect(await pressUntil(live, 'Enter', () => has(COMPOSER), 3, 1_200), `the play composer stands (bar «${live.bar()}»)`).to.equal(true);
    await live.advance(1_500);
  }
  /** The cursor onto option `index` — up into the group first (an answer sent it on), then ← / → (they wrap in a row). */
  async function cursorOnto(live: ConsoleBottle, index: number): Promise<void> {
    await pressUntil(live, 'ArrowUp', () => options().some((o) => o.focused), 4, 600);
    await pressUntil(live, 'ArrowLeft', () => options()[index]?.focused === true, 4, 500);
    expect(options()[index]?.focused, `the cursor stands on option ${index} (${shape()})`).to.equal(true);
  }
  /** The play's own A: the cursor down onto the commit, A — until the server has the batch. */
  async function commit(live: ConsoleBottle, viewer: string): Promise<void> {
    await pressUntil(live, 'ArrowDown', () => has(`${COMPOSER} .con-composer__cta--focused`), 8, 400);
    const age = bottleServer().seatTruth(viewer).gameAge;
    await pressUntil(live, 'Enter', () => bottleServer().seatTruth(viewer).gameAge !== age, 4, 2_000);
    expect(bottleServer().seatTruth(viewer).gameAge, `the play was sent (bar «${live.bar()}», ${shape()})`).to.not.equal(age);
    await live.advance(15_000);
  }

  it('both options open: A on the animal option, then up, → and A on the microbe option — the server feeds Tardigrades', async () => {
    const table = await bottleServer().bootFixture('ichtiology-grant');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    const before = {pets: resourcesOn(live, 'Pets'), tardigrades: resourcesOn(live, 'Tardigrades')};
    await openComposer(live);
    expect(options().map((o) => o.off), 'the premise: both options open').to.deep.equal([false, false]);
    const sent = posts(live);
    await cursorOnto(live, 0);
    await live.press('Enter');
    await live.advance(900);
    expect(options().map((o) => o.selected), `A on the animal option chooses it (${shape()})`).to.deep.equal([true, false]);
    // WALKS PILOT-RULE variant-turn
    await cursorOnto(live, 1);
    await live.press('Enter');
    await live.advance(900);
    expect({chosen: options().map((o) => o.selected), sent: posts(live) - sent}, `the second A chooses the microbe option, nothing sent (${shape()})`)
      .to.deep.equal({chosen: [false, true], sent: 0});
    await commit(live, viewer);
    const after = {pets: resourcesOn(live, 'Pets'), tardigrades: resourcesOn(live, 'Tardigrades')};
    expect({pets: after.pets - before.pets, fed: after.tardigrades > before.tardigrades, sends: posts(live) - sent},
      `the server answered the SECOND choice (${JSON.stringify(before)} → ${JSON.stringify(after)})`).to.deep.equal({pets: 0, fed: true, sends: 1});
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });

  it('the microbe option refused: the cursor onto it and A — nothing sent, the animal option stays chosen, the play feeds Pets', async () => {
    const table = await bottleServer().bootFixture('ichtiology-grant-one');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    const before = resourcesOn(live, 'Pets');
    await openComposer(live);
    expect(options().map((o) => ({off: o.off, selected: o.selected})), 'the premise: the microbe option refused, the open one chosen')
      .to.deep.equal([{off: false, selected: true}, {off: true, selected: false}]);
    const sent = posts(live);
    await cursorOnto(live, 1);
    // WALKS PILOT-RULE variant-turn
    await live.press('Enter');
    await live.advance(1_200);
    expect({chosen: options().map((o) => o.selected), sent: posts(live) - sent, composer: has(COMPOSER)},
      `A on the refused option changes nothing (${shape()}, bar «${live.bar()}»)`).to.deep.equal({chosen: [true, false], sent: 0, composer: true});
    await commit(live, viewer);
    expect({fed: resourcesOn(live, 'Pets') > before, sends: posts(live) - sent}, 'the play fed Pets, in one answer').to.deep.equal({fed: true, sends: 1});
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });
});
