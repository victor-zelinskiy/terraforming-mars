/**
 * @console-shared LIVE — console native stands on this file, so it is NOT covered
 * by the desktop-UI deprecation. Full quality bar applies (tests, guards, i18n).
 *
 * THE «ФОРА» GAIN REWARD BEAT — the steel and the M€ a bonus-action window
 * grants, made PHYSICAL.
 *
 * Every other gain in this console arrives the same way: it emerges from the
 * card that produced it as a resource chip, flies to its row in the left panel,
 * and its delta chip fires AT THE TOUCHDOWN (`resourceTransfer/*` + the panel
 * reward hold). Head Start's two gains were the exception — the counter simply
 * jumped, both when the player claimed one on purpose and when the window's end
 * granted the rest automatically. The second case is the worse of the two: the
 * player is somewhere else entirely (the board) when the server resolves them,
 * so by the time they are back in the workspace the only evidence the card ever
 * did anything is a number that changed while they were not looking.
 *
 * WHY THIS IS A MODULE AND NOT A FEW LINES IN THE SCENE. The two halves of the
 * beat live in different places and different frames:
 *
 *  · the AMOUNT and the HOLD must be settled in the SAME SYNCHRONOUS BLOCK as
 *    the view commit (the transport's `seedRewardHolds`) — the panel renders
 *    `committed − held`, so a hold seeded even one micro-task early flushes a
 *    phantom −N chip that the commit then undoes;
 *  · the FLIGHT must wait for the workspace to be back on screen, which for the
 *    auto-resolve is several beats later (the board excursion releases, the
 *    scene re-mounts, «РАЗЫГРАНО» returns).
 *
 * So: ARM (or DETECT) → SEED (the promise) → OWE → FLY when it is the gain's turn.
 *
 * ── THE GAIN IS A STORY OF THE ONE BOOK (FREEZE ZERO, stage 8 — `story/storyBook.ts`; issue #161) ───────────────────
 * CI's browser games 317 · 602 · 682 (`wait-graph/ceiling/start-bonus:visible-source`, CPU ×3): the last bonus action
 * was a project card played from the HAND. The answer carried the played card's own presentation, the window's payout
 * and the next question; the start came back while the played card still held the screen. The promise had already
 * left its book (`consumeBonusGainReward` the moment the scene was LOGICALLY on top), a hand-written wall-clock poll
 * (1.2 s, 4 s hard, blind to GSAP) waited for a «visible source», and on its expiry the wave was flown anyway with no
 * visible source: the rail's two rows jumped with their `+N` chips, nothing left «Фора». Two more ends of the same
 * story (a frame over the start mid-wait; the private six-second backstop) ticked the rail with no line at all.
 *
 * THE LAW — ONE PRESS, SEVERAL EFFECTS: THE SURFACES GO IN TURN, and a promise is a story with a lifetime:
 *  ▸ OPENED AT THE COMMIT (`seedBonusGainRewardHold`) — `GAIN.open` + `holds(release what is still held, 'ticked')`
 *    and ONE debt of the presentation ledger. Under reduced motion no story is owed: `design('reduced-motion')`,
 *    counted.
 *  ▸ IT WAITS ITS TURN (`bonusGainTurn`, PURE): a presentation of the same press that holds the screen — the frame the
 *    press was made in, a blocking scene (the played card's hero, a surface waiting for its tokens), the start's own
 *    entrance — is somebody else's time: the ledger's `waitsOn`, the debt does not age; and the ledger is told WHOSE
 *    time each spell is (`waitsFor`): a motion of the game's, or the PLAYER's — the press's own verdict they read (it
 *    leaves by their A — field game 906), a step of it, the start stood aside for the board. The player's time is
 *    BOUNDED (`BONUS_GAIN_VISIT_MS`: the rail does not lie for the length of a visit). The PLAYER's own screen over the
 *    opening is `covered`: told nowhere yet (its teller where the player is — the card-reaction stage — is stage 8's
 *    next step) — said, and the rail lets go at once; it is `planned` only by the book's cover proof over the gain's
 *    OWED life (`stageOf`: the looks it waited its turn are not of it — and a look that found its stage open is named
 *    in the defect's line). A start the player PARKS is that screen, said in the flush of the park
 *    (`registerBonusGainStage`). A CLAIM flies at its commit, out of its pressed row: no scene playing is its turn.
 *    Due = the start is the screen and nothing of the press holds it.
 *  ▸ THE REWARD IS TAKEN IN THE TASK THAT FLIES IT — and only when both ends are VISIBLE (the shelf card, the rail
 *    rows: `transferEndVerdict`; a claim's pressed point: the birth's own question, `fullscreenCoverAt` — issue #368);
 *    the engine resolves its source in that same task. No wave out of a covered card, nor out of a covered point.
 *  ▸ ENDED EXACTLY ONCE: told (every unit at its own touchdown — `transferTouchdown`) · `cut left` (the game screen
 *    left) · by design · UNTOLD — `covered` (the player's screen), `ceiling` at the ledger's due (its own line carries
 *    the story, with the verdict that refused the end), or what the wave's own units said.
 *  The wait #161 named, its poll, its wall deadline and the private backstop are gone.
 *
 * THE AMOUNT IS NEVER GUESSED. A claim carries the server's own row amount. The
 * auto-resolve is computed exactly as the server computes it
 * (`Player.bonusGainAmount`): steel is the printed constant, M€ is
 * `perCardInHand × the hand as it stands` — and the hand as it stands is the
 * COMMITTED view's, because resolving the gains does not touch the hand. That
 * is the whole strategic point of the choice the card offers (draw and the M€
 * grow, play and they shrink), so an amount taken from the older prompt would
 * be a different number from the one the player actually received.
 *
 * Unit-tested: tests/client/components/console/startBonusGain.spec.ts (the arithmetic, the seed) and
 * tests/client/console/startBonusGainStory.spec.ts (the turn, the story's every end).
 */
