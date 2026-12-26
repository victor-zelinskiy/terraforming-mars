import {Color} from '../Color';
import {Message} from '../logs/Message';
import {SpaceId} from '../Types';
import {PlacementIllegalReason} from '../inputs/PlacementIllegalReason';
import {SpaceType} from './SpaceType';
import {SpaceBonus} from './SpaceBonus';
import {TileType} from '../TileType';
import {CardName} from '../cards/CardName';

/**
 * BoardInformation — the shared, render-agnostic vocabulary for the premium
 * "the board explains itself" layer (hover inspector / active-placement preview
 * / confirm modal / journal). A {@link BoardFact} is ONE explainable statement
 * about a cell or about placing on it: WHAT it is, WHO receives an effect, WHEN
 * (immediate vs endgame), and WHY (the source / rule).
 *
 * 100% deterministic + read-only — the server {@link BoardInformationEngine}
 * derives facts WITHOUT mutating game state, mirroring the real grant/scoring
 * logic (`Game.grantPlacementBonuses`, `calculateVictoryPoints`,
 * `Board.computeAdditionalCosts`) so the preview never promises a bonus the
 * commit won't grant.
 *
 * Ares: ADAPTED — `ares-adjacency-bonus` / `tile-owner-benefit` / `hazard-*`
 * facts are produced by the engine and render through the SAME surfaces as
 * every other fact (no Ares-specific UI). `ocean-upgrade` is the one category
 * still declared but never produced.
 */

/** Mirrors `src/server/boards/PlacementType.ts` (kept in common so models + client share it). */
export type BoardPlacementKind =
  'land' | 'ocean' | 'greenery' | 'city' | 'away-from-cities' | 'isolated' |
  'volcanic' | 'upgradeable-ocean' | 'upgradeable-ocean-new-holland' | 'city-tier' | 'ocean-removal' | 'city-move' | 'ocean-move' |
  'city-over-ocean';

/**
 * WHO receives a fact's effect. The single most important field — the UI groups
 * facts by recipient so a player NEVER confuses their own bonus with an
 * opponent's (greenery next to an opponent city scores VP for the OPPONENT).
 */
export type BoardFactRecipient =
  | {kind: 'current-player'}
  | {kind: 'player', color: Color}
  | {kind: 'tile-owner', color: Color}
  | {kind: 'neutral'}
  | {kind: 'nobody'};

/** WHEN the effect applies. `cost` = paid on placement; `endgame`/`future` = scoring. */
export type BoardFactTiming =
  'immediate' | 'on-confirm' | 'endgame' | 'future' | 'rule' | 'warning' | 'cost';

export type BoardFactSeverity =
  'info' | 'positive' | 'warning' | 'danger' | 'premium' | 'disabled';

export type BoardFactCategory =
  | 'cell-status'
  | 'printed-placement-bonus'
  | 'ocean-adjacency-bonus'
  // The placement's OWN immediate global-parameter / TR effect (greenery → +1 O₂/+1 TR,
  // ocean → +1 ocean/+1 TR). Deterministic per kind for the standard placements.
  | 'placement-effect'
  | 'city-greenery-scoring'
  | 'future-scoring'
  | 'map-special-zone'
  // The tile/cell is OFF the normal Mars adjacency grid (a reserved off-Mars
  // city slot — Maxwell Base / Ganymede Colony / …). Explains WHY normal
  // city-greenery / ocean-adjacency facts do not apply here.
  | 'external-area'
  | 'restriction'
  | 'reserved-area'
  | 'tile-owner-benefit'
  | 'placement-cost'
  | 'placement-discount'
  | 'placement-penalty'
  | 'card-trigger'
  | 'corporation-trigger'
  | 'milestone-progress'
  // Ares (produced when the module is on; `ocean-upgrade` is declared only):
  | 'ares-adjacency-bonus'
  | 'hazard-penalty'
  | 'hazard-cleanup'
  | 'ocean-upgrade'
  // A TILE MOVING between two cells (Turmoil Redux TR14 Re-settlement):
  // `tile-move` — the standing facts of the move itself (which cells a city can
  // reach, the cell it frees, the stack it leaves shorter); `tile-departure` —
  // what the FORMER cell stops giving (the greeneries the city no longer
  // scores, a neighbour that loses an adjacent city). A departure is a loss
  // and must read as one on the field.
  | 'tile-move'
  | 'tile-departure'
  // WHAT A LIFTED TILE UNCOVERS (the «ПРОСВЕТ» law, Turmoil Redux TR47): the
  // printed bonus the cell will pay again to the next tile, the reserve that
  // will take an ocean again — or the piece that STAYS and uncovers nothing
  // (a city over its water, a stack). ONE function states it for a removal,
  // a move's source, a remove-and-replace and the hover of an occupied cell.
  | 'uncovered-bonus';

