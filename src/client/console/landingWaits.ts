/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE WAITS OF A LANDING — the player's own act has played on its stage, and its workspace brings the result home: the
 * colonies' roster change, city and card build (`colonyController.landColony…`). Between its steps a landing waits: for
 * the act's own scene, and for what the PLAYER still has to do inside the stage (a draw to take, a card to choose).
 *
 * Both were one-shot watchers with no owner and no bound, under a flag that keeps the workspace without input — and no
 * guard saw them: `watch` was imported by another name (`waitGraphLaw.spec` § a primitive keeps its own name). A frame
 * that left under its landing, or a step that threw, left the watcher waiting and the flag up.
 *
 * So each is a wait of the KERNEL, owned by the frame the landing brings home, and it ends with that frame. A scene's
 * wait is bounded by the last bound a scene has itself. The player's has no clock (they may read a draw as long as they
 * like) and lasts while the frame that takes the press stands. What the landing keeps up is let go ONCE, by whichever
 * of its ends comes first (`landingEnd`, in a `finally`).
 *
 * CONFIRMED OFF THE FLUSH. `until` wakes inside the very stretch that changed its condition, and one response ends a
 * scene and begins what follows it in two writes of one stretch: read between them, a landing left in the gap. So the
 * condition is read again once that flush is over, as the watchers these waits replace did.
 *
 * No DOM: spec'd under the server runner (`tests/console/landingWaits.spec.ts`).
 */
import {nextTick} from 'vue';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {FlowScope, polled, settled, until, WaitOptions, WaitResult} from '@/client/console/kernel/flowScope';
import {SCENE_RUN_CEILING_MS} from '@/client/console/session/flowRun';

/** How long a stage that folds home may still be in the page: far past its fold. */
export const LANDING_FOLD_MAX_MS = 4_000;
/** How often it is looked at: a node in the page is layout, and no reaction tells of its leaving. */
const FOLD_LOOK_MS = 50;

/** `standing` no longer holds — and still does not, once the flush that ended it is over. */
async function over(owner: FlowScope, what: string, standing: () => boolean, options: WaitOptions<true>): Promise<WaitResult<true>['status']> {
  for (;;) {
    const result = await owner.wait(until(what, () => !standing() || undefined), options);
    if (result.status !== 'met') {
      return result.status;
    }
    await nextTick();
    if (!standing()) {
      return owner.ended === undefined ? 'met' : 'cancelled';
    }
  }
}

/**
 * The landing's act PLAYS: wait for its end. `true` — go on (it ended, or the last bound a scene has passed, which the
 * kernel says by name); `false` — the landing's frame is gone, and so is the landing.
 */
export async function landingSceneOver(owner: FlowScope, what: string, playing: () => boolean): Promise<boolean> {
  const ended = await over(owner, what, playing, {bound: {ms: SCENE_RUN_CEILING_MS}});
  return ended === 'met' || ended === 'bound';
}

/** The same, for a scene that says its own end by a promise (the city's, through its read). */
export async function landingSceneDone(owner: FlowScope, what: string, done: Promise<void>): Promise<boolean> {
  const ended = await owner.wait(settled(what, done, 'motion'), {bound: {ms: SCENE_RUN_CEILING_MS}});
  return ended.status === 'met' || ended.status === 'bound';
}

/** The landing's stage FOLDS HOME: wait until its node has left (layout — looked at, never subscribed to). As a scene's. */
export async function landingFoldedHome(owner: FlowScope, what: string, gone: () => boolean): Promise<boolean> {
  const ended = await owner.wait(polled(what, gone, FOLD_LOOK_MS), {bound: {ms: motionCeilingMs(LANDING_FOLD_MAX_MS)}});
  return ended.status === 'met' || ended.status === 'bound';
}

/**
 * The PLAYER still owes the landing something inside its stage: wait for them, as long as they like, while the frame
 * that takes their press stands. `false` — it is gone, and so is the landing.
 */
export async function landingPlayerDone(owner: FlowScope, what: string, owed: () => boolean): Promise<boolean> {
  return await over(owner, what, owed, {bound: 'player', accepts: owner}) === 'met';
}

/**
 * A landing's end, ONCE: where it comes home, or wherever it stops — and never a later landing's. Answers whether THIS
 * call was the end: in the landing's `finally`, `true` says it was cut short.
 */
export function landingEnd(letGo: () => void): () => boolean {
  let owed = true;
  return () => {
    const ends = owed;
    if (ends) {
      owed = false;
      letGo();
    }
    return ends;
  };
}
