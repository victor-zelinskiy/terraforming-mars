/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE SCREEN HANDOFF — «what the player is still OWED on this screen before the next one may take it».
 *
 * A SCREEN-TAKING TRANSITION nobody pressed for — the scoring scene on Phase.END, the generation scene rising into
 * the sitting or the draft, the mandatory plate's door into the Parliament — used to fire on the raw server edge
 * (the endgame waited for the BOARD's own story, nothing else). But one response routinely carries a finished effect
 * the player has not been handed yet: the final greenery's cell draws a card, and that card's reveal / its flight
 * into the dock were still playing when the finale stood up over them; a sitting rose with a card still crossing the
 * screen. The owner's report (2026-10-28): «анимация добора карты вылетит ПРЯМО В ЭКРАН ФИНАЛА … то же самое и в
 * экран парламента — нет системы, которая чётко бы занимала внимание игрока конкретным действием сейчас».
 *
 * So there is ONE question every automatic transition asks before it takes the screen, answered from the live
 * presentation facts the console already keeps (never a clock, never a title):
 *
 *   · `board-story`     — the board's own scene (a landing, a reward wave, a scale story, the camera);
 *   · `remote-landing`  — another seat's tile owed to this board (queued, waiting, or flying) — one that waits behind
 *                         the player's own screen is HANDED OVER by the wait (shown without its flight at once: the
 *                         transition takes the stage it was waiting for — `handRemoteLandingsOver`), never waited for;
 *                         a transition that comes BACK to the board instead waits for it on the player's time
 *                         (`waitScreenOwedQuiet` — `screenHandoffHeldByPlayer`);
 *   · `reveal`          — a drawn batch the player has not TAKEN yet (standing, pending, or parked — a parked one
 *                         presents once its park drains; the next screen must not bury it);
 *   · `card-arrival`    — cards physically arriving: the deck search, a card on its way into the dock;
 *   · `transfer`        — resource tokens in the air;
 *   · `generation-flip` — the generation counter's flip a seat's SITTING deferred to its close (P89 · EA —
 *                         `deferredGenerationFlip.ts`): the strip turns over BEFORE the next screen arrives;
 *   · `animation`       — any registered animation hold, EVERY scope (a notification-only hold runs inside a surface
 *                         the next screen would tear down — the mandatory-surface gate deliberately ignores those,
 *                         which is exactly why the finale opened over the intake).
 *
 * The wait is BOUNDED and NAMED: every term is self-bounded by its owner's ceiling (the holds' 35 s, the park's 30 s,
 * the remote stage's 20 s), and the whole wait by `SCREEN_HANDOFF_MAX_MS` of the CONSOLE's time (the player's own — a
 * batch they are reading — stops the clock: `screenHandoffHeldByPlayer`) —
 * past it the transition goes ahead and the ledger says which term never let go. A caller that itself HOLDS the
 * foreground while it waits (the generation scene keeps its hold through the rise) names its own labels in
 * `ignoreHolds`, or it would wait for itself.
 *
 * Import direction: this module sits ABOVE the presentation systems (it imports them, like `rewardPayoutQuiet`);
 * a system that must consult it takes it by INJECTION (the generation scene — `registerGenerationSceneHandoff`).
 */
import {beginCeilingWait, CeilingWait} from '@/client/console/waitGraph/ceilingWait';
import {activeAnimationHoldLabels} from '@/client/components/presentation/animationHold';
import {currentRevealEvent, DrawnCardEntry, pendingRevealEvents, revealWaitsForPlayer} from '@/client/components/drawnCards/drawnCardsState';
import {CardDrawRevealSource} from '@/common/models/CardDrawRevealModel';
import {deckDrawHolds} from '@/client/console/deckDraw/consoleDeckDraw';
import {handDeliveryState} from '@/client/console/handDock/handDeliveryState';
import {isHandDeliveryActive} from '@/client/console/handDock/handDeliveryDirector';
import {owePresentation} from '@/client/console/presentationLedger';
import {flowClock} from '@/client/console/kernel/flowClock';
import {until} from '@/client/console/kernel/flowScope';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {isResourceTransferActive} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {boardStorySettling, waitConsoleQuiet} from '@/client/console/rewardPayoutQuiet';
import {handRemoteLandingsOver, remoteLandingBehindScreen, remoteLandingHeldByPlayerAlone, remoteLandingOwed} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {deferredGenerationFlipOwed} from '@/client/console/generationScene/deferredGenerationFlip';

export type ScreenHandoffReason =
  | 'board-story'
  | 'remote-landing'
  | 'reveal'
  | 'card-arrival'
  | 'transfer'
  | 'animation'
  | 'generation-flip';

