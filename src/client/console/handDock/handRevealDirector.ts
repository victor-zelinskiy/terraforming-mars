/*
 * HAND REVEAL DIRECTOR v2 — the dock ⇄ album transition over the SINGLE
 * OWNER of the hand's cards (handBodies.ts + ConsoleHandRevealLayer, the
 * bodies layer).
 *
 * THE REWORK'S CONTRACT. Every hand card is ONE persistent element on the
 * bodies layer for its whole life: the docked pack, the flights, the album
 * shelf and the page packets are STATES of the same element, never
 * different elements swapped under each other. An episode therefore never
 * spawns, hides, samples or materializes anything — it SEIZES the live
 * bodies wherever they stand (raised, hover, mid-ride — the exact pixels on
 * screen), flies them, and releases them into their next state. «Карта
 * исчезла/появилась при свапе» is inexpressible by construction.
 *
 * WHAT EACH DIRECTION DOES.
 *  OPEN  — seize all bodies IN PLACE (their current poses ARE frame one),
 *          lift, then a contiguous left→right PEEL: the page's own cards fly
 *          to their slot rects (back→face 3D turn through the flight's
 *          heart), the rest slide out through the STAGE WINDOW to their
 *          page-packet anchors. At the end the interactive slots take over
 *          under the page bodies (the one pixel-true no-dip handoff) and
 *          the packet bodies stay PARKED beyond the window.
 *  CLOSE — the mirror, LIFO: page bodies un-hide at their slot rects (the
 *          reverse handoff, same flush the slots hold), packets re-enter
 *          through the window, and everything flies onto its ANALYTIC dock
 *          pose (handBodies.dockedBodyPose — a pure function, no DOM reads,
 *          no measure races, no magnets). Arrival just flips the mode back
 *          to `docked`; the layer's reconcile heals any pose drift.
 *
 * …AND WHEN THERE IS NOTHING TO FLY FROM. A gather is a flight from where the
 * player LAST SAW the cards, so it is only ever the honest answer while the
 * album is on screen. Once the workspace descends into a stage (a card being
 * played) the browse layer is PARKED, and past the commit it never comes back:
 * `settleHandHome()` then returns the pack with no flight at all — one seat
 * onto the analytic dock poses plus the tray's own arrival rise — and
 * `holdHandBodiesForAlbum()` is its mirror for the rollback. See the shell's
 * `handCardsBelongToDock`, which owns WHEN each of the two applies.
 *
 * THE CLOCK (kept from the continuity rework): the timeline never rides
 * GSAP's ticker — it stays paused and the episode's own driver steps it,
 * PAINT-LOCKED (one bounded ≤28 ms step per painted frame; a slow machine
 * gets a slower, continuous flight), with a dead-compositor watchdog and a
 * progress-aware safety. The ignition gate lets the album's mount storm
 * paint before the clock starts. `[hand-reveal]` warns mark every degrade;
 * the dev-only VERBOSE arm log (`armLog`) names the core revision
 * (`handRevealState.rev`).
 */

import {nextTick, shallowRef} from 'vue';
import {gsap} from 'gsap';
import {whenPainted} from '@/client/console/session/sessionWaits';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {CardName} from '@/common/cards/CardName';
import {motionMs} from '@/client/components/motion/motionTokens';
import {conUiScale} from '@/client/console/consoleLayoutProfile';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {beginDockIntakeAccent} from '@/client/console/handDock/consoleDockAccent';
import {handCursor, handRevealState, RevealVisual} from '@/client/console/handDock/handRevealState';
import {arriveCursor, holdCursor, releaseCursor} from '@/client/console/cursorArrival';
import {probeTick} from '@/client/console/probeTick';
import {reactivePredicate} from '@/client/components/presentation/reactivityWitness';
import {
  handBodiesOracle, handBodiesState, handBodyEl, handBodyMode, setHandBodiesFlying, ensureHandBodyFaces,
  setHandBodyMode, resetHandBodies,
} from '@/client/console/handDock/handBodies';
import {dockFaceRotation} from '@/client/console/handDock/handDockPresentation';
import {pageNow} from '@/client/console/kernel/flowClock';

const DEV = typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production';

/**
 * The per-episode ARM journal — a dev-only VERBOSE line, never `console.info`.
 *
 * It exists for degrade hunts (which direction armed, over how many bodies, at
 * which core revision), and the hand opens and closes constantly: at the
 * default log level it drowned every real message — including the leak
 * detector's own strand warning — in `[hand-reveal] arm …`. `console.debug` is
 * DevTools' Verbose tier, so the journal stays one filter click away instead of
 * being deleted. Same policy (and same shape) as `tradeLog`.
 */
function armLog(message: string): void {
  if (DEV) {
    console.debug(`[hand-reveal] ${message}`);
  }
}

export type RevealRect = {left: number, top: number, width: number, height: number};

/** Kept for the section's `transitionTargets` shape (the stage window does
 *  the erasing now — per-pair clips are informational only). */
export type RevealClip = {top: number, bottom: number, left?: number, right?: number};

/** One hand card's album destination (open) / origin (close). */
export type RevealPair = {
  name: CardName,
  /** Legacy dock rect — unused by v2 (the bodies stand where they stand;
   *  the close lands on the analytic pose). Kept optional for callers. */
  source?: RevealRect,
  /** The album home: the page slot rect, or the page-packet anchor. */
  target: RevealRect,
  /** The target is a visible page slot (face card) vs a packet anchor. */
  visible: boolean,
  clip?: RevealClip,
  /** The landed presentation the flying face carries. */
  visual?: RevealVisual,
};

/**
 * WHAT THE FLIGHT ASKS OF THE SHELL. A FLIGHT BELONGS TO ONE STAND OF THE HAND (issue #252): it may open only a hand
 * that stands, and it may take away only the hand it flew for. A flight home lasts half a second, and in it the player
 * can put the hand away and bring it back: its end took down the hand that had just come back, with its question
 * unanswered; and one turned back out opened the album of a hand nobody had stood up.
 */
export type RevealHooks = {
  /** Stand the hand up: its park restored, or a new stand. A no-op while it stands. */
  standUp: () => void,
  /** The hand's stand of this moment (`workspaceFrameStand`); 0 while none stands. */
  stand: () => number,
  /** Take the hand away — that stand of it and no other: void once it is over, whoever ended it. */
  leave: (stand: number) => void,
  restoreScroll: (px: number) => void,
};

