/*
 * HAND STAGE MOTION — the PERSISTENT HERO transition between «КАРТЫ В РУКЕ»
 * and the Card Play level.
 *
 * THE GRAMMAR, and why it is this one. Three models have now been tried:
 *
 *  · a raw proxy FLIGHT read as a widget being transported, worse the further
 *    right the card sat;
 *  · the VIRTUAL CAMERA (transforming the whole grid) fixed the distance and
 *    broke everything else: a visible micro-jerk at the handoff (two render
 *    paths of one face never match to the pixel), a return that read as the
 *    whole scene zooming out, and a cost that grew with the hand;
 *  · the OCCLUSION BRIDGE hid the re-anchor under an opaque plane — and hid
 *    THE CARD with it. The player saw their card vanish and a different card
 *    appear elsewhere: a teleport wearing a premium surface.
 *
 * The correct primitive was in the codebase all along: the exit-layer
 * TRANSFER (`runCardTransfer`) — ONE FaceLite hero on the app-level flight
 * stage, spawned over the source in the same paint the source hides, flying a
 * FIXED duration whatever the distance (velocity adapts, never the clock),
 * landing only after the destination's rect has held STABLE across frames,
 * revealing the real card UNDER itself and fading above it. What it lacked was
 * everything AROUND the card, and that is what this module adds:
 *
 *  · a COMMIT LIFT on the hero the frame it spawns (the press answers on the
 *    card itself — scale, ring, depth — while every neighbour stands still);
 *  · HAND ISOLATION — the rest of the hand fades IN PLACE (group opacity;
 *    the grid never transforms, so the cost never grows with the hand);
 *  · a CARD-LED SURFACE REVEAL — the work-surface groups materialize in
 *    reading order WHILE the hero flies, so the card and the level assemble
 *    as one event, not as a flight followed by a screen;
 *  · the INPUT GATE and the return phrase (groups release, the hand blooms
 *    back in around the hero flying home into its own held-empty slot).
 *
 * WHY THE CARD NEVER FLICKERS HERE. The hero is the ONLY visible owner from
 * the press to the dock: the slot hides in the spawn's paint, the destination
 * well is pre-held and revealed UNDER the still-opaque hero on touchdown, and
 * the flight does not even begin until the well's rect has stopped moving —
 * so nothing can shift after the player has seen the card arrive. The swap
 * frames are pixel-aligned by construction, not by luck.
 *
 * The HEADER, the bars and the rail take no part in any of this.
 */

import {gsap} from 'gsap';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {conUiScale} from '@/client/console/consoleLayoutProfile';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {gateCursorDuringEntry} from '@/client/console/cursorArrival';
import {span} from '@/client/console/session/sessionWaits';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {probeTick} from '@/client/console/probeTick';
import {polled} from '@/client/console/kernel/flowScope';
import {owned} from '@/client/console/surfaceMotion/tweenOwnership';
import {catchUp} from '@/client/console/surfaceMotion/workspaceDescend';

// ── timings (1080-logical ms; motionMs folds the speed preset) ───────────────

/** The rest of the hand letting go, in place. */
const ISOLATE_MS = 150;
/** Work-surface groups materializing behind the hero. */
const CASCADE_MS = 190;
const CASCADE_STAGGER_S = 0.04;
/** The play controls letting go on B. */
const GROUPS_OUT_MS = 90;
/** The hand blooming back in around the returning hero. */
const SIBLINGS_IN_MS = 180;
/** The hero's commit lift (spawn response; the flight overwrites it). */
const LIFT_MS = 100;
/** How long we wait for the composer's groups to mount (frames, not ms). */
const ITEMS_POLL_FRAMES = 30;

/**
 * THE INPUT GATE. The phrase owns the pad from the press until BOTH the
 * surface and the hero have settled: mid-flight the composer is mounted and
 * would take an A for a CTA the player has not seen land yet, and a second B
 * on the way back would re-enter a transition already running. A COUNTER, not
 * a boolean — the surface episode and the hero flight release independently,
 * and a cancelled episode's safety must never unlock a successor still live.
 */
