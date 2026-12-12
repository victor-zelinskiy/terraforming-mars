import {expect} from 'chai';
import {ColonyBenefit} from '@/common/colonies/ColonyBenefit';
import {tradeKnownRailMoves} from '@/client/console/colonyTrade/tradeRailMoves';
import {TradeOutcomeChip} from '@/client/components/colonies/colonyTradePlan';
import {verifyRailReward} from '@/client/console/resourceTransfer/railReward';
import {PlayerViewModel} from '@/common/models/PlayerModel';

/*
 * WHAT A TRADE MOVES ON THE RAIL, read off the outcome the stage prints — what a bonus riding the same batch is checked beside.
 */
describe('tradeKnownRailMoves — the trade\'s own moves on the rail', () => {
  const cost = (icon: string, amount: number): TradeOutcomeChip => ({direction: 'cost', icon, amount});
  const gain = (icon: string, amount: number, more: Partial<TradeOutcomeChip> = {}): TradeOutcomeChip => ({direction: 'gain', icon, amount, ...more});

  it('the fee leaves, the income comes, one row sums both; what is no row of the rail is not named', () => {
    expect(tradeKnownRailMoves({
      cost: [cost('titanium', 3)],
      gains: [gain('titanium', 2, {benefit: ColonyBenefit.GAIN_RESOURCES}), gain('steel', 1), gain('venus', 1), gain('cards', 2), gain('microbe', 2, {note: 'to a card'})],
    })).to.deep.eq({'stock:titanium': -1, 'stock:steel': 1});
  });

  it('a production income moves the PRODUCTION row; a row that comes back to where it stood is not named', () => {
    expect(tradeKnownRailMoves({cost: [cost('energy', 3)], gains: [gain('energy', 3), gain('heat', 1, {production: true})]}))
      .to.deep.eq({'production:heat': 1});
  });

  it('a fee in M€ the player settled in heat leaves the heat row, never the M€ one', () => {
    const paid = {megacredits: 4, heat: 5, steel: 0, titanium: 0, plants: 0} as never;
    expect(tradeKnownRailMoves({cost: [cost('megacredits', 9)], gains: []}, {fee: 9, paid})).to.deep.eq({'stock:megacredits': -4, 'stock:heat': -5});
  });

  it('a fee paid off a card is no row of the rail', () => {
    expect(tradeKnownRailMoves({cost: [cost('floater', 1)], gains: [gain('megacredits', 7)]})).to.deep.eq({'stock:megacredits': 7});
  });

  it('a bonus that rides the trade is checked beside its fee: −9 +1 on one row is the promise kept; without the bonus it is named', () => {
    const at = (megacredits: number) => ({id: 'p1', thisPlayer: {megacredits, tableau: []}} as unknown as PlayerViewModel);
    const bonus = {cause: [{channel: 'stock' as const, resource: 'megacredits', amount: 1}], reactions: []};
    const known = tradeKnownRailMoves({cost: [cost('megacredits', 9)], gains: [gain('venus', 1)]});
    expect(verifyRailReward({...bonus, known} as never, at(30), at(22)).mismatches, 'the fee and the bonus').to.deep.eq([]);
    expect(verifyRailReward(bonus as never, at(30), at(22)).mismatches, 'what the check read while the trade kept its fee to itself')
      .to.deep.eq(['stock:megacredits: expected +1, applied -8']);
    expect(verifyRailReward({...bonus, known} as never, at(30), at(21)).mismatches, 'a fee with no bonus beside it is still named').has.lengthOf(1);
  });
});