export type HandFlightHeading = 'out' | 'home';

export type StageBounds = {left: number, right: number};

type Episode = {
  kind: 'open' | 'close' | 'filter',
  tl: gsap.core.Timeline,
  els: Array<HTMLElement>,
  pairs: ReadonlyArray<RevealPair>,
  /** Takes the progress safety's standing check back (it re-arms itself — always the LATEST one). */
  cancelSafety: () => void,
  onResize: () => void,
  scrollTop: number,
  finished: boolean,
  stopDriver?: () => void,
  accentRelease?: () => void,
  /** Forgets the session-end release of this episode (`installEpisode`) — called by `teardown`. */
  forgetOrphan?: () => void,
};

let episode: Episode | undefined;
let hooks: RevealHooks | undefined;
let buildingKind: Episode['kind'] | undefined;
let building = false;
/** A flight being built goes the other way than its kind (it turns as it is installed). */
let pendingReverse = false;
/** The stand of the hand the standing flight is for (0 — none): what its end takes away, and what it stays with. */
let flightStand = 0;
/** Build epoch — a reset mid-build must not install a dead episode. */
let buildSeq = 0;

export function setHandRevealHooks(h: RevealHooks): void {
  hooks = h;
}

/**
 * THE EPISODE'S REACTIVE EDGE (P55 · FO, invariant 17). `building`, `episode` and `episode.finished` are plain module
 * state (a GSAP timeline must never be made reactive), so every write to them bumps this epoch — the shell's computed
 * `handScrollActive` reads the predicate, and a plain read LATCHED it: a computed that saw «running» during the album's
 * open kept that answer until an unrelated edge, and the right stick was dead in the album (the start's discard step).
 */
const episodeEdge = shallowRef(0);
/** Since when an episode has been running without a break (`undefined` — none runs): the evidence of one that never ends. */
let runningSince: number | undefined;
function markEpisodeEdge(): void {
  episodeEdge.value++;
  const running = building || (episode !== undefined && !episode.finished);
  runningSince = running ? (runningSince ?? pageNow()) : undefined;
}

/** Since when the hand's episode has been running (`__conReady().handReveal`). */
export function handRevealRunningSince(): number | undefined {
  return runningSince;
}

/** Declared to the reactivity witness: a write site that forgets its edge is NAMED (red in every unit / e2e run). */
export const isHandRevealEpisodeRunning = reactivePredicate('hand-reveal-episode', (): boolean => {
  void episodeEdge.value;
  return building || (episode !== undefined && !episode.finished);
});

export function runningHandRevealKind(): Episode['kind'] | undefined {
  if (building) {
    return buildingKind;
  }
  return episode !== undefined && !episode.finished ? episode.kind : undefined;
}

/* ── choreography constants (base ms — motionMs scales them) ────────── */
const LIFT_MS = 120;
const OPEN_FLIGHT_MS = 560;
const CLOSE_FLIGHT_MS = 480;
const LIFT_PX = 18;
const FILTER_MOVE_MS = 340;
const FILTER_LEAVE_MS = 420;
const FILTER_ENTER_MS = 480;

/** The peel window: bounded regardless of hand size — brisk, readable. */
function spreadMs(count: number): number {
  return count <= 4 ? 130 : count <= 8 ? 180 : 230;
}

function spawnBudget(count: number, flightMs: number): number {
  return motionMs(LIFT_MS + flightMs + spreadMs(count)) + 1500;
}

/** 0..1 left-to-right sequence by CURRENT x — the pack peels contiguously
 *  from one edge and rebuilds LIFO from the other, so the visible backs are
 *  always one solid run (never a fan with holes in its middle). */
function peelByX(els: ReadonlyArray<HTMLElement | undefined>): Array<number> {
  const xs = els.map((el) => el === undefined ? 0 : Number(gsap.getProperty(el, 'x')));
  const order = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
  const seq = new Array<number>(els.length).fill(0);
  const n = Math.max(1, els.length - 1);
  order.forEach((idx, k) => {
    seq[idx] = k / n;
  });
  return seq;
}

/* ── ignition gate + the paint-locked episode clock ─────────────────── */

const IGNITION_MAX_WAIT_MS = 240;

/** Two painted frames OR the wall backstop, whichever first. Every measure
 *  wait on the hand's open/close paths must ride this (never a bare double
 *  rAF): a fully idle headless/background compositor withholds frames, and
 *  a hung measure leaves `phase: 'opening'` + holdSlots latched forever. */
export function settledPaint(): Promise<void> {
  // The kernel's bounded paint (`session/sessionWaits.ts`): the same two frames, the same wall backstop — one row of
  // the wait table, over at once when the game screen leaves.
  return whenPainted(2, IGNITION_MAX_WAIT_MS);
}

const DRIVER_INTERVAL_MS = 40;
/** One bounded clock step per painted frame (~120 px at the fastest leg) —
 *  a stall or a slow machine slides the flight later in time, never through
 *  space. */
const MAX_STEP_MS = 28;
/** The compositor counts as DEAD only after this long without a rAF tick —
 *  below it the watchdog must NOT advance the clock (ticks between paints
 *  are exactly the reported «веер прореживается за один кадр»). */
const RAF_DEAD_MS = 260;

/*
 * ON THE FLOW KERNEL (architecture v2 — PLAN §10 · C1): the paint-locked loop is ONE owned frame loop of the session
 * (`everyFrame` — re-armed after each step, exactly as the hand-written chain was) and the dead-compositor watchdog a
 * self-re-arming owned timer beside it. Both are PACING: `stop` takes them back, and so does the game screen leaving
 * (the episode itself is let go there by `installEpisode`'s cleanup — never by a step of a dead driver).
 */
