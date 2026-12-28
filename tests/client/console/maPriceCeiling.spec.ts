import {expect} from 'chai';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {storyTailOf} from '@/common/diagnostics/stories';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {armMaPrice, flyMaPrice, releaseMaPrice, seedMaPriceRail} from '@/client/console/maPriceRail';
import {railRewardPending, resetRailRewards} from '@/client/console/resourceTransfer/railReward';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * A PRICE WHOSE PLACE WAS NEVER PAINTED (two walks of the night of 28 December over a page of one frame a second, #554 · #556): the wait for the
 * printed price ends on its ceiling, its rows tick — and the book counted that story while no line named it. A walk stood red with nothing to read.
 */
describe('the price\'s ceiling names the story it ended', () => {
  let motion: MotionClock;
  const said: Array<string> = [];
  const warn = console.warn;
  const view = (megacredits: number): PlayerViewModel => ({
    id: 'p-viewer', thisPlayer: {color: 'blue', terraformRating: 20, megacredits, heat: 0, steel: 0, titanium: 0, plants: 0, energy: 0},
  } as unknown as PlayerViewModel);

  beforeEach(() => {
    said.length = 0;
    console.warn = (...args: Array<unknown>) => said.push(args.map(String).join(' '));
    motion = installMotionClock();
    beginConsoleSession();
  });
  afterEach(() => {
    console.warn = warn;
    releaseMaPrice('reset');
    resetRailRewards();
    endConsoleSession('the spec is over');
    motion.uninstall();
  });

  it('one incident, one line: the wait\'s own, with the reward\'s story in its tail', async () => {
    armMaPrice('Banker', {megacredits: 8});
    seedMaPriceRail(view(20), view(12));
    expect(railRewardPending('ma-price'), 'the price is held for its flight').to.equal(true);
    await motion.drive(flyMaPrice(), 'the price let go', 5_000);
    expect(railRewardPending('ma-price'), 'nothing stays held').to.equal(false);
    const lines = said.filter((line) => line.includes('ma-price:price-end') || line.includes('token:rail-reward'));
    expect(lines.length, lines.join('\n')).to.equal(1);
    expect(storyTailOf(lines[0])).to.deep.equal({story: 'token:rail-reward', reason: 'ceiling', shown: 'ticked'});
  });
});