/**
 * The whole wait's ceiling. Above every term's own bound (the park's 30 s is the longest) so an honest chain —
 * a parked batch released by its safety, taken, flown into the dock — completes before the degrade; a transition
 * that waits this long has a wedged term, which the degrade NAMES.
 */
export const SCREEN_HANDOFF_MAX_MS = 45_000;

export type ScreenHandoffOptions = {
  /** Animation-hold labels the CALLER itself raises while it waits (never counted — it would wait for itself). */
  ignoreHolds?: ReadonlyArray<string>,
  /**
   * THE REASONS THIS CALLER MAY WAIT FOR — the rest are left out. A transition into a surface that OWNS some of the
   * owed stories must not wait for them, or it waits for itself: the Parliament's sitting owns the board's stories
   * (its world beat steps aside for the planet and for another seat's tile — PL-764 — and its reward beat flies the
   * rail holds seeded for it), while a foreign landing parked for the board waits for the sitting to STAND
   * (`boardCovered` ⊃ `sittingRiseOwed`). The door into the sitting therefore waits for the player's own owed
   * objects only (`PARLIAMENT_DOOR_REASONS`): a reveal not taken, a card on its way into the dock, tokens in the air.
   * The field lock of 2026-10-28 (the owner's empty Parliament for ~30 s, the early close stranded) was this deadlock.
   */
  only?: ReadonlyArray<ScreenHandoffReason>,
  /** The reasons this caller never waits for (the complement of `only`; both may be given). */
  ignoreReasons?: ReadonlyArray<ScreenHandoffReason>,
  /**
   * A REVEAL THE DESTINATION ITSELF DELIVERS is not owed on the way in. The sitting PARKS two kinds of batch for its own
   * beats — a card's answer to a change of power (`rulingChangeParksReveal`, told in the enactment tact) and an Agenda
   * card step (`parliamentParksReveal`, the cover lifting off the node the marker locked on) — and a door that counted
   * them as `reveal` waited for a batch only the sitting it was opening could deliver: Tharsis Alliance's enactment card
   * stood 30 s behind a closed door and then fell out as a standalone «Получена карта» over the board; a walked card
   * step held the door to the 45 s ceiling (the 2026-10-30 whole-suite run). Same deadlock class as the foreign landing
   * of 2026-10-28 (`PARLIAMENT_DOOR_REASONS`), the reveal half of it.
   */
  ownedReveal?: (source: CardDrawRevealSource | undefined) => boolean,
};

/** What a door INTO THE SITTING waits for: the player's own owed objects, never the board's stories the sitting owns. */
export const PARLIAMENT_DOOR_REASONS: ReadonlyArray<ScreenHandoffReason> = ['reveal', 'card-arrival', 'transfer'];

/** Every reason the screen is still owed to the player, in the order a diagnostic names them. Empty = hand it over. */
export function screenHandoffReasons(opts?: ScreenHandoffOptions): Array<ScreenHandoffReason> {
  const reasons: Array<ScreenHandoffReason> = [];
  if (boardStorySettling()) {
    reasons.push('board-story');
  }
  if (remoteLandingOwed()) {
    reasons.push('remote-landing');
  }
  const owned = opts?.ownedReveal;
  const owed = (entry: DrawnCardEntry): boolean => owned === undefined || !owned(entry.source);
  const standing = currentRevealEvent();
  if ((standing !== undefined && owed(standing)) || pendingRevealEvents().some(owed)) {
    reasons.push('reveal');
  }
  if (deckDrawHolds() || isHandDeliveryActive() ||
      handDeliveryState.flights.length > 0 || handDeliveryState.inFlight.length > 0) {
    reasons.push('card-arrival');
  }
  if (isResourceTransferActive()) {
    reasons.push('transfer');
  }
  if (deferredGenerationFlipOwed()) {
    reasons.push('generation-flip');
  }
  // The registry names a hold `label[scope]`; a caller ignores by the bare label.
  const ignored = new Set(opts?.ignoreHolds ?? []);
  if (activeAnimationHoldLabels().some((label) => !ignored.has(label.replace(/\[[^\]]*\]$/, '')))) {
    reasons.push('animation');
  }
  const only = opts?.only === undefined ? undefined : new Set(opts.only);
  const skipped = new Set(opts?.ignoreReasons ?? []);
  return reasons.filter((reason) => (only === undefined || only.has(reason)) && !skipped.has(reason));
}

/** Is the screen still owed to the player right now? */
export function screenHandoffOwed(opts?: ScreenHandoffOptions): boolean {
  return screenHandoffReasons(opts).length > 0;
}

