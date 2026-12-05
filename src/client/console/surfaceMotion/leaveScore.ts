/**
 * A LEAVE IS NOT EATEN BY THE MOUNT THAT FOLLOWS IT — a leave written as a SCORE and played on the COMPOSITOR's clock
 * (`.claude/rules/animations.md` § A MOTION IS RIGHT ON A SLOW FRAME BY CONSTRUCTION, laws 7 and 18).
 *
 * A surface's leave is built in the task of the press that dismisses it — and the surface that takes its place is
 * mounted in the same flush. GSAP's clock advances only at a tick and runs THROUGH that task (a frame under 500 ms is
 * booked whole): at the first tick after a heavy mount the leave's timeline is already over, its end calls `done()`,
 * and the surface is taken away at the opacity it had in the last frame the player saw. The quick wheel opening the
 * Parliament showed NOT ONE frame of its 180 ms leave on the first pick and one on the second (the Steam Machine's
 * frames and the compositor's own film, 2026-12-05): a cut where a recede was written. The section leave met the same
 * class and was moved to the compositor (`surfaceMotionDirector` § THE SECTION LEAVE IS A CROSSFADE); this module is
 * that cure as a tool, for a leave with several voices.
 *
 * THE SCORE is the leave said once: who moves, the pose it ends in, when (base ms from the leave's start). It is
 * PLAYED by the compositor (`playLeaveOnCompositor` — WAAPI, opacity and transform only, both ends of every voice
 * written): the animations start at the
 * first commit AFTER the mounting task and run their whole length whatever the main thread does meanwhile, and the
 * leave's end is their own finish — never a clock that ran while nothing was painted. The same score is played by
 * GSAP only where an element cannot animate (a test DOM — `playLeaveTweened`): one description, two clocks, never two
 * choreographies.
 *
 * A POSE IS ABSOLUTE, as the tweens it replaces were: `x` / `y` / `scale` name the transform the voice ENDS in (the
 * state's own transform — an armed lift — is where it starts from: read once, at the leave's start).
 * The end is HELD (`fill`) until the surface is taken away; a kill gives every element back at once.
 */
import {gsap} from 'gsap';
import {MOTION_EASE, motionMs} from '@/client/components/motion/motionTokens';
import type {NetEpisode} from '@/client/console/surfaceMotion/promptHandoffMotion';

/** The pose a voice ENDS in. An absent member is not written. Lengths are CSS px (already on the UI's unit). */
export type LeavePose = {opacity?: 0, x?: number, y?: number, scale?: number};

/** One voice of a leave: its elements, the pose they end in, and when — base ms, resolved through `motionMs`. */
export type LeaveVoice = {
  els: ReadonlyArray<HTMLElement>,
  to: LeavePose,
  /** From the leave's start to this voice's first frame. */
  at: number,
  /** The voice's own length. */
  ms: number,
  /** The transform's origin, where the pose scales about something other than the centre. */
  origin?: string,
};

export type LeaveScore = ReadonlyArray<LeaveVoice>;

/** The score's length, base ms: the end of its last voice. */
export function leaveScoreMs(score: LeaveScore): number {
  return score.reduce((end, voice) => Math.max(end, voice.at + voice.ms), 0);
}

/** A voice that moves somebody (an empty set — a tile that is not on this wheel — is no voice). */
const sounding = (score: LeaveScore): Array<LeaveVoice> => score.filter((voice) => voice.els.length > 0);

/** Can every element of the score be animated by the compositor (WAAPI)? */
export function leavePlaysOnCompositor(score: LeaveScore): boolean {
  return score.every((voice) => voice.els.every((el) => typeof el.animate === 'function'));
}

/** The one keyframe a voice's animation ends in. */
export type PoseFrame = {opacity?: number, transform?: string};

/** The pose as the keyframe a WAAPI animation ends in. */
export function poseKeyframe(to: LeavePose): PoseFrame {
  const frame: PoseFrame = {};
  if (to.opacity !== undefined) {
    frame.opacity = to.opacity;
  }
  if (to.x !== undefined || to.y !== undefined || to.scale !== undefined) {
    const move = to.x !== undefined || to.y !== undefined ? `translate(${to.x ?? 0}px, ${to.y ?? 0}px)` : '';
    const size = to.scale !== undefined ? `scale(${to.scale})` : '';
    frame.transform = `${move} ${size}`.trim();
  }
  return frame;
}

