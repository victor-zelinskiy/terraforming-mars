/*
 * @console-shared LIVE — console native stands on this file.
 *
 * BATCH ARRIVAL — N cards physically leave the HUD project deck and land in N
 * PREPARED slots, opening on the way.
 *
 * This is the director half of `consoleCardArrival` (the pure plan). It moves
 * elements; every millisecond and every decision about WHEN comes from the
 * plan, and the card-opening motion itself is the fork's ONE premium turn
 * (`cardDeal/premiumTurn`) — the same function the deck-draw cinematic plays,
 * not a look-alike copy.
 *
 * ── THE CONTRACT ───────────────────────────────────────────────────────────
 *  · The batch's COUNT, its slots and its layout are decided BEFORE the first
 *    frame. Nothing is measured again once the flight starts.
 *  · Every card is its OWN object from the pile onward: its own launch time,
 *    its own trajectory, its own destination. A batch never divides in mid-air
 *    and a card is never conjured after another one has arrived.
 *  · The cards are born as a compact fanned STACK on the pile (arrivalSourceFan)
 *    and separate immediately, so the count is legible inside the first quarter
 *    of the scene.
 *  · The turn RIDES the trajectory. `in-flight-reveal` cards land face-up; a
 *    post-landing flip in that mode is a bug, not a fallback.
 *  · `awaiting-data` cards fly as backs to their real slots and wait THERE.
 *    When the answer lands, each card individually takes whichever opening is
 *    still visually continuous: still early enough → the normal in-flight turn
 *    on the rest of its own path; already committed → a short in-place cascade.
 *    A card never returns to a previous orientation, never re-launches and is
 *    never swapped for another element.
 *  · `onSettled` fires once, when the LAST card has finished arriving AND
 *    opening. It is the flow's completion signal — the caller opens input on
 *    it, never on a timer.
 *
 * Idioms shared with every other flight director in this fork: natural-width
 * (CARD_NATURAL_W) proxies with `transformOrigin: 'top left'` so a landing
 * scale maps onto a real slot rect pixel-true; a two-channel arc (lateral
 * `power1.inOut` + vertical `power3.out`) instead of a path plugin; `rotateY
 * 180` = back showing; deterministic jitter (the fork bans Math.random here).
 */

import {gsap} from 'gsap';
import {CARD_NATURAL_W} from '@/client/console/cardDeal/cardDealModel';
import {DEAL_TURN_GLINT, addPremiumTurn} from '@/client/console/cardDeal/premiumTurn';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {runDeckSettleTick} from '@/client/console/deckDraw/deckDrawDirector';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {restingRectOf} from '@/client/console/surfaceMotion/workspaceDescend';
import {deckPeelDy} from '@/client/console/deckDraw/deckPeel';
import {probeTick} from '@/client/console/probeTick';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {
  CardArrivalMode, CardArrivalPlan, CardArrivalTimings, arrivalSourceFan,
  cardArrivalTimings, planCardArrival, reducedCardArrivalTimings,
} from '@/client/console/consoleCardArrival';

/** The HUD project-deck pile — the physical source of every deck flight. */
const DECK_SEL = '.con-deckstack__pile';

/** Safety: force-settle even if GSAP stalls (a backgrounded tab). */
const SAFETY_MS = 9000;

/** BASE ms → seconds, through the fork-wide speed preset. */
function s(ms: number): number {
  return motionMs(ms) / 1000;
}

/**
 * Deterministic per-card tilt, stable across re-runs — the SAME function and
 * the SAME magnitude the deck-draw cinematic uses (`deckDrawDirector`), so a
 * batch coming off the pile and a single search card coming off the pile are
 * physically the same object. This used to be a louder copy (a wider spread,
 * then multiplied by 1.6 instead of 0.5 at birth), and the difference read as
 * scattered cards rather than a stack being dealt.
 */
