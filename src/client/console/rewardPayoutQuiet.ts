/*
 * REWARD PAYOUT QUIET — the ONE answer to "is a resource payout still owning
 * the screen?", for scenes that must sequence themselves AFTER the resource
 * half of a reward (console-native only).
 *
 * One placement routinely produces BOTH a card and resources (a Terra
 * Cimmeria Nova volcanic cell prints STEEL + DRAW_CARD; an Ares neighbour
 * pays adjacency while the cell's own card cover is lifting). The card and
 * the chips may FLY in parallel — but the covering surfaces of the card's
 * story (the fullscreen viewer, the reveal frame) may only open once every
 * visible resource flight has landed and been absorbed. That ordering is a
 * COORDINATION fact, not a timing guess, so it is answered here from the
 * payout systems' own live state:
 *
 *   · tilePlacementHolding()     — the landing + reward beats of an OWN
 *                                  placement (printed / ocean / Ares payouts);
 *   · nomadMoveHolding()         — the camp hop + its reward/restore beats;
 *   · isResourceTransferActive() — chips in the air, absorb tails included
 *                                  (whoever launched them).
 *
 * The wait helpers ride the kernel's waits, never bare rAF (a quiet screen is
 * exactly the state they wait in), are BOUNDED, and exit the moment the
 * caller's own scene dies — a payout stall can gate a beat, never a session.
 *
 * THE SECOND CONSUMER CLASS — AUTOMATIC WORKSPACE TRANSITIONS. A transition
 * nobody pressed for (the endgame auto-open on Phase.END, a yielded stack
 * returning when the placement prompt resolves) used to fire on the raw
 * server edge — which lands BEFORE the board's post-commit half (the tile
 * hero, the reward wave, the cell's card-bonus lift, a remote landing), so
 * the workspace stood up UNDER a still-flying board scene (the flight
 * layers live at z 11620–11670, the whole workspace band at 11480–11560).
 * `boardSceneSettling()` / `waitBoardSceneQuiet()` are that gate: the WHOLE
 * board story, own and remote alike. Deliberately ANIMATION FLAGS ONLY —
 * every term is self-bounded by its owning module's safety ceiling, so the
 * wait can never hang on a prompt or a player-paced surface; the shared cap
 * is the net under the net.
 *
 * Import direction (load-bearing): this module sits ABOVE the payout systems
 * (it imports them). The board-card-bonus CONTROLLER must never import this
 * (consoleTilePlacement imports the controller for its pace decision — a
 * cycle); the LAYER is the consumer.
 */

