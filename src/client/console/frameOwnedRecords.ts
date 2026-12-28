/*
 * @console-shared LIVE — console native stands on this file.
 *
 * FRAME-OWNED FLOW RECORDS — the stack's FRAME IDENTITY law (`consoleWorkspaceStack.ts` § FRAME IDENTITY) as a FORM
 * (FREEZE ZERO — issue #212, «a screen that takes the pad and cannot be answered»; CI's browser game 632).
 *
 * THE LAW (the stack states it; the Hydronetwork was the one module under it): a workspace whose FLOW RECORD is module
 * state must be presented by the frame that MADE it and by no other. A later, unrelated frame that adopts the record
 * renders somebody else's stage — «Ⓐ Выполняется» as the only verb, A and B taken and answered with nothing, and not
 * one judge any the wiser: every one of them reads the FRAME, and the frame is new.
 *
 * HOW A RECORD GETS ADOPTED. A hostable surface is ONE component instance, and the shell keeps it mounted through its
 * LEAVE (the frame is out of the stack, the surface still dissolves). The records the instance plays are module state
 * whose reset is the instance's unmount. So for the length of a leave the records of a frame that is GONE still stand
 * — and a frame pushed inside that leave (a plate's A, the wheel, a toast's «open», a hosted step entered again) used
 * to take the instance, and with it everything the old frame had left on stage. Game 632: a rally of neutral delegates
 * hosted in the hand ended, the hand left, the chairman's plate was pressed 700 ms later — and a fresh
 * `parliament:browse` stood for four generations on the rally's stage.
 *
 * THE FORM — a declaration, a stamp, an equality; none of them a timing:
 *
 *  ① A MODULE DECLARES its flow record frame-owned, beside the record, with what «it stands» means and with its OWN
 *     reset: `frameOwnedRecord('parliament', 'neutral-rally', {standing, rest})`. A new record of the workspace is
 *     one more declaration — never a line somebody must remember in the surface's unmount hook, never a row in
 *     another module's list (REVIEW · L15). `tests/console/frameOwnedRecords.spec.ts` holds every module record of a
 *     `parkOwnsFlow` workspace to this (or to a row that says why a frame cannot adopt it).
 *
 *  ② THE RECORD IS STAMPED WITH THE FRAME THAT MADE IT — the stack's own epoch (`workspaceFrameEpoch(kind)`: bumped
 *     only when a frame is genuinely CREATED; a push that updates a frame in place, a park and its restore, a yield to
 *     the board and a nested instrument keep it). The stamp is DERIVED, the way a run is derived from its record
 *     (`deriveFlowRun`): taken on the rising edge of `standing()`, whoever wrote the state — a record has many
 *     writers (the stage machine has dozens), and a stamp written beside each of them is exactly the bookkeeping that
 *     diverges. What is made while NO frame of the kind stands (a surface warming ahead of its frame arms its pose)
 *     is stamped «nobody's» and belongs to the frame that takes the surface (`presentFrameRecords`).
 *
 *  ③ «IS THIS MINE?» IS AN EQUALITY — `frameRecordsAreCurrent(kind)`: every record that stands is the current
 *     frame's (or nobody's yet). The surface's host asks it where it decides whether the mounted instance may render
 *     for the frame in the stack (`parliamentController.parliamentMounted`): while a record of ANOTHER frame stands
 *     the instance is that frame's PICTURE — it plays its leave out, untouched — and the frame in the stack gets a
 *     fresh instance the moment the picture is gone. The old instance's unmount is the records' rest
 *     (`releaseFrameRecords` — each module's own reset); the new one's set-up reads a workspace at rest. A surface
 *     with NOTHING standing has nothing of another frame to present and simply goes on under the next one. The host
 *     that refuses an edge SEALS the verdict (`sealFramePicture`) until the surface is gone: the equality is read at
 *     an instant, a leave lasts.
 *
 * Reactive (the host's computed reads the equality), no DOM, no timers; the stamping watcher is synchronous and only
 * RECORDS.
 */
import {invariantBroken} from '@/client/diagnostics/invariant';
import {effectScope, reactive, watch} from 'vue';
import {sessionState} from '@/client/console/session/consoleSession';
import {WorkspaceFrameKind, workspaceFrameEpoch, workspaceFrameMounted} from '@/client/console/consoleWorkspaceStack';

/** A module flow record of a workspace, as its owner declared it. */
export type FrameOwnedRecord = {
  readonly kind: WorkspaceFrameKind,
  /** The record's name — the same word its run carries in the flow tree, where it has one. */
  readonly label: string,
  /** Does anything of the record stand that a frame MADE — a stage off its rest, a flow playing or played? REACTIVE. */
  standing(): boolean,
  /** The module's own reset: the record is brought to rest, every hold it seeded released. Idempotent. */
  rest(why: string): void,
  /** The frame that is to come and play it, while the record is OWED and not opened yet (its host — not always this kind). */
  owedTo?(): WorkspaceFrameKind | undefined,
};

