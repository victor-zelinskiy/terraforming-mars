/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE WORLD BEAT (Turmoil Redux — Gas Export, RX12): an enactment that moves
 * the PLANET plays where the planet is.
 *
 * Every other record of a sitting lands on a seat's rail, in the sitting's own
 * zone, and the reward beat flies it there. A WORLD record lands nowhere the
 * sitting can show: oxygen went down and Venus went up, on the board that the
 * sitting is standing in front of. So the sitting DOES WHAT THE WINNER'S TILE
 * ALREADY DOES — it steps aside («К полю»), lets the board tell its own story,
 * and comes back to read the receipt:
 *
 *   OWE   — the response carried a new world record (detected structurally, in
 *           the apply block, for EVERY viewer — a world record names no seat);
 *   YIELD — the reward stage hands the screen to the board
 *           (`yieldStackToBoard` — the same door the winner's placement uses);
 *   STORY — the BOARD-BEAT PARK drains: the values it held while the sitting
 *           covered the board release, the markers glide, the HUD's own delta
 *           chips tick. Nothing here animates a scale — the park is the one
 *           presenter of that law, and a lowering therefore arrives in the
 *           ordinary LOSS tone of a negative delta, with no celebration and no
 *           threshold flash of its own;
 *   RETURN — the stack comes back at the same depth and the reward page reads
 *           the planet line for one beat before the walk goes on.
 *
 * BOUNDED AND NAMED, like every hold in this console: the wait for the story
 * is capped (`WORLD_STORY_MAX_MS`) and the return happens anyway — a sitting
 * that never came back would be a far worse lie than a missed glide. The cap
 * counts the BOARD's own time: behind a screen of the player's own the story
 * cannot be told, and that time is theirs (`waitForStoryQuiet`). The beat
 * NEVER replays: a sitting's world records are owed once, and a reload (no
 * `before` view) owes nothing at all.
 *
 * THE WINNER'S OWN STEP OF A PARAMETER (Mohole Contest, RX23) is the SAME
 * beat in another tone: its record names a seat and is REWARDED, so the
 * park's story carries the marker's glide AND the winner's TR chip (the HUD's
 * own delta chip — the standard presentation of a rating that moved), and
 * every viewer plays it (the planet moved for all of them). Two things differ
 * from a world move, both structural: the record is the WINNER's (the band
 * reads it through the winner block, the results in the winner's row — never
 * the planet line), and the step may set off a placement of the winner's OWN
 * (the ocean of 0 °C): while THAT stands the frame does not come back — the
 * board still has the seat's business, and the placement's own end resumes
 * the stack.
 *
 * THE COLONY TABLE'S OWN MOVE (Unity Budget, RX29 — «advance each colony
 * track 2 steps») is the SAME beat played where the colony tracks are: on
 * the COLONIES SCREEN. The sitting does not step aside for it — it HOSTS the
 * screen as its own SHOW step (the very frame Colony Contest hosts for the
 * winner's build, pushed by the RECORD instead of by a question):
 *
 *   OWE   — the response carried a colony-track record (no seat, every viewer);
 *   HOLD  — every tile's presented marker is held where it STOOD (the model
 *           already carries the after position — `holdColonyTracks`);
 *   HOST  — the colonies frame is pushed onto the Parliament (`nested-step`
 *           holds the workspace; the crumb reads «… › КОЛОНИИ»; the section's
 *           field opens for it exactly as for the winner's build);
 *   WAVE  — the trade module's ONE marker mechanism runs for every tile in
 *           turn (`requestColonyTrackWave`): the scene breathes, the markers
 *           step twice, countably, one tile after another; a track at its end
 *           charges and settles back, named on the line;
 *   LEAVE — the frame pops by itself (no question was asked, so no answer
 *           takes it down — `closeColoniesShowStep`), the section reads the
 *           frame's departure and walks on from the reward page;
 *   RECEIPT — the reward page owes one read of the colonies line.
 *
 * Bounded and named like the planet's story: the wave has its own net, and a
 * screen that could not stand (no Parliament frame, a table with no tile)
 * releases every hold and reads the line instead. Never replayed.
 *
 * ANOTHER SEAT'S TILE (PL-764 — Mars First Budget's «each player places a city,
 * clockwise from the First Player», the bot FIRST): the seat before this one
 * placed its city by the law in the very response that asks this seat for its
 * own. That tile lands on the board (the shared remote landing stage), so it is
 * a BOARD record too — the sitting steps aside for it on its reward page, once
 * the seat's own wave has landed and BEFORE the seat's own door: the order of
 * the law is the order the player sees. The door stays shut while the frame is
 * away (`consoleParliamentUi.worldTripHoldsDoor`), the landing's own board wait
 * is kept by the owed trip (`registerRemoteBoardWaitKeeper` — a long read on the
 * reward page no longer degrades it to a tile with no flight), and a tile that
 * has ALREADY landed (the board was in view) owes no trip at all.
 */
