<template>
  <div
    ref="marker"
    class="scale-marker"
    :class="markerClasses"
    :data-scale-marker="accent"
    aria-hidden="true">
    <!--
      Four-child layout, intentionally compact.

        __glass  the cursor body — warm scale-tinted inner rim + cool
                 silver outer rim (via ::before). Carries the main
                 arrival accent: a single rim flash via box-shadow
                 keyframes on settle.
        __ping   one cool-silver sonar ring, invisible at rest,
                 expands + fades outward on settle. The secondary,
                 calmer arrival accent.
        __tick   two tangent ticks (radial-out / radial-in). Static.

      Ambient glow is folded into the glass's box-shadow stack — no
      separate halo div, no extra paint. Two arrival effects total
      (rim flash + ping), no halo breath, no tick twinkle, no motion
      blur.
    -->
    <div class="scale-marker__glass"></div>
    <div class="scale-marker__ping"></div>
    <div class="scale-marker__tick scale-marker__tick--top"></div>
    <div class="scale-marker__tick scale-marker__tick--bottom"></div>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * Track cursor for a board global-parameter dial (temperature / oxygen /
 * venus / oceans). Mounts beside the digits INSIDE the scale container,
 * in whose own coordinates the dial hands it their centres (`digits`).
 *
 * Visual: a soft glass disc that hugs the active digit, with a hairline
 * accent rim, two short tangent ticks (radial in/out — a "cursor" sat
 * on the dial), and an ambient halo behind. The digit itself reads on
 * top of the disc via the higher z-index on `.val-is-active` (see
 * `src/styles/globs.less`).
 *
 * Driven by the JS in this file: WAAPI traverses the digits'
 * centres along the arc so the cursor glides instead of teleporting.
 * Per-scale palette + active-digit text-glow live in
 * `src/styles/scale_marker.less` + `src/styles/globs.less`.
 *
 * (This comment opened the template; the template starts with its root now.)
 */

import {computed, nextTick, onBeforeUnmount, onMounted, PropType, ref, useTemplateRef, watch} from 'vue';
import {motionMs} from '@/client/components/motion/motionTokens';
import {reducedMotionActive} from '@/client/utils/reducedMotion';
import {noteScaleMarkerMoving, noteScaleMarkerSettled} from '@/client/components/board/scaleMarkerArrival';
import {accentBaseline, AccentName, DialDigit} from '@/client/components/board/animatedScaleMarkerState';
import {useFlowScope} from '@/client/console/session/useFlowScope';

type Anchor = DialDigit & {rot: number};

/*
 * Travel easing for the arc traversal. easeInOutCubic — a stronger,
 * more cinematic S-curve than the earlier Material easeInOut. Premium
 * UIs (Apple, Asmodee Digital) lean on this curve for "weighted glide"
 * motion: a deliberate easing-in, full acceleration through the middle
 * of the path, decisive easing-out. Reads markedly more polished than
 * the front-loaded easeOutQuint the rest of the feedback framework uses
 * — that curve is built for chip pops, not for long arc traversals.
 *
 * The settle pulse keeps the project-standard easeOutQuint (defined in
 * scale_marker.less) — it's a brief halo breath, not a traversal.
 */
const EASING = 'cubic-bezier(0.65, 0, 0.35, 1)';
const BASE_DURATION_MS = 340;
const PER_STEP_DURATION_MS = 130;
const MAX_DURATION_MS = 1280;
const SETTLE_DURATION_MS = 1170;

/*
 * Visual contract:
 *
 *   During travel — the marker glides QUIETLY. No extra glow, no blur,
 *   no rim energise. Just position interpolation along the arc. This
 *   keeps motion calm and avoids the "soap smear" look motion blur
 *   produces. The eye notices the glide because the position changes,
 *   not because the marker shouts about itself.
 *
 *   On arrival — a crisp, premium "lock in" pulse fires: halo breath,
 *   accent rim flash, and an outward sonar-ping ring. The accent is
 *   concentrated at the destination, not spread across the whole path.
 *
 * All three scales (temperature / oxygen / venus) share the same
 * structure, same animation, same arrival ping — only the colour
 * variables differ. See scale_marker.less.
 */

