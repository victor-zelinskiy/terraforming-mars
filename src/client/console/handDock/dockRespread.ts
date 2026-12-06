/**
 * THE DOCK'S RE-SPREAD STARTS ON ITS BIRTH FRAME'S CLOCK (`cardFlight/birthFrame` — a motion is born, then flown — for
 * the docked pack).
 *
 * When the hand's composition changes — two cards sold, the album folding — the pack re-spreads: each docked body
 * tweens to its new place, a 340 ms reaction. It was built where it was ASKED: in the task that tore the album down.
 * GSAP's clock stands at the tick before that task, so the tween had spent the task's whole length by its first
 * painted frame — 120 px of a 122 px travel at once, then a crawl (the motion census on the box, 2026-12-03:
 * `motion/jump/…con-handbody`, 72.7 and 122.2 px in one frame, the same two bodies in two passes).
 *
 * So a re-spread is only ASKED in that task, and BUILT in the continuation of the next tick:
 *
 *  · one pending re-spread at a time — a later ask, or anything else that seats the pack (`supersede`: a ride, an
 *    instant seat, another re-spread), makes the pending one a no-op: the pack is posed by its LAST word only;
 *  · a body that left the docked mode meanwhile (a flight took it) is not touched;
 *  · the wait is the birth frame's own bounded one — a page whose frames stopped still gets its poses — and its
 *    OWNER is whoever asks (`born`): the hand layer waits in its own scope, so the wait ends with the layer.
 *
 * THE PACK'S POSE RIDE GOES THROUGH THE SAME DOOR (2026-12-05). «→ compact» is asked in the very task that mounts the
 * surface the pack steps back for, and built there it had spent that mount by its first painted frame — 76 % of the
 * sink and the scale at once when the wheel opened the Parliament (a 173 ms task between two ticks). A ride is asked
 * as a re-spread is: the seat carries its own length, curve and stagger, and the layer builds no tween of a standing
 * body anywhere else (`tests/console/dockRideBirthGuard.spec.ts`).
 *
 * Nothing is submitted, held or released here: this is the start of a motion, and only that.
 */
export type RespreadSeat<T> = {
  /** The card whose body it is. */
  name: string,
  /** What the layer needs to build that body's tween (its element, its pose). */
  target: T,
};

export type DockRespread<T> = {
  /** Re-spread these bodies — built on the birth frame, unless superseded before it. */
  ask: (seats: ReadonlyArray<RespreadSeat<T>>) => void,
  /** The pack was posed by another word: a pending re-spread no longer applies. */
  supersede: () => void,
};

export function createDockRespread<T>(deps: {
  /** The body is still the pack's to move. */
  docked: (name: string) => boolean,
  /** Build one body's tween to its seat (it replaces whatever ran on that body). */
  tween: (seat: RespreadSeat<T>) => void,
  /** The birth frame, in the asker's own scope (`birthFrame(what, scope)`; a test's clock in a spec). */
  born: (what: string) => Promise<void>,
}): DockRespread<T> {
  let word = 0;
  return {
    supersede: () => {
      word++;
    },
    ask: (seats) => {
      const mine = ++word;
      void deps.born('the birth frame of the dock\'s re-spread').then(() => {
        if (mine !== word) {
          return;
        }
        seats.forEach((seat) => {
          if (deps.docked(seat.name)) {
            deps.tween(seat);
          }
        });
      });
    },
  };
}