import {reactive} from 'vue';
import {sittingBaselineOf} from './sittingBaseline';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ParliamentEnactOutcomeModel, ParliamentPhaseModel} from '@/common/models/ParliamentModel';
import {boardBeatParkLive, boardBeatParkState, boardBeatStoryOwed, drainBoardBeatsIfDue} from '@/client/console/boardBeatPark';
import {flowClock, pageNow} from '@/client/console/kernel/flowClock';
import {until} from '@/client/console/kernel/flowScope';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {
  leaveWorkspace, pushWorkspaceFrame, resumeStackFromBoard, setWorkspaceFramePhase, stackYieldedToBoard, workspaceFrameHost, workspaceFrameIndex,
  workspaceReturnsFromBoard, workspaceStackState, yieldStackToBoard,
} from '@/client/console/consoleWorkspaceStack';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {isColonyTrackRecord} from './colonyTrackModel';
import {isTileRemovalRecord} from './tileRemovalModel';
import {
  boardCovered, boardCoverTerms, isRemotePlacementActive, remoteLandingOnBoard, remoteLandingOwed,
} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {registerRemoteBoardWaitKeeper} from '@/client/console/tilePlacement/remoteBoardWaitKeeper';
import {consoleParliamentUi} from './consoleParliamentFlow';
import {holdColonyTracks, releaseColonyTracks, requestColonyTrackWave} from '@/client/console/colonyTrade/consoleColonyTrade';
import {beginCeilingWait, CeilingWait, endedByBudget} from '@/client/console/waitGraph/ceilingWait';
import {BOARD_OFF_SCREEN_TERM, boardWaitClock, watchBoardCover} from '@/client/console/boardCoverWitness';

/**
 * The wait for the board's own story, capped — the frame comes back either way. COUNTED FROM THE STORY'S LAST
 * PROGRESS, never from the yield (FLAKE ZERO Ф4, class N): while the story is being TOLD (the park's drain running, a
 * landing on the remote stage) the budget restarts — the scales' glide, what the step paid and a queue of landings
 * play at the machine's pace, and on a slow renderer they outlasted 9 s counted from the yield: the sitting came back
 * over the board mid-story. Only a story OWED and not told (a landing parked for a covered board, a park whose drain
 * cannot start) spends it.
 */
export const WORLD_STORY_MAX_MS = 9000;

/** …and the hard ceiling of that extension — a story that never ends brings the frame back here. */
export const WORLD_STORY_HARD_MAX_MS = 30_000;

/** …and for the returning stage to STAND again before the door it held is handed back (a net, never the signal). */
export const WORLD_DOOR_RETURN_MAX_MS = 4000;

export const parliamentWorldBeatState = reactive({
  /** The sitting the owed records belong to (`generation:seq`). */
  sitting: '',
  /** The world records this sitting has not yet shown on the board. */
  owed: [] as Array<ParliamentEnactOutcomeModel>,
  /** The frame is away at the board for the world's move. */
  away: false,
  /** The colonies screen is HOSTED for the colony table's move (the wave is on stage). */
  hosting: false,
  /** …and it is back, owing ONE read of the planet line on the reward page. */
  receipt: undefined as {sitting: string, moves: Array<ParliamentEnactOutcomeModel>} | undefined,
  /** The reward stage is SHOWING that read (cleared with the beat). */
  receiptShowing: false,
});

function phaseOf(view: PlayerViewModel | undefined): ParliamentPhaseModel | undefined {
  return view?.game.parliament?.phase;
}

