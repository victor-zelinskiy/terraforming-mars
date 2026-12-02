/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE CARDACTIONS CONTROLLER — taken out of ConsoleShell.vue (architecture v2).
 */
import {pressMayBeSent} from '@/client/console/transport/pressGate';
import type {UnwrapRef} from 'vue';
import {computed} from 'vue';
import {scopedState} from '@/client/console/session/scopedState';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardName} from '@/common/cards/CardName';
import {SubmitTicket, transportState} from '@/client/console/transport/gameTransport';
import {WorkspaceFrameKind} from '@/client/console/consoleWorkspaceStack';
import {closeConsoleLayers} from '@/client/console/consoleRouter';
import {beginAwaitingHandoff, clearAwaitingHandoff, surfaceMotionState} from '@/client/console/surfaceMotion/surfaceMotionState';
import {AWAITING_SAFETY_MS} from '@/client/console/surfaceMotion/surfaceMotionModel';
import {surfaceLeaveHook} from '@/client/console/surfaceMotion/surfaceMotionDirector';
import {type LawPlayDetail} from '@/client/console/consolePlayPick';
import {armBlockadeExecution, beginBlockadeExecution, consumeBlockadeExecution, deltaBlockadeResponseOf} from '@/client/console/hydroFlow/deltaBlockadeEntry';
import type {WheelController} from '@/client/console/shell/wheelController';
import {useFlowScope} from '@/client/console/session/useFlowScope';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';

/**
 * The awaiting handoff's expiry, once the server ANSWERED and only the commit's fold is owed: the fold ends it (its
 * tokens' surface clear is bounded at 9 s from their start, the arbiter grants an owed fold 12 s) — this is the hard
 * ceiling past all of them, for a fold that never runs. Counted from the submit's own expiry.
 */
export const AWAITING_FOLD_OWED_MAX_MS = 20_000;

/**
 * WHAT THIS CONTROLLER READS OF THE REST OF THE SHELL — its port. Every member here is a dependency the monolith
 * hid behind `this`; a row marked WRITTEN is state this domain changes but does not own (the next thing to untangle).
 */
export type CardActionsPort = {
  armLawPlayLanding(detail: LawPlayDetail | undefined): void,
  collapseWorkspace(): void,
  /** WRITTEN here. */ commitFoldOwed: boolean,
  concludeWorkspaceFlowOrOwe(kind: WorkspaceFrameKind, servedPromptHolds?: boolean): boolean,
  parliamentLeaveRelease: (() => void) | undefined,
  readonly playerView: PlayerViewModel,
  submitBatch(responses: ReadonlyArray<unknown>, promptId?: number): SubmitTicket,
  wheelCounts: UnwrapRef<WheelController['wheelCounts']>,
};

