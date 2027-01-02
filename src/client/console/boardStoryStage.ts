/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A STORY OWED ON THE BOARD WAITS FOR ITS STAGE — the ONE wait every such story takes (FREEZE ZERO, issues #402 · #403).
 *
 * A scale step's rating, its reward, the Venus bonus cell, a cell's resource, a parameter swing: each pays the RAIL from
 * the board, so each holds its rows and waits — for a board the player sees, the park done with its scale, the marker
 * arrived. Five tellers wrote that wait five times, and the law it must keep was learned by one of them at a time:
 *
 *  1. ITS CLOCK COUNTS THE TIME THE STORY COULD HAVE BEEN TOLD, never the player's. Behind a screen of the player's own
 *     (`boardOutOfViewForStory`), or behind cards they have not taken yet (`scalesWaitForTheHand`), the debt does not age. The swing learned it in #377; the rating, the reward, the Venus
 *     cell and the cell's resource still aged on the wall: in the owner's game of 2026-12-11 a trade drew cards, the
 *     player read them for thirty-one seconds, came back — and the rating's due fell 0.9 s into the marker's own glide.
 *  2. A DUE THAT FALLS INSIDE THE TELLING DOES NOT CUT IT (`telling`): the park gliding the scales, the marker on its way
 *     to the value, the camera on its way home with nothing else over the board — the ledger's bounded grace (`STORY_TELLING_GRACE_MS`).
 *  3. THE PLAYER's TIME IS THEIR READING, AND IT IS BOUNDED (`PLAYERS_SCREEN_MAX_MS`). The rail is an instrument in view,
 *     and the rows it holds are behind the server's word: a story waits for a player who READS — never for an evening. Past
 *     that the debt ages, and its due ends the wait — the rows tick, untold, said `planned`.
 *     A PLAYER WHO IS ASKED DOES NOT WAIT FOR IT AT ALL (`playerIsAsked`): the rail is what they choose by. A question on a
 *     screen that keeps the board out of view lets the rows go in `ASKED_DUE_MS` — the story cannot be told under it, and
 *     its due, half a minute, was as long as the choice: the delegates' vote of a Venus trade stood over a rating of 14
 *     and 113 M€ where the player had 15 and 115 (the 4K census, 2026-12-13). THE SAME QUESTION OVER THE STORY'S OWN END
 *     (`endCovered`): the board is in view and the plate stands on the marker the token leaves — the Venus bonus asked by the
 *     very step whose rating waits; thirty-two seconds of a choice made over a rating one short, then a defect's line (#490,
 *     #491, the browser's game 298020). Answered sooner, the story waits on. It is an
 *     end by design, not a bound reached: the trail notes it, no line is said.
 *     A PLAYER WHO LEFT FOR A SCREEN OF THEIR OWN HAS SKIPPED IT (the owner, 2026-12-26): a workspace they opened and may close
 *     (`playersOwnScreen`) lets the rows go in the same `ASKED_DUE_MS`, for the rail stands beside that very screen; a glance is shorter, and
 *     the story is told after it. What the GAME put before them (a drawn batch to take) is read as before.
 *  4. ONE BUDGET PER ENTRY: a wait taken up again (a cover that came inside the marker's breath) owes, bounds and names
 *     what is LEFT (`BoardStageBudget`).
 *  5. THE WAIT IS THE BEAT's RUN's (`run`): whatever ends the beat ends it in the same stroke. Its own bound stands past
 *     the latest moment the ledger can say the due, on the DEBT's age — it ends only a wait whose due never came.
 *  6. THE WAIT GRAPH's NODE is the player's while the player's screen stands, and its ceiling says whose time it was.
 *
 * The beat decides a stage that stands AT ONCE itself (nothing is owed then) and what it does with the end.
 * Guard: `tests/console/boardStoryStageGuard.spec.ts` — no other file owes the ledger a story of the board.
 */
import {shallowRef, watch, WatchStopHandle} from 'vue';
import {BOARD_BEAT_READING_MAX_MS, boardBeatParkState, cameraGivesTheBoardBack, boardOutOfViewForStory, boardStoryHeldByPlayer, playerIsAsked, scalesWaitForTheHand} from '@/client/console/boardBeatPark';
import {flowClock} from '@/client/console/kernel/flowClock';
import {FlowScope, until} from '@/client/console/kernel/flowScope';
import {LEDGER_TICK_MS, OwedStoryHandle, owePresentation, STORY_TELLING_GRACE_MS} from '@/client/console/presentationLedger';
import {noteTransferTrail, playersOwnScreen} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {beginCeilingWait} from '@/client/console/waitGraph/ceilingWait';

/** The longest a story of the board waits on the player's own screen — the same two minutes the park gives a reader. */
export const PLAYERS_SCREEN_MAX_MS = BOARD_BEAT_READING_MAX_MS;

/** How long the rail may still read behind the server once the game asks the player something over a board out of view. */
export const ASKED_DUE_MS = 2_500;

/** What an entry has already used of its due, and of the player's time — carried by a beat that may wait twice for it. */
export type BoardStageBudget = {
  /** The debt's age over the waits that are over, and the time between them. */
  owedMs: number,
  closedAt?: number,
  /** The player's own time, over every wait of the entry. */
  awayMs: number,
  awaySince?: number,
};

export function boardStageBudget(): BoardStageBudget {
  return {owedMs: 0, awayMs: 0};
}

/** The beat's debt — the beat settles it in its own abort (the same stroke); the wait settles its OWN one when it ends. */
export type BoardStageDebt = {current?: OwedStoryHandle};

export type BoardStageSpec<V extends string> = {
  /** The ledger story's id. */
  id: string,
  /** The wait graph's node (`scale-step-rating:stage`) and its owner's name. */
  wait: string,
  owner: string,
  /** What the wait is called — the kernel's row and the ceiling's line. */
  what: string,
  dueMs: number,
  /** The beat's own run: its end ends the wait. */
  run: FlowScope,
  /** The beat ended under the wait by a word the run does not hear (its epoch / its generation). */
  over: () => boolean,
  /** The stage's answer, or `undefined` — not yet. `ready` is the stage; any other word is the beat's own end. */
  read: () => V | undefined,
  /** The ledger's look: may the story be re-driven? */
  ready: () => boolean,
  redrive: () => void,
  /** The story has begun beside the park's drain (the marker already on its way). */
  telling?: () => boolean,
  /** The board is in view and a surface over it covers the very END the story is told from (a DOM read — looked at by the wait's own tick). */
  endCovered?: () => boolean,
  diagnose: () => unknown,
  /** What the stage stands on right now — for the ceiling's line. */
  standing: () => string,
  /** Whose time the due met (`undefined` — a defect). Read when the due comes. */
  planned: () => string | undefined,
  /** The due has come (a beat's own probe state). */
  onDue?: () => void,
  debt: BoardStageDebt,
  budget?: BoardStageBudget,
};

/** Whose screen keeps the board out of view — while it is still the player's time (law 3). */
function playersScreen(budget: BoardStageBudget): string | undefined {
  const why = playerIsAsked() ? undefined : boardOutOfViewForStory() ?? scalesWaitForTheHand();
  const now = flowClock().now();
  if (why === undefined) {
    if (budget.awaySince !== undefined) {
      budget.awayMs += now - budget.awaySince;
      budget.awaySince = undefined;
    }
    return undefined;
  }
  budget.awaySince ??= now;
  return budget.awayMs + (now - budget.awaySince) < PLAYERS_SCREEN_MAX_MS ? why : undefined;
}

/**
 * WAIT FOR THE STAGE. Resolves with the beat's own word (`ready` — it stands), `due` — its time is out, or `over` — the
 * beat ended under it. Called with a stage that does not stand yet; everything up to the wait runs in the caller's task.
 */
export async function waitForBoardStage<V extends string>(spec: BoardStageSpec<V>): Promise<V | 'due' | 'over'> {
  const clock = flowClock();
  const budget = spec.budget ?? boardStageBudget();
  if (budget.closedAt !== undefined) {
    budget.owedMs += clock.now() - budget.closedAt;
    budget.closedAt = undefined;
  }
  const dueMs = Math.max(0, spec.dueMs - budget.owedMs);
  const boundMs = dueMs + STORY_TELLING_GRACE_MS + 4 * LEDGER_TICK_MS;
  const openedAt = clock.now();
  const awayBefore = budget.awayMs;
  const due = shallowRef(false);
  spec.debt.current?.settle();
  const mine = owePresentation({
    id: spec.id,
    ready: spec.ready,
    redrive: spec.redrive,
    dueMs,
    waitsOn: () => playersScreen(budget),
    telling: () => boardBeatParkState.draining || cameraGivesTheBoardBack() || spec.telling?.() === true,
    degrade: () => {
      due.value = true;
      spec.onDue?.();
    },
    diagnose: spec.diagnose,
  });
  spec.debt.current = mine;
  const node = beginCeilingWait({id: spec.wait, owner: spec.owner, what: spec.what, maxMs: dueMs + STORY_TELLING_GRACE_MS, detail: spec.standing()});
  const offPlayer: WatchStopHandle = watch(() => boardOutOfViewForStory() ?? boardStoryHeldByPlayer() ?? scalesWaitForTheHand(), (why) => node.heldByPlayer(why), {immediate: true});
  // (The end's cover is read off the DOM, which no watcher hears: a look of the beat's run writes it down.)
  const endUnderCover = shallowRef(spec.endCovered?.() === true);
  const endCovered = spec.endCovered;
  const stopLooking = endCovered === undefined ? undefined : spec.run.every(LEDGER_TICK_MS, `${spec.what} — is its end covered`, () => {
    endUnderCover.value = endCovered();
    return true;
  });
  // The question over a board out of view, or over the story's own end, and a screen of the player's own (law 3): their own short due,
  // taken back when it is answered, closed, or the stage returns.
  let takeAskedBack: (() => void) | undefined;
  let askedOut = false;
  const offAsked: WatchStopHandle = watch(() => (playerIsAsked() && (boardOutOfViewForStory() !== undefined || endUnderCover.value)) ||
    (boardOutOfViewForStory() !== undefined && playersOwnScreen() !== undefined), (asked) => {
    takeAskedBack?.();
    takeAskedBack = !asked ? undefined : spec.run.after(ASKED_DUE_MS, `${spec.what} — the player chooses over it, or has left for a screen of their own`, () => {
      askedOut = true;
      due.value = true;
      spec.onDue?.();
    });
  }, {immediate: true});
  // (The debt's age, as its due counts it — `undefined` once the ledger no longer keeps it: the wall is all that is left.)
  const owedLeftMs = (): number | undefined => {
    const owed = mine.owedMs();
    return owed === undefined ? undefined : Math.max(0, boundMs - owed);
  };
  const read = (): V | 'due' | undefined => due.value ? 'due' : spec.read();
  let end: V | 'due' | 'over' | undefined;
  while (end === undefined) {
    const result = await spec.run.wait(until(spec.what, read), {
      bound: {ms: owedLeftMs() ?? Math.max(0, openedAt + boundMs - clock.now()), quiet: 'said by the ceiling line'},
    });
    if (spec.over() || result.status === 'cancelled' || result.status === 'cycle') {
      end = 'over';
    } else if (result.status === 'bound') {
      // (A bound reached while the debt is still young — the player's screen stopped its age — is waited again.)
      end = (owedLeftMs() ?? 0) > 0 ? undefined : 'due';
    } else {
      // The wait reads its condition INSIDE the stretch that moved it, the beat goes on a microtask later: a stage given
      // and taken back in one stretch is waited for again.
      end = read();
    }
  }
  offPlayer();
  offAsked();
  stopLooking?.();
  takeAskedBack?.();
  budget.owedMs += mine.owedMs() ?? clock.now() - openedAt;
  budget.closedAt = clock.now();
  // (Its OWN debt — a beat ended under its wait comes back a microtask later, after a beat seeded in the abort's task
  // opened one.)
  mine.settle();
  if (spec.debt.current === mine) {
    spec.debt.current = undefined;
  }
  if (end === 'ready') {
    node.met();
  } else if (end === 'due' && askedOut) {
    // The player is asked, or has skipped it, so the rail says what they have: the designed end of this wait, no bound of it reached. The
    // trail keeps it beside the flights.
    node.end();
    noteTransferTrail('board-story:let-go', {wait: spec.wait, afterMs: ASKED_DUE_MS});
  } else if (end === 'due') {
    node.update(spec.standing());
    // (The due ended it, not the node's bound — the line says which, on the story's own clock.)
    const awayMs = budget.awayMs + (budget.awaySince === undefined ? 0 : clock.now() - budget.awaySince) - awayBefore;
    const stoodMs = Math.round(clock.now() - openedAt - awayMs);
    node.ceiling(spec.planned(), {
      limit: `its due of ${spec.dueMs} ms${awayMs > 0 ? `, beside ${Math.round(awayMs / 1000)}s of the player's own screen` : ''}`, afterMs: stoodMs,
    });
  } else {
    // The beat was over under the wait, or said its own end: whatever ended it says why.
    node.end();
  }
  return end;
}