/**
 * A PLANET RECORD — a move of a global parameter the sitting shows on the
 * board: the world's own (no seat, `part: 'world'`) or the WINNER's step of a
 * parameter (a seat, `part: 'winner'`, `kind: 'globalParameter'` — Mohole
 * Contest). A tile's record (`ocean` / `greenery`) is not one: its board trip
 * is the placement's.
 */
export function isPlanetRecord(outcome: ParliamentEnactOutcomeModel): boolean {
  return outcome.kind === 'globalParameter' && (outcome.player === undefined ? outcome.part === 'world' : outcome.part === 'winner');
}

/** The structural identity of a planet / colony-table record — the seat (none for the world) and the step. */
function planetKey(outcome: ParliamentEnactOutcomeModel): string {
  return `${outcome.player ?? 'world'}:${outcome.step}`;
}

/**
 * A SEAT'S TILE OF THE LAW (PL-764): the city / tile a resolution's grant made a seat place in its place in the order
 * (`part: 'effect'` — Mars First Budget's city for everyone, a Skyscrapers tier), with the cell it landed on. Only
 * ANOTHER seat's is a story of this beat (`detectNewWorldMoves` filters the viewer's own — its door is the viewer's).
 * The winner's tile (`part: 'winner'`) keeps its own road.
 */
export function isSeatTileRecord(outcome: ParliamentEnactOutcomeModel): boolean {
  return outcome.part === 'effect' && outcome.player !== undefined && outcome.space !== undefined &&
    (outcome.kind === 'city' || outcome.kind === 'ocean' || outcome.kind === 'greenery');
}

/**
 * A BOARD RECORD — a story told on the board: the planet's move, a TILE
 * TAKEN OFF the board (Water Export — the removal scene plays on the very cell
 * the tile leaves) or ANOTHER SEAT'S TILE landing (PL-764). All yield the
 * sitting to the board; the colony table's move is hosted instead
 * (`runTrackMoveBeat`).
 */
function isBoardRecord(outcome: ParliamentEnactOutcomeModel): boolean {
  return isPlanetRecord(outcome) || isTileRemovalStory(outcome) || isSeatTileRecord(outcome);
}

/**
 * A REMOVAL THAT HAPPENED — the only removal record the board owes a story for. The shared step's NAMED SKIP («oceans
 * at their maximum», Water Export at 9/9 — the owner's empty Parliament of 2026-10-28) carries the same step key and
 * a `parameter` that did not move: nothing left the board, so nothing is owed a trip — its line is read on the page.
 */
function isTileRemovalStory(outcome: ParliamentEnactOutcomeModel): boolean {
  return isTileRemovalRecord(outcome) && outcome.kind === 'tileRemoved';
}

/** A record this beat OWES a story for: the planet's move, a tile's removal, or the colony table's (Unity Budget). */
function isWorldStoryRecord(outcome: ParliamentEnactOutcomeModel): boolean {
  return isBoardRecord(outcome) || isColonyTrackRecord(outcome);
}

/**
 * DETECT (pure): the PLANET and COLONY-TABLE records this response added to
 * the live phase — present in `after`, absent from `before` (same
 * generation). A world record names no seat and the winner's step names the
 * winner, and EVERY viewer detects both (the planet moved for all of them). A
 * first view (no `before`) or a new generation adds nothing: a reload replays
 * nothing.
 */
export function detectNewWorldMoves(before: PlayerViewModel | undefined, after: PlayerViewModel): Array<ParliamentEnactOutcomeModel> {
  const phase = phaseOf(after);
  const was = sittingBaselineOf(before, after);
  if (phase === undefined || was === undefined || was.generation !== phase.generation) {
    return [];
  }
  // …and ANOTHER seat's tile of the law (PL-764): the viewer's own is behind its own door.
  const viewer = after.thisPlayer?.color;
  const story = (o: ParliamentEnactOutcomeModel) => isSeatTileRecord(o) ? o.player !== viewer : isWorldStoryRecord(o);
  const known = new Set((was.outcomes ?? []).filter(story).map(planetKey));
  return (phase.outcomes ?? []).filter((o) => story(o) && !known.has(planetKey(o)));
}

