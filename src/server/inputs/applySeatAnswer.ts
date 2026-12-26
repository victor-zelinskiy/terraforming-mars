import {InputResponse} from '../../common/inputs/InputResponse';
import {isIProjectCard} from '../cards/IProjectCard';
import type {IPlayer} from '../IPlayer';
import type {JournalEntry} from './answerJournal';
import {answerTaken, rollBackHalfAnswer, watchAnswer} from './answerRollback';
import {drainBatchTail, expireSupersededStagedTail, replayBatch} from './deferredInputBatch';

/*
 * A SEAT'S ANSWER, APPLIED — every step around the engine's own `process`, in the ONE place its callers share: the
 * single-input route, the batch route and the engine fuzz (which judges what the routes do, so it may not have a copy
 * of its own). Until 2026-11-30 each of the three kept its own list of these steps, and the batch's lacked two laws:
 * a refused batch left the draw batches on the seat's screen closed, and a batch that answered a standing question
 * left the answer parked for it alive — the engine put it on the card's NEXT question, unasked.
 *
 * In this order:
 *  1. the cards' transient marks of the last evaluation are dropped (they are read off the next evaluation, never kept:
 *     a refusal does not put them back);
 *  2. AN ANSWER PARKED FOR THE STANDING QUESTION IS SUPERSEDED by this live one (`expireSupersededStagedTail`);
 *  3. THE CARD-INTAKE LAW'S SEAL (R3): the seat's own live answer stands between every batch already on its screen
 *     and whatever the answer draws — those close here. The pre-collected answers behind a batch's first land without
 *     a pause and seal nothing (they merge);
 *  4. the answer itself. REFUSED, IT CHANGES NOTHING: the seals are put back, and so is the parked answer step 2 took
 *     — a refused answer answered nothing, so it superseded nothing — and the refusal goes on to the caller.
 *     …AND AN ANSWER THAT THREW HALF-WAY, after it had changed the table (a card paid, a resource added — then a throw),
 *     is not kept either: the table is REBUILT from its last save and the answers accepted since, and the rebuilt table
 *     takes the live one's place in the loader (`answerRollback.ts`; what is replayed is this very function). The route
 *     answers the refusal as before — the stale table it held is no longer the one the next read gets;
 *  5. an answer parked earlier may be next (`drainBatchTail`, the batch's own last step);
 *  6. THE ANSWER IS OBSERVABLE THE MOMENT IT RETURNS (PL-301). It routinely hands a question to ANOTHER seat without
 *     passing through `takeAction` — the final greenery loop defers Philares' pick to its owner, and that owner's
 *     answer puts the greenery prompt back on the first seat. Neither hop saved nor moved the cursor, so no WebSocket
 *     invalidation went out and the other seat learned of its question from the stretched fallback poll (≈20 s in the
 *     field). One broadcast per answer, after the state has settled; the client coalesces it with the save's own.
 *  7. a taken answer is an entry of the table's journal since its last save (`answerJournal.ts`) — what a rebuild
 *     replays.
 */
function applied(player: IPlayer, kind: JournalEntry['kind'], answers: ReadonlyArray<InputResponse>, apply: () => void): void {
  const watch = watchAnswer(player, kind, answers);
  for (const card of player.tableau) {
    card.clearWarnings();
    if (isIProjectCard(card)) {
      card.additionalProjectCosts = undefined;
    }
  }
  const unexpire = expireSupersededStagedTail(player);
  const seals = player.cardDrawReveals.map((reveal) => [reveal, reveal.sealed] as const);
  player.sealCardDrawReveals();
  try {
    apply();
  } catch (error) {
    for (const [reveal, sealed] of seals) {
      reveal.sealed = sealed;
    }
    unexpire();
    rollBackHalfAnswer(player, watch, error, replayEntry);
    throw error;
  }
  answerTaken(player, watch);
  player.answersTaken++;
  player.game.notifyStateChange();
}

/** A journal entry answered again on a rebuilt table — by the same two functions, never a copy of them. */
function replayEntry(seat: IPlayer, entry: JournalEntry): void {
  if (entry.kind === 'batch') {
    applySeatBatch(seat, entry.answers);
  } else {
    applySeatAnswer(seat, entry.answers[0]);
  }
}

/** The seat answers its standing question. A refusal is thrown, with nothing changed. */
export function applySeatAnswer(player: IPlayer, answer: InputResponse): void {
  applied(player, 'answer', [answer], () => {
    player.process(answer);
    // A prompt that jumped AHEAD of a pre-collected answer (Olympus Conference on the science tag of the card being
    // played) has just been answered, so the answer given in the composer gets its turn instead of being asked again.
    drainBatchTail(player);
  });
}

/**
 * The seat answers its standing question with a BATCH: the first answer is the question's, the rest are the choices
 * its composer collected ahead (`deferredInputBatch.ts`). A refusal of the FIRST is thrown, with nothing changed; a
 * later one that does not fit is parked or dropped, and its question stands.
 */
export function applySeatBatch(player: IPlayer, answers: ReadonlyArray<InputResponse>): void {
  applied(player, 'batch', answers, () => replayBatch(player, answers));
}
