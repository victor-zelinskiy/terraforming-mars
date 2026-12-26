import {expect} from 'chai';
import {playCeremonyBurst} from '@/client/console/ceremony/ceremonyFx';

/** The burst's light bar is a medallion's: over the planet it leaves the disc and crosses the stars as a wedge. */
describe('ceremonyFx — the parts of a full burst', () => {
  const parts = (sweep: boolean | undefined): Array<number> => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = playCeremonyBurst({host, accent: 'terra', reduced: false, intensity: 'full', ...(sweep === undefined ? {} : {sweep})});
    const count = ['ring', 'flash', 'sweep'].map((part) => host.querySelectorAll(`.con-ceremony-fx__${part}`).length);
    handle.stop();
    const left = host.querySelectorAll('.con-ceremony-fx').length;
    host.remove();
    expect(left, 'the layer goes with the burst').to.eq(0);
    return count.map((n) => Math.min(n, 1));
  };

  it('a stage of its own gets the light bar, the planet does not — the rings and the flash are both\'s', () => {
    expect(parts(undefined)).to.deep.eq([1, 1, 1]);
    expect(parts(false)).to.deep.eq([1, 1, 0]);
  });
});
