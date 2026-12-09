/*
 * #379 — THE PASS AFTER A GLIDE's BOUND MEASURED A BOARD THE PAGE HAD NOT MOVED YET (CI run 48195694072, `748519512e`,
 * `console-soil-bacteria` (A · D) at 4K: `scene-transition/hold-bound/board-fit`). The hold's whole word:
 *
 *   glide on, 0 at target, 0 looks (0 past …), looking every frame, last: painted s3.446 off 174,-95 vs target s3.446
 *   off 174,-95 · owed pass · passes 3 of 6 · trail +748 drift size -37,-14 off 84,-45 > +1959 banned by a glide >
 *   +3159 glide bound > +3402 drift size -15,-13 off 84,-45 > +4218 banned by a glide > +5710 glide at-target >
 *   +5949 drift size 15,13 off -79,43
 *
 * The first pass found the board 84,-45 off the stage's centre and folded it (6,-4 → 90,-49). Its glide ended on its
 * BOUND (2.4 s of wall time, one look past the transform's time — a page painting a frame a second), and the pass its
 * end owes measured the board again: off 84,-45 — the SAME offset, to the pixel, and the size drift of a box measured
 * at the OLD scale. The board had not moved: on CI's 4K software renderer a composited transform does not start
 * until the compositor has drawn it, and until then the page reports the transition's START pose. The pass folded the
 * offset a second time (→ 174,-95), the board glided there, the third pass found the overshoot (-79,43) — and the
 * curtain's 6 s bound came first. A glide's bound is a wall-clock bound; whether the page has moved the board is a
 * different fact, and the page says it: the board's transform transition is still RUNNING (pending its start, or
 * mid-way) — `Element.getAnimations()`.
 *
 * THE PAGE OF THIS SPEC: frames every 400 ms (a 4K software page), and a COMPOSITOR busy with the boot until 3.4 s —
 * a transform written before that starts when it is free, runs its 300 ms, and until it starts the board is painted
 * where it was (the CSS transition's start pose); its `getAnimations()` lists the running transition meanwhile. The
 * stand-in renders ONE content box (a planetary-event chip) whose centre stands 27.5,-15 board px off the box's centre
 * — the CI board's first reading, «off 84,-45» at ×3.277 — with the section's own natural size (no size drift: the
 * fold is the only correction, so the honest convergence is ONE fold).
 */
