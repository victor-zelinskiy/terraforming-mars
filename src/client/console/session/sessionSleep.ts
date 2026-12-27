/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE MACHINE SLEPT IN THE MIDDLE OF A SCENE (FREEZE ZERO, 2026-12-27 — the census's way `lid`). The player answers and closes the lid;
 * three hours later every bound of every wait is over in one instant. The answer's scene was abandoned as one that never ended, holds were
 * expired as leaked, and a healthy game filed three defects.
 *
 * What plays while the player is away by their own act is SKIPPED BY THEIR CHOICE (the owner, 2026-12-26). So the page that wakes with a
 * scene in the air opens anew on the table as it is (`flowClock.wakefulClock`). A page that slept AT REST goes on where it stood: the
 * question, the cursor, a choice half laid out. Neither counts the sleep: the page's own time stood still with it (`flowClock.pageNow`),
 * so what this watch does not know of (a turn of the bot between two of its cards, the opening on its way in) goes on from where it was.
 */
import {navigateWithCurtain} from '@/client/console/loadingScreenState';
import {whenWoken} from '@/client/console/kernel/flowClock';
import {sessionState} from '@/client/console/session/consoleSession';
import {submitInFlight} from '@/client/console/session/pressState';
import {screenHandoffHeldByPlayer, screenHandoffReasons} from '@/client/console/screenHandoff';

/**
 * What of the game was in the air: an answer on its way or on stage, and whatever the screen still OWES the player by the word of the one
 * director that knows it (`screenHandoff.ts`) — a scene, tokens, a card flying to the dock, a foreign tile not landed yet. The holds alone
 * do not say it: a page that slept in the beat BETWEEN two scenes had none (question 123 of the atlas: a tile owed to the board, its due
 * gone by while the machine slept). What waits for the player themselves, cards they read, is theirs, and nobody takes it from them.
 */
function sceneInTheAir(): Array<string> {
  return [...(submitInFlight() ? ['the answer'] : []), ...(screenHandoffHeldByPlayer() === undefined ? screenHandoffReasons() : [])];
}

let unwatch: (() => void) | undefined;

/**
 * The game screen's own watch, from its mount to its leaving. (Never the transport's: at the game's end the poll stops, and the scene of
 * the last answer still plays — question 28 of the atlas, the final greenery.)
 */
export function watchSleep(): void {
  unwatch?.();
  unwatch = whenWoken((sleptMs) => {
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

export function unwatchSleep(): void {
  unwatch?.();
  unwatch = undefined;
}

sessionState('sleep-watch', unwatchSleep, 451);
