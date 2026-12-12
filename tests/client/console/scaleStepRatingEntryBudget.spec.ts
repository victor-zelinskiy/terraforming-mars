/*
 * «ШАГ ШКАЛЫ ПЛАТИТ РЕЙТИНГ» — THE STAGE WAIT HAS ONE BUDGET PER ENTRY (FREEZE ZERO, stage 3 — every wait bounded and
 * OWNED).
 *
 * The rating's tokens wait for their stage (the board in view, the park done with the scale, the marker arrived and
 * not under a surface), and once it stands they leave on the marker's settle BREATH — the stage is asked again after
 * it, so a surface that came over the marker inside the breath is waited out. That wait-again began a FRESH wait: a
 * fresh ledger debt, a fresh node, a fresh 32 s due. There was no budget per entry: a cover that came inside the breath,
 * and went, and came again, kept the beat waiting for ever — the rating held on the panel, the park's member busy.
 *
 * Now an entry has ONE due, set the first time it waits; every wait of it is a wait of the beat's own RUN
 * (`ratingRun.scope.wait(until(…), {bound})`), and a wait taken up again owes, bounds and names only what is LEFT of it:
 *  · a cover that comes and goes inside the breath, again and again, never renews the due — the beat lets go at its one
 *    deadline, said once;
 *  · the wait is a bounded row of the kernel's wait table under the beat's run — taken up again, its bound is what is
 *    left of the entry's; the abort takes it out;
 *  · a due the ledger never says ends on the wait's own bound;
 *  · the abort lets go of the run it ended (`running`): a beat seeded while that run still stands in its breath runs;
 *  · the beat's QUIET is its run's end — a kernel wait, never a promise made by hand.
 *
 * The clocks: the motion clock moves the kernel and GSAP together (the breath is a GSAP beat); the ledger ages on
 * `Date.now`, bound to the same time.
 */
import {expect} from 'chai';
import {ref} from 'vue';
import {Phase} from '@/common/Phase';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {
  resetScaleStepRating, scaleStepRatingQuiet, scaleStepRatingState, seedScaleStepRatingHold,
} from '@/client/console/scaleStepReward/scaleStepRatingBeat';
import {SCALE_STEP_BREATH_MS, SCALE_STEP_STAGE_DUE_MS} from '@/client/console/scaleStepReward/scaleStepRewardModel';
import {noteScaleMarkerSettled, resetScaleMarkerPoses} from '@/client/components/board/scaleMarkerArrival';
import {registerBoardWatchableProbe, resetBoardBeatPark} from '@/client/console/boardBeatPark';
import {clearPanelRewardHold, heldStock} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {RATING_RAIL_KEY} from '@/client/console/resourceTransfer/resourceTransferModel';
import {presentationLedgerSnapshot, resetPresentationLedger, STORY_TELLING_GRACE_MS} from '@/client/console/presentationLedger';
import {collectWaitNodes} from '@/client/console/waitGraph/waitGraph';
import {ceilingStats} from '@/client/console/waitGraph/ceilingWait';
import {waitTable} from '@/client/console/kernel/flowScope';
import {installMotionClock, MOTION_FRAME_MS, MotionClock} from '../testing/motionClock';

const STAGE = 'the stage of the scale step rating';

type Seat = {terraformRating?: number, megacredits?: number};

function view(seat: Seat, venusScaleLevel: number): PlayerViewModel {
  return {
    id: 'p-blue',
    thisPlayer: {color: 'blue', terraformRating: 20, megacredits: 20, ...seat},
    game: {phase: Phase.ACTION, temperature: -30, oxygenLevel: 0, venusScaleLevel, oceans: 0},
  } as unknown as PlayerViewModel;
}

/** One Venus step the viewer made: one rating, the Greens' 2 M€ — held on the panel, the beat waiting for its stage. */
function seedVenusStep(): void {
  seedScaleStepRatingHold(view({}, 6), view({terraformRating: 21, megacredits: 22}, 8));
}

function mountMarker(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'scale-marker';
  el.dataset.scaleMarker = 'venus';
  el.getBoundingClientRect = () => ({left: 400, top: 200, width: 40, height: 40, right: 440, bottom: 240, x: 400, y: 200, toJSON: () => ({})}) as DOMRect;
  document.body.appendChild(el);
  return el;
}

/** The stage waits of the wait graph standing now — by their node id. */
function stageNodes(): Array<string> {
  return collectWaitNodes(Date.now()).map((node) => node.id).filter((id) => id.startsWith('ceiling:scale-step-rating:stage#'));
}

