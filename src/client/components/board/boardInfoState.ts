/**
 * @console-shared LIVE — console native stands on this file, so it is NOT covered
 * by the desktop-UI deprecation. Full quality bar applies (tests, guards, i18n).
 * Before changing it, check the console consumers in docs/DESKTOP_DEPRECATION_AUDIT.md.
 */
import {reactive} from 'vue';
import {SpaceId} from '@/common/Types';
import {Color} from '@/common/Color';
import {BoardName} from '@/common/boards/BoardName';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import {BoardCellInfo, BoardPlacementKind, BoardPlacementPreview} from '@/common/boards/BoardInformationFacts';
import {PlacementEffect} from '@/common/models/PlayerInputModel';
import {CardName} from '@/common/cards/CardName';
import {paths} from '@/common/app/paths';
import {apiUrl} from '@/client/utils/runtimeConfig';
import {fetchPreview} from '@/client/utils/previewFetch';
import {consoleSessionScope} from '@/client/console/session/consoleSession';

/**
 * Module-level reactive store for the premium BoardInformation hover inspector.
 * Survives PlayerHome's `:key` remount (like `journalState`). The board-hover
 * delegate (`Board.vue`) writes the hovered cell; `BoardCellInfoPopover.vue`
 * reads the fetched facts. A short debounce + a per-(color,space) cache keep the
 * bounded `/api/game/board-cell-preview` calls light. No-op under JSDOM / before
 * configuration (`cfg.participantId` unset) so tests don't hit the network.
 */
type Config = {
  participantId: string | undefined;
  color: Color | undefined;
  boardName: BoardName | undefined;
  players: ReadonlyArray<PublicPlayerModel>;
};

type State = {
  /** The cell currently hovered (hover inspector). */
  spaceId: SpaceId | undefined;
  info: BoardCellInfo | undefined;
  loading: boolean;
  // BRD-3 (docs/PERFORMANCE_AUDIT.md): the hovered cell's bounding rect captured at
  // hover-ENTER (the delegate already holds the element), so the popover reads a
  // stored rect instead of running a `querySelector` + layout-forcing
  // `getBoundingClientRect` inside its position computed. undefined when the
  // caller didn't supply one (e.g. the `i` badge) → the popover falls back to
  // the query.
  cellRect: DOMRect | undefined;
  /**
   * The hovered cell was written by an INVISIBLE cursor — the console board's selection while neither an inspection
   * nor a placement is live (it seeds on the centre at boot and warms the cell's facts so the inspection opens with
   * its dossier). The facts are wanted; the cell's «i» marker must NOT light up for a cursor the player cannot see.
   */
  quiet: boolean;
  cfg: Config;
};

export const boardInfoState: State = reactive({
  spaceId: undefined,
  info: undefined,
  loading: false,
  cellRect: undefined,
  quiet: false,
  cfg: {participantId: undefined, color: undefined, boardName: undefined, players: []},
});

const infoCache = new Map<string, BoardCellInfo>();
const previewCache = new Map<string, BoardPlacementPreview>();
/** Bumped every time the caches are dropped, so an answer that left before the drop never lands after it. */
let cacheEpoch = 0;
const prefetchEpochOf = new Map<string, number>();
// ON THE FLOW KERNEL (architecture v2 — PLAN §10 · C1): the hover's debounce is a GUARANTEED release of the session —
// the hover raised `loading`, and only the fetch behind this beat lowers it again.
let disarmDebounce: () => void = () => {};
let hoverToken = 0;

export function configureBoardInfo(cfg: Partial<Config>): void {
  const c = boardInfoState.cfg;
  // ALWAYS drop the cached facts. `configureBoardInfo` runs on every playerView
  // update (PlayerHome's playerkey remount → syncBoardInfo) and on a seat switch
  // — i.e. exactly when the board state may have changed. Without this a re-hover
  // would return STALE facts: a city's "+1 VP" after a 2nd greenery is placed
  // next to it, or "Mars Nomads camp" on a cell the nomads already left. The
  // facts are cheap + the fetch is debounced, so re-fetching on hover is fine.
  infoCache.clear();
  previewCache.clear();
  cacheEpoch++;
  if (cfg.participantId !== undefined) {
    c.participantId = cfg.participantId;
  }
  if (cfg.color !== undefined) {
    c.color = cfg.color;
  }
  if (cfg.boardName !== undefined) {
    c.boardName = cfg.boardName;
  }
  if (cfg.players !== undefined) {
    c.players = cfg.players;
  }
}

function cacheKey(spaceId: SpaceId, kind?: BoardPlacementKind, cleared = false, tileType?: number, sourceCard?: CardName, placementEffect?: PlacementEffect, staged = false, movedFrom?: SpaceId, printedBonusMultiplier?: number, government = false, creditedTo?: Color): string {
  return `${boardInfoState.cfg.color ?? ''}:${spaceId}:${kind ?? ''}:${cleared ? 'c' : ''}:${tileType ?? ''}:${sourceCard ?? ''}:${placementEffect ?? ''}:${staged ? 's' : ''}:${movedFrom ?? ''}:${printedBonusMultiplier ?? ''}:${government ? 'g' : ''}:${creditedTo ?? ''}`;
}

