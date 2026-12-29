/*
 * ConsoleStartScene's MODULE state (docs/claude/vapor/RECIPES.md § R25). Inside `<script setup>` every top-level
 * statement runs once per INSTANCE, so the handles the scene keeps PER PAGE live here — one start scene at a time, as
 * it was (a minimize → restore re-creates the component; the handle of the scene before it must be the one let go) —
 * each together with the code that owns it. The scene calls these and never sees a handle.
 */
import {CardName} from '@/common/cards/CardName';
import {ReactorEmergence, ReactorPlace, liftInPlace, registerReactorPlace, settleInPlace} from '@/client/console/cardReaction/reactorPlaces';

/** The start's registration as a reactor's place (PL-1098) — one start scene at a time. */
let startReactorPlaceOff: (() => void) | undefined;

export type StartReactorPlaceDeps = {
  /** The start offers itself as the card's place right now (`startOffersReactorPlace`). */
  standsIn: (card: CardName) => boolean,
  /** The card's face in the start — waited for (bounded) while the ceremony brings it when `wait`. */
  face: (card: CardName, wait: boolean, signal?: AbortSignal) => Promise<HTMLElement | undefined>,
  /** The card's face as painted in the start right now (the tokens are born on it). */
  visibleFace: (card: CardName) => HTMLElement | undefined,
  /** The lift and the settle of a face in place (the framework's own — a spec hands its witnesses). */
  lift?: (el: HTMLElement) => Promise<void>,
  settle?: (el: HTMLElement) => Promise<void>,
};

/**
 * THE START AS A REACTOR'S PLACE (PL-1098 — TR84 Titan Holdings answers its OWN play; P82 · DB; FREEZE ZERO · B2): the
 * place the scene registers, and its two laws.
 *
 * THE FACE THAT ROSE IS THE FACE THAT SETTLES — AND ONLY IT. The settle used to look the face up AGAIN — the card had
 * moved shelf → seat meanwhile, so another element (or none) settled and the lifted one stayed raised for good; the lift
 * is remembered since. The look-up stayed behind as a fallback, and it was never right: an element the place did not
 * lift wears no lift to take off, and a settle stops every tween of the element it is given (`settleInPlace`) — the
 * reaction's cut, landing while the start still WAITED for the corporation's face (CI's game 599 on the same road,
 * #199), settled the seat's card in the middle of its own flight into the seat; the dead run's second settle of one lift
 * (the box's game 3025) looked a face up again. The remembered element is settled — once, connected or not (its lift and
 * its mark must come off it) — and nothing is ever looked up.
 *
 * THE WAIT FOR A FACE IS THE RUN'S (A CUT RUN NEVER ACTS AGAIN): the face is waited for while the ceremony brings it, and
 * a face that arrives after the reaction's run was cut is never lifted — nobody would settle it.
 */
export function startReactorPlace(deps: StartReactorPlaceDeps): ReactorPlace {
  const lifted = new Map<CardName, HTMLElement>();
  const lift = deps.lift ?? liftInPlace;
  const settle = deps.settle ?? settleInPlace;
  return {
    id: 'start',
    standsIn: deps.standsIn,
    emergeTarget: async (card, signal) => {
      const face = await deps.face(card, true, signal);
      if (face === undefined || signal?.aborted === true) {
        return;
      }
      lifted.set(card, face);
      await lift(face);
    },
    // The settle ITSELF, never wrapped: its promise names the face it marked — the one face LAW C's hand-over adopts.
    settleTarget: (card) => {
      const face = lifted.get(card);
      lifted.delete(card);
      return face === undefined ? Promise.resolve() : settle(face);
    },
    emergedFaceEl: (card) => deps.visibleFace(card),
  };
}

export type SeatReactorEmergenceDeps = {
  /** The card seated on the start's stage right now (`undefined` = none). */
  seated: () => CardName | undefined,
  /** The seated card's element. */
  seatEl: () => HTMLElement | undefined,
  /** The seat's own lift of an element (`up`) and its settle — transform only. */
  move: (el: HTMLElement, up: boolean) => Promise<void>,
};

