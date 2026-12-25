import {expect} from 'chai';
import {mount, VueWrapper} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import {ColonyName} from '@/common/colonies/ColonyName';
import {ColonyModel} from '@/common/models/ColonyModel';
import {Color} from '@/common/Color';
import ConsoleColonyTile from '@/client/components/console/ConsoleColonyTile.vue';
import {
  finishColonyTrackWave, noteColonyTrackWaveTouched, releaseColonyTracks, requestColonyTrackWave,
} from '@/client/console/colonyTrade/consoleColonyTrade';
import {sweepTrackCell, TRACK_CELL_SWEEP_ATTR, unsweepTrackCell} from '@/client/console/colonyTrade/trackCellSweep';

const RED: Color = 'red';

function luna(over: Partial<ColonyModel> = {}): ColonyModel {
  return {name: ColonyName.LUNA, isActive: true, trackPosition: 2, visitor: undefined, colonies: [RED], ...over};
}

function mountTile(props: Record<string, unknown>): VueWrapper<any> {
  return mount(ConsoleColonyTile, {
    global: {...globalConfig.global, stubs: {ConsolePlanetDisc: true, PlayerCube: true}},
    props: {colony: luna(), ...props},
  });
}

const cellClasses = (w: VueWrapper<any>) => w.findAll('.con-coltile__track-cell').map((c) => c.classes());

/*
 * THE TILE'S PROJECTION — one cell the tile READS, from one of two sources
 * (TR07 generalized `tradeOffset` → `projectedPosition`): a track-moving pick's
 * server projection (the ghost at the top, «+N»), or — absent — the trade's
 * standing offset exactly as before. And the cells a MOVING marker crosses
 * light up on the touch, before the hold releases.
 */
describe('ConsoleColonyTile — the projected cell', () => {
  afterEach(() => {
    finishColonyTrackWave('session');
    releaseColonyTracks();
  });

  it('a track-moving pick: the ghost marker on the projected top, «+4», the marker where it stands', () => {
    const w = mountTile({projectedPosition: 6});
    const cells = cellClasses(w);
    expect(cells[2]).to.include('con-coltile__track-cell--marker');
    expect(cells[6]).to.include('con-coltile__track-cell--effective');
    expect(w.find('.con-coltile__cell-offset').text()).to.eq('+4');
  });

  it('no projection: the trade reads its standing offset exactly as before', () => {
    const w = mountTile({tradeOffset: 1});
    const cells = cellClasses(w);
    expect(cells[3]).to.include('con-coltile__track-cell--effective');
    expect(cells[6]).not.to.include('con-coltile__track-cell--effective');
    expect(w.find('.con-coltile__cell-offset').text()).to.eq('+1');
  });

  it('a position that pays NOTHING says its zero — the bare icon is «one»', () => {
    // (Callisto pays 0 energy at its first cell, Luna 1 M€: the two tiles drew the same bare icon.)
    const callisto = mountTile({colony: luna({name: ColonyName.CALLISTO, trackPosition: 0})});
    expect(callisto.find('[data-colony-trade-none]').text()).to.eq('0');
    const paying = mountTile({colony: luna({trackPosition: 0})});
    expect(paying.find('[data-colony-trade-none]').exists()).to.eq(false);
    expect(paying.find('.con-coltile__cell--trade .con-coltile__cell-num').exists(), 'one is the bare icon').to.eq(false);
  });

  it('nothing projected and no offset: no ghost, no «+N»', () => {
    const w = mountTile({});
    expect(cellClasses(w).some((c) => c.includes('con-coltile__track-cell--effective'))).to.eq(false);
    expect(w.find('.con-coltile__cell-offset').exists()).to.eq(false);
  });

  it('a moving marker: the crossed cells light up as passed on the touch', async () => {
    void requestColonyTrackWave([{colony: ColonyName.LUNA, before: 2, after: 6}], {anchors: 'stage', rhythm: 'rail', reduced: false});
    const w = mountTile({projectedPosition: 6});
    noteColonyTrackWaveTouched(ColonyName.LUNA, 4);
    await w.vm.$nextTick();
    const cells = cellClasses(w);
    expect(cells[3]).to.include('con-coltile__track-cell--passed');
    expect(cells[4]).to.include('con-coltile__track-cell--passed');
    expect(cells[5]).not.to.include('con-coltile__track-cell--passed');
  });

  it('the passed cell\'s IMPULSE survives the touch\'s own re-render — an attribute, never a class (FLAKE ZERO)', async () => {
    // The glide's `onCellPassed`: the touch (a reactive write → the cell turns `--passed` through its bound classes),
    // then the impulse, in the SAME task. A class written there was wiped by the flush — the middle cell of a
    // two-step leg never lit (`console-parliament-unity`).
    void requestColonyTrackWave([{colony: ColonyName.LUNA, before: 2, after: 6}], {anchors: 'stage', rhythm: 'rail', reduced: false});
    const w = mountTile({projectedPosition: 6});
    const cell = w.findAll('.con-coltile__track-cell')[3].element;
    noteColonyTrackWaveTouched(ColonyName.LUNA, 3);
    sweepTrackCell(cell);
    cell.classList.add('probe-imperative-class');
    await w.vm.$nextTick();
    expect(cellClasses(w)[3], 'the touch re-rendered the cell').to.include('con-coltile__track-cell--passed');
    expect(cell.hasAttribute(TRACK_CELL_SWEEP_ATTR), 'the impulse stands through the re-render').to.eq(true);
    expect(cell.classList.contains('probe-imperative-class'), 'a CLASS written there is wiped — why the impulse is not one').to.eq(false);
    unsweepTrackCell(cell);
    expect(cell.hasAttribute(TRACK_CELL_SWEEP_ATTR)).to.eq(false);
  });
});
