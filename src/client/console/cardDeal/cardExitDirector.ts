/*
 * CARD EXIT DIRECTOR — the "cards leave the table" half of the console card
 * motion language (the outbound twin of cardDealDirector). One GSAP module
 * drives every exit/transfer cinematic over the app-level exit layer
 * (ConsoleCardExitLayer, mounted in ConsoleShell):
 *
 *  runCardTake      — the player takes ONE card: a small lift/tilt beat,
 *                     then a confident dive toward the player zone (bottom
 *                     centre — the same table geography the dealer's deck
 *                     uses), fading on the last third. NOTE: takes that put
 *                     the card INTO THE HAND ride the hand-intake director
 *                     now (handDeliveryDirector.runHandIntake — the card
 *                     lays onto its real dock slot); this stays for
 *                     non-hand departures.
 *  runCardCollect   — a multi-card group departure that does NOT end in the
 *                     hand (the start wizard's step confirm): a staged
 *                     GATHER (the fan collapses into a neat stack at a
 *                     collection point, per-card rotation converging),
 *                     one confirmation pulse of the whole stack, then the
 *                     stack drops to the player as ONE object. Hand-bound
 *                     collects («взять все» / the research buy) ride the
 *                     hand intake's STACK mode instead.
 *  runHeroPick      — the draft choice: the chosen card gets the HERO beat
 *                     (lift + rim accent) and departs with dignity, while
 *                     the rejected cards leave via the cheap CSS discard
 *                     (applyDiscardExit) — subdued, never competing.
 *  runCardTransfer  — hand → play-modal (and back on cancel): a FaceLite
 *                     proxy flies slot→slot with the deal-style handoff
 *                     (target held empty, revealed under the proxy, cross-
 *                     fade) — the same language as the fullscreen handoff.
 *  runCardDepart    — the play-confirm SUCCESS finale: the card lifts off
 *                     the modal toward the board ("played onto the table").
 *
 * Lifecycle contract (every entry point):
 *  - the host calls with LIVE source elements; the director spawns proxies,
 *    positions them, and ONLY THEN fires `onLift()` — the host updates the
 *    game/UI state inside it, so the real card disappears in the SAME frame
 *    its proxy stands ready (no blink, no double-vision);
 *  - state is never delayed behind animation (submits happen at onLift);
 *  - reduced motion: no proxies at all — onLift fires immediately and the
 *    promise resolves (the host's own short CSS fades carry the change);
 *  - zombie-safe: proxies are killed + unregistered in a finally-style
 *    cleanup with a safety timeout; the layer itself never unmounts while
 *    the shell lives.
 *
 * All durations resolve through motionMs; transform/opacity only; the layer
 * is clipped — off-screen dives can never create scrollable overflow.
 */

import {nextTick, ref} from 'vue';
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import {CardModel} from '@/common/models/CardModel';
import {motionMs} from '@/client/components/motion/motionTokens';
import {conUiScale} from '@/client/console/consoleLayoutProfile';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {reactivePredicate} from '@/client/components/presentation/reactivityWitness';
import {CARD_NATURAL_W} from '@/client/console/cardDeal/cardDealModel';
import {addCardCarry} from '@/client/console/cardDeal/cardCarry';
import {birthFrame} from '@/client/console/cardFlight/birthFrame';
import {HIDDEN_SOURCE_CLASS, leavesWithThePress, sourcesOfThePress, SourcesTicket} from '@/client/console/cardFlight/hiddenSources';
import {cardExitState, flightEl, nextFlightId, removeFlights} from '@/client/console/cardDeal/cardExitState';
import {span} from '@/client/console/session/sessionWaits';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {FlowScope, motion} from '@/client/console/kernel/flowScope';
import {STABLE_RECT_LOOK_MS, STABLE_RECT_LOOKS, stableRect} from '@/client/console/stableRect';

export type ExitSource = {
  name: CardName,
  /** The live slot element (the inner `.card-container` is preferred). */
  el: HTMLElement,
  /** The live model — flown on the proxy face so the flying copy IS the
   *  landed copy (cost chip / stored resources / title-safe width). */
  card?: CardModel,
};

const HOLD_CLASS = HIDDEN_SOURCE_CLASS; // the shared "slot is empty" cascade rule

function cardRect(el: HTMLElement): DOMRect {
  const card = el.querySelector<HTMLElement>(':is(.card-container, .pcard)') ?? el;
  return card.getBoundingClientRect();
}

/** A side of this many pixels or fewer is no card yet (a slot still collapsed, a fold in flight). */
const CARD_MIN_PX = 10;

function usable(r: DOMRect): boolean {
  return r.width > CARD_MIN_PX && r.height > CARD_MIN_PX;
}

/** The card a slot holds (the inner `.card-container` / `.pcard` is preferred) — what a landing is measured on. */
function cardIn(slot: HTMLElement | null): HTMLElement | null {
  return slot === null ? null : (slot.querySelector<HTMLElement>(':is(.card-container, .pcard)') ?? slot);
}

