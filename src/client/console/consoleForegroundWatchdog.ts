/**
 * @console-shared LIVE — console native stands on this file, so it is NOT covered
 * by the desktop-UI deprecation. Full quality bar applies (tests, guards, i18n).
 *
 * FOREGROUND WATCHDOG — the ONE answer to "the console says it is busy, but is
 * anything actually on screen?".
 *
 * THE BUG CLASS IT CLOSES. Every surface that can hold the player back does so
 * through a CLAIM: a `mandatory-choice` lease, a derived module flag
 * (`hasVisibleReveal`, `botTurnReviewState.open`), or one of the shell's raw
 * admission signals (`consoleRevealMode`, `playedHeroHolding()`, `deckDrawHolds()`
 * …). Not one of them was ever checked against what is RENDERED, and only the
 * animation-hold registry had a ceiling. So any desync between a claim and its
 * surface's real mount gate froze the game outright:
 *
 *   - the shell's lease predicate is a strict SUPERSET of the task host's `v-if`
 *     (it ignores `taskHeldForWorkspace`, `effectDecisionActive`, … and both
 *     <Teleport>s, which silently drop their content on a stale selector);
 *   - `hasVisibleReveal()` blocks on `some(!dismissed)` while the overlay mounts
 *     on a strictly narrower predicate (`!playedHeroHolds`, `revealHeldForWorkspace`,
 *     the headless single-card mode);
 *   - `admits('host')` reads the raw scene predicates, so the documented 35 s
 *     animation ceiling never protected prompt ADMISSION at all.
 *
 * The player's symptom is always the same and always terminal: «СОБЫТИЯ В
 * ОЧЕРЕДИ +N» pinned on the board home with nothing beside it, no prompt, every
 * verb answering «Сначала завершите текущее действие» — and the leak detector's
 * own amber guard disarmed, because a held announce gate counts as "served".
 * Only a page reload cleared it.
 *
 * THE RULE (`presentationStalled`, pure): a hold on the player's progress must
 * be backed by something actually on screen. Claimed + nothing rendered +
 * something waiting = stale, and stale claims are EXPIRED (never force-closed:
 * the holder keeps its own release token, and any claim raised afterwards is
 * honest by construction and counts again immediately).
 *
 * WHY DOM EVIDENCE AND NOT A TIMER. A claim may legitimately stand for minutes —
 * a modal the player is reading is not a bug. Rendered-ness is the only honest
 * discriminator, and the leak detector already does exactly one querySelector
 * pass per tick, so this rides on it instead of adding a second clock.
 *
 * RECOVERY NAMES ITSELF (the "no silent loss" invariant): every recovery warns
 * with the exact claims it expired, and raises one short player-facing notice.
 * A watchdog that heals invisibly would have hidden this bug instead of it being
 * reported.
 */
import {reactive} from 'vue';
import {AdmissionSignals} from '@/client/console/consolePromptAdmission';
import {presentationStalled} from '@/client/components/presentation/presentationPolicy';
import {
  activeAnimationHoldLabels,
  animationHoldCount,
  blockingAnimationHoldCount,
  expireActiveAnimationHolds,
  oldestAnimationHoldAgeMs,
  refreshAnimationHolds,
} from '@/client/components/presentation/animationHold';
import {auditReactivity} from '@/client/components/presentation/reactivityWitness';
import {
  currentBlockReason,
  expireForegroundHolds,
  foregroundHoldLabels,
  foregroundLeaseHolders,
  isMandatoryPromptsHeld,
} from '@/client/components/presentation/presentationFlow';
import {
  acknowledgeFlowHoldingCards,
  pendingSummary,
  promoteFromQueue,
} from '@/client/components/notifications/notificationState';
import {registerLivenessRelease} from '@/client/console/consoleLiveness';
import {pageNow} from '@/client/console/kernel/flowClock';

/** The admission signals the watchdog may expire (never `announceGate`). */
export type GuardableAdmissionSignal = Exclude<keyof AdmissionSignals, 'announceGate'>;

