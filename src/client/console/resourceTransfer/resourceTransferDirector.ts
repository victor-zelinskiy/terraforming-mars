/*
 * resourceTransferDirector — the GSAP hands of the resource-transfer
 * framework. Owns ONLY the DOM/tween work on one chip piece (the chip + its
 * contact-beat halo, mounted by ConsoleResourceTransferLayer):
 *
 *   the pop out of the source → ONE progress tween mapping the whole flight
 *   (position + the bloom-then-approach scale + a small unwinding tilt)
 *   through the model's arc → the two-frame touchdown settle → the contact
 *   beat (a pointed halo on the destination) → the absorb (`auto`) or the
 *   rest-on-target hold (`hold`, absorbed later by settleTransferChip).
 *
 * Physics discipline (the project flight rules): transform/opacity only,
 * geometry measured BEFORE the timeline, `will-change` scoped to the layer's
 * own classes, every entry point resolves (guarded budgets) and
 * `killTransferPiece` reverts everything. No game state, no Vue.
 */

import {beginCeilingWait} from '@/client/console/waitGraph/ceilingWait';
import {watchFrames} from '@/client/console/kernel/frameWitness';
import {flowClock} from '@/client/console/kernel/flowClock';
import {gsap} from 'gsap';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {motionBeat} from '@/client/console/session/sessionWaits';
import {motionMs} from '@/client/components/motion/motionTokens';
import {fullscreenCoverAt, unpaintedUnder} from '@/client/console/resourceTransfer/transferEndVisible';
import {
  TransferArcPlan, TransferCover, TransferLaunch, TransferPaintLayer, TransferPaintPlan, TransferPoint, TransferRect, transferArcPlan, transferArcPoint,
  transferCeilingFor, transferChipScaleAt, transferEndMoved, transferLiftBias, transferRetargetWeight, transferTurnBox, transferTurnDue,
  TRANSFER_POP_MS, TRANSFER_ARC_MS, TRANSFER_SETTLE_MS, TRANSFER_BEAT_MS, TRANSFER_QUICK_ABSORB_MS, TRANSFER_RETARGET_AT,
  TRANSFER_HANDOVER_FROM, TRANSFER_HANDOVER_MS,
} from '@/client/console/resourceTransfer/resourceTransferModel';

export type TransferStagePiece = {
  chip: HTMLElement,
  beat: HTMLElement | undefined,
  /** The receiver's ring (T06 — «адресат объявляет себя»): drawn over the destination from the token's birth to its touchdown. */
  expect?: HTMLElement,
  /**
   * THE TWO PAINTS (T12 / CA): put the token (`chip`) or its destination's marks (`end` — the contact beat and the
   * receiver's ring) into the lit layer or its shaded twin. The SAME element moves — its transform, its tweens and its
   * box are untouched (both layers are `fixed; inset: 0`): a handover is never a jump.
   */
  setLayer?: (part: 'chip' | 'end', layer: TransferPaintLayer) => void,
};

/**
 * What a token's paint is, asked once in its birth frame (`opts.paint`): its plan, the cover it was planned against,
 * and — asked at the handover — how much of the token's paint the dim over the board lets through RIGHT NOW (1 — nothing
 * dims the board: the surfacing needs no ramp; the shade on — about .3).
 */
export type TransferFlightPaint = {
  plan: TransferPaintPlan, cover: TransferCover, through?: () => number,
  /** The hull's members as they stand NOW (viewport px) — read live while an `up` turn is owed (`transferTurnDue`). */
  hull?: () => ReadonlyArray<TransferRect>,
};

/** Below this the surfacing ramps from the dim's paint; at or above it the token simply changes layer (no visible step). */
const SURFACING_RAMP_BELOW = 0.95;

/** The three moments the paint sentinel asks «is the token the topmost thing painted here?». */
export type TransferPaintMoment = 'birth' | 'approach' | 'touchdown';

export type TransferFlightOpts = {
  from: TransferPoint;
  to: TransferPoint;
  /** Position in the wave — drives the deterministic arc-lift separation. */
  index: number;
  /** Launch delay within the wave (already motion-scaled AND paced). */
  delayMs: number;
  /**
   * The token's place in its wave — its birth waits for its predecessor's real birth, its stagger later
   * (`TransferWaveGate`). Absent: a lone flight, born on its delay alone.
   */
  wave?: TransferWaveSlot;
  uiScale: number;
  /** `true` → the chip RESTS on the destination after touchdown (the sale);
   *  `false` → contact beat + absorb right after arrival (the reward wave). */
  hold: boolean;
  /** Wave tempo (already clamped by the run, ≤1 = quicker) — scales the
   *  flight's own durations, never its arc or easing. Default 1. */
  pace?: number;
  /** How the chip leaves its source (`transferArcPlan`) — `side` for a departure off a RAIL row (PL-104). Default `toss`. */
  launch?: TransferLaunch;
  /**
   * `quick` (PL-140): a price token drawn INTO the printed result it buys — no settle at the touchdown, the short
   * absorb beat (`TRANSFER_QUICK_ABSORB_MS`) — so the result is born out of it at once.
   */
  absorb?: 'quick';
  /**
   * THE SOURCE, RE-MEASURED AT THE BIRTH (T06 — «оба конца живые»): asked in the very tick the chip turns visible.
   * A point — the chip is born THERE (the object moved since the plan: the arc is planned again from it); undefined —
   * the object is no longer painted (a folded composer, a card that left): the chip is NEVER born, the flight is
   * reported `unpainted` and resolves at once (the caller's counter ticks — the honest degradation).
   */
  liveFrom?: () => TransferPoint | undefined;
  /**
   * THE DESTINATION, RE-MEASURED ON THE FINAL APPROACH (past `TRANSFER_RETARGET_AT` — the difference is ramped in, no
   * jerk) and AT THE TOUCHDOWN (the settle glides onto it). Undefined — the object is gone: `standIn` is asked for the
   * same object's double (a rail row, the satellite cell, a seat chip); with none the chip is ABSORBED WHERE IT IS.
   */
  liveTo?: () => TransferPoint | undefined;
  standIn?: () => TransferPoint | undefined;
  /**
   * THE RECEIVER ANNOUNCES ITSELF (T06, the owner's decision 7 — «ожидает» везде): the destination's box as it rests,
   * asked in the birth frame and on the final approach — the piece's ring stands over it (a thin line in the
   * resource's tone, ≤ .5) from the birth to the touchdown, following it; undefined — no ring (a bare point, a
   * receiver that announces itself — the seat's intake plaque).
   */
  expectRect?: () => TransferRect | undefined;
  /**
   * THE PAINT OF THE TOKEN (T12 / CA): asked in the birth frame with the token's box there — the layer it is born in,
   * the layer it lands in, the one turn between them (`resourceTransferModel.transferPaintPlan`). Undefined — the lit
   * layer for the whole flight (a token born on a lit surface).
   */
  paint?: (birthBox: TransferRect) => TransferFlightPaint | undefined;
  /**
   * THE PAINT SENTINEL (T12 / CA, decision 5): «what is painted over the token here?» — undefined when the token is
   * the topmost thing at its centre; asked at the birth, on the final approach and at the touchdown, only while the token
   * is in the LIT layer (under the shade it is the board's background story by plan).
   */
  probePaint?: (chip: HTMLElement) => string | undefined;
};

