/**
 * THE DECK'S TICKS GO ONE CARD PER FRAME (CI run 43066263512, `console-scientific-breakthrough` «actions»: the HUD
 * deck read 283 → 280 in ONE step — and on the green retry 283 → 281 → 280, the two thrown-away cards ticking in the
 * same task).
 *
 * A search's thrown-away cards leave the deck as a stream of GSAP beats scheduled from one start; on a starved frame
 * every beat starts on the same tick and their «drawn» calls fire in one task — the counter's writes merge into one
 * repaint. And the stream's stall net runs on the wall clock while the peels run on GSAP's lag-smoothed clock, so on
 * a long frame it handed the deck to the owner's flight (which RELEASES the hold to the server's number) before a
 * single peel had ticked — every thrown card then ticked a released counter: nothing. Both are animations.md law 1 / 2
 * in the counter's own terms: a card's departure is ONE tick, in its own frame, and a backstop catches the stream up
 * card by card — never in one jump.
 *
 * The pacer is pure: `owe()` records a card that has left (the first tick is written at once — the departure IS the
 * event); every further one waits a frame of its own; `whenDrained(run)` runs a frame AFTER the last tick was written,
 * so whatever the owner does next (the found card's flight releasing the hold) never shares the last tick's repaint.
 *
 * ON THE KERNEL (FREEZE ZERO, stage 3 — every wait bounded and owned): the pump is ONE frame loop of its OWNER's scope
 * (`everyFrame` — the scene's scope: a teardown takes it back), and a frame that never comes is a `guarantee` beside it.
 * The pump re-armed itself on a bare frame before, with nothing behind it: on a page that does not paint (an occluded
 * window, a suspended TV, a starved compositor between two paints) the ticks after the first stood, and so did
 * `whenDrained` — and what it releases is the owner's flight (the composer launches the found cards on it). Now:
 *  · NO FRAME FOR `DECK_TICK_NO_FRAME_MS` — the page is not painting, so nobody sees a counter move: the pacer writes
 *    what it still owes and lets the owner go. The net is re-armed by every frame, so a page that paints — however
 *    slowly (a software-rastered 4K frame runs past 500 ms) — never reaches it, and keeps one tick per frame;
 *  · THE OWNER ENDED (the scene torn down, the game screen gone) — the pacer lets go and writes nothing: the owner is
 *    told it is drained (its release is idempotent), and the counter is the hold's to put right.
 */
import {FlowScope} from '@/client/console/kernel/flowScope';

export interface DeckTickPacer {
  /** `n` cards have left the deck — tick them, one per frame. */
  owe(n?: number): void;
  /**
   * Run once every owed tick has been written AND painted (the frame after the last). At once when nothing is owed;
   * when no frame comes for `DECK_TICK_NO_FRAME_MS`, or the owner ends, at that moment.
   */
  whenDrained(run: () => void): void;
  /** Ticks written so far. */
  readonly ticked: number;
}

/**
 * How long the pump waits for ANY frame before it reads the page as not painting. Twice GSAP's lag-smoothing threshold
 * (a frame over 500 ms is a starved one — the CI box without a GPU paints those, and every one of them must still carry
 * its own tick): a page that has not painted for a second shows nobody a counter.
 */
export const DECK_TICK_NO_FRAME_MS = 1_000;

export function createDeckTickPacer(opts: {
  /** Write ONE tick (the held count falls by one, the deck's own settle). */
  tick: () => void,
  /** The scope the pump's frames stand in (the scene's — torn down with it). */
  owner: FlowScope,
}): DeckTickPacer {
  const {owner} = opts;
  let owed = 0;
  let ticked = 0;
  /** The pump's frame loop while it runs (`undefined` — drained). */
  let stopPump: (() => void) | undefined;
  let disarmNoFrame: () => void = () => {};
  const waiting: Array<() => void> = [];
  const write = (): void => {
    owed--;
    ticked++;
    opts.tick();
  };
  /** Nothing is owed any more: the pump stops and whoever waits for the drain is told. */
  const drained = (): void => {
    stopPump?.();
    stopPump = undefined;
    disarmNoFrame();
    disarmNoFrame = () => {};
    for (const run of waiting.splice(0)) {
      run();
    }
  };
  /** The net's release: no frame came (catch the stream up, then drain) — or the owner ended (drain, write nothing). */
  const noFrame = (): void => {
    if (owner.ended === undefined) {
      while (owed > 0) {
        write();
      }
    } else {
      owed = 0;
    }
    drained();
  };
  const armNoFrame = (): void => {
    disarmNoFrame();
    disarmNoFrame = owner.guarantee(DECK_TICK_NO_FRAME_MS, 'the discard stream\'s ticks — no frame came', noFrame);
  };
  /** One frame of the pump: one owed tick — or, owing nothing, the drain (a frame AFTER the last tick). */
  const frame = (): boolean => {
    if (owed === 0) {
      drained();
      return false;
    }
    write();
    armNoFrame();
    return true;
  };
  return {
    owe(n = 1): void {
      if (n <= 0) {
        return;
      }
      owed += n;
      if (stopPump === undefined) {
        write();
        stopPump = owner.everyFrame('a tick of the discard stream', frame);
        armNoFrame();
      }
    },
    whenDrained(run: () => void): void {
      if (stopPump === undefined && owed === 0) {
        run();
        return;
      }
      waiting.push(run);
    },
    get ticked(): number {
      return ticked;
    },
  };
}
