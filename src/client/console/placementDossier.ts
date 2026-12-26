/*
 * PLACEMENT DOSSIER — the pure view-model of the console board-placement panel
 * (`ConsoleContextPanel`, placement mode).
 *
 * The panel is a TACTICAL READ of one cell, and this module owns its
 * information architecture so the component contains no copy decisions:
 *
 *   1. IDENTITY — what lands. The big title is the OBJECT (`Озеленение` /
 *      `Город` / a special tile's own name / `Маркер`), never the server's
 *      full sentence; the sentence survives only as a quiet action line, and
 *      only when it says something the identity block doesn't already
 *      (a real constraint like «рядом с вашим тайлом»). The identity comes
 *      from the TILE (`tileType` → the same tables the board and the journal
 *      read), then the placement KIND, never from the source card — Flooding
 *      places an OCEAN (see consolePlacementNextStep, same law).
 *   2. SECTIONS — the same server facts (`BoardPlacementPreview`), regrouped
 *      by INTENT: the cell's own toll (costs + risks) / what you receive /
 *      what other players receive / milestone-award progress / endgame VP /
 *      standing field rules. Pure re-grouping — no fact is invented here and
 *      none is re-derived (cross-cutting invariant: read-only projections).
 *
 * No Vue / DOM. The translator is injected (the component passes the app's
 * `translateText` family; specs pass a dictionary) so RU output is assertable.
 */

import {BoardFact, BoardFactDelta, BoardFactGroup, BoardFactSeverity, BoardFactTiming,
  BoardPlacementKind, BoardPlacementPreview, groupFactsByRecipient} from '@/common/boards/BoardInformationFacts';
import {Message} from '@/common/logs/Message';
import {CardName} from '@/common/cards/CardName';
import {Color} from '@/common/Color';
import {PlacementEffect} from '@/common/models/PlayerInputModel';
import {TileType, isSpecialTile} from '@/common/TileType';
import {canonicalTileName} from '@/client/console/consolePlacementNextStep';
import {isStockRow, StockPrice} from '@/client/console/afterPrice';
import {partyNameKey} from '@/client/console/parliament/partyNames';

/** Translate an English key, interpolating `${0}`/`${1}` from `params`. */
export type DossierTranslator = (key: string, params?: ReadonlyArray<string>) => string;

/**
 * The prompt's SHAPE — what lands and who drives it (the `SelectSpaceModel`
 * bits the identity reads). Lives here (pure TS) so the shell and the panel
 * share it without a type import from a .vue file (the mochapack trap).
 */
export type PlacementShape = {
  tileType?: TileType;
  placementType?: BoardPlacementKind;
  placementEffect?: PlacementEffect;
  sourceCard?: CardName;
  /** The SAME action's later placements (the multi-ocean cards) — the
   *  dossier's PLAN line. See `SelectSpaceModel.followUpPlacements`. */
  followUpPlacements?: ReadonlyArray<FollowUpPlacement>;
};

/** One later placement of the same action (mirror of the server marker). */
export type FollowUpPlacement = {tileType?: TileType};

/**
 * A structurally-known exchange behind this placement (convert plants — the
 * one placement whose price is an action cost, not a cell fact). Rendered as
 * the compact `N [icon] → [tile]` formula instead of the sentence title.
 */
export type PlacementConversion = {
  /** How many units are spent (the live, discount-adjusted price). */
  amount: number;
  /** Resource icon key of the spent side (`'plants'`). */
  icon: string;
};

/**
 * The identity line's SIZE TIER, chosen by length. Three steps, calibrated
 * against the whole tile-name corpus in the real font at the real column
 * width (`tests/e2e/console-placement-title-measure.spec.ts`) — never by eye
 * on a convenient sample: at 4K TV «Генераторы магнитного поля» took three
 * lines in the two-step ladder while «ОЗЕЛЕНЕНИЕ» looked perfect.
 */
export type PlacementTitleTier = 'base' | 'long' | 'dense';

export function placementTitleTier(title: string): PlacementTitleTier {
  // MEASURED at 4K TV against a 666 px title column (the probe prints the
  // table): base holds 15 characters on one line, long 22 — beyond that only
  // dense does. Cyrillic sets wider than Latin, so the thresholds are read
  // off the RU corpus and the Latin names simply get a quieter tier than they
  // strictly need.
  if (title.length > 22) {
    return 'dense';
  }
  return title.length > 15 ? 'long' : 'base';
}

export type PlacementIdentity = {
  /** The translated OBJECT name — the panel's big title. */
  title: string;
  /** The size tier the title renders in (see {@link placementTitleTier}). */
  tier: PlacementTitleTier;
  /** TRUE for a named special tile (drives the quiet «особый тайл» qualifier). */
  special: boolean;
  /** The tile whose art the identity swatch draws. Absent → no swatch (marker). */
  tileType?: TileType;
  /**
   * The server sentence, demoted — or `''` when it would only repeat what the
   * identity block already says (generic «Select space for X tile» titles, and
   * any title while the conversion formula carries the same information).
   */
  actionLine: string;
};

/** The three ordinary tiles name their type; the noun is the whole title. */
const ORDINARY_TITLE: Partial<Record<TileType, string>> = {
  [TileType.GREENERY]: 'Greenery',
  [TileType.CITY]: 'City',
  [TileType.OCEAN]: 'Ocean',
};

const KIND_TITLE: Partial<Record<BoardPlacementKind, string>> = {
  'greenery': 'Greenery',
  'city': 'City',
  'ocean': 'Ocean',
  'upgradeable-ocean': 'Ocean',
  'upgradeable-ocean-new-holland': 'Ocean',
  // A CITY TIER (Skyscrapers): the tile lands on top of the player's own city — the stack grows.
  'city-tier': 'City tier',
  // AN OCEAN REMOVAL (Water Export): the pick names the ocean that LEAVES the board.
  'ocean-removal': 'Ocean',
  // A CITY MOVE (Re-settlement): the object is the city that travels (a Capital names itself by its tile).
  'city-move': 'City',
  // AN OCEAN MOVE (Canyon Carving): the object is the ocean that travels.
  'ocean-move': 'Ocean',
  // A CITY OVER AN OCEAN (TR44): the object is the city — the water it lands on is the prompt's own sentence.
  'city-over-ocean': 'City',
};

