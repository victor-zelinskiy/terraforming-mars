<template>
  <div class="con-handreveal-layer" aria-hidden="true" :style="stageStyle"
       :data-hand-reveal-rev="handRevealState.rev">
    <div v-for="(c, i) in cards" :key="c.name"
         class="con-deal-proxy con-handbody"
         :class="{
           'con-handbody--held': heldSet.has(c.name),
           'con-handbody--deep': deepSet.has(c.name),
           'con-handbody--tucked': (pose === 'compact' || pose === 'away') && modeOf(c.name) === 'docked',
         }"
         :style="{zIndex: 3 + i, width: naturalW + 'px', height: naturalH + 'px'}"
         :data-hand-dock-card="c.name"
         :data-hand-body-mode="modeOf(c.name)"
         :data-reveal-card="flyingSet.has(c.name) ? c.name : undefined"
         :ref="(el) => registerHandBody(c.name, el as HTMLElement | null)">
      <div class="con-deal-proxy__flip">
        <div v-if="faceSet.has(c.name)"
             class="con-deal-proxy__face"
             :class="{
               'con-deal-proxy__face--dim': visualOf(c.name)?.dim === 'soft',
               'con-deal-proxy__face--dim-strong': visualOf(c.name)?.dim === 'strong',
               'con-deal-proxy__face--playable': visualOf(c.name)?.playable === true,
             }">
          <ConsoleCardFaceLite :name="c.name" :card="visualOf(c.name)?.card ?? c" :artTier="handRevealState.artTier" lightweight />
          <span v-if="visualOf(c.name)?.chip !== undefined" class="con-deal-proxy__chip"
                :class="{'con-hand__chip--emblem': visualOf(c.name)?.chipEmblem !== undefined}">
            <template v-if="visualOf(c.name)?.chipEmblem !== undefined">
              <img class="con-hand__chip-emblem" :src="visualOf(c.name)!.chipEmblem!.emblem" alt="" />{{ visualOf(c.name)!.chipEmblem!.text }}
            </template>
            <template v-else>{{ $t(visualOf(c.name)!.chip!) }}</template>
          </span>
        </div>
        <div class="con-deal-proxy__back">
          <div class="con-card-back con-card-back--flyer"></div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * HAND BODIES LAYER — the ONE OWNER of the hand's physical cards (the
 * rework of the dock ⇄ album transition; module: handDock/handBodies.ts).
 *
 * Every card in the hand is ONE persistent element here, alive through the
 * docked pack, the open/close flights, the album shelf and the page
 * packets. The dock renders only chassis; «карта исчезла при свапе» is
 * inexpressible — the same element continues. The historical root class is
 * kept on purpose: its z (11645, under the footer band — bodies nest into
 * the tray behind the plate, exactly the intake physics), the static STAGE
 * WINDOW clip and the art no-refade rule all hang off it, as do the e2e
 * probes' selectors.
 *
 * Attributes are the CONTRACT: `data-hand-dock-card` always (the berth
 * anchor every intake/delivery director and probe targets), plus
 * `data-reveal-card` ONLY while a reveal episode owns the body (the
 * probes' «flight is live» signal). The face mounts lazily (first time a
 * card needs one) and then stays — a mounted face is a warm cache.
 *
 * (This comment opened the template; the template starts with its root now.)
 */

import {computed, nextTick, onBeforeUnmount, onMounted, PropType, ref, watch} from 'vue';
import {gsap} from 'gsap';
import {CardModel} from '@/common/models/CardModel';
import {handRevealState, RevealVisual} from '@/client/console/handDock/handRevealState';
import {
  BodyPose, PackAnchor, PackPose, PoseRide, bodyNaturalH, dockedBodyPose, handBodiesState, handBodyEl, handBodyMode,
  packProfileTuning, poseRideSpec, registerHandBody, rideDurationForRemainder, setHandBodiesOracle, ensureHandBodyFaces,
} from '@/client/console/handDock/handBodies';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {dockFaceRotation, handDockPresentation} from '@/client/console/handDock/handDockPresentation';
import {handDockPlan} from '@/client/console/consoleHandDock';
import {consoleLayoutState} from '@/client/console/consoleLayoutProfile';
import {motionMs} from '@/client/components/motion/motionTokens';
import {CARD_NATURAL_W} from '@/client/console/cardDeal/cardDealModel';
import ConsoleCardFaceLite from '@/client/components/console/cardDeal/ConsoleCardFaceLite.vue';
import {useFlowScope} from '@/client/console/session/useFlowScope';
import {createDockRespread} from '@/client/console/handDock/dockRespread';
import {birthFrame} from '@/client/console/cardFlight/birthFrame';
import {$t} from '@/client/directives/i18n';

