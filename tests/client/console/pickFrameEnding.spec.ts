import {expect} from 'chai';
import {
  collapseWorkspaceStack, enterWorkspace, NewWorkspaceFrame, pushWorkspaceFrame, resetWorkspaceStack, restoreWorkspaceStack, workspaceStackState,
} from '@/client/console/consoleWorkspaceStack';
import {enterConsoleRepeatPick, resetConsoleRepeatPick} from '@/client/console/consoleRepeatPick';
import {enterDeltaRewardPick, resetDeltaRewardPick} from '@/client/console/hydroFlow/deltaRewardEntry';
import {beginBlockadeExecution, enterDeltaBlockadePick, resetBlockadeExecution, resetDeltaBlockadePick} from '@/client/console/hydroFlow/deltaBlockadeEntry';
import {enterDeltaEspionagePick, resetDeltaEspionagePick} from '@/client/console/hydroFlow/deltaEspionageEntry';

/*
 * A PICK THAT IS OVER TAKES ITS OWN FRAME, WHOEVER STANDS ON IT (the pilot's game 600426, 2026-12-27). «Repeat an action» stood over the
 * Hydronetwork's track, the repeated action had asked for a card, and the hand was open on it when the question moved on. The pick was let go
 * and its frame was not: it popped only from the top of the stack. An empty page owned the pad for eight seconds, until the arbiter
 * folded it; the three picks that borrow the track as an instrument had the same word for word.
 */
describe('a pick that is over takes its own frame', () => {
  const kinds = (): Array<string> => workspaceStackState.frames.map((frame) => frame.kind);
  const hand = {kind: 'hand', subject: '', stage: '', phase: 'browse', serves: [], anchor: {type: 'always'}} as unknown as NewWorkspaceFrame;
  const PICKS: ReadonlyArray<{name: string, enter: () => void, over: () => void}> = [
    {name: 'repeat an action', enter: () => enterConsoleRepeatPick({source: {kicker: ''}, candidates: [], disabled: []} as never, () => {}), over: resetConsoleRepeatPick},
    {name: 'a stage\'s reward', enter: () => enterDeltaRewardPick({} as never, () => {}), over: resetDeltaRewardPick},
    {name: 'a blockade\'s target', enter: () => enterDeltaBlockadePick({} as never, () => {}), over: resetDeltaBlockadePick},
    {name: 'a blockade\'s deployment', enter: () => beginBlockadeExecution('red', 'Hydro Blockade' as never), over: resetBlockadeExecution},
    {name: 'an espionage\'s target', enter: () => enterDeltaEspionagePick({} as never, () => {}), over: resetDeltaEspionagePick},
  ];
  beforeEach(() => resetWorkspaceStack());
  afterEach(() => {
    PICKS.forEach((pick) => pick.over());
    resetWorkspaceStack();
  });

  for (const {name, enter, over} of PICKS) {
    // (The deployment opens the track itself; under it stands the flow that sent it.)
    const outer = name === 'a blockade\'s deployment' ? 'card-actions' : 'hydro';
    it(`${name}: with the hand open on it — both go, the flow under them stays`, () => {
      enterWorkspace(outer);
      const under = kinds();
      enter();
      pushWorkspaceFrame(hand);
      over();
      expect(kinds()).to.deep.equal(under);
    });

    it(`${name}: set aside with its flow — it does not come back with it`, () => {
      enterWorkspace(outer);
      const under = kinds();
      enter();
      collapseWorkspaceStack();
      over();
      restoreWorkspaceStack();
      expect(kinds()).to.deep.equal(under);
    });

    it(`${name}: its frame gone already — the ending takes nobody else's`, () => {
      enterWorkspace(outer);
      const under = kinds();
      enter();
      workspaceStackState.frames.splice(under.length);
      over();
      expect(kinds()).to.deep.equal(under);
    });
  }
});