/**
 * WHERE A CARD LANDS, ONCE ITS SLOT STANDS STILL — the shared measure (`console/stableRect.ts`), as a wait of the BEAT
 * that flies the card: the beat's end ends it at once, with nothing, so no look of it outlives the beat (the slot's
 * host is not asked again, its card is not touched). A slot that never stands still within the measure's bound is no
 * slot (`atBound: 'nothing'`): the caller answers it with the honest dive, as the cards' exit always has.
 */
function landingSlot(beat: FlowScope, what: string, resolve: () => HTMLElement | null): Promise<DOMRect | undefined> {
  return stableRect(beat, what, () => cardIn(resolve()), {minPx: CARD_MIN_PX, atBound: 'nothing'});
}

/** The measure's own bound: a beat that waits for its landing slot is given this much more by its safety. */
const LANDING_SLOT_BOUND_MS = STABLE_RECT_LOOKS * STABLE_RECT_LOOK_MS;

type Spawned = {id: number, el: HTMLElement, rect: DOMRect};

/**
 * Spawn proxies for the given sources, position each exactly over its
 * source rect, and return the live elements. Sources with degenerate rects
 * are skipped (their state change simply happens without a flight).
 *
 * `holdSource` (every EXIT flow): the moment a proxy is positioned over its
 * source, the SOURCE card is hidden (`.con-deal-hold` — instant `opacity:0
 * !important`, no transition) in the SAME synchronous block, BEFORE the
 * browser paints. So the proxy appears and the real card vanishes in one
 * frame — never both at once (the "card flies while still sitting in its
 * slot" double-vision). The source is an EXITING element: the answer's
 * re-render removes it — and a press that did not land gives it back
 * (`commitOver` → `cardFlight/hiddenSources.ts`).
 */
async function spawnProxies(sources: ReadonlyArray<ExitSource>, hero: boolean, holdSource = false): Promise<Array<Spawned>> {
  const entries = sources
    .map((s) => ({id: nextFlightId(), name: s.name, rect: cardRect(s.el), src: s.el, card: s.card}))
    .filter((e) => usable(e.rect));
  if (entries.length === 0) {
    return [];
  }
  cardExitState.flights = [...cardExitState.flights, ...entries.map((e) => ({id: e.id, name: e.name, hero, card: e.card}))];
  await nextTick();
  const out: Array<Spawned> = [];
  for (const e of entries) {
    const el = flightEl(e.id);
    if (el === undefined) {
      continue;
    }
    const scale = e.rect.width / CARD_NATURAL_W;
    gsap.set(el, {
      width: CARD_NATURAL_W,
      height: e.rect.height / scale,
      x: e.rect.left,
      y: e.rect.top,
      scale,
      rotation: 0,
      autoAlpha: 1,
      transformOrigin: 'top left',
    });
    if (holdSource) {
      sourceCard(e.src).classList.add(HOLD_CLASS);
    }
    out.push({id: e.id, el, rect: e.rect});
  }
  return out;
}

function sourceCard(el: HTMLElement): HTMLElement {
  return el.querySelector<HTMLElement>(':is(.card-container, .pcard)') ?? el;
}

/** THE HOST'S PRESS IS MADE NOW, over the cards its copies hide: they are that press's, and come back if it does not land. */
function commitOver(sources: ReadonlyArray<ExitSource>, onLift: () => void): void {
  sourcesOfThePress().hide(sources.map((source) => sourceCard(source.el)).filter((card) => card.classList.contains(HOLD_CLASS)));
  onLift();
}

/** Kill + unregister a finished (or abandoned) flight set. */
function cleanup(spawned: ReadonlyArray<Spawned>): void {
  spawned.forEach((s) => gsap.killTweensOf(s.el));
  removeFlights(spawned.map((s) => s.id));
}

/** The player zone the cards dive toward (bottom centre, off-screen). */
function playerPoint(): {x: number, y: number} {
  return {x: window.innerWidth / 2, y: window.innerHeight + 80};
}

/** The gather point for group collects (centre, above the command bar). */
function gatherPoint(): {x: number, y: number} {
  return {x: window.innerWidth / 2, y: window.innerHeight * 0.6};
}

/**
 * (Exported for its spec: the one guard every beat of the cards' exit runs under.)
 *
 * THE BEAT IS A SCOPE (`scene:card-exit`, in the session that stands): its safety is the beat's own guarantee, and
 * whatever the beat waits for while it is built — the landing slot it measures — is a wait of the beat, handed to
 * `run` as `beat`. Every ending of the beat (its `done`, its safety, a throw, the game screen leaving) ends that scope,
 * so nothing the beat started acts after the promise it backs has been let go. `run` may be async: a rejection ends the
 * beat with that error, as a throw does.
 */
