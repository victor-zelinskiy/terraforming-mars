import {IGame} from '../IGame';

/**
 * Helper for once-per-action effects.
 *
 * «This action» is the game's ACTION IDENTITY (`IGame.currentAction`), which turns over where an action BEGINS — in
 * `Player.takeAction`, once the deferred queue has drained (`Game.actionBegins`): an action is its answer WITH its
 * whole tail. Upstream keyed it on the count of finished actions (`getActionCount`), which a turn advances at its
 * START, before the work queued ahead of it drains: a production that work raised was booked as the turn's first
 * action, and the first action's own production paid nothing (#380). A unit no seat takes (a turn's hand-over — MarsBot's
 * turn, the phases between — the action phase's opening with MarsBot's box, a load) is one unit too. WHOSE action runs
 * is not this helper's question: a card whose text says «an action YOU take» asks `IGame.actionTaker` itself.
 *
 * This doesn't need to be serialized. It ensures this is only evaluated once per action.
 * When the server restarts, the player has to take an action anyway — the game is saved at an action boundary
 * (`Player.takeAction`, right after the identity turned over), so what this remembers is spent at every save.
 */
export class OncePerAction {
  private lastAction: number;
  constructor() {
    this.lastAction = -1;
  }
  public oncePerAction(game: IGame, cb: () => void) {
    const action = game.currentAction();
    if (this.lastAction !== action) {
      this.lastAction = action;
      cb();
    }
  }
  /** READ-ONLY: has the effect already fired during the action now running? (A forecast twin asks it; it never spends.) */
  public spent(game: IGame): boolean {
    return this.lastAction === game.currentAction();
  }
}
