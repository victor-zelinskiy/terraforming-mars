/*
 * CONSOLE RESOURCE TRANSFER — the run lifecycle of the shared premium
 * "receiving resources" language (console-native only):
 *
 *   reward source → a physical resource chip carrying its amount → the exact
 *   destination zone in the left panel → the delta chip.
 *
 * Two clients today: the patent-sale payout (one M€ chip out of the trade
 * terminal, `arrival: 'hold'` — the chip rests on the M€ row until the gated
 * commit fires the delta chip, then `settleResourceTransfers()` absorbs it)
 * and the played-card reward beat (`arrival: 'auto'` — the view is ALREADY
 * committed under the PANEL REWARD HOLD, and each chip's touchdown releases
 * its metric from the hold, firing that delta chip at the exact contact).
 *
 * THE PANEL REWARD HOLD is the framework's delayed-visual-commit half (the
 * startSetupReveal idiom, generalized): ConsoleResourcePanel displays every
 * held metric MINUS its pending amount, so committing the authoritative view
 * doesn't fire the reward's delta chips early — each release makes the
 * displayed value jump by exactly the transferred amount, and the existing
 * AnimatedMetricValue fires the chip from that honest watch transition. One
 * value system (the committed view), one chip system (unchanged) — the hold
 * only re-times WHEN the panel shows the reward.
 *
 * Anchors are resolved from the REAL interface at flight time (never a fixed
 * trajectory): the played card's slot in «Разыграно», the sale terminal's
 * slit, the panel's stock DIGITS (the ink, never the column's reserve — see
 * `targetPointFor`) / production plate / the chosen host card / the
 * additional-resources satellite. A transfer whose source or target
 * can't be measured degrades honestly: no flight, its hold releases at once
 * (the delta chip fires marginally later than the commit — never lost).
 *
 * DESKTOP SAFETY: only console-shell flows call into this module; nothing
 * here is reachable from the desktop surfaces.
 */

import {pageErrorLine, reportDiagnosticError} from '@/client/diagnostics/diagnosticsCapture';
import {reactive, nextTick, shallowRef} from 'vue';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {conUiScale} from '@/client/console/consoleLayoutProfile';
import {restingRectOf} from '@/client/console/cardFlight/landingRect';
import {
  ResourceTransferSpec, TransferCover, TransferEnd, TransferEndLike, TransferPoint, TransferRect,
  transferFlightBudgetMs, transferWaveDelayMs, sourceSpawnPoint, cardResourceKey, isTransferEnd, transferEndOf, transferEndPoint,
  TRANSFER_BEAT_MS, TRANSFER_DETACH_COVER_MAX_MS, TRANSFER_DETACH_WAIT_MS, clampTransferPace, RATING_RAIL_KEY, VP_RAIL_KEY, isVpTransfer, transferLaunchFor,
  railRowKey, transferSignedAmount, NO_TRANSFER_COVER, transferPaintPlan, TRANSFER_HANDOVER_FROM, boxTouchesAny,
} from '@/client/console/resourceTransfer/resourceTransferModel';
import {
  TransferFlightPaint, TransferFlightReport, TransferStagePiece, runDetachedTransferFlight, runTransferFlight, settleTransferChip, killTransferPiece, settleOpenTransferGuards,
  TransferWaveSlot, createTransferWaveGate, releaseLandingSlot, releaseWaveSlot,
} from '@/client/console/resourceTransfer/resourceTransferDirector';
import {polled} from '@/client/console/kernel/flowScope';
import {flowClock} from '@/client/console/kernel/flowClock';
import {beginCeilingWait, endedByBudget} from '@/client/console/waitGraph/ceilingWait';
import {pageStarvedNow} from '@/client/console/kernel/frameWitness';
import {
  PLACE_NOT_MOUNTED, saysNotInDocument,
  firstVisibleEnd, fullscreenOverlayOf, paintsOver, TransferEndOptions, TransferEndVerdict, transferEndVerdict, unpaintedUnder,
} from '@/client/console/resourceTransfer/transferEndVisible';
import {createWaveOrigins} from '@/client/console/resourceTransfer/waveOrigin';
import {interfaceAside, interfaceBack} from '@/client/console/resourceTransfer/interfaceAside';

export type TransferFlight = {
  id: number,
  spec: ResourceTransferSpec,
  /** The run that launched this chip declared its source is the MARS BOARD
   *  (`ResourceTransferRun.fromBoard`) — the layer reads it to recede with
   *  the board under an open workspace. */
  fromBoard: boolean,
  /** The run plays INSIDE a standing decision surface (`ResourceTransferRun.inSurface`); absent = a blocking wave. */
  inSurface?: boolean,
  /**
   * THE TOKEN's ROAD CROSSES THE BAND under the status strip (the pending decision's card, the banner chips — a
   * notification surface above every scene, which no token may fly under): measured at the run's start, the band
   * steps out of the column for the flight's life (`con-root--strip-intake` — the yield #168 made for a seat's intake).
   */
  crossesBand?: boolean,
};

export const resourceTransferState = reactive({
  flights: [] as Array<TransferFlight>,
  nonce: 0,
  /**
   * A wave is mid-flight (chips in the air before their touchdowns). Kept
   * REACTIVE (not a plain module `let`) on purpose: `isResourceTransferActive`
   * — the animation-hold supplier predicate — ORs it with `flights.length`, and
   * the animation-hold `watch` short-circuits `runActive || …`, so if this were
   * non-reactive the watcher would drop its `flights` dependency the moment it
   * read a `true` here and NEVER re-fire — orphaning the 35 s safety ceiling
   * (which then force-releases a hold that already ended). Reactive ⇒ the
   * watcher re-evaluates on every transition of BOTH terms.
   */
  runActive: false,
  /** How many IN-SURFACE waves are mid-flight (`ResourceTransferRun.inSurface`) — the same reactivity contract as `runActive`. */
  surfaceRuns: 0,
});

// ── leak diagnostics ────────────────────────────────────────────────────────
// A bounded in-memory trail of the module's lifecycle. It costs nothing at
// runtime (a capped ring of plain objects) and is dumped ONLY when the
// animation-hold safety ceiling force-releases `resource-transfer` — so a
// leaked hold prints the exact wave that never cleaned up (which run started,
// which flights were added, which were removed, whether it ended / threw /
// settled), instead of a bare "leaked hold?".

type TransferTrailEvent = {t: number, runId: number | undefined, ev: string, detail?: unknown};
const transferTrail: Array<TransferTrailEvent> = [];
const TRAIL_CAP = 60;
let runIdSeq = 0;

function trailNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ?
    Math.round(performance.now()) : 0;
}

/** The trail's reactive tick — the `?trail=1` overlay re-reads the tail on it (nothing else reads it). */
export const transferTrailState = reactive({seq: 0});

function trail(runId: number | undefined, ev: string, detail?: unknown): void {
  transferTrail.push({t: trailNow(), runId, ev, detail});
  if (transferTrail.length > TRAIL_CAP) {
    transferTrail.splice(0, transferTrail.length - TRAIL_CAP);
  }
  transferTrailState.seq++;
}

/**
 * A NAMED EVENT OF A FLIGHT'S OWNER in the same trail (T09, decision 8): the rail half's seed verdict
 * (`rail:seed {key, verdict, mismatches, owed}`) and its end (`rail:end {why}`), the fold's own steps — so a report from
 * the field («the price flew into nowhere») comes with WHY, beside the flights it is about.
 */
export function noteTransferTrail(ev: string, detail?: unknown): void {
  trail(undefined, ev, detail);
}

/** The last `n` trail events (the `?trail=1` overlay; `__conReady().transfer`). */
export function transferTrailTail(n = 40): ReadonlyArray<{t: number, runId: number | undefined, ev: string, detail?: unknown}> {
  return transferTrail.slice(-n);
}

/** Dumped into the animation-hold ceiling warn — the full leak picture. */
export function resourceTransferDiagnostics(): unknown {
  return {
    runActive: resourceTransferState.runActive,
    flights: resourceTransferState.flights.map((f) => ({
      id: f.id, channel: f.spec.channel, resource: f.spec.resource, amount: f.spec.amount,
    })),
    heldChipIds: heldChips.map((h) => h.id),
    stageBound: stage !== undefined,
    liveEnds: [...liveEnds.values()].map((e) => ({id: e.id, from: e.from === undefined ? null : describeEl(e.from), to: e.to === undefined ? null : describeEl(e.to), left: e.left})),
    trail: transferTrail.slice(-40),
    held: heldRowsSaid(),
  };
}

// ── THE LAW OF THE FOLD — a surface never folds under its own token (T09, ledger BY) ─────────────────────────────────
//
// T06 made a flight's ends OBJECTS and let a surface fold on its tokens' departure (`onLeft`). That was the law for a
// SOURCE only: a PRICE leaves the rail and is absorbed at a printed icon ON the folding surface — its `onLeft` (the pop
// off the rail) told the surface it could go while the token was still flying INTO it. The symmetric law is one
// question asked of the engine, which knows both ends of every token as objects: «is any token in the air still BORN on
// this surface (not yet left it) or still LANDING on it (not yet absorbed)?». `surfaceClear(el)` resolves when the answer
// is no — every host folds on it, never on a clock, never on a departure alone.

type LiveEnds = {
  id: number,
  spec: ResourceTransferSpec,
  /** The element the token is born on — matters until its departure (`left`). */
  from?: Element,
  /** The element the token lands on — matters until it is absorbed (the flight's removal). */
  to?: Element,
  left: boolean,
  /** The band surfaces the two ends stood on at the flight's start (the sentinel asks whether they LEFT under it). */
  fromSurface?: Element,
  toSurface?: Element,
  /** Every element each end stood under at the flight's start — the FRAME a token stands in is decided there, once (`frameKeepsTokens`). */
  fromChain: ReadonlyArray<Element>,
  toChain: ReadonlyArray<Element>,
};

const liveEnds = new Map<number, LiveEnds>();
/** The folds and the frame holds waiting for tokens to land — each with ITS question (a surface's, a frame's). */
const clearWaiters: Array<{holds: () => boolean, settle: () => void}> = [];

/**
 * THE REGISTRY's REACTIVE EDGE (invariant 17): the ends live in a plain Map, and a cached reader of «does this surface
 * hold tokens» — the guarded conclusion of a workspace (`frameKeepsTokens`) — must be woken when one enters or
 * leaves. Bumped by every writer of the registry and of the surfaces' debts.
 */
const tokenEdge = shallowRef(0);
/**
 * What each frame (by its root's selector) waited to the ceiling of its hold: those tokens and those series hold it no
 * longer — a lost end holds no frame. A token registered after, or a series owed again, holds it anew.
 */
// (Both are renewed by the session's end — `abortResourceTransfers`: a token of the last game holds no frame.)
const frameHoldWaitedOut = new Map<string, {ends: Set<number>, debts: Set<string>}>();
const frameHoldBounded = new Set<string>();

/** Every element `el` stands under, itself first — read ONCE, at the registration that needs it. */
function ancestry(el: Element | undefined): ReadonlyArray<Element> {
  const chain: Array<Element> = [];
  for (let at: Element | null = el ?? null; at !== null; at = at.parentElement) {
    chain.push(at);
  }
  return chain;
}

const standsIn = (chain: ReadonlyArray<Element>, rootSelector: string): boolean => chain.some((el) => el.matches(rootSelector));

/** The tokens and the owed series that stand in the frame whose root matches `rootSelector` — and that it has not waited out. */
function frameHolders(rootSelector: string): {ends: Array<number>, debts: Array<string>} {
  const out = frameHoldWaitedOut.get(rootSelector);
  const ends = [...liveEnds.values()]
    .filter((e) => out?.ends.has(e.id) !== true &&
      ((!e.left && e.from !== undefined && standsIn(e.fromChain, rootSelector)) || (e.to !== undefined && standsIn(e.toChain, rootSelector))))
    .map((e) => e.id);
  const debts = [...debtChains]
    .filter(([host, chain]) => out?.debts.has(host) !== true && standsIn(chain, rootSelector))
    .map(([host]) => host);
  return {ends, debts};
}

const frameHeld = (rootSelector: string): boolean => {
  const held = frameHolders(rootSelector);
  return held.ends.length > 0 || held.debts.length > 0;
};

/**
 * DO TOKENS KEEP THIS WORKSPACE FRAME STANDING — a token still born in it or landing in it, or a series a host still owes
 * it; read REACTIVELY and BOUNDED. The question of the guarded conclusion (`outcomeController` — the row «tokens stand on
 * its surface»), asked of the frame's ROOT SELECTOR (`workspaceFrameSelector`):
 *
 * a finished flow's workspace leaves through one conclusion, which asked about a nested step, an owed step, the
 * claim, a prompt — and never about the tokens. The claim was what kept the frame while an action's rail half flew;
 * «Взять всё» on the drawn batch is licensed to release the claim at once, and the frame then left under the price
 * still landing on its printed icon and the gain still being born on it («a frame left with tokens on its surface —
 * card-actions», the fourth hundred's game 1289 — «Точная организация»: a discard, a draw, steel in, M€ out).
 *
 * THE FRAME A TOKEN STANDS IN IS DECIDED AT ITS REGISTRATION, never read off the live document (FREEZE ZERO — the nightly
 * `hidden` pass on main, run 48360584475, `terralabs-research`: «"hand" concluded on the re-ask cadence … nothing its
 * facts read had moved; it last held on: live-outcome»). The answer was `surface.contains(end)` over the element a
 * `querySelector` returned that instant — a DOM term with no reactive edge inside the conclusion's cached facts: the
 * play composer's price still flying into its printed icon (the page behind another window paints no frame of it), the
 * composer moved out from under the hand's root, and the hold vanished with nothing written — the debt's cadence found
 * the ending «free» three seconds later and closed the hand under its own token. Read from the ends' ancestry as it
 * stood when they were registered, the answer moves only with the registry (`tokenEdge`): a step teleported out of its
 * host, or a host that re-mounts, does not unmake what the token is owed.
 *
 * Bounded by the frame's own clear wait (`boundFrameTokenHold` — armed by the conclusion that refused): past its ceiling
 * the tokens and series standing then hold the frame no longer, and the ceiling has said which end was lost.
 */
export function frameKeepsTokens(rootSelector: string): boolean {
  void tokenEdge.value;
  return frameHeld(rootSelector);
}

/** The conclusion refused for the tokens: the frame's hold is bounded from here (idempotent per frame). */
export function boundFrameTokenHold(rootSelector: string): void {
  if (frameHoldBounded.has(rootSelector) || !frameHeld(rootSelector)) {
    return;
  }
  frameHoldBounded.add(rootSelector);
  void clearWait(() => frameHeld(rootSelector), `frame ${rootSelector}`, () => frameEndsLine(rootSelector)).then((onCeiling) => {
    frameHoldBounded.delete(rootSelector);
    // Ended on its ceiling (it has said so): what stands now holds the frame no longer.
    if (onCeiling) {
      const held = frameHolders(rootSelector);
      const out = frameHoldWaitedOut.get(rootSelector) ?? {ends: new Set<number>(), debts: new Set<string>()};
      held.ends.forEach((id) => out.ends.add(id));
      held.debts.forEach((host) => out.debts.add(host));
      frameHoldWaitedOut.set(rootSelector, out);
    }
    tokenEdge.value++;
  });
}

function frameEndsLine(rootSelector: string): Array<string> {
  const held = frameHolders(rootSelector);
  return held.ends.map((id) => {
    const e = liveEnds.get(id);
    return `${id}:${e?.spec.channel}:${e?.spec.resource}`;
  }).concat(held.debts.map((host) => `owed by ${host}`));
}

