/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A CARD THAT STANDS ON SCREEN REACTS IN ITS PLACE — never a second instance
 * («СРАБАТЫВАНИЕ КАРТЫ», iteration 3; the owner's field report of 2026-10-27:
 * TR18 Martian Fiber's «+1 data here» woke its OWN «data added: +1 M€» while
 * the card stood as the composer's hero, and the framework rose a COPY of it
 * beside the rail — two instances of one physical card). The law of physical
 * causality: ONE object per card on screen; a reaction LIFTS the face the
 * player already sees and births its tokens on THAT face's effect row.
 *
 * Two ways a place is known:
 *  1. A REGISTERED place — a host whose stage brings a card forward in its own
 *     choreography (the receiving stage's `emergeTarget`, the start seat):
 *     `registerReactorPlace` while the host is mounted.
 *  2. The DOM — any VISIBLE face that carries the card's identity on the
 *     product's own hooks: `data-reaction-home` (the action composer's hero),
 *     `data-composer-card` (a target miniature in the composer), `data-played-key`
 *     (the played table's stacks, the start dock, the city payout plate, the
 *     patent sale's answerers…), judged by the ONE visibility verdict every
 *     flight end uses (`transferEndVerdict` — a covered, hidden or receded face
 *     is no place), lifted in place by the generic lift (transform only).
 *
 * The layer's own faces never count (a reactor is not its own place), and a
 * sliver (a strip in a cascade — its title band) is not a face.
 */
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import {motionMs} from '@/client/components/motion/motionTokens';
import {conUiScale} from '@/client/console/consoleLayoutProfile';
import {transferEndVerdict} from '@/client/console/resourceTransfer/transferEndVisible';
import {noteLiftSettled, otherCardsInside, PlaceSettle, SETTLING_LIFT} from '@/client/console/cardReaction/reactionIdentity';

/** A reactor's WAY ONTO THE SCREEN: out of its own place in a host's stage, or at the stage of the reaction layer. */
export type ReactorEmergence = {
  /** The host's stage holds this card and can bring it forward out of its place. */
  standsIn: (card: CardName) => boolean;
  /**
   * Bring the card forward. `signal` is the RUN's (`reactionRun.ts`), aborted when the run is cut. The run asks this
   * only in a turn it stands in, so a place that lifts at once lifts for a live run; a place whose emergence WAITS first
   * (the start, while its ceremony brings the corporation's face — seconds of it; the receiving stage, for the flush that
   * mounts its emerged face) asks the signal after EVERY wait and NEVER lifts for a run that ended — nobody would settle
   * the face (A CUT RUN NEVER ACTS AGAIN; guard `cardReactionRunLaw.spec` ⑨ — every place, every await).
   */
  emergeTarget: (card: CardName, signal: AbortSignal) => Promise<void>;
  /**
   * Bring the card back into its place. A place that lifted by the framework's own lift answers the settle ITSELF —
   * `settleInPlace`'s promise, which names the one face it marked (LAW C: the declaration's hand-over adopts that face
   * and no other). A settle wrapped on its way out (an `async` body, a `.then`) hands over no face: the face it brings
   * down reads as a lift nobody declared. A host whose own motion wears no lift mark answers its own promise.
   */
  settleTarget: (card: CardName) => Promise<void>;
  /** The emerged face's element (the tokens are born on its effect row) — `undefined` degrades the group's births. */
  emergedFaceEl: (card: CardName) => HTMLElement | undefined;
};

export type ReactorPlace = ReactorEmergence & {id: string};

const places: Array<ReactorPlace> = [];

/** A host declares that it holds cards a reaction may lift in place. Returns the unregister. */
export function registerReactorPlace(place: ReactorPlace): () => void {
  places.push(place);
  return () => {
    const at = places.indexOf(place);
    if (at >= 0) {
      places.splice(at, 1);
    }
  };
}

/** The selectors a painted face of `card` answers to, most specific first. */
export function reactorHomeSelectors(card: CardName): Array<string> {
  const esc = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(card) : card.replace(/"/g, '\\"');
  return [`[data-reaction-home="${esc}"]`, `[data-composer-card="${esc}"]`, `[data-played-face="${esc}"]`, `[data-played-key="${esc}"]`];
}

/**
 * The element SHOWS `card` — a slot whose KEY is not the face it paints (the start shelf's top slot while its card is
 * on loan to an embedded step's seat: the card underneath is promoted into the slot, the away card keeps the key so
 * its flight home has a destination) declares the face it shows (`data-played-face`). Lifting that slot for the away
 * card raised ANOTHER played card (the owner's field report, 2026-10-30: «поднимается НЕ ТА КАРТА») — a place is
 * the face the player SEES, never a key.
 */
export function placeShowsCard(el: Element, card: CardName): boolean {
  const shown = el.getAttribute('data-played-face');
  return shown === null || shown === card;
}

/** A face shorter than this (natural px × the UI scale) is a sliver, not a place — a cascade's title band. */
const MIN_PLACE_H = 72;

/** The lift of a face in place and its settle — transform only, a short phrase (the receiving stage's own numbers). */
export const PLACE_LIFT_MS = 220;
export const PLACE_SETTLE_MS = 200;
const PLACE_LIFT_SCALE = 1.05;
const PLACE_LIFT_SHARE = 0.03;

export function liftTargetOf(el: HTMLElement): HTMLElement {
  // The face's body when the hook stands on a wrapper (the composer's hero slot) — a wrapper may be a layout anchor.
  return el.querySelector<HTMLElement>('[data-reaction-lift]') ?? el;
}

/** A tween of a face killed by the lift or the settle that takes its place at once (GSAP's own `data` field). */
const HANDED_ON = 'reaction:handed-on';

/** Kill every tween of `target` for a lift or a settle that takes over AT ONCE: the killed ones hand their pose on. */
function takeOver(target: HTMLElement): void {
  for (const tween of gsap.getTweensOf(target)) {
    tween.data = HANDED_ON;
  }
  gsap.killTweensOf(target);
}

/**
 * The settle's tween still RUNS: it stands on the global timeline (never removed from it, never cleared off it — a kill
 * ends it through its own `onInterrupt`), nothing on its way up is paused or stopped, and it has not reached its end.
 * Not `gsap.isTweening`: that reads a tween as active only from its first rendered frame — the settle a cut starts has
 * not rendered in the very task the e2e witness samples (nor ever under a held clock), and the chain's own face would
 * read as a lift nobody declared again.
 */
function tweenRuns(tween: gsap.core.Animation): boolean {
  if (tween.progress() >= 1) {
    return false;
  }
  let at: gsap.core.Animation = tween;
  while (at.parent !== null && at.parent !== undefined) {
    if (at.paused() || at.timeScale() === 0) {
      return false;
    }
    at = at.parent;
  }
  return at === gsap.globalTimeline;
}

export function liftInPlace(el: HTMLElement): Promise<void> {
  const target = liftTargetOf(el);
  const h = target.getBoundingClientRect().height;
  takeOver(target);
  // A lift is no settle's: whatever settle this face was in is over (its declaration with it — LAW C).
  noteLiftSettled(target);
  target.setAttribute('data-reaction-lifted', '1');
  return new Promise<void>((resolve) => {
    gsap.to(target, {
      scale: PLACE_LIFT_SCALE, y: -Math.round(h * PLACE_LIFT_SHARE),
      duration: motionMs(PLACE_LIFT_MS) / 1000, ease: 'power2.out', overwrite: 'auto', onComplete: resolve, onInterrupt: resolve,
    });
  });
}

/**
 * THE SETTLE WEARS ITS OWN MARK (LAW C — CI's game 599): from the settle's first frame to its end the lift mark reads
 * `settling` — the face is coming down, its lift still on — and it leaves with the settle on every way out (its end, a
 * kill). The identity sentinel and the e2e witness read a face wearing a settle against the settle's declaration
 * (`noteReactorSettling`), never as a lift nobody declared; a lift that is no settle keeps the mark `1`. The settle's
 * end is the end of every declaration it carried (`noteLiftSettled`, in the callback that takes the mark off).
 *
 * The promise NAMES THE FACE IT MARKED and whether its tween still runs (`PlaceSettle.settleMark`): the hand-over adopts
 * that face and no other — never another face of the card that happens to wear a settle — and the declaration stands
 * only while this very tween runs.
 *
 * A SETTLE RESTARTED on a face mid-settle (a second reactor of the card in one face, both settled by one cut) still
 * wears the mark: the face was lifted when this settle was asked, so the mark is read BEFORE the take-over kills the
 * settle in flight (whose interrupt takes its own mark off).
 *
 * A KILLED SETTLE LEAVES NO LIFT: a settle killed by nobody who continues it (an unmount, another motion's kill)
 * brings the face to rest at once — where it was taking it. Never a face left lifted with no mark, which no reader
 * sees. A lift or a settle that takes over hands the pose on (`takeOver`), and a tween that overwrote this one moves
 * the face from where it stood.
 */
export function settleInPlace(el: HTMLElement): PlaceSettle {
  const target = liftTargetOf(el);
  const lifted = target.hasAttribute('data-reaction-lifted');
  takeOver(target);
  if (lifted) {
    target.setAttribute('data-reaction-lifted', SETTLING_LIFT);
  }
  const own: {tween?: gsap.core.Tween} = {};
  const settle = new Promise<void>((resolve) => {
    const end = (): void => {
      target.removeAttribute('data-reaction-lifted');
      noteLiftSettled(target);
      resolve();
    };
    own.tween = gsap.to(target, {
      scale: 1, y: 0, duration: motionMs(PLACE_SETTLE_MS) / 1000, ease: 'power2.inOut', overwrite: 'auto', clearProps: 'transform',
      onComplete: end,
      onInterrupt: () => {
        end();
        if (own.tween?.data !== HANDED_ON && gsap.getTweensOf(target).length === 0) {
          gsap.set(target, {clearProps: 'transform', immediateRender: true});
        }
      },
    });
  });
  const running = own.tween;
  if (running === undefined || target.getAttribute('data-reaction-lifted') !== SETTLING_LIFT) {
    return settle;
  }
  return Object.assign(settle, {settleMark: {face: target, live: () => tweenRuns(running)}});
}

/** Every product hook a card face stands on (any card) — what «another card lies on top» is read against. */
const CARD_FACE_HOOKS = '[data-reaction-home], [data-composer-card], [data-played-key]';

/**
 * ANOTHER CARD LIES ON TOP of `el` — the face is BURIED in a cascade (the played table's stacks, the start dock's
 * strips: every covered card keeps a full-height slot with only its title band showing, the next cards painted over
 * it). The one visibility verdict judges FOREIGN surfaces only, so a buried face passed it, was «lifted in place»
 * under its neighbours and had its tokens born on an effect row the player could not see — the card lying on top
 * appeared to be the one that reacted (the owner's field report, 2026-10-30: «поднимается НЕ ТА КАРТА»). Read off
 * the hit test at the face's centre: the first card face there must be this one. A face the hit test cannot name
 * (`pointer-events: none`, no hit-test API) gives no evidence of cover.
 */
export function buriedUnderAnotherCard(el: HTMLElement): boolean {
  if (typeof document === 'undefined' || typeof document.elementsFromPoint !== 'function') {
    return false;
  }
  const r = el.getBoundingClientRect();
  const hits = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  for (const hit of hits) {
    if (hit.closest('.con-reaction, .con-transfer') !== null) {
      continue;
    }
    const face = hit.closest(CARD_FACE_HOOKS);
    if (face === null) {
      continue;
    }
    return face !== el && !el.contains(face) && !face.contains(el);
  }
  return false;
}

/**
 * ONLY A BAND OF THE CARD STANDS HERE — a cascade's title strip, a sliver and no face. The hit test cannot say so (the band's own centre is
 * its own), so whoever offers a place asks this beside `buriedUnderAnotherCard`: the start shelf did not, and Recyclon's strip under the
 * corporation a Merger had just brought was lifted as if it were the card (the questions' gallery 51883031974, question 74).
 */
export function onlyABandShows(el: HTMLElement): boolean {
  return el.getBoundingClientRect().height < MIN_PLACE_H * conUiScale();
}

/**
 * The VISIBLE painted face of `card` on the product's own hooks — never the reaction layer's, never a sliver, never a
 * face buried under another card (`buriedUnderAnotherCard`): with no honest place the reactor rises at the stage.
 */
export function visibleReactorHome(card: CardName): HTMLElement | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }
  for (const selector of reactorHomeSelectors(card)) {
    for (const el of Array.from(document.querySelectorAll(selector))) {
      if (!(el instanceof HTMLElement) || el.closest('.con-reaction') !== null || !placeShowsCard(el, card) || !transferEndVerdict(el).visible) {
        continue;
      }
      if (onlyABandShows(el) || buriedUnderAnotherCard(el)) {
        continue;
      }
      // ONE FACE PER LIFT (P82 · H3): the element a lift moves carries exactly ONE card face — its own. A wrapper holding
      // another card's face would raise both («карта поднимается с левой картой под ней»): it is no place.
      if (otherCardsInside(liftTargetOf(el), card).length > 0) {
        continue;
      }
      return el;
    }
  }
  return undefined;
}

