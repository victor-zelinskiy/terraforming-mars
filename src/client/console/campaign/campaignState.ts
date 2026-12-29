// Campaign mode — the client campaign store (module reactive, the
// journalState pattern). ONE source for every campaign surface: the
// standalone Campaign Map screen, the endgame map scene, the lobby grouping
// details and the carryover scene all read this.
//
// NOT a game-state derived cache: the campaign document carries its own
// monotonic `rev` and this store refetches on demand + on a bounded poll —
// there is no per-`gameStateVersion` memo here (listed in the derived-cache
// guard's NOT_A_CACHE set, like adminRollbackState).

import {answerInTime, MAKING_BOUND_MS} from '@/client/console/session/answerInTime';
import {reactive} from 'vue';
import {paths} from '@/common/app/paths';
import {CampaignId, PlayerId} from '@/common/Types';
import {CardName} from '@/common/cards/CardName';
import {CampaignModel} from '@/common/campaign/CampaignModel';
import {apiUrl, wsBaseUrl} from '@/client/utils/runtimeConfig';
import {CampaignChannelHandle, campaignChannelHealthy, openCampaignChannel} from '@/client/console/campaign/campaignChannel';
import {ensureIdentityLoaded, identityState} from '@/client/components/mainMenu/identity/identityState';
import {consoleAppScope} from '@/client/console/session/consoleSession';
import {HttpStatusError, requestFailed} from '@/client/diagnostics/requestFailure';

export type CampaignLoadStatus = 'idle' | 'loading' | 'ok' | 'error';

export const campaignState = reactive<{
  id: CampaignId | undefined,
  model: CampaignModel | undefined,
  status: CampaignLoadStatus,
  /** English i18n source for the inline error, or ''. */
  error: string,
  /** True while a launch POST is in flight (absorbs double presses). */
  launching: boolean,
  /** True while a carryover POST is in flight. */
  submittingCarryover: boolean,
  /** True while a tender BID is in flight (the «Тендеры» mode). */
  submittingBid: boolean,
  submittingTender: boolean,
}>({
  id: undefined,
  model: undefined,
  status: 'idle',
  error: '',
  launching: false,
  submittingCarryover: false,
  submittingBid: false,
  /** A legacy tender's activation is on the wire (`submitCampaignTender`) — one at a time. */
  submittingTender: false,
});

/** The pending poll's cancel (the PAGE's scope owns the timer — the campaign outlives any game screen). */
let cancelPoll: () => void = () => {};

/**
 * In-game hosts (the endgame workspace) resolve the viewer from THE GAME
 * (thisPlayer.name) rather than the menu identity — a LAN joiner's local
 * profile may differ from their seat name.
 */
let viewerOverride: string | undefined;

export function setCampaignViewerName(name: string | undefined): void {
  viewerOverride = name;
}

export function viewerNameForCampaign(): string {
  if (viewerOverride !== undefined && viewerOverride !== '') {
    return viewerOverride;
  }
  ensureIdentityLoaded();
  return identityState.identity?.displayName ?? '';
}

function campaignUrl(id: CampaignId): string {
  const name = viewerNameForCampaign();
  return apiUrl(paths.API_CAMPAIGN) + `?id=${encodeURIComponent(id)}&name=${encodeURIComponent(name)}`;
}

/** Bind the store to a campaign and load it. Idempotent per id. */
export async function openCampaign(id: CampaignId): Promise<void> {
  if (campaignState.id !== id) {
    campaignState.id = id;
    campaignState.model = undefined;
    campaignState.status = 'idle';
    campaignState.error = '';
    if (watching) {
      // A live watch follows the re-bind onto the new campaign's room.
      ensureChannel();
    }
  }
  await refreshCampaign();
}

/**
 * How long the campaign's own answer may take before it is aborted as a failed one — the list's bound
 * (`campaignsState.LOCAL_CAMPAIGNS_TIMEOUT_MS`).
 */
const CAMPAIGN_ANSWER_TIMEOUT_MS = 12_000;

/**
 * BOUNDED, as the campaigns list is (stage 3, the census of waits): the poll floor re-arms only when this refresh ends
 * (`rearmPoll` → `refreshCampaign().finally`), and a fetch has no timeout of its own — a stalled server or a half-open
 * socket held the floor for the life of the page, the screen fed only by the push channel's health callback. The abort
 * ends it as a failed answer (the rows kept, the lobby rule); the floor asks again.
 */