/**
 * The board-cell-preview URL for one cell. Exported for its spec
 * (tests/client/console/boardCellPreviewUrl.spec.ts): the two parameters a
 * client once forgot to send — `staged` and a move's `from` — change what the
 * server answers, so «is it on the wire» is pinned, not assumed.
 */
export function buildBoardCellUrl(spaceId: SpaceId, kind?: BoardPlacementKind, cleared = false, tileType?: number, sourceCard?: CardName, placementEffect?: PlacementEffect, staged = false, movedFrom?: SpaceId, printedBonusMultiplier?: number, government = false, creditedTo?: Color): string | undefined {
  return buildUrl(spaceId, kind, cleared, tileType, sourceCard, placementEffect, staged, movedFrom, printedBonusMultiplier, government, creditedTo);
}

function buildUrl(spaceId: SpaceId, kind?: BoardPlacementKind, cleared = false, tileType?: number, sourceCard?: CardName, placementEffect?: PlacementEffect, staged = false, movedFrom?: SpaceId, printedBonusMultiplier?: number, government = false, creditedTo?: Color): string | undefined {
  const cfg = boardInfoState.cfg;
  if (cfg.participantId === undefined) {
    return undefined;
  }
  const params = new URLSearchParams({id: cfg.participantId, space: spaceId});
  if (cfg.color !== undefined) {
    params.set('color', cfg.color);
  }
  if (kind !== undefined) {
    params.set('kind', kind);
  }
  // A remove-and-replace target (its tile is cleared before placement) → the
  // preview grants the cell bonus + treats the cell as a legal placement.
  if (cleared) {
    params.set('cleared', '1');
  }
  // The concrete tile being placed → a composite over-ocean tile's city VP.
  if (tileType !== undefined) {
    params.set('tile', String(tileType));
  }
  // The card driving the placement → its own space-dependent consequences
  // (Solar Farm's energy production per plant bonus on THIS cell, …).
  if (sourceCard !== undefined) {
    params.set('card', sourceCard);
  }
  // NOT every "pick a cell" places a tile. The server declares what this one
  // actually does (`SelectSpaceModel.placementEffect`), and the engine already
  // suppresses what a marker / camp-move does NOT earn — but only if it is
  // TOLD. Omitting it defaulted every prompt to `'tile'`, so an Arcadian
  // community's cell promised «ВЫ ПОЛУЧИТЕ · бонус клетки» (plus Ares
  // adjacency, VP and milestone progress) that the commit then granted to
  // nobody. `'tile'` is the default on both sides — send only the exceptions.
  if (placementEffect !== undefined && placementEffect !== 'tile') {
    params.set('effect', placementEffect);
  }
  // STAGED PLAY: the cell is picked BEFORE the card is paid, so the server
  // judges every affordability fact (Ares costs, «cannot afford», M€ deficits)
  // against money AFTER the card's own cost. Requires `card` naming the staged
  // card; the server falls back to the live answer when it can't gate it.
  if (staged) {
    params.set('staged', '1');
  }
  // A MOVE (Turmoil Redux TR14): the cell the city LEAVES. With it the server
  // reads `space` as the DESTINATION of that city (the cell as a placement,
  // with the old cell already vacated, plus what the old cell stops giving);
  // without it, as the SOURCE — the city under the cursor.
  if (movedFrom !== undefined) {
    params.set('from', movedFrom);
  }
  // The prompt's PRINTED-BONUS MULTIPLE (`SelectSpaceModel.printedBonusMultiplier` — TR79 Ferrus Academy's first
  // city): the commit pays the cell's printed bonus N times, so the dossier must be told to say so. Only the exception.
  if (printedBonusMultiplier !== undefined && printedBonusMultiplier > 1) {
    params.set('bonus', String(printedBonusMultiplier));
  }
  // THE WORLD GOVERNMENT PLACES THE TILE (P67 · GK — `SelectSpaceModel.governmentPlacement`, a card's action staged
  // before its press): the cell pays nobody, and the server reads it so only when TOLD — the press is in the action phase.
  if (government) {
    params.set('government', '1');
  }
  // THE TILE IS ANOTHER SEAT'S and this one only chooses its cell (`SelectSpaceModel.creditedTo` — Icy Impactors).
  if (creditedTo !== undefined) {
    params.set('credited', creditedTo);
  }
  return `${apiUrl(paths.API_GAME_BOARD_CELL_PREVIEW)}?${params.toString()}`;
}

export function hoverBoardCell(spaceId: SpaceId, rect?: DOMRect, opts?: {quiet?: boolean}): void {
  boardInfoState.spaceId = spaceId;
  boardInfoState.cellRect = rect;
  boardInfoState.quiet = opts?.quiet === true;
  const key = cacheKey(spaceId);
  const cached = infoCache.get(key);
  if (cached !== undefined) {
    boardInfoState.info = cached;
    boardInfoState.loading = false;
    return;
  }
  boardInfoState.info = undefined;
  boardInfoState.loading = true;
  const myToken = ++hoverToken;
  disarmDebounce();
  disarmDebounce = consoleSessionScope().guarantee(110, 'the cell hover\'s debounce', () => fetchInfo(spaceId, key, myToken));
}

