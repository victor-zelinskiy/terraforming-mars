/*
 * THE BOARD GLIDES — and a board that says «in motion» always has someone looking at it (FREEZE ZERO, issue #198 ·
 * CI game 630 under the boot curtain · the box's game 3097, `wait-graph/ceiling/board-geometry:stable`).
 *
 * The section's calm verdict (`boardGeometryStable()`) used to read a bare flag — «a board transform is in flight» —
 * raised by every fit that moved the planet and lowered in ONE place: inside a per-frame look that stopped SILENTLY on
 * a hidden stage or with no `.board-cont`, its flag left up, trusting one branch of the stage's ResizeObserver (or the
 * placement's rising edge) to wake it. Three roads left it standing with nobody looking, each read off the code:
 *  · L1 — the stage goes `display: none` and comes back between two rendering updates (game 3097: A «Вернуться к
 *    заседанию» restored a parked sitting under a `space` question and the sitting yielded back in the next reaction,
 *    inside one 1.36 s frame of a ×3 page): the observer sees the same box twice and says nothing;
 *  · L2 — the stage comes back in ANOTHER box and the fit lands on the same scale: the calibration answered «banned by
 *    a tween» and nothing asked the look again;
 *  · L3 — the look found no `.board-cont` once and returned for good.
 * …and a fourth no road named: a look that runs but never reads its target (the Moon's two boards — PLAN's frontier
 * entry) kept the flag for the whole game.
 *
 * And the cycle that let only a clock end it: another seat's landing waited for a calm board; the calm verdict needed
 * the look resumed; the one reaction that resumes it is the viewer's own placement coming alive — held by admission
 * `remote-landing`, i.e. by that very landing.
 *
 * jsdom lays nothing out, so the stand-in board PAINTS AT ITS TARGET at once (its box is computed from the vars the fit
 * writes — the transition already over), unless the spec offsets it (`drift`) or hides it (`hide` — the section
 * `v-show`n away, its `shown` prop down with it). There is no ResizeObserver in jsdom: the spec lends one and fires it
 * by hand — or does not.
 *
 * WHAT «NOBODY LOOKING» MEANS here is narrow on purpose: the glide's own LOOK (its frame loop) or a fit / pass frame of
 * the section — never the glide's bound, which is a timer that ends it and looks at nothing. And every road is judged
 * at once (a frame after the board is back, or at the camera's own settle), never after a span that outlasts the
 * glide's bound: a glide that stopped looking and waited for its bound passed every road of the first form.
 */
import {expect} from 'chai';
import {defineComponent, h, nextTick, PropType} from 'vue';
import {mount, VueWrapper} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import {GameModel} from '@/common/models/GameModel';
import {PlayerViewModel, PublicPlayerModel} from '@/common/models/PlayerModel';
import {SpaceModel} from '@/common/models/SpaceModel';
import {TileType} from '@/common/TileType';
import {consoleState} from '@/client/console/consoleRouter';
import {cellPosCache, bonusZoneCache, relationMarked} from '@/client/components/console/consoleBoardSectionState';
import {boardGeometryStable, resetBoardSpaceGeometry} from '@/client/console/boardSpaceGeometry';
import {enterPlanetFocus, planetFocusState, resetPlanetFocus} from '@/client/console/planetFocus';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {waitTable} from '@/client/console/kernel/flowScope';
import {ceilingStats, resetCeilingStats} from '@/client/console/waitGraph/ceilingWait';
import {abortRemotePlacements, remotePlacementState, stageRemotePlacements} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {clearRemoteRevealHolds, isRemoteRevealHeld} from '@/client/console/tilePlacement/remoteRevealHold';
import {resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {BOARD_GLIDE_LOOK} from '@/client/console/boardGlide';
import {beginLoading, resetSceneTransitionForTest} from '@/client/console/loadingScreenState';
import ConsoleBoardSection from '@/client/components/console/ConsoleBoardSection.vue';

function box(left: number, top: number, width: number, height: number): DOMRect {
  return {left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({})} as DOMRect;
}

/** `.board-cont`'s own box (the section's `BOARD_CONT_W/H`). */
const CONT_W = 670;
const CONT_H = 600;

/** What the spec does to the page: the stage's box, the section hidden, the board painted off its target. */
type Page = {stage: {w: number, h: number}, hidden: boolean, drift: number};

/**
 * THE STAND-IN BOARD — no cells (the calibration then finds «nothing rendered» and folds nothing: the only glides are
 * the fits' own), and a `.board-cont` painted exactly where the fit's vars put it.
 */
function boardStub(page: Page) {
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
      stage.getBoundingClientRect = () => (page.hidden ? box(0, 0, 0, 0) : box(0, 0, page.stage.w, page.stage.h));
      // …and its LAYOUT box, which the look reads the transform from (#278): alone in the stage, centred in it.
      const layout = (read: () => number) => ({configurable: true, get: () => (page.hidden ? 0 : read())});
      Object.defineProperty(cont, 'offsetWidth', layout(() => CONT_W));
      Object.defineProperty(cont, 'offsetHeight', layout(() => CONT_H));
      Object.defineProperty(cont, 'offsetLeft', layout(() => (page.stage.w - CONT_W) / 2));
      Object.defineProperty(cont, 'offsetTop', layout(() => (page.stage.h - CONT_H) / 2));
      cont.getBoundingClientRect = () => {
        if (page.hidden) {
          return box(0, 0, 0, 0);
        }
        const scale = parseFloat(document.documentElement.style.getPropertyValue('--board-scale')) || 1;
        const rawX = stage.style.getPropertyValue('--con-board-dx');
        const rawY = stage.style.getPropertyValue('--con-board-dy');
        const dx = (rawX !== '' ? parseFloat(rawX) : 6) + page.drift;
        const dy = rawY !== '' ? parseFloat(rawY) : -4;
        const w = CONT_W * scale;
        const hgt = CONT_H * scale;
        return box(page.stage.w / 2 + dx - w / 2, page.stage.h / 2 + dy - hgt / 2, w, hgt);
      };
    },
    render() {
      return h('div', {class: 'board-cont'});
    },
  });
}