/**
 * AnimatedScaleMarker — drives the per-scale active-value marker on the
 * Mars board's global-parameter dials.
 *
 * Its anchors are the DIAL'S OWN GEOMETRY (`digits` — where `ArcScale` draws each printed value), never a measurement of the
 * digits' boxes. They used to be read off the page: a dial that mounted under a hidden board (the page opened on a question
 * asked from the hand) measured every digit at one point, took that for its map, and the cursors of every scale stood in
 * the corner under the top bar for the rest of the game — the observer meant to heal it watched a box of size zero, whose
 * size never changes (the E2E's effect-decision, 2026-12-25: a rating token with nowhere to be born).
 * When the bound `value` prop changes, the marker animates through every
 * intermediate anchor between old and new values — because each anchor
 * already sits on the arc, walking them produces an arc-following path
 * without any per-scale geometry duplication on the client.
 *
 * Mid-flight retargeting: a new `value` arriving during an active
 * animation cancels the running animation, captures the marker's CURRENT
 * visual transform via `getComputedStyle`, and uses it as the first
 * keyframe of the new trip — no snap.
 *
 * A board that re-fits or re-scales moves the whole dial by a transform: the cursor rides it, there is nothing to re-measure.
 *
 * Reduced motion: animations collapse to a short fade-step instead of a
 * multi-anchor traversal.
 *
 * ⭐ THE CURSOR MAY NEVER LAG THE DIAL IT SITS ON. The fill, the digits
 * and the HUD readout are plain reactive bindings — they cannot be late.
 * The cursor is the one element driven by imperative code, so it is the
 * only one that CAN be, and a ring pointing at 3 on a dial filled to 4
 * reads as a broken game, not as a late animation. Three rules keep it
 * honest, and each replaced a way it went out of sync:
 *
 *   1. THE ELEMENT'S INLINE TRANSFORM IS THE TRUTH, always written by us
 *      (`applyAnchor`) — never handed to `Animation.commitStyles()`,
 *      which throws whenever the target is not being rendered.
 *   2. A CHANGE IS NEVER DROPPED. `moveTo` is the single entry point and
 *      handles every state (value off the printed dial · hidden section) by RECOVERING, never by returning early. There is
 *      no latch that can leave the watcher permanently deaf.
 *   3. AN OFF-SCREEN CHANGE SNAPS. A traversal behind a `display: none`
 *      section is unreadable by definition, so the marker lands on the
 *      value immediately and the section handoff shows nothing but the
 *      truth.
 *
 * …and `reconcile()` re-asserts the invariant when the dial itself is redrawn (another field's ring).
 */
defineOptions({name: 'AnimatedScaleMarker'});
const props = defineProps({
  /**
   * Current scale value (e.g. temperature -22, oxygen 6, venus 14).
   * Must be one of the dial's printed values (`digits`) —
   * if it isn't, the marker stays at its previous position rather
   * than jumping to an undefined coordinate.
   */
  value: {
    type: Number,
    required: true,
  },
  /**
   * Theme accent. Sets the marker's color tone via CSS custom
   * properties (see scale_marker.less for the per-accent palette).
   */
  accent: {
    type: String as PropType<AccentName>,
    required: true,
  },
  /** The dial's printed values, each with the centre it is drawn at, in the container's own coordinates. */
  digits: {
    type: Array as PropType<ReadonlyArray<DialDigit>>,
    default: () => [],
  },
});

const flow = useFlowScope('animated-scale-marker');
const marker = useTemplateRef<HTMLElement>('marker');
const anchors = computed((): ReadonlyArray<Anchor> => anchorsOf(props.digits));
const currentValue = ref<number | undefined>(undefined);
let activeAnimation: Animation | null = null;
let cancelSettle = (() => {}) as () => void;
/**
 * The marker HAS a real position on the dial (an anchor was found for
 * the current value and the transform was written). Drives the opacity
 * class — and NOTHING else. It used to be a `ready` LATCH that also
 * gated the `value` watcher, which is how the ocean cursor died: the
 * ocean dial's digits are 1..9 (arcScaleConfigs.OCEAN_ARC), a game
 * starts at 0 oceans, so the mount hook found no anchor, returned early
 * and left the latch false — and the watcher then ignored every
 * subsequent ocean for the rest of the session. A value outside the
 * dial's printed range is a normal, RECOVERABLE state now: the marker
 * hides, keeps watching, and arrives the moment the value lands on a
 * cell that exists.
 */
const placed = ref(false);

const markerClasses = computed((): Array<string> => {
  const classes = [`scale-marker--${props.accent}`];
  classes.push(placed.value ? 'scale-marker--ready' : 'scale-marker--pending');
  return classes;
});