/**
 * Generic prompt titles that say nothing beyond «place the tile the panel
 * already names». Compared TRANSLATED against the translated live title —
 * a raw-key comparison would silently die on `Message` titles, whose
 * `.message` i18n mutates in place on first render (invariant 1).
 */
const GENERIC_TITLE_KEYS: ReadonlyArray<string> = [
  'Select space for greenery tile',
  'Select space for city tile',
  'Select space for ocean tile',
  'Select space for city',
  'Select space for special city tile',
  'Select a space for a tile',
  // The two-ocean cards' FIRST prompt: its whole extra content («first», and
  // that a second follows) is carried by the follow-up PLAN line now — the
  // sentence would only restate it. The SECOND prompt's title is deliberately
  // NOT listed: «второй океан» is the one thing that prompt needs to say.
  'Select space for first ocean',
];

/** Parameterized generic titles — the param is the card / tile the identity
 *  block (title + source chip) already carries. */
const GENERIC_TITLE_PARAM_KEYS: ReadonlyArray<string> = [
  'Select space for ${0} tile',
  'Select space for ${0}',
];

/**
 * THE PLAN LINE — «после этой клетки будет ещё одно размещение, и вот какое».
 *
 * A multi-tile card's FIRST pick is where the player plans BOTH cells, so the
 * dossier announces the rest of the sequence as one compact constant line in
 * the identity head. Constant is load-bearing: the line depends on the PROMPT,
 * never on the focused cell, so it renders once and never flicks while the
 * player points (the panel's «nothing animates while the player points» law).
 * '' → no follow-up, no line.
 */
export function placementFollowUpLine(
  followUps: ReadonlyArray<FollowUpPlacement> | undefined,
  translate: DossierTranslator,
): string {
  if (followUps === undefined || followUps.length === 0) {
    return '';
  }
  const names = followUps.map((f) => {
    const ordinary = f.tileType !== undefined ? ORDINARY_TITLE[f.tileType] : undefined;
    const named = f.tileType !== undefined && ordinary === undefined ? canonicalTileName(f.tileType) : undefined;
    return translate(ordinary ?? named ?? 'Tile');
  });
  return followUps.length === 1 ?
    translate('Then one more placement: ${0}', [names[0]]) :
    translate('Then ${0} more placements: ${1}', [String(followUps.length), names.join(' · ')]);
}

/**
 * THE PLAY PLATE (T15 · CD) — a STAGED pick is the last reversible step of playing a card (or of a blue card's action),
 * and the board left the card's workspace — its crumb, its composer, its price — behind. The plate carries the card
 * ONTO the dossier in ONE row, at the height of the source chip it replaces: its art, its name and the price the one
 * POST charges. ONE row because the dossier may not scroll (console-ui.md): measured on the stand's busiest first cell,
 * the HEAD panel filled 1948 / 1948 px at 4K with the chip, and a two-row plate (a «last step · going back costs
 * nothing» line under the name) pushed it 167 px into a scroll — the truth that line carried is the BAR's (A «Разыграть
 * здесь · 15 M€», B «К карте»). The panel's eyebrow keeps naming the task («Размещение тайла»); the plate stands ABOVE
 * the identity, never in its place — the title is still the TILE (law 1) — it names no button, and it leaves with the
 * panel: through the commit's beat the dossier stands as it was pressed, and a plate that left first was swapped for the
 * source chip for that beat — the card's name jumped and its price was gone while the stock beside still read whole.
 */
export type StagedPlayPlate = {
  card: CardName;
  flow: 'play' | 'action';
  /** The price the one POST charges, when the arm knows it (an amount and its icon). */
  price?: {amount: number, icon: string};
  /** …and what that POST takes from the viewer's stock rows, unit by unit (`stockPriceOfBatch`): the cell's own readings stand on what it leaves. */
  paid?: StockPrice;
};

export function stagedPlayPlate(opts: {
  /** The staged arm's card, or undefined when the pick is not staged. */
  card: CardName | undefined,
  flow: 'play' | 'action' | 'law',
  receipt?: {amount: number, icon: string},
  paid?: StockPrice,
}): StagedPlayPlate | undefined {
  if (opts.card === undefined) {
    return undefined;
  }
  const flow = opts.flow === 'action' ? 'action' : 'play';
  return {
    card: opts.card,
    flow,
    ...(opts.receipt !== undefined && opts.receipt.amount > 0 ? {price: {amount: opts.receipt.amount, icon: opts.receipt.icon}} : {}),
    ...(opts.paid !== undefined && Object.keys(opts.paid).length > 0 ? {paid: opts.paid} : {}),
  };
}

export function placementIdentity(opts: {
  /** The live prompt title, ALREADY TRANSLATED by the caller (string titles
   *  via translateText, Message titles via translateMessage). */
  translatedTitle: string,
  tileType: TileType | undefined,
  placementType: BoardPlacementKind | undefined,
  placementEffect: PlacementEffect | undefined,
  sourceCard: CardName | undefined,
  /** A conversion formula is shown — the title is its sentence twin. */
  hasConversion: boolean,
  translate: DossierTranslator,
}): PlacementIdentity {
  const {tileType, translate} = opts;
  const special = isSpecialTile(tileType);

  let title: string;
  let swatch: TileType | undefined = tileType;
  if (tileType !== undefined) {
    const ordinary = ORDINARY_TITLE[tileType];
    // `canonicalTileName` covers every NAMED tile (specials, hazards); an
    // unknown enum value off a newer server degrades to the kind fallback.
    const named = ordinary === undefined ? canonicalTileName(tileType) : undefined;
    title = ordinary !== undefined ? translate(ordinary) :
      named !== undefined ? translate(named) :
        translate(KIND_TITLE[opts.placementType ?? 'land'] ?? 'Tile');
  } else if (opts.placementEffect !== undefined && opts.placementEffect !== 'tile' && opts.placementEffect !== 'move') {
    // A claim / a camp move puts a MARKER down — no tile, no swatch. (A MOVE
    // is not one of them: a real tile travels and lands — the kind names it.)
    title = translate('Marker');
    swatch = undefined;
  } else {
    title = translate(KIND_TITLE[opts.placementType ?? 'land'] ?? 'Tile');
    swatch = swatchForKind(opts.placementType);
  }

  return {
    title,
    tier: placementTitleTier(title),
    special,
    tileType: swatch,
    actionLine: actionLineOf(opts, title),
  };
}

