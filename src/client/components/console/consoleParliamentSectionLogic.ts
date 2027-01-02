/*
 * THE PARLIAMENT SECTION'S DECISIONS — the members of `ConsoleParliamentSection.vue` its unit spec runs against a stub
 * (`tests/client/console/parliamentQuestionDoor.spec.ts` — what the question door DECIDES and touches, and which run of
 * a card's walk a callback may end; never the mount of the section): the question door and the checks it stands on,
 * the folds it closes a finished stage by, and the walk run's own identity.
 *
 * Each function is the member's body with the section handed in as a PORT (`self`) — exactly the fields that body
 * reads, writes and calls. A body that calls another of these members calls it THROUGH the port, so a stub may answer
 * for it. The component builds the port once (accessors over its props, refs and computeds, arrows over its functions)
 * and each member there is a one-line delegate; the spec hands a stub. A body that reads nothing of the section
 * (`retireFinishedFlows`, `walkRunAlive`) takes no port.
 */
import {ParliamentPromptBridge} from '@/client/console/parliament/consoleParliamentModel';
import {parliamentFlow, parliamentStageKind} from '@/client/console/parliament/consoleParliamentFlow';
import {chairmanQuestFlow, releaseChairmanQuestHolds, resetChairmanQuestFlow} from '@/client/console/parliament/consoleChairmanQuest';
import {killChairmanQuestBeats} from '@/client/console/parliament/chairmanQuestDirector';
import {killSittingMotion} from '@/client/console/parliament/sittingDirector';
import {agendaWalkFlow, releaseAgendaWalkHolds} from '@/client/console/parliament/agendaWalk';
import {neutralRallyFlow} from '@/client/console/parliament/neutralRally';
import {tableAnswerOwedTo, takeTableAnswer, TableAnswer} from '@/client/console/parliament/tableAnswerBeat';
import {setWorkspaceFramePhase} from '@/client/console/consoleWorkspaceStack';

/**
 * THE PORT — what the bodies below read, write and call of the section. The component serves it with accessors over
 * its props, refs and computeds (read lazily) and arrows over its functions; the spec serves a stub.
 */
export type ParliamentSectionPort = {
  // ── props
  readonly warm: boolean,
  readonly leaving: boolean,
  readonly embedded: boolean,
  // ── computeds the bodies read
  readonly sittingUp: boolean,
  /** A sitting has begun and this section does not stand it up yet: another stage holds the screen it rises in. */
  readonly sittingWaits: boolean,
  /** The standing sitting HOSTS the question in its own field (the position reads an ask of this seat) — or nothing is asked. */
  readonly sittingHostsQuestion: boolean,
  readonly questGate: {generation: number} | undefined,
  /** A RALLY the answer carried for THIS section to play (the hand's step, the start's scene step) has not finished. */
  readonly rallyOwedHere: boolean,
  readonly bridge: Pick<ParliamentPromptBridge, 'seat' | 'grant' | 'supportPick' | 'bannerPick' | 'delegatePick'>,
  // ── state the bodies WRITE
  reconciledKey: string,
  walkOwed: boolean,
  // ── the mode stages standing on the section's template refs, by their ref keys (a mode that is not mounted is absent)
  readonly refs: {
    readonly supportMode?: {closeFinished?: () => void},
    readonly bannerMode?: {closeFinished?: () => void},
    readonly delegateMode?: {closeFinished?: () => void},
  },
  // ── the members below, called through the port
  standingDoorOwed(): boolean,
  standingQuestionServed(): boolean,
  overviewServesQuestion(): boolean,
  foldFinishedStage(): boolean,
  retireFinishedFlows(): void,
  retireQuestFlow(): void,
  closeStage(): void,
  walkRunAlive(seq: number): boolean,
  // ── the section's other members
  /** The vote mode standing on its ref (undefined while it is not mounted) — the door folds a finished vote by its own leave. */
  voteModeNow(): {closeVote(): void} | undefined,
  reconcileStandingPrompts(): void,
  playHostedAnswer(answer: TableAnswer, alive: () => boolean, done: () => void): void,
  $nextTick(fn: () => void): Promise<void>,
};

