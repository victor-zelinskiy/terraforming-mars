/**
 * @console-shared LIVE — console native stands on this file.
 *
 * THE LAW OF THE INPUT GATES — a swallowed press is judged AT THE SWALLOW, by what moves under the gate that took it.
 *
 * A gate (`inputAbsorb.ts`) swallows presses on purpose, over something that ends by itself, and says what that is when
 * it registers (`AbsorberMoves`). The liveness arbiter counts a swallowed A / B toward «presses with no effect» when
 * NOTHING of the gate's own was moving at that moment:
 *
 *  · `still`    — a gate that took it stands over nothing: the press counts, whatever else plays on the screen;
 *  · `moving`   — every gate that took it stands over its own motion (or inside its named pause): it never counts;
 *  · `unproven` — nobody has read that gate yet (`inputGateUnprovenBaseline.json`, a number that only falls): the
 *    arbiter's once-a-second look judges it, by what stands in the air at that look (`supervisorController`).
 *
 * WHY AT THE SWALLOW: a look sees a gate once a second, and one that closes for each press and is open at every look
 * would swallow them all without ever being seen shut. And why its OWN owner: another scene's motion says nothing about
 * this gate — it hid a stuck one for as long as it played, and «nothing in the air» named a working one.
 *
 * A PAUSE COUNTS FROM ITS FIRST SWALLOW since a press last got through to the screen: re-arming it without answering
 * anything cannot renew it.
 *
 * …AND SO DOES A GATE EXCUSED ONLY BY BEATS. A beat is time, and each one is new: a run that loops `span(220)` would buy
 * a fresh second with every beat and never be named — a loop is what hid #233–#237, too. One clock for all the beats of
 * a gate: from the first press only a beat excused, `BEAT_EXCUSE_MAX_MS`, then it stands over nothing. Another beat never
 * restarts it; a real motion under the gate does, and so does a press that got through.
 *
 * WHERE THE LAW AND THE ARBITER'S OWN LOOK DIFFER, on purpose. At one moment the law never excuses a `run` gate the look
 * would count: all `motionUnder` counts, `flightsInTheAir` counts too (a property test holds it). They differ in TIME: a
 * motion over before the next look excuses the press it was there for, and the look finds nothing. It is bounded: a
 * gate stuck after that motion counts from its next press. And a declared `pause` excuses with nothing in the air at
 * all, `prompt-settle` for at most 1.1 s from its first swallow.
 */
import {absorberMoves, AbsorberMoves} from '@/client/console/inputAbsorb';
import {flowClock} from '@/client/console/kernel/flowClock';
import {BEAT_EXCUSE_MAX_MS, motionUnder} from '@/client/console/kernel/flowScope';
import {sessionState} from '@/client/console/session/consoleSession';

export type SwallowVerdict = 'moving' | 'still' | 'unproven';

/** The pauses in progress: when each gate swallowed its first press since a press last got through. */
const pausedSince = new Map<string, number>();
/** …and the gates excused by beats alone: when the first of those presses was taken. */
const beatsSince = new Map<string, number>();

/** Is this gate still inside its own `bound`, counted from its first such press? (Starts the clock at the first one.) */
function withinOwnClock(clocks: Map<string, number>, gate: string, bound: number): boolean {
  const now = flowClock().now();
  const since = clocks.get(gate) ?? now;
  clocks.set(gate, since);
  return now - since < bound;
}

/** One press, several gates: the one that stands over nothing speaks first, then one nobody has read. */
function worstOf(verdicts: ReadonlyArray<SwallowVerdict>): SwallowVerdict {
  return verdicts.includes('still') ? 'still' : verdicts.length === 0 || verdicts.includes('unproven') ? 'unproven' : 'moving';
}

function judgeMoves(gate: string, moves: AbsorberMoves): SwallowVerdict {
  switch (moves.by) {
  case 'run': {
    const scope = moves.scope();
    const under = scope === undefined ? undefined : motionUnder(scope);
    if (under === undefined) {
      return 'still';
    }
    if (under.by === 'motion') {
      beatsSince.delete(gate);
      return 'moving';
    }
    return withinOwnClock(beatsSince, gate, BEAT_EXCUSE_MAX_MS) ? 'moving' : 'still';
  }
  case 'pause':
    return withinOwnClock(pausedSince, gate, moves.maxMs) ? 'moving' : 'still';
  case 'unproven':
    return 'unproven';
  }
}

/** The gates that took ONE press, judged now — in the press's own task. */
export function judgeSwallow(gates: ReadonlyArray<string>): SwallowVerdict {
  return worstOf(gates.map((gate) => worstOf(absorberMoves(gate).map((moves) => judgeMoves(gate, moves)))));
}

/** A press reached the screen: no pause and no beats-only spell is in progress any more. */
export function notePressGotThrough(): void {
  pausedSince.clear();
  beatsSince.clear();
}

export function resetInputGateLawForTest(): void {
  notePressGotThrough();
}

// THE GAME SCREEN LEAVES: a pause of this game is not the next one's (architecture v2 — PLAN §10 · C5).
sessionState('input-gate-law', notePressGotThrough, 362);