/*
 * A SERIES OF RUNS IS ONE DEBT OF ITS SURFACE (freeze zero, stage 1 — CI's `fz3` · CPU ×4 on `arwind-sitting-win-solo`,
 * 2026-11-18: «surface folded under its token — the birth of stock:titanium off … (section.con-parl.con-ws faded)»).
 *
 * `surfaceClear` knows the tokens a run REGISTERED. A host that pays in turn — the Parliament's reward: the steel's
 * wave, then the titanium's, one run each — holds no token at all between two of its runs, and a fold that waited for
 * the first wave ran in that gap: the B owed since the steel left collapsed the Parliament fifty milliseconds before
 * the titanium was born off its card. The host knows what it still has to fly; it says so ONCE, when it takes the
 * series, and settles it when the last of it has landed (or was released) — the surface holds until then, whatever
 * stands between two runs. Keyed by the host: the same key again replaces its debt.
 */
const surfaceDebts = new Map<string, Element>();
/** …and the ancestry each owed surface stood under when the debt was taken (the frame it holds — `frameKeepsTokens`). */
const debtChains = new Map<string, ReadonlyArray<Element>>();

/** `host` still owes `surface` tokens of a series it has taken — the surface holds until {@link settleSurfaceDebt}. */
export function oweSurfaceTokens(host: string, surface: Element | null | undefined): void {
  if (surface === null || surface === undefined) {
    return;
  }
  surfaceDebts.set(host, surface);
  debtChains.set(host, ancestry(surface));
  // (A series owed again is a new promise: no frame has waited it out.)
  frameHoldWaitedOut.forEach((out) => out.debts.delete(host));
  tokenEdge.value++;
  trail(undefined, 'surface:owed', {host, surface: describeEl(surface)});
}

/** The series is over (landed, released, aborted): the debt is gone, and a fold waiting on it is told. Idempotent. */
export function settleSurfaceDebt(host: string): void {
  debtChains.delete(host);
  if (surfaceDebts.delete(host)) {
    trail(undefined, 'surface:settled', {host});
    wakeClearWaiters();
  }
}

/** The surfaces a flight end may stand on and fold under it — a band surface, the play scene's receiving stage. */
const FOLDING_SURFACE = '.con-ws, .con-recv';

/** Does `surface` still carry a token's end — a birth not yet left, a landing not yet absorbed? */
export function surfaceHoldsTokens(surface: Element | null | undefined): boolean {
  if (surface === null || surface === undefined || !surface.isConnected) {
    return false;
  }
  for (const e of liveEnds.values()) {
    if ((!e.left && e.from !== undefined && surface.contains(e.from)) || (e.to !== undefined && surface.contains(e.to))) {
      return true;
    }
  }
  // …or a host still owes it the rest of a series (`oweSurfaceTokens`).
  for (const owed of surfaceDebts.values()) {
    if (owed === surface || surface.contains(owed)) {
      return true;
    }
  }
  return false;
}

/**
 * DOES ANY BAND SURFACE STILL CARRY A TOKEN — an end born on it or landing on it, or a series a host still owes it? The
 * question of a fold that takes EVERY band surface at once: «МАРС ТЕРРАФОРМИРОВАН»'s recede fades every `.con-ws` by
 * opacity (`.con-root--terraformed`), so it is the law of the fold asked of all of them (FREEZE ZERO · #290 — the recede
 * took «ДЕЙСТВИЯ КАРТ» from under Mining Mechs' spend, armed by the very view that answered the action). Read
 * REACTIVELY — every writer of the registry and of the debts bumps its edge; a surface mounting or leaving is read by
 * the asker's own re-read.
 */
export function bandSurfacesHoldTokens(): boolean {
  void tokenEdge.value;
  if (typeof document === 'undefined') {
    return false;
  }
  return Array.from(document.querySelectorAll(FOLDING_SURFACE)).some((surface) => surfaceHoldsTokens(surface));
}

/**
 * THE FOLD'S ONE QUESTION: resolves once `surface` is neither the SOURCE of a token still to leave it nor the
 * DESTINATION of a token still to be absorbed on it — at once when it is not (or is gone). Ask it AFTER the runs that may
 * touch the surface have STARTED (a run registers its tokens synchronously, in the call). Bounded: a run that stalls is
 * dropped by its own safety, and a ceiling past every honest flight names itself in the trail (never a silent wait).
 */
export function surfaceClear(surface: Element | null | undefined): Promise<void> {
  if (!surfaceHoldsTokens(surface)) {
    return Promise.resolve();
  }
  trail(undefined, 'surface:wait', {surface: describeEl(surface as Element), ends: liveEndsOn(surface as Element)});
  return clearWait(() => surfaceHoldsTokens(surface), describeEl(surface as Element), () => liveEndsOn(surface as Element)).then(() => undefined);
}

/**
 * THE WAIT FOR TOKENS TO LAND, asked by its own question (`holds` — a surface's, a frame's): resolves `false` when the
 * question answers no (at a write of the registry), `true` when it ended on its ceiling — and a ceiling is a lost end
 * only while the question STILL answers yes there (a surface that stopped holding with nothing written — it left, or
 * the end moved off it — is met, not lost). `detail` names the wait; `ends` lists what stands, for the trail.
 */
function clearWait(holds: () => boolean, detail: string, ends: () => Array<string>): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let done = false;
    let onCeiling = false;
    // THE WAIT IS A NODE OF THE WAIT GRAPH FOR ITS WHOLE LIFE — begun HERE, with the wait, never at its ceiling: the tokens
    // fly on frames, and its ceiling is judged against the frames the page painted WHILE IT STOOD (law 25,
    // `ceilingWait.ts`). Begun at the ceiling, its witness watched nothing — every ceiling read «the page painted», and a
    // fold that waited out a page behind another window was filed as a lost end (the nightly `hidden` pass on main, run
    // 48360584475 — `terralabs-research`, two lines of a wait that stood wholly on a page that did not paint).
    const wait = beginCeilingWait({id: 'transfer:surface-clear', owner: 'consoleResourceTransfer', what: 'the tokens on a folding surface landed',
      maxMs: SURFACE_CLEAR_CEILING_MS, detail});
    // A GUARANTEED release (the kernel's — whoever folds the surface awaits this): at the ceiling, or when the game screen
    // leaves, whichever comes first.
    const owner = consoleSessionScope();
    const disarmCeiling = owner.guarantee(SURFACE_CLEAR_CEILING_MS, 'the tokens on a folding surface landed', () => {
      if (done) {
        return;
      }
      if (owner.ended !== undefined) {
        // The game screen left first: nothing is owed to a surface of a game that is over — abandoned, nothing said.
        wait.end();
      } else if (holds()) {
        trail(undefined, 'surface:ceiling', {surface: detail, ends: ends()});
        // …and on the wait graph's worklist: a surface still carrying a token past every honest flight is a lost end —
        // on a page that painted (on one that did not, the line says the page's reason).
        onCeiling = true;
        wait.ceiling();
      }
      // (…and one that holds nothing any more — it left, or the end moved off it, with no write of the registry to say
      // so — is met: no end of ITS was lost.)
      settle();
    });
    const settle = () => {
      if (done) {
        return;
      }
      done = true;
      // (Met — unless the ceiling or the owner's end already closed the node: then this is a no-op.)
      wait.met();
      disarmCeiling();
      const at = clearWaiters.findIndex((w) => w.settle === settle);
      if (at >= 0) {
        clearWaiters.splice(at, 1);
      }
      resolve(onCeiling);
    };
    clearWaiters.push({holds, settle});
  });
}

/** Past every honest flight (a pop, an arc, an absorb, a detached wait) — the ceiling of one `surfaceClear`, never its signal. */
export const SURFACE_CLEAR_CEILING_MS = 9000;

function liveEndsOn(surface: Element): Array<string> {
  return [...liveEnds.values()]
    .filter((e) => (!e.left && e.from !== undefined && surface.contains(e.from)) || (e.to !== undefined && surface.contains(e.to)))
    .map((e) => `${e.id}:${e.spec.channel}:${e.spec.resource}${!e.left && e.from !== undefined && surface.contains(e.from) ? ' born here' : ' lands here'}`)
    .concat([...surfaceDebts].filter(([, owed]) => owed === surface || surface.contains(owed)).map(([host]) => `owed by ${host}`));
}

function wakeClearWaiters(): void {
  tokenEdge.value++;
  for (const waiter of [...clearWaiters]) {
    if (!waiter.holds()) {
      waiter.settle();
    }
  }
}

/** A token's two ends enter the registry — called in the run's synchronous half, before the first `await`. */
export function registerTransferEnds(id: number, spec: ResourceTransferSpec, from: Element | undefined, to: Element | undefined): void {
  liveEnds.set(id, {
    id, spec, from, to, left: false,
    fromSurface: from?.closest(FOLDING_SURFACE) ?? undefined,
    toSurface: to?.closest(FOLDING_SURFACE) ?? undefined,
    fromChain: ancestry(from),
    toChain: ancestry(to),
  });
  tokenEdge.value++;
}

/** The token has LEFT its source (its pop is over, or it was never born). */
export function markTransferEndLeft(id: number): void {
  const e = liveEnds.get(id);
  if (e !== undefined && !e.left) {
    e.left = true;
    wakeClearWaiters();
  }
}

/** The token is gone — absorbed, degraded, stalled or aborted: neither end holds anything any more. */
export function dropTransferEnds(id: number): void {
  if (liveEnds.delete(id)) {
    wakeClearWaiters();
  }
}

/** Test-only: forget every registered end and settle every waiter. */
export function resetTransferEnds(): void {
  liveEnds.clear();
  surfaceDebts.clear();
  debtChains.clear();
  frameHoldWaitedOut.clear();
  frameHoldBounded.clear();
  tokenEdge.value++;
  [...clearWaiters].forEach((w) => w.settle());
}


/**
 * THE FOLD SENTINEL (T09, decision 7): a token whose end stood on a band surface that LEFT while the token was still
 * flying to it (or before it was born off it) — the surface folded under its own token. Not a degrade the framework
 * absorbs quietly: the law `surfaceClear` states was broken by a host, and every e2e spec turns it red (the harness's
 * `transferEndsGuard` reads this marker beside «end not painted»). Every build.
 */
function foldSentinel(id: number, end: 'birth' | 'touchdown'): void {
  const e = liveEnds.get(id);
  const surface = end === 'birth' ? e?.fromSurface : e?.toSurface;
  const el = end === 'birth' ? e?.from : e?.to;
  if (e === undefined || surface === undefined || el === undefined) {
    return;
  }
  if (!surface.isConnected || surfaceOpacity(surface) < 0.5) {
    console.warn(`[transfer] surface folded under its token — the ${end} of ${e.spec.channel}:${e.spec.resource}${e.spec.targetCard !== undefined ? `@${e.spec.targetCard}` : ''} ${end === 'birth' ? 'off' : 'into'} ${describeEl(el)} (${describeEl(surface)} ${surface.isConnected ? 'faded' : 'gone'})`);
  }
}

/**
 * THE FOLD's OWN WITNESS, IN SHADOW (freeze zero — CI `fz0` · duo, `arwind-chairman-quest-solo`, 2026-11-19).
 *
 * The sentinel above judges a fold at the TOKEN's end — by which time the surface may have left for a reason that is
 * the token's own (its debt settled by its ceiling), and the line cannot say WHICH verb took the surface away: the
 * collapse asks `surfaceClear` (R16), and a dozen other ways off the stack do not. This asks the question where the
 * fold happens: a workspace's frame left the live stack (popped, closed, parked, aside for the board) while its
 * surface still held a token's end or an owed series — and names the verb that took it.
 *
 * WHAT ITS WALKS SAID (2026-11-19; issue #72): the verb is the conclusion itself (`closeWorkspaceRoot:parliament` —
 * six walks of ten under the two-window pass), and ONLY on the page behind: 2424 walks on a page that paints (the
 * three plain cells and CPU ×6 of the confirming pass) never printed it. There the token had not been BORN — a page
 * that does not paint starts no flight — so nothing flew into a folding surface; the conclusion went on with the
 * game, and the token was absorbed where it stood (the flight's own planned ceiling says so). THE VERDICT follows the
 * page: on a page that does not paint the line is that page's honest end (`planned`); on a page that PAINTS a frame
 * that leaves under its own token is the law broken — a defect, with the verb in the line.
 */
export function witnessFrameLeft(kind: string, verb: string, surface: Element | null): void {
  const detail = frameLeftDetail(verb, surface);
  if (detail !== undefined) {
    console.warn(`[transfer] a frame left with tokens on its surface — «${kind}» ${detail}`);
  }
}

/**
 * The fold's DETAIL (what follows «a frame left with tokens on its surface — «kind»»), composed AT the frame's removal (the
 * ends standing then — once the surface is gone nothing can be read off it), or `undefined` when nothing stands on it.
 * The shell says it only if the surface then really went under its tokens (`leaveAfterTokens` keeps a surface that
 * waits — the witness reads its mark).
 */
export function frameLeftDetail(verb: string, surface: Element | null): string | undefined {
  if (surface === null || !surfaceHoldsTokens(surface)) {
    return undefined;
  }
  const starved = pageStarvedNow()?.replace(/[()]/g, '');
  return `by ${verb === '' ? 'an unnamed verb' : verb}, holding ${liveEndsOn(surface).join(', ')}` +
    (starved !== undefined ? ` (planned: ${starved})` : '');
}

function surfaceOpacity(el: Element): number {
  if (typeof getComputedStyle !== 'function') {
    return 1;
  }
  let op = 1;
  for (let n: Element | null = el; n !== null; n = n.parentElement) {
    op *= Number(getComputedStyle(n).opacity || '1');
  }
  return op;
}

// ── the PANEL REWARD HOLD (delayed visual commit of reward metrics) ─────────

type PanelRewardHold = {
  /** Any metric held — ConsoleResourcePanel consults the maps only then. */
  active: boolean;
  /** Pending amounts by standard resource key (displayed = committed − held). */
  stock: Record<string, number>;
  production: Record<string, number>;
  /** Pending card-resource amounts by normalized icon key (the aux satellite). */
  cardRes: Record<string, number>;
  /**
   * Pending LOSSES (a parliament levy), kept apart from the gains: a loss is
   * held as a POSITIVE amount here and read as a negative hold (displayed =
   * committed − gains + losses — the row keeps its pre-loss value until the
   * chip leaves it). Two maps, never one signed number: a gain's release
   * clamps at zero from below and a loss's from above, and a stray second
   * release of either can never turn into a phantom hold of the other sign
   * (measured once with a single signed map: a late touchdown after a flush
   * left the M€ row +10 above the truth until the next reset).
   */
  stockLoss: Record<string, number>;
  productionLoss: Record<string, number>;
  /**
   * Pending card-resource LOSSES by icon key (the satellite) — a spend that
   * LEAVES a card on its own flight (TR28: two fighters off the capsule): the
   * satellite keeps them until the chip departs. Same two-map law as the stock.
   */
  cardResLoss: Record<string, number>;
  /**
   * THE CARD'S OWN CAPSULE, per card name — the pending gains and losses whose
   * spec names a `targetCard`. A surface that paints that card's capsule while
   * its tokens fly reads `heldCardCapsule` (the action composer's hero, TR28):
   * the capsule = the model + what has not departed − what has not landed.
   */
  capsule: Record<string, number>;
  capsuleLoss: Record<string, number>;
  /**
   * DERIVED victory points still in the air — the points a card resource
   * brings its card at its touchdown (a floater onto a «1 VP / 2» card). The
   * rail's VP cell is the score INCLUDING them, so it reads «committed − held»
   * until the token that brings them lands (`railReward.ts` holds and releases
   * them with the token's own spec).
   */
  vp: number;
  /**
   * DERIVED victory points still LEAVING — the points a card resource takes
   * with it when it departs a card that scores per resource (a fighter spent
   * off Formula Zero — TR29): the VP cell reads «committed − held» SIGNED, so
   * it shows the pre-spend score until the token leaves (a loss ticks on its
   * departure, the transfer language's own law).
   */
  vpLoss: number;
};

