import {Resource} from '../../common/Resource';
import {IPlayer} from '../IPlayer';

/** Everything `player` has gained on each row of the rail since the server loaded the game — `PlayerViewModel.railGains`. */
export function railGainsOf(player: IPlayer): Readonly<Record<string, number>> {
  const out: Record<string, number> = {};
  const put = (row: string, gained: number): void => {
    if (gained > 0) {
      out[row] = gained;
    }
  };
  for (const resource of Object.values(Resource)) {
    put(`stock:${resource}`, player.stock.gained[resource]);
    put(`production:${resource}`, player.production.gained[resource]);
  }
  put('stock:rating', player.ratingGained);
  for (const [resource, gained] of player.cardResourcesGained) {
    put(`card-resource:${resource.toLowerCase().replace(/ /g, '-')}`, gained);
  }
  return out;
}
