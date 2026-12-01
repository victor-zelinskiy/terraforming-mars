/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A STEP ON ITS LEAVE — its result goes home and is read, and it has nothing left to ask. «A hosted step's leave is a
 * beat, whichever step it is» (`hostedStepLeaving`, #239) is read by the phase its frame REALLY stands in, and a step
 * whose frame says «committed» all the way out was «a step standing over the next question» on a healthy screen: the
 * colonies over the opening's payment, 1 432 ms in eleven tables of the search pass on `f3ff215547`.
 *
 * REPORTED, never written to the frame's record. A phase written there ABSORBS the pad, and a step can be asked again
 * while it leaves: the question that came back to it would stand in a frame that takes no press. A report
 * (`workspaceBeatStall.reportSurfaceBeat` — the channel of a surface whose phase is derived) is read by every judge and
 * gates nothing. A leave that never ends is still named: the beat stall's guard reads the same reports.
 *
 * Owned by a scope (a leave cannot outlive it) and COUNTED: two parts of one leave hand over to each other in one
 * stretch, and the report stands from the first one's start to the last one's end.
 */
import type {FlowScope} from '@/client/console/kernel/flowScope';
import {reportSurfaceBeat} from '@/client/console/workspaceBeatStall';
import type {WorkspaceFrameKind} from '@/client/console/consoleWorkspaceStack';

const leaving = new Map<WorkspaceFrameKind, number>();

/** `kind`'s step is on its leave, from now until the returned end (idempotent), or the end of `owner`. */
export function beginStepLeave(kind: WorkspaceFrameKind, owner: FlowScope): () => void {
  let standing = true;
  let forget: () => void = () => undefined;
  const end = (): void => {
    if (!standing) {
      return;
    }
    standing = false;
    forget();
    const left = (leaving.get(kind) ?? 1) - 1;
    if (left > 0) {
      leaving.set(kind, left);
    } else {
      leaving.delete(kind);
      reportSurfaceBeat(kind, undefined);
    }
  };
  leaving.set(kind, (leaving.get(kind) ?? 0) + 1);
  reportSurfaceBeat(kind, 'completing');
  forget = owner.defer(end);
  return end;
}
