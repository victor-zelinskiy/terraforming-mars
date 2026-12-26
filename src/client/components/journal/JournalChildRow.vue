<template>
  <span class="journal-child-row" :class="'journal-child-row--' + vm.bucket">
    <!-- Tile placement: "Размещение → <tile> · [show on map]". -->
    <template v-if="vm.space !== undefined">
      <span class="journal-child-row__lead">
        <span class="journal-child-row__src" v-i18n>Placement</span>
        <span v-if="vm.player !== undefined"
              class="journal-player journal-child-row__player"
              :class="'player_translucent_bg_color_' + vm.player">
          <span class="journal-player__dot" :class="'player_bg_color_' + vm.player" aria-hidden="true"></span>
          <span class="journal-player__name">{{ playerName(vm.player) }}</span>
        </span>
      </span>
      <span class="journal-child-row__arrow" aria-hidden="true">→</span>
      <span class="journal-child-row__impacts">
        <!-- A tile laid ON A COLONY TILE (TR22): the row names the colony tile — the cell is not on the Mars board, so
             there is nothing to show on the map. -->
        <span v-if="vm.colonyTile !== undefined" class="journal-child-row__tile journal-em" data-journal-colony-tile>{{ colonyTileLabel(vm.tileLabel, vm.colonyTile) }}</span>
        <span v-else-if="vm.tileLabel" class="journal-child-row__tile journal-em" v-i18n>{{ vm.tileLabel }}</span>
        <button v-if="vm.colonyTile === undefined"
                type="button"
                class="journal-token journal-token--space"
                :aria-label="$t('Show on map')"
                @click.stop.prevent="showOnMap(vm.space)">
          <svg class="journal-token--space__pin" width="11" height="13" viewBox="0 0 11 13" aria-hidden="true">
            <path d="M5.5 0C2.46 0 0 2.4 0 5.36 0 9.1 5.5 13 5.5 13S11 9.1 11 5.36C11 2.4 8.54 0 5.5 0Zm0 7.3a1.96 1.96 0 1 1 0-3.92 1.96 1.96 0 0 1 0 3.92Z"/>
          </svg>
          <span v-i18n>Show on map</span>
        </button>
      </span>
    </template>

    <!-- An effect that could NOT apply: "<source> [Пропущено] <which> [struck
         magnitude] · <why>". Nothing moved, so the magnitude is drawn struck
         and muted — never a gain chip. -->
    <template v-else-if="vm.skipped !== undefined">
      <span class="journal-child-row__lead">
        <JournalCardChip v-if="vm.source.kind === 'card' && !sourceIsOwn" :name="vm.source.card" />
        <span v-else-if="vm.source.kind === 'label' && !sourceIsOwn" class="journal-child-row__src" v-i18n>{{ vm.source.label }}</span>
        <span class="journal-child-row__skipped-badge" v-i18n>Skipped</span>
        <span v-if="vm.player !== undefined"
              class="journal-player journal-child-row__player"
              :class="'player_translucent_bg_color_' + vm.player">
          <span class="journal-player__dot" :class="'player_bg_color_' + vm.player" aria-hidden="true"></span>
          <span class="journal-player__name">{{ playerName(vm.player) }}</span>
        </span>
      </span>
      <!-- No arrow: nothing flowed from the source — the row states what did NOT. -->
      <span class="journal-child-row__impacts">
        <span class="journal-child-row__skipped-label" v-i18n>{{ vm.skipped.label }}</span>
        <span v-if="vm.skipped.chip !== undefined"
              class="journal-child-row__chip journal-child-row__chip--skipped"
              :class="{'journal-child-row__chip--prod': vm.skipped.chip.production === true}">
          <span class="journal-child-row__chip-icon" :class="iconClass(vm.skipped.chip.icon)" aria-hidden="true"></span>
          <span class="journal-child-row__chip-amt">{{ vm.skipped.chip.text }}</span>
        </span>
        <span class="journal-child-row__skipped-reason" v-i18n>{{ vm.skipped.reason }}</span>
      </span>
    </template>

    <!-- A REQUIREMENT MET THANKS TO A MODIFIER (TR49 class): "<modifier> [Требование] [t°] 2 → −2 · один розыгрыш"
         — or the scale struck for a waiver. No arrow, no summed chip: nothing moved; the row says WHO let the play
         through. -->
    <template v-else-if="vm.eased !== undefined">
      <span class="journal-child-row__lead">
        <JournalCardChip v-if="vm.source.kind === 'card' && !sourceIsOwn" :name="vm.source.card" />
        <span v-else-if="vm.source.kind === 'label' && !sourceIsOwn" class="journal-child-row__src" v-i18n>{{ vm.source.label }}</span>
        <span class="journal-child-row__eased-badge" v-i18n>Requirement</span>
      </span>
      <span class="journal-child-row__impacts" data-journal-eased :data-eased-kind="vm.eased.kind">
        <span v-for="(r, i) in vm.eased.requirements" :key="i"
              class="journal-child-row__chip journal-child-row__chip--eased"
              :class="{'journal-child-row__chip--waived': r.effective === 'waived'}">
          <!-- the scale's icon — or (TR70) the lifted PARTY's emblem, the badge its requirement plate prints -->
          <span class="journal-child-row__chip-icon" :class="iconClass(r.parameter ?? '')" :style="easedEmblemStyle(r.party)" aria-hidden="true"></span>
          <span v-if="r.effective === 'waived'" class="journal-child-row__chip-amt">{{ $t('Ignored') }}</span>
          <!-- MET THROUGH AN ALLIANCE (TR62): the partner that stood for this party -->
          <span v-else-if="r.effective === 'allied'" class="journal-child-row__chip-amt" :data-eased-via="vm.eased.via">{{ allyText(vm.eased.via) }}</span>
          <span v-else class="journal-child-row__chip-amt">{{ r.printed }} → {{ r.effective }}</span>
        </span>
        <span v-if="vm.eased.oneShot" class="journal-child-row__tile">· {{ $t('One play') }}</span>
      </span>
    </template>

    <!-- A CONDITIONAL DRAW SEARCH (PL-033): "<source> Искали карты <the rule> ·
         Вскрыто 6 · получено 3 · сброшено 3 [card] [card] [card] · колода
         вскрыта до конца". The counts are one reading, the thrown-away cards the
         journal's own card chips, the rule the ONE renderer of the server's
         descriptor (the reveal and the composer's chip draw it too). No arrow:
         the row tells what the deck did; the kept cards are the «+N» row. -->
    <template v-else-if="vm.search !== undefined">
      <span class="journal-child-row__lead">
        <JournalCardChip v-if="vm.source.kind === 'card' && !sourceIsOwn" :name="vm.source.card" />
        <span v-else-if="vm.source.kind === 'label' && !sourceIsOwn" class="journal-child-row__src" v-i18n>{{ vm.source.label }}</span>
        <span v-if="vm.player !== undefined"
              class="journal-player journal-child-row__player"
              :class="'player_translucent_bg_color_' + vm.player">
          <span class="journal-player__dot" :class="'player_bg_color_' + vm.player" aria-hidden="true"></span>
          <span class="journal-player__name">{{ playerName(vm.player) }}</span>
        </span>
      </span>
      <span class="journal-child-row__impacts"
            data-journal-search
            :data-search-revealed="vm.search.revealed"
            :data-search-kept="vm.search.kept"
            :data-search-discarded="vm.search.discarded.length"
            :data-search-exhausted="vm.search.exhausted ? 'yes' : 'no'">
        <!-- (The rule FIRST: after the thrown-away cards — «сброшено 2 [card] [card] — с меткой V» — it read as theirs.) -->
        <span v-if="vm.search.rule !== undefined" class="journal-child-row__tile" data-journal-search-rule>
          {{ $t('Looked for cards') }} <ConsoleDrawSearchRule :search="vm.search.rule" />
        </span>
        <span class="journal-child-row__tile journal-em" data-journal-search-tally>{{ searchTally }}</span>
        <!-- The thrown-away cards as a FAN of their faces (CH — a draw reads as cards, never a sheet of names); each
             face carries the hook and its card's name. -->
        <JournalCardFan v-if="vm.search.discarded.length > 0" class="journal-child-row__search-fan"
                        :cards="vm.search.discarded" kind="discard" hook="data-journal-search-discard" />
        <span v-if="vm.search.exhausted" class="journal-child-row__tile" data-journal-search-end>
          <span aria-hidden="true">· </span>{{ $t('the whole deck was turned over') }}
        </span>
      </span>
    </template>

    <!-- Source → impact. A source that IS the group's own card is not repeated (the headline names it — CH). -->
    <template v-else>
      <span class="journal-child-row__lead">
        <JournalCardChip v-if="vm.source.kind === 'card' && !sourceIsOwn" :name="vm.source.card" />
        <span v-else-if="vm.source.kind === 'label' && !sourceIsOwn" class="journal-child-row__src" v-i18n>{{ vm.source.label }}</span>

        <!-- DISCOUNT badge — a cost reduction reads as a "−N M€" chip, which a
             player could mistake for a charge. The explicit word makes it
             unambiguous that the source SAVED them money, not spent it. -->
        <span v-if="vm.bucket === 'discount'" class="journal-child-row__discount-badge" v-i18n>Discount</span>

        <!-- Recipient — only shown when it differs from the root actor. -->
        <span v-if="vm.player !== undefined"
              class="journal-player journal-child-row__player"
              :class="'player_translucent_bg_color_' + vm.player">
          <span class="journal-player__dot" :class="'player_bg_color_' + vm.player" aria-hidden="true"></span>
          <span class="journal-player__name">{{ playerName(vm.player) }}</span>
        </span>
      </span>

      <!-- An arrow only where something flows to ANOTHER seat («у кого → кому»); a gain of one's own reads without it. -->
      <span v-if="hasResult && vm.player !== undefined" class="journal-child-row__arrow" aria-hidden="true">→</span>
      <span class="journal-child-row__impacts">
        <!-- Copied action: "copied <card>" flows in the result area (NOT the lead)
             so it wraps gracefully instead of squeezing the source column. -->
        <template v-if="vm.copiedCard !== undefined">
          <span class="journal-child-row__copied" v-i18n>copied</span>
          <JournalCardChip :name="vm.copiedCard" />
        </template>
        <span v-for="(chip, i) in vm.chips"
              :key="i"
              class="journal-child-row__chip"
              :class="chipClass(chip)">
          <span class="journal-child-row__chip-icon" :class="iconClass(chip.icon)" aria-hidden="true"></span>
          <span class="journal-child-row__chip-amt">{{ chip.text }}</span>
          <!-- VP has no sprite anywhere in the game's art (`optionIcons`): the chip speaks its unit instead — the same
               word the notification card speaks for the same chip (PL-041: a Capital's adjacency recount). -->
          <span v-if="chip.icon === 'vp'" class="journal-child-row__chip-unit" v-i18n>VP</span>
        </span>
        <!-- WHERE a card resource landed when it is not the source card (TR48: «Суперкомпьютер → [data] +2 · [Перепись]»). -->
        <JournalCardChip v-if="vm.onCard !== undefined" :name="vm.onCard" data-journal-oncard />
        <!-- WHERE a political chip landed (Turmoil Redux): the resolution a delegate stands on,
             or the party whose Popular Support took the neutral delegates (with its area's fill). -->
        <!-- A payout a RULE counted (TR21): the card it landed on and its reason — «→ Векторные вычисления · за 3 соседних города». -->
        <template v-if="vm.basis !== undefined">
          <JournalCardChip v-if="vm.basis.onCard !== undefined" :name="vm.basis.onCard" />
          <span class="journal-child-row__tile journal-em" data-journal-basis>{{ basisLabel(vm.basis.count, vm.basis.unitKey) }}</span>
        </template>
        <span v-if="vm.political !== undefined && vm.political.kind === 'resolution'"
              class="journal-token journal-token--resolution" v-i18n>{{ resolutionLabel(vm.political.resolution) }}</span>
        <span v-else-if="vm.political !== undefined && vm.political.kind === 'agenda'"
              class="journal-child-row__tile journal-em">{{ agendaLabel(vm.political.from, vm.political.to, vm.political.level) }}</span>
        <span v-else-if="vm.political !== undefined && vm.political.kind === 'influence'"
              class="journal-child-row__tile journal-em" data-journal-influence>{{ influenceLabel(vm.political.before, vm.political.after) }}</span>
        <span v-else-if="vm.political !== undefined && vm.political.kind === 'colonyTrack'"
              class="journal-child-row__tile journal-em">{{ colonyTrackLabel(vm.political.colony, vm.political.before, vm.political.after) }}</span>
        <span v-else-if="vm.political !== undefined && vm.political.kind === 'colonyRoster'"
              class="journal-child-row__tile journal-em" data-journal-colony-roster>{{ colonyRosterLabel(vm.political.change) }}</span>
        <span v-else-if="vm.political !== undefined && vm.political.kind === 'banner'"
              class="journal-child-row__tile journal-em" data-journal-banner>{{ bannerLabel(vm.political.party) }}</span>
        <span v-else-if="vm.political !== undefined"
              class="journal-child-row__tile journal-em">{{ supportLabel(vm.political.party, vm.political.total) }}</span>
      </span>
    </template>
  </span>
</template>

<script setup vapor lang="ts">
import {computed, PropType} from 'vue';
import {vI18n} from '@/client/directives/vDirectives';
import {Color} from '@/common/Color';
import {displayNameForColor} from '@/client/components/marsbot/marsBotDisplay';
import {SpaceId} from '@/common/Types';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import {JournalChildVM, JournalImpactChip, searchTallyReading} from '@/client/components/journal/journalEventChild';
import {iconClassFor} from '@/client/components/modalInputs/optionIcons';
import {highlightBoardSpace} from '@/client/components/journal/boardCellHighlight';
import JournalCardChip from '@/client/components/journal/JournalCardChip.vue';
import JournalCardFan from '@/client/components/journal/JournalCardFan.vue';
import {CardName} from '@/common/cards/CardName';
import ConsoleDrawSearchRule from '@/client/components/console/foundation/ConsoleDrawSearchRule.vue';
import {readingText} from '@/client/console/readingText';
import {resolutionName} from '@/client/parliament/ClientParliamentManifest';
import {partyNameKey} from '@/client/console/parliament/partyNames';
import {requirementPartyEmblem} from '@/client/components/premiumCard/partyEmblems';
import {$t, translateText, translateTextWithParams} from '@/client/directives/i18n';
import {PartyName} from '@/common/turmoil/PartyName';
import {ColonyRosterChange, colonyRosterChangeText} from '@/common/colonies/ColonyRoster';
import {PARLIAMENT_MAX_POPULAR_SUPPORT} from '@/common/parliament/ParliamentTypes';

/**
 * Renders ONE grouped journal child as `source → impact · impact`: a card chip
 * or a semantic source label (Cell bonus / Trade income / Payment / …), an
 * optional recipient player chip (only when it differs from the root actor), and
 * the merged factual impact as resource/icon chips. A row is laid out as a
 * 3-column grid (lead · arrow · impacts) so the arrow + impact area sit at a
 * stable position down the feed. Tile placements render with a "show on map"
 * button. Chips are toned by kind — gain / loss / production / saved (discount).
 */
defineOptions({name: 'JournalChildRow'});
const props = defineProps({
  vm: {
    type: Object as PropType<JournalChildVM>,
    required: true,
  },
  players: {
    type: Array as () => ReadonlyArray<PublicPlayerModel>,
    required: true,
  },
  /** The group's own card (its headline names it) — a row sourced by it does not repeat it. */
  ownCard: {
    type: String as PropType<CardName | undefined>,
    default: undefined,
  },
  /** …and the other names of the headline — a resolution, a party, a colony: the same law, for a source that is a word. */
  ownNames: {
    type: Array as PropType<ReadonlyArray<string>>,
    default: () => [],
  },
});

const sourceIsOwn = computed((): boolean => {
  const source = props.vm.source;
  return source.kind === 'card' ? props.ownCard !== undefined && source.card === props.ownCard :
    source.kind === 'label' && props.ownNames.includes(source.label);
});
// Whether the row has a result to point an arrow at (impacts OR a copied card).
const hasResult = computed((): boolean => {
  return props.vm.source.kind !== 'none' && (props.vm.chips.length > 0 || props.vm.copiedCard !== undefined);
});
/** «Вскрыто 6 · получено 3 · сброшено 3» — the search's counts through the one reading renderer (PL-160). */
const searchTally = computed((): string => {
  return props.vm.search === undefined ? '' : readingText(searchTallyReading(props.vm.search));
});
function playerName(color: Color): string {
  return displayNameForColor(props.players, color);
}
function iconClass(icon: string): string {
  return iconClassFor(icon);
}
/** A lifted PARTY requirement's chip wears the party's emblem (TR70) — the hand's counter badge, in the icon's slot. */
/** «через «Марс вперёд»» — the partner an alliance stood on (TR62), in the class's one wording. */
function allyText(via: PartyName | undefined): string {
  return translateTextWithParams('through ${0}', [via !== undefined ? translateText(partyNameKey(via)) : '']);
}
function easedEmblemStyle(party: PartyName | undefined): Record<string, string> | undefined {
  const emblem = party === undefined ? undefined : requirementPartyEmblem(party);
  return emblem === undefined ? undefined : {backgroundImage: `url(${emblem})`};
}
function chipClass(chip: JournalImpactChip): Record<string, boolean> {
  return {
    'journal-child-row__chip--prod': chip.production === true,
    'journal-child-row__chip--saved': chip.saved === true,
    'journal-child-row__chip--neg': chip.production !== true && chip.saved !== true && chip.text.startsWith('−'),
    'journal-child-row__chip--pos': chip.production !== true && chip.saved !== true && chip.text.startsWith('+'),
  };
}
function showOnMap(space: SpaceId): void {
  highlightBoardSpace(space);
}
/** A Turmoil Redux resolution's printed name (the catalog's English key) — never a bare id. */
function resolutionLabel(id: string): string {
  return resolutionName(id);
}
/** «Карьера 1 → 3 · Влияние 2» — the position fact and the level the walk set (the chip beside it counts the steps). */
function agendaLabel(from: number, to: number, level: number): string {
  return `${translateTextWithParams('Agenda track ${0} → ${1}', [String(from), String(to)])} · ${translateText('Influence')} ${level}`;
}
/** «Влияние 2 → 3» — the seat's WHOLE influence around a bonus beyond the Career (T05; the chip says the bonus). */
function influenceLabel(before: number, after: number): string {
  return `${translateText('Influence')} ${before} → ${after}`;
}
/** «Трек колонии · Луна 3 → 7» — the tile's own 1-based readout (the chip beside it counts the steps). */
function colonyTrackLabel(colony: string, before: number, after: number): string {
  return `${translateText('Colony track')} · ${translateText(colony)} ${before + 1} → ${after + 1}`;
}
/** «Плитка колонии · − Церера · + Ио» — the roster's change by the tiles' own names (the leaving one first). */
/** «город — на плитке колонии «Луна»» — a tile laid on a colony tile (the tile's own word, then where it lies). */
function colonyTileLabel(tile: string | undefined, colony: string): string {
  return translateTextWithParams('${0} — on the ${1} colony tile', [translateText(tile ?? 'city'), translateText(colony)]);
}
function colonyRosterLabel(change: ColonyRosterChange): string {
  return `${translateText('Colony tile')} · ${colonyRosterChangeText(change, translateText)}`;
}
/** «за 3 соседних города» — the count the rule paid by; the unit's plural group agrees with it. */
function basisLabel(count: number, unitKey: string): string {
  return translateTextWithParams('for ${0} ${1}', [String(count), translateText(unitKey)]);
}
/** «Знамя партии · Учёные» — the banner the seat's cube now stands on (Septem Tribus:redux). */
function bannerLabel(party: PartyName): string {
  return `${translateText('Party banner')} · ${translateText(partyNameKey(party))}`;
}
/** «Народная поддержка · Зелёные · 3/3» — the area named by its party, with what it holds out of its ceiling. */
function supportLabel(party: PartyName, total: number): string {
  return `${translateText('Popular support')} · ${translateText(partyNameKey(party))} · ${total}/${PARLIAMENT_MAX_POPULAR_SUPPORT}`;
}
</script>