/**
 * A STANDING PROMPT ONE OF THE OVERVIEW'S DOORS OPENS — the same set `reconcileStandingPrompts` asks (a staged
 * door the player walked back out of is theirs to reopen, never a debt).
 */
export function standingDoorOwed(self: ParliamentSectionPort): boolean {
  const b = self.bridge;
  return self.questGate !== undefined || b.seat !== undefined || (b.grant !== undefined && b.grant.staged !== true) ||
    (b.supportPick !== undefined && b.supportPick.staged !== true) || b.bannerPick !== undefined ||
    (b.delegatePick !== undefined && b.delegatePick.staged !== true);
}

/**
 * THE CHAIRMAN'S GATE — ITS DOOR, AS A LEVEL (FREEZE ZERO, issue #212). The gate is answered when its conditions HOLD,
 * whichever of them came true last: the gate's question stands ∧ the section is at rest (its overview — `browse`) ∧
 * it is the Parliament the PLAYER walked into (not hosted as a step of another workspace, not warming under a landing)
 * ∧ it is not a picture playing its leave ∧ no flow record of another answer still owes this screen (a card's walk in
 * front of it — the marker the chairmanship moves is the marker that walk is moving; a rally this section is to play;
 * a chairmanship already running).
 *
 * It was an EDGE — the gate's own change — and the gate changes exactly once, with the answer that raises it. Raised
 * while the section was hosted for another reason (the rally of a play that completed the quest — CI's game 632 — or
 * a card's walk), the edge was refused BY DESIGN («answered after the walk, in the Parliament the player opens») and
 * never came again: the door then hung on one more edge, the stage coming BACK to `browse`
 * (`reconcileStandingPrompts`) — and a stage that was never lowered never came back. A level has no edge to miss.
 *
 * A FINISHED walk or chairmanship still standing as a record reads as «not in front» here, and the reaction retires it
 * in the same breath (`retireFinishedFlows`): the old condition (`owed === undefined`) shut the door for good on the
 * record of the very walk that had completed the quest. Every term is reactive (the section's computed caches it).
 */
export function questDoorStands(self: ParliamentSectionPort): boolean {
  if (self.questGate === undefined || parliamentFlow.stage !== 'browse' || self.embedded || self.warm || self.leaving) {
    return false;
  }
  const walkInFront = agendaWalkFlow.owed !== undefined && agendaWalkFlow.beat !== 'done';
  const questRunning = chairmanQuestFlow.live && chairmanQuestFlow.beat !== 'done';
  return !walkInFront && !questRunning && !self.rallyOwedHere;
}

/**
 * …AND THE SEAT PICK'S DOOR BESIDE IT, the same way: a stand-alone chairman-seat pick is MANDATORY and takes the stage
 * the moment its conditions hold — the pick stands ∧ the section is at rest ∧ it is a live surface (never a warm mount,
 * never a picture in its leave). The pick inside the chairmanship flow is that flow's own beat (`questSeatStep`).
 */
export function seatDoorStands(self: ParliamentSectionPort): boolean {
  return self.bridge.seat !== undefined && parliamentFlow.stage === 'browse' && !self.warm && !self.leaving;
}

/**
 * IS THIS RECORD THE NEXT FRAME'S TO PLAY? (frame identity — asked by the section's unmount.) A walk / a rally the
 * answer carried that NOBODY HAS OPENED (`owed`, never `live`, no beat), while a frame of ANOTHER epoch already stands
 * for a fresh section (`successor` — `!frameRecordsAreCurrent(kind)` as the leaving instance reads it): the record was
 * seeded for that frame, and the instance that is going must not take it down with itself (an ordinary unmount, with
 * nobody coming, still releases an unopened record — honestly late, never lost).
 */
