/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE RECEIVED-CARDS HEAD — the words of ONE moment («вы получили карты»), in every host that presents it.
 *
 * The same event used to speak two dialects: inside a workspace one stage row (`ConsoleWsStageHead` — the sentence
 * and its live state as badges), outside one a FORM — a kicker «◈ ПОЛУЧЕНЫ КАРТЫ» over a title «Получены карты» (the
 * same words twice), a boilerplate subtitle «Карты добавлены из источника добора.», a source chip that never named
 * the cell it came from and a count chip pinned to the far edge of a 70 rem plate (TR57 «НАГРАДА ВНЕ WORKSPACE»).
 * Both hosts now render this ONE reading through the ONE head component; the only difference between them is what
 * the host already shows beside the cards — a workspace stands its source on stage, a scene has to NAME it.
 *
 * PURE: no DOM, no Vue, no translation (keys + params — the component translates).
 */
import {SpaceBonus} from '@/common/boards/SpaceBonus';
import {CardDrawRevealSource, CardIntakeSegment} from '@/common/models/CardDrawRevealModel';
import {partyNameKey} from '@/client/console/parliament/partyNames';

export type RevealHeadHost = 'embedded' | 'scene';

/** The source as a badge reads it: a label key, a name (an i18n key, or a card / colony name) and the cell's glyphs. */
export type RevealSourceReading = {
  /** «Источник» · «Клетка» — the badge's caps word. */
  labelKey: string;
  /** What produced the cards: a card / colony name, a scale — an i18n key the host translates ('' = the glyphs say it). */
  nameKey: string;
  /** …or a name the host ALREADY translated (a party's action, a law — their readers live with the component). */
  nameText?: string;
  /** The PAYING CELL's printed bonuses, as resource-icon classes (`resource_icon--cards`) — the cell's own face. */
  icons: ReadonlyArray<string>;
  /** A card source opens on L3 (the inspection grammar: L3 = the source that produced the current object). */
  inspectable: boolean;
};

export type RevealHeadBadge =
  /** A SETTLEMENT TABLE's size — its places, constant from the first deal to the last turn. */
  | {kind: 'settlements', total: number}
  /** A filtered search states its whole outcome in its own tally (the component renders `ConsoleDrawSearchTally`). */
  | {kind: 'search'}
  /** «ПОЛУЧЕНО N» — only for more than one card: one card is the title's own singular. */
  | {kind: 'received', count: number}
  /**
   * Where the cards came from — only where nothing on screen stands for it (the scene)… or ONE CAUSE OF SEVERAL
   * («ОДНО ДЕЙСТВИЕ — ОДИН ЗАБОР»): a merged batch names every cause with its count, in dealing order — «КЛЕТКА +1 ·
   * ОЛИМП +1 · УНИВЕРСИТЕТ +1 · ИССЛЕДОВАНИЯ +2» — in BOTH hosts, the stage's own card included (it is one cause among
   * the others now, and a line that skipped it would not add up to the count).
   */
  | {kind: 'source', reading: RevealSourceReading, count?: number};

export type RevealStageHead = {
  /** The stage's ONE sentence (an i18n key) — never repeated by a kicker. */
  titleKey: string;
  badges: ReadonlyArray<RevealHeadBadge>;
  /**
   * A MERGED batch only: for every card of the batch (by its index in `cards`), the index in `badges` of the cause
   * that dealt it — the segments are in dealing order and so are the cards. The host marks the focused card's cause
   * (its chip wears a kant, the name bar names it), so «which effect gave me THIS card» is read by pointing.
   */
  causeByCard?: ReadonlyArray<number>;
};

export type RevealStageHeadInput = {
  host: RevealHeadHost;
  /** The batch's TOTAL cards (never the untaken remainder — the head cannot change mid-flow). */
  cards: number;
  search: boolean;
  /** A settlement table: its income sockets and its places. */
  table?: {income: number, total: number};
  source: CardDrawRevealSource | undefined;
  /**
   * THE CAUSES of the batch (`CardDrawRevealModel.segments`), when the host has them: more than one distinct source
   * turns the head into the merged reading (one badge per segment, each with its count). One source — or none given —
   * reads exactly as before.
   */
  segments?: ReadonlyArray<CardIntakeSegment>;
  /** The paying cell's printed bonuses, when the source is a cell the board still shows (`game.spaces[].bonus`). */
  cellBonuses?: ReadonlyArray<SpaceBonus>;
  /** The host already STANDS the source card beside the cards (a workspace's hero / source seat). */
  sourceOnStage: boolean;
  /**
   * EMBEDDED, and the batch came from an object the hosting workspace does NOT carry: a party's or a law's passive
   * answering the press (Urban Development's «+1 card» on a building play — hosted in the PLAY's workspace since the
   * chain claim took them, 2026-10-25). The workspace stands the played card on stage, not the law, so the head must
   * name the law: an embedded stage never says less than the scene it replaced.
   */
  foreignSource?: boolean;
  /** A translated name for a source this module has no words of its own for (a batch's ONE cause only). */
  fallbackName?: string;
  /** A law's name key by its id (the parliament manifest — the host owns it; absent → the law reads through `fallbackName`). */
  resolutionNameKey?: (id: string) => string | undefined;
  /**
   * EVERY card of the batch was already discarded by the RULES (К-5 — Pluto's «discard 1» met a hand with no other card,
   * `CardDrawRevealModel.autoDiscarded`): nothing was received, so the head says so instead of «Получена карта».
   */
  discarded?: boolean;
};