let liveEpisodes = 0;

export function handStageTransitioning(): boolean {
  return liveEpisodes > 0;
}

function acquireGate(): () => void {
  liveEpisodes++;
  let released = false;
  return () => {
    if (!released) {
      released = true;
      liveEpisodes = Math.max(0, liveEpisodes - 1);
    }
  };
}

/**
 * Wrap the HERO FLIGHT's promise in the gate — the shell starts the transfer
 * (it owns the slots and the holds), the gate stays closed until the card has
 * genuinely docked, on every path including the transfer's own safety.
 */
export function guardHandHeroFlight<T>(flight: Promise<T>): Promise<T> {
  const release = acquireGate();
  return flight.finally(release);
}

/**
 * The hero's COMMIT response, applied by the transfer's `onSpawn` — the press
 * answers ON THE CARD ITSELF in the same paint the slot hides under it: the
 * mint ring says «taken», the small lift says «off the shelf». The flight
 * tween that follows is created later, so its per-frame writes win the shared
 * axis from wherever the lift has reached — the lift blends into the travel
 * instead of completing as a separate move.
 */
export function heroCommitLift(el: HTMLElement): void {
  el.classList.add('con-exit-proxy--commit');
  if (consoleReducedMotionActive()) {
    return;
  }
  gsap.to(el, {y: `-=${8 * conUiScale()}`, duration: motionMs(LIFT_MS) / 1000, ease: 'power2.out'});
}

export function resetHandStageMotion(): void {
  liveEpisodes = 0;
}

// ── element resolution ──────────────────────────────────────────────────────

function rootOf(el: Element): HTMLElement | null {
  return el.closest<HTMLElement>('.con-hand');
}

function browseOf(el: Element): HTMLElement | null {
  return rootOf(el)?.querySelector<HTMLElement>('.con-hand__browse') ?? null;
}

/** Everything the HAND ISOLATION fades: every card except the chosen one
 *  (its slot is already held empty by `stagedHandCard`), plus the browse
 *  chrome that describes a decision already made. */
function isolationTargets(browse: HTMLElement): Array<HTMLElement> {
  return Array.from(browse.querySelectorAll<HTMLElement>(
    '.con-hand__slot:not(.con-hand__slot--selected), .con-hand__pgedge, .con-hand__verdictbar, .con-hand__empty'));
}

/** The work-surface groups that materialize behind the flying hero. */
function cascadeItemsOf(el: Element): Array<HTMLElement> {
  return Array.from(el.querySelectorAll<HTMLElement>('[data-unfold-item]'));
}

function s(ms: number): number {
  return motionMs(ms) / 1000;
}

/** The section is hidden by a pick bridge / not laid out — no live geometry. */
function noGeometry(el: Element): boolean {
  return el instanceof HTMLElement && el.offsetParent === null && getComputedStyle(el).position !== 'fixed';
}

const ARMING_CLASS = 'con-hand__stage--arming';

/** Per-element episode registry — a new episode kills the previous one, WHOLE: the way in is two timelines, the isolation and the reveal. */
const liveTimelines = new WeakMap<Element, Array<gsap.core.Timeline>>();

function killEpisode(el: Element): void {
  liveTimelines.get(el)?.forEach((timeline) => timeline.kill());
  liveTimelines.delete(el);
}

/**
 * An episode is over: what is left of its motion is taken to its end BEFORE its inline values are cleared. Its bound may come first (a
 * page of one frame a second), and a timeline let go mid-arc went on under the way back: the isolation's last step hid the shelf again,
 * and the hand stood empty (2026-12-27).
 */
function settleEpisode(el: Element, own: Array<gsap.core.Timeline>): void {
  if (liveTimelines.get(el) === own) {
    liveTimelines.delete(el);
    own.forEach(catchUp);
  }
}

// ── ENTRY (browse → play level) ─────────────────────────────────────────────