/** jsdom has no ResizeObserver: the spec lends one and fires it by hand — or, on L1, does not. */
class StageObserver {
  static last: StageObserver | undefined;
  constructor(private readonly callback: () => void) {
    StageObserver.last = this;
  }
  observe(): void {}
  disconnect(): void {}
  fire(): void {
    this.callback();
  }
}

const THIS_PLAYER = {color: 'red'} as unknown as PublicPlayerModel;
const PLAYER_VIEW = {
  id: 'p-player-id',
  thisPlayer: THIS_PLAYER,
  players: [THIS_PLAYER],
  game: {gameOptions: {boardName: 'tharsis', expansions: {}}, spaces: []},
} as unknown as PlayerViewModel;

function space(id: string, over: Partial<SpaceModel> = {}): SpaceModel {
  return {id, x: 0, y: 0, spaceType: 'land', bonus: [], ...over} as unknown as SpaceModel;
}

async function flush(): Promise<void> {
  for (let i = 0; i < 12; i++) {
    await Promise.resolve();
  }
  await nextTick();
}

/**
 * «UNSTABLE WITH NOBODY LOOKING» — the verdict says the board moves, yet no frame, timer or wait of the section (or of
 * its glide) stands, and the camera is in no transition of its own (whose end is the session's guaranteed release).
 */
