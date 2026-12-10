/*
 * @console-shared LIVE — console native stands on this file.
 *
 * CLONE-PROXY CARD FLIGHTS — fly pixel-true CLONES of real card nodes
 * rect→rect. Extracted from the draft workspace's LT spread/collect (its
 * `flyClones`) so every surface that moves a card between two of ITS OWN
 * mounted seats speaks the same physical language instead of re-rolling the
 * zoom/coordinate math (the campaign carryover picker is the second client).
 *
 * The physics contract this implements (`.claude/rules/console-ui.md`
 * § A FLYING CARD):
 *  · the flight layer is mounted by the BODY, never inside the surface —
 *    `position: fixed` resolves against ANY ancestor that establishes a
 *    containing block (a transform, an entrance animation, a `zoom`);
 *  · the clone reproduces the RENDERED size via its own `zoom` = rect /
 *    natural width, is PLACED with left/top in its own zoomed space and only
 *    ever moves by a DELTA — a translate-for-placement multiplies any zoom
 *    rounding into the «cards fly in from the top-left» bug;
 *  · touchdown = the real slot materializes UNDER the clone, the clone leaves
 *    on the NEXT frame — never a crossfade of identical twins — and only once
 *    the place STANDS (`whenPlaceStands`, for a flight that names its place);
 *  · every card lands on its own cadence (the stagger sits at the
 *    landing-cadence floor), and the batch owns and disposes ITS clones.
 */
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import {consoleMotionMs} from '@/client/console/composables/useConsoleReducedMotion';
import {whenPainted} from '@/client/console/session/sessionWaits';
import {entrancePending, LandingRect, liveMotionsOf, restingRectOf} from '@/client/console/cardFlight/landingRect';
import {FlowScope, motion, polled} from '@/client/console/kernel/flowScope';
import {TWEEN_OWNED_ATTR} from '@/client/console/surfaceMotion/tweenOwnership';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';

/** Rects for every name, or undefined when ANY is unmeasurable — a
 *  half-measured convoy teleports half its cards, so it never flies. */
export function measureCardRects(
  names: ReadonlyArray<CardName>,
  elOf: (n: CardName) => HTMLElement | null,
): Map<CardName, DOMRect> | undefined {
  const out = new Map<CardName, DOMRect>();
  for (const name of names) {
    const el = elOf(name);
    const r = el?.getBoundingClientRect();
    if (r === undefined || r.width < 8 || r.height < 8) {
      return undefined;
    }
    out.set(name, r);
  }
  return out;
}

/**
 * A CLONE LANDS WHERE ITS CARD WILL REST (`.claude/rules/animations.md` § Landing rects are RESTING rects). A flight's
 * destination is measured while its surface is often still ARRIVING — the draft's inspect row is read one frame after
 * its stage mounts, the stage 44 px low and at 0.992 of its size — and a raw `getBoundingClientRect()` aims the clone
 * at a place the card is only passing through: the clone stood 48 px under its card at 4K and the hand-over stepped
 * it there in one frame (the Steam Machine's frames, 2026-12-05). The destination of a clone flight is read HERE,
 * through `restingRectOf` (the entrance of the element and of its ancestors un-mapped to its end); a SOURCE stays raw —
 * it is where the card is now. `undefined` — not there, or too small to be a card.
 */
export function landingRectOf(el: HTMLElement | null | undefined): LandingRect | undefined {
  if (el === null || el === undefined) {
    return undefined;
  }
  const r = restingRectOf(el);
  return r.width < 8 || r.height < 8 ? undefined : r;
}

/** Destination rects for every name (each where its card will REST), or undefined when ANY is unmeasurable. */
export function measureCardLandingRects(
  names: ReadonlyArray<CardName>,
  elOf: (n: CardName) => HTMLElement | null,
): Map<CardName, LandingRect> | undefined {
  const out = new Map<CardName, LandingRect>();
  for (const name of names) {
    const r = landingRectOf(elOf(name));
    if (r === undefined) {
      return undefined;
    }
    out.set(name, r);
  }
  return out;
}

/** How often the place is looked at again while it has not begun its entrance (a `<Transition>` lets go of its start
 *  pose two frames after it inserts). */
export const LANDING_ENTRANCE_POLL_MS = 8;
/** The ceiling of that wait — «never happened», not a schedule: past it the place is measured as it stands and the
 *  flight still flies (and the kernel says the bound once). Never motion-scaled: it is bound to an event. */
export const LANDING_ENTRANCE_CEILING_MS = 2000;