export function guarded(run: (done: () => void, beat: FlowScope) => void | Promise<void>, budgetMs: number): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    let safety: (() => void) | undefined;
    const beat = consoleSessionScope().open('scene', 'card-exit');
    const settle = (end: () => void) => {
      if (!settled) {
        settled = true;
        if (safety !== undefined) {
          safety(); // a completed beat leaves no live timer behind
          safety = undefined;
        }
        beat.end(); // …and nothing it waits for: a look that stands is over, with nothing
        end();
      }
    };
    const done = () => settle(resolve);
    // rAF-stall safety — a GUARANTEED release of the beat (the kernel's): the beat's promise is resolved at its budget,
    // or when the beat's session ends (the game screen leaves).
    safety = beat.guarantee(budgetMs + 1200, 'a beat of the cards\' exit', done);
    // BORN, THEN FLOWN (`cardFlight/birthFrame.ts`): the copies stand where their cards stood for one painted frame and
    // the beat is built on THAT frame's clock. Built here — in the task that mounted the copies — its first tween was
    // already that task long at the first frame the player saw (a lift of 150 ms showed two thirds of itself at
    // once). The caller's `onLift` has fired: a submit never waits for this, and the safety above covers the wait.
    void birthFrame('the birth frame of a card\'s exit').then(() => {
      if (settled) {
        return;
      }
      // A BEAT THAT THROWS WHILE IT IS BUILT ENDS ITS EXIT AT ONCE — as it did when it was built in the caller's task
      // (a throw in the executor rejected this very promise). Left to this continuation it would be an unhandled
      // rejection, and an exit standing until its safety.
      try {
        const built = run(done, beat);
        if (built !== undefined) {
          built.then(undefined, (error: unknown) => settle(() => reject(error)));
        }
      } catch (error) {
        settle(() => reject(error));
      }
    });
  });
}

/**
 * TAKE ONE — lift/tilt beat, then the dive to the player zone. `onLift`
 * fires the moment the proxy stands over the real card (the host updates
 * state there — same-frame swap, no blink).
 */
export async function runCardTake(source: ExitSource, onLift: () => void): Promise<void> {
  if (consoleReducedMotionActive()) {
    onLift();
    return;
  }
  const spawned = await spawnProxies([source], false, true);
  commitOver([source], onLift);
  if (spawned.length === 0) {
    return;
  }
  const s = spawned[0];
  const p = playerPoint();
  const drift = (p.x - s.rect.left) * 0.18;
  await guarded((done) => {
    const tl = gsap.timeline({onComplete: done});
    // The pick-up beat: the card comes off the table.
    tl.to(s.el, {y: s.rect.top - 16 * conUiScale(), rotation: -2.2, scale: `*=1.04`, duration: motionMs(120) / 1000, ease: 'power2.out'});
    // The dive home.
    tl.to(s.el, {x: s.rect.left + drift, y: p.y, rotation: -7, scale: `*=0.55`, duration: motionMs(380) / 1000, ease: 'power2.in'}, '>-0.02');
    tl.to(s.el, {autoAlpha: 0, duration: motionMs(150) / 1000, ease: 'power1.in'}, '<55%');
  }, motionMs(700));
  cleanup(spawned);
}

/**
 * COLLECT — the group gesture («взять все» / the purchase confirm): the fan
 * COLLAPSES into a neat stack at the gather point (rotations converge, a
 * tiny per-card offset keeps the stack physical), ONE confirmation pulse,
 * then the whole stack drops to the player as a single object. One
 * timeline, N light tweens — never N independent choreographies.
 * A single card degrades to the take gesture.
 */
export async function runCardCollect(sources: ReadonlyArray<ExitSource>, onLift: () => void): Promise<void> {
  if (sources.length === 1) {
    return runCardTake(sources[0], onLift);
  }
  if (consoleReducedMotionActive() || sources.length === 0) {
    onLift();
    return;
  }
  const spawned = await spawnProxies(sources, false, true);
  commitOver(sources, onLift);
  if (spawned.length === 0) {
    return;
  }
  const g = gatherPoint();
  const n = spawned.length;
  const stackScale = 0.6 * conUiScale();
  const stackW = CARD_NATURAL_W * stackScale;
  await guarded((done) => {
    const tl = gsap.timeline({onComplete: done});
    const gather = motionMs(300) / 1000;
    const stagger = motionMs(45) / 1000;
    spawned.forEach((s, i) => {
      const centered = i - (n - 1) / 2;
      tl.to(s.el, {
        x: g.x - stackW / 2 + centered * 3 * conUiScale(),
        y: g.y - (s.rect.height / s.rect.width) * stackW / 2 + centered * 2 * conUiScale(),
        rotation: centered * 2.6,
        scale: stackScale,
        duration: gather,
        ease: 'power2.inOut',
      }, i * stagger);
    });
    const gathered = (n - 1) * stagger + gather;
    // The confirmation pulse — the stack acknowledges the collect.
    tl.to(spawned.map((s) => s.el), {scale: stackScale * 1.06, duration: motionMs(80) / 1000, yoyo: true, repeat: 1, ease: 'power1.inOut'}, gathered + 0.02);
    // The stack goes home as ONE object.
    tl.to(spawned.map((s) => s.el), {y: `+=${420 * conUiScale()}`, rotation: '-=3', scale: stackScale * 0.8, duration: motionMs(280) / 1000, ease: 'power2.in'}, gathered + motionMs(210) / 1000);
    tl.to(spawned.map((s) => s.el), {autoAlpha: 0, duration: motionMs(140) / 1000, ease: 'power1.in'}, '<45%');
  }, motionMs(300 + 45 * n + 600));
  cleanup(spawned);
}