/** A kind-only prompt (no tileType) still knows which ordinary art lands.
 *  Exported: the board reticle projects the SAME resolution (a convert-plants
 *  greenery arrives as `placementType: 'greenery'` with no tileType). */
export function swatchForKind(kind: BoardPlacementKind | undefined): TileType | undefined {
  switch (kind) {
  case 'greenery': return TileType.GREENERY;
  case 'city':
  case 'city-tier':
  case 'city-move':
  case 'city-over-ocean': return TileType.CITY;
  case 'ocean':
  case 'ocean-move': return TileType.OCEAN;
  default: return undefined;
  }
}

/**
 * The demoted server sentence — `''` when redundant. Degrades SAFELY: if a
 * candidate rendering doesn't match byte-for-byte (an exotic locale, a
 * mutated Message), the line simply shows — a redundant caption, never a
 * lost constraint.
 */
function actionLineOf(opts: {
  translatedTitle: string,
  tileType: TileType | undefined,
  sourceCard: CardName | undefined,
  hasConversion: boolean,
  translate: DossierTranslator,
}, objectTitle: string): string {
  const t = opts.translatedTitle.trim();
  if (t === '' || opts.hasConversion) {
    return '';
  }
  const {translate} = opts;
  const candidates: Array<string> = GENERIC_TITLE_KEYS.map((k) => translate(k));
  const params: Array<string> = [];
  if (opts.sourceCard !== undefined) {
    params.push(translate(opts.sourceCard));
  }
  const named = canonicalTileName(opts.tileType);
  if (named !== undefined) {
    params.push(translate(named));
  }
  for (const key of GENERIC_TITLE_PARAM_KEYS) {
    for (const p of params) {
      candidates.push(translate(key, [p]));
    }
  }
  // The title that IS the object's name (a bespoke «Озеленение» prompt).
  candidates.push(objectTitle);
  return candidates.some((c) => c.trim() === t) ? '' : t;
}

// ── sections ─────────────────────────────────────────────────────────

export type DossierSectionKey = 'effect' | 'spent' | 'gain' | 'reactions' | 'uncovers' | 'others' | 'tile' | 'source' | 'departure' | 'progress' | 'zone' | 'endgame' | 'rules';

/**
 * The card a reward THE CELL DECIDES will land on, as the staged play chose it
 * before the board (Arboretum: the data holder picked in the composer) — and
 * its live count. The server cannot know the pick (nothing was sent), so the
 * shell hands it in and a `landsOnChosenCard` fact prints that card's
 * `count → count + amount`: two server numbers added, no rule computed.
 */
export type DossierChosenTarget = {name: CardName, count: number};

/** One recipient's block inside «Получат другие игроки». */
export type DossierRecipientGroup = {
  key: string;
  recipient: BoardFactGroup['recipient'];
  rows: ReadonlyArray<DossierRow>;
};

export type DossierSection = {
  key: DossierSectionKey;
  /** English i18n key of the section head. */
  titleKey: string;
  /** The RENDERED lines (aggregated + compacted) — what the panel draws. */
  rows: ReadonlyArray<DossierRow>;
  /** Only the `others` section groups by recipient (player dot + name). */
  groups?: ReadonlyArray<DossierRecipientGroup>;
  /**
   * Rows that stand BEFORE the groups, addressed to nobody — a map zone's standing rule over the seats it sorts
   * (Hollandia's Deflection Zone). Read only by a grouped section.
   */
  lead?: ReadonlyArray<DossierRow>;
  /** Timings the section head already states — rows drop the matching tag. */
  stated: ReadonlyArray<BoardFactTiming>;
  /**
   * The section's own TOTAL, rendered beside its head. Today only the endgame
   * block earns one: what the player actually wants from it is «how many VP is
   * THIS cell worth», which is a sum the rows already contain but never state.
   */
  total?: number;
};

/**
 * The viewer's endgame VP from this placement — the sum of the rows in the
 * endgame block, and ONLY honest because the server has already partitioned
 * another player's scoring into `recipientFacts` (`classifyPlacementFacts`
 * tests `isOther` BEFORE the endgame branch). Never a re-derivation: it adds
 * up numbers the panel is showing.
 */
export function endgameVpTotal(facts: ReadonlyArray<BoardFact>): number | undefined {
  const scoring = facts
    .map((f) => f.vp)
    .filter((vp): vp is NonNullable<BoardFact['vp']> => vp !== undefined);
  // A total that repeats the single row above it is noise, not information.
  if (scoring.length < 2) {
    return undefined;
  }
  const sum = scoring.reduce((acc, vp) => acc + (vp.to - vp.from), 0);
  return sum === 0 ? undefined : sum;
}

// ── the compact vocabulary ───────────────────────────────────────────
//
// A placement panel states CONSEQUENCES; the full rule is one press away
// (`L3 Источник`), and the desktop hover popover keeps the server's own long
// wording. So the console shortens a known fact to a label a couch player
// reads in one glance — «Рейтинг терраформирования» → «РТ», «Озеленение
// приносит очки в конце игры» → «Сам тайл».
//
// KEYED ON THE FACT'S ENGLISH TITLE, deliberately. A `BoardFact` arrives as
// plain JSON off `/board-cell-preview` and its `title` is a STRING key — the
// i18n directive translates DOM text nodes, never the object — so unlike a
// `waitingFor` prompt title (a `Message` mutated in place, cross-cutting
// invariant 1) this key is stable for the payload's whole life. A `Message`
// title (a card-driven fact) never matches and keeps the server's text, which
// is also the fallback for anything this table has not met.

/**
 * A POOL's own name («Производство M€», «Растения»). Used for an aggregated
 * row AND as the fallback label of any single fact that moves a known pool:
 * the icon says which pool, the production frame says which of the two, so
 * the label must not repeat either — and must never be a cut-off sentence.
 */
