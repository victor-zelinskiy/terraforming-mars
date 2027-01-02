/*
 * @console-shared LIVE — console native stands on this file.
 *
 * WHAT EVERY VIEW THE PAGE APPLIES TELLS THE BOOKS THAT READ QUESTIONS — one function for both roads.
 *
 * A view reaches the page by the ANSWER to the viewer's own press (`gameTransport.applyPlayerView`) or by a POLLED one: a
 * WebSocket frame, the poll, a refresh (`App.vue`'s commit). A frame can outrun the answer, and then the polled road is
 * the only one that shows the page a question. The books stood on the first road alone (#395 — the browser's game 276004,
 * twice out of two): the action menu that ended a play came by a frame, the watch over that play never heard of it, and
 * the next action's own honest question was reported as «its answer was known before the press». The decision chain
 * (`promptSequence`) had the same hole: an idle view that came by the poll left the last chain open.
 */
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {checkPostCommitChoice, checkPreselectReask} from '@/client/console/preselectWitness';
import {notePromptView} from '@/client/console/promptSequence';
import {noteViewShown} from '@/client/console/transport/viewDelivery';

export function noteAppliedView(view: Pick<PlayerViewModel, 'waitingFor' | 'preselectParked' | 'preselectLanded'>): void {
  // A question the last batch already answered must never stand again (the pre-select law's witness) — and a choice the
  // commit should have collected must never be asked after it («strictly pre-select», TR51).
  checkPreselectReask(view.waitingFor, view.preselectParked ?? 0, view.preselectLanded);
  checkPostCommitChoice(view.waitingFor);
  // A player idle again (no prompt / the action menu) ends the decision chain (`promptSequence.ts`).
  notePromptView(view.waitingFor);
  // …and whatever was asked for before it may come back older (`viewOvertaken`).
  noteViewShown();
}