export function handStageEnterHook(el: Element, done: () => void): void {
  if (typeof window === 'undefined' || noGeometry(el)) {
    killEpisode(el);
    el.classList?.remove(ARMING_CLASS);
    done();
    return;
  }
  // THE COMPOSER'S DEFAULT CURSOR ARRIVES AFTER THE STAGE HAS (PL-510): the groups cascade in from opacity 0, and a
  // cursor posed on one of them rose WITH it — the ring revealed with its object. The stage's own entry is the ready
  // signal: the pose stays at rest until `done`, then arrives a painted frame later (`cursorArrival`).
  done = gateCursorDuringEntry(el as HTMLElement, done);
  const browse = browseOf(el);

  if (consoleReducedMotionActive() || browse === null) {
    // Reduced motion / no grid: the `--parked` class hides the hand in the
    // same flush; the level appears with a short functional fade. The hero
    // transfer short-circuits on its own (same platform-wide convention).
    const release = acquireGate();
    gsap.fromTo(el, {autoAlpha: 0}, {
      autoAlpha: 1, duration: 0.1, ease: 'power1.out',
      clearProps: 'opacity,visibility',
      onComplete: () => {
        release();
        done();
      },
    });
    return;
  }

  killEpisode(el);
  // Groups born inside the ARMING window stay CSS-hidden until the cascade
  // takes them — they must not pop in the frame the composer mounts (one
  // flush after this hook), and they must reveal WITH the hero, not before it.
  el.classList.add(ARMING_CLASS);
  // The browse layer is taken back from its `--parked` resting truth for the
  // length of the isolation fade (inline beats the class; cleanup returns it).
  gsap.set(browse, {autoAlpha: 1});
  const siblings = isolationTargets(browse);

  const release = acquireGate();
  const own: Array<gsap.core.Timeline> = [];
  let finished = false;
  const cleanup = () => {
    el.classList.remove(ARMING_CLASS);
    // Kill BEFORE clearing: a still-running isolation tween would re-write
    // the very inline values the clear just removed (the classic way a
    // cancelled episode leaves half-faded neighbours behind).
    gsap.killTweensOf(browse);
    if (siblings.length > 0) {
      gsap.killTweensOf(siblings);
    }
    gsap.set(browse, {clearProps: 'opacity,visibility'});
    if (siblings.length > 0) {
      gsap.set(siblings, {clearProps: 'opacity,visibility'});
    }
  };
  const finish = () => {
    if (finished) {
      return;
    }
    finished = true;
    safety();
    settleEpisode(el, own);
    cleanup();
    release();
    done();
  };
  // The safety is a FAILURE path: it must be past every healthy schedule
  // (isolation + a full items poll + the cascade), and short enough that a
  // broken frame reads as abrupt rather than hung.
  const safety = consoleSessionScope().guarantee(motionMs(ISOLATE_MS + CASCADE_MS) + 1400, 'consoleHandStageMotion: a beat\'s safety', finish);

  const tl = gsap.timeline();
  own.push(tl);
  liveTimelines.set(el, own);
  // 1 · HAND ISOLATION — everything that is not the chosen card lets go in
  //     place (the hero is already flying above, spawned by the shell in the
  //     same tick). The grid itself never moves.
  if (siblings.length > 0) {
    // (OWNED — `tweenOwnership.ts`: the head, the verdict bar and the page edges carry a state's transition of
    // opacity (the chrome's fade-in, the edge's «off» dim); under this fade it was a lag, and `autoAlpha: 0` hid them
    // mid-way at its end.)
    tl.to(siblings, owned(tl, siblings, {autoAlpha: 0, duration: s(ISOLATE_MS), ease: 'power1.out'}), 0);
  }
  tl.add(() => {
    // The faded grid goes fully dark (its resting `--parked` truth) and the
    // siblings' inline zeros are returned to the stylesheet — a later pick
    // bridge needs them alive.
    gsap.set(browse, {autoAlpha: 0});
    if (siblings.length > 0) {
      gsap.set(siblings, {clearProps: 'opacity,visibility'});
    }
  });
  // 2 · CARD-LED SURFACE REVEAL — wait for the teleported composer's groups
  //     (frames, not ms: the wait ends the moment Vue patches), then cascade
  //     them in reading order while the hero is still travelling.
  let frames = 0;
  const poll = () => {
    if (finished) {
      return;
    }
    const items = cascadeItemsOf(el);
    if (items.length === 0 && frames++ < ITEMS_POLL_FRAMES) {
      probeTick(poll);
      return;
    }
    if (items.length === 0) {
      el.classList.remove(ARMING_CLASS);
      finish();
      return;
    }
    // Build the reveal FIRST (the fromTo applies its 0-state inline in this
    // same turn), THEN drop the arming class — no frame can show the groups
    // at rest before their materialize.
    const reveal = gsap.timeline({onComplete: finish});
    reveal.fromTo(items,
      {autoAlpha: 0, y: 9 * conUiScale()},
      {autoAlpha: 1, y: 0, duration: s(CASCADE_MS), ease: 'expo.out', stagger: CASCADE_STAGGER_S, clearProps: 'transform'});
    el.classList.remove(ARMING_CLASS);
    own.push(reveal);
  };
  probeTick(poll);
}

