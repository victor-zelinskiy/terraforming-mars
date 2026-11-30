import {expect} from 'chai';
import {effectScope} from 'vue';
import type {EffectScope} from 'vue';
import {createFlowSignal, ended, FlowScope, motionUnder, resetFlowKernel, signalled, waitTable} from '@/client/console/kernel/flowScope';
import {FlowKind} from '@/client/console/kernel/flowKinds';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {useFlowScope} from '@/client/console/session/useFlowScope';

/*
 * THE KERNEL KNOWS A COMPONENT'S SCOPE FOR THE ONE IT STANDS FOR.
 *
 * `useFlowScope` hands a component a lazy HANDLE, never the scope itself: the scope is opened on first use. The kernel
 * asks «is this row inside that scope?» by identity, so a handle was inside nothing, and every such question about a
 * component was answered «no»:
 *  · the law of the input gates called a working flight in a component «nothing moves» (a false stall), and
 *  · a wait that closes a cycle through a component's scope, or waits for its own component to leave, was not refused.
 * The specs of both asked about scopes opened by hand, and never met a handle.
 */
describe('flow kernel — a component\'s scope is a handle, and the kernel looks through it', () => {
  let clock: ManualFlowClock;
  let component: EffectScope;
  let warnWas: typeof console.warn;
  let warned: Array<string>;

  beforeEach(() => {
    resetFlowKernel();
    clock = createManualClock(0);
    setFlowClock(clock);
    component = effectScope();
    warned = [];
    warnWas = console.warn;
    console.warn = (...args: Array<unknown>) => {
      warned.push(args.map(String).join(' '));
    };
  });
  afterEach(() => {
    component.stop();
    console.warn = warnWas;
    resetFlowKernel();
    setFlowClock(undefined);
  });

  function handle<K extends FlowKind>(label: string, kind: K): FlowScope<K> {
    return component.run(() => useFlowScope(label, kind))!;
  }
  const flying = (scope: FlowScope) => {
    const over = createFlowSignal<void>();
    void scope.wait(signalled('the cards in flight', over, 'motion'), {bound: {ms: 60_000, quiet: 'a test'}});
    return over;
  };

  describe('what moves under it', () => {
    it('a motion of its own', () => {
      const view = handle('a-view', 'surface');
      const over = flying(view);
      expect(motionUnder(view)?.by).to.eq('motion');
      over.emit();
      expect(motionUnder(view), 'and it ends with its wait').to.eq(undefined);
    });

    it('a motion of a run opened in it', () => {
      const view = handle('a-view', 'surface');
      const over = createFlowSignal<void>();
      void view.run('the category opens', async (run) => {
        await run.wait(signalled('the cards in flight', over, 'motion'), {bound: {ms: 60_000, quiet: 'a test'}});
      });
      expect(motionUnder(view)?.by).to.eq('motion');
    });

    it('never a neighbour\'s, and nothing once its component has left', () => {
      const view = handle('a-view', 'surface');
      const neighbour = handle('a-neighbour', 'surface');
      flying(neighbour);
      expect(motionUnder(view), 'another component\'s flight is not its own').to.eq(undefined);
      flying(view);
      component.stop();
      expect(motionUnder(view)).to.eq(undefined);
    });

    it('one nobody has waited in yet: nothing moves there', () => {
      expect(motionUnder(handle('a-leaf', 'surface'))).to.eq(undefined);
    });
  });

  describe('a wait that could never end is refused through it too', () => {
    it('two components that wait for each other to leave: the second wait is refused', async () => {
      const a = handle('a', 'test');
      const b = handle('b', 'test');
      void a.wait(ended(b), {bound: {ms: 60_000, quiet: 'a test'}});
      const asked = b.wait(ended(a), {bound: {ms: 60_000, quiet: 'a test'}});
      clock.advance(60_000); // (not refused: it would end here, on its bound)
      expect((await asked).status).to.eq('cycle');
      expect(warned.join('\n')).to.match(/\[flow\] cycle refused test:b#\d+ → test:a#\d+ → test:b#\d+/);
      expect(waitTable()).to.have.length(0);
    });

    it('a step that waits for its OWN component to leave is refused: that end only cancels it', async () => {
      const view = handle('a-view', 'test'); // (a pair the table allows — the refusal is the ancestor's alone)
      let status = '';
      void view.run('a step', async (run) => {
        status = (await run.wait(ended(view as unknown as FlowScope<never>), {bound: {ms: 1_000, quiet: 'a test'}})).status;
      });
      clock.advance(1_000);
      for (let i = 0; i < 8; i++) {
        await Promise.resolve();
      }
      expect(status).to.eq('cycle');
      expect(warned.join('\n')).to.contain('its own ancestor');
    });
  });
});