/** A cell's printed bonus as the resource icon the rail and the chips already draw (none for what has no icon). */
const BONUS_ICON: Partial<Record<SpaceBonus, string>> = {
  [SpaceBonus.TITANIUM]: 'titanium',
  [SpaceBonus.STEEL]: 'steel',
  [SpaceBonus.PLANT]: 'plants',
  [SpaceBonus.DRAW_CARD]: 'cards',
  [SpaceBonus.HEAT]: 'heat',
  [SpaceBonus.MEGACREDITS]: 'megacredits',
  [SpaceBonus.ENERGY]: 'energy',
  [SpaceBonus.MICROBE]: 'microbes',
  // Amazonis Planitia's ANIMAL cells and Arabia Terra's ENERGY-PRODUCTION cove had no row here: the portrait of such
  // a cell stood EMPTY and the source plate of a pick it caused named the cell with no face (the audit of 2026-11-05).
  [SpaceBonus.ANIMAL]: 'animals',
  [SpaceBonus.ENERGY_PRODUCTION]: 'energy-production',
  [SpaceBonus.DATA]: 'data',
  [SpaceBonus.SCIENCE]: 'science',
  [SpaceBonus.ASTEROID]: 'asteroid',
  [SpaceBonus.DELEGATE]: 'delegate',
  [SpaceBonus.COLONY]: 'colony-tile',
  // Hellas' South Pole — the board's own premium plate (the ocean · −6), the North Pole's twin.
  [SpaceBonus.OCEAN]: 'bonus-ocean-6mc',
  // Vastitas Borealis' North Pole — the board's own premium plate (thermometer · −4), never a bare thermometer.
  [SpaceBonus.TEMPERATURE_4MC]: 'bonus-temperature-4mc',
  // Amazonis Planitia's «a standard resource of your choice» — the board's own premium face (`resources/wild.png`).
  [SpaceBonus.STANDARD_RESOURCE]: 'wild',
};

export function cellBonusIcons(bonuses: ReadonlyArray<SpaceBonus>): Array<string> {
  return bonuses.map((b) => BONUS_ICON[b]).filter((icon): icon is string => icon !== undefined).map((icon) => `resource_icon--${icon}`);
}

/**
 * WHERE THE CARDS CAME FROM, as words a player reads from the couch. A cell is named by its own printed face (its
 * bonuses — the reward the player just saw lift off it), never by a template «Бонус клетки»; a card by its name (and
 * L3 opens it); a colony, a scale, a party, a law by their own names. `undefined` = nothing honest to say.
 */
export function revealSourceReading(source: CardDrawRevealSource | undefined, cellBonuses?: ReadonlyArray<SpaceBonus>, fallbackName?: string,
  resolutionNameKey?: (id: string) => string | undefined): RevealSourceReading | undefined {
  if (source === undefined) {
    return undefined;
  }
  switch (source.type) {
  case 'card':
    return {labelKey: 'Source', nameKey: source.cardName, icons: [], inspectable: true};
  case 'ruling-change':
    // A card's answer to a change of power (TR62) names that card, like any card draw (the reveal is its fallback only).
    return {labelKey: 'Source', nameKey: source.cardName, icons: [], inspectable: true};
  case 'colony':
    // A trade's OWNER BONUS is another cause than the trade's own reward: «Плутон +1 · Плутон +1» were two chips nobody could
    // tell apart (the draw is tagged with the trade it answers; a trade's and a build's carry no tag).
    return {labelKey: source.trade !== undefined ? 'Owner bonus' : 'Source', nameKey: source.colonyName, icons: [], inspectable: false};
  case 'tile': {
    const icons = cellBonusIcons(cellBonuses ?? []);
    return icons.length > 0 ?
      {labelKey: 'Board cell', nameKey: '', icons, inspectable: false} :
      {labelKey: 'Source', nameKey: 'Tile bonus', icons: [], inspectable: false};
  }
  case 'globalParameter':
    // The Venus 8 % card; Amazonis Planitia's oxygen 7 % card.
    return source.parameter === 'venus' ? {labelKey: 'Source', nameKey: 'Venus scale bonus', icons: [], inspectable: false} :
      source.parameter === 'oxygen' ? {labelKey: 'Source', nameKey: 'Oxygen scale bonus', icons: [], inspectable: false} : undefined;
  case 'campaign':
    return {labelKey: 'Source', nameKey: 'Carried from the previous mission', icons: [], inspectable: false};
  case 'party':
    // A party's PASSIVE answering the press (Mars First's «a city → a card») is the party itself; its ACTION (the
    // Reds' recycle) is the party's action — two different things the player did or did not do.
    return {labelKey: source.passive === true ? 'Party' : 'Party action', nameKey: partyNameKey(source.party), icons: [], inspectable: false};
  case 'resolution': {
    const key = resolutionNameKey?.(source.resolution);
    if (key !== undefined && key !== '') {
      return {labelKey: 'Resolution', nameKey: key, icons: [], inspectable: false};
    }
    return fallbackName !== undefined && fallbackName !== '' ?
      {labelKey: 'Source', nameKey: '', nameText: fallbackName, icons: [], inspectable: false} : undefined;
  }
  case 'agenda':
    return {labelKey: 'Source', nameKey: 'Agenda track', icons: [], inspectable: false};
  default:
    // Anything else names itself through the host's own reader, handed in already translated.
    return fallbackName !== undefined && fallbackName !== '' ?
      {labelKey: 'Source', nameKey: '', nameText: fallbackName, icons: [], inspectable: false} : undefined;
  }
}

