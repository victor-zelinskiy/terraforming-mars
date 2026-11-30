/**
 * @console-shared LIVE — console native stands on this file.
 *
 * WHAT BECAME OF A DRAWN BATCH's SCENE — ONE record for every scene that starts itself over a batch.
 *
 * A drawn batch stays current until its last card is taken, so a scene that starts itself when a batch arrives must know
 * «this batch has already had its scene». Each scene kept that answer for itself, in the very field that says which batch
 * it stages NOW (`stagedEventId`) — and an abort clears that field (it must: the overlay unveils on it). The batch a
 * scene had just given up on then looked like one nobody had ever claimed: the scene took it again, met the same reason
 * to give it up, and so on for as long as the batch stood untaken. The deck's scene did it on 2026-11-17
 * (`liveness/oscillating`, seeds fz1 / fz3) and was cured by a memory of its own; the board's card-bonus scene had no
 * such memory (the autopilot's game ap0:159018, issues #233 / #236 / #237). A third scene would have started without one.
 *
 * So the answer is kept once, by the batch's id, and:
 *   · a scene ENDS ITS RUN ONLY THROUGH `endBatchScene`: the outcome is written FIRST, then the run ends. There is no
 *     moment in which a scene is over and nothing says what became of its batch;
 *   · every self-arm asks `batchHadItsScene`. THE FIRST DECISION STANDS, whichever scene took it: a batch one scene gave
 *     up on is the overlay's, never another scene's;
 *   · giving up is SAID, once, with its reason (`netEnded`): the cards come, but the player is shown no scene;
 *   · `stagedEventId` means what is staged now, and nothing else.
 *
 * The record is bounded (only a batch still on screen can be asked about), and it goes with the game screen AFTER the
 * scenes' own teardown: batch ids are small numbers counted per game, so a decision kept across games would take the
 * next game's scenes away.
 *
 * A scene armed by something other than the batch, with a memory of its own, is not this record's (a colony trade is
 * armed by its TRADE, `seenTradeIds`). Guard: `tests/console/batchSceneRecord.spec.ts`.
 */
import {reactive} from 'vue';
import {sessionState} from '@/client/console/session/consoleSession';
import {netEnded} from '@/client/diagnostics/netEnded';

export type CardScene = 'deck-draw' | 'board-card-bonus';

export type CardSceneEnd =
  /** The scene played to its end. */
  | {kind: 'played'}
  /** The scene could not play: the overlay shows the batch without it. `why` — fixed words (they are the class). */
  | {kind: 'given-up', why: string}
  /** The game screen left under the scene: nothing is decided about the batch, and nothing is said. */
  | {kind: 'left'};

/** `stood` — the batch was already on screen when the layer mounted (a reload): it is never animated. */
export type BatchSceneOutcome = 'played' | 'given-up' | 'stood';

const MEMORY = 16;

const record = reactive({rows: [] as Array<{eventId: number, scene: CardScene, outcome: BatchSceneOutcome}>});

/** Write the batch's outcome unless it already has one. Returns whether this call decided it. */
function decide(scene: CardScene, eventId: number, outcome: BatchSceneOutcome): boolean {
  if (batchHadItsScene(eventId)) {
    return false;
  }
  record.rows.push({eventId, scene, outcome});
  record.rows.splice(0, Math.max(0, record.rows.length - MEMORY));
  return true;
}

/** Has anything been decided about this batch's scene? (Reactive: a self-arm's computed reads it.) */
export function batchHadItsScene(eventId: number): boolean {
  return record.rows.some((row) => row.eventId === eventId);
}

export function batchSceneOutcome(eventId: number): BatchSceneOutcome | undefined {
  return record.rows.find((row) => row.eventId === eventId)?.outcome;
}

/**
 * THE ONE WAY A SCENE'S RUN ENDS: what became of its batch is written, THEN `endRun` runs. `eventId` is undefined for a
 * scene that never got its batch (an arm at the submit, recalled): there is nothing to decide.
 */
export function endBatchScene(scene: CardScene, eventId: number | undefined, end: CardSceneEnd, endRun: () => void): void {
  if (eventId !== undefined && end.kind !== 'left' && decide(scene, eventId, end.kind) && end.kind === 'given-up') {
    netEnded(`card-scene:${scene}-${end.why}`, `batch ${eventId} is shown without its scene`);
  }
  endRun();
}

/** The batch was on screen before the layer stood (a reload straight into a reveal) — no scene replays it. */
export function noteBatchStood(scene: CardScene, eventId: number): void {
  decide(scene, eventId, 'stood');
}

/** A full reset (specs, a game switch). */
export function resetBatchSceneRecord(): void {
  record.rows = [];
}

// THE GAME SCREEN LEAVES: after both scenes' own teardown (530 · 540) — whatever they wrote while leaving goes too.
sessionState('batch-scene-record', resetBatchSceneRecord, 545);
