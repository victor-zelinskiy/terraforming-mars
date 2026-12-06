import {expect} from 'chai';
import {effectScope, EffectScope} from 'vue';
import {enterWorkspace, resetWorkspaceStack, setWorkspaceFramePhase} from '@/client/console/consoleWorkspaceStack';
import {createPadRouterController, PadRouterPort} from '@/client/console/shell/padRouterController';
import {colonyTradeState, resetColonyTrade} from '@/client/console/colonyTrade/consoleColonyTrade';
import {ColonyName} from '@/common/colonies/ColonyName';
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';

/*
 * #296 — THE PAD'S B ON THE COLONY FOCUS STAGE, PAST THE COMMIT (the autopilot's browser game 204022). The trade with
 * Triton concluded on the stage, the server asked a distribution ahead of the trade's track reset, and «Свернуть» on the
 * distribution set the QUESTION aside and left the committed colonies frame on stage. Every press then went to the
 * stage, which absorbs while its trade is active — though the trade's own lock calls `awaiting` free input: seven B's
 * taken for nothing, until a net concluded the trade. The section's own rule — B past the commit over a live resolution
 * parks the stack — never ran while the stage held the pad. Through the real pad router here.
 */
describe('the pad\'s B on the colony focus stage past the commit parks the stack (#296)', () => {
  let es: EffectScope;
  let collapses = 0;
  const handed: Array<GamepadIntent> = [];
  const back: GamepadIntent = {kind: 'press', button: 'back'};

  function pad() {
    return es.run(() => createPadRouterController({
      colonyFocusOpen: true,
      colonyResolutionLive: true,
      stagedBackOwedNow: () => false,
      collapseWorkspace: () => {
        collapses++;
      },
      surfaces: {at: () => ({handleFocusIntent: (intent: GamepadIntent) => handed.push(intent)})},
    } as unknown as PadRouterPort))!;
  }

  beforeEach(() => {
    resetWorkspaceStack();
    resetColonyTrade();
    es = effectScope();
    collapses = 0;
    handed.splice(0);
    enterWorkspace('colonies');
    setWorkspaceFramePhase('colonies', 'committed');
  });

  afterEach(() => {
    es.stop();
    resetColonyTrade();
    resetWorkspaceStack();
  });

  it('the trade AWAITS its reset (free input by its own lock): B parks the stack, the stage never takes it', () => {
    Object.assign(colonyTradeState, {active: true, colonyName: ColonyName.TRITON, phase: 'awaiting'});
    pad().handleIntent(back);
    expect({collapses, handed: handed.length}).to.deep.equal({collapses: 1, handed: 0});
  });

  it('…the trade\'s chips in the air own the moment: B is absorbed — the pad\'s own trade gate takes it first (the `none` verb)', () => {
    Object.assign(colonyTradeState, {active: true, colonyName: ColonyName.TRITON, phase: 'chips'});
    pad().handleIntent(back);
    expect({collapses, handed: handed.length}).to.deep.equal({collapses: 0, handed: 0});
  });

  it('…and before the commit the stage\'s own B folds one level (the stage takes it)', () => {
    setWorkspaceFramePhase('colonies', 'configure');
    pad().handleIntent(back);
    expect({collapses, handed: handed.length}).to.deep.equal({collapses: 0, handed: 1});
  });
});