/**
 * `announceGate` is deliberately NOT expirable. It is not a cinematic that can
 * leak — it is the player's own pending press, and silently dropping it would
 * fling open the very surface the gate exists to announce first. When the gate
 * is what strands the prompt, the honest recovery is to clear whatever is
 * hiding its announcement card, which is exactly what expiring the OTHER claims
 * does (`mandatoryAnnounceVisible` waits on the animation / presentation holds).
 */
const GUARDABLE: ReadonlyArray<GuardableAdmissionSignal> = [
  'revealOpen', 'revealPending', 'playedHero', 'tileHero',
  'cardArrival', 'boardBonus', 'cardDiscard', 'presentation', 'anyAnimation',
];

/**
 * The signals that MIRROR A CINEMATIC — a scene's raw predicate (a hero
 * landing, a tile landing, a deck deal / a hand delivery, the board card-bonus
 * lift, a discard flight). Such a signal is honest for exactly as long as its
 * scene is, and every scene registers an animation hold with its own named
 * ceiling. So while a LIVE hold stands behind it — and that hold is younger
 * than every flow's own safety (`ANIMATION_STALL_GRACE_MS`) — the signal is a
 * working cinematic, not a stuck flag, and the DOM evidence is not yet
 * meaningful: a card flying into the dock is painted on a flight layer, which
 * is not a SERVING surface, so «nothing rendered» reads true the whole flight.
 *
 * Measured (2026-10-08, PL-093): a verdict's hand delivery stood 4.1 s on a
 * loaded 4-worker FHD run (it legitimately takes 2.3–3.5 s at 4K unloaded —
 * lift, 820 ms arc, the dock-pose poll), `cardArrival` stood with it, and the
 * watchdog expired `admission:cardArrival` + `animation:hand-delivery` on the
 * third pass and told the player «Экран завис» over a card still landing. A
 * signal with NO live hold behind it (the stuck-flag shape this watchdog was
 * built for) keeps the immediate rule.
 */
const CINEMATIC_SIGNALS: ReadonlySet<GuardableAdmissionSignal> = new Set<GuardableAdmissionSignal>([
  'playedHero', 'tileHero', 'cardArrival', 'boardBonus', 'cardDiscard',
]);

/**
 * A stall must be observed on THIS MANY CONSECUTIVE passes before the watchdog
 * acts. A working hand-off (a reveal dismissing while the hand section mounts, a
 * section switch, a teleport re-homing) can momentarily satisfy all three parts
 * of the rule; those resolve well inside one 1 s tick, so their streak never
 * builds. A genuinely stale claim satisfies it every pass.
 */
export const STALL_CONFIRM_TICKS = 3;

/**
 * After a recovery, ignore the rule for this many passes. The underlying flag
 * may still be stuck true, and re-expiring it every second would spam the player
 * with notices while adding nothing — one expiry already un-blocked the queue
 * and the prompt, and the streak has to rebuild from zero anyway.
 */
export const RECOVERY_COOLDOWN_TICKS = 10;

/**
 * How many recoveries of the SAME claim signature before it is quarantined
 * instead of merely expired. Two: the first is "a flow leaked once, let it
 * recover"; a second means the expiry is being undone as fast as it is applied.
 */
export const QUARANTINE_AFTER_RECOVERIES = 2;

/**
 * How long an ANIMATION hold must have been up before "nothing is rendered"
 * counts against it. Deliberately ABOVE every flow's own safety timer (the
 * longest today is `planet-focus`'s 15 s owed-beat ceiling) and BELOW the
 * registry's 35 s leak net, so a working cinematic is never accused and a real
 * leak is still cured long before the ceiling. The event QUEUE does not wait
 * for this — `QUEUE_STARVATION_MS` delivers a starved backlog at 12 s
 * regardless, which is the symptom the player actually feels.
 */
export const ANIMATION_STALL_GRACE_MS = 20_000;

/** Recovery count per claim signature — the escalation ladder. */
const stallSignatures = new Map<string, number>();

/** Admission keys suppressed for the SESSION (a recurring leak). */
const quarantinedSignals = new Set<GuardableAdmissionSignal>();

