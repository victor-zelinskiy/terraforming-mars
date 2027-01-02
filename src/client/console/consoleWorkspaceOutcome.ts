/*
 * @console-shared LIVE — console native stands on this file.
 *
 * WORKSPACE OUTCOME CLAIM — the ONE answer to «does an open workspace own the
 * thing that just arrived?».
 *
 * THE PRINCIPLE (project NORTH STAR, see docs/claude/console/workspace-band.md
 * § EMBEDDED OUTCOMES). When the player ENTERS a workspace themselves and
 * starts a flow inside it, every subsequent stage of that flow — the reveal,
 * the drawn cards, the follow-up decision, the result — belongs to that
 * workspace and is presented INSIDE it. A standalone modal is for what the
 * player did NOT open: a board event, another player's turn, a result with no
 * natural parent surface.
 *
 * WHY A CLAIM AND NOT A FLAG. One server response routinely carries a finished
 * effect AND the next prompt (see consolePromptAdmission), and the console has
 * several always-listening presenters — the standalone reveal overlay, the task
 * host, the deck-draw cinematic. Each of them decides on its own whether to come
 * alive. So a workspace cannot simply "stay open": it has to SAY, structurally,
 * that the incoming artifact is its own. That is a claim.
 *
 * THE CLAIM KEY IS THE SERVER'S. Every card-sourced draw already carries
 * `CardDrawRevealSource = {type:'card', cardName}` (DrawCards resolves it from
 * the live analytics scope), and a deck-check result carries `lastReveal.action`.
 * Both name the CARD whose activation produced them — which is exactly what a
 * card workspace knows about itself. Nothing new is sent, nothing is guessed
 * from a title, and no per-card table exists: a card that starts producing cards
 * tomorrow is claimed by construction.
 *
 * Same shape as the two claims that came before it (`boardCardBonusClaimsReveal`,
 * `colonyTradeClaimsReveal`) — a scene that armed itself answers whether a batch
 * is its own — generalized so any workspace can be the claimant.
 */
import {submitInFlight} from '@/client/console/session/pressState';
import {nextTick, reactive, shallowReactive} from 'vue';
import {CardDrawRevealSource, CardIntakeBatchRef, intakeBatchSources} from '@/common/models/CardDrawRevealModel';
import type {ZoomOrigin} from '@/client/console/consoleCardZoom';
import type {WorkspaceFrameKind} from '@/client/console/consoleWorkspaceStack';
import {workspaceFrameKnown, workspaceFrameScope} from '@/client/console/consoleWorkspaceStack';
import {FlowScope, until} from '@/client/console/kernel/flowScope';
import {sessionChild, sessionState} from '@/client/console/session/consoleSession';
import {FlowActor, startFlowActor} from '@/client/console/kernel/flowMachine';
import {CLAIM_HOST_GONE_GRACE_MS, claimMachine} from '@/client/console/consoleWorkspaceClaim';
import {partyTileKey, resolutionTileKey} from '@/client/console/parliament/partyActionKey';
import {embedZoneMounted} from '@/client/console/embedZoneRegistry';
import {registerLivenessRelease} from '@/client/console/consoleLiveness';
import {onPressUnanswered, onPressUnlanded} from '@/client/console/transport/pressUnwind';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';

/**
 * Which workspace holds the claim. A closed union on purpose: every host needs
 * its own embedded presentation, so a new one is a deliberate addition, not a
 * string that silently starts matching.
 *
 * Deliberately a SUBSET of `WorkspaceFrameKind`, not a parallel vocabulary: the
 * claim's end is a workspace's end, so the two have to be the same name (the
 * mapping was once an `if (host !== 'colonies' && host !== 'hydro')` beside a
 * hard-coded `'card-actions'`, which is how a NEW host silently concluded
 * somebody else's workspace — or nobody's).
 */
export type WorkspaceOutcomeHost = Extract<WorkspaceFrameKind,
  /** «Действия карт» → ACTION FOCUS (ConsoleCardActions + ConsoleActionComposer). */
  | 'card-actions'
  /** «КАРТЫ В РУКЕ» → the CARD PLAY. Everything the played card sets off — the
   *  cards it draws, the pick it raises — presents inside the workspace the
   *  player composed the play in, and that workspace does not leave until they
   *  have taken all of it. */
  | 'hand'
  /** The GAME START WORKSPACE — a start card (corporation / prelude) that
   *  draws or picks other cards hosts the follow-up in its own embed zone. */
  | 'start'
  /** The COLONY WORKSPACE — a trade the player confirmed there hosts its
   *  drawn-cards payout (Pluto's income / colony bonuses) in the section's
   *  own embed zone. `sourceCard` carries the COLONY name for this host. */
  | 'colonies'
  /** The HYDRO WORKSPACE — a committed advance hosts the landed stage's card
   *  payout (pos 5 draw-4-keep-2, a repeated action's own draws) in the
   *  track's commit scene. `sourceCard` is the Delta Project for the track's
   *  own rewards, or the repeated CARD for a stage-7 composed action. */
  | 'hydro'>;

/**
 * DOES THE END OF THIS HOST'S OUTCOME END ITS WORKSPACE?
 *
 * A card ACTIVATION and a card PLAY are flows whose workspace exists FOR that
 * flow: once the result has been taken there is nothing left inside them, so
 * they leave and the player lands on the board (the North Star conclusion). The
 * other three are not flows of that shape and must never be concluded by one
 * batch finishing:
 *  · 'start'    — a PHASE, not a flow: the opening decides its own next step;
 *  · 'colonies' — one batch is a LEG of a longer resolution (Pluto's draw →
 *                 discard → the next cube → the track reset);
 *  · 'hydro'    — the advance concludes through its own result stage.
 *
 * A `Record` rather than an exclusion list, so a new host cannot compile until
 * it has answered this question.
 */
const OUTCOME_HOST_CONCLUDES: Record<WorkspaceOutcomeHost, boolean> = {
  'card-actions': true,
  'hand': true,
  'start': false,
  'colonies': false,
  'hydro': false,
};

/** Is this host's workspace OVER when its outcome is? (See the record above.) */
export function outcomeHostConcludesFlow(host: WorkspaceOutcomeHost | undefined): boolean {
  return host !== undefined && OUTCOME_HOST_CONCLUDES[host];
}

/**
 * WHOSE draws this claim answers for.
 *
 *  · 'card'  — EXACTLY the named card. An activation draws for itself, so the
 *    server's attribution and the claim's key are the same name.
 *  · 'chain' — anything a CARD produced while this claim stands. Playing a card
 *    also runs OTHER cards' triggered effects, and the server attributes a draw
 *    to the card whose EFFECT ran: Point Luna's «сыграв метку Земли, возьмите
 *    карту» is attributed to POINT LUNA, never to the Earth-tag card the player
 *    pressed. Keyed on the pressed card alone, that batch matched no claim and
 *    left for a full-bleed viewer over a workspace that had already let go —
 *    which is the whole bug this scope exists for. The window is one submit
 *    wide, and the only card-sourced batch inside it is this play's own chain.
 */
export type WorkspaceOutcomeScope = 'card' | 'chain';

/**
 * What an outcome can BE. The claimant declares which kinds it can host, so a
 * workspace never swallows an artifact it has no surface for (the classic way a
 * prompt strands).
 */
export type WorkspaceOutcomeKind =
  /** `lastReveal` — the deck-check verdict (Search For Life). */
  | 'deck-check'
  /** A `CardDrawRevealModel` batch — cards physically drawn from the deck. */
  | 'draw'
  /** A follow-up card PICK the same activation produced (buy / keep-some). */
  | 'pick'
  /**
   * An OPTIONAL CARD EFFECT the same press triggered — «Марсианский
   * университет: вы разыграли научную метку, сбросить карту и взять новую?».
   *
   * The server marks it structurally (`choiceContext` on a top-level
   * `OrOptions`), and it is the one follow-up family that is not about the
   * cards this press produced but about a card the press WOKE UP. It belongs
   * to the workspace all the same: the player pressed «Разыграть» inside a
   * screen, and every question that press raises is that screen's next stage —
   * otherwise the workspace dissolves and an unrelated-looking window takes
   * its place, which is precisely the break the embedding removes.
   */
  | 'effect'
  /**
   * THE ALTERNATIVE VENUS BOARD'S BONUS the press's Venus step earned (P89 · ledger EE — the owner's law «the bonus is
   * a STEP of the surface where the scale step fired»): the server asks it in the very response that carries the step
   * (`GrantVenusAltTrackBonusDeferred`), and the workspace the press was made in hosts it in its outcome zone — the
   * shell re-homes the ONE `ConsoleVenusBonus` there. Claimed when the preview's Venus chip says the step reaches a
   * bonus cell (`ActionEffect.altVenusBonus` → `branchOutcomeClaimPlan`), optimistically by a play and a trade (their
   * chains are not all previewed); the reconciler keeps it only while the prompt really is the bonus.
   */
  | 'venus-bonus';

