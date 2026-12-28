/*
 * @console-shared LIVE — console native stands on this file.
 *
 * ACTION COMMIT — the ONE universal activation beat of a card action
 * (docs/CONSOLE_BLUE_ACTION_PARITY.md, iteration 19; NORTH STAR:
 * docs/claude/console/workspace-band.md § ACTION COMMIT).
 *
 * Between «A Подтвердить» and the result there is a short, systemic moment:
 * the button presses, the SOURCE CARD mechanically fixes the activation, an
 * impulse runs through the SELECTED action graphic and lands on its result
 * icon, and only then the result animation takes over. The commit never
 * depicts the result — it fixes the boundary «настраивал → активировал».
 *
 * This module owns the unit-testable half: the commit lifecycle state (the
 * min-beat gate a fast server must not cut short, the abort a rejected submit
 * must release) and the PLAN — the normalized visual description of the
 * result the shell's handoff consumes (reward specs + per-icon origin points
 * CACHED AT SUBMIT TIME, so the reward wave never depends on the workspace
 * still being mounted when the answer lands). The DOM/GSAP half lives in
 * consoleActionCommitMotion.ts; game logic stays in the existing systems.
 */
import {reactive} from 'vue';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {createFlowRun} from '@/client/console/session/flowRun';
import {motionBeatGuarantee} from '@/client/console/session/sessionWaits';
import {beginCeilingWait} from '@/client/console/waitGraph/ceilingWait';
import type {FlowScope} from '@/client/console/kernel/flowScope';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {CardName} from '@/common/cards/CardName';
import {ActionEffect, ActionPreviewBranch, ActionPreviewStep} from '@/common/models/ActionPreviewModel';
import {
  TEMPERATURE_BONUS_FOR_HEAT_1, TEMPERATURE_BONUS_FOR_HEAT_2, TEMPERATURE_BONUS_FOR_PLANT, VENUS_LEVEL_FOR_AMAZONIS_TR_BONUS, VENUS_LEVEL_FOR_TR_BONUS,
} from '@/common/constants';
import {OrOptionsModel} from '@/common/models/PlayerInputModel';
import {Payment} from '@/common/inputs/Payment';
import {CARD_FOR_SPENDABLE_RESOURCE, SPENDABLE_CARD_RESOURCES, SpendableCardResource} from '@/common/inputs/Spendable';
import {getCard} from '@/client/cards/ClientCardManifest';
import {
  RATING_RAIL_KEY, ResourceTransferSpec, TransferEnd, TransferEndLike, TransferPoint, TransferRect, cardResourceKey, extractPlayRewards, isStandardResource, mergeTransferSpecs,
  divertedStep, pickedCardOf, railRewardSpecs, railRowKey,
} from '@/client/console/resourceTransfer/resourceTransferModel';
import type {RailAnswerCause, RailReward} from '@/client/console/resourceTransfer/railReward';
import {onPressUnlanded} from '@/client/console/transport/pressUnwind';

/**
 * The RESULT CATEGORY the commit hands off to. One systemic commit language;
 * only the handoff differs:
 *  - `deck-check` / `draw` — the impulse ends on the card-draw icon and the
 *    HUD deck answers; the existing physical draw beat follows.
 *  - `resources` — the reward wave (resource-transfer framework) materializes
 *    chips FROM the action graphic's own icons into the rail rows.
 *  - `tile` — the impulse ends on the tile icon; the board takes priority
 *    through the existing placement flow.
 *  - `global` — the impulse ends on the parameter icon; the existing HUD /
 *    scale animations carry the change.
 *  - `rating` — a DIRECT TR of the branch (no tile, no scale ahead of it to
 *    own it): the impulse ends on the printed TR icon and the handoff flies a
 *    token from that icon to the rail's rating cell (`ActionCommitPlan.rail` —
 *    «a gain is a reward», never a number that changed).
 *  - `generic` — the mechanical commit alone (no addressable large result).
 */
export type ActionCommitKind = 'deck-check' | 'draw' | 'resources' | 'tile' | 'global' | 'rating' | 'generic';

/**
 * THE RAIL HALF of a commit — what the branch pays that is HELD on the rail
 * through `railReward.ts` (seeded in the transport's apply block against the
 * diff of the two views, flown by the shell at the handoff): a direct TR, and
 * the moves on the card's own capsule when the printed row is a TIMELINE
 * (`capsuleTimeline`). Built pure (`commitRailPlan`), measured at submit.
 */
export type ActionCommitRail = {
  /** The owner key of the rail reward (`railReward.ts`). */
  key: string;
  /** The promise checked against the views: the cause in the printed order, the table's answer, the branch's other moves. */
  reward: RailReward;
  /**
   * The cause in LINKS — indices into `reward.cause` flown together; link k + 1
   * starts on link k's TOUCHDOWN (TR28: «[fighter] , −2 [fighter] : [TR]» — the
   * fighter lands, then two leave, then the TR is born). One link is the plain
   * case (UNMI: the TR alone).
   */
  links: ReadonlyArray<ReadonlyArray<number>>;
  /** The card is a TARGET or a SOURCE of some link: the workspace stands until the last link is born. */
  holdsSurface: boolean;
  /**
   * Origins aligned with `reward.cause` — the printed icon each token is born on, as an OBJECT re-measured at the
   * token's birth (T06; a bare point only where no icon element exists). For a SPEND (a loss taken off a card —
   * `spendLinks`) it is the end the token is ABSORBED at: the selected variant's printed result icon, where the result
   * is then born.
   */
  origins: ReadonlyArray<TransferEndLike | undefined>;
  /** The printed icon's box a later link is born under (the TR — TR28; the variant's result — a spend) — its ring marks that birth. */
  ring?: TransferRect;
  /**
   * THE SPENDS — indices into `reward.cause` of the losses a branch takes off a card BEFORE its result
   * (`spendLinkSpecs`: Nitrite's «−3 here», TR29's fighter from a CHOSEN card): each is its own link, born on its
   * source's on-screen capsule (the hero's, a source row's miniature) and absorbed at the result icon.
   */
  spendLinks?: ReadonlyArray<number>;
  /** The cards whose CAPSULE the half holds (a link's source or target standing on the surface) — they read `heldCardCapsule`. */
  capsules?: ReadonlyArray<CardName>;
};

/**
 * The normalized handoff plan, built at submit time. `origins` aligns to
 * `specs` by index (the resource-transfer contract): each reward chip is born
 * at ITS OWN icon inside the action graphic — the icon ELEMENT, re-measured at
 * the chip's birth (T06 «оба конца живые»: the press's points described a pose
 * the composer may have left by the time the answer lands). `source` is the
 * card-level fallback (the hero's spawn band) for a spec whose icon could not be
 * resolved; `sourcePoint` the same measured once (a caller with no element).
 */
export type ActionCommitPlan = {
  /** The action's source KEY — a card's name, or a political source's key (`ActionCommitSource`). */
  sourceCard: string;
  kind: ActionCommitKind;
  specs: ReadonlyArray<ResourceTransferSpec>;
  origins: ReadonlyArray<TransferEndLike | undefined>;
  source?: TransferEnd;
  sourcePoint?: TransferPoint;
  /** The rail half (a direct TR, a capsule timeline) — held through `railReward`, never by the shell's own hold. */
  rail?: ActionCommitRail;
};

/**
 * The commit lifecycle. `active`/`settled` mirror the draw beat's
 * answerIn/beatDone shape (consoleWorkspaceOutcome): the beat owes its
 * minimum time from the CONFIRM, so a fast server answer cannot cut it —
 * the shell holds the dismiss while `actionCommitHolding()`.
 */
export const actionCommitState = reactive({
  /** Armed at submit; released by settle/abort/reset. */
  active: false,
  /** The visual beat has played out (or reduced-motion resolved it). */
  settled: true,
  /**
   * Bumped when a submitted action is REJECTED (server error) — the composer
   * watches this to drop its `submitting` lock and return to the editable
   * state (the premium rollback: nothing stays falsely activated).
   */
  abortNonce: 0,
  /** The pending handoff plan (consumed once by the shell's resolution). */
  plan: undefined as ActionCommitPlan | undefined,
});

/**
 * Backstop only: the settle must never gate the flow forever if the motion
 * episode dies without its callback (a torn-down stage, a stalled timeline in
 * a backgrounded tab). Deliberately short — the healthy beat settles ≈0.7 s,
 * so anything past ~1.4 s is already a failure, and failing fast turns a
 * broken beat into a slightly abrupt one instead of a hang.
 */
const SETTLE_SAFETY_MS = 1400;
/**
 * …AND IT RUNS ON THE MOTION'S OWN CLOCK (FLAKE ZERO · class N — animations.md § A MOTION IS RIGHT ON A SLOW FRAME,
 * law 1). Counted on the wall clock from the submit, the backstop fired while the ≈0.7 s GSAP episode was still
 * sweeping its row whenever GSAP's clock fell behind the wall's (the answer's own long task — the view applied at 4K
 * — is booked as 33 ms by `lagSmoothing`): the dismiss gate opened and the workspace folded, or the vote's price left
 * (PL-100), before the impulse had landed. On GSAP's clock the episode's own `onComplete` always comes first while
 * frames run; this wall-clock CEILING is the net for a clock that does not run at all (a backgrounded tab) — never
 * motion-scaled down.
 */
const COMMIT_BEAT_CEILING_MS = 5000;

/**
 * A backstop of the commit's beat: released once — at `ms` of GSAP time, at the wall-clock ceiling, or when `owner`
 * ends, whichever comes first. Returns the disarm.
 */
function commitBeatBackstop(ms: number, what: string, release: () => void, owner: FlowScope): () => void {
  let owed = true;
  let disarmMotion: () => void = () => {};
  let disarmWall: () => void = () => {};
  const fire = (): void => {
    if (!owed) {
      return;
    }
    owed = false;
    disarmMotion();
    disarmWall();
    release();
  };
  disarmMotion = motionBeatGuarantee(ms, what, fire, owner);
  disarmWall = owner.guarantee(motionCeilingMs(ms) + COMMIT_BEAT_CEILING_MS, `${what} — its ceiling`, fire);
  return () => {
    owed = false;
    disarmMotion();
    disarmWall();
  };
}

