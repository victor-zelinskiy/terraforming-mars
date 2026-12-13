import {IPlayer} from '../IPlayer';
import {Resource} from '../../common/Resource';
import {DeferredAction} from './DeferredAction';
import {Priority} from './Priority';

export type Options = {
  count?: number;
  /**
   * What of `count` the seat owes out of what it HAS (`AresHandler.owedProduction`) — less than the whole where the play
   * itself gives some of it first (Immigrant City answers its own city with 1 M€ production). Absent → all of it.
   */
  owed?: number;
}

export class LoseProduction extends DeferredAction {
  constructor(
    player: IPlayer,
    public resource: Resource,
    public options: Options = {},
  ) {
    super(player, Priority.LOSE_RESOURCE_OR_PRODUCTION);
  }

  /** The steps this reduction still has a claim on — counted by every placement judged while it waits in the queue. */
  public get owed(): number {
    return this.options.owed ?? this.options.count ?? 1;
  }

  public execute() {
    if (this.options.count === undefined) {
      this.options.count = 1;
    } else if (this.options.count < 0) {
      throw new Error('LoseProduction count option must be >= 0');
    } else if (this.options.count === 0) {
      return undefined;
    }
    this.player.production.add(this.resource, -this.options.count);
    return undefined;
  }
}
