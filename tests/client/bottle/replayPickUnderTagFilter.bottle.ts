/*
 * PILOT-RULE filter-reset, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * Over a pick of cards the browser's autopilot always puts the tag filter back on «Все» (`console-autopilot.spec.ts`,
 * «THE TAG FILTER OVER A PICK OF CARDS» — a corporation's «discard 3 of 5» once showed only cards already taken). A
 * pick MADE under a tag filter is what the rule avoids, and no test walked it (the hand's unit renders the chip row).
 * This replay walks it by the player's keys: Habitat Science's colony payout asks a discard inside «Действия карт»; ↑
 * reaches the chip row, → a tag the hand holds, A applies it — the album shows that tag's cards only; ↓ into them, A
 * takes the card under the cursor, the discard is committed, and the server takes exactly that card. The payout then
 * ends on its own. The fixture of the payout's own replays (`habitat-science-pluto2`), synthetic layout.
 *
 * PILOT-RULE single-pick, WALKED here too: the discard is ONE card, its A commits — and ↑, →, A on a chip, ↓ are pressed
 * in it before that A, none of them a commit (the browser's pilot presses only A and → there once a third of its budget
 * has gone).
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;

describe('replay · a card picked under a tag filter (pilot rule filter-reset)', function() {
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
  const attr = (selector: string, name: string): string => doc().querySelector(selector)?.getAttribute(name) ?? '';
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 8): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(700);
    }
    return done();
  }
  const folds = (live: ConsoleBottle): boolean => live.offered().some((o) => o.key === 'Escape' && /Minimize|Collapse|Свернуть/i.test(o.label));
  const atTheStep = (live: ConsoleBottle): boolean => live.frames().join(' > ') === 'card-actions:browse > hand:browse' && folds(live);
  const visibleSlots = (): Array<string> => [...doc().querySelectorAll('.con-hand__slot')].map((el) => el.getAttribute('data-zoom-slot') ?? '');

  it('Habitat Science\'s payout: the discard made under a tag filter — the album shows the tag\'s cards, the server takes the one picked', async () => {
    const table = await bottleServer().bootFixture('habitat-science-pluto2');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic', query: 'coverage=1'});
    await live.advance(8_000);
    const reach = [
      await pressUntil(live, 'Period', () => has('.con-quick'), 6),
      await pressUntil(live, 'ArrowUp', () => has('.con-cardactions'), 6),
      await pressUntil(live, 'ArrowDown', () => doc().querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') === 'Habitat Science', 8),
      await pressUntil(live, 'Enter', () => has('.con-cardactions__stagewrap .con-composer--stage'), 6),
      await pressUntil(live, 'ArrowDown', () => has('.con-cardactions .con-composer__cta--focused'), 6),
    ];
    expect(reach, `the road to the commit (bar «${live.bar()}»)`).to.deep.equal([true, true, true, true, true]);
    await live.press('Enter');
    for (let i = 0; i < 300 && !atTheStep(live); i++) {
      await live.advance(100);
      if (i % 15 === 14 && /Take card|Взять/.test(live.bar())) {
        await live.press('Enter');
      }
    }
    expect(atTheStep(live), `the payout's discard step stands (frames ${live.frames().join(' > ')} · bar «${live.bar()}»)`).to.equal(true);
    const all = visibleSlots();

    // ↑ to the chip row, → to a tag the hand holds (not «Все», not «pays»), A applies it — presses that commit nothing, in a
    // pick whose A commits (the discard is ONE card): what the pilot's «single pick» never does.
    // WALKS PILOT-RULE single-pick
    expect(await pressUntil(live, 'ArrowUp', () => has('[data-hand-filters-focused]'), 4), `↑ reaches the chip row (bar «${live.bar()}»)`).to.equal(true);
    const onATag = (): boolean => {
      const focus = doc().querySelector('.con-hand__filter--focused');
      const value = focus?.getAttribute('data-hand-filter') ?? 'all';
      const n = Number(focus?.getAttribute('data-hand-filter-count') ?? '0');
      // (A tag that NARROWS the pick: some of its cards, never all of them — else «filtered» and «unfiltered» look alike.)
      return value !== 'all' && value !== 'pays' && n > 0 && n < all.length;
    };
    expect(await pressUntil(live, 'ArrowRight', onATag, 12), `→ finds a tag that narrows the pick (at «${attr('.con-hand__filter--focused', 'data-hand-filter')}», ${all.length} cards)`).to.equal(true);
    const tag = attr('.con-hand__filter--focused', 'data-hand-filter');
    const count = Number(attr('.con-hand__filter--focused', 'data-hand-filter-count'));
    // WALKS PILOT-RULE filter-reset
    expect(await pressUntil(live, 'Enter', () => attr('[data-hand-filter-active]', 'data-hand-filter') === tag, 3), `A applies «${tag}»`).to.equal(true);
    await live.advance(800);
    const shown = visibleSlots();
    expect({shown: shown.length, of: all.length}, `the album shows the tag's cards only (${count} of «${tag}»: ${shown.join(', ')})`).to.deep.equal({shown: count, of: all.length});

    // ↓ into the filtered cards, A takes the one under the cursor, the discard is committed (RT when the bar counts it).
    const before = bottleServer().seatTruth(viewer);
    await pressUntil(live, 'ArrowDown', () => !has('[data-hand-filters-focused]'), 3);
    const picked = attr('.con-hand__slot--focused, .con-hand__slot--selected', 'data-zoom-slot');
    expect(shown, `the cursor stands on one of the filtered cards («${picked}»)`).to.include(picked);
    for (let i = 0; i < 6 && bottleServer().seatTruth(viewer).gameAge === before.gameAge; i++) {
      await live.press(/Discard\s*\d|Сбросить\s*\d/.test(live.bar()) ? 'Period' : 'Enter');
      await live.advance(1_000);
    }
    expect(bottleServer().seatTruth(viewer).gameAge, `the discard was committed (bar «${live.bar()}»)`).to.not.equal(before.gameAge);
    const hand = (): Array<string> => (live.view()?.cardsInHand ?? []).map((card) => card.name as string);
    expect(await live.until(() => !hand().includes(picked), 5_000, 50), `the card picked under the filter left the hand («${picked}»; hand ${hand().join(', ')})`).to.equal(true);

    // …and the payout ends on its own.
    let ended = false;
    for (let i = 0; i < 300 && !ended; i++) {
      await live.advance(100);
      if (i % 15 === 14) {
        const bar = live.bar();
        if (/Take card|Взять/.test(bar)) {
          await live.press('Enter');
        } else if (/Discard|Сбросить/.test(bar)) {
          await live.press(/Discard\s*\d|Сбросить\s*\d/.test(bar) ? 'Period' : 'Enter');
        }
      }
      ended = !live.frames().some((f) => f.startsWith('card-actions:'));
    }
    expect(ended, `the payout ends and the workspace concludes on its own (frames ${live.frames().join(' > ')} · bar «${live.bar()}»)`).to.equal(true);
    expect(live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d)), 'nothing broke on the way').to.deep.equal([]);
  });
});
