import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '..', '..');
const SHELL = path.join(ROOT, 'src', 'client', 'console', 'shell');

/**
 * A WORKSPACE ASKS WHOSE A DRAWN BATCH IS, never whether one exists. A tile's bonus, a rival's colony, a scale's card have presenters of their own, and the board's
 * tell theirs only once the workspace has left: a hold «while a card is on its way» asked by presence is a mutual wait. It wedged a card play once (the 20 s
 * backstop) and the directors' verdict a second time (thirty seconds with no button, 2026-12-28), from two places of one file.
 */
describe('a drawn batch is asked whose it is', () => {
  it('no controller of the shell counts the server\'s unacknowledged reveals: it asks the claim of each', () => {
    const counted: Array<string> = [];
    for (const name of fs.readdirSync(SHELL).filter((file) => file.endsWith('.ts'))) {
      fs.readFileSync(path.join(SHELL, name), 'utf8').split(/\r?\n/).forEach((line, i) => {
        if (/cardDrawReveals\??\.length/.test(line) && !/^\s*(\/\/|\*)/.test(line)) {
          counted.push(`${name}:${i + 1} — ${line.trim()}`);
        }
      });
    }
    expect(counted, 'ask `cardDrawReveals.some((r) => workspaceClaimsRevealBatch(r))`').to.deep.equal([]);
  });

  it('the scan sees the road it guards', () => {
    expect(fs.readFileSync(path.join(SHELL, 'outcomeController.ts'), 'utf8')).to.match(/cardDrawReveals\.some\(\(r\) => workspaceClaimsRevealBatch\(r\)\)/);
  });
});
