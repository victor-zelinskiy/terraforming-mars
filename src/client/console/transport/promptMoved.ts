/*
 * @console-shared LIVE — console native stands on this file.
 *
 * AN ANSWERED QUESTION IS LEFT, OR IT STANDS: THE ONE WAIT FOR IT. A surface that plays its cards out as it answers (the drawn cards taken,
 * the pick off the deck) has to know at the end whether the server moved past the question — then it lets go — or still asks it, and then
 * every card comes back. It was written twice, and only one of the two heard the answer's own end: the deck pick counted a second and a
 * half and gave the cards back while the answer was still on its way, and stood that long over a refusal the transport had already said
 * (the census of the faults, 2026-12-26).
 *
 *  · THE ANSWER'S OWN END SAYS A REFUSAL (ticket-first): a submit the server refused, the network lost or nobody answered did not move the
 *    prompt and will not — the wait is over at the transport's settle, with nothing to say (the transport said it). It may settle within
 *    30 ms, before the beats are over and this wait begins: `catchSubmitSettle()` is taken at the press and read here.
 *  · THE GRACE IS FOR A SERVER THAT ANSWERED AND STAYED ON THE PROMPT, and until the submit has ended nobody can know that: on the wire
 *    the server has said nothing yet (its silence is the transport's to bound — its minute), and an answer that came is PRESENTED before
 *    it is applied. So the grace starts over while the submit stands (`requestInProgress`: from the press to the applied view). #363.
 *  · Its bound is the submit's own, and its end is SAID (`waitGraph/ceilingWait.ts`).
 *  · A surface that leaves abandons the wait in silence (its scope's end): a question the server has moved past, never a refusal.
 */
import {watch} from 'vue';
import {motionMs} from '@/client/components/motion/motionTokens';
import type {FlowScope} from '@/client/console/kernel/flowScope';
import {onSubmitSettled, transportState} from '@/client/console/transport/gameTransport';
import {SUBMIT_NO_RESPONSE_MS, SUBMIT_PRESENT_MAX_MS} from '@/client/console/transport/submitMachine';
import {beginCeilingWait} from '@/client/console/waitGraph/ceilingWait';

/** How long a question may stand after an answer that was taken and applied. */
export const REFUSAL_GRACE_MS = 1500;
const WHAT = 'the server moving off the answered prompt';
const NOT_LANDED: ReadonlySet<string> = new Set(['refused', 'failed', 'silent', 'rejected']);

export type SettleHeard = {status: () => string | undefined};

/** The first submit settle from now on (the press's own: the funnel takes one submit at a time). A commit may wait twice for it. */
export function catchSubmitSettle(): SettleHeard {
  let status: string | undefined;
  const stop = onSubmitSettled((settled) => {
    status ??= settled.status;
    stop();
  });
  return {status: () => status};
}

export type PromptWait = {
  id: string,
  owner: string,
  /** Does the answered question still stand? Reactive. */
  stands: () => boolean,
  /** What the ceiling's line says of it. */
  detail: () => string,
  scope: Pick<FlowScope, 'after' | 'defer'>,
};

/** Until the server has left the answered question, or its answer is known not to have landed. */
export function awaitPromptMoved(wait: PromptWait, early?: SettleHeard): Promise<void> {
  const already = early?.status();
  if (!wait.stands() || typeof window === 'undefined' || (already !== undefined && NOT_LANDED.has(already))) {
    return Promise.resolve();
  }
  const node = beginCeilingWait({
    id: wait.id, owner: wait.owner, what: WHAT,
    maxMs: SUBMIT_NO_RESPONSE_MS + SUBMIT_PRESENT_MAX_MS + motionMs(REFUSAL_GRACE_MS), target: 'server', detail: wait.detail(),
  });
  return new Promise<void>((resolve) => {
    let done = false;
    let cancelGrace = (): void => {};
    let forgetGone = (): void => {};
    const finish = (): void => {
      if (!done) {
        done = true;
        stop();
        cancelGrace();
        offSettled();
        forgetGone();
        resolve();
      }
    };
    const offSettled = onSubmitSettled((settle) => {
      if (NOT_LANDED.has(settle.status)) {
        node.end();
        finish();
      }
    });
    const stop = watch(wait.stands, (stands: boolean) => {
      if (!stands) {
        node.met();
        finish();
      }
    });
    const armGrace = (): void => {
      cancelGrace = wait.scope.after(motionMs(REFUSAL_GRACE_MS), WHAT, () => {
        if (transportState.requestInProgress) {
          armGrace();
          return;
        }
        node.update(`${wait.detail()} · the answer applied, the question still stands`);
        node.ceiling();
        finish();
      });
    };
    armGrace();
    forgetGone = wait.scope.defer(() => {
      node.end();
      finish();
    });
  });
}
