<template>
  <div class="con-coltrade-layer" aria-hidden="true">
    <div v-for="(cover, i) in covers" :key="coverNonce + '|' + cover.name + '#' + i"
         class="con-coltrade-proxy"
         :class="{'con-coltrade-proxy--sealed': cover.sealedPlace !== undefined}"
         :data-sealed-place="cover.sealedPlace"
         :ref="(el) => setProxyRef(el, i)">
      <div class="con-deal-proxy__flip" :ref="(el) => setFlipRef(el, i)">
        <!-- A SEALED place's cover carries no face: the server has not drawn that card yet (hidden information —
             no name, no art, nothing the DOM could leak). -->
        <div class="con-deal-proxy__face">
          <ConsoleCardFaceLite v-if="cover.name !== ''" :name="cover.name" />
        </div>
        <div class="con-deal-proxy__back">
          <div class="con-card-back con-card-back--flyer"></div>
        </div>
      </div>
    </div>
    <div v-if="markerVisible" class="con-coltrade-marker" ref="marker"></div>
    <!-- THE WAVE'S MARKERS (a law advancing every track — Unity Budget): one proxy per tile, the same chip as
         the trade's, each stepping its own rail in turn. -->
    <div v-for="(name, i) in waveMarkers" :key="'wave|' + waveNonce + '|' + name"
         class="con-coltrade-marker" :ref="(el) => setWaveMarkerRef(el, i)"></div>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * COLONY-TRADE LAYER — the app-level stage of the trade-reward cinematic
 * (mounted once in ConsoleShell, next to the trade-fleet layer).
 *
 * Two kinds of actors live here:
 *   · CARD COVERS — one face-down flyer PER drawn card, born at the traded
 *     tile's own «ТОРГОВАТЬ» / «БОНУС» cell (the same card.webp sleeve the
 *     BenefitGlyph shows), arcing into the reveal modal's real slots with
 *     the shared premium tumble-open. Wave order = the batch's server
 *     segments (income first, then the colony bonuses), staggered so the
 *     player can COUNT their cards.
 *   · THE WHITE MARKER — the track-reset glide proxy that steps the traded
 *     colony's marker LEFT to its post-trade cell once every reward is
 *     confirmed.
 *
 * Pointer-inert; the controller (consoleColonyTrade) owns the phases, the
 * director the GSAP. Resource chips are NOT here — they ride the shared
 * ConsoleResourceTransferLayer.
 *
 * (This comment opened the template; the template starts with its root now.)
 */

import {computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch} from 'vue';
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import ConsoleCardFaceLite from '@/client/components/console/cardDeal/ConsoleCardFaceLite.vue';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {CARD_NATURAL_W} from '@/client/console/cardDeal/cardDealModel';
import {presentationTarget} from '@/client/console/boardCardBonus/boardCardBonusModel';
import {probeTick} from '@/client/console/probeTick';
import {polled, until} from '@/client/console/kernel/flowScope';
import {motionBeatGuarantee} from '@/client/console/session/sessionWaits';
import {useFlowScope} from '@/client/console/session/useFlowScope';
import {beginCeilingWait, endedByBudget} from '@/client/console/waitGraph/ceilingWait';
import {flowClock} from '@/client/console/kernel/flowClock';
import {currentRevealEvent, DrawnCardEntry} from '@/client/components/drawnCards/drawnCardsState';
import {preloadPremiumCardArt} from '@/client/cards/cardArt';
import {
  colonyPayoutPending, colonyTrackWavePlan, colonyTrackWaveState, noteColonyTrackWaveTouched, colonyTradeClaimsReveal, colonyTradeGlidePlan, colonyTradeState,
  finishColonyTrackAdvance, finishColonyTrackReset, finishColonyTrackWave, isColonyTradeRevealStaged,
  markColonyTradeZoomReady, noteColonyTrackAdvanceGliding, noteColonyTrackWaveGliding, noteColonyTrackWaveLanded, registerColonyTradeZoomOrigin,
  setColonyTradeBeat, setColonyTradeCardScene, stageColonyTradeReveal, TRACK_STANDING_CEILING_MS, TRACK_STANDING_WAIT_MS, tradeLog,
} from '@/client/console/colonyTrade/consoleColonyTrade';
import {
  TRADE_COVER_FLIGHT_MS, TRADE_COVER_LIFT_MS, TRADE_FRAME_MS, TRADE_LIFTOFF_AT_F,
  tradeCoverPlan, TradeCoverPlanEntry,
} from '@/client/console/colonyTrade/colonyTradeModel';
import {colonyResolutionUi, clearColonyPayoutLiftOff, markColonyPayoutLiftOff} from '@/client/console/colonyTrade/colonyResolution';
import {noteSettlementDealt, settlementClaimsBatch, settlementPlacesToDeal} from '@/client/console/colonyTrade/settlementTable';
import {sweepTrackCell, unsweepTrackCell} from '@/client/console/colonyTrade/trackCellSweep';
import {drawnBatchGoesFullscreen} from '@/client/console/consoleRevealPresentation';
import {
  RectLike, runColonyTrackGlide, runTradeCoverFlight, runTradeCoversHandoff,
} from '@/client/console/colonyTrade/colonyTradeDirector';
// The scenes' handles — module state, one per page (`consoleColonyTradeLayerState.ts`).
import {ctx} from '@/client/components/console/colonyTrade/consoleColonyTradeLayerState';

/** The natural (unscaled) FaceLite height — the premium card frame (320×460). */
const CARD_NATURAL_H = 460;

/**
 * How long we wait for the chip waves to clear the stage before the covers fly — counted from the cause's last
 * PROGRESS (a phase, a wave, a card read), never from the claim: on a slow frame a payout still paying outlasted a budget
 * counted from the claim, and the covers rose over a card the player was still reading (FLAKE ZERO Ф4, class N). The
 * ceiling bounds a cause that keeps moving. Ceilings: scaled UP with a slower motion, never down.
 */
const CHIP_WAIT_MAX_MS = 8_000;
const CHIP_WAIT_CEILING_MS = 20_000;

/** One flying cover: a real card ('' name + `sealedPlace` for a settlement table's later place — no face). */
type CoverCard = {name: CardName | '', role: 'income' | 'bonus', sealedPlace?: number};