/**
 * THE FIRST ACTION'S SEAT AS A REACTOR'S PLACE (law 3 of the card-reaction framework — the seated card comes forward out
 * of its seat; `ConsoleStartScene` hands it to the first action's rail). Only the SEATED card is lifted, and THE ELEMENT
 * THAT ROSE IS THE ELEMENT THAT SETTLES — remembered, settled once, whatever the seat shows by then (LAW B — a place that
 * lifted settles what it lifted): the director reads «shows no face» after the lift, and a seat that changed its card or
 * lost its element meanwhile answers none; the settle used to look the element up again and move it only while the card
 * was still the seated one — the 14 px lift stood for good, wearing no mark any reader sees. A settle with nothing lifted
 * touches nothing (a settle of the seat's element mid-flight would clear its transform).
 */
export function seatReactorEmergence(deps: SeatReactorEmergenceDeps): ReactorEmergence {
  const lifted = new Map<CardName, HTMLElement>();
  return {
    standsIn: (card) => card === deps.seated() && deps.seatEl() !== undefined,
    emergeTarget: (card) => {
      const el = deps.seatEl();
      if (el === undefined || card !== deps.seated()) {
        return Promise.resolve();
      }
      lifted.set(card, el);
      return deps.move(el, true);
    },
    settleTarget: (card) => {
      const el = lifted.get(card);
      lifted.delete(card);
      return el === undefined ? Promise.resolve() : deps.move(el, false);
    },
    emergedFaceEl: (card) => (card === deps.seated() ? deps.seatEl() : undefined),
  };
}

/** The start stands as a reactor's place from now — the registration before it (if any) is retired first. */
export function standStartReactorPlace(place: ReactorPlace): void {
  startReactorPlaceOff?.();
  startReactorPlaceOff = registerReactorPlace(place);
}

/**
 * DOES THE START OFFER ITSELF AS A REACTOR'S PLACE (pure)? It CARRIES the card (the corporation or a prelude the
 * ceremony brings — the queue, the shelf, the seat), the card's face is not BURIED under another on the shelf — and
 * the scene PAINTS. A start that has yielded the screen (the board owns it: a prelude's tile waits for the player's
 * cell) shows no face of anything until the player has placed — a wait for the PLAYER, which the reactor's place
 * bounded in seconds: the rise waited its whole eight for a face that could not come, and only then rose at the
 * stage (`wait-graph/ceiling/start:reactor-face` — CI, `field-start-sbp-triton`: eight runs of eight under CPU x4,
 * one walk of 606 at full speed). A place that cannot show a face is no place: the reactor rises at the stage at
 * once, over the board the player is looking at.
 *
 * …AND ITS HOME IS NOT PUT AWAY. That guess («the scene has yielded») was wrong for the class it was made for — the
 * ceiling's own line said what stands (`ArrivingFaceWait.whyNot`): «seat none; shelf hidden; scene ceremony; seat
 * shows Experimental Forest, receives nothing; arriving false». The corporation's face lies on the shelf «РАЗЫГРАНО»,
 * and the scene itself has put the shelf away: an EMBEDDED STEP of another card spans the row, and that card presides
 * in the seat. Nothing is bringing the corporation's face anywhere until the player ends the step — the framework's
 * own law for a receded card («nothing is coming, the stage is right at once»), which the start's promise overrode.
 * The step «ОЧЕРЁДНОСТЬ» puts the shelf away with NOBODY in the seat (#199 — CI's autopilot, browser game 251070: EcoTec
 * answered Project Eden in the response that asked which tile goes next; «seat none; shelf hidden; scene ceremony; seat
 * shows nothing, receives nothing; arriving false», three runs of three).
 *
 * …AND ITS HOME IS NOT UNDER THE PLAYER'S OWN DECISION (#199 again — CI's autopilot, run 47588317840, browser game
 * 192002: «seat none; shelf covered by con-composer.con-composer--play; scene ceremony; seat shows nothing, receives
 * nothing; arriving false»). The face stands on the shelf, painted, and a COMPOSER the player opened over the opening (a
 * play from the hand) covers it. No face of the card can show until the player ends that decision. A decision never
 * waits on a story, so the reactor must not wait for the decision either: no place, the stage at once.
 */
export function startOffersReactorPlace(s: {carries: boolean, buried: boolean, painting: boolean, putAway?: boolean, underDecision?: boolean}): boolean {
  return s.carries && !s.buried && s.painting && s.putAway !== true && s.underDecision !== true;
}

/** The start is no reactor's place any more (its scene unmounts); nothing to do when it was none. */
export function retireStartReactorPlace(): void {
  startReactorPlaceOff?.();
  startReactorPlaceOff = undefined;
}

/** The queue box's observer (TRP0 · DE — the queue card sized from the box) and the element it watches. */
let queueBoxObserver: ResizeObserver | undefined;
let queueBoxObserved: Element | undefined;

