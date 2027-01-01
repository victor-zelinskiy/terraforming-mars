/*
 * CONSOLE COLONY BUILD — the animation TRANSACTION behind the premium
 * "the build bonus frees the slot, then my cube takes it" hero scene
 * (console-native only).
 *
 * The gate follows the established client-armed contract (tile-placement /
 * trade-fleet / patent-sale):
 *
 *   the colonies-screen Build confirm ARMS the transaction (armColonyBuild —
 *   console-only, BEFORE the POST). WaitingFor DETECTS it once per response
 *   (detectColonyBuild — VERIFIES the viewer's cube landed in the armed
 *   colony's next slot + CAPTURES the slot geometry while the glyph is still
 *   rendered), HOLDS the commit through the sequence (await runColonyBuild):
 *   the cube flies to a WAITING pose above the slot, the build bonus LEAVES
 *   the slot (a resource flies to the panel / a card lifts into the reveal
 *   space / an abstract glyph is vacated), and only once it has CLEARED the
 *   slot does the cube DESCEND into the exact centre. For a resource bonus the
 *   commit is held until the chip lands on the panel (patent-sale style), so
 *   the resource is credited exactly as the bonus arrives. Then it COMMITS
 *   (the real filled-cell cube paints pixel-identical UNDER the settled proxy),
 *   and endColonyBuild() performs the seamless one-frame handoff (+ absorbs the
 *   resting resource chip). abortColonyBuild() is wired into every error path +
 *   a safety timer.
 *
 * The cube is ONE physical object — the SAME premium 3D `PlayerCube` token the
 * main board uses, mounted at its FINAL size and never re-scaled in flight.
 * The landing is a physical contact beat (base-anchored micro-squash that
 * recovers to exactly 1, shadow spread, glow ignition, impact ring), and the
 * gate resolves only at FULL visual rest, so the proxy is pixel-identical to
 * the static in-cell cube at handoff. The cube and the bonus never occupy the
 * same area (the bonus clears the slot before the cube descends).
 *
 * Ownership map: phases/timings/spec-extraction/proof → colonyBuildModel (pure);
 * GSAP → colonyBuildDirector; the fixed stage → ConsoleColonyBuildLayer.vue.
 *
 * DESKTOP SAFETY: `armColonyBuild` is only ever called by the console shell.
 */

