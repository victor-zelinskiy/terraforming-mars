import {expect} from 'chai';
import {Color} from '@/common/Color';
import {CardName} from '@/common/cards/CardName';
import {ParliamentSectionPort, questDoorStands} from '@/client/components/console/consoleParliamentSectionLogic';
import {
  foreignFrameRecords, frameOwnedRecords, frameRecordsAreCurrent, frameRecordStamp, presentFrameRecords, releaseFrameRecords,
} from '@/client/console/frameOwnedRecords';
import {enterWorkspace, popWorkspaceFrame, pushWorkspaceFrame, resetWorkspaceStack, workspaceFrameEpoch} from '@/client/console/consoleWorkspaceStack';
import {agendaWalkFlow, resetAgendaWalkFlow} from '@/client/console/parliament/agendaWalk';
import {armChairmanQuestFlow, chairmanQuestFlow, resetChairmanQuestFlow} from '@/client/console/parliament/consoleChairmanQuest';
import {killChairmanQuestBeats} from '@/client/console/parliament/chairmanQuestDirector';
import {parliamentFlow, resetParliamentFlow} from '@/client/console/parliament/consoleParliamentFlow';
import {neutralRallyFlow, OwedNeutralRally, resetNeutralRallyFlow} from '@/client/console/parliament/neutralRally';
import {resetParliamentHolds} from '@/client/console/parliament/parliamentDisplayHolds';
import {resetParliamentRewards} from '@/client/console/parliament/parliamentRewardBeat';

/*
 * THE PARLIAMENT'S FLOW RECORDS ARE THEIR FRAME'S (`src/client/console/frameOwnedRecords.ts` — FREEZE ZERO, issue #212:
 * CI's browser game 632, «a screen that takes the pad and cannot be answered»).
 *
 * The four records whose lifetime was the section's mount — the stage machine, the chairmanship, a card's walk, a
 * card's rally — on the REAL modules and the REAL stack: each is stamped with the frame that stood when it left its
 * rest; a frame pushed while one of them still stands is ANOTHER frame by the stack's own count; the section's unmount
 * brings them to rest by each module's own reset, and the frame that follows reads a Parliament at rest.
 * (The primitive's own law — `tests/console/frameOwnedRecords.spec.ts`; the whole road in the real shell —
 * `tests/client/bottle/replayUnanswerableParliament.bottle.ts`.)
 */
const BLUE = 'blue' as Color;

function resetAll(): void {
  killChairmanQuestBeats();
  resetChairmanQuestFlow();
  resetAgendaWalkFlow();
  resetNeutralRallyFlow();
  resetParliamentFlow();
  resetParliamentHolds();
  resetParliamentRewards();
  resetWorkspaceStack();
}

/** The hosted step of a play's outcome — the Parliament pushed into the hand's zone (`enterHostedParliamentStep`). */
function hostedStep(stage: string): void {
  enterWorkspace('hand');
  pushWorkspaceFrame({kind: 'parliament', subject: '', stage, phase: 'executing', serves: [], anchor: {type: 'always'}});
}

/** …its ending: the step pops and the hand leaves with it (`endHandWithHostedStep`) — the section plays its leave. */
function stepAndHandLeave(): void {
  popWorkspaceFrame('endHandWithHostedStep');
  popWorkspaceFrame('hand');
}

function rallyRecord(): OwedNeutralRally {
  return {seq: 3, player: BLUE, votes: [], support: [], recount: true, megacredits: 14, host: 'hand'} as unknown as OwedNeutralRally;
}

/** The overview of the Parliament the player walked into, with the chairman's gate standing — what the level reads. */
const gateOnTheOverview = {
  questGate: {generation: 3}, rallyOwedHere: false, embedded: false, warm: false, leaving: false, bridge: {},
} as unknown as ParliamentSectionPort;