function jitterDeg(index: number): number {
  const magnitude = 1.5 + ((index * 137) % 5) * 0.6;
  return (index % 2 === 0 ? -1 : 1) * magnitude;
}

/** The flyer pair of one card: the fixed proxy chassis and its flip child. */
export type BatchArrivalCard = {proxy: HTMLElement, flip: HTMLElement};

/**
 * WHERE THE RUN LEAVES FROM when it is not the HUD deck («ОДНО ДЕЙСТВИЕ — ОДИН ЗАБОР», the assembly scene): a
 * trigger card's printed draw icon (`card`), a board cell's printed card bonus (`cell`). The cards are born on that
 * rect (as small as it is — the icon deals them, they grow on the way), peel off it the same way they peel off the
 * pile, and no deck settle-tick plays (nothing left the pile physically — the counter still ticks, the number is the
 * truth of the whole batch).
 */
export type ArrivalOrigin = {rect: {left: number, top: number, width: number, height: number}, kind: 'card' | 'cell'};

export type BatchArrivalHandle = {
  /**
   * The server's answer landed — the faces exist. Safe to call at any time,
   * including before launch or after everything has settled.
   */
  notifyPayload(): void;
  /** Where the scene currently is (observability + the caller's own gating). */
  readonly plan: CardArrivalPlan;
  /** Abort (phase cancelled / unmount): kills every tween, fires nothing. */
  kill(): void;
};

export type BatchArrivalArgs = {
  /** One entry per card, in batch order. */
  cards: ReadonlyArray<BatchArrivalCard>;
  /** The prepared landing slots, in the SAME order. */
  slots: ReadonlyArray<HTMLElement>;
  /** How this batch is allowed to open (see consoleCardArrival). */
  mode: CardArrivalMode;
  /** The run's own place, when it is not the deck (see ArrivalOrigin). */
  from?: ArrivalOrigin;
  /** A card's face became readable (index) — the status may tell the truth. */
  onFaceShown?: (index: number) => void;
  /** The first card has visibly committed to leaving the pile. */
  onDeparted?: () => void;
  /**
   * THIS card has visibly committed to leaving the pile (fires once per card,
   * on its own peel). The deck-draw scene ticks its held counter here, so the
   * number and the physical stack tell the same story card by card.
   */
  onCardPeeled?: (index: number) => void;
  /**
   * Every card has TOUCHED DOWN. In the normal mode this coincides with the
   * settle; in `awaiting-data` it is the honest «the cards are here, the
   * server is not» moment a loading affordance may finally appear on.
   */
  onLanded?: () => void;
  /** Every card has landed AND opened. The flow's completion signal. */
  onSettled: () => void;
};

/**
 * Launch the batch. Returns a handle the caller uses to release the reveal
 * once the payload lands and to abort cleanly.
 */
