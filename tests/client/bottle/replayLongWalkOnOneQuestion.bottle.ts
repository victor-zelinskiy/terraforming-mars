/*
 * THE PILOTS' BUDGETS AND DOORS, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * The autopilots never stay long on one question: the menu is ended after a few dozen presses (`menu-budget`), a
 * question that is not the menu is left for home at half its budget (`half-budget-home`), the server's door answers a
 * question after 45 presses (`question-door`), and a pass whose wheel gesture failed three times goes through the door
 * (`pass-door`). So under a pilot no question ever stood long under the thumb — what each of those rules avoids. These
 * replays walk it by the player's keys, on the fixture of the payout's own replays (`habitat-science-pluto2`, synthetic
 * layout): fifty presses that commit nothing on the action menu, then the pass; fifty presses on the payout's discard
 * step, then its A; the pass's wheel gesture opened and taken back four times, then the pass. Each time the question
 * stands untouched through the walk, the answer lands, and nothing breaks on the way.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;

describe('replay · a question stood long under the thumb (the pilots\' budgets and doors)', function() {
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
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 8): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(700);
    }
    return done();
  }
  const broken = (live: ConsoleBottle): Array<string> => live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d));
  /** LT, ↓ onto «Пас», the confirm standing — the pass one A away. */
  async function toThePassConfirm(live: ConsoleBottle): Promise<boolean> {
    return await pressUntil(live, 'Comma', () => has('.con-quick'), 3) && await pressUntil(live, 'ArrowDown', () => has('.con-confirm'), 3);
  }
  async function boot(): Promise<{live: ConsoleBottle, viewer: string}> {
    const table = await bottleServer().bootFixture('habitat-science-pluto2');
    const live = await bootBottle(table, {layout: 'synthetic', query: 'coverage=1'});
    await live.advance(8_000);
    return {live, viewer: table.seats[0].id};
  }

  it('the action menu: fifty presses that commit nothing (the board\'s cursor, the sections, B), then the pass lands', async () => {
    const {live, viewer} = await boot();
    const before = bottleServer().seatTruth(viewer);
    expect(before.waitingFor, 'the premise: the action menu stands').to.equal('or');
    const keys: ReadonlyArray<BottleKey> = ['ArrowRight', 'ArrowDown', 'KeyE', 'ArrowLeft', 'ArrowUp', 'KeyQ', 'Escape', 'ArrowRight', 'ArrowDown', 'KeyE'];
    // WALKS PILOT-RULE menu-budget
    // WALKS PILOT-RULE question-door
    for (let i = 0; i < 50; i++) {
      await live.press(keys[i % keys.length]);
      await live.advance(300);
    }
    const stood = bottleServer().seatTruth(viewer);
    expect({waitingFor: stood.waitingFor, promptId: stood.promptId, gameAge: stood.gameAge}, 'fifty presses answered nothing')
      .to.deep.equal({waitingFor: before.waitingFor, promptId: before.promptId, gameAge: before.gameAge});
    await pressUntil(live, 'Escape', () => live.frames().length === 0 && !has('.con-quick'), 4);
    expect(await toThePassConfirm(live), `the pass confirm stands (bar «${live.bar()}»)`).to.equal(true);
    await live.press('Enter');
    expect(await live.until(() => bottleServer().seatTruth(viewer).gameAge !== before.gameAge, 10_000, 50), 'the pass lands').to.equal(true);
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });

  it('the pass: its wheel gesture opened and taken back four times, then the fifth lands', async () => {
    const {live, viewer} = await boot();
    const before = bottleServer().seatTruth(viewer);
    // WALKS PILOT-RULE pass-door
    for (let attempt = 1; attempt <= 4; attempt++) {
      expect(await toThePassConfirm(live), `attempt ${attempt}: the pass confirm stands (bar «${live.bar()}»)`).to.equal(true);
      expect(await pressUntil(live, 'Escape', () => !has('.con-confirm') && !has('.con-quick'), 4), `attempt ${attempt}: B takes it back`).to.equal(true);
      expect(bottleServer().seatTruth(viewer).gameAge, `attempt ${attempt}: nothing was sent`).to.equal(before.gameAge);
    }
    expect(await toThePassConfirm(live), `the fifth: the pass confirm stands (bar «${live.bar()}»)`).to.equal(true);
    await live.press('Enter');
    expect(await live.until(() => bottleServer().seatTruth(viewer).gameAge !== before.gameAge, 10_000, 50), 'the pass lands').to.equal(true);
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });

  it('the payout\'s discard step (a question that is not the menu): fifty presses along the album, then its A lands', async () => {
    const {live, viewer} = await boot();
    const reach = [
      await pressUntil(live, 'Period', () => has('.con-quick'), 6),
      await pressUntil(live, 'ArrowUp', () => has('.con-cardactions'), 6),
      await pressUntil(live, 'ArrowDown', () => doc().querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') === 'Habitat Science', 8),
      await pressUntil(live, 'Enter', () => has('.con-cardactions__stagewrap .con-composer--stage'), 6),
      await pressUntil(live, 'ArrowDown', () => has('.con-cardactions .con-composer__cta--focused'), 6),
    ];
    expect(reach, `the road to the commit (bar «${live.bar()}»)`).to.deep.equal([true, true, true, true, true]);
    await live.press('Enter');
    const atTheStep = (): boolean => live.frames().join(' > ') === 'card-actions:browse > hand:browse' && live.offered().some((o) => o.key === 'Escape' && /Minimize|Свернуть/i.test(o.label));
    for (let i = 0; i < 300 && !atTheStep(); i++) {
      await live.advance(100);
      if (i % 15 === 14 && /Take card|Взять/.test(live.bar())) {
        await live.press('Enter');
      }
    }
    expect(atTheStep(), `the payout's discard step stands (frames ${live.frames().join(' > ')} · bar «${live.bar()}»)`).to.equal(true);
    const asked = bottleServer().seatTruth(viewer);
    expect(asked.waitingFor, 'the premise: a question that is not the menu').to.equal('card');
    // WALKS PILOT-RULE half-budget-home
    for (let i = 0; i < 50; i++) {
      await live.press((['ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowLeft'] as const)[i % 5]);
      await live.advance(300);
    }
    const stood = bottleServer().seatTruth(viewer);
    expect({waitingFor: stood.waitingFor, promptId: stood.promptId}, 'fifty presses answered nothing').to.deep.equal({waitingFor: asked.waitingFor, promptId: asked.promptId});
    expect(atTheStep(), `the step stands where it stood (frames ${live.frames().join(' > ')})`).to.equal(true);
    await live.press('Enter');
    expect(await live.until(() => bottleServer().seatTruth(viewer).promptId !== asked.promptId, 10_000, 50), 'its A lands').to.equal(true);
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });
});
