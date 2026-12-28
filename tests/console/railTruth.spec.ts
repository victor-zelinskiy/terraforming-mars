import {expect} from 'chai';
import {Resource} from '@/common/Resource';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {auditRailTruth, openRailBlock, railLies, RailSides, railSides} from '@/client/console/resourceTransfer/railTruth';
import {beginPanelRewardHold, clearPanelRewardHold} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {causeOf} from '@/common/diagnostics/cause';
import {railGainsOf} from '../../src/server/models/railGains';
import {Server} from '../../src/server/models/ServerModel';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {CardName} from '@/common/cards/CardName';
import {Dirigibles} from '../../src/server/cards/venusNext/Dirigibles';
import {Pets} from '../../src/server/cards/base/Pets';
import {Splice} from '../../src/server/cards/promo/Splice';

/**
 * WHAT THE SCENES SHOW IS NEVER MORE THAN WHAT WAS PAID (`railTruth.ts`) — the server's running count of every gain, and
 * the one judge that stands behind all the tellers of the rail. The views are the server's own.
 */
describe('the rail\'s truth', () => {
  let player: TestPlayer;
  const view = (): PlayerViewModel => JSON.parse(JSON.stringify(Server.getPlayerModel(player))) as PlayerViewModel;
  const sides = (gain: RailSides['gain'], loss: RailSides['loss'] = {}): RailSides => ({gain, loss});
  const NONE = sides({});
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
    const held = (gain: number, loss = 0) => sides({'stock:megacredits': gain}, {'stock:megacredits': loss});
    expect(railLies(before, after, NONE, held(3, 8)), 'paid three behind a price of eight').to.deep.eq([]);
    expect(railLies(before, after, held(2), held(5)), 'what stood held before the answer is another answer\'s').to.deep.eq([]);
    expect(railLies(before, after, NONE, held(5, 8)), 'the price covers nothing').to.deep.eq([{row: 'stock:megacredits', side: 'gain', held: 5, paid: 3}]);
    expect(railLies(before, after, NONE, held(0, 9))).to.deep.eq([{row: 'stock:megacredits', side: 'loss', held: 9, paid: 8}]);
    expect(railLies(before, after, NONE, sides({'production:plants': 1, 'stock:rating': 1}))).to.deep.eq([
      {row: 'production:plants', side: 'gain', held: 1, paid: 0}, {row: 'stock:rating', side: 'gain', held: 1, paid: 0}]);
  });

  it('…a corporation\'s capital among them: a fee taken in the same answer lowers nothing of it (#414)', () => {
    const was = railGainsOf(player)['stock:megacredits'] ?? 0;
    player.playCorporationCard(new Splice());
    player.stock.deduct(Resource.MEGACREDITS, 42);
    expect((railGainsOf(player)['stock:megacredits'] ?? 0) - was, 'the 44 of the card, and the 4 its own tag wakes').to.eq(48);
  });

  it('a pool set outright is read by what it moved, and a server that loaded the game anew is no witness', () => {
    const before = view();
    player.megaCredits += 4;
    expect(railLies(before, view(), NONE, sides({'stock:megacredits': 4}))).to.deep.eq([]);
    const anew = {...view(), railGains: {}};
    expect(railLies(before, anew, NONE, sides({'stock:megacredits': 40}))).to.deep.eq([]);
    expect(railLies(before, {...view(), railGains: undefined}, NONE, sides({'stock:megacredits': 40})), 'a server that does not count').to.deep.eq([]);
  });

  it('the cards\' counters are rows of it too: a token flown to a card the server has not paid is named by its kind', () => {
    const [dirigibles, pets] = [new Dirigibles(), new Pets()];
    player.playedCards.push(dirigibles, pets);
    const before = view();
    player.addResourceTo(dirigibles, 2);
    player.removeResourceFrom(dirigibles, 1);
    const after = view();
    const held = (resource: string, n: number) => sides({[`card-resource:${resource}`]: n});
    expect(after.railGains?.['card-resource:floater'], 'the server counts what a kind gained — a price takes nothing off').to.eq(2);
    expect(railLies(before, after, NONE, held('floater', 2))).to.deep.eq([]);
    expect(railLies(before, after, NONE, held('floater', 3))).to.deep.eq([{row: 'card-resource:floater', side: 'gain', held: 3, paid: 2}]);
    expect(railLies(before, after, NONE, held('animal', 1)), 'the trade\'s target, still parked').to.deep.eq([{row: 'card-resource:animal', side: 'gain', held: 1, paid: 0}]);
    // (A counter a card writes outright is read by what it moved.)
    pets.resourceCount += 1;
    expect(railLies(after, view(), NONE, held('animal', 1))).to.deep.eq([]);
    beginPanelRewardHold([{channel: 'card-resource', resource: 'floater', amount: 2, targetCard: CardName.DIRIGIBLES}]);
    try {
      expect(railSides().gain['card-resource:floater'], 'what the scenes hold on the cards is read beside the rows').to.eq(2);
    } finally {
      clearPanelRewardHold();
    }
  });

  it('a price that left the row before the commit is no promise of a gain', () => {
    const price = {channel: 'stock' as const, resource: 'megacredits', amount: 6};
    beginPanelRewardHold([price]);
    try {
      expect(railSides([price]).gain['stock:megacredits']).to.eq(0);
      expect(railSides().gain['stock:megacredits']).to.eq(6);
    } finally {
      clearPanelRewardHold();
    }
  });

  it('the line names who held: every teller of that row in the block, in order — and nobody of another block', () => {
    const said: Array<string> = [];
    const warn = console.warn;
    const plants = (amount: number) => [{channel: 'stock' as const, resource: 'plants', amount}];
    const seedTheTile = () => beginPanelRewardHold(plants(2));
    const seedTheCard = () => beginPanelRewardHold(plants(1));
    beginPanelRewardHold(plants(4)); // another answer's, still in the air
    try {
      console.warn = (line: string) => {
        said.push(line);
      };
      const before = view();
      const was = openRailBlock();
      player.stock.add(Resource.PLANTS, 2);
      seedTheTile();
      seedTheCard();
      beginPanelRewardHold([{channel: 'stock', resource: 'steel', amount: 0}]);
      auditRailTruth(before, view(), was);
    } finally {
      console.warn = warn;
      clearPanelRewardHold();
    }
    expect(said).to.have.length(1);
    expect(said[0]).to.match(/stock:plants: the scenes of one answer hold \+3, the server paid \+2 — held by \+2 seedTheTile@\d+:\d+[^,]*, \+1 seedTheCard@\d+:\d+[^,]*$/);
  });

  it('the line is a class of its own, by channel', () => {
    const said: Array<string> = [];
    const warn = console.warn;
    console.warn = (line: string) => {
      said.push(line);
    };
    try {
      auditRailTruth(view(), view(), NONE, sides({'stock:rating': 1}));
    } finally {
      console.warn = warn;
    }
    expect(said).to.have.length(1);
    expect(causeOf(said[0], 'warn')).to.deep.include({cls: 'invariant/rail-truth/rating', tier: 'defect'});
  });
});
