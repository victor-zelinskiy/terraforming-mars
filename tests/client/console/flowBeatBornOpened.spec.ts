/*
 * A FLOW BEAT BORN OPENED TAKES ITS LOAN WHERE IT BECOMES THE CURRENT BEAT (FREEZE ZERO · #200 — `consoleMandatoryGate`
 * § THE ACKNOWLEDGEMENT OF A FLOW's BEAT IS A LOAN).
 *
 * The sitting's «К драфту» acknowledges the draft's beat in the flush that ends the sitting, and the screen may owe the
 * draft its entry (`handoffPendingEntries`). Which of the shell's rows a single view wakes first is NOT a contract of
 * Vue's reactivity (ROADMAP §3.5): when the sitting's row runs first, the draft's beat becomes the current one ALREADY
 * acknowledged — the gate never opens for it, so the opening's take never sees it — and only the beat's identity row
 * (`whenMandatoryBeatKeyChanges`) is there to lend it to the owed entry. (The bottle's «К драфту» happened to wake the
 * gate first: the replay's ROAD 4 pins the property, this pins the row.)
 */
import {expect} from 'chai';
import {effectScope, EffectScope, reactive} from 'vue';
import {createMandatoryController, MandatoryPort} from '@/client/console/shell/mandatoryController';
import {acknowledgeMandatoryBeat, isMandatoryBeatHeld, mandatoryGateState, registerFlowBeatHolder, resetMandatoryGate} from '@/client/console/consoleMandatoryGate';
import {resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {Phase} from '@/common/Phase';
import {PlayerViewModel} from '@/common/models/PlayerModel';

describe('a flow beat BORN OPENED takes its loan where it becomes the current beat (#200)', () => {
  let es: EffectScope;
  /** The seat's view: the sitting's generation over, the next one's draft not begun yet. */
  const view = reactive({
    game: {generation: 1, phase: Phase.ACTION as Phase, parliament: undefined},
    thisPlayer: {color: 'red', needsToResearch: false},
    waitingFor: undefined,
  });
  let entryOwed = false;

  function controller() {
    const port = {
      get playerView() {
        return view as unknown as PlayerViewModel;
      },
      viewerForcedReaction: false,
      finaleCollapsed: false,
      finaleSessionEngaged: false,
      ledgerDiscardStepOwed: false,
      startDiscardStepOwed: false,
      parliamentStandsAsRoot: false,
      shellTask: undefined,
      hostTask: undefined,
    } as unknown as MandatoryPort;
    return es.run(() => createMandatoryController(port))!;
  }

  beforeEach(() => {
    es = effectScope();
    resetMandatoryGate();
    resetWorkspaceStack();
    view.game.generation = 1;
    view.game.phase = Phase.ACTION;
    entryOwed = false;
    // The shell's word: the draft's entry owed to the screen hand-over (no draft frame stands yet).
    registerFlowBeatHolder((workspace) => workspace === 'draft' && entryOwed);
  });
  afterEach(() => {
    es.stop();
    registerFlowBeatHolder(undefined);
    resetMandatoryGate();
    resetWorkspaceStack();
  });

  it('«К драфту» acknowledged before the draft\'s beat is current, its entry owed: the identity row lends it — the owed entry holds it', () => {
    const shell = controller();
    expect(shell.mandatoryBeat.value, 'no beat yet').to.equal(undefined);
    shell.whenMandatoryBeatKeyChanges('');
    // The sitting's door: the next flow's beat acknowledged, its entry owed — before the view makes it the current beat.
    acknowledgeMandatoryBeat('draft:gen2');
    entryOwed = true;
    view.game.generation = 2;
    view.game.phase = Phase.DRAFTING;
    expect(shell.mandatoryBeat.value?.key, 'the draft\'s beat is the current one').to.equal('draft:gen2');
    expect(shell.mandatoryGateHeld.value, 'born opened — the gate never held it').to.equal(false);
    shell.whenMandatoryBeatKeyChanges('draft:gen2');
    expect(mandatoryGateState.loanKey, 'lent where it became the current beat').to.equal('draft:gen2');
    // …so the owed entry dying without a frame brings its plate back, never a latch over nothing.
    entryOwed = false;
    expect(isMandatoryBeatHeld(shell.mandatoryBeat.value), 'the loan is returned — the plate is the way back').to.equal(true);
  });
});
