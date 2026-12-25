import {expect} from 'chai';
import {readFileSync} from 'node:fs';

/*
 * B OVER A FINISHED SCREEN SAYS WHAT IT DOES (#399 · #468–#475): the pad's collapse and the bar's label ask ONE function,
 * `finishedUnderAnotherQuestion`. The pad leaves the screen; a bar that went on saying «Minimize» would promise a way back
 * to a decision that is already made.
 */
describe('a finished screen: the pad leaves it, and the bar says so', () => {
  const read = (file: string): string => readFileSync(`src/client/console/shell/${file}.ts`, 'utf8').replace(/\r\n/g, '\n');

  it('both ask the same function, and the bar never keeps «Minimize» there', () => {
    const pad = read('workspaceController');
    expect(pad.slice(pad.indexOf('function collapseWorkspace('))).to.match(/if \(shell\.finishedUnderAnotherQuestion\(\)\) \{[\s\S]{0,120}goBoardHome\(\);\s*return;/);
    const bar = read('commandBarController');
    const rule = bar.slice(bar.indexOf('if (shell.finishedUnderAnotherQuestion()) {'));
    expect(rule.slice(0, 420)).to.match(/command\.label === 'Minimize' \? \{\.\.\.command, label: over \? 'Back' : 'To the board'\}/);
  });
});