// ── RETURN (play level → browse; the CANCEL path) ───────────────────────────

export function handStageLeaveHook(el: Element, done: () => void): void {
  if (typeof window === 'undefined' || noGeometry(el)) {
    killEpisode(el);
    done();
    return;
  }
  const browse = browseOf(el);
  if (browse === null) {
    killEpisode(el);
    done();
    return;
  }
  // FIRST, before this tick can paint: the `--parked` class left with the
  // stage flag, so without this the whole grid would flash in at full
  // strength behind the still-standing play surface.
  gsap.set(browse, {autoAlpha: 0});
  const siblings = isolationTargets(browse);
  if (siblings.length > 0) {
    gsap.set(siblings, {autoAlpha: 0});
  }
  const items = cascadeItemsOf(el);

  killEpisode(el);
  const release = acquireGate();
  const own: Array<gsap.core.Timeline> = [];
  let finished = false;
  const cleanup = () => {
    gsap.killTweensOf(browse);
    if (siblings.length > 0) {
      gsap.killTweensOf(siblings);
    }
    gsap.set(browse, {clearProps: 'opacity,visibility'});
    if (siblings.length > 0) {
      gsap.set(siblings, {clearProps: 'opacity,visibility'});
    }
  };
  const finish = () => {
    if (finished) {
      return;
    }
    finished = true;
    safety();
    settleEpisode(el, own);
    cleanup();
    release();
    done();
  };
  const safety = consoleSessionScope().guarantee(motionMs(GROUPS_OUT_MS + SIBLINGS_IN_MS) + 1200, 'consoleHandStageMotion: a beat\'s safety', finish);

  if (consoleReducedMotionActive()) {
    cleanup();
    gsap.to(el, {autoAlpha: 0, duration: 0.1, ease: 'power1.in', onComplete: finish});
    return;
  }

  const tl = gsap.timeline({onComplete: finish});
  own.push(tl);
  liveTimelines.set(el, own);
  // 1 · RELEASE — the controls let go where they stand; the hero (spawned by
  //     the shell over the anchored card in this same tick) is already lifting
  //     away above them.
  if (items.length > 0) {
    tl.to(items, {autoAlpha: 0, duration: s(GROUPS_OUT_MS), ease: 'power1.in'}, 0);
  }
  tl.to(el, {autoAlpha: 0, duration: s(100), ease: 'power1.in'}, s(30));
  // 2 · HAND REVEAL — the hand blooms back in AROUND the returning hero: the
  //     grid is static, only opacity comes back, and the chosen card's slot
  //     stays held empty until the hero touches down in it.
  tl.set(browse, {autoAlpha: 1}, s(40));
  if (siblings.length > 0) {
    tl.to(siblings, owned(tl, siblings, {
      autoAlpha: 1, duration: s(SIBLINGS_IN_MS), ease: 'power1.out',
      clearProps: 'opacity,visibility',
    }), s(60));
  }
}