/* ── THE SILENT RETURN's motion (resettleBodies) — the tray's own arrival
   vocabulary, never a journey: the rise matches the fresh-body pop above, and
   the stagger is BUDGET-capped so the pack's re-forming reads the same at 6
   cards and at 25. */
const RESETTLE_RISE_REM = 1.15;
const RESETTLE_RISE_MS = 300;
const RESETTLE_SPREAD_MAX_MS = 200;

defineOptions({name: 'ConsoleHandBodies'});
const props = defineProps({
  /** The hand in SERVER order (the dock's old `cards` prop — append-order,
   *  newest right; DOM order is the pack's z-order). */
  cards: {type: Array as PropType<ReadonlyArray<CardModel>>, required: true},
  /** Names withheld while still arriving (the delivery hold — hidden with
   *  layout, released on the intake's touchdown). */
  held: {type: Array as PropType<ReadonlyArray<string>>, default: () => []},
  /** The pack-level pose (rest / compact / raised) — shell-derived from
   *  the same flags that used to drive the dock's CSS pose classes. */
  pose: {type: String as PropType<PackPose>, default: 'rest'},
});

const flow = useFlowScope('hand-bodies');
const layout = consoleLayoutState;
const anchorRetries = ref(0);
const dockPresentation = handDockPresentation;

const heldSet = computed((): Set<string> => {
  return new Set(props.held);
});
const flyingSet = computed((): Set<string> => {
  return new Set(handBodiesState.flying);
});
const faceSet = computed((): Set<string> => {
  return new Set(handBodiesState.faces);
});
const deepSet = computed((): Set<string> => {
  const plan = handDockPlan(props.cards.length);
  const out = new Set<string>();
  plan.slots.forEach((s, i) => {
    if (s.deep && props.cards[i] !== undefined) {
      out.add(props.cards[i].name);
    }
  });
  return out;
});
const naturalW = CARD_NATURAL_W;
/** The body's natural box is the card's own (`bodyNaturalH` — never the dock anchor's aspect). */
const naturalH = bodyNaturalH();
const stageStyle = computed((): Record<string, string> => {
  const c = handRevealState.stageClip;
  if (c === undefined) {
    return {};
  }
  const l = Math.max(0, c.left);
  const r = Math.max(0, window.innerWidth - c.right);
  return {clipPath: `inset(0px ${r.toFixed(1)}px 0px ${l.toFixed(1)}px)`};
});
/** One string that changes whenever the docked COMPOSITION must re-seat
 *  (cards joined/left/reordered, the profile or scale flipped). The PACK
 *  POSE is deliberately NOT part of it — a pose change is a different
 *  event with its own choreography (see the `pose` watcher). */
const compositionEpoch = computed((): string => {
  return `${props.cards.map((c) => c.name).join('|')}::${layout.profile}::${layout.uiScale}`;
});

function visualOf(name: string): RevealVisual | undefined {
  return handRevealState.flightVisuals[name];
}
/** The body's mode as a DOM fact (probes and e2e read it — the module
 *  state is not reachable from a page context). Always present. */
function modeOf(name: string): string {
  return handBodiesState.modes[name] ?? 'docked';
}
function onResize(): void {
  applyDockedPoses(false); // instant — resize snaps, like every fit engine
}
/** The pack's bottom-centre anchor, measured off the dock chassis. The
 *  anchor box is DELIBERATELY zero-width («cards centre themselves
 *  around this axis» — console.less), so the judge of measurability is
 *  its HEIGHT, and the axis is its left edge. */
