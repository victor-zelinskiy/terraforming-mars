/*
 * A TOKEN SETS OUT ONCE ITS PLACE IS SEEN.
 *
 * The card that receives is brought on stage for its tokens: it surfaces with the scene, or steps forward out of the shade as
 * its wave's turn comes. Both are CSS motions, and the wave used to be sent off by a clock of its own beside them (340 ms
 * for a pose of 280). On a frame that takes longer than that the token was refused by the law of visible ends — the card still
 * stood at 46 % of its ink — and the counter ticked with nothing flown: Titan's settlement bonus on every attempt, Miranda's
 * building bonus on one of two (E2E 2026-12-25). The wait is bound to its event: the place painted.
 *
 * It asks only of a card that IS on the page and not yet seen. One that is nowhere is not on its way: the flight says so by
 * its own door, at once.
 */
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {flowClock} from '@/client/console/kernel/flowClock';
import {transferHomePainted} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';

/** How often the place is looked at. */
export const PLACE_SEEN_LOOK_MS = 40;
/** How long a card that stands STILL and unseen is waited for: whatever keeps it so is not a motion that will end. */
export const PLACE_SEEN_STILL_MS = 600;
/** …and the whole wait, whatever moves. */
export const PLACE_SEEN_CEILING_MS = 2_500;

/** The run that waits: its sleep answers `false` when it ended first. */
type Sleeper = {sleep(ms: number): Promise<boolean>};

function facesOf(card: string): ReadonlyArray<HTMLElement> {
  if (typeof document === 'undefined') {
    return [];
  }
  return Array.from(document.querySelectorAll<HTMLElement>('[data-played-key]')).filter((el) => el.dataset.playedKey === card);
}

/** A finite motion of the element or of what it stands in is still to end (one the compositor has not begun included). */
function moves(el: HTMLElement): boolean {
  for (let n: Element | null = el; n !== null; n = n.parentElement) {
    const running = typeof n.getAnimations === 'function' ? n.getAnimations() : [];
    if (running.some((a) => a.playState !== 'finished' && a.playState !== 'idle' && Number.isFinite(Number(a.effect?.getComputedTiming().endTime ?? 0)))) {
      return true;
    }
  }
  return false;
}

/** The cards of `specs` that stand on the page and are not seen yet. */
function arriving(specs: ReadonlyArray<ResourceTransferSpec>): ReadonlyArray<HTMLElement> {
  return specs.flatMap((spec) => spec.targetCard === undefined || transferHomePainted(spec) ? [] : facesOf(spec.targetCard));
}

/** Resolves once every card `specs` land on is seen — at once when it is, or when it is not on the page at all. */
export async function placesSeen(specs: ReadonlyArray<ResourceTransferSpec>, run: Sleeper): Promise<void> {
  const begun = flowClock().now();
  let still = begun;
  for (let faces = arriving(specs); faces.length > 0; faces = arriving(specs)) {
    const now = flowClock().now();
    if (faces.some(moves)) {
      still = now;
    }
    if (now - still >= motionCeilingMs(PLACE_SEEN_STILL_MS) || now - begun >= motionCeilingMs(PLACE_SEEN_CEILING_MS)) {
      return;
    }
    if (!await run.sleep(PLACE_SEEN_LOOK_MS)) {
      return;
    }
  }
}
