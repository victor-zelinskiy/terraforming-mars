/*
 * playedHeroDirector — the GSAP hands of the played-card hero scene.
 *
 * Owns ONLY the DOM/tween work on the proxy stage (ConsolePlayedHeroLayer):
 * placement over the source, the lift beat, the hero arc (position + scale +
 * roll + the event flip + shade + one restrained frame sweep, all driven by
 * ONE linear progress tween mapped through the model's speed profile), the
 * final-approach retarget, the frame-exact handoff, the dissolve, and the kill
 * switch. No game state, no Vue.
 *
 * Physics discipline (the project flight rules): transform/opacity only, all
 * rects measured BEFORE the timeline (plus ONE live re-read on the final
 * approach), one gsap.set per frame on two elements, `will-change` scoped to
 * the proxy's own CSS class, every entry point resolves (guarded budgets) and
 * `killHeroTweens` reverts everything.
 */

import {gsap} from 'gsap';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {whenPainted} from '@/client/console/session/sessionWaits';
import {
  HeroRect, HeroPathPlan, heroPoint, heroProgressAt, heroScaleAt, heroTiltAt, heroFlipAt,
  HERO_LIFT_SCALE, HERO_RETARGET_AT, HERO_SHADE_OUT_FROM,
} from '@/client/console/played/playedHeroModel';
import {birthFrame} from '@/client/console/cardFlight/birthFrame';
import {followPlace, newFlightBend} from '@/client/console/cardFlight/finalApproach';

export type HeroStageEls = {
  proxy: HTMLElement,
  flip: HTMLElement | undefined,
  shade: HTMLElement | undefined,
  sweep: HTMLElement | undefined,
};

/** Natural design width of the premium card face (`.pcard`). */
const CARD_NATURAL_W = 320;

type ProxyGeometry = {
  /** gsap scale at flight start = the source box scale (typography true). */
  baseScale: number,
  /** Natural (unscaled) proxy height derived from the REAL source rect. */
  naturalH: number,
  /** The source box AT REST (what `baseScale` describes) — the plan's scale
   *  ratio is measured against THIS, never against the lifted proxy. */
  restRect: HeroRect,
  /** The proxy is LAID OUT as its place (`layHeroProxyAs`): the zoom its face wears; `undefined` — a scaled natural face. */
  laid?: number,
};

let geometry: ProxyGeometry | undefined;

/**
 * THE TOUCHDOWN IS LAID OUT AS ITS PLACE (the owner's «at the very end of its flight the card hops onto its place in one
 * frame», 2026-12-03). The handoff was geometry-exact (0.3 px at 4K on the Steam Machine) and still one frame of it CHANGED THE PICTURE:
 * a film of the landing showed 6–9 % of the pixels inside the landed card's own box stepping at the frame the proxy
 * went — every line of the card a pixel off, its type re-set. The proxy is the natural 320-px face under a `transform:
 * scale`; the real card is LAID OUT at its size by a CSS `zoom` (borders and type snapped to the pixel grid). Two
 * pipelines never draw one picture, so «two identical frames, then the proxy goes» was two different ones.
 *
 * A place that says how it lays its card out (`HeroRect.zoom`) is answered in kind: on the touchdown frame — the
 * flight's own last frame, the card still arriving — the proxy takes the place's box, its face takes the place's
 * `zoom`, and its transform is the identity at a whole pixel. From there to the handoff it IS the picture the real
 * card paints. A place that says nothing keeps the transform pose (the pose every flight had).
 *
 * Returns whether the proxy WAS laid out: a stage with no face to zoom (no `flip`) cannot be, and its caller writes the
 * transform pose instead — the touchdown frame always writes a pose.
 */
export function layHeroProxyAs(els: HeroStageEls, place: HeroRect & {zoom: number}): boolean {
  if (geometry === undefined || els.flip === undefined) {
    return false;
  }
  geometry.laid = place.zoom;
  els.flip.style.setProperty('zoom', String(place.zoom));
  gsap.set(els.proxy, {width: place.w, height: place.h, x: Math.round(place.x), y: Math.round(place.y), scale: 1, rotation: 0});
  return true;
}

/** Is the proxy laid out as its place (and no longer a scaled natural face)? */
export function heroProxyLaid(): boolean {
  return geometry?.laid !== undefined;
}

/** The rest box the proxy was born over (undefined before placement). */
export function heroProxyRestRect(): HeroRect | undefined {
  return geometry?.restRect;
}

