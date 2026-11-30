/*
 * playedCategoryDirector — the GSAP flight of the «Разыграно» CATEGORY VIEW:
 * the category's cards physically LIFT out of their real tableau slots,
 * travel into the category modal's grid slots (face-down events FLIP open
 * mid-flight), the modal frame assembles around the landed cards, and the
 * grid takes over under the proxies. Closing runs the mirrored journey home
 * (events flip back onto their face-down pile).
 *
 * Engineering contract (the handRevealDirector idiom, deliberately):
 *  - ONE reversible timeline per episode (`gsap.timeline({paused: true})`);
 *    B mid-open REVERSES the same timeline from its live progress — the
 *    cards retrace their exact path, no second choreography;
 *  - transform/opacity ONLY: proxies are natural-width (320) top-left-origin
 *    boxes; x/y/scale tweens on the proxy, rotationY on its `__flip` child
 *    (the shared .con-deal-proxy chassis — real perspective, honest faces);
 *  - geometry is measured ONCE per episode (source slot rects in one batch +
 *    ONE grid-origin read; targets are PURE plan math) — no per-frame reads,
 *    no layout writes;
 *  - THE FLIGHT IS A WAIT THE GRAPH SEES (`playEpisode`): it stands in the
 *    wait table as a MOTION for exactly as long as it plays, and its bound
 *    (wall time) — like a resize — snaps a stuck/invalidated episode to its
 *    end state (`finishCategoryInstant`): the view can never wedge;
 *  - teardown is epoch-guarded (a rapid re-open kills the previous handoff
 *    fade before it clears the NEW flights).
 *
 * Reduced motion: no flights at all — the state machine steps through the
 * same phases synchronously and the modal simply fades (CSS), which keeps
 * every caller path identical.
 */

import {gsap} from 'gsap';
import {createFlowSignal, FlowScope, FlowSignal, signalled} from '@/client/console/kernel/flowScope';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {motionMs} from '@/client/components/motion/motionTokens';
import {conUiScale} from '@/client/console/consoleLayoutProfile';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {PLAYED_CARD_NATURAL_W} from '@/client/components/console/consolePlayedModel';
import {FlightRect, categoryLiftY} from '@/client/components/console/consolePlayedCategoryModel';
import {
  playedCategoryState, CategoryFlight, categoryFlightEl, clearCategoryFlightEls,
} from '@/client/console/played/playedCategoryView';

/** One card's whole journey (both directions use the same pair). */
export type CategoryFlightPlan = {
  flight: CategoryFlight,
  /** The card's REAL tableau rect (its slot's card box / the events pile). */
  source: FlightRect,
  /** The plan-derived landing rect in the category view. */
  target: FlightRect,
  /** The target lies inside the modal's visible clip — an off-window landing
   *  (a scrolled tail) fades into the scroll instead of overshooting. */
  targetVisible: boolean,
  /** A VISIBLE target that CROSSES the grid's clip edge: the screen-px the
   *  grid's overflow cuts off the real slot. The proxy clips to match on
   *  approach (open) / releases on departure (close), so a scrolled bottom
   *  row never "sinks" under the clip after the handoff (the hand-reveal
   *  boundary fix, mirrored). */
  targetClip?: {top: number, bottom: number},
};

// ── timings (1080-logical ms; motionMs folds the speed preset) ─────────────

/** The initial rise out of the pile (px @ 1080 — × uiScale). */
const LIFT_PX = 16;
const LIFT_MS = 130;
/** The travel leg (per card; staggered). */
const FLY_MS = 520;
/** Per-card stagger — a left-to-right sweep off the table. */
const STAGGER_MS = 42;
/** Stagger ceiling so a 40-card category never drags the tail forever. */
const STAGGER_TOTAL_CAP_MS = 420;
/** The flip occupies this share of the travel leg (events). */
const FLIP_PORTION = 0.6;
/** The modal frame assembles after the last card lands (CSS transition). */
const FRAME_MS = 220;
/** The proxies dissolve over the real grid cards. */
const HANDOFF_MS = 180;
/** Everything above + slack — the episode can never outlive this. */
const SAFETY_SLACK_MS = 1500;

export const CATEGORY_FRAME_MS = FRAME_MS;

type Episode = {
  tl: gsap.core.Timeline,
  dir: 'open' | 'close',
  /** Whose flight it is: the wait below ends with it (the view's transition — `ConsolePlayedCategoryView`). */
  owner: FlowScope,
  /** Said once, when the episode is over (landed, snapped or killed) — the wait that declares the flight ends on it. */
  over: FlowSignal<void>,
  onSettled: (settledAs: 'open' | 'closed') => void,
  /** TRUE once a finalize ran (idempotence guard). */
  done: boolean,
  /** Built and PLACED (the proxies stand on their sources) but not yet playing — its start is the floor's. */
  held: boolean,
};

