import {expect} from 'chai';
import {ref} from 'vue';
import {GameModel} from '@/common/models/GameModel';
import {
  BOARD_BEAT_MEMBERS_HARD_MAX_MS, BOARD_BEAT_SETTLE_MS, BoardBeatStoryMember,
  boardBeatParkState, drainBoardBeatsIfDue, noteBoardScaleAdvance, registerBoardBeatStoryMember, registerBoardWatchableProbe,
  releaseBoardBeatPark, resetBoardBeatPark,
} from '@/client/console/boardBeatPark';
import {resetPresentationLedger} from '@/client/console/presentationLedger';
import {consoleMotionMs} from '@/client/console/composables/useConsoleReducedMotion';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {drawnCardsState, DrawnCardEntry} from '@/client/components/drawnCards/drawnCardsState';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {dumpFlowTree, waitTable, WaitTableRow} from '@/client/console/kernel/flowScope';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';

/*
 * THE MEMBERS' WAIT IS THE STORY's (FREEZE ZERO, stage 3 — every wait bounded AND OWNED). Once the drain has released
 * the scales, the park waits for its story members (what the step PAID — the rating's tokens, the reward, the Venus
 * bonus cell) or for its board to be covered. That wait was a bare `watch` on the board's verdict, armed inside a timer's
 * callback — no effect scope owned it, and only the wait's own two endings stopped it. A drain taken down mid-story —
 * released without the show (`releaseBoardBeatPark`: the park's ceiling, a game switch), orphaned (the story's run ended
 * under it by its owner), or the game screen leaving — reached neither: the watcher re-read the board for the page's
 * whole life, and a member that went quiet afterwards armed the members' net on whatever session stood. The wait now
 * belongs to the story's run: its end, by any road, takes the wait down with it.
 */
function gameWith(partial: Partial<GameModel>): GameModel {
  return {temperature: -30, oxygenLevel: 0, oceans: 0, venusScaleLevel: 6, scaleBonusClaims: {}, ...partial} as GameModel;
}

function venusEntry(): DrawnCardEntry {
  return {
    id: 93,
    source: {type: 'globalParameter', parameter: 'venus'},
    segments: [{source: {type: 'globalParameter', parameter: 'venus'}, count: 1}],
    cards: [{name: 'Ants'} as DrawnCardEntry['cards'][number]],
    takenIndices: new Set<number>(),
    acking: false,
    dismissed: false,
  } as DrawnCardEntry;
}

/** A member busy until the spec says it is quiet. */
function member(): BoardBeatStoryMember & {settle: () => void} {
  let busy = true;
  let resolve: () => void = () => {};
  const quiet = new Promise<void>((r) => {
    resolve = r;
  });
  return {busy: () => busy, quiet: () => quiet, settle: () => {
    busy = false;
    resolve();
  }};
}

