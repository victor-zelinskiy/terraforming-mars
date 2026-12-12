import {expect} from 'chai';
import {Resource} from '@/common/Resource';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {auditRailTruth, railLies} from '@/client/console/resourceTransfer/railTruth';
import {causeOf} from '@/common/diagnostics/cause';
import {railGainsOf} from '../../src/server/models/railGains';
import {Server} from '../../src/server/models/ServerModel';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';

/**
 * WHAT THE SCENES SHOW IS NEVER MORE THAN WHAT WAS PAID (`railTruth.ts`) — the server's running count of every gain, and
 * the one judge that stands behind all the tellers of the rail. The views are the server's own.
 */
describe('the rail\'s truth', () => {
  let player: TestPlayer;
  const view = (): PlayerViewModel => JSON.parse(JSON.stringify(Server.getPlayerModel(player))) as PlayerViewModel;
  beforeEach(() => {
    [/* game */, player] = testGame(2);
    player.popWaitingFor();
    player.stock.add(Resource.MEGACREDITS, 20);
  });

  it('the server counts what a seat GAINED — a price beside it takes nothing off the count', () => {
    const was = railGainsOf(player);
    player.stock.deduct(Resource.MEGACREDITS, 8);
    player.stock.add(Resource.MEGACREDITS, 3);
    player.production.add(Resource.HEAT, 2);
    player.production.add(Resource.HEAT, -1);
    player.increaseTerraformRating(2);
    const now = railGainsOf(player);
    const gained = (row: string) => (now[row] ?? 0) - (was[row] ?? 0);
    expect([gained('stock:megacredits'), gained('production:heat'), gained('stock:rating'), gained('stock:plants')]).to.deep.eq([3, 2, 2, 0]);
    expect(view().railGains, 'it rides the seat\'s own view').to.deep.eq(now);
  });

  it('a scene that holds what was paid is honest; one that holds more is named, with both numbers', () => {
    const before = view();
    player.stock.deduct(Resource.MEGACREDITS, 8);
    player.stock.add(Resource.MEGACREDITS, 3);
    const after = view();
    const held = (n: number) => ({'stock:megacredits': n});
    expect(railLies(before, after, {}, held(3)), 'paid three behind a price of eight').to.deep.eq([]);
    expect(railLies(before, after, held(2), held(5)), 'what stood held before the answer is another answer\'s').to.deep.eq([]);
    expect(railLies(before, after, {}, held(5))).to.deep.eq([{row: 'stock:megacredits', held: 5, paid: 3}]);
    expect(railLies(before, after, {}, {'production:plants': 1, 'stock:rating': 1})).to.deep.eq([
      {row: 'production:plants', held: 1, paid: 0}, {row: 'stock:rating', held: 1, paid: 0}]);
  });

  it('a pool set outright is read by what it moved, and a server that loaded the game anew is no witness', () => {
    const before = view();
    player.megaCredits += 4;
    expect(railLies(before, view(), {}, {'stock:megacredits': 4})).to.deep.eq([]);
    const anew = {...view(), railGains: {}};
    expect(railLies(before, anew, {}, {'stock:megacredits': 40})).to.deep.eq([]);
    expect(railLies(before, {...view(), railGains: undefined}, {}, {'stock:megacredits': 40}), 'a server that does not count').to.deep.eq([]);
  });

  it('the line is a class of its own, by channel', () => {
    const said: Array<string> = [];
    const warn = console.warn;
    console.warn = (line: string) => {
      said.push(line);
    };
    try {
      auditRailTruth(view(), view(), {}, {'stock:rating': 1});
    } finally {
      console.warn = warn;
    }
    expect(said).to.have.length(1);
    expect(causeOf(said[0], 'warn')).to.deep.include({cls: 'invariant/rail-truth/rating'});
  });
});
