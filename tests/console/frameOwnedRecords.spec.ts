import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {computed, reactive} from 'vue';
import {resetFlowKernel} from '@/client/console/kernel/flowScope';
import {beginConsoleSession, leaveConsoleSession, resetConsoleSession} from '@/client/console/session/consoleSession';
import {
  enterWorkspace, goBoardHome, popWorkspaceFrame, pushWorkspaceFrame, resetWorkspaceStack, WORKSPACE_FRAME_KINDS, workspaceFrameEpoch,
  WorkspaceFrameKind, workspaceKindSpec, collapseWorkspaceStack, restoreWorkspaceStack,
} from '@/client/console/consoleWorkspaceStack';
import {
  foreignFrameRecords, frameOwnedRecord, frameOwnedRecords, frameRecordsAreCurrent, frameRecordStamp, presentFrameRecords, releaseFrameRecords,
  liftFramePicture, sealFramePicture, restRecordsOwedTo,
} from '@/client/console/frameOwnedRecords';

/**
 * FRAME IDENTITY AS A FORM (`src/client/console/frameOwnedRecords.ts` — FREEZE ZERO, issue #212: «a screen that takes
 * the pad and cannot be answered»; CI's browser game 632).
 *
 * The stack states the law (`consoleWorkspaceStack.ts` § FRAME IDENTITY): a workspace whose flow record is module state
 * must be presented by the frame that MADE it and by no other. One module was under it (the Hydronetwork, with a stamp
 * of its own); the Parliament was `parkOwnsFlow` and unstamped, and a frame pushed inside the leave of the frame before
 * it presented that frame's stage for the rest of the game.
 *
 * Part 1 is the law, on records of this spec's own: stamped with the frame that made them (derived — on the rising
 * edge of «it stands», whoever wrote the state), an equality on the stack's epoch, brought to rest by the module's own
 * reset. Part 2 is the guard of the FORM — the worklist that keeps the next record and the next workspace under it.
 */

/** The kind this spec's own records are declared for — a workspace no product module declares a record of. */
const KIND: WorkspaceFrameKind = 'awards';

/** A module flow record, as a product module keeps one: a stage, off its rest while a flow plays — many writers. */
const flow = reactive({stage: 'browse', rests: [] as Array<string>});
const stage = frameOwnedRecord(KIND, 'spec-stage', {
  standing: () => flow.stage !== 'browse',
  rest: (why) => {
    flow.stage = 'browse';
    flow.rests.push(why);
  },
});
/** …and an OUTCOME: seeded by an answer before any frame stands (`owed`), «standing» only once a surface plays it. */
const outcome = reactive({owed: false, live: false, rests: 0});
const played = frameOwnedRecord(KIND, 'spec-outcome', {
  standing: () => outcome.live,
  rest: () => {
    outcome.owed = false;
    outcome.live = false;
    outcome.rests++;
  },
});

