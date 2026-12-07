/*
 * CARD DEAL SEQUENCE — the reactive glue between a console card surface
 * (ConsoleStartScene / ConsoleTaskHost) and the GSAP deal director.
 *
 * One instance per host component (created in data(), disposed in
 * beforeUnmount). It owns the deal lifecycle:
 *
 *  prepare(dealKey, cardNames)  — SYNCHRONOUS, called from a pre-flush
 *      watcher on the prompt identity, BEFORE the new frame paints. Decides
 *      whether a cinematic runs (reduced motion → no; already dealt → no)
 *      and, when it does, arms the HOLD state in the same render pass so
 *      the real cards mount hidden — zero first-frame flash, zero layout
 *      shift (the grid is final from frame one).
 *
 *  launch(opts)                 — after the frame settled (nextTick +
 *      swap-transition delay), measures the real slots (a wait of the
 *      deal's own hold — it ends with the deal) and starts the director.
 *      A degenerate measure (JSDOM, zero rects, missing layer) finishes
 *      once its looks run out — a held slot can never strand the prompt.
 *
 *  skip()                       — any gamepad press mid-deal jumps to the
 *      final state (the host swallows that press).
 *
 * While `state.active` the host: renders ConsoleCardDealLayer, holds its
 * slots via `isHeld(key)`, advertises ONLY the skip hint in the command
 * bar, and suppresses the focus frame — the action bar never promises a
 * selection that isn't interactive yet.
 */

import {reactive} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {preloadPremiumCardArt} from '@/client/cards/cardArt';
import {restingRectOf} from '@/client/console/cardFlight/landingRect';
import {AnimationHold, beginAnimationHold} from '@/client/components/presentation/animationHold';
import {consoleReducedMotionActive, REDUCED_MOTION_CAP_MS} from '@/client/console/composables/useConsoleReducedMotion';
import {shouldRunDealOnce} from '@/client/console/cardDeal/cardDealMemory';
import {dealTimings, REDUCED_REVEAL_STEP_MS, riseTimings} from '@/client/console/cardDeal/cardDealModel';
import {DealHandle, DealTargetRect, runCardDealTimeline} from '@/client/console/cardDeal/cardDealDirector';
import {runCardRiseTimeline} from '@/client/console/cardDeal/cardRiseDirector';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {PROBE_TICK_FALLBACK_MS} from '@/client/console/probeTick';
import {FlowScope, frames} from '@/client/console/kernel/flowScope';

/**
 * The RESEARCH-RISE variant (the draft→research transition): instead of
 * dealing from the deck, the proxies RISE from the drafted tray's slot
 * rects into the strip slots — the pile physically becomes the research
 * row. Same lifecycle, same skip/hold contract as the deck deal.
 */
export type RiseLaunchExtras = {
  /** Tray slot rects per card (same order as slotCards). */
  sources: ReadonlyArray<DealTargetRect>,
  /** Indices of cards that ARRIVE first (lane → tray, flipping). */
  arrivals: ReadonlyArray<number>,
  /** The receive-lane point an arriving card enters from (the neighbour
   *  who passed it) — the deck anchor is only the fallback. */
  arrivalOrigin?: {x: number, y: number},
  /** An arrival landed on the tray (reveal its tray slot + pulse). */
  onArrivalLanded: (index: number) => void,
  /** The full set is on the tray — the «НАБОР СОБРАН» beat. */
  onSetComplete: () => void,
  /** Proxies stand over the pile — the tray empties underneath. */
  onLiftOff: () => void,
  /** The frame materialization beat (host releases the table view). */
  onFrameReveal: () => void,
};

