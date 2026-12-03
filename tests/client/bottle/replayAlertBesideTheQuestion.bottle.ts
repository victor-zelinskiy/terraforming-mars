/*
 * PILOT-RULE alert-A, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * The browser's autopilot never closes the SYSTEM ALERT with B while a question of the player's stands: it presses A
 * (`console-autopilot.spec.ts`, «THE SYSTEM ALERT»). B is the other dismiss the alert offers, and no test pressed it with
 * a question standing — a hole in what the pilot proves. This replay walks exactly that, by the player's keys: the pass
 * is pressed, the network loses the press (the request never reaches the server), the transport says so on the alert
 * over the action menu — and B puts the alert away. Then the menu still asks (nothing was made), and the next press
 * lands. The fixture of the payout's own replays (`habitat-science-pluto2`: the action menu stands), synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const isInput = (method: string, url: string): boolean => method === 'POST' && url.includes('player/input');

describe('replay · B on the system alert while the question stands (pilot rule alert-A)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 6): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(900);
    }
    return done();
  }
  /** LT, ↓ onto «Пас», the confirm standing — the pass one A away. */
  async function toThePassConfirm(live: ConsoleBottle): Promise<boolean> {
    const wheel = await pressUntil(live, 'Comma', () => has('.con-quick'), 3);
    return wheel && await pressUntil(live, 'ArrowDown', () => has('.con-confirm'), 3);
  }

  it('the pass lost on the wire: the alert stands over the menu, B puts it away, the menu still asks, the next pass lands', async () => {
    const table = await bottleServer().bootFixture('habitat-science-pluto2');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    const before = bottleServer().seatTruth(viewer);
    expect(before.waitingFor, 'the premise: the action menu stands').to.equal('or');
    expect(await toThePassConfirm(live), `the pass confirm stands (bar «${live.bar()}»)`).to.equal(true);

    live.wire.faultNext(isInput, 'network');
    await live.press('Enter');
    expect(await live.until(() => live.wire.faulted.length === 1 && has('.con-alert'), 5_000, 20), 'the press was lost, and the alert says so').to.equal(true);
    const standing = bottleServer().seatTruth(viewer);
    expect({waitingFor: standing.waitingFor, generation: standing.generation, gameAge: standing.gameAge}, 'nothing was made: the question stands')
      .to.deep.equal({waitingFor: before.waitingFor, generation: before.generation, gameAge: before.gameAge});

    // WALKS PILOT-RULE alert-A
    await live.press('Escape');
    expect(await live.until(() => !has('.con-alert'), 3_000, 20), `B puts the alert away (bar «${live.bar()}»)`).to.equal(true);
    await live.advance(3_000);
    expect(bottleServer().seatTruth(viewer).waitingFor, 'the menu still asks').to.equal('or');
    expect(live.liveness().defects.map((d) => d.cls).filter((cls) => !/^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/.test(cls)),
      'and nothing broke on the way (the synthetic layout\'s geometry aside)').to.deep.equal([]);

    // …and the player's next press is taken: the pass lands.
    expect(await toThePassConfirm(live), `the pass confirm stands again (bar «${live.bar()}»)`).to.equal(true);
    await live.press('Enter');
    expect(await live.until(() => bottleServer().seatTruth(viewer).gameAge !== before.gameAge, 10_000, 50), 'the next pass lands').to.equal(true);
  });
});