describe('frame-owned flow records · a record is presented by the frame that made it, and by no other', () => {
  beforeEach(() => {
    resetFlowKernel();
    resetConsoleSession();
    resetFlowKernel();
    resetWorkspaceStack();
    beginConsoleSession();
    Object.assign(flow, {stage: 'browse', rests: []});
    Object.assign(outcome, {owed: false, live: false, rests: 0});
  });
  afterEach(() => {
    Object.assign(flow, {stage: 'browse', rests: []});
    Object.assign(outcome, {owed: false, live: false, rests: 0});
    resetWorkspaceStack();
    resetConsoleSession();
  });

  it('THE STAMP IS DERIVED — a record that leaves its rest is stamped with the frame that stands, whoever wrote it; back at rest it carries none', () => {
    expect(frameRecordStamp(stage)).to.equal(0);
    expect(frameRecordsAreCurrent(KIND), 'nothing stands: nothing of another frame to present').to.equal(true);
    enterWorkspace(KIND);
    flow.stage = 'vote'; // any writer — no line beside it remembers a stamp
    expect(frameRecordStamp(stage), 'the stack\'s own epoch').to.equal(workspaceFrameEpoch(KIND));
    expect(frameRecordsAreCurrent(KIND)).to.equal(true);
    flow.stage = 'landed'; // the stage moves on WITHOUT passing its rest: the frame that made it is the same
    expect(frameRecordStamp(stage)).to.equal(workspaceFrameEpoch(KIND));
    flow.stage = 'browse';
    expect(frameRecordStamp(stage), 'at rest: nobody\'s').to.equal(0);
  });

  it('THE CLASS (game 632) — a frame pushed while a record of the frame before it still stands is ANOTHER frame: the equality says so, by identity', () => {
    enterWorkspace(KIND);
    flow.stage = 'rally'; // the flow the frame played, left standing at its end (the surface leaves WITH its stage)
    const made = workspaceFrameEpoch(KIND);
    goBoardHome(); // the frame is gone; the surface plays its leave — and its record still stands
    expect(frameRecordsAreCurrent(KIND), 'no new frame yet: the record is still its own frame\'s').to.equal(true);
    enterWorkspace(KIND); // a plate's A, the wheel, a toast's «open» — inside the leave
    expect(workspaceFrameEpoch(KIND), 'a frame was genuinely created').to.equal(made + 1);
    expect(frameRecordsAreCurrent(KIND), 'the record on stage is not the frame\'s in the stack').to.equal(false);
    expect(foreignFrameRecords(KIND)).to.deep.equal([`spec-stage@${made}`]);
    expect(flow.stage, 'nothing is rested under the leaving surface — its picture plays out').to.equal('rally');
    // …the leave ends, the surface unmounts: its records are brought to rest by their own resets.
    expect(releaseFrameRecords(KIND, 'unmount')).to.deep.equal(['spec-stage']);
    expect(flow.stage).to.equal('browse');
    expect(flow.rests).to.deep.equal(['unmount']);
    expect(frameRecordsAreCurrent(KIND), 'a fresh surface may stand for the new frame').to.equal(true);
    // …and what THAT surface makes is the new frame's.
    flow.stage = 'quest';
    expect(frameRecordStamp(stage)).to.equal(made + 1);
    expect(frameRecordsAreCurrent(KIND)).to.equal(true);
  });

  it('the equality is REACTIVE — a computed that decides presence follows the push and the rest', () => {
    const current = computed(() => frameRecordsAreCurrent(KIND));
    enterWorkspace(KIND);
    flow.stage = 'landed';
    expect(current.value).to.equal(true);
    goBoardHome();
    expect(current.value, 'its frame left; no other came').to.equal(true);
    enterWorkspace(KIND);
    expect(current.value, 'the epoch moved under the stamp').to.equal(false);
    releaseFrameRecords(KIND, 'unmount');
    expect(current.value, 'the record is at rest').to.equal(true);
  });

  it('A SURFACE AT REST HAS NOTHING OF ANOTHER FRAME — it goes on under the next frame, and what it makes then is that frame\'s (no race, no re-stamp)', () => {
    enterWorkspace(KIND);
    goBoardHome();
    enterWorkspace(KIND); // the overview left by B and opened again inside its dissolve; the wheel on the screen one stands in
    expect(frameRecordsAreCurrent(KIND)).to.equal(true);
    flow.stage = 'quest'; // a door of the surface opens under the new frame
    expect(frameRecordStamp(stage)).to.equal(workspaceFrameEpoch(KIND));
    expect(frameRecordsAreCurrent(KIND), 'made under the frame that stands').to.equal(true);
  });

  it('THE LAW HAS NO ROUTE — a surface that takes a frame while another frame\'s record still stands rests it first, by the module\'s own reset', () => {
    enterWorkspace(KIND);
    flow.stage = 'landed';
    goBoardHome();
    enterWorkspace(KIND);
    // (No unmount came in between — the road the shell does not take; the law holds anyway.)
    expect(presentFrameRecords(KIND, 'new-frame')).to.deep.equal(['spec-stage']);
    expect(flow.stage, 'the new frame reads a workspace at rest').to.equal('browse');
    expect(flow.rests).to.deep.equal(['new-frame']);
    expect(frameRecordsAreCurrent(KIND)).to.equal(true);
  });

  it('THE VERDICT IS SEALED FOR THE LEAVE — a picture whose own stage came to rest half-way through its dissolve is still a picture, until it is gone', () => {
    enterWorkspace(KIND);
    flow.stage = 'sitting';
    goBoardHome();
    enterWorkspace(KIND); // the edge the host refuses …
    expect(frameRecordsAreCurrent(KIND)).to.equal(false);
    sealFramePicture(KIND); // … and seals
    flow.stage = 'browse'; // a beat of the picture's own ends, a stage folds — inside the dissolve
    expect(frameRecordsAreCurrent(KIND), 'read at an instant the records are at rest; the leave lasts').to.equal(false);
    expect(releaseFrameRecords(KIND, 'unmount'), 'nothing stood any more').to.deep.equal([]);
    expect(frameRecordsAreCurrent(KIND), 'the surface is gone: the frame may have a fresh one').to.equal(true);
  });

  it('A SUCCESSOR ALREADY STANDS when the picture goes (a Vapor teardown is post-render): the picture is lifted, and what stands is RESTED BY NOBODY', () => {
    enterWorkspace(KIND);
    flow.stage = 'sitting'; // the successor's own stage, opened at its set-up
    sealFramePicture(KIND); // a seal the leaving picture left behind
    expect(frameRecordsAreCurrent(KIND)).to.equal(false);
    liftFramePicture(KIND);
    expect(frameRecordsAreCurrent(KIND), 'the picture is gone').to.equal(true);
    expect(flow.stage, 'the successor\'s stage stands — the lift rests nothing').to.equal('sitting');
    expect(flow.rests).to.deep.equal([]);
  });

  it('…and the seal goes with the session too', () => {
    sealFramePicture(KIND);
    expect(frameRecordsAreCurrent(KIND)).to.equal(false);
    leaveConsoleSession();
    expect(frameRecordsAreCurrent(KIND)).to.equal(true);
  });

  it('the SAME frame keeps its records: updated in place, parked and restored, under a nested instrument (the epoch does not move)', () => {
    enterWorkspace(KIND);
    flow.stage = 'vote';
    const epoch = workspaceFrameEpoch(KIND);
    const frame = {kind: KIND, subject: '', stage: 'step', phase: 'committed' as const, serves: [], anchor: {type: 'always' as const}};
    pushWorkspaceFrame(frame); // a same-kind push UPDATES the frame in place
    expect(workspaceFrameEpoch(KIND)).to.equal(epoch);
    expect(frameRecordsAreCurrent(KIND)).to.equal(true);
    collapseWorkspaceStack(); // «свернуть» …
    restoreWorkspaceStack(); // … and back
    expect(frameRecordsAreCurrent(KIND), 'a parked frame restored is the same frame').to.equal(true);
    pushWorkspaceFrame({...frame, nest: true});
    expect(workspaceFrameEpoch(KIND), 'a nested instrument borrows the screen — it never owns the kind\'s records').to.equal(epoch);
    expect(frameRecordsAreCurrent(KIND)).to.equal(true);
    popWorkspaceFrame('spec');
    expect(presentFrameRecords(KIND, 'again'), 'its own frame presenting again rests nothing').to.deep.equal([]);
    expect(flow.stage).to.equal('vote');
  });

  it('what is made while NO frame of the kind stands is nobody\'s yet — a warm mount\'s armed pose — and the frame that takes the surface takes it', () => {
    flow.stage = 'support'; // armed by a surface mounted ahead of its frame
    expect(frameRecordStamp(stage), 'no frame stands: nobody\'s').to.equal(0);
    enterWorkspace(KIND); // the frame is pushed; the surface is unveiled
    expect(frameRecordsAreCurrent(KIND), 'nobody\'s is never «another frame\'s»').to.equal(true);
    expect(presentFrameRecords(KIND, 'unveil'), 'kept, never rested').to.deep.equal([]);
    expect(flow.stage).to.equal('support');
    expect(frameRecordStamp(stage), 'taken by the frame the surface stands for').to.equal(workspaceFrameEpoch(KIND));
  });

  it('a record merely OWED to the next frame is not «standing»: the instance that is going does not take it down', () => {
    enterWorkspace(KIND);
    flow.stage = 'rally';
    outcome.live = true;
    goBoardHome();
    outcome.live = false; // the played outcome ended with its surface's teardown …
    outcome.owed = true; // … and the next answer's record was seeded — for the frame that is about to be pushed
    enterWorkspace(KIND);
    expect(releaseFrameRecords(KIND, 'unmount')).to.deep.equal(['spec-stage']);
    expect(outcome.owed, 'owed, never opened: the coming frame\'s own').to.equal(true);
    expect(outcome.rests).to.equal(0);
    expect(frameRecordStamp(played)).to.equal(0);
  });

  /*
   * …BUT A FRAME THAT WILL NOT COME TAKES ITS DEBTS WITH IT (the pilot's game 315210): a sitting folded for the board is dropped with its phase, and a walk seeded
   * for it held the rating and every notice behind it for thirty-five seconds, with nobody left to play it.
   */
  it('a record owed to a frame that was dropped is brought to rest — by its host, once; what is owed to another, or already on stage, is left alone', () => {
    const rested: Array<string> = [];
    const owedTo: Record<string, WorkspaceFrameKind | undefined> = {here: 'parliament', nested: 'hand', played: undefined};
    for (const label of Object.keys(owedTo)) {
      frameOwnedRecord('parliament', `spec-owed-${label}`, {
        standing: () => false,
        rest: (why) => {
          owedTo[label] = undefined;
          rested.push(`${label}: ${why}`);
        },
        owedTo: () => owedTo[label],
      });
    }
    expect(restRecordsOwedTo(['hydro'], 'gone'), 'nobody waited for that one').to.deep.equal([]);
    expect(restRecordsOwedTo(['parliament'], 'gone')).to.deep.equal(['spec-owed-here']);
    expect(restRecordsOwedTo(['parliament'], 'gone'), 'at rest it is owed to nobody').to.deep.equal([]);
    expect(restRecordsOwedTo(['hand', 'colonies'], 'gone'), 'the host of the walk, not the kind of the record').to.deep.equal(['spec-owed-nested']);
    expect(rested).to.deep.equal(['here: gone', 'nested: gone']);
  });

  it('the game screen leaving lifts every stamp (the declared session state): none survives into the next game', () => {
    enterWorkspace(KIND);
    flow.stage = 'sitting';
    expect(frameRecordStamp(stage)).to.not.equal(0);
    leaveConsoleSession();
    expect(frameRecordStamp(stage)).to.equal(0);
    expect(frameRecordsAreCurrent(KIND)).to.equal(true);
  });

  it('a declaration is idempotent by kind and label (a module evaluated twice replaces its own row — and its watcher)', () => {
    const before = frameOwnedRecords(KIND).length;
    frameOwnedRecord(KIND, 'spec-outcome', {standing: () => outcome.live, rest: () => {
      outcome.owed = false;
      outcome.live = false;
      outcome.rests++;
    }});
    expect(frameOwnedRecords(KIND).length).to.equal(before);
    enterWorkspace(KIND);
    outcome.live = true;
    expect(frameRecordStamp(played), 'the replaced declaration stamps').to.equal(workspaceFrameEpoch(KIND));
  });
});

