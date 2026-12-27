import {expect} from 'chai';
import {effectScope, EffectScope, nextTick} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {createParliamentController, ParliamentPort, SITTING_BREATH_MS} from '@/client/console/shell/parliamentController';
import {resetRulingChangeDraw, rulingChangeDrawState} from '@/client/console/parliament/rulingChangeDraw';
import {beginAnimationHold, resetAnimationHoldsForTest} from '@/client/components/presentation/animationHold';
import {beginPanelRewardHold, clearPanelRewardHold, heldStock} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';

/*
 * A BREATH IS SO MUCH QUIET, NOT SO MUCH QUIET IN A ROW (the pilot's game 600329, 2026-12-27: 293 M€ over an applied 301, the plate of the sitting
 * unopened and a wheel over the board). The rows a paid sitting keeps for its walk go after ten seconds in which nothing else played; each
 * short scene of the board began the ten anew, and a table that is never quiet for so long kept the rail behind the game for good.
 */
describe('the breath before the door of a sitting that has paid', () => {
  const owed: ReadonlyArray<ResourceTransferSpec> = [{channel: 'stock', resource: 'megacredits', amount: 8}];
  let clock: ManualFlowClock;
  let scope: EffectScope;
  const pass = async (ms: number): Promise<void> => {
    for (let left = ms; left > 0; left -= 250) {
      clock.advance(250);
      await nextTick();
    }
  };
  beforeEach(async () => {
    clock = createManualClock(1_000);
    setFlowClock(clock);
    beginConsoleSession();
    resetWorkspaceStack();
    resetAnimationHoldsForTest();
    clearPanelRewardHold();
    scope = effectScope(true);
    scope.run(() => createParliamentController({} as unknown as ParliamentPort));
    beginPanelRewardHold(owed);
    rulingChangeDrawState.ratings.push({key: 'spec', card: CardName.EDEN_ALLIANCE, party: 'Unity' as never, specs: owed, reactions: []});
    await nextTick();
  });
  afterEach(() => {
    scope.stop();
    resetRulingChangeDraw();
    resetAnimationHoldsForTest();
    clearPanelRewardHold();
    endConsoleSession('the spec is over');
    setFlowClock(undefined);
  });

  it('the rows go after ten seconds of quiet, whatever short scenes stood between them', async () => {
    for (let i = 0; i < 3; i++) {
      await pass(3_000);
      expect(heldStock('megacredits'), `${(i + 1) * 3} s of quiet`).to.eq(8);
      const scene = beginAnimationHold('a scene of the board');
      await pass(1_500);
      scene.release();
      await nextTick();
    }
    await pass(SITTING_BREATH_MS - 9_000 + 500);
    expect(heldStock('megacredits')).to.eq(0);
  });

  it('the next sitting has a breath of its own', async () => {
    await pass(8_000);
    resetRulingChangeDraw();
    await nextTick();
    expect(heldStock('megacredits'), 'told, or let go: nothing is owed').to.eq(0);
    beginPanelRewardHold(owed);
    rulingChangeDrawState.ratings.push({key: 'next', card: CardName.EDEN_ALLIANCE, party: 'Unity' as never, specs: owed, reactions: []});
    await nextTick();
    await pass(8_000);
    expect(heldStock('megacredits')).to.eq(8);
    await pass(2_500);
    expect(heldStock('megacredits')).to.eq(0);
  });
});
