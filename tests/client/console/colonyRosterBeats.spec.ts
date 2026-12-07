import {expect} from 'chai';
import {gsap} from 'gsap';
import {EffectScope, effectScope, watch} from 'vue';
import {ColonyName} from '@/common/colonies/ColonyName';
import {ColonyModel} from '@/common/models/ColonyModel';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {
  abortColonyRoster, colonyRosterState, presentedColonyRoster, registerColonyRosterHost, resetColonyRoster, seedColonyRosterHolds,
} from '@/client/console/colonyRoster/consoleColonyRoster';
import {__resetMotionTokensForTesting, setMotionSpeedPreset} from '@/client/components/motion/motionTokens';
import {waitTable} from '@/client/console/kernel/flowScope';
import {installMotionClock, MOTION_FRAME_MS, MotionClock} from '../testing/motionClock';

const {CERES, EUROPA, IO, LUNA} = ColonyName;

function view(...names: Array<ColonyName>): PlayerViewModel {
  return {game: {colonies: names.map((name) => ({name, colonies: [], isActive: true, trackPosition: 1, visitor: undefined}))}} as unknown as PlayerViewModel;
}

const BEFORE = view(CERES, EUROPA);
/** An ADDITION — the grid changes its population: the beats are the reseat (out, the fit, in), then the arrival. */
const ADDED = view(CERES, EUROPA, IO);
const ADDED_AGAIN = view(CERES, EUROPA, IO, LUNA);

/**
 * THE ROSTER CEREMONY'S BEATS ARE WAITS OF ITS RUN (FREEZE ZERO, stage 3 — every wait bounded and owned).
 *
 * A watcher's ceremony on the colony GRID, played by the real director on a grid rendered the way the section renders
 * it: the PRESENTED table (`presentedColonyRoster`) — a tile kept by name keeps its node, one that entered mounts fresh,
 * one that left unmounts — re-rendered when the held table is released. Both clocks are the spec's (`motionClock.ts`).
 *
 * Pinned: a beat never STARTS on an ended ceremony (an abort between the reseat's two halves leaves the in-half
 * unplayed, and nothing of the ceremony is held dark, written or ended after it — not even the next ceremony); the
 * run's end gives back what the out-half let go; the safety is a net on the MOTION clock over the ceremony's ceiling
 * (a wall that runs while the motion stands never cuts the ceremony — each beat is caught up at its own ceiling), and
 * no faster setting shrinks it.
 */