/*
 * ── THE GUARD OF THE FORM ────────────────────────────────────────────────────────────────────────────────────────────
 *
 * A workspace that declares `parkOwnsFlow` says «my flow record is module state that outlives my frame». Two things
 * must then be true of it, and both are read off the sources here — a red prints the worklist (CLAUDE.md invariant 11):
 *
 *  ① THE SURFACE asks «is this frame mine?» by IDENTITY — `IDENTITY` names where (the needles are the proof that the
 *     row still describes the code). A new `parkOwnsFlow` workspace has no row and fails until it says how.
 *  ② EVERY MODULE RECORD of the workspace's flow directories is classified in `RECORDS`:
 *       · `frame`  — stamped with its frame's epoch: declared `frameOwnedRecord('<kind>', …)` (the declaration names
 *                    the record), or carrying a stamp of its own compared with `workspaceFrameEpoch('<kind>')`;
 *       · anything else says WHY a frame cannot adopt it — one of the reasons below, in the row.
 *     A record added to the directory is unclassified and fails; a row whose record is gone fails too.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (file: string): string => fs.readFileSync(path.join(ROOT, file), 'utf8');

/** WHY a module record of a `parkOwnsFlow` workspace is not stamped — the closed list of reasons. */
const WHY = {
  /** Published by the mounted surface for the shell to read, retracted by its unmount: it has no life of its own. */
  mirror: 'a mirror the mounted surface publishes for the shell (the bar\'s contract, the zones standing) — written by the instance, retracted by its unmount',
  /**
   * Seeded by an ANSWER (the transport's apply block), consumed by a director's beats: the answer's debt to whoever
   * plays it. A frame does not make it and cannot be misled by it — stale, it is a counter that ticks late.
   */
  answer: 'a display hold / an owed beat seeded by an ANSWER and consumed by a director — keyed by its own unit (a sitting, a record\'s serial), released by its beats, the surface\'s teardown or the session; no frame makes it',
  /** A director's motion state or an inner step's cursor of the MOUNTED instance — its teardown resets it. */
  instance: 'presentation state of the mounted instance (a director\'s motion, an inner step\'s cursor) — reset by that instance\'s teardown, and an instance presents ONE frame (the surface\'s frame identity)',
  /** Its lifetime is a run of its own, opened by the door that asked and ended by the answer. */
  run: 'a pick bridge\'s record: its lifetime is its own run (`createFlowRun` — opened by the door that asked, ended by the pick\'s resolve / cancel, `orphaned` with the session)',
} as const;