export const foregroundWatchdogState = reactive({
  /** Admission signals expired by a recovery — masked until they go false. */
  expiredSignals: new Set<GuardableAdmissionSignal>(),
  /** Consecutive stalled passes observed so far. */
  streak: 0,
  /** Passes left before the rule is armed again. */
  cooldown: 0,
  /** How many times the watchdog has recovered this session (?gpDebug). */
  recoveries: 0,
  /** What the last recovery expired — the honest readout, never a bare flag. */
  lastDiagnosis: '' as string,
});

/** The last raw signals the shell published (drives expiry + un-expiry). */
let lastRaw: AdmissionSignals | undefined;

/**
 * A HOLD's AGE IS COUNTED ON THE CLOCK OF WHAT IT HOLDS FOR — THE PAINTED ONE (FREEZE ZERO, stage 1: «a hidden /
 * starved page is a state the judges know»). An animation hold claims a story is PLAYING, and a story plays in
 * frames: on a page behind another window (a frame a second — CI's two-window pass, 2026-11-18, `fz1` · `duo`:
 * `[long-frame] 1016ms — NATIVE` every second of the walk) a 2 s scale story stands for a minute of wall time, the
 * grace below ran out on the wall, and this watchdog expired `board-beat-drain` + `scale-step-rating` and
 * `resource-transfer` — honest, working holds — as leaks. The time a pass found the page NOT PAINTING while an
 * animation hold stood is therefore not the hold's age; and on such a page the rule is not judged at all: a hand-off
 * that resolves inside one tick takes many there, nobody is looking, and whatever is truly stuck is cured three
 * passes after the page paints again.
 */
let lastPassAt: number | undefined;
let unpaintedHeldMs = 0;

function noteUnpaintedPass(starved: boolean): void {
  const now = pageNow();
  const span = lastPassAt === undefined ? 0 : Math.max(0, now - lastPassAt);
  lastPassAt = now;
  if (activeAnimationHoldLabels().length === 0) {
    unpaintedHeldMs = 0;
    return;
  }
  if (starved) {
    // (Only the part of the span the oldest hold itself stood through.)
    unpaintedHeldMs += Math.min(span, oldestAnimationHoldAgeMs());
  }
}

/**
 * THE AGE EVERY JUDGE OF A HOLD READS — the oldest live hold's, less the time the page was not painting. One function on
 * purpose (#89 · #433 · #434): the liveness arbiter read the wall's age beside this watchdog's painted one, so on a page
 * painting a frame a second the same working rally was a motion in flight for one of them and a leak for the other —
 * and the arbiter's ladder ended it through this very watchdog's release.
 */
export function paintedAnimationHoldAgeMs(): number {
  return Math.max(0, oldestAnimationHoldAgeMs() - unpaintedHeldMs);
}

/**
 * Live mirror of "the player is on the BOARD HOME and has opened nothing of
 * their own" (the shell's `boardHomeIdle`). The watchdog acts ONLY here.
 *
 * WHY THE SCOPE. The rule's DOM half asks whether any SERVING surface is
 * rendered — and the journal, a sheet, the fullscreen zoom, the system menu, an
 * inspection and the hand carousel are none of those. Without this mirror, a
 * legitimately claimed foreground would read as "nothing rendered" the moment
 * the player opened a screen over it, and the watchdog would expire honest
 * claims and pop a prompt over whatever they were reading. The board home is
 * also exactly where the bug is diagnosable by the player ("I am on the main
 * screen, there is no live event beside me, and the queue chip never clears").
 */
let boardHomeIdle = false;
export function setConsoleBoardHomeIdle(idle: boolean): void {
  boardHomeIdle = idle;
}

/**
 * The shell mirrors its RAW admission signals here (one watcher). Un-expires any
 * signal that has gone honestly false, so the next legitimate cinematic holds
 * the prompt normally again — `animationHold`'s falling-edge semantics.
 */
export function noteAdmissionSignals(raw: AdmissionSignals): void {
  lastRaw = raw;
  for (const key of [...foregroundWatchdogState.expiredSignals]) {
    // A QUARANTINED key never comes back: its falling edge is exactly what kept
    // undoing the cure (expire → the flag reads false → the mask lifts → the
    // flag is raised again → stalled again, every cooldown, forever).
    if (!raw[key] && !quarantinedSignals.has(key)) {
      foregroundWatchdogState.expiredSignals.delete(key);
    }
  }
}