/**
 * THE COMMIT'S RUN (architecture v2 — PLAN §10 · C4): `scene:action-commit#n` in the flow tree, from the arm at the
 * submit to the release (the fold, a hosted claim, a refusal, a reset). The settle's backstop OPENS THE DISMISS GATE,
 * so it is a guaranteed release of the run — at its time, or when the run ends. When the game screen leaves under it
 * the commit is released (`orphaned`): no rail row stays held for a flight nobody will fly.
 */
const run = createFlowRun('action-commit', {
  // THE FLAG IS THE RUN'S LIFE (`flowRun.ts`) — written nowhere else: it falls with the run, on every path.
  flag: (up) => {
    actionCommitState.active = up;
  },
  orphaned: () => releaseActionCommit('the game screen left'),
});
let disarmSettle: (settled: boolean) => void = () => {};

function clearSettleTimer(settled = false): void {
  disarmSettle(settled);
  disarmSettle = () => {};
}

/** Arm the commit at submit (synchronous — before the response can land). */
export function armActionCommit(plan: ActionCommitPlan): void {
  if (!pressArm.mayArm()) {
    return; // (a press while another is on its way: the funnel refuses it, so it arms — and overwrites — nothing)
  }
  // (The previous commit's settle is disarmed BEFORE its run ends — a guarantee comes due at its run's end; the new
  // run then begins where the commit goes live, its flag with it.)
  clearSettleTimer();
  run.begin(plan.sourceCard);
  pressArm.raise(); // (for THIS press — pressUnwind.ts)
  actionCommitState.settled = false;
  actionCommitState.plan = plan;
  // THE MINIMUM BEAT IS A FLIGHT, AND SAYS SO: from the arm to its settle the source card's impulse is playing — a GSAP
  // episode of ≈0.7 s the frame's beat stands for. Its backstop is a timer, and a timer is not a flight: the BEAT
  // track, the first day it could hear «quiet» (2026-11-23), read `card-actions:executing` with NOTHING in flight
  // under it for the whole episode of an action that moves no rail row. A node of the wait graph while it is owed —
  // met by the settle (the motion's own end, or the backstop), ended silently when the commit is released first.
  const beat = beginCeilingWait({
    id: 'action-commit:settle', owner: 'actionCommit', what: 'the minimum beat of the commit settled',
    maxMs: motionCeilingMs(SETTLE_SAFETY_MS) + COMMIT_BEAT_CEILING_MS, detail: plan.sourceCard,
  });
  const disarmBackstop = commitBeatBackstop(SETTLE_SAFETY_MS, 'the commit\'s minimum beat (the dismiss gate)', () => markActionCommitSettled(),
    run.scope ?? consoleSessionScope());
  disarmSettle = (settled) => {
    disarmBackstop();
    if (settled) {
      beat.met();
    } else {
      beat.end();
    }
  };
}

/** The visual beat finished (the motion's own completion, or the backstop). */
export function markActionCommitSettled(): void {
  clearSettleTimer(true);
  actionCommitState.settled = true;
}

/**
 * THE COMMIT'S OWN RUN while it stands (`scene:action-commit#n`) — the OWNER of what waits on the commit's behalf after
 * its answer (the reward wave's departure, the fold that releases it): ended by the commit's every ending — its fold, a
 * hosted claim, a refusal, a reset, a commit armed over it, the game screen leaving — and with it every such wait.
 * `undefined` at rest.
 */
export function actionCommitScope(): FlowScope | undefined {
  return run.scope;
}

/** Is the minimum readable commit still owed? (The shell's dismiss gate.) */
export function actionCommitHolding(): boolean {
  return actionCommitState.active && !actionCommitState.settled;
}

/**
 * DOES THE COMMIT STILL OWN ITS SURFACE'S ENDING? (T09 / BY — «nothing else may take the surface from under the
 * phrase».) Armed and not yet released, with its awaiting handoff standing — resolved or not: the shell clears a
 * resolved handoff only in the commit's own fold. The shell's dismissal IS the flow's ending then — the reward wave
 * born on the printed icons, the fold once the surface is clear of its tokens (`surfaceClear`) — so a host that would
 * end its flow on the ANSWER (the party composer's) waits for the release (`releaseActionCommit`: the fold, a hosted
 * claim, a refusal) instead of concluding under it. The awaiting fact is handed in: this module stays the unit-testable
 * half.
 */
export function actionCommitOwnsEnding(awaitingHandoff: boolean): boolean {
  return actionCommitState.active && awaitingHandoff;
}

/** Take the handoff plan (one consumer — the shell's awaiting resolution). */
export function consumeActionCommitPlan(): ActionCommitPlan | undefined {
  const plan = actionCommitState.plan;
  actionCommitState.plan = undefined;
  return plan;
}

/**
 * Who else must let go when the commit is released — the rail half
 * (`consoleActionCommitRail.ts`) registers here, so a commit released WITHOUT
 * its handoff (a result the workspace hosts, a rejected submit, a game switch)
 * never leaves a rail row held for a flight nobody will fly. A seam, not an
 * import: this module stays the unit-testable half.
 */
const releaseListeners: Array<(why: ActionCommitEnd) => void> = [];
/** How a commit is let go: its result handed on (or hosted) · a refusal / an abort · a reset · the game screen left. */
export type ActionCommitEnd = 'released' | 'aborted' | 'reset' | 'the game screen left';

export function onActionCommitRelease(listener: (why: ActionCommitEnd) => void): void {
  releaseListeners.push(listener);
}

/** The action resolved (result handed off / dismissed) — release the beat. */
export function releaseActionCommit(why: ActionCommitEnd = 'released'): void {
  clearSettleTimer();
  run.end();
  actionCommitState.settled = true;
  actionCommitState.plan = undefined;
  releaseListeners.forEach((listener) => listener(why));
}

/**
 * The submitted action was REJECTED — the premium rollback. Releases every
 * commit hold and tells the composer (via `abortNonce`) to drop its
 * `submitting` lock so the workspace returns to a safe, editable state with
 * the player's captures intact. Never starts a result animation.
 */
export function abortConsoleActionCommit(): void {
  releaseActionCommit('aborted');
  actionCommitState.abortNonce++;
}

/**
 * THE PRESS SENT NOTHING — what it armed is taken back in its own task (#323: `press-arm:console-action-commit`, the
 * autopilot's player world, game ap0:206003). The composer arms the commit at the press, BEFORE its holder decides: the
 * holder may still send nothing (the prompt moved on while composing, the card no longer offered — it folds the composer
 * and returns). The arm then stood for a press with no submit, nobody's, the impulse playing for an action never sent.
 * Asked right after the holder heard the press: an arm no submit adopted (`PressArm.unsent` — the very fact the task's
 * sweep would say) is the press that sent nothing, so it is disowned and the commit rolled back exactly as a refused
 * submit is (`abortConsoleActionCommit`). Returns whether it withdrew.
 */
export function withdrawUnsentActionCommit(): boolean {
  if (!actionCommitState.active || !pressArm.unsent()) {
    return false;
  }
  pressArm.disown();
  abortConsoleActionCommit();
  return true;
}

/** Full reset (game switch / spec cleanup). */
export function resetActionCommit(): void {
  releaseActionCommit('reset');
  actionCommitState.abortNonce = 0;
  landCommitImpulse();
}

// ── the impulse latch (PL-103) ──────────────────────────────────────────────

/**
 * THE IMPULSE LATCH — «has the commit's impulse LANDED on the result icon?»
 * (PL-103, the TR35 walk). A beat that is the commit's CONSEQUENCE but is
 * driven by the SERVER's answer — the staged vote's price token (PL-100:
 * «impulse → price → cube») — asked the answer and not the impulse, so on a
 * fast server the price left the card while the impulse was still running its
 * row, and the order the player read depended on latency (two clocks). The
 * motion ARMS the latch when its episode starts and LANDS it at the impulse's
 * handoff — or at any other ending (killed, reduced motion, nothing to sweep),
 * so a waiter can never be stranded; the net below bounds a stalled timeline.
 * With no impulse in flight a waiter runs at once.
 */
const impulseLatch = {
  live: false,
  waiters: [] as Array<() => void>,
  /** The net's disarm — a guaranteed release of the session: the waiters run at the net, or when the game screen leaves. */
  net: undefined as (() => void) | undefined,
};

/** A stalled timeline (a backgrounded tab) must not hold a waiter past the whole commit's own backstop — on the same
 *  clock as the impulse it waits for (`commitBeatBackstop`). */
const IMPULSE_NET_MS = SETTLE_SAFETY_MS;

/**
 * THE IMPULSE'S RUN — `scene:commit-impulse#n` in the flow tree, from the motion's arm to the landing. The latch's
 * «in flight» is its life: whoever waits behind the impulse waits behind a scope the tree can name, and when the game
 * screen leaves under it the impulse LANDS (`orphaned`) — every waiter runs.
 */
const impulseRun = createFlowRun('commit-impulse', {
  // THE FLAG IS THE RUN'S LIFE (`flowRun.ts`) — written nowhere else: it falls with the run, on every path.
  flag: (up) => {
    impulseLatch.live = up;
  },
  orphaned: () => landCommitImpulse(),
});

/** The commit's impulse starts (the motion episode begins) — waiters now wait for its landing. */
export function armCommitImpulse(): void {
  landCommitImpulse();
  impulseRun.begin();
  impulseLatch.net = commitBeatBackstop(IMPULSE_NET_MS, 'the commit impulse\'s landing', () => {
    impulseLatch.net = undefined;
    landCommitImpulse();
  }, consoleSessionScope());
}

/** The impulse landed (or its episode ended any other way) — every waiter runs, once, in arrival order. */
export function landCommitImpulse(): void {
  if (impulseLatch.net !== undefined) {
    impulseLatch.net();
    impulseLatch.net = undefined;
  }
  impulseRun.end();
  const waiters = impulseLatch.waiters.splice(0);
  waiters.forEach((run) => run());
}

