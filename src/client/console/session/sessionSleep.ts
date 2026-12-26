/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE MACHINE SLEPT IN THE MIDDLE OF A SCENE (FREEZE ZERO, 2026-12-27 — the census's way `lid`). The player answers and closes the lid;
 * three hours later every bound of every wait is over in one instant. The answer's scene was abandoned as one that never ended, holds were
 * expired as leaked, and a healthy game filed three defects.
 *
 * What plays while the player is away by their own act is SKIPPED BY THEIR CHOICE (the owner, 2026-12-26). So the page that wakes with a
 * scene in the air opens anew on the table as it is, before any net has counted the sleep (`flowClock.wakefulClock`). A page that slept
 * AT REST goes on where it stood: the question, the cursor, a choice half laid out.
 */
import {activeAnimationHoldLabels} from '@/client/components/presentation/animationHold';
import {navigateWithCurtain} from '@/client/console/loadingScreenState';
import {whenWoken} from '@/client/console/kernel/flowClock';
import {submitInFlight} from '@/client/console/session/pressState';

/** What of the game was in the air: an answer on its way or on stage, a blocking scene. */
function sceneInTheAir(): Array<string> {
  return [...(submitInFlight() ? ['the answer'] : []),
    ...activeAnimationHoldLabels().filter((label) => label.endsWith('[blocking]')).map((label) => label.replace('[blocking]', ''))];
}

/** The game screen's own watch, for as long as its transport lives. Returns the end of it. */
export function watchSleep(): () => void {
  return whenWoken((sleptMs) => {
    const cut = sceneInTheAir();
    if (cut.length === 0) {
      return false;
    }
    if (navigateWithCurtain(window.location.href, 'sync')) {
      console.warn(`[transport] reload — the machine slept ${Math.round(sleptMs / 60_000)} min in the middle of a scene: ${cut.join(' · ')}`);
    }
    return true;
  });
}