/**
 * The live claim. `sourceCard` is the key every predicate matches on; `kinds`
 * bounds what may be claimed; `stage` is observability (the shell's debug
 * readout and the specs read it — no behaviour hangs off it).
 */
export const workspaceOutcomeState = reactive({
  host: undefined as WorkspaceOutcomeHost | undefined,
  /** The CardName whose activation opened this outcome. '' = no claim. */
  sourceCard: '' as string,
  /**
   * Which action variant of `sourceCard` was performed. Part of the COMMITTED
   * DECISION MODEL, which lives here rather than in the surface: collapsing
   * genuinely leaves the workspace (that is the only way the board becomes
   * live and the restore prompt appears), so the component is destroyed and
   * anything it owned would be destroyed with it. Re-opening rebuilds the
   * stage from this state — same card, same variant, same committed phase.
   */
  nodeIndex: 0,
  kinds: [] as ReadonlyArray<WorkspaceOutcomeKind>,
  /** Whose card-sourced draws this claim answers for (see WorkspaceOutcomeScope). */
  scope: 'card' as WorkspaceOutcomeScope,
  /** 'awaiting' — submitted, nothing has arrived yet; 'presenting' — on screen. */
  stage: 'idle' as 'idle' | 'awaiting' | 'presenting',
  /**
   * The CSS selector of the workspace's outcome zone — the teleport target a
   * re-homed presenter lands in. Published by the workspace while that zone is
   * actually in the DOM, and empty otherwise.
   *
   * REACTIVE on purpose: the host's mount is what makes the target real, and a
   * `document.querySelector` in a consumer's computed would not re-run when it
   * appears (computeds track reactive reads, not the DOM). A teleport whose
   * target does not exist yet drops its content on the floor, so this has to be
   * a value the renderer can depend on.
   */
  embedSlot: '' as string,
  /**
   * The NAME of the stage the re-homed surface is showing, as an i18n key —
   * «Покупка», «Добор карт», … Published by the host that embeds, consumed by
   * the WORKSPACE's breadcrumb.
   *
   * This is what makes the flow read as one thing. The embedded surface stops
   * announcing itself («◈ ПОКУПКА» over its own title, detached from
   * everything) and instead hands its name UP, so the workspace can say
   * «ДЕЙСТВИЯ КАРТ › ПОКУПКА · Коммерческая сеть» — same line, same place,
   * same card, one step further along. A surface that titles itself inside
   * someone else's frame is exactly how a stage starts reading as a modal.
   */
  phaseKey: '' as string,
  /**
   * The server's answer has ARRIVED. Published by the shell the moment the
   * artifact exists (a drawn batch, a card prompt) — SEPARATELY from whether
   * it may be shown yet, because the execution beat uses this to decide when
   * to turn the card over.
   */
  answerIn: false,
  /**
   * WHY THE LAST CLAIM WAS RELEASED ('' while a claim stands, or none ever did). A host reads the claim's FALL as «the
   * outcome is over — conclude the flow» (one watcher for every flavour); the one fall that is NOT an ending is
   * `press-unlanded` — the press the claim was placed for never reached the game, so there was no outcome at all and
   * the host stands as it stood (`PRESS_UNLANDED`, below).
   */
  lastRelease: '' as string,
  /**
   * WHO FLIES the claimed batch's arrival: the HOST's own prepared beat (the card-actions composer's `beatstage` +
   * `runBatchArrival`) or the deck-draw SCENE, into the embedded reveal's slots. Derived from the host by default;
   * a card-actions claim raised by a PLAY (RX36 — the law's card drew) names the scene, since no beat stage was
   * prepared for it and a batch nobody flies never arrives.
   */
  arrivalBy: 'host' as 'host' | 'scene',
  /**
   * The EXECUTION BEAT has played out — the card has physically come off the
   * deck, turned over, and settled. Until then the real surface is withheld.
   *
   * This is deliberately NOT a timer. A minimum dwell is just a stall: the
   * screen sits there doing nothing and the player waits on the UI rather than
   * on the game. The time is bought by the ANIMATION instead — the card peels
   * off the pile face-down immediately (a card back needs no data, so this
   * starts at confirm, not at the answer), travels, and turns over only once
   * `answerIn` lands. A fast server flips right after touchdown; a slow one
   * honestly holds the card face-down on the slot, which is a real "being
   * drawn" state rather than a fake delay — and it hides the latency inside a
   * beat the player wanted to watch anyway.
   *
   * Reactive because the hold that consumes it is a render-time predicate.
   */
  beatDone: false,
  /**
   * HOW MANY cards this activation promised, known at SUBMIT time from the
   * branch preview's `cards` gain amount (server-computed — the same numbers
   * the commit wave spends, never a client re-derivation).
   *
   * The batch arrival needs the COUNT before anything can move: the slots, the
   * layout and the focus target are all decided up front, and N flying cards
   * cannot be planned from an answer that has not come back yet. When the
   * answer IS already in (the common case — the beat is deliberately handed
   * off ~460 ms after the confirm) the real batch wins; this is what makes the
   * honest waiting case possible at all instead of a single card that later
   * multiplies. 0 = the preview promised nothing countable.
   */
  expectedCards: 0,
  /**
   * THE ARRIVAL HAS COMPLETED — every card has landed, opened, and the flight
   * proxies have handed over to the real cards.
   *
   * Deliberately LATER than `beatDone`: that one releases the surface (so it
   * can mount and be measured under the still-flying proxies), this one
   * releases the PLAYER. Between the two the real cards are held invisible
   * beneath their proxies, and a focus ring or an «A Взять» hint there would
   * point at an empty slot and accept a press for a card that is not yet
   * there. Every embedded stage gates its input on this.
   */
  arrivalDone: true,
  /**
   * THE CLAIM'S OWN BEAT HAS ALREADY FLOWN THESE CARDS OFF THE PILE.
   *
   * The card-actions composer pulls N cards off `.con-deckstack__pile` into its
   * prepared stage at CONFIRM — before the server has even said what they are —
   * and hands them to whatever surface lands in the zone. One of those
   * surfaces, «посмотри N карт колоды, оставь K», deals its own batch off the
   * SAME pile on mount, because standing on its own that is exactly its job.
   * Hosted, that made TWO flights for one draw with a hole between them: the
   * beat's cards landed, the handoff dissolved them onto slots the arriving
   * surface was holding invisible, and only then did a second batch peel off
   * the deck.
   *
   * PUBLISHED by whoever actually flew, never inferred from the host's name — a
   * beat that never ran (no DOM, a torn-down stage, a degenerate layout) must
   * leave the arriving surface dealing exactly as it does standalone.
   */
  arrivalFlown: false,
});

// ── THE CLAIM'S LIFE IN TIME — one machine in one scope (consoleWorkspaceClaim.ts) ─────────────────────────────────

/*
 * The record above is WHAT the claim is; this is the run that carries it. One claim = one scope with its machine: the
 * three backstops (the execution beat, the arrival, «claimed and nothing came») are states with a bound, and the claim
 * is BOUND TO ITS HOST FRAME'S SCOPE — when the last frame of the host goes (from the live stack, the park or aside for
 * the board: `workspaceFrameScope` is one answer for all three), the claim is told, and a host that does not stand
 * again within the grace releases it. The shell's 1 Hz `releaseOrphanedClaim` and its «known nowhere» predicate are
 * gone: there is no place left to forget.
 *
 * `stage`, `beatDone` and `arrivalDone` of the record are this machine's MIRRORS.
 */
type LiveClaim = {
  scope: FlowScope<'claim'>,
  flow: FlowActor<typeof claimMachine>,
  /** Unsubscribes from the bound host frame's end. */
  offHost: (() => void) | undefined,
  /** A wait for the host to stand (again) is already armed. */
  awaitingHost: boolean,
};