/** Run `then` once the commit's impulse has landed — at once when none is in flight. */
export function afterCommitImpulse(then: () => void): void {
  if (!impulseLatch.live) {
    then();
    return;
  }
  impulseLatch.waiters.push(then);
}

/** Is an impulse in flight (a waiter would wait)? — the probe / spec reading. */
export function commitImpulseLive(): boolean {
  return impulseLatch.live;
}

// ── the pure plan builders ──────────────────────────────────────────────────

/** The scales (and the oceans): a TR beside one of these is the scale's own reward, paid with its step. */
const SCALE_ICONS: ReadonlySet<string> = new Set(['temperature', 'oxygen', 'venus', 'oceans']);

/**
 * The premium chips of the options the player picked in this branch's OR steps
 * — the server's own `OptionMetadata.effects` for the outcome that was actually
 * chosen. The same fact `extractPlayRewards` reads to build the reward specs,
 * asked here for the CATEGORY.
 */
function chosenStepEffects(
  branch: ActionPreviewBranch,
  stepResponses: Readonly<Record<number, unknown>>,
): Array<ActionEffect> {
  const out: Array<ActionEffect> = [];
  (branch.steps ?? []).forEach((step, i) => {
    if (step.kind !== 'input' || step.input.type !== 'or') {
      return;
    }
    const r = stepResponses[i] as {type?: string, index?: number} | undefined;
    if (r === undefined || r.type !== 'or' || typeof r.index !== 'number') {
      return;
    }
    const opt = (step.input as OrOptionsModel).options[r.index] as
      {metadata?: {effects?: ReadonlyArray<ActionEffect>}} | undefined;
    out.push(...(opt?.metadata?.effects ?? []));
  });
  return out;
}

/**
 * The result CATEGORY of a branch — structural, from the same preview the
 * claim kinds derive from (never from the card's identity). Precedence
 * mirrors how large a result's own presentation is: a reveal/draw owns a
 * whole stage, a tile owns the board, a global owns the HUD scale, resources
 * own the rail wave; anything else keeps the mechanical commit alone.
 */
export function commitKindForBranch(
  branch: ActionPreviewBranch | undefined,
  /**
   * The captured step responses. A branch whose RESULT is chosen in a step
   * («получите любой стандартный ресурс» → titanium) states nothing in its own
   * chips — at preview time the resource does not exist yet — so without the
   * answers the category reads `generic` and the commit plays the mechanical
   * beat alone while the rail counters tick behind it, unexplained. The chosen
   * option's own chips join the pool; precedence is unchanged.
   */
  stepResponses: Readonly<Record<number, unknown>> = {},
): ActionCommitKind {
  if (branch === undefined) {
    return 'generic';
  }
  if (branch.reveal !== undefined) {
    return 'deck-check';
  }
  const effects = [...(branch.effects ?? []), ...chosenStepEffects(branch, stepResponses)];
  // A split reveal (P88) is a draw: the impulse lands on the printed cards, the deck answers.
  if (branch.revealSplit !== undefined || effects.some((e) => e.direction === 'gain' && e.icon === 'cards')) {
    return 'draw';
  }
  if ((branch.steps ?? []).some((s) => s.kind === 'boardPlacement')) {
    return 'tile';
  }
  // A unit a LAW REPLACES (RX35): the scale never moves — the result is the data landing on the card the «where»
  // step chose (the resource category: the token born on the struck icon, the capsule ticking on the touchdown).
  if (effects.some((e) => e.diverted !== undefined) &&
      (branch.steps ?? []).some((s, i) => divertedStep(s) && pickedCardOf(stepResponses[i]) !== undefined)) {
    return 'resources';
  }
  if (effects.some((e) => e.direction === 'gain' && e.diverted === undefined && SCALE_ICONS.has(e.icon))) {
    return 'global';
  }
  // THE PRINTED ROW AS A TIMELINE: its FIRST beat is a resource landing on the card — the impulse lands there,
  // and the TR is born later, under its own ring (`ActionCommitRail.ring`).
  if (capsuleTimeline(branch) !== undefined) {
    return 'resources';
  }
  if (actionRailTrSpecs(branch, stepResponses).length > 0) {
    return 'rating';
  }
  // A TR the rail rule does not own (a chip with a note) keeps the historical landing on its icon — a REFUSED rating
  // (RX42, `vetoed`) lands nowhere: nothing is born.
  if (effects.some((e) => e.direction === 'gain' && e.icon === 'tr' && e.vetoed === undefined)) {
    return 'global';
  }
  // A rail-bound gain (stock or production of a standard resource, or a
  // card-resource gain) → the reward wave / the transfer flows own the result.
  const railGain = effects.some((e) => e.direction === 'gain' && e.amount > 0 && e.unit === undefined &&
    (isStandardResource(e.icon) || e.note === 'on this card' || e.note === 'to a card'));
  return railGain ? 'resources' : 'generic';
}

/**
 * PL-001 FOR ACTIONS — «A GAIN IS A REWARD»: the branch's DIRECT TR as a spec
 * of the rail (`stock:rating`), or nothing. Pure, structural, never the card's
 * name. A TR chip with no note is direct when NOTHING ahead of it owns it:
 *  · a board PLACEMENT step — the TR belongs to the tile (an ocean, a
 *    greenery) and arrives with it (Aquifer Pumping, Water Import);
 *  · a SCALE gain (temperature / oxygen / Venus / oceans) — the TR is the
 *    scale's own step and arrives with it;
 *  · a DRAW or a REVEAL — the result is hosted in the workspace's own stage,
 *    which owns its own pacing.
 * Otherwise (UNMI's «3 M€ → TR», Caretaker Contract's heat, Equatorial
 * Magnetizer's energy production, the TR branches of Nitrite-Reducing Bacteria
 * and Titan Air-scrapping, Earth Army Contract's two fighters) the TR is held
 * on the rail and flies from the printed icon. The chosen OR option's own chips
 * count (the result picked in a step).
 */
export function actionRailTrSpecs(
  branch: ActionPreviewBranch | undefined,
  stepResponses: Readonly<Record<number, unknown>> = {},
): Array<ResourceTransferSpec> {
  return directTrSpecs(branch, branch?.effects ?? [], stepResponses, {drawOwnsTr: true});
}

/**
 * PL-001 FOR PLAYS — the SAME rule at the card-play door: the direct TR of the
 * branch the composer committed, read off the chips the play's own reward beat
 * carries (`heroRewardEffectsOf` — a WALK of the Agenda track pays its own TR
 * off the track's node, TR04). One difference, and it is the door's, not the
 * TR's: a DRAW does not own a play's TR. An action's draw IS its commit's
 * result (the impulse lands on the printed cards, the deck answers), so its TR
 * had no beat of its own; a play's draw is dealt AFTER the landing scene ends,
 * and the scene's reward beat — where this TR flies — is already behind it
 * (UNMI Contractor: «+3 TR, draw a card»).
 */
export function playRailTrSpecs(
  branch: ActionPreviewBranch | undefined,
  effects: ReadonlyArray<ActionEffect>,
  stepResponses: Readonly<Record<number, unknown>> = {},
  host: PlayRailHost = {},
): Array<ResourceTransferSpec> {
  return directTrSpecs(branch, effects, stepResponses, {drawOwnsTr: false, scaleTellsTr: host.startHost !== true});
}

/**
 * WHO TELLS A PLAY'S RATING — the host's own fact, never a phase read inside the rule (P66 · GJ). `startHost`: the
 * start's ceremony plays the card ON ITS OWN STAGE while the start covers the board, so no field beat can tell a scale
 * step's rating there (`scaleStepRatingPlan` refuses every phase but ACTION — and must: a field beat under the start's
 * cover parked 30 s, the 22:15 export) — the hero tells it instead.
 */
export type PlayRailHost = {startHost?: boolean};

/** The ONE rule behind both doors (see `actionRailTrSpecs`): a TR chip with no note that nothing ahead owns. */
function directTrSpecs(
  branch: ActionPreviewBranch | undefined,
  branchEffects: ReadonlyArray<ActionEffect>,
  stepResponses: Readonly<Record<number, unknown>>,
  opts: {drawOwnsTr: boolean, scaleTellsTr?: boolean},
): Array<ResourceTransferSpec> {
  if (branch === undefined || branch.reveal !== undefined || (branch.steps ?? []).some((s) => s.kind === 'boardPlacement')) {
    return [];
  }
  const effects = [...branchEffects, ...chosenStepEffects(branch, stepResponses)];
  if (opts.drawOwnsTr && effects.some((e) => e.direction === 'gain' && e.icon === 'cards')) {
    return [];
  }
  const scaleGain = effects.some((e) => e.direction === 'gain' && SCALE_ICONS.has(e.icon));
  if (scaleGain && opts.scaleTellsTr !== false) {
    return [];
  }
  // A rating the law REFUSES (RX42 — `vetoed`; a step P57 eats carries the same mark) flies nowhere: the rail never gets it.
  const direct = railRewardSpecs(effects.filter((e) => e.vetoed === undefined)).filter((spec) => spec.resource === RATING_RAIL_KEY);
  return scaleGain ? [...scaleStepRatingSpecs(effects), ...direct] : direct;
}

/**
 * A SCALE STEP PAYS ITS RATING — told by the HERO where no field beat can (P66 · GJ, the start host): every rating
 * chip a scale's step implies (`implied`, right after its scale — `withImpliedRating`) becomes ONE token per step, each
 * BORN ON the scale's printed icon (`bornOn` — the k-th token on the k-th icon: three printed Venus icons are three
 * sources). A refused step (RX42 / P57 — `vetoed`) and a replaced unit (RX35 — `diverted`, which implies none) fly
 * nothing. Pure.
 */