/** What happened to a flight's two ends — filled as the flight goes (the run's trail and its degradations read it). */
/**
 * THE BIRTH POINT ITSELF, asked what stands ABOVE THE FLIGHT LAYER over it (a full-screen scene, the announce plate —
 * `fullscreenCoverAt`). An object source is judged by its own verdict at its CENTRE; the token is born at the place
 * the end names ON it (a printed icon's own fraction of the box, a rung of the home ladder) — and a plate that stands
 * over that place and not over the centre let the token pop under the plate and fly out from behind it: the
 * real-browser monkey's seed of the day, 2026-11-23, six walks of six on the proof pass after the plate had been
 * made a cover of the END («token painted under span.con-mandatory__open at the birth — stock:rating»). The paint's
 * sentinel asks this very point a microtask later; the birth frame asks it first, and such a flight is not born —
 * it degrades as under any cover (its counter's tick, the next place of its ladder).
 */
function birthPointCovered(at: TransferPoint): boolean {
  return fullscreenCoverAt(at) !== undefined;
}

/**
 * A BARE POINT's birth. It answers for no object, so it is asked what stands there NOW: a whole-frame cover, or nothing at
 * all. A cell's centre is measured while the board is on screen, and the player may take the board away before the
 * token's turn to be born comes: the coin popped out of the bare hull (the autopilot's browser game 251045, the
 * Parliament opened over a rival's tile). An object that is gone gives no birth; neither does a place that is.
 */
function barePointUnborn(at: TransferPoint): boolean {
  return fullscreenCoverAt(at) !== undefined || unpaintedUnder(at) !== undefined;
}

/** WHY a token found no source at its birth, in words: what stands over the point, or what is left under it. (`undefined` — its object is not on screen.) */
function unbornBy(at: TransferPoint | undefined): string {
  if (at === undefined) {
    return 'its object is not on screen';
  }
  const cover = fullscreenCoverAt(at);
  return cover === undefined ? `nothing but ${unpaintedUnder(at) ?? 'the board'} under the point` : `covered by ${cover}`;
}

export type TransferFlightReport = {
  /** `painted` — born on its live source; `unpainted` — the source was gone at the birth: never born. */
  born?: 'painted' | 'unpainted';
  /** …and what it found there instead: an untold story names it, or its line sends the reader to guess (#572). */
  unbornBy?: string;
  /** `live` — landed where planned; `moved` — the object moved, the approach followed it; `stand-in` — re-homed; `lost` — absorbed in place. */
  end?: 'live' | 'moved' | 'stand-in' | 'lost';
  /** Where the chip was born / came to rest (the sentinel asks what was painted there). */
  bornAt?: TransferPoint;
  restAt?: TransferPoint;
  /** The layer the token was born in and the one it ended in (T12 / CA). */
  bornLayer?: TransferPaintLayer;
  layer?: TransferPaintLayer;
  /** Where the token was handed between the layers (arc progress), when it was. */
  handover?: {turn: 'up' | 'down', q: number};
  /** Every moment the sentinel found the token painted UNDER something (in the lit layer) — empty when it never was. */
  paintedUnder?: Array<{at: TransferPaintMoment, under: string}>;
  /**
   * The flight fell behind the wall clock (a starved renderer — GSAP's lag smoothing) and its safety CAUGHT IT UP to
   * its end: `arc` — it was in the air and was rendered to its landing (the touchdown at the destination);
   * `settle` — it had LANDED and its settle was still playing (rendered to its rest);
   * `unflown` — it had not left its source yet and was absorbed there.
   */
  caughtUp?: 'arc' | 'settle' | 'unflown';
  /**
   * THE PAGE DID NOT GIVE THE FLIGHT ITS TIME — its own proof, with its numbers (absent: no such proof). Said of a token whose birth the page
   * never painted (`unflown`), and of an arc caught up in the air after MORE WALL TIME THAN THE WHOLE OF IT: its clock ran slower than the wall, and nothing but the frames
   * drives it. A token that was late to leave (its turn, its destination) has no such proof, and its safety is a defect's.
   */
  behindTheWall?: string;
  /**
   * WHO RESOLVED THE TOUCHDOWN'S PROMISE when the flight's own touchdown did not (absent — it did, or a catch-up's own
   * touchdown did): `ceiling` — its guard ran out its ceiling with nothing to catch up (the chip gone from the layer;
   * an arc complete whose touchdown never ran — CI run 45220695930, «its timeline at 100 %»); `abort` — the transfers
   * were aborted under it (`settleOpenTransferGuards`); `left` — the game screen left under it. The caller's touchdown
   * handler runs on every one of them: a reader of «did it land» reads THIS, never the promise's resolution alone
   * (the story book's touchdown witness — `story/storyWitness.ts`).
   */
  resolvedBy?: 'ceiling' | 'abort' | 'left';
};

export type TransferFlightHandles = {
  /** Resolves at the LAUNCH — the chip is whole at its source and starts its arc (a LOSS releases its row here). Never after `touched`. */
  launched: Promise<void>;
  /** Resolves at TOUCHDOWN (after the settle) — the commit/hold-release gate. */
  touched: Promise<void>;
  /** Resolves when the piece is fully done ('landed' = resting, hold mode). */
  finished: Promise<'landed' | 'done'>;
  /** The flight's ends as they happened (complete once `touched` resolves). */
  report: TransferFlightReport;
};

/** The chip's first PAINTED pose: at its source, the first frame of its pop (the pop then rises from here). */
const TRANSFER_BIRTH_ALPHA = 0.35;

/** The proof of an arc behind the wall clock ({@link TransferFlightReport.behindTheWall}), read before it is caught up. */
function behindTheWall(arc: gsap.core.Timeline, startedAt: number): string | undefined {
  const elapsed = flowClock().now() - startedAt;
  const whole = arc.duration() * 1000;
  return elapsed <= whole ? undefined :
    `the page gave the flight ${Math.round(arc.time() * 1000)} of the ${Math.round(elapsed)} ms since it left, and the whole of it is ${Math.round(whole)} ms`;
}

/** A flight that has been asked for but not flown yet (see `bornThenFlown`), per chip — a kill cancels it too. */
const pendingStarts = new WeakMap<HTMLElement, {cancel: () => void}>();

/**
 * THE CHIP IS BORN AT ITS SOURCE — painted there once — AND ONLY THEN FLOWN, on the animation clock.
 *
 * Two clocks used to decide the chip's first painted pose, and neither was the chip's own:
 *  · GSAP's global time advances ONLY at a tick, and a timeline created between two ticks starts at the LAST one.
 *    A reward wave is launched from the response's own task (the answer is applied, a watcher flies the row), so a
 *    long task (measured: 146 ms of `Response.json().then` on the Habitat Science ledger) put the timeline's first
 *    rendered frame 150 ms into its flight;
 *  · a SLOW FRAME does the same after a correct start: the first tick after the start lands a whole frame later
 *    (a headless 4K frame is hundreds of ms), and the chip — `autoAlpha: 0` at its birth — was first painted 40 %
 *    along its arc, above the panel, born out of nothing.
 * So the birth is its own beat: after the wave's stagger, ON a tick, the chip turns visible at its source (the
 * first frame of the pop); the flight starts on the NEXT tick (a later frame — the birth has been painted between
 * them) and runs from there. Whatever the frames cost afterwards, the first thing the player sees is the source.
 * The cost is one frame.
 *
 * …AND A WAVE'S BIRTHS ARE A PHRASE OF EVENTS, never offsets from one start (`TransferWaveGate`; animations.md § A
 * MOTION IS RIGHT ON A SLOW FRAME, law 2): token k is born only once token k − 1 has been born (or will never be), its
 * stagger later on the animation clock, in a later frame.
 */
