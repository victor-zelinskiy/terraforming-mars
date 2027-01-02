import {expect} from 'chai';
import {Color} from '@/common/Color';
import {CardName} from '@/common/cards/CardName';
import {
  closeStage, foldFinishedStage, overviewServesQuestion, owedToTheNextFrame, ParliamentSectionPort, playWalkAnswer, questDoorStands, retireFinishedFlows,
  retireQuestFlow, seatDoorStands, serveStandingQuestion, standingDoorOwed, standingQuestionReads, standingQuestionServed, walkRunAlive,
} from '@/client/components/console/consoleParliamentSectionLogic';
import {AgendaWalkBeat, agendaWalkFlow, resetAgendaWalkFlow} from '@/client/console/parliament/agendaWalk';
import {armChairmanQuestFlow, chairmanQuestFlow, resetChairmanQuestFlow} from '@/client/console/parliament/consoleChairmanQuest';
import {killChairmanQuestBeats} from '@/client/console/parliament/chairmanQuestDirector';
import {parliamentFlow, resetParliamentFlow} from '@/client/console/parliament/consoleParliamentFlow';
import {resetParliamentHolds} from '@/client/console/parliament/parliamentDisplayHolds';
import {resetParliamentRewards} from '@/client/console/parliament/parliamentRewardBeat';
import {resetNeutralRallyFlow} from '@/client/console/parliament/neutralRally';

/*
 * WAIT GRAPH R1 / W2 — THE PARLIAMENT'S QUESTION DOOR SAYS «SERVED» ONLY WHEN IT SERVES (wait-graph-inventory.md).
 *
 * The shell's guarded conclusion, held on `owned-prompt` for the Parliament, opens the section's door
 * (`serveStandingQuestion`) and DROPS its owe on `true` — the question's own flow is trusted to end it. The door used
 * to answer `true` from any stage that was not browse / landed / access (a support / banner / delegate mode standing
 * `done` after its flow-complete — R1), and from the overview even when its quest-gate door stayed shut behind an owed
 * walk (W2): an orphan the owe no longer tracked. Now: a stage that serves the question → `true`, nothing done; a
 * FINISHED stage folds back by its own close and the overview's doors are asked → `true` (its pending fold); anything
 * that cannot serve → `false` and NOTHING touched — the shell keeps the conclusion owed.
 *
 * And R5 — the walk's inner endings are keyed on the run's own record, never the global `live`.
 *
 * The door's bodies stand in the section's sibling module (`consoleParliamentSectionLogic.ts` — the component is their
 * one-line delegates over its PORT) and run here against a stub port (the point is what the door decides and touches,
 * not the mount of the section).
 */
const BLUE = 'blue' as Color;

type Stub = ParliamentSectionPort & Record<string, unknown> & {
  calls: Array<string>;
  ticks: Array<() => void>;
};

/** A section stub: the real door members, the overview's doors simulated by `reconcileStandingPrompts`. */
function section(over: Record<string, unknown> = {}): Stub {
  const stub = {
    calls: [],
    ticks: [],
    warm: false,
    leaving: false,
    embedded: false,
    sittingUp: false,
    sittingWaits: false,
    sittingHostsQuestion: true,
    questGate: undefined,
    rallyOwedHere: false,
    bridge: {},
    reconciledKey: 'k',
    answerKey: 'k',
    walkOwed: false,
    refs: {},
    ...over,
  } as unknown as Stub;
  // The real members, each reading the stub as its port — a member another one calls THROUGH the port is the real one
  // too (the two that read nothing of the section take no port).
  stub.serveStandingQuestion = () => serveStandingQuestion(stub);
  stub.standingDoorOwed = () => standingDoorOwed(stub);
  stub.standingQuestionServed = () => standingQuestionServed(stub);
  stub.overviewServesQuestion = () => overviewServesQuestion(stub);
  stub.foldFinishedStage = () => foldFinishedStage(stub);
  stub.retireFinishedFlows = retireFinishedFlows;
  stub.retireQuestFlow = () => retireQuestFlow(stub);
  stub.closeStage = () => closeStage(stub);
  stub.walkRunAlive = walkRunAlive;
  stub.playWalkAnswer = (seq: number, onDone: () => void) => playWalkAnswer(stub, seq, onDone);
  stub.$nextTick = (fn: () => void) => {
    stub.ticks.push(fn);
    return Promise.resolve();
  };
  stub.voteModeNow = () => ({closeVote: () => {
    stub.calls.push('closeVote');
    parliamentFlow.stage = 'browse';
  }});
  // THE OVERVIEW'S DOORS, as their watchers open them from browse (the quest gate behind the same conditions).
  stub.reconcileStandingPrompts = () => {
    stub.calls.push('reconcile');
    if (parliamentFlow.stage !== 'browse') {
      return;
    }
    if (stub.questGate !== undefined && !chairmanQuestFlow.live && !stub.embedded && agendaWalkFlow.owed === undefined) {
      armChairmanQuestFlow(undefined, BLUE);
      parliamentFlow.stage = 'quest';
    }
  };
  return stub;
}

