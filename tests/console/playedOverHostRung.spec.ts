import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * «РАЗЫГРАНО» OVER A HOSTED QUESTION — the bar names the owner the pad's ladder routes to (source guard of
 * `padRouterController.routeIntent` and `commandBarController`; issue #113).
 *
 * The pad's ladder puts «Разыграно» ABOVE the task host on purpose: a view surface the player (or the played-card hero)
 * opened owns the pad while it stands, and a mandatory surface closes it (`whenJournalHardBlockedChanges`) — except
 * while the hero scene holds it, when it closes at the hero's end. In that window the bar stood on the task host's
 * branch (it tested the host FIRST), so it showed the host's contract («X Забрать») while the press went to
 * «Разыграно»: the real browser's `bar-APART · taskHost > played` (CI's Autopilot, game 221002 — Philares' reward
 * distribution asked while the start had yielded for a placement and the hero had the table open; reproduced on the
 * Steam Machine). The bar follows the ladder's order: its two task-host branches stand only when «Разыграно» does not.
 */
describe('«Разыграно» over a hosted question — the bar follows the pad\'s ladder (#113)', () => {
  const read = (file: string): string => fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'client', 'console', 'shell', file), 'utf8');
  const pad = read('padRouterController.ts');
  const bar = read('commandBarController.ts');

  it('the pad\'s ladder: «Разыграно» stands above the task host (the design the bar follows)', () => {
    const played = pad.indexOf(`notePadRung('played')`);
    const host = pad.indexOf(`notePadRung('taskHost')`);
    expect(played, 'the played rung').greaterThan(-1);
    expect(host, 'the task host rung').greaterThan(-1);
    expect(played, '«Разыграно» before the host').lessThan(host);
  });

  it('the bar\'s task-host branches — its commands and its context — stand only when «Разыграно» does not', () => {
    const commands = bar.lastIndexOf('if (', bar.indexOf(`noteBarRung('taskHost')`));
    expect(bar.slice(commands, bar.indexOf('{', commands)), 'the commands\' branch').to.include('!shell.playedTableVisible');
    const context = bar.indexOf('if (shell.taskHostOwnsInput');
    expect(context, 'the context\'s branch exists').greaterThan(-1);
    const conditions = [...bar.matchAll(/if \(shell\.taskHostOwnsInput[^{]*\{/g)].map((m) => m[0]);
    expect(conditions.length, 'two branches read the host').to.be.at.least(2);
    for (const condition of conditions) {
      expect(condition, condition).to.include('!shell.playedTableVisible');
    }
  });
});
