/*
 * THE CARD VIEWER'S OPENING NEVER LEAVES THE PAD SHUT (the audit of the input gates, 2026-11-30 — gate `zoom-flight`).
 *
 * From the moment a card is opened fullscreen every press is swallowed until the flight has landed (`zoomOpening`),
 * and the opening was a bare async: a step that threw — the measure of the landing, the dialog's `show()` — left the
 * flag up with NOTHING on screen. B / X still led out of an ordinary viewer; a MANDATORY one (the single revealed
 * card, taken with A and never closed) swallowed all of them: a deaf screen, on any page, whatever its frame rate.
 *
 * Not seen in a game. What is shown here is that no step that throws can leave the gate shut: the card is shown
 * without its flight, and a dialog that will not show at all closes the viewer (never an open-but-empty one).
 */
import {expect} from 'chai';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {mount} from '@vue/test-utils';
import {defineComponent, nextTick} from 'vue';
import {createViewerController, ViewerController, ViewerPort} from '@/client/console/shell/viewerController';
import {closeConsoleCardZoom, consoleCardZoom, openConsoleCardZoom} from '@/client/console/consoleCardZoom';
import {releaseZoomMotion} from '@/client/console/consoleZoomMotion';
import {inputAbsorbSnapshot} from '@/client/console/inputAbsorb';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {dumpFlowTree} from '@/client/console/kernel/flowScope';
import {reduceMotionOverrideState} from '@/client/utils/reducedMotion';
import {CardName} from '@/common/cards/CardName';
import {CardModel} from '@/common/models/CardModel';
import {GamepadIntent, SemanticButton} from '@/client/gamepad/gamepadPollModel';

const CARD = {name: CardName.ALGAE} as CardModel;
const OTHER = {name: CardName.BUSHES} as CardModel;
const GATE = 'zoom-flight';
const LANDING = {rect: {left: 10, top: 10, width: 300, height: 420}, zoom: 1.5};

const press = (button: SemanticButton): GamepadIntent => ({kind: 'press', button});

