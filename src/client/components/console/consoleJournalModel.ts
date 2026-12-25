/**
 * Console-native JOURNAL — pure view-model helpers behind ConsoleJournalPanel.
 *
 * Everything here is PURE derivation (no DOM, no Vue, no manifest import —
 * the card-type predicate is INJECTED) so the whole matrix is unit-testable
 * under the server runner: card extraction from a focused entry (X =
 * fullscreen), generation stepping (LT/RT), the console filter option list
 * (the Y popover) and the per-entry detail override (A = expand/collapse).
 */
import {CardName} from '@/common/cards/CardName';
import {Color} from '@/common/Color';
import {ColonyName} from '@/common/colonies/ColonyName';
import {LogMessage} from '@/common/logs/LogMessage';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {MilestoneName} from '@/common/ma/MilestoneName';
import {AwardName} from '@/common/ma/AwardName';
import {JournalFilter} from '@/client/components/journal/journalFilter';
import {participantDisplayName} from '@/client/components/marsbot/marsBotDisplay';

/**
 * P29 — the INSPECT classification of one card token: a fullscreen-able
 * project card, a standard project / standard action (premium compact
 * preview), the Hydronetwork system card (premium hydro preview), or
 * nothing inspectable. Injected by the panel from the client manifest so
 * this module stays pure.
 */
export type JournalInspectKind = 'card' | 'standardProject' | 'hydro' | 'none';

/** Everything one journal entry can offer to «X = Осмотреть» / «Показать». */
export type JournalInspectTargets = {
  /** Fullscreen-able project cards, first-appearance order, deduped. */
  cards: Array<CardName>;
  /** Standard projects + standard actions (compact premium preview). */
  standard: Array<CardName>;
  /** The entry references the Hydronetwork. */
  hydro: boolean;
  /** Claimed milestones (compact premium preview — rule + icon). */
  milestones: Array<MilestoneName>;
  /** Funded awards (compact premium preview — rule + icon). */
  awards: Array<AwardName>;
  /** Colony references (COLONY tokens) — «Осмотреть» opens the read-only dossier. */
  colonies: Array<ColonyName>;
  /** Turmoil Redux resolutions (RESOLUTION tokens) — «Осмотреть» opens the resolution's inspector (its code, rules, the viewer's reading). */
  resolutions: Array<string>;
  /** Board cell references (SPACE tokens) — «Показать» highlights them. */
  spaces: Array<string>;
};

/**
 * Collect the inspectable targets of one journal entry (its header +
 * children messages): CARD / CARDS tokens classified via the injected
 * predicate, SPACE tokens as map-highlight targets. Order = first
 * appearance; duplicates collapse.
 */
export function journalInspectTargets(
  messages: ReadonlyArray<LogMessage>,
  classify: (name: CardName) => JournalInspectKind,
): JournalInspectTargets {
  const out: JournalInspectTargets = {cards: [], standard: [], hydro: false, milestones: [], awards: [], colonies: [], resolutions: [], spaces: []};
  const seen = new Set<CardName>();
  const seenResolutions = new Set<string>();
  const seenMa = new Set<string>();
  const seenColonies = new Set<string>();
  const seenSpaces = new Set<string>();
  const push = (name: CardName) => {
    if (seen.has(name)) {
      return;
    }
    seen.add(name);
    switch (classify(name)) {
    case 'card':
      out.cards.push(name);
      break;
    case 'standardProject':
      out.standard.push(name);
      break;
    case 'hydro':
      out.hydro = true;
      break;
    default:
      break;
    }
  };
  for (const m of messages) {
    for (const datum of m.data) {
      if (datum.type === LogMessageDataType.CARD) {
        push(datum.value);
      } else if (datum.type === LogMessageDataType.CARDS) {
        for (const name of datum.value) {
          push(name);
        }
      } else if (datum.type === LogMessageDataType.MILESTONE) {
        if (!seenMa.has(datum.value)) {
          seenMa.add(datum.value);
          out.milestones.push(datum.value);
        }
      } else if (datum.type === LogMessageDataType.AWARD) {
        if (!seenMa.has(datum.value)) {
          seenMa.add(datum.value);
          out.awards.push(datum.value);
        }
      } else if (datum.type === LogMessageDataType.COLONY) {
        if (!seenColonies.has(datum.value)) {
          seenColonies.add(datum.value);
          out.colonies.push(datum.value as ColonyName);
        }
      } else if (datum.type === LogMessageDataType.RESOLUTION) {
        if (!seenResolutions.has(datum.value)) {
          seenResolutions.add(datum.value);
          out.resolutions.push(datum.value);
        }
      } else if (datum.type === LogMessageDataType.SPACE) {
        if (!seenSpaces.has(datum.value)) {
          seenSpaces.add(datum.value);
          out.spaces.push(datum.value);
        }
      }
    }
  }
  return out;
}