export const panelRewardHold = reactive<PanelRewardHold>({
  active: false,
  stock: {},
  production: {},
  cardRes: {},
  stockLoss: {},
  productionLoss: {},
  cardResLoss: {},
  capsule: {},
  capsuleLoss: {},
  vp: 0,
  vpLoss: 0,
});

function holdMapFor(spec: ResourceTransferSpec): Record<string, number> {
  const loss = spec.direction === 'loss';
  switch (spec.channel) {
  case 'stock': return loss ? panelRewardHold.stockLoss : panelRewardHold.stock;
  case 'production': return loss ? panelRewardHold.productionLoss : panelRewardHold.production;
  case 'card-resource': return loss ? panelRewardHold.cardResLoss : panelRewardHold.cardRes;
  }
}

function addHeld(map: Record<string, number>, key: string, amount: number): void {
  map[key] = (map[key] ?? 0) + amount;
}

/**
 * Take `amount` off a held row — never below `floor`, the amount the KEEPERS still hold on that row (CN): the hold
 * maps are per-resource sums with no owner, so a foreign owner's release AFTER a scene's clear (the staged seal's
 * +3 production landing a beat after the tile scene's «safety» had dropped its hold and re-seeded the keeper's)
 * would otherwise take the keeper's rows with it — the plate read the final number while the chain's tokens were
 * still to be born (the second field run).
 */
function takeHeld(map: Record<string, number>, key: string, amount: number, floor = 0): void {
  const left = Math.max(floor, (map[key] ?? 0) - amount);
  if (left > 0) {
    map[key] = left;
  } else {
    delete map[key];
  }
}

/** What the keepers still hold on this spec's row (same channel, resource and direction) — a release's floor. */
function keeperFloor(spec: ResourceTransferSpec, byCard = false): number {
  let sum = 0;
  const loss = spec.direction === 'loss';
  for (const keeper of rewardHoldKeepers) {
    for (const kept of keeper()) {
      if (kept.channel !== spec.channel || (kept.direction === 'loss') !== loss) {
        continue;
      }
      if (byCard ? kept.targetCard === spec.targetCard : kept.resource === spec.resource) {
        sum += kept.amount;
      }
    }
  }
  return sum;
}

/**
 * WHO HELD WHAT IN THIS APPLY BLOCK — read by the rail's judge (`railTruth.ts`) when the block's holds come to more than
 * the server paid: thirty seeders run in one block, and «+4 held, +2 paid» names none of them (the autopilot's games
 * 251036 · 251048: two tellers of one greenery's M€, and no way to tell which). Open from the block's first line to its
 * judge, closed everywhere else; a hold's place is its caller's frame, read off the stack while it stands.
 */
let blockHolds: Array<{row: string, amount: number, by: string}> | undefined;
/** The holds of the last block that held anything — «the row still reads the old figure» asks who seeded it (the pilot's log). */
let lastBlockHolds: ReadonlyArray<{row: string, amount: number, by: string}> = [];

/** What stands held on the rail, and who seeded the last block's holds: the line of a row that will not let go. */
export function heldRowsSaid(): string {
  const rows = (['stock', 'production', 'cardRes', 'stockLoss', 'productionLoss', 'cardResLoss'] as const)
    .flatMap((map) => Object.entries(panelRewardHold[map]).map(([key, amount]) => `${map}:${key} ${amount}`));
  const held = [...rows, ...(panelRewardHold.vp > 0 ? [`vp ${panelRewardHold.vp}`] : []), ...(panelRewardHold.vpLoss > 0 ? [`vpLoss ${panelRewardHold.vpLoss}`] : [])];
  return held.length === 0 ? '' : `${held.join(', ')} · last seeded ${lastBlockHolds.map((h) => `${h.row} ${h.amount} by ${h.by}`).join('; ') || 'by nobody'}`;
}

export function openHoldWitness(): void {
  blockHolds = [];
}

export function takeHoldWitness(): ReadonlyArray<{row: string, amount: number, by: string}> {
  const out = blockHolds ?? [];
  blockHolds = undefined;
  if (out.length > 0) {
    lastBlockHolds = out;
  }
  return out;
}

/** The frames above this module, nearest first: `seedTilePlacementRewardHold` in a build that keeps its names, `fn@line:col` in one that does not. */
function callersOfHold(): string {
  const frames = (new Error().stack ?? '').split('\n').slice(1).map((line) => /at (?:async )?(?:([\w$.<>]+) \()?(?:.*?)(\d+:\d+)\)?$/.exec(line.trim()));
  const named = frames.flatMap((m) => m === null ? [] : [`${m[1] ?? 'anonymous'}@${m[2]}`]);
  return named.slice(2, 4).join(' < ');
}

/** Seed the hold BEFORE the commit — the panel keeps showing the pre-reward
 *  values of the held metrics while everything else commits normally. */
export function beginPanelRewardHold(specs: ReadonlyArray<ResourceTransferSpec>): void {
  if (blockHolds !== undefined && specs.length > 0) {
    const by = callersOfHold();
    blockHolds.push(...specs.map((spec) => ({row: railRowKey(spec), amount: transferSignedAmount(spec), by})));
  }
  for (const spec of specs) {
    if (spec.amount <= 0) {
      continue;
    }
    // THE VP TOKEN (TR55) is held in the ONE victory-point hold, signed by its way — never a second map.
    if (isVpTransfer(spec)) {
      beginPanelVpHold(transferSignedAmount(spec));
      continue;
    }
    addHeld(holdMapFor(spec), spec.resource, spec.amount);
    if (spec.channel === 'card-resource' && spec.targetCard !== undefined) {
      addHeld(spec.direction === 'loss' ? panelRewardHold.capsuleLoss : panelRewardHold.capsule, spec.targetCard, spec.amount);
    }
  }
  syncHoldActive();
}

/** Release ONE transfer's metric — the displayed value jumps by exactly the
 *  transferred amount and its delta chip fires from that transition. */
export function releasePanelRewardHold(spec: ResourceTransferSpec): void {
  if (isVpTransfer(spec)) {
    releasePanelVpHold(transferSignedAmount(spec));
    return;
  }
  takeHeld(holdMapFor(spec), spec.resource, spec.amount, keeperFloor(spec));
  if (spec.channel === 'card-resource' && spec.targetCard !== undefined) {
    takeHeld(spec.direction === 'loss' ? panelRewardHold.capsuleLoss : panelRewardHold.capsule, spec.targetCard, spec.amount, keeperFloor(spec, true));
  }
  syncHoldActive();
}

/**
 * CARD-RESOURCE TOUCHDOWNS, per host card — how much of the CURRENT payout has
 * physically landed on each card, bumped at the chip's own contact beat.
 *
 * It lives here, with the flights, because the touchdown IS a transfer event:
 * every host that stands a card on screen (a colony trade's presented target,
 * a colony BUILD's placement bonus, whatever comes next) reads ONE record and
 * ticks its frozen counter on contact instead of inventing a second tally.
 * A payout ARMS by resetting it — a stale count from the last one would tick a
 * fresh card before its chip ever left.
 */
export const cardResourceLandings = reactive<{by: Record<string, number>}>({by: {}});

export function resetCardResourceLandings(): void {
  cardResourceLandings.by = {};
}

/** How much has landed on this card in the current payout. */
export function cardResourceLanded(card: string): number {
  return cardResourceLandings.by[card] ?? 0;
}

/** Tally a card-resource spec as LANDED without a flight — a promise that did not verify ticks the capsule with the commit (К-S1). */
export function noteCardResourceLanding(spec: ResourceTransferSpec): void {
  if (spec.channel !== 'card-resource' || spec.targetCard === undefined) {
    return;
  }
  const prior = cardResourceLandings.by[spec.targetCard] ?? 0;
  cardResourceLandings.by = {...cardResourceLandings.by, [spec.targetCard]: prior + spec.amount};
  for (const listener of landingListeners) {
    listener(spec);
  }
}

/** Who wants to know a card-resource token has LANDED on its card (the score cell's ledger — TR55). */
const landingListeners = new Set<(spec: ResourceTransferSpec) => void>();

/** Listen to every card-resource touchdown (the contact beat, a degraded landing included); returns the unregister. */
export function onCardResourceLanded(listener: (spec: ResourceTransferSpec) => void): () => void {
  landingListeners.add(listener);
  return () => landingListeners.delete(listener);
}

/** Drop every pending hold at once (abort / safety) — the panel snaps to the
 *  committed truth and any remaining chips fire in one honest transition. */
export function clearPanelRewardHold(): void {
  panelRewardHold.stock = {};
  panelRewardHold.production = {};
  panelRewardHold.cardRes = {};
  panelRewardHold.stockLoss = {};
  panelRewardHold.productionLoss = {};
  panelRewardHold.cardResLoss = {};
  panelRewardHold.capsule = {};
  panelRewardHold.capsuleLoss = {};
  // The score cell's LEDGER keeps what it holds across a scene's belt-and-braces clear (TR55): its shares are released
  // by their own tokens (or its bounded ceiling) — a tile scene's end must not tick a card's printed points early.
  const kept = vpHoldKeeper?.() ?? {gain: 0, loss: 0};
  panelRewardHold.vp = Math.max(0, kept.gain);
  panelRewardHold.vpLoss = Math.max(0, kept.loss);
  // …and a KEEPER's rail rows survive it the same way (CN): the card-reaction chain's holds are released by their own
  // touchdowns or its bounded ceiling — a tile scene's «safety» clear once ticked Tharsis Republic's 3 M€ a beat
  // before its tokens were born on its printed M€ (the first field run, 2026-10-26).
  for (const keeper of rewardHoldKeepers) {
    beginPanelRewardHold(keeper());
  }
  syncHoldActive();
}

/** What the score cell's share ledger holds right now (gain · loss, both ≥ 0) — survives `clearPanelRewardHold`. */
let vpHoldKeeper: (() => {gain: number, loss: number}) | undefined;
/** The rail rows that survive a foreign clear — see `registerRewardHoldKeeper` (CN). */
const rewardHoldKeepers: Array<() => ReadonlyArray<ResourceTransferSpec>> = [];

/** The share ledger plugs in (`scoreCell/vpShareLedger.ts`) — one keeper; returns the unregister. */
export function registerPanelVpKeeper(keeper: () => {gain: number, loss: number}): () => void {
  vpHoldKeeper = keeper;
  return () => {
    if (vpHoldKeeper === keeper) {
      vpHoldKeeper = undefined;
    }
  };
}

function syncHoldActive(): void {
  panelRewardHold.active =
    Object.keys(panelRewardHold.stock).length > 0 ||
    Object.keys(panelRewardHold.production).length > 0 ||
    Object.keys(panelRewardHold.cardRes).length > 0 ||
    Object.keys(panelRewardHold.stockLoss).length > 0 ||
    Object.keys(panelRewardHold.productionLoss).length > 0 ||
    Object.keys(panelRewardHold.cardResLoss).length > 0 ||
    Object.keys(panelRewardHold.capsule).length > 0 ||
    Object.keys(panelRewardHold.capsuleLoss).length > 0 ||
    panelRewardHold.vp > 0 ||
    panelRewardHold.vpLoss > 0;
}

/**
 * Panel readers (ConsoleResourcePanel) — 0 when nothing is held. SIGNED: the
 * gains held minus the losses held, so a row under a levy AND a payout
 * (−10 held, +7 held → −3) shows its pre-sitting value until the first chip
 * moves, then each release moves it by exactly that chip's amount.
 */
export function heldStock(resource: string): number {
  return panelRewardHold.active ? (panelRewardHold.stock[resource] ?? 0) - (panelRewardHold.stockLoss[resource] ?? 0) : 0;
}
export function heldProduction(resource: string): number {
  return panelRewardHold.active ? (panelRewardHold.production[resource] ?? 0) - (panelRewardHold.productionLoss[resource] ?? 0) : 0;
}
/**
 * Hold N derived victory points, SIGNED: points a token brings (the score cell keeps them back until it lands) or
 * — negative — points a departing token takes away (the cell keeps them until it leaves).
 */
export function beginPanelVpHold(points: number): void {
  if (points > 0) {
    panelRewardHold.vp += points;
  } else if (points < 0) {
    panelRewardHold.vpLoss -= points;
  }
  syncHoldActive();
}

/** Release N held derived points (signed, as held) — the VP cell ticks by exactly that. Never below zero. */
export function releasePanelVpHold(points: number): void {
  if (points > 0) {
    panelRewardHold.vp = Math.max(0, panelRewardHold.vp - points);
  } else if (points < 0) {
    panelRewardHold.vpLoss = Math.max(0, panelRewardHold.vpLoss + points);
  }
  syncHoldActive();
}

/** The derived points still held, signed: brought minus taken away (0 when nothing is). */
export function heldVictoryPoints(): number {
  return panelRewardHold.active ? panelRewardHold.vp - panelRewardHold.vpLoss : 0;
}

/** SIGNED, like the stock: the card-resource gains held minus the losses held (the satellite reads «committed − held»). */
export function heldCardResource(iconKey: string): number {
  return panelRewardHold.active ? (panelRewardHold.cardRes[iconKey] ?? 0) - (panelRewardHold.cardResLoss[iconKey] ?? 0) : 0;
}

/**
 * ONE CARD'S CAPSULE, signed: the gains held on it minus the losses held off it.
 * Displayed = the model − this — TR28 at c fighters reads c (+1 not landed, −2
 * not departed: model c − 1 − (1 − 2)), then c + 1 on the landing, c − 1 on the
 * departure; never c − 2, never below zero by construction.
 */
export function heldCardCapsule(card: string): number {
  return panelRewardHold.active ? (panelRewardHold.capsule[card] ?? 0) - (panelRewardHold.capsuleLoss[card] ?? 0) : 0;
}

// ── stage registry (the layer plugs in) ─────────────────────────────────────

type TransferStageHandle = {piece: (id: number) => TransferStagePiece | undefined};
let stage: TransferStageHandle | undefined;

export function registerResourceTransferStage(handle: TransferStageHandle): () => void {
  stage = handle;
  return () => {
    if (stage === handle) {
      stage = undefined;
    }
  };
}

// ── the run lifecycle ───────────────────────────────────────────────────────