/** Read a fresh, stable rect (bounded rAF double-probe — layout settled). */
function stableRect(resolve: () => HTMLElement | null): Promise<DOMRect | undefined> {
  return new Promise((done) => {
    let tries = 0;
    let last = '';
    const poll = () => {
      tries++;
      const el = resolve();
      const r = el !== null ? el.getBoundingClientRect() : undefined;
      const ok = r !== undefined && r.width > 2 && r.height > 2;
      const sig = ok ? `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}` : '';
      if (ok && sig === last) {
        done(r);
        return;
      }
      last = sig;
      if (tries < 40) {
        probeTick(poll);
      } else {
        done(ok ? r : undefined);
      }
    };
    probeTick(poll);
  });
}

/**
 * THE WHOLE DESTINATION ROW, MEASURED AT ONE INSTANT AND AT REST.
 *
 * ⚠️ Per-slot `stableRect` is not the same claim, and the difference shipped as
 * «карты летят по странной траектории»: each slot resolved as soon as ITS OWN
 * rect held for two frames, so slot 1 could be measured before the strip's fit
 * had solved and slot 4 after — one flight aimed at two different layouts. The
 * row is one object: every slot must exist, be non-degenerate, and hold the
 * SAME set of rects across two consecutive frames before anything takes off.
 * Bounded by its own net — a row that never settles degrades honestly rather
 * than stranding the batch. The net counts from the row's last CHANGE (a slot
 * that appeared or moved — the fit still solving is progress), bounded by its
 * ceiling — never from the call (FLAKE ZERO Ф4, class N).
 */
function waitForStandingSlots(
  resolve: () => Array<HTMLElement | null>,
  /** The budget from the row's last change (0 = one honest look). */
  budgetMs: number,
  /** The hard ceiling from the start. */
  ceilingMs: number,
): Promise<Array<DOMRect> | undefined> {
  const start = flowClock().now();
  const hard = start + Math.max(budgetMs, ceilingMs);
  // (At least one more probe a frame later: the single-look mode keeps the second chance its poll gave it.)
  let deadline = start + Math.max(budgetMs, MEASURE_LOOK_MS);
  let last = '';
  let seen: string | undefined;
  return measureOnTheKernel('the trade row\'s slots standing still', () => {
    if (!colonyTradeState.active) {
      return GONE;
    }
    const els = resolve();
    const rects: Array<DOMRect> = [];
    for (const el of els) {
      const r = el?.getBoundingClientRect();
      if (r !== undefined && r.width > 2 && r.height > 2) {
        rects.push(r);
      }
    }
    const now = flowClock().now();
    // What the row looks like now — how many slots stand, and where. A change is the row still solving itself.
    const look = `${rects.length}/${els.length}:${rects.map(rectSig).join('|')}`;
    if (budgetMs > 0 && seen !== undefined && look !== seen) {
      deadline = Math.min(hard, Math.max(deadline, now + budgetMs));
    }
    seen = look;
    if (rects.length === els.length) {
      const sig = rects.map(rectSig).join('|');
      if (sig === last || budgetMs <= 0) {
        return rects;
      }
      last = sig;
    } else {
      last = '';
    }
    return undefined;
  }, () => deadline);
}

/** A probe's word that the scene it measures for is gone — the wait ends with nothing. */
const GONE = 'gone' as const;
/** One probe of a DOM measure — the probe tick's own fallback cadence: «still across two probes» never reads two looks inside one step of a fit. */
const MEASURE_LOOK_MS = 50;

/**
 * A MEASURE OF THE DOM ON THE KERNEL's CLOCK (the wall-poll worklist — `ceilingPollRatchet.spec`): the trade's standing
 * waits were probe-tick polls on deadlines of their own. A rect is a source no reactive edge announces, so the layer's
 * own scope re-reads it on the clock (`polled`, one probe a frame) — each probe may move the deadline (the row still
 * solving itself is progress) — and the wait ends with the probe's value, with nothing at the deadline, or with
 * nothing when the probe says the scene is gone or the layer leaves.
 */
async function measureOnTheKernel<T>(what: string, probe: () => T | typeof GONE | undefined, deadline: () => number): Promise<T | undefined> {
  const clock = flowClock();
  for (;;) {
    const left = deadline() - clock.now();
    if (left <= 0) {
      return undefined;
    }
    const result = await flow.wait(polled(what, probe, MEASURE_LOOK_MS), {bound: {ms: left, quiet: 'a stand that never settles degrades honestly — the batch is never stranded'}});
    if (result.status === 'met') {
      return result.value === GONE ? undefined : result.value as T;
    }
    if (result.status !== 'bound') {
      return undefined;
    }
  }
}

/** The left / top / width of a measured box — what «it moved» compares. */
function rectSig(r: DOMRect): string {
  return `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}`;
}

/** How long the covers may wait for the reveal row to finish solving itself —
 *  from its last change. Generous enough for the fit's own settle pass, short
 *  enough that a row that never stands degrades to the instant handoff instead of
 *  stranding a batch; the ceiling bounds a row that keeps moving. Ceilings:
 *  scaled UP with a slower motion, never down (`motionCeilingMs`). */
const SLOTS_STANDING_WAIT_MS = 1_400;
const SLOTS_STANDING_CEILING_MS = 5_000;