/**
 * WHERE THE CARDS WILL REST, ASKED WHEN IT CAN BE ANSWERED (`landingRect.ts` ⚠ — an entrance that has not begun).
 * While a place, or a zone it stands in, still wears an entrance's START pose nothing can say where it will rest: no
 * animation is live to un-map, and the pose's end is not readable. The draft's inspect row was read one frame after
 * its stage mounted — every clone landed 48 px under its card at 4K, and `restingRectOf` alone could not help it. So
 * the question waits for the moment it can be answered: a wait of the kernel, owned by the CALLER's scope, re-read
 * on the clock because a class leaving an element is no reactive edge. `then` receives the resting rects, or
 * `undefined` when a card is not there.
 *
 * THE WAIT SETTLES ON EVERY WAY IT ENDS BUT ONE. Met — measured. Bound (the ceiling), or refused before it ever stood
 * (`cycle`) — measured AS THE PLACE STANDS: the flight still flies, and the caller's own «flight in progress» is never
 * left raised by a wait that answered nothing. CANCELLED is the one silent end, and only because the owner is the
 * SURFACE's own scope: its end means the component is going — its unmount disposes the clones of every flight
 * (`CloneFlightHandle.dispose`) and nothing of it is left to answer to. Never hand this a scope that outlives the
 * surface.
 */
export function whenLandingMeasurable(
  owner: FlowScope,
  names: ReadonlyArray<CardName>,
  elOf: (n: CardName) => HTMLElement | null,
  then: (to: Map<CardName, LandingRect> | undefined) => void,
): void {
  void owner.wait(polled('a landing place has begun its entrance', () => !names.some((n) => entrancePending(elOf(n))), LANDING_ENTRANCE_POLL_MS), {
    bound: {ms: LANDING_ENTRANCE_CEILING_MS},
    onSettle: (result) => {
      if (result.status !== 'cancelled') {
        then(measureCardLandingRects(names, elOf));
      }
    },
  });
}

/** The ceiling of a hand-over's wait for its place to stand — «never happened», not the pace of the motion it waits
 *  out (a zone's entrance: 90 + 300 ms at ×1); scaled up with a slower setting, never down (`motionCeilingMs`). */
export const PLACE_STANDS_CEILING_MS = 1200;

/**
 * A CLONE HANDS OVER TO A PLACE THAT STANDS (`landingRect.liveMotionsOf` — the played hero's `heroPlaceStill` is the
 * same law). A clone lands on the rect its card will REST in; at the touchdown the real card is revealed under it and
 * the clone leaves a frame later. The flight runs on GSAP's clock; the zone its place stands in arrives on the
 * compositor's — a transition whose start a starved renderer resolves a frame or more after the flight's — so «the
 * flight (460 ms) outlasts the entrance (90 + 300 ms)» is a race of two clocks, never an order. The draft's inspect
 * card was revealed under its clone while its stage still stood 8.1 px low at 0.9986 of its size (the entrance's
 * last sixth), and the clone went on the next frame: the card stepped there (CI 2026-12-09, run 48297435781, #381;
 * its retry — the very same clone rect, the card under it to 0.1 px). So the hand-over waits for every motion the place
 * — or a zone it stands in — is still in to END: each motion's own `finished`, a wait of the kernel in `owner`, under a
 * ceiling. The clone stands on the resting rect meanwhile, the only picture of the card. A place that stands — or is
 * not there — is handed over in the very call.
 *
 * THE WAIT ONLY DELAYS A HAND-OVER, IT NEVER LOSES ONE: met — the place stands; bound — handed over as it stands (the
 * kernel says the bound once); refused (`cycle`) or CANCELLED — handed over at once. A touchdown is what the caller
 * counts to finish its flight: a wait that answered nothing would leave the caller's «in flight» raised. The owner is
 * the FLIGHT's scope (`flyCardClones` opens it): its end — the flight disposed, its surface gone — collapses every
 * wait still standing into the hand-over the flight made before this wait existed.
 */
export function whenPlaceStands(owner: FlowScope, el: HTMLElement | null | undefined, then: () => void): void {
  const motions = el === null || el === undefined ? [] : liveMotionsOf(el);
  if (motions.length === 0) {
    then();
    return;
  }
  const ended = Promise.all(motions.map((m) => m.finished.then(() => undefined, () => undefined)));
  void owner.wait(motion('a landing place ends the motion it is still in', {finished: ended}), {
    bound: {ms: motionCeilingMs(PLACE_STANDS_CEILING_MS)},
    onSettle: () => then(),
  });
}

export type CloneFlightOptions = {
  names: ReadonlyArray<CardName>;
  /** The REAL card node to clone for this name (its printed face at its
   *  rendered size — the parity contract's «same picture» half). */
  sourceEl: (name: CardName) => HTMLElement | null;
  /** Where each card IS (raw — `measureCardRects`). */
  from: Map<CardName, LandingRect>;
  /** Where each card will REST (`measureCardLandingRects` / `landingRectOf` — never a raw rect of a place). */
  to: Map<CardName, LandingRect>;
  /**
   * The PLACE each card is handed over to, and the scope that owns the flight (the surface's own): a touchdown waits
   * for that place to STAND (`whenPlaceStands`). Without it a touchdown hands over on the flight's own clock.
   */
  place?: {owner: FlowScope, elOf: (name: CardName) => HTMLElement | null};
  /** The flight layer's class (per-surface, for styling/diagnostics). */
  layerClass: string;
  /** Per-card touchdown — reveal the REAL destination slot here. */
  onLand: (name: CardName) => void;
  /** The whole convoy has landed and every clone left. */
  onDone: () => void;
  /** Base per-card travel (default 460 ms through the motion scale). */
  travelMs?: number;
  /** Launch stagger (default 96 ms — the landing-cadence floor). */
  staggerMs?: number;
};