function fetchInfo(spaceId: SpaceId, key: string, myToken: number): void {
  const url = buildUrl(spaceId);
  if (url === undefined || typeof fetch === 'undefined') {
    boardInfoState.loading = false;
    return;
  }
  fetchPreview<BoardCellInfo>(url)
    .then((info) => {
      if (info !== undefined) {
        infoCache.set(key, info);
      }
      if (myToken === hoverToken && boardInfoState.spaceId === spaceId) {
        boardInfoState.info = info;
      }
      if (myToken === hoverToken) {
        boardInfoState.loading = false;
      }
    });
}

/** Hover answers being warmed right now — never ask the same cell twice in flight. */
const prefetching = new Set<string>();
/** At most one ring of cells per call: a prefetch is a courtesy to the NEXT step, never a crawl of the board. */
const PREFETCH_MAX = 6;

/**
 * WARM the hover answers of the given cells (TR67 «КЛЕТКА — ОДНО ДОСЬЕ»): the
 * inspected cell names its six neighbours, a d-pad step always lands on one of
 * them, and a cached answer swaps the dossier in the SAME frame — a miss blanks
 * it for the debounce + the round trip. Silent: nothing is written to the
 * visible state, a failure is simply a later miss. Cached / in-flight cells are
 * skipped; under JSDOM / before configuration it does nothing.
 */
export function prefetchBoardCells(spaceIds: ReadonlyArray<SpaceId>): void {
  if (typeof fetch === 'undefined') {
    return;
  }
  for (const spaceId of spaceIds.slice(0, PREFETCH_MAX)) {
    const key = cacheKey(spaceId);
    if (infoCache.has(key) || prefetching.has(key)) {
      continue;
    }
    const url = buildUrl(spaceId);
    if (url === undefined) {
      return;
    }
    prefetching.add(key);
    fetchPreview<BoardCellInfo>(url).then((info) => {
      prefetching.delete(key);
      // A cache cleared meanwhile (a new view — `configureBoardInfo`) means this answer may be stale: drop it.
      if (info !== undefined && key === cacheKey(spaceId) && cacheEpoch === prefetchEpochOf.get(key)) {
        infoCache.set(key, info);
      }
    });
    prefetchEpochOf.set(key, cacheEpoch);
  }
}

/** The console cursor became visible (an inspection / a placement opened) or invisible again — on the SAME cell. */
export function setBoardCellHoverQuiet(quiet: boolean): void {
  boardInfoState.quiet = quiet;
}

export function clearBoardCellHover(spaceId: SpaceId): void {
  if (boardInfoState.spaceId === spaceId) {
    boardInfoState.spaceId = undefined;
    boardInfoState.info = undefined;
    boardInfoState.loading = false;
    boardInfoState.cellRect = undefined;
    hoverToken++;
  }
}

/**
 * Fetch a placement preview for one cell (active placement / confirm modal).
 * Cached per (color, space, kind). Returns undefined under JSDOM / before
 * configuration; the caller falls back to no preview.
 *
 * `staged` — a STAGED placement (the cell is picked before `sourceCard` is
 * paid): affordability facts fold the card's own unpaid cost in. Part of the
 * cache key — a staged and a live preview of the same cell answer differently
 * and must never share an entry.
 *
 * `movedFrom` — a MOVE's lifted city (`kind: 'city-move'`): the same cell reads
 * as a SOURCE without it and as a DESTINATION of that city with it, so it is
 * part of the cache key too.
 */
export function fetchBoardCellPreview(
  spaceId: SpaceId,
  kind: BoardPlacementKind,
  cleared = false,
  tileType?: number,
  sourceCard?: CardName,
  placementEffect?: PlacementEffect,
  staged?: boolean,
  movedFrom?: SpaceId,
  printedBonusMultiplier?: number,
  government?: boolean,
  creditedTo?: Color): Promise<BoardPlacementPreview | undefined> {
  const key = cacheKey(spaceId, kind, cleared, tileType, sourceCard, placementEffect, staged === true, movedFrom, printedBonusMultiplier, government === true, creditedTo);
  const cached = previewCache.get(key);
  if (cached !== undefined) {
    return Promise.resolve(cached);
  }
  const url = buildUrl(spaceId, kind, cleared, tileType, sourceCard, placementEffect, staged === true, movedFrom, printedBonusMultiplier, government === true, creditedTo);
  if (url === undefined || typeof fetch === 'undefined') {
    return Promise.resolve(undefined);
  }
  return fetchPreview<BoardPlacementPreview>(url)
    .then((preview) => {
      if (preview !== undefined) {
        previewCache.set(key, preview);
      }
      return preview;
    });
}