function startEpisodeDriver(ep: Episode): void {
  const tl = ep.tl;
  const owner = consoleSessionScope();
  let last = performance.now();
  let stopFrames: () => void = () => {};
  let cancelWatchdog: () => void = () => {};
  let running = true;
  let expectedTime = tl.time();
  const stop = () => {
    if (running) {
      running = false;
      cancelWatchdog();
      stopFrames();
    }
  };
  ep.stopDriver = stop;
  const step = () => {
    if (!running) {
      return;
    }
    if (episode !== ep || ep.finished) {
      stop();
      return;
    }
    const now = performance.now();
    const rawDt = now - last;
    if (rawDt < 12) {
      return; // coalesce back-to-back interval+rAF ticks
    }
    const dt = Math.min(rawDt, MAX_STEP_MS) / 1000;
    last = now;
    const dur = Math.max(0.001, tl.duration());
    const rev = tl.reversed();
    const cur = tl.time();
    if (Math.abs(cur - expectedTime) > 0.012) {
      console.warn(`[hand-reveal] foreign clock moved tl by ${Math.round((cur - expectedTime) * 1000)}ms (paused=${String(tl.paused())})`);
    }
    const next = rev ? cur - dt : cur + dt;
    if (rev ? next <= 0 : next >= dur) {
      stop();
      if (Math.abs((rev ? 0 : dur) - cur) > (MAX_STEP_MS + 2) / 1000) {
        console.warn(`[hand-reveal] driver boundary jump ${Math.round(Math.abs((rev ? 0 : dur) - cur) * 1000)}ms`);
      }
      expectedTime = rev ? 0 : dur;
      tl.time(rev ? 0 : dur, false);
      const cb = tl.eventCallback(rev ? 'onReverseComplete' : 'onComplete') as (() => void) | null;
      cb?.();
      return;
    }
    expectedTime = next;
    tl.time(next, false);
  };
  let lastRafAt = performance.now();
  const loop = (): boolean => {
    if (!running) {
      return false;
    }
    lastRafAt = performance.now();
    step();
    return running;
  };
  const watchdog = () => {
    // The next look is armed BEFORE this one runs: a step that ends the episode (`stop`) takes it back with it.
    cancelWatchdog = owner.after(DRIVER_INTERVAL_MS, 'the hand reveal\'s dead-compositor watchdog', watchdog);
    if (running && performance.now() - lastRafAt > RAF_DEAD_MS) {
      step();
    }
  };
  cancelWatchdog = owner.after(DRIVER_INTERVAL_MS, 'the hand reveal\'s dead-compositor watchdog', watchdog);
  stopFrames = owner.everyFrame('the hand reveal\'s paint-locked clock', loop);
}

/* ── seize / release ────────────────────────────────────────────────── */

/**
 * THE CHIP'S CARD-SPACE ZOOM CONTEXT. The blocker chip on a flying body is
 * the same object as the album slot's `.con-hand__chip`, and both obey ONE
 * law: `zoom: <emphasis> / var(--con-hand-zoom)` (0.99 base / 1.2 TV), which
 * pins the chip's SCREEN size at the resting slot while letting it ride the
 * card's own transform as one composition mid-flight. The slot gets
 * `--con-hand-zoom` from the album page; a body lives outside that context,
 * so the director stamps the equivalent value — the ALBUM-side rect's
 * implied card zoom (`target.width / naturalW`; in every episode `target`
 * is the card's album home: the page slot or the packet anchor). Unset, the
 * chip fell back to the 0.66 default and rendered up to ~3× too big for the
 * whole animation on a TV showcase page — the oversized-plate bug.
 *
 * `undefined` = the rect is a degenerate placeholder (the filter episode's
 * `{width: 1}` fallbacks) — leave no stamp, the CSS default applies.
 */
export function revealChipHandZoom(targetWidth: number, naturalW: number): number | undefined {
  if (!(naturalW > 0)) {
    return undefined;
  }
  const zoom = targetWidth / naturalW;
  return zoom > 0.05 ? zoom : undefined;
}

/**
 * SEIZE the bodies for an episode: mark them flying (adds the probes'
 * `data-reveal-card`), mount faces for the page cards, stamp the flight
 * visuals, and stop any layer pose tween so the timeline owns the element
 * from its CURRENT pixels. Returns els in pair order.
 */
function seizeBodies(pairs: ReadonlyArray<RevealPair>): Array<HTMLElement | undefined> {
  setHandBodiesFlying(pairs.map((p) => p.name as string));
  // EVERY seized body needs its face: the album's physical model lays the
  // whole hand out FACE-UP (packet spreads included — a face-less flip
  // turning to 0 shows a transparent card), and the close's approach turn
  // starts from a face too. A mounted face is a warm cache, never churn.
  ensureHandBodyFaces(pairs.map((p) => p.name as string));
  const visuals: Record<string, RevealVisual> = {};
  for (const p of pairs) {
    if (p.visual !== undefined) {
      visuals[p.name as string] = p.visual;
    }
  }
  handRevealState.flightVisuals = visuals;
  return pairs.map((p) => {
    const el = handBodyEl(p.name as string);
    if (el !== undefined) {
      gsap.killTweensOf(el);
      setHandBodyMode(p.name as string, 'flying');
      // The chip's zoom context (see revealChipHandZoom): the album-side
      // card zoom this pair's target implies, so the blocker chip rides the
      // card at the resting slot's exact relative size — never the 0.66
      // fallback that inflated it for the length of the animation.
      const chipZoom = revealChipHandZoom(p.target.width, naturalWOf(el));
      if (chipZoom === undefined) {
        el.style.removeProperty('--con-hand-zoom');
      } else {
        el.style.setProperty('--con-hand-zoom', String(chipZoom));
      }
    }
    return el;
  });
}

/**
 * Release every seized body into its post-episode mode.
 *
 * THE HANDOFF IS «SHOW THE DESTINATION, THEN REMOVE THE COPY ON THE NEXT FRAME» (TR58; `animations.md` § A FLYING
 * CARD). A `shelf` body stands over its slot, which the caller released in this very flush; the two are the SAME
 * picture — the slot at REST (the cursor's pose is gated by `handCursor` until the handoff is over), the copy carrying
 * the slot's state (its blocker chip, its playable thread) — so the body simply leaves on the next painted frame. The
 * old 180 ms fade over the slot was a cross-fade of two DIFFERENT pictures: the slot already wore the focus ring the
 * copy never had, and the ring bloomed out from under a fading card. `flightVisuals` (the chips on the copies) live
 * until the copies are gone — cleared in the same flush, a chip still on screen blinked. `onHandedOver` runs once the
 * copies have left (the cursor's arrival follows it).
 */