function finishedMode(stub: Stub, mode: 'support' | 'banner' | 'delegate'): void {
  parliamentFlow.stage = mode;
  if (mode === 'support') {
    parliamentFlow.supportBeat = 'done';
  } else if (mode === 'banner') {
    parliamentFlow.bannerBeat = 'done';
  } else {
    parliamentFlow.delegateBeat = 'done';
  }
  (stub.refs as Record<string, unknown>)[`${mode}Mode`] = {closeFinished: () => stub.calls.push(`closeFinished:${mode}`)};
}

function owedWalk(beat: AgendaWalkBeat, live: boolean): void {
  agendaWalkFlow.owed = {player: BLUE, from: 1, to: 2, steps: [{to: 2}], seq: 7, card: CardName.MINORITY_REPRESENTATION, generation: 3, host: 'parliament'};
  agendaWalkFlow.live = live;
  agendaWalkFlow.beat = beat;
}

function resetAll(): void {
  killChairmanQuestBeats();
  resetChairmanQuestFlow();
  resetAgendaWalkFlow();
  resetNeutralRallyFlow();
  resetParliamentFlow();
  resetParliamentHolds();
  resetParliamentRewards();
}

describe('ConsoleParliamentSection — wait graph R1 / W2: the question door says «served» only when it serves', () => {
  beforeEach(resetAll);
  afterEach(resetAll);

  it('nothing owed, or a door that cannot serve (embedded / warm / leaving): `false`, nothing touched', () => {
    expect(serveStandingQuestion(section())).is.false;
    for (const flag of ['embedded', 'warm', 'leaving']) {
      const stub = section({questGate: {generation: 3}, [flag]: true});
      expect(serveStandingQuestion(stub), flag).is.false;
      expect(stub.calls, flag).deep.eq([]);
    }
  });

  it('a SITTING that has begun is a question of this screen: a told vote and a finished mode fold for it, a stage at work does not', () => {
    for (const stage of ['landed', 'access'] as const) {
      const stub = section({sittingWaits: true});
      parliamentFlow.stage = stage;
      expect(serveStandingQuestion(stub), stage).is.true;
      expect([parliamentFlow.stage, stub.calls], `${stage}: the overview, where the sitting rises`).deep.eq(['browse', ['closeVote']]);
    }
    const finished = section({sittingWaits: true});
    finishedMode(finished, 'support');
    expect(serveStandingQuestion(finished)).is.true;
    expect(parliamentFlow.stage).eq('browse');
    const working = section({sittingWaits: true});
    parliamentFlow.stage = 'support';
    parliamentFlow.supportBeat = 'discard';
    expect(serveStandingQuestion(working), 'its cubes are in the air').is.false;
    expect(parliamentFlow.stage).eq('support');
    const embedded = section({sittingWaits: true, embedded: true});
    parliamentFlow.stage = 'landed';
    expect(serveStandingQuestion(embedded), 'a step of another workspace ends with its host').is.false;
  });

  it('a refusal is said with what it was read from: the sitting that the section learns of a moment later is another word', () => {
    parliamentFlow.stage = 'access';
    const before = section({sittingWaits: false});
    const word = standingQuestionReads(before);
    expect(serveStandingQuestion(before), 'the view before: no sitting').is.false;
    expect(standingQuestionReads(before), 'a refusal changes nothing it reads').eq(word);
    expect(standingQuestionReads(section({sittingWaits: true})), 'the sitting').not.eq(word);
    parliamentFlow.stage = 'browse';
    expect(standingQuestionReads(before), 'the stage').not.eq(word);
  });

  it('R1 — a FINISHED mode (support / banner / delegate `done`) folds back by its own close; the overview\'s doors are asked on the next tick', () => {
    for (const mode of ['support', 'banner', 'delegate'] as const) {
      resetAll();
      const stub = section({questGate: {generation: 3}});
      finishedMode(stub, mode);
      expect(serveStandingQuestion(stub), mode).is.true;
      expect(stub.calls, mode).deep.eq([`closeFinished:${mode}`]);
      expect(parliamentFlow.stage, `${mode}: folded to the overview`).eq('browse');
      stub.ticks.splice(0).forEach((fn) => fn());
      expect(parliamentFlow.stage, `${mode}: the overview's door opened the quest`).eq('quest');
      expect(chairmanQuestFlow.live).is.true;
    }
  });

  it('R1 — a mode still AT WORK for something else is not this door\'s to cut: `false`, the stage stands', () => {
    const stub = section({questGate: {generation: 3}});
    finishedMode(stub, 'support');
    parliamentFlow.supportBeat = 'discard';
    expect(serveStandingQuestion(stub)).is.false;
    expect(stub.calls).deep.eq([]);
    expect(parliamentFlow.stage).eq('support');
  });

  it('a stage that SERVES the question (the live pick\'s own mode, the quest\'s own flow) answers `true` and does nothing', () => {
    const pick = section({bridge: {supportPick: {staged: false, meta: {}}}});
    parliamentFlow.stage = 'support';
    parliamentFlow.supportBeat = '';
    expect(serveStandingQuestion(pick)).is.true;
    expect(pick.calls).deep.eq([]);

    resetAll();
    const quest = section({questGate: {generation: 3}});
    armChairmanQuestFlow(undefined, BLUE);
    parliamentFlow.stage = 'quest';
    expect(serveStandingQuestion(quest)).is.true;
    expect(quest.calls).deep.eq([]);
  });

  it('W2 — the overview whose quest door stays SHUT behind an owed walk: `false`, and the finished mode is NOT folded either', () => {
    const browse = section({questGate: {generation: 3}});
    owedWalk('', false);
    expect(serveStandingQuestion(browse), 'browse: the quest gate waits for the walk').is.false;
    expect(browse.calls).deep.eq([]);

    const mode = section({questGate: {generation: 3}});
    finishedMode(mode, 'banner');
    expect(serveStandingQuestion(mode)).is.false;
    expect(mode.calls).deep.eq([]);
    expect(parliamentFlow.stage).eq('banner');
  });

  it('W2 — the overview\'s doors are asked and the door answers what they DID: a reconcile that opened nothing is `false`', () => {
    const stub = section({bridge: {seat: {type: 'party'}}});
    expect(serveStandingQuestion(stub), 'the seat door opened nothing in this stub').is.false;
    expect(stub.calls).deep.eq(['reconcile']);
  });

  it('a FINISHED walk\'s record no longer shuts the quest door: it is retired, the quest opens in place → `true`', () => {
    const stub = section({questGate: {generation: 3}});
    owedWalk('done', true);
    expect(serveStandingQuestion(stub)).is.true;
    expect(agendaWalkFlow.owed, 'the finished walk is retired').is.undefined;
    expect(parliamentFlow.stage).eq('quest');
  });

  it('a finished vote (`landed`) folds by its own leave and asks the doors on the next tick → `true`', () => {
    const stub = section({questGate: {generation: 3}});
    parliamentFlow.stage = 'landed';
    expect(serveStandingQuestion(stub)).is.true;
    expect(stub.calls).deep.eq(['closeVote']);
    stub.ticks.splice(0).forEach((fn) => fn());
    expect(parliamentFlow.stage).eq('quest');
  });
});