const POOL_LABELS: Readonly<Record<string, string>> = {
  megacredits: 'M€',
  steel: 'Steel',
  titanium: 'Titanium',
  plants: 'Plants',
  energy: 'Energy',
  heat: 'Heat',
  tr: 'TR',
  cards: 'Cards',
  oxygen: 'Oxygen',
  temperature: 'Temperature',
  oceans: 'Oceans',
};

const COMPACT_TITLES: Readonly<Record<string, string>> = {
  // The terraforming rating is the console's most repeated row.
  'Terraform rating': 'TR',
  'Raises oxygen': 'Oxygen',
  'Raises temperature': 'Temperature',
  'Raises the ocean parameter': 'Oceans',
  'Adjacent to ocean': 'Next to an ocean',
  'Clears the hazard': 'Hazard cleared',
  'Build here to clear it': 'Hazard cleared',
  // The placed tile's own standing adjacency interaction (Ares). The section
  // head already says WHEN («ПРИ РАЗМЕЩЕНИИ РЯДОМ»), so the row names only
  // WHAT — the full trigger→outcome sentence is the row's own note.
  'Your tile will grant an adjacency bonus': 'Bonus to the neighbour',
  'Your tile will impose an adjacency cost': 'Adjacency cost',
  // Endgame scoring — the FACT for the chosen cell, not the rule behind it.
  'Greenery scores at game end': 'The tile itself',
  'Adjacent city scores at game end': 'Adjacent cities',
  'City will score for adjacent greeneries': 'Adjacent greeneries',
  'City scores for adjacent greeneries': 'Adjacent greeneries',
  'Capital will score for adjacent oceans': 'Adjacent oceans',
  'Capital scores for adjacent oceans': 'Adjacent oceans',
  'Commercial District will score for adjacent cities': 'Adjacent cities',
  'Commercial District scores for adjacent cities': 'Adjacent cities',
};

/** The compact i18n key for a fact's label — the server's own when unknown. */
export function compactTitleKey(fact: BoardFact): string | Message {
  if (typeof fact.title !== 'string') {
    return poolFallback(fact) ?? fact.title;
  }
  // (A PARTY's effect is titled by the party: the parliament's ONE name key, never the upstream «Марс вперед».)
  return COMPACT_TITLES[fact.title] ?? poolFallback(fact) ?? partyNameKey(fact.title);
}

/**
 * A fact the table has not met, whose delta moves a KNOWN POOL from a known
 * value, is named by the POOL — «Производство M€ 47 → 48», not «Производство
 * M€ за стандартный проект „Город"» cut off mid-word. Nothing is lost: the
 * icon (and the production frame) says which pool, the row's source chip or
 * the panel's own «ИСТОЧНИК» line says whose rule it is, and the full
 * sentence is one press away on L3.
 *
 * A pool-LESS delta (a card resource, a one-off cell bonus) keeps its title:
 * there the title is the only thing naming what happens.
 */
function poolFallback(fact: BoardFact): string | undefined {
  const d = fact.delta;
  if (d === undefined || d.current === undefined) {
    return undefined;
  }
  // (A PRODUCTION names itself: «М€ 80 → 83» over «М€ 0 → 1» were two rows of one name, told apart by a frame round a coin. Which
  //  one it is of stays the icon's.)
  return d.production === true && POOL_LABELS[d.icon] !== undefined ? 'Production level' : POOL_LABELS[d.icon];
}

// ── rows ─────────────────────────────────────────────────────────────

/** One reason behind an aggregated value — «Город иммигрантов +1». */
export type DossierReason = {
  key: string;
  /** i18n key (or a Message) naming the source / the effect. */
  label: string | Message;
  /** The signed contribution, already formatted («+1», «−2»). */
  amount: string;
};

/**
 * ONE rendered line of the dossier. The component makes no decisions: label
 * left, value right, an optional compact breakdown under it.
 */
export type DossierRow = {
  key: string;
  label: string | Message;
  /** i18n params for the label (a server title may carry `${0}`). */
  params?: ReadonlyArray<string>;
  severity: BoardFactSeverity;
  /** How many facts this row stands for — rendered as «×N» past 1. */
  count: number;
  delta?: CountedDelta;
  /** A bare «−4 M€» that the press really takes from the viewer's stock (the cell's toll) — never a warning's shortfall — or a
   *  bare «+4» it brings them at once (the cell's bonus, the party's answer): a figure with no «now → then», still a promise. */
  paid?: true;
  /**
   * The delta is a statement about the CELL, addressed to nobody (a move's
   * freed cell: «the next tile here collects this») — drawn as a neutral
   * «×N» chip, never as a signed gain of the player's.
   */
  neutralDelta?: boolean;
  vp?: number;
  /**
   * A VP POOL's change-vector (`current → resulting`) — a move's «City VP»:
   * the city scores one set of neighbours today and another after it lands,
   * which is ONE parameter moving, not a gain beside a loss. Rendered as the
   * vector with its members under it; `vp` stays the signed difference.
   */
  vpVector?: {from: number, to: number};
  progress?: {from: number, to: number, target?: number};
  /** The compact breakdown of an aggregated value. */
  reasons: ReadonlyArray<DossierReason>;
  /** The ONE secondary line (a forced loss explains itself). */
  note?: {text: string | Message, params?: ReadonlyArray<string>};
  /** A source chip, when it adds information the label does not carry. */
  source?: string;
  timingKey?: string;
  /**
   * WHERE the delta lands when it lands on the card the player chose before
   * the cell (`BoardFact.landsOnChosenCard`): that card and its count moving.
   */
  target?: {name: CardName, icon: string, from: number, to: number};
  /**
   * What the TABLE answers to this very delta (`BoardFact.reaction` — Martian
   * Fiber's M€ for the data landing on the chosen card): a «⚡» line under the
   * landing, the consequence read with its cause instead of a section of its own.
   */
  reactions?: ReadonlyArray<{key: string, label: string | Message, delta: BoardFactDelta, paid?: true}>;
};

function signed(n: number): string {
  return n < 0 ? `−${Math.abs(n)}` : `+${n}`;
}

/** A delta of the viewer's stock counted ON from what the press has already taken (`chained`) — its «now» is not the rail's. */
export type CountedDelta = BoardFactDelta & {chained?: true};
type CountedFact = Omit<BoardFact, 'delta'> & {delta?: CountedDelta};