export function runBatchArrival(args: BatchArrivalArgs): BatchArrivalHandle {
  const {cards, slots, onFaceShown, onDeparted, onLanded, onSettled} = args;
  const n = Math.min(cards.length, slots.length);
  const reduced = consoleReducedMotionActive();
  const t: CardArrivalTimings = reduced ? reducedCardArrivalTimings() : cardArrivalTimings();
  const plan = planCardArrival(n, t, args.mode);

  let dead = false;
  let settled = false;
  let landedAll = false;
  let payloadReady = args.mode === 'in-flight-reveal';
  let safety: (() => void) | undefined;
  /** Cards that still owe an opening (only ever non-empty off the normal mode). */
  const pendingOpen = new Set<number>();
  const timelines: Array<gsap.core.Timeline> = [];
  /** Per-card landing rect + rest scale, kept for the in-place turn. */
  const pose: Array<{scale: number}> = [];
  const shown = new Set<number>();
  let sceneStart = 0;

  const fireFace = (i: number) => {
    if (!dead && !shown.has(i)) {
      shown.add(i);
      onFaceShown?.(i);
    }
  };
  const fireSettled = () => {
    if (!dead && !settled) {
      settled = true;
      safety?.();
      onSettled();
    }
  };
  /** Settled = the last card has touched down AND nothing still owes a turn. */
  const maybeSettle = () => {
    if (landedAll && pendingOpen.size === 0) {
      fireSettled();
    }
  };

  if (typeof window === 'undefined' || n === 0) {
    // No stage to fly on (JSDOM / a degenerate batch): never withhold the
    // outcome behind an animation that cannot run.
    fireSettled();
    return {
      notifyPayload: () => { /* nothing is flying */ },
      plan,
      kill: () => {
        dead = true;
      },
    };
  }

  // The RESTING rects, never the painted ones: the prepared stage is one of the
  // outcome cascade's revealed items, so measuring it mid-entrance aims every
  // card `descendPx(9)` low and leaves `settleBatchProxiesOnto` to travel that
  // offset as a visible last-moment nudge (see `restingRectOf`).
  const slotRects = slots.slice(0, n).map((el) => restingRectOf(el));
  const usable = slotRects.every((r) => r.width >= 10 && r.height >= 10);
  if (!usable) {
    // An unmeasurable stage means the landing rect would be a guess, and a
    // guessed landing is exactly the visible teleport this system exists to
    // remove. Hand over immediately instead of faking a flight.
    cards.slice(0, n).forEach(({proxy}) => gsap.set(proxy, {autoAlpha: 0}));
    // «IMMEDIATELY» IS KEPT ONLY IF NOTHING IS OWED: a batch whose payload is HERE (`in-flight-reveal`) has nobody
    // left to call `notifyPayload` — it stood on the nine-second safety with the proxies hidden and the real cards
    // held, and the caller's own deal ceiling (8 s) ended it first: eight seconds of a shut pad over an empty row
    // (named by the bottle the night the deal's ceiling became a wait of the graph — «WG Project» from the hand,
    // 2026-11-19). It settles in the next task (the caller holds its handle first); only a batch still waiting for
    // its DATA waits — for `notifyPayload`, bounded by the safety.
    safety = consoleSessionScope().guarantee(payloadReady ? 0 : SAFETY_MS, 'consoleBatchArrivalMotion: a beat\'s safety', fireSettled);
    return {
      notifyPayload: () => fireSettled(),
      plan,
      kill: () => {
        dead = true;
        safety?.();
      },
    };
  }

  const deckEl = args.from === undefined ? document.querySelector<HTMLElement>(DECK_SEL) : null;
  const deckRect = args.from !== undefined ? args.from.rect : deckEl?.getBoundingClientRect();
  const hasDeck = deckRect !== undefined && deckRect.width > 4;
  const fan = arrivalSourceFan(n, hasDeck ? deckRect.width : 40);

  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  sceneStart = now();

  cards.slice(0, n).forEach(({proxy, flip}, i) => {
    const beat = plan.beats[i];
    const slotRect = slotRects[i];
    const restScale = Math.max(0.05, slotRect.width / CARD_NATURAL_W);
    const naturalH = slotRect.height / restScale;
    pose[i] = {scale: restScale};

    // Born ON the pile: a compact fanned stack of N physical cards. The fan is
    // what makes «several cards» true from the very first frame instead of a
    // fact the player only learns on arrival.
    const startScale = hasDeck ?
      Math.max(0.04, Math.min(restScale, deckRect.width / CARD_NATURAL_W)) :
      restScale * 0.5;
    const fromCx = (hasDeck ? deckRect.left + deckRect.width / 2 : slotRect.left + slotRect.width / 2) + fan[i].dx;
    const fromCy = (hasDeck ? deckRect.top + deckRect.height / 2 : -naturalH * 0.1) + fan[i].dy;

    // CENTRE-ANCHORED POSE. The proxy's origin is `top left`, so a pose given
    // as a centre must be resolved by hand — and it must be resolved AGAIN for
    // every scale change, which is the whole point of this helper. The peel
    // used to nudge `y` alone while growing the card 12 %: with a top-left
    // origin that slides the visual centre right AND down, so the card crabbed
    // sideways off the pile instead of lifting out of it. That drift is what
    // read as "the cards appear crookedly".
    const at = (cx: number, cy: number, scale: number) => ({
      x: cx - (CARD_NATURAL_W * scale) / 2,
      y: cy - (naturalH * scale) / 2,
    });
    const born = at(fromCx, fromCy, startScale);

    gsap.set(proxy, {
      width: CARD_NATURAL_W,
      height: naturalH,
      transformOrigin: 'top left',
      x: born.x,
      y: born.y,
      scale: startScale,
      rotation: jitterDeg(i) * 0.5,
      autoAlpha: 0,
      zIndex: 10 + i,
    });
    gsap.set(flip, {rotateY: 180, rotateX: 0, z: 0}); // every card leaves face DOWN

    const tl = gsap.timeline({delay: s(beat.atMs)});
    timelines.push(tl);

    // PEEL — the card frees itself from the pile before it travels. Straight
    // DOWN off the stack, into the screen (the pile sits on the top edge —
    // PL-089, `deckPeel.ts`; BOTH axes re-solved for the bigger scale), exactly
    // the deck-draw cinematic's separation, and the pile TICKS as the first
    // card leaves so the deck visibly answers instead of standing inert.
    const peel = at(fromCx, fromCy + deckPeelDy(startScale), startScale * 1.14);
    tl.to(proxy, {
      autoAlpha: 1,
      x: peel.x,
      y: peel.y,
      scale: startScale * 1.14,
      duration: s(beat.peelMs),
      ease: 'power2.out',
    }, 0);
    tl.call(() => {
      if (!dead) {
        if (i === 0) {
          if (deckEl !== null && !reduced) {
            runDeckSettleTick(deckEl, reduced);
          }
          onDeparted?.();
        }
        args.onCardPeeled?.(i);
      }
    }, undefined, s(beat.peelMs * 0.55));

    // TRAVEL — the two-channel arc straight to THIS card's own slot. Lateral
    // and vertical ride different eases so the path bows; the scale grows over
    // the approach so arriving and enlarging are one gesture.
    const travelAt = s(beat.peelMs);
    const travel = s(beat.travelMs);
    tl.to(proxy, {x: slotRect.left, duration: travel, ease: 'power1.inOut'}, travelAt);
    tl.to(proxy, {y: slotRect.top, duration: travel, ease: 'power3.out'}, travelAt);
    // The GROWTH tracks the whole approach (`power1.inOut`), it does not finish
    // early. At `power2.out` a card reached ~95 % of its final size in the first
    // half of the travel and then only slid — and a card that is already its
    // landed size reads as ALREADY THERE, so the rest of the path felt like
    // slack. That is cheap at 700 ms and obvious once the landing cadence
    // stretches the tail card's flight past 800.
    tl.to(proxy, {scale: restScale, duration: travel, ease: 'power1.inOut'}, travelAt);
    tl.to(proxy, {rotation: 0, duration: travel * 0.82, ease: 'power2.out'}, travelAt);

    if (beat.flipAtMs !== undefined && !reduced) {
      // The NORMAL flow: the card tumbles open ON its trajectory and lands
      // face-up. One continuous physical event, never fly-then-flip.
      addPremiumTurn(tl, {
        proxy, flip,
        at: s(beat.flipAtMs - beat.atMs),
        dur: s(beat.flipMs),
        poseScale: restScale,
        push: t.turnPush,
        glintClass: DEAL_TURN_GLINT,
        // ⚠️ The FLIGHT LEG still owns `scale` for this whole window (it is
        // tweening `restScale` on the same proxy), so the turn must not add a
        // second writer: two live tweens on one property fight per tick and the
        // card visibly jitters mid-air. `openPending`'s early branch already
        // knew this; the primary path did not, and spent ~240 ms of every
        // card's flight in that fight.
        settleScale: false,
        onFaceShown: () => fireFace(i),
      });
    } else if (beat.flipAtMs !== undefined) {
      // Reduced motion: an honest short turn on the same leg, no theatrics.
      tl.to(flip, {rotateY: 0, duration: s(beat.flipMs), ease: 'power2.out'}, s(beat.flipAtMs - beat.atMs));
      tl.call(() => fireFace(i), undefined, s(beat.flipAtMs - beat.atMs) + s(beat.flipMs) * 0.5);
    } else {
      // Face-DOWN arrival: this card still owes an opening.
      pendingOpen.add(i);
    }

    // SETTLE — the last tenth of the move, and the part that makes the card
    // TAKE ITS PLACE rather than stop at a coordinate: a few px of weight into
    // the slot, a whisper of compression against it, and whatever depth/tilt
    // the turn was still carrying coming to rest WITH the landing rather than
    // after it. No bounce, no second hop, never a move to another position
    // afterwards — and all of it inside `settleMs`, so the cascade still reads
    // as a layout assembling itself card by card.
    if (!reduced) {
      const give = Math.max(3, 5 * restScale);
      const land = travelAt + travel;
      tl.to(proxy, {y: `+=${give}`, duration: s(t.settleMs * 0.42), ease: 'power2.out'}, land);
      tl.to(proxy, {y: slotRect.top, duration: s(t.settleMs * 0.58), ease: 'power2.inOut'}, land + s(t.settleMs * 0.42));
      // Safe on `scale`: the travel leg's own scale tween has finished by
      // `land`, so there is exactly ONE writer here — the same reason the
      // in-flight turn passes `settleScale: false`.
      tl.to(proxy, {scale: restScale * 1.022, duration: s(t.settleMs * 0.4), ease: 'power2.out'}, land);
      tl.to(proxy, {scale: restScale, duration: s(t.settleMs * 0.9), ease: 'power2.inOut'}, land + s(t.settleMs * 0.4));
      tl.to(flip, {rotateX: 0, z: 0, duration: s(t.settleMs), ease: 'power2.out'}, land);
    }
    if (i === n - 1) {
      tl.call(() => {
        landedAll = true;
        if (!dead) {
          onLanded?.();
        }
        maybeSettle();
      }, undefined, travelAt + travel + s(t.settleMs));
    }
  });

  /**
   * The answer arrived. Each card that still owes an opening takes whichever
   * one is still CONTINUOUS for it — the point of the split is that no card
   * ever visibly changes its mind mid-path.
   */
  const openPending = () => {
    if (dead || pendingOpen.size === 0) {
      return;
    }
    const elapsed = now() - sceneStart;
    const indices = [...pendingOpen].sort((a, b) => a - b);
    let cascade = 0;
    indices.forEach((i) => {
      const beat = plan.beats[i];
      const {proxy, flip} = cards[i];
      const restScale = pose[i]?.scale ?? 1;
      pendingOpen.delete(i);
      const tl = gsap.timeline();
      timelines.push(tl);
      const finish = () => {
        fireFace(i);
        maybeSettle();
      };
      if (reduced) {
        tl.to(flip, {rotateY: 0, duration: s(t.turnMs), ease: 'power2.out'}, s(cascade * t.holdRevealStepMs));
        tl.call(finish);
        cascade++;
        return;
      }
      if (elapsed < beat.flipWindowEndsMs) {
        // STILL EARLY ENOUGH: the card simply continues into the very turn it
        // would have played anyway, on the rest of its own trajectory. There
        // is no seam because nothing changes except that the turn now happens.
        // The duration is trimmed to the travel that is actually LEFT, so the
        // turn still completes before the landing phase; and the turn does NOT
        // take the scale channel, which the flight leg is still driving.
        const remaining = Math.max(0, beat.landAtMs - elapsed);
        addPremiumTurn(tl, {
          proxy, flip,
          at: 0,
          dur: Math.min(s(beat.flipMs), Math.max(s(160), s(remaining) * 0.9)),
          poseScale: restScale,
          push: t.turnPush,
          glintClass: DEAL_TURN_GLINT,
          settleScale: false,
          onFaceShown: () => fireFace(i),
        });
        tl.call(maybeSettle);
        return;
      }
      // ALREADY COMMITTED TO ITS SLOT: it opens where it stands, in a short
      // cascade — the honest resolution of an honest wait.
      const at = Math.max(0, (beat.landAtMs + t.settleMs - elapsed)) / 1000 + s(cascade * t.holdRevealStepMs);
      addPremiumTurn(tl, {
        proxy, flip,
        at,
        dur: s(t.turnMs),
        poseScale: restScale,
        push: t.turnPush,
        glintClass: DEAL_TURN_GLINT,
        onFaceShown: () => fireFace(i),
      });
      tl.call(finish, undefined, at + s(t.turnMs));
      cascade++;
    });
  };

  // In the normal mode nothing owes an opening — the turns already ride the
  // flight timelines, so `landedAll` alone will settle the scene.
  safety = consoleSessionScope().guarantee(SAFETY_MS, 'consoleBatchArrivalMotion: a beat\'s safety', fireSettled);

  return {
    plan,
    notifyPayload: () => {
      if (payloadReady) {
        return;
      }
      payloadReady = true;
      openPending();
    },
    kill: () => {
      dead = true;
      safety?.();
      timelines.forEach((tl) => tl.kill());
      cards.forEach(({proxy}) => proxy.classList.remove(DEAL_TURN_GLINT));
    },
  };
}