export type BoardFactSource = {
  type:
    | 'board-cell' | 'adjacent-tile' | 'tile' | 'card' | 'corporation'
    | 'map-rule' | 'global-rule' | 'ares-placeholder';
  /** A space id / card name / rule key, when there's a concrete anchor. */
  id?: string;
  label?: string | Message;
  /** Owner of the source (e.g. the adjacent city's owner). */
  ownerColor?: Color;
};

/**
 * A resource delta rendered as a premium chip — same vocabulary as
 * `ActionEffect` (icon resolved via `iconClassFor`; the pseudo-keys `tr`/`cards`
 * render a styled badge). `current`/`resulting` drive a `N → M` preview when a
 * single pool is affected.
 */
export type BoardFactDelta = {
  icon: string;
  amount: number;
  direction: 'gain' | 'cost';
  current?: number;
  resulting?: number;
  /** Unit suffix for global parameters (`'%'` / `'°C'`). */
  unit?: string;
  /** When true the delta is a PRODUCTION change (rendered in a production frame). */
  production?: boolean;
};

export type BoardFact = {
  id: string;
  category: BoardFactCategory;
  timing: BoardFactTiming;
  severity: BoardFactSeverity;
  recipient: BoardFactRecipient;
  title: string | Message;
  description?: string | Message;
  // Optional i18n substitution params for the title / description text (when the
  // text carries `${0}` placeholders, e.g. a dynamic amount). The client binds
  // them via `v-i18n` so the number is localized + substituted, not baked.
  params?: ReadonlyArray<string>;
  source?: BoardFactSource;
  /**
   * WHY this member of a shared pool moves it (an i18n key — «Oxygen»,
   * «Greenery tile»): a POOL fact is titled by its pool, so when several of
   * them merge into one change-vector (the oxygen step's TR, the chained
   * temperature step's TR, a Redux greenery's own TR) the breakdown would
   * otherwise read «TR +1 · TR +1». Never a second label on a lone row.
   */
  reason?: string;
  /**
   * The BOARD CELLS that make this fact true — the adjacent oceans paying the
   * M€, the greeneries a city will score, the hazards behind a production
   * penalty, the tiles a planetary event rewrites. Filled ONLY where a fact is
   * genuinely spatial, always from the same rule source that computed the
   * fact's own numbers (never a parallel re-derivation), so a UI that lights
   * these cells can never disagree with the fact it explains. Absent = the
   * fact is about the placement cell itself / not spatial.
   */
  spaces?: ReadonlyArray<SpaceId>;
  /**
   * The named {@link spaces} RECEIVE THE PLACER'S CUBE with this placement (TR79 Ferrus Academy's first city — the ring
   * its cubes reserve). The board draws a SILHOUETTE of the player's cube on each, before the press, instead of a
   * relation wash: the cells are not neighbours that pay or score, they are where the cubes will stand. Structural.
   */
  reservesSpaces?: true;
  /**
   * What ONE of the named `spaces` contributes when the fact is a SUM over
   * them — the adjacent oceans' M€ (`oceans × rate`), a city's greeneries
   * (+1 VP each). The cell dossier's neighbour ring prints it beside each
   * neighbour (TR67): stated by the server from the same rule call, never
   * divided on the client. Absent when the members contribute unequally (a
   * fact naming ONE cell carries its own `delta` / `vp`).
   */
  each?: {delta?: BoardFactDelta, vp?: number};
  delta?: BoardFactDelta;
  /**
   * The delta lands on the CARD the player chose BEFORE the cell — a reward
   * whose amount the cell decides and whose target a step of the same play
   * picked first (Turmoil Redux TR21 Arboretum: «+3 data · for 3 adjacent
   * cities» onto the chosen card). The server cannot know that pick (the
   * staged play has not been sent); the client resolves it from its own
   * staged answer and prints that card's `before → after` beside the delta —
   * two server numbers added, no rule computed. Names the resource icon.
   */
  landsOnChosenCard?: {resource: string};
  /**
   * A SECOND-ORDER reaction: another card ANSWERING what this placement makes
   * the card grant (Martian Fiber's M€ for Arboretum's data) — the effect
   * forecast's own grant pass restated for the cell. The dossier groups it as
   * «Сработает», the composers' word for the same thing.
   */
  reaction?: boolean;
  /**
   * THE PLACER'S OWN TABLE ANSWERS this tile (T15 · CD — Herbivores' animal for a greenery, Pets' for a city, Rover
   * Construction's M€, Red Museum's «decided by the cell»): a fact of one of the placer's OWN cards' `tilePlacedPreview`
   * (`tileTriggerFacts`). Structural — the dossier reads it as «Сработает», the composers' word for the table's answer,
   * never mixed into what the CELL gives («Вы получите»). Another seat's card answering is a recipient fact instead.
   */
  tableAnswer?: boolean;
  /**
   * The id of the fact a `reaction` ANSWERS — the grant it is the table's reply
   * to (Martian Fiber's M€ answering TR30 Red Museum's «+2 data», or TR21's data
   * for the adjacent cities). Structural, so the dossier reads the consequence
   * WITH its cause on that very row instead of guessing which row it belongs to.
   */
  answers?: string;
  vp?: {from: number, to: number};
  /**
   * A COUNT this placement advances (milestone / award standing), rendered as a
   * `from → to` badge with the claim threshold when there is one. Distinct from
   * `delta` because there is no resource pool and no icon — inventing one
   * (`card-resource-milestone`) would render a missing sprite.
   */
  progress?: {from: number, to: number, target?: number};
  sortOrder?: number;
  visibleIn?: ReadonlyArray<'hover' | 'placement-preview' | 'confirm-modal' | 'journal'>;
};

