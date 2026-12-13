/*
 * EVERY LOOK OF THE PILOTS LEADS WHERE IT SAYS, AND B LEADS BACK (FREEZE ZERO, stage 6).
 *
 * A pilot looks around while the others move (`autopilotHands.OFF_TURN_LOOKS`): a short road of presses, the same in both
 * worlds, pressed blind — the rival's move comes next, whatever stands. Nobody asked whether the road arrives. The coverage
 * ledger named `surface:virtual-keyboard` open after four whole nights and five more games that had walked the road to it:
 * a road that leads nowhere reads exactly like a surface nobody opens (2026-12-13: it did arrive, and the ledger's key is the
 * keyboard's RETRY of its own mount — `autopilotUnwalked.json`).
 *
 * The table has every section a look goes to. The viewer is on the move: the roads start from the board home, as a look does.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {OFF_TURN_LOOKS, SYSTEM_CARD} from '../../testing/autopilotHands';

type PageWindow = {document: {querySelector(q: string): unknown}};
const stands = (selector: string): boolean => (globalThis as unknown as {window: PageWindow}).window.document.querySelector(selector) !== null;

describe('replay · every look of the pilots leads where it says, and B leads back to the board', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });

  it('the road is walked to its end and back, look by look, on one page', async () => {
    const live: ConsoleBottle = await bootBottle(await bottleServer().bootFixture('scenario-science'), {layout: 'synthetic'});
    await live.advance(8_000);
    const home = (): boolean => live.frames().length === 0 && !stands(SYSTEM_CARD) && !stands('.con-info') && !stands('.con-journal') && !stands('.con-quick');
    expect(await live.until(home, 20_000, 100), `the board home at the start (${live.frames().join('>')})`).to.equal(true);
    const lost: Array<string> = [];
    for (const look of OFF_TURN_LOOKS.filter((row, i) => OFF_TURN_LOOKS.findIndex((other) => other.name === row.name) === i)) {
      for (const key of look.keys) {
        await live.press(key);
        await live.advance(500);
      }
      if (!await live.until(() => stands(look.stands), 4_000, 100)) {
        lost.push(`${look.name}: «${look.stands}» never stood — ${live.frames().join('>')} · bar «${live.bar()}»`);
      }
      for (let i = 0; i < 8 && !home(); i++) {
        await live.press('Escape');
        await live.advance(900);
      }
      if (!home()) {
        lost.push(`${look.name}: B did not lead back — ${live.frames().join('>')} · bar «${live.bar()}»`);
      }
    }
    expect(lost, 'every road arrives, and B brings the player home').to.deep.equal([]);
  });
});