export function owedToTheNextFrame(record: {live: boolean, beat: string}, successor: boolean): boolean {
  return successor && !record.live && record.beat === '';
}

/**
 * THE QUESTION DOOR (`frameQuestionDoor.ts`, ledger HC — the field lock of 2026-11-07): the shell's guarded
 * conclusion HELD this Parliament for a question it serves. The vote that completed the chairman's quest reported
 * its flow finished from `landed` — and the quest's stage opens only from the OVERVIEW, which the finished vote
 * never folded back to: the conclusion waited for the answer, the door waited for the conclusion. So the flow does
 * not leave, it goes on IN PLACE: a finished stage folds back (the vote's own leave, a mode's own close), the
 * overview's doors open the question's stage.
 *
 * «SERVED» MUST BE TRUE (wait graph W2 / R1): the shell DROPS its owe on `true` — the question's own flow is trusted
 * to report its ending. So `true` only when, after this door's action, a stage of this section really serves the
 * question (`standingQuestionServed` — the quest stage for the gate, the seat / grant / pick mode for those), or
 * will by its own pending fold (a finished stage folding to the overview whose door opens the question on the next
 * tick). A SITTING THAT HAS BEGUN IS SUCH A QUESTION (2026-12-29, the gate's else9): the seat's own vote was being told — «Party effect gained» — while the
 * generation ended elsewhere; the told vote stayed on the stage for a sitting that rises only from the overview, twenty seconds of a screen that took no
 * press, until the ghost's net tore it down. A door that cannot serve — embedded, warm, leaving, a stage at work for something else, an overview whose
 * door stays shut (a walk owed in front of the quest gate) — does NOTHING and answers `false`: the conclusion stays
 * owed, never an orphan the owe no longer tracks.
 */
export function serveStandingQuestion(self: ParliamentSectionPort): boolean {
  if (self.warm || self.leaving || self.embedded || (!self.standingDoorOwed() && !self.sittingWaits)) {
    return false;
  }
  // A stage at work FOR this very question serves it already — nothing to do.
  if (self.standingQuestionServed()) {
    return true;
  }
  // Everything below folds back to the overview and asks its doors: worth doing only when a door there OPENS it.
  if (!self.sittingWaits && !self.overviewServesQuestion()) {
    return false;
  }
  const stage = parliamentFlow.stage;
  if (stage === 'landed' || stage === 'access') {
    // The vote is over and read: its own leave brings the overview back, and the overview's doors are asked at once
    // (never only through the stage watcher — a pass already spent on this server position would skip it).
    self.voteModeNow()?.closeVote();
    if (parliamentFlow.stage !== 'browse') {
      self.closeStage();
    }
    self.retireFinishedFlows();
    self.reconciledKey = '';
    void self.$nextTick(() => self.reconcileStandingPrompts());
    return true;
  }
  if (stage !== 'browse') {
    // A FINISHED stage folds back by its own close (the mode unmounts before the overview's door re-arms it); a
    // stage still at work for something else is not this door's to cut.
    if (!self.foldFinishedStage()) {
      return false;
    }
    self.retireFinishedFlows();
    self.reconciledKey = '';
    void self.$nextTick(() => self.reconcileStandingPrompts());
    return true;
  }
  self.retireFinishedFlows();
  self.reconciledKey = '';
  self.reconcileStandingPrompts();
  return self.standingQuestionServed();
}

/** What the question door above answers FROM (`FrameQuestionDoorReading`): every term of it, so a refusal is asked again when one of them moves. */
export function standingQuestionReads(self: ParliamentSectionPort): string {
  const f = parliamentFlow;
  return [self.warm, self.leaving, self.embedded, self.standingDoorOwed(), self.sittingWaits, self.standingQuestionServed(), self.overviewServesQuestion(),
    f.stage, f.supportBeat, f.bannerBeat, f.delegateBeat, chairmanQuestFlow.live, chairmanQuestFlow.beat, agendaWalkFlow.live, agendaWalkFlow.beat,
    neutralRallyFlow.live, neutralRallyFlow.beat].join('|');
}