/**
 * HERO PICK — the draft choice: the chosen card lifts with the hero rim,
 * holds a readable beat, then departs to the player. The REJECTED cards
 * are the host's cheap CSS discard (applyDiscardExit) — subdued by design.
 */
export async function runHeroPick(source: ExitSource, onLift: () => void): Promise<void> {
  if (consoleReducedMotionActive()) {
    onLift();
    return;
  }
  const spawned = await spawnProxies([source], true, true);
  commitOver([source], onLift);
  if (spawned.length === 0) {
    return;
  }
  const s = spawned[0];
  const p = playerPoint();
  await guarded((done) => {
    const tl = gsap.timeline({onComplete: done});
    // The hero beat: up, slightly larger, rim glowing — "this one".
    tl.to(s.el, {y: s.rect.top - 22, scale: `*=1.07`, rotation: -1.4, duration: motionMs(150) / 1000, ease: 'power2.out'});
    tl.to(s.el, {duration: motionMs(110) / 1000}); // the readable hold
    // The departure to the player.
    tl.to(s.el, {x: s.rect.left + (p.x - s.rect.left) * 0.22, y: p.y, rotation: -6, scale: `*=0.6`, duration: motionMs(360) / 1000, ease: 'power2.in'});
    tl.to(s.el, {autoAlpha: 0, duration: motionMs(150) / 1000, ease: 'power1.in'}, '<55%');
  }, motionMs(800));
  cleanup(spawned);
}

/**
 * CARD HOME — a card that has RECEIVED a resource goes back to where it lives
 * (the iteration «ресурс на карту — один стандарт», TR53): the chosen
 * candidate of a live «on which card» pick, its tokens landed and read, is
 * carried from its slot to its HOME — the ДОП. РЕСУРСЫ satellite's cell of
 * its resource, «your cards with microbes» — on the ONE carry clock, shrinking
 * to the cell's box, and dissolves INTO it on the contact. Never the draft's
 * dive off the bottom of the screen (the owner's photo: «криво наклоняется
 * набок и просто падает внизу»): the card returns to a PLACE the player can
 * see. `home` is read live (the carry retargets on its final stretch); no home
 * on screen → a short settle in place and a quiet dissolve (honest, never a
 * fake destination). `onLift` fires the frame the proxy stands over the slot
 * (the host lets its surface go under it — the result outlives its surface).
 */
export async function runCardHome(source: ExitSource, home: () => DOMRect | undefined, onLift: () => void): Promise<void> {
  if (consoleReducedMotionActive()) {
    onLift();
    return;
  }
  const spawned = await spawnProxies([source], true, true);
  commitOver([source], onLift);
  if (spawned.length === 0) {
    return;
  }
  const s = spawned[0];
  const ui = conUiScale();
  const target = home();
  await guarded((done) => {
    const tl = gsap.timeline({onComplete: done, onInterrupt: done});
    const naturalH = s.rect.height / (s.rect.width / CARD_NATURAL_W);
    const fromScale = s.rect.width / CARD_NATURAL_W;
    // The pick-up: a hair off the table, level — the card is taken, not thrown.
    const lift = 10 * ui;
    tl.to(s.el, {y: s.rect.top - lift, scale: fromScale * 1.03, duration: motionMs(110) / 1000, ease: 'power2.out'});
    if (target === undefined || target.width < 4 || target.height < 4) {
      tl.to(s.el, {y: `+=${14 * ui}`, scale: fromScale * 0.94, autoAlpha: 0, duration: motionMs(220) / 1000, ease: 'power2.in'});
      return;
    }
    // Into the cell: the card's box shrinks onto the cell's (fit by height — the cell is a squat chip), centred.
    const toScale = Math.max(0.06, Math.min(target.width / CARD_NATURAL_W, target.height / naturalH));
    const toX = target.left + target.width / 2 - (CARD_NATURAL_W * toScale) / 2;
    const toY = target.top + target.height / 2 - (naturalH * toScale) / 2;
    const dist = Math.hypot(toX - s.rect.left, toY - s.rect.top);
    const carry = motionMs(420 * Math.max(0.75, Math.min(1.2, 0.6 + dist / (1400 * ui)))) / 1000;
    addCardCarry(tl, tl.duration(), s.el, {
      naturalH,
      from: {x: s.rect.left, y: s.rect.top - lift, scale: fromScale * 1.03},
      to: {x: toX, y: toY, scale: toScale},
      duration: carry,
      sag: Math.min(dist * 0.08, 60 * ui),
      ease: 'power2.inOut',
      retarget: () => {
        const live = home();
        if (live === undefined || live.width < 4) {
          return undefined;
        }
        return {
          left: live.left + live.width / 2 - (CARD_NATURAL_W * toScale) / 2,
          top: live.top + live.height / 2 - (naturalH * toScale) / 2,
          width: CARD_NATURAL_W * toScale,
        };
      },
    });
    // The contact: the card goes INTO its cell — a short dissolve on the cell, never a fall past it.
    tl.to(s.el, {autoAlpha: 0, duration: motionMs(120) / 1000, ease: 'power1.in'}, `>-${motionMs(60) / 1000}`);
  }, motionMs(110 + 520 + 120) + 600);
  cleanup(spawned);
}

