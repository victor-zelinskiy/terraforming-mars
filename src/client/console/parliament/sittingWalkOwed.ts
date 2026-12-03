/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE SITTING STILL OWES BEATS (#260, 2026-12-03) — the one answer to «has this seat's sitting played what it owes the
 * screen?», read by whoever must come AFTER the sitting's story (the card-reaction chain: a card's answer to the
 * winner's rating is told once the sitting's beats have played — PL-1799).
 *
 * The chain used to read the sitting's HOLD LABELS (`parliament-sitting:*`). A label stands only while a stage plays,
 * and a sitting has gaps with no label: between two stages, and through its TRIP TO THE BOARD (the law's scale story
 * told on the planet — the Parliament off screen, nothing of its own holding). In such a gap the chain rose and told
 * P64's +4 while the returning sitting still played its reward and results (CI's nightly of 2026-12-02 on `6f3b77c318`).
 *
 * So the answer is the WALK's, never a label: the sitting owes beats from the response that carries it (its position
 * stands for this seat) until its walk has played the LAST page of that position (`noteSittingWalkAtEnd`, written by the
 * section's walk at its stop) — and while the planet still owes it a move or a read. A position that GROWS (the law
 * asked this seat, the answer brought the renewal and the results) owes again until the walk reaches its new end.
 *
 * IT FALLS WITH ITS OWNER, so it cannot latch: no political phase, a seat outside the Parliament or one that closed
 * its sitting — no position, nothing owed; a session that leaves resets the walk's record (`sessionState`). And a
 * sitting the PLAYER folded away (the park — «свернуть») owes nothing to the chain: the player keeps that stage covered
 * by choice, and the chain is told on the board, as it always was there.
 *
 * Every term is reactive at its source (the walk's record and the applied view here, the world beat's state, the stack's
 * park), and the predicate is declared through the reactivity witness (`sittingStillOwesBeats` — invariant 17). The view
 * is every applied one (`noteSittingView`, from the card-reaction seeder, which runs in every apply block).
 */
import {reactive, shallowRef} from 'vue';
import {reactivePredicate} from '@/client/components/presentation/reactivityWitness';
import type {PlayerViewModel} from '@/common/models/PlayerModel';
import type {ParliamentPhaseModel} from '@/common/models/ParliamentModel';
import {sittingPositionOf} from '@/client/console/parliament/consoleSittingFlow';
import {worldMoveOwed, worldReceiptOwed} from '@/client/console/parliament/parliamentWorldBeat';
import {workspaceFrameParked} from '@/client/console/consoleWorkspaceStack';
import {sessionState} from '@/client/console/session/consoleSession';

/** The sitting's identity (`generation:seq`) — the ONE derivation the section's walk and this record share. */
export function sittingKeyOf(phase: Pick<ParliamentPhaseModel, 'generation' | 'summary'> | undefined): string {
  return phase === undefined ? '' : `${phase.generation}:${phase.summary?.seq ?? phase.generation}`;
}

/** Where the walk stands — the sitting it walked and how many pages that position had when the walk played its last. */
export const sittingWalkState = reactive({
  sitting: '',
  /** The length of the position whose LAST page has played (0 — the walk has not reached an end of this sitting). */
  endOfPages: 0,
});

/**
 * THE WALK HAS PLAYED THE LAST PAGE of a position `pages` long (the section's walk, at its stop: the page's beats have
 * played, and there is no next page to turn to). Also said for a sitting re-read at its final poses (nothing plays).
 */
export function noteSittingWalkAtEnd(sitting: string, pages: number): void {
  if (sitting === '') {
    return;
  }
  if (sittingWalkState.sitting !== sitting) {
    sittingWalkState.sitting = sitting;
    sittingWalkState.endOfPages = 0;
  }
  sittingWalkState.endOfPages = Math.max(sittingWalkState.endOfPages, pages);
}

/** The last applied view — what «the sitting still owes beats» is judged against. */
const sittingView = shallowRef<PlayerViewModel | undefined>(undefined);

/** Every applied view (the apply block's card-reaction seed). */
export function noteSittingView(view: PlayerViewModel): void {
  sittingView.value = view;
}

/** Does this seat's sitting, as `view` stands, still owe the screen beats? (False when no sitting stands for the seat.) */
export function sittingOwesBeats(view: PlayerViewModel | undefined): boolean {
  if (view === undefined) {
    return false;
  }
  const model = view.game?.parliament;
  const position = sittingPositionOf(model, view.waitingFor, view.thisPlayer?.color);
  if (position === undefined) {
    return false;
  }
  // (The player folded the sitting away: the chain does not wait for a stage the player keeps covered.)
  if (workspaceFrameParked('parliament')) {
    return false;
  }
  const sitting = sittingKeyOf(model?.phase);
  if (worldMoveOwed(sitting) || worldReceiptOwed(sitting)) {
    return true;
  }
  return !(sittingWalkState.sitting === sitting && sittingWalkState.endOfPages >= position.pages.length);
}

/** THE SITTING STILL OWES BEATS, as the applied view stands — the one predicate its readers ask. */
export const sittingStillOwesBeats = reactivePredicate('sitting-owes-beats', () => sittingOwesBeats(sittingView.value));

export function resetSittingWalkOwed(): void {
  sittingWalkState.sitting = '';
  sittingWalkState.endOfPages = 0;
  sittingView.value = undefined;
}

sessionState('sitting-walk-owed', resetSittingWalkOwed, 396);
