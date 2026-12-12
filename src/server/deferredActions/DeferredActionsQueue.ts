import {IDeferredAction} from './DeferredAction';
import {GiveColonyBonus} from './GiveColonyBonus';
import {IPlayer} from '../IPlayer';
import {isSittingAckPrompt} from '../parliament/SittingAcks';
import {Priority} from './Priority';

export class DeferredActionsQueue {
  private insertId: number = 0;
  private queue: Array<IDeferredAction<any>> = [];
  /** The questions this queue asked (`run`) — the inputs themselves, weakly: one that no longer stands holds nothing. */
  private asked = new WeakSet<object>();

  get length(): number {
    return this.queue.length;
  }

  public push(action: IDeferredAction<any>): void {
    action.queueId = this.insertId++;
    // Capture the live analytics scope (by reference) so this action's impact
    // links to the action/effect that queued it, even though it runs later.
    action.eventContext = action.player.game?.events?.captureContext();
    this.queue.push(action);
  }

  /**
   * DOES A SEAT STAND ON A QUESTION ONLY THIS QUEUE COULD ASK? A question raised here is the middle of a chain whose
   * rest lives in closures — the action that asked, the continuation behind the answer — and none of it is
   * serialized: a game loaded from a save taken NOW asks something else, and what the answer would have done is
   * gone (`Game.save` reads this — the law is written there).
   */
  /**
   * A QUESTION ASKED FROM INSIDE AN ACTION OF THIS QUEUE, by the action itself — the colony bonus pays every settler
   * at once and asks each of them its own question (`GiveColonyBonus`), around `run`'s one door. It is the queue's
   * question all the same: its continuation is the action's closure, and no save holds it.
   */
  public noteAsked(input: object): void {
    this.asked.add(input);
  }

  /**
   * DOES THE QUEUE HOLD WORK NO SAVE CAN KEEP — an action still waiting that a load would not queue again? (The
   * other half of the save law: a chain is unfinished from the answer that started it to its last action, whether
   * or not anything is being asked at this moment.)
   */
  public holdsWorkNoSaveKeeps(): boolean {
    return this.queue.some((action) => action.requeuedOnLoad !== true);
  }

  public asksAnyOf(players: ReadonlyArray<IPlayer>): boolean {
    return players.some((player) => {
      const standing = player.getWaitingFor();
      return standing !== undefined && this.asked.has(standing);
    });
  }

  /** The actions still queued for `player` — read-only (MarsBot's vote stakes ask what a passed seat still owes, D15). */
  public queuedFor(player: IPlayer): ReadonlyArray<IDeferredAction<any>> {
    return this.queue.filter((action) => action.player.id === player.id);
  }

  /**
   * The correlation roots of every PENDING deferred action — the chains that
   * may still GROW when these actions run (each carries its captured event
   * context by reference). This is what lets the client hold a notification
   * in its PREPARED state until the causal chain is complete, instead of
   * presenting a half-story and enriching it on screen.
   */
  public openEventCorrelations(): Array<number> {
    const out: Array<number> = [];
    for (const action of this.queue) {
      const rootId = action.eventContext?.rootId;
      if (rootId !== undefined && !out.includes(rootId)) {
        out.push(rootId);
      }
    }
    return out;
  }

  /**
   * WHO keeps each open chain open — the same roots as `openEventCorrelations`, one row per pending action, named
   * by its class and the player it runs for. Diagnostics only: the client prints it when a chain outlives its
   * ceiling, so a leaked chain names its holder instead of «leaked open chain?» (PL-297).
   */
  public openEventCorrelationHolders(): Array<{id: number, holder: string}> {
    const out: Array<{id: number, holder: string}> = [];
    for (const action of this.queue) {
      const rootId = action.eventContext?.rootId;
      if (rootId !== undefined) {
        out.push({id: rootId, holder: `deferred:${action.constructor.name}@${action.player.color}`});
      }
    }
    return out;
  }

