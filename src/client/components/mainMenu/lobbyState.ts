import {reactive, watch} from 'vue';
import {paths} from '@/common/app/paths';
import {JoinableGameStatus, JoinableGameSummary} from '@/common/models/JoinableGameModel';
import {apiBaseUrl, apiUrl, wsBaseUrl} from '@/client/utils/runtimeConfig';
import {ServerEndpoint, wsBaseFromApiBase} from '@/client/utils/serverEndpoints';
import {DesktopLanHost} from '@/client/components/desktop/desktopUpdateState';
import {lanState, ManualHost} from './lanState';
import {openLobbyChannel, LobbyChannelHandle, lobbyChannelHealthy} from './lobbyChannel';
import {lobbyAge, lobbyAgeTickMs} from './lobbyAge';
import {$t} from '@/client/directives/i18n';
import {consoleAppScope} from '@/client/console/session/consoleSession';
import {isNetworkFailure} from '@/client/diagnostics/requestFailure';

/**
 * «МОИ ПАРТИИ» — THE LOBBY MODEL.
 *
 * ONE owner of the whole screen: the local server's games, the archive, and the
 * games of every LAN host discovered in host-as-server mode
 * (docs/EMBEDDED_SERVER.md §6). The console menu renders this and drives its
 * lifecycle; it holds no list state of its own.
 *
 * ── WHAT WENT WRONG BEFORE ────────────────────────────────────────────────
 * The list was three unrelated stores stitched together in the component, and
 * each of them could be silently EMPTY rather than silently WRONG, which is
 * worse: «У вас пока нет незавершённых партий» was also what you saw when
 *   · the identity had not resolved yet (the loader was never even called, and
 *     nothing re-ran when the name arrived — you had to restart the app);
 *   · the fetch failed while a stale cross-session cache held zero rows;
 *   · a LAN host's answer was slower than the 1.5 s probe budget, which the
 *     old load-every-game listing endpoint routinely was.
 * Each path produced the same sentence, so the player could not tell «nothing
 * here» from «I never asked» from «the host is slow».
 *
 * ── THE CONTRACT ──────────────────────────────────────────────────────────
 * 1. EVERY SOURCE HAS A STATE, and the UI reads it. `idle` (never asked) ≠
 *    `loading` ≠ `ok` ≠ `unreachable`. «Пусто» may only be shown for `ok`.
 * 2. ENTERING THE SCREEN IS A REFRESH. Not «load if not loaded» — an
 *    unconditional re-ask of every source, every time.
 * 3. PUSH FIRST, POLL AS A FLOOR. Each server's lobby channel
 *    ({@link openLobbyChannel}) says «the set of games changed»; the poll is the
 *    bounded fallback and stretches to a long interval while the channel is
 *    healthy — the same shape the in-game transport uses.
 * 4. THE IDENTITY IS AN INPUT, NOT A PRECONDITION. It may arrive late (Steam
 *    prefill, profile roster); when it does, the model reloads itself. Nothing
 *    is ever silently skipped because a name was empty at the wrong moment.
 * 5. NOTHING DISAPPEARS SILENTLY. A source that stops answering keeps its rows,
 *    marked — they are shown, not joinable, with the reason. Rows go away only
 *    when the SERVER says so (an ok answer without them) or when the host left
 *    the network.
 * 6. ONE ENTRY POINT. Every trigger — open, push, poll, focus, identity change,
 *    a deletion, a new LAN host — funnels into {@link refreshLobby}. Adding a
 *    trigger never means adding a loading path.
 */

// ── Cadence ────────────────────────────────────────────────────────────────
/** Screen open, every source pushing: the poll is only a safety net. */
const POLL_OPEN_LIVE_MS = 30_000;
/** Screen open, something is not pushing: the old, brisk cadence. */
const POLL_OPEN_FALLBACK_MS = 5_000;
/** Screen closed (CONTINUE + the menu badge), pushing. */
const POLL_IDLE_LIVE_MS = 120_000;
/** Screen closed, not pushing. */
const POLL_IDLE_FALLBACK_MS = 20_000;
/** A push storm (several saves in a row) collapses into one re-ask. */
const PUSH_DEBOUNCE_MS = 250;
/** Regaining focus re-asks, unless we just did. */
const FOCUS_MIN_AGE_MS = 3_000;
/**
 * A LAN probe budget. Deliberately generous: the addresses are raced in
 * parallel, so this bounds only the case where NOTHING answers — and a host
 * that is merely busy must be reported as slow, never as empty.
 */
const LAN_PROBE_TIMEOUT_MS = 6_000;
/** …and the app's OWN server's: the refresh is ONE flight, so a local answer that never comes keeps every later ask waiting. */
const LOCAL_LOBBY_TIMEOUT_MS = 12_000;
/** Consecutive failures before a still-advertised host's rows are dropped. */
const LAN_STALE_TOLERANCE = 3;
/** How long a freshly-arrived row is marked «новая». */
const NEW_HIGHLIGHT_MS = 9_000;

export const LOCAL_SOURCE_ID = 'local';