export function createCardActionsController(shell: CardActionsPort) {
  // The controller's own scope (architecture v2 — PLAN §10 · C1): it ends with the shell, and its timers with it.
  const flow = useFlowScope('card-actions-controller');
  // ── state ────────────────────────────────────────────────────────────────────────────────────────────────────────
  /** …and «Действия карт» is ending WITH its hosted Parliament step (TR15): the step rides `cardActionsLeaveHook`. */
  const cardActionsDissolveArmed = scopedState('card-actions-dissolve-armed', false);

  // ── derived ──────────────────────────────────────────────────────────────────────────────────────────────────────
  const actionsAvailableCount = computed((): number => {
    return shell.wheelCounts.cardActions;
  });

  // ── verbs ────────────────────────────────────────────────────────────────────────────────────────────────────────
  function onCardActionsSubmitBatch(responses: ReadonlyArray<unknown>, lawPlay?: LawPlayDetail): void {
    if (!pressMayBeSent()) {
      return; // (another answer is on its way: this press would be refused, so it changes nothing — pressGate.ts)
    }
    // A LAW'S PLAY (RX36) composed in the card composer: its card's landing is armed before the batch.
    shell.armLawPlayLanding(lawPlay);
    // A DEPLOY (Modular Floodgates variant B) in the batch: remember whom,
    // so the flow's completion opens the Hydronetwork execution surface
    // instead of concluding to the board. A refused batch never completes,
    // so the arm simply expires.
    for (const r of responses) {
      const blockade = deltaBlockadeResponseOf(r);
      if (blockade !== undefined) {
        armBlockadeExecution(blockade.target, CardName.MODULAR_FLOODGATES);
        break;
      }
    }
    // AWAITING HANDOFF (surface motion): the composer's batch is COMMITTED.
    // The center + composer HOLD the stage until the server's answer picks
    // the next scene — closing them here used to blank the board for the
    // whole round-trip (the "confirm → bare board → reveal" gap). The
    // playerView watcher resolves: a reveal continues the scene as a PHASE
    // handoff (the source card FLIPs across), anything else dismisses; a
    // lost response expires via AWAITING_SAFETY_MS.
    // A NEW commit owes no earlier one's fold: a fold genuinely owed keeps the awaiting handoff standing and the pad
    // inert, so no press can reach here under it — a flag still raised now is a leftover, and it would make the
    // resolution above skip THIS commit (the rail half seeded, never flown, «Выполняется…» to its 6 s ceiling).
    shell.commitFoldOwed = false;
    beginAwaitingHandoff('action-composer', {
      gameAge: shell.playerView.game.gameAge,
      undoCount: shell.playerView.game.undoCount,
    });
    // Belt-and-braces expiry: a lost response / dead server can never
    // strand the held stage (the watcher's expiry needs a fresh view to
    // fire; this timer needs nothing). Fingerprinted by startedAt so a
    // newer awaiting is never clobbered.
    const startedAt = surfaceMotionState.awaiting?.startedAt;
    const expire = (ceiling: boolean): void => {
      if (surfaceMotionState.awaiting === undefined || surfaceMotionState.awaiting.startedAt !== startedAt) {
        return;
      }
      // THE SERVER'S SILENCE IS THE TRANSPORT'S TO BOUND (its own minute — `submitMachine`): while the request is on
      // the wire and unanswered, the answer may still come, and closing the layers under it left the player on the
      // board with a submit in flight and the outcome's claim orphaned (`workspace-outcome/host-gone/…` — FREEZE
      // ZERO, stage 4, a submit the server never answered). When the transport gives the request up, the press's
      // own unwind ends this wait (`pressUnwind` — `awaiting-handoff`).
      if (!ceiling && transportState.requestInProgress && !transportState.responseArrived) {
        flow.after(AWAITING_SAFETY_MS, 'the awaiting handoff\'s expiry (the answer still on the wire)', () => expire(false));
        return;
      }
      // …A LOST RESPONSE, never an ANSWERED one (FLAKE ZERO · class N): this clock counts from the SUBMIT, and an answer
      // that resolved the commit keeps the awaiting standing ON PURPOSE while its fold is owed (`commitFoldOwed` — a
      // token still in the air off the surface, a dismissal parked on the commit beat's settle, a law's card landing):
      // the fold itself ends it. On a slow renderer the answer's tokens outlived this budget, and the expiry closed the
      // layers under them. Past the answer the net waits for the fold, bounded by its own ceiling (a fold that never runs).
      if (!ceiling && shell.commitFoldOwed) {
        flow.after(motionCeilingMs(AWAITING_FOLD_OWED_MAX_MS), 'the owed fold\'s ceiling', () => expire(true));
        return;
      }
      clearAwaitingHandoff();
      closeConsoleLayers();
    };
    flow.after(AWAITING_SAFETY_MS + 250, 'the awaiting handoff\'s expiry', () => expire(false));
    shell.submitBatch(responses);
  }

  function onCardActionsClose(): void {
    closeConsoleLayers();
  }

  /**
   * B past the COMMIT BOUNDARY — collapse, not back. The workspace parks so
   * the board can be read; the committed decision keeps living inside it, at
   * full depth, and comes back untouched (same revealed card, same picks, no
   * replayed cinematic, no second trip to the server).
   */
  function onCardActionsCollapse(): void {
    shell.collapseWorkspace();
  }

  /**
   * «ДЕЙСТВИЯ КАРТ» reports its committed flow finished (the deck-check
   * verdict acknowledged, the outcome claim released). The workspace cannot
   * see the rest of the console, so the ending is decided here.
   */
  function onCardActionsFlowComplete(): void {
    // A committed DEPLOY does not conclude to the board: the Hydronetwork
    // opens as the execution surface (the fresh gate assembles in front of
    // the target's marker), and «Готово» resumes this very conclusion.
    const deploy = consumeBlockadeExecution();
    if (deploy !== undefined) {
      beginBlockadeExecution(deploy.target, deploy.source);
      return;
    }
    shell.concludeWorkspaceFlowOrOwe('card-actions');
  }

  /**
   * «ДЕЙСТВИЯ КАРТ»'s ONE LEAVE HOOK — the director's own leave, unchanged for every ordinary ending. Armed by
   * `endCardActionsWithHostedStep`, the hosted Parliament (teleported INTO this workspace's composer) rides the
   * same motion and is released when it ends.
   */
  function cardActionsLeaveHook(el: Element, done: () => void): void {
    const armed = cardActionsDissolveArmed.value;
    cardActionsDissolveArmed.value = false;
    if (!armed) {
      surfaceLeaveHook(el, done);
      return;
    }
    surfaceLeaveHook(el, () => {
      done();
      shell.parliamentLeaveRelease?.();
    });
  }

  return {
    cardActionsDissolveArmed,
    actionsAvailableCount,
    onCardActionsSubmitBatch,
    onCardActionsClose,
    onCardActionsCollapse,
    onCardActionsFlowComplete,
    cardActionsLeaveHook,
  };
}

export type CardActionsController = ReturnType<typeof createCardActionsController>;
