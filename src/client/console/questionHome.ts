/**
 * @console-shared LIVE — console native stands on this file.
 *
 * THE HOME OF A QUESTION — the frame that can ANSWER it: it serves the question's kind and answers its MODE
 * (`consoleTaskRouter.screenAnswersTask`). Two workspaces serve the kind `projectCard` — the hand plays a card, the
 * Standard Projects choose a project — and a reader of the kind alone takes the one for the other: a standard project
 * asked while the player looked at their hand was «served in place» by the hand (no plate, and the Standard Projects
 * opened in place of what they looked at), and the wait graph read «the hand waits for that question» and named a
 * cycle of the plate that stood behind it.
 *
 * WHO ASKS WHAT. «Does this screen ANSWER it?» is asked here, never of `frameServing(task.kind)`. The readers of the
 * kind alone that are left are listed with their counts in `tests/console/questionHome.spec.ts` — not reviewed yet:
 * some of them ask another question («is it a step of what the player is doing?»), and the list only shrinks.
 */
import {ConsoleTask, screenAnswersTask} from '@/client/console/consoleTaskRouter';
import {frameServing, WorkspaceFrame} from '@/client/console/consoleWorkspaceStack';

/** The frame that can answer `task` — live before parked, as `frameServing` reads them; `undefined` — none stands. */
export function frameAnswering(task: ConsoleTask | undefined): WorkspaceFrame | undefined {
  return task === undefined ? undefined : frameServing(task.kind, (frame) => screenAnswersTask(frame, task));
}
