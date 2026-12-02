/*
 * @console-shared LIVE — console native stands on this file.
 *
 * ConsoleRevealOverlay's MODULE state (docs/claude/vapor/RECIPES.md § R25). Inside `<script setup>` every top-level
 * statement runs once per INSTANCE, so the settlement table's handles live here — one registry per page, as they were.
 */
import {shallowReactive} from 'vue';

/**
 * THE SETTLEMENT TABLE's place bodies + their running turns — DOM/GSAP handles, never reactive state (one instance
 * per resolution; the overlay is the table's only renderer).
 */
export const placeBodies = new Map<number, HTMLElement>();
export const placeTurns = new Map<number, {kill: () => unknown}>();

/**
 * THE TAKE A DRAWN REVEAL OFFERS THE PLAYER RIGHT NOW — each mounted overlay's own word: its `takeState` is `ready`
 * (no turn, arrival or collection in flight, not parked, not peeking) and a card is still to take. A parked or busy
 * instance says no. Read where only the player's time may be excused: a first presentation's bound
 * (`announceWhoseTime.ts`). Reactive (the overlay's refs behind each word), so a cache that reads it never latches.
 * (A batch kept on screen for its closing step — Pluto's discard, every card taken — offers no TAKE: its A is the step,
 * and that time is read as the game's. Never excused, so it can only be named, never hidden.)
 */
const takeOffers = shallowReactive(new Map<number, () => boolean>());
let nextTakeOffer = 1;

export function registerRevealTakeOffer(offered: () => boolean): () => void {
  const id = nextTakeOffer++;
  takeOffers.set(id, offered);
  return () => {
    takeOffers.delete(id);
  };
}

export function drawnRevealOffersTake(): boolean {
  for (const offered of takeOffers.values()) {
    if (offered()) {
      return true;
    }
  }
  return false;
}