/** A new sitting drops whatever the old one still owed. */
export function enterWorldBeatSitting(key: string): void {
  if (parliamentWorldBeatState.sitting === key) {
    return;
  }
  parliamentWorldBeatState.sitting = key;
  parliamentWorldBeatState.owed = [];
  parliamentWorldBeatState.away = false;
  consoleParliamentUi.worldTripHoldsDoor = false;
  parliamentWorldBeatState.hosting = false;
  parliamentWorldBeatState.receipt = undefined;
  parliamentWorldBeatState.receiptShowing = false;
}

/**
 * SEED — called from the reward ledger's own seeder, in the SAME synchronous
 * block as the view apply. Reduced motion owes the PLANET nothing: the scales
 * have already snapped and the results' planet line is the whole reading. The
 * COLONY TABLE is still owed its show — the wave plays its short form there
 * (the markers arrive in order, without impulses): a table that changed on a
 * screen the player never saw would be a silent move.
 */
export function seedWorldMoveBeat(before: PlayerViewModel | undefined, after: PlayerViewModel): void {
  const fresh = detectNewWorldMoves(before, after);
  const wanted = consoleReducedMotionActive() ? fresh.filter(isColonyTrackRecord) : fresh;
  if (wanted.length === 0) {
    return;
  }
  // A TILE'S REMOVAL plays on the board THE MOMENT the response applies when
  // the board is already the screen (the chooser is standing on it for the
  // pick — the stack yielded; a viewer who parked the sitting to look at the
  // board): the shared removal scene lifts the tile in that very frame, so
  // the record owes no trip — a second yield would leave the frame for a
  // story already told and come straight back. Such a record goes to the
  // RECEIPT (the reward page reads its line when the sitting is back); a
  // removal arriving under a covered board is owed the trip like a scale.
  // …and so does ANOTHER SEAT'S TILE (PL-764): over a board in view the remote landing plays at once.
  const inPlace = wanted.filter((o) => (isTileRemovalStory(o) || isSeatTileRecord(o)) && !boardCovered());
  if (inPlace.length > 0) {
    const receipt = parliamentWorldBeatState.receipt;
    parliamentWorldBeatState.receipt = receipt !== undefined && receipt.sitting === parliamentWorldBeatState.sitting ?
      {sitting: receipt.sitting, moves: [...receipt.moves, ...inPlace]} :
      {sitting: parliamentWorldBeatState.sitting, moves: inPlace};
  }
  const owed = wanted.filter((o) => !inPlace.includes(o));
  if (owed.length > 0) {
    parliamentWorldBeatState.owed.push(...owed);
  }
}

/** Does this sitting still owe the board a world move — or the colonies screen the table's? */
export function worldMoveOwed(sitting: string): boolean {
  return parliamentWorldBeatState.sitting === sitting && parliamentWorldBeatState.owed.length > 0;
}

/** Does this sitting owe the board ANOTHER SEAT'S tile (PL-764)? — the trip that may go before the seat's own door. */
export function seatTileOwed(sitting: string): boolean {
  return parliamentWorldBeatState.sitting === sitting && parliamentWorldBeatState.owed.some(isSeatTileRecord);
}

/** Does this sitting still owe the COLONIES SCREEN the table's move (Unity Budget)? */
export function trackMoveOwed(sitting: string): boolean {
  return parliamentWorldBeatState.sitting === sitting && parliamentWorldBeatState.owed.some(isColonyTrackRecord);
}

/** Take the owed records `of` one family out of the list (the other family stays owed). */
function takeOwed(of: (outcome: ParliamentEnactOutcomeModel) => boolean): Array<ParliamentEnactOutcomeModel> {
  const taken = parliamentWorldBeatState.owed.filter(of);
  parliamentWorldBeatState.owed = parliamentWorldBeatState.owed.filter((o) => !of(o));
  return taken;
}

/** The reward page owes ONE read of the planet line (the frame is back from the board). */
export function worldReceiptOwed(sitting: string): boolean {
  return parliamentWorldBeatState.receipt?.sitting === sitting;
}