/** The head of a received batch, for its host. */
export function revealStageHead(o: RevealStageHeadInput): RevealStageHead {
  if (o.table !== undefined) {
    return {
      titleKey: o.table.income > 0 ? 'Trade income · a bonus card per settlement' : 'Owner bonus · one card per settlement',
      badges: [{kind: 'settlements', total: o.table.total}],
    };
  }
  const badges: Array<RevealHeadBadge> = [];
  const merged = mergedSegments(o.segments);
  if (merged !== undefined) {
    // SEVERAL CAUSES: the count first (the whole), then every cause with its share — the player reads «three
    // effects fired — here are their cards» without reading a word of rules text.
    if (o.discarded === true) {
      return {titleKey: 'Discarded: no other card in hand', badges};
    }
    badges.push({kind: 'received', count: o.cards});
    const causeByCard: Array<number> = [];
    for (const fold of merged) {
      // NO SILENT LOSS (invariant 4): a cause this module cannot name still stands with its share — «ЭФФЕКТ +1» — or
      // «ПОЛУЧЕНО 2» would sit over ONE chip and a card the player cannot place (Mars First's city card, 2026-11-01).
      // A batch-wide fallback name belongs to the batch's ONE cause, never to every unnamed segment of a merge.
      const reading = revealSourceReading(fold.source, fold.source?.type === 'tile' ? o.cellBonuses : undefined, undefined, o.resolutionNameKey) ??
        {labelKey: 'Source', nameKey: 'Effect', icons: [], inspectable: false};
      const badge = badges.length;
      badges.push({kind: 'source', reading, count: fold.count});
      for (const index of fold.cards) {
        causeByCard[index] = badge;
      }
    }
    return {titleKey: 'Cards received', badges, causeByCard};
  }
  if ((o.host === 'scene' && !o.sourceOnStage) || (o.host === 'embedded' && o.foreignSource === true)) {
    const reading = revealSourceReading(o.source, o.cellBonuses, o.fallbackName, o.resolutionNameKey);
    if (reading !== undefined) {
      badges.push({kind: 'source', reading});
    }
  }
  if (o.discarded === true) {
    return {titleKey: 'Discarded: no other card in hand', badges};
  }
  if (o.search) {
    badges.push({kind: 'search'});
  } else if (o.cards > 1) {
    badges.push({kind: 'received', count: o.cards});
  }
  return {titleKey: o.cards === 1 ? 'Card received' : 'Cards received', badges};
}

/**
 * The segments of a batch with MORE THAN ONE distinct cause, folded by cause in dealing order (two runs of one
 * source — a search beside its own plain draw — read as one share); `undefined` for a one-cause batch, which keeps
 * the single-source reading.
 */
function mergedSegments(segments: ReadonlyArray<CardIntakeSegment> | undefined): Array<{source: CardDrawRevealSource | undefined, count: number, cards: Array<number>}> | undefined {
  if (segments === undefined || segments.length < 2) {
    return undefined;
  }
  const folded: Array<{key: string, source: CardDrawRevealSource | undefined, count: number, cards: Array<number>}> = [];
  let card = 0;
  for (const segment of segments) {
    const key = JSON.stringify(segment.source ?? null);
    let run = folded.find((f) => f.key === key);
    if (run === undefined) {
      run = {key, source: segment.source, count: 0, cards: []};
      folded.push(run);
    }
    run.count += segment.count;
    for (let i = 0; i < segment.count; i++) {
      run.cards.push(card++);
    }
  }
  return folded.length < 2 ? undefined : folded.map(({source, count, cards}) => ({source, count, cards}));
}