function anchor(): PackAnchor | undefined {
  const box = document.querySelector<HTMLElement>('.con-handdock__pack');
  if (box === null) {
    return undefined;
  }
  const r = box.getBoundingClientRect();
  if (r.height < 2) {
    return undefined;
  }
  const remPx = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 20;
  const tune = packProfileTuning(layout.profile);
  return {ax: r.left + r.width / 2, ay: r.bottom, remPx, ...tune};
}
/*
 * MEMBERSHIP BEFORE MEASUREMENT (both oracle reads below). `anchor()` is a
 * `getBoundingClientRect` — a FORCED LAYOUT of the whole console whenever
 * the DOM is dirty, and during a flight it always is (the lift tween and
 * the response's patch write every frame). The intake director polls
 * `poseForCopy` every tick while its card waits for the server's answer,
 * i.e. while the card is NOT in the hand yet: measuring first paid a full
 * layout per tick for an answer that was always «undefined» — measured
 * ~170 ms of a 300 ms main-thread window under a 4× CPU throttle, which is
 * exactly where the taken card visibly hung in the air.
 */
function dockedPoseOf(name: string): {x: number, y: number, scale: number, rotation: number} | undefined {
  const i = props.cards.findIndex((c) => c.name === name);
  if (i === -1) {
    return undefined;
  }
  const a = anchor();
  return a === undefined ? undefined : dockedBodyPose(i, props.cards.length, props.pose as PackPose, a);
}
/** One COPY of `name`, claimed from the hand's end (0 = newest) — the
 *  intake director's landing target for duplicate-safe aiming. */
function dockedPoseOfCopy(name: string, seqFromEnd: number): {x: number, y: number, scale: number, rotation: number} | undefined {
  const indexes: Array<number> = [];
  props.cards.forEach((c, i) => {
    if (c.name === name) {
      indexes.push(i);
    }
  });
  const idx = indexes[indexes.length - 1 - seqFromEnd];
  if (idx === undefined) {
    return undefined;
  }
  const a = anchor();
  return a === undefined ? undefined : dockedBodyPose(idx, props.cards.length, props.pose as PackPose, a);
}
/**
 * Where the `rank`-th of `incoming` cards NOT YET in the hand will lie once
 * the server has put them there — appended at the hand's end, the order
 * the server keeps (`cards` is the hand in append order). A PREDICTION,
 * never a landing: the intake director aims its arc at it so the flight
 * need not hover over the source while the answer is on the wire, and
 * lands on the confirmed `dockedPoseOfCopy` all the same. Undefined when
 * the dock cannot be measured.
 */
function dockedPoseOfIncoming(rank: number, incoming: number): {x: number, y: number, scale: number, rotation: number} | undefined {
  if (!(incoming > 0) || rank < 0 || rank >= incoming) {
    return undefined;
  }
  const a = anchor();
  const n = props.cards.length + incoming;
  return a === undefined ? undefined : dockedBodyPose(props.cards.length + rank, n, props.pose as PackPose, a);
}
/**
 * Seat every DOCKED body on its analytic pose.
 *
 * Two animated languages, chosen by the CAUSE:
 *  - `ride` set (a pure pose flip — rest↔compact↔raised): the pair's own
 *    choreography from poseRideSpec. One duration + one ease for the
 *    whole pack (one object changing posture); the only per-card
 *    differentiation is the CENTRE-OUT stagger delay of the raised
 *    open. The duration is scaled to the travel actually REMAINING
 *    (rideDurationForRemainder), so a reversal caught mid-way continues
 *    from the current visual position at a natural speed — never a
 *    snap, never a full-budget crawl over 2px.
 *    ASKED here and BUILT on its birth frame, like the re-spread below
 *    (`handDock/dockRespread`): the flip to compact comes in the very
 *    task that MOUNTS the surface the pack steps back for, and a ride
 *    built there had spent that mount by its first painted frame — 76 %
 *    of «→ compact» at once when the wheel opened the Parliament (the
 *    probe on the Steam Machine, 2026-12-05: a 173 ms task, then the
 *    whole sink in one step). The «lowest-attention move of the console»
 *    was a lurch of the dock at every surface that opened.
 *  - no `ride` (composition re-spread / episode-end reconcile): the
 *    legacy 340ms power2.out response — a reaction to an event (a card
 *    landed, a flight let go), not a posture change. It is ASKED here and
 *    BUILT on its birth frame (`handDock/dockRespread`): the ask usually
 *    comes from the task that tears an album down, and a tween created
 *    there had spent that whole task by its first painted frame — the
 *    pack hopped to its new spread and crawled the last two pixels.
 *
 * A fresh body (no transform yet) always SEATS instantly and pops in
 * from the tray — never slides in from (0,0). Reduced motion: the poses
 * still apply (they carry meaning), only their travel stops.
 */
