/*
 * PILOT-RULE rt-card-commit, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * In a pick of several cards the autopilots commit once the commit is lit and never UN-TAKE a card
 * (`console-autopilot.spec.ts` and `autopilot.ts` — a thumb once took one card on and off until the door answered, the
 * Reds' «discard 2»). Un-taking — A on a card already taken — and taking another is what the rule avoids, and no test
 * walked it (a reveal's R3 clears all at once). This replay walks it by the player's keys at the very table: the
 * Reprocessing Plant's action draws two cards and the Reds ask a discard of two; B takes the drawn cards into the hand;
 * A takes a card, A gives it back, → A takes the next, → A the one after, RT commits — the server discards exactly the
 * two taken last, and the card given back stays in the hand. The freeze gate's table (`reprocessing-plant-locked`),
 * the bottle's own layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('replay · a card taken, given back, and others taken in a pick of two (pilot rule rt-card-commit)', function() {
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
      await live.advance(900);
    }
    return done();
  }
  const focused = (): string => doc().querySelector('.con-hand__slot--selected')?.getAttribute('data-zoom-slot') ?? '';
  const taken = (): Array<string> => [...doc().querySelectorAll('.con-hand__slot--select-picked')].map((el) => el.getAttribute('data-zoom-slot') ?? '');

  it('the Reds\' discard of two: A takes, A gives back, → A, → A, RT — the server discards the two taken last', async () => {
    const table = await bottleServer().bootFixture('reprocessing-plant-locked');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table);
    await live.advance(4_000);
    const reach = [
      await pressUntil(live, 'Period', () => has('.con-quick'), 4),
      await pressUntil(live, 'ArrowUp', () => has('.con-cardactions'), 6),
      await pressUntil(live, 'Enter', () => has('.con-cardactions__stagewrap .con-composer--stage'), 6),
      await pressUntil(live, 'ArrowDown', () => has('.con-cardactions .con-composer__cta--focused'), 6),
    ];
    expect(reach, `the road to the commit (bar «${live.bar()}»)`).to.deep.equal([true, true, true, true]);
    await live.press('Enter');
    expect(await live.until(() => bottleServer().seatTruth(viewer).waitingFor === 'card' && has('.con-reveal'), 30_000, 100), 'the Reds ask the discard; the draw\'s reveal stands').to.equal(true);
    await live.advance(2_000);
    await live.press('Escape');
    expect(await live.until(() => !has('.con-reveal') && live.frames().some((frame) => frame.startsWith('hand:')), 30_000, 100), 'B takes the drawn cards, and the hand opens for the discard').to.equal(true);
    await live.advance(2_000);

    const first = focused();
    expect(await pressUntil(live, 'Enter', () => taken().includes(first), 3), `A takes «${first}» (bar «${live.bar()}»)`).to.equal(true);
    // WALKS PILOT-RULE rt-card-commit
    expect(await pressUntil(live, 'Enter', () => !taken().includes(first), 3), `A again gives «${first}» back (taken ${taken().join(', ') || '-'})`).to.equal(true);
    const picks: Array<string> = [];
    for (let n = 0; n < 2; n++) {
      const was = focused();
      await pressUntil(live, 'ArrowRight', () => focused() !== was && !taken().includes(focused()) && focused() !== first, 4);
      const card = focused();
      expect(await pressUntil(live, 'Enter', () => taken().includes(card), 3), `A takes «${card}»`).to.equal(true);
      picks.push(card);
    }
    expect([...taken()].sort(), 'the two taken last, and not the one given back').to.deep.equal([...picks].sort());
    const age = bottleServer().seatTruth(viewer).gameAge;
    for (let i = 0; i < 4 && bottleServer().seatTruth(viewer).gameAge === age; i++) {
      await live.press('Period');
      await live.advance(1_000);
    }
    expect(bottleServer().seatTruth(viewer).gameAge, `RT commits the discard (bar «${live.bar()}»)`).to.not.equal(age);
    const hand = (): Array<string> => (live.view()?.cardsInHand ?? []).map((card) => card.name as string);
    expect(await live.until(() => picks.every((card) => !hand().includes(card)), 10_000, 100), `the server discarded ${picks.join(' and ')} (hand ${hand().join(', ')})`).to.equal(true);
    expect(hand(), `«${first}», given back, stays in the hand`).to.include(first);
  });
});
