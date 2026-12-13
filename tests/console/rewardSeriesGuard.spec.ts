import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/**
 * НАГРАДА IS ONE PARAGRAPH OF ITS BEAT (`parliament/waveSeries.ts`): the impulse, the levy, each gain, the ledger's rows and the
 * party's answer go in turn, with a tick of nothing between them — so the beat owes the whole series from the impulse on, and
 * the debt ends with the last of them or with an impulse torn down before its hand-over.
 */
const director = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'console', 'parliament', 'sittingDirector.ts'), 'utf8').replace(/\r\n/g, '\n');
const beat = director.slice(director.indexOf('function beatReward('), director.indexOf('\n}\n', director.indexOf('function beatReward(')));

describe('the sitting\'s reward is one debt of its beat', () => {
  it('owed before the impulse, told after the party\'s answer has left — and by an impulse that never handed over', () => {
    const owed = beat.indexOf('const told = oweWaveSeries(runState);');
    expect(owed, 'the series is owed').to.be.greaterThan(0);
    expect(beat.indexOf('runActionCommitMotion({'), '…before the impulse').to.be.greaterThan(owed);
    expect(beat).to.match(/flyReactions\(\);\s*told\(\);/);
    expect(beat.slice(beat.indexOf('onSettled:'))).to.match(/if \(!handedOff\) \{[\s\S]*?told\(\);\s*\}/);
  });
});