/**
 * WHOSE TIME THE OWED SCREEN IS — a phrase while EVERYTHING still owed is the PLAYER's, `undefined` while any of it is
 * the console's own story (which ends by itself, inside its own bound).
 *
 * ⚠️ ONE WAIT, ONE BOOK (FREEZE ZERO · #215 — the bottle's game ap0:795, `wait-graph/ceiling/quiet:board-beat-settle`).
 * Another seat's tile that waits for the board BEHIND THE PLAYER's OWN SCREEN waits for the player: the landing law
 * stops its clock (`boardCoverWitness.boardWaitClock` — the tile flies when the board is back, however long that is).
 * A wait for that tile is the player's then too. The yielded stack's return waited for it on a clock of its own: the
 * player had looked into the Parliament, a placement took the board and the look stepped aside; the answer done, the
 * return waited for another seat's tile — and the player, meanwhile, opened the hand, played a card, passed, opened the
 * milestones and the awards.
 *
 * …AND ONLY WHILE THE PLAYER's SCREEN IS ALL THAT STANDS BETWEEN THE TILE AND ITS BOARD
 * (`remoteLandingHeldByPlayerAlone`): a scene of the game's own beside that screen (a sitting on its way up, the played
 * card, the deck dealing) keeps the board even when the player closes theirs, and that time is the console's — on the
 * same road the awards stood over a rise for eleven seconds, and the rise was a wait CYCLE of the console's own (the
 * look aside shut the sitting's door — `sittingRise.supersedeLookAsideForSitting`): booked as the player's, the cycle
 * would have been hidden under their screen.
 *
 * THE CARDS THE PLAYER IS READING are theirs as well (the gallery of the questions, 2026-12-25): the game's last move drew two cards, the player
 * read them for longer than the ceiling, and the final scoring stood up under them — a transition nobody pressed for took the screen out of
 * the player's hands. A batch ON THE SCENE with a card to take ends on the player's press; one the scene never showed is the console's own.
 * …WHATEVER WAITS BESIDE THEM (the visual tour, 2026-12-27: the finale over a card being read after all, for something small beside it): the
 * screen is theirs until they take the cards, and a story of the console's that is stuck runs out its bound from there.
 */
export function screenHandoffHeldByPlayer(opts?: ScreenHandoffOptions): string | undefined {
  const reasons = screenHandoffReasons(opts);
  const standing = currentRevealEvent();
  const readsCards = standing !== undefined && revealWaitsForPlayer(standing);
  if (readsCards && reasons.includes('reveal')) {
    return 'the player takes the cards they drew';
  }
  return reasons.length > 0 && reasons.every((reason) => reason === 'remote-landing' && remoteLandingHeldByPlayerAlone()) ?
    'another seat\'s tile waits for the board behind the player\'s own screen' : undefined;
}

/**
 * WAIT FOR THE OWED SCREEN WITHOUT TAKING IT — a transition that comes back to the BOARD it left (the yielded stack's
 * return, `placementController.resumeYieldedStackOverQuietBoard`) waits for what the board still owes the player, and
 * never hands a landing over (that is `waitScreenHandoff`, for a transition that takes the screen from the board: the
 * tile then has lost its stage). Bounded by `maxMs` on the console's own story; the player's time does not count
 * (`screenHandoffHeldByPlayer` — the node waits on the player, with no bound, and nothing is said over it). Its ceiling
 * line names what stood.
 */
export function waitScreenOwedQuiet(who: string, handoff: ScreenHandoffOptions, wait: {alive: () => boolean, maxMs: number}): Promise<void> {
  return waitConsoleQuiet(() => screenHandoffOwed(handoff), {
    who, alive: wait.alive, maxMs: wait.maxMs,
    heldByPlayer: () => screenHandoffHeldByPlayer(handoff),
    whyNot: () => screenHandoffReasons(handoff).join(', '),
  });
}

export type ScreenHandoffOutcome =
  /** Nothing is owed any more — the transition may take the screen. */
  | 'quiet'
  /** The caller's reason died (`alive` false) — the transition is superseded; do nothing. */
  | 'dead'
  /** The ceiling passed with a term still raised — go ahead, the ledger named the term. */
  | 'degraded';

/**
 * Resolve once nothing is owed (`quiet`), the caller's reason died (`dead`), or the ceiling passed (`degraded`).
 * Resolves on the next probe tick when already quiet; never rejects. The wait is a ledger story for its whole
 * length, so a diagnostic (`__presentationLedgerDiag`) lists every transition still waiting and on what.
 */
