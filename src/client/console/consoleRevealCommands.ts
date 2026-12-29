/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE DRAWN-REVEAL COMMAND CONTRACT — one pure builder, every host.
 *
 * A drawn batch is presented in two places now: the standalone full-bleed
 * overlay (a draw the player did not open a workspace for — a tile bonus, a
 * colony payout, an opponent-triggered effect) and EMBEDDED inside the
 * workspace that claimed it (consoleWorkspaceOutcome). Both drive the SAME
 * component with the SAME input handler, so they must offer the same buttons —
 * a player who learns «B = взять все» in one host and finds B doing something
 * else in the other has been taught a lie by the interface.
 *
 * The contract used to live as a hard-coded array inside ConsoleShell.commands.
 * That is precisely the shape the console rules forbid for pending copy
 * (consoleTaskSummary's «never hardcode a pending label at a call site»), and
 * the second host would have had to hand-copy it — the same drift that produced
 * four diverged admission gates before consolePromptAdmission.
 *
 * PURE: no DOM, no reactive reads. The hosts pass what they know.
 */
import type {ConsoleCommand} from '@/client/console/consoleCommandModel';
import type {BonusDiscardStep} from '@/client/console/colonyTrade/colonyBonusDiscardStep';

export type DrawnRevealCommandCtx = {
  /**
   * The payout's MANDATORY closing step (Pluto's «draw N, discard N»), when the
   * batch has one. `ready` flips A from «взять карту» to that step and removes
   * the take-all exit — the step cannot be skipped.
   */
  closer?: BonusDiscardStep;
  /** The batch names an inspectable CARD source → L3 opens it. */
  hasCardSource: boolean;
  /**
   * The scene's source is a board CELL (TR57, decision 6) → L3 shows it on the board; while it is shown
   * (`peeking`) the bar offers only the way back — the cards wait, nothing is taken from under a peek.
   */
  hasCellSource?: boolean;
  peeking?: boolean;
  /** The conditional search discarded at least one card → R3 opens the pile. */
  hasDiscards: boolean;
  /**
   * More than one card remains takeable → the bar leads with the ◄► nav hint
   * in the SAME slot the buy pick's bar uses. A single card genuinely has no
   * navigation — the hint goes, the grid does not change (the buy parity
   * contract: one structure, content-level differences only).
   */
  multi?: boolean;
  /**
   * Every card still on the table was ALREADY DISCARDED by the rules (a mandatory discard that met a hand with no
   * other card — CardDrawRevealModel.autoDiscarded, К-5): A sends it to the discard («В сброс»), never «Взять», and
   * there is no take-all — nothing here goes into the hand.
   */
  autoDiscarded?: boolean;
  /**
   * The cards are still on their way to the stage, which takes no press until they have landed (`ConsoleRevealOverlay`,
   * the gate `reveal-busy`): the same verbs stand in the same places, not lit — a swallowed window is declared.
   */
  arriving?: boolean;
};

/**
 * The command run for a DRAWN reveal. A is «take», or the closing step once
 * everything has been taken; B is the take-all shortcut and NEVER an exit —
 * a draw is not cancellable, and offering «назад» would promise otherwise.
 */
export function drawnRevealCommandRun(ctx: DrawnRevealCommandCtx): Array<ConsoleCommand> {
  const run = verbsOfTheBatch(ctx);
  return ctx.arriving === true ? run.map((cmd) => ({...cmd, enabled: false})) : run;
}
function verbsOfTheBatch(ctx: DrawnRevealCommandCtx): Array<ConsoleCommand> {
  if (ctx.peeking === true) {
    return [{control: 'stickL', label: 'Back to the cards', priority: 1}, {control: 'back', label: 'Back to the cards'}];
  }
  const cmds: Array<ConsoleCommand> = [];
  const closerReady = ctx.closer?.ready === true;
  if (ctx.multi === true && !closerReady) {
    cmds.push({control: 'dpadH', label: 'Navigate'});
  }
  const take = ctx.autoDiscarded === true ? 'To the discard' : 'Take card';
  cmds.push({control: 'confirm', label: closerReady ? (ctx.closer?.label ?? take) : take});
  cmds.push({control: 'secondary', label: 'Inspect'});
  if (ctx.hasCardSource || ctx.hasCellSource === true) {
    // L3 = the SOURCE, in BOTH hosts. The embedded workspace does keep the
    // source hero standing beside the result — but past the commit X belongs
    // to the RESULT, so without this entry the source would have no inspect
    // verb at all. One console-wide grammar: X = the current object, L3 = the
    // source that produced it.
    // priority 1 (not the stick default 3): unlike the global stick hints,
    // this verb is discoverable NOWHERE else — the narrow Deck bar must shed
    // the self-evident hints before it ever sheds this one.
    cmds.push({control: 'stickL', label: 'Source', priority: 1});
  }
  if (ctx.hasDiscards) {
    cmds.push({control: 'stickR', label: 'Discarded pile'});
  }
  if (!closerReady && ctx.autoDiscarded !== true) {
    cmds.push({control: 'back', label: 'Take all cards'});
  }
  return cmds;
}
