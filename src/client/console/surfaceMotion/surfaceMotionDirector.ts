/*
 * CONSOLE SURFACE MOTION — the GSAP runtime (the director).
 *
 * The DOM half of the surface-motion system: a pair of Vue `<transition
 * :css="false">` hooks the shell binds to every MIGRATED band surface. The
 * hooks read `data-motion-surface` off the element, resolve the transition
 * kind through the PURE model (+ the store's departure / wheel-origin
 * captures) and play a short compositor-only choreography. Contracts
 * (playedCategoryDirector / consoleZoomMotion idioms):
 *
 *  - transform/opacity ONLY, on the surface's `[data-motion-panel]` (falling
 *    back to the root); the fixed band root itself is never animated, so the
 *    full-viewport geometry the fit engines measure stays put;
 *  - every hook is EPISODE-GUARDED (a per-element kill + a safety timer) —
 *    `done()` always fires, a stalled rAF can never wedge Vue's transition
 *    bookkeeping, a rapid re-open kills the previous tween mid-flight and
 *    continues from the live values;
 *  - durations resolve through `motionMs` (speed presets scale in lockstep);
 *    reduced motion snaps to the end state (a short opacity beat at most);
 *  - the shade owner registry is driven HERE (enter registers, leave
 *    releases) so the one `.con-shade` dim can never double or blink across
 *    a swap — the CSS transition on the shade does the rest;
 *  - a surface hidden by the hand/tableau PICK bridge (v-show) triggers the
 *    same hooks — those are recognized (isPickBridgeHidden) and resolved
 *    instantly: the pick's own hand choreography owns that beat.
 *
 * PHASE entries (composer → reveal result) additionally FLIP every anchor
 * (`data-motion-anchor` id matched against the captured departure) from its
 * old viewport rect into its new one — the source card physically travels
 * between the stages of one operation instead of blinking.
 */