function bornThenFlown(chip: HTMLElement, delayMs: number, fly: () => void, place?: () => boolean, wave?: TransferWaveSlot): void {
  pendingStarts.get(chip)?.cancel();
  let listener: (() => void) | undefined;
  let waiter: (() => void) | undefined;
  let waveMarked = false;
  const markWave = (): void => {
    if (wave !== undefined && !waveMarked) {
      waveMarked = true;
      releaseWaveSlot(wave.gate, wave.index);
    }
  };
  const born = (): void => {
    // THE BIRTH FRAME (T06): the source is measured HERE, in the tick the chip turns visible — a source that is no
    // longer painted gets no chip at all (`place` answers false and owns the outcome), never a token out of its old pose.
    if (place !== undefined && !place()) {
      cancel();
      return;
    }
    gsap.set(chip, {autoAlpha: TRANSFER_BIRTH_ALPHA});
    markWave();
    const bornFrame = gsap.ticker.frame;
    // A listener added while this tick dispatches is called in this very tick — hence the frame count.
    listener = () => {
      if (gsap.ticker.frame <= bornFrame) {
        return;
      }
      cancel();
      fly();
    };
    gsap.ticker.add(listener);
  };
  // PACING on the motion clock, owned by the session: a chip is not born once the game screen has left (its touchdown's
  // promise is `guarded` — released there all the same).
  const cancelBirth = motionBeat(delayMs, 'a token\'s birth at its source', () => {
    if (wave === undefined || waveSlotReady(wave)) {
      born();
      return;
    }
    // The predecessor is not born yet, or was born too recently: its stagger is counted from ITS birth.
    waiter = () => {
      if (!waveSlotReady(wave)) {
        return;
      }
      if (waiter !== undefined) {
        gsap.ticker.remove(waiter);
        waiter = undefined;
      }
      born();
    };
    gsap.ticker.add(waiter);
  });
  const cancel = (): void => {
    cancelBirth();
    if (waiter !== undefined) {
      gsap.ticker.remove(waiter);
      waiter = undefined;
    }
    if (listener !== undefined) {
      gsap.ticker.remove(listener);
      listener = undefined;
    }
    pendingStarts.delete(chip);
    // A token that will never be born lets the wave go on (its followers never wait for it).
    markWave();
  };
  pendingStarts.set(chip, {cancel});
}

/**
 * A WAVE'S BIRTHS, AS EVENTS (one per run — `runResourceTransfers`). The wave's stagger used to be a set of
 * `delayedCall` offsets (0, 110, 220 ms…) taken from ONE start — and GSAP's clock moves only at a tick: a wave launched
 * from a long task (the response's own apply at 4K on a software renderer — hundreds of ms) found EVERY offset already
 * due at the next tick, and all its tokens were born in that one tick, flew one path as one chip and touched down
 * together — the rating cell ticked once for two steps (CI 2026-11-05, `console-venus-l1-shade` B / B2: births 2 ms
 * apart, the cell 20 → 22 in one frame). Now each slot is RELEASED by its token's real birth (or by a token that will
 * never be born — a refused source, a kill), and token k waits for slot k − 1, its own stagger later on the animation
 * clock, in a later frame. On a healthy frame this is exactly the old schedule; on a starved one the tokens still go
 * one after another.
 */
export type TransferWaveGate = {
  done: Array<boolean>, next: number, lastAtMs: number, lastFrame: number,
  /** THE TOUCHDOWN HALF — slot k is over once token k has touched down (or never will). */
  landed: Array<boolean>, landNext: number, landFrame: number,
};
/** One token's place in its wave: its index and the stagger it keeps after its predecessor's birth. */
export type TransferWaveSlot = {gate: TransferWaveGate, index: number, staggerMs: number};

export function createTransferWaveGate(): TransferWaveGate {
  return {done: [], next: 0, lastAtMs: Number.NEGATIVE_INFINITY, lastFrame: -1, landed: [], landNext: 0, landFrame: -1};
}

/** Slot `index` is over (its token was born, or never will be): the next one may follow. Idempotent. */
export function releaseWaveSlot(gate: TransferWaveGate, index: number): void {
  if (gate.done[index] === true) {
    return;
  }
  gate.done[index] = true;
  gate.lastAtMs = gsap.ticker.time * 1000;
  gate.lastFrame = gsap.ticker.frame;
  while (gate.done[gate.next] === true) {
    gate.next++;
  }
}

/**
 * Slot `index`'s TOUCHDOWN is over (its token touched down, was absorbed in the air, or will never fly): the next
 * token's touchdown may follow — in a LATER frame. Idempotent.
 */
export function releaseLandingSlot(gate: TransferWaveGate, index: number): void {
  if (gate.landed[index] === true) {
    return;
  }
  gate.landed[index] = true;
  gate.landFrame = gsap.ticker.frame;
  while (gate.landed[gate.landNext] === true) {
    gate.landNext++;
  }
}

function landingSlotReady(slot: TransferWaveSlot): boolean {
  const gate = slot.gate;
  return gate.landNext >= slot.index && (slot.index === 0 || gsap.ticker.frame > gate.landFrame);
}

function waveSlotReady(slot: TransferWaveSlot): boolean {
  const gate = slot.gate;
  return gate.next >= slot.index &&
    (slot.index === 0 || (gsap.ticker.frame > gate.lastFrame && gsap.ticker.time * 1000 >= gate.lastAtMs + slot.staggerMs));
}

/** The wall-clock room a chained token may need beyond its scheduled delay (each predecessor a frame later at least). */
function waveAllowanceMs(wave: TransferWaveSlot | undefined): number {
  return wave === undefined ? 0 : wave.index * 400;
}

/**
 * A beat with a WALL-CLOCK safety. ⚠ The beat itself runs on GSAP's clock, and on a starved renderer the two part:
 * GSAP's lag smoothing counts a frame longer than 500 ms as 33 ms, so a live, healthy flight can fall seconds behind
 * the wall clock (CI 2026-11-04, SwiftShader at 4K: `console-utopia-invest` C — the «+4» last painted mid-arc over the
 * M€ row 2.27 s after its birth, its budget ≈ 2.16 s; `console-rail-landing` — the contact beat played at the
 * destination while the chip stood short of it). Resolving there ABANDONED the token in the air: the touchdown fired,
 * the absorb faded the chip where it hung and played its contact beat at a destination the chip never reached. So the
 * safety first asks the beat (`catchUp`): a flight still in the air is CAUGHT UP to its end — the remaining arc is
 * rendered to its last pose, its own touchdown runs AT the destination — and only a beat that has nothing to catch up
 * (never started, killed) is resolved where it stands.
 */
/** Every guarded beat still open — an ABORT settles them all at once (never their safety's 1.5–3 s, never its line). */
const openGuards = new Set<(by?: TransferGuardEnd) => void>();

/** The transfers were ABORTED (`abortResourceTransfers`): every beat still waiting for a touchdown resolves now. */
export function settleOpenTransferGuards(): void {
  for (const finish of [...openGuards]) {
    finish('abort');
  }
}

/** Who resolved a guarded beat's promise when its own `done` did not (`TransferFlightReport.resolvedBy`). */
type TransferGuardEnd = NonNullable<TransferFlightReport['resolvedBy']>;

