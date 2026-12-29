/*
 * BOARD BEAT PARK — the «полевой пакет ждёт видимую доску» module
 * (src/client/console/boardBeatPark.ts). Pins the four laws the venus-bonus
 * regression class rides on:
 *
 *  1. INERT WITHOUT A PROBE — no registered «watchable» verdict means the
 *     module changes nothing (desktop, tests, a torn-down shell).
 *  2. SEEDING — only while COVERED, first write wins per parameter (the drain
 *     glides from the value the player last SAW), claims snapshot alongside.
 *  3. THE PARK PREDICATE — scoped to the globalParameter batch it parks,
 *     holds while covered / while values are held / through the drain's
 *     glide half, and never touches any other source.
 *  4. THE DRAIN — settle → values release → the batch waits out the scale
 *     beat → un-parks; a board re-covered mid-settle re-parks everything.
 */
import {expect} from 'chai';
import {nextTick, ref} from 'vue';
import {GameModel} from '@/common/models/GameModel';
import {Color} from '@/common/Color';
import {
  BOARD_BEAT_PARK_SAFETY_MS, BOARD_BEAT_READING_MAX_MS, BOARD_BEAT_SCALE_MS, BOARD_BEAT_SETTLE_MS,
  boardBeatDisplayClaims, boardBeatDisplayParams, boardBeatParkPending,
  boardBeatParkState, boardBeatParksReveal, boardBeatStoryPending, boardStoryHeldByPlayer, boardStoryWaitsUnderACover,
  changedGlobalParams, drainBoardBeatsIfDue, holdBoardScaleForScene, releaseBoardScaleForScene,
  noteBoardBeatDrainGated, noteBoardScaleAdvance, registerBoardBeatLiveParams, registerBoardBeatRedrive, registerBoardBeatStoryMember,
  registerBoardCoverReasons, registerBoardStoryWaiter, registerBoardWatchableProbe, releaseBoardBeatPark,
  resetBoardBeatPark,
} from '@/client/console/boardBeatPark';
import {
  presentationLedgerSnapshot, resetPresentationLedger, settlePresentationDue, STORY_TELLING_GRACE_MS,
} from '@/client/console/presentationLedger';
import {consoleMotionMs} from '@/client/console/composables/useConsoleReducedMotion';
import {claimWorkspaceOutcome, resetWorkspaceOutcome} from '@/client/console/consoleWorkspaceOutcome';
import {currentRevealEvent, drawnCardsState, DrawnCardEntry, registerRevealQueuePark} from '@/client/components/drawnCards/drawnCardsState';
import {HeldGlobalParams} from '@/client/console/planetFocus';
import {causeOf} from '@/common/diagnostics/cause';
import {scaleStepStageAway, stepWitness} from '@/client/console/scaleStepReward/scaleStepStageAway';
import {reportSurfaceBeat} from '@/client/console/workspaceBeatStall';
import {registerPlayersScreenProbe} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {collapseWorkspaceStack, enterWorkspace, pushWorkspaceFrame, resetWorkspaceStack, setWorkspaceFramePhase, workspaceStackState} from '@/client/console/consoleWorkspaceStack';
import {registerWaitSource, tickWaitGraph} from '@/client/console/waitGraph/waitGraph';
import {parkWaitNodes} from '@/client/console/waitGraph/waitGraphSources';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';

function gameWith(partial: Partial<GameModel>): GameModel {
  return {
    temperature: -30,
    oxygenLevel: 0,
    oceans: 0,
    venusScaleLevel: 6,
    scaleBonusClaims: {},
    ...partial,
  } as GameModel;
}

function venusEntry(id = 71): DrawnCardEntry {
  return {
    id,
    source: {type: 'globalParameter', parameter: 'venus'},
    segments: [{source: {type: 'globalParameter', parameter: 'venus'}, count: 1}],
    cards: [{name: 'Ants'} as DrawnCardEntry['cards'][number]],
    takenIndices: new Set<number>(),
    acking: false,
    dismissed: false,
  } as DrawnCardEntry;
}

const LIVE: HeldGlobalParams = {temperature: -28, oxygenLevel: 1, oceans: 2, venusScaleLevel: 8};

/*
 * THE PARK RUNS ON THE KERNEL's CLOCK (#283): its steps are the story run's `after`s, and its window's times (the
 * gate's freshness, the sole cover's age) read the same clock — so every row installs a manual one and moves it. A
 * wall-clock sleep read a step at a moment the machine chose (the census's heaviest: 21 of them).
 */
let clock: ManualFlowClock;

async function microtasks(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

/** Let `ms` of the kernel's clock pass, a frame at a time — what a quiet promise arms between two frames is armed in time. */
async function elapse(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 16) {
    clock.advance(Math.min(16, left));
    await microtasks();
  }
}

