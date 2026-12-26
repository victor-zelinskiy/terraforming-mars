/*
 * @console-shared LIVE — console native stands on this file.
 *
 * STAGED PLAY — the cell pick as the LAST REVERSIBLE STEP of playing a
 * tile-placing card (docs/TILE_PLAY_STAGED_COMMIT.md).
 *
 * «Разыграть» on a card whose preview carries a `StagedPlacementModel` submits
 * NOTHING: the composer's assembled batch is parked here, the workspace yields
 * to the board, and the board runs an ordinary placement pick fed by the staged
 * payload (a synthetic SelectSpace-shaped prompt — same binder, same reticle,
 * same dossier). Only the cell CONFIRM posts — the one batch, with the chosen
 * space appended as its tail (`fixed` placements post the batch unchanged; the
 * server places the reserved cell itself). B before that restores the composer
 * with every capture intact; nothing was ever sent, so the cancel has no
 * consequences BY CONSTRUCTION.
 *
 * THE SAME STORE HAS A SECOND KIND OF TARGET — a RESOLUTION (the STAGED VOTE
 * of a card that places a delegate by being played: Turmoil Redux TR03,
 * docs/TURMOIL_REDUX_POLITICAL_DONATION.md). «Выбрать резолюцию» submits
 * nothing either: the batch parks here, the Parliament's vote mode opens
 * INSIDE the hand workspace fed by the staged prompt, and its confirm posts
 * the one batch with the party answer as the ADDRESSED tail. One store, one
 * `stagedPlayActive()`, one abort battery — the target is what differs.
 *
 * …AND THE RESOLUTION DOOR HAS A SECOND FLOW: a blue card's ACTION that
 * places a delegate (Turmoil Redux TR15 Martian Census — «3 data from here →
 * a delegate on a resolution»). The batch's head is the ACTION (`flow:
 * 'action'`), the vote mode stands INSIDE «Действия карт» (the composer
 * hosts it beside its source card, `[data-embed-slot="action-parliament"]`),
 * and its confirm posts the same addressed `party` tail.
 *
 * …AND A FOURTH: a COLONY TILE (the STAGED COLONY of a card that moves a chosen
 * tile's track by being played: Turmoil Redux TR07 Colony Sponsors,
 * docs/TURMOIL_REDUX_COLONY_SPONSORS.md). «Выбрать колонию» submits nothing:
 * the colony grid opens INSIDE the hand workspace fed by the staged prompt
 * (every candidate showing where its marker lands), A on a tile descends to
 * its stage, and the stage's confirm posts the one batch with the colony
 * answer as the ADDRESSED tail (`{type: 'colony', colonyName, stagedFor}`).
 *
 * This module owns only the state + its tiny lifecycle; the shell owns every
 * decision (what yields, what restores, what submits) — mirroring the other
 * client-side placement hand-offs (convert-plants, a task's nested space).
 */