/** The section takes the receipt for THIS sitting (once). */
export function takeWorldReceipt(sitting: string): Array<ParliamentEnactOutcomeModel> | undefined {
  const receipt = parliamentWorldBeatState.receipt;
  if (receipt === undefined || receipt.sitting !== sitting) {
    return undefined;
  }
  parliamentWorldBeatState.receipt = undefined;
  return receipt.moves;
}

/** The board's story is being TOLD right now — the drain plays the scales, or a landing is told on the board in view
 *  (its wait for a calm coordinate space included — it holds no presentation, but it is the story's own time). */
function storyTelling(): boolean {
  return boardBeatParkState.draining || remoteLandingOnBoard();
}

async function waitForStoryQuiet(sitting: string): Promise<void> {
  const clock = flowClock();
  const started = clock.now();
  // Ceilings — scaled UP with a slower motion setting, never down (a fast setting does not shorten a slow frame). Both
  // are read on the wait's OWN clock (`own` below), never the wall's.
  const budget = motionCeilingMs(WORLD_STORY_MAX_MS);
  const hard = Math.max(budget, motionCeilingMs(WORLD_STORY_HARD_MAX_MS));
  let deadline = budget;
  let wait: CeilingWait | undefined;
  // THE WAIT's CLOCK RUNS ONLY WHILE THE BOARD COULD TELL THE STORY (`boardCoverWitness.boardWaitClock` — the law the
  // foreign tile's and the nomad's waits for the board already keep). The frame steps aside for the story, and the
  // PLAYER may then stand in a workspace of their own opened over it (the Colonies over the Parliament — the
  // autopilot's game 3, 2026-11-24). The board is off the screen for as long as they choose: nothing can be told and
  // nobody is lied to (every instrument outside the board reads the applied view), so that time is the PLAYER's and
  // the budget does not count it — the frame comes back when the story HAS been told. It used to run on the wall and
  // end there «planned» (CI's autopilot, browser game 790): a net firing on schedule, the frame back over a board whose
  // scales then glided under nobody's eyes. The ceiling stays for what it was written for: a board in view that the
  // story — or the game's own scenes keeping it — never lets fall quiet.
  const own = boardWaitClock(started);
  // WHOSE TIME a ceiling was is still read from what covered the board, look by look (`boardCoverWitness.ts`).
  const cover = watchBoardCover();
  /** Since when NOTHING has covered the board (`undefined` — something does), on the wait's own clock. */
  let clearSince: number | undefined;
  /** A cover that left the board ON the screen (the game's scenes, a reveal) stood on the wait's own clock — the time
   *  behind the player's own screen is not the wait's, so a workspace that stood there never counts against the story. */
  let everCoveredInView = false;
  /** The story was being told at the previous look — it was told until THIS look, and the budget counts from here. */
  let wasTelling = false;
  // WHAT ONE LOOK READS — when none of it moves, nothing can have changed for the wait.
  const facts = (): string => [boardBeatStoryOwed(), isRemotePlacementActive(), remoteLandingOwed(), storyTelling(),
    parliamentWorldBeatState.sitting === sitting, workspaceReturnsFromBoard('parliament')].map((on) => (on ? '1' : '0')).join('') +
    `|${boardCoverTerms().join('+')}`;
  // LOOKS OF THE KERNEL (the ceiling-poll worklist — `ceilingPollRatchet.spec`): it was a probe-tick poll. Each look now
  // waits for what it reads to MOVE (the park's, the remote stage's, the stack's and the cover's states — a frame-paced
  // `polledMs` re-read keeps any term computed outside Vue), bounded by what is left of the budget on the wait's own
  // clock — or, behind the player's own screen, by a long quiet look (that time is theirs, and carries no bound).
  for (;;) {
    // The drain is re-asked at every look: the shell drives it on the watchable rising edge, and this loop is the guard
    // for the edge that was already true when the frame stepped aside (a cover leaving is a look of its own below).
    drainBoardBeatsIfDue();
    // …and a TILE'S DEPARTURE (Water Export) is a story of the board too: the shared removal scene queues it under a
    // covered board and lifts the tile the moment the frame steps aside — the frame waits it out like a glide.
    // …as is ANOTHER SEAT'S LANDING (PL-764), owed from the moment it is QUEUED (a landing parked for the board is not
    // yet «active» — waiting only for the flight, the frame came straight back over a board still empty).
    if (!boardBeatStoryOwed() && !isRemotePlacementActive() && !remoteLandingOwed()) {
      wait?.met();
      return;
    }
    // …AND AN EVENT ENDS IT, never a clock, when the trip is over by another hand: the sitting is no longer this one, or
    // its frame no longer stands aside (the phase closed under it, a return door brought it back) — there is no frame
    // left to bring back, and a wait that no clock ends must not outlive what it waited FOR (the door it holds,
    // `worldTripHoldsDoor`, goes with it).
    if (parliamentWorldBeatState.sitting !== sitting || !workspaceReturnsFromBoard('parliament')) {
      wait?.end();
      return;
    }
    const now = clock.now();
    const covering = boardCoverTerms();
    const behind = covering.includes(BOARD_OFF_SCREEN_TERM);
    const stood = own.look(behind, now);
    // A story BEING TOLD restarts the budget (bounded by the hard ceiling): the wait counts from its last progress.
    const telling = storyTelling();
    if (telling || wasTelling) {
      deadline = Math.min(hard, Math.max(deadline, stood + budget));
    }
    wasTelling = telling;
    const held = cover.look(covering, now);
    clearSince = covering.length === 0 ? (clearSince ?? stood) : undefined;
    everCoveredInView ||= covering.length > 0 && !behind;
    if (stood >= deadline) {
      const verdict = cover.verdict(now);
      // A story on a board nothing covered IN THE WAIT's OWN TIME, or one that had its whole budget in PLAIN VIEW since
      // the cover left, and still did not fall quiet is the story's own defect.
      const inPlainView = clearSince !== undefined && (!everCoveredInView || stood - clearSince >= budget);
      wait?.update(inPlainView ? `in plain view for ${Math.round((stood - (clearSince ?? stood)) / 1000)} s` : verdict.detail);
      wait?.ceiling(inPlainView || verdict.planned === undefined ? undefined : `${verdict.planned} — the sitting goes on without the board's telling`,
        endedByBudget(budget, stood, {deadline, hard}));
      return;
    }
    // A wait that has to wait is a node of the wait graph; its ceiling ending it is said (`ceilingWait.ts`).
    wait ??= beginCeilingWait({
      id: 'parliament-world:story-quiet', owner: 'parliamentWorldBeat', what: 'the board story quiet', maxMs: hard,
      detail: `${budget} ms past the story's last progress`,
    });
    wait.update(held);
    // While the board is behind the player's own screen the node waits on the PLAYER and carries no bound.
    wait.heldByPlayer(behind ? 'the board back from behind their own screen' : undefined);
    const seen = facts();
    const look = await consoleSessionScope().wait(until('the board story quiet — or what it stands on moved', () => facts() !== seen,
      {polledMs: STORY_QUIET_REREAD_MS}),
    {bound: {ms: behind ? STORY_QUIET_PLAYERS_LOOK_MS : Math.max(1, deadline - stood), quiet: 'said by the ceiling line'}});
    if (look.status === 'cancelled' || look.status === 'cycle') {
      wait.end();
      return;
    }
  }
}