describe('the colony roster ceremony — its beats are waits of its run', () => {
  let motion: MotionClock;
  let renderer: EffectScope;
  let table: ReadonlyArray<ColonyModel> = [];
  const nodes = new Map<string, HTMLElement>();

  function gridEl(): HTMLElement {
    return document.querySelector<HTMLElement>('.con-colonies .con-colonies__grid') as HTMLElement;
  }

  function tileNode(name: string): HTMLElement {
    const tile = document.createElement('div');
    tile.className = 'con-coltile';
    tile.setAttribute('data-test', `con-colony-${name}`);
    tile.innerHTML = '<div class="con-coltile__name"></div><div class="con-coltile__planet"></div>';
    return tile;
  }

  /** The section's render of the PRESENTED table (synchronous — the section's patch has landed by the controller's `nextTick`). */
  function render(): void {
    const names = presentedColonyRoster(table).map((c) => c.name as string);
    for (const [name, node] of [...nodes]) {
      if (!names.includes(name)) {
        node.remove();
        nodes.delete(name);
      }
    }
    for (const name of names) {
      const node = nodes.get(name) ?? tileNode(name);
      nodes.set(name, node);
      gridEl().appendChild(node);
    }
  }

  function tiles(): Array<HTMLElement> {
    return [...gridEl().querySelectorAll<HTMLElement>('.con-coltile')];
  }

  function planetOf(name: ColonyName): HTMLElement {
    return gridEl().querySelector<HTMLElement>(`[data-test="con-colony-${name}"] .con-coltile__planet`) as HTMLElement;
  }

  /** One macrotask: every promise chain settles. */
  function settleTasks(): Promise<void> {
    return new Promise((resolve) => setImmediate(resolve));
  }

  /** The WALL runs while the MOTION clock stands — a window that does not paint its motion: the kernel's clock alone. */
  async function wallOnly(maxMs: number, until: () => boolean): Promise<void> {
    for (let t = 0; t < maxMs && !until(); t += MOTION_FRAME_MS) {
      motion.flow.advance(MOTION_FRAME_MS);
      await settleTasks();
    }
  }

  beforeEach(() => {
    motion = installMotionClock();
    document.body.innerHTML = '<div class="con-colonies"><div class="con-colonies__grid"></div></div>';
    nodes.clear();
    table = BEFORE.game.colonies;
    render();
    renderer = effectScope(true);
    renderer.run(() => watch(() => colonyRosterState.held, render, {flush: 'sync'}));
    registerColonyRosterHost(() => true);
  });

  afterEach(() => {
    resetColonyRoster();
    renderer.stop();
    motion.uninstall();
    document.body.innerHTML = '';
  });

  it('an abort between the reseat\'s two halves: the in-half never plays, nothing is held dark, and the tiles come back', async () => {
    table = ADDED.game.colonies;
    seedColonyRosterHolds(BEFORE, ADDED);
    expect(colonyRosterState.live, 'a watcher\'s ceremony is owed on the grid').to.eq(true);
    // The out-half has played — the free orbit is named, the table released, the one fit on its way.
    await motion.until(() => colonyRosterState.orbit === IO, 'the reseat\'s out-half let the tiles go and the orbit opened');
    expect(tiles().map((tile) => tile.getAttribute('data-test'))).to.deep.eq([`con-colony-${CERES}`, `con-colony-${EUROPA}`, `con-colony-${IO}`]);

    abortColonyRoster();
    expect({live: colonyRosterState.live, orbit: colonyRosterState.orbit}).to.deep.eq({live: false, orbit: ''});
    await motion.advance(4 * MOTION_FRAME_MS);
    expect(gsap.getTweensOf(tiles()).length, 'no beat moves anything over an ended ceremony — the in-half is never started').to.eq(0);

    await motion.advance(2_000);
    expect(planetOf(IO).style.opacity, 'the arriving tile is never held dark over an ended ceremony').to.eq('');
    expect(tiles().map((tile) => tile.style.opacity), 'what the out-half let go, the run\'s end gave back').to.deep.eq(['', '', '']);
    expect({live: colonyRosterState.live, orbit: colonyRosterState.orbit, beat: colonyRosterState.beat}, 'nothing of the ceremony is written after its end')
      .to.deep.eq({live: false, orbit: '', beat: ''});
  });

  it('the aborted ceremony\'s tail ends nothing of the next one: a change seeded right after the abort plays out whole', async () => {
    table = ADDED.game.colonies;
    seedColonyRosterHolds(BEFORE, ADDED);
    await motion.until(() => colonyRosterState.orbit === IO, 'the reseat\'s out-half let the tiles go and the orbit opened');
    abortColonyRoster();

    // The next view carries the next change, the grid still standing.
    table = ADDED_AGAIN.game.colonies;
    seedColonyRosterHolds(ADDED, ADDED_AGAIN);
    expect({live: colonyRosterState.live, change: colonyRosterState.change}).to.deep.eq({live: true, change: {kind: 'add', added: LUNA, slot: 3}});
    // The moment it ends, nothing of it may still be moving: a ceremony is ended by its own last beat — never by the
    // tail of the one aborted before it.
    let movingAtItsEnd = -1;
    const ends = effectScope(true);
    ends.run(() => watch(() => colonyRosterState.live, (up) => {
      if (!up) {
        // (Every node of the grid: a timeline still standing in GSAP's root is one that has not ended.)
        movingAtItsEnd = gsap.getTweensOf([...gridEl().querySelectorAll('*')]).length;
      }
    }, {flush: 'sync'}));
    try {
      await motion.until(() => !colonyRosterState.live, 'the next ceremony ends', 4_000);
    } finally {
      ends.stop();
    }
    expect(movingAtItsEnd, 'its arrival had landed when it ended — nothing else ended it').to.eq(0);
    expect(colonyRosterState.degraded, 'it played whole — nothing cut it').to.eq('');
    expect([planetOf(IO).style.opacity, planetOf(LUNA).style.opacity], 'both planets stand at rest').to.deep.eq(['', '']);
  });

  it('the safety is a net on the MOTION clock over the ceremony\'s ceiling: a wall that runs while the motion stands never cuts it — each beat is caught up at its own ceiling (the swift preset)', async () => {
    const warnWas = console.warn;
    const bounds: Array<string> = [];
    console.warn = (...args: Array<unknown>) => {
      const line = args.map(String).join(' ');
      if (line.startsWith('[flow] bound')) {
        bounds.push(line);
      }
    };
    try {
      setMotionSpeedPreset('swift');
      table = ADDED.game.colonies;
      seedColonyRosterHolds(BEFORE, ADDED);
      await settleTasks();
      const rows = waitTable().filter((row) => row.owner.startsWith('scene:colony-roster'))
        .map((row) => ({family: row.family, what: row.what, boundMs: row.boundMs}));
      // The beat is a wait of the run on its motion; the safety a net of the run — both CEILINGS: the swift preset's
      // motion is 0.65 of the base, the bounds stand at the base (360 + 1500; 360 + 900 + 4000).
      expect(rows, 'the run\'s rows').to.deep.include({family: 'motion', what: 'roster reseat out', boundMs: 1_860});
      expect(rows, 'the run\'s rows').to.deep.include({family: 'timer', what: 'the ceremony\'s safety', boundMs: 5_260});

      await wallOnly(10_000, () => !colonyRosterState.live);
      expect({live: colonyRosterState.live, degraded: colonyRosterState.degraded}, 'the ceremony ended whole — its safety never fired')
        .to.deep.eq({live: false, degraded: ''});
      expect(bounds.map((line) => /«(roster [a-z ]+)»/.exec(line)?.[1]), 'every beat that did not come was caught up at its ceiling, and said so')
        .to.deep.eq(['roster reseat out', 'roster reseat in', 'roster arrive']);
      expect(planetOf(IO).style.opacity, 'the arrived planet stands at rest').to.eq('');
      expect(tiles().map((tile) => tile.style.opacity), 'the tiles stand at rest').to.deep.eq(['', '', '']);
    } finally {
      console.warn = warnWas;
      setMotionSpeedPreset('standard');
      __resetMotionTokensForTesting();
    }
  });
});