export type LobbySourceKind = 'local' | 'lan';
export type LobbySourceStatus = 'idle' | 'loading' | 'ok' | 'unreachable';

export type LobbySource = {
  id: string;
  kind: LobbySourceKind;
  /** '' for the local server; the advertised host name for a LAN source. */
  label: string;
  /** undefined = the app's own default endpoint (runtimeConfig). */
  endpoint: ServerEndpoint | undefined;
  status: LobbySourceStatus;
  /** Wall clock of the last SUCCESSFUL answer. */
  lastOkAt: number | undefined;
  /** Consecutive failures since the last success. */
  failures: number;
  /**
   * Why the last attempt failed ('' = it did not). Short and concrete —
   * «таймаут», «HTTP 500», the browser's own network message. A LAN source that
   * only ever says «не отвечает» cannot tell a slow host from a blocked port,
   * which is exactly the question a player is left with.
   */
  lastError: string;
  /** The push channel for this server is carrying right now. */
  live: boolean;
  /** The host runs a different build than we do (soft warning on its rows). */
  versionMismatch: boolean;
};

export type LobbyRow = {
  /** Stable across refreshes — source + game, so Vue keeps the DOM node. */
  key: string;
  sourceId: string;
  kind: LobbySourceKind;
  /** '' for local rows; the host's name for LAN rows. */
  hostName: string;
  /** Where this game lives — what a join pins the seat to. */
  endpoint: ServerEndpoint | undefined;
  game: JoinableGameSummary;
  versionMismatch: boolean;
  /** Its server has stopped answering; shown, but not enterable. */
  stale: boolean;
};

export const lobbyState = reactive<{
  /** The «Мои партии» screen is on screen (drives cadence + LAN sources). */
  open: boolean,
  /** The active profile's display name. '' = not resolved yet. */
  identity: string,
  sources: ReadonlyArray<LobbySource>,
  /** Unfinished games on THIS device's server. */
  localRows: ReadonlyArray<LobbyRow>,
  /** Unfinished games on other couches, in host order. */
  lanRows: ReadonlyArray<LobbyRow>,
  /** The archive — finished games, local only (a LAN host publishes none). */
  archive: ReadonlyArray<JoinableGameSummary>,
  archiveStatus: LobbySourceStatus,
  /** True while any source is in flight (a quiet «обновляем» affordance). */
  refreshing: boolean,
  /** Rows that appeared while the player was watching. */
  newIds: ReadonlyArray<string>,
  /** Wall clock of the last completed refresh of any source. */
  lastRefreshAt: number | undefined,
  /** The list was seeded from the cross-session cache and not yet verified. */
  hydrated: boolean,
  /**
   * The clock every «сколько назад» label reads. One reactive number for the
   * whole screen: rows are sorted by creation time, so their ages must advance
   * TOGETHER — a per-row timer would let neighbours drift a second apart and
   * make the ordering look wrong.
   */
  nowMs: number,
}>({
  open: false,
  identity: '',
  sources: [],
  localRows: [],
  lanRows: [],
  archive: [],
  archiveStatus: 'idle',
  refreshing: false,
  newIds: [],
  lastRefreshAt: undefined,
  hydrated: false,
  nowMs: Date.now(),
});

/** Local + LAN, in the order the screen shows them (cursor arithmetic). */
export function lobbyRows(): ReadonlyArray<LobbyRow> {
  return [...lobbyState.localRows, ...lobbyState.lanRows];
}

/**
 * NEWEST FIRST, strictly by creation time.
 *
 * The route already answers in this order, but the client sorts anyway: the
 * screen states the rule («12 с назад» on the top row) and must not depend on
 * anyone else's ordering to keep it true — LAN rows in particular arrive from
 * several servers, each ordering only its own answer.
 */
function newestFirst<T extends {game: JoinableGameSummary}>(rows: ReadonlyArray<T>): Array<T> {
  return [...rows].sort((a, b) => b.game.createdTimeMs - a.game.createdTimeMs);
}

export function lobbySource(id: string): LobbySource | undefined {
  return lobbyState.sources.find((s) => s.id === id);
}

export function localLobbySource(): LobbySource | undefined {
  return lobbySource(LOCAL_SOURCE_ID);
}

/**
 * The screen has NOTHING to show yet and is still finding out — the honest
 * «Загрузка…» state. Distinct from a verified empty library.
 */
export function lobbyFirstLoad(): boolean {
  const local = localLobbySource();
  return lobbyRows().length === 0 &&
    lobbyState.identity !== '' &&
    (local === undefined || local.status === 'idle' || local.status === 'loading');
}

/** We asked and could not find out. Never confuse this with «no games». */
export function lobbyUnreachable(): boolean {
  const local = localLobbySource();
  return lobbyRows().length === 0 && local?.status === 'unreachable';
}

/** The server answered, and the answer was: none. The only true empty state. */
export function lobbyKnownEmpty(): boolean {
  const local = localLobbySource();
  return lobbyRows().length === 0 && local?.status === 'ok';
}