// ── THE PICK BRIDGE (the stage pauses for a hand pick, then resumes) ─────────
//
// A play composer's question that is answered FROM THE HAND (Mars University's discard, Sponsored Academies'
// discard — the owner's hard rule 2026-10-13: a card from the hand is chosen IN the hand) sends the player back to
// this very shelf while the stage stays CLAIMED. The class flip that does it (`--stagepaused`) is a resting TRUTH,
// and alone it was a CUT: the composer vanished in one frame, the album appeared in the next, and the card being
// played was simply gone (storyboard 2026-10-13, 4K GPU). The bridge now plays the workspace's own phrase — the
// SAME two this module already owns, run with the stage MOUNTED:
//
//   PAUSE  — the composer's groups let go IN PLACE while the played card flies HOME into its own slot (the shell's
//            transfer, `holdTarget`), and the hand blooms back in AROUND it — the return phrase of a cancel;
//   RESUME — the hand lets go in place while the played card lifts off its slot back to the composer's well, and the
//            composer's groups materialize behind it — the descent phrase.
//
// The card's own slot (`source`) takes no part in either fade: the transfer holds it and reveals it under the
// proxy on touchdown. Inline values beat the class flip for the length of the phrase; the end clears them and the
// stylesheet's truth takes over, so a killed phrase can never strand a half-faded layer.

/** How long the bloom may wait for the album's art to decode (a pop-in mid-bloom reads as a second event). */
const ART_WAIT_MS = 220;

/** Every slot but the played card's own (held by its transfer), plus the browse chrome. */
function pickSiblingsOf(browse: HTMLElement): Array<HTMLElement> {
  return Array.from(browse.querySelectorAll<HTMLElement>('.con-hand__slot, .con-hand__pgedge, .con-hand__verdictbar, .con-hand__empty'));
}

/**
 * Resolves once every album card's art has settled (loaded, fallback or void) — or after `ART_WAIT_MS`.
 *
 * A ROW OF THE WAIT TABLE (the wall-poll worklist — `ceilingPollRatchet.spec`): it was a hand-written look re-armed on
 * a guaranteed 16 ms with a deadline of its own. The settle is a class the art's own load writes on the DOM — a source
 * no reactive edge announces — so the kernel re-reads it on the clock (`polled`), bounded by the bloom's own pacing; an
 * owner that ends takes the wait back, and the bloom goes on.
 */
async function artSettled(browse: HTMLElement): Promise<void> {
  const settled = () => !Array.from(browse.querySelectorAll<HTMLElement>('.pcard__art'))
    .some((el) => !el.matches('.pcard__art--loaded, .pcard__art--fallback, .pcard__art--void'));
  if (settled()) {
    return;
  }
  await consoleSessionScope().wait(polled('the album\'s art settles before the bloom', settled, ART_LOOK_MS),
    {bound: {ms: motionCeilingMs(ART_WAIT_MS), quiet: 'the bloom waits at most this long for the art — its pacing, never a lost signal'}});
}

/** How often the art's settle is re-read (a frame). */
const ART_LOOK_MS = 16;

/**
 * The two layers a pick swaps — and the OUTCOME zone, which belongs to the stage's side of the swap: what the play
 * produced (a question's sealed table, the drawn batch) stands OVER the stage in the same region, so a pick that
 * hid only the stage left that table painted on top of the album's cards (the owner's TV, 2026-11-01 — Mars
 * University under Olympus Conference, «decide after the draw»). It lets go and returns WITH the stage.
 */
function pickLayersOf(root: HTMLElement): {browse: HTMLElement, stage: HTMLElement, outcome: Array<HTMLElement>} | undefined {
  const browse = root.querySelector<HTMLElement>('.con-hand__browse');
  const stage = root.querySelector<HTMLElement>('.con-hand__stage');
  const outcome = root.querySelector<HTMLElement>('.con-hand__outcome');
  return browse !== null && stage !== null ? {browse, stage, outcome: outcome === null ? [] : [outcome]} : undefined;
}

/**
 * The live pick phrase per hand root — its FINISH, so a successor (a B pressed mid-bloom) ends it at once: inline
 * values cleared to the stylesheet's truth and the input gate released NOW, never on the dead phrase's safety.
 */