  public runAllFor(player: IPlayer, cb: () => void): void {
    let b: IDeferredAction | undefined;
    let j = -1;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const a = this.queue[i];
      if (a.player.id === player.id && (b === undefined || this.hasHigherPriority(a, b))) {
        b = a;
        j = i;
      }
    }
    if (b === undefined) {
      cb();
      return;
    }
    this.queue.splice(j, 1);
    this.run(b, () => this.runAllFor(player, cb));
  }

  private hasHigherPriority(a: IDeferredAction, b: IDeferredAction) {
    return a.priority < b.priority || (a.priority === b.priority && a.queueId < b.queueId);
  }

  private nextItemIndex(): number {
    if (this.queue.length === 0) {
      return -1;
    }
    let b = this.queue[0];
    let j = 0;
    for (let i = this.queue.length - 1; i >= 1; i--) {
      const a = this.queue[i];
      if (this.hasHigherPriority(a, b)) {
        b = a;
        j = i;
      }
    }
    return j;
  }

  private popNextItem(): IDeferredAction<any> | undefined {
    const next = this.nextItemIndex();
    const action = this.queue[next];
    if (action !== undefined) {
      this.queue.splice(next, 1);
    }
    return action;
  }

  public runAll(cb: () => void): void {
    const action = this.popNextItem();
    if (action !== undefined) {
      this.run(action, () => {
        this.runAll(cb);
      });
    } else {
      cb();
      return;
    }
  }

  // The following methods are used in tests
  public peek(): IDeferredAction<any> | undefined {
    return this.queue[this.nextItemIndex()];
  }

  public pop(): IDeferredAction<any> | undefined {
    return this.queue.splice(this.nextItemIndex(), 1)[0];
  }

  public run(action: IDeferredAction, cb: () => void): void {
    const events = action.player.game?.events;
    const runWith = <T>(fn: () => T): T => events !== undefined ?
      events.runWithContext(action.eventContext, fn) :
      fn();
    // Special hook for trade bonus deferred actions
    // So that they happen for all players at the same time
    if (action instanceof GiveColonyBonus) {
      action.andThen(cb);
      runWith(() => action.execute());
      return;
    }

    // Run execute — and register any follow-up prompt — INSIDE the action's
    // analytics scope, so the prompt captures it and the correlation chain
    // survives the player-input boundary. The continuation (cb) runs OUTSIDE the
    // scope: it drives the rest of the turn, not this action's effects.
    const waiting = runWith(() => {
      const input = action.execute();
      if (input !== undefined) {
        // A QUESTION THE QUEUE RAISES TAKES THE SLOT FROM THE SITTING'S CONFIRMATION (Turmoil Redux — the soft gates).
        // The confirmation is a prompt of the SEAT, and the phases that follow a sitting publish around it
        // (`Parliament.holdsSittingAck`); a card's REACTION cannot — it is raised here, in another seat's chain (the
        // World Government's ocean waking Neptunian Power Consultants for a seat that has not closed its sitting
        // yet). The record is the server's (`sittingAcks.pending`): the confirmation is asked again the moment the
        // slot is free (`SittingAcks.offer`, from `Player.process`). Written over it instead, the engine warned of a
        // desync — and threw in strict mode, where the same answer then threw for ever (the engine fuzz, FREEZE ZERO
        // stage 5 — seed 50337).
        if (isSittingAckPrompt(action.player.getWaitingFor()) && !isSittingAckPrompt(input)) {
          action.player.clearWaitingFor();
        }
        // WHOSE MOVE ASKS: the priority is the one place every such effect already says «an opponent's play woke me».
        if (action.priority === Priority.OPPONENT_TRIGGER) {
          input.raisedByAnotherSeat = true;
        }
        action.player.setWaitingFor(input, cb);
        this.asked.add(input);
        return true;
      }
      return false;
    });
    if (waiting) {
      // The queue just PAUSED on this action's own player without reaching
      // `Player.takeAction` — the only other input-path site that emits the
      // realtime invalidation. When that player is NOT the one whose HTTP
      // request is being processed (an opponent's colony-bonus discard, a
      // forced reaction), nothing else tells their client to look: they sat
      // out the healthy-socket long poll (~20 s) while the server already
      // held a prompt for them. Announce the pause so every subscriber
      // re-checks `/api/waitingfor` now — the prompted player answers 'GO',
      // observers see the fresh gameAge as 'REFRESH'. An extra invalidation
      // for the submitter's own follow-up prompt is harmless (the client
      // coalesces and its own response already carries the prompt).
      action.player.game?.notifyStateChange();
    } else {
      cb();
    }
  }

  public runNext(): void {
    const action = this.pop();
    if (action !== undefined) {
      this.run(action, () => {});
    }
  }
}