let liveClaim: LiveClaim | undefined;
let claimsRoot: FlowScope<'chain'> | undefined;

function claimsRootScope(): FlowScope<'chain'> {
  claimsRoot = sessionChild(claimsRoot, 'chain', 'claims');
  return claimsRoot;
}

/** The release funnel's guard — a claim that SERVES and whose host stands may not be released (see § the serving probe). */
function releaseGuarded(): boolean {
  return workspaceOutcomeServing() &&
    workspaceOutcomeState.host !== undefined && workspaceFrameKnown(workspaceOutcomeState.host);
}

const claimLogic = claimMachine.provide({guards: {mayRelease: () => !releaseGuarded(), answerOnWire: () => submitInFlight()}});

function mirrorClaim(snapshot: {value: unknown, context: {stage: 'awaiting' | 'presenting'}}): void {
  const regions = (snapshot.value as {live?: {beat?: string, arrival?: string}}).live;
  if (regions === undefined) {
    return;
  }
  workspaceOutcomeState.stage = snapshot.context.stage;
  workspaceOutcomeState.beatDone = regions.beat === 'over';
  workspaceOutcomeState.arrivalDone = regions.arrival === 'open';
}

/**
 * BIND THE CLAIM TO ITS HOST'S FRAME. The frame's scope ending is the event «the host went» — whichever home it went
 * from; a frame of the host's kind standing (again) re-binds (a claim placed a line before its frame is pushed, a
 * workspace re-entered, a claim moved to another host by `rehomeWorkspaceOutcome`).
 */
function bindClaimHost(claim: LiveClaim): void {
  claim.offHost?.();
  claim.offHost = undefined;
  const host = workspaceOutcomeState.host;
  const hostScope = host === undefined ? undefined : workspaceFrameScope(host);
  if (hostScope !== undefined) {
    claim.flow.send({type: 'HOST_BACK'});
    claim.offHost = hostScope.onEnd(() => {
      claim.offHost = undefined;
      if (liveClaim === claim) {
        bindClaimHost(claim);
      }
    });
    return;
  }
  claim.flow.send({type: 'HOST_GONE'});
  if (claim.awaitingHost) {
    return;
  }
  claim.awaitingHost = true;
  void claim.scope.wait(until('a frame of its host stands', () => {
    const now = workspaceOutcomeState.host;
    return now !== undefined && workspaceFrameScope(now) !== undefined;
  }), {
    bound: {ms: CLAIM_HOST_GONE_GRACE_MS * 4, quiet: 'the orphan bound is the machine\'s own'},
    // SYNCHRONOUSLY: the re-bind must not lose a race with the orphan bound armed for the same moment.
    onSettle: (result) => {
      claim.awaitingHost = false;
      if (result.status === 'met' && liveClaim === claim) {
        bindClaimHost(claim);
      }
    },
  });
}

function endClaim(reason: string): void {
  const claim = liveClaim;
  if (claim === undefined) {
    return;
  }
  liveClaim = undefined;
  claim.offHost?.();
  claim.scope.end({how: 'cancelled', reason});
}

/** A claim STARTS (the record's fields are already written): the previous one's run is over, a new one begins. */
function startClaim(gated: boolean): void {
  endClaim('replaced by a new claim');
  const host = workspaceOutcomeState.host;
  const hosted = host !== undefined && workspaceFrameScope(host) !== undefined;
  const scope = claimsRootScope().open('claim', `${host ?? '-'}/${workspaceOutcomeState.sourceCard}`);
  const flow = startFlowActor(scope, claimLogic, {input: {gated, hosted}, endScopeOnDone: false});
  const claim: LiveClaim = {scope, flow, offHost: undefined, awaitingHost: false};
  liveClaim = claim;
  flow.actor.subscribe((snapshot) => {
    if (liveClaim !== claim) {
      return;
    }
    if (snapshot.status === 'done') {
      claimEndedItself(snapshot.context.ended);
      return;
    }
    mirrorClaim(snapshot);
  });
  mirrorClaim(flow.snapshot.value);
  bindClaimHost(claim);
}

/** The machine reached its end by one of ITS OWN bounds — «claimed and nothing came», or its host stayed gone. */
function claimEndedItself(reason: string): void {
  if (reason === 'host-gone') {
    // A CLAIM THAT OWES NOTHING ENDS WITH ITS HOST (#204 — CI's autopilot, the bottle's game 661: Pluto's colony bonus
    // stood answered in the colonies when the generation's scene took the screen into the draft). Its answer is in,
    // its beat played, its cards arrived, and no question of its kinds is asked: a FINISHED story whose host left —
    // nothing is orphaned, so nothing is said. Only a claim still owing something has a question to present elsewhere.
    if (workspaceOutcomeState.answerIn && workspaceOutcomeState.beatDone && workspaceOutcomeState.arrivalDone && !workspaceOutcomeServing()) {
      performRelease('host-left, nothing owed');
      return;
    }
    const host = workspaceOutcomeState.host;
    const card = workspaceOutcomeState.sourceCard;
    const kinds = workspaceOutcomeState.kinds.join(',');
    performRelease('host-gone');
    console.warn(`[workspace-outcome] the claim of «${host}» (${card} [${kinds}]) outlived its host — released; its question presents on its own surface`);
    return;
  }
  performRelease(reason === '' ? 'claim-safety' : reason);
}

/** The shell: the artifact exists — the card may turn over. */
export function markWorkspaceOutcomeAnswerIn(): void {
  if (workspaceOutcomeState.sourceCard !== '') {
    workspaceOutcomeState.answerIn = true;
    // The arrival's backstop is armed from the ANSWER (the surface cannot exist before it does) — once.
    liveClaim?.flow.send({type: 'ANSWER_IN'});
  }
}

/** The execution beat finished (the flight settled, or the backstop fired). */
export function markWorkspaceOutcomeBeatDone(): void {
  workspaceOutcomeState.beatDone = true;
  liveClaim?.flow.send({type: 'BEAT_DONE'});
}

/**
 * RE-ARM the execution beat: a beat whose deal starts LATER than the confirm
 * (TR53 — the price and the «+1» token land on the chosen row first; a search
 * waiting for its answer; the thrown-away cards streaming off the deck first)
 * restarts the beat and its backstop, so a wait longer than the backstop
 * cannot let the batch present over a pull that has not started — or is still
 * in the air.
 *
 * ⚠ THE DUPLICATE CARD (the owner's field report, 2026-11-07 — «Передовые
 * лаборатории»: the drawn card flew onto the slot where the SAME card already
 * stood). The backstop counted from the CLAIM, the deal launched only after the
 * rail half (≈ 2–3 s), so the backstop marked the beat done while the proxies
 * were airborne; every «held while the beat is pending» gate of the shell then
 * teleported the real surface into the zone and the proxy landed on its own
 * double. The backstop guards a flight that never COMPLETES, so it counts from
 * the flight (`markWorkspaceOutcomeArrivalFlown`), never from the press.
 *
 * Only while the claim still AWAITS: a presenting surface is never retracted by
 * a late re-arm (the shell's gates would hold it back out of its zone). A no-op
 * without a claim.
 */
export function rearmWorkspaceOutcomeBeat(): void {
  if (workspaceOutcomeState.sourceCard === '' || workspaceOutcomeState.stage !== 'awaiting') {
    return;
  }
  liveClaim?.flow.send({type: 'REARM_BEAT'});
}

/** Is the execution beat still playing? */
export function workspaceOutcomeBeatPending(): boolean {
  return workspaceOutcomeState.sourceCard !== '' && !workspaceOutcomeState.beatDone;
}

/** The batch has fully arrived (landed, opened, handed over) — input may open. */
export function markWorkspaceOutcomeArrivalDone(): void {
  workspaceOutcomeState.arrivalDone = true;
  liveClaim?.flow.send({type: 'ARRIVAL_DONE'});
}

/** The claim's own beat has physically launched this outcome's cards off the
 *  pile — an arriving surface must not deal them a second time. The beat's
 *  backstop restarts HERE: from now on it guards THIS flight, which settles in
 *  ~1.1–1.6 s — never a clock started at the press that may run out mid-air
 *  (see `rearmWorkspaceOutcomeBeat`). */
