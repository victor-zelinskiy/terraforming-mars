/*
 * A PAYOUT'S NEXT CARD HAS THE COLUMN LIKE ITS FIRST — the settlement table that stays on stage between its pairs.
 *
 * Habitat Science pays «all your colony bonuses»: two pairs on Pluto, «draw a card, then discard a card». One settlement
 * table shows both: its first card in place 1, the second under a seal that the first discard breaks. While a step of
 * the payout has the column, the composer's own surface is parked under it.
 *
 * The frame of `console-draw-one-batch-sealed-ledger` (`C3-pair2-turned`) showed it unparked under the second card: the
 * commit's «Будет списано», «Выполняется…», the colony rows — and the crumb said «БОНУСЫ КОЛОНИЙ», not «ДОБОР КАРТ».
 * The take re-arms the claim for the next batch (`retainWorkspaceOutcomeForNextBatch`: `awaiting`), and it presents again
 * only when something NEW rises into its zone. The table is there all the time (parked under the hand, then back), so
 * nothing rose, and the claim stayed `awaiting` under the card the player was looking at.
 *
 * Everything is the player's keys. The first card is the control: the same claim, the same table, and it presents.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const CARD = 'Habitat Science';

describe('A PAYOUT\'s next card has the column like its first — Pluto\'s two pairs on one table', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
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
  const claim = (live: ConsoleBottle) => live.pageModules.consoleWorkspaceOutcome.workspaceOutcomeState;
  const paint = (place: number): string =>
    doc().querySelector(`.con-reveal [data-settlement-place="${place}"]`)?.getAttribute('data-settlement-paint') ?? '';
  const parked = (): boolean => has('.con-cardactions .con-composer.con-composer--ledgerstep');
  const told = (live: ConsoleBottle): string =>
    `frames [${live.frames().join(' > ')}] claim ${claim(live).host}/${claim(live).stage} arrivalDone ${claim(live).arrivalDone} ` +
    `places [${paint(1)} · ${paint(2)}] parked ${parked()} hand ${has('.con-hand.con-hand--embedded')} bar «${live.bar().slice(0, 80)}»`;

  async function press(live: ConsoleBottle, key: BottleKey, ms: number): Promise<void> {
    await live.press(key);
    await live.advance(ms);
  }

  /** Press until `done` — only while it is not: the same key never lands on what it opened. */
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, what: string, tries = 8): Promise<void> {
    for (let i = 0; i < tries && !done(); i++) {
      await press(live, key, 1_200);
    }
    expect(done(), `${what} · ${told(live)}`).to.equal(true);
  }

  it('the second pair\'s card stands on the same terms as the first', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('habitat-science-pluto2'));
    await live.advance(4_000);
    await press(live, 'Period', 800);
    await press(live, 'ArrowUp', 1_500);
    expect(has('.con-cardactions'), `the card actions open · ${told(live)}`).to.equal(true);
    await pressUntil(live, 'ArrowDown', () => doc().querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') === CARD,
      `the cursor reaches ${CARD}`);
    await pressUntil(live, 'Enter', () => has('.con-cardactions__stagewrap .con-composer--stage'), 'the action opens');
    await pressUntil(live, 'ArrowDown', () => has('.con-cardactions .con-composer__cta--focused'), 'the cursor reaches the commit');

    // ① the first pair: the CONTROL.
    await press(live, 'Enter', 1_000);
    expect(await live.until(() => paint(1) === 'open' && claim(live).arrivalDone, 60_000, 100), `the first card is open and can be taken · ${told(live)}`).to.equal(true);
    expect({stage: claim(live).stage, parked: parked()}, `the first card has the column · ${told(live)}`).to.deep.equal({stage: 'presenting', parked: true});

    // ② its take opens the hand for the discard; the table parks under it.
    await press(live, 'Enter', 1_000);
    expect(await live.until(() => has('.con-hand.con-hand--embedded'), 30_000, 100), `the take opens the hand · ${told(live)}`).to.equal(true);
    await live.advance(2_000);
    await press(live, 'Enter', 1_000);
    expect(await live.until(() => !has('.con-hand.con-hand--embedded'), 30_000, 100), `the discard is made · ${told(live)}`).to.equal(true);

    // ③ the second pair: the same table, its second card turned.
    expect(await live.until(() => paint(2) === 'open' && claim(live).arrivalDone, 60_000, 100), `the second card is open and can be taken · ${told(live)}`).to.equal(true);
    await live.advance(1_000);
    expect({stage: claim(live).stage, parked: parked()}, `and it has the column like the first · ${told(live)}`)
      .to.deep.equal({stage: 'presenting', parked: true});

    // …and the payout goes on to its end: the second take, the second discard, the setup's own workspace let go.
    await press(live, 'Enter', 1_000);
    expect(await live.until(() => has('.con-hand.con-hand--embedded'), 30_000, 100), `the second take opens the hand · ${told(live)}`).to.equal(true);
    await live.advance(2_000);
    await press(live, 'Enter', 1_000);
    expect(await live.until(() => !has('.con-hand.con-hand--embedded'), 30_000, 100), `the second discard is made · ${told(live)}`).to.equal(true);
    expect(await live.until(() => claim(live).sourceCard === '' && live.frames().length === 0, 60_000, 100), `the payout ends · ${told(live)}`).to.equal(true);
    expect(live.liveness().defects.map((defect) => defect.cls), 'nothing is filed').to.deep.equal([]);
  });
});