/*
 * «A SITTING SERVES EVERY DOOR» WAS FALSE OF A QUESTION IT DOES NOT HOST (the autopilot in a real browser, CI run
 * 45464328216 — game 55, 2026-11-24: Colony Contest's free colony built on the Redux Venus; the tile's delegates are
 * the Parliament's own vote step, sourced by the COLONY — the sitting read «получено» with the question on no surface).
 */
describe('ConsoleParliamentSection — a standing sitting serves the doors it HOSTS, and only those', () => {
  beforeEach(resetAll);
  afterEach(resetAll);
  const grant = {staged: false, count: 2};

  it('the sitting hosts the ask (a step of the resolution in its own field): served — the shell may drop its owe', () => {
    parliamentFlow.stage = 'sitting';
    const stub = section({sittingUp: true, sittingHostsQuestion: true, bridge: {grant}});
    expect(standingQuestionServed(stub)).is.true;
    expect(serveStandingQuestion(stub)).is.true;
    expect(stub.calls, 'nothing touched: the sitting is at work for it').deep.eq([]);
  });

  it('a live grant the sitting does NOT host: owed, never «served» — and the door cuts nothing of the sitting', () => {
    parliamentFlow.stage = 'sitting';
    const stub = section({sittingUp: true, sittingHostsQuestion: false, bridge: {grant}});
    expect(standingDoorOwed(stub)).is.true;
    expect(standingQuestionServed(stub), 'the question stands on no stage of the section').is.false;
    expect(serveStandingQuestion(stub), 'the conclusion stays owed (the sitting yields by its own walk)').is.false;
    expect(parliamentFlow.stage, 'the sitting stands').eq('sitting');
    expect(stub.calls).deep.eq([]);
  });

  it('…and once the sitting has yielded its stage to the vote, the vote serves it', () => {
    parliamentFlow.stage = 'vote';
    const stub = section({sittingUp: false, sittingHostsQuestion: false, bridge: {grant}});
    expect(standingQuestionServed(stub)).is.true;
  });
});