export function markWorkspaceOutcomeArrivalFlown(): void {
  if (workspaceOutcomeState.sourceCard !== '') {
    workspaceOutcomeState.arrivalFlown = true;
    rearmWorkspaceOutcomeBeat();
  }
}

/** Did the claiming workspace already fly this outcome's cards? (See the flag.) */
export function workspaceOutcomeArrivalFlown(): boolean {
  return workspaceOutcomeState.sourceCard !== '' && workspaceOutcomeState.arrivalFlown;
}

/**
 * Is a claimed batch still ARRIVING? Embedded stages ask this before they
 * draw a focus ring, name a focused card or accept a press.
 */
export function workspaceOutcomeArrivalPending(): boolean {
  return workspaceOutcomeState.sourceCard !== '' && !workspaceOutcomeState.arrivalDone;
}

/**
 * THE ARRIVAL NAMES ITSELF AS A HOLD — from the moment a beat has physically launched the batch off the pile
 * (`arrivalFlown`) until the handoff opens the gate (`arrivalDone`). In that window the stage stands with its cards
 * on screen and ABSORBS every press by contract (`ConsoleTaskHost.arrivalPending`), and nothing else said so: the
 * readiness probe read «quiet», so a driver's press — and a player's — landed in it and was swallowed (P88 · CI
 * 2026-11-03: the purchase stage's first A lost 3 / 3 on the 4K runner, the slot never picked). NOTIFICATION-ONLY: it
 * holds the feed and tells the probe, never a mandatory surface (the stage it guards IS one). Bounded by the
 * arrival's own 5 s backstop and the registry's ceiling.
 */
registerAnimationHoldSupplier('workspace-outcome-arrival',
  () => workspaceOutcomeState.sourceCard !== '' && workspaceOutcomeState.arrivalFlown && !workspaceOutcomeState.arrivalDone,
  {
    scope: 'notification-only',
    // An arrival that never handed over opens the gate the way its own backstop does (`markWorkspaceOutcomeArrivalDone`):
    // the batch's cards stand in the stage and become takeable — only the arrival's story is cut.
    expire: () => {
      if (workspaceOutcomeState.sourceCard === '' || !workspaceOutcomeState.arrivalFlown || workspaceOutcomeState.arrivalDone) {
        return;
      }
      console.warn(`[workspace-outcome] arrival of ${workspaceOutcomeState.sourceCard}'s batch: outlived its ceiling — ended`);
      markWorkspaceOutcomeArrivalDone();
    },
  });

/** The workspace's outcome zone is mounted (or gone) — publish the target. */
export function setWorkspaceOutcomeSlot(selector: string): void {
  workspaceOutcomeState.embedSlot = selector;
}

/**
 * Retract OUR zone — and only ours. A host leaving (or its zone switching off)
 * clears the slot only while the slot still names ITS selector: a blind
 * `setWorkspaceOutcomeSlot('')` from an `immediate` watcher at mount, or from an
 * unmount, wiped the live zone ANOTHER host had published, and that host has no
 * edge left to republish on — the claimed artifact then renders nowhere.
 */
export function retractWorkspaceOutcomeSlot(selector: string): void {
  if (selector !== '' && workspaceOutcomeState.embedSlot === selector) {
    workspaceOutcomeState.embedSlot = '';
  }
}

/** The zones that stand in the document and never declare themselves — each said once, and read as standing from then on (see `workspaceOutcomeZone`). */
const undeclaredZones = shallowReactive(new Set<string>());
/** …and those met undeclared in this very flush: looked at again at its end. */
const suspectedZones = new Set<string>();

function resetZoneSuspicions(): void {
  undeclaredZones.clear();
  suspectedZones.clear();
}

/**
 * A NODE IN THE DOCUMENT AND NOT IN THE REGISTRY is, nine times in ten, a zone ON ITS WAY OUT: its block is being taken down in this very flush — the directive
 * has let it go, the node goes a step later (the colonies' zone as the player opens a colony's own view, the gate's dense4, 2027-01-02). Handing it out put
 * the surface into a node about to die. So it is no zone NOW, and it is judged when the flush is over: still standing, still silent — a host that forgot
 * `v-embed-zone`; it is said, and read as before the registry (a surface held for ever would be worse than the old race).
 */
function suspectUndeclared(slot: string): void {
  if (suspectedZones.has(slot)) {
    return;
  }
  suspectedZones.add(slot);
  void nextTick(() => {
    suspectedZones.delete(slot);
    if (!undeclaredZones.has(slot) && !embedZoneMounted(slot) && document.querySelector(slot) !== null) {
      undeclaredZones.add(slot);
      console.warn(`[workspace-outcome] UNREGISTERED ZONE ${slot} — the element exists but carries no v-embed-zone`);
    }
  });
}

/**
 * THE ZONE A SURFACE MAY BE TELEPORTED INTO RIGHT NOW — the published selector,
 * but only while a node matching it is MOUNTED (`embedZoneRegistry`), else `''`.
 *
 * Every gate that decides «is the claimed surface's zone ready?» reads THIS,
 * never `embedSlot` raw: a selector outlives its node (a parked host, a `v-if`
 * inside it, a zone rendered after the shell's teleport was patched), and a
 * teleport aimed at a node that is not there drops its content into the shell's
 * own flow for good. Empty = «claimed but not ready» — render nowhere.
 */
export function workspaceOutcomeZone(): string {
  const slot = workspaceOutcomeState.embedSlot;
  if (slot === '' || embedZoneMounted(slot)) {
    return slot;
  }
  // A zone that IS in the document but never declared itself: leaving it, or a host that forgot (`suspectUndeclared`).
  // The static guard (`tests/console/embedZoneGuard.spec.ts`) keeps the second from shipping.
  if (undeclaredZones.has(slot)) {
    return slot;
  }
  if (typeof document !== 'undefined' && document.querySelector(slot) !== null) {
    suspectUndeclared(slot);
  }
  return '';
}

/** WHO wrote the standing name: a surface's own handle, or undefined — the workspace handed it on, nobody's to withdraw. */
let stageNamedBy: object | undefined;

/** The workspace hands the crumb's tail on to the coming stage. A surface names ITS OWN stage by `workspaceOutcomeStageName`. */
export function setWorkspaceOutcomePhase(key: string): void {
  stageNamedBy = undefined;
  workspaceOutcomeState.phaseKey = key;
}

export type WorkspaceOutcomeStageName = {
  /** Name the stage this surface is showing; an empty name withdraws its own. */
  publish(key: string): void;
  /** Withdraw the name — only if it is still the one this surface wrote. */
  retract(): void;
};

/**
 * THE STAGE'S NAME IS WITHDRAWN BY WHO WROTE IT. Two surfaces trade places inside one claim, and the one that comes mounts
 * before the one that goes is gone: a leaving surface that blanked the name blanked its successor's, and the crumb fell back
 * to «ДОБОР КАРТ» over a question about a tile. One handle per surface, made in its set-up.
 */
export function workspaceOutcomeStageName(): WorkspaceOutcomeStageName {
  const me = {};
  const retract = (): void => {
    if (stageNamedBy === me) {
      stageNamedBy = undefined;
      workspaceOutcomeState.phaseKey = '';
    }
  };
  return {
    publish(key: string): void {
      if (key === '') {
        retract();
        return;
      }
      stageNamedBy = me;
      workspaceOutcomeState.phaseKey = key;
    },
    retract,
  };
}

/**
 * A workspace COMMITS an action and claims whatever it produces. Called
 * synchronously at submit time — before the response can land — so no artifact
 * can slip past the claim and open a standalone surface for one frame.
 *
 * `kinds` comes from the branch preview (structural), never from the card's
 * identity: `reveal` present → 'deck-check', a `cards` gain effect → 'draw' +
 * 'pick'. An empty list is a legal no-op claim (nothing to host).
 */