/** A light structured header for the hover inspector (what's physically on the cell). */
export type BoardCellStatus = {
  content: 'empty' | 'ocean' | 'city' | 'greenery' | 'special-tile' | 'hazard';
  ownerColor?: Color;
  /** Card name / tile label for a special tile or a city built by a card. */
  tileLabel?: string | Message;
  /** Land / Ocean reserve / Cove / Deflection Zone / Colony reserve. */
  spaceTypeLabel?: string | Message;
  /** Why the cell can never host a normal placement. */
  reserved?: 'noctis' | 'colony' | 'restricted' | 'nomad';
  /** The popover KICKER (i18n key): "Empty land" / "Land with a bonus" / "Ocean
   *  area" / "Ocean" / "City" / "Special city" / "Special tile" / … */
  header?: string | Message;
  /** True for a SPECIAL / composite tile (Capital, New Holland, Lava Flows, …) —
   *  it does NOT degrade to an ordinary city/ocean/greenery in the UI; its NAME
   *  (`tileLabel`) is shown next to the header. */
  special?: boolean;
  /** What the tile counts AS for rules/scoring (a composite tile can be several).
   *  Drives a "Counts as: city, ocean" line. Empty for an ordinary tile. */
  countsAs?: ReadonlyArray<'city' | 'ocean' | 'greenery'>;
  /** True when the cell is OFF the normal Mars adjacency grid (a reserved
   *  off-Mars city slot — Maxwell Base / Ganymede Colony / Dawn City / …).
   *  Such a tile does NOT participate in Mars city-greenery / ocean-adjacency
   *  scoring even when it `countsAs` a city/ocean; the UI suppresses those facts
   *  and shows an "external area" note instead. (`countsAs` ≠ "scores".) */
  external?: boolean;
  /**
   * THE CITY STACK (Turmoil Redux — Skyscrapers): how many city tiles stand
   * on this cell, one on top of the other. Present only from 2 up — the
   * popover names the height and lists each tier's own scoring; an ordinary
   * city carries no field.
   */
  stackHeight?: number;
  /**
   * TWO TILES ON ONE CELL (Turmoil Redux TR44 Aquatic Research Station): the
   * plain ocean lying UNDER the city, a piece of its own — the inspector says
   * «two tiles» and that the ocean still pays its neighbours. Absent for a
   * composite (Ocean City is ONE tile that counts as both) and for every
   * ordinary cell.
   */
  under?: 'ocean';
};