describe('the Parliament\'s flow records are their frame\'s — the stage, the chairmanship, a card\'s walk, a card\'s rally', () => {
  beforeEach(resetAll);
  afterEach(resetAll);

  it('the five records are declared frame-owned, each by the module that keeps it', () => {
    expect(frameOwnedRecords('parliament').map((record) => record.label).sort())
      .to.deep.equal(['agenda-walk', 'chairman-quest', 'neutral-rally', 'parliament-stage', 'table-answer']);
  });

  it('GAME 632 — the rally ends on its stage, its frame leaves, the plate\'s A pushes a fresh frame: the records on stage are ANOTHER frame\'s', () => {
    hostedStep('Delegates');
    const made = workspaceFrameEpoch('parliament');
    // The section opens the rally pose on the record the answer carried (`openRallyFlow`) and plays it to its end
    // (`endRallyFlow` — the flow REPORTS its end and leaves the stage standing: the surface leaves WITH its stage).
    neutralRallyFlow.owed = rallyRecord();
    neutralRallyFlow.live = true;
    neutralRallyFlow.beat = 'votes';
    parliamentFlow.stage = 'rally';
    neutralRallyFlow.beat = 'done';
    expect(frameRecordsAreCurrent('parliament'), 'its own frame presents it').to.equal(true);
    stepAndHandLeave();
    expect(frameRecordsAreCurrent('parliament'), 'in its leave, no other frame yet').to.equal(true);
    // THE DOOR, inside the leave — the gate's plate («A Открыть Парламент»): a fresh `always` frame.
    enterWorkspace('parliament', {anchor: {type: 'always'}});
    expect(workspaceFrameEpoch('parliament')).to.equal(made + 1);
    expect(frameRecordsAreCurrent('parliament'), 'the frame says browse; what stands was made by the frame before it').to.equal(false);
    expect(foreignFrameRecords('parliament').sort()).to.deep.equal([`neutral-rally@${made}`, `parliament-stage@${made}`]);
    expect(questDoorStands(gateOnTheOverview), 'the gate cannot open on another frame\'s stage').to.equal(false);
    // THE PICTURE IS GONE — the section's unmount: each record at rest by its module's own reset.
    expect(releaseFrameRecords('parliament', 'unmount').sort()).to.deep.equal(['neutral-rally', 'parliament-stage']);
    expect(parliamentFlow.stage).to.equal('browse');
    expect(neutralRallyFlow.owed).to.equal(undefined);
    expect(neutralRallyFlow.beat).to.equal('');
    expect(frameRecordsAreCurrent('parliament'), 'a fresh section stands for the new frame').to.equal(true);
    // …and the new frame reads a Parliament at rest: the gate's door stands, by level.
    expect(presentFrameRecords('parliament', 'mount')).to.deep.equal([]);
    expect(questDoorStands(gateOnTheOverview)).to.equal(true);
  });

  it('THE WALK ROAD — a card\'s walk that completed the quest: its finished record no longer shuts the gate in the frame that follows', () => {
    hostedStep('Agenda track');
    agendaWalkFlow.owed = {player: BLUE, from: 1, to: 3, steps: [{to: 2}, {to: 3}], seq: 7, card: CardName.MINORITY_REPRESENTATION, generation: 3, host: 'hand'} as typeof agendaWalkFlow.owed;
    agendaWalkFlow.live = true;
    agendaWalkFlow.beat = 'walk';
    parliamentFlow.stage = 'walk';
    agendaWalkFlow.beat = 'done';
    stepAndHandLeave();
    enterWorkspace('parliament', {anchor: {type: 'always'}});
    expect(foreignFrameRecords('parliament').map((entry) => entry.split('@')[0]).sort()).to.deep.equal(['agenda-walk', 'parliament-stage']);
    releaseFrameRecords('parliament', 'unmount');
    expect(agendaWalkFlow.owed, 'the walk\'s record is retired with the frame that played it').to.equal(undefined);
    expect(parliamentFlow.stage).to.equal('browse');
    expect(questDoorStands(gateOnTheOverview), '«a walk owed in front of the gate» was the walk that had completed the quest').to.equal(true);
  });

  it('the chairmanship is its frame\'s too: armed under one frame, at rest for the next', () => {
    enterWorkspace('parliament', {anchor: {type: 'always'}});
    armChairmanQuestFlow(undefined, BLUE);
    parliamentFlow.stage = 'quest';
    expect(frameRecordStamp({kind: 'parliament', label: 'chairman-quest'})).to.equal(workspaceFrameEpoch('parliament'));
    popWorkspaceFrame('conclude');
    enterWorkspace('parliament', {anchor: {type: 'always'}});
    expect(frameRecordsAreCurrent('parliament')).to.equal(false);
    releaseFrameRecords('parliament', 'unmount');
    expect(chairmanQuestFlow.live).to.equal(false);
    expect(frameRecordsAreCurrent('parliament')).to.equal(true);
  });

  it('a FINISHED VOTE is the same class — the surface leaves on `landed`, and a frame pushed inside that leave may not present it', () => {
    enterWorkspace('parliament', {anchor: {type: 'always'}});
    parliamentFlow.stage = 'vote';
    parliamentFlow.stage = 'submitting';
    parliamentFlow.stage = 'landed'; // «Delegate placed» — the flow reports its end from here, the workspace LEAVES
    popWorkspaceFrame('conclude');
    enterWorkspace('parliament', {anchor: {type: 'always'}}); // the wheel, inside the dissolve
    expect(frameRecordsAreCurrent('parliament')).to.equal(false);
    releaseFrameRecords('parliament', 'unmount');
    expect(parliamentFlow.stage).to.equal('browse');
  });

  it('a record OWED to the frame that is coming is not the leaving instance\'s to take down — only what was PLAYED stands', () => {
    hostedStep('Delegates');
    parliamentFlow.stage = 'rally';
    stepAndHandLeave();
    // The next answer carried a rally of its own, for the step about to be pushed (two campaigns back to back).
    neutralRallyFlow.owed = rallyRecord();
    hostedStep('Delegates');
    expect(releaseFrameRecords('parliament', 'unmount'), 'the stage the old frame left — nothing else').to.deep.equal(['parliament-stage']);
    expect(neutralRallyFlow.owed, 'seeded for the coming frame: its fresh section opens the pose on it').to.not.equal(undefined);
  });

  it('a warm mount\'s armed pose is nobody\'s until its frame comes — then that frame\'s, never rested', () => {
    enterWorkspace('hand');
    parliamentFlow.stage = 'support'; // armed while the section warms under the landing (no Parliament frame yet)
    expect(frameRecordStamp({kind: 'parliament', label: 'parliament-stage'})).to.equal(0);
    pushWorkspaceFrame({kind: 'parliament', subject: '', stage: 'Sanctions', phase: 'configure', serves: [], anchor: {type: 'always'}});
    expect(frameRecordsAreCurrent('parliament')).to.equal(true);
    expect(presentFrameRecords('parliament', 'unveil')).to.deep.equal([]);
    expect(parliamentFlow.stage).to.equal('support');
    expect(frameRecordStamp({kind: 'parliament', label: 'parliament-stage'})).to.equal(workspaceFrameEpoch('parliament'));
  });

  it('THE NESTED INSTRUMENT keeps the epoch: a step borrowed from a Parliament below is the same owner — nothing is another frame\'s', () => {
    enterWorkspace('parliament', {anchor: {type: 'always'}});
    const epoch = workspaceFrameEpoch('parliament');
    pushWorkspaceFrame({kind: 'card-actions', subject: 'Unity', stage: 'Setup', phase: 'configure', serves: [], anchor: {type: 'always'}});
    pushWorkspaceFrame({kind: 'colonies', subject: '', stage: '', phase: 'committed', serves: [], anchor: {type: 'always'}});
    pushWorkspaceFrame({kind: 'parliament', subject: '', stage: 'Voting', phase: 'committed', serves: ['party'], anchor: {type: 'prompt', promptType: 'party'}, nest: true});
    expect(workspaceFrameEpoch('parliament')).to.equal(epoch);
    parliamentFlow.stage = 'vote';
    parliamentFlow.stage = 'landed';
    popWorkspaceFrame('parliament:vote-complete');
    expect(frameRecordsAreCurrent('parliament'), 'the outer frame is the owner the instrument borrowed the screen from').to.equal(true);
  });
});