/**
 * THE CELL'S PRICE LEAVES FIRST (the law of `afterPrice.ts`, on the board). The server writes every gain over the stock as it is
 * NOW, so a city of the Tharsis Republic on Vastitas Borealis' pole read «Стоимость размещения −4» and «М€ 458 → 461» — and the
 * rail then said 457. Every reading of a stock row goes on from what the price, and the section before it, have left of it.
 */
function countedOn(facts: ReadonlyArray<BoardFact>, moved: StockPrice): ReadonlyArray<CountedFact> {
  return facts.map((f): CountedFact => {
    const d = f.delta;
    const row = ownRow(f);
    const shift = row === undefined ? 0 : moved[row] ?? 0;
    if (d === undefined || shift === 0 || d.current === undefined) {
      return f;
    }
    // (A production of M€ stands below zero; a stock never does.)
    const floor = d.production === true ? Number.NEGATIVE_INFINITY : 0;
    const current = Math.max(floor, d.current + shift);
    return {...f, delta: {...d, current, resulting: Math.max(floor, current + deltaAmount(d)), chained: true}};
  });
}
/** The row of the viewer's rail this fact moves — a stock by its icon, an income by `production/<icon>`. */
function ownRow(f: BoardFact): string | undefined {
  return ownStock(f) ? f.delta?.icon :
    f.delta?.production === true && f.delta.unit === undefined && f.recipient.kind === 'current-player' ? `production/${f.delta.icon}` : undefined;
}
/** A fact that moves a row of the viewer's own stock. */
function ownStock(f: BoardFact): boolean {
  return f.delta !== undefined && f.delta.production !== true && f.delta.unit === undefined && isStockRow(f.delta.icon) &&
    f.recipient.kind === 'current-player' && f.landsOnChosenCard === undefined;
}
/** A bare gain of the viewer's that comes with the tile itself — no card, no seat and no later moment between. */
function broughtAtOnce(f: BoardFact): boolean {
  return f.timing === 'immediate' && f.recipient.kind === 'current-player' && f.delta?.direction === 'gain' && f.landsOnChosenCard === undefined;
}
/** What these facts do to the stock, added to what was done before them. */
function movedBy(facts: ReadonlyArray<BoardFact>, before: StockPrice): StockPrice {
  const out: Partial<Record<string, number>> = {...before};
  for (const f of facts) {
    const row = ownRow(f);
    if (f.delta !== undefined && row !== undefined) {
      out[row] = (out[row] ?? 0) + deltaAmount(f.delta);
    }
  }
  return out;
}

/** The signed contribution of a delta (a `cost` counts against the pool). */
function deltaAmount(delta: BoardFactDelta): number {
  return delta.direction === 'cost' ? -delta.amount : delta.amount;
}

/**
 * The aggregation key. Two facts merge only when they move the SAME pool from
 * the SAME starting value in the same direction — then, and only then, is
 * `current + Σ` the number the commit will produce. A row whose `current` the
 * server did not send (a pool-less gain) never merges: there is nothing to add
 * up honestly.
 */
function aggregationKey(fact: BoardFact, labelKey: string): string | undefined {
  const d = fact.delta;
  if (d !== undefined && d.current !== undefined) {
    return `d|${d.icon}|${d.production === true}|${d.direction}|${d.current}|${d.unit ?? ''}`;
  }
  if (fact.vp !== undefined && fact.reason !== undefined) {
    // A VP POOL — the same law as a resource pool above: members that move the
    // SAME score from the SAME current value are one vector, whichever way
    // each of them pushes (a move's «at the new space +2 · at the former −1»).
    return `p|${labelKey}|${fact.vp.from}`;
  }
  if (fact.vp !== undefined) {
    // Several adjacent cities are ONE statement about this cell: «Соседние
    // города ×2 · +2 ПО», never two identical lines. A statement with other
    // PARAMS is another statement (a stack's «Ярус 1 из 2» / «Ярус 2 из 2» —
    // one row per tier, the rows the final score prints; TR67's inspection).
    return `v|${labelKey}|${(fact.params ?? []).join(',')}`;
  }
  return undefined;
}

/** A reason's own name: the SOURCE card when there is one, else its label. */
function reasonLabel(fact: BoardFact): string | Message {
  // A pool member names what moved the pool (the oxygen step, the greenery
  // tile) — its title IS the pool, so without this every member reads «TR».
  if (fact.reason !== undefined) {
    return fact.reason;
  }
  const label = fact.source?.label;
  if (label !== undefined && fact.source?.type !== 'board-cell' && fact.source?.type !== 'map-rule') {
    return label;
  }
  return compactTitleKey(fact);
}

/**
 * The section's facts as RENDERED ROWS: identical parameters collapse into one
 * change-vector with a compact breakdown, repeated statements collapse into a
 * counted one, and every label passes through the compact vocabulary.
 *
 * The panel used to print «Производство M€ за стандартный проект „Город"
 * 47 → 48» and «Город размещён где угодно 47 → 48» — two four-line rows for
 * one parameter, and BOTH readings were wrong, because the commit lands on 49.
 */
export function buildDossierRows(facts: ReadonlyArray<BoardFact>,
  stated: ReadonlyArray<BoardFactTiming> = [], chosen?: DossierChosenTarget): Array<DossierRow> {
  const order: Array<string> = [];
  const groups = new Map<string, Array<BoardFact>>();
  facts.forEach((fact, i) => {
    const labelKey = typeof compactTitleKey(fact) === 'string' ? String(compactTitleKey(fact)) : `m${i}`;
    const key = aggregationKey(fact, labelKey) ?? `s|${i}`;
    const bucket = groups.get(key);
    if (bucket === undefined) {
      groups.set(key, [fact]);
      order.push(key);
    } else {
      bucket.push(fact);
    }
  });

  return order.map((key) => {
    const members = groups.get(key) ?? [];
    const head = members[0];
    if (key.startsWith('p|')) {
      // A pool reads as a vector even with ONE member — «2 → 4», with its cause under it.
      return vpPoolRow(key, members, stated);
    }
    return members.length > 1 ? mergedRow(key, members, stated) : singleRow(head, stated, chosen);
  });
}