/**
 * The path of the cursor over the dial's digits: each centre, and the rotation DERIVED from the local arc tangent — the
 * marker's «up» along the arc's RADIAL direction at every value, so its two ticks stand across the band on every scale.
 */
function anchorsOf(digits: ReadonlyArray<DialDigit>): ReadonlyArray<Anchor> {
  // (In value order — the tangent of a digit is read between its neighbours.)
  const raw = [...digits].sort((a, b) => a.value - b.value);
  const out: Array<Anchor> = raw.map((r, i) => ({value: r.value, x: r.x, y: r.y, rot: computeRadialRotationDeg(raw, i)}));
  /*
   * Unwrap the rotation sequence so adjacent anchors never differ
   * by more than 180 deg. Without this, an arc whose tangent
   * sweeps past the −180 / +180 wrap (Venus does this near its
   * apex) makes WAAPI interpolate "the long way around the
   * circle" between two adjacent keyframes — the marker would
   * spin almost a full revolution between two anchors. Adding /
   * subtracting multiples of 360 keeps the sequence monotonic.
   */
  for (let i = 1; i < out.length; i++) {
    let diff = out[i].rot - out[i - 1].rot;
    while (diff > 180) {
      out[i].rot -= 360;
      diff -= 360;
    }
    while (diff < -180) {
      out[i].rot += 360;
      diff += 360;
    }
  }
  return out;
}
/**
 * Compute the marker rotation (degrees) at anchor index `i` so the
 * marker's "up" direction (where the top tick is, before rotation)
 * points along the local RADIAL direction — perpendicular to the
 * arc tangent at that point.
 *
 * Uses a centred difference (raw[i+1] − raw[i−1]) for interior
 * anchors and a one-sided difference at the endpoints. The
 * perpendicular sign is chosen consistently (tangent rotated 90 °
 * CCW in screen coords) — since the marker has SYMMETRIC top /
 * bottom ticks, either perpendicular direction lays the tick axis
 * radially; flipping sign just swaps which tick is "outer" vs
 * "inner". Visually identical for our two-tick design.
 */
function computeRadialRotationDeg(
  raw: ReadonlyArray<{x: number; y: number}>,
  i: number,
): number {
  if (raw.length < 2) {
    return 0;
  }
  let tx: number;
  let ty: number;
  if (i === 0) {
    tx = raw[1].x - raw[0].x;
    ty = raw[1].y - raw[0].y;
  } else if (i === raw.length - 1) {
    tx = raw[i].x - raw[i - 1].x;
    ty = raw[i].y - raw[i - 1].y;
  } else {
    tx = raw[i + 1].x - raw[i - 1].x;
    ty = raw[i + 1].y - raw[i - 1].y;
  }
  // Perpendicular to the tangent (rotated 90 ° CCW in screen
  // coords): (tx, ty) → (−ty, tx).
  const px = -ty;
  const py = tx;
  // CSS rotation α such that the marker's "up" direction
  // (sin α, −cos α) lines up with the perpendicular vector.
  // Solving: α = atan2(px, −py).
  return Math.atan2(px, -py) * 180 / Math.PI;
}
function findAnchorIndex(value: number): number {
  for (let i = 0; i < anchors.value.length; i++) {
    if (anchors.value[i].value === value) {
      return i;
    }
  }
  return -1;
}
function transformFor(a: Anchor): string {
  // translate to anchor centre, then a -50%/-50% back-translate so
  // the marker's own centre lines up with the anchor centre. Each
  // anchor's rotation makes the marker tangent to the arc.
  return `translate(${a.x}px, ${a.y}px) translate(-50%, -50%) rotate(${a.rot}deg)`;
}
function placeAt(value: number): void {
  const idx = findAnchorIndex(value);
  if (idx < 0) {
    return;
  }
  applyAnchor(anchors.value[idx]);
  currentValue.value = value;
  placed.value = true;
  publishPose(value);
}
/**
 * THE ARRIVAL SIGNAL (`scaleMarkerArrival.ts`): where the cursor RESTS —
 * `undefined` while a glide runs or off the printed dial. Published at
 * every write of a resting position (a snap, a finished glide) and at the
 * start of every glide, so a scene that tells what a step PAID (TR24's
 * tokens born at the marker) starts on the cursor's own clock, never a
 * guessed duration. Mirrored on the element (`data-scale-marker-at`) for
 * the probes.
 */
