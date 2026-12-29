/*
 * THE CARD VIEWER'S FLIGHTS ARE DECLARED — the gate `zoom-flight` under the law of the input gates (`inputGateLaw`).
 *
 * While a card flies into the viewer, home from it, into the play composer or into the hand, every press is swallowed.
 * Each flight stood on a GSAP tween under a `guarantee` — family `timer`, which neither the wait graph nor the law can
 * read — and the landing's measure waited in the MODAL's scope. Judged by what moves under it, the gate would have
 * called every press of a working flight «nothing moves».
 *
 * Every press is judged here as the router judges it: at the swallow. GSAP never ticks in these tests (they wait only on
 * microtasks), so a flight ends on its own bound: that IS the starved page.
 */
import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {defineComponent, nextTick} from 'vue';
import {createViewerController, ViewerController, ViewerPort} from '@/client/console/shell/viewerController';
import {ConsoleZoomAction, ConsoleZoomExtra, closeConsoleCardZoom, consoleCardZoom, openConsoleCardZoom} from '@/client/console/consoleCardZoom';
import {releaseZoomMotion} from '@/client/console/consoleZoomMotion';
import {inputAbsorbSnapshot} from '@/client/console/inputAbsorb';
import {judgeSwallow, resetInputGateLawForTest, SwallowVerdict} from '@/client/console/inputGateLaw';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {FlowScope, frames} from '@/client/console/kernel/flowScope';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {reduceMotionOverrideState} from '@/client/utils/reducedMotion';
import {CardName} from '@/common/cards/CardName';
import {CardModel} from '@/common/models/CardModel';
import {GamepadIntent, SemanticButton} from '@/client/gamepad/gamepadPollModel';

const CARD = {name: CardName.ALGAE} as CardModel;
const GATE = 'zoom-flight';
const LANDING = {rect: {left: 10, top: 10, width: 300, height: 420}, zoom: 1.5};

const press = (button: SemanticButton): GamepadIntent => ({kind: 'press', button});

