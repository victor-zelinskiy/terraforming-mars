import {nextTick, reactive} from 'vue';
import {gsap} from 'gsap';
import {Color} from '@/common/Color';
import {PremiumCardVM} from '@/client/components/premiumCard/premiumCardViewModel';
import {consoleMotionMs, consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {probeTick} from '@/client/console/probeTick';
import {createFlowSignal, FlowScope, FlowSignal, signalled} from '@/client/console/kernel/flowScope';
import {BEAT_SAFETY_MS} from '@/client/console/session/sessionWaits';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {addCard3DTurn, FACE_DOWN_DEG, FACE_UP_DEG, readCard3DInner, setCard3DFace} from '@/client/console/cardFlight/card3dInner';
import {DEAL_TURN_GLINT} from '@/client/console/cardDeal/premiumTurn';
import {ParliamentBeat, scheduleParliamentBeat} from './parliamentBeat';
import {conLogicalPx} from '@/client/console/consoleLayoutProfile';
import {cssLengthPx} from '@/client/console/cssUnits';
import {CubeFlightHandle, Rect, runCardDealFlight, runDelegateFlight, runTokenFlight} from './consoleParliamentVoteMotion';
import {RIBBON_FIGURE} from './parliamentVoteView';

/** An element's rect as a plain `Rect`, or undefined when it is not laid out. */
export function rectOf(el: Element | null | undefined): Rect | undefined {
  const r = el?.getBoundingClientRect();
  return r === undefined || r.width < 2 ? undefined : {left: r.left, top: r.top, width: r.width, height: r.height};
}

/**
 * A FIGURE-sized rect ON a place of the delegates zone: the front figure of a
 * pile when one stands there, else the figure the place's FOOTPRINT would
 * hold — its own host size (`--pd-host`), standing on the place's floor and
 * centred on it. A landing proxy is always the size of the figure that will
 * materialize under it, never the size of the box around the footprint.
 */
export function placeFigureRect(root: HTMLElement, selector: string): Rect | undefined {
  const place = root.querySelector<HTMLElement>(selector);
  if (place === null) {
    return undefined;
  }
  const figure = place.querySelector<HTMLElement>('.con-parl__stack-cube:last-child .player-delegate') ?? place.querySelector<HTMLElement>('.player-delegate');
  const r = (figure ?? place).getBoundingClientRect();
  if (r.width < 2) {
    return undefined;
  }
  if (figure !== null) {
    return {left: r.left, top: r.top, width: r.width, height: r.height};
  }
  // An EMPTY footprint: the figure it would hold, at the place's own host size — standing on the place's floor,
  // centred on its footprint.
  const height = hostFigureHeight(place) ?? conLogicalPx(RIBBON_FIGURE);
  const width = height * 0.8;
  return {left: r.left + r.width / 2 - width / 2, top: r.top + r.height - height, width, height};
}

/** The place's own figure height — its `--pd-host` (read unresolved, resolved by `cssLengthPx`). */
function hostFigureHeight(place: HTMLElement): number | undefined {
  if (typeof getComputedStyle === 'undefined') {
    return undefined;
  }
  const raw = getComputedStyle(place).getPropertyValue('--pd-host').trim();
  const h = raw === '' ? 0 : cssLengthPx(raw, 0);
  return h > 1 ? h : undefined;
}

/*
 * THE PARLIAMENT'S FLIGHTS — the specifications of every proxy the workspace
 * flies (a delegate cube from a real place to a real place; a resolution's
 * back from the deck's top card into its slot; the enacted card's face from
 * its voting slot into the government) and the ONE place that owns their
 * lifecycle: birth (a spec pushed to the reactive list the section renders),
 * the proxy element (registered by the section's `:ref`), the running handle,
 * and the drop a frame after the touchdown.
 *
 * Today the section renders the proxies in its own body-level `<Teleport>`;
 * the shell-level flight layer of the sitting director (Э4) replaces THIS
 * module's renderer and nothing else — every caller speaks in specs and rects.
 * Staggers are parliament BEATS on the motion clock (`parliamentBeat.ts`),
 * never wall-clock timers.
 */

/**
 * A delegate FIGURE in flight — its colour and its height (px). `shape: 'cube'` flies the PLAYER'S CUBE instead (Septem
 * Tribus:redux — a cube onto a party's banner: a player's cube, never a delegate figure).
 */
export type FlightSpec = {id: string, color: Color | 'neutral', size: number, shape?: 'cube'};
/**
 * A card on its way — sized to the face it stands in for (the proxy scales
 * into it). With a `face` it is a PHYSICAL card body (the Card3DInner
 * chassis: the premium face, the back, the edge — the shell's flight layer
 * renders it), born face-up (`faceUp`, the enacted card moving, a parked
 * card) or face-down (a resolution being DEALT — it turns in flight); without
 * one it is a bare back.
 */
export type CardFlightSpec = {id: string, width: number, height: number, face?: PremiumCardVM, faceUp?: boolean};
/**
 * A RESOURCE TOKEN that RISES where the cubes landed (a card of the seat's
 * tableau answered a loser's leave — TR02 Political Science, the renewal's
 * `card-effect`): the resource's own icon class (`iconClassFor` families) and
 * the count it announces («+2»). Born over the owner's reserve stack, it
 * lifts, is read, and dissolves — the tableau is not on screen during a
 * sitting, so the only honest scene of the collection is the place its cause
 * just landed on (the law of a visible stage).
 */
export type TokenFlightSpec = {id: string, iconClass: string, amount: number, /** «+» (a yield) by default; «−» for a PRICE leaving. */ sign?: string};
/** THE ALLIANCE'S IMPULSE (TR62): one bead of light in the PARTNER's accent. */
export type SparkFlightSpec = {id: string, accent: string};
/** A PARTY'S SEAL on its way (the access scene, 2026-10-25): the party's own emblem as a disc. */
export type SealFlightSpec = {id: string, emblemUrl: string};

/** A delegate figure's flight at the sitting's one tempo (the enactment's returns home, the seat pick's delegate to the chair). */
export const CUBE_FLIGHT_MS = 480;
/** One dealt card's flight (the deck's top → its slot). */
export const DEAL_FLIGHT_MS = 560;
export const DEAL_STAGGER_MS = 150;
/** The enacted card's move from its voting slot to the government. */
export const ENACT_MOVE_MS = 620;
/** The delegate's flight from its bench place to the card. */
export const VOTE_FLIGHT_MS = 540;
/** A resource token's whole phrase over the reserve (lift · read · dissolve) — a card's answer to a leave. */
export const TOKEN_RISE_MS = 960;
/** A PRICE token's flight from the hero's capsule to the reserve stack (PL-100) — a beat shorter than the cube it buys. */
export const PRICE_FLIGHT_MS = 460;
/** …and its absorption by the stack (the dissolve on touchdown) — the cube lifts only after it. */
export const PRICE_ABSORB_MS = 160;
/** The alliance's impulse from the partner's seal to the ally's (TR62) — one short travel, the ally answers on arrival. */
export const ALLIANCE_SPARK_MS = 560;
/** The party's seal lifting off the delegate that won it and travelling into «ВАШИ ЭФФЕКТЫ» (the access scene). */
export const ACCESS_SEAL_RISE_MS = 300;
export const ACCESS_SEAL_FLIGHT_MS = 640;
/** A player's cube from its source onto a party's banner (Septem Tribus:redux) — one calm carry, no flash. */
export const BANNER_CUBE_FLIGHT_MS = 720;

export const parliamentFlights = reactive({
  flights: [] as Array<FlightSpec>,
  cardFlights: [] as Array<CardFlightSpec>,
  tokenFlights: [] as Array<TokenFlightSpec>,
  sparkFlights: [] as Array<SparkFlightSpec>,
  sealFlights: [] as Array<SealFlightSpec>,
  /**
   * THE ALLIANCE'S SPARKS IN THE AIR, by flight id: from the take-off to the touchdown (the dissolve after it is no
   * flight, so a spark's entry in `sparkFlights` outlives it). It is what `allianceImpulseState.flying` says. EVERY
   * ending takes the spark off it, the SILENT ones too: a teardown forgets its waiter, so a count kept beside the
   * flights stayed up for good (found by reading #254).
   */
  sparksAloft: [] as Array<string>,
});

/** The proxy elements and the running handles, by flight id (DOM handles — never reactive). */
let flightEls: Record<string, HTMLElement | null> = {};
let flightHandles: Record<string, CubeFlightHandle> = {};
/** A flight's STAGGER beat (between its birth and its launch) — killed with the flight; «дожать» fires it at once. */
let flightBeats: Record<string, {beat: ParliamentBeat, fire: () => void}> = {};
/**
 * EVERY WAY A FLIGHT ENDS SETTLES ITS WAITER — EXACTLY ONCE. A flight's WAITER is its caller's continuation (the
 * touchdown — and the lift / the leave / the absorption it still owes), armed at the flight's BIRTH and settled by
 * whichever ending comes first: the touchdown, a kill or a drop (`dropFlight`), the proxy that never rendered or was
 * unmounted before its launch. A director waiting on a touchdown must never wedge because its flight ended some other
 * way (2026-11-08: a hold's ceiling only dropped the COUNT while its flow stood waiting on a dropped cube).
 * The ONE exception is a SILENT teardown — `killParliamentFlights()` (the whole scene goes) and
 * `dropFlight(id, {silent: true})` (an owner tearing down its own run, settling its state by name): the waiters are
 * forgotten unfired. A waiter fires only while it is REGISTERED here, so a late ending after a silent teardown is a no-op.
 * A phrase that WAITS on its flight as a wait of its run hears that teardown instead (`parliamentFlightsTornDown`).
 */
let flightWaiters: Record<string, () => void> = {};
let flightSerial = 0;
/**
 * THE WHOLE SCENE'S TEARDOWN, HEARD (FREEZE ZERO, stage 3). `killParliamentFlights` forgets every waiter unfired: right
 * for a continuation that would start a motion on a table that is gone, and a wedge for a phrase that AWAITS its flight
 * (the neutral rally's cube: its phrase stood suspended until the rally hold's ceiling). Such a phrase waits on the
 * kernel — `scope.wait(signalled(…), {bound})` met by the touchdown — and hears this beside it: emitted once per
 * teardown, after every flight is gone. A listener is its wait's own: taken off when that wait settles (its `onSettle`).
 */
export const parliamentFlightsTornDown: FlowSignal<void> = createFlowSignal<void>();
/**
 * «ДОЖАТЬ» IS ARMED: every flight born from now on launches at once and is
 * driven straight to its touchdown. The director's hurry fires the flights
 * that already exist (`finishParliamentFlights`); a flight born AFTER that
 * press — the second phrase of a chained flight, a launch that waited for a
 * tick — would otherwise play at full length after the player asked for the
 * poses. Cleared when a stage starts playing and when the motion is killed.
 */
let hurried = false;

/**
 * Arm flight `id`'s waiter (see `flightWaiters`) — returns the once-guarded settle every ending of the flight calls.
 * A proxy that starts a NEW phrase under the same id (a dealt card carried off the table) first ends the previous one.
 */
function armWaiter(id: string, settle: () => void): () => void {
  flightWaiters[id]?.();
  const once = (): void => {
    if (flightWaiters[id] !== once) {
      return;
    }
    delete flightWaiters[id];
    settle();
  };
  flightWaiters[id] = once;
  return once;
}

/** A callback that runs at most once (a flight's lift / leave — owed by the waiter as much as by the flight). */
function onceOnly(fn: (() => void) | undefined): () => void {
  let done = false;
  return () => {
    if (!done) {
      done = true;
      fn?.();
    }
  };
}

export function setParliamentFlightsHurried(on: boolean): void {
  hurried = on;
}

/** Register a flight's launch beat — or fire it now under «дожать». */
function scheduleLaunch(id: string, delayMs: number, fire: () => void): void {
  if (hurried) {
    fire();
    return;
  }
  flightBeats[id] = {beat: scheduleParliamentBeat(delayMs, fire), fire};
}

let hurriedBeatSerial = 0;

/**
 * A HURRIED BEAT AS A WAIT OF `owner` — the ONE form of a scene that AWAITS the hurried clock instead of being called by
 * it: a seat's lead and the gap after its walk of the Career, the receipt card's lift and return, the banner stage's
 * phrase, the lead and the gaps of an Agenda walk the sitting plays. `true` — the beat came; `false` — `owner` ended
 * first (or had already ended).
 *
 * The beat comes by whichever is first: its time on the motion clock, «ДОЖАТЬ» (armed: in this very call; pressed
 * mid-wait: with the flights — `scheduleHurriedParliamentBeat`), or the whole scene's TEARDOWN. `killParliamentFlights`
 * — a stage's ceiling recovering its poses, the section's unmount — drops every pending hurried beat UNFIRED: right for
 * a callback that would start a motion on a table that is gone, and fatal for a scene that AWAITS one. The sitting's
 * receipt stood in «present» for the card-receive hold's whole 35 s (the autopilot in a real browser, CI run
 * 45494668264 — game 56, finding #137); the banner stage's card stood on the table («помогало только B»). The wait
 * HEARS that teardown (`parliamentFlightsTornDown`) as its beat: the poses are forced, as «дожать» forces them, and the
 * caller asks whether its stage still stands, as it does after every await. The owner's end takes the beat back.
 *
 * FREEZE ZERO, stage 3 — every wait bounded and OWNED: it was a promise owned by nobody, raced with a net of its own on
 * the plain beat clock (the beat's length plus 400 ms here, plus 900 ms in the banner stage's copy): a scene that ended
 * under it stood until that net, and a teardown cost the net's whole length. Now it is a row of the owner's wait table,
 * armed BEFORE the beat is scheduled (an armed hurry fires it in the very call), DECLARED as a beat (in flight for the
 * doors, as the hurried beat's own row is) and bounded as every declared beat is (`motionBeat`'s own bound: the
 * beat's clock, the hurry, the teardown or the owner end it long before).
 */
export async function hurriedParliamentWait(owner: FlowScope, delayMs: number, what: string): Promise<boolean> {
  if (owner.ended !== undefined) {
    return false;
  }
  const due = createFlowSignal();
  // The teardown dropped the beat unfired: heard as the beat itself. A listener of this wait only — off on its settle.
  const unhear = parliamentFlightsTornDown.once(() => due.emit());
  const came = owner.wait({...signalled(what, due, 'motion'), pause: {ms: consoleMotionMs(delayMs), beat: true}}, {
    bound: {ms: motionCeilingMs(delayMs) + BEAT_SAFETY_MS, quiet: 'the beat ends it first — its time, «дожать», the teardown, its owner\'s end'},
    onSettle: () => unhear(),
  });
  const beat = scheduleHurriedParliamentBeat(delayMs, () => due.emit());
  // …and the owner's end takes the beat back (a beat that has fired is gone already: the kill is idempotent).
  const off = owner.defer(() => beat.kill());
  const result = await came;
  off();
  beat.kill();
  return result.status === 'met';
}

/**
 * A BEAT «ДОЖАТЬ» FIRES AT ONCE — the same class as a flight's stagger: a wait
 * between one physical act and the next that the player's press may cut (the
 * Agenda walk's lead and its gaps between legs, played by the sitting's
 * ПОВЕСТКА beat). Under an armed hurry it fires now; a pending one is fired
 * by `finishParliamentFlights` with the flights'; `kill` drops it unfired.
 */
export function scheduleHurriedParliamentBeat(delayMs: number, fire: () => void): ParliamentBeat {
  if (hurried) {
    fire();
    return {kill: () => undefined};
  }
  const id = `beat-${++hurriedBeatSerial}`;
  let done = false;
  // Once, whoever asks first: the clock, the hurry (which drops the entry BEFORE it fires) or the kill.
  const fireOnce = (): void => {
    if (done) {
      return;
    }
    done = true;
    delete flightBeats[id];
    fire();
  };
  const beat = scheduleParliamentBeat(delayMs, fireOnce);
  flightBeats[id] = {beat, fire: fireOnce};
  return {
    kill: () => {
      if (done) {
        return;
      }
      done = true;
      delete flightBeats[id];
      beat.kill();
    },
  };
}

/**
 * Register a running handle of THIS module's flights — and drive it to rest at once under «дожать». Such a flight
 * settles through its WAITER (one authority), so the registered kill is the handle's silent one.
 */
function runHandle(id: string, handle: CubeFlightHandle): void {
  flightHandles[id] = {tween: handle.tween, kill: () => handle.kill({silent: true})};
  if (hurried) {
    handle.tween.progress(1);
  }
}

export function nextFlightId(prefix: string): string {
  return `${prefix}${++flightSerial}`;
}

/**
 * The layer's `:ref` callback for every proxy it renders. Vue calls it with
 * `null` on the element's UNMOUNT — after `dropFlight` removed the spec — and
 * re-registering the id as `null` kept a dropped flight «registered» forever:
 * the director's wait for its last touchdown never ended (measured: the
 * enactment's hold standing until its ceiling). An unmounted proxy is gone.
 */
export function setFlightEl(id: string, el: HTMLElement | null): void {
  if (el === null) {
    delete flightEls[id];
  } else {
    flightEls[id] = el;
  }
}

export function flightEl(id: string): HTMLElement | null | undefined {
  return flightEls[id];
}

/** Whether a flight is still REGISTERED (its key exists) — a dropped flight's delayed launch must not run. */
export function flightRegistered(id: string): boolean {
  return flightEls[id] !== undefined && flightEls[id] !== null;
}

/** An OWNER's own running flight (no waiter here): a drop kills it through the handle, which settles its callbacks itself. */
export function registerFlightHandle(id: string, handle: CubeFlightHandle): void {
  flightHandles[id] = handle;
}

export function pushCubeFlight(spec: FlightSpec): void {
  parliamentFlights.flights.push(spec);
}

export function pushCardFlight(spec: CardFlightSpec): void {
  parliamentFlights.cardFlights.push(spec);
}

export function pushTokenFlight(spec: TokenFlightSpec): void {
  parliamentFlights.tokenFlights.push(spec);
}

export function pushSparkFlight(spec: SparkFlightSpec): void {
  parliamentFlights.sparkFlights.push(spec);
}

export function pushSealFlight(spec: SealFlightSpec): void {
  parliamentFlights.sealFlights.push(spec);
}

/** The spark `id` is not in the air any more (touched down, dropped, torn down): idempotent. */
function takeSparkDown(id: string): void {
  if (parliamentFlights.sparksAloft.includes(id)) {
    parliamentFlights.sparksAloft = parliamentFlights.sparksAloft.filter((aloft) => aloft !== id);
  }
}

/**
 * Drop a flight: its beat, its handle, its proxy. Its WAITER is SETTLED (the caller hears the touchdown it still owes,
 * once) — unless `silent`: the owner is tearing its own run down and settles its state by name (see `flightWaiters`).
 * A drop after the touchdown is only the proxy's cleanup (the waiter has already been settled).
 */
export function dropFlight(id: string, opts: {silent?: boolean} = {}): void {
  const silent = opts.silent === true;
  flightBeats[id]?.beat.kill();
  delete flightBeats[id];
  const handle = flightHandles[id];
  delete flightHandles[id];
  delete flightEls[id];
  parliamentFlights.flights = parliamentFlights.flights.filter((f) => f.id !== id);
  parliamentFlights.cardFlights = parliamentFlights.cardFlights.filter((f) => f.id !== id);
  parliamentFlights.tokenFlights = parliamentFlights.tokenFlights.filter((f) => f.id !== id);
  parliamentFlights.sparkFlights = parliamentFlights.sparkFlights.filter((f) => f.id !== id);
  parliamentFlights.sealFlights = parliamentFlights.sealFlights.filter((f) => f.id !== id);
  takeSparkDown(id);
  // The flight is gone from every list BEFORE anybody hears its ending: a continuation that launches the next flight
  // finds no trace of this one. An owner's handle settles its own callbacks (or not, when silent); a waiter here
  // deregisters itself before it runs.
  handle?.kill({silent});
  if (silent) {
    delete flightWaiters[id];
  } else {
    flightWaiters[id]?.();
  }
}

/** Every flight id this module knows (a spec, a proxy, a beat, a handle or a waiter) — a drop by prefix misses none. */
function knownFlightIds(): Set<string> {
  return new Set<string>([
    ...Object.keys(flightHandles), ...Object.keys(flightBeats), ...Object.keys(flightWaiters), ...Object.keys(flightEls),
    ...parliamentFlights.flights.map((f) => f.id), ...parliamentFlights.cardFlights.map((f) => f.id),
    ...parliamentFlights.tokenFlights.map((f) => f.id), ...parliamentFlights.sparkFlights.map((f) => f.id),
    ...parliamentFlights.sealFlights.map((f) => f.id),
  ]);
}

/**
 * Drop every flight whose id starts with `prefix` (the vote's landing clears its own delegate flights) — one still in
 * its stagger or not yet rendered included. `silent` as `dropFlight`'s.
 */
export function dropFlightsWithPrefix(prefix: string, opts: {silent?: boolean} = {}): void {
  for (const id of knownFlightIds()) {
    if (id.startsWith(prefix)) {
      dropFlight(id, opts);
    }
  }
}

/**
 * THE WHOLE SCENE'S SILENT TEARDOWN — the section's unmount, the sitting director forcing a stage's resting poses:
 * every flight goes and NO waiter is settled (their callers go with the scene and settle their own state by name).
 * Anything short of that — one owner's flight, one owner's run — is `dropFlight`, which settles.
 */
export function killParliamentFlights(): void {
  hurried = false;
  flightWaiters = {};
  for (const id of Object.keys(flightBeats)) {
    flightBeats[id].beat.kill();
  }
  flightBeats = {};
  const handles = flightHandles;
  flightHandles = {};
  for (const id of Object.keys(handles)) {
    handles[id]?.kill({silent: true});
  }
  flightEls = {};
  parliamentFlights.flights = [];
  parliamentFlights.cardFlights = [];
  parliamentFlights.tokenFlights = [];
  parliamentFlights.sparkFlights = [];
  parliamentFlights.sealFlights = [];
  parliamentFlights.sparksAloft = [];
  // …and a phrase that waits on one of them as a wait of its run hears it (its waiter was forgotten above).
  parliamentFlightsTornDown.emit();
}

/** Whether any proxy is on screen (the section's `--flying` class). */
export function parliamentFlightsAirborne(): boolean {
  return parliamentFlights.flights.length > 0 || parliamentFlights.cardFlights.length > 0 || parliamentFlights.tokenFlights.length > 0 ||
    parliamentFlights.sparkFlights.length > 0;
}

/**
 * THE ALLIANCE'S IMPULSE (TR62 Tharsis Alliance): when an alliance starts to
 * HOLD for the viewer (the partner's second cube landed; the partner came to
 * power), ONE bead of light in the partner's accent leaves the partner's seal
 * and travels to the ally's seal, where the ally's borrowed ring lights on its
 * arrival (`onLanded` — the caller raises the ally's one-shot answer there).
 * Born invisible on the partner's seal, it swells as it leaves and shrinks into
 * the ally — transform / opacity only, on the motion clock. Nothing measurable
 * (a seal not laid out) or reduced motion: the ally answers at once.
 */
export function sendAllianceSpark(args: {from: Rect | undefined, to: Rect | undefined, accent: string, onLanded: () => void}): void {
  const {from, to} = args;
  if (from === undefined || to === undefined || typeof window === 'undefined' || consoleReducedMotionActive()) {
    args.onLanded();
    return;
  }
  const id = nextFlightId('ally-spark');
  pushSparkFlight({id, accent: args.accent});
  parliamentFlights.sparksAloft.push(id);
  const landed = armWaiter(id, () => {
    takeSparkDown(id);
    args.onLanded();
  });
  void nextTick(() => {
    const proxy = flightEls[id];
    if (proxy === null || proxy === undefined) {
      dropFlight(id);
      return;
    }
    const size = proxy.offsetWidth || conLogicalPx(18);
    const x0 = from.left + from.width / 2 - size / 2;
    const y0 = from.top + from.height / 2 - size / 2;
    const x1 = to.left + to.width / 2 - size / 2;
    const y1 = to.top + to.height / 2 - size / 2;
    const dur = consoleMotionMs(ALLIANCE_SPARK_MS) / 1000;
    const lit = dur * 0.22;
    const tl = gsap.timeline();
    tl.set(proxy, {x: x0, y: y0, scale: 0.4, autoAlpha: 0}, 0);
    tl.to(proxy, {autoAlpha: 1, scale: 1.15, duration: lit, ease: 'power2.out'}, 0);
    // BOTH ENDS OF THE SPARK ARE SEEN (П6 — the ends of a flight are visible): it waits at the lit pose on its seal for
    // one PAINTED frame before it leaves, and it arrives WHOLE on the ally's seal — the touch painted, the ring answering
    // — before it dissolves into it. Travelling from t = 0 and fading over the last fifth of the way, a main-thread stall
    // let GSAP catch up and paint the spark's first or last frame half way between the seals — born or landed «nowhere»
    // (TR62's probe, 60–160 px off a seal under load). `addPause` stops the playhead exactly at each end even across a
    // jump; the next painted frame resumes it.
    tl.addPause(lit, () => probeTick(() => tl.resume()));
    tl.to(proxy, {x: x1, y: y1, scale: 0.95, duration: dur, ease: 'power2.inOut'}, lit);
    tl.addPause(lit + dur, () => {
      landed();
      probeTick(() => tl.resume());
    });
    tl.to(proxy, {scale: 0.55, autoAlpha: 0, duration: dur * 0.22, ease: 'power2.in'}, lit + dur);
    let ended = false;
    const end = () => {
      if (ended) {
        return;
      }
      ended = true;
      landed();
      probeTick(() => dropFlight(id));
    };
    tl.eventCallback('onComplete', end);
    runHandle(id, {tween: tl, kill: (opts = {}) => {
      tl.kill();
      gsap.set(proxy, {autoAlpha: 0});
      if (opts.silent !== true) {
        end();
      }
    }});
  });
}

/**
 * THE PARTY'S SEAL TRAVELS TO THE VIEWER (the access scene — the owner, 2026-10-25: «получение эффекта партии должно
 * обыгрываться на самом workspace … связь визуально с тем делегатом»). The delegate that just crossed the threshold
 * is the CAUSE, the new tile in «ВАШИ ЭФФЕКТЫ» the EFFECT, and one object carries the one into the other: the party's
 * seal is born ON that delegate (invisible, a third of its size), lifts a hand's width off it (read: «this delegate won
 * the seal»), travels on a shallow arc to the tile's seal place and settles into it — both ends painted (`addPause`,
 * the law of the visible ends of a flight). `onLanded` is the touchdown (the tile answers there), the proxy dissolves
 * into the tile a beat later. Nothing measurable or reduced motion: `onLanded` at once (the tile answers in place).
 */
export function flyAccessSeal(args: {from: Rect | undefined, to: Rect | undefined, emblemUrl: string, onLanded: () => void}): string | undefined {
  const {from, to} = args;
  if (from === undefined || to === undefined || typeof window === 'undefined' || consoleReducedMotionActive()) {
    args.onLanded();
    return undefined;
  }
  const id = nextFlightId('access-seal');
  pushSealFlight({id, emblemUrl: args.emblemUrl});
  const landed = armWaiter(id, args.onLanded);
  void nextTick(() => {
    const proxy = flightEls[id];
    if (proxy === null || proxy === undefined) {
      dropFlight(id);
      return;
    }
    // The proxy is laid out at the TILE's seal size: it lands 1:1, and is born a third of that on the delegate.
    const size = Math.max(to.width, to.height, conLogicalPx(24));
    gsap.set(proxy, {width: size, height: size});
    const cx0 = from.left + from.width / 2;
    const cy0 = from.top + from.height / 2;
    const x0 = cx0 - size / 2;
    const y0 = cy0 - size / 2;
    const lift = Math.max(size * 1.1, from.height * 0.9);
    const x1 = to.left + to.width / 2 - size / 2;
    const y1 = to.top + to.height / 2 - size / 2;
    const rise = consoleMotionMs(ACCESS_SEAL_RISE_MS) / 1000;
    const travel = consoleMotionMs(ACCESS_SEAL_FLIGHT_MS) / 1000;
    const tl = gsap.timeline();
    tl.set(proxy, {x: x0, y: y0, scale: 0.34, autoAlpha: 0, transformOrigin: '50% 50%'}, 0);
    tl.addPause(0, () => probeTick(() => tl.resume()));
    tl.to(proxy, {autoAlpha: 1, scale: 0.86, y: y0 - lift, duration: rise, ease: 'power3.out'}, 0);
    // the travel: x on a steady glide, y on a shallow arc (up, then down into the tile)
    tl.to(proxy, {x: x1, scale: 1, duration: travel, ease: 'power2.inOut'}, rise);
    tl.to(proxy, {y: Math.min(y0 - lift, y1) - size * 0.6, duration: travel * 0.45, ease: 'sine.out'}, rise);
    tl.to(proxy, {y: y1, duration: travel * 0.55, ease: 'sine.in'}, rise + travel * 0.45);
    tl.addPause(rise + travel, () => {
      landed();
      probeTick(() => tl.resume());
    });
    tl.to(proxy, {autoAlpha: 0, duration: travel * 0.3, ease: 'power1.in'}, rise + travel);
    let ended = false;
    const end = () => {
      if (ended) {
        return;
      }
      ended = true;
      landed();
      probeTick(() => dropFlight(id));
    };
    tl.eventCallback('onComplete', end);
    runHandle(id, {tween: tl, kill: (opts = {}) => {
      tl.kill();
      gsap.set(proxy, {autoAlpha: 0});
      if (opts.silent !== true) {
        end();
      }
    }});
  });
  return id;
}

/**
 * A RESOURCE TOKEN RISES over a real place (a card answered a loser's leave —
 * the renewal's `card-effect`): born invisible over `over` (the owner's
 * reserve stack, the cubes' own touchdown), it enters a hand's width above it
 * (scale + alpha, the ENTER curve), is read, and dissolves as it drifts on
 * (the EXIT curve) — one phrase on the motion clock, never a timer. Nothing
 * lands, so `onLanded` is the phrase's END: the proxy leaves on the next
 * frame. Returns the flight's id, or undefined when nothing is measurable
 * (the caller settles its holds and says so — never silently).
 */
export function riseToken(args: {iconClass: string, amount: number, over: Rect | undefined, delayMs: number, onLanded: () => void}): string | undefined {
  const {over} = args;
  if (over === undefined || typeof window === 'undefined' || consoleReducedMotionActive()) {
    args.onLanded();
    return undefined;
  }
  const id = nextFlightId('sit-token');
  pushTokenFlight({id, iconClass: args.iconClass, amount: args.amount});
  const landed = armWaiter(id, args.onLanded);
  void nextTick(() => {
    const proxy = flightEls[id];
    if (proxy === null || proxy === undefined) {
      dropFlight(id);
      return;
    }
    gsap.set(proxy, {autoAlpha: 0});
    const fire = () => {
      delete flightBeats[id];
      if (flightEls[id] === undefined) {
        // The proxy went before its launch: the phrase ends here, its waiter hears it.
        dropFlight(id);
        return;
      }
      const w = proxy.offsetWidth || conLogicalPx(48);
      const h = proxy.offsetHeight || conLogicalPx(22);
      const ui = conLogicalPx(1);
      // Centred over the place, its foot a hair above the stack's top; the rise is a hand's width.
      const x = over.left + over.width / 2 - w / 2;
      const y0 = over.top - h - 2 * ui;
      const lift = Math.max(h * 1.1, 18 * ui);
      const dur = consoleMotionMs(TOKEN_RISE_MS) / 1000;
      const tl = gsap.timeline();
      tl.set(proxy, {x, y: y0, scale: 0.72, transformOrigin: '50% 100%', autoAlpha: 0}, 0);
      tl.to(proxy, {autoAlpha: 1, scale: 1, y: y0 - lift * 0.55, duration: dur * 0.34, ease: 'power3.out'}, 0);
      tl.to(proxy, {y: y0 - lift, duration: dur * 0.66, ease: 'power1.out'}, dur * 0.34);
      tl.to(proxy, {autoAlpha: 0, duration: dur * 0.3, ease: 'power1.in'}, dur * 0.7);
      let ended = false;
      const end = () => {
        if (ended) {
          return;
        }
        ended = true;
        landed();
        probeTick(() => dropFlight(id));
      };
      tl.eventCallback('onComplete', end);
      const handle: CubeFlightHandle = {tween: tl, kill: () => {
        tl.kill();
        gsap.set(proxy, {autoAlpha: 0});
      }};
      runHandle(id, handle);
    };
    scheduleLaunch(id, args.delayMs, fire);
  });
  return id;
}

/**
 * A PRICE TOKEN LEAVES A REAL PLACE FOR A REAL PLACE (PL-100 — «the resource
 * buys the delegate», TR15 / TR24 / TR34 / TR35): the resource a staged ACTION
 * door pays for its delegate leaves the hero's capsule (the composer's — it
 * ticks on the departure) and lands on the viewer's RESERVE stack (which
 * answers with its landed flash), and only then does the cube lift off that
 * stack — impulse → price → cube, one chain on the motion clock, the cube's
 * law intact (it always comes from the reserve). The token family's own look
 * (the icon, «−N»), born at ITS OWN size centred over the capsule (a pill,
 * never the capsule's box), the proxy flight's glide with its small arc;
 * absorbed on touchdown (a short dissolve), gone a frame later.
 * `onDeparted` fires once the token has visibly left the capsule, `onLanded`
 * at the touchdown (the stack answers), `onAbsorbed` once the dissolve is
 * over and the proxy is gone (the cube lifts then — never over a token still
 * standing on its stack). Returns the flight's id — undefined when nothing is
 * measurable or motion is reduced, and then NOTHING was called: the caller
 * plays the cube at once and the capsule drops on its lift, as it always did.
 */
export function flyPriceToken(args: {
  iconClass: string, amount: number, from: Rect | undefined, to: Rect | undefined, delayMs: number,
  onDeparted: () => void, onLanded: () => void,
  /** The token has been ABSORBED (its dissolve is over, the proxy gone) — the next flight may lift now. */
  onAbsorbed: () => void,
}): string | undefined {
  const {from, to} = args;
  if (from === undefined || to === undefined || typeof window === 'undefined' || consoleReducedMotionActive()) {
    return undefined;
  }
  const id = nextFlightId('price');
  pushTokenFlight({id, iconClass: args.iconClass, amount: args.amount, sign: '−'});
  const departed = onceOnly(args.onDeparted);
  const landed = onceOnly(args.onLanded);
  // The waiter owes the whole chain — departed → landed → absorbed — whichever way the token ends.
  const absorbed = armWaiter(id, () => {
    departed();
    landed();
    args.onAbsorbed();
  });
  void nextTick(() => {
    const proxy = flightEls[id];
    if (proxy === null || proxy === undefined) {
      dropFlight(id);
      return;
    }
    gsap.set(proxy, {autoAlpha: 0});
    const fire = () => {
      delete flightBeats[id];
      if (flightEls[id] === undefined) {
        dropFlight(id);
        return;
      }
      const w = proxy.offsetWidth || conLogicalPx(48);
      const h = proxy.offsetHeight || conLogicalPx(22);
      const born = {left: from.left + from.width / 2 - w / 2, top: from.top + from.height / 2 - h / 2, width: w, height: h};
      // Its foot on the stack's top edge — the place the cube is about to lift from.
      const land = {left: to.left + to.width / 2 - w / 2, top: to.top - h * 0.55, width: w, height: h};
      let ended = false;
      const handle = runTokenFlight({
        proxy,
        from: born,
        to: land,
        durationMs: PRICE_FLIGHT_MS,
        onDeparted: departed,
        onLanded: () => {
          if (ended) {
            return;
          }
          ended = true;
          landed();
          // Absorbed by the stack: a short dissolve, then gone — and only then the next flight (the cube) lifts.
          gsap.to(proxy, {autoAlpha: 0, scale: 0.8, duration: consoleMotionMs(PRICE_ABSORB_MS) / 1000, ease: 'power1.in', onComplete: () => {
            absorbed();
            dropFlight(id);
          }});
        },
      });
      runHandle(id, handle);
    };
    scheduleLaunch(id, args.delayMs, fire);
  });
  return id;
}

/**
 * ONE delegate FIGURE from a real place to a real place — the one entry of
 * every delegate the Parliament moves (a vote, a rival's vote, the lobby's
 * refill, a return home, a support cube, the chair): taken, carried, set down
 * (`runDelegateFlight`). The proxy is born at the source's height and lands
 * at the destination's. Returns the flight's id — undefined when there is
 * nothing measurable (the caller settles the display holds itself). The id
 * is known at BIRTH: the element registers on the next render, so a caller
 * that tracks the flight (the director's «дожать») must not wait for it.
 */
export function flyDelegate(color: Color | 'neutral', from: Rect | undefined, to: Rect | undefined, delayMs: number, onLanded: () => void,
  opts: {/** The proxy stands over the source (the real figure may hide now — the frame it LEAVES its place). */ onLifted?: () => void} = {}): string | undefined {
  if (from === undefined || to === undefined || typeof window === 'undefined' || consoleReducedMotionActive()) {
    opts.onLifted?.();
    onLanded();
    return undefined;
  }
  const id = nextFlightId('f');
  const size = Math.max(8, Math.round(from.height));
  pushCubeFlight({id, color, size});
  const lifted = onceOnly(opts.onLifted);
  // The waiter owes the lift AND the touchdown: a figure cut before its lift still leaves its source.
  const landed = armWaiter(id, () => {
    lifted();
    onLanded();
  });
  void nextTick(() => {
    const proxy = flightEls[id];
    if (proxy === null || proxy === undefined) {
      dropFlight(id);
      return;
    }
    gsap.set(proxy, {autoAlpha: 0});
    // The STAGGER is a beat on the motion clock; dropping the flight kills it (and settles its waiter).
    const fire = () => {
      delete flightBeats[id];
      if (flightEls[id] === undefined) {
        // The proxy was unmounted during the stagger: the figure is simply there — its waiter hears the touchdown.
        dropFlight(id);
        return;
      }
      const handle = runDelegateFlight({
        proxy,
        from,
        to,
        // ONE tempo for the sitting's figures (the support scene's rhythm — one
        // every 90 ms, a wave every 180 ms — is written against it, and only the
        // receiving place may answer at a time: distance-paced flights landed
        // out of launch order and two places answered at once). The vote's
        // own figure paces by its distance (`delegateFlightMs`).
        durationMs: CUBE_FLIGHT_MS,
        onLifted: lifted,
        onLanded: () => {
          // THE HAND-OFF TICK is declared: the proxy has set the figure down and stands over the real one until the
          // next tick (show, then remove) — it is no longer IN THE AIR. The continuation `landed()` runs may launch the
          // next figure in that very tick, so a reader of «one after another» asks this mark, never the bare count
          // (FLAKE ZERO — `console-parliament-bot` (2)+(3): the next lift and this drop are two frame callbacks of ONE
          // frame, a state no frame paints). An ATTRIBUTE — the row's classes are bound.
          flightEls[id]?.setAttribute('data-parl-flight-landed', '');
          landed();
          probeTick(() => dropFlight(id));
        },
      });
      runHandle(id, handle);
    };
    scheduleLaunch(id, delayMs, fire);
  });
  return id;
}

/**
 * THE PLAYER'S CUBE ONTO A PARTY'S BANNER (Septem Tribus:redux — the first action, a resolution won): the SAME carry a
 * delegate flies («взял → понёс → поставил», `runDelegateFlight`), the body a player CUBE. Born at the source's size,
 * set down in the banner's socket. Returns the flight's id — undefined when nothing is measurable or motion is reduced
 * (`onLanded` then runs at once: the same numbers, no flight).
 */
export function flyBannerCube(color: Color, from: Rect | undefined, to: Rect | undefined, onLanded: () => void): string | undefined {
  if (from === undefined || to === undefined || typeof window === 'undefined' || consoleReducedMotionActive()) {
    onLanded();
    return undefined;
  }
  const id = nextFlightId('bc');
  const size = Math.max(8, Math.round(to.height));
  pushCubeFlight({id, color, size, shape: 'cube'});
  const landed = armWaiter(id, onLanded);
  void nextTick(() => {
    const proxy = flightEls[id];
    if (proxy === null || proxy === undefined) {
      dropFlight(id);
      return;
    }
    gsap.set(proxy, {autoAlpha: 0});
    scheduleLaunch(id, 0, () => {
      delete flightBeats[id];
      if (flightEls[id] === undefined) {
        dropFlight(id);
        return;
      }
      runHandle(id, runDelegateFlight({
        proxy, from, to,
        durationMs: BANNER_CUBE_FLIGHT_MS,
        onLanded: () => {
          landed();
          probeTick(() => dropFlight(id));
        },
      }));
    });
  });
  return id;
}

/** The chairman's delegate leaves the card it was taken from and settles on the seat mark of the ledger (`onLanded` pulses the chair). */
export function flySeatDelegate(root: HTMLElement | undefined, color: Color | undefined, from: Rect | undefined, onLanded: () => void): void {
  if (root === undefined || color === undefined || from === undefined) {
    onLanded();
    return;
  }
  const chair = root.querySelector<HTMLElement>(`[data-parl-seat-chair="${color}"]`);
  const r = chair?.getBoundingClientRect();
  // The figure SITS IN the chair: its height is the chair mark's, its base on the mark's floor, centred.
  const to = r === undefined || r.width < 2 ? undefined : {left: r.left + r.width / 2 - r.height * 0.4, top: r.top, width: r.height * 0.8, height: r.height};
  // (`flyDelegate` settles `onLanded` itself on every ending — the unmeasurable one included: never call it twice.)
  flyDelegate(color, from, to, 0, onLanded);
}

/**
 * ONE RESOLUTION DEALT WITH A REAL TURN: a physical card body (its own
 * premium face — the same lightweight vm the slot draws, the deck's back, an
 * edge) is born FACE-DOWN scaled onto the pile's top card, flies to its slot
 * and TURNS on the way (`addCard3DTurn` — the face is readable only past
 * 90°, a one-shot glint as it comes round); the slot's own face shows on the
 * touchdown and the proxy leaves on the next frame. Returns the flight's id,
 * or undefined when nothing is measurable (the caller settles the holds).
 */
export function dealResolutionCard(args: {
  from: Rect | undefined, to: Rect | undefined, delayMs: number, durationMs?: number,
  face: PremiumCardVM | undefined, onLaunch?: () => void, onLanded: () => void, onSideCrossed?: () => void,
  /** The proxy STAYS after the touchdown (a chained phrase takes it from there — a revealed card that is refused); the caller drops it. */
  keep?: boolean, /** The id's prefix (`sit-deal` for a deal; a reveal that will be refused names itself). */ prefix?: string,
}): string | undefined {
  const {from, to, face} = args;
  if (from === undefined || to === undefined || to.width < 4 || face === undefined || typeof window === 'undefined' || consoleReducedMotionActive()) {
    return undefined;
  }
  const id = nextFlightId(args.prefix ?? 'sit-deal');
  pushCardFlight({id, width: Math.round(to.width), height: Math.round(to.height), face, faceUp: false});
  const durationMs = args.durationMs ?? DEAL_FLIGHT_MS;
  const launched = onceOnly(args.onLaunch);
  const landed = armWaiter(id, () => {
    launched();
    args.onLanded();
  });
  void nextTick(() => {
    const proxy = flightEls[id];
    if (proxy === null || proxy === undefined) {
      dropFlight(id);
      return;
    }
    gsap.set(proxy, {autoAlpha: 0});
    const card = readCard3DInner(proxy);
    if (card !== undefined) {
      setCard3DFace(card, false);
    }
    const fire = () => {
      delete flightBeats[id];
      if (flightEls[id] === undefined) {
        dropFlight(id);
        return;
      }
      launched();
      const handle = runCardDealFlight({
        proxy,
        from,
        to,
        durationMs,
        onLanded: () => {
          landed();
          if (args.keep !== true) {
            probeTick(() => dropFlight(id));
          }
        },
      });
      if (card !== undefined) {
        // THE TURN, layered onto the flight's own timeline: one gesture.
        const dur = consoleMotionMs(durationMs) / 1000;
        addCard3DTurn(handle.tween, {
          card, at: dur * 0.24, dur: dur * 0.62, to: FACE_UP_DEG, from: FACE_DOWN_DEG,
          reduced: false, glintClass: DEAL_TURN_GLINT, onSideCrossed: args.onSideCrossed,
        });
      }
      runHandle(id, handle);
    };
    scheduleLaunch(id, args.delayMs, fire);
  });
  return id;
}

/** A card leaving the table: the turn face-DOWN before the carry, and the carry itself (base ms). */
export const LEAVE_TURN_MS = 340;
/** …the carry starts this far into the turn: the card is past its edge when it begins to travel. */
export const LEAVE_TURN_LEAD_MS = 190;
export const LEAVE_CARRY_MS = 460;
/** The pile's own gesture when the discard turns over into a new deck (base ms, the whole phrase). */
export const RESHUFFLE_MS = 760;

/**
 * A CARD LEAVES THE TABLE — a face-up proxy already standing over its card
 * (`parkFace`'s) is TURNED OVER where it lies (the physical turn: pitch and
 * push toward the viewer, the edge lit as it passes through its plane — the
 * same body, the same law: never opacity on the inner, never an overshoot on
 * the turn) and, past its edge, CARRIED off along a low arc onto the discard
 * pile, shrinking into the pile's top card. The touchdown is the event: the
 * proxy leaves on the next frame and the pile is one card thicker. No fade —
 * a card that is put away lands somewhere. `onLift` fires the frame the card
 * starts to turn (the slot under it may read as empty from here). False when
 * nothing is measurable: the caller settles its holds and says so.
 */
export function flyCardOffTable(args: {
  id: string, to: Rect | undefined, delayMs: number, onLift?: () => void, onLanded: () => void,
}): boolean {
  const {id, to} = args;
  const proxy = flightEls[id];
  const card = readCard3DInner(proxy);
  const lifted = onceOnly(args.onLift);
  const landed = armWaiter(id, () => {
    lifted();
    args.onLanded();
  });
  if (proxy === null || proxy === undefined || to === undefined || card === undefined || consoleReducedMotionActive()) {
    dropFlight(id);
    return false;
  }
  const r = proxy.getBoundingClientRect();
  const from: Rect = {left: r.left, top: r.top, width: r.width, height: r.height};
  const fire = () => {
    delete flightBeats[id];
    if (flightEls[id] === undefined) {
      dropFlight(id);
      return;
    }
    lifted();
    const handle = runCardDealFlight({
      proxy, from, to, durationMs: LEAVE_CARRY_MS, leadInS: consoleMotionMs(LEAVE_TURN_LEAD_MS) / 1000,
      onLanded: () => {
        landed();
        probeTick(() => dropFlight(id));
      },
    });
    addCard3DTurn(handle.tween, {card, at: 0, dur: consoleMotionMs(LEAVE_TURN_MS) / 1000, to: FACE_DOWN_DEG, from: FACE_UP_DEG, reduced: false});
    runHandle(id, handle);
  };
  scheduleLaunch(id, args.delayMs, fire);
  return true;
}

/**
 * THE DISCARD TURNS OVER INTO A NEW DECK — the rule's own visible event: the
 * pile's top cards (up to three backs, the count the pile shows) LIFT off
 * the discard together, FAN a little and gather (the squaring of a pile
 * about to be shuffled — one gesture, never a riffle), and SLIDE as one
 * stack onto the deck's place, where they land: the deck reads its new count
 * and the discard its remainder on that touchdown. Returns the flights'
 * ids (empty when nothing is measurable — the caller settles and says so).
 */
export function runReshuffle(args: {from: Rect | undefined, to: Rect | undefined, cards: number, delayMs: number, onLanded: () => void}): Array<string> {
  const {from, to} = args;
  if (from === undefined || to === undefined || args.cards <= 0 || typeof window === 'undefined' || consoleReducedMotionActive()) {
    args.onLanded();
    return [];
  }
  const n = Math.min(3, args.cards);
  const ids: Array<string> = [];
  for (let i = 0; i < n; i++) {
    const id = nextFlightId('sit-shuffle');
    pushCardFlight({id, width: Math.round(from.width), height: Math.round(from.height)});
    ids.push(id);
  }
  // ONE waiter for the stack, on the first id (the one that carries the handle).
  const key = ids[0];
  const stackLanded = armWaiter(key, args.onLanded);
  void nextTick(() => {
    const proxies = ids.map((id) => flightEls[id]).filter((el): el is HTMLElement => el !== null && el !== undefined);
    if (proxies.length !== ids.length) {
      ids.forEach((id) => dropFlight(id));
      return;
    }
    const ui = conLogicalPx(1);
    // Born on the pile, the top card last (the pile's own order), invisible until the launch.
    proxies.forEach((proxy, i) => {
      gsap.set(proxy, {x: from.left + i * 0.9 * ui, y: from.top - i * 0.9 * ui, rotation: 0, scale: 1, transformOrigin: '50% 50%', autoAlpha: 0});
    });
    const s = (ms: number) => consoleMotionMs(ms) / 1000;
    const fire = () => {
      delete flightBeats[key];
      if (flightEls[key] === undefined) {
        ids.forEach((id) => dropFlight(id));
        return;
      }
      const tl = gsap.timeline();
      tl.set(proxies, {autoAlpha: 1}, 0);
      // LIFT and FAN: the stack comes off the pile and spreads by a hand's width…
      proxies.forEach((proxy, i) => {
        const spread = (i - (n - 1) / 2);
        tl.to(proxy, {y: `-=${9 * ui}`, x: `+=${spread * 7 * ui}`, rotation: spread * 9, duration: s(RESHUFFLE_MS * 0.28), ease: 'power2.out'}, 0);
        // …and GATHERS square again (the shuffle's own squaring), then the whole stack SLIDES to the deck's place.
        tl.to(proxy, {x: from.left + i * 0.9 * ui, rotation: 0, duration: s(RESHUFFLE_MS * 0.22), ease: 'power2.inOut'}, s(RESHUFFLE_MS * 0.3));
        tl.to(proxy, {x: to.left + to.width / 2 - from.width / 2 + i * 0.9 * ui, y: to.top + to.height / 2 - from.height / 2 - i * 0.9 * ui, duration: s(RESHUFFLE_MS * 0.42), ease: 'power2.inOut'}, s(RESHUFFLE_MS * 0.56));
      });
      let landed = false;
      const land = () => {
        if (landed) {
          return;
        }
        landed = true;
        stackLanded();
        probeTick(() => ids.forEach((id) => dropFlight(id)));
      };
      tl.eventCallback('onComplete', land);
      const handle: CubeFlightHandle = {tween: tl, kill: () => {
        tl.kill();
        gsap.set(proxies, {autoAlpha: 0});
      }};
      // ONE handle for the stack (the first id carries it; the rest are dropped with it).
      runHandle(key, handle);
    };
    scheduleLaunch(key, args.delayMs, fire);
  });
  return ids;
}

/**
 * «ДОЖАТЬ»: every flight still waiting for its stagger launches NOW, and
 * every flight in the air is driven to its touchdown — the landing callbacks
 * fire in order, the proxies leave on the next frame. The director's A-during-
 * a-beat; never a skipped touchdown, never a proxy left in the air.
 */
export function finishParliamentFlights(): void {
  for (const id of Object.keys(flightBeats)) {
    const pending = flightBeats[id];
    pending.beat.kill();
    delete flightBeats[id];
    pending.fire();
  }
  for (const id of Object.keys(flightHandles)) {
    flightHandles[id]?.tween.progress(1);
  }
}
