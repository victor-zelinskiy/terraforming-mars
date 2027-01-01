// «Мои кампании» — the PURE list view-model (no Vue, no DOM; spec'd under the
// server runner like campaignMapModel). One campaign = one row; the split,
// the sort, the multi-source merge and every label key are decided here so
// the component and the menu's command bar read the same answers.
//
// MULTI-SOURCE (LAN, host-as-server): the list is fed by the app's OWN server
// plus every LAN host the lobby model has verified — a guest sees the
// campaign they were seated into on another couch. A row therefore names its
// SOURCE (host label + endpoint, what entering the map pins to) and its
// liveness (`stale` mirrors the lobby source's status — campaigns never run
// their own probing engine).

import {CampaignSummaryModel, CampaignViewerState} from '../../../common/campaign/CampaignSummary';
import {ServerEndpoint} from '../../utils/serverEndpoints';

export type CampaignsTab = 'active' | 'completed';

/** One list row: a campaign summary + the server it lives on. */
export type CampaignSourceRow = {
  summary: CampaignSummaryModel;
  /** 'local' or the lobby's LAN source id. */
  sourceId: string;
  /** '' for the local server; the host's advertised name for a LAN row. */
  hostLabel: string;
  /** Present for LAN rows — what entering the map pins the campaign id to. */
  endpoint?: ServerEndpoint;
  /** The row's server has stopped answering (shown, marked, not enterable). */
  stale: boolean;
};

export type CampaignSourceSlice = {
  sourceId: string;
  hostLabel: string;
  endpoint?: ServerEndpoint;
  stale: boolean;
  summaries: ReadonlyArray<CampaignSummaryModel>;
};

/**
 * Merge the per-source answers into ONE row set. Dedup by campaign id — a
 * campaign lives in exactly one server's database, but a stale mDNS record or
 * a manual host pointing at ourselves can echo it: the LOCAL copy wins, then
 * the first LAN source in lobby order.
 */
export function mergeCampaignSources(slices: ReadonlyArray<CampaignSourceSlice>): Array<CampaignSourceRow> {
  const out: Array<CampaignSourceRow> = [];
  const seen = new Set<string>();
  const ordered = [...slices].sort((a, b) => (a.sourceId === 'local' ? 0 : 1) - (b.sourceId === 'local' ? 0 : 1));
  for (const slice of ordered) {
    for (const summary of slice.summaries) {
      if (seen.has(summary.id)) {
        continue;
      }
      seen.add(summary.id);
      out.push({summary, sourceId: slice.sourceId, hostLabel: slice.hostLabel, endpoint: slice.endpoint, stale: slice.stale});
    }
  }
  return out;
}

export type CampaignSlotMark = 'done' | 'current' | 'future';

/** Finished AND abandoned live in the archive tab — visually distinct there. */
export function isArchivedCampaign(c: CampaignSummaryModel): boolean {
  return c.phase === 'finished' || c.phase === 'abandoned';
}

const ACTION_STATES: ReadonlySet<CampaignViewerState> = new Set(['yourTurn', 'chooseCarryover', 'chooseTender']);

/** «От меня требуется действие» — the row's turn accent and the bar's highlight. */
export function campaignActionRequired(c: CampaignSummaryModel): boolean {
  return ACTION_STATES.has(c.state);
}

/**
 * NEWEST FIRST, strictly by creation time — on both tabs, whatever a row's
 * state (the lobby's rule). Every row says how long ago its campaign was
 * created, and that age is what makes the order legible: a smaller age is
 * always higher. Nothing else may move a row — a priority band (action
 * required → launch-ready → the rest) once led this sort, and since a
 * mission's turn flips `yourTurn` ↔ `missionActive` on every move, a fresh
 * campaign sat on top on one visit and at the bottom on the next. What needs
 * the viewer is marked ON the row, never by where the row stands. The id
 * tiebreak keeps the order DETERMINISTIC — rows must never swap places on a
 * refresh that changed nothing.
 */
