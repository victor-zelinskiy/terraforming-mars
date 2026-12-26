<template>
  <li class="journal-group"
      :data-correlation-id="header.correlationId"
      :class="[categoryClass, {'journal-group--fresh': headerFresh, 'journal-group--summary': summary, 'journal-group--filtering': filterActive, 'journal-group--object': subject !== undefined}]">
    <!-- The category spine — runs the full group height, visually binding the
         root action to its consequences as ONE event. -->
    <span class="journal-group__spine" aria-hidden="true"></span>

    <!-- THE EVENT CARD (CH «ЖУРНАЛ — ХРОНИКА»): the time ONCE per run of equal times (a turn reads one stamp, never
         one per line — the full date is its accessible name, never a native `title`), the event's OBJECT (PL-577 — the
         card's own art, the standard project's pictogram), the headline, then the consequences one tier quieter. The
         object and the time stand OUTSIDE the root so the card lays out as one grid (art beside headline and rows). -->
    <span v-if="timeShown" class="journal-group__time" :aria-label="fullWhen">{{ when }}</span>
    <span v-if="subject !== undefined" class="journal-group__object" :class="['journal-group__object--' + subject.kind, {'journal-group__object--dim': filterActive && !headerMatched}]"
          :data-journal-object="subject.name" aria-hidden="true">
      <img v-if="subject.kind === 'card'" class="journal-group__art" :src="subject.art" alt="" loading="lazy" />
      <i v-else class="journal-group__pict" :class="subject.icon"></i>
    </span>
    <div class="journal-group__root" :class="{'journal-group__root--dim': filterActive && !headerMatched, 'journal-group__root--object': subject !== undefined}">
      <span class="journal-group__root-body">
        <JournalTokenRenderer
          v-for="(tok, i) in headerEntries"
          :key="i"
          :token="tok"
          :players="players" />
      </span>
      <!-- A MarsBot turn with an ARCHIVED script — reopen the «Разбор хода»
           review (read-only; never a new game event). -->
      <button v-if="botReplayAvailable"
              type="button"
              class="journal-group__replay"
              :aria-label="$t('Watch turn')"
              @click.stop="openBotReplay">
        <span class="journal-group__replay-glyph" aria-hidden="true">▶</span>
        <span v-i18n>Watch turn</span>
      </button>
      <!-- Summary mode: a compact consequence count instead of the rows. -->
      <span v-if="summary && consequenceCount > 0" class="journal-group__count" :aria-label="$t('Consequences')">
        <span class="journal-group__count-arrow" aria-hidden="true">↳</span>{{ consequenceCount }}
      </span>
    </div>

    <!-- Consequences — compact rows attached to the spine. Event-driven
         (source → impact) when structured events are available, else a
         compacted-LogMessage fallback for old / unsupported logs. -->
    <ul v-if="!summary && hasChildren" class="journal-group__children">
      <template v-if="useEvents">
        <li v-for="(vm, i) in eventVMs" :key="i" class="journal-group__child journal-group__child--event">
          <span class="journal-group__tick" aria-hidden="true"></span>
          <span class="journal-group__child-body">
            <JournalChildRow :vm="vm" :players="players" :ownCard="subject?.name" :ownNames="headlineNames" />
          </span>
        </li>
      </template>
      <template v-else>
        <li v-for="(child, i) in children"
            :key="i"
            class="journal-group__child"
            :class="[
              'journal-group__child--' + (child.role || 'detail'),
              {'journal-group__child--fresh': childFresh(child),
               'journal-group__child--matched': filterActive && childMatched[i],
               'journal-group__child--dim': filterActive && !childMatched[i]}]">
          <span class="journal-group__tick" aria-hidden="true"></span>
          <span class="journal-group__child-body">
            <JournalTokenRenderer
              v-for="(tok, j) in childTokens(child)"
              :key="j"
              :token="tok"
              :players="players" />
          </span>
        </li>
      </template>
    </ul>
  </li>
</template>

