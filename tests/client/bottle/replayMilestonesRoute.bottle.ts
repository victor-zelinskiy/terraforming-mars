/*
 * PILOT-RULE section-intent, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * On the action menu the autopilots take a FIXED route of intents — the hand, «Действия карт», the trade, the standard
 * projects, the Parliament, the Hydronetwork, the conversions — and none of them leads to the milestones or the
 * awards (`console-autopilot.spec.ts`, `INTENTS`). That road is what the rule avoids, and no test walked it during a
 * game (the workspace's own spec boots into it). This replay walks it by the player's keys on the action menu: LB opens
 * the milestones, the cursor walks the list, RB crosses to the awards and walks it, B goes home — the menu still asks,
 * and the pass then lands. The fixture of the payout's own replays (`habitat-science-pluto2`), synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;

describe('replay · the milestones and the awards on the action menu (pilot rule section-intent)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;

  it('LB to the milestones, a walk, RB to the awards, a walk, B home — the menu asks, the pass lands', async () => {
    const table = await bottleServer().bootFixture('habitat-science-pluto2');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    const asked = bottleServer().seatTruth(viewer);
    expect(asked.waitingFor, 'the premise: the action menu stands').to.equal('or');
    // WALKS PILOT-RULE section-intent
    await live.press('KeyQ');
    await live.advance(1_400);
    expect(has('.con-ma'), `LB opens the milestones (frames ${live.frames().join(' > ')})`).to.equal(true);
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowUp'] as const) {
      await live.press(key);
      await live.advance(400);
    }
    await live.press('KeyE');
    await live.advance(1_400);
    expect(has('.con-ma.con-ma--awards'), 'RB crosses to the awards').to.equal(true);
    for (const key of ['ArrowDown', 'ArrowRight', 'ArrowDown'] as const) {
      await live.press(key);
      await live.advance(400);
    }
    for (let i = 0; i < 4 && has('.con-ma'); i++) {
      await live.press('Escape');
      await live.advance(1_000);
    }
    expect(has('.con-ma'), 'B goes home').to.equal(false);
    const stood = bottleServer().seatTruth(viewer);
    expect({waitingFor: stood.waitingFor, promptId: stood.promptId, gameAge: stood.gameAge}, 'nothing was answered on the road')
      .to.deep.equal({waitingFor: asked.waitingFor, promptId: asked.promptId, gameAge: asked.gameAge});
    for (let i = 0; i < 3 && !has('.con-quick'); i++) {
      await live.press('Comma');
      await live.advance(900);
    }
    for (let i = 0; i < 3 && !has('.con-confirm'); i++) {
      await live.press('ArrowDown');
      await live.advance(900);
    }
    await live.press('Enter');
    expect(await live.until(() => bottleServer().seatTruth(viewer).gameAge !== asked.gameAge, 10_000, 50), 'the pass lands').to.equal(true);
    expect(live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d)), 'nothing broke on the way').to.deep.equal([]);
  });
});