function unstableWithNobodyLooking(): boolean {
  const camera = planetFocusState.phase !== 'idle' && planetFocusState.phase !== 'active';
  const looking = waitTable().some((row) => (/board-glide/.test(row.owner) && row.what === BOARD_GLIDE_LOOK) ||
    (/board-section/.test(row.owner) && /the board's fit|a calibration pass/.test(row.what)));
  return !boardGeometryStable() && !looking && !camera;
}

/** The glide's own ceiling lines (`board-glide:at-target`) said so far. */
function glideBounds(): number {
  return ceilingStats.recent.filter((hit) => hit.id === 'board-glide:at-target').length;
}

describe('the board glides — «in motion» is a fact with an owner that ends it (#198 · game 3097)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);
  let clock: ManualFlowClock;
  let page: Page;
  let wrapper: VueWrapper | undefined;
  let lentObserver = false;
  let savedSpace: string | undefined;

  /** Advance the kernel's clock frame by frame, letting Vue's flushes and the promise chains run between frames. */
  async function advance(ms: number): Promise<void> {
    for (let t = 0; t < ms; t += 16) {
      clock.advance(Math.min(16, ms - t));
      await flush();
    }
  }

  async function mountAt(stage: {w: number, h: number}, drift = 0): Promise<void> {
    page = {stage, hidden: false, drift};
    wrapper = mount(ConsoleBoardSection, {
      global: {...globalConfig.global, stubs: {GameBoardView: boardStub(page), ConsoleBoardCursor: true}},
      props: {playerView: PLAYER_VIEW, placementActive: false},
    });
    await flush();
    // The boot fit and its calibration pass («nothing rendered») run out: the board stands calm.
    await advance(200);
    expect(boardGeometryStable(), 'the board stands calm after its first fit').is.true;
  }

  /** A real resize the observer reports: the fit re-derives the framing for the new box. */
  async function resizeTo(stage: {w: number, h: number}): Promise<void> {
    page.stage = stage;
    StageObserver.last?.fire();
    await advance(16);
  }

  /** The section `v-show`n away (its box 0×0) — and back: the shell's condition, handed down as `shown`. */
  async function hide(): Promise<void> {
    page.hidden = true;
    await wrapper!.setProps({shown: false});
  }
  async function show(): Promise<void> {
    page.hidden = false;
    await wrapper!.setProps({shown: true});
  }

  /** Frame by frame until the camera's own guaranteed settle — and not one frame more. */
  async function untilCameraSettles(): Promise<void> {
    for (let i = 0; i < 200 && planetFocusState.phase !== 'active'; i++) {
      await advance(16);
    }
    expect(planetFocusState.phase, 'the camera settled on its own guarantee').eq('active');
  }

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
    clock = createManualClock(0);
    setFlowClock(clock);
    document.documentElement.style.removeProperty('--board-scale');
  });

  afterEach(async () => {
    wrapper?.unmount();
    wrapper = undefined;
    abortRemotePlacements();
    clearRemoteRevealHolds();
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

  it('L1 — the camera\'s glide, the stage hidden for ONE look and back in the same box with NO resize reported: the board is calm again', async () => {
    await mountAt({w: 1296, h: 1116});
    // The viewer's own `space` question engages the camera (the RAW prompt — game 3097's #66): the focus fit moves
    // the planet and the glide starts.
    enterPlanetFocus();
    await flush();
    expect(boardGeometryStable(), 'the camera is entering').is.false;
    // A «Вернуться к заседанию» restores a sitting (the board section `display: none`) and the sitting yields back in
    // the next reaction: one look of the glide reads a hidden stage, and the board is back before the observer's turn.
    await hide();
    await advance(16);
    await show();
    // The camera settles (its own guaranteed release) — judged at that very frame, the glide's bound still far off.
    await untilCameraSettles();
    await flush();
    expect(unstableWithNobodyLooking(), 'at the camera\'s settle: unstable with nobody looking').is.false;
    expect(boardGeometryStable(), 'the board is at rest at its target — the verdict says so with no resize and no placement').is.true;
    expect(glideBounds(), 'no glide waited for its bound').eq(0);
  });

  it('L2 — the stage comes back in ANOTHER box and the fit lands on the SAME scale: the calibration is not «banned by a tween» for good', async () => {
    await mountAt({w: 1296, h: 1116});
    // A real resize: the fit glides the planet to its new scale (×2.000 → ×1.540, the width binding).
    await resizeTo({w: 1000, h: 900});
    expect(boardGeometryStable(), 'the planet glides to its new scale').is.false;
    await hide();
    await advance(16);
    expect(unstableWithNobodyLooking(), 'right after the hidden look').is.false;
    expect(boardGeometryStable(), 'a hidden board is at rest: the glide ended at that look').is.true;
    // Back in a taller box — the width still binds, the scale is the same: nothing moves but the look owed to the return.
    await show();
    await resizeTo({w: 1000, h: 950});
    await advance(16 * 4);
    expect(unstableWithNobodyLooking(), 'after the return\'s fit and its calibration pass').is.false;
    expect(boardGeometryStable(), 'the board is calm a few frames after its return').is.true;
    expect(glideBounds(), 'no glide waited for its bound').eq(0);
  });

  it('L3 — the look finds NO `.board-cont` once: the glide ends by name instead of stopping with its flag up', async () => {
    await mountAt({w: 1296, h: 1116});
    await resizeTo({w: 1000, h: 900});
    expect(boardGeometryStable()).is.false;
    const cont = wrapper!.find('.board-cont').element as HTMLElement;
    cont.classList.remove('board-cont');
    await advance(16);
    cont.classList.add('board-cont');
    expect(unstableWithNobodyLooking(), 'right after the look that found no board').is.false;
    expect(boardGeometryStable(), 'calm at that very look').is.true;
    expect(glideBounds(), 'no glide waited for its bound').eq(0);
  });

  it('the look OWED to a hidden stage is taken on the board\'s RETURN — its shown edge, with no resize reported: a glide, then its pass', async () => {
    await mountAt({w: 1296, h: 1116});
    await resizeTo({w: 1000, h: 900});
    await hide();
    await advance(16);
    expect(boardGeometryStable(), 'the glide ended on the hidden stage').is.true;
    // A minute behind a hand: nothing is owed to a board nobody sees.
    await advance(1000);
    const rows = (): Array<string> => waitTable().filter((row) => /board-(section|glide)/.test(row.owner)).map((row) => row.what);
    expect(rows(), 'no look, no pass while the stage is away').to.not.include(BOARD_GLIDE_LOOK);
    // The board is back in the SAME box — the observer says nothing (game 3097).
    await show();
    const seen = new Set<string>();
    for (let i = 0; i < 8; i++) {
      await advance(16);
      rows().forEach((what) => seen.add(what));
    }
    expect([...seen], 'the owed look is taken: a glide looks at the board that came back').to.include(BOARD_GLIDE_LOOK);
    expect([...seen], '…and the pass its end owes follows at the target').to.include('a calibration pass of the board\'s framing');
    expect(boardGeometryStable()).is.true;
    // …and it is owed ONCE: the next round trip finds nothing to take.
    await hide();
    await show();
    await advance(16);
    expect(rows(), 'nothing replays on a later return').to.not.include(BOARD_GLIDE_LOOK);
  });

  /*
   * #198 — UNDER THE BOOT CURTAIN (CI game 630: `scene-transition/hold-bound/board-fit`, «tween on, 0 stable» for the
   * hold's whole 6 s). The stand-in board renders no cells, so its calibration never converges: here nothing but a
   * board that has no geometry to converge may let the curtain go — the control says its bound.
   */
  it('#198 — a glide whose stage is hidden for one look lets the boot curtain go at that look, never at its 6 s bound', async () => {
    const lines: Array<string> = [];
    const realWarn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      lines.push(args.map(String).join(' '));
    };
    const fitBound = (): boolean => lines.some((line) => line.includes('hold "board-fit" hit its 6000ms bound'));
    try {
      beginLoading('sync');
      await mountAt({w: 1296, h: 1116});
      await resizeTo({w: 1000, h: 900});
      await hide();
      await advance(16);
      await show();
      await advance(7000);
      expect(fitBound(), 'the curtain went at the hidden look').is.false;
      expect(glideBounds(), 'no glide waited for its bound').eq(0);

      // The control: the same boot with no hidden look — nothing can release the stand-in's curtain but its bound.
      wrapper!.unmount();
      wrapper = undefined;
      resetSceneTransitionForTest();
      beginLoading('sync');
      await mountAt({w: 1296, h: 1116});
      await resizeTo({w: 1000, h: 900});
      await advance(7000);
      expect(fitBound(), 'the control: the bound speaks when nothing released the hold').is.true;
    } finally {
      console.warn = realWarn;
    }
  });

  it('a look that runs but NEVER reads its target (the Moon\'s two boards) ends on its bound — named, never standing for the game', async () => {
    await mountAt({w: 1296, h: 1116}, 0);
    // From here the board is painted 20 px beside where the guard expects it: the look runs on every frame and never
    // reads «at its target».
    page.drift = 20;
    await resizeTo({w: 1000, h: 900});
    expect(boardGeometryStable()).is.false;
    await advance(10_000);
    expect(boardGeometryStable(), 'the glide is over: the transition had its whole time').is.true;
    expect(ceilingStats.recent.map((hit) => hit.id), 'its end on the bound is SAID — a wait-graph ceiling of its own')
      .to.include('board-glide:at-target');
    expect(ceilingStats.recent.map((hit) => hit.id)).to.not.include('board-geometry:stable');
  });

  it('THE CYCLE — another seat\'s landing waits for a calm board, the viewer\'s own placement is held for that landing and never rises: the landing still lands, on the calm edge', async () => {
    await mountAt({w: 1296, h: 1116});
    // The page applies ONE view: the viewer's own `space` question (the camera starts for it — the placement itself
    // is held by admission `remote-landing`) and another seat's city, owed to the board BEFORE that grid lights.
    enterPlanetFocus();
    await flush();
    stageRemotePlacements([space('21')], [space('21', {tileType: TileType.CITY, color: 'blue'})], {gamePhase: 'action'});
    expect(remotePlacementState.queued, 'the city is owed to the board').eq(1);
    expect(isRemoteRevealHeld('21'), 'its cell reads untouched until it lands').is.true;
    // The sitting's round trip through «hidden» inside one frame — and no resize is ever reported.
    await hide();
    await advance(16);
    await show();
    // `placementActive` stays false for the whole test: the one reaction that used to resume the look never comes.
    // The landing lands on the camera's own settle — a few frames after it, never on a bound.
    await untilCameraSettles();
    await advance(16 * 6);
    expect(remotePlacementState.queued, 'the landing is done — it did not wait for the placement it holds').eq(0);
    expect(isRemoteRevealHeld('21'), 'the city stands on the board').is.false;
    expect(ceilingStats.recent.map((hit) => hit.id), 'the calm EDGE ended the wait — never its ceiling').to.not.include('board-geometry:stable');
    expect(glideBounds(), 'no glide waited for its bound').eq(0);
  });
});