export type ResourceTransferRun = {
  specs: ReadonlyArray<ResourceTransferSpec>;
  /**
   * Where the rewards visually emerge:
   *  - `point`     — an explicit stage point (the sale terminal's slit);
   *  - `selectors` — candidate DOM selectors tried in order (the played
   *    card's slot / the events backstack), spawn points spread across the
   *    matched element's lower band.
   */
  source: {point?: TransferPoint, selectors?: ReadonlyArray<string>, end?: TransferEnd};
  /**
   * PER-SPEC origin override, aligned with `specs` by index (the tile
   * placement scene: each printed bonus icon on the field is its own
   * birth point). An undefined entry falls back to the shared `source`.
   * An OBJECT end (`TransferEnd` — T06) is re-measured at the birth: a printed icon that is no longer painted (its
   * surface folded, its card left) gets no token at all — never one out of the pose it had at the press.
   */
  origins?: ReadonlyArray<TransferEndLike | undefined>;
  /**
   * `auto` — each chip is absorbed at its destination right after the
   * contact beat (the played-card reward wave);
   * `hold` — landed chips REST on their destination until
   * `settleResourceTransfers()` (the sale payout, whose commit is gated on
   * the touchdown).
   */
  arrival: 'auto' | 'hold';
  /**
   * Wave tempo relative to the standard language (clamped to
   * [0.5, `TRANSFER_FEATURED_PACE`]; default 1). A wave flying CONCURRENTLY
   * with a card cover (a placement that pays a card AND resources) passes
   * `TRANSFER_CONCURRENT_PACE` so the chips stay ahead of the calmer card —
   * same arcs, same easing, only every duration (stagger, pop/arc/settle,
   * absorb) a touch quicker; a token that is a beat's whole subject (the
   * generation scene's hook payout) passes `TRANSFER_FEATURED_PACE` — slower.
   */
  pace?: number;
  /**
   * `quick` (PL-140): the tokens are prices drawn INTO the printed result they buy — no settle, the short absorb beat
   * — so the result is born out of them at once (the ACTION COMMIT's spend links).
   */
  absorb?: 'quick';
  /** Fired at each transfer's TOUCHDOWN (release the hold / free a gate). */
  onArrive?: (spec: ResourceTransferSpec) => void;
  /**
   * Fired for a transfer whose FLIGHT WAS LOST — beside its `onArrive` (the
   * amount has arrived either way; only the chip never flew, or stalled in the
   * air). A caller that owes its chip a NAMED degradation reads the reason
   * here (`railReward.ts`); everyone else keeps the silent, honest release.
   * Never fired for reduced motion — no flight is owed there.
   */
  /**
   * …with, for an end the engine could not measure, WHY — each skipped end's verdict (`<element> (<why>[ by <cover>])`):
   * a caller that says a story untold names the cause, never only that there was one (#388 — «nothing on screen to be
   * born on» over a count chip the run had been handed, with no word of what made it not painted).
   */
  onDegrade?: (spec: ResourceTransferSpec, why: TransferDegradeReason, detail?: string) => void;
  /**
   * THE FLIGHT'S OWN VERDICT AT ITS TOUCHDOWN, for a caller that tells a STORY of the wave (FREEZE ZERO, stage 8 — the
   * story book's witness reads it: `story/storyWitness.ts` `transferTouchdown`; its first teller is the bonus gain,
   * issue #161): the report the engine itself reads to say the flight's end sentinels, and whether the wave's safety
   * had already fired. Called right AFTER those sentinels (one incident, one record: the sentinel speaks first) — and
   * after the `onDegrade` a lost end says beside it, whose word the report outranks. Never for a flight that was not
   * flown: its `onDegrade` says why. Called whoever resolved the flight's touchdown promise — its own touchdown, or its
   * guard (a ceiling with nothing to catch up, an abort, the game screen leaving): the report's `resolvedBy` says which,
   * and the witness reads it — the promise's resolution is never a landing by itself.
   */
  onTouchdown?: (spec: ResourceTransferSpec, report: TransferFlightReport, safetyFired: boolean) => void;
  /**
   * The wave's visual SOURCE is the MARS BOARD (a cell's printed bonus, an
   * Ares/ocean adjacency payout, a nomad stage reward, a remote landing's
   * income). Board-sourced chips belong to the board's own story: while a
   * workspace covers the board, the flight layer recedes with it
   * (`con-flight-to-board` — see the z ladder in console.less) instead of
   * flying bright over the panel; the touchdown ticks, the panel-hold
   * releases and the delta chips are untouched. A wave born on a workspace
   * surface (a played card, the sale terminal, an action commit) leaves
   * this unset and keeps flying on top — its source is the lit panel.
   */
  fromBoard?: boolean;
  /**
   * The wave plays INSIDE a decision surface that is still standing and is
   * the chips' own destination (an enacted resolution's payout landing on the
   * candidate the player just chose in the shared picker). Its chips hold the
   * NOTIFICATION feed only (`notification-only` — the animation-hold contract
   * for a cinematic inside a mandatory surface): a blocking hold retracts
   * every mandatory surface, and the picker the chips are landing on would
   * unmount under its own payout. The caller's transport gate still withholds
   * the next prompt until the touchdown.
   */
  inSurface?: boolean;
  /**
   * An explicit LANDING POINT for every chip of the run — a payout that goes
   * to ANOTHER seat (TR21: the data an opponent's neighbouring cities paid,
   * landing on that seat's chip in the status strip). Absent → each spec's own
   * home (a panel row, a host card, the satellite cell). Nothing is held or
   * ticked by such a landing; `onArrive` still fires at the touchdown.
   */
  destination?: TransferEndLike;
  /**
   * A PER-SPEC destination, aligned with `specs` by index — for a run whose tokens land on DIFFERENT cards the
   * caller shows (TR44's action: the animal into the hero's capsule, the data onto the chosen card's miniature in
   * the composer row — one link, two touchdowns). `undefined` for a spec falls back to `destination`, then to the
   * spec's own home.
   */
  destinationOf?: (spec: ResourceTransferSpec, index: number) => TransferEndLike | undefined;
  /**
   * An explicit destination that is a visible DOUBLE of the spec's own home (a card's capsule in a composer row, the
   * hero's capsule — the counter that ticks is the card's): when that object is gone at the final approach the token
   * re-homes to the spec's own ladder (`targetPointFor` — the satellite cell of that resource, a rail row), never
   * into the pose the object had. Never for a landing on ANOTHER seat (their chip is no double of the viewer's row).
   */
  homeStandIn?: boolean;
  /**
   * EVERY token of the run has LEFT its source (its pop is over — or it was never born): the surface the sources
   * stand on may fold now. The law «a surface folds only after the token has left it», told by the tokens themselves
   * instead of a clock beside them (a wave's later tokens are born a stagger after the first).
   */
  onLeft?: () => void;
  /**
   * EVERY token of the run has been ABSORBED at its destination (or was never flown) — the run resolves at the
   * touchdowns, the absorb's contact beat runs on past them. A host whose SURFACE IS the destination (the play
   * scene's card receiving its own resource) may not dissolve before this: a token absorbing over a card that has
   * left is a token hanging over the board where the card was (the T06 stand: Pets' animal, 1094 px off any object).
   */
  onAbsorbed?: () => void;
  /**
   * THE RESULT OUTLIVES ITS SURFACE (PL-165 — the second half of the law of visible ends). A gain whose destination
   * EXISTS but is COVERED by the standing surface that produced it (the ДОП. РЕСУРСЫ satellite under the action
   * composer's glass) is not dropped: its token is born on the visible source, pops out of it, and WAITS in the
   * app-level layer while that surface leaves; once the destination is painted it flies there and the counter ticks
   * on the touchdown (`onArrive`). A destination that never opens within `TRANSFER_DETACH_WAIT_MS` absorbs the token
   * in place (the honest degradation). Opt-in: only a caller whose surface LEAVES right after the wave sets it (the
   * card's ledger, the action commit's wave) — a surface that stands (the Parliament's reward page) keeps degrading.
   * The run resolves for its caller once a detached token has LEFT its source (`onDetach`) — the caller's flow may
   * fold now; that token's own hold is released by its own `onArrive`, later. While it waits it holds the feed only.
   */
  detachCovered?: boolean;
  /** A detached token has left its source — its `onArrive` comes later, after the surface it rose from has gone. */
  onDetach?: (spec: ResourceTransferSpec) => void;
};

/** WHY a transfer's flight was lost: nothing to be born on, nowhere to land, no layer to fly in, or a wave that stalled past its budget. */
export type TransferDegradeReason = 'no-source' | 'no-destination' | 'no-stage' | 'stalled' | 'source-gone' | 'destination-gone';

let flightSeq = 0;
/** Landed hold-mode chips awaiting settle (id → its landing point). */
let heldChips: Array<{id: number, at: TransferPoint}> = [];

/** A wave OUTSIDE any standing surface is live — the BLOCKING hold (the default for every wave). */
export function isResourceTransferActive(): boolean {
  return resourceTransferState.runActive || resourceTransferState.flights.some((f) => f.inSurface !== true);
}

/** An IN-SURFACE wave is live — the notification-only hold. */
export function isInSurfaceResourceTransferActive(): boolean {
  return resourceTransferState.surfaceRuns > 0 || resourceTransferState.flights.some((f) => f.inSurface === true);
}

/** A BOARD-sourced chip is on stage (flying or absorbing) — the layer carries
 *  `con-flight-to-board` for exactly that span, so an open workspace covers
 *  the wave instead of being overflown by it. */
export function boardSourcedTransferActive(): boolean {
  return resourceTransferState.flights.some((f) => f.fromBoard);
}

// Chips in flight hold the presentation. Today every wave runs nested inside
// a blocking hero scene (played hero / patent sale / tile placement), so this
// is redundant cover — but a FUTURE standalone wave is protected by default.
// `diagnose` prints the leaked state if this hold ever trips the safety ceiling.
registerAnimationHoldSupplier('resource-transfer', isResourceTransferActive, {
  diagnose: resourceTransferDiagnostics,
  // Owner recovery on the ceiling: by then every run's own wave-budget
  // safety has long freed its caller gates — the abort only clears the
  // wedged stage/flight bookkeeping the "released" hold used to mask.
  expire: () => abortResourceTransfers(),
});
// …and a wave INSIDE a standing surface holds the feed only (see `inSurface`).
registerAnimationHoldSupplier('resource-transfer-in-surface', isInSurfaceResourceTransferActive, {
  scope: 'notification-only',
  diagnose: resourceTransferDiagnostics,
  expire: () => abortResourceTransfers(),
});

/** (A body of its own: the run's registers both ends of its tokens before its first wait, and a host asks for them right after the call.) */
async function setOutWhenBack(run: ResourceTransferRun): Promise<void> {
  trail(undefined, 'run:interface-aside', {specs: run.specs.length});
  await interfaceBack(`${run.specs.length} token(s) to the interface`);
  return setOut(run); // (once: past the bound it sets out whatever stands)
}

/**
 * Run one transfer wave. Resolves when EVERY transfer has ARRIVED (its
 * `onArrive` fired) — the absorb/dissolve tail continues past the resolve
 * for `auto` runs so the caller is never held on decoration. NEVER rejects;
 * a transfer whose geometry can't be measured releases immediately (the
 * reward is announced by its delta chip alone, marginally late, never lost).
 */
export function runResourceTransfers(run: ResourceTransferRun): Promise<void> {
  // THE INTERFACE STEPPED ASIDE for a scene of the board: a run that goes HOME to it (the rail, a card's own cell) sets out when it is back.
  const goesHome = run.destination === undefined && run.destinationOf === undefined && run.specs.length > 0;
  return goesHome && interfaceAside() ? setOutWhenBack(run) : setOut(run);
}