/**
 * `report` — the flight's own report: the guard writes into it WHO resolved the promise when the beat's own `done` did
 * not (a ceiling with nothing to catch up, an abort, the game screen leaving) — before the promise resolves, so every
 * reader of the touchdown reads it.
 */
function guarded(run: (done: () => void) => void, budgetMs: number, catchUp?: () => boolean, wave?: TransferWaveSlot, standing?: () => string,
  report?: TransferFlightReport): Promise<void> {
  return new Promise<void>((resolve) => {
    let settled = false;
    let waiter: (() => void) | undefined;
    const finish = (by?: TransferGuardEnd) => {
      if (!settled) {
        settled = true;
        if (by !== undefined && report !== undefined) {
          report.resolvedBy ??= by;
        }
        openGuards.delete(finish);
        painted.stop();
        disarmSafety();
        disarmGrace();
        if (waiter !== undefined) {
          gsap.ticker.remove(waiter);
          waiter = undefined;
        }
        if (wave !== undefined) {
          releaseLandingSlot(wave.gate, wave.index);
        }
        resolve();
      }
    };
    // A WAVE'S TOUCHDOWNS ARE A PHRASE OF EVENTS TOO (law 2): token k resolves only after token k − 1 has, in a LATER
    // frame — on a starved renderer one frame is longer than the stagger, so two touchdowns used to land in one tick and
    // the counter ticked once for two (console-venus-l1-shade B2 on the box at ×4: births 102 ms apart, the cell
    // 20 → 22 in one frame). The chip simply rests on its destination for the frame it waits.
    const done = () => {
      if (settled || waiter !== undefined) {
        return;
      }
      if (wave === undefined || landingSlotReady(wave)) {
        finish();
        return;
      }
      waiter = () => {
        if (wave !== undefined && landingSlotReady(wave)) {
          finish();
        }
      };
      gsap.ticker.add(waiter);
    };
    // GUARANTEED releases (the kernel's): the touchdown's promise is resolved at its budget, or when the game screen
    // leaves — never left pending.
    let disarmGrace: () => void = () => {};
    const owner = consoleSessionScope();
    // THE FLIGHT'S OWN WATCH (`kernel/frameWitness.ts`): how much motion time the page gave from the token's start —
    // the ceiling below is said the moment it comes, so the wait it names is born and ended in one statement and
    // would have nothing to judge the page by.
    const painted = watchFrames();
    const touchdownBudgetMs = budgetMs + TOUCHDOWN_SLACK_MS;
    const safety = (): void => {
      if (owner.ended !== undefined) {
        // The game screen left under the flight: the promise is let go — silently (not a ceiling: nothing was late).
        finish('left');
        return;
      }
      // A PAGE NOBODY IS LOOKING AT IS WAITED FOR — and only that page. CI's autopilot on `fc58f5d2cf`, browser game
      // 156021: the tab behind another window under the sitting's verdict, a «+1» whose birth waited for a frame met its
      // budget on the wall — `ceiling transfer:touchdown … (planned: the page gave the motion 0 of 1780 ms …)`, a net's
      // line over a page nobody was looking at. A page that painted NOT ONE FRAME since the token started re-arms for its
      // budget, asking NOTHING of the beat: its catch-up ABSORBS a token not yet born (its birth cancelled), and a page
      // coming back must find the birth still owed. A page that paints, however slowly, keeps the designed road below — a
      // flight in the air caught up, a token not yet born absorbed where it stands, the ceiling said with the page's own
      // numbers: waiting out the PAINTED budget of a crawling renderer held a scene for a minute (CI #222, run
      // 46279736924 — the 4K observer of `console-red-museum` at ~1.5 frames a second, «blue never saw the city pay»;
      // the catch-up asked first had cancelled the birth the wait then stood for). A page never painted again ends
      // nothing; the game screen leaving still ends it.
      if (painted.motionMs() === 0 && painted.starved() !== undefined) {
        disarmSafety = owner.guarantee(touchdownBudgetMs, 'the touchdown of a token in flight', safety);
        return;
      }
      const caughtUp = catchUp?.() === true;
      if (report !== undefined && ((caughtUp && report.caughtUp === 'arc') || report.caughtUp === 'unflown')) {
        // (…OR THE PAGE STOOD STILL BEFORE THE TOKEN COULD LEAVE: put to sleep between the wave's start and its birth, it came back to a
        //  flight of one frame and a safety six seconds old — the Autopilot's player, game 306000. This watch has run since the start.
        //  …and so has a token that NEVER left: its birth waits for frames too — a page of one frame a second, #551 · #552.)
        report.behindTheWall ??= painted.starved();
      }
      if (caughtUp) {
        // Caught up: its own touchdown now runs at the destination — a short grace for it, then resolved anyway.
        // (A catch-up whose completion already resolved the beat — a settle rendered to its rest — arms nothing: a
        // wait with nobody behind it would stand in the kernel's table for its whole grace, read as a flight.)
        // (The catch-up's own word stands in the report — `caughtUp` — whether its touchdown or the grace resolves it: the
        // kernel calls a release with no argument, so the grace names nobody.)
        if (!settled) {
          disarmGrace = consoleSessionScope().guarantee(CATCH_UP_TOUCHDOWN_GRACE_MS, 'a caught-up token\'s own touchdown', finish);
        }
      } else {
        // The token never touched down inside its budget and nothing could catch it up — the safety ends its beat (said on
        // the wait graph's worklist; a flight CAUGHT UP on a starved renderer is the designed road, never a line).
        // (WHAT THE BEAT STOOD ON is said with it — which token, where its timeline was, its place in the wave: the bare
        // line under a green `console-blue-action-receive`, CI 2026-11-22, named a flight and nothing to read it by.)
        const slot = wave === undefined ? '' : ` · wave slot ${wave.index} (born up to ${wave.gate.next}, landed up to ${wave.gate.landNext})`;
        beginCeilingWait({
          id: 'transfer:touchdown', owner: 'resourceTransferDirector', what: 'the touchdown of a token in flight', maxMs: touchdownBudgetMs,
          detail: `${standing?.() ?? 'a beat'}${slot}${waiter !== undefined ? ' · touched down, waiting for its landing slot' : ''}`,
        }).ceiling(painted.starved());
        // THE GUARD RESOLVED IT, NOT A TOUCHDOWN — said in the report (a token that had touched down and only waited for
        // its landing slot keeps its own touchdown's word).
        finish(waiter !== undefined ? undefined : 'ceiling');
      }
    };
    let disarmSafety = owner.guarantee(touchdownBudgetMs, 'the touchdown of a token in flight', safety);
    openGuards.add(finish);
    run(done);
  });
}

/** How long a caught-up flight's own touchdown may still take on the wall clock before the beat resolves anyway. */
const CATCH_UP_TOUCHDOWN_GRACE_MS = 800;
/** …and what a token is given past its motion before it is caught up at all. */
const TOUCHDOWN_SLACK_MS = 1200;
/** A token's OWN guard, whole: whoever nets a wave from outside waits past it (`consoleResourceTransfer` — the wave's safety). */
export const FLIGHT_GUARD_MS = TOUCHDOWN_SLACK_MS + CATCH_UP_TOUCHDOWN_GRACE_MS;