/**
 * Position the proxy pixel-perfect over the captured source rect (natural
 * width, outer scale, top-left origin — the shared proxy discipline). MUST
 * run in the same synchronous turn as blanking the source. Returns false on
 * a degenerate rect (caller degrades to the no-flight path).
 */
export function placeHeroProxy(els: HeroStageEls, rect: HeroRect): boolean {
  if (rect.w < 10 || rect.h < 10) {
    return false;
  }
  const baseScale = rect.w / CARD_NATURAL_W;
  geometry = {baseScale, naturalH: rect.h / baseScale, restRect: {...rect}};
  // A new flight leaves as the scaled natural face again (the last one may have landed laid out as its place).
  els.flip?.style.removeProperty('zoom');
  // CENTER origin: the roll pivots around the card's middle (a corner pivot
  // reads as a swing, not a banking card), and the position math collapses
  // to "translate the natural box so its centre sits at the path point" —
  // scale-independent.
  gsap.set(els.proxy, {
    width: CARD_NATURAL_W,
    height: geometry.naturalH,
    x: rect.x + rect.w / 2 - CARD_NATURAL_W / 2,
    y: rect.y + rect.h / 2 - geometry.naturalH / 2,
    scale: baseScale,
    rotation: 0,
    transformOrigin: 'center center',
    autoAlpha: 1,
  });
  if (els.flip !== undefined) {
    gsap.set(els.flip, {rotationY: 0});
  }
  if (els.shade !== undefined) {
    gsap.set(els.shade, {autoAlpha: 0, scaleX: 1});
  }
  if (els.sweep !== undefined) {
    gsap.set(els.sweep, {autoAlpha: 0, backgroundPosition: '130% 0'});
  }
  return true;
}

/**
 * Bounded-promise wrapper (the guarded() discipline of cardExitDirector). The safety is on the WALL clock and GSAP's
 * is not (`lagSmoothing` books a long frame as 33 ms), so on a starved frame it fires mid-arc: it CATCHES the motion
 * UP — the run's timeline is finished (`progress(1)`: its last frame puts the piece on its live end, its own
 * `onComplete` resolves) — and never resolves a card still in the air (animations.md § A MOTION IS RIGHT ON A SLOW
 * FRAME, law 1). A run that hands back no animation resolves as before.
 */
function guarded(run: (done: () => void) => gsap.core.Animation | void, budgetMs: number): Promise<void> {
  return new Promise<void>((resolve) => {
    let settled = false;
    let anim: gsap.core.Animation | void = undefined;
    const done = () => {
      if (!settled) {
        settled = true;
        disarm();
        resolve();
      }
    };
    // A GUARANTEED release (the kernel's): at the budget, or when the game screen leaves — never a promise left pending.
    const disarm = consoleSessionScope().guarantee(budgetMs + 1200, 'a beat of the played hero', () => {
      if (anim !== undefined && !settled) {
        anim.progress(1);
      }
      done();
    });
    anim = run(done);
  });
}

/**
 * The lift HANDS OVER to the arc at this share of its duration: `power2.out`
 * has covered ~91 % of its travel by then and its tail is sub-pixel per
 * frame — a card that waits for the tail to finish reads as a full stop
 * between two motions. The arc plans from the LIVE rect and kills the lift,
 * so the two are one continuous gesture.
 */
const HERO_LIFT_HANDOFF = 0.7;

/**
 * Phase A — the lift-off: the card separates from the composer. A soft rise,
 * the ~1.05 scale, the contact shadow turning airborne. Physical, never
 * springy (power2.out, no overshoot). Resolves at the HANDOFF point (see
 * above), not at the tween's end.
 */