const livePickPhrases = new WeakMap<Element, () => void>();

/**
 * ONE pick phrase: the inline «before» poses applied in this flush, the gate held, a finish that clears every inline
 * value it wrote. `run` builds the motion and calls `finish` when it is done.
 */
function pickPhrase(root: HTMLElement, layers: {browse: HTMLElement, stage: HTMLElement, outcome: Array<HTMLElement>}, targets: ReadonlyArray<HTMLElement>,
  budgetMs: number, run: (finish: () => void, alive: () => boolean) => void, onDone?: () => void): void {
  livePickPhrases.get(root)?.();
  killEpisode(root);
  const all = [layers.stage, layers.browse, ...layers.outcome, ...targets];
  const release = acquireGate();
  let finished = false;
  // ONE end, whichever road reaches it first (the timeline, the safety, a superseding phrase): the caller's `onDone`
  // fires exactly once.
  const finish = () => {
    if (finished) {
      return;
    }
    finished = true;
    safety();
    if (livePickPhrases.get(root) === finish) {
      livePickPhrases.delete(root);
    }
    gsap.killTweensOf(all);
    gsap.set(all, {clearProps: 'opacity,visibility,transform'});
    release();
    onDone?.();
  };
  const safety = consoleSessionScope().guarantee(motionMs(budgetMs) + 1200, 'consoleHandStageMotion: a beat\'s safety', finish);
  livePickPhrases.set(root, finish);
  run(finish, () => !finished);
}

/** PAUSE — the stage gives the shelf back (see the section above). */
export function handStagePickPause(root: HTMLElement): void {
  const layers = pickLayersOf(root);
  if (typeof window === 'undefined' || layers === undefined || noGeometry(root) || consoleReducedMotionActive()) {
    livePickPhrases.get(root)?.();
    return; // the class flip IS the reduced-motion answer: the shelf at once
  }
  const {browse, stage, outcome} = layers;
  const items = cascadeItemsOf(stage);
  const siblings = pickSiblingsOf(browse);
  pickPhrase(root, layers, [...items, ...siblings], GROUPS_OUT_MS + SIBLINGS_IN_MS + ART_WAIT_MS, (finish, alive) => {
    // FIRST, before this flush can paint: the composer stays where it stood, the shelf stays dark.
    gsap.set([stage, ...outcome], {autoAlpha: 1});
    gsap.set(browse, {autoAlpha: 0});
    if (siblings.length > 0) {
      gsap.set(siblings, {autoAlpha: 0});
    }
    // 1 · RELEASE — the composer's groups let go where they stand; the played card is already lifting off its well.
    if (items.length > 0) {
      gsap.to(items, {autoAlpha: 0, duration: s(GROUPS_OUT_MS), ease: 'power1.in'});
    }
    gsap.to([stage, ...outcome], {autoAlpha: 0, duration: s(100), delay: s(30), ease: 'power1.in'});
    // 2 · BLOOM — the hand comes back in around the card flying home, once its art is there to be seen and once the
    //     composer has LET GO of the place (released, never cross-faded: two surfaces in one place read as neither).
    const lead = span(motionMs(130));
    void Promise.all([artSettled(browse), lead]).then(() => {
      if (!alive()) {
        return;
      }
      gsap.set(browse, {autoAlpha: 1});
      if (siblings.length === 0) {
        finish();
        return;
      }
      gsap.to(siblings, owned(undefined, siblings, {autoAlpha: 1, duration: s(SIBLINGS_IN_MS), ease: 'power1.out', onComplete: finish}));
    });
  });
}