<script setup vapor lang="ts">
import {computed} from 'vue';
import {$t} from '@/client/directives/i18n';
import {vI18n} from '@/client/directives/vDirectives';
import {Color} from '@/common/Color';
import {LogMessage} from '@/common/logs/LogMessage';
import {LogMessageData} from '@/common/logs/LogMessageData';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {parseLocalizedLog} from '@/client/components/journal/logLocalization';
import {JournalActionCategory, GameEvent} from '@/common/events/GameEvent';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import JournalTokenRenderer from '@/client/components/journal/JournalTokenRenderer.vue';
import JournalChildRow from '@/client/components/journal/JournalChildRow.vue';
import {CardName} from '@/common/cards/CardName';
import {CardType} from '@/common/cards/CardType';
import {getCard} from '@/client/cards/ClientCardManifest';
import {cardArtUrl, cardArtUrlAtTier} from '@/client/cards/cardArt';
import {standardProjectVisual} from '@/client/components/overview/standardProjectVisuals';
import {buildEventChildren, JournalChildVM} from '@/client/components/journal/journalEventChild';
import {resolutionName} from '@/client/parliament/ClientParliamentManifest';
import {botReplayAvailableFor} from '@/client/components/marsbot/marsBotTurnArchive';
import {openBotTurnReviewByCorrelation} from '@/client/components/marsbot/marsBotPresentation';

/** The event's OBJECT (PL-577): the card it names — its art, or a standard project's pictogram. */
type JournalSubject =
  | {kind: 'card', name: CardName, art: string}
  | {kind: 'project', name: CardName, icon: string};

/**
 * One premium cause/effect GROUP rendered as a single cohesive cluster: a
 * dominant root-action header + its compact consequence rows, all bound by a
 * category-tinted spine so they read as ONE event with its effects.
 *
 * Children are compacted for their grouped context (CLAUDE journal spec):
 * the leading player chip is dropped when it repeats the root actor, so a row
 * reads as a consequence ("gained 2 plants") rather than a standalone action.
 * Effect rows from a DIFFERENT player (e.g. an opponent's Pets firing) keep
 * their player chip — it is the meaningful target.
 *
 * Collapse is NOT per-group: a top-level `mode` (detailed / summary) controls
 * whether consequences are shown in full or as a compact count.
 */
defineOptions({name: 'JournalGroup'});
const props = defineProps({
  header: {
    type: Object as () => LogMessage,
    required: true,
  },
  children: {
    type: Array as () => ReadonlyArray<LogMessage>,
    required: true,
  },
  // Structured events of THIS correlation chain (root event included). When
  // present, children render event-driven (source → impact); else fallback.
  events: {
    type: Array as () => ReadonlyArray<GameEvent>,
    default: () => [],
  },
  category: {
    type: String as () => JournalActionCategory | undefined,
    required: false,
    default: undefined,
  },
  /** The feed shows the stamp only where it changes (the panel decides — it knows the previous row). */
  timeShown: {
    type: Boolean,
    default: true,
  },
  players: {
    type: Array as () => ReadonlyArray<PublicPlayerModel>,
    required: true,
  },
  // 'summary' shows only the root + a consequence count; 'detailed' shows rows.
  mode: {
    type: String as () => 'detailed' | 'summary',
    default: 'detailed',
  },
  freshSet: {
    type: Object as () => ReadonlySet<LogMessage>,
    default: () => new Set<LogMessage>(),
  },
  filterActive: {
    type: Boolean,
    default: false,
  },
  headerMatched: {
    type: Boolean,
    default: true,
  },
  childMatched: {
    type: Array as () => ReadonlyArray<boolean>,
    default: () => [],
  },
});