export async function playHeroLift(els: HeroStageEls, durationMs: number, still: () => boolean = () => true): Promise<void> {
  if (geometry === undefined) {
    return;
  }
  // BORN, THEN FLOWN (`cardFlight/birthFrame.ts`): the copy was mounted and laid over its card in this very task (its
  // face is a real card — tens of ms of script at 4K), and a timeline built here is already that task long at the first
  // frame the player sees: the 150 ms lift showed 55–75 % of its way in ONE frame (the motion witness on the start's
  // plays, 2026-12-03: `motion/jump/…con-played-hero__proxy`, 23–36 px from rest in 11 lifts of 15). The copy stands
  // for one painted frame and the lift is built on THAT frame's clock. Nothing waits for this but the lift itself — the
  // composer's close, the target's wait and every hold started where they start; `still` is the scene's own «mine»
  // (an abort that lands in the wait builds no lift).
  await birthFrame('the birth frame of the played hero\'s lift');
  const g = geometry;
  if (g === undefined || !still()) {
    return;
  }
  return guarded((done) => {
    const tl = gsap.timeline({onComplete: done});
    tl.to(els.proxy, {
      y: `-=${Math.round(10 * g.baseScale) + 4}`,
      scale: g.baseScale * HERO_LIFT_SCALE,
      duration: durationMs / 1000,
      ease: 'power2.out',
    }, 0);
    if (els.shade !== undefined) {
      tl.to(els.shade, {autoAlpha: 0.5, scaleX: 1.06, duration: durationMs / 1000, ease: 'power2.out'}, 0);
    }
    tl.call(done, undefined, (durationMs / 1000) * HERO_LIFT_HANDOFF);
    return tl;
  }, durationMs);
}

export type HeroFlightOpts = {
  isEvent: boolean,
  durationMs: number,
  uiScale: number,
  /**
   * THE FINAL-APPROACH RETARGET — a ONE-SHOT live read of the landing rect
   * (its RESTING geometry) taken at `HERO_RETARGET_AT` of the flight time.
   * The remainder of the path bends onto it with a 0 → 1 ramp: continuous
   * (no jump at the read), exact at the touchdown even when the slot re-fit
   * or finished its own entry under the arc. `undefined` keeps the plan.
   */
  retarget?: () => HeroRect | undefined,
  /** Fired ONCE as the card passes the apex (p = 0.5, its fastest frame) —
   *  where the host swaps the proxy's face to the destination's picture. */
  onApex?: () => void,
};

/**
 * Phase C/D — the hero arc + landing. ONE linear tween drives a progress
 * value; the model's speed profile (brisk approach → cinematic apex glide →
 * decisive exit → calm final 20%) maps it to path progress, and position,
 * scale, roll, the event flip, the shade and the one frame sweep are all
 * derived per frame from that single value — the whole card behaves as one
 * physical object on one curve. The arc IS the landing: its calm tail brings
 * the card to rest in the slot, and nothing moves after that.
 */