export type DraftPickHandle = {
  /** Jump to the final state (all landings revealed, onDone fired). */
  skip: () => void,
};

export type DraftPickToTrayArgs = {
  /** The chosen card(s) with their live strip slots (multi-keep drafts). */
  picks: ReadonlyArray<ExitSource>,
  /** The tray landing slot for a card (polled until mounted + stable). */
  resolveSlot: (name: CardName) => HTMLElement | null,
  /** Fires ONCE, the frame the first proxy stands ready (host submits). */
  onLift: () => void,
  /** A card touched down — the host reveals its tray slot (once per card). */
  onLanded: (name: CardName) => void,
  /** The whole beat is over (fires exactly once, on every path). */
  onDone: () => void,
};

/**
 * ⚠️ Settles on INTERRUPT as well as completion. GSAP fires `onComplete` only
 * for a natural finish, so a killed tween (unmount, `killTweensOf`, overwrite)
 * leaves a bare `onComplete` promise pending forever — and an `await` that
 * never returns strands whatever bookkeeping its `finally` was going to undo.
 * Same rule `holdForGsapAnimation` documents for the animation-hold registry.
 */
function tween(el: HTMLElement, vars: gsap.TweenVars): Promise<void> {
  return new Promise((done) => {
    const settle = () => done();
    gsap.to(el, {...vars, onComplete: settle, onInterrupt: settle});
  });
}

/**
 * THE DRAFT PICK BEAT — the chosen card is a HERO that physically joins
 * the player's drafted pile: lift + readable rim beat over the strip, then
 * a shrinking arc INTO the tray slot (held empty until touchdown — the
 * real mini-card materializes exactly under the proxy). Multi-keep drafts
 * stagger their heroes; the rejected cards are the host's cheap CSS
 * discard, sequenced under the hero. Submit fires at onLift — the game
 * flow is never delayed behind the cinematic.
 */
