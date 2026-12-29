/*
 * @console-shared LIVE — console native stands on this file.
 *
 * DOES THE BATCH ON THE STAGE STILL ARRIVE? — asked by the stage that takes the press and by the bar that offers it, so the two say one thing.
 *
 * A claim's gate is shut from its birth until somebody says its cards have landed, and the deck's scene says so of a batch it dealt or gave up on — to the
 * claim that stood THEN. A claim taken over the batch later (the start picks up a draw another device made, a page reloaded into a reveal) heard nothing: its
 * cards lay open under a bar with every verb out, five seconds, until the gate's own backstop. So the answer is read off both books, whichever was written
 * first: a batch whose scene is decided (`batchSceneRecord.ts`) has arrived. A workspace that deals the batch by a beat of its own says so itself.
 */
import type {CardIntakeBatchRef} from '@/common/models/CardDrawRevealModel';
import {workspaceClaimOwnsArrival, workspaceOutcomeArrivalPending} from '@/client/console/consoleWorkspaceOutcome';
import {batchHadItsScene} from '@/client/console/cardScene/batchSceneRecord';

export function batchStillArrives(batch: (CardIntakeBatchRef & {id: number}) | undefined): boolean {
  return workspaceOutcomeArrivalPending() && (batch === undefined || !batchHadItsScene(batch.id) || workspaceClaimOwnsArrival(batch));
}
