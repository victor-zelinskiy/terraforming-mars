import {expect} from 'chai';
import {effectScope, EffectScope, nextTick, reactive} from 'vue';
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

  it('the batch that leaves the screen closes nothing: the wheel opened after it is the player\'s', () => {
    consoleState.quick = 'actions';
    reveal.whenPresentedDrawnRevealIdChanges(undefined);
    expect(consoleState.quick).to.eq('actions');
  });
});