/** The re-read of what the story's wait stands on, for a term computed outside Vue — a frame. */
const STORY_QUIET_REREAD_MS = 16;
/** Behind the player's own screen the wait looks again this often (their time carries no bound). */
const STORY_QUIET_PLAYERS_LOOK_MS = 30_000;

/**
 * RUN — the reward stage hands the screen to the board, the park tells the
 * planet's story, and the frame comes back owing one read. Resolves once the
 * sitting is back (so the caller's walk can stop there and be re-queued by the
 * section's own mount).
 *
 * Returns `false` when there was nothing to do, or when the stack refused to
 * yield (no root, a root that does not step aside): the records are then
 * marked shown all the same — the scales have moved and the results' planet
 * line still states it. A beat that cannot play is never a beat that repeats.
 */
export async function runWorldMoveBeat(sitting: string, opts: {
  /**
   * THE BOARD STILL HAS THIS SEAT'S BUSINESS once the story is quiet — the
   * placement the winner's step set off (the ocean of 0 °C, Mohole Contest):
   * the frame then stays aside, and the placement's own end brings it back
   * (`resumeYieldedStackOverQuietBoard`), the receipt read then. Asked at the
   * end of the story, never at its start.
   */
  boardBusy?: () => boolean;
} = {}): Promise<boolean> {
  if (!worldMoveOwed(sitting)) {
    return false;
  }
  const moves = takeOwed(isBoardRecord);
  // ANOTHER SEAT'S TILE that has ALREADY LANDED (nothing of the remote stage is owed — the board was in view when it
  // came) owes no trip: the player watched it land; a yield now would be a blink of the board and straight back.
  const story = moves.filter((o) => !isSeatTileRecord(o) || remoteLandingOwed());
  // …and a PLANET story the park no longer holds (the scales already tell the truth on the board — a sitting that came
  // up past its own net, a reload) owes no trip either: the yield would be a blink of the board and straight back,
  // with the section caught mid-leave. Its line is still read on the results.
  // (`boardBeatStoryOwed` — the RAW debt: this beat is the one that takes the board for it; a story parked under the
  // sitting's own frame is exactly what the trip is for.)
  if (story.length === 0 || (story.every(isPlanetRecord) && boardBeatParkLive() && !boardBeatStoryOwed())) {
    return false;
  }
  if (!yieldStackToBoard()) {
    return false;
  }
  parliamentWorldBeatState.away = true;
  // The seat's own tile waits behind its door while the frame is away (PL-764): the section that holds it is unmounted.
  consoleParliamentUi.worldTripHoldsDoor = true;
  let resumed = false;
  try {
    await waitForStoryQuiet(sitting);
  } finally {
    parliamentWorldBeatState.away = false;
    if (stackYieldedToBoard() && opts.boardBusy?.() !== true) {
      resumeStackFromBoard();
      resumed = true;
    }
    if (resumed) {
      handDoorBackOnceStageStands();
    } else {
      // The frame stays aside (the seat's business is on the board): the door is the board's now.
      consoleParliamentUi.worldTripHoldsDoor = false;
    }
    parliamentWorldBeatState.receipt = {sitting, moves};
  }
  return true;
}