/*
 * THE GATE'S DOOR IS A LEVEL (FREEZE ZERO, issue #212 — CI's game 632). The chairman's gate changes ONCE, with the
 * answer that raises it; raised while the section was hosted for another reason (the rally of the play that completed
 * the quest, a card's walk) its edge was refused by design and never came again. The door is the conjunction itself:
 * whichever term comes true last opens it — and a FINISHED record of another answer (the walk that completed the
 * quest) reads as «not in front».
 */
describe('ConsoleParliamentSection — the chairman\'s gate and the seat pick open by LEVEL, never by the gate\'s own edge', () => {
  beforeEach(resetAll);
  afterEach(resetAll);
  const gate = {questGate: {generation: 3}};

  it('the gate stands on an overview at rest, in the Parliament the player walked into: the door stands', () => {
    expect(questDoorStands(section(gate))).is.true;
    expect(questDoorStands(section()), 'no gate — nothing to open').is.false;
  });

  it('…and every term of the conjunction shuts it: a stage at work, hosted, warm, a picture in its leave', () => {
    for (const flag of ['embedded', 'warm', 'leaving']) {
      expect(questDoorStands(section({...gate, [flag]: true})), flag).is.false;
    }
    for (const stage of ['rally', 'walk', 'landed', 'vote', 'sitting', 'quest'] as const) {
      parliamentFlow.stage = stage;
      expect(questDoorStands(section(gate)), `stage ${stage}`).is.false;
    }
  });

  it('GAME 632 — the gate was raised while the section was hosted on its rally; the door opens when the terms come true, with no edge of the gate', () => {
    const stub = section({...gate, embedded: true});
    parliamentFlow.stage = 'rally';
    expect(questDoorStands(stub), 'hosted, on the rally').is.false;
    // The frame that takes the screen later is the player's own Parliament, at rest — the SAME gate, unchanged.
    (stub as Record<string, unknown>).embedded = false;
    parliamentFlow.stage = 'browse';
    expect(questDoorStands(stub), 'the level holds: the gate is asked, though it never changed').is.true;
  });

  it('a record of ANOTHER answer that still owes this screen keeps the door shut: a walk in front, a rally this section is to play, a chairmanship running', () => {
    owedWalk('', false);
    expect(questDoorStands(section(gate)), 'a walk owed and not opened yet').is.false;
    owedWalk('walk', true);
    expect(questDoorStands(section(gate)), 'a walk playing').is.false;
    resetAll();
    expect(questDoorStands(section({...gate, rallyOwedHere: true})), 'a rally owed here').is.false;
    armChairmanQuestFlow(undefined, BLUE);
    chairmanQuestFlow.beat = 'task';
    expect(questDoorStands(section(gate)), 'the chairmanship is already running').is.false;
  });

  it('THE WALK ROAD — a FINISHED walk\'s record (the walk that completed the quest) no longer shuts the door; neither does a finished chairmanship', () => {
    owedWalk('done', true);
    expect(questDoorStands(section(gate)), 'the old condition `owed === undefined` shut it for good').is.true;
    resetAll();
    armChairmanQuestFlow(undefined, BLUE);
    chairmanQuestFlow.beat = 'done';
    expect(questDoorStands(section(gate)), 'a chairmanship that has played every beat').is.true;
  });

  it('the question door and the level agree: what the fold promises, the level opens', () => {
    for (const over of [{}, {embedded: true}, {rallyOwedHere: true}]) {
      const stub = section({...gate, ...over});
      expect(overviewServesQuestion(stub), JSON.stringify(over)).eq(questDoorStands(stub));
    }
    owedWalk('walk', true);
    expect(overviewServesQuestion(section(gate))).eq(questDoorStands(section(gate)));
  });

  it('the seat pick\'s door beside it: the pick stands on an overview at rest of a live surface', () => {
    const seat = {bridge: {seat: {type: 'party'}}};
    expect(seatDoorStands(section(seat))).is.true;
    expect(seatDoorStands(section()), 'no pick').is.false;
    expect(seatDoorStands(section({...seat, warm: true})), 'a warm mount is inert').is.false;
    expect(seatDoorStands(section({...seat, leaving: true})), 'a picture in its leave takes nothing').is.false;
    parliamentFlow.stage = 'landed';
    expect(seatDoorStands(section(seat)), 'another stage stands').is.false;
    parliamentFlow.stage = 'browse';
    expect(seatDoorStands(section(seat)), '…and the overview coming back is the edge the level needs').is.true;
  });
});

