/*
 * A CLAIM THAT DID NOT LAND GIVES ITS SCREEN BACK (the Autopilot's browser, game 306018, 2026-12-26: a 503 on an award's sponsorship).
 *
 * The award's detail plays its claim in place and reads the verdict off the next view. A move that was not made brings no view: the detail
 * stood «committing» with an empty bar, deaf, until a safety of fifteen seconds. The transport's word takes the claim back now.
 */
import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import type {WireFault} from './bottleNet';

describe('A CLAIM THAT DID NOT LAND GIVES ITS SCREEN BACK', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });

  for (const fault of ['error500', 'network'] as const satisfies ReadonlyArray<WireFault>) {
    it(`an award's sponsorship — ${fault}: the detail offers it again, and the same press is taken`, async () => {
      const table = await bottleServer().bootFixture('habitat-science-pluto2', (game) => {
        game.players[0].megaCredits = 60;
      });
      const viewer = table.seats[0].id;
      const live = await bootBottle(table, {layout: 'synthetic'});
      const press = async (key: Parameters<typeof live.press>[0], ms: number): Promise<void> => {
        await live.press(key);
        await live.advance(ms);
      };
      await live.advance(8_000);
      const age = bottleServer().seatTruth(viewer).gameAge;
      await press('KeyQ', 1_400);
      await press('KeyE', 1_400);
      expect(live.frames(), live.bar()).to.deep.equal(['awards:browse']);
      await press('Enter', 1_400);
      const offered = live.bar();
      expect(offered, 'the award stands open, its sponsorship offered').to.match(/Fund|Sponsor/);
      live.wire.faultNext((method, url) => method === 'POST' && url.startsWith('/player/input'), fault);
      await press('Enter', 700);
      expect(live.wire.faulted.length, 'the claim broke on the wire').to.equal(1);
      await press('Enter', 700); // (the alert's own A)
      expect(live.bar(), 'the same screen, the same offer').to.equal(offered);
      expect(bottleServer().seatTruth(viewer).gameAge, 'nothing was claimed').to.equal(age);
      await press('Enter', 2_500);
      expect(bottleServer().seatTruth(viewer).gameAge, 'the same press is taken now').to.be.greaterThan(age);
    });
  }
});