/** The lower edge of the cockpit's top rail (the status strip), 0 when none stands (a non-console host, a spec). */
function topRailBottom(): number {
  if (typeof document === 'undefined') {
    return 0;
  }
  const rect = document.querySelector('.con-status')?.getBoundingClientRect();
  return rect !== undefined && rect.height > 0 ? Math.max(0, rect.bottom) : 0;
}

/** The ring's air around its receiver (px @ ui 1). */
const EXPECT_PAD = 4;
/** The ring arrives in one short fade — never a line appearing in one frame (ms @ motion scale 1). */
const EXPECT_IN_MS = 160;
const EXPECT_OUT_MS = 120;

/** Stand the receiver's ring over `rect` (its first frame fades in, a later one follows the receiver). */
function placeExpect(piece: TransferStagePiece, rect: TransferRect | undefined, uiScale: number, first: boolean): void {
  const ring = piece.expect;
  if (ring === undefined || rect === undefined) {
    return;
  }
  const pad = EXPECT_PAD * uiScale;
  gsap.set(ring, {x: rect.x - pad, y: rect.y - pad, width: rect.w + 2 * pad, height: rect.h + 2 * pad});
  if (first) {
    gsap.set(ring, {autoAlpha: 0});
    gsap.to(ring, {autoAlpha: 1, duration: motionMs(EXPECT_IN_MS) / 1000, ease: 'none'});
  }
}

/** The touchdown takes the ring down (the contact beat is the receiver's answer now). */
function dropExpect(piece: TransferStagePiece): void {
  if (piece.expect !== undefined) {
    gsap.to(piece.expect, {autoAlpha: 0, duration: motionMs(EXPECT_OUT_MS) / 1000, ease: 'none', overwrite: true});
  }
}

/**
 * One chip's flight. The chip is CSS-sized (rem — profile-correct); the
 * director only moves/scales it, centring the box on the arc points.
 */