/** The wave itself (its ends are registered before its first wait). */
async function setOut(run: ResourceTransferRun): Promise<void> {
  const runId = ++runIdSeq;
  trail(runId, 'run:start', {arrival: run.arrival, specs: run.specs.length});
  // The caller hears «every token has left its source» and «every token was absorbed» ONCE, whichever way the run ends.
  let left = false;
  const leftOnce = (): void => {
    if (!left) {
      left = true;
      run.onLeft?.();
    }
  };
  let absorbed = false;
  const absorbedOnce = (): void => {
    if (!absorbed) {
      absorbed = true;
      run.onAbsorbed?.();
    }
  };
  // `origins` aligns with `run.specs` by index — pair them BEFORE filtering.
  // …and a BARE point off the viewport is no origin at all (ledger HC): an object end is judged by the verdict at its
  // birth, a bare point cannot be — off screen it falls back to the run's own source ladder, or degrades named.
  const specEntries = run.specs
    .map((spec, i) => {
      const origin = run.origins?.[i];
      const offScreen = origin !== undefined && !isTransferEnd(origin) && unpaintedUnder(origin) === 'off-screen';
      if (offScreen) {
        trail(runId, 'origin:off-screen', `${spec.channel}:${spec.resource} (${Math.round(origin.x)}, ${Math.round(origin.y)})`);
      }
      return {spec, origin: offScreen ? undefined : origin};
    })
    .filter((e) => e.spec.amount > 0);
  if (specEntries.length === 0) {
    trail(runId, 'run:earlyreturn', 'no-positive-specs');
    leftOnce();
    absorbedOnce();
    return;
  }
  const releaseAll = (list: ReadonlyArray<{spec: ResourceTransferSpec}>) => {
    for (const e of list) {
      noteCardResourceLanding(e.spec);
      run.onArrive?.(e.spec);
    }
  };
  if (consoleReducedMotionActive() || typeof document === 'undefined') {
    releaseAll(specEntries);
    trail(runId, 'run:earlyreturn', 'reduced-or-nodom');
    leftOnce();
    absorbedOnce();
    return;
  }
  // What the ladders SKIPPED for this run (a covered satellite, a fading surface) — named in the trail and, in a
  // dev build, said out loud: a token that would have come from or gone to nothing is the class this law removes.
  const skipped: Array<SkippedEnd> = [];
  const sourceRef = resolveSourceEnd(run.source, skipped);
  if (sourceRef === undefined && !specEntries.some((e) => e.origin !== undefined)) {
    releaseAll(specEntries);
    const unseen = unseenEnds(skipped).join('; ');
    // (WHICH END IS MISSING FROM THE DOCUMENT is asked here too: a source that stands and cannot be seen is a matter of layout, a landing that is not there at
    //  all is the game's — and the bottle, whose every rect is empty, never came as far as asking, #515.)
    specEntries.forEach((e) => {
      if (unseen !== '' && homeNotMounted(run, e.spec)) {
        run.onDegrade?.(e.spec, 'no-destination', PLACE_NOT_MOUNTED);
      } else {
        run.onDegrade?.(e.spec, 'no-source', unseen !== '' ? unseen : namesItsSource(run) ? PLACE_NOT_MOUNTED : undefined);
      }
    });
    trail(runId, 'run:earlyreturn', {why: 'no-source-geometry', skipped: coveredEnds(skipped)});
    warnCoveredEnds(skipped, 'source');
    leftOnce();
    absorbedOnce();
    return;
  }
  // Resolve each spec's destination NOW (the wave flies into real, settled
  // geometry); unresolvable ones release immediately and never fly.
  // A LOSS walks the same geometry BACKWARDS: its panel row is where it is
  // BORN and the run's source (the origin icon, else the source's box) is
  // where it lands — so `from` / `to` are fixed per spec, not per run.
  // A DETACHED flight (PL-165) has no `to` yet: its destination exists but is covered, and is measured when it opens.
  // Every end is kept as what it IS — an object re-measured in the frame it matters (T06), the spec's own HOME ladder
  // (re-run: the first VISIBLE match then), or a bare point (an explicit stage point, a board icon) — so the director
  // can ask again at the birth, on the final approach and at the touchdown.
  // Each flight also keeps the ELEMENTS its two ends were measured on (the law of the fold, BY) — taken from THIS measure,
  // never a second walk of the ladder.
  const flights: Array<{spec: ResourceTransferSpec, from: TransferPoint, to: TransferPoint, fromRef: EndRef, toRef: EndRef, detached?: boolean, fromEl?: Element, toEl?: Element}> = [];
  for (const [i, e] of specEntries.entries()) {
    const skippedHere: Array<SkippedEnd> = [];
    const explicit = run.destinationOf?.(e.spec, i) ?? run.destination;
    let rowRef: EndRef = explicit === undefined ? 'home' : explicit;
    lastRestingEl = undefined;
    let row = measureEndRef(rowRef, e.spec, 'destination', skippedHere);
    if (row === undefined && explicit !== undefined && run.homeStandIn === true) {
      // The double is not painted (its surface already left): the token lands on the spec's own home instead.
      rowRef = 'home';
      lastRestingEl = undefined;
      row = targetPointFor(e.spec, skippedHere);
    }
    const rowEl = row === undefined ? undefined : rowRef === 'home' ? lastRestingEl : isTransferEnd(rowRef) ? rowRef.el : undefined;
    const srcRef: EndRef | undefined = e.origin ?? run.source.end ?? run.source.point ??
      (sourceRef === undefined ? undefined : spawnEndOf(sourceRef, i, specEntries.length));
    const srcEl = srcRef !== undefined && isTransferEnd(srcRef) ? srcRef.el : undefined;
    const sourcePoint = srcRef === undefined ? undefined : measureEndRef(srcRef, e.spec, 'source', skipped);
    if (row === undefined && sourcePoint !== undefined && srcRef !== undefined && detachable(run, e.spec, skippedHere)) {
      trail(runId, 'flight:detach', {channel: e.spec.channel, resource: e.spec.resource, targetCard: e.spec.targetCard ?? null, covered: coveredEnds(skippedHere)});
      flights.push({spec: e.spec, from: sourcePoint, to: sourcePoint, fromRef: srcRef, toRef: 'home', detached: true, fromEl: srcEl});
      continue;
    }
    if (row === undefined || sourcePoint === undefined) {
      trail(runId, 'run:no-dest', {
        channel: e.spec.channel, resource: e.spec.resource, targetCard: e.spec.targetCard ?? null,
        row: row !== undefined, source: sourcePoint !== undefined, probe: describeCardDestination(e.spec),
        skipped: coveredEnds([...skipped, ...skippedHere]),
      });
      warnCoveredEnds(skippedHere, 'destination');
      noteCardResourceLanding(e.spec); // degraded, but the amount HAS arrived
      run.onArrive?.(e.spec);
      // (A source that stands and cannot be seen is the layout's word; a landing that is not in the document at all is the game's, and it speaks first.)
      const landingAbsent = row === undefined && !placeStandsUnmeasured(run, e.spec) && unseenEnds(skippedHere).length === 0;
      const sourceLost = sourcePoint === undefined && !(landingAbsent && !saysNotInDocument(unseenEnds(skipped).join('; ')));
      const unseen = unseenEnds(sourceLost ? skipped : skippedHere);
      run.onDegrade?.(e.spec, sourceLost ? 'no-source' : 'no-destination',
        unseen.length > 0 ? unseen.join('; ') : sourceLost && !namesItsSource(run) ? undefined :
          !sourceLost && placeStandsUnmeasured(run, e.spec) ? 'its place stands, and nothing in it has been measured' : PLACE_NOT_MOUNTED);
    } else if (e.spec.direction === 'loss') {
      flights.push({spec: e.spec, from: row, to: sourcePoint, fromRef: rowRef, toRef: srcRef ?? sourcePoint, fromEl: rowEl, toEl: srcEl});
    } else {
      flights.push({spec: e.spec, from: sourcePoint, to: row, fromRef: srcRef ?? sourcePoint, toRef: rowRef, fromEl: srcEl, toEl: rowEl});
    }
  }
  if (flights.length === 0) {
    trail(runId, 'run:earlyreturn', 'no-resolvable-destinations');
    leftOnce();
    absorbedOnce();
    return;
  }

  // The run's own liveness flag: a surface wave counts apart (its hold is notification-only).
  const inSurface = run.inSurface === true;
  const markRun = (on: boolean) => {
    if (inSurface) {
      resourceTransferState.surfaceRuns = Math.max(0, resourceTransferState.surfaceRuns + (on ? 1 : -1));
    } else {
      resourceTransferState.runActive = on;
    }
  };
  markRun(true);
  // THE WAVE IS A RUN OF THE FLOW TREE (architecture v2 — PLAN §10 · C4): `scene:transfer-wave#n` in the session, from
  // its first birth to its last touchdown. The tree names every wave in the air; its safety is the wave's own
  // guaranteed release — and a wave whose game screen leaves lets everything go at that moment.
  const wave = consoleSessionScope().open('scene', 'transfer-wave');
  wave.detail = `${flights.length} token(s)${inSurface ? ' in-surface' : ''}`;
  resourceTransferState.nonce++;
  const pace = clampTransferPace(run.pace);
  const entries = flights.map((f, i) => ({
    id: ++flightSeq,
    spec: f.spec,
    to: f.to,
    from: f.from,
    fromRef: f.fromRef,
    toRef: f.toRef,
    detached: f.detached === true,
    delayMs: Math.round(motionMs(transferWaveDelayMs(i, flights.length)) * pace),
    index: i,
    fromEl: f.fromEl,
    toEl: f.toEl,
  }));
  // THE WAVE'S BIRTHS ARE EVENTS (`TransferWaveGate`): token k is born after token k − 1's real birth, the same stagger
  // later — a wave launched from a long task no longer finds every offset due in one tick (the tokens born together,
  // flown as one chip, the counter ticking once for two).
  const waveGate = createTransferWaveGate();
  const waveSlots: Array<TransferWaveSlot> = entries.map((e, i) => ({
    gate: waveGate,
    index: i,
    staggerMs: i === 0 ? 0 : Math.max(0, e.delayMs - entries[i - 1].delayMs),
  }));
  // A DETACHED token waits for its surface to leave holding the FEED only (its wait must never be what keeps that
  // surface's flow from concluding); it turns into an ordinary flying chip once its arc starts (`onArc`).
  // (THE BAND's RECTS, once for the run — the box's game 2608: a sitting's plants token «painted under
  // div.con-mandatory__ask at the approach», the plate «Вернуться к заседанию» standing over the rail's row.)
  const band = bandRects();
  resourceTransferState.flights = [...resourceTransferState.flights,
    ...entries.map((e) => ({id: e.id, spec: e.spec, fromBoard: run.fromBoard === true, inSurface: inSurface || e.detached,
      crossesBand: band.length > 0 && roadTouchesBand(e.from, e.to, band)}))];
  // THE LAW OF THE FOLD (BY): both ends of every token enter the registry in THIS synchronous half of the call, so a host
  // asking `surfaceClear` right after starting the run already sees its tokens (a detached token's destination is under
  // a foreign surface by definition — only its birth can hold the surface it rises from).
  for (const e of entries) {
    registerTransferEnds(e.id, e.spec, e.fromEl, e.detached ? undefined : e.toEl);
  }
  trail(runId, 'run:flights', {arrival: run.arrival, ids: entries.map((e) => e.id)});
  try {
    await nextTick(); // the layer mounts the chips

    const uiScale = conUiScale();
    const waveBudget = motionMs(transferFlightBudgetMs()) * pace +
      motionMs(transferWaveDelayMs(entries.length - 1, entries.length)) * pace + 2200 +
      // A chained wave (`TransferWaveGate`) may stand each birth a frame or two later on a starved renderer.
      entries.length * 400;
    let safetyFired = false;
    // A GUARANTEED release (the kernel's): at the wave's budget, or when the game screen leaves — the caller's await and
    // every hold of the wave are let go either way.
    const disarmSafety = wave.guarantee(waveBudget, 'the wave\'s touchdowns', () => {
      // rAF stall / lost stage — release everything, never wedge the caller.
      safetyFired = true;
      trail(runId, 'run:safety', {arrival: run.arrival, ids: entries.map((e) => e.id)});
      entries.forEach((e) => {
        noteCardResourceLanding(e.spec);
        run.onArrive?.(e.spec);
        run.onDegrade?.(e.spec, 'stalled');
        // A stalled wave holds no surface: its tokens are declared gone (the fold may not wait on a clock that stopped).
        dropTransferEnds(e.id);
      });
    });

    // The caller resolves at the TOUCHDOWNS (never held on the absorb tail);
    // the finish chain removes each piece when its decoration fully ends.
    // EVERY token's departure (its pop, or its refused birth) — the run's `onLeft` (the surface may fold).
    const departures: Array<Promise<void>> = [];
    const absorbs: Array<Promise<unknown>> = [];
    const waveOrigin = createWaveOrigins();
    const touchdowns = entries.map((e) => {
      const piece = stage?.piece(e.id);
      if (piece === undefined) {
        if (!safetyFired) {
          run.onArrive?.(e.spec);
          run.onDegrade?.(e.spec, 'no-stage');
        }
        trail(runId, 'flight:no-piece', e.id);
        removeFlight(e.id);
        // A token that will never be born lets the rest of its wave go on — its births and its touchdowns.
        releaseWaveSlot(waveGate, e.index);
        releaseLandingSlot(waveGate, e.index);
        return Promise.resolve();
      }
      const liveFrom = () => {
        const live = measureEndRef(e.fromRef, e.spec, 'source');
        // A WAVE HAS ONE ORIGIN (#368): the object gone under the wave's own later tokens — they leave from where it left.
        const at = e.fromEl !== undefined ? waveOrigin.birthPoint(e.fromEl, live) : live;
        if (live === undefined && at !== undefined) {
          trail(runId, 'flight:wave-origin', e.id);
        }
        return at;
      };
      if (e.detached) {
        const detached = flyDetached(runId, run, piece, e, uiScale, pace, () => safetyFired, liveFrom, waveSlots[e.index]);
        void detached.then(() => markTransferEndLeft(e.id));
        departures.push(detached);
        return detached;
      }
      const toHome = e.toRef === 'home';
      const handles = runTransferFlight(piece, {
        from: e.from,
        to: e.to,
        index: e.index,
        delayMs: e.delayMs,
        wave: waveSlots[e.index],
        uiScale,
        hold: run.arrival === 'hold',
        pace,
        launch: transferLaunchFor(e.spec, run.destination !== undefined || run.destinationOf !== undefined),
        ...(run.absorb === undefined ? {} : {absorb: run.absorb}),
        // THE TWO ENDS ARE LIVE (T06): the source at the birth, the destination on the final approach and at the
        // touchdown — a bare point answers itself (and the sentinel asks what is painted under it).
        liveFrom,
        // The approach asks «is it painted» first and «is the object still THERE» second: a receiver a transient state
        // fades or covers for a frame keeps its token (never absorbed in the air over a flip); only a GONE one lets go.
        liveTo: () => measureEndRef(e.toRef, e.spec, 'destination') ?? approachLeniently(runId, e),
        // THE RECEIVER ANNOUNCES ITSELF (the owner's decision 7): a GAIN's receiver wears the ring from the birth to the
        // touchdown — a loss's «receiver» is the printed cost it is drawn into, never announced.
        ...(e.spec.direction !== 'loss' ? {expectRect: () => measureEndRect(e.toRef, e.spec)} : {}),
        // A double of the spec's own home that left → the home itself; the home's own ladder already IS the
        // stand-in chain (the first visible rung), and a landing on another seat has no stand-in of the viewer's.
        ...(!toHome && run.homeStandIn === true && e.spec.direction !== 'loss' ? {standIn: () => targetPointFor(e.spec)} : {}),
        // THE TWO PAINTS (T12 / CA): a board-sourced wave plans each token's layers in its birth frame — born UNDER the
        // glass when its cell is covered, handed to the LIT layer where it leaves the covered area; the destination
        // decides where it lands. Every token is asked by the paint sentinel whether it is painted on top.
        ...(run.fromBoard === true ? {paint: (birthBox: TransferRect) => paintOf(e, birthBox)} : {}),
        probePaint: tokenPaintedUnder,
      });
      departures.push(handles.launched);
      absorbs.push(handles.finished);
      void handles.launched.then(() => markTransferEndLeft(e.id));
      const loss = e.spec.direction === 'loss';
      // A LOSS is fixed at its DEPARTURE: the row's counter ticks the moment the chip leaves it.
      let released = false;
      const release = () => {
        if (!released && !safetyFired) {
          released = true;
          run.onArrive?.(e.spec);
        }
      };
      if (loss) {
        void handles.launched.then(release);
      }
      const touched = handles.touched.then(() => {
        // THE CONTACT BEAT, in one place: the tally a card-standing host reads
        // to tick its frozen counter, then the caller's own release (a loss
        // released at its launch; released here only if the launch never fired).
        noteCardResourceLanding(e.spec);
        release();
        reportEnds(runId, run, e, handles.report, safetyFired);
        run.onTouchdown?.(e.spec, handles.report, safetyFired);
        // A hold-mode chip registers as RESTING synchronously with its
        // touchdown — the caller's commit/settle (which awaits the
        // touchdowns) can never race past an unregistered landed chip.
        if (run.arrival === 'hold' && handles.report.born !== 'unpainted') {
          heldChips.push({id: e.id, at: handles.report.restAt ?? e.to});
          trail(runId, 'flight:held', e.id);
        }
      });
      void handles.finished.then((outcome) => {
        if (outcome !== 'landed') {
          removeFlight(e.id); // 'auto' — absorbed at the destination
        } else {
          dropTransferEnds(e.id); // 'hold' — RESTING on its row: the flight stays for the settle, its ends hold nothing
        }
      });
      return touched;
    });
    if (run.onLeft !== undefined) {
      void Promise.all(departures).then(leftOnce);
    }
    await Promise.all(touchdowns);
    void Promise.all(absorbs).then(absorbedOnce);
    disarmSafety();
    markRun(false);
    wave.end();
    trail(runId, 'run:end', {arrival: run.arrival});
  } catch (e) {
    // Documented contract: this function NEVER rejects. A throw here (e.g. a
    // stage piece unmounted mid-wave) once left `runActive` stuck true and
    // leaked the animation hold — record it, clean up, and resolve honestly.
    trail(runId, 'run:threw', String(e));
    // An exception the wave swallowed is an ERROR the developer receives (law 3 — one record, its own stack).
    reportDiagnosticError(pageErrorLine('caught by the resource-transfer wave — releasing gate', e), e);
    entries.forEach((entry) => {
      noteCardResourceLanding(entry.spec);
      run.onArrive?.(entry.spec);
      removeFlight(entry.id);
    });
    markRun(false);
    wave.end({how: 'failed', error: e});
    leftOnce();
    absorbedOnce();
  }
}

/** The final approach's second ask (see `TransferEndOptions.lenient`) — named in the trail with what the strict ask skipped. */
function approachLeniently(runId: number, e: {id: number, spec: ResourceTransferSpec, toRef: EndRef}): TransferPoint | undefined {
  const skipped: Array<SkippedEnd> = [];
  measureEndRef(e.toRef, e.spec, 'destination', skipped);
  const point = measureEndRef(e.toRef, e.spec, 'destination', undefined, {lenient: true});
  trail(runId, 'flight:approach', {id: e.id, kept: point !== undefined, skipped: skipped.map((s) => `${s.selector} (${s.verdict.visible ? '' : s.verdict.why})`)});
  return point;
}

/** One end of a flight as it IS: an object (re-measured), the spec's own HOME ladder, or a bare point. */
type EndRef = TransferEndLike | 'home';

/**
 * MEASURE AN END NOW (T06 — «оба конца живые»). An object end must pass the ONE verdict of a visible end
 * (`transferEndVerdict`) — a source is measured as PAINTED (the chip is born where the object is now), a destination at
 * REST (`restingRectOf` — never where a settling zone is passing); the HOME ladder re-runs (its first visible rung); a
 * bare point answers itself. Undefined — the end is not painted: no birth, no landing there.
 */
function measureEndRef(ref: EndRef, spec: ResourceTransferSpec, role: 'source' | 'destination', skipped?: Array<SkippedEnd>, opts: TransferEndOptions = {}): TransferPoint | undefined {
  if (ref === 'home') {
    return targetPointFor(spec, skipped, opts);
  }
  if (!isTransferEnd(ref)) {
    return ref;
  }
  const verdict = transferEndVerdict(ref.el, opts);
  if (!verdict.visible) {
    skipped?.push({selector: describeEl(ref.el), verdict});
    return undefined;
  }
  const r = role === 'destination' ? restingRectOf(ref.el as HTMLElement) : ref.el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) {
    return undefined;
  }
  return transferEndPoint({x: r.left, y: r.top, w: r.width, h: r.height}, ref);
}

/**
 * The receiver's resting BOX for its ring (`expectRect`): an object end's element, the home ladder's rung (the
 * element `targetPointFor` landed on), never a bare point; a receiver that announces itself (the seat's intake plaque)
 * wears no second ring.
 */
function measureEndRect(ref: EndRef, spec: ResourceTransferSpec): TransferRect | undefined {
  let el: Element | undefined;
  if (ref === 'home') {
    lastRestingEl = undefined;
    el = targetPointFor(spec) === undefined ? undefined : lastRestingEl;
  } else if (isTransferEnd(ref)) {
    el = transferEndVerdict(ref.el).visible ? ref.el : undefined;
  }
  if (el === undefined || el.closest('.con-status__intake') !== null) {
    return undefined;
  }
  const r = restingRectOf(el as HTMLElement);
  return r.width > 2 && r.height > 2 ? {x: r.left, y: r.top, w: r.width, h: r.height} : undefined;
}