/**
 * THE DOOR GOES BACK TO THE STAGE (PL-764): the frame is back, and the seat's own tile is held until the returning stage
 * STANDS (the section's own watcher hands it over on that edge); a stage that never stands lets go on a bounded net —
 * a placement held behind a door with no stage would be a prompt with no surface.
 *
 * BOUND TO ITS EVENT (the wall-poll worklist — `ceilingPollRatchet.spec`, game 3097's own road): it was a probe-tick
 * poll on the wall clock that let go in silence. It is ONE row of the session's wait table on the stage's own edge
 * (`until` — both terms are fields of the reactive `consoleParliamentUi`), bounded by a motion ceiling on the kernel's
 * clock, and a net that fires is said (`parliament-world:door-return`).
 */
function handDoorBackOnceStageStands(): void {
  if (!consoleParliamentUi.worldTripHoldsDoor) {
    return;
  }
  const maxMs = motionCeilingMs(WORLD_DOOR_RETURN_MAX_MS);
  const node = beginCeilingWait({
    id: 'parliament-world:door-return', owner: 'parliamentWorldBeat', what: 'the returning sitting\'s stage standing', maxMs,
    detail: 'the seat\'s own tile held behind the door the world trip took',
  });
  void consoleSessionScope().wait(
    until('the returning stage stands — or the door let go', () => consoleParliamentUi.stageStanding || !consoleParliamentUi.worldTripHoldsDoor),
    {bound: {ms: maxMs, quiet: 'said by the ceiling line'}},
  ).then((result) => {
    if (result.status === 'met') {
      if (consoleParliamentUi.stageStanding) {
        node.met();
      } else {
        node.end(); // somebody else let the door go — nothing waits any more
      }
    } else if (result.status === 'bound') {
      node.ceiling();
    } else {
      node.end(); // the session ended under it: its reset takes the door, nothing is said
      return;
    }
    consoleParliamentUi.worldTripHoldsDoor = false;
  });
}