export function scaleStepRatingSpecs(effects: ReadonlyArray<ActionEffect>): Array<ResourceTransferSpec> {
  const out: Array<ResourceTransferSpec> = [];
  let scale: string | undefined;
  for (const e of effects) {
    if (e.direction === 'gain' && SCALE_ICONS.has(e.icon)) {
      scale = e.diverted === undefined ? e.icon : undefined;
      continue;
    }
    if (scale === undefined || e.icon !== 'tr' || e.direction !== 'gain' || e.implied !== true || e.vetoed !== undefined) {
      continue;
    }
    for (let i = 0; i < Math.max(0, Math.round(e.amount)); i++) {
      out.push({channel: 'stock', resource: RATING_RAIL_KEY, amount: 1, bornOn: scale});
    }
  }
  return out;
}

/**
 * THE PRINTED ROW AS A TIMELINE (TR28 Earth Army Contract — «→ [fighter] ,
 * −2 [fighter] : [TR]»): the branch ADDS to its own card and then SPENDS from
 * it — in the server's chips (the printed order) a gain noted «on this card»
 * followed by a cost noted «on this card» of the same resource. Two movements,
 * never a net «−1»: the resource lands on the card's capsule, and only then do
 * the spent units leave it. A spend from the card with no gain BEFORE it
 * (Nitrite-Reducing Bacteria's «−3 here : TR», Titan Air-scrapping's «−2 here»)
 * is not a timeline: it is a SPEND LINK (`spendLinkSpecs` — TR29, PL-064).
 */
export function capsuleTimeline(branch: ActionPreviewBranch | undefined): {gain: ActionEffect, spend: ActionEffect} | undefined {
  const effects = branch?.effects ?? [];
  const gainAt = effects.findIndex((e) => e.direction === 'gain' && e.note === 'on this card' && e.amount > 0);
  if (gainAt < 0) {
    return undefined;
  }
  const gain = effects[gainAt];
  const spend = effects.slice(gainAt + 1).find((e) => e.direction === 'cost' && e.note === 'on this card' && e.icon === gain.icon && e.amount > 0);
  return spend === undefined ? undefined : {gain, spend};
}

/**
 * THE COMPOSER'S READING OF A TIMELINE (TR28, before the press): ONE chip for
 * the card's own capsule — where it starts and where it ends (`c → c − 1`) —
 * that carries its two MOVEMENTS in order (`+1 · −2`), never a bare net «−1»
 * and never the spend read before the gain («БУДЕТ СПИСАНО 2 → 0 · ВЫ
 * ПОЛУЧИТЕ 1 → 2» read the printed row backwards). It stands on the RESULT
 * side: the spend is a consequence of the action, not its price. Built from the
 * server's own chips (their `current` / `resulting`), so the numbers are the
 * preview's.
 */
export function capsuleTimelineReading(branch: ActionPreviewBranch | undefined): {effect: ActionEffect, moves: ReadonlyArray<number>, parts: ReadonlyArray<ActionEffect>} | undefined {
  const timeline = capsuleTimeline(branch);
  if (timeline === undefined) {
    return undefined;
  }
  const {gain, spend} = timeline;
  const net = gain.amount - spend.amount;
  return {
    effect: {
      direction: net >= 0 ? 'gain' : 'cost',
      icon: gain.icon,
      amount: Math.abs(net),
      ...(gain.current !== undefined ? {current: gain.current} : {}),
      ...(spend.resulting !== undefined ? {resulting: spend.resulting} : {}),
      note: 'on this card',
    },
    moves: [gain.amount, -spend.amount],
    parts: [gain, spend],
  };
}

/** A `Payment`'s fields that are rail rows (a card resource spent as M€ leaves no rail row). */
export const PAYMENT_RAIL_ROWS: ReadonlyArray<keyof Payment> = ['megacredits', 'heat', 'steel', 'titanium', 'plants'];

/**
 * THE BRANCH'S OTHER MOVES ON THE RAIL — what the same response changes on the
 * viewer's rows beside the held reward, keyed by `railRowKey`: the branch's
 * costs (a stock cost, a production cost), its gains the shell's own wave
 * carries, and — when a payment step was answered — that captured payment in
 * place of the M€ cost it settles. The reward's diff check
 * (`railReward.verifyRailReward`) allows for exactly these; a row that moved
 * otherwise is not held and names itself.
 */
export function actionKnownRailMoves(
  branch: ActionPreviewBranch | undefined,
  stepResponses: Readonly<Record<number, unknown>>,
  cardLevel: CardLevelAnswers,
  /** A payment made OUTSIDE the steps — a card play's own price, answered with the play itself. */
  paid?: Payment,
): Record<string, number> {
  const known: Record<string, number> = {};
  if (branch === undefined) {
    return known;
  }
  const add = (channel: 'stock' | 'production', resource: string, amount: number) => {
    if (amount !== 0 && isStandardResource(resource)) {
      const row = railRowKey({channel, resource});
      known[row] = (known[row] ?? 0) + amount;
    }
  };
  const payments = Object.values(stepResponses)
    .map((r) => r as {type?: string, payment?: Payment} | undefined)
    .filter((r): r is {type: 'payment', payment: Payment} => r?.type === 'payment' && r.payment !== undefined);
  const heatSplits = heatSplitsOf(branch, stepResponses, cardLevel);
  for (const e of [...(branch.effects ?? []), ...chosenStepEffects(branch, stepResponses)]) {
    if (e.unit !== undefined || e.amount <= 0 || (e.note !== undefined && e.note !== 'production')) {
      continue;
    }
    const channel = e.note === 'production' ? 'production' : 'stock';
    if (e.direction === 'cost') {
      // A cost a payment step settles is that payment's — counted below, never twice; and a heat price split over a
      // card's floaters (Stormcraft) is the split's own — counted below as the heat it took and the floaters it spent.
      if (!(channel === 'stock' && e.icon === 'megacredits' && payments.length > 0) &&
          !(channel === 'stock' && e.icon === 'heat' && heatSplits.length > 0)) {
        add(channel, e.icon, -e.amount);
      }
    } else if (e.direction === 'gain') {
      add(channel, e.icon, e.amount);
    }
  }
  // A play's price is no chip of its branch (the payment panel states it), so the loop above settles nothing of it.
  for (const payment of [...payments.map((r) => r.payment), ...(paid !== undefined ? [paid] : [])]) {
    for (const resource of PAYMENT_RAIL_ROWS) {
      add('stock', resource, -(payment[resource] ?? 0));
    }
  }
  // THE HEAT PRICE SPLIT (TR58 Reprocessing Plant under Stormcraft — the first door of stage 8's slice 3, the branch's
  // E2E 48655727463: «stock:heat: expected −5, applied −1; card-resource:floater@Stormcraft Incorporated: expected +3,
  // applied +1»): the answer says what left the heat row and how many floaters left the card the prompt names.
  for (const split of heatSplits) {
    add('stock', 'heat', -split.heat);
    if (split.floaters > 0 && split.card !== undefined) {
      const row = `${railRowKey({channel: 'card-resource', resource: 'floater'})}@${split.card}`;
      known[row] = (known[row] ?? 0) - split.floaters;
    }
  }
  return known;
}

/**
 * WHAT THE BRANCH MOVES ON ITS OWN CARD's POOL — the rows `actionKnownRailMoves` leaves out (they are no rows of the rail), for
 * another owner of the same response that lands on that very card (a pre-selected Venus bonus, #446).
 */
export function ownPoolMoves(branch: ActionPreviewBranch | undefined, card: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of branch?.effects ?? []) {
    if (e.note === 'on this card' && e.host === undefined && e.unit === undefined && e.amount > 0) {
      const row = `${railRowKey({channel: 'card-resource', resource: e.icon})}@${card}`;
      out[row] = (out[row] ?? 0) + (e.direction === 'cost' ? -e.amount : e.amount);
    }
  }
  return out;
}

/** Two owners' moves of one response, row by row. */
export function addRailMoves(a: Readonly<Record<string, number>> | undefined, b: Readonly<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {...a};
  for (const [row, n] of Object.entries(b)) {
    out[row] = (out[row] ?? 0) + n;
  }
  return out;
}

/** The same promise, checked with what another owner moves on its rows in the same response. */
export function besideMoves<T extends RailReward | undefined>(reward: T, moves: Readonly<Record<string, number>>): T {
  return reward === undefined ? reward : {...reward, known: addRailMoves(reward.known, moves)};
}

/**
 * WHAT STANDS BEFORE THE BRANCH in the composer: the card-level steps (`preview.preSteps`) with their answers, by index. REQUIRED of every reading of what a
 * press moves on the rail: a price printed on the card itself is split there, not among the branch's steps — Hartlan Heating's 12 heat under Stormcraft, paid
 * 10 and a floater, was told «−12» off a row that lost ten (the impatient hands, 2026-12-28).
 */
export type CardLevelAnswers = Pick<SpendContext, 'preSteps' | 'preResponses'>;

/** The answered heat-price splits (Stormcraft's «heat + floaters at 2 heat each»): the card's own first, then the branch's, in step order. */
function heatSplitsOf(branch: ActionPreviewBranch, stepResponses: Readonly<Record<number, unknown>>, cardLevel: CardLevelAnswers):
  Array<{heat: number, floaters: number, card?: string}> {
  const out: Array<{heat: number, floaters: number, card?: string}> = [];
  const asked = [
    ...(cardLevel.preSteps ?? []).map((step, i) => ({step, response: cardLevel.preResponses?.[i]})),
    ...branch.steps.map((step, i) => ({step, response: stepResponses[i]})),
  ];
  asked.forEach(({step, response}) => {
    const answer = response as {type?: string, responses?: ReadonlyArray<{type?: string, amount?: number}>} | undefined;
    if (step.kind !== 'spendHeat' || answer?.type !== 'and' || answer.responses === undefined) {
      return;
    }
    const meta = (step.input as {spendHeatPrompt?: {floaterCard?: string}}).spendHeatPrompt;
    out.push({heat: answer.responses[0]?.amount ?? 0, floaters: answer.responses[1]?.amount ?? 0, card: meta?.floaterCard});
  });
  return out;
}

/** The rail reward's owner key of one action commit — a card's, or a political source's (its key). */
export function actionCommitRailKey(card: CardName | string): string {
  return `action-commit:${card}`;
}