/** A short name of an element for the trail («div.pcard-ic» — its tag and first two classes). */
function describeEl(el: Element): string {
  return `${el.tagName.toLowerCase()}${Array.from(el.classList).slice(0, 2).map((c) => `.${c}`).join('')}`;
}

/** The run's shared source as an OBJECT end: the matched element's spawn band, kept as fractions of its box. */
function spawnEndOf(source: TransferEnd | TransferPoint, i: number, n: number): TransferEndLike {
  if (!isTransferEnd(source)) {
    return source;
  }
  const at = sourceSpawnPoint({x: 0, y: 0, w: 1, h: 1}, i, n);
  return {el: source.el, fx: at.x, fy: at.y};
}

/**
 * THE RUNTIME SENTINEL (T06): a token's two ends were PAINTED in the frame they mattered — said out loud otherwise, in
 * every build (the e2e harness turns `[transfer] end not painted` red on every spec). An OBJECT end cannot fail it by
 * construction (it is measured through the verdict — gone means not flown); what it watches is a BARE POINT, whose
 * object the framework cannot know: nothing painted under it (the console's root, the page) is a token landed into
 * nothing. A degraded end is named in the trail beside it.
 *
 * A BIRTH IS NOT ASKED HERE — the touchdown is a whole flight later, and the place the token was born on may have left
 * by then: an ocean's M€ rose off its cell, the player opened the hand under the flying coin, and this line said it was
 * born over the bare hull (the autopilot's browser game 251048). The birth frame asks it, and a bare point with nothing
 * under it gives no birth at all (`resourceTransferDirector.barePointUnborn`).
 */
function reportEnds(runId: number, run: ResourceTransferRun, e: {id: number, spec: ResourceTransferSpec, fromRef: EndRef, toRef: EndRef}, report: TransferFlightReport, safetyFired: boolean): void {
  trail(runId, 'flight:ends', {
    id: e.id, born: report.born ?? null, end: report.end ?? null,
    ...(report.bornLayer !== undefined ? {layer: `${report.bornLayer}→${report.layer ?? report.bornLayer}`} : {}),
    ...(report.handover !== undefined ? {handover: report.handover} : {}),
    // A flight its safety had to catch up on a starved renderer (`guarded`) — named, never silent.
    ...(report.caughtUp !== undefined ? {caughtUp: report.caughtUp} : {}),
  });
  for (const under of report.paintedUnder ?? []) {
    paintSentinel(e.spec, under.at, under.under);
  }
  if (report.born === 'unpainted') {
    if (!safetyFired) {
      run.onDegrade?.(e.spec, 'source-gone', report.unbornBy);
      foldSentinel(e.id, 'birth');
    }
    return;
  }
  if (report.end === 'lost' && !safetyFired) {
    run.onDegrade?.(e.spec, 'destination-gone');
    // A TOKEN THAT NEVER LEFT ITS SOURCE approached no destination: its `lost` is the catch-up's own bookkeeping (the
    // flight's safety found a birth that starved — `caughtUp: 'unflown'`, absorbed where it stands), and the surface
    // may have folded BECAUSE that end settled its debt. The flight's own ceiling line carries the verdict there
    // (planned on a page that did not paint, a defect on one that did); the fold is asked where it happens
    // (`witnessFrameLeft`). CI `fz0` · duo, 2026-11-19: the page behind, «the page gave the motion 33 of 1780 ms» —
    // and three milliseconds later «surface folded under its token».
    if (report.caughtUp !== 'unflown') {
      foldSentinel(e.id, 'touchdown');
    }
  }
  if (e.toRef !== 'home' && !isTransferEnd(e.toRef) && report.restAt !== undefined && report.end !== 'lost') {
    touchdownSentinel(e.spec, report.restAt);
  }
}

/**
 * An end's point NOW, through the same verdict a flight uses (an object must be painted; a bare point answers itself) —
 * for a caller that aims something else at the end (a token's formation leaning toward its destination).
 */
export function transferEndPointNow(end: TransferEndLike, role: 'source' | 'destination' = 'destination'): TransferPoint | undefined {
  if (!isTransferEnd(end)) {
    return end;
  }
  if (!transferEndVerdict(end.el).visible) {
    return undefined;
  }
  const r = role === 'destination' ? restingRectOf(end.el as HTMLElement) : end.el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? transferEndPoint({x: r.left, y: r.top, w: r.width, h: r.height}, end) : undefined;
}

/** The band under the status strip as it stands (viewport px): the pending decision's card and the banner chips. */
function bandRects(): Array<TransferRect> {
  if (typeof document === 'undefined') {
    return [];
  }
  const out: Array<TransferRect> = [];
  for (const el of document.querySelectorAll<HTMLElement>('.con-mandatory, .con-banner')) {
    const r = el.getBoundingClientRect();
    if (r.width > 1 && r.height > 1) {
      out.push({x: r.left, y: r.top, w: r.width, h: r.height});
    }
  }
  return out;
}

/** Does a token's road — the box of its two ends, grown by a token's size — touch the band? */
function roadTouchesBand(from: TransferPoint | undefined, to: TransferPoint | undefined, band: ReadonlyArray<TransferRect>): boolean {
  if (from === undefined || to === undefined) {
    return false;
  }
  const pad = 32;
  const box = {x: Math.min(from.x, to.x) - pad, y: Math.min(from.y, to.y) - pad, w: Math.abs(from.x - to.x) + 2 * pad, h: Math.abs(from.y - to.y) + 2 * pad};
  return boxTouchesAny(box, band);
}

function touchdownSentinel(spec: ResourceTransferSpec, at: TransferPoint): void {
  const why = unpaintedUnder(at);
  if (why !== undefined) {
    console.warn(`[transfer] end not painted — the touchdown of ${spec.channel}:${spec.resource}${spec.targetCard !== undefined ? `@${spec.targetCard}` : ''} at (${Math.round(at.x)}, ${Math.round(at.y)}) stands over ${why}`);
  }
}

// ── THE PAINT OF A TOKEN (T12 / CA — «жетон никогда не красится под поверхностью, на которую садится») ──────────────

/**
 * THE COVERED AREA, measured NOW: while a workspace stands (`con-root--ws-open` — the presence bridge's own fact) the
 * board is under the CENTRAL OPENING's glass, and the opening is the shade's box (`.con-shade` is always mounted and
 * bounded by the four hull members' measured insets — the band family's box by contract); under the endgame scene the
 * whole screen is cover. Nothing stands → no cover: the board is the screen and every token paints lit.
 */
export function measureTransferCover(): TransferCover {
  if (typeof document === 'undefined') {
    return NO_TRANSFER_COVER;
  }
  const root = document.querySelector('.con-root');
  if (root === null) {
    return NO_TRANSFER_COVER;
  }
  if (root.classList.contains('con-root--endgame')) {
    return {rects: [], everything: true};
  }
  if (!root.classList.contains('con-root--ws-open')) {
    return NO_TRANSFER_COVER;
  }
  const opening = document.querySelector('.con-shade')?.getBoundingClientRect();
  if (opening === undefined || opening.width <= 0 || opening.height <= 0) {
    return NO_TRANSFER_COVER;
  }
  return {rects: [{x: opening.left, y: opening.top, w: opening.width, h: opening.height}], everything: false};
}

/**
 * THE HULL — the cockpit's permanent chrome, painted over the band's glass and under the lit layer (the paint witness's
 * own list, `tests/e2e/paintWitness.ts`). Read LIVE while a token under the glass owes its surfacing: touching any of
 * them, it is lit (`transferTurnDue`).
 */
const TRANSFER_HULL_SELECTOR = '.con-res, .con-res-host, .con-res-aux, .con-status, .con-handdock, .con-footer, .con-cmdbar, .con-hand__verdictbar';

export function measureTransferHull(): ReadonlyArray<TransferRect> {
  if (typeof document === 'undefined') {
    return [];
  }
  const out: Array<TransferRect> = [];
  for (const el of document.querySelectorAll(TRANSFER_HULL_SELECTOR)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      out.push({x: r.left, y: r.top, w: r.width, h: r.height});
    }
  }
  return out;
}

/** The box of an end's element, or of a token-sized square around a bare point (the home ladder's first visible rung). */
function endBoxOf(ref: EndRef, birthBox: TransferRect, spec: ResourceTransferSpec): TransferRect | undefined {
  if (ref !== 'home' && isTransferEnd(ref)) {
    const r = ref.el.getBoundingClientRect();
    return {x: r.left, y: r.top, w: r.width, h: r.height};
  }
  const at = ref === 'home' ? targetPointFor(spec) : ref;
  return at === undefined ? undefined : {x: at.x - birthBox.w / 2, y: at.y - birthBox.h / 2, w: birthBox.w, h: birthBox.h};
}

/**
 * A board-sourced token's paint, planned in its birth frame: its SOURCE is the board's (a gain off a cell) or its
 * DESTINATION is (a loss drawn back into its cell; a card standing in a layer that recedes with the board —
 * `con-flight-to-board`, the field's own scene).
 */
function paintOf(e: {spec: ResourceTransferSpec, toRef: EndRef}, birthBox: TransferRect): TransferFlightPaint {
  const cover = measureTransferCover();
  const loss = e.spec.direction === 'loss';
  const destEl = e.toRef !== 'home' && isTransferEnd(e.toRef) ? e.toRef.el : undefined;
  const destinationOnBoard = loss || (destEl !== undefined && destEl.closest('.con-flight-to-board') !== null);
  const plan = transferPaintPlan({
    sourceOnBoard: !loss,
    destinationOnBoard,
    birthBox,
    // Only a board destination's box decides anything (a lit one paints lit wherever it stands) — never a ladder walk for nothing.
    destinationBox: destinationOnBoard ? endBoxOf(e.toRef, birthBox, e.spec) : undefined,
    cover,
  });
  return {plan, cover, through: boardPaintThrough, hull: measureTransferHull};
}

/** The dim the band family paints over the board (`.con-backdrop-dim()` — its inner stop, raised on the TV through the var). */
const BOARD_DIM_DEFAULT = 0.74;

/**
 * HOW MUCH OF A TOKEN'S PAINT THE DIM OVER THE BOARD LETS THROUGH, right now: the shared shade (its fade × its dim) and
 * the start scene's own room (while it stands — a yielded start paints nothing). 1 when nothing dims the board — a token
 * under the shaded twin then looks exactly as it will in the lit layer, and its surfacing is a plain change of layer;
 * floored at `TRANSFER_HANDOVER_FROM` (an opaque band over the token is the floor's case — it surfaces from the glass).
 */
export function boardPaintThrough(): number {
  if (typeof document === 'undefined') {
    return 1;
  }
  let through = 1;
  const dimOf = (el: Element | null, alpha: (cs: CSSStyleDeclaration) => number): void => {
    if (el === null) {
      return;
    }
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') {
      return;
    }
    let opacity = 1;
    for (let n: Element | null = el; n !== null; n = n.parentElement) {
      const op = Number(getComputedStyle(n).opacity);
      if (!Number.isNaN(op)) {
        opacity *= op;
      }
    }
    through *= 1 - Math.min(1, Math.max(0, opacity * alpha(cs)));
  };
  const dimAlpha = (cs: CSSStyleDeclaration) => {
    const v = Number.parseFloat(cs.getPropertyValue('--con-dim-a'));
    return Number.isFinite(v) && v > 0 ? v : BOARD_DIM_DEFAULT;
  };
  dimOf(document.querySelector('.con-shade'), dimAlpha);
  dimOf(document.querySelector('.con-start:not(.con-start--yielded) .con-start__bg'), dimAlpha);
  return Math.max(TRANSFER_HANDOVER_FROM, Math.min(1, through));
}

/**
 * THE PAINT SENTINEL (T12 / CA, decision 5): what is painted over the token at its centre — undefined when the token
 * is the topmost thing there. The token is `pointer-events: none`, so for the one hit test it is made hit-testable;
 * the hit test then names the first hit-testable element ABOVE it (a band, the rail, the strip) — what is not
 * hit-testable itself (the shade, the satellite, a seat's plaque) is the z map's to guard (`flightLayerZOrder.spec`).
 */
export function tokenPaintedUnder(chip: HTMLElement): string | undefined {
  if (typeof document === 'undefined' || typeof document.elementsFromPoint !== 'function' || !chip.isConnected) {
    return undefined;
  }
  const r = chip.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  if (r.width <= 0 || cx < 0 || cy < 0 || cx > window.innerWidth || cy > window.innerHeight) {
    return undefined;
  }
  const before = chip.style.pointerEvents;
  chip.style.pointerEvents = 'auto';
  let top: Element | undefined;
  try {
    // COVERED BY PAINT means by PAINT (the verdict's own law, ledger HC — the monkey's day2 table): a surface on its way
    // out, faded below the half (the card viewer's veil lifting), covers nothing the eye can see — the first element
    // that really paints over the token is the one named, or none.
    top = document.elementsFromPoint(cx, cy).find((e) => e === chip || chip.contains(e) || paintsOver(e));
  } finally {
    chip.style.pointerEvents = before;
  }
  if (top === undefined || top === chip || chip.contains(top)) {
    return undefined;
  }
  // A FULL-SCREEN OVERLAY the player called up mid-flight (the card viewer, the system menu, the MarsBot turn review)
  // stands above the flight layer BY CONTRACT (the z map, `flightLayerZOrder.spec`): the token is under a scene that
  // took the screen, not painted under a hull surface it should fly over — no defect to name. (A token BORN under one
  // never flies: the end verdict refuses its source — `FULLSCREEN_OVERLAYS`.)
  if (fullscreenOverlayOf(top) !== undefined) {
    return undefined;
  }
  const surface = top.closest('.con-ws, .con-res, .con-res-host, .con-status, .con-handdock, .con-footer');
  return surface !== null && surface !== top ? `${describeEl(top)} in ${describeEl(surface)}` : describeEl(top);
}

/** «[transfer] token painted under …» — every build; the e2e harness turns it red on every spec (`transferEndsGuard`). */
function paintSentinel(spec: ResourceTransferSpec, at: string, under: string): void {
  console.warn(`[transfer] token painted under ${under} at the ${at} — ${spec.channel}:${spec.resource}${spec.targetCard !== undefined ? `@${spec.targetCard}` : ''}`);
}

/** «Is this gain's destination COVERED by a surface that will leave?» — only then may its token wait for it (PL-165). */
function detachable(run: ResourceTransferRun, spec: ResourceTransferSpec, skipped: ReadonlyArray<SkippedEnd>): boolean {
  return run.detachCovered === true && run.arrival === 'auto' && run.destination === undefined && run.destinationOf === undefined &&
    spec.direction !== 'loss' && skipped.some((s) => !s.verdict.visible && s.verdict.why === 'covered');
}

/**
 * THE PLAYER's OWN SCREEN, by the shell's word (`undefined` — none stands): a workspace they opened and may close, a look.
 * Asked by a token whose destination never showed (#439 — the monkey's `habitat-science`: the surface that paid the floater
 * was gone, and the player had opened the next screen of their own over the cell it was flying to). That is the player's
 * time, and the line says so; a destination that nothing of theirs covers and that never paints is the defect it was.
 */
let playersScreenProbe: (() => string | undefined) | undefined;
export function registerPlayersScreenProbe(probe: (() => string | undefined) | undefined): void {
  playersScreenProbe = probe;
}

/** …the same word for whoever tells a flight: a token nobody saw because of the PLAYER's own screen is no hole of the game. */
export function playersOwnScreen(): string | undefined {
  return playersScreenProbe?.();
}

