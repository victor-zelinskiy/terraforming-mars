/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE WAIT GRAPH's SOURCES BY CONSTRUCTION (Э4 — docs/claude/console/wait-graph.md): the registries every presentation
 * wait already goes through enter the graph on their own — a new hold, a new ledger story, the board-beat park are
 * nodes the moment they stand, with their since, their bound and their owner's door. Nobody has to remember to declare
 * them: a mechanism that registers with its registry is in the graph.
 *
 *  - `hold:<label>`   — every animation hold (supplier or manual): its ceiling is its bound, its `expire` its door;
 *  - `story:<id>`     — every owed presentation-ledger story: its due is its bound, its degrade its door;
 *  - `park:board-beat` — the board-beat park: it waits for a board the player can see — the frame covering it (an edge
 *                        to that frame's surface when the frame stands past its commit), its ledger story's due its bound.
 *
 * Registered at import (the shell imports this module once). Doors: `hold-expire`, `story-degrade`, `park-release`.
 */
import {activeAnimationHoldWaits, expireAnimationHoldNow} from '@/client/components/presentation/animationHold';
import {degradePresentationStory, presentationLedgerSnapshot} from '@/client/console/presentationLedger';
import {BOARD_BEAT_PARK_SAFETY_MS, boardBeatParkHolds, releaseBoardBeatPark} from '@/client/console/boardBeatPark';
import {workspaceStackTop} from '@/client/console/consoleWorkspaceStack';
import {surfacePhaseOf} from '@/client/console/workspaceBeatStall';
import {isCommitted, WorkspacePhase} from '@/client/console/consoleWorkspaceFlow';
import {registerWaitRecovery, registerWaitSource, WaitNodeInput} from '@/client/console/waitGraph/waitGraph';
import {WaitTarget} from '@/client/console/waitGraph/waitGraphModel';
import {pageNow} from '@/client/console/kernel/flowClock';
import {playersOwnScreen} from '@/client/console/resourceTransfer/consoleResourceTransfer';

/** The holds standing now — one node each, keyed by label. */
export function holdWaitNodes(): Array<WaitNodeInput> {
  const now = pageNow();
  return activeAnimationHoldWaits().map((h) => ({
    id: `hold:${h.label}`, family: 'hold' as const, owner: `hold:${h.label}`,
    since: Math.min(h.since, now),
    // What it waits for: a motion — a VISIBLE one when it blocks the player (a page standing still then proves it is not
    // playing — `motionWitness.ts`); a hold that says so waits for the player / the server TOO: it is dead only when that
    // cannot come AND nothing plays (the hydro marker plays its lock AFTER the answer came — `server` alone cut it at 3 s).
    // (…and a hold that says it stands on the player RIGHT NOW — `heldForPlayer`, the dynamic declaration: the scales' story
    // behind the transport's alert, CI's autopilot games 157005 / 157014 — waits for the player too, by its own word.)
    targets: [
      ...(h.waitsFor === 'player' || h.playersNow !== undefined ? [{kind: 'player', what: h.playersNow ?? h.label}] :
        h.waitsFor === 'server' ? [{kind: 'server', what: h.label}] : []),
      {kind: 'motion', what: h.label, ...(h.scope === 'blocking' ? {witnessed: true} : {})},
    ] as Array<WaitTarget>,
    boundMs: h.maxHoldMs, recovery: 'hold-expire', detail: h.scope,
  }));
}

/** The ledger stories owed now — one node each. */
export function storyWaitNodes(): Array<WaitNodeInput> {
  const covered = boardBeatParkHolds() ? workspaceStackTop() : undefined;
  return presentationLedgerSnapshot().stories.map((st) => ({
    id: `story:${st.id}`, family: 'story' as const, owner: 'presentationLedger',
    // (A story that waits on somebody else's time — the board's under a screen of the player's — stands on the PLAYER;
    // one that says the time is a MOTION of the game's — «Фора»'s payout behind the played card's own scene, issue
    // #161 — stands on that motion: a flight, never a press the screen must take.)
    // (Its age and bound are the ledger's own, read in one look — the telling's grace included: a story finishing
    //  lawfully past its due is not overdue here either.)
    // (The BOARD's story under a workspace waits for that workspace to leave, as its park does: said a motion, it was a flight in the air for every judge, and
    //  a screen that held it and waited for it in turn stood its whole thirty seconds unnamed.)
    since: st.sinceMs, targets: [st.id === 'board-beat-park' && st.waitsOn === undefined && covered !== undefined ? boardParkTarget(covered) :
      st.waitsOn === undefined ? {kind: 'motion', what: st.why || st.id} :
        st.waitsFor === 'motion' ? {kind: 'motion', what: st.waitsOn} : {kind: 'player', what: st.waitsOn}] as Array<WaitTarget>,
    boundMs: st.boundMs, recovery: 'story-degrade',
  }));
}

/**
 * What covers the board from its parked beat. The frame past its commit / in a beat is a node of the shell's source (`surface:<kind>`); a frame the player is
 * browsing leaves when the player does. (The phase is the one it REALLY stands in — `surfacePhaseOf`: the card actions' record says «browse» all flow long.)
 */
function boardParkTarget(top: {kind: string, phase: WorkspacePhase}): WaitTarget {
  const phase = surfacePhaseOf(top.kind) ?? top.phase;
  return isCommitted(phase) ? {kind: 'node', id: `surface:${top.kind}`} : {kind: 'player', what: `leave «${top.kind}» for the board`};
}

/** The board-beat park — waiting for the board the covering frame hides. */
export function parkWaitNodes(): Array<WaitNodeInput> {
  if (!boardBeatParkHolds()) {
    return [];
  }
  const top = workspaceStackTop();
  // (No frame — the board is only settling, unless a screen of the player's that is no frame stands over it: the played cards, opened with the opening set
  // aside. Said a motion of the game's, their reading was thirty seconds of a board that would not come — #562.)
  const look = playersOwnScreen();
  const targets: Array<WaitTarget> = [top !== undefined ? boardParkTarget(top) :
    look !== undefined ? {kind: 'player', what: `leave «${look}» for the board`} : {kind: 'motion', what: 'the board becomes watchable'}];
  // THE STORY WAITS FOR A BOARD OUT OF THE PLAYER's VIEW (`OwedStory.waitsOn` — the ledger's own word): the wait is the
  // player's then, and it has no bound of the wall's — the debt does not age behind a screen they chose to look at.
  // In view, or behind a cover of the game's, the park's bound is the node's as before.
  //
  // A BOUND HAS ONE BOOK (FREEZE ZERO — the box's game 3062: «overdue park:board-beat — standing 34 s» while the
  // ledger had counted nine of its thirty). The park's bound is its ledger story's due, counted on the ledger's own
  // clock — the OWED age, which does not run while the story waits on the player — so the node says that age as its
  // `since` and that due as its bound. It used to restate the bound here as a copy of the park's constant and leave
  // `since` to the registry's first sighting: the half-minute the player spent in the hand was charged to the bound
  // the moment the board came back under an aim. It reads the age the ledger READ (one look at the clock) and the bound
  // the ledger KEEPS — the telling's grace included (a drain at its own gate is given ten more seconds there, and the
  // graph filed it overdue over a story being lawfully finished); and since the ledger restarts the park's clock at
  // the values' release, the node follows it there too. Before the ledger holds the story (a seed's first tick) the
  // registry's own rule bounds it: the park's constant, from the park, never a copy.
  const story = presentationLedgerSnapshot().stories.find((s) => s.id === 'board-beat-park');
  if (story?.waitsOn !== undefined) {
    return [{id: 'park:board-beat', family: 'park', owner: 'boardBeatPark', since: story.sinceMs, targets: [{kind: 'player', what: story.waitsOn}], recovery: 'park-release'}];
  }
  // (…and an overdue one SAYS WHAT STOOD — the story's own diagnosis, or that the ledger holds none: the line named only
  //  itself, and its reader had the game to replay — #149.)
  if (story !== undefined) {
    return [{id: 'park:board-beat', family: 'park', owner: 'boardBeatPark', since: story.sinceMs, targets, boundMs: story.boundMs, recovery: 'park-release', detail: story.why}];
  }
  // (Under a screen of the player's own the park has let its story go, and keeps the board's beats for their return: the wait is theirs, and as
  // long as they like — thirty seconds of a hand being read were an overdue motion, the pilot's game 600303.)
  if (targets[0].kind === 'player' && look !== undefined) {
    return [{id: 'park:board-beat', family: 'park', owner: 'boardBeatPark', targets, recovery: 'park-release', detail: 'the board waits for the player to come back'}];
  }
  return [{id: 'park:board-beat', family: 'park', owner: 'boardBeatPark', targets, boundMs: BOARD_BEAT_PARK_SAFETY_MS, recovery: 'park-release', detail: 'no story of it in the ledger'}];
}

/** Register the construction sources and their doors (idempotent by name). Returns the unregisters. */
export function registerConstructionWaitSources(): Array<() => void> {
  return [
    registerWaitSource('holds', holdWaitNodes),
    registerWaitSource('stories', storyWaitNodes),
    registerWaitSource('park', parkWaitNodes),
    registerWaitRecovery('hold-expire', (node) => (expireAnimationHoldNow(node.id.slice('hold:'.length)) ? 'the hold ended through its owner\'s recovery' : '')),
    registerWaitRecovery('story-degrade', (node) => (degradePresentationStory(node.id.slice('story:'.length), 'the wait graph') ? 'the story degraded honestly' : '')),
    registerWaitRecovery('park-release', () => {
      releaseBoardBeatPark();
      return 'the park released (snap + standalone reveal)';
    }),
  ];
}