/** One player's Asteroid-Deflection-Zone plant-protection status. */
export type ZonePlayerProtection = {
  color: Color;
  /** active = all their tiles are in the zone; the two `inactive-*` say WHY not. */
  status: 'active' | 'inactive-no-zone-tiles' | 'inactive-has-tiles-outside';
};

/** Per-player protection status for a map special zone (Hollandia deflection zone). */
export type ZoneProtection = {
  zoneName: string | Message;
  statuses: ReadonlyArray<ZonePlayerProtection>;
};

/**
 * ONE CELL AS THE CONSOLE'S CELL DOSSIER DRAWS IT (Turmoil Redux TR67 «КЛЕТКА —
 * ОДНО ДОСЬЕ»): the server's own model of the square — its printed kind and
 * bonus as DATA, the piece standing on it, whose it is. The client draws it
 * and decides nothing (no adjacency, no rule).
 */
export type CellPortraitPiece = {
  space: SpaceId;
  /** The printed kind of the square (land / ocean reserve / cove / …). */
  spaceType: SpaceType;
  /** A VOLCANIC square (the board's own mark) — the portrait's ground wears it, as the field's cell does. */
  volcanic?: true;
  /** The printed placement bonus — the cell's own face. */
  bonus: ReadonlyArray<SpaceBonus>;
  /** The piece on top (a pile's top, the city over its water) — absent on an empty square. */
  tileType?: TileType;
  ownerColor?: Color;
  /** TR44: the plain ocean lying under the city (`cellPieces`). */
  under?: TileType;
  /** Skyscrapers: the stack's height, from 2 up. */
  stackHeight?: number;
  /** An Ares hazard stands here (`tileType` names which). */
  hazard?: boolean;
  /** A square that never takes an ordinary tile (Noctis / a colony slot / restricted / the nomads' camp). */
  reserved?: BoardCellStatus['reserved'];
};

/** The inspected cell, its source card and its six neighbours. */
export type CellPortrait = CellPortraitPiece & {
  /** The CARD that put the tile here (`tile.card`) — the dossier's source chip; absent for a standard project / a conversion. */
  sourceCard?: CardName;
  /**
   * The six neighbours in TRUE board geometry, clockwise from the top-left
   * (the engine's own `getAdjacentSpacesClockwise`: top-left, top-right,
   * right, bottom-right, bottom-left, left); `null` = the board's edge — no
   * hex. Empty for an off-Mars slot (it has no neighbours at all).
   */
  neighbours: ReadonlyArray<CellPortraitPiece | null>;
};

/** Hover info for a cell — no placement context (what IS here + the standing rules). */
export type BoardCellInfo = {
  space: SpaceId;
  status: BoardCellStatus;
  /** TR67: the cell as the console dossier draws it (optional — an older cached payload still renders). */
  portrait?: CellPortrait;
  /** One-line passive description under the header (e.g. "This cell is occupied
   *  by an ocean." / "A tile can be placed here when an action allows it."). */
  description?: string | Message;
  /** For a map special zone (deflection zone) — the per-player protection status. */
  zoneProtection?: ZoneProtection;
  facts: ReadonlyArray<BoardFact>;
};

