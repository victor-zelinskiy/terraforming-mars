/*
 * PILOT-RULE loss-cycle, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * On the layout of a production loss the autopilots press A (−1), ↓ and X «Accept the loss», never LB, B or L3 — the
 * road a player takes who changes their mind (LB takes a −1 back) or wants the board first (B minimizes the decision).
 * L3 is walked in a browser (`console-prompt-source`); LB and B only in the component's unit. This replay walks them by
 * the player's keys on a REAL loss the server asks: the staged-hazard table (Ares) with one more mild dust storm, on 23
 * — beside 24, the cell the placement's cursor opens on (the bottle's synthetic layout gives the d-pad no geometry to
 * walk) — and Nuclear Zone played from the hand onto 24: the storm's adjacency costs one unit of production
 * (`AresHandler.payAdjacencyAndHazardCosts`). On the loss: A marks a −1, LB takes it back (nothing marked, nothing sent),
 * A marks it again, B minimizes (the decision stays the server's question, nothing sent), the player comes back to it
 * and X accepts — the server takes exactly ONE unit of production. Synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {TileType} from '@/common/TileType';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;
const isInput = (method: string, url: string): boolean => method === 'POST' && url.includes('player/input');
/** The storm added to the table, and the cell beside it the placement's cursor opens on (one row, x 3 → 4). */
const STORM_AT = '23';
const BESIDE_THE_STORM = '24';