function publishPose(resting: number | undefined, target?: number): void {
  if (target !== undefined) {
    noteScaleMarkerMoving(props.accent, target);
  } else {
    noteScaleMarkerSettled(props.accent, resting);
  }
  const markerNow = marker.value ?? undefined;
  if (markerNow !== undefined) {
    if (resting !== undefined && target === undefined) {
      markerNow.dataset.scaleMarkerAt = String(resting);
    } else {
      delete markerNow.dataset.scaleMarkerAt;
    }
  }
}
/**
 * Write a position to the element's OWN inline style — the marker's
 * single source of visual truth.
 *
 * ⚠ Everything that ends an animation routes through here instead of
 * `Animation.commitStyles()`. commitStyles throws `InvalidStateError`
 * the moment the target «is not being rendered», and the console board
 * section is a `v-show` sibling: every parameter change that lands
 * while the player is in their hand / a workspace / another section
 * animates a `display: none` marker. The throw was caught and ignored,
 * the `cancel()` that follows then dropped the `fill: forwards` result,
 * and the cursor SNAPPED BACK to the transform of the previous value —
 * while the arc fill and the digits (plain reactive style bindings)
 * already read the new one. That is the desync: the ring one value
 * behind the dial it sits on, most often in multiplayer, where the
 * changes arrive from somebody else's turn while this player is
 * looking somewhere other than the board.
 */
function applyAnchor(a: Anchor): void {
  const markerNow = marker.value ?? undefined;
  if (markerNow === undefined) {
    return;
  }
  markerNow.style.transform = transformFor(a);
}
/**
 * The marker is actually being RENDERED (no `display: none` ancestor).
 * The marker is `position: absolute`, so a null offsetParent means
 * exactly that.
 */
function isRendered(): boolean {
  const markerNow = marker.value ?? undefined;
  return markerNow !== undefined && markerNow.offsetParent !== null;
}
/**
 * THE ONE ENTRY POINT for "the dial now reads `value`" — snap, glide or
 * hide, and never lose the change. Every caller (the prop watcher, the
 * dial's own redraw) goes through it, so a value can no longer be
 * dropped by a state the marker happened to be in.
 */
function moveTo(value: number): void {
  if (findAnchorIndex(value) < 0) {
    /*
     * OFF THE PRINTED DIAL — the ocean scale's digits start at 1 while
     * the parameter starts at 0. There is no cell to point at, so the
     * cursor steps off (the opacity transition carries it) and waits;
     * the first ocean brings it back on.
     */
    if (activeAnimation !== null) {
      activeAnimation.cancel();
      activeAnimation = null;
    }
    currentValue.value = undefined;
    placed.value = false;
    publishPose(undefined);
    return;
  }
  if (!placed.value || currentValue.value === undefined) {
    // No position to travel FROM (first placement, or a return from
    // off-dial): arrive rather than glide out of nowhere. Off-dial →
    // on-dial is a real arrival, so it earns the settle accent.
    const arriving = !placed.value && currentValue.value === undefined;
    placeAt(value);
    if (arriving && isRendered()) {
      triggerSettle();
    }
    return;
  }
  animateTo(value);
}
/**
 * The displayed value must equal the prop — asked when the dial is redrawn under the cursor (another field's ring).
 */
function reconcile(): void {
  if (currentValue.value !== props.value) {
    moveTo(props.value);
    return;
  }
  if (currentValue.value !== undefined) {
    // Same value, new coordinates.
    placeAt(currentValue.value);
  }
}
/**
 * Read the marker's CURRENT computed transform and return it as a
 * synthetic anchor. Used to seed a new animation when one is
 * already running so the marker doesn't snap back to the previous
 * waypoint. Returns undefined when the marker has no usable
 * transform (e.g. just mounted, never animated).
 */