export async function waitScreenHandoff(
  id: string,
  opts?: ScreenHandoffOptions & {alive?: () => boolean, maxMs?: number},
): Promise<ScreenHandoffOutcome> {
  const cap = opts?.maxMs ?? SCREEN_HANDOFF_MAX_MS;
  const alive = opts?.alive ?? (() => true);
  const clock = flowClock();
  let started = clock.now();
  /** Since when the wait is the PLAYER's (`screenHandoffHeldByPlayer`) — its clock stands still from then. */
  let playersSince: number | undefined;
  let lastReasons: Array<ScreenHandoffReason> = [];
  const waitsForLandings = (opts?.only === undefined || opts.only.includes('remote-landing')) && opts?.ignoreReasons?.includes('remote-landing') !== true;
  const story = owePresentation({
    id: `screen-handoff:${id}`,
    ready: () => false, // the wait looks itself — the story is the diagnostic record, never a redrive
    redrive: () => {},
    dueMs: cap,
    waitsOn: () => screenHandoffHeldByPlayer(opts), // (the player's time ages no debt either)
    diagnose: () => ({owed: lastReasons, holds: activeAnimationHoldLabels()}),
  });
  // The ceiling's own record on the wait graph's worklist (`[wait-graph] ceiling screen-handoff:<id>`) — beside the
  // ledger story, which is the diagnosis; declared only once the wait has to wait.
  let node: CeilingWait | undefined;
  // ROWS OF THE SESSION's WAIT TABLE (the wall-poll worklist — `ceilingPollRatchet.spec`): it was a probe-tick poll on
  // a wall deadline of its own. Each look waits on the kernel for what the player is owed to CHANGE — a reason gone or
  // come, a landing newly waiting behind the player's own screen (to be handed over below), the caller gone — the
  // reasons read reactive states, and a frame-paced `polledMs` re-read keeps any term that is not; bounded by what is
  // left of the cap.
  for (;;) {
    if (!alive()) {
      story.settle();
      node?.end();
      return 'dead';
    }
    // A LANDING THAT WAITS BEHIND THE PLAYER's OWN SCREEN is handed over, never waited for: this transition takes
    // the stage it was waiting for, so it shows without its flight now (`handRemoteLandingsOver`) and the wait below
    // is the queue's own tick. Only a caller that waits for landings at all hands them over — a door into the
    // sitting does not (`PARLIAMENT_DOOR_REASONS`): the sitting tells them itself.
    if (waitsForLandings) {
      handRemoteLandingsOver();
    }
    lastReasons = screenHandoffReasons(opts);
    if (lastReasons.length === 0) {
      story.settle();
      node?.met();
      return 'quiet';
    }
    const players = screenHandoffHeldByPlayer(opts);
    if (players !== undefined) {
      playersSince ??= clock.now();
      node ??= beginCeilingWait({id: `screen-handoff:${id}`, owner: 'screenHandoff', what: 'the screen owed to the player handed over', maxMs: cap});
      node.heldByPlayer(players, clock.now());
    } else if (playersSince !== undefined) {
      started += clock.now() - playersSince;
      playersSince = undefined;
      node?.heldByPlayer(undefined, clock.now());
    }
    const elapsed = (playersSince ?? clock.now()) - started;
    if (elapsed >= cap && players === undefined) {
      console.warn(`[screen-handoff] «${id}» took the screen after ${cap} ms with the player still owed: ` +
        `${lastReasons.join(', ')} (holds: ${activeAnimationHoldLabels().join(', ') || 'none'})`);
      story.settle();
      node?.ceiling();
      return 'degraded';
    }
    node ??= beginCeilingWait({id: `screen-handoff:${id}`, owner: 'screenHandoff', what: 'the screen owed to the player handed over', maxMs: cap});
    node.update(lastReasons.join(', '));
    const owed = lastReasons.join(',');
    // (A landing still behind the screen after its hand-over is the queue's to end at its own next look — only a
    // landing that comes to wait there NOW wakes this look again, never one that already did.)
    const behind = waitsForLandings && remoteLandingBehindScreen();
    const look = await consoleSessionScope().wait(until(`the screen owed to the player handed over — «${id}»`,
      () => !alive() || screenHandoffReasons(opts).join(',') !== owed || (waitsForLandings && remoteLandingBehindScreen() !== behind) ||
        (screenHandoffHeldByPlayer(opts) === undefined) !== (players === undefined),
      {polledMs: HANDOFF_REREAD_MS}),
    // (The player's time carries no bound: the look is a long quiet one, and the wait looks again.)
    {bound: {ms: players === undefined ? cap - elapsed : HANDOFF_PLAYERS_LOOK_MS, quiet: 'said by the hand-off\'s own line'}});
    if (look.status === 'cancelled' || look.status === 'cycle') {
      story.settle();
      node.end();
      return 'dead';
    }
  }
}

/** The re-read of what the player is owed, for a term computed outside Vue — a frame, the old look's cadence. */
const HANDOFF_REREAD_MS = 16;
/** One look while the wait is the player's own. */
const HANDOFF_PLAYERS_LOOK_MS = 30_000;