export type CategoryFlightOptions = {
  /** The scope the flight is waited for in — the view's transition (default: the session). */
  owner?: FlowScope,
  /** Placed now, played on `startHeldCategoryEpisode` (the floor's real start). */
  held?: boolean,
};

let episode: Episode | undefined;
let handoffFade: gsap.core.Tween | undefined;

export function isCategoryEpisodeRunning(): boolean {
  return episode !== undefined && !episode.done;
}

function s(ms: number): number {
  return motionMs(ms) / 1000;
}

/** Per-index launch delay: ordered by the DEPARTURE rect (left-to-right,
 *  top-to-bottom — a sweep off the surface the cards leave), capped so long
 *  categories stay tight. */
function launchDelays(plans: ReadonlyArray<CategoryFlightPlan>, dir: 'open' | 'close'): Map<number, number> {
  const fromOf = (p: CategoryFlightPlan): FlightRect => (dir === 'open' ? p.source : p.target);
  const order = [...plans].sort((a, b) => (fromOf(a).y - fromOf(b).y) || (fromOf(a).x - fromOf(b).x));
  const per = Math.min(STAGGER_MS, plans.length > 1 ? STAGGER_TOTAL_CAP_MS / (plans.length - 1) : STAGGER_MS);
  const out = new Map<number, number>();
  order.forEach((p, rank) => out.set(p.flight.id, rank * per));
  return out;
}

function placeAt(el: HTMLElement, rect: FlightRect, faceDown: boolean): void {
  const scale = Math.max(0.02, rect.w / PLAYED_CARD_NATURAL_W);
  gsap.set(el, {
    width: PLAYED_CARD_NATURAL_W,
    height: rect.h / scale,
    x: rect.x,
    y: rect.y,
    scale,
    transformOrigin: 'top left',
    autoAlpha: 1,
  });
  const flip = el.querySelector<HTMLElement>('.con-deal-proxy__flip');
  if (flip !== null) {
    gsap.set(flip, {rotationY: faceDown ? 180 : 0});
  }
}

/** clip-path inset for a proxy in its NATURAL box (the screen-px overflow is
 *  divided by the slot scale — transforms scale the clip with the element). */
function clipInset(clip: {top: number, bottom: number} | undefined, slotW: number): string {
  if (clip === undefined) {
    return 'inset(0px 0px 0px 0px)';
  }
  const scale = Math.max(0.02, slotW / PLAYED_CARD_NATURAL_W);
  return `inset(${Math.max(0, clip.top / scale)}px 0px ${Math.max(0, clip.bottom / scale)}px 0px)`;
}

function killEpisode(): void {
  const ep = episode;
  if (ep !== undefined) {
    ep.done = true;
    episode = undefined;
    ep.tl.kill();
    ep.over.emit();
  }
  window.removeEventListener('resize', onEpisodeResize);
}

function onEpisodeResize(): void {
  // A resize invalidates every measured/derived rect — snap to the end state.
  finishCategoryInstant();
}

/**
 * Build + run one directional episode over the SAME plan set. The open
 * direction flies source → target (events flip open); the close direction
 * target → source (events flip shut). `onSettled` fires exactly once with
 * the direction the episode ACTUALLY settled in (a reversed open settles
 * 'closed').
 */