const summary = computed((): boolean => {
  return props.mode === 'summary';
});
const categoryClass = computed((): string => {
  return 'journal-group--' + (props.category ?? 'generic');
});
const headerEntries = computed((): ReadonlyArray<string | LogMessageData> => {
  return parse(props.header);
});
const headerFresh = computed((): boolean => {
  return props.freshSet.has(props.header);
});
/** What the headline names in a word of its own: a row under it that comes from the same thing does not say it again. */
const headlineNames = computed((): ReadonlyArray<string> => {
  return headerEntries.value.flatMap((tok) => typeof tok === 'string' || tok.type === LogMessageDataType.PLAYER || typeof tok.value !== 'string' ? [] :
    [tok.type === LogMessageDataType.RESOLUTION ? resolutionName(tok.value) : tok.value]);
});
/**
 * The FIRST card the header names — the event's object (a play, an action, a standard project). The Delta
 * Project is the «Гидросеть» subsystem and never shows as a card; a card with no art shows nothing.
 */
const subject = computed((): JournalSubject | undefined => {
  for (const tok of headerEntries.value) {
    if (typeof tok === 'string' || tok.type !== LogMessageDataType.CARD) {
      continue;
    }
    const name = tok.value as CardName;
    if (name === CardName.DELTA_PROJECT) {
      return undefined;
    }
    const type = getCard(name)?.type;
    if (type === CardType.STANDARD_PROJECT || type === CardType.STANDARD_ACTION) {
      return {kind: 'project', name, icon: standardProjectVisual(name).iconClass};
    }
    const url = cardArtUrl(name);
    return url === undefined ? undefined : {kind: 'card', name, art: cardArtUrlAtTier(url, 'thumb')};
  }
  return undefined;
});
// The actor of the root action — used to drop redundant child player chips.
const rootPlayerColor = computed((): Color | undefined => {
  for (const tok of headerEntries.value) {
    if (typeof tok !== 'string' && tok.type === LogMessageDataType.PLAYER) {
      return tok.value;
    }
  }
  return undefined;
});
// Event-driven children (source → impact) for this chain, when events exist.
const eventVMs = computed((): ReadonlyArray<JournalChildVM> => {
  if (props.events.length === 0 || props.header.correlationId === undefined) {
    return [];
  }
  return buildEventChildren(props.events, props.header.correlationId, rootPlayerColor.value);
});
const useEvents = computed((): boolean => {
  return eventVMs.value.length > 0;
});
const hasChildren = computed((): boolean => {
  return useEvents.value ? true : props.children.length > 0;
});
const consequenceCount = computed((): number => {
  return useEvents.value ? eventVMs.value.length : props.children.length;
});
// A MarsBot turn group whose script is in the client archive — the
// journal's permanent «watch it again» affordance (reactive: the archive
// is a reactive Map, so the button appears the moment the turn lands).
const botReplayAvailable = computed((): boolean => {
  return props.category === 'automa-turn' && botReplayAvailableFor(props.header.correlationId);
});
const when = computed((): string => {
  const d = new Date(props.header.timestamp);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
});
const fullWhen = computed((): string => {
  return new Date(props.header.timestamp).toLocaleString();
});
function openBotReplay(): void {
  if (props.header.correlationId !== undefined) {
    openBotTurnReviewByCorrelation(props.header.correlationId);
  }
}
function parse(message: LogMessage): ReadonlyArray<string | LogMessageData> {
  // The shared seam: translate + parse + resolve plural groups across
  // token boundaries («2 {деления}» with the number in its own token).
  return parseLocalizedLog(message);
}
// Compact a child for its grouped context: when the row's leading actor is
// the SAME player as the root action, drop that chip (and the now-leading
// whitespace) so it reads as a consequence, not a standalone action.
function childTokens(child: LogMessage): ReadonlyArray<string | LogMessageData> {
  const tokens = parse(child);
  const first = tokens[0];
  if (rootPlayerColor.value !== undefined &&
      typeof first !== 'string' &&
      first?.type === LogMessageDataType.PLAYER &&
      first.value === rootPlayerColor.value) {
    const rest = tokens.slice(1);
    if (typeof rest[0] === 'string') {
      rest[0] = rest[0].replace(/^\s+/, '');
    }
    return rest;
  }
  return tokens;
}
function childFresh(child: LogMessage): boolean {
  return props.freshSet.has(child) && !headerFresh.value;
}
</script>
