/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE START's SOURCE SEAT — its ONE FUNNEL (docs/claude/console/start-first-action.md § THE SEAT HAS ONE OWNER): a
 * card comes into the seat and leaves it one operation at a time, whoever asks. The flights themselves are the
 * scene's (`ConsoleStartScene`: `emergeFlight`, `settleFlight`); what is here is their order, who owns the seat, and
 * the HAND-OVERS between them.
 *
 * A HAND-OVER IS ONE TURN (FREEZE ZERO — the autopilot's `opening-disagree`, game 170002). The scene says what it
 * serves from what moves and what stands (`startServesOf`), and every flush between two writes is a reading of it. A
 * stage that had begun while its card was not flying yet, a card that had landed while its briefing did not stand yet,
 * and the same two on the way back, each read as «the start serves nothing» under a live question — the state the
 * start's watchdog and its director cure. So what takes over is written in the very turn its predecessor ends:
 *  · an operation says it is STARTING (motion) in its caller's turn, and the flight that starts takes that over;
 *  · what its end MEANS is written by the end itself: a landing's `seated` (the stage stands) on every road to the
 *    seat, a settle's `home` (the stage is gone);
 *  · an end hands over to the operation that waits next.
 *
 * STARTING IS NEVER A WAIT FOR ANOTHER OPERATION. It is said by an operation that runs, or runs in the next microtask,
 * and every wait of a running one has its own bound. One QUEUED behind another says nothing — behind one that never
 * ends, its stage has to read as serving nothing, or the watchdog that cures it (`healStrand`) would never see it.
 *
 * No DOM, no timers: spec'd under the server runner (`tests/console/startSeat.spec.ts`).
 */
import {ref, Ref} from 'vue';
import {CardName} from '@/common/cards/CardName';

/** Who owns the seat (§ THE SEAT HAS ONE OWNER has the table). */
export type SeatOwner = 'effect' | 'firstAction' | 'bonus';

/** What a rise says of itself: `flying` — its flight has started; `seated` — the card stands in the seat, flown or not. */
export type SeatRise = {flying: () => void, seated: () => void};

/** What a settle says of itself: `flying` — the card has started to leave; `home` — the seat is free. */
export type SeatSettle = {flying: () => void, home: () => void};

/** The scene's side of the seat. What it is told to say, it says in the very turn it becomes true. */
export type SeatFlights = {
  /** The seat holds (or is receiving) this card. */
  holds(card: CardName): boolean,
  /** Some card is in the seat, or on its way into it. */
  occupied(): boolean,
  /** The card's rise into the seat. */
  emerge(card: CardName, say: SeatRise): Promise<void>,
  /** The seat's card goes home. */
  settle(say: SeatSettle): Promise<void>,
  /** An operation threw: a flight is a visual transition, and the next one goes on. */
  failed(error: unknown): void,
};

export type SeatTake = {
  /** What has to stand before this take can begin, awaited inside its operation. It must have its own bound. */
  prepare?: () => Promise<void>,
  /** What the card's landing means — written in the turn it lands. */
  seated?: () => void,
};

export type SeatRelease = {
  /** What the free seat means — written in the turn it comes free. */
  home?: () => void,
};

export type StartSeat = {
  /** Whose the seat is; `undefined` — nobody's. */
  owner: Ref<SeatOwner | undefined>,
  /** An operation is under way and nothing flies yet. It is motion: the operation runs, and each wait of it is bounded. */
  starting: Ref<boolean>,
  /**
   * TAKE the seat for `card`. Idempotent: a seat that holds (or is flying) the card answers at once — an EFFECT's
   * take never overrides a stage's ownership of its own card (the corporation's own draw asks for the seat the stage
   * already gave it). Another card seated YIELDS first (the merger handover, a previous effect's settle lagging the
   * quieted server): settle, then the emerge — one operation.
   */
  take(owner: SeatOwner, card: CardName, meant?: SeatTake): Promise<void>,
  /**
   * RELEASE the seat — its card goes home into «РАЗЫГРАНО». Refused for a foreign owner: the claim's release
   * (`'effect'`) may not settle the corporation a standing stage seated, which is exactly how the card used to fly
   * home under the player's briefing and rise again a beat later.
   */
  release(owner: SeatOwner, meant?: SeatRelease): Promise<void>,
  /** The seat was put right by hand (the watchdog's heal): whatever ran or waited is over, and the next one starts. */
  reset(): void,
};

export function createStartSeat(flights: SeatFlights): StartSeat {
  const owner = ref<SeatOwner | undefined>(undefined);
  const starting = ref(false);
  /** The last operation asked for, until it ends. */
  let last: Promise<void> | undefined;
  /** How many operations wait for one before them. */
  let waiting = 0;
  /** `reset` ends an era: an operation of an era that is over says nothing and starts nothing. */
  let era = 0;

  /** The seat's turn goes to the operation that waits next (it runs at once), or to nobody. */
  function handOver(): void {
    starting.value = waiting > 0;
  }

  /** `moves` — it will move something: one that moves nothing has nothing to say before it runs. */
  function operation(moves: boolean, run: (mine: () => boolean) => Promise<void>): Promise<void> {
    const born = era;
    const mine = (): boolean => era === born;
    const before = last;
    if (before !== undefined) {
      waiting++;
    } else if (moves) {
      starting.value = true; // (nothing runs: this one does, in the next microtask)
    }
    const ended: Promise<void> = (before ?? Promise.resolve()).then(async () => {
      if (!mine()) {
        return;
      }
      if (before !== undefined) {
        waiting--;
      }
      try {
        await run(mine);
      } catch (error) {
        flights.failed(error);
      }
      if (mine()) {
        handOver();
        if (last === ended) {
          last = undefined;
        }
      }
    });
    last = ended;
    return ended;
  }

  return {
    owner,
    starting,
    take: (by, card, meant = {}) => operation(true, async (mine) => {
      starting.value = true;
      if (meant.prepare !== undefined) {
        await meant.prepare();
        if (!mine()) {
          return;
        }
      }
      const seated = (): void => {
        if (mine()) {
          handOver();
          meant.seated?.();
        }
      };
      if (flights.holds(card)) {
        if (by !== 'effect' || owner.value === undefined) {
          owner.value = by;
        }
        seated();
        return;
      }
      if (flights.occupied()) {
        // (The card before goes home inside this take: the take goes on starting until its OWN card flies.)
        await flights.settle({flying: () => undefined, home: () => undefined});
        if (!mine()) {
          return;
        }
      }
      owner.value = by;
      await flights.emerge(card, {
        flying: () => {
          if (mine()) {
            starting.value = false;
          }
        },
        seated,
      });
    }),
    release: (by, meant = {}) => operation(flights.occupied() && (owner.value === undefined || owner.value === by), async (mine) => {
      if (owner.value !== undefined && owner.value !== by) {
        return;
      }
      await flights.settle({
        flying: () => {
          if (mine()) {
            starting.value = false;
          }
        },
        home: () => {
          if (mine()) {
            handOver();
            meant.home?.();
          }
        },
      });
      if (mine()) {
        owner.value = undefined;
      }
    }),
    reset: () => {
      era++;
      last = undefined;
      waiting = 0;
      starting.value = false;
    },
  };
}