function releaseBodies(ep: Episode, mode: (p: RevealPair) => 'docked' | 'shelf' | 'packet', onHandedOver?: () => void): void {
  const shelved: Array<{name: string, el: HTMLElement}> = [];
  ep.pairs.forEach((p, i) => {
    const el = ep.els[i];
    if (el === undefined) {
      return;
    }
    const m = mode(p);
    setHandBodyMode(p.name as string, m);
    if (m === 'shelf') {
      shelved.push({name: p.name as string, el});
    } else {
      gsap.set(el, {autoAlpha: 1});
    }
  });
  setHandBodiesFlying([]);
  if (shelved.length === 0) {
    handRevealState.flightVisuals = {};
    onHandedOver?.();
    return;
  }
  probeTick(() => {
    for (const {name, el} of shelved) {
      // A body re-seized in between (a reverse, a close) belongs to the new episode now.
      if (handBodyMode(name) === 'shelf') {
        gsap.killTweensOf(el, 'opacity,visibility');
        gsap.set(el, {autoAlpha: 0});
      }
    }
    if (!isHandRevealEpisodeRunning()) {
      handRevealState.flightVisuals = {};
    }
    onHandedOver?.();
  });
}

function teardown(): void {
  const ep = episode;
  if (ep === undefined) {
    return;
  }
  ep.cancelSafety();
  ep.forgetOrphan?.();
  ep.forgetOrphan = undefined;
  ep.stopDriver?.();
  window.removeEventListener('resize', ep.onResize);
  ep.accentRelease?.();
  ep.accentRelease = undefined;
  ep.tl.kill();
  episode = undefined;
  markEpisodeEdge();
}

/* ── OPEN: pack → album ─────────────────────────────────────────────── */

export async function runHandOpenEpisode(allPairs: ReadonlyArray<RevealPair>, stage?: StageBounds): Promise<void> {
  if (allPairs.length === 0 || consoleReducedMotionActive()) {
    handRevealState.stageClip = stage;
    for (const p of allPairs) {
      const el = handBodyEl(p.name as string);
      if (el !== undefined) {
        const flip = el.querySelector<HTMLElement>('.con-deal-proxy__flip');
        if (flip !== null) {
          gsap.set(flip, {rotationY: 0}); // the album lays every card FACE-UP
        }
        if (p.visible) {
          setHandBodyMode(p.name as string, 'shelf');
          gsap.set(el, {autoAlpha: 0});
        } else {
          setHandBodyMode(p.name as string, 'packet');
          gsap.set(el, {x: p.target.left, y: p.target.top, scale: p.target.width / naturalWOf(el), autoAlpha: 1});
        }
      }
    }
    handRevealState.phase = 'open';
    handRevealState.holdSlots = false;
    handRevealState.chrome = 'all';
    return;
  }
  flightStand = hooks?.stand() ?? 0;
  building = true;
  markEpisodeEdge();
  buildingKind = 'open';
  pendingReverse = false;
  const seq = ++buildSeq;
  handRevealState.phase = 'opening';
  handRevealState.holdSlots = true;
  handRevealState.chrome = 'held';
  handRevealState.stageClip = stage;
  const els = seizeBodies(allPairs);
  await nextTick(); // faces mount under their flips before anything turns
  if (seq !== buildSeq) {
    return;
  }

  const s = (ms: number) => motionMs(ms) / 1000;
  const peel = peelByX(els);
  const spread = spreadMs(allPairs.length);
  const tl = gsap.timeline({paused: true});

  allPairs.forEach((p, i) => {
    const el = els[i];
    if (el === undefined) {
      return;
    }
    const scaleTo = p.target.width / naturalWOf(el);
    // Frame one IS the pack as painted (the bodies stand wherever the pose
    // ride left them — raised, hover, mid-ride). The lift answers the press
    // as one mass; the PEEL then runs left→right, so the tray empties from
    // one edge — never out of its middle.
    const at = s(LIFT_MS) + s(spread) * peel[i];
    const flight = s(OPEN_FLIGHT_MS);
    tl.to(el, {y: `-=${LIFT_PX * conUiScale()}`, duration: s(LIFT_MS), ease: 'power1.out'}, 0);
    tl.to(el, {
      x: p.target.left, y: p.target.top, scale: scaleTo, rotation: 0,
      duration: flight, ease: 'power2.inOut',
    }, at);
    // EVERY card turns face-up — the album's physical model lays the whole
    // hand out FACE-UP, page cards and packet spreads alike (a packet that
    // stayed back-side later re-entered on a filter «рубашкой и вдруг
    // лицом», and a close from a visited page flew stale faces home). The
    // 3D turn is the flight's heart — slow enough to READ; packet-bound
    // bodies play the same turn while the stage window wipes them out
    // through the boundary.
    const flip = el.querySelector<HTMLElement>('.con-deal-proxy__flip');
    if (flip !== null) {
      tl.to(flip, {rotationY: 0, duration: flight * 0.62, ease: 'power2.inOut'}, at + flight * 0.08);
    }
  });

  await settledPaint();
  if (seq !== buildSeq) {
    tl.kill();
    return;
  }
  installEpisode('open', tl, els, allPairs, 0, spawnBudget(allPairs.length, OPEN_FLIGHT_MS));
  // The copies take off: the album's FRAME rises around their flight (PL-508 — never in the handoff's flush).
  handRevealState.chrome = 'frame';
  tl.eventCallback('onComplete', () => finalizeOpenForward());
  tl.eventCallback('onReverseComplete', () => finalizeOpenReverse());
}

function naturalWOf(el: HTMLElement): number {
  const w = Number.parseFloat(el.style.width);
  return Number.isFinite(w) && w > 1 ? w : 320;
}

function finalizeOpenForward(): void {
  const ep = episode;
  if (ep === undefined || ep.finished) {
    return;
  }
  ep.finished = true;
  markEpisodeEdge();
  handRevealState.phase = 'open';
  // The cursor keeps its REST pose through the handoff (the slots show under identical copies), and arrives once the
  // copies have gone — its own beat, never a ring revealed with the card.
  holdCursor(handCursor);
  handRevealState.holdSlots = false; // slots snap visible under the bodies
  releaseBodies(ep, (p) => p.visible ? 'shelf' : 'packet', () => {
    // The READING beat (PL-508): the status rail and the dock spine come with the cursor, after the copies have gone.
    handRevealState.chrome = 'all';
    arriveCursor(handCursor);
  });
  teardown();
}