/** The re-spread's response time (a reaction to an event — a card landed, a flight let go). */
const RESPREAD_MS = 340;
/** One standing body's move to its seat: where, how long, on which curve, after which delay (a ride's stagger). */
type RespreadTarget = {el: HTMLElement, flip: HTMLElement | null, pose: BodyPose, durS: number, ease: string, delayS: number};
/**
 * THE ONE DOOR a standing body's move is built through — a re-spread AND a pose ride: asked in the task of what
 * caused it, built on its birth frame, one pending word at a time.
 */
const respread = createDockRespread<RespreadTarget>({
  // (The wait is the LAYER's own: it ends with the layer, in the scope every other wait of this component stands in.)
  born: (what) => birthFrame(what, flow),
  docked: (name) => handBodyMode(name) === 'docked',
  tween: ({target}) => {
    gsap.killTweensOf(target.el);
    gsap.to(target.el, {...target.pose, autoAlpha: 1, duration: target.durS, ease: target.ease, delay: target.delayS, overwrite: 'auto'});
    if (target.flip !== null) {
      gsap.to(target.flip, {rotationY: dockFaceRotation(), duration: target.durS, ease: 'power2.inOut', delay: target.delayS, overwrite: 'auto'});
    }
  },
});
function applyDockedPoses(animate: boolean, ride?: {spec: PoseRide, from: PackPose}): void {
  const a = anchor();
  if (a === undefined) {
    // The dock chassis may mount a beat after this layer — retry on a
    // bounded TIMER ladder (never rAF: a fully idle headless compositor
    // withholds frames exactly at load, and an unseated pack must not
    // depend on one arriving).
    if (anchorRetries.value < 60) {
      anchorRetries.value++;
      flow.after(60, 'the dock chassis becomes measurable (the pack is seated)', () => applyDockedPoses(animate, ride));
    }
    return;
  }
  anchorRetries.value = 0;
  // THE PACK IS POSED BY ITS LAST WORD: whatever this call writes, a re-spread still waiting for its birth frame no
  // longer applies.
  respread.supersede();
  const n = props.cards.length;
  const reduced = consoleReducedMotionActive();
  const mid = (n - 1) / 2;
  type Seat = {el: HTMLElement, flip: HTMLElement | null, pose: BodyPose, fresh: boolean, norm: number, name: string};
  const seats: Array<Seat> = [];
  let maxRemaining = 0;
  let maxCanonical = 0;
  props.cards.forEach((c, i) => {
    if (handBodyMode(c.name) !== 'docked') {
      return;
    }
    const el = handBodyEl(c.name);
    if (el === undefined) {
      return;
    }
    const pose = dockedBodyPose(i, n, props.pose as PackPose, a);
    const fresh = el.style.transform === '';
    if (!fresh && ride !== undefined) {
      // Current travel left: transform cache reads, no layout flush.
      const cx = Number(gsap.getProperty(el, 'x'));
      const cy = Number(gsap.getProperty(el, 'y'));
      maxRemaining = Math.max(maxRemaining, Math.hypot(pose.x - cx, pose.y - cy));
      const fromPose = dockedBodyPose(i, n, ride.from, a);
      maxCanonical = Math.max(maxCanonical, Math.hypot(pose.x - fromPose.x, pose.y - fromPose.y));
    }
    seats.push({
      el, pose, fresh,
      flip: el.querySelector<HTMLElement>('.con-deal-proxy__flip'),
      norm: mid === 0 ? 0 : Math.abs(i - mid) / mid,
      name: c.name,
    });
  });
  const baseMs = ride === undefined ? RESPREAD_MS :
    rideDurationForRemainder(ride.spec.durationMs, maxRemaining, maxCanonical);
  const durS = motionMs(baseMs) / 1000;
  const ease = ride === undefined ? 'power2.out' : ride.spec.ease;
  // EVERY ANIMATED MOVE of a body that already stands — a re-spread and a pose ride alike — is asked now and built on
  // its birth frame: the body keeps whatever it was doing until then (a ride caught mid-way goes on for that frame,
  // and the new one starts from where it is).
  const later = seats.filter((seat) => animate && !reduced && !seat.fresh);
  if (later.length > 0) {
    respread.ask(later.map((seat) => ({
      name: seat.name,
      target: {
        el: seat.el, flip: seat.flip, pose: seat.pose, durS, ease,
        delayS: ride === undefined ? 0 : motionMs(ride.spec.delayMs + seat.norm * ride.spec.staggerMaxMs) / 1000,
      },
    })));
  }
  seats.forEach(({el, flip, pose, fresh, name}) => {
    if (later.some((seat) => seat.el === el)) {
      return;
    }
    gsap.killTweensOf(el);
    // A DOCKED card rests in the chosen presentation («Рубашкой» /
    // «Лицом») — fresh seats state it, and re-poses self-heal any
    // residue an interrupted episode left (the close already turns
    // every card on approach, so this is normally a no-op).
    // (What is left here is SEATED, never moved: a fresh body, an instant seat, reduced motion.)
    gsap.set(el, {...pose, autoAlpha: 1});
    if (flip !== null) {
      gsap.set(flip, {rotationY: dockFaceRotation()});
    }
    if (fresh && animate && !reduced && !heldSet.value.has(name)) {
      // The arrival pop: rise out of the tray (the old con-hd-enter).
      // NOT for a card an intake flight is delivering (`heldSet`): its
      // reveal belongs to that flight's own touchdown, and this pop's
      // inline y-offset + autoAlpha ran RACING the release — the body
      // could be uncovered mid-pop, low and translucent under a proxy
      // standing exactly on the pose.
      gsap.from(el, {y: `+=${1.15 * a.remPx}`, autoAlpha: 0, duration: motionMs(300) / 1000, ease: 'power2.out'});
    }
  });
}
/**
 * THE SILENT RETURN (handRevealDirector.settleHandHome). These bodies come
 * home from a place the player could NOT see — the album parked behind the
 * play stage — so there is nothing to fly FROM: each is SEATED on its dock
 * pose in one write (zero travel, faces already turned to the dock's
 * presentation) and the pack rises out of the tray, the same 300 ms pop a
 * card joining the hand has always had. Right→left, the close episode's
 * own LIFO order, so the fan re-forms along one growing edge instead of
 * inflating as a blob; the whole stagger is budget-capped, so a 25-card
 * hand takes no longer than a 6-card one.
 */