// ── Cross-session cache ────────────────────────────────────────────────────
// The menu's CONTINUE item and the My-games badge depend on an async fetch, so
// a cold menu first painted WITHOUT them and popped them in a beat later. The
// last good LOCAL list is persisted so the first frame is already right.
// Keyed by name AND api base: a host↔remote mode switch must never show one
// server's games under the other's name. Always treated as UNVERIFIED — it
// seeds, it never satisfies a refresh.
const CACHE_KEY = 'tm_joinable_cache';

function storage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

function persistCache(name: string, games: ReadonlyArray<JoinableGameSummary>): void {
  try {
    storage()?.setItem(CACHE_KEY, JSON.stringify({name, apiBase: apiBaseUrl(), games}));
  } catch {
    // Private mode / quota — the in-memory list still works this session.
  }
}

/**
 * Seed the local list from the last session, synchronously, BEFORE the first
 * render (a component `created()` hook). No-op once anything real has loaded.
 */
export function hydrateLobbyCache(displayName: string): void {
  if (displayName === '' || lobbyState.localRows.length > 0 || lobbyState.hydrated) {
    return;
  }
  try {
    const raw = storage()?.getItem(CACHE_KEY);
    if (raw === null || raw === undefined) {
      return;
    }
    const parsed = JSON.parse(raw) as {name?: string, apiBase?: string, games?: Array<JoinableGameSummary>};
    if (parsed?.name !== displayName || parsed?.apiBase !== apiBaseUrl() || !Array.isArray(parsed.games)) {
      return;
    }
    lobbyState.identity = displayName;
    ensureLocalSource();
    lobbyState.localRows = newestFirst(parsed.games.map((game) => toRow(LOCAL_SOURCE_ID, 'local', '', undefined, game, false, false)));
    lobbyState.hydrated = true;
  } catch {
    // Corrupt blob — ignore; the refresh populates cleanly.
  }
}

// ── Sources ────────────────────────────────────────────────────────────────

function setSource(id: string, patch: Partial<LobbySource>): void {
  lobbyState.sources = lobbyState.sources.map((s) => s.id === id ? {...s, ...patch} : s);
}

function ensureLocalSource(): void {
  if (lobbySource(LOCAL_SOURCE_ID) !== undefined) {
    return;
  }
  lobbyState.sources = [{
    id: LOCAL_SOURCE_ID,
    kind: 'local',
    label: '',
    endpoint: undefined,
    status: 'idle',
    lastOkAt: undefined,
    failures: 0,
    lastError: '',
    live: false,
    versionMismatch: false,
  }, ...lobbyState.sources];
}

function lanSourceId(hostId: string): string {
  return `lan:${hostId}`;
}

/** A manual entry rendered in the same shape as a discovered host. */
function manualAsHost(manual: ManualHost): DesktopLanHost {
  return {
    id: `manual:${manual.entry}`,
    name: manual.entry,
    addresses: [manual.address],
    port: manual.port,
    version: '',
  };
}

/** Every host worth asking: discovered over mDNS, plus hand-typed ones. */
function lanTargets(): ReadonlyArray<DesktopLanHost> {
  const discovered = lanState.hosts;
  const seen = new Set(discovered.flatMap((h) => h.addresses.map((a) => `${a}:${h.port}`)));
  const manual = lanState.manual
    .filter((m) => !seen.has(`${m.address}:${m.port}`))
    .map(manualAsHost);
  return [...discovered, ...manual];
}

/**
 * MENU SCOPE — LAN sources live for the WHOLE main-menu session, not only
 * while a list screen is open. Held by ConsoleMainMenu (mount → unmount):
 * the campaign/game badges and the push channels to LAN hosts must be live
 * at the menu ROOT, so a campaign created on another couch announces itself
 * IMMEDIATELY (host lobby bump → push → refresh) instead of on the next
 * screen open. In-game the menu is unmounted, the scope drops and the LAN
 * goes quiet — no probing during play.
 */
let menuScopeHeld = false;

/** LAN hosts are in scope while a lobby screen is open OR the menu holds them. */
function lanInScope(): boolean {
  return lobbyState.open || menuScopeHeld;
}

export function setLobbyMenuScope(held: boolean): void {
  if (menuScopeHeld === held) {
    return;
  }
  menuScopeHeld = held;
  syncLanSources();
  if (held) {
    if (watching) {
      void refreshLobby();
    }
  } else if (!lobbyState.open) {
    for (const source of lobbyState.sources) {
      if (source.kind === 'lan') {
        closeChannel(source.id);
      }
    }
    syncLanSources();
    armPoll();
  }
}

/**
 * Reconcile the LAN sources with what discovery currently sees. A host that
 * LEFT the network takes its rows with it (that is the server saying so); a
 * host that is merely not answering keeps them — see {@link LAN_STALE_TOLERANCE}.
 */