import {beginCeilingWait, CeilingWait, endedByBudget} from '@/client/console/waitGraph/ceilingWait';
import {until} from '@/client/console/kernel/flowScope';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {flowClock} from '@/client/console/kernel/flowClock';
import {boardSceneMemberBusy} from '@/client/console/boardSceneMembers';
import {boardBeatStoryPending} from '@/client/console/boardBeatPark';
import {planetFocusSettling, planetFocusStoryReady} from '@/client/console/planetFocus';
import {
  isResourceTransferActive, resourceTransferState,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {
  tilePlacementHolding, tilePlacementRewardsSettling, tilePlacementState,
} from '@/client/console/tilePlacement/consoleTilePlacement';
// (Another seat's landing is a scene of the FIELD for its whole telling on a board in view — its wait for a calm
// coordinate space included, which holds no presentation: `remoteLandingOnBoard`, never the hold's own predicate.)
import {isRemotePlacementActive, remoteLandingOnBoard} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {nomadMoveHolding, isRemoteNomadMoveActive} from '@/client/console/nomads/consoleNomadMove';
import {boardCardBonusState, isBoardCardBonusActive} from '@/client/console/boardCardBonus/consoleBoardCardBonus';

/**
 * The bounded ceiling of one quiet-wait. Well above any real payout chain
 * (three beats × flight budget + breaths ≈ 4 s; every beat carries its own
 * shorter safety), well below the card scene's 15 s whole-scene backstop —
 * a stalled payout costs a beat of the card's story, never the scene.
 */
export const REWARD_QUIET_MAX_WAIT_MS = 8000;

/**
 * A reward payout still owns the screen: a placement/move hero is mid-beat,
 * or resource chips are visibly in the air. Every term is module-reactive,
 * so a computed reading this re-evaluates as the payouts progress.
 */
export function rewardPayoutSettling(): boolean {
  return tilePlacementHolding() || nomadMoveHolding() || isResourceTransferActive();
}

/**
 * Resource chips of the CURRENT payout are flying or still owed — the
 * narrow "is the card actually concurrent with resources?" question (the
 * broad predicate above is also true through a plain landing with no
 * rewards, which must not slow a card that flies alone).
 */
export function concurrentResourcePayout(): boolean {
  return tilePlacementRewardsSettling() || isResourceTransferActive();
}

/**
 * The WHOLE BOARD SCENE is settling — every animation whose visual story
 * belongs to the MARS BOARD, own and remote alike: the payout chain above,
 * a landed tile's rewards still owed (`tilePlacementRewardsSettling` covers
 * the pending-Ares/ocean window past the hero's own phases), another
 * player's tile or nomad hop presenting, and the placed cell's card-bonus
 * lift. The AUTOMATIC-transition gate (see the header): a workspace that
 * opens with no press behind it waits this out, so the board finishes its
 * own story on a board the player can see.
 *
 * NOT here, deliberately: prompts, reveals and hand intake (player-paced —
 * an automatic transition must never wait on the player), planet focus (a
 * camera mode INSIDE `.con-main`, under every workspace by construction),
 * and the workspace-sourced flight scenes (played hero, patent sale, colony
 * flows — their story is a panel's, not the board's).
 */
export function boardSceneSettling(): boolean {
  return fieldScenesSettling() ||
    // The CAMERA in motion (planet-focus enter/exit + the arcs' return
    // beat — deliberately not `active`, a fully-grown stage is stable and
    // hosts the placement's own scenes). Added with the one-owner merge:
    // a drain, a yielded return or the endgame open starting mid-exit
    // played its story against a board still travelling.
    planetFocusSettling();
}

/**
 * THE SCALE STORY'S OWN scene gate (the tile language, W6): `boardSceneSettling` with the camera term narrowed to «the
 * instruments cannot be read yet» — the park's drain starts WITH the pullback (`planetFocusStoryReady`), never after the
 * landing's whole tail. Every other automatic transition keeps the full gate.
 */
export function scaleStorySceneSettling(): boolean {
  return fieldScenesSettling() || (planetFocusSettling() && !planetFocusStoryReady());
}

/**
 * WHICH of the scale story's scenes is settling — the gate's word for the park's window (`gatedBy`): a drain that
 * stood behind «scene-settling» for a whole window could not say behind WHICH scene (the box's whole games,
 * 2026-11-24 — game 143). Empty when `scaleStorySceneSettling()` is false.
 */
export function scaleStorySceneSettlingBy(): Array<string> {
  return [
    ...(tilePlacementHolding() ? ['tile-placement'] : []),
    ...(nomadMoveHolding() ? ['nomad-move'] : []),
    ...(isResourceTransferActive() ? ['resource-transfer'] : []),
    ...(tilePlacementRewardsSettling() ? ['tile-rewards'] : []),
    ...(remoteLandingOnBoard() ? ['remote-placement'] : []),
    ...(isRemoteNomadMoveActive() ? ['remote-nomad'] : []),
    ...(isBoardCardBonusActive() ? ['card-bonus'] : []),
    ...(boardSceneMemberBusy() ? ['scene-member'] : []),
    ...(planetFocusSettling() && !planetFocusStoryReady() ? ['camera'] : []),
  ];
}

/** What plays ON the field (the payouts, the landings, the bonus lift, the registered members) — the camera apart. */
function fieldScenesSettling(): boolean {
  return rewardPayoutSettling() ||
    tilePlacementRewardsSettling() ||
    remoteLandingOnBoard() ||
    isRemoteNomadMoveActive() ||
    isBoardCardBonusActive() ||
    boardSceneMemberBusy();
}

/**
 * The board scene is settling OR a SCALE STORY is still owed/playing
 * (`boardBeatPark`). The AUTOMATIC-TRANSITION gate of the reconciliation
 * rework: a yielded stack's return and the endgame auto-open wait this out,
 * so the held scales tell their story on the board the player is looking at
 * — instead of the workspace re-covering the board one beat before the
 * glide (the reported «вышел из зума — анимации шкал потерялись»).
 * DELIBERATELY NOT used by the drain trigger itself (self-wait) and never a
 * term of the watchable probe (reactivity cycle — the probe feeds
 * `boardBeatParksReveal`).
 */
export function boardStorySettling(): boolean {
  return boardSceneSettling() || boardBeatStoryPending();
}

/**
 * Who waits for the quiet — named on the wait graph's node and on its ceiling line. With `progress` (a reading of what
 * the awaited scenes are DOING) the cap counts from their last change, bounded by `ceilingMs` from the start — a story
 * still moving is never cut short by a clock that started before it did (FLAKE ZERO Ф4, class N).
 */
export type QuietWaitOpts = {
  maxMs?: number, alive?: () => boolean, who?: string, progress?: () => string, ceilingMs?: number,
  /**
   * WHO KEEPS THE CONSOLE FROM BEING QUIET: a phrase while it is the PLAYER (a reveal they have not taken, a board they
   * keep covered by a screen of their own), `undefined` while it is the console's own story. THE WAIT's CLOCK RUNS ONLY
   * WHILE IT IS NOT THE PLAYER's (the landing law — `boardCoverWitness.boardWaitClock`): behind the player's own screen
   * the story waits for its stage however long, the node waits on the player, and no ceiling is said over a player
   * reading their hand (the sixth count's game 1644: the city's payout waited fifteen seconds for the scales' story
   * under a section and a workspace, and its ceiling was filed «planned»). Back on its clock, a ceiling is a story that
   * never came on a board the player could see — the defect it exists to name.
   */
  heldByPlayer?: () => string | undefined,
  /**
   * WHAT STANDS IN THE WAY RIGHT NOW, in the caller's own words — kept on the wait's node, so a ceiling line names it
   * (a line that says only «the console quiet did not come» sends its reader to reproduce it).
   */
  whyNot?: () => string,
};

/**
 * WHAT THE BOARD'S STORY IS DOING RIGHT NOW — every term of `boardStorySettling` and the phases of the field's own
 * scenes. A change is the story still being told (a landing reached its rewards, the camera's exit began, the scales'
 * drain started): a quiet-wait over it re-arms its cap on it.
 */
export function boardStoryProgress(): string {
  return [
    rewardPayoutSettling(), tilePlacementRewardsSettling(), remoteLandingOnBoard(), isRemoteNomadMoveActive(),
    isBoardCardBonusActive(), boardSceneMemberBusy(), planetFocusSettling(), planetFocusStoryReady(), boardBeatStoryPending(),
  ].map((on) => (on ? '1' : '0')).join('') + `|${tilePlacementState.phase}|${boardCardBonusState.phase}`;
}

/**
 * The shared bounded quiet-wait loop (see the public wrappers). A wait that has to wait at all is a node of the wait
 * graph for its life, and one the CEILING ends rather than the quiet is said once (`[wait-graph] ceiling …`) — a quiet
 * that never comes is a story that never ends, a defect upstream (`ceilingWait.ts`).
 */
async function waitQuiet(settling: () => boolean, what: string, opts?: QuietWaitOpts): Promise<void> {
  const cap = opts?.maxMs ?? REWARD_QUIET_MAX_WAIT_MS;
  const alive = opts?.alive ?? (() => true);
  const clock = flowClock();
  const started = clock.now();
  const hardMs = Math.max(cap, opts?.progress !== undefined ? opts.ceilingMs ?? cap : cap);
  let hard = started + hardMs;
  let deadline = started + cap;
  let seen = opts?.progress?.();
  let node: CeilingWait | undefined;
  /** Since when the wait is the PLAYER's (`heldByPlayer`) — its clock stands still from then. */
  let playersSince: number | undefined;
  const players = (): string | undefined => opts?.heldByPlayer?.();
  // ROWS OF THE SESSION's WAIT TABLE (the wall-poll worklist — `ceilingPollRatchet.spec`): it was a probe-tick poll on
  // a deadline of its own. Each look now waits on the kernel for what it reads to move — the caller still wanting it,
  // the quiet, the player's hold, the story's progress (the callers' terms are reactive states; a frame-paced
  // `polledMs` re-read keeps any that is not) — bounded by what is left of its budget, or, while the wait is the
  // player's, by a long quiet look of its own (the player's time carries no bound — the node waits on the player).
  for (;;) {
    if (!alive()) {
      node?.end();
      return;
    }
    if (!settling()) {
      node?.met();
      return;
    }
    const now = clock.now();
    // THE PLAYER's TIME stops the clock (see `heldByPlayer`): the deadline and the ceiling move on by it.
    const held = players();
    if (held !== undefined) {
      playersSince ??= now;
      node ??= beginCeilingWait({id: `quiet:${opts?.who ?? 'unnamed'}`, owner: opts?.who ?? 'rewardPayoutQuiet', what, maxMs: hard - started});
      node.heldByPlayer(held, now);
      const look = await consoleSessionScope().wait(until(`${what} — or the player's hold let go`,
        () => !alive() || !settling() || players() === undefined, {polledMs: QUIET_REREAD_MS}),
      {bound: {ms: QUIET_PLAYERS_LOOK_MS, quiet: 'the player\'s own time — the wait looks again'}});
      if (look.status === 'cancelled' || look.status === 'cycle') {
        node.end();
        return;
      }
      continue;
    }
    if (playersSince !== undefined) {
      deadline += now - playersSince;
      hard += now - playersSince;
      playersSince = undefined;
      node?.heldByPlayer(undefined, now);
    }
    const mark = opts?.progress?.();
    if (mark !== seen) {
      seen = mark;
      deadline = Math.min(hard, Math.max(deadline, now + cap));
    }
    if (now >= deadline) {
      // (The player's time moved `hard` on with it, so what `hard` still has left is what the wait itself has not stood.)
      node?.ceiling(undefined, endedByBudget(cap, hardMs - (hard - now), {deadline, hard}));
      return;
    }
    node ??= beginCeilingWait({id: `quiet:${opts?.who ?? 'unnamed'}`, owner: opts?.who ?? 'rewardPayoutQuiet', what, maxMs: hard - started});
    if (opts?.whyNot !== undefined) {
      node.update(opts.whyNot().replace(/[()]/g, '').slice(0, 420));
    }
    const step = seen;
    const look = await consoleSessionScope().wait(until(`${what} — or its story's next step`,
      () => !alive() || !settling() || players() !== undefined || opts?.progress?.() !== step, {polledMs: QUIET_REREAD_MS}),
    {bound: {ms: deadline - now, quiet: 'said by the ceiling line'}});
    if (look.status === 'cancelled' || look.status === 'cycle') {
      node.end();
      return;
    }
  }
}

/** The re-read of a caller's quiet, for a term computed outside Vue — a frame, the old look's cadence. */
const QUIET_REREAD_MS = 16;
/** While the wait is the player's, it looks again this often (no bound is said over the player's time). */
const QUIET_PLAYERS_LOOK_MS = 30_000;

/**
 * Resolve once the payout is QUIET (nothing settling), the caller's scene
 * died (`alive` false — an abort must never be held on a foreign payout),
 * or the bounded ceiling passed. Resolves synchronously-soon when already
 * quiet; never rejects.
 */
export function waitRewardPayoutQuiet(opts?: QuietWaitOpts): Promise<void> {
  return waitQuiet(rewardPayoutSettling, 'the reward payout quiet', opts);
}

/**
 * Resolve once the whole BOARD scene is quiet (`boardSceneSettling` false),
 * the caller's reason died (`alive` false — a superseded transition must
 * never be held on a foreign scene), or the bounded ceiling passed. Same
 * contract as `waitRewardPayoutQuiet`; never rejects.
 */
export function waitBoardSceneQuiet(opts?: QuietWaitOpts): Promise<void> {
  return waitQuiet(boardSceneSettling, 'the board scene quiet', opts);
}

/** `waitBoardSceneQuiet` + the owed scale story (see `boardStorySettling`). */
export function waitBoardStoryQuiet(opts?: QuietWaitOpts): Promise<void> {
  return waitQuiet(boardStorySettling, 'the board story quiet', opts);
}

/**
 * The generic bounded quiet-wait over a CALLER-OWNED predicate — same
 * kernel/cap/alive contract as the fixed wrappers. For gates that
 * compose module facts with component-local signals (the shell's drain
 * trigger folds the reveal/card-arrival admission signals in).
 */
export function waitConsoleQuiet(
  settling: () => boolean, opts?: QuietWaitOpts): Promise<void> {
  return waitQuiet(settling, 'the console quiet', opts);
}

/*
 * READ-ONLY e2e / diagnostics probe (the `__foregroundDiag` idiom): the whole
 * card↔payout coordination seam in one snapshot — every settling term plus
 * the card-bonus scene's own gate state. «The viewer opened over a flying
 * chip» / «the cover never left the cell» is exactly the question this
 * answers; never used by product code.
 */
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__rewardPayoutDiag = () => ({
    settling: rewardPayoutSettling(),
    boardScene: boardSceneSettling(),
    remoteTile: isRemotePlacementActive(),
    remoteNomad: isRemoteNomadMoveActive(),
    boardBonusActive: isBoardCardBonusActive(),
    tileHolding: tilePlacementHolding(),
    tilePhase: tilePlacementState.phase,
    tileRewards: tilePlacementRewardsSettling(),
    nomadHolding: nomadMoveHolding(),
    transfers: isResourceTransferActive(),
    flights: resourceTransferState.flights.length,
    runActive: resourceTransferState.runActive,
    scene: {
      active: boardCardBonusState.active,
      phase: boardCardBonusState.phase,
      staged: boardCardBonusState.stagedEventId,
      count: boardCardBonusState.stagedCount,
      zoomReady: boardCardBonusState.zoomEntryReady,
    },
  });
}