function currentVisualAnchor(): Anchor | undefined {
  const markerNow = marker.value ?? undefined;
  if (markerNow === undefined) {
    return undefined;
  }
  const transform = window.getComputedStyle(markerNow).transform;
  if (transform === 'none' || transform === '') {
    return undefined;
  }
  const numbers = transform.match(/-?\d*\.?\d+/g);
  if (numbers === null || numbers.length < 6) {
    return undefined;
  }
  const a = parseFloat(numbers[0]);
  const b = parseFloat(numbers[1]);
  const tx = parseFloat(numbers[4]);
  const ty = parseFloat(numbers[5]);
  const w = markerNow.offsetWidth;
  const h = markerNow.offsetHeight;
  const rot = Math.atan2(b, a) * 180 / Math.PI;
  // tx/ty are the matrix translation (marker top-left in offsetParent
  // coords because the -50% portion is baked into the matrix).
  // Add w/2, h/2 back to recover the visual centre we use as anchor.
  return {value: Number.NaN, x: tx + w / 2, y: ty + h / 2, rot};
}
function animateTo(targetValue: number): void {
  const markerNow = marker.value ?? undefined;
  if (markerNow === undefined) {
    return;
  }
  const targetIdx = findAnchorIndex(targetValue);
  if (targetIdx < 0) {
    return;
  }
  const startIdx = currentValue.value !== undefined ?
    findAnchorIndex(currentValue.value) :
    -1;
  if (startIdx < 0) {
    // No known previous position — just snap to target.
    placeAt(targetValue);
    triggerSettle();
    return;
  }
  if (startIdx === targetIdx) {
    return;
  }

  /*
   * OFF-SCREEN fast path — the board section is hidden (`v-show`), so
   * there is no glide for anyone to read. SNAP: a traversal nobody
   * sees is pure waste, and worse, it is the state whose landing
   * cannot be committed (see `applyAnchor`) — the marker used to come
   * back from the hand one value behind the dial. Landing on the
   * value NOW is what makes the section handoff invisible.
   */
  if (!isRendered()) {
    if (activeAnimation !== null) {
      activeAnimation.cancel();
      activeAnimation = null;
    }
    placeAt(targetValue);
    return; // no settle: the arrival accent would play to an empty room
  }

  /*
   * Reduced-motion fast path: skip the arc traversal entirely.
   * The OS / user has asked for less movement, so we don't animate
   * along the dial at all — just snap the marker to the new
   * position and trigger the subtle arrival accent (the
   * `prefers-reduced-motion` block in scale_marker.less drops the
   * ping ring and softens the rim flash to a brief opacity-safe
   * brightness bump). Cancel any in-flight animation cleanly so
   * we don't have a flying ghost from an old trip.
   */
  if (prefersReducedMotion()) {
    if (activeAnimation !== null) {
      activeAnimation.cancel();
      activeAnimation = null;
    }
    placeAt(targetValue);
    triggerSettle();
    return;
  }

  // Mid-flight retarget: capture current visual position before
  // cancelling so the new animation starts from where the eye sees
  // the marker, not from the previous logical waypoint. Coalesces
  // rapid-fire value changes into one continuous glide instead of
  // stacking parallel animations.
  let seedAnchor: Anchor | undefined;
  if (activeAnimation !== null) {
    seedAnchor = currentVisualAnchor();
    // Freeze the pose we just read into the inline style BEFORE the
    // cancel drops the running keyframes — our own write, never
    // commitStyles (see `applyAnchor`).
    if (seedAnchor !== undefined) {
      applyAnchor(seedAnchor);
    }
    activeAnimation.cancel();
    activeAnimation = null;
  }

  const direction = targetIdx > startIdx ? 1 : -1;
  const arcFrames: Array<Anchor> = [];
  for (let i = startIdx; i !== targetIdx + direction; i += direction) {
    arcFrames.push(anchors.value[i]);
  }

  /*
   * If the in-flight animation gave us a seed anchor, unwrap its
   * rotation so it sits within ±180 ° of the first arc frame's
   * rotation. The browser's matrix-readback collapses rotations to
   * the [-180, 180] range, but our anchor sequence is unwrapped to
   * keep WAAPI interpolating the short way around the circle.
   * Without this correction, a Venus retarget that lands the seed
   * at e.g. matrix-read-180 ° while the first frame is unwrapped to
   * +182 ° would spin the marker almost a full revolution.
   */
  if (seedAnchor !== undefined && arcFrames.length > 0) {
    let diff = seedAnchor.rot - arcFrames[0].rot;
    while (diff > 180) {
      seedAnchor.rot -= 360;
      diff -= 360;
    }
    while (diff < -180) {
      seedAnchor.rot += 360;
      diff += 360;
    }
  }

  const frames: Array<Anchor> = seedAnchor !== undefined && arcFrames.length > 0 ?
    [seedAnchor, ...arcFrames.slice(1)] :
    arcFrames;

  const stepsCount = Math.abs(targetIdx - startIdx);
  // Scaled by the motion speed preset — the WGT marker HOLD in
  // WaitingFor.vue scales through the same motionMs, so the hold window
  // and the glide stay proportioned across presets.
  const duration = motionMs(Math.min(
    MAX_DURATION_MS,
    BASE_DURATION_MS + stepsCount * PER_STEP_DURATION_MS));

  const keyframes = frames.map((a) => ({transform: transformFor(a)}));
  const anim = markerNow.animate(keyframes, {
    duration,
    easing: EASING,
    fill: 'forwards',
  });
  activeAnimation = anim;
  currentValue.value = targetValue;
  placed.value = true;
  publishPose(undefined, targetValue);
  const destination = anchors.value[targetIdx];

  const onFinish = () => {
    if (activeAnimation === anim) {
      // Land on the DESTINATION we computed, written by us. The dial may have been redrawn mid-flight — the value's
      // current anchor is asked again, the trip's own keyframes are the stale ones by then.
      const idx = findAnchorIndex(targetValue);
      applyAnchor(idx >= 0 ? anchors.value[idx] : destination);
      anim.cancel();
      activeAnimation = null;
      // ARRIVED — the division is reached; a scene waiting for it may now tell what it paid.
      publishPose(targetValue);
    }
    triggerSettle();
  };
  anim.addEventListener('finish', onFinish);
  // `cancel` also surfaces via the promise — guard against unhandled
  // rejections without breaking the finish path.
  anim.finished.catch(() => undefined);
}
function triggerSettle(): void {
  const markerNow = marker.value ?? undefined;
  if (markerNow === undefined) {
    return;
  }
  markerNow.classList.remove('scale-marker--settling');
  // Force reflow so the keyframe animation restarts cleanly.

  void markerNow.offsetWidth;
  markerNow.classList.add('scale-marker--settling');
  cancelSettle();
  cancelSettle = flow.after(motionMs(SETTLE_DURATION_MS), 'the scale marker\'s settle pulse ends', () => {
    markerNow.classList.remove('scale-marker--settling');
  });
}
function prefersReducedMotion(): boolean {
  return reducedMotionActive();
}