function syncLanSources(): void {
  const targets = lanInScope() ? lanTargets() : [];
  const wanted = new Map(targets.map((h) => [lanSourceId(h.id), h]));
  const kept: Array<LobbySource> = [];
  for (const source of lobbyState.sources) {
    if (source.kind === 'local') {
      kept.push(source);
      continue;
    }
    const host = wanted.get(source.id);
    if (host === undefined) {
      closeChannel(source.id);
      endpointCache.delete(source.id);
      continue;
    }
    wanted.delete(source.id);
    kept.push({...source, label: host.name, versionMismatch: versionMismatch(host)});
  }
  for (const [id, host] of wanted) {
    kept.push({
      id,
      kind: 'lan',
      label: host.name,
      endpoint: undefined,
      status: 'idle',
      lastOkAt: undefined,
      failures: 0,
      lastError: '',
      live: false,
      versionMismatch: versionMismatch(host),
    });
  }
  lobbyState.sources = kept;
  const alive = new Set(kept.map((s) => s.id));
  lobbyState.lanRows = lobbyState.lanRows.filter((row) => alive.has(row.sourceId));
  hosts = new Map(targets.map((h) => [lanSourceId(h.id), h]));
}

let hosts = new Map<string, DesktopLanHost>();
let ownVersion = '';

function versionMismatch(host: DesktopLanHost): boolean {
  return ownVersion !== '' && host.version !== '' && host.version !== ownVersion;
}

/** The desktop shell's own build id, for the host-version warning. */
export function setLobbyOwnVersion(version: string): void {
  ownVersion = version;
  syncLanSources();
}

// ── Fetching ───────────────────────────────────────────────────────────────

function toRow(
  sourceId: string,
  kind: LobbySourceKind,
  hostName: string,
  endpoint: ServerEndpoint | undefined,
  game: JoinableGameSummary,
  versionMismatchFlag: boolean,
  stale: boolean,
): LobbyRow {
  return {key: `${sourceId}:${game.id}`, sourceId, kind, hostName, endpoint, game, versionMismatch: versionMismatchFlag, stale};
}

function joinableQuery(name: string, status: JoinableGameStatus): string {
  return `?name=${encodeURIComponent(name)}` + (status === 'active' ? '' : `&status=${status}`);
}

/**
 * The app's OWN server (host mode: the embedded one; remote: the hosted one). BOUNDED, as its twins are (`fetchFrom` below,
 * `campaignsState.refreshLocalCampaigns`): a server that took the request and never answered left the refresh in flight for
 * the life of the page, and every later ask — the player's own «refresh» — was handed the same silence.
 */
async function fetchLocal(name: string, status: JoinableGameStatus): Promise<Array<JoinableGameSummary>> {
  const controller = new AbortController();
  let timedOut = false;
  const disarm = consoleAppScope().guarantee(LOCAL_LOBBY_TIMEOUT_MS, 'the app\'s own lobby answer', () => {
    timedOut = true;
    controller.abort();
  });
  try {
    const res = await fetch(apiUrl(paths.API_GAMES_JOINABLE) + joinableQuery(name, status), {signal: controller.signal});
    if (!res.ok) {
      throw new Error(`joinable: ${res.status}`);
    }
    return await res.json() as Array<JoinableGameSummary>;
  } catch (err) {
    throw timedOut ? new Error($t('no answer')) : err;
  } finally {
    disarm();
  }
}

function apiBaseOf(address: string, port: number): string {
  const host = address.includes(':') ? `[${address}]` : address;
  return `http://${host}:${port}`;
}

/** One address, answered or explained. A rejection carries the REASON. */
async function fetchFrom(base: string, name: string): Promise<Array<JoinableGameSummary>> {
  const controller = new AbortController();
  let timedOut = false;
  // A RELEASE: the abort is what lets the awaited fetch (and the refresh funnel behind it) go.
  const disarm = consoleAppScope().guarantee(LAN_PROBE_TIMEOUT_MS, 'a LAN host\'s lobby answer', () => {
    timedOut = true;
    controller.abort();
  });
  try {
    const res = await fetch(`${base}/${paths.API_GAMES_JOINABLE}${joinableQuery(name, 'active')}`, {signal: controller.signal});
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json() as Array<JoinableGameSummary>;
  } catch (err) {
    if (timedOut) {
      throw new Error($t('no answer'));
    }
    throw new Error(errorText(err));
  } finally {
    disarm();
  }
}

/** The shortest honest description of a failure — never an empty string. */
function errorText(err: unknown): string {
  // (The browser says a refused connection in its own words and its own language — «Failed to fetch» stood in a Russian line.)
  if (err instanceof TypeError && isNetworkFailure(err)) {
    return $t('no connection');
  }
  const message = (err as {message?: unknown})?.message;
  return typeof message === 'string' && message !== '' ? message : String(err);
}

/** Working endpoint per LAN source — skips re-probing dead NICs every tick. */
const endpointCache = new Map<string, ServerEndpoint>();

/**
 * First address that answers wins.
 *
 * Raced rather than sequential on purpose: a host advertises one address per
 * NIC, so a machine with Hyper-V, WSL and a VPN offers half a dozen candidates
 * and the dead ones do not fail fast — they hang to the timeout. Sequentially
 * that is one timeout each, which the poll tick laps.
 */