/**
 * THE HANDOFF — the landed proxies give way to the REAL cards.
 *
 * The batch lands on the very slots the real surface will use (the stage is
 * prepared before anything moves), so this leg is normally a zero-distance
 * cross-over: the real card is held invisible while its proxy sits on its
 * exact rect, the two swap in one flush, and no frame shows either a double
 * card or an empty slot. When a target has moved a little (a profile re-fit
 * between the beat and the surface), the proxy TRAVELS the remainder rather
 * than teleporting — the same discipline `settleRevealProxyOnto` established
 * for the single-card case, generalized to a batch.
 *
 * `onDone` always fires exactly once, so a caller can rely on it to release
 * the flight layer.
 */
export function settleBatchProxiesOnto(args: {
  pairs: ReadonlyArray<{proxy: HTMLElement, target: HTMLElement | null | undefined}>,
  onDone: () => void,
}): void {
  const {pairs, onDone} = args;
  let done = false;
  let aimSafety: (() => void) | undefined;
  const held: Array<HTMLElement> = [];
  const finish = () => {
    if (done) {
      return;
    }
    done = true;
    if (aimSafety !== undefined) {
      aimSafety?.();
      aimSafety = undefined;
    }
    if (held.length === 0 || typeof window === 'undefined') {
      onDone();
      return;
    }
    // SHOW, THEN REMOVE (console-ui § A FLYING CARD — «reveal the destination, then remove the proxy on the NEXT
    // frame»). The real card is released SNAPPED: the embedded reveal it lands in carries a release FADE
    // (`.con-reveal--bonus-mode … > .pcard { transition: opacity 160ms }` — written for the board-bonus scene,
    // whose covers stay over the card and fade on top), while `onDone` takes these proxies away in the very next
    // flush — so the slot stood EMPTY for the fade's first frames (PL-222, TR50: 130 ms at 4K, a blink on every
    // card a «Действия карт» draw dealt). The snap is committed in THIS frame's style; the proxies go on the next
    // tick, over a card that is already fully painted.
    held.forEach((el) => {
      el.style.transition = 'none';
      el.classList.remove('con-deal-hold');
    });
    void held[0].offsetWidth;
    probeTick(() => {
      held.forEach((el) => el.style.removeProperty('transition'));
      onDone();
    });
  };
  const live: Array<{proxy: HTMLElement, target: HTMLElement}> = [];
  pairs.forEach((p) => {
    if (p.target !== null && p.target !== undefined) {
      live.push({proxy: p.proxy, target: p.target});
      p.target.classList.add('con-deal-hold');
      held.push(p.target);
    }
  });
  // A proxy with NO real counterpart (the promised count turned out larger
  // than what the server actually drew — only reachable on the predicted-count
  // path) leaves the way a card leaves: it fades where it stands rather than
  // being unmounted out of existence mid-frame.
  if (typeof window !== 'undefined') {
    pairs.filter((p) => p.target === null || p.target === undefined)
      .forEach((p) => gsap.to(p.proxy, {autoAlpha: 0, duration: s(140), ease: 'power1.in'}));
  }
  if (typeof window === 'undefined' || live.length === 0 || consoleReducedMotionActive()) {
    finish();
    return;
  }
  // ⚠️ WAIT FOR A STABLE RECT. The surface that takes the zone is still
  // ENTERING when this runs (its own frame transition, then the row's fit
  // pass), so a first measurement can be a rect that is itself still moving.
  // Two identical consecutive frames mean the layout has settled — the same
  // idiom the hand intake uses before it aims at a dock slot.
  const POLL_FRAMES = 40;
  let frames = 0;
  let prev = '';
  // rAF starvation net: a quiet headless / backgrounded compositor stops
  // delivering frames exactly when the screen goes still (the album teardown
  // precedent) — the aim loop then never re-runs, the travel tween never
  // starts, and `con-deal-hold` strands the real cards invisible. The wall
  // clock covers the whole poll budget + the travel leg; `finish` is
  // idempotent, so a normal completion makes this a no-op. A «never
  // happened» ceiling over a motion is `motionCeilingMs` — it never shrinks
  // with a faster setting (the functional e2e's ×0.5), whose frames are as
  // long as ever (CLAUDE.md invariant 18).
  aimSafety = consoleSessionScope().guarantee(motionCeilingMs(190) + 1800, 'consoleBatchArrivalMotion: a beat\'s safety', finish);
  const aim = (): void => {
    if (done) {
      return;
    }
    const rects = live.map((p) => p.target.getBoundingClientRect());
    const sig = rects.map((r) => `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}`).join('|');
    if (rects.every((r) => r.width >= 10) && sig === prev) {
      let pending = live.length;
      const one = () => {
        pending--;
        if (pending <= 0) {
          finish();
        }
      };
      live.forEach((p, i) => {
        const r = rects[i];
        gsap.to(p.proxy, {
          x: r.left, y: r.top, scale: Math.max(0.05, r.width / CARD_NATURAL_W),
          // `rotation` too — the deck-draw assemble has always zeroed it here.
          // The travel leg normally lands it at 0, but an interrupted or
          // re-timed flight can leave a residual tilt that then survives the
          // handoff and rests, crooked, in a slot that is perfectly square.
          rotation: 0,
          duration: s(190), ease: 'power3.inOut', onComplete: one,
        });
      });
      consoleSessionScope().guarantee(motionCeilingMs(190) + 400, 'consoleBatchArrivalMotion: a release\'s bound', finish);
      return;
    }
    prev = sig;
    frames++;
    if (frames > POLL_FRAMES) {
      // Never chase forever: hand over in place rather than travel to a rect
      // that refuses to settle.
      finish();
      return;
    }
    probeTick(aim);
  };
  // The PROBE clock (PL-294): a frame when the compositor runs, else a short timer — under a 4K commit stall
  // one frame was 1.6 s, and the two equal samples this loop needs then cost longer than the travel itself.
  probeTick(aim);
}