/**
 * DOES A STAGE OF THIS SECTION SERVE THE STANDING QUESTION NOW? Per door, the stage that answers it: the quest's own
 * flow (its stage, its seat pick, its submit) for the gate; the seat pick for a stand-alone seat; the vote mode (its
 * pick, its payment, its submit) for a live grant; the support / banner / delegate mode — not yet `done` — for its
 * live pick. A SITTING standing serves every door IT HOSTS: the phase's asks stand in its own field, and its end folds
 * back to the overview by its own hand (`endSitting` → `closeStage`, the overview's doors asked on the way back).
 *
 * …and NOT a question it does not host (`sittingHostsQuestion` — the position reads no ask of this seat while a
 * door's prompt stands: the delegates of the Redux Venus, paid by the winner's free colony of Colony Contest). «The
 * sitting serves every door» was said of it too, and it was false: the sitting stood on «получено» with the question
 * on no surface (the autopilot in a real browser, 2026-11-24 — game 55). The sitting YIELDS its stage to that door
 * (`ConsoleParliamentSection.yieldSittingToQuestion`), and until it has, the question is owed, never served.
 */
export function standingQuestionServed(self: ParliamentSectionPort): boolean {
  const f = parliamentFlow;
  const b = self.bridge;
  const kind = parliamentStageKind();
  if (self.sittingUp && kind === 'sitting') {
    return self.sittingHostsQuestion;
  }
  const questUp = chairmanQuestFlow.live && chairmanQuestFlow.beat !== 'done';
  if (self.questGate !== undefined && questUp && (kind === 'quest' || kind === 'seat')) {
    return true;
  }
  if (b.seat !== undefined && kind === 'seat') {
    return true;
  }
  if (b.grant !== undefined && b.grant.staged !== true && (kind === 'vote' || f.stage === 'paying')) {
    return true;
  }
  if (b.supportPick !== undefined && b.supportPick.staged !== true && kind === 'support' && f.supportBeat !== 'done') {
    return true;
  }
  if (b.bannerPick !== undefined && kind === 'banner' && f.bannerBeat !== 'done') {
    return true;
  }
  return b.delegatePick !== undefined && b.delegatePick.staged !== true && kind === 'delegate' && f.delegateBeat !== 'done';
}

/**
 * WOULD THE OVERVIEW'S DOOR OPEN THE STANDING QUESTION? The same conditions its watchers read, with a FINISHED walk
 * or quest counted as gone (the fold retires them — `retireFinishedFlows`): the quest gate opens only in a
 * Parliament the player walked into, with no walk owed in front of it and no quest flow still running; the seat, a
 * live grant and a live pick always open.
 */
export function overviewServesQuestion(self: ParliamentSectionPort): boolean {
  const b = self.bridge;
  const walkInFront = agendaWalkFlow.owed !== undefined && agendaWalkFlow.beat !== 'done';
  const questRunning = chairmanQuestFlow.live && chairmanQuestFlow.beat !== 'done';
  // (The gate's own level, `questDoorStands`, less the stage this door is about to fold: the two may not disagree —
  //  a fold promised «the door will open it» to an owe that is then dropped.)
  if (self.questGate !== undefined && !self.embedded && !walkInFront && !questRunning && !self.rallyOwedHere) {
    return true;
  }
  return b.seat !== undefined || (b.grant !== undefined && b.grant.staged !== true) ||
    (b.supportPick !== undefined && b.supportPick.staged !== true) || b.bannerPick !== undefined ||
    (b.delegatePick !== undefined && b.delegatePick.staged !== true);
}

/**
 * FOLD A FINISHED STAGE back to the overview through its own close: a support / banner / delegate mode whose beat
 * reads `done` (its `flow-complete` was reported, the conclusion held), the chairmanship flow that has played every
 * beat, a card's walk or rally that has ended. `false` — the stage is still at work: nothing is touched.
 */