import {markRaw, reactive, toRaw} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {BonusGainRow, bonusActionGains, bonusActionSource, bonusActionsOwed} from '@/client/console/bonusAction';
import {ResourceTransferSpec, TransferPoint} from '@/client/console/resourceTransfer/resourceTransferModel';
import {
  beginPanelRewardHold, noteTransferTrail, releasePanelRewardHold, runResourceTransfers, TransferDegradeReason,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import type {TransferFlightReport} from '@/client/console/resourceTransfer/resourceTransferDirector';
import {firstVisibleEnd, fullscreenCoverAt, TransferEndVerdict} from '@/client/console/resourceTransfer/transferEndVisible';
import {sessionState} from '@/client/console/session/consoleSession';
import {flowClock} from '@/client/console/kernel/flowClock';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {OwedStoryHandle, owePresentation} from '@/client/console/presentationLedger';
import {declareStory, Story, StoryStage} from '@/client/console/story/storyBook';
import {StoryVerdict, transferDegraded, transferTouchdown} from '@/client/console/story/storyWitness';
import {blockingHoldsPlaying} from '@/client/components/presentation/animationHold';
import {workspaceFrameMounted, workspaceFrameOffStage, workspaceFrameParked, workspaceStackState} from '@/client/console/consoleWorkspaceStack';
import {isTransientBeat, surfacePhaseOf} from '@/client/console/workspaceBeatStall';
import type {WorkspacePhase} from '@/client/console/consoleWorkspaceFlow';

/** What the beat owes: where it comes from, and what is arriving. */
export type BonusGainReward = {
  /** The card that granted the gains — the flight's physical origin. */
  source: CardName | undefined;
  specs: ReadonlyArray<ResourceTransferSpec>;
  /**
   * An explicit spawn point, captured at the PRESS.
   *
   * A claimed row is ANSWERED by the same response that grants it, so by the
   * time the chip may fly the row the player pressed is gone from the DOM. The
   * honest origin of a claim is the thing the player pressed, so it is measured
   * while it is still there; the auto-resolve has no press and no row, and
   * emerges from the card itself. The point is the engine's birth point AS IS
   * (never re-measured off a row that is gone), and the gain's turn judges it
   * by the birth's own question before it flies (`unseenEnds`).
   */
  point?: TransferPoint;
  /** Which half of the contract produced this (a claim flies from its captured point; the auto-resolve needs
   *  «РАЗЫГРАНО» to be back on screen first). */
  kind: 'claim' | 'auto';
};

type PendingSnapshot = {
  rows: ReadonlyArray<BonusGainRow>;
  source: CardName | undefined;
};

/**
 * THE STORY — «Фора» pays the rail. Declared here, beside its teller (REVIEW · L15): the id is the class's word a
 * finding greps (diagnostics law 24).
 */
const GAIN = declareStory('token:start-bonus', {
  says: 'Head Start pays its steel and M€ into the rail: tokens out of the card on the played shelf (a claim: out of the pressed row)',
  witness: 'touchdown',
  measured: true,
});

/**
 * THE LEDGER's DUE of an owed gain: how long it may be the OWNER's to tell — its turn come and its ends not seen —
 * before it is said untold. Time it waits on somebody else (`bonusGainTurn` → `waits`) does not count. The old private
 * backstop's budget, now the debt's, named in the debt's own line.
 */
export const BONUS_GAIN_DUE_MS = 6_000;

/**
 * THE RAIL DOES NOT LIE FOR THE LENGTH OF A VISIT: how long the gain may wait on the PLAYER's own time — the verdict of
 * the press they read, a step of it they choose in, the start stood aside for the board — with the rail held to
 * committed − held. Past it the player's screen is said `covered` and the rail lets go (invariant 16 — an instrument
 * never lies unbounded). The press's own verdict leaves by one A (field game 906, `console-bonus-outcome-owner`): a
 * player reads it in seconds — and a driver that takes longer than this is no reason for a held rail.
 */
export const BONUS_GAIN_VISIT_MS = 10_000;

/**
 * THE BEAT'S REACTIVE FACE — what is owed, and how many of its waves are in the air. Reactive because the SCENE and
 * the deployment's settle read it (`bonusGainStands` — a term a computed caches: invariant 17).
 */
export const bonusGainRewardState = reactive({
  owed: undefined as BonusGainReward | undefined,
  flying: 0,
});

/**
 * THE PRESS a promise was made under — what the gain's turn AND the book's cover proof both read (one record: a
 * re-promise that joins the story merges into it, and both readers see the joined press).
 */
type GainPress = {
  reward: BonusGainReward,
  /** The frames the press was made under (the start's own excepted) — they leave by themselves. */
  madeUnder: ReadonlySet<object>,
  /** Since when the gain has stood on the PLAYER's own time, in the spell that stands (`BONUS_GAIN_VISIT_MS`). */
  visitSince: number | undefined,
  /** The last turn said to the walk's trail (`bonus-gain:turn` — said when it changes, never twice in a row). */
  turnSaid: string,
};

/** One promise of the gain: its press, its story, its debt, and the rail rows it still holds. */
type GainRecord = GainPress & {
  story: Story,
  debt: OwedStoryHandle | undefined,
  /** The specs whose rail rows are still held — released by their own touchdown, or by the story's end. */
  held: Array<ResourceTransferSpec>,
  flying: boolean,
  /** Its story ended — the record's OWN word, heard at that end (`gainClosed`): the module never asks the book. */
  closed: boolean,
  /** The last refusal said to the walk's trail (a look that found the same ends unseen says nothing again). */
  refused: string,
};

/** The gains the window still owed as of the LAST view that stated them. */
let snapshot: PendingSnapshot = {rows: [], source: undefined};

/** A claim the player pressed, waiting for its response. */
let armedClaim: BonusGainReward | undefined;

/** The gain owed and not yet flying (a wave in the air is its own story's, until its last touchdown). */
let owedGain: GainRecord | undefined;

/** The start scene's own word, while it is mounted (`registerBonusGainStage`). */
let stage: BonusGainStage | undefined;

/**
 * REMEMBER WHAT THE WINDOW STILL OWES.
 *
 * Called for EVERY view (the shell's own `playerView` watcher, `immediate`), and
 * updated only from a view that actually STATES the gains — the bonus-window
 * prompt carries them, the payment / placement / draw prompts INSIDE a bonus
 * action do not. Overwriting from those would forget the pending set halfway
 * through the very action whose end resolves it.
 *
 * An EMPTY list on a marked prompt is real information (everything was claimed
 * early) and is recorded as such.
 */
export function noteBonusGainRows(view: PlayerViewModel): void {
  if (view.waitingFor?.bonusActionPrompt === undefined) {
    return;
  }
  snapshot = {rows: bonusActionGains(view), source: bonusActionSource(view)};
}

/** The gains the window still owes, as last stated by the server. */
export function pendingBonusGainRows(): ReadonlyArray<BonusGainRow> {
  return snapshot.rows;
}

/** One row as a transfer spec (`stock` — both gains land on the panel). */
export function bonusGainSpec(resource: 'steel' | 'megacredits', amount: number): ResourceTransferSpec {
  return {channel: 'stock', resource, amount: Math.max(0, Math.round(amount))};
}

/**
 * THE PLAYER PRESSED «Получить сейчас» — arm the beat for the response that is
 * about to arrive. `point` is the pressed row's own centre, measured now.
 */
export function armBonusGainClaim(
  row: BonusGainRow,
  source: CardName | undefined,
  point?: TransferPoint,
): void {
  armedClaim = {
    source,
    specs: [bonusGainSpec(row.resource, row.amount)],
    point,
    kind: 'claim',
  };
}

/**
 * THE WINDOW JUST CLOSED WITH GAINS STILL PENDING — the server resolved them
 * inside this very response (`Player.spendBonusAction` →
 * `resolvePendingBonusGains`), so the panel already carries them and nobody
 * told the player where they came from.
 *
 * PURE, so the arithmetic that has to match the server's is testable on its
 * own. `undefined` when this response is not that moment.
 */
export function detectBonusGainAutoResolve(
  before: PlayerViewModel | undefined,
  after: PlayerViewModel,
  pending: PendingSnapshot = snapshot,
): BonusGainReward | undefined {
  if (before === undefined || bonusActionsOwed(before) <= 0 || bonusActionsOwed(after) > 0) {
    return undefined;
  }
  const hand = after.cardsInHand?.length ?? 0;
  const specs = pending.rows
    // THE SERVER'S OWN ARITHMETIC (`Player.bonusGainAmount`): steel is the
    // printed constant, the M€ read the hand AT THIS MOMENT — which is the
    // committed one, because resolving a gain does not touch the hand.
    .map((row) => bonusGainSpec(
      row.resource,
      row.perCardInHand !== undefined ? row.perCardInHand * hand : row.amount))
    .filter((spec) => spec.amount > 0);
  if (specs.length === 0) {
    return undefined;
  }
  return {source: pending.source ?? bonusActionSource(after), specs, kind: 'auto'};
}

/**
 * THE COMMIT — settle whichever half of the contract fired, hold the panel to
 * it, and OPEN THE STORY for whoever can fly it.
 *
 * Called from the transport in the SAME SYNCHRONOUS BLOCK as the commit (see
 * the seeders' shared contract). Reduced motion owes no story: no hold, no
 * flight, the chips fire with the commit — the honest default, COUNTED by design.
 */
export function seedBonusGainRewardHold(
  before: PlayerViewModel | undefined,
  after: PlayerViewModel | undefined,
): void {
  const claim = armedClaim;
  armedClaim = undefined;
  if (after === undefined) {
    return;
  }
  const auto = detectBonusGainAutoResolve(before, after);
  // A claim answered by the SAME response that closes the window is already
  // part of what the auto-resolve is paying out — never two waves for one
  // payout, and never a hold for an amount that was counted twice.
  const reward = auto ?? (claim !== undefined && claim.specs.some((s) => s.amount > 0) ? claim : undefined);
  if (auto !== undefined) {
    // The window is over: nothing is pending any more, whatever the last
    // marked prompt said.
    snapshot = {rows: [], source: snapshot.source};
  }
  if (reward === undefined) {
    return;
  }
  const specs = reward.specs.filter((spec) => spec.amount > 0);
  if (consoleReducedMotionActive()) {
    // BY DESIGN: the player's own setting — no story is owed, and that is counted (it used to be recorded nowhere).
    GAIN.design('reduced-motion', specs.length);
    noteTransferTrail('bonus-gain:design', {kind: reward.kind, specs: specs.map((s) => `${s.resource}:${s.amount}`)});
    return;
  }
  promiseGain(reward, specs);
}

/** The frames a press stands under — the start's own excepted (it is the gain's STAGE, never its press's). */
function pressFrames(): ReadonlySet<object> {
  return markRaw(new Set(workspaceStackState.frames.filter((frame) => frame.kind !== 'start').map((frame) => toRaw(frame) as object)));
}

/**
 * THE PROMISE. A second one while the gain is still owed (a claim not flown yet, then the window's close) is the SAME
 * story — the book adds its units under the key — and the one wave owes them all, out of the card.
 */
function promiseGain(reward: BonusGainReward, specs: ReadonlyArray<ResourceTransferSpec>): void {
  const earlier = owedGain;
  // THE PRESS — the one record both the turn and the book's cover proof read: a promise that joins this story merges
  // INTO it, so the proof judges the joined press, never the first one's facts alone.
  const press: GainPress = {reward: {...reward, specs}, madeUnder: pressFrames(), visitSince: undefined, turnSaid: ''};
  // (The seed first in the trail: the book's look at the promise below says the gain's first turn after it.)
  noteTransferTrail('bonus-gain:seed', {kind: reward.kind, specs: specs.map((s) => `${s.resource}:${s.amount}`)});
  const story = GAIN.open({key: 'bonus-gain', units: specs.length, stage: stageOf(press)});
  beginPanelRewardHold(specs);
  if (earlier !== undefined && earlier.story !== story) {
    // (Cannot happen by construction — an owed gain is never telling, so the book joins the promise to it. Said all
    // the same rather than left standing: the newer promise took its stage.)
    earlier.story.untold('superseded', 'ticked', 'a newer promise of the gain opened beside it');
  }
  if (earlier !== undefined && earlier.story === story) {
    earlier.reward = {
      source: reward.source ?? earlier.reward.source,
      specs: [...earlier.reward.specs, ...specs],
      // (Both promises keep their press's point only when both were claims: the window's payout is the CARD's.)
      ...(earlier.reward.point !== undefined && reward.point !== undefined ? {point: reward.point} : {}),
      kind: earlier.reward.kind === reward.kind ? reward.kind : 'auto',
    };
    earlier.held.push(...specs);
    earlier.madeUnder = markRaw(new Set([...earlier.madeUnder, ...press.madeUnder]));
    bonusGainRewardState.owed = earlier.reward;
    return;
  }
  const record: GainRecord = Object.assign(press, {story, debt: undefined, held: [...specs], flying: false, closed: false, refused: ''});
  // THE LIE IT HOLDS — the rail rows read committed − held: let go at ANY end of the story, once, after its verdict.
  story.holds(() => releaseHeld(record), 'ticked');
  // Its end — whatever it is — retires the debt and the reactive face (`gainClosed`): the record's own word from then on.
  story.scope.onEnd(() => gainClosed(record));
  owedGain = record;
  bonusGainRewardState.owed = record.reward;
  record.debt = owePresentation({
    id: 'bonus-gain',
    // The turn the owner may act on: its own end (`covered`), or a wave both of whose ends are seen.
    ready: () => {
      const turn = turnOf(record);
      return turn.is === 'covered' || (turn.is === 'due' && unseenEnds(record.reward) === undefined);
    },
    redrive: () => askBonusGainTurn(),
    waitsOn: () => {
      const turn = turnOf(record);
      return turn.is === 'waits' ? turn.on : undefined;
    },
    // WHOSE TIME the spell is, at the same look: a presentation of the game's (a flight) or the player's own decision.
    waitsFor: () => {
      const turn = turnOf(record);
      return turn.is === 'waits' ? turn.whose : 'player';
    },
    telling: () => record.flying,
    dueMs: BONUS_GAIN_DUE_MS,
    diagnose: () => describeRefusal(record),
    // WHAT THE DUE'S WAIT STOOD ON: a turn that came and found the ends unseen waited for MEASURED ends (a page with no
    // layout can only run that out — blind there); any other — the start scene not on screen, the shelf receded — is the
    // game's own state, judged in every world.
    story: {of: story, shown: 'ticked', on: () => (turnOf(record).is === 'due' ? 'measured' : 'logical')},
  });
}

/** Let go of every rail row the promise still holds (the story's lie). */
function releaseHeld(record: GainRecord): void {
  for (const spec of record.held.splice(0)) {
    releasePanelRewardHold(spec);
  }
}

/** One spec landed (or was let go by the engine): its own row, once. */
function releaseHeldSpec(record: GainRecord, spec: ResourceTransferSpec): void {
  const at = record.held.indexOf(spec);
  if (at >= 0) {
    record.held.splice(at, 1);
    releasePanelRewardHold(spec);
  }
}

/** The story ended — by whatever word: the debt is retired, the reactive face tells the truth. */
function gainClosed(record: GainRecord): void {
  record.closed = true;
  record.debt?.settle();
  if (owedGain === record) {
    owedGain = undefined;
    bonusGainRewardState.owed = undefined;
  }
  if (record.flying) {
    record.flying = false;
    bonusGainRewardState.flying = Math.max(0, bonusGainRewardState.flying - 1);
  }
}

/**
 * A GAIN IS OWED OR FLYING — the deployment's settle may not release the start under it («Фора» played LAST with a gain
 * unclaimed: the returning scene asked the wave at its mount and, one tick later, its own release receded the shelf the
 * chips were to come out of — #161's second road, read off the code beside games 317 · 602 · 682). Reactive: a term of a
 * cached settle (invariant 17).
 */
export function bonusGainStands(): boolean {
  return bonusGainRewardState.owed !== undefined || bonusGainRewardState.flying > 0;
}

// ── THE TURN ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** What the turn is decided from — the stack, the start scene's own word, the scenes playing. */
export type BonusGainFacts = {
  /** The payout of a CLAIM (it flies from its pressed row, not out of the shelf). */
  claim: boolean,
  /** The live top frame — `undefined`: no frame (the board home, a screen with no frame). */
  top: {kind: string, phase: WorkspacePhase} | undefined,
  /** The top frame is one the press that paid the gain was made in. */
  topIsMaker: boolean,
  /** …and one of those frames still stands live under it. */
  makerBelow: boolean,
  /** Where the start's own frame stands: live, parked by the player, aside for the board, nowhere. */
  start: 'live' | 'parked' | 'aside' | 'none',
  /** The start scene, by its own word — `undefined` while it is not mounted. */
  scene: {yielded: boolean, entering: boolean, shelfAway: boolean} | undefined,
  /** The blocking scenes playing (`blockingHoldsPlaying`) — what owns the screen. */
  playing: ReadonlyArray<string>,
  /** How long the gain has stood on the PLAYER's own time in the spell that stands (0 — it does not; `BONUS_GAIN_VISIT_MS`). */
  visitMs?: number,
};

export type BonusGainTurn =
  /** The start is the screen and nothing of the press holds it: it may fly — once both ends are seen. */
  | {is: 'due'}
  /**
   * Somebody else's time: the debt does not age. `whose` — a MOTION of the game's (a presentation of the same press,
   * the start's own entrance: a flight) or the PLAYER's (the press's own verdict they read, a step of it they choose
   * in, the start stood aside for the board: a press the screen waits for — bounded by `BONUS_GAIN_VISIT_MS`).
   */
  | {is: 'waits', on: string, whose: 'motion' | 'player'}
  /** The owner's own time and nothing to fly out of yet: the debt ages, its due bounds it. */
  | {is: 'unseen', why: string}
  /** The PLAYER's own screen stands over the opening: told nowhere — let go, said. */
  | {is: 'covered', by: string};

/** Whose time the wait is — the game's motion, or the player's decision. */
function motionWait(on: string): BonusGainTurn {
  return {is: 'waits', on, whose: 'motion'};
}
function playerWait(on: string): BonusGainTurn {
  return {is: 'waits', on, whose: 'player'};
}

/** The turn as the screen stands, before the bound of a visit (`bonusGainTurn`). */
function turnOnScreen(facts: BonusGainFacts): BonusGainTurn {
  const top = facts.top;
  if (top !== undefined && top.kind !== 'start') {
    if (facts.topIsMaker) {
      // The frame the press was made in: in its beat it leaves by itself (a motion); past it — its verdict, its outcome —
      // it leaves by the player's A (field game 906: «Фора» → «Поиск жизни», the verdict is the press's own outcome,
      // never a screen the player opened over the opening).
      return isTransientBeat(top.phase) ?
        motionWait(`the «${top.kind}» the press was made in — it leaves by itself`) :
        playerWait(`the player reads the «${top.kind}» (${top.phase}) the press was made in — it leaves by their A`);
    }
    if (facts.makerBelow) {
      const on = `a frame the press was made in still stands under «${top.kind}» (${top.phase})`;
      return isTransientBeat(top.phase) ? motionWait(on) : playerWait(on);
    }
    if (isTransientBeat(top.phase)) {
      return motionWait(`«${top.kind}» (${top.phase}) — a beat in flight`);
    }
    return {is: 'covered', by: `the player's «${top.kind}» (${top.phase}) stands over the opening`};
  }
  // A CLAIM flies at its commit, out of the row the player pressed: no scene playing is its turn to wait for — not even
  // the earlier claim's own wave (`console-bonus-action-handoff`, test 2: claim, claim, and A on the CTA at once).
  const playing = !facts.claim && facts.playing.length > 0 ? `a scene of the same press holds the screen: ${facts.playing.join('+')}` : undefined;
  const scene = facts.scene;
  if (scene === undefined) {
    switch (facts.start) {
    case 'parked': return {is: 'covered', by: 'the player set the start workspace aside'};
    case 'aside': return playerWait('the start workspace stands aside for the board');
    case 'live': return motionWait('the start scene is mounting');
    case 'none': return playing !== undefined ? motionWait(playing) : {is: 'unseen', why: 'the start scene is not on screen'};
    }
  }
  if (scene.yielded) {
    return playerWait('the start scene yielded its screen to the board');
  }
  if (scene.entering) {
    return motionWait('the start scene is making its entrance');
  }
  if (playing !== undefined) {
    return motionWait(playing);
  }
  if (!facts.claim && scene.shelfAway) {
    return {is: 'unseen', why: 'the played shelf receded for an embedded step'};
  }
  return {is: 'due'};
}

/**
 * WHOSE TURN IS IT — PURE. «ONE PRESS, SEVERAL EFFECTS — THE SURFACES GO IN TURN»: one answer carried the played
 * card's story, «Фора»'s payout and the next question, and the payout goes LAST. A screen the press was made in leaves
 * by itself (the law `scaleStepStageAway` reads for the board's step), or by the player's A once its beat is over; a
 * screen the player opened after it is theirs. AND THE RAIL DOES NOT LIE FOR THE LENGTH OF A VISIT: a wait on the
 * player's own time past `BONUS_GAIN_VISIT_MS` is the player's screen over the opening — `covered`.
 */
export function bonusGainTurn(facts: BonusGainFacts): BonusGainTurn {
  const turn = turnOnScreen(facts);
  if (turn.is === 'waits' && turn.whose === 'player' && (facts.visitMs ?? 0) >= BONUS_GAIN_VISIT_MS) {
    return {is: 'covered', by: `${turn.on} — for ${BONUS_GAIN_VISIT_MS / 1000} s of the player's own time: the rail does not lie for the length of a visit`};
  }
  return turn;
}

/** The facts of the gain's turn, as they stand. */
function factsNow(madeUnder: ReadonlySet<object>, claim: boolean): BonusGainFacts {
  const frames = workspaceStackState.frames;
  const top = frames[frames.length - 1];
  return {
    claim,
    top: top === undefined ? undefined : {kind: top.kind, phase: surfacePhaseOf(top.kind) ?? top.phase},
    topIsMaker: top !== undefined && madeUnder.has(toRaw(top)),
    makerBelow: frames.slice(0, -1).some((frame) => madeUnder.has(toRaw(frame))),
    // (Off stage and not parked = aside for the board: the stack's own answer, never its private yield read.)
    start: workspaceFrameMounted('start') ? 'live' : workspaceFrameParked('start') ? 'parked' : workspaceFrameOffStage('start') ? 'aside' : 'none',
    scene: stage === undefined ? undefined : {yielded: stage.yielded(), entering: stage.entering(), shelfAway: stage.shelfAway()},
    playing: blockingHoldsPlaying(),
  };
}

/** One look at the press: the TURN every reader acts on, and the SCREEN under it (the turn before a visit's bound). */
type GainLook = {turn: BonusGainTurn, onScreen: BonusGainTurn};

/** A turn in words — the walk's trail (`bonus-gain:turn`) and a reader's message. */
function turnWords(turn: BonusGainTurn): string {
  switch (turn.is) {
  case 'due': return 'due';
  case 'waits': return `waits (${turn.whose}) — ${turn.on}`;
  case 'unseen': return `unseen — ${turn.why}`;
  case 'covered': return `covered — ${turn.by}`;
  }
}

/**
 * ONE LOOK AT THE PRESS's TURN — every reader's (the ledger's, the scene's edges, the book's cover look): the facts as
 * they stand, and the spell of the PLAYER's own time kept on the press's record (opened at the first look that finds the
 * gain waiting on the player, closed at the first that does not) — the visit's bound reads it.
 * EVERY CHANGE OF THE TURN IS SAID TO THE WALK's TRAIL (`bonus-gain:turn`, once per change): the gain's road — whose
 * time each spell was, when its turn came, what refused its ends — is the trail a field red is read by (the box's night
 * pass, game 5122: no record said whether the gain's turn had come before the player folded the start).
 */
function lookOf(press: GainPress): GainLook {
  const facts = factsNow(press.madeUnder, press.reward.point !== undefined);
  const onScreen = turnOnScreen(facts);
  const t = flowClock().now();
  press.visitSince = onScreen.is === 'waits' && onScreen.whose === 'player' ? (press.visitSince ?? t) : undefined;
  const turn = bonusGainTurn({...facts, visitMs: press.visitSince === undefined ? 0 : t - press.visitSince});
  const said = turnWords(turn);
  if (said !== press.turnSaid) {
    press.turnSaid = said;
    noteTransferTrail('bonus-gain:turn', said);
  }
  return {turn, onScreen};
}

function turnOf(press: GainPress): BonusGainTurn {
  return lookOf(press).turn;
}

/**
 * THE STAGE's TWO ANSWERS FOR THE BOOK's COVER PROOF (`StoryStage`) — read off the SCREEN, never off the visit's bound,
 * from the ONE look the ledger reads too (`lookOf`):
 *  ▸ `coveredByPlayer` — the player's own screen over the opening (a screen they opened after the commit, the start they
 *    set aside), named;
 *  ▸ `turn` — a look the player's screen does not cover: the gain's TURN HAS NOT COME (`waits` — a presentation of the
 *    same press goes first, the start's own entrance, or the player reads the press's own surface: the ledger's own
 *    word; such a look is not of the gain's owed life), or it is OPEN — its turn had come (with its ends as painted at
 *    that look: the verdict that refused them, or seen), or the time is the owner's own (the start not on screen, the
 *    shelf receded): the words a defect's line names. (The ends are read only on an open look — the book asks no more
 *    once its proof has broken.)
 * A wait on the player's time past `BONUS_GAIN_VISIT_MS` is let go as `covered` by the TURN (the rail does not lie for a
 * visit) — but the stage stood under the press's own surface the whole time, never under a screen of the player's: the
 * book reads it as the wait it was, and that end proves no cover (the counted debt — told where the player is).
 */
function stageOf(press: GainPress): StoryStage {
  return {
    coveredByPlayer: () => {
      const {onScreen} = lookOf(press);
      return onScreen.is === 'covered' ? onScreen.by : undefined;
    },
    turn: () => {
      const {onScreen} = lookOf(press);
      switch (onScreen.is) {
      case 'waits': return {waits: onScreen.on};
      case 'due': return {open: `its turn had come — the start the screen, nothing of the press holding it; ${unseenEnds(press.reward) ?? 'its ends seen'}`};
      case 'unseen': return {open: `the owner's own time — ${onScreen.why}`};
      case 'covered': return undefined;
      }
    },
  };
}

/** What the start scene says of itself while it is mounted — the one place it knows (`registerBonusGainStage`). */
export type BonusGainStage = {
  /** The scene stepped aside (a board placement, the excursion's chain, a scale glide) — `props.yielded`. */
  yielded(): boolean,
  /** Its entrance is still playing — not the deployment yet, or the ceremony not revealed. */
  entering(): boolean,
  /** «РАЗЫГРАНО» receded for an embedded step — the auto-resolve's card is not standing there. */
  shelfAway(): boolean,
};

/**
 * The scene mounts: its word is the gain's stage from now. Returns the unregister (its unmount).
 * THE STAGE GOES TO THE PARK — THE TURN IS ASKED IN THAT FLUSH: a scene unmounts because its frame left the live stack,
 * and a frame the PLAYER parked (B over the returning start) is the player's own screen over the gain's stage — said at
 * once, so the start's hold, which waits for the gain (`startController.startHoldOrphaned`), lets go in the same flush:
 * never a ledger look later with the parked frame standing on its hold (a restore affordance painted, a MarsBot turn
 * held off — `!startSceneHeld()`). Only the park: every other way a scene leaves (aside for the board, its frame gone,
 * the game screen's leave) is a wait or the owner's own time, which the ledger's look already reads. With no scene
 * registered the turn is never due — no wave is ever flown from a scene going away.
 */
export function registerBonusGainStage(next: BonusGainStage): () => void {
  stage = next;
  return () => {
    if (stage === next) {
      stage = undefined;
      if (workspaceFrameParked('start')) {
        askBonusGainTurn();
      }
    }
  };
}

// ── THE ENDS AND THE WAVE ───────────────────────────────────────────────────────────────────────────────────────────

/** The names of the source ladder's rungs, in `bonusGainSourceSelectors`' order — the refusal's words. */
const SOURCE_NAMES = ['shelf face', 'shelf slot', 'source seat', 'played table'];

function refusalOf(selector: string): string {
  const skipped: Array<{selector: string, verdict: TransferEndVerdict}> = [];
  if (firstVisibleEnd(selector, skipped) !== undefined) {
    return 'seen';
  }
  const first = skipped[0]?.verdict;
  if (first === undefined || first.visible) {
    return 'absent';
  }
  return first.by === undefined ? first.why : `${first.why} by ${first.by}`;
}

/**
 * THE ENDS THE WAVE NEEDS, as they are painted now — `undefined` when both are SEEN (a source of the ladder and every
 * rail row), else the refusal in words: the verdict of each rung (`transferEndVerdict` — unmounted · empty · hidden ·
 * faded · leaving · off-screen · covered by …), «absent» where nothing matched.
 * A CLAIM's source is its pressed point, and it is asked THE BIRTH's OWN QUESTION (`fullscreenCoverAt` — what the
 * engine's birth frame asks of a bare point before a token is born there): never «seen» on this module's word. Issue
 * #368 (CI's Autopilot, game 221002): the turn took a claim's point as seen unconditionally while the birth refused it —
 * the token never born, «its source was gone at the birth» on a turn whose line said «its ends seen». One judge.
 */
function unseenEnds(reward: BonusGainReward): string | undefined {
  const point = reward.point;
  const sources = point !== undefined ? [] : bonusGainSourceSelectors(reward.source);
  const names = reward.source === undefined ? ['source seat'] : SOURCE_NAMES;
  const pointCover = point === undefined ? undefined : fullscreenCoverAt(point);
  const sourceSeen = point !== undefined ? pointCover === undefined : sources.some((sel) => firstVisibleEnd(sel) !== undefined);
  const rows = [...new Set(reward.specs.map((spec) => spec.resource))];
  const rowsSeen = bonusGainDestinationSelectors(reward.specs).every((sel) => firstVisibleEnd(sel) !== undefined);
  if (sourceSeen && rowsSeen) {
    return undefined;
  }
  const said = [
    ...(point === undefined ? [] : [`pressed row ${pointCover === undefined ? 'seen' : `covered by ${pointCover}`}`]),
    ...sources.map((sel, i) => `${names[i] ?? sel} ${refusalOf(sel)}`),
    ...bonusGainDestinationSelectors(reward.specs).map((sel, i) => `${rows[i] ?? 'rail'} row ${refusalOf(sel)}`),
  ];
  return `ends unseen: ${said.join(' · ')}`;
}

/** The debt's diagnose: whose turn it was, and what refused the ends — the words of the ledger's line at its due. */
function describeRefusal(record: GainRecord): string {
  const turn = turnOf(record);
  const word = turn.is === 'waits' ? `waits on ${turn.on}` : turn.is === 'unseen' ? turn.why : turn.is === 'covered' ? `covered: ${turn.by}` : 'its turn';
  return `${record.reward.kind} of ${record.reward.specs.map((s) => `${s.resource}:${s.amount}`).join('+')}, ${word}; ${unseenEnds(record.reward) ?? 'ends seen'}`;
}

/**
 * THE GAIN's ONE ENTRY — the scene's edges and the ledger's redrive ask it the same question: is it the gain's turn?
 * The player's own screen over the opening ends it `covered`; a turn that is due with both ends SEEN flies it, in this
 * task; anything else waits for the next look.
 */
export function askBonusGainTurn(): void {
  // (An owed gain is one whose story stands: its end takes it out of `owedGain` in that very end — `gainClosed`.)
  const record = owedGain;
  if (record === undefined || record.closed) {
    return;
  }
  const turn = turnOf(record);
  if (turn.is === 'covered') {
    noteTransferTrail('bonus-gain:covered', {by: turn.by});
    record.story.untold('covered', 'ticked', turn.by);
    return;
  }
  if (turn.is !== 'due') {
    return;
  }
  const refused = unseenEnds(record.reward);
  if (refused !== undefined) {
    if (refused !== record.refused) {
      record.refused = refused;
      noteTransferTrail('bonus-gain:ends', {seen: false, refused});
    }
    return;
  }
  flyBonusGain(record);
}

/**
 * FLY IT — taken in THIS task (the engine resolves its source synchronously here, out of the same painted ends), its
 * story telling from here, and every spec a unit that ends at its own touchdown.
 */
function flyBonusGain(record: GainRecord): void {
  owedGain = undefined;
  bonusGainRewardState.owed = undefined;
  record.flying = true;
  bonusGainRewardState.flying++;
  const {reward, story} = record;
  noteTransferTrail('bonus-gain:wave', {kind: reward.kind, point: reward.point !== undefined});
  story.telling();
  const units = bonusGainWaveUnits(story, reward.specs);
  void runResourceTransfers({
    specs: reward.specs,
    source: reward.point !== undefined ? {point: reward.point} : {selectors: bonusGainSourceSelectors(reward.source)},
    arrival: 'auto',
    onArrive: (spec) => releaseHeldSpec(record, spec),
    onDegrade: units.degraded,
    onTouchdown: units.touchedDown,
  }).then(() => units.close());
}

/**
 * THE WAVE's UNITS — each spec of the wave ends the story's unit ONCE, by the engine's own word: TOLD only by its own
 * touchdown (`transferTouchdown` — the report the engine reads for its end sentinels); a flight never flown by the
 * engine's degrade (`transferDegraded`). A lost end's degrade waits for the report that follows it in the same
 * handler (the report is the truer word — a token its catch-up absorbed before it left its source is reported lost
 * AND unflown). A safety that fired and the late touchdowns behind it: the first word stands. The run resolved and a
 * unit no word reached: it is ended now — never left standing.
 */
export function bonusGainWaveUnits(story: Story, specs: ReadonlyArray<ResourceTransferSpec>): {
  degraded: (spec: ResourceTransferSpec, why: TransferDegradeReason) => void,
  touchedDown: (spec: ResourceTransferSpec, report: TransferFlightReport, safetyFired: boolean) => void,
  close: () => void,
} {
  const ended = new Set<ResourceTransferSpec>();
  const pending = new Map<ResourceTransferSpec, TransferDegradeReason>();
  // The story's end, HEARD (its scope's end — the teller's own record, never a read of the book): from then on a unit of
  // the wave has nothing to end.
  let over = false;
  story.scope.onEnd(() => {
    over = true;
  });
  const end = (spec: ResourceTransferSpec, verdict: StoryVerdict): void => {
    if (ended.has(spec)) {
      return;
    }
    ended.add(spec);
    pending.delete(spec);
    // (A story that ended by another word — the game screen left — takes no unit of a wave that outlived it.)
    if (!over) {
      story.unit(verdict);
    }
  };
  return {
    degraded: (spec, why) => {
      if (why === 'source-gone' || why === 'destination-gone') {
        pending.set(spec, why);
        return;
      }
      end(spec, transferDegraded(why));
    },
    touchedDown: (spec, report, safetyFired) => end(spec, transferTouchdown(report, safetyFired)),
    close: () => {
      for (const spec of specs) {
        const lost = pending.get(spec);
        if (lost !== undefined) {
          end(spec, transferDegraded(lost));
        } else if (!over && ended.size === 0 && consoleReducedMotionActive()) {
          // (The setting turned on between the promise and the flight: the engine flew nothing — by design.)
          story.design('reduced-motion');
        } else {
          end(spec, {untold: 'interrupted', shown: 'ticked', what: 'the wave returned without its verdict'});
        }
      }
    },
  };
}

/** Full reset (game switch, an abort, test cleanup): a gain still owed ended with the game screen — `cut left`. */
export function resetBonusGainReward(): void {
  const record = owedGain;
  owedGain = undefined;
  if (record !== undefined && !record.closed) {
    record.story.cut('left');
  }
  snapshot = {rows: [], source: undefined};
  armedClaim = undefined;
  stage = undefined;
  bonusGainRewardState.owed = undefined;
  bonusGainRewardState.flying = 0;
}

/**
 * WHERE THE CHIPS COME FROM, in the order the card can be standing on screen.
 *
 * A CLAIM has an explicit point (the pressed row) and never reaches this. The
 * auto-resolve does: the window is over, so the granting card is back where it
 * belongs — its family pile in the workspace's «РАЗЫГРАНО». The embed seat is
 * tried too, for the case where a stage is still holding the card in its source
 * column.
 */
export function bonusGainSourceSelectors(source: CardName | undefined): Array<string> {
  const name = source ?? '';
  if (name === '') {
    return ['[data-embed-source-slot]'];
  }
  const esc = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ?
    CSS.escape(name) : name.replace(/"/g, '\\"');
  return [
    `.con-start__played [data-played-key="${esc}"] .con-splayed__face`,
    `.con-start__played [data-played-key="${esc}"]`,
    '[data-embed-source-slot]',
    `.con-played [data-played-key="${esc}"]`,
  ];
}

/** Where the chips LAND — each gain's own rail row (its digits, the row itself): both gains are STOCK. */
export function bonusGainDestinationSelectors(specs: ReadonlyArray<ResourceTransferSpec>): Array<string> {
  return [...new Set(specs.map((spec) => `.con-res__row--${spec.resource} .con-res__digits, .con-res__row--${spec.resource}`))];
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// Never carry a PANEL HOLD across games: the «Фора» beat holds the rail to a flight that a dead shell can no longer
// fly — the owed gain's story is cut `left` here, its lie let go.
sessionState('bonus-gain-reward', resetBonusGainReward, 390);