type ProbeResult =
  | {ok: true, base: string, games: Array<JoinableGameSummary>}
  | {ok: false, reason: string};

async function probeFirst(bases: ReadonlyArray<string>, name: string): Promise<ProbeResult> {
  if (bases.length === 0) {
    return {ok: false, reason: $t('no address')};
  }
  try {
    return await Promise.any(bases.map(async (base) => ({
      ok: true as const,
      base,
      games: await fetchFrom(base, name),
    })));
  } catch (err) {
    // Every candidate failed. `Promise.any` hands back all of them; the first
    // is as good as any and far better than the silence this used to report.
    const errors = (err as {errors?: ReadonlyArray<unknown>})?.errors ?? [];
    return {ok: false, reason: errors.length > 0 ? errorText(errors[0]) : errorText(err)};
  }
}

// ── The refresh engine ─────────────────────────────────────────────────────

/** Per-source request generation — a late answer can never overwrite a newer one. */
const seqs = new Map<string, number>();

function nextSeq(sourceId: string): number {
  const next = (seqs.get(sourceId) ?? 0) + 1;
  seqs.set(sourceId, next);
  return next;
}

function isCurrent(sourceId: string, seq: number, name: string): boolean {
  return seqs.get(sourceId) === seq && lobbyState.identity === name;
}

function markNew(ids: ReadonlyArray<string>): void {
  if (ids.length === 0) {
    return;
  }
  lobbyState.newIds = [...new Set([...lobbyState.newIds, ...ids])];
  for (const id of ids) {
    const existing = decayTimers.get(id);
    if (existing !== undefined) {
      existing();
    }
    // A RELEASE: the «новая» mark is taken down at its length — a mark is never left standing by a timer taken back.
    decayTimers.set(id, consoleAppScope().guarantee(NEW_HIGHLIGHT_MS, 'a new lobby row\'s highlight fades', () => {
      lobbyState.newIds = lobbyState.newIds.filter((x) => x !== id);
      decayTimers.delete(id);
    }));
  }
}

/** Row id → the disarm of its highlight's guaranteed fade. */
const decayTimers = new Map<string, () => void>();

function clearHighlights(): void {
  for (const disarm of decayTimers.values()) {
    disarm();
  }
  decayTimers.clear();
  lobbyState.newIds = [];
}

async function refreshLocal(name: string): Promise<void> {
  ensureLocalSource();
  const seq = nextSeq(LOCAL_SOURCE_ID);
  // «New» is only meaningful against a list we already VERIFIED: a first load
  // (or one seeded from the cross-session cache) would otherwise announce every
  // game the player has ever had as freshly arrived.
  const hadVerifiedList = localLobbySource()?.lastOkAt !== undefined;
  const known = new Set(lobbyState.localRows.map((r) => r.game.id));
  setSource(LOCAL_SOURCE_ID, {status: 'loading'});
  try {
    const games = await fetchLocal(name, 'active');
    if (!isCurrent(LOCAL_SOURCE_ID, seq, name)) {
      return;
    }
    lobbyState.localRows = newestFirst(games.map((game) => toRow(LOCAL_SOURCE_ID, 'local', '', undefined, game, false, false)));
    lobbyState.hydrated = false;
    setSource(LOCAL_SOURCE_ID, {status: 'ok', lastOkAt: Date.now(), failures: 0, lastError: ''});
    persistCache(name, games);
    if (hadVerifiedList) {
      markNew(games.filter((g) => !known.has(g.id)).map((g) => g.id));
    }
  } catch (err) {
    if (!isCurrent(LOCAL_SOURCE_ID, seq, name)) {
      return;
    }
    const source = localLobbySource();
    setSource(LOCAL_SOURCE_ID, {status: 'unreachable', failures: (source?.failures ?? 0) + 1, lastError: errorText(err)});
  }
}