export function playHeroFlight(els: HeroStageEls, plan: HeroPathPlan, opts: HeroFlightOpts): Promise<void> {
  const g = geometry;
  if (g === undefined) {
    return Promise.resolve();
  }
  const flightSec = opts.durationMs / 1000;
  let sweepFired = false;
  let apexFired = false;
  // The retarget correction (centre offset + scale delta) — the follower of `cardFlight/finalApproach.ts`.
  const corr = newFlightBend();
  // The arc takes the card over from the lift's tail (see HERO_LIFT_HANDOFF):
  // the plan started from the live rect, so the lift's remainder is already
  // inside the path — its tween must not keep writing y/scale underneath.
  gsap.killTweensOf(els.proxy);
  if (els.shade !== undefined) {
    gsap.killTweensOf(els.shade);
  }
  return guarded((done) => {
    const prog = {q: 0};
    const tl = gsap.timeline({onComplete: done});
    tl.to(prog, {
      q: 1,
      duration: flightSec,
      ease: 'none',
      onUpdate: () => {
        const p = heroProgressAt(prog.q);
        // The slot is looked at on EVERY frame past the mark that can read it and FOLLOWED (`followPlace`): the
        // bend opens at the first readable frame, and a slot that moves again only adds to what is left to cover —
        // a stage still finishing its own emergence under the arc moved the slot after a one-shot read, and the
        // card touched down 1.6–3 px off it (CI 2026-11-09, `console-play-landing-geometry` fhd) before the commit
        // glided it the rest. An unreadable look is asked again on the next frame; at the touchdown nothing is
        // left, so the last painted pose IS the live slot.
        let place: HeroRect | undefined;
        if (prog.q >= HERO_RETARGET_AT && opts.retarget !== undefined) {
          const live = opts.retarget();
          if (live !== undefined && live.w > 4 && live.h > 4) {
            place = live;
          }
        }
        // ON THE FLIGHT'S CLOCK (`prog.q`), never on its path (`p`): the arc comes to REST before its place — by 85 %
        // of the time 1.2 % of the path is left — so a remainder decaying over the PATH left would arrive almost
        // whole in the three frames between the mark and the settle (two thirds of it in one frame at 30 fps: the very
        // hop the follower exists to prevent). Over the TIME left it is spread to the touchdown, and ends at rest.
        const bent = followPlace(corr, prog.q, place === undefined ? undefined : {
          x: place.x + place.w / 2 - plan.p1.x,
          y: place.y + place.h / 2 - plan.p1.y,
          scale: place.w / Math.max(1, g.restRect.w) - plan.targetScale,
        });
        const sc = g.baseScale * (heroScaleAt(p, plan) + bent.scale);
        const at = heroPoint(plan, p);
        // THE TOUCHDOWN FRAME: the proxy is laid out as its place (`layHeroProxyAs`) — from here to the handoff it is
        // the picture the real card paints. (An event lands face down on its pile: its back has no layout to match.)
        const laid = prog.q >= 1 && !opts.isEvent && place?.zoom !== undefined && layHeroProxyAs(els, {...place, zoom: place.zoom});
        if (!laid) {
          gsap.set(els.proxy, {
            x: at.x + bent.x - CARD_NATURAL_W / 2,
            y: at.y + bent.y - g.naturalH / 2,
            scale: sc,
            rotation: heroTiltAt(p, plan.peakTilt),
          });
        }
        if (!apexFired && p >= 0.5) {
          apexFired = true;
          opts.onApex?.();
        }
        if (opts.isEvent && els.flip !== undefined) {
          gsap.set(els.flip, {rotationY: heroFlipAt(p)});
        }
        if (els.shade !== undefined) {
          // Airborne belly: widest + softest at the apex; it LANDS at zero
          // before contact, so the touchdown frame paints nothing the real
          // slot does not.
          const airborne = Math.sin(Math.PI * Math.min(1, Math.max(0, p)));
          const landing = p <= HERO_SHADE_OUT_FROM ? 1 :
            Math.max(0, 1 - (p - HERO_SHADE_OUT_FROM) / (1 - HERO_SHADE_OUT_FROM));
          gsap.set(els.shade, {autoAlpha: (0.5 - 0.22 * airborne) * landing, scaleX: 1 + 0.14 * airborne});
        }
        // ONE restrained light sweep over the frame, fired at the apex
        // (a background-position glide inside the sweep's own clip box —
        // nothing translates outside the card silhouette).
        if (!sweepFired && p >= 0.44 && els.sweep !== undefined) {
          sweepFired = true;
          gsap.timeline()
            .set(els.sweep, {backgroundPosition: '130% 0'})
            .to(els.sweep, {autoAlpha: 0.32, duration: 0.09, ease: 'power1.in'})
            .to(els.sweep, {backgroundPosition: '-30% 0', duration: 0.36, ease: 'power2.inOut'}, '<')
            .to(els.sweep, {autoAlpha: 0, duration: 0.13, ease: 'power1.out'}, '-=0.14');
        }
      },
    }, 0);
    return tl;
  }, opts.durationMs);
}

/**
 * Reduced motion: one short controlled transition straight to the target —
 * no arc, no roll, the standalone table's event crossfades to its back at the midpoint (no 3D).
 * Same commit semantics as the full scene.
 */
export function playHeroReducedHop(els: HeroStageEls, target: HeroRect, durationMs: number, onApex?: () => void, flip = false): Promise<void> {
  const g = geometry;
  if (g === undefined) {
    return Promise.resolve();
  }
  const scale = target.w / CARD_NATURAL_W;
  return guarded((done) => {
    const tl = gsap.timeline({onComplete: done});
    tl.to(els.proxy, {
      x: target.x + target.w / 2 - CARD_NATURAL_W / 2,
      y: target.y + target.h / 2 - g.naturalH / 2,
      scale,
      rotation: 0,
      duration: durationMs / 1000,
      ease: 'power2.inOut',
    }, 0);
    if (els.shade !== undefined) {
      tl.to(els.shade, {autoAlpha: 0, duration: durationMs / 1000}, 0);
    }
    // The gentle non-3D turn / the face swap: both ride the midpoint.
    tl.call(() => onApex?.(), undefined, durationMs / 2000);
    // Only a card that turns in flight (the standalone table's event — `eventFlipsInFlight`) shows its back; every other
    // card lands face up (an event on the workspace stage turns there, after it paid — P84 · DK).
    if (flip && els.flip !== undefined) {
      tl.set(els.flip, {rotationY: 180}, durationMs / 2000);
    }
    return tl;
  }, durationMs);
}

