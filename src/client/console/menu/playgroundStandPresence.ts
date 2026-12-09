/**
 * HOW MANY PLAYGROUND STANDS STAND MOUNTED. A stand (`ConsolePlaygroundStand`, `.cm-stand`, z 20000 — the chassis of
 * every dev showcase) stands above every console layer, the card viewer's veil (11890) included: opened from a stand,
 * the viewer's glass panels stood over the bright catalog and its names read through them (#378). While a stand is up
 * the menu's viewer host lifts its veil and its open flight over it (`con-zoom-veil--over-stand`).
 *
 * A COUNT the stands keep themselves, never a root-anchored `:has()` (a whole-document style recalc per animated frame —
 * `tests/styles/consoleRootHasGuard.spec.ts`): a deep link and the hub may each hold one for a beat.
 */
import {ref} from 'vue';

export const playgroundStandsOpen = ref(0);

/** A stand stood up. */
export function standOpened(): void {
  playgroundStandsOpen.value += 1;
}

/** A stand went down. */
export function standClosed(): void {
  playgroundStandsOpen.value = Math.max(0, playgroundStandsOpen.value - 1);
}