type Declared = FrameOwnedRecord & {stop(): void};

/** The declarations themselves — filled at import, read by every pass (the page's, like the session-state registry). */
const declared: Array<Declared> = [];

/**
 * WHICH FRAME MADE what stands of each record — `<kind>/<label>` → the epoch of the frame that stood when the record
 * left its rest (absent / 0 = at rest, or made while no frame of the kind stood: nobody's yet). REACTIVE.
 */
const stamps = reactive<Record<string, number>>({});

/**
 * THE SURFACE THAT STANDS IS ANOTHER FRAME'S PICTURE — said by its host at the edge it refused (`sealFramePicture`),
 * true until that surface is GONE (`releaseFrameRecords`). The equality above it is read at an instant; this is what
 * makes the verdict hold for the rest of the leave: a picture that brought its own stage to rest half-way through its
 * dissolve (a beat of its own ending, a fold) would otherwise read «nothing of another frame stands» and be handed
 * to the new frame after all — a surface whose leave has already faded it out. REACTIVE.
 */
const pictures = reactive<Partial<Record<WorkspaceFrameKind, true>>>({});

function resetFrameStamps(): void {
  for (const key of Object.keys(stamps)) {
    delete stamps[key];
  }
  for (const kind of Object.keys(pictures) as Array<WorkspaceFrameKind>) {
    delete pictures[kind];
  }
}

// The game screen is leaving: no surface stands and no frame does (the records themselves are their modules' — each
// has its run or its own declared reset). After the stack (190): no frame, then no stamp.
sessionState('frame-owned-records', resetFrameStamps, 195);

const keyOf = (record: {kind: WorkspaceFrameKind, label: string}): string => `${record.kind}/${record.label}`;

function standingNow(record: FrameOwnedRecord): boolean {
  try {
    return record.standing() === true;
  } catch {
    return false; // a predicate that throws reads as «at rest» — a diagnosis must never break the flow it describes
  }
}

/**
 * DECLARE a flow record frame-owned (at module scope, beside the record). Idempotent by `kind` + `label` (a module
 * evaluated twice — a spec's fresh graph — replaces its own row).
 */
export function frameOwnedRecord(kind: WorkspaceFrameKind, label: string, spec: Pick<FrameOwnedRecord, 'standing' | 'rest' | 'owedTo'>): FrameOwnedRecord {
  const key = keyOf({kind, label});
  // Detached: the watcher is the module's, not a component's that happened to import it first.
  const es = effectScope(true);
  const record: Declared = {kind, label, standing: spec.standing, rest: spec.rest, owedTo: spec.owedTo, stop: () => es.stop()};
  const at = declared.findIndex((row) => row.kind === kind && row.label === label);
  if (at === -1) {
    declared.push(record);
  } else {
    declared[at].stop();
    declared[at] = record;
  }
  es.run(() => {
    // THE STAMP (② above): on the record's rising edge — the frame of the kind that stands NOW made it; with no frame
    // of the kind in the stack it is nobody's yet. On its falling edge the stamp goes with it. Synchronous, and it
    // only records.
    watch(() => standingNow(record), (stands) => {
      if (!stands) {
        delete stamps[key];
      } else {
        stamps[key] = workspaceFrameMounted(kind) ? workspaceFrameEpoch(kind) : 0;
      }
    }, {immediate: true, flush: 'sync'});
  });
  return record;
}

/** Every declared record (of one kind, or of all) — the guard's and a diagnostic's reading. */
export function frameOwnedRecords(kind?: WorkspaceFrameKind): ReadonlyArray<FrameOwnedRecord> {
  return kind === undefined ? [...declared] : declared.filter((record) => record.kind === kind);
}

/**
 * THE FRAME A RECORD WAITED FOR IS NOT COMING: it stood off the screen and was dropped with its phase. A record owed to it has nobody left to play it, and what it
 * holds back would stand to the ceiling — the pilot's game 315210: a sitting folded for the board, Minority Representation played on another device, the walk
 * seeded for the folded Parliament, and the rating with every notice behind it held for thirty-five seconds. Returns the labels it brought to rest.
 */
export function restRecordsOwedTo(kinds: ReadonlyArray<WorkspaceFrameKind>, why: string): Array<string> {
  const owed = declared.filter((record) => {
    const host = record.owedTo?.();
    return host !== undefined && kinds.includes(host);
  });
  owed.forEach((record) => record.rest(why));
  return owed.map((record) => record.label);
}