/** A place built on a painted face: lift it, birth on it, settle it. */
export function domReactorPlace(card: CardName): ReactorEmergence | undefined {
  const el = visibleReactorHome(card);
  if (el === undefined) {
    return undefined;
  }
  return {
    standsIn: (c) => c === card,
    emergeTarget: () => liftInPlace(el),
    settleTarget: () => settleInPlace(el),
    emergedFaceEl: () => (el.isConnected ? el : undefined),
  };
}

/**
 * `card`'s face is ARRIVING right now — mounted on one of the product's hooks and a beat away from being a place:
 *  · DEALT IN — still under the deal's hold (`.con-deal-hold`: the start seat a corporation lands in while the same
 *    response opens the solo colony step — PL-1098);
 *  · SURFACING — its surface is fading in (the face reads «faded» and an entrance of its own or of an ancestor is still
 *    running or has not been started by the compositor yet): the sitting's receipt page mounts and the answer's flight
 *    asks for its place in the same beat. On a fast frame the entrance is over by the question; on a 300 ms frame it
 *    has not begun, the place read «not there», the reactor rose at the layer's stage — and the answer was told
 *    TWICE (`console-arwind-inc` C2 on CI, 2 / 3; the box pinned to four cores).
 * The chain waits for it — bounded (`PLACE_ARRIVAL_WAIT_MS`) — instead of raising a second instance at the stage. A
 * face that is faded and NOT moving (a receded card) is no arrival: nothing is coming, the stage is right at once.
 */