/*
 * READ-ONLY e2e / diagnostics probe (the `__conColonyDiag` / `__stratDiag`
 * idiom): WHY the player cannot act right now, in one snapshot — the raised
 * foreground reason, what is claiming it, the live animation-hold labels and
 * the shell's own raw admission signals. «The bot lags and I do not know what
 * is holding me» is exactly the question this answers; never used by product
 * code.
 */
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__foregroundDiag = () => ({
    reason: currentBlockReason() ?? '',
    claims: [...foregroundHoldLabels()],
    animationHolds: [...activeAnimationHoldLabels()],
    mandatoryHeld: isMandatoryPromptsHeld(),
    signals: lastRaw === undefined ? {} :
      Object.fromEntries(Object.entries(lastRaw).filter(([, v]) => v === true)),
    expired: [...foregroundWatchdogState.expiredSignals],
    queue: pendingSummary().count,
  });
}

/**
 * The shell's admission signals with every expired claim masked off. PURE read
 * (reactive through `expiredSignals`), so the host's `v-if` re-evaluates the
 * instant a recovery lands.
 */
export function guardedAdmissionSignals(raw: AdmissionSignals): AdmissionSignals {
  if (foregroundWatchdogState.expiredSignals.size === 0) {
    return raw;
  }
  const guarded = {...raw};
  for (const key of foregroundWatchdogState.expiredSignals) {
    guarded[key] = false;
  }
  return guarded;
}

/**
 * Is the console currently CLAIMING the foreground (either half of the hold)?
 *
 * Reads the GUARDED view on purpose. An already-expired claim is neutralized —
 * the queue flows and the prompt mounts — so counting it would make the rule
 * true forever behind a flag that is stuck raw, and the watchdog would "recover"
 * again every cooldown, pushing a fresh notice each time for a screen that has
 * been working since the first one. `presentationFlow`'s own reads are masked
 * the same way, so the two halves agree.
 */
function foregroundClaimed(): boolean {
  // An ANIMATION claim is self-bounded by contract, and some flows legitimately
  // hold with nothing on screen (`planet-focus` keeps its blocking hold through
  // the owed scale beat, up to its own 15 s safety, over an idle-looking board).
  // Only a hold past EVERY flow's own safety is a lie — before that the DOM
  // evidence is simply not yet meaningful, and acting on it made the watchdog
  // announce «Экран завис» over a working cinematic.
  // A count with NO live hold behind it is a lie we can prove on the spot, so it
  // skips the grace entirely: the age of nothing is 0, and waiting 20 s for a
  // hold that does not exist is just 20 s of a dead game.
  const animationCountIsPhantom = animationHoldCount() > 0 && activeAnimationHoldLabels().length === 0;
  const animationClaimIsStale = animationCountIsPhantom ||
    paintedAnimationHoldAgeMs() >= ANIMATION_STALL_GRACE_MS;
  const reason = currentBlockReason();
  if (reason !== undefined && (reason !== 'animation' || animationClaimIsStale)) {
    return true;
  }
  // `isMandatoryPromptsHeld()` folds blocking animation holds — same rule.
  if (isMandatoryPromptsHeld() && (blockingAnimationHoldCount() === 0 || animationClaimIsStale)) {
    return true;
  }
  if (lastRaw === undefined) {
    return false;
  }
  const guarded = guardedAdmissionSignals(lastRaw);
  // A cinematic's signal is BACKED while a live, named hold stands behind it and is younger than every
  // flow's own safety — then the scene is working and its signal gets the same grace as the hold itself.
  const cinematicBacked = !animationClaimIsStale && activeAnimationHoldLabels().length > 0;
  return GUARDABLE.some((key) => {
    if (guarded[key] !== true) {
      return false;
    }
    if (key === 'anyAnimation' || key === 'presentation') {
      return animationClaimIsStale;
    }
    return !(CINEMATIC_SIGNALS.has(key) && cinematicBacked);
  });
}