export function runDraftPickToTray(args: DraftPickToTrayArgs): DraftPickHandle {
  let skipped = false;
  let doneFired = false;
  const landed = new Set<CardName>();
  let spawnedAll: Array<Spawned> = [];
  // THE CARRIES IN THE AIR: each tweens its own `drive` (`cardCarry.ts`), never the proxy, so the kill of the proxies'
  // tweens never reached one. Every ending of the run kills them (`finish`), and the kill settles the run's wait on each
  // (its interrupt). Before, the wait stood until the carry ran out on GSAP's clock (never, on a page that does not
  // paint), and the carry flew on with a card the run had ended and asked the host for its slot.
  const carries = new Set<gsap.core.Timeline>();
  /**
   * THE RUN'S OWN SCOPE (`scene:card-exit-draft-pick`, in the session that stands) — its safety is the run's guarantee,
   * and every wait of the run (the stagger, the tray slot's measure, the carry) is a wait of it: every ending of the run
   * (`finish` — its skip, its safety, the game screen leaving) ends them at once. Before, the slot's measure was a look
   * of its own that went on asking the host for its slot after the run was over.
   */
  const beat = consoleSessionScope().open('scene', 'card-exit-draft-pick');

  const land = (name: CardName) => {
    if (!landed.has(name)) {
      landed.add(name);
      args.onLanded(name);
    }
  };
  const finish = () => {
    if (doneFired) {
      return;
    }
    doneFired = true;
    carries.forEach((tl) => tl.kill());
    carries.clear();
    args.picks.forEach((p) => land(p.name));
    cleanup(spawnedAll);
    beat.end();
    args.onDone();
  };
  /** The run is over: its host skipped it, or its safety ended it (its budget, the game screen leaving). */
  const over = () => skipped || doneFired;

  if (consoleReducedMotionActive()) {
    args.onLift();
    finish();
    return {skip: () => finish()};
  }

  // (The budget already covers the slot's measure standing to its bound under the take: 2 s + the carry + the fade.)
  const totalBudget = motionMs(150 + 110 + 440 + 160) + 900 + motionMs(90) * args.picks.length + 1200;
  const safety = beat.guarantee(totalBudget, 'the cards\' exit to the tray', finish);

  const run = async () => {
    // holdSource: the strip slot empties the FRAME its proxy stands over it
    // (before paint) — no double-vision, and no reliance on the 240ms
    // table-beat fade (which would otherwise show the source fading UNDER
    // the already-flying proxy). The round is over for these cards; the
    // frame swap replaces the set.
    spawnedAll = await spawnProxies(args.picks, true, true);
    commitOver(args.picks, args.onLift);
    if (spawnedAll.length === 0 || skipped) {
      safety();
      finish();
      return;
    }
    // BORN, THEN FLOWN (`cardFlight/birthFrame.ts`) — the submit has fired; only the motion waits for its frame.
    await birthFrame('the birth frame of a draft pick');
    if (skipped || doneFired) {
      return;
    }
    const ui = conUiScale();
    await Promise.all(spawnedAll.map(async (s, i) => {
      const name = args.picks[i]?.name;
      if (name === undefined) {
        return;
      }
      if (i > 0) {
        await span(motionMs(90) * i, beat);
      }
      if (over()) {
        return;
      }
      // THE PICK IS ONE GESTURE — take blends into the carry, never
      // take → FULL STOP → carry (the measured «дёрганый» beat: the card
      // came to a dead stop in mid-air and re-accelerated on four unrelated
      // ease clocks). The slot's measure runs UNDER the take, not after it.
      const lift = 22 * ui;
      const takeP = tween(s.el, {y: s.rect.top - lift, scale: '*=1.06', rotation: -1.6, duration: motionMs(150) / 1000, ease: 'power2.out'});
      const rect = await landingSlot(beat, 'the tray slot of a draft pick standing still', () => args.resolveSlot(name));
      await takeP;
      if (over()) {
        return;
      }
      if (rect === undefined) {
        // No believable tray slot — reveal honestly + a quiet dive out.
        land(name);
        await tween(s.el, {y: `+=${26 * ui}`, scale: '*=0.92', autoAlpha: 0, duration: motionMs(200) / 1000, ease: 'power2.in'});
        return;
      }
      // ONE low-arc carry on ONE clock (the tabletop grammar, shared with
      // the research rise — cardCarry.ts): the residual take-lift IS the
      // arc's start, the CENTRE rides the curve (no top-left slide as the
      // card shrinks), and the destination is re-read at 80% with the
      // difference ramping in over the final fifth (a keep-2 shelf re-fits
      // when the first card lands).
      const scaleFrom = Number(gsap.getProperty(s.el, 'scale')) || (s.rect.width / CARD_NATURAL_W);
      const scaleTo = rect.width / CARD_NATURAL_W;
      const dist = Math.hypot(rect.left - s.rect.left, rect.top - (s.rect.top - lift));
      const carry = motionMs(430 * Math.max(0.68, Math.min(1.16, 0.62 + dist / (1100 * ui)))) / 1000;
      const rotFrom = Number(gsap.getProperty(s.el, 'rotation')) || 0;
      const tl = gsap.timeline();
      addCardCarry(tl, 0, s.el, {
        naturalH: s.rect.height / (s.rect.width / CARD_NATURAL_W),
        from: {x: s.rect.left, y: s.rect.top - lift, scale: scaleFrom},
        to: {x: rect.left, y: rect.top, scale: scaleTo},
        duration: carry,
        sag: Math.min(dist * 0.06, 46 * ui),
        rotFrom,
        retarget: () => {
          const live = args.resolveSlot(name)?.getBoundingClientRect();
          return live !== undefined ? {left: live.left, top: live.top, width: live.width} : undefined;
        },
      });
      // A MOTION of the kernel (it settles on the carry's end AND its interrupt), a wait of the run as its safety is; its
      // bound is the run's own budget, so the safety (armed first) is what ends it, by killing the carry.
      carries.add(tl);
      await beat.wait(motion('the carry of a draft pick to its tray slot', tl), {
        bound: {ms: totalBudget, quiet: 'the run\'s safety ends it first — it kills the carry'},
      });
      carries.delete(tl);
      if (over()) {
        return;
      }
      // No-dip handoff: the real mini-card SNAPS visible under the
      // still-opaque proxy (the tray slot has no opacity transition), then
      // the proxy fades ON TOP — the combined image never dims, and the
      // copies' small shadow difference dissolves instead of popping.
      land(name);
      await tween(s.el, {autoAlpha: 0, duration: motionMs(120) / 1000, ease: 'power1.out'});
    }));
    safety();
    finish();
  };
  void run();

  return {
    skip: () => {
      skipped = true;
      safety();
      spawnedAll.forEach((s) => gsap.killTweensOf(s.el));
      finish();
    },
  };
}

/**
 * DISCARD EXITS IN FLIGHT — the join term the scene lease reads: while ANY
 * rejected-card dissolve is still playing, the previous card stage has not
 * visually finished, so the NEXT batch may not take the scene. Counted per
 * run (starts at apply, ends when the LAST element's animation ends), with
 * the same bounded rAF-stall net every director beat carries — a stuck
 * count would hold the scene lease forever, which is worse than a beat cut
 * a frame early.
 *
 * ⚠️ A REF, never a plain `let`: the shell's reveal exit barrier is a CACHED computed over `cardExitBusy`, and a run
 * ending with every other term of the barrier already idle wrote nothing reactive — the barrier stayed true, the drawn
 * batch never mounted and its `reveal` block held the grid dark until a 4 s net (`reactivityWitness.ts`).
 */
const discardExitRuns = ref(0);

export const cardExitBusy = reactivePredicate('card-exit-busy', () => discardExitRuns.value > 0);