/**
 * The consequences of placing `kind` on `space` for `player`, grouped by intent
 * so the UI renders "Стоимость / Вы получите / Получит X / Конец игры / Риск /
 * Правило" blocks directly. `legal` mirrors the server's availability; an illegal
 * cell carries `illegalReason` (and the cost/warning facts that explain it).
 */
export type BoardPlacementPreview = {
  space: SpaceId;
  kind: BoardPlacementKind;
  legal: boolean;
  illegalReason?: PlacementIllegalReason;
  costFacts: ReadonlyArray<BoardFact>;
  immediateFacts: ReadonlyArray<BoardFact>;
  recipientFacts: ReadonlyArray<BoardFact>;
  warningFacts: ReadonlyArray<BoardFact>;
  futureScoringFacts: ReadonlyArray<BoardFact>;
  ruleFacts: ReadonlyArray<BoardFact>;
  /**
   * Standing-progress facts (milestones + awards this placement advances). Kept
   * OUT of `futureScoringFacts`: a milestone is claimed during the game, not
   * scored at game end, and mixing the two made "At game end" lie. Optional so an
   * older cached payload still renders.
   */
  progressFacts?: ReadonlyArray<BoardFact>;
  /**
   * Does this pick actually put a TILE down? (`SelectSpace.placementEffect ===
   * 'tile'`.) A claim / a camp move puts a MARKER on the cell instead, so the
   * "nothing else happens" line must not promise a tile that never lands.
   * Optional so an older cached payload still renders — absent reads as `true`,
   * the overwhelming majority.
   */
  placesTile?: boolean;
  cancellable?: boolean;
  cancelReason?: string | Message;
};

/**
 * Pure grouping of facts by RECIPIENT for the premium UI — the one place the
 * "who gets what" ordering lives (current player first, then each other player,
 * then neutral/nobody). Unit-testable (no Vue / DOM). The viewer's own color
 * collapses `{kind:'player'|'tile-owner', color===viewer}` into `current-player`
 * so a self-owned adjacent city reads as "Вы получите", not "Получит <вы>".
 */
export type BoardFactGroup = {
  /** Stable key for `v-for` / dedup. */
  key: string;
  recipient: BoardFactRecipient;
  facts: ReadonlyArray<BoardFact>;
};

export function groupFactsByRecipient(
  facts: ReadonlyArray<BoardFact>,
  viewerColor?: Color): ReadonlyArray<BoardFactGroup> {
  const groups = new Map<string, BoardFactGroup>();
  for (const fact of facts) {
    const recipient = normalizeRecipient(fact.recipient, viewerColor);
    const key = recipientKey(recipient);
    let group = groups.get(key);
    if (group === undefined) {
      group = {key, recipient, facts: []};
      groups.set(key, group);
    }
    (group.facts as Array<BoardFact>).push(fact);
  }
  // A Map preserves insertion (first-seen) order, so values() is already ordered.
  return [...groups.values()]
    .sort((a, b) => recipientRank(a.recipient) - recipientRank(b.recipient));
}

function normalizeRecipient(recipient: BoardFactRecipient, viewerColor?: Color): BoardFactRecipient {
  if (viewerColor !== undefined &&
      (recipient.kind === 'player' || recipient.kind === 'tile-owner') &&
      recipient.color === viewerColor) {
    return {kind: 'current-player'};
  }
  return recipient;
}

function recipientKey(recipient: BoardFactRecipient): string {
  switch (recipient.kind) {
  // ONE SEAT, ONE HEAD: what it gains as the owner of a tile and what it may lose as a player are its two rows, not two blocks under
  // one name («FUZZ1 +1 · FUZZ1 −4» stood in a column with no room to spare).
  case 'player':
  case 'tile-owner':
    return `seat:${recipient.color}`;
  default:
    return recipient.kind;
  }
}

function recipientRank(recipient: BoardFactRecipient): number {
  switch (recipient.kind) {
  case 'current-player': return 0;
  case 'tile-owner': return 1;
  case 'player': return 2;
  case 'neutral': return 3;
  case 'nobody': return 4;
  }
}