/**
 * Everything claiming the foreground right now, for the recovery warn.
 *
 * The animation-hold LABELS are what actually identify a leak — the first
 * production report of this watchdog said only `admission:anyAnimation`, which
 * proves a hold leaked but names neither the flow nor the scope, and that is
 * the one thing needed to fix the cause rather than the symptom.
 */
function claimLabels(): Array<string> {
  const labels = [...activeAnimationHoldLabels().map((l) => `animation:${l}`), ...foregroundHoldLabels()];
  if (lastRaw !== undefined) {
    for (const key of GUARDABLE) {
      if (lastRaw[key] === true) {
        labels.push(`admission:${key}`);
      }
    }
  }
  return labels;
}

/** The signature of a stall — same claims twice running = the cure is not taking. */
function claimSignature(): string {
  return [...claimLabels()].sort().join(',');
}

/**
 * Expire every claim that is up right now and let the queue flow again.
 * Exported for the ?gpDebug manual escape hatch and the specs.
 */
export function recoverStalledForeground(): ReadonlyArray<string> {
  const claims = claimLabels();
  const who = foregroundLeaseHolders();
  // ESCALATION. An expiry that lifts on the falling edge cures a claim that
  // leaked ONCE. Production showed the other shape: the same claim came back
  // every cooldown and the watchdog "recovered" it twenty times over four
  // minutes while the queue climbed past +17 — a detector, not a cure. The
  // SECOND time the same signature stalls, the claim is QUARANTINED: it stops
  // counting for the rest of the session, falling edge or not. Losing one
  // animation's serialization is a cosmetic price; a permanently frozen queue
  // is not a price, it is a broken game.
  const signature = claimSignature();
  const seen = (stallSignatures.get(signature) ?? 0) + 1;
  stallSignatures.set(signature, seen);
  const permanent = seen >= QUARANTINE_AFTER_RECOVERIES;

  // Animation holds FIRST: they outrank every other reason, so clearing only the
  // leases would leave `foregroundBlockReason()` at 'animation' and the queue
  // just as stuck, for the rest of the 35 s ceiling.
  const expired = [...expireActiveAnimationHolds(permanent), ...expireForegroundHolds()];
  if (lastRaw !== undefined) {
    for (const key of GUARDABLE) {
      if (lastRaw[key] === true) {
        foregroundWatchdogState.expiredSignals.add(key);
        if (permanent) {
          quarantinedSignals.add(key);
        }
        expired.push(`admission:${key}`);
      }
    }
  }
  // A flow-holding card that is in the feed but not on screen occupies the one
  // visible transient slot, so the queue cannot promote into it either. Acting
  // is one of the "notification finished" signals, and a recovery IS the shell
  // acting on the player's behalf — this also acks the bot turn to the server.
  acknowledgeFlowHoldingCards();

  foregroundWatchdogState.recoveries++;
  foregroundWatchdogState.lastDiagnosis = claims.join(', ');
  foregroundWatchdogState.streak = 0;
  foregroundWatchdogState.cooldown = RECOVERY_COOLDOWN_TICKS;
  console.warn(
    `[console-foreground-watchdog] the foreground claimed to be busy with NOTHING rendered — ` +
    `${permanent ? 'QUARANTINED (recurring leak, suppressed for the session)' : 'expired'} ` +
    `${expired.length > 0 ? expired.join(', ') : '(nothing)'} ` +
    `(claims at the time: ${claims.length > 0 ? claims.join(', ') : 'none'}${who.length > 0 ? ` — ${who.join(', ')}` : ''})`);
  // NO NOTICE TO THE PLAYER (the owner, 2026-11-07): the queue simply moves on — the warn above is the evidence.
  promoteFromQueue();
  return expired;
}

/** The observations one pass needs. `surfaceRendered` is the DOM evidence. */
export type WatchdogPass = {
  /** ≥1 serving surface actually has client rects (the leak detector's pass). */
  surfaceRendered: boolean;
  /** The server is waiting for this player's input. */
  promptLive: boolean;
  /** WHY the page is not painting right now (`frameWitness.pageStarvedNow`) — `undefined`: it paints. */
  pageStarved?: string;
  /** The player's answer is on the wire (`pressState.submitInFlight`): what it holds, it holds till the submit's own end. */
  answerInFlight?: boolean;
};