/** RESUME — the shelf gives the stage back: the hand lets go in place, the composer assembles behind the card. */
/** RESUME — the stage returns through the shelf's release. `onDone` fires once the phrase is over (at once without one). */
export function handStagePickResume(root: HTMLElement, onDone?: () => void): void {
  const layers = pickLayersOf(root);
  if (typeof window === 'undefined' || layers === undefined || noGeometry(root) || consoleReducedMotionActive()) {
    livePickPhrases.get(root)?.();
    onDone?.();
    return;
  }
  const {browse, stage, outcome} = layers;
  const items = cascadeItemsOf(stage);
  const siblings = pickSiblingsOf(browse);
  pickPhrase(root, layers, [...items, ...siblings], ISOLATE_MS + CASCADE_MS, (finish) => {
    // FIRST: the shelf stays on screen (the class just parked it), the stage stays dark (the class just lit it).
    gsap.set(browse, {autoAlpha: 1});
    gsap.set([stage, ...outcome], {autoAlpha: 0});
    if (items.length > 0) {
      gsap.set(items, {autoAlpha: 0, y: 9 * conUiScale()});
    }
    const tl = gsap.timeline({onComplete: finish});
    // 1 · ISOLATION — the hand lets go in place around the card lifting off its slot (the grid never moves).
    if (siblings.length > 0) {
      tl.to(siblings, owned(tl, siblings, {autoAlpha: 0, duration: s(ISOLATE_MS), ease: 'power1.out'}), 0);
    }
    tl.set(browse, {autoAlpha: 0}, s(ISOLATE_MS));
    // 2 · CARD-LED REVEAL — once the hand has let go of the place, the stage returns and its groups materialize in
    //     reading order while the card is still travelling (released, never cross-faded).
    tl.to([stage, ...outcome], {autoAlpha: 1, duration: s(100), ease: 'power1.out'}, s(ISOLATE_MS));
    if (items.length > 0) {
      tl.to(items, {autoAlpha: 1, y: 0, duration: s(CASCADE_MS), ease: 'expo.out', stagger: CASCADE_STAGGER_S}, s(ISOLATE_MS + 20));
    }
  }, onDone);
}

// ── cancelled pairs ─────────────────────────────────────────────────────────

export function handStageEnterCancelledHook(el: Element): void {
  killEpisode(el);
  // Leave the DOM in the entry's END state — the follow-up leave hook owns
  // the way back from exactly there.
  el.classList?.remove(ARMING_CLASS);
  const browse = browseOf(el);
  if (browse !== null) {
    gsap.set(browse, {autoAlpha: 0});
    const siblings = isolationTargets(browse);
    if (siblings.length > 0) {
      gsap.set(siblings, {clearProps: 'opacity,visibility'});
    }
  }
}

export function handStageLeaveCancelledHook(el: Element): void {
  killEpisode(el);
  // A cancelled leave means the stage STAYS: back to the play level's resting
  // state — surface visible, grid hidden (the `--parked` class is on again).
  gsap.set(el, {clearProps: 'opacity,visibility,transform'});
  const browse = browseOf(el);
  if (browse !== null) {
    gsap.set(browse, {autoAlpha: 0});
  }
}

/**
 * THE SECOND REVEAL — for a composer that re-mounts into an ALREADY-OPEN zone
 * (the way back from a pick bridge). There is no hero flight to reveal
 * behind, so the groups get the same short materialize they would have had.
 * During the initial entry the zone is still arming and the enter hook owns
 * everything — this is a deliberate no-op then.
 */
export function handStageReveal(root: HTMLElement | undefined): void {
  if (root === undefined || typeof window === 'undefined') {
    return;
  }
  const stage = root.closest<HTMLElement>('.con-hand__stage');
  if (stage === null || stage.classList.contains(ARMING_CLASS)) {
    return;
  }
  const items = Array.from(root.querySelectorAll<HTMLElement>('[data-unfold-item]'));
  if (items.length === 0) {
    return;
  }
  if (consoleReducedMotionActive()) {
    gsap.set(items, {clearProps: 'transform,opacity,visibility'});
    return;
  }
  gsap.fromTo(items,
    {autoAlpha: 0, y: 9 * conUiScale()},
    {autoAlpha: 1, y: 0, duration: s(CASCADE_MS), ease: 'expo.out', stagger: CASCADE_STAGGER_S, clearProps: 'transform,opacity,visibility'});
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
sessionState('hand-stage-motion', resetHandStageMotion, 200);
