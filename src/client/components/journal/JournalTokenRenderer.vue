<template>
  <span v-if="typeof(token) === 'string'" class="journal-text">{{ token }}</span>

  <span v-else :class="{'journal-glue': tail !== ''}">
    <!-- Typed token. Inside this v-else `token` is narrowed to
         LogMessageData (mirrors the legacy LogMessageComponent structure
         so vue-tsc narrows the discriminated union the same way). -->
    <span v-if="token.type === undefined || token.value === undefined"></span>

    <!-- Player — colour-coded chip. -->
    <span v-else-if="token.type === LogMessageDataType.PLAYER"
          class="journal-player"
          :class="'player_translucent_bg_color_' + token.value">
      <span class="journal-player__dot" :class="'player_bg_color_' + token.value" aria-hidden="true"></span>
      <span class="journal-player__name">{{ playerName(token.value) }}</span>
    </span>

    <!-- Single card / standard project. -->
    <JournalCardChip v-else-if="token.type === LogMessageDataType.CARD" :name="token.value" :attrs="token.attrs" />

    <!-- Several cards, locale-joined ("A, B and C"). -->
    <span v-else-if="token.type === LogMessageDataType.CARDS" class="journal-cards">
      <span v-if="token.attrs && token.attrs.ellipsis" class="journal-chip journal-chip--standard">…</span>
      <template v-else>
        <template v-for="(part, i) in cardParts" :key="i">
          <JournalCardChip v-if="part.kind === 'card'" :name="part.name" :attrs="token.attrs" />
          <span v-else class="journal-text">{{ part.text }}</span>
        </template>
      </template>
    </span>

    <!-- Board space — a "show on map" button; never leaks the raw id. -->
    <button v-else-if="token.type === LogMessageDataType.SPACE"
            type="button"
            class="journal-token journal-token--space"
            :aria-label="$t('Show on map')"
            @click.stop.prevent="onSpaceClick(token.value)">
      <svg class="journal-token--space__pin" width="11" height="13" viewBox="0 0 11 13" aria-hidden="true">
        <path d="M5.5 0C2.46 0 0 2.4 0 5.36 0 9.1 5.5 13 5.5 13S11 9.1 11 5.36C11 2.4 8.54 0 5.5 0Zm0 7.3a1.96 1.96 0 1 1 0-3.92 1.96 1.96 0 0 1 0 3.92Z"/>
      </svg>
      <span v-i18n>Show on map</span>
    </button>

    <!-- Named game objects — semantic, calm chips. -->
    <span v-else-if="token.type === LogMessageDataType.GLOBAL_EVENT" class="journal-token journal-token--global-event" v-i18n>{{ token.value }}</span>
    <JournalColonyChip v-else-if="token.type === LogMessageDataType.COLONY" :name="token.value" />
    <JournalMaChip v-else-if="token.type === LogMessageDataType.AWARD" kind="award" :name="token.value" />
    <JournalMaChip v-else-if="token.type === LogMessageDataType.MILESTONE" kind="milestone" :name="token.value" />
    <span v-else-if="token.type === LogMessageDataType.PARTY" class="journal-token journal-token--party">{{ $t(partyNameKey(token.value)) }}</span>
    <!-- A Turmoil Redux resolution — named through the parliament catalog. -->
    <span v-else-if="token.type === LogMessageDataType.RESOLUTION" class="journal-token journal-token--resolution" v-i18n>{{ resolutionLabel(token.value) }}</span>
    <span v-else-if="token.type === LogMessageDataType.UNDERGROUND_TOKEN" class="journal-token journal-token--underground" v-i18n>{{ undergroundDescription[token.value] }}</span>
    <span v-else-if="token.type === LogMessageDataType.TILE_TYPE" class="journal-em" v-i18n>{{ tileTypeToString[token.value] }}</span>

    <!-- Resource / card-resource / global-parameter / TR — a premium inline
         icon-chip (the shared visual vocabulary via `iconClassFor`), replacing
         the bare resource WORD so a log line reads at a glance. -->
    <span v-else-if="token.type === LogMessageDataType.RESOURCE"
          class="journal-res"
          role="img"
          :aria-label="$t(resourceLabelKey(token.value))">
      <span class="journal-res__icon" :class="resourceIconClass(token.value)" aria-hidden="true"></span>
    </span>

    <!-- RAW_STRING is intentionally untranslated; everything else (incl.
         STRING, SPACE_BONUS) gets a translation pass like the legacy UI. -->
    <span v-else-if="token.type === LogMessageDataType.RAW_STRING" class="journal-em">{{ token.value }}</span>
    <!-- A STRING may be a card resource's own name: «Microbe» there is the cube, never the tag of the same word. -->
    <span v-else-if="token.type === LogMessageDataType.STRING" class="journal-em">{{ translateResource(String(token.value)) }}</span>
    <span v-else class="journal-em" v-i18n>{{ token.value }}</span>
    <span v-if="tail !== ''" class="journal-text" data-token-tail>{{ tail }}</span>
  </span>