type RecordRow = 'frame' | (typeof WHY)[keyof typeof WHY];

/** kind → where its surface asks frame identity: each needle must still be in its file. */
const IDENTITY: Readonly<Partial<Record<WorkspaceFrameKind, {how: string, needles: ReadonlyArray<{file: string, text: string}>}>>> = {
  parliament: {
    how: 'the section INSTANCE is its frame\'s: it stamps the kind at its set-up / unveil and frees it at its unmount; the shell renders it for the frame in the stack only while the stamp is that frame\'s epoch, and refuses an edge of another frame inside its leave',
    needles: [
      {file: 'src/client/console/shell/parliamentController.ts', text: 'return !frameRecordsAreCurrent(\'parliament\');'},
      {file: 'src/client/console/shell/parliamentController.ts', text: '(parliamentShown.value && !parliamentSectionForeign.value) || parliamentLeaving.value || parliamentWarm.value'},
      {file: 'src/client/console/shell/parliamentController.ts', text: 'if (parliamentLeaving.value && parliamentSectionForeign.value) {\n      sealFramePicture(\'parliament\');'},
      // …and a frame that stands in the picture's OWN place ends that leave at once (never a fade to an empty stage).
      {file: 'src/client/console/shell/parliamentController.ts', text: '(parliamentEmbedTarget.value ?? \'\') === parliamentEmbedLatch.value) {\n        endParliamentLeaveNow?.();\n      }\n      return;'},
      {file: 'src/client/components/console/ConsoleParliamentSection.vue', text: 'presentFrameRecords(\'parliament\', \'mount\')'},
      {file: 'src/client/components/console/ConsoleParliamentSection.vue', text: 'presentFrameRecords(\'parliament\', \'unveil\')'},
      {file: 'src/client/components/console/ConsoleParliamentSection.vue', text: 'releaseFrameRecords(\'parliament\', \'unmount\')'},
    ],
  },
  hydro: {
    how: 'the commit record carries its own stamp (`frameEpoch`): the section presents it only while `hydroFlowIsOwnedByCurrentFrame()`, and folds an orphan at its mount',
    needles: [
      {file: 'src/client/console/hydroFlow/consoleHydroFlow.ts', text: 'hydroFlowState.frameEpoch === workspaceFrameEpoch(\'hydro\')'},
      {file: 'src/client/components/console/ConsoleHydroSection.vue', text: 'return flow.commit === undefined || hydroFlowIsOwnedByCurrentFrame();'},
    ],
  },
};

