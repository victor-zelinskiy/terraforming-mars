/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A CUT RUN NEVER ACTS AGAIN — THE RUN OF THE CARD-REACTION CHAIN (FREEZE ZERO · B2 — the box's game 3025 on the pin
 * `74910b95e2`, `fp-count2`, class `reaction-identity/foreign-face/stranded-lift`). The chain's run used to be an integer
 * (`epoch`) that every continuation compared by hand after SOME of its awaits: the standalone step awaited its settle
 * beat and receded with no look at it — B «Свернуть» had cut the chain inside that beat, and the dead step asked
 * Poseidon's place to settle a second time and set the identity sentinel talking about a face nobody had settled. It
 * was the fourth form of one class, cured pointwise three times before it (the phase's one writer — the box's game
 * 1431; the rise «belongs to the chain it started in» — #32 – #38; the recede's own sample of the epoch — PC02 · GQ);
 * and the attached flight's staggered rises and recedes started through a delayed call that fired whatever had
 * happened meanwhile.
 *
 * THE LAW, BY CONSTRUCTION: a run of the chain (a standalone chain's play, a host flight's faces) is a SCOPE of the flow
 * tree (architecture v2, sentence 3), and its BODY is a generator the run DRIVES:
 *   · `yield* run.step(work)` is the ONE way a body waits. The driver asks the run IN THE VERY TURN IT RESUMES THE BODY —
 *     the question and the resumption are one synchronous call, so nothing can come between them: once the run is cut
 *     the body never resumes, it leaves through its `finally` (where only releases stand). An `await` could not keep
 *     this: an awaited promise resumes its body one microtask AFTER it settles, and a cut that ran in between (a
 *     watcher's navigation hurry inside Vue's flush, an unmount) let the cut run act once more — PROBE A – D of the
 *     law's own attack: a face lifted after the cut and never settled, a stale reactor that turned the next chain's
 *     first press into a hurry (PL-1799), the place asked twice on the 3025 road itself. And whatever a body hands a
 *     step is evaluated in that same resumed turn: a settle, a lift, a seat is STARTED only while the run stands;
 *   · `yield* run.later(ms, what, () => body)` is the one delayed turn — a call on the motion clock OWNED by the run's
 *     scope (`motionBeat`): the cut takes it back, the body never starts;
 *   · `yield* run.all(bodies)` plays bodies of the run side by side — each driven by the same law;
 *   · `run.hook(fn)` is a callback handed to another module (a token's touchdown, a degrade) — it acts only while the
 *     run stands;
 *   · `run.signal` is handed to whoever waits FOR the run (a place waiting for its face): aborted when the run ends.
 * The cut (`ReactionRuns.cut`) ends every run that stands, and a run begun before it that never played never opens.
 * The guard: `tests/console/cardReactionRunLaw.spec.ts` (a run function is a body the run drives; no await, delayed call,
 * `.then` or unwrapped callback in run code); the property by state: `tests/client/console/cardReactionRunCut.spec.ts`
 * and `cardReactionCutAtEveryTick.spec.ts` (a cut at every microtask of the chain's road).
 */
import {FlowScope} from '@/client/console/kernel/flowScope';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {motionBeat} from '@/client/console/session/sessionWaits';

/** The rejection a body of a run that no longer stands ends with — the run's own END, caught by `play`, never an error. */
class ReactionRunCut extends Error {}
const CUT = new ReactionRunCut('the card-reaction run was cut');

/**
 * A BODY OF A RUN — a generator the run drives. It hands the driver only what `run.step` yields (the work it waits for)
 * and is resumed with that work's value — by the driver, in the turn the driver asks the run.
 */
export type RunBody<T> = Generator<unknown, T, unknown>;

export type ReactionRun = {
  /** What the run is — `chain` (the standalone chain) or `flight` (a host's answer flight). */
  readonly label: string;
  /** Aborted when the run ends — handed to a place whose emergence WAITS: it never lifts for a run that ended. A CUT leaves its reason on it. */
  readonly signal: AbortSignal;
  /**
   * THE RUN'S SCOPE while it stands (`undefined` before its first play and once it ended) — handed to a module whose
   * motion the run waits for (the stage's rise): that module's waits are then rows of the run, and its end ends them.
   */
  owner(): FlowScope | undefined;
  /** The run stands: not cut, not ended (a run not played yet stands while no cut came since it was begun). */
  stands(): boolean;
  /**
   * THE ONE WAY A BODY OF THE CHAIN WAITS — `yield* run.step(work)`: `work`'s value. The body is resumed by the run's
   * driver in the very turn it asks the run; once the run does not stand — cut, ended, its session gone — the body never
   * resumes: it leaves through its `finally`.
   */
  step<W>(work: W): RunBody<Awaited<W>>;
  /**
   * A TURN ON THE MOTION CLOCK THAT BELONGS TO THE RUN (a stagger beside GSAP) — `yield* run.later(ms, what, () => body)`:
   * the body starts `ms` of GSAP time from now — and never once the run ended (its scope takes the call back).
   */
  later<T>(ms: number, what: string, task: () => RunBody<T>): RunBody<T>;
  /** Bodies of the run played SIDE BY SIDE — `yield* run.all(bodies)`: their values, each body driven by the run's law. */
  all<T>(bodies: ReadonlyArray<RunBody<T>>): RunBody<Array<T>>;
  /** A callback handed to ANOTHER module (a token's touchdown, a degrade): it acts only while the run stands. */
  hook<A extends Array<unknown>>(fn: (...args: A) => void): (...args: A) => void;
  /**
   * Play a BODY of the run: it starts only while the run stands (the scope opens with the first body, in the session
   * that stands then); it is over when it returns — or when the cut dropped it (the cut is the run's end, never the
   * body's error). Any other throw is the body's own and propagates.
   */
  play(body: () => RunBody<void>): Promise<void>;
  /** The run is over — its own ending (idempotent). */
  end(): void;
};

export type ReactionRuns = {
  /** A new run of the current generation — its scope opens with its first `play`. */
  begin(label: string): ReactionRun;
  /**
   * THE CUT: every run that stands ends at once — a body it drives never resumes, a turn it scheduled is taken back, its
   * signal aborts — and a run begun before the cut that never played never opens.
   */
  cut(reason: string): void;
  /** The cut generation now (a hurry is one per generation). */
  generation(): number;
  /** The runs that stand right now. */
  standing(): ReadonlyArray<ReactionRun>;
};

export type ReactionRunsOptions = {
  /**
   * A run's scope ended by its OWNER (the game screen left under it) — neither its own `end` nor a cut: the director
   * brings itself to rest (its abort), exactly once per such end.
   */
  orphaned?: (run: ReactionRun) => void;
};

/** The registry of the chain's runs — one per director; it owns the cut generation. */
export function reactionRuns(options: ReactionRunsOptions = {}): ReactionRuns {
  let generation = 0;
  let cutting = false;
  /** The runs that stand, each with the way the cut ends it. */
  const live = new Map<ReactionRun, (reason: string) => void>();

  const begin = (label: string): ReactionRun => {
    const born = generation;
    const controller = new AbortController();
    let scope: FlowScope | undefined;
    let over = false;
    const finish = (reason?: string): void => {
      if (!over) {
        over = true;
        live.delete(run);
        controller.abort(reason);
      }
    };
    const stands = (): boolean => !over && born === generation && (scope === undefined || scope.ended === undefined);
    const open = (): FlowScope | undefined => {
      if (scope === undefined && stands()) {
        const opened = consoleSessionScope().open('scene', 'card-reaction-run');
        opened.detail = label;
        scope = opened;
        live.set(run, (reason) => {
          finish(reason);
          opened.end({how: 'cancelled', reason});
        });
        opened.onEnd(() => {
          const byOwner = !over && !cutting;
          finish();
          if (byOwner) {
            options.orphaned?.(run);
          }
        });
      }
      return stands() ? scope : undefined;
    };
    /**
     * THE DRIVER — the one place a body of the run is resumed. It asks the run and resumes the body in ONE synchronous
     * call (`resume`), so a cut can land before the question or after the body's next wait, never between them. A body
     * whose run does not stand is RETURNED (its `finally` blocks run — the releases) — in a turn of its own after the
     * cut, never inside the cut's synchronous half (the cut releases the batch and the queue itself, after its runs end).
     */
    const drive = <T>(body: RunBody<T>): Promise<T> => new Promise<T>((resolve, reject) => {
      const leave = (): void => {
        try {
          body.return(undefined as unknown as T);
        } catch (error) {
          reject(error);
          return;
        }
        reject(CUT);
      };
      const resume = (input: {value: unknown} | {error: unknown}): void => {
        if (!stands()) {
          leave();
          return;
        }
        let next: IteratorResult<unknown, T>;
        try {
          next = 'error' in input ? body.throw(input.error) : body.next(input.value);
        } catch (error) {
          reject(error);
          return;
        }
        if (next.done === true) {
          resolve(next.value);
          return;
        }
        const owner = open();
        if (owner === undefined) {
          leave();
          return;
        }
        let woken = false;
        const wake = (result: {value: unknown} | {error: unknown}): void => {
          if (!woken) {
            woken = true;
            off();
            resume(result);
          }
        };
        // (The run's end wakes the body to leave — in a turn after the cut's own.)
        const off = owner.onEnd(() => {
          if (!woken) {
            woken = true;
            void Promise.resolve().then(leave);
          }
        });
        Promise.resolve(next.value).then((value) => wake({value}), (error: unknown) => wake({error}));
      };
      resume({value: undefined});
    });
    const run: ReactionRun = {
      label,
      signal: controller.signal,
      owner: () => (stands() ? scope : undefined),
      stands,
      * step<W>(work: W): RunBody<Awaited<W>> {
        return (yield work) as Awaited<W>;
      },
      * later<T>(ms: number, what: string, task: () => RunBody<T>): RunBody<T> {
        const owner = open();
        // (Owned by the run's scope: the cut takes the call back — the body never starts for a run that ended.)
        yield* run.step(new Promise<void>((due) => {
          if (owner !== undefined) {
            motionBeat(ms, what, due, owner);
          }
        }));
        return yield* task();
      },
      * all<T>(bodies: ReadonlyArray<RunBody<T>>): RunBody<Array<T>> {
        return yield* run.step(Promise.all(bodies.map((body) => drive(body))));
      },
      hook: <A extends Array<unknown>>(fn: (...args: A) => void) => (...args: A): void => {
        if (stands()) {
          fn(...args);
        }
      },
      play: async (body: () => RunBody<void>): Promise<void> => {
        if (open() === undefined) {
          return;
        }
        try {
          await drive(body());
        } catch (error) {
          if (!(error instanceof ReactionRunCut)) {
            throw error;
          }
        }
      },
      end: () => {
        const owned = scope;
        finish();
        owned?.end();
      },
    };
    return run;
  };

  return {
    begin,
    cut: (reason: string) => {
      generation++;
      cutting = true;
      try {
        for (const cancel of [...live.values()]) {
          cancel(`cut: ${reason}`);
        }
      } finally {
        cutting = false;
      }
    },
    generation: () => generation,
    standing: () => [...live.keys()],
  };
}