import {afterAnswer} from '@/client/console/session/pressState';
import {reactive, nextTick} from 'vue';
import {Color} from '@/common/Color';
import {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';
import {ViewModel} from '@/common/models/PlayerModel';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {motionMs} from '@/client/components/motion/motionTokens';
import {getColony} from '@/client/colonies/ClientColonyManifest';
import {getCard} from '@/client/cards/ClientCardManifest';
import {
  ColonyBuildPhase, BuildRect, BonusExitMode,
  buildRewardSpecs, buildBonusMode, verifyColonyBuild,
  CUBE_APPROACH_MS, BONUS_CLEAR_MS, CUBE_DESCENT_MS, CUBE_SETTLE_MS, REDUCED_MS, ARM_SAFETY_MS,
  CUBE_SLOT_F,
} from '@/client/console/colonyBuild/colonyBuildModel';
import {
  ColonyBuildStageEls, placeCubeProxy, playCubeApproach, playCubeDescent,
  disposeCubeProxy, killColonyBuildTweens,
} from '@/client/console/colonyBuild/colonyBuildDirector';
import {
  abortResourceTransfers, settleResourceTransfers,
  beginPanelRewardHold, releasePanelRewardHold, resetCardResourceLandings,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {ResourceTransferSpec, TransferPoint} from '@/client/console/resourceTransfer/resourceTransferModel';
import {armBoardCardBonus, abortBoardCardBonus} from '@/client/console/boardCardBonus/consoleBoardCardBonus';
import {createFlowRun} from '@/client/console/session/flowRun';
import {sessionState} from '@/client/console/session/consoleSession';
import {onPressUnlanded} from '@/client/console/transport/pressUnwind';
import {owedAnswer} from '@/client/console/session/owedAnswer';
import {runToldTransfers} from '@/client/console/resourceTransfer/toldTransfers';
import {placesSeen} from '@/client/console/resourceTransfer/placeSeen';
import {declareStory} from '@/client/console/story/storyBook';

/** What of this module is promised as a flight of tokens (FREEZE ZERO, stage 8): not flown, it is said — by whose it was. */
const COLONY_BUILD_BONUS_STORY = declareStory('token:colony-build-bonus', {
  says: 'the slot pays its builder: its bonus leaves the slot for the rail or the chosen card',
  witness: 'touchdown',
  measured: true,
});

export const colonyBuildState = reactive({
  /** TRUE from arm until finish/abort — the transaction lock. */
  active: false,
  phase: 'idle' as ColonyBuildPhase,
  nonce: 0,
  /** The colony being built (its slot is the landing anchor). */
  colonyName: '' as string,
  /** The slot the cube lands in (its build bonus is the one leaving). */
  slotIndex: 0,
  /** The builder's cube colour. */
  color: '' as Color | '',
  reducedMotion: false,
  /** How the slot's bonus leaves (resource chip / card cover / vacate). */
  mode: 'none' as BonusExitMode,
  /** The captured landing rect (the cube proxy IS this rect). */
  slotRect: undefined as BuildRect | undefined,
  /**
   * How much of `slotRect.h` the flying cube occupies. `1` when the anchor
   * declared a CUBE SEAT (the rect already IS the token's box — the only
   * shape that can guarantee "flies at the size it lands at"); the legacy
   * `CUBE_SLOT_F` fraction when it is a whole cell.
   */
  cubeFactor: CUBE_SLOT_F,
  /**
   * THE SCENE COULD NOT BE PLAYED AS A FLIGHT — the landing seat was not
   * measurable (or the stage layer was not there), so the cube simply stands
   * after the commit. Said out loud: the transaction's witness
   * (`ConsoleColonyBuildWitness`) publishes it as
   * `data-colony-build-degraded`, and a probe demands its absence. Sticky
   * until the next arm (a reduced-motion run is not a degrade — it is asked for).
   */
  degraded: false,
  /**
   * WHICH DOOR armed the build. `staged` — a card that builds by being played
   * (the play's one POST carries the tile as its addressed tail): that flow
   * does not end with the cube — the stage folds HOME and the grid stands as
   * a receipt (`receipt`, `homing`). `live` — every other build, ended by the
   * section's own completion exactly as before.
   */
  door: 'live' as ColonyBuildDoor,
  /** A STAGED build has landed: what the grid states while it stands as a receipt (no cursor, no verbs). */
  receipt: undefined as ColonyBuildReceipt | undefined,
  /** The shell's HOMING beat of a staged build — the stage folds home, the receipt is read (input: none). */
  homing: false,
});

export type ColonyBuildDoor = 'live' | 'staged';

/** What the grid states once a staged build's stage has folded home. */
export type ColonyBuildReceipt = {colony: string, slot: number};

/** One-shot claim per response (mirrors the sibling transactions). */
let claimed = false;
/**
 * THE BUILD'S RUN (architecture v2 — PLAN §10 · C4): from the arm (A, before the POST) to the build's end — landed,
 * refused, aborted, reset. `scene:colony-build#n` in the session. The run OWNS the arm's safety, the scene's safety and
 * the scene's still beats: they are taken back when it ends, on every path, and a newer arm ends the older run first —
 * a safety of a build that is over can never abort the next one. When the game screen leaves under it the run is
 * cancelled and the build is aborted (`orphaned`) — no `reset…()` row is what keeps it out of the next game.
 */
const run = createFlowRun('colony-build', {
  // THE FLAG IS THE RUN'S LIFE (`flowRun.ts`) — written nowhere else: it falls with the run, on every path.
  flag: (up) => {
    colonyBuildState.active = up;
  },
  orphaned: () => abortColonyBuild(),
});
let cancelArmSafety: () => void = () => {};
let cancelSceneSafety: () => void = () => {};
/** Resolves the WaitingFor commit gate (abort must always free it). */
const runResolve = owedAnswer('colony-build:gate', {orphaned: () => []});
/** The resource specs the leaving bonus carries (captured at detect). */
let pendingSpecs: ReadonlyArray<ResourceTransferSpec> = [];
/** The pre-collected host card of a CARD-resource placement bonus. */
let buildTargetCard: CardName | undefined;
/** The resource chip's flight (resolves when it RESTS on the panel — 'hold'). */
let bonusFlight: Promise<void> | undefined;
/** The REAL benefit glyph we blanked as the bonus left — restored on finish/abort. */
let heldGlyphEl: HTMLElement | undefined;

// ── stage registry (the layer plugs in) ─────────────────────────────────────

type ColonyBuildStageHandle = {els: () => ColonyBuildStageEls | undefined};
let stage: ColonyBuildStageHandle | undefined;

export function registerColonyBuildStage(handle: ColonyBuildStageHandle | undefined): () => void {
  stage = handle;
  return () => {
    if (stage === handle) {
      stage = undefined;
    }
  };
}

// ── predicates ──────────────────────────────────────────────────────────────

export function isColonyBuildActive(): boolean {
  return colonyBuildState.active;
}

/** TRUE while the scene owns the foreground (pad inert, surfaces held). */
export function colonyBuildHolding(): boolean {
  const p = colonyBuildState.phase;
  return colonyBuildState.active && p !== 'idle' && p !== 'armed' && p !== 'failed';
}

// THE CEILING ENDS THE WEDGE, NOT JUST THE COUNT: a build standing in its scene past the ceiling runs the flow's own
// ending — the post-commit handoff when the cube has landed and the commit gate is open, the abort otherwise.
registerAnimationHoldSupplier('colony-build', colonyBuildHolding, {expire: expireColonyBuild});

/**
 * THE OWNER'S RECOVERY for the `colony-build` hold. Keyed on the run standing NOW (a build that already ended is a
 * no-op): a cube that LANDED with the gate open (the commit applied or applying) takes `endColonyBuild` — the same
 * handoff the transport's post-commit tick runs, a staged build's receipt included; anything earlier is the scene
 * stalled mid-flight and takes `abortColonyBuild` — the gate opens, the commit paints the real cube. The truth
 * (the cube in the slot, the bonus credited) is the view's either way; only the story is cut.
 */
function expireColonyBuild(): void {
  if (!colonyBuildHolding()) {
    return;
  }
  console.warn(`[colony-build] scene (${colonyBuildState.phase}, ${colonyBuildState.colonyName}#${colonyBuildState.slotIndex}): outlived its ceiling — ended`);
  if (colonyBuildState.phase === 'landed' && !runResolve.armed) {
    void endColonyBuild();
  } else {
    abortColonyBuild();
  }
}

// ── the lifecycle ───────────────────────────────────────────────────────────

/** ARM (the colonies-screen Build confirm, BEFORE the POST). Sync `active`.
 *  `targetCard` = the host card the placement bonus was PRE-COLLECTED onto
 *  (Titan's floaters) — the chip then flies onto that exact card instead of
 *  the bonus arriving as a detached prompt after the cube. */
export function armColonyBuild(colonyName: string, slotIndex: number, color: Color, targetCard?: CardName, door: ColonyBuildDoor = 'live'): void {
  if (!pressArm.mayArm()) {
    return; // (a press while another is on its way: the funnel refuses it, so it arms — and overwrites — nothing)
  }
  run.begin(); // a run still standing ends here — its timers with it; the build is live from here (its flag)
  claimed = false;
  colonyBuildState.degraded = false;
  colonyBuildState.door = door;
  colonyBuildState.receipt = undefined;
  colonyBuildState.homing = false;
  buildTargetCard = targetCard;
  resetCardResourceLandings(); // this payout's own tally starts empty
  pendingSpecs = [];
  bonusFlight = undefined;
  restoreHeldGlyph();
  colonyBuildState.phase = 'armed';
  colonyBuildState.nonce++;
  colonyBuildState.colonyName = colonyName;
  colonyBuildState.slotIndex = slotIndex;
  colonyBuildState.color = color;
  colonyBuildState.mode = 'none';
  colonyBuildState.slotRect = undefined;
  colonyBuildState.cubeFactor = CUBE_SLOT_F;
  colonyBuildState.reducedMotion = consoleReducedMotionActive();
  pressArm.raise(); // (for THIS press — pressUnwind.ts)
  cancelArmSafety = afterAnswer(run, ARM_SAFETY_MS, 'the arm\'s safety (no answer claimed it)', () => abortColonyBuild());
}

/**
 * DETECT (WaitingFor commit path) — consume the arm exactly once. VERIFIES the
 * build + CAPTURES the slot geometry while the glyph is still on screen (it
 * vanishes once the slot is occupied). Undefined on desktop / a refused build.
 */
export function detectColonyBuild(prevView: ViewModel, newView: ViewModel): {colonyName: string} | undefined {
  if (!colonyBuildState.active || claimed) {
    return undefined;
  }
  claimed = true;
  cancelArmSafety();
  const color = newView.thisPlayer?.color;
  const proof = color === undefined ? undefined : verifyColonyBuild(
    prevView.game?.colonies ?? [], newView.game?.colonies ?? [], colonyBuildState.colonyName, color);
  if (proof === undefined) {
    abortColonyBuild();
    return undefined;
  }
  colonyBuildState.slotIndex = proof.slotIndex;
  const metadata = getColony(colonyBuildState.colonyName as ColonyName);
  pendingSpecs = buildRewardSpecs(metadata, proof.slotIndex, buildTargetCard, buildTargetCard === undefined ? undefined : getCard(buildTargetCard)?.resourceType);
  colonyBuildState.mode = buildBonusMode(metadata, proof.slotIndex, buildTargetCard);
  const landing = measureBuildSlot(colonyBuildState.colonyName, proof.slotIndex);
  colonyBuildState.slotRect = landing?.rect;
  colonyBuildState.cubeFactor = landing?.cubeFactor ?? CUBE_SLOT_F;
  return {colonyName: colonyBuildState.colonyName};
}

/**
 * RUN (WaitingFor await) — the full sequence, holding the commit throughout:
 * the cube flies to the waiting pose, the bonus LEAVES the slot, and (once it
 * has cleared) the cube DESCENDS into the centre. For a resource bonus the
 * gate additionally holds until the chip RESTS on the panel. Resolves once the
 * cube is seated (+ the bonus has landed); the caller commits right after.
 * NEVER rejects — every failure degrades and the gate can never hang.
 */
export function runColonyBuild(): Promise<void> {
  return new Promise<void>((resolve) => {
    runResolve.arm(resolve);
    // rAF stall — force the gate open, degrade gracefully.
    cancelSceneSafety = run.guarantee(motionMs(CUBE_APPROACH_MS + BONUS_CLEAR_MS + CUBE_DESCENT_MS + CUBE_SETTLE_MS) + 4000,
      'the scene\'s safety (the commit gate)', () => freeRunGate());
    void executeBuild().finally(() => freeRunGate());
  });
}

async function executeBuild(): Promise<void> {
  if (!colonyBuildState.active) {
    return;
  }
  const slot = colonyBuildState.slotRect;
  if (colonyBuildState.reducedMotion || slot === undefined || typeof document === 'undefined') {
    // Reduced / unmeasurable: no cube animation, but the bonus still leaves +
    // credits (the chip self-degrades to an instant release under reduced).
    // An UNMEASURABLE seat names itself — it used to be silent.
    if (!colonyBuildState.reducedMotion) {
      confessDegrade('no measurable seat');
    }
    startBonusExit();
    colonyBuildState.phase = 'landed';
    await run.sleep(colonyBuildState.reducedMotion ? REDUCED_MS : 60);
    await settleBonusFlight();
    return;
  }
  await nextTick(); // the layer mounts the cube proxy
  if (!colonyBuildState.active) {
    return;
  }
  const els = stage?.els();
  if (els === undefined || !placeCubeProxy(els, {slot})) {
    confessDegrade('no stage for the cube');
    startBonusExit();
    colonyBuildState.phase = 'landed';
    await run.sleep(60);
    await settleBonusFlight();
    return;
  }
  // 1) The cube flies in to the WAITING pose above the slot (final size).
  colonyBuildState.phase = 'waiting';
  await playCubeApproach(els, {slot, ms: motionMs(CUBE_APPROACH_MS)});
  if (!colonyBuildState.active) {
    return;
  }
  // 2) The cube is waiting — NOW the bonus lifts out and leaves the slot (for a card that is seen: it surfaces with the press).
  await placesSeen(pendingSpecs, run);
  if (!colonyBuildState.active) {
    return;
  }
  startBonusExit();
  // 3) Wait for the bonus to CLEAR the slot bounds before the cube may descend
  //    (their flights may overlap, but never in the same area).
  await run.sleep(motionMs(BONUS_CLEAR_MS));
  if (!colonyBuildState.active) {
    return;
  }
  // 4) The cube drops into the vacated slot centre — gravity fall + the
  //    physical contact beat — and comes to FULL rest before the gate opens.
  colonyBuildState.phase = 'descending';
  await playCubeDescent(els, {dropMs: motionMs(CUBE_DESCENT_MS), settleMs: motionMs(CUBE_SETTLE_MS)});
  if (!colonyBuildState.active) {
    return;
  }
  // 5) Land the commit on a bonus that has already reached the panel (resource).
  await settleBonusFlight();
  colonyBuildState.phase = 'landed';
}

/**
 * Start the bonus LEAVING the slot (called once the cube is waiting):
 *  - resource → blank the real glyph as the chip is born + fly it to the panel
 *    ('hold' — it rests there; the gated commit credits it, settle absorbs it);
 *  - card → lift the card cover off the slot glyph (board-card-bonus);
 *  - none → simply vacate the abstract glyph as the cube takes the cell.
 */
function startBonusExit(): void {
  const mode = colonyBuildState.mode;
  const slot = colonyBuildState.slotRect;
  if (mode === 'card') {
    armBoardCardBonus({kind: 'colony-cell', colonyName: colonyBuildState.colonyName, slotIndex: colonyBuildState.slotIndex}, 'answer');
    return;
  }
  blankSlotGlyph(); // 1:1 takeover / vacate — the glyph is gone before the cube arrives
  if (mode === 'resource' && slot !== undefined && pendingSpecs.length > 0) {
    const from: TransferPoint = {x: slot.x + slot.w / 2, y: slot.y + slot.h / 2};
    // A CARD-resource bonus lands ON THE CHOSEN CARD and is absorbed there
    // ('auto'), releasing its own panel hold at the touchdown — the card's
    // counter ticks on contact. A rail resource keeps the gated 'hold': it
    // RESTS on the panel until the commit credits it.
    const onCard = pendingSpecs.some((s) => s.channel === 'card-resource');
    bonusFlight = runToldTransfers(COLONY_BUILD_BONUS_STORY, colonyBuildState.colonyName, {
      specs: pendingSpecs,
      source: {point: from},
      arrival: onCard ? 'auto' : 'hold',
      ...(onCard ? {onArrive: releasePanelRewardHold} : {}),
    });
  }
}

/** Wait for the resource chip to land on the panel (resolves at once otherwise). */
async function settleBonusFlight(): Promise<void> {
  const flight = bonusFlight;
  if (flight !== undefined) {
    await flight;
  }
}

/**
 * A RAIL resource credits via the gated commit ('hold' arrival) — nothing to
 * seed. A CARD resource is different: it flies 'auto' onto the chosen card, so
 * its number must stay hidden until the chip touches down, exactly like every
 * other card-resource payout. Seeded HERE because this runs in the same
 * synchronous block as the view commit (the framework's phantom-chip contract).
 */
export function seedColonyBuildRewardHold(): void {
  const held = pendingSpecs.filter((s) => s.channel === 'card-resource');
  if (held.length > 0) {
    beginPanelRewardHold(held);
  }
}

/**
 * END (next tick, after the view committed) — the real filled-cell cube just
 * painted pixel-identical UNDER the settled proxy, so remove the proxy in one
 * frame (seamless) and, for a resource bonus, absorb the resting chip into the
 * panel row (its delta chip fired on the commit). A card cover continues under
 * board-card-bonus's own lifecycle.
 */
export async function endColonyBuild(): Promise<void> {
  if (!colonyBuildState.active) {
    return;
  }
  const nonce = colonyBuildState.nonce;
  const els = stage?.els();
  if (els !== undefined) {
    disposeCubeProxy(els);
  }
  if (colonyBuildState.mode === 'resource') {
    await settleResourceTransfers();
  }
  // A settle that outlived its run (the ceiling's recovery ended it, a newer build armed) never finishes another run.
  if (!colonyBuildState.active || colonyBuildState.nonce !== nonce) {
    return;
  }
  finish();
}

/** ABORT — refused build, network failure, safety timer, unmount. */
export function abortColonyBuild(): void {
  if (!colonyBuildState.active && !runResolve.armed) {
    return;
  }
  try {
    clearTimers();
    const els = stage?.els();
    if (els !== undefined) {
      killColonyBuildTweens(els);
    }
    abortResourceTransfers();
    releaseOwnHolds(); // ⚠️ OUR specs only — a global clear would drop a sibling scene's
    restoreHeldGlyph();
    buildTargetCard = undefined;
    if (colonyBuildState.mode === 'card') {
      abortBoardCardBonus('return'); // the card never came — recall the cover
    }
    pendingSpecs = [];
    bonusFlight = undefined;
  } finally {
    // (Whatever the teardown above threw, the build is over: its run ends — the flag with it — and the commit's gate
    // opens. A build that stayed «active» behind a thrown recall held the view's commit for good.)
    run.end({how: 'cancelled', reason: 'the build was aborted'});
    colonyBuildState.phase = 'failed';
    freeRunGate();
  }
  void nextTick(() => {
    if (colonyBuildState.phase === 'failed') {
      resetTransient();
    }
  });
}

function finish(): void {
  clearTimers();
  releaseOwnHolds(); // belt-and-braces: our seeded amounts are always released
  restoreHeldGlyph();
  buildTargetCard = undefined;
  pendingSpecs = [];
  bonusFlight = undefined;
  // A STAGED build's flow goes on past the cube: the grid will state the result (see `door`).
  if (colonyBuildState.door === 'staged' && colonyBuildState.colonyName !== '') {
    colonyBuildState.receipt = {colony: colonyBuildState.colonyName, slot: colonyBuildState.slotIndex};
  }
  run.end();
  colonyBuildState.phase = 'done';
  void nextTick(() => {
    if (colonyBuildState.phase === 'done') {
      resetTransient();
    }
  });
}

/** The shell's HOMING beat of a staged build (see `colonyBuildState.homing`). */
export function setColonyBuildHoming(on: boolean): void {
  colonyBuildState.homing = on;
}

/** The staged build's flow is over (or was never played): the receipt and the homing beat go. Idempotent. */
export function clearColonyBuildReceipt(): void {
  colonyBuildState.receipt = undefined;
  colonyBuildState.homing = false;
  colonyBuildState.door = 'live';
}

/**
 * A STAGED build of the player's own is ANSWERED (on the wire, playing,
 * homing, or standing as its receipt): the door's prompt has outlived its
 * answer — no tile is offered, refused or projected any more.
 */
export function colonyBuildAnswered(): boolean {
  return colonyBuildState.door === 'staged' &&
    (colonyBuildState.active || colonyBuildState.receipt !== undefined || colonyBuildState.homing);
}

/** Full reset (tests / game-switch boundary). */
export function resetColonyBuild(): void {
  clearTimers();
  colonyBuildState.degraded = false;
  colonyBuildState.receipt = undefined;
  colonyBuildState.homing = false;
  colonyBuildState.door = 'live';
  const els = stage?.els();
  if (els !== undefined) {
    killColonyBuildTweens(els);
  }
  abortResourceTransfers();
  releaseOwnHolds();
  restoreHeldGlyph();
  buildTargetCard = undefined;
  pendingSpecs = [];
  bonusFlight = undefined;
  claimed = false;
  runResolve.drop();
  run.end({how: 'cancelled', reason: 'reset'});
  resetTransient();
}

// ── internals ───────────────────────────────────────────────────────────────

/**
 * Release the panel hold THIS transaction seeded — and nothing else.
 *
 * ⚠️ Never `clearPanelRewardHold()`: it drops every hold on the board,
 * including a sibling scene's (the trade's waves run on the same rail), which
 * makes another flow's numbers jump ahead of its own chips.
 */
function releaseOwnHolds(): void {
  for (const spec of pendingSpecs) {
    if (spec.channel === 'card-resource') {
      releasePanelRewardHold(spec);
    }
  }
}

/** The flight could not be played — said once, by name (never a silent «the cube just stands»). */
function confessDegrade(why: string): void {
  colonyBuildState.degraded = true;
  console.warn(`[colony-build] degraded: ${why} (${colonyBuildState.colonyName}#${colonyBuildState.slotIndex})`);
}

function resetTransient(): void {
  colonyBuildState.phase = 'idle';
  colonyBuildState.colonyName = '';
  colonyBuildState.slotIndex = 0;
  colonyBuildState.color = '';
  colonyBuildState.mode = 'none';
  colonyBuildState.slotRect = undefined;
  colonyBuildState.cubeFactor = CUBE_SLOT_F;
}

function escapeName(name: string): string {
  return typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ?
    CSS.escape(name) : name.replace(/"/g, '\\"');
}

/**
 * The build slot CANDIDATES, best first — the FOCUS STAGE's berth leads when
 * the stage is up (the build resolves on the stage: the cube physically lands
 * in the destination the player just confirmed at); the overview tile's
 * compact slot is the fallback.
 *
 * ⚠️ A LADDER, NOT A `??` CHAIN. `??` only falls through on a MISSING element,
 * so a stage anchor that exists but has collapsed (a fold in flight, a parked
 * host) POISONED the lookup: the still-visible overview slot was never tried
 * and the cube simply never flew. Every candidate is measured; the first one
 * with a real box wins.
 */
function buildSlotEls(colonyName: string, slotIndex: number): Array<HTMLElement> {
  if (typeof document === 'undefined') {
    return [];
  }
  const key = escapeName(colonyName + '#' + slotIndex);
  const out: Array<HTMLElement> = [];
  for (const sel of [`.con-colfocus [data-colony-build-slot="${key}"]`, `[data-colony-build-slot="${key}"]`]) {
    document.querySelectorAll<HTMLElement>(sel).forEach((el) => {
      if (!out.includes(el)) {
        out.push(el);
      }
    });
  }
  return out;
}

/**
 * The live landing geometry (post fit/zoom).
 *
 * THE CUBE SEAT IS THE CONTRACT. An anchor that declares `data-colony-build-seat`
 * IS the seated token's own box, so the flying proxy is `rect.h × 1` — it is
 * born at the exact size it will rest at, and it centres where the real cube
 * centres. Without it the proxy fell back to `slotHeight × CUBE_SLOT_F`, a
 * fraction calibrated for the overview tile's 46 px cell — on the focus
 * stage's 4.6rem berth that produced a 64 px cube flying into a 24 px seat
 * (2.67×, a visible pop at the handoff), and it also centred on the berth
 * RECT rather than on the cube, so the landing sat ~9 px low under the berth's
 * name label.
 */
function measureBuildSlot(colonyName: string, slotIndex: number): {rect: BuildRect, cubeFactor: number} | undefined {
  for (const el of buildSlotEls(colonyName, slotIndex)) {
    const seat = el.hasAttribute('data-colony-build-seat') ?
      el :
      el.querySelector<HTMLElement>('[data-colony-build-seat]');
    const target = seat ?? el;
    const r = target.getBoundingClientRect();
    if (r.width > 3 && r.height > 3) {
      return {
        rect: {x: r.left, y: r.top, w: r.width, h: r.height},
        cubeFactor: seat === null ? CUBE_SLOT_F : 1,
      };
    }
  }
  return undefined;
}

/** Blank the REAL benefit glyph as the bonus leaves (the `con-deal-hold` swap
 *  discipline) — the slot is empty before the cube descends into it. */
function blankSlotGlyph(): void {
  for (const slot of buildSlotEls(colonyBuildState.colonyName, colonyBuildState.slotIndex)) {
    const el = slot.querySelector<HTMLElement>('.benefit-glyph');
    // The VISIBLE host's glyph is the one that must vacate — an offscreen
    // twin's would be a no-op that costs the beat its meaning.
    if (el !== null && el.getBoundingClientRect().width > 2) {
      heldGlyphEl = el;
      el.classList.add('con-deal-hold');
      return;
    }
  }
}

function restoreHeldGlyph(): void {
  heldGlyphEl?.classList.remove('con-deal-hold');
  heldGlyphEl = undefined;
}

function freeRunGate(): void {
  cancelSceneSafety();
  const r = runResolve.take();
  r?.();
}

function clearTimers(): void {
  cancelArmSafety();
  cancelSceneSafety();
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
sessionState('colony-build', abortColonyBuild, 620);

// A PRESS THAT DID NOT LAND (refused, lost): what this module armed for it unwinds — declared here, run by the
// transport's ordered pass (architecture v2 — PLAN §5 · L1; the number is its place — `unwindUnlandedPress`).
// The colony-build hero: no cube drops, no bonus is collected.
const pressArm = onPressUnlanded('colony-build', abortColonyBuild, 200);