export function foldFinishedStage(self: ParliamentSectionPort): boolean {
  const f = parliamentFlow;
  type ModeRef = {closeFinished?: () => void} | undefined;
  switch (f.stage) {
  case 'support':
  case 'banner':
  case 'delegate': {
    const beat = f.stage === 'support' ? f.supportBeat : f.stage === 'banner' ? f.bannerBeat : f.delegateBeat;
    if (beat !== 'done') {
      return false;
    }
    const ref = f.stage === 'support' ? 'supportMode' : f.stage === 'banner' ? 'bannerMode' : 'delegateMode';
    ((self.refs[ref] ?? undefined) as ModeRef)?.closeFinished?.();
    self.closeStage();
    return true;
  }
  case 'quest':
    if (!chairmanQuestFlow.live || chairmanQuestFlow.beat === 'done') {
      self.retireQuestFlow();
      return true;
    }
    return false;
  case 'walk':
    if (!agendaWalkFlow.live || agendaWalkFlow.beat === 'done') {
      self.closeStage();
      return true;
    }
    return false;
  case 'rally':
    if (!neutralRallyFlow.live || neutralRallyFlow.beat === 'done') {
      self.closeStage();
      return true;
    }
    return false;
  default:
    return false;
  }
}

/**
 * A FINISHED walk's record (its beat `done` — the support mode's step, a walk pose that ended) and a finished
 * chairmanship flow still standing as records would keep the quest gate's door shut for good: they are retired
 * here, their holds already consumed (released again — honestly idempotent).
 */
export function retireFinishedFlows(): void {
  if (agendaWalkFlow.owed !== undefined && agendaWalkFlow.beat === 'done') {
    releaseAgendaWalkHolds('walk-retired');
  }
  if (chairmanQuestFlow.live && chairmanQuestFlow.beat === 'done' && parliamentFlow.stage !== 'quest') {
    killChairmanQuestBeats();
    releaseChairmanQuestHolds('quest-retired');
    resetChairmanQuestFlow();
  }
}

/**
 * IS THE WALK RUN `seq` STILL THE ONE PLAYING? (wait graph R5) The run's own record is still the owed one and the
 * flow still plays it — a callback of a run that was released, or replaced by the next queued record, ends nothing.
 */
export function walkRunAlive(seq: number): boolean {
  return agendaWalkFlow.live && agendaWalkFlow.owed?.seq === seq;
}

/** …after a card's walk: the table's receipt plays on the section's own stage before the walk reads «done». */
export function playWalkAnswer(self: ParliamentSectionPort, seq: number, onDone: () => void): void {
  // A run that is no longer the one playing ends nothing (and takes no receipt that belongs to the next walk).
  if (!self.walkRunAlive(seq)) {
    return;
  }
  const answer = tableAnswerOwedTo('walk') ? takeTableAnswer('walk') : undefined;
  if (answer === undefined) {
    onDone();
    return;
  }
  agendaWalkFlow.beat = 'answer';
  self.playHostedAnswer(answer, () => self.walkRunAlive(seq), () => {
    if (self.walkRunAlive(seq)) {
      onDone();
    }
  });
}

/** The chairmanship's teardown without the report (the question door folds a finished flow in place). */
export function retireQuestFlow(self: ParliamentSectionPort): void {
  killChairmanQuestBeats();
  releaseChairmanQuestHolds('quest-closed');
  resetChairmanQuestFlow();
  self.closeStage();
}

export function closeStage(self: ParliamentSectionPort): void {
  killSittingMotion();
  self.walkOwed = false;
  // The retired government zone (a sitting, a quest, a walk park the cursor there) folds onto the tile that
  // replaced it — never a ring on the government plate until the first d-pad press (PL-509).
  if (parliamentFlow.zone === 'government') {
    parliamentFlow.zone = 'ruler';
  }
  parliamentFlow.stage = 'browse';
  setWorkspaceFramePhase('parliament', 'browse');
}
