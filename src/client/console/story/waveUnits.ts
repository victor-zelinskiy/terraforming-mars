/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A WAVE OF TOKENS TOLD BY ITS STORY (FREEZE ZERO, stage 8 — docs/claude/console/freeze-zero/PLAN.md § 8). The bridge
 * between the transfer engine's three words of one flight (`onDegrade` · `onTouchdown` · the run's own resolution) and
 * the units of a story: the opening's bonus gain wrote it first (issue #161), and every teller whose promise is a token
 * hands its run these three — the order the engine speaks in is known here alone.
 */
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {PLAYER_SCREEN_SELECTOR} from '@/client/console/consoleLiveness';
import {isConsoleAlertActive} from '@/client/console/consoleSystemAlertState';
import {asideFrameIdentities, foldedSince, liveFrameIdentities, takenUpSince} from '@/client/console/consoleWorkspaceStack';
import {playersOwnScreen} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import type {TransferDegradeReason} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import type {TransferFlightReport} from '@/client/console/resourceTransfer/resourceTransferDirector';
import {PLACE_NOT_MOUNTED, saysNotInDocument} from '@/client/console/resourceTransfer/transferEndVisible';
import type {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import type {Story} from '@/client/console/story/storyBook';
import type {PlayerCut} from '@/common/diagnostics/stories';
import {isTold, StoryVerdict, transferDegraded, transferTouchdown} from '@/client/console/story/storyWitness';

const PLACE_LOST: ReadonlySet<TransferDegradeReason> = new Set(['no-source', 'no-destination', 'source-gone', 'destination-gone']);

/**
 * Is it a screen of the PLAYER's own that hides the place? One painted over the whole interface (a look, the quick wheel) hides every place;
 * a workspace they opened and may close (`playersOwnScreen`, the shell's word) hides what it COVERS — a row of the rail beside it that is not
 * there is the game's defect. So does a page they had set aside and TOOK UP under the wave (`takenUp`), a phase's own frame too: «Back to the
 * sitting» over the board a rival's tile was paying from (#560). `detail` — the engine's words for what hid the end (`undefined`: it was lost in the air, and nothing says by what).
 */
function hiddenByPlayer(detail: string | undefined, takenUp: boolean): boolean {
  if (typeof document !== 'undefined' && document.querySelector(PLAYER_SCREEN_SELECTOR) !== null) {
    return true;
  }
  return (takenUp || playersOwnScreen() !== undefined) && (detail === undefined || detail === PLACE_NOT_MOUNTED || detail.includes('covered by') || detail.includes('(empty'));
}

/**
 * THE WAVE's UNITS — each spec of the wave ends the story's unit ONCE, by the engine's own word: TOLD only by its own
 * touchdown (`transferTouchdown` — the report the engine reads for its end sentinels); a flight never flown by the
 * engine's degrade (`transferDegraded`). A lost end's degrade waits for the report that follows it in the same
 * handler (the report is the truer word — a token its catch-up absorbed before it left its source is reported lost
 * AND unflown). A safety that fired and the late touchdowns behind it: the first word stands. The run resolved and a
 * unit no word reached: it is ended now — never left standing.
 * A TOKEN WHOSE PLACE WENT UNDER A SCREEN THE PLAYER OPENED is skipped by their choice (the owner, 2026-12-26 — `cut look`), whoever tells it
 * and whenever it happened: before the birth, at it, in the air (`hiddenByPlayer`). So is one a SYSTEM MESSAGE stood over (`cut alert` — #571, #514: the
 * network was lost as a rival's tile paid, and the seat's chip lay under the message).
 * `subject` — whose tokens they are (a card, a seat): an untold unit's words begin with it, or the line names a wave of
 * nobody's.
 */
export function waveUnits(story: Story, specs: ReadonlyArray<ResourceTransferSpec>, subject = ''): {
  /** `detail` — what hid the end it asked for, in the engine's words (`.con-res__row (covered by …)`): the line of an untold token names it. */
  degraded: (spec: ResourceTransferSpec, why: TransferDegradeReason, detail?: string) => void,
  touchedDown: (spec: ResourceTransferSpec, report: TransferFlightReport, safetyFired: boolean) => void,
  /** The run has resolved: a unit no word reached is ended now — but one still on its way (`inFlight`: a token that waits for its surface to leave) keeps its own touchdown. */
  close: (inFlight?: ReadonlySet<ResourceTransferSpec>) => void,
} {
  const ended = new Set<ResourceTransferSpec>();
  const pending = new Map<ResourceTransferSpec, TransferDegradeReason>();
  /** What the engine saw in the place of a source that was gone. */
  const found = new Map<ResourceTransferSpec, string>();
  // The story's end, HEARD (its scope's end — the teller's own record, never a read of the book): from then on a unit of
  // the wave has nothing to end.
  let over = false;
  story.scope.onEnd(() => {
    over = true;
  });
  const end = (spec: ResourceTransferSpec, verdict: StoryVerdict): void => {
    if (ended.has(spec)) {
      return;
    }
    ended.add(spec);
    pending.delete(spec);
    // (A story that ended by another word — the game screen left — takes no unit of a wave that outlived it.)
    if (!over) {
      const instead = found.get(spec);
      const what = isTold(verdict) ? '' : `${verdict.what ?? verdict.untold}${instead !== undefined && verdict.untold === 'no-source' ? ` (${instead.slice(0, 220)})` : ''}`;
      story.unit(isTold(verdict) ? verdict : {...verdict, what: subject === '' ? what : `${subject} — ${what}`});
    }
  };
  /** The pages on the stage as the wave sets out: one of them folded by the player takes its tokens' places with it. */
  const stood = liveFrameIdentities();
  const aside = asideFrameIdentities();
  /** Is it the PLAYER who took the place away — by a screen of theirs over it, or by folding the page it was on? */
  const takenByPlayer = (detail: string | undefined): PlayerCut | undefined =>
    foldedSince(stood) ? 'collapse' : isConsoleAlertActive() ? 'alert' : hiddenByPlayer(detail, takenUpSince(aside)) ? 'look' : undefined;
  /** The player's cut ends the whole story: what the rest of the wave says after it is nobody's. */
  const cutByPlayer = (spec: ResourceTransferSpec, by: PlayerCut): void => {
    ended.add(spec);
    pending.delete(spec);
    story.cut(by);
  };
  return {
    degraded: (spec, why, detail) => {
      // (Of a source that was gone at the birth the engine knows what it found there — said, never the question whose screen it was.)
      const by = PLACE_LOST.has(why) && !over && !ended.has(spec) ? takenByPlayer(why === 'source-gone' ? undefined : detail) : undefined;
      if (by !== undefined) {
        cutByPlayer(spec, by);
        return;
      }
      if (why === 'source-gone' || why === 'destination-gone') {
        if (why === 'source-gone' && detail !== undefined) {
          found.set(spec, detail);
        }
        pending.set(spec, why);
        return;
      }
      const verdict = transferDegraded(why);
      end(spec, detail === undefined || isTold(verdict) ? verdict : {
        ...verdict, what: `${verdict.what ?? verdict.untold} (${detail.slice(0, 220)})`, ...(saysNotInDocument(detail) ? {absent: true} : {}),
        // (The wave's own safety hands over what the page gave it: a proof, as a flight's report has one.)
        ...(why === 'stalled' ? {starved: detail} : {}),
      });
    },
    touchedDown: (spec, report, safetyFired) => {
      const under = report.paintedUnder?.[0]?.under;
      const by = (report.end === 'lost' || under !== undefined) && !safetyFired && !over && !ended.has(spec) ? takenByPlayer(under && `covered by ${under}`) : undefined;
      if (by !== undefined) {
        cutByPlayer(spec, by);
        return;
      }
      end(spec, transferTouchdown(report, safetyFired));
    },
    close: (inFlight) => {
      for (const spec of specs) {
        if (inFlight?.has(spec) === true) {
          continue;
        }
        const lost = pending.get(spec);
        if (lost !== undefined) {
          end(spec, transferDegraded(lost));
        } else if (!over && ended.size === 0 && consoleReducedMotionActive()) {
          // (The setting turned on between the promise and the flight: the engine flew nothing — by design.)
          story.design('reduced-motion');
        } else {
          end(spec, {untold: 'interrupted', shown: 'ticked', what: 'the wave returned without its verdict'});
        }
      }
    },
  };
}
