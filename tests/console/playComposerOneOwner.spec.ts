import {expect} from 'chai';
import {readFileSync} from 'node:fs';
import {playComposerServes, releaseConsolePlayCardCommands, resetConsolePlayCardUi, restoreConsolePlayCardCommands} from '../../src/client/console/consolePlayCardUi';

/*
 * THE PLAY COMPOSER LETS GO OF THE BAR AND OF THE PAD IN ONE WRITE (CI #153 · #154 — the two-window monkey on
 * `minority-representation`: `pad-MISS:pendingPlay`, the bar on `section:parliament`).
 *
 * A played card's outcome — a walk of the Career, a rally — rises as a Parliament step inside the hand, and the composer
 * fades under it. The bar read the step from that frame; the pad asked only «is a play pending» and went on pressing the
 * composer for the length of its fade. Both read one predicate now, and this spec keeps it that way.
 */
describe('the play composer: one owner of the bar and of the pad', () => {
  afterEach(() => resetConsolePlayCardUi());

  it('serves while a play is pending, until it lets go; a door that closed under the release gives the screen back', () => {
    const pending = {cardName: 'Minority Representation'};
    expect(playComposerServes(undefined), 'no play').to.equal(false);
    expect(playComposerServes(pending), 'the composer stands').to.equal(true);
    releaseConsolePlayCardCommands();
    expect(playComposerServes(pending), 'the step stands above it').to.equal(false);
    restoreConsolePlayCardCommands();
    expect(playComposerServes(pending), 'the door closed — the composer is the screen again').to.equal(true);
  });

  it('the pad\'s rung and the bar\'s rung «pendingPlay» ask that one question', () => {
    for (const [file, note] of [['padRouterController', 'notePadRung'], ['commandBarController', 'noteBarRung']]) {
      const source = readFileSync(`src/client/console/shell/${file}.ts`, 'utf8').replace(/\r\n/g, '\n');
      const at = source.indexOf(`${note}('pendingPlay')`);
      expect(at, `${file} names the rung`).to.be.greaterThan(-1);
      const condition = source.slice(source.lastIndexOf('if (', at), at);
      expect(condition, file).to.contain('playComposerServes(shell.pendingPlayCard)');
    }
  });
});