/**
 * THE SHOW STEP'S DOOR: the colonies frame pushed onto the Parliament by the
 * RECORD (no question asked), exactly as `openColoniesForPrompt` pushes it for
 * the winner's build — the host's phase is past its commit, the frame carries
 * no subject (the sitting's is the crumb's), its stage names the step, and it
 * serves nothing. The stack's registry (`frameSteps.colonies: 'embed'`) puts
 * it INTO the sitting's stage zone; the section's field opens for it through
 * `stepFrameNested` (the `hosting` term of `sittingFieldOf`).
 */
function openColoniesShowStep(): boolean {
  const depth = workspaceFrameIndex('parliament');
  if (depth === -1 || depth !== workspaceStackState.frames.length - 1) {
    return false;
  }
  setWorkspaceFramePhase('parliament', 'committed');
  pushWorkspaceFrame({
    kind: 'colonies', subject: '', stage: 'Colonies', phase: 'committed', serves: [],
    // A visit the LAW made: it leaves by the beat's own hand, never by a prompt's demand being met.
    anchor: {type: 'always'},
  });
  return true;
}

/** …and its own way out: the frame the show pushed pops, if it still stands on the Parliament. */
function closeColoniesShowStep(): void {
  const depth = workspaceFrameIndex('colonies');
  if (depth === -1 || depth !== workspaceStackState.frames.length - 1 || workspaceFrameHost('colonies') !== 'parliament') {
    return;
  }
  leaveWorkspace();
  consoleParliamentUi.stepFrameLeftAt = pageNow();
}

/**
 * RUN — the reward stage HOSTS the colonies screen, the wave rolls over every
 * track, the frame leaves by itself and the reward page owes one read of the
 * colonies line. Resolves once the frame is down (the section reads the
 * departure through `stepFrameNested` and re-queues its walk).
 *
 * Returns `false` when there was nothing to do. A show that cannot stand (the
 * Parliament is not the top frame, the record names no tile) is marked shown
 * all the same: every hold is released and the line still states the move —
 * a beat that cannot play is never a beat that repeats.
 */
export async function runTrackMoveBeat(sitting: string): Promise<boolean> {
  if (!trackMoveOwed(sitting)) {
    return false;
  }
  const moves = takeOwed(isColonyTrackRecord);
  const tiles = moves.flatMap((o) => o.tracks ?? []);
  const read = () => {
    parliamentWorldBeatState.receiptShowing = true;
  };
  if (tiles.length === 0) {
    // A table with no tile in play: nothing to show — the line names the skip.
    read();
    return true;
  }
  // HOLD every tile where it STOOD; the model already carries the after position.
  holdColonyTracks(tiles.map((tile) => ({colony: tile.colony, position: tile.before})));
  if (!openColoniesShowStep()) {
    releaseColonyTracks();
    read();
    return true;
  }
  parliamentWorldBeatState.hosting = true;
  try {
    await requestColonyTrackWave(tiles.map((tile) => ({colony: tile.colony, before: tile.before, after: tile.after})));
  } finally {
    releaseColonyTracks();
    parliamentWorldBeatState.hosting = false;
    read();
    closeColoniesShowStep();
  }
  return true;
}

// THE LANDING'S BOARD WAIT IS KEPT while the sitting owes the board another seat's tile (PL-764): the sitting will
// step aside for it on its reward page — the walk, not a stall (bounded by the remote stage's own hard limit). Once
// AWAY the sitting has kept that promise: a workspace standing over the board then is the PLAYER's own screen, and the
// landing waits behind it on the board's clock (`remoteLandingBehindScreen`) — exactly as the trip itself does
// (`waitForStoryQuiet`); kept on the sitting's clock it ran out under the player's reading and flew no flight.
registerRemoteBoardWaitKeeper(() => parliamentWorldBeatState.owed.some(isSeatTileRecord) ||
  (parliamentWorldBeatState.away && !boardCoverTerms().includes(BOARD_OFF_SCREEN_TERM)));

export function resetParliamentWorldBeat(): void {
  consoleParliamentUi.worldTripHoldsDoor = false;
  parliamentWorldBeatState.sitting = '';
  parliamentWorldBeatState.owed = [];
  parliamentWorldBeatState.away = false;
  parliamentWorldBeatState.hosting = false;
  parliamentWorldBeatState.receipt = undefined;
  parliamentWorldBeatState.receiptShowing = false;
}