export function claimWorkspaceOutcome(
  host: WorkspaceOutcomeHost,
  sourceCard: string,
  kinds: ReadonlyArray<WorkspaceOutcomeKind>,
  nodeIndex = 0,
  expectedCards = 0,
  scope: WorkspaceOutcomeScope = 'card',
): void {
  if (sourceCard === '' || kinds.length === 0) {
    releaseWorkspaceOutcome('empty-claim');
    return;
  }
  workspaceOutcomeState.host = host;
  workspaceOutcomeState.sourceCard = sourceCard;
  workspaceOutcomeState.nodeIndex = nodeIndex;
  workspaceOutcomeState.kinds = [...kinds];
  workspaceOutcomeState.scope = scope;
  workspaceOutcomeState.stage = 'awaiting';
  workspaceOutcomeState.expectedCards = Math.max(0, Math.floor(expectedCards));
  workspaceOutcomeState.arrivalFlown = false;
  workspaceOutcomeState.arrivalBy = 'host';
  workspaceOutcomeState.answerIn = false;
  workspaceOutcomeState.lastRelease = '';
  claimArm.raise(); // (for THIS press, when a press makes it — pressUnwind.ts)
  beatArm.raise();
  // A new claim is a new RUN (`startClaim`): its execution beat starts owing its minimum time from the confirm — not
  // from when the answer happens to land, or a fast server would shorten the very beat that explains what the action
  // is doing; its «claimed and nothing came» safety starts now; and its input gate starts shut only for a CARD
  // outcome — a deck-check presents in the composer's own slot and must not leave the gate closed behind it.
  startClaim(kinds.includes('draw') || kinds.includes('pick'));
}

/**
 * The claimed artifact is now ON SCREEN inside the workspace.
 *
 * This DISARMS the backstop rather than re-arming it. The timer guards exactly
 * one failure — «claimed, and nothing ever came» — and that question is settled
 * the moment something is on screen. Leaving it armed (or restarting it here)
 * would put a wall clock on the player: read a revealed card for twenty
 * seconds and the claim would drop underneath them, folding the workspace
 * mid-decision. From here the artifact's own lifecycle ends the claim.
 */
export function markWorkspaceOutcomePresenting(): void {
  if (workspaceOutcomeState.sourceCard !== '') {
    // `PRESENTING` settles «claimed, and nothing came» (the safety stands down — a long read never expires the claim
    // under the player) and restarts the ARRIVAL's backstop from here: it covers «the flight never completed», and
    // the flight cannot start before the surface it lands in exists — a play's own cinematic (the card lifting out
    // of the hand, landing on its pile, paying its rewards) legitimately stands between the answer and this moment.
    liveClaim?.flow.send({type: 'PRESENTING'});
  }
}

/**
 * THE CHAIN HAS ANOTHER BATCH QUEUED — the claim STAYS and re-arms for it
 * instead of dying with the batch just taken.
 *
 * One press's causal chain routinely produces SEVERAL drawn batches (a
 * traversal's stage draw and its repeat's own draw; a colony chain's cycles),
 * and the server queues them as separate reveal events. The claim used to end
 * at the first batch's take («the claim ENDS AT THE TAKE»), which was right
 * for a chain of one — and for a chain of two it stranded the second batch:
 * claimless, it failed `workspaceClaimsDrawReveal`, skipped the scene-exit
 * barrier (claim-gated) and rose as the STANDALONE band over the workspace
 * that was still finishing the first batch's exits — small ladder cards, no
 * dim, two batches on one frame (the 20260830201630/1638 defect).
 *
 * Re-arming keeps host / slot / kinds / scope — the identity of the LEASE —
 * and resets only the per-batch arrival lifecycle, so the queued batch waits
 * out the previous exits behind the same barrier and then presents EMBEDDED
 * in the same zone, exactly like its sibling.
 */
export function retainWorkspaceOutcomeForNextBatch(expectedCards = 0): void {
  if (workspaceOutcomeState.sourceCard === '') {
    return;
  }
  workspaceOutcomeState.expectedCards = Math.max(0, Math.floor(expectedCards));
  workspaceOutcomeState.arrivalFlown = false;
  // The next batch is a fresh «claimed, and nothing came yet» question — the same lease awaits again (its safety
  // guards it exactly as it guarded the first one) and its arrival starts over.
  liveClaim?.flow.send({
    type: 'RETAIN',
    gated: workspaceOutcomeState.kinds.includes('draw') || workspaceOutcomeState.kinds.includes('pick'),
  });
}

/**
 * THE STEP ENDED, THE FLOW DID NOT — move a live claim UP to the workspace
 * that was hosting the step.
 *
 * A card can be played INSIDE a hosted step («Эпатажный спонсор» teleports the
 * hand into the Game Start Workspace), and the claim is placed on the DEEPEST
 * host by construction — the hand. But that step's whole purpose is the play,
 * so it unmounts the moment the card lands, several beats BEFORE the play's own
 * follow-up arrives. Released there, the pick the card raised belonged to
 * nobody: it opened as a standalone «ДОБОР КАРТ» band over a start workspace
 * that was still standing, and the deployment — no longer seeing an embedded
 * step — felt free to advance to its next stage ON TOP of it.
 *
 * The honest answer is the same «nearest live unfinished step» law the claim
 * was placed by, applied on the way OUT: the outcome belongs to the next host
 * still on screen, which for a hosted play is the workspace the player never
 * left.
 *
 * ⚠️ THE STAGE IS NOT RESET. It reads as an obvious courtesy — «the artifact is
 * not on screen in the NEW zone yet» — and it is a trap: the zone is published
 * on the claim, so `workspaceOutcomeEmbedded` is TRUE on both sides of the
 * move and never changes. The watcher that would restore `presenting` fires on
 * a CHANGE, so a stage put back to `awaiting` here stays there forever — and
 * `embedPresenting` is what makes the host's zone live, so the surface renders
 * into a zone that is still posed as empty (measured: the pick painted a sliver
 * behind the header). A claim that was on screen stays on screen; it merely
 * moved house.
 */
export function rehomeWorkspaceOutcome(host: WorkspaceOutcomeHost, slot: string): void {
  if (workspaceOutcomeState.sourceCard === '') {
    return;
  }
  workspaceOutcomeState.host = host;
  workspaceOutcomeState.embedSlot = slot;
  // The claim moved house: it is bound to its NEW host's frame from here.
  if (liveClaim !== undefined) {
    bindClaimHost(liveClaim);
  }
}

/*
 * ── THE SERVING PROBE — the guard under every release ───────────────────────
 *
 * THE ONE INVARIANT THIS MODULE OWES THE PLAYER: a claim that is SERVING —
 * answering for a live prompt or a pending batch the server is still holding —
 * may not be released out from under them. Releasing it mid-decision is the
 * whole regression class this guard exists for: the claim falls → the embedded
 * surface loses its suppression of the standalone presenters → the prompt the
 * player was answering re-opens as a full-bleed modal, and the workspace —
 * having lost its `live-outcome` conclusion hold — folds under them.
 *
 * Eighteen call sites release this claim, each deriving its own safety from a
 * different subset of transient flags (an admission-gated computed, a falling
 * edge, a wall clock). The guard inverts that: the RELEASE FUNNEL refuses, and
 * a caller's mis-derivation degrades to a no-op instead of a catastrophe.
 *
 * The probe is INJECTED (the evidence — the raw `waitingFor`, the unconsumed
 * server reveals — lives in the shell), and it must read RAW server facts,
 * never admission-gated computeds: a presentation hold making «held» look like
 * «gone» is precisely the blink this guard absorbs.
 *
 * TWO deliberate bounds keep the refusal from trading one bug for a worse one:
 *  · the guard holds only while the claim's HOST FRAME IS STILL KNOWN (live or
 *    parked). A host genuinely gone has no zone coming back, so refusing there
 *    would strand the prompt NOWHERE (the claim suppresses the standalone
 *    band) — the modal is the honest degrade for a truly dead host;
 *  · a refusal RE-ARMS the 20 s safety, so a claim whose serving later ends
 *    with nobody left to release it is still cleaned up — the net keeps
 *    re-checking instead of dying with its first refusal.
 */
let servingProbe: (() => boolean) | undefined;

/** The shell registers the one probe; tests inject their own. `undefined`
 *  disarms the guard (releases behave as before registration). */
export function setWorkspaceOutcomeServingProbe(probe: (() => boolean) | undefined): void {
  servingProbe = probe;
}

/** Is the live claim SERVING right now — a live prompt of a claimed kind, or a
 *  pending batch it answers for? False with no claim or no registered probe. */
export function workspaceOutcomeServing(): boolean {
  return workspaceOutcomeState.sourceCard !== '' &&
    servingProbe !== undefined && servingProbe();
}