async function refreshLan(source: LobbySource, name: string): Promise<void> {
  const host = hosts.get(source.id);
  if (host === undefined) {
    return;
  }
  const seq = nextSeq(source.id);
  setSource(source.id, {status: 'loading'});
  const cached = endpointCache.get(source.id);
  const candidates = host.addresses.map((a) => apiBaseOf(a, host.port));
  // A cached endpoint is tried FIRST and alone; if it has died we fall back to
  // the full sweep in the same tick, so a host that changed NIC self-heals
  // without waiting a whole poll interval.
  const cachedHit = cached !== undefined && candidates.includes(cached.apiBase) ?
    await probeFirst([cached.apiBase], name) : undefined;
  const hit = cachedHit?.ok === true ? cachedHit : await probeFirst(candidates, name);
  if (!isCurrent(source.id, seq, name)) {
    return;
  }
  if (!hit.ok) {
    endpointCache.delete(source.id);
    const failures = (lobbySource(source.id)?.failures ?? 0) + 1;
    setSource(source.id, {status: 'unreachable', failures, lastError: hit.reason});
    // Keep showing what we last saw — but mark it, and give up after a few
    // rounds so a host that is off (yet still cached by mDNS) does not haunt
    // the list forever.
    lobbyState.lanRows = failures >= LAN_STALE_TOLERANCE ?
      lobbyState.lanRows.filter((row) => row.sourceId !== source.id) :
      lobbyState.lanRows.map((row) => row.sourceId === source.id ? {...row, stale: true} : row);
    return;
  }
  const endpoint: ServerEndpoint = {apiBase: hit.base, wsBase: wsBaseFromApiBase(hit.base)};
  endpointCache.set(source.id, endpoint);
  const current = lobbySource(source.id);
  const known = new Set(lobbyState.lanRows.filter((r) => r.sourceId === source.id).map((r) => r.game.id));
  const rows = hit.games.map((game) =>
    toRow(source.id, 'lan', host.name, endpoint, game, versionMismatch(host), false));
  lobbyState.lanRows = [...lobbyState.lanRows.filter((row) => row.sourceId !== source.id), ...rows];
  reorderLanRows();
  setSource(source.id, {status: 'ok', endpoint, lastOkAt: Date.now(), failures: 0, lastError: ''});
  if (current?.lastOkAt !== undefined) {
    markNew(hit.games.filter((g) => !known.has(g.id)).map((g) => g.id));
  }
  openChannel(source.id, endpoint.wsBase);
}

/**
 * LAN rows share ONE ordering with everything else — creation time, newest
 * first — rather than being grouped per host. Each row names its own couch, so
 * grouping bought nothing and broke the one rule the list states out loud.
 */
function reorderLanRows(): void {
  lobbyState.lanRows = newestFirst(lobbyState.lanRows);
}

let inFlight: Promise<void> | undefined;
/** A refresh asked for while one was running — replayed once it finishes. */
let pendingAgain = false;

/**
 * THE one refresh. Re-asks every source that is currently in scope (the local
 * server always; LAN hosts while the screen is open) and never trusts a cache.
 *
 * A call made while one is already running does not queue a second sweep and
 * does not get dropped either: it sets a replay flag, so a push that lands
 * mid-flight is answered exactly once, after the answer it might have missed.
 */
export function refreshLobby(opts: {archive?: boolean} = {}): Promise<void> {
  const name = lobbyState.identity;
  if (name === '') {
    ensureLocalSource();
    return Promise.resolve();
  }
  if (inFlight !== undefined) {
    pendingAgain = true;
    return inFlight;
  }
  lobbyState.refreshing = true;
  const lanSources = lanInScope() ? lobbyState.sources.filter((s) => s.kind === 'lan') : [];
  const work: Array<Promise<void>> = [
    refreshLocal(name),
    ...lanSources.map((source) => refreshLan(source, name)),
  ];
  if (opts.archive === true || lobbyState.archiveStatus !== 'idle') {
    work.push(refreshArchive(name));
  }
  inFlight = Promise.all(work).then(() => undefined, () => undefined).then(() => {
    inFlight = undefined;
    lobbyState.refreshing = false;
    lobbyState.lastRefreshAt = Date.now();
    lobbyState.nowMs = lobbyState.lastRefreshAt;
    armPoll();
    // A refreshed list can carry a brand-new game: re-decide the tick so its
    // seconds start counting at once rather than on the previous cadence.
    armAgeClock();
    if (pendingAgain) {
      pendingAgain = false;
      void refreshLobby();
    }
  });
  return inFlight;
}

const ARCHIVE_SOURCE_ID = 'archive';

async function refreshArchive(name: string): Promise<void> {
  const seq = nextSeq(ARCHIVE_SOURCE_ID);
  lobbyState.archiveStatus = 'loading';
  try {
    const games = await fetchLocal(name, 'finished');
    if (!isCurrent(ARCHIVE_SOURCE_ID, seq, name)) {
      return;
    }
    lobbyState.archive = [...games].sort((a, b) => b.createdTimeMs - a.createdTimeMs);
    lobbyState.archiveStatus = 'ok';
  } catch {
    if (isCurrent(ARCHIVE_SOURCE_ID, seq, name)) {
      lobbyState.archiveStatus = 'unreachable';
    }
  }
}

/** The archive slice, loaded on demand (the first toggle into it). */
export function loadLobbyArchive(): Promise<void> {
  const name = lobbyState.identity;
  return name === '' ? Promise.resolve() : refreshArchive(name);
}

// ── Push channels ──────────────────────────────────────────────────────────

const channels = new Map<string, LobbyChannelHandle>();
const channelBases = new Map<string, string>();
/** The pending push debounce's cancel — defined exactly while one re-ask is owed (the debounce's own guard). */
let cancelPush: (() => void) | undefined;

function openChannel(sourceId: string, wsBase: string): void {
  if (channelBases.get(sourceId) === wsBase) {
    return;
  }
  closeChannel(sourceId);
  if (wsBase === '') {
    return;
  }
  channelBases.set(sourceId, wsBase);
  // The health hook re-arms the poll the moment a channel starts or stops
  // carrying: the long «everything is pushing» interval must not outlive the
  // push it was granted for.
  channels.set(sourceId, openLobbyChannel(wsBase, () => onPush(sourceId), onChannelHealthChanged));
  updateLiveFlags();
}