export function runTransferFlight(piece: TransferStagePiece, opts: TransferFlightOpts): TransferFlightHandles {
  const chip = piece.chip;
  const w = chip.offsetWidth || 48;
  const h = chip.offsetHeight || 48;
  // The chip stays IN VIEW for its whole flight (see `transferArcPlan` — a toss into the rail's top rows used to
  // leave the viewport and come back down onto its row). The line it may not cross is the lower edge of the top
  // HUD rail — the flight layer paints UNDER the cockpit rails, so a chip above that edge is a chip cut in half —
  // and, for a row that itself stands above that line, the top of the screen.
  const planFrom = (from: TransferPoint): TransferArcPlan =>
    transferArcPlan(from, opts.to, transferLiftBias(opts.index), transferCeilingFor(from, opts.to, h, opts.uiScale, topRailBottom()), opts.launch);
  let plan = planFrom(opts.from);
  const report: TransferFlightReport = {};
  // THE PAINT (T12 / CA): planned in the birth frame, turned at most once on the way, asked by the sentinel at three
  // moments. A token with no plan paints in the lit layer for its whole flight.
  let paint: TransferFlightPaint | undefined;
  let layer: TransferPaintLayer = 'lit';
  let turned = false;
  let approachAsked = false;
  /** The token's box at a point of the arc (its transform-origin is its centre). */
  const boxAt = (at: TransferPoint, q: number): TransferRect => {
    const s = transferChipScaleAt(q);
    return {x: at.x - (w * s) / 2, y: at.y - (h * s) / 2, w: w * s, h: h * s};
  };
  /** The birth frame plans the paint: the layer the token is born in, the one its destination's marks stand in. */
  const planPaint = (at: TransferPoint): void => {
    paint = opts.paint?.(boxAt(at, 0));
    if (paint === undefined) {
      return;
    }
    layer = paint.plan.birth;
    report.bornLayer = layer;
    piece.setLayer?.('chip', layer);
    piece.setLayer?.('end', paint.plan.end);
  };
  /** The one turn: the SAME element moves to the other layer; surfacing out of the shade ramps up from the shade's paint. */
  const handOver = (q: number): void => {
    if (paint === undefined || paint.plan.turn === 'none') {
      return;
    }
    turned = true;
    layer = paint.plan.end;
    report.handover = {turn: paint.plan.turn, q: Math.round(q * 100) / 100};
    piece.setLayer?.('chip', layer);
    // Surfacing out of a DIM ramps from what that dim let through — never a flash; with nothing dimming the board (the
    // start scene yielded to the field, the shade off) the token was already at full paint and only changes layer.
    const from = paint.plan.turn === 'up' ? (paint.through?.() ?? TRANSFER_HANDOVER_FROM) : 1;
    if (from < SURFACING_RAMP_BELOW) {
      gsap.fromTo(chip, {opacity: from}, {opacity: 1, duration: motionMs(TRANSFER_HANDOVER_MS) / 1000, ease: 'power1.out'});
    }
  };
  /** THE PAINT SENTINEL: after the layer's move has landed (a microtask — the stage moves the element in its own flush). */
  const askPaint = (at: TransferPaintMoment): void => {
    const probe = opts.probePaint;
    if (probe === undefined) {
      return;
    }
    void Promise.resolve().then(() => {
      if (layer !== 'lit' || !chip.isConnected) {
        return;
      }
      const under = probe(chip);
      if (under !== undefined) {
        (report.paintedUnder ??= []).push({at, under});
      }
    });
  };
  // Where the chip comes to rest — the planned landing, the followed one, a stand-in, or the air where its end vanished.
  let restingAt: TransferPoint = opts.to;
  const startTilt = (opts.index % 2 === 0 ? -1 : 1) * 7;
  const settlePx = Math.max(2, Math.round(2.5 * opts.uiScale));
  const pace = opts.pace ?? 1;
  const popMs = motionMs(TRANSFER_POP_MS) * pace;
  const arcMs = motionMs(TRANSFER_ARC_MS) * pace;
  const settleMs = opts.absorb === 'quick' ? 0 : motionMs(TRANSFER_SETTLE_MS) * pace;
  const absorbMs = opts.absorb === 'quick' ? motionMs(TRANSFER_QUICK_ABSORB_MS) : motionMs(TRANSFER_BEAT_MS) * pace;

  gsap.set(chip, {
    x: opts.from.x - w / 2,
    y: opts.from.y - h / 2,
    scale: transferChipScaleAt(0),
    rotation: startTilt,
    transformOrigin: 'center center',
    autoAlpha: 0,
  });

  let launchedResolve: () => void = () => {};
  const launchedAt = new Promise<void>((resolve) => {
    launchedResolve = resolve;
  });
  let unborn = false;
  // The flight's timeline, once it has started — what the safety catches up when the renderer starves (`guarded`).
  let flight: gsap.core.Timeline | undefined;
  let flightStartedAt = 0;
  // …and where its touchdown stands — what the ceiling's word reads (`touchdownWord`): the stats of a line, never a decision.
  let touchdownRan = false;
  let settling: gsap.core.Timeline | undefined;
  const touched = guarded((done) => bornThenFlown(chip, opts.delayMs, () => {
    // (The wave's stagger was the birth's — the flight starts the moment it is called.)
    // The birth frame has been painted (in its layer) — the sentinel asks what stands over it.
    askPaint('birth');
    const tl = gsap.timeline({onComplete: () => touchdown(done)});
    flight = tl;
    flightStartedAt = flowClock().now();
    // Materialize at the source — the chip is BORN there, never teleported in (its first frame is already painted).
    tl.to(chip, {autoAlpha: 1, duration: popMs / 1000, ease: 'power1.out'}, 0);
    // …and LEAVES it once whole: the launch is the end of the pop.
    tl.call(() => launchedResolve(), undefined, popMs / 1000);
    // ONE progress tween drives the whole flight through the model's arc —
    // position, the bloom-then-approach scale and the unwinding tilt behave
    // as one physical object on one curve. Past `TRANSFER_RETARGET_AT` the destination is read LIVE once and the
    // difference ramps in over the rest of the curve (T06 — an end that moved is followed; one that vanished is
    // re-homed, or the chip is absorbed where it is).
    const prog = {q: 0};
    const corr = {x: 0, y: 0, readAt: -1};
    let turnPrev: TransferRect | undefined;
    tl.to(prog, {
      q: 1,
      duration: (popMs + arcMs) / 1000,
      ease: 'power1.inOut',
      onUpdate: () => {
        if (corr.readAt < 0 && prog.q >= TRANSFER_RETARGET_AT && opts.liveTo !== undefined) {
          corr.readAt = prog.q;
          const live = finalApproach();
          if (live === undefined) {
            // The end is gone and nothing stands in for it: the chip is absorbed in the air where it is.
            restingAt = transferArcPoint(plan, prog.q);
            report.restAt = restingAt;
            dropExpect(piece);
            tl.kill();
            done();
            return;
          }
          corr.x = live.x - plan.p1.x;
          corr.y = live.y - plan.p1.y;
          // The ring follows its receiver (a stand-in gets none — it was never announced there).
          if (report.end !== 'stand-in') {
            placeExpect(piece, opts.expectRect?.(), opts.uiScale, false);
          } else {
            dropExpect(piece);
          }
        }
        const p = transferArcPoint(plan, prog.q);
        const cw = transferRetargetWeight(prog.q, corr.readAt);
        const at = {x: p.x + corr.x * cw, y: p.y + corr.y * cw};
        gsap.set(chip, {
          x: at.x - w / 2,
          y: at.y - h / 2,
          scale: transferChipScaleAt(prog.q),
          rotation: startTilt * (1 - prog.q), // fully square at the landing
        });
        // THE HANDOVER (T12 / CA): at the edge of the covered area — never one z for both ends of the flight. An UP turn
        // asks the box the token will PAINT in — its tilt and the frame ahead (`transferTurnBox`); a dive keeps the
        // upright box (it waits until the token is wholly under, never early).
        const standing = boxAt(at, prog.q);
        const asked = paint?.plan.turn === 'up' ? transferTurnBox(standing, turnPrev, startTilt * (1 - prog.q)) : standing;
        turnPrev = standing;
        if (!turned && paint !== undefined && paint.plan.turn !== 'none' && transferTurnDue(paint.plan.turn, asked, paint.cover, prog.q, paint.plan.turn === 'up' ? paint.hull?.() : undefined)) {
          handOver(prog.q);
        }
        if (!approachAsked && prog.q >= TRANSFER_RETARGET_AT) {
          approachAsked = true;
          askPaint('approach');
        }
      },
      onComplete: () => {
        restingAt = {x: plan.p1.x + corr.x, y: plan.p1.y + corr.y};
      },
    }, 0);
  }, () => {
    // THE BIRTH FRAME: the source as painted NOW — moved since the plan → the arc starts from where it IS; gone → no chip.
    if (opts.liveFrom === undefined) {
      if (barePointUnborn(opts.from)) {
        report.born = 'unpainted';
        report.unbornBy = unbornBy(opts.from);
        unborn = true;
        done();
        return false;
      }
      report.born = 'painted';
      report.bornAt = opts.from;
      planPaint(opts.from);
      placeExpect(piece, opts.expectRect?.(), opts.uiScale, true);
      return true;
    }
    const at = opts.liveFrom();
    if (at === undefined || birthPointCovered(at)) {
      report.born = 'unpainted';
      report.unbornBy = unbornBy(at);
      unborn = true;
      done();
      return false;
    }
    if (transferEndMoved(opts.from, at)) {
      plan = planFrom(at);
      gsap.set(chip, {x: at.x - w / 2, y: at.y - h / 2});
    }
    report.born = 'painted';
    report.bornAt = at;
    planPaint(at);
    placeExpect(piece, opts.expectRect?.(), opts.uiScale, true);
    return true;
  }, opts.wave), opts.delayMs + popMs + arcMs + settleMs + 200 + waveAllowanceMs(opts.wave), () => {
    // THE SAFETY ON A STARVED RENDERER (see `guarded`): a flight in the air is rendered to its end — the progress
    // tween's last update places the chip on its (live-corrected) destination and the timeline's own completion runs
    // the touchdown there (`guarded` gives that touchdown its short grace).
    if (!chip.isConnected) {
      return false;
    }
    if (flight !== undefined && flight.progress() < 1) {
      report.caughtUp = 'arc';
      report.behindTheWall = behindTheWall(flight, flightStartedAt);
      flight.progress(1);
      return true;
    }
    // …AND A TOKEN THAT HAS LANDED, ITS SETTLE STILL PLAYING, IS THE SAME ROAD (read by `touchdownWord` on the whole
    // e2e suite, CI 2026-11-23, run 45242383549: every «its timeline at 100 %» ceiling stood on a settle at 0 % — born
    // in the very tick the safety came due — or at 43 %). The arc ran late on the same starved clock and the safety met
    // the chip ON its destination, a hundred milliseconds from its rest; with no catch-up for that last beat the wait
    // was said as a ceiling — a defect line over a token that had arrived. The settle is rendered to its rest; its own
    // completion resolves the beat.
    if (settling !== undefined && settling.progress() < 1) {
      report.caughtUp = 'settle';
      settling.progress(1);
      return true;
    }
    if (flight === undefined) {
      // Never left its source (the birth itself starved): no flight to abandon — absorbed where it stands, its
      // contact beat THERE (the counter ticks with it), never at a destination the chip did not reach.
      pendingStarts.get(chip)?.cancel();
      report.caughtUp = 'unflown';
      report.end = 'lost';
      restingAt = report.bornAt ?? opts.from;
      report.restAt = restingAt;
    }
    return false;
  }, opts.wave, () => `the flight of «${(chip.textContent ?? '').trim().slice(0, 16)}» · ` +
    (flight === undefined ? 'its timeline never started (the birth is waited)' : `its timeline at ${Math.round(flight.progress() * 100)}%${touchdownWord()}`), report);

  /**
   * WHERE THE TOUCHDOWN STOOD when a flight whose arc is COMPLETE still ran out its ceiling (CI 2026-11-23, run
   * 45220695930 — three green tests, «its timeline at 100%» and nothing to read the rest by: a price «−2» / «−12» on
   * its destination, the beat held 1.2 s past its budget). The three states are three different defects: the arc's
   * completion never ran the touchdown; the settle is still playing (or stands, not active — killed under the chip);
   * the settle ended and the beat was not told.
   */
  function touchdownWord(): string {
    if (flight === undefined || flight.progress() < 1) {
      return '';
    }
    if (!touchdownRan) {
      return ' · its touchdown never ran';
    }
    if (settling === undefined) {
      return ' · touched down with no settle';
    }
    return ` · its settle at ${Math.round(settling.progress() * 100)}%${settling.isActive() ? '' : ' and not active'}`;
  }

  /** The final approach's read: the live end, else its stand-in, else undefined (lost). Fills the report. */
  function finalApproach(): TransferPoint | undefined {
    const live = opts.liveTo?.();
    if (live !== undefined) {
      report.end = transferEndMoved(plan.p1, live) ? 'moved' : 'live';
      return live;
    }
    const standIn = opts.standIn?.();
    report.end = standIn === undefined ? 'lost' : 'stand-in';
    return standIn;
  }

  /**
   * THE TOUCHDOWN: the destination is read once more — an object that moved again since the final approach is met by
   * the settle (a short glide onto it, never a jump); then the microscopic damped weight — felt, not seen. A QUICK
   * absorb has no settle (the token is drawn in) and glides only when its end moved.
   */
  function touchdown(done: () => void): void {
    touchdownRan = true;
    dropExpect(piece);
    // A turn still owed lands now at the latest (a dive into a covered cell); the touchdown is then asked about its paint.
    if (!turned && paint !== undefined && paint.plan.turn !== 'none') {
      handOver(1);
    }
    report.layer = layer;
    askPaint('touchdown');
    if (report.end === undefined) {
      report.end = 'live';
    }
    const live = report.end === 'stand-in' || opts.liveTo === undefined ? undefined : opts.liveTo();
    const glide = live !== undefined && transferEndMoved(restingAt, live);
    if (glide) {
      restingAt = live;
      if (report.end === 'live') {
        report.end = 'moved';
      }
    }
    report.restAt = restingAt;
    if (settleMs <= 0 && !glide) {
      done();
      return;
    }
    const tl = gsap.timeline({onComplete: done});
    settling = tl;
    if (glide) {
      tl.to(chip, {x: restingAt.x - w / 2, y: restingAt.y - h / 2, duration: Math.max(0.08, settleMs / 1000), ease: 'power2.out'});
    } else {
      tl.to(chip, {y: `+=${settlePx}`, duration: 0.08, ease: 'power1.out'});
      tl.to(chip, {y: `-=${settlePx}`, duration: (settleMs / 1000) - 0.08, ease: 'power2.out'});
    }
  }

  const finished: Promise<'landed' | 'done'> = touched.then(() => {
    if (unborn) {
      return 'done' as const;
    }
    if (opts.hold) {
      return 'landed' as const;
    }
    return absorbChip(piece, restingAt, absorbMs).then(() => 'done' as const);
  });
  // A launch that never fired (a killed timeline, the guard's budget) resolves with the touchdown: never a hang.
  void touched.then(launchedResolve);
  const launched = launchedAt;

  return {launched, touched, finished, report};
}

