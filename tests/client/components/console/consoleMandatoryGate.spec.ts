import {expect} from 'chai';
import {
  announceIsBlind,
  MANDATORY_BEACON_DWELL_MS,
  MANDATORY_FORM_BOUND_MS,
  isInterruptiveMandatoryTask,
  isResolutionAsk,
  mandatoryBeatFor,
  isMandatoryBeatHeld,
  isMandatoryBeatPresented,
  acknowledgeMandatoryBeat,
  markMandatoryBeatPresented,
  noteMandatoryBeatIdentity,
  forceMandatoryBeacon,
  isMandatoryBeaconForced,
  resetMandatoryGate,
  setMandatoryGateHeld,
  isMandatoryGateHeld,
  heldFlowWorkspaceOf,
  flowBeatServedInPlace,
  heldBeatServedInPlace,
  FLOW_BEAT_WORKSPACE,
  MandatoryFlowBeat,
} from '@/client/console/consoleMandatoryGate';
import {ConsoleTask} from '@/client/console/consoleTaskRouter';

describe('consoleMandatoryGate (the mandatory announcement gate)', () => {
  // `held` is a shell-owned mirror that resetMandatoryGate deliberately does NOT
  // touch — clear it here for test isolation (the shell does this on unmount).
  beforeEach(() => {
    resetMandatoryGate();
    setMandatoryGateHeld(false);
  });
  afterEach(() => {
    resetMandatoryGate();
    setMandatoryGateHeld(false);
  });

  describe('isInterruptiveMandatoryTask (Option A scope)', () => {
    it('corp first action + forced hand pick are ALWAYS interruptive', () => {
      expect(isInterruptiveMandatoryTask({kind: 'corpFirstAction'}, false)).to.be.true;
      expect(isInterruptiveMandatoryTask({kind: 'handSelect'}, false)).to.be.true;
    });

    it('a colony-bonus DELIVERY is always interruptive (it is never our own doing)', () => {
      // It only ever arises from SOMEBODY ELSE's trade — the trader's own cube
      // resolves inline with no prompt at all — so the announcement is the
      // door whatever the viewer's status happens to say.
      expect(isInterruptiveMandatoryTask({kind: 'colonyBonus'}, true)).to.be.true;
      expect(isInterruptiveMandatoryTask({kind: 'colonyBonus'}, false)).to.be.true;
      // A MARSBOT ATTACK is raised during the BOT's turn on a player who did
      // not ask for it — interruptive whatever the viewer's own status says,
      // so it is ANNOUNCED and never opened over whatever they were doing.
      expect(isInterruptiveMandatoryTask({kind: 'botAttack'}, true)).to.be.true;
      expect(isInterruptiveMandatoryTask({kind: 'botAttack'}, false)).to.be.true;
    });

    it('triggered sub-prompts are gated ONLY off the viewer\'s own turn', () => {
      const player: ConsoleTask = {kind: 'player'};
      expect(isInterruptiveMandatoryTask(player, true)).to.be.true; // forced reaction
      expect(isInterruptiveMandatoryTask(player, false)).to.be.false; // own turn continuation
      // A spread of host sub-prompt kinds behaves the same.
      for (const kind of ['choice', 'amount', 'resource', 'distribute', 'payment', 'colony', 'composite'] as const) {
        expect(isInterruptiveMandatoryTask({kind} as ConsoleTask, true), kind).to.be.true;
        expect(isInterruptiveMandatoryTask({kind} as ConsoleTask, false), kind).to.be.false;
      }
    });

    it('an ENACTED RESOLUTION\'s ask is ALWAYS interruptive, whatever its widget (Turmoil Redux)', () => {
      // The payout pick and the winner's ocean — neither a continuation of the
      // player's own turn: the plate announces them, A opens the choice.
      expect(isInterruptiveMandatoryTask({kind: 'cardSelect', mode: 'target'}, false, true)).to.be.true;
      expect(isInterruptiveMandatoryTask({kind: 'space'}, false, true)).to.be.true;
      for (const kind of ['choice', 'player', 'amount', 'resource', 'payment', 'colony', 'composite'] as const) {
        expect(isInterruptiveMandatoryTask({kind} as ConsoleTask, false, true), kind).to.be.true;
      }
      // The same widgets WITHOUT a resolution source keep their old scope.
      expect(isInterruptiveMandatoryTask({kind: 'space'}, false, false)).to.be.false;
      expect(isInterruptiveMandatoryTask({kind: 'cardSelect', mode: 'target'}, false)).to.be.false;
      // A resolution source never gates what is not a decision.
      expect(isInterruptiveMandatoryTask({kind: 'actionMenu'}, false, true)).to.be.false;
      expect(isInterruptiveMandatoryTask({kind: 'unknown', inputType: 'mystery'}, false, true)).to.be.false;
    });

    /* INSIDE A LIVE SITTING (Э3) the same asks are STEPS of the Parliament's
     * flow: the political phase was announced ONCE (the `parliament-phase` flow
     * beat, keyed on the generation), and its pick / take / tile arrive inside
     * the open workspace — a task beat here would raise a SECOND plate over the
     * sitting the player is standing in. */
    it('inside a live SITTING a resolution ask forms NO beat of its own — the flow beat covers it (one announce per phase)', () => {
      const sitting: MandatoryFlowBeat = {key: 'parliament:gen2', taskKind: 'parliamentPhase', flow: 'parliament-phase'};
      const pick = mandatoryBeatFor({task: {kind: 'cardSelect', mode: 'target'}, taskKey: 'card|pick', forcedReaction: false, resolutionPrompt: true, flows: [sitting]});
      expect(pick).to.deep.eq(sitting);
      const ocean = mandatoryBeatFor({task: {kind: 'space'}, taskKey: 'space|ocean', forcedReaction: false, resolutionPrompt: true, flows: [sitting]});
      expect(ocean).to.deep.eq(sitting);
      // The confirmation itself is not an interruptive TASK — the flow beat is what represents it.
      expect(mandatoryBeatFor({task: {kind: 'parliamentPhase', stage: 'close'}, taskKey: 'option|close', forcedReaction: false, flows: [sitting]})).to.deep.eq(sitting);
      // …acknowledged once at the open, the SAME key stays acknowledged through every ask of the phase.
      acknowledgeMandatoryBeat(sitting.key);
      expect(isMandatoryBeatHeld(pick)).to.be.false;
      expect(isMandatoryBeatHeld(ocean)).to.be.false;
      // An interruptive task that is NOT the resolution's (a foreign discard) still outranks the flow.
      const discard = mandatoryBeatFor({task: {kind: 'handSelect'}, taskKey: 'card|discard', forcedReaction: false, flows: [sitting]});
      expect(discard?.key).to.eq('task:card|discard');
      // …and without the sitting's flow beat (no live phase) a resolution ask keeps its own beat.
      expect(mandatoryBeatFor({task: {kind: 'cardSelect', mode: 'target'}, taskKey: 'card|pick', forcedReaction: false, resolutionPrompt: true, flows: []})?.key).to.eq('task:card|pick');
    });

    it('a resolution ask is its OWN beat per prompt — the pick, then the ocean, each announced', () => {
      const pick = mandatoryBeatFor({task: {kind: 'cardSelect', mode: 'target'}, taskKey: 'card|pick', forcedReaction: false, resolutionPrompt: true});
      expect(pick).to.deep.eq({key: 'task:card|pick', taskKind: 'cardSelect'});
      acknowledgeMandatoryBeat(pick!.key);
      expect(isMandatoryBeatHeld(pick)).to.be.false;
      // The answer brings the next ask: a fresh key, held again until its own A.
      const ocean = mandatoryBeatFor({task: {kind: 'space'}, taskKey: 'space|ocean', forcedReaction: false, resolutionPrompt: true});
      noteMandatoryBeatIdentity(ocean?.key);
      expect(ocean).to.deep.eq({key: 'task:space|ocean', taskKind: 'space'});
      expect(isMandatoryBeatHeld(ocean)).to.be.true;
    });

    it('the player\'s OWN turn surfaces are NEVER gated', () => {
      for (const kind of ['actionMenu', 'space', 'draftWait', 'initialDraft', 'awardFunding', 'aresGlobal'] as const) {
        expect(isInterruptiveMandatoryTask({kind} as ConsoleTask, true), kind).to.be.false;
      }
      expect(isInterruptiveMandatoryTask({kind: 'cardSelect', mode: 'draft'}, true)).to.be.false;
      expect(isInterruptiveMandatoryTask(undefined, true)).to.be.false;
    });
  });

  describe('mandatoryBeatFor — decision-beat derivation', () => {
    it('a drawn-cards reveal is NEVER a beat — only the discard decision is (Pluto)', () => {
      // Pluto: the reveal + the discard arrive together, but the reveal flows
      // straight through its draw cinematic. The DISCARD (a distinct surface,
      // reached after the reveal settles) is the only gated beat.
      const beat = mandatoryBeatFor({
        task: {kind: 'handSelect'},
        taskKey: 'card|Select a card to discard',
        forcedReaction: false,
      });
      expect(beat).to.deep.eq({key: 'task:card|Select a card to discard', taskKind: 'handSelect'});
    });

    it('is undefined for a non-interruptive task (own turn)', () => {
      expect(mandatoryBeatFor({
        task: {kind: 'player'},
        taskKey: 'player|Select player',
        forcedReaction: false,
      })).to.eq(undefined);
    });

    it('a FLOW beat presents when no task beat outranks it (deterministic order)', () => {
      const draft: MandatoryFlowBeat = {key: 'draft:gen3', taskKind: 'cardSelect', flow: 'draft'};
      // The draft prompt itself is not an interruptive TASK (cardSelect on the
      // player's own simultaneous phase) — the FLOW beat is what represents it.
      expect(mandatoryBeatFor({
        task: {kind: 'cardSelect', mode: 'draft'},
        taskKey: 'card|Select a card to keep',
        forcedReaction: false,
        flows: [draft],
      })).to.deep.eq({key: 'draft:gen3', taskKind: 'cardSelect', flow: 'draft'});
      // A task beat (the server's immediate demand) ALWAYS outranks a flow.
      const beat = mandatoryBeatFor({
        task: {kind: 'handSelect'},
        taskKey: 'card|Discard a card',
        forcedReaction: false,
        flows: [draft],
      });
      expect(beat?.key).to.eq('task:card|Discard a card');
      expect(beat?.flow).to.eq(undefined);
      // Among flows, the array order decides — the FIRST is the one presented
      // (one plate at a time, never a visual stack).
      const second: MandatoryFlowBeat = {key: 'other:1', taskKind: 'cardSelect', flow: 'draft'};
      expect(mandatoryBeatFor({
        task: undefined, taskKey: '', forcedReaction: false,
        flows: [draft, second],
      })?.key).to.eq('draft:gen3');
    });
  });

  describe('held / acknowledge lifecycle', () => {
    it('a beat is held until its exact key is acknowledged', () => {
      const first = {key: 'task:or|corp', taskKind: 'corpFirstAction'} as const;
      const discard = {key: 'task:card|discard', taskKind: 'handSelect'} as const;
      expect(isMandatoryBeatHeld(first)).to.be.true;
      acknowledgeMandatoryBeat(first.key);
      expect(isMandatoryBeatHeld(first)).to.be.false; // opened
      // The NEXT beat (the discard) is a different key → still held.
      expect(isMandatoryBeatHeld(discard)).to.be.true;
      acknowledgeMandatoryBeat(discard.key);
      expect(isMandatoryBeatHeld(discard)).to.be.false;
      expect(isMandatoryBeatHeld(undefined)).to.be.false;
    });

    it('reset clears the acknowledgment', () => {
      acknowledgeMandatoryBeat('task:or|corp');
      resetMandatoryGate();
      expect(isMandatoryBeatHeld({key: 'task:or|corp', taskKind: 'corpFirstAction'})).to.be.true;
    });

    // Regression: resetMandatoryGate() (called in the shell's mounted() AFTER the
    // immediate mirror watcher already set `held`) must NOT clobber the `held`
    // mirror — else it desyncs (watcher won't re-fire on an unchanged computed)
    // and the leak detector false-positives a held corp-first-action as stranded
    // the moment the player leaves the board home.
    it('reset does NOT clear the held mirror (owned by the shell watcher)', () => {
      setMandatoryGateHeld(true);
      resetMandatoryGate();
      expect(isMandatoryGateHeld(), 'the held mirror survives a gate reset').to.be.true;
    });
  });

  describe('the presented latch (the asymmetric first-presentation boundary)', () => {
    const draft = {key: 'draft:gen2', taskKind: 'cardSelect', flow: 'draft'} as const;
    const discard = {key: 'task:card|discard', taskKind: 'handSelect'} as const;

    it('a beat starts un-presented; marking it latches by exact key', () => {
      expect(isMandatoryBeatPresented(draft)).to.be.false;
      markMandatoryBeatPresented(draft.key);
      expect(isMandatoryBeatPresented(draft)).to.be.true;
      // Marking is idempotent — equivalent server updates re-derive the same
      // key and change nothing (no plate re-mount, no replayed entrance).
      markMandatoryBeatPresented(draft.key);
      expect(isMandatoryBeatPresented(draft)).to.be.true;
      // A DIFFERENT beat is its own presentation cycle.
      expect(isMandatoryBeatPresented(discard)).to.be.false;
      expect(isMandatoryBeatPresented(undefined)).to.be.false;
    });

    it('reset clears the presented latch', () => {
      markMandatoryBeatPresented(draft.key);
      resetMandatoryGate();
      expect(isMandatoryBeatPresented(draft)).to.be.false;
    });
  });

  describe('a flow\'s plate opens ONE workspace — and while it stands, every road into that workspace is its door', () => {
    // (FREEZE ZERO, the monkey's first class: the Parliament opened from the wheel BESIDE a held sitting plate.)
    const sitting = {key: 'parliament:gen3', taskKind: 'parliamentPhase', flow: 'parliament-phase'} as const;
    const draft = {key: 'draft:gen3', taskKind: 'cardSelect', flow: 'draft'} as const;

    it('a HELD flow beat names the workspace its plate opens', () => {
      expect(heldFlowWorkspaceOf(sitting)).to.eq('parliament');
      expect(heldFlowWorkspaceOf(draft)).to.eq('draft');
      expect(Object.keys(FLOW_BEAT_WORKSPACE).sort(), 'every flow kind has its workspace').to.deep.eq(['draft', 'parliament-phase']);
    });

    it('…an OPENED one names none: the plate is answered, the workspace is the player\'s again', () => {
      acknowledgeMandatoryBeat(sitting.key);
      expect(heldFlowWorkspaceOf(sitting)).to.eq(undefined);
      // The same generation's beat arising again (a rollback) is a NEW pending action — held again.
      noteMandatoryBeatIdentity(undefined);
      expect(heldFlowWorkspaceOf(sitting)).to.eq('parliament');
    });

    it('a TASK beat is never a flow\'s: its plate keeps its own A (an interruptive ask over a frame that is leaving)', () => {
      expect(heldFlowWorkspaceOf({key: 'task:card|x', taskKind: 'handSelect'})).to.eq(undefined);
      expect(heldFlowWorkspaceOf(undefined)).to.eq(undefined);
    });

    /*
     * A FLOW'S BEAT BORN INSIDE ITS OWN WORKSPACE (the box, 2026-11-18 - a game of the owner's, generations 1 and 3:
     * the Parliament opened from the wheel a moment before the political phase began; the plate had nothing to open and
     * nowhere to show, and the wait graph's door acknowledged it seconds later - plate, surface, question, plate).
     * Acknowledged at that edge, by construction.
     */
    it('a held flow beat whose workspace ALREADY STANDS on stage is served in place - its key is the edge the shell acknowledges', () => {
      const onStage = (standing: string) => (workspace: string) => workspace === standing;
      expect(flowBeatServedInPlace(sitting, onStage('parliament')), 'the player stands in the Parliament: nothing to open').to.eq(sitting.key);
      expect(flowBeatServedInPlace(sitting, onStage('hand')), 'another workspace: the plate keeps its door').to.eq(undefined);
      expect(flowBeatServedInPlace(sitting, () => false), 'the board (or a parked Parliament): the plate is how they return').to.eq(undefined);
      expect(flowBeatServedInPlace(draft, onStage('draft'))).to.eq(draft.key);
      // Once acknowledged it is no beat to serve: the edge does not fire again.
      acknowledgeMandatoryBeat(sitting.key);
      expect(flowBeatServedInPlace(sitting, onStage('parliament'))).to.eq(undefined);
      // A TASK beat over a frame that stands keeps its plate - only a flow's beat is served in place.
      expect(flowBeatServedInPlace({key: 'task:card|x', taskKind: 'handSelect'}, () => true)).to.eq(undefined);
      expect(flowBeatServedInPlace(undefined, () => true)).to.eq(undefined);
    });

    /*
     * …AND A HELD BEAT — A TASK's TOO — WHOSE QUESTION's OWN HOME STANDS ON STAGE (issue #216 — the box's game 5022: the
     * plate of a free colony stood on the board, the player took «Колонии» from the wheel, and the plate waited for the
     * workspace to leave, the workspace for the question, the question for the plate, four seconds, until the wait
     * graph's door acknowledged the TASK beat by this very rule — the edge had read it for FLOW beats only, #192).
     * ONE predicate for the edge and the door.
     */
    it('a held beat, a task\'s or a flow\'s, whose question\'s own home stands on stage is served in place at the edge (#216, #192)', () => {
      const colony = {key: 'task:colony|Select colony', taskKind: 'colony'} as const;
      expect(heldBeatServedInPlace(colony, true), 'the free colony\'s plate, the player standing in «Колонии»').to.eq(colony.key);
      expect(heldBeatServedInPlace(sitting, true), 'the sitting\'s winner\'s colony (#192)').to.eq(sitting.key);
      expect(heldBeatServedInPlace(colony, false), 'the home not on stage (the board, a parked workspace): the plate keeps its door').to.eq(undefined);
      expect(heldBeatServedInPlace(undefined, true), 'no beat').to.eq(undefined);
      // Once acknowledged it is no beat to serve: the edge does not fire again.
      acknowledgeMandatoryBeat(colony.key);
      expect(heldBeatServedInPlace(colony, true)).to.eq(undefined);
    });
  });

  describe('noteMandatoryBeatIdentity — latches die with their beat', () => {
    const draft = {key: 'draft:gen2', taskKind: 'cardSelect', flow: 'draft'} as const;

    it('a completed/invalidated beat retires both latches', () => {
      markMandatoryBeatPresented(draft.key);
      acknowledgeMandatoryBeat(draft.key);
      // The flow ended (or stopped being relevant): no current beat.
      noteMandatoryBeatIdentity(undefined);
      // The SAME key arising again later (an admin rollback replaying the same
      // generation) is a NEW pending action: held again, un-presented again —
      // never silently pre-acknowledged into a surface nobody opens.
      expect(isMandatoryBeatHeld(draft)).to.be.true;
      expect(isMandatoryBeatPresented(draft)).to.be.false;
    });

    it('a SUPERSEDING beat retires the old latches, not its own', () => {
      markMandatoryBeatPresented(draft.key);
      acknowledgeMandatoryBeat(draft.key);
      noteMandatoryBeatIdentity('task:card|discard');
      expect(isMandatoryBeatHeld({key: 'task:card|discard', taskKind: 'handSelect'})).to.be.true;
      // …and the new beat's own latches, once set, survive its own note.
      markMandatoryBeatPresented('task:card|discard');
      noteMandatoryBeatIdentity('task:card|discard');
      expect(isMandatoryBeatPresented({key: 'task:card|discard', taskKind: 'handSelect'})).to.be.true;
    });

    it('the current beat\'s latches are never touched', () => {
      markMandatoryBeatPresented(draft.key);
      noteMandatoryBeatIdentity(draft.key);
      expect(isMandatoryBeatPresented(draft)).to.be.true;
    });

    it('the DIRECTOR\'S BEACON (a blind announce) lights the reminder only — it opens nothing and dies with its beat', () => {
      const decision = {key: 'task:or|npc', taskKind: 'choice'} as const;
      markMandatoryBeatPresented(decision.key);
      forceMandatoryBeacon(decision.key);
      expect(isMandatoryBeaconForced(decision)).to.be.true;
      expect(isMandatoryBeatHeld(decision), 'still held: the player opens it, never the director').to.be.true;
      noteMandatoryBeatIdentity(decision.key);
      expect(isMandatoryBeaconForced(decision), 'as durable as its beat').to.be.true;
      noteMandatoryBeatIdentity(undefined);
      expect(isMandatoryBeaconForced(decision), 'gone with the answered beat').to.be.false;
      forceMandatoryBeacon(decision.key);
      resetMandatoryGate();
      expect(isMandatoryBeaconForced(decision)).to.be.false;
    });
  });
});

