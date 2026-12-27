import {expect} from 'chai';
import {ASLEEP_MS, createManualClock, FlowClock, wakefulClock, whenWoken} from '../../../src/client/console/kernel/flowClock';

/*
 * THE MACHINE SLEPT (FREEZE ZERO, 2026-12-27 — the census's way `lid`): three hours in one step, every bound of every wait over at once.
 * The clock says so in the first task after it, before anything the sleep made due has run.
 */
describe('a clock that knows it stood still', () => {
  /** A machine: its clock can leap with nothing run, as a sleeping one's does. */
  function machine() {
    let now = 0;
    const queue: Array<{at: number, fn: () => void}> = [];
    const base: FlowClock = {
      now: () => now,
      setTimeout: (fn, ms) => queue.push({at: now + ms, fn}),
      clearTimeout: () => {},
      nextFrame: (fn) => {
        queue.push({at: now + 16, fn});
        return () => {};
      },
    };
    return {base, leap: (ms: number) => {
      now += ms;
    }, run: () => {
      for (const task of queue.filter((one) => one.at <= now).sort((a, b) => a.at - b.at)) {
        queue.splice(queue.indexOf(task), 1);
        task.fn();
      }
    }};
  }
  let undo: () => void = () => {};
  afterEach(() => undo());

  it('says how long it slept, once, before the first thing that came due — and a page that leaves runs nothing of it', () => {
    const {base, leap, run} = machine();
    const clock = wakefulClock(base);
    const said: Array<string> = [];
    undo = whenWoken((ms) => {
      said.push(`slept ${ms}`);
      clock.setTimeout(() => said.push('the curtain'), 0);
      return true;
    });
    clock.setTimeout(() => said.push('a bound'), 4_000);
    clock.nextFrame(() => said.push('a frame'));
    leap(3 * 3_600_000);
    run();
    run();
    expect(said, 'what is armed after the wake still runs').to.deep.equal([`slept ${3 * 3_600_000}`, 'the curtain']);
  });

  it('a page that stays runs everything that came due', () => {
    const {base, leap, run} = machine();
    const clock = wakefulClock(base);
    const ran: Array<string> = [];
    undo = whenWoken(() => false);
    clock.setTimeout(() => ran.push('a bound'), 4_000);
    leap(3 * 3_600_000);
    run();
    expect(ran).to.deep.equal(['a bound']);
  });

  it('a slow page is no sleeping one; with nobody to tell, nothing changes', () => {
    const {base, leap, run} = machine();
    const clock = wakefulClock(base);
    const ran: Array<string> = [];
    let woken = 0;
    undo = whenWoken(() => {
      woken++;
      return true;
    });
    clock.setTimeout(() => ran.push('late'), 4_000);
    leap(ASLEEP_MS - 1);
    run();
    expect({ran, woken}).to.deep.equal({ran: ['late'], woken: 0});
    undo();
    clock.setTimeout(() => ran.push('unwatched'), 4_000);
    leap(ASLEEP_MS * 10);
    run();
    expect(ran).to.deep.equal(['late', 'unwatched']);
  });

  it('a spec\'s own clock is left as it is: a minute advanced is a minute lived', () => {
    const clock = createManualClock();
    let woken = 0;
    let ran = 0;
    undo = whenWoken(() => ++woken > 0);
    clock.setTimeout(() => ran++, 60_000);
    clock.advance(120_000);
    expect({ran, woken}).to.deep.equal({ran: 1, woken: 0});
  });
});