function cssEscape(value: string): string {
  return typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(value) : value.replace(/"/g, '\\"');
}

/**
 * A cell the marker may honestly glide over: rendered AND visible — not
 * sitting inside an `opacity: 0` / `visibility: hidden` ancestor. A box alone
 * is not enough: the `--handing` pose keeps the whole working area (where the
 * track is drawn) at opacity 0, a yielded browse hides the tile, and a
 * measured-but-invisible rect is exactly the «маркер бежит по пустоте» bug.
 */
function honestlyVisible(el: HTMLElement): boolean {
  if (typeof el.checkVisibility === 'function') {
    return el.checkVisibility({checkOpacity: true, checkVisibilityCSS: true});
  }
  return true;
}

/**
 * THE CLOSING GLIDE WAITS FOR A STANDING TRACK. The marker's return is the
 * trade's FINAL beat (official rules: the marker drops only after the rewards
 * fully resolve), and by the time it fires the track may still be COMING
 * BACK — the working area un-yielding from the payout, the focus stage
 * re-unfolding after the discard's hand trip. So the run does not measure
 * once and hope: it polls the WHOLE path until every cell exists, is
 * honestly visible and holds a stable rect for two consecutive frames —
 * bounded by its own net, so a track that never stands (a parked workspace,
 * a composition with no track at all) degrades to the instant commit instead
 * of flying a marker across emptiness.
 *
 * The net counts from the track's last CHANGE (`TRACK_STANDING_WAIT_MS`, a cell
 * that appeared, became visible or moved), bounded by its ceiling
 * (`TRACK_STANDING_CEILING_MS`) — never from the cue: on a slow frame a stage
 * still coming back outlasted a budget counted from the cue, and the marker
 * snapped instead of gliding (FLAKE ZERO Ф4, class N).
 */
/**
 * THE WAVE'S OWN STANDING NET (a law's show step — Unity Budget). Its request is made the moment the colonies frame
 * is PUSHED: the host's door is published post-flush, the section mounts and fits, its entry cascade unfolds
 * (~1.3 s) inside the sitting's body swap (400 ms) — the trade's 2 s net expired inside that entrance and the
 * whole table was released at once (measured: every marker landed in one sample). Bounded all the same.
 */
const TRACK_WAVE_STANDING_WAIT_MS = 6_000;

function waitForStandingTrack(
  resolveCells: () => Array<HTMLElement | null>,
  /** The budget from the track's last change (0 = one honest look). */
  budgetMs: number,
  /** The hard ceiling from the start. */
  ceilingMs: number,
  /** The scene this wait serves is still on (the trade's transaction by default; a law's wave names its own). */
  alive: () => boolean = () => colonyTradeState.active,
): Promise<Array<DOMRect> | undefined> {
  const start = flowClock().now();
  const hard = start + Math.max(budgetMs, ceilingMs);
  // (At least one more probe a frame later: the single-look mode keeps the second chance its poll gave it.)
  let deadline = start + Math.max(budgetMs, MEASURE_LOOK_MS);
  let last = '';
  let seen: string | undefined;
  return measureOnTheKernel('the colony track\'s cells standing still', () => {
    if (!alive()) {
      return GONE;
    }
    const els = resolveCells();
    // What the path looks like now — a cell missing, hidden or at a rect. A change is the track still coming in.
    const look = els.map((el) => el === null ? 'x' : !honestlyVisible(el) ? 'h' : rectSig(el.getBoundingClientRect())).join('|');
    const now = flowClock().now();
    if (budgetMs > 0 && seen !== undefined && look !== seen) {
      deadline = Math.min(hard, Math.max(deadline, now + budgetMs));
    }
    seen = look;
    const standing = els.every((el) => el !== null && honestlyVisible(el));
    if (standing) {
      const rects = els.map((el) => (el as HTMLElement).getBoundingClientRect());
      const ok = rects.every((r) => r.width > 2 && r.height > 2);
      const sig = ok ? rects.map(rectSig).join('|') : '';
      // A zero budget is the single-look mode (reduced motion): the first
      // honest measurement is accepted — there is no flight to protect.
      if (ok && (sig === last || budgetMs <= 0)) {
        return rects;
      }
      last = sig;
    } else {
      last = '';
    }
    return undefined;
  }, () => deadline);
}

/**
 * The FIRST candidate that genuinely has a box.
 *
 * ⚠️ A MEASURED LADDER, NOT `a ?? b`. `??` falls through only on a MISSING
 * element, so a focus-stage anchor that exists but has collapsed (a fold in
 * flight, a host parked behind an embed) poisoned the whole lookup: the
 * still-visible overview tile was never tried, `stableRect` polled 40 frames
 * against the dead node and the scene silently degraded. Selectors are given
 * best-first; a candidate with no usable rect is simply skipped.
 */
function pickAnchor(selectors: ReadonlyArray<string>): HTMLElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  let fallback: HTMLElement | null = null;
  for (const sel of selectors) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      const r = el.getBoundingClientRect();
      if (r.width > 2 && r.height > 2) {
        return el;
      }
      fallback = fallback ?? el;
    }
  }
  // Nothing measurable YET — hand back the best-named candidate so
  // `stableRect` can keep polling it while the layout settles.
  return fallback;
}

function clearWave(): void {
  ctx.waveHandles.forEach((h) => h.kill());
  ctx.waveHandles = [];
  ctx.waveTimers.forEach((cancel) => cancel());
  ctx.waveTimers = [];
}

/** Reset the COVER cycle only — the marker keeps its own. */
function clearCovers(): void {
  ctx.handles.forEach((h) => h.kill());
  ctx.handles = [];
  ctx.timers.forEach((cancel) => cancel());
  ctx.timers = [];
}

function clearScene(): void {
  clearCovers();
  ctx.glideHandles.forEach((h) => h.kill());
  ctx.glideHandles = [];
  ctx.glideTimers.forEach((cancel) => cancel());
  ctx.glideTimers = [];
}

defineOptions({name: 'ConsoleColonyTradeLayer'});

const flow = useFlowScope('colony-trade-layer');
const marker = useTemplateRef<HTMLElement>('marker');
const covers = ref<Array<CoverCard>>([]);
const coverNonce = ref(0);
const proxyRefs = ref<Array<HTMLElement | null>>([]);
const flipRefs = ref<Array<HTMLElement | null>>([]);
const markerVisible = ref(false);
/** The wave's proxies, one per tile (the tiles' names, in the plan's order) — and the wave they belong to. */
const waveMarkers = ref<Array<string>>([]);
const waveNonce = ref(0);
const waveMarkerRefs = ref<Array<HTMLElement | null>>([]);

/**
 * The trade batch this layer should fly NOW. Watched PRE-FLUSH so the
 * claim lands before the overlay's first render (it must mount VEILED).
 * Reduced motion deliberately never claims — the modal then mounts with
 * its stock entrance, which is the honest short form (the deck-draw
 * scene is excluded from trade batches separately, so nothing else
 * grabs them).
 */
const revealToProcess = computed((): DrawnCardEntry | undefined => {
  if (!colonyTradeState.active || colonyTradeState.reducedMotion || colonyTradeState.cardScene !== 'idle') {
    return undefined;
  }
  // The FULL-STAGE DISCARD owns the room: a next-cycle batch that rode
  // the discard's own response WAITS (its reveal slot is held empty) and
  // launches from the RESTORED focus stage — reactive, so the restore
  // re-fires this computed and the covers fly then.
  if (colonyResolutionUi.discardStage) {
    return undefined;
  }
  const e = currentRevealEvent();
  if (e === undefined || isColonyTradeRevealStaged(e.id) || !colonyTradeClaimsReveal(e.source)) {
    return undefined;
  }
  // A LATER SETTLEMENT'S CARD IS NOT DEALT AGAIN (colony polish 1): it has been lying face-down on the table
  // under its seal since the first payout — the table turns it over IN PLACE (`settlementClaimsBatch`). Flying
  // a fresh cover from the colony to that place was the owner's reported second deal.
  if (settlementClaimsBatch(e.source)) {
    return undefined;
  }
  return e;
});