describe('consoleMandatoryGate — an enacted resolution\'s ASK vs the law\'s own ACTION (Turmoil Redux)', () => {
  const LAW = 'RDX_UNITY_TRADE_INDUSTRIES';
  const sourced = (over: Record<string, unknown>) => ({
    type: 'payment', title: 'x', buttonLabel: '', amount: 8, paymentOptions: {},
    choiceContext: {source: {kind: 'resolution', resolution: LAW}, mode: 'effect-choice'}, ...over,
  } as never);

  it('the sitting\'s ask (a resolution-sourced prompt) is announced; the law\'s own ACTION — the bill of a paid action — never is', () => {
    expect(isResolutionAsk(sourced({})), 'the sitting\'s ask').to.be.true;
    expect(isResolutionAsk(sourced({resolutionActionPrompt: {resolution: LAW, party: 'unity', stage: 'pay', usesLeft: 1, usesPerGeneration: 1}})),
      'the bill of the law\'s action is the player\'s own move').to.be.false;
    expect(isResolutionAsk(sourced({resolutionActionPrompt: {resolution: LAW, party: 'unity', stage: 'choose', usesLeft: 1, usesPerGeneration: 1}})),
      'so is its pick').to.be.false;
    expect(isResolutionAsk({type: 'payment', title: 'x', buttonLabel: '', amount: 8, paymentOptions: {}} as never), 'a plain payment').to.be.false;
    expect(isResolutionAsk(undefined)).to.be.false;
  });
});