/** ONE VP pool: its vector (`current → Σ`), the signed difference, and what makes it up. */
function vpPoolRow(key: string, members: ReadonlyArray<BoardFact>, stated: ReadonlyArray<BoardFactTiming>): DossierRow {
  const head = members[0];
  const worst = members.find((f) => f.severity === 'danger') ??
    members.find((f) => f.severity === 'warning') ?? head;
  const from = head.vp?.from ?? 0;
  const total = members.reduce((acc, f) => acc + ((f.vp?.to ?? 0) - (f.vp?.from ?? 0)), 0);
  return {
    key: `agg:${key}`,
    label: compactTitleKey(head),
    params: head.params,
    // The row's tone is the NET's: a pool that ends higher is good news even with a losing member.
    severity: total < 0 ? worst.severity : head.severity === 'warning' && total >= 0 ? 'positive' : head.severity,
    count: 1,
    vp: total,
    vpVector: {from, to: from + total},
    reasons: members.map((f, i) => ({
      key: `${f.id}:${i}`,
      label: reasonLabel(f),
      amount: signed((f.vp?.to ?? 0) - (f.vp?.from ?? 0)),
    })),
    timingKey: rowTimingKey(head, stated),
  };
}

/**
 * A CARD/CORP trigger that will NOT fire on this cell (`noEffectHere` —
 * Mining Guild off ore, Solar Farm off plants). The fork's «no silent loss»
 * rule keeps the STATEMENT: the title names exactly what does not happen and
 * the source chip names whose rule it is. What the console drops is the
 * DESCRIPTION — a restatement of the card's general rule («Эта корпорация
 * повышает производство стали только за…»), which is the «повтор полного
 * текста карты» a decision panel does not owe. Structural: the trigger
 * categories + no value of any kind.
 */
function isSkippedTriggerNote(fact: BoardFact): boolean {
  return (fact.category === 'card-trigger' || fact.category === 'corporation-trigger') &&
    fact.timing === 'rule' &&
    fact.delta === undefined && fact.vp === undefined && fact.progress === undefined;
}

function singleRow(fact: BoardFact, stated: ReadonlyArray<BoardFactTiming>, chosen?: DossierChosenTarget): DossierRow {
  if (isSkippedTriggerNote(fact)) {
    return {
      key: fact.id,
      label: fact.title,
      params: fact.params,
      severity: fact.severity,
      count: 1,
      reasons: [],
      source: rowSourceLabel(fact),
      timingKey: rowTimingKey(fact, stated),
    };
  }
  return {
    key: fact.id,
    label: compactTitleKey(fact),
    params: fact.params,
    severity: fact.severity,
    count: 1,
    delta: fact.delta,
    ...((fact.timing === 'cost' && ownStock(fact) && fact.delta?.direction === 'cost') || broughtAtOnce(fact) ? {paid: true as const} : {}),
    // A chip on a fact addressed to NOBODY states what the cell holds, not what the player gains.
    ...(fact.delta !== undefined && fact.recipient.kind === 'nobody' ? {neutralDelta: true} : {}),
    vp: fact.vp !== undefined ? fact.vp.to - fact.vp.from : undefined,
    progress: fact.progress,
    // A POOL MEMBER standing alone still names its cause (T15 · CD): at the oxygen maximum a Redux greenery's rating
    // is the tile's +1 alone, and «РТ 20 → 21» with no «Тайл озеленения +1» under it read as the oxygen step that
    // cannot happen. The same law as a one-member VP pool: the vector, with what moved it.
    reasons: fact.reason !== undefined && fact.delta?.current !== undefined ?
      [{key: `${fact.id}:0`, label: reasonLabel(fact), amount: signed(deltaAmount(fact.delta))}] : [],
    note: fact.description !== undefined ? {text: fact.description, params: fact.params} : undefined,
    source: rowSourceLabel(fact),
    timingKey: rowTimingKey(fact, stated),
    ...(fact.landsOnChosenCard !== undefined && chosen !== undefined && fact.delta !== undefined ? {
      target: {name: chosen.name, icon: fact.landsOnChosenCard.resource, from: chosen.count, to: chosen.count + fact.delta.amount},
    } : {}),
  };
}

function mergedRow(key: string, members: ReadonlyArray<BoardFact>, stated: ReadonlyArray<BoardFactTiming>): DossierRow {
  const head = members[0];
  const worst = members.find((f) => f.severity === 'danger') ??
    members.find((f) => f.severity === 'warning') ?? head;
  const reasons: Array<DossierReason> = members.map((f, i) => ({
    key: `${f.id}:${i}`,
    label: reasonLabel(f),
    amount: signed(f.delta !== undefined ? deltaAmount(f.delta) : (f.vp !== undefined ? f.vp.to - f.vp.from : 0)),
  }));

  if (key.startsWith('v|')) {
    // A repeated STATEMENT: one line, a count, and the summed points.
    return {
      key: `agg:${key}`,
      label: compactTitleKey(head),
      severity: head.severity,
      count: members.length,
      vp: members.reduce((acc, f) => acc + ((f.vp?.to ?? 0) - (f.vp?.from ?? 0)), 0),
      reasons: [],
      timingKey: rowTimingKey(head, stated),
    };
  }

  // A shared POOL: one honest change-vector plus what makes it up.
  const d = head.delta as BoardFactDelta;
  const total = members.reduce((acc, f) => acc + (f.delta !== undefined ? deltaAmount(f.delta) : 0), 0);
  const current = d.current ?? 0;
  return {
    key: `agg:${key}`,
    label: d.production === true && POOL_LABELS[d.icon] !== undefined ? 'Production level' : POOL_LABELS[d.icon] ?? compactTitleKey(head),
    severity: worst.severity,
    count: 1,
    delta: {
      icon: d.icon,
      amount: Math.abs(total),
      direction: total < 0 ? 'cost' : 'gain',
      current,
      resulting: current + total,
      unit: d.unit,
      production: d.production,
      ...((d as CountedDelta).chained === true ? {chained: true as const} : {}),
    },
    reasons,
  };
}