import {reactive} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {TileType} from '@/common/TileType';
import {StagedColonyModel, StagedPlacementModel, StagedVoteModel} from '@/common/models/ActionPreviewModel';
import {SelectProjectCardToPlayModel} from '@/common/models/PlayerInputModel';
import {ResolutionId} from '@/common/parliament/ParliamentTypes';
import {ResourceTransferSpec, railRowKey} from '@/client/console/resourceTransfer/resourceTransferModel';
import {paidOnRow} from '@/client/console/resourceTransfer/railTruth';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {
  beginPanelRewardHold,
  noteTransferTrail,
  releasePanelRewardHold,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {measureBoardHexRect} from '@/client/console/tilePlacement/consoleTilePlacement';
import {ArmedPlayEffectModel} from '@/common/models/ArmedPlayEffectModel';
import {releaseStagedArmedSpends} from '@/client/console/armedEffectFlight';
import {claimVpShares, dropVpClaim, flyVpShares, releaseVpShares} from '@/client/console/scoreCell/vpShareLedger';
import {onPressUnlanded} from '@/client/console/transport/pressUnwind';
import {flightNotBegun, runToldTransfers} from '@/client/console/resourceTransfer/toldTransfers';
import {declareStory} from '@/client/console/story/storyBook';
import {StockPrice, stockPriceOfBatch} from '@/client/console/afterPrice';

/** What of this module is promised as a flight of tokens (FREEZE ZERO, stage 8): not flown, it is said — by whose it was. */
const STAGED_SEAL_STORY = declareStory('token:staged-seal', {
  says: 'the card\'s gains leave the tile it has just placed for the rail',
  witness: 'touchdown',
  measured: true,
});

/**
 * The score cell's ledger owner of the card-seal wave (TR55): a staged play's card is no longer on screen when its
 * answer lands — its PRINTED points are born on the tile that seals it, after the card's own gains, like them.
 */
export const STAGED_PLAY_VP_OWNER = 'staged-play';
/** The card's own play outranks the tile scene of the same response (the hero's rank). */
const STAGED_PLAY_VP_RANK = 10;

/**
 * The composer's raw capture snapshot — written by ConsolePlayCardConfirm at
 * the staged confirm, applied back by it after the preview reload when the
 * player returns with B. Deliberately OPAQUE to everyone else: the composer
 * writes it and the composer reads it, so no inverse mapping of the wire
 * payload ever exists to drift.
 */
export type PlayComposerDraft = {
  cardName: CardName;
  selectedPos: number | undefined;
  capturedPre: Record<number, unknown>;
  capturedOption: unknown;
  captured: Record<number, unknown>;
  amounts: Record<string, number>;
  floaters: Record<string, number>;
  picks: Record<string, string>;
  multiPicks: Record<string, ReadonlyArray<string>>;
  payCounts: Record<string, number>;
  playedTargetResults: Record<string, unknown>;
  /** The rows seeded with their sole candidate (T14 · CC) — the mark survives the round trip. */
  seeded?: Record<string, 'sole' | 'all'>;
  focusIdx: number;
};

/** A staged door's locked receipt: an amount and the icon it is counted in (`megacredits`, a card resource). */
export type StagedReceipt = {amount: number, icon: string};

/**
 * WHAT the staged step picks before the one submit — exactly one of:
 *  · a CELL (`cell`): the board runs the pick, the space rides the batch's tail;
 *  · a RESOLUTION (`resolution`): the Parliament's vote mode runs the pick
 *    inside the workspace the card is played from, the party rides the tail;
 *  · a COLONY TILE (`colony`): the colony grid runs the pick inside the
 *    workspace the card is played from, the tile's stage confirms it, the
 *    colony rides the tail.
 */
export type StagedPlayTarget =
  | {kind: 'cell', placement: StagedPlacementModel}
  | {kind: 'resolution', vote: StagedVoteModel}
  | {kind: 'colony', pick: StagedColonyModel};

export type StagedPlayArm = {
  /**
   * WHICH staged flow this is — a card PLAY (the hand composer: the batch's
   * head plays a project card) or a blue-card ACTION (the ДЕЙСТВИЯ КАРТ
   * composer: the head activates an action). The board half is identical;
   * the flows differ in what B restores and how a world move reconciles
   * (an action's card is ALWAYS in the tableau, so tableau membership can
   * never witness «our commit landed» there).
   *
   * …and a card PLAYED THROUGH A LAW (Turmoil Redux RX36 Live Experiments — the
   * design rule of 2026-10-20: such a play keeps every reversible door an
   * ordinary play has). The batch's head is the LAW's (`[menu option, the card
   * addressed to the law, …]`), the ritual lands the card in the law's stage
   * («Действия карт»), a hosted step stands in that stage, and B restores the
   * law's stage with its slot (`lawRestore`). Like a play, the card's tableau
   * membership witnesses the commit.
   */
  flow: 'play' | 'action' | 'law';
  cardName: CardName;
  isEvent: boolean;
  /** The complete batch the composer assembled (`buildPlayCardBatch` /
   *  `buildActionBatch`'s own wire shape — opaque here) — posted verbatim at
   *  the cell confirm (+ the space tail for a non-fixed placement). */
  batch: ReadonlyArray<unknown>;
  target: StagedPlayTarget;
  /**
   * The staged door's LOCKED RECEIPT — what the commit will charge for the card, as the composer settled
   * it: the PLAY's price in M€ (TR03), or the ACTION's own cost chip (TR15: «Карта · 3 data»). Read by the
   * vote mode beside the delegate's source; the mode cannot change it, B walks back to the composer.
   */
  receipt?: StagedReceipt;
  /**
   * What the POST takes from the stock, where the batch does not say it all: a law paid in M€ alone asks for no payment, so its price stands
   * in no answer. Absent: the batch's own payments are the whole of it (`stockPriceOfBatch`).
   */
  paid?: StockPrice;
  /**
   * The CARD a reward the cell decides will land on — the pick of the play's
   * basis step (Arboretum: «1 data for each adjacent city» onto the card chosen
   * in the composer). The server cannot know it before the batch is sent, so
   * the board's dossier reads it here and prints that card's `before → after`
   * beside the cell's amount. Absent for every other play.
   */
  cardTarget?: CardName;
  /** The play's immediate gains (composer-extracted) — the card-seal beat's
   *  reward wave. Play flow only. */
  rewards?: ReadonlyArray<ResourceTransferSpec>;
  draws: number;
  deckCheck: boolean;
  /** PLAY flow restore: the shell's own pending descriptor… */
  pending?: {cardName: CardName, input: SelectProjectCardToPlayModel};
  /** …and the play composer's capture snapshot. */
  draft?: PlayComposerDraft;
  /** ACTION flow restore: which action to re-seat + the action composer's own
   *  opaque capture snapshot (written and read only by ConsoleActionComposer). */
  actionRestore?: {cardName: CardName, nodeIndex: number, composer: unknown};
  /** LAW flow restore: the law whose stage comes back on B (its slot re-seats from `consolePlayPick`'s draft). */
  lawRestore?: {resolution: ResolutionId};
  /** Whether entering staged play moved a workspace stack aside (and so
   *  whether B must bring one back). */
  yieldedStack: boolean;
  /**
   * THE ONE-PLAY CLASS (TR49): the armed effects this play SPENDS, as the server's forecast read them before the
   * press — the landing ritual draws them out of the dock into the card (`armedEffectFlight.stageArmedSpends`); the
   * chip stays gone until the staged play is over (`clearStagedPlay` — committed, or cancelled and back).
   */
  armedSpends?: ReadonlyArray<ArmedPlayEffectModel>;
};

export const stagedPlayState = reactive({
  arm: undefined as StagedPlayArm | undefined,
  /** The batch is on the wire (or being physically presented). Set at the cell
   *  confirm; cleared by the transport abort battery on a refusal (back to the
   *  locked cell, still cancellable) or by the shell's finalize on success. */
  committing: false,
});

export function stagedPlayActive(): boolean {
  return stagedPlayState.arm !== undefined;
}

/** The staged CELL pick's board data (undefined for a staged vote / nothing staged). */
export function stagedPlacementOf(arm: StagedPlayArm | undefined = stagedPlayState.arm): StagedPlacementModel | undefined {
  return arm?.target.kind === 'cell' ? arm.target.placement : undefined;
}

/**
 * THE CELL IS THE BRANCH PICK'S ANSWER (P67 · GK — `StagedPlacementModel.nestedInBranch`): the live prompt nests its
 * `SelectSpace` inside the `OrOptions` (the World Government's «Add an ocean»), so the cell replaces the RESPONSE of the
 * batch's last `or` answer — its index and its pre-select address kept — instead of riding as the tail. A batch with no
 * `or` answer is returned with the cell appended (never silently dropped). Pure.
 */
export function nestCellInBranchPick(batch: ReadonlyArray<unknown>, cell: {type: 'space', spaceId: string, movedFrom?: string}): Array<unknown> {
  const out = [...batch];
  for (let i = out.length - 1; i >= 0; i--) {
    const answer = out[i] as {type?: unknown} | undefined;
    if (answer !== undefined && answer !== null && answer.type === 'or') {
      out[i] = {...answer, response: {type: 'space', spaceId: cell.spaceId}};
      return out;
    }
  }
  return [...out, cell];
}

/** The staged VOTE's prompt (undefined for a staged cell / nothing staged). */
export function stagedVoteOf(arm: StagedPlayArm | undefined = stagedPlayState.arm): StagedVoteModel | undefined {
  return arm?.target.kind === 'resolution' ? arm.target.vote : undefined;
}

/** The staged COLONY pick's prompt (undefined for a staged cell / vote / nothing staged). */
export function stagedColonyOf(arm: StagedPlayArm | undefined = stagedPlayState.arm): StagedColonyModel | undefined {
  return arm?.target.kind === 'colony' ? arm.target.pick : undefined;
}

/**
 * A staged target that stands as a STEP INSIDE the hand workspace (the
 * Parliament's vote mode, the colony grid) — never the board. One question for
 * every hosted target: the entry, the commit, B and the ending are the same
 * phrase for both, only the frame differs.
 */
export function stagedHostedTarget(arm: StagedPlayArm | undefined = stagedPlayState.arm): boolean {
  return arm?.target.kind === 'resolution' || arm?.target.kind === 'colony';
}

/**
 * THE WORKSPACE A HOSTED STAGED STEP STANDS IN — the flow decides it: a PLAY's
 * step stands in the hand it is played from (TR03 / TR07), an ACTION's in
 * «Действия карт» (TR15). One answer for the entry, the commit, B and the end.
 */
export function stagedStepHost(arm: StagedPlayArm | undefined = stagedPlayState.arm): 'hand' | 'card-actions' | undefined {
  if (!stagedHostedTarget(arm)) {
    return undefined;
  }
  return arm?.flow === 'play' ? 'hand' : 'card-actions';
}

/**
 * THE RELEASE of a staged step's entry — the surface the step rises over (the hand's landing scene and
 * composer, the action composer's setup) lets go IN PLACE in this many ms while the step surfaces out of the
 * same rect by its own CSS entry. One number for every host.
 */
export const STAGED_STEP_RELEASE_MS = 200;

/** What the one POST of a staged door takes from the viewer's stock, unit by unit — every reading beside the pick counts on from it. */
export function stagedPaidOf(arm: Pick<StagedPlayArm, 'batch' | 'paid'>): StockPrice {
  return arm.paid ?? stockPriceOfBatch(arm.batch);
}

export function armStagedPlay(arm: StagedPlayArm): void {
  stagedPlayState.arm = arm;
  stagedPlayState.committing = false;
}

export function markStagedPlayCommitting(): void {
  if (!commitArm.mayArm()) {
    return; // (a press while another is on its way: the funnel refuses it, so it arms — and overwrites — nothing)
  }
  stagedPlayState.committing = true;
  commitArm.raise(); // (for THIS press — pressUnwind.ts)
}

/** A refused/lost submit — the placement rolls back to its locked cell and the
 *  staged play stays live (the player may retry or B out). Called from the
 *  transport abort battery. */
export function abortStagedPlayCommit(): void {
  stagedPlayState.committing = false;
  pendingSeal = undefined;
  // A refused commit scored nothing: the seal's claim on the card's points ends with it.
  dropVpClaim(STAGED_PLAY_VP_OWNER);
}

/** The staged play is over (committed and applied, or cancelled). */
export function clearStagedPlay(): void {
  stagedPlayState.arm = undefined;
  stagedPlayState.committing = false;
  // The armed effects the ritual drew into the card: the applied view no longer has them (committed), or the
  // play came back to its composer and they are armed again (cancelled) — either way the view speaks now.
  releaseStagedArmedSpends();
}

// ── THE CARD-SEAL REWARD WAVE (stage-4 §8-bis, minimal form) ────────────────
//
// The card's OWN immediate gains (production / stock — the composer-extracted
// `rewards`) must not snap silently while the flow ends on the board: their
// visual source is the PLACED TILE («всё, что дала карта, рождается НА тайле»).
// Armed at the cell confirm; the hold is seeded in the transport's synchronous
// seed block (same law as every reward hold); the wave flies from the tile
// after the placement hero's own beats, each counter ticking at its chip's
// touchdown. The full card-seal choreography (the plaque + the action-commit
// impulse) layers on top of this later — the wave's origin contract is already
// the tile.

// THE SEAL OUTLIVES A RESPONSE: its placement may be parked behind another prompt (below), and the server pays the card's
// gains when it gets to them. So each gain is HELD ONCE, and with the response that pays it (`seedStagedPlayRewardHold`).
//
// …AND NOTHING IS HELD FOR A PLAYER'S DECISION: a parked cell waits for the answer to the prompt in front of it, as long as the
// player takes, and an instrument tells the truth at once (`state-delivery-and-handoff.md`). What an answer pays while the cell
// stays parked ticks with that answer; the wave keeps what is still to be paid. (Nuclear Zone over 0 °C: the score cell stood
// two points above the server's word through the whole choice of the bonus ocean — the gallery of the fixtures, 2026-12-25.)

type StagedSeal = {spaceId: string, card: CardName | undefined, specs: ReadonlyArray<ResourceTransferSpec>, /** Those held on the panel now. */ held: Set<ResourceTransferSpec>};
let pendingSeal: StagedSeal | undefined;

// ── THE PARKED PIN (the interleaved-prompt class) ───────────────────────────
//
// The commit's response can come back WITHOUT our tile: a threshold bonus
// ocean jumped the queue ahead of the card's own placement (raising
// temperature past 0°C — Nuclear Zone, Comet, …), and the server PARKED the
// addressed cell behind it (`deferredInputBatch`; the self model carries the
// fact as `stagedPlacementPending`). The flow is COMMITTED — the workspace is
// gone for good, B restores nothing — but the presentation stays owed: the
// card-seal wave may only fly once the pinned tile actually lands, and must
// release honestly if the server drops the pin (the placement re-asked live).
// The pin MIRRORS the server fact — it resolves on version moves, never on a
// client clock.

export type StagedPinInfo = {
  cardName: CardName,
  spaceId: string,
  tileType?: TileType,
  /** A parked MOVE (TR14): the cell the city leaves — the pin holds BOTH cells, and its landing is one relocation. */
  movedFrom?: string,
};

export const stagedPinState = reactive({
  pin: undefined as StagedPinInfo | undefined,
});

/** The commit landed but the cell is parked behind an interloper prompt. */
export function beginStagedPin(pin: StagedPinInfo): void {
  stagedPinState.pin = pin;
}

export function stagedPinParked(): boolean {
  return stagedPinState.pin !== undefined;
}

/** The pinned placement LANDED (the server's drain auto-placed it) — the
 *  seal wave is free to fly from the tile. */
export function resolveStagedPinLanded(): void {
  stagedPinState.pin = undefined;
}

/** The server DROPPED the pin (the placement is being re-asked live): release
 *  the held rewards honestly — counters tick in place, no flight from a tile
 *  that never landed. The live re-ask then runs today's ordinary flow. */
export function resolveStagedPinDropped(): void {
  stagedPinState.pin = undefined;
  const seal = pendingSeal;
  pendingSeal = undefined;
  seal?.held.forEach((spec) => releasePanelRewardHold(spec));
  // …and the card's points: no tile to be born on — they tick now, named beside the score cell (TR55).
  releaseVpShares(STAGED_PLAY_VP_OWNER, {untold: {reason: 'no-source', what: 'the pinned placement was dropped — no tile to be born on'}});
  dropVpClaim(STAGED_PLAY_VP_OWNER);
}

/** Called at the cell confirm, BEFORE the submit — the wave's plan. */
export function armStagedSeal(spaceId: string): void {
  if (!commitArm.mayArm()) {
    return; // (a press while another is on its way: the funnel refuses it, so it arms — and overwrites — nothing)
  }
  const specs = (stagedPlayState.arm?.rewards ?? []).filter((s) => s.amount > 0);
  const card = stagedPlayState.arm?.cardName;
  // THE CARD'S PRINTED POINTS ride the seal too (TR55): claimed at the confirm, held by the ledger in the apply
  // block, born on the tile after the card's gains — a seal with no gain still owes its points' token.
  if (card !== undefined && stagedPlayState.arm?.flow !== 'action') {
    claimVpShares(STAGED_PLAY_VP_OWNER, (share) => share.source.kind === 'card' && share.source.card === card, STAGED_PLAY_VP_RANK);
  }
  pendingSeal = specs.length > 0 || card !== undefined ? {spaceId, card, specs, held: new Set()} : undefined;
  commitArm.raise(); // (for THIS press — pressUnwind.ts)
}

/**
 * Transport seed block (synchronous with the commit — see seedRewardHolds), asked at EVERY response while the seal is
 * owed. A gain already held is not held again: a parked seal was, on each answer that came before its tile, and the wave
 * let go of one of them. A row the server has not paid yet waits for the response that pays it: Ecological Experiment's
 * 3 data stood held behind the bonus ocean its raise had earned, and the counter read three less than the card had.
 * (A server that does not count says nothing, and the promise stands.)
 *
 * …AND AN ANSWER THAT LEAVES THE CELL PARKED HOLDS NOTHING (the server's own marker says so): what it paid is told by the counters
 * themselves, the card's points among them — the claim is dropped before the score ledger's seed, which names their cause.
 */
export function seedStagedPlayRewardHold(before?: PlayerViewModel, after?: PlayerViewModel): void {
  const seal = pendingSeal;
  if (seal === undefined) {
    return;
  }
  const waiting = seal.specs.filter((spec) => !seal.held.has(spec));
  const promised = new Map<string, number>();
  waiting.forEach((spec) => promised.set(railRowKey(spec), (promised.get(railRowKey(spec)) ?? 0) + spec.amount));
  const paid = waiting.filter((spec) => {
    const amount = promised.get(railRowKey(spec)) ?? 0;
    return (paidOnRow(before, after, railRowKey(spec)) ?? amount) >= amount;
  });
  if (paid.length < waiting.length) {
    noteTransferTrail('seal:owed', {rows: waiting.filter((spec) => !paid.includes(spec)).map(railRowKey)});
  }
  if (seal.card !== undefined && after?.stagedPlacementPending?.card === seal.card) {
    noteTransferTrail('seal:parked', {told: paid.map(railRowKey)});
    pendingSeal = {...seal, specs: seal.specs.filter((spec) => !paid.includes(spec))};
    dropVpClaim(STAGED_PLAY_VP_OWNER);
    return;
  }
  if (paid.length > 0) {
    paid.forEach((spec) => seal.held.add(spec));
    beginPanelRewardHold(paid);
  }
}

/** Fly the card's gains FROM the placed tile into the rail. Runs after the
 *  tile hero's own reward beats; degrades to an honest immediate release when
 *  the hex cannot be measured (never a stuck hold). */
export function runStagedSealWave(): Promise<void> {
  if (stagedPinState.pin !== undefined) {
    // The pinned placement has not landed yet (parked behind an interloper prompt) — the wave stays OWED: what the server is still
    // to pay flies on the response that resolves the pin (what it has paid was told already — the seed above).
    return Promise.resolve();
  }
  const seal = pendingSeal;
  pendingSeal = undefined;
  if (seal === undefined) {
    return Promise.resolve();
  }
  // (What no response has paid is not flown: a token for it would be a number nobody has.)
  const specs = seal.specs.filter((spec) => seal.held.has(spec));
  const rect = measureBoardHexRect(seal.spaceId);
  if (rect === undefined) {
    if (specs.length > 0) {
      flightNotBegun(STAGED_SEAL_STORY, 'not-measured', `the sealed tile at ${seal.spaceId} could not be measured`, specs.length);
    }
    for (const spec of specs) {
      releasePanelRewardHold(spec);
    }
    releaseVpShares(STAGED_PLAY_VP_OWNER, {untold: {reason: 'not-measured', what: 'the sealed tile could not be measured'}});
    dropVpClaim(STAGED_PLAY_VP_OWNER);
    return Promise.resolve();
  }
  const centre = {x: rect.x + rect.w / 2, y: rect.y + rect.h / 2};
  const gains = specs.length === 0 ? Promise.resolve() : runToldTransfers(STAGED_SEAL_STORY, `at ${seal.spaceId}`, {
    specs,
    source: {point: centre},
    arrival: 'auto',
    fromBoard: true,
    onArrive: (spec) => releasePanelRewardHold(spec),
  });
  // …then the card's printed points, from the same tile (a loss walks the token back INTO it — PL-104's way out).
  return gains
    .then(() => flyVpShares(STAGED_PLAY_VP_OWNER, () => centre, {fromBoard: true}))
    .then(() => {
      releaseVpShares(STAGED_PLAY_VP_OWNER, {untold: {reason: 'interrupted', what: 'the seal\'s wave ended without it'}});
      dropVpClaim(STAGED_PLAY_VP_OWNER);
    });
}

/** Is a seal wave still owed? (The transport's fallback path asks.) */
export function stagedSealPending(): boolean {
  return pendingSeal !== undefined;
}

// A PRESS THAT DID NOT LAND (refused, lost): what this module armed for it unwinds — declared here, run by the
// transport's ordered pass (architecture v2 — PLAN §5 · L1; the number is its place — `unwindUnlandedPress`).
// A STAGED play's commit: the batch never landed, so the staged play is simply «not yet sent» again — still
// cancellable, still retryable.
const commitArm = onPressUnlanded('staged-play-commit', abortStagedPlayCommit, 151);