/** The epoch of the frame that made what stands of `record` (0 = at rest, or nobody's yet). REACTIVE. */
export function frameRecordStamp(record: {kind: WorkspaceFrameKind, label: string}): number {
  return stamps[keyOf(record)] ?? 0;
}

/**
 * THE EQUALITY: is everything that stands of `kind`'s records the CURRENT frame's to present (or nobody's yet)? False
 * exactly while a record ANOTHER frame made still stands — the surface that plays it is then that frame's picture, in
 * its leave or under a frame replaced in place, and never the surface of the frame in the stack. REACTIVE.
 */
export function frameRecordsAreCurrent(kind: WorkspaceFrameKind): boolean {
  if (pictures[kind] === true) {
    return false;
  }
  const epoch = workspaceFrameEpoch(kind);
  for (const record of declared) {
    if (record.kind !== kind || !standingNow(record)) {
      continue;
    }
    const stamp = frameRecordStamp(record);
    if (stamp !== 0 && stamp !== epoch) {
      return false;
    }
  }
  return true;
}

/** The records of `kind` that stand under ANOTHER frame's stamp — `label@epoch`, for a line or a spec. */
export function foreignFrameRecords(kind: WorkspaceFrameKind): Array<string> {
  const epoch = workspaceFrameEpoch(kind);
  return declared
    .filter((record) => record.kind === kind && standingNow(record) && frameRecordStamp(record) !== 0 && frameRecordStamp(record) !== epoch)
    .map((record) => `${record.label}@${frameRecordStamp(record)}`);
}

/**
 * THE HOST REFUSED AN EDGE OF ANOTHER FRAME (the surface that stands plays a record that frame did not make, and it is
 * in its leave): the surface is SEALED as its own frame's picture — it does not come back, whatever its records do
 * for the rest of the dissolve. Lifted by the surface's unmount (`releaseFrameRecords`), and with the session.
 */
export function sealFramePicture(kind: WorkspaceFrameKind): void {
  pictures[kind] = true;
}

/**
 * THE SURFACE IS GONE, AND A SUCCESSOR ALREADY STANDS FOR THE KIND (its set-up ran first — a Vapor `onUnmounted` is a
 * post-render effect): nothing of the records is this surface's to bring to rest — what stands is the successor's, and
 * its own set-up already rested whatever another frame had left (`presentFrameRecords`) — but the picture it was is
 * gone all the same.
 */
export function liftFramePicture(kind: WorkspaceFrameKind): void {
  delete pictures[kind];
}

/**
 * THE SURFACE TAKES ITS FRAME (its set-up under a frame, a warm mount's unveil): what stands and is nobody's yet — a
 * pose armed ahead of the frame — becomes the current frame's; a record ANOTHER frame made and left standing is
 * brought to rest first, by its module's own reset, so the frame that takes the surface reads a workspace at rest.
 * Returns the labels it rested (none on every healthy road: a surface of another frame is unmounted before a new one
 * is set up — this is the law, not the route).
 */
export function presentFrameRecords(kind: WorkspaceFrameKind, why: string): Array<string> {
  const epoch = workspaceFrameEpoch(kind);
  const rested: Array<string> = [];
  for (const record of declared) {
    if (record.kind !== kind || !standingNow(record)) {
      continue;
    }
    const stamp = frameRecordStamp(record);
    if (stamp === 0) {
      if (workspaceFrameMounted(kind)) {
        stamps[keyOf(record)] = epoch;
      }
    } else if (stamp !== epoch) {
      record.rest(why);
      rested.push(record.label);
    }
  }
  return rested;
}

/**
 * THE SURFACE IS GONE (its unmount): nothing of `kind`'s records stands any more — whatever its frame left on stage is
 * brought to rest by its module's own reset. (A record merely OWED to a frame that is coming — seeded by an answer,
 * never opened — is not «standing»: it is that frame's own.) Returns the labels it rested.
 */
export function releaseFrameRecords(kind: WorkspaceFrameKind, why: string): Array<string> {
  const rested: Array<string> = [];
  for (const record of declared) {
    if (record.kind !== kind || !standingNow(record)) {
      continue;
    }
    // (A reset that throws is said and the pass goes on: the seal below must be lifted whatever one module did — a
    //  kind left sealed with no instance is a surface nothing can mount again.)
    try {
      record.rest(why);
      rested.push(record.label);
    } catch (error) {
      invariantBroken(`frame-record:${record.label}`, `its reset threw while the record was brought to rest (${why}) — ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  // …and with the surface gone there is no picture any more: the frame in the stack may have a fresh one.
  delete pictures[kind];
  return rested;
}