/** The kernel's rows of the stage wait — whose they are (the run's id without its number) and their bound. */
function stageRows(): Array<{owner: string, boundMs: number | undefined}> {
  return waitTable().filter((row) => row.what === STAGE).map((row) => ({owner: row.owner.replace(/#\d+$/, ''), boundMs: row.boundMs}));
}

describe('scaleStepRatingBeat — the stage wait has ONE budget per entry, on the beat\'s own run', () => {
  const watchable = ref(true);
  let clock: MotionClock;
  const realNow = Date.now;
  const realWarn = console.warn;
  let warned: Array<string> = [];

  const rest = (): void => {
    resetScaleStepRating();
    resetBoardBeatPark();
    resetScaleMarkerPoses();
    resetPresentationLedger();
    clearPanelRewardHold();
  };

  /** The stage stands for a frame — the wait meets it, the beat goes into its breath — and a cover comes inside it. */
  async function coverInsideTheBreath(): Promise<void> {
    watchable.value = true;
    await clock.advance(MOTION_FRAME_MS);
    watchable.value = false;
    // The breath is over: the stage is asked again — and is not there.
    await clock.advance(SCALE_STEP_BREATH_MS + 4 * MOTION_FRAME_MS);
  }

  beforeEach(() => {
    clock = installMotionClock();
    const t0 = realNow();
    Date.now = () => t0 + clock.now();
    rest();
    watchable.value = true;
    registerBoardWatchableProbe(() => watchable.value);
    document.body.innerHTML = '';
    warned = [];
    console.warn = (...args: Array<unknown>) => {
      warned.push(args.map(String).join(' '));
    };
  });

  afterEach(() => {
    rest();
    registerBoardWatchableProbe(undefined);
    document.body.innerHTML = '';
    console.warn = realWarn;
    clock.uninstall();
    Date.now = realNow;
  });

  it('(the control) a stage that stands for one frame takes the beat into its breath — and a stage still there after it, plays', async () => {
    mountMarker();
    noteScaleMarkerSettled('venus', 8);
    watchable.value = false;
    seedVenusStep();
    await clock.advance(MOTION_FRAME_MS);
    expect({phase: scaleStepRatingState.phase, held: heldStock(RATING_RAIL_KEY)}, 'premise: the board covered — the beat waits, the rating held')
      .deep.eq({phase: 'waiting', held: 1});

    watchable.value = true;
    await clock.advance(MOTION_FRAME_MS);
    expect(scaleStepRatingState.phase, 'inside the breath it still waits').eq('waiting');
    await clock.advance(SCALE_STEP_BREATH_MS + 4 * MOTION_FRAME_MS);
    expect({waiting: scaleStepRatingState.phase === 'waiting', held: heldStock(RATING_RAIL_KEY)}, 'the breath over and the stage still there: the beat played its rating')
      .deep.eq({waiting: false, held: 0});
    // (Its flight ends on this clock — nothing of it is left to land on a later row.)
    await clock.until(() => scaleStepRatingState.phase === 'idle', 'the beat\'s flight ends', 5_000);
  });

  it('a cover that comes and goes inside the breath, again and again, never renews the due — the beat lets go at its ONE deadline, said once', async () => {
    mountMarker();
    noteScaleMarkerSettled('venus', 8);
    watchable.value = false;
    seedVenusStep();
    await clock.advance(MOTION_FRAME_MS);
    const since = clock.now();
    expect(stageNodes(), 'premise: the entry waits for its stage — one node').to.have.length(1);
    const hits = ceilingStats.hits;

    // Nine times over 29 s: the stage given back for a frame, a cover inside the breath — and waited out.
    for (let i = 0; i < 9; i++) {
      await clock.advance(3_000);
      await coverInsideTheBreath();
      expect({phase: scaleStepRatingState.phase, held: heldStock(RATING_RAIL_KEY)}, `cover ${i + 1}: the beat waits again, the rating held`)
        .deep.eq({phase: 'waiting', held: 1});
    }
    // (Read now, judged last: what the wait taken up again owes and is bounded by — the debt's due, the node's bound.)
    const through = {
      waitedMs: clock.now() - since,
      debtDueMs: presentationLedgerSnapshot().stories.find((s) => s.id === 'scale-step-rating')?.dueMs,
      nodeBoundMs: collectWaitNodes(Date.now()).filter((node) => node.id.startsWith('ceiling:scale-step-rating:stage#')).map((node) => node.boundMs),
    };

    await clock.advance(since + SCALE_STEP_STAGE_DUE_MS - 1_000 - clock.now());
    expect({phase: scaleStepRatingState.phase, held: heldStock(RATING_RAIL_KEY)}, 'a second before the entry\'s due: it still waits')
      .deep.eq({phase: 'waiting', held: 1});

    await clock.advance(3_000);
    expect({phase: scaleStepRatingState.phase, due: scaleStepRatingState.due, held: heldStock(RATING_RAIL_KEY), stage: stageNodes()},
      'past the entry\'s ONE due: the beat let go — the cell ticks, nothing flies, no wait stands')
      .deep.eq({phase: 'idle', due: true, held: 0, stage: []});
    expect(ceilingStats.hits - hits, 'said once, by the ceiling line').eq(1);
    expect(warned.filter((line) => line.includes('ceiling scale-step-rating:stage') && line.includes('planned: the player keeps the board covered')),
      'the line names the stage wait — the player\'s own time').to.have.length(1);
    // The wait taken up again after the ninth cover owed — and was bounded by — only what was LEFT of the entry's due.
    const left = SCALE_STEP_STAGE_DUE_MS - through.waitedMs + 1_000;
    expect(through.debtDueMs, 'the debt of the wait taken up again: what is left of the entry\'s due').to.be.at.most(left);
    expect(through.nodeBoundMs, 'one node, bounded by what is left').to.have.length(1);
    expect(through.nodeBoundMs[0], 'its bound: what is left, and the grace of a story being told').to.be.at.most(left + STORY_TELLING_GRACE_MS);
  });

  it('the wait is a bounded row of the kernel\'s wait table under the beat\'s run — taken up again, its bound is what is LEFT of the entry\'s; the abort takes it out', async () => {
    mountMarker();
    noteScaleMarkerSettled('venus', 8);
    watchable.value = false;
    seedVenusStep();
    await clock.advance(MOTION_FRAME_MS);
    const rows = stageRows();
    expect(rows.map((row) => row.owner), 'the stage wait is the beat\'s run\'s own').deep.eq(['story:scale-step-rating']);
    expect(rows[0].boundMs, 'bounded: the ledger\'s due ends it (or its telling\'s grace), its own bound stands just past it')
      .to.be.within(SCALE_STEP_STAGE_DUE_MS + STORY_TELLING_GRACE_MS, SCALE_STEP_STAGE_DUE_MS + STORY_TELLING_GRACE_MS + 2_000);

    await clock.advance(10_000);
    await coverInsideTheBreath();
    const again = stageRows();
    expect(again.map((row) => row.owner), 'taken up again — still the run\'s').deep.eq(['story:scale-step-rating']);
    expect(again[0].boundMs, 'on what is LEFT of the entry\'s bound — never a fresh one')
      .to.be.within(SCALE_STEP_STAGE_DUE_MS + STORY_TELLING_GRACE_MS - 12_000, SCALE_STEP_STAGE_DUE_MS + STORY_TELLING_GRACE_MS - 8_000);

    resetScaleStepRating();
    await clock.advance(MOTION_FRAME_MS);
    expect({rows: stageRows(), stage: stageNodes()}, 'the abort ended the run, and its wait with it').deep.eq({rows: [], stage: []});
  });

  it('a due the ledger never says — the debt gone from its book — ends on the wait\'s own bound: the beat lets go', async () => {
    mountMarker();
    noteScaleMarkerSettled('venus', 8);
    watchable.value = false;
    seedVenusStep();
    await clock.advance(MOTION_FRAME_MS);
    expect(stageNodes(), 'premise: the entry waits for its stage').to.have.length(1);
    resetPresentationLedger();
    expect(presentationLedgerSnapshot().stories, 'premise: no story owed — no due will come').deep.eq([]);

    await clock.advance(SCALE_STEP_STAGE_DUE_MS + STORY_TELLING_GRACE_MS + 2_000);
    expect({phase: scaleStepRatingState.phase, held: heldStock(RATING_RAIL_KEY), rows: stageRows(), stage: stageNodes()},
      'the wait ended on its own bound — the beat let go, nothing stands')
      .deep.eq({phase: 'idle', held: 0, rows: [], stage: []});
  });

  it('the abort lets go of the run it ended — a beat seeded while that run still stands in its breath waits for its stage at once', async () => {
    mountMarker();
    noteScaleMarkerSettled('venus', 8);
    seedVenusStep();
    await clock.advance(MOTION_FRAME_MS);
    expect({phase: scaleStepRatingState.phase, stage: stageNodes()}, 'premise: the stage stood at once — the beat is in its breath, no wait')
      .deep.eq({phase: 'waiting', stage: []});

    resetScaleStepRating();
    watchable.value = false;
    seedVenusStep();
    await clock.advance(MOTION_FRAME_MS);
    expect({phase: scaleStepRatingState.phase, stage: stageNodes().length, rows: stageRows().length, held: heldStock(RATING_RAIL_KEY)},
      'the new beat runs — it waits for its stage, never behind the breath of the run the abort ended')
      .deep.eq({phase: 'waiting', stage: 1, rows: 1, held: 1});
    // (The ended run's breath passes on this clock — nothing of it is left for a later row.)
    await clock.advance(SCALE_STEP_BREATH_MS + 4 * MOTION_FRAME_MS);
  });

  it('the beat\'s QUIET is its run\'s end — a wait of the kernel, joined by the session; the abort resolves it', async () => {
    mountMarker();
    noteScaleMarkerSettled('venus', 8);
    watchable.value = false;
    seedVenusStep();
    let quiet = false;
    void scaleStepRatingQuiet().then(() => {
      quiet = true;
    });
    await clock.advance(MOTION_FRAME_MS);
    expect(quiet, 'premise: the beat waits — not quiet').eq(false);
    expect(waitTable().filter((row) => row.what === 'the scale step rating goes quiet').map((row) => row.on?.replace(/#\d+$/, '')),
      'the quiet is the end of the beat\'s run, waited for by the kernel').deep.eq(['story:scale-step-rating']);

    resetScaleStepRating();
    await clock.advance(MOTION_FRAME_MS);
    expect(quiet, 'the abort ended the run: quiet').eq(true);
    expect(waitTable().filter((row) => row.what === 'the scale step rating goes quiet'), 'no row stands').deep.eq([]);
  });
});
