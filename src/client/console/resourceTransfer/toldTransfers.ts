/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A RUN OF TOKENS THAT IS A STORY (FREEZE ZERO, stage 8 — docs/claude/console/freeze-zero/PLAN.md § 8): `runResourceTransfers`
 * with its story — opened as the tokens leave, each token a unit ended by the engine's own word of its flight.
 *
 * THE STORY IS THE FLIGHT'S, NEVER THE HOST'S. A host may be cut while its tokens are in the air (a reaction's chain, a
 * scene whose surface folded); a cut kills no token, and it lands all the same. So the units and the close hang on the
 * flight alone — a host hands its own callbacks in as it always did, and they stay the host's to guard.
 */
import {playersOwnScreen, ResourceTransferRun, runResourceTransfers} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import type {StoryClass, StoryStage} from '@/client/console/story/storyBook';
import {waveUnits} from '@/client/console/story/waveUnits';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import type {UntoldReason} from '@/common/diagnostics/stories';
import type {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';

/**
 * THE STAGE OF A FLIGHT whose teller names none: the player's OWN screen may stand over the token's place — a card they read in
 * the viewer, a workspace they opened and may close (never one past its commit: that one is the game's). The book proves it
 * over the story's whole life; an untold token under it is planned, and named all the same.
 */
const PLAYERS_SCREEN: StoryStage = {coveredByPlayer: playersOwnScreen};

/**
 * A FLIGHT THAT CANNOT EVEN BEGIN — its host found nothing to be born on, or was cut before it, and the counters tick. The same
 * story by its door, so «we did not call the engine» is no quieter than «the engine could not». Reduced motion owes none.
 */
export function flightNotBegun(cls: StoryClass, reason: UntoldReason, what: string, units = 1, stage: StoryStage = PLAYERS_SCREEN): void {
  if (consoleReducedMotionActive()) {
    cls.design('reduced-motion', units);
    return;
  }
  cls.untold(reason, 'ticked', what, {units, stage});
}

/** Fly `run` as one story of `cls`; `subject` — whose tokens they are, for the line of an untold one. */
export async function runToldTransfers(cls: StoryClass, subject: string, run: ResourceTransferRun, stage: StoryStage = PLAYERS_SCREEN): Promise<void> {
  if (run.specs.length === 0) {
    await runResourceTransfers(run);
    return;
  }
  const story = cls.open({units: run.specs.length, stage});
  const units = waveUnits(story, run.specs, subject);
  // (A DETACHED token outlives its run: the run counts it done at its pop, it lands once the surface over its row has left.)
  const detached = new Set<ResourceTransferSpec>();
  await runResourceTransfers({
    ...run,
    // (THE TELLING BEGINS AS THE TOKENS LEAVE, never at the call: a story said to be told at once can have no proof that the
    // player's own screen kept it untold, and a token refused under the card they were reading was a defect every time —
    // `console-step-zone-awaited`, E2E 2026-12-25.)
    onLeft: () => {
      story.telling();
      run.onLeft?.();
    },
    onDetach: (spec) => {
      detached.add(spec);
      run.onDetach?.(spec);
    },
    onDegrade: (spec, why, detail) => {
      units.degraded(spec, why, detail);
      run.onDegrade?.(spec, why, detail);
    },
    onTouchdown: (spec, report, safetyFired) => {
      units.touchedDown(spec, report, safetyFired);
      run.onTouchdown?.(spec, report, safetyFired);
    },
  });
  units.close(detached);
}
