/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE TWO WAITS EVERY MOTION MODULE WRITES BY HAND (architecture v2 — docs/claude/console/architecture-v2/PLAN.md
 * §10 · C1) — as kernel waits with an owner.
 *
 *  · `whenPainted(n, boundMs)` — «the pose has reached the screen»: `n` painted frames from now. The hand-written
 *    form is two nested animation-frame callbacks beside a timer that resolves the same promise and is cleared by
 *    them — and the form WITHOUT the timer is an await that never resolves in a window that does not paint (a
 *    suspended TV, an occluded window, a starved compositor). Here the bound is not optional.
 *
 *  · `span(ms)` — «a beat of stillness»: the promise around a bare timer. As a span of an owner it is over at once
 *    when the owner ends (a director's pause does not keep a dead game's sequence alive for its full length).
 *
 * The owner is the run the wait serves when the caller has one (`run.scope`, `hold.scope`, a frame's scope) and the
 * session otherwise. Neither ever rejects, neither ever hangs.
 */
import {gsap} from 'gsap';
import {beat, createFlowSignal, FlowScope, frames, signalled} from '@/client/console/kernel/flowScope';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';

/**
 * Resolves once the page has painted `count` times — or `boundMs` have passed without that many frames, or the owner
 * has ended. The bound only lets the flow go on; it never moves anything.
 */
export function whenPainted(count = 2, boundMs = 400, owner: FlowScope = consoleSessionScope()): Promise<void> {
  return owner.wait(frames(count), {bound: {ms: boundMs, quiet: 'a frame that did not paint — the flow goes on'}}).then(() => undefined);
}

/**
 * A beat of `ms` in the owner's life: resolves when it has passed, or at once when the owner ended first. DECLARED as a
 * beat (`beat`), unlike a bare `sleep`: it may stand for a motion under an input gate, briefly (`motionUnder`).
 */
export function span(ms: number, owner: FlowScope = consoleSessionScope()): Promise<void> {
  return owner.wait(beat(ms), {bound: {ms: ms + 60_000, quiet: 'a beat ends on its own timer'}}).then(() => undefined);
}

/*
 * ── THE MOTION CLOCK ─────────────────────────────────────────────────────────────────────────────────────────────────
 * A beat that paces TWEENS rides GSAP's clock (`gsap.delayedCall`), not the wall clock: on a starved frame GSAP's lag
 * smoothing stretches every timeline, and a wall-clock timer beside them fires early relative to the motion it was
 * meant to follow (animations.md § A MOTION IS RIGHT ON A SLOW FRAME). What a bare `delayedCall` lacks is an OWNER: it
 * fires into a surface that left, and nobody can see it standing. These are `delayedCall` WITH an owner — a row of the
 * wait table, taken back (or released) when the owner ends. The time is in MILLISECONDS, already through the motion
 * scale of the caller (`motionMs(…)`). A pause says WHAT it is: a `motionBeat` (a beat, in flight) or a `motionNet`
 * (a net, never in flight) — there is no third kind (`motionPauseGuard.spec`).
 */

/** The safety over a beat's own ceiling — `span`'s («a beat ends on its own timer»): one rule for every declared beat. */
export const BEAT_SAFETY_MS = 60_000;

/**
 * A BEAT ON THE MOTION CLOCK — a pause somebody wrote on purpose (a read, the gap before the next row, a dissolve
 * before a swap): `run` is called `ms` of GSAP time from now, and never after the owner has ended. Returns the cancel
 * (idempotent).
 *
 * DECLARED as a beat of the flow: a `motion` row with its pause (`beat: true`), the contract of `span` on GSAP's clock.
 * So every door and the beat law read it as IN FLIGHT while it stands (FREEZE ZERO · #166 — the ledger's one read,
 * 1.4 s, was a `timer` row the law could not see, and «Действия карт · Выполняется…» stood «QUIET» over it).
 * Its bound is `motionCeilingMs(ms)` + span's own safety: past it the row is let go and the kernel names it, but the
 * pacing still fires only from GSAP. A hidden page holds GSAP, and a beat that fired before the motion it paces would
 * be wrong. The cost, said here so nobody reads the law's silence as proof: on a VISIBLE page whose GSAP is stalled,
 * a beat hides «quiet» up to that safety, exactly as `span` does.
 */
export function motionBeat(ms: number, what: string, run: () => void, owner: FlowScope = consoleSessionScope()): () => void {
  let owed = true;
  if (owner.ended !== undefined) {
    return () => {
      owed = false;
    };
  }
  const over = createFlowSignal();
  const call = gsap.delayedCall(Math.max(0, ms) / 1000, () => {
    // The owner's end is read HERE, not only from the wait's settle below: that settle is a microtask, and GSAP time
    // seeked in the same task as the end (`globalTimeline.time(…)`, a scene's `progress(1)`) would pace a dead surface.
    if (owed && owner.ended === undefined) {
      owed = false;
      over.emit();
      run();
    }
  });
  void owner.wait({...signalled(what, over, 'motion'), pause: {ms, beat: true}}, {bound: {ms: motionCeilingMs(ms) + BEAT_SAFETY_MS}})
    .then((result) => {
      // The owner ended first: the beat dies with it (a dead surface is never paced). Its bound only names it.
      if (result.status === 'cancelled') {
        owed = false;
        call.kill();
      }
    });
  return () => {
    if (owed) {
      owed = false;
      call.kill();
      over.emit();
    }
  };
}

/**
 * A NET on the motion clock: `run` is called `ms` of GSAP time from now — and never after the owner has ended — when
 * what it nets has NOT come (a walk's stall net, a leg's landing safety, a scene's ceiling). A `timer` row: never «in
 * flight», so a door or the beat law never takes a net for a beat. A pause somebody wrote on purpose is a
 * `motionBeat`, never this (`motionPauseGuard.spec`). Returns the cancel (idempotent).
 */
export function motionNet(ms: number, what: string, run: () => void, owner: FlowScope = consoleSessionScope()): () => void {
  let forget: () => void = () => {};
  const call = gsap.delayedCall(Math.max(0, ms) / 1000, () => {
    forget();
    run();
  });
  forget = owner.note(what, () => call.kill(), ms);
  return () => {
    forget();
    call.kill();
  };
}

/**
 * A BEAT'S RELEASE on the motion clock — a pause somebody wrote on purpose whose end is OWED even when its owner goes
 * first (a read before the scene is declared over, a flare's flag, a phase that must land): `release` is called exactly
 * once — at `ms` of GSAP time, OR when the owner ends, whichever comes first — unless the returned `disarm` is called
 * before either. (An owner already gone: a microtask later, never inside this call.)
 *
 * DECLARED as a beat, like `motionBeat`: a `motion` row with its pause (`beat: true`) while it stands — in flight for
 * every door and the beat law (#166: the same pauses as `timer` rows read «QUIET»). Its bound is the same as
 * `motionBeat`'s: past it the row is let go and named; the release still comes from GSAP or the owner's end.
 */
export function motionBeatGuarantee(ms: number, what: string, release: () => void, owner: FlowScope = consoleSessionScope()): () => void {
  let owed = true;
  const due = (): void => {
    if (owed) {
      owed = false;
      release();
    }
  };
  if (owner.ended !== undefined) {
    void Promise.resolve().then(due);
    return () => {
      owed = false;
    };
  }
  let undefer: () => void = () => {};
  const cancel = motionBeat(ms, what, () => {
    undefer();
    due();
  }, owner);
  // The owner ending first is the other way it comes due — in the same task as the end (its cleanups), so no GSAP seek
  // after the end slips in between; taken back once the beat has passed, so a long-lived owner keeps no stale cleanup.
  undefer = owner.defer(() => {
    cancel();
    due();
  });
  return () => {
    if (owed) {
      owed = false;
      undefer();
      cancel();
    }
  };
}

/**
 * A NET'S RELEASE on the motion clock — a safety whose `release` lets go of something that should have come (a
 * backstop over a dissolve's own report, a wait's ceiling, a poll's next look, an intake whose tokens never came):
 * `release` is called exactly once — at `ms` of GSAP time, OR when the owner ends, whichever comes first — unless the
 * returned `disarm` is called before either. (An owner already gone: a microtask later, never inside this call.) A
 * `timer` row: never «in flight». A pause somebody wrote on purpose is a `motionBeatGuarantee`, never this
 * (`motionPauseGuard.spec`).
 */
export function motionNetGuarantee(ms: number, what: string, release: () => void, owner: FlowScope = consoleSessionScope()): () => void {
  let owed = true;
  let call: gsap.core.Tween | undefined = undefined;
  let forget: () => void = () => {};
  const fire = (): void => {
    if (!owed) {
      return;
    }
    owed = false;
    forget();
    call?.kill();
    release();
  };
  if (owner.ended !== undefined) {
    void Promise.resolve().then(fire);
    return () => {
      owed = false;
    };
  }
  call = gsap.delayedCall(Math.max(0, ms) / 1000, fire);
  // The owner ending first is the other way it comes due: the row's withdrawal IS the release.
  forget = owner.note(what, fire, ms);
  return () => {
    owed = false;
    forget();
    call?.kill();
  };
}

/**
 * A FLIGHT'S GUARANTEED RELEASE — `owner.guarantee`, in a row the graph can READ. `release` is called exactly once: at
 * `ms` of the wall clock or when the owner ends, unless the returned `disarm` is called first (the flight landed, or
 * was taken back). A guarantee's own row is a timer, which neither the wait graph nor the law of the input gates reads:
 * a pad shut under one stood over nothing while its cards flew. This row is family `motion`, and it stands exactly as
 * long as the release is owed. (An owner already gone: a microtask later, never inside this call.)
 */
export function flightGuarantee(ms: number, what: string, release: () => void, owner: FlowScope = consoleSessionScope()): () => void {
  let owed = true;
  const end = (): void => {
    if (owed) {
      owed = false;
      release();
    }
  };
  if (owner.ended !== undefined) {
    void Promise.resolve().then(end);
    return () => {
      owed = false;
    };
  }
  const over = createFlowSignal();
  void owner.wait(signalled(what, over, 'motion'), {bound: {ms, quiet: `${what} — its bound`}, onSettle: end});
  return () => {
    owed = false;
    over.emit();
  };
}

/**
 * A beat of `ms` on the motion clock: resolves when it has passed, or at once when the owner ended first. A DECLARED
 * beat (`motionBeat`): in flight while it stands (#166).
 */
export function motionSpan(ms: number, owner: FlowScope = consoleSessionScope()): Promise<void> {
  return new Promise<void>((resolve) => {
    // (The owner's end is the other way a span comes due — resolved, never left hanging.)
    motionBeatGuarantee(ms, `${Math.round(ms)}ms of motion`, resolve, owner);
  });
}