function finalizeOpenReverse(): void {
  const ep = episode;
  if (ep === undefined || ep.finished) {
    return;
  }
  ep.finished = true;
  markEpisodeEdge();
  handRevealState.phase = 'docked';
  handRevealState.chrome = 'all';
  handRevealState.holdSlots = false;
  handRevealState.stageClip = undefined;
  releaseBodies(ep, () => 'docked');
  hooks?.leave(flightStand);
  teardown();
  // The pack pose may have moved on while the cancel flew — heal softly.
  handBodiesOracle()?.reconcile();
}

/* ── CLOSE: album → pack ────────────────────────────────────────────── */

/**
 * A close says «the hand goes away» ONE TICK LATE, by contract: `collapseWithHandGather` starts the close and THEN parks
 * the stack, and this exit must find that stand over (void). Said at once, it popped the hosted hand BEFORE the park, so
 * the parked start came back without its step («the hand came back OUTSIDE the workspace»). It names the stand the close
 * BEGAN with, read before that park, so a hand that has come back by now is left standing (#252).
 */
function leaveOnTheNextTick(stand: number, still: () => boolean = () => true): void {
  void nextTick().then(() => {
    if (still()) {
      hooks?.leave(stand);
    }
  });
}

export async function runHandCloseEpisode(allPairs: ReadonlyArray<RevealPair>, scrollTop: number, stage?: StageBounds): Promise<void> {
  // (Read HERE, before the caller parks the stack: the stand this flight is for.)
  flightStand = hooks?.stand() ?? 0;
  const stand = flightStand;
  const oracle = handBodiesOracle();
  if (allPairs.length === 0 || consoleReducedMotionActive() || oracle === undefined) {
    handRevealState.phase = 'docked';
    handRevealState.chrome = 'all';
    handRevealState.holdSlots = false;
    handRevealState.stageClip = undefined;
    for (const p of allPairs) {
      setHandBodyMode(p.name as string, 'docked');
      const el = handBodyEl(p.name as string);
      if (el !== undefined) {
        gsap.set(el, {autoAlpha: 1});
        const flip = el.querySelector<HTMLElement>('.con-deal-proxy__flip');
        if (flip !== null) {
          gsap.set(flip, {rotationY: dockFaceRotation()}); // docked presentation, instantly
        }
      }
    }
    leaveOnTheNextTick(stand);
    oracle?.reconcile();
    return;
  }
  building = true;
  markEpisodeEdge();
  buildingKind = 'close';
  pendingReverse = false;
  const seq = ++buildSeq;
  handRevealState.phase = 'closing';
  handRevealState.holdSlots = true; // slots hide; the bodies take over
  handRevealState.stageClip = stage;
  const els = seizeBodies(allPairs);
  // THE REVERSE HANDOFF, same flush as the hold: page bodies un-hide AT
  // their slot rects (pixel-identical to the card the slot just stopped
  // painting); every NON-active-page body SEATS at its packet-target
  // anchor, face-up. Seating is load-bearing, not cosmetic: a page the
  // player VISITED left its bodies in shelf mode at STALE slot rects with
  // their faces out — released with a bare alpha, they popped mid-screen
  // and flew home face-up («карты залетают в док лицом» when closing from
  // a later page). The pairs already carry the packet rects; the stage
  // clip erases the seated packets until their LIFO entry.
  allPairs.forEach((p, i) => {
    const el = els[i];
    if (el === undefined) {
      return;
    }
    gsap.set(el, {
      x: p.target.left, y: p.target.top,
      scale: p.target.width / naturalWOf(el), rotation: 0, autoAlpha: 1,
    });
    const flip = el.querySelector<HTMLElement>('.con-deal-proxy__flip');
    if (flip !== null) {
      gsap.set(flip, {rotationY: 0}); // the album holds every card face-up
    }
  });
  // The board is the backdrop of the gather from the first flight frame. The
  // exit is a tick late, and the first painted flight frame is later still
  // (settledPaint gates ignition), so the backdrop contract holds. (A close
  // turned back out meanwhile does not leave.)
  leaveOnTheNextTick(stand, () => handFlightHeading() !== 'out');

  const s = (ms: number) => motionMs(ms) / 1000;
  const spread = spreadMs(allPairs.length) * 0.6;
  const tl = gsap.timeline({paused: true});
  // LIFO of the open's left→right peel: the pack rebuilds right→left, every
  // landing extending its one growing edge — never a fan with holes.
  const targets = allPairs.map((p) => oracle.poseFor(p.name as string));
  const xs = targets.map((t) => t?.x ?? 0);
  const order = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
  const seqByBerth = new Array<number>(allPairs.length).fill(0);
  order.forEach((idx, k) => {
    seqByBerth[idx] = allPairs.length <= 1 ? 0 : k / (allPairs.length - 1);
  });

  allPairs.forEach((_p, i) => {
    const el = els[i];
    const to = targets[i];
    if (el === undefined || to === undefined) {
      return;
    }
    const at = s(spread) * (1 - seqByBerth[i]);
    const flight = s(CLOSE_FLIGHT_MS);
    tl.to(el, {
      x: to.x, y: to.y, scale: to.scale, rotation: to.rotation,
      duration: flight, ease: 'power2.in',
    }, at);
    // EVERY card turns to the dock's resting presentation on approach —
    // packets fly in face-up off their spreads and turn with the page
    // cards (only the visible ones used to turn; a card from a visited
    // page landed face-up in a fan of backs).
    const flip = el.querySelector<HTMLElement>('.con-deal-proxy__flip');
    if (flip !== null) {
      tl.to(flip, {rotationY: dockFaceRotation(), duration: flight * 0.55, ease: 'power2.inOut'}, at + flight * 0.38);
    }
  });

  await settledPaint();
  if (seq !== buildSeq) {
    tl.kill();
    return;
  }
  installEpisode('close', tl, els, allPairs, scrollTop, spawnBudget(allPairs.length, CLOSE_FLIGHT_MS));
  tl.eventCallback('onComplete', () => finalizeCloseForward());
  tl.eventCallback('onReverseComplete', () => finalizeCloseReverse());
}

function finalizeCloseForward(): void {
  const ep = episode;
  if (ep === undefined || ep.finished) {
    return;
  }
  ep.finished = true;
  markEpisodeEdge();
  handRevealState.phase = 'docked';
  handRevealState.chrome = 'all';
  handRevealState.holdSlots = false;
  handRevealState.stageClip = undefined;
  releaseBodies(ep, () => 'docked');
  teardown();
  handBodiesOracle()?.reconcile();
}