export function reactorPlaceArriving(card: CardName): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  return reactorHomeSelectors(card).some((selector) => Array.from(document.querySelectorAll<HTMLElement>(selector))
    .some((el) => el.closest('.con-reaction') === null &&
      (el.closest('.con-deal-hold') !== null || (placeShowsCard(el, card) && surfacing(el)))));
}

/** The face reads «faded» while an entrance on it or above it is still in flight (or pending its first frame). */
function surfacing(el: HTMLElement): boolean {
  const verdict = transferEndVerdict(el);
  if (verdict.visible || verdict.why !== 'faded' || typeof document.getAnimations !== 'function') {
    return false;
  }
  return document.getAnimations().some((animation) => {
    if (animation.playState !== 'running' && !animation.pending) {
      return false;
    }
    const timing = animation.effect?.getComputedTiming();
    const target = (animation.effect as KeyframeEffect | null)?.target ?? null;
    return timing !== undefined && Number.isFinite(Number(timing.endTime)) && target !== null && target.contains(el);
  });
}

/** WHERE `card` stands on screen right now — a registered host's place first, else a painted face; `undefined` = the stage. */
export function findReactorPlace(card: CardName): ReactorEmergence | undefined {
  for (const place of places) {
    if (place.standsIn(card)) {
      return place;
    }
  }
  return domReactorPlace(card);
}

/** Diagnostics only: every painted face of `card` on the product's hooks and why it is no place right now. */
export function describeReactorPlaces(card: CardName): Array<{sel: string, why: string, h: number, hold: boolean}> {
  if (typeof document === 'undefined') {
    return [];
  }
  return reactorHomeSelectors(card).flatMap((sel) => Array.from(document.querySelectorAll<HTMLElement>(sel)).map((el) => {
    const verdict = transferEndVerdict(el);
    return {
      sel: sel.slice(0, 24),
      why: verdict.visible ? 'visible' : `${verdict.why}${verdict.by === undefined ? '' : ':' + verdict.by}`,
      h: Math.round(el.getBoundingClientRect().height),
      hold: el.closest('.con-deal-hold') !== null,
    };
  }));
}

/** Test-only reset. */
export function resetReactorPlaces(): void {
  places.splice(0);
}