/**
 * WHO an action commit belongs to: a CARD (its name — also the HOLDER of every «on this card» chip), or a POLITICAL
 * source's key (Turmoil Redux «один фреймворк» — a party / the enacted law holds no resource, so nothing of its lands
 * «on this card», and nothing is taken off it). Never a stand-in card name.
 */
export type ActionCommitSource = CardName | {key: string};

/** The card holding the source's own resources — `undefined` for a political source. */
export function commitHolderOf(source: ActionCommitSource): CardName | undefined {
  return typeof source === 'string' ? source : undefined;
}

/** The source's key (the rail key, the claim key, the DOM address). */
export function commitKeyOf(source: ActionCommitSource): string {
  return typeof source === 'string' ? source : source.key;
}

/**
 * Where a branch's spend may be TAKEN FROM on screen — the context the pure rule needs beyond the branch: the
 * card-level steps (a source picked BEFORE the variant — TR29) with their answers, and which cards are the
 * viewer's own (only those counters exist in the views the rail checks against and on this surface).
 */
export type SpendContext = {
  preSteps?: ReadonlyArray<ActionPreviewStep>;
  /** The card-level steps' captured responses, by `preSteps` index. */
  preResponses?: Readonly<Record<number, unknown>>;
  ownCard?: (card: CardName) => boolean;
  /**
   * The spend's departure belongs to ANOTHER scene, so the rail carries no spend link: TR15's staged action vote
   * keeps the data on the card until the CUBE lifts off the reserve (the Parliament's own flight) — and its answer
   * never reaches the shell's rail handoff, so a link seeded there would hold the capsule until its owed-fly net.
   */
  departsElsewhere?: boolean;
  /**
   * The branch's RESULT is hosted elsewhere — a DRAW (the deck answers, the workspace hosts the cards): the rail half
   * carries the spends that leave the card BEFORE it and no result link (PL-201, TR46).
   */
  resultElsewhere?: boolean;
  /**
   * The result hosted elsewhere is a DRAW that also PAYS a stock (Open IP Trade's sale: +3 M€ AND a card per card
   * thrown): the cards are the deck's, the stock is the rail's — the claimed path flies no wave («a draw's reward is
   * the cards»), so without this the M€ ticked with no cause on screen. Its tokens ride the half's LAST link.
   */
  stockBesideDraw?: boolean;
};

/** The card a captured `{type: 'card', cards: [X]}` answer picked. */
/** The card a step's answer picked — the ONE reader (`pickedCardOf`: an optional choice's pick reads through its wrapper). */
function pickedCard(response: unknown): CardName | undefined {
  return pickedCardOf(response);
}

type SourceStep = {step: Extract<ActionPreviewStep, {kind: 'input'}>, response: unknown};

/** The card-pick steps that TAKE from the chosen card (a negative delta), in the asked order: card-level first. */
function sourceStepsOf(branch: ActionPreviewBranch, stepResponses: Readonly<Record<number, unknown>>, ctx: SpendContext): Array<SourceStep> {
  const out: Array<SourceStep> = [];
  (ctx.preSteps ?? []).forEach((step, i) => {
    if (step.kind === 'input' && (step.amount ?? 0) < 0 && step.input.type === 'card') {
      out.push({step, response: ctx.preResponses?.[i]});
    }
  });
  branch.steps.forEach((step, i) => {
    if (step.kind === 'input' && (step.amount ?? 0) < 0 && step.input.type === 'card') {
      out.push({step, response: stepResponses[i]});
    }
  });
  return out;
}

/**
 * PL-064 IN GENERAL — «A SPEND IS A DEPARTURE FROM ITS REAL SOURCE» (TR29): the
 * losses a branch takes off a CARD before its result, each as a rail spec of
 * the `card-resource` channel flying `loss` from the card it leaves. Pure,
 * structural, never the card's name:
 *  · a cost chip noted «on this card» — the hero's own capsule (Nitrite-Reducing
 *    Bacteria's «−3 here : TR», Titan Air-scrapping's «−2 here : TR»);
 *  · a cost chip with NO note matched to a source step (a card pick with a
 *    negative delta of that very resource — card-level first, the TR29 order)
 *    — the card that step's answer chose («spend 1 fighter from ANY of your
 *    cards»);
 *  · a source step no chip states (Ants: «take 1 microbe from any card» — the
 *    step IS the spend) — its chosen card, by the step's own delta.
 * Only a card of the viewer's OWN (its counter is in the views the rail checks
 * and on this surface — an opponent's card is an attack's business). A TIMELINE
 * (TR28 — a gain onto the card first) owns its spend already: none here.
 *
 * …AND A PRICE ON THE RAIL IS A DEPARTURE TOO (the owner's decision, 2026-10-08
 * — the rail walk): a STOCK cost chip of the branch (Electro Catapult's plant
 * or steel, Space Mirrors' 7 M€, UNMI's 3 M€, Caretaker Contract's 8 heat) is
 * a link of the `stock` channel flying `loss` — born on its row's digits, absorbed
 * at the variant's printed COST icon, the row ticking on the departure; the
 * result is born only after it. A cost a PAYMENT STEP settled is read as the
 * rows the player actually paid from (steel or titanium for M€ — each row its
 * own token), in place of the M€ chip; a HEAT cost the player split over a
 * card's floaters (Stormcraft) as the heat and the floaters of that split. A PRODUCTION cost (a chip noted
 * «production») leaves its row's production badge the same way, absorbed at
 * the printed production frame (R33, 2026-10-23); a cost chip with any other
 * note is somebody else's statement.
 */
export function spendLinkSpecs(
  cardName: CardName | undefined,
  branch: ActionPreviewBranch | undefined,
  stepResponses: Readonly<Record<number, unknown>> = {},
  ctx: SpendContext = {},
): Array<ResourceTransferSpec> {
  if (branch === undefined || capsuleTimeline(branch) !== undefined || ctx.departsElsewhere === true) {
    return [];
  }
  const own = ctx.ownCard ?? (() => true);
  const out: Array<ResourceTransferSpec> = [];
  const sources = sourceStepsOf(branch, stepResponses, ctx);
  const claimed = new Set<SourceStep>();
  const payments = Object.values(stepResponses)
    .map((r) => r as {type?: string, payment?: Payment} | undefined)
    .filter((r): r is {type: 'payment', payment: Payment} => r?.type === 'payment' && r.payment !== undefined);
  let paymentSpent = false;
  const heatSplits = heatSplitsOf(branch, stepResponses, ctx);
  let heatSpent = false;
  for (const e of branch.effects ?? []) {
    if (e.direction !== 'cost' || e.amount <= 0 || e.unit !== undefined ||
        e.icon === 'resources' || e.icon === 'cards') {
      continue;
    }
    // A PRICE IN RATING (Pristar's and Terralabs' opening, any play that declares `tr: -N`) is a departure too: the
    // token leaves the RATING CELL (the rail's own home of the rating — the generation scene's income flies out of
    // it the same way) and is absorbed at the printed TR icon, the cell ticking on the departure (PL-104).
    if (e.icon === 'tr') {
      if (e.note === undefined) {
        out.push({channel: 'stock', resource: RATING_RAIL_KEY, amount: e.amount, direction: 'loss'});
      }
      continue;
    }
    if (isStandardResource(e.icon)) {
      // A PRODUCTION PRICE (R33 Utopia Invest's «[?-production] → 4 [?]», Equatorial / Venus Magnetizer's energy
      // production, Refugee Camps' M€ production) is a departure too — off its row's PRODUCTION BADGE (the plate the
      // rail prints the number on), sideways, into the printed production frame of the variant's cost; the badge ticks
      // on the departure, the result is born after it (PL-099 / PL-104 for the badge, the owner's decision 2026-10-23).
      if (e.note === 'production') {
        out.push({channel: 'production', resource: e.icon, amount: e.amount, direction: 'loss'});
        continue;
      }
      if (e.note !== undefined) {
        continue; // another host's statement
      }
      if (e.icon === 'megacredits' && payments.length > 0) {
        // The payment settles this chip: the rows it was paid from leave, once, in the payment's own order.
        if (!paymentSpent) {
          paymentSpent = true;
          for (const {payment} of payments) {
            for (const resource of PAYMENT_RAIL_ROWS) {
              const amount = payment[resource] ?? 0;
              if (amount > 0) {
                out.push({channel: 'stock', resource, amount, direction: 'loss'});
              }
            }
          }
        }
        continue;
      }
      if (e.icon === 'heat' && heatSplits.length > 0) {
        // A heat price the player split over a card's floaters (Stormcraft's, at 2 heat each): what left the heat row is
        // the heat they answered, and the floaters leave their card — never the printed 5 off a row that held 1.
        if (!heatSpent) {
          heatSpent = true;
          for (const split of heatSplits) {
            if (split.heat > 0) {
              out.push({channel: 'stock', resource: 'heat', amount: split.heat, direction: 'loss'});
            }
            if (split.floaters > 0 && split.card !== undefined && own(split.card as CardName)) {
              out.push({channel: 'card-resource', resource: 'floater', amount: split.floaters, targetCard: split.card as CardName, direction: 'loss'});
            }
          }
        }
        continue;
      }
      out.push({channel: 'stock', resource: e.icon, amount: e.amount, direction: 'loss'});
      continue;
    }
    if (e.note === 'on this card') {
      if (cardName !== undefined) {
        out.push({channel: 'card-resource', resource: e.icon, amount: e.amount, targetCard: cardName, direction: 'loss'});
      }
      continue;
    }
    if (e.note !== undefined) {
      continue;
    }
    const source = sources.find((s) => !claimed.has(s) && s.step.cardResource === e.icon);
    if (source === undefined) {
      continue;
    }
    claimed.add(source);
    const card = pickedCard(source.response);
    if (card !== undefined && own(card)) {
      out.push({channel: 'card-resource', resource: e.icon, amount: e.amount, targetCard: card, direction: 'loss'});
    }
  }
  for (const source of sources) {
    const card = pickedCard(source.response);
    if (claimed.has(source) || card === undefined || !own(card) || source.step.cardResource === undefined) {
      continue;
    }
    out.push({channel: 'card-resource', resource: source.step.cardResource, amount: Math.abs(source.step.amount ?? 0), targetCard: card, direction: 'loss'});
  }
  // A price the branch states ONLY as a payment step (Water Import From Europa: no cost chip, the step is the
  // price): the captured payment's rows leave the rail the same way — each its own token, in the payment's order.
  if (!paymentSpent && payments.length > 0) {
    for (const {payment} of payments) {
      for (const resource of PAYMENT_RAIL_ROWS) {
        const amount = payment[resource] ?? 0;
        if (amount > 0) {
          out.push({channel: 'stock', resource, amount, direction: 'loss'});
        }
      }
    }
  }
  return out;
}