export async function refreshCampaign(): Promise<void> {
  const id = campaignState.id;
  if (id === undefined) {
    return;
  }
  if (campaignState.model === undefined) {
    campaignState.status = 'loading';
  }
  const controller = new AbortController();
  // A RELEASE: the abort is what lets the awaited fetch (and the poll floor behind it) go.
  const disarm = consoleAppScope().guarantee(CAMPAIGN_ANSWER_TIMEOUT_MS, 'the campaign answer', () => controller.abort());
  try {
    const res = await fetch(campaignUrl(id), {signal: controller.signal});
    if (!res.ok) {
      throw new Error(`campaign fetch failed: ${res.status}`);
    }
    const model = await res.json() as CampaignModel;
    // A stale response (older rev) never regresses the store.
    if (campaignState.model === undefined || model.rev >= campaignState.model.rev) {
      campaignState.model = model;
    }
    campaignState.status = 'ok';
    campaignState.error = '';
  } catch (err) {
    // A failed refresh keeps its rows (lobby rule): only the STATUS flips.
    campaignState.status = campaignState.model === undefined ? 'error' : 'ok';
    campaignState.error = campaignState.model === undefined ? 'Could not load the campaign. Please try again.' : '';
  } finally {
    disarm();
  }
}

// ── The push channel (primary) + the bounded poll (fallback) ────────────────
//
// PUSH FIRST, POLL AS A FLOOR — the lobby/transport shape. The campaign's own
// WS room (`campaignChannel`) broadcasts the document's revision on every
// mutation; while it is healthy the poll stretches to the long interval, and
// against an older server (no room) it degrades to exactly the old cadence.

let channelHandle: CampaignChannelHandle | undefined;
let channelKey: string | undefined;

function ensureChannel(): void {
  const id = campaignState.id;
  if (id === undefined) {
    closeChannel();
    return;
  }
  const wsBase = wsBaseUrl();
  const key = wsBase + '::' + id;
  if (channelKey === key && channelHandle !== undefined) {
    return;
  }
  closeChannel();
  channelKey = key;
  channelHandle = openCampaignChannel(wsBase, id, () => {
    // The push says «newer rev exists» — the guarded fetch is the authority.
    void refreshCampaign();
  }, () => rearmPoll(0));
}

function closeChannel(): void {
  channelHandle?.close();
  channelHandle = undefined;
  channelKey = undefined;
}

function channelHealthy(): boolean {
  const id = campaignState.id;
  return id !== undefined && campaignChannelHealthy(wsBaseUrl(), id);
}

function pollDelayMs(): number {
  if (channelHealthy()) {
    // The channel carries every change; the poll is a safety floor only.
    return 30_000;
  }
  const phase = campaignState.model?.phase;
  const busy = phase === 'missionActive' || phase === 'interlude' || phase === 'generated';
  return busy ? 5_000 : 30_000;
}

let watching = false;

function rearmPoll(delayMs?: number): void {
  if (!watching) {
    return;
  }
  cancelPoll();
  cancelPoll = consoleAppScope().after(delayMs ?? pollDelayMs(), 'the campaign\'s next poll', () => {
    void refreshCampaign().finally(() => rearmPoll());
  });
}

/**
 * Watch the bound campaign while a surface is open: subscribe its push
 * channel and keep the bounded poll floor (5 s busy / 30 s quiet; 30 s flat
 * while the channel is healthy).
 */
export function startCampaignWatch(): void {
  stopCampaignWatch();
  watching = true;
  ensureChannel();
  rearmPoll();
}

export function stopCampaignWatch(): void {
  watching = false;
  closeChannel();
  cancelPoll();
  cancelPoll = () => {};
}

export function resetCampaignState(): void {
  stopCampaignWatch();
  campaignState.id = undefined;
  campaignState.model = undefined;
  campaignState.status = 'idle';
  campaignState.error = '';
  campaignState.launching = false;
  campaignState.submittingCarryover = false;
  campaignState.submittingBid = false;
  campaignState.submittingTender = false;
}

const TENDER_FAILED = 'Could not execute the tender. Please try again.';

