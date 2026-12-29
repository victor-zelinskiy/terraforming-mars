/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A SITTING ON ITS WAY UP COVERS THE BOARD (Turmoil Redux, the soft gates —
 * docs/claude/console/parliament-soft-gates.md).
 *
 * Before the soft gates a sitting was on screen (gate 1, the verdict) when the
 * response that ran the law arrived, so everything the law did ON THE BOARD —
 * a scale stepped (Gas Export, Heat Capture), a tile lifted off (Water Export),
 * another seat's tile of the law (Mars First Budget) — met a COVERED board: the
 * board-beat park held the scales, the removal and the remote landing queued,
 * and the sitting's own world beat stepped aside to tell that story after the
 * law had been read. Now the whole chain rides the PASS, and that response is
 * applied over the board home: watchable, so the story played at once — the
 * oxygen fell under the pass, before any sitting had said why — and by the
 * reward page there was nothing left to show (the trip was a blink that left the
 * section unpainted).
 *
 * So the response that brings the sitting up says so in the apply block: from
 * that commit until the Parliament frame stands, the sitting COVERS the board —
 * the park's watchable verdict and the remote stage's `boardCovered` both read
 * it. Bounded (`SITTING_RISE_NET_MS`): a sitting that never comes up (left
 * behind its plate) lets the board go, and the park's own safety tells the story
 * then. A first view (a reload) owes nothing — `sittingBaselineOf` is the one
 * reading of «this response started the sitting».
 */
import {reactive} from 'vue';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {sittingBaselineOf} from './sittingBaseline';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {flowClock, pageNow} from '@/client/console/kernel/flowClock';
import {supersedeYieldedFrame} from '@/client/console/consoleWorkspaceStack';
import {beginCeilingWait, CeilingWait} from '@/client/console/waitGraph/ceilingWait';

/** The longest the board stays covered for a sitting that has not come up (the generation scene rises in ~2–4 s). */
export const SITTING_RISE_NET_MS = 15_000;

export const sittingRiseState = reactive({
  /** The response that ran the sitting has been applied; the Parliament frame does not stand yet. */
  owed: false,
});

/** The net's disarm — a guaranteed RELEASE of the session: the board is given back at the bound, or when the game leaves. */
let net: (() => void) | undefined;
/** When the rise was seeded — the wall's (the ceiling node's) and the kernel's (whether the net fired at its bound). */
let seededAt = 0;
let seededOnClock = 0;
/** A door into the sitting was REFUSED while it rises — the rise is the console's to end from there (see below). */
let refusedDoor: CeilingWait | undefined;

function clearNet(): void {
  if (net !== undefined) {
    net();
    net = undefined;
  }
}

/**
 * THE SITTING IS NEVER A LOOK THAT STOOD ASIDE BEFORE IT ROSE (FREEZE ZERO · #215 — the bottle's game ap0:795, read
 * whole: a WAIT CYCLE that only this module's net broke).
 *
 * The player looked into the Parliament («Отправить делегата» — a lateral look, `anchor: always`, at `configure`); a
 * placement took the board and the look stepped ASIDE for it, as the kind declares (`yieldsToBoard` — written for the
 * sitting's own tile). The answer done, the yielded stack's return waited for what the board still owed: another
 * seat's tile. Then the generation ended into its sitting, and four waits closed a circle:
 *   · the return kept the look aside until the tile had landed (`placementController.resumeYieldedStackOverQuietBoard`);
 *   · the tile parked for a board the sitting on its way up still covered (`boardCoverTerms` ⊃ `sitting-rise`);
 *   · the rise stood until the sitting stood (`sittingRiseStood`, the section's own edge);
 *   · and every door into the sitting refused while a Parliament frame stood aside for the board (#138's one-instance
 *     rule — the plate's A, `enterWorkspaceAfterHandoff refused`; the phase's gate, `stackYieldedToBoard`).
 * 3.1 s of a board in plain view with nothing moving, an A that opened nothing, and then the net, to the millisecond
 * (+33.694 → +48.694 s): the board given back, the tile flown, and the stale look coming back to host the sitting in
 * its own `always` frame.
 *
 * #138's rule assumes the frame aside IS the sitting. While the sitting is still on its way up it cannot be: the rise
 * is owed from the response that ran the sitting until a Parliament frame stands with the sitting up, and a frame aside
 * is not standing — the sitting never stood in it. So EVERY door into the sitting asks this first (the plate's,
 * `workspaceController.enterWorkspaceAfterHandoff`; the phase's gates, `routerController`; the generation scene's rise):
 * a Parliament frame aside while the sitting rises — never one entered for the phase — is superseded by the phase
 * (`consoleWorkspaceStack.supersedeYieldedFrame`). The return that waited to bring it back is void with it (its `alive`
 * is the stack aside), and the door enters the sitting at once. A frame that hosted the sitting (a look the player stood
 * in when it rose) has stood it up: the rise is not owed, and #138's rule keeps it, as it keeps a phase root.
 */