function setProxyRef(el: unknown, i: number): void {
  proxyRefs.value[i] = (el as HTMLElement | null) ?? null;
}
function setFlipRef(el: unknown, i: number): void {
  flipRefs.value[i] = (el as HTMLElement | null) ?? null;
}
function proxyEls(): Array<HTMLElement> {
  return proxyRefs.value.filter((el): el is HTMLElement => el !== null);
}
function setWaveMarkerRef(el: unknown, i: number): void {
  waveMarkerRefs.value[i] = (el as HTMLElement | null) ?? null;
}
/** CLAIM the batch synchronously (the veil must precede the first paint). */
function claimBatch(e: DrawnCardEntry): void {
  if (!stageColonyTradeReveal(e.id)) {
    return;
  }
  preloadPremiumCardArt(e.cards.map((c) => c.name));
  void runCoverScene(e);
}
/**
 * THE CAUSE FINISHES BEFORE ITS CONSEQUENCE STARTS. Two beats precede the
 * cards, and the covers wait out BOTH:
 *  · `advance` — the marker is still travelling to the cell this payout is
 *    read at. Launching covers here (and, with them, the stage's dissolve)
 *    made the reveal open while the track was still moving — and the track
 *    the marker was crossing vanished from under it;
 *  · `chips`   — the resource waves are still leaving the tile.
 * Bounded (`CHIP_WAIT_MAX_MS` from the cause's last progress, under its
 * ceiling): a stalled phase must never strand a batch on the table.
 */