function resettleBodies(names: ReadonlyArray<string>): void {
  if (names.length === 0) {
    return;
  }
  const a = anchor();
  if (a === undefined) {
    // The dock chassis may not be measurable yet — the same bounded TIMER
    // ladder `applyDockedPoses` uses (never rAF: an idle headless
    // compositor withholds frames exactly at load).
    if (anchorRetries.value < 60) {
      anchorRetries.value++;
      flow.after(60, 'the dock chassis becomes measurable (the pack re-settles)', () => resettleBodies(names));
    }
    return;
  }
  anchorRetries.value = 0;
  const want = new Set(names);
  const n = props.cards.length;
  const seats: Array<{el: HTMLElement, pose: BodyPose}> = [];
  props.cards.forEach((c, i) => {
    const el = handBodyEl(c.name);
    if (el === undefined || !want.has(c.name) || handBodyMode(c.name) !== 'docked') {
      return;
    }
    seats.push({el, pose: dockedBodyPose(i, n, props.pose as PackPose, a)});
  });
  if (seats.length === 0) {
    return;
  }
  seats.sort((l, r) => r.pose.x - l.pose.x);
  const reduced = consoleReducedMotionActive();
  const spread = motionMs(Math.min(RESETTLE_SPREAD_MAX_MS, seats.length * 16)) / 1000;
  const step = seats.length <= 1 ? 0 : spread / (seats.length - 1);
  seats.forEach(({el, pose}, k) => {
    gsap.killTweensOf(el);
    gsap.set(el, {...pose, autoAlpha: 1});
    const flip = el.querySelector<HTMLElement>('.con-deal-proxy__flip');
    if (flip !== null) {
      gsap.set(flip, {rotationY: dockFaceRotation()});
    }
    if (reduced) {
      return;
    }
    // `from` renders its START values immediately (immediateRender), so the
    // seat above is never painted before the rise begins — no flash.
    gsap.from(el, {
      y: `+=${RESETTLE_RISE_REM * a.remPx}`, autoAlpha: 0,
      duration: motionMs(RESETTLE_RISE_MS) / 1000, ease: 'power2.out', delay: k * step,
    });
  });
}