/**
 * FINAL APPROACH (the rare pre-reveal correction) — glide the landed proxy
 * onto the re-measured REST box. With the in-flight retarget the landing is
 * exact by construction; this covers a slot that moved AFTER the touchdown
 * (a re-fit between the landing and the commit) and runs BEFORE the real
 * card is revealed, so the correction is never a double image. Same
 * positioning convention as the flight/hop (centre-anchored scale).
 */
export function glideHeroOnto(els: HeroStageEls, target: HeroRect, durationMs: number): Promise<void> {
  const g = geometry;
  if (g === undefined) {
    return Promise.resolve();
  }
  const laid = g.laid;
  if (laid !== undefined) {
    // A proxy laid out as its place travels as its place's box — its corner and its size, never a scale — and its
    // face's zoom travels with the box (a re-fit changes the place's SIZE: a face left at the old zoom would no longer
    // fill it). A place that says its zoom is believed; one that does not keeps the face's proportion to the box.
    const box = {
      x: Number(gsap.getProperty(els.proxy, 'x')), y: Number(gsap.getProperty(els.proxy, 'y')),
      w: Number(gsap.getProperty(els.proxy, 'width')), h: Number(gsap.getProperty(els.proxy, 'height')), zoom: laid,
    };
    const zoom = target.zoom ?? (box.w > 0 ? laid * target.w / box.w : laid);
    return guarded((done) => {
      return gsap.timeline({onComplete: done})
        .to(box, {
          x: Math.round(target.x), y: Math.round(target.y), w: target.w, h: target.h, zoom,
          duration: durationMs / 1000, ease: 'power2.out',
          onUpdate: () => {
            gsap.set(els.proxy, {x: box.x, y: box.y, width: box.w, height: box.h});
            els.flip?.style.setProperty('zoom', String(box.zoom));
            g.laid = box.zoom;
          },
        }, 0);
    }, durationMs);
  }
  const scale = target.w / CARD_NATURAL_W;
  return guarded((done) => {
    return gsap.timeline({onComplete: done})
      .to(els.proxy, {
        x: target.x + target.w / 2 - CARD_NATURAL_W / 2,
        y: target.y + target.h / 2 - g.naturalH / 2,
        scale,
        rotation: 0,
        duration: durationMs / 1000,
        ease: 'power2.out',
      }, 0);
  }, durationMs);
}

/**
 * THE FRAME-EXACT HANDOFF. The real card is already painted UNDER the proxy
 * with identical geometry (the caller revealed it and let Vue flush); the
 * proxy is removed on the NEXT painted frame — never faded. Why not a
 * crossfade: a fade makes the two copies visible AS TWO for its whole
 * duration, and everything that differs between them (shadow, rounding,
 * text hinting under `transform` vs `zoom`) shows up during it. Why not
 * hide-then-reveal: that is a blank frame. Two frames of pixel-identical
 * double is the only combination with neither artefact.
 */
export function hideHeroProxyNextFrame(els: HeroStageEls): Promise<void> {
  return new Promise<void>((resolve) => {
    const hide = () => {
      gsap.set(els.proxy, {autoAlpha: 0});
      resolve();
    };
    // Bounded: a starved compositor (a 4K capture, a suspended TV) must not
    // hold the transaction — the hide then lands with the next real frame.
    void whenPainted(2, 120).then(hide);
  });
}

/**
 * The proxy's CURRENT pose reaches the screen: resolves after the next painted frame (two rAFs — the first runs before
 * the paint, the second after it). Bounded on the wall clock for a compositor that never paints (a suspended TV); the
 * bound only lets the flow go on, it never moves the proxy.
 */
export function heroPoseNextFrame(): Promise<void> {
  return whenPainted(2, 400);
}

/** The proxy dissolves in place (the no-target fallback / the staged
 *  landing's exit WITH its workspace) — a short fade, nothing underneath. */
export function disposeHeroProxy(els: HeroStageEls, durationMs: number): Promise<void> {
  return guarded((done) => {
    return gsap.to(els.proxy, {autoAlpha: 0, duration: durationMs / 1000, ease: 'power1.out', onComplete: done});
  }, durationMs);
}

/** Abort/unmount: kill every tween on the stage (idempotent). */
export function killHeroTweens(els: HeroStageEls): void {
  gsap.killTweensOf(els.proxy);
  if (els.flip !== undefined) {
    gsap.killTweensOf(els.flip);
  }
  if (els.shade !== undefined) {
    gsap.killTweensOf(els.shade);
  }
  if (els.sweep !== undefined) {
    gsap.killTweensOf(els.sweep);
  }
}