/*
 * IS A PRESENTED ANNOUNCE BLIND? (FREEZE ZERO — the monkey's second seed, `fz1 · two-player-finale-trigger`,
 * reproduced in a real browser, cut down by the shrink to «→ · X · B · LT».) The plate covered twice inside the
 * beacon's dwell — «Разыграно» for 0.8 s, B, then the LT wheel — with 0.6 s of plate between that no 1 Hz look fell
 * into: the screen shadow counted «three passes with no form», filed a defect and forced a beacon that was 0.4 s from
 * lighting by itself. Three looks are not three seconds: blindness is measured on the announce's own clock.
 */
describe('announceIsBlind — a door nobody can see, on the announce\'s own clock', () => {
  const covered = (coveredMs: number | undefined) => announceIsBlind({held: true, presented: true, platePaints: false, beaconPaints: false, coveredMs});

  it('the beacon\'s dwell is a bounded beat — a plate covered for less than the bound is the announce changing form', () => {
    expect(MANDATORY_FORM_BOUND_MS, 'the dwell, and a second for the strip to paint').to.eq(MANDATORY_BEACON_DWELL_MS + 1000);
    expect(covered(0), 'the plate stands (the clock at rest)').to.eq(false);
    expect(covered(800), '«Разыграно» for 0.8 s').to.eq(false);
    expect(covered(MANDATORY_BEACON_DWELL_MS), 'the beacon is lighting this very frame').to.eq(false);
    expect(covered(MANDATORY_FORM_BOUND_MS - 1)).to.eq(false);
  });

  it('…and past the bound with neither form it IS the door nobody can see (the field lock of 2026-11-02)', () => {
    expect(covered(MANDATORY_FORM_BOUND_MS)).to.eq(true);
    expect(covered(60_000), 'an empty committed hand over a held question, for a minute').to.eq(true);
  });

  it('a form that paints is never blind, whatever the clock says; nor is a decision not yet presented, or not held', () => {
    expect(announceIsBlind({held: true, presented: true, platePaints: true, beaconPaints: false, coveredMs: 60_000})).to.eq(false);
    expect(announceIsBlind({held: true, presented: true, platePaints: false, beaconPaints: true, coveredMs: 60_000})).to.eq(false);
    expect(announceIsBlind({held: true, presented: false, platePaints: false, beaconPaints: false, coveredMs: 60_000}), 'the feed is still playing in front of it').to.eq(false);
    expect(announceIsBlind({held: false, presented: true, platePaints: false, beaconPaints: false, coveredMs: 60_000})).to.eq(false);
  });

  it('a supplier that keeps no clock is judged as before — by the looks', () => {
    expect(covered(undefined)).to.eq(true);
  });
});