import {expect} from 'chai';
import {defineComponent, h, nextTick, PropType} from 'vue';
import {mount, VueWrapper} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import {GameModel} from '@/common/models/GameModel';
import {PlayerViewModel, PublicPlayerModel} from '@/common/models/PlayerModel';
import {consoleState} from '@/client/console/consoleRouter';
import {cellPosCache, bonusZoneCache, relationMarked} from '@/client/components/console/consoleBoardSectionState';
import {resetBoardSpaceGeometry} from '@/client/console/boardSpaceGeometry';
import {resetPlanetFocus} from '@/client/console/planetFocus';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {ceilingStats, resetCeilingStats} from '@/client/console/waitGraph/ceilingWait';
import {resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {beginLoading, resetSceneTransitionForTest} from '@/client/console/loadingScreenState';
import ConsoleBoardSection from '@/client/components/console/ConsoleBoardSection.vue';

function box(left: number, top: number, width: number, height: number): DOMRect {
  return {left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({})} as DOMRect;
}

/** `.board-cont`'s own box (the section's `BOARD_CONT_W/H`). */
const CONT_W = 670;
const CONT_H = 600;
/** The CI stage at 4K. */
const STAGE = {w: 2876, h: 1826};
/** The content's box in board px: its centre off the box's centre, its size the section's seeded natural box. */
const CONTENT = {cx: -27.5, cy: 15, w: 644, h: 556};
/** A frame of the page — a 4K software renderer. */
const FRAME_MS = 400;
/** The board's transition (`console.less` § `.con-board--fitted`). */
const TRANSITION_MS = 300;

type Pose = {x: number, y: number, s: number};

/**
 * THE PAGE's COMPOSITOR — a transform written while it is busy starts when it is free; until it starts the board is
 * painted where it stood (the transition's start pose); then it runs its 300 ms. A write during a run starts the next
 * transition from the pose painted at that moment (a CSS retarget).
 */
type Compositor = {busyUntil: number, from: Pose | undefined, startsAt: number};

function paintedPose(c: Compositor, target: Pose, now: number): Pose {
  if (c.from === undefined) {
    return target;
  }
  if (now < c.startsAt) {
    return c.from;
  }
  const k = Math.min(1, (now - c.startsAt) / TRANSITION_MS);
  return {x: c.from.x + (target.x - c.from.x) * k, y: c.from.y + (target.y - c.from.y) * k, s: c.from.s + (target.s - c.from.s) * k};
}

function transformRunning(c: Compositor, now: number): boolean {
  return c.from !== undefined && now < c.startsAt + TRANSITION_MS;
}

/** What the page reports for a running CSS transition of `transform` (only what the section may read of it). */
const TRANSFORM_TRANSITION = {playState: 'running', pending: true, transitionProperty: 'transform'};

type Page = {compositor: Compositor, writes: Array<{at: number, dx: number}>};

function boardStub(page: Page, clock: () => ManualFlowClock) {
  return defineComponent({
    name: 'GameBoardView',
    props: {
      game: {type: Object as PropType<GameModel>, required: true},
      players: {type: Array as PropType<ReadonlyArray<PublicPlayerModel>>, required: true},
      tileView: {type: String, required: true},
    },
    emits: ['toggleTileView'],
    mounted() {
      const cont = this.$el as HTMLElement;
      const stage = cont.parentElement as HTMLElement;
      const content = cont.querySelector('.scale-event') as HTMLElement;
      stage.getBoundingClientRect = () => box(0, 0, STAGE.w, STAGE.h);
      // Alone in the stage, its layout box centred in it (#278).
      const layout = (read: () => number) => ({configurable: true, get: read});
      Object.defineProperty(cont, 'offsetWidth', layout(() => CONT_W));
      Object.defineProperty(cont, 'offsetHeight', layout(() => CONT_H));
      Object.defineProperty(cont, 'offsetLeft', layout(() => (STAGE.w - CONT_W) / 2));
      Object.defineProperty(cont, 'offsetTop', layout(() => (STAGE.h - CONT_H) / 2));
      const target = (): Pose => {
        const rawX = stage.style.getPropertyValue('--con-board-dx');
        const rawY = stage.style.getPropertyValue('--con-board-dy');
        return {
          x: rawX !== '' ? parseFloat(rawX) : 6,
          y: rawY !== '' ? parseFloat(rawY) : -4,
          s: parseFloat(document.documentElement.style.getPropertyValue('--board-scale')) || 1,
        };
      };
      const painted = (): Pose => paintedPose(page.compositor, target(), clock().now());
      cont.getBoundingClientRect = () => {
        const p = painted();
        const w = CONT_W * p.s;
        const hgt = CONT_H * p.s;
        return box(STAGE.w / 2 + p.x - w / 2, STAGE.h / 2 + p.y - hgt / 2, w, hgt);
      };
      content.getBoundingClientRect = () => {
        const p = painted();
        const w = CONTENT.w * p.s;
        const hgt = CONTENT.h * p.s;
        return box(STAGE.w / 2 + p.x + CONTENT.cx * p.s - w / 2, STAGE.h / 2 + p.y + CONTENT.cy * p.s - hgt / 2, w, hgt);
      };
      // The page's own word on the board's transition (jsdom has no `getAnimations` — the stand-in lends it).
      (cont as unknown as {getAnimations: () => ReadonlyArray<unknown>}).getAnimations = () =>
        (transformRunning(page.compositor, clock().now()) ? [TRANSFORM_TRANSITION] : []);
      // A transform write starts a transition FROM the pose painted at that moment, when the compositor is free.
      const set = stage.style.setProperty.bind(stage.style);
      stage.style.setProperty = (name: string, value: string | null, priority?: string) => {
        if (name === '--con-board-dx' || name === '--con-board-dy') {
          const now = clock().now();
          const from = painted();
          page.compositor.from = from;
          page.compositor.startsAt = Math.max(now + 16, page.compositor.busyUntil);
          if (name === '--con-board-dx') {
            page.writes.push({at: now, dx: parseFloat(String(value))});
          }
        }
        set(name, value, priority);
      };
    },
    render() {
      return h('div', {class: 'board-cont'}, [h('div', {class: 'scale-event'})]);
    },
  });
}

/** jsdom has no ResizeObserver: the spec lends one that never fires (the stage never resizes here). */
class StageObserver {
  observe(): void {}
  disconnect(): void {}
}

const THIS_PLAYER = {color: 'red'} as unknown as PublicPlayerModel;
const PLAYER_VIEW = {
  id: 'p-player-id',
  thisPlayer: THIS_PLAYER,
  players: [THIS_PLAYER],
  game: {gameOptions: {boardName: 'tharsis', expansions: {}}, spaces: []},
} as unknown as PlayerViewModel;

async function flush(): Promise<void> {
  for (let i = 0; i < 12; i++) {
    await Promise.resolve();
  }
  await nextTick();
}

/** A 4K software page: the kernel's timers keep their time, a frame comes only on the page's frame grid. */
function slowPageClock(): ManualFlowClock {
  const base = createManualClock(0);
  return {
    ...base,
    nextFrame: (fn) => {
      const at = (Math.floor(base.now() / FRAME_MS) + 1) * FRAME_MS;
      const handle = base.setTimeout(fn, at - base.now());
      return () => base.clearTimeout(handle);
    },
  };
}

describe('#379 — a pass measures a board the page has MOVED: never the start pose of a transform it has not begun', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(30_000);
  let clock: ManualFlowClock;
  let wrapper: VueWrapper | undefined;
  let lentObserver = false;
  let savedSpace: string | undefined;
  const lines: Array<string> = [];
  const realWarn = console.warn;

  async function advance(ms: number): Promise<void> {
    for (let t = 0; t < ms; t += 16) {
      clock.advance(Math.min(16, ms - t));
      await flush();
    }
  }

  /** The boot under the curtain: the board mounts, its hold is armed, its first fit lands. */
  async function boot(busyUntil: number): Promise<Page> {
    const page: Page = {compositor: {busyUntil, from: undefined, startsAt: -Infinity}, writes: []};
    beginLoading('sync');
    wrapper = mount(ConsoleBoardSection, {
      global: {...globalConfig.global, stubs: {GameBoardView: boardStub(page, () => clock), ConsoleBoardCursor: true}},
      props: {playerView: PLAYER_VIEW, placementActive: false},
    });
    await flush();
    return page;
  }

  const fitBound = (): boolean => lines.some((line) => line.includes('hold "board-fit" hit its 6000ms bound'));
  const glideLines = (): number => ceilingStats.recent.filter((hit) => hit.id === 'board-glide:at-target').length;

  before(() => {
    const scope = globalThis as {ResizeObserver?: unknown};
    if (scope.ResizeObserver === undefined) {
      scope.ResizeObserver = StageObserver;
      lentObserver = true;
    }
  });
  after(() => {
    if (lentObserver) {
      delete (globalThis as {ResizeObserver?: unknown}).ResizeObserver;
    }
  });

  beforeEach(() => {
    savedSpace = consoleState.boardSpaceId;
    consoleState.boardSpaceId = undefined;
    resetCeilingStats();
    resetWorkspaceStack();
    resetSceneTransitionForTest();
    clock = slowPageClock();
    setFlowClock(clock);
    document.documentElement.style.removeProperty('--board-scale');
    lines.splice(0);
    console.warn = (...args: Array<unknown>) => {
      const line = args.map(String).join(' ');
      if (line.startsWith('[scene-transition]')) {
        lines.push(line);
        return;
      }
      realWarn(...args);
    };
  });

  afterEach(async () => {
    console.warn = realWarn;
    wrapper?.unmount();
    wrapper = undefined;
    resetPlanetFocus();
    resetBoardSpaceGeometry();
    resetSceneTransitionForTest();
    await flush();
    clock.advance(60_000);
    await flush();
    setFlowClock(undefined);
    consoleState.boardSpaceId = savedSpace;
    cellPosCache.clear();
    bonusZoneCache.clear();
    relationMarked.clear();
  });

  it('the control — a compositor that keeps up: ONE fold, the glide reads its target, the curtain goes on that pass', async () => {
    const page = await boot(0);
    await advance(8000);
    expect(page.writes.map((w) => w.dx), 'one fold of the honest offset (6 + 84.1)').deep.eq([90.1]);
    expect(fitBound(), 'the hold was released on the converged pass, never by its bound').is.false;
    expect(glideLines(), 'the glide read its target').eq(0);
  });

  it('the page has not begun the transform when the glide\'s bound comes: the pass waits for the page to move the board — ONE fold, no overshoot, the curtain goes before its bound', async () => {
    // The compositor is busy with the boot until 3.4 s: the fold written at the first pass (0.4 s) starts only then —
    // past the glide's 2.4 s bound and past the frame the pass its end owes runs in (3.2 s).
    const page = await boot(3400);
    await advance(8000);
    // The whole signature at once — CI's: the offset folded twice (90.1 → 174.2) and back (→ 90.1), the curtain's bound.
    expect({
      // the fold is folded ONCE — a pass never measures the transform's start pose
      folds: page.writes.map((w) => w.dx),
      // the curtain's board-fit hold never runs to its 6 s bound
      curtainBound: fitBound(),
      // a look at a transform the page still runs is the page's time, never the look's defect: no ceiling line
      glideCeilings: glideLines(),
    }).deep.eq({folds: [90.1], curtainBound: false, glideCeilings: 0});
  });
});