function waitForCause(): Promise<void> {
  // The phase list lives in the orchestrator (`colonyPayoutPending`) — the
  // layer asks the question, it does not re-state the ladder.
  // …AND THE PRESENTED CARD SCENE IS PART OF THE CAUSE: a reward that
  // lands on a card is read on that card (touchdown → read beat →
  // departure), and the payout's cards may not rise while it stands —
  // they used to lift at the chips' landing, over a card the player was
  // still reading, and the stage dissolved it from under its own reward.
  const busy = () => colonyPayoutPending() || colonyResolutionUi.cardSceneLive;
  // What the cause is DOING — its phase, the wave it narrates, the card it reads on: a change is the cause still
  // playing, and the budget restarts on it (bounded by the ceiling) — never counted from the claim (FLAKE ZERO Ф4).
  const progress = () => `${colonyTradeState.phase}|${colonyTradeState.beat}|${String(colonyResolutionUi.cardSceneLive)}`;
  return new Promise((done) => {
    if (!busy()) {
      done();
      return;
    }
    const started = flowClock().now();
    const budget = motionCeilingMs(CHIP_WAIT_MAX_MS);
    const hard = started + motionCeilingMs(CHIP_WAIT_CEILING_MS);
    let deadline = started + budget;
    let seen = progress();
    // The wait has to wait: a node of the wait graph, its net ending it said (`ceilingWait.ts`). A cover reset
    // drops the poll's timer — the node is abandoned with it (a killed handle of the cycle).
    const standing = (): string => `${colonyTradeState.colonyName} · phase ${colonyTradeState.phase} · beat ${colonyTradeState.beat || 'none'} · ` +
      `payout ${colonyPayoutPending() ? 'pending' : 'done'} · card scene ${colonyResolutionUi.cardSceneLive ? 'live' : 'quiet'}`;
    const wait = beginCeilingWait({id: 'colony-trade:cause', owner: 'ConsoleColonyTradeLayer', what: 'the end of the payout cause beats', maxMs: hard - started, detail: standing()});
    ctx.handles.push({kill: () => wait.end()});
    // ROWS OF THE LAYER's WAIT TABLE (the wall-poll worklist — `ceilingPollRatchet.spec`): it was a 90 ms look on a
    // deadline of its own. Each look waits on the kernel for the cause to end or take its next step (the trade's and
    // the resolution's states are reactive — a slow `polledMs` re-read for any term that is not), bounded by what is
    // left of the budget. A cover reset takes it back as it took the look's timer (`clearCovers`) — and, as then, the
    // cycle that reset it owns what follows.
    const taken = ref(false);
    ctx.timers.push(() => {
      taken.value = true;
    });
    const look = async (): Promise<void> => {
      for (;;) {
        const now = flowClock().now();
        const mark = progress();
        if (mark !== seen) {
          seen = mark;
          deadline = Math.min(hard, Math.max(deadline, now + budget));
        }
        if (!colonyTradeState.active || !busy() || now >= deadline) {
          if (!colonyTradeState.active) {
            wait.end();
          } else if (!busy()) {
            wait.met();
          } else {
            wait.update(standing());
            wait.ceiling(undefined, endedByBudget(budget, now - started, {deadline, hard}));
          }
          done();
          return;
        }
        const step = seen;
        const result = await flow.wait(until('the end of the payout cause beats — or their next step',
          () => taken.value || !colonyTradeState.active || !busy() || progress() !== step, {polledMs: CAUSE_REREAD_MS}),
        {bound: {ms: deadline - now, quiet: 'said by the ceiling line'}});
        if (taken.value || result.status === 'cancelled' || result.status === 'cycle') {
          wait.end();
          return;
        }
      }
    };
    void look();
  });
}
/** The slow re-read of the cause's terms, for one computed outside Vue (the old look's cadence). */
const CAUSE_REREAD_MS = 90;
/** The whole cover scene of ONE staged batch (multi or single card). */
async function runCoverScene(e: DrawnCardEntry): Promise<void> {
  // ⚠️ ONE RESOLUTION PLAYS SEVERAL SCENES, AND THE CONTEXT IS MODULE-WIDE.
  // A Pluto payout runs one cycle per colony, and every cycle used to
  // inherit the previous one's live GSAP handles and pending timers —
  // `clearScene` only ever ran on teardown (abort / transaction end). A
  // stale `setColonyTradeBeat('bonus')`, a stale `ascend` cue or a stale
  // cell pulse then fired INSIDE the next cycle, describing a wave that had
  // already been paid. Each scene starts from a clean context; the
  // transaction's own state (staged ids, phase) is untouched — and neither
  // is the MARKER's, which may legitimately be mid-advance right now.
  clearCovers();
  await waitForCause();
  if (!colonyTradeState.active || !isColonyTradeRevealStaged(e.id)) {
    return;
  }
  // EVERY PAYOUT RAISES ITS OWN LIFT-OFF CUE. A resolution pays in several
  // cycles (Pluto's cubes, one per colony), and a cue left standing from
  // the previous one would dissolve the stage the instant this batch's
  // zone opened — i.e. before a single card of it had moved, which is the
  // «dissolve at the claim» the whole cue exists to replace.
  clearColonyPayoutLiftOff();
  // THE SETTLEMENT TABLE's later places are dealt WITH the first payout — one cover per settlement off the
  // printed «БОНУС ВЛАДЕЛЬЦА» card, the later ones face-down (`tradeCoverPlan` § sealedPlaces).
  const sealedPlaces = settlementPlacesToDeal(colonyTradeState.colonyName);
  const plan = tradeCoverPlan(e.cards.length, e.tradeSegments, sealedPlaces);
  covers.value = plan.map((p) => p.sealedPlace !== undefined ?
    {name: '' as const, role: 'bonus' as const, sealedPlace: p.sealedPlace} :
    {name: e.cards[p.index].name, role: p.role});
  coverNonce.value++;
  proxyRefs.value = [];
  flipRefs.value = [];
  // Narrate the card waves on the tile's status line: the income covers
  // first, then — at the bonus wave's own launch time — the colony bonus.
  const firstIncome = plan.find((p) => p.role === 'income');
  const firstBonus = plan.find((p) => p.role === 'bonus');
  setColonyTradeBeat(firstIncome !== undefined ? 'income' : 'bonus');
  if (firstIncome !== undefined && firstBonus !== undefined) {
    ctx.timers.push(flow.after(motionMs(firstBonus.delayMs), 'the bonus wave\'s launch — its narration', () => setColonyTradeBeat('bonus')));
  }
  await nextTick();

  const name = colonyTradeState.colonyName;
  const tileSel = `[data-test="con-colony-${name}"]`;
  const key = cssEscape(name);
  // THE CARDS SEPARATE FROM THEIR PRINTED BACKS. The income covers lift
  // off the CARD-BACK GLYPH of the EFFECTIVE reward cell — the exact
  // number the player just read on the track — and the bonus cover off
  // the «БОНУС ВЛАДЕЛЬЦА» zone's own printed card. The planet is only
  // the ladder's deep fallback (a closed stage degrades to the tile):
  // «карты летят откуда-то из зоны планеты» was the reported wrongness.
  const incomeLadder = [
    `.con-colfocus [data-colony-card-cell="${key}"]`,
    `.con-colfocus [data-colony-card-source="${key}"]`,
    `${tileSel} [data-colony-trade-source]`,
    tileSel,
  ];
  const bonusLadder = [
    `.con-colfocus [data-colony-bonus-cell="${key}"]`,
    `.con-colfocus [data-colony-bonus-source="${key}"]`,
    `${tileSel} [data-colony-bonus-source]`,
    tileSel,
  ];
  const incomeRect = await stableRect(() => pickAnchor(incomeLadder));
  const bonusRect = await stableRect(() => pickAnchor(bonusLadder));
  // The SOURCE CELL answers each departure: a one-shot press as every
  // card separates — an ATTRIBUTE (`data-dealt`), self-clean: the cell is a v-for row of the track instrument whose
  // classes are bound, and a marker beat inside the 420 ms window rewrote its `className` whole (Vapor's non-root
  // class write — `.claude/rules/tests.md` law 19); a class written here was wiped mid-pulse.
  const pulseTargets = {
    income: pickAnchor(incomeLadder)?.closest<HTMLElement>('.con-colfocus__xcell') ?? null,
    bonus: pickAnchor(bonusLadder)?.closest<HTMLElement>('.con-colfocus__ownerbonus') ?? null,
  };
  const pulseAt = (role: 'income' | 'bonus', delayMs: number) => {
    const el = pulseTargets[role];
    if (el === null || colonyTradeState.reducedMotion) {
      return;
    }
    ctx.timers.push(flow.after(motionMs(delayMs), 'a cover\'s departure — its source cell answers', () => {
      el.setAttribute('data-dealt', '');
      // The cell is the stage's, not the layer's: its mark comes off even when the layer leaves first.
      ctx.timers.push(flow.guarantee(motionMs(420), 'the source cell\'s dealt pulse', () => el.removeAttribute('data-dealt')));
    }));
  };
  if (!colonyTradeState.active) {
    return;
  }
  if (incomeRect === undefined && bonusRect === undefined) {
    // No believable launch anchor (the colonies screen unmounted): hand
    // off honestly — the modal simply shows, no flight, never stranded.
    tradeLog('cover scene degraded — no tile anchor');
    degradeToInstant();
    return;
  }

  // A SINGLE-card batch flies to the CENTRE presentation pose ONLY on the
  // standalone/headless path (the fullscreen viewer lifts it from there).
  // An EMBEDDED reveal has a real slot for it — the centre detour landed
  // a huge card mid-screen and then released the real one in the slot,
  // which read as a teleport; the multi path below measures the one slot
  // and lands the cover pixel-perfect on it instead.
  const embeddedHost = typeof document !== 'undefined' &&
    document.querySelector('.con-reveal--embedded') !== null;
  if (drawnBatchGoesFullscreen(e.cards.length, embeddedHost)) {
    pulseAt(plan[0]?.role ?? 'income', plan[0]?.delayMs ?? 0);
    flySingle(e, plan[0], (plan[0]?.role === 'bonus' ? bonusRect : incomeRect) ?? incomeRect ?? bonusRect);
    return;
  }

  // Multi-card: the reveal is mounting VEILED — measure its real slots, as
  // ONE row and only once it stands still (see `waitForStandingSlots`).
  const keys = e.cards.map((c, i) => `${c.name}#${i}`);
  // …and every SEALED place the deal lays a face-down card in (its body — the very element that will turn over
  // in place when its turn comes). Measured with the row as ONE object, like the slots.
  const targets = await waitForStandingSlots(
    () => [
      ...keys.map((key) => document.querySelector<HTMLElement>(
        `.con-reveal [data-zoom-slot="${cssEscape(key)}"] :is(.card-container, .pcard)`)),
      ...sealedPlaces.map((place) => document.querySelector<HTMLElement>(
        `.con-reveal [data-settlement-body="${place}"]`)),
    ],
    colonyTradeState.reducedMotion ? 0 : motionCeilingMs(SLOTS_STANDING_WAIT_MS),
    motionCeilingMs(SLOTS_STANDING_CEILING_MS),
  );
  if (!colonyTradeState.active || !isColonyTradeRevealStaged(e.id)) {
    return;
  }
  if (targets === undefined) {
    tradeLog('cover scene degraded — unmeasurable reveal slots');
    degradeToInstant();
    return;
  }

  /*
   * EVERY CARD TURNS IN THE AIR — one flip language for the whole payout.
   *
   * The colony-bonus cover used to be delivered FACE DOWN so the «Бонус
   * колонии» zone could open it on the table. Two things were wrong with
   * that, and both were visible in one frame: the zone drew its own card
   * BACK from the moment it mounted, so while the cover was still airborne
   * there were TWO backs for one card (the flight had nothing left to
   * deliver); and the card that did land then played a SECOND, different
   * turn inside the zone while its neighbours had turned on the way. One
   * object, one turn, one grammar — the zone now receives an open card
   * exactly as the strip does.
   */
  let landed = 0;
  plan.forEach((p, i) => {
    const proxy = proxyRefs.value[i];
    const flip = flipRefs.value[i];
    const target = p.sealedPlace !== undefined ?
      targets[keys.length + sealedPlaces.indexOf(p.sealedPlace)] :
      targets[p.index];
    const from = (p.role === 'bonus' ? bonusRect : incomeRect) ?? incomeRect ?? bonusRect;
    if (proxy === null || proxy === undefined || flip === null || flip === undefined ||
        target === undefined || from === undefined) {
      landed++;
      return;
    }
    // The cell answers the FAN (the stack physically peeling off it) —
    // the departure happens off the fan seat, away from the cell.
    pulseAt(p.role, p.fanDelayMs);
    const scaleTo = Math.max(0.05, target.width / CARD_NATURAL_W);
    ctx.handles.push(runTradeCoverFlight({
      proxy, flip,
      index: i,
      from: from as RectLike,
      toRect: target as RectLike,
      naturalH: target.height / scaleTo,
      delayMs: p.delayMs,
      fanDelayMs: p.fanDelayMs,
      fanIndex: p.fanIndex,
      fanCount: p.fanCount,
      reduced: colonyTradeState.reducedMotion,
      // A sealed place's card is NOT known — it lies down as it flew, face-down, under its seal.
      sealed: p.sealedPlace !== undefined,
      onLanded: () => {
        landed++;
        if (landed >= plan.length) {
          frameAndHandoff(sealedPlaces);
        }
      },
    }));
  });
  // ── TWO CUES, ONE PHRASE ────────────────────────────────────────────
  // The scene under the flight lets go IN STEP WITH THE CARDS, and the
  // destination materializes later, under the landing flight.
  const first = plan[0];
  // The stage dissolves with the LAST wave's separation — every wave's
  // covers (the bonus included) must leave a still-lit source. Keyed to
  // the first cover, the bonus wave once launched out of a cell that had
  // been at opacity 0 for half a second: a card appearing out of empty
  // space, visibly not part of the deal that had just played.
  const liftAnchor = (() => {
    if (plan.length === 0) {
      return undefined;
    }
    const lastRole = plan[plan.length - 1].role;
    let i = plan.length - 1;
    while (i > 0 && plan[i - 1].role === lastRole) {
      i--;
    }
    return plan[i];
  })();
  if (first !== undefined && liftAnchor !== undefined && !colonyTradeState.reducedMotion) {
    // 1 · LIFT-OFF — the last wave's first cover separates and STARTS TO
    //     TURN. That is the moment the colony stage begins to evaporate:
    //     the interface dissolves WITH the rising, turning cards over the
    //     whole lift (the pose's own long transition carries it), instead
    //     of blinking out at some point of their travel. Releasing only
    //     deep into the travel is what read as «интерфейс исчезает слишком
    //     резко»: by then the eye has already followed the cards away, so
    //     the change arrives as a cut rather than as part of their
    //     departure.
    ctx.timers.push(flow.after(motionMs(liftAnchor.delayMs + Math.round(TRADE_COVER_LIFT_MS * TRADE_LIFTOFF_AT_F)), 'the covers\' lift-off cue', () => {
      if (colonyTradeState.active) {
        markColonyPayoutLiftOff();
      }
    }));
    // 2 · ASCEND — the first cover deep into its travel and almost grown:
    //     «Получены карты» materializes under it. One-shot, guarded — a
    //     fast scene that already reached 'frame' must not be pulled back.
    const ascendAtMs = first.delayMs + TRADE_COVER_LIFT_MS +
      Math.round((TRADE_COVER_FLIGHT_MS - TRADE_COVER_LIFT_MS) * 0.45);
    ctx.timers.push(flow.after(motionMs(ascendAtMs), 'the covers\' ascend cue', () => {
      if (colonyTradeState.cardScene === 'fly') {
        setColonyTradeCardScene('ascend');
      }
    }));
  } else if (first !== undefined) {
    markColonyPayoutLiftOff(); // reduced motion: the cue is immediate
  }
  if (plan.length === 0) {
    frameAndHandoff(sealedPlaces);
  }
}
/** Single-card batch: the cover flies to the centre presentation pose and
 *  the fullscreen viewer lifts it from there (physical zoom origin). */