/**
 * DIAGNOSTIC — WHO performed the LAST release, for the e2e lifecycle probes
 * (`__conColonyDiag`). A wrong release is a one-frame event that took three
 * instrumented e2e runs to localize once; a symbolic reason at each call site
 * names the culprit on the first look (a stack is minified in prod builds).
 */
export let lastOutcomeReleaseStack = '';

/** DIAGNOSTIC — the last release the guard REFUSED (kept separate from
 *  `lastOutcomeReleaseStack` so probes asserting on performed releases keep
 *  reading performed releases). */
export let lastOutcomeReleaseRefusal = '';

/**
 * Drop the claim (the stage folded, the outcome was acknowledged, unmount).
 *
 * GUARDED (see the serving probe above): a claim serving a live prompt/batch
 * whose host frame still stands is NOT released — the call returns `false`
 * and the caller's flow must treat the claim as still owned. `force` is
 * reserved for the ANSWERING paths — the take of the last card and the full
 * reset — where the artifact being consumed is itself the licence.
 */
// THE LIVENESS ARBITER'S RUNG (rank 20): a claim standing while the player cannot act is released WITH FORCE — the
// serving probe's refusal is exactly the lock the arbiter is cutting; the artifact it held falls to the standalone
// presenter (still SEEN), and the host's conclusion runs on the claim's falling edge.
registerLivenessRelease({
  rank: 20,
  name: 'workspace-outcome',
  release: () => {
    if (workspaceOutcomeState.sourceCard === '') {
      return '';
    }
    const what = `${workspaceOutcomeState.host}/${workspaceOutcomeState.sourceCard} [${workspaceOutcomeState.kinds.join(',')}] ${workspaceOutcomeState.stage}`;
    releaseWorkspaceOutcome('liveness', {force: true});
    return `released ${what}`;
  },
});

export function releaseWorkspaceOutcome(reason = 'unspecified', opts?: {force?: boolean}): boolean {
  if (opts?.force !== true && releaseGuarded()) {
    lastOutcomeReleaseRefusal = `refused:${reason} @${typeof performance !== 'undefined' ? Math.round(performance.now()) : 0}`;
    // The net re-arms: if the serving ends with nobody left to release the
    // claim, the safety re-checks — and is itself refused for as long as the
    // player is genuinely still being asked.
    liveClaim?.flow.send({type: 'REFUSED'});
    return false;
  }
  performRelease(reason);
  return true;
}

/** THE RELEASE — the claim's run ends (its scope, its machine, its bounds) and the record is clean. */
function performRelease(reason: string): void {
  lastOutcomeReleaseStack = `${reason} @${typeof performance !== 'undefined' ? Math.round(performance.now()) : 0}`;
  // (Written BEFORE the claim falls: the hosts' reactions to the fall read it.)
  workspaceOutcomeState.lastRelease = reason;
  endClaim(`released: ${reason}`);
  workspaceOutcomeState.answerIn = false;
  workspaceOutcomeState.beatDone = false;
  workspaceOutcomeState.expectedCards = 0;
  workspaceOutcomeState.arrivalDone = true;
  workspaceOutcomeState.arrivalFlown = false;
  workspaceOutcomeState.arrivalBy = 'host';
  workspaceOutcomeState.host = undefined;
  workspaceOutcomeState.sourceCard = '';
  workspaceOutcomeState.nodeIndex = 0;
  workspaceOutcomeState.kinds = [];
  workspaceOutcomeState.scope = 'card';
  workspaceOutcomeState.stage = 'idle';
  workspaceOutcomeState.embedSlot = '';
  workspaceOutcomeState.phaseKey = '';
  stageNamedBy = undefined;
}

/** The reason of the one release that is not an ending (`workspaceOutcomeState.lastRelease`). */
export const PRESS_UNLANDED = 'press-unlanded';

/**
 * THE PRESS THE CLAIM WAS PLACED FOR DID NOT LAND — refused, lost on the network, never answered. A claim is placed
 * synchronously at the submit, «before the response can land», and waits for the answer's artifact; with no answer
 * there is nothing to wait for. It used to stand `awaiting` to its twenty-second safety — a dead end the wait graph
 * named (`wait-graph/dead-end/claim:hand` · `claim:start` — «server: the claimed answer cannot come») — and its fall
 * then read as a FINISHED flow: the workspace the player was re-doing their move in folded under them, or its host
 * had gone meanwhile (`workspace-outcome/host-gone/…`). FREEZE ZERO, stage 4 — the fault pass.
 *
 * Only the claim that waits for THAT answer: still `awaiting`, the answer not in. A claim whose artifact exists (an
 * earlier press's batch still arriving, an outcome on stage) is another press's and is not touched — while a submit
 * is on the wire no other can be (the funnel refuses it without ever reaching this pass).
 */
export function unwindUnlandedClaim(): boolean {
  if (workspaceOutcomeState.sourceCard === '' || workspaceOutcomeState.stage !== 'awaiting' || workspaceOutcomeState.answerIn) {
    return false;
  }
  // FORCED: the serving probe guards a claim that answers for something LIVE — this one answers for a press that never was.
  return releaseWorkspaceOutcome(PRESS_UNLANDED, {force: true});
}
// (After the commit's own rollback and the hand-off's wait — `consoleActionCommit` 210, `awaiting-handoff` 215: the
// composer is editable again by the time the claim's fall reaches its host. And never for an answer that arrived
// unreadable — the move was made, the re-fetched view brings the claimed artifact by its own road.)
// (Many claims are made with no press: adopted from a view, taken as a bonus is entered.)
const claimArm = onPressUnanswered('workspace-outcome-claim', unwindUnlandedClaim, 216, {withoutPress: true});

/**
 * …AND THE BEAT IT WAITED BEHIND IS OVER WITH THE PRESS. The claim outlives an answer that arrived unreadable (above) — but every scene armed for that
 * press has just been unwound, so the «this action is happening» beat its surface is withheld for will never play, nor say it has. Left to the beat's
 * own backstop the question stood on no surface for two and a half seconds, under a hand that offered to play its cards (the gate's wire5, 2027-01-02:
 * the play of WG Project, its answer cut in the middle).
 */
function endUnplayedBeat(): void {
  if (workspaceOutcomeBeatPending()) {
    markWorkspaceOutcomeBeatDone();
  }
}
const beatArm = onPressUnlanded('workspace-outcome-beat', endUnplayedBeat, 217, {withoutPress: true});

/** The kinds a claim holds for a QUESTION the press's chain may still ask — never an artifact already on its way. */
const CHAIN_QUESTION_KINDS: ReadonlySet<WorkspaceOutcomeKind> = new Set<WorkspaceOutcomeKind>(['pick', 'effect', 'venus-bonus']);

/**
 * THE PRESS'S CHAIN IS OVER — the claim keeps its ARTIFACTS, never its QUESTIONS (the owner's field lock of
 * 2026-11-02, game-pdb745eb: «Обсерватория Лагранжа» as the second action).
 *
 * A `'chain'` claim answers for one press's causal chain, and the window it was designed for is one submit wide. Its
 * ARTIFACTS legitimately outlive that window — the drawn card still flying into the hand keeps the claim alive — and
 * that is exactly how its QUESTION kinds outlived it too: the turn passed (the server asked the player nothing),
 * another seat placed an ocean, and the player's Neptunian Power Consultants asked «pay 5 M€?» — a decision of ANOTHER
 * seat's chain, adopted as the play's stage «ЭФФЕКТ». Asked off-turn, it was announced (the plate waits for A), the
 * plate stands only on the board home, the workspace «served» the question, so nothing ever showed it: an empty
 * committed hand with no way out.
 *
 * The server asks a player one thing at a time and asks every question of their own chain BEFORE the turn leaves
 * them, so «the server asks nothing» and «the server asks off-turn» are the two structural ends of the chain. From
 * either on, the claim admits no question (`pick` · `effect` · `venus-bonus`); its draws / verdict still land where
 * they were going. Returns whether anything was dropped.
 */
export function closeWorkspaceOutcomeChain(reason: string): boolean {
  if (workspaceOutcomeState.sourceCard === '') {
    return false;
  }
  const kept = workspaceOutcomeState.kinds.filter((k) => !CHAIN_QUESTION_KINDS.has(k));
  if (kept.length === workspaceOutcomeState.kinds.length) {
    return false;
  }
  workspaceOutcomeState.kinds = kept;
  lastChainClose = `${reason} @${typeof performance !== 'undefined' ? Math.round(performance.now()) : 0}`;
  return true;
}