import {gateCursorDuringEntry, releaseEntryCursorGate} from '@/client/console/cursorArrival';
import {gsap} from 'gsap';
import {MOTION_EASE, motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {conUiScale} from '@/client/console/consoleLayoutProfile';
import {
  CapturedRect,
  SurfaceMotionId,
  SurfaceDeparture,
} from '@/client/console/surfaceMotion/surfaceMotionModel';
import {
  addShadeOwner,
  removeShadeOwner,
  blankDepartedAnchors,
  isAnchorHandoffClaimed,
  endAnchorCarry,
  takeSurfaceDeparture,
  takeWheelOrigin,
  takeWheelChosenSlot,
  takeWheelEcho,
  surfaceMotionState,
} from '@/client/console/surfaceMotion/surfaceMotionState';
import {colonyEntryCascade} from '@/client/console/consoleColonyFocusMotion';
import {
  PROMPT_COMPOSE_AT_MS, PROMPT_COMPOSE_MAX, PROMPT_COMPOSE_MS, PROMPT_COMPOSE_STEP_MS, PROMPT_RELEASE_MS,
  isPromptSurface, notePromptRelease, promptArrivalSpanMs, promptHandoffDelayNow,
} from '@/client/console/surfaceMotion/promptHandoffModel';
import {EPISODE_NET_CEILING_MS, episodeNet, NetEpisode, playPromptArrive, playPromptRelease, promptComposeItems} from '@/client/console/surfaceMotion/promptHandoffMotion';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {stableRects} from '@/client/console/stableRect';
import {leavingRectOf} from '@/client/console/surfaceMotion/rowLeaveRect';
import {leaveAfterTokens, takeBackWaitingLeave} from '@/client/console/surfaceMotion/leaveAfterTokens';
import {ownLeave, releaseLeave} from '@/client/console/surfaceMotion/tweenOwnership';
import {LeaveScore, leaveScoreMs, LeaveVoice, playLeaveScore} from '@/client/console/surfaceMotion/leaveScore';

// ── timings (1080-logical ms; motionMs folds the speed preset) ──────────────

/** First appearance of a band surface. */
const OPEN_MS = 210;
/** Final exit of a band surface. */
const DISMISS_MS = 140;
/** The continuation entry of a phase handoff (faster than an open — the
 *  scene is already established; only the stage recomposes). */
const PHASE_MS = 190;
/** The anchor FLIP rides slightly longer than the panel so the travelling
 *  card is the last thing to settle — the eye follows it. */
const PHASE_ANCHOR_MS = 300;
/** The outgoing side of an ordinary handoff. */
const HANDOFF_OUT_MS = 110;
/** A departing WORKSPACE section dissolves over the re-appearing board —
 *  slightly longer than a modal dismiss (a full screen letting go). */
const SECTION_OUT_MS = 170;
/** The wheel family — mechanical, immediate. */
const WHEEL_IN_MS = 120;
const WHEEL_OUT_MS = 95;
const WHEEL_SLOT_STAGGER_S = 0.011;
/** Safety slack added to every hook's guarantee timer. */
const SAFETY_SLACK_MS = 450;

function s(ms: number): number {
  return motionMs(ms) / 1000;
}

/**
 * A CLIENT PICK BRIDGE is out — the asking surface is hidden via `v-show`, so
 * the enter/leave pair Vue fires for that flip is the BRIDGE's beat, never a
 * real entrance or dismissal.
 *
 * ⚠ It reads the ONE fact the shell publishes (`pickBridgeActive` →
 * `setPickSuppressed`, the same computed its `v-show` is bound to) — never a
 * re-derivation from one bridge's module. It used to name only the HAND pick,
 * while the shell hid on `!handPickActive && !repeatPickActive`: opening the
 * Viron REPEAT pick therefore ran a genuine leave (which poses EVERY panel
 * under the root, the open composer's included) and closing it ran a genuine
 * enter (which restores only the outermost one). The action centre came back
 * with its breadcrumb and its command bar — and an empty frame.
 */
function isPickBridgeHidden(): boolean {
  return surfaceMotionState.pickSuppressed;
}

/**
 * Surfaces that NEVER own the shade:
 *  - the action composer is a CHILD layer of the action center (whose
 *    ownership already dims the stage) — and a child's leave hook never
 *    fires when its parent unmounts wholesale, so a child ownership would
 *    leak past the parent's teardown; the center's `--behind` recession
 *    carries its extra depth instead;
 *  - the MA screen + the generic bottom sheet keep their OWN dims by design
 *    (the MA workspace's depth-graded backdrop / bottom-sheet 0.6), so the
 *    full shade must not stack on top;
 *  - Info Mode is a Y-layer that opens OVER arbitrary surfaces (z 11560,
 *    above the shade) and carries its own full dim;
 *  - a SECTION (colonies / hydro) is a workspace, not a modal — no dim.
 */
const NON_SHADE_OWNERS: ReadonlySet<SurfaceMotionId> = new Set([
  'action-composer', 'ma-screen', 'sheet', 'info-mode', 'played', 'section',
]);

function surfaceIdOf(el: Element): SurfaceMotionId | undefined {
  const id = (el as HTMLElement).dataset?.motionSurface;
  return id === undefined || id === '' ? undefined : (id as SurfaceMotionId);
}

/**
 * MAY THIS ELEMENT ACQUIRE THE SHARED DIM through a director hook?
 *
 * Beyond the kinds that never own it, a surface can SURRENDER it while it
 * stays on screen — `ConsoleCardActions` handing the scene to its own
 * Hydronetwork step keeps its header and yields its body AND its dim. That
 * surrender is declared ON THE ELEMENT (`data-motion-shade-yielded="1"`),
 * because the hooks below are the other half of the bargain and they cannot
 * see a component's watcher: a surface RE-MOUNTED already yielded (the
 * restore after «свернуть» brings the whole stack back at once) gave its dim
 * up in its `immediate` watcher at setup, then the `appear` entry took it
 * back a flush later, and the watcher — true on both sides — never fired
 * again. The track stood under a dim for the rest of the step.
 */
function mayAcquireShade(el: Element, id: SurfaceMotionId): boolean {
  return (el as HTMLElement).dataset?.motionVariant !== 'headless' &&
    !NON_SHADE_OWNERS.has(id) &&
    (el as HTMLElement).dataset?.motionShadeYielded !== '1';
}

function panelOf(el: Element): HTMLElement | undefined {
  const panel = el.querySelector<HTMLElement>('[data-motion-panel]');
  return panel ?? (el instanceof HTMLElement ? el : undefined);
}

/**
 * The WORKSPACE FAMILY marker (`con-ws`, docs/claude/console/workspace-band.md):
 * a decision surface docked right of the player rail, sharing ONE frame box
 * with every other workspace. Their entrances must not travel — see the
 * materialize branch in `enterSurface`.
 */
function isWorkspaceSurface(el: Element): boolean {
  return el.classList.contains('con-ws');
}

/** EVERY panel under the root — a departing action center carries its open
 *  composer with it (the composer's own transition never fires when the
 *  parent unmounts), so the leave must move BOTH panels as one. */
function panelsOf(el: Element): Array<HTMLElement> {
  const panels = [...el.querySelectorAll<HTMLElement>('[data-motion-panel]')];
  if (panels.length > 0) {
    return panels;
  }
  return el instanceof HTMLElement ? [el] : [];
}

/** Anything the live registry can stop: a GSAP tween/timeline, or the
 *  compositor-driven section leave (`sectionLeaveEpisode`) — and what the
 *  hook's net asks of it (`episodeNet`). */
type LiveEpisode = NetEpisode;

/** The per-element live tween registry — a new hook on the same element
 *  kills the previous episode and continues from the live values. */
const liveTweens = new WeakMap<Element, LiveEpisode>();

function killLive(el: Element): void {
  liveTweens.get(el)?.kill();
  liveTweens.delete(el);
}

/**
 * THE SECTION LEAVE IS A CROSSFADE, AND IT RUNS ON THE COMPOSITOR.
 *
 * A workspace section is GLASS: it has no ground of its own — while it stands,
 * the board behind it is `display: none` and the translucent plates read as
 * solid over the empty atmosphere. The leave flips the board back on in the
 * SAME task, so from the first frame the planet showed THROUGH every plate of a
 * surface still at full opacity, and only the opaque objects on it (the
 * Parliament's resolution cards) kept reading as «still there»: the workspace
 * seemed to vanish into the planet and its cards to follow a beat later. Worse,
 * the fade was a GSAP tween on the main thread, and re-showing the board is
 * exactly the long task that stalls it — its clock ran on through the stall and
 * the dissolve collapsed into a frame or two.
 *
 * So both halves are compositor animations started in the same task: the
 * section's panels fade (WAAPI — immune to the stall, and both halves start on
 * the same commit), and the surfaces coming back (the board, the strategy rail)
 * RISE on the same curve and duration under `html.con-section-leaving`
 * (`console.less`) — the planet appears exactly as fast as the glass lets go.
 */
let sectionLeaves = 0;
function beginSectionLeave(): () => void {
  sectionLeaves++;
  document.documentElement.classList.add('con-section-leaving');
  let ended = false;
  return () => {
    if (ended) {
      return;
    }
    ended = true;
    sectionLeaves = Math.max(0, sectionLeaves - 1);
    if (sectionLeaves === 0) {
      document.documentElement.classList.remove('con-section-leaving');
    }
  };
}

/** power2.in — the section leave's ease as a CSS curve (the rise in
 *  `console.less` uses the same one). */
const SECTION_OUT_EASE = 'cubic-bezier(0.55, 0.085, 0.68, 0.53)';

function compositorLeaveSupported(panels: ReadonlyArray<HTMLElement>): boolean {
  return panels.every((p) => typeof p.animate === 'function');
}

function sectionLeaveEpisode(panels: ReadonlyArray<HTMLElement>, finish: () => void): LiveEpisode {
  const end = beginSectionLeave();
  // Bounded like every hold: a leave whose animations never report (the
  // element detached mid-flight) must not leave the board rising forever.
  // The hook's net finishes the animations first (their own `onfinish` ends
  // it); this bound is only for «never happened» — a ceiling, never counted
  // short of the pending compositor start a fresh 4K layer waits for.
  consoleSessionScope().guarantee(motionCeilingMs(SECTION_OUT_MS) + EPISODE_NET_CEILING_MS + SAFETY_SLACK_MS,
    'the section leave\'s bound', end);
  const u = conUiScale();
  const animations = panels.map((p) => {
    p.style.transformOrigin = '50% 60%';
    return p.animate(
      [{opacity: 0, transform: `translateY(${8 * u}px) scale(0.988)`}],
      {duration: motionMs(SECTION_OUT_MS), easing: SECTION_OUT_EASE, fill: 'forwards'});
  });
  let settled = 0;
  for (const a of animations) {
    a.onfinish = () => {
      settled++;
      if (settled === animations.length) {
        end();
        finish();
      }
    };
  }
  return {
    kill: () => {
      end();
      for (const a of animations) {
        a.onfinish = null;
        a.cancel();
      }
    },
    // The compositor's clock: a start still pending (a fresh heavy layer) is a motion on its way, never a stall.
    moving: () => animations.some((a) => a.pending || a.playState === 'running'),
    finish: () => {
      for (const a of animations) {
        try {
          a.finish();
        } catch {
          // A cancelled / detached animation cannot be finished — its net ends the leave without it.
        }
      }
    },
  };
}

/**
 * Run `body` with a guaranteed completion: `finish` is once-gated, wired to
 * the returned timeline's onComplete AND a safety timer. The hook's `done`
 * can therefore never be dropped (Vue would otherwise strand the element).
 */
function guarded(
  el: Element,
  totalMs: number,
  done: () => void,
  body: (finish: () => void) => LiveEpisode | undefined,
): void {
  killLive(el);
  let finished = false;
  let safety: () => void = () => {};
  const finish = () => {
    if (finished) {
      return;
    }
    finished = true;
    safety();
    liveTweens.delete(el);
    done();
  };
  const tween = body(finish);
  // (`finished`: a body with nothing to play has ENDED INSIDE THE CALL — a score with no voice. An episode registered
  // after its own end would stand in the live registry under a net that nobody disarms.)
  if (tween === undefined || finished) {
    finish();
    return;
  }
  liveTweens.set(el, tween);
  // The net catches a STALL, never a slow motion: it looks at the budget and gives an episode still being driven
  // more time — a `done()` on the wall clock took a leaving surface away mid-fade (`episodeNet`).
  safety = episodeNet({
    episode: tween, current: () => liveTweens.get(el) === tween,
    budgetMs: motionMs(totalMs) + SAFETY_SLACK_MS, ceilingMs: motionCeilingMs(totalMs) + EPISODE_NET_CEILING_MS,
    what: 'surfaceMotionDirector: a beat\'s safety', finish,
  });
}

// ── the enter hook ──────────────────────────────────────────────────────────

/**
 * Vue `@enter` for a migrated band surface. Resolves the entry kind:
 *  - a fresh departure capture linking to this surface → PHASE continuation
 *    (+ anchor FLIPs);
 *  - a fresh wheel origin → directional entry from the chosen slot;
 *  - the quick wheel itself → the mechanical wheel-open;
 *  - otherwise → the standard open rise.
 */
export function surfaceEnterHook(el: Element, done: () => void): void {
  const id = surfaceIdOf(el);
  if (id === undefined || typeof window === 'undefined') {
    done();
    return;
  }
  // The reveal's headless variant renders nothing (the fullscreen dialog owns
  // the presentation) and the drawn variant is choreographed by its own draw
  // cinematic (deal-in slots, bonus veils) — the band motion must not touch
  // their opacity. They still own the shade (drawn) or not (headless).
  const variant = (el as HTMLElement).dataset?.motionVariant;
  // A pick-bridge re-show (v-show flip back) is NOT an entrance — the
  // re-shown surface must cover the section switch in the same frame, and it
  // restores exactly the SHADE OWNERSHIP it held when it was hidden (recorded
  // per ELEMENT by the leave, so two live instances of one surface kind can
  // never trade claims). Unconditionally re-adding here is how the nested
  // repeat selector shipped a permanent dim: the ORIGIN card-actions instance
  // had lawfully surrendered its shade to its hydro step (`yieldedToStep`),
  // the v-show round trip re-acquired it on the way back, and the yield
  // watcher — true on both sides — never fired to give it up again.
  const pickReturn = (el as HTMLElement).dataset?.motionPickHidden === '1';
  if (pickReturn) {
    delete (el as HTMLElement).dataset.motionPickHidden;
    if ((el as HTMLElement).dataset.motionShadeHeld === '1' && mayAcquireShade(el, id)) {
      addShadeOwner(id);
    }
    delete (el as HTMLElement).dataset.motionShadeHeld;
  } else if (mayAcquireShade(el, id)) {
    addShadeOwner(id);
  }
  if (isPickBridgeHidden() || pickReturn || variant === 'headless' || variant === 'drawn') {
    killLive(el);
    done();
    return;
  }
  const panel = panelOf(el);
  if (panel === undefined) {
    done();
    return;
  }
  // THE CURSOR ARRIVES AFTER THE ENTRANCE (TR58 — `cursorArrival.gateCursorDuringEntry`): the surface's default focus
  // stands at rest while the frame materializes and arrives one painted frame after it — never a ring revealed WITH the
  // frame. Every entrance below finishes through this `done`.
  done = gateCursorDuringEntry(el as HTMLElement, done);
  // THE ENTRANCE MUST HEAL EVERYTHING THE DEPARTURE POSED. The leave moves
  // EVERY panel under the root as one (`panelsOf` — a departing centre carries
  // its open composer with it, whose own transition never fires); the entrance
  // animates only the OUTERMOST one, so a nested panel would keep the leave's
  // `opacity: 0` for the rest of the surface's life — frame back, content gone.
  // A leave and an enter must clear the same set, or the pair is not reversible.
  const nested = panelsOf(el).slice(1);
  if (nested.length > 0) {
    gsap.set(nested, {clearProps: 'transform,opacity,visibility'});
  }
  // …AND THE SAME RULE FOR ANCHORS. A leave that hands its card to an
  // incoming FLIP BLANKS its own copy (`opacity: 0`) so the travelling card is
  // never double — which is free for a surface that then unmounts, and a
  // permanent hole in one hidden by `v-show`. The action workspace is exactly
  // that: it waits, mounted, under a card's Hydronetwork step, so on the walk
  // back its hero slot came up EMPTY and stayed empty for the rest of the
  // game. Heal here, before the FLIP re-poses whatever it claims.
  const anchors = el.querySelectorAll<HTMLElement>('[data-motion-anchor]');
  if (anchors.length > 0) {
    gsap.set(anchors, {clearProps: 'opacity'});
  }
  const reduced = consoleReducedMotionActive();
  const departure = takeSurfaceDeparture(id);
  if (departure !== undefined) {
    // The claim: the outgoing copy goes now, so the card lives on this side only.
    blankDepartedAnchors(el);
  }
  const wheelOrigin = id === 'quick' ? undefined : takeWheelOrigin();
  const kind = departure !== undefined ? 'phase' :
    id === 'quick' ? 'wheel-open' :
      wheelOrigin !== undefined ? 'wheel-handoff' : 'open';

  if (reduced) {
    // Reduced motion: no travel — a short functional fade only.
    guarded(el, 160, done, (finish) => {
      gsap.set(panel, {clearProps: 'transform,opacity,visibility'});
      return gsap.fromTo(panel, {autoAlpha: 0}, {autoAlpha: 1, duration: 0.12, ease: 'power1.out', onComplete: finish});
    });
    return;
  }

  // ── ONE DECISION GIVES WAY TO THE NEXT (PL-384 — `promptHandoffModel.ts`) ─────────────────────────────────
  // A prompt-family plate entering while another one has JUST let go is the next decision of the same moment
  // (one response answers one prompt and raises the next): it waits out the release's last beat, materializes
  // from a hair further back and composes its head and blocks in reading order — never the cross-fade of two
  // look-alike plates. Still no travel: a workspace frame never moves.
  if (isPromptSurface(id) && kind === 'open') {
    const delay = promptHandoffDelayNow();
    if (delay !== undefined) {
      guarded(el, delay + promptArrivalSpanMs(PROMPT_COMPOSE_MAX) + 120, done, (finish) => {
        const tl = gsap.timeline({onComplete: finish});
        playPromptArrive(tl, panel, s(delay));
        return tl;
      });
      return;
    }
  }

  // ── THE WORKSPACE FAMILY MATERIALIZES IN PLACE ───────────────────────────
  // A workspace surface (the `con-ws` marker: everything docked right of the
  // player rail between the two bars) is a FRAME the player learns the
  // position of — every one of them shares the same box. So its entrance may
  // never TRAVEL: a directional push (the wheel handoff's impulse, the
  // default rise) made the frame land a few px off its final geometry and
  // snap, which reads as a layout jump rather than motion. The whole family
  // therefore composes with opacity + a hair of scale ONLY, from its own
  // centre — the position is right on the first painted frame.
  // Two deliberate exemptions: a PHASE swap (one surface becoming the next —
  // its FLIP is the whole point) and the command WHEEL, whose cross assembles
  // from its own hub without the frame ever moving.
  if (isWorkspaceSurface(el) && kind !== 'phase' && id !== 'quick') {
    // The colonies' content phrase (islands → planets → rail) outlives the
    // panel materialize — give its guard timer the room.
    guarded(el, OPEN_MS + (id === 'section' ? 1200 : 320), done, (finish) => {
      const tl = gsap.timeline({onComplete: finish});
      tl.fromTo(panel,
        {autoAlpha: 0, scale: 0.988, transformOrigin: '50% 50%'},
        {autoAlpha: 1, scale: 1, duration: s(OPEN_MS), ease: 'expo.out', clearProps: 'transform,opacity,visibility'}, 0);
      // The surface's own dim (the info workspace opens over arbitrary band
      // surfaces and carries one) fades with the frame, never after it.
      const backdrop = el.querySelector<HTMLElement>('.con-info__backdrop, .con-sheet__backdrop, .con-played__backdrop');
      if (backdrop !== null) {
        tl.fromTo(backdrop, {opacity: 0}, {opacity: 1, duration: s(200), ease: 'power1.out', clearProps: 'opacity'}, 0);
      }
      contentCascade(id, el, tl, s(40));
      // The wheel's pressed symbol ECHOES on the destination (a local
      // materialize — nothing travels), the one handoff cue kept here.
      // ⚠ The echo target is the surface's PERMANENT identity emblem, and the
      // surface lives a whole flow after this one-shot — so the echo must be
      // UNSTRANDABLE. The old fromTo(autoAlpha: 0) applied its from-state at
      // BUILD (immediateRender), and a timeline killed before the tween's cue
      // never fires onInterrupt on the unstarted child: the emblem stayed at
      // inline opacity 0 for the workspace's whole life («the lightning is
      // just gone»). Now: (1) every enter first HEALS any stale inline state;
      // (2) the echo is scale-only (opacity is never touched — NORTH STAR:
      // the identity symbol never blinks) with immediateRender: false, so an
      // early kill leaves NOTHING behind.
      const echo = kind === 'wheel-handoff' ? takeWheelEcho() : undefined;
      const echoEl = echo !== undefined ?
        el.querySelector<HTMLElement>(`[data-wheel-anchor="${echo}"]`) : null;
      if (echoEl !== null) {
        gsap.set(echoEl, {clearProps: 'transform,opacity,visibility'});
        tl.fromTo(echoEl,
          {scale: 0.8, transformOrigin: '50% 50%'},
          {
            scale: 1, duration: s(160), ease: 'power2.out', immediateRender: false, clearProps: 'transform',
            onInterrupt: () => gsap.set(echoEl, {clearProps: 'transform'}),
          }, s(90));
      }
      return tl;
    });
    return;
  }

  // (The generic bottom sheet's authored rise-from-the-bar is retired: the
  // sheet is a WORKSPACE surface now and shares the family's materialize —
  // one entrance language for every screen docked beside the rail.)

  // THE INFORMATION WORKSPACE (Y): the frame UNFOLDS from the left rail's
  // seam — the workspace reads as the rail's own detail surface extending
  // rightward, never a modal landing on top of the game. The OWN dim (the
  // workspace opens over arbitrary band surfaces) fades in with it instead
  // of popping, and the content composes left→right (contentCascade).
  if (id === 'info-mode') {
    const backdrop = el.querySelector<HTMLElement>('.con-info__backdrop');
    guarded(el, OPEN_MS + 360, done, (finish) => {
      const tl = gsap.timeline({onComplete: finish});
      if (backdrop !== null) {
        tl.fromTo(backdrop, {opacity: 0}, {opacity: 1, duration: s(200), ease: 'power1.out', clearProps: 'opacity'}, 0);
      }
      tl.fromTo(panel,
        {autoAlpha: 0, x: -20 * conUiScale(), scale: 0.992, transformOrigin: '0% 38%'},
        {autoAlpha: 1, x: 0, scale: 1, duration: s(OPEN_MS), ease: 'expo.out', clearProps: 'transform,opacity,visibility'}, s(20));
      contentCascade(id, el, tl, s(60));
      return tl;
    });
    return;
  }

  switch (kind) {
  case 'phase':
    enterPhase(el, panel, departure as SurfaceDeparture, done);
    return;
  case 'wheel-open':
    guarded(el, WHEEL_IN_MS + 160, done, (finish) => {
      const tl = gsap.timeline({onComplete: finish});
      tl.fromTo(panel,
        {autoAlpha: 0, scale: 0.96, transformOrigin: '50% 58%'},
        {autoAlpha: 1, scale: 1, duration: s(WHEEL_IN_MS), ease: 'expo.out', clearProps: 'transform,opacity,visibility'}, 0);
      // The cross ASSEMBLES from its hub: the centre slot pops first, the
      // four arms slide out into their places (each from the centre's
      // direction), the key caps print on last. Transform/opacity only,
      // fully input-transparent — a press mid-assembly lands normally.
      const u = conUiScale();
      const centre = el.querySelector<HTMLElement>('.con-quick__slot--center');
      if (centre !== null) {
        tl.fromTo(centre,
          {scale: 0.9, opacity: 0},
          {scale: 1, opacity: 1, duration: s(120), ease: 'back.out(1.5)', clearProps: 'transform,opacity'}, 0);
      }
      const arms: ReadonlyArray<readonly [string, number, number]> = [
        ['up', 0, 12], ['down', 0, -12], ['left', 12, 0], ['right', -12, 0],
      ];
      arms.forEach(([slot, dx, dy], i) => {
        const armEl = el.querySelector<HTMLElement>(`.con-quick__slot--${slot}`);
        if (armEl !== null) {
          tl.fromTo(armEl,
            {x: dx * u, y: dy * u, opacity: 0},
            {x: 0, y: 0, opacity: 1, duration: s(130), ease: 'expo.out', clearProps: 'transform,opacity'},
            s(25) + i * WHEEL_SLOT_STAGGER_S);
        }
      });
      const keys = el.querySelectorAll<HTMLElement>('.con-quick__slot-key');
      if (keys.length > 0) {
        tl.fromTo(keys,
          {opacity: 0},
          {opacity: 1, duration: s(90), ease: 'power1.out', clearProps: 'opacity'}, s(70));
      }
      return tl;
    });
    return;
  case 'wheel-handoff': {
    // CONTEXT REVEAL: the surface forms IN PARALLEL with the wheel's depth
    // collapse, rising from the chosen slot's direction — the commit's
    // impulse carries into the next screen (a small directional bias, never
    // a slide). The destination's own emblem ECHOES the pressed symbol a
    // beat into the reveal (a local materialize — nothing travels), and the
    // surface's CONTENT composes in its own short cascade (contentCascade).
    const origin = wheelOrigin as {x: number, y: number};
    const echo = takeWheelEcho();
    const echoEl = echo !== undefined ?
      el.querySelector<HTMLElement>(`[data-wheel-anchor="${echo}"]`) : null;
    guarded(el, OPEN_MS + 320, done, (finish) => {
      const tl = gsap.timeline({onComplete: finish});
      if (id === 'std-projects') {
        // The Standard-Projects screen is the wheel's own centre unfolding —
        // a firmer geometric expansion from the hub (lighter than the
        // full-screen workspace reveals by design).
        tl.fromTo(panel,
          {autoAlpha: 0, scale: 0.955, transformOrigin: '50% 46%'},
          {autoAlpha: 1, scale: 1, duration: s(OPEN_MS), ease: 'expo.out', clearProps: 'transform,opacity,visibility'}, 0);
      } else {
        const rect = panel.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = origin.x - cx;
        const dy = origin.y - cy;
        const len = Math.max(1, Math.hypot(dx, dy));
        const push = Math.min(18 * conUiScale(), len * 0.08);
        tl.fromTo(panel,
          {autoAlpha: 0, x: (dx / len) * push, y: (dy / len) * push, scale: 0.985, transformOrigin: '50% 50%'},
          {autoAlpha: 1, x: 0, y: 0, scale: 1, duration: s(OPEN_MS), ease: 'expo.out', clearProps: 'transform,opacity,visibility'}, 0);
      }
      contentCascade(id, el, tl, s(40));
      if (echoEl !== null) {
        // Same unstrandable echo as the workspace branch above: heal first,
        // then a scale-only pop that never touches the emblem's opacity.
        gsap.set(echoEl, {clearProps: 'transform,opacity,visibility'});
        tl.fromTo(echoEl,
          {scale: 0.8, transformOrigin: '50% 50%'},
          {
            scale: 1, duration: s(160), ease: 'power2.out', immediateRender: false, clearProps: 'transform',
            onInterrupt: () => gsap.set(echoEl, {clearProps: 'transform'}),
          }, s(90));
      }
      return tl;
    });
    return;
  }
  default:
    guarded(el, OPEN_MS + 320, done, (finish) => {
      const tl = gsap.timeline({onComplete: finish});
      tl.fromTo(panel,
        {autoAlpha: 0, y: 14 * conUiScale(), scale: 0.986, transformOrigin: '50% 62%'},
        {autoAlpha: 1, y: 0, scale: 1, duration: s(OPEN_MS), ease: 'expo.out', clearProps: 'transform,opacity,visibility'}, 0);
      contentCascade(id, el, tl, s(40));
      return tl;
    });
  }
}

/**
 * The per-surface CONTENT CASCADE of a fresh reveal: the shell/chrome leads
 * (the base panel tween), then the surface's own large content composes in a
 * short stagger — the premium "the context forms" beat. Selector-driven and
 * capped (a miss is a silent no-op; a long list animates only its first
 * rows), transform/opacity only. `fromTo` immediateRender hides the
 * cascading elements from the first frame — no flash before their cue.
 */
function contentCascade(id: SurfaceMotionId, el: Element, tl: gsap.core.Timeline, at: number): void {
  const u = conUiScale();
  if (isPromptSurface(id)) {
    // THE PROMPT FAMILY composes in reading order — category · the ask · why · the blocks — the same cascade a
    // handoff plays (PL-384), so a decision always arrives as a question to read from the top, never as a block.
    const panel = panelOf(el);
    const items = panel === undefined ? [] : promptComposeItems(panel);
    if (items.length > 0) {
      tl.fromTo(items,
        {y: 6 * u, opacity: 0},
        {
          y: 0, opacity: 1, duration: s(PROMPT_COMPOSE_MS), ease: 'power3.out',
          stagger: s(PROMPT_COMPOSE_STEP_MS), clearProps: 'transform,opacity',
        }, at + s(Math.max(0, PROMPT_COMPOSE_AT_MS - 40)));
    }
    return;
  }
  if (id === 'info-mode') {
    // The dossier composes FROM the rail seam: the crumb header first, then
    // the zones spread left→right, the heroes' tier before the plates' (ONE
    // layout for every participant — TR60). Selector misses are silent no-ops
    // (detail screens re-open with their own layout).
    const head = el.querySelector<HTMLElement>('.con-info__head');
    const cols = [...el.querySelectorAll<HTMLElement>('.con-dossier__zone')].slice(0, 8);
    if (head !== null) {
      tl.fromTo(head,
        {y: -6 * u, opacity: 0},
        {y: 0, opacity: 1, duration: s(150), ease: 'power2.out', clearProps: 'transform,opacity'}, at);
    }
    if (cols.length > 0) {
      tl.fromTo(cols,
        {x: -12 * u, opacity: 0},
        {x: 0, opacity: 1, duration: s(180), ease: 'power2.out', stagger: 0.035, clearProps: 'transform,opacity'}, at + s(30));
    }
    return;
  }
  if (id === 'std-projects') {
    const rows = [...el.querySelectorAll<HTMLElement>('.con-stdp__card')].slice(0, 10);
    if (rows.length > 0) {
      // A row composes to ITS OWN resting opacity (an unavailable project rests at .62 — `--off`), never to 1, and the
      // cursor's CSS opacity transition on the row is off for the cascade: the two used to FIGHT — the transition chased
      // GSAP's inline value a beat behind, so a row dipped, overshot past its rest and then dimmed back (the owner's
      // «плитки мигают при открытии», 2026-11-01: .62 → .46 → .85 → .62). Read before the from-state is written.
      const rest = rows.map((row) => {
        const o = Number.parseFloat(window.getComputedStyle(row).opacity);
        return Number.isFinite(o) ? o : 1;
      });
      gsap.set(rows, {transition: 'none'});
      tl.fromTo(rows,
        {y: 8 * u, opacity: 0},
        {
          y: 0, opacity: (i: number) => rest[i] ?? 1, duration: s(150), ease: 'power2.out', stagger: 0.014,
          clearProps: 'transform,opacity,transition',
          onInterrupt: () => gsap.set(rows, {clearProps: 'transform,opacity,transition'}),
        }, at);
    }
    return;
  }
  if (id === 'card-actions') {
    // Filters settle from above, the dossier column slides in from its
    // flank, the action groups compose upward — three planes, one rhythm.
    const filters = el.querySelector<HTMLElement>('.con-cardactions__filters');
    const detail = el.querySelector<HTMLElement>('.con-cardactions__detail');
    const groups = [...el.querySelectorAll<HTMLElement>('.con-cardactions__group')].slice(0, 8);
    if (filters !== null) {
      tl.fromTo(filters,
        {y: -6 * u, opacity: 0},
        {y: 0, opacity: 1, duration: s(140), ease: 'power2.out', clearProps: 'transform,opacity'}, at);
    }
    if (detail !== null) {
      tl.fromTo(detail,
        {x: -10 * u, opacity: 0},
        {x: 0, opacity: 1, duration: s(170), ease: 'power2.out', clearProps: 'transform,opacity'}, at + s(30));
    }
    if (groups.length > 0) {
      tl.fromTo(groups,
        {y: 10 * u, opacity: 0},
        {y: 0, opacity: 1, duration: s(160), ease: 'power2.out', stagger: 0.016, clearProps: 'transform,opacity'}, at + s(50));
    }
    return;
  }
  if (id === 'section') {
    // The COLONY WORKSPACE speaks its OWN entry phrase, shared verbatim with
    // its embedded-step door (consoleColonyFocusMotion.colonyEntryCascade):
    // the fleet dock settles from above, the colony ISLANDS surface in
    // reading order with their planets arriving a beat later, the compact
    // status rail seats last. The strategic context assembles, never pops.
    // ⚠ `el` IS `.con-colonies` here (the section root carries the motion
    // marker) — the old `el.querySelector('.con-colonies')` guard matched
    // descendants only, so this whole branch was silently dead and the
    // workspace arrived as a bare panel fade («колонии просто появляются»).
    const colonies = el instanceof HTMLElement && el.classList.contains('con-colonies') ?
      el : el.querySelector<HTMLElement>('.con-colonies');
    if (colonies === null) {
      return; // the hydro section — panel materialize only
    }
    const fleet = el.querySelector<HTMLElement>('.con-colonies__fleetbar');
    if (fleet !== null) {
      tl.fromTo(fleet,
        {y: -6 * u, opacity: 0},
        {y: 0, opacity: 1, duration: s(150), ease: 'power2.out', clearProps: 'transform,opacity'}, at);
    }
    colonyEntryCascade(tl, colonies, at + s(40));
  }
}

/**
 * PHASE continuation: the panel enters as the next stage of the SAME scene —
 * a soft directional recompose from the outgoing panel's centre — while every
 * shared anchor FLIPs from its captured rect into its new home (the source
 * card travels; the eye keeps its object).
 */
function enterPhase(el: Element, panel: HTMLElement, dep: SurfaceDeparture, done: () => void): void {
  // THE CARRIED OBJECTS, decided BEFORE anything is posed — the panel's own
  // entrance depends on whether one exists.
  const carried = Array.from(el.querySelectorAll<HTMLElement>('[data-motion-anchor]'))
    .map((node) => ({node, from: dep.anchors.get(node.dataset.motionAnchor ?? '')}))
    .filter((c): c is {node: HTMLElement, from: CapturedRect} => c.from !== undefined);

  guarded(el, PHASE_ANCHOR_MS + 240, done, (finish) => {
    const tl = gsap.timeline({onComplete: finish});
    const rect = panel.getBoundingClientRect();
    let dx = 0;
    let dy = 0;
    if (dep.panel !== undefined) {
      dx = (dep.panel.left + dep.panel.width / 2) - (rect.left + rect.width / 2);
      dy = (dep.panel.top + dep.panel.height / 2) - (rect.top + rect.height / 2);
    }
    const cap = 26 * conUiScale();
    const clamp = (v: number) => Math.max(-cap, Math.min(cap, v * 0.16));
    // ⚠️ A SCENE THAT CARRIES AN OBJECT MAY NOT MOVE UNDER IT. The panel's
    // directional recompose is a `scale` + `translate` on the very ancestor the
    // anchor is measured inside, so its rect during the entrance is not the
    // rect it will rest at — the FLIP then aims at a moving, shrunken target
    // and the card reads as «something growing over on the left» instead of
    // the object the player was just holding. When something is carried the
    // scene MATERIALISES in place instead; the travel the eye follows is the
    // card's, and there is only one of it.
    tl.fromTo(panel,
      carried.length > 0 ?
        {autoAlpha: 0} :
        {autoAlpha: 0, x: clamp(dx), y: clamp(dy), scale: 0.99, transformOrigin: '50% 50%'},
      {autoAlpha: 1, x: 0, y: 0, scale: 1, duration: s(PHASE_MS), ease: 'power3.out', clearProps: 'transform,opacity,visibility'}, 0);

    if (carried.length === 0) {
      endAnchorCarry();
      return tl;
    }
    runAnchorCarry(el, carried);
    return tl;
  });
}

/**
 * THE CARRY — pin the carried objects to their DEPARTURE rect on the first
 * frame, and only START TRAVELLING once the destination has settled.
 *
 * A destination fires its `@enter` with the surface in the DOM but not yet
 * laid out by its own machinery (a screen that seats a scene layer, publishes
 * a zone and re-fits a rail settles over several frames), so the rect the
 * object will come to REST at is not knowable yet. Its DEPARTURE rect is — the
 * capture recorded it — and pinning to that needs no such knowledge: the delta
 * is re-derived against whatever box the element currently has, so the PAINTED
 * position stays `from` on every frame of the settle, however far the layout
 * moves underneath. What the settle decides is when the travel may BEGIN, not
 * where the object stands until then.
 *
 * The old code held the object INVISIBLE for that whole gap, and the outgoing
 * copy was already blanked — so the card the player was holding vanished for a
 * beat and then re-appeared mid-flight, reading as a new card arriving rather
 * than as the one they had.
 */
function runAnchorCarry(el: Element, carried: ReadonlyArray<{node: HTMLElement, from: CapturedRect}>): void {
  const pin = (node: HTMLElement, from: CapturedRect): boolean => {
    const to = restingBoxOf(node);
    const scale = to.width < 10 ? NaN : from.width / to.width;
    if (!isFinite(scale) || scale <= 0) {
      return false;
    }
    // ZOOM COMPENSATION: card slots live inside CSS `zoom:` contexts, which
    // rescale a child's transform pixels — viewport-px deltas must be divided
    // by the effective zoom (visual width / layout width) or the card
    // undershoots.
    const effZoom = node.offsetWidth > 0 ? to.width / node.offsetWidth : 1;
    gsap.set(node, {
      x: (from.left - to.left) / effZoom, y: (from.top - to.top) / effZoom, scale,
      transformOrigin: 'top left', autoAlpha: 1,
    });
    return true;
  };
  const flying: Array<{node: HTMLElement, from: CapturedRect}> = [];
  for (const c of carried) {
    // `mounted()`'s hold (`holdCarriedAnchors`) blanks an arriving anchor so it
    // cannot paint at a home it is about to leave; the pin is what releases it,
    // and the marker keeps a LATE mount hook from re-hiding an object that is
    // already standing in its travel.
    c.node.dataset.motionCarried = '1';
    if (pin(c.node, c.from)) {
      flying.push(c);
    } else {
      delete c.node.dataset.motionCarried;
      gsap.set(c.node, {clearProps: 'transform,opacity,visibility'});
    }
  }
  if (flying.length === 0) {
    endAnchorCarry();
    return;
  }
  settledRects(flying.map((c) => c.node), () => {
    let owed = flying.length;
    // The pose the receiving surface holds for this carry drops when the LAST
    // object is home — on completion AND on a kill, or a killed tween would
    // leave a screen posed for a travel that is over.
    const settle = () => {
      owed--;
      if (owed <= 0) {
        endAnchorCarry();
      }
    };
    for (const {node, from} of flying) {
      delete node.dataset.motionCarried;
      // Re-pinned against the SETTLED box: the paint does not move, only the
      // delta the travel is measured from.
      if (!el.isConnected || !pin(node, from)) {
        gsap.set(node, {clearProps: 'transform,opacity,visibility'});
        settle();
        continue;
      }
      // `overwrite` — the arriving surface may run its OWN entry cascade over
      // the same element. Two un-owned tweens on one transform leave whichever
      // finishes first in charge of the final frame, which is how a travelling
      // card ended up wearing a stale translate for the rest of its life.
      gsap.to(node, {
        x: 0, y: 0, scale: 1, duration: s(PHASE_ANCHOR_MS), ease: 'power3.inOut',
        overwrite: 'auto', clearProps: 'transform,opacity,visibility',
        onComplete: settle, onInterrupt: settle,
      });
    }
  });
}

/**
 * BRING THE CARRIED OBJECTS HOME INTO A SURFACE THAT NEVER LEFT.
 *
 * The walk INTO a step and the walk back out are the same phrase, but only one
 * of them has a Vue transition to hang on: the host workspace does not unmount
 * while its step owns the screen — it YIELDS (its body dissolves, its header
 * stays), so on the way back there is no `@enter` and `enterPhase` can never
 * run. Without this the card simply faded back into its hero slot while a
 * second copy dissolved somewhere else on screen: two objects for one card,
 * which is exactly what the entry stopped doing.
 *
 * Returns whether a carry actually started, so the caller can pose (or not).
 */
export function carryAnchorsHome(root: Element | null | undefined, id: SurfaceMotionId): boolean {
  if (root === null || root === undefined || typeof window === 'undefined') {
    return false;
  }
  const dep = takeSurfaceDeparture(id);
  if (dep === undefined) {
    return false;
  }
  blankDepartedAnchors(root);
  const carried = Array.from(root.querySelectorAll<HTMLElement>('[data-motion-anchor]'))
    .map((node) => ({node, from: dep.anchors.get(node.dataset.motionAnchor ?? '')}))
    .filter((c): c is {node: HTMLElement, from: CapturedRect} => c.from !== undefined);
  if (carried.length === 0) {
    endAnchorCarry();
    return false;
  }
  runAnchorCarry(root, carried);
  return true;
}

/**
 * THE BOX AN ELEMENT WOULD OCCUPY WITHOUT ITS OWN PIN.
 *
 * A pinned carried object is HELD at its departure rect, so its client rect is
 * a CONSTANT that says nothing about the layout underneath it — measuring it
 * would report «settled» on the second frame every time, which is exactly the
 * knowledge the settle exists to wait for. The inline transform is suspended
 * for the read and restored in the SAME task, so no frame can paint without
 * it (and GSAP's own cache is untouched: the string goes back byte-identical).
 */
function restingBoxOf(node: HTMLElement): DOMRect {
  const held = node.style.transform;
  if (held === '' || held === 'none') {
    return node.getBoundingClientRect();
  }
  node.style.transform = 'none';
  const rect = node.getBoundingClientRect();
  node.style.transform = held;
  return rect;
}

/** How many looks the carry gives its destination to stand still before it travels anyway (the bound of the wait). */
const CARRY_SETTLE_LOOKS = 12;

/**
 * `done` ONCE `nodes` HAVE STOPPED MOVING.
 *
 * Two agreeing looks, bounded — the project's own settle rule (`stableRects` — a box standing still, one wait of the
 * kernel), and the only honest way to time a FLIP against a surface that lays ITSELF out after mounting. Each box is
 * read without its own pin (`restingBoxOf`), and a side of 9 px or fewer is no box yet. Falls through on the bound, so a
 * target that never settles degrades to a slightly-early travel rather than to no travel at all. The wait is a row of
 * the game screen's scope (the session's — a module with no run of its own): a screen that leaves ends it, and nothing
 * travels on it (the carry's own pose is the session's release — `surfaceMotionState.endAnchorCarry`).
 */
function settledRects(nodes: ReadonlyArray<HTMLElement>, done: () => void): void {
  const owner = consoleSessionScope();
  void stableRects(owner, 'the carried objects\' destination stands still', () => nodes.map((n) => restingBoxOf(n)), {
    minPx: 9, looks: CARRY_SETTLE_LOOKS,
  }).then(() => {
    // Stood still, or its bound came (the travel goes from wherever the box is) — never for a screen that left.
    if (owner.ended === undefined) {
      done();
    }
  });
}

// ── the wheel's COMMIT PIN ──────────────────────────────────────────────────

/**
 * PIN THE QUICK WHEEL TO THE BOX IT WAS CHOSEN IN.
 *
 * Called at the COMMIT, in the same pre-flush breath as `markWheelHandoff`
 * captures the slot's centre — and for exactly the same reason: everything
 * this reads is about to stop being true.
 *
 * The wheel is a BAND surface, so its four insets ARE the central opening's
 * live geometry (`--con-stage-*`, plus the shell's `.con-root--rail-replaced`
 * policy). And the very press that dismisses it is what opens the workspace
 * that takes the strategy rail's zone — a SHEET screen raises the policy class
 * (`.con-stage-right()` — `right: 0`), a SECTION workspace `v-show`s the rail away so the
 * geometry mirror measures 0×0 and publishes the collapsed inset. Both land in
 * the SAME Vue flush as the wheel's leave, so the departing cross re-solves in
 * the now-wider opening and slides half a rail sideways on the first painted
 * frame of its own recession: a one-frame twitch precisely where the grammar
 * promises «the assembly hands its depth to the incoming context».
 *
 * The fix is the box, not the timing: the four inset properties the band mixin
 * owns are re-declared inline at their used pixel values, so the leaving wheel
 * cannot follow the tokens any more. Nothing else is touched — same z, same
 * flex centring, same exit timeline; the wheel simply plays it where the player
 * pressed it. `surfaceLeaveCancelledHook` clears the pin, so a re-opened wheel
 * is centred by the live opening again.
 *
 * ⚠️ WHY NOT IN THE LEAVE HOOK. That hook runs mid-patch, and both
 * `getBoundingClientRect` and `getComputedStyle` flush style there — by then
 * the policy class is already on `.con-root`, so the "live" box it would read
 * is the moved one. The honest capture point is BEFORE the state change, which
 * is why this is a commit-time call and not another branch of the leave.
 *
 * ⚠️ AND NOT A CONSTANT RIGHT EDGE ON `.con-quick` EITHER (the `right: 0` trick
 * `.con-ws-stage-sides()` uses for screens): the wheel legitimately centres in
 * whatever opening it was OPENED in — including the wider one it gets during a
 * placement, where the context dossier already holds the rail's zone. Welding
 * its resting edge would move the cross in that state to fix a transition.
 */
export function pinQuickWheelBox(): void {
  if (typeof document === 'undefined') {
    return;
  }
  const el = document.querySelector<HTMLElement>('.con-quick');
  if (el === null) {
    return;
  }
  const cs = getComputedStyle(el);
  // A positioned box resolves its insets to used pixels — re-declaring them is
  // a byte-for-byte freeze of the SAME box (no border/box-sizing arithmetic,
  // which a width/height freeze would have to get right).
  if (cs.left === 'auto' || cs.right === 'auto') {
    return; // not the band geometry we know how to pin — leave it alone
  }
  gsap.set(el, {left: cs.left, right: cs.right, top: cs.top, bottom: cs.bottom});
}

// ── the leave hook ──────────────────────────────────────────────────────────

/**
 * Vue `@leave` for a migrated band surface. The wheel's leave distinguishes
 * a plain dismiss from a slot handoff (the chosen slot flashes its impulse);
 * every other surface departs with a short, confident drop. The shade owner
 * releases IMMEDIATELY (the shade's own CSS fade runs in parallel — or holds,
 * when the next owner registered in the same flush).
 */
/**
 * THE LEAVE OF A BAND SURFACE (Vue `@leave`).
 *
 * THE LEAVE'S MARK LIVES EXACTLY AS LONG AS THE LEAVE (`data-motion-leaving` — «answers no pointer», and what a
 * foreign landing waits out: `consoleRemotePlacement.awaitSurfacesLeft`). It was written «the node is gone with the
 * leave, so the mark never needs clearing» — true of a `v-if`, false of every surface that leaves by `v-show` (a
 * collapsed workspace, a section that steps aside): the node STAYS, hidden, and kept the mark for good. Every landing
 * after it then waited its whole ceiling for a surface that had left long ago, and said so (CI finding #80 — the
 * freeze gate's seed of the day, 2026-11-21: `wait-graph/ceiling/remote-placement:surface-leave`); and a surface
 * shown again without a leave-cancel came back deaf to the pointer. So the mark is taken off where the leave ENDS —
 * whichever way it ends, each of them is this `done` — and the cancel hook keeps its own.
 */
export function surfaceLeaveHook(el: Element, done: () => void): void {
  // A SURFACE LEAVES AFTER ITS TOKENS (`leaveAfterTokens` — CI #146): whichever verb took its frame off, a token still
  // born on / landing on it keeps it where it stood, inert, and the ordinary leave plays after the last one.
  leaveAfterTokens(el, surfaceIdOf(el) === 'section', () => {
    // THE LEAVE OWNS ITS PANELS (`tweenOwnership.ts`): every leave below writes its panels frame by frame, and a
    // panel that carries a state's transition of opacity (the reveal's card under the bonus veil — 240 ms) trailed
    // the leave and was hidden mid-way at its end. Given back where the leave ends — or is cancelled.
    const release = ownLeave(el, panelsOf(el));
    playSurfaceLeave(el, () => {
      release();
      if (el instanceof HTMLElement) {
        delete el.dataset.motionLeaving;
      }
      done();
    });
  });
}

/**
 * THE QUICK WHEEL'S LEAVE, said once (`leaveScore.ts` plays it) — base ms from the leave's start.
 *
 * A PICK — press → mechanical commit → depth collapse. The commit is the moment of отдача that replaced the arcade
 * icon flight: small, dense, layered — never a bounce, never a show.
 *  1 · MECHANICAL COMMIT: the armed body (held toward the player by its CSS state) drives IN — dense contact,
 *      immediate fixation; the icon lags a hair behind its shell: two masses, one mechanism.
 *  2 · DEPTH COLLAPSE: the neighbours lose their interactive layer first (a slight settle back, no drift); the chosen
 *      tile stays readable a few beats longer, then follows; and the whole assembly recedes ONE layer back — never a
 *      zoom, never a point-collapse: it hands its depth to the incoming context, which is already forming in parallel.
 * A DISMISS (B) — the cross lets go inward: the assembly in reverse, faster and softer (no celebratory beat, just a
 * clean release).
 */
function wheelLeaveScore(el: Element, panel: HTMLElement, chosen: string | undefined): LeaveScore {
  const u = conUiScale();
  const slots = [...el.querySelectorAll<HTMLElement>('.con-quick__slot')];
  if (chosen === undefined) {
    return [
      ...slots.map((slot): LeaveVoice => {
        const cls = slot.className;
        const dx = cls.includes('--left') ? 5 : cls.includes('--right') ? -5 : 0;
        const dy = cls.includes('--up') ? 5 : cls.includes('--down') ? -5 : 0;
        return {els: [slot], to: {x: dx * u, y: dy * u, opacity: 0}, at: 0, ms: 75};
      }),
      {els: [panel], to: {opacity: 0, scale: 0.975}, at: 15, ms: WHEEL_OUT_MS, origin: '50% 58%'},
    ];
  }
  const chosenEl = el.querySelector<HTMLElement>(`.con-quick__slot--${chosen}`);
  const body = chosenEl === null ? null : chosenEl.querySelector<HTMLElement>('.con-quick__slot-body');
  const icon = chosenEl === null ? null : chosenEl.querySelector<HTMLElement>('.con-quick__slot-icon');
  const one = (n: HTMLElement | null): Array<HTMLElement> => (n === null ? [] : [n]);
  return [
    {els: one(body), to: {y: 3 * u, scale: 0.982}, at: 0, ms: 60},
    {els: one(icon), to: {scale: 0.94}, at: 15, ms: 70},
    {els: slots.filter((slot) => slot !== chosenEl), to: {y: 2 * u, scale: 0.985, opacity: 0}, at: 50, ms: 85},
    {els: one(chosenEl), to: {opacity: 0, scale: 0.99}, at: 95, ms: 80},
    {els: [panel], to: {opacity: 0, y: 6 * u, scale: 0.972}, at: 70, ms: 110, origin: '50% 58%'},
  ];
}

function playSurfaceLeave(el: Element, done: () => void): void {
  const id = surfaceIdOf(el);
  if (id === undefined || typeof window === 'undefined') {
    done();
    return;
  }
  // Record the CURRENT ownership BEFORE releasing it: the pick-bridge flip
  // back restores exactly this — a surface that had already surrendered its
  // shade (a yielded host under a live step) must come back without one.
  const heldShade = surfaceMotionState.shadeOwners.includes(id);
  removeShadeOwner(id);
  const variant = (el as HTMLElement).dataset?.motionVariant;
  if (isPickBridgeHidden()) {
    // The pick bridge hides the surface via v-show — mark it so the flip
    // BACK is recognized as a re-show (instant), not a fresh entrance.
    (el as HTMLElement).dataset.motionPickHidden = '1';
    (el as HTMLElement).dataset.motionShadeHeld = heldShade ? '1' : '0';
    killLive(el);
    done();
    return;
  }
  if (variant === 'headless') {
    killLive(el);
    done();
    return;
  }
  // A LEAVING SURFACE ANSWERS NO POINTER for its whole leave (console.less § `data-motion-leaving`) — taken off where
  // the leave ends (`surfaceLeaveHook`); the pick-bridge re-show above returns BEFORE it is set.
  if (el instanceof HTMLElement) {
    el.dataset.motionLeaving = '1';
  }
  const panels = panelsOf(el);
  const panel = panels[0];
  if (panel === undefined) {
    done();
    return;
  }
  // A departing WORKSPACE SECTION (colonies / hydro) must leave the flex
  // flow BEFORE its exit plays: it shares `.con-main` with the re-appearing
  // board, and squeezing the board for the exit's lifetime made the planet
  // mount at half width (a tiny --board-scale), then JUMP to full size on
  // the unmount reflow — while the leaver itself flashed squeezed on the
  // right. FROZEN at its live rect (fixed, pointer-inert, above the board's
  // stacking level) the workspace dissolves OVER the planet, which owns its
  // full home from the FIRST frame — fitBoard keeps its stored scale and
  // never recomputes mid-exit. Applied synchronously in the leave hook (the
  // same pre-paint task as the board's v-show flip), so no squeezed frame
  // can ever paint. THE RECT is the one it had when the leave was DECIDED
  // (`leavingRectOf`): by this hook's turn the board's `v-show` may already
  // have put it back in the row — a Vapor `v-show` is a render effect in the
  // template's order, not the post-patch directive update it was — and a live
  // measure would freeze the leaver squeezed (`surfaceMotion/rowLeaveRect.ts`).
  if (id === 'section' && el instanceof HTMLElement) {
    const r = leavingRectOf(el);
    gsap.set(el, {
      position: 'fixed',
      left: r.left, top: r.top, width: r.width, height: r.height,
      margin: 0, zIndex: 5, pointerEvents: 'none',
    });
  }
  // An anchored FLIP has CLAIMED this surface's card (composer → reveal):
  // blank the departing anchors instantly so the travelling card exists on
  // the INCOMING side only — never a double image. Only a CLAIM blanks: a
  // capture nobody takes (a commit folding to the board) leaves its card to
  // dissolve WITH the surface, and a claim that lands after this leave has
  // started blanks the departed copy itself (`blankDepartedAnchors`).
  if (isAnchorHandoffClaimed()) {
    const anchors = el.querySelectorAll<HTMLElement>('[data-motion-anchor]');
    if (anchors.length > 0) {
      gsap.set(anchors, {opacity: 0});
    }
  }
  if (consoleReducedMotionActive()) {
    guarded(el, 140, done, (finish) => gsap.to(panels, {autoAlpha: 0, duration: 0.1, ease: 'power1.in', onComplete: finish}));
    return;
  }
  if (id === 'quick') {
    // THE WHEEL'S LEAVE IS A SCORE ON THE COMPOSITOR'S CLOCK (`leaveScore.ts`): the section a pick opens is mounted in
    // this very flush, and a timeline on GSAP's clock was over before the first frame after it — the wheel was taken
    // away whole (the Parliament's first mount: not one frame of the recede).
    const score = wheelLeaveScore(el, panel, takeWheelChosenSlot());
    guarded(el, leaveScoreMs(score) + 60, done, (finish) => playLeaveScore(score, finish));
    return;
  }
  // THE PLAYED TABLE dismiss: the workspace family's own leave, and its OWN dim (it stands in the opening over the
  // board with no shade owner) fades with the frame — the board re-emerges gradually, never in a backdrop pop.
  if (id === 'played') {
    const backdrop = el.querySelector<HTMLElement>('.con-played__backdrop');
    guarded(el, DISMISS_MS + 100, done, (finish) => {
      const tl = gsap.timeline({onComplete: finish});
      tl.to(panels, {
        autoAlpha: 0,
        y: 8 * conUiScale(),
        scale: 0.992,
        transformOrigin: '50% 60%',
        duration: s(DISMISS_MS),
        ease: 'power2.in',
      }, 0);
      if (backdrop !== null) {
        tl.to(backdrop, {opacity: 0, duration: s(DISMISS_MS + 60), ease: 'power1.in'}, 0);
      }
      return tl;
    });
    return;
  }
  // THE INFORMATION WORKSPACE dismiss: the frame returns INTO the rail seam
  // (the reverse of its unfold) and its OWN dim fades with it — the board
  // underneath re-emerges gradually, never in a backdrop pop.
  if (id === 'info-mode') {
    const backdrop = el.querySelector<HTMLElement>('.con-info__backdrop');
    guarded(el, DISMISS_MS + 100, done, (finish) => {
      const tl = gsap.timeline({onComplete: finish});
      tl.to(panels, {
        autoAlpha: 0,
        x: -14 * conUiScale(),
        scale: 0.994,
        transformOrigin: '0% 40%',
        duration: s(DISMISS_MS + 20),
        ease: 'power2.in',
      }, 0);
      if (backdrop !== null) {
        tl.to(backdrop, {opacity: 0, duration: s(DISMISS_MS + 60), ease: 'power1.in'}, 0);
      }
      return tl;
    });
    return;
  }
  if (id === 'section' && compositorLeaveSupported(panels)) {
    guarded(el, SECTION_OUT_MS, done, (finish) => sectionLeaveEpisode(panels, finish));
    return;
  }
  // A PROMPT plate lets go ON THE SPOT (PL-384) — and says so: a plate of the family entering in this beat is the
  // next decision, and it waits out the release's last frames instead of cross-fading over it.
  if (isPromptSurface(id)) {
    notePromptRelease();
    guarded(el, PROMPT_RELEASE_MS, done, (finish) => {
      const tl = gsap.timeline({onComplete: finish});
      playPromptRelease(tl, panels, 0);
      return tl;
    });
    return;
  }
  guarded(el, id === 'section' ? SECTION_OUT_MS : DISMISS_MS, done, (finish) => gsap.to(panels, {
    autoAlpha: 0,
    y: 8 * conUiScale(),
    scale: id === 'section' ? 0.988 : 0.992,
    transformOrigin: '50% 60%',
    duration: s(id === 'section' ? SECTION_OUT_MS :
      id === 'action-composer' || id === 'card-actions' ? HANDOFF_OUT_MS : DISMISS_MS),
    ease: 'power2.in',
    onComplete: finish,
  }));
}

/** Vue `@enter-cancelled` / `@leave-cancelled` — re-align the shade owner
 *  with the element's ACTUAL direction and drop the dead tween. */
export function surfaceEnterCancelledHook(el: Element): void {
  releaseEntryCursorGate(el as HTMLElement);
  const id = surfaceIdOf(el);
  killLive(el);
  if (id !== undefined) {
    removeShadeOwner(id);
  }
}

export function surfaceLeaveCancelledHook(el: Element): void {
  const id = surfaceIdOf(el);
  takeBackWaitingLeave(el);
  killLive(el);
  releaseLeave(el);
  // The surface STANDS again: it is no leaver any more — it answers the pointer, and a landing waiting for the
  // leaves to end (`consoleRemotePlacement.awaitSurfacesLeft`) does not wait for it.
  if (el instanceof HTMLElement) {
    delete el.dataset.motionLeaving;
  }
  // A cancelled section leave returns to the flow — drop the freeze; a
  // cancelled wheel leave (the player re-opened a selector mid-recession, so
  // Vue re-uses the very same element) drops its commit PIN and is centred by
  // the live opening again. Harmless for every other surface: none carries
  // these inline props.
  gsap.set(el, {clearProps: 'position,left,right,top,bottom,width,height,margin,zIndex,pointerEvents'});
  if (id !== undefined && mayAcquireShade(el, id)) {
    addShadeOwner(id);
  }
}

/** How long a surface brought back inside its own leave takes to stand whole again. */
const TAKEN_BACK_MS = 160;

/**
 * A LEAVE TAKEN BACK BY WHOEVER PLAYED IT. Vue cancels the leaves of its own transitions and enters the surface anew; a leave played by hand over a mounted
 * surface (the Parliament's: one instance through its whole leave) has nobody to do either, and its fade holds its last frame, at nothing, on a surface that
 * stands and owns the pad: whole sittings were played unseen (2027-01-02, four games of a real browser at 4K).
 *
 * So everything the leave wrote goes at once: the fade, the wait for the tokens, the frozen place, the deaf pointer, the pose an unfinished entrance had left. From
 * the strength it had faded to, the surface comes back in one short step. That step holds nothing at its end: cut, lost or never started, it leaves the surface seen.
 */
export function surfaceLeaveTakenBack(el: Element): void {
  const panels = panelsOf(el);
  const faded = panels.map((panel) => {
    const style = getComputedStyle(panel);
    return {opacity: Number(style.opacity), transform: style.transform};
  });
  surfaceLeaveCancelledHook(el);
  gsap.set(panels, {clearProps: 'transform,transformOrigin,opacity,visibility'});
  if (consoleReducedMotionActive()) {
    return;
  }
  panels.forEach((panel, i) => {
    const from = faded[i];
    if (from.opacity < 1 && typeof panel.animate === 'function') {
      panel.animate([{opacity: from.opacity, transform: from.transform === '' ? 'none' : from.transform}, {opacity: 1, transform: 'none'}],
        {duration: motionMs(TAKEN_BACK_MS), easing: MOTION_EASE.enter});
    }
  });
}