/**
 * WHERE A VOICE STARTS — said, never implied: the element's computed opacity / transform at the leave's start, for the
 * properties its pose names. A keyframe set with an IMPLICIT start (one keyframe, the start left to the underlying
 * value) is not something every engine hands to its compositor; with both ends written the animation is the plainest
 * thing a compositor can run. (The state's own transition is already off — `data-motion-leaving` — so the computed
 * value is the state's, not a value on its way.)
 */
export function startKeyframe(el: Element, to: LeavePose): PoseFrame {
  const cs = getComputedStyle(el);
  const frame: PoseFrame = {};
  if (to.opacity !== undefined) {
    const opacity = Number(cs.opacity);
    frame.opacity = cs.opacity === '' || !Number.isFinite(opacity) ? 1 : opacity;
  }
  if (to.x !== undefined || to.y !== undefined || to.scale !== undefined) {
    frame.transform = cs.transform === '' ? 'none' : cs.transform;
  }
  return frame;
}

/**
 * PLAY THE SCORE ON THE COMPOSITOR. `finish` is called once, when the LAST animation has finished by itself — or been
 * finished by the hook's net (`finish()` below, which fires each animation's own end). Returns what the director's
 * live registry and the net ask of an episode: `kill` (every animation cancelled, nothing called), `moving` (a start
 * still pending — a commit waiting behind a long task — is a motion on its way, never a stall), `finish`.
 */
export function playLeaveOnCompositor(score: LeaveScore, finish: () => void): NetEpisode {
  const animations: Array<Animation> = [];
  for (const voice of sounding(score)) {
    const frame = poseKeyframe(voice.to);
    for (const el of voice.els) {
      if (voice.origin !== undefined) {
        el.style.transformOrigin = voice.origin;
      }
      // (`fill: both` — the start keyframe is HELD through the voice's delay: with a written start the delay phase
      // must paint it, exactly as the underlying value was painted.)
      animations.push(el.animate([startKeyframe(el, voice.to), frame], {
        duration: motionMs(voice.ms), delay: motionMs(voice.at), easing: MOTION_EASE.exit, fill: 'both',
      }));
    }
  }
  if (animations.length === 0) {
    finish();
    return {kill: () => {}, moving: () => false, finish: () => {}};
  }
  let settled = 0;
  for (const a of animations) {
    a.onfinish = () => {
      settled++;
      if (settled === animations.length) {
        finish();
      }
    };
  }
  return {
    kill: () => {
      for (const a of animations) {
        a.onfinish = null;
        a.cancel();
      }
    },
    moving: () => animations.some((a) => a.pending || a.playState === 'running'),
    finish: () => {
      for (const a of animations) {
        try {
          a.finish();
        } catch {
          // A cancelled / detached animation cannot be finished — the net ends the leave without it.
        }
      }
    },
  };
}

/** THE SAME SCORE ON GSAP's CLOCK — only where an element cannot animate (a test DOM). */
export function playLeaveTweened(score: LeaveScore, finish: () => void): gsap.core.Timeline {
  const tl = gsap.timeline({onComplete: finish});
  for (const voice of sounding(score)) {
    const to: gsap.TweenVars = {duration: motionMs(voice.ms) / 1000, ease: 'power2.in'};
    if (voice.to.opacity !== undefined) {
      to.autoAlpha = voice.to.opacity;
    }
    if (voice.to.x !== undefined) {
      to.x = voice.to.x;
    }
    if (voice.to.y !== undefined) {
      to.y = voice.to.y;
    }
    if (voice.to.scale !== undefined) {
      to.scale = voice.to.scale;
    }
    if (voice.origin !== undefined) {
      to.transformOrigin = voice.origin;
    }
    tl.to([...voice.els], to, motionMs(voice.at) / 1000);
  }
  return tl;
}

/** Play the score on the clock the page has: the compositor's wherever every element can animate. */
export function playLeaveScore(score: LeaveScore, finish: () => void): NetEpisode {
  return leavePlaysOnCompositor(score) ? playLeaveOnCompositor(score, finish) : playLeaveTweened(score, finish);
}