/**
 * The derived points one cause token moves at ITS beat (the rail's VP cell is held with it): a card resource
 * leaving / landing on a chosen card that scores per resource — the step's own per-candidate reading (`vpBox`, the
 * server's), signed. 0 for anything else (a stock row, the TR — counted by the check itself).
 */
function causeVictoryPoints(
  spec: ResourceTransferSpec,
  branch: ActionPreviewBranch | undefined,
  stepResponses: Readonly<Record<number, unknown>>,
  ctx: SpendContext,
): number {
  if (spec.channel !== 'card-resource' || spec.targetCard === undefined || branch === undefined) {
    return 0;
  }
  const loss = spec.direction === 'loss';
  const steps: Array<{step: ActionPreviewStep, response: unknown}> = [
    ...(ctx.preSteps ?? []).map((step, i) => ({step, response: ctx.preResponses?.[i]})),
    ...branch.steps.map((step, i) => ({step, response: stepResponses[i]})),
  ];
  for (const {step, response} of steps) {
    if (step.kind !== 'input' || pickedCard(response) !== spec.targetCard || ((step.amount ?? 0) < 0) !== loss) {
      continue;
    }
    const vp = step.vpBox?.[spec.targetCard];
    if (vp !== undefined) {
      return vp.to - vp.from;
    }
  }
  return 0;
}

/** Two specs move the same thing (channel · resource · card · way). */
function sameTransfer(a: ResourceTransferSpec, b: ResourceTransferSpec): boolean {
  return a.channel === b.channel && a.resource === b.resource && a.targetCard === b.targetCard &&
    (a.direction ?? 'gain') === (b.direction ?? 'gain');
}

/**
 * THE RAIL HALF OF A BRANCH (pure — measured later, at the press): the direct
 * TR (`actionRailTrSpecs`), the capsule timeline's two movements before it
 * (`capsuleTimeline`), the SPENDS taken off a card before the result
 * (`spendLinkSpecs` — then the result itself rides the chain as its LAST link:
 * it is born where the spend landed, never before), the table's answer read off
 * the branch's forecast (only an `exact` fact addressed to «you» —
 * `reactionRailSpecs`), the branch's other known moves. Undefined when the
 * branch has nothing the rail must hold.
 */
export function commitRailPlan(
  source: ActionCommitSource,
  branch: ActionPreviewBranch | undefined,
  stepResponses: Readonly<Record<number, unknown>>,
  promisedReactions: ReadonlyArray<ResourceTransferSpec>,
  spend: SpendContext = {},
): Omit<ActionCommitRail, 'origins' | 'ring'> | undefined {
  const cardName = commitHolderOf(source);
  const tr = actionRailTrSpecs(branch, stepResponses);
  const reactions = withoutScaleStepAnswers(branch, stepResponses, tr, promisedReactions);
  // A capsule timeline is a card's own (its resource lands on it, then leaves it): a political source has none.
  const timeline = cardName === undefined ? undefined : capsuleTimeline(branch);
  const spends = spendLinkSpecs(cardName, branch, stepResponses, spend);
  // A GAIN ON A CARD STANDING IN THE COMPOSER with nothing spent before it (PL-063 — Security Fleet's fighter, Titan
  // Air-scrapping's floaters, Earth Army Contract at 0; PL-162 — Aerial Mappers' floater onto the card the TARGET
  // step chose): the hero standing in the composer IS the card it lands on, and a card the player PICKED in one of
  // the composer's own steps stands in its row as a miniature (`data-composer-card`) — every `targetCard` of a
  // commit's gain is one of those two by construction (`extractPlayRewards` names the hero or a picked card, never
  // a card the composer does not show). So the token lands in THAT capsule — never in the board's ДОП. РЕСУРСЫ
  // satellite under the composer's opaque glass (PL-137): until PL-162 a gain to a picked card with no spend before
  // it rode the shell's wave, whose ladder knows no composer row, and flew from the hero's printed icon INTO the
  // satellite under the workspace — the owner's «летит в никуда» (2026-10-10). The capsule ticks on the touchdown,
  // the workspace standing to it (a timeline and a spend's result already did; this is the same last link with
  // nothing before it). Not when another scene owns the flow (`departsElsewhere` — TR15's vote moves its own capsule).
  // A DRAW's result is the DECK's (the workspace hosts the cards — PL-201, TR46 «all the data → the deck»): the chain
  // carries only what leaves the card before it, never a result link of its own.
  const resultHere = spend.resultElsewhere !== true;
  const besideDraw = !resultHere && spend.stockBesideDraw === true ?
    commitRewardSpecs(source, branch, stepResponses).filter((spec) =>
      (spec.channel === 'stock' || spec.channel === 'production') && spec.direction !== 'loss') :
    [];
  const onCard = resultHere && spends.length === 0 && timeline === undefined && spend.departsElsewhere !== true ?
    commitRewardSpecs(source, branch, stepResponses).filter((spec) =>
      spec.channel === 'card-resource' && spec.targetCard !== undefined && spec.direction !== 'loss') :
    [];
  if (tr.length === 0 && timeline === undefined && spends.length === 0 && onCard.length === 0 && besideDraw.length === 0) {
    return undefined;
  }
  const cause: Array<ResourceTransferSpec> = [];
  const links: Array<Array<number>> = [];
  const spendLinks: Array<number> = [];
  if (timeline !== undefined && cardName !== undefined) {
    cause.push({channel: 'card-resource', resource: timeline.gain.icon, amount: timeline.gain.amount, targetCard: cardName});
    links.push([0]);
    cause.push({channel: 'card-resource', resource: timeline.spend.icon, amount: timeline.spend.amount, targetCard: cardName, direction: 'loss'});
    links.push([1]);
  }
  // A SPEND first, each its own link; the result — the branch's own gains the wave would have flown — is the LAST
  // link, beside the TR: it is born where the spend was absorbed.
  const result = !resultHere ? besideDraw : spends.length > 0 ? commitRewardSpecs(source, branch, stepResponses) : onCard;
  for (const spec of spends) {
    spendLinks.push(cause.length);
    links.push([cause.length]);
    cause.push(spec);
  }
  const last = [...result, ...tr];
  if (last.length > 0) {
    links.push(last.map((_, i) => cause.length + i));
    cause.push(...last);
  }
  // The rows the CHAIN now carries are its own promise, never a «known» move beside it: the result's gains and —
  // the rail-spend law — the prices that LEAVE a row (a loss link's row would otherwise be counted twice).
  const known = withoutChainRows(actionKnownRailMoves(branch, stepResponses, spend), [...result, ...spends]);
  const vp = cause.map((spec) => causeVictoryPoints(spec, branch, stepResponses, spend));
  // Every card a link lands on or leaves holds its capsule while the token is in the air — the hero's, a composer
  // row's miniature (a spend's source, a gain's picked target — PL-162).
  const capsules = [...new Set(cause
    .filter((spec) => spec.channel === 'card-resource' && spec.targetCard !== undefined &&
      (spec.targetCard === cardName || spec.direction === 'loss' || spends.length > 0 || onCard.includes(spec)))
    .map((spec) => spec.targetCard as CardName))];
  return {
    key: actionCommitRailKey(commitKeyOf(source)),
    reward: {cause, reactions: [...reactions], known, ...(vp.some((v) => v !== 0) ? {vp} : {})},
    links,
    holdsSurface: timeline !== undefined || spends.length > 0 || onCard.length > 0,
    ...(spendLinks.length > 0 ? {spendLinks} : {}),
    capsules,
  };
}

/**
 * THE RAIL HALF OF A CARD PLAY (pure — PL-001 for plays): the branch's direct
 * TR (`playRailTrSpecs` over the chips the landing scene's reward beat carries),
 * the table's answer (an `exact` forecast fact addressed to «you» —
 * `reactionRailSpecs`, handed in), and the branch's other known moves with the
 * play's own price (`paid` — the composer's payment, never a chip of the
 * branch). Undefined when the play gains no direct TR AND the table answers
 * nothing — the table's answer rides WITHOUT a TR too (PL-035: the Greens'
 * M€ production for a plant step, a stock answer to a play with no rating):
 * the rail then holds no cause and ticks the answer one beat after the
 * landing scene's own wave, never with the commit.
 */
export function playRailReward(
  branch: ActionPreviewBranch | undefined,
  effects: ReadonlyArray<ActionEffect>,
  stepResponses: Readonly<Record<number, unknown>>,
  cardLevel: CardLevelAnswers,
  paid: Payment | undefined,
  promisedReactions: ReadonlyArray<ResourceTransferSpec>,
  host: PlayRailHost = {},
): RailReward | undefined {
  const cause = playRailTrSpecs(branch, effects, stepResponses, host);
  const reactions = withoutAgendaWalkAnswers(branch, cause, withoutScaleStepAnswers(branch, stepResponses, cause, promisedReactions, effects, host));
  if (cause.length === 0 && reactions.length === 0) {
    return undefined;
  }
  return {cause, reactions: [...reactions], known: actionKnownRailMoves(branch, stepResponses, cardLevel, paid)};
}

/**
 * THE ANSWER'S PRINTED CAUSE (T06 GMO Contract): the play's rail half with the TAG each card answer was woken by
 * (`receivingStageModel.railAnswerTags`) — the landing scene births the answer on that tag of the landed card. Pure.
 */