/*
 * FRAME IDENTITY AT THE SECTION'S UNMOUNT (`frameOwnedRecords.ts`): a frame of another epoch already stands for a
 * fresh section — what was seeded FOR it and nobody has opened is that section's, not the teardown's.
 */
describe('ConsoleParliamentSection — a record owed to the NEXT frame survives the unmount of the instance before it', () => {
  it('owed, never opened, with a successor frame standing: kept', () => {
    expect(owedToTheNextFrame({live: false, beat: ''}, true)).is.true;
  });

  it('a record this instance PLAYED (live, or run to any beat) is its own to take down, successor or not', () => {
    expect(owedToTheNextFrame({live: true, beat: 'votes'}, true)).is.false;
    expect(owedToTheNextFrame({live: true, beat: 'done'}, true)).is.false;
    expect(owedToTheNextFrame({live: false, beat: 'done'}, true)).is.false;
  });

  it('an ordinary unmount — nobody is coming: an unopened record is released (honestly late, never lost)', () => {
    expect(owedToTheNextFrame({live: false, beat: ''}, false)).is.false;
  });
});

describe('ConsoleParliamentSection — wait graph R5: a walk run\'s endings are keyed on its own record', () => {
  beforeEach(resetAll);
  afterEach(resetAll);

  it('`walkRunAlive` reads the run\'s own seq — a released or replaced run is dead even while ANOTHER walk is live', () => {
    owedWalk('walk', true);
    expect(walkRunAlive(7)).is.true;
    expect(walkRunAlive(6), 'an older run: the global `live` is the next walk\'s').is.false;
    agendaWalkFlow.live = false;
    expect(walkRunAlive(7)).is.false;
  });

  it('a stale run\'s read beat ends NOTHING — the next walk\'s flow is never ended by it', () => {
    const stub = section();
    owedWalk('read', true);
    let ended = 0;
    playWalkAnswer(stub, 6, () => ended++);
    expect(ended, 'run #6 is not the one playing').eq(0);
    playWalkAnswer(stub, 7, () => ended++);
    expect(ended, 'the live run #7 ends (no receipt owed)').eq(1);
  });
});