/**
 * The categories of `ruleFacts` that describe the PLACED TILE's own standing
 * interaction with future neighbours — the Ares adjacency grant/toll, and the
 * owner-benefit family should it ever reach a placement payload. STRUCTURAL
 * (the engine's own category), never a title match. Everything else in
 * `ruleFacts` stays a field rule: what the SQUARE is (external area, a
 * deflection-zone note, «no printed bonus when covering»).
 */
const TILE_STANDING_CATEGORIES: ReadonlyArray<BoardFact['category']> =
  ['ares-adjacency-bonus', 'tile-owner-benefit'];

/**
 * A MOVE's own standing facts (Turmoil Redux TR14 — `tile-move`): on the
 * destination reading, what the FORMER cell is left as (it is freed and names
 * the bonus the next tile there collects; a stack stands one tier shorter); on
 * the source reading, the city under the cursor (where it can go, what it
 * scores now). Structural — the engine's own category — and never «a field
 * rule»: it is the other half of the decision.
 */
const MOVE_CATEGORY: BoardFact['category'] = 'tile-move';
/** What a lifted piece UNCOVERS (the «ПРОСВЕТ» law, TR47 — the engine's own category): its own section, never a field rule. */
const UNCOVERED_CATEGORY: BoardFact['category'] = 'uncovered-bonus';

/**
 * The panel's reading order. THE CELL'S OWN TOLL comes first (a forced loss
 * must never sit below the fold), then the player's result, others' cuts, the
 * placed tile's standing adjacency interaction, standing progress, endgame VP
 * and the remaining field rules last.
 */
export function dossierSections(
  preview: BoardPlacementPreview,
  viewerColor?: Color,
  chosen?: DossierChosenTarget,
  /** What the same press has paid before the cell (a staged play's price). */
  price: StockPrice = {}): Array<DossierSection> {
  const out: Array<DossierSection> = [];
  const section = (key: DossierSectionKey, titleKey: string,
    facts: ReadonlyArray<BoardFact>, stated: ReadonlyArray<BoardFactTiming>): DossierSection =>
    ({key, titleKey, rows: buildDossierRows(facts, stated, chosen), stated});

  const effect = [...preview.costFacts, ...preview.warningFacts];
  if (effect.length > 0) {
    out.push(section('effect', 'Cell effect', effect, ['cost', 'warning']));
  }
  // What the TABLE answers to what this cell makes the card grant (`reaction`
  // — Martian Fiber's M€ for Arboretum's data) is «Сработает», the composers'
  // word for the same thing, under the result it answers — never mixed into it.
  // …and so is what the placer's OWN cards answer to the TILE itself (`tableAnswer` — T15 · CD: Herbivores' animal for
  // a greenery, Pets' for a city, Red Museum's «decided by the cell», a no-op note naming itself): the cell's gain is
  // «Вы получите», the table's answer «Сработает» — two sources, two sections, one glance.
  const paid = movedBy(preview.costFacts.filter((f) => f.timing === 'cost'),
    Object.fromEntries(Object.entries(price).map(([icon, amount]) => [icon, -(amount ?? 0)])));
  const rawGains = preview.immediateFacts.filter((f) => f.reaction !== true && f.tableAnswer !== true);
  const gains = countedOn(rawGains, paid) as ReadonlyArray<BoardFact>;
  const answers = countedOn([
    ...preview.immediateFacts.filter((f) => f.reaction !== true && f.tableAnswer === true),
    ...preview.ruleFacts.filter((f) => f.tableAnswer === true),
  ], movedBy(rawGains, paid)) as ReadonlyArray<BoardFact>;
  const reactions = preview.immediateFacts.filter((f) => f.reaction === true && f.delta !== undefined);
  // The table's answer is read WITH its cause: under the row of the grant it ANSWERS (`BoardFact.answers` — the
  // server names it: TR30's «+2 data», TR21's landing on the chosen card) or, unnamed, under the row whose delta
  // lands on the chosen card — a section of its own only when no such row stands. One line, never a second head:
  // the dossier is a HUD that may not scroll (a 4K panel wraps every sentence twice).
  // …and WHAT THE CARD TAKES with its tile (a Frontier Town's energy production) is no part of «Вы получите»: it stood there as the
  // first line, told from a gain by its colour alone. The composers' word for it, before the gain — the printed order.
  const taken = gains.filter((f) => f.delta?.direction === 'cost');
  const received = gains.filter((f) => f.delta?.direction !== 'cost');
  if (taken.length > 0) {
    out.push(section('spent', 'Will be spent', taken, ['immediate', 'on-confirm']));
  }
  const gainSection = received.length > 0 ? section('gain', 'You receive', received, ['immediate', 'on-confirm']) : undefined;
  const answerSection = answers.length > 0 ? section('reactions', 'Will trigger', answers, ['immediate', 'on-confirm', 'rule']) : undefined;
  const landingKey = gainSection?.rows.find((r) => gains.some((f) => f.id === r.key && f.landsOnChosenCard !== undefined))?.key;
  const rowKeys = new Set([...(gainSection?.rows ?? []), ...(answerSection?.rows ?? [])].map((r) => r.key));
  const causeOf = (f: BoardFact): string | undefined =>
    f.answers !== undefined && rowKeys.has(f.answers) ? f.answers : f.answers === undefined ? landingKey : undefined;
  const placed = reactions.filter((f) => causeOf(f) !== undefined);
  const withReactions = (s: DossierSection): DossierSection => placed.length === 0 ? s : {
    ...s,
    rows: s.rows.map((r) => {
      const mine = placed.filter((f) => causeOf(f) === r.key);
      return mine.length === 0 ? r : {
        ...r,
        reactions: mine.map((f) => ({key: f.id, label: compactTitleKey(f), delta: f.delta as BoardFactDelta, ...(broughtAtOnce(f) ? {paid: true as const} : {})})),
      };
    }),
  };
  if (gainSection !== undefined) {
    out.push(withReactions(gainSection));
  }
  const unplaced = reactions.filter((f) => causeOf(f) === undefined);
  if (answerSection !== undefined || unplaced.length > 0) {
    const own = answerSection === undefined ? undefined : withReactions(answerSection);
    const rest = unplaced.length > 0 ? section('reactions', 'Will trigger', unplaced, ['immediate', 'on-confirm']) : undefined;
    out.push(own === undefined ? rest as DossierSection : rest === undefined ? own : {...own, rows: [...own.rows, ...rest.rows]});
  }
  // «ПРАВИЛА ПОЛЯ» used to be one bag: the tile's own future-adjacency
  // mechanic (a TRIGGER → OUTCOME the player is buying) sat in it beside
  // passive square notes, under one generic head — which is how the Natural
  // Preserve's whole point ended up an ellipsis. The split is by CATEGORY.
  const standing = preview.ruleFacts.filter((f) => TILE_STANDING_CATEGORIES.includes(f.category));
  const move = preview.ruleFacts.filter((f) => f.category === MOVE_CATEGORY);
  // WHAT THE LIFT UNCOVERS («ОТКРОЕТСЯ», TR47 — the see-through's words, `uncoverFacts`): a removal's, a move
  // source's, a remove-and-replace's. Its own section — seated right after the cell's own effect (a removal) or
  // right after the tile being pointed at (a move's source level): the decision's own object first, then what
  // its leaving opens, then everybody else. Never a field rule.
  const uncovers = preview.ruleFacts.filter((f) => f.category === UNCOVERED_CATEGORY);
  const fieldRules = preview.ruleFacts.filter((f) => f.tableAnswer !== true &&
    !TILE_STANDING_CATEGORIES.includes(f.category) && f.category !== MOVE_CATEGORY && f.category !== UNCOVERED_CATEGORY);
  const uncoversSection = uncovers.length > 0 ? section('uncovers', 'Uncovers', uncovers, []) : undefined;
  if (uncoversSection !== undefined && move.length === 0) {
    out.push(uncoversSection);
  }
  if (preview.recipientFacts.length > 0) {
    // Aggregation is PER RECIPIENT: two players' identical gains are two
    // different statements and may never be summed into one.
    const groups = groupFactsByRecipient(preview.recipientFacts, viewerColor)
      .map((g) => ({key: g.key, recipient: g.recipient, rows: buildDossierRows(g.facts, [])}));
    // (They RECEIVE a gain; a loss and a «nothing changes» are theirs too — «ПОЛУЧАТ ДРУГИЕ ИГРОКИ: −1 ПО».)
    const onlyGains = preview.recipientFacts.every((f) => f.severity === 'positive' && f.delta?.direction !== 'cost' && (f.vp === undefined || f.vp.to >= f.vp.from));
    out.push({
      key: 'others', titleKey: onlyGains ? 'Other players receive' : 'Other players',
      rows: groups.flatMap((g) => g.rows), groups, stated: [],
    });
  }
  if (standing.length > 0) {
    out.push(section('tile', 'When placed adjacent', standing, ['rule']));
  }
  if (move.length > 0) {
    // The SOURCE reading puts nothing down (`placesTile: false` — a tile is only
    // being pointed at): its facts are the tile's own, titled by the move's
    // KIND (the preview's own `kind`, a server marker — «This city» / «This
    // ocean»). The DESTINATION reading's are the cell the tile leaves.
    out.push(preview.placesTile === false ?
      section('source', preview.kind === 'ocean-move' ? 'This ocean' : 'This city', move, ['rule']) :
      section('departure', 'Former space', move, ['rule']));
    if (uncoversSection !== undefined) {
      out.push(uncoversSection);
    }
  }
  const progress = preview.progressFacts ?? [];
  if (progress.length > 0) {
    out.push(section('progress', 'Milestones and awards', progress, []));
  }
  if (preview.futureScoringFacts.length > 0) {
    out.push({
      ...section('endgame', 'At game end', preview.futureScoringFacts, ['endgame']),
      total: endgameVpTotal(preview.futureScoringFacts),
    });
  }
  if (fieldRules.length > 0) {
    out.push(section('rules', 'Field rules', fieldRules, ['rule']));
  }
  return out;
}