function runEpisode(
  dir: 'open' | 'close',
  plans: ReadonlyArray<CategoryFlightPlan>,
  onSettled: (settledAs: 'open' | 'closed') => void,
  opts: CategoryFlightOptions,
): void {
  killEpisode();
  handoffFade?.kill();
  handoffFade = undefined;

  const tl = gsap.timeline({paused: true});
  const delays = launchDelays(plans, dir);
  const lift = LIFT_PX * conUiScale();

  for (const p of plans) {
    const el = categoryFlightEl(p.flight.id);
    if (el === undefined) {
      continue;
    }
    const from = dir === 'open' ? p.source : p.target;
    const to = dir === 'open' ? p.target : p.source;
    // The card starts face-down when: opening an events flight (still on the
    // pile) — or NOT: closing starts from the face-up grid.
    const startsDown = p.flight.faceDown && dir === 'open';
    const endsDown = p.flight.faceDown && dir === 'close';
    placeAt(el, from, startsDown);
    // A boundary landing: on OPEN the card slides under the clip edge on
    // approach (clip in); on CLOSE it starts pre-clipped like the real slot
    // and releases as it lifts off the edge — the reverse. Only VISIBLE
    // targets crossing the edge carry a clip (off-window tails fade instead).
    if (p.targetClip !== undefined && p.targetVisible) {
      gsap.set(el, {clipPath: dir === 'open' ? 'inset(0px 0px 0px 0px)' : clipInset(p.targetClip, to.w)});
    }
    const at = s(delays.get(p.flight.id) ?? 0);
    const flyDur = s(FLY_MS);
    const toScale = Math.max(0.02, to.w / PLAYED_CARD_NATURAL_W);

    // Leg 0 — the physical LIFT out of the slot (both directions: a card
    // leaves a surface by rising off it, never by sliding flat).
    tl.to(el, {y: categoryLiftY(from.y, to.y, lift), duration: s(LIFT_MS), ease: 'power1.out'}, at);
    // Leg 1 — the travel: x and y run on slightly different eases so the
    // path bows naturally (an arc without a bezier plugin); scale glides.
    const flyAt = at + s(LIFT_MS);
    tl.to(el, {x: to.x, duration: flyDur, ease: 'power2.inOut'}, flyAt);
    tl.to(el, {y: to.y, duration: flyDur, ease: 'power3.inOut'}, flyAt);
    tl.to(el, {scale: toScale, duration: flyDur, ease: 'power2.inOut'}, flyAt);
    // The event flip rides the middle of the travel — a real 3D turn.
    if (startsDown || endsDown) {
      const flip = el.querySelector<HTMLElement>('.con-deal-proxy__flip');
      if (flip !== null) {
        tl.to(flip, {
          rotationY: endsDown ? 180 : 0,
          duration: flyDur * FLIP_PORTION,
          ease: 'power2.inOut',
        }, flyAt + flyDur * 0.12);
      }
    }
    // A landing beyond the modal clip (scrolled tail) fades INTO the scroll;
    // a card RETURNING from beyond the clip fades IN out of it.
    if (!p.targetVisible) {
      if (dir === 'open') {
        tl.to(el, {autoAlpha: 0, duration: flyDur * 0.4, ease: 'power1.in'}, flyAt + flyDur * 0.5);
      } else {
        gsap.set(el, {autoAlpha: 0});
        tl.to(el, {autoAlpha: 1, duration: flyDur * 0.35, ease: 'power1.out'}, flyAt + flyDur * 0.1);
      }
    } else if (p.targetClip !== undefined) {
      // A visible boundary target: on OPEN clip in as it slides under the
      // edge (last third of the travel); on CLOSE release it as it lifts off.
      if (dir === 'open') {
        tl.to(el, {clipPath: clipInset(p.targetClip, to.w), duration: flyDur * 0.3, ease: 'power1.inOut'}, flyAt + flyDur * 0.7);
      } else {
        tl.to(el, {clipPath: 'inset(0px 0px 0px 0px)', duration: flyDur * 0.3, ease: 'power1.out'}, flyAt);
      }
    }
  }

  const total = s(LIFT_MS + FLY_MS) + s(Math.min(STAGGER_TOTAL_CAP_MS, (plans.length - 1) * STAGGER_MS));
  void total;

  const held = opts.held === true;
  const ep: Episode = {tl, dir, owner: opts.owner ?? consoleSessionScope(), over: createFlowSignal(), onSettled, done: false, held};
  tl.eventCallback('onComplete', () => finalize(ep, dir === 'open' ? 'open' : 'closed'));
  tl.eventCallback('onReverseComplete', () => finalize(ep, dir === 'open' ? 'closed' : 'open'));
  episode = ep;
  window.addEventListener('resize', onEpisodeResize);
  if (!held) {
    playEpisode(ep);
  }
}

/**
 * THE FLIGHT IS DECLARED (#226–#232). Its bound used to be a `guarantee` — a net's timer, which `flightsInTheAir` does
 * not read: on a page that paints one frame a second the cards flew for their whole bound with NOTHING in flight by
 * anybody's book, and the arbiter called the gate over them a stall. The same bound, on a wait of family `motion`.
 * An owner that left has nobody to land for: the episode goes with it.
 */
function playEpisode(ep: Episode): void {
  ep.held = false;
  void ep.owner.wait(signalled('the category\'s cards in flight', ep.over, 'motion'), {
    bound: {ms: motionMs(LIFT_MS + FLY_MS + STAGGER_TOTAL_CAP_MS) + SAFETY_SLACK_MS, quiet: 'the flight snaps to where it was heading'},
    onSettle: (end) => {
      if (episode !== ep || end.status === 'met') {
        return;
      }
      if (end.status === 'bound') {
        finishCategoryInstant();
      } else {
        killEpisode();
      }
    },
  });
  if (!ep.done) {
    ep.tl.play(0);
  }
}