describe('the card viewer · every flight the pad is shut for is a declared motion', () => {
  let clock: ManualFlowClock;
  let reducedWas: boolean;
  let warnWas: typeof console.warn;
  let rafWas: typeof globalThis.requestAnimationFrame | undefined;
  let viewer: ViewerController;
  let wrapper: {unmount: () => void};
  let root: HTMLDialogElement;
  let executed: number;
  /** How many times the shell has asked for the viewer's modal before it stands (a heavy first frame). */
  let notReadyFor: number;

  function page(frameMs: number): void {
    clock = createManualClock(0);
    const base = clock;
    setFlowClock({
      ...base,
      nextFrame: (fn) => {
        const handle = base.setTimeout(fn, frameMs - (base.now() % frameMs));
        return () => base.clearTimeout(handle);
      },
    });
  }

  function mountViewer(): void {
    root = document.createElement('dialog') as HTMLDialogElement;
    const stage = document.createElement('div');
    stage.className = 'card-zoom-stage';
    root.appendChild(stage);
    let open = false;
    Object.defineProperty(root, 'open', {configurable: true, get: () => open});
    const zoom = {
      rootEl: root,
      // The landing is measured over painted frames — in the scope the viewer gives it.
      measureLanding: async (owner: FlowScope = consoleSessionScope()) => {
        await owner.wait(frames(3), {bound: {ms: 3_000, quiet: 'a test'}});
        return LANDING;
      },
      show: () => {
        open = true;
      },
      close: () => {
        open = false;
      },
      prev: () => {},
      next: () => {},
      fitCardToViewport: () => {},
    };
    const proxy = document.createElement('div');
    const port = {
      $nextTick: nextTick,
      surfaces: {at: (name: string) => (name === 'cardZoom' ? (notReadyFor-- > 0 ? undefined : zoom) : name === 'zoomFlightProxy' ? proxy : undefined)},
    } as unknown as ViewerPort;
    wrapper = mount(defineComponent({
      setup() {
        viewer = createViewerController(port);
        return () => null;
      },
    }));
  }

  beforeEach(() => {
    resetInputGateLawForTest();
    reducedWas = reduceMotionOverrideState.enabled;
    reduceMotionOverrideState.enabled = false;
    warnWas = console.warn;
    console.warn = () => {};
    // The flights ask only WHETHER the page has frames (`typeof`); their frames come from the flow's clock.
    rafWas = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame ??= (() => 0) as typeof globalThis.requestAnimationFrame;
    closeConsoleCardZoom();
    executed = 0;
    notReadyFor = 0;
  });
  afterEach(() => {
    wrapper.unmount();
    releaseZoomMotion();
    closeConsoleCardZoom();
    document.body.classList.remove('con-zoom-open');
    reduceMotionOverrideState.enabled = reducedWas;
    console.warn = warnWas;
    if (rafWas === undefined) {
      delete (globalThis as {requestAnimationFrame?: unknown}).requestAnimationFrame;
    } else {
      globalThis.requestAnimationFrame = rafWas;
    }
    setFlowClock(undefined);
  });

  async function settle(): Promise<void> {
    for (let i = 0; i < 12; i++) {
      await Promise.resolve();
    }
    await nextTick();
  }

  const shut = () => inputAbsorbSnapshot().active.includes(GATE);

  async function openViewer(action?: ConsoleZoomAction, extra?: ConsoleZoomExtra): Promise<void> {
    openConsoleCardZoom([CARD], 0, undefined, action, extra);
    viewer.whenConsoleCardZoomCardChanges(CARD, undefined);
    await settle();
  }

  /** While the gate is shut: one A every 100 ms, each judged at the swallow — until it opens (or `maxMs` pass). */
  async function pressThrough(maxMs: number): Promise<{verdicts: Array<SwallowVerdict>, presses: number, openedAt: number}> {
    const verdicts = new Set<SwallowVerdict>();
    let presses = 0;
    const start = clock.now();
    for (let t = 0; t <= maxMs; t += 20) {
      if (!shut()) {
        return {verdicts: [...verdicts], presses, openedAt: clock.now() - start};
      }
      if (t % 100 === 0) {
        const before = inputAbsorbSnapshot().absorbed;
        viewer.handleZoomIntent(press('confirm'));
        expect(inputAbsorbSnapshot().absorbed, 'the press is the gate\'s').to.be.greaterThan(before);
        verdicts.add(judgeSwallow([GATE]));
        presses++;
      }
      clock.advance(20);
      await settle();
    }
    return {verdicts: [...verdicts], presses, openedAt: -1};
  }

  for (const [name, frameMs] of [['that paints', 16], ['with one frame a second', 1_000]] as const) {
    describe(`on a page ${name}`, () => {
      beforeEach(() => {
        page(frameMs);
        mountViewer();
      });

      it('the OPENING: the landing\'s measure and the card\'s flight', async () => {
        await openViewer();
        const seen = await pressThrough(8_000);
        expect(seen.presses, 'the opening was pressed through').to.be.greaterThan(3);
        expect(seen.verdicts, 'every press it took was over its own motion').to.deep.eq(['moving']);
        expect(seen.openedAt, 'and it ended by itself').to.be.greaterThan(0);
        expect(viewer.zoomOpening.value).to.be.false;
      });

      it('the OPENING of a viewer whose modal mounts late: the wait for it is a motion too', async () => {
        notReadyFor = 4;
        await openViewer();
        expect(shut(), 'the pad is shut for the wait').to.be.true;
        const seen = await pressThrough(10_000);
        expect(seen.presses).to.be.greaterThan(3);
        expect(seen.verdicts, 'every press it took was over its own motion').to.deep.eq(['moving']);
        expect(seen.openedAt, 'and it opened in the end').to.be.greaterThan(0);
        expect(root.open, 'with the dialog shown').to.be.true;
      });

      it('the way HOME: the card flies back into its slot', async () => {
        await openViewer();
        await pressThrough(8_000);
        viewer.handleZoomIntent(press('back'));
        await settle();
        expect(shut(), 'the close shuts the pad').to.be.true;
        const seen = await pressThrough(5_000);
        expect(seen.presses).to.be.greaterThan(1);
        expect(seen.verdicts, 'every press it took was over its own motion').to.deep.eq(['moving']);
        expect(seen.openedAt).to.be.greaterThan(0);
        expect(consoleCardZoom.card, 'the viewer is closed').to.eq(undefined);
      });

      it('an A whose owner left while the card flew home does nothing; one whose owner stands does it once', async () => {
        for (const leaves of [true, false]) {
          executed = 0;
          const owner = consoleSessionScope().open('surface', 'the opener');
          await openViewer({
            owner, labelFor: () => 'Play now', reasonsFor: () => [],
            execute: () => {
              executed++;
            },
          });
          await pressThrough(8_000);
          viewer.handleZoomIntent(press('confirm'));
          await settle();
          expect({executed, shut: shut()}, 'the card is on its way home').to.deep.eq({executed: 0, shut: true});
          if (leaves) {
            owner.end();
          }
          await pressThrough(8_000);
          expect(executed, leaves ? 'the owner has left' : 'the owner stands').to.eq(leaves ? 0 : 1);
          owner.end();
        }
      });

      it('the HAND-OFF into the play composer, whose slot never comes', async () => {
        await openViewer({
          owner: consoleSessionScope(), labelFor: () => 'Play now', reasonsFor: () => [], handoffTarget: () => '.a-slot-that-never-mounts',
          execute: () => {
            executed++;
          },
        });
        await pressThrough(8_000);
        viewer.handleZoomIntent(press('confirm'));
        await settle();
        expect(executed, 'the composer was asked for').to.eq(1);
        expect(shut(), 'the hand-off shuts the pad').to.be.true;
        const seen = await pressThrough(8_000);
        expect(seen.presses).to.be.greaterThan(3);
        expect(seen.verdicts, 'the wait for the slot is a motion too, like the flight').to.deep.eq(['moving']);
        expect(seen.openedAt).to.be.greaterThan(0);
        expect(executed, 'and nothing was asked for twice').to.eq(1);
      });

      it('CONTROL — a flag nobody flies under any more is judged «still» at every press', async () => {
        await openViewer();
        await pressThrough(8_000);
        clock.advance(2_000);
        await settle();
        viewer.zoomClosing.value = true; // a flag left up by nobody's flight
        const seen = await pressThrough(3_000);
        expect(seen.openedAt, 'it never opens by itself').to.eq(-1);
        expect(seen.verdicts).to.deep.eq(['still']);
      });
    });
  }

  it('the DEPART into the hand: the pad is shut for a declared motion from the take itself, and opens with it', async () => {
    page(16);
    mountViewer();
    const taken: Array<number> = [];
    await openViewer(undefined, {mandatory: true, receive: {owner: consoleSessionScope(), takeLabel: 'Take card', takeAt: (index) => taken.push(index), departFromFullscreen: true}});
    await pressThrough(8_000);
    viewer.handleZoomIntent(press('confirm'));
    // (In the take's own task: with no dock on the page the intake is over within it — here it has not settled yet.)
    expect(shut(), 'the take shuts the pad at once').to.be.true;
    viewer.handleZoomIntent(press('confirm')); // a second, held A
    expect(judgeSwallow([GATE]), 'and it is swallowed over the card\'s own way into the hand').to.eq('moving');
    await settle();
    clock.advance(20_000);
    await settle();
    expect(shut(), 'and the pad is back with the flight over').to.be.false;
    expect(taken, 'the card was taken once — a held A never twice').to.deep.eq([0]);
  });
});