/** kind → the directories its module flow records live in. */
const FLOW_DIRS: Readonly<Partial<Record<WorkspaceFrameKind, ReadonlyArray<string>>>> = {
  parliament: ['src/client/console/parliament'],
  hydro: ['src/client/console/hydroFlow'],
};

/** kind → file (in its flow directories) → record → `frame`, or why not. */
const RECORDS: Readonly<Partial<Record<WorkspaceFrameKind, Readonly<Record<string, Readonly<Record<string, RecordRow>>>>>>> = {
  parliament: {
    'consoleParliamentFlow.ts': {parliamentFlow: 'frame', consoleParliamentUi: WHY.mirror},
    'consoleChairmanQuest.ts': {chairmanQuestFlow: 'frame'},
    'chairmanQuestDirector.ts': {runStands: WHY.instance},
    'agendaWalk.ts': {agendaWalkFlow: 'frame'},
    'neutralRally.ts': {neutralRallyFlow: 'frame'},
    'agendaReaction.ts': {careerPause: WHY.answer},
    'agendaWalkDirector.ts': {agendaWalkMotion: WHY.instance},
    // (Reactive since the wall-poll worklist: the enactment's tail waits on its edges.)
    'allianceImpulse.ts': {allianceImpulseState: WHY.answer},
    'bannerCubeScene.ts': {bannerCubeState: WHY.answer},
    'bannerCubeStage.ts': {bannerCubeStage: WHY.instance},
    'careerGrantBeat.ts': {careerGrantState: WHY.answer},
    'consoleResolutionPayout.ts': {pickPayoutLanding: WHY.answer},
    'delegateRemoval.ts': {delegateRemovalFlow: WHY.answer},
    'parliamentDisplayHolds.ts': {parliamentHolds: WHY.answer},
    'parliamentDraw.ts': {parliamentDrawState: WHY.answer},
    'parliamentEffectsHost.ts': {parliamentEffectsHost: WHY.instance},
    'parliamentFlights.ts': {parliamentFlights: WHY.instance},
    'parliamentRewardBeat.ts': {parliamentRewardState: WHY.answer, answering: WHY.answer, answersFlying: WHY.answer},
    'parliamentRivalVotes.ts': {rivalVotes: WHY.answer},
    'parliamentWorldBeat.ts': {parliamentWorldBeatState: WHY.answer},
    'questCeremony.ts': {questCeremonyState: WHY.answer},
    'rulingChangeDraw.ts': {rulingChangeDrawState: WHY.answer},
    'sittingDirector.ts': {sittingMotion: WHY.instance},
    'sittingPayoutDetailsState.ts': {sittingPayoutDetails: WHY.instance},
    'sittingRise.ts': {sittingRiseState: WHY.answer},
    // (The walk a sitting's view owes, keyed by its own unit — the sitting's generation and serial: a new sitting never
    //  reads an old walk; the view is the applied one an answer brought — both reset with the session, #260.)
    'sittingWalkOwed.ts': {sittingWalkState: WHY.answer, sittingView: WHY.answer},
    'supportDiscard.ts': {supportDiscardFlow: WHY.answer},
    'tableAnswerBeat.ts': {tableAnswerState: 'frame'},
    'tableReceiptBeat.ts': {tableReceiptState: WHY.answer},
  },
  hydro: {
    'consoleHydroFlow.ts': {hydroFlowState: 'frame'},
    'deltaBlockadeEntry.ts': {deltaBlockadePickState: WHY.run, blockadeExecutionState: WHY.run},
    'deltaEspionageEntry.ts': {deltaEspionagePickState: WHY.run},
    'deltaRewardEntry.ts': {deltaRewardPickState: WHY.run},
  },
};