export function withRailAnswerTags(rail: RailReward | undefined, tags: Partial<Record<string, ReadonlyArray<RailAnswerCause>>>): RailReward | undefined {
  return rail === undefined || Object.keys(tags).length === 0 ? rail : {...rail, answerTags: tags};
}

/**
 * THE SCALE STEP ANSWERS ITS OWN RATING (TR41 Plasma Fans — `scaleStepReward/
 * scaleStepRatingBeat.ts`). A branch that raises a SCALE (temperature / oxygen /
 * Venus) pays a rating neither rail half flies (`directTrSpecs`: «the TR is
 * the scale's»), and the ruling Greens' M€ for THAT rating is a reaction to a
 * cause this chain does not carry: held here it ticked on the touchdown of the
 * PRICE (PL-002 — the answer before its reason). So when the branch raises a
 * scale and the chain carries no rating of its own, the STOCK M€ answers leave
 * this chain: the scale-step beat flies the rating off the marker, and the
 * card-reaction stage tells the answer off the server's own record after that
 * touchdown; a PRODUCTION answer (the Greens' M€ production for a plant step
 * beside a scale step) stays the chain's. Pure.
 */
export function withoutScaleStepAnswers(
  branch: ActionPreviewBranch | undefined,
  stepResponses: Readonly<Record<number, unknown>>,
  cause: ReadonlyArray<ResourceTransferSpec>,
  reactions: ReadonlyArray<ResourceTransferSpec>,
  branchEffects: ReadonlyArray<ActionEffect> = branch?.effects ?? [],
  /** The START host tells the scale's story itself (P66 · GJ — the field beat yields): its track bonus stays the rail's. */
  host: PlayRailHost = {},
): ReadonlyArray<ResourceTransferSpec> {
  if (branch === undefined || cause.some((spec) => spec.resource === RATING_RAIL_KEY)) {
    return reactions;
  }
  const effects = [...branchEffects, ...chosenStepEffects(branch, stepResponses)];
  const scaleStep = effects.some((e) => e.direction === 'gain' && e.amount > 0 && SCALE_ICONS.has(e.icon) && e.icon !== 'oceans');
  // …and a card's answer to that rating (TR81 Lotus Innovations' data) goes with it: the scale's story owns the rating.
  const kept = scaleStep ? reactions.filter((spec) => !(spec.channel === 'stock' && spec.resource === 'megacredits') && spec.channel !== 'card-resource') : reactions;
  return host.startHost === true ? kept : withoutTrackBonuses(effects, kept);
}

/**
 * THE TRACK'S OWN BONUS IS THE SCALE'S (PL-1841 ②, Palladin's action at −26 °C): the temperature step that crosses
 * −24 / −20 °C pays +1 heat production per crossing, and the forecast states it as a «Сработает» fact of the RULE — so
 * the rail half flew it off the sheet's chip, the board's printed bonus chip never in the story. The scale-step beat
 * (`scaleStepRatingBeat` — `heatBonus`) now tells it off that chip once the marker has arrived; the rail half hands the
 * crossings' heat production over (pure — the crossings read off the branch's own temperature chip).
 * …AND SO IS THE RATING VENUS PRINTS (16 %; 22 % on Amazonis Planitia): a token of the same beat, born on its own chip. The rail
 * half promised it beside the step's own rating, which no chain carries: «stock:rating: expected +1, applied +2», the price's
 * story dropped with it (Venus Shuttles at 14 % — the autopilot's game 281004).
 */
function withoutTrackBonuses(effects: ReadonlyArray<ActionEffect>, reactions: ReadonlyArray<ResourceTransferSpec>): ReadonlyArray<ResourceTransferSpec> {
  const crossed = (icon: string, level: number): number => effects.some((e) => e.direction === 'gain' && e.icon === icon && e.vetoed === undefined &&
    e.current !== undefined && e.resulting !== undefined && e.current < level && e.resulting >= level) ? 1 : 0;
  const owed: Record<string, number> = {
    'production:heat': crossed('temperature', TEMPERATURE_BONUS_FOR_HEAT_1) + crossed('temperature', TEMPERATURE_BONUS_FOR_HEAT_2),
    // Amazonis Planitia's −12 °C plant production (the only map that prints it — its forecast fact is the only plant
    // production a crossing of −12 °C reads as) — the scale-step beat tells it off its chip (`plantBonus`).
    'production:plants': crossed('temperature', TEMPERATURE_BONUS_FOR_PLANT),
    // (One track prints one of the two.)
    [railRowKey({channel: 'stock', resource: RATING_RAIL_KEY})]: Math.max(crossed('venus', VENUS_LEVEL_FOR_TR_BONUS), crossed('venus', VENUS_LEVEL_FOR_AMAZONIS_TR_BONUS)),
  };
  if (Object.values(owed).every((n) => n === 0)) {
    return reactions;
  }
  const out: Array<ResourceTransferSpec> = [];
  for (const spec of reactions) {
    const row = railRowKey(spec);
    const left = owed[row] ?? 0;
    if (left > 0) {
      const take = Math.min(left, spec.amount);
      owed[row] = left - take;
      if (spec.amount > take) {
        out.push({...spec, amount: spec.amount - take});
      }
      continue;
    }
    out.push(spec);
  }
  return out;
}

/**
 * THE WALK ANSWERS ITS OWN RATING (PL-151, TR42 — the class of TR04 / TR12 /
 * TR37). A play whose SHOW step walks the Agenda marker over a TR step pays a
 * rating the landing scene never flies (`heroRewardEffectsOf` hands the walk's
 * icons to the hosted step), and the ruling Greens' M€ for THAT rating is the
 * walk's answer: the walk's seed holds it per TR step (`agendaWalkRail` →
 * `agendaWalkBonuses`) and ticks it a beat after that step's chip has landed.
 * Held here TOO, the M€ row read «committed − the answer − the answer» from the
 * press until the landing's rail let its copy go: a dip of the whole answer,
 * then a tick with no cause on screen (measured: 10 → 6 → 8 → 10 for TR 33, 10 →
 * 4 → 8 → 12 for TR 45). So when the branch walks over a rating and the chain
 * carries no rating of its own, the STOCK M€ answers are the walk's; a
 * production answer stays the chain's. Pure.
 */
export function withoutAgendaWalkAnswers(
  branch: ActionPreviewBranch | undefined,
  cause: ReadonlyArray<ResourceTransferSpec>,
  reactions: ReadonlyArray<ResourceTransferSpec>,
): ReadonlyArray<ResourceTransferSpec> {
  if (branch === undefined || cause.some((spec) => spec.resource === RATING_RAIL_KEY)) {
    return reactions;
  }
  const walksOverRating = branch.steps.some((step) => step.kind === 'agendaWalk' && step.walk.steps.some((s) => s.kind === 'tr'));
  return walksOverRating ? reactions.filter((spec) => !(spec.channel === 'stock' && spec.resource === 'megacredits') && spec.channel !== 'card-resource') : reactions;
}

/**
 * THE PRICE A PLAY TAKES OFF THE RAIL — the rail-spend law (PL-099) at the
 * play door (PL-107, X87 Shipment to Earth): the branch's `cost` chips of a
 * STANDARD resource with no note — a loss the card's EFFECT takes (X87's 3
 * plants and 3 steel, Moss's plant, Local Heat Trapping's heat), never the
 * card's own price (`paid` — the payment panel states it, and it ticks with
 * the landing as it always has) — as `stock` links flying `loss`, in the
 * chips' (printed) order. The same pure reading the action commit makes
 * (`spendLinkSpecs`), narrowed to the rail: a card resource a play spends
 * has no standing source on this door. The landing scene flies them BEFORE
 * THE LIFT — the card still stands in the composer, so each token leaves its
 * row's digits sideways and is absorbed at the printed icon of that resource
 * on the standing card; the row ticks on the departure
 * (`consolePlayedHero.ts` — the shipment beat). `known` is the response's
 * other moves on the rail with the price, minus the rows the links carry,
 * for the diff check the seed makes. Undefined when the play takes nothing
 * off the rail.
 */
/**
 * THE CARD'S PRICE PAID WITH CARD RESOURCES (PL-163, the polish remediation iteration № 1). A floater of Dirigibles
 * paying for a Venus card, a mech of EVA Mechs paying for a Space card: the payment panel's lane spends a resource
 * that lives on ANOTHER card — a counter the player cannot see while the hand stands (the ДОП. РЕСУРСЫ satellite
 * under its glass, the holder in the tableau), so the price changed «with no cause on screen». Its visible DOUBLE is
 * the lane itself — the pay row with the resource's icon (`.con-payrow[data-pay-unit]`), standing in the composer
 * until the card lifts. So the price is a token: born on that row's icon, absorbed into the standing card's printed
 * COST badge, before the lift (the shipment beat — PL-107 — for card resources).
 *
 * One loss per unit, its holder read from the ONE shared table (`CARD_FOR_SPENDABLE_RESOURCE` — the server's own
 * `pay()` spends from exactly that card), its kind from the holder's manifest. `known` carries what else this play
 * moves on the same holder (a gain landing on it, a woken reaction), so the check against the two views is exact.
 * `units` aligns with `reward.cause` (the token's pay row). Pure.
 */
export type PlayCardPrice = {reward: RailReward, units: ReadonlyArray<SpendableCardResource>};

