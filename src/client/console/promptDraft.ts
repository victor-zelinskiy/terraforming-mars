/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A DECISION SET ASIDE KEEPS WHAT THE PLAYER LAID OUT (FREEZE ZERO, stage M ⑨ — the walk of the pilots' «never B»).
 *
 * B «Свернуть» sets a question aside (`setAside.ts`): the decision stays the server's, and the board is the player's to
 * read. The dedicated prompt surfaces of the shell (`ConsoleShell.vue`, the deferrable ones — `@defer`) stand under a
 * `v-if`, so setting the question aside UNMOUNTS them. The layout the player had built (a loss's marks, the
 * thresholds' steps, the heat's lanes, the Venus bonus's picks, the target of a bot's attack) died with the component:
 * the player came back to an empty layout and had to build it again, or pressed X on a layout they no longer had.
 * The task host has kept its picks across that round trip for a long time (`consoleRouter.ts` · `cardBrowser`). This is
 * the same law for every surface:
 *  · a draft belongs to its SURFACE and its QUESTION (the server's serial, `promptId`, a new one per ask, and the
 *    surface's own shape key). A remount of the same question restores it; a new question never sees it;
 *  · the surface writes its draft as it changes and reads it in its reset. The draft decides nothing else;
 *  · one draft per surface: the next question's write replaces the last one;
 *  · a draft is a COPY both ways, so a surface that changes its layout in place never changes the stored one;
 *  · a draft is written ONLY for the question its surface last LAID OUT (its reset's recall). A surface may reset
 *    twice in one flush when the next question arrives in place: the task host resets once while its nested step is
 *    still the old one, and its draft watch wrote that half-built layout under the NEW question, which the second
 *    reset restored (a stepper at 0 instead of the amount's default — `taskHostDraftSeries.spec`). A write for any
 *    other question than the one laid out is no draft. Which watcher a mutation wakes first is no contract.
 * Guard: `tests/console/promptDraftGuard.spec.ts` (every deferrable surface of the shell keeps its draft here, or names
 * why it has none; a draft never undoes a safe floor). The bottle's `replayDraftSurvivesSetAside` walks the round trip
 * by the player's keys on three real questions (a production loss, the task host's distribution, the hazard thresholds).
 */
import type {PlayerInputModel} from '@/common/models/PlayerInputModel';
import {promptIdentityKey} from '@/client/console/turnIntents';
import {sessionState} from '@/client/console/session/consoleSession';

const drafts = new Map<string, {question: string, value: string}>();
/** The question each surface last LAID OUT — the one its reset recalled for. A draft is written only for it. */
const laidOut = new Map<string, string>();

/**
 * The question a draft belongs to: the SEAT (the viewer's player id, one per game: the server's serial starts over in
 * every game), the server's serial, and the surface's shape. A question the server did not number (a client-built
 * prompt) keeps NO draft: its identity alone (`promptIdentityKey`) is the same for two asks of one kind, and a layout
 * carried into the wrong ask is worse than one laid out again.
 */
export function promptDraftQuestion(seat: string, wf: PlayerInputModel | undefined, shape: string): string {
  if (wf === undefined || seat === '' || wf.promptId === undefined) {
    return '';
  }
  return `${seat}|prompt:${wf.promptId}|${promptIdentityKey(wf)}|${shape}`;
}

/** What the player has laid out on `surface` for `question`, kept until that question is gone — when `question` is
 *  the one the surface laid out last (`recallPromptDraft` in its reset); a write for any other is dropped. */
export function rememberPromptDraft<T>(surface: string, question: string, value: T): void {
  if (question === '' || laidOut.get(surface) !== question) {
    return;
  }
  drafts.set(surface, {question, value: JSON.stringify(value ?? null)});
}

/** The layout kept for THIS question on `surface` (a copy) — `undefined` when the stored one belongs to another. Asked in
 *  the surface's reset, it also marks `question` as the one the surface now lays out (the only one it may write for). */
export function recallPromptDraft<T>(surface: string, question: string): T | undefined {
  laidOut.set(surface, question);
  const draft = drafts.get(surface);
  if (draft === undefined || question === '' || draft.question !== question) {
    return undefined;
  }
  const value = JSON.parse(draft.value) as T | null;
  return value === null ? undefined : value;
}

/** The surfaces holding a draft now, for the spec and the diagnostics. */
export function promptDraftSurfaces(): Array<string> {
  return [...drafts.keys()].sort();
}

/** Forget every draft (the game screen leaving; a spec's isolation). */
export function resetPromptDrafts(): void {
  drafts.clear();
  laidOut.clear();
}

// THE DRAFTS DIE WITH THE GAME SCREEN: a layout belongs to a question of this session's game.
sessionState('prompt-drafts', resetPromptDrafts, 445);