/**
 * THE REJECT MARK — an ATTRIBUTE, never a class (FLAKE ZERO, 2026-11-16).
 * The rejected elements are most often the host's SLOTS (`.con-cards__slot`,
 * a `v-for` row whose classes are BOUND — focused / picked / dim / held), and
 * the very commit that starts the exit changes those bindings in the same
 * task (`picks = [name]` turns `--dim` on, a multi-keep draft drops
 * `--focused`). On a NON-ROOT element a Vapor class binding that changes
 * writes `className` WHOLE (`runtime-vapor` `setClass`): a `con-exit-reject`
 * added there was wiped before any frame — the tumble never played, no
 * `animationend` came, and the run held `cardExitBusy` to its safety net.
 * A host that hands over the CARD FACE instead (`.pcard`, a component root,
 * patched incrementally) is served by the same attribute. Two values:
 * `tumble` (the keyframes, `console_card_deal.less`) and `held` (reduced
 * motion — gone at once, the slot drawn empty like `.con-deal-hold`).
 */
export const DISCARD_EXIT_ATTR = 'data-exit-reject';
export type DiscardExitMark = 'tumble' | 'held';

/** Mark an element as leaving the table the discard's way. */
function markDiscardExit(el: HTMLElement, mark: DiscardExitMark): void {
  el.setAttribute(DISCARD_EXIT_ATTR, mark);
}

/** Bring a rejected element back (a recovered pick — the round is offered again). */
export function clearDiscardExit(el: HTMLElement): void {
  el.removeAttribute(DISCARD_EXIT_ATTR);
  el.style.removeProperty('animation-delay');
}

/**
 * The subdued DISCARD of non-chosen cards — a cheap CSS animation on the
 * REAL slots (the reject mark + per-slot delay), never proxies: they drift toward
 * the discard side and fade, clearly secondary to the hero/collect. The
 * `forwards` fill keeps them hidden until the frame swap replaces them.
 *
 * RESOLVES when the run's LAST animation has actually ENDED (per-element
 * `animationend`, joined) — the completion the deck pick's commit hold and
 * the scene lease wait on. One finished card never releases the batch.
 *
 * `press` — the ticket of the press these cards leave with, when they leave AFTER it was sent: refused meanwhile, they stay.
 */
export function applyDiscardExit(els: ReadonlyArray<HTMLElement>, opts?: {stepMs?: number, delayMs?: number, press?: SourcesTicket}): Promise<void> {
  if (els.length > 0) {
    const giveBack = () => els.forEach(clearDiscardExit); // (the rejected cards of an answer that did not land are the question's again)
    if (opts?.press === undefined) {
      leavesWithThePress(giveBack);
    } else if (!opts.press.leave(giveBack)) {
      return Promise.resolve();
    }
  }
  if (consoleReducedMotionActive() || els.length === 0) {
    els.forEach((el) => markDiscardExit(el, 'held'));
    return Promise.resolve();
  }
  const step = opts?.stepMs ?? 24;
  // `delayMs` sequences the read: the HERO beat lands first, THEN the
  // rejected cards start tumbling — the eye follows one thing at a time.
  const base = opts?.delayMs ?? 0;
  discardExitRuns.value++;
  const waits = els.map((el, i) => new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        el.removeEventListener('animationend', onEnd);
        net();
        resolve();
      }
    };
    const onEnd = (ev: AnimationEvent) => {
      if (ev.target === el) {
        finish();
      }
    };
    el.addEventListener('animationend', onEnd);
    // The bounded net: a hidden/unmounted element fires no animationend.
    const net = consoleSessionScope().guarantee(motionMs(base + i * step + 300) + 1200, 'cardExitDirector: a beat\'s safety', finish);
    el.style.animationDelay = `${motionMs(base + i * step)}ms`;
    markDiscardExit(el, 'tumble');
  }));
  return Promise.all(waits).then(() => {
    discardExitRuns.value = Math.max(0, discardExitRuns.value - 1);
  });
}

export type TransferArgs = {
  name: CardName,
  /** Where the card starts (live slot element). */
  from: HTMLElement,
  /** Resolve the landing slot (polled until mounted + stable). */
  resolveTo: () => HTMLElement | null,
  /** Hold/release the DESTINATION slot while the proxy is in flight. */
  holdTarget?: boolean,
  /**
   * Hold the SOURCE slot for the flight's duration (released at the end):
   * the card visibly LEAVES the table while its proxy travels — no
   * double-vision — and honestly reappears afterwards (e.g. the hand card
   * behind the composer backdrop: playing isn't committed yet).
   */
  holdFrom?: boolean,
  /**
   * Fires with the PROXY ELEMENT the moment it stands over the source —
   * the one place a caller may dress the flight (a commit ring, a spawn
   * lift) without owning the proxy's lifecycle. A short spawn tween it
   * starts is superseded by the main flight on the shared axes (the flight
   * is created later, so its per-frame writes win), which lets a lift blend
   * into the travel instead of completing as a separate move.
   */
  onSpawn?: (el: HTMLElement) => void,
  /** Fires once the proxy stands over the source (host updates state). */
  onLift?: () => void,
  /**
   * Fires the frame the proxy TOUCHES DOWN (right before its cross-fade)
   * — hosts that keep the destination hidden via their OWN reactive state
   * (Vue-managed holds are patch-proof, classList isn't) reveal it here so
   * the card materializes exactly under the proxy. Guaranteed to fire once
   * on EVERY path (landing, dive fallback, safety timeout).
   */
  onTouchdown?: () => void,
};