export function playCardPriceReward(
  payment: Payment | undefined,
  otherMoves: ReadonlyArray<ResourceTransferSpec> = [],
): PlayCardPrice | undefined {
  if (payment === undefined) {
    return undefined;
  }
  const cause: Array<ResourceTransferSpec> = [];
  const units: Array<SpendableCardResource> = [];
  for (const unit of SPENDABLE_CARD_RESOURCES) {
    const amount = payment[unit] ?? 0;
    const holder = CARD_FOR_SPENDABLE_RESOURCE[unit];
    const kind = getCard(holder)?.resourceType;
    if (amount <= 0 || kind === undefined) {
      continue;
    }
    cause.push({channel: 'card-resource', resource: cardResourceKey(kind), amount, targetCard: holder, direction: 'loss'});
    units.push(unit);
  }
  if (cause.length === 0) {
    return undefined;
  }
  const holders = new Set(cause.map((spec) => spec.targetCard));
  const known: Record<string, number> = {};
  for (const spec of otherMoves) {
    if (spec.channel === 'card-resource' && spec.targetCard !== undefined && holders.has(spec.targetCard)) {
      const row = `${railRowKey(spec)}@${spec.targetCard}`;
      known[row] = (known[row] ?? 0) + (spec.direction === 'loss' ? -spec.amount : spec.amount);
    }
  }
  return {reward: {cause, reactions: [], known}, units};
}

/**
 * THE PLAY'S PRICE OFF A CARD THE COMPOSER CHOSE (PL-268, TR52 — «remove 2 data from ANY player's card»): a resource
 * the play takes off a card picked in one of the composer's OWN steps — the answered target row stands in the composer
 * (`.con-composer__target`, the card's counter `current → resulting` beside its resource icon) until the card lifts,
 * so it is the price's visible source, exactly as the pay row is for a card-resource payment (PL-163). One spec per
 * picked holder, from the same pure reading the action commit makes (`spendLinkSpecs`) — never the card's own
 * capsule (that is the timeline's). The landing scene verifies each against the two views (the holder may be any
 * seat's) and flies it into the standing card's printed icons before the lift. Pure.
 */
export function playTargetSpendSpecs(
  cardName: CardName,
  branch: ActionPreviewBranch | undefined,
  stepResponses: Readonly<Record<number, unknown>>,
  cardLevel: CardLevelAnswers,
): Array<ResourceTransferSpec> {
  return spendLinkSpecs(cardName, branch, stepResponses, cardLevel)
    .filter((spec) => spec.channel === 'card-resource' && spec.targetCard !== undefined && spec.targetCard !== cardName);
}

export function playSpendReward(
  cardName: CardName,
  branch: ActionPreviewBranch | undefined,
  stepResponses: Readonly<Record<number, unknown>>,
  cardLevel: CardLevelAnswers,
  paid: Payment | undefined,
): RailReward | undefined {
  const cause = spendLinkSpecs(cardName, branch, stepResponses, cardLevel).filter((spec) => spec.channel === 'stock');
  if (cause.length === 0) {
    return undefined;
  }
  return {cause, reactions: [], known: withoutChainRows(actionKnownRailMoves(branch, stepResponses, cardLevel, paid), cause)};
}

/** The rail rows a play's OWN price leaves as a TOKEN (PL-1841 ①): the alloys. M€ stays the row's delta chip. */
export const PLAY_PRICE_TOKEN_ROWS: ReadonlyArray<'steel' | 'titanium'> = ['steel', 'titanium'];

/**
 * THE CARD'S OWN PRICE PAID WITH ALLOYS (PL-1841 ① — PC02 Palladin Shipping: a space event paid with 3 titanium told
 * its price as the titanium row's «−3» chip, the token law of PL-099 never reaching the play door). One LOSS token per
 * alloy row of the payment, flown by the landing scene off the row's digits INTO the standing card's printed cost before
 * the lift, the row ticking on the departure; checked against the two views with every other move of that row KNOWN —
 * the play's own chips and the table's answer on the same row (`answers` — Palladin's +1 titanium), so «5 → 3» reads
 * −3 then +1. M€ is never one (the row's chip stays its cause, the prompt's decision). Pure; undefined — nothing to fly.
 */
export function playAlloyPriceReward(
  branch: ActionPreviewBranch | undefined,
  stepResponses: Readonly<Record<number, unknown>>,
  cardLevel: CardLevelAnswers,
  paid: Payment | undefined,
  answers: ReadonlyArray<ResourceTransferSpec> = [],
): RailReward | undefined {
  if (paid === undefined) {
    return undefined;
  }
  const cause: Array<ResourceTransferSpec> = PLAY_PRICE_TOKEN_ROWS
    .filter((resource) => (paid[resource] ?? 0) > 0)
    .map((resource) => ({channel: 'stock', resource, amount: paid[resource], direction: 'loss'}));
  if (cause.length === 0) {
    return undefined;
  }
  const known = withoutChainRows(actionKnownRailMoves(branch, stepResponses, cardLevel, paid), cause);
  for (const spec of answers) {
    if (spec.channel === 'stock' || spec.channel === 'production') {
      const row = railRowKey(spec);
      known[row] = (known[row] ?? 0) + (spec.direction === 'loss' ? -spec.amount : spec.amount);
    }
  }
  return {cause, reactions: [], known};
}

/**
 * THE PRICE OF A START PLAY (P52 · ledger FH — «the price leaves first»): a prelude's printed price (Industrial
 * Complex's 18 M€, Huge Asteroid's 5) is a `cost` chip of its play preview, and the start queue flies it like the
 * play door's shipment (PL-107): off the rail's row, SIDEWAYS (PL-104), into the card — BEFORE the card's result
 * (PL-099). The table's answer to the same play (Manutech's M€ for the raised M€ line) moves the same row in the same
 * response, so its stock / production moves join the KNOWN moves the two-view check nets out — otherwise the row reads
 * «moved otherwise» and the price ticks with the commit. Pure; undefined — nothing to fly.
 */
export function startPlaySpendReward(
  cardName: CardName,
  branch: ActionPreviewBranch | undefined,
  stepResponses: Readonly<Record<number, unknown>>,
  answers: ReadonlyArray<ResourceTransferSpec> = [],
): RailReward | undefined {
  const reward = playSpendReward(cardName, branch, stepResponses, {}, undefined);
  if (reward === undefined) {
    return undefined;
  }
  const known = {...reward.known};
  for (const spec of answers) {
    if (spec.channel === 'stock' || spec.channel === 'production') {
      const row = railRowKey(spec);
      known[row] = (known[row] ?? 0) + (spec.direction === 'loss' ? -spec.amount : spec.amount);
    }
  }
  return {...reward, known};
}

/**
 * The known moves WITHOUT the rows a chain carries itself: a link's row is the
 * chain's own promise (a gain's as a positive, a loss's as a negative), never
 * a «known» move beside it — the diff check would count it twice.
 */
function withoutChainRows(known: Record<string, number>, chain: ReadonlyArray<ResourceTransferSpec>): Record<string, number> {
  const out = {...known};
  for (const spec of chain) {
    // (Of the cards' counters the known moves count only what a heat split took off one — the chain's own loss there.)
    const offACard = spec.channel === 'card-resource' && spec.direction === 'loss' && spec.targetCard !== undefined;
    if (spec.channel === 'stock' || spec.channel === 'production' || offACard) {
      const row = offACard ? `${railRowKey(spec)}@${spec.targetCard}` : railRowKey(spec);
      // A row the known moves never counted (the RATING — the check reads it from the chain alone, a play's price in
      // rating included) has nothing to net: subtracting the chain's promise from nothing would INVENT a move.
      if (!(row in out)) {
        continue;
      }
      const left = (out[row] ?? 0) - (spec.direction === 'loss' ? -spec.amount : spec.amount);
      if (left === 0) {
        delete out[row];
      } else {
        out[row] = left;
      }
    }
  }
  return out;
}

/**
 * The reward WAVE the shell flies itself (`ActionCommitPlan.specs`) — every
 * transfer of the branch minus what the rail half holds: a timeline's landing
 * on the card is the rail's first link, and a result that follows a SPEND is
 * the chain's last one — never a second chip.
 */
export function commitWaveSpecs(
  source: ActionCommitSource,
  branch: ActionPreviewBranch | undefined,
  stepResponses: Readonly<Record<number, unknown>>,
  rail?: {reward: {cause: ReadonlyArray<ResourceTransferSpec>}},
): Array<ResourceTransferSpec> {
  const cardName = commitHolderOf(source);
  const specs = commitRewardSpecs(source, branch, stepResponses);
  const timeline = cardName === undefined ? undefined : capsuleTimeline(branch);
  const carried = (spec: ResourceTransferSpec) => rail?.reward.cause.some((held) => sameTransfer(held, spec)) === true;
  return specs.filter((spec) => !carried(spec) &&
    !(timeline !== undefined && spec.channel === 'card-resource' && spec.targetCard === cardName && spec.resource === timeline.gain.icon));
}
/**
 * The reward specs the commit wave carries — the SAME extraction the
 * played-card beat uses (`extractPlayRewards`: server-computed preview
 * amounts, never client re-derivations). ALL THREE channels ride: the rail
 * wave (stock/production) AND the card-resource flight to the pre-selected
 * target — an action that puts animals on a card presents the same premium
 * transfer a card PLAY does (one language, every activation door: the
 * ДЕЙСТВИЯ КАРТ commit and the Hydronetwork repeat read this one builder).
 * The transfer framework resolves the landing honestly: the target's own
 * on-screen face when one is painted, else the additional-resources
 * satellite — never a silent counter jump with no flight.
 */
export function commitRewardSpecs(
  source: ActionCommitSource,
  branch: ActionPreviewBranch | undefined,
  stepResponses: Readonly<Record<number, unknown>>,
): Array<ResourceTransferSpec> {
  if (branch === undefined) {
    return [];
  }
  const all = extractPlayRewards({
    cardName: commitHolderOf(source),
    effects: branch.effects ?? [],
    steps: branch.steps ?? [],
    stepResponses,
  });
  return mergeTransferSpecs(all);
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
sessionState('console-action-commit', abortConsoleActionCommit, 630);

// A PRESS THAT DID NOT LAND (refused, lost): what this module armed for it unwinds — declared here, run by the
// transport's ordered pass (architecture v2 — PLAN §5 · L1; the number is its place — `unwindUnlandedPress`).
// The blue-action COMMIT: the activation was rejected — the beat tears down, the composer's CTA unlocks (abortNonce),
// the captures stay.
const pressArm = onPressUnlanded('console-action-commit', abortConsoleActionCommit, 210);