function finalize(ep: Episode, settledAs: 'open' | 'closed'): void {
  if (ep.done) {
    return;
  }
  ep.done = true;
  if (episode === ep) {
    episode = undefined;
  }
  ep.over.emit();
  window.removeEventListener('resize', onEpisodeResize);
  ep.onSettled(settledAs);
}

/**
 * Start the OPEN flight (tableau → category view). `held`: the proxies are PLACED on their sources now (the table hands
 * its cards over in the same turn) but the flight waits for `startHeldCategoryEpisode` — the floor's real start.
 */
export function runCategoryOpen(plans: ReadonlyArray<CategoryFlightPlan>, onSettled: (settledAs: 'open' | 'closed') => void, opts: CategoryFlightOptions = {}): void {
  runEpisode('open', plans, onSettled, opts);
}

/**
 * THE FLOOR'S START IS THE FLIGHT'S (animations.md § SLOW FRAME, law 7). The floor unfolds by a COMPOSITED CSS
 * transition, which takes its start time from the compositor's first frame after the (full-band, opaque) panel is
 * rastered; the flight runs on GSAP's main-thread clock from the frame it was played in. On a software renderer those
 * are hundreds of ms apart: the cards landed on a floor still at opacity 0 and the floor popped in after them (3 / 8 at
 * CPU ×4 — «0 0L 1L»). So the open episode is built HELD and played here, on the floor's `ready`. Idempotent.
 */
export function startHeldCategoryEpisode(): void {
  const ep = episode;
  if (ep === undefined || ep.done || !ep.held) {
    return;
  }
  playEpisode(ep);
}

/** Start the CLOSE flight (category view → tableau). */
export function runCategoryClose(plans: ReadonlyArray<CategoryFlightPlan>, onSettled: (settledAs: 'open' | 'closed') => void, opts: CategoryFlightOptions = {}): void {
  runEpisode('close', plans, onSettled, opts);
}

/**
 * B mid-flight: REVERSE the running episode from its live progress — the
 * cards retrace their exact path. Returns false when nothing is running.
 */
export function reverseCategoryEpisode(): boolean {
  if (episode === undefined || episode.done) {
    return false;
  }
  if (episode.held) {
    // Nothing has moved yet (the floor never started): «reversed» is simply home.
    episode.tl.progress(0, false);
    finalize(episode, episode.dir === 'open' ? 'closed' : 'open');
    return true;
  }
  episode.tl.reversed(!episode.tl.reversed());
  return true;
}

/** Snap the running episode to the state it is CURRENTLY heading for. */
export function finishCategoryInstant(): void {
  const ep = episode;
  if (ep === undefined || ep.done) {
    return;
  }
  if (ep.tl.reversed()) {
    ep.tl.progress(0, false);
    finalize(ep, ep.dir === 'open' ? 'closed' : 'open');
  } else {
    ep.tl.progress(1, false);
    finalize(ep, ep.dir === 'open' ? 'open' : 'closed');
  }
}

/**
 * The HANDOFF dissolve: the real cards are already painting under the
 * proxies (identical rects) — the proxies melt away. Epoch-guarded: a new
 * episode kills a pending fade before it can clear the new flights.
 */
export function dissolveCategoryProxies(onDone: () => void): void {
  const els = playedCategoryState.flights
    .map((f) => categoryFlightEl(f.id))
    .filter((el): el is HTMLElement => el !== undefined);
  if (els.length === 0 || consoleReducedMotionActive()) {
    clearCategoryFlightEls();
    onDone();
    return;
  }
  const fade = gsap.to(els, {
    autoAlpha: 0,
    duration: s(HANDOFF_MS),
    ease: 'power1.out',
    stagger: s(14),
    onComplete: () => {
      if (handoffFade === fade) {
        handoffFade = undefined;
        clearCategoryFlightEls();
        onDone();
      }
    },
  });
  handoffFade = fade;
}

/** Hard teardown (overlay unmount / hard-block close) — kills everything. */
export function resetCategoryDirector(): void {
  killEpisode();
  handoffFade?.kill();
  handoffFade = undefined;
  clearCategoryFlightEls();
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// A composer's TABLEAU pick is module state too — fold it (cancel) so a game switch never carries a live pick / dead
// callbacks across sessions.
sessionState('category-director', resetCategoryDirector, 290);