/** Nothing beyond the placement itself — the honest one-liner's key. */
export function dossierEmptyKey(preview: BoardPlacementPreview): string | undefined {
  if (dossierSections(preview).length > 0) {
    return undefined;
  }
  return preview.placesTile === false ?
    'Nothing happens beyond placing the marker.' :
    'Nothing happens beyond placing the tile.';
}

// ── rows ─────────────────────────────────────────────────────────────

/**
 * The micro progress track for a milestone standing (`1 → 2 / 3`): one cell
 * per point up to the claim threshold. `undefined` when there is no threshold
 * (an award standing — a plain counter) or when it would not read as a track
 * (a long threshold, or a standing already past it).
 */
export function progressTrack(
  progress: {from: number, to: number, target?: number} | undefined,
): Array<'filled' | 'gained' | 'empty'> | undefined {
  if (progress === undefined || progress.target === undefined) {
    return undefined;
  }
  const {from, to, target} = progress;
  if (target < 2 || target > 8 || from < 0 || to < from || to > target) {
    return undefined;
  }
  const cells: Array<'filled' | 'gained' | 'empty'> = [];
  for (let i = 0; i < target; i++) {
    cells.push(i < from ? 'filled' : i < to ? 'gained' : 'empty');
  }
  return cells;
}

/**
 * The small timing tag beside a row's value — only when the row's timing says
 * something its section head does not (a `future` fact inside «В КОНЦЕ ИГРЫ»,
 * an endgame VP inside an opponent's group). Mirrors the desktop fact row.
 */
export function rowTimingKey(fact: BoardFact, stated: ReadonlyArray<BoardFactTiming>): string | undefined {
  if (fact.progress !== undefined || stated.includes(fact.timing)) {
    return undefined;
  }
  switch (fact.timing) {
  case 'endgame': return 'At game end';
  case 'future': return 'Later';
  case 'warning': return 'Warning';
  default: return undefined;
  }
}

/**
 * The source chip under a row — only when it ADDS information (a card /
 * corporation the row's own text doesn't name; a board-cell or map-rule
 * source repeats the section it sits in). Mirrors the desktop fact row.
 */
export function rowSourceLabel(fact: BoardFact): string | undefined {
  const source = fact.source;
  if (source === undefined || source.label === undefined) {
    return undefined;
  }
  if (source.type === 'board-cell' || source.type === 'map-rule') {
    return undefined;
  }
  return typeof source.label === 'string' ? source.label : undefined;
}