export function sortCampaignsNewestFirst(rows: ReadonlyArray<CampaignSummaryModel>): Array<CampaignSummaryModel> {
  return [...rows].sort((a, b) =>
    (b.createdTimeMs - a.createdTimeMs) ||
    a.id.localeCompare(b.id));
}

/** The shown slice, sorted — the ONE list the cursor walks. */
export function visibleCampaignRows(rows: ReadonlyArray<CampaignSummaryModel>, tab: CampaignsTab): Array<CampaignSummaryModel> {
  return sortCampaignsNewestFirst(rows.filter((c) => isArchivedCampaign(c) === (tab === 'completed')));
}

/** The shown SOURCE-row slice — the same order, whichever server a row came
 *  from (local rows win the dedup, never the order). */
export function visibleCampaignSourceRows(rows: ReadonlyArray<CampaignSourceRow>, tab: CampaignsTab): Array<CampaignSourceRow> {
  const bySummary = new Map(rows.map((r) => [r.summary.id, r]));
  return visibleCampaignRows(rows.map((r) => r.summary), tab)
    .map((c) => bySummary.get(c.id))
    .filter((r): r is CampaignSourceRow => r !== undefined);
}

export function activeCampaignCount(rows: ReadonlyArray<CampaignSummaryModel>): number {
  return rows.filter((c) => !isArchivedCampaign(c)).length;
}

export function completedCampaignCount(rows: ReadonlyArray<CampaignSummaryModel>): number {
  return rows.filter((c) => isArchivedCampaign(c)).length;
}

export function activeCampaignRowCount(rows: ReadonlyArray<CampaignSourceRow>): number {
  return activeCampaignCount(rows.map((r) => r.summary));
}

export function completedCampaignRowCount(rows: ReadonlyArray<CampaignSourceRow>): number {
  return completedCampaignCount(rows.map((r) => r.summary));
}

/** English i18n key for the row's leading viewer-state. */
export function campaignStateLabelKey(c: CampaignSummaryModel): string {
  switch (c.state) {
  case 'yourTurn': return 'Your turn';
  case 'chooseCarryover': return 'Choose projects to carry over';
  case 'chooseTender': return 'Pick your tender';
  case 'waitingOthers': return 'Waiting for the project carryover selections';
  case 'waitingLaunch': return 'Waiting for the launch'; // (the chip of a card: the map's rail says by whom)
  case 'launchReady': return 'Mission ready to launch';
  case 'missionActive': return 'Mission in progress';
  case 'blocked': return 'Recovery required';
  case 'finished': return 'Campaign complete';
  case 'abandoned': return 'Campaign abandoned';
  default: {
    const _exhaustive: never = c.state;
    return _exhaustive;
  }
  }
}

/** «Миссия N из M» / «Кампания завершена» — key + params for the progress chip. */
export function campaignProgress(c: CampaignSummaryModel): {key: string, params: Array<string>} {
  if (c.phase === 'finished') {
    return {key: 'Campaign complete', params: []};
  }
  const current = Math.min(c.pointer + 1, c.missionCount);
  return {key: 'Mission ${0} of ${1}', params: [String(current), String(c.missionCount)]};
}

/** The 4-segment progress rail: done / current / future per slot. */
export function campaignSlotMarks(c: CampaignSummaryModel): Array<CampaignSlotMark> {
  const marks: Array<CampaignSlotMark> = [];
  for (let i = 0; i < c.missionCount; i++) {
    if (c.phase === 'finished') {
      marks.push('done');
    } else if (c.phase === 'abandoned') {
      marks.push(i < c.completedMissions ? 'done' : 'future');
    } else if (i < c.pointer) {
      marks.push('done');
    } else if (i === c.pointer) {
      marks.push('current');
    } else {
      marks.push('future');
    }
  }
  return marks;
}
