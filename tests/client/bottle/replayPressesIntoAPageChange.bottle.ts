/*
 * THREE QUICK PRESSES INTO A CHANGE OF PAGES (the impatient hands, 2026-12-28 — the monkey's walks `mash1:player-pick` and `mash1:venus-allies`). The player
 * stands in the milestones, opens «Информация», goes to a zone of it and presses A three times more while the summary still lets go: the page they are meant
 * for mounts only behind it. The presses were counted as dropped, the player read for five seconds, and the arbiter called the screen deaf and took the
 * milestones down under them. The change of pages is a gate now, over its own motion.
 */
import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('replay · quick presses into a change of pages of «Информация»', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;

  it('the milestones stand under a player who reads', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('player-pick'));
    await live.advance(8_000);
    await live.press('KeyQ');
    await live.advance(1_400);
    expect(live.frames(), 'LB opens the milestones').to.deep.equal(['milestones:browse']);
    await live.press('KeyY');
    await live.advance(1_400);
    expect(has('.con-info'), `Y opens «Информация» (${live.frames().join('>')} · «${live.bar()}»)`).to.equal(true);
    for (let i = 0; i < 6; i++) {
      await live.press('Enter');
      await live.advance(15);
    }
    await live.advance(12_000);
    expect(live.lines().filter((line) => /\[liveness\]|\[pad\]|\[invariant\]/.test(line)).map((line) => line.slice(0, 200)), 'nothing calls the screen deaf').to.deep.equal([]);
    expect(live.frames(), 'the milestones stand').to.deep.equal(['milestones:browse']);
    expect(has('.con-info'), 'and the page the player reads').to.equal(true);
    const taken = live.pageModules.inputAbsorb.inputAbsorbSnapshot().recent.filter((record) => record.name === 'info-page-leaves').length;
    expect(taken, 'the premise: three presses met the page that was leaving').to.be.at.least(3);
  });
});
