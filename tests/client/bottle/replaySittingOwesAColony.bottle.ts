/*
 * A PAGE OPENED ANEW ON A SITTING THAT OWES THE PLAYER A COLONY (FREEZE ZERO, 2026-12-27 — the census's way `restart`, question 7 of the atlas; the
 * pilot with an evening beside its games, 600315). The step's door was open from the page's first frame: the edge it is taken on, and the heal's
 * own, were both spent while the sitting's plate stood over the board and there was nowhere to stand the step. The player pressed A, the
 * sitting opened, and there was nothing in it: «B · Minimize» alone, until the wait graph's last door stood the colonies up four seconds
 * later and filed it. A question behind its plate is not stranded; the plate's going is the edge.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng} from './monkeyWalk';

describe('replay · a page opened anew on a sitting that owes a colony', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
    bottleServer().reset();
  });

  it('A on its plate opens the sitting with the colonies in it, and no net has a word to say', async () => {
    restoreRandom = bottleServer().seedProcessRandom(monkeyRng('faults:5000000:14')());
    const table = bottleServer().bootQuestion(5_000_000, 14);
    const at = table.seats.findIndex((one) => bottleServer().seatTruth(one.id).waitingFor === 'colony');
    expect(at, 'the premise: a colony is asked').to.be.greaterThan(-1);
    const live: ConsoleBottle = await bootBottle(table, {seat: at});
    await live.advance(6_000);
    expect(document.querySelector('.con-mandatory'), 'the premise: the sitting stands behind its plate').to.not.equal(null);
    await live.press('Enter');
    await live.advance(1_500);
    expect(live.frames().map((frame) => frame.split(':')[0]), 'the step the sitting owes').to.deep.equal(['parliament', 'colonies']);
    expect(live.offered().map((verb) => verb.key), 'and A chooses in it').to.include('Enter');
    await live.advance(8_000);
    expect(live.liveness().defects.map((defect) => defect.cls)).to.deep.equal([]);
    expect(live.lines().filter((line) => /\[wait-graph\] (?:dead-end|cure)/.test(line))).to.deep.equal([]);
  });
});