watch(() => compositionEpoch.value, () => {
  // Face-up presentation: every card in the pack shows its face, so a
  // newly arrived card needs one mounted (cheap, render-once, cached).
  if (dockPresentation.faceUp) {
    ensureHandBodyFaces(props.cards.map((c) => c.name));
  }
  // The re-seat exists for the STANDING pack only. During an episode
  // the director owns every body: the flight departs from the live
  // painted pose and the finalize reconciles — while a ride tween
  // lives on the GLOBAL gsap ticker, which the album's mount
  // storm starves; its catch-up then lands the whole raised→rest delta
  // in ONE frame (the handheld probe's 15px dockjump at the open).
  if (handRevealState.phase !== 'docked') {
    return;
  }
  // The patch (new bodies mount / order changes) lands first.
  void nextTick().then(() => applyDockedPoses(true));
});
/**
 * The pack POSE changed (rest ↔ compact ↔ raised) — ride the pair's own
 * choreography (poseRideSpec: «→ compact» is a long quiet settle, «→
 * raised» a soft delayed rise behind the wheel's pop, returns are calm).
 * ASKED in the reaction, BUILT on its birth frame (see applyDockedPoses):
 * a flip to compact arrives WITH the mount of the surface the pack steps
 * back for, and «the exact frame the player acted» is a frame nobody saw.
 * An interrupted ride restarts from the current visual position with a
 * distance-scaled duration (no snap, no syrup).
 */
watch(() => props.pose, (now: PackPose, was: PackPose) => {
  if (handRevealState.phase !== 'docked') {
    return;
  }
  applyDockedPoses(true, {spec: poseRideSpec(was, now), from: was});
});
// The dock-presentation toggle («Рубашкой» ↔ «Лицом»): the standing fan
// turns over in place — one 3D flip of every docked card. Faces mount
// first (a face-less flip turning to 0 shows a transparent card).
watch(() => handDockPresentation.faceUp, () => {
  ensureHandBodyFaces(props.cards.map((c) => c.name));
  void nextTick().then(() => {
    const target = dockFaceRotation();
    props.cards.forEach((c) => {
      if (handBodyMode(c.name) !== 'docked') {
        return;
      }
      const flip = handBodyEl(c.name)?.querySelector<HTMLElement>('.con-deal-proxy__flip');
      if (flip !== null && flip !== undefined) {
        gsap.to(flip, {rotationY: target, duration: motionMs(420) / 1000, ease: 'power2.inOut', overwrite: 'auto'});
      }
    });
  });
});

onMounted(() => {
  window.addEventListener('resize', onResize);
  setHandBodiesOracle({
    poseFor: (name) => dockedPoseOf(name),
    poseForCopy: (name, seqFromEnd) => dockedPoseOfCopy(name, seqFromEnd),
    poseForIncoming: (rank, incoming) => dockedPoseOfIncoming(rank, incoming),
    reconcile: () => applyDockedPoses(true),
    seatNew: () => applyDockedPoses(false),
    resettle: (names) => resettleBodies(names),
    names: () => props.cards.map((c) => c.name as string),
  });
  if (dockPresentation.faceUp) {
    ensureHandBodyFaces(props.cards.map((c) => c.name));
  }
  void nextTick().then(() => applyDockedPoses(false));
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize);
  setHandBodiesOracle(undefined);
  respread.supersede();
});
</script>