/**
 * A DETACHED flight (PL-165, the owner's law «результат переживает поверхность»): the destination exists but is
 * COVERED by the standing surface that produced the token (the ДОП. РЕСУРСЫ satellite under the action composer's
 * glass while its ledger pays) — so the chip is BORN on its visible source and pops out of it like any token, then
 * WAITS there in the app-level layer (`.con-transfer`, above every band surface) while the surface leaves under it;
 * only when the destination is painted does the arc start, from where the chip stands to the measured point. A
 * destination that never opens within the caller's budget is no destination: the chip is ABSORBED IN PLACE (the
 * counter ticks with its chip — the honest degradation), never flown into glass.
 *
 * `launched` resolves at the POP — the token has left its source, which is the moment the caller's own flow may go
 * on (its surface may now fold: the chip no longer needs it). `touched` resolves at the real touchdown, or at the
 * in-place absorb. The birth is the same `bornThenFlown` beat as every chip (painted at its source first).
 */
export type DetachedFlightOpts = TransferFlightOpts & {
  /** Resolves with the measured destination once it is painted, or undefined once the wait is over. */
  awaitTo: () => Promise<TransferPoint | undefined>;
  /** The wait's own ceiling (already motion-scaled) — the guard budget of the whole flight includes it. */
  waitBudgetMs: number;
  /** The arc starts (the destination opened) — the run's bookkeeping turns the waiting chip into a flying one. */
  onArc?: () => void;
};