/**
 * ONE watchdog pass, driven by the leak detector's 1 s tick. Returns true when
 * it recovered, so the caller can skip its own reporting for that pass.
 */
export function runForegroundWatchdog(pass: WatchdogPass): boolean {
  // FIRST of all: force the animation-hold counts to re-derive. They are a Vue
  // computed over predicates the registry does not own, so a supplier reading
  // non-reactive state can leave the count cached at a value nothing can ever
  // invalidate — a permanent 'animation' block with no hold behind it, immune
  // to every expiry because the predicates themselves read false.
  // …and BEFORE that, the reactivity witness: every declared predicate (every hold supplier, the admission terms)
  // whose own cache disagrees with a fresh read is NAMED and HEALED — its caches re-evaluate through its epoch, so a
  // latch costs ≤ one tick wherever it is cached (the shell's admission computeds included, which no sweep reached).
  auditReactivity();
  refreshAnimationHolds();
  // UNCONDITIONAL, every pass and in every scope: the queue's own starvation
  // deadline needs a clock, and a backlog starving behind a leaked animation
  // hold is a bug wherever the player happens to be standing. This is the
  // guarantee that does not depend on correctly identifying which claim lied.
  promoteFromQueue();
  // THE PAGE IS NOT PAINTING (behind another window, a hidden tab): nothing on it is judged — see `noteUnpaintedPass`.
  noteUnpaintedPass(pass.pageStarved !== undefined);
  if (pass.pageStarved !== undefined) {
    foregroundWatchdogState.streak = 0;
    return false;
  }
  // (A slow server is no leak: the choice's own lease was expired four seconds into the silence of a lost answer, and the queue let in over
  //  a move being made — the census of the faults, 2026-12-26. The submit's bounds are the transport's, as for the leak detector.)
  if (!boardHomeIdle || pass.answerInFlight === true) {
    foregroundWatchdogState.streak = 0;
    return false;
  }
  if (foregroundWatchdogState.cooldown > 0) {
    foregroundWatchdogState.cooldown--;
    foregroundWatchdogState.streak = 0;
    return false;
  }
  const stalled = presentationStalled({
    claimed: foregroundClaimed(),
    surfaceRendered: pass.surfaceRendered,
    // Nobody is hurt by a claim over an idle board: act only when the player is
    // demonstrably blocked — events that cannot be delivered, or a live prompt.
    waiting: pendingSummary().count > 0 || pass.promptLive,
  });
  if (!stalled) {
    foregroundWatchdogState.streak = 0;
    return false;
  }
  foregroundWatchdogState.streak++;
  if (foregroundWatchdogState.streak < STALL_CONFIRM_TICKS) {
    return false;
  }
  recoverStalledForeground();
  return true;
}

// THE LIVENESS ARBITER'S RUNG (rank 10): the same cure, SCOPE-FREE — the board-home restriction above exists because
// «nothing rendered» is ambiguous over an open screen; the arbiter has already established that the player cannot
// act (nothing accepts, or presses change nothing) and nothing is in flight, so the claims may go wherever they stand.
registerLivenessRelease({
  rank: 10,
  name: 'foreground',
  release: () => {
    const claims = claimLabels();
    if (claims.length === 0) {
      return '';
    }
    return `expired ${recoverStalledForeground().join(', ') || '(nothing)'}`;
  },
});

/** Full reset (game switch / shell teardown / test cleanup). */
export function resetForegroundWatchdog(): void {
  foregroundWatchdogState.expiredSignals.clear();
  foregroundWatchdogState.streak = 0;
  foregroundWatchdogState.cooldown = 0;
  foregroundWatchdogState.recoveries = 0;
  foregroundWatchdogState.lastDiagnosis = '';
  lastRaw = undefined;
  lastPassAt = undefined;
  unpaintedHeldMs = 0;
  boardHomeIdle = false;
  stallSignatures.clear();
  quarantinedSignals.clear();
}