function flySingle(e: DrawnCardEntry, plan: TradeCoverPlanEntry | undefined, from: DOMRect | undefined): void {
  const proxy = proxyRefs.value[0];
  const flip = flipRefs.value[0];
  if (proxy === null || proxy === undefined || flip === null || flip === undefined || from === undefined) {
    degradeToInstant();
    return;
  }
  const pose = presentationTarget(window.innerWidth, window.innerHeight, CARD_NATURAL_W, CARD_NATURAL_H);
  ctx.handles.push(runTradeCoverFlight({
    proxy, flip,
    index: 0,
    from: from as RectLike,
    toCentre: pose,
    naturalH: CARD_NATURAL_H,
    delayMs: plan?.delayMs ?? 0,
    fanDelayMs: plan?.fanDelayMs ?? 0,
    fanIndex: plan?.fanIndex ?? 0,
    fanCount: plan?.fanCount ?? 1,
    reduced: colonyTradeState.reducedMotion,
    onLanded: () => {
      if (!colonyTradeState.active || !isColonyTradeRevealStaged(e.id)) {
        return;
      }
      // The viewer takes over: it opens off THIS proxy (physical origin)
      // and the take belongs to it — the scene must release the input
      // gate promptly, never swallow the «A Взять» press.
      setColonyTradeCardScene('frame');
      markColonyTradeZoomReady();
      // A RELEASE: the trade's card scene goes back to rest (its input gate with it) — at the beat, or when the
      // layer leaves first; a cover reset disarms it, as it cleared the timer.
      ctx.timers.push(flow.guarantee(motionMs(320), 'the single cover handed to the viewer — the card scene rests', () => {
        covers.value = [];
        setColonyTradeCardScene('idle');
        // The card is delivered — this payout's lift-off cue is spent, the
        // same as on the multi path (a cue left standing would dissolve the
        // stage the instant the NEXT cycle's zone opened).
        clearColonyPayoutLiftOff();
      }));
    },
  }));
}
/** The frame materializes around the landed covers, then the real cards
 *  are released UNDER them and the proxies dissolve above. */