describe('replay · LB and B on the layout of a production loss (pilot rule loss-cycle)', function() {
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
  const focusedCell = (): string => doc().querySelector('.con-cell-sel[data_space_id]')?.getAttribute('data_space_id') ?? '';
  const marked = (): number => doc().querySelectorAll('.con-prodloss__row--active').length;
  const lossShown = (): boolean => {
    const el = doc().querySelector('.con-prodloss') as HTMLElement | null;
    return el !== null && el.closest('[style*="display: none"]') === null;
  };

  it('the staged-hazard table: Nuclear Zone beside the storm, then −1, LB, −1, B, back, X — the server takes one unit', async () => {
    const table = await bottleServer().bootFixture('staged-hazard', (game) => {
      const cell = game.board.spaces.find((space) => space.id === STORM_AT);
      if (cell === undefined || cell.tile !== undefined) {
        throw new Error(`the fixture's ${STORM_AT} is not an empty cell`);
      }
      cell.tile = {tileType: TileType.DUST_STORM_MILD, protectedHazard: false};
    });
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    // The hand's album, the cursor onto Nuclear Zone, A — its composer, A «play on the board» — the board's placement.
    expect([await pressUntil(live, 'Period', () => has('.con-quick'), 6), await pressUntil(live, 'Enter', () => /^hand:browse/.test(live.frames()[0] ?? ''), 4)],
      'the hand\'s album stands').to.deep.equal([true, true]);
    await live.advance(1_200);
    const onCard = (): boolean => (doc().querySelector('.con-hand__slot--selected')?.getAttribute('data-zoom-slot') ?? '').includes('Nuclear Zone');
    expect(await pressUntil(live, 'ArrowRight', onCard, 6), 'the cursor reaches Nuclear Zone').to.equal(true);
    const placing = (): boolean => live.bar().replace(/\s+/g, ' ').trim().startsWith('Tile placement');
    expect(await pressUntil(live, 'Enter', placing, 4, 1_200), `A, A — the board's placement (frames ${live.frames().join(' > ')}, bar «${live.bar()}»)`).to.equal(true);
    await live.advance(1_500);
    expect(focusedCell(), `the premise: the placement's cursor opens on ${BESIDE_THE_STORM}, beside the storm`).to.equal(BESIDE_THE_STORM);
    // The two-phase confirm: A locks the cell, A commits it.
    const age = bottleServer().seatTruth(viewer).gameAge;
    const placed: Array<string> = [];
    for (let i = 0; i < 4 && bottleServer().seatTruth(viewer).waitingFor !== 'productionToLose'; i++) {
      placed.push(`A on ${focusedCell() || '-'} (server ${bottleServer().seatTruth(viewer).waitingFor}, bar «${live.bar().replace(/\s+/g, ' ').slice(0, 60)}»)`);
      await live.press('Enter');
      await live.advance(1_500);
    }
    expect(bottleServer().seatTruth(viewer).waitingFor === 'productionToLose',
      `the placement beside the storm owes a unit of production (server ${JSON.stringify(bottleServer().seatTruth(viewer))}, cells ` +
      `${JSON.stringify(live.view()?.game.spaces.filter((s) => [STORM_AT, BESIDE_THE_STORM].includes(s.id)))}, production ` +
      `${JSON.stringify([live.view()?.thisPlayer.megacreditProduction, live.view()?.thisPlayer.steelProduction])}, the zone on ` +
      `${live.view()?.game.spaces.find((s) => s.tileType === TileType.NUCLEAR_ZONE)?.id}, steps ${placed.join(' / ')}, tableau ` +
      `${live.view()?.thisPlayer.tableau.map((c) => c.name).join(',')})`).to.equal(true);
    expect(bottleServer().seatTruth(viewer).gameAge, 'the placement was the server\'s').to.not.equal(age);
    for (let i = 0; i < 12 && !lossShown(); i++) {
      await live.advance(1_000);
    }
    expect(lossShown(), `the loss's layout stands (frames ${live.frames().join(' > ')}, bar «${live.bar()}»)`).to.equal(true);
    await live.advance(1_500);
    const production = (): Record<string, number> => {
      const p = live.view()?.thisPlayer;
      return {megacredits: p?.megacreditProduction ?? 0, steel: p?.steelProduction ?? 0, titanium: p?.titaniumProduction ?? 0,
        plants: p?.plantProduction ?? 0, energy: p?.energyProduction ?? 0, heat: p?.heatProduction ?? 0};
    };
    const before = production();
    const sentBefore = posts(live);
    const steps: Array<string> = [];
    const note = (what: string): void => {
      steps.push(`${what}: marked ${marked()}, shown ${lossShown()}, bar «${live.bar().replace(/\s+/g, ' ').slice(0, 80)}»`);
    };
    // A marks a −1 (a lone reducible row is marked already — then A has nothing to add, and LB is still the take-back).
    if (marked() === 0) {
      await live.press('Enter');
      await live.advance(800);
    }
    note('A');
    expect(marked(), `A marks a −1 (${steps.join(' / ')})`).to.equal(1);
    // WALKS PILOT-RULE loss-cycle
    await live.press('KeyQ');
    await live.advance(800);
    note('LB');
    expect({marked: marked(), sent: posts(live) - sentBefore, asked: bottleServer().seatTruth(viewer).waitingFor},
      `LB takes the −1 back, nothing is sent (${steps.join(' / ')})`).to.deep.equal({marked: 0, sent: 0, asked: 'productionToLose'});
    await live.press('Enter');
    await live.advance(800);
    note('A');
    expect(marked(), 'A marks it again').to.equal(1);
    await live.press('Escape');
    await live.advance(1_500);
    note('B');
    expect({shown: lossShown(), sent: posts(live) - sentBefore, asked: bottleServer().seatTruth(viewer).waitingFor},
      `B minimizes: the layout steps aside, the question stays the server's, nothing is sent (${steps.join(' / ')})`)
      .to.deep.equal({shown: false, sent: 0, asked: 'productionToLose'});
    // Back to the question — by what the bar offers (the held decision's own A), never by a guess.
    for (let i = 0; i < 6 && !lossShown(); i++) {
      const offered = live.offered();
      await live.press(offered.some((o) => o.key === 'Enter') ? 'Enter' : 'Escape');
      await live.advance(1_200);
    }
    note('back');
    expect(lossShown(), `the player is back on the loss (${steps.join(' / ')})`).to.equal(true);
    if (marked() === 0) {
      await live.press('Enter');
      await live.advance(800);
      note('A');
    }
    const ageAtAccept = bottleServer().seatTruth(viewer).gameAge;
    await pressUntil(live, 'KeyX', () => bottleServer().seatTruth(viewer).gameAge !== ageAtAccept, 3, 1_500);
    note('X');
    expect(bottleServer().seatTruth(viewer).gameAge, `X accepts the loss (${steps.join(' / ')})`).to.not.equal(ageAtAccept);
    await live.advance(10_000);
    const after = production();
    const lost = Object.keys(before).reduce((sum, unit) => sum + (before[unit] - after[unit]), 0);
    expect({lost, sends: posts(live) - sentBefore}, `the server took ONE unit of production, from one answer (${JSON.stringify(before)} → ${JSON.stringify(after)})`)
      .to.deep.equal({lost: 1, sends: 1});
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });
});