/** True when «X = Осмотреть» has anything to open for these targets. */
export function hasInspectTarget(t: JournalInspectTargets): boolean {
  return t.cards.length > 0 || t.standard.length > 0 || t.hydro ||
    t.milestones.length > 0 || t.awards.length > 0 || t.colonies.length > 0 || t.resolutions.length > 0 || t.spaces.length > 0;
}

/** LT/RT generation stepping — clamped to [1, current], never wraps. */
export function stepJournalGeneration(selected: number, delta: number, current: number): number {
  return Math.min(Math.max(selected + delta, 1), Math.max(current, 1));
}

/** One row of the console filter popover (Y). */
export type ConsoleFilterOption = {
  key: string;
  label: string;
  /** Player rows carry their colour dot; ALL / OPPONENTS don't. */
  color: Color | undefined;
  filter: JournalFilter;
};

/**
 * The console filter option list — mirrors JournalFilterSelector's set:
 * ВСЕ · one row per player · ТОЛЬКО СОПЕРНИКИ. With fewer than 2 players
 * the filter is meaningless → empty list (the popover never opens).
 * `label` for the fixed rows is an English i18n key; player rows carry the
 * raw player name (marked by `color !== undefined`).
 */
export function consoleFilterOptions(players: ReadonlyArray<{name: string, color: Color, isMarsBot?: boolean}>): Array<ConsoleFilterOption> {
  if (players.length < 2) {
    return [];
  }
  const out: Array<ConsoleFilterOption> = [
    {key: 'all', label: 'All', color: undefined, filter: {kind: 'all'}},
  ];
  for (const p of players) {
    out.push({key: `p:${p.color}`, label: participantDisplayName(p), color: p.color, filter: {kind: 'player', color: p.color}});
  }
  out.push({key: 'opponents', label: 'Opponents only', color: undefined, filter: {kind: 'opponents'}});
  return out;
}

/**
 * The effective per-entry display mode: A toggles the focused entry AGAINST
 * the global mode (expand in summary, collapse in detailed).
 */
export function journalNodeMode(globalMode: 'detailed' | 'summary', overridden: boolean): 'detailed' | 'summary' {
  if (!overridden) {
    return globalMode;
  }
  return globalMode === 'summary' ? 'detailed' : 'summary';
}

/** A row's minute stamp («15:24») — the one reading the feed's time gutter compares. */
export function journalMinuteStamp(timestamp: number): string {
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * THE TIME ONCE PER RUN (CH «ЖУРНАЛ — ХРОНИКА»): a feed where every row printed «15:24» read as a console log. A row
 * shows its stamp only where the stamp CHANGES — the first row, the first after a different minute, the first after a
 * generation divider (`undefined`: the divider itself prints no time and starts a new run).
 */
export function journalTimeShown(stamps: ReadonlyArray<string | undefined>): Array<boolean> {
  let last: string | undefined;
  return stamps.map((stamp) => {
    if (stamp === undefined) {
      last = undefined;
      return false;
    }
    const shown = stamp !== last;
    last = stamp;
    return shown;
  });
}
