/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE LIVE PLACES OF THE FLIGHTS ARE READ IN ONE PHASE — before any pose of the frame is written.
 *
 * A flight on its final approach reads its live place on every frame (`finalApproach.ts`). A convoy is a dozen flights
 * in one tick, each writing its pose and the next one reading a rect: a read after a write makes the browser bring the
 * page up to date first, so N cards would cost N passes a frame — what a deal of fifteen cards cannot afford on a TV.
 * So a place a flight watches is read at the START of GSAP's tick (a prioritized ticker listener — it runs before the
 * root timeline renders any tween), all places in one pass over a page nothing has touched yet; a flight's `now()`
 * then answers from that pass.
 *
 *  · A watch needs no farewell: a place nobody asked about for a couple of ticks is dropped by the pass itself (a killed
 *    timeline never says goodbye), the pass leaves the ticker with its last place, and the session's end drops the rest.
 *  · `now(true)` reads the place directly — for the TOUCHDOWN frame, where the pose must be the place as it stands in
 *    this very frame (the pass saw it before this tick's own motions).
 *  · Outside a ticking frame (a spec that steps GSAP's clock by hand, the tick a watch is born in) there was no pass:
 *    `now()` reads directly. A read is never older than the tick it is asked in.
 *
 * ⚠ TWO LAWS OF GSAP'S TICKER the listener is written around (both read in `gsap-core`, 3.x):
 *  · a prioritized listener is `unshift`ed into the list — added INSIDE a tick it shifts the list under the dispatch
 *    loop, and the listener that was running (the root timeline's render) is called a second time in that tick. A
 *    flight asks from inside a tick, so the listener is added in a MICROTASK — after the loop, before the next tick;
 *  · the ticker goes to sleep only while the root's render is its ONLY listener: a listener that stayed for the page's
 *    life would keep GSAP producing frames on a still screen for the whole session. The pass removes itself with its
 *    last place (a removal inside the loop is the one mutation the loop is written for).
 */
import {gsap} from 'gsap';
import {sessionState} from '@/client/console/session/consoleSession';

type Entry = {read: () => unknown, value: unknown, passFrame: number, askedFrame: number};

const places = new Map<object, Entry>();
/** The pass is on the ticker, or on its way there (the microtask). */
let listening = false;
/** How many ticks a place stays watched after the last flight asked about it. */
const KEEP_TICKS = 2;

function pass(_time: number, _delta: number, frame: number): void {
  for (const [key, entry] of places) {
    if (frame - entry.askedFrame > KEEP_TICKS) {
      places.delete(key);
      continue;
    }
    try {
      entry.value = entry.read();
    } catch {
      entry.value = undefined; // an unreadable place is asked again on the next frame (`followPlace`)
    }
    entry.passFrame = frame;
  }
  if (places.size === 0) {
    gsap.ticker.remove(pass);
    listening = false;
  }
}

function listen(): void {
  if (listening) {
    return;
  }
  listening = true;
  // After the tick that asked, before the next one — never inside the dispatch loop (see the file's head).
  void Promise.resolve().then(() => {
    if (listening && places.size > 0) {
      // PRIORITIZED: ahead of the root timeline's own render — the pass reads a page no tween of this tick has written.
      gsap.ticker.add(pass, false, true);
    } else {
      listening = false;
    }
  });
}

export type PlaceWatch<T> = {
  /** The live place in this frame: from the frame's one pass — or read directly (`exact`, or no pass saw it yet). */
  now(exact?: boolean): T | undefined,
};

/**
 * WATCH a live place for a flight. `key` names the place (flights that land on one element share its read); by default
 * the reader itself.
 */
export function watchPlace<T>(read: () => T | undefined, key: object = read): PlaceWatch<T> {
  return {
    now(exact = false): T | undefined {
      const frame = gsap.ticker.frame;
      let entry = places.get(key);
      if (entry === undefined) {
        entry = {read, value: undefined, passFrame: -1, askedFrame: frame};
        places.set(key, entry);
      }
      entry.askedFrame = frame;
      listen();
      if (!exact && entry.passFrame === frame) {
        return entry.value as T | undefined;
      }
      return read();
    },
  };
}

/** How many places are watched right now (a spec's reading; 0 once the flights are over). */
export function watchedPlaces(): number {
  return places.size;
}

/** Is the pass on GSAP's ticker (a spec's reading: it must leave with its last place — the ticker sleeps only alone). */
export function placePassListening(): boolean {
  return listening;
}

/** Drop every watch — the game screen is leaving (a flight still in the air asks again and is watched again). */
export function resetPlaceReads(): void {
  places.clear();
  if (listening) {
    gsap.ticker.remove(pass);
    listening = false;
  }
}

sessionState('place-reads', resetPlaceReads, 612);