export function runDetachedTransferFlight(piece: TransferStagePiece, opts: DetachedFlightOpts): TransferFlightHandles {
  const chip = piece.chip;
  const report: TransferFlightReport = {};
  let unborn = false;
  let from = opts.from;
  const w = chip.offsetWidth || 48;
  const h = chip.offsetHeight || 48;
  const startTilt = (opts.index % 2 === 0 ? -1 : 1) * 7;
  const pace = opts.pace ?? 1;
  const popMs = motionMs(TRANSFER_POP_MS) * pace;
  const arcMs = motionMs(TRANSFER_ARC_MS) * pace;
  const settleMs = motionMs(TRANSFER_SETTLE_MS) * pace;
  const settlePx = Math.max(2, Math.round(2.5 * opts.uiScale));
  // The waiting pose: the chip has popped OUT of its source (a quarter of the bloom) and holds there, square.
  const holdScale = transferChipScaleAt(0.25);

  gsap.set(chip, {
    x: opts.from.x - w / 2,
    y: opts.from.y - h / 2,
    scale: transferChipScaleAt(0),
    rotation: startTilt,
    transformOrigin: 'center center',
    autoAlpha: 0,
  });

  let launchedResolve: () => void = () => {};
  const launchedAt = new Promise<void>((resolve) => {
    launchedResolve = resolve;
  });
  // Where the chip came to rest — its destination, or its source when it never left (read by the absorb, whatever ended the flight).
  let restingAt: TransferPoint = opts.from;
  // The arc's timeline, once the destination has opened — what the safety catches up on a starved renderer (`guarded`).
  let flight: gsap.core.Timeline | undefined;
  let flightStartedAt = 0;
  const touched = guarded((done) => bornThenFlown(chip, opts.delayMs, () => {
    // THE POP — the chip is born at its source and comes whole out of it; then it has LEFT its source.
    const pop = gsap.timeline({onComplete: () => {
      launchedResolve();
      void opts.awaitTo().then((to) => {
        if (to === undefined) {
          // Nowhere visible to go: absorbed where it stands — the counter ticks with its chip.
          report.end = 'lost';
          report.restAt = restingAt;
          done();
          return;
        }
        opts.onArc?.();
        report.end = 'live';
        const ceiling = transferCeilingFor(from, to, h, opts.uiScale, topRailBottom());
        const plan = transferArcPlan(from, to, transferLiftBias(opts.index), ceiling, opts.launch);
        const prog = {q: 0};
        // THE DESTINATION IS AN OBJECT, NOT THE POINT IT WAS READ AT (T06 — FLAKE ZERO, CI 43863065930
        // `console-habitat-science`): the destination «opened» when two probe ticks read it still — and on a starved
        // software frame two reads can both fall inside a re-layout whose transition has not started yet (the satellite
        // held at its pre-leave pose by a pending start), so the arc flew to where the cell WAS and touched down off it.
        // Like every flight: past `TRANSFER_RETARGET_AT` the destination is read LIVE once and the difference ramped
        // in; at the touchdown it is read once more and a moved end is met by a short glide — never a jump.
        const corr = {x: 0, y: 0, readAt: -1};
        const arc = gsap.timeline({onComplete: () => touchdownDetached(done)});
        flight = arc;
        flightStartedAt = flowClock().now();
        arc.to(prog, {
          q: 1,
          duration: arcMs / 1000,
          ease: 'power1.inOut',
          onUpdate: () => {
            if (corr.readAt < 0 && prog.q >= TRANSFER_RETARGET_AT && opts.liveTo !== undefined) {
              corr.readAt = prog.q;
              const live = opts.liveTo();
              if (live !== undefined) {
                corr.x = live.x - plan.p1.x;
                corr.y = live.y - plan.p1.y;
                report.end = transferEndMoved(plan.p1, live) ? 'moved' : 'live';
              }
            }
            const p = transferArcPoint(plan, prog.q);
            const cw = transferRetargetWeight(prog.q, corr.readAt);
            gsap.set(chip, {
              x: p.x + corr.x * cw - w / 2,
              y: p.y + corr.y * cw - h / 2,
              // From the waiting pose to the landing size — the same approach curve as every flight's second half.
              scale: holdScale + (transferChipScaleAt(Math.max(0.25, prog.q)) - holdScale) * prog.q,
            });
          },
          onComplete: () => {
            restingAt = {x: plan.p1.x + corr.x, y: plan.p1.y + corr.y};
          },
        }, 0);
      });
    }});
    pop.to(chip, {autoAlpha: 1, scale: holdScale, rotation: 0, duration: popMs / 1000, ease: 'power1.out'}, 0);
  }, () => {
    // THE BIRTH FRAME (T06): the same live source as an ordinary flight — gone → no chip, moved → born where it is.
    if (opts.liveFrom === undefined) {
      if (barePointUnborn(from)) {
        report.born = 'unpainted';
        report.unbornBy = unbornBy(from);
        unborn = true;
        done();
        return false;
      }
      report.born = 'painted';
      report.bornAt = from;
      return true;
    }
    const at = opts.liveFrom();
    if (at === undefined || birthPointCovered(at)) {
      report.born = 'unpainted';
      report.unbornBy = unbornBy(at);
      unborn = true;
      done();
      return false;
    }
    from = at;
    restingAt = at;
    gsap.set(chip, {x: at.x - w / 2, y: at.y - h / 2});
    report.born = 'painted';
    report.bornAt = at;
    return true;
  }, opts.wave), opts.delayMs + popMs + opts.waitBudgetMs + arcMs + settleMs + waveAllowanceMs(opts.wave), () => {
    // A STARVED RENDERER (see `guarded`): an arc in the air is rendered to its landing — its own completion sets the
    // resting point to the destination and resolves; a chip still waiting for its destination stays where it stands.
    if (!chip.isConnected || flight === undefined || flight.progress() >= 1) {
      return false;
    }
    report.caughtUp = 'arc';
    report.behindTheWall = behindTheWall(flight, flightStartedAt);
    flight.progress(1);
    return true;
  }, undefined, undefined, report);
  /**
   * THE DETACHED TOUCHDOWN: the destination read once more — moved since the approach → a short glide onto where it
   * stands NOW (the settle's length), else the damped settle — then the absorb reads `restingAt`.
   */
  function touchdownDetached(done: () => void): void {
    const live = opts.liveTo?.();
    const glide = live !== undefined && transferEndMoved(restingAt, live);
    if (glide) {
      restingAt = live;
      report.end = 'moved';
    }
    report.restAt = restingAt;
    const tl = gsap.timeline({onComplete: done});
    if (glide) {
      tl.to(chip, {x: restingAt.x - w / 2, y: restingAt.y - h / 2, duration: Math.max(0.08, settleMs / 1000), ease: 'power2.out'});
    } else {
      tl.to(chip, {y: `+=${settlePx}`, duration: 0.08, ease: 'power1.out'});
      tl.to(chip, {y: `-=${settlePx}`, duration: Math.max(0.02, (settleMs / 1000) - 0.08), ease: 'power2.out'});
    }
  }
  // A DETACHED token keeps no place in its wave's touchdown order: its arc waits for a surface to leave (seconds), so it
  // lets its followers touch down from its pop on (and from its end, whatever ended it).
  const leaveLandingOrder = () => {
    if (opts.wave !== undefined) {
      releaseLandingSlot(opts.wave.gate, opts.wave.index);
    }
  };
  void launchedAt.then(leaveLandingOrder);
  void touched.then(leaveLandingOrder);

  const finished: Promise<'landed' | 'done'> = touched.then(() => (unborn ? undefined : absorbChip(piece, restingAt, motionMs(TRANSFER_BEAT_MS) * pace))).then(() => 'done' as const);
  // A pop that never came resolves the launch with the touchdown (a second leave of the landing order is a no-op).
  void touched.then(launchedResolve);
  const launched = launchedAt;
  return {launched, touched, finished, report};
}

/**
 * The contact beat + absorb: a pointed one-shot halo wakes on the
 * destination zone while the chip is drawn INTO it — short, material,
 * no bloom, no bounce.
 */
function absorbChip(piece: TransferStagePiece, at: TransferPoint, beatMs: number): Promise<void> {
  // THE HALO KEEPS ITS FULL BEAT whatever the absorb's speed: a QUICK absorb (PL-140) sinks the chip in 180 ms, but the
  // contact's mark is what the eye (and every probe) reads as «it landed» — shortened with the sink it was visible for
  // ≈ 120 ms and fell inside one stalled frame on a loaded 4K runner. Only the piece's removal waits for it; the
  // touchdown (and so the next link's birth) was released before this ran.
  const haloMs = Math.max(beatMs, motionMs(TRANSFER_BEAT_MS));
  let absorb: gsap.core.Timeline | undefined;
  return guarded((done) => {
    const tl = gsap.timeline({onComplete: done});
    absorb = tl;
    if (piece.beat !== undefined) {
      const bw = piece.beat.offsetWidth || 56;
      gsap.set(piece.beat, {
        x: at.x - bw / 2,
        y: at.y - bw / 2,
        scale: 0.55,
        autoAlpha: 0.5,
        transformOrigin: 'center center',
      });
      tl.to(piece.beat, {scale: 1.35, autoAlpha: 0, duration: haloMs / 1000, ease: 'power2.out'}, 0);
    }
    tl.to(piece.chip, {scale: 0.5, autoAlpha: 0, duration: Math.min(0.24, beatMs / 1000), ease: 'power2.in'}, 0.02);
  }, haloMs + 200, () => {
    // A STARVED RENDERER (see `guarded`): the absorb is RENDERED to its end — the chip gone, the halo spent — before the
    // beat resolves; resolved while GSAP still lagged, the token's ends were released and its surface folded under a chip
    // still painted at the touchdown (`console-utopia-invest` C under a forced starvation: the price «−1» seen over the
    // board a second after its touchdown).
    absorb?.progress(1);
    // CAUGHT UP (the absorb is rendered to its end, its `onComplete` resolved the beat already) — the designed road on a
    // starved renderer, never a ceiling line on the wait graph's worklist.
    return absorb !== undefined;
  });
}

/** Absorb a RESTING (hold-mode) chip — the sale's post-commit settle. */
export function settleTransferChip(piece: TransferStagePiece, at: TransferPoint, beatMs: number): Promise<void> {
  return absorbChip(piece, at, beatMs);
}

/** Abort/unmount: kill the piece's tweens (idempotent). */
export function killTransferPiece(piece: TransferStagePiece): void {
  pendingStarts.get(piece.chip)?.cancel();
  gsap.killTweensOf(piece.chip);
  if (piece.beat !== undefined) {
    gsap.killTweensOf(piece.beat);
  }
  if (piece.expect !== undefined) {
    gsap.killTweensOf(piece.expect);
    gsap.set(piece.expect, {autoAlpha: 0});
  }
}
