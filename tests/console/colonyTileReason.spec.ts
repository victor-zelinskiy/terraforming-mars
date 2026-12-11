import {expect} from 'chai';
import {colonyTileShortReason} from '@/client/components/colonies/colonyTileReason';
import {PLUTO_REDUX_NO_DATA_HOLDER_REASON} from '@/server/colonies/PlutoRedux';
import {VENUS_REDUX_NO_FLOATER_HOLDER_REASON} from '@/server/colonies/VenusRedux';
import {VESTA_NO_HOLDER_REASON} from '@/server/colonies/Vesta';

/** The client's short lines are keyed by the SERVER's sentences — a reworded reason must fail here, not stand cut on a tile. */
describe('a colony tile says a sentence-long refusal by its kind — the rail says the sentence', () => {
  it('every «no card holds it» of the server has its short line', () => {
    for (const reason of [PLUTO_REDUX_NO_DATA_HOLDER_REASON, VENUS_REDUX_NO_FLOATER_HOLDER_REASON, VESTA_NO_HOLDER_REASON]) {
      expect(colonyTileShortReason(reason), reason).to.eq('No card for the reward');
    }
  });
  it('a short reason stands as it is', () => {
    expect(colonyTileShortReason('Trade unavailable')).to.eq(undefined);
  });
});