function closeChannel(sourceId: string): void {
  channels.get(sourceId)?.close();
  channels.delete(sourceId);
  channelBases.delete(sourceId);
  setSource(sourceId, {live: false});
}

function closeAllChannels(): void {
  for (const id of [...channels.keys()]) {
    closeChannel(id);
  }
}

/**
 * A server says its game set moved. Debounced: one response can carry several
 * bumps (a save that also finished a game), and they must cost one re-ask.
 */
function onPush(_sourceId: string): void {
  if (cancelPush !== undefined) {
    return;
  }
  cancelPush = consoleAppScope().after(PUSH_DEBOUNCE_MS, 'the lobby\'s debounced re-ask after a push', () => {
    cancelPush = undefined;
    void refreshLobby();
  });
}

function onChannelHealthChanged(): void {
  updateLiveFlags();
  armPoll();
}

function updateLiveFlags(): void {
  let changed = false;
  const next = lobbyState.sources.map((source) => {
    const base = channelBases.get(source.id);
    const live = base !== undefined && lobbyChannelHealthy(base);
    if (live !== source.live) {
      changed = true;
      return {...source, live};
    }
    return source;
  });
  if (changed) {
    lobbyState.sources = next;
  }
}

/** Every source in scope is pushing → the poll may stretch to its long interval. */
function allLive(): boolean {
  const scoped = lobbyState.sources.filter((s) => s.kind === 'local' || lanInScope());
  return scoped.length > 0 && scoped.every((s) => s.live);
}

// ── The age clock ──────────────────────────────────────────────────────────
//
// ⚠️ Every timer in this module is OWNED by the PAGE's scope (`consoleAppScope()`
// — the lobby lives as long as the page does and is never ended by a game that
// comes and goes) and is taken back through the cancel / disarm it was armed
// with — never a bare `setTimeout` / `clearTimeout` pair (under jsdom `window.*`
// and the Node globals are two different timer systems, so a mismatched clear
// silently does nothing and the timer outlives its screen). Module state is
// shared across specs here, so that leak corrupts later ones. The age clock and
// the fallback poll are LIVENESS chains (each tick re-arms the next): they ride
// the page's scope precisely because it is never taken back under them.

/** The pending age tick's cancel (idempotent). */
let cancelAgeTick: () => void = () => {};

/**
 * Creation times of rows ANOTHER screen hangs on this clock, by consumer (the
 * campaigns list). Pushed by that screen, never pulled — this module must not
 * import the screens that read it.
 */
const foreignAgeRows = new Map<string, ReadonlyArray<number>>();

/**
 * A screen that reads `nowMs` hands over its rows' creation times (an empty
 * list when it leaves), so the tick keeps the cadence the freshest row ON
 * SCREEN needs — a campaign created seconds ago counts up live exactly like a
 * fresh game — and a changed row set starts counting at once.
 */
export function setLobbyAgeRows(consumer: string, createdTimesMs: ReadonlyArray<number>): void {
  if (createdTimesMs.length === 0) {
    foreignAgeRows.delete(consumer);
  } else {
    foreignAgeRows.set(consumer, [...createdTimesMs]);
  }
  if (lobbyState.open) {
    tickAges();
  }
}

/**
 * Advance the shared clock and re-arm at the cadence the FRESHEST row needs:
 * a game created seconds ago counts up every second, a list of week-old ones
 * costs a tick a minute. One timer, one reactive write, every label moves.
 */
function tickAges(): void {
  lobbyState.nowMs = Date.now();
  armAgeClock();
}

function armAgeClock(): void {
  cancelAgeTick();
  if (!lobbyState.open) {
    return;
  }
  const rows = lobbyRows();
  const created = rows.length > 0 ?
    rows.map((row) => row.game.createdTimeMs) :
    lobbyState.archive.map((game) => game.createdTimeMs);
  for (const times of foreignAgeRows.values()) {
    created.push(...times);
  }
  const next = created.reduce(
    (fastest, at) => Math.min(fastest, lobbyAgeTickMs(lobbyAge(at, lobbyState.nowMs))),
    60_000);
  cancelAgeTick = consoleAppScope().after(next, 'the lobby age clock\'s next tick', tickAges);
}

function stopAgeClock(): void {
  cancelAgeTick();
}

// ── The fallback poll ──────────────────────────────────────────────────────

/** The pending fallback poll's cancel (idempotent). */
let cancelPoll: () => void = () => {};

function pollIntervalMs(): number {
  updateLiveFlags();
  const live = allLive();
  if (lobbyState.open) {
    return live ? POLL_OPEN_LIVE_MS : POLL_OPEN_FALLBACK_MS;
  }
  return live ? POLL_IDLE_LIVE_MS : POLL_IDLE_FALLBACK_MS;
}

/**
 * Re-arm the single poll timer at the cadence the CURRENT state deserves. A
 * one-shot timer rather than an interval on purpose: the cadence is re-decided
 * after every refresh, so a channel that drops is answered within one tick.
 */