let lastChainClose = '';
/** Diagnostics: why and when the last claim's chain was closed. */
export function workspaceOutcomeLastChainClose(): string {
  return lastChainClose;
}

/**
 * THE OPENING's RETURN WAITS BEHIND THIS WORKSPACE's OUTCOME (`undefined` — behind nobody's).
 *
 * A bonus-action window of the opening («Фора»: two ordinary actions in the middle of the preludes) hands the screen
 * to an ordinary workspace; the answer that ENDS the window is the very one that carries that workspace's outcome —
 * a deck check's verdict, a drawn batch, a colony's payout — and the next question of the opening with it. The
 * outcome is the player's to read first: the start's frame stays off the stack until the claim lets go (the take,
 * the reconciler, the claim's own backstop — bounded by construction).
 *
 * ONE ANSWER FOR TWO READERS: `startController.startFrameLive` (the frame does not come back yet) and the question's
 * facts (`servingOwnerOf`: the start owns the question and WAITS — the press is the outcome's). They were one
 * condition written once and known to the first reader alone: the one-owner measure read «the start serves» over a
 * verdict the player was reading (`pad-MISS:sheet:cardActions`, the third hundred's game 906, 2026-11-25).
 */
export function startReturnBehindOutcome(): WorkspaceOutcomeHost | undefined {
  const host = workspaceOutcomeState.host;
  return host !== undefined && host !== 'start' && workspaceOutcomeState.sourceCard !== '' &&
    !workspaceFrameKnown('start') && workspaceFrameKnown(host) ? host : undefined;
}

/** Is ANY workspace holding a claim right now? */
export function workspaceOutcomeClaimed(): boolean {
  return workspaceOutcomeState.sourceCard !== '';
}

/** Does the live claim admit this kind of outcome? */
export function workspaceOutcomeAdmits(kind: WorkspaceOutcomeKind): boolean {
  return workspaceOutcomeState.sourceCard !== '' && workspaceOutcomeState.kinds.includes(kind);
}

/**
 * Does an open workspace own this DRAWN batch? True only for a card-sourced
 * draw naming the claimed card — a tile bonus, a colony bonus, a global-parameter
 * reward and an untagged draw all stay with their own presenters.
 */
/**
 * The claiming workspace flies its OWN arrival beat for this batch — the
 * deck-draw scene must step aside (two flights for one card would aim at two
 * places). ONLY the card-actions composer owns such a beat (its prepared
 * `beatstage` + runBatchArrival); the START host deliberately has none — the
 * deck-draw scene SERVES it, flying the cards from the HUD pile into the
 * embedded reveal's own slots.
 */
export function workspaceClaimOwnsArrival(batch: CardIntakeBatchRef | undefined): boolean {
  return workspaceClaimsDrawRevealBatch(batch) && workspaceOutcomeState.host === 'card-actions' &&
    workspaceOutcomeState.arrivalBy !== 'scene';
}

/** The live claim's batch is flown by the deck-draw SCENE, whatever its host (a play's claim under card-actions). */
export function markWorkspaceOutcomeArrivalByScene(): void {
  if (workspaceOutcomeState.sourceCard !== '') {
    workspaceOutcomeState.arrivalBy = 'scene';
  }
}

export function workspaceClaimsDrawReveal(source: CardDrawRevealSource | undefined): boolean {
  if (!workspaceOutcomeAdmits('draw')) {
    return false;
  }
  // AN UNATTRIBUTED DRAW BELONGS TO THE OPEN WORKSPACE.
  //
  // The server names a draw's source from the running event scope, and not
  // every effect establishes one — a corporation's mandatory first action
  // calls `drawCard` outside any scope, so its batch arrives with NO source
  // at all (Celestic: «reveal until 2 floater cards»). Keyed on a NAME match
  // alone, that batch belonged to nobody and fell back to the standalone
  // full-bleed reveal — over an open workspace whose whole contract is to
  // host exactly this. A sourceless batch has no other owner by construction
  // (every presenter that competes for one — the tile bonus, the colony
  // payout, the global-parameter reward — is identified BY its source), so
  // «a workspace is open ⇒ the workspace takes it» is not a guess here, it
  // is the only reading available.
  if (source === undefined) {
    return true;
  }
  // A PARTY ACTION'S draw (Turmoil Redux — the Reds' «draw 2, discard 2»):
  // the server names the party whose action drew, and the action centre's
  // party stage claims under the party's own key. Same law as a card: the
  // server's attribution and the claim's key are one name.
  //
  // …AND A PARTY'S OR A LAW'S PASSIVE ANSWERING THE PRESS IS THE PRESS'S CHAIN (2026-10-25 — the owner's «parliament
  // behaves unlike the rest of the UI» sweep): Mars First's «a city → draw 1 card» fires inside a card play / a
  // standard project and the server names the PARTY as the draw's source. A 'chain' claim answers for every effect the
  // press woke (a triggered CARD effect already rides it), so the party's answer is hosted where the press was made —
  // keyed on the party alone it belonged to nobody and rose as a full-bleed reveal over the workspace.
  if (source.type === 'party') {
    return partyTileKey(source.party) === workspaceOutcomeState.sourceCard || workspaceOutcomeState.scope === 'chain';
  }
  // THE ENACTED RESOLUTION'S action drew (Open IP Trade): the server names the
  // law, the action centre's stage claims under the law's own key (a law's passive answering a press rides the chain).
  if (source.type === 'resolution') {
    return resolutionTileKey(source.resolution) === workspaceOutcomeState.sourceCard || workspaceOutcomeState.scope === 'chain';
  }
  if (source.type !== 'card') {
    return false;
  }
  // A 'chain' claim answers for the whole causal chain of one press — the
  // server names the card whose EFFECT drew, which for a triggered effect is
  // not the card the player pressed (see WorkspaceOutcomeScope).
  return workspaceOutcomeState.scope === 'chain' ||
    source.cardName === workspaceOutcomeState.sourceCard;
}

/**
 * A PARLIAMENT source the live claim hosts only through its CHAIN — a party's or a law's passive answering the press
 * (`workspaceClaimsDrawReveal` above), not the party / law whose own action the workspace carries. Such a batch stands
 * in a workspace whose stage shows another object (the played card), so its head has to NAME where the cards came
 * from (`revealStageHead` · `foreignSource`). Cards, colonies and the board keep their own readings.
 */
export function revealSourceForeignToClaim(source: CardDrawRevealSource | undefined): boolean {
  if (workspaceOutcomeState.sourceCard === '' || source === undefined) {
    return false;
  }
  if (source.type === 'party') {
    return partyTileKey(source.party) !== workspaceOutcomeState.sourceCard;
  }
  if (source.type === 'resolution') {
    return resolutionTileKey(source.resolution) !== workspaceOutcomeState.sourceCard;
  }
  return false;
}

/**
 * Does the live claim answer for a batch of THIS source, whatever its shape —
 * the ONE join of the two batch-claim predicates. Every witness that asks «is
 * this batch ours?» (the serving probe's batch half, the reconciler's pending
 * arms) must ask by SOURCE through this, never by presence: «a batch exists»
 * is a strict superset of «a batch of ours exists», and the two diverge on
 * exactly the batches that have their own presenters — a tile bonus, a
 * foreign colony payout, a global-parameter reward. Counting one of those as
 * ours is how a Venus-scale draw wedged a card play's workspace shut: the
 * release funnel refused against a batch the claim could never host, and the
 * flow's conclusion held `live-outcome` until the 20 s backstop.
 */
export function workspaceClaimsRevealSource(source: CardDrawRevealSource | undefined): boolean {
  return workspaceClaimsDrawReveal(source) || workspaceClaimsColonyReveal(source);
}

/*
 * ── THE BATCH IS THE UNIT («ОДНО ДЕЙСТВИЕ — ОДИН ЗАБОР», Ф2 of the card-intake law, 2026-10-26) ──
 *
 * A batch now carries SEVERAL causes (`segments`): the played card's own draw beside the cell its tile landed on,
 * the Olympus Conference's card beside the Mars University's. The claim answers for the BATCH when ANY segment is
 * the workspace's — the press that opened the workspace is what produced every one of them, and a batch that
 * presented half in the workspace and half on the board would be two takes for one press. Every witness that has
 * a batch at hand asks THESE; the per-source forms above stay for the readers that genuinely hold one source.
 */