function finalizeCloseReverse(): void {
  const ep = episode;
  if (ep === undefined || ep.finished) {
    return;
  }
  ep.finished = true;
  markEpisodeEdge();
  handRevealState.phase = 'open';
  holdCursor(handCursor);
  handRevealState.holdSlots = false; // slots snap back under the page bodies
  releaseBodies(ep, (p) => p.visible ? 'shelf' : 'packet', () => {
    handRevealState.chrome = 'all';
    arriveCursor(handCursor);
  });
  teardown();
}

/* ── FILTER: re-pagination while the album stays open ───────────────── */

export type FilterSlot = {name: CardName, rect: RevealRect, visible: boolean, clip?: RevealClip};

export type HandFilterInput = {
  before: ReadonlyArray<FilterSlot>,
  /** Packet anchors for leavers/enterers (the section's packetHomeRects —
   *  the historical param name `dock` is kept). */
  dock: ReadonlyMap<string, RevealRect>,
  newNames: ReadonlyArray<CardName>,
  measureAfter: () => ReadonlyArray<FilterSlot>,
  visualFor?: (name: CardName) => RevealVisual | undefined,
};

export async function runHandFilterEpisode(input: HandFilterInput): Promise<void> {
  if (consoleReducedMotionActive() || isHandRevealEpisodeRunning()) {
    return;
  }
  const newSet = new Set<string>(input.newNames);
  const beforeByName = new Map(input.before.map((p) => [p.name as string, p]));
  const leavers = input.before.filter((p) => !newSet.has(p.name));
  const enterNames = input.newNames.filter((n) => beforeByName.get(n) === undefined);
  const moverNames = input.newNames.filter((n) => beforeByName.get(n) !== undefined);
  if (leavers.length === 0 && enterNames.length === 0) {
    return;
  }
  building = true;
  markEpisodeEdge();
  buildingKind = 'filter';
  pendingReverse = false;
  const seq = ++buildSeq;
  handRevealState.holdSlots = true;
  handRevealState.filterActive = true;
  const visualFor = input.visualFor ?? (() => undefined);
  const involved: Array<RevealPair> = [
    ...leavers.map((p) => ({name: p.name, target: p.rect, visible: p.visible, visual: visualFor(p.name)})),
    ...moverNames.map((n) => {
      const from = beforeByName.get(n);
      return {name: n, target: from === undefined ? {left: 0, top: 0, width: 1, height: 1} : from.rect, visible: true, visual: visualFor(n)};
    }),
    ...enterNames.map((n) => ({name: n, target: input.dock.get(n as string) ?? {left: 0, top: 0, width: 1, height: 1}, visible: true, visual: visualFor(n)})),
  ];
  const els = seizeBodies(involved);
  // Seat every involved body where its journey starts, in the hold's flush.
  involved.forEach((p, i) => {
    const el = els[i];
    if (el === undefined) {
      return;
    }
    const from = beforeByName.get(p.name as string);
    if (from !== undefined) {
      gsap.set(el, {x: from.rect.left, y: from.rect.top, scale: from.rect.width / naturalWOf(el), rotation: 0, autoAlpha: 1});
    } else {
      gsap.set(el, {autoAlpha: 1}); // an enterer starts at its packet anchor
    }
    // The whole album is FACE-UP — packets included (the spreads are laid
    // out face-up), so a filter episode never turns a card: an enterer
    // arrives showing its face from the first frame («залетали рубашкой и
    // одним кадром переворачивались» was a packet still carrying its back).
    const flip = el.querySelector<HTMLElement>('.con-deal-proxy__flip');
    if (flip !== null) {
      gsap.set(flip, {rotationY: 0});
    }
  });
  await nextTick();
  if (seq !== buildSeq) {
    return;
  }
  const after = input.measureAfter();
  const afterByName = new Map(after.map((p) => [p.name as string, p]));

  const s = (ms: number) => motionMs(ms) / 1000;
  const tl = gsap.timeline({paused: true});
  const stagger = s(spreadMs(input.before.length + enterNames.length) * 0.5);
  let cursor = 0;

  leavers.forEach((p, i) => {
    const el = els[cursor++];
    const home = input.dock.get(p.name as string);
    if (el === undefined || home === undefined) {
      return;
    }
    const at = stagger * (i / Math.max(1, leavers.length - 1)) * 0.6;
    const flight = s(FILTER_LEAVE_MS);
    // A leaver GLIDES onto its spread face-up — no turn: the packet it
    // joins is laid out face-up like every page.
    tl.to(el, {x: home.left, y: home.top, scale: home.width / naturalWOf(el), duration: flight, ease: 'power2.inOut'}, at);
  });
  moverNames.forEach((n) => {
    const el = els[cursor++];
    const to = afterByName.get(n);
    if (el === undefined || to === undefined) {
      return;
    }
    tl.to(el, {x: to.rect.left, y: to.rect.top, scale: to.rect.width / naturalWOf(el), duration: s(FILTER_MOVE_MS), ease: 'power2.inOut'}, 0);
  });
  enterNames.forEach((n, i) => {
    const el = els[cursor++];
    const slot = afterByName.get(n);
    if (el === undefined || slot === undefined) {
      return;
    }
    const at = s(80) + stagger * (i / Math.max(1, enterNames.length - 1)) * 0.6;
    const flight = s(FILTER_ENTER_MS);
    // Face-up from the first frame — the seat above already aligned the
    // flip; an enterer slides in off its spread, never turns.
    tl.to(el, {x: slot.rect.left, y: slot.rect.top, scale: slot.rect.width / naturalWOf(el), rotation: 0, duration: flight, ease: 'power2.inOut'}, at);
  });

  await settledPaint();
  if (seq !== buildSeq) {
    tl.kill();
    return;
  }
  installEpisode('filter', tl, els, involved, 0, spawnBudget(input.before.length + enterNames.length, FILTER_ENTER_MS));
  tl.eventCallback('onComplete', () => finalizeFilter(new Set(input.newNames.map((n) => n as string))));
}

function finalizeFilter(visibleNow: ReadonlySet<string>): void {
  const ep = episode;
  if (ep === undefined || ep.finished) {
    return;
  }
  ep.finished = true;
  markEpisodeEdge();
  holdCursor(handCursor);
  handRevealState.holdSlots = false;
  handRevealState.filterActive = false;
  releaseBodies(ep, (p) => visibleNow.has(p.name as string) ? 'shelf' : 'packet', () => arriveCursor(handCursor));
  teardown();
}