// THE DIAL WAS REDRAWN (another field's ring): the cursor stands on the same value at its new place. A trip in the air is let
// finish — its landing asks the new anchors itself (`onFinish`).
watch(() => props.digits, (): void => {
  if (activeAnimation === null) {
    reconcile();
  }
});

watch(() => props.value, (newVal: number, oldVal: number): void => {
  if (newVal === oldVal) {
    return;
  }
  /*
   * Keep the cross-remount baseline in sync with the latest value
   * we saw via prop change. Without this, an in-place mutation of
   * playerView.game.* (e.g. the WGT 2-stage transition in
   * WaitingFor.vue that mutates global params, holds, then later
   * triggers playerkey++) would leave the baseline stale at the
   * old value — and the post-remount `onMounted` hook would replay
   * the same animation a second time.
   */
  accentBaseline[props.accent].lastValue = newVal;
  moveTo(newVal);
});

onMounted((): void => {
  /*
   * Pull the previous value from the cross-remount baseline (module
   * state — `animatedScaleMarkerState.ts`). App.vue's `<player-home :key>`
   * forces a fresh component on every poll, so the in-component
   * watch(value) NEVER sees an old → new transition — the only signal
   * for "value just changed" is comparing our mounted prop against the
   * persisted baseline.
   */
  const state = accentBaseline[props.accent];
  const prevValue = state.lastValue;
  state.lastValue = props.value;

  const targetIdx = findAnchorIndex(props.value);
  const prevIdx = prevValue !== undefined ? findAnchorIndex(prevValue) : -1;

  if (targetIdx >= 0) {
    if (prevValue === undefined || prevValue === props.value || prevIdx < 0) {
      // First mount of the session, or no change, or previous value
      // outside our anchor map (e.g. cross-game-session reset). Snap to
      // current value, no animation.
      placeAt(props.value);
    } else {
      // Cross-remount change detected — anchor the marker at the
      // PREVIOUS position so the arc traversal starts where the player
      // last saw it, then animate to the new value on the next tick.
      // Deferring by one tick gives the browser a chance to paint the
      // initial transform before WAAPI takes over, avoiding a flicker.
      placeAt(prevValue);
      nextTick(() => {
        if (anchors.value.length === 0) {
          return;
        }
        animateTo(props.value);
      });
    }
  }
});
onBeforeUnmount((): void => {
  // A cursor that is gone rests nowhere — nobody may wait for its arrival.
  noteScaleMarkerSettled(props.accent, undefined);
  if (activeAnimation !== null) {
    activeAnimation.cancel();
    activeAnimation = null;
  }
});
</script>
