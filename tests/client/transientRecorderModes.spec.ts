import {expect} from 'chai';
import type {Page} from '@playwright/test';
import {recordTransient, SettledMode, stopTransient} from '../e2e/transientRecorder';

/*
 * WHEN THE E2E RECORDER LOOKS — its three moments, on one task that writes twice with a chain of promises between:
 * the default in the observer's callback, `settled: true` behind exactly two microtasks of it, `settled: 'task'` in a
 * task of its own. A state that stands only between two microtasks is one no press can meet (a press is a task or a
 * frame callback of its own), so a claim about presses asks `'task'`; the other two are what they always were.
 */
describe('the e2e recorder\'s three moments', () => {
  /** A page that is this very document: what the recorder installs runs here. */
  function pageHere(): Page {
    return {
      exposeBinding: async (name: string, fn: (source: unknown, ...args: Array<unknown>) => unknown) => {
        (window as unknown as Record<string, unknown>)[name] = async (...args: Array<unknown>) => fn(undefined, ...args);
      },
      addInitScript: async () => undefined,
      evaluate: async (fn: (arg: unknown) => unknown, arg: unknown) => fn(arg),
    } as unknown as Page;
  }

  const anotherTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  /** One task: «middle» is written, `hops` microtasks later «last» — and a task later everything is read. */
  async function recorded(settled: SettledMode | undefined, hops: number): Promise<Array<string>> {
    const host = document.createElement('div');
    host.id = 'recorder-probe';
    host.dataset.at = 'first';
    document.body.appendChild(host);
    const page = pageHere();
    try {
      await recordTransient(page, 'probe', () => document.getElementById('recorder-probe')?.dataset.at ?? '', {settled, rafTick: false});
      await anotherTask();
      host.dataset.at = 'middle';
      for (let i = 0; i < hops; i++) {
        await Promise.resolve();
      }
      host.dataset.at = 'last';
      await anotherTask();
      await anotherTask();
      return (await stopTransient<string>(page, 'probe')).map((s) => s.v);
    } finally {
      host.remove();
    }
  }

  it('the default sees what stands at the first microtask after a write', async () => {
    expect(await recorded(undefined, 2)).to.deep.equal(['first', 'middle', 'last']);
    expect(await recorded(false, 12)).to.deep.equal(['first', 'middle', 'last']);
  });

  it('`true` is behind two microtasks: a flush is over by then, a longer chain is not', async () => {
    expect(await recorded(true, 1), 'a short chain — the task\'s end').to.deep.equal(['first', 'last']);
    expect(await recorded(true, 12), 'a long one — its middle').to.deep.equal(['first', 'middle', 'last']);
  });

  it('`\'task\'` sees only what the task leaves, however long its chain is', async () => {
    for (const hops of [1, 2, 12, 60]) {
      expect(await recorded('task', hops), `${hops} microtasks between the writes`).to.deep.equal(['first', 'last']);
    }
  });

  it('…and a state a task does leave is seen by all three', async () => {
    for (const settled of [undefined, true, 'task'] as const) {
      const host = document.createElement('div');
      host.id = 'recorder-probe';
      document.body.appendChild(host);
      const page = pageHere();
      try {
        await recordTransient(page, 'probe', () => document.getElementById('recorder-probe')?.dataset.at ?? '', {settled, rafTick: false});
        for (const at of ['one', 'two', 'three']) {
          host.dataset.at = at;
          await anotherTask();
          await anotherTask();
        }
        expect((await stopTransient<string>(page, 'probe')).map((s) => s.v), String(settled)).to.deep.equal(['', 'one', 'two', 'three']);
      } finally {
        host.remove();
      }
    }
  });
});

/*
 * THE RECORDER IS ARMED IN THE CALLER'S OWN TASK — the binding and the init script are both SENT before the call
 * yields, so a navigation the caller starts right after it (nothing awaited between) is behind them on the wire.
 *
 * With an `await` between the two, a `goto` sent in the gap could commit its document before the init script was
 * registered: the recorder then stood on a page it never read — «armed, saw nothing» (a fixture that arms from the
 * context's `page` event, 2026-12-03). The order of the commands is the whole property, so it is read off a page that
 * only writes down what it was sent; the binding's answer is held back to stand for the round trip.
 */
describe('the e2e recorder is armed in the caller\'s own task', () => {
  it('the binding and the init script leave back to back — a `goto` sent right after the call is behind both', async () => {
    const wire: Array<string> = [];
    let answerBinding: () => void = () => undefined;
    const page = {
      exposeBinding: () => {
        wire.push('exposeBinding');
        return new Promise<void>((resolve) => {
          answerBinding = resolve;
        });
      },
      addInitScript: async () => {
        wire.push('addInitScript');
      },
      evaluate: async () => {
        wire.push('evaluate');
      },
    } as unknown as Page;
    const arming = recordTransient(page, 'order-probe', () => 0, {rafTick: false});
    // THE CALLER'S NEXT COMMAND leaves here — in the same task, nothing awaited (the fixture's own road).
    wire.push('goto');
    expect(wire, 'what was sent before the caller\'s own navigation').to.deep.equal(['exposeBinding', 'addInitScript', 'goto']);
    answerBinding();
    await arming;
    expect(wire, 'the document already loaded is read last').to.deep.equal(['exposeBinding', 'addInitScript', 'goto', 'evaluate']);
  });
});
