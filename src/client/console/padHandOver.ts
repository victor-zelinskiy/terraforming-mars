/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE PAD GOES TO A SURFACE'S OWN HANDLER — and whoever hands it over says when nobody was there to receive it.
 *
 * Who owns the pad is decided from the game's state; the surface itself is a mounted component reached through a ref. The two can disagree — a
 * surface the state says stands while its node is not mounted (a `v-if` one term apart, a leave that outlived its frame, a model that came out
 * empty) — and a bare `ref?.handleIntent(intent)` then reported a press NOBODY received as taken: the deaf screen, invisible to the liveness
 * arbiter because the owner vouched for it. The intent is still consumed (nothing may act under an owned pad); the verb is counted DROPPED
 * (`inputEcho.noteUnreceivedPress`), and the surface is named once while it stays away.
 *
 * ONE DOOR FOR EVERY LEVEL (2026-12-27). The shell's router had it since the first deaf screens; the workspaces handed the pad on to their own steps
 * — a composer, a colony's stage, a sitting's mode, an effects layer — with the bare form, and the journal's look at a colony that had left the game
 * swallowed every press, B with it, and said nothing (#534). Guard: `tests/console/padHandOver.spec.ts` — the bare form is refused anywhere else.
 */
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';
import {noteUnreceivedPress} from '@/client/console/inputEcho';
import {sessionState} from '@/client/console/session/consoleSession';
import {invariantBroken} from '@/client/diagnostics/invariant';

/** What a surface that takes the pad exposes (a lazy one may stand without it until its chunk is in). */
export type PadReceiver<A> = {handleIntent?: (intent: GamepadIntent) => A};

/** The surfaces that were away at the last press handed to them, each with how many presses in a row went to nobody. */
const deafSurfaces = new Map<string, number>();

/**
 * Hand the intent to `surface`; `name` — its word in a record. `heldBy` — why it may LAWFULLY not stand right now (its own `v-if`'s reason, a chunk on
 * its way): the press is that hold's to absorb — counted dropped all the same, said once, never «not mounted». Answers with the surface's own answer;
 * `undefined` — nobody was there.
 */
export function handPadTo<A>(surface: PadReceiver<A> | undefined | null, name: string, intent: GamepadIntent, heldBy = ''): A | undefined {
  if (surface?.handleIntent !== undefined) {
    deafSurfaces.delete(name);
    return surface.handleIntent(intent);
  }
  noteUnreceivedPress(name);
  if (intent.kind !== 'press') {
    return undefined;
  }
  const presses = (deafSurfaces.get(name) ?? 0) + 1;
  deafSurfaces.set(name, presses);
  if (presses === 1) {
    console.warn(`[pad] «${name}» owns the pad and is ${heldBy !== '' ? `held (${heldBy})` : 'not mounted'} — the press went to nobody (counted as dropped)`);
  } else if (presses === 2 && heldBy === '') {
    // ONE press into a mount's gap is a hand-off of a frame; a SECOND one in a row is a surface the state says stands and the tree does not hold — a
    // deaf screen. That was a note of `[pad]`, never sent (the tier audit of 2026-11-18, row 9): the one door for «this cannot happen».
    invariantBroken(`pad:owner-not-mounted:${name}`, `«${name}» owns the pad and is not mounted — two presses in a row went to nobody`);
  }
  return undefined;
}

sessionState('pad-hand-over', () => deafSurfaces.clear(), 670);