function frameAndHandoff(sealedPlaces: ReadonlyArray<number> = []): void {
  if (!colonyTradeState.active) {
    return;
  }
  setColonyTradeCardScene('frame');
  ctx.timers.push(flow.after(motionMs(TRADE_FRAME_MS), 'the frame around the landed covers — then the handoff', () => {
    if (!colonyTradeState.active) {
      return;
    }
    // The sealed places' cards now LIE on the table: their bodies are released under the landed covers in the
    // same beat as every real card (the hold drops with the handoff).
    noteSettlementDealt(sealedPlaces);
    setColonyTradeCardScene('handoff');
    ctx.handles.push(runTradeCoversHandoff({
      proxies: proxyEls(),
      reduced: colonyTradeState.reducedMotion,
      onDone: () => {
        covers.value = [];
        setColonyTradeCardScene('idle');
        // The cards are delivered: this payout's cue is spent. (The stage
        // stays yielded on its own latch + the live batch — the pose rides
        // the payout, never the cue.)
        clearColonyPayoutLiftOff();
      },
    }));
  }));
}
/** Honest degrade: unveil + release instantly, no flight, no teleport. */
function degradeToInstant(): void {
  // The sealed places LIE on the table all the same — nothing flew, but the table must not stand without them.
  noteSettlementDealt(settlementPlacesToDeal(colonyTradeState.colonyName));
  covers.value = [];
  setColonyTradeCardScene('idle');
  // Nothing flew — the stage's cue belongs to the flight, so it must not
  // survive one that never happened (the fallback is `outcomeContentIn`).
  clearColonyPayoutLiftOff();
}
// ── the white-marker glide — ONE mechanism, two legs ─────────────────
//    `advance` steps RIGHT before the reward is read (a trade-offset card
//    moved the track), `reset` steps LEFT at the end. The layer measures
//    and animates; only the finisher differs, and the state names which.
async function runTrackGlide(): Promise<void> {
  const advancing = colonyTradeState.glideKind === 'advance';
  const finish = () => advancing ? finishColonyTrackAdvance() : finishColonyTrackReset();
  const plan = colonyTradeGlidePlan();
  const name = colonyTradeState.colonyName;
  if (plan === undefined || name === '') {
    finish();
    return;
  }
  // The FOCUS STAGE's expanded track leads when the stage is up — the
  // white marker physically steps home along the BIG rail the player is
  // looking at; the overview tile's strip is the fallback. Both hosts
  // publish the anchor on a MARKER SEAT (a round chip the size of the
  // resting marker), so the proxy is sized and posed from the very box it
  // lands on instead of from a stretched flex cell — which is what made
  // the same code read as a crisp dot on the tile and a blob on the stage.
  const cellEl = (pos: number) => pickAnchor([
    `.con-colfocus [data-colony-track-cell="${cssEscape(`${name}#${pos}`)}"]`,
    `[data-test="con-colony-${name}"] [data-colony-track-cell="${cssEscape(`${name}#${pos}`)}"]`,
  ]);
  // The FINAL beat waits for a STANDING track — every cell of the path
  // (origin included) rendered, honestly visible and geometrically at
  // rest — instead of measuring once into a working area that is still
  // un-yielding or a stage that is still unfolding. Reduced motion takes
  // one honest look (there is no flight to protect, only a snap).
  const standing = await waitForStandingTrack(
    () => [cellEl(plan.from), ...plan.path.map((pos) => cellEl(pos))],
    colonyTradeState.reducedMotion ? 0 : motionCeilingMs(TRACK_STANDING_WAIT_MS),
    motionCeilingMs(TRACK_STANDING_CEILING_MS),
  );
  if (!colonyTradeState.active) {
    return;
  }
  if (standing === undefined) {
    // No visible track within the net (a parked workspace, a trackless
    // composition) — release the values honestly, fly nothing.
    tradeLog('track glide skipped — no standing visible track');
    finish();
    return;
  }
  const [fromRect, ...resolved] = standing;
  markerVisible.value = true;
  await nextTick();
  const markerNow = marker.value ?? undefined;
  if (markerNow === undefined) {
    markerVisible.value = false;
    finish();
    return;
  }
  const cellEls = plan.path.map((pos) => cellEl(pos));
  ctx.glideHandles.push(runColonyTrackGlide({
    marker: markerNow,
    fromRect: fromRect as RectLike,
    cells: resolved as ReadonlyArray<RectLike>,
    perCellMs: plan.perCellMs,
    reduced: colonyTradeState.reducedMotion,
    // The advance leg's net counts from HERE — the marker born on its cell — never from the request.
    onStart: advancing ? noteColonyTrackAdvanceGliding : undefined,
    onCellPassed: (i) => {
      // A light impulse on each passed cell — one-shot, self-cleaning, an ATTRIBUTE (`trackCellSweep.ts`: the cell's
      // classes are bound, and a re-render of them would wipe a class written here).
      const cell = cellEls[i];
      if (cell !== null && cell !== undefined) {
        sweepTrackCell(cell);
        ctx.glideTimers.push(flow.guarantee(motionMs(360), 'a passed track cell\'s sweep', () => unsweepTrackCell(cell)));
      }
    },
    onLanded: () => {
      // Release the frozen readouts UNDER the settled proxy (the real
      // marker paints on the landed cell), then dissolve the proxy over
      // it. Same handoff for both legs — only the finisher differs.
      finish();
      gsap.to(markerNow, {autoAlpha: 0, duration: motionMs(220) / 1000, ease: 'power1.out', onComplete: () => {
        markerVisible.value = false;
      }});
    },
  }));
}
function teardown(): void {
  clearScene();
  // An aborted deal still leaves the table whole (its sealed places stand, never invisible forever).
  noteSettlementDealt(settlementPlacesToDeal(colonyTradeState.colonyName));
  const els = proxyEls();
  if (els.length > 0) {
    gsap.set(els, {autoAlpha: 0});
  }
  covers.value = [];
  markerVisible.value = false;
  // The next payout raises its OWN lift-off cue — inheriting this one
  // would dissolve the stage before its first card had moved.
  clearColonyPayoutLiftOff();
}
// ── THE WAVE — every track at once, one tile after another (Unity Budget, RX29) ──
//    The SAME glide as the advance leg, run for every tile of the plan with its own
//    stagger: the layer measures every cell of every leg, waits for the WHOLE table to
//    stand (the colonies screen was just hosted — its entrance is still unfolding),
//    then lets each leg go at its own start. A leg with no cells (a track at its end)
//    charges and settles back; the surface names it. The last landing is READ for a
//    beat before the wave is declared over — the sitting takes the frame down then.
async function runTrackWave(): Promise<void> {
  const plan = colonyTrackWavePlan();
  if (plan === undefined || plan.legs.length === 0) {
    finishColonyTrackWave('no plan');
    return;
  }
  // WHERE the move plays: a LAW's wave on the hosted grid's tiles (never on a focus stage); a CHOSEN tile's
  // move (TR07) on the stage it was confirmed on first — its big instrument — the tile as the fallback.
  const onStage = colonyTrackWaveState.anchors === 'stage';
  const cellEl = (name: string, pos: number) => pickAnchor([
    ...(onStage ? [`.con-colfocus [data-colony-track-cell="${cssEscape(`${name}#${pos}`)}"]`] : []),
    `[data-test="con-colony-${name}"] [data-colony-track-cell="${cssEscape(`${name}#${pos}`)}"]`,
  ]);
  const legs = plan.legs;
  const alive = () => colonyTrackWaveState.active;
  const standing = await waitForStandingTrack(
    () => legs.flatMap((leg) => [cellEl(leg.colony, leg.from), ...leg.path.map((pos) => cellEl(leg.colony, pos))]),
    colonyTrackWaveState.reduced ? 0 : motionCeilingMs(TRACK_WAVE_STANDING_WAIT_MS),
    motionCeilingMs(TRACK_WAVE_STANDING_WAIT_MS),
    alive,
  );
  if (!alive()) {
    return;
  }
  if (standing === undefined) {
    // No visible table within the net (the frame left, a tile with no track) — release honestly, fly nothing.
    tradeLog('track wave skipped — no standing visible table');
    finishColonyTrackWave('no standing table');
    return;
  }
  waveNonce.value = colonyTrackWaveState.nonce;
  waveMarkerRefs.value = [];
  waveMarkers.value = legs.map((leg) => String(leg.colony));
  await nextTick();
  if (!alive()) {
    return;
  }
  const markers = waveMarkerRefs.value;
  if (markers.length < legs.length || markers.some((el) => el === null)) {
    finishColonyTrackWave('no markers');
    return;
  }
  let cursor = 0;
  let landed = 0;
  legs.forEach((leg, i) => {
    const fromRect = standing[cursor];
    const cells = standing.slice(cursor + 1, cursor + 1 + leg.path.length);
    cursor += 1 + leg.path.length;
    const cellEls = leg.path.map((pos) => cellEl(leg.colony, pos));
    const marker = markers[i] as HTMLElement;
    ctx.waveHandles.push(runColonyTrackGlide({
      marker,
      fromRect: fromRect as RectLike,
      cells: cells as ReadonlyArray<RectLike>,
      perCellMs: leg.perCellMs,
      pauseMs: leg.pauseMs,
      delayMs: leg.startAtMs,
      reduced: colonyTrackWaveState.reduced,
      onStart: () => noteColonyTrackWaveGliding(leg.colony, true),
      onCellPassed: (k) => {
        // THE TOUCH: the crossed cell lights up as passed and its income answers once (the surfaces read it).
        noteColonyTrackWaveTouched(leg.colony, leg.path[k]);
        // The passed cell's one impulse — the cell itself, and only it (the neighbours stand still). An ATTRIBUTE: the
        // touch above turns the cell `--passed` through its bound classes in this very task, and that flush rewrites
        // `className` whole — a class written here never reached a frame (`trackCellSweep.ts`).
        const cell = cellEls[k];
        if (cell !== null && cell !== undefined && !colonyTrackWaveState.reduced) {
          sweepTrackCell(cell);
          ctx.waveTimers.push(flow.guarantee(motionMs(360), 'a passed track cell\'s sweep (the wave)', () => unsweepTrackCell(cell)));
        }
      },
      onLanded: () => {
        // Release THIS tile's hold under the settled proxy (the real marker paints on the landed cell, the
        // trade cell morphs and glows), then dissolve the proxy over it.
        noteColonyTrackWaveLanded(leg.colony, leg.to, leg.path.length > 0);
        gsap.to(marker, {autoAlpha: 0, duration: motionMs(220) / 1000, ease: 'power1.out'});
        landed++;
        if (landed === legs.length) {
          // THE READ: the table is looked at for a beat before the scene is declared over. A GUARANTEED release of
          // the layer's scope, deliberately NOT one of the wave's killable handles: the wave's holds are let go at
          // the beat's end or when the layer leaves, whichever comes first (the raw `delayedCall` this replaces
          // was never killed either — its `kill` was pushed unbound). It ends only the wave it read.
          const read = colonyTrackWaveState.nonce;
          motionBeatGuarantee(motionMs(plan.readMs), 'the wave\'s table is read — then the wave is over', () => {
            if (colonyTrackWaveState.nonce === read) {
              finishColonyTrackWave('landed');
            }
          }, flow);
        }
      },
    }));
  });
}
function teardownWave(): void {
  clearWave();
  const els = waveMarkerRefs.value.filter((el): el is HTMLElement => el !== null);
  if (els.length > 0) {
    gsap.set(els, {autoAlpha: 0});
  }
  waveMarkers.value = [];
  waveMarkerRefs.value = [];
}

watch(() => revealToProcess.value, (e: DrawnCardEntry | undefined): void => {
  if (e !== undefined) {
    claimBatch(e);
  }
}, {flush: 'pre'});
watch(() => colonyTradeState.glideNonce, (): void => {
  void runTrackGlide();
});
// A LAW'S WAVE over every track (Unity Budget): the same mechanism, N markers, a stagger.
watch(() => colonyTrackWaveState.nonce, (): void => {
  void runTrackWave();
});
watch(() => colonyTrackWaveState.active, (active: boolean): void => {
  if (!active) {
    teardownWave();
  }
});
// The transaction unwound (abort / ceiling) — drop every actor at once.
watch(() => colonyTradeState.active, (active: boolean): void => {
  if (!active) {
    teardown();
  }
});

onMounted(() => {
  // The single-card fullscreen lifts THIS flown cover (a physical origin),
  // never a fresh copy over it.
  registerColonyTradeZoomOrigin(() => proxyEls()[0] ?? null);
});
onBeforeUnmount(() => {
  registerColonyTradeZoomOrigin(undefined);
  teardown();
  teardownWave();
});
</script>