/* ── shared plumbing ────────────────────────────────────────────────── */

function installEpisode(kind: Episode['kind'], tl: gsap.core.Timeline, els: Array<HTMLElement | undefined>, pairs: ReadonlyArray<RevealPair>, scrollTop: number, budgetMs: number): void {
  const onResize = () => finishInstant();
  // The episode's timers are the session's (PLAN §10 · C1). The safety below WARNS when it fires, so it is PACING — it
  // must not come due when the game screen leaves; the episode itself is let go there silently (`forgetOrphan`, below).
  const owner = consoleSessionScope();
  // PROGRESS-AWARE SAFETY: the paint-locked clock may legitimately run
  // slower than wall time — only a genuinely STOPPED playhead is snapped,
  // judged across a REAL interval (a long block drains queued checks
  // back-to-back over the same progress).
  let lastProgress = -1;
  let checks = 0;
  let lastCheckAt = performance.now();
  const safetyCheck = () => {
    const cur = episode;
    if (cur === undefined || cur.tl !== tl || cur.finished) {
      return;
    }
    const now = performance.now();
    if (now - lastCheckAt < 350) {
      cur.cancelSafety = owner.after(Math.max(400, budgetMs / 2), 'the hand reveal\'s progress safety', safetyCheck);
      return;
    }
    lastCheckAt = now;
    const p = tl.progress();
    const moving = p !== lastProgress;
    lastProgress = p;
    checks++;
    if (moving && checks < 6) {
      cur.cancelSafety = owner.after(Math.max(400, budgetMs / 2), 'the hand reveal\'s progress safety', safetyCheck);
      return;
    }
    console.warn(`[hand-reveal] safety snap kind=${kind} progress=${p.toFixed(2)} moving=${String(moving)}`);
    finishInstant();
  };
  const cancelSafety = owner.after(budgetMs, 'the hand reveal\'s progress safety', safetyCheck);
  window.addEventListener('resize', onResize);
  const ep: Episode = {
    kind, tl, scrollTop, onResize, finished: false, cancelSafety, pairs,
    els: els.map((e) => e as HTMLElement),
    // THE INTAKE LEASE LIVES WITH THE EPISODE (P86 — the owner's «веер руки при продаже патентов не виден»): the
    // shell's lease covers only the PREPARATION (measure + two frames) and is let go as this episode is INSTALLED —
    // the very tick the bodies take off. Without its own, the reveal layer fell back under a dockcover panel
    // (`.con-root--ws-dockcover:not(.con-root--dock-intake)`) or a tucked footer for the whole flight: a hosted hand
    // (the patent sale, Pluto's discard in the colonies, the Reds' discard) «appeared» with its cards already down.
    // Released in `teardown` (every way out); leases nest, and each one is bounded by `ACCENT_MAX_MS`.
    accentRelease: beginDockIntakeAccent(`hand-${kind}`),
  };
  // THE SESSION ENDED UNDER A LIVE EPISODE (its driver and its safety were taken back with it): the episode snaps to
  // its end state — silently, no warn — instead of standing «running» into the next game. `teardown` forgets this.
  ep.forgetOrphan = owner.defer(() => {
    if (episode === ep && !ep.finished) {
      finishInstant();
    }
  });
  episode = ep;
  markEpisodeEdge();
  armLog(`arm ${kind} n=${pairs.length} rev=${handRevealState.rev}`);
  building = false;
  markEpisodeEdge();
  buildingKind = undefined;
  if (pendingReverse) {
    // (The turn's own hooks ran when the player made it.)
    pendingReverse = false;
    turnTimeline(ep);
  }
  startEpisodeDriver(ep);
}

/** Snap to the CURRENT direction's end state (resize / safety / unmount). */
export function finishInstant(): void {
  const ep = episode;
  if (ep === undefined || ep.finished) {
    return;
  }
  ep.tl.progress(ep.tl.reversed() ? 0 : 1, true);
  if (ep.kind === 'filter') {
    finalizeFilter(new Set(ep.pairs.filter((p) => p.visible).map((p) => p.name as string)));
    return;
  }
  if (ep.kind === 'open') {
    (ep.tl.reversed() ? finalizeOpenReverse : finalizeOpenForward)();
  } else {
    (ep.tl.reversed() ? finalizeCloseReverse : finalizeCloseForward)();
  }
}

/** WHICH WAY the hand's cards fly — or are about to, while the flight is being built. `undefined`: no flight. */
export function handFlightHeading(): HandFlightHeading | undefined {
  const ep = episode;
  if (ep !== undefined && !ep.finished) {
    return ep.kind === 'filter' ? undefined : (ep.kind === 'open') !== ep.tl.reversed() ? 'out' : 'home';
  }
  if (!building || buildingKind === undefined || buildingKind === 'filter') {
    return undefined;
  }
  return (buildingKind === 'open') !== pendingReverse ? 'out' : 'home';
}

/** The timeline turns round where it stands, and the phase says which way it goes. */
function turnTimeline(ep: Episode): void {
  const nowReversed = !ep.tl.reversed();
  ep.tl.reversed(nowReversed);
  handRevealState.phase = (ep.kind === 'open') !== nowReversed ? 'opening' : 'closing';
  // The episode's own lease covers BOTH directions (installed with it) — a reversed open still flies to the dock.
  ep.accentRelease ??= beginDockIntakeAccent('hand-open-cancel');
}

/**
 * TURN THE FLIGHT, from its CURRENT progress — the `B`-mid-opening / reopen-mid-closing contract. A no-op when there is
 * no flight or it already goes that way (so whoever asks twice turns it once).
 *
 * OUT: the hand it opens for stands up FIRST (its park restored, or a new stand): an album never opens over a board
 * with no hand on it. HOME: an open turned back leaves at its end, with its cards; a close whose reopening was taken
 * back leaves as a close does, a tick late. Turned either way, the flight is for the hand that stands NOW.
 */
