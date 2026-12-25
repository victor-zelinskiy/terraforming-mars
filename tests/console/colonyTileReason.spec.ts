import {expect} from 'chai';
import {readFileSync} from 'node:fs';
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
  it('BOTH roads to a tile take it: the trade\'s own ladder, and the refusals a pick brings (the pick said the sentence, and the tile cut it)', () => {
    const read = (file: string) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    expect(read('src/client/components/console/ConsoleColoniesSection.vue')).to.contain('colonyTileShortReason(reason.key)').and.to.contain('props.pick.shortReasons?.[colony.name]');
    expect(read('src/client/console/shell/colonyController.ts')).to.contain('colonyTileShortReason(d.reason)');
  });
  it('a short reason stands as it is', () => {
    expect(colonyTileShortReason('Trade unavailable')).to.eq(undefined);
  });
});
