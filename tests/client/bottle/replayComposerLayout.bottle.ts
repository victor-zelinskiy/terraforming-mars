/*
 * PILOT-RULE composer-layout, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * A play sheet that holds a layout (Minority Representation under Arwind Inc. with a second holder of fighters: two
 * fighters over two cards) is laid out by both pilots before A: never A on an unfinished one, never LB. This replay walks
 * what they avoid. A, pressed again and again while units are left, goes between the commit and the row and sends
 * nothing; the player lays the two out, takes one back with LB, lays it out again — and A plays, one answer, the units
 * where they were put.
 *
 * (The pilots' own layout, jsdom's 0×0: a synthetic one gives a face the stylesheet hides a rect of its own, and the
 * reaction's sentinel reads it as painted.)
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {pageLayoutRow, pageSees} from './autopilot';
import {CardName} from '@/common/cards/CardName';

describe('replay · A and LB on a composer\'s layout (pilot rule composer-layout)', function() {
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

  it('A on an unfinished layout sends nothing; laid out, taken back by LB and laid out again — one play', async () => {
    const live: ConsoleBottle = await bootBottle(await bottleServer().bootFixture('arwind-walker-two'));
    await live.advance(4_000);
    const steps: Array<string> = [];
    const press = async (key: BottleKey, gap = 700): Promise<void> => {
      await live.press(key);
      await live.advance(gap);
      steps.push(`${key}: ${JSON.stringify(pageLayoutRow())}`);
    };
    const posts = (): number => live.wire.log.filter((r) => r.method === 'POST' && r.url.includes('player/input')).length;
    const focusedCard = (): string => doc().querySelector('.con-hand__slot--focused, .con-hand__slot--selected')?.getAttribute('data-zoom-slot') ?? '';
    // The hand by the quick wheel, the cursor to the card, A — its sheet.
    expect(await live.until(() => live.offered().some((o) => o.key === 'Period'), 40_000, 200), `the board home (bar «${live.bar()}»)`).to.equal(true);
    for (let i = 0; i < 4 && focusedCard() === ''; i++) {
      await press(pageSees('.con-quick') ? 'Enter' : 'Period', 2_000);
    }
    for (let i = 0; i < 8 && focusedCard() !== CardName.MINORITY_REPRESENTATION; i++) {
      await press(i < 4 ? 'ArrowRight' : 'ArrowLeft');
    }
    expect(focusedCard(), `the cursor stands on the card (frames ${live.frames().join(' > ')}, bar «${live.bar()}»)`).to.equal(CardName.MINORITY_REPRESENTATION);
    await press('Enter', 3_000);
    expect(await live.until(() => pageLayoutRow() !== undefined, 20_000, 200), `the sheet asks for a layout (bar «${live.bar()}»)`).to.equal(true);
    const before = posts();

    // WALKS PILOT-RULE composer-layout
    for (let i = 0; i < 6; i++) {
      await press('Enter');
    }
    expect({sent: posts() - before, sheet: pageSees('.con-composer'), left: pageLayoutRow()?.left}, `A over an unfinished layout (${steps.slice(-6).join(' / ')})`)
      .to.deep.equal({sent: 0, sheet: true, left: 2});
    // To the row (↑ off the commit, ↓ from above it), a unit, the next lane, a unit — and one back by LB.
    for (let i = 0; i < 8 && pageLayoutRow()?.focused !== true; i++) {
      await press(pageLayoutRow()?.below === true ? 'ArrowUp' : 'ArrowDown');
    }
    expect(pageLayoutRow(), 'the cursor is on the layout').to.deep.include({focused: true, left: 2});
    const lanes = (): Array<string> => [...doc().querySelectorAll('.con-composer [data-lane-card]')].map((lane) => `${lane.getAttribute('data-lane-card')}:${lane.getAttribute('data-lane-amount')}`);
    await press('KeyE');
    await press('ArrowRight');
    await press('KeyE');
    const laid = lanes();
    expect({laid, left: pageLayoutRow()}, steps.slice(-3).join(' / ')).to.deep.equal({laid: [`${CardName.ARWIND_INC}:1`, `${CardName.MARS_ARMY_SHIPS}:1`], left: undefined});
    await press('KeyQ');
    expect({lanes: lanes(), left: pageLayoutRow()?.left, sent: posts() - before}, 'LB takes the unit of the lane in focus back').to.deep.equal(
      {lanes: [`${CardName.ARWIND_INC}:1`, `${CardName.MARS_ARMY_SHIPS}:0`], left: 1, sent: 0});
    await press('KeyE');
    for (let i = 0; i < 4 && posts() === before; i++) {
      await press('Enter', 1_500);
    }
    await live.advance(20_000);
    expect(posts() - before, `the play is one answer (${steps.slice(-4).join(' / ')})`).to.equal(1);
    const tableau = live.view()?.thisPlayer.tableau ?? [];
    const fighters = (name: CardName): number | undefined => tableau.find((card) => card.name === name)?.resources;
    expect({played: tableau.some((card) => card.name === CardName.MINORITY_REPRESENTATION), arwind: fighters(CardName.ARWIND_INC), ships: fighters(CardName.MARS_ARMY_SHIPS)},
      'the units stand where the player put them').to.deep.equal({played: true, arwind: 1, ships: 1});
    expect(live.liveness().defects.map((d) => `${d.cls}×${d.count}`), 'nothing broke on the way').to.deep.equal([]);
  });
});