export type CloneFlightHandle = {
  /** Tear the layer down (unmount safety) — interrupt callbacks still run. */
  dispose(): void;
};

export function flyCardClones(opts: CloneFlightOptions): CloneFlightHandle {
  const layer = document.createElement('div');
  layer.className = opts.layerClass;
  layer.style.cssText = 'position:fixed;inset:0;z-index:11640;pointer-events:none;overflow:clip;';
  document.body.appendChild(layer);
  // The flight's own scope: the hand-overs' waits stand in it, and its end (the flight done or disposed) lets no
  // wait outlive it (`whenPlaceStands` — a cancelled wait hands over at once).
  const handOvers = opts.place?.owner.open('task', 'a clone flight\'s hand-overs');
  let landed = 0;
  const total = opts.names.length;
  const finishOne = (name: CardName) => {
    opts.onLand(name);
    landed++;
    if (landed >= total) {
      handOvers?.end({how: 'done'});
      // Handoff: reveal happened per-card; the layer leaves next frame — a RELEASE (the host waits for `onDone`): it
      // comes on the frame, or shortly when none paints, or when the session ends.
      void whenPainted(1, 50).then(() => opts.onDone());
    }
  };
  opts.names.forEach((name, i) => {
    const src = opts.sourceEl(name);
    const f = opts.from.get(name);
    const t = opts.to.get(name);
    if (src === null || f === undefined || t === undefined) {
      finishOne(name);
      return;
    }
    const clone = src.cloneNode(true) as HTMLElement;
    // The source sits under an ancestor `zoom`; the clone reproduces the
    // RENDERED size via its own zoom = rect / natural (see the header for
    // why placement is left/top in the clone's OWN zoomed space and the
    // movement a DELTA — never a translate-for-placement).
    const natural = src.offsetWidth || 1;
    const z = f.width / natural;
    // A CLONE HAS NO STATE — AND NO TRANSITION (`tweenOwnership.ts` § a tween owns its property): the cloned face
    // keeps its classes, and a premium card's hover lift is `transition: transform 160ms` (`.pcard--interactive`).
    // Under the flight's per-frame writes that transition is a LAG: the clone trailed its own tween by 160 ms over
    // the whole way and was still short of its slot when it was handed over (the witness's `fought`, 23 frames).
    // The mark is the owner's (the one rule of the sheet reads it), worn for the clone's whole life.
    clone.style.cssText = `position:fixed;left:${(f.left / z).toFixed(2)}px;top:${(f.top / z).toFixed(2)}px;` +
      `margin:0;zoom:${z.toFixed(4)};transform-origin:top left;will-change:transform;`;
    clone.setAttribute(TWEEN_OWNED_ATTR, '');
    // De-identify: a clone must never be found by slot/zoom resolvers.
    clone.removeAttribute('data-zoom-slot');
    for (const el of Array.from(clone.querySelectorAll(
      '[data-zoom-slot], [data-tray-slot], [data-inspect-slot], [data-hand-dock-card], [data-carry-card], [data-carry-slot]'))) {
      el.removeAttribute('data-zoom-slot');
      el.removeAttribute('data-tray-slot');
      el.removeAttribute('data-inspect-slot');
      el.removeAttribute('data-hand-dock-card');
      el.removeAttribute('data-carry-card');
      el.removeAttribute('data-carry-slot');
    }
    layer.appendChild(clone);
    const scale = t.width / f.width;
    gsap.set(clone, {x: 0, y: 0, scale: 1});
    const dur = consoleMotionMs(opts.travelMs ?? 460) / 1000;
    const at = i * (consoleMotionMs(opts.staggerMs ?? 96) / 1000);
    const tl = gsap.timeline({delay: at});
    tl.to(clone, {x: (t.left - f.left) / z, duration: dur, ease: 'power2.inOut'}, 0);
    tl.to(clone, {y: (t.top - f.top) / z, duration: dur, ease: 'power3.out'}, 0);
    tl.to(clone, {scale, duration: dur, ease: 'power2.inOut'}, 0);
    // Touchdown: the real slot materializes UNDER the clone — once its place STANDS (the clone rests on the resting
    // rect meanwhile); the clone leaves on the next frame (never a crossfade of identical twins).
    const handOver = () => {
      finishOne(name);
      void whenPainted(1, 50).then(() => clone.remove());
    };
    const settle = () => {
      if (handOvers === undefined) {
        handOver();
        return;
      }
      whenPlaceStands(handOvers, opts.place?.elOf(name), handOver);
    };
    tl.eventCallback('onComplete', settle);
    tl.eventCallback('onInterrupt', settle);
  });
  if (total === 0) {
    handOvers?.end({how: 'done'});
    opts.onDone();
  }
  return {
    dispose: () => {
      handOvers?.end({how: 'cancelled', reason: 'the clone flight was disposed'});
      layer.remove();
    },
  };
}