describe('the card viewer · a step of the opening that throws never leaves the pad shut', () => {
  let clock: ManualFlowClock;
  let reducedWas: boolean;
  let errorWas: typeof console.error;
  let warnWas: typeof console.warn;
  let viewer: ViewerController;
  let wrapper: {unmount: () => void};
  let shown: number;
  let taken: Array<number>;
  /** What the viewer's modal does — each test breaks one step of it. */
  let measure: () => Promise<typeof LANDING | undefined>;
  let show: () => void;

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    reducedWas = reduceMotionOverrideState.enabled;
    reduceMotionOverrideState.enabled = false;
    errorWas = console.error;
    warnWas = console.warn;
    console.error = () => {};
    console.warn = () => {};
    closeConsoleCardZoom();
    shown = 0;
    taken = [];
    measure = async () => LANDING;
    show = () => {};
    const root = document.createElement('dialog');
    const zoom = {
      rootEl: root,
      measureLanding: () => measure(),
      show: () => {
        shown++;
        show();
      },
      close: () => {},
    };
    const proxy = document.createElement('div');
    const port = {
      $nextTick: nextTick,
      surfaces: {at: (name: string) => (name === 'cardZoom' ? zoom : name === 'zoomFlightProxy' ? proxy : undefined)},
    } as unknown as ViewerPort;
    wrapper = mount(defineComponent({
      setup() {
        viewer = createViewerController(port);
        return () => null;
      },
    }));
  });
  afterEach(() => {
    wrapper.unmount();
    releaseZoomMotion();
    closeConsoleCardZoom();
    document.body.classList.remove('con-zoom-open');
    reduceMotionOverrideState.enabled = reducedWas;
    console.error = errorWas;
    console.warn = warnWas;
    setFlowClock(undefined);
  });

  async function settle(): Promise<void> {
    for (let i = 0; i < 12; i++) {
      await Promise.resolve();
    }
    await nextTick();
  }

  /** The single revealed card: taken with A, never closed. */
  function openMandatory(card: CardModel = CARD): void {
    openConsoleCardZoom([card], 0, undefined, undefined,
      {mandatory: true, receive: {owner: consoleSessionScope(), takeLabel: 'Take card', takeAt: (index) => taken.push(index)}});
    viewer.whenConsoleCardZoomCardChanges(card, undefined);
  }

  const shut = () => inputAbsorbSnapshot().active.includes(GATE);
  const boom = () => {
    throw new Error('boom — the step this test breaks');
  };

  it('the MEASURE throws: the card is shown without its flight, and A takes it', async () => {
    measure = async () => boom();
    openMandatory();
    expect(shut(), 'the opening shuts the pad').to.be.true;
    await settle();
    expect(shown, 'the card is what the player asked for').to.eq(1);
    expect(shut(), 'the pad is back').to.be.false;
    clock.advance(400);
    expect(viewer.zoomFlight.value, '…and its chrome with it').to.be.false;
    expect(consoleCardZoom.card?.name).to.eq(CardName.ALGAE);
    viewer.handleZoomIntent(press('confirm'));
    expect(viewer.zoomClosing.value, 'the take is under way').to.be.true;
    clock.advance(2000);
    await settle();
    expect(taken, 'the mandatory card can be taken').to.deep.eq([0]);
  });

  it('SHOW throws with no flight to fly: the viewer closes — never an open-but-empty one', async () => {
    measure = async () => undefined;
    show = boom;
    openMandatory();
    await settle();
    expect(shut()).to.be.false;
    expect(consoleCardZoom.card, 'the module is closed').to.eq(undefined);
    expect(viewer.zoomFlight.value).to.be.false;
    expect(document.body.classList.contains('con-zoom-open')).to.be.false;
  });

  it('SHOW throws at the TOUCHDOWN of the flight: the viewer closes, nothing of it stays', async () => {
    show = boom;
    openMandatory();
    await settle();
    expect(shown, 'the card is still in the air').to.eq(0);
    expect(shut()).to.be.true;
    clock.advance(2000); // the flight's own bound (GSAP does not tick here)
    await settle();
    expect(shown, 'the touchdown').to.eq(1);
    expect(shut()).to.be.false;
    expect(consoleCardZoom.card).to.eq(undefined);
    expect(viewer.zoomOpenProxy.value, 'no proxy left over the screen').to.eq(undefined);
  });

  it('CONTROL — a measure that fails AFTER the viewer was closed and opened again never touches the new one', async () => {
    let fail: (error: Error) => void = () => {};
    measure = () => new Promise((_, reject) => {
      fail = reject;
    });
    openMandatory();
    await settle();
    viewer.onCardZoomClosed();
    measure = () => new Promise(() => {}); // the second opening is still measuring
    openMandatory(OTHER);
    await settle();
    fail(new Error('the first opening\'s measure'));
    await settle();
    expect(shown, 'nobody showed a card for the viewer that is gone').to.eq(0);
    expect(consoleCardZoom.card?.name).to.eq(CardName.BUSHES);
    expect(viewer.zoomOpening.value, 'the second opening goes on').to.be.true;
  });

  it('CONTROL — an opening that works: the card is shown once, at the touchdown, and the pad is back', async () => {
    openMandatory();
    await settle();
    expect(shown).to.eq(0);
    expect(shut()).to.be.true;
    clock.advance(2000);
    await settle();
    expect(shown).to.eq(1);
    expect(shut()).to.be.false;
    expect(viewer.zoomFlight.value).to.be.false;
    expect(dumpFlowTree().filter((row) => row.includes('the viewer')), 'no run of the opening is left standing').to.deep.eq([]);
  });

  it('CONTROL — B in the middle of the flight closes the viewer, and leaves no run behind', async () => {
    openConsoleCardZoom([CARD], 0);
    viewer.whenConsoleCardZoomCardChanges(CARD, undefined);
    await settle();
    expect(shut()).to.be.true;
    viewer.handleZoomIntent(press('back'));
    await settle();
    expect(consoleCardZoom.card).to.eq(undefined);
    expect(shown).to.eq(0);
    expect(shut()).to.be.false;
    expect(dumpFlowTree().filter((row) => row.includes('the viewer'))).to.deep.eq([]);
  });
});