export function workspaceClaimsDrawRevealBatch(batch: CardIntakeBatchRef | undefined): boolean {
  return batch !== undefined && intakeBatchSources(batch).some((source) => workspaceClaimsDrawReveal(source));
}

export function workspaceClaimsColonyRevealBatch(batch: CardIntakeBatchRef | undefined): boolean {
  return batch !== undefined && intakeBatchSources(batch).some((source) => workspaceClaimsColonyReveal(source));
}

/** Does the live claim answer for THIS batch, by any of its causes — the batch form of `workspaceClaimsRevealSource`. */
export function workspaceClaimsRevealBatch(batch: CardIntakeBatchRef | undefined): boolean {
  return batch !== undefined && intakeBatchSources(batch).some((source) => workspaceClaimsRevealSource(source));
}

/**
 * Does an open workspace own this COLONY-sourced batch? The colony analogue
 * of `workspaceClaimsDrawReveal`: a trade or a build the player confirmed
 * claims its own drawn payout (Pluto), keyed on the server's own
 * `CardDrawRevealSource {type:'colony', colonyName}` — an OPPONENT's trade
 * granting the viewer a colony bonus stays with the standalone presenters
 * (the claim only exists between the player's own confirm and its outcome).
 *
 * DELIBERATELY NOT PINNED to `host === 'colonies'`. The claim's key is the
 * NAME MATCH plus the claim's own narrowness, and the host is where it
 * PRESENTS — which can lawfully move: a Pluto build made during a start-flow
 * bonus action has its colonies frame truncated by the start workspace's
 * return in the very response that carries the payout, and the claim then
 * re-homes to the start's own zone (`consoleOutcomeAdoption`). Pinned, the
 * re-homed claim stopped answering for its own batch and the payout rose as
 * the standalone «Получены карты» band over the workspace that owned it.
 *
 * …AND A BONUS A CARD PAID IS THAT CARD'S (`via`). «Gain all your colony
 * bonuses» (TR23 Habitat Science's action, Productive Outpost's play) pays a
 * colony's printed bonus OUTSIDE any trade, and the server names the paying
 * card on the batch — `{type: 'colony', colonyName, via}`. The key is then
 * the CARD (`via === sourceCard`), the same name the workspace claimed under
 * at the press: the batch presents in the workspace the card was pressed in,
 * and the colony's own workspace never answers for it. A colony batch WITHOUT
 * `via` (a trade, a build, a foreign trade's delivery) keeps the colony's
 * name as its key — a card's claim does not reach it.
 */
export function workspaceClaimsColonyReveal(source: CardDrawRevealSource | undefined): boolean {
  if (!workspaceOutcomeAdmits('draw') || source?.type !== 'colony') {
    return false;
  }
  return source.via !== undefined ?
    source.via === workspaceOutcomeState.sourceCard :
    source.colonyName === workspaceOutcomeState.sourceCard;
}

/**
 * Does an open workspace own this DECK-CHECK result? `action` is
 * `lastReveal.action` — the acting card's name.
 *
 * SCOPE applies here exactly as it does to a draw. A REPEAT flow (Project
 * Inspection played from the hand, the Hydronetwork's stage-7 copy) commits one
 * card and the server attributes the verdict to the card whose action actually
 * ran — «Поиски жизни», never «Проверка проекта». Keyed on the name alone that
 * batch matched no claim and left for the full-bleed modal over the very
 * workspace whose press had produced it; a 'chain' claim answers for everything
 * one press set off, and its window is one submit wide.
 */
export function workspaceClaimsDeckCheck(action: string | undefined): boolean {
  return workspaceOutcomeAdmits('deck-check') &&
    action !== undefined &&
    (workspaceOutcomeState.scope === 'chain' || action === workspaceOutcomeState.sourceCard);
}

/**
 * Does an open workspace own the follow-up card PICK the server just raised?
 *
 * Unlike the two above, a prompt carries NO source attribution — the server has
 * no reason to tag a `SelectCard` with the card that caused it. What makes this
 * safe is the claim's own narrowness: it exists only between a workspace's
 * submit and its outcome, it is admitted only for an action whose preview
 * PROMISED cards, and it covers exactly one prompt family. A placement, a
 * payment, an OrOptions branch — anything else the same response may carry —
 * is untouched and routes normally.
 */
export function workspaceClaimsPick(): boolean {
  return workspaceOutcomeAdmits('pick');
}

/**
 * Does an open workspace own the optional EFFECT DECISION the server just
 * raised? Same shape — and same safety — as `workspaceClaimsPick`: a
 * `choiceContext` carries no attribution to the card the player PRESSED (the
 * asking card is a third one entirely — Mars University answering somebody
 * else's science tag), so what makes this honest is the claim's narrowness. It
 * exists only between a workspace's submit and its outcome, and one press's
 * whole causal chain is exactly what a `'chain'` claim answers for.
 *
 * The CALLER still has to check that the prompt really is a decision this
 * console can present (`buildEffectDecision`): claiming a shape with no
 * embedded surface would suppress the standalone one and show the player
 * nothing at all.
 */
export function workspaceClaimsEffect(): boolean {
  return workspaceOutcomeAdmits('effect');
}

/** Does an open workspace own the alternative Venus board's bonus its press raised? (Same narrowness as the two above.) */
export function workspaceClaimsVenusBonus(): boolean {
  return workspaceOutcomeAdmits('venus-bonus');
}

/** Full reset (game switch / test cleanup). Forced: nothing survives it. */
export function resetWorkspaceOutcome(): void {
  releaseWorkspaceOutcome('reset', {force: true});
}

/**
 * THE PHYSICAL ORIGIN of the workspace's SOURCE card — one resolver, every
 * host that offers `L3 Источник`.
 *
 * The source card is a real object on screen: the action composer's hero
 * column holds it for the whole flow. So L3 must LIFT THAT CARD into the
 * fullscreen (the zoom motion holds its slot empty for the duration —
 * `.con-zoom-hold`), never open a second copy beside it. A textual origin
 * did exactly that: the hero stayed in its column while an identical card
 * rose in the middle of the screen, which reads as two of the same card and
 * breaks the console's physicality rule.
 *
 * Standalone hosts (a reveal the player did not open a workspace for) have no
 * composer on screen: `resolve` returns null and the viewer degrades to the
 * documented textual entrance by itself — one call site, both worlds.
 */
export function workspaceSourceZoomOrigin(name: string): ZoomOrigin {
  return {
    kind: 'physical',
    resolve: () => {
      if (typeof document === 'undefined' || name === '') {
        return null;
      }
      const key = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ?
        CSS.escape(name) : name.replace(/"/g, '\\"');
      // EVERY host that offers `L3 Источник`, in the order the card can be
      // standing in one of them. The card-actions composer holds it in its
      // hero column; the START workspace holds it in the step's source seat —
      // and that second one was missing, so a draw hosted by the start scene
      // degraded to the TEXTUAL entrance: the viewer rose out of nowhere while
      // the seat kept its card, and the player saw two of the same card. The
      // whole point of a physical origin is that there is only ever one.
      // The PARLIAMENT's sitting (Turmoil Redux) holds the enacted resolution
      // on its reward stage's hero slot while a hosted step stands — and in
      // the government the rest of the time (ONE instance, teleported) —
      // keyed `resolution:<id>`, the face every parliament surface slots by.
      return document.querySelector<HTMLElement>(
        `[data-motion-surface="action-composer"] [data-zoom-slot="${key}"]`) ??
        document.querySelector<HTMLElement>(
          `[data-parl-sit-hero] [data-zoom-slot="${key}"]`) ??
        document.querySelector<HTMLElement>(
          `.con-parl [data-parl-gov-carry] [data-zoom-slot="${key}"]`) ??
        document.querySelector<HTMLElement>(
          '[data-embed-source-slot] :is(.card-container, .pcard)');
    },
  };
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
sessionState('workspace-outcome', resetWorkspaceOutcome, 370);
sessionState('workspace-outcome-zones', resetZoneSuspicions, 371);