/**
 * The destination, measured once the surface that covered it is GONE and the layout has come to rest — or undefined
 * once the budget is spent / the flight is gone. STRICT cover (a leaving surface still covers: it still imposes its
 * layout — the satellite stands in its workspace pose until the band is removed, then moves home) and a point that
 * holds for two consecutive probes: the 4K walk landed a floater in the empty pose the satellite had just left.
 */
export async function awaitVisibleDestination(spec: ResourceTransferSpec, budgetMs: number, alive: () => boolean,
  covers: ReadonlyArray<Element> = [], coverMaxMs = budgetMs): Promise<TransferPoint | undefined> {
  const clock = flowClock();
  const start = clock.now();
  let deadline = start + budgetMs;
  // While a surface that stood at the birth is still in the document the budget restarts — it counts from the
  // departure (`TRANSFER_DETACH_COVER_MAX_MS`), bounded by the hard ceiling.
  const hard = start + Math.max(budgetMs, coverMaxMs);
  let previous: TransferPoint | undefined;
  let point: TransferPoint | undefined;
  // Which token waits, whether its destination measures at all or only moves, and how many birth surfaces still stand.
  const standing = (): string => `${spec.amount} ${spec.resource} via ${spec.channel}${spec.targetCard !== undefined ? ` onto ${spec.targetCard}` : ''} · destination ` +
    `${point === undefined ? 'not measurable' : 'still moving'} · ${covers.filter((el) => el.isConnected).length}/${covers.length} covers standing`;
  // ONE PROBE: the destination measured now — settled once it holds across two probes in a row; a birth surface still
  // in the document moves the deadline on.
  const probe = (): TransferPoint | 'gone' | undefined => {
    if (!alive()) {
      return 'gone';
    }
    point = targetPointFor(spec, undefined, {strict: true});
    if (point !== undefined && previous !== undefined && Math.abs(point.x - previous.x) <= 1 && Math.abs(point.y - previous.y) <= 1) {
      return point;
    }
    if (covers.some((el) => el.isConnected)) {
      const now = clock.now();
      deadline = Math.min(hard, Math.max(deadline, now + budgetMs));
    }
    previous = point;
    return undefined;
  };
  const first = probe();
  if (first !== undefined) {
    return first === 'gone' ? undefined : first;
  }
  // A wait that has to wait is a node of the wait graph; its ceiling ending it is said (`ceilingWait.ts`).
  const wait = beginCeilingWait({
    id: 'resource-transfer:visible-destination', owner: 'consoleResourceTransfer', what: 'a painted and settled destination of the token',
    maxMs: hard - start, detail: standing(),
  });
  // A ROW OF THE WAIT TABLE (the wall-poll worklist — `ceilingPollRatchet.spec`): it was a probe-tick poll on a deadline
  // of its own. A painted destination is a measure of the DOM no reactive edge announces, so the kernel re-reads it on
  // the clock (`polled`, one probe a frame), bounded by what is left of the (cover-extended) budget.
  for (;;) {
    const left = deadline - clock.now();
    if (left <= 0) {
      // (A surface of the birth still standing is that surface's story, whatever the player opened over it.)
      const own = covers.some((el) => el.isConnected) ? undefined : playersScreenProbe?.();
      wait.update(standing());
      wait.ceiling(own === undefined ? undefined : `the player has opened a screen of their own over it — ${own}`,
        endedByBudget(budgetMs, clock.now() - start, {deadline, hard}));
      return undefined;
    }
    const result = await consoleSessionScope().wait(polled('a painted and settled destination of the token', probe, DESTINATION_LOOK_MS),
      {bound: {ms: left, quiet: 'said by the ceiling line'}});
    if (result.status === 'met') {
      if (result.value === 'gone') {
        wait.end();
        return undefined;
      }
      wait.met();
      return result.value;
    }
    if (result.status !== 'bound') {
      wait.end(); // the session ended under it: nobody waits any more, nothing is said
      return undefined;
    }
  }
}

/** One probe of a token's destination (a frame). */
const DESTINATION_LOOK_MS = 16;

/**
 * ONE DETACHED TOKEN (PL-165): born on its visible source, popped out of it, waiting in the app-level layer while the
 * surface that produced it leaves, flown to its destination once that is painted — or absorbed in place. The caller's
 * run counts it done at the POP (`onDetach`): its surface may fold now. Its own `onArrive` fires at the real touchdown.
 */
function flyDetached(
  runId: number,
  run: ResourceTransferRun,
  piece: TransferStagePiece,
  e: {id: number, spec: ResourceTransferSpec, from: TransferPoint, index: number, delayMs: number},
  uiScale: number,
  pace: number,
  safetyFired: () => boolean,
  liveFrom?: () => TransferPoint | undefined,
  wave?: TransferWaveSlot,
): Promise<void> {
  const alive = () => resourceTransferState.flights.some((f) => f.id === e.id);
  let reached = false;
  // The surfaces standing at the birth — the one that produced the token among them: the wait is counted from their
  // departure (`TRANSFER_DETACH_COVER_MAX_MS`), never from the birth.
  const covers = typeof document === 'undefined' ? [] : Array.from(document.querySelectorAll('.con-ws'));
  const waitMs = motionCeilingMs(TRANSFER_DETACH_WAIT_MS);
  const coverMaxMs = motionCeilingMs(TRANSFER_DETACH_COVER_MAX_MS);
  const handles = runDetachedTransferFlight(piece, {
    from: e.from,
    to: e.from,
    index: e.index,
    delayMs: e.delayMs,
    ...(wave !== undefined ? {wave} : {}),
    uiScale,
    hold: false,
    pace,
    launch: transferLaunchFor(e.spec, false),
    waitBudgetMs: Math.max(waitMs, coverMaxMs),
    ...(liveFrom !== undefined ? {liveFrom} : {}),
    // THE DESTINATION, LIVE (T06): re-read on the final approach and at the touchdown — leniently («is the object
    // still THERE», a transient fade or cover keeps it); a cell that re-laid out after it «opened» is followed.
    liveTo: () => targetPointFor(e.spec, undefined, {lenient: true}),
    awaitTo: () => awaitVisibleDestination(e.spec, waitMs, alive, covers, coverMaxMs).then((to) => {
      reached = to !== undefined;
      trail(runId, reached ? 'flight:detach-opened' : 'flight:detach-expired', e.id);
      return to;
    }),
    onArc: () => {
      // From here the chip FLIES (the surface has gone): an ordinary blocking chip for its last ~0.6 s.
      const record = resourceTransferState.flights.find((f) => f.id === e.id);
      if (record !== undefined && run.inSurface !== true) {
        record.inSurface = false;
      }
    },
  });
  void handles.touched.then(() => {
    noteCardResourceLanding(e.spec);
    if (!safetyFired()) {
      run.onArrive?.(e.spec);
      if (handles.report.born === 'unpainted') {
        run.onDegrade?.(e.spec, 'source-gone', handles.report.unbornBy);
      } else if (!reached) {
        run.onDegrade?.(e.spec, 'no-destination');
      }
    }
    // (…and its TOUCHDOWN is said as every token's is: a detached one landed in silence, and whoever told the flight waited for
    // a word that never came — `story/never-ended/token:colony-ledger`, E2E 2026-12-25.)
    run.onTouchdown?.(e.spec, handles.report, safetyFired());
    trail(runId, 'flight:ends', {
      id: e.id, born: handles.report.born ?? null, end: handles.report.end ?? null,
      ...(handles.report.caughtUp !== undefined ? {caughtUp: handles.report.caughtUp} : {}),
    });
  });
  void handles.finished.then(() => removeFlight(e.id));
  return handles.launched.then(() => {
    trail(runId, 'flight:detached', e.id);
    run.onDetach?.(e.spec);
  });
}

/**
 * Finalize a `hold` run (the sale, post-commit): the landed chips are
 * absorbed into the (just updated) panel rows under one-shot halos.
 */
export async function settleResourceTransfers(): Promise<void> {
  const held = heldChips;
  heldChips = [];
  trail(undefined, 'settle:start', {heldIds: held.map((h) => h.id)});
  if (held.length === 0 || typeof document === 'undefined') {
    held.forEach((h) => removeFlight(h.id));
    return;
  }
  await Promise.all(held.map(async (h) => {
    const piece = stage?.piece(h.id);
    if (piece !== undefined) {
      await settleTransferChip(piece, h.at, motionMs(TRANSFER_BEAT_MS));
    }
    removeFlight(h.id);
  }));
  trail(undefined, 'settle:done');
}

/** Abort — unmount every chip with zero trace and drop the pending holds.
 *  Callers' own onArrive gates are freed AT ONCE (`settleOpenTransferGuards` — they used to wait for their run's safety
 *  net, 1.5–3 s of a beat standing over nothing, each one a false `[wait-graph] ceiling transfer:touchdown`). */
export function abortResourceTransfers(): void {
  trail(undefined, 'abort', {flightIds: resourceTransferState.flights.map((f) => f.id), heldIds: heldChips.map((h) => h.id)});
  for (const f of resourceTransferState.flights) {
    const piece = stage?.piece(f.id);
    if (piece !== undefined) {
      killTransferPiece(piece);
    }
  }
  settleOpenTransferGuards();
  resourceTransferState.flights = [];
  heldChips = [];
  resourceTransferState.runActive = false;
  resourceTransferState.surfaceRuns = 0;
  liveEnds.clear();
  surfaceDebts.clear();
  debtChains.clear();
  frameHoldWaitedOut.clear();
  frameHoldBounded.clear();
  lastBlockHolds = [];
  wakeClearWaiters();
}

function removeFlight(id: number): void {
  resourceTransferState.flights = resourceTransferState.flights.filter((f) => f.id !== id);
  dropTransferEnds(id);
}

// ── anchors (measured from the REAL interface, per profile) ─────────────────

/**
 * THE ENDS OF A FLIGHT ARE VISIBLE (the polish remediation iteration № 1, 2026-10-11 — `transferEndVisible.ts`).
 * Every ladder below measures the first VISIBLE match of a selector, never the first measurable one: a box under a
 * band surface's opaque glass (the ДОП. РЕСУРСЫ satellite under the composer — PL-137), a fading surface, a hidden
 * section are not places a token may be born on or land on. What a ladder skipped is collected for the trail, so a
 * degraded transfer names WHY («covered by con-cardactions»), and a dev build says it out loud once per run.
 */
type SkippedEnd = {selector: string, verdict: TransferEndVerdict};

/** LANDING measure: where the anchor will REST. A reward chip regularly aims
 *  at a zone that is still running its own entry (an embedded step's rise, a
 *  stage panel settling) — a raw rect lands the chip where the counter was
 *  PASSING and the touchdown tick happens off-target. */
function measureRestingRect(selector: string, skipped?: Array<SkippedEnd>, opts: TransferEndOptions = {}): TransferRect | undefined {
  const el = firstVisibleEnd(selector, skipped, opts);
  if (el === undefined) {
    return undefined;
  }
  const r = restingRectOf(el as HTMLElement);
  if (r.width > 4 && r.height > 4) {
    lastRestingEl = el;
    return {x: r.left, y: r.top, w: r.width, h: r.height};
  }
  // (It is painted and has no size to land on: said with its box, or the record reads as if nothing had been there — #512.)
  const now = el.getBoundingClientRect();
  skipped?.push({selector, verdict: {visible: false, why: 'empty', by: `its box: ${Math.round(now.width)}×${Math.round(now.height)} now, ${Math.round(r.width)}×${Math.round(r.height)} at rest`}});
  return undefined;
}

/** The element the last successful resting measure read — the home ladder's rung, for the receiver's ring. */
let lastRestingEl: Element | undefined;

/** The ladder's skipped ends that were COVERED, FADED or LEAVING — the ones a player would have seen a token come from nowhere for. */
/** EVERY skipped end with its verdict — what a degrade names (`coveredEnds` keeps the cover family for the trail). */
function unseenEnds(skipped: ReadonlyArray<SkippedEnd>): Array<string> {
  return skipped
    .filter((s) => !s.verdict.visible)
    .map((s) => `${s.selector} (${s.verdict.visible ? '' : s.verdict.why}${!s.verdict.visible && s.verdict.by !== undefined ? ` by ${s.verdict.by}` : ''})`);
}

function coveredEnds(skipped: ReadonlyArray<SkippedEnd>): Array<string> {
  return skipped
    .filter((s) => !s.verdict.visible && (s.verdict.why === 'covered' || s.verdict.why === 'faded' || s.verdict.why === 'leaving'))
    .map((s) => `${s.selector} (${s.verdict.visible ? '' : s.verdict.why}${!s.verdict.visible && s.verdict.by !== undefined ? ` by ${s.verdict.by}` : ''})`);
}

function centerOf(rect: TransferRect): TransferPoint {
  return {x: rect.x + rect.w / 2, y: rect.y + rect.h / 2};
}

/**
 * The run's shared source — an OBJECT end where it can be one (T06): an explicit end, else the first VISIBLE match of
 * the selectors (the law of visible ends — a parked layer may hold the same card identity under glass), kept as the
 * element so every token is born on it AS IT IS at its own birth; a bare point stays a point.
 */
function resolveSourceEnd(source: ResourceTransferRun['source'], skipped?: Array<SkippedEnd>): TransferEnd | TransferPoint | undefined {
  if (source.end !== undefined) {
    return source.end;
  }
  if (source.point !== undefined) {
    return source.point;
  }
  for (const sel of source.selectors ?? []) {
    const el = firstVisibleEnd(sel, skipped);
    if (el === undefined) {
      continue;
    }
    const r = el.getBoundingClientRect();
    if (r.width > 4 && r.height > 4) {
      return transferEndOf(el, {x: r.left, y: r.top, w: r.width, h: r.height});
    }
  }
  return undefined;
}