/** One of the seat's own answers to the campaign: posted, and answered within its bound. `refused` — the server's refusal is a text for the player; this, when it gave none. */
function postCampaign(what: string, path: string, id: CampaignId, body: object | undefined,
  opts: {refused?: string, query?: string, within?: number} = {}): Promise<string> {
  return answerInTime(what, async (signal) => {
    const res = await fetch(apiUrl(path) + `?id=${encodeURIComponent(id)}${opts.query ?? ''}`, {
      method: 'POST', signal,
      ...(body === undefined ? {} : {body: JSON.stringify(body), headers: {'Content-Type': 'application/json'}}),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new HttpStatusError(res.status, res.statusText, opts.refused === undefined || text === '' ? opts.refused : text);
    }
    return text;
  }, opts.within);
}

/**
 * The viewer's PICK at the open tender bidding (the «Тендеры» mode). The
 * bearer is the viewer's seat in the SOURCE mission (the model names it); the
 * server decides whose turn it is and refuses by name.
 */
export async function submitCampaignBid(instance: string): Promise<boolean> {
  const id = campaignState.id;
  const model = campaignState.model;
  const bidding = model?.bidding;
  const playerId = bidding !== undefined ? model?.missions[bidding.sourceSlot]?.yourPlayerId : undefined;
  if (id === undefined || playerId === undefined || campaignState.submittingBid) {
    return false;
  }
  campaignState.submittingBid = true;
  try {
    const next = JSON.parse(await postCampaign('the campaign\'s bid', paths.API_CAMPAIGN_BID, id, {playerId, instance})) as CampaignModel;
    if (campaignState.model === undefined || next.rev >= campaignState.model.rev) {
      campaignState.model = next;
    }
    campaignState.error = '';
    return true;
  } catch (err) {
    requestFailed('the campaign pick submit', err);
    campaignState.error = 'Could not submit the pick. Please try again.';
    return false;
  } finally {
    campaignState.submittingBid = false;
  }
}

/**
 * «ТЕНДЕРЫ» — ACTIVATE a legacy-window tender on the carryover step into the finale (`api/campaign/tender`): the
 * seat's own PlayerId of the SOURCE mission is the credential (the carryover's). The model answer replaces the
 * campaign's — the limit / the prelude allowance / the holding's status move in ONE apply. `false` on a refusal
 * (the server's reason goes to `campaignState.error`).
 */
export async function submitCampaignTender(instance: string): Promise<boolean> {
  const id = campaignState.id;
  const model = campaignState.model;
  const carry = model?.carryover;
  const playerId = carry !== undefined ? model?.missions[carry.sourceSlot]?.yourPlayerId : undefined;
  if (id === undefined || playerId === undefined || campaignState.submittingTender) {
    return false;
  }
  campaignState.submittingTender = true;
  try {
    const next = JSON.parse(await postCampaign('the campaign\'s tender', paths.API_CAMPAIGN_TENDER, id, {playerId, instance}, {refused: TENDER_FAILED})) as CampaignModel;
    if (campaignState.model === undefined || next.rev >= campaignState.model.rev) {
      campaignState.model = next;
    }
    campaignState.error = '';
    return true;
  } catch (err) {
    requestFailed('the campaign tender execution', err);
    // (The server's own refusal is the player's to read; what a browser says of a lost request is not.)
    campaignState.error = err instanceof HttpStatusError ? err.message : TENDER_FAILED;
    return false;
  } finally {
    campaignState.submittingTender = false;
  }
}

/**
 * Launch the next mission (creator-only; the server is the gate). Returns the
 * creator's PlayerId in the new mission on success — the caller navigates.
 * Idempotent server-side: a double press converges on the same game.
 */
export async function launchCampaignMission(): Promise<{gameId: string, yourPlayerId?: PlayerId} | undefined> {
  const id = campaignState.id;
  if (id === undefined || campaignState.launching) {
    return undefined;
  }
  campaignState.launching = true;
  campaignState.error = '';
  try {
    const name = viewerNameForCampaign();
    const json = JSON.parse(await postCampaign('the campaign\'s launch', paths.API_CAMPAIGN_LAUNCH, id, undefined, {query: `&name=${encodeURIComponent(name)}`, within: MAKING_BOUND_MS})) as {gameId: string, yourPlayerId?: PlayerId, model?: CampaignModel};
    if (json.model !== undefined) {
      campaignState.model = json.model;
    }
    return {gameId: json.gameId, yourPlayerId: json.yourPlayerId};
  } catch (err) {
    requestFailed('the campaign mission launch', err);
    campaignState.error = 'Could not launch the mission. Please try again.';
    return undefined;
  } finally {
    campaignState.launching = false;
  }
}

/**
 * Submit / revise the viewer's project carryover selection («Наследие
 * проектов»). `playerId` is the OWNER's seat in the source mission — the
 * bearer credential the server validates against.
 */
export async function submitCampaignCarryover(playerId: PlayerId, cards: ReadonlyArray<CardName>, preludes: ReadonlyArray<CardName> = []): Promise<boolean> {
  const id = campaignState.id;
  if (id === undefined || campaignState.submittingCarryover) {
    return false;
  }
  campaignState.submittingCarryover = true;
  try {
    const model = JSON.parse(await postCampaign('the campaign\'s carryover', paths.API_CAMPAIGN_CARRYOVER, id, {playerId, cards, preludes})) as CampaignModel;
    if (campaignState.model === undefined || model.rev >= campaignState.model.rev) {
      campaignState.model = model;
    }
    return true;
  } catch (err) {
    requestFailed('the campaign project selection save', err);
    campaignState.error = 'Could not save the project selection. Please try again.';
    return false;
  } finally {
    campaignState.submittingCarryover = false;
  }
}