export function supersedeLookAsideForSitting(): boolean {
  // (The stack answers «is a Parliament frame aside, and was it entered for the phase?» — `supersedeYieldedFrame` is a
  // no-op for anything else.)
  return sittingRiseState.owed && supersedeYieldedFrame('parliament').length > 0;
}

/**
 * …AND A NET THAT ENDS A REFUSED DOOR IS SAID (the same game: `records: []` over a net that did the flow's work). A rise
 * the player has not asked to see is theirs to keep behind its plate — the net gives the board back by design, as it
 * always did («left behind its plate»; `boardCoverWitness.SELF_BOUNDED_COVERS`). But a door into the sitting that was
 * asked and REFUSED (a Parliament standing elsewhere that did not stand the sitting up) leaves the rise to the console:
 * from that refusal it is a wait of the graph — the sitting stands, or its net is the ceiling that names it
 * (`[wait-graph] ceiling sitting-rise:door-refused` — a defect: the player asked, and only a net answered).
 */
export function noteSittingDoorRefused(why: string): void {
  if (!sittingRiseState.owed || refusedDoor !== undefined) {
    return;
  }
  refusedDoor = beginCeilingWait({
    id: 'sitting-rise:door-refused', owner: 'sittingRise', what: 'the sitting stands', maxMs: SITTING_RISE_NET_MS, detail: why,
  }, seededAt);
}

function endRefusedDoor(how: 'met' | 'ceiling' | 'end'): void {
  const wait = refusedDoor;
  refusedDoor = undefined;
  if (how === 'met') {
    wait?.met();
  } else if (how === 'ceiling') {
    wait?.ceiling();
  } else {
    wait?.end();
  }
}

/**
 * SEED — the apply block of BOTH roads (the transport's own submit, a poll / socket frame), BEFORE every other
 * parliament seeder: a view with NO sitting followed by the viewer's sitting of the same generation is the response
 * that ran it. And a view with no sitting ENDS a rise still owed: it was held and answered while this page had not stood it up (another device, a look
 * kept open), and nothing is on its way any more. Owed on, it kept the board for its fifteen seconds, the next sitting's rise began them anew, and another
 * seat's tile waited through both (the monkey with a life elsewhere, 2026-12-29 — `bot-rumours`).
 */
export function noteSittingRise(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): void {
  if (sittingRiseState.owed && after !== undefined && after.game.parliament?.phase === undefined) {
    resetSittingRise();
    return;
  }
  if (before === undefined || after === undefined || before.game.parliament?.phase !== undefined) {
    return;
  }
  if (after.game.parliament?.phase === undefined || sittingBaselineOf(before, after) === undefined) {
    return;
  }
  sittingRiseState.owed = true;
  clearNet();
  endRefusedDoor('end');
  seededAt = pageNow();
  seededOnClock = flowClock().now();
  if (typeof window !== 'undefined') {
    net = consoleSessionScope().guarantee(SITTING_RISE_NET_MS, 'a sitting on its way up (the board\'s cover)', giveUpRise);
  }
}

/** The net: a sitting that never stood gives the board back (honestly late — the tiles and scales play on it then). */
function giveUpRise(): void {
  net = undefined;
  sittingRiseState.owed = false;
  // (The guarantee comes due at its bound OR when the session leaves — only the bound is a ceiling.)
  endRefusedDoor(flowClock().now() - seededOnClock >= SITTING_RISE_NET_MS ? 'ceiling' : 'end');
}

/** Does a sitting on its way up cover the board right now? */
export function sittingRiseOwed(): boolean {
  return sittingRiseState.owed;
}

/** The Parliament frame STANDS (the section mounted, or the game moved on): the board is the sitting's to hand back now. */
export function sittingRiseStood(): void {
  clearNet();
  sittingRiseState.owed = false;
  endRefusedDoor('met');
}

/** The game screen leaves: no rise outlives its session (a rebuilt console starts with no cover and no refused door). */
function resetSittingRise(): void {
  clearNet();
  endRefusedDoor('end');
  sittingRiseState.owed = false;
  seededAt = 0;
  seededOnClock = 0;
}
sessionState('sitting-rise', resetSittingRise, 585);
