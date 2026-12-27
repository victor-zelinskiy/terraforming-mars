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
import {playersOwnScreen, ResourceTransferRun, runResourceTransfers, transferHomeState} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {FULLSCREEN_OVERLAYS} from '@/client/console/resourceTransfer/transferEndVisible';
import {PLAYER_SCREEN_SELECTOR} from '@/client/console/consoleLiveness';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import type {StoryClass, StoryStage} from '@/client/console/story/storyBook';
import {waveUnits} from '@/client/console/story/waveUnits';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import type {PlayerCut, UntoldReason} from '@/common/diagnostics/stories';
import type {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';

/**
 * THE STAGE OF A FLIGHT whose teller names none: the player's OWN screen may stand over the token's place — a card they read in
 * the viewer, a workspace they opened and may close (never one past its commit: that one is the game's). The book proves it
 * over the story's whole life; an untold token under it is planned, and named all the same.
 */
const PLAYERS_SCREEN: StoryStage = {coveredByPlayer: playersOwnScreen};

/** …and a stage the player can TAKE DOWN: the surface the tokens leave from, folded by their own press. */
export type FlightStage = StoryStage & {
  /** The player has folded it (`undefined` — it stands): what was to fly is their cut, never a hole of the game. */
  takenDown?(): PlayerCut | undefined,
};

/** A full-screen look the player has just closed still paints for a moment: the longest a flight waits for it to lift. */
export const VEIL_LIFT_MS = 600;
/**
 * …and the longest it waits for a look that STANDS: a glance at a card is a second or two, and the tokens leave after it; whoever
 * reads on has cut them with their own press. (Bounded: a host counts on its wave — a landing, a sitting's stage — and the game
 * never waits for a reader.)
 */
export const LOOK_PATIENCE_MS = 2_500;
const VEIL_LOOK_MS = 40;

/** A full-screen look stands over a place these tokens are to land on — a rival's chip in the strip as much as the player's rail. */
function veiled(run: ResourceTransferRun): boolean {
  return typeof document !== 'undefined' &&
    document.querySelector(`${FULLSCREEN_OVERLAYS}, ${PLAYER_SCREEN_SELECTOR}`) !== null &&
    run.specs.some((spec, i) => transferHomeState(run, spec, i) !== 'painted');
}

/**
 * …or a home STANDS and is only faded: the interface is coming back (the terraformed ceremony's return is a transition the page starts
 * when it paints, and its flag a beat of the clock — on a page that dropped 690 ms the flag was down and the rail at half its ink:
 * the last step's rating had nowhere to land, CI's E2E 51885217601). The same short wait; a home that stays away is said so.
 */
function fading(run: ResourceTransferRun): boolean {
  return run.specs.some((spec, i) => transferHomeState(run, spec, i) === 'faded');
}

/** …and the player is about to take it down with a press: a view they opened, or the wire's alert, which A dismisses. */
function liftedByPress(run: ResourceTransferRun): boolean {
  return veiled(run) && document.querySelector(`${PLAYER_SCREEN_SELECTOR}, .con-alert`) !== null;
}

/**
 * THE LOOK LIFTS BEFORE THE TOKENS LEAVE (#501 — Colony Trade Hub's M€ over a card viewer in its last 200 ms: the viewer was closed by
 * every book, its veil still stood over the rail, and the tokens had nowhere to land). Only while such an overlay is on screen
 * and a home is hidden. A look that stands is waited for longer (`LOOK_PATIENCE_MS`): fourteen of the twenty-four tokens one
 * wide pass left untold (CI 51839136792) had left under a card the player was glancing at.
 */
async function lookLifted(run: ResourceTransferRun): Promise<void> {
  for (let ms = 0; (veiled(run) || fading(run)) && ms < (liftedByPress(run) ? LOOK_PATIENCE_MS : motionCeilingMs(VEIL_LIFT_MS)); ms += VEIL_LOOK_MS) {
    if (!await consoleSessionScope().sleep(VEIL_LOOK_MS)) {
      return;
    }
  }
}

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
export async function runToldTransfers(cls: StoryClass, subject: string, run: ResourceTransferRun, stage: FlightStage = PLAYERS_SCREEN): Promise<void> {
  if (run.specs.length === 0) {
    await runResourceTransfers(run);
    return;
  }
  const story = cls.open({units: run.specs.length, stage});
  /** The player has ended the scene these tokens belong to: what they were to pay is let go, and nothing leaves. */
  const endedByPlayer = (): boolean => {
    const cut = stage.takenDown?.();
    if (cut === undefined) {
      return false;
    }
    run.specs.forEach((spec) => run.onArrive?.(spec));
    story.cut(cut);
    run.onLeft?.();
    return true;
  };
  if (endedByPlayer()) {
    return;
  }
  // (Asked first: with no look over the rail the tokens leave in the caller's own step, as they always did.)
  if (veiled(run) || fading(run)) {
    await lookLifted(run);
    // (Asked again: they ended it while its tokens waited for their look to close — two presses over a risen card, #535.)
    if (endedByPlayer()) {
      return;
    }
  }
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
      // (Folded between the ask and the birth: the same press, the same word. A screen of theirs over the homes is the units' own — `waveUnits`.)
      const folded = stage.takenDown?.();
      if (folded !== undefined && story.ended === undefined) {
        story.cut(folded);
      }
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
