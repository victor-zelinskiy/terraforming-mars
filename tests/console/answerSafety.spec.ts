import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {resetFlowKernel} from '@/client/console/kernel/flowScope';
import {beginConsoleSession, consoleSessionScope, resetConsoleSession} from '@/client/console/session/consoleSession';
import {afterAnswer} from '@/client/console/session/pressState';
import {announceSubmitTicket, SubmitSettle} from '@/client/console/transport/submitTicket';

/**
 * «NO ANSWER CAME» IS NOT SAID OF AN ANSWER THAT IS STILL ON THE WIRE (`pressState.afterAnswer` — #585 · #586, the census of the faults: an answer
 * twenty seconds late). Every scene armed at a press lets go of its arm by a safety; counted from the press it was a verdict on the server's pace.
 */
describe('the safety of an answer that never came', () => {
  const clock = createManualClock(0);
  beforeEach(() => {
    resetFlowKernel();
    resetConsoleSession();
    setFlowClock(clock);
    beginConsoleSession();
  });
  afterEach(() => {
    resetConsoleSession();
    setFlowClock(undefined);
  });

  it('with nothing on the wire it is due at its own time, and its cancel takes it back', () => {
    const fired: Array<string> = [];
    afterAnswer(consoleSessionScope(), 7_000, 'the arm\'s safety', () => fired.push('due'));
    const cancel = afterAnswer(consoleSessionScope(), 7_000, 'the arm\'s safety', () => fired.push('taken back'));
    clock.advance(6_999);
    expect(fired).to.deep.equal([]);
    cancel();
    clock.advance(1);
    expect(fired).to.deep.equal(['due']);
  });

  it('while the answer is on the wire the clock stands — and a cancel made then still takes it back', async () => {
    const fired: Array<string> = [];
    let settle: (how: SubmitSettle) => void = () => {};
    const settled = new Promise<SubmitSettle>((resolve) => {
      settle = resolve;
    });
    announceSubmitTicket({accepted: true, id: 'submit#late', settled});
    afterAnswer(consoleSessionScope(), 7_000, 'the arm\'s safety', () => fired.push('due'));
    const cancel = afterAnswer(consoleSessionScope(), 7_000, 'the arm\'s safety', () => fired.push('taken back'));
    clock.advance(20_000);
    expect(fired, 'twenty seconds of a slow server').to.deep.equal([]);
    cancel();
    settle({id: 'submit#late', status: 'applied'} as SubmitSettle);
    await settled;
    await Promise.resolve();
    clock.advance(7_000);
    expect(fired, 'the answer came, and the scene did not know it').to.deep.equal(['due']);
  });

  it('THE FORM: a bound that says «no answer» is armed through `afterAnswer`', function() {
    // Every source of the client is read: a budget for a loaded machine, never a timing.
    // eslint-disable-next-line no-invalid-this
    this.timeout(30_000);
    const CLIENT = path.join(process.cwd(), 'src/client');
    const files = (dir: string): Array<string> => fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) =>
      entry.isDirectory() ? files(path.join(dir, entry.name)) : /\.(ts|vue)$/.test(entry.name) ? [path.join(dir, entry.name)] : []);
    // `boardCardBonus`: armed at the ANSWER (its source is detected in the view), and its bound is the scene's own.
    const OF_THE_SCENE = ['boardCardBonus/consoleBoardCardBonus.ts'];
    const lines = files(CLIENT).flatMap((file) => fs.readFileSync(file, 'utf8').split('\n').map((text) => ({file: path.relative(CLIENT, file).replace(/\\/g, '/'), text})));
    const says = /'[^']*(?:\\'[^']*)*(?:arm\\'s safety|no answer|\(safety\)|rollback safety)/;
    const armed = lines.filter(({text}) => /\bafter(?:Answer)?\(/.test(text) && !/^\s*\*/.test(text) && says.test(text));
    expect(armed.length, 'the rows are read').to.be.greaterThan(10);
    expect(armed.filter(({file, text}) => !text.includes('afterAnswer(') && !OF_THE_SCENE.some((known) => file.endsWith(known))).map(({file, text}) => `${file}: ${text.trim()}`)).to.deep.equal([]);
  });
});
