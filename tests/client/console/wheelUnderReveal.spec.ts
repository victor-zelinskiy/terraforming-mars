import {expect} from 'chai';
import {createApp, effectScope, EffectScope, nextTick, reactive} from 'vue';
import {consoleState} from '@/client/console/consoleRouter';
import {createRevealController, RevealController, RevealPort} from '@/client/console/shell/revealController';
import {createWheelController, WheelController, WheelPort} from '@/client/console/shell/wheelController';

/**
 * A CARD OWED TO THE PLAYER RISES OVER NO WHEEL (the tour of the screens at 4K, 2026-12-25): the first batch was flying into the
 * hand, the player opened the quick wheel, and the next batch rose over it — «Получена карта» with the wheel's tiles left and
 * right of the card and «ПАРЛАМЕНТ» under the card's own name.
 */
describe('the quick wheel gives way to a reveal', () => {
  let scope: EffectScope;
  let reveal: RevealController;
  let wheel: WheelController;

  beforeEach(() => {
    consoleState.quick = undefined;
    scope = effectScope();
    scope.run(() => {
      reveal = createRevealController(reactive({}) as unknown as RevealPort);
      wheel = createWheelController(reactive({}) as unknown as WheelPort);
    });
  });
  afterEach(() => {
    scope.stop();
    consoleState.quick = undefined;
  });

  for (const id of ['actions', 'basics'] as const) {
    it(`the batch that takes the screen closes the open «${id}» wheel, and its input state is a fresh wheel's`, async () => {
      consoleState.quick = id;
      await nextTick();
      reveal.whenPresentedDrawnRevealIdChanges(7001);
      expect(consoleState.quick, 'in the reaction itself — before anything is painted').to.eq(undefined);
      wheel.whenConsoleStateQuickChanges();
      expect(wheel.wheelInput.value).to.deep.eq(createWheelController(reactive({}) as unknown as WheelPort).wheelInput.value);
    });
  }

  /*
   * …AND SO DOES A QUESTION THAT RISES BY ITSELF: a rival's tile beside a hazard asked the player for a production while their wheel was
   * open, and the wheel stood under the question for three screens (a whole game, 2026-12-25 — `surfaces/over-wheel/production-loss`).
   */
  it('a question that takes the screen on its own closes the open wheel; one that leaves it closes nothing', async () => {
    const port = reactive({standalonePromptSurfaceStands: false});
    const app = createApp({setup: () => {
      createWheelController(port as unknown as WheelPort);
      return () => null;
    }});
    app.mount(document.createElement('div'));
    try {
      consoleState.quick = 'actions';
      await nextTick();
      expect(consoleState.quick, 'nothing rose').to.eq('actions');
      port.standalonePromptSurfaceStands = true;
      await nextTick();
      expect(consoleState.quick, 'the question rose').to.eq(undefined);
      consoleState.quick = 'basics';
      port.standalonePromptSurfaceStands = false;
      await nextTick();
      expect(consoleState.quick, 'the wheel opened as the answer goes is the player\'s').to.eq('basics');
    } finally {
      app.unmount();
    }
  });

  it('the batch that leaves the screen closes nothing: the wheel opened after it is the player\'s', () => {
    consoleState.quick = 'actions';
    reveal.whenPresentedDrawnRevealIdChanges(undefined);
    expect(consoleState.quick).to.eq('actions');
  });
});