function armPoll(): void {
  cancelPoll();
  if (!watching) {
    return;
  }
  cancelPoll = consoleAppScope().after(pollIntervalMs(), 'the lobby\'s next fallback poll', () => {
    void refreshLobby();
  });
}

// ── Lifecycle ──────────────────────────────────────────────────────────────

let watching = false;
let stopLanWatch: (() => void) | undefined;

function onVisible(): void {
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
    return;
  }
  // Coming back from a suspended / backgrounded shell: timers were throttled
  // and the list is as old as the sleep was long. Re-ask, unless we just did.
  const age = lobbyState.lastRefreshAt === undefined ? Infinity : Date.now() - lobbyState.lastRefreshAt;
  if (age >= FOCUS_MIN_AGE_MS) {
    void refreshLobby();
  }
}

/**
 * Start the background watch: the local source only, live + slowly polled. This
 * is what keeps CONTINUE and the menu badge honest while the player is looking
 * at the main menu, without touching the LAN.
 */
export function startLobbyWatch(displayName: string): void {
  if (watching) {
    setLobbyIdentity(displayName);
    return;
  }
  watching = true;
  lobbyState.identity = displayName;
  ensureLocalSource();
  openChannel(LOCAL_SOURCE_ID, wsBaseUrl());
  if (typeof window !== 'undefined') {
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
  }
  // Discovery pushes host add/remove asynchronously; a host that appears while
  // the list is OPEN must become a source (and be asked) without a poll tick.
  stopLanWatch = watch(
    () => [lanState.hosts, lanState.manual] as const,
    () => {
      syncLanSources();
      if (lanInScope()) {
        void refreshLobby();
      }
    },
  );
  void refreshLobby();
}

export function stopLobbyWatch(): void {
  watching = false;
  // (A STOP WITHDRAWS WHAT THE WATCH ASKED MID-FLIGHT: a push, a LAN host, a focus that landed during a running sweep
  // left the replay flag up, and the sweep's end replayed it — a request after the stop (#391). What is asked after
  // the stop raises the flag again, honestly.)
  pendingAgain = false;
  lobbyState.open = false;
  stopAgeClock();
  cancelPoll();
  if (cancelPush !== undefined) {
    cancelPush();
    cancelPush = undefined;
  }
  stopLanWatch?.();
  stopLanWatch = undefined;
  closeAllChannels();
  clearHighlights();
  if (typeof window !== 'undefined') {
    window.removeEventListener('focus', onVisible);
    document.removeEventListener('visibilitychange', onVisible);
  }
}

/**
 * The player opened «Мои партии». This ALWAYS re-asks — the screen showing
 * something is never a reason not to check whether it is still true.
 */
export function openLobbyList(): Promise<void> {
  lobbyState.open = true;
  lobbyState.nowMs = Date.now();
  armAgeClock();
  syncLanSources();
  return refreshLobby();
}

export function closeLobbyList(): void {
  lobbyState.open = false;
  stopAgeClock();
  // The MENU SCOPE keeps LAN channels alive past the screen: the badges and
  // the campaigns list stay push-fed at the menu root. Without it (in-game,
  // tests) closing the screen retires the LAN entirely, as it always did.
  if (!menuScopeHeld) {
    for (const source of lobbyState.sources) {
      if (source.kind === 'lan') {
        closeChannel(source.id);
      }
    }
  }
  syncLanSources();
  armPoll();
}

/**
 * The active profile changed (or resolved for the first time). Everything the
 * old name produced is dropped, and the new one is asked immediately — this is
 * the path that used to not exist, which is why a late identity meant an empty
 * list until the app was restarted.
 */
export function setLobbyIdentity(displayName: string): void {
  if (lobbyState.identity === displayName) {
    return;
  }
  lobbyState.identity = displayName;
  lobbyState.localRows = [];
  lobbyState.lanRows = [];
  lobbyState.archive = [];
  lobbyState.archiveStatus = 'idle';
  lobbyState.hydrated = false;
  clearHighlights();
  lobbyState.sources = lobbyState.sources.map((s) => ({...s, status: 'idle', lastOkAt: undefined, failures: 0, lastError: ''}));
  if (watching) {
    void refreshLobby();
  }
}

/** Tests: full teardown of the module's shared state. */
export function resetLobbyStateForTesting(): void {
  stopLobbyWatch();
  stopAgeClock();
  foreignAgeRows.clear();
  menuScopeHeld = false;
  seqs.clear();
  endpointCache.clear();
  hosts = new Map();
  ownVersion = '';
  inFlight = undefined;
  pendingAgain = false;
  lobbyState.identity = '';
  lobbyState.sources = [];
  lobbyState.localRows = [];
  lobbyState.lanRows = [];
  lobbyState.archive = [];
  lobbyState.archiveStatus = 'idle';
  lobbyState.refreshing = false;
  lobbyState.newIds = [];
  lobbyState.lastRefreshAt = undefined;
  lobbyState.hydrated = false;
}