/** The top-level reactive records of one module: `[export] const <name> = reactive / ref / shallowRef / shallowReactive(`. */
function moduleRecords(source: string): Array<string> {
  return [...source.matchAll(/^(?:export )?const ([A-Za-z0-9_]+) = (?:reactive|ref|shallowRef|shallowReactive)\b/gm)].map((m) => m[1]);
}

/** Every `frameOwnedRecord('<kind>', …)` declaration of a directory, whole (to its closing `});`). */
function declarations(dir: string, kind: string): Array<string> {
  const out: Array<string> = [];
  for (const name of fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.ts'))) {
    const source = read(`${dir}/${name}`);
    const open = `frameOwnedRecord('${kind}',`;
    for (let at = source.indexOf(open); at !== -1; at = source.indexOf(open, at + 1)) {
      const end = source.indexOf('\n});', at);
      out.push(source.slice(at, end === -1 ? at + 600 : end));
    }
  }
  return out;
}

describe('frame-owned flow records · the guard of the form (every `parkOwnsFlow` workspace, every module record of its flow)', () => {
  const kinds = WORKSPACE_FRAME_KINDS.filter((kind) => workspaceKindSpec(kind).parkOwnsFlow === true);

  it('the guard has something to guard: the Parliament and the Hydronetwork declare `parkOwnsFlow`', () => {
    expect([...kinds].sort()).to.deep.equal(['hydro', 'parliament']);
  });

  it('① every `parkOwnsFlow` workspace says WHERE its surface asks «is this frame mine?» — and the code still says it', () => {
    const problems: Array<string> = [];
    for (const kind of kinds) {
      const row = IDENTITY[kind];
      if (row === undefined) {
        problems.push(`«${kind}» declares parkOwnsFlow and has no row in IDENTITY: say how its surface is kept from presenting another frame's flow record (frameOwnedRecords.ts)`);
        continue;
      }
      for (const needle of row.needles) {
        if (!read(needle.file).replace(/\r\n/g, '\n').includes(needle.text)) {
          problems.push(`«${kind}»: ${needle.file} no longer contains «${needle.text.replace(/\n\s*/g, ' ⏎ ')}» — the frame-identity check moved or is gone (${row.how})`);
        }
      }
    }
    for (const kind of Object.keys(IDENTITY) as Array<WorkspaceFrameKind>) {
      if (!kinds.includes(kind)) {
        problems.push(`«${kind}» has a row in IDENTITY and no longer declares parkOwnsFlow — drop the row`);
      }
    }
    expect(problems, problems.join('\n')).to.deep.equal([]);
  });

  it('② every module record of its flow directories is stamped with its frame\'s epoch — or says why a frame cannot adopt it', () => {
    const problems: Array<string> = [];
    for (const kind of kinds) {
      const dirs = FLOW_DIRS[kind];
      const rows = RECORDS[kind] ?? {};
      if (dirs === undefined) {
        problems.push(`«${kind}» declares parkOwnsFlow and names no flow directory in FLOW_DIRS`);
        continue;
      }
      const seen = new Set<string>();
      const declared = dirs.flatMap((dir) => declarations(dir, kind));
      for (const dir of dirs) {
        for (const name of fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.ts')).sort()) {
          const source = read(`${dir}/${name}`);
          for (const record of moduleRecords(source)) {
            seen.add(`${name}:${record}`);
            const row = rows[name]?.[record];
            if (row === undefined) {
              problems.push(`${dir}/${name}: «${record}» is a module record of «${kind}» with no row — declare it frameOwnedRecord('${kind}', …) beside the record, or add it to RECORDS with the reason a frame cannot adopt it`);
              continue;
            }
            if (row !== 'frame') {
              continue;
            }
            // STAMPED: a declaration that names the record (its `standing` / `rest` read it), or a stamp of its own.
            const byDeclaration = declared.some((text) => new RegExp(`\\b${record}\\b`).test(text));
            const ownStamp = /\bframeEpoch\b/.test(source) && source.includes(`workspaceFrameEpoch('${kind}')`);
            if (!byDeclaration && !ownStamp) {
              problems.push(`${dir}/${name}: «${record}» is listed as frame-owned and nothing stamps it — no frameOwnedRecord('${kind}', …) names it, and its module compares no stamp with workspaceFrameEpoch('${kind}')`);
            }
          }
        }
      }
      for (const [file, records] of Object.entries(rows)) {
        for (const record of Object.keys(records)) {
          if (!seen.has(`${file}:${record}`)) {
            problems.push(`RECORDS.${kind}['${file}'].${record}: no such module record any more — drop the row`);
          }
        }
      }
    }
    expect(problems, `${problems.length} record(s) need attention:\n${problems.join('\n')}`).to.deep.equal([]);
  });

  it('…and a declaration is made for a workspace that owns its flow (never a stray kind)', () => {
    const stray: Array<string> = [];
    for (const kind of Object.keys(FLOW_DIRS) as Array<WorkspaceFrameKind>) {
      for (const dir of FLOW_DIRS[kind] ?? []) {
        for (const name of fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.ts'))) {
          for (const m of read(`${dir}/${name}`).matchAll(/frameOwnedRecord\('([a-z-]+)',\s*'([a-z-]+)'/g)) {
            if (m[1] !== kind) {
              stray.push(`${dir}/${name}: «${m[2]}» is declared for «${m[1]}» inside the flow directory of «${kind}»`);
            }
          }
        }
      }
    }
    expect(stray, stray.join('\n')).to.deep.equal([]);
  });
});
