/**
 * @console-shared LIVE — console native stands on this file.
 *
 * THE COLONY PICK's FIRST FOCUS — where the cursor stood when a prompt's colony grid LANDED, read once the landing's
 * flush is over (every reaction of the same mutation included), before any press could move it.
 *
 * The law it witnesses is the composer's (CLAUDE.md invariant 3 · T14, `docs/claude/console/composer-preselect.md`):
 * a pick opens on a candidate it TAKES, so the first A is meaningful — `colonyController.openColoniesForPrompt` lands
 * the cursor on the first tile of `selectable`. A first focus on a tile the pick refuses while it takes another is a
 * defect of the product, never of the hand that walks off it: the autopilots read this record
 * (`__conReady().colonyFirstFocus`) and file it as a row of their own.
 *
 * Read-only for every reader; written by the landing alone. Module state of the running game — reset with the session.
 */
import {sessionState} from '@/client/console/session/consoleSession';

export type ColonyFirstFocus = {
  /** The server's question the pick answers (`waitingFor.promptId`) — whose first focus this is. */
  promptId: number,
  /** The tile the cursor stood on when the grid landed (`''` — a dock cell, or no tile at all). */
  tile: string,
  /** The pick TAKES that tile (it is one of its `selectable`). */
  taken: boolean,
  /** How many tiles the pick takes — a pick that takes none has no legal first focus to miss. */
  takes: number,
};

let landed: ColonyFirstFocus | undefined;

/** The last colony pick's first focus, or `undefined` before one landed in this session. */
export function colonyFirstFocus(): ColonyFirstFocus | undefined {
  return landed === undefined ? undefined : {...landed};
}

/** The landing wrote where its cursor stood (`colonyController.noteColonyFirstFocus` — after the landing's flush). */
export function noteColonyFirstFocus(focus: ColonyFirstFocus): void {
  landed = {...focus};
}

export function resetColonyFirstFocus(): void {
  landed = undefined;
}

sessionState('colony-first-focus', resetColonyFirstFocus, 625);
