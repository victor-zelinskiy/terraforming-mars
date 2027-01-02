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
 * is the APPLIED one (`noteSittingView`, from the card-reaction seeder in every apply block — the submit's, the poll's,
 * the socket's — never a staged turn's buffered view, which is not on screen yet: that seed says `buffered`).
 *
 * WHO OWNS THE TIME: the sitting waits for the PLAYER while nothing of it plays and the player holds it — the server asks
 * this seat, a card it drew stands for the take, its plate stands, a question it does not host stands, its stage is folded
 * (`sittingAwaitsPlayer`); a reader bounding its wait on a motion clock does not count that time. The planet's trip is the
 * sitting's own time. And the WALK says when it moves (`sittingWalkState.steps` and the trip's edges), so a reader's budget
 * runs from the walk's last step, never from its own start. It falls with its owner — a phase that ends, a seat that
 * closes, a session that leaves (`sessionState`); a walk that never says its end is caught by the reader's hard bound of
 * its OWN time — in the player's time it waits, by design.
 */
import {reactive, shallowRef} from 'vue';
import {reactivePredicate} from '@/client/components/presentation/reactivityWitness';
import type {PlayerViewModel} from '@/common/models/PlayerModel';
import type {ParliamentPhaseModel} from '@/common/models/ParliamentModel';
import {sittingPositionOf} from '@/client/console/parliament/consoleSittingFlow';
import type {SittingRewardStep} from '@/client/console/parliament/consoleSittingFlow';
import {parliamentWorldBeatState, worldMoveOwed, worldReceiptOwed} from '@/client/console/parliament/parliamentWorldBeat';
import {parliamentDrawStanding} from '@/client/console/parliament/parliamentDraw';
import {workspaceFrameParked} from '@/client/console/consoleWorkspaceStack';
import {parliamentSittingUp} from '@/client/console/parliament/consoleParliamentFlow';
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
  /** The walk's steps (a stage's beats begun) — a reader's budget restarts on each: the walk is moving. */
  steps: 0,
});

/** THE WALK MOVED — a stage of `sitting` begins its beats (the section's walk). */
export function noteSittingWalkStep(sitting: string): void {
  if (sitting === '') {
    return;
  }
  if (sittingWalkState.sitting !== sitting) {
    sittingWalkState.sitting = sitting;
    sittingWalkState.endOfPages = 0;
  }
  sittingWalkState.steps++;
}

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

/**
 * WHERE THE WALK STANDS, as a key that changes on every step — a stage begun, the end said, the trip to the board left or
 * come back. A reader's budget restarts on each.
 */
export function sittingWalkProgress(): string {
  return `${sittingWalkState.steps}|${sittingWalkState.endOfPages}|${parliamentWorldBeatState.away ? 'away' : 'home'}`;
}

/** The reward steps in which the server ASKS THIS SEAT (a decision, the tile, a take) — never the walk's own reading or a wait. */
const SEAT_ASKED_STEPS: ReadonlySet<SittingRewardStep> = new Set<SittingRewardStep>(['choice', 'distribution', 'intake', 'discard', 'colony', 'venusBonus', 'placement']);

/**
 * THE SITTING WAITS FOR THE PLAYER — it owes beats and the planet owes it nothing (its trip to the board under way, or a
 * move still owed to a sitting that STANDS — the planet's story, never the player's time; a move owed to one behind its plate is told once the player has
 * opened it, and is theirs as the plate is: #591, a card's answer counted twelve seconds of a plate nobody had pressed), and: the server asks this seat (a decision hosted
 * in the stage, the winner's tile behind «К ПОЛЮ» or on the board, a take — stage up or yielded), a card it drew stands for
 * the player's take («ПРИЁМКА»), or its stage is not up — its plate stands (opened by A), it yielded its stage to a
 * question it does not host, or its stage was folded to the overview. The reason, or `undefined`. (A reader asks it only
 * while nothing of the sitting plays but what waits for the player, and only while the player can answer.)
 */
export function sittingAwaitsPlayer(): string | undefined {
  const view = sittingView.value;
  if (!sittingStillOwesBeats() || view === undefined) {
    return undefined;
  }
  const sitting = sittingKeyOf(view.game?.parliament?.phase);
  if (parliamentWorldBeatState.away || (worldMoveOwed(sitting) && parliamentSittingUp())) {
    return undefined;
  }
  const position = sittingPositionOf(view.game?.parliament, view.waitingFor, view.thisPlayer?.color);
  if (position !== undefined && SEAT_ASKED_STEPS.has(position.rewardStep)) {
    return `the sitting stands on the player's answer (${position.rewardStep})`;
  }
  if (parliamentDrawStanding()) {
    return 'a card the sitting drew stands for the player\'s take';
  }
  if (parliamentSittingUp()) {
    return undefined;
  }
  return 'the sitting waits for the player — its plate, a question it does not host, or its stage folded';
}

export function resetSittingWalkOwed(): void {
  sittingWalkState.sitting = '';
  sittingWalkState.endOfPages = 0;
  sittingWalkState.steps = 0;
  sittingView.value = undefined;
}

sessionState('sitting-walk-owed', resetSittingWalkOwed, 396);