</template>

<script setup vapor lang="ts">
/*
 * Literal (already-translated) text between placeholders.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
import {partyNameKey} from '@/client/console/parliament/partyNames';
import {computed, PropType} from 'vue';
import {$t} from '@/client/directives/i18n';
import {translateResource} from '@/client/directives/i18n';
import {vI18n} from '@/client/directives/vDirectives';
import {Color} from '@/common/Color';
import {CardName} from '@/common/cards/CardName';
import {SpaceId} from '@/common/Types';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import {tileTypeToString} from '@/common/TileType';
import {undergroundResourceTokenDescription} from '@/common/underworld/UndergroundResourceToken';
import {range} from '@/common/utils/utils';
import {getPreferences} from '@/client/utils/PreferencesManager';
import {gameLocaleToIntlLocale} from '@/client/utils/LocaleUtils';
import JournalCardChip from '@/client/components/journal/JournalCardChip.vue';
import JournalColonyChip from '@/client/components/journal/JournalColonyChip.vue';
import JournalMaChip from '@/client/components/journal/JournalMaChip.vue';
import type {TailedLogToken} from '@/client/components/journal/logLocalization';
import {highlightBoardSpace} from '@/client/components/journal/boardCellHighlight';
import {participantDisplayName} from '@/client/components/marsbot/marsBotDisplay';
import {logResourceIconClass, logResourceLabelKey} from '@/client/components/journal/logResourceToken';
import {resolutionName} from '@/client/parliament/ClientParliamentManifest';

type CardPart = {kind: 'card', name: CardName} | {kind: 'text', text: string};

/**
 * Renders ONE parsed token from a journal entry — a literal string or a
 * typed `LogMessageData`. This is the single switchboard that turns the
 * server's structured log data into semantic, interactive chips: the
 * modern replacement for legacy `LogMessageComponent`'s inline v-html.
 */
defineOptions({name: 'JournalTokenRenderer'});
const props = defineProps({
  token: {
    type: [String, Object] as PropType<string | TailedLogToken>,
    required: true,
  },
  players: {
    type: Array as () => ReadonlyArray<PublicPlayerModel>,
    required: true,
  },
});

/** The punctuation that rides this chip (`punctuationRidesItsChip`; `''` — none). */
const tail = computed((): string => typeof props.token === 'string' ? '' : props.token.tail ?? '');
const undergroundDescription = undergroundResourceTokenDescription;
const formatter = computed((): Intl.ListFormat => {
  return new Intl.ListFormat(
    gameLocaleToIntlLocale(getPreferences().lang),
    {type: 'conjunction', style: 'long'});
});
// Splits a CARDS token into an ordered mix of card chips and the
// locale-specific connective literals ("A, B and C") so the joining
// text honours the player's language — same approach the legacy
// renderer used, but yielding components instead of HTML strings.
const cardParts = computed((): ReadonlyArray<CardPart> => {
  const t = props.token;
  if (typeof t === 'string' || t.type !== LogMessageDataType.CARDS) {
    return [];
  }
  const cards = t.value;
  const indexes = range(cards.length).map(String);
  const parts = formatter.value.formatToParts(indexes);
  return parts.map((part): CardPart => {
    if (part.type === 'element') {
      return {kind: 'card', name: cards[Number(part.value)]};
    }
    return {kind: 'text', text: part.value};
  });
});
/** A Turmoil Redux resolution's printed name (the catalog's English key) — never a bare id. */
function resolutionLabel(id: string): string {
  return resolutionName(id);
}
function playerName(color: Color): string {
  // The Automa seat renders through the localized display name («ИИ» in
  // the Russian UI) — the canonical server name never shows raw.
  const player = props.players.find((p) => p.color === color);
  return player !== undefined ? participantDisplayName(player) : color;
}
function onSpaceClick(spaceId: SpaceId): void {
  highlightBoardSpace(spaceId);
}
function resourceIconClass(value: string): string {
  return logResourceIconClass(value);
}
function resourceLabelKey(value: string): string {
  return logResourceLabelKey(value);
}
</script>