export type DealLaunchArgs = {
  /** The real card elements (`.card-container`) in card order. */
  slotCards: ReadonlyArray<HTMLElement>,
  /** Proxy flyers from ConsoleCardDealLayer (same order). */
  proxies: ReadonlyArray<HTMLElement>,
  /** Deck stack element from the layer. */
  deck: HTMLElement | null,
  /**
   * The REAL physical source of these cards, when there is one.
   *
   * The default dealer is a synthetic bottom-centre point: correct for the
   * opening deal and the research buy, where cards arrive from "the game"
   * rather than from a place on screen. But when the player's own action just
   * took the top card off the HUD project deck, that deck IS on screen with a
   * live rect — dealing from the bottom of the viewport then contradicts what
   * the action said («посмотрите верхнюю карту колоды») and breaks the
   * physical logic the rest of the console keeps.
   *
   * Pass the pile element (`.con-deckstack__pile`) and the cards leave from
   * it. Absent / unmeasurable → the synthetic dealer, unchanged.
   */
  originEl?: HTMLElement | null,
  /**
   * An explicit origin POINT (viewport coords) — wins over `originEl`.
   * For the draft's pass lanes: the lane is a dimensionless anchor span
   * (~2px), so the `originEl` rect guard below rightly rejects it — and
   * the neighbour's packet then dealt from the synthetic bottom-centre
   * dealer while the wait stage had just named the SIDE it comes from.
   */
  originPoint?: {x: number, y: number},
  /**
   * The origin's honest ON-SCREEN card scale (rect width / CARD_NATURAL_W).
   * Pass it when the origin is a real pile shown WITHOUT the synthetic
   * stack sprite (deck: null): the cards then leave at the pile's own size
   * and grow in flight — «взять карту с той колоды», never a full-size
   * card popping out of a small object. Absent → the shared deal scale.
   */
  originScale?: number,
  /** When present, run the RESEARCH RISE instead of the deck deal. */
  rise?: RiseLaunchExtras,
};

/**
 * THE MEASURE OF THE SLOTS — how many looks it may take after the first: layout / fit-zoom may need a few frames to
 * settle. Each look waits for the next frame or, on a page that does not paint, a probe tick's fallback
 * (`PROBE_TICK_FALLBACK_MS`): the twelve probe ticks the measure always took, now waits of the deal's own hold.
 */
const MEASURE_RETRIES = 12;

export type CardDealSequence = ReturnType<typeof createCardDealSequence>;

