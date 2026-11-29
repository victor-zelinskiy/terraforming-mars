import {gsap} from 'gsap';

/**
 * THE MOTION WITNESS — is ANYTHING on the page actually moving (or scheduled to)? A blocking animation hold claims «a
 * story is playing, wait for it»; the witness checks the claim against the page: a GSAP tween or delayed call not yet
 * finished, a CSS animation / transition / Web Animation running. Ambient loops (an infinite repeat) are no witness —
 * they move forever and prove nothing.
 *
 * Why: the liveness arbiter counts a blocking hold as «in flight» for `ANIMATION_STALL_GRACE_MS` (20 s) whatever it
 * holds, so a hold that outlived its motion (a seeder deferring its fly for a covered board, a story whose tween was
 * killed) kept the screen dead ~30 s before the first rung — longer than a player waits (the Hi-Tech Lab lesson of
 * 2026-11-09: a cure that comes after the reload is no cure). ARMED (2026-11-09, after a shadow of 528 e2e specs with
 * 0 still holds): the shell names a hold standing STILL (`[liveness] still hold`) and feeds the wait graph its
 * `stillMs`; a blocking hold's motion target is then a dead end, ended through the owner's `expire` (`hold-expire`).
 * A hold that may honestly stand still declares `waitsFor: 'player' | 'server'` (the audit of all 76 holds).
 */
export type MotionWitness = {gsap: number, css: number};

/** Sources, injectable for the unit spec. */
export type MotionSources = {
  tweens: () => ReadonlyArray<{paused(): boolean, progress(): number, repeat(): number}>,
  animations: () => ReadonlyArray<{playState: string, effect: {getTiming(): {iterations?: number}} | null}>,
};

const PAGE_SOURCES: MotionSources = {
  tweens: () => gsap.globalTimeline.getChildren(true, true, false) as unknown as ReadonlyArray<{paused(): boolean, progress(): number, repeat(): number}>,
  animations: () => (typeof document !== 'undefined' && typeof document.getAnimations === 'function' ? document.getAnimations() : []),
};

/** What moves on the page right now — finite motion only (a tween not finished, an animation running). */
export function witnessMotion(sources: MotionSources = PAGE_SOURCES): MotionWitness {
  let tweens = 0;
  for (const t of sources.tweens()) {
    if (!t.paused() && t.progress() < 1 && t.repeat() !== -1) {
      tweens++;
    }
  }
  let css = 0;
  for (const a of sources.animations()) {
    const iterations = a.effect?.getTiming().iterations ?? 1;
    if (a.playState === 'running' && Number.isFinite(iterations)) {
      css++;
    }
  }
  return {gsap: tweens, css};
}

export function motionWitnessed(w: MotionWitness): boolean {
  return w.gsap + w.css > 0;
}

/**
 * Does ANYTHING move? — the cheap form the shell polls: a running GSAP tween answers at once; only with none is the
 * document asked (`getAnimations()` forces a style recalc — never paid while a tween already proves motion).
 */
export function pageMoves(sources: MotionSources = PAGE_SOURCES): boolean {
  for (const t of sources.tweens()) {
    if (!t.paused() && t.progress() < 1 && t.repeat() !== -1) {
      return true;
    }
  }
  for (const a of sources.animations()) {
    const iterations = a.effect?.getTiming().iterations ?? 1;
    if (a.playState === 'running' && Number.isFinite(iterations)) {
      return true;
    }
  }
  return false;
}

/** How long blocking holds may stand with NOTHING moving before the shadow names them. */
export const STILL_HOLD_SHADOW_MS = 6_000;

/**
 * THE HOLDS A STILL PAGE IS JUDGED BY (PURE): the blocking ones (`label[blocking]`) that claim a MOTION right now — a
 * hold that says it waits on the player (`holdWaitsForPlayer` — its declaration or its own present-tense word) may
 * honestly stand still, and a page standing still under it proves nothing (CI's autopilot, browser games 157005 /
 * 157014: the scales' story behind the transport's alert the player had not dismissed yet, named «nothing moving»).
 */
export function holdsJudgedStill(labels: ReadonlyArray<string>, waitsForPlayer: (label: string) => string | undefined): Array<string> {
  return labels.filter((l) => l.endsWith('[blocking]') && waitsForPlayer(l.slice(0, -'[blocking]'.length)) === undefined);
}

/**
 * The still-hold clock (PURE — the shell feeds it once a second): since when blocking holds stood with nothing moving,
 * and whether this tick crosses the shadow's threshold (named once per still spell).
 */
export type StillHoldState = {since: number, named: boolean};

/**
 * `starved` — THE PAGE IS NOT PAINTING (`frameWitness.pageStarvedNow`): STILLNESS IS COUNTED ON THE PAINTED CLOCK, like
 * every bound over a motion (FREEZE ZERO, stage 1). «Nothing moves» on a page behind another window says nothing of a
 * hold: a wave of tokens waits there for frames that come once a second, between two births no tween exists at all,
 * and the still spell it collected was held against the motion the moment the page was looked at again (CI's
 * two-window pass, 2026-11-18, `fz3` · `duo` · `robotics-factory-one`: a long NATIVE frame every second up to 313.8 s,
 * «still hold … 6s» at 314.4 s, `dead-end hold:resource-transfer` at 317.4 s). A starved look restarts the spell: a
 * hold that is truly stuck is named `STILL_HOLD_SHADOW_MS` of PAINTED stillness after the page returns.
 */
export function observeStillHold(state: StillHoldState, now: number, blocking: boolean, moving: boolean, starved = false): {state: StillHoldState, cross: boolean, stillMs: number} {
  if (!blocking || moving || starved) {
    return {state: {since: 0, named: false}, cross: false, stillMs: 0};
  }
  const since = state.since === 0 ? now : state.since;
  const stillMs = now - since;
  const cross = !state.named && stillMs >= STILL_HOLD_SHADOW_MS;
  return {state: {since, named: state.named || cross}, cross, stillMs};
}