async function microtasks(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

/** This spec's clock starts far from every other spec's — its rows of the kernel's table are told apart by `since`. */
const START = 7_000_000;

describe('boardBeatPark — the members\' wait is owned by the story\'s run (FREEZE ZERO, stage 3)', () => {
  let clock: ManualFlowClock;
  const board = ref(true);
  let reads = 0;
  const offs: Array<() => void> = [];
  const settleMs = consoleMotionMs(BOARD_BEAT_SETTLE_MS);

  /** What of the board's story stands in the kernel's table: its run's waits, a step of it, the members' wait. */
  const storyRows = (): Array<WaitTableRow> => waitTable().filter((row) => row.since >= START &&
    (/board-beat-story/.test(row.owner) || /the board's story|members' story/.test(row.what)));

  beforeEach(() => {
    resetBoardBeatPark();
    resetPresentationLedger();
    drawnCardsState.events.splice(0);
    clock = createManualClock(START);
    setFlowClock(clock);
    board.value = true;
    reads = 0;
    registerBoardWatchableProbe(() => {
      reads++;
      return board.value;
    });
  });

  afterEach(async () => {
    offs.splice(0).forEach((off) => off());
    resetBoardBeatPark();
    resetPresentationLedger();
    drawnCardsState.events.splice(0);
    await microtasks();
    clock.advance(60_000);
    setFlowClock(undefined);
  });

  /** Park a Venus step with its 8 % card under a covered board, register the members, uncover, drain to the members' story. */
  async function drainToTheMembers(members: ReadonlyArray<BoardBeatStoryMember>): Promise<void> {
    board.value = false;
    noteBoardScaleAdvance(gameWith({venusScaleLevel: 6}), gameWith({venusScaleLevel: 8}));
    drawnCardsState.events.push(venusEntry());
    members.forEach((m, i) => offs.push(registerBoardBeatStoryMember(`spec-leak-${i}`, m)));
    board.value = true;
    drainBoardBeatsIfDue();
    clock.advance(settleMs);
    await microtasks();
    expect(boardBeatParkState.heldParams, 'the values went at the settle').to.equal(undefined);
    expect(boardBeatParkState.batchHeldByDrain, 'the story waits for its members').to.equal(true);
    expect(boardBeatParkState.draining).to.equal(true);
  }

  /** The board moves, both ways, after the story is gone: nothing of the story may read it any more. */
  async function boardMovesAfterTheStory(): Promise<number> {
    await microtasks();
    reads = 0;
    board.value = false;
    await microtasks();
    board.value = true;
    await microtasks();
    return reads;
  }

  it('a drain RELEASED mid-story takes its members\' wait down with it — nothing of the story reads the board, nothing is armed after it', async () => {
    const rating = member();
    await drainToTheMembers([rating]);
    releaseBoardBeatPark();
    expect(boardBeatParkState.draining, 'released without the show').to.equal(false);
    expect(await boardMovesAfterTheStory(), 'a watcher of the released story still reads the board').to.equal(0);
    rating.settle();
    await microtasks();
    expect(storyRows(), 'a member quiet after the story armed nothing').to.deep.equal([]);
  });

  it('…and so does a story whose run is ended under it by its owner (`orphaned`)', async () => {
    const session = beginConsoleSession();
    try {
      const rating = member();
      await drainToTheMembers([rating]);
      const story = session.children.find((scope) => scope.id.startsWith('story:board-beat-story#'));
      expect(story, 'the story\'s run stands in the game session').to.not.equal(undefined);
      story?.end({how: 'cancelled', reason: 'its owner ended under it'});
      expect(boardBeatParkState.draining, 'the orphaned run brought the park to rest').to.equal(false);
      expect(await boardMovesAfterTheStory(), 'a watcher of the orphaned story still reads the board').to.equal(0);
      rating.settle();
      await microtasks();
      expect(storyRows(), 'a member quiet after the story armed nothing').to.deep.equal([]);
    } finally {
      endConsoleSession('the spec is over', session);
    }
  });

  it('…and so does the game screen leaving under the story', async () => {
    const session = beginConsoleSession();
    try {
      const rating = member();
      await drainToTheMembers([rating]);
      expect(dumpFlowTree().some((line) => line.includes('story:board-beat-story')), 'the story\'s run stands in the game session').to.equal(true);
      endConsoleSession('the game screen left mid-story', session);
      expect(boardBeatParkState.draining, 'the session\'s end brought the park to rest').to.equal(false);
      expect(await boardMovesAfterTheStory(), 'a watcher of the story whose screen left still reads the board').to.equal(0);
      rating.settle();
      await microtasks();
      expect(storyRows(), 'a member quiet after the story armed nothing').to.deep.equal([]);
    } finally {
      endConsoleSession('the spec is over', session);
    }
  });

  it('the members\' wait is a row of the story\'s run, bounded by the hard ceiling — and leaves with the story told', async () => {
    const rating = member();
    await drainToTheMembers([rating]);
    const waits = storyRows().filter((row) => row.family === 'condition');
    expect(waits.map((row) => [row.owner.replace(/#\d+$/, ''), row.boundMs]), 'the run owns ONE members\' wait')
      .to.deep.equal([['story:board-beat-story', motionCeilingMs(BOARD_BEAT_MEMBERS_HARD_MAX_MS)]]);
    rating.settle();
    await microtasks();
    clock.advance(settleMs + 10);
    await microtasks();
    expect(boardBeatParkState.draining, 'told: the story ended on its own signal').to.equal(false);
    expect(storyRows(), 'nothing of the story stands').to.deep.equal([]);
    // (…once its card is taken: one still to be shown is the park's to hold over a covered board, and reads it — #149.)
    drawnCardsState.events.splice(0);
    expect(await boardMovesAfterTheStory(), 'nothing of the told story reads the board').to.equal(0);
  });
});