export function createCardDealSequence() {
  const state = reactive({
    /** A managed cinematic is running — hosts hold slots + swallow input. */
    active: false,
    /** Cards the ACTIVE deal is flying (drives the proxy layer render). */
    cards: [] as Array<CardName>,
    /** Slot keys whose real card has been revealed (hold released). */
    revealed: new Set<string>(),
    /** Bumps per prepared deal (keys the proxy layer). */
    nonce: 0,
  });

  let keys: Array<string> = [];
  let handle: DealHandle | undefined;
  /**
   * The deal whose slots are being measured (its nonce) and the elements the measure reads — a launch asked again while
   * it measures hands it the fresh ones. `undefined` once the measure has ended, or the deal it measured has.
   */
  let measure: {nonce: number, args: DealLaunchArgs} | undefined;
  /** The reduced-motion reveals still owed (their disarms) — GUARANTEED releases of the session (PLAN §10 · C1). */
  let reducedTimers: Array<() => void> = [];
  /** Presentation hold for the whole cinematic (finish() is the ONE funnel
   *  every exit path — onDone, skip, dispose, degenerate measure — runs
   *  through, so the release can never be missed). 'notification-only': the
   *  deal plays INSIDE the task host / start scene — a blocking hold would
   *  unmount its own stage. */
  let presentationHold: AnimationHold | undefined;

  // Only a slot of THIS deal is held: a deal that GREW in place (a tender's +2 / +3 / +4) deals its new slots only, and
  // a card already lying on the table read «held» too — the whole row vanished under the flight and came back with it,
  // which read as every card being dealt again (the owner's frames of 2026-11-09).
  const isHeld = (key: string): boolean => state.active && keys.includes(key) && !state.revealed.has(key);

  const finish = () => {
    keys.forEach((k) => state.revealed.add(k));
    state.active = false;
    state.cards = [];
    handle = undefined;
    measure = undefined;
    presentationHold?.release();
    presentationHold = undefined;
  };

  /**
   * Reduced-motion variant: no proxies, no flight — the real slots reveal
   * in a short stagger capped well under REDUCED_MOTION_CAP_MS, riding the
   * slot's own opacity transition. Input is NOT gated (active flips off
   * immediately) — reduced motion never delays interactivity.
   */
  const runReduced = () => {
    const pending = [...keys];
    state.active = false;
    state.cards = [];
    pending.forEach((k, i) => {
      const t = consoleSessionScope().guarantee(Math.min(i * REDUCED_REVEAL_STEP_MS, REDUCED_MOTION_CAP_MS),
        'a slot\'s reduced-motion reveal', () => state.revealed.add(k));
      reducedTimers.push(t);
    });
  };

  /** The measured slots fly: the deck deal, or the research rise. */
  const fly = (args: DealLaunchArgs, targets: Array<DealTargetRect>): void => {
    const {proxies, deck} = args;
    const layerH = window.innerHeight;
    const layerW = window.innerWidth;
    const onReveal = (i: number) => {
      const k = keys[i];
      if (k !== undefined) {
        state.revealed.add(k);
      }
    };
    // The dealer sits bottom-centre, above the command bar band — UNLESS the
    // caller named a real on-screen source, in which case the cards leave
    // from its live centre (the HUD project pile for an action that took the
    // top card). Measured here, at launch, so a scrolled / rescaled HUD can
    // never be dealt from a stale rect; a degenerate rect falls back.
    const originRect = args.originEl?.getBoundingClientRect();
    const deckAnchor = args.originPoint ??
      (originRect !== undefined && originRect.width > 4 ?
        {x: originRect.left + originRect.width / 2, y: originRect.top + originRect.height / 2} :
        {x: layerW / 2, y: layerH - 200});
    const rise = args.rise;
    if (rise !== undefined && rise.sources.length === targets.length) {
      handle = runCardRiseTimeline({
        proxies,
        targets,
        sources: rise.sources,
        arrivals: rise.arrivals,
        arrivalOrigin: rise.arrivalOrigin,
        deck,
        deckAnchor,
        timings: riseTimings(keys.length),
        onArrivalLanded: rise.onArrivalLanded,
        onSetComplete: rise.onSetComplete,
        onLiftOff: rise.onLiftOff,
        onFrameReveal: rise.onFrameReveal,
        onReveal,
        onDone: finish,
      });
      return;
    }
    handle = runCardDealTimeline({
      proxies,
      targets,
      deck,
      deckAnchor,
      originScale: args.originScale,
      timings: dealTimings(keys.length),
      onReveal,
      onDone: finish,
    });
  };

  /**
   * THE MEASURE — a wait of the deal's own HOLD (FREEZE ZERO, stage 3: every wait bounded and owned). RESTING rects: a
   * slot measured while its host zone is still entering yields the box it will SETTLE on, so a launch whose budget runs
   * out on a live entry deals at the resting geometry instead of a mid-flight snapshot (= no snap at the handoff). The
   * layout may not be ready (fit-zoom mid-retry / fonts / a frame swap still in flight): the slots are looked at again —
   * the next frame, or a probe tick's fallback on a page that does not paint — until the rects are non-degenerate AND
   * stable across two consecutive looks. The budget exhausted → a degenerate row reveals instantly (JSDOM / a broken
   * layout), a merely-unstable grid deals on the last look — never a stranded prompt.
   *
   * Its looks re-armed themselves on the session's probe tick before, owned by nobody: a deal that ENDED under its
   * measure (disposed, re-prepared for the next set) kept looking, and its last look then acted on whatever deal stood
   * by then — a measure of the old set's elements finished the NEW deal on the spot (its cards revealed, no flight).
   * Now every look is a wait of the hold that IS this deal's life: whatever ends the deal (`finish` — onDone, skip,
   * dispose, a re-prepare — its hold's ceiling, the game screen leaving) ends the measure with it, and nothing acts.
   */
  const measureThenFly = async (m: {nonce: number, args: DealLaunchArgs}, owner: FlowScope): Promise<void> => {
    let lastSig = '';
    for (let look = 0; ; look++) {
      if (measure !== m) {
        return; // the deal it measured is over
      }
      const {slotCards, proxies} = m.args;
      if (slotCards.length !== keys.length || proxies.length !== keys.length) {
        finish();
        return;
      }
      const targets: Array<DealTargetRect> = slotCards.map((el) => restingRectOf(el));
      const degenerate = targets.some((r) => r.width < 10 || r.height < 10);
      const sig = targets.map((r) => `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}`).join('|');
      if (look >= MEASURE_RETRIES || (!degenerate && sig === lastSig)) {
        measure = undefined;
        if (degenerate) {
          finish();
          return;
        }
        fly(m.args, targets);
        return;
      }
      lastSig = sig;
      const next = await owner.wait(frames(1), {
        bound: {ms: PROBE_TICK_FALLBACK_MS, quiet: 'a probe tick — the next frame, or this on a page that does not paint'},
      });
      if (next.status === 'cancelled' || next.status === 'cycle') {
        return; // the deal's hold ended under the look: the deal is over, nothing acts
      }
    }
  };

  return {
    state,
    isHeld,

    /**
     * Decide + arm, synchronously (pre-paint). Returns true when a managed
     * cinematic will run and the host must call launch() after settle.
     */
    prepare(dealKey: string, cardNames: ReadonlyArray<CardName>, slotKeys: ReadonlyArray<string>): boolean {
      this.dispose();
      state.revealed = new Set<string>();
      keys = [...slotKeys];
      if (cardNames.length === 0 || typeof window === 'undefined') {
        finish();
        return false;
      }
      if (!shouldRunDealOnce(dealKey)) {
        finish();
        return false;
      }
      if (consoleReducedMotionActive()) {
        runReduced();
        return false;
      }
      state.active = true;
      state.cards = [...cardNames];
      state.nonce++;
      // Warm the art at ARM time (fetch + decode — the FaceLite parity
      // contract): the launch is ≥300ms away, so by the first flight both
      // the flying face and the landed card paint instantly. Without it a
      // freshly-dealt card flew with a blank middle and the real card
      // finished loading its art on the table (seen at 12fps as a bare
      // frame with only the header populated).
      preloadPremiumCardArt(cardNames);
      presentationHold?.release();
      // THE CEILING ENDS THE WEDGE, NOT JUST THE COUNT: a deal whose timeline never reported `onDone` runs its own
      // skip (jump to the final state) and, if that too is lost, the dispose funnel — every slot revealed, the input
      // gate open. Keyed on THIS deal's nonce: a late expire never ends a newer deal.
      const dealNonce = state.nonce;
      presentationHold = beginAnimationHold('card-deal', {
        scope: 'notification-only',
        diagnose: () => ({cards: state.cards.length, revealed: state.revealed.size, launched: handle !== undefined}),
        expire: () => {
          if (!state.active || state.nonce !== dealNonce) {
            return;
          }
          console.warn('[cardDealSequence] card deal: outlived its ceiling — ended');
          handle?.skip();
          if (state.active && state.nonce === dealNonce) {
            handle?.kill();
            finish();
          }
        },
      });
      return true;
    },

    /**
     * Measure + run (host calls after nextTick + swap-transition delay). The first look is taken in this very call; the
     * measure then stands as a wait of the deal's hold (`measureThenFly`). Asked again while it measures, the measure
     * reads the elements of the LATEST ask — never a second measure beside the first.
     */
    launch(args: DealLaunchArgs): void {
      if (!state.active || handle !== undefined) {
        return;
      }
      if (measure !== undefined && measure.nonce === state.nonce) {
        measure.args = args;
        return;
      }
      const owner = presentationHold?.scope;
      if (owner === undefined) {
        finish();
        return;
      }
      const m = {nonce: state.nonce, args};
      measure = m;
      void measureThenFly(m, owner);
    },

    /** Any input mid-deal: jump to the final state (host swallows the press). */
    skip(): void {
      if (handle !== undefined) {
        handle.skip();
      } else if (state.active) {
        finish();
      }
    },

    /** Unmount / re-prepare: tear down timers + timeline. */
    dispose(): void {
      reducedTimers.forEach((disarm) => disarm());
      reducedTimers = [];
      if (handle !== undefined) {
        handle.kill();
        handle = undefined;
      }
      if (state.active) {
        finish();
      }
      measure = undefined;
    },
  };
}