/**
 * Observe the deployment queue's box — re-attached when the ceremony mounts a new one (`undefined` = no queue: the
 * observer lets go). Answers `true` when a NEW box is observed from now — the caller solves its zoom once, at once —
 * and `false` when the box is the one already observed, when there is none, or where there is no `ResizeObserver`.
 */
export function observeStartQueueBox(el: Element | undefined, onResize: () => void): boolean {
  if (el === queueBoxObserved) {
    return false;
  }
  queueBoxObserver?.disconnect();
  queueBoxObserved = el;
  if (el === undefined || typeof ResizeObserver === 'undefined') {
    return false;
  }
  queueBoxObserver = new ResizeObserver(onResize);
  queueBoxObserver.observe(el);
  return true;
}

/**
 * THE ROW'S GROUPS THAT STAND — the bought projects, the campaign's bonus, legacy and compensation: whatever takes the queue cards' width beside
 * them. A group on its way OUT is no longer one of them: it left the flow with its first frame, and its box is measured all the same.
 */
export function standingQueueGroups(queueBox: HTMLElement): Array<HTMLElement> {
  return Array.from(queueBox.querySelectorAll<HTMLElement>(':scope > .con-start__queue-row > :not(.con-start__qcard)'))
    .filter((el) => !el.classList.contains('con-start-shift-leave-active'));
}

/** The width the row has: the queue's box less the room the sheet keeps at its sides. */
export function queueRowWidth(queueBox: HTMLElement): number {
  const sides = getComputedStyle(queueBox);
  return queueBox.clientWidth - (parseFloat(sides.paddingLeft) || 0) - (parseFloat(sides.paddingRight) || 0);
}

/** …and the width they take, IN LAYOUT — the queue's own is (`clientWidth`): a client rect is the picture, scaled with whatever moves the scene. */
export function standingGroupsWidth(groups: ReadonlyArray<HTMLElement>): number {
  return groups.reduce((sum, group) => sum + group.offsetWidth, 0);
}

/** The queue box under observation (the one the zoom is solved from) — `undefined` while there is none. */
export function observedStartQueueBox(): HTMLElement | undefined {
  return queueBoxObserved as HTMLElement | undefined;
}

/**
 * THE DEPLOYMENT'S OWN BOX, measured for the rule that shares its height between the queue and the shelf
 * (`startQueueLayout.startShelfLayout`): the deployment's height, the gap between its two parts, and the shelf's
 * CHROME — its height that is not a card stack (its padding, its captions). `undefined` where the shelf does not stand
 * (the wizard, a scene with no deployment). Reads only — the rule is pure.
 */
export function measureStartDeploy(queueBox: HTMLElement): {deployHeight: number, gap: number, chrome: number, shelfHeight: number, stack: number} | undefined {
  const deploy = queueBox.closest<HTMLElement>('.con-start__deploy');
  const shelf = deploy?.querySelector<HTMLElement>(':scope > .con-splayed') ?? null;
  if (deploy === null || deploy === undefined || shelf === null || shelf.offsetHeight === 0) {
    return undefined;
  }
  const stacks = Array.from(shelf.querySelectorAll<HTMLElement>('.con-splayed__stack')).map((stack) => stack.offsetHeight);
  if (stacks.length === 0) {
    return undefined;
  }
  // A SHELF THAT DOES NOT SHOW ITS WHOLE STACK IS NOT MEASURED. While a stage owns the room the shelf TUCKS — its box is
  // capped at a peek and the stack runs past its edge — so «the box minus the stack» is no chrome at all (it goes
  // negative), and a fit solved from it would re-zoom the shelf's cards on a low screen when the stage opens and back
  // when it closes. The fit the shelf had when it stood whole is kept.
  if (shelf.scrollHeight > shelf.clientHeight + 1) {
    return undefined;
  }
  return {
    deployHeight: deploy.clientHeight,
    gap: parseFloat(getComputedStyle(deploy).rowGap) || 0,
    chrome: shelf.offsetHeight - Math.max(...stacks),
    shelfHeight: shelf.offsetHeight,
    // The tallest stack as it stands in this frame (a card, its kept strip's room — and any strip past that room).
    stack: Math.max(...stacks),
  };
}

/** The scene unmounts: the observer disconnects and the box is let go. */
export function releaseStartQueueBox(): void {
  queueBoxObserver?.disconnect();
  queueBoxObserver = undefined;
  queueBoxObserved = undefined;
}