export function turnHandFlight(to: HandFlightHeading): boolean {
  const heading = handFlightHeading();
  if (heading === undefined || heading === to) {
    return false;
  }
  const ep = episode !== undefined && !episode.finished ? episode : undefined;
  const kind = ep?.kind ?? buildingKind;
  if (ep !== undefined) {
    turnTimeline(ep);
  } else {
    pendingReverse = !pendingReverse;
  }
  if (to === 'out') {
    hooks?.standUp();
  }
  flightStand = hooks?.stand() ?? 0;
  if (to === 'home' && kind === 'close') {
    // (A tick late, as every close says it: the B that turned it sets the whole flow aside in this very task, and the hand gone before that was a
    //  park without its step — a discard asked of nobody: `replayHandTurnedTwice`, #525.)
    leaveOnTheNextTick(flightStand, () => handFlightHeading() !== 'out');
  } else if (to === 'out' && ep !== undefined && ep.kind === 'close') {
    void nextTick().then(() => hooks?.restoreScroll(ep.scrollTop));
  }
  return true;
}

/**
 * THE FLIGHT FOLLOWS ITS HAND, whichever door moved it (said when what the screen shows has changed). A hand that left
 * takes its cards home. One that came back while they still flew home takes them out again, from where they are — but
 * only ANOTHER stand does: over the same one the player's own B is what turned them, and a screen that covered the hand
 * and left has not brought it back.
 */
export function followHandStand(albumShown: boolean): void {
  const stand = hooks?.stand() ?? 0;
  if (stand === 0) {
    turnHandFlight('home');
  } else if (albumShown && stand !== flightStand) {
    turnHandFlight('out');
  }
}

/** Flip the running flight's direction (`turnHandFlight` — the other way than it goes). */
export function reverseHandReveal(): boolean {
  const heading = handFlightHeading();
  return heading !== undefined && turnHandFlight(heading === 'out' ? 'home' : 'out');
}

/** Clear every album-level presentation fact (the shared half of the two
 *  returns below and of the non-choreographed reset). */
function clearAlbumPresentation(): void {
  handRevealState.phase = 'docked';
  handRevealState.chrome = 'all';
  handRevealState.holdSlots = false;
  handRevealState.filterActive = false;
  handRevealState.flightVisuals = {};
  handRevealState.stageClip = undefined;
}

/**
 * A non-choreographed path closed/replaced the hand (sale cancel, a task
 * surface, a game switch): reconcile the presentation state so the pack
 * never sticks in a foreign mode. Safe to call any time.
 *
 * ⚠️ IT MUST NOT TRAVEL. `reconcile` TWEENS every docked body onto its pose —
 * right for a POSE change (rest↔compact, a re-spread: a few px), catastrophic
 * for a body coming back from the ALBUM, where the delta is the width of the
 * screen. That is the whole «карты летят непонятно откуда рывком в док» defect:
 * the workspace folded, and a beat later the hand's bodies materialized over
 * the board at the parked grid's stale slot rects and darted into the tray.
 * This path plays no flights — anything that was away from the pack SEATS.
 */
export function resetHandReveal(): void {
  finishInstant();
  flightStand = 0;
  releaseCursor(handCursor);
  buildSeq++;
  building = false;
  markEpisodeEdge();
  buildingKind = undefined;
  pendingReverse = false;
  // Captured BEFORE the modes are cleared: exactly the bodies that were away
  // from the pack (shelf / packet / a killed flight), i.e. the ones with a
  // distance that must never be animated.
  const returning = Object.keys(handBodiesState.modes);
  clearAlbumPresentation();
  resetHandBodies();
  const oracle = handBodiesOracle();
  if (returning.length > 0) {
    oracle?.resettle(returning);
  } else {
    oracle?.reconcile();
  }
}

/**
 * THE SILENT RETURN — the pack comes home WITHOUT a flight.
 *
 * A GATHER IS A FLIGHT FROM WHERE THE PLAYER LAST SAW THE CARDS. That is what
 * makes the B-close premium: the album is on screen, and the cards leave the
 * exact slots the player is looking at. Once the workspace has DESCENDED into
 * a stage the album is parked (`.con-hand__browse--parked` — gone, not
 * dimmed), so from that moment its slot rects describe a grid nobody can see;
 * a gather measured off them departs from nowhere.
 *
 * So past the commit there is no phrase at all: the bodies are seated on their
 * analytic dock poses in one write and the pack rises out of the tray (the
 * dock's own arrival pop). It runs a beat BEFORE the workspace folds — while
 * the play's landing scene still owns the screen — so the fold itself changes
 * nothing: the dock is already at rest, and nothing blinks.
 *
 * `exclude` = cards that are NOT going home (the discard cinematic owns them
 * on its own layer and is carrying them the other way) — the same contract the
 * close episode's exclusion set has.
 *
 * Returns false when there was nothing to do (already home, or a real episode
 * owns the bodies — never cut across a live flight).
 */
export function settleHandHome(exclude?: ReadonlySet<string>): boolean {
  if (episode !== undefined || building || handRevealState.phase === 'docked') {
    return false;
  }
  const returning = Object.keys(handBodiesState.modes).filter((n) => exclude?.has(n) !== true);
  clearAlbumPresentation();
  setHandBodiesFlying([]);
  // ONLY the returners leave their album mode. An excluded card stays SHELVED
  // — invisible — until it physically leaves the hand, exactly as the close
  // episode's own exclusion leaves it; docking it instead would hand it to the
  // layer's pose reconcile, i.e. to the very tween this function exists to
  // avoid, for the one card that is on its way somewhere else.
  for (const name of returning) {
    setHandBodyMode(name, 'docked');
  }
  handBodiesOracle()?.resettle(returning);
  return true;
}

/**
 * THE MIRROR — the ALBUM takes the cards back, silently.
 *
 * The same two states, the other way round: the browse layer is on screen
 * again (a refused play rolled its descent back to `configure`; a discard the
 * played card forced turned the shelf into the picker), so the cards belong to
 * its slots — and the slots render them themselves. Every body therefore hides
 * under them in one write, exactly as the open episode's handoff leaves it. No
 * flight: the pack was never seen leaving, so it is never seen going back.
 */
export function holdHandBodiesForAlbum(): void {
  if (episode !== undefined || building || handRevealState.phase !== 'docked') {
    return;
  }
  handRevealState.phase = 'open';
  handRevealState.holdSlots = false;
  handRevealState.chrome = 'all';
  for (const name of handBodiesOracle()?.names() ?? []) {
    setHandBodyMode(name, 'shelf');
    const el = handBodyEl(name);
    if (el !== undefined) {
      gsap.killTweensOf(el);
      gsap.set(el, {autoAlpha: 0});
    }
  }
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// Never leak a mid-episode timeline / held dock
sessionState('hand-reveal', resetHandReveal, 110);