/**
 * TRANSFER — slot → slot (hand → play-modal card slot, and the reverse on
 * cancel). The deal-style handoff: the destination is HELD empty while the
 * proxy flies, revealed UNDER the proxy on touchdown, then the proxy
 * cross-fades out — one continuous materialization, the same language as
 * the fullscreen → modal handoff. An unresolvable/unstable destination
 * degrades to the dive-away exit (never a stuck proxy, never a fake slot).
 */
export async function runCardTransfer(args: TransferArgs): Promise<void> {
  if (consoleReducedMotionActive()) {
    args.onLift?.();
    args.onTouchdown?.();
    return;
  }
  const spawned = await spawnProxies([{name: args.name, el: args.from}], false);
  if (spawned.length > 0) {
    args.onSpawn?.(spawned[0].el);
  }
  args.onLift?.();
  if (spawned.length === 0) {
    return;
  }
  const s = spawned[0];
  let held: HTMLElement | null = null;
  let heldFrom: HTMLElement | null = null;
  let touched = false;
  const touchdown = () => {
    if (!touched) {
      touched = true;
      args.onTouchdown?.();
    }
  };
  if (args.holdFrom === true) {
    heldFrom = args.from.querySelector<HTMLElement>(':is(.card-container, .pcard)') ?? args.from;
    heldFrom.classList.add(HOLD_CLASS);
  }
  // Pre-hold the destination in the SAME flush (before its first paint):
  // the landing slot's own card must never flash before the proxy arrives.
  if (args.holdTarget === true) {
    const pre = args.resolveTo();
    const preCard = pre !== null ? (pre.querySelector<HTMLElement>(':is(.card-container, .pcard)') ?? pre) : null;
    if (preCard !== null) {
      held = preCard;
      preCard.classList.add(HOLD_CLASS);
    }
  }
  // THE LANDING SLOT IS A WAIT OF THE BEAT (`guarded` hands it over): the beat's safety — its budget, or the game screen
  // leaving — ends the measure with it. The look used to be a poll of its own that outlived the safety: after the safety
  // path had released the destination, it could still find the slot standing, hide it again (`HOLD_CLASS`) and fly a
  // proxy that had already been taken off the layer. The safety's budget gives the measure its whole bound on top of
  // the flight's own (a slot that stands only late is landed, never cut by the safety under its fade).
  await guarded(async (done, beat) => {
    /** The slot the measure looked at last — the one whose card stood still. */
    let seen: HTMLElement | null = null;
    const r = await landingSlot(beat, 'the landing slot of a card transfer standing still', () => {
      seen = args.resolveTo();
      return seen;
    });
    if (beat.ended !== undefined) {
      return; // the beat is over (its safety, the game screen leaving): nothing of it acts after its release
    }
    if (r === undefined) {
      touchdown(); // no believable slot — reveal the host state honestly
      const tl = gsap.timeline({onComplete: done});
      tl.to(s.el, {y: `+=${26 * conUiScale()}`, scale: '*=0.92', autoAlpha: 0, duration: motionMs(200) / 1000, ease: 'power2.in'});
      return;
    }
    const card = cardIn(seen);
    if (args.holdTarget === true && card !== null && held !== card) {
      held?.classList.remove(HOLD_CLASS);
      held = card;
      card.classList.add(HOLD_CLASS);
    }
    const scale = r.width / CARD_NATURAL_W;
    const tl = gsap.timeline({onComplete: done});
    tl.to(s.el, {
      x: r.left, y: r.top, scale, rotation: 0,
      duration: motionMs(340) / 1000,
      ease: 'power3.inOut',
    });
    tl.call(() => {
      held?.classList.remove(HOLD_CLASS);
      touchdown();
    });
    tl.to(s.el, {autoAlpha: 0, duration: motionMs(130) / 1000, ease: 'power1.out'});
  }, LANDING_SLOT_BOUND_MS + motionMs(340) + 900);
  if (held !== null) {
    (held as HTMLElement).classList.remove(HOLD_CLASS); // safety-path release
  }
  heldFrom?.classList.remove(HOLD_CLASS);
  touchdown(); // safety: the reveal callback never strands host state
  cleanup(spawned);
}

/**
 * DEPART — the play-confirm SUCCESS finale: the card lifts OFF the modal
 * toward the board above ("played onto the table"), never a fake return
 * to a hand it already left.
 */
export async function runCardDepart(source: ExitSource): Promise<void> {
  if (consoleReducedMotionActive()) {
    return;
  }
  // holdSource: hide the composer card the frame the proxy stands over it —
  // the modal is closing (pendingPlayCard cleared) but the two must never
  // both paint (double-vision during the close race).
  const spawned = await spawnProxies([source], false, true);
  if (spawned.length === 0) {
    return;
  }
  const s = spawned[0];
  await guarded((done) => {
    const tl = gsap.timeline({onComplete: done});
    tl.to(s.el, {y: s.rect.top - 110 * conUiScale(), scale: '*=0.82', rotation: 1.6, duration: motionMs(300) / 1000, ease: 'power2.in'});
    tl.to(s.el, {autoAlpha: 0, duration: motionMs(140) / 1000, ease: 'power1.in'}, '<40%');
  }, motionMs(650));
  cleanup(spawned);
}