describe('boardBeatPark', () => {
  let watchable = true;

  beforeEach(() => {
    resetBoardBeatPark();
    resetPresentationLedger();
    drawnCardsState.events.splice(0);
    clock = createManualClock(0);
    setFlowClock(clock);
    watchable = true;
    registerBoardWatchableProbe(() => watchable);
  });

  afterEach(async () => {
    resetBoardBeatPark();
    resetPresentationLedger();
    await microtasks();
    setFlowClock(undefined);
  });

  after(() => {
    // Bundle-shared module state: a leaked park (or probe, or a ledger
    // story's heartbeat) would decide a later spec's presentation.
    resetBoardBeatPark();
    resetPresentationLedger();
    drawnCardsState.events.splice(0);
  });

  it('A STEP OF THE DRAIN THAT THROWS ENDS THE DRAIN: the board is let go at once, never at the hold\'s ceiling', async () => {
    const off = registerBoardBeatStoryMember('spec:throws', {
      busy: () => true,
      quiet: () => {
        throw new Error('a member threw while it was asked for its quiet');
      },
    });
    const warn = console.warn;
    const error = console.error;
    console.warn = () => {};
    console.error = () => {};
    try {
      watchable = false;
      noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
      watchable = true;
      drainBoardBeatsIfDue();
      expect(boardBeatParkState.draining).to.equal(true);
      await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + consoleMotionMs(BOARD_BEAT_SCALE_MS) + 64);
      expect([boardBeatParkState.draining, boardBeatParkState.scaleStory, boardBeatParkPending()]).to.deep.equal([false, false, false]);
    } finally {
      console.warn = warn;
      console.error = error;
      off();
    }
  });

  it('is INERT without a registered probe', () => {
    resetBoardBeatPark(); // drops the probe too
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    expect(boardBeatParkState.heldParams).to.equal(undefined);
    expect(boardBeatParksReveal({type: 'globalParameter', parameter: 'venus'} as never)).to.equal(false);
    expect(boardBeatParkPending()).to.equal(false);
  });

  it('seeds NOTHING while the board is watchable', () => {
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    expect(boardBeatParkState.heldParams).to.equal(undefined);
    expect(boardBeatParkState.heldClaims).to.equal(undefined);
  });

  it('holds the PRE-CHANGE value while covered — first write wins per parameter', () => {
    watchable = false;
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    // A second response moves the same dial again: the drain must glide from
    // the value the player last SAW (6), never from the intermediate 8.
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 8}), gameWith({venusScaleLevel: 10}));
    // …and an unrelated dial seeds beside it without touching the first.
    noteBoardScaleAdvance(gameWith({temperature: -28, venusScaleLevel: 10}),
      gameWith({temperature: -26, venusScaleLevel: 10}));
    expect(boardBeatParkState.heldParams).to.deep.equal({venusScaleLevel: 6, temperature: -28});
    expect(boardBeatParkPending()).to.equal(true);
  });

  it('snapshots the pre-change CLAIM map (the chip capture plays on release)', () => {
    watchable = false;
    noteBoardScaleAdvance(
      gameWith({venusScaleLevel: 6, scaleBonusClaims: {}}),
      gameWith({venusScaleLevel: 8, scaleBonusClaims: {'venus-8': 'red' as Color}}));
    expect(boardBeatParkState.heldClaims).to.deep.equal({});
    expect(boardBeatDisplayClaims({'venus-8': 'red' as Color})).to.deep.equal({});
  });

  it('merges held values OVER the base presenter and releases to live', () => {
    watchable = false;
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    expect(boardBeatDisplayParams(LIVE)).to.deep.equal({...LIVE, venusScaleLevel: 6});
    releaseBoardBeatPark();
    expect(boardBeatDisplayParams(LIVE)).to.deep.equal(LIVE);
    expect(boardBeatDisplayClaims({'venus-8': 'red' as Color})).to.deep.equal({'venus-8': 'red' as Color});
  });

  it('parks ONLY the globalParameter batch, and only while something is owed', () => {
    const venus = {type: 'globalParameter', parameter: 'venus'} as const;
    // Covered → parked even with nothing held yet (a reload mid-park).
    watchable = false;
    expect(boardBeatParksReveal(venus as never)).to.equal(true);
    // Foreign shapes keep their own presenters, covered or not.
    expect(boardBeatParksReveal({type: 'tile'} as never)).to.equal(false);
    expect(boardBeatParksReveal({type: 'card', cardName: 'Ants'} as never)).to.equal(false);
    expect(boardBeatParksReveal(undefined)).to.equal(false);
    // Values held → still parked after the board opens (the glide goes first).
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    watchable = true;
    expect(boardBeatParksReveal(venus as never)).to.equal(true);
    // Released → un-parked.
    releaseBoardBeatPark();
    expect(boardBeatParksReveal(venus as never)).to.equal(false);
  });

  it('a PARKED batch is not in the queue: the claimed sibling behind it presents, the park holds for the bonus', () => {
    // «Raise Venus + draw» in one press — the Redux Venus pays its Venus step
    // FIRST, so the parked 8 % batch is the OLDER one. The park used to yield
    // to the claimed sibling (oldest-first would wall it), which put the bonus
    // card fullscreen over the trade. Now the queue skips the parked batch.
    const restoreQueue = registerRevealQueuePark((batch) => boardBeatParksReveal(batch.source));
    watchable = false;
    claimWorkspaceOutcome('colonies', 'Venus Redux', ['draw']);
    drawnCardsState.events.push(venusEntry(80));
    drawnCardsState.events.push({
      ...venusEntry(81),
      source: {type: 'colony', colonyName: 'Venus Redux'},
      segments: [{source: {type: 'colony', colonyName: 'Venus Redux'}, count: 1}],
    } as DrawnCardEntry);
    const venus = {type: 'globalParameter', parameter: 'venus'} as const;
    expect(boardBeatParksReveal(venus as never), 'the park holds regardless of the sibling').to.equal(true);
    expect(currentRevealEvent()?.id, 'the own batch of the workspace presents first').to.equal(81);
    expect(boardBeatParkPending(), 'the parked batch is still owed to the drain').to.equal(true);
    // The sibling consumed, the board back → the parked batch is next in line.
    drawnCardsState.events[1].dismissed = true;
    expect(currentRevealEvent(), 'nothing presents while the board is covered').to.equal(undefined);
    watchable = true;
    expect(boardBeatParksReveal(venus as never), 'watchable and nothing held → released').to.equal(false);
    expect(currentRevealEvent()?.id).to.equal(80);
    resetWorkspaceOutcome();
    restoreQueue();
  });

  it('DRAINS in causal order: settle → values release → the batch waits out the scale beat', async () => {
    watchable = false;
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    drawnCardsState.events.push(venusEntry());
    const venus = {type: 'globalParameter', parameter: 'venus'} as const;

    watchable = true;
    drainBoardBeatsIfDue();
    expect(boardBeatParkState.draining).to.equal(true);
    // Mid-settle: nothing released yet.
    expect(boardBeatParkState.heldParams).to.not.equal(undefined);

    await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + 60);
    // The glide half released; the batch still waits out the scale beat.
    expect(boardBeatParkState.heldParams).to.equal(undefined);
    expect(boardBeatParkState.batchHeldByDrain).to.equal(true);
    expect(boardBeatParksReveal(venus as never)).to.equal(true);

    await elapse(consoleMotionMs(BOARD_BEAT_SCALE_MS) + 60);
    expect(boardBeatParkState.batchHeldByDrain).to.equal(false);
    expect(boardBeatParkState.draining).to.equal(false);
    expect(boardBeatParksReveal(venus as never)).to.equal(false);
  });

  it('a busy STORY MEMBER stretches the scale window by its OWN signal: the batch un-parks only after it (TR24)', async () => {
    watchable = false;
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    drawnCardsState.events.push(venusEntry());
    const venus = {type: 'globalParameter', parameter: 'venus'} as const;
    let busy = true;
    let settle: () => void = () => {};
    const quiet = new Promise<void>((resolve) => {
      settle = () => {
        busy = false;
        resolve();
      };
    });
    const off = registerBoardBeatStoryMember('spec-member', {busy: () => busy, quiet: () => quiet});
    try {
      watchable = true;
      drainBoardBeatsIfDue();
      await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + consoleMotionMs(BOARD_BEAT_SCALE_MS) + 120);
      // The window has passed, but the scale step's tokens are still in the air.
      expect(boardBeatParkState.heldParams, 'the values went at the settle').to.equal(undefined);
      expect(boardBeatParkState.batchHeldByDrain, 'the cover waits for the last touchdown').to.equal(true);
      expect(boardBeatParkState.scaleStory, 'the blocking story window stretches with it').to.equal(true);
      expect(boardBeatParksReveal(venus as never)).to.equal(true);
      settle();
      await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + 40);
      expect(boardBeatParkState.batchHeldByDrain).to.equal(false);
      expect(boardBeatParkState.draining).to.equal(false);
      expect(boardBeatParkState.scaleStory).to.equal(false);
    } finally {
      off();
    }
  });

  /*
   * THE PARK's WINDOWS ARE THE BOARD's (FREEZE ZERO, CI #144 — bottle game 1182): the blocking story window and the
   * drain stood over a screen the player opened during the members' story, up to the members' net, and the screen
   * handoffs waited on them. Covered → the park's part is over at once; the members keep their own holds and laws.
   * (A REACTIVE probe here, as the shell's is — the park now watches its board.)
   */
  it('the board COVERED during the members\' story ends the park\'s windows at once — the members keep their own (CI #144)', async () => {
    const board = ref(false);
    registerBoardWatchableProbe(() => board.value);
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    const off = registerBoardBeatStoryMember('spec-cover-member', {busy: () => true, quiet: () => new Promise<void>(() => {})});
    try {
      board.value = true;
      drainBoardBeatsIfDue();
      await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + 60);
      expect(boardBeatParkState.scaleStory, 'the members\' story holds the window').to.equal(true);
      expect(boardBeatParkState.draining).to.equal(true);
      board.value = false;
      await nextTick();
      expect(boardBeatParkState.scaleStory, 'the blocking window let go with its board').to.equal(false);
      expect(boardBeatParkState.draining, 'the drain is over').to.equal(false);
    } finally {
      off();
    }
  });

  /*
   * …AND A HOLD SEEDED DURING THE DRAIN KEEPS ITS OWN STORY (CI #149 — game 1168): the drain's end cleared the park's
   * safety unconditionally — the ledger story, its redrive and its `waitsOn` with it — while a scale raised under a
   * cover meanwhile stood parked: a park pending over a board in view, nobody to drain it, overdue at 32 s.
   */
  it('a hold seeded DURING the drain keeps its story when the drain ends — never a park pending with nobody to drain it (CI #149)', async () => {
    const board = ref(false);
    registerBoardWatchableProbe(() => board.value);
    let redrives = 0;
    registerBoardBeatRedrive(() => {
      redrives++;
    });
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    const off = registerBoardBeatStoryMember('spec-seed-member', {busy: () => true, quiet: () => new Promise<void>(() => {})});
    try {
      board.value = true;
      drainBoardBeatsIfDue();
      await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + 60);
      expect(boardBeatParkState.heldParams, 'the first story released its values').to.equal(undefined);
      board.value = false;  // the player covers the board…
      noteBoardScaleAdvance(gameWith({temperature: -30}), gameWith({temperature: -28}));  // …and a scale moves under the cover
      await nextTick();
      expect(boardBeatParkState.draining, 'the drain ended with its board').to.equal(false);
      expect(boardBeatParkPending(), 'the new scale stands parked').to.equal(true);
      expect(presentationLedgerSnapshot().stories.some((s) => s.id === 'board-beat-park'), 'and its story stands on the ledger').to.equal(true);
      expect(redrives, 'the swallowed edge is asked again').to.be.greaterThan(0);
    } finally {
      off();
      registerBoardBeatRedrive(undefined);
    }
  });

  /** PL-146 (TR41): the scale window used to be ADDED on top of the members' story — 1.7 s of dead time before the cover on 4K. */
  it('a busy member\'s OWN signal is the whole window: the batch un-parks the moment it is quiet, before the scale beat would have', async () => {
    watchable = false;
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    drawnCardsState.events.push(venusEntry());
    let busy = true;
    let settle: () => void = () => {};
    const quiet = new Promise<void>((resolve) => {
      settle = () => {
        busy = false;
        resolve();
      };
    });
    const off = registerBoardBeatStoryMember('spec-quick-member', {busy: () => busy, quiet: () => quiet});
    try {
      watchable = true;
      drainBoardBeatsIfDue();
      await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + 40);
      expect(boardBeatParkState.heldParams, 'the values went at the settle').to.equal(undefined);
      expect(boardBeatParkState.batchHeldByDrain, 'the cover waits for the member').to.equal(true);
      settle();
      await elapse(30);
      expect(boardBeatParkState.batchHeldByDrain, 'one BREATH after the touchdown — the counter\'s tick is read before the cover').to.equal(true);
      await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + 40);
      expect(boardBeatParkState.batchHeldByDrain, 'quiet member + a settle beat → the cover arms, no scale window on top').to.equal(false);
      expect(boardBeatParkState.draining).to.equal(false);
      expect(boardBeatParkState.scaleStory).to.equal(false);
    } finally {
      off();
    }
  });

  it('a member that is NOT busy changes nothing — the window is exactly the scale beat', async () => {
    const off = registerBoardBeatStoryMember('spec-idle', {busy: () => false, quiet: () => new Promise<void>(() => {})});
    try {
      watchable = false;
      noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
      drawnCardsState.events.push(venusEntry());
      watchable = true;
      drainBoardBeatsIfDue();
      await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + consoleMotionMs(BOARD_BEAT_SCALE_MS) + 120);
      expect(boardBeatParkState.batchHeldByDrain).to.equal(false);
      expect(boardBeatParkState.draining).to.equal(false);
    } finally {
      off();
    }
  });

  it('re-parks when the board is covered again mid-settle', async () => {
    watchable = false;
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    watchable = true;
    drainBoardBeatsIfDue();
    watchable = false; // a workspace re-opened before the settle elapsed
    await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + 60);
    expect(boardBeatParkState.draining).to.equal(false);
    expect(boardBeatParkState.heldParams).to.deep.equal({venusScaleLevel: 6});
    // The next watchable edge runs the whole drain again.
    watchable = true;
    drainBoardBeatsIfDue();
    await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + consoleMotionMs(BOARD_BEAT_SCALE_MS) + 120);
    expect(boardBeatParkState.heldParams).to.equal(undefined);
    expect(boardBeatParkState.draining).to.equal(false);
  });

  /*
   * #187 / #189 (CI's autopilot, browser game 1040): `draining` stood 35 s with nothing under it — no values held, no
   * member busy, no batch, no story — until the hold's ceiling. The terraformed scene took the values mid-settle
   * (`releaseBoardScaleForScene`): it cancelled the drain's timers, the settle never ran, and nothing else ends a drain.
   */
  it('the SCENE taking the values mid-settle ends the drain it cut — the batch waits for the next drain, never the ceiling', async () => {
    watchable = false;
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    drawnCardsState.events.push(venusEntry());
    const venus = {type: 'globalParameter', parameter: 'venus'} as const;
    watchable = true;
    drainBoardBeatsIfDue();
    expect(boardBeatParkState.draining, 'the drain is in its settle').to.equal(true);
    // The terraformed scene stands up over the board and plays the scales on its own stage.
    holdBoardScaleForScene(gameWith({venusScaleLevel: 8}), gameWith({venusScaleLevel: 8}));
    expect(releaseBoardScaleForScene()).to.be.greaterThan(0);
    expect(boardBeatParkState.draining, 'the drain the scene cut is over').to.equal(false);
    expect(boardBeatParkState.batchHeldByDrain).to.equal(false);
    // The parked batch is the ordinary drain's: the next one lets it go (re-driven by the park's own heartbeat, or
    // asked here — idempotent), within its settle and its window, never the 35 s ceiling.
    await elapse(consoleMotionMs(BOARD_BEAT_SCALE_MS) + 60);
    drainBoardBeatsIfDue();
    await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + consoleMotionMs(BOARD_BEAT_SCALE_MS) + 120);
    expect(boardBeatParkState.scaleStory, 'the scene\'s window ends by itself').to.equal(false);
    expect(boardBeatParksReveal(venus as never), 'a drain let the batch go').to.equal(false);
    expect(boardBeatParkState.draining, 'and ended').to.equal(false);
  });

  it('a drain with NO batch still holds through the glide window only', async () => {
    watchable = false;
    noteBoardScaleAdvance(gameWith({temperature: -30}), gameWith({temperature: -28}));
    watchable = true;
    drainBoardBeatsIfDue();
    await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + 60);
    expect(boardBeatParkState.heldParams).to.equal(undefined);
    expect(boardBeatParkState.draining).to.equal(true); // the glide window
    await elapse(consoleMotionMs(BOARD_BEAT_SCALE_MS) + 60);
    expect(boardBeatParkState.draining).to.equal(false);
  });

  // ── the SCALE STORY (the one-owner merge of the old planet-focus beat) ──

  it('changedGlobalParams names exactly the moved held keys', () => {
    const live = {temperature: -18, oxygenLevel: 2, oceans: 2, venusScaleLevel: 8} as HeldGlobalParams;
    expect(changedGlobalParams({temperature: -20, oceans: 2}, live)).to.deep.equal(['temperature']);
    // No live source → every held key was seeded BY a change and counts.
    expect(changedGlobalParams({temperature: -20, oceans: 1}, undefined)).to.deep.equal(['temperature', 'oceans']);
    expect(changedGlobalParams({}, live)).to.deep.equal([]);
  });

  it('the drain plays the SCALE STORY: blocking window + the accent classes', async () => {
    const offLive = registerBoardBeatLiveParams(() => LIVE);
    watchable = false;
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    noteBoardScaleAdvance(gameWith({temperature: -30, venusScaleLevel: 8}), gameWith({temperature: -28, venusScaleLevel: 8}));

    watchable = true;
    drainBoardBeatsIfDue();
    // The blocking story window opens WITH the drain (a modal must not land
    // in the settle gap either).
    expect(boardBeatParkState.scaleStory).to.equal(true);
    expect(boardBeatStoryPending()).to.equal(true);

    await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + 60);
    // Values released; the accent names exactly the scales that moved
    // held → live (venus 6→8 and temperature −30→−28 both moved).
    const html = document.documentElement.classList;
    expect(html.contains('con-scale-focus-venus')).to.equal(true);
    expect(html.contains('con-scale-focus-temperature')).to.equal(true);
    expect(html.contains('con-scale-focus-oxygen')).to.equal(false);
    expect(boardBeatParkState.scaleStory).to.equal(true);

    await elapse(consoleMotionMs(BOARD_BEAT_SCALE_MS) + 60);
    expect(boardBeatParkState.scaleStory).to.equal(false);
    expect(html.contains('con-scale-focus-venus')).to.equal(false);
    expect(html.contains('con-scale-focus-temperature')).to.equal(false);
    expect(boardBeatStoryPending()).to.equal(false);
    offLive();
  });

  it('release without the show clears the story window and the accents', async () => {
    watchable = false;
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    watchable = true;
    drainBoardBeatsIfDue();
    await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + 60);
    expect(document.documentElement.classList.contains('con-scale-focus-venus')).to.equal(true);
    releaseBoardBeatPark();
    expect(boardBeatParkState.scaleStory).to.equal(false);
    expect(document.documentElement.classList.contains('con-scale-focus-venus')).to.equal(false);
  });

  // ── the presentation-ledger debt (mechanism B) ──

  it('a seed OWES a ledger story; the release settles it', () => {
    watchable = false;
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    expect(presentationLedgerSnapshot().stories.map((s) => s.id)).to.deep.equal(['board-beat-park']);
    releaseBoardBeatPark();
    expect(presentationLedgerSnapshot().stories).to.deep.equal([]);
  });

  it('the ledger heartbeat re-drives a missed watchable edge through the registered hook', () => {
    let redriven = 0;
    registerBoardBeatRedrive(() => redriven++);
    watchable = false;
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    // The edge everyone watches never fires (a same-flush cover/uncover) —
    // but the board IS watchable now, so one ledger pass re-drives.
    watchable = true;
    settlePresentationDue();
    expect(redriven).to.equal(1);
    // Not ready (covered again) → no redrive spam.
    watchable = false;
    settlePresentationDue();
    expect(redriven).to.equal(1);
  });

  /*
   * WHOSE WAIT A DEGRADE WAS — THE DRAIN IS THE WITNESS (the monkey under a reload, 2026-11-18: «the board was seen»
   * with a section and a workspace over it, filed as a defect, and nothing in the line to tell a board the player
   * CROSSED from a board that stood open while the drain never ran). The story's own diagnose says what the drain
   * did with every board it saw, and the tier is read from that.
   */
  const tierOfTheDegrade = (): {why: Record<string, unknown>, tier: string | undefined} => {
    const why = presentationLedgerSnapshot().stories.find((s) => s.id === 'board-beat-park')?.why ?? '{}';
    return {
      why: JSON.parse(why),
      tier: causeOf(`[presentation-ledger] story «board-beat-park» degraded after 30s — the release edge never came — ${why}`, 'warn')?.tier,
    };
  };

  it('a board the player CROSSED — seen, drained, covered again before the settle — is the player\'s wait, and says so', async () => {
    registerBoardCoverReasons(() => (watchable ? [] : ['section', 'workspace']));
    watchable = false;
    noteBoardScaleAdvance(gameWith({oceans: 0}), gameWith({oceans: 1}));
    settlePresentationDue();
    // The player crosses the board twice — each time for less than the drain's settle. The drain is opened once by
    // the ledger's own look (it sees the board and re-drives) and once by the shell's watchable edge (a direct call).
    const crossings = [() => settlePresentationDue(), () => drainBoardBeatsIfDue()];
    for (const open of crossings) {
      watchable = true;
      open();
      expect(boardBeatParkState.draining, 'the drain opened').to.equal(true);
      watchable = false;
      await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + 60);
      expect(boardBeatParkState.draining, 'covered again: re-parked').to.equal(false);
    }
    const {why, tier} = tierOfTheDegrade();
    expect(why).to.deep.include({watchable: false, watchableSeen: true, drains: 2, coveredAgain: 2});
    // (ONE look saw the board — the ledger's; how many looks the window had in all is the heartbeat's own count.)
    expect(why.looks).to.match(/^1\/\d+$/);
    expect(why.coveredAgainBy).to.have.members(['section', 'workspace']);
    expect(boardBeatParkState.heldParams, 'still held: the story was never told').to.deep.equal({oceans: 0});
    expect(tier).to.equal('planned');
  });

  it('a board that stood open while no drain ran is a DEFECT — and a drain the game\'s own scene covered is one too', async () => {
    // The re-drive is refused by something of the shell's (here: a hook that does nothing) — the board was seen, no drain opened.
    registerBoardCoverReasons(() => (watchable ? [] : ['workspace']));
    registerBoardBeatRedrive(() => {});
    watchable = false;
    noteBoardScaleAdvance(gameWith({oceans: 0}), gameWith({oceans: 1}));
    watchable = true;
    settlePresentationDue();
    watchable = false;
    const stood = tierOfTheDegrade();
    expect(stood.why).to.deep.include({watchableSeen: true, looks: '1/1', drains: 0, coveredAgain: 0});
    expect(stood.tier).to.equal('defect');

    // …BUT A DRAIN THAT STOOD BEHIND ITS OWN GATE at every look that saw the board (the shell's guarded drain says by
    // what — the board's scene still settling) is a board the player CROSSED: the gate has its own bound and line.
    releaseBoardBeatPark();
    registerBoardBeatRedrive(() => noteBoardBeatDrainGated(['scene-settling']));
    noteBoardScaleAdvance(gameWith({oceans: 1}), gameWith({oceans: 2}));
    watchable = true;
    settlePresentationDue();
    watchable = false;
    const gated = tierOfTheDegrade();
    expect(gated.why).to.deep.include({watchableSeen: true, looks: '1/1', drains: 0, gated: 1, gatedBy: ['scene-settling']});
    expect(gated.tier).to.equal('planned');

    // …and a drain covered again by the GAME's scene (a sitting on its way up) is not the player's wait.
    releaseBoardBeatPark();
    registerBoardBeatRedrive(undefined as never);
    registerBoardCoverReasons(() => (watchable ? [] : ['workspace', 'sitting-rise']));
    noteBoardScaleAdvance(gameWith({oceans: 2}), gameWith({oceans: 3}));
    watchable = true;
    settlePresentationDue();
    watchable = false;
    await elapse(consoleMotionMs(BOARD_BEAT_SETTLE_MS) + 60);
    const scene = tierOfTheDegrade();
    expect(scene.why).to.deep.include({drains: 1, coveredAgain: 1});
    expect(scene.tier).to.equal('defect');
  });

  /*
   * A DRAIN STANDING AT ITS OWN GATE WHEN THE DUE COMES IS ABOUT TO BE TOLD (the box's whole games in a real browser,
   * 2026-11-24 — game 143: «watchable: true, looks 8/112, drains 0, gated ×10 by scene-settling»): the player came back
   * to the board two seconds before the park's thirty ran out, a landing was still settling on it, and the due snapped
   * the three scales the drain was about to glide. The gate ends by itself — the story gets the telling's bounded
   * grace; a reveal standing for the player is no such gate, and a gate that outlives the grace is degraded and named.
   */
  it('a drain at its own gate over a board in view is not cut at the due — within the grace, and only behind a gate that ends by itself', () => {
    const realNow = Date.now;
    let t = realNow();
    Date.now = () => t;
    // The wall (the ledger's due) and the kernel (the park's steps and its window's times) are ONE clock in the product.
    const both = (ms: number): void => {
      // …a step at a time: the ledger's heartbeat is a timer of the kernel's, and a jump of the kernel past a wall that
      // has already moved would have it judge the due at the wall's end from the kernel's first tick.
      for (let left = ms; left > 0; left -= 100) {
        const step = Math.min(100, left);
        t += step;
        clock.advance(step);
      }
    };
    const warn = console.warn;
    const said: Array<string> = [];
    console.warn = (...args: Array<unknown>) => said.push(args.map(String).join(' '));
    try {
      // (The thirty seconds are spent with the board IN VIEW — under the player's own aim: a cover that leaves the
      // board on screen ages the debt; a screen of the player's over it does not — the rows of the law below.)
      registerBoardCoverReasons(() => (watchable ? [] : ['placement']));
      let gate = ['scene-settling', 'settling:remote-placement'];
      registerBoardBeatRedrive(() => noteBoardBeatDrainGated(gate));
      const parkAndComeBackLate = (from: number) => {
        watchable = false;
        noteBoardScaleAdvance(gameWith({oceans: from}), gameWith({oceans: from + 1}));
        both(BOARD_BEAT_PARK_SAFETY_MS - 1_000);
        watchable = true;
        settlePresentationDue(); // the ledger's look: the board is in view, the guarded drain stands at its gate
        both(1_200); // …and the due comes
        settlePresentationDue();
      };

      parkAndComeBackLate(0);
      expect(boardBeatParkState.heldParams, 'at its gate when the due came: not cut').to.deep.equal({oceans: 0});
      expect(said.filter((line) => line.includes('degraded after'))).to.deep.eq([]);
      // The grace is BOUNDED: a gate that never opens is a wedge — degraded, and the line names the scene behind it.
      both(STORY_TELLING_GRACE_MS);
      settlePresentationDue();
      expect(boardBeatParkState.heldParams, 'past the grace').to.equal(undefined);
      expect(said.filter((line) => line.includes('degraded after')).join('\n')).to.contain('settling:remote-placement');

      // A reveal standing for the player is no gate of the game's: no grace — their own time, its own bound (#74, below).
      said.length = 0;
      gate = ['reveal-pending'];
      parkAndComeBackLate(1);
      expect(boardBeatParkState.heldParams, 'a reveal that never opened: the honest degrade at the due').to.equal(undefined);
      expect(said.filter((line) => line.includes('degraded after'))).to.have.length(1);

      // …and a gate's word that is no longer «now» (the board was covered again) gives none either.
      said.length = 0;
      gate = ['scene-settling'];
      watchable = false;
      noteBoardScaleAdvance(gameWith({oceans: 2}), gameWith({oceans: 3}));
      both(BOARD_BEAT_PARK_SAFETY_MS - 1_000);
      watchable = true;
      settlePresentationDue();
      watchable = false;
      both(1_200);
      settlePresentationDue();
      expect(boardBeatParkState.heldParams, 'covered again before the due').to.equal(undefined);
    } finally {
      Date.now = realNow;
      console.warn = warn;
    }
  });

  /*
   * THE PLAYER READS THE CARDS THEY WERE SHOWN (#74 — the nightly monkey on `parliament-openip-enacted`, 8 runs of 8: «looks
   * 57/60, drains 0, gated 58 by reveal-open», the scale snapped under the open reveal at thirty seconds, a defect). Their
   * time: the story waits its turn and is told the moment they take the cards — and a reading has a bound of its own.
   */
  it('the scales wait for a player who reads the reveal over the board, and glide when the cards are taken — never past the reading\'s own bound', () => {
    const realNow = Date.now;
    let t = realNow();
    Date.now = () => t;
    const both = (ms: number): void => {
      for (let left = ms; left > 0; left -= 100) {
        const step = Math.min(100, left);
        t += step;
        clock.advance(step);
      }
    };
    const warn = console.warn;
    const said: Array<string> = [];
    console.warn = (...args: Array<unknown>) => said.push(args.map(String).join(' '));
    const degrades = () => said.filter((line) => line.includes('degraded after'));
    try {
      registerBoardCoverReasons(() => []);
      let reading = true;
      registerBoardBeatRedrive(() => {
        if (reading) {
          noteBoardBeatDrainGated(['reveal-open', 'card-arrival']);
        } else {
          drainBoardBeatsIfDue();
        }
      });
      watchable = false;
      noteBoardScaleAdvance(gameWith({oceans: 0}), gameWith({oceans: 1}));
      watchable = true;
      settlePresentationDue();
      both(BOARD_BEAT_PARK_SAFETY_MS * 2);
      expect(boardBeatParkState.heldParams, 'a minute of reading: the scale waits').to.deep.equal({oceans: 0});
      expect(degrades()).to.deep.eq([]);
      reading = false; // they take the cards
      both(2_000);
      expect(boardBeatParkState.draining || boardBeatParkState.heldParams === undefined, 'told in front of them').to.equal(true);
      expect(degrades()).to.deep.eq([]);

      // A reading nobody ends (a player who left the couch): the board does not show an old scale for an evening, and the
      // line says whose time it was — never a defect of the game's.
      releaseBoardBeatPark();
      reading = true;
      watchable = false;
      noteBoardScaleAdvance(gameWith({oceans: 1}), gameWith({oceans: 2}));
      watchable = true;
      settlePresentationDue();
      both(BOARD_BEAT_READING_MAX_MS + BOARD_BEAT_PARK_SAFETY_MS + 3_000);
      expect(boardBeatParkState.heldParams, 'past the reading\'s bound').to.equal(undefined);
      expect(degrades()).to.have.length(1);
      expect(causeOf(degrades()[0], 'warn')?.tier).to.equal('planned');
    } finally {
      Date.now = realNow;
      console.warn = warn;
    }
  });

  /*
   * …AND BOTH TIMES OF THE WINDOW ARE THE KERNEL's (#283): the gate's freshness and the sole cover's age judge the drain
   * and the board it waits for, and the drain's steps run on the kernel's clock. Here the kernel moves on while the wall
   * lags behind it (the two are one clock in the product; a spec parts them to see which one a decision reads).
   */
  it('the gate\'s freshness and the sole cover\'s age are read on the kernel\'s clock — the one the drain\'s steps run on (#283)', () => {
    const realNow = Date.now;
    let t = realNow();
    Date.now = () => t;
    const warn = console.warn;
    const said: Array<string> = [];
    console.warn = (...args: Array<unknown>) => said.push(args.map(String).join(' '));
    const degrades = (): Array<string> => said.filter((line) => line.includes('degraded after'));
    try {
      let covers: Array<string> = ['placement'];
      registerBoardCoverReasons(() => (watchable ? [] : covers));
      registerBoardBeatRedrive(() => noteBoardBeatDrainGated(['scene-settling']));
      watchable = false;
      noteBoardScaleAdvance(gameWith({oceans: 0}), gameWith({oceans: 1}));
      t += BOARD_BEAT_PARK_SAFETY_MS - 1_000;
      clock.advance(BOARD_BEAT_PARK_SAFETY_MS - 1_000);
      watchable = true;
      settlePresentationDue(); // the guarded drain stands at its gate — its word is said at the kernel's now
      clock.advance(1_600); // the kernel is past the word's freshness (1.5 s)…
      t += 1_200; // …and the wall reaches the due inside it
      settlePresentationDue();
      expect(boardBeatParkState.heldParams, 'a gate\'s word 1.6 s old on the kernel is no longer «now»: no grace').to.equal(undefined);
      expect(degrades(), 'the honest degrade at the due').to.have.length(1);

      // The sole cover: a sitting on its way up, 16 s old on the kernel (its own bound is 15) — the due 0.6 s into it.
      said.length = 0;
      covers = ['placement'];
      registerBoardBeatRedrive(() => {});
      watchable = false;
      noteBoardScaleAdvance(gameWith({oceans: 1}), gameWith({oceans: 2}));
      t += BOARD_BEAT_PARK_SAFETY_MS - 500;
      clock.advance(BOARD_BEAT_PARK_SAFETY_MS - 500);
      settlePresentationDue();
      covers = ['sitting-rise'];
      settlePresentationDue(); // the rise is the ONE cover — timed from this look
      clock.advance(16_000);
      t += 600;
      settlePresentationDue();
      expect(degrades(), 'a rise past its own bound on the kernel is not a board about to be given back').to.have.length(1);
      expect(degrades()[0], 'and the park does not call it self-bounded').to.not.contain('selfBounded');
    } finally {
      Date.now = realNow;
      console.warn = warn;
    }
  });

  /*
   * THE STORY IS OWED ON THE BOARD — ITS DEBT DOES NOT AGE WHILE THE BOARD IS OUT OF THE PLAYER's VIEW (the second
   * hundred of whole games, 2026-11-25 — games 805 · 856 at defect tier and thirteen «planned» records beside them:
   * every one a story LOST — the scales snapped under a hand the player was reading, or a second after they came
   * back). A screen of the player's over the board is the player's time; the held values lie to nobody there (the
   * board is not on screen, every instrument outside it reads the truth) and the scales glide when the board is back.
   */
  describe('the debt ages only while the board is in the player\'s view', () => {
    const withClock = (run: (clock: {advance: (ms: number) => void, said: Array<string>}) => void): void => {
      const realNow = Date.now;
      let t = realNow();
      Date.now = () => t;
      // The wall (the ledger's due) and the kernel (the park's steps and its window's times) are ONE clock in the product.
      const both = (ms: number): void => {
        // …a step at a time: the ledger's heartbeat is a timer of the kernel's, and a jump of the kernel past a wall that
        // has already moved would have it judge the due at the wall's end from the kernel's first tick.
        for (let left = ms; left > 0; left -= 100) {
          const step = Math.min(100, left);
          t += step;
          clock.advance(step);
        }
      };
      const warn = console.warn;
      const said: Array<string> = [];
      console.warn = (...args: Array<unknown>) => said.push(args.map(String).join(' '));
      try {
        run({advance: (ms) => {
          // (The heartbeat's looks, a second apart — the ledger samples whose time it is at every one.)
          for (let left = ms; left > 0; left -= 1_000) {
            both(Math.min(1_000, left));
            settlePresentationDue();
          }
        }, said});
      } finally {
        Date.now = realNow;
        console.warn = warn;
      }
    };
    const degrades = (said: ReadonlyArray<string>): Array<string> => said.filter((line) => line.includes('degraded after'));

    it('five minutes behind a workspace, a sheet or another section: nothing degrades, the values stay held — and the board, back, is told', () => {
      for (const cover of ['workspace', 'sheet', 'section']) {
        withClock(({advance, said}) => {
          releaseBoardBeatPark();
          registerBoardCoverReasons(() => (watchable ? [] : [cover]));
          let drained = 0;
          registerBoardBeatRedrive(() => {
            drained++;
          });
          watchable = false;
          noteBoardScaleAdvance(gameWith({oceans: 0}), gameWith({oceans: 1}));
          advance(5 * 60_000);
          expect(degrades(said), `${cover}: no due behind the player's own screen`).to.deep.eq([]);
          expect(boardBeatParkState.heldParams, `${cover}: the story is still owed`).to.deep.equal({oceans: 0});
          expect(presentationLedgerSnapshot().stories.find((s) => s.id === 'board-beat-park')?.waitsOn, `${cover}: the ledger says on whom it waits`)
            .to.contain(cover);
          expect(drained, `${cover}: nothing is driven on a board out of view`).to.equal(0);
          watchable = true;
          advance(1_000);
          expect(drained, `${cover}: the board is back — the drain is driven`).to.be.greaterThan(0);
          expect(degrades(said)).to.deep.eq([]);
        });
      }
    });

    it('…and nobody waits for a story that cannot be told: the transitions\' gate reads it only once the board is in view', () => {
      registerBoardCoverReasons(() => (watchable ? [] : ['workspace']));
      watchable = false;
      noteBoardScaleAdvance(gameWith({oceans: 0}), gameWith({oceans: 1}));
      expect(boardBeatParkPending(), 'the story is owed').to.equal(true);
      expect(boardBeatStoryPending(), 'out of view: no transition waits for it').to.equal(false);
      watchable = true;
      expect(boardBeatStoryPending(), 'in view: it is told before the board is taken').to.equal(true);
    });

    it('the time in view adds up across the screens between: ten seconds, a minute in the hand, twenty more — the due', () => {
      withClock(({advance, said}) => {
        let covers: Array<string> = ['placement'];
        registerBoardCoverReasons(() => (watchable ? [] : covers));
        registerBoardBeatRedrive(() => {});
        watchable = false;
        noteBoardScaleAdvance(gameWith({oceans: 0}), gameWith({oceans: 1}));
        advance(10_000);
        covers = ['workspace'];
        advance(60_000);
        covers = ['placement'];
        advance(19_000);
        expect(degrades(said), 'twenty-nine seconds in view').to.deep.eq([]);
        advance(2_000);
        expect(degrades(said), 'the thirty-first second in view').to.have.length(1);
        expect(degrades(said)[0], 'the line says how long the story waited on somebody else').to.match(/beside 60s it waited on somebody else/);
        expect(boardBeatParkState.heldParams).to.equal(undefined);
      });
    });

    it('a cover that leaves the board ON SCREEN ages it as before — the player\'s aim, the camera, a sitting on its way up', () => {
      for (const cover of ['placement', 'planet-focus']) {
        withClock(({advance, said}) => {
          releaseBoardBeatPark();
          registerBoardCoverReasons(() => (watchable ? [] : [cover]));
          registerBoardBeatRedrive(() => {});
          watchable = false;
          noteBoardScaleAdvance(gameWith({oceans: 0}), gameWith({oceans: 1}));
          advance(BOARD_BEAT_PARK_SAFETY_MS + 1_000);
          expect(degrades(said), `${cover}: a lie on a board in view is bounded`).to.have.length(1);
        });
      }
    });

    it('a parked BATCH keeps the wall\'s clock: a card the player has drawn is never held for a board they are not looking at', () => {
      withClock(({advance, said}) => {
        registerBoardCoverReasons(() => (watchable ? [] : ['workspace']));
        watchable = false;
        noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
        drawnCardsState.events.push(venusEntry(91));
        advance(BOARD_BEAT_PARK_SAFETY_MS + 1_000);
        expect(degrades(said), 'the safety releases the batch').to.have.length(1);
        // …and the word is true of the CARD (#149): the line used to say so while the covered board went on hiding it.
        expect(boardBeatParksReveal(drawnCardsState.events[0].source, 91), 'the card is shown where the player stands').to.equal(false);
        expect(boardBeatParkPending(), 'and the park owes nothing').to.equal(false);
        // A batch that arrives after it is parked as ever: the bound was that card's.
        drawnCardsState.events.push(venusEntry(92));
        expect(boardBeatParksReveal(drawnCardsState.events[1].source, 92)).to.equal(true);
      });
    });

    /*
     * …WHATEVER PARKED IT (#149 — the player's game 278005): the scale moved in front of the player, no value was held, and
     * the bonus card was still on its way when they opened «Card actions». The covered board hid the card, and no debt was
     * booked for it: the safety that promises thirty seconds never ran, the card stayed hidden for as long as the player
     * looked at their cards, and the wait graph named a park nobody's book held.
     */
    it('a batch the player covers before it is shown is owed like any other: booked while it is parked, let go at the due', () => {
      const covered = ref(false);
      registerBoardWatchableProbe(() => !covered.value);
      registerBoardCoverReasons(() => (covered.value ? ['workspace'] : []));
      const booked = (): boolean => presentationLedgerSnapshot().stories.some((s) => s.id === 'board-beat-park');
      withClock(({advance, said}) => {
        drawnCardsState.events.push(venusEntry(93));
        expect(booked(), 'the board is in view: the card is shown, nothing is owed').to.equal(false);
        covered.value = true;
        expect(boardBeatParksReveal(drawnCardsState.events[0].source, 93)).to.equal(true);
        expect(booked(), 'parked: the debt is booked at once').to.equal(true);
        advance(10_000);
        covered.value = false;
        expect(booked(), 'the board is back: the card is shown, the debt is over').to.equal(false);
        advance(60_000);
        expect(degrades(said), 'the player reads it as long as they like').to.deep.eq([]);
        covered.value = true;
        advance(BOARD_BEAT_PARK_SAFETY_MS + 1_000);
        expect(degrades(said), 'thirty seconds behind the player\'s screen').to.have.length(1);
        expect(boardBeatParksReveal(drawnCardsState.events[0].source, 93)).to.equal(false);
        expect(booked()).to.equal(false);
      });
    });

    /*
     * …AND THE WAIT GRAPH READS THAT ONE BOOK (FREEZE ZERO — the box's game 3062: «[wait-graph] overdue park:board-beat
     * — past its 30 s bound — standing 34 s» while this ledger had counted nine). The schedule of that game: the
     * greenery's oxygen parked under the player's aim (the board on screen), the wheel's hand over it for 26 s, then a
     * card played «на поле» — the aim again. The graph must never name the park overdue while the ledger's own count of
     * it is short of its due; at the due it is the LEDGER that speaks (the park degrades, the node is gone).
     */
    it('the wait graph judges the park on the ledger\'s clock: 26 s in the hand are not its bound\'s — game 3062\'s road', () => {
      withClock(({advance, said}) => {
        // (Only THIS source comes and goes: the sources the modules register at their import stand for the whole
        //  bundle — a reset of the registry here took them from every spec after this one.)
        const unregister = registerWaitSource('park', parkWaitNodes);
        const graphTicks = (ms: number) => {
          for (let left = ms; left > 0; left -= 1_000) {
            advance(1_000);
            tickWaitGraph({now: Date.now(), accepting: true, requestInFlight: false, serverOwes: false});
            const owed = presentationLedgerSnapshot().stories.find((s) => s.id === 'board-beat-park');
            const overdue = said.filter((line) => line.includes('[wait-graph] overdue park:board-beat'));
            expect(overdue, `the graph named the park overdue at the ledger's ${Math.round((owed?.ageMs ?? 0) / 1000)} s of ${Math.round((owed?.dueMs ?? 0) / 1000)}`)
              .to.deep.eq([]);
          }
        };
        try {
          let covers: Array<string> = ['placement'];
          registerBoardCoverReasons(() => (watchable ? [] : covers));
          registerBoardBeatRedrive(() => {});
          watchable = false;
          noteBoardScaleAdvance(gameWith({oxygenLevel: 2}), gameWith({oxygenLevel: 3}));
          graphTicks(2_000);
          covers = ['workspace'];
          graphTicks(26_000);
          covers = ['placement', 'planet-focus'];
          graphTicks(8_000);
          expect(boardBeatParkPending(), 'the story is still owed — 10 s of its 30 on the board').to.equal(true);
          expect(degrades(said)).to.deep.eq([]);
          // …and the control: on the board long enough, the LEDGER's due ends it — said once, by its owner.
          graphTicks(22_000);
          expect(degrades(said), 'the thirtieth second on the board').to.have.length(1);
          expect(boardBeatParkPending()).to.equal(false);
        } finally {
          unregister();
        }
      });
    });

    /* …NOR A SCREEN OF THEIRS THAT IS NO FRAME: the played cards opened over the board, the opening set aside (#562 — the gate's `venus-l1-shade-start`). */
    it('the board under a look of the player\'s own, with no workspace on the stack: the wait is theirs, and has no bound', () => {
      withClock(({advance, said}) => {
        const unregister = registerWaitSource('park', parkWaitNodes);
        let look: string | undefined;
        registerPlayersScreenProbe(() => look);
        try {
          drawnCardsState.events.push(venusEntry(95));
          watchable = false;
          expect(parkWaitNodes()[0].targets, 'nothing of theirs stands: the board is only settling').to.deep.eq([{kind: 'motion', what: 'the board becomes watchable'}]);
          look = 'a look';
          expect(parkWaitNodes()[0]).to.deep.include({detail: 'the board waits for the player to come back'});
          expect(parkWaitNodes()[0].targets).to.deep.eq([{kind: 'player', what: 'leave «a look» for the board'}]);
          for (let s = 0; s < 46; s++) {
            advance(1_000);
            tickWaitGraph({now: Date.now(), accepting: true, requestInFlight: false, serverOwes: false});
          }
          expect(said.filter((line) => line.includes('overdue park:board-beat'))).to.deep.eq([]);
        } finally {
          registerPlayersScreenProbe(undefined);
          unregister();
        }
      });
    });

    /* …AND ONLY WHAT THE PARK HOLDS (#149 again — the bottle's game 298016): the card stands before the player, who reads it. */
    it('a card the player READS on an open board is no wait for the park: no node, whatever the reading takes', () => {
      withClock(({advance, said}) => {
        const unregister = registerWaitSource('park', parkWaitNodes);
        try {
          watchable = true;
          drawnCardsState.events.push(venusEntry(94));
          expect(parkWaitNodes(), 'the card is shown: the park holds nothing').to.deep.eq([]);
          for (let s = 0; s < 46; s++) {
            advance(1_000);
            tickWaitGraph({now: Date.now(), accepting: true, requestInFlight: false, serverOwes: false});
          }
          expect(said.filter((line) => line.includes('overdue park:board-beat'))).to.deep.eq([]);
          watchable = false;
          expect(parkWaitNodes().map((node) => node.id), 'covered: it is parked, and waited for').to.deep.eq(['park:board-beat']);
        } finally {
          unregister();
        }
      });
    });

    it('under a screen of the PLAYER\'s own with its story let go, the park waits for them, as long as they like; under a frame of the game\'s it is bounded', () => {
      withClock(() => {
        watchable = false;
        drawnCardsState.events.push(venusEntry(95));
        const own = {screen: undefined as string | undefined};
        registerPlayersScreenProbe(() => own.screen);
        resetPresentationLedger();
        enterWorkspace('hand');
        try {
          expect(parkWaitNodes()[0]?.boundMs, 'nobody\'s own screen: the park\'s bound').to.be.a('number');
          own.screen = 'hand';
          expect(parkWaitNodes()[0]).to.deep.include({id: 'park:board-beat', detail: 'the board waits for the player to come back'});
          expect(parkWaitNodes()[0]?.boundMs).to.eq(undefined);
        } finally {
          registerPlayersScreenProbe(undefined);
          resetWorkspaceStack();
        }
      });
    });

    it('…and so does a QUESTION OF THE GAME that waits for the story: its surface is never held for a board that may not come back', () => {
      withClock(({advance, said}) => {
        registerBoardCoverReasons(() => (watchable ? [] : ['workspace']));
        registerBoardStoryWaiter(() => 'the Venus bonus');
        watchable = false;
        noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
        advance(BOARD_BEAT_PARK_SAFETY_MS + 1_000);
        expect(degrades(said), 'the story\'s safety is that question\'s bound').to.have.length(1);
      });
    });
  });

  /*
   * A BOARD ABOUT TO BE GIVEN BACK (the autopilot's browser half on CI, 2026-11-24 — game 58: a bot's ocean parked
   * under its turn, then the sitting began and covered the board for its rise; the story's thirty seconds ran out
   * inside the rise — «coveredBy: [sitting-rise]» — and the scale snapped seconds before the board came back).
   */
  it('a story whose ONE cover is a sitting on its way up waits for the board it is about to get — told there; a due inside the rise is the park saying so', () => {
    const realNow = Date.now;
    let t = realNow();
    Date.now = () => t;
    // The wall (the ledger's due) and the kernel (the park's steps and its window's times) are ONE clock in the product.
    const both = (ms: number): void => {
      // …a step at a time: the ledger's heartbeat is a timer of the kernel's, and a jump of the kernel past a wall that
      // has already moved would have it judge the due at the wall's end from the kernel's first tick.
      for (let left = ms; left > 0; left -= 100) {
        const step = Math.min(100, left);
        t += step;
        clock.advance(step);
      }
    };
    const warn = console.warn;
    const said: Array<string> = [];
    console.warn = (...args: Array<unknown>) => said.push(args.map(String).join(' '));
    try {
      // (`placement` — the player's own aim: the board is on screen under it, so the debt ages there.)
      let covers: Array<string> = ['placement'];
      registerBoardCoverReasons(() => (watchable ? [] : covers));
      let drained = 0;
      registerBoardBeatRedrive(() => {
        drained++;
      });
      watchable = false;
      noteBoardScaleAdvance(gameWith({oceans: 0}), gameWith({oceans: 1}));
      // Twenty-four seconds under the player's aim, then the sitting begins: the rise is the ONE cover.
      both(BOARD_BEAT_PARK_SAFETY_MS - 6_000);
      settlePresentationDue();
      covers = ['sitting-rise'];
      settlePresentationDue();
      both(6_200); // the due comes six seconds into the rise
      settlePresentationDue();
      expect(boardBeatParkState.heldParams, 'the board is about to be given back: not cut').to.deep.equal({oceans: 0});
      expect(said.filter((line) => line.includes('degraded after'))).to.deep.eq([]);
      // The rise gives the board back (its net, or the sitting standing aside): the story is told on it.
      both(3_000);
      watchable = true;
      settlePresentationDue();
      expect(drained, 'the drain is driven on the board that came back').to.be.greaterThan(0);
      expect(said.filter((line) => line.includes('degraded after'))).to.deep.eq([]);

      // …and a rise that began as the due came outlives the ledger's grace: the degrade says the cover was inside its
      // own bound, and the line is the PLANNED ending (the cover has its own bound and its own line).
      releaseBoardBeatPark();
      said.length = 0;
      watchable = false;
      covers = ['placement'];
      noteBoardScaleAdvance(gameWith({oceans: 1}), gameWith({oceans: 2}));
      both(BOARD_BEAT_PARK_SAFETY_MS - 500);
      settlePresentationDue();
      covers = ['sitting-rise'];
      settlePresentationDue();
      both(600);
      settlePresentationDue();
      expect(said.filter((line) => line.includes('degraded after')), 'inside the grace').to.deep.eq([]);
      both(STORY_TELLING_GRACE_MS);
      settlePresentationDue();
      const line = said.find((entry) => entry.includes('degraded after')) ?? '';
      expect(line, 'the park names the cover and how long it stood').to.match(/"selfBounded":"sitting-rise 1\ds"/);
      // (Its tier is the shape's row — `diagnosticsCause.spec`: `selfBounded` on a board never seen reads PLANNED.)

      // A cover of the game's that has NO bound of its own gets no grace.
      said.length = 0;
      covers = ['placement'];
      noteBoardScaleAdvance(gameWith({oceans: 2}), gameWith({oceans: 3}));
      both(BOARD_BEAT_PARK_SAFETY_MS - 500);
      settlePresentationDue();
      covers = ['planet-focus'];
      settlePresentationDue();
      both(600);
      settlePresentationDue();
      expect(said.filter((line) => line.includes('degraded after')), 'the camera alone: the honest degrade at the due').to.have.length(1);
      expect(said.find((entry) => entry.includes('degraded after')) ?? '', 'and the park does not call it self-bounded').to.not.contain('selfBounded');
    } finally {
      Date.now = realNow;
      console.warn = warn;
    }
  });

  /*
   * WHO KEEPS THE SCALES FROM SPEAKING, for a wait's ceiling (`wait-graph/unshaped` — `quiet:city-payout:scales` under
   * a green `console-arabia-terra`, the whole suite on CI, 2026-11-22): the cities' answer waited fifteen seconds for
   * the scales' story while the player answered «on which card» in a workspace of their own — and the line had no
   * shape at all (its owner carries a colon).
   */
  /*
   * THREE WAITS IN A RING (`console-arabia-terra`, «printed DATA, two holders» — fifteen seconds of a frozen plate after
   * the player's answer, every run): the payout waits for the scales' story, the scales' drain waits for the rating,
   * the rating waits for a marker the decision's plate covers, and the plate leaves only with the payout.
   */
  describe('the scales\' story standing under a cover of its own end', () => {
    it('is said only while the drain runs AND a busy member names its end covered', () => {
      let busy = false;
      let covered = false;
      const off = registerBoardBeatStoryMember('spec-covered-member', {busy: () => busy, quiet: () => Promise.resolve(), endCovered: () => covered});
      try {
        expect(boardStoryWaitsUnderACover(), 'no drain').is.false;
        boardBeatParkState.draining = true;
        expect(boardStoryWaitsUnderACover(), 'a drain with no member waiting').is.false;
        busy = true;
        expect(boardStoryWaitsUnderACover(), 'a member busy on its own motion — the field is speaking').is.false;
        covered = true;
        expect(boardStoryWaitsUnderACover(), 'the member waits under a cover of its end').is.true;
        busy = false;
        expect(boardStoryWaitsUnderACover(), 'a member that is not waiting names nothing').is.false;
        busy = true;
        boardBeatParkState.draining = false;
        expect(boardStoryWaitsUnderACover(), 'the story is not being told').is.false;
      } finally {
        boardBeatParkState.draining = false;
        off();
      }
    });

    it('a member that says nothing about its end is never a cover\'s reason (the other members)', () => {
      const off = registerBoardBeatStoryMember('spec-plain-member', {busy: () => true, quiet: () => Promise.resolve()});
      try {
        boardBeatParkState.draining = true;
        expect(boardStoryWaitsUnderACover()).is.false;
      } finally {
        boardBeatParkState.draining = false;
        off();
      }
    });
  });

  describe('the board\'s story held by the player\'s own cover — a wait\'s ceiling says whose time it was', () => {
    it('a board covered only by what the PLAYER looks at is the player\'s; the game\'s own cover, or a board in view, is not', () => {
      registerBoardCoverReasons(() => []);
      expect(boardStoryHeldByPlayer(), 'the board is in view').is.undefined;
      registerBoardCoverReasons(() => ['workspace']);
      expect(boardStoryHeldByPlayer()).to.match(/^the player keeps the board covered by workspace — /);
      registerBoardCoverReasons(() => ['workspace', 'placement']);
      expect(boardStoryHeldByPlayer()).to.contain('workspace + placement');
      registerBoardCoverReasons(() => ['workspace', 'planet-focus']);
      expect(boardStoryHeldByPlayer(), 'the camera is the game\'s — a bound reached under it is a story that never ended').is.undefined;
      // …except while it serves a placement the player keeps live: the focus IS that placement's view.
      registerBoardCoverReasons(() => ['workspace', 'placement', 'planet-focus']);
      expect(boardStoryHeldByPlayer(), 'the camera of the player\'s own placement').to.contain('workspace + placement + planet-focus');
      // …and in for a placement the player has not come to, beside the screen that keeps them from it.
      registerBoardCoverReasons(() => ['section', 'workspace', 'placement-camera']);
      expect(boardStoryHeldByPlayer(), 'the camera of a placement that waits for the player').to.contain('placement-camera');
      registerBoardCoverReasons(() => ['placement-camera']);
      expect(boardStoryHeldByPlayer(), 'no screen of their own: the game holds that placement').is.undefined;
      registerBoardCoverReasons(() => ['sitting-rise']);
      expect(boardStoryHeldByPlayer()).is.undefined;
      registerBoardCoverReasons(undefined);
      expect(boardStoryHeldByPlayer(), 'no shell — nobody to ask').is.undefined;
    });

    it('the ceiling line of a quiet-wait whose owner carries a colon has its SHAPE — a defect bare, planned with the player\'s phrase', () => {
      const line = (planned: string) => '[wait-graph] ceiling quiet:city-payout:scales (city-payout:scales) — «the console quiet» did not come in 15000 ms — the wait ended on its ceiling' + planned;
      expect(causeOf(line(''), 'warn')).to.deep.include({cls: 'wait-graph/ceiling/quiet:city-payout:scales', tier: 'defect'});
      registerBoardCoverReasons(() => ['workspace']);
      const phrase = boardStoryHeldByPlayer();
      expect(phrase, 'no bracket of its own inside the reason').to.not.match(/[()]/);
      expect(causeOf(line(` (planned: ${phrase})`), 'warn')).to.deep.include({cls: 'wait-graph/ceiling/quiet:city-payout:scales', tier: 'planned'});
      // THE PARK's OWN DEGRADE reads the same rule (`console-start-held-placement` on CI: an oxygen step parked thirty
      // seconds behind the player's own placement and its camera — a defect by the old reading of «the camera»).
      const degrade = (coveredBy: string) => '[presentation-ledger] story «board-beat-park» degraded after 30s — the release edge never came — ' +
        `{"watchable":false,"watchableSeen":false,"looks":"0/118","drains":0,"coveredAgain":0,"coveredAgainBy":[],"gated":0,"gatedBy":[],"coveredBy":[${coveredBy}],"pending":true}`;
      expect(causeOf(degrade('"workspace","placement","planet-focus"'), 'warn')?.tier, 'the player in their placement the whole time').to.equal('planned');
      expect(causeOf(degrade('"workspace","planet-focus"'), 'warn')?.tier, 'the camera with no placement under it').to.equal('defect');
      expect(causeOf(degrade('"section","workspace","placement-camera"'), 'warn')?.tier, 'the camera in for a placement the player has not come to').to.equal('planned');
      expect(causeOf(degrade('"placement-camera"'), 'warn')?.tier, 'the same camera with no screen of their own over it').to.equal('defect');
      expect(causeOf(degrade('"planet-focus"'), 'warn')?.tier).to.equal('defect');
      expect(causeOf(degrade('"sitting-rise","placement"'), 'warn')?.tier, 'a sitting on its way up is the game\'s').to.equal('defect');
      // …and an owner WITH a detail still reads as before.
      expect(causeOf('[wait-graph] ceiling played-hero:target (playedHero: Red Lawyers) — «a measurable landing slot for the card» did not come in 1600 ms — the wait ended on its ceiling', 'warn'))
        .to.deep.include({cls: 'wait-graph/ceiling/played-hero:target', tier: 'defect'});
    });
  });

  /*
   * «THE PLAYER HAS GONE TO DO SOMETHING ELSE» (`scaleStepStageAway` — the zero bar, game 1209 of the fourth hundred).
   * A step the viewer made pays on the RAIL, held there to be told on the board. Behind a flow past its commit the
   * hold is honest (the workspace leaves by itself — PL-002). Behind a screen the player walked into, it is a number
   * held on an instrument in view for a stage that is not coming: thirty-two seconds of it, the park's blocking window
   * with it, the notifications starved behind both.
   */
  describe('the members of the story of a step let go when the player has gone to do something else', () => {
    afterEach(() => {
      resetWorkspaceStack();
      reportSurfaceBeat('card-actions', undefined);
    });

    it('a board in view, or covered by a scene that leaves it on screen: the stage is coming — nobody lets go', () => {
      const made = stepWitness();
      registerBoardCoverReasons(() => []);
      expect(scaleStepStageAway(made)).to.eq(undefined);
      registerBoardCoverReasons(() => ['placement']);
      enterWorkspace('hand');
      expect(scaleStepStageAway(made), 'a cover that leaves the board on screen').to.eq(undefined);
    });

    it('made on the board, then a screen the player OPENED and browses (or sets up a reversible step in): gone — the rail ticks at once', () => {
      const made = stepWitness();
      registerBoardCoverReasons(() => ['workspace']);
      enterWorkspace('card-actions');
      expect(scaleStepStageAway(made), 'browse').to.contain('card-actions');
      setWorkspaceFramePhase('card-actions', 'configure');
      expect(scaleStepStageAway(made), 'configure').to.contain('card-actions');
    });

    it('the screen the player opened stands in a TRANSIENT BEAT: the member waits it out — a committed flow of that NEW screen owes this step nothing', () => {
      const made = stepWitness();
      registerBoardCoverReasons(() => ['workspace']);
      enterWorkspace('hand');
      for (const phase of ['executing', 'completing'] as const) {
        setWorkspaceFramePhase('hand', phase);
        expect(scaleStepStageAway(made), phase).to.eq(undefined);
      }
      setWorkspaceFramePhase('hand', 'committed');
      expect(scaleStepStageAway(made), 'committed in a screen entered after the step').to.contain('hand');
    });

    it('a screen with NO FRAME covers the board («Информация», «Разыграно» — the player\'s own looks): gone', () => {
      const made = stepWitness();
      registerBoardCoverReasons(() => ['workspace']);
      expect(scaleStepStageAway(made)).to.contain('a screen of their own');
    });

    it('…a screen with no frame, but the maker still STANDS somewhere (parked): the member waits', () => {
      registerBoardCoverReasons(() => ['workspace']);
      enterWorkspace('hand');
      const made = stepWitness();
      collapseWorkspaceStack();
      expect(workspaceStackState.frames, 'nothing live').deep.eq([]);
      expect(scaleStepStageAway(made), 'the maker stands parked').to.eq(undefined);
    });

    it('the MAKER stands in a VERDICT the player reads (it never leaves by itself): gone', () => {
      registerBoardCoverReasons(() => ['section', 'workspace']);
      enterWorkspace('parliament');
      setWorkspaceFramePhase('parliament', 'committed');
      const made = stepWitness();
      expect(scaleStepStageAway(made), 'the maker past its commit leaves by itself').to.eq(undefined);
      setWorkspaceFramePhase('parliament', 'verdict');
      expect(scaleStepStageAway(made), 'its verdict').to.contain('verdict');
    });

    it('…and the phase is read where the surface DERIVES it (card-actions: its record says «browse» all flow long)', () => {
      const made = stepWitness();
      registerBoardCoverReasons(() => ['workspace']);
      enterWorkspace('card-actions');
      reportSurfaceBeat('card-actions', 'executing');
      expect(scaleStepStageAway(made), 'the surface reports its beat').to.eq(undefined);
      reportSurfaceBeat('card-actions', 'browse');
      expect(scaleStepStageAway(made), 'its own browse').to.contain('card-actions');
    });

    it('the screen that MADE the step still stands — whatever its record says (the colonies step back to «configure» before their conclusion): the member waits', () => {
      registerBoardCoverReasons(() => ['workspace']);
      enterWorkspace('colonies');
      setWorkspaceFramePhase('colonies', 'committed');
      const made = stepWitness();
      setWorkspaceFramePhase('colonies', 'configure');
      expect(scaleStepStageAway(made), 'the maker on top, reversible again').to.eq(undefined);
      // …and a follow-up step of the same flow pushed over it: the maker still stands under it.
      pushWorkspaceFrame({kind: 'hand', subject: '', stage: '', phase: 'configure', serves: [], anchor: {type: 'always'}});
      expect(scaleStepStageAway(made), 'a step of the flow that made it').to.eq(undefined);
    });

    it('the maker LEFT and the player opened another screen: gone', () => {
      registerBoardCoverReasons(() => ['workspace']);
      enterWorkspace('standard-projects');
      setWorkspaceFramePhase('standard-projects', 'committed');
      const made = stepWitness();
      resetWorkspaceStack();
      enterWorkspace('card-actions');
      expect(scaleStepStageAway(made)).to.contain('card-actions');
    });

    it('a question of the game that waits for the story keeps the clock of the wall — and the members with it', () => {
      const made = stepWitness();
      registerBoardCoverReasons(() => ['workspace']);
      registerBoardStoryWaiter(() => 'a placement');
      enterWorkspace('hand');
      expect(scaleStepStageAway(made), 'somebody of the game waits for this story: it is not let go untold').to.eq(undefined);
      registerBoardStoryWaiter(() => undefined);
    });
  });
});

