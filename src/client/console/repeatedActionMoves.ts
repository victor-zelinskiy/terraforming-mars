/*
 * @console-shared LIVE — console native stands on this file.
 *
 * WHAT A REPEATED ACTION MOVES ON THE RAIL, beside the play that repeats it. A composed repeat rides the SAME batch as its host
 * (`[play, {card}, …the copied action's own answers]`), so its costs and gains are in the same answer — and every promise
 * the host checks against the two views («the law took 6», «the card took 2 titanium») has to know them. The Hydronetwork's
 * marker knew; the play did not: Project Inspection through a law, copying an action that costs 1 M€, read «expected −6,
 * applied −7» and showed no price at all (CI named it; the line was the development build's alone until 2026-12-25).
 */
import {actionPreviewMap, previewBranchByIndex} from '@/client/console/actionPreviewStore';
import {actionKnownRailMoves} from '@/client/console/consoleActionCommit';
import type {ConsoleRepeatPickResult} from '@/client/console/consoleRepeatPick';

export function repeatedActionMoves(pick: ConsoleRepeatPickResult | undefined): Record<string, number> {
  if (pick === undefined) {
    return {};
  }
  const preview = actionPreviewMap().get(pick.chosenCard);
  return actionKnownRailMoves(previewBranchByIndex(preview, pick.composed.branchIndex), {...pick.composed.stepResponses},
    {preSteps: preview?.preSteps, preResponses: {...pick.composed.preResponses}});
}