/** Diagnostics only: what the card-resource destination ladder would see right now. */
function describeCardDestination(spec: ResourceTransferSpec): unknown {
  if (spec.channel !== 'card-resource' || spec.targetCard === undefined || typeof document === 'undefined') {
    return undefined;
  }
  const esc = escapeName(spec.targetCard);
  const round = (r: {left: number, top: number, width: number, height: number}) =>
    [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  return [
    `.con-colfocus [data-played-key="${esc}"] .pcard__res`,
    `.con-colfocus [data-played-key="${esc}"]`,
    `.con-fleetdock [data-played-key="${esc}"] .pcard__res`,
    `[data-played-key="${esc}"]`,
  ].map((sel) => {
    const el = document.querySelector<HTMLElement>(sel);
    if (el === null) {
      return {sel, found: false};
    }
    return {sel, found: true, raw: round(el.getBoundingClientRect()), rest: round(restingRectOf(el))};
  });
}

function escapeName(name: string): string {
  return typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ?
    CSS.escape(name) : name.replace(/"/g, '\\"');
}

/**
 * The exact landing point per destination channel (the left panel / the
 * chosen host card in the «Разыграно» table / the aux satellite).
 *
 * A TOKEN LANDS ON THE NUMBER IT CHANGES — the INK, never the column reserved
 * for it (PL-094, 2026-10-08). The rail's value column is reserved four digits
 * wide and right-aligned (the row contract), so its box's centre stands a
 * digit or two LEFT of a short number: measured at 4K a «12» sat 44 px right
 * of the landing, a «0» would sit a whole chip-width away — the token touched
 * down in the empty reserve, the counter ticked beside it, and the player read
 * «it flew off to the left, into nothing». The delta-chip anchor law already
 * made the ink-tight digits the ±N chip's anchor (`.con-res__digits`, the TR
 * cell's `.con-score__value`); the touchdown aims at the same ink, so the beat
 * halo wakes ON the number and the tick happens under the token. The
 * production plate's digits are centred IN the plate, so the plate is its ink;
 * a card's capsule and the satellite's cell are icon + count and stay whole.
 */
function targetPointFor(spec: ResourceTransferSpec, skipped?: Array<SkippedEnd>, opts: TransferEndOptions = {}): TransferPoint | undefined {
  const measure = (selector: string) => measureRestingRect(selector, skipped, opts);
  if (spec.channel === 'stock') {
    // The TERRAFORM RATING rides the stock channel under the rail's own key
    // (`RATING_RAIL_KEY`): its home is the score header's TR cell, not a
    // resource row (the Parliament's Agenda bonus and a rail reward fly there).
    // The VALUE is the ink; the valwrap is its reserved slot (3+ characters step
    // the type down INSIDE it), the cell the fallback of the fallback.
    if (spec.resource === RATING_RAIL_KEY) {
      const cell = measure('.con-res .con-score__cell--tr .con-score__value') ??
        measure('.con-res .con-score__cell--tr .con-score__valwrap') ??
        measure('.con-res .con-score__cell--tr');
      return cell !== undefined ? centerOf(cell) : undefined;
    }
    // …and the VICTORY POINTS (TR55) — the VP cell's own ink. A masked cell (the private score) paints no
    // `.con-score__value`, so there is no landing at all: a token never lands on the mask (the ledger flies none).
    if (spec.resource === VP_RAIL_KEY) {
      const cell = measure('.con-res .con-score__cell--vp .con-score__value');
      return cell !== undefined ? centerOf(cell) : undefined;
    }
    const r = measure(`.con-res__row--${spec.resource} .con-res__digits`) ??
      measure(`.con-res__row--${spec.resource} .con-res__stockwrap`) ??
      measure(`.con-res__row--${spec.resource}`);
    return r !== undefined ? centerOf(r) : undefined;
  }
  if (spec.channel === 'production') {
    const r = measure(`.con-res__row--${spec.resource} .con-res__prod`) ??
      measure(`.con-res__row--${spec.resource}`);
    return r !== undefined ? centerOf(r) : undefined;
  }
  // card-resource: the PRE-SELECTED host card when it's on screen — the
  // workspace RECEIVING STAGE's physical anchor (the front card / an emerged
  // target) first, then the COLONY FOCUS STAGE's presented target (a trade
  // reward's chosen host card, standing in the resolution scene — the chip
  // aims at the card's own stored-resource capsule, so the touchdown IS the
  // counter that ticks), the shared recipient picker's candidate, then the «Разыграно» table — else the
  // additional-resources satellite cell, else no flight.
  if (spec.targetCard !== undefined) {
    const esc = escapeName(spec.targetCard);
    // …the TERMINAL's receiving card (the patent sale — TR46: the data the slit pays land in its capsule), then
    // the RECEIVING CARD standing by the field (TR21's «cities pay» scene): its capsule is the counter that ticks.
    // …the START STAGE's seated card (TR81 — a corporation answering its own first action lays its tokens in its OWN
    // capsule, on the seat it rose out of), then…
    const r = measure(`.con-start__embedsource [data-start-seat-card="${esc}"] .pcard__res`) ??
      measure(`.con-sale-hero [data-played-key="${esc}"] .pcard__res`) ??
      measure(`.con-sale-hero [data-played-key="${esc}"]`) ??
      measure(`.con-citypay [data-played-key="${esc}"] .pcard__res`) ??
      measure(`.con-recv [data-played-key="${esc}"] .pcard__res`) ??
      measure(`.con-recv [data-played-key="${esc}"]`) ??
      measure(`.con-colfocus [data-played-key="${esc}"] .pcard__res`) ??
      measure(`.con-colfocus [data-played-key="${esc}"]`) ??
      // …the FLEET-DOCK STAGE's receiving card (TR27: the dock pays a card it presents — or itself, its hero face):
      measure(`.con-fleetdock [data-played-key="${esc}"] .pcard__res`) ??
      measure(`.con-fleetdock [data-played-key="${esc}"]`) ??
      measure(`.con-hydro [data-played-key="${esc}"] .pcard__res`) ??
      measure(`.con-hydro [data-played-key="${esc}"]`) ??
      // …THE ANSWER STAGE's faces (TR78 — «ОТВЕТ СТОЛА»: the asker's own capsule on the hero while it RECEIVES, a
      // recipient's face in the receipt row): the capsule is the counter that ticks on the touchdown.
      measure(`.con-tans [data-tans-card="${esc}"] .pcard__res`) ??
      measure(`.con-tans [data-receipt-card="${esc}"] .pcard__res`) ??
      // …the SHARED recipient picker's candidate (an enacted resolution's
      // payout lands on the card the player just chose, while the pick is
      // still the standing view — the capsule is the counter that ticks):
      measure(`.con-cards__slot[data-zoom-slot="${esc}"] .pcard__res`) ??
      measure(`.con-cards__slot[data-zoom-slot="${esc}"]`) ??
      // …the START SHELF's top face of a holder (TR82 — Proteus answers a Prelude out of its slot on «РАЗЫГРАНО»): its
      // live capsule first, the face second.
      measure(`.con-start__played [data-played-key="${esc}"] .pcard__res`) ??
      measure(`.con-start__played [data-played-key="${esc}"]`) ??
      measure(`.con-played [data-played-key="${esc}"]`);
    if (r !== undefined) {
      return centerOf(r);
    }
  }
  // …else the ДОП. РЕСУРСЫ satellite — ONLY while it is painted (the law of visible ends): under a band surface's
  // opaque glass it is a box, not a place, and the transfer degrades to its tick instead of flying into the glass.
  for (const cell of auxCellSelectors(spec.resource, spec.targetCard)) {
    const aux = measure(cell);
    if (aux !== undefined) {
      return centerOf(aux);
    }
  }
  // …else, a REACTOR RISEN AT THE STAGE answering ITSELF with no other place painted («СРАБАТЫВАНИЕ КАРТЫ»: TR81 Lotus
  // Innovations' data for a rating paid off an event still standing in the composer, P84 · DU — no receiving stage, no
  // seat, the satellite under the composer's glass): its live risen face is the one physical card on screen, so the
  // token lands in ITS capsule rather than ticking with no flight. Last — a painted satellite stays the home (R07).
  const risen = spec.targetCard === undefined ? undefined :
    measure(`.con-reaction__face[data-reaction-card="${escapeName(spec.targetCard)}"] .pcard__res`);
  return risen !== undefined ? centerOf(risen) : undefined;
}

/** Does the run NAME the elements its tokens are born on? (A bare point nobody measured is no element missing from the document: a cell's hex, on a page with no layout.) */
function namesItsSource(run: ResourceTransferRun): boolean {
  return (run.source.selectors ?? []).length > 0;
}

/**
 * THE SATELLITE'S CELLS OF A CARD RESOURCE, best first — «your cards with data / animals», the home of a card that is not on screen. A resource whose holders SPLIT
 * by role keys its cells `<resource>:<role>[:…]` (`holderRoles.holderGroupKey`): the card's OWN cell first (`data-aux-cards` — a card goes home to the chip that
 * counts it, never to its neighbour's), then the bare key, then the first cell of that resource.
 *
 * ONE LADDER FOR EVERY SCENE. The city's payout had learned the split (TR53) and the engine had not: Arwind's fighters are a payment and the Army Ships' are
 * delegates, no cell is called «fighter», and every fighter a reaction paid ticked in silence (the gate's dense4 and dense5, 2027-01-02).
 */
export function auxCellSelectors(resource: string, card?: string): ReadonlyArray<string> {
  const key = cardResourceKey(resource);
  const cell = (match: string): string => `.con-res-aux__cell[data-aux-resource${match}]`;
  const own = card === undefined || typeof document === 'undefined' ? undefined :
    [...document.querySelectorAll<HTMLElement>(cell(`^="${key}"`))].find((el) => (el.dataset.auxCards ?? '').split('|').includes(card))?.dataset.auxResource;
  return [...(own === undefined ? [] : [cell(`="${own}"`)]), cell(`="${key}"`), cell(`^="${key}:"`)];
}

/** Every way a stage names the place of a card it shows (the ladder of `targetPointFor` reads the capsule inside it). */
const CARD_PLACE_ATTRS = ['data-played-key', 'data-receipt-card', 'data-tans-card', 'data-zoom-slot', 'data-start-seat-card', 'data-reaction-card'] as const;

/**
 * THE PLACE STANDS, AND ITS LANDING IS THE LAYOUT'S TO GIVE. Two ways: the run's HOST says where its tokens land, and answers for it, measured and found empty too
 * (a receipt's faces have no box on a page with no layout); or the card's own place is in the document with no capsule in it yet — a row draws its faces once it is
 * solved, and a row nobody can measure is never solved. Neither is a place that is not there.
 */
function placeStandsUnmeasured(run: ResourceTransferRun, spec: ResourceTransferSpec): boolean {
  const card = spec.targetCard;
  return run.destinationOf !== undefined || run.destination !== undefined ||
    card !== undefined && document.querySelector(CARD_PLACE_ATTRS.map((attr) => `[${attr}="${escapeName(card)}"]`).join(', ')) !== null;
}

/** Its own home's whole ladder answers with no element: the place is not in the document. */
function homeNotMounted(run: ResourceTransferRun, spec: ResourceTransferSpec): boolean {
  if (placeStandsUnmeasured(run, spec)) {
    return false;
  }
  const seen: Array<SkippedEnd> = [];
  return targetPointFor(spec, seen) === undefined && unseenEnds(seen).length === 0;
}

/** Is there a place on screen for this spec's token to land RIGHT NOW (its own home ladder, the law of visible ends)? */
export function transferHomePainted(spec: ResourceTransferSpec): boolean {
  return targetPointFor(spec) !== undefined;
}

/**
 * …and the same asked of a RUN: the end its host named (a seat's plaque in the strip, a card's own row), else the spec's home.
 * `faded` — it stands and is only on its way in or out; `hidden` — covered, or nowhere at all.
 */
export function transferHomeState(run: ResourceTransferRun, spec: ResourceTransferSpec, index: number): 'painted' | 'faded' | 'hidden' {
  const skipped: Array<SkippedEnd> = [];
  const explicit = run.destinationOf?.(spec, index) ?? run.destination;
  const at = explicit === undefined ? targetPointFor(spec, skipped) :
    measureEndRef(explicit, spec, 'destination', skipped) ?? (run.homeStandIn === true ? targetPointFor(spec, skipped) : undefined);
  if (at !== undefined) {
    return 'painted';
  }
  return skipped.some((s) => !s.verdict.visible && s.verdict.why === 'faded') ? 'faded' : 'hidden';
}

/** Say it once per run in a dev build: an end the player would have seen a token come from / go to nothing for. */
function warnCoveredEnds(skipped: ReadonlyArray<SkippedEnd>, end: 'source' | 'destination'): void {
  const covered = coveredEnds(skipped);
  if (covered.length > 0 && process.env.NODE_ENV !== 'production') {
    console.warn(`[transfer] no visible ${end} — ${covered.join('; ')} — the token is not flown (the law of visible ends); its counter ticks with its chip`);
  }
}

// ── THE ANSWER LEDGER OF ONE APPLY BLOCK (the card-reaction seeder's attribution, CN) ──────────────────────────────
/**
 * A host that holds a TABLE'S ANSWER it PROMISED (the forecast's reactions, verified against the two views — the rail
 * module's `seedRailReward`, the hero's PL-035 `holdHeroAnswers`) DECLARES those rows here, in the same apply block.
 * The card-reaction seeder (last in the block) attributes a record's share to a host ONLY through this ledger: a
 * host's OWN promise on the same row (a standard project's production step beside Tharsis Republic's) is never
 * mistaken for the reaction's share — which would otherwise tick unseen under the host's release. Taken once per block.
 */
export type DeclaredAnswer = ResourceTransferSpec & {/** Whose answer it is, where the host knows (`declareHeldAnswers`). */ answerOf?: string};
let declaredAnswers: Array<DeclaredAnswer> = [];

/**
 * `answerOf` — WHOSE answer the rows are: the reactor's name as its record carries it (a card, a resolution). A host that
 * knows it says it: two answers may pay one row in one response, and by the row alone the first record in line took the
 * other's share (Development Craze's two steel went to the ruling Mars First's one: the law, already told by the tile's
 * scene, rose and paid a second time).
 */
export function declareHeldAnswers(specs: ReadonlyArray<ResourceTransferSpec>, answerOf?: string): void {
  if (specs.length > 0) {
    declaredAnswers.push(...(answerOf === undefined ? specs : specs.map((spec) => ({...spec, answerOf}))));
  }
}

/** The answers declared since the last take — and the ledger starts over. */
export function takeDeclaredAnswers(): ReadonlyArray<DeclaredAnswer> {
  const out = declaredAnswers;
  declaredAnswers = [];
  return out;
}

/**
 * AN ANSWER WITH A SCENE OF ITS OWN IS THAT SCENE'S. A host promises what the forecast says the table will answer — and some
 * answers are told elsewhere: the Career's walk on «ОТВЕТ СТОЛА», a scale's step by tokens off its marker. Those scenes seed
 * later in the block and know whether they will play; the hosts do not. So the scene TAKES the rows it is about to hold from
 * whoever holds them as a promise (`AnswerHost` gives up to the asked amount, its hold released, and says how much), and
 * the host tells them no more. Both held them before: the counter stood below its own number and the gain arrived twice
 * (Arwind's two fighters under a play that walks, Venusian Census' four data under Spin-Inducing Asteroid).
 */
export type AnswerHost = (spec: ResourceTransferSpec) => number;
const answerHosts = new Set<AnswerHost>();

export function registerAnswerHost(host: AnswerHost): void {
  answerHosts.add(host);
}

export function takeAnswersOver(teller: string, specs: ReadonlyArray<ResourceTransferSpec>): void {
  for (const spec of specs) {
    let left = spec.amount;
    for (const host of answerHosts) {
      left -= left > 0 ? host({...spec, amount: left}) : 0;
    }
    if (left < spec.amount) {
      noteTransferTrail('answer:taken', {teller, row: railRowKey(spec), amount: spec.amount - left});
    }
  }
}

/** Is `held` the promise `asked` is about: the same row, the same card where both name one, a gain on both sides? */
function sameAnswer(held: ResourceTransferSpec, asked: ResourceTransferSpec): boolean {
  return railRowKey(held) === railRowKey(asked) && held.direction !== 'loss' && asked.direction !== 'loss' &&
    (held.targetCard === undefined || asked.targetCard === undefined || held.targetCard === asked.targetCard);
}

/**
 * The common half of an `AnswerHost`: give up to `asked.amount` of it out of `held` (released on the panel), each touched
 * spec handed to `keep` with what is left of it (`undefined` — nothing). Returns what was given.
 */
export function giveAnswerUp(
  held: ReadonlyArray<ResourceTransferSpec>, asked: ResourceTransferSpec, keep: (spec: ResourceTransferSpec, left: ResourceTransferSpec | undefined) => void,
): number {
  let given = 0;
  for (const spec of held.filter((each) => sameAnswer(each, asked))) {
    const part = Math.min(asked.amount - given, spec.amount);
    if (part <= 0) {
      break;
    }
    releasePanelRewardHold({...spec, amount: part});
    keep(spec, part === spec.amount ? undefined : {...spec, amount: spec.amount - part});
    given += part;
  }
  return given;
}

// ── HOLDS THAT SURVIVE A FOREIGN CLEAR (CN) ─────────────────────────────────────────────────────────────────────────
/**
 * A scene's belt-and-braces `clearPanelRewardHold()` drops EVERY hold on the board — including rows a LATER scene of
 * the same response holds for its own flight (the card-reaction chain plays after the tile's story and had seeded its
 * rows in the same apply block). A keeper returns the rows it STILL holds; the clear re-seeds them. Keepers are
 * bounded elsewhere (the registry's ceiling aborts the chain and releases) — a keeper never makes a hold permanent.
 */
export function registerRewardHoldKeeper(keeper: () => ReadonlyArray<ResourceTransferSpec>): void {
  rewardHoldKeepers.push(keeper);
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
sessionState('resource-transfers', abortResourceTransfers, 610);
